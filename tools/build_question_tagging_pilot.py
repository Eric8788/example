#!/usr/bin/env python3
"""Build the 0478 question-tagging pilot workbooks."""

from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable

import pandas as pd
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from pypdf import PdfReader


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "outputs" / "question_tagging_pilot"
PER_PAPER = OUT / "per_paper_tags"
KP_PATH = ROOT / "outputs" / "0478_knowledge_points" / "0478_2026-2028_syllabus_knowledge_points.xlsx"

MAIN_COLUMNS = [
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
    "needs_review",
    "evidence",
]


@dataclass(frozen=True)
class PaperMeta:
    paper_id: str
    source_type: str
    year: int
    season: str
    component: str
    variant: str
    qp_file: str
    ms_file: str


PAPERS = {
    "0478_m26_12": PaperMeta(
        "0478_m26_12",
        "past_paper",
        2026,
        "m",
        "12",
        "2",
        "26/m/0478_m26_qp_12.pdf",
        "26/m/0478_m26_ms_12.pdf",
    ),
    "0478_m26_22": PaperMeta(
        "0478_m26_22",
        "past_paper",
        2026,
        "m",
        "22",
        "2",
        "26/m/0478_m26_qp_22.pdf",
        "26/m/0478_m26_ms_22.pdf",
    ),
    "0478_y23_sp_1A": PaperMeta(
        "0478_y23_sp_1A",
        "specimen",
        2023,
        "y",
        "1",
        "A",
        "23/y/0478_y23_sp_1A.pdf",
        "23/y/0478_y23_sm_1A.pdf",
    ),
}


def tag(tag_id: str, role: str = "primary") -> tuple[str, str]:
    return tag_id, role


