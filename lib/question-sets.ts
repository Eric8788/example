import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";
import { getLocalDb } from "@/lib/db/local";
import { searchQuestions } from "@/lib/queries/tag-bank";
import type { ExportRecord, QuestionFilter, QuestionRow, QuestionSetPreview, QuestionSetRecord } from "@/lib/queries/types";

const exportDir = path.join(process.cwd(), "outputs", "mvp_exports");

const exportColumns: Array<{ key: keyof QuestionRow; label: string; width: number }> = [
  { key: "syllabusRefs", label: "Syllabus refs", width: 18 },
  { key: "topic", label: "Chapter", width: 34 },
  { key: "subtopic", label: "Section", width: 38 },
  { key: "knowledgePointCn", label: "Knowledge point", width: 54 },
  { key: "paperId", label: "Paper", width: 18 },
  { key: "paperType", label: "Paper type", width: 12 },
  { key: "year", label: "Year", width: 8 },
  { key: "season", label: "Season", width: 8 },
  { key: "questionRef", label: "Question", width: 14 },
  { key: "marksTotal", label: "Marks", width: 10 },
  { key: "qpPdfPage", label: "QP page", width: 10 },
  { key: "msPdfPage", label: "MS page", width: 10 },
  { key: "evidence", label: "Evidence / notes", width: 64 },
  { key: "confidence", label: "Confidence", width: 12 },
  { key: "needsReview", label: "Needs review", width: 12 },
  { key: "primaryTagId", label: "Main database ID", width: 16 },
  { key: "allTagIds", label: "All database IDs", width: 28 },
];

export function previewQuestionSet(filters: QuestionFilter): QuestionSetPreview {
  const questions = sortQuestionsForExport(searchQuestions({ ...filters, limit: filters.limit ?? 2000 }), filters);
  return {
    filters,
    questions,
    totalQuestions: questions.length,
    totalMarks: sumMarks(questions),
  };
}

export function createQuestionSet(input: {
  title?: string;
  description?: string;
  filters: QuestionFilter;
}): QuestionSetRecord {
  const preview = previewQuestionSet(input.filters);
  const title = input.title?.trim() || defaultTitle(input.filters);
  const description = input.description?.trim() || null;
  const db = getLocalDb();
  const create = db.transaction(() => {
    const info = db
      .prepare(
        `
        INSERT INTO question_sets (title, description, filters_json, question_count, total_marks)
        VALUES (?, ?, ?, ?, ?)
      `
      )
      .run(title, description, JSON.stringify(input.filters), preview.totalQuestions, preview.totalMarks);
    const id = Number(info.lastInsertRowid);
    const insertItem = db.prepare(
      `
      INSERT INTO question_set_items (question_set_id, paper_id, question_ref, sort_order)
      VALUES (?, ?, ?, ?)
    `
    );

    preview.questions.forEach((question, index) => {
      insertItem.run(id, question.paperId, question.questionRef, index + 1);
    });

    return id;
  });
  const id = create();
  return getQuestionSet(id);
}

export function getQuestionSet(id: number): QuestionSetRecord {
  const record = getLocalDb()
    .prepare(
      `
      SELECT
        id,
        title,
        description,
        filters_json,
        question_count,
        total_marks,
        created_at
      FROM question_sets
      WHERE id = ?
    `
    )
    .get(id) as Record<string, unknown> | undefined;

  if (!record) {
    throw new Error(`Question set ${id} was not found`);
  }

  return {
    id: Number(record.id),
    title: String(record.title),
    description: record.description == null ? null : String(record.description),
    filtersJson: String(record.filters_json),
    questionCount: Number(record.question_count),
    totalMarks: Number(record.total_marks),
    createdAt: String(record.created_at),
  };
}

