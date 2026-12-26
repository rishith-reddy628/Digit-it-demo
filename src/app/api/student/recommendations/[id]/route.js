import { requireStudentApi } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { updateRecommendationStatusSchema } from "@/validations/ai";

export const runtime = "nodejs";

export async function PATCH(request, context) {
  try {
    const { supabase, user, errorResponse } = await requireStudentApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const recId = uuidSchema.parse(id);
    const body = await request.json().catch(() => null);
    const parsed = updateRecommendationStatusSchema.parse(body || {});

    const { data, error } = await supabase
      .from("student_recommendations")
      .update({ status: parsed.status })
      .eq("id", recId)
      .eq("student_id", user.id)
      .select("id, status, updated_at")
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return jsonError("Recommendation not found.", 404);
    }

    return jsonOk(data);
  } catch (error) {
    return handleApiError(error, "PATCH /api/student/recommendations/[id]");
  }
}
