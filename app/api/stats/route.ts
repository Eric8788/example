import { NextRequest, NextResponse } from "next/server";
import { parseQuestionFilter } from "@/lib/filters";
import { getAnalytics, getStats } from "@/lib/queries/tag-bank";

export function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.size > 0) {
    return NextResponse.json(getAnalytics(parseQuestionFilter(request.nextUrl.searchParams)));
  }

  return NextResponse.json(getStats());
}
