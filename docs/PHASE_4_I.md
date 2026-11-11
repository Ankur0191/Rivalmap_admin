# Phase 4(i) — Intelligence Foundation & Explorer

## Purpose

Phase 4(i) introduces a secure, read-only intelligence explorer for platform Super Admins. It provides a single place to inspect intelligence records across connected customer workspaces while leaving every customer database as its own source of truth.

## Delivered

- Added a server-only intelligence data service at src/lib/data/intelligence.ts.
- Resolved the Lifestyle Rivalmap project and its connected customer organisations through the Control Plane registry and platform_org_connections; the explorer does not trust organisation IDs supplied by the browser.
- Read the customer project's live pillar catalogue, workspace-level pillar enablement, intelligence items, source records and competitor names.
- Added the /intelligence explorer page, protected by the Super Admin and MFA-aware route guard.
- Added filters for organisation, pillar, category, record type, verification status and free-text search over titles, summaries and source references.
- Added server-side pagination, record counts and a pillar catalogue that includes pillars with no intelligence items.
- Categories and record types are discovered from the actual intelligence_items data. They are not hardcoded or normalised into a new parallel taxonomy.
- Added a read-only detail view at /intelligence/[recordId], including summary, why-it-matters, implication, recommended action, source URL, source type/trust level, publication date, competitor, geography, business line, confidence, verification status, raw metadata and record timestamps.
- The source and competitor lookups are constrained to the record page and are executed server-side.
- No schema migration was needed. No customer intelligence rows or Control Plane rows were changed.

## Data model and source of truth

The first adapter uses the existing Lifestyle Rivalmap database schema:

- public.pillars — canonical pillar definitions.
- public.workspace_pillars — per-organisation pillar enablement.
- public.intelligence_items — canonical intelligence records.
- public.intelligence_sources — source details, source type and trust level.
- public.competitors — linked competitor/entity names.
- public.organizations — customer workspace identity.

The explorer reads the existing shared intelligence_items shape. It does not create pillar-specific record tables or a second copy of customer intelligence in the Control Plane.

## Connected-project coverage

At implementation time, the Control Plane contains four connected Lifestyle customer workspaces: Aspire, CMATRIX, lalaland and Quintessentially. The TICRivalmap project is registered as active but does not yet have customer organisation connections in the Control Plane. No TIC customer schema or credentials were inferred, and no TIC records are read by this adapter.

The current Lifestyle public.pillars catalogue has **11 active first-class pillars**, not 9. The catalogue is read dynamically rather than hardcoding a pillar count. On 11 November 2026, the 11 definitions were:

1. Business Intelligence
2. Financial Intelligence
3. M&A Intelligence
4. Strategic Movement
5. Governance Intelligence
6. Commercial Feedback
7. Digital & Social Intelligence
8. Business & Client Intelligence
9. Threat Intelligence
10. Corporate Intelligence
11. Consumer Sentiment

Executive Reports is documented in the customer schema as a cross-pillar synthesis feature, not a first-class data pillar.

The same live read-only check found 42 intelligence records in Aspire and zero in each of CMATRIX, lalaland and Quintessentially. Category and item-type filter choices are derived from the connected workspaces' actual records.

## Security boundaries

- Both the Control Plane and Lifestyle service credentials are server-only.
- The page and record detail page call requireSuperAdmin() before reading customer intelligence. That guard also enforces the platform administrator's required MFA assurance level.
- The adapter resolves the connected project and remote organisation IDs from the Control Plane. Client-supplied IDs are only accepted as filters after they are checked against this allowlist.
- Every intelligence query is scoped to connected remote organisation IDs.
- Record detail lookup is scoped to those same connected organisation IDs, preventing arbitrary UUID lookup outside the mapped customer workspaces.
- No browser-side Supabase client or service credential is used for intelligence access.
- This phase is read-only: no insert, update, delete, verification, archive, restore or publication operation exists.

## Explicit boundaries / next releases

- Phase 4(i) currently supports the connected Lifestyle project only. Other product projects need their own server-side, schema-specific adapters and Control Plane workspace mappings before appearing.
- Pillar and category definitions are read-only in this phase. Category values are the current stored values; no recategorisation or taxonomy migration is performed.
- Phase 4(ii) adds controlled manual/bulk intelligence injection.
- Phase 4(iii) adds editing and record lifecycle management.
- Phase 4(iv) adds governance, quality controls, broader role permissions, audit history and rollback workflows.
- Editorial verification and customer publication decisions remain in Phase 5.

## Verification checklist

- [x] Vercel preview deployment for the final branch commit reached READY.
- [x] Next.js production build compiled successfully and its TypeScript validation completed.
- [x] The preview routes resolve through the existing unauthenticated redirect to the administrator sign-in page.
- [ ] A GitHub Actions lint run was not available in the connector status response; run npm run lint in CI before production promotion.
- [ ] Complete authenticated Super Admin browser acceptance for the 11 configured pillars, filters, pagination and a live Aspire record detail.
- [ ] Verify a non-Super Admin cannot read intelligence through either route.
- [ ] Confirm no write query or customer data mutation occurs during authenticated explorer usage.
