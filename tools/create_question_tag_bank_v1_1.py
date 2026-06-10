#!/usr/bin/env python3
"""Create the 0478 question tag bank v1.1 from automated QA notes.

This script does not modify the accepted final SQLite/Excel artifacts. It reads
the automated manual-review report, creates a QA corrections workbook, copies
the final SQLite database, applies only safe QP page corrections to the copy,
and exports a v1.1 Excel workbook plus validation report.
"""

from __future__ import annotations

import re
import shutil
import sqlite3
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pandas as pd
from openpyxl import load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter


ROOT = Path(__file__).resolve().parents[1]
FINAL = ROOT / "outputs" / "question_tagging_full" / "final"
SOURCE_DB = FINAL / "0478_question_tag_bank.sqlite"
SOURCE_XLSX = FINAL / "0478_question_tag_bank.xlsx"
QA_REPORT = FINAL / "automated_manual_review_report.md"

CORRECTIONS_XLSX = FINAL / "qa_corrections.xlsx"
V11_DB = FINAL / "0478_question_tag_bank_v1_1.sqlite"
V11_XLSX = FINAL / "0478_question_tag_bank_v1_1.xlsx"
V11_REPORT = FINAL / "0478_question_tag_bank_v1_1_validation_report.md"

EXCEL_SHEETS = [
    "QuestionTagLinks",
    "ByQuestion",
    "ByKnowledgePoint",
    "Summary_ByPaper",
    "Summary_ByKnowledgePoint",
    "ReviewQueue",
    "KnowledgePointIndex",
    "Manifest",
    "QA_Corrections",
]


@dataclass
class Correction:
    paper_id: str
    question_ref: str
    current_qp_pdf_page: int | None
    suggested_qp_pdf_page: int | None
    current_primary_tag_id: str
    suggested_primary_tag_id: str
    issue_type: str
    source_section: str
    status: str
    auto_apply: str
    reason: str


def parse_markdown_table(lines: list[str], heading: str) -> pd.DataFrame:
    start = None
    for idx, line in enumerate(lines):
        if line.strip() == heading:
            start = idx
            break
    if start is None:
        return pd.DataFrame()

    table_lines: list[str] = []
    for line in lines[start + 1 :]:
        if line.startswith("## ") and table_lines:
            break
        if line.startswith("|"):
            table_lines.append(line.rstrip())
        elif table_lines and not line.strip():
            break
    if len(table_lines) < 2:
        return pd.DataFrame()

    headers = [cell.strip() for cell in table_lines[0].strip("|").split("|")]
    rows = []
    for line in table_lines[2:]:
        cells = [cell.strip() for cell in line.strip("|").split("|")]
        if len(cells) < len(headers):
            cells += [""] * (len(headers) - len(cells))
        rows.append(dict(zip(headers, cells[: len(headers)])))
    return pd.DataFrame(rows)


def load_report_tables() -> dict[str, pd.DataFrame]:
    lines = QA_REPORT.read_text(encoding="utf-8").splitlines()
    return {
        "review": parse_markdown_table(lines, "## ReviewQueue Full Review"),
        "top_kp": parse_markdown_table(lines, "## High-Frequency Knowledge Point Sampling"),
        "worker": parse_markdown_table(lines, "## Worker Coverage Sampling"),
        "findings": parse_markdown_table(lines, "## Findings By Severity"),
    }


def to_int(value: Any) -> int | None:
    if value is None:
        return None
    text = str(value).strip()
    if not text:
        return None
    try:
        return int(float(text))
    except ValueError:
        return None


def db_question_index(db_path: Path) -> dict[tuple[str, str], dict[str, Any]]:
    conn = sqlite3.connect(db_path)
    rows = pd.read_sql_query(
        """
        SELECT bq.paper_id, bq.question_ref, bq.qp_pdf_page,
               bq.primary_tag_id, bq.tag_ids, bq.needs_review,
               bq.confidence, bq.evidence
        FROM v_by_question bq
        """,
        conn,
    )
    conn.close()
    return {
        (str(row["paper_id"]), str(row["question_ref"])): row
        for row in rows.to_dict("records")
    }


