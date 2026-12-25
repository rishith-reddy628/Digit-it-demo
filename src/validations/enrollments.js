import { z } from "zod";
import { paginationSchema, uuidSchema } from "./common";

export const createEnrollmentSchema = z.object({
  courseId: uuidSchema,
  studentId: uuidSchema,
});

export const updateEnrollmentStatusSchema = z.object({
  status: z.enum(["active", "withdrawn"]),
});

export const listEnrollmentsQuerySchema = z.object({
  courseId: uuidSchema.optional(),
  studentId: uuidSchema.optional(),
  status: z.enum(["all", "active", "withdrawn"]).optional().default("all"),
  search: z.string().trim().max(100).optional().default(""),
  ...paginationSchema,
});
