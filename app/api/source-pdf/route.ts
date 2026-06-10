import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db/sqlite";

type PaperSourceRow = {
  paper_id: string;
  qp_file: string;
  ms_file: string;
};

export function GET(request: NextRequest) {
  const paperId = request.nextUrl.searchParams.get("paperId")?.trim();
  const kind = request.nextUrl.searchParams.get("kind") === "ms" ? "ms" : "qp";

  if (!paperId) {
    return NextResponse.json({ error: "paperId is required" }, { status: 400 });
  }

  const row = getDb()
    .prepare(
      `
      SELECT paper_id, qp_file, ms_file
      FROM papers
      WHERE paper_id = ?
    `
    )
    .get(paperId) as PaperSourceRow | undefined;

  if (!row) {
    return NextResponse.json({ error: "paper was not found" }, { status: 404 });
  }

  const relativeFile = kind === "qp" ? row.qp_file : row.ms_file;
  const root = process.cwd();
  const absoluteFile = path.resolve(root, relativeFile);
  const relativeToRoot = path.relative(root, absoluteFile);

  if (relativeToRoot.startsWith("..") || path.isAbsolute(relativeToRoot) || !absoluteFile.endsWith(".pdf") || !fs.existsSync(absoluteFile)) {
    return NextResponse.json({ error: "source PDF is not available" }, { status: 404 });
  }

  const file = fs.readFileSync(absoluteFile);
  const filename = path.basename(absoluteFile);
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${filename}"`,
      "cache-control": "private, max-age=3600",
      "x-source-file": encodeURIComponent(relativeFile),
    },
  });
}
