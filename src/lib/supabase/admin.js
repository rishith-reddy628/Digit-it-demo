import { createClient } from "@supabase/supabase-js";
import { AppError } from "@/lib/errors";

export function hasAdminSecretKey() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY
  );
}

/**
 * Server-only Supabase Admin client using SUPABASE_SECRET_KEY.
 * Used exclusively inside trusted Route Handlers for Auth Admin API invitations.
 */
export function createAdminClient() {
  if (typeof window !== "undefined") {
    throw new Error(
      "createAdminClient() must only be called in a server-side environment."
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !supabaseSecretKey) {
    throw new AppError(
      "User invitations are not configured yet. Add SUPABASE_SECRET_KEY to .env.local on the server and restart the app.",
      503,
      "MISSING_SECRET_KEY"
    );
  }

  return createClient(supabaseUrl, supabaseSecretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
