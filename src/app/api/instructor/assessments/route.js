import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import {
  createAssessmentSchema,
  listAssessmentsQuerySchema,
} from "@/validations/instructor";
import {
  createAssessment,
  listAssessments,
} from "@/services/instructor-service";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const query = listAssessmentsQuerySchema.parse({
      courseId: searchParams.get("courseId") || undefined,
      status: searchParams.get("status") || "all",
      search: searchParams.get("search") || "",
      page: searchParams.get("page") || 1,
      pageSize: searchParams.get("pageSize") || 10,
    });

    const result = await listAssessments(supabase, user.id, query);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error, "GET /api/instructor/assessments");
  }
}

export async function POST(request) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const body = await request.json().catch(() => null);
    const parsed = createAssessmentSchema.parse(body || {});

    const assessment = await createAssessment(supabase, user.id, parsed);
    return jsonOk(assessment, 201);
  } catch (error) {
    return handleApiError(error, "POST /api/instructor/assessments");
  }
}
