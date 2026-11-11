"use server";

import { redirect } from "next/navigation";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function setInitialPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (password.length < 12 || password.length > 128) {
    redirect("/setup-account?error=password-policy");
  }
  if (password !== confirmPassword) {
    redirect("/setup-account?error=password-mismatch");
  }

  const auth = await createSupabaseServerClient();
  const { data: userData, error: userError } = await auth.auth.getUser();
  const user = userData.user;

  if (userError || !user?.id || !user.email || !user.email_confirmed_at) {
    await auth.auth.signOut();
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
    await auth.auth.signOut();
    redirect("/login?error=not-authorized");
  }

  const { error: passwordError } = await auth.auth.updateUser({ password });
  if (passwordError) redirect("/setup-account?error=password-update-failed");

  redirect("/mfa");
}
