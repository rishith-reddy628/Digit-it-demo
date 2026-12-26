import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { reviewQuestionSchema } from "@/validations/ai";
import { reviewQuestion } from "@/services/ai-question-service";

export const runtime = "nodejs";

export async function POST(request, context) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const questionId = uuidSchema.parse(id);
    const body = await request.json().catch(() => null);
    const parsed = reviewQuestionSchema.parse(body || {});

    const updated = await reviewQuestion(supabase, user.id, questionId, parsed);
    return jsonOk(updated);
  } catch (error) {
    return handleApiError(error, "POST /api/instructor/questions/[id]/review");
  }
}
