import json
from pathlib import Path

from docx import Document as DocxDocument
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer
from werkzeug.security import generate_password_hash

from config import DEMO_DOCS_DIR
from database import get_conn, log_activity, utc_now_iso
from document_processor import extract_and_chunk_document
from embedding_engine import local_embed

DEMO_USER_EMAIL = "judge@proofix.ai"
DEMO_USER_PASS = "ProofixDemo2026!"
DEMO_USER_NAME = "Hackathon Judge"
DEMO_USER_ROLE = "Judge / Reviewer"

DEMO_REQUIREMENTS = [
    {
        "req_code": "SEC-001",
        "title": "Encrypt Sensitive Data at Rest",
        "description": "All sensitive data must be encrypted at rest.",
        "category": "Data Protection",
        "severity": "Critical",
    },
    {
        "req_code": "SEC-002",
        "title": "Encrypted API Transport",
        "description": "API communication must use encrypted transport.",
        "category": "Network Security",
        "severity": "Critical",
    },
    {
        "req_code": "SEC-003",
        "title": "Mandatory Authentication for Sensitive Resources",
        "description": "Access to sensitive resources must require authentication.",
        "category": "Identity & Access",
        "severity": "Critical",
    },
    {
        "req_code": "SEC-004",
        "title": "Security-Relevant Activity Logging",
        "description": "Security-relevant activities must be logged.",
        "category": "Audit & Monitoring",
        "severity": "High",
    },
    {
        "req_code": "SEC-005",
        "title": "Role-Based Access Control (RBAC)",
        "description": "User permissions must follow role-based access control.",
        "category": "Identity & Access",
        "severity": "High",
    },
    {
        "req_code": "SEC-006",
        "title": "Automated CI/CD Vulnerability Scanning",
        "description": "Automated vulnerability scanning and dependency checks must run in CI/CD pipelines before production releases.",
        "category": "Application Security",
        "severity": "High",
    },
    {
        "req_code": "SEC-007",
        "title": "Incident Response & Breach SLA",
        "description": "A formal incident response plan and breach notification SLA must be documented and maintained.",
        "category": "Governance",
        "severity": "Medium",
    },
    {
        "req_code": "SEC-008",
        "title": "Cryptographic Key Rotation Interval",
        "description": "Production cryptographic keys must be automatically rotated at least every 90 days.",
        "category": "Cryptography",
        "severity": "High",
    },
]


def _create_architecture_pdf(path: Path) -> None:
    """Create a realistic multi-page PDF architecture spec with nuanced compliance facts."""
    doc = SimpleDocTemplate(
        str(path),
        pagesize=letter,
        leftMargin=0.8 * inch,
        rightMargin=0.8 * inch,
        topMargin=0.8 * inch,
        bottomMargin=0.8 * inch,
    )
    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("H1", parent=styles["Heading1"], fontSize=18, spaceAfter=8)
    h2 = ParagraphStyle("H2", parent=styles["Heading2"], fontSize=12.5, spaceBefore=10, spaceAfter=4)
    p = ParagraphStyle("P", parent=styles["Normal"], fontSize=10, leading=14.5, spaceAfter=8)

    story = [
        Paragraph("AcmePay Cloud Platform — Software Architecture Specification v2.4", h1),
        Paragraph("Effective Date: March 2026 | Owner: Platform Security Engineering | Status: Approved Demo Spec", p),
        Spacer(1, 8),
        Paragraph("1. System Overview", h2),
        Paragraph(
            "AcmePay is a multi-tenant payment orchestration SaaS platform operating across containerized microservices. "
            "Incoming merchant traffic enters via an edge API Gateway before reaching Payment, Ledger, Identity, and Notification services. "
            "This specification describes the baseline security architecture for the production environment.",
            p,
        ),
        Paragraph("2. Data Protection & Cryptographic Controls", h2),
        Paragraph(
            "AcmePay uses industry-standard encryption to protect sensitive customer information and business workflows across the platform. "
            "Application secrets and API credentials are managed using cloud KMS with periodic review by the infrastructure engineering team. "
            "Detailed key lifecycle rotation schedules are not currently specified in this document.",
            p,
        ),
        Paragraph(
            "Note for architecture reviewers: This document does not explicitly confirm whether all production databases, analytical exports, "
            "temporary CSV staging files, and backup snapshots apply encryption specifically at rest.",
            p,
        ),
        PageBreak(),
        Paragraph("3. Transport Security & External Edge", h2),
        Paragraph(
            "All public merchant and dashboard API communication terminates at the Cloudflare-fronted API Gateway enforcing TLS 1.3 "
            "with strict HSTS headers. Plaintext HTTP requests arriving at the public edge are immediately redirected or dropped. "
            "Internal East-West traffic between core Payment and Ledger services uses mutual TLS (mTLS) certificates issued by the service mesh.",
            p,
        ),
        Paragraph("4. Audit Logging & Security Telemetry", h2),
        Paragraph(
            "Security-relevant activities are captured as structured JSON audit logs emitted by the API Gateway, Identity Service, and Payment Engine. "
            "Logged events explicitly include authentication attempts, failed logins, administrative actions, role changes, and sensitive data access events. "
            "All audit logs are shipped in real time to a centralized SIEM and archived to immutable, tamper-evident object storage with a 365-day retention policy.",
            p,
        ),
        PageBreak(),
        Paragraph("5. Build Pipeline & Release Readiness", h2),
        Paragraph(
            "Source code resides in a protected Git repository requiring peer code review and passing unit and integration tests prior to deployment. "
            "An automated vulnerability scanner and SCA dependency scanner are NOT currently configured in the CI/CD pipeline; "
            "engineers perform ad-hoc manual dependency reviews before major quarterly releases.",
            p,
        ),
        Paragraph("6. Observability & Operational Availability", h2),
        Paragraph(
            "Health probes run every 15 seconds across all service replicas. Operational latency and error rate dashboards are maintained for on-call SREs "
            "with PagerDuty alerting on elevated HTTP 5xx spikes.",
            p,
        ),
    ]
    doc.build(story)


