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

| Organization | Customer workspace ID | Workspace onboarding | CEO state |
|---|---|---|---|
| Aspire | `a16128cf-ec00-41b6-a3cb-d6c1600ea356` | Active | Claimed |
| CMATRIX | `31872613-0b11-4604-8306-38de562a25b6` | Active | Claimed |
| lalaland | `870373e0-ff7f-4941-892c-a38cfb8c7a6f` | Pending CEO claim | Awaiting CEO |
| Quintessentially | `2daff446-e689-42c0-8450-0fbc18dff271` | Pending CEO claim | Awaiting CEO |

CMATRIX's customer-side CEO claim was verified and its Control Plane metadata synchronized on 11 November 2026. The verified claim email is retained in the Control Plane metadata and the synchronization is recorded in the platform audit log.

Quintessentially has `created_by = NULL`, `ceo_user_id = NULL`, and no organization members. Its existing claim record predates email binding and currently has `claim_email = NULL`. Do not rotate or bind the claim until the authorized CEO work email is provided. No CEO identity has been inferred or assigned.

lalaland also remains pending a CEO claim. Neither pending workspace is changed by scheduled health monitoring.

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

## Phase 2 completion status — 11 November 2026

The dashboard-to-customer-project workflow has been reviewed by the operator, who confirmed the Organizations dashboard and health/reconciliation controls work as expected.

- No temporary test tenant was left behind. The automated database integration tests ran inside rollback-only transactions and verified zero leftover test organizations, Auth users and claim rows. No real customer workspace was deleted or archived.
- Cross-project workspace reconciliation and on-demand health checks are implemented and deployed.
- A secured daily production monitor is configured at `/api/cron/lifestyle-monitor`, scheduled for `30 2 * * *` (02:30 UTC; approximately 08:00–09:00 IST on the current Vercel Hobby plan). It checks each mapped Lifestyle workspace, validates seeded workspace foundation, compares the complete customer registry with Control Plane mappings, persists project and per-connection health state, and writes an audit event when the finding state changes.
- The cron endpoint requires a timing-safe `Authorization: Bearer <CRON_SECRET>` comparison. `CRON_SECRET` is a sensitive, Production-only Vercel environment variable; Control Plane and Lifestyle service credentials remain separate server-only secrets.
- The Organizations directory displays the most recent scheduled monitor state, timestamp and finding counts. The Audit page contains state-change events. External email or Slack delivery is not configured; no external alert destination was supplied.
- The CMATRIX CEO-claim discrepancy was resolved after verification of its confirmed Auth email, claimed email-bound provisioning record, active membership, primary `ceo` role and customer-side `workspace.ceo_claimed` audit entry. Only its Control Plane mirror fields were synchronized and the operation was audited.
- Quintessentially remains pre-provisioned and intentionally unclaimed. Its existing pending claim is not bound to an authorized CEO email. It must not be rotated or assigned until the authorized CEO work email is supplied and verified. No identity was inferred.
- Dedicated-database provisioning remains a separate hosting/provisioning feature, not part of shared-workspace Phase 2. It requires its own approved scope, isolation design, migration plan and explicit provisioning action; shared provisioning never silently creates or upgrades to a dedicated database.

**Phase 2 core implementation is complete.** The only customer-specific onboarding action intentionally awaiting outside information is Quintessentially's authorized CEO email. Dedicated-project hosting remains a separate future scope, not an incomplete shared-workspace Phase 2 task.

## Security boundaries

- Customer workspace data, roles, invitations and claim digests remain in the Lifestyle Supabase project.
- The Control Plane stores canonical organization identity and a mapping to the customer project's organization ID; it does not copy customer user identities into the platform Auth project.
- Never make a customer CEO a platform administrator. CEO authority is scoped to the customer organization.
- Never store or log raw claim codes, service keys, passwords or session tokens. Claim codes must not be placed in URLs or source control.
- All Control Plane administrative routes use the server-side platform-admin guard.
- The service-role credential is used only by the server-only Lifestyle adapter and is never shared with the browser or Control Plane client.
