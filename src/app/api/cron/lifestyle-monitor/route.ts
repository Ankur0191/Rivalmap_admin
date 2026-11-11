import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";
import { createLifestyleAdminClient } from "@/lib/supabase/lifestyle-admin";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

type CheckStatus = "pass" | "warning" | "fail";
type HealthStatus = "healthy" | "degraded" | "unreachable" | "missing";

type Check = {
  key: string;
  label: string;
  status: CheckStatus;
  detail: string;
};

type Issue = {
  key: string;
  severity: "warning" | "error";
  organizationName: string;
  detail: string;
};

const PROJECT_REF = "sfdggtcyzqmksgilzyea";
const PROJECT_CODE = "lifestyle_rivalmap";
const PAGE_SIZE = 500;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret || !header.startsWith("Bearer ")) return false;

  const supplied = Buffer.from(header.slice(7));
  const expected = Buffer.from(secret);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

function metadata(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function textValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function addCheck(
  checks: Check[],
  drift: string[],
  key: string,
  label: string,
  status: CheckStatus,
  detail: string,
) {
  checks.push({ key, label, status, detail });
  if (status !== "pass") drift.push(label + ": " + detail);
}

async function readRemoteOrganizations(lifestyle: ReturnType<typeof createLifestyleAdminClient>) {
  const rows: Array<{
    id: string;
    name: string;
    slug: string;
    status: string | null;
    onboarding_status: string | null;
    hosting_mode: string | null;
    region: string | null;
    timezone: string | null;
    created_by: string | null;
    ceo_user_id: string | null;
  }> = [];

  for (let page = 0; page < 20; page += 1) {
    const { data, error } = await lifestyle
      .from("organizations")
      .select("id,name,slug,status,onboarding_status,hosting_mode,region,timezone,created_by,ceo_user_id")
      .order("created_at", { ascending: true })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);

    if (error) throw new Error("Lifestyle customer organization registry could not be read.");
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }

  throw new Error("Lifestyle customer registry exceeded the supported safety page limit.");
}

