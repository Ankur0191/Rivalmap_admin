import type { Metadata } from "next";
import NextLink from "@/components/ui/next-link";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  FormControl,
  InputLabel,
  MenuItem,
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
  ExpandMoreRounded,
  OpenInNewRounded,
  RefreshRounded,
  ShieldRounded,
} from "@mui/icons-material";
import { requireSuperAdmin } from "@/lib/auth/require-super-admin";
import {
  getEditorialDashboardData,
  type EditorialStatus,
} from "@/lib/data/editorial";
import { saveEditorialDecision } from "./actions";

export const metadata: Metadata = { title: "Editorial & Reviews" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function pretty(value: string | null | undefined): string {
  if (!value) return "Not classified";
  return value.replaceAll("_", " ").replace(/[-\s]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function dateLabel(value: string | null | undefined): string {
  if (!value) return "Date unverified";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unverified"
    : date.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function statusColor(value: string): "success" | "info" | "warning" | "error" | "default" {
  if (value === "approved" || value === "ok") return "success";
  if (value === "auto_classified" || value === "connected") return "info";
  if (value === "needs_research" || value === "deferred" || value === "partial" || value === "needs_date_verification" || value === "low_confidence_review") return "warning";
  if (value === "rejected" || value === "failed" || value === "error") return "error";
  return "default";
}

function pageHref(status: string, search: string, page: number): string {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (search) params.set("q", search);
  params.set("page", String(page));
  return "/editorial?" + params.toString();
}

const EVENT_TYPES = [
  "ACQUISITION", "MERGER", "DIVESTMENT", "PARTNERSHIP", "NEW_SERVICE",
  "NEW_FACILITY", "EXPANSION", "MARKET_ENTRY", "CONTRACT_WIN",
  "LEADERSHIP_CHANGE", "HIRING", "REGULATORY_ACTION", "TECHNOLOGY_LAUNCH",
  "CERTIFICATION", "INVESTMENT", "RESTRUCTURING", "LAYOFF",
  "FINANCIAL_RESULT", "FINANCING", "LEGAL_DISPUTE",
  "STRATEGIC_INITIATIVE", "SUSTAINABILITY",
];

function Metric({ label, value, helper }: { label: string; value: number; helper: string }) {
  return (
    <Card variant="outlined" sx={{ height: "100%" }}>
      <CardContent sx={{ p: 2.1 }}>
        <Typography variant="body2" color="text.secondary">{label}</Typography>
        <Typography variant="h4" sx={{ fontWeight: 800, mt: 0.45 }}>{value.toLocaleString("en-IN")}</Typography>
        <Typography variant="caption" color="text.secondary">{helper}</Typography>
      </CardContent>
    </Card>
  );
}

export default async function EditorialPage({ searchParams }: { searchParams: SearchParams }) {
  await requireSuperAdmin();
  const params = await searchParams;
  const status = (first(params.status) || "needs_review") as EditorialStatus;
  const search = first(params.q);
  const page = Math.max(0, Number.parseInt(first(params.page) || "0", 10) || 0);
  const data = await getEditorialDashboardData({ status, search, page });
  const pages = Math.max(1, Math.ceil(data.totalCount / data.pageSize));
  const currentPage = Math.min(data.page + 1, pages);

  return (
    <Stack spacing={2.7}>
      <Box sx={{ display: "flex", alignItems: { xs: "flex-start", md: "flex-end" }, justifyContent: "space-between", gap: 2, flexWrap: "wrap" }}>
        <Box>
          <Typography variant="overline" color="primary.main" sx={{ fontWeight: 800, letterSpacing: 1.1 }}>
            TIC RIVALMAP · CONTROL
          </Typography>
          <Typography variant="h4" sx={{ mt: 0.25 }}>Editorial & Reviews</Typography>
          <Typography color="text.secondary" sx={{ mt: 0.6, maxWidth: 820 }}>
            Verify evidence, correct event classification and govern what enters the Bureau Veritas intelligence feed.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Chip icon={<ShieldRounded />} label="SUPER ADMIN" variant="outlined" color="primary" />
          <Button component={NextLink} href="/editorial" variant="outlined" startIcon={<RefreshRounded />}>Refresh</Button>
        </Stack>
      </Box>

      {!data.configured ? (
        <Alert severity="warning">
          <strong>TIC editorial connection is not ready.</strong> {data.connectionMessage}
        </Alert>
      ) : (
        <Alert severity="info" icon={<ShieldRounded />}>
          Connected to <strong>{data.organizationName}</strong>. Source articles remain in TICRivalmap; this console writes review decisions server-side and logs each decision in the Control Plane.
        </Alert>
      )}

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2,minmax(0,1fr))", xl: "repeat(5,minmax(0,1fr))" }, gap: 1.5 }}>
        <Metric label="Needs review" value={data.counts.needsReview} helper="Missing date, event or confidence" />
        <Metric label="Auto-classified" value={data.counts.autoClassified} helper="Passed current confidence rule" />
        <Metric label="Approved" value={data.counts.approved} helper="Human approved" />
        <Metric label="Needs research" value={data.counts.needsResearch + data.counts.deferred} helper="Held from customer feed" />
        <Metric label="Excluded" value={data.counts.rejected} helper="Hidden, evidence retained" />
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", xl: "minmax(0,1.5fr) minmax(420px,1fr)" }, gap: 2 }}>
        <Card variant="outlined">
          <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
            <Stack spacing={1.6}>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                <Box>
                  <Typography variant="h6" sx={{ fontWeight: 750 }}>Source health</Typography>
                  <Typography variant="body2" color="text.secondary">A successful HTTP response is not the same as complete discovery.</Typography>
                </Box>
                <Chip size="small" label={data.sourceHealth.filter((source) => source.status !== "ok" || source.consecutive_failures > 0).length + " need attention"} color={data.sourceHealth.some((source) => source.status !== "ok" || source.consecutive_failures > 0) ? "warning" : "success"} variant="outlined" />
              </Box>
              {data.sourceHealth.length ? (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Publisher</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell align="right">Candidates</TableCell>
                        <TableCell align="right">Fetched</TableCell>
                        <TableCell>Latest verified</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {data.sourceHealth.map((source) => (
                        <TableRow key={source.source_id} hover>
                          <TableCell sx={{ minWidth: 150 }}>
                            <Typography variant="body2" sx={{ fontWeight: 650 }}>{source.source_name}</Typography>
                            <Typography variant="caption" color="text.secondary">{source.consecutive_failures} consecutive failures</Typography>
                          </TableCell>
                          <TableCell><Chip size="small" label={pretty(source.status)} color={statusColor(source.status)} variant="outlined" /></TableCell>
                          <TableCell align="right">{source.candidate_count}</TableCell>
                          <TableCell align="right">{source.article_count}</TableCell>
                          <TableCell sx={{ minWidth: 120, whiteSpace: "nowrap" }}>{dateLabel(source.latest_verified_published_at)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <Typography variant="body2" color="text.secondary">Source health snapshots will appear after the first connected collection run.</Typography>
              )}
            </Stack>
          </CardContent>
        </Card>

        <Card variant="outlined">
          <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
            <Typography variant="h6" sx={{ fontWeight: 750, mb: 0.5 }}>Recent crawl runs</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.4 }}>Discovery coverage and collection outcomes across tracked publishers.</Typography>
            {data.recentRuns.length ? (
              <Stack spacing={1.1}>
                {data.recentRuns.slice(0, 8).map((run) => (
                  <Box key={run.id} sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 1, pb: 1, borderBottom: "1px solid", borderColor: "divider" }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 650 }}>{run.source_name}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {dateLabel(run.started_at)} · {run.candidate_count} candidates · {run.article_count} fetched
                      </Typography>
                    </Box>
                    <Chip size="small" label={pretty(run.status)} color={statusColor(run.status)} variant="outlined" />
                  </Box>
                ))}
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">No crawl-run history is available.</Typography>
            )}
          </CardContent>
        </Card>
      </Box>

      <Card variant="outlined">
        <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
          <Stack spacing={1.5}>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 750 }}>Review inbox</Typography>
              <Typography variant="body2" color="text.secondary">
                {data.totalCount.toLocaleString("en-IN")} records match this view. Approve, correct, hold or exclude without deleting source evidence.
              </Typography>
            </Box>
            <Box component="form" method="get" sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "minmax(180px,1fr) minmax(240px,2fr) auto" }, gap: 1.2, alignItems: "center" }}>
              <FormControl size="small" fullWidth>
                <InputLabel id="editorial-status-label">Queue state</InputLabel>
                <Select labelId="editorial-status-label" name="status" label="Queue state" defaultValue={status}>
                  <MenuItem value="needs_review">Needs review</MenuItem>
                  <MenuItem value="needs_date_verification">Date verification</MenuItem>
                  <MenuItem value="needs_classification">Missing classification</MenuItem>
                  <MenuItem value="low_confidence_review">Low confidence</MenuItem>
                  <MenuItem value="auto_classified">Auto-classified</MenuItem>
                  <MenuItem value="approved">Approved</MenuItem>
                  <MenuItem value="needs_research">Needs research</MenuItem>
                  <MenuItem value="deferred">Deferred</MenuItem>
                  <MenuItem value="rejected">Excluded</MenuItem>
                  <MenuItem value="all">All records</MenuItem>
                </Select>
              </FormControl>
              <TextField name="q" size="small" fullWidth label="Search evidence" placeholder="Headline, source, content" defaultValue={search} />
              <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
                <Button component={NextLink} href="/editorial" color="inherit">Clear</Button>
                <Button type="submit" variant="contained">Filter</Button>
              </Stack>
            </Box>
          </Stack>
        </CardContent>
      </Card>

      {data.configured && data.records.length === 0 ? (
        <Card variant="outlined">
          <CardContent sx={{ p: 5, textAlign: "center" }}>
            <Typography sx={{ fontWeight: 750 }}>No records in this view</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.6 }}>Try another queue state or clear the search filter.</Typography>
          </CardContent>
        </Card>
      ) : null}

      {data.records.map((record) => {
        const selectedEventType = record.event_type_override || record.event_type || "";
        const selectedCompany = record.company_id_override || record.company_id || record.owner_company_id || "";
        const needsManualClassification = !record.event_id;
        const canApprove = Boolean(record.published_at);
        return (
          <Accordion key={record.article_id} disableGutters variant="outlined" sx={{ "&:before": { display: "none" }, borderRadius: 2, overflow: "hidden" }}>
            <AccordionSummary expandIcon={<ExpandMoreRounded />} sx={{ px: 2.2, py: 0.6 }}>
              <Box sx={{ width: "100%", pr: 1 }}>
                <Stack direction={{ xs: "column", md: "row" }} sx={{ alignItems: { xs: "flex-start", md: "center" }, justifyContent: "space-between", gap: 1 }}>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 750, lineHeight: 1.5 }}>{record.title}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {record.source_name} · {dateLabel(record.published_at)} · discovered {dateLabel(record.discovered_at)}
                    </Typography>
                  </Box>
                  <Stack direction="row" spacing={0.7} sx={{ flexWrap: "wrap", rowGap: 0.6 }}>
                    <Chip size="small" label={pretty(record.queue_status)} color={statusColor(record.queue_status)} variant="outlined" />
                    {record.event_type ? <Chip size="small" label={pretty(record.event_type)} variant="outlined" /> : null}
                    {record.event_confidence !== null ? <Chip size="small" label={Math.round(Number(record.event_confidence) * 100) + "% confidence"} variant="outlined" /> : null}
                  </Stack>
                </Stack>
              </Box>
            </AccordionSummary>
            <AccordionDetails sx={{ px: { xs: 2, md: 2.5 }, pb: 2.5, pt: 0.7 }}>
              <Stack spacing={2}>
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "minmax(0,1.5fr) minmax(220px,1fr)" }, gap: 2 }}>
                  <Box>
                    <Typography variant="overline" color="text.secondary">PUBLISHER EVIDENCE</Typography>
                    <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", lineHeight: 1.75, maxHeight: 250, overflow: "auto", mt: 0.5 }}>
                      {record.content || "No extracted article content is available."}
                    </Typography>
                    <Button component="a" href={record.article_url} target="_blank" rel="noreferrer" size="small" endIcon={<OpenInNewRounded />} sx={{ mt: 0.7, px: 0 }}>
                      Open original article
                    </Button>
                  </Box>
                  <Stack spacing={1.1}>
                    <Box>
                      <Typography variant="overline" color="text.secondary">EXTRACTION</Typography>
                      <Typography variant="body2">Publication date source: <strong>{pretty(record.date_source)}</strong></Typography>
                      <Typography variant="body2">Publisher reliability: <strong>{Math.round(Number(record.reliability ?? 0) * 100)}%</strong></Typography>
                      <Typography variant="body2">Event category: <strong>{pretty(record.category)}</strong></Typography>
                      <Typography variant="body2">Customer-feed visibility: <strong>{pretty(record.publication_status)}</strong></Typography>
                    </Box>
                    {record.decision_note ? (
                      <Alert severity="info">
                        <strong>Last review note</strong><br />
                        {record.decision_note}
                        {record.reviewer_email ? " · " + record.reviewer_email : ""}
                      </Alert>
                    ) : null}
                  </Stack>
                </Box>

                <Card variant="outlined" sx={{ bgcolor: "action.hover" }}>
                  <CardContent sx={{ p: { xs: 1.5, md: 2 } }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 750, mb: 1.2 }}>Human review decision</Typography>
                    <Box component="form" action={saveEditorialDecision}>
                      <input type="hidden" name="articleId" value={record.article_id} />
                      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(2,minmax(0,1fr))" }, gap: 1.3 }}>
                        <FormControl size="small" fullWidth>
                          <InputLabel id={"company-" + record.article_id}>Company / entity</InputLabel>
                          <Select labelId={"company-" + record.article_id} name="companyId" label="Company / entity" defaultValue={selectedCompany}>
                            <MenuItem value="">Select company</MenuItem>
                            {data.companies.map((company) => <MenuItem key={company.id} value={company.id}>{company.name}</MenuItem>)}
                          </Select>
                        </FormControl>
                        <FormControl size="small" fullWidth>
                          <InputLabel id={"event-" + record.article_id}>Event classification</InputLabel>
                          <Select labelId={"event-" + record.article_id} name="eventType" label="Event classification" defaultValue={selectedEventType}>
                            <MenuItem value="">No event classification</MenuItem>
                            {EVENT_TYPES.map((eventType) => <MenuItem key={eventType} value={eventType}>{pretty(eventType)}</MenuItem>)}
                          </Select>
                        </FormControl>
                      </Box>
                      <TextField name="decisionNote" label="Reviewer note / correction rationale" placeholder="What did you verify? What should the classifier learn?" size="small" fullWidth multiline minRows={2} sx={{ mt: 1.3 }} />
                      <Stack direction="row" spacing={1} sx={{ mt: 1.4, flexWrap: "wrap", rowGap: 1 }}>
                        <Button type="submit" name="decision" value="approved" variant="contained" color="success" disabled={!canApprove}>
                          Approve & publish
                        </Button>
                        <Button type="submit" name="decision" value="needs_research" variant="outlined" color="warning">
                          Needs research
                        </Button>
                        <Button type="submit" name="decision" value="deferred" variant="outlined" color="inherit">
                          Defer
                        </Button>
                        <Button type="submit" name="decision" value="rejected" variant="outlined" color="error">
                          Exclude from feed
                        </Button>
                      </Stack>
                      {!canApprove ? (
                        <Typography variant="caption" color="warning.main" sx={{ display: "block", mt: 1 }}>
                          Approval is disabled until a publisher publication date is verified. The evidence remains available for research.
                        </Typography>
                      ) : needsManualClassification ? (
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
                          This article has no event yet. Select both a company and event classification before approving to create a reviewed intelligence record.
                        </Typography>
                      ) : null}
                    </Box>
                  </CardContent>
                </Card>
              </Stack>
            </AccordionDetails>
          </Accordion>
        );
      })}

      {data.configured ? (
        <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", pt: 0.5 }}>
          <Typography variant="caption" color="text.secondary">Page {currentPage} of {pages} · {data.totalCount.toLocaleString("en-IN")} records</Typography>
          <Stack direction="row" spacing={1}>
            <Button component={NextLink} href={pageHref(status, search, Math.max(0, data.page - 1))} disabled={data.page <= 0} variant="outlined" size="small">Previous</Button>
            <Button component={NextLink} href={pageHref(status, search, Math.min(pages - 1, data.page + 1))} disabled={currentPage >= pages} variant="outlined" size="small">Next</Button>
          </Stack>
        </Stack>
      ) : null}

      <Alert severity="info">
        Rejected evidence is never deleted. It is marked excluded from the customer feed, and the original article and event remain in TICRivalmap for audit and future re-evaluation.
      </Alert>
    </Stack>
  );
}
