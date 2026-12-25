import { requireStudentApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";

export const runtime = "nodejs";

export async function POST(_request, context) {
  try {
    const { supabase, errorResponse } = await requireStudentApi();
    if (errorResponse) return errorResponse;

    const { attemptId } = await context.params;
    const validAttemptId = uuidSchema.parse(attemptId);

    const { data, error } = await supabase.rpc("submit_attempt", {
      p_attempt_id: validAttemptId,
    });

    if (error) throw error;
    return jsonOk(data);
  } catch (error) {
    return handleApiError(
      error,
      "POST /api/student/attempts/[attemptId]/submit"
    );
  }
}
