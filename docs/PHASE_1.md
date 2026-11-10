# Phase 1 — Control Plane Foundation

## Delivered in this repository

- Next.js App Router + TypeScript foundation.
- Material UI theme and administrator shell.
- Protected admin route group.
- Supabase cookie-based authentication through `@supabase/ssr`.
- Server-only Control Plane client.
- Database-backed platform-admin and role checks.
- Initial Control Plane migration and known-project registry seed.
- Command Centre, Project Registry and Audit Logs foundations.
- Setup screen that fails closed until Control Plane configuration is complete.

## Activation still required

The dedicated Control Plane Supabase project has not been created. The owning Supabase organization must be selected before provisioning.

### Environment

Copy `.env.example` to `.env.local` and set:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY` (server only)

### Apply migration

Apply `supabase/migrations/0001_control_plane_foundation.sql` ONLY to the dedicated Control Plane project. Do not apply it to TICRivalmap or Lifestyle Rivalmap.

### Bootstrap the first Super Admin

1. Create the owner's Auth user in the Control Plane project's Auth dashboard with a verified email.
2. Open the Control Plane SQL editor.
3. Replace `OWNER_EMAIL_HERE` with the exact verified email and run:

```sql
insert into public.platform_admins (user_id,email,display_name,status)
select id,email,coalesce(raw_user_meta_data ->> 'full_name',email),'active'
from auth.users where lower(email)=lower('OWNER_EMAIL_HERE')
on conflict (user_id) do update
set email=excluded.email,status='active',updated_at=now();

insert into public.platform_admin_role_assignments (user_id,role_code,granted_by)
select id,'super_admin',id from auth.users where lower(email)=lower('OWNER_EMAIL_HERE')
on conflict (user_id,role_code) do nothing;
```

4. Sign in at the application login page.

There is deliberately no public administrator signup route. Additional admins should be provisioned by an authorized Super Admin in a later phase.

## Local development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Quality checks:

```bash
npm run lint
npm run typecheck
npm run build
```

## Acceptance criteria

- Unauthenticated users are redirected to login.
- An authenticated but unregistered user is denied platform access.
- Only active platform admins with `super_admin` or `platform_admin` role can access protected routes.
- Privileged credentials remain server-only.
- Customer Supabase projects are not modified by this migration.
- Audit events are append-only.
- Live metrics are not fabricated when the Control Plane is unavailable.
