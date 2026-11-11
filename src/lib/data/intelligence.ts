import "server-only";

import { createControlPlaneAdminClient, hasControlPlaneConfiguration } from "@/lib/supabase/admin";
import { createLifestyleAdminClient, hasLifestyleAdminConfiguration } from "@/lib/supabase/lifestyle-admin";

const LIFESTYLE_PROJECT_CODE = "lifestyle_rivalmap";
const PAGE_SIZE = 25;
const CATEGORY_SCAN_PAGE_SIZE = 1000;
const MAX_CATEGORY_SCAN_PAGES = 20;

export type IntelligenceExplorerFilters = {
  organizationId?: string;
  pillarId?: string;
  category?: string;
  itemType?: string;
  verificationStatus?: string;
  search?: string;
  page?: number;
};

export type IntelligenceExplorerOrganization = {
  id: string;
  name: string;
  slug: string;
  status: string;
  projectName: string;
};

export type IntelligenceExplorerPillar = {
  id: string;
  code: string;
  name: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
  enabledOrganizationIds: string[];
};

export type IntelligenceExplorerRecord = {
  id: string;
  organizationId: string;
  organizationName: string;
  pillarId: string;
  pillarName: string;
  competitorName: string | null;
  sourceName: string | null;
  sourceType: string | null;
  sourceTrustLevel: string | null;
  recordKey: string | null;
  title: string;
  summary: string | null;
  itemType: string;
  category: string | null;
  severity: string;
  confidence: number | null;
  verificationStatus: string;
  sourceTitle: string | null;
  sourceUrl: string | null;
  sourcePublishedAt: string | null;
  detectedAt: string;
  eventDate: string | null;
  geography: string | null;
  businessLine: string | null;
  functionArea: string | null;
  whyItMatters: string | null;
  implication: string | null;
  recommendedAction: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type IntelligenceExplorerData = {
  configured: boolean;
  connectionMessage: string | null;
  organizations: IntelligenceExplorerOrganization[];
  pillars: IntelligenceExplorerPillar[];
  categories: string[];
  itemTypes: string[];
  records: IntelligenceExplorerRecord[];
  totalRecordCount: number;
  filteredRecordCount: number;
  page: number;
  pageSize: number;
};

type ConnectedOrganization = IntelligenceExplorerOrganization & {
  canonicalName: string;
};

type PillarRow = {
  id: string;
  code: string;
  name: string;
  description: string;
  sort_order: number;
  is_active: boolean;
};

type WorkspacePillarRow = {
  organization_id: string;
  pillar_id: string;
  enabled: boolean;
};

type IntelligenceItemRow = {
  id: string;
  organization_id: string;
  pillar_id: string;
  competitor_id: string | null;
  source_id: string | null;
  record_key: string | null;
  title: string;
  summary: string | null;
  item_type: string;
  category: string | null;
  severity: string;
  confidence: number | string | null;
  verification_status: string;
  source_title: string | null;
  source_url: string | null;
  source_published_at: string | null;
  detected_at: string;
  event_date: string | null;
  geography: string | null;
  business_line: string | null;
  function_area: string | null;
  why_it_matters: string | null;
  implication: string | null;
  recommended_action: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

type IntelligenceSourceRow = {
  id: string;
  source_name: string;
  source_url: string | null;
  source_type: string;
  trust_level: string;
};

type CompetitorRow = {
  id: string;
  name: string;
};

async function getConnectedLifestyleOrganizations(): Promise<{
  organizations: ConnectedOrganization[];
  error: string | null;
}> {
  if (!hasControlPlaneConfiguration()) {
    return { organizations: [], error: "The Control Plane connection is not configured." };
  }
  if (!hasLifestyleAdminConfiguration()) {
    return { organizations: [], error: "The server-side Lifestyle Rivalmap adapter is not configured." };
  }

  const controlPlane = createControlPlaneAdminClient();
  const { data: project, error: projectError } = await controlPlane
    .from("platform_projects")
    .select("id,display_name,project_ref,lifecycle_status")
    .eq("code", LIFESTYLE_PROJECT_CODE)
    .maybeSingle();

  if (projectError || !project || project.lifecycle_status !== "active") {
    return { organizations: [], error: "Lifestyle Rivalmap is not available as an active Control Plane project." };
  }

  const { data: connections, error: connectionError } = await controlPlane
    .from("platform_org_connections")
    .select("platform_organization_id,remote_organization_id,connection_status")
    .eq("platform_project_id", project.id)
    .eq("connection_status", "connected")
    .not("remote_organization_id", "is", null);

  if (connectionError) {
    return { organizations: [], error: "Connected Lifestyle workspaces could not be resolved from the Control Plane." };
  }

  const rows = (connections ?? []).filter(
    (connection) => typeof connection.remote_organization_id === "string",
  );
  if (!rows.length) {
    return {
      organizations: [],
      error: "No customer workspaces are currently connected to the Lifestyle Rivalmap project.",
    };
  }

  const platformOrganizationIds = [...new Set(rows.map((row) => row.platform_organization_id))];
  const remoteOrganizationIds = [...new Set(rows.map((row) => row.remote_organization_id as string))];

  const [{ data: canonicalOrganizations, error: canonicalError }, lifestyle] = await Promise.all([
    controlPlane
      .from("platform_organizations")
      .select("id,canonical_name,canonical_slug")
      .in("id", platformOrganizationIds),
    Promise.resolve(createLifestyleAdminClient()),
  ]);

  if (canonicalError) {
    return { organizations: [], error: "Canonical organization names could not be loaded from the Control Plane." };
  }

  const { data: remoteOrganizations, error: remoteError } = await lifestyle
    .from("organizations")
    .select("id,name,slug,status")
    .in("id", remoteOrganizationIds)
    .order("name", { ascending: true });

  if (remoteError) {
    return { organizations: [], error: "The connected customer workspace directory could not be read." };
  }

  const canonicalById = new Map(
    (canonicalOrganizations ?? []).map((organization) => [
      organization.id,
      organization.canonical_name as string,
    ]),
  );
  const connectionByRemoteId = new Map(
    rows.map((connection) => [
      connection.remote_organization_id as string,
      connection.platform_organization_id as string,
    ]),
  );

  const organizations = (remoteOrganizations ?? []).map((organization) => {
    const platformOrganizationId = connectionByRemoteId.get(organization.id);
    return {
      id: organization.id as string,
      name: (canonicalById.get(platformOrganizationId ?? "") || organization.name) as string,
      canonicalName: (canonicalById.get(platformOrganizationId ?? "") || organization.name) as string,
      slug: organization.slug as string,
      status: organization.status as string,
      projectName: project.display_name as string,
    };
  });

  return { organizations, error: null };
}

function safeConfidence(value: number | string | null): number | null {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

async function mapIntelligenceItems(
  lifestyle: ReturnType<typeof createLifestyleAdminClient>,
  rows: IntelligenceItemRow[],
  organizations: ConnectedOrganization[],
  pillars: PillarRow[],
): Promise<IntelligenceExplorerRecord[]> {
  const sourceIds = [...new Set(rows.map((row) => row.source_id).filter((id): id is string => Boolean(id)))];
  const competitorIds = [...new Set(rows.map((row) => row.competitor_id).filter((id): id is string => Boolean(id)))];

  const [sourceResult, competitorResult] = await Promise.all([
    sourceIds.length
      ? lifestyle.from("intelligence_sources").select("id,source_name,source_url,source_type,trust_level").in("id", sourceIds)
      : Promise.resolve({ data: [], error: null }),
    competitorIds.length
      ? lifestyle.from("competitors").select("id,name").in("id", competitorIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const sources = new Map(
    ((sourceResult.data ?? []) as IntelligenceSourceRow[]).map((source) => [source.id, source]),
  );
  const competitors = new Map(
    ((competitorResult.data ?? []) as CompetitorRow[]).map((competitor) => [competitor.id, competitor.name]),
  );
  const organizationById = new Map(organizations.map((organization) => [organization.id, organization.name]));
  const pillarById = new Map(pillars.map((pillar) => [pillar.id, pillar.name]));

  return rows.map((row) => {
    const source = row.source_id ? sources.get(row.source_id) : undefined;
    return {
      id: row.id,
      organizationId: row.organization_id,
      organizationName: organizationById.get(row.organization_id) ?? "Connected workspace",
      pillarId: row.pillar_id,
      pillarName: pillarById.get(row.pillar_id) ?? "Unmapped pillar",
      competitorName: row.competitor_id ? competitors.get(row.competitor_id) ?? null : null,
      sourceName: source?.source_name ?? row.source_title,
      sourceType: source?.source_type ?? null,
      sourceTrustLevel: source?.trust_level ?? null,
      recordKey: row.record_key,
      title: row.title,
      summary: row.summary,
      itemType: row.item_type,
      category: row.category,
      severity: row.severity,
      confidence: safeConfidence(row.confidence),
      verificationStatus: row.verification_status,
      sourceTitle: row.source_title,
      sourceUrl: row.source_url ?? source?.source_url ?? null,
      sourcePublishedAt: row.source_published_at,
      detectedAt: row.detected_at,
      eventDate: row.event_date,
      geography: row.geography,
      businessLine: row.business_line,
      functionArea: row.function_area,
      whyItMatters: row.why_it_matters,
      implication: row.implication,
      recommendedAction: row.recommended_action,
      metadata: row.metadata ?? {},
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });
}

function emptyExplorerData(
  organizations: IntelligenceExplorerOrganization[],
  error: string | null,
  page: number,
): IntelligenceExplorerData {
  return {
    configured: !error,
    connectionMessage: error,
    organizations,
    pillars: [],
    categories: [],
    itemTypes: [],
    records: [],
    totalRecordCount: 0,
    filteredRecordCount: 0,
    page,
    pageSize: PAGE_SIZE,
  };
}

export async function getIntelligenceExplorerData(
  filters: IntelligenceExplorerFilters = {},
): Promise<IntelligenceExplorerData> {
  const pageRequested = Number.isInteger(filters.page) && (filters.page ?? 0) >= 0 ? filters.page ?? 0 : 0;
  const connected = await getConnectedLifestyleOrganizations();
  if (connected.error || !connected.organizations.length) {
    return emptyExplorerData(connected.organizations, connected.error, 0);
  }

  const organizations = connected.organizations;
  const organizationIds = organizations.map((organization) => organization.id);
  const lifestyle = createLifestyleAdminClient();

  const [pillarResult, workspacePillarResult, categoryScan] = await Promise.all([
    lifestyle
      .from("pillars")
      .select("id,code,name,description,sort_order,is_active")
      .order("sort_order", { ascending: true }),
    lifestyle
      .from("workspace_pillars")
      .select("organization_id,pillar_id,enabled")
      .in("organization_id", organizationIds),
    (async () => {
      const categories = new Set<string>();
      const itemTypes = new Set<string>();
      for (let page = 0; page < MAX_CATEGORY_SCAN_PAGES; page += 1) {
        const { data, error } = await lifestyle
          .from("intelligence_items")
          .select("category,item_type")
          .in("organization_id", organizationIds)
          .order("category", { ascending: true })
          .range(page * CATEGORY_SCAN_PAGE_SIZE, (page + 1) * CATEGORY_SCAN_PAGE_SIZE - 1);
        if (error) return { categories: [] as string[], itemTypes: [] as string[], error: true };
        const batch = data ?? [];
        for (const row of batch) {
          if (typeof row.category === "string" && row.category.trim()) categories.add(row.category.trim());
          if (typeof row.item_type === "string" && row.item_type.trim()) itemTypes.add(row.item_type.trim());
        }
        if (batch.length < CATEGORY_SCAN_PAGE_SIZE) break;
      }
      return {
        categories: [...categories].sort((a, b) => a.localeCompare(b)),
        itemTypes: [...itemTypes].sort((a, b) => a.localeCompare(b)),
        error: false,
      };
    })(),
  ]);

  if (pillarResult.error || workspacePillarResult.error || categoryScan.error) {
    return {
      ...emptyExplorerData(organizations, "Pillar configuration or intelligence filters could not be loaded.", 0),
      configured: true,
    };
  }

  const pillarRows = (pillarResult.data ?? []) as PillarRow[];
  const workspaceRows = (workspacePillarResult.data ?? []) as WorkspacePillarRow[];
  const enabledOrganizationIdsByPillar = new Map<string, string[]>();
  for (const row of workspaceRows) {
    if (!row.enabled) continue;
    const enabled = enabledOrganizationIdsByPillar.get(row.pillar_id) ?? [];
    enabled.push(row.organization_id);
    enabledOrganizationIdsByPillar.set(row.pillar_id, enabled);
  }

  const pillars: IntelligenceExplorerPillar[] = pillarRows.map((pillar) => ({
    id: pillar.id,
    code: pillar.code,
    name: pillar.name,
    description: pillar.description,
    sortOrder: pillar.sort_order,
    isActive: pillar.is_active,
    enabledOrganizationIds: enabledOrganizationIdsByPillar.get(pillar.id) ?? [],
  }));

  const organizationFilter = filters.organizationId && organizationIds.includes(filters.organizationId)
    ? filters.organizationId
    : undefined;
  const pillarFilter = filters.pillarId && pillarRows.some((pillar) => pillar.id === filters.pillarId)
    ? filters.pillarId
    : undefined;
  const categoryFilter = filters.category && categoryScan.categories.includes(filters.category)
    ? filters.category
    : undefined;
  const typeFilter = filters.itemType && categoryScan.itemTypes.includes(filters.itemType)
    ? filters.itemType
    : undefined;
  const statusFilter = filters.verificationStatus?.trim().slice(0, 40);
  const search = filters.search?.trim().replace(/[(),\\]/g, " ").slice(0, 100) ?? "";

  let itemQuery = lifestyle
    .from("intelligence_items")
    .select(
      "id,organization_id,pillar_id,competitor_id,source_id,record_key,title,summary,item_type,category,severity,confidence,verification_status,source_title,source_url,source_published_at,detected_at,event_date,geography,business_line,function_area,why_it_matters,implication,recommended_action,metadata,created_at,updated_at",
      { count: "exact" },
    )
    .in("organization_id", organizationFilter ? [organizationFilter] : organizationIds);

  if (pillarFilter) itemQuery = itemQuery.eq("pillar_id", pillarFilter);
  if (categoryFilter) itemQuery = itemQuery.eq("category", categoryFilter);
  if (typeFilter) itemQuery = itemQuery.eq("item_type", typeFilter);
  if (statusFilter) itemQuery = itemQuery.eq("verification_status", statusFilter);
  if (search) {
    const pattern = "%" + search + "%";
    itemQuery = itemQuery.or(
      "title.ilike." + pattern +
      ",summary.ilike." + pattern +
      ",source_title.ilike." + pattern +
      ",source_url.ilike." + pattern,
    );
  }

  const requestedPage = Math.min(pageRequested, 100000);
  const { data: itemRows, error: itemsError, count } = await itemQuery
    .order("updated_at", { ascending: false })
    .range(requestedPage * PAGE_SIZE, requestedPage * PAGE_SIZE + PAGE_SIZE - 1);

  if (itemsError) {
    return {
      ...emptyExplorerData(organizations, "Intelligence records could not be loaded from the connected customer project.", 0),
      configured: true,
      pillars,
      categories: categoryScan.categories,
      itemTypes: categoryScan.itemTypes,
    };
  }

  const { count: totalRecordCount, error: totalCountError } = await lifestyle
    .from("intelligence_items")
    .select("id", { count: "exact", head: true })
    .in("organization_id", organizationIds);

  const records = await mapIntelligenceItems(
    lifestyle,
    (itemRows ?? []) as IntelligenceItemRow[],
    organizations,
    pillarRows,
  );

  const filteredRecordCount = count ?? records.length;
  const lastPage = Math.max(0, Math.ceil(filteredRecordCount / PAGE_SIZE) - 1);

  return {
    configured: true,
    connectionMessage: totalCountError ? "Some summary counts may be unavailable." : null,
    organizations,
    pillars,
    categories: categoryScan.categories,
    itemTypes: categoryScan.itemTypes,
    records: requestedPage > lastPage ? [] : records,
    totalRecordCount: totalCountError ? filteredRecordCount : totalRecordCount ?? 0,
    filteredRecordCount,
    page: requestedPage,
    pageSize: PAGE_SIZE,
  };
}

export async function getIntelligenceRecordById(
  recordId: string,
): Promise<IntelligenceExplorerRecord | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(recordId)) {
    return null;
  }

  const connected = await getConnectedLifestyleOrganizations();
  if (connected.error || !connected.organizations.length) return null;

  const organizations = connected.organizations;
  const organizationIds = organizations.map((organization) => organization.id);
  const lifestyle = createLifestyleAdminClient();

  const [{ data: item, error: itemError }, { data: pillarRows, error: pillarError }] = await Promise.all([
    lifestyle
      .from("intelligence_items")
      .select(
        "id,organization_id,pillar_id,competitor_id,source_id,record_key,title,summary,item_type,category,severity,confidence,verification_status,source_title,source_url,source_published_at,detected_at,event_date,geography,business_line,function_area,why_it_matters,implication,recommended_action,metadata,created_at,updated_at",
      )
      .eq("id", recordId)
      .in("organization_id", organizationIds)
      .maybeSingle(),
    lifestyle
      .from("pillars")
      .select("id,code,name,description,sort_order,is_active")
      .order("sort_order", { ascending: true }),
  ]);

  if (itemError || pillarError || !item) return null;
  const mapped = await mapIntelligenceItems(
    lifestyle,
    [item as IntelligenceItemRow],
    organizations,
    (pillarRows ?? []) as PillarRow[],
  );
  return mapped[0] ?? null;
}
