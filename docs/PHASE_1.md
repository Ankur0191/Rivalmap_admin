# Phase 1 — Control Plane Foundation

## Delivered

- Next.js App Router + TypeScript foundation and Material UI administrator shell.
- Protected admin route group and Supabase cookie-based authentication through `@supabase/ssr`.
- Server-only Control Plane client and database-backed platform-admin/role checks.
- Command Centre, Project Registry and Audit Logs foundations.
- Initial Control Plane schema and known-project registry seed.
- Dedicated Supabase project created and verified: `Rivalmap_Control_Plane`, ref `poaujuizohthunuferls`, Mumbai (`ap-south-1`).
- Migrations `0001_control_plane_foundation.sql` and `0002_harden_control_plane_foundation.sql` applied.
- Seven core tables verified with RLS enabled; direct `anon` and `authenticated` table access is revoked.
- Seven role definitions and seven project registry entries seeded.
- The audit ledger blocks update/delete operations.
- The project's `rls_auto_enable()` event-trigger function remains enabled for DDL but is no longer executable by `anon` or `authenticated`.

## Remaining activation steps

The database foundation is live, but the application is not yet runtime-connected or ready for administrator sign-in.

### Environment

Set these in the local `.env.local` file or the Vercel project's server-side environment configuration:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY` — server only; never expose this as a `NEXT_PUBLIC_*` variable.

The secret key must be copied from the Control Plane project's API Keys settings directly into the deployment's encrypted environment variables. Do not commit it to GitHub or paste it into chat.

### Bootstrap the first Super Admin

1. Create the owner's Auth user in the Control Plane project's Auth dashboard with a verified email.
2. Run the following SQL after replacing `OWNER_EMAIL_HERE` with that exact email:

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

3. Sign in at the application login page.

There is deliberately no public administrator signup route. Additional admins should be provisioned by an authorized Super Admin in a later phase.

## Security notes

- Control Plane tables are backend-mediated. Their lack of RLS policies is intentional because browser roles have no table privileges; the server-only secret key is used for privileged access.
- Do not apply these migrations to TICRivalmap or Lifestyle Rivalmap.
- Customer-project adapter secrets are not yet configured. The registry entries are metadata only until the server-side adapters are securely provisioned.
- MFA enforcement and CI/build verification remain production-readiness tasks.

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
