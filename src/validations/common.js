import { z } from "zod";

export const uuidSchema = z.string().uuid("Invalid identifier format.");

export const paginationSchema = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
};
