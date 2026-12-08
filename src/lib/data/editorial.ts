import "server-only";

import { createControlPlaneAdminClient, hasControlPlaneConfiguration } from "@/lib/supabase/admin";
import { createTICAdminClient, hasTICAdminConfiguration } from "@/lib/supabase/tic-admin";

const TIC_PROJECT_CODE = "tic_rivalmap";
const PAGE_SIZE = 15;
const REVIEW_STATUSES = ["needs_date_verification", "needs_classification", "low_confidence_review"] as const;

export type EditorialStatus =
  | "needs_review"
  | "needs_date_verification"
  | "needs_classification"
  | "low_confidence_review"
  | "auto_classified"
  | "approved"
  | "rejected"
  | "needs_research"
  | "deferred"
  | "all";

export type EditorialItem = {
  article_id: string;
  source_name: string;
  source_url: string;
  article_url: string;
  title: string;
  content: string;
  published_at: string | null;
  discovered_at: string;
  date_source: string;
  reliability: number;
  owner_company_id: string | null;
  owner_company_name: string | null;
  event_id: string | null;
  company_id: string | null;
  company_name: string | null;
  event_type: string | null;
  category: string | null;
  event_confidence: number | null;
  event_summary: string | null;
  event_target: string | null;
  publication_status: string | null;
  decision_status: string | null;
  event_type_override: string | null;
  company_id_override: string | null;
  company_name_override: string | null;
  decision_note: string | null;
  reviewer_email: string | null;
  reviewed_at: string | null;
  queue_status: string;
};

export type EditorialCompany = { id: string; name: string };

export type EditorialSourceHealth = {
  source_id: string;
  source_name: string;
  source_url: string;
  status: string;
  last_attempt_at: string | null;
  last_success_at: string | null;
  last_handler: string | null;
  candidate_count: number;
  article_count: number;
  latest_verified_published_at: string | null;
  consecutive_failures: number;
  last_error: string | null;
};

export type EditorialRun = {
  id: string;
  source_name: string;
  status: string;
  started_at: string;
  completed_at: string | null;
  candidate_count: number;
  article_count: number;
  error_summary: string | null;
};

export type EditorialDashboardData = {
  configured: boolean;
  connectionMessage: string | null;
  organizationName: string;
  organizationId: string | null;
  platformOrganizationId: string | null;
  records: EditorialItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  counts: {
    needsReview: number;
    needsDateVerification: number;
    needsClassification: number;
    lowConfidence: number;
    autoClassified: number;
    approved: number;
    rejected: number;
    needsResearch: number;
    deferred: number;
  };
  companies: EditorialCompany[];
  sourceHealth: EditorialSourceHealth[];
  recentRuns: EditorialRun[];
};

function emptyData(message: string, organizationName = "Bureau Veritas"): EditorialDashboardData {
  return {
    configured: false,
    connectionMessage: message,
    organizationName,
    organizationId: null,
    platformOrganizationId: null,
    records: [],
    totalCount: 0,
    page: 0,
    pageSize: PAGE_SIZE,
    counts: {
      needsReview: 0,
      needsDateVerification: 0,
      needsClassification: 0,
      lowConfidence: 0,
      autoClassified: 0,
      approved: 0,
      rejected: 0,
      needsResearch: 0,
      deferred: 0,
    },
    companies: [],
    sourceHealth: [],
    recentRuns: [],
  };
}

async function countStatus(client: ReturnType<typeof createTICAdminClient>, status: string): Promise<number> {
  const { count, error } = await client
    .from("news_editorial_review_queue")
    .select("article_id", { count: "exact", head: true })
    .eq("queue_status", status);
  return error ? 0 : count ?? 0;
}

