import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { parseQuestionFilter } from "@/lib/filters";
import { getAnalytics, searchQuestions } from "@/lib/queries/tag-bank";
import type {
  AssignmentPlan,
  AssignmentPlanBasis,
  AssignmentPlanBucket,
  AssignmentPlanQuestion,
  QuestionFilter,
  QuestionRow,
} from "@/lib/queries/types";

type PlannerInput = {
  basis?: AssignmentPlanBasis;
  filters?: QuestionFilter;
  targetMarks?: number;
  title?: string;
};

type SourceBucket = {
  key: string;
  label: string;
  topic: string | null;
  historicalQuestions: number;
  historicalMarks: number;
};

const exportDir = path.join(process.cwd(), "outputs", "mvp_exports");
const confidenceRank = { high: 3, medium: 2, low: 1 };

export function parseAssignmentPlannerParams(params: URLSearchParams): PlannerInput {
  return {
    basis: parseBasis(params.get("basis")),
    filters: parseQuestionFilter(params),
    targetMarks: parseTargetMarks(params.get("targetMarks")),
    title: clean(params.get("title")),
  };
}

export function generateAssignmentPlan(input: PlannerInput = {}): AssignmentPlan {
  const basis = input.basis ?? "section";
  const targetMarks = parseTargetMarks(input.targetMarks);
  const filters: QuestionFilter = {
    ...(input.filters ?? {}),
    metric: "marks",
    limit: undefined,
  };
  const analytics = getAnalytics(filters);
  const sourceBuckets = buildSourceBuckets(analytics, basis);
  const allocated = allocateBucketMarks(sourceBuckets, targetMarks);
  const candidates = rankCandidatePool(searchQuestions({ ...filters, limit: 2000 }));
  const selected = selectQuestionsForBuckets(candidates, allocated, basis, targetMarks);
  const actualMarks = sumQuestionMarks(selected.map((item) => item.question));
  const title = input.title?.trim() || defaultTitle(filters, targetMarks, basis);
  const notes = buildPlanNotes(selected, targetMarks, candidates.length, basis);

  return {
    title,
    basis,
    targetMarks,
    actualMarks,
    actualQuestions: selected.length,
    exactTarget: actualMarks === targetMarks,
    filters,
    denominatorLabel: analytics.denominatorLabel,
    buckets: allocated.map((bucket) => ({
      ...bucket,
      selectedMarks: sumQuestionMarks(selected.filter((item) => item.bucketKey === bucket.key).map((item) => item.question)),
      selectedQuestions: selected.filter((item) => item.bucketKey === bucket.key).length,
    })),
    questions: selected,
    notes,
  };
}

export async function exportAssignmentPlanXlsx(input: PlannerInput = {}) {
  const plan = generateAssignmentPlan(input);
  fs.mkdirSync(exportDir, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const safeTitle =
    plan.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 54) || "0478-assignment-plan";
  const filePath = path.join(exportDir, `${safeTitle}-${timestamp}.xlsx`);
  const buffer = await renderAssignmentXlsx(plan);
  fs.writeFileSync(filePath, buffer);
  return { filePath, plan };
}

export function getAssignmentExportDir() {
  return exportDir;
}

function parseTargetMarks(value: unknown) {
  const number = Math.round(Number(value ?? 75));
  if (!Number.isFinite(number)) return 75;
  return Math.min(Math.max(number, 10), 150);
}

function clean(value: unknown) {
  const text = String(value ?? "").trim();
  return text || undefined;
}

function parseBasis(value: unknown): AssignmentPlanBasis {
  if (value === "topic" || value === "knowledgePoint") return value;
  return "section";
}

function defaultTitle(filters: QuestionFilter, targetMarks: number, basis: AssignmentPlanBasis) {
  const parts = [`0478 ${targetMarks}-mark assignment`];
  if (basis === "topic") parts.push("by topic distribution");
  else if (basis === "knowledgePoint") parts.push("by knowledge point distribution");
  else parts.push("by syllabus section distribution");
  if (filters.yearFrom || filters.yearTo) parts.push(`${filters.yearFrom ?? "first"}-${filters.yearTo ?? "latest"}`);
  if (filters.paperType) parts.push(filters.paperType === "paper1" ? "Paper 1" : "Paper 2");
  if (filters.syllabusRef) parts.push(`section ${filters.syllabusRef}`);
  if (filters.topic) parts.push(filters.topic);
  return parts.join(" · ");
}

