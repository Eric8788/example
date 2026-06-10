#!/usr/bin/env python3
"""Extract page-level text for the 0478 question-tagging pilot PDFs."""

from __future__ import annotations

import json
from pathlib import Path

from pypdf import PdfReader


ROOT = Path(__file__).resolve().parents[1]
PDFS = [
    "26/m/0478_m26_qp_12.pdf",
    "26/m/0478_m26_ms_12.pdf",
    "26/m/0478_m26_qp_22.pdf",
    "26/m/0478_m26_ms_22.pdf",
    "23/y/0478_y23_sp_1A.pdf",
    "23/y/0478_y23_sm_1A.pdf",
]


def extract_pdf(path: Path) -> dict:
    reader = PdfReader(str(path))
    pages = []
    for index, page in enumerate(reader.pages, start=1):
        text = page.extract_text() or ""
        pages.append({"page": index, "text": text})
    return {"file": str(path.relative_to(ROOT)), "page_count": len(pages), "pages": pages}


def main() -> None:
    output_dir = ROOT / "outputs" / "question_tagging_pilot" / "_extracted_text"
    output_dir.mkdir(parents=True, exist_ok=True)
    for pdf in PDFS:
        data = extract_pdf(ROOT / pdf)
        safe_name = pdf.replace("/", "__").replace(".pdf", ".json")
        (output_dir / safe_name).write_text(
            json.dumps(data, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        print(f"{pdf}: {data['page_count']} pages -> {output_dir / safe_name}")


if __name__ == "__main__":
    main()
