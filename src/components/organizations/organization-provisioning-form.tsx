"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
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
import ContentCopyRounded from "@mui/icons-material/ContentCopyRounded";
import CheckCircleRounded from "@mui/icons-material/CheckCircleRounded";
import OpenInNewRounded from "@mui/icons-material/OpenInNewRounded";
import { createPlatformOrganization } from "@/app/(admin)/organizations/actions";

type Props = { adapterReady: boolean };

export function OrganizationProvisioningForm({ adapterReady }: Props) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [claimEmail, setClaimEmail] = useState("");
  const [region, setRegion] = useState("Global");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [claimCode, setClaimCode] = useState<string | null>(null);
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [claimLink, setClaimLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  function updateName(value: string) {
    setName(value);
    setSlug(value.trim().toLowerCase().normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!adapterReady) return;
    setBusy(true);
    setError(null);
    setClaimCode(null);
    const result = await createPlatformOrganization({ name, slug, claimEmail, region, timezone });
    setBusy(false);

    if (!result.success) {
      setError(result.error);
      return;
    }

    setOrganizationId(result.organizationId);
    setClaimCode(result.claimCode ?? null);
    setClaimLink(result.remoteOrganizationId ? "https://lifestylerivalmap.vercel.app/onboarding/claim?organizationId=" + encodeURIComponent(result.remoteOrganizationId) : null);
    router.refresh();
  }

  async function copyCode() {
    if (!claimCode) return;
    try {
      await navigator.clipboard.writeText(claimCode);
      setCopied(true);
    } catch {
      setError("Clipboard access failed. Select and copy the one-time code manually.");
    }
  }

  return (
    <Stack spacing={3}>
      {!adapterReady && (
        <Alert severity="warning">
          <strong>Customer project connection required.</strong> The Control Plane is connected, but the separate Lifestyle Supabase server key is not configured in Vercel. Add <code>LIFESTYLE_SUPABASE_SECRET_KEY</code> as a sensitive server-only variable for Production, Preview and Development, then redeploy. Provisioning stays disabled until it is available.
        </Alert>
      )}

      {organizationId ? (
        <Card variant="outlined">
          <CardContent>
            <Stack spacing={2}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                <CheckCircleRounded color="success" />
                <Typography variant="h6" sx={{ fontWeight: 750 }}>Workspace pre-provisioned</Typography>
              </Stack>
              {claimCode ? (
                <Alert severity="success">
                  The customer workspace was created and an email-bound CEO claim was issued. No Auth user, CEO membership or CEO role assignment was created yet.
                </Alert>
              ) : (
                <Alert severity="info">
                  The customer workspace was created without issuing a CEO claim. You can add the authorized CEO work email and issue a code later from this organization&apos;s Manage page.
                </Alert>
              )}
              {claimCode && (
                <>
                  <Box>
                    <Typography variant="subtitle2">One-time CEO claim code</Typography>
                    <Typography variant="caption" color="text.secondary">
                      This is the only time the plaintext code is displayed. Copy it and hand it only to the authorized CEO at the email address supplied.
                    </Typography>
                  </Box>
                  <TextField
                    value={claimCode}
                    fullWidth
                    multiline
                    minRows={2}
                    slotProps={{ htmlInput: { readOnly: true, "aria-label": "One-time CEO claim code" } }}
                    sx={{ "& textarea": { fontFamily: "monospace", fontSize: 13, overflowWrap: "anywhere" } }}
                  />
                  <Button variant="contained" startIcon={<ContentCopyRounded />} onClick={() => void copyCode()}>
                    {copied ? "Copied" : "Copy one-time code"}
                  </Button>
                  {claimLink && (
                    <Box>
                      <Typography variant="subtitle2">CEO claim link</Typography>
                      <TextField value={claimLink} fullWidth slotProps={{ htmlInput: { readOnly: true } }} size="small" />
                      <Typography variant="caption" color="text.secondary">The claim code is not embedded in this link. Share the link and code separately through an approved channel.</Typography>
                    </Box>
                  )}
                  <Alert severity="info">
                    The code is email-bound, expires after 30 days and can be used once. It is not saved in the Control Plane or included in audit logs.
                  </Alert>
                </>
              )}
              <Button
                variant="outlined"
                endIcon={<OpenInNewRounded />}
                onClick={() => router.push("/organizations/" + organizationId)}
              >
                Open organization
              </Button>
            </Stack>
          </CardContent>
        </Card>
      ) : (
        <Card variant="outlined">
          <CardContent>
            <Stack component="form" spacing={2.2} onSubmit={(event) => void submit(event)}>
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 750 }}>Provision a customer workspace</Typography>
                <Typography variant="body2" color="text.secondary">
                  Create an isolated organization record inside the shared Lifestyle Rivalmap project. The CEO claims it later using a verified, email-bound code.
                </Typography>
              </Box>
              <Divider />
              <TextField
                label="Company / organization name"
                value={name}
                onChange={(event) => updateName(event.target.value)}
                required
                fullWidth
                slotProps={{ htmlInput: { maxLength: 120 } }}
              />
              <TextField
                label="Workspace slug"
                value={slug}
                onChange={(event) => setSlug(event.target.value.toLowerCase())}
                required
                fullWidth
                helperText="Lowercase letters, numbers and single hyphens."
                slotProps={{ htmlInput: { maxLength: 80, pattern: "[a-z0-9]+(-[a-z0-9]+)*" } }}
              />
              <TextField
                label="Authorized CEO work email (optional)"
                type="email"
                value={claimEmail}
                onChange={(event) => setClaimEmail(event.target.value)}
                fullWidth
                helperText="Leave blank to create the workspace now and issue an email-bound CEO claim later from the organization&apos;s Manage page."
              />
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField label="Region" value={region} onChange={(event) => setRegion(event.target.value)} required fullWidth />
                <TextField label="Timezone" value={timezone} onChange={(event) => setTimezone(event.target.value)} required fullWidth />
              </Stack>
              {error && <Alert severity="error">{error}</Alert>}
              <Alert severity="info">
                Shared workspace provisioning creates the company&apos;s own workspace ID, default roles, permission rules, pillar configuration and role preferences. It does not create an Auth account or assign a CEO.
              </Alert>
              <Button type="submit" variant="contained" disabled={!adapterReady || busy || name.trim().length < 2 || !slug}>
                {busy ? <><CircularProgress size={17} sx={{ mr: 1, color: "inherit" }} /> Provisioning…</> : "Create pre-provisioned workspace"}
              </Button>
            </Stack>
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}
