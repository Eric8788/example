#!/usr/bin/env python3
"""Build the 0478 question-tagging database pilot from pilot_v2 data."""

from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Iterable

import pandas as pd
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from pypdf import PdfReader

import build_question_tagging_pilot as pilot


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "outputs" / "question_tagging_database_pilot"
PILOT_V2 = OUT / "pilot_v2"
DB_PATH = OUT / "0478_question_tag_bank_pilot.sqlite"
EXPORT_PATH = OUT / "0478_question_tag_bank_pilot_db_export.xlsx"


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


def confidence_label(score: float) -> str:
    if score >= 0.85:
        return "high"
    if score >= 0.75:
        return "medium"
    return "low"


def build_pilot_v2_frames() -> dict[str, pd.DataFrame]:
    kp = pilot.load_kp()
    source_links = pilot.build_links(kp)
    links = source_links.copy()
    links = links.rename(columns={"confidence": "confidence_score"})
    links["confidence"] = links["confidence_score"].map(confidence_label)
    links["tag_role"] = "secondary"

    for _, group in links.groupby(["paper_id", "question_ref"], sort=False):
        # Preserve the first original primary tag for the question. If the source
        # had no primary, fall back to the first tag row.
        source_group = source_links.loc[group.index]
        primary_candidates = source_group.index[source_group["tag_role"] == "primary"].tolist()
        primary_index = primary_candidates[0] if primary_candidates else group.index[0]
        links.loc[primary_index, "tag_role"] = "primary"

    links["needs_review"] = links["confidence"].eq("low")
    links["weighted_marks_for_tag"] = links.groupby(["paper_id", "question_ref"])["marks_total"].transform("first") / links.groupby(
        ["paper_id", "question_ref"]
    )["tag_id"].transform("count")
    links = links[LINK_COLUMNS]

    questions = by_question(links)
    by_kp = by_knowledge_point(links, kp)
    summary = summary_by_paper(links)
    review = review_queue(questions)
    kp_index = knowledge_point_index(kp)

    return {
        "QuestionTagLinks": links,
        "ByQuestion": questions,
        "ByKnowledgePoint": by_kp,
        "Summary_ByPaper": summary,
        "ReviewQueue": review,
        "KnowledgePointIndex": kp_index,
    }


def by_question(links: pd.DataFrame) -> pd.DataFrame:
    rows = []
    group_cols = [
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
    ]
    for keys, group in links.groupby(group_cols, sort=False):
        first = group.iloc[0]
        primary_tags = group.loc[group["tag_role"].eq("primary"), "tag_id"].tolist()
        rows.append(
            {
                **dict(zip(group_cols, keys)),
                "marks_total": first["marks_total"],
                "tag_count": len(group),
                "primary_tag_id": primary_tags[0] if primary_tags else "",
                "primary_tag_count": len(primary_tags),
                "tag_ids": "; ".join(group["tag_id"]),
                "secondary_tag_ids": "; ".join(group.loc[group["tag_role"].eq("secondary"), "tag_id"]),
                "syllabus_refs": "; ".join(group["syllabus_ref"].astype(str)),
                "weighted_marks_sum": group["weighted_marks_for_tag"].sum(),
                "confidence": first["confidence"],
                "confidence_score": first["confidence_score"],
                "needs_review": bool(first["needs_review"]),
                "evidence": first["evidence"],
            }
        )
    return pd.DataFrame(rows)


def by_knowledge_point(links: pd.DataFrame, kp: pd.DataFrame) -> pd.DataFrame:
    grouped = (
        links.groupby(["tag_id", "syllabus_ref", "topic", "subtopic", "knowledge_point_cn"], sort=True)
        .agg(
            tag_link_count=("tag_id", "size"),
            distinct_question_count=("question_ref", "nunique"),
            primary_link_count=("tag_role", lambda s: int((s == "primary").sum())),
            secondary_link_count=("tag_role", lambda s: int((s == "secondary").sum())),
            weighted_marks_total=("weighted_marks_for_tag", "sum"),
            full_marks_total=("full_marks_for_tag", "sum"),
            papers=("paper_id", lambda s: "; ".join(sorted(set(s)))),
            min_confidence_score=("confidence_score", "min"),
            review_link_count=("needs_review", "sum"),
        )
        .reset_index()
    )
    present = set(grouped["tag_id"])
    missing = kp.loc[~kp["tag_id"].isin(present), ["tag_id", "syllabus_ref", "topic", "subtopic", "knowledge_point_cn"]].copy()
    if not missing.empty:
        missing["tag_link_count"] = 0
        missing["distinct_question_count"] = 0
        missing["primary_link_count"] = 0
        missing["secondary_link_count"] = 0
        missing["weighted_marks_total"] = 0
        missing["full_marks_total"] = 0
        missing["papers"] = ""
        missing["min_confidence_score"] = ""
        missing["review_link_count"] = 0
        grouped = pd.concat([grouped, missing], ignore_index=True)
    return grouped.sort_values(["tag_id"]).reset_index(drop=True)


