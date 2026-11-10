# Rivalmap Super Admin architecture

## Control Plane

A dedicated Supabase project stores platform administrators, roles, project registry, canonical organizations, project-to-organization mappings and administrative audit history.

## Product databases

TICRivalmap and Lifestyle Rivalmap remain independent source-of-truth databases. Each is integrated through a server-only adapter. Their native data models are not forced into a shared schema.

## Canonical identity mapping

- `platform_projects` identifies each Supabase project.
- `platform_organizations` identifies an organization globally.
- `platform_org_connections` maps a global organization to its project-local organization record. The Control Plane stores the canonical directory and connection metadata; customer membership and CEO identity stay in the customer project.
- User identities are namespaced by project because Supabase Auth UUIDs are project-specific.

## Application layers

- `src/app`: Next.js routes and layouts.
- `src/components`: reusable Material UI components.
- `src/lib/auth`: platform-admin authorization.
- `src/lib/supabase`: server and privileged clients.
- `src/lib/data`: server-side Control Plane queries.
- `src/server/adapters`: project-specific adapters added in Phase 2.
- `packages/analytics-sdk`: customer instrumentation added in Phase 6.

## Phase boundaries

Phase 1 establishes the secure shell and Control Plane schema. Phase 2 synchronizes canonical organizations, maps customer workspaces and supports one-time CEO claims. Privileged customer-project provisioning adapters are server-only and require separate per-project credentials. Intelligence inspection is Phase 4. Editorial workflows are Phase 5. First-party analytics is Phase 6.
