import { requireStudentApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { saveAttemptAnswerSchema } from "@/validations/student";

export const runtime = "nodejs";

export async function PUT(request, context) {
  try {
    const { supabase, errorResponse } = await requireStudentApi();
    if (errorResponse) return errorResponse;

    const { attemptId } = await context.params;
    const validAttemptId = uuidSchema.parse(attemptId);
    const body = await request.json().catch(() => null);
    const parsed = saveAttemptAnswerSchema.parse(body || {});

    const { data, error } = await supabase.rpc("save_attempt_answer", {
      p_attempt_id: validAttemptId,
      p_question_id: parsed.questionId,
      p_selected_option: parsed.selectedOption ?? null,
      p_is_marked_for_review: parsed.isMarkedForReview ?? false,
    });

    if (error) throw error;
    return jsonOk(data);
  } catch (error) {
    return handleApiError(
      error,
      "PUT /api/student/attempts/[attemptId]/answers"
    );
  }
}
