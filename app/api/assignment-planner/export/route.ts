import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { exportAssignmentPlanXlsx, parseAssignmentPlannerParams } from "@/lib/assignment-planner";

export async function GET(request: NextRequest) {
  return exportFromParams(request, request.nextUrl.searchParams);
}

export async function POST(request: NextRequest) {
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const params = new URLSearchParams();
    for (const [key, value] of form.entries()) {
      if (typeof value === "string") params.set(key, value);
    }
    return exportFromParams(request, params);
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(body)) {
    if (value != null && typeof value !== "object") params.set(key, String(value));
  }
  return exportFromParams(request, params);
}

async function exportFromParams(_request: NextRequest, params: URLSearchParams) {
  const { filePath } = await exportAssignmentPlanXlsx(parseAssignmentPlannerParams(params));
  const file = fs.readFileSync(filePath);
  const filename = path.basename(filePath);

  return new NextResponse(file, {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${filename}"`,
      "x-export-path": encodeURIComponent(filePath),
    },
  });
}

