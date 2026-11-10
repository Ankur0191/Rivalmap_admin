# Environment configuration

## Control Plane application

| Variable | Browser exposed | Purpose |
|---|---:|---|
| NEXT_PUBLIC_SUPABASE_URL | Yes | Control Plane Auth/API URL |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Yes | Control Plane publishable key |
| SUPABASE_SECRET_KEY | No | Server-only privileged operations |

## Later project adapter configuration

Use separate server-only environment variables for each customer project. Do not store credentials in the Control Plane database or Git.

Suggested future names:

- RIVALMAP_TIC_SUPABASE_URL
- RIVALMAP_TIC_SUPABASE_PUBLISHABLE_KEY
- RIVALMAP_TIC_SUPABASE_SECRET_KEY
- RIVALMAP_LIFESTYLE_SUPABASE_URL
- RIVALMAP_LIFESTYLE_SUPABASE_PUBLISHABLE_KEY
- RIVALMAP_LIFESTYLE_SUPABASE_SECRET_KEY

These are future conventions, not required Phase 1 settings.

## Secret handling

- Never commit `.env.local`.
- Never prefix a secret key with `NEXT_PUBLIC_`.
- Store deployment secrets in Vercel environment variables.
- Rotate any key that has been exposed in source control or logs.
