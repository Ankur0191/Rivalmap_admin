import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Box, Card, CardContent, Stack, Typography } from "@mui/material";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MfaClient } from "./mfa-client";

export const metadata: Metadata = { title: "Secure administrator verification" };

export default async function MfaPage() {
  const auth = await createSupabaseServerClient();
  const { data: claims, error: claimsError } = await auth.auth.getClaims();
  const userId = claims?.claims?.sub;

  if (claimsError || typeof userId !== "string") redirect("/login");

  const db = createControlPlaneAdminClient();
  const { data: admin, error } = await db
    .from("platform_admins")
    .select("user_id,email,status,mfa_required")
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !admin || admin.status !== "active") redirect("/login?error=not-authorized");
  if (!admin.mfa_required) redirect("/dashboard");

  const { data: assurance, error: assuranceError } = await auth.auth.mfa.getAuthenticatorAssuranceLevel();
  if (!assuranceError && assurance.currentLevel === "aal2" && assurance.nextLevel === "aal2") redirect("/dashboard");

  const { data: factors, error: factorsError } = await auth.auth.mfa.listFactors();
  if (factorsError) {
    return (
      <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", p: 2, bgcolor: "#f4f7fb" }}>
        <Card sx={{ width: "100%", maxWidth: 520 }}>
          <CardContent sx={{ p: 4 }}>
            <Typography variant="h5">Multi-factor verification unavailable</Typography>
            <Typography color="text.secondary" sx={{ mt: 1 }}>
              Your authenticator status could not be checked. Sign out and sign in again, or contact another Super Admin.
            </Typography>
          </CardContent>
        </Card>
      </Box>
    );
  }

  const verifiedFactor = factors.totp.find((factor) => factor.status === "verified");
  const pendingFactor = factors.totp.find((factor) => factor.status === "unverified");

  return (
    <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", p: 2, bgcolor: "#f4f7fb" }}>
      <Card sx={{ width: "100%", maxWidth: 560 }}>
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Stack spacing={1.2} sx={{ mb: 3 }}>
            <Typography variant="overline" color="primary.main" sx={{ fontWeight: 800, letterSpacing: 1 }}>
              RIVALMAP · SUPER ADMIN
            </Typography>
            <Typography variant="h5">Secure your administrator account</Typography>
            <Typography color="text.secondary" variant="body2">
              Multi-factor authentication is required for platform access. Use an authenticator app such as 1Password, Authy, Google Authenticator or Apple Passwords.
            </Typography>
          </Stack>
          <MfaClient
            mode={verifiedFactor ? "challenge" : "enroll"}
            factorId={verifiedFactor?.id ?? null}
            pendingFactorId={pendingFactor?.id ?? null}
          />
        </CardContent>
      </Card>
    </Box>
  );
}
