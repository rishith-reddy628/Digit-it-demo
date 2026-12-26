import { generateAiStudyGuidance } from "@/services/analytics-service";

/**
 * Hybrid Weak-Topic Recommendation Engine (Phase 4).
 *
 * 1. Always computes exact deterministic topic percentages & categories first:
 *      80–100%: strong
 *      60–79%:  good
 *      50–59%:  needs_improvement
 *      < 50%:   weak  -> ALWAYS produces a personalized recommendation
 * 2. Matches uploaded materials ONLY from the student's actively enrolled courses.
 * 3. Persists recommendations in public.student_recommendations (preserving completion status).
 * 4. Optionally enriches guidance via local Ollama when `withAi: true` (never fabricates marks
 *    and gracefully degrades if Ollama is offline).
 */

export const WEAK_TOPIC_THRESHOLD = 50;
export const GOOD_TOPIC_THRESHOLD = 60;
export const STRONG_TOPIC_THRESHOLD = 80;

export function categorizeScore(percentage) {
  const score = Number(percentage || 0);
  if (score >= STRONG_TOPIC_THRESHOLD) return { key: "strong", label: "Strong" };
  if (score >= GOOD_TOPIC_THRESHOLD) return { key: "good", label: "Good" };
  if (score >= WEAK_TOPIC_THRESHOLD) {
    return { key: "needs_improvement", label: "Needs Improvement" };
  }
  return { key: "weak", label: "Weak" };
}

function normalizeTopic(value) {
  return (value || "").trim().toLowerCase();
}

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
    .map((item) => {
      const percentage =
        item.totalMarks > 0
          ? Number(((item.obtainedMarks / item.totalMarks) * 100).toFixed(2))
          : 0;
      const cat = categorizeScore(percentage);
      return {
        ...item,
        percentage,
        category: cat.key,
        categoryLabel: cat.label,
      };
    })
    .sort((a, b) => a.percentage - b.percentage);
}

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

export async function getStudentRecommendations(
  supabase,
  studentId,
  { withAi = false } = {}
) {
  const [topicRes, enrollRes, persistedRes] = await Promise.all([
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
    supabase
      .from("student_recommendations")
      .select("*")
      .eq("student_id", studentId),
  ]);

  if (topicRes.error) throw topicRes.error;
  if (enrollRes.error) throw enrollRes.error;

  const persistedMap = new Map();
  for (const row of persistedRes.data || []) {
    persistedMap.set(`${row.course_id}::${normalizeTopic(row.topic)}`, row);
  }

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
  const strongTopics = topics.filter((t) => t.category === "strong");
  const goodTopics = topics.filter((t) => t.category === "good");
  const needsImprovementTopics = topics.filter(
    (t) => t.category === "needs_improvement"
  );
  const weakTopics = topics.filter((t) => t.percentage < WEAK_TOPIC_THRESHOLD);

  const recommendations = [];
  let aiUsed = false;

  for (let i = 0; i < weakTopics.length; i += 1) {
    const topic = weakTopics[i];
    const key = `${topic.courseId}::${normalizeTopic(topic.topic)}`;
    const existing = persistedMap.get(key);
    const isEnrolled = activeCourseIds.includes(topic.courseId);
    const matchedMaterials = isEnrolled
      ? matchMaterialsForTopic(topic.topic, topic.courseId, materials)
      : [];

    const reason = `You scored ${topic.percentage}% in "${topic.topic}" (${topic.obtainedMarks}/${topic.totalMarks} marks), which is below the ${WEAK_TOPIC_THRESHOLD}% mastery threshold.`;

    const priority = topic.percentage < 30 ? "high" : "medium";
    const revisionSequence =
      matchedMaterials.length > 0
        ? [
            `1. Study "${matchedMaterials[0].title}" (${matchedMaterials[0].topic})`,
            `2. Summarize core concepts and formulas for "${topic.topic}"`,
            "3. Review incorrect answers once your instructor releases answer keys",
            "4. Attempt an available practice quiz or retake",
          ]
        : [
            `1. Revise foundational concepts for "${topic.topic}" in ${topic.courseCode}`,
            "2. Check with your instructor for supplementary material",
            "3. Review incorrect answers once results are released",
          ];

    let aiGuidance = existing?.ai_guidance || null;
    let aiProvider = existing?.ai_provider || "deterministic-rule-engine-v1";
    let aiModel = existing?.ai_model || null;

    if (withAi && isEnrolled) {
      const generated = await generateAiStudyGuidance({
        courseTitle: topic.courseTitle || topic.courseCode,
        topic: topic.topic,
        accuracyPercentage: topic.percentage,
        availableMaterials: matchedMaterials,
      });
      if (generated?.text) {
        aiGuidance = generated.text;
        aiProvider = generated.provider;
        aiModel = generated.model;
        aiUsed = true;
      }
    }

    const suggestedActivity =
      matchedMaterials.length > 0
        ? `Revise ${matchedMaterials[0].title} and revisit "${topic.topic}" concepts.`
        : `Review class notes on "${topic.topic}" (no matching file uploaded yet).`;

    let persistedId = existing?.id || null;
    let status = existing?.status || "pending";
    let createdAt = existing?.created_at || new Date().toISOString();

    // Persist recommendation strictly for actively enrolled courses (RLS enforced)
    if (isEnrolled) {
      const { data: upserted } = await supabase
        .from("student_recommendations")
        .upsert(
          {
            student_id: studentId,
            course_id: topic.courseId,
            topic: topic.topic,
            accuracy_percentage: topic.percentage,
            performance_category: topic.category,
            priority,
            reason,
            suggested_activity: suggestedActivity,
            revision_sequence: revisionSequence,
            recommended_material_ids: matchedMaterials.map((m) => m.id),
            ai_guidance: aiGuidance,
            ai_provider: aiProvider,
            ai_model: aiModel,
            status,
          },
          { onConflict: "student_id,course_id,topic" }
        )
        .select("id, status, created_at")
        .maybeSingle();

      if (upserted) {
        persistedId = upserted.id;
        status = upserted.status;
        createdAt = upserted.created_at;
      }
    }

    recommendations.push({
      id: persistedId,
      courseId: topic.courseId,
      courseCode: topic.courseCode,
      courseTitle: topic.courseTitle,
      topic: topic.topic,
      percentage: topic.percentage,
      category: topic.category,
      categoryLabel: topic.categoryLabel,
      priority,
      status,
      createdAt,
      obtainedMarks: topic.obtainedMarks,
      totalMarks: topic.totalMarks,
      correctCount: topic.correctCount,
      incorrectCount: topic.incorrectCount,
      reason,
      suggestedActivity,
      suggestions: revisionSequence,
      aiGuidance,
      aiProvider,
      aiModel,
      hasMatchingMaterial: matchedMaterials.length > 0,
      recommendedMaterials: matchedMaterials,
      order: i + 1,
    });
  }

  return {
    thresholdPercentage: WEAK_TOPIC_THRESHOLD,
    totalTopicsEvaluated: topics.length,
    topics,
    strongTopics,
    goodTopics,
    needsImprovementTopics,
    weakTopics,
    recommendations,
    aiEnhanced: aiUsed,
    provider: aiUsed ? "ollama+deterministic" : "deterministic-rule-engine-v1",
  };
}
