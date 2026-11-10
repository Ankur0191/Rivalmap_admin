"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/lib/auth/require-platform-admin";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";
import {
  createLifestyleAdminClient,
  hasLifestyleAdminConfiguration,
} from "@/lib/supabase/lifestyle-admin";

const LIFESTYLE_PROJECT_REF = "sfdggtcyzqmksgilzyea";

type ActionResult =
  | { success: true; organizationId: string; remoteOrganizationId?: string; claimCode?: string; expiresAt?: string }
  | { success: false; error: string; code?: "ADAPTER_NOT_CONFIGURED" | "DUPLICATE_SLUG" };

function normalizedSlug(value: string) {
  return value.trim().toLowerCase();
}

function validateProvisioningInput(input: {
  name: string;
  slug: string;
  claimEmail: string;
  region: string;
  timezone: string;
}) {
  const name = input.name.trim();
  const slug = normalizedSlug(input.slug);
  const claimEmail = input.claimEmail.trim().toLowerCase();
  const region = input.region.trim();
  const timezone = input.timezone.trim();

  if (name.length < 2 || name.length > 120) throw new Error("Company name must be between 2 and 120 characters.");
  if (slug.length < 2 || slug.length > 80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    throw new Error("Workspace slug must use lowercase letters, numbers and single hyphens.");
  }
  if (claimEmail && (claimEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claimEmail))) {
    throw new Error("Enter a valid authorized CEO work email, or leave it blank to issue the claim later.");
  }
  if (!region || region.length > 80) throw new Error("Enter a region.");
  if (!timezone || timezone.length > 80) throw new Error("Enter a timezone.");

  return { name, slug, claimEmail, region, timezone };
}

async function getLifestyleProjectId(cp: ReturnType<typeof createControlPlaneAdminClient>) {
  const { data, error } = await cp
    .from("platform_projects")
    .select("id,code,project_ref")
    .eq("project_ref", LIFESTYLE_PROJECT_REF)
    .maybeSingle();

  if (error || !data) throw new Error("Lifestyle Rivalmap is not registered in the Control Plane project registry.");
  return data.id as string;
}

async function writeAudit(
  cp: ReturnType<typeof createControlPlaneAdminClient>,
  input: {
    actorId: string;
    actorEmail: string | null;
    action: string;
    organizationId: string;
    summary: string;
    metadata?: Record<string, unknown>;
  },
) {
  const { error } = await cp.from("admin_audit_events").insert({
    actor_user_id: input.actorId,
    actor_email: input.actorEmail,
    action: input.action,
    target_type: "platform_organization",
    target_id: input.organizationId,
    organization_id: input.organizationId,
    project_code: "lifestyle_rivalmap",
    summary: input.summary,
    metadata: input.metadata ?? {},
  });
  if (error) throw new Error("The Control Plane audit event could not be recorded.");
}

