import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { parseQuestionFilter } from "@/lib/filters";
import { getAnalytics, getFilterOptions, searchQuestions } from "@/lib/queries/tag-bank";
import type { Analytics, FilterOptions, QuestionFilter, QuestionRow } from "@/lib/queries/types";

export type TeacherPaperType = "paper1" | "paper2";
export type TeacherGenerationMode = "assignment" | "paper";
export type TeacherBasis = "subchapter" | "knowledgePoint";

export type TeacherBucket = {
  key: string;
  label: string;
  topic: string;
  historicalMarks: number;
  historicalQuestions: number;
  historicalShare: number;
  requestedShare: number;
  targetMarks: number;
  selectedMarks: number;
  selectedQuestions: number;
};

export type TeacherGeneratedQuestion = {
  key: string;
  bucketKey: string;
  bucketLabel: string;
  question: QuestionRow;
  replacementCandidates: QuestionRow[];
};

export type ShortageAdjustment = {
  bucketKey: string;
  bucketLabel: string;
  targetMarks: number;
  selectedMarks: number;
  missingMarks: number;
  redistributedTo: string[];
};

export type TeacherGenerationInput = {
  mode: TeacherGenerationMode;
  paperType: TeacherPaperType;
  targetMarks: number;
  yearFrom?: number;
  yearTo?: number;
  sourceType?: "past_paper" | "specimen";
  includeSpecimen?: boolean;
  includeReview?: boolean;
  includeLowConfidence?: boolean;
  includeMismatches?: boolean;
  sections: string[];
  ratioText?: string;
  knowledgePointText?: string;
  keyword?: string;
  title?: string;
  basis: TeacherBasis;
};

export type TeacherGeneratedSet = {
  title: string;
  mode: TeacherGenerationMode;
  paperType: TeacherPaperType;
  basis: TeacherBasis;
  targetMarks: number;
  actualMarks: number;
  actualQuestions: number;
  exactTarget: boolean;
  filters: QuestionFilter;
  buckets: TeacherBucket[];
  questions: TeacherGeneratedQuestion[];
  warnings: string[];
  shortageAdjustments: ShortageAdjustment[];
  excludedSummary: ExcludedSummary;
};

export type ExcludedSummary = {
  totalBeforeTeacherDefaults: number;
  totalAfterTeacherDefaults: number;
  excludedTotal: number;
  lowConfidence: number;
  needsReview: number;
  paperSyllabusMismatch: number;
};

const workspaceRoot = /* turbopackIgnore: true */ process.cwd();
const exportDir = path.join(workspaceRoot, "outputs", "teacher_exports");
const confidenceRank = { high: 3, medium: 2, low: 1 };
const defaultYearFrom = 2023;
const defaultYearTo = 2025;
const pageTextCache = new Map<string, Promise<string>>();

export const paperRules = {
  paper1: {
    label: "Paper 1",
    components: ["1", "11", "12", "13"],
    chapters: [1, 2, 3, 4, 5, 6],
    defaultSection: "3.1",
  },
  paper2: {
    label: "Paper 2",
    components: ["2", "21", "22", "23"],
    chapters: [7, 8, 9, 10],
    defaultSection: "8.2",
  },
} satisfies Record<TeacherPaperType, { label: string; components: string[]; chapters: number[]; defaultSection: string }>;

export function paramsFromObject(object: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(object)) {
    if (Array.isArray(value)) {
      if (value[0]) params.set(key, value[0]);
    } else if (value) {
      params.set(key, value);
    }
  }
  return params;
}

export function parseTeacherGenerationParams(
  params: URLSearchParams,
  mode: TeacherGenerationMode,
  defaults: Partial<TeacherGenerationInput> = {}
): TeacherGenerationInput {
  const paperType = parsePaperType(params.get("paperType")) ?? defaults.paperType ?? "paper1";
  const targetMarks = parseTargetMarks(params.get("targetMarks"), defaults.targetMarks ?? (mode === "paper" ? 75 : 30), mode);
  const includeSpecimen = parseBoolean(params.get("includeSpecimen")) || Boolean(defaults.includeSpecimen);
  const sectionsText = clean(params.get("sections")) ?? defaults.sections?.join(",") ?? "";
  return {
    mode,
    paperType,
    targetMarks,
    yearFrom: parseNumber(params.get("yearFrom")) ?? defaults.yearFrom ?? defaultYearFrom,
    yearTo: parseNumber(params.get("yearTo")) ?? defaults.yearTo ?? defaultYearTo,
    sourceType: includeSpecimen ? undefined : "past_paper",
    includeSpecimen,
    includeReview: parseBoolean(params.get("includeReview")) || Boolean(defaults.includeReview),
    includeLowConfidence: parseBoolean(params.get("includeLowConfidence")) || Boolean(defaults.includeLowConfidence),
    includeMismatches: false,
    sections: parseSectionList(sectionsText),
    ratioText: clean(params.get("ratioText")) ?? defaults.ratioText,
    knowledgePointText: clean(params.get("knowledgePointText")) ?? defaults.knowledgePointText,
    keyword: clean(params.get("keyword")) ?? defaults.keyword,
    title: clean(params.get("title")) ?? defaults.title,
    basis: parseBasis(params.get("basis")) ?? defaults.basis ?? "subchapter",
  };
}

