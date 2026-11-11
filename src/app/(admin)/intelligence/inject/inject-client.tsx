"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import {
  ArrowBackRounded,
  CloudUploadRounded,
  FileUploadRounded,
  PlaylistAddRounded,
  PreviewRounded,
  SaveRounded,
} from "@mui/icons-material";
import NextLink from "@/components/ui/next-link";
import { commitIntelligenceImport, validateIntelligenceImport } from "./actions";
import type { IntelligenceInjectionOptions } from "@/lib/data/intelligence-injection";

type Props = { options: IntelligenceInjectionOptions };
type RawRecord = Record<string, unknown>;
type PreviewData = {
  records: RawRecord[];
  result: Extract<Awaited<ReturnType<typeof validateIntelligenceImport>>, { success: true }>;
};

const initialManual: Record<string, string> = {
  title: "",
  summary: "",
  item_type: "signal",
  category: "",
  severity: "normal",
  confidence: "",
  event_date: "",
  source_published_at: "",
  source_id: "",
  source_name: "",
  source_url: "",
  source_type: "manual",
  source_trust_level: "unrated",
  competitor_id: "",
  geography: "",
  business_line: "",
  function_area: "",
  why_it_matters: "",
  implication: "",
  recommended_action: "",
};

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function parseCsv(text: string): RawRecord[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const character = text[i];
    if (quoted) {
      if (character === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
      continue;
    }
    if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n") {
      row.push(field.replace(/\r$/, ""));
      if (row.some((item) => item.trim())) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }
  if (quoted) throw new Error("CSV has an unclosed quoted field.");
  row.push(field.replace(/\r$/, ""));
  if (row.some((item) => item.trim())) rows.push(row);
  if (rows.length < 2) throw new Error("CSV needs a header row and at least one data row.");

  const headers = rows[0].map(normalizeHeader);
  if (!headers.includes("title")) throw new Error("CSV must include a title column.");
  return rows.slice(1).map((values) => {
    const record: RawRecord = {};
    headers.forEach((header, index) => {
      const value = values[index] ?? "";
      if (value !== "") record[header] = value;
    });
    return record;
  });
}

function parseBulk(text: string): RawRecord[] {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("Paste JSON or CSV records, or upload a file.");
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    const parsed: unknown = JSON.parse(trimmed);
    if (Array.isArray(parsed)) return parsed as RawRecord[];
    if (parsed && typeof parsed === "object" && Array.isArray((parsed as { records?: unknown }).records)) {
      return (parsed as { records: RawRecord[] }).records;
    }
    throw new Error("JSON must be an array of records or an object containing a records array.");
  }
  return parseCsv(trimmed);
}

function PreviewPanel({ preview }: { preview: PreviewData }) {
  const { result } = preview;
  return (
    <Stack spacing={2}>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2,minmax(0,1fr))", md: "repeat(4,minmax(0,1fr))" }, gap: 1 }}>
        <Paper variant="outlined" sx={{ p: 1.5 }}>
          <Typography variant="caption" color="text.secondary">Rows received</Typography>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>{result.totalRows}</Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 1.5 }}>
          <Typography variant="caption" color="text.secondary">Valid rows</Typography>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>{result.validRows}</Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 1.5 }}>
          <Typography variant="caption" color="text.secondary">Existing / duplicate</Typography>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>{result.duplicateRows}</Typography>
        </Paper>
        <Paper variant="outlined" sx={{ p: 1.5 }}>
          <Typography variant="caption" color="text.secondary">Validation errors</Typography>
          <Typography variant="h5" color={result.errors.length ? "error.main" : "success.main"} sx={{ fontWeight: 800 }}>{result.errors.length}</Typography>
        </Paper>
      </Box>

      {result.warnings.length ? (
        <Alert severity="warning">
          {result.warnings.map((warning) => warning.message).join(" ")} Duplicates will be skipped; existing intelligence will not be updated.
        </Alert>
      ) : null}

      {result.errors.length ? (
        <Alert severity="error">
          <Typography sx={{ fontWeight: 750, mb: 0.7 }}>Resolve these validation issues before importing:</Typography>
          <Stack component="ul" spacing={0.5} sx={{ my: 0, pl: 2.4 }}>
            {result.errors.slice(0, 30).map((issue, index) => (
              <li key={issue.row + ":" + issue.field + ":" + index}>
                <Typography variant="body2">
                  {issue.row ? "Row " + issue.row + " · " : ""}{issue.field}: {issue.message}
                </Typography>
              </li>
            ))}
          </Stack>
          {result.errors.length > 30 ? <Typography variant="caption">And {result.errors.length - 30} more issue(s).</Typography> : null}
        </Alert>
      ) : null}

      <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 360 }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell>Row</TableCell>
              <TableCell>Record title</TableCell>
              <TableCell>Generated key</TableCell>
              <TableCell>Status</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {result.previewRows.map((row) => (
              <TableRow key={row.row}>
                <TableCell>{row.row}</TableCell>
                <TableCell sx={{ minWidth: 220 }}>{row.title || "—"}</TableCell>
                <TableCell sx={{ fontFamily: "monospace", fontSize: 11 }}>{row.recordKey.slice(0, 22)}…</TableCell>
                <TableCell>
                  <Chip size="small" color={row.duplicate ? "warning" : "success"} variant="outlined" label={row.duplicate ? "SKIP DUPLICATE" : "NEW"} />
                </TableCell>
              </TableRow>
            ))}
            {!result.previewRows.length ? <TableRow><TableCell colSpan={4}>No rows to preview.</TableCell></TableRow> : null}
          </TableBody>
        </Table>
      </TableContainer>
      <Typography variant="caption" color="text.secondary">
        A successful import creates new records as UNVERIFIED and writes an ingestion-run audit entry. Existing records are not changed.
      </Typography>
    </Stack>
  );
}

