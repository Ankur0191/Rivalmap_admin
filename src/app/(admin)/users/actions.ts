"use server";

import { revalidatePath } from "next/cache";
import { requirePlatformAdmin } from "@/lib/auth/require-platform-admin";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";

type MutationResult = { success: true; message: string } | { success: false; error: string };

async function requireSuperAdminActor() {
  const actor = await requirePlatformAdmin();
  if (!actor.roles.includes("super_admin")) {
    throw new Error("Only a Super Admin can manage platform administrator accounts.");
  }
  return actor;
}

function cleanEmail(value: string) {
  return value.trim().toLowerCase();
}

async function validateRoles(
  db: ReturnType<typeof createControlPlaneAdminClient>,
  requested: string[],
): Promise<string[]> {
  const unique = [...new Set(requested.map((role) => role.trim()).filter(Boolean))];
  const assignableRoles = new Set(["platform_admin", "super_admin"]);
  if (unique.length === 0 || unique.length > assignableRoles.size) {
    throw new Error("Select at least one supported platform role.");
  }
  if (unique.some((role) => !assignableRoles.has(role))) {
    throw new Error("This role is reserved for a later module and does not have an active protected-route policy yet.");
  }

  const { data, error } = await db.from("platform_admin_roles").select("code").in("code", unique);
  if (error || (data ?? []).length !== unique.length) throw new Error("One or more selected platform roles are invalid.");
  return unique;
}

async function listControlPlaneAuthUsers(db: ReturnType<typeof createControlPlaneAdminClient>) {
  const users: { id: string; email?: string }[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error("The platform Auth directory could not be checked.");
    users.push(...data.users.map((user) => ({ id: user.id, email: user.email })));
    if (data.users.length < 1000) break;
  }
  return users;
}

async function audit(
  db: ReturnType<typeof createControlPlaneAdminClient>,
  actor: { userId: string; email: string | null },
  targetUserId: string,
  action: string,
  summary: string,
  beforeState: Record<string, unknown> | null,
  afterState: Record<string, unknown>,
) {
  const { error } = await db.from("admin_audit_events").insert({
    actor_user_id: actor.userId,
    actor_email: actor.email,
    action,
    target_type: "platform_admin",
    target_id: targetUserId,
    summary,
    before_state: beforeState,
    after_state: afterState,
    metadata: { phase: 3 },
  });
  if (error) throw new Error("The administrator change could not be audited.");
}

export async function invitePlatformAdministrator(input: {
  email: string;
  displayName: string;
  roleCodes: string[];
}): Promise<MutationResult> {
  let actor;
  try {
    actor = await requireSuperAdminActor();
  } catch (cause) {
    return { success: false, error: cause instanceof Error ? cause.message : "You are not authorized to invite administrators." };
  }

  const email = cleanEmail(input.email);
  const displayName = input.displayName.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { success: false, error: "Enter a valid administrator email address." };
  }
  if (displayName.length < 2 || displayName.length > 100) {
    return { success: false, error: "Display name must be between 2 and 100 characters." };
  }

  const db = createControlPlaneAdminClient();
  let roleCodes: string[];
  try {
    roleCodes = await validateRoles(db, input.roleCodes);
  } catch (cause) {
    return { success: false, error: cause instanceof Error ? cause.message : "Invalid role selection." };
  }

  try {
    const existingUsers = await listControlPlaneAuthUsers(db);
    if (existingUsers.some((user) => user.email?.toLowerCase() === email)) {
      return { success: false, error: "This email already has an account in the Control Plane Auth project. Use the existing account rather than creating a duplicate." };
    }

    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://adminrivalmap.vercel.app";
    const redirectTo = new URL("/auth/callback?next=%2Fsetup-account", baseUrl).toString();
    const { data: invite, error: inviteError } = await db.auth.admin.inviteUserByEmail(email, {
      redirectTo,
      data: { full_name: displayName, platform_admin_invitation: true },
    });

    if (inviteError || !invite.user) {
      return { success: false, error: "Supabase Auth could not send the administrator invitation. Check the Control Plane email provider and redirect URL configuration." };
    }

    const userId = invite.user.id;
    const { error: adminError } = await db.from("platform_admins").insert({
      user_id: userId,
      email,
      display_name: displayName,
      status: "pending",
      mfa_required: true,
    });

    if (adminError) {
      await db.auth.admin.deleteUser(userId);
      return { success: false, error: "The invitation was cancelled because the administrator record could not be created." };
    }

    const { error: roleError } = await db.from("platform_admin_role_assignments").insert(
      roleCodes.map((roleCode) => ({ user_id: userId, role_code: roleCode, granted_by: actor.userId })),
    );

    if (roleError) {
      await db.from("platform_admin_role_assignments").delete().eq("user_id", userId);
      await db.from("platform_admins").delete().eq("user_id", userId);
      await db.auth.admin.deleteUser(userId);
      return { success: false, error: "The invitation was cancelled because the platform role assignment could not be created." };
    }

    try {
      await audit(
        db,
        actor,
        userId,
        "platform.admin.invited",
        `Invited ${email} to the Rivalmap platform.`,
        null,
        { email, display_name: displayName, status: "pending", role_codes: roleCodes, mfa_required: true },
      );
    } catch {
      await db.from("platform_admin_role_assignments").delete().eq("user_id", userId);
      await db.from("platform_admins").delete().eq("user_id", userId);
      await db.auth.admin.deleteUser(userId);
      return { success: false, error: "The invitation was cancelled because the audit record could not be written." };
    }

    revalidatePath("/users");
    revalidatePath("/audit");
    return { success: true, message: `Invitation sent to ${email}. Access remains pending until the recipient verifies their email and completes setup.` };
  } catch (cause) {
    return { success: false, error: cause instanceof Error ? cause.message : "The administrator invitation could not be completed." };
  }
}

