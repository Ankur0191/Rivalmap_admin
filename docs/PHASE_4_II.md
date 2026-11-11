# Phase 4(ii) — Manual and Bulk Intelligence Injection

## Status

Implementation is on the unmerged `phase-4-suite` branch. The production Admin portal is intentionally unchanged. Vercel preview deployments are disabled for the Admin and Lifestyle projects until Phase 4(iv) is complete and the coordinated Phase 4 release is approved.

## Delivered in this phase

- A protected `/intelligence/inject` route, accessible from the Intelligence Explorer.
- Manual one-record entry and JSON/CSV bulk import.
- Workspace selection limited to customer organisations whose Lifestyle project connection is marked `connected` in the Control Plane.
- Pillar choices are limited to active pillars enabled for the selected customer workspace.
- Competitor and existing-source references are resolved only within the selected customer organisation.
- Bulk upload accepts JSON arrays, JSON objects with a `records` array, and CSV with a header row. File uploads and server-side import payloads are capped at 2 MB; a batch is capped at 500 records.
- Server-side validation covers required title, field lengths, severity, record type, confidence, dates, source URL/type/trust, workspace-scoped competitor/source IDs and metadata size.
- Generated idempotency keys are computed server-side from normalized title, type, category, event date and source identity. Clients cannot choose a record key.
- Validation and duplicate preview do not write data. The user must explicitly choose Import after preview. Duplicate keys are surfaced as skip warnings, not silent updates.
- Existing record keys are counted and skipped; no existing intelligence item is updated.
- Imported records are always `unverified`. The import interface does not expose an editorial verification control.
- New sources created by this route start with monitoring disabled. Existing sources can be linked without creating a duplicate source.
- Each committed batch creates an `ingestion_runs` ledger row, normalized intelligence items and evidence rows in one database transaction.
- The Control Plane receives an administrator audit event after a successful customer import. The customer ingestion ledger independently records the platform actor ID/email and batch details.

## Database implementation

Lifestyle migration:
`20261111103000_platform_super_admin_manual_intelligence_import`

Follow-up fix:
`20261111104500_fix_platform_import_source_count`

Both migration files are committed to the Lifestyle repository branch `phase-4-suite-platform-import`; both have been applied to the connected Lifestyle database.

RPC:
`public.platform_import_intelligence_batch(uuid, uuid, jsonb, text, text)`

Security:
- SECURITY INVOKER (not SECURITY DEFINER).
- EXECUTE revoked from PUBLIC, anon and authenticated.
- EXECUTE granted only to `service_role`.
- Platform service credentials remain server-only.
- The function validates the target workspace and pillar, and validates all rows before writing.
- The RPC never writes platform-admin user IDs into Lifestyle Auth foreign-key columns; the actor is recorded as text metadata because the Control Plane and Lifestyle Auth directories are separate.

## Verification performed

- Migration history confirms both migration records.
- Function privilege check confirms anon/authenticated cannot execute and service_role can.
- Transaction smoke test created one synthetic item/source/evidence/run then explicitly rolled back the whole transaction.
- A post-rollback query confirmed zero test item, source, evidence or ingestion-run rows remained.
- GitHub Actions CI run 42998339443 passed install, lint, TypeScript typecheck and production build.
- Follow-up database checks confirmed zero synthetic item, source, evidence and ingestion-run rows remain.
- No real customer intelligence record or membership was created, updated or deleted as part of implementation.

## Important operational boundary

No import has been run against real customer data. The database RPC is available, but the new UI remains on the unmerged feature branch. Authenticated browser acceptance still needs to be performed after the full Phase 4 suite is assembled. Vercel deploys must remain paused until 4(iv) has been completed.