export function teacherFilters(input: {
  paperType: TeacherPaperType;
  yearFrom?: number;
  yearTo?: number;
  sourceType?: "past_paper" | "specimen";
  includeReview?: boolean;
  includeLowConfidence?: boolean;
  includeMismatches?: boolean;
  syllabusRef?: string;
  keyword?: string;
  knowledgePointText?: string;
  limit?: number;
}): QuestionFilter {
  return {
    paperType: input.paperType,
    yearFrom: input.yearFrom,
    yearTo: input.yearTo,
    sourceType: input.sourceType,
    syllabusRef: input.syllabusRef,
    keyword: input.keyword,
    knowledgePointText: input.knowledgePointText,
    excludeReview: !input.includeReview,
    excludeLowConfidence: !input.includeLowConfidence,
    strictPaperSyllabus: true,
    metric: "marks",
    limit: input.limit ?? 2000,
  };
}

export function parseTeacherQuestionFilters(params: URLSearchParams): QuestionFilter {
  const parsed = parseQuestionFilter(params);
  const paperType = parsed.paperType ?? "paper1";
  const includeSpecimen = params.has("includeSpecimen");
  return {
    ...parsed,
    paperType,
    yearFrom: parsed.yearFrom ?? defaultYearFrom,
    yearTo: parsed.yearTo ?? defaultYearTo,
    sourceType: includeSpecimen ? undefined : (parsed.sourceType ?? "past_paper"),
    excludeReview: params.has("includeReview") ? false : true,
    excludeLowConfidence: params.has("includeLowConfidence") ? false : true,
    strictPaperSyllabus: true,
    metric: "marks",
    limit: parsed.limit ?? 300,
  };
}

export function getTeacherFilterOptions(paperType: TeacherPaperType): FilterOptions {
  const options = getFilterOptions();
  return {
    ...options,
    components: options.components.filter((component) => paperRules[paperType].components.includes(component)),
    topics: options.topics.filter((topic) => allowedTopic(topic, paperType)),
    subtopics: options.subtopics.filter((subtopic) => allowedSection(sectionFromLabel(subtopic), paperType)),
    syllabusSections: options.syllabusSections.filter((section) => allowedSection(section.section, paperType)),
    tags: options.tags.filter((tag) => allowedSection(sectionFromLabel(tag.subtopic) || sectionFromRefs(tag.topic), paperType)),
  };
}

export function getTeacherCoverage(filters: QuestionFilter) {
  const analytics = getAnalytics(filters);
  const sectionTotal = sumRows(analytics.sections);
  const kpTotal = sumRows(analytics.knowledgePoints);
  const topicTotal = sumRows(analytics.topics);
  return {
    ...analytics,
    weightedSectionTotal: sectionTotal,
    weightedKnowledgePointTotal: kpTotal,
    weightedTopicTotal: topicTotal,
    topics: analytics.topics.map((row) => ({ ...row, marksPct: pct(row.marksTotal, topicTotal) })),
    sections: analytics.sections.map((row) => ({ ...row, marksPct: pct(row.marksTotal, sectionTotal) })),
    knowledgePoints: analytics.knowledgePoints.map((row) => ({ ...row, marksPct: pct(row.marksTotal, kpTotal) })),
    excludedSummary: getExcludedSummary(filters),
  };
}

export function getExcludedSummary(filters: QuestionFilter): ExcludedSummary {
  const baseFilters: QuestionFilter = {
    ...filters,
    excludeReview: false,
    excludeLowConfidence: false,
    strictPaperSyllabus: false,
    limit: 2000,
  };
  const all = searchQuestions(baseFilters);
  const included = searchQuestions({ ...filters, limit: 2000 });
  return {
    totalBeforeTeacherDefaults: all.length,
    totalAfterTeacherDefaults: included.length,
    excludedTotal: Math.max(all.length - included.length, 0),
    lowConfidence: all.filter((question) => question.confidence === "low").length,
    needsReview: all.filter((question) => question.needsReview).length,
    paperSyllabusMismatch: all.filter((question) => !questionMatchesPaperRule(question)).length,
  };
}

export function generateTeacherSet(input: TeacherGenerationInput): TeacherGeneratedSet {
  const filters = teacherFilters({
    paperType: input.paperType,
    yearFrom: input.yearFrom,
    yearTo: input.yearTo,
    sourceType: input.sourceType,
    includeReview: input.includeReview,
    includeLowConfidence: input.includeLowConfidence,
    includeMismatches: false,
    keyword: input.keyword,
    knowledgePointText: input.knowledgePointText,
    limit: 2000,
  });
  const coverage = getTeacherCoverage(filters);
  const ratioMap = parseRatioText(input.ratioText);
  const requestedSections = input.sections.filter((section) => allowedSection(section, input.paperType));
  const primaryBuckets = allocateBuckets(buildBuckets(coverage, input.basis, input.paperType, requestedSections, ratioMap), input.targetMarks);
  const buckets = addSupplementalBuckets(primaryBuckets, coverage, input.basis, input.paperType);
  const candidates = searchQuestions(filters).filter((question) => candidateMatchesBuckets(question, buckets, input.basis));
  const selected = selectQuestions(candidates, buckets, input.targetMarks, input.basis);
  const actualMarks = sumQuestionMarks(selected.map((item) => item.question));
  const shortageAdjustments = buildShortageAdjustments(primaryBuckets, selected);
  const warnings = buildWarnings(input, buckets, selected, candidates.length, actualMarks, shortageAdjustments);
  const withReplacements = selected.map((item) => ({
    ...item,
    replacementCandidates: findReplacementCandidates(item, candidates, selected, input.basis),
  }));

  return {
    title: input.title?.trim() || defaultGeneratedTitle(input),
    mode: input.mode,
    paperType: input.paperType,
    basis: input.basis,
    targetMarks: input.targetMarks,
    actualMarks,
    actualQuestions: selected.length,
    exactTarget: actualMarks === input.targetMarks,
    filters,
    buckets: buckets.map((bucket) => ({
      ...bucket,
      selectedMarks: sumQuestionMarks(selected.filter((item) => item.bucketKey === bucket.key).map((item) => item.question)),
      selectedQuestions: selected.filter((item) => item.bucketKey === bucket.key).length,
    })),
    questions: withReplacements,
    warnings,
    shortageAdjustments,
    excludedSummary: getExcludedSummary(filters),
  };
}

