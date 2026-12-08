-- Register the TICRivalmap Bureau Veritas workspace in the Control Plane.
-- Customer records stay in TICRivalmap; this only adds the canonical cross-project mapping.

insert into public.platform_organizations (
  canonical_name, canonical_slug, industry, lifecycle_status, metadata
)
values (
  'Bureau Veritas',
  'bureau-veritas',
  'testing_inspection_certification',
  'active',
  jsonb_build_object('source_project_code', 'tic_rivalmap')
)
on conflict (canonical_slug) do update
set canonical_name = excluded.canonical_name,
    industry = excluded.industry,
    lifecycle_status = 'active',
    metadata = public.platform_organizations.metadata || excluded.metadata,
    updated_at = now();

insert into public.platform_org_connections (
  platform_organization_id,
  platform_project_id,
  remote_organization_id,
  remote_slug,
  connection_status,
  last_verified_at,
  metadata
)
select
  o.id,
  p.id,
  '00000000-0000-0000-0000-000000000001',
  'bureau-veritas',
  'connected',
  now(),
  jsonb_build_object('verified_from', 'TICRivalmap public.organizations')
from public.platform_organizations o
cross join public.platform_projects p
where o.canonical_slug = 'bureau-veritas'
  and p.code = 'tic_rivalmap'
on conflict (platform_organization_id, platform_project_id) do update
set remote_organization_id = excluded.remote_organization_id,
    remote_slug = excluded.remote_slug,
    connection_status = 'connected',
    last_verified_at = now(),
    metadata = public.platform_org_connections.metadata || excluded.metadata,
    updated_at = now();

update public.platform_projects
set connection_status = 'connected',
    last_health_check_at = now(),
    updated_at = now()
where code = 'tic_rivalmap';
