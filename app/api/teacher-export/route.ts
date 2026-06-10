import { NextRequest, NextResponse } from "next/server";
import { exportTeacherBundle, type TeacherGeneratedSet } from "@/lib/teacher-workflow";

export async function POST(request: NextRequest) {
  const contentType = request.headers.get("content-type") ?? "";
  let plan: TeacherGeneratedSet | null = null;

  if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const payload = form.get("payload");
    if (typeof payload === "string") plan = JSON.parse(payload) as TeacherGeneratedSet;
  } else {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (body.payload && typeof body.payload === "string") plan = JSON.parse(body.payload) as TeacherGeneratedSet;
    else plan = body as TeacherGeneratedSet;
  }

  if (!plan || !Array.isArray(plan.questions)) {
    return NextResponse.json({ error: "A generated plan payload is required." }, { status: 400 });
  }

  const bundle = await exportTeacherBundle(plan);
  return new NextResponse(new Uint8Array(bundle.buffer), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${bundle.filename}"`,
      "x-export-path": encodeURIComponent(bundle.filePath),
    },
  });
}
