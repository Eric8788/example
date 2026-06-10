import { NextRequest, NextResponse } from "next/server";
import type { TeacherGeneratedSet } from "@/lib/teacher-workflow";

export function GET(request: NextRequest) {
  const payload = request.nextUrl.searchParams.get("payload");
  if (!payload) return NextResponse.json({ error: "payload is required" }, { status: 400 });
  return NextResponse.json(JSON.parse(payload) as TeacherGeneratedSet);
}
