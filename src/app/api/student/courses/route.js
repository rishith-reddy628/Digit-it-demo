import { requireStudentApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { listStudentCourses } from "@/services/student-service";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { supabase, user, errorResponse } = await requireStudentApi();
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || "";
    const courses = await listStudentCourses(supabase, user.id, { search });
    return jsonOk({ items: courses });
  } catch (error) {
    return handleApiError(error, "GET /api/student/courses");
  }
}
