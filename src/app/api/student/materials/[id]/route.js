import { requireStudentApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { uuidSchema } from "@/validations/common";
import { getStudentMaterialSignedUrl } from "@/services/student-service";

export const runtime = "nodejs";

export async function GET(request, context) {
  try {
    const { supabase, user, errorResponse } = await requireStudentApi();
    if (errorResponse) return errorResponse;

    const { id } = await context.params;
    const validId = uuidSchema.parse(id);
    const { searchParams } = new URL(request.url);
    const download = searchParams.get("download") === "1";

    const data = await getStudentMaterialSignedUrl(supabase, user.id, validId, {
      download,
    });
    return jsonOk(data);
  } catch (error) {
    return handleApiError(error, "GET /api/student/materials/[id]");
  }
}
