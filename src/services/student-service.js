import { AppError } from "@/lib/errors";
import { sanitizeSearchQuery } from "@/utils/format";
import { LEARNING_MATERIALS_BUCKET } from "@/validations/instructor";
import { getStudentRecommendations } from "@/services/recommendation-service";

export async function getActiveEnrolledCourseIds(supabase, studentId) {
  const { data, error } = await supabase
    .from("enrollments")
    .select("course_id, course:courses(id, status)")
    .eq("student_id", studentId)
    .eq("status", "active");

  if (error) throw error;
  return (data || [])
    .filter((row) => row.course?.status === "active")
    .map((row) => row.course_id);
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------
export async function getStudentDashboard(supabase, studentId) {
  const [courses, assessmentsData, attemptsRes, recData] = await Promise.all([
    listStudentCourses(supabase, studentId),
    listStudentAssessments(supabase, studentId),
    supabase
      .from("attempts")
      .select(
        "id, assessment_id, attempt_number, status, started_at, expires_at, submitted_at, obtained_marks, total_marks, percentage, is_passed, assessment:assessments(id, title, course:courses(id, course_code, title))"
      )
      .eq("student_id", studentId)
      .order("created_at", { ascending: false }),
    getStudentRecommendations(supabase, studentId),
  ]);

  if (attemptsRes.error) throw attemptsRes.error;
  const attempts = attemptsRes.data || [];
  const completedAttempts = attempts.filter(
    (a) => a.status === "submitted" || a.status === "timed_out"
  );
  const inProgressAttempts = attempts.filter((a) => a.status === "in_progress");

  const avgScore =
    completedAttempts.length > 0
      ? Number(
          (
            completedAttempts.reduce(
              (sum, a) => sum + Number(a.percentage || 0),
              0
            ) / completedAttempts.length
          ).toFixed(2)
        )
      : null;

  const activeCourseIds = courses.map((c) => c.id);
  let recentMaterials = [];
  if (activeCourseIds.length > 0) {
    const { data: matRows } = await supabase
      .from("materials")
      .select(
        "id, title, topic, file_name, mime_type, file_size, created_at, course:courses(id, course_code, title)"
      )
      .in("course_id", activeCourseIds)
      .order("created_at", { ascending: false })
      .limit(5);
    recentMaterials = matRows || [];
  }

  return {
    stats: {
      enrolledCourses: courses.length,
      availableAssessments: assessmentsData.available.length,
      completedAssessments: completedAttempts.length,
      pendingAssessments:
        assessmentsData.available.length + inProgressAttempts.length,
      averageScore: avgScore,
      weakTopicsCount: recData.weakTopics.length,
    },
    courses,
    recentMaterials,
    upcomingAssessments: [
      ...assessmentsData.inProgress,
      ...assessmentsData.available,
      ...assessmentsData.upcoming,
    ].slice(0, 5),
    recentResults: completedAttempts.slice(0, 5),
    topicOverview: recData.topics.slice(0, 6),
  };
}

// ---------------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------------
export async function listStudentCourses(
  supabase,
  studentId,
  { search = "" } = {}
) {
  const { data: enrollments, error } = await supabase
    .from("enrollments")
    .select(
      "id, enrolled_at, course:courses(id, course_code, title, description, status)"
    )
    .eq("student_id", studentId)
    .eq("status", "active")
    .order("enrolled_at", { ascending: false });

  if (error) throw error;

  const cleanSearch = sanitizeSearchQuery(search).toLowerCase();
  const activeCourses = (enrollments || [])
    .filter((e) => e.course && e.course.status === "active")
    .map((e) => ({
      ...e.course,
      enrollment_id: e.id,
      enrolled_at: e.enrolled_at,
    }))
    .filter((c) => {
      if (!cleanSearch) return true;
      return (
        c.course_code.toLowerCase().includes(cleanSearch) ||
        c.title.toLowerCase().includes(cleanSearch)
      );
    });

  if (activeCourses.length === 0) return [];
  const courseIds = activeCourses.map((c) => c.id);

  const [instRes, matRes, assessRes, attemptRes] = await Promise.all([
    supabase
      .from("course_instructors")
      .select(
        "course_id, instructor:profiles!course_instructors_instructor_id_fkey(id, full_name, email)"
      )
      .in("course_id", courseIds),
    supabase.from("materials").select("course_id").in("course_id", courseIds),
    supabase
      .from("assessments")
      .select("id, course_id")
      .in("course_id", courseIds)
      .eq("status", "published"),
    supabase
      .from("attempts")
      .select("assessment_id, status")
      .eq("student_id", studentId)
      .in("status", ["submitted", "timed_out"]),
  ]);

  const instructorsByCourse = {};
  for (const row of instRes.data || []) {
    if (!instructorsByCourse[row.course_id]) {
      instructorsByCourse[row.course_id] = [];
    }
    if (row.instructor) instructorsByCourse[row.course_id].push(row.instructor);
  }

  const matCount = {};
  for (const row of matRes.data || []) {
    matCount[row.course_id] = (matCount[row.course_id] || 0) + 1;
  }

  const completedAssessmentIds = new Set(
    (attemptRes.data || []).map((a) => a.assessment_id)
  );
  const assessTotal = {};
  const assessDone = {};
  for (const row of assessRes.data || []) {
    assessTotal[row.course_id] = (assessTotal[row.course_id] || 0) + 1;
    if (completedAssessmentIds.has(row.id)) {
      assessDone[row.course_id] = (assessDone[row.course_id] || 0) + 1;
    }
  }

  return activeCourses.map((course) => {
    const totalA = assessTotal[course.id] || 0;
    const doneA = assessDone[course.id] || 0;
    return {
      ...course,
      instructors: instructorsByCourse[course.id] || [],
      material_count: matCount[course.id] || 0,
      assessment_count: totalA,
      completed_assessment_count: doneA,
      progress_percentage: totalA > 0 ? Math.round((doneA / totalA) * 100) : 0,
    };
  });
}

export async function getStudentCourseDetails(supabase, studentId, courseId) {
  const { data: enrollment, error: eErr } = await supabase
    .from("enrollments")
    .select("id, enrolled_at, status")
    .eq("student_id", studentId)
    .eq("course_id", courseId)
    .eq("status", "active")
    .maybeSingle();

  if (eErr) throw eErr;
  if (!enrollment) {
    throw new AppError(
      "You are not actively enrolled in this course.",
      403,
      "ENROLLMENT_REQUIRED"
    );
  }

  const [courseRes, instRes, matRes, assessRes, attemptsRes] =
    await Promise.all([
      supabase
        .from("courses")
        .select("id, course_code, title, description, status")
        .eq("id", courseId)
        .eq("status", "active")
        .maybeSingle(),
      supabase
        .from("course_instructors")
        .select(
          "id, instructor:profiles!course_instructors_instructor_id_fkey(id, full_name, email)"
        )
        .eq("course_id", courseId),
      supabase
        .from("materials")
        .select(
          "id, title, description, topic, file_name, mime_type, file_size, created_at"
        )
        .eq("course_id", courseId)
        .order("created_at", { ascending: false }),
      supabase
        .from("assessments")
        .select(
          "id, title, description, duration_minutes, total_marks, passing_percentage, available_from, available_until, max_attempts, status"
        )
        .eq("course_id", courseId)
        .eq("status", "published")
        .order("created_at", { ascending: false }),
      supabase
        .from("attempts")
        .select("id, assessment_id, status, percentage, is_passed")
        .eq("student_id", studentId),
    ]);

  if (courseRes.error) throw courseRes.error;
  if (!courseRes.data) {
    throw new AppError("This course is not currently available.", 404);
  }

  const attemptsByAssessment = {};
  for (const a of attemptsRes.data || []) {
    if (!attemptsByAssessment[a.assessment_id]) {
      attemptsByAssessment[a.assessment_id] = [];
    }
    attemptsByAssessment[a.assessment_id].push(a);
  }

  return {
    ...courseRes.data,
    enrolled_at: enrollment.enrolled_at,
    instructors: (instRes.data || []).map((i) => i.instructor).filter(Boolean),
    materials: matRes.data || [],
    assessments: (assessRes.data || []).map((a) => ({
      ...a,
      attempts: attemptsByAssessment[a.id] || [],
    })),
  };
}

// ---------------------------------------------------------------------------
// Learning Materials (Private bucket signed URLs only)
// ---------------------------------------------------------------------------
export async function listStudentMaterials(
  supabase,
  studentId,
  { courseId, topic = "", search = "" } = {}
) {
  const activeCourseIds = await getActiveEnrolledCourseIds(supabase, studentId);
  if (activeCourseIds.length === 0) return [];

  if (courseId && !activeCourseIds.includes(courseId)) {
    throw new AppError("You are not enrolled in this course.", 403);
  }

  let query = supabase
    .from("materials")
    .select(
      "id, course_id, title, description, topic, file_name, mime_type, file_size, created_at, course:courses(id, course_code, title)"
    )
    .in("course_id", courseId ? [courseId] : activeCourseIds)
    .order("created_at", { ascending: false });

  const cleanTopic = sanitizeSearchQuery(topic);
  if (cleanTopic) query = query.ilike("topic", `%${cleanTopic}%`);

  const cleanSearch = sanitizeSearchQuery(search);
  if (cleanSearch) {
    query = query.or(
      `title.ilike.%${cleanSearch}%,topic.ilike.%${cleanSearch}%,description.ilike.%${cleanSearch}%`
    );
  }

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function getStudentMaterialSignedUrl(
  supabase,
  studentId,
  materialId,
  { download = false } = {}
) {
  const { data: material, error } = await supabase
    .from("materials")
    .select("id, course_id, file_name, storage_path, mime_type")
    .eq("id", materialId)
    .maybeSingle();

  if (error) throw error;
  if (!material) {
    throw new AppError("Material not found or access denied.", 404);
  }

  const activeCourseIds = await getActiveEnrolledCourseIds(supabase, studentId);
  if (!activeCourseIds.includes(material.course_id)) {
    throw new AppError("You are not enrolled in this course.", 403);
  }

  const { data: signed, error: signErr } = await supabase.storage
    .from(LEARNING_MATERIALS_BUCKET)
    .createSignedUrl(material.storage_path, 60, {
      download: download ? material.file_name : false,
    });

  if (signErr || !signed?.signedUrl) {
    throw new AppError("Unable to generate secure download link.", 502);
  }

  return {
    signedUrl: signed.signedUrl,
    fileName: material.file_name,
    mimeType: material.mime_type,
    expiresInSeconds: 60,
  };
}

// ---------------------------------------------------------------------------
// Assessments & Timed MCQ Engine
// ---------------------------------------------------------------------------
export async function listStudentAssessments(supabase, studentId) {
  const activeCourseIds = await getActiveEnrolledCourseIds(supabase, studentId);
  const now = new Date();

  const [assessRes, attemptsRes] = await Promise.all([
    activeCourseIds.length > 0
      ? supabase
          .from("assessments")
          .select(
            "id, course_id, title, description, duration_minutes, passing_percentage, available_from, available_until, max_attempts, total_marks, status, results_released_at, course:courses(id, course_code, title)"
          )
          .in("course_id", activeCourseIds)
          .eq("status", "published")
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("attempts")
      .select(
        "id, assessment_id, attempt_number, status, started_at, expires_at, submitted_at, obtained_marks, total_marks, percentage, is_passed, assessment:assessments(id, course_id, title, description, duration_minutes, passing_percentage, available_from, available_until, max_attempts, total_marks, status, results_released_at, course:courses(id, course_code, title))"
      )
      .eq("student_id", studentId)
      .order("created_at", { ascending: false }),
  ]);

  if (assessRes.error) throw assessRes.error;
  if (attemptsRes.error) throw attemptsRes.error;

  const attempts = attemptsRes.data || [];
  const attemptsByAssessment = new Map();
  for (const a of attempts) {
    if (!attemptsByAssessment.has(a.assessment_id)) {
      attemptsByAssessment.set(a.assessment_id, []);
    }
    attemptsByAssessment.get(a.assessment_id).push(a);
  }

  const available = [];
  const upcoming = [];
  const inProgress = [];
  const completed = [];

  for (const assessment of assessRes.data || []) {
    const list = attemptsByAssessment.get(assessment.id) || [];
    const activeAttempt = list.find((a) => a.status === "in_progress") || null;
    const finalizedCount = list.filter(
      (a) => a.status === "submitted" || a.status === "timed_out"
    ).length;
    const remainingAttempts = Math.max(
      0,
      assessment.max_attempts - list.length
    );

    const opensAt = assessment.available_from
      ? new Date(assessment.available_from)
      : null;
    const closesAt = assessment.available_until
      ? new Date(assessment.available_until)
      : null;

    const item = {
      ...assessment,
      attemptsUsed: list.length,
      finalizedCount,
      remainingAttempts,
      activeAttempt,
      latestFinalized:
        list.find(
          (a) => a.status === "submitted" || a.status === "timed_out"
        ) || null,
    };

    if (activeAttempt) {
      inProgress.push(item);
    } else if (opensAt && now < opensAt) {
      upcoming.push(item);
    } else if (
      remainingAttempts > 0 &&
      (!closesAt || now <= closesAt)
    ) {
      available.push(item);
    } else if (finalizedCount > 0) {
      completed.push(item);
    }
  }

  // Also include completed assessments that were later archived
  const seenIds = new Set((assessRes.data || []).map((a) => a.id));
  for (const a of attempts) {
    if (
      !seenIds.has(a.assessment_id) &&
      (a.status === "submitted" || a.status === "timed_out") &&
      a.assessment
    ) {
      seenIds.add(a.assessment_id);
      completed.push({
        ...a.assessment,
        attemptsUsed: (attemptsByAssessment.get(a.assessment_id) || []).length,
        finalizedCount: (attemptsByAssessment.get(a.assessment_id) || []).length,
        remainingAttempts: 0,
        activeAttempt: null,
        latestFinalized: a,
      });
    }
  }

  return { available, upcoming, inProgress, completed };
}

export async function getAssessmentInstructions(
  supabase,
  studentId,
  assessmentId
) {
  const { data: assessment, error } = await supabase
    .from("assessments")
    .select(
      "id, course_id, title, description, duration_minutes, passing_percentage, available_from, available_until, max_attempts, total_marks, status, results_released_at, course:courses(id, course_code, title)"
    )
    .eq("id", assessmentId)
    .maybeSingle();

  if (error) throw error;
  if (!assessment) {
    throw new AppError("Assessment not found or access denied.", 404);
  }

  const [countRes, attemptsRes] = await Promise.all([
    supabase.rpc("get_student_assessment_question_count", {
      p_assessment_id: assessmentId,
    }),
    supabase
      .from("attempts")
      .select(
        "id, attempt_number, status, started_at, expires_at, submitted_at, obtained_marks, total_marks, percentage, is_passed"
      )
      .eq("assessment_id", assessmentId)
      .eq("student_id", studentId)
      .order("attempt_number", { ascending: false }),
  ]);

  if (countRes.error) throw countRes.error;
  if (attemptsRes.error) throw attemptsRes.error;

  const attempts = attemptsRes.data || [];
  const activeAttempt =
    attempts.find((a) => a.status === "in_progress") || null;
  const remainingAttempts = Math.max(
    0,
    assessment.max_attempts - attempts.length
  );

  const now = new Date();
  const opensAt = assessment.available_from
    ? new Date(assessment.available_from)
    : null;
  const closesAt = assessment.available_until
    ? new Date(assessment.available_until)
    : null;

  const canStart =
    assessment.status === "published" &&
    (Boolean(activeAttempt) ||
      (remainingAttempts > 0 &&
        (!opensAt || now >= opensAt) &&
        (!closesAt || now <= closesAt)));

  return {
    assessment: {
      ...assessment,
      question_count: Number(countRes.data || 0),
    },
    attempts,
    activeAttempt,
    remainingAttempts,
    canStart,
    isUpcoming: Boolean(opensAt && now < opensAt),
    isClosed: Boolean(closesAt && now > closesAt),
  };
}

export async function getAttemptSession(supabase, studentId, attemptId) {
  const { data: attempt, error } = await supabase
    .from("attempts")
    .select(
      "id, assessment_id, student_id, attempt_number, status, started_at, expires_at, submitted_at, obtained_marks, total_marks, percentage, is_passed, assessment:assessments(id, title, duration_minutes, passing_percentage, total_marks, results_released_at, course:courses(id, course_code, title))"
    )
    .eq("id", attemptId)
    .eq("student_id", studentId)
    .maybeSingle();

  if (error) throw error;
  if (!attempt) {
    throw new AppError("Attempt not found or access denied.", 404);
  }

  // If expired while still marked in_progress, finalize immediately on the server!
  if (
    attempt.status === "in_progress" &&
    new Date(attempt.expires_at) <= new Date()
  ) {
    const { data: finalized } = await supabase.rpc("submit_attempt", {
      p_attempt_id: attemptId,
    });
    if (finalized?.attempt) {
      return {
        attempt: { ...attempt, ...finalized.attempt },
        questions: [],
        serverNow: new Date().toISOString(),
        finalized: true,
      };
    }
  }

  if (attempt.status !== "in_progress") {
    return {
      attempt,
      questions: [],
      serverNow: new Date().toISOString(),
      finalized: true,
    };
  }

  const { data: questions, error: qErr } = await supabase.rpc(
    "get_attempt_questions",
    { p_attempt_id: attemptId }
  );

  if (qErr) throw qErr;

  return {
    attempt,
    questions: questions || [],
    serverNow: new Date().toISOString(),
    finalized: false,
  };
}

export async function listStudentResults(supabase, studentId) {
  const { data, error } = await supabase
    .from("attempts")
    .select(
      "id, assessment_id, attempt_number, status, started_at, submitted_at, obtained_marks, total_marks, percentage, is_passed, assessment:assessments(id, title, passing_percentage, results_released_at, course:courses(id, course_code, title))"
    )
    .eq("student_id", studentId)
    .in("status", ["submitted", "timed_out"])
    .order("submitted_at", { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function getStudentResultDetail(supabase, studentId, attemptId) {
  const { data: attempt, error } = await supabase
    .from("attempts")
    .select(
      "id, assessment_id, attempt_number, status, started_at, expires_at, submitted_at, obtained_marks, total_marks, percentage, is_passed, assessment:assessments(id, title, passing_percentage, results_released_at, course:courses(id, course_code, title))"
    )
    .eq("id", attemptId)
    .eq("student_id", studentId)
    .maybeSingle();

  if (error) throw error;
  if (!attempt) {
    throw new AppError("Result not found or access denied.", 404);
  }
  if (attempt.status === "in_progress") {
    throw new AppError(
      "This attempt is still in progress. Submit it first to view results.",
      400
    );
  }

  const [topicRes, reviewRes] = await Promise.all([
    supabase
      .from("attempt_topic_results")
      .select(
        "id, topic, questions_total, questions_attempted, correct_count, incorrect_count, obtained_marks, total_marks, percentage"
      )
      .eq("attempt_id", attemptId)
      .order("percentage", { ascending: true }),
    supabase.rpc("get_attempt_review", { p_attempt_id: attemptId }),
  ]);

  if (topicRes.error) throw topicRes.error;
  if (reviewRes.error) throw reviewRes.error;

  return {
    attempt,
    topicBreakdown: topicRes.data || [],
    review: reviewRes.data || { resultsReleased: false, questions: [] },
  };
}
