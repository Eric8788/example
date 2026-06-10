#!/usr/bin/env python3
"""Prepare the 0478 full-run question-tagging coordinator artifacts.

This script does not tag questions. It scans QP/MS and SP/SM pairs, freezes the
accepted pilot schema, creates a full manifest source file, worker prompts, and a
merge plan for later aggregation.
"""

from __future__ import annotations

import json
import math
import re
import sqlite3
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

from pypdf import PdfReader


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "outputs" / "question_tagging_full"
PROMPTS = OUT / "worker_prompts"
MANIFEST_JSON = OUT / "full_exam_paper_manifest.json"
BATCHES_JSON = OUT / "worker_batches.json"
SCHEMA_SQL = OUT / "frozen_pilot_schema.sql"
MERGE_PLAN = OUT / "full_merge_plan.md"
PILOT_DB = ROOT / "outputs" / "question_tagging_database_pilot" / "0478_question_tag_bank_pilot.sqlite"
KP_PATH = ROOT / "outputs" / "0478_knowledge_points" / "0478_2026-2028_syllabus_knowledge_points.xlsx"

FORMAL_RE = re.compile(r"^0478_([msw])(\d{2})_(qp|ms)_(\d{2})\.pdf$")
SPECIMEN_RE = re.compile(r"^0478_y23_(sp|sm)_([12])([A-Z])\.pdf$")
ALLOWED_SCHEMA_TABLES = ("knowledge_points", "papers", "questions", "question_tags", "review_items")


@dataclass(frozen=True)
class PaperPair:
    paper_id: str
    source_type: str
    year: int
    season: str
    component: str
    variant: str
    qp_file: str
    ms_file: str
    qp_pdf_pages: int
    ms_pdf_pages: int
    expected_total_marks: int = 75
    pairing_status: str = "paired"
    naming_status: str = "ok"
    notes: str = ""

    def row(self) -> dict[str, object]:
        return {
            "paper_id": self.paper_id,
            "source_type": self.source_type,
            "year": self.year,
            "season": self.season,
            "component": self.component,
            "variant": self.variant,
            "qp_file": self.qp_file,
            "ms_file": self.ms_file,
            "qp_pdf_pages": self.qp_pdf_pages,
            "ms_pdf_pages": self.ms_pdf_pages,
            "expected_total_marks": self.expected_total_marks,
            "pairing_status": self.pairing_status,
            "naming_status": self.naming_status,
            "notes": self.notes,
            "worker_batch": "",
            "worker_prompt_file": "",
            "raw_output": f"per_paper_raw/{self.paper_id}.jsonl",
            "excel_output": f"per_paper_excel/{self.paper_id}.xlsx",
            "report_output": f"per_paper_reports/{self.paper_id}_report.md",
        }


def rel(path: Path) -> str:
    return path.relative_to(ROOT).as_posix()


def pdf_pages(path: Path) -> int:
    return len(PdfReader(str(path)).pages)


def sort_key(row: dict[str, object]) -> tuple[int, int, int, str]:
    season_order = {"m": 0, "s": 1, "w": 2, "y": 3}
    return (
        int(row["year"]),
        season_order.get(str(row["season"]), 99),
        int(str(row["component"])),
        str(row["variant"]),
    )


