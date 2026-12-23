import type { Metadata } from "next";
import NextLink from "@/components/ui/next-link";
import {
  ApartmentRounded,
  StorageRounded,
  HistoryRounded,
  ShieldRounded,
  ArrowForwardRounded,
  CheckCircleOutlineRounded,
  LockOutlined,
  PeopleAltRounded,
} from "@mui/icons-material";
import { Alert, Box, Button, Card, CardContent, Chip, Stack, Typography } from "@mui/material";
import { MetricCard } from "@/components/ui/metric-card";
import { getDashboardMetrics } from "@/lib/data/dashboard";

export const metadata: Metadata = { title: "Command Centre" };

const modules = [
  { title: "Project Registry", description: "Inspect registered projects and their connection status.", href: "/projects", label: "Directory" },
  { title: "Organization Directory", description: "View global organizations and their project connections.", href: "/organizations", label: "Workspaces" },
  { title: "Users & Executives", description: "Manage platform administrators and inspect customer users and executive leadership.", href: "/users", label: "Accounts" },
  { title: "Intelligence Explorer", description: "Inspect pillar records, source evidence and customer visibility.", href: "/intelligence", label: "Explorer" },
  { title: "Editorial & Reviews", description: "Review discovered intelligence and manage publication decisions.", href: "/editorial", label: "Reviews" },
  { title: "Product Analytics", description: "Understand screen engagement, interactions and user journeys.", href: "/analytics", label: "TIC activity" },
  { title: "Audit Logs", description: "Inspect platform-wide administrative actions and change history.", href: "/audit", label: "History" },
];

export default async function DashboardPage() {
  const metrics = await getDashboardMetrics();
  const configured = metrics !== null;

  return (
    <Stack spacing={3}>
      <Box sx={{ display: "flex", alignItems: { xs: "flex-start", md: "flex-end" }, justifyContent: "space-between", gap: 2, flexWrap: "wrap" }}>
        <Box>
          <Typography variant="overline" color="primary.main" sx={{ fontWeight: 800, letterSpacing: 1.1 }}>RIVALMAP PLATFORM</Typography>
          <Typography variant="h4" sx={{ mt: 0.3 }}>Command Centre</Typography>
          <Typography color="text.secondary" sx={{ mt: 0.7 }}>One control plane for every Rivalmap product and customer workspace.</Typography>
        </Box>
        <Chip icon={<CheckCircleOutlineRounded />} label={configured ? "Control Plane connected" : "Setup required"} color={configured ? "success" : "warning"} variant="outlined" />
      </Box>

      {!configured ? (
        <Alert severity="info" icon={<LockOutlined />}>
          <strong>Control Plane connection is pending.</strong> The application shell is ready. Connect the dedicated Supabase project, apply the foundation migration and bootstrap the first Super Admin to enable live metrics.
        </Alert>
      ) : null}

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2,minmax(0,1fr))", xl: "repeat(4,minmax(0,1fr))" }, gap: 2 }}>
        <MetricCard label="Registered projects" value={metrics ? String(metrics.projects) : "—"} helper={configured ? "Across connected Supabase accounts" : "Awaiting Control Plane"} icon={<StorageRounded />} />
        <MetricCard label="Organizations" value={metrics ? String(metrics.organizations) : "—"} helper="Global organization registry" icon={<ApartmentRounded />} />
        <MetricCard label="Active administrators" value={metrics ? String(metrics.admins) : "—"} helper="Platform-level access" icon={<ShieldRounded />} />
        <MetricCard label="Admin actions · 24h" value={metrics ? String(metrics.recentAdminActions) : "—"} helper="Recorded in the audit ledger" icon={<HistoryRounded />} />
      </Box>

      <Box>
        <Stack direction="row" sx={{ mb: 1.6, alignItems: "center", justifyContent: "space-between" }}>
          <Typography variant="h6">Platform modules</Typography>
          <Typography variant="caption" color="text.secondary">Choose a workspace tool</Typography>
        </Stack>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(2,minmax(0,1fr))", xl: "repeat(3,minmax(0,1fr))" }, gap: 2 }}>
          {modules.map((module) => (
            <Card key={module.title} sx={{ height: "100%" }}>
              <CardContent sx={{ p: 2.4, height: "100%", display: "flex", flexDirection: "column" }}>
                <Stack direction="row" sx={{ mb: 1.2, justifyContent: "space-between", alignItems: "center" }}>
                  <Typography sx={{ fontWeight: 750 }}>{module.title}</Typography>
                  <Chip size="small" label={module.label} variant="outlined" />
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6, flex: 1 }}>{module.description}</Typography>
                <Button component={NextLink} href={module.href} endIcon={<ArrowForwardRounded />} sx={{ alignSelf: "flex-start", mt: 2, px: 0 }}>Open module</Button>
              </CardContent>
            </Card>
          ))}
        </Box>
      </Box>

      <Card sx={{ bgcolor: "#142b46", color: "#fff", border: 0 }}>
        <CardContent sx={{ p: { xs: 2.5, md: 3 } }}>
          <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ alignItems: { xs: "flex-start", md: "center" }, justifyContent: "space-between" }}>
            <Box>
              <Typography variant="h6" sx={{ color: "#fff" }}>Built for platform-wide visibility</Typography>
              <Typography variant="body2" sx={{ color: "rgba(255,255,255,.7)", mt: 0.5 }}>Customer databases remain independent. Elevated access is mediated through server-side project adapters.</Typography>
            </Box>
            <Chip icon={<PeopleAltRounded />} label="SECURE CONTROL PLANE" sx={{ bgcolor: "rgba(255,255,255,.12)", color: "#fff", fontWeight: 700 }} />
          </Stack>
        </CardContent>
      </Card>
    </Stack>
  );
}
