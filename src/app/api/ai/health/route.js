import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { checkOllamaHealth } from "@/services/ollama-service";

export const runtime = "nodejs";

export async function GET() {
  const { errorResponse } = await requireAdminApi();
  if (errorResponse) return errorResponse;

  const { status, payload } = await checkOllamaHealth();
  return NextResponse.json(payload, { status });
}
