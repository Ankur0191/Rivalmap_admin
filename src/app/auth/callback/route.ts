import { NextResponse } from "next/server";
import { activatePendingPlatformAdmin } from "@/lib/auth/activate-pending-platform-admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function safeNextPath(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  return value;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const nextPath = safeNextPath(url.searchParams.get("next") || "/setup-account");

  if (!code) {
    return NextResponse.redirect(new URL("/login?error=invite-link-invalid", url.origin));
  }

  const supabase = await createSupabaseServerClient();
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    return NextResponse.redirect(new URL("/login?error=invite-link-invalid", url.origin));
  }

  const { data: userData, error: userError } = await supabase.auth.getUser();
  const user = userData.user;

  if (userError || !user?.id || !user.email || !user.email_confirmed_at) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/login?error=email-not-verified", url.origin));
  }

  try {
    await activatePendingPlatformAdmin(user.id, user.email);
  } catch {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/login?error=invite-activation-failed", url.origin));
  }

  return NextResponse.redirect(new URL(nextPath, url.origin));
}