def collect_pairs() -> tuple[list[dict[str, object]], list[dict[str, object]]]:
    formal: dict[tuple[str, str, str], dict[str, Path]] = defaultdict(dict)
    specimen: dict[tuple[str, str], dict[str, Path]] = defaultdict(dict)
    anomalies: list[dict[str, object]] = []

    for path in ROOT.rglob("*.pdf"):
        if OUT in path.parents or "outputs" in path.parts:
            continue
        name = path.name
        formal_match = FORMAL_RE.match(name)
        specimen_match = SPECIMEN_RE.match(name)
        if formal_match:
            season, year, doc_type, component = formal_match.groups()
            formal[(year, season, component)][doc_type] = path
        elif specimen_match and path.parent.relative_to(ROOT).as_posix() == "23/y":
            doc_type, component, variant = specimen_match.groups()
            specimen[(component, variant)][doc_type] = path
        elif name.startswith("0478_") and name.endswith(".pdf") and "_gt" not in name and "_sy" not in name:
            anomalies.append(
                {
                    "file": rel(path),
                    "issue_type": "naming_anomaly",
                    "details": "PDF did not match formal QP/MS or 23/y specimen SP/SM naming pattern.",
                }
            )

    rows: list[dict[str, object]] = []
    for (year, season, component), files in sorted(formal.items()):
        qp = files.get("qp")
        ms = files.get("ms")
        paper_id = f"0478_{season}{year}_{component}"
        if qp and ms:
            variant = component[-1]
            pair = PaperPair(
                paper_id=paper_id,
                source_type="past_paper",
                year=2000 + int(year),
                season=season,
                component=component,
                variant=variant,
                qp_file=rel(qp),
                ms_file=rel(ms),
                qp_pdf_pages=pdf_pages(qp),
                ms_pdf_pages=pdf_pages(ms),
            )
            rows.append(pair.row())
        else:
            anomalies.append(
                {
                    "paper_id": paper_id,
                    "issue_type": "missing_pair",
                    "details": f"Missing {'QP' if not qp else 'MS'} for formal paper.",
                    "qp_file": rel(qp) if qp else "",
                    "ms_file": rel(ms) if ms else "",
                }
            )

    for (component, variant), files in sorted(specimen.items()):
        sp = files.get("sp")
        sm = files.get("sm")
        paper_id = f"0478_y23_sp_{component}{variant}"
        if sp and sm:
            pair = PaperPair(
                paper_id=paper_id,
                source_type="specimen",
                year=2023,
                season="y",
                component=component,
                variant=variant,
                qp_file=rel(sp),
                ms_file=rel(sm),
                qp_pdf_pages=pdf_pages(sp),
                ms_pdf_pages=pdf_pages(sm),
            )
            rows.append(pair.row())
        else:
            anomalies.append(
                {
                    "paper_id": paper_id,
                    "issue_type": "missing_pair",
                    "details": f"Missing {'SP' if not sp else 'SM'} for specimen paper.",
                    "qp_file": rel(sp) if sp else "",
                    "ms_file": rel(sm) if sm else "",
                }
            )

    rows.sort(key=sort_key)
    return rows, anomalies