def summary_by_paper(links: pd.DataFrame) -> pd.DataFrame:
    questions = by_question(links)
    rows = []
    for paper_id, group in links.groupby("paper_id", sort=False):
        qg = questions[questions["paper_id"].eq(paper_id)]
        primary_conflicts = int((qg["primary_tag_count"] != 1).sum())
        rows.append(
            {
                "paper_id": paper_id,
                "question_count": len(qg),
                "tag_link_count": len(group),
                "review_question_count": int(qg["needs_review"].sum()),
                "marks_total_sum": qg["marks_total"].sum(),
                "weighted_marks_sum": group["weighted_marks_for_tag"].sum(),
                "primary_conflict_count": primary_conflicts,
                "all_questions_have_tag": bool((qg["tag_count"] >= 1).all()),
                "marks_total_is_75": abs(qg["marks_total"].sum() - 75) < 0.000001,
                "weighted_marks_is_75": abs(group["weighted_marks_for_tag"].sum() - 75) < 0.000001,
                "validation_status": "PASS"
                if primary_conflicts == 0
                and bool((qg["tag_count"] >= 1).all())
                and abs(qg["marks_total"].sum() - 75) < 0.000001
                and abs(group["weighted_marks_for_tag"].sum() - 75) < 0.000001
                else "REVIEW",
            }
        )
    return pd.DataFrame(rows)


def review_queue(questions: pd.DataFrame) -> pd.DataFrame:
    cols = [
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
        "primary_tag_id",
        "tag_ids",
        "confidence",
        "confidence_score",
        "needs_review",
        "evidence",
    ]
    return questions.loc[questions["needs_review"], cols].copy()


def knowledge_point_index(kp: pd.DataFrame) -> pd.DataFrame:
    return kp[
        [
            "tag_id",
            "paper",
            "syllabus_ref",
            "topic",
            "subtopic",
            "knowledge_point_cn",
            "knowledge_point_en",
            "tagging_scope",
            "keywords",
        ]
    ].copy()


def paper_rows() -> list[dict]:
    rows = []
    for paper_id, meta in pilot.PAPERS.items():
        rows.append(
            {
                "paper_id": paper_id,
                "source_type": meta.source_type,
                "year": meta.year,
                "season": meta.season,
                "component": meta.component,
                "variant": meta.variant,
                "qp_file": meta.qp_file,
                "ms_file": meta.ms_file,
                "qp_pdf_pages": len(PdfReader(str(ROOT / meta.qp_file)).pages),
                "ms_pdf_pages": len(PdfReader(str(ROOT / meta.ms_file)).pages),
                "expected_total_marks": 75,
            }
        )
    return rows