export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ success: false, error: "Unauthorized." }, { status: 401 });
  }

  if (!process.env.SUPABASE_SECRET_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.LIFESTYLE_SUPABASE_SECRET_KEY || !process.env.LIFESTYLE_SUPABASE_URL) {
    return NextResponse.json({ success: false, error: "Scheduled monitor credentials are not configured." }, { status: 503 });
  }

  const checkedAt = new Date().toISOString();

  try {
    const cp = createControlPlaneAdminClient();
    const lifestyle = createLifestyleAdminClient();

    const { data: project, error: projectError } = await cp
      .from("platform_projects")
      .select("id,code,project_ref,metadata")
      .eq("project_ref", PROJECT_REF)
      .maybeSingle();

    if (projectError || !project || project.code !== PROJECT_CODE) {
      throw new Error("Lifestyle Rivalmap is not registered in the Control Plane.");
    }

    const [{ data: organizationRows, error: organizationError }, { data: connectionRows, error: connectionError }] = await Promise.all([
      cp
        .from("platform_organizations")
        .select("id,canonical_name,canonical_slug,lifecycle_status,metadata")
        .order("canonical_name", { ascending: true }),
      cp
        .from("platform_org_connections")
        .select("id,platform_organization_id,platform_project_id,remote_organization_id,remote_slug,connection_status,last_verified_at,metadata")
        .eq("platform_project_id", project.id),
    ]);

    if (organizationError || connectionError) {
      throw new Error("Control Plane organization or connection registry could not be read.");
    }

    const organizations = organizationRows ?? [];
    const connections = connectionRows ?? [];
    const [remoteOrganizations] = await Promise.all([readRemoteOrganizations(lifestyle)]);
    const remoteById = new Map(remoteOrganizations.map((row) => [row.id, row]));
    const connectionsByOrganization = new Map<string, typeof connections>();

    for (const connection of connections) {
      const current = connectionsByOrganization.get(connection.platform_organization_id) ?? [];
      current.push(connection);
      connectionsByOrganization.set(connection.platform_organization_id, current);
    }

    const lifestyleOrganizations = organizations.filter((organization) => {
      const orgMetadata = metadata(organization.metadata);
      return orgMetadata.source_system === PROJECT_CODE || connectionsByOrganization.has(organization.id);
    });

    const issues: Issue[] = [];
    const addIssue = (key: string, severity: "warning" | "error", organizationName: string, detail: string) => {
      issues.push({ key, severity, organizationName, detail });
    };

    const referencedRemoteIds = new Map<string, string[]>();
    let mappedConnections = 0;
    let healthChecksHealthy = 0;
    let healthChecksDegraded = 0;
    let healthChecksMissing = 0;

    for (const organization of lifestyleOrganizations) {
      const orgConnections = connectionsByOrganization.get(organization.id) ?? [];

      if (orgConnections.length === 0) {
        addIssue("missing_mapping", "error", organization.canonical_name, "No Lifestyle customer-project connection exists in the Control Plane.");
        continue;
      }

      if (orgConnections.length > 1) {
        addIssue("multiple_connections", "error", organization.canonical_name, orgConnections.length + " Lifestyle connection records exist for one platform organization.");
      }

      const connection = orgConnections[0];
      if (!connection.remote_organization_id) {
        addIssue("missing_remote_id", "error", organization.canonical_name, "The Control Plane connection has no customer organization ID.");
        continue;
      }

      mappedConnections += 1;
      const refs = referencedRemoteIds.get(connection.remote_organization_id) ?? [];
      refs.push(organization.canonical_name);
      referencedRemoteIds.set(connection.remote_organization_id, refs);

      const orgMetadata = metadata(organization.metadata);
      const connectionMetadata = metadata(connection.metadata);
      const existingHealth = metadata(connectionMetadata.health_check);
      const previousHealthStatus = textValue(existingHealth.status);
      const remote = remoteById.get(connection.remote_organization_id);
      const checks: Check[] = [];
      const driftItems: string[] = [];

      if (!remote) {
        healthChecksMissing += 1;
        addIssue("missing_remote_workspace", "error", organization.canonical_name, "The mapped customer organization ID does not exist in Lifestyle Rivalmap.");
        addCheck(checks, driftItems, "workspace_mapping", "Mapped customer workspace", "fail", "The stored customer workspace ID does not resolve to a customer organization.");
        const healthSnapshot = {
          status: "missing" as HealthStatus,
          checked_at: checkedAt,
          drift_count: driftItems.length,
          drift_items: driftItems,
          metrics: null,
          checks,
          trigger: "scheduled",
        };
        const { error: saveError } = await cp
          .from("platform_org_connections")
          .update({
            connection_status: "disconnected",
            metadata: { ...connectionMetadata, health_check: healthSnapshot },
          })
          .eq("id", connection.id);
        if (saveError) throw new Error("Could not persist a missing-workspace health result.");
        if (previousHealthStatus !== "missing") {
          addIssue("health_state_changed", "warning", organization.canonical_name, "Workspace health changed to missing.");
        }
        continue;
      }

      addCheck(checks, driftItems, "database_connection", "Customer database connection", "pass", "The Lifestyle customer project responded.");
      const nameMatches = remote.name.trim().toLowerCase() === organization.canonical_name.trim().toLowerCase();
      if (!nameMatches) {
        addIssue("name_mismatch", "warning", organization.canonical_name, "The customer workspace name differs from the canonical organization name (" + remote.name + ").");
      }
      addCheck(
        checks,
        driftItems,
        "organization_name",
        "Organization name",
        nameMatches ? "pass" : "fail",
        nameMatches
          ? "The Control Plane and customer workspace names match."
          : "The canonical organization name differs from the customer workspace name.",
      );
      const slugMatches = remote.slug === organization.canonical_slug && remote.slug === connection.remote_slug;
      if (!slugMatches) {
        addIssue("slug_mismatch", "error", organization.canonical_name, "Canonical, connection and customer workspace slugs do not all match.");
      }
      addCheck(
        checks,
        driftItems,
        "organization_slug",
        "Workspace slug",
        slugMatches ? "pass" : "fail",
        slugMatches
          ? "Canonical, connection and customer workspace slugs match."
          : "Canonical, connection and customer workspace slugs do not all match.",
      );

      const expectedRegion = textValue(orgMetadata.region ?? connectionMetadata.region);
      const expectedTimezone = textValue(orgMetadata.timezone ?? connectionMetadata.timezone);
      if (expectedRegion) {
        addCheck(
          checks,
          driftItems,
          "region",
          "Workspace region",
          textValue(remote.region) === expectedRegion ? "pass" : "warning",
          textValue(remote.region) === expectedRegion ? "Region matches Control Plane metadata." : "Customer region differs from Control Plane metadata.",
        );
      }
      if (expectedTimezone) {
        addCheck(
          checks,
          driftItems,
          "timezone",
          "Workspace timezone",
          textValue(remote.timezone) === expectedTimezone ? "pass" : "warning",
          textValue(remote.timezone) === expectedTimezone ? "Timezone matches Control Plane metadata." : "Customer timezone differs from Control Plane metadata.",
        );
      }

      const expectedOnboarding = textValue(orgMetadata.onboarding_status ?? connectionMetadata.onboarding_status);
      if (expectedOnboarding) {
        addCheck(
          checks,
          driftItems,
          "onboarding_status",
          "Workspace onboarding state",
          remote.onboarding_status === expectedOnboarding ? "pass" : "fail",
          remote.onboarding_status === expectedOnboarding
            ? "Customer onboarding state matches the Control Plane."
            : "Customer onboarding state differs from Control Plane metadata.",
        );
      }

      const claimStatus = textValue(orgMetadata.ceo_claim_status ?? connectionMetadata.ceo_claim_status);
      const ceoAssigned = Boolean(remote.ceo_user_id);
      const claimMatches = claimStatus === "claimed"
        ? ceoAssigned
        : claimStatus === "pending" || claimStatus === "not_issued"
          ? !ceoAssigned
          : true;
      if (!claimMatches) {
        addIssue("ceo_claim_mismatch", "error", organization.canonical_name, "CEO assignment in the customer workspace conflicts with the Control Plane claim state.");
      }
      addCheck(
        checks,
        driftItems,
        "ceo_claim_state",
        "CEO ownership state",
        claimMatches ? "pass" : "fail",
        claimMatches
          ? ceoAssigned ? "A CEO is assigned and the Control Plane claim state agrees." : "No CEO is assigned; this agrees with the Control Plane claim state."
          : "CEO assignment conflicts with the Control Plane claim state.",
      );

      const counts = await Promise.all([
        lifestyle.from("workspace_roles").select("id", { count: "exact", head: true }).eq("organization_id", remote.id),
        lifestyle.from("workspace_role_permissions").select("id", { count: "exact", head: true }).eq("organization_id", remote.id),
        lifestyle.from("role_delegation_rules").select("id", { count: "exact", head: true }).eq("organization_id", remote.id),
        lifestyle.from("workspace_pillars").select("id", { count: "exact", head: true }).eq("organization_id", remote.id).eq("enabled", true),
        lifestyle.from("workspace_settings").select("organization_id", { count: "exact", head: true }).eq("organization_id", remote.id),
      ]);

      const countLabels = ["workspace roles", "role permissions", "delegation rules", "enabled pillars", "workspace settings"];
      const countErrors = counts.flatMap((result, index) => result.error ? [countLabels[index]] : []);
      const metrics = {
        roles: counts[0].count ?? 0,
        permissions: counts[1].count ?? 0,
        delegationRules: counts[2].count ?? 0,
        enabledPillars: counts[3].count ?? 0,
        workspaceSettings: counts[4].count ?? 0,
      };

      if (countErrors.length) {
        addCheck(checks, driftItems, "foundation_probe", "Workspace foundation counts", "fail", "Could not inspect: " + countErrors.join(", ") + ".");
      } else {
        addCheck(checks, driftItems, "workspace_roles", "Default workspace roles", metrics.roles >= 11 ? "pass" : "fail", metrics.roles >= 11 ? metrics.roles + " roles found; the baseline is present." : "Expected at least 11 roles; found " + metrics.roles + ".");
        addCheck(checks, driftItems, "role_permissions", "Role permissions", metrics.permissions > 0 ? "pass" : "fail", metrics.permissions > 0 ? metrics.permissions + " permission rows found." : "No role permission rows were found.");
        addCheck(checks, driftItems, "delegation_rules", "Delegation rules", metrics.delegationRules > 0 ? "pass" : "fail", metrics.delegationRules > 0 ? metrics.delegationRules + " delegation rules found." : "No delegation rules were found.");
        addCheck(checks, driftItems, "enabled_pillars", "Enabled intelligence pillars", metrics.enabledPillars > 0 ? "pass" : "warning", metrics.enabledPillars > 0 ? metrics.enabledPillars + " pillars are enabled." : "No intelligence pillars are currently enabled.");
        addCheck(checks, driftItems, "workspace_settings", "Workspace settings", metrics.workspaceSettings === 1 ? "pass" : "fail", metrics.workspaceSettings === 1 ? "One workspace settings row found." : "Expected exactly one settings row; found " + metrics.workspaceSettings + ".");
      }

      const healthStatus: HealthStatus = checks.some((item) => item.status === "fail" || item.status === "warning")
        ? "degraded"
        : "healthy";
      if (healthStatus === "healthy") healthChecksHealthy += 1;
      else healthChecksDegraded += 1;

      const healthSnapshot = {
        status: healthStatus,
        checked_at: checkedAt,
        drift_count: driftItems.length,
        drift_items: driftItems,
        metrics,
        checks,
        trigger: "scheduled",
      };

      const { error: updateError } = await cp
        .from("platform_org_connections")
        .update({
          connection_status: "connected",
          last_verified_at: checkedAt,
          metadata: { ...connectionMetadata, health_check: healthSnapshot },
        })
        .eq("id", connection.id);
      if (updateError) throw new Error("Could not persist a workspace health result.");

      if (healthStatus === "degraded") {
        for (const item of driftItems) {
          addIssue("workspace_drift", "warning", organization.canonical_name, item);
        }
      }
      if (previousHealthStatus && previousHealthStatus !== healthStatus) {
        addIssue("health_state_changed", healthStatus === "healthy" ? "warning" : "error", organization.canonical_name, "Workspace health changed from " + previousHealthStatus + " to " + healthStatus + ".");
      }
    }

    for (const [remoteId, names] of referencedRemoteIds) {
      if (names.length > 1) {
        addIssue("duplicate_remote_mapping", "error", names.join(", "), "Multiple Control Plane organizations point to customer workspace ID " + remoteId + ".");
      }
    }

    const mappedRemoteIds = new Set(referencedRemoteIds.keys());
    for (const remote of remoteOrganizations) {
      if (!mappedRemoteIds.has(remote.id)) {
        addIssue("untracked_remote_workspace", "warning", remote.name, "Customer workspace has no matching Control Plane connection; no automatic import or deletion was attempted.");
      }
    }

    for (const organization of lifestyleOrganizations) {
      const orgConnections = connectionsByOrganization.get(organization.id) ?? [];
      if (orgConnections.length > 1) continue;
      const connection = orgConnections[0];
      if (!connection?.remote_organization_id) continue;
      const remote = remoteById.get(connection.remote_organization_id);
      if (!remote) continue;
      const expectedOnboarding = textValue(metadata(organization.metadata).onboarding_status);
      if (expectedOnboarding && remote.onboarding_status !== expectedOnboarding) {
        addIssue("onboarding_mismatch", "error", organization.canonical_name, "Customer onboarding state differs from Control Plane metadata.");
      }
    }

    const counts = {
      registeredOrganizations: lifestyleOrganizations.length,
      remoteWorkspaces: remoteOrganizations.length,
      mappedConnections,
      missingMappings: issues.filter((item) => item.key === "missing_mapping" || item.key === "missing_remote_id").length,
      missingRemoteWorkspaces: issues.filter((item) => item.key === "missing_remote_workspace").length,
      untrackedRemoteWorkspaces: issues.filter((item) => item.key === "untracked_remote_workspace").length,
      identityMismatches: issues.filter((item) => item.key === "name_mismatch" || item.key === "slug_mismatch").length,
      duplicateMappings: issues.filter((item) => item.key === "multiple_connections" || item.key === "duplicate_remote_mapping").length,
      healthChecksHealthy,
      healthChecksDegraded,
      healthChecksMissing,
    };

    const reconciliationStatus = issues.length > 0 ? "degraded" : "healthy";
    const projectMetadata = metadata(project.metadata);
    const previousReconciliation = metadata(projectMetadata.workspace_reconciliation);
    const previousSignature = textValue(previousReconciliation.issue_signature);
    const issueSignature = JSON.stringify(issues.map((item) => [item.key, item.organizationName, item.detail]).sort());
    const stateChanged = previousReconciliation.status !== reconciliationStatus || previousSignature !== issueSignature;

    const summary = {
      status: reconciliationStatus,
      checked_at: checkedAt,
      counts,
      issue_count: issues.length,
      issue_signature: issueSignature,
      issues,
      schedule: "daily at 02:30 UTC; Hobby invocation may occur within the 02:00–02:59 UTC hour (approximately 07:30–08:29 IST)",
    };

    const { error: saveProjectError } = await cp
      .from("platform_projects")
      .update({
        metadata: {
          ...projectMetadata,
          workspace_reconciliation: summary,
          scheduled_workspace_monitor: {
            status: reconciliationStatus,
            checked_at: checkedAt,
            counts,
            issue_count: issues.length,
            issue_signature: issueSignature,
            schedule: summary.schedule,
          },
        },
        last_health_check_at: checkedAt,
      })
      .eq("id", project.id);

    if (saveProjectError) throw new Error("The project-level scheduled health summary could not be saved.");

    if (stateChanged) {
      const { error: auditError } = await cp.from("admin_audit_events").insert({
        actor_user_id: null,
        actor_email: "system:vercel-cron",
        action: "platform.project.scheduled_workspace_monitor",
        target_type: "platform_project",
        target_id: project.id,
        project_code: PROJECT_CODE,
        summary: reconciliationStatus === "healthy"
          ? "Scheduled Lifestyle workspace monitoring reports all mapped workspaces healthy."
          : "Scheduled Lifestyle workspace monitoring detected configuration or registry drift.",
        metadata: {
          trigger: "vercel_cron",
          checked_at: checkedAt,
          status: reconciliationStatus,
          counts,
          issues,
        },
      });
      if (auditError) throw new Error("The scheduled health result was saved but the audit event could not be inserted.");
    }

    return NextResponse.json({
      success: true,
      status: reconciliationStatus,
      checkedAt,
      counts,
      issueCount: issues.length,
      auditWritten: stateChanged,
    });
  } catch (error) {
    console.error("Scheduled Lifestyle workspace monitor failed:", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Scheduled workspace monitoring failed." },
      { status: 500 },
    );
  }
}
