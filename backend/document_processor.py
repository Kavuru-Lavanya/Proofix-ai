import hashlib
import re
from datetime import datetime
from pathlib import Path
from typing import Optional

from docx import Document as DocxDocument
from pypdf import PdfReader

from config import ALLOWED_EXTENSIONS

CURRENT_YEAR = datetime.now().year


def compute_sha256(file_path: Path) -> str:
    h = hashlib.sha256()
    with open(file_path, "rb") as f:
        for block in iter(lambda: f.read(65536), b""):
            h.update(block)
    return h.hexdigest()


def is_allowed_file(filename: str) -> bool:
    if "." not in filename:
        return False
    ext = filename.rsplit(".", 1)[1].lower()
    return ext in ALLOWED_EXTENSIONS


def clean_text(text: str) -> str:
    if not text:
        return ""
    text = text.replace("\x00", "")
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    # Fix line-break hyphenation common in PDFs
    text = re.sub(r"(\w)-\n(\w)", r"\1\2", text)
    # Collapse excessive spaces while preserving paragraph breaks
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def detect_document_date_and_staleness(full_text: str, filename: str) -> tuple[Optional[str], Optional[str]]:
    """Detect explicit dates/years or legacy markers in document header/metadata to flag potentially outdated docs."""
    header = f"{filename}\n{full_text[:480]}"
    date_match = re.search(
        r"(?:last\s+updated|effective\s+date|date|version\s+date|revised)\s*[:\-]?\s*([A-Za-z]{3,9}\s+\d{1,2},?\s+20\d{2}|[A-Za-z]{3,9}\s+20\d{2}|20\d{2}-\d{2}-\d{2}|20\d{2})",
        header,
        re.IGNORECASE,
    )
    year_match = re.search(r"\b(201\d|202\d)\b", header)
    detected_date: Optional[str] = None
    detected_year: Optional[int] = None

    if date_match:
        detected_date = date_match.group(1).strip()
        ym = re.search(r"(20\d{2})", detected_date)
        if ym:
            detected_year = int(ym.group(1))
    elif year_match:
        detected_date = year_match.group(1)
        detected_year = int(year_match.group(1))

    warnings = []
    if detected_year and (CURRENT_YEAR - detected_year) >= 2:
        warnings.append(
            f"Document references year {detected_year} ({CURRENT_YEAR - detected_year} years prior to {CURRENT_YEAR}); verify whether policies remain current."
        )
    if re.search(
        r"\b(?:status\s*:\s*(?:legacy|deprecated|draft|historical)|legacy\s+platform|deprecated\s+(?:spec|policy|doc)|historical\s+notes|superseded|obsolete)\b",
        header,
        re.IGNORECASE,
    ):
        warnings.append("Document header/title contains legacy, deprecated, or draft markers indicating it may not reflect current production state.")

    staleness = " ".join(warnings) if warnings else None
    return detected_date, staleness


def _extract_pdf(file_path: Path) -> tuple[list[dict], str]:
    reader = PdfReader(str(file_path))
    pages = []
    for idx, page in enumerate(reader.pages, start=1):
        try:
            raw = page.extract_text() or ""
        except Exception:
            raw = ""
        txt = clean_text(raw)
        if txt:
            pages.append({"page_number": idx, "text": txt})
    if not pages:
        raise ValueError(
            "No extractable text found in PDF. The file may be image-only or scanned (OCR is not enabled in this mode)."
        )
    return pages, "exact"


def _paragraph_has_page_break(paragraph) -> bool:
    xml = paragraph._p.xml
    return ('w:type="page"' in xml) or ("w:lastRenderedPageBreak" in xml)


