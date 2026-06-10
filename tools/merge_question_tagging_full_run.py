#!/usr/bin/env python3
"""Merge and validate the 0478 full-run question-tagging worker outputs."""

from __future__ import annotations

import json
import shutil
import sqlite3
from collections import Counter, defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pandas as pd
from openpyxl import load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from pypdf import PdfReader


ROOT = Path(__file__).resolve().parents[1]
FULL = ROOT / "outputs" / "question_tagging_full"
FINAL = FULL / "final"
MANIFEST_JSON = FULL / "full_exam_paper_manifest.json"
SCHEMA_SQL = FULL / "frozen_pilot_schema.sql"
PILOT_DB = ROOT / "outputs" / "question_tagging_database_pilot" / "0478_question_tag_bank_pilot.sqlite"
FINAL_DB = FINAL / "0478_question_tag_bank.sqlite"
FINAL_XLSX = FINAL / "0478_question_tag_bank.xlsx"
REPORT = FINAL / "full_validation_report.md"

LINK_COLUMNS = [
    "paper_id",
    "source_type",
    "year",
    "season",
    "component",
    "variant",
    "qp_file",
    "ms_file",
    "question_ref",
    "question_order",
    "qp_pdf_page",
    "ms_pdf_page",
    "marks_total",
    "tag_id",
    "syllabus_ref",
    "topic",
    "subtopic",
    "knowledge_point_cn",
    "tag_role",
    "full_marks_for_tag",
    "weighted_marks_for_tag",
    "confidence",
    "confidence_score",
    "needs_review",
    "evidence",
]

EXCEL_SHEETS = [
    "QuestionTagLinks",
    "ByQuestion",
    "ByKnowledgePoint",
    "Summary_ByPaper",
    "Summary_ByKnowledgePoint",
    "ReviewQueue",
    "KnowledgePointIndex",
    "Manifest",
]


@dataclass
class Validation:
    errors: list[str]
    warnings: list[str]

    def error(self, message: str) -> None:
        self.errors.append(message)

    def warn(self, message: str) -> None:
        self.warnings.append(message)


def load_manifest() -> list[dict[str, Any]]:
    with MANIFEST_JSON.open(encoding="utf-8") as f:
        data = json.load(f)
    return list(data["manifest"])


def worker_paths(row: dict[str, Any]) -> tuple[Path, Path, Path]:
    base = FULL / row["worker_batch"]
    return (
        base / row["raw_output"],
        base / row["excel_output"],
        base / row["report_output"],
    )


def read_jsonl(path: Path) -> list[dict[str, Any]]:
    rows = []
    with path.open(encoding="utf-8") as f:
        for line_no, line in enumerate(f, start=1):
            line = line.strip()
            if not line:
                continue
            try:
                rows.append(json.loads(line))
            except json.JSONDecodeError as exc:
                raise ValueError(f"{path}:{line_no}: invalid JSON: {exc}") from exc
    return rows


def load_worker_rows(manifest: list[dict[str, Any]], validation: Validation) -> pd.DataFrame | None:
    missing: list[str] = []
    all_rows: list[dict[str, Any]] = []

    for paper in manifest:
        raw_path, xlsx_path, report_path = worker_paths(paper)
        missing_parts = [str(p.relative_to(ROOT)) for p in (raw_path, xlsx_path, report_path) if not p.exists()]
        if missing_parts:
            missing.append(f"{paper['paper_id']}: " + ", ".join(missing_parts))
            continue

        try:
            rows = read_jsonl(raw_path)
        except ValueError as exc:
            validation.error(str(exc))
            continue
        if not rows:
            validation.error(f"{paper['paper_id']}: JSONL has no rows")
            continue

        paper_ids = {str(r.get("paper_id", "")) for r in rows}
        if paper_ids != {paper["paper_id"]}:
            validation.error(f"{paper['paper_id']}: JSONL paper_id mismatch: {sorted(paper_ids)}")
            continue

        for row in rows:
            row.setdefault("source_type", paper["source_type"])
            row.setdefault("year", paper["year"])
            row.setdefault("season", paper["season"])
            row.setdefault("component", paper["component"])
            row.setdefault("variant", paper["variant"])
            row.setdefault("qp_file", paper["qp_file"])
            row.setdefault("ms_file", paper["ms_file"])
            row.setdefault("confidence_score", score_from_label(str(row.get("confidence", "medium"))))
            row.setdefault("needs_review", str(row.get("confidence", "")).lower() in {"medium", "low"})
            row.setdefault("review_reason", default_review_reason(row))
            all_rows.append(row)

    if missing:
        validation.error("Missing required per-paper outputs:\n" + "\n".join(f"- {item}" for item in missing))
        return None
    if validation.errors:
        return None

    links = pd.DataFrame(all_rows)
    for col in LINK_COLUMNS:
        if col not in links.columns:
            validation.error(f"Worker JSONL missing required field: {col}")
    if validation.errors:
        return None
    return links


