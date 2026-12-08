"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/auth/require-super-admin";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";
import { createTICAdminClient } from "@/lib/supabase/tic-admin";

const EVENT_TYPES = new Set([
  "ACQUISITION", "MERGER", "DIVESTMENT", "PARTNERSHIP", "NEW_SERVICE",
  "NEW_FACILITY", "EXPANSION", "MARKET_ENTRY", "CONTRACT_WIN",
  "LEADERSHIP_CHANGE", "HIRING", "REGULATORY_ACTION", "TECHNOLOGY_LAUNCH",
  "CERTIFICATION", "INVESTMENT", "RESTRUCTURING", "LAYOFF",
  "FINANCIAL_RESULT", "FINANCING", "LEGAL_DISPUTE",
  "STRATEGIC_INITIATIVE", "SUSTAINABILITY",
]);

const EVENT_CATEGORIES: Record<string, string> = {
  ACQUISITION: "M&A",
  MERGER: "M&A",
  DIVESTMENT: "M&A",
  FINANCIAL_RESULT: "FINANCIAL",
  FINANCING: "FINANCIAL",
  INVESTMENT: "FINANCIAL",
  RESTRUCTURING: "FINANCIAL",
  LEADERSHIP_CHANGE: "LEADERSHIP",
  HIRING: "HIRING",
  LAYOFF: "HIRING",
  NEW_SERVICE: "PRODUCT",
  TECHNOLOGY_LAUNCH: "PRODUCT",
  NEW_FACILITY: "EXPANSION",
  EXPANSION: "EXPANSION",
  MARKET_ENTRY: "EXPANSION",
  CONTRACT_WIN: "EXPANSION",
  PARTNERSHIP: "EXPANSION",
  STRATEGIC_INITIATIVE: "EXPANSION",
  CERTIFICATION: "REGULATORY",
  SUSTAINABILITY: "SUSTAINABILITY",
  REGULATORY_ACTION: "REGULATORY",
  LEGAL_DISPUTE: "REGULATORY",
};

const NAMESPACE_URL = "6ba7b8119dad11d180b400c04fd430c8";

