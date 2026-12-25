import { requireAdminApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { updateUserSchema } from "@/validations/users";
import { getUserById, updateUser } from "@/services/user-service";

export const runtime = "nodejs";

export async function GET(_request, context) {
  try {
    const { supabase, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const validId = uuidSchema.parse(id);

    const instructor = await getUserById(supabase, validId, "instructor");
    return jsonOk(instructor);
  } catch (error) {
    return handleApiError(error, "GET /api/admin/instructors/[id]");
  }
}

export async function PATCH(request, context) {
  try {
    const { supabase, user, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const validId = uuidSchema.parse(id);
    const body = await request.json().catch(() => null);
    const parsed = updateUserSchema.parse(body || {});

    const updated = await updateUser(supabase, {
      actorId: user.id,
      id: validId,
      expectedRole: "instructor",
      fullName: parsed.fullName,
    });

    return jsonOk(updated);
  } catch (error) {
    return handleApiError(error, "PATCH /api/admin/instructors/[id]");
  }
}
