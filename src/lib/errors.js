import { NextResponse } from "next/server";

export class AppError extends Error {
  constructor(message, status = 400, code = "BAD_REQUEST", details = undefined) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function jsonOk(data, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function jsonError(message, status = 400, details = undefined) {
  const payload = { ok: false, error: message };
  if (details !== undefined) {
    payload.details = details;
  }
  return NextResponse.json(payload, { status });
}

/**
 * Converts known Supabase / Postgres / Zod / AppError exceptions into safe JSON responses
 * without leaking internal stack traces, SQL details, or secrets.
 */
export function handleApiError(error, context = "Operation failed") {
  if (error instanceof AppError) {
    return jsonError(error.message, error.status, error.details);
  }

  if (error?.name === "ZodError" && Array.isArray(error.issues)) {
    const fieldErrors = {};
    for (const issue of error.issues) {
      const key = issue.path?.join(".") || "_root";
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return jsonError("Please check your input and try again.", 400, fieldErrors);
  }

  const pgCode = error?.code;
  if (pgCode === "23505") {
    return jsonError("A matching record already exists.", 409);
  }
  if (pgCode === "23514") {
    return jsonError(
      error?.message || "This operation violates a data integrity rule.",
      400
    );
  }
  if (pgCode === "23503") {
    return jsonError("Referenced record does not exist.", 400);
  }
  if (pgCode === "P0002") {
    return jsonError(error?.message || "Requested record was not found.", 404);
  }
  if (pgCode === "22P02") {
    return jsonError("Invalid identifier or field format.", 400);
  }
  if (pgCode === "42501") {
    return jsonError("You do not have permission to perform this action.", 403);
  }

  console.error(`[API_ERROR] ${context}:`, error?.code || error?.name || "UNKNOWN");
  return jsonError("An unexpected server error occurred. Please try again.", 500);
}
