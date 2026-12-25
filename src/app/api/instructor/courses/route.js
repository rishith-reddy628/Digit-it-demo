import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { listInstructorCourses } from "@/services/instructor-service";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || "";
    const status = searchParams.get("status") || "all";

    const courses = await listInstructorCourses(supabase, user.id, {
      search,
      status,
    });
    return jsonOk({ items: courses });
  } catch (error) {
    return handleApiError(error, "GET /api/instructor/courses");
  }
}