def build_corrections() -> pd.DataFrame:
    tables = load_report_tables()
    q_index = db_question_index(SOURCE_DB)
    corrections: dict[tuple[str, str, str, str], Correction] = {}

    def add(c: Correction) -> None:
        key = (c.paper_id, c.question_ref, c.issue_type)
        existing = corrections.get(key)
        if existing is None:
            corrections[key] = c
            return
        # Prefer auto-applicable page corrections over passive notes.
        if existing.auto_apply != "yes" and c.auto_apply == "yes":
            corrections[key] = c
            return
        if existing.source_section != c.source_section:
            existing.source_section = f"{existing.source_section}; {c.source_section}"
        if c.reason and c.reason not in existing.reason:
            existing.reason = f"{existing.reason}; {c.reason}" if existing.reason else c.reason

    def base(row: dict[str, Any]) -> tuple[str, str, dict[str, Any]]:
        paper_id = str(row.get("paper_id", "")).strip()
        question_ref = str(row.get("question_ref", "")).strip()
        current = q_index.get((paper_id, question_ref), {})
        return paper_id, question_ref, current

    # ReviewQueue table contains reliable current/suggested page columns.
    for row in tables["review"].to_dict("records"):
        if str(row.get("status", "")).strip() == "PASS":
            continue
        paper_id, question_ref, current = base(row)
        current_page = to_int(row.get("qp_pdf_page")) or to_int(current.get("qp_pdf_page"))
        suggested_page = to_int(row.get("suggested_qp_page"))
        notes = str(row.get("notes", "")).strip()
        primary_status = str(row.get("primary_tag_check", "")).strip()
        primary_tag = str(row.get("primary_tag_id") or current.get("primary_tag_id") or "").strip()
        if suggested_page and current_page and suggested_page != current_page:
            add(
                Correction(
                    paper_id,
                    question_ref,
                    current_page,
                    suggested_page,
                    primary_tag,
                    "",
                    "QP page link review",
                    "ReviewQueue Full Review",
                    str(row.get("status", "")).strip(),
                    "yes",
                    notes,
                )
            )
        if primary_status and primary_status != "PASS":
            add(
                Correction(
                    paper_id,
                    question_ref,
                    current_page,
                    None,
                    primary_tag,
                    "",
                    "Tag semantic review",
                    "ReviewQueue Full Review",
                    str(row.get("status", "")).strip(),
                    "no",
                    f"primary_tag_check={primary_status}; {notes}",
                )
            )

    for section_name, table_name in [
        ("High-Frequency Knowledge Point Sampling", "top_kp"),
        ("Worker Coverage Sampling", "worker"),
    ]:
        table = tables[table_name]
        for row in table.to_dict("records"):
            if str(row.get("status", "")).strip() == "PASS":
                continue
            paper_id, question_ref, current = base(row)
            current_page = to_int(current.get("qp_pdf_page"))
            suggested_page = to_int(row.get("suggested_qp_page"))
            notes = str(row.get("notes", "")).strip()
            primary_tag = str(row.get("primary_tag_id") or current.get("primary_tag_id") or "").strip()
            tag_support = str(row.get("tag_support") or row.get("primary_tag_check") or "").strip()
            if suggested_page and current_page and suggested_page != current_page:
                add(
                    Correction(
                        paper_id,
                        question_ref,
                        current_page,
                        suggested_page,
                        primary_tag,
                        "",
                        "QP page link review",
                        section_name,
                        str(row.get("status", "")).strip(),
                        "yes",
                        notes,
                    )
                )
            if tag_support and tag_support != "PASS":
                add(
                    Correction(
                        paper_id,
                        question_ref,
                        current_page,
                        None,
                        primary_tag,
                        "",
                        "Tag semantic review",
                        section_name,
                        str(row.get("status", "")).strip(),
                        "no",
                        f"tag_support={tag_support}; {notes}",
                    )
                )

    # The report's Findings table is the authoritative roll-up of every
    # QUESTIONABLE item. Parse it as a backstop so multi-table sections cannot
    # be missed if the Markdown layout changes.
    findings = tables.get("findings", pd.DataFrame())
    suggested_re = re.compile(r"suggested QP start page\s+(\d+)")
    for row in findings.to_dict("records"):
        paper_id, question_ref, current = base(row)
        if not paper_id or not question_ref:
            continue
        issue = str(row.get("issue", "")).strip()
        source_section = str(row.get("category", "Findings By Severity")).strip() or "Findings By Severity"
        status = str(row.get("severity", "")).strip() or "QUESTIONABLE"
        current_page = to_int(current.get("qp_pdf_page"))
        primary_tag = str(current.get("primary_tag_id") or "").strip()

        suggested_match = suggested_re.search(issue)
        if suggested_match:
            suggested_page = int(suggested_match.group(1))
            add(
                Correction(
                    paper_id,
                    question_ref,
                    current_page,
                    suggested_page,
                    primary_tag,
                    "",
                    "QP page link review",
                    source_section,
                    status,
                    "yes" if current_page and current_page != suggested_page else "no",
                    issue,
                )
            )
        if "tag support" in issue.lower():
            add(
                Correction(
                    paper_id,
                    question_ref,
                    current_page,
                    None,
                    primary_tag,
                    "",
                    "Tag semantic review",
                    source_section,
                    status,
                    "no",
                    issue,
                )
            )

    data = [c.__dict__ for c in corrections.values()]
    df = pd.DataFrame(data)
    if df.empty:
        return pd.DataFrame(
            columns=[
                "paper_id",
                "question_ref",
                "current_qp_pdf_page",
                "suggested_qp_pdf_page",
                "current_primary_tag_id",
                "suggested_primary_tag_id",
                "issue_type",
                "source_section",
                "status",
                "auto_apply",
                "reason",
            ]
        )
    return df.sort_values(["auto_apply", "paper_id", "question_ref", "issue_type"], ascending=[False, True, True, True])