def score_from_label(label: str) -> float:
    return {"high": 0.9, "medium": 0.78, "low": 0.65}.get(label.lower(), 0.78)


def default_review_reason(row: dict[str, Any]) -> str:
    confidence = str(row.get("confidence", "")).lower()
    if confidence == "low":
        return "Low-confidence tag assignment; requires human review."
    if confidence == "medium":
        return "Medium-confidence tag assignment; recommended spot check."
    return str(row.get("review_reason", "") or "Marked for review by worker.")


def load_knowledge_points(conn: sqlite3.Connection) -> pd.DataFrame:
    return pd.read_sql_query("SELECT * FROM knowledge_points ORDER BY tag_id", conn)


def normalize_links(links: pd.DataFrame, kp: pd.DataFrame, validation: Validation) -> pd.DataFrame:
    links = links.copy()
    numeric_cols = [
        "year",
        "question_order",
        "qp_pdf_page",
        "ms_pdf_page",
        "marks_total",
        "full_marks_for_tag",
        "weighted_marks_for_tag",
        "confidence_score",
    ]
    for col in numeric_cols:
        links[col] = pd.to_numeric(links[col], errors="coerce")
    links["needs_review"] = links["needs_review"].map(bool_to_int)
    links["tag_role"] = links["tag_role"].astype(str).str.lower().str.strip()
    links["confidence"] = links["confidence"].astype(str).str.lower().str.strip()
    links["question_ref"] = links["question_ref"].astype(str).str.strip()
    links["tag_id"] = links["tag_id"].astype(str).str.strip()

    illegal_roles = sorted(set(links.loc[~links["tag_role"].isin(["primary", "secondary"]), "tag_role"]))
    illegal_conf = sorted(set(links.loc[~links["confidence"].isin(["high", "medium", "low"]), "confidence"]))
    if illegal_roles:
        validation.error(f"Illegal tag_role values: {illegal_roles}")
    if illegal_conf:
        validation.error(f"Illegal confidence values: {illegal_conf}")

    missing_tags = sorted(set(links["tag_id"]) - set(kp["tag_id"]))
    if missing_tags:
        validation.error(f"Missing tag_id values not in knowledge_points: {missing_tags[:30]}")

    null_required = [col for col in LINK_COLUMNS if links[col].isna().any()]
    if null_required:
        validation.error(f"Null values in required columns: {null_required}")

    for (paper_id, qref), group in links.groupby(["paper_id", "question_ref"], sort=False):
        primary_count = int((group["tag_role"] == "primary").sum())
        if primary_count != 1:
            validation.error(f"{paper_id} {qref}: primary tag count is {primary_count}")
        marks = set(round(float(v), 8) for v in group["marks_total"])
        if len(marks) != 1:
            validation.error(f"{paper_id} {qref}: inconsistent marks_total values {sorted(marks)}")
        tag_count = len(group)
        expected_weight = float(group.iloc[0]["marks_total"]) / tag_count
        for _, row in group.iterrows():
            if abs(float(row["full_marks_for_tag"]) - float(row["marks_total"])) > 1e-6:
                validation.error(f"{paper_id} {qref} {row['tag_id']}: full_marks_for_tag != marks_total")
            if abs(float(row["weighted_marks_for_tag"]) - expected_weight) > 1e-5:
                validation.error(
                    f"{paper_id} {qref} {row['tag_id']}: weighted {row['weighted_marks_for_tag']} != {expected_weight}"
                )

    for paper_id, group in links.groupby("paper_id", sort=False):
        questions = group.drop_duplicates(["paper_id", "question_ref"])
        marks_total = float(questions["marks_total"].sum())
        weighted_total = float(group["weighted_marks_for_tag"].sum())
        if abs(marks_total - 75) > 1e-6:
            validation.error(f"{paper_id}: unique questions marks_total sum is {marks_total}, expected 75")
        if abs(weighted_total - 75) > 1e-5:
            validation.error(f"{paper_id}: weighted_marks_for_tag sum is {weighted_total}, expected 75")

    return links


