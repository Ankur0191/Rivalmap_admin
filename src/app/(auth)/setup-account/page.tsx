import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Alert, Box, Button, Card, CardContent, Stack, TextField, Typography } from "@mui/material";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { setInitialPassword } from "./actions";

export const metadata: Metadata = { title: "Set administrator password" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ error?: string }> };

export default async function SetupAccountPage({ searchParams }: Props) {
  const auth = await createSupabaseServerClient();
  const { data: userData, error: userError } = await auth.auth.getUser();
  const user = userData.user;

  if (userError || !user?.id || !user.email || !user.email_confirmed_at) {
    redirect("/login?error=not-authorized");
  }

  const db = createControlPlaneAdminClient();
  const { data: admin, error: adminError } = await db
    .from("platform_admins")
    .select("user_id,email,status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (
    adminError ||
    !admin ||
    admin.status !== "active" ||
    admin.email?.toLowerCase() !== user.email.toLowerCase()
  ) {
    redirect("/login?error=not-authorized");
  }

  const { error } = await searchParams;
  const errorMessage =
    error === "password-policy"
      ? "Choose a password with at least 12 characters."
      : error === "password-mismatch"
        ? "The password and confirmation do not match."
        : error === "password-update-failed"
          ? "The password could not be saved. Try again."
          : null;

  return (
    <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", p: 2, bgcolor: "#f4f7fb" }}>
      <Card sx={{ width: "100%", maxWidth: 520 }}>
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Stack spacing={1} sx={{ mb: 3 }}>
            <Typography variant="overline" color="primary.main" sx={{ fontWeight: 800, letterSpacing: 1 }}>
              RIVALMAP · ADMINISTRATOR SETUP
            </Typography>
            <Typography variant="h5">Create your administrator password</Typography>
            <Typography variant="body2" color="text.secondary">
              Your invitation email has been verified. Set a private password before registering your authenticator.
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 650 }}>{user.email}</Typography>
          </Stack>
          {errorMessage ? <Alert severity="error" sx={{ mb: 2 }}>{errorMessage}</Alert> : null}
          <Box component="form" action={setInitialPassword}>
            <Stack spacing={2}>
              <TextField
                name="password"
                label="New password"
                type="password"
                required
                fullWidth
                autoComplete="new-password"
                slotProps={{ htmlInput: { minLength: 12, maxLength: 128 } }}
                helperText="Use at least 12 characters."
              />
              <TextField
                name="confirmPassword"
                label="Confirm password"
                type="password"
                required
                fullWidth
                autoComplete="new-password"
                slotProps={{ htmlInput: { minLength: 12, maxLength: 128 } }}
              />
              <Button type="submit" size="large" variant="contained">Save password and continue</Button>
            </Stack>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}
