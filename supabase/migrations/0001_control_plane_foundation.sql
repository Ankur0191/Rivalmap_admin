-- Rivalmap Super Admin Control Plane
-- Phase 1 foundation. Apply ONLY to a new, dedicated Control Plane Supabase project.
-- This migration does not modify TICRivalmap or Lifestyle Rivalmap.

create extension if not exists pgcrypto;

create table if not exists public.platform_admin_roles (
  code text primary key,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete restrict,
  email text,
  display_name text,
  status text not null default 'pending' check (status in ('pending','active','suspended')),
  mfa_required boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_admin_role_assignments (
  user_id uuid not null references public.platform_admins(user_id) on delete restrict,
  role_code text not null references public.platform_admin_roles(code) on delete restrict,
  granted_by uuid references auth.users(id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, role_code)
);

create table if not exists public.platform_projects (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  display_name text not null,
  account_key text not null,
  project_ref text not null unique,
  region text,
  lifecycle_status text not null default 'active' check (lifecycle_status in ('active','inactive','archived','maintenance')),
  connection_status text not null default 'pending_configuration' check (connection_status in ('pending_configuration','connected','degraded','disconnected','not_supported')),
  product_family text,
  capabilities jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  last_health_check_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_organizations (
  id uuid primary key default gen_random_uuid(),
  canonical_name text not null,
  canonical_slug text not null unique,
  industry text,
  lifecycle_status text not null default 'provisioning' check (lifecycle_status in ('provisioning','active','suspended','archived')),
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_org_connections (
  id uuid primary key default gen_random_uuid(),
  platform_organization_id uuid not null references public.platform_organizations(id) on delete restrict,
  platform_project_id uuid not null references public.platform_projects(id) on delete restrict,
  remote_organization_id text,
  remote_slug text,
  connection_status text not null default 'pending' check (connection_status in ('pending','provisioning','connected','failed','disconnected')),
  last_verified_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (platform_organization_id, platform_project_id),
  unique (platform_project_id, remote_organization_id)
);

create table if not exists public.admin_audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_email text,
  action text not null,
  target_type text,
  target_id text,
  project_code text,
  organization_id uuid references public.platform_organizations(id) on delete set null,
  summary text,
  before_state jsonb,
  after_state jsonb,
  metadata jsonb not null default '{}'::jsonb,
  request_id text,
  ip_address inet,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists platform_projects_lifecycle_idx on public.platform_projects (lifecycle_status, connection_status);
create index if not exists platform_org_connections_project_idx on public.platform_org_connections (platform_project_id, connection_status);
create index if not exists platform_org_connections_org_idx on public.platform_org_connections (platform_organization_id);
create index if not exists admin_audit_events_created_at_idx on public.admin_audit_events (created_at desc);
create index if not exists admin_audit_events_actor_idx on public.admin_audit_events (actor_user_id, created_at desc);
create index if not exists admin_audit_events_target_idx on public.admin_audit_events (target_type, target_id, created_at desc);

-- The Control Plane is backend-mediated. Ordinary browser clients cannot query its tables.
alter table public.platform_admin_roles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.platform_admin_role_assignments enable row level security;
alter table public.platform_projects enable row level security;
alter table public.platform_organizations enable row level security;
alter table public.platform_org_connections enable row level security;
alter table public.admin_audit_events enable row level security;

revoke all on public.platform_admin_roles from anon, authenticated;
revoke all on public.platform_admins from anon, authenticated;
revoke all on public.platform_admin_role_assignments from anon, authenticated;
revoke all on public.platform_projects from anon, authenticated;
revoke all on public.platform_organizations from anon, authenticated;
revoke all on public.platform_org_connections from anon, authenticated;
revoke all on public.admin_audit_events from anon, authenticated;

grant select, insert, update, delete on public.platform_admin_roles to service_role;
grant select, insert, update, delete on public.platform_admins to service_role;
grant select, insert, update, delete on public.platform_admin_role_assignments to service_role;
grant select, insert, update, delete on public.platform_projects to service_role;
grant select, insert, update, delete on public.platform_organizations to service_role;
grant select, insert, update, delete on public.platform_org_connections to service_role;
grant select, insert on public.admin_audit_events to service_role;

-- Append-only audit ledger: block update/delete even for application service-role operations.
create or replace function public.reject_admin_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'admin_audit_events is append-only';
end;
$$;
revoke all on function public.reject_admin_audit_mutation() from public, anon, authenticated;
drop trigger if exists admin_audit_events_no_update on public.admin_audit_events;
create trigger admin_audit_events_no_update
  before update or delete on public.admin_audit_events
  for each row execute function public.reject_admin_audit_mutation();

insert into public.platform_admin_roles (code,name,description) values
 ('super_admin','Super Admin','Full platform-wide administration authority.'),
 ('platform_admin','Platform Admin','Manage registered projects and organizations.'),
 ('editorial_admin','Editorial Admin','Manage review policies and publication workflows.'),
 ('intelligence_reviewer','Intelligence Reviewer','Review assigned intelligence records.'),
 ('analyst','Platform Analyst','Access approved product analytics.'),
 ('support_admin','Support Admin','Investigate customer workspace support requests.'),
 ('read_only','Read Only','View permitted platform information without mutation.')
on conflict (code) do nothing;

-- Project refs discovered during Phase 0. No credentials are stored in this registry.
insert into public.platform_projects
 (code,display_name,account_key,project_ref,region,lifecycle_status,product_family,capabilities)
values
 ('tic_rivalmap','TICRivalmap','primary','aryztdrywvkbqyjvjqqz','ap-northeast-1','active','tic','{"organization_registry":true,"news":true,"technology":true,"industrial":true}'::jsonb),
 ('primary_legacy_project','Ankur0191''s Project','lifestyle_rivalmap','ihzwfoxkbtviwzqlbklw','ap-south-1','inactive','legacy','{}'::jsonb),
 ('legacy_rivalmap_project','Rivalmap','lifestyle_rivalmap','rglihsujyyyyficntspr','ap-northeast-1','inactive','legacy','{}'::jsonb),
 ('tlb_project','TLB','lifestyle_rivalmap','mzywuxfkneazjnnobtlp','ap-southeast-1','inactive','legacy','{}'::jsonb),
 ('binode_project','Binode','lifestyle_rivalmap','nzkvuiorkstwbdhudjck','ap-southeast-1','inactive','legacy','{}'::jsonb),
 ('lifestyle_rivalmap','Lifestyle Rivalmap','lifestyle_rivalmap','sfdggtcyzqmksgilzyea','ap-southeast-1','active','lifestyle','{"organization_registry":true,"pillars":true,"intelligence":true,"news":true,"nexus":true}'::jsonb),
 ('rivalmapai_legacy_project','rivalmapai@gmail.com Project','primary','yykmvhyunjrejqmlnytt','ap-northeast-1','inactive','legacy','{}'::jsonb)
on conflict (project_ref) do update set
 display_name=excluded.display_name,
 account_key=excluded.account_key,
 region=excluded.region,
 lifecycle_status=excluded.lifecycle_status,
 product_family=excluded.product_family,
 capabilities=excluded.capabilities,
 updated_at=now();

-- FIRST SUPER ADMIN BOOTSTRAP:
-- Create the owner's verified Auth user in this Control Plane project, then follow docs/PHASE_1.md.