def bool_to_int(value: Any) -> int:
    if isinstance(value, str):
        return 1 if value.strip().lower() in {"1", "true", "yes", "y"} else 0
    return 1 if bool(value) else 0


def create_views(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE VIEW v_question_tag_links AS
        SELECT
            p.paper_id, p.source_type, p.year, p.season, p.component, p.variant,
            p.qp_file, p.ms_file, q.question_ref, q.question_order, q.qp_pdf_page,
            q.ms_pdf_page, q.marks_total, qt.tag_id, kp.syllabus_ref, kp.topic,
            kp.subtopic, kp.knowledge_point_cn, qt.tag_role, qt.full_marks_for_tag,
            qt.weighted_marks_for_tag, qt.confidence, qt.confidence_score,
            q.needs_review, q.evidence
        FROM question_tags qt
        JOIN questions q ON q.question_id = qt.question_id
        JOIN papers p ON p.paper_id = q.paper_id
        JOIN knowledge_points kp ON kp.tag_id = qt.tag_id;

        CREATE VIEW v_by_question AS
        SELECT
            p.paper_id, p.source_type, p.year, p.season, p.component, p.variant,
            p.qp_file, p.ms_file, q.question_ref, q.question_order, q.qp_pdf_page,
            q.ms_pdf_page, q.marks_total, COUNT(qt.question_tag_id) AS tag_count,
            SUM(CASE WHEN qt.tag_role = 'primary' THEN 1 ELSE 0 END) AS primary_tag_count,
            MAX(CASE WHEN qt.tag_role = 'primary' THEN qt.tag_id ELSE NULL END) AS primary_tag_id,
            GROUP_CONCAT(qt.tag_id, '; ') AS tag_ids,
            GROUP_CONCAT(CASE WHEN qt.tag_role = 'secondary' THEN qt.tag_id ELSE NULL END, '; ') AS secondary_tag_ids,
            GROUP_CONCAT(kp.syllabus_ref, '; ') AS syllabus_refs,
            SUM(qt.weighted_marks_for_tag) AS weighted_marks_sum,
            q.confidence, q.confidence_score, q.needs_review, q.evidence
        FROM questions q
        JOIN papers p ON p.paper_id = q.paper_id
        JOIN question_tags qt ON qt.question_id = q.question_id
        JOIN knowledge_points kp ON kp.tag_id = qt.tag_id
        GROUP BY q.question_id;

        CREATE VIEW v_by_knowledge_point AS
        SELECT
            kp.tag_id, kp.syllabus_ref, kp.topic, kp.subtopic, kp.knowledge_point_cn,
            COUNT(qt.question_tag_id) AS tag_link_count,
            COUNT(DISTINCT q.question_id) AS distinct_question_count,
            SUM(CASE WHEN qt.tag_role = 'primary' THEN 1 ELSE 0 END) AS primary_link_count,
            SUM(CASE WHEN qt.tag_role = 'secondary' THEN 1 ELSE 0 END) AS secondary_link_count,
            COALESCE(SUM(qt.weighted_marks_for_tag), 0) AS weighted_marks_total,
            COALESCE(SUM(qt.full_marks_for_tag), 0) AS full_marks_total,
            GROUP_CONCAT(DISTINCT p.paper_id) AS papers,
            MIN(qt.confidence_score) AS min_confidence_score,
            SUM(CASE WHEN q.needs_review = 1 THEN 1 ELSE 0 END) AS review_link_count
        FROM knowledge_points kp
        LEFT JOIN question_tags qt ON qt.tag_id = kp.tag_id
        LEFT JOIN questions q ON q.question_id = qt.question_id
        LEFT JOIN papers p ON p.paper_id = q.paper_id
        GROUP BY kp.tag_id;

        CREATE VIEW v_summary_by_paper AS
        SELECT
            p.paper_id,
            COUNT(DISTINCT q.question_id) AS question_count,
            COUNT(qt.question_tag_id) AS tag_link_count,
            COUNT(DISTINCT CASE WHEN q.needs_review = 1 THEN q.question_id END) AS review_question_count,
            (SELECT SUM(q2.marks_total) FROM questions q2 WHERE q2.paper_id = p.paper_id) AS marks_total_sum,
            SUM(qt.weighted_marks_for_tag) AS weighted_marks_sum,
            (
                SELECT COUNT(*) FROM (
                    SELECT q3.question_id, SUM(CASE WHEN qt3.tag_role = 'primary' THEN 1 ELSE 0 END) AS primary_count
                    FROM questions q3
                    LEFT JOIN question_tags qt3 ON qt3.question_id = q3.question_id
                    WHERE q3.paper_id = p.paper_id
                    GROUP BY q3.question_id
                    HAVING primary_count != 1
                )
            ) AS primary_conflict_count,
            CASE WHEN MIN(tag_counts.tag_count) >= 1 THEN 1 ELSE 0 END AS all_questions_have_tag,
            CASE WHEN ABS((SELECT SUM(q2.marks_total) FROM questions q2 WHERE q2.paper_id = p.paper_id) - 75) < 0.000001 THEN 1 ELSE 0 END AS marks_total_is_75,
            CASE WHEN ABS(SUM(qt.weighted_marks_for_tag) - 75) < 0.000001 THEN 1 ELSE 0 END AS weighted_marks_is_75,
            CASE
                WHEN ABS((SELECT SUM(q2.marks_total) FROM questions q2 WHERE q2.paper_id = p.paper_id) - 75) < 0.000001
                 AND ABS(SUM(qt.weighted_marks_for_tag) - 75) < 0.000001
                 AND (
                    SELECT COUNT(*) FROM (
                        SELECT q3.question_id, SUM(CASE WHEN qt3.tag_role = 'primary' THEN 1 ELSE 0 END) AS primary_count
                        FROM questions q3
                        LEFT JOIN question_tags qt3 ON qt3.question_id = q3.question_id
                        WHERE q3.paper_id = p.paper_id
                        GROUP BY q3.question_id
                        HAVING primary_count != 1
                    )
                 ) = 0
                THEN 'PASS'
                ELSE 'REVIEW'
            END AS validation_status
        FROM papers p
        LEFT JOIN questions q ON q.paper_id = p.paper_id
        LEFT JOIN question_tags qt ON qt.question_id = q.question_id
        LEFT JOIN (
            SELECT question_id, COUNT(*) AS tag_count
            FROM question_tags
            GROUP BY question_id
        ) tag_counts ON tag_counts.question_id = q.question_id
        GROUP BY p.paper_id;

        CREATE VIEW v_review_queue AS
        SELECT
            p.paper_id, p.source_type, p.year, p.season, p.component, p.variant,
            p.qp_file, p.ms_file, q.question_ref, q.question_order, q.qp_pdf_page,
            q.ms_pdf_page, q.marks_total, bq.primary_tag_id, bq.tag_ids,
            ri.review_reason, ri.confidence, ri.confidence_score, q.evidence
        FROM review_items ri
        JOIN questions q ON q.question_id = ri.question_id
        JOIN papers p ON p.paper_id = q.paper_id
        JOIN v_by_question bq ON bq.paper_id = p.paper_id AND bq.question_ref = q.question_ref;
        """
    )


def build_database(manifest: list[dict[str, Any]], links: pd.DataFrame) -> None:
    FINAL.mkdir(parents=True, exist_ok=True)
    if FINAL_DB.exists():
        FINAL_DB.unlink()

    conn = sqlite3.connect(FINAL_DB)
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(SCHEMA_SQL.read_text(encoding="utf-8"))

    src = sqlite3.connect(PILOT_DB)
    kp = pd.read_sql_query("SELECT * FROM knowledge_points", src)
    kp.to_sql("knowledge_points", conn, if_exists="append", index=False)
    src.close()

    paper_cols = [
        "paper_id",
        "source_type",
        "year",
        "season",
        "component",
        "variant",
        "qp_file",
        "ms_file",
        "qp_pdf_pages",
        "ms_pdf_pages",
        "expected_total_marks",
    ]
    pd.DataFrame(manifest)[paper_cols].to_sql("papers", conn, if_exists="append", index=False)

    q_cols = [
        "paper_id",
        "question_ref",
        "question_order",
        "qp_pdf_page",
        "ms_pdf_page",
        "marks_total",
        "confidence",
        "confidence_score",
        "needs_review",
        "evidence",
    ]
    questions = (
        links.sort_values(["paper_id", "question_order", "question_ref"])
        .drop_duplicates(["paper_id", "question_ref"])[q_cols]
        .copy()
    )
    questions.to_sql("questions", conn, if_exists="append", index=False)

    qid = pd.read_sql_query("SELECT question_id, paper_id, question_ref FROM questions", conn)
    merged = links.merge(qid, on=["paper_id", "question_ref"], how="left")
    tag_cols = [
        "question_id",
        "tag_id",
        "tag_role",
        "full_marks_for_tag",
        "weighted_marks_for_tag",
        "confidence",
        "confidence_score",
    ]
    merged[tag_cols].to_sql("question_tags", conn, if_exists="append", index=False)

    review = (
        merged.loc[merged["needs_review"].eq(1), ["question_id", "review_reason", "confidence", "confidence_score", "evidence"]]
        .drop_duplicates(["question_id"])
        .copy()
    )
    review.to_sql("review_items", conn, if_exists="append", index=False)
    create_views(conn)
    conn.commit()
    conn.close()


def read_sql(conn: sqlite3.Connection, name: str) -> pd.DataFrame:
    return pd.read_sql_query(f"SELECT * FROM {name}", conn)


def export_excel(manifest: list[dict[str, Any]]) -> dict[str, int]:
    conn = sqlite3.connect(FINAL_DB)
    frames = {
        "QuestionTagLinks": read_sql(conn, "v_question_tag_links"),
        "ByQuestion": read_sql(conn, "v_by_question"),
        "ByKnowledgePoint": read_sql(conn, "v_by_knowledge_point"),
        "Summary_ByPaper": read_sql(conn, "v_summary_by_paper"),
        "Summary_ByKnowledgePoint": read_sql(conn, "v_by_knowledge_point"),
        "ReviewQueue": read_sql(conn, "v_review_queue"),
        "KnowledgePointIndex": read_sql(conn, "knowledge_points"),
        "Manifest": pd.DataFrame(manifest),
    }
    conn.close()

    with pd.ExcelWriter(FINAL_XLSX, engine="openpyxl") as writer:
        for sheet in EXCEL_SHEETS:
            frames[sheet].to_excel(writer, sheet_name=sheet, index=False)

    format_workbook(FINAL_XLSX)
    return {sheet: len(df) for sheet, df in frames.items()}


def format_workbook(path: Path) -> None:
    wb = load_workbook(path)
    fill = PatternFill("solid", fgColor="1F4E78")
    font = Font(color="FFFFFF", bold=True)
    for ws in wb.worksheets:
        ws.freeze_panes = "A2"
        ws.auto_filter.ref = ws.dimensions
        for cell in ws[1]:
            cell.fill = fill
            cell.font = font
            cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        for col_idx, column in enumerate(ws.iter_cols(min_row=1, max_row=min(ws.max_row, 200)), start=1):
            values = [str(cell.value or "") for cell in column]
            width = min(max(max((len(v) for v in values), default=10) + 2, 10), 60)
            ws.column_dimensions[get_column_letter(col_idx)].width = width
        for row in ws.iter_rows(min_row=2):
            for cell in row:
                cell.alignment = Alignment(vertical="top", wrap_text=True)
    wb.save(path)


def validate_database(manifest: list[dict[str, Any]], excel_counts: dict[str, int], validation: Validation) -> dict[str, Any]:
    conn = sqlite3.connect(FINAL_DB)
    metrics: dict[str, Any] = {}
    for table in ["knowledge_points", "papers", "questions", "question_tags", "review_items"]:
        metrics[f"{table}_rows"] = conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
    for view in ["v_question_tag_links", "v_by_question", "v_by_knowledge_point", "v_summary_by_paper", "v_review_queue"]:
        metrics[f"{view}_rows"] = conn.execute(f"SELECT COUNT(*) FROM {view}").fetchone()[0]

    metrics["primary_conflicts"] = conn.execute(
        """
        SELECT COUNT(*) FROM (
            SELECT q.question_id, SUM(CASE WHEN qt.tag_role='primary' THEN 1 ELSE 0 END) AS n
            FROM questions q LEFT JOIN question_tags qt ON qt.question_id=q.question_id
            GROUP BY q.question_id HAVING n != 1
        )
        """
    ).fetchone()[0]
    metrics["illegal_tag_role"] = conn.execute(
        "SELECT COUNT(*) FROM question_tags WHERE tag_role NOT IN ('primary','secondary')"
    ).fetchone()[0]
    metrics["illegal_confidence"] = conn.execute(
        """
        SELECT
          (SELECT COUNT(*) FROM questions WHERE confidence NOT IN ('high','medium','low')) +
          (SELECT COUNT(*) FROM question_tags WHERE confidence NOT IN ('high','medium','low')) +
          (SELECT COUNT(*) FROM review_items WHERE confidence NOT IN ('high','medium','low'))
        """
    ).fetchone()[0]
    metrics["missing_tag_id"] = conn.execute(
        """
        SELECT COUNT(*) FROM question_tags qt
        LEFT JOIN knowledge_points kp ON kp.tag_id=qt.tag_id
        WHERE kp.tag_id IS NULL
        """
    ).fetchone()[0]
    metrics["duplicate_review_items"] = conn.execute(
        """
        SELECT COUNT(*) FROM (
          SELECT question_id, COUNT(*) AS n FROM review_items GROUP BY question_id HAVING n > 1
        )
        """
    ).fetchone()[0]

    paper_summary = pd.read_sql_query(
        """
        SELECT p.paper_id,
               COALESCE(SUM(q.marks_total), 0) AS marks_total,
               COALESCE((SELECT SUM(qt.weighted_marks_for_tag)
                         FROM question_tags qt
                         JOIN questions q2 ON q2.question_id=qt.question_id
                         WHERE q2.paper_id=p.paper_id), 0) AS weighted_total
        FROM papers p
        LEFT JOIN questions q ON q.paper_id=p.paper_id
        GROUP BY p.paper_id
        ORDER BY p.paper_id
        """,
        conn,
    )
    bad_marks = paper_summary.loc[(paper_summary["marks_total"] - 75).abs() > 1e-6]
    bad_weighted = paper_summary.loc[(paper_summary["weighted_total"] - 75).abs() > 1e-5]
    if metrics["papers_rows"] != len(manifest):
        validation.error(f"final SQLite papers={metrics['papers_rows']}, expected {len(manifest)}")
    if not bad_marks.empty:
        validation.error("Papers with marks_total != 75: " + ", ".join(bad_marks["paper_id"]))
    if not bad_weighted.empty:
        validation.error("Papers with weighted_total != 75: " + ", ".join(bad_weighted["paper_id"]))
    for metric in ["primary_conflicts", "illegal_tag_role", "illegal_confidence", "missing_tag_id", "duplicate_review_items"]:
        if metrics[metric]:
            validation.error(f"{metric} = {metrics[metric]}")

    view_to_sheet = {
        "v_question_tag_links_rows": "QuestionTagLinks",
        "v_by_question_rows": "ByQuestion",
        "v_by_knowledge_point_rows": "ByKnowledgePoint",
        "v_summary_by_paper_rows": "Summary_ByPaper",
        "v_review_queue_rows": "ReviewQueue",
    }
    for view_metric, sheet in view_to_sheet.items():
        if metrics[view_metric] != excel_counts[sheet]:
            validation.error(f"{view_metric}={metrics[view_metric]} but Excel {sheet} rows={excel_counts[sheet]}")

    metrics["paper_summary"] = paper_summary
    conn.close()
    return metrics


def pdf_spot_checks(manifest: list[dict[str, Any]]) -> list[dict[str, Any]]:
    conn = sqlite3.connect(FINAL_DB)
    candidates = pd.read_sql_query(
        """
        SELECT paper_id, question_ref, qp_pdf_page, ms_pdf_page, marks_total, confidence, primary_tag_id, tag_ids
        FROM v_by_question
        ORDER BY CASE confidence WHEN 'low' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, paper_id, question_order
        """,
        conn,
    )
    conn.close()

    manifest_by_paper = {row["paper_id"]: row for row in manifest}
    selected: list[dict[str, Any]] = []
    by_worker: dict[str, list[str]] = defaultdict(list)
    for _, row in candidates.iterrows():
        worker = manifest_by_paper[row["paper_id"]]["worker_batch"]
        if row["paper_id"] in by_worker[worker]:
            continue
        if len(by_worker[worker]) >= 2:
            continue
        by_worker[worker].append(row["paper_id"])
        selected.append(row.to_dict())
        if all(len(v) >= 2 for v in by_worker.values()) and len(by_worker) == 4:
            break

    checks = []
    for row in selected:
        meta = manifest_by_paper[row["paper_id"]]
        qp_file = ROOT / meta["qp_file"]
        ms_file = ROOT / meta["ms_file"]
        qp_ok = 1 <= int(row["qp_pdf_page"]) <= int(meta["qp_pdf_pages"])
        ms_ok = 1 <= int(row["ms_pdf_page"]) <= int(meta["ms_pdf_pages"])
        qp_text = page_text(qp_file, int(row["qp_pdf_page"])) if qp_ok else ""
        ms_text = page_text(ms_file, int(row["ms_pdf_page"])) if ms_ok else ""
        qref_hit = qref_matches(row["question_ref"], qp_text)
        marks_hit = str(int(float(row["marks_total"]))) in qp_text or str(int(float(row["marks_total"]))) in ms_text
        checks.append(
            {
                "worker_batch": meta["worker_batch"],
                "paper_id": row["paper_id"],
                "question_ref": row["question_ref"],
                "confidence": row["confidence"],
                "marks_total": row["marks_total"],
                "primary_tag_id": row["primary_tag_id"],
                "page_range_ok": qp_ok and ms_ok,
                "question_ref_seen_on_qp_page": qref_hit,
                "marks_seen_on_qp_or_ms_page": marks_hit,
                "result": "PASS" if (qp_ok and ms_ok and qref_hit and marks_hit) else "CHECK",
            }
        )
    return checks


def page_text(path: Path, page_number: int) -> str:
    try:
        reader = PdfReader(str(path))
        return reader.pages[page_number - 1].extract_text() or ""
    except Exception:
        return ""


def qref_matches(question_ref: str, text: str) -> bool:
    compact = " ".join(text.split())
    q = str(question_ref)
    roots = [q, q.split("(")[0]]
    return any(root and root in compact for root in roots)


def write_report(
    manifest: list[dict[str, Any]],
    metrics: dict[str, Any] | None,
    excel_counts: dict[str, int] | None,
    spot_checks: list[dict[str, Any]] | None,
    validation: Validation,
) -> None:
    FINAL.mkdir(parents=True, exist_ok=True)
    conclusion = "PASS" if not validation.errors and not validation.warnings else "PASS WITH ISSUES"
    if validation.errors:
        conclusion = "FAIL"

    lines = [
        "# 0478 Question Tag Bank Full Validation Report",
        "",
        f"Conclusion: **{conclusion}**",
        "",
        "## Worker Execution",
        "",
        "- Coordinator created 4 independent Codex worker threads.",
        "- Workers were constrained to their own per-paper JSONL/XLSX/report output directories.",
        "- Final SQLite and Excel were generated only by this coordinator merge script.",
        "",
        "## File Completion",
        "",
    ]
    for worker, rows in sorted(group_by_worker(manifest).items()):
        lines.append(f"- {worker}: {len(rows)} assigned papers")

    if metrics:
        lines.extend(
            [
                "",
                "## SQLite Row Counts",
                "",
                f"- knowledge_points: {metrics['knowledge_points_rows']}",
                f"- papers: {metrics['papers_rows']}",
                f"- questions: {metrics['questions_rows']}",
                f"- question_tags: {metrics['question_tags_rows']}",
                f"- review_items: {metrics['review_items_rows']}",
                "",
                "## Core Validation Metrics",
                "",
                f"- primary conflicts: {metrics['primary_conflicts']}",
                f"- illegal tag_role: {metrics['illegal_tag_role']}",
                f"- illegal confidence: {metrics['illegal_confidence']}",
                f"- missing tag_id: {metrics['missing_tag_id']}",
                f"- duplicate review_items: {metrics['duplicate_review_items']}",
            ]
        )
        paper_summary = metrics["paper_summary"]
        all_marks = bool(((paper_summary["marks_total"] - 75).abs() <= 1e-6).all())
        all_weighted = bool(((paper_summary["weighted_total"] - 75).abs() <= 1e-5).all())
        lines.extend(
            [
                "",
                "## Marks Checks",
                "",
                f"- every paper unique questions marks_total = 75: {all_marks}",
                f"- every paper weighted_marks_for_tag = 75: {all_weighted}",
            ]
        )

    if excel_counts:
        lines.extend(["", "## Excel Sheet Row Counts", ""])
        for sheet in EXCEL_SHEETS:
            lines.append(f"- {sheet}: {excel_counts.get(sheet, 0)}")

    if spot_checks:
        lines.extend(["", "## PDF Spot Checks", ""])
        for item in spot_checks:
            lines.append(
                "- {worker_batch} {paper_id} {question_ref}: {result}; page_range_ok={page_range_ok}; "
                "qref_seen={question_ref_seen_on_qp_page}; marks_seen={marks_seen_on_qp_or_ms_page}; "
                "confidence={confidence}; primary={primary_tag_id}".format(**item)
            )

    if validation.errors:
        lines.extend(["", "## Errors", ""])
        lines.extend(f"- {err}" for err in validation.errors)
    if validation.warnings:
        lines.extend(["", "## Warnings", ""])
        lines.extend(f"- {warn}" for warn in validation.warnings)

    lines.extend(
        [
            "",
            "## Final Artifacts",
            "",
            f"- SQLite: `{FINAL_DB.relative_to(ROOT).as_posix()}`",
            f"- Excel: `{FINAL_XLSX.relative_to(ROOT).as_posix()}`",
            f"- Validation report: `{REPORT.relative_to(ROOT).as_posix()}`",
            "",
        ]
    )
    REPORT.write_text("\n".join(lines), encoding="utf-8")


def group_by_worker(manifest: list[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    grouped: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in manifest:
        grouped[row["worker_batch"]].append(row)
    return grouped


def main() -> int:
    validation = Validation(errors=[], warnings=[])
    manifest = load_manifest()
    links = load_worker_rows(manifest, validation)
    if links is None:
        write_report(manifest, None, None, None, validation)
        print(f"FAIL: {len(validation.errors)} validation error(s). Report: {REPORT}")
        return 1

    src = sqlite3.connect(PILOT_DB)
    kp = load_knowledge_points(src)
    src.close()
    links = normalize_links(links, kp, validation)
    if validation.errors:
        write_report(manifest, None, None, None, validation)
        print(f"FAIL: {len(validation.errors)} validation error(s). Report: {REPORT}")
        return 1

    build_database(manifest, links)
    excel_counts = export_excel(manifest)
    metrics = validate_database(manifest, excel_counts, validation)
    spot_checks = pdf_spot_checks(manifest)
    if any(item["result"] != "PASS" for item in spot_checks):
        validation.warn("Some PDF spot checks require manual review; see PDF Spot Checks section.")
    write_report(manifest, metrics, excel_counts, spot_checks, validation)
    if validation.errors:
        print(f"FAIL: {len(validation.errors)} validation error(s). Report: {REPORT}")
        return 1
    if validation.warnings:
        print(f"PASS WITH ISSUES: {len(validation.warnings)} warning(s). Report: {REPORT}")
        return 0
    print(f"PASS. Report: {REPORT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
