# Rivalmap Super Admin

Central control plane for administering Rivalmap products, organizations, intelligence workflows, editorial review, and product analytics.

## Phase 1 status

This repository contains the Phase 1 application foundation. The dedicated Control Plane Supabase project is intentionally not provisioned yet: project creation requires selecting the Supabase organization that should own it.

## Stack

- Next.js App Router + TypeScript
- Material UI
- Supabase Auth with `@supabase/ssr`
- Server-only project adapters

## Local setup

1. Copy `.env.example` to `.env.local`.
2. Fill in the Control Plane Supabase URL and publishable key.
3. Install dependencies with `npm install`.
4. Run `npm run dev`.

The app fails closed when the Control Plane environment variables are absent. No customer project credentials belong in browser-exposed environment variables.

See `docs/` for architecture and security notes.
