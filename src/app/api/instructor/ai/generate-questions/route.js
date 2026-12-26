import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/errors";
import { checkRateLimit } from "@/lib/rate-limit";
import { generateQuestionsRequestSchema } from "@/validations/ai";
import { generateAiQuestions } from "@/services/ai-question-service";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const rl = checkRateLimit(`ai-gen:${user.id}`, {
      limit: 6,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return jsonError(
        `Too many AI generation requests. Please retry in ${rl.retryAfterSeconds}s.`,
        429
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = generateQuestionsRequestSchema.parse(body || {});

    const result = await generateAiQuestions(supabase, user.id, parsed);
    return jsonOk(result, 201);
  } catch (error) {
    return handleApiError(error, "POST /api/instructor/ai/generate-questions");
  }
}
