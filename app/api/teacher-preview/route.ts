import { NextRequest, NextResponse } from "next/server";
import { generateTeacherSet, parseTeacherGenerationParams } from "@/lib/teacher-workflow";

export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get("mode") === "paper" ? "paper" : "assignment";
  return NextResponse.json(generateTeacherSet(parseTeacherGenerationParams(request.nextUrl.searchParams, mode)));
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(body)) {
    if (value != null && typeof value !== "object") params.set(key, String(value));
  }
  const mode = params.get("mode") === "paper" ? "paper" : "assignment";
  return NextResponse.json(generateTeacherSet(parseTeacherGenerationParams(params, mode)));
}
