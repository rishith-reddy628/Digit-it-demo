import { requireAdminApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { getReportsData } from "@/services/report-service";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { supabase, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || "";
    const status = searchParams.get("status") || "all";

    const data = await getReportsData(supabase, { search, status });
    return jsonOk(data);
  } catch (error) {
    return handleApiError(error, "GET /api/admin/reports");
  }
}
