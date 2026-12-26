import { z } from "zod";
import { paginationSchema, uuidSchema } from "./common";

export const LEARNING_MATERIALS_BUCKET = "learning-materials";
export const MAX_MATERIAL_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

export const ALLOWED_MATERIAL_TYPES = {
  "application/pdf": { ext: "pdf", label: "PDF" },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
    ext: "docx",
    label: "DOCX",
  },
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": {
    ext: "pptx",
    label: "PPTX",
  },
};

/**
 * Inspects file magic bytes / container markers instead of trusting file extension alone.
 */
export function verifyMaterialSignature(buffer, declaredMime, fileName = "") {
  if (!buffer || buffer.length < 8) {
    return null;
  }

  const ext = fileName.toLowerCase().split(".").pop() || "";

  // PDF magic bytes: %PDF-
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    if (ext === "pdf" || declaredMime === "application/pdf") {
      return "application/pdf";
    }
  }

  // OOXML (DOCX / PPTX) are ZIP containers starting with PK\x03\x04
  const isZip =
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
    (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08);

  if (isZip) {
    const contentAscii = buffer.toString("latin1");
    const hasWordDir = contentAscii.includes("word/");
    const hasPptDir = contentAscii.includes("ppt/");

    if (
      hasWordDir &&
      (declaredMime ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
        ext === "docx")
    ) {
      return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    }
    if (
      hasPptDir &&
      (declaredMime ===
        "application/vnd.openxmlformats-officedocument.presentationml.presentation" ||
        ext === "pptx")
    ) {
      return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    }
  }

  return null;
}

export const createMaterialSchema = z.object({
  courseId: uuidSchema,
  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters.")
    .max(160, "Title must be 160 characters or fewer."),
  description: z
    .string()
    .trim()
    .max(1500, "Description must be 1500 characters or fewer.")
    .optional()
    .default(""),
  topic: z
    .string()
    .trim()
    .min(2, "Topic or module must be at least 2 characters.")
    .max(120, "Topic must be 120 characters or fewer."),
});

export const listMaterialsQuerySchema = z.object({
  courseId: uuidSchema.optional(),
  topic: z.string().trim().max(120).optional().default(""),
  search: z.string().trim().max(100).optional().default(""),
  ...paginationSchema,
});

export const difficultySchema = z.enum(["easy", "medium", "hard"]);
export const questionStatusSchema = z.enum(["active", "archived"]);
export const correctOptionSchema = z.enum(["A", "B", "C", "D"]);

export const createQuestionSchema = z.object({
  courseId: uuidSchema,
  topic: z
    .string()
    .trim()
    .min(2, "Topic must be at least 2 characters.")
    .max(120, "Topic must be 120 characters or fewer."),
  questionText: z
    .string()
    .trim()
    .min(5, "Question text must be at least 5 characters.")
    .max(2000, "Question text must be 2000 characters or fewer."),
  optionA: z.string().trim().min(1, "Option A is required.").max(500),
  optionB: z.string().trim().min(1, "Option B is required.").max(500),
  optionC: z.string().trim().min(1, "Option C is required.").max(500),
  optionD: z.string().trim().min(1, "Option D is required.").max(500),
  correctOption: correctOptionSchema,
  explanation: z.string().trim().max(1500).optional().default(""),
  difficulty: difficultySchema,
  status: questionStatusSchema.optional().default("active"),
});

export const updateQuestionSchema = createQuestionSchema.omit({
  courseId: true,
});

export const listQuestionsQuerySchema = z.object({
  courseId: uuidSchema.optional(),
  topic: z.string().trim().max(120).optional().default(""),
  difficulty: z.enum(["all", "easy", "medium", "hard"]).optional().default("all"),
  status: z.enum(["all", "active", "archived"]).optional().default("all"),
  reviewStatus: z
    .enum([
      "all",
      "ai_generated",
      "pending_review",
      "approved",
      "approved_or_published",
      "rejected",
      "published",
    ])
    .optional()
    .default("all"),
  sourceType: z
    .enum(["all", "manual", "ai_topic", "ai_material"])
    .optional()
    .default("all"),
  search: z.string().trim().max(100).optional().default(""),
  ...paginationSchema,
});

export const createAssessmentSchema = z
  .object({
    courseId: uuidSchema,
    title: z
      .string()
      .trim()
      .min(2, "Title must be at least 2 characters.")
      .max(160, "Title must be 160 characters or fewer."),
    description: z.string().trim().max(2000).optional().default(""),
    durationMinutes: z.coerce
      .number()
      .int("Duration must be a whole number of minutes.")
      .min(1, "Duration must be at least 1 minute.")
      .max(600, "Duration must be 600 minutes or less."),
    passingPercentage: z.coerce
      .number()
      .min(0, "Passing percentage must be between 0 and 100.")
      .max(100, "Passing percentage must be between 0 and 100."),
    availableFrom: z.string().optional().nullable(),
    availableUntil: z.string().optional().nullable(),
    maxAttempts: z.coerce
      .number()
      .int("Max attempts must be a whole number.")
      .min(1, "At least 1 attempt is required.")
      .max(20, "Maximum attempts cannot exceed 20.")
      .default(1),
  })
  .refine(
    (data) => {
      if (data.availableFrom && data.availableUntil) {
        return new Date(data.availableUntil) > new Date(data.availableFrom);
      }
      return true;
    },
    {
      message: "End date must be after start date.",
      path: ["availableUntil"],
    }
  );

export const updateAssessmentSchema = z
  .object({
    title: z.string().trim().min(2).max(160).optional(),
    description: z.string().trim().max(2000).optional(),
    durationMinutes: z.coerce.number().int().min(1).max(600).optional(),
    passingPercentage: z.coerce.number().min(0).max(100).optional(),
    availableFrom: z.string().optional().nullable(),
    availableUntil: z.string().optional().nullable(),
    maxAttempts: z.coerce.number().int().min(1).max(20).optional(),
  })
  .refine(
    (data) => {
      if (data.availableFrom && data.availableUntil) {
        return new Date(data.availableUntil) > new Date(data.availableFrom);
      }
      return true;
    },
    {
      message: "End date must be after start date.",
      path: ["availableUntil"],
    }
  );

export const attachAssessmentQuestionSchema = z.object({
  questionId: uuidSchema,
  questionOrder: z.coerce.number().int().min(1).max(500).optional(),
  marks: z.coerce
    .number()
    .positive("Marks must be greater than 0.")
    .max(1000, "Marks must be 1000 or less."),
});

export const updateAssessmentQuestionSchema = z.object({
  questionOrder: z.coerce.number().int().min(1).max(500).optional(),
  marks: z.coerce
    .number()
    .positive("Marks must be greater than 0.")
    .max(1000, "Marks must be 1000 or less.")
    .optional(),
});

export const listAssessmentsQuerySchema = z.object({
  courseId: uuidSchema.optional(),
  status: z
    .enum(["all", "draft", "published", "archived"])
    .optional()
    .default("all"),
  search: z.string().trim().max(100).optional().default(""),
  ...paginationSchema,
});

export const updateInstructorProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name must be 120 characters or fewer."),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required."),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters.")
    .max(128, "Password must be 128 characters or fewer."),
});
