import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { exportQuestionSet } from "@/lib/question-sets";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const format = request.nextUrl.searchParams.get("format") === "xlsx" ? "xlsx" : "md";
  const exportRecord = await exportQuestionSet(Number(id), format);
  const file = fs.readFileSync(exportRecord.filePath);
  const filename = path.basename(exportRecord.filePath);
  const contentType =
    format === "xlsx"
      ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      : "text/markdown; charset=utf-8";

  return new NextResponse(file, {
    headers: {
      "content-type": contentType,
      "content-disposition": `attachment; filename="${filename}"`,
      "x-export-path": encodeURIComponent(exportRecord.filePath),
    },
  });
}
