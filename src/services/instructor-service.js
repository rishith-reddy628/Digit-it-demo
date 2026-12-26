import crypto from "node:crypto";
import { assertInstructorAssigned } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { logAdminAction } from "@/services/audit-service";
import { sanitizeSearchQuery } from "@/utils/format";
import {
  ALLOWED_MATERIAL_TYPES,
  LEARNING_MATERIALS_BUCKET,
  MAX_MATERIAL_SIZE_BYTES,
  verifyMaterialSignature,
} from "@/validations/instructor";

export async function getAssignedCourseIds(supabase, instructorId) {
  const { data, error } = await supabase
    .from("course_instructors")
    .select("course_id")
    .eq("instructor_id", instructorId);

  if (error) throw error;
  return (data || []).map((row) => row.course_id);
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------
export async function getInstructorDashboard(supabase, instructorId) {
  const courseIds = await getAssignedCourseIds(supabase, instructorId);

  if (courseIds.length === 0) {
    return {
      stats: {
        assignedCourses: 0,
        enrolledStudents: 0,
        totalMaterials: 0,
        totalAssessments: 0,
        draftAssessments: 0,
        publishedAssessments: 0,
      },
      courses: [],
      recentMaterials: [],
      recentAssessments: [],
    };
  }

  const [
    coursesRes,
    enrollmentsRes,
    materialsRes,
    recentMaterialsRes,
    assessmentsRes,
    recentAssessmentsRes,
  ] = await Promise.all([
    supabase
      .from("courses")
      .select("id, course_code, title, status, created_at")
      .in("id", courseIds)
      .order("created_at", { ascending: false }),
    supabase
      .from("enrollments")
      .select("course_id, student_id, status")
      .in("course_id", courseIds)
      .eq("status", "active"),
    supabase
      .from("materials")
      .select("id, course_id", { count: "exact" })
      .in("course_id", courseIds),
    supabase
      .from("materials")
      .select(
        "id, title, topic, file_name, mime_type, file_size, created_at, course:courses(id, course_code, title)"
      )
      .in("course_id", courseIds)
      .order("created_at", { ascending: false })
      .limit(5),
    supabase
      .from("assessments")
      .select("id, course_id, status")
      .in("course_id", courseIds),
    supabase
      .from("assessments")
      .select(
        "id, title, status, total_marks, duration_minutes, created_at, course:courses(id, course_code, title)"
      )
      .in("course_id", courseIds)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  if (coursesRes.error) throw coursesRes.error;
  if (enrollmentsRes.error) throw enrollmentsRes.error;
  if (materialsRes.error) throw materialsRes.error;
  if (assessmentsRes.error) throw assessmentsRes.error;

  const uniqueStudents = new Set();
  const studentCountByCourse = {};
  for (const row of enrollmentsRes.data || []) {
    uniqueStudents.add(row.student_id);
    studentCountByCourse[row.course_id] =
      (studentCountByCourse[row.course_id] || 0) + 1;
  }

  const assessments = assessmentsRes.data || [];
  const draftAssessments = assessments.filter((a) => a.status === "draft").length;
  const publishedAssessments = assessments.filter(
    (a) => a.status === "published"
  ).length;

  const courses = (coursesRes.data || []).map((course) => ({
    ...course,
    enrolledStudents: studentCountByCourse[course.id] || 0,
  }));

  return {
    stats: {
      assignedCourses: courses.length,
      enrolledStudents: uniqueStudents.size,
      totalMaterials: materialsRes.count || 0,
      totalAssessments: assessments.length,
      draftAssessments,
      publishedAssessments,
    },
    courses,
    recentMaterials: recentMaterialsRes.data || [],
    recentAssessments: recentAssessmentsRes.data || [],
  };
}

// ---------------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------------
export async function listInstructorCourses(
  supabase,
  instructorId,
  { search = "", status = "all" } = {}
) {
  const courseIds = await getAssignedCourseIds(supabase, instructorId);
  if (courseIds.length === 0) return [];

  let query = supabase
    .from("courses")
    .select("id, course_code, title, description, status, created_at, updated_at")
    .in("id", courseIds)
    .order("created_at", { ascending: false });

  if (status && status !== "all") {
    query = query.eq("status", status);
  }

  const cleanSearch = sanitizeSearchQuery(search);
  if (cleanSearch) {
    query = query.or(
      `course_code.ilike.%${cleanSearch}%,title.ilike.%${cleanSearch}%`
    );
  }

  const { data: courses, error } = await query;
  if (error) throw error;

  const items = courses || [];
  const ids = items.map((c) => c.id);
  if (ids.length === 0) return [];

  const [enrollRes, matRes, assessRes] = await Promise.all([
    supabase
      .from("enrollments")
      .select("course_id")
      .in("course_id", ids)
      .eq("status", "active"),
    supabase.from("materials").select("course_id").in("course_id", ids),
    supabase.from("assessments").select("course_id").in("course_id", ids),
  ]);

  const countMap = (rows) => {
    const map = {};
    for (const r of rows || []) {
      map[r.course_id] = (map[r.course_id] || 0) + 1;
    }
    return map;
  };

  const enrollCounts = countMap(enrollRes.data);
  const matCounts = countMap(matRes.data);
  const assessCounts = countMap(assessRes.data);

  return items.map((course) => ({
    ...course,
    active_enrollment_count: enrollCounts[course.id] || 0,
    material_count: matCounts[course.id] || 0,
    assessment_count: assessCounts[course.id] || 0,
  }));
}

export async function getInstructorCourseDetails(
  supabase,
  instructorId,
  courseId
) {
  await assertInstructorAssigned(supabase, instructorId, courseId);

  const [courseRes, enrollmentsRes, materialsRes, assessmentsRes, questionsRes] =
    await Promise.all([
      supabase
        .from("courses")
        .select(
          "id, course_code, title, description, status, created_at, updated_at"
        )
        .eq("id", courseId)
        .maybeSingle(),
      supabase
        .from("enrollments")
        .select(
          "id, status, enrolled_at, student:profiles!enrollments_student_id_fkey(id, full_name, email, status)"
        )
        .eq("course_id", courseId)
        .order("enrolled_at", { ascending: false }),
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
          "id, title, description, duration_minutes, passing_percentage, total_marks, status, max_attempts, created_at"
        )
        .eq("course_id", courseId)
        .order("created_at", { ascending: false }),
      supabase
        .from("questions")
        .select("id", { count: "exact", head: true })
        .eq("course_id", courseId)
        .eq("status", "active"),
    ]);

  if (courseRes.error) throw courseRes.error;
  if (!courseRes.data) throw new AppError("Course not found.", 404);

  return {
    ...courseRes.data,
    enrollments: enrollmentsRes.data || [],
    materials: materialsRes.data || [],
    assessments: assessmentsRes.data || [],
    question_count: questionsRes.count || 0,
  };
}

// ---------------------------------------------------------------------------
// Learning Materials (Private Supabase Storage bucket)
// ---------------------------------------------------------------------------
export async function listMaterials(
  supabase,
  instructorId,
  { courseId, topic = "", search = "", page = 1, pageSize = 10 }
) {
  const assignedIds = await getAssignedCourseIds(supabase, instructorId);
  if (assignedIds.length === 0) {
    return {
      items: [],
      pagination: { page, pageSize, total: 0, totalPages: 1 },
    };
  }

  if (courseId && !assignedIds.includes(courseId)) {
    throw new AppError("You are not assigned to this course.", 403);
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("materials")
    .select(
      "id, course_id, uploaded_by, title, description, topic, file_name, storage_path, mime_type, file_size, created_at, course:courses(id, course_code, title)",
      { count: "exact" }
    )
    .in("course_id", courseId ? [courseId] : assignedIds)
    .order("created_at", { ascending: false })
    .range(from, to);

  const cleanTopic = sanitizeSearchQuery(topic);
  if (cleanTopic) {
    query = query.ilike("topic", `%${cleanTopic}%`);
  }

  const cleanSearch = sanitizeSearchQuery(search);
  if (cleanSearch) {
    query = query.or(
      `title.ilike.%${cleanSearch}%,topic.ilike.%${cleanSearch}%,file_name.ilike.%${cleanSearch}%`
    );
  }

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

export async function uploadMaterial(
  supabase,
  instructorId,
  { courseId, title, description, topic, file }
) {
  await assertInstructorAssigned(supabase, instructorId, courseId);

  if (!file || typeof file.arrayBuffer !== "function") {
    throw new AppError("Please select a file to upload.", 400);
  }

  if (file.size <= 0) {
    throw new AppError("Uploaded file is empty.", 400);
  }

  if (file.size > MAX_MATERIAL_SIZE_BYTES) {
    throw new AppError("File size exceeds the 20 MB maximum limit.", 400);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const originalName = (file.name || "material").replace(/[^\w.\- ()]/g, "_").slice(0, 180);

  const verifiedMime = verifyMaterialSignature(
    buffer,
    file.type || "",
    originalName
  );

  if (!verifiedMime || !ALLOWED_MATERIAL_TYPES[verifiedMime]) {
    throw new AppError(
      "Unsupported or invalid file content. Only genuine PDF, DOCX, and PPTX files are permitted.",
      400
    );
  }

  const ext = ALLOWED_MATERIAL_TYPES[verifiedMime].ext;
  const storagePath = `${courseId}/${crypto.randomUUID()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(LEARNING_MATERIALS_BUCKET)
    .upload(storagePath, buffer, {
      contentType: verifiedMime,
      upsert: false,
    });

  if (uploadError) {
    throw new AppError(
      `Storage upload failed: ${uploadError.message || "Unable to upload file."}`,
      502
    );
  }

  const { data: material, error: dbError } = await supabase
    .from("materials")
    .insert({
      course_id: courseId,
      uploaded_by: instructorId,
      title: title.trim(),
      description: (description || "").trim(),
      topic: topic.trim(),
      file_name: originalName,
      storage_path: storagePath,
      mime_type: verifiedMime,
      file_size: file.size,
    })
    .select(
      "id, course_id, title, description, topic, file_name, storage_path, mime_type, file_size, created_at, course:courses(id, course_code, title)"
    )
    .single();

  if (dbError) {
    // Roll back storage object if DB insert fails
    await supabase.storage
      .from(LEARNING_MATERIALS_BUCKET)
      .remove([storagePath])
      .catch(() => {});
    throw dbError;
  }

  await logAdminAction(supabase, {
    actorId: instructorId,
    action: "material.uploaded",
    entityType: "material",
    entityId: material.id,
    metadata: { courseId, topic: material.topic, mimeType: verifiedMime, fileSize: file.size },
  });

  return material;
}

export async function getMaterialSignedUrl(
  supabase,
  instructorId,
  materialId,
  { download = false } = {}
) {
  const { data: material, error } = await supabase
    .from("materials")
    .select("id, course_id, file_name, storage_path, mime_type")
    .eq("id", materialId)
    .maybeSingle();

  if (error) throw error;
  if (!material) throw new AppError("Material not found.", 404);

  await assertInstructorAssigned(supabase, instructorId, material.course_id);

  const { data: signed, error: signError } = await supabase.storage
    .from(LEARNING_MATERIALS_BUCKET)
    .createSignedUrl(material.storage_path, 60, {
      download: download ? material.file_name : false,
    });

  if (signError || !signed?.signedUrl) {
    throw new AppError("Unable to generate secure file link.", 502);
  }

  return {
    signedUrl: signed.signedUrl,
    fileName: material.file_name,
    mimeType: material.mime_type,
    expiresInSeconds: 60,
  };
}

export async function deleteMaterial(supabase, instructorId, materialId) {
  const { data: material, error } = await supabase
    .from("materials")
    .select("id, course_id, title, storage_path")
    .eq("id", materialId)
    .maybeSingle();

  if (error) throw error;
  if (!material) throw new AppError("Material not found.", 404);

  await assertInstructorAssigned(supabase, instructorId, material.course_id);

  const { error: storageError } = await supabase.storage
    .from(LEARNING_MATERIALS_BUCKET)
    .remove([material.storage_path]);

  if (storageError) {
    console.error("[STORAGE_DELETE_WARN]", storageError.message);
  }

  const { error: deleteError } = await supabase
    .from("materials")
    .delete()
    .eq("id", materialId);

  if (deleteError) throw deleteError;

  await logAdminAction(supabase, {
    actorId: instructorId,
    action: "material.deleted",
    entityType: "material",
    entityId: materialId,
    metadata: { courseId: material.course_id, title: material.title },
  });

  return { id: materialId };
}

// ---------------------------------------------------------------------------
// Manual Question Bank (MCQs)
// ---------------------------------------------------------------------------
export async function listQuestions(
  supabase,
  instructorId,
  {
    courseId,
    topic = "",
    difficulty = "all",
    status = "all",
    reviewStatus = "all",
    sourceType = "all",
    search = "",
    page = 1,
    pageSize = 10,
  }
) {
  const assignedIds = await getAssignedCourseIds(supabase, instructorId);
  if (assignedIds.length === 0) {
    return {
      items: [],
      pagination: { page, pageSize, total: 0, totalPages: 1 },
    };
  }

  if (courseId && !assignedIds.includes(courseId)) {
    throw new AppError("You are not assigned to this course.", 403);
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("questions")
    .select(
      "id, course_id, topic, subtopic, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, difficulty, status, source_type, review_status, generation_batch_id, source_material_id, approved_by, approved_at, rejection_reason, created_by, created_at, updated_at, course:courses(id, course_code, title), source_material:materials(id, title, file_name)",
      { count: "exact" }
    )
    .in("course_id", courseId ? [courseId] : assignedIds)
    .order("created_at", { ascending: false })
    .range(from, to);

  const cleanTopic = sanitizeSearchQuery(topic);
  if (cleanTopic) query = query.ilike("topic", `%${cleanTopic}%`);
  if (difficulty && difficulty !== "all") query = query.eq("difficulty", difficulty);
  if (status && status !== "all") query = query.eq("status", status);
  if (reviewStatus && reviewStatus !== "all") {
    if (reviewStatus === "approved_or_published") {
      query = query.in("review_status", ["approved", "published"]);
    } else {
      query = query.eq("review_status", reviewStatus);
    }
  }
  if (sourceType && sourceType !== "all") query = query.eq("source_type", sourceType);

  const cleanSearch = sanitizeSearchQuery(search);
  if (cleanSearch) {
    query = query.or(
      `question_text.ilike.%${cleanSearch}%,topic.ilike.%${cleanSearch}%`
    );
  }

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

export async function createQuestion(supabase, instructorId, input) {
  await assertInstructorAssigned(supabase, instructorId, input.courseId);

  const { data: question, error } = await supabase
    .from("questions")
    .insert({
      course_id: input.courseId,
      created_by: instructorId,
      topic: input.topic,
      question_text: input.questionText,
      option_a: input.optionA,
      option_b: input.optionB,
      option_c: input.optionC,
      option_d: input.optionD,
      correct_option: input.correctOption,
      explanation: input.explanation || "",
      difficulty: input.difficulty,
      status: input.status || "active",
    })
    .select(
      "id, course_id, topic, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, difficulty, status, created_at, course:courses(id, course_code, title)"
    )
    .single();

  if (error) throw error;

  await logAdminAction(supabase, {
    actorId: instructorId,
    action: "question.created",
    entityType: "question",
    entityId: question.id,
    metadata: { courseId: question.course_id, topic: question.topic, difficulty: question.difficulty },
  });

  return question;
}

export async function updateQuestion(supabase, instructorId, id, input) {
  const { data: existing, error: fetchErr } = await supabase
    .from("questions")
    .select("id, course_id")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existing) throw new AppError("Question not found.", 404);

  await assertInstructorAssigned(supabase, instructorId, existing.course_id);

  const { data: updated, error } = await supabase
    .from("questions")
    .update({
      topic: input.topic,
      question_text: input.questionText,
      option_a: input.optionA,
      option_b: input.optionB,
      option_c: input.optionC,
      option_d: input.optionD,
      correct_option: input.correctOption,
      explanation: input.explanation || "",
      difficulty: input.difficulty,
      status: input.status || "active",
    })
    .eq("id", id)
    .select(
      "id, course_id, topic, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, difficulty, status, updated_at, course:courses(id, course_code, title)"
    )
    .single();

  if (error) throw error;

  await logAdminAction(supabase, {
    actorId: instructorId,
    action: "question.updated",
    entityType: "question",
    entityId: id,
    metadata: { courseId: existing.course_id, topic: updated.topic },
  });

  return updated;
}

export async function deleteQuestion(supabase, instructorId, id) {
  const { data: existing, error: fetchErr } = await supabase
    .from("questions")
    .select("id, course_id")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existing) throw new AppError("Question not found.", 404);

  await assertInstructorAssigned(supabase, instructorId, existing.course_id);

  const { count: usageCount } = await supabase
    .from("assessment_questions")
    .select("id", { count: "exact", head: true })
    .eq("question_id", id);

  if ((usageCount || 0) > 0) {
    throw new AppError(
      "This question is attached to an assessment and cannot be deleted. Archive it instead or remove it from draft assessments first.",
      409
    );
  }

  const { error } = await supabase.from("questions").delete().eq("id", id);
  if (error) throw error;

  await logAdminAction(supabase, {
    actorId: instructorId,
    action: "question.deleted",
    entityType: "question",
    entityId: id,
    metadata: { courseId: existing.course_id },
  });

  return { id };
}

// ---------------------------------------------------------------------------
// Assessments
// ---------------------------------------------------------------------------
export async function listAssessments(
  supabase,
  instructorId,
  { courseId, status = "all", search = "", page = 1, pageSize = 10 }
) {
  const assignedIds = await getAssignedCourseIds(supabase, instructorId);
  if (assignedIds.length === 0) {
    return {
      items: [],
      pagination: { page, pageSize, total: 0, totalPages: 1 },
    };
  }

  if (courseId && !assignedIds.includes(courseId)) {
    throw new AppError("You are not assigned to this course.", 403);
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("assessments")
    .select(
      "id, course_id, title, description, duration_minutes, passing_percentage, available_from, available_until, max_attempts, total_marks, status, published_at, results_released_at, created_at, updated_at, course:courses(id, course_code, title)",
      { count: "exact" }
    )
    .in("course_id", courseId ? [courseId] : assignedIds)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (status && status !== "all") query = query.eq("status", status);

  const cleanSearch = sanitizeSearchQuery(search);
  if (cleanSearch) query = query.ilike("title", `%${cleanSearch}%`);

  const { data, error, count } = await query;
  if (error) throw error;

  const items = data || [];
  const ids = items.map((a) => a.id);

  let questionCounts = {};
  if (ids.length > 0) {
    const { data: aqRows } = await supabase
      .from("assessment_questions")
      .select("assessment_id")
      .in("assessment_id", ids);

    for (const row of aqRows || []) {
      questionCounts[row.assessment_id] =
        (questionCounts[row.assessment_id] || 0) + 1;
    }
  }

  const enriched = items.map((a) => ({
    ...a,
    question_count: questionCounts[a.id] || 0,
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

export async function getAssessmentById(supabase, instructorId, id) {
  const { data: assessment, error } = await supabase
    .from("assessments")
    .select(
      "id, course_id, title, description, duration_minutes, passing_percentage, available_from, available_until, max_attempts, total_marks, status, published_at, created_at, updated_at, course:courses(id, course_code, title)"
    )
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  if (!assessment) throw new AppError("Assessment not found.", 404);

  await assertInstructorAssigned(supabase, instructorId, assessment.course_id);

  const { data: attached, error: aqErr } = await supabase
    .from("assessment_questions")
    .select(
      "id, assessment_id, question_id, question_order, marks, question:questions(id, topic, question_text, difficulty, correct_option, status)"
    )
    .eq("assessment_id", id)
    .order("question_order", { ascending: true });

  if (aqErr) throw aqErr;

  return {
    ...assessment,
    questions: attached || [],
  };
}

export async function createAssessment(supabase, instructorId, input) {
  await assertInstructorAssigned(supabase, instructorId, input.courseId);

  const { data: assessment, error } = await supabase
    .from("assessments")
    .insert({
      course_id: input.courseId,
      created_by: instructorId,
      title: input.title,
      description: input.description || "",
      duration_minutes: input.durationMinutes,
      passing_percentage: input.passingPercentage,
      available_from: input.availableFrom || null,
      available_until: input.availableUntil || null,
      max_attempts: input.maxAttempts || 1,
      status: "draft",
    })
    .select(
      "id, course_id, title, description, duration_minutes, passing_percentage, available_from, available_until, max_attempts, total_marks, status, created_at, course:courses(id, course_code, title)"
    )
    .single();

  if (error) throw error;

  await logAdminAction(supabase, {
    actorId: instructorId,
    action: "assessment.created",
    entityType: "assessment",
    entityId: assessment.id,
    metadata: { courseId: assessment.course_id, title: assessment.title },
  });

  return assessment;
}

export async function updateAssessment(supabase, instructorId, id, patch) {
  const { data: existing, error: fetchErr } = await supabase
    .from("assessments")
    .select("id, course_id, status, available_from, available_until")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existing) throw new AppError("Assessment not found.", 404);

  await assertInstructorAssigned(supabase, instructorId, existing.course_id);

  if (existing.status !== "draft") {
    throw new AppError(
      "Only draft assessments can be edited. Published or archived assessments are locked to preserve integrity.",
      400
    );
  }

  const updates = {};
  if (patch.title !== undefined) updates.title = patch.title;
  if (patch.description !== undefined) updates.description = patch.description;
  if (patch.durationMinutes !== undefined)
    updates.duration_minutes = patch.durationMinutes;
  if (patch.passingPercentage !== undefined)
    updates.passing_percentage = patch.passingPercentage;
  if (patch.availableFrom !== undefined)
    updates.available_from = patch.availableFrom || null;
  if (patch.availableUntil !== undefined)
    updates.available_until = patch.availableUntil || null;
  if (patch.maxAttempts !== undefined) updates.max_attempts = patch.maxAttempts;

  const finalFrom =
    updates.available_from !== undefined
      ? updates.available_from
      : existing.available_from;
  const finalUntil =
    updates.available_until !== undefined
      ? updates.available_until
      : existing.available_until;

  if (finalFrom && finalUntil && new Date(finalUntil) <= new Date(finalFrom)) {
    throw new AppError("End date must be after start date.", 400);
  }

  const { data: updated, error } = await supabase
    .from("assessments")
    .update(updates)
    .eq("id", id)
    .select(
      "id, course_id, title, description, duration_minutes, passing_percentage, available_from, available_until, max_attempts, total_marks, status, updated_at, course:courses(id, course_code, title)"
    )
    .single();

  if (error) throw error;

  await logAdminAction(supabase, {
    actorId: instructorId,
    action: "assessment.updated",
    entityType: "assessment",
    entityId: id,
    metadata: { courseId: existing.course_id, title: updated.title },
  });

  return updated;
}

export async function addAssessmentQuestion(
  supabase,
  instructorId,
  assessmentId,
  { questionId, questionOrder, marks }
) {
  const { data: assessment, error: aErr } = await supabase
    .from("assessments")
    .select("id, course_id, status")
    .eq("id", assessmentId)
    .maybeSingle();

  if (aErr) throw aErr;
  if (!assessment) throw new AppError("Assessment not found.", 404);
  await assertInstructorAssigned(supabase, instructorId, assessment.course_id);

  if (assessment.status !== "draft") {
    throw new AppError("Questions can only be added to draft assessments.", 400);
  }

  const { data: question, error: qErr } = await supabase
    .from("questions")
    .select("id, course_id, status, review_status")
    .eq("id", questionId)
    .maybeSingle();

  if (qErr) throw qErr;
  if (!question) throw new AppError("Question not found.", 404);
  if (question.course_id !== assessment.course_id) {
    throw new AppError(
      "Question must belong to the same course as the assessment.",
      400
    );
  }
  if (question.status !== "active") {
    throw new AppError("Only active questions can be attached.", 400);
  }
  if (
    question.review_status !== "approved" &&
    question.review_status !== "published"
  ) {
    throw new AppError(
      "Only approved questions can be added to an assessment. Approve AI-generated questions first.",
      400
    );
  }

  let nextOrder = questionOrder;
  if (!nextOrder) {
    const { data: lastRow } = await supabase
      .from("assessment_questions")
      .select("question_order")
      .eq("assessment_id", assessmentId)
      .order("question_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    nextOrder = (lastRow?.question_order || 0) + 1;
  }

  const { data: row, error } = await supabase
    .from("assessment_questions")
    .insert({
      assessment_id: assessmentId,
      question_id: questionId,
      question_order: nextOrder,
      marks,
    })
    .select(
      "id, assessment_id, question_id, question_order, marks, question:questions(id, topic, question_text, difficulty, correct_option, status)"
    )
    .single();

  if (error) throw error;
  return row;
}

export async function removeAssessmentQuestion(
  supabase,
  instructorId,
  assessmentId,
  questionId
) {
  const { data: assessment, error: aErr } = await supabase
    .from("assessments")
    .select("id, course_id, status")
    .eq("id", assessmentId)
    .maybeSingle();

  if (aErr) throw aErr;
  if (!assessment) throw new AppError("Assessment not found.", 404);
  await assertInstructorAssigned(supabase, instructorId, assessment.course_id);

  if (assessment.status !== "draft") {
    throw new AppError(
      "Questions cannot be removed from a published or archived assessment.",
      400
    );
  }

  const { data: deleted, error } = await supabase
    .from("assessment_questions")
    .delete()
    .eq("assessment_id", assessmentId)
    .eq("question_id", questionId)
    .select("id")
    .maybeSingle();

  if (error) throw error;
  if (!deleted) {
    throw new AppError("Question is not attached to this assessment.", 404);
  }
  return deleted;
}

export async function publishAssessment(supabase, instructorId, assessmentId) {
  const { data: assessment, error: aErr } = await supabase
    .from("assessments")
    .select("id, course_id, title, duration_minutes, passing_percentage, status")
    .eq("id", assessmentId)
    .maybeSingle();

  if (aErr) throw aErr;
  if (!assessment) throw new AppError("Assessment not found.", 404);
  await assertInstructorAssigned(supabase, instructorId, assessment.course_id);

  if (assessment.status !== "draft") {
    throw new AppError("Only draft assessments can be published.", 400);
  }
  if (!assessment.title || assessment.title.trim().length < 2) {
    throw new AppError("Assessment title is invalid.", 400);
  }
  if (!assessment.duration_minutes || assessment.duration_minutes <= 0) {
    throw new AppError("Duration must be greater than zero.", 400);
  }

  const { data: attached, error: qErr } = await supabase
    .from("assessment_questions")
    .select("id, marks, question:questions(course_id, status)")
    .eq("assessment_id", assessmentId);

  if (qErr) throw qErr;
  if (!attached || attached.length === 0) {
    throw new AppError(
      "Attach at least one question before publishing this assessment.",
      400
    );
  }

  let totalMarks = 0;
  for (const row of attached) {
    if (row.question?.course_id !== assessment.course_id) {
      throw new AppError(
        "All attached questions must belong to the assessment's course.",
        400
      );
    }
    totalMarks += Number(row.marks || 0);
  }

  if (totalMarks <= 0) {
    throw new AppError("Total marks must be greater than zero.", 400);
  }

  const { data: published, error: pubErr } = await supabase
    .from("assessments")
    .update({ status: "published", total_marks: totalMarks })
    .eq("id", assessmentId)
    .select(
      "id, course_id, title, status, total_marks, published_at, updated_at"
    )
    .single();

  if (pubErr) throw pubErr;

  await logAdminAction(supabase, {
    actorId: instructorId,
    action: "assessment.published",
    entityType: "assessment",
    entityId: assessmentId,
    metadata: {
      courseId: assessment.course_id,
      title: assessment.title,
      questionCount: attached.length,
      totalMarks,
    },
  });

  return published;
}

export async function archiveAssessment(supabase, instructorId, assessmentId) {
  const { data: assessment, error: aErr } = await supabase
    .from("assessments")
    .select("id, course_id, title, status")
    .eq("id", assessmentId)
    .maybeSingle();

  if (aErr) throw aErr;
  if (!assessment) throw new AppError("Assessment not found.", 404);
  await assertInstructorAssigned(supabase, instructorId, assessment.course_id);

  const { data: archived, error } = await supabase
    .from("assessments")
    .update({ status: "archived" })
    .eq("id", assessmentId)
    .select("id, course_id, title, status, updated_at")
    .single();

  if (error) throw error;

  await logAdminAction(supabase, {
    actorId: instructorId,
    action: "assessment.archived",
    entityType: "assessment",
    entityId: assessmentId,
    metadata: { courseId: assessment.course_id, title: assessment.title },
  });

  return archived;
}

export async function releaseAssessmentResults(
  supabase,
  instructorId,
  assessmentId
) {
  const { data: assessment, error: aErr } = await supabase
    .from("assessments")
    .select("id, course_id, title, status, results_released_at")
    .eq("id", assessmentId)
    .maybeSingle();

  if (aErr) throw aErr;
  if (!assessment) throw new AppError("Assessment not found.", 404);
  await assertInstructorAssigned(supabase, instructorId, assessment.course_id);

  if (assessment.status === "draft") {
    throw new AppError(
      "Publish the assessment before releasing results.",
      400
    );
  }
  if (assessment.results_released_at) {
    return assessment;
  }

  const { data: updated, error } = await supabase
    .from("assessments")
    .update({
      results_released_at: new Date().toISOString(),
      results_released_by: instructorId,
    })
    .eq("id", assessmentId)
    .select("id, course_id, title, status, results_released_at, updated_at")
    .single();

  if (error) throw error;

  await logAdminAction(supabase, {
    actorId: instructorId,
    action: "assessment.results_released",
    entityType: "assessment",
    entityId: assessmentId,
    metadata: { courseId: assessment.course_id, title: assessment.title },
  });

  return updated;
}

// ---------------------------------------------------------------------------
// Enrolled Students Monitoring (assigned courses only)
// ---------------------------------------------------------------------------
export async function listInstructorStudents(
  supabase,
  instructorId,
  { courseId, status = "all", search = "", page = 1, pageSize = 10 }
) {
  const assignedIds = await getAssignedCourseIds(supabase, instructorId);
  if (assignedIds.length === 0) {
    return {
      items: [],
      pagination: { page, pageSize, total: 0, totalPages: 1 },
    };
  }

  if (courseId && !assignedIds.includes(courseId)) {
    throw new AppError("You are not assigned to this course.", 403);
  }

  let query = supabase
    .from("enrollments")
    .select(
      "id, course_id, student_id, status, enrolled_at, course:courses(id, course_code, title), student:profiles!enrollments_student_id_fkey(id, full_name, email, status)"
    )
    .in("course_id", courseId ? [courseId] : assignedIds)
    .order("enrolled_at", { ascending: false });

  if (status && status !== "all") {
    query = query.eq("status", status);
  }

  const { data, error } = await query.limit(500);
  if (error) throw error;

  const cleanSearch = sanitizeSearchQuery(search).toLowerCase();
  const filtered = (data || []).filter((row) => {
    if (!cleanSearch) return true;
    const name = row.student?.full_name?.toLowerCase() || "";
    const email = row.student?.email?.toLowerCase() || "";
    const code = row.course?.course_code?.toLowerCase() || "";
    const title = row.course?.title?.toLowerCase() || "";
    return (
      name.includes(cleanSearch) ||
      email.includes(cleanSearch) ||
      code.includes(cleanSearch) ||
      title.includes(cleanSearch)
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
