import { requireInstructorApi, PROFILE_SELECT } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { updateInstructorProfileSchema } from "@/validations/instructor";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { profile, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;
    return jsonOk(profile);
  } catch (error) {
    return handleApiError(error, "GET /api/instructor/profile");
  }
}

export async function PATCH(request) {
  try {
    const { supabase, user, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const body = await request.json().catch(() => null);
    const parsed = updateInstructorProfileSchema.parse(body || {});

    const { data: updated, error } = await supabase
      .from("profiles")
      .update({ full_name: parsed.fullName })
      .eq("id", user.id)
      .select(PROFILE_SELECT)
      .single();

    if (error) throw error;
    return jsonOk(updated);
  } catch (error) {
    return handleApiError(error, "PATCH /api/instructor/profile");
  }
}
