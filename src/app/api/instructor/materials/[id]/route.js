import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import {
  deleteMaterial,
  getMaterialSignedUrl,
} from "@/services/instructor-service";

export const runtime = "nodejs";

export async function GET(request, context) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const validId = uuidSchema.parse(id);
    const { searchParams } = new URL(request.url);
    const download = searchParams.get("download") === "1";

    const data = await getMaterialSignedUrl(supabase, user.id, validId, {
      download,
    });
    return jsonOk(data);
  } catch (error) {
    return handleApiError(error, "GET /api/instructor/materials/[id]");
  }
}

export async function DELETE(_request, context) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const validId = uuidSchema.parse(id);

    const removed = await deleteMaterial(supabase, user.id, validId);
    return jsonOk(removed);
  } catch (error) {
    return handleApiError(error, "DELETE /api/instructor/materials/[id]");
  }
}
