/**
 * Deterministic Database-Driven Learning Recommendation Engine (Phase 3).
 *
 * Extension point for Phase 4 AI Integration:
 * Replace or augment `buildRecommendations()` with an AI recommendation provider
 * while keeping the same return contract.
 */

export const WEAK_TOPIC_THRESHOLD = 50;
export const STRONG_TOPIC_THRESHOLD = 75;

function normalizeTopic(value) {
  return (value || "").trim().toLowerCase();
}

/**
 * Aggregates normalized topic-wise performance strictly from finalized attempt rows.
 */
export function aggregateTopicPerformance(topicResultRows = []) {
  const map = new Map();

  for (const row of topicResultRows) {
    const key = `${row.course_id}::${normalizeTopic(row.topic)}`;
    if (!map.has(key)) {
      map.set(key, {
        courseId: row.course_id,
        courseCode: row.course?.course_code || "",
        courseTitle: row.course?.title || "",
        topic: row.topic,
        questionsTotal: 0,
        questionsAttempted: 0,
        correctCount: 0,
        incorrectCount: 0,
        obtainedMarks: 0,
        totalMarks: 0,
        attemptsCount: 0,
      });
    }

    const bucket = map.get(key);
    bucket.questionsTotal += Number(row.questions_total || 0);
    bucket.questionsAttempted += Number(row.questions_attempted || 0);
    bucket.correctCount += Number(row.correct_count || 0);
    bucket.incorrectCount += Number(row.incorrect_count || 0);
    bucket.obtainedMarks += Number(row.obtained_marks || 0);
    bucket.totalMarks += Number(row.total_marks || 0);
    bucket.attemptsCount += 1;
  }

  return Array.from(map.values())
    .map((item) => ({
      ...item,
      percentage:
        item.totalMarks > 0
          ? Number(((item.obtainedMarks / item.totalMarks) * 100).toFixed(2))
          : 0,
    }))
    .sort((a, b) => a.percentage - b.percentage);
}

/**
 * Finds enrolled-course learning materials relevant to a topic string.
 */
function matchMaterialsForTopic(topic, courseId, materials) {
  const target = normalizeTopic(topic);
  if (!target) return [];

  return materials.filter((m) => {
    if (m.course_id !== courseId) return false;
    const matTopic = normalizeTopic(m.topic);
    const matTitle = normalizeTopic(m.title);
    return (
      matTopic === target ||
      matTopic.includes(target) ||
      target.includes(matTopic) ||
      matTitle.includes(target)
    );
  });
}

/**
 * Generates personalized recommendations strictly for topics scoring below 50%.
 */
export async function getStudentRecommendations(supabase, studentId) {
  const [topicRes, enrollRes] = await Promise.all([
    supabase
      .from("attempt_topic_results")
      .select(
        "course_id, topic, questions_total, questions_attempted, correct_count, incorrect_count, obtained_marks, total_marks, percentage, course:courses(id, course_code, title)"
      )
      .eq("student_id", studentId),
    supabase
      .from("enrollments")
      .select("course_id, course:courses(id, status)")
      .eq("student_id", studentId)
      .eq("status", "active"),
  ]);

  if (topicRes.error) throw topicRes.error;
  if (enrollRes.error) throw enrollRes.error;

  const activeCourseIds = (enrollRes.data || [])
    .filter((e) => e.course?.status === "active")
    .map((e) => e.course_id);

  let materials = [];
  if (activeCourseIds.length > 0) {
    const { data: matRows, error: matErr } = await supabase
      .from("materials")
      .select(
        "id, course_id, title, description, topic, file_name, mime_type, file_size, created_at"
      )
      .in("course_id", activeCourseIds)
      .order("created_at", { ascending: false });

    if (matErr) throw matErr;
    materials = matRows || [];
  }

  const topics = aggregateTopicPerformance(topicRes.data || []);
  const strongTopics = topics.filter((t) => t.percentage >= STRONG_TOPIC_THRESHOLD);
  const weakTopics = topics.filter((t) => t.percentage < WEAK_TOPIC_THRESHOLD);

  const recommendations = weakTopics.map((topic) => {
    const isEnrolled = activeCourseIds.includes(topic.courseId);
    const matchedMaterials = isEnrolled
      ? matchMaterialsForTopic(topic.topic, topic.courseId, materials)
      : [];

    const reason = `You scored ${topic.percentage}% in "${topic.topic}" (${topic.obtainedMarks}/${topic.totalMarks} marks), which is below the ${WEAK_TOPIC_THRESHOLD}% mastery threshold.`;

    const suggestions =
      matchedMaterials.length > 0
        ? [
            `Review the recommended course material${matchedMaterials.length > 1 ? "s" : ""} covering "${topic.topic}".`,
            `Revisit key definitions and worked examples from ${topic.courseCode}.`,
            "Retry an available assessment attempt after completing revision.",
          ]
        : [
            `Revise your class notes for "${topic.topic}" in ${topic.courseCode || "this course"}.`,
            "No matching learning material has been uploaded by your instructor for this topic yet.",
          ];

    return {
      courseId: topic.courseId,
      courseCode: topic.courseCode,
      courseTitle: topic.courseTitle,
      topic: topic.topic,
      percentage: topic.percentage,
      obtainedMarks: topic.obtainedMarks,
      totalMarks: topic.totalMarks,
      correctCount: topic.correctCount,
      incorrectCount: topic.incorrectCount,
      reason,
      suggestions,
      hasMatchingMaterial: matchedMaterials.length > 0,
      recommendedMaterials: matchedMaterials,
    };
  });

  return {
    thresholdPercentage: WEAK_TOPIC_THRESHOLD,
    totalTopicsEvaluated: topics.length,
    topics,
    strongTopics,
    weakTopics,
    recommendations,
    provider: "deterministic-rule-engine-v1",
  };
}