export async function updatePlatformAdministrator(input: {
  userId: string;
  status: "active" | "suspended";
  roleCodes: string[];
}): Promise<MutationResult> {
  let actor;
  try {
    actor = await requireSuperAdminActor();
  } catch (cause) {
    return { success: false, error: cause instanceof Error ? cause.message : "You are not authorized to manage administrators." };
  }

  if (!input.userId || input.userId === actor.userId) {
    return { success: false, error: "For safety, you cannot change your own administrator status or roles." };
  }

  const db = createControlPlaneAdminClient();
  try {
    const roles = await validateRoles(db, input.roleCodes);
    const { data: target, error: targetError } = await db
      .from("platform_admins")
      .select("user_id,email,display_name,status,mfa_required")
      .eq("user_id", input.userId)
      .maybeSingle();

    if (targetError || !target) return { success: false, error: "The target administrator could not be found." };
    if (target.status === "pending") return { success: false, error: "Pending invitations become active only after email verification. Do not manually activate an unaccepted invitation." };

    const { data: previousAssignments, error: assignmentsError } = await db
      .from("platform_admin_role_assignments")
      .select("role_code")
      .eq("user_id", input.userId);
    if (assignmentsError) return { success: false, error: "The current administrator roles could not be read." };

    const previousRoles = (previousAssignments ?? []).map((row) => row.role_code as string);
    const removingSuperAdmin = previousRoles.includes("super_admin") && !roles.includes("super_admin");
    const suspendingSuperAdmin = target.status === "active" && input.status === "suspended" && previousRoles.includes("super_admin");

    if ((removingSuperAdmin || suspendingSuperAdmin)) {
      const { data: activeAdmins, error: activeError } = await db
        .from("platform_admins")
        .select("user_id")
        .eq("status", "active");
      if (activeError) return { success: false, error: "The active Super Admin count could not be verified." };

      const activeIds = (activeAdmins ?? []).map((row) => row.user_id);
      const { data: superAssignments, error: superError } = await db
        .from("platform_admin_role_assignments")
        .select("user_id")
        .eq("role_code", "super_admin")
        .in("user_id", activeIds.length ? activeIds : [input.userId]);

      if (superError) return { success: false, error: "The active Super Admin assignments could not be verified." };
      if ((superAssignments ?? []).length <= 1) {
        return { success: false, error: "The last active Super Admin cannot be suspended or stripped of the Super Admin role." };
      }
    }

    if (target.status !== input.status) {
      const { error: authError } = await db.auth.admin.updateUserById(input.userId, {
        ban_duration: input.status === "suspended" ? "876000h" : "none",
      });
      if (authError) return { success: false, error: "Supabase Auth could not update the administrator's sign-in access." };

      const { error: statusError } = await db
        .from("platform_admins")
        .update({ status: input.status, updated_at: new Date().toISOString() })
        .eq("user_id", input.userId);

      if (statusError) {
        await db.auth.admin.updateUserById(input.userId, {
          ban_duration: target.status === "suspended" ? "876000h" : "none",
        });
        return { success: false, error: "The account status could not be saved. The Auth ban state was rolled back." };
      }
    }

    const oldSet = new Set(previousRoles);
    const newSet = new Set(roles);
    const toRemove = previousRoles.filter((role) => !newSet.has(role));
    const toAdd = roles.filter((role) => !oldSet.has(role));

    if (toRemove.length) {
      const { error } = await db
        .from("platform_admin_role_assignments")
        .delete()
        .eq("user_id", input.userId)
        .in("role_code", toRemove);
      if (error) return { success: false, error: "The administrator's role removals could not be saved. Check the audit log and retry." };
    }

    if (toAdd.length) {
      const { error } = await db.from("platform_admin_role_assignments").insert(
        toAdd.map((roleCode) => ({ user_id: input.userId, role_code: roleCode, granted_by: actor.userId })),
      );
      if (error) {
        if (toRemove.length) {
          await db.from("platform_admin_role_assignments").insert(
            toRemove.map((roleCode) => ({ user_id: input.userId, role_code: roleCode, granted_by: actor.userId })),
          );
        }
        return { success: false, error: "The role update failed. Previously removed role assignments were restored." };
      }
    }

    await audit(
      db,
      actor,
      input.userId,
      "platform.admin.updated",
      `Updated administrator access for ${target.email ?? input.userId}.`,
      { status: target.status, role_codes: previousRoles },
      { status: input.status, role_codes: roles },
    );

    revalidatePath("/users");
    revalidatePath("/audit");
    return { success: true, message: "Administrator access updated." };
  } catch (cause) {
    return { success: false, error: cause instanceof Error ? cause.message : "Administrator access could not be updated." };
  }
}
