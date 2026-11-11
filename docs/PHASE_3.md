# Phase 3 — Users & Executives Management

## Scope

Phase 3 adds platform administrator lifecycle controls and a cross-workspace people directory to the Rivalmap Super Admin portal.

## Delivered in this branch

### Platform administrators

- Platform administrator directory sourced from the Control Plane's existing `platform_admins`, `platform_admin_roles` and `platform_admin_role_assignments` tables.
- Server-side invitation flow using the Control Plane Supabase Auth admin API.
- Invitations create a pending platform-admin record and role assignments; they do not receive platform access until they follow the email invitation, verify the account and activate the pending record through the Auth callback.
- Invited administrators are routed through an initial password setup form (minimum 12 characters) before MFA enrollment.
- Phase 3 assignment is restricted to the `platform_admin` and `super_admin` roles because only these roles currently have protected route policies. Other seeded roles remain reserved until their corresponding module permission guards are implemented.
- Super Admin can update another administrator's roles and activate/suspend that administrator's sign-in.
- The UI prevents administrators from changing their own status or role assignments and prevents removing/suspending the last active Super Admin.
- Account status, invitation acceptance, role and access changes are written to `admin_audit_events`.
- Customer identities are not created in the Control Plane Auth project.

### Customer users

- Read-only global user directory from the Lifestyle customer project's organization memberships and Auth users.
- Organization, membership status, work email, display name, job title, workspace roles, email verification and last sign-in where available.
- Search across name, email, organization, title and role, with an organization filter.
- Auth users are joined in server memory to customer membership records; no customer identity data is copied into Control Plane tables.

### Executives

- Executive positions are derived from each customer organization's own `workspace_roles.is_executive` definitions.
- Filled, pending and vacant executive seats are distinguished.
- A CEO seat for an organization whose onboarding state is `pending_ceo_claim` is labelled `awaiting_claim`; no identity is inferred or assigned.
- Executive member details and reporting lines are read from customer workspace membership/role relationships.

### Authentication and authorization

- TOTP authenticator enrollment and challenge/verification screen for platform admins whose Control Plane record has `mfa_required = true`.
- AAL2 is required before entering protected admin pages or invoking server actions for MFA-required administrators.
- The server guard checks both current and next Authenticator Assurance Levels. A session at AAL1, or a stale AAL2 session after factor removal, is redirected to `/mfa`.
- Invitation callback exchanges the PKCE code, confirms email verification and activates only a pending Control Plane administrator whose email matches the invitation record.
- There is no public administrator signup route.

## Data boundaries

- Control Plane Auth and administrator tables manage platform administrators only.
- Lifestyle Auth and customer membership tables remain the source of truth for customer users and executives.
- The customer directory is intentionally read-only from the Control Plane. Customer account suspension, invitations, role changes and permission changes must continue through the customer's tenant-scoped workspace administration workflows.
- No customer workspace, user, role, membership, CEO claim or organization row is created, modified, suspended or deleted by the Phase 3 directory read path.
- This phase uses existing database tables. No Supabase schema migration is required for the delivered functionality.

## Operational requirements

- Set `NEXT_PUBLIC_SITE_URL` to the canonical admin origin if using a custom domain; the invite redirect defaults to `https://adminrivalmap.vercel.app`.
- The Control Plane Supabase Auth email provider and allowed redirect URL list must permit `/auth/callback`. Invitation sending will return an actionable error if the provider/redirect is not configured.
- The active Super Admin must enroll and verify a TOTP factor before accessing the admin console if no verified factor already exists.
- Supabase Auth leaked-password protection is currently reported disabled by the project security advisor. Enable it in Auth password security settings before broad administrator onboarding; the app's 12-character minimum is an application-side baseline, not a substitute for compromised-password screening.
- Inviting administrators sends real email invitations; do not use real customer or staff addresses for tests without approval.
- User directory reads are paginated and use server-only Lifestyle credentials; never expose the service credential to the browser.

## Verification and production release — 11 November 2026

### Automated verification completed

- [x] GitHub CI passed lint, TypeScript typecheck and production build on the merged Phase 3 change.
- [x] Vercel preview deployment reached READY.
- [x] Vercel production deployment reached READY and is aliased to [adminrivalmap.vercel.app](https://adminrivalmap.vercel.app).
- [x] The Next.js production route table contains `/users`, `/mfa`, `/auth/callback` and `/setup-account`.
- [x] No Control Plane or Lifestyle schema migration was needed.
- [x] No real invitation was sent during implementation, and no customer user, membership, organization, role or CEO claim was changed.
- [x] The customer directory query path is called only after the platform-admin route guard succeeds.
- [x] Administrator mutations are designed to emit Control Plane audit events; the last active Super Admin cannot be suspended or stripped of that role by the server action.

### Live acceptance still required

- [ ] The active Super Admin must enroll and verify a TOTP factor in the production portal. On 11 November 2026, the existing `admin@rivalmap.ai` account had `mfa_required = true` and zero verified factors. Its next dashboard access will redirect to `/mfa` until enrollment is completed.
- [ ] Send one invitation to an explicitly approved test administrator email, confirm the real email/redirect configuration, set the initial password, complete MFA and verify that the account remains pending until the verified invitation callback.
- [ ] Confirm the rendered customer and executive directory with an authenticated Super Admin browser session against the live Lifestyle workspace.
- [ ] Confirm role/status mutations and their audit rows through an approved test administrator, not a real customer executive.
- [ ] Enable Supabase Auth leaked-password protection in the Control Plane project's Auth password security settings before broad administrator onboarding.

## Scope boundaries and known follow-ups

- The customer directory currently reads the connected **Lifestyle** customer project. Other Rivalmap product projects need their own schema-specific read adapters before their users can appear in this directory.
- Customer users and executives are read-only in the Control Plane. Customer invitations, suspensions, role changes and permission changes remain tenant-scoped operations within the customer's own workspace.
- Platform role assignment is restricted to `platform_admin` and `super_admin`. The other seeded roles are reserved until the respective Phase 4–6 modules have route-level permission policies.
- There is no device/session inventory or targeted per-session revocation UI in this release. Suspending a platform administrator updates the Auth ban and the Control Plane status; protected application requests then reject that account. Session/device administration remains follow-up scope.
- Invite delivery requires the Control Plane Supabase Auth email provider and allowed redirect URL to permit `https://adminrivalmap.vercel.app/auth/callback`. The action does not silently create an active administrator if email delivery or record creation fails.
- Supabase Auth leaked-password protection is reported disabled by the project security advisor. The app's 12-character password minimum is not a substitute for compromised-password screening.
- No customer records or memberships were modified by this Phase 3 implementation.

## Deployment status

- GitHub PR: [#1 — Phase 3: Users & Executives Management](https://github.com/Ankur0191/Rivalmap_admin/pull/1) — merged.
- Production deployment: `dpl_kYdya2cGB7SPuKVdEasMzCJgvbh4` — Vercel `READY`, production alias `adminrivalmap.vercel.app`.
- Automated CI: lint, typecheck and build passed.
- The engineering implementation is deployed. Live MFA enrollment, approved invitation acceptance and authenticated browser acceptance remain operational verification tasks, not unimplemented database or UI features.
