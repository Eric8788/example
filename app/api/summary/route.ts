import { NextResponse } from "next/server";
import { getDashboardSummary } from "@/lib/queries/tag-bank";

export function GET() {
  return NextResponse.json(getDashboardSummary());
}
