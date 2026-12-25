import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { publishAssessment } from "@/services/instructor-service";

export const runtime = "nodejs";

export async function POST(_request, context) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const assessmentId = uuidSchema.parse(id);

    const published = await publishAssessment(supabase, user.id, assessmentId);
    return jsonOk(published);
  } catch (error) {
    return handleApiError(
      error,
      "POST /api/instructor/assessments/[id]/publish"
    );
  }
}
