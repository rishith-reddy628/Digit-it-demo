import { requireAdminApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import {
  createCourseSchema,
  listCoursesQuerySchema,
} from "@/validations/courses";
import { createCourse, listCourses } from "@/services/course-service";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { supabase, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const query = listCoursesQuerySchema.parse({
      search: searchParams.get("search") || "",
      status: searchParams.get("status") || "all",
      page: searchParams.get("page") || 1,
      pageSize: searchParams.get("pageSize") || 10,
    });

    const result = await listCourses(supabase, query);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error, "GET /api/admin/courses");
  }
}

export async function POST(request) {
  try {
    const { supabase, user, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const body = await request.json().catch(() => null);
    const parsed = createCourseSchema.parse(body || {});

    const course = await createCourse(supabase, {
      actorId: user.id,
      ...parsed,
    });

    return jsonOk(course, 201);
  } catch (error) {
    return handleApiError(error, "POST /api/admin/courses");
  }
}
