"use client";

import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  Stack,
  Typography,
} from "@mui/material";
import MonitorHeartRounded from "@mui/icons-material/MonitorHeartRounded";
import RefreshRounded from "@mui/icons-material/RefreshRounded";
import {
  runOrganizationHealthCheck,
  type OrganizationHealthCheckItem,
  type OrganizationHealthCheckResult,
  type OrganizationHealthMetrics,
} from "@/app/(admin)/organizations/actions";

type HealthView = {
  status: "healthy" | "degraded" | "unreachable" | "missing";
  checkedAt: string;
  checks: OrganizationHealthCheckItem[];
  metrics: OrganizationHealthMetrics | null;
  driftItems: string[];
};

type Props = {
  organizationId: string;
  adapterReady: boolean;
  initialHealth: HealthView | null;
};

function healthColor(status: string): "success" | "warning" | "error" | "default" {
  if (status === "healthy") return "success";
  if (status === "degraded") return "warning";
  if (status === "unreachable" || status === "missing") return "error";
  return "default";
}

function checkColor(status: string): "success" | "warning" | "error" {
  if (status === "pass") return "success";
  if (status === "warning") return "warning";
  return "error";
}

export function OrganizationHealthControls({
  organizationId,
  adapterReady,
  initialHealth,
}: Props) {
  const [health, setHealth] = useState<HealthView | null>(initialHealth);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runCheck() {
    setBusy(true);
    setError(null);
    try {
      const result: OrganizationHealthCheckResult = await runOrganizationHealthCheck(organizationId);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setHealth({
        status: result.status,
        checkedAt: result.checkedAt,
        checks: result.checks,
        metrics: result.metrics,
        driftItems: result.driftItems,
      });
    } catch {
      setError("The health check failed unexpectedly. Check deployment logs before retrying.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack spacing={2}>
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: { xs: "flex-start", sm: "center" }, gap: 2, flexWrap: "wrap" }}>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 750 }}>Connection health & configuration drift</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4 }}>
                Runs a live read-only check against the mapped Lifestyle workspace and records the result in the Control Plane.
              </Typography>
            </Box>
            {health ? (
              <Chip
                color={healthColor(health.status)}
                variant="outlined"
                label={health.status.replaceAll("_", " ").toUpperCase()}
              />
            ) : (
              <Chip color="default" variant="outlined" label="NOT CHECKED" />
            )}
          </Box>

          {!adapterReady && (
            <Alert severity="warning">
              The Lifestyle server credential is not available to this deployment, so the remote health check is disabled.
            </Alert>
          )}

          <Stack direction={{ xs: "column", sm: "row" }} sx={{ alignItems: { sm: "center" }, justifyContent: "space-between", gap: 1 }}>
            <Typography variant="caption" color="text.secondary">
              {health ? "Last checked: " + new Date(health.checkedAt).toLocaleString("en-IN") : "No live health check has been recorded yet."}
            </Typography>
            <Button
              variant="contained"
              disabled={!adapterReady || busy}
              onClick={() => void runCheck()}
              startIcon={busy ? <CircularProgress size={16} color="inherit" /> : health ? <RefreshRounded /> : <MonitorHeartRounded />}
            >
              {busy ? "Checking workspace…" : "Run health check"}
            </Button>
          </Stack>

          {error && <Alert severity="error">{error}</Alert>}

          {health && (
            <>
              <Divider />
              {health.metrics && (
                <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2,minmax(0,1fr))", sm: "repeat(5,minmax(0,1fr))" }, gap: 1 }}>
                  {[
                    ["Roles", health.metrics.roles],
                    ["Permissions", health.metrics.permissions],
                    ["Delegation", health.metrics.delegationRules],
                    ["Enabled pillars", health.metrics.enabledPillars],
                    ["Settings rows", health.metrics.workspaceSettings],
                  ].map(([label, value]) => (
                    <Box key={String(label)} sx={{ p: 1.2, border: "1px solid", borderColor: "divider", borderRadius: 1.5 }}>
                      <Typography variant="caption" color="text.secondary">{label}</Typography>
                      <Typography variant="h6" sx={{ fontWeight: 750 }}>{value}</Typography>
                    </Box>
                  ))}
                </Box>
              )}

              <Stack spacing={1}>
                {health.checks.map((item) => (
                  <Box key={item.key} sx={{ display: "flex", alignItems: "flex-start", gap: 1, justifyContent: "space-between" }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>{item.label}</Typography>
                      <Typography variant="caption" color="text.secondary">{item.detail}</Typography>
                    </Box>
                    <Chip size="small" color={checkColor(item.status)} variant="outlined" label={item.status.toUpperCase()} />
                  </Box>
                ))}
              </Stack>

              {health.driftItems.length > 0 && (
                <Alert severity="warning">
                  {health.driftItems.length} configuration issue(s) need review. This check is diagnostic only; it does not rewrite customer data or apply automatic repairs.
                </Alert>
              )}
              {health.status === "healthy" && (
                <Alert severity="success">The customer project is reachable and the checked workspace identity and foundation are consistent.</Alert>
              )}
            </>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
