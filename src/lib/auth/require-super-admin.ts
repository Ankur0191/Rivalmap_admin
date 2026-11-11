import "server-only";

import { redirect } from "next/navigation";
import { requirePlatformAdmin, type PlatformAdminContext } from "@/lib/auth/require-platform-admin";

export async function requireSuperAdmin(): Promise<PlatformAdminContext> {
  const actor = await requirePlatformAdmin();
  if (!actor.roles.includes("super_admin")) {
    redirect("/users?error=super-admin-required");
  }
  return actor;
}