def make_batches(rows: list[dict[str, object]]) -> list[dict[str, object]]:
    total = len(rows)
    batch_count = min(5, max(3, math.ceil(total / 12)))
    while batch_count > 3 and total / batch_count < 8:
        batch_count -= 1
    sizes = [total // batch_count] * batch_count
    for i in range(total % batch_count):
        sizes[i] += 1

    batches: list[dict[str, object]] = []
    index = 0
    for batch_index, size in enumerate(sizes, start=1):
        batch_rows = rows[index : index + size]
        batch_id = f"worker_{batch_index:02d}"
        prompt_rel = f"outputs/question_tagging_full/worker_prompts/{batch_id}_prompt.md"
        for row in batch_rows:
            row["worker_batch"] = batch_id
            row["worker_prompt_file"] = prompt_rel
        batches.append(
            {
                "batch_id": batch_id,
                "prompt_file": prompt_rel,
                "paper_count": len(batch_rows),
                "paper_ids": [str(row["paper_id"]) for row in batch_rows],
                "papers": batch_rows,
            }
        )
        index += size
    return batches


def freeze_schema() -> str:
    with sqlite3.connect(PILOT_DB) as conn:
        rows = conn.execute(
            """
            SELECT type, name, sql
            FROM sqlite_master
            WHERE sql IS NOT NULL
              AND (
                (type = 'table' AND name IN ({placeholders}))
                OR (type = 'index' AND tbl_name IN ({placeholders}))
              )
            ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END, name
            """.format(placeholders=",".join("?" for _ in ALLOWED_SCHEMA_TABLES)),
            (*ALLOWED_SCHEMA_TABLES, *ALLOWED_SCHEMA_TABLES),
        ).fetchall()
    schema = "\n\n".join(sql.strip() + ";" for _, _, sql in rows)
    SCHEMA_SQL.write_text(schema + "\n", encoding="utf-8")
    return schema


def prompt_for_batch(batch: dict[str, object], schema: str) -> str:
    papers = batch["papers"]
    paper_lines = "\n".join(
        f"| {paper['paper_id']} | {paper['source_type']} | {paper['qp_file']} | {paper['ms_file']} | {paper['qp_pdf_pages']} | {paper['ms_pdf_pages']} |"
        for paper in papers  # type: ignore[union-attr]
    )
    paper_json = json.dumps(papers, ensure_ascii=False, indent=2)
    return f"""# 0478 question tagging full-run worker prompt: {batch['batch_id']}

You are one worker in the 0478 question-tagging full run. Process only the papers listed in this prompt. Do not process other papers.

## Hard boundaries
- Do not write, create, or update any total SQLite database.
- Do not write, create, or update any total Excel export.
- Output only per-paper files for your assigned paper IDs.
- Do not change the frozen schema or field rules.
- Do not overwrite files outside your worker/per-paper output directories.

## Inputs
- Pilot database accepted by review: `outputs/question_tagging_database_pilot/0478_question_tag_bank_pilot.sqlite`
- Pilot Excel export accepted by review: `outputs/question_tagging_database_pilot/0478_question_tag_bank_pilot_db_export.xlsx`
- Knowledge point index: `{KP_PATH.relative_to(ROOT).as_posix()}`
- Full manifest: `outputs/question_tagging_full/full_exam_paper_manifest.xlsx`
- Frozen schema SQL: `outputs/question_tagging_full/frozen_pilot_schema.sql`

## Assigned papers
| paper_id | source_type | QP/SP file | MS/SM file | QP pages | MS pages |
|---|---|---|---:|---:|---:|
{paper_lines}

Machine-readable assignment:

```json
{paper_json}
```

## Required per-paper outputs
For each assigned `paper_id`, write at least:
- `outputs/question_tagging_full/{batch['batch_id']}/per_paper_raw/<paper_id>.jsonl`
- `outputs/question_tagging_full/{batch['batch_id']}/per_paper_excel/<paper_id>.xlsx`
- `outputs/question_tagging_full/{batch['batch_id']}/per_paper_reports/<paper_id>_report.md`

Each JSONL line should represent one row equivalent to a `QuestionTagLinks` record. Include all fields needed to load the frozen `papers`, `questions`, `question_tags`, and `review_items` tables.

## Frozen schema
Use exactly these tables and relationships for the eventual merge:
- `knowledge_points`
- `papers`
- `questions`
- `question_tags`
- `review_items`

```sql
{schema}
```

## Field and validation rules
- `tag_role` must be only `primary` or `secondary`.
- Each question must have exactly one `primary` tag.
- `ReviewQueue` is one row per question, not one row per tag.
- `confidence` must be one of `high`, `medium`, `low`.
- If numeric confidence is present, the field name is `confidence_score`.
- `weighted_marks_for_tag` is split evenly across all tags on the same question.
- For each paper, deduplicated `questions.marks_total` must sum to `75`.
- For each paper, `question_tags.weighted_marks_for_tag` must sum to `75`.
- `full_marks_for_tag` may repeat the full question mark value for each tag link.
- Question references must be unique within a paper.
- Evidence should cite concise QP/MS page context sufficient for review.

## Required report checks
Each `<paper_id>_report.md` must include:
- paper_id, QP/SP path, MS/SM path
- question count and tag-link count
- marks_total sum over deduplicated questions
- weighted_marks_for_tag sum over tag links
- count of questions with exactly one primary tag
- review item count
- any ambiguity, extraction problem, or confidence-low item
- final PASS/REVIEW status for that paper

## Stop condition
When all assigned per-paper files are complete, stop. Leave final SQLite and final Excel merging to the coordinator.
"""


def write_prompts(batches: list[dict[str, object]], schema: str) -> None:
    PROMPTS.mkdir(parents=True, exist_ok=True)
    for batch in batches:
        prompt_path = ROOT / str(batch["prompt_file"])
        prompt_path.write_text(prompt_for_batch(batch, schema), encoding="utf-8")


def write_manifest_json(rows: list[dict[str, object]], anomalies: list[dict[str, object]], batches: list[dict[str, object]]) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    data = {
        "manifest": rows,
        "anomalies": anomalies,
        "batches": [
            {
                "batch_id": batch["batch_id"],
                "prompt_file": batch["prompt_file"],
                "paper_count": batch["paper_count"],
                "paper_ids": batch["paper_ids"],
            }
            for batch in batches
        ],
    }
    MANIFEST_JSON.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    BATCHES_JSON.write_text(json.dumps(data["batches"], ensure_ascii=False, indent=2), encoding="utf-8")


def write_merge_plan(rows: list[dict[str, object]], anomalies: list[dict[str, object]], batches: list[dict[str, object]]) -> None:
    batch_summary = "\n".join(
        f"- `{batch['batch_id']}` ({batch['paper_count']} papers): "
        + ", ".join(f"`{paper_id}`" for paper_id in batch["paper_ids"])  # type: ignore[union-attr]
        for batch in batches
    )
    anomaly_summary = (
        "\n".join(f"- `{item.get('paper_id', item.get('file', ''))}`: {item['issue_type']} - {item['details']}" for item in anomalies)
        if anomalies
        else "- None detected."
    )
    prompt_links = "\n".join(f"- [{batch['batch_id']}_prompt.md](worker_prompts/{batch['batch_id']}_prompt.md)" for batch in batches)
    MERGE_PLAN.write_text(
        f"""# 0478 question tagging full-run merge plan

This is a coordinator artifact. It defines how worker per-paper outputs should be merged after tagging is complete. It does not perform tagging.

## Scope
- Total paired QP/MS or SP/SM papers: {len(rows)}
- Worker batches: {len(batches)}
- Expected total marks per paper: 75
- Full manifest workbook: `outputs/question_tagging_full/full_exam_paper_manifest.xlsx`
- Manifest source JSON: `outputs/question_tagging_full/full_exam_paper_manifest.json`
- Frozen schema: `outputs/question_tagging_full/frozen_pilot_schema.sql`
- Pilot database source of truth: `outputs/question_tagging_database_pilot/0478_question_tag_bank_pilot.sqlite`

## Worker batches
{batch_summary}

## Naming or pairing anomalies
{anomaly_summary}

## Worker prompt files
{prompt_links}

## Frozen database schema
The final merge must use the accepted pilot schema and only these core tables:
- `knowledge_points`
- `papers`
- `questions`
- `question_tags`
- `review_items`

The frozen SQL is saved at `outputs/question_tagging_full/frozen_pilot_schema.sql`.

## Merge inputs
For every paper in the manifest, the corresponding worker must provide:
- `outputs/question_tagging_full/<worker_batch>/per_paper_raw/<paper_id>.jsonl`
- `outputs/question_tagging_full/<worker_batch>/per_paper_excel/<paper_id>.xlsx`
- `outputs/question_tagging_full/<worker_batch>/per_paper_reports/<paper_id>_report.md`

Workers must not write total SQLite or total Excel files.

## Merge procedure
1. Create a new final SQLite database from `frozen_pilot_schema.sql`.
2. Load `knowledge_points` from the accepted pilot database or the accepted knowledge-point workbook without changing tag IDs.
3. Insert all manifest `papers` rows into `papers`.
4. For each paper, read only its worker JSONL file and validate required fields before insert.
5. Insert deduplicated questions into `questions`, preserving `(paper_id, question_ref)` uniqueness.
6. Resolve generated `question_id` values, then insert tag rows into `question_tags`.
7. Insert at most one `review_items` row per `question_id`.
8. Export final SQLite views/sheets only after all validation gates pass.

## Validation gates
Block final export if any of these fail:
- Every manifest paper has all three required per-paper files.
- Every paper has matching `paper_id` in JSONL, report, and manifest.
- Every question has exactly one `primary` tag.
- `tag_role` values are only `primary` or `secondary`.
- `confidence` values are only `high`, `medium`, or `low`.
- Numeric confidence uses `confidence_score`.
- Per paper, deduplicated `questions.marks_total` equals 75.
- Per paper, `question_tags.weighted_marks_for_tag` equals 75.
- `weighted_marks_for_tag` equals question marks divided evenly by the number of tags on that question.
- `review_items` has no more than one row per question.
- All `tag_id` values exist in `knowledge_points`.

## Final outputs after merge
The later merge coordinator may create:
- final SQLite database
- final Excel export
- merge validation report

These outputs are intentionally not created during this preparation stage.
""",
        encoding="utf-8",
    )


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    rows, anomalies = collect_pairs()
    batches = make_batches(rows)
    schema = freeze_schema()
    write_manifest_json(rows, anomalies, batches)
    write_prompts(batches, schema)
    write_merge_plan(rows, anomalies, batches)
    print(
        json.dumps(
            {
                "paper_count": len(rows),
                "batch_count": len(batches),
                "batch_sizes": {batch["batch_id"]: batch["paper_count"] for batch in batches},
                "anomaly_count": len(anomalies),
                "manifest_json": rel(MANIFEST_JSON),
                "batches_json": rel(BATCHES_JSON),
                "schema_sql": rel(SCHEMA_SQL),
                "merge_plan": rel(MERGE_PLAN),
            },
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
