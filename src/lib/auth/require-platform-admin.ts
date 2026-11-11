import "server-only";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  createControlPlaneAdminClient,
  hasControlPlaneConfiguration,
} from "@/lib/supabase/admin";

export type PlatformAdminContext = {
  userId: string;
  email: string | null;
  displayName: string | null;
  roles: string[];
};

export async function requirePlatformAdmin(): Promise<PlatformAdminContext> {
  if (!hasControlPlaneConfiguration()) redirect("/setup");

  let authClient;
  try {
    authClient = await createSupabaseServerClient();
  } catch {
    redirect("/setup");
  }

  const { data, error } = await authClient.auth.getClaims();
  const userId = data?.claims?.sub;

  if (error || typeof userId !== "string") redirect("/login");

  const adminClient = createControlPlaneAdminClient();
  const { data: admin, error: adminError } = await adminClient
    .from("platform_admins")
    .select("user_id,email,display_name,status,mfa_required")
    .eq("user_id", userId)
    .maybeSingle();

  if (adminError) redirect("/setup?error=schema");
  if (!admin || admin.status !== "active") redirect("/login?error=not-authorized");

  const { data: assignments, error: rolesError } = await adminClient
    .from("platform_admin_role_assignments")
    .select("role_code")
    .eq("user_id", userId);

  if (rolesError) redirect("/setup?error=schema");

  const roles = (assignments ?? []).map((item) => item.role_code as string);
  if (!roles.includes("super_admin") && !roles.includes("platform_admin")) {
    redirect("/login?error=not-authorized");
  }

  if (admin.mfa_required) {
    const { data: assurance, error: assuranceError } =
      await authClient.auth.mfa.getAuthenticatorAssuranceLevel();

    if (assuranceError || assurance.currentLevel !== "aal2" || assurance.nextLevel !== "aal2") {
      redirect("/mfa");
    }
  }

  return {
    userId,
    email: admin.email ?? null,
    displayName: admin.display_name ?? null,
    roles,
  };
}
