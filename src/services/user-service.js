import { AppError } from "@/lib/errors";
import { createAdminClient } from "@/lib/supabase/admin";
import { logAdminAction } from "@/services/audit-service";
import { sanitizeSearchQuery } from "@/utils/format";

const USER_FIELDS = "id, full_name, email, role, status, created_at, updated_at";

export async function listUsers(
  supabase,
  { role, search = "", status = "all", page = 1, pageSize = 10 }
) {
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("profiles")
    .select(USER_FIELDS, { count: "exact" })
    .eq("role", role)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (status && status !== "all") {
    query = query.eq("status", status);
  }

  const cleanSearch = sanitizeSearchQuery(search);
  if (cleanSearch) {
    query = query.or(
      `full_name.ilike.%${cleanSearch}%,email.ilike.%${cleanSearch}%`
    );
  }

  const { data, error, count } = await query;
  if (error) throw error;

  const users = data || [];
  const total = count || 0;

  return {
    items: users,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export async function getUserById(supabase, id, expectedRole) {
  const { data: user, error } = await supabase
    .from("profiles")
    .select(USER_FIELDS)
    .eq("id", id)
    .eq("role", expectedRole)
    .maybeSingle();

  if (error) throw error;
  if (!user) {
    throw new AppError(
      `${expectedRole === "student" ? "Student" : "Instructor"} not found.`,
      404
    );
  }

  if (expectedRole === "student") {
    const { data: enrollments, error: enrollError } = await supabase
      .from("enrollments")
      .select(
        "id, status, enrolled_at, course:courses(id, course_code, title, status)"
      )
      .eq("student_id", id)
      .order("enrolled_at", { ascending: false });

    if (enrollError) throw enrollError;
    return { ...user, enrollments: enrollments || [] };
  }

  const { data: assignments, error: assignError } = await supabase
    .from("course_instructors")
    .select(
      "id, created_at, course:courses(id, course_code, title, status)"
    )
    .eq("instructor_id", id)
    .order("created_at", { ascending: false });

  if (assignError) throw assignError;
  return { ...user, assignments: assignments || [] };
}

/**
 * Invites a new student or instructor via Supabase Auth Admin API (server-side only),
 * links the resulting Auth user ID to public.profiles, rolls back if profile creation fails,
 * and records an audit log entry.
 */
export async function inviteUser(
  supabase,
  { actorId, fullName, email, role, redirectTo }
) {
  if (role !== "student" && role !== "instructor") {
    throw new AppError(
      "Only student and instructor accounts can be created via invitation.",
      400
    );
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedName = fullName.trim();

  // Check duplicate email before calling Auth Admin API
  const { data: existingProfile, error: lookupError } = await supabase
    .from("profiles")
    .select("id, role")
    .ilike("email", normalizedEmail)
    .maybeSingle();

  if (lookupError) throw lookupError;
  if (existingProfile) {
    throw new AppError(
      `An account with this email already exists (${existingProfile.role}).`,
      409
    );
  }

  // Instantiate server-only privileged client (throws 503 if SUPABASE_SECRET_KEY missing)
  const adminClient = createAdminClient();

  const { data: inviteData, error: inviteError } =
    await adminClient.auth.admin.inviteUserByEmail(normalizedEmail, {
      data: { full_name: normalizedName },
      redirectTo,
    });

  if (inviteError) {
    const msg = inviteError.message || "Unable to send invitation email.";
    if (/already|registered|exists/i.test(msg)) {
      throw new AppError(
        "A Supabase Auth user with this email already exists.",
        409
      );
    }
    throw new AppError(`Invitation failed: ${msg}`, 502);
  }

  const invitedUser = inviteData?.user;
  if (!invitedUser?.id) {
    throw new AppError(
      "Invitation did not return a valid user record.",
      502
    );
  }

  // Create linked profile record using the admin's authenticated session (RLS enforced)
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .insert({
      id: invitedUser.id,
      full_name: normalizedName,
      email: normalizedEmail,
      role,
      status: "active",
    })
    .select(USER_FIELDS)
    .single();

  if (profileError) {
    // Roll back Auth user to avoid orphaned accounts
    try {
      await adminClient.auth.admin.deleteUser(invitedUser.id);
    } catch (rollbackErr) {
      console.error(
        "[INVITE_ROLLBACK_ERROR]",
        rollbackErr?.name || "UNKNOWN"
      );
    }
    throw profileError;
  }

  await logAdminAction(supabase, {
    actorId,
    action: `${role}.invited`,
    entityType: "profile",
    entityId: profile.id,
    metadata: { email: profile.email, role: profile.role },
  });

  return profile;
}

export async function updateUser(
  supabase,
  { actorId, id, expectedRole, fullName }
) {
  const { data: existing, error: fetchError } = await supabase
    .from("profiles")
    .select(USER_FIELDS)
    .eq("id", id)
    .eq("role", expectedRole)
    .maybeSingle();

  if (fetchError) throw fetchError;
  if (!existing) {
    throw new AppError(
      `${expectedRole === "student" ? "Student" : "Instructor"} not found.`,
      404
    );
  }

  const { data: updated, error: updateError } = await supabase
    .from("profiles")
    .update({ full_name: fullName.trim() })
    .eq("id", id)
    .eq("role", expectedRole)
    .select(USER_FIELDS)
    .single();

  if (updateError) throw updateError;

  await logAdminAction(supabase, {
    actorId,
    action: `${expectedRole}.updated`,
    entityType: "profile",
    entityId: updated.id,
    metadata: {
      previousName: existing.full_name,
      newName: updated.full_name,
    },
  });

  return updated;
}

export async function updateUserStatus(
  supabase,
  { actorId, id, expectedRole, status }
) {
  if (id === actorId && status === "suspended") {
    throw new AppError("You cannot suspend your own account.", 400);
  }

  const { data: existing, error: fetchError } = await supabase
    .from("profiles")
    .select(USER_FIELDS)
    .eq("id", id)
    .eq("role", expectedRole)
    .maybeSingle();

  if (fetchError) throw fetchError;
  if (!existing) {
    throw new AppError(
      `${expectedRole === "student" ? "Student" : "Instructor"} not found.`,
      404
    );
  }

  if (existing.status === status) {
    return existing;
  }

  const { data: updated, error: updateError } = await supabase
    .from("profiles")
    .update({ status })
    .eq("id", id)
    .eq("role", expectedRole)
    .select(USER_FIELDS)
    .single();

  if (updateError) throw updateError;

  await logAdminAction(supabase, {
    actorId,
    action: `${expectedRole}.${status === "active" ? "activated" : "suspended"}`,
    entityType: "profile",
    entityId: updated.id,
    metadata: {
      email: updated.email,
      previousStatus: existing.status,
      newStatus: updated.status,
    },
  });

  return updated;
}