QUESTION_DATA = {
    "0478_m26_12": [
        ("1(a)", 1, 2, 6, [tag("KP025")], 0.92, "Binary storage unit relationship."),
        ("1(b)", 2, 2, 6, [tag("KP027"), tag("KP022", "supporting"), tag("KP023", "supporting")], 0.86, "Image file size from resolution and colour depth."),
        ("2(a)", 3, 2, 6, [tag("KP159")], 0.9, "Web browser functions beyond address bar and cookies."),
        ("2(b)(i)", 1, 3, 6, [tag("KP119")], 0.9, "Purpose of an IP address."),
        ("2(b)(ii)", 3, 3, 6, [tag("KP160")], 0.9, "DNS converts URL/domain name to IP address."),
        ("2(c)(i)", 1, 3, 7, [tag("KP162")], 0.92, "Meaning of a cookie."),
        ("2(c)(ii)", 2, 3, 7, [tag("KP163"), tag("KP164", "supporting")], 0.86, "Session and persistent cookie uses."),
        ("3(a)", 2, 4, 7, [tag("KP199"), tag("KP200", "supporting"), tag("KP201", "supporting"), tag("KP202", "supporting")], 0.82, "Robot characteristics for a drone."),
        ("3(b)(i)", 1, 4, 7, [tag("KP102"), tag("KP104", "supporting")], 0.86, "Sensor to detect nearby objects."),
        ("3(b)(ii)", 1, 4, 8, [tag("KP057")], 0.9, "Definition of a microprocessor."),
        ("3(b)(iii)", 4, 5, 8, [tag("KP195"), tag("KP089", "supporting"), tag("KP080", "supporting")], 0.86, "Sensor and microprocessor stop a drone using an actuator."),
        ("3(c)(i)", 1, 5, 8, [tag("KP042")], 0.86, "Meaning of a USB interface."),
        ("3(c)(ii)", 2, 5, 8, [tag("KP042"), tag("KP037", "supporting"), tag("KP040", "supporting")], 0.78, "USB transmits serial data in both directions."),
        ("4", 4, 6, 9, [tag("KP034"), tag("KP035", "supporting"), tag("KP036", "supporting"), tag("KP033", "supporting")], 0.86, "Packet structure and transmission across a network."),
        ("5(a)", 2, 8, 10, [tag("KP109")], 0.88, "Characteristics of secondary storage."),
        ("5(b)", 5, 8, 10, [tag("KP110"), tag("KP112")], 0.88, "Magnetic hard disk and SSD read operations."),
        ("5(c)(i)", 1, 9, 10, [tag("KP114")], 0.9, "Meaning of cloud storage."),
        ("5(c)(ii)", 2, 9, 11, [tag("KP115")], 0.86, "Advantages of cloud storage over local storage."),
        ("5(c)(iii)", 2, 9, 11, [tag("KP115")], 0.86, "Advantages of local storage over cloud storage."),
        ("6(a)", 1, 10, 11, [tag("KP003")], 0.9, "Denary 150 to 8-bit binary."),
        ("6(b)", 1, 10, 11, [tag("KP005")], 0.9, "Hexadecimal F08 to 12-bit binary."),
        ("6(c)", 1, 10, 11, [tag("KP009"), tag("KP010", "supporting")], 0.86, "Logical left binary shift."),
        ("6(d)", 1, 10, 11, [tag("KP012")], 0.82, "Positive two's-complement value to denary."),
        ("6(e)", 3, 11, 12, [tag("KP007"), tag("KP008", "supporting")], 0.88, "Binary addition of two 8-bit integers."),
        ("7(a)", 2, 12, 12, [tag("KP037"), tag("KP041")], 0.82, "Choose serial or parallel transmission with justification."),
        ("7(b)", 2, 12, 13, [tag("KP038", "supporting"), tag("KP039"), tag("KP040", "supporting"), tag("KP041")], 0.78, "Choose simplex, half-duplex or full-duplex with justification."),
        ("7(c)(i)", 1, 12, 13, [tag("KP044")], 0.86, "How transmission errors can occur."),
        ("7(c)(ii)", 3, 12, 13, [tag("KP051"), tag("KP044", "supporting")], 0.86, "ARQ with negative acknowledgement and timeout."),
        ("8(a)", 2, 14, 14, [tag("KP123")], 0.9, "System software compared with application software."),
        ("8(b)", 2, 14, 14, [tag("KP128")], 0.86, "OS function managing peripherals and drivers."),
        ("8(c)", 6, 15, 15, [tag("KP184"), tag("KP191"), tag("KP193"), tag("KP185"), tag("KP186"), tag("KP187"), tag("KP183")], 0.68, "Open-ended software security solutions and explanations."),
        ("8(d)", 2, 15, 16, [tag("KP133"), tag("KP107", "supporting"), tag("KP123", "supporting")], 0.72, "Definitions of firmware and operating system."),
        ("9(a)", 3, 16, 16, [tag("KP049"), tag("KP050", "supporting")], 0.88, "Check digit calculation and recalculation after input."),
        ("9(b)(i)", 2, 16, 17, [tag("KP139")], 0.9, "Meaning of a high-level language."),
        ("9(b)(ii)", 3, 16, 17, [tag("KP144"), tag("KP146", "supporting"), tag("KP148", "supporting")], 0.82, "Benefits of using a compiler during development."),
    ],
    "0478_m26_22": [
        ("1", 1, 2, 7, [tag("KP235")], 0.9, "Reason for verification check on input data."),
        ("2(a)(i)", 1, 2, 7, [tag("KP233")], 0.9, "Format validation check."),
        ("2(a)(ii)", 1, 2, 7, [tag("KP231")], 0.9, "Type validation check."),
        ("2(b)", 3, 2, 7, [tag("KP228")], 0.88, "Reasons validation checks are necessary."),
        ("2(c)", 6, 3, 8, [tag("KP245"), tag("KP228", "supporting"), tag("KP258", "supporting"), tag("KP260", "supporting"), tag("KP262", "supporting"), tag("KP288", "supporting"), tag("KP292", "supporting"), tag("KP255", "supporting"), tag("KP256", "supporting")], 0.78, "Pseudocode validation algorithm for 20 negative numbers in an array."),
        ("3", 6, 4, 9, [tag("KP210"), tag("KP211"), tag("KP212")], 0.86, "Analysis and design stages of the program development life cycle."),
        ("4", 1, 4, 9, [tag("KP286"), tag("KP285", "supporting"), tag("KP287", "supporting")], 0.74, "Maintainable program practice; remove blank lines is not helpful."),
        ("5(a)", 5, 6, 10, [tag("KP243"), tag("KP244"), tag("KP224", "supporting"), tag("KP289", "supporting"), tag("KP260", "supporting")], 0.82, "Find and correct errors in bubble sort pseudocode for a 2D array."),
        ("5(b)", 4, 7, 12, [tag("KP273"), tag("KP294"), tag("KP293"), tag("KP256", "supporting")], 0.86, "Nested iteration to output a 2D array."),
        ("5(c)", 2, 7, 12, [tag("KP224"), tag("KP243", "supporting"), tag("KP222", "supporting")], 0.7, "Possible sorting problem when first column values repeat."),
        ("6(a)", 5, 9, 13, [tag("KP242"), tag("KP265", "supporting"), tag("KP266", "supporting"), tag("KP268", "supporting")], 0.82, "Trace table for flowchart processing a sentence."),
        ("6(b)", 3, 9, 14, [tag("KP221"), tag("KP222"), tag("KP265", "supporting"), tag("KP266", "supporting")], 0.78, "Purpose of the flowchart algorithm."),
        ("6(c)", 3, 10, 14, [tag("KP255"), tag("KP256"), tag("KP260", "supporting"), tag("KP286", "supporting")], 0.78, "Improvements: prompts, output messages and repeat loop."),
        ("7(a)", 4, 11, 15, [tag("KP320"), tag("KP311", "supporting"), tag("KP312", "supporting"), tag("KP315", "supporting"), tag("KP316", "supporting"), tag("KP317", "supporting"), tag("KP328", "supporting")], 0.86, "Create logic circuit from expression with NAND, NOT, NOR and XOR."),
        ("7(b)", 4, 11, 16, [tag("KP323"), tag("KP318", "supporting"), tag("KP315", "supporting"), tag("KP316", "supporting"), tag("KP317", "supporting")], 0.86, "Complete truth table from a logic expression."),
        ("8(a)", 2, 12, 16, [tag("KP300")], 0.9, "Number of fields and records in a database table."),
        ("8(b)", 1, 12, 16, [tag("KP303"), tag("KP304", "supporting")], 0.88, "Reason IDCode is a better primary key."),
        ("8(c)", 3, 13, 17, [tag("KP310"), tag("KP305", "supporting"), tag("KP306", "supporting")], 0.86, "Output produced by SELECT-FROM-WHERE SQL."),
        ("8(d)", 5, 13, 17, [tag("KP305"), tag("KP306"), tag("KP307")], 0.88, "Complete SQL statement with SELECT, FROM, WHERE and ORDER BY."),
        ("9", 15, 14, 18, [tag("KP245"), tag("KP247"), tag("KP288"), tag("KP292"), tag("KP293"), tag("KP226"), tag("KP227"), tag("KP228"), tag("KP229"), tag("KP258"), tag("KP260"), tag("KP262"), tag("KP255"), tag("KP256"), tag("KP285"), tag("KP286")], 0.66, "Large programming task for survey voting with arrays, validation, counting and comments."),
    ],
    "0478_y23_sp_1A": [
        ("1(a)", 4, 2, 4, [tag("KP005")], 0.9, "Hexadecimal MAC address pairs converted to binary."),
        ("1(b)", 4, 2, 4, [tag("KP117"), tag("KP118", "supporting")], 0.9, "Meaning and structure of MAC addresses."),
        ("1(c)", 2, 2, 4, [tag("KP006")], 0.9, "Uses of hexadecimal in computer science."),
        ("1(d)(i)", 1, 3, 4, [tag("KP009")], 0.9, "Logical left shift of binary value."),
        ("1(d)(ii)", 1, 3, 4, [tag("KP010"), tag("KP011", "supporting")], 0.88, "Effect of left shift and lost bits."),
        ("1(e)", 2, 3, 4, [tag("KP013")], 0.9, "Negative denary represented in two's complement."),
        ("2(a)", 4, 4, 5, [tag("KP034"), tag("KP035", "supporting")], 0.9, "Structure of a data packet."),
        ("2(b)(i)", 1, 4, 5, [tag("KP029")], 0.86, "Benefit of compressing videos."),
        ("2(b)(ii)", 2, 4, 5, [tag("KP030"), tag("KP031"), tag("KP032", "supporting")], 0.88, "Lossy and lossless compression methods."),
        ("2(b)(iii)", 4, 5, 5, [tag("KP037"), tag("KP039"), tag("KP041")], 0.86, "Parallel half-duplex transmission choice."),
        ("2(c)(i)", 4, 5, 5, [tag("KP171")], 0.9, "Meaning of a DDoS attack."),
        ("2(c)(ii)", 1, 5, 5, [tag("KP191"), tag("KP193")], 0.78, "Firewall or proxy server to help prevent DDoS."),
        ("3(a)(i)", 3, 6, 6, [tag("KP119"), tag("KP120", "supporting"), tag("KP121", "supporting")], 0.86, "Characteristics of an IP address."),
        ("3(a)(ii)", 1, 6, 6, [tag("KP122")], 0.9, "Router sends data to the correct destination."),
        ("3(b)", 3, 6, 6, [tag("KP155")], 0.9, "Identify protocol, domain name and file name in a URL."),
        ("4(a)", 3, 7, 6, [tag("KP058"), tag("KP060", "supporting")], 0.9, "CPU components in Von Neumann architecture."),
        ("4(b)", 2, 7, 6, [tag("KP059"), tag("KP067", "supporting")], 0.86, "Purpose of the control unit."),
        ("4(c)(i)", 1, 7, 6, [tag("KP064"), tag("KP062", "supporting")], 0.78, "Purpose of a CPU core."),
        ("4(c)(ii)", 2, 7, 7, [tag("KP064")], 0.9, "Dual core CPU and performance."),
        ("4(d)", 1, 8, 7, [tag("KP133")], 0.86, "Bootstrap as firmware."),
        ("5(a)(i)", 2, 8, 7, [tag("KP139"), tag("KP141")], 0.9, "Advantages of high-level languages."),
        ("5(a)(ii)", 1, 8, 7, [tag("KP141")], 0.9, "Disadvantage of high-level languages."),
        ("5(b)", 1, 8, 7, [tag("KP149")], 0.88, "Meaning of an IDE."),
        ("6(a)", 2, 9, 7, [tag("KP201"), tag("KP202")], 0.88, "Robot electrical and programmable characteristics."),
        ("6(b)", 2, 9, 7, [tag("KP204")], 0.88, "Advantages of robots in a factory."),
        ("7(a)", 2, 9, 7, [tag("KP014"), tag("KP016", "supporting")], 0.78, "Meaning of a character set."),
        ("7(b)", 1, 9, 7, [tag("KP016"), tag("KP017", "supporting")], 0.86, "Unicode takes more storage because more bits encode each character."),
        ("8(a)", 4, 10, 8, [tag("KP113")], 0.9, "Diagram showing virtual memory created and used."),
        ("8(b)", 3, 10, 8, [tag("KP113")], 0.9, "Why virtual memory is needed for large 3D modelling data."),
        ("9", 5, 11, 8, [tag("KP053"), tag("KP052", "supporting")], 0.86, "Symmetric encryption terms and purpose."),
        ("10", 6, 11, 9, [tag("KP194"), tag("KP157", "supporting"), tag("KP054", "supporting"), tag("KP052", "supporting")], 0.82, "SSL process with certificates, public key and encrypted connection."),
    ],
}


