import { NextResponse } from "next/server";
import { getReviewQueue } from "@/lib/queries/tag-bank";

export function GET() {
  return NextResponse.json(getReviewQueue());
}
