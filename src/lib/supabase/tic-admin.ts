import "server-only";

import { createClient } from "@supabase/supabase-js";

export function hasTICAdminConfiguration(): boolean {
  return Boolean(
    process.env.TIC_SUPABASE_URL &&
    process.env.TIC_SUPABASE_SERVICE_ROLE_KEY
  );
}

export function createTICAdminClient() {
  const url = process.env.TIC_SUPABASE_URL;
  const secret = process.env.TIC_SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !secret) {
    throw new Error(
      "TIC editorial access is not configured. Add the server-only TIC_SUPABASE_SERVICE_ROLE_KEY environment variable."
    );
  }

  return createClient(url, secret, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
}
