import { assertInstructorAssigned } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { generateAiText, getAiProviderInfo } from "@/services/ai-provider";
import { logAdminAction } from "@/services/audit-service";
import { extractTextForMaterial } from "@/services/document-extractor";
import { aiGeneratedBatchSchema } from "@/validations/ai";

const SYSTEM_PROMPT = `You are an expert academic assessment author.
You generate high-quality, unambiguous multiple-choice questions (MCQs) strictly in valid JSON.
Output ONLY a JSON object matching the requested schema. Do not add markdown fences, prose, or commentary.`;

function normalizeQuestionKey(text) {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function toDbDifficulty(raw, fallback) {
  const v = (raw || "").toLowerCase();
  if (v === "easy" || v === "medium" || v === "hard") return v;
  return fallback;
}

function resolveCorrectOptionLetter(q) {
  const ans = q.correctAnswer.trim();
  const idx = q.options.findIndex(
    (opt) => opt.trim().toLowerCase() === ans.toLowerCase()
  );
  if (idx >= 0 && idx < 4) return ["A", "B", "C", "D"][idx];
  const upper = ans.toUpperCase();
  if (["A", "B", "C", "D"].includes(upper)) return upper;
  return null;
}

/**
 * Extracts a JSON object from raw LLM output (defensively strips markdown fences).
 */
export function parseJsonFromAiOutput(rawText) {
  if (typeof rawText !== "string" || !rawText.trim()) return null;
  let cleaned = rawText.trim();

  // Strip ```json ... ``` fences if emitted despite system instructions
  cleaned = cleaned
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    // Fallback: slice outermost JSON object
    const first = cleaned.indexOf("{");
    const last = cleaned.lastIndexOf("}");
    if (first !== -1 && last > first) {
      try {
        return JSON.parse(cleaned.slice(first, last + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function buildMcqPrompt({
  subject,
  topic,
  subtopic,
  difficulty,
  count,
  sourceText = "",
  existingQuestions = [],
}) {
  const difficultyLabel =
    difficulty.charAt(0).toUpperCase() + difficulty.slice(1);
  const avoidBlock =
    existingQuestions.length > 0
      ? `\nAvoid duplicating these existing questions:\n${existingQuestions
          .slice(0, 10)
          .map((q) => `- ${q}`)
          .join("\n")}\n`
      : "";

  const groundingBlock = sourceText
    ? `\nSOURCE MATERIAL (generate questions STRICTLY supported by this text; do NOT invent unsupported facts):\n"""\n${sourceText}\n"""\n`
    : "";

  return `Generate exactly ${count} unique educational multiple-choice question(s) (MCQ).

Context:
- Subject: ${subject || "General"}
- Topic: ${topic}
- Subtopic: ${subtopic || topic}
- Difficulty: ${difficultyLabel}
${avoidBlock}${groundingBlock}
Rules:
1. Exactly 4 distinct, plausible options per question.
2. Exactly 1 clearly correct answer.
3. "correctAnswer" MUST match the EXACT text of one of the 4 options.
4. Provide a concise educational "explanation" justifying the correct answer.
5. Output ONLY valid JSON in this exact shape:
{
  "questions": [
    {
      "question": "Question text",
      "options": ["Option text 1", "Option text 2", "Option text 3", "Option text 4"],
      "correctAnswer": "Option text 2",
      "explanation": "Why this option is correct",
      "topic": "${topic}",
      "subtopic": "${subtopic || topic}",
      "difficulty": "${difficultyLabel}"
    }
  ]
}`;
}

/**
 * Parses and strictly validates AI output against Zod schema and deduplicates.
 */
export function validateAndNormalizeGeneratedQuestions(
  rawText,
  { topic, subtopic, difficulty, existingKeys = new Set(), maxCount = 10 }
) {
  const parsedJson = parseJsonFromAiOutput(rawText);
  if (!parsedJson) {
    return { ok: false, error: "AI returned malformed JSON.", questions: [] };
  }

  const candidate = Array.isArray(parsedJson)
    ? { questions: parsedJson }
    : parsedJson;

  const validated = aiGeneratedBatchSchema.safeParse(candidate);
  if (!validated.success) {
    return {
      ok: false,
      error: "AI output failed question schema validation.",
      questions: [],
    };
  }

  const seen = new Set(existingKeys);
  const accepted = [];
  let duplicatesSkipped = 0;

  for (const q of validated.data.questions) {
    if (accepted.length >= maxCount) break;
    const key = normalizeQuestionKey(q.question);
    if (!key || seen.has(key)) {
      duplicatesSkipped += 1;
      continue;
    }

    const correctLetter = resolveCorrectOptionLetter(q);
    if (!correctLetter) continue;

    seen.add(key);
    accepted.push({
      question_text: q.question,
      option_a: q.options[0],
      option_b: q.options[1],
      option_c: q.options[2],
      option_d: q.options[3],
      correct_option: correctLetter,
      explanation: q.explanation,
      topic: topic || q.topic,
      subtopic: subtopic || q.subtopic || "",
      difficulty: toDbDifficulty(q.difficulty, difficulty),
    });
  }

  if (accepted.length === 0) {
    return {
      ok: false,
      error:
        duplicatesSkipped > 0
          ? "All generated questions duplicated existing questions."
          : "No valid questions remained after validation.",
      questions: [],
    };
  }

  return { ok: true, error: null, questions: accepted, duplicatesSkipped };
}

/**
 * Generates AI MCQs (topic-based or material-based) with 1 controlled retry on invalid JSON.
 * Saves questions strictly as `review_status = 'pending_review'` (never auto-published).
 */
export async function generateAiQuestions(supabase, instructorId, input) {
  await assertInstructorAssigned(supabase, instructorId, input.courseId);

  const aiInfo = getAiProviderInfo();
  let sourceText = "";
  let material = null;

  if (input.mode === "material") {
    const { data: matRow, error: matErr } = await supabase
      .from("materials")
      .select("id, course_id, title, topic, storage_path, mime_type, file_size")
      .eq("id", input.materialId)
      .maybeSingle();

    if (matErr) throw matErr;
    if (!matRow) throw new AppError("Selected learning material not found.", 404);
    if (matRow.course_id !== input.courseId) {
      throw new AppError(
        "Selected material does not belong to the chosen course.",
        400
      );
    }

    material = matRow;
    const extracted = await extractTextForMaterial(supabase, matRow);
    // Use first section bounded for the local 4B context window
    sourceText = extracted.chunks[0] || extracted.text.slice(0, 5500);
  }

  // Load existing questions for deduplication
  const { data: existingRows } = await supabase
    .from("questions")
    .select("question_text")
    .eq("course_id", input.courseId)
    .limit(200);

  const existingTexts = (existingRows || []).map((r) => r.question_text);
  const existingKeys = new Set(existingTexts.map(normalizeQuestionKey));

  // Create generation batch tracker
  const { data: batch, error: batchErr } = await supabase
    .from("ai_generation_batches")
    .insert({
      course_id: input.courseId,
      material_id: material?.id || null,
      created_by: instructorId,
      mode: input.mode,
      subject: input.subject || "",
      topic: input.topic,
      subtopic: input.subtopic || "",
      difficulty: input.difficulty,
      question_type: "mcq",
      requested_count: input.count,
      generated_count: 0,
      provider: aiInfo.provider,
      model: aiInfo.model,
      status: "processing",
    })
    .select("*")
    .single();

  if (batchErr) throw batchErr;

  const startedAt = Date.now();
  const prompt = buildMcqPrompt({
    subject: input.subject,
    topic: input.topic,
    subtopic: input.subtopic,
    difficulty: input.difficulty,
    count: input.count,
    sourceText,
    existingQuestions: existingTexts,
  });

  let validationResult = { ok: false, error: "Generation failed.", questions: [] };
  let lastErrorMessage = "";

  try {
    // At most 2 attempts (initial + 1 controlled retry for malformed JSON/validation)
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      const attemptPrompt =
        attempt === 1
          ? prompt
          : `${prompt}\n\nIMPORTANT: Your previous output was invalid (${lastErrorMessage}). Return ONLY raw valid JSON matching the schema with no markdown.`;

      const aiRes = await generateAiText({
        system: SYSTEM_PROMPT,
        prompt: attemptPrompt,
        think: false,
        options: {
          temperature: attempt === 1 ? 0.4 : 0.2,
          num_predict: Math.min(3000, Math.max(900, input.count * 450)),
        },
        timeoutMs: 120_000,
      });

      validationResult = validateAndNormalizeGeneratedQuestions(aiRes.response, {
        topic: input.topic,
        subtopic: input.subtopic,
        difficulty: input.difficulty,
        existingKeys,
        maxCount: input.count,
      });

      if (validationResult.ok) break;
      lastErrorMessage = validationResult.error;
    }
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    await supabase
      .from("ai_generation_batches")
      .update({
        status: "failed",
        error_message: err.message || "AI service error.",
        duration_ms: durationMs,
      })
      .eq("id", batch.id);

    throw new AppError(
      err.message || "AI service failed to generate questions.",
      err.status || 503,
      err.code || "AI_GENERATION_FAILED"
    );
  }

  const durationMs = Date.now() - startedAt;

  if (!validationResult.ok || validationResult.questions.length === 0) {
    await supabase
      .from("ai_generation_batches")
      .update({
        status: "failed",
        error_message: validationResult.error,
        duration_ms: durationMs,
      })
      .eq("id", batch.id);

    throw new AppError(
      validationResult.error || "AI produced invalid output. Please try again.",
      502,
      "AI_INVALID_OUTPUT"
    );
  }

  const rowsToInsert = validationResult.questions.map((q) => ({
    ...q,
    course_id: input.courseId,
    created_by: instructorId,
    status: "active",
    source_type: input.mode === "material" ? "ai_material" : "ai_topic",
    generation_batch_id: batch.id,
    source_material_id: material?.id || null,
    review_status: "pending_review",
  }));

  const { data: insertedQuestions, error: insertErr } = await supabase
    .from("questions")
    .insert(rowsToInsert)
    .select(
      "id, course_id, topic, subtopic, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, difficulty, status, source_type, review_status, generation_batch_id, source_material_id, created_at, course:courses(id, course_code, title)"
    );

  if (insertErr) {
    await supabase
      .from("ai_generation_batches")
      .update({
        status: "failed",
        error_message: "Failed to save generated questions.",
        duration_ms: durationMs,
      })
      .eq("id", batch.id);
    throw insertErr;
  }

  const savedCount = (insertedQuestions || []).length;
  const finalStatus =
    savedCount < input.count ? "partial" : "completed";

  const { data: updatedBatch } = await supabase
    .from("ai_generation_batches")
    .update({
      status: finalStatus,
      generated_count: savedCount,
      duration_ms: durationMs,
    })
    .eq("id", batch.id)
    .select("*")
    .single();

  await logAdminAction(supabase, {
    actorId: instructorId,
    action: "ai.questions_generated",
    entityType: "ai_generation_batch",
    entityId: batch.id,
    metadata: {
      courseId: input.courseId,
      mode: input.mode,
      topic: input.topic,
      difficulty: input.difficulty,
      requestedCount: input.count,
      generatedCount: savedCount,
      model: aiInfo.model,
    },
  });

  return {
    batch: updatedBatch || batch,
    questions: insertedQuestions || [],
    duplicatesSkipped: validationResult.duplicatesSkipped || 0,
  };
}

export async function listAiGenerationBatches(
  supabase,
  instructorId,
  { courseId } = {}
) {
  let query = supabase
    .from("ai_generation_batches")
    .select(
      "id, course_id, material_id, mode, subject, topic, subtopic, difficulty, requested_count, generated_count, provider, model, status, error_message, duration_ms, created_at, course:courses(id, course_code, title), material:materials(id, title, file_name)"
    )
    .order("created_at", { ascending: false })
    .limit(20);

  if (courseId) {
    await assertInstructorAssigned(supabase, instructorId, courseId);
    query = query.eq("course_id", courseId);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function reviewQuestion(
  supabase,
  instructorId,
  questionId,
  { action, rejectionReason = "" }
) {
  const { data: existing, error: fetchErr } = await supabase
    .from("questions")
    .select("id, course_id, topic, review_status, approved_by")
    .eq("id", questionId)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existing) throw new AppError("Question not found.", 404);
  await assertInstructorAssigned(supabase, instructorId, existing.course_id);

  const updates = {};
  if (action === "approve") {
    updates.review_status = "approved";
    updates.approved_by = instructorId;
    updates.approved_at = new Date().toISOString();
    updates.rejection_reason = null;
    updates.status = "active";
  } else if (action === "publish") {
    updates.review_status = "published";
    updates.approved_by = existing.approved_by || instructorId;
    updates.approved_at = new Date().toISOString();
    updates.rejection_reason = null;
    updates.status = "active";
  } else {
    updates.review_status = "rejected";
    updates.rejection_reason = rejectionReason || "Rejected during review.";
  }

  const { data: updated, error } = await supabase
    .from("questions")
    .update(updates)
    .eq("id", questionId)
    .select(
      "id, course_id, topic, subtopic, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, difficulty, status, source_type, review_status, approved_by, approved_at, rejection_reason, course:courses(id, course_code, title)"
    )
    .single();

  if (error) throw error;

  await logAdminAction(supabase, {
    actorId: instructorId,
    action: `question.${action}d`,
    entityType: "question",
    entityId: questionId,
    metadata: { courseId: existing.course_id, reviewStatus: updated.review_status },
  });

  return updated;
}

export async function bulkApproveQuestions(
  supabase,
  instructorId,
  questionIds
) {
  const { data: rows, error: fetchErr } = await supabase
    .from("questions")
    .select("id, course_id")
    .in("id", questionIds);

  if (fetchErr) throw fetchErr;
  if (!rows || rows.length === 0) {
    throw new AppError("No matching questions found.", 404);
  }

  const courseIds = [...new Set(rows.map((r) => r.course_id))];
  for (const cid of courseIds) {
    await assertInstructorAssigned(supabase, instructorId, cid);
  }

  const { data: updated, error } = await supabase
    .from("questions")
    .update({
      review_status: "approved",
      approved_by: instructorId,
      approved_at: new Date().toISOString(),
      rejection_reason: null,
      status: "active",
    })
    .in("id", questionIds)
    .select("id, review_status, approved_at");

  if (error) throw error;

  await logAdminAction(supabase, {
    actorId: instructorId,
    action: "question.bulk_approved",
    entityType: "question",
    metadata: { count: (updated || []).length },
  });

  return { approvedCount: (updated || []).length, items: updated || [] };
}

export async function regenerateSingleQuestion(
  supabase,
  instructorId,
  questionId
) {
  const { data: existing, error: fetchErr } = await supabase
    .from("questions")
    .select(
      "id, course_id, topic, subtopic, difficulty, question_text, source_type, source_material_id"
    )
    .eq("id", questionId)
    .maybeSingle();

  if (fetchErr) throw fetchErr;
  if (!existing) throw new AppError("Question not found.", 404);
  await assertInstructorAssigned(supabase, instructorId, existing.course_id);

  let sourceText = "";
  if (existing.source_material_id) {
    const { data: mat } = await supabase
      .from("materials")
      .select("id, course_id, title, topic, storage_path, mime_type, file_size")
      .eq("id", existing.source_material_id)
      .maybeSingle();
    if (mat) {
      const extracted = await extractTextForMaterial(supabase, mat);
      sourceText = extracted.chunks[0] || "";
    }
  }

  const prompt = buildMcqPrompt({
    subject: "",
    topic: existing.topic,
    subtopic: existing.subtopic || existing.topic,
    difficulty: existing.difficulty,
    count: 1,
    sourceText,
    existingQuestions: [existing.question_text],
  });

  const aiRes = await generateAiText({
    system: SYSTEM_PROMPT,
    prompt,
    think: false,
    options: { temperature: 0.6, num_predict: 700 },
    timeoutMs: 90_000,
  });

  const parsed = validateAndNormalizeGeneratedQuestions(aiRes.response, {
    topic: existing.topic,
    subtopic: existing.subtopic,
    difficulty: existing.difficulty,
    existingKeys: new Set([normalizeQuestionKey(existing.question_text)]),
    maxCount: 1,
  });

  if (!parsed.ok || parsed.questions.length === 0) {
    throw new AppError(
      parsed.error || "Failed to regenerate question. Please try again.",
      502
    );
  }

  const replacement = parsed.questions[0];
  const { data: updated, error } = await supabase
    .from("questions")
    .update({
      ...replacement,
      review_status: "pending_review",
      approved_by: null,
      approved_at: null,
      rejection_reason: null,
    })
    .eq("id", questionId)
    .select(
      "id, course_id, topic, subtopic, question_text, option_a, option_b, option_c, option_d, correct_option, explanation, difficulty, status, source_type, review_status, source_material_id, updated_at, course:courses(id, course_code, title)"
    )
    .single();

  if (error) throw error;
  return updated;
}