def write_corrections_xlsx(corrections: pd.DataFrame) -> None:
    applied = corrections.loc[corrections["auto_apply"].eq("yes")].copy()
    notes = corrections.loc[corrections["auto_apply"].ne("yes")].copy()
    summary = pd.DataFrame(
        [
            {"metric": "total_corrections", "value": len(corrections)},
            {"metric": "auto_applied_qp_page_corrections", "value": len(applied)},
            {"metric": "qa_notes_only", "value": len(notes)},
            {"metric": "tag_id_changes_auto_applied", "value": 0},
        ]
    )
    with pd.ExcelWriter(CORRECTIONS_XLSX, engine="openpyxl") as writer:
        summary.to_excel(writer, sheet_name="Summary", index=False)
        corrections.to_excel(writer, sheet_name="Corrections", index=False)
        applied.to_excel(writer, sheet_name="AutoApplied", index=False)
        notes.to_excel(writer, sheet_name="NotesOnly", index=False)
    format_workbook(CORRECTIONS_XLSX)


def copy_and_patch_database(corrections: pd.DataFrame) -> pd.DataFrame:
    if V11_DB.exists():
        V11_DB.unlink()
    shutil.copy2(SOURCE_DB, V11_DB)
    conn = sqlite3.connect(V11_DB)
    applied_rows = corrections.loc[corrections["auto_apply"].eq("yes")].copy()
    applied_records: list[dict[str, Any]] = []
    for row in applied_rows.to_dict("records"):
        paper_id = str(row["paper_id"])
        question_ref = str(row["question_ref"])
        suggested_page = int(row["suggested_qp_pdf_page"])
        old = conn.execute(
            "SELECT question_id, qp_pdf_page FROM questions WHERE paper_id=? AND question_ref=?",
            (paper_id, question_ref),
        ).fetchone()
        if old is None:
            applied_records.append({**row, "apply_status": "not_found"})
            continue
        question_id, old_page = old
        conn.execute(
            "UPDATE questions SET qp_pdf_page=? WHERE question_id=?",
            (suggested_page, question_id),
        )
        applied_records.append({**row, "apply_status": "applied", "old_qp_pdf_page": old_page})
    conn.commit()
    conn.close()
    return pd.DataFrame(applied_records)


def read_sql(conn: sqlite3.Connection, name: str) -> pd.DataFrame:
    return pd.read_sql_query(f"SELECT * FROM {name}", conn)