export function planFromSelectedKeys(plan: TeacherGeneratedSet, selectedKeys: string[]): TeacherGeneratedSet {
  if (!selectedKeys.length) return plan;
  const pool = searchQuestions({ ...plan.filters, limit: 2000 });
  const byKey = new Map(pool.map((question) => [questionKey(question), question]));
  const selectedQuestions = selectedKeys.map((key) => byKey.get(key)).filter((question): question is QuestionRow => Boolean(question));
  const selected = selectedQuestions.map((question) => {
    const bucket = bestBucketForQuestion(question, plan.buckets, plan.basis, new Map());
    return {
      key: questionKey(question),
      bucketKey: bucket?.key ?? firstSection(question),
      bucketLabel: bucket?.label ?? firstSection(question),
      question,
      replacementCandidates: [] as QuestionRow[],
    };
  });
  const actualMarks = sumQuestionMarks(selected.map((item) => item.question));
  return {
    ...plan,
    actualMarks,
    actualQuestions: selected.length,
    exactTarget: actualMarks === plan.targetMarks,
    questions: selected,
    buckets: plan.buckets.map((bucket) => ({
      ...bucket,
      selectedMarks: sumQuestionMarks(selected.filter((item) => item.bucketKey === bucket.key).map((item) => item.question)),
      selectedQuestions: selected.filter((item) => item.bucketKey === bucket.key).length,
    })),
    warnings: actualMarks === plan.targetMarks ? plan.warnings : [`Selected export is ${actualMarks} marks against a ${plan.targetMarks}-mark target.`, ...plan.warnings],
    shortageAdjustments: buildShortageAdjustments(plan.buckets, selected),
  };
}

export async function exportTeacherBundle(plan: TeacherGeneratedSet) {
  fs.mkdirSync(exportDir, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const safeTitle = slug(plan.title);
  const base = `${safeTitle}-${timestamp}`;
  const xlsxBuffer = await renderTeacherXlsx(plan);
  const qpPdfBuffer = await renderSourcePagesPdf(plan.questions.map((item) => item.question), "qp");
  const msPdfBuffer = await renderSourcePagesPdf(plan.questions.map((item) => item.question), "ms");

  const xlsxName = `${base}.xlsx`;
  const qpName = `${base}-qp-source-pages.pdf`;
  const msName = `${base}-ms-source-pages.pdf`;
  const zipName = `${base}-export-bundle.zip`;
  const zip = new JSZip();
  zip.file(xlsxName, xlsxBuffer);
  zip.file(qpName, qpPdfBuffer);
  zip.file(msName, msPdfBuffer);
  zip.file(`${base}-readme.txt`, bundleReadme(plan, xlsxName, qpName, msName));
  const zipBuffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });

  const filePath = path.join(exportDir, zipName);
  fs.writeFileSync(path.join(exportDir, xlsxName), xlsxBuffer);
  fs.writeFileSync(path.join(exportDir, qpName), qpPdfBuffer);
  fs.writeFileSync(path.join(exportDir, msName), msPdfBuffer);
  fs.writeFileSync(filePath, zipBuffer);

  return {
    filePath,
    filename: zipName,
    buffer: zipBuffer,
  };
}

function buildBuckets(
  coverage: ReturnType<typeof getTeacherCoverage>,
  basis: TeacherBasis,
  paperType: TeacherPaperType,
  sections: string[],
  ratioMap: Map<string, number>
): TeacherBucket[] {
  const selectedSectionSet = new Set(sections.map(normalizeSection).filter(Boolean));
  const ratioKeys = new Set([...ratioMap.keys()].map(normalizeSection).filter(Boolean));
  const sectionFilter = selectedSectionSet.size ? selectedSectionSet : ratioKeys;

  if (basis === "knowledgePoint") {
    return coverage.knowledgePoints
      .filter((row) => allowedSection(firstSectionFromText(row.subtopic) || firstSectionFromText(row.topic), paperType))
      .filter((row) => !sectionFilter.size || sectionFilter.has(firstSectionFromText(row.subtopic)))
      .map((row) => ({
        key: row.tagId,
        label: row.knowledgePointCn,
        topic: row.subtopic || row.topic,
        historicalMarks: row.marksTotal,
        historicalQuestions: row.questionCount,
        historicalShare: row.marksPct,
        requestedShare: ratioMap.get(row.tagId) ?? ratioMap.get(firstSectionFromText(row.subtopic)) ?? 0,
        targetMarks: 0,
        selectedMarks: 0,
        selectedQuestions: 0,
      }));
  }

  return coverage.sections
    .filter((row) => allowedSection(row.section, paperType))
    .filter((row) => !sectionFilter.size || sectionFilter.has(row.section))
    .map((row) => ({
      key: row.section,
      label: `${row.section} ${cleanSectionLabel(row.label)}`,
      topic: row.topic,
      historicalMarks: row.marksTotal,
      historicalQuestions: row.questionCount,
      historicalShare: row.marksPct,
      requestedShare: ratioMap.get(row.section) ?? 0,
      targetMarks: 0,
      selectedMarks: 0,
      selectedQuestions: 0,
    }));
}