export async function exportQuestionSet(id: number, format: "xlsx" | "md"): Promise<ExportRecord> {
  const set = getQuestionSet(id);
  const filters = JSON.parse(set.filtersJson) as QuestionFilter;
  const preview = previewQuestionSet(filters);
  fs.mkdirSync(exportDir, { recursive: true });

  const safeTitle = set.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60) || "question-set";
  const filePath = path.join(exportDir, `${String(id).padStart(4, "0")}-${safeTitle}.${format}`);

  if (format === "md") {
    fs.writeFileSync(filePath, renderMarkdown(set, preview), "utf8");
  } else {
    const buffer = await renderXlsx(set, preview.questions);
    fs.writeFileSync(filePath, buffer);
  }

  const info = getLocalDb()
    .prepare(
      `
      INSERT INTO export_records (question_set_id, format, file_path)
      VALUES (?, ?, ?)
    `
    )
    .run(id, format, filePath);

  return {
    id: Number(info.lastInsertRowid),
    questionSetId: id,
    format,
    filePath,
    createdAt: new Date().toISOString(),
  };
}

export function getExportDir() {
  return exportDir;
}

function defaultTitle(filters: QuestionFilter) {
  const parts = describeFilters(filters);
  return parts.length ? `0478 ${parts.join(", ")}` : "0478 all questions";
}

function sumMarks(questions: QuestionRow[]) {
  return questions.reduce((sum, question) => sum + question.marksTotal, 0);
}

function describeFilters(filters: QuestionFilter) {
  const entries: string[] = [];
  if (filters.paperType) entries.push(filters.paperType === "paper1" ? "Paper 1" : "Paper 2");
  if (filters.paperId) entries.push(filters.paperId);
  if (filters.component) entries.push(`component ${filters.component}`);
  if (filters.variant) entries.push(`variant ${filters.variant}`);
  if (filters.year) entries.push(String(filters.year));
  if (filters.yearFrom || filters.yearTo) entries.push(`years ${filters.yearFrom ?? "first"}-${filters.yearTo ?? "latest"}`);
  if (filters.season) entries.push(`season ${filters.season}`);
  if (filters.topic) entries.push(filters.topic);
  if (filters.subtopic) entries.push(filters.subtopic);
  if (filters.syllabusRef) entries.push(`syllabus section ${filters.syllabusRef}`);
  if (filters.tagId) entries.push(filters.tagId);
  if (filters.primaryOnly) entries.push("primary only");
  if (filters.confidence) entries.push(`${filters.confidence} confidence`);
  if (filters.needsReview) entries.push("needs review");
  if (filters.marksMin != null || filters.marksMax != null) entries.push(`marks ${filters.marksMin ?? 0}-${filters.marksMax ?? "max"}`);
  if (filters.keyword) entries.push(`keyword "${filters.keyword}"`);
  if (filters.tableGroup) entries.push(`grouped by ${filters.tableGroup}`);
  if (filters.sortKey) entries.push(`sorted by ${filters.sortKey} ${filters.sortDirection ?? "asc"}`);
  return entries;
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
  const preferredRef = preferred ? refs.find((ref) => ref === preferred || ref.startsWith(`${preferred}.`)) : undefined;
  const ref = preferredRef ?? refs[0] ?? "";
  const section = ref.split(".").slice(0, 2).join(".");
  const subtopic = question.subtopic.split(",").map((item) => item.trim()).find((item) => section && item.startsWith(section));
  return subtopic || section || "No section";
}

function questionNumber(value: string) {
  const match = value.match(/\d+/);
  return match ? Number(match[0]) : 0;
}

