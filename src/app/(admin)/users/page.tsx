import type { Metadata } from "next";
import { requirePlatformAdmin } from "@/lib/auth/require-platform-admin";
import { getUsersConsoleData } from "@/lib/data/users";
import { UsersConsole } from "./users-console";

export const metadata: Metadata = { title: "Users & Executives" };

export default async function UsersPage() {
  const [actor, data] = await Promise.all([
    requirePlatformAdmin(),
    getUsersConsoleData(),
  ]);

  return <UsersConsole data={data} isSuperAdmin={actor.roles.includes("super_admin")} currentUserId={actor.userId} />;
}
