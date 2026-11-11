"use client";

import { useState } from "react";
import { Alert, Box, Button, CircularProgress, Stack, TextField, Typography } from "@mui/material";
import VerifiedUserRoundedIcon from "@mui/icons-material/VerifiedUserRounded";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type Props = {
  mode: "enroll" | "challenge";
  factorId: string | null;
  pendingFactorId: string | null;
};

export function MfaClient({ mode, factorId, pendingFactorId }: Props) {
  const router = useRouter();
  const [client] = useState(() => createSupabaseBrowserClient());
  const [activeFactorId, setActiveFactorId] = useState(factorId);
  const [qrCode, setQrCode] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState(mode === "challenge");
  const [error, setError] = useState<string | null>(null);

  async function beginEnrollment() {
    setBusy(true);
    setError(null);

    try {
      if (pendingFactorId) {
        const { error: removeError } = await client.auth.mfa.unenroll({ factorId: pendingFactorId });
        if (removeError) throw removeError;
      }

      const { data, error: enrollError } = await client.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "Rivalmap Super Admin",
      });
      if (enrollError) throw enrollError;

      setActiveFactorId(data.id);
      setQrCode(data.totp.qr_code);
      setSecret(data.totp.secret);
      setStarted(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Authenticator enrollment could not be started.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeFactorId || !/^\d{6}$/.test(code.trim())) {
      setError("Enter the six-digit code from your authenticator app.");
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const { data: challenge, error: challengeError } = await client.auth.mfa.challenge({
        factorId: activeFactorId,
      });
      if (challengeError) throw challengeError;

      const { error: verifyError } = await client.auth.mfa.verify({
        factorId: activeFactorId,
        challengeId: challenge.id,
        code: code.trim(),
      });
      if (verifyError) throw verifyError;

      router.replace("/dashboard");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The authenticator code could not be verified.");
    } finally {
      setBusy(false);
    }
  }

  const qrSource = qrCode
    ? qrCode.startsWith("data:")
      ? qrCode
      : `data:image/svg+xml;utf8,${encodeURIComponent(qrCode)}`
    : "";

  return (
    <Stack spacing={2.2}>
      {error ? <Alert severity="error">{error}</Alert> : null}

      {mode === "enroll" ? (
        <>
          {!started ? (
            <>
              <Alert severity="info">
                Scan a new QR code with your authenticator app, then verify one code to activate multi-factor protection.
              </Alert>
              <Button variant="contained" onClick={beginEnrollment} disabled={busy}>
                {busy ? <CircularProgress size={20} color="inherit" /> : "Set up authenticator"}
              </Button>
            </>
          ) : (
            <>
              {qrSource ? (
                <Box sx={{ display: "grid", placeItems: "center", p: 2, bgcolor: "#fff", border: "1px solid #e2e8f0", borderRadius: 2 }}>
                  {/* The QR code is returned by Supabase Auth for this authenticated user. */}
                  <Box component="img" src={qrSource} alt="Authenticator setup QR code" sx={{ width: 220, maxWidth: "100%" }} />
                </Box>
              ) : null}
              {secret ? (
                <Box sx={{ p: 1.5, borderRadius: 2, bgcolor: "#f4f7fb" }}>
                  <Typography variant="caption" color="text.secondary">Manual setup key</Typography>
                  <Typography sx={{ mt: 0.5, fontFamily: "monospace", overflowWrap: "anywhere" }}>{secret}</Typography>
                </Box>
              ) : null}
              <Typography variant="body2" color="text.secondary">
                Keep the setup key private. Do not send it to anyone or store it in a shared document.
              </Typography>
            </>
          )}
        </>
      ) : (
        <Alert severity="info">
          Open your registered authenticator app and enter the current six-digit code.
        </Alert>
      )}

      {started ? (
        <Box component="form" onSubmit={verifyCode}>
          <Stack spacing={2}>
            <TextField
              label="Authenticator code"
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
              inputProps={{ inputMode: "numeric", autoComplete: "one-time-code", maxLength: 6 }}
              placeholder="000000"
              fullWidth
              required
            />
            <Button type="submit" variant="contained" size="large" disabled={busy || code.length !== 6} startIcon={<VerifiedUserRoundedIcon />}>
              {busy ? <CircularProgress size={20} color="inherit" /> : mode === "enroll" ? "Verify and enable MFA" : "Verify and continue"}
            </Button>
          </Stack>
        </Box>
      ) : null}
    </Stack>
  );
}
