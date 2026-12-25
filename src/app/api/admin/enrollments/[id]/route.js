import { requireAdminApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { updateEnrollmentStatusSchema } from "@/validations/enrollments";
import { updateEnrollmentStatus } from "@/services/enrollment-service";

export const runtime = "nodejs";

export async function PATCH(request, context) {
  try {
    const { supabase, user, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const enrollmentId = uuidSchema.parse(id);
    const body = await request.json().catch(() => null);
    const parsed = updateEnrollmentStatusSchema.parse(body || {});

    const updated = await updateEnrollmentStatus(supabase, {
      actorId: user.id,
      enrollmentId,
      status: parsed.status,
    });

    return jsonOk(updated);
  } catch (error) {
    return handleApiError(error, "PATCH /api/admin/enrollments/[id]");
  }
}
