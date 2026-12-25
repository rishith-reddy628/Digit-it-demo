import { requireAdminApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { getDashboardSummary } from "@/services/report-service";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { supabase, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const summary = await getDashboardSummary(supabase);
    return jsonOk(summary);
  } catch (error) {
    return handleApiError(error, "GET /api/admin/dashboard");
  }
}
