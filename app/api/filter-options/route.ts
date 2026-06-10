import { NextResponse } from "next/server";
import { getFilterOptions } from "@/lib/queries/tag-bank";

export function GET() {
  return NextResponse.json(getFilterOptions());
}
