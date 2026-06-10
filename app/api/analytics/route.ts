import { NextRequest, NextResponse } from "next/server";
import { getTeacherCoverage, parseTeacherQuestionFilters } from "@/lib/teacher-workflow";

export function GET(request: NextRequest) {
  return NextResponse.json(getTeacherCoverage(parseTeacherQuestionFilters(request.nextUrl.searchParams)));
}
