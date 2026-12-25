import { requireAdminApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { assignInstructorSchema } from "@/validations/courses";
import {
  assignInstructor,
  removeInstructorAssignment,
} from "@/services/course-service";

export const runtime = "nodejs";

export async function POST(request, context) {
  try {
    const { supabase, user, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const courseId = uuidSchema.parse(id);
    const body = await request.json().catch(() => null);
    const parsed = assignInstructorSchema.parse(body || {});

    const assignment = await assignInstructor(supabase, {
      actorId: user.id,
      courseId,
      instructorId: parsed.instructorId,
    });

    return jsonOk(assignment, 201);
  } catch (error) {
    return handleApiError(error, "POST /api/admin/courses/[id]/instructors");
  }
}

export async function DELETE(request, context) {
  try {
    const { supabase, user, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const courseId = uuidSchema.parse(id);
    const { searchParams } = new URL(request.url);
    const body = await request.json().catch(() => null);
    const instructorId = uuidSchema.parse(
      searchParams.get("instructorId") || body?.instructorId
    );

    const removed = await removeInstructorAssignment(supabase, {
      actorId: user.id,
      courseId,
      instructorId,
    });

    return jsonOk(removed);
  } catch (error) {
    return handleApiError(error, "DELETE /api/admin/courses/[id]/instructors");
  }
}
