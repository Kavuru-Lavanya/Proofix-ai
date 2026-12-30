import io
from datetime import datetime, timezone
from xml.sax.saxutils import escape

from reportlab.graphics.shapes import Drawing, Rect, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    HRFlowable,
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

NAVY = colors.HexColor("#0A1628")
SLATE = colors.HexColor("#1E293B")
CYAN = colors.HexColor("#06B6D4")
ELECTRIC = colors.HexColor("#2563EB")
MUTED = colors.HexColor("#64748B")
BORDER = colors.HexColor("#CBD5E1")
BG_LIGHT = colors.HexColor("#F8FAFC")

STATUS_COLORS = {
    "SUPPORTED": (colors.HexColor("#065F46"), colors.HexColor("#D1FAE5")),
    "PARTIALLY SUPPORTED": (colors.HexColor("#92400E"), colors.HexColor("#FEF3C7")),
    "UNSUPPORTED": (colors.HexColor("#991B1B"), colors.HexColor("#FEE2E2")),
    "INSUFFICIENT EVIDENCE": (colors.HexColor("#374151"), colors.HexColor("#E5E7EB")),
}


def _safe(val: object) -> str:
    if val is None:
        return "—"
    return escape(str(val))


def _status_bar_drawing(summary: dict, width: float = 504, height: float = 28) -> Drawing:
    d = Drawing(width, height)
    total = max(1, summary.get("total_requirements", 1))
    segments = [
        ("SUPPORTED", summary.get("supported", 0), colors.HexColor("#10B981")),
        ("PARTIALLY SUPPORTED", summary.get("partially_supported", 0), colors.HexColor("#F59E0B")),
        ("UNSUPPORTED", summary.get("unsupported", 0), colors.HexColor("#EF4444")),
        ("INSUFFICIENT EVIDENCE", summary.get("insufficient_evidence", 0), colors.HexColor("#64748B")),
    ]
    x = 0.0
    for label, count, col in segments:
        if count <= 0:
            continue
        seg_w = (count / total) * width
        d.add(Rect(x, 6, seg_w, 16, fillColor=col, strokeColor=colors.white, strokeWidth=0.6))
        if seg_w > 34:
            d.add(String(x + seg_w / 2, 10.5, f"{count}", fontSize=8.5, fillColor=colors.white, textAnchor="middle"))
        x += seg_w
    return d


