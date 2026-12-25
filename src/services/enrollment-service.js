import { AppError } from "@/lib/errors";
import { logAdminAction } from "@/services/audit-service";
import { sanitizeSearchQuery } from "@/utils/format";

export async function listEnrollments(
  supabase,
  { courseId, studentId, status = "all", search = "", page = 1, pageSize = 10 }
) {
  let query = supabase
    .from("enrollments")
    .select(
      "id, course_id, student_id, status, enrolled_at, updated_at, course:courses(id, course_code, title, status), student:profiles!enrollments_student_id_fkey(id, full_name, email, status)",
      { count: "exact" }
    )
    .order("enrolled_at", { ascending: false });

  if (courseId) query = query.eq("course_id", courseId);
  if (studentId) query = query.eq("student_id", studentId);
  if (status && status !== "all") query = query.eq("status", status);

  const cleanSearch = sanitizeSearchQuery(search);
  if (!cleanSearch) {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to);

    const { data, error, count } = await query;
    if (error) throw error;

    const total = count || 0;
    return {
      items: data || [],
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }

  // When searching across joined student/course fields, filter cleanly after scoped query
  const { data, error } = await query.limit(500);
  if (error) throw error;

  const q = cleanSearch.toLowerCase();
  const filtered = (data || []).filter((row) => {
    const studentName = row.student?.full_name?.toLowerCase() || "";
    const studentEmail = row.student?.email?.toLowerCase() || "";
    const courseCode = row.course?.course_code?.toLowerCase() || "";
    const courseTitle = row.course?.title?.toLowerCase() || "";
    return (
      studentName.includes(q) ||
      studentEmail.includes(q) ||
      courseCode.includes(q) ||
      courseTitle.includes(q)
    );
  });

  const total = filtered.length;
  const from = (page - 1) * pageSize;
  const items = filtered.slice(from, from + pageSize);

  return {
    items,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export async function enrollStudent(
  supabase,
  { actorId, courseId, studentId }
) {
  const [{ data: course }, { data: student }] = await Promise.all([
    supabase
      .from("courses")
      .select("id, course_code, title, status")
      .eq("id", courseId)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("id, full_name, email, role, status")
      .eq("id", studentId)
      .maybeSingle(),
  ]);

  if (!course) {
    throw new AppError("Course not found.", 404);
  }
  if (course.status !== "active") {
    throw new AppError(
      "Only active courses are eligible for new enrollments.",
      400
    );
  }
  if (!student || student.role !== "student") {
    throw new AppError("Selected user is not a student.", 400);
  }
  if (student.status !== "active") {
    throw new AppError(
      "Only active student accounts can be enrolled.",
      400
    );
  }

  const { data: existing } = await supabase
    .from("enrollments")
    .select("id")
    .eq("course_id", courseId)
    .eq("student_id", studentId)
    .eq("status", "active")
    .maybeSingle();

  if (existing) {
    throw new AppError(
      "This student is already actively enrolled in the selected course.",
      409
    );
  }

  const { data: enrollment, error } = await supabase
    .from("enrollments")
    .insert({
      course_id: courseId,
      student_id: studentId,
      enrolled_by: actorId,
      status: "active",
    })
    .select(
      "id, course_id, student_id, status, enrolled_at, course:courses(id, course_code, title, status), student:profiles!enrollments_student_id_fkey(id, full_name, email, status)"
    )
    .single();

  if (error) throw error;

  await logAdminAction(supabase, {
    actorId,
    action: "enrollment.created",
    entityType: "enrollment",
    entityId: enrollment.id,
    metadata: {
      courseCode: course.course_code,
      studentId,
      studentEmail: student.email,
    },
  });

  return enrollment;
}

export async function updateEnrollmentStatus(
  supabase,
  { actorId, enrollmentId, status }
) {
  const { data: existing, error: fetchErr } = await supabase
    .from("enrollments")
    .select(
      "id, course_id, student_id, status, course:courses(course_code), student:profiles!enrollments_student_id_fkey(email)"
    )
    .eq("id", enrollmentId)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existing) {
    throw new AppError("Enrollment record not found.", 404);
  }

  if (existing.status === status) {
    return existing;
  }

  const { data: updated, error: updateErr } = await supabase
    .from("enrollments")
    .update({ status })
    .eq("id", enrollmentId)
    .select(
      "id, course_id, student_id, status, enrolled_at, updated_at, course:courses(id, course_code, title, status), student:profiles!enrollments_student_id_fkey(id, full_name, email, status)"
    )
    .single();

  if (updateErr) throw updateErr;

  await logAdminAction(supabase, {
    actorId,
    action:
      status === "withdrawn"
        ? "enrollment.withdrawn"
        : "enrollment.reactivated",
    entityType: "enrollment",
    entityId: updated.id,
    metadata: {
      courseCode: existing.course?.course_code || "",
      studentEmail: existing.student?.email || "",
      previousStatus: existing.status,
      newStatus: updated.status,
    },
  });

  return updated;
}