def load_kp() -> pd.DataFrame:
    kp = pd.read_excel(KP_PATH, sheet_name="Knowledge Points")
    kp = kp.rename(
        columns={
            "TagID": "tag_id",
            "SyllabusRef": "syllabus_ref",
            "Topic": "topic",
            "Subtopic": "subtopic",
            "KnowledgePointCN": "knowledge_point_cn",
            "KnowledgePointEN": "knowledge_point_en",
            "TaggingScope": "tagging_scope",
            "Keywords": "keywords",
            "Paper": "paper",
        }
    )
    return kp


def build_links(kp: pd.DataFrame) -> pd.DataFrame:
    kp_index = kp.set_index("tag_id").to_dict("index")
    rows = []
    for paper_id, questions in QUESTION_DATA.items():
        meta = PAPERS[paper_id]
        for order, (qref, marks, qp_page, ms_page, tags, confidence, evidence) in enumerate(questions, start=1):
            weighted = marks / len(tags)
            for tag_id, role in tags:
                item = kp_index[tag_id]
                rows.append(
                    {
                        "paper_id": meta.paper_id,
                        "source_type": meta.source_type,
                        "year": meta.year,
                        "season": meta.season,
                        "component": meta.component,
                        "variant": meta.variant,
                        "qp_file": meta.qp_file,
                        "ms_file": meta.ms_file,
                        "question_ref": qref,
                        "question_order": order,
                        "qp_pdf_page": qp_page,
                        "ms_pdf_page": ms_page,
                        "marks_total": marks,
                        "tag_id": tag_id,
                        "syllabus_ref": item["syllabus_ref"],
                        "topic": item["topic"],
                        "subtopic": item["subtopic"],
                        "knowledge_point_cn": item["knowledge_point_cn"],
                        "tag_role": role,
                        "full_marks_for_tag": marks,
                        "weighted_marks_for_tag": weighted,
                        "confidence": confidence,
                        "needs_review": confidence < 0.75 or role == "uncertain",
                        "evidence": evidence,
                    }
                )
    return pd.DataFrame(rows, columns=MAIN_COLUMNS)


