import { requireAdminApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { updateCourseSchema } from "@/validations/courses";
import { getCourseById, updateCourse } from "@/services/course-service";

export const runtime = "nodejs";

export async function GET(_request, context) {
  try {
    const { supabase, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const validId = uuidSchema.parse(id);

    const course = await getCourseById(supabase, validId);
    return jsonOk(course);
  } catch (error) {
    return handleApiError(error, "GET /api/admin/courses/[id]");
  }
}

export async function PATCH(request, context) {
  try {
    const { supabase, user, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const validId = uuidSchema.parse(id);
    const body = await request.json().catch(() => null);
    const parsed = updateCourseSchema.parse(body || {});

    const updated = await updateCourse(supabase, {
      actorId: user.id,
      id: validId,
      ...parsed,
    });

    return jsonOk(updated);
  } catch (error) {
    return handleApiError(error, "PATCH /api/admin/courses/[id]");
  }
}
