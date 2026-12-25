import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import {
  createMaterialSchema,
  listMaterialsQuerySchema,
} from "@/validations/instructor";
import { listMaterials, uploadMaterial } from "@/services/instructor-service";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const query = listMaterialsQuerySchema.parse({
      courseId: searchParams.get("courseId") || undefined,
      topic: searchParams.get("topic") || "",
      search: searchParams.get("search") || "",
      page: searchParams.get("page") || 1,
      pageSize: searchParams.get("pageSize") || 10,
    });

    const result = await listMaterials(supabase, user.id, query);
    return jsonOk(result);
  } catch (error) {
    return handleApiError(error, "GET /api/instructor/materials");
  }
}

export async function POST(request) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const formData = await request.formData();
    const parsed = createMaterialSchema.parse({
      courseId: formData.get("courseId") || "",
      title: formData.get("title") || "",
      description: formData.get("description") || "",
      topic: formData.get("topic") || "",
    });
    const file = formData.get("file");

    const material = await uploadMaterial(supabase, user.id, {
      ...parsed,
      file,
    });

    return jsonOk(material, 201);
  } catch (error) {
    return handleApiError(error, "POST /api/instructor/materials");
  }
}