def _extract_docx(file_path: Path) -> tuple[list[dict], str]:
    doc = DocxDocument(str(file_path))
    pages: list[dict] = []
    current_page = 1
    current_lines: list[str] = []
    saw_explicit_break = False

    def flush_page(page_num: int):
        txt = clean_text("\n\n".join(current_lines))
        if txt:
            pages.append({"page_number": page_num, "text": txt})

    for para in doc.paragraphs:
        if _paragraph_has_page_break(para) and current_lines:
            saw_explicit_break = True
            flush_page(current_page)
            current_page += 1
            current_lines = []
        txt = para.text.strip()
        if not txt:
            continue
        style_name = (para.style.name or "") if para.style else ""
        if "Heading" in style_name or style_name == "Title":
            current_lines.append(f"## {txt}")
        else:
            current_lines.append(txt)

    # Include table content so policy matrices / RBAC tables are preserved
    for table in doc.tables:
        table_lines = []
        for row in table.rows:
            cells = [c.text.replace("\n", " ").strip() for c in row.cells]
            if any(cells):
                table_lines.append(" | ".join(cells))
        if table_lines:
            current_lines.append("\n".join(table_lines))

    if current_lines:
        flush_page(current_page)

    if not pages:
        raise ValueError("No readable text found in DOCX file.")

    # If Word didn't embed explicit page breaks, segment long single page into logical sections
    numbering_mode = "exact" if saw_explicit_break else "estimated"
    if not saw_explicit_break and len(pages) == 1 and len(pages[0]["text"]) > 2600:
        paragraphs = [p.strip() for p in pages[0]["text"].split("\n\n") if p.strip()]
        split_pages = []
        buf: list[str] = []
        buf_len = 0
        pnum = 1
        for p in paragraphs:
            if buf and buf_len + len(p) > 2200:
                split_pages.append({"page_number": pnum, "text": "\n\n".join(buf)})
                pnum += 1
                buf = [p]
                buf_len = len(p)
            else:
                buf.append(p)
                buf_len += len(p)
        if buf:
            split_pages.append({"page_number": pnum, "text": "\n\n".join(buf)})
        pages = split_pages

    return pages, numbering_mode


def _extract_txt(file_path: Path) -> tuple[list[dict], str]:
    raw_bytes = file_path.read_bytes()
    try:
        raw = raw_bytes.decode("utf-8")
    except UnicodeDecodeError:
        raw = raw_bytes.decode("latin-1", errors="replace")

    if not raw.strip():
        raise ValueError("The uploaded TXT file is empty.")

    # Check explicit form-feed or page markers
    if "\f" in raw:
        parts = [clean_text(p) for p in raw.split("\f")]
        pages = [{"page_number": i, "text": p} for i, p in enumerate(parts, start=1) if p]
        return pages, "exact"

    marker_split = re.split(r"\n\s*---\s*PAGE\s+\d+\s*---\s*\n", raw, flags=re.IGNORECASE)
    if len(marker_split) > 1:
        pages = [
            {"page_number": i, "text": clean_text(p)}
            for i, p in enumerate(marker_split, start=1)
            if clean_text(p)
        ]
        return pages, "exact"

    cleaned = clean_text(raw)
    if len(cleaned) <= 2600:
        return [{"page_number": 1, "text": cleaned}], "section"

    paragraphs = [p.strip() for p in cleaned.split("\n\n") if p.strip()]
    pages = []
    buf: list[str] = []
    buf_len = 0
    pnum = 1
    for p in paragraphs:
        if buf and buf_len + len(p) > 2200:
            pages.append({"page_number": pnum, "text": "\n\n".join(buf)})
            pnum += 1
            buf = [p]
            buf_len = len(p)
        else:
            buf.append(p)
            buf_len += len(p)
    if buf:
        pages.append({"page_number": pnum, "text": "\n\n".join(buf)})
    return pages, "estimated"


def _detect_heading(line: str) -> Optional[str]:
    stripped = line.strip()
    if stripped.startswith("## "):
        return stripped[3:].strip()[:120]
    if re.match(r"^\d+(\.\d+)*\.?\s+[A-Z][A-Za-z0-9 &/,\-:()]{3,80}$", stripped):
        return stripped[:120]
    if len(stripped) < 70 and stripped.isupper() and re.search(r"[A-Z]{3,}", stripped):
        return stripped.title()[:120]
    return None


