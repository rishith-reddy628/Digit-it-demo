import { requireStudentApi } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/errors";
import { changeStudentPasswordSchema } from "@/validations/student";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const { supabase, profile, errorResponse } = await requireStudentApi();
    if (errorResponse) return errorResponse;

    const body = await request.json().catch(() => null);
    const parsed = changeStudentPasswordSchema.parse(body || {});

    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email: profile.email,
      password: parsed.currentPassword,
    });

    if (verifyError) {
      return jsonError("Current password is incorrect.", 400);
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: parsed.newPassword,
    });

    if (updateError) {
      return jsonError(
        updateError.message || "Unable to update password.",
        400
      );
    }

    return jsonOk({ updated: true });
  } catch (error) {
    return handleApiError(error, "POST /api/student/profile/password");
  }
}
