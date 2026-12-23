import type { Metadata } from "next";
import NextLink from "@/components/ui/next-link";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { ArrowOutwardRounded, ApartmentRounded, CheckCircleOutlineRounded, ScheduleRounded } from "@mui/icons-material";
import { getOrganizationDirectory } from "@/lib/data/organizations";
import { hasLifestyleAdminConfiguration } from "@/lib/supabase/lifestyle-admin";
import { OrganizationReconciliationControls } from "@/components/organizations/organization-reconciliation-controls";

export const metadata: Metadata = { title: "Organizations" };

function statusColor(status: string): "success" | "warning" | "error" | "default" {
  if (status === "active" || status === "connected" || status === "claimed") return "success";
  if (status === "provisioning" || status === "pending" || status === "pending_ceo_claim") return "warning";
  if (status === "suspended" || status === "archived" || status === "failed" || status === "disconnected") return "error";
  return "default";
}

function pretty(value: string | null | undefined) {
  if (!value) return "—";
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function dateLabel(value: unknown) {
  if (typeof value !== "string" || !value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? null
    : parsed.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default async function OrganizationsPage({searchParams}:{searchParams:Promise<{q?:string;state?:string}>}) {
  const organizations = await getOrganizationDirectory();
  const params = await searchParams;
  const q = typeof params.q==="string" ? params.q.trim().slice(0,100) : "";
  const state = ["pending","active","unconnected"].find(v=>v===params.state) || "";
  const directory = organizations.filter(org=>{
    if (state==="pending" && org.metadata.ceo_claim_status!=="pending" && org.metadata.onboarding_status!=="pending_ceo_claim") return false;
    if (state==="active" && org.lifecycleStatus!=="active") return false;
    if (state==="unconnected" && org.connections.some(c=>c.status==="connected")) return false;
    return (org.name+" "+org.slug).toLowerCase().includes(q.toLowerCase());
  });
  const suffix = q || state ? "?"+new URLSearchParams({q,state}) : "";
  const activeCount = organizations.filter((item) => item.lifecycleStatus === "active").length;
  const claimPendingCount = organizations.filter((item) =>
    item.metadata.ceo_claim_status === "pending" ||
    item.metadata.onboarding_status === "pending_ceo_claim"
  ).length;
  const connectedCount = organizations.filter((item) =>
    item.connections.some((connection) => connection.status === "connected")
  ).length;
  const lifestyleConnection = organizations.flatMap((item) => item.connections)
    .find((connection) => connection.projectCode === "lifestyle_rivalmap");
  const scheduledMonitor = (lifestyleConnection?.projectMetadata.scheduled_workspace_monitor ?? null) as {
    status?: string;
    checked_at?: string;
    issue_count?: number;
    counts?: { healthChecksHealthy?: number; healthChecksDegraded?: number };
  } | null;

  return (
    <Stack spacing={3}>
      <Box sx={{ display: "flex", alignItems: { xs: "flex-start", md: "flex-end" }, justifyContent: "space-between", gap: 2, flexWrap: "wrap" }}>
        <Box>
          <Typography variant="h4">Organizations</Typography>
          <Typography color="text.secondary" sx={{ mt: 0.7 }}>
            Manage customer workspaces, connections and CEO claims.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button component={NextLink} href="/projects" variant="outlined" endIcon={<ArrowOutwardRounded />}>
            Project registry
          </Button>
          <Button component={NextLink} href="/organizations/new" variant="contained">
            New organization
          </Button>
        </Stack>
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(3,minmax(0,1fr))" }, gap: 2 }}>
        <Card><CardContent sx={{ p: 1.8 }}>
          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
            <Typography color="text.secondary" variant="body2">Registered organizations</Typography>
            <ApartmentRounded color="primary" />
          </Stack>
          <Typography variant="h4" sx={{ mt: 1, fontWeight: 750 }}>{organizations.length}</Typography>

        </CardContent></Card>
        <Card><CardContent sx={{ p: 1.8 }}>
          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
            <Typography color="text.secondary" variant="body2">Active workspaces</Typography>
            <CheckCircleOutlineRounded color="success" />
          </Stack>
          <Typography variant="h4" sx={{ mt: 1, fontWeight: 750 }}>{activeCount}</Typography>

        </CardContent></Card>
        <Card><CardContent sx={{ p: 1.8 }}>
          <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
            <Typography color="text.secondary" variant="body2">Awaiting CEO claim</Typography>
            <ScheduleRounded color="warning" />
          </Stack>
          <Typography variant="h4" sx={{ mt: 1, fontWeight: 750 }}>{claimPendingCount}</Typography>

        </CardContent></Card>
      </Box>

      <Alert severity={scheduledMonitor?.status === "healthy" ? "success" : scheduledMonitor?.status === "degraded" ? "warning" : "info"}>
        <Stack spacing={0.4}>
          <Typography variant="body2" sx={{ fontWeight: 750 }}>
            Daily workspace monitor: {scheduledMonitor?.status ? pretty(scheduledMonitor.status) : "Scheduled — awaiting first run"}
          </Typography>
          <Typography variant="body2">
            {scheduledMonitor?.checked_at
              ? "Last run " + new Date(scheduledMonitor.checked_at).toLocaleString("en-IN") + " · " + (scheduledMonitor.counts?.healthChecksHealthy ?? 0) + " healthy · " + (scheduledMonitor.counts?.healthChecksDegraded ?? 0) + " degraded · " + (scheduledMonitor.issue_count ?? 0) + " findings"
              : "The monitor runs daily at approximately 08:00 India time and records state changes in the audit log."}
          </Typography>
        </Stack>
      </Alert>

      <details className="panel disclosure">
        <summary>Workspace reconciliation</summary>
        <OrganizationReconciliationControls adapterReady={hasLifestyleAdminConfiguration()} />
      </details>

      <Card>
        <CardContent sx={{ p: 0 }}>
          <Box sx={{ p: 1.8, borderBottom: "1px solid", borderColor: "divider" }}>
            <Stack direction={{ xs: "column", sm: "row" }} sx={{ justifyContent: "space-between", alignItems: { xs: "flex-start", sm: "center" }, gap: 1 }}>
              <Box>
                <Typography sx={{ fontWeight: 750 }}>Organization directory</Typography>
                <Typography variant="caption" color="text.secondary">
                  {connectedCount} of {organizations.length} organizations have a verified project connection
                </Typography>
              </Box>
              <form method="get" className="filters" style={{padding:0}}>
                <label>Organization<input type="search" name="q" placeholder="Name or slug" defaultValue={q}/></label>
                <label>Show<select name="state" defaultValue={state}>
                  <option value="">All organizations</option><option value="active">Active</option>
                  <option value="pending">Awaiting CEO claim</option><option value="unconnected">No connection</option>
                </select></label>
                <Button type="submit" variant="contained">Find</Button><Button href="/organizations">Reset</Button>
              </form>
            </Stack>
          </Box>

          {directory.length ? (
            <TableContainer sx={{ overflowX: "auto" }}>
              <Table sx={{ minWidth: 1040 }}>
                <TableHead>
                  <TableRow sx={{ "& th": { bgcolor: "#f8fafc", color: "text.secondary", fontWeight: 750, whiteSpace: "nowrap" } }}>
                    <TableCell>Organization</TableCell>
                    <TableCell>Industry</TableCell>
                    <TableCell>Lifecycle</TableCell>
                    <TableCell>Customer workspace</TableCell>
                    <TableCell>Health</TableCell>
                    <TableCell>CEO ownership</TableCell>
                    <TableCell>Last verified</TableCell>
                    <TableCell>Manage</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {directory.map((organization) => {
                    const connection = organization.connections.find((item) => item.projectCode === "lifestyle_rivalmap") ?? organization.connections[0];
                    const health = (connection?.metadata.health_check ?? null) as { status?: string; drift_count?: number; checked_at?: string } | null;
                    const claimStatus = String(organization.metadata.ceo_claim_status ?? "unknown");
                    const claimExpiry = dateLabel(
                      organization.metadata.claim_expires_at ??
                      connection?.metadata.claim_expires_at
                    );
                    const isPending = claimStatus === "pending" ||
                      organization.metadata.onboarding_status === "pending_ceo_claim";

                    return (
                      <TableRow key={organization.id} hover>
                        <TableCell>
                          <Typography sx={{ fontWeight: 750 }}>{organization.name}</Typography>
                          <Typography variant="caption" color="text.secondary">{organization.slug}</Typography>
                        </TableCell>
                        <TableCell>{pretty(organization.industry)}</TableCell>
                        <TableCell>
                          <Chip size="small" color={statusColor(organization.lifecycleStatus)} label={pretty(organization.lifecycleStatus)} variant="outlined" />
                        </TableCell>
                        <TableCell>
                          {connection ? (
                            <Stack spacing={0.3} sx={{ alignItems: "flex-start" }}>
                              <Typography variant="body2" sx={{ fontWeight: 650 }}>{connection.projectName}</Typography>
                              <Typography variant="caption" color="text.secondary">{connection.remoteSlug ?? "Remote workspace"} · {pretty(connection.status)}</Typography>
                              <Typography variant="caption" color="text.secondary">Ref: {connection.remoteOrganizationId ?? "Not mapped"}</Typography>
                            </Stack>
                          ) : (
                            <Chip size="small" label="Not connected" color="warning" variant="outlined" />
                          )}
                        </TableCell>
                        <TableCell>
                          {health?.status ? (
                            <Stack spacing={0.3} sx={{ alignItems: "flex-start" }}>
                              <Chip
                                size="small"
                                color={health.status === "healthy" ? "success" : health.status === "degraded" ? "warning" : "error"}
                                label={pretty(health.status)}
                                variant="outlined"
                              />
                              {typeof health.drift_count === "number" && health.drift_count > 0 ? (
                                <Typography variant="caption" color="text.secondary">{health.drift_count} item(s) to review</Typography>
                              ) : null}
                            </Stack>
                          ) : (
                            <Chip size="small" label="Not checked" variant="outlined" />
                          )}
                        </TableCell>
                        <TableCell>
                          <Stack spacing={0.4} sx={{ alignItems: "flex-start" }}>
                            <Chip
                              size="small"
                              color={isPending ? "warning" : claimStatus === "claimed" ? "success" : "default"}
                              label={isPending ? "Awaiting CEO claim" : pretty(claimStatus)}
                              variant="outlined"
                            />
                            {claimExpiry ? <Typography variant="caption" color="text.secondary">Code expires {claimExpiry}</Typography> : null}
                          </Stack>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">{dateLabel(connection?.lastVerifiedAt) ?? "—"}</Typography>
                        </TableCell>
                        <TableCell>
                          <Button component={NextLink} href={"/organizations/" + organization.id + suffix} size="small" variant="outlined">
                            Manage
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <Box sx={{ p: 5, textAlign: "center" }}>
              <Typography sx={{ fontWeight: 750 }}>{suffix ? "No matching organizations" : "No organizations are registered"}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.7 }}>
                {suffix ? "Clear the filters to view all workspaces." : "Create an organization to get started."}
              </Typography>
            </Box>
          )}
        </CardContent>
      </Card>
    </Stack>
  );
}