def reset_database(con: sqlite3.Connection) -> None:
    con.executescript(
        """
        PRAGMA foreign_keys = ON;

        DROP VIEW IF EXISTS v_question_tag_links;
        DROP VIEW IF EXISTS v_by_question;
        DROP VIEW IF EXISTS v_by_knowledge_point;
        DROP VIEW IF EXISTS v_summary_by_paper;
        DROP VIEW IF EXISTS v_review_queue;

        DROP TABLE IF EXISTS review_items;
        DROP TABLE IF EXISTS question_tags;
        DROP TABLE IF EXISTS questions;
        DROP TABLE IF EXISTS papers;
        DROP TABLE IF EXISTS knowledge_points;

        CREATE TABLE knowledge_points (
            tag_id TEXT PRIMARY KEY,
            paper TEXT,
            syllabus_ref TEXT NOT NULL,
            topic TEXT NOT NULL,
            subtopic TEXT NOT NULL,
            knowledge_point_cn TEXT NOT NULL,
            knowledge_point_en TEXT,
            tagging_scope TEXT,
            keywords TEXT
        );

        CREATE TABLE papers (
            paper_id TEXT PRIMARY KEY,
            source_type TEXT NOT NULL,
            year INTEGER NOT NULL,
            season TEXT NOT NULL,
            component TEXT NOT NULL,
            variant TEXT NOT NULL,
            qp_file TEXT NOT NULL,
            ms_file TEXT NOT NULL,
            qp_pdf_pages INTEGER NOT NULL,
            ms_pdf_pages INTEGER NOT NULL,
            expected_total_marks REAL NOT NULL DEFAULT 75
        );

        CREATE TABLE questions (
            question_id INTEGER PRIMARY KEY AUTOINCREMENT,
            paper_id TEXT NOT NULL REFERENCES papers(paper_id) ON DELETE CASCADE,
            question_ref TEXT NOT NULL,
            question_order INTEGER NOT NULL,
            qp_pdf_page INTEGER NOT NULL,
            ms_pdf_page INTEGER NOT NULL,
            marks_total REAL NOT NULL,
            confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
            confidence_score REAL NOT NULL,
            needs_review INTEGER NOT NULL CHECK (needs_review IN (0, 1)),
            evidence TEXT,
            UNIQUE (paper_id, question_ref)
        );

        CREATE TABLE question_tags (
            question_tag_id INTEGER PRIMARY KEY AUTOINCREMENT,
            question_id INTEGER NOT NULL REFERENCES questions(question_id) ON DELETE CASCADE,
            tag_id TEXT NOT NULL REFERENCES knowledge_points(tag_id),
            tag_role TEXT NOT NULL CHECK (tag_role IN ('primary', 'secondary')),
            full_marks_for_tag REAL NOT NULL,
            weighted_marks_for_tag REAL NOT NULL,
            confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
            confidence_score REAL NOT NULL,
            UNIQUE (question_id, tag_id)
        );

        CREATE UNIQUE INDEX idx_question_tags_one_primary
        ON question_tags(question_id)
        WHERE tag_role = 'primary';

        CREATE TABLE review_items (
            review_item_id INTEGER PRIMARY KEY AUTOINCREMENT,
            question_id INTEGER NOT NULL UNIQUE REFERENCES questions(question_id) ON DELETE CASCADE,
            review_reason TEXT NOT NULL,
            confidence TEXT NOT NULL CHECK (confidence IN ('high', 'medium', 'low')),
            confidence_score REAL NOT NULL,
            evidence TEXT
        );
        """
    )