export async function createPlatformOrganization(form: {
  name: string;
  slug: string;
  claimEmail: string;
  region: string;
  timezone: string;
}): Promise<ActionResult> {
  const actor = await requirePlatformAdmin();
  if (!hasLifestyleAdminConfiguration()) {
    return {
      success: false,
      code: "ADAPTER_NOT_CONFIGURED",
      error: "Lifestyle customer-project credentials are not configured. Add LIFESTYLE_SUPABASE_SECRET_KEY in Vercel before provisioning.",
    };
  }

  let input: ReturnType<typeof validateProvisioningInput>;
  try {
    input = validateProvisioningInput(form);
  } catch (cause) {
    return { success: false, error: cause instanceof Error ? cause.message : "Check the organization details." };
  }

  const cp = createControlPlaneAdminClient();
  const projectId = await getLifestyleProjectId(cp);

  const { data: duplicate, error: duplicateError } = await cp
    .from("platform_organizations")
    .select("id")
    .eq("canonical_slug", input.slug)
    .maybeSingle();

  if (duplicateError) return { success: false, error: "The organization registry could not be checked." };
  if (duplicate) return { success: false, code: "DUPLICATE_SLUG", error: "That organization slug is already registered." };

  const { data: stagingOrg, error: stageError } = await cp
    .from("platform_organizations")
    .insert({
      canonical_name: input.name,
      canonical_slug: input.slug,
      industry: "lifestyle_concierge",
      lifecycle_status: "provisioning",
      created_by: actor.userId,
      metadata: {
        source_system: "lifestyle_rivalmap",
        onboarding_status: "provisioning",
        ceo_claim_status: "not_issued",
        hosting_mode: "shared",
        region: input.region,
        timezone: input.timezone,
      },
    })
    .select("id")
    .single();

  if (stageError || !stagingOrg) {
    return { success: false, error: "The organization could not be staged in the Control Plane." };
  }

  const { data: connection, error: connectionError } = await cp
    .from("platform_org_connections")
    .insert({
      platform_organization_id: stagingOrg.id,
      platform_project_id: projectId,
      connection_status: "provisioning",
      remote_slug: input.slug,
      metadata: { hosting_mode: "shared", provisioning_started_at: new Date().toISOString() },
    })
    .select("id")
    .single();

  if (connectionError || !connection) {
    await cp.from("platform_organizations").update({
      lifecycle_status: "archived",
      metadata: { source_system: "lifestyle_rivalmap", provisioning_error: "connection_record_failed" },
    }).eq("id", stagingOrg.id);
    return { success: false, error: "The customer project connection could not be staged." };
  }

  const claimCode = input.claimEmail ? randomBytes(32).toString("hex") : null;
  let remoteId: string | null = null;

  try {
    const lifestyle = createLifestyleAdminClient();
    const { data, error } = await lifestyle.rpc("platform_provision_lifestyle_workspace", {
      p_name: input.name,
      p_slug: input.slug,
      p_claim_email: input.claimEmail || null,
      p_claim_token: claimCode,
      p_region: input.region,
      p_timezone: input.timezone,
      p_validity_days: 30,
      p_actor_email: actor.email,
    });

    if (error || typeof data !== "string") {
      const message = (error?.message ?? "").toLowerCase();
      const duplicate = message.includes("duplicate") || message.includes("unique");
      await cp.from("platform_org_connections").update({
        connection_status: "failed",
        metadata: { failure_code: duplicate ? "duplicate_customer_slug" : "remote_provisioning_failed" },
      }).eq("id", connection.id);
      await cp.from("platform_organizations").update({
        lifecycle_status: "archived",
        metadata: {
          source_system: "lifestyle_rivalmap",
          onboarding_status: "provisioning_failed",
          ceo_claim_status: "not_issued",
          hosting_mode: "shared",
          provisioning_failure: duplicate ? "duplicate_customer_slug" : "remote_provisioning_failed",
        },
      }).eq("id", stagingOrg.id);
      await writeAudit(cp, {
        actorId: actor.userId,
        actorEmail: actor.email,
        action: "platform.organization.provision_failed",
        organizationId: stagingOrg.id,
        summary: "Lifestyle workspace provisioning failed.",
        metadata: { failure_code: duplicate ? "duplicate_customer_slug" : "remote_provisioning_failed" },
      });
      return {
        success: false,
        code: duplicate ? "DUPLICATE_SLUG" : undefined,
        error: duplicate
          ? "That workspace slug already exists in Lifestyle Rivalmap."
          : "Lifestyle workspace provisioning failed. No CEO account was created.",
      };
    }
    remoteId = data;
  } catch {
    await cp.from("platform_org_connections").update({
      connection_status: "failed",
      metadata: { failure_code: "remote_adapter_unavailable" },
    }).eq("id", connection.id);
    await cp.from("platform_organizations").update({
      lifecycle_status: "archived",
      metadata: {
        source_system: "lifestyle_rivalmap",
        onboarding_status: "provisioning_failed",
        ceo_claim_status: "not_issued",
        hosting_mode: "shared",
        provisioning_failure: "remote_adapter_unavailable",
      },
    }).eq("id", stagingOrg.id);
    await writeAudit(cp, {
      actorId: actor.userId,
      actorEmail: actor.email,
      action: "platform.organization.provision_failed",
      organizationId: stagingOrg.id,
      summary: "Lifestyle workspace provisioning failed before a customer workspace was returned.",
      metadata: { failure_code: "remote_adapter_unavailable" },
    });
    return { success: false, error: "Lifestyle workspace provisioning could not be reached. No claim code was issued." };
  }

  // The raw claim code is returned once to the authorized admin only.
  // Persist only non-secret metadata and the customer workspace mapping.
  const { error: connectionUpdateError } = await cp
    .from("platform_org_connections")
    .update({
      remote_organization_id: remoteId,
      remote_slug: input.slug,
      connection_status: "connected",
      last_verified_at: new Date().toISOString(),
      metadata: {
        hosting_mode: "shared",
        onboarding_status: "pending_ceo_claim",
        ceo_claim_status: claimCode ? "pending" : "not_issued",
        ...(input.claimEmail ? { claim_email: input.claimEmail } : {}),
        claim_expires_in_days: claimCode ? 30 : null,
        region: input.region,
        timezone: input.timezone,
      },
    })
    .eq("id", connection.id);

  const { error: organizationUpdateError } = await cp
    .from("platform_organizations")
    .update({
      lifecycle_status: "provisioning",
      metadata: {
        source_system: "lifestyle_rivalmap",
        onboarding_status: "pending_ceo_claim",
        ceo_claim_status: claimCode ? "pending" : "not_issued",
        ...(input.claimEmail ? { claim_email: input.claimEmail } : {}),
        hosting_mode: "shared",
        region: input.region,
        timezone: input.timezone,
      },
    })
    .eq("id", stagingOrg.id);

  if (connectionUpdateError || organizationUpdateError) {
    await writeAudit(cp, {
      actorId: actor.userId,
      actorEmail: actor.email,
      action: "platform.organization.sync_degraded",
      organizationId: stagingOrg.id,
      summary: "Lifestyle workspace was created but its Control Plane mapping needs reconciliation.",
      metadata: { remote_organization_id: remoteId },
    });
    revalidatePath("/organizations");
    return {
      success: false,
      error: "The Lifestyle workspace was created, but the Control Plane mapping needs reconciliation. Do not create it again.",
    };
  }

  await writeAudit(cp, {
    actorId: actor.userId,
    actorEmail: actor.email,
    action: "platform.organization.provisioned",
    organizationId: stagingOrg.id,
    summary: claimCode
      ? "A customer workspace was pre-provisioned and an email-bound CEO claim was issued."
      : "A customer workspace was pre-provisioned; CEO claim issuance is pending a confirmed work email.",
    metadata: {
      remote_organization_id: remoteId,
      remote_slug: input.slug,
      ...(input.claimEmail ? { claim_email: input.claimEmail } : {}),
      ceo_claim_status: claimCode ? "pending" : "not_issued",
      hosting_mode: "shared",
    },
  });

  revalidatePath("/organizations");
  revalidatePath("/audit");
  return {
    success: true,
    organizationId: stagingOrg.id,
    remoteOrganizationId: remoteId,
    claimCode: claimCode ?? undefined,
  };
}

