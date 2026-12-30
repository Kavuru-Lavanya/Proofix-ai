# PROOFIX AI — Grounded Software Spec-to-Compliance Checker

> **"Don't just claim compliance. Prove it with evidence."**

PROOFIX AI is an enterprise cybersecurity SaaS platform that analyses software architecture documents, API specifications, security policies, and technical documentation against formal compliance requirements. Every verdict is strictly grounded in retrieved source passages, exact filenames, and preserved page numbers—with zero fabricated citations.

---

## Key Features

- **Real Document Ingestion Pipeline (PDF, DOCX, TXT)**: Extracts text server-side via `pypdf` and `python-docx`, preserves exact page numbers (or transparently marks estimated section breaks), computes SHA-256 hashes, flags potentially outdated/legacy documents, and indexes overlapping semantic chunks in SQLite.
- **8-Step Grounded Compliance Verification Engine**:
  1. Reading documents
  2. Extracting & chunking text
  3. Generating semantic embeddings (Gemini / OpenAI cloud embeddings when configured, or deterministic local semantic TF-IDF + concept vectors)
  4. Retrieving top-K relevant passages per requirement via cosine similarity
  5. Comparing retrieved evidence against the complete requirement (facets, scope, exceptions, negations)
  6. Assigning one of four statuses: `SUPPORTED`, `PARTIALLY SUPPORTED`, `UNSUPPORTED`, or `INSUFFICIENT EVIDENCE`
  7. Generating grounded explanations, missing evidence summaries, and recommended corrective actions
  8. Persisting audit runs, traceability chains, and history in SQLite
- **Evidence Traceability Matrix**: Interactive chain connecting `Requirement ID → Retrieved Evidence → Source Document → Page Number → Verification Explanation` with one-click jump to the exact extracted document passage.
- **Compliance Gap Analysis**: Clearly distinguishes **actual verified gaps** (missing or incomplete evidence) from **potential risks requiring human review** (cross-document contradictions and outdated/legacy document flags).
- **Keyword vs AI Comparison**: Runs a basic keyword matcher side-by-side with grounded semantic verification on the exact same documents and requirements—exposing real false positives with zero fabricated accuracy statistics.
- **Downloadable Audit Reports**: Export professional **PDF** audit reports (ReportLab), **CSV**, and **JSON** summaries.
- **Judge Demo Workspace**: Preloaded with real sample documents (`AcmePay_Architecture_Spec_v2.4.pdf`, `AcmePay_API_Security_Policy_v1.8.docx`, `Legacy_Platform_Notes_2021.txt`) and 8 security requirements (`SEC-001`–`SEC-008`). Clicking **Run Live Compliance Audit** executes the real verification pipeline end-to-end.
- **Enterprise UI**: Deep navy cybersecurity theme (with light mode toggle), electric blue and cyan accents, responsive mobile drawer, global search, tooltips explaining technical concepts, and Recharts analytics.
- **SQLite Session Authentication**: Branded split-screen Sign In & Create Account page (`LoginPage.tsx`) backed by Werkzeug-hashed passwords, `HttpOnly` `SameSite=Lax` session cookies (plus Bearer token support), server-side session expiry/logout, and a one-click **Judge Demo Account**.

---

## Architecture

```
Grounded ai/
├── backend/
│   ├── app.py                   # Flask REST API + CORS + PDF/CSV/JSON exports
│   ├── config.py                # Environment configuration (.env)
│   ├── database.py              # SQLite schema (WAL mode) & CRUD helpers
│   ├── document_processor.py    # PDF/DOCX/TXT extraction, page tracking & chunking
│   ├── embedding_engine.py      # Cloud embeddings + local semantic vector engine
│   ├── verification_engine.py   # 8-step grounded verification & contradiction detector
│   ├── report_generator.py      # ReportLab PDF audit report generator
│   ├── demo_seed.py             # Real sample PDF/DOCX/TXT generator & DB seeder
│   ├── demo_docs/               # Generated demo specification files
│   ├── data/                    # SQLite database & uploaded files (auto-created)
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/          # Sidebar, TopBar, EvidenceDrawer, LiveAuditModal, StatusBadge, Tooltip
│   │   ├── context/             # ThemeContext (dark deep navy / light mode)
│   │   ├── pages/               # Login, Dashboard, Demo, Documents, Requirements, Audit, Traceability, Gaps, Comparison
│   │   ├── api.ts               # Typed API client
│   │   ├── types.ts             # Shared TypeScript interfaces
│   │   ├── App.tsx
│   │   └── index.css            # Tailwind CSS v4 + design tokens
│   ├── vite.config.ts           # Dev server proxy (/api -> http://127.0.0.1:5000)
│   └── package.json
├── .env.example
└── README.md
```

---

## Installation & Setup

### Prerequisites
- Python 3.10+
- Node.js 18+ and npm

### 1. Configure Environment (Optional AI API Key)

Copy `.env.example` to `.env`:

```powershell
Copy-Item .env.example .env
```

- **No API key required** to run! PROOFIX AI automatically operates in **Local Grounded Verification Mode** using deterministic semantic TF-IDF + cybersecurity concept embeddings and a transparent facet-based verification engine.
- To enable LLM verification & cloud embeddings, set `GEMINI_API_KEY` or `OPENAI_API_KEY` inside `.env`. API keys are strictly server-side and never exposed to the frontend.

### 2. Install & Run the Backend (Flask API)

```powershell
cd backend
python -m pip install -r requirements.txt
python app.py
```

The Flask API starts on `http://127.0.0.1:5000` and automatically initializes the SQLite database and sample demo workspace.

### 3. Install & Run the Frontend (React + Vite)

Open a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Vite proxies all `/api/*` requests directly to `http://127.0.0.1:5000`.

Sign in using the pre-seeded **Judge Demo Account** (`judge@proofix.ai` / `ProofixDemo2026!`) or click **Create Account** to register a new auditor/engineer user.

### 4. Production Frontend Build

```powershell
cd frontend
npm run build
```

---

## Important Transparency Notes

- **No Keyword-Only Compliance**: A keyword match alone never marks a requirement as `SUPPORTED` (for example, mentioning generic *"encryption"* does not prove data is encrypted *at rest*).
- **Confidence / Signal Scores**: Displayed percentages represent evidence signal strength estimates (heuristic or model-based), **not** verified statistical accuracy percentages.
- **Demo Workspace**: Sample AcmePay documents and audit results are strictly for demonstration and do not constitute formal regulatory certification or legal advice.
- **Scanned PDFs**: Pure image-only PDFs without embedded text return an honest extraction error rather than pretending to succeed.