def by_question(links: pd.DataFrame) -> pd.DataFrame:
    rows = []
    for keys, group in links.groupby(
        [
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
        ],
        sort=False,
    ):
        first = group.iloc[0]
        rows.append(
            {
                **dict(
                    zip(
                        [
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
                        ],
                        keys,
                    )
                ),
                "marks_total": first["marks_total"],
                "tag_count": len(group),
                "tag_ids": "; ".join(group["tag_id"]),
                "syllabus_refs": "; ".join(group["syllabus_ref"].astype(str)),
                "primary_tags": "; ".join(group.loc[group["tag_role"] == "primary", "tag_id"]),
                "weighted_marks_sum": round(group["weighted_marks_for_tag"].sum(), 6),
                "min_confidence": group["confidence"].min(),
                "needs_review": bool(group["needs_review"].any()),
                "evidence": first["evidence"],
            }
        )
    return pd.DataFrame(rows)


def by_knowledge_point(links: pd.DataFrame, kp: pd.DataFrame) -> pd.DataFrame:
    grouped = (
        links.groupby(["tag_id", "syllabus_ref", "topic", "subtopic", "knowledge_point_cn"], sort=True)
        .agg(
            question_count=("question_ref", "count"),
            distinct_question_count=("question_ref", "nunique"),
            weighted_marks_total=("weighted_marks_for_tag", "sum"),
            full_marks_total=("full_marks_for_tag", "sum"),
            papers=("paper_id", lambda s: "; ".join(sorted(set(s)))),
            min_confidence=("confidence", "min"),
            review_link_count=("needs_review", "sum"),
        )
        .reset_index()
    )
    present = set(grouped["tag_id"])
    missing = kp.loc[~kp["tag_id"].isin(present), ["tag_id", "syllabus_ref", "topic", "subtopic", "knowledge_point_cn"]].copy()
    if not missing.empty:
        missing["question_count"] = 0
        missing["distinct_question_count"] = 0
        missing["weighted_marks_total"] = 0
        missing["full_marks_total"] = 0
        missing["papers"] = ""
        missing["min_confidence"] = ""
        missing["review_link_count"] = 0
        grouped = pd.concat([grouped, missing], ignore_index=True)
    grouped["weighted_marks_total"] = grouped["weighted_marks_total"].round(6)
    return grouped.sort_values(["tag_id"]).reset_index(drop=True)