export async function issuePlatformCeoClaim(
  organizationId: string,
  claimEmail: string,
): Promise<ActionResult> {
  const actor = await requirePlatformAdmin();
  if (!hasLifestyleAdminConfiguration()) {
    return {
      success: false,
      code: "ADAPTER_NOT_CONFIGURED",
      error: "Add LIFESTYLE_SUPABASE_SECRET_KEY in Vercel before issuing a CEO claim.",
    };
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organizationId)) {
    return { success: false, error: "Choose a valid organization." };
  }
  const email = claimEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { success: false, error: "Enter the authorized CEO's work email." };
  }

  const cp = createControlPlaneAdminClient();
  const { data: organization, error: orgError } = await cp
    .from("platform_organizations")
    .select("id,canonical_name,canonical_slug,metadata")
    .eq("id", organizationId)
    .maybeSingle();
  if (orgError || !organization) return { success: false, error: "Organization could not be loaded." };

  const { data: connection, error: connectionError } = await cp
    .from("platform_org_connections")
    .select("id,remote_organization_id,remote_slug,platform_project_id")
    .eq("platform_organization_id", organizationId)
    .maybeSingle();
  if (connectionError || !connection?.remote_organization_id) {
    return { success: false, error: "The customer workspace connection is not ready." };
  }

  const claimCode = randomBytes(32).toString("hex");
  const lifestyle = createLifestyleAdminClient();
  const { data: expiry, error } = await lifestyle.rpc("platform_issue_workspace_claim", {
    p_organization_id: connection.remote_organization_id,
    p_claim_email: email,
    p_claim_token: claimCode,
    p_validity_days: 30,
    p_actor_email: actor.email,
  });
  if (error || typeof expiry !== "string") {
    return { success: false, error: "A new CEO claim could not be issued. Check that the workspace is still awaiting a claim." };
  }

  const metadata = {
    ...(organization.metadata ?? {}),
    onboarding_status: "pending_ceo_claim",
    ceo_claim_status: "pending",
    claim_email: email,
    claim_expires_at: expiry,
  };
  const { error: orgUpdateError } = await cp
    .from("platform_organizations")
    .update({ lifecycle_status: "provisioning", metadata })
    .eq("id", organizationId);
  const { error: connectionUpdateError } = await cp
    .from("platform_org_connections")
    .update({
      metadata: {
        claim_email: email,
        claim_expires_at: expiry,
        ceo_claim_status: "pending",
        onboarding_status: "pending_ceo_claim",
      },
      last_verified_at: new Date().toISOString(),
    })
    .eq("id", connection.id);

  if (orgUpdateError || connectionUpdateError) {
    await writeAudit(cp, {
      actorId: actor.userId,
      actorEmail: actor.email,
      action: "platform.organization.claim_sync_degraded",
      organizationId,
      summary: "CEO claim was issued in the customer project but the Control Plane metadata needs reconciliation.",
      metadata: { remote_organization_id: connection.remote_organization_id },
    });
    return { success: false, error: "The CEO claim was issued but the Control Plane metadata needs reconciliation. Do not issue another code." };
  }

  await writeAudit(cp, {
    actorId: actor.userId,
    actorEmail: actor.email,
    action: "platform.organization.claim_issued",
    organizationId,
    summary: "A new email-bound CEO claim was issued.",
    metadata: { claim_email: email, expires_at: expiry },
  });

  revalidatePath("/organizations");
  revalidatePath("/organizations/" + organizationId);
  revalidatePath("/audit");
  return { success: true, organizationId, remoteOrganizationId: connection.remote_organization_id, claimCode, expiresAt: expiry };
}

