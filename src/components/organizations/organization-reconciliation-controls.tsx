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
import SyncRounded from "@mui/icons-material/SyncRounded";
import {
  runLifestyleWorkspaceReconciliation,
  type WorkspaceReconciliationResult,
} from "@/app/(admin)/organizations/actions";

type Props = { adapterReady: boolean };

export function OrganizationReconciliationControls({ adapterReady }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Extract<WorkspaceReconciliationResult, { success: true }> | null>(null);

  async function reconcile() {
    setBusy(true);
    setError(null);
    try {
      const response: WorkspaceReconciliationResult = await runLifestyleWorkspaceReconciliation();
      if (!response.success) {
        setError(response.error);
        return;
      }
      setResult(response);
    } catch {
      setError("The reconciliation request failed unexpectedly. Check deployment logs before retrying.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack spacing={1.8}>
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: { xs: "flex-start", sm: "center" }, gap: 2, flexWrap: "wrap" }}>
            <Box>
              <Typography sx={{ fontWeight: 750 }}>Platform workspace reconciliation</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.3 }}>
                Compare the complete Lifestyle customer workspace registry with its Control Plane mappings.
              </Typography>
            </Box>
            <Button
              variant="outlined"
              disabled={!adapterReady || busy}
              onClick={() => void reconcile()}
              startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <SyncRounded />}
            >
              {busy ? "Reconciling…" : "Run reconciliation"}
            </Button>
          </Box>

          {!adapterReady && <Alert severity="warning">The Lifestyle server credential is not available to this deployment.</Alert>}
          {error && <Alert severity="error">{error}</Alert>}

          {result && (
            <>
              <Divider />
              <Stack direction={{ xs: "column", sm: "row" }} sx={{ justifyContent: "space-between", alignItems: { sm: "center" }, gap: 1 }}>
                <Chip
                  color={result.status === "healthy" ? "success" : "warning"}
                  variant="outlined"
                  label={result.status.toUpperCase()}
                />
                <Typography variant="caption" color="text.secondary">
                  Last reconciled: {new Date(result.checkedAt).toLocaleString("en-IN")}
                </Typography>
              </Stack>
              <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2,minmax(0,1fr))", sm: "repeat(4,minmax(0,1fr))" }, gap: 1 }}>
                {[
                  ["Platform tenants", result.counts.registeredOrganizations],
                  ["Customer workspaces", result.counts.remoteWorkspaces],
                  ["Mapped connections", result.counts.mappedConnections],
                  ["Untracked workspaces", result.counts.untrackedRemoteWorkspaces],
                ].map(([label, value]) => (
                  <Box key={String(label)} sx={{ p: 1.2, border: "1px solid", borderColor: "divider", borderRadius: 1.5 }}>
                    <Typography variant="caption" color="text.secondary">{label}</Typography>
                    <Typography variant="h6" sx={{ fontWeight: 750 }}>{value}</Typography>
                  </Box>
                ))}
              </Box>
              {result.issues.length ? (
                <Stack spacing={1}>
                  <Typography variant="subtitle2">Findings ({result.issues.length})</Typography>
                  {result.issues.map((issue, index) => (
                    <Alert key={issue.key + "-" + issue.organizationName + "-" + index} severity={issue.severity === "error" ? "error" : "warning"}>
                      <strong>{issue.organizationName}:</strong> {issue.detail}
                    </Alert>
                  ))}
                  <Typography variant="caption" color="text.secondary">
                    This is a diagnostic reconciliation. It does not create, merge, repair or delete any organization.
                  </Typography>
                </Stack>
              ) : (
                <Alert severity="success">Every Lifestyle customer workspace has exactly one matching Control Plane connection, with no identity drift detected.</Alert>
              )}
            </>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
