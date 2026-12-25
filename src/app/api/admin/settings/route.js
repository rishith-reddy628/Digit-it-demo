import { requireAdminApi } from "@/lib/auth";
import { hasAdminSecretKey } from "@/lib/supabase/admin";
import { handleApiError, jsonOk } from "@/lib/errors";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { profile, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    return jsonOk({
      profile,
      integrations: {
        supabaseUrlConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
        publishableKeyConfigured: Boolean(
          process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
        ),
        secretKeyConfigured: hasAdminSecretKey(),
        siteUrlConfigured: Boolean(process.env.NEXT_PUBLIC_SITE_URL),
      },
    });
  } catch (error) {
    return handleApiError(error, "GET /api/admin/settings");
  }
}