export async function revokePlatformCeoClaim(
  organizationId: string,
): Promise<ActionResult> {
  const actor = await requirePlatformAdmin();
  if (!hasLifestyleAdminConfiguration()) {
    return {
      success: false,
      code: "ADAPTER_NOT_CONFIGURED",
      error: "Add LIFESTYLE_SUPABASE_SECRET_KEY in Vercel before revoking a CEO claim.",
    };
  }
  const cp = createControlPlaneAdminClient();
  const { data: connection, error: connectionError } = await cp
    .from("platform_org_connections")
    .select("id,remote_organization_id")
    .eq("platform_organization_id", organizationId)
    .maybeSingle();
  if (connectionError || !connection?.remote_organization_id) {
    return { success: false, error: "The customer workspace connection is not ready." };
  }

  const lifestyle = createLifestyleAdminClient();
  const { data, error } = await lifestyle.rpc("platform_revoke_workspace_claim", {
    p_organization_id: connection.remote_organization_id,
    p_actor_email: actor.email,
  });
  if (error || data !== true) return { success: false, error: "The pending CEO claim could not be revoked." };

  const { data: organization } = await cp
    .from("platform_organizations")
    .select("metadata")
    .eq("id", organizationId)
    .maybeSingle();
  const metadata = {
    ...(organization?.metadata ?? {}),
    ceo_claim_status: "revoked",
    claim_revoked_at: new Date().toISOString(),
  };

  await cp.from("platform_organizations").update({ metadata }).eq("id", organizationId);
  await cp.from("platform_org_connections").update({
    metadata: { ceo_claim_status: "revoked", claim_revoked_at: new Date().toISOString() },
  }).eq("id", connection.id);

  await writeAudit(cp, {
    actorId: actor.userId,
    actorEmail: actor.email,
    action: "platform.organization.claim_revoked",
    organizationId,
    summary: "The pending CEO claim was revoked.",
    metadata: { remote_organization_id: connection.remote_organization_id },
  });

  revalidatePath("/organizations");
  revalidatePath("/organizations/" + organizationId);
  revalidatePath("/audit");
  return { success: true, organizationId };
}


export type OrganizationHealthCheckItem = {
  key: string;
  label: string;
  status: "pass" | "warning" | "fail";
  detail: string;
};

export type OrganizationHealthMetrics = {
  roles: number;
  permissions: number;
  delegationRules: number;
  enabledPillars: number;
  workspaceSettings: number;
};

export type OrganizationHealthCheckResult =
  | {
      success: true;
      organizationId: string;
      status: "healthy" | "degraded" | "unreachable" | "missing";
      checkedAt: string;
      checks: OrganizationHealthCheckItem[];
      metrics: OrganizationHealthMetrics | null;
      driftItems: string[];
    }
  | { success: false; error: string };