function addSupplementalBuckets(
  primaryBuckets: TeacherBucket[],
  coverage: ReturnType<typeof getTeacherCoverage>,
  basis: TeacherBasis,
  paperType: TeacherPaperType
) {
  const existing = new Set(primaryBuckets.map((bucket) => bucket.key));
  const supplemental = buildBuckets(coverage, basis, paperType, [], new Map())
    .filter((bucket) => !existing.has(bucket.key))
    .map((bucket) => ({
      ...bucket,
      requestedShare: 0,
      targetMarks: 0,
      selectedMarks: 0,
      selectedQuestions: 0,
    }));
  return [...primaryBuckets, ...supplemental];
}

function allocateBuckets(sourceBuckets: TeacherBucket[], targetMarks: number): TeacherBucket[] {
  const usable = sourceBuckets.filter((bucket) => bucket.historicalMarks > 0 || bucket.requestedShare > 0);
  const ratioTotal = usable.reduce((sum, bucket) => sum + bucket.requestedShare, 0);
  const historicalTotal = usable.reduce((sum, bucket) => sum + bucket.historicalMarks, 0);
  const withExact = usable.map((bucket) => {
    const share = ratioTotal > 0 ? bucket.requestedShare / ratioTotal : bucket.historicalMarks / Math.max(historicalTotal, 1);
    const exact = share * targetMarks;
    return {
      ...bucket,
      requestedShare: Number((share * 100).toFixed(2)),
      targetMarks: Math.floor(exact),
      remainder: exact - Math.floor(exact),
    };
  });

  let remaining = targetMarks - withExact.reduce((sum, bucket) => sum + bucket.targetMarks, 0);
  for (const bucket of [...withExact].sort((a, b) => b.remainder - a.remainder || compareNatural(a.key, b.key))) {
    if (remaining <= 0) break;
    bucket.targetMarks += 1;
    remaining -= 1;
  }

  return withExact.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    topic: bucket.topic,
    historicalMarks: bucket.historicalMarks,
    historicalQuestions: bucket.historicalQuestions,
    historicalShare: bucket.historicalShare,
    requestedShare: bucket.requestedShare,
    targetMarks: bucket.targetMarks,
    selectedMarks: bucket.selectedMarks,
    selectedQuestions: bucket.selectedQuestions,
  }));
}

function selectQuestions(candidates: QuestionRow[], buckets: TeacherBucket[], targetMarks: number, basis: TeacherBasis): TeacherGeneratedQuestion[] {
  const selected: TeacherGeneratedQuestion[] = [];
  const used = new Set<string>();
  const usedTags = new Set<string>();
  const selectedMarks = new Map<string, number>();
  const sortedBuckets = [...buckets].filter((bucket) => bucket.targetMarks > 0).sort((a, b) => b.targetMarks - a.targetMarks || compareNatural(a.key, b.key));

  for (const bucket of sortedBuckets) {
    let guard = 0;
    while ((selectedMarks.get(bucket.key) ?? 0) < bucket.targetMarks && guard < 40) {
      guard += 1;
      const remaining = bucket.targetMarks - (selectedMarks.get(bucket.key) ?? 0);
      const next = candidates
        .filter((question) => !used.has(questionKey(question)))
        .filter((question) => questionMatchesBucket(question, bucket.key, basis))
        .sort((a, b) => scoreCandidate(a, remaining, usedTags, selected) - scoreCandidate(b, remaining, usedTags, selected))[0];
      if (!next) break;
      addSelected(next, bucket, selected, used, usedTags, selectedMarks);
      if (sumQuestionMarks(selected.map((item) => item.question)) >= targetMarks) break;
    }
  }

  let actual = sumQuestionMarks(selected.map((item) => item.question));
  if (actual < targetMarks) {
    for (const question of candidates
      .filter((item) => !used.has(questionKey(item)))
      .sort((a, b) => scoreCandidate(a, targetMarks - actual, usedTags, selected) - scoreCandidate(b, targetMarks - actual, usedTags, selected))) {
      const bucket = bestBucketForQuestion(question, buckets, basis, selectedMarks);
      if (!bucket) continue;
      addSelected(question, bucket, selected, used, usedTags, selectedMarks);
      actual = sumQuestionMarks(selected.map((item) => item.question));
      if (actual >= targetMarks) break;
    }
  }

  return selected.sort((a, b) => compareNatural(a.bucketKey, b.bucketKey) || compareNatural(a.question.paperId, b.question.paperId) || questionNumber(a.question.questionRef) - questionNumber(b.question.questionRef));
}

function addSelected(
  question: QuestionRow,
  bucket: TeacherBucket,
  selected: TeacherGeneratedQuestion[],
  used: Set<string>,
  usedTags: Set<string>,
  selectedMarks: Map<string, number>
) {
  used.add(questionKey(question));
  for (const tag of tagIds(question)) usedTags.add(tag);
  selectedMarks.set(bucket.key, (selectedMarks.get(bucket.key) ?? 0) + wholeMarks(question));
  selected.push({
    key: questionKey(question),
    bucketKey: bucket.key,
    bucketLabel: bucket.label,
    question,
    replacementCandidates: [],
  });
}

