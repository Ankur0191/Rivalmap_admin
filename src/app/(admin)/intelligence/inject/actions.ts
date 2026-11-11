"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireSuperAdmin } from "@/lib/auth/require-super-admin";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";
import { createLifestyleAdminClient } from "@/lib/supabase/lifestyle-admin";
import { getIntelligenceInjectionOptions, type IntelligenceInjectionOptions } from "@/lib/data/intelligence-injection";

type ImportSource = {
  id?: string;
  name?: string;
  url?: string | null;
  type?: string;
  trust_level?: string;
};

type ImportRecord = {
  record_key: string;
  title: string;
  summary?: string | null;
  item_type?: string;
  category?: string | null;
  severity?: "info" | "normal" | "high" | "critical";
  confidence?: number | null;
  source?: ImportSource;
  source_title?: string | null;
  source_url?: string | null;
  source_published_at?: string | null;
  event_date?: string | null;
  geography?: string | null;
  business_line?: string | null;
  function_area?: string | null;
  why_it_matters?: string | null;
  implication?: string | null;
  recommended_action?: string | null;
  competitor_id?: string | null;
  metadata?: Record<string, unknown>;
};

type RowIssue = { row: number; field: string; message: string };

type PreviewRow = {
  row: number;
  title: string;
  recordKey: string;
  duplicate: boolean;
};

type PreviewResult =
  | {
      success: true;
      organizationId: string;
      pillarId: string;
      totalRows: number;
      validRows: number;
      duplicateRows: number;
      errors: RowIssue[];
      warnings: RowIssue[];
      previewRows: PreviewRow[];
      importable: boolean;
    }
  | { success: false; error: string };

type CommitResult =
  | {
      success: true;
      message: string;
      runId: string;
      createdCount: number;
      duplicateCount: number;
      warning?: string;
    }
  | { success: false; error: string };

const MAX_ROWS = 500;
const MAX_PAYLOAD_CHARACTERS = 2 * 1024 * 1024;
const FIELD_LIMITS: Record<string, number> = {
  title: 500,
  summary: 12000,
  item_type: 80,
  category: 120,
  source_title: 500,
  geography: 160,
  business_line: 160,
  function_area: 160,
  why_it_matters: 4000,
  implication: 4000,
  recommended_action: 4000,
};

