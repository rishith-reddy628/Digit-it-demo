import { z } from "zod";
import { uuidSchema } from "./common";

export const saveAttemptAnswerSchema = z.object({
  questionId: uuidSchema,
  selectedOption: z.enum(["A", "B", "C", "D"]).nullable().optional().default(null),
  isMarkedForReview: z.boolean().optional().default(false),
});

export const updateStudentProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name must be 120 characters or fewer."),
});

export const changeStudentPasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required."),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters.")
    .max(128, "Password must be 128 characters or fewer."),
});