def insert_data(con: sqlite3.Connection, frames: dict[str, pd.DataFrame]) -> None:
    kp = frames["KnowledgePointIndex"]
    papers = pd.DataFrame(paper_rows())
    questions = frames["ByQuestion"]
    links = frames["QuestionTagLinks"]
    reviews = frames["ReviewQueue"]

    kp.to_sql("knowledge_points", con, if_exists="append", index=False)
    papers.to_sql("papers", con, if_exists="append", index=False)

    question_cols = [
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
    q_insert = questions[question_cols].copy()
    q_insert["needs_review"] = q_insert["needs_review"].astype(int)
    q_insert.to_sql("questions", con, if_exists="append", index=False)

    q_ids = pd.read_sql_query("SELECT question_id, paper_id, question_ref FROM questions", con)
    links_insert = links.merge(q_ids, on=["paper_id", "question_ref"], how="left")
    if links_insert["question_id"].isna().any():
        raise RuntimeError("Some question_tags could not be mapped to questions.")
    tag_cols = [
        "question_id",
        "tag_id",
        "tag_role",
        "full_marks_for_tag",
        "weighted_marks_for_tag",
        "confidence",
        "confidence_score",
    ]
    links_insert[tag_cols].to_sql("question_tags", con, if_exists="append", index=False)

    reviews_insert = reviews.merge(q_ids, on=["paper_id", "question_ref"], how="left")
    review_rows = pd.DataFrame(
        {
            "question_id": reviews_insert["question_id"],
            "review_reason": "low confidence",
            "confidence": reviews_insert["confidence"],
            "confidence_score": reviews_insert["confidence_score"],
            "evidence": reviews_insert["evidence"],
        }
    )
    review_rows.to_sql("review_items", con, if_exists="append", index=False)


def create_views(con: sqlite3.Connection) -> None:
    con.executescript(
        """
        CREATE VIEW v_question_tag_links AS
        SELECT
            p.paper_id,
            p.source_type,
            p.year,
            p.season,
            p.component,
            p.variant,
            p.qp_file,
            p.ms_file,
            q.question_ref,
            q.question_order,
            q.qp_pdf_page,
            q.ms_pdf_page,
            q.marks_total,
            qt.tag_id,
            kp.syllabus_ref,
            kp.topic,
            kp.subtopic,
            kp.knowledge_point_cn,
            qt.tag_role,
            qt.full_marks_for_tag,
            qt.weighted_marks_for_tag,
            qt.confidence,
            qt.confidence_score,
            q.needs_review,
            q.evidence
        FROM question_tags qt
        JOIN questions q ON q.question_id = qt.question_id
        JOIN papers p ON p.paper_id = q.paper_id
        JOIN knowledge_points kp ON kp.tag_id = qt.tag_id;

        CREATE VIEW v_by_question AS
        SELECT
            p.paper_id,
            p.source_type,
            p.year,
            p.season,
            p.component,
            p.variant,
            p.qp_file,
            p.ms_file,
            q.question_ref,
            q.question_order,
            q.qp_pdf_page,
            q.ms_pdf_page,
            q.marks_total,
            COUNT(qt.question_tag_id) AS tag_count,
            SUM(CASE WHEN qt.tag_role = 'primary' THEN 1 ELSE 0 END) AS primary_tag_count,
            MAX(CASE WHEN qt.tag_role = 'primary' THEN qt.tag_id ELSE NULL END) AS primary_tag_id,
            GROUP_CONCAT(qt.tag_id, '; ') AS tag_ids,
            GROUP_CONCAT(CASE WHEN qt.tag_role = 'secondary' THEN qt.tag_id ELSE NULL END, '; ') AS secondary_tag_ids,
            GROUP_CONCAT(kp.syllabus_ref, '; ') AS syllabus_refs,
            SUM(qt.weighted_marks_for_tag) AS weighted_marks_sum,
            q.confidence,
            q.confidence_score,
            q.needs_review,
            q.evidence
        FROM questions q
        JOIN papers p ON p.paper_id = q.paper_id
        JOIN question_tags qt ON qt.question_id = q.question_id
        JOIN knowledge_points kp ON kp.tag_id = qt.tag_id
        GROUP BY q.question_id;

        CREATE VIEW v_by_knowledge_point AS
        SELECT
            kp.tag_id,
            kp.syllabus_ref,
            kp.topic,
            kp.subtopic,
            kp.knowledge_point_cn,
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
            (
                SELECT SUM(q2.marks_total)
                FROM questions q2
                WHERE q2.paper_id = p.paper_id
            ) AS marks_total_sum,
            SUM(qt.weighted_marks_for_tag) AS weighted_marks_sum,
            (
                SELECT COUNT(*)
                FROM (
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
                    SELECT COUNT(*)
                    FROM (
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
            p.paper_id,
            p.source_type,
            p.year,
            p.season,
            p.component,
            p.variant,
            p.qp_file,
            p.ms_file,
            q.question_ref,
            q.question_order,
            q.qp_pdf_page,
            q.ms_pdf_page,
            q.marks_total,
            bq.primary_tag_id,
            bq.tag_ids,
            ri.review_reason,
            ri.confidence,
            ri.confidence_score,
            q.evidence
        FROM review_items ri
        JOIN questions q ON q.question_id = ri.question_id
        JOIN papers p ON p.paper_id = q.paper_id
        JOIN v_by_question bq ON bq.paper_id = p.paper_id AND bq.question_ref = q.question_ref;
        """
    )


def autofit(ws, max_width: int = 52) -> None:
    for col in ws.columns:
        letter = get_column_letter(col[0].column)
        values = [str(cell.value) for cell in col if cell.value is not None]
        width = min(max_width, max([len(v) for v in values] + [8]) + 2)
        ws.column_dimensions[letter].width = width


def add_sheet(wb: Workbook, name: str, df: pd.DataFrame) -> None:
    ws = wb.create_sheet(name)
    ws.append(list(df.columns) if not df.empty else ["No rows"])
    for row in df.itertuples(index=False, name=None):
        ws.append(list(row))
    header_fill = PatternFill("solid", fgColor="1F4E78")
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = header_fill
        cell.alignment = Alignment(vertical="top", wrap_text=True)
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = Alignment(vertical="top", wrap_text=True)
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions
    autofit(ws)


def write_workbook(path: Path, sheets: dict[str, pd.DataFrame]) -> None:
    wb = Workbook()
    wb.remove(wb.active)
    for name, df in sheets.items():
        add_sheet(wb, name, df)
    path.parent.mkdir(parents=True, exist_ok=True)
    wb.save(path)


def export_from_db(con: sqlite3.Connection) -> dict[str, pd.DataFrame]:
    return {
        "QuestionTagLinks": pd.read_sql_query("SELECT * FROM v_question_tag_links ORDER BY paper_id, question_order, tag_role DESC, tag_id", con),
        "ByQuestion": pd.read_sql_query("SELECT * FROM v_by_question ORDER BY paper_id, question_order", con),
        "ByKnowledgePoint": pd.read_sql_query("SELECT * FROM v_by_knowledge_point ORDER BY tag_id", con),
        "Summary_ByPaper": pd.read_sql_query("SELECT * FROM v_summary_by_paper ORDER BY paper_id", con),
        "ReviewQueue": pd.read_sql_query("SELECT * FROM v_review_queue ORDER BY paper_id, question_order", con),
        "KnowledgePointIndex": pd.read_sql_query("SELECT * FROM knowledge_points ORDER BY tag_id", con),
    }


def validate_workbooks(paths: Iterable[Path]) -> None:
    for path in paths:
        wb = load_workbook(path, read_only=True, data_only=True)
        if not wb.sheetnames:
            raise RuntimeError(f"Workbook has no sheets: {path}")
        wb.close()


def run_local_checks(con: sqlite3.Connection) -> dict:
    checks = {}
    checks["table_counts"] = {
        name: con.execute(f"SELECT COUNT(*) FROM {name}").fetchone()[0]
        for name in ["knowledge_points", "papers", "questions", "question_tags", "review_items"]
    }
    checks["illegal_tag_roles"] = con.execute(
        "SELECT COUNT(*) FROM question_tags WHERE tag_role NOT IN ('primary', 'secondary')"
    ).fetchone()[0]
    checks["primary_conflicts"] = con.execute(
        """
        SELECT COUNT(*) FROM (
            SELECT question_id, SUM(CASE WHEN tag_role = 'primary' THEN 1 ELSE 0 END) AS primary_count
            FROM question_tags
            GROUP BY question_id
            HAVING primary_count != 1
        )
        """
    ).fetchone()[0]
    checks["missing_kp_tags"] = con.execute(
        """
        SELECT COUNT(*)
        FROM question_tags qt
        LEFT JOIN knowledge_points kp ON kp.tag_id = qt.tag_id
        WHERE kp.tag_id IS NULL
        """
    ).fetchone()[0]
    checks["summary"] = pd.read_sql_query("SELECT * FROM v_summary_by_paper ORDER BY paper_id", con)
    checks["review_duplicates"] = con.execute(
        """
        SELECT COUNT(*) FROM (
            SELECT question_id, COUNT(*) c
            FROM review_items
            GROUP BY question_id
            HAVING c != 1
        )
        """
    ).fetchone()[0]
    return checks


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    PILOT_V2.mkdir(parents=True, exist_ok=True)

    frames = build_pilot_v2_frames()
    write_workbook(PILOT_V2 / "0478_question_tag_bank_pilot_v2.xlsx", frames)
    for paper_id in pilot.PAPERS:
        paper_frames = frames.copy()
        paper_frames["QuestionTagLinks"] = frames["QuestionTagLinks"].loc[frames["QuestionTagLinks"]["paper_id"].eq(paper_id)].copy()
        paper_frames["ByQuestion"] = frames["ByQuestion"].loc[frames["ByQuestion"]["paper_id"].eq(paper_id)].copy()
        paper_frames["ByKnowledgePoint"] = by_knowledge_point(paper_frames["QuestionTagLinks"], pilot.load_kp())
        paper_frames["Summary_ByPaper"] = summary_by_paper(paper_frames["QuestionTagLinks"])
        paper_frames["ReviewQueue"] = review_queue(paper_frames["ByQuestion"])
        write_workbook(PILOT_V2 / "per_paper_tags" / f"{paper_id}_v2.xlsx", paper_frames)

    if DB_PATH.exists():
        DB_PATH.unlink()
    con = sqlite3.connect(DB_PATH)
    try:
        con.execute("PRAGMA foreign_keys = ON")
        reset_database(con)
        insert_data(con, frames)
        create_views(con)
        con.commit()
        checks = run_local_checks(con)
        export_frames = export_from_db(con)
        write_workbook(EXPORT_PATH, export_frames)
    finally:
        con.close()

    validate_workbooks([PILOT_V2 / "0478_question_tag_bank_pilot_v2.xlsx", EXPORT_PATH])

    print("Database:", DB_PATH)
    print("DB export:", EXPORT_PATH)
    print("Table counts:", checks["table_counts"])
    print("Illegal tag roles:", checks["illegal_tag_roles"])
    print("Primary conflicts:", checks["primary_conflicts"])
    print("Missing KP tags:", checks["missing_kp_tags"])
    print("Review duplicate groups:", checks["review_duplicates"])
    print(checks["summary"].to_string(index=False))


if __name__ == "__main__":
    main()
