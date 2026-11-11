import type { Metadata } from "next";
import NextLink from "@/components/ui/next-link";
import {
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
import { requireSuperAdmin } from "@/lib/auth/require-super-admin";
import { AddRounded } from "@mui/icons-material";
import { getIntelligenceExplorerData } from "@/lib/data/intelligence";

export const metadata: Metadata = { title: "Intelligence Explorer" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function pretty(value: string | null | undefined): string {
  if (!value) return "Uncategorised";
  return value.replaceAll("_", " ").replace(/[-\s]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function dateLabel(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function verificationColor(value: string): "success" | "info" | "warning" | "error" | "default" {
  if (value === "verified") return "success";
  if (value === "corroborated") return "info";
  if (value === "disputed" || value === "rejected") return "error";
  if (value === "unverified" || value === "inferred" || value === "preview") return "warning";
  return "default";
}

function buildPageHref(
  filters: Record<string, string>,
  page: number,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  params.set("page", String(page));
  return "/intelligence?" + params.toString();
}

function MetricCard({ label, value, helper }: { label: string; value: string | number; helper: string }) {
  return (
    <Card variant="outlined" sx={{ height: "100%" }}>
      <CardContent sx={{ p: 2.2 }}>
        <Typography variant="body2" color="text.secondary">{label}</Typography>
        <Typography variant="h4" sx={{ fontWeight: 800, mt: 0.55 }}>{value}</Typography>
        <Typography variant="caption" color="text.secondary">{helper}</Typography>
      </CardContent>
    </Card>
  );
}

export default async function IntelligencePage({ searchParams }: { searchParams: SearchParams }) {
  const actor = await requireSuperAdmin();
  const params = await searchParams;
  const filters = {
    organizationId: first(params.organization),
    pillarId: first(params.pillar),
    category: first(params.category),
    itemType: first(params.type),
    verificationStatus: first(params.status),
    search: first(params.q),
    page: Math.max(0, Number.parseInt(first(params.page) || "0", 10) || 0),
  };
  const data = await getIntelligenceExplorerData(filters);
  const pageCount = Math.max(1, Math.ceil(data.filteredRecordCount / data.pageSize));
  const displayPage = Math.min(data.page + 1, pageCount);
  const filterQuery = {
    organization: filters.organizationId,
    pillar: filters.pillarId,
    category: filters.category,
    type: filters.itemType,
    status: filters.verificationStatus,
    q: filters.search,
  };

  return (
    <Stack spacing={3}>
      <Box sx={{ display: "flex", alignItems: { xs: "flex-start", md: "flex-end" }, justifyContent: "space-between", gap: 2, flexWrap: "wrap" }}>
        <Box>
          <Typography variant="overline" color="primary.main" sx={{ fontWeight: 800, letterSpacing: 1.1 }}>
            CONTROL · PHASE 4
          </Typography>
          <Typography variant="h4" sx={{ mt: 0.3 }}>Intelligence Explorer</Typography>
          <Typography color="text.secondary" sx={{ mt: 0.7, maxWidth: 780 }}>
            Explore customer intelligence across connected organisations, all configured pillars and the underlying source evidence.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <Chip label="EXPLORER · READ ONLY" color="info" variant="outlined" />
          <Button component={NextLink} href="/intelligence/inject" variant="contained" startIcon={<AddRounded />}>
            Inject intelligence
          </Button>
        </Stack>
      </Box>

      {data.connectionMessage ? (
        <Alert severity={data.configured ? "warning" : "error"}>{data.connectionMessage}</Alert>
      ) : null}

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2,minmax(0,1fr))", xl: "repeat(4,minmax(0,1fr))" }, gap: 1.7 }}>
        <MetricCard label="Intelligence records" value={data.totalRecordCount.toLocaleString("en-IN")} helper="Across connected Lifestyle workspaces" />
        <MetricCard label="Connected organisations" value={data.organizations.length} helper="Mapped to the Control Plane" />
        <MetricCard label="Pillars configured" value={data.pillars.length} helper="Loaded from the customer pillar catalogue" />
        <MetricCard label="Matching records" value={data.filteredRecordCount.toLocaleString("en-IN")} helper="After applying your filters" />
      </Box>

      <Card variant="outlined">
        <CardContent sx={{ p: { xs: 2, md: 2.6 } }}>
          <Stack spacing={1.8}>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 750 }}>Intelligence filters</Typography>
              <Typography variant="body2" color="text.secondary">Filter by connected workspace, pillar, category, record type and verification status.</Typography>
            </Box>
            <Box component="form" method="get" sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2,minmax(0,1fr))", xl: "repeat(4,minmax(0,1fr))" }, gap: 1.5 }}>
              <TextField
                name="q"
                label="Search intelligence"
                placeholder="Title, summary or source"
                defaultValue={filters.search}
                size="small"
                fullWidth
              />
              <FormControl size="small" fullWidth>
                <InputLabel id="organization-filter-label">Organisation</InputLabel>
                <Select labelId="organization-filter-label" name="organization" label="Organisation" defaultValue={filters.organizationId}>
                  <MenuItem value="">All connected organisations</MenuItem>
                  {data.organizations.map((organization) => (
                    <MenuItem key={organization.id} value={organization.id}>{organization.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl size="small" fullWidth>
                <InputLabel id="pillar-filter-label">Pillar</InputLabel>
                <Select labelId="pillar-filter-label" name="pillar" label="Pillar" defaultValue={filters.pillarId}>
                  <MenuItem value="">All pillars</MenuItem>
                  {data.pillars.map((pillar) => (
                    <MenuItem key={pillar.id} value={pillar.id}>{pillar.name}{pillar.isActive ? "" : " · Inactive"}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl size="small" fullWidth>
                <InputLabel id="category-filter-label">Category</InputLabel>
                <Select labelId="category-filter-label" name="category" label="Category" defaultValue={filters.category}>
                  <MenuItem value="">All categories</MenuItem>
                  {data.categories.map((category) => <MenuItem key={category} value={category}>{pretty(category)}</MenuItem>)}
                </Select>
              </FormControl>
              <FormControl size="small" fullWidth>
                <InputLabel id="type-filter-label">Record type</InputLabel>
                <Select labelId="type-filter-label" name="type" label="Record type" defaultValue={filters.itemType}>
                  <MenuItem value="">All record types</MenuItem>
                  {data.itemTypes.map((type) => <MenuItem key={type} value={type}>{pretty(type)}</MenuItem>)}
                </Select>
              </FormControl>
              <FormControl size="small" fullWidth>
                <InputLabel id="status-filter-label">Verification status</InputLabel>
                <Select labelId="status-filter-label" name="status" label="Verification status" defaultValue={filters.verificationStatus}>
                  <MenuItem value="">All statuses</MenuItem>
                  {["unverified", "reported", "corroborated", "verified", "disputed", "rejected", "inferred", "preview"].map((status) => (
                    <MenuItem key={status} value={status}>{pretty(status)}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <Stack direction="row" spacing={1} sx={{ gridColumn: { xs: "auto", sm: "1 / -1" }, justifyContent: "flex-end", alignItems: "center" }}>
                <Button component={NextLink} href="/intelligence" variant="text" color="inherit">Clear filters</Button>
                <Button type="submit" variant="contained">Apply filters</Button>
              </Stack>
            </Box>
          </Stack>
        </CardContent>
      </Card>

      <Card variant="outlined">
        <CardContent sx={{ p: { xs: 2, md: 2.6 } }}>
          <Stack spacing={1.6}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1, flexWrap: "wrap" }}>
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 750 }}>Pillar catalogue</Typography>
                <Typography variant="body2" color="text.secondary">Pillar definitions are read from the customer database; a pillar may be available but disabled in a particular workspace.</Typography>
              </Box>
              <Chip size="small" label={data.pillars.length + " configured"} variant="outlined" />
            </Box>
            {data.pillars.length ? (
              <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2,minmax(0,1fr))", xl: "repeat(3,minmax(0,1fr))" }, gap: 1 }}>
                {data.pillars.map((pillar) => {
                  const enabledCount = pillar.enabledOrganizationIds.length;
                  const enabled = filters.organizationId
                    ? pillar.enabledOrganizationIds.includes(filters.organizationId)
                    : enabledCount > 0;
                  return (
                    <Card key={pillar.id} variant="outlined" sx={{ bgcolor: enabled ? "background.paper" : "action.hover" }}>
                      <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "flex-start", gap: 1 }}>
                          <Typography variant="body2" sx={{ fontWeight: 750 }}>{pillar.name}</Typography>
                          <Chip size="small" variant="outlined" color={enabled && pillar.isActive ? "success" : "default"} label={!pillar.isActive ? "Inactive" : enabled ? "Enabled" : "Disabled"} />
                        </Stack>
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.6 }}>
                          {filters.organizationId
                            ? (enabled ? "Enabled in selected workspace" : "Not enabled in selected workspace")
                            : enabledCount + " of " + data.organizations.length + " workspaces enabled"}
                        </Typography>
                        <Button
                          component={NextLink}
                          size="small"
                          href={buildPageHref({ ...filterQuery, pillar: pillar.id }, 0)}
                          sx={{ mt: 0.5, px: 0, minWidth: 0 }}
                        >
                          Explore records
                        </Button>
                      </CardContent>
                    </Card>
                  );
                })}
              </Box>
            ) : (
              <Alert severity="info">No pillar definitions are available from the connected customer project.</Alert>
            )}
          </Stack>
        </CardContent>
      </Card>

      <Card variant="outlined">
        <CardContent sx={{ p: 0 }}>
          <Box sx={{ p: 2.4, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, flexWrap: "wrap", borderBottom: "1px solid", borderColor: "divider" }}>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 750 }}>Intelligence records</Typography>
              <Typography variant="caption" color="text.secondary">
                {data.filteredRecordCount.toLocaleString("en-IN")} matching records · sorted by most recently updated
              </Typography>
            </Box>
            <Chip size="small" label="CUSTOMER SOURCE OF TRUTH" color="primary" variant="outlined" />
          </Box>
          {data.records.length ? (
            <TableContainer sx={{ overflowX: "auto" }}>
              <Table sx={{ minWidth: 1120 }}>
                <TableHead>
                  <TableRow sx={{ "& th": { bgcolor: "#f8fafc", color: "text.secondary", fontWeight: 750, whiteSpace: "nowrap" } }}>
                    <TableCell>Intelligence</TableCell>
                    <TableCell>Organisation</TableCell>
                    <TableCell>Pillar</TableCell>
                    <TableCell>Category</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Confidence</TableCell>
                    <TableCell>Source</TableCell>
                    <TableCell>Updated</TableCell>
                    <TableCell>Record</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.records.map((record) => (
                    <TableRow key={record.id} hover>
                      <TableCell sx={{ minWidth: 270, maxWidth: 360 }}>
                        <Typography variant="body2" sx={{ fontWeight: 750 }}>{record.title}</Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", mt: 0.35 }}>
                          {record.summary || "No summary provided"}
                        </Typography>
                      </TableCell>
                      <TableCell>{record.organizationName}</TableCell>
                      <TableCell sx={{ minWidth: 160 }}>{record.pillarName}</TableCell>
                      <TableCell>{pretty(record.category)}</TableCell>
                      <TableCell>{pretty(record.itemType)}</TableCell>
                      <TableCell><Chip size="small" color={verificationColor(record.verificationStatus)} label={pretty(record.verificationStatus)} variant="outlined" /></TableCell>
                      <TableCell>{record.confidence === null ? "—" : Math.round(record.confidence * 100) + "%"}</TableCell>
                      <TableCell sx={{ minWidth: 150, maxWidth: 220 }}>
                        {record.sourceUrl ? (
                          <Typography component="a" href={record.sourceUrl} target="_blank" rel="noreferrer" variant="body2" sx={{ color: "primary.main", textDecoration: "none", overflowWrap: "anywhere" }}>
                            {record.sourceName || record.sourceTitle || "Open source"}
                          </Typography>
                        ) : record.sourceName || record.sourceTitle || "—"}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>{dateLabel(record.updatedAt)}</TableCell>
                      <TableCell>
                        <Button component={NextLink} href={"/intelligence/" + record.id} size="small" variant="outlined">Inspect</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <Box sx={{ p: 5, textAlign: "center" }}>
              <Typography sx={{ fontWeight: 750 }}>No intelligence records found</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.7 }}>
                Try clearing one or more filters, or select another connected organisation. Empty pillars remain visible above.
              </Typography>
            </Box>
          )}
          <Box sx={{ p: 2, borderTop: "1px solid", borderColor: "divider", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
            <Typography variant="caption" color="text.secondary">Page {displayPage} of {pageCount} · {data.pageSize} records per page</Typography>
            <Stack direction="row" spacing={1}>
              <Button
                component={NextLink}
                href={buildPageHref(filterQuery, Math.max(0, data.page - 1))}
                variant="outlined"
                size="small"
                disabled={data.page <= 0}
              >
                Previous
              </Button>
              <Button
                component={NextLink}
                href={buildPageHref(filterQuery, Math.min(pageCount - 1, data.page + 1))}
                variant="outlined"
                size="small"
                disabled={data.page >= pageCount - 1}
              >
                Next
              </Button>
            </Stack>
          </Box>
        </CardContent>
      </Card>

      <Alert severity="info">
The Explorer remains read-only. Use Inject intelligence for separately permissioned manual or bulk creation; imported records start unverified and existing records are never updated by injection.
      </Alert>
      <Typography variant="caption" color="text.secondary">
        Signed in as {actor.displayName || actor.email || "Super Admin"} · Lifestyle Rivalmap adapter · Phase 4(i)
      </Typography>
    </Stack>
  );
}
