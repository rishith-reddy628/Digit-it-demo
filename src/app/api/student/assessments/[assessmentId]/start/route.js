import { requireStudentApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";

export const runtime = "nodejs";

export async function POST(_request, context) {
  try {
    const { supabase, errorResponse } = await requireStudentApi();
    if (errorResponse) return errorResponse;

    const { assessmentId } = await context.params;
    const validId = uuidSchema.parse(assessmentId);

    const { data, error } = await supabase.rpc("start_or_resume_attempt", {
      p_assessment_id: validId,
    });

    if (error) throw error;
    return jsonOk(data, data?.resumed ? 200 : 201);
  } catch (error) {
    return handleApiError(
      error,
      "POST /api/student/assessments/[assessmentId]/start"
    );
  }
}
