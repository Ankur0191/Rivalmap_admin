-- One-time bootstrap for the initial Rivalmap platform Super Admin.
-- Run ONLY in the Rivalmap_Control_Plane SQL Editor, after the Auth user
-- admin@rivalmap.ai has been created and its email address is verified.
-- This script does not create an Auth user or set a password.

do $bootstrap$
declare
  v_user_id uuid;
  v_email text;
begin
  select id, email
    into v_user_id, v_email
  from auth.users
  where lower(email) = lower('admin@rivalmap.ai')
    and email_confirmed_at is not null
  limit 1;

  if v_user_id is null then
    raise exception
      'Verified Auth user admin@rivalmap.ai was not found. Create/invite the Auth user and verify its email first.';
  end if;

  insert into public.platform_admins (
    user_id,
    email,
    display_name,
    status,
    mfa_required
  )
  values (
    v_user_id,
    v_email,
    'Rivalmap Super Admin',
    'active',
    true
  )
  on conflict (user_id) do update
    set email = excluded.email,
        display_name = excluded.display_name,
        status = 'active',
        mfa_required = true,
        updated_at = now();

  insert into public.platform_admin_role_assignments (
    user_id,
    role_code,
    granted_by
  )
  values (
    v_user_id,
    'super_admin',
    v_user_id
  )
  on conflict (user_id, role_code) do nothing;

  insert into public.admin_audit_events (
    actor_user_id,
    actor_email,
    action,
    target_type,
    target_id,
    summary,
    metadata
  )
  values (
    v_user_id,
    v_email,
    'platform_admin.bootstrap',
    'platform_admin',
    v_user_id::text,
    'Bootstrapped the initial Rivalmap Super Admin account.',
    jsonb_build_object('role_code', 'super_admin', 'bootstrap_method', 'verified_auth_user')
  );

  raise notice 'Rivalmap Super Admin successfully bootstrapped for %.', v_email;
end;
$bootstrap$;
