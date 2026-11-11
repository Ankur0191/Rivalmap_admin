import "server-only";

import { createControlPlaneAdminClient } from "@/lib/supabase/admin";
import { createLifestyleAdminClient } from "@/lib/supabase/lifestyle-admin";

const LIFESTYLE_PROJECT_CODE = "lifestyle_rivalmap";

export type InjectionOrganizationOption = {
  id: string;
  platformOrganizationId: string;
  name: string;
  slug: string;
};

export type InjectionPillarOption = {
  id: string;
  code: string;
  name: string;
};

export type InjectionCompetitorOption = {
  id: string;
  name: string;
  domain: string | null;
};

export type InjectionSourceOption = {
  id: string;
  name: string;
  url: string | null;
  type: string;
  trustLevel: string;
};

export type IntelligenceInjectionOptions = {
  organizations: InjectionOrganizationOption[];
  selectedOrganizationId: string;
  pillars: InjectionPillarOption[];
  competitors: InjectionCompetitorOption[];
  sources: InjectionSourceOption[];
  error: string | null;
};

export async function getIntelligenceInjectionOptions(
  requestedOrganizationId?: string,
): Promise<IntelligenceInjectionOptions> {
  const empty = (error: string | null): IntelligenceInjectionOptions => ({
    organizations: [],
    selectedOrganizationId: "",
    pillars: [],
    competitors: [],
    sources: [],
    error,
  });

  const controlPlane = createControlPlaneAdminClient();
  const lifestyle = createLifestyleAdminClient();

  const { data: project, error: projectError } = await controlPlane
    .from("platform_projects")
    .select("id,display_name,lifecycle_status")
    .eq("code", LIFESTYLE_PROJECT_CODE)
    .maybeSingle();

  if (projectError || !project || project.lifecycle_status !== "active") {
    return empty("Lifestyle Rivalmap is not registered as an active Control Plane project.");
  }

  const { data: connections, error: connectionError } = await controlPlane
    .from("platform_org_connections")
    .select("platform_organization_id,remote_organization_id,connection_status")
    .eq("platform_project_id", project.id)
    .eq("connection_status", "connected")
    .not("remote_organization_id", "is", null);

  if (connectionError) return empty("Connected Lifestyle workspaces could not be resolved.");

  const connectionRows = (connections ?? []).filter(
    (row) => typeof row.remote_organization_id === "string",
  );
  if (!connectionRows.length) return empty("No connected Lifestyle customer workspaces are available.");

  const remoteIds = [...new Set(connectionRows.map((row) => row.remote_organization_id as string))];
  const platformIds = [...new Set(connectionRows.map((row) => row.platform_organization_id as string))];

  const [{ data: platformOrganizations, error: platformOrganizationsError }, { data: customerOrganizations, error: customerOrganizationsError }] = await Promise.all([
    controlPlane
      .from("platform_organizations")
      .select("id,canonical_name,canonical_slug")
      .in("id", platformIds),
    lifestyle
      .from("organizations")
      .select("id,name,slug,status")
      .in("id", remoteIds)
      .eq("status", "active")
      .order("name", { ascending: true }),
  ]);

  if (platformOrganizationsError || customerOrganizationsError) {
    return empty("Connected organisation details could not be loaded.");
  }

  const platformById = new Map(
    (platformOrganizations ?? []).map((row) => [row.id as string, row]),
  );
  const connectionByRemoteId = new Map(
    connectionRows.map((row) => [
      row.remote_organization_id as string,
      row.platform_organization_id as string,
    ]),
  );

  const organizations: InjectionOrganizationOption[] = (customerOrganizations ?? []).flatMap((row) => {
    const platformOrganizationId = connectionByRemoteId.get(row.id as string);
    const platform = platformById.get(platformOrganizationId ?? "");
    if (!platform || !platformOrganizationId) return [];
    return [{
      id: row.id as string,
      platformOrganizationId,
      name: platform.canonical_name as string,
      slug: platform.canonical_slug as string,
    }];
  });

  const selectedOrganizationId = organizations.some((row) => row.id === requestedOrganizationId)
    ? requestedOrganizationId as string
    : organizations[0]?.id ?? "";

  if (!selectedOrganizationId) {
    return { ...empty("No active connected Lifestyle workspaces are available."), organizations };
  }

  const [{ data: enabledRows, error: enabledError }, { data: pillarRows, error: pillarError }, { data: competitorRows, error: competitorError }, { data: sourceRows, error: sourceError }] = await Promise.all([
    lifestyle
      .from("workspace_pillars")
      .select("pillar_id")
      .eq("organization_id", selectedOrganizationId)
      .eq("enabled", true),
    lifestyle
      .from("pillars")
      .select("id,code,name,is_active")
      .eq("is_active", true)
      .order("sort_order", { ascending: true }),
    lifestyle
      .from("competitors")
      .select("id,name,domain")
      .eq("organization_id", selectedOrganizationId)
      .neq("status", "archived")
      .order("name", { ascending: true })
      .limit(1000),
    lifestyle
      .from("intelligence_sources")
      .select("id,source_name,source_url,source_type,trust_level")
      .eq("organization_id", selectedOrganizationId)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);

  if (enabledError || pillarError || competitorError || sourceError) {
    return {
      organizations,
      selectedOrganizationId,
      pillars: [],
      competitors: [],
      sources: [],
      error: "Workspace pillar, competitor or source configuration could not be loaded.",
    };
  }

  const enabledPillarIds = new Set((enabledRows ?? []).map((row) => row.pillar_id as string));
  return {
    organizations,
    selectedOrganizationId,
    pillars: (pillarRows ?? [])
      .filter((row) => enabledPillarIds.has(row.id as string))
      .map((row) => ({ id: row.id as string, code: row.code as string, name: row.name as string })),
    competitors: (competitorRows ?? []).map((row) => ({
      id: row.id as string,
      name: row.name as string,
      domain: row.domain as string | null,
    })),
    sources: (sourceRows ?? []).map((row) => ({
      id: row.id as string,
      name: row.source_name as string,
      url: row.source_url as string | null,
      type: row.source_type as string,
      trustLevel: row.trust_level as string,
    })),
    error: null,
  };
}