function compareNatural(a: string, b: string) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function sortQuestionsForExport(questions: QuestionRow[], filters: QuestionFilter) {
  const sortKey = filters.sortKey ?? "section";
  const direction = filters.sortDirection ?? "asc";
  return [...questions].sort((a, b) => {
    let result = 0;
    if (sortKey === "section") result = compareNatural(sectionLabel(a, filters.syllabusRef), sectionLabel(b, filters.syllabusRef));
    if (sortKey === "paper") result = compareNatural(a.paperId, b.paperId);
    if (sortKey === "question") result = questionNumber(a.questionRef) - questionNumber(b.questionRef) || compareNatural(a.questionRef, b.questionRef);
    if (sortKey === "marks") result = a.marksTotal - b.marksTotal;
    if (sortKey === "chapter") result = compareNatural(a.topic, b.topic);
    if (sortKey === "confidence") result = compareNatural(a.confidence, b.confidence);
    if (sortKey === "review") result = a.needsReview - b.needsReview;
    result ||= compareNatural(a.paperId, b.paperId) || questionNumber(a.questionRef) - questionNumber(b.questionRef);
    return direction === "desc" ? -result : result;
  });
}

function renderMarkdown(set: QuestionSetRecord, preview: QuestionSetPreview) {
  const filters = describeFilters(preview.filters);
  const lines = [
    `# ${set.title}`,
    "",
    `- Created: ${set.createdAt}`,
    `- Filters: ${filters.length ? filters.join("; ") : "All questions"}`,
    `- Total questions: ${preview.totalQuestions}`,
    `- Total marks: ${preview.totalMarks}`,
    "",
    "| Section | Knowledge point | Paper | Type | Year | Question | Marks | QP page | MS page | Evidence / notes | Confidence | Needs review | Database IDs |",
    "| --- | --- | --- | --- | ---: | --- | ---: | ---: | ---: | --- | --- | ---: | --- |",
    ...preview.questions.map((question) =>
      `| ${[
          sectionLabel(question, preview.filters.syllabusRef),
          compact(question.knowledgePointCn),
          question.paperId,
          question.paperType,
          String(question.year),
          question.questionRef,
          String(question.marksTotal),
          String(question.qpPdfPage),
          String(question.msPdfPage),
          question.evidence ?? "",
          question.confidence,
          String(question.needsReview),
          question.allTagIds,
        ]
          .map(markdownCell)
          .join(" | ")} |`
    ),
    "",
  ];

  return lines.join("\n");
}

function markdownCell(value: string) {
  return value.replace(/\|/g, "\\|").replace(/\n/g, " ");
}

async function renderXlsx(set: QuestionSetRecord, questions: QuestionRow[]) {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", contentTypesXml());
  zip.folder("_rels")?.file(".rels", packageRelsXml());
  zip.folder("docProps")?.file("core.xml", coreXml(set));
  zip.folder("docProps")?.file("app.xml", appXml());
  const xl = zip.folder("xl");
  xl?.file("workbook.xml", workbookXml());
  xl?.folder("_rels")?.file("workbook.xml.rels", workbookRelsXml());
  xl?.file("styles.xml", stylesXml());
  xl?.folder("worksheets")?.file("sheet1.xml", sheetXml(questions));
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

function contentTypesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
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
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
}

function workbookXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Question index" sheetId="1" r:id="rId1"/>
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

function coreXml(set: QuestionSetRecord) {
  const now = new Date().toISOString();
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${xml(set.title)}</dc:title>
  <dc:creator>0478 MVP v1.2</dc:creator>
  <cp:lastModifiedBy>0478 MVP v1.2</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified>
</cp:coreProperties>`;
}

function appXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>0478 MVP v1.2</Application>
</Properties>`;
}

function sheetXml(questions: QuestionRow[]) {
  const rows = [
    rowXml(1, exportColumns.map((column) => column.label), true),
    ...questions.map((question, index) =>
      rowXml(
        index + 2,
        exportColumns.map((column) => question[column.key] ?? ""),
        false
      )
    ),
  ];
  const lastColumn = columnName(exportColumns.length);
  const lastRow = questions.length + 1;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:${lastColumn}${lastRow}"/>
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <cols>${exportColumns.map((column, index) => `<col min="${index + 1}" max="${index + 1}" width="${column.width}" customWidth="1"/>`).join("")}</cols>
  <sheetData>${rows.join("")}</sheetData>
  <autoFilter ref="A1:${lastColumn}${lastRow}"/>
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