function scoreCandidate(question: QuestionRow, remaining: number, usedTags: Set<string>, selected: TeacherGeneratedQuestion[]) {
  const repeatTagPenalty = tagIds(question).some((tag) => usedTags.has(tag)) ? 30 : 0;
  const samePaperPenalty = selected.some((item) => item.question.paperId === question.paperId) ? 5 : 0;
  const overshootPenalty = wholeMarks(question) > remaining ? 12 : 0;
  return (
    Math.abs(wholeMarks(question) - remaining) * 6 +
    repeatTagPenalty +
    samePaperPenalty +
    overshootPenalty -
    confidenceRank[question.confidence] * 2 -
    question.confidenceScore -
    question.year / 10000
  );
}

function findReplacementCandidates(
  item: TeacherGeneratedQuestion,
  candidates: QuestionRow[],
  selected: TeacherGeneratedQuestion[],
  basis: TeacherBasis
) {
  const selectedKeys = new Set(selected.map((entry) => questionKey(entry.question)));
  return candidates
    .filter((question) => questionKey(question) !== questionKey(item.question))
    .filter((question) => !selectedKeys.has(questionKey(question)))
    .filter((question) => questionMatchesBucket(question, item.bucketKey, basis))
    .sort((a, b) => {
      const aSamePaper = a.paperId === item.question.paperId ? 1 : 0;
      const bSamePaper = b.paperId === item.question.paperId ? 1 : 0;
      return (
        Math.abs(wholeMarks(a) - wholeMarks(item.question)) - Math.abs(wholeMarks(b) - wholeMarks(item.question))
        || aSamePaper - bSamePaper
        || b.year - a.year
      );
    })
    .slice(0, 4);
}

function buildShortageAdjustments(primaryBuckets: TeacherBucket[], selected: TeacherGeneratedQuestion[]): ShortageAdjustment[] {
  const selectedByBucket = new Map<string, number>();
  const supplemental = new Map<string, number>();
  for (const item of selected) {
    const marks = wholeMarks(item.question);
    selectedByBucket.set(item.bucketKey, (selectedByBucket.get(item.bucketKey) ?? 0) + marks);
    if (!primaryBuckets.some((bucket) => bucket.key === item.bucketKey)) {
      supplemental.set(item.bucketLabel, (supplemental.get(item.bucketLabel) ?? 0) + marks);
    }
  }

  const redistributedTo = [...supplemental.entries()].map(([label, marks]) => `${label} (${marks} marks)`);
  return primaryBuckets
    .filter((bucket) => bucket.targetMarks > 0)
    .map((bucket) => {
      const selectedMarks = selectedByBucket.get(bucket.key) ?? 0;
      return {
        bucketKey: bucket.key,
        bucketLabel: bucket.label,
        targetMarks: bucket.targetMarks,
        selectedMarks,
        missingMarks: Math.max(bucket.targetMarks - selectedMarks, 0),
        redistributedTo,
      };
    })
    .filter((item) => item.missingMarks > 0);
}

function buildWarnings(
  input: TeacherGenerationInput,
  buckets: TeacherBucket[],
  selected: TeacherGeneratedQuestion[],
  candidateCount: number,
  actualMarks: number,
  shortageAdjustments: ShortageAdjustment[]
) {
  const warnings: string[] = [];
  if (!buckets.length) warnings.push("No matching syllabus sections were found for this Paper and year range.");
  if (!candidateCount) warnings.push("No candidate questions remain after teacher defaults and filters.");
  if (actualMarks !== input.targetMarks) warnings.push(`Generated ${actualMarks} marks against a ${input.targetMarks}-mark target; adjust ratios or include more years.`);
  for (const adjustment of shortageAdjustments) {
    warnings.push(
      `${adjustment.bucketLabel} has limited available questions: target ${adjustment.targetMarks}, selected ${adjustment.selectedMarks}; ${adjustment.missingMarks} marks were redistributed.`
    );
  }
  for (const bucket of buckets) {
    const selectedMarks = sumQuestionMarks(selected.filter((item) => item.bucketKey === bucket.key).map((item) => item.question));
    if (bucket.targetMarks > 0 && selectedMarks < Math.max(1, bucket.targetMarks - 2)) {
      warnings.push(`${bucket.label} has limited available questions: target ${bucket.targetMarks}, selected ${selectedMarks}.`);
    }
  }
  if (!input.includeReview) warnings.push("Low-confidence/review and Paper-section mismatch rows are excluded by default.");
  return [...new Set(warnings)];
}

async function renderSourcePagesPdf(questions: QuestionRow[], kind: "qp" | "ms") {
  const output = await PDFDocument.create();
  await addSourceIndexPages(output, questions, kind);
  const copied = new Set<string>();
  for (const question of questions) {
    const file = kind === "qp" ? question.qpFile : question.msFile;
    const page = kind === "qp" ? question.qpPdfPage : question.msPdfPage;
    const key = `${file}:${page}`;
    if (copied.has(key)) continue;
    copied.add(key);
    const sourcePath = path.join(workspaceRoot, file);
    if (!fs.existsSync(sourcePath) || page <= 0) continue;
    const source = await PDFDocument.load(fs.readFileSync(sourcePath));
    if (page > source.getPageCount()) continue;
    const [copiedPage] = await output.copyPages(source, [page - 1]);
    output.addPage(copiedPage);
  }
  if (output.getPageCount() === 0) {
    const page = output.addPage([595, 842]);
    const font = await output.embedFont(StandardFonts.Helvetica);
    page.drawText("No source pages were available for this export.", {
      x: 48,
      y: 780,
      size: 12,
      font,
      color: rgb(0.1, 0.1, 0.1),
    });
  }
  return Buffer.from(await output.save());
}