function buildSourceBuckets(analytics: ReturnType<typeof getAnalytics>, basis: AssignmentPlanBasis): SourceBucket[] {
  const rows =
    basis === "topic"
      ? analytics.topics.map((row) => ({
          key: row.topic,
          label: row.topic,
          topic: row.topic,
          historicalQuestions: row.questionCount,
          historicalMarks: row.marksTotal,
        }))
      : basis === "knowledgePoint"
        ? analytics.knowledgePoints.map((row) => ({
            key: row.tagId,
            label: row.knowledgePointCn,
            topic: row.subtopic || row.topic,
            historicalQuestions: row.questionCount,
            historicalMarks: row.marksTotal,
          }))
      : analytics.sections.map((row) => ({
          key: row.section,
          label: labelWithSection(row.section, row.label),
          topic: row.topic,
          historicalQuestions: row.questionCount,
          historicalMarks: row.marksTotal,
        }));

  return rows
    .filter((row) => row.key && row.historicalMarks > 0)
    .sort((a, b) => b.historicalMarks - a.historicalMarks || compareNatural(a.key, b.key));
}

function labelWithSection(section: string, label: string) {
  const cleanLabel = label.trim();
  if (!cleanLabel) return section;
  return cleanLabel === section || cleanLabel.startsWith(`${section} `) ? cleanLabel : `${section} ${cleanLabel}`;
}

function allocateBucketMarks(sourceBuckets: SourceBucket[], targetMarks: number): AssignmentPlanBucket[] {
  const total = sourceBuckets.reduce((sum, bucket) => sum + bucket.historicalMarks, 0);
  if (!total) return [];

  const withRemainders = sourceBuckets.map((bucket) => {
    const exact = (bucket.historicalMarks / total) * targetMarks;
    return {
      ...bucket,
      historicalShare: Number(((bucket.historicalMarks / total) * 100).toFixed(2)),
      targetMarks: Math.floor(exact),
      remainder: exact - Math.floor(exact),
    };
  });

  let remaining = targetMarks - withRemainders.reduce((sum, bucket) => sum + bucket.targetMarks, 0);
  for (const bucket of [...withRemainders].sort((a, b) => b.remainder - a.remainder || b.historicalMarks - a.historicalMarks)) {
    if (remaining <= 0) break;
    bucket.targetMarks += 1;
    remaining -= 1;
  }

  return withRemainders.map((bucket) => ({
    key: bucket.key,
    label: bucket.label,
    topic: bucket.topic,
    historicalQuestions: bucket.historicalQuestions,
    historicalMarks: bucket.historicalMarks,
    historicalShare: bucket.historicalShare,
    targetMarks: bucket.targetMarks,
    selectedMarks: 0,
    selectedQuestions: 0,
  }));
}

