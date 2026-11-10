-- Control Plane hardening pass.
-- Applied to Rivalmap_Control_Plane (poaujuizohthunuferls).

-- Cover foreign keys with indexes for predictable joins/deletes.
create index if not exists platform_admin_role_assignments_role_code_idx
  on public.platform_admin_role_assignments (role_code);
create index if not exists platform_admin_role_assignments_granted_by_idx
  on public.platform_admin_role_assignments (granted_by)
  where granted_by is not null;
create index if not exists platform_organizations_created_by_idx
  on public.platform_organizations (created_by)
  where created_by is not null;

-- This event-trigger function only needs to run automatically on DDL.
-- It is not intended to be callable through Supabase RPC by API roles.
revoke all on function public.rls_auto_enable() from public, anon, authenticated;
