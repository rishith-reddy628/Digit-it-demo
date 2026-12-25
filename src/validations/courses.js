import { z } from "zod";
import { paginationSchema, uuidSchema } from "./common";

export const courseStatusSchema = z.enum(["draft", "active", "archived"]);

export const createCourseSchema = z.object({
  courseCode: z
    .string()
    .trim()
    .min(2, "Course code must be at least 2 characters.")
    .max(30, "Course code must be 30 characters or fewer.")
    .regex(
      /^[A-Za-z0-9][A-Za-z0-9-_ ]*$/,
      "Course code can only contain letters, numbers, spaces, hyphens, and underscores."
    )
    .transform((v) => v.toUpperCase()),
  title: z
    .string()
    .trim()
    .min(2, "Course title must be at least 2 characters.")
    .max(160, "Course title must be 160 characters or fewer."),
  description: z
    .string()
    .trim()
    .max(2000, "Description must be 2000 characters or fewer.")
    .optional()
    .default(""),
  status: courseStatusSchema.optional().default("draft"),
});

export const updateCourseSchema = z.object({
  courseCode: z
    .string()
    .trim()
    .min(2, "Course code must be at least 2 characters.")
    .max(30, "Course code must be 30 characters or fewer.")
    .regex(
      /^[A-Za-z0-9][A-Za-z0-9-_ ]*$/,
      "Course code can only contain letters, numbers, spaces, hyphens, and underscores."
    )
    .transform((v) => v.toUpperCase())
    .optional(),
  title: z
    .string()
    .trim()
    .min(2, "Course title must be at least 2 characters.")
    .max(160, "Course title must be 160 characters or fewer.")
    .optional(),
  description: z
    .string()
    .trim()
    .max(2000, "Description must be 2000 characters or fewer.")
    .optional(),
  status: courseStatusSchema.optional(),
});

export const updateCourseStatusSchema = z.object({
  status: courseStatusSchema,
});

export const assignInstructorSchema = z.object({
  instructorId: uuidSchema,
});

export const listCoursesQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(""),
  status: z.enum(["all", "draft", "active", "archived"]).optional().default("all"),
  ...paginationSchema,
});
