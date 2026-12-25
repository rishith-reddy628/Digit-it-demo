import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { attachAssessmentQuestionSchema } from "@/validations/instructor";
import {
  addAssessmentQuestion,
  removeAssessmentQuestion,
} from "@/services/instructor-service";

export const runtime = "nodejs";

export async function POST(request, context) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const assessmentId = uuidSchema.parse(id);
    const body = await request.json().catch(() => null);
    const parsed = attachAssessmentQuestionSchema.parse(body || {});

    const row = await addAssessmentQuestion(
      supabase,
      user.id,
      assessmentId,
      parsed
    );
    return jsonOk(row, 201);
  } catch (error) {
    return handleApiError(
      error,
      "POST /api/instructor/assessments/[id]/questions"
    );
  }
}

export async function DELETE(request, context) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const assessmentId = uuidSchema.parse(id);
    const { searchParams } = new URL(request.url);
    const body = await request.json().catch(() => null);
    const questionId = uuidSchema.parse(
      searchParams.get("questionId") || body?.questionId
    );

    const removed = await removeAssessmentQuestion(
      supabase,
      user.id,
      assessmentId,
      questionId
    );
    return jsonOk(removed);
  } catch (error) {
    return handleApiError(
      error,
      "DELETE /api/instructor/assessments/[id]/questions"
    );
  }
}
