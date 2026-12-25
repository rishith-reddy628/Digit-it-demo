import { requireAdminApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { updateUserStatusSchema } from "@/validations/users";
import { updateUserStatus } from "@/services/user-service";

export const runtime = "nodejs";

export async function PATCH(request, context) {
  try {
    const { supabase, user, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const validId = uuidSchema.parse(id);
    const body = await request.json().catch(() => null);
    const parsed = updateUserStatusSchema.parse(body || {});

    const updated = await updateUserStatus(supabase, {
      actorId: user.id,
      id: validId,
      expectedRole: "instructor",
      status: parsed.status,
    });

    return jsonOk(updated);
  } catch (error) {
    return handleApiError(error, "PATCH /api/admin/instructors/[id]/status");
  }
}
