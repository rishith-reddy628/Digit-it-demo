import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { updateQuestionSchema } from "@/validations/instructor";
import { deleteQuestion, updateQuestion } from "@/services/instructor-service";

export const runtime = "nodejs";

export async function PATCH(request, context) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const validId = uuidSchema.parse(id);
    const body = await request.json().catch(() => null);
    const parsed = updateQuestionSchema.parse(body || {});

    const updated = await updateQuestion(supabase, user.id, validId, parsed);
    return jsonOk(updated);
  } catch (error) {
    return handleApiError(error, "PATCH /api/instructor/questions/[id]");
  }
}

export async function DELETE(_request, context) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const validId = uuidSchema.parse(id);

    const removed = await deleteQuestion(supabase, user.id, validId);
    return jsonOk(removed);
  } catch (error) {
    return handleApiError(error, "DELETE /api/instructor/questions/[id]");
  }
}
