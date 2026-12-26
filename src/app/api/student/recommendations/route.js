import { requireStudentApi } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/errors";
import { checkRateLimit } from "@/lib/rate-limit";
import { getStudentRecommendations } from "@/services/recommendation-service";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { supabase, user, errorResponse } = await requireStudentApi();
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const withAi = searchParams.get("ai") === "1";

    if (withAi) {
      const rl = checkRateLimit(`ai-rec:${user.id}`, {
        limit: 4,
        windowMs: 60_000,
      });
      if (!rl.allowed) {
        return jsonError(
          `Please wait ${rl.retryAfterSeconds}s before requesting new AI study guidance.`,
          429
        );
      }
    }

    const data = await getStudentRecommendations(supabase, user.id, { withAi });
    return jsonOk(data);
  } catch (error) {
    return handleApiError(error, "GET /api/student/recommendations");
  }
}
