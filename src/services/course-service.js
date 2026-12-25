import { AppError } from "@/lib/errors";
import { logAdminAction } from "@/services/audit-service";
import { sanitizeSearchQuery } from "@/utils/format";

const COURSE_FIELDS =
  "id, course_code, title, description, status, created_by, created_at, updated_at";

export async function listCourses(
  supabase,
  { search = "", status = "all", page = 1, pageSize = 10 }
) {
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("courses")
    .select(COURSE_FIELDS, { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);

  if (status && status !== "all") {
    query = query.eq("status", status);
  }

  const cleanSearch = sanitizeSearchQuery(search);
  if (cleanSearch) {
    query = query.or(
      `course_code.ilike.%${cleanSearch}%,title.ilike.%${cleanSearch}%`
    );
  }

  const { data: courses, error, count } = await query;
  if (error) throw error;

  const items = courses || [];
  const courseIds = items.map((c) => c.id);

  let enrollmentCounts = {};
  let instructorCounts = {};

  if (courseIds.length > 0) {
    const [{ data: activeEnrollments }, { data: assignedInstructors }] =
      await Promise.all([
        supabase
          .from("enrollments")
          .select("course_id")
          .eq("status", "active")
          .in("course_id", courseIds),
        supabase
          .from("course_instructors")
          .select("course_id")
          .in("course_id", courseIds),
      ]);

    for (const row of activeEnrollments || []) {
      enrollmentCounts[row.course_id] =
        (enrollmentCounts[row.course_id] || 0) + 1;
    }
    for (const row of assignedInstructors || []) {
      instructorCounts[row.course_id] =
        (instructorCounts[row.course_id] || 0) + 1;
    }
  }

  const enriched = items.map((course) => ({
    ...course,
    active_enrollment_count: enrollmentCounts[course.id] || 0,
    instructor_count: instructorCounts[course.id] || 0,
  }));

  const total = count || 0;

  return {
    items: enriched,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export async function getCourseById(supabase, id) {
  const { data: course, error } = await supabase
    .from("courses")
    .select(COURSE_FIELDS)
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  if (!course) {
    throw new AppError("Course not found.", 404);
  }

  const [
    { data: assignments, error: assignErr },
    { data: enrollments, error: enrollErr },
  ] = await Promise.all([
    supabase
      .from("course_instructors")
      .select(
        "id, created_at, instructor:profiles!course_instructors_instructor_id_fkey(id, full_name, email, status)"
      )
      .eq("course_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("enrollments")
      .select(
        "id, status, enrolled_at, student:profiles!enrollments_student_id_fkey(id, full_name, email, status)"
      )
      .eq("course_id", id)
      .order("enrolled_at", { ascending: false }),
  ]);

  if (assignErr) throw assignErr;
  if (enrollErr) throw enrollErr;

  return {
    ...course,
    instructors: assignments || [],
    enrollments: enrollments || [],
  };
}

export async function createCourse(
  supabase,
  { actorId, courseCode, title, description = "", status = "draft" }
) {
  const normalizedCode = courseCode.trim().toUpperCase();

  const { data: duplicate, error: dupErr } = await supabase
    .from("courses")
    .select("id")
    .ilike("course_code", normalizedCode)
    .maybeSingle();

  if (dupErr) throw dupErr;
  if (duplicate) {
    throw new AppError(
      `Course code "${normalizedCode}" is already in use.`,
      409
    );
  }

  const { data: course, error } = await supabase
    .from("courses")
    .insert({
      course_code: normalizedCode,
      title: title.trim(),
      description: (description || "").trim(),
      status,
      created_by: actorId,
    })
    .select(COURSE_FIELDS)
    .single();

  if (error) throw error;

  await logAdminAction(supabase, {
    actorId,
    action: "course.created",
    entityType: "course",
    entityId: course.id,
    metadata: {
      courseCode: course.course_code,
      title: course.title,
      status: course.status,
    },
  });

  return course;
}

export async function updateCourse(supabase, { actorId, id, ...patch }) {
  const { data: existing, error: fetchErr } = await supabase
    .from("courses")
    .select(COURSE_FIELDS)
    .eq("id", id)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existing) {
    throw new AppError("Course not found.", 404);
  }

  const updates = {};
  if (patch.courseCode !== undefined) {
    const normalizedCode = patch.courseCode.trim().toUpperCase();
    if (normalizedCode !== existing.course_code) {
      const { data: duplicate } = await supabase
        .from("courses")
        .select("id")
        .ilike("course_code", normalizedCode)
        .neq("id", id)
        .maybeSingle();

      if (duplicate) {
        throw new AppError(
          `Course code "${normalizedCode}" is already in use.`,
          409
        );
      }
    }
    updates.course_code = normalizedCode;
  }

  if (patch.title !== undefined) updates.title = patch.title.trim();
  if (patch.description !== undefined)
    updates.description = patch.description.trim();
  if (patch.status !== undefined) updates.status = patch.status;

  if (Object.keys(updates).length === 0) {
    return existing;
  }

  const { data: updated, error: updateErr } = await supabase
    .from("courses")
    .update(updates)
    .eq("id", id)
    .select(COURSE_FIELDS)
    .single();

  if (updateErr) throw updateErr;

  await logAdminAction(supabase, {
    actorId,
    action:
      updates.status && updates.status !== existing.status && Object.keys(updates).length === 1
        ? `course.${updates.status}`
        : "course.updated",
    entityType: "course",
    entityId: updated.id,
    metadata: {
      courseCode: updated.course_code,
      title: updated.title,
      previousStatus: existing.status,
      newStatus: updated.status,
    },
  });

  return updated;
}

export async function assignInstructor(
  supabase,
  { actorId, courseId, instructorId }
) {
  const [{ data: course }, { data: instructor }] = await Promise.all([
    supabase
      .from("courses")
      .select("id, course_code, title, status")
      .eq("id", courseId)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("id, full_name, email, role, status")
      .eq("id", instructorId)
      .maybeSingle(),
  ]);

  if (!course) {
    throw new AppError("Course not found.", 404);
  }
  if (!instructor || instructor.role !== "instructor") {
    throw new AppError("Selected user is not an instructor.", 400);
  }
  if (instructor.status !== "active") {
    throw new AppError(
      "Only active instructors can be assigned to a course.",
      400
    );
  }

  const { data: existingAssignment } = await supabase
    .from("course_instructors")
    .select("id")
    .eq("course_id", courseId)
    .eq("instructor_id", instructorId)
    .maybeSingle();

  if (existingAssignment) {
    throw new AppError(
      "This instructor is already assigned to the selected course.",
      409
    );
  }

  const { data: assignment, error } = await supabase
    .from("course_instructors")
    .insert({
      course_id: courseId,
      instructor_id: instructorId,
      assigned_by: actorId,
    })
    .select(
      "id, course_id, instructor_id, created_at, instructor:profiles!course_instructors_instructor_id_fkey(id, full_name, email, status)"
    )
    .single();

  if (error) throw error;

  await logAdminAction(supabase, {
    actorId,
    action: "instructor.assigned",
    entityType: "course",
    entityId: courseId,
    metadata: {
      courseCode: course.course_code,
      instructorId,
      instructorEmail: instructor.email,
    },
  });

  return assignment;
}

export async function removeInstructorAssignment(
  supabase,
  { actorId, courseId, instructorId }
) {
  const { data: deleted, error } = await supabase
    .from("course_instructors")
    .delete()
    .eq("course_id", courseId)
    .eq("instructor_id", instructorId)
    .select("id, course_id, instructor_id")
    .maybeSingle();

  if (error) throw error;
  if (!deleted) {
    throw new AppError("Instructor assignment not found.", 404);
  }

  await logAdminAction(supabase, {
    actorId,
    action: "instructor.unassigned",
    entityType: "course",
    entityId: courseId,
    metadata: { instructorId },
  });

  return deleted;
}
