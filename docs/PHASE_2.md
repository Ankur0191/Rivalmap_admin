# Phase 2 — Organization Directory & Workspace Claim

## Delivered

- Mirrored the existing Aspire and Quintessentially Lifestyle workspaces into the Control Plane's canonical `platform_organizations` registry.
- Created `platform_org_connections` mappings from both canonical records to their exact customer-project organization IDs in `lifestyle_rivalmap`.
- Added audit events for both initial organization sync operations.
- Replaced the Phase 1 Organizations placeholder with a live directory showing canonical identity, industry, lifecycle, customer project mapping, CEO-claim status and claim expiry.
- Generalized the Lifestyle customer app's pre-provisioned workspace claim action. It now accepts an organization UUID from a company-specific onboarding link instead of hard-coding Aspire.
- The Lifestyle claim action requires an authenticated user with a verified email, then calls the existing database claim RPC. The RPC checks the per-workspace SHA-256 token digest, expiry, unclaimed state and CEO role, and assigns the authenticated user as CEO exactly once.
- The claim code is entered in the form; it is not carried in the URL.
- The Lifestyle onboarding page preserves the target organization UUID through login and disables claim mode when no company-specific claim link is supplied.

## Verified customer workspace state

| Organization | Customer workspace ID | Lifecycle | CEO state | Claim expiry |
|---|---|---|---|---|
| Aspire | `a16128cf-ec00-41b6-a3cb-d6c1600ea356` | Active | Claimed | — |
| Quintessentially | `2daff446-e689-42c0-8450-0fbc18dff271` | Provisioned | Awaiting CEO claim | 10 December 2026 |

Quintessentially has `created_by = NULL`, `ceo_user_id = NULL`, and no organization members. The Control Plane's record and connection metadata reflect that state. The Super Admin account is not a member or CEO of the customer workspace.

The Quintessentially workspace already existed in the Lifestyle project, so Phase 2 synced it instead of inserting a duplicate.

## Production deployment

- Super Admin portal: [adminrivalmap.vercel.app](https://adminrivalmap.vercel.app) — live Organizations directory.
- Lifestyle customer app: [lifestylerivalmap.vercel.app](https://lifestylerivalmap.vercel.app) — organization-specific CEO claim flow deployed.
- The relevant source changes are in the `Rivalmap_admin` and `lifestyle_rivalmap` repositories.

## Remaining Phase 2 work

1. **Complete the real CEO claim.** The intended CEO must sign in or create a Lifestyle Auth account with a verified email, open the company-specific claim link, and enter the existing one-time claim code. The raw code is not stored in the Control Plane or source control. Reissue it only if the original handoff code is unavailable.
2. **Bind the claim to the intended CEO email.** The current claim is a high-entropy, single-use bearer code plus verified-email authentication. Once the authorized CEO email is provided, add an email binding to the private claim record before handing over a fresh code.
3. **Customer-facing URL selected:** `https://lifestylerivalmap.vercel.app/`. This verified production domain is already attached to the Lifestyle Vercel project. Project-level Vercel Authentication is now scoped to Preview deployments only; the production site is publicly reachable while Preview deployments remain protected. Supabase authentication, tenant membership checks and RLS continue to protect customer data. No custom domain was added or repointed.
4. **Add privileged Lifestyle project adapter to the Super Admin app.** At present, the Super Admin Vercel project has the Control Plane URL, publishable key and server-only Control Plane secret; it does not have a Lifestyle project secret. Until that separate credential is provisioned, the directory is a synchronized registry and cannot create/reissue customer workspaces from the Super Admin UI.
5. **Implement provisioning and claim administration UI.** Create workspace, issue/revoke/rotate claim, bind CEO email, and reflect provisioning failures as explicit connection states. These operations must run server-side and write audit events.
6. **Add dedicated-project provisioning** as a distinct, explicitly approved action. Shared workspace creation must not silently imply a dedicated database.

## Security boundaries

- Customer workspace data, roles, invitations and claim digests remain in the Lifestyle Supabase project.
- The Control Plane stores canonical organization identity and a mapping to the customer project's organization ID; it does not copy customer user identities into the platform Auth project.
- Never make a customer CEO a platform administrator. CEO authority is scoped to the customer organization.
- Never store or log raw claim codes, service keys, passwords or session tokens. Claim codes must not be placed in URLs or source control.
- All Control Plane administrative routes use the server-side platform-admin guard.
