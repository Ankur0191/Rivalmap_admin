# Phase 2 — Organization Directory & Workspace Provisioning

## Delivered

- Mirrored the existing Aspire and Quintessentially Lifestyle workspaces into the Control Plane's canonical `platform_organizations` registry.
- Created `platform_org_connections` mappings from both canonical records to their exact customer-project organization IDs in `lifestyle_rivalmap`.
- Added audit events for both initial organization sync operations.
- Replaced the Phase 1 Organizations placeholder with a live directory showing canonical identity, industry, lifecycle, customer project mapping, CEO-claim status and claim expiry.
- Added organization detail pages and a new-organization form. The CEO work email is optional at creation: Super Admin can provision the company first and issue the email-bound claim later from the organization detail page.
- Added Super Admin server actions for pre-provisioning a Lifestyle workspace, issuing/rotating an email-bound CEO claim and revoking a pending claim. All actions require an active platform admin, use a separate Lifestyle server-side adapter and write Control Plane audit events.
- The Lifestyle database has restricted RPCs for platform provisioning and claim administration. Only the Supabase `service_role` may execute them; the customer publishable key cannot.
- Workspace provisioning seeds the customer's own 11 workspace roles, role permissions, delegation rules, enabled pillars, workspace settings and role-preference defaults.
- Workspace provisioning leaves `created_by` and `ceo_user_id` null and creates no Auth user, organization member or CEO assignment. The CEO becomes the CEO only after a verified, email-bound, one-time claim succeeds.
- CEO claim issuance stores only a SHA-256 token digest, the authorized email, expiry and issuer email. The plaintext code is returned once to the signed-in Super Admin UI; it is never stored in the Control Plane or audit logs.
- Reissuing a claim invalidates the previous code. Revocation invalidates the active code.
- The customer-side claim RPC now requires an email-confirmed Supabase Auth user and checks the claim email when one is bound. The company-specific claim destination is preserved through login, account creation and PKCE email confirmation, and takes priority over unrelated workspace invitations.
- The Lifestyle customer app uses the company-specific URL `https://lifestylerivalmap.vercel.app/onboarding/claim?organizationId=<customer-workspace-id>`. The claim code is entered separately and is never embedded in the URL.
- Customer-facing URL: [lifestylerivalmap.vercel.app](https://lifestylerivalmap.vercel.app). Production Vercel Authentication is disabled while Preview deployments remain protected. Supabase authentication, tenant membership checks and RLS protect customer data.

## Verified customer workspace state

| Organization | Customer workspace ID | Lifecycle | CEO state | Claim expiry |
|---|---|---|---|---|
| Aspire | `a16128cf-ec00-41b6-a3cb-d6c1600ea356` | Active | Claimed | — |
| Quintessentially | `2daff446-e689-42c0-8450-0fbc18dff271` | Provisioned | Awaiting CEO claim | 10 December 2026 |

Quintessentially has `created_by = NULL`, `ceo_user_id = NULL`, and no organization members. Its existing claim record predates email binding and currently has `claim_email = NULL`. It should be rotated from the Super Admin dashboard after the authorized CEO work email is known. No claim has been redeemed and no CEO has been assigned.

The Super Admin account is not a member or CEO of any customer workspace.

## Environment configuration

- The Admin Vercel project has `LIFESTYLE_SUPABASE_URL` configured for Production, Preview and Development.
- The separate `LIFESTYLE_SUPABASE_SECRET_KEY` is registered as a sensitive, server-only Vercel environment variable for Production, Preview and Development. Vercel masks its value in environment-list responses. The Admin production deployment was redeployed after the target-scope change.
- This customer-project secret is separate from `SUPABASE_SECRET_KEY`, which belongs only to the Control Plane. Never reuse one key for the other project, expose either through `NEXT_PUBLIC_*`, or commit them to Git.
- The Control Plane and Lifestyle project secrets are separate. The Lifestyle secret must be the service credential for project `sfdggtcyzqmksgilzyea`; never reuse the Control Plane secret. Both remain server-only and are never exposed through `NEXT_PUBLIC_*`.

## Production deployment

- Super Admin portal: [adminrivalmap.vercel.app](https://adminrivalmap.vercel.app) — organization directory, details and provisioning/claim UI.
- Lifestyle customer app: [lifestylerivalmap.vercel.app](https://lifestylerivalmap.vercel.app) — organization-specific CEO claim flow.
- Lifestyle migrations: `20261110182000_phase2_platform_workspace_provisioning_and_email_bound_claims.sql` and `20261110190000_phase2_optional_ceo_claim_at_workspace_provisioning.sql`.
- Source changes are in the `Rivalmap_admin` and `lifestyle_rivalmap` repositories.

## Remaining Phase 2 work

1. Run one authenticated dashboard-to-customer-project smoke test from `/organizations/new`: provision a temporary workspace with no CEO email, open its Manage page, issue a claim, then revoke it. Database-level rollback tests have already verified role seeding, wrong-email rejection, unverified-email rejection, claim rotation, successful CEO membership/role assignment, single-use behavior and revocation. No test users, tenants or claims remain.
2. After the dashboard-to-database connection is confirmed, archive/remove the temporary workspace according to the customer-data retention policy. Do not use Aspire or Quintessentially for this test.
3. Bind and rotate Quintessentially's pending claim to its authorized CEO email from the Super Admin page when that address is confirmed. This remains intentionally pending; no CEO identity was inferred or assigned.
4. On-demand connection health checks and cross-registry drift reconciliation are delivered in [Phase 2.5](./PHASE_2_5.md). Scheduled recurring checks and any approved metadata repair remain follow-up work.
5. Implement dedicated-project provisioning as a separate, explicitly approved action. Shared workspace creation never silently implies a dedicated database.

## Security boundaries

- Customer workspace data, roles, invitations and claim digests remain in the Lifestyle Supabase project.
- The Control Plane stores canonical organization identity and a mapping to the customer project's organization ID; it does not copy customer user identities into the platform Auth project.
- Never make a customer CEO a platform administrator. CEO authority is scoped to the customer organization.
- Never store or log raw claim codes, service keys, passwords or session tokens. Claim codes must not be placed in URLs or source control.
- All Control Plane administrative routes use the server-side platform-admin guard.
- The service-role credential is used only by the server-only Lifestyle adapter and is never shared with the browser or Control Plane client.