async function addSourceIndexPages(output: PDFDocument, questions: QuestionRow[], kind: "qp" | "ms") {
  const font = await output.embedFont(StandardFonts.Helvetica);
  const bold = await output.embedFont(StandardFonts.HelveticaBold);
  const title = kind === "qp" ? "0478 Question Paper Source Pages" : "0478 Mark Scheme Source Pages";
  const subtitle = kind === "qp" ? "Original QP pages copied after this index." : "Original MS pages copied after this index.";
  const rows = questions.map((question, index) => {
    const file = kind === "qp" ? question.qpFile : question.msFile;
    const page = kind === "qp" ? question.qpPdfPage : question.msPdfPage;
    return `${index + 1}. ${question.paperId} ${question.questionRef} | ${question.marksTotal} marks | ${file} | p${page}`;
  });

  const rowsPerPage = 30;
  const pageCount = Math.max(Math.ceil(rows.length / rowsPerPage), 1);
  for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
    const page = output.addPage([595, 842]);
    page.drawText(title, { x: 48, y: 790, size: 16, font: bold, color: rgb(0.08, 0.12, 0.2) });
    page.drawText(subtitle, { x: 48, y: 766, size: 10, font, color: rgb(0.35, 0.4, 0.48) });
    page.drawText(`Index page ${pageIndex + 1} of ${pageCount}`, { x: 48, y: 748, size: 9, font, color: rgb(0.35, 0.4, 0.48) });
    const slice = rows.slice(pageIndex * rowsPerPage, (pageIndex + 1) * rowsPerPage);
    if (!slice.length) {
      page.drawText("No selected questions.", { x: 48, y: 710, size: 11, font, color: rgb(0.1, 0.1, 0.1) });
      continue;
    }
    slice.forEach((row, rowIndex) => {
      page.drawText(row.slice(0, 112), {
        x: 48,
        y: 718 - rowIndex * 21,
        size: 9,
        font,
        color: rgb(0.1, 0.1, 0.1),
      });
    });
  }
}

async function extractSourcePageText(question: QuestionRow, kind: "qp" | "ms") {
  const file = kind === "qp" ? question.qpFile : question.msFile;
  const page = kind === "qp" ? question.qpPdfPage : question.msPdfPage;
  const key = `${file}:${page}`;
  if (!pageTextCache.has(key)) pageTextCache.set(key, extractPdfPageText(file, page));
  return pageTextCache.get(key) ?? "";
}

async function extractPdfPageText(file: string, pageNumber: number) {
  try {
    const sourcePath = path.join(workspaceRoot, file);
    if (!fs.existsSync(sourcePath) || pageNumber <= 0) return "";
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const data = new Uint8Array(fs.readFileSync(sourcePath));
    const document = await pdfjs.getDocument({ data }).promise;
    if (pageNumber > document.numPages) return "";
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    return content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  } catch {
    return "";
  }
}

async function renderTeacherXlsx(plan: TeacherGeneratedSet) {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", contentTypesXml());
  zip.folder("_rels")?.file(".rels", packageRelsXml());
  zip.folder("docProps")?.file("core.xml", coreXml(plan));
  zip.folder("docProps")?.file("app.xml", appXml());
  const xl = zip.folder("xl");
  xl?.file("workbook.xml", workbookXml());
  xl?.folder("_rels")?.file("workbook.xml.rels", workbookRelsXml());
  xl?.file("styles.xml", stylesXml());
  xl?.folder("worksheets")?.file("sheet1.xml", sheetXml(summaryRows(plan), [30, 22, 22, 22, 22, 22], 8));
  xl?.folder("worksheets")?.file("sheet2.xml", sheetXml(await questionRows(plan), [8, 12, 8, 8, 12, 16, 10, 38, 38, 56, 70, 28, 10, 28, 10, 70, 70], 1));
  xl?.folder("worksheets")?.file("sheet3.xml", sheetXml(distributionRows(plan), [18, 46, 18, 18, 18, 18, 18, 18], 1));
  xl?.folder("worksheets")?.file("sheet4.xml", sheetXml(warningRows(plan), [18, 100], 1));
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

function summaryRows(plan: TeacherGeneratedSet) {
  return [
    ["0478 v3.0 Teacher Export Summary"],
    ["Title", plan.title],
    ["Mode", plan.mode === "paper" ? "出卷子" : "出作业"],
    ["Paper type", paperRules[plan.paperType].label],
    ["Target marks", plan.targetMarks, "Actual marks", plan.actualMarks, "Exact target", plan.exactTarget ? "Yes" : "No"],
    ["Questions", plan.actualQuestions, "Years", `${plan.filters.yearFrom ?? "first"}-${plan.filters.yearTo ?? "latest"}`],
    ["Source", plan.filters.sourceType ?? "Past papers + specimen/sample"],
    [],
    ["Teacher defaults"],
    ["Past papers only", plan.filters.sourceType === "past_paper" ? "Yes" : "No"],
    ["Excluded review rows", plan.filters.excludeReview ? "Yes" : "No"],
    ["Excluded low confidence", plan.filters.excludeLowConfidence ? "Yes" : "No"],
    ["Strict Paper-section isolation", plan.filters.strictPaperSyllabus ? "Yes" : "No"],
    ["Excluded total", plan.excludedSummary.excludedTotal],
  ];
}

async function questionRows(plan: TeacherGeneratedSet) {
  const rows = await Promise.all(
    plan.questions.map(async (item, index) => {
      const question = item.question;
      const [qpPageText, msPageText] = await Promise.all([extractSourcePageText(question, "qp"), extractSourcePageText(question, "ms")]);
      return [
        index + 1,
        question.paperType,
        question.year,
        question.season,
        question.component,
        question.questionRef,
        question.marksTotal,
        firstSection(question),
        firstTopic(question),
        compact(question.subtopic),
        compact(question.knowledgePointCn),
        question.evidence ?? "",
        question.qpFile,
        question.qpPdfPage,
        question.msFile,
        question.msPdfPage,
        excelText(qpPageText),
        excelText(msPageText),
      ];
    })
  );
  return [
    ["order", "paper_type", "year", "season", "component", "question_ref", "marks", "syllabus_section", "topic", "subtopic", "knowledge_point_text", "question_preview_text", "qp_file", "qp_page", "ms_file", "ms_page", "QP page text", "MS page text"],
    ...rows,
  ];
}

function distributionRows(plan: TeacherGeneratedSet) {
  return [
    ["section", "label", "historical_marks", "historical_share_pct", "target_share_pct", "target_marks", "selected_marks", "selected_questions"],
    ...plan.buckets.map((bucket) => [
      bucket.key,
      bucket.label,
      Number(bucket.historicalMarks.toFixed(2)),
      bucket.historicalShare,
      bucket.requestedShare,
      bucket.targetMarks,
      bucket.selectedMarks,
      bucket.selectedQuestions,
    ]),
  ];
}

function warningRows(plan: TeacherGeneratedSet) {
  return [
    ["type", "message"],
    ...plan.warnings.map((warning) => ["warning", warning]),
    ...plan.shortageAdjustments.map((adjustment) => [
      "shortage_adjustment",
      `${adjustment.bucketLabel}: target ${adjustment.targetMarks}, selected ${adjustment.selectedMarks}, missing ${adjustment.missingMarks}, redistributed to ${adjustment.redistributedTo.join("; ") || "available same-paper questions"}`,
    ]),
    ["excluded_low_confidence", plan.excludedSummary.lowConfidence],
    ["excluded_needs_review", plan.excludedSummary.needsReview],
    ["excluded_paper_syllabus_mismatch", plan.excludedSummary.paperSyllabusMismatch],
  ];
}

function contentTypesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet4.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;
}

function packageRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;
}

function workbookRelsXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet4.xml"/>
  <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
}

function workbookXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Summary" sheetId="1" r:id="rId1"/>
    <sheet name="Questions" sheetId="2" r:id="rId2"/>
    <sheet name="Distribution" sheetId="3" r:id="rId3"/>
    <sheet name="Warnings" sheetId="4" r:id="rId4"/>
  </sheets>
</workbook>`;
}

function stylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><name val="Arial"/></font></fonts>
  <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" applyFont="1"/></cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
}

function coreXml(plan: TeacherGeneratedSet) {
  const now = new Date().toISOString();
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${xml(plan.title)}</dc:title>
  <dc:creator>0478 Teacher Workflow</dc:creator>
  <cp:lastModifiedBy>0478 Teacher Workflow</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified>
</cp:coreProperties>`;
}

function appXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>0478 Teacher Workflow</Application>
</Properties>`;
}

function sheetXml(rows: unknown[][], widths: number[], autoFilterRow: number) {
  const maxColumns = Math.max(...rows.map((row) => row.length), widths.length);
  const lastColumn = columnName(maxColumns);
  const lastRow = Math.max(rows.length, 1);
  const autoFilterRef = `${columnName(1)}${autoFilterRow}:${lastColumn}${lastRow}`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:${lastColumn}${lastRow}"/>
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="${autoFilterRow}" topLeftCell="A${autoFilterRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <cols>${widths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join("")}</cols>
  <sheetData>${rows.map((row, index) => rowXml(index + 1, row, index + 1 === autoFilterRow || index === 0)).join("")}</sheetData>
  <autoFilter ref="${autoFilterRef}"/>
</worksheet>`;
}

function rowXml(rowNumber: number, values: unknown[], header: boolean) {
  return `<row r="${rowNumber}">${values.map((value, index) => cellXml(columnName(index + 1), rowNumber, value, header)).join("")}</row>`;
}

function cellXml(column: string, row: number, value: unknown, header: boolean) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return `<c r="${column}${row}"${header ? ' s="1"' : ""}><v>${value}</v></c>`;
  }
  return `<c r="${column}${row}" t="inlineStr"${header ? ' s="1"' : ""}><is><t>${xml(String(value ?? ""))}</t></is></c>`;
}

function bundleReadme(plan: TeacherGeneratedSet, xlsxName: string, qpName: string, msName: string) {
  return [
    plan.title,
    "",
    `Excel: ${xlsxName}`,
    `Question paper source pages: ${qpName}`,
    `Mark scheme source pages: ${msName}`,
    "",
    "PDFs contain an index page followed by original source pages, not cropped question-only pages.",
  ].join("\n");
}

function excelText(value: string) {
  return value.replace(/\s+/g, " ").trim().slice(0, 12000);
}

function parseRatioText(value?: string) {
  const map = new Map<string, number>();
  for (const part of String(value ?? "").split(/[\n,;]+/)) {
    const [rawKey, rawValue] = part.split(/[:=]/).map((item) => item.trim());
    if (!rawKey || !rawValue) continue;
    const number = Number(rawValue.replace("%", ""));
    if (Number.isFinite(number) && number > 0) map.set(rawKey, number);
  }
  return map;
}

function parseSectionList(value?: string) {
  return String(value ?? "")
    .split(/[\n,; ]+/)
    .map(normalizeSection)
    .filter((section): section is string => Boolean(section));
}

function parseTargetMarks(value: unknown, fallback: number, mode: TeacherGenerationMode) {
  const number = Math.round(Number(value ?? fallback));
  if (!Number.isFinite(number)) return fallback;
  if (mode === "paper") return 75;
  return Math.min(Math.max(number, 5), 150);
}

