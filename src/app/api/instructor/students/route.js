import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { listInstructorStudents } from "@/services/instructor-service";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const rawCourseId = searchParams.get("courseId");
    const courseId = rawCourseId ? uuidSchema.parse(rawCourseId) : undefined;
    const status = searchParams.get("status") || "all";
    const search = searchParams.get("search") || "";
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(
      100,
      Math.max(1, Number(searchParams.get("pageSize") || 10))
    );

    const result = await listInstructorStudents(supabase, user.id, {
      courseId,
      status,
      search,
      page,
      pageSize,
    });
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error, "GET /api/instructor/students");
  }
}