function uuid5(namespace: string, name: string): string {
  const namespaceBytes = Buffer.from(namespace.replaceAll("-", ""), "hex");
  const digest = createHash("sha1")
    .update(Buffer.concat([namespaceBytes, Buffer.from(name, "utf8")]))
    .digest();
  digest[6] = (digest[6] & 0x0f) | 0x50;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  const hex = digest.subarray(0, 16).toString("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

function stableDevelopmentId(articleUrl: string, companyId: string): string {
  const key = "development|" + articleUrl.trim().toLowerCase() + "|" + companyId;
  const digest = createHash("sha256").update(key, "utf8").digest("hex");
  return uuid5(NAMESPACE_URL, digest);
}

function requiredText(formData: FormData, key: string, maxLength = 500): string {
  const value = String(formData.get(key) ?? "").trim();
  if (!value) throw new Error("Missing required field: " + key);
  if (value.length > maxLength) throw new Error(key + " is too long.");
  return value;
}

function optionalText(formData: FormData, key: string, maxLength = 2000): string | null {
  const value = String(formData.get(key) ?? "").trim();
  if (!value) return null;
  if (value.length > maxLength) throw new Error(key + " is too long.");
  return value;
}

function whyItMatters(company: string, eventType: string): string {
  const messages: Record<string, string> = {
    ACQUISITION: "Signals potential expansion of " + company + "'s capabilities, assets or market reach.",
    MERGER: "Signals a structural change in " + company + "'s market position.",
    PARTNERSHIP: "Signals a new commercial or technical relationship involving " + company + ".",
    NEW_FACILITY: "Signals additional operational, testing or laboratory capacity for " + company + ".",
    NEW_SERVICE: "Signals an expansion of " + company + "'s service portfolio.",
    FINANCIAL_RESULT: "Provides a performance signal for " + company + ".",
    LEADERSHIP_CHANGE: "Signals a change in " + company + "'s leadership structure.",
    REGULATORY_ACTION: "Provides a regulatory or compliance signal relevant to " + company + ".",
    CERTIFICATION: "Signals a certification or accreditation capability involving " + company + ".",
    SUSTAINABILITY: "Signals sustainability or assurance activity involving " + company + ".",
  };
  return messages[eventType] ?? "Provides a manually reviewed competitive signal involving " + company + ".";
}

async function getTICRemoteOrganizationId(): Promise<string> {
  const controlPlane = createControlPlaneAdminClient();
  const { data: project, error: projectError } = await controlPlane
    .from("platform_projects")
    .select("id")
    .eq("code", "tic_rivalmap")
    .maybeSingle();
  if (projectError || !project) throw new Error("TICRivalmap is not connected in the Control Plane.");

  const { data: connection, error: connectionError } = await controlPlane
    .from("platform_org_connections")
    .select("remote_organization_id")
    .eq("platform_project_id", project.id)
    .eq("connection_status", "connected")
    .not("remote_organization_id", "is", null)
    .limit(1)
    .maybeSingle();
  if (connectionError || typeof connection?.remote_organization_id !== "string") {
    throw new Error("The TIC customer organization mapping is unavailable.");
  }
  return connection.remote_organization_id;
}

async function writeAudit(
  actor: { userId: string; email: string | null },
  articleId: string,
  decision: string,
  beforeState: Record<string, unknown>,
  afterState: Record<string, unknown>,
): Promise<void> {
  const controlPlane = createControlPlaneAdminClient();
  const { data: organization, error: organizationError } = await controlPlane
    .from("platform_organizations")
    .select("id")
    .eq("canonical_slug", "bureau-veritas")
    .maybeSingle();

  if (organizationError || !organization) {
    throw new Error("The Bureau Veritas Control Plane mapping is missing; the review decision could not be audited.");
  }

  const { error } = await controlPlane.from("admin_audit_events").insert({
    actor_user_id: actor.userId,
    actor_email: actor.email,
    action: "news.editorial." + decision,
    target_type: "news_article",
    target_id: articleId,
    project_code: "tic_rivalmap",
    organization_id: organization.id,
    summary: "Editorial decision " + decision + " for TIC news article " + articleId,
    before_state: beforeState,
    after_state: afterState,
    metadata: { application: "adminrivalmap", source: "editorial_review_console" },
  });

  if (error) {
    throw new Error("The editorial decision was saved, but the Control Plane audit write failed: " + error.message);
  }
}

export async function saveEditorialDecision(formData: FormData): Promise<void> {
  const actor = await requireSuperAdmin();
  const articleId = requiredText(formData, "articleId", 64);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(articleId)) {
    throw new Error("Invalid article ID.");
  }

  const decision = requiredText(formData, "decision", 40);
  if (!["approved", "rejected", "needs_research", "deferred"].includes(decision)) {
    throw new Error("Unsupported editorial decision.");
  }

  const tic = createTICAdminClient();
  const { data: article, error: articleError } = await tic
    .from("news_editorial_review_queue")
    .select("*")
    .eq("article_id", articleId)
    .maybeSingle();

  if (articleError || !article) {
    throw new Error("The article could not be found in the TIC review queue.");
  }

  const note = optionalText(formData, "decisionNote");
  const requestedEventType = optionalText(formData, "eventType", 60);
  if (requestedEventType && !EVENT_TYPES.has(requestedEventType)) {
    throw new Error("Choose a supported event classification.");
  }

  const requestedCompanyId = optionalText(formData, "companyId", 64);
  const remoteOrganizationId = await getTICRemoteOrganizationId();
  const now = new Date().toISOString();
  const beforeState = {
    queue_status: article.queue_status,
    event_type: article.event_type,
    company_id: article.company_id,
    publication_status: article.publication_status,
  };

  const eventType = requestedEventType ?? article.event_type;
  const companyId = requestedCompanyId ?? article.company_id ?? article.owner_company_id;
  let companyName = article.company_name ?? article.owner_company_name;

  if (decision === "approved") {
    if (!article.published_at) {
      throw new Error("This article has no verified publication date. Keep it in research until the date is verified.");
    }
    if (!eventType || !EVENT_TYPES.has(eventType)) {
      throw new Error("Select an event classification before approving an unclassified article.");
    }
    if (!companyId) {
      throw new Error("Select the company this evidence belongs to before approval.");
    }

    const { data: company, error: companyError } = await tic
      .from("competitors")
      .select("id,name")
      .eq("id", companyId)
      .eq("organization_id", remoteOrganizationId)
      .maybeSingle();

    if (companyError || !company) {
      throw new Error("Select a tracked TIC competitor from the company list.");
    }
    companyName = company.name;

    const companyChanged = Boolean(article.event_id && article.company_id !== company.id);
    const eventId = companyChanged
      ? stableDevelopmentId(article.article_url, company.id)
      : article.event_id || stableDevelopmentId(article.article_url, company.id);
    if (companyChanged && article.event_id) {
      // Keep the old event/evidence row for audit, but prevent the superseded
      // entity attribution from remaining visible in the customer feed.
      const { error: oldVisibilityError } = await tic
        .from("developments")
        .update({ publication_status: "excluded" })
        .eq("id", article.event_id);
      if (oldVisibilityError) {
        throw new Error("Could not hide the superseded entity attribution: " + oldVisibilityError.message);
      }
    }
    const category = EVENT_CATEGORIES[eventType] ?? "EXPANSION";
    const confidence = requestedEventType ? 0.95 : Number(article.event_confidence ?? 0.9);
    const summary = String(article.content ?? "").trim().slice(0, 320) || String(article.title);

    const { error: eventWriteError } = await tic.from("news_events").upsert({
      id: eventId,
      article_id: articleId,
      company_id: company.id,
      company_name: company.name,
      event_type: eventType,
      category,
      title: article.title,
      summary,
      geography: null,
      business_line: null,
      confidence,
      target: article.event_target ?? null,
    }, { onConflict: "id" });

    if (eventWriteError) throw new Error("Could not save the reviewed event: " + eventWriteError.message);

    const { error: developmentWriteError } = await tic.from("developments").upsert({
      id: eventId,
      source_engine: "news",
      company_id: company.id,
      company_name: company.name,
      category,
      event_type: eventType,
      title: article.title,
      summary,
      published_at: article.published_at,
      source_title: article.source_name,
      source_url: article.article_url,
      source_type: "news",
      source_reliability: article.reliability ?? 0.8,
      confidence,
      importance: requestedEventType ? 0.65 : 0.55,
      why_it_matters: whyItMatters(company.name, eventType),
      details: {
        target: article.event_target ?? null,
        date_source: article.date_source,
        manually_reviewed: true,
        reviewer_user_id: actor.userId,
        reviewed_at: now,
      },
      publication_status: "published",
      ...(article.discovered_at ? { created_at: article.discovered_at } : {}),
    }, { onConflict: "id" });

    if (developmentWriteError) {
      throw new Error("The event was saved, but the customer development could not be published: " + developmentWriteError.message);
    }
  } else if (article.event_id) {
    const publicationStatus = decision === "rejected" ? "excluded" : "held";
    const { error: visibilityError } = await tic
      .from("developments")
      .update({ publication_status: publicationStatus })
      .eq("id", article.event_id);
    if (visibilityError) {
      throw new Error("Could not update customer-feed visibility: " + visibilityError.message);
    }
  }

  const reviewRow = {
    article_id: articleId,
    review_status: decision,
    event_type_override: decision === "approved" && requestedEventType ? requestedEventType : null,
    company_id_override: decision === "approved" && requestedCompanyId ? requestedCompanyId : null,
    company_name_override: decision === "approved" && requestedCompanyId ? companyName : null,
    decision_note: note,
    reviewer_user_id: actor.userId,
    reviewer_email: actor.email,
    reviewed_at: now,
    updated_at: now,
    metadata: {
      source: "adminrivalmap",
      prior_queue_status: article.queue_status,
    },
  };

  const { error: reviewError } = await tic
    .from("news_editorial_reviews")
    .upsert(reviewRow, { onConflict: "article_id" });

  if (reviewError) {
    throw new Error("The feed visibility was updated, but the review decision could not be recorded: " + reviewError.message);
  }

  await writeAudit(
    { userId: actor.userId, email: actor.email },
    articleId,
    decision,
    beforeState,
    {
      review_status: decision,
      event_type: decision === "approved" ? eventType : article.event_type,
      company_id: decision === "approved" ? companyId : article.company_id,
      publication_status: decision === "approved" ? "published" : decision === "rejected" ? "excluded" : "held",
      note,
    },
  );

  revalidatePath("/editorial");
  redirect("/editorial?saved=1");
}