def summary_by_paper(links: pd.DataFrame) -> pd.DataFrame:
    q = by_question(links)
    rows = []
    for paper_id, group in links.groupby("paper_id", sort=False):
        qg = q[q["paper_id"] == paper_id]
        rows.append(
            {
                "paper_id": paper_id,
                "question_count": len(qg),
                "tag_link_count": len(group),
                "low_confidence_question_count": int(qg["needs_review"].sum()),
                "marks_total_sum": round(qg["marks_total"].sum(), 6),
                "weighted_marks_sum": round(group["weighted_marks_for_tag"].sum(), 6),
                "all_questions_have_tag": bool((qg["tag_count"] >= 1).all()),
                "marks_total_is_75": round(qg["marks_total"].sum(), 6) == 75,
                "weighted_marks_is_75": abs(group["weighted_marks_for_tag"].sum() - 75) < 0.00001,
                "validation_status": "PASS"
                if round(qg["marks_total"].sum(), 6) == 75
                and abs(group["weighted_marks_for_tag"].sum() - 75) < 0.00001
                and bool((qg["tag_count"] >= 1).all())
                else "REVIEW",
            }
        )
    return pd.DataFrame(rows)


def manifest(links: pd.DataFrame) -> pd.DataFrame:
    q = by_question(links)
    summary = summary_by_paper(links).set_index("paper_id")
    rows = []
    for paper_id, meta in PAPERS.items():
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
                "question_count": int(summary.loc[paper_id, "question_count"]),
                "tag_link_count": int(summary.loc[paper_id, "tag_link_count"]),
                "review_question_count": int(summary.loc[paper_id, "low_confidence_question_count"]),
                "marks_total_sum": float(summary.loc[paper_id, "marks_total_sum"]),
                "weighted_marks_sum": float(summary.loc[paper_id, "weighted_marks_sum"]),
                "all_questions_have_tag": bool(summary.loc[paper_id, "all_questions_have_tag"]),
                "validation_status": summary.loc[paper_id, "validation_status"],
                "question_refs": "; ".join(q.loc[q["paper_id"] == paper_id, "question_ref"].astype(str)),
            }
        )
    return pd.DataFrame(rows)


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


