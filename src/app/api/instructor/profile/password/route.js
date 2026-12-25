import { requireInstructorApi } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/errors";
import { changePasswordSchema } from "@/validations/instructor";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const { supabase, profile, errorResponse } = await requireInstructorApi();
    if (errorResponse) return errorResponse;

    const body = await request.json().catch(() => null);
    const parsed = changePasswordSchema.parse(body || {});

    // Verify current password before allowing update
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
    return handleApiError(error, "POST /api/instructor/profile/password");
  }
}
