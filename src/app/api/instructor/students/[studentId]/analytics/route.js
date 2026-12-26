import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { getInstructorStudentDetail } from "@/services/analytics-service";

export const runtime = "nodejs";

export async function GET(_request, context) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { studentId } = await context.params;
    const validId = uuidSchema.parse(studentId);

    const data = await getInstructorStudentDetail(supabase, user.id, validId);
    return jsonOk(data);
  } catch (error) {
    return handleApiError(
      error,
      "GET /api/instructor/students/[studentId]/analytics"
    );
  }
}