function selectQuestionsForBuckets(
  candidates: QuestionRow[],
  buckets: AssignmentPlanBucket[],
  basis: AssignmentPlanBasis,
  targetMarks: number
): AssignmentPlanQuestion[] {
  const bucketByKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));
  const selected: AssignmentPlanQuestion[] = [];
  const used = new Set<string>();
  const selectedMarks = new Map<string, number>();

  function addQuestion(question: QuestionRow, bucketKey: string) {
    const key = questionKey(question);
    if (used.has(key)) return false;
    const bucket = bucketByKey.get(bucketKey) ?? bestBucketForQuestion(question, buckets, basis, selectedMarks);
    if (!bucket) return false;
    used.add(key);
    selectedMarks.set(bucket.key, (selectedMarks.get(bucket.key) ?? 0) + wholeMarks(question));
    selected.push({ bucketKey: bucket.key, bucketLabel: bucket.label, question });
    return true;
  }

  for (const bucket of buckets.filter((item) => item.targetMarks > 0).sort((a, b) => b.targetMarks - a.targetMarks)) {
    let remaining = bucket.targetMarks;
    while (remaining > 0) {
      const next = candidates
        .filter((question) => !used.has(questionKey(question)))
        .filter((question) => questionMatchesBucket(question, bucket.key, basis))
        .filter((question) => wholeMarks(question) <= remaining)
        .sort((a, b) => compareCandidateForRemaining(a, b, remaining))[0];

      if (!next) break;
      addQuestion(next, bucket.key);
      remaining -= wholeMarks(next);
    }
  }

  const remaining = targetMarks - selected.reduce((sum, item) => sum + wholeMarks(item.question), 0);
  if (remaining > 0) {
    const filler = findSubsetClosest(
      candidates.filter((question) => !used.has(questionKey(question))),
      remaining
    );
    for (const question of filler.questions) {
      addQuestion(question, bestBucketForQuestion(question, buckets, basis, selectedMarks)?.key ?? buckets[0]?.key ?? "");
    }
  }

  const actualMarks = selected.reduce((sum, item) => sum + wholeMarks(item.question), 0);
  if (actualMarks !== targetMarks) {
    const fallback = findSubsetClosest(candidates, targetMarks);
    if (fallback.sum === targetMarks) {
      selected.length = 0;
      selectedMarks.clear();
      for (const question of fallback.questions) {
        const bucket = bestBucketForQuestion(question, buckets, basis, selectedMarks);
        if (!bucket) continue;
        selectedMarks.set(bucket.key, (selectedMarks.get(bucket.key) ?? 0) + wholeMarks(question));
        selected.push({ bucketKey: bucket.key, bucketLabel: bucket.label, question });
      }
    }
  }

  return selected.sort((a, b) => {
    return compareNatural(a.bucketLabel, b.bucketLabel) || compareNatural(a.question.paperId, b.question.paperId) || questionNumber(a.question.questionRef) - questionNumber(b.question.questionRef);
  });
}

function buildPlanNotes(selected: AssignmentPlanQuestion[], targetMarks: number, candidateCount: number, basis: AssignmentPlanBasis) {
  const actual = selected.reduce((sum, item) => sum + wholeMarks(item.question), 0);
  const notes = [
    `Historical distribution uses weighted tag marks; selected rows are whole questions, so bucket totals are approximate.`,
    `Questions with multiple tags are assigned to the ${basis === "knowledgePoint" ? "knowledge point" : basis === "topic" ? "topic" : "syllabus section"} with the largest remaining target.`,
    `Selection prefers high-confidence, non-review rows from ${candidateCount} matching candidate questions.`,
  ];
  if (actual === targetMarks) notes.unshift(`Exact ${targetMarks}-mark set generated.`);
  else notes.unshift(`Closest available set generated: ${actual} marks against a ${targetMarks}-mark target.`);
  return notes;
}

function rankCandidatePool(questions: QuestionRow[]) {
  return [...questions].sort((a, b) => {
    return (
      a.needsReview - b.needsReview ||
      confidenceRank[b.confidence] - confidenceRank[a.confidence] ||
      b.confidenceScore - a.confidenceScore ||
      b.year - a.year ||
      compareNatural(a.paperId, b.paperId) ||
      questionNumber(a.questionRef) - questionNumber(b.questionRef)
    );
  });
}

function compareCandidateForRemaining(a: QuestionRow, b: QuestionRow, remaining: number) {
  return (
    Math.abs(wholeMarks(a) - remaining) - Math.abs(wholeMarks(b) - remaining) ||
    a.needsReview - b.needsReview ||
    confidenceRank[b.confidence] - confidenceRank[a.confidence] ||
    b.confidenceScore - a.confidenceScore ||
    b.year - a.year ||
    compareNatural(a.paperId, b.paperId) ||
    questionNumber(a.questionRef) - questionNumber(b.questionRef)
  );
}

