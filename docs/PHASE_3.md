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

## Verification checklist

- [ ] Build/typecheck/lint on the Phase 3 branch.
- [ ] Preview deployment reaches READY.
- [ ] Existing Super Admin can sign in and complete TOTP enrollment/challenge.
- [ ] Invite a deliberately approved test administrator and verify that access remains pending until the email claim is redeemed.
- [ ] Confirm an unverified or non-admin Auth user cannot enter the admin console.
- [ ] Confirm server actions reject callers without the Super Admin role or a current AAL2 session.
- [ ] Confirm the last active Super Admin cannot be suspended or stripped of the Super Admin role.
- [ ] Confirm customer user and executive directory entries match Lifestyle memberships and role assignments.
- [ ] Confirm no customer identity is written into Control Plane Auth or tables.
- [ ] Confirm all administrator mutations have matching audit entries.

## Deployment status

Implementation is on branch `phase-3/users-executives-management`. No customer records or memberships were changed while implementing this phase. Production promotion is pending build verification and review of the preview deployment.