def generate_audit_pdf(audit_run: dict, documents: list[dict], results: list[dict]) -> bytes:
    """Generate a clean, executive-grade PDF compliance verification report."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=letter,
        leftMargin=0.65 * inch,
        rightMargin=0.65 * inch,
        topMargin=0.6 * inch,
        bottomMargin=0.65 * inch,
        title=f"PROOFIX AI Audit Report — {audit_run.get('name', 'Compliance Audit')}",
        author="PROOFIX AI",
    )

    styles = getSampleStyleSheet()
    s_title = ParagraphStyle("Title", parent=styles["Heading1"], fontSize=22, textColor=colors.white, leading=26, spaceAfter=4)
    s_tag = ParagraphStyle("Tag", parent=styles["Normal"], fontSize=9.5, textColor=colors.HexColor("#93C5FD"), leading=12)
    s_h2 = ParagraphStyle("H2", parent=styles["Heading2"], fontSize=13, textColor=NAVY, spaceBefore=14, spaceAfter=6)
    s_body = ParagraphStyle("Body", parent=styles["Normal"], fontSize=8.7, textColor=SLATE, leading=12)
    s_muted = ParagraphStyle("Muted", parent=styles["Normal"], fontSize=7.8, textColor=MUTED, leading=10.5)
    s_quote = ParagraphStyle(
        "Quote",
        parent=styles["Normal"],
        fontSize=8.3,
        textColor=colors.HexColor("#0F172A"),
        leading=11.5,
        leftIndent=6,
        fontName="Helvetica-Oblique",
    )

    summary = audit_run.get("summary") or {}
    story = []

    # Branded Banner Header
    banner_data = [
        [
            Paragraph("<b>PROOFIX AI</b> — Compliance Verification Report", s_title),
        ],
        [
            Paragraph(
                "Don't just claim compliance. Prove it with evidence. &nbsp;|&nbsp; Grounded Spec-to-Compliance Checker",
                s_tag,
            ),
        ],
    ]
    banner = Table(banner_data, colWidths=[7.2 * inch])
    banner.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), NAVY),
                ("LEFTPADDING", (0, 0), (-1, -1), 16),
                ("RIGHTPADDING", (0, 0), (-1, -1), 16),
                ("TOPPADDING", (0, 0), (0, 0), 16),
                ("BOTTOMPADDING", (0, -1), (-1, -1), 14),
                ("LINEBELOW", (0, -1), (-1, -1), 2.5, CYAN),
            ]
        )
    )
    story.append(banner)
    story.append(Spacer(1, 10))

    # Demo / Local Mode Transparency Notice
    is_demo = bool(audit_run.get("is_demo"))
    mode = audit_run.get("mode", "local")
    if is_demo or mode == "local":
        notice_parts = []
        if is_demo:
            notice_parts.append("DEMO WORKSPACE: Generated against sample demonstration documents; NOT a real-world compliance certification.")
        if mode == "local":
            notice_parts.append("LOCAL ENGINE: Verified using local semantic TF-IDF embeddings and transparent rule-based grounding (no external LLM key configured).")
        notice = Table([[Paragraph(f"<b>NOTICE:</b> {' '.join(notice_parts)}", s_muted)]], colWidths=[7.2 * inch])
        notice.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#EFF6FF")),
                    ("BOX", (0, 0), (-1, -1), 0.75, colors.HexColor("#93C5FD")),
                    ("PADDING", (0, 0), (-1, -1), 8),
                ]
            )
        )
        story.append(notice)
        story.append(Spacer(1, 10))

    # Audit Metadata
    audit_date = audit_run.get("completed_at") or audit_run.get("started_at") or datetime.now(timezone.utc).isoformat()
    try:
        dt = datetime.fromisoformat(audit_date.replace("Z", "+00:00"))
        formatted_date = dt.strftime("%Y-%m-%d %H:%M UTC")
    except Exception:
        formatted_date = str(audit_date)

    meta_rows = [
        [Paragraph("<b>Audit Name</b>", s_body), Paragraph(_safe(audit_run.get("name")), s_body),
         Paragraph("<b>Audit Date</b>", s_body), Paragraph(_safe(formatted_date), s_body)],
        [Paragraph("<b>Audit Run ID</b>", s_body), Paragraph(f"#{_safe(audit_run.get('id'))}", s_body),
         Paragraph("<b>Verification Mode</b>", s_body), Paragraph(_safe(mode.upper()), s_body)],
        [Paragraph("<b>Embedding Engine</b>", s_body), Paragraph(_safe(audit_run.get("embedding_mode")), s_body),
         Paragraph("<b>Chunks Evaluated</b>", s_body), Paragraph(_safe(summary.get("chunks_searched", 0)), s_body)],
    ]
    meta_tbl = Table(meta_rows, colWidths=[1.3 * inch, 2.3 * inch, 1.4 * inch, 2.2 * inch])
    meta_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), BG_LIGHT),
                ("BACKGROUND", (2, 0), (2, -1), BG_LIGHT),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
                ("PADDING", (0, 0), (-1, -1), 6),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story.append(meta_tbl)

    # Executive Summary Metrics
    story.append(Paragraph("1. Executive Summary", s_h2))
    kpi_rows = [
        [
            Paragraph("<b>Coverage</b>", s_muted),
            Paragraph("<b>Supported</b>", s_muted),
            Paragraph("<b>Partially Supported</b>", s_muted),
            Paragraph("<b>Unsupported</b>", s_muted),
            Paragraph("<b>Insufficient Evidence</b>", s_muted),
            Paragraph("<b>High-Sev Gaps</b>", s_muted),
        ],
        [
            Paragraph(f"<b><font size=15 color='#2563EB'>{summary.get('compliance_coverage_pct', 0)}%</font></b>", s_body),
            Paragraph(f"<b><font size=15 color='#059669'>{summary.get('supported', 0)}</font></b>", s_body),
            Paragraph(f"<b><font size=15 color='#D97706'>{summary.get('partially_supported', 0)}</font></b>", s_body),
            Paragraph(f"<b><font size=15 color='#DC2626'>{summary.get('unsupported', 0)}</font></b>", s_body),
            Paragraph(f"<b><font size=15 color='#475569'>{summary.get('insufficient_evidence', 0)}</font></b>", s_body),
            Paragraph(f"<b><font size=15 color='#991B1B'>{summary.get('high_severity_gaps', 0)}</font></b>", s_body),
        ],
    ]
    kpi_tbl = Table(kpi_rows, colWidths=[1.2 * inch] * 6)
    kpi_tbl.setStyle(
        TableStyle(
            [
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("BACKGROUND", (0, 0), (-1, -1), BG_LIGHT),
                ("BOX", (0, 0), (-1, -1), 0.75, BORDER),
                ("INNERGRID", (0, 0), (-1, -1), 0.4, BORDER),
                ("TOPPADDING", (0, 0), (-1, 0), 6),
                ("BOTTOMPADDING", (0, 1), (-1, 1), 8),
            ]
        )
    )
    story.append(kpi_tbl)
    story.append(Spacer(1, 6))
    story.append(_status_bar_drawing(summary, width=7.2 * inch, height=26))
    story.append(Paragraph(
        f"Total requirements evaluated: {summary.get('total_requirements', len(results))} &nbsp;|&nbsp; "
        f"Documents analysed: {len(documents)} &nbsp;|&nbsp; "
        f"Cross-doc contradictions flagged: {summary.get('contradictions', 0)} &nbsp;|&nbsp; "
        f"Confidence values are verification signal estimates, NOT verified accuracy percentages.",
        s_muted,
    ))

    # Documents Analyzed
    story.append(Paragraph("2. Documents Analysed", s_h2))
    doc_rows = [[
        Paragraph(f"<font color='white'><b>{lbl}</b></font>", s_body)
        for lbl in ("Filename", "Type", "Pages", "Chunks", "Date / Staleness Flag")
    ]]
    for d in documents:
        date_info = d.get("doc_date") or "Unspecified"
        if d.get("staleness_warning"):
            date_info = f"{date_info} — Review: potentially outdated"
        doc_rows.append([
            Paragraph(_safe(d.get("original_filename")), s_body),
            Paragraph(_safe(d.get("file_type")), s_body),
            Paragraph(_safe(d.get("page_count")), s_body),
            Paragraph(_safe(d.get("chunk_count")), s_body),
            Paragraph(_safe(date_info), s_muted),
        ])
    doc_tbl = Table(doc_rows, colWidths=[2.6 * inch, 0.55 * inch, 0.55 * inch, 0.6 * inch, 2.9 * inch])
    doc_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, BG_LIGHT]),
                ("PADDING", (0, 0), (-1, -1), 5),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story.append(doc_tbl)

    # Detailed Requirement Findings
    story.append(Paragraph("3. Detailed Requirement Findings & Evidence Traceability", s_h2))
    for r in results:
        status = r.get("status", "INSUFFICIENT EVIDENCE")
        fg_col, bg_col = STATUS_COLORS.get(status, (SLATE, colors.HexColor("#E2E8F0")))
        ref = (
            f"{_safe(r.get('document_filename'))} — Page {_safe(r.get('page_number'))}"
            if r.get("document_filename")
            else "No matching source document cited"
        )
        header_tbl = Table(
            [[
                Paragraph(f"<b>{_safe(r.get('req_code'))}: {_safe(r.get('req_title'))}</b>", s_body),
                Paragraph(f"<font color='{fg_col.hexval()}'><b>{_safe(status)}</b></font>", ParagraphStyle("St", parent=s_body, alignment=2)),
            ]],
            colWidths=[5.2 * inch, 2.0 * inch],
        )
        header_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), bg_col),
                    ("BOX", (0, 0), (-1, -1), 0.6, fg_col),
                    ("PADDING", (0, 0), (-1, -1), 6),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ]
            )
        )

        body_rows = [
            [Paragraph("<b>Requirement</b>", s_muted), Paragraph(_safe(r.get("req_description")), s_body)],
            [Paragraph("<b>Category / Severity</b>", s_muted), Paragraph(f"{_safe(r.get('req_category'))} &nbsp;|&nbsp; {_safe(r.get('req_severity'))} &nbsp;|&nbsp; Signal: {round(float(r.get('confidence_score') or 0)*100)}% (est.)", s_body)],
            [Paragraph("<b>Source Reference</b>", s_muted), Paragraph(ref, s_body)],
            [Paragraph("<b>Evidence Excerpt</b>", s_muted), Paragraph(f"\"{_safe(r.get('evidence_excerpt'))}\"" if r.get("evidence_excerpt") else "<i>No supporting excerpt found.</i>", s_quote)],
            [Paragraph("<b>Explanation</b>", s_muted), Paragraph(_safe(r.get("explanation")), s_body)],
            [Paragraph("<b>Missing Evidence</b>", s_muted), Paragraph(_safe(r.get("missing_evidence")), s_body)],
            [Paragraph("<b>Recommended Action</b>", s_muted), Paragraph(_safe(r.get("recommended_action")), s_body)],
        ]
        if r.get("is_contradiction") and r.get("contradiction_detail"):
            body_rows.append([
                Paragraph("<font color='#991B1B'><b>Contradiction Risk</b></font>", s_muted),
                Paragraph(_safe(r.get("contradiction_detail")), s_body),
            ])
        detail_tbl = Table(body_rows, colWidths=[1.45 * inch, 5.75 * inch])
        detail_tbl.setStyle(
            TableStyle(
                [
                    ("GRID", (0, 0), (-1, -1), 0.4, BORDER),
                    ("BACKGROUND", (0, 0), (0, -1), BG_LIGHT),
                    ("PADDING", (0, 0), (-1, -1), 4.5),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ]
            )
        )
        story.append(KeepTogether([header_tbl, detail_tbl, Spacer(1, 9)]))

    # Compliance Gap Analysis Summary
    gaps = [r for r in results if r.get("status") != "SUPPORTED" or r.get("is_contradiction") or r.get("is_outdated")]
    story.append(Paragraph("4. Compliance Gap Analysis & Corrective Actions", s_h2))
    if not gaps:
        story.append(Paragraph("All evaluated requirements were supported by grounded evidence with no flagged contradictions.", s_body))
    else:
        gap_rows = [[
            Paragraph("<font color='white'><b>Req ID</b></font>", s_body),
            Paragraph("<font color='white'><b>Finding Type</b></font>", s_body),
            Paragraph("<font color='white'><b>Severity</b></font>", s_body),
            Paragraph("<font color='white'><b>Action Required</b></font>", s_body),
        ]]
        for g in gaps:
            ftype = "Actual Gap" if g.get("status") in ("UNSUPPORTED", "PARTIALLY SUPPORTED", "INSUFFICIENT EVIDENCE") else "Risk (Review)"
            if g.get("is_contradiction"):
                ftype += " + Contradiction"
            if g.get("is_outdated"):
                ftype += " + Outdated Doc"
            gap_rows.append([
                Paragraph(f"<b>{_safe(g.get('req_code'))}</b>", s_body),
                Paragraph(_safe(ftype), s_muted),
                Paragraph(_safe(g.get("req_severity")), s_body),
                Paragraph(_safe(g.get("recommended_action")), s_body),
            ])
        gap_tbl = Table(gap_rows, colWidths=[0.85 * inch, 1.55 * inch, 0.8 * inch, 4.0 * inch])
        gap_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                    ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, BG_LIGHT]),
                    ("PADDING", (0, 0), (-1, -1), 5),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ]
            )
        )
        story.append(gap_tbl)

    story.append(Spacer(1, 14))
    story.append(HRFlowable(width="100%", thickness=0.6, color=BORDER))
    story.append(Spacer(1, 4))
    story.append(
        Paragraph(
            "Disclaimer: PROOFIX AI performs evidence-grounded document analysis and highlights gaps or conflicting statements "
            "for human review. It does not constitute legal advice or formal regulatory certification.",
            s_muted,
        )
    )

    def add_page_number(canvas, _doc):
        canvas.saveState()
        canvas.setFont("Helvetica", 7.5)
        canvas.setFillColor(MUTED)
        canvas.drawString(0.65 * inch, 0.35 * inch, "PROOFIX AI — Grounded Software Spec-to-Compliance Checker")
        canvas.drawRightString(7.85 * inch, 0.35 * inch, f"Page {canvas.getPageNumber()}")
        canvas.restoreState()

    doc.build(story, onFirstPage=add_page_number, onLaterPages=add_page_number)
    return buf.getvalue()