def export_v11_excel(corrections: pd.DataFrame) -> dict[str, int]:
    conn = sqlite3.connect(V11_DB)
    frames = {
        "QuestionTagLinks": read_sql(conn, "v_question_tag_links"),
        "ByQuestion": read_sql(conn, "v_by_question"),
        "ByKnowledgePoint": read_sql(conn, "v_by_knowledge_point"),
        "Summary_ByPaper": read_sql(conn, "v_summary_by_paper"),
        "Summary_ByKnowledgePoint": read_sql(conn, "v_by_knowledge_point"),
        "ReviewQueue": read_sql(conn, "v_review_queue"),
        "KnowledgePointIndex": read_sql(conn, "knowledge_points"),
        "Manifest": read_sql(conn, "papers"),
        "QA_Corrections": corrections,
    }
    conn.close()
    with pd.ExcelWriter(V11_XLSX, engine="openpyxl") as writer:
        for sheet in EXCEL_SHEETS:
            frames[sheet].to_excel(writer, sheet_name=sheet, index=False)
    format_workbook(V11_XLSX)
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
            width = min(max(max((len(v) for v in values), default=10) + 2, 10), 70)
            ws.column_dimensions[get_column_letter(col_idx)].width = width
        for row in ws.iter_rows(min_row=2):
            for cell in row:
                cell.alignment = Alignment(vertical="top", wrap_text=True)
    wb.save(path)


def validate_v11(excel_counts: dict[str, int], corrections: pd.DataFrame, applied: pd.DataFrame) -> tuple[dict[str, Any], list[str]]:
    errors: list[str] = []
    conn = sqlite3.connect(V11_DB)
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
        "SELECT COUNT(*) FROM (SELECT question_id, COUNT(*) n FROM review_items GROUP BY question_id HAVING n > 1)"
    ).fetchone()[0]
    metrics["bad_marks_papers"] = conn.execute(
        """
        SELECT COUNT(*) FROM (
          SELECT p.paper_id, COALESCE(SUM(q.marks_total), 0) AS marks_sum
          FROM papers p LEFT JOIN questions q ON q.paper_id=p.paper_id
          GROUP BY p.paper_id HAVING ABS(marks_sum - 75) > 0.000001
        )
        """
    ).fetchone()[0]
    metrics["bad_weighted_papers"] = conn.execute(
        """
        SELECT COUNT(*) FROM (
          SELECT p.paper_id, COALESCE(SUM(qt.weighted_marks_for_tag), 0) AS weighted_sum
          FROM papers p
          LEFT JOIN questions q ON q.paper_id=p.paper_id
          LEFT JOIN question_tags qt ON qt.question_id=q.question_id
          GROUP BY p.paper_id HAVING ABS(weighted_sum - 75) > 0.00001
        )
        """
    ).fetchone()[0]
    view_to_sheet = {
        "v_question_tag_links_rows": "QuestionTagLinks",
        "v_by_question_rows": "ByQuestion",
        "v_by_knowledge_point_rows": "ByKnowledgePoint",
        "v_summary_by_paper_rows": "Summary_ByPaper",
        "v_review_queue_rows": "ReviewQueue",
    }
    for metric, sheet in view_to_sheet.items():
        if metrics[metric] != excel_counts[sheet]:
            errors.append(f"{metric}={metrics[metric]} but Excel {sheet} rows={excel_counts[sheet]}")
    expected = {
        "papers_rows": 48,
        "questions_rows": 1258,
        "question_tags_rows": 3516,
    }
    for metric, expected_value in expected.items():
        if metrics[metric] != expected_value:
            errors.append(f"{metric}={metrics[metric]}, expected {expected_value}")
    for metric in [
        "primary_conflicts",
        "illegal_tag_role",
        "illegal_confidence",
        "missing_tag_id",
        "duplicate_review_items",
        "bad_marks_papers",
        "bad_weighted_papers",
    ]:
        if metrics[metric]:
            errors.append(f"{metric}={metrics[metric]}")
    conn.close()
    metrics["qa_corrections_rows"] = len(corrections)
    metrics["auto_applied_qp_page_corrections"] = int(corrections["auto_apply"].eq("yes").sum()) if not corrections.empty else 0
    metrics["notes_only_corrections"] = int(corrections["auto_apply"].ne("yes").sum()) if not corrections.empty else 0
    metrics["applied_status_counts"] = applied["apply_status"].value_counts().to_dict() if not applied.empty else {}
    return metrics, errors


