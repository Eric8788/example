import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const outDir = path.join(root, "outputs", "question_tagging_full");
const manifestPath = path.join(outDir, "full_exam_paper_manifest.json");
const schemaPath = path.join(outDir, "frozen_pilot_schema.sql");
const outputPath = path.join(outDir, "full_exam_paper_manifest.xlsx");

const data = JSON.parse(await fs.readFile(manifestPath, "utf8"));
const schema = await fs.readFile(schemaPath, "utf8");

const workbook = Workbook.create();

function addSheet(name) {
  return workbook.worksheets.getOrAdd(name, { renameFirstIfOnlyNewSpreadsheet: true });
}

function tableMatrix(rows, columns) {
  return [
    columns.map((column) => column.header),
    ...rows.map((row) => columns.map((column) => row[column.key] ?? "")),
  ];
}

function colName(index) {
  let n = index + 1;
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

async function writeTable(sheet, startCell, rows, columns, widths = {}) {
  const matrix = tableMatrix(rows, columns);
  const startCol = startCell.match(/[A-Z]+/)[0];
  const startRow = Number(startCell.match(/\d+/)[0]);
  const startColIndex = startCol.charCodeAt(0) - 65;
  const endCol = colName(startColIndex + columns.length - 1);
  const endRow = startRow + matrix.length - 1;
  const range = sheet.getRange(`${startCell}:${endCol}${endRow}`);
  range.values = matrix;
  sheet.getRange(`${startCell}:${endCol}${startRow}`).format = {
    font: { bold: true, color: "#FFFFFF" },
    fill: { color: "#1F4E78" },
    alignment: { horizontal: "center", vertical: "middle", wrapText: true },
  };
  range.format = {
    alignment: { vertical: "top", wrapText: true },
  };
  for (let i = 0; i < columns.length; i += 1) {
    const letter = colName(startColIndex + i);
    sheet.getRange(`${letter}:${letter}`).columnWidthPx = widths[columns[i].key] ?? 130;
  }
}

const manifestColumns = [
  { key: "paper_id", header: "paper_id" },
  { key: "source_type", header: "source_type" },
  { key: "year", header: "year" },
  { key: "season", header: "season" },
  { key: "component", header: "component" },
  { key: "variant", header: "variant" },
  { key: "qp_file", header: "qp_file" },
  { key: "ms_file", header: "ms_file" },
  { key: "qp_pdf_pages", header: "qp_pdf_pages" },
  { key: "ms_pdf_pages", header: "ms_pdf_pages" },
  { key: "expected_total_marks", header: "expected_total_marks" },
  { key: "pairing_status", header: "pairing_status" },
  { key: "naming_status", header: "naming_status" },
  { key: "worker_batch", header: "worker_batch" },
  { key: "worker_prompt_file", header: "worker_prompt_file" },
  { key: "raw_output", header: "raw_output" },
  { key: "excel_output", header: "excel_output" },
  { key: "report_output", header: "report_output" },
  { key: "notes", header: "notes" },
];

const batchRows = data.batches.map((batch) => ({
  batch_id: batch.batch_id,
  paper_count: batch.paper_count,
  prompt_file: batch.prompt_file,
  paper_ids: batch.paper_ids.join("; "),
}));

const batchColumns = [
  { key: "batch_id", header: "batch_id" },
  { key: "paper_count", header: "paper_count" },
  { key: "prompt_file", header: "prompt_file" },
  { key: "paper_ids", header: "paper_ids" },
];

const anomalyColumns = [
  { key: "paper_id", header: "paper_id" },
  { key: "file", header: "file" },
  { key: "issue_type", header: "issue_type" },
  { key: "details", header: "details" },
  { key: "qp_file", header: "qp_file" },
  { key: "ms_file", header: "ms_file" },
];

const manifestSheet = addSheet("Manifest");
manifestSheet.getRange("A1:S1").values = [["Full 0478 Exam Paper Manifest", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", ""]];
manifestSheet.getRange("A1:S1").format = {
  font: { bold: true, size: 16, color: "#17365D" },
  alignment: { vertical: "middle" },
};
manifestSheet.getRange("A2:S2").values = [[
  `Generated coordinator manifest. Total paired QP/MS or SP/SM papers: ${data.manifest.length}. Worker batches: ${data.batches.length}.`,
  "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "",
]];
await writeTable(
  manifestSheet,
  "A4",
  data.manifest,
  manifestColumns,
  {
    paper_id: 130,
    source_type: 110,
    year: 70,
    season: 70,
    component: 80,
    variant: 70,
    qp_file: 230,
    ms_file: 230,
    qp_pdf_pages: 90,
    ms_pdf_pages: 90,
    expected_total_marks: 120,
    pairing_status: 100,
    naming_status: 100,
    worker_batch: 100,
    worker_prompt_file: 310,
    raw_output: 245,
    excel_output: 245,
    report_output: 260,
    notes: 180,
  },
);

const batchesSheet = addSheet("WorkerBatches");
batchesSheet.getRange("A1:D1").values = [["Worker Batch Summary", "", "", ""]];
batchesSheet.getRange("A1:D1").format = { font: { bold: true, size: 16, color: "#17365D" } };
await writeTable(
  batchesSheet,
  "A3",
  batchRows,
  batchColumns,
  { batch_id: 110, paper_count: 100, prompt_file: 320, paper_ids: 900 },
);

const anomaliesSheet = addSheet("Anomalies");
anomaliesSheet.getRange("A1:F1").values = [["Pairing and Naming Anomalies", "", "", "", "", ""]];
anomaliesSheet.getRange("A1:F1").format = { font: { bold: true, size: 16, color: "#17365D" } };
const anomalyRows = data.anomalies.length
  ? data.anomalies
  : [{ paper_id: "", file: "", issue_type: "none", details: "No missing pairs or naming anomalies detected.", qp_file: "", ms_file: "" }];
await writeTable(
  anomaliesSheet,
  "A3",
  anomalyRows,
  anomalyColumns,
  { paper_id: 130, file: 230, issue_type: 150, details: 420, qp_file: 230, ms_file: 230 },
);

const schemaSheet = addSheet("SchemaFreeze");
schemaSheet.getRange("A1:C1").values = [["Frozen Pilot Schema", "", ""]];
schemaSheet.getRange("A1:C1").format = { font: { bold: true, size: 16, color: "#17365D" } };
const schemaRows = schema.split("\n").map((line, index) => ({ line_no: index + 1, sql: line }));
await writeTable(
  schemaSheet,
  "A3",
  schemaRows,
  [
    { key: "line_no", header: "line_no" },
    { key: "sql", header: "sql" },
  ],
  { line_no: 80, sql: 980 },
);

await fs.mkdir(outDir, { recursive: true });
const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(outputPath);
console.log(JSON.stringify({ outputPath, manifestRows: data.manifest.length, batchRows: batchRows.length }));
