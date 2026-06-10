import { NextRequest, NextResponse } from "next/server";
import { parseQuestionFilterObject } from "@/lib/filters";
import { previewQuestionSet } from "@/lib/question-sets";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const filters = parseQuestionFilterObject(body.filters ?? body);
  return NextResponse.json(previewQuestionSet(filters));
}