export async function runOrganizationHealthCheck(
  organizationId: string,
): Promise<OrganizationHealthCheckResult> {
  const actor = await requirePlatformAdmin();

  if (!hasLifestyleAdminConfiguration()) {
    return { success: false, error: "Lifestyle customer-project credentials are not configured." };
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organizationId)) {
    return { success: false, error: "Choose a valid organization." };
  }

  const cp = createControlPlaneAdminClient();
  const { data: organization, error: organizationError } = await cp
    .from("platform_organizations")
    .select("id,canonical_name,canonical_slug,metadata")
    .eq("id", organizationId)
    .maybeSingle();

  if (organizationError || !organization) {
    return { success: false, error: "The Control Plane organization could not be loaded." };
  }

  const { data: connection, error: connectionError } = await cp
    .from("platform_org_connections")
    .select("id,platform_project_id,remote_organization_id,remote_slug,connection_status,last_verified_at,metadata")
    .eq("platform_organization_id", organizationId)
    .maybeSingle();

  if (connectionError || !connection?.remote_organization_id) {
    return { success: false, error: "This organization has no mapped customer workspace to check." };
  }

  const { data: project, error: projectError } = await cp
    .from("platform_projects")
    .select("id,code,project_ref")
    .eq("id", connection.platform_project_id)
    .maybeSingle();

  if (projectError || !project || project.project_ref !== LIFESTYLE_PROJECT_REF || project.code !== "lifestyle_rivalmap") {
    return { success: false, error: "This health checker is currently scoped to Lifestyle Rivalmap connections only." };
  }

  const checkedAt = new Date().toISOString();
  const organizationMetadata = (organization.metadata ?? {}) as Record<string, unknown>;
  const connectionMetadata = (connection.metadata ?? {}) as Record<string, unknown>;
  const existingHealth = (connectionMetadata.health_check ?? {}) as Record<string, unknown>;
  const previousStatus = typeof existingHealth.status === "string" ? existingHealth.status : null;
  const lifestyle = createLifestyleAdminClient();

  const { data: remote, error: remoteError } = await lifestyle
    .from("organizations")
    .select("id,name,slug,status,onboarding_status,hosting_mode,region,timezone,created_by,ceo_user_id")
    .eq("id", connection.remote_organization_id)
    .maybeSingle();

  const persist = async (
    status: "healthy" | "degraded" | "unreachable" | "missing",
    checks: OrganizationHealthCheckItem[],
    metrics: OrganizationHealthMetrics | null,
    driftItems: string[],
    remoteFound: boolean,
  ) => {
    const healthSnapshot = {
      status,
      checked_at: checkedAt,
      drift_count: driftItems.length,
      drift_items: driftItems,
      metrics,
      checks,
    };

    const updatePayload: Record<string, unknown> = {
      metadata: { ...connectionMetadata, health_check: healthSnapshot },
    };
    if (remoteFound) {
      updatePayload.connection_status = "connected";
      updatePayload.last_verified_at = checkedAt;
    } else if (status === "missing") {
      updatePayload.connection_status = "disconnected";
    }

    const { error: saveConnectionError } = await cp
      .from("platform_org_connections")
      .update(updatePayload)
      .eq("id", connection.id);
    const { error: saveProjectError } = await cp
      .from("platform_projects")
      .update({ last_health_check_at: checkedAt })
      .eq("id", project.id);

    if (saveConnectionError || saveProjectError) {
      return { success: false as const, error: "The health result was computed but could not be fully saved to the Control Plane." };
    }

    if (status !== "healthy" || previousStatus !== status) {
      await writeAudit(cp, {
        actorId: actor.userId,
        actorEmail: actor.email,
        action: "platform.organization.health_check",
        organizationId,
        summary: status === "healthy"
          ? "The customer workspace health check returned to healthy."
          : "The customer workspace health check detected an issue or configuration drift.",
        metadata: {
          health_status: status,
          drift_count: driftItems.length,
          drift_items: driftItems,
          remote_organization_id: connection.remote_organization_id,
          checked_at: checkedAt,
        },
      });
    }

    revalidatePath("/organizations");
    revalidatePath("/organizations/" + organizationId);
    return {
      success: true as const,
      organizationId,
      status,
      checkedAt,
      checks,
      metrics,
      driftItems,
    };
  };

  if (remoteError) {
    const checks: OrganizationHealthCheckItem[] = [{
      key: "database_connection",
      label: "Customer database connection",
      status: "fail",
      detail: "The customer project could not be reached. The previous connection state has been preserved.",
    }];
    return persist("unreachable", checks, null, ["Customer database is unreachable or did not respond."], false);
  }

  if (!remote) {
    const checks: OrganizationHealthCheckItem[] = [{
      key: "workspace_mapping",
      label: "Mapped customer workspace",
      status: "fail",
      detail: "The stored customer workspace ID does not resolve to an organization in Lifestyle Rivalmap.",
    }];
    return persist("missing", checks, null, ["Mapped customer workspace is missing from Lifestyle Rivalmap."], false);
  }

  const countResults = await Promise.all([
    lifestyle.from("workspace_roles").select("id", { count: "exact", head: true }).eq("organization_id", remote.id),
    lifestyle.from("workspace_role_permissions").select("id", { count: "exact", head: true }).eq("organization_id", remote.id),
    lifestyle.from("role_delegation_rules").select("id", { count: "exact", head: true }).eq("organization_id", remote.id),
    lifestyle.from("workspace_pillars").select("id", { count: "exact", head: true }).eq("organization_id", remote.id).eq("enabled", true),
    lifestyle.from("workspace_settings").select("organization_id", { count: "exact", head: true }).eq("organization_id", remote.id),
  ]);

  const countLabels = ["workspace roles", "role permissions", "delegation rules", "enabled pillars", "workspace settings"];
  const countErrors = countResults.flatMap((result, index) => result.error ? [countLabels[index]] : []);
  const metrics = {
    roles: countResults[0].count ?? 0,
    permissions: countResults[1].count ?? 0,
    delegationRules: countResults[2].count ?? 0,
    enabledPillars: countResults[3].count ?? 0,
    workspaceSettings: countResults[4].count ?? 0,
  };

  const checks: OrganizationHealthCheckItem[] = [];
  const driftItems: string[] = [];
  const addCheck = (
    key: string,
    label: string,
    status: "pass" | "warning" | "fail",
    detail: string,
  ) => {
    checks.push({ key, label, status, detail });
    if (status !== "pass") driftItems.push(label + ": " + detail);
  };

  const normalizedName = (value: unknown) => typeof value === "string" ? value.trim().toLowerCase() : "";
  const normalizedValue = (value: unknown) => typeof value === "string" ? value.trim() : "";

  addCheck(
    "organization_name",
    "Organization name",
    normalizedName(remote.name) === normalizedName(organization.canonical_name) ? "pass" : "fail",
    normalizedName(remote.name) === normalizedName(organization.canonical_name)
      ? "The Control Plane and customer workspace names match."
      : "The canonical name does not match the customer workspace name.",
  );
  addCheck(
    "organization_slug",
    "Workspace slug",
    remote.slug === organization.canonical_slug && remote.slug === connection.remote_slug ? "pass" : "fail",
    remote.slug === organization.canonical_slug && remote.slug === connection.remote_slug
      ? "The canonical slug, connection mapping and customer workspace slug match."
      : "The canonical slug, connection mapping and customer workspace slug do not all match.",
  );

  const expectedRegion = normalizedValue(organizationMetadata.region ?? connectionMetadata.region);
  const expectedTimezone = normalizedValue(organizationMetadata.timezone ?? connectionMetadata.timezone);
  if (expectedRegion) {
    addCheck(
      "region",
      "Workspace region",
      normalizedValue(remote.region) === expectedRegion ? "pass" : "warning",
      normalizedValue(remote.region) === expectedRegion
        ? "The customer workspace region matches the Control Plane."
        : "The customer workspace region differs from the Control Plane metadata.",
    );
  }
  if (expectedTimezone) {
    addCheck(
      "timezone",
      "Workspace timezone",
      normalizedValue(remote.timezone) === expectedTimezone ? "pass" : "warning",
      normalizedValue(remote.timezone) === expectedTimezone
        ? "The customer workspace timezone matches the Control Plane."
        : "The customer workspace timezone differs from the Control Plane metadata.",
    );
  }

  const expectedOnboardingStatus = String(
    organizationMetadata.onboarding_status ?? connectionMetadata.onboarding_status ?? "",
  );
  const actualOnboardingStatus = String(remote.onboarding_status ?? "");
  if (expectedOnboardingStatus) {
    addCheck(
      "onboarding_status",
      "Workspace onboarding state",
      actualOnboardingStatus === expectedOnboardingStatus ? "pass" : "fail",
      actualOnboardingStatus === expectedOnboardingStatus
        ? "The customer onboarding state matches the Control Plane."
        : "The customer onboarding state differs from the Control Plane (" + expectedOnboardingStatus + " vs " + actualOnboardingStatus + ").",
    );
  }

  const expectedClaimStatus = String(
    organizationMetadata.ceo_claim_status ?? connectionMetadata.ceo_claim_status ?? "",
  );
  const claimMatches = expectedClaimStatus === "claimed"
    ? Boolean(remote.ceo_user_id)
    : expectedClaimStatus === "pending" || expectedClaimStatus === "not_issued"
      ? !remote.ceo_user_id
      : true;
  addCheck(
    "ceo_claim_state",
    "CEO ownership state",
    claimMatches ? "pass" : "fail",
    claimMatches
      ? remote.ceo_user_id
        ? "A CEO is assigned in the customer workspace."
        : "No CEO is assigned; this matches the Control Plane claim state."
      : "The CEO assignment in the customer workspace conflicts with the Control Plane claim state.",
  );

  if (countErrors.length) {
    addCheck(
      "workspace_foundation_probe",
      "Workspace foundation counts",
      "fail",
      "Could not inspect: " + countErrors.join(", ") + ".",
    );
  } else {
    addCheck(
      "workspace_roles",
      "Default workspace roles",
      metrics.roles >= 11 ? "pass" : "fail",
      metrics.roles >= 11 ? metrics.roles + " roles found; the 11-role baseline is present." : "Expected at least 11 seeded roles; found " + metrics.roles + ".",
    );
    addCheck(
      "role_permissions",
      "Role permissions",
      metrics.permissions > 0 ? "pass" : "fail",
      metrics.permissions > 0 ? metrics.permissions + " permission rows found." : "No role permission rows were found.",
    );
    addCheck(
      "delegation_rules",
      "Delegation rules",
      metrics.delegationRules > 0 ? "pass" : "fail",
      metrics.delegationRules > 0 ? metrics.delegationRules + " delegation rules found." : "No delegation rules were found.",
    );
    addCheck(
      "enabled_pillars",
      "Enabled intelligence pillars",
      metrics.enabledPillars > 0 ? "pass" : "warning",
      metrics.enabledPillars > 0 ? metrics.enabledPillars + " pillars are enabled." : "No intelligence pillars are currently enabled.",
    );
    addCheck(
      "workspace_settings",
      "Workspace settings",
      metrics.workspaceSettings === 1 ? "pass" : "fail",
      metrics.workspaceSettings === 1
        ? "The workspace has one settings row."
        : "Expected exactly one settings row; found " + metrics.workspaceSettings + ".",
    );
  }

  const status = checks.some((item) => item.status === "fail")
    ? "degraded"
    : checks.some((item) => item.status === "warning")
      ? "degraded"
      : "healthy";

  return persist(status, checks, metrics, driftItems, true);
}


