import { requireStudentApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { listStudentAssessments } from "@/services/student-service";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { supabase, user, errorResponse } = await requireStudentApi();
    if (errorResponse) return errorResponse;

    const data = await listStudentAssessments(supabase, user.id);
    return jsonOk(data);
  } catch (error) {
    return handleApiError(error, "GET /api/student/assessments");
  }
}
