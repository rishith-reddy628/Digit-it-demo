import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/errors";
import { checkRateLimit } from "@/lib/rate-limit";
import { uuidSchema } from "@/validations/common";
import { regenerateSingleQuestion } from "@/services/ai-question-service";

export const runtime = "nodejs";

export async function POST(_request, context) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const rl = checkRateLimit(`ai-regen:${user.id}`, {
      limit: 10,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return jsonError(
        `Too many regeneration requests. Please retry in ${rl.retryAfterSeconds}s.`,
        429
      );
    }

    const { id } = await context.params;
    const questionId = uuidSchema.parse(id);

    const updated = await regenerateSingleQuestion(supabase, user.id, questionId);
    return jsonOk(updated);
  } catch (error) {
    return handleApiError(
      error,
      "POST /api/instructor/questions/[id]/regenerate"
    );
  }
}