def _create_api_policy_docx(path: Path) -> None:
    """Create a real DOCX API Security Specification with explicit page breaks and realistic gaps."""
    doc = DocxDocument()
    doc.add_heading("AcmePay API Security Policy v1.8", level=0)
    doc.add_paragraph("Last Updated: January 2026 | Classification: Internal Engineering Standard (Demo Document)")

    doc.add_heading("1. Authentication Requirements", level=1)
    doc.add_paragraph(
        "Access to all sensitive resources and protected REST API endpoints strictly requires authentication. "
        "The API Gateway validates OAuth 2.0 / OIDC credentials using short-lived RS256-signed JWT access tokens (15-minute expiry). "
        "Any request lacking a valid token is immediately rejected with HTTP 401 before reaching downstream business logic. "
        "Administrative portal logins additionally require hardware or TOTP multi-factor authentication (MFA)."
    )

    doc.add_heading("2. Authorization & Role-Based Access Control (RBAC)", level=1)
    doc.add_paragraph(
        "User-facing web portal permissions follow role-based access control (RBAC) enforcing least privilege. "
        "The authorization middleware evaluates role assignments on every request and returns HTTP 403 Forbidden for unauthorized actions."
    )

    table = doc.add_table(rows=4, cols=3)
    table.style = "Table Grid"
    headers = ["Role", "Permitted Scope", "Restrictions"]
    rows = [
        ["Viewer", "Read-only merchant dashboards and reports", "Cannot export raw PII or change settings"],
        ["Analyst", "Read transactions, create reconciliation queries", "Cannot manage API keys or users"],
        ["Admin", "Full tenant configuration and user role management", "Requires MFA and audit log tagging"],
    ]
    for i, h in enumerate(headers):
        table.rows[0].cells[i].text = h
    for r_idx, row_vals in enumerate(rows, start=1):
        for c_idx, val in enumerate(row_vals):
            table.rows[r_idx].cells[c_idx].text = val

    doc.add_page_break()

    doc.add_heading("3. Service-to-Service Token Exception", level=1)
    doc.add_paragraph(
        "However, for internal microservice-to-microservice endpoints inside the private cluster, "
        "the legacy billing connector currently uses a single static shared admin API key token instead of scoped RBAC roles. "
        "Migration to per-service scoped identities is planned for Q3 2026."
    )

    doc.add_heading("4. API Transport Standards", level=1)
    doc.add_paragraph(
        "All public API communication must use encrypted transport via HTTPS with TLS 1.3 (minimum TLS 1.2 for legacy merchant webhooks). "
        "API documentation enforces HSTS and modern AEAD cipher suites across production gateways."
    )

    doc.save(str(path))


def _create_legacy_notes_txt(path: Path) -> None:
    """Create a dated TXT note introducing real contradiction and staleness risks."""
    content = """AcmePay Legacy Platform Operational Notes (2021)
Last Updated: November 2021
Status: Legacy / Historical Notes — verify against current production deployments

1. Legacy Billing Bridge Transport
The legacy internal billing bridge service still communicates with the settlement worker over unencrypted HTTP port 8080 (http://billing-bridge.internal:8080) using older TLS 1.1 fallback settings on partner callbacks. Security engineering noted plans to retire this bridge, but decommissioning confirmation is not recorded in these notes.

2. Operational Logging Note
Older batch worker jobs emit local flat-file logs only and are not forwarded to the centralized SIEM store. Audit retention for those worker jobs is marked TBD.
"""
    path.write_text(content, encoding="utf-8")


