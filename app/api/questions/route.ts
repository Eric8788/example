import { NextRequest, NextResponse } from "next/server";
import { searchQuestions } from "@/lib/queries/tag-bank";
import { parseTeacherQuestionFilters } from "@/lib/teacher-workflow";

export function GET(request: NextRequest) {
  const filters = parseTeacherQuestionFilters(request.nextUrl.searchParams);
  return NextResponse.json(searchQuestions(filters));
}
