import { requireAdminApi } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/errors";
import { inviteUserSchema, listUsersQuerySchema } from "@/validations/users";
import { inviteUser, listUsers } from "@/services/user-service";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    const { supabase, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const { searchParams } = new URL(request.url);
    const query = listUsersQuerySchema.parse({
      search: searchParams.get("search") || "",
      status: searchParams.get("status") || "all",
      page: searchParams.get("page") || 1,
      pageSize: searchParams.get("pageSize") || 10,
    });

    const result = await listUsers(supabase, {
      role: "instructor",
      ...query,
    });

    return jsonOk(result);
  } catch (error) {
    return handleApiError(error, "GET /api/admin/instructors");
  }
}

export async function POST(request) {
  try {
    const { supabase, user, errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    const body = await request.json().catch(() => null);
    // Role is locked to "instructor" server-side regardless of client input
    const parsed = inviteUserSchema.parse({
      ...body,
      role: "instructor",
    });

    const baseUrl =
      process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;

    const instructor = await inviteUser(supabase, {
      actorId: user.id,
      fullName: parsed.fullName,
      email: parsed.email,
      role: "instructor",
      redirectTo: `${baseUrl}/login`,
    });

    return jsonOk(instructor, 201);
  } catch (error) {
    return handleApiError(error, "POST /api/admin/instructors");
  }
}
