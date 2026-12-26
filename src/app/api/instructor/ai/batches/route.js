import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { listAiGenerationBatches } from "@/services/ai-question-service";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const rawCourseId = searchParams.get("courseId");
    const courseId = rawCourseId ? uuidSchema.parse(rawCourseId) : undefined;

    const items = await listAiGenerationBatches(supabase, user.id, { courseId });
    return jsonOk({ items });
  } catch (error) {
    return handleApiError(error, "GET /api/instructor/ai/batches");
  }
}
