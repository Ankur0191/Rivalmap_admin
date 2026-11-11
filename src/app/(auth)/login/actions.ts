"use server";

import { redirect } from "next/navigation";
import { activatePendingPlatformAdmin } from "@/lib/auth/activate-pending-platform-admin";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) redirect("/login?error=invalid");

  let supabase;
  try {
    supabase = await createSupabaseServerClient();
  } catch {
    redirect("/setup");
  }

  const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
  if (signInError) redirect("/login?error=invalid");

  const { data: userData, error: userError } = await supabase.auth.getUser();
  const user = userData.user;

  if (userError || !user?.id || !user.email) {
    await supabase.auth.signOut();
    redirect("/login?error=invalid");
  }

  const db = createControlPlaneAdminClient();
  let { data: admin, error: adminError } = await db
    .from("platform_admins")
    .select("user_id,email,status,mfa_required")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!adminError && admin?.status === "pending") {
    if (!user.email_confirmed_at || admin.email?.toLowerCase() !== user.email.toLowerCase()) {
      await supabase.auth.signOut();
      redirect("/login?error=not-authorized");
    }

    try {
      await activatePendingPlatformAdmin(user.id, user.email);
    } catch {
      await supabase.auth.signOut();
      redirect("/login?error=invite-activation-failed");
    }

    const refreshed = await db
      .from("platform_admins")
      .select("user_id,email,status,mfa_required")
      .eq("user_id", user.id)
      .maybeSingle();
    admin = refreshed.data;
    adminError = refreshed.error;
  }

  if (adminError || !admin || admin.status !== "active" || admin.email?.toLowerCase() !== user.email.toLowerCase()) {
    await supabase.auth.signOut();
    redirect("/login?error=not-authorized");
  }

  if (admin.mfa_required) {
    const { data: assurance, error: assuranceError } =
      await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

    if (assuranceError || assurance.currentLevel !== "aal2" || assurance.nextLevel !== "aal2") {
      redirect("/mfa");
    }
  }

  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}
