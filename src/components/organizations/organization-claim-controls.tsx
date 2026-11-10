"use client";

import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  CircularProgress,
  Divider,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import AutorenewRounded from "@mui/icons-material/AutorenewRounded";
import ContentCopyRounded from "@mui/icons-material/ContentCopyRounded";
import BlockRounded from "@mui/icons-material/BlockRounded";
import { issuePlatformCeoClaim, revokePlatformCeoClaim } from "@/app/(admin)/organizations/actions";

type Props = {
  organizationId: string;
  remoteOrganizationId: string;
  claimEmail: string;
  claimStatus: string;
  claimExpiry: string | null;
  adapterReady: boolean;
};

export function OrganizationClaimControls({
  organizationId,
  remoteOrganizationId,
  claimEmail: initialEmail,
  claimStatus: initialStatus,
  claimExpiry,
  adapterReady,
}: Props) {
  const [email, setEmail] = useState(initialEmail);
  const [claimStatus, setClaimStatus] = useState(initialStatus);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [claimCode, setClaimCode] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(claimExpiry);
  const [copied, setCopied] = useState(false);

  const claimLink = "https://lifestylerivalmap.vercel.app/onboarding/claim?organizationId=" +
    encodeURIComponent(remoteOrganizationId);

  async function issue() {
    setBusy(true);
    setError(null);
    setClaimCode(null);
    const result = await issuePlatformCeoClaim(organizationId, email);
    setBusy(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    setClaimStatus("pending");
    setClaimCode(result.claimCode ?? null);
    setExpiresAt(result.expiresAt ?? null);
  }

  async function revoke() {
    const confirmed = window.confirm("Revoke the outstanding CEO claim for this workspace?");
    if (!confirmed) return;
    setBusy(true);
    setError(null);
    setClaimCode(null);
    const result = await revokePlatformCeoClaim(organizationId);
    setBusy(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    setClaimStatus("revoked");
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setError("Clipboard access failed. Select and copy the value manually.");
    }
  }

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack spacing={2}>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 750 }}>CEO claim administration</Typography>
            <Typography variant="body2" color="text.secondary">
              Issue, rotate or revoke the one-time claim for the authorized company CEO. This never makes the CEO a platform administrator.
            </Typography>
          </Box>
          {!adapterReady && (
            <Alert severity="warning">
              Add the sensitive server-side <code>LIFESTYLE_SUPABASE_SECRET_KEY</code> environment variable in Vercel and redeploy to enable customer-project actions.
            </Alert>
          )}
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: { sm: "flex-start" } }}>
            <Box sx={{ flex: 1 }}>
              <Typography variant="caption" color="text.secondary">Current claim email</Typography>
              <Typography sx={{ fontWeight: 650 }}>{email || "Not assigned yet"}</Typography>
            </Box>
            <Typography variant="caption" color="text.secondary">Claim status: {claimStatus.replaceAll("_", " ")}</Typography>
          </Stack>
          {expiresAt && (
            <Typography variant="caption" color="text.secondary">
              Expires: {new Date(expiresAt).toLocaleString("en-IN")}
            </Typography>
          )}
          <Divider />
          <TextField
            label="Authorized CEO work email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            fullWidth
            required
            helperText="Rotating the code invalidates the previous code and binds the new one to this verified email."
          />
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
            <Button
              variant="contained"
              startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <AutorenewRounded />}
              disabled={!adapterReady || busy || !email.trim()}
              onClick={() => void issue()}
            >
              {claimStatus === "pending" ? "Issue / rotate CEO code" : "Issue CEO claim code"}
            </Button>
            {claimStatus === "pending" && (
              <Button
                color="error"
                variant="outlined"
                startIcon={<BlockRounded />}
                disabled={!adapterReady || busy}
                onClick={() => void revoke()}
              >
                Revoke pending code
              </Button>
            )}
          </Stack>

          {error && <Alert severity="error">{error}</Alert>}

          {claimCode && (
            <Stack spacing={1.5}>
              <Alert severity="success">
                New email-bound CEO claim issued. The previous code is invalidated. This plaintext code is shown only once.
              </Alert>
              <TextField
                value={claimCode}
                fullWidth
                multiline
                minRows={2}
                slotProps={{ htmlInput: { readOnly: true } }}
                sx={{ "& textarea": { fontFamily: "monospace", fontSize: 13, overflowWrap: "anywhere" } }}
              />
              <Button
                variant="outlined"
                startIcon={<ContentCopyRounded />}
                onClick={() => void copy(claimCode)}
                sx={{ alignSelf: "flex-start" }}
              >
                {copied ? "Copied" : "Copy one-time code"}
              </Button>
              <Box>
                <Typography variant="subtitle2">CEO claim link</Typography>
                <TextField value={claimLink} fullWidth size="small" slotProps={{ htmlInput: { readOnly: true } }} />
                <Button size="small" startIcon={<ContentCopyRounded />} onClick={() => void copy(claimLink)}>
                  Copy claim link
                </Button>
              </Box>
              <Typography variant="caption" color="text.secondary">
                Send the link and code separately through an approved secure channel. The code is not embedded in the URL or retained in the Control Plane.
              </Typography>
            </Stack>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