def chunk_pages(pages: list[dict], target_chars: int = 580, overlap_chars: int = 90) -> list[dict]:
    """Divide extracted page texts into overlapping semantic chunks preserving page numbers & section headings."""
    chunks: list[dict] = []
    global_idx = 0
    active_heading: Optional[str] = None

    for page in pages:
        page_num = page["page_number"]
        page_text = page["text"]
        paragraphs = [p.strip() for p in page_text.split("\n\n") if p.strip()]
        cursor = 0
        buffer_parts: list[str] = []
        buffer_start = 0
        buffer_heading: Optional[str] = active_heading

        def emit_buffer():
            nonlocal global_idx, buffer_parts
            raw_chunk = "\n\n".join(buffer_parts).replace("## ", "").strip()
            if len(raw_chunk) < 25:
                buffer_parts = []
                return
            chunks.append(
                {
                    "chunk_index": global_idx,
                    "page_number": page_num,
                    "section_heading": buffer_heading or f"Page {page_num}",
                    "text": raw_chunk,
                    "char_start": buffer_start,
                    "char_end": buffer_start + len(raw_chunk),
                }
            )
            global_idx += 1

        for para in paragraphs:
            found_heading = _detect_heading(para.split("\n")[0])
            clean_para = para.replace("## ", "").strip()
            if found_heading:
                active_heading = found_heading
                # Start a fresh chunk at major headings if we already have substance
                if buffer_parts and sum(len(x) for x in buffer_parts) > 180:
                    emit_buffer()
                    buffer_parts = []
                    buffer_start = cursor
                buffer_heading = active_heading

            current_len = sum(len(x) for x in buffer_parts)
            if buffer_parts and (current_len + len(clean_para)) > target_chars:
                emit_buffer()
                # Carry trailing snippet for continuity overlap without splitting mid-word
                raw_tail = buffer_parts[-1][-overlap_chars:] if buffer_parts else ""
                if buffer_parts and len(buffer_parts[-1]) > overlap_chars and " " in raw_tail:
                    raw_tail = raw_tail.split(" ", 1)[1]
                prev_tail = raw_tail.strip()
                if len(prev_tail) > 35 and len(clean_para) < target_chars:
                    buffer_parts = [prev_tail, clean_para]
                else:
                    buffer_parts = [clean_para]
                buffer_start = cursor
                buffer_heading = active_heading
            else:
                if not buffer_parts:
                    buffer_start = cursor
                    buffer_heading = active_heading
                buffer_parts.append(clean_para)

            # Handle very large single paragraph by splitting on sentences
            if sum(len(x) for x in buffer_parts) > target_chars * 1.45:
                big = "\n\n".join(buffer_parts)
                sentences = re.split(r"(?<=[.!?])\s+", big)
                temp: list[str] = []
                temp_len = 0
                sub_start = buffer_start
                for sent in sentences:
                    if temp and temp_len + len(sent) > target_chars:
                        chunk_txt = " ".join(temp).strip()
                        if len(chunk_txt) >= 25:
                            chunks.append(
                                {
                                    "chunk_index": global_idx,
                                    "page_number": page_num,
                                    "section_heading": buffer_heading or f"Page {page_num}",
                                    "text": chunk_txt,
                                    "char_start": sub_start,
                                    "char_end": sub_start + len(chunk_txt),
                                }
                            )
                            global_idx += 1
                            sub_start += max(1, len(chunk_txt) - overlap_chars)
                        # Overlap last sentence if short
                        if temp and len(temp[-1]) <= overlap_chars + 40:
                            temp = [temp[-1], sent]
                            temp_len = len(temp[0]) + len(sent)
                        else:
                            temp = [sent]
                            temp_len = len(sent)
                    else:
                        temp.append(sent)
                        temp_len += len(sent)
                buffer_parts = [" ".join(temp).strip()] if temp else []
                buffer_start = sub_start

            cursor += len(para) + 2

        if buffer_parts:
            emit_buffer()

    return chunks


def extract_and_chunk_document(file_path: Path, original_filename: str) -> dict:
    """Extract text, preserve page metadata, detect staleness, and chunk a PDF/DOCX/TXT document."""
    ext = original_filename.rsplit(".", 1)[1].lower()
    if ext == "pdf":
        pages, numbering_mode = _extract_pdf(file_path)
    elif ext == "docx":
        pages, numbering_mode = _extract_docx(file_path)
    elif ext == "txt":
        pages, numbering_mode = _extract_txt(file_path)
    else:
        raise ValueError(f"Unsupported file type: .{ext}. Please upload PDF, DOCX, or TXT.")

    full_text = "\n\n".join(p["text"] for p in pages)
    chunks = chunk_pages(pages)
    if not chunks:
        raise ValueError("Document yielded no meaningful text chunks after extraction.")

    doc_date, staleness_warning = detect_document_date_and_staleness(full_text, original_filename)
    return {
        "file_type": ext.upper(),
        "page_count": max(p["page_number"] for p in pages),
        "page_numbering_mode": numbering_mode,
        "char_count": len(full_text),
        "chunk_count": len(chunks),
        "chunks": chunks,
        "doc_date": doc_date,
        "staleness_warning": staleness_warning,
        "sha256": compute_sha256(file_path),
    }