def write_validation_report(metrics: dict[str, Any], errors: list[str], corrections: pd.DataFrame, applied: pd.DataFrame) -> None:
    conclusion = "PASS" if not errors else "FAIL"
    lines = [
        "# 0478 Question Tag Bank v1.1 Validation Report",
        "",
        f"Conclusion: **{conclusion}**",
        "",
        "## Source Artifacts",
        "",
        f"- Base SQLite: `{SOURCE_DB.relative_to(ROOT).as_posix()}`",
        f"- Base Excel: `{SOURCE_XLSX.relative_to(ROOT).as_posix()}`",
        f"- Automated QA report: `{QA_REPORT.relative_to(ROOT).as_posix()}`",
        "",
        "## v1.1 Outputs",
        "",
        f"- QA corrections workbook: `{CORRECTIONS_XLSX.relative_to(ROOT).as_posix()}`",
        f"- v1.1 SQLite: `{V11_DB.relative_to(ROOT).as_posix()}`",
        f"- v1.1 Excel: `{V11_XLSX.relative_to(ROOT).as_posix()}`",
        f"- v1.1 validation report: `{V11_REPORT.relative_to(ROOT).as_posix()}`",
        "",
        "## Applied Policy",
        "",
        "- Only safe QP page corrections with explicit `suggested_qp_pdf_page` were applied.",
        "- No tag_id, primary tag, marks, question count, paper count, or tag-link count was changed.",
        "- Tag-support QUESTIONABLE findings were retained as QA notes only.",
        "",
        "## Row Counts",
        "",
        f"- knowledge_points: {metrics['knowledge_points_rows']}",
        f"- papers: {metrics['papers_rows']}",
        f"- questions: {metrics['questions_rows']}",
        f"- question_tags: {metrics['question_tags_rows']}",
        f"- review_items: {metrics['review_items_rows']}",
        "",
        "## QA Corrections",
        "",
        f"- total correction rows: {metrics['qa_corrections_rows']}",
        f"- auto-applied QP page corrections: {metrics['auto_applied_qp_page_corrections']}",
        f"- notes-only correction rows: {metrics['notes_only_corrections']}",
        f"- apply status counts: `{metrics['applied_status_counts']}`",
        "",
        "## Core Validation Metrics",
        "",
        f"- primary conflicts: {metrics['primary_conflicts']}",
        f"- illegal tag_role: {metrics['illegal_tag_role']}",
        f"- illegal confidence: {metrics['illegal_confidence']}",
        f"- missing tag_id: {metrics['missing_tag_id']}",
        f"- duplicate review_items: {metrics['duplicate_review_items']}",
        f"- papers with marks_total != 75: {metrics['bad_marks_papers']}",
        f"- papers with weighted_marks_for_tag != 75: {metrics['bad_weighted_papers']}",
        "",
    ]
    if not applied.empty:
        lines.extend(["## Auto-Applied Page Corrections", ""])
        lines.append("| paper_id | question_ref | old_qp_pdf_page | new_qp_pdf_page | reason |")
        lines.append("| --- | --- | --- | --- | --- |")
        for row in applied.to_dict("records"):
            old_page = int(float(row.get("old_qp_pdf_page")))
            new_page = int(float(row.get("suggested_qp_pdf_page")))
            safe_row = {k: str(v).replace("|", "/") for k, v in row.items()}
            safe_row["old_qp_pdf_page"] = str(old_page)
            safe_row["suggested_qp_pdf_page"] = str(new_page)
            lines.append(
                "| {paper_id} | {question_ref} | {old_qp_pdf_page} | {suggested_qp_pdf_page} | {reason} |".format(
                    **safe_row
                )
            )
        lines.append("")
    if errors:
        lines.extend(["## Errors", ""])
        lines.extend(f"- {err}" for err in errors)
        lines.append("")
    V11_REPORT.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    if not SOURCE_DB.exists():
        raise FileNotFoundError(SOURCE_DB)
    if not QA_REPORT.exists():
        raise FileNotFoundError(QA_REPORT)
    corrections = build_corrections()
    write_corrections_xlsx(corrections)
    applied = copy_and_patch_database(corrections)
    excel_counts = export_v11_excel(corrections)
    metrics, errors = validate_v11(excel_counts, corrections, applied)
    write_validation_report(metrics, errors, corrections, applied)
    print(f"qa_corrections={len(corrections)}")
    print(f"auto_applied={metrics['auto_applied_qp_page_corrections']}")
    print(f"notes_only={metrics['notes_only_corrections']}")
    print(f"v1_1_db={V11_DB}")
    print(f"v1_1_xlsx={V11_XLSX}")
    print(f"validation_report={V11_REPORT}")
    if errors:
        print("FAIL")
        for err in errors:
            print(f"- {err}")
        return 1
    print("PASS")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
