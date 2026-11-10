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
