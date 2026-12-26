import { assertInstructorAssigned } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { generateAiText, getAiProviderInfo } from "@/services/ai-provider";
import { getAssignedCourseIds } from "@/services/instructor-service";

export function classifyPerformance(percentage) {
  const score = Number(percentage || 0);
  if (score >= 80) return { key: "strong", label: "Strong" };
  if (score >= 60) return { key: "good", label: "Good" };
  if (score >= 50) return { key: "needs_improvement", label: "Needs Improvement" };
  return { key: "weak", label: "Weak" };
}

/**
 * Class-level & overview analytics strictly computed from real Supabase records
 * scoped to the authenticated Instructor's assigned courses.
 */
export async function getInstructorAnalytics(
  supabase,
  instructorId,
  {
    courseId,
    assessmentId,
    topic = "",
    fromDate = "",
    toDate = "",
    category = "all",
  } = {}
) {
  const assignedIds = await getAssignedCourseIds(supabase, instructorId);
  if (assignedIds.length === 0) {
    return {
      overview: {
        enrolledStudents: 0,
        totalAssessments: 0,
        completedAttempts: 0,
        pendingAttempts: 0,
        averageScore: null,
        passPercentage: null,
        highestScore: null,
        lowestScore: null,
        studentsNeedingAttention: 0,
      },
      courseOverview: [],
      topicDistribution: [],
      assessmentComparison: [],
      studentRankings: [],
      passFailDistribution: { passed: 0, failed: 0 },
      trends: [],
      filterOptions: { courses: [], assessments: [], topics: [] },
    };
  }

  if (courseId && !assignedIds.includes(courseId)) {
    throw new AppError("You are not assigned to this course.", 403);
  }

  const scopedCourseIds = courseId ? [courseId] : assignedIds;

  const [coursesRes, enrollmentsRes, assessmentsRes] = await Promise.all([
    supabase
      .from("courses")
      .select("id, course_code, title, status")
      .in("id", assignedIds)
      .order("title", { ascending: true }),
    supabase
      .from("enrollments")
      .select(
        "course_id, student_id, status, student:profiles!enrollments_student_id_fkey(id, full_name, email, status)"
      )
      .in("course_id", scopedCourseIds)
      .eq("status", "active"),
    supabase
      .from("assessments")
      .select("id, course_id, title, status, passing_percentage, total_marks")
      .in("course_id", scopedCourseIds)
      .order("created_at", { ascending: false }),
  ]);

  if (coursesRes.error) throw coursesRes.error;
  if (enrollmentsRes.error) throw enrollmentsRes.error;
  if (assessmentsRes.error) throw assessmentsRes.error;

  const allAssessments = assessmentsRes.data || [];
  const filteredAssessmentIds = assessmentId
    ? allAssessments.filter((a) => a.id === assessmentId).map((a) => a.id)
    : allAssessments.map((a) => a.id);

  let attempts = [];
  let topicRows = [];

  if (filteredAssessmentIds.length > 0) {
    let attemptsQuery = supabase
      .from("attempts")
      .select(
        "id, assessment_id, student_id, attempt_number, status, started_at, submitted_at, obtained_marks, total_marks, percentage, is_passed"
      )
      .in("assessment_id", filteredAssessmentIds)
      .order("submitted_at", { ascending: true });

    if (fromDate) {
      attemptsQuery = attemptsQuery.gte("started_at", new Date(fromDate).toISOString());
    }
    if (toDate) {
      const end = new Date(toDate);
      end.setHours(23, 59, 59, 999);
      attemptsQuery = attemptsQuery.lte("started_at", end.toISOString());
    }

    const { data: attemptData, error: attemptErr } = await attemptsQuery;
    if (attemptErr) throw attemptErr;
    attempts = attemptData || [];

    const finalizedIds = attempts
      .filter((a) => a.status === "submitted" || a.status === "timed_out")
      .map((a) => a.id);

    if (finalizedIds.length > 0) {
      const { data: tData, error: tErr } = await supabase
        .from("attempt_topic_results")
        .select(
          "attempt_id, course_id, student_id, topic, questions_total, questions_attempted, correct_count, incorrect_count, obtained_marks, total_marks, percentage"
        )
        .in("attempt_id", finalizedIds);
      if (tErr) throw tErr;
      topicRows = tData || [];
    }
  }

  const enrollments = enrollmentsRes.data || [];
  const studentMap = new Map();
  for (const e of enrollments) {
    if (e.student) studentMap.set(e.student_id, e.student);
  }

  const courseMap = new Map((coursesRes.data || []).map((c) => [c.id, c]));
  const assessMap = new Map(allAssessments.map((a) => [a.id, a]));

  const finalized = attempts.filter(
    (a) => a.status === "submitted" || a.status === "timed_out"
  );
  const pending = attempts.filter((a) => a.status === "in_progress");

  const scores = finalized.map((a) => Number(a.percentage || 0));
  const passedCount = finalized.filter((a) => a.is_passed).length;
  const failedCount = finalized.length - passedCount;

  const averageScore =
    scores.length > 0
      ? Number((scores.reduce((s, v) => s + v, 0) / scores.length).toFixed(2))
      : null;
  const passPercentage =
    finalized.length > 0
      ? Number(((passedCount / finalized.length) * 100).toFixed(2))
      : null;
  const highestScore = scores.length > 0 ? Math.max(...scores) : null;
  const lowestScore = scores.length > 0 ? Math.min(...scores) : null;

  // Topic-wise distribution (with optional topic filter)
  const cleanTopic = (topic || "").trim().toLowerCase();
  const topicBuckets = new Map();
  const allTopicNames = new Set();

  for (const row of topicRows) {
    allTopicNames.add(row.topic);
    if (cleanTopic && !row.topic.toLowerCase().includes(cleanTopic)) continue;

    const key = row.topic.trim().toLowerCase();
    if (!topicBuckets.has(key)) {
      topicBuckets.set(key, {
        topic: row.topic,
        questionsAttempted: 0,
        questionsTotal: 0,
        correctCount: 0,
        incorrectCount: 0,
        obtainedMarks: 0,
        totalMarks: 0,
        studentsWeak: new Set(),
      });
    }
    const b = topicBuckets.get(key);
    b.questionsAttempted += Number(row.questions_attempted || 0);
    b.questionsTotal += Number(row.questions_total || 0);
    b.correctCount += Number(row.correct_count || 0);
    b.incorrectCount += Number(row.incorrect_count || 0);
    b.obtainedMarks += Number(row.obtained_marks || 0);
    b.totalMarks += Number(row.total_marks || 0);
    if (Number(row.percentage || 0) < 50) {
      b.studentsWeak.add(row.student_id);
    }
  }

  let topicDistribution = Array.from(topicBuckets.values())
    .map((b) => {
      const accuracy =
        b.totalMarks > 0
          ? Number(((b.obtainedMarks / b.totalMarks) * 100).toFixed(2))
          : 0;
      const cat = classifyPerformance(accuracy);
      return {
        topic: b.topic,
        questionsAttempted: b.questionsAttempted,
        questionsTotal: b.questionsTotal,
        correctCount: b.correctCount,
        incorrectCount: b.incorrectCount,
        accuracyPercentage: accuracy,
        averageScore: accuracy,
        weakStudentsCount: b.studentsWeak.size,
        category: cat.key,
        categoryLabel: cat.label,
      };
    })
    .sort((a, b) => a.accuracyPercentage - b.accuracyPercentage);

  if (category && category !== "all") {
    topicDistribution = topicDistribution.filter((t) => t.category === category);
  }

  // Assessment comparison
  const assessmentComparison = allAssessments.map((a) => {
    const aAttempts = finalized.filter((att) => att.assessment_id === a.id);
    const aAvg =
      aAttempts.length > 0
        ? Number(
            (
              aAttempts.reduce((s, att) => s + Number(att.percentage || 0), 0) /
              aAttempts.length
            ).toFixed(2)
          )
        : null;
    const aPass =
      aAttempts.length > 0
        ? Number(
            (
              (aAttempts.filter((att) => att.is_passed).length /
                aAttempts.length) *
              100
            ).toFixed(2)
          )
        : null;
    return {
      id: a.id,
      title: a.title,
      courseCode: courseMap.get(a.course_id)?.course_code || "",
      status: a.status,
      attemptsCount: aAttempts.length,
      averageScore: aAvg,
      passPercentage: aPass,
    };
  });

  // Course overview
  const courseOverview = (coursesRes.data || [])
    .filter((c) => scopedCourseIds.includes(c.id))
    .map((c) => {
      const cEnroll = enrollments.filter((e) => e.course_id === c.id);
      const cAssessIds = new Set(
        allAssessments.filter((a) => a.course_id === c.id).map((a) => a.id)
      );
      const cFinal = finalized.filter((att) => cAssessIds.has(att.assessment_id));
      const cAvg =
        cFinal.length > 0
          ? Number(
              (
                cFinal.reduce((s, att) => s + Number(att.percentage || 0), 0) /
                cFinal.length
              ).toFixed(2)
            )
          : null;
      return {
        id: c.id,
        courseCode: c.course_code,
        title: c.title,
        enrolledStudents: new Set(cEnroll.map((e) => e.student_id)).size,
        assessmentsCount: cAssessIds.size,
        completedAttempts: cFinal.length,
        averageScore: cAvg,
      };
    });

  // Student rankings & weak student identification
  const studentPerfMap = new Map();
  for (const att of finalized) {
    if (!studentPerfMap.has(att.student_id)) {
      studentPerfMap.set(att.student_id, {
        scores: [],
        passed: 0,
        attempts: 0,
        weakTopics: new Set(),
      });
    }
    const sp = studentPerfMap.get(att.student_id);
    sp.scores.push(Number(att.percentage || 0));
    sp.attempts += 1;
    if (att.is_passed) sp.passed += 1;
  }
  for (const tr of topicRows) {
    if (Number(tr.percentage || 0) < 50 && studentPerfMap.has(tr.student_id)) {
      studentPerfMap.get(tr.student_id).weakTopics.add(tr.topic);
    }
  }

  let studentRankings = Array.from(studentMap.values()).map((stu) => {
    const sp = studentPerfMap.get(stu.id);
    const avg =
      sp && sp.scores.length > 0
        ? Number(
            (sp.scores.reduce((s, v) => s + v, 0) / sp.scores.length).toFixed(2)
          )
        : null;
    const cat = avg === null ? null : classifyPerformance(avg);
    return {
      studentId: stu.id,
      fullName: stu.full_name,
      email: stu.email,
      completedAttempts: sp?.attempts || 0,
      averageScore: avg,
      weakTopicsCount: sp ? sp.weakTopics.size : 0,
      weakTopics: sp ? Array.from(sp.weakTopics) : [],
      category: cat?.key || "unattempted",
      categoryLabel: cat?.label || "No Attempts",
    };
  });

  if (category && category !== "all") {
    studentRankings = studentRankings.filter((s) => s.category === category);
  }

  studentRankings.sort((a, b) => (b.averageScore ?? -1) - (a.averageScore ?? -1));

  const studentsNeedingAttention = studentRankings.filter(
    (s) =>
      (s.averageScore !== null && s.averageScore < 50) ||
      s.weakTopicsCount > 0
  ).length;

  // Performance trends over time (by submission date)
  const trendMap = new Map();
  for (const att of finalized) {
    if (!att.submitted_at) continue;
    const day = new Date(att.submitted_at).toISOString().slice(0, 10);
    if (!trendMap.has(day)) {
      trendMap.set(day, { date: day, scores: [], attempts: 0 });
    }
    const tb = trendMap.get(day);
    tb.scores.push(Number(att.percentage || 0));
    tb.attempts += 1;
  }

  const trends = Array.from(trendMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((t) => ({
      date: t.date,
      attempts: t.attempts,
      averageScore: Number(
        (t.scores.reduce((s, v) => s + v, 0) / t.scores.length).toFixed(2)
      ),
    }));

  // Suppress unused warning for assessMap while keeping available
  void assessMap;

  return {
    overview: {
      enrolledStudents: studentMap.size,
      totalAssessments: allAssessments.length,
      completedAttempts: finalized.length,
      pendingAttempts: pending.length,
      averageScore,
      passPercentage,
      highestScore,
      lowestScore,
      studentsNeedingAttention,
    },
    courseOverview,
    topicDistribution,
    assessmentComparison,
    studentRankings,
    passFailDistribution: { passed: passedCount, failed: failedCount },
    trends,
    filterOptions: {
      courses: coursesRes.data || [],
      assessments: allAssessments.map((a) => ({
        id: a.id,
        title: a.title,
        courseId: a.course_id,
      })),
      topics: Array.from(allTopicNames).sort(),
    },
  };
}

/**
 * Individual student monitoring scoped strictly to Instructor's assigned courses.
 */
export async function getInstructorStudentDetail(
  supabase,
  instructorId,
  studentId
) {
  const assignedIds = await getAssignedCourseIds(supabase, instructorId);
  if (assignedIds.length === 0) {
    throw new AppError("You are not assigned to any courses.", 403);
  }

  const { data: enrollments, error: eErr } = await supabase
    .from("enrollments")
    .select(
      "id, course_id, status, enrolled_at, course:courses(id, course_code, title)"
    )
    .eq("student_id", studentId)
    .in("course_id", assignedIds);

  if (eErr) throw eErr;
  if (!enrollments || enrollments.length === 0) {
    throw new AppError(
      "Student is not enrolled in any of your assigned courses.",
      403
    );
  }

  const authorizedCourseIds = enrollments.map((e) => e.course_id);

  const [profileRes, assessmentsRes, attemptsRes, topicRes, recsRes] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("id, full_name, email, status, created_at")
        .eq("id", studentId)
        .eq("role", "student")
        .maybeSingle(),
      supabase
        .from("assessments")
        .select("id, course_id, title, passing_percentage")
        .in("course_id", authorizedCourseIds),
      supabase
        .from("attempts")
        .select(
          "id, assessment_id, attempt_number, status, started_at, submitted_at, obtained_marks, total_marks, percentage, is_passed, assessment:assessments(id, title, course_id, course:courses(course_code, title))"
        )
        .eq("student_id", studentId)
        .in("status", ["submitted", "timed_out"])
        .order("submitted_at", { ascending: false }),
      supabase
        .from("attempt_topic_results")
        .select(
          "course_id, topic, questions_total, questions_attempted, correct_count, incorrect_count, obtained_marks, total_marks, percentage, course:courses(course_code, title)"
        )
        .eq("student_id", studentId)
        .in("course_id", authorizedCourseIds),
      supabase
        .from("student_recommendations")
        .select("*")
        .eq("student_id", studentId)
        .in("course_id", authorizedCourseIds)
        .order("created_at", { ascending: false }),
    ]);

  if (profileRes.error) throw profileRes.error;
  if (!profileRes.data) throw new AppError("Student profile not found.", 404);

  const assessIds = new Set((assessmentsRes.data || []).map((a) => a.id));
  const completedAttempts = (attemptsRes.data || []).filter((a) =>
    assessIds.has(a.assessment_id)
  );

  const averageScore =
    completedAttempts.length > 0
      ? Number(
          (
            completedAttempts.reduce(
              (s, a) => s + Number(a.percentage || 0),
              0
            ) / completedAttempts.length
          ).toFixed(2)
        )
      : null;

  const topicMap = new Map();
  for (const r of topicRes.data || []) {
    const key = `${r.course_id}::${r.topic.toLowerCase()}`;
    if (!topicMap.has(key)) {
      topicMap.set(key, {
        courseId: r.course_id,
        courseCode: r.course?.course_code || "",
        topic: r.topic,
        questionsAttempted: 0,
        questionsTotal: 0,
        correctCount: 0,
        incorrectCount: 0,
        obtainedMarks: 0,
        totalMarks: 0,
      });
    }
    const t = topicMap.get(key);
    t.questionsAttempted += Number(r.questions_attempted || 0);
    t.questionsTotal += Number(r.questions_total || 0);
    t.correctCount += Number(r.correct_count || 0);
    t.incorrectCount += Number(r.incorrect_count || 0);
    t.obtainedMarks += Number(r.obtained_marks || 0);
    t.totalMarks += Number(r.total_marks || 0);
  }

  const topics = Array.from(topicMap.values())
    .map((t) => {
      const pct =
        t.totalMarks > 0
          ? Number(((t.obtainedMarks / t.totalMarks) * 100).toFixed(2))
          : 0;
      const cat = classifyPerformance(pct);
      return {
        ...t,
        accuracyPercentage: pct,
        category: cat.key,
        categoryLabel: cat.label,
      };
    })
    .sort((a, b) => a.accuracyPercentage - b.accuracyPercentage);

  return {
    student: profileRes.data,
    enrollments,
    overall: {
      completedAssessments: completedAttempts.length,
      averageScore,
      category:
        averageScore === null ? null : classifyPerformance(averageScore),
    },
    topics,
    strongTopics: topics.filter((t) => t.category === "strong"),
    weakTopics: topics.filter((t) => t.category === "weak"),
    attempts: completedAttempts,
    recommendations: recsRes.data || [],
  };
}

/**
 * Generates concise AI study guidance from deterministic topic stats.
 * NEVER calculates scores or alters official results.
 */
export async function generateAiStudyGuidance({
  courseTitle,
  topic,
  accuracyPercentage,
  availableMaterials = [],
}) {
  const aiInfo = getAiProviderInfo();
  const materialsList =
    availableMaterials.length > 0
      ? availableMaterials.map((m) => `- ${m.title} (${m.topic})`).join("\n")
      : "None uploaded yet.";

  const prompt = `You are an academic study coach. A student scored ${accuracyPercentage}% in "${topic}" for course "${courseTitle}".
Available course materials:
${materialsList}

Give 3 concise, practical, encouraging bullet-point study actions specifically for "${topic}". Do NOT invent materials that are not listed. Do NOT change or calculate marks. Keep total response under 120 words.`;

  try {
    const res = await generateAiText({
      prompt,
      think: false,
      options: { temperature: 0.3, num_predict: 250 },
      timeoutMs: 45_000,
    });
    return {
      text: res.response,
      provider: aiInfo.provider,
      model: res.model,
    };
  } catch {
    return null;
  }
}

export { assertInstructorAssigned };
