import { FileBlob, SpreadsheetFile } from "@oai/artifact-tool";

const workbookPath = "outputs/question_tagging_full/full_exam_paper_manifest.xlsx";
const input = await FileBlob.load(workbookPath);
const workbook = await SpreadsheetFile.importXlsx(input);

const manifest = await workbook.inspect({
  kind: "table",
  range: "Manifest!A4:S52",
  include: "values",
  tableMaxRows: 8,
  tableMaxCols: 19,
});
const batches = await workbook.inspect({
  kind: "table",
  range: "WorkerBatches!A3:D7",
  include: "values",
  tableMaxRows: 8,
  tableMaxCols: 4,
});
const errors = await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 50 },
  summary: "formula error scan",
});
await workbook.render({ sheetName: "Manifest", range: "A1:S18", scale: 1 });
await workbook.render({ sheetName: "WorkerBatches", range: "A1:D8", scale: 1 });

console.log(JSON.stringify({
  manifestPreview: manifest.ndjson.split("\n").filter(Boolean).slice(0, 3),
  batchPreview: batches.ndjson.split("\n").filter(Boolean).slice(0, 6),
  errorScan: errors.ndjson,
}, null, 2));
