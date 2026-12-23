import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { requirePlatformAdmin } from "@/lib/auth/require-platform-admin";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  const admin = await requirePlatformAdmin();

  return <AdminShell admin={{email:admin.email, displayName:admin.displayName, roles:admin.roles}}>{children}</AdminShell>;
}