export function IntelligenceInjectionConsole({ options }: Props) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"manual" | "bulk">("manual");
  const [pillarId, setPillarId] = useState(options.pillars[0]?.id ?? "");
  const [manual, setManual] = useState(initialManual);
  const [bulkText, setBulkText] = useState("");
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [busy, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ text: string; severity: "success" | "error" | "warning" } | null>(null);

  const selectedOrganization = useMemo(
    () => options.organizations.find((organization) => organization.id === options.selectedOrganizationId),
    [options.organizations, options.selectedOrganizationId],
  );

  function setManualField(field: string, value: string) {
    setManual((current) => ({ ...current, [field]: value }));
    setPreview(null);
    setNotice(null);
  }

  function switchMode(next: "manual" | "bulk") {
    setMode(next);
    setPreview(null);
    setNotice(null);
  }

  async function loadFile(file?: File) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setNotice({ text: "Files must be 2 MB or smaller.", severity: "error" });
      return;
    }
    try {
      const contents = await file.text();
      if (file.name.toLowerCase().endsWith(".json")) {
        const parsed: unknown = JSON.parse(contents);
        setBulkText(JSON.stringify(parsed, null, 2));
      } else {
        setBulkText(contents);
      }
      setPreview(null);
      setNotice({ text: file.name + " loaded. Run validation to review the rows.", severity: "success" });
      setMode("bulk");
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : "The selected file could not be read.", severity: "error" });
    }
  }

  function getCurrentRecords(): RawRecord[] {
    if (mode === "bulk") return parseBulk(bulkText);
    return [{
      ...manual,
      confidence: manual.confidence === "" ? undefined : Number(manual.confidence),
      competitor_id: manual.competitor_id || undefined,
      source_id: manual.source_id || undefined,
      source_name: manual.source_id ? undefined : manual.source_name || undefined,
      source_url: manual.source_id ? undefined : manual.source_url || undefined,
      source_type: manual.source_id ? undefined : manual.source_type,
      source_trust_level: manual.source_id ? undefined : manual.source_trust_level,
    }];
  }

  function validate() {
    setNotice(null);
    let records: RawRecord[];
    try {
      records = getCurrentRecords();
    } catch (error) {
      setPreview(null);
      setNotice({ text: error instanceof Error ? error.message : "Records could not be parsed.", severity: "error" });
      return;
    }

    startTransition(async () => {
      const result = await validateIntelligenceImport({
        organizationId: options.selectedOrganizationId,
        pillarId,
        records,
      });
      if (!result.success) {
        setPreview(null);
        setNotice({ text: result.error, severity: "error" });
        return;
      }
      setPreview({ records, result });
      setNotice({
        text: result.importable
          ? "Validation complete. Review the preview, then import."
          : "Validation found issues. Fix them and validate again.",
        severity: result.importable ? "success" : "warning",
      });
    });
  }

  function commit() {
    if (!preview?.result.importable) return;
    setNotice(null);
    startTransition(async () => {
      const result = await commitIntelligenceImport({
        organizationId: options.selectedOrganizationId,
        pillarId,
        records: preview.records,
      });
      if (!result.success) {
        setNotice({ text: result.error, severity: "error" });
        return;
      }
      setNotice({
        text: result.message + " Ingestion run: " + result.runId + ".",
        severity: result.warning ? "warning" : "success",
      });
      setPreview(null);
      setManual(initialManual);
      setBulkText("");
      router.refresh();
      if (result.warning) setNotice({ text: result.message + " " + result.warning + " Run: " + result.runId + ".", severity: "warning" });
    });
  }

  return (
    <Stack spacing={3}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 2 }}>
        <Box>
          <Typography variant="overline" color="primary.main" sx={{ fontWeight: 800, letterSpacing: 1.1 }}>CONTROL · PHASE 4(ii)</Typography>
          <Typography variant="h4" sx={{ mt: 0.3 }}>Intelligence Injection</Typography>
          <Typography color="text.secondary" sx={{ mt: 0.7, maxWidth: 760 }}>
            Create analyst-entered intelligence or import a validated JSON/CSV batch into a connected customer workspace.
          </Typography>
        </Box>
        <Button component={NextLink} href="/intelligence" startIcon={<ArrowBackRounded />} variant="outlined">Back to Explorer</Button>
      </Box>

      {options.error ? <Alert severity="error">{options.error}</Alert> : null}
      {!options.organizations.length ? <Alert severity="warning">No connected customer workspaces are available for injection.</Alert> : null}
      {notice ? <Alert severity={notice.severity} onClose={() => setNotice(null)}>{notice.text}</Alert> : null}

      <Card variant="outlined">
        <CardContent sx={{ p: { xs: 2, md: 2.8 } }}>
          <Stack spacing={2}>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 750 }}>Target workspace</Typography>
              <Typography variant="body2" color="text.secondary">Only organisations connected to the Lifestyle project in the Control Plane can be selected.</Typography>
            </Box>
            <Box component="form" method="get" action="/intelligence/inject" sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "minmax(0,1fr) minmax(0,1fr) auto" }, gap: 1.5, alignItems: "center" }}>
              <FormControl fullWidth size="small">
                <InputLabel id="injection-org-label">Customer organisation</InputLabel>
                <Select labelId="injection-org-label" name="organization" label="Customer organisation" defaultValue={options.selectedOrganizationId}>
                  {options.organizations.map((organization) => (
                    <MenuItem key={organization.id} value={organization.id}>{organization.name} · {organization.slug}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl fullWidth size="small" disabled={!options.pillars.length} >
                <InputLabel id="injection-pillar-label">Pillar</InputLabel>
                <Select labelId="injection-pillar-label" value={pillarId} onChange={(event) => { setPillarId(event.target.value); setPreview(null); }} label="Pillar">
                  {options.pillars.map((pillar) => <MenuItem key={pillar.id} value={pillar.id}>{pillar.name}</MenuItem>)}
                </Select>
              </FormControl>
              <Button type="submit" variant="outlined">Load workspace</Button>
            </Box>
            {selectedOrganization ? (
              <Typography variant="caption" color="text.secondary">
                Target: {selectedOrganization.name} · {options.pillars.length} active pillar(s) available · {options.competitors.length} competitors · {options.sources.length} existing sources
              </Typography>
            ) : null}
          </Stack>
        </CardContent>
      </Card>

      <Card variant="outlined">
        <CardContent sx={{ p: { xs: 2, md: 2.8 } }}>
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
              <Button variant={mode === "manual" ? "contained" : "outlined"} onClick={() => switchMode("manual")} startIcon={<PlaylistAddRounded />}>Manual entry</Button>
              <Button variant={mode === "bulk" ? "contained" : "outlined"} onClick={() => switchMode("bulk")} startIcon={<FileUploadRounded />}>Bulk import</Button>
            </Stack>
            <Divider />
            {mode === "manual" ? (
              <Stack spacing={2}>
                <Typography sx={{ fontWeight: 750 }}>New intelligence record</Typography>
                <TextField label="Title" required value={manual.title} onChange={(event) => setManualField("title", event.target.value)} fullWidth slotProps={{ htmlInput: { maxLength: 500 } }} />
                <TextField label="Summary / evidence note" value={manual.summary} onChange={(event) => setManualField("summary", event.target.value)} fullWidth multiline minRows={3} slotProps={{ htmlInput: { maxLength: 12000 } }} />
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3,minmax(0,1fr))" }, gap: 1.5 }}>
                  <TextField label="Record type" value={manual.item_type} onChange={(event) => setManualField("item_type", event.target.value)} size="small" />
                  <TextField label="Category" value={manual.category} onChange={(event) => setManualField("category", event.target.value)} size="small" />
                  <FormControl fullWidth size="small">
                    <InputLabel id="severity-label">Severity</InputLabel>
                    <Select labelId="severity-label" value={manual.severity} onChange={(event) => setManualField("severity", event.target.value)} label="Severity">
                      {["info", "normal", "high", "critical"].map((item) => <MenuItem key={item} value={item}>{item.toUpperCase()}</MenuItem>)}
                    </Select>
                  </FormControl>
                  <TextField label="Confidence (0–1)" value={manual.confidence} onChange={(event) => setManualField("confidence", event.target.value)} size="small" type="number" slotProps={{ htmlInput: { min: 0, max: 1, step: 0.01 } }} />
                  <TextField label="Event date" value={manual.event_date} onChange={(event) => setManualField("event_date", event.target.value)} size="small" type="date" slotProps={{ inputLabel: { shrink: true } }} />
                  <TextField label="Source publication time (include timezone)" value={manual.source_published_at} onChange={(event) => setManualField("source_published_at", event.target.value)} size="small" placeholder="2026-11-11T07:00:00Z" />
                  <FormControl size="small" fullWidth>
                    <InputLabel id="competitor-label">Competitor / entity</InputLabel>
                    <Select labelId="competitor-label" label="Competitor / entity" value={manual.competitor_id} onChange={(event) => setManualField("competitor_id", event.target.value)}>
                      <MenuItem value="">Not linked</MenuItem>
                      {options.competitors.map((item) => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
                    </Select>
                  </FormControl>
                  <FormControl size="small" fullWidth>
                    <InputLabel id="source-label">Existing source</InputLabel>
                    <Select labelId="source-label" label="Existing source" value={manual.source_id} onChange={(event) => {
                      setManual((current) => ({ ...current, source_id: event.target.value, source_name: "", source_url: "" }));
                      setPreview(null);
                    }}>
                      <MenuItem value="">Add a new source / manual note</MenuItem>
                      {options.sources.map((item) => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
                    </Select>
                  </FormControl>
                  <TextField label="Geography" value={manual.geography} onChange={(event) => setManualField("geography", event.target.value)} size="small" />
                  <TextField label="Business line" value={manual.business_line} onChange={(event) => setManualField("business_line", event.target.value)} size="small" />
                  <TextField label="Function area" value={manual.function_area} onChange={(event) => setManualField("function_area", event.target.value)} size="small" />
                </Box>
                {!manual.source_id ? (
                  <Box sx={{ p: 2, borderRadius: 2, bgcolor: "action.hover" }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 750, mb: 1.2 }}>New source details (optional)</Typography>
                    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(2,minmax(0,1fr))" }, gap: 1.5 }}>
                      <TextField label="Source name" value={manual.source_name} onChange={(event) => setManualField("source_name", event.target.value)} size="small" />
                      <TextField label="Source URL" value={manual.source_url} onChange={(event) => setManualField("source_url", event.target.value)} size="small" placeholder="https://" />
                      <FormControl size="small" fullWidth>
                        <InputLabel id="source-type-label">Source type</InputLabel>
                        <Select labelId="source-type-label" label="Source type" value={manual.source_type} onChange={(event) => setManualField("source_type", event.target.value)}>
                          {["manual", "web", "press_release", "annual_report", "regulatory", "news", "social", "jobs", "filing", "api", "other"].map((item) => <MenuItem key={item} value={item}>{item.replaceAll("_", " ").toUpperCase()}</MenuItem>)}
                        </Select>
                      </FormControl>
                      <FormControl size="small" fullWidth>
                        <InputLabel id="source-trust-label">Source trust level</InputLabel>
                        <Select labelId="source-trust-label" label="Source trust level" value={manual.source_trust_level} onChange={(event) => setManualField("source_trust_level", event.target.value)}>
                          {["unrated", "low", "medium", "high", "primary"].map((item) => <MenuItem key={item} value={item}>{item.toUpperCase()}</MenuItem>)}
                        </Select>
                      </FormControl>
                    </Box>
                  </Box>
                ) : null}
                <TextField label="Why it matters" value={manual.why_it_matters} onChange={(event) => setManualField("why_it_matters", event.target.value)} fullWidth multiline minRows={2} />
                <TextField label="Strategic implication" value={manual.implication} onChange={(event) => setManualField("implication", event.target.value)} fullWidth multiline minRows={2} />
                <TextField label="Recommended action" value={manual.recommended_action} onChange={(event) => setManualField("recommended_action", event.target.value)} fullWidth multiline minRows={2} />
              </Stack>
            ) : (
              <Stack spacing={2}>
                <Box>
                  <Typography sx={{ fontWeight: 750 }}>JSON / CSV bulk import</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    Paste records below or upload a .json or .csv file (maximum 2 MB). Batch size is capped at 500 records.
                  </Typography>
                </Box>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <Button variant="outlined" startIcon={<CloudUploadRounded />} onClick={() => fileRef.current?.click()}>Choose file</Button>
                  <input
                    ref={fileRef}
                    hidden
                    type="file"
                    accept=".json,.csv,application/json,text/csv"
                    onChange={(event) => void loadFile(event.target.files?.[0])}
                  />
                  <Button size="small" variant="text" onClick={() => setBulkText(JSON.stringify([{
                    title: "Example: competitor announces a new service",
                    summary: "A short factual summary of the source evidence.",
                    item_type: "competitive_event",
                    category: "new_service",
                    severity: "normal",
                    confidence: 0.85,
                    event_date: "2026-11-10",
                    competitor_name: options.competitors[0]?.name ?? "",
                    source_name: "Official newsroom",
                    source_url: "https://example.com/news",
                    source_type: "press_release",
                    source_trust_level: "primary"
                  }], null, 2))}>Insert JSON example</Button>
                  <Button size="small" variant="text" onClick={() => setBulkText("title,summary,item_type,category,severity,confidence,event_date,competitor_name,source_name,source_url,source_type,source_trust_level\nExample signal,A short evidence summary,competitive_event,new_service,normal,0.85,2026-11-10,,Official newsroom,https://example.com/news,press_release,primary")}>Insert CSV example</Button>
                </Stack>
                <TextField
                  label="Paste JSON array or CSV"
                  value={bulkText}
                  onChange={(event) => { setBulkText(event.target.value); setPreview(null); }}
                  multiline
                  minRows={12}
                  fullWidth
                  placeholder='[{"title":"...","summary":"...","item_type":"signal"}]'
                  sx={{ "& textarea": { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 12.5 } }}
                />
              </Stack>
            )}
          </Stack>
        </CardContent>
      </Card>

      <Alert severity="info">
        All injected records are created as UNVERIFIED. This workflow does not update an existing intelligence record, mark anything verified, publish content or enable automatic source monitoring. Those actions belong to later phases and editorial controls.
      </Alert>

      <Card variant="outlined">
        <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ alignItems: { sm: "center" }, justifyContent: "space-between" }}>
            <Box>
              <Typography sx={{ fontWeight: 750 }}>Validate → Preview → Import</Typography>
              <Typography variant="caption" color="text.secondary">Validation is read-only. Customer records are only written after the explicit Import action.</Typography>
            </Box>
            <Stack direction="row" spacing={1}>
              <Button variant="contained" startIcon={<PreviewRounded />} disabled={busy || !options.organizations.length || !pillarId} onClick={validate}>
                Validate & preview
              </Button>
              <Button variant="contained" color="success" startIcon={<SaveRounded />} disabled={busy || !preview?.result.importable} onClick={commit}>
                Import records
              </Button>
            </Stack>
          </Stack>
          {preview ? (
            <>
              <Divider sx={{ my: 2 }} />
              <PreviewPanel preview={preview} />
            </>
          ) : null}
        </CardContent>
      </Card>
    </Stack>
  );
}
