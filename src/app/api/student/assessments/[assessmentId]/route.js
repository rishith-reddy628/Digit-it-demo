import { requireStudentApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { getAssessmentInstructions } from "@/services/student-service";

export const runtime = "nodejs";

export async function GET(_request, context) {
  try {
    const { supabase, user, errorResponse } = await requireStudentApi();
    if (errorResponse) return errorResponse;

    const { assessmentId } = await context.params;
    const validId = uuidSchema.parse(assessmentId);

    const data = await getAssessmentInstructions(supabase, user.id, validId);
    return jsonOk(data);
  } catch (error) {
    return handleApiError(error, "GET /api/student/assessments/[assessmentId]");
  }
}
