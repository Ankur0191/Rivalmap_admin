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

The database foundation is live and the Production Vercel deployment is building successfully. Runtime privileged access remains blocked until `SUPABASE_SECRET_KEY` is added to Vercel.

### Environment

Set these in the local `.env.local` file or the Vercel project's server-side environment configuration:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY` — server only; never expose this as a `NEXT_PUBLIC_*` variable.

The secret key must be copied from the Control Plane project's API Keys settings directly into the deployment's encrypted environment variables. Do not commit it to GitHub or paste it into chat.

### Bootstrap the first Super Admin

The designated initial administrator is `admin@rivalmap.ai`.

1. In the Control Plane Supabase project, open [Authentication → Users](https://supabase.com/dashboard/project/poaujuizohthunuferls/auth/users).
2. Create or invite `admin@rivalmap.ai`. Complete the email verification / invitation flow first. Do not insert directly into `auth.users`.
3. Open the Control Plane SQL Editor and run `supabase/bootstrap/0001_first_super_admin.sql` from this repository. The script checks that the Auth user exists and that `email_confirmed_at` is set before assigning `super_admin`. It also turns on the account's `mfa_required` flag and records the bootstrap in the append-only audit ledger.
4. Add the Control Plane `SUPABASE_SECRET_KEY` to the Vercel project's encrypted environment variables, redeploy Production, then sign in at [adminrivalmap.vercel.app](https://adminrivalmap.vercel.app).

The bootstrap script does not create an Auth user or set a password. There is deliberately no public administrator signup route. Additional admins should be provisioned by an authorized Super Admin in a later phase.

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
