import type { Confidence, QuestionFilter } from "@/lib/queries/types";

export function parseQuestionFilter(params: URLSearchParams): QuestionFilter {
  const primaryOnly = parseBoolean(params.get("primaryOnly"));
  return {
    paperType: parsePaperType(params.get("paperType")),
    sourceType: parseSourceType(params.get("sourceType")),
    component: clean(params.get("component")),
    variant: clean(params.get("variant")),
    paperId: clean(params.get("paperId") ?? params.get("paper")),
    year: parseNumber(params.get("year")),
    yearFrom: parseNumber(params.get("yearFrom")),
    yearTo: parseNumber(params.get("yearTo")),
    season: clean(params.get("season")),
    topic: clean(params.get("topic")),
    subtopic: clean(params.get("subtopic")),
    syllabusRef: clean(params.get("syllabusRef")),
    tagId: clean(params.get("tagId") ?? params.get("tag")),
    knowledgePointText: clean(params.get("knowledgePointText")),
    primaryOnly,
    includeSecondary: !primaryOnly,
    confidence: parseConfidence(params.get("confidence")),
    needsReview: parseBoolean(params.get("needsReview")),
    excludeReview: parseBoolean(params.get("excludeReview")),
    excludeLowConfidence: parseBoolean(params.get("excludeLowConfidence")),
    strictPaperSyllabus: parseBoolean(params.get("strictPaperSyllabus")),
    marksMin: parseNumber(params.get("marksMin")),
    marksMax: parseNumber(params.get("marksMax")),
    keyword: clean(params.get("keyword")),
    metric: parseMetric(params.get("metric")),
    groupBy: parseGroupBy(params.get("groupBy")),
    sortKey: parseSortKey(params.get("sortKey")),
    sortDirection: parseSortDirection(params.get("sortDirection")),
    tableGroup: parseTableGroup(params.get("tableGroup")),
    limit: parseNumber(params.get("limit")),
  };
}

export function parseQuestionFilterObject(value: unknown): QuestionFilter {
  if (!value || typeof value !== "object") return {};
  const object = value as Record<string, unknown>;
  const primaryOnly = Boolean(object.primaryOnly);
  return {
    paperType: parsePaperType(object.paperType),
    sourceType: parseSourceType(object.sourceType),
    component: clean(object.component),
    variant: clean(object.variant),
    paperId: clean(object.paperId ?? object.paper),
    year: parseNumber(object.year),
    yearFrom: parseNumber(object.yearFrom),
    yearTo: parseNumber(object.yearTo),
    season: clean(object.season),
    topic: clean(object.topic),
    subtopic: clean(object.subtopic),
    syllabusRef: clean(object.syllabusRef),
    tagId: clean(object.tagId ?? object.tag),
    knowledgePointText: clean(object.knowledgePointText),
    primaryOnly,
    includeSecondary: !primaryOnly,
    confidence: parseConfidence(object.confidence),
    needsReview: Boolean(object.needsReview),
    excludeReview: Boolean(object.excludeReview),
    excludeLowConfidence: Boolean(object.excludeLowConfidence),
    strictPaperSyllabus: Boolean(object.strictPaperSyllabus),
    marksMin: parseNumber(object.marksMin),
    marksMax: parseNumber(object.marksMax),
    keyword: clean(object.keyword),
    metric: parseMetric(object.metric),
    groupBy: parseGroupBy(object.groupBy),
    sortKey: parseSortKey(object.sortKey),
    sortDirection: parseSortDirection(object.sortDirection),
    tableGroup: parseTableGroup(object.tableGroup),
    limit: parseNumber(object.limit),
  };
}

function clean(value: unknown) {
  const text = String(value ?? "").trim();
  return text || undefined;
}

function parseNumber(value: unknown) {
  if (value == null || value === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function parseBoolean(value: unknown) {
  return value === true || value === "true" || value === "1" || value === "on";
}

function parseConfidence(value: unknown): Confidence | undefined {
  return value === "high" || value === "medium" || value === "low" ? value : undefined;
}

function parsePaperType(value: unknown): QuestionFilter["paperType"] {
  return value === "paper1" || value === "paper2" ? value : undefined;
}

function parseSourceType(value: unknown): QuestionFilter["sourceType"] {
  return value === "past_paper" || value === "specimen" ? value : undefined;
}

function parseMetric(value: unknown): QuestionFilter["metric"] {
  return value === "questions" || value === "marks" ? value : undefined;
}

function parseGroupBy(value: unknown): QuestionFilter["groupBy"] {
  return value === "topic" || value === "subtopic" || value === "section" || value === "paperType" || value === "year" ? value : undefined;
}

function parseSortKey(value: unknown): QuestionFilter["sortKey"] {
  return value === "section" || value === "paper" || value === "question" || value === "marks" || value === "chapter" || value === "confidence" || value === "review" ? value : undefined;
}

function parseSortDirection(value: unknown): QuestionFilter["sortDirection"] {
  return value === "asc" || value === "desc" ? value : undefined;
}

function parseTableGroup(value: unknown): QuestionFilter["tableGroup"] {
  return value === "section" || value === "chapter" || value === "paper" || value === "none" ? value : undefined;
}
