import { requireStudentApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { listStudentMaterials } from "@/services/student-service";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { supabase, user, errorResponse } = await requireStudentApi();
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const rawCourseId = searchParams.get("courseId");
    const courseId = rawCourseId ? uuidSchema.parse(rawCourseId) : undefined;
    const topic = searchParams.get("topic") || "";
    const search = searchParams.get("search") || "";

    const items = await listStudentMaterials(supabase, user.id, {
      courseId,
      topic,
      search,
    });
    return jsonOk({ items });
  } catch (error) {
    return handleApiError(error, "GET /api/student/materials");
  }
}
