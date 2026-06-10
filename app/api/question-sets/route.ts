import { NextRequest, NextResponse } from "next/server";
import { parseQuestionFilter, parseQuestionFilterObject } from "@/lib/filters";
import { createQuestionSet } from "@/lib/question-sets";

export async function POST(request: NextRequest) {
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("application/x-www-form-urlencoded") || contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const params = new URLSearchParams();
    for (const [key, value] of form.entries()) {
      if (typeof value === "string") params.set(key, value);
    }
    const format = params.get("format") === "xlsx" ? "xlsx" : "md";
    const title = params.get("title") ?? undefined;
    const description = params.get("description") ?? undefined;
    const set = createQuestionSet({
      title,
      description,
      filters: parseQuestionFilter(params),
    });

    return NextResponse.redirect(new URL(`/api/question-sets/${set.id}/export?format=${format}`, request.url), 303);
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const set = createQuestionSet({
    title: typeof body.title === "string" ? body.title : undefined,
    description: typeof body.description === "string" ? body.description : undefined,
    filters: parseQuestionFilterObject(body.filters ?? body),
  });

  return NextResponse.json(set, { status: 201 });
}
