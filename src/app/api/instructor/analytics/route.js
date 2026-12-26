import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { getInstructorAnalytics } from "@/services/analytics-service";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const rawCourseId = searchParams.get("courseId");
    const rawAssessmentId = searchParams.get("assessmentId");

    const data = await getInstructorAnalytics(supabase, user.id, {
      courseId: rawCourseId ? uuidSchema.parse(rawCourseId) : undefined,
      assessmentId: rawAssessmentId
        ? uuidSchema.parse(rawAssessmentId)
        : undefined,
      topic: searchParams.get("topic") || "",
      fromDate: searchParams.get("fromDate") || "",
      toDate: searchParams.get("toDate") || "",
      category: searchParams.get("category") || "all",
    });

    return jsonOk(data);
  } catch (error) {
    return handleApiError(error, "GET /api/instructor/analytics");
  }
}
