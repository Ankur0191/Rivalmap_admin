# Security model

## Trust boundaries

1. The Control Plane is a separate Supabase project.
2. Platform administrator identities are separate from customer organization identities.
3. Browser clients use only the Control Plane publishable key.
4. The Control Plane secret key is server-only and must never use a `NEXT_PUBLIC_` variable.
5. TIC and Lifestyle credentials will be separate server-side deployment secrets and used only by project adapters.

## Authorization

Protected routes call `requirePlatformAdmin()`. It verifies the cookie-backed identity with Supabase Auth claims, then checks the platform-admin registry and role assignments in the Control Plane database.

The Control Plane tables have RLS enabled and are not granted to `anon` or ordinary `authenticated` clients. Application access is server-mediated.

Do not trust user-editable user metadata for authorization. Do not accept role names, project refs or organization IDs from the browser without server-side authorization and validation.

## Audit

`admin_audit_events` is append-only at the database layer. Administrative mutations must write an event with actor, action, target, project, before/after state and request correlation ID.

## Session security

- Require MFA before production launch; the `mfa_required` flag is reserved for explicit enforcement once the enrollment/assurance flow is enabled.
- Configure a short, appropriate JWT lifetime for the Control Plane.
- Revoke sessions when an administrator is suspended.
- Re-check active administrator status on sensitive server operations.
- Never expose secret keys, passwords, raw tokens or sensitive user input in logs.

## Customer data

Platform-wide visibility is intended to be authorized and auditable. Do not disable customer-project RLS or grant customer users cross-organization access to achieve platform administration.
