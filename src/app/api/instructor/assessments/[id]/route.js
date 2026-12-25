import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { updateAssessmentSchema } from "@/validations/instructor";
import {
  getAssessmentById,
  updateAssessment,
} from "@/services/instructor-service";

export const runtime = "nodejs";

export async function GET(_request, context) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const validId = uuidSchema.parse(id);

    const assessment = await getAssessmentById(supabase, user.id, validId);
    return jsonOk(assessment);
  } catch (error) {
    return handleApiError(error, "GET /api/instructor/assessments/[id]");
  }
}

export async function PATCH(request, context) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const validId = uuidSchema.parse(id);
    const body = await request.json().catch(() => null);
    const parsed = updateAssessmentSchema.parse(body || {});

    const updated = await updateAssessment(supabase, user.id, validId, parsed);
    return jsonOk(updated);
  } catch (error) {
    return handleApiError(error, "PATCH /api/instructor/assessments/[id]");
  }
}
