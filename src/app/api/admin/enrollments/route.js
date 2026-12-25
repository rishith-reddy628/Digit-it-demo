import { requireAdminApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import {
  createEnrollmentSchema,
  listEnrollmentsQuerySchema,
} from "@/validations/enrollments";
import {
  enrollStudent,
  listEnrollments,
} from "@/services/enrollment-service";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { supabase, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const query = listEnrollmentsQuerySchema.parse({
      courseId: searchParams.get("courseId") || undefined,
      studentId: searchParams.get("studentId") || undefined,
      status: searchParams.get("status") || "all",
      search: searchParams.get("search") || "",
      page: searchParams.get("page") || 1,
      pageSize: searchParams.get("pageSize") || 10,
    });

    const result = await listEnrollments(supabase, query);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error, "GET /api/admin/enrollments");
  }
}

export async function POST(request) {
  try {
    const { supabase, user, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const body = await request.json().catch(() => null);
    const parsed = createEnrollmentSchema.parse(body || {});

    const enrollment = await enrollStudent(supabase, {
      actorId: user.id,
      courseId: parsed.courseId,
      studentId: parsed.studentId,
    });

    return jsonOk(enrollment, 201);
  } catch (error) {
    return handleApiError(error, "POST /api/admin/enrollments");
  }
}