function findSubsetClosest(candidates: QuestionRow[], target: number) {
  const usable = rankCandidatePool(candidates).filter((question) => wholeMarks(question) > 0 && wholeMarks(question) <= target);
  const dp: Array<{ previous: number; questionIndex: number } | null> = Array(target + 1).fill(null);
  dp[0] = { previous: -1, questionIndex: -1 };

  usable.forEach((question, questionIndex) => {
    const marks = wholeMarks(question);
    for (let score = target; score >= marks; score -= 1) {
      if (!dp[score] && dp[score - marks]) {
        dp[score] = { previous: score - marks, questionIndex };
      }
    }
  });

  let best = target;
  while (best > 0 && !dp[best]) best -= 1;
  const questions: QuestionRow[] = [];
  let current = best;
  while (current > 0 && dp[current]) {
    const entry = dp[current];
    if (!entry || entry.questionIndex < 0) break;
    questions.push(usable[entry.questionIndex]);
    current = entry.previous;
  }

  return { sum: best, questions };
}

function bestBucketForQuestion(
  question: QuestionRow,
  buckets: AssignmentPlanBucket[],
  basis: AssignmentPlanBasis,
  selectedMarks: Map<string, number>
) {
  const keys = bucketKeysForQuestion(question, basis);
  const matching = buckets.filter((bucket) => keys.includes(bucket.key));
  const candidates = matching.length ? matching : buckets;
  return [...candidates].sort((a, b) => {
    const aDeficit = a.targetMarks - (selectedMarks.get(a.key) ?? 0);
    const bDeficit = b.targetMarks - (selectedMarks.get(b.key) ?? 0);
    return bDeficit - aDeficit || b.historicalShare - a.historicalShare || compareNatural(a.key, b.key);
  })[0];
}

function questionMatchesBucket(question: QuestionRow, bucketKey: string, basis: AssignmentPlanBasis) {
  return bucketKeysForQuestion(question, basis).includes(bucketKey);
}

