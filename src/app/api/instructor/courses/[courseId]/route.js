import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { getInstructorCourseDetails } from "@/services/instructor-service";

export const runtime = "nodejs";

export async function GET(_request, context) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { courseId } = await context.params;
    const validId = uuidSchema.parse(courseId);

    const course = await getInstructorCourseDetails(supabase, user.id, validId);
    return jsonOk(course);
  } catch (error) {
    return handleApiError(error, "GET /api/instructor/courses/[courseId]");
  }
}
