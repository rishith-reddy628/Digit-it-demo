import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppError, jsonError } from "@/lib/errors";

export const PROFILE_SELECT =
  "id, full_name, email, role, status, created_at, updated_at";

export function getDashboardPathForRole(role) {
  if (role === "admin") return "/admin/dashboard";
  if (role === "instructor") return "/instructor/dashboard";
  if (role === "student") return "/student/dashboard";
  return "/unauthorized?reason=forbidden";
}

export async function getCurrentUserWithProfile() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { supabase, user: null, profile: null, authError };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select(PROFILE_SELECT)
    .eq("id", user.id)
    .maybeSingle();

  return { supabase, user, profile: profile || null, profileError };
}

/**
 * Server Component / Layout guard for all /admin pages.
 */
export async function requireAdminPage() {
  const { supabase, user, profile } = await getCurrentUserWithProfile();

  if (!user) redirect("/login");
  if (!profile) redirect("/unauthorized?reason=no_profile");
  if (profile.status !== "active") redirect("/unauthorized?reason=suspended");
  if (profile.role !== "admin") redirect("/unauthorized?reason=forbidden");

  return { supabase, user, profile };
}

/**
 * Server Route Handler guard for all /api/admin/** endpoints.
 */
export async function requireAdminApi() {
  const { supabase, user, profile } = await getCurrentUserWithProfile();

  if (!user) {
    return {
      errorResponse: jsonError(
        "Authentication required. Please sign in again.",
        401
      ),
    };
  }
  if (!profile) {
    return {
      errorResponse: jsonError(
        "No user profile is associated with this account.",
        403
      ),
    };
  }
  if (profile.status !== "active") {
    return {
      errorResponse: jsonError(
        "Your account is suspended and cannot access administrative resources.",
        403
      ),
    };
  }
  if (profile.role !== "admin") {
    return {
      errorResponse: jsonError(
        "Forbidden. Admin privileges are required for this action.",
        403
      ),
    };
  }

  return { supabase, user, profile, errorResponse: null };
}

/**
 * Server Component / Layout guard for all /instructor pages.
 */
export async function requireInstructorPage() {
  const { supabase, user, profile } = await getCurrentUserWithProfile();

  if (!user) redirect("/login");
  if (!profile) redirect("/unauthorized?reason=no_profile");
  if (profile.status !== "active") redirect("/unauthorized?reason=suspended");
  if (profile.role !== "instructor") redirect("/unauthorized?reason=forbidden");

  return { supabase, user, profile };
}

/**
 * Server Route Handler guard for all /api/instructor/** endpoints.
 */
export async function requireInstructorApi() {
  const { supabase, user, profile } = await getCurrentUserWithProfile();

  if (!user) {
    return {
      errorResponse: jsonError(
        "Authentication required. Please sign in again.",
        401
      ),
    };
  }
  if (!profile) {
    return {
      errorResponse: jsonError(
        "No user profile is associated with this account.",
        403
      ),
    };
  }
  if (profile.status !== "active") {
    return {
      errorResponse: jsonError(
        "Your account is suspended and cannot access instructor resources.",
        403
      ),
    };
  }
  if (profile.role !== "instructor") {
    return {
      errorResponse: jsonError(
        "Forbidden. Instructor privileges are required for this action.",
        403
      ),
    };
  }

  return { supabase, user, profile, errorResponse: null };
}

/**
 * Verifies that an active instructor is explicitly assigned to the given course.
 */
export async function assertInstructorAssigned(supabase, instructorId, courseId) {
  const { data, error } = await supabase
    .from("course_instructors")
    .select("id")
    .eq("course_id", courseId)
    .eq("instructor_id", instructorId)
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    throw new AppError(
      "You are not assigned to this course.",
      403,
      "COURSE_ACCESS_DENIED"
    );
  }
}

/**
 * Server Component / Layout guard for all /student pages.
 */
export async function requireStudentPage() {
  const { supabase, user, profile } = await getCurrentUserWithProfile();

  if (!user) redirect("/login");
  if (!profile) redirect("/unauthorized?reason=no_profile");
  if (profile.status !== "active") redirect("/unauthorized?reason=suspended");
  if (profile.role !== "student") redirect("/unauthorized?reason=forbidden");

  return { supabase, user, profile };
}

/**
 * Server Route Handler guard for all /api/student/** endpoints.
 */
export async function requireStudentApi() {
  const { supabase, user, profile } = await getCurrentUserWithProfile();

  if (!user) {
    return {
      errorResponse: jsonError(
        "Authentication required. Please sign in again.",
        401
      ),
    };
  }
  if (!profile) {
    return {
      errorResponse: jsonError(
        "No user profile is associated with this account.",
        403
      ),
    };
  }
  if (profile.status !== "active") {
    return {
      errorResponse: jsonError(
        "Your account is suspended and cannot access student resources.",
        403
      ),
    };
  }
  if (profile.role !== "student") {
    return {
      errorResponse: jsonError(
        "Forbidden. Student privileges are required for this action.",
        403
      ),
    };
  }

  return { supabase, user, profile, errorResponse: null };
}
