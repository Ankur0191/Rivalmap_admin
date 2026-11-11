import "server-only";

import {
  createControlPlaneAdminClient,
  hasControlPlaneConfiguration,
} from "@/lib/supabase/admin";

export type OrganizationConnection = {
  id: string;
  projectCode: string;
  projectName: string;
  projectRef: string;
  remoteOrganizationId: string | null;
  remoteSlug: string | null;
  status: string;
  lastVerifiedAt: string | null;
  metadata: Record<string, unknown>;
  projectMetadata: Record<string, unknown>;
  projectLastHealthCheckAt: string | null;
};

export type OrganizationDirectoryItem = {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  lifecycleStatus: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  connections: OrganizationConnection[];
};

export async function getOrganizationDirectory(): Promise<OrganizationDirectoryItem[]> {
  if (!hasControlPlaneConfiguration()) return [];

  const db = createControlPlaneAdminClient();
  const { data: organizations, error: organizationError } = await db
    .from("platform_organizations")
    .select("id,canonical_name,canonical_slug,industry,lifecycle_status,metadata,created_at,updated_at")
    .order("canonical_name", { ascending: true });

  if (organizationError) {
    throw new Error("The organization directory could not be loaded.");
  }

  const rows = organizations ?? [];
  if (!rows.length) return [];

  const organizationIds = rows.map((row) => row.id);
  const { data: links, error: linksError } = await db
    .from("platform_org_connections")
    .select("id,platform_organization_id,platform_project_id,remote_organization_id,remote_slug,connection_status,last_verified_at,metadata")
    .in("platform_organization_id", organizationIds);

  if (linksError) {
    throw new Error("Organization project connections could not be loaded.");
  }

  const projectIds = [...new Set((links ?? []).map((link) => link.platform_project_id))];
  const { data: projects, error: projectsError } = projectIds.length
    ? await db
        .from("platform_projects")
        .select("id,code,display_name,project_ref,metadata,last_health_check_at")
        .in("id", projectIds)
    : { data: [], error: null };

  if (projectsError) {
    throw new Error("Connected project details could not be loaded.");
  }

  const projectById = new Map(
    (projects ?? []).map((project) => [project.id, project]),
  );
  const linksByOrganization = new Map<string, OrganizationConnection[]>();

  for (const link of links ?? []) {
    const project = projectById.get(link.platform_project_id);
    if (!project) continue;
    const connection: OrganizationConnection = {
      id: link.id,
      projectCode: project.code,
      projectName: project.display_name,
      projectRef: project.project_ref,
      remoteOrganizationId: link.remote_organization_id,
      remoteSlug: link.remote_slug,
      status: link.connection_status,
      lastVerifiedAt: link.last_verified_at,
      metadata: (link.metadata ?? {}) as Record<string, unknown>,
      projectMetadata: (project.metadata ?? {}) as Record<string, unknown>,
      projectLastHealthCheckAt: project.last_health_check_at,
    };
    const current = linksByOrganization.get(link.platform_organization_id) ?? [];
    current.push(connection);
    linksByOrganization.set(link.platform_organization_id, current);
  }

  return rows.map((row) => ({
    id: row.id,
    name: row.canonical_name,
    slug: row.canonical_slug,
    industry: row.industry,
    lifecycleStatus: row.lifecycle_status,
    metadata: (row.metadata ?? {}) as Record<string, unknown>,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    connections: linksByOrganization.get(row.id) ?? [],
  }));
}
