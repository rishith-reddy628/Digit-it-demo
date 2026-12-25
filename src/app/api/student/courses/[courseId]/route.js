import { requireStudentApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { getStudentCourseDetails } from "@/services/student-service";

export const runtime = "nodejs";

export async function GET(_request, context) {
  try {
    const { supabase, user, errorResponse } = await requireStudentApi();
    if (errorResponse) return errorResponse;

    const { courseId } = await context.params;
    const validId = uuidSchema.parse(courseId);
    const course = await getStudentCourseDetails(supabase, user.id, validId);
    return jsonOk(course);
  } catch (error) {
    return handleApiError(error, "GET /api/student/courses/[courseId]");
  }
}
