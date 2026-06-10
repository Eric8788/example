import { NextRequest, NextResponse } from "next/server";
import { getKnowledgePointDetail, searchKnowledgePoints } from "@/lib/queries/tag-bank";

export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tag = params.get("tag");

  if (tag) {
    return NextResponse.json(getKnowledgePointDetail(tag));
  }

  return NextResponse.json(searchKnowledgePoints(params.get("q") ?? ""));
}
