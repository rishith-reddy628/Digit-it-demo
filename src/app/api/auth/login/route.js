import { createClient } from "@/lib/supabase/server";
import { getDashboardPathForRole } from "@/lib/auth";
import { loginSchema } from "@/validations/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/errors";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = loginSchema.parse(body || {});

    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: parsed.email.toLowerCase(),
      password: parsed.password,
    });

    if (error || !data?.user) {
      return jsonError("Invalid email or password.", 401);
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id, full_name, email, role, status")
      .eq("id", data.user.id)
      .maybeSingle();

    if (profileError) {
      await supabase.auth.signOut();
      throw profileError;
    }

    if (!profile) {
      await supabase.auth.signOut();
      return jsonError(
        "Your account does not have an assigned platform profile yet. Contact an administrator.",
        403
      );
    }

    if (profile.status !== "active") {
      await supabase.auth.signOut();
      return jsonError(
        "Your account has been suspended. Please contact an administrator.",
        403
      );
    }

    if (
      profile.role !== "admin" &&
      profile.role !== "instructor" &&
      profile.role !== "student"
    ) {
      await supabase.auth.signOut();
      return jsonError("Your account role is not authorized to sign in.", 403);
    }

    return jsonOk({
      user: {
        id: profile.id,
        full_name: profile.full_name,
        email: profile.email,
        role: profile.role,
        status: profile.status,
      },
      redirectTo: getDashboardPathForRole(profile.role),
    });
  } catch (error) {
    return handleApiError(error, "POST /api/auth/login");
  }
}
