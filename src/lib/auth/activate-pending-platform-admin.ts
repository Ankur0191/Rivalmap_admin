import "server-only";

import { createControlPlaneAdminClient } from "@/lib/supabase/admin";

export async function activatePendingPlatformAdmin(
  userId: string,
  email: string | null,
): Promise<void> {
  if (!email) return;

  const db = createControlPlaneAdminClient();
  const { data: admin, error: readError } = await db
    .from("platform_admins")
    .select("user_id,email,status")
    .eq("user_id", userId)
    .maybeSingle();

  if (readError || !admin || admin.status !== "pending") return;

  const normalizedEmail = email.trim().toLowerCase();
  if (admin.email?.toLowerCase() !== normalizedEmail) return;

  const { error: updateError } = await db
    .from("platform_admins")
    .update({ status: "active", updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .eq("status", "pending");

  if (updateError) {
    throw new Error("The platform administrator invitation could not be activated.");
  }

  const { error: auditError } = await db.from("admin_audit_events").insert({
    actor_user_id: userId,
    actor_email: normalizedEmail,
    action: "platform.admin.invitation_accepted",
    target_type: "platform_admin",
    target_id: userId,
    summary: "The invited platform administrator completed email verification and activated their account.",
    metadata: { activation_source: "verified_auth_session" },
  });

  if (auditError) {
    throw new Error("The invitation was activated, but its audit event could not be recorded.");
  }
}
