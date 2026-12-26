import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import {
  createQuestionSchema,
  listQuestionsQuerySchema,
} from "@/validations/instructor";
import { createQuestion, listQuestions } from "@/services/instructor-service";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const query = listQuestionsQuerySchema.parse({
      courseId: searchParams.get("courseId") || undefined,
      topic: searchParams.get("topic") || "",
      difficulty: searchParams.get("difficulty") || "all",
      status: searchParams.get("status") || "all",
      reviewStatus: searchParams.get("reviewStatus") || "all",
      sourceType: searchParams.get("sourceType") || "all",
      search: searchParams.get("search") || "",
      page: searchParams.get("page") || 1,
      pageSize: searchParams.get("pageSize") || 10,
    });

    const result = await listQuestions(supabase, user.id, query);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error, "GET /api/instructor/questions");
  }
}

export async function POST(request) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const body = await request.json().catch(() => null);
    const parsed = createQuestionSchema.parse(body || {});

    const question = await createQuestion(supabase, user.id, parsed);
    return jsonOk(question, 201);
  } catch (error) {
    return handleApiError(error, "POST /api/instructor/questions");
  }
}
