import { z } from "zod";
import { paginationSchema } from "./common";

export const managedRoleSchema = z.enum(["student", "instructor"]);
export const userStatusSchema = z.enum(["active", "suspended"]);

export const inviteUserSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name must be 120 characters or fewer."),
  email: z
    .string()
    .trim()
    .min(1, "Email is required.")
    .email("Enter a valid email address.")
    .max(255, "Email must be 255 characters or fewer.")
    .transform((v) => v.toLowerCase()),
  role: managedRoleSchema,
});

export const updateUserSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name must be 120 characters or fewer."),
});

export const updateUserStatusSchema = z.object({
  status: userStatusSchema,
});

export const listUsersQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(""),
  status: z.enum(["all", "active", "suspended"]).optional().default("all"),
  ...paginationSchema,
});
