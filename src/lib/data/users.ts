import "server-only";

import type { User } from "@supabase/supabase-js";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";
import {
  createLifestyleAdminClient,
  hasLifestyleAdminConfiguration,
} from "@/lib/supabase/lifestyle-admin";

export type RoleOption = { code: string; name: string; description: string };
type PlatformAdminRow = {
  user_id: string;
  email: string | null;
  display_name: string | null;
  status: "pending" | "active" | "suspended";
  mfa_required: boolean;
  updated_at: string;
};
type MembershipRow = {
  id: string;
  organization_id: string;
  user_id: string;
  status: string;
  title: string | null;
  reports_to_member_id: string | null;
  joined_at: string | null;
  created_at: string;
};
type RoleAssignmentRow = {
  organization_id: string;
  member_id: string;
  role_id: string;
  is_primary: boolean;
};
type WorkspaceRoleRow = {
  id: string;
  organization_id: string;
  code: string;
  name: string;
  hierarchy_level: number;
  is_executive: boolean;
};

export type PlatformAdminView = {
  userId: string;
  email: string;
  displayName: string;
  status: "pending" | "active" | "suspended";
  mfaRequired: boolean;
  roles: string[];
  lastSignInAt: string | null;
  emailConfirmedAt: string | null;
  invitedAt: string | null;
};

export type CustomerDirectoryUser = {
  memberId: string;
  userId: string;
  organizationId: string;
  organization: string;
  email: string;
  displayName: string;
  membershipStatus: string;
  title: string;
  roles: string[];
  isExecutive: boolean;
  reportsTo: string;
  joinedAt: string | null;
  emailConfirmedAt: string | null;
  lastSignInAt: string | null;
  authStatus: "active" | "unverified" | "banned" | "identity_missing";
};

export type ExecutivePositionView = {
  organizationId: string;
  organization: string;
  roleCode: string;
  roleName: string;
  hierarchyLevel: number;
  status: "filled" | "pending" | "vacant" | "awaiting_claim";
  assignedName: string | null;
  assignedEmail: string | null;
  membershipId: string | null;
};

export type UsersConsoleData = {
  admins: PlatformAdminView[];
  platformRoles: RoleOption[];
  customerUsers: CustomerDirectoryUser[];
  executivePositions: ExecutivePositionView[];
  customerDirectoryConfigured: boolean;
  customerDirectoryError: string | null;
};

async function listAllAuthUsers(client: ReturnType<typeof createControlPlaneAdminClient>): Promise<User[]> {
  const collected: User[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error("Auth user directory could not be loaded.");
    collected.push(...data.users);
    if (data.users.length < 1000) break;
  }
  return collected;
}

async function getPlatformAdministrators(): Promise<{ admins: PlatformAdminView[]; roles: RoleOption[] }> {
  const db = createControlPlaneAdminClient();
  const [adminResult, roleResult, assignmentResult, authUsers] = await Promise.all([
    db.from("platform_admins").select("user_id,email,display_name,status,mfa_required,updated_at").order("created_at", { ascending: true }),
    db.from("platform_admin_roles").select("code,name,description").order("name"),
    db.from("platform_admin_role_assignments").select("user_id,role_code"),
    listAllAuthUsers(db),
  ]);

  if (adminResult.error || roleResult.error || assignmentResult.error) {
    throw new Error("Platform administrator data could not be loaded.");
  }

  const authById = new Map(authUsers.map((user) => [user.id, user]));
  const rolesByUser = new Map<string, string[]>();
  for (const assignment of assignmentResult.data ?? []) {
    const current = rolesByUser.get(assignment.user_id) ?? [];
    current.push(assignment.role_code);
    rolesByUser.set(assignment.user_id, current);
  }

  const admins = ((adminResult.data ?? []) as PlatformAdminRow[]).map((admin) => {
    const authUser = authById.get(admin.user_id);
    return {
      userId: admin.user_id,
      email: admin.email ?? authUser?.email ?? "",
      displayName:
        admin.display_name ??
        (typeof authUser?.user_metadata?.full_name === "string" ? authUser.user_metadata.full_name : null) ??
        (typeof authUser?.user_metadata?.name === "string" ? authUser.user_metadata.name : null) ??
        admin.email ??
        "Platform administrator",
      status: admin.status,
      mfaRequired: admin.mfa_required,
      roles: rolesByUser.get(admin.user_id) ?? [],
      lastSignInAt: authUser?.last_sign_in_at ?? null,
      emailConfirmedAt: authUser?.email_confirmed_at ?? null,
      invitedAt: authUser?.invited_at ?? null,
    };
  });

  return { admins, roles: (roleResult.data ?? []) as RoleOption[] };
}

