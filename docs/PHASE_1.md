# Phase 1 — Control Plane Foundation

## Delivered and verified

- Next.js App Router + TypeScript foundation and Material UI administrator shell.
- Protected admin route group and Supabase cookie-based authentication through `@supabase/ssr`.
- Server-only Control Plane client and database-backed platform-admin/role checks.
- Command Centre, Project Registry and Audit Logs foundations.
- Dedicated Supabase project: `Rivalmap_Control_Plane`, ref `poaujuizohthunuferls`, Mumbai (`ap-south-1`).
- Migrations `0001_control_plane_foundation.sql` and `0002_harden_control_plane_foundation.sql` applied.
- Seven core tables verified with RLS enabled; direct `anon` and `authenticated` table access is revoked.
- Seven role definitions and seven project registry entries seeded.
- The audit ledger blocks update/delete operations.
- The project's `rls_auto_enable()` event-trigger function remains enabled for DDL but is no longer executable by `anon` or `authenticated`.
- Initial platform administrator `admin@rivalmap.ai` exists in Supabase Auth with a verified email.
- Initial administrator bootstrap completed: account status `active`, role `super_admin`, and `mfa_required = true`.
- Vercel project `adminrivalmap` has `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` configured for Production, Preview and Development.
- `SUPABASE_SECRET_KEY` is configured as a sensitive server-side Vercel environment variable for Production and Preview. Never expose it through a `NEXT_PUBLIC_*` variable, client code, GitHub, or chat.
- Production deployment is READY at [adminrivalmap.vercel.app](https://adminrivalmap.vercel.app).

## First Super Admin bootstrap record

The initial administrator is `admin@rivalmap.ai`. The one-time bootstrap SQL is retained at `supabase/bootstrap/0001_first_super_admin.sql` for reference. It requires an existing, email-verified Supabase Auth user; it does not create an Auth user or set a password.

To inspect the administrator and role assignment, use the Control Plane SQL Editor:

```sql
select
  pa.email,
  pa.display_name,
  pa.status,
  pa.mfa_required,
  array_agg(r.role_code order by r.role_code) as role_codes
from public.platform_admins pa
left join public.platform_admin_role_assignments r on r.user_id = pa.user_id
where lower(pa.email) = lower('admin@rivalmap.ai')
group by pa.email, pa.display_name, pa.status, pa.mfa_required;
```

## Remaining production-readiness work

- Complete an end-to-end sign-in smoke test at [adminrivalmap.vercel.app](https://adminrivalmap.vercel.app) using the Auth account's configured credentials.
- Implement and test actual MFA enrollment/challenge enforcement. The `mfa_required` database flag is set, but the flag alone does not enforce MFA.
- Add CI/build verification and operational monitoring.
- Configure customer-project adapters and their server-side credentials. The current project registry entries are metadata only until those adapters are securely provisioned.

## Security notes

- Control Plane tables are backend-mediated. Their lack of RLS policies is intentional because browser roles have no table privileges; the server-only secret key is used for privileged access.
- Do not apply these migrations to TICRivalmap or Lifestyle Rivalmap.
- Never commit `SUPABASE_SECRET_KEY` or put it in any `NEXT_PUBLIC_*` variable.
- There is deliberately no public administrator signup route. Additional admins should be provisioned by an authorized Super Admin in a later phase.

## Local development

```bash
npm install
cp .env.example .env.local
npm run dev
```

For local server-side privileged operations, populate `SUPABASE_SECRET_KEY` in the untracked `.env.local` file. Do not put the secret in `.env.example`.

Quality checks:

```bash
npm run lint
npm run typecheck
npm run build
```