function parsePaperType(value: unknown): TeacherPaperType | undefined {
  return value === "paper1" || value === "paper2" ? value : undefined;
}

function parseBasis(value: unknown): TeacherBasis | undefined {
  return value === "knowledgePoint" ? "knowledgePoint" : value === "subchapter" ? "subchapter" : undefined;
}

function parseNumber(value: unknown) {
  if (value == null || value === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function parseBoolean(value: unknown) {
  return value === true || value === "true" || value === "1" || value === "on";
}

function clean(value: unknown) {
  const text = String(value ?? "").trim();
  return text || undefined;
}

function defaultGeneratedTitle(input: TeacherGenerationInput) {
  const kind = input.mode === "paper" ? "75-mark paper" : `${input.targetMarks}-mark assignment`;
  return `0478 ${paperRules[input.paperType].label} ${kind}`;
}

function candidateMatchesBuckets(question: QuestionRow, buckets: TeacherBucket[], basis: TeacherBasis) {
  if (!buckets.length) return true;
  const keys = new Set(buckets.map((bucket) => bucket.key));
  return bucketKeysForQuestion(question, basis).some((key) => keys.has(key));
}

function bestBucketForQuestion(question: QuestionRow, buckets: TeacherBucket[], basis: TeacherBasis, selectedMarks: Map<string, number>) {
  const keys = bucketKeysForQuestion(question, basis);
  const matching = buckets.filter((bucket) => keys.includes(bucket.key));
  const candidates = matching.length ? matching : buckets;
  return [...candidates].sort((a, b) => {
    const aDeficit = a.targetMarks - (selectedMarks.get(a.key) ?? 0);
    const bDeficit = b.targetMarks - (selectedMarks.get(b.key) ?? 0);
    return bDeficit - aDeficit || compareNatural(a.key, b.key);
  })[0];
}

function questionMatchesBucket(question: QuestionRow, bucketKey: string, basis: TeacherBasis) {
  return bucketKeysForQuestion(question, basis).includes(bucketKey);
}

function bucketKeysForQuestion(question: QuestionRow, basis: TeacherBasis) {
  if (basis === "knowledgePoint") return tagIds(question);
  return sectionRefs(question);
}

function sectionRefs(question: QuestionRow) {
  return question.syllabusRefs
    .split(";")
    .map((item) => normalizeSection(item.trim()))
    .filter((section): section is string => Boolean(section));
}

function tagIds(question: QuestionRow) {
  return question.allTagIds
    .split(";")
    .map((item) => item.trim())
    .filter(Boolean);
}

function questionMatchesPaperRule(question: QuestionRow) {
  const paperType = question.paperType === "Paper 1" ? "paper1" : question.paperType === "Paper 2" ? "paper2" : null;
  if (!paperType) return false;
  const sections = sectionRefs(question);
  return sections.length > 0 && sections.every((section) => allowedSection(section, paperType));
}

function allowedTopic(topic: string, paperType: TeacherPaperType) {
  const match = topic.match(/^(\d+)/);
  return match ? paperRules[paperType].chapters.includes(Number(match[1])) : false;
}

function allowedSection(section: string | undefined, paperType: TeacherPaperType) {
  const chapter = Number(normalizeSection(section)?.split(".")[0]);
  return Number.isFinite(chapter) && paperRules[paperType].chapters.includes(chapter);
}

function firstSection(question: QuestionRow) {
  return sectionRefs(question)[0] ?? "";
}

function firstSectionFromText(value: string) {
  return normalizeSection(sectionFromLabel(value));
}

function sectionFromLabel(value: string) {
  return value.match(/\b\d{1,2}\.\d+\b/)?.[0] ?? "";
}

function sectionFromRefs(value: string) {
  return value.match(/\b\d{1,2}\.\d+\b/)?.[0] ?? "";
}

function normalizeSection(value?: string) {
  const text = String(value ?? "").trim();
  const match = text.match(/^(\d{1,2})(?:\.(\d+))?/);
  if (!match) return "";
  return match[2] ? `${Number(match[1])}.${Number(match[2])}` : String(Number(match[1]));
}

function cleanSectionLabel(value: string) {
  return value.replace(/^\d{1,2}\.\d+\s*/, "").trim() || value;
}

function firstTopic(question: QuestionRow) {
  return question.topic.split(",").map((item) => item.trim()).find(Boolean) || "";
}

function compact(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .join(" · ");
}

function questionKey(question: QuestionRow) {
  return `${question.paperId}::${question.questionRef}`;
}

function wholeMarks(question: QuestionRow) {
  return Math.round(question.marksTotal);
}

function sumQuestionMarks(questions: QuestionRow[]) {
  return questions.reduce((sum, question) => sum + wholeMarks(question), 0);
}

function sumRows(rows: Analytics["sections"] | Analytics["topics"] | Analytics["knowledgePoints"]) {
  return rows.reduce((sum, row) => sum + row.marksTotal, 0);
}

function pct(value: number, total: number) {
  return total > 0 ? Number(((value / total) * 100).toFixed(2)) : 0;
}

function questionNumber(value: string) {
  const match = value.match(/\d+/);
  return match ? Number(match[0]) : 0;
}

function compareNatural(a: string, b: string) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function columnName(index: number) {
  let name = "";
  let current = index;
  while (current > 0) {
    const remainder = (current - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    current = Math.floor((current - 1) / 26);
  }
  return name;
}

function slug(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 58) || "0478-teacher-export"
  );
}

function xml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