function metadataName(user: User | null | undefined, email: string): string {
  const metadata = user?.user_metadata ?? {};
  const value = [metadata.full_name, metadata.name, metadata.display_name]
    .find((candidate) => typeof candidate === "string" && candidate.trim());
  if (typeof value === "string") return value.trim();

  const first = typeof metadata.first_name === "string" ? metadata.first_name.trim() : "";
  const last = typeof metadata.last_name === "string" ? metadata.last_name.trim() : "";
  return [first, last].filter(Boolean).join(" ") || email.split("@")[0] || "Customer user";
}

async function getLifestyleCustomerDirectory(): Promise<{ users: CustomerDirectoryUser[]; executivePositions: ExecutivePositionView[] }> {
  const client = createLifestyleAdminClient();

  const [orgResult, roleResult] = await Promise.all([
    client.from("organizations").select("id,name,slug,ceo_user_id,onboarding_status"),
    client.from("workspace_roles").select("id,organization_id,code,name,hierarchy_level,is_executive"),
  ]);

  if (orgResult.error || roleResult.error) {
    throw new Error("Lifestyle organization or role directory could not be read.");
  }

  const organizations = orgResult.data ?? [];
  const organizationById = new Map(organizations.map((org) => [org.id, org]));
  const roles = (roleResult.data ?? []) as WorkspaceRoleRow[];
  const roleById = new Map(roles.map((role) => [role.id, role]));

  const members: MembershipRow[] = [];
  for (let offset = 0; offset < 10000; offset += 500) {
    const { data, error } = await client
      .from("organization_members")
      .select("id,organization_id,user_id,status,title,reports_to_member_id,joined_at,created_at")
      .order("created_at", { ascending: false })
      .range(offset, offset + 499);

    if (error) throw new Error("Customer membership directory could not be read.");
    members.push(...((data ?? []) as MembershipRow[]));
    if (!data || data.length < 500) break;
  }

  const assignments: RoleAssignmentRow[] = [];
  for (let offset = 0; offset < 20000; offset += 1000) {
    const { data, error } = await client
      .from("member_role_assignments")
      .select("organization_id,member_id,role_id,is_primary")
      .range(offset, offset + 999);

    if (error) throw new Error("Customer role assignments could not be read.");
    assignments.push(...((data ?? []) as RoleAssignmentRow[]));
    if (!data || data.length < 1000) break;
  }

  const authUsers: User[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error("Customer identity directory could not be read.");
    authUsers.push(...data.users);
    if (data.users.length < 1000) break;
  }
  const authById = new Map(authUsers.map((user) => [user.id, user]));
  const memberById = new Map(members.map((member) => [member.id, member]));
  const assignmentsByMember = new Map<string, RoleAssignmentRow[]>();
  for (const assignment of assignments) {
    const current = assignmentsByMember.get(assignment.member_id) ?? [];
    current.push(assignment);
    assignmentsByMember.set(assignment.member_id, current);
  }

  const users: CustomerDirectoryUser[] = members.map((member) => {
    const organization = organizationById.get(member.organization_id);
    const authUser = authById.get(member.user_id);
    const email = authUser?.email ?? "";
    const assignedRoles = (assignmentsByMember.get(member.id) ?? [])
      .filter((assignment) => assignment.organization_id === member.organization_id)
      .map((assignment) => roleById.get(assignment.role_id))
      .filter((role): role is WorkspaceRoleRow => Boolean(role))
      .sort((left, right) => right.hierarchy_level - left.hierarchy_level);
    const executive = assignedRoles.some((role) => role.is_executive) || organization?.ceo_user_id === member.user_id;
    const manager = member.reports_to_member_id ? memberById.get(member.reports_to_member_id) : null;
    const managerUser = manager ? authById.get(manager.user_id) : null;
    const banned = Boolean(authUser?.banned_until && new Date(authUser.banned_until).getTime() > Date.now());

    return {
      memberId: member.id,
      userId: member.user_id,
      organizationId: member.organization_id,
      organization: organization?.name ?? "Unknown organization",
      email,
      displayName: metadataName(authUser, email || member.user_id),
      membershipStatus: member.status,
      title: member.title ?? assignedRoles[0]?.name ?? "Member",
      roles: assignedRoles.map((role) => role.name),
      isExecutive: executive,
      reportsTo: manager ? metadataName(managerUser, managerUser?.email ?? manager.user_id) : "—",
      joinedAt: member.joined_at,
      emailConfirmedAt: authUser?.email_confirmed_at ?? null,
      lastSignInAt: authUser?.last_sign_in_at ?? null,
      authStatus: !authUser
        ? "identity_missing"
        : banned
          ? "banned"
          : authUser.email_confirmed_at
            ? "active"
            : "unverified",
    };
  });

  const membershipsByRole = new Map<string, MembershipRow>();
  for (const assignment of assignments) {
    const role = roleById.get(assignment.role_id);
    const member = memberById.get(assignment.member_id);
    if (role?.is_executive && member && member.organization_id === role.organization_id) {
      membershipsByRole.set(role.id, member);
    }
  }

  const executivePositions: ExecutivePositionView[] = roles
    .filter((role) => role.is_executive)
    .map((role) => {
      const organization = organizationById.get(role.organization_id);
      const assignedMember =
        membershipsByRole.get(role.id) ??
        (role.code === "ceo"
          ? members.find((member) => member.organization_id === role.organization_id && member.user_id === organization?.ceo_user_id)
          : undefined);
      const assignedAuthUser = assignedMember ? authById.get(assignedMember.user_id) : undefined;
      let status: ExecutivePositionView["status"] = "vacant";
      if (assignedMember) status = assignedMember.status === "active" ? "filled" : "pending";
      else if (role.code === "ceo" && organization?.onboarding_status === "pending_ceo_claim") status = "awaiting_claim";

      return {
        organizationId: role.organization_id,
        organization: organization?.name ?? "Unknown organization",
        roleCode: role.code,
        roleName: role.name,
        hierarchyLevel: role.hierarchy_level,
        status,
        assignedName: assignedMember ? metadataName(assignedAuthUser, assignedAuthUser?.email ?? assignedMember.user_id) : null,
        assignedEmail: assignedAuthUser?.email ?? null,
        membershipId: assignedMember?.id ?? null,
      };
    })
    .sort((left, right) => left.organization.localeCompare(right.organization) || right.hierarchyLevel - left.hierarchyLevel);

  return { users, executivePositions };
}

export async function getUsersConsoleData(): Promise<UsersConsoleData> {
  const { admins, roles } = await getPlatformAdministrators();

  if (!hasLifestyleAdminConfiguration()) {
    return {
      admins,
      platformRoles: roles,
      customerUsers: [],
      executivePositions: [],
      customerDirectoryConfigured: false,
      customerDirectoryError: null,
    };
  }

  try {
    const directory = await getLifestyleCustomerDirectory();
    return {
      admins,
      platformRoles: roles,
      customerUsers: directory.users,
      executivePositions: directory.executivePositions,
      customerDirectoryConfigured: true,
      customerDirectoryError: null,
    };
  } catch {
    return {
      admins,
      platformRoles: roles,
      customerUsers: [],
      executivePositions: [],
      customerDirectoryConfigured: true,
      customerDirectoryError: "Customer identity data is temporarily unavailable. No customer records were changed.",
    };
  }
}
