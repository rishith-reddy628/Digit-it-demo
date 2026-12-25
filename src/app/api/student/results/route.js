import { requireStudentApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { listStudentResults } from "@/services/student-service";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { supabase, user, errorResponse } = await requireStudentApi();
    if (errorResponse) return errorResponse;

    const items = await listStudentResults(supabase, user.id);
    return jsonOk({ items });
  } catch (error) {
    return handleApiError(error, "GET /api/student/results");
  }
}
