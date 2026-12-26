import { z } from "zod";
import { uuidSchema } from "./common";

export const aiDifficultySchema = z.enum(["Easy", "Medium", "Hard"]);
export const dbDifficultySchema = z.enum(["easy", "medium", "hard"]);

export const generateQuestionsRequestSchema = z
  .object({
    courseId: uuidSchema,
    mode: z.enum(["topic", "material"]),
    subject: z.string().trim().max(120).optional().default(""),
    topic: z
      .string()
      .trim()
      .min(2, "Topic must be at least 2 characters.")
      .max(120, "Topic must be 120 characters or fewer."),
    subtopic: z.string().trim().max(120).optional().default(""),
    difficulty: dbDifficultySchema,
    questionType: z.enum(["mcq"]).optional().default("mcq"),
    count: z.coerce
      .number()
      .int("Question count must be a whole number.")
      .min(1, "Generate at least 1 question.")
      .max(10, "Generate at most 10 questions per batch."),
    materialId: uuidSchema.optional().nullable(),
  })
  .refine((d) => d.mode !== "material" || Boolean(d.materialId), {
    message: "Select an uploaded PDF or DOCX learning material for material-based generation.",
    path: ["materialId"],
  });

export const aiGeneratedQuestionSchema = z
  .object({
    question: z.string().trim().min(8).max(2000),
    options: z.array(z.string().trim().min(1).max(500)).length(4),
    correctAnswer: z.string().trim().min(1).max(500),
    explanation: z.string().trim().min(5).max(1500),
    topic: z.string().trim().min(1).max(120),
    subtopic: z.string().trim().max(120).optional().default(""),
    difficulty: z.string().trim().min(1),
  })
  .refine(
    (q) => {
      const normalized = q.options.map((o) => o.toLowerCase());
      return new Set(normalized).size === 4;
    },
    { message: "All four options must be distinct." }
  )
  .refine(
    (q) => {
      const matchIndex = q.options.findIndex(
        (o) => o.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase()
      );
      return matchIndex !== -1 || ["A", "B", "C", "D"].includes(q.correctAnswer.toUpperCase());
    },
    { message: "correctAnswer must match one of the four options." }
  );

export const aiGeneratedBatchSchema = z.object({
  questions: z.array(aiGeneratedQuestionSchema).min(1).max(20),
});

export const reviewQuestionSchema = z.object({
  action: z.enum(["approve", "reject", "publish"]),
  rejectionReason: z.string().trim().max(500).optional().default(""),
});

export const bulkApproveQuestionsSchema = z.object({
  questionIds: z.array(uuidSchema).min(1, "Select at least one question.").max(50),
});

export const updateRecommendationStatusSchema = z.object({
  status: z.enum(["pending", "in_progress", "completed"]),
});