export async function getEditorialDashboardData(filters: {
  status?: EditorialStatus;
  search?: string;
  page?: number;
} = {}): Promise<EditorialDashboardData> {
  if (!hasControlPlaneConfiguration()) {
    return emptyData("The Control Plane is not configured.");
  }

  const controlPlane = createControlPlaneAdminClient();
  const { data: project, error: projectError } = await controlPlane
    .from("platform_projects")
    .select("id,display_name,project_ref,lifecycle_status,connection_status")
    .eq("code", TIC_PROJECT_CODE)
    .maybeSingle();

  if (projectError || !project || project.lifecycle_status !== "active") {
    return emptyData("TICRivalmap is not registered as an active Control Plane project.");
  }

  const { data: connections, error: connectionError } = await controlPlane
    .from("platform_org_connections")
    .select("platform_organization_id,remote_organization_id,connection_status")
    .eq("platform_project_id", project.id)
    .eq("connection_status", "connected")
    .not("remote_organization_id", "is", null);

  if (connectionError || !connections?.length) {
    return emptyData("No TIC customer workspace is connected to the Control Plane.");
  }

  const remoteOrganizationIds = [...new Set(
    connections.map((item) => item.remote_organization_id).filter((id): id is string => typeof id === "string"),
  )];
  const platformOrganizationIds = [...new Set(connections.map((item) => item.platform_organization_id))];

  const { data: platformOrganizations, error: organizationError } = await controlPlane
    .from("platform_organizations")
    .select("id,canonical_name")
    .in("id", platformOrganizationIds);

  if (organizationError) {
    return emptyData("The connected TIC organization could not be resolved.");
  }

  const platformOrganization = platformOrganizations?.[0];
  const organizationName = platformOrganization?.canonical_name ?? "Bureau Veritas";
  if (remoteOrganizationIds.length !== 1) {
    return emptyData("The TIC editorial adapter currently expects one connected organization per TIC project.", organizationName);
  }

  if (!hasTICAdminConfiguration()) {
    return emptyData(
      "Add TIC_SUPABASE_SERVICE_ROLE_KEY as a server-only Vercel environment variable for adminrivalmap. The TIC project URL is already configured; no service key is exposed to the browser.",
      organizationName,
    );
  }

  let tic;
  try {
    tic = createTICAdminClient();
  } catch (error) {
    return emptyData(error instanceof Error ? error.message : "TIC Supabase connection could not be initialized.", organizationName);
  }

  const requestedPage = Number.isInteger(filters.page) && (filters.page ?? 0) >= 0
    ? Math.min(filters.page ?? 0, 10000)
    : 0;
  const status = filters.status ?? "needs_review";
  const search = (filters.search ?? "").trim().replace(/[(),\\]/g, " ").slice(0, 100);

  let query = tic
    .from("news_editorial_review_queue")
    .select("*", { count: "exact" })
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("discovered_at", { ascending: false });

  if (status === "needs_review") query = query.in("queue_status", [...REVIEW_STATUSES]);
  else if (status !== "all") query = query.eq("queue_status", status);
  if (search) {
    const pattern = "%" + search + "%";
    query = query.or("title.ilike." + pattern + ",content.ilike." + pattern + ",source_name.ilike." + pattern);
  }

  const [
    queueResult,
    needsDateVerification,
    needsClassification,
    lowConfidence,
    autoClassified,
    approved,
    rejected,
    needsResearch,
    deferred,
    companyResult,
    healthResult,
    runsResult,
  ] = await Promise.all([
    query.range(requestedPage * PAGE_SIZE, requestedPage * PAGE_SIZE + PAGE_SIZE - 1),
    countStatus(tic, "needs_date_verification"),
    countStatus(tic, "needs_classification"),
    countStatus(tic, "low_confidence_review"),
    countStatus(tic, "auto_classified"),
    countStatus(tic, "approved"),
    countStatus(tic, "rejected"),
    countStatus(tic, "needs_research"),
    countStatus(tic, "deferred"),
    tic
      .from("competitors")
      .select("id,name")
      .eq("organization_id", remoteOrganizationIds[0])
      .eq("is_tracked", true)
      .order("name", { ascending: true }),
    tic
      .from("news_source_health")
      .select("source_id,source_name,source_url,status,last_attempt_at,last_success_at,last_handler,candidate_count,article_count,latest_verified_published_at,consecutive_failures,last_error")
      .order("source_name", { ascending: true }),
    tic
      .from("news_crawl_runs")
      .select("id,source_name,status,started_at,completed_at,candidate_count,article_count,error_summary")
      .order("started_at", { ascending: false })
      .limit(12),
  ]);

  if (queueResult.error) {
    return emptyData("The editorial review queue could not be read. Apply the TIC editorial workflow migration and configure the service key.", organizationName);
  }

  if (companyResult.error || healthResult.error || runsResult.error) {
    return emptyData("Some editorial support data could not be loaded from TICRivalmap.", organizationName);
  }

  const counts = {
    needsDateVerification,
    needsClassification,
    lowConfidence,
    needsReview: needsDateVerification + needsClassification + lowConfidence,
    autoClassified,
    approved,
    rejected,
    needsResearch,
    deferred,
  };

  return {
    configured: true,
    connectionMessage: null,
    organizationName,
    organizationId: remoteOrganizationIds[0],
    platformOrganizationId: platformOrganization?.id ?? null,
    records: (queueResult.data ?? []) as EditorialItem[],
    totalCount: queueResult.count ?? 0,
    page: requestedPage,
    pageSize: PAGE_SIZE,
    counts,
    companies: (companyResult.data ?? []) as EditorialCompany[],
    sourceHealth: (healthResult.data ?? []) as EditorialSourceHealth[],
    recentRuns: (runsResult.data ?? []) as EditorialRun[],
  };
}
