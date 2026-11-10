import "server-only";

import { createClient } from "@supabase/supabase-js";

export function hasLifestyleAdminConfiguration(): boolean {
  return Boolean(
    process.env.LIFESTYLE_SUPABASE_URL &&
    process.env.LIFESTYLE_SUPABASE_SECRET_KEY
  );
}

export function createLifestyleAdminClient() {
  const url = process.env.LIFESTYLE_SUPABASE_URL;
  const secret = process.env.LIFESTYLE_SUPABASE_SECRET_KEY;

  if (!url || !secret) {
    throw new Error(
      "Lifestyle provisioning is not configured. Add the server-only LIFESTYLE_SUPABASE_SECRET_KEY environment variable."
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