def ensure_demo_files_exist() -> list[tuple[Path, str]]:
    DEMO_DOCS_DIR.mkdir(parents=True, exist_ok=True)
    pdf_path = DEMO_DOCS_DIR / "AcmePay_Architecture_Spec_v2.4.pdf"
    docx_path = DEMO_DOCS_DIR / "AcmePay_API_Security_Policy_v1.8.docx"
    txt_path = DEMO_DOCS_DIR / "Legacy_Platform_Notes_2021.txt"

    if not pdf_path.exists():
        _create_architecture_pdf(pdf_path)
    if not docx_path.exists():
        _create_api_policy_docx(docx_path)
    if not txt_path.exists():
        _create_legacy_notes_txt(txt_path)

    return [
        (pdf_path, "AcmePay_Architecture_Spec_v2.4.pdf"),
        (docx_path, "AcmePay_API_Security_Policy_v1.8.docx"),
        (txt_path, "Legacy_Platform_Notes_2021.txt"),
    ]


def seed_demo_data(force: bool = False) -> dict:
    """
    Seed realistic demonstration requirements and real PDF/DOCX/TXT documents into SQLite
    via the exact same extraction, chunking, and embedding pipeline used for user uploads.
    """
    demo_files = ensure_demo_files_exist()
    now = utc_now_iso()
    conn = get_conn()
    seeded_docs = 0
    seeded_reqs = 0

    try:
        if force:
            conn.execute("DELETE FROM audit_results")
            conn.execute("DELETE FROM audit_runs")
            conn.execute("DELETE FROM documents WHERE is_demo = 1")
            conn.execute("DELETE FROM requirements WHERE is_demo = 1")
            conn.commit()

        # Seed demo login account idempotently (hashed password, never plaintext)
        existing_demo_user = conn.execute(
            "SELECT id FROM users WHERE LOWER(email) = LOWER(?)",
            (DEMO_USER_EMAIL,),
        ).fetchone()
        if existing_demo_user is None:
            conn.execute(
                """
                INSERT INTO users (name, email, password_hash, role, is_demo, created_at)
                VALUES (?, ?, ?, ?, 1, ?)
                """,
                (
                    DEMO_USER_NAME,
                    DEMO_USER_EMAIL,
                    generate_password_hash(DEMO_USER_PASS),
                    DEMO_USER_ROLE,
                    now,
                ),
            )
            conn.commit()

        # Seed requirements idempotently
        existing_codes = {r["req_code"] for r in conn.execute("SELECT req_code FROM requirements").fetchall()}
        for req in DEMO_REQUIREMENTS:
            if req["req_code"] not in existing_codes:
                conn.execute(
                    """
                    INSERT INTO requirements (req_code, title, description, category, severity, is_demo, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, 1, ?, ?)
                    """,
                    (req["req_code"], req["title"], req["description"], req["category"], req["severity"], now, now),
                )
                seeded_reqs += 1
        conn.commit()

        # Seed documents via real extractor + chunker + local embeddings
        existing_docs = {
            r["original_filename"]
            for r in conn.execute("SELECT original_filename FROM documents WHERE is_demo = 1").fetchall()
        }
        for fpath, original_name in demo_files:
            if original_name in existing_docs:
                continue
            parsed = extract_and_chunk_document(fpath, original_name)
            cur = conn.execute(
                """
                INSERT INTO documents (
                    filename, original_filename, file_type, file_size, page_count,
                    page_numbering_mode, char_count, chunk_count, status, is_demo,
                    doc_date, staleness_warning, sha256, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'processed', 1, ?, ?, ?, ?)
                """,
                (
                    str(fpath),
                    original_name,
                    parsed["file_type"],
                    fpath.stat().st_size,
                    parsed["page_count"],
                    parsed["page_numbering_mode"],
                    parsed["char_count"],
                    parsed["chunk_count"],
                    parsed["doc_date"],
                    parsed["staleness_warning"],
                    parsed["sha256"],
                    now,
                ),
            )
            doc_id = cur.lastrowid
            for ch in parsed["chunks"]:
                vec = local_embed(ch["text"])
                conn.execute(
                    """
                    INSERT INTO document_chunks (
                        document_id, chunk_index, page_number, section_heading, text,
                        char_start, char_end, embedding_json, embedding_model, is_demo
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'local-tfidf-concept-v1', 1)
                    """,
                    (
                        doc_id,
                        ch["chunk_index"],
                        ch["page_number"],
                        ch["section_heading"],
                        ch["text"],
                        ch["char_start"],
                        ch["char_end"],
                        json.dumps(vec),
                    ),
                )
            seeded_docs += 1
        conn.commit()
    finally:
        conn.close()

    if seeded_docs or seeded_reqs:
        log_activity(
            "DEMO_SEEDED",
            "system",
            f"Initialized Judge Demo Workspace with {seeded_docs} sample document(s) and {seeded_reqs} requirement(s).",
        )

    return {"seeded_documents": seeded_docs, "seeded_requirements": seeded_reqs}
