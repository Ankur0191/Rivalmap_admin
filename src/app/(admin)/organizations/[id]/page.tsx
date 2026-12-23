import type { Metadata } from "next";
import { notFound } from "next/navigation";
import NextLink from "@/components/ui/next-link";
import {
  Alert,
  Box,
  
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  Stack,
  Typography,
} from "@mui/material";
import ArrowBackRounded from "@mui/icons-material/ArrowBackRounded";
import { getOrganizationDirectory } from "@/lib/data/organizations";
import { hasLifestyleAdminConfiguration } from "@/lib/supabase/lifestyle-admin";
import { OrganizationClaimControls } from "@/components/organizations/organization-claim-controls";
import { OrganizationHealthControls } from "@/components/organizations/organization-health-controls";

type Props = { searchParams: Promise<Record<string,string|string[]|undefined>>; params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "Organization details" };

function dateLabel(value: unknown) {
  if (typeof value !== "string" || !value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-IN");
}

export default async function OrganizationDetailPage({ params, searchParams }: Props) {
  const search = await searchParams;
  const back = new URLSearchParams();
  for (const field of ["q","state"]) {
    const value = search[field];
    if (typeof value==="string" && value) back.set(field,value);
  }
  const { id } = await params;
  const organizations = await getOrganizationDirectory();
  const organization = organizations.find((item) => item.id === id);
  if (!organization) notFound();

  const connection = organization.connections.find((item) => item.projectCode === "lifestyle_rivalmap") ?? organization.connections[0];
  const metadata = organization.metadata;
  const claimStatus = String(metadata.ceo_claim_status ?? connection?.metadata.ceo_claim_status ?? "unknown");
  const claimEmail = String(metadata.claim_email ?? connection?.metadata.claim_email ?? "");
  const claimExpiry = String(metadata.claim_expires_at ?? connection?.metadata.claim_expires_at ?? "");
  const onboarding = String(metadata.onboarding_status ?? connection?.metadata.onboarding_status ?? "unknown");
  const healthSnapshot = (connection?.metadata.health_check ?? null) as {
    status?: string;
    checked_at?: string;
    checks?: Array<{ key: string; label: string; status: "pass" | "warning" | "fail"; detail: string }>;
    metrics?: { roles: number; permissions: number; delegationRules: number; enabledPillars: number; workspaceSettings: number } | null;
    drift_items?: string[];
  } | null;
  const initialHealth = healthSnapshot &&
    ["healthy", "degraded", "unreachable", "missing"].includes(String(healthSnapshot.status)) &&
    typeof healthSnapshot.checked_at === "string"
    ? {
        status: healthSnapshot.status as "healthy" | "degraded" | "unreachable" | "missing",
        checkedAt: healthSnapshot.checked_at,
        checks: healthSnapshot.checks ?? [],
        metrics: healthSnapshot.metrics ?? null,
        driftItems: healthSnapshot.drift_items ?? [],
      }
    : null;

  return (
    <Stack spacing={3}>
      <Box sx={{ display: "flex", alignItems: { xs: "flex-start", sm: "center" }, justifyContent: "space-between", gap: 2, flexWrap: "wrap" }}>
        <Box>
          <Typography variant="h4">{organization.name}</Typography>
          <Typography color="text.secondary" sx={{ mt: 0.7 }}>{organization.slug} · {organization.industry?.replaceAll("_", " ") ?? "Unclassified"}</Typography>
        </Box>
        <Button component={NextLink} href={"/organizations"+(back.size ? "?"+back : "")} variant="outlined" startIcon={<ArrowBackRounded />}>Back to directory</Button>
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3,minmax(0,1fr))" }, gap: 2 }}>
        <Card><CardContent>
          <Typography variant="caption" color="text.secondary">Platform lifecycle</Typography>
          <Typography variant="h6" sx={{ mt: 0.5, fontWeight: 750 }}>{organization.lifecycleStatus.replaceAll("_", " ")}</Typography>
        </CardContent></Card>
        <Card><CardContent>
          <Typography variant="caption" color="text.secondary">Customer onboarding</Typography>
          <Typography variant="h6" sx={{ mt: 0.5, fontWeight: 750 }}>{onboarding.replaceAll("_", " ")}</Typography>
        </CardContent></Card>
        <Card><CardContent>
          <Typography variant="caption" color="text.secondary">CEO claim state</Typography>
          <Box sx={{ mt: 0.7 }}><Chip size="small" color={claimStatus === "pending" ? "warning" : claimStatus === "claimed" ? "success" : "default"} label={claimStatus.replaceAll("_", " ")} variant="outlined" /></Box>
        </CardContent></Card>
      </Box>

      <Card variant="outlined">
        <CardContent>
          <Typography variant="h6" sx={{ fontWeight: 750 }}>Customer project connection</Typography>
          <Divider sx={{ my: 2 }} />
          {connection ? (
            <Stack spacing={1.2}>
              <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
                <Box><Typography variant="caption" color="text.secondary">Project</Typography><Typography sx={{ fontWeight: 650 }}>{connection.projectName}</Typography></Box>
                <Box><Typography variant="caption" color="text.secondary">Connection state</Typography><Typography sx={{ fontWeight: 650 }}>{connection.status}</Typography></Box>
                <Box><Typography variant="caption" color="text.secondary">Customer organization ID</Typography><Typography sx={{ fontFamily: "monospace", fontSize: 13 }}>{connection.remoteOrganizationId ?? "Not provisioned"}</Typography></Box>
                <Box><Typography variant="caption" color="text.secondary">Workspace slug</Typography><Typography sx={{ fontWeight: 650 }}>{connection.remoteSlug ?? "—"}</Typography></Box>
                <Box><Typography variant="caption" color="text.secondary">Last verified</Typography><Typography>{dateLabel(connection.lastVerifiedAt)}</Typography></Box>
                <Box><Typography variant="caption" color="text.secondary">Claim expiry</Typography><Typography>{dateLabel(claimExpiry)}</Typography></Box>
              </Box>
            </Stack>
          ) : (
            <Alert severity="warning">This organization does not yet have a customer project connection.</Alert>
          )}
        </CardContent>
      </Card>

      {connection?.remoteOrganizationId ? (
        <OrganizationHealthControls
          organizationId={organization.id}
          adapterReady={hasLifestyleAdminConfiguration()}
          initialHealth={initialHealth}
        />
      ) : null}

      {connection?.remoteOrganizationId ? (
        <OrganizationClaimControls
          organizationId={organization.id}
          remoteOrganizationId={connection.remoteOrganizationId}
          claimEmail={claimEmail}
          claimStatus={claimStatus}
          claimExpiry={claimExpiry || null}
          adapterReady={hasLifestyleAdminConfiguration()}
        />
      ) : null}
    </Stack>
  );
}