export type WorkspaceReconciliationIssue = {
  key: string;
  severity: "warning" | "error";
  organizationName: string;
  detail: string;
};

export type WorkspaceReconciliationResult =
  | {
      success: true;
      status: "healthy" | "degraded";
      checkedAt: string;
      counts: {
        registeredOrganizations: number;
        remoteWorkspaces: number;
        mappedConnections: number;
        missingMappings: number;
        missingRemoteWorkspaces: number;
        untrackedRemoteWorkspaces: number;
        identityMismatches: number;
        duplicateMappings: number;
      };
      issues: WorkspaceReconciliationIssue[];
    }
  | { success: false; error: string };

export async function runLifestyleWorkspaceReconciliation(): Promise<WorkspaceReconciliationResult> {
  const actor = await requirePlatformAdmin();
  if (!hasLifestyleAdminConfiguration()) {
    return { success: false, error: "Lifestyle customer-project credentials are not configured." };
  }

  const cp = createControlPlaneAdminClient();
  const { data: project, error: projectError } = await cp
    .from("platform_projects")
    .select("id,code,project_ref,metadata")
    .eq("project_ref", LIFESTYLE_PROJECT_REF)
    .maybeSingle();

  if (projectError || !project || project.code !== "lifestyle_rivalmap") {
    return { success: false, error: "Lifestyle Rivalmap is not registered in the Control Plane project registry." };
  }

  const { data: organizationRows, error: organizationsError } = await cp
    .from("platform_organizations")
    .select("id,canonical_name,canonical_slug,metadata")
    .order("canonical_name", { ascending: true });

  if (organizationsError) {
    return { success: false, error: "The Control Plane organization registry could not be read." };
  }

  const { data: connectionRows, error: connectionsError } = await cp
    .from("platform_org_connections")
    .select("id,platform_organization_id,remote_organization_id,remote_slug,connection_status,metadata")
    .eq("platform_project_id", project.id);

  if (connectionsError) {
    return { success: false, error: "Lifestyle workspace mappings could not be read from the Control Plane." };
  }

  const lifestyle = createLifestyleAdminClient();
  const remoteRows: Array<{
    id: string;
    name: string;
    slug: string;
    onboarding_status: string | null;
    ceo_user_id: string | null;
  }> = [];
  const pageSize = 500;
  for (let page = 0; page < 20; page += 1) {
    const { data, error } = await lifestyle
      .from("organizations")
      .select("id,name,slug,onboarding_status,ceo_user_id")
      .order("created_at", { ascending: true })
      .range(page * pageSize, page * pageSize + pageSize - 1);
    if (error) {
      return { success: false, error: "The customer workspace registry could not be read from Lifestyle Rivalmap." };
    }
    remoteRows.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }

  const organizations = organizationRows ?? [];
  const connections = connectionRows ?? [];
  const remoteById = new Map(remoteRows.map((row) => [row.id, row]));
  const connectionsByOrganization = new Map<string, typeof connections>();
  for (const connection of connections) {
    const current = connectionsByOrganization.get(connection.platform_organization_id) ?? [];
    current.push(connection);
    connectionsByOrganization.set(connection.platform_organization_id, current);
  }

  const lifestyleOrganizations = organizations.filter((organization) => {
    const metadata = (organization.metadata ?? {}) as Record<string, unknown>;
    return metadata.source_system === "lifestyle_rivalmap" ||
      connectionsByOrganization.has(organization.id);
  });

  const issues: WorkspaceReconciliationIssue[] = [];
  const addIssue = (
    key: string,
    severity: "warning" | "error",
    organizationName: string,
    detail: string,
  ) => issues.push({ key, severity, organizationName, detail });

  const referencedRemoteIds = new Map<string, string[]>();
  let mappedConnections = 0;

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
    const references = referencedRemoteIds.get(connection.remote_organization_id) ?? [];
    references.push(organization.canonical_name);
    referencedRemoteIds.set(connection.remote_organization_id, references);

    const remote = remoteById.get(connection.remote_organization_id);
    if (!remote) {
      addIssue("missing_remote_workspace", "error", organization.canonical_name, "The mapped customer organization ID does not exist in Lifestyle Rivalmap.");
      continue;
    }

    if (remote.name.trim().toLowerCase() !== organization.canonical_name.trim().toLowerCase()) {
      addIssue("name_mismatch", "warning", organization.canonical_name, "The canonical organization name differs from the customer workspace name (" + remote.name + ").");
    }
    if (remote.slug !== organization.canonical_slug || remote.slug !== connection.remote_slug) {
      addIssue("slug_mismatch", "error", organization.canonical_name, "The canonical slug, stored connection slug and customer workspace slug do not all match.");
    }

    const metadata = (organization.metadata ?? {}) as Record<string, unknown>;
    const claimStatus = String(metadata.ceo_claim_status ?? "");
    const ceoAssigned = Boolean(remote.ceo_user_id);
    const expectedOnboarding = String(metadata.onboarding_status ?? "");
    if (expectedOnboarding && remote.onboarding_status !== expectedOnboarding) {
      addIssue("onboarding_mismatch", "error", organization.canonical_name, "Customer onboarding state (" + String(remote.onboarding_status ?? "unset") + ") differs from Control Plane state (" + expectedOnboarding + ").");
    }
    if ((claimStatus === "claimed" && !ceoAssigned) ||
        ((claimStatus === "pending" || claimStatus === "not_issued") && ceoAssigned)) {
      addIssue("ceo_claim_mismatch", "error", organization.canonical_name, "CEO assignment in the customer workspace conflicts with the Control Plane claim state.");
    }
  }

  for (const [remoteId, names] of referencedRemoteIds) {
    if (names.length > 1) {
      addIssue("duplicate_remote_mapping", "error", names.join(", "), "Multiple Control Plane organizations point to the same customer workspace ID (" + remoteId + ").");
    }
  }

  const mappedRemoteIds = new Set(referencedRemoteIds.keys());
  for (const remote of remoteRows) {
    if (!mappedRemoteIds.has(remote.id)) {
      addIssue("untracked_remote_workspace", "warning", remote.name, "This customer workspace has no matching Control Plane connection. No automatic import or deletion was attempted.");
    }
  }

  const checkedAt = new Date().toISOString();
  const counts = {
    registeredOrganizations: lifestyleOrganizations.length,
    remoteWorkspaces: remoteRows.length,
    mappedConnections,
    missingMappings: issues.filter((issue) => issue.key === "missing_mapping" || issue.key === "missing_remote_id").length,
    missingRemoteWorkspaces: issues.filter((issue) => issue.key === "missing_remote_workspace").length,
    untrackedRemoteWorkspaces: issues.filter((issue) => issue.key === "untracked_remote_workspace").length,
    identityMismatches: issues.filter((issue) => issue.key === "name_mismatch" || issue.key === "slug_mismatch").length,
    duplicateMappings: issues.filter((issue) => issue.key === "multiple_connections" || issue.key === "duplicate_remote_mapping").length,
  };
  const status = issues.length > 0 ? "degraded" : "healthy";

  const currentProjectMetadata = (project.metadata ?? {}) as Record<string, unknown>;
  const { error: projectSaveError } = await cp
    .from("platform_projects")
    .update({
      metadata: {
        ...currentProjectMetadata,
        workspace_reconciliation: {
          status,
          checked_at: checkedAt,
          counts,
          issue_count: issues.length,
        },
      },
      last_health_check_at: checkedAt,
    })
    .eq("id", project.id);

  if (projectSaveError) {
    return { success: false, error: "The reconciliation ran, but its project-level summary could not be saved." };
  }

  const { error: auditError } = await cp.from("admin_audit_events").insert({
    actor_user_id: actor.userId,
    actor_email: actor.email,
    action: "platform.project.workspace_reconciliation",
    target_type: "platform_project",
    target_id: project.id,
    project_code: "lifestyle_rivalmap",
    summary: status === "healthy"
      ? "Lifestyle customer workspaces were reconciled with the Control Plane; no mapping drift was found."
      : "Lifestyle customer workspaces were reconciled with the Control Plane; mapping issues require review.",
    metadata: { status, checked_at: checkedAt, counts, issues },
  });

  if (auditError) {
    return { success: false, error: "The reconciliation completed and was saved, but its audit event could not be recorded." };
  }

  revalidatePath("/organizations");
  revalidatePath("/audit");
  return { success: true, status, checkedAt, counts, issues };
}
