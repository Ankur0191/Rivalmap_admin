import type { Metadata } from "next";
import { Box, Card, CardContent, Chip, Stack, Typography } from "@mui/material";
import ShieldRoundedIcon from "@mui/icons-material/ShieldRounded";
import LockRoundedIcon from "@mui/icons-material/LockRounded";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Administrator sign in" };

type Props = { searchParams: Promise<{ error?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const { error } = await searchParams;
  const messages: Record<string, string> = {
    "not-authorized": "This account is not registered as an active platform administrator.",
    invalid: "Unable to sign in. Check your credentials and try again.",
    "invite-link-invalid": "This invitation link is invalid, expired or has already been used. Ask a Super Admin to send a new invitation.",
    "email-not-verified": "Verify your email address using the invitation email before continuing.",
    "invite-activation-failed": "Your invitation could not be activated. Contact a Super Admin for assistance.",
  };
  const message = error ? messages[error] ?? null : null;

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        px: 2,
        py: 5,
        background:
          "radial-gradient(circle at 15% 10%,rgba(36,117,174,.13),transparent 30%),linear-gradient(135deg,#f5f8fc 0%,#edf2f8 100%)",
      }}
    >
      <Box sx={{ width: "100%", maxWidth: 440 }}>
        <Stack spacing={1.5} sx={{ alignItems: "center", mb: 3 }}>
          <Box
            sx={{
              width: 58,
              height: 58,
              borderRadius: 3,
              display: "grid",
              placeItems: "center",
              color: "#fff",
              bgcolor: "#142b46",
              boxShadow: "0 12px 28px rgba(20,43,70,.2)",
            }}
          >
            <ShieldRoundedIcon fontSize="large" />
          </Box>
          <Typography variant="h5">Rivalmap</Typography>
          <Chip label="SUPER ADMIN" size="small" color="primary" variant="outlined" />
        </Stack>

        <Card>
          <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
            <Stack spacing={1} sx={{ mb: 3 }}>
              <Typography variant="h5">Administrator sign in</Typography>
              <Typography color="text.secondary" variant="body2">
                Access is restricted to authorized Rivalmap platform administrators.
              </Typography>
            </Stack>
            <LoginForm errorMessage={message} />
            <Stack
              direction="row"
              spacing={1}
              sx={{ alignItems: "center", justifyContent: "center", mt: 3 }}
            >
              <LockRoundedIcon sx={{ color: "text.secondary", fontSize: 15 }} />
              <Typography color="text.secondary" variant="caption">
                Protected platform access · Customer accounts are separate
              </Typography>
            </Stack>
          </CardContent>
        </Card>

        <Typography
          color="text.secondary"
          variant="caption"
          sx={{ display: "block", textAlign: "center", mt: 3 }}
        >
          Rivalmap platform operations
        </Typography>
      </Box>
    </Box>
  );
}
