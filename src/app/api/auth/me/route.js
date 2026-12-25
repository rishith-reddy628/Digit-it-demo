import { getCurrentUserWithProfile } from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/errors";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { user, profile } = await getCurrentUserWithProfile();
    if (!user) {
      return jsonError("Not authenticated.", 401);
    }
    return jsonOk({ user: profile });
  } catch (error) {
    return handleApiError(error, "GET /api/auth/me");
  }
}
