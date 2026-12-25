import { createClient } from "@/lib/supabase/server";
import { handleApiError, jsonOk } from "@/lib/errors";

export const runtime = "nodejs";

export async function POST() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
    return jsonOk({ signedOut: true });
  } catch (error) {
    return handleApiError(error, "POST /api/auth/logout");
  }
}
