import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { getInstructorDashboard } from "@/services/instructor-service";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const data = await getInstructorDashboard(supabase, user.id);
    return jsonOk(data);
  } catch (error) {
    return handleApiError(error, "GET /api/instructor/dashboard");
  }
}
