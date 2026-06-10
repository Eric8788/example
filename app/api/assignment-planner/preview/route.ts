import { NextRequest, NextResponse } from "next/server";
import { parseAssignmentPlannerParams, generateAssignmentPlan } from "@/lib/assignment-planner";

export function GET(request: NextRequest) {
  return NextResponse.json(generateAssignmentPlan(parseAssignmentPlannerParams(request.nextUrl.searchParams)));
}