function bucketKeysForQuestion(question: QuestionRow, basis: AssignmentPlanBasis) {
  if (basis === "topic") {
    return question.topic
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  if (basis === "knowledgePoint") {
    return question.allTagIds
      .split(";")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return question.syllabusRefs
    .split(";")
    .map((item) => item.trim().split(".").slice(0, 2).join("."))
    .filter(Boolean);
}

function questionKey(question: QuestionRow) {
  return `${question.paperId}:${question.questionRef}`;
}

function wholeMarks(question: QuestionRow) {
  return Math.round(question.marksTotal);
}

function sumQuestionMarks(questions: QuestionRow[]) {
  return questions.reduce((sum, question) => sum + wholeMarks(question), 0);
}

function questionNumber(value: string) {
  const match = value.match(/\d+/);
  return match ? Number(match[0]) : 0;
}

function compareNatural(a: string, b: string) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function firstTopic(question: QuestionRow) {
  return question.topic.split(",").map((item) => item.trim()).find(Boolean) || "No chapter";
}

function compact(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .join(" · ");
}

function sectionLabel(question: QuestionRow, preferred?: string) {
  const refs = question.syllabusRefs.split(";").map((item) => item.trim()).filter(Boolean);
  const normalizedPreferred = preferred?.split(".").slice(0, 2).join(".");
  const preferredRef = normalizedPreferred ? refs.find((ref) => ref === normalizedPreferred || ref.startsWith(`${normalizedPreferred}.`)) : undefined;
  const ref = preferredRef ?? refs[0] ?? "";
  const section = ref.split(".").slice(0, 2).join(".");
  const subtopic = question.subtopic.split(",").map((item) => item.trim()).find((item) => section && item.startsWith(section));
  return subtopic || section || "No section";
}

async function renderAssignmentXlsx(plan: AssignmentPlan) {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", contentTypesXml());
  zip.folder("_rels")?.file(".rels", packageRelsXml());
  zip.folder("docProps")?.file("core.xml", coreXml(plan));
  zip.folder("docProps")?.file("app.xml", appXml());
  const xl = zip.folder("xl");
  xl?.file("workbook.xml", workbookXml());
  xl?.folder("_rels")?.file("workbook.xml.rels", workbookRelsXml());
  xl?.file("styles.xml", stylesXml());
  xl?.folder("worksheets")?.file("sheet1.xml", sheetXml(summaryRows(plan), [34, 20, 18, 18, 18, 18, 18], 8));
  xl?.folder("worksheets")?.file("sheet2.xml", sheetXml(questionRows(plan), [28, 38, 34, 56, 18, 12, 8, 10, 14, 10, 10, 10, 64, 12, 12, 28], 1));
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

function summaryRows(plan: AssignmentPlan) {
  const filterText = describeFilters(plan.filters);
  return [
    [plan.title],
    ["Target marks", plan.targetMarks, "Actual marks", plan.actualMarks, "Exact target", plan.exactTarget ? "Yes" : "No"],
    ["Selected questions", plan.actualQuestions, "Distribution basis", basisLabel(plan.basis)],
    ["Historical denominator", plan.denominatorLabel],
    ["Filters", filterText || "All available questions"],
    [],
    ["Distribution buckets"],
    ["Group", "Historical share", "Historical questions", "Historical marks", "Target marks", "Selected marks", "Selected questions"],
    ...plan.buckets.map((bucket) => [
      bucket.label,
      `${bucket.historicalShare}%`,
      bucket.historicalQuestions,
      Number(bucket.historicalMarks.toFixed(2)),
      bucket.targetMarks,
      bucket.selectedMarks,
      bucket.selectedQuestions,
    ]),
    [],
    ["Notes"],
    ...plan.notes.map((note) => [note]),
  ];
}

function basisLabel(basis: AssignmentPlanBasis) {
  if (basis === "knowledgePoint") return "Knowledge point";
  if (basis === "topic") return "Topic";
  return "Syllabus section";
}

function questionRows(plan: AssignmentPlan) {
  return [
    ["Planned group", "Section", "Chapter", "Knowledge point", "Paper", "Paper type", "Year", "Season", "Question", "Marks", "QP page", "MS page", "Evidence / notes", "Confidence", "Needs review", "Database IDs"],
    ...plan.questions.map((item) => {
      const question = item.question;
      return [
        item.bucketLabel,
        sectionLabel(question, plan.filters.syllabusRef),
        firstTopic(question),
        compact(question.knowledgePointCn),
        question.paperId,
        question.paperType,
        question.year,
        question.season,
        question.questionRef,
        question.marksTotal,
        question.qpPdfPage,
        question.msPdfPage,
        question.evidence ?? "",
        question.confidence,
        question.needsReview ? "yes" : "no",
        question.allTagIds,
      ];
    }),
  ];
}

function describeFilters(filters: QuestionFilter) {
  const entries: string[] = [];
  if (filters.yearFrom || filters.yearTo) entries.push(`years ${filters.yearFrom ?? "first"}-${filters.yearTo ?? "latest"}`);
  if (filters.paperType) entries.push(filters.paperType === "paper1" ? "Paper 1" : "Paper 2");
  if (filters.season) entries.push(`season ${filters.season}`);
  if (filters.topic) entries.push(filters.topic);
  if (filters.subtopic) entries.push(filters.subtopic);
  if (filters.syllabusRef) entries.push(`syllabus section ${filters.syllabusRef}`);
  if (filters.keyword) entries.push(`keyword "${filters.keyword}"`);
  if (filters.confidence) entries.push(`${filters.confidence} confidence`);
  return entries.join("; ");
}

function contentTypesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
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
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
}

function workbookXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Plan" sheetId="1" r:id="rId1"/>
    <sheet name="Question index" sheetId="2" r:id="rId2"/>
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

function coreXml(plan: AssignmentPlan) {
  const now = new Date().toISOString();
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${xml(plan.title)}</dc:title>
  <dc:creator>0478 MVP v1.3</dc:creator>
  <cp:lastModifiedBy>0478 MVP v1.3</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified>
</cp:coreProperties>`;
}

function appXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>0478 MVP v1.3</Application>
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

function xml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