def autofit(ws, max_width: int = 48) -> None:
    for col in ws.columns:
        letter = get_column_letter(col[0].column)
        values = [str(cell.value) for cell in col if cell.value is not None]
        width = min(max_width, max([len(v) for v in values] + [8]) + 2)
        ws.column_dimensions[letter].width = width


def add_sheet(wb: Workbook, name: str, df: pd.DataFrame) -> None:
    ws = wb.create_sheet(name)
    if df.empty:
        ws.append(["No rows"])
    else:
        ws.append(list(df.columns))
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


def workbook_sheets(links: pd.DataFrame, kp: pd.DataFrame) -> dict[str, pd.DataFrame]:
    bq = by_question(links)
    return {
        "QuestionTagLinks": links,
        "ByQuestion": bq,
        "ByKnowledgePoint": by_knowledge_point(links, kp),
        "Summary_ByPaper": summary_by_paper(links),
        "ReviewQueue": links[links["needs_review"]].copy(),
        "KnowledgePointIndex": knowledge_point_index(kp),
    }


def validate_outputs(paths: Iterable[Path]) -> None:
    for path in paths:
        wb = load_workbook(path, read_only=True, data_only=True)
        if not wb.sheetnames:
            raise RuntimeError(f"No sheets in {path}")
        wb.close()


def main() -> None:
    kp = load_kp()
    links = build_links(kp)

    OUT.mkdir(parents=True, exist_ok=True)
    PER_PAPER.mkdir(parents=True, exist_ok=True)

    manifest_df = manifest(links)
    write_workbook(OUT / "exam_paper_manifest.xlsx", {"ExamPaperManifest": manifest_df})

    output_paths = [OUT / "exam_paper_manifest.xlsx"]
    for paper_id in PAPERS:
        paper_links = links[links["paper_id"] == paper_id].copy()
        path = PER_PAPER / f"{paper_id}.xlsx"
        write_workbook(path, workbook_sheets(paper_links, kp))
        output_paths.append(path)

    bank_path = OUT / "0478_question_tag_bank_pilot.xlsx"
    write_workbook(bank_path, workbook_sheets(links, kp))
    output_paths.append(bank_path)

    validate_outputs(output_paths)

    print(summary_by_paper(links).to_string(index=False))
    print("Generated:")
    for path in output_paths:
        print(path)


if __name__ == "__main__":
    main()