function textValue(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function cleanUrl(value: unknown): string | null {
  const raw = textValue(value);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function parseDate(value: unknown, field: string, row: number, issues: RowIssue[], dateOnly = false): string | null {
  const raw = textValue(value);
  if (!raw) return null;
  if (dateOnly && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    issues.push({ row, field, message: "Use YYYY-MM-DD." });
    return null;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    issues.push({ row, field, message: "Enter a valid date or timestamp." });
    return null;
  }
  if (dateOnly) {
    const utcDate = parsed.toISOString().slice(0, 10);
    if (utcDate !== raw) {
      issues.push({ row, field, message: "This date does not exist." });
      return null;
    }
    return raw;
  }
  return parsed.toISOString();
}

function makeRecordKey(record: {
  title: string;
  item_type: string;
  category: string | null;
  event_date: string | null;
  source_url: string | null;
  source_name: string | null;
}): string {
  const material = [
    record.title.toLocaleLowerCase().replace(/\s+/g, " ").trim(),
    record.item_type.toLocaleLowerCase(),
    (record.category ?? "").toLocaleLowerCase(),
    record.event_date ?? "",
    (record.source_url ?? record.source_name ?? "").toLocaleLowerCase().replace(/\/+$/, ""),
  ].join("|");
  return "manual:" + createHash("sha256").update(material).digest("hex");
}

function normalizeCompetitor(
  row: Record<string, unknown>,
  options: IntelligenceInjectionOptions,
  rowNumber: number,
  issues: RowIssue[],
): string | null {
  const providedId = textValue(row.competitor_id);
  const providedName = textValue(row.competitor_name ?? row.competitor);
  if (providedId) {
    const exact = options.competitors.find((item) => item.id === providedId);
    if (!exact) issues.push({ row: rowNumber, field: "competitor", message: "Competitor ID is not part of the selected workspace." });
    return exact?.id ?? null;
  }
  if (!providedName) return null;

  const key = providedName.toLocaleLowerCase().replace(/\s+/g, " ").trim();
  const matches = options.competitors.filter(
    (item) => item.name.toLocaleLowerCase().replace(/\s+/g, " ").trim() === key,
  );
  if (matches.length !== 1) {
    issues.push({
      row: rowNumber,
      field: "competitor",
      message: matches.length ? "Competitor name is ambiguous; select its exact workspace entry." : "Competitor was not found in the selected workspace.",
    });
    return null;
  }
  return matches[0].id;
}

function normalizeSource(
  row: Record<string, unknown>,
  options: IntelligenceInjectionOptions,
  rowNumber: number,
  issues: RowIssue[],
): ImportSource | undefined {
  const sourceInput = isPlainObject(row.source) ? row.source : {};
  const sourceId = textValue(sourceInput.id ?? row.source_id);
  if (sourceId) {
    const existing = options.sources.find((source) => source.id === sourceId);
    if (!existing) {
      issues.push({ row: rowNumber, field: "source", message: "Source ID is not part of the selected workspace." });
      return undefined;
    }
    return { id: existing.id };
  }

  const name = textValue(sourceInput.name ?? row.source_name);
  const rawUrl = sourceInput.url ?? row.source_url;
  const url = cleanUrl(rawUrl);
  const hasSourceInfo = Boolean(name || textValue(rawUrl));
  if (!hasSourceInfo) return undefined;
  if (!name) issues.push({ row: rowNumber, field: "source_name", message: "A source name is required when adding a new source." });
  if (textValue(rawUrl) && !url) issues.push({ row: rowNumber, field: "source_url", message: "Source URL must be a valid http or https URL." });

  const type = textValue(sourceInput.type ?? row.source_type) || "manual";
  const trustLevel = textValue(sourceInput.trust_level ?? row.source_trust_level) || "unrated";
  const allowedTypes = ["web", "press_release", "annual_report", "regulatory", "news", "social", "jobs", "filing", "api", "manual", "other"];
  const allowedTrust = ["unrated", "low", "medium", "high", "primary"];
  if (!allowedTypes.includes(type)) issues.push({ row: rowNumber, field: "source_type", message: "Choose a supported source type." });
  if (!allowedTrust.includes(trustLevel)) issues.push({ row: rowNumber, field: "source_trust_level", message: "Choose a supported source trust level." });

  return {
    name,
    url,
    type,
    trust_level: trustLevel,
  };
}

function normalizeRecords(
  rawRecords: unknown[],
  options: IntelligenceInjectionOptions,
): { records: ImportRecord[]; issues: RowIssue[]; previewRows: PreviewRow[] } {
  const issues: RowIssue[] = [];
  const records: ImportRecord[] = [];
  const previewRows: PreviewRow[] = [];
  const seenKeys = new Set<string>();

  if (!Array.isArray(rawRecords) || rawRecords.length < 1 || rawRecords.length > MAX_ROWS) {
    return {
      records: [],
      issues: [{ row: 0, field: "records", message: "Provide between 1 and 500 records." }],
      previewRows: [],
    };
  }

  let payloadLength = 0;
  try {
    payloadLength = JSON.stringify(rawRecords).length;
  } catch {
    return {
      records: [],
      issues: [{ row: 0, field: "records", message: "The import payload is not valid JSON data." }],
      previewRows: [],
    };
  }
  if (payloadLength > MAX_PAYLOAD_CHARACTERS) {
    return {
      records: [],
      issues: [{ row: 0, field: "records", message: "The server-side import payload limit is 2 MB." }],
      previewRows: [],
    };
  }

  rawRecords.forEach((raw, index) => {
    const rowNumber = index + 1;
    if (!isPlainObject(raw)) {
      issues.push({ row: rowNumber, field: "record", message: "Each record must be an object." });
      return;
    }

    const title = textValue(raw.title);
    if (!title) issues.push({ row: rowNumber, field: "title", message: "Title is required." });
    if (title.length > FIELD_LIMITS.title) issues.push({ row: rowNumber, field: "title", message: "Title must be 500 characters or fewer." });

    for (const [field, max] of Object.entries(FIELD_LIMITS)) {
      const value = textValue(raw[field]);
      if (value.length > max && field !== "title") {
        issues.push({ row: rowNumber, field, message: "Maximum length is " + max.toLocaleString("en-IN") + " characters." });
      }
    }

    const itemType = textValue(raw.item_type) || "signal";
    const category = textValue(raw.category) || null;
    const severityText = textValue(raw.severity).toLowerCase() || "normal";
    const severityAllowed = ["info", "normal", "high", "critical"].includes(severityText);
    if (!severityAllowed) {
      issues.push({ row: rowNumber, field: "severity", message: "Choose info, normal, high or critical." });
    }
    const severity = (severityAllowed ? severityText : "normal") as NonNullable<ImportRecord["severity"]>;

    if (itemType.length > 80) issues.push({ row: rowNumber, field: "item_type", message: "Record type must be 80 characters or fewer." });

    let confidence: number | null = null;
    const confidenceText = textValue(raw.confidence);
    if (confidenceText) {
      confidence = Number(confidenceText);
      if (!Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
        issues.push({ row: rowNumber, field: "confidence", message: "Confidence must be a number between 0 and 1." });
        confidence = null;
      }
    }

    const eventDate = parseDate(raw.event_date, "event_date", rowNumber, issues, true);
    const sourcePublishedAt = parseDate(raw.source_published_at, "source_published_at", rowNumber, issues);
    const competitorId = normalizeCompetitor(raw, options, rowNumber, issues);
    const source = normalizeSource(raw, options, rowNumber, issues);
    const sourceTitle = textValue(raw.source_title) || source?.name || null;
    const sourceUrl = source?.url ?? cleanUrl(raw.source_url);
    if (textValue(raw.source_url) && !sourceUrl && !source?.id) {
      issues.push({ row: rowNumber, field: "source_url", message: "Source URL must be a valid http or https URL." });
    }

    if (raw.verification_status !== undefined && textValue(raw.verification_status) && textValue(raw.verification_status).toLowerCase() !== "unverified") {
      issues.push({ row: rowNumber, field: "verification_status", message: "Injection cannot mark records verified; all imported records start unverified." });
    }

    let metadata: Record<string, unknown> = {};
    if (raw.metadata !== undefined) {
      if (!isPlainObject(raw.metadata)) {
        issues.push({ row: rowNumber, field: "metadata", message: "Metadata must be a JSON object." });
      } else {
        const serialized = JSON.stringify(raw.metadata);
        if (serialized.length > 4000) issues.push({ row: rowNumber, field: "metadata", message: "Metadata must be 4,000 characters or fewer." });
        else metadata = raw.metadata;
      }
    }

    const sourceName = source?.name ?? (source?.id ? options.sources.find((item) => item.id === source?.id)?.name ?? null : null);
    const recordKey = makeRecordKey({
      title,
      item_type: itemType,
      category,
      event_date: eventDate,
      source_url: sourceUrl,
      source_name: sourceName,
    });

    const normalized: ImportRecord = {
      record_key: recordKey,
      title,
      summary: textValue(raw.summary) || null,
      item_type: itemType,
      category,
      severity,
      confidence,
      source,
      source_title: sourceTitle,
      source_url: sourceUrl,
      source_published_at: sourcePublishedAt,
      event_date: eventDate,
      geography: textValue(raw.geography) || null,
      business_line: textValue(raw.business_line) || null,
      function_area: textValue(raw.function_area) || null,
      why_it_matters: textValue(raw.why_it_matters) || null,
      implication: textValue(raw.implication) || null,
      recommended_action: textValue(raw.recommended_action) || null,
      competitor_id: competitorId,
      metadata,
    };

    records.push(normalized);
    const repeated = seenKeys.has(recordKey);
    if (repeated) {
      issues.push({ row: rowNumber, field: "duplicate", message: "This batch contains the same generated record key more than once." });
    }
    seenKeys.add(recordKey);
    previewRows.push({
      row: rowNumber,
      title,
      recordKey,
      duplicate: repeated,
    });
  });

  return { records, issues, previewRows };
}

async function validateForActor(
  organizationId: string,
  pillarId: string,
  rawRecords: unknown[],
): Promise<{
  actor: Awaited<ReturnType<typeof requireSuperAdmin>>;
  options: IntelligenceInjectionOptions;
  normalized: ReturnType<typeof normalizeRecords>;
  existingKeys: Set<string>;
} | { error: string }> {
  const actor = await requireSuperAdmin();
  const options = await getIntelligenceInjectionOptions(organizationId);
  if (options.error) return { error: options.error };
  if (!options.organizations.some((org) => org.id === organizationId)) {
    return { error: "Select a customer workspace that is connected to Lifestyle Rivalmap." };
  }
  if (!options.pillars.some((pillar) => pillar.id === pillarId)) {
    return { error: "Select a pillar that is active and enabled in the selected workspace." };
  }

  const normalized = normalizeRecords(rawRecords, options);
  if (normalized.issues.length) {
    return { actor, options, normalized, existingKeys: new Set<string>() };
  }

  const lifestyle = createLifestyleAdminClient();
  const keys = [...new Set(normalized.records.map((row) => row.record_key))];
  const { data, error } = await lifestyle
    .from("intelligence_items")
    .select("record_key")
    .eq("organization_id", organizationId)
    .in("record_key", keys);

  if (error) return { error: "Existing intelligence records could not be checked for duplicates." };
  return {
    actor,
    options,
    normalized,
    existingKeys: new Set((data ?? []).map((row) => row.record_key as string)),
  };
}

export async function validateIntelligenceImport(input: {
  organizationId: string;
  pillarId: string;
  records: unknown[];
}): Promise<PreviewResult> {
  try {
    const validation = await validateForActor(input.organizationId, input.pillarId, input.records);
    if ("error" in validation) return { success: false, error: validation.error };

    const { normalized, existingKeys } = validation;
    const blockingIssues = normalized.issues.filter((issue) => issue.field !== "duplicate");
    const previewRows = normalized.previewRows.map((row) => ({
      ...row,
      duplicate: row.duplicate || existingKeys.has(row.recordKey),
    }));
    const duplicateRows = previewRows.filter((row) => row.duplicate).length;
    const invalidRowNumbers = new Set(blockingIssues.filter((issue) => issue.row > 0).map((issue) => issue.row));

    return {
      success: true,
      organizationId: input.organizationId,
      pillarId: input.pillarId,
      totalRows: input.records.length,
      validRows: blockingIssues.some((issue) => issue.row === 0)
        ? 0
        : Math.max(0, normalized.records.length - invalidRowNumbers.size),
      duplicateRows,
      errors: blockingIssues,
      warnings: duplicateRows ? [{
        row: 0,
        field: "duplicate",
        message: duplicateRows + " row(s) already exist or repeat within this batch. They will be skipped; existing records will not be updated.",
      }] : [],
      previewRows,
      importable: blockingIssues.length === 0,
    };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "The import could not be validated." };
  }
}

export async function commitIntelligenceImport(input: {
  organizationId: string;
  pillarId: string;
  records: unknown[];
}): Promise<CommitResult> {
  try {
    const validation = await validateForActor(input.organizationId, input.pillarId, input.records);
    if ("error" in validation) return { success: false, error: validation.error };
    if (validation.normalized.issues.some((issue) => issue.field !== "duplicate")) {
      return { success: false, error: "The import changed after preview. Fix all validation issues and run preview again." };
    }

    const options = validation.options;
    const targetOrganization = options.organizations.find((org) => org.id === input.organizationId);
    if (!targetOrganization) return { success: false, error: "The selected customer workspace is no longer connected." };

    const lifestyle = createLifestyleAdminClient();
    const payload = validation.normalized.records.map((record) => ({
      record_key: record.record_key,
      title: record.title,
      summary: record.summary,
      item_type: record.item_type,
      category: record.category,
      severity: record.severity,
      confidence: record.confidence,
      source: record.source,
      source_title: record.source_title,
      source_url: record.source_url,
      source_published_at: record.source_published_at,
      event_date: record.event_date,
      geography: record.geography,
      business_line: record.business_line,
      function_area: record.function_area,
      why_it_matters: record.why_it_matters,
      implication: record.implication,
      recommended_action: record.recommended_action,
      competitor_id: record.competitor_id,
      metadata: record.metadata,
    }));

    const { data, error } = await lifestyle.rpc("platform_import_intelligence_batch", {
      p_organization_id: input.organizationId,
      p_pillar_id: input.pillarId,
      p_records: payload,
      p_actor_user_id: validation.actor.userId,
      p_actor_email: validation.actor.email,
    });

    if (error || !data || typeof data !== "object") {
      return {
        success: false,
        error: error?.message?.slice(0, 500) || "The import transaction failed; no records were committed.",
      };
    }

    const result = data as {
      run_id?: string;
      created_count?: number;
      duplicate_count?: number;
      discovered_count?: number;
      status?: string;
    };
    if (!result.run_id || result.status !== "succeeded") {
      return { success: false, error: "The database did not confirm a completed import run." };
    }

    const controlPlane = createControlPlaneAdminClient();
    const { error: auditError } = await controlPlane.from("admin_audit_events").insert({
      actor_user_id: validation.actor.userId,
      actor_email: validation.actor.email,
      action: "platform.intelligence.manual_import",
      target_type: "platform_organization",
      target_id: targetOrganization.platformOrganizationId,
      organization_id: targetOrganization.platformOrganizationId,
      project_code: "lifestyle_rivalmap",
      summary: "A platform Super Admin imported intelligence records into a connected customer workspace.",
      metadata: {
        remote_organization_id: input.organizationId,
        pillar_id: input.pillarId,
        ingestion_run_id: result.run_id,
        discovered_count: result.discovered_count ?? input.records.length,
        created_count: result.created_count ?? 0,
        duplicate_count: result.duplicate_count ?? 0,
        phase: "4(ii)",
      },
    });

    revalidatePath("/intelligence");
    revalidatePath("/audit");

    return {
      success: true,
      message: (result.created_count ?? 0) + " record(s) created; " + (result.duplicate_count ?? 0) + " duplicate(s) skipped.",
      runId: result.run_id,
      createdCount: result.created_count ?? 0,
      duplicateCount: result.duplicate_count ?? 0,
      warning: auditError ? "The customer import succeeded and is recorded in the ingestion ledger, but the Control Plane audit event could not be written." : undefined,
    };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : "The intelligence import failed." };
  }
}
