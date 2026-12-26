import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { bulkApproveQuestionsSchema } from "@/validations/ai";
import { bulkApproveQuestions } from "@/services/ai-question-service";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const body = await request.json().catch(() => null);
    const parsed = bulkApproveQuestionsSchema.parse(body || {});

    const result = await bulkApproveQuestions(
      supabase,
      user.id,
      parsed.questionIds
    );
    return jsonOk(result);
  } catch (error) {
    return handleApiError(
      error,
      "POST /api/instructor/questions/bulk-approve"
    );
  }
}
