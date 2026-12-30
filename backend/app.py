import csv
import hashlib
import io
import json
import os
import re
import secrets
import threading
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from flask import Flask, Response, g, jsonify, make_response, request, send_file
from flask_cors import CORS
from werkzeug.security import check_password_hash, generate_password_hash
from werkzeug.utils import secure_filename

from config import (
    ALLOWED_ORIGINS,
    MAX_CONTENT_LENGTH,
    MAX_CONTENT_LENGTH_MB,
    PORT,
    UPLOAD_FOLDER,
    get_ai_status,
)
from database import (
    create_session,
    create_user,
    delete_other_sessions,
    delete_session,
    get_audit_results,
    get_audit_run,
    get_conn,
    get_document,
    get_document_chunks,
    get_latest_completed_run,
    get_requirement,
    get_user_by_email,
    get_user_by_session_hash,
    init_db,
    list_activity_logs,
    list_audit_runs,
    list_documents,
    list_requirements,
    log_activity,
    update_user_last_login,
    update_user_password,
    update_user_profile,
    utc_now_iso,
)
from demo_seed import seed_demo_data
from document_processor import extract_and_chunk_document, is_allowed_file
from embedding_engine import embed_texts
from report_generator import generate_audit_pdf
from verification_engine import execute_audit_pipeline

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = MAX_CONTENT_LENGTH
CORS(app, resources={r"/api/*": {"origins": ALLOWED_ORIGINS}}, supports_credentials=True)

SESSION_COOKIE_NAME = "proofix_session"
SESSION_TTL_DAYS = 7
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PUBLIC_PATHS = {
    "/api/health",
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/logout",
}


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _extract_session_token() -> str:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()
        if token:
            return token
    return request.cookies.get(SESSION_COOKIE_NAME, "").strip()


def _issue_session_response(user: dict, status_code: int = 200):
    raw_token = secrets.token_urlsafe(32)
    token_hash = _hash_token(raw_token)
    expires_at = (datetime.now(timezone.utc) + timedelta(days=SESSION_TTL_DAYS)).isoformat()
    create_session(token_hash, int(user["id"]), expires_at)
    update_user_last_login(int(user["id"]))

    resp = make_response(jsonify({"user": user, "token": raw_token}), status_code)
    resp.set_cookie(
        SESSION_COOKIE_NAME,
        raw_token,
        max_age=SESSION_TTL_DAYS * 86400,
        httponly=True,
        samesite="Lax",
        secure=False,
        path="/",
    )
    return resp


@app.before_request
def enforce_auth():
    if request.method == "OPTIONS" or not request.path.startswith("/api/"):
        return None
    if request.path in PUBLIC_PATHS:
        return None
    token = _extract_session_token()
    if not token:
        return jsonify({"error": "Authentication required. Please sign in."}), 401
    user = get_user_by_session_hash(_hash_token(token))
    if not user:
        return jsonify({"error": "Session expired or invalid. Please sign in again."}), 401
    g.current_user = user
    return None

# Initialize DB & ensure Judge Demo Workspace docs/requirements exist on startup
init_db()
seed_demo_data(force=False)


@app.errorhandler(413)
def file_too_large(_e):
    return jsonify({"error": f"File exceeds maximum allowed size of {MAX_CONTENT_LENGTH_MB} MB."}), 413


@app.errorhandler(404)
def not_found(_e):
    return jsonify({"error": "Endpoint not found."}), 404


@app.errorhandler(500)
def internal_error(_e):
    return jsonify({"error": "An unexpected internal server error occurred."}), 500


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "service": "PROOFIX AI Backend", "ai": get_ai_status()})


# ---------------------------------------------------------------------------
# Authentication API
# ---------------------------------------------------------------------------
@app.route("/api/auth/register", methods=["POST"])
def api_auth_register():
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    role = str(data.get("role", "Security Engineer")).strip() or "Security Engineer"

    if not name or len(name) < 2:
        return jsonify({"error": "Please enter your full name (at least 2 characters)."}), 400
    if not EMAIL_RE.match(email):
        return jsonify({"error": "Please enter a valid email address."}), 400
    if len(password) < 8:
        return jsonify({"error": "Password must be at least 8 characters long."}), 400

    allowed_roles = {"Security Engineer", "Compliance Auditor", "Product Lead", "Judge / Reviewer"}
    if role not in allowed_roles:
        role = "Security Engineer"

    if get_user_by_email(email) is not None:
        return jsonify({"error": "An account with this email already exists. Please sign in."}), 409

    user = create_user(
        name=name,
        email=email,
        password_hash=generate_password_hash(password),
        role=role,
        is_demo=False,
    )
    log_activity("USER_REGISTERED", "user", f"New user account created: {email} ({role}).", user["id"])
    return _issue_session_response(user, status_code=201)


@app.route("/api/auth/login", methods=["POST"])
def api_auth_login():
    data = request.get_json(silent=True) or {}
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    user_row = get_user_by_email(email, include_hash=True)
    if not user_row or not check_password_hash(user_row["password_hash"], password):
        return jsonify({"error": "Invalid email or password."}), 401

    public_user = {k: v for k, v in user_row.items() if k != "password_hash"}
    public_user["is_demo"] = bool(public_user.get("is_demo"))
    log_activity("USER_LOGIN", "user", f"User signed in: {email}.", public_user["id"])
    return _issue_session_response(public_user, status_code=200)


@app.route("/api/auth/logout", methods=["POST"])
def api_auth_logout():
    token = _extract_session_token()
    if token:
        delete_session(_hash_token(token))
    resp = make_response(jsonify({"logged_out": True}), 200)
    resp.delete_cookie(SESSION_COOKIE_NAME, path="/")
    return resp


@app.route("/api/auth/me", methods=["GET"])
def api_auth_me():
    return jsonify({"user": g.current_user})


@app.route("/api/auth/profile", methods=["PUT"])
def api_auth_update_profile():
    user = g.current_user
    data = request.get_json(silent=True) or {}
    name = str(data.get("name", "")).strip()
    role = str(data.get("role", user.get("role", "Security Engineer"))).strip() or "Security Engineer"

    if len(name) < 2:
        return jsonify({"error": "Display name must be at least 2 characters."}), 400
    allowed_roles = {"Security Engineer", "Compliance Auditor", "Product Lead", "Judge / Reviewer"}
    if role not in allowed_roles:
        role = user.get("role", "Security Engineer")

    updated = update_user_profile(int(user["id"]), name, role)
    log_activity("PROFILE_UPDATED", "user", f"Updated profile for {user['email']}.", user["id"])
    return jsonify({"user": updated})


@app.route("/api/auth/change-password", methods=["POST"])
def api_auth_change_password():
    user = g.current_user
    if user.get("is_demo"):
        return jsonify({"error": "Password changes are disabled for the shared Judge Demo Account."}), 403

    data = request.get_json(silent=True) or {}
    current_pw = str(data.get("current_password", ""))
    new_pw = str(data.get("new_password", ""))
    if not current_pw or not new_pw:
        return jsonify({"error": "Current password and new password are required."}), 400
    if len(new_pw) < 8:
        return jsonify({"error": "New password must be at least 8 characters long."}), 400

    full_user = get_user_by_email(user["email"], include_hash=True)
    if not full_user or not check_password_hash(full_user["password_hash"], current_pw):
        return jsonify({"error": "Current password is incorrect."}), 401

    update_user_password(int(user["id"]), generate_password_hash(new_pw))
    token = _extract_session_token()
    if token:
        delete_other_sessions(int(user["id"]), _hash_token(token))
    log_activity("PASSWORD_CHANGED", "user", f"Password updated for {user['email']} (other sessions signed out).", user["id"])
    return jsonify({"updated": True})


@app.route("/api/dashboard", methods=["GET"])
def dashboard():
    docs = list_documents(include_demo=True)
    reqs = list_requirements(include_demo=True)
    runs = list_audit_runs(limit=15)
    latest_run = get_latest_completed_run()
    activity = list_activity_logs(limit=12)

    results = get_audit_results(latest_run["id"]) if latest_run else []
    summary = (latest_run.get("summary") if latest_run else None) or {
        "total_requirements": 0,
        "total_documents": 0,
        "supported": 0,
        "partially_supported": 0,
        "unsupported": 0,
        "insufficient_evidence": 0,
        "compliance_coverage_pct": 0.0,
        "weighted_readiness_pct": 0.0,
        "contradictions": 0,
        "outdated_references": 0,
        "high_severity_gaps": 0,
        "keyword_false_positives": 0,
        "chunks_searched": 0,
    }

    # Build category breakdown dynamically from actual latest audit results
    cat_map: dict[str, dict] = {}
    for r in results:
        cat = r["req_category"]
        if cat not in cat_map:
            cat_map[cat] = {
                "category": cat,
                "supported": 0,
                "partially_supported": 0,
                "unsupported": 0,
                "insufficient_evidence": 0,
            }
        st = r["status"]
        if st == "SUPPORTED":
            cat_map[cat]["supported"] += 1
        elif st == "PARTIALLY SUPPORTED":
            cat_map[cat]["partially_supported"] += 1
        elif st == "UNSUPPORTED":
            cat_map[cat]["unsupported"] += 1
        else:
            cat_map[cat]["insufficient_evidence"] += 1

    processed_docs = [d for d in docs if d["status"] == "processed"]

    return jsonify(
        {
            "ai": get_ai_status(),
            "metrics": {
                "total_documents": len(processed_docs),
                "total_documents_all": len(docs),
                "total_requirements_library": len(reqs),
                "total_requirements_checked": summary["total_requirements"],
                "supported": summary["supported"],
                "partially_supported": summary["partially_supported"],
                "unsupported": summary["unsupported"],
                "insufficient_evidence": summary["insufficient_evidence"],
                "compliance_coverage_pct": summary["compliance_coverage_pct"],
                "weighted_readiness_pct": summary.get("weighted_readiness_pct", 0.0),
                "high_severity_gaps": summary.get("high_severity_gaps", 0),
                "contradictions": summary.get("contradictions", 0),
                "outdated_references": summary.get("outdated_references", 0),
                "keyword_false_positives": summary.get("keyword_false_positives", 0),
                "chunks_indexed": sum(d.get("chunk_count", 0) for d in processed_docs),
            },
            "status_distribution": [
                {"name": "Supported", "key": "SUPPORTED", "value": summary["supported"], "color": "#10B981"},
                {"name": "Partially Supported", "key": "PARTIALLY SUPPORTED", "value": summary["partially_supported"], "color": "#F59E0B"},
                {"name": "Unsupported", "key": "UNSUPPORTED", "value": summary["unsupported"], "color": "#EF4444"},
                {"name": "Insufficient Evidence", "key": "INSUFFICIENT EVIDENCE", "value": summary["insufficient_evidence"], "color": "#64748B"},
            ],
            "category_breakdown": list(cat_map.values()),
            "latest_audit_run": latest_run,
            "latest_documents": docs[:6],
            "latest_findings": results[:8],
            "recent_activity": activity,
            "audit_history": runs[:8],
        }
    )


# ---------------------------------------------------------------------------
# Documents API
# ---------------------------------------------------------------------------
@app.route("/api/documents", methods=["GET"])
def api_list_documents():
    include_demo = request.args.get("include_demo", "true").lower() != "false"
    return jsonify({"documents": list_documents(include_demo=include_demo)})


@app.route("/api/documents/upload", methods=["POST"])
def api_upload_document():
    if "file" not in request.files:
        return jsonify({"error": "No file part provided in upload request."}), 400
    f = request.files["file"]
    if not f or not f.filename:
        return jsonify({"error": "No file selected."}), 400

    original_name = os.path.basename(f.filename.strip())
    if not is_allowed_file(original_name):
        return jsonify({"error": "Unsupported file format. Only PDF, DOCX, and TXT files are accepted."}), 400

    safe_name = secure_filename(original_name) or "document"
    stored_name = f"{uuid.uuid4().hex[:12]}_{safe_name}"
    save_path = UPLOAD_FOLDER / stored_name

    try:
        f.save(str(save_path))
        file_size = save_path.stat().st_size
        if file_size == 0:
            save_path.unlink(missing_ok=True)
            return jsonify({"error": "The uploaded file is empty (0 bytes)."}), 400

        parsed = extract_and_chunk_document(save_path, original_name)
        vecs, emb_model = embed_texts([c["text"] for c in parsed["chunks"]])

        conn = get_conn()
        try:
            cur = conn.execute(
                """
                INSERT INTO documents (
                    filename, original_filename, file_type, file_size, page_count,
                    page_numbering_mode, char_count, chunk_count, status, is_demo,
                    doc_date, staleness_warning, sha256, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'processed', 0, ?, ?, ?, ?)
                """,
                (
                    str(save_path),
                    original_name,
                    parsed["file_type"],
                    file_size,
                    parsed["page_count"],
                    parsed["page_numbering_mode"],
                    parsed["char_count"],
                    parsed["chunk_count"],
                    parsed["doc_date"],
                    parsed["staleness_warning"],
                    parsed["sha256"],
                    utc_now_iso(),
                ),
            )
            doc_id = cur.lastrowid
            for ch, vec in zip(parsed["chunks"], vecs):
                conn.execute(
                    """
                    INSERT INTO document_chunks (
                        document_id, chunk_index, page_number, section_heading, text,
                        char_start, char_end, embedding_json, embedding_model, is_demo
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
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
                        emb_model,
                    ),
                )
            conn.commit()
        finally:
            conn.close()

        log_activity(
            "DOCUMENT_UPLOADED",
            "document",
            f"Uploaded & indexed '{original_name}' ({parsed['file_type']}, {parsed['page_count']} page(s), {parsed['chunk_count']} chunks).",
            doc_id,
        )
        return jsonify({"document": get_document(doc_id), "embedding_model": emb_model}), 201

    except ValueError as ve:
        save_path.unlink(missing_ok=True)
        return jsonify({"error": str(ve)}), 422
    except Exception as exc:
        save_path.unlink(missing_ok=True)
        return jsonify({"error": f"Document processing failed: {exc}"}), 500


@app.route("/api/documents/<int:doc_id>", methods=["GET"])
def api_get_document(doc_id: int):
    doc = get_document(doc_id)
    if not doc:
        return jsonify({"error": "Document not found."}), 404
    chunks = get_document_chunks(doc_id, include_embeddings=False)
    return jsonify({"document": doc, "chunks": chunks})


@app.route("/api/documents/<int:doc_id>/chunks", methods=["GET"])
def api_get_document_chunks(doc_id: int):
    doc = get_document(doc_id)
    if not doc:
        return jsonify({"error": "Document not found."}), 404
    chunks = get_document_chunks(doc_id, include_embeddings=False)
    page = request.args.get("page", type=int)
    q = (request.args.get("q") or "").strip().lower()
    if page is not None:
        chunks = [c for c in chunks if c["page_number"] == page]
    if q:
        chunks = [c for c in chunks if q in c["text"].lower()]
    return jsonify({"document": doc, "chunks": chunks})


@app.route("/api/documents/<int:doc_id>", methods=["DELETE"])
def api_delete_document(doc_id: int):
    doc = get_document(doc_id)
    if not doc:
        return jsonify({"error": "Document not found."}), 404

    conn = get_conn()
    try:
        conn.execute("DELETE FROM documents WHERE id = ?", (doc_id,))
        conn.commit()
    finally:
        conn.close()

    # Remove uploaded file on disk (keep sample demo generator files intact)
    if not doc.get("is_demo"):
        try:
            Path(doc["filename"]).unlink(missing_ok=True)
        except Exception:
            pass

    log_activity("DOCUMENT_DELETED", "document", f"Deleted document '{doc['original_filename']}'.", doc_id)
    return jsonify({"deleted": True, "id": doc_id})


# ---------------------------------------------------------------------------
# Requirements API
# ---------------------------------------------------------------------------
@app.route("/api/requirements", methods=["GET"])
def api_list_requirements():
    reqs = list_requirements(include_demo=True)
    q = (request.args.get("search") or "").strip().lower()
    cat = (request.args.get("category") or "").strip()
    sev = (request.args.get("severity") or "").strip()
    if q:
        reqs = [
            r for r in reqs
            if q in r["req_code"].lower()
            or q in r["title"].lower()
            or q in r["description"].lower()
            or q in r["category"].lower()
        ]
    if cat and cat != "All":
        reqs = [r for r in reqs if r["category"] == cat]
    if sev and sev != "All":
        reqs = [r for r in reqs if r["severity"] == sev]
    return jsonify({"requirements": reqs})


@app.route("/api/requirements", methods=["POST"])
def api_create_requirement():
    data = request.get_json(silent=True) or {}
    req_code = str(data.get("req_code", "")).strip().upper()
    title = str(data.get("title", "")).strip()
    description = str(data.get("description", "")).strip()
    category = str(data.get("category", "General Security")).strip() or "General Security"
    severity = str(data.get("severity", "High")).strip()
    if severity not in ("Critical", "High", "Medium", "Low"):
        severity = "High"

    if not req_code or not title or not description:
        return jsonify({"error": "Requirement ID, title, and description are required."}), 400

    now = utc_now_iso()
    conn = get_conn()
    try:
        cur = conn.execute(
            """
            INSERT INTO requirements (req_code, title, description, category, severity, is_demo, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 0, ?, ?)
            """,
            (req_code, title, description, category, severity, now, now),
        )
        req_id = cur.lastrowid
        conn.commit()
    except Exception as exc:
        if "UNIQUE" in str(exc).upper():
            return jsonify({"error": f"Requirement ID '{req_code}' already exists."}), 409
        return jsonify({"error": f"Failed to create requirement: {exc}"}), 500
    finally:
        conn.close()

    log_activity("REQUIREMENT_CREATED", "requirement", f"Added requirement {req_code}: {title}.", req_id)
    return jsonify({"requirement": get_requirement(req_id)}), 201


@app.route("/api/requirements/<int:req_id>", methods=["PUT"])
def api_update_requirement(req_id: int):
    existing = get_requirement(req_id)
    if not existing:
        return jsonify({"error": "Requirement not found."}), 404

    data = request.get_json(silent=True) or {}
    req_code = str(data.get("req_code", existing["req_code"])).strip().upper()
    title = str(data.get("title", existing["title"])).strip()
    description = str(data.get("description", existing["description"])).strip()
    category = str(data.get("category", existing["category"])).strip() or "General Security"
    severity = str(data.get("severity", existing["severity"])).strip()
    if severity not in ("Critical", "High", "Medium", "Low"):
        severity = existing["severity"]

    if not req_code or not title or not description:
        return jsonify({"error": "Requirement ID, title, and description cannot be empty."}), 400

    conn = get_conn()
    try:
        conn.execute(
            """
            UPDATE requirements
            SET req_code = ?, title = ?, description = ?, category = ?, severity = ?, updated_at = ?
            WHERE id = ?
            """,
            (req_code, title, description, category, severity, utc_now_iso(), req_id),
        )
        conn.commit()
    except Exception as exc:
        if "UNIQUE" in str(exc).upper():
            return jsonify({"error": f"Requirement ID '{req_code}' already exists."}), 409
        return jsonify({"error": f"Failed to update requirement: {exc}"}), 500
    finally:
        conn.close()

    log_activity("REQUIREMENT_UPDATED", "requirement", f"Updated requirement {req_code}: {title}.", req_id)
    return jsonify({"requirement": get_requirement(req_id)})


@app.route("/api/requirements/<int:req_id>", methods=["DELETE"])
def api_delete_requirement(req_id: int):
    existing = get_requirement(req_id)
    if not existing:
        return jsonify({"error": "Requirement not found."}), 404
    conn = get_conn()
    try:
        conn.execute("DELETE FROM requirements WHERE id = ?", (req_id,))
        conn.commit()
    finally:
        conn.close()
    log_activity("REQUIREMENT_DELETED", "requirement", f"Deleted requirement {existing['req_code']}.", req_id)
    return jsonify({"deleted": True, "id": req_id})


# ---------------------------------------------------------------------------
# Audit Engine API
# ---------------------------------------------------------------------------
def _create_and_launch_audit(name: str, document_ids: list[int], requirement_ids: list[int], is_demo: bool, sync: bool):
    ai_info = get_ai_status()
    conn = get_conn()
    try:
        cur = conn.execute(
            """
            INSERT INTO audit_runs (
                name, mode, embedding_mode, is_demo, status, current_step, progress_pct,
                document_ids_json, requirement_ids_json, started_at
            ) VALUES (?, ?, ?, ?, 'running', 'Initializing verification pipeline', 5, ?, ?, ?)
            """,
            (
                name,
                ai_info["provider"],
                ai_info["embedding_engine"],
                1 if is_demo else 0,
                json.dumps(document_ids),
                json.dumps(requirement_ids),
                utc_now_iso(),
            ),
        )
        run_id = cur.lastrowid
        conn.commit()
    finally:
        conn.close()

    if sync:
        execute_audit_pipeline(run_id, document_ids, requirement_ids)
        return get_audit_run(run_id), get_audit_results(run_id)

    t = threading.Thread(target=execute_audit_pipeline, args=(run_id, document_ids, requirement_ids), daemon=True)
    t.start()
    return get_audit_run(run_id), None


@app.route("/api/audits/run", methods=["POST"])
def api_run_audit():
    data = request.get_json(silent=True) or {}
    document_ids = data.get("document_ids") or []
    requirement_ids = data.get("requirement_ids") or []
    sync = bool(data.get("sync", False))
    name = str(data.get("name") or "").strip()

    if not document_ids:
        all_docs = [d["id"] for d in list_documents(include_demo=True) if d["status"] == "processed"]
        if not all_docs:
            return jsonify({"error": "No processed documents available. Upload at least one document first."}), 400
        document_ids = all_docs

    if not requirement_ids:
        all_reqs = [r["id"] for r in list_requirements(include_demo=True)]
        if not all_reqs:
            return jsonify({"error": "No compliance requirements found. Add at least one requirement first."}), 400
        requirement_ids = all_reqs

    if not isinstance(document_ids, list) or not isinstance(requirement_ids, list):
        return jsonify({"error": "document_ids and requirement_ids must be JSON arrays of integer IDs."}), 400

    try:
        parsed_doc_ids = [int(i) for i in document_ids]
        parsed_req_ids = [int(r) for r in requirement_ids]
    except (ValueError, TypeError):
        return jsonify({"error": "document_ids and requirement_ids must contain valid integer IDs."}), 400

    # Determine if all selected documents are demo docs
    docs = [get_document(i) for i in parsed_doc_ids]
    valid_docs = [d for d in docs if d and d["status"] == "processed"]
    if not valid_docs:
        return jsonify({"error": "Selected documents were not found or failed processing."}), 400

    is_demo = all(d["is_demo"] for d in valid_docs)
    if not name:
        prefix = "Demo Compliance Audit" if is_demo else "Compliance Verification Audit"
        name = f"{prefix} ({len(valid_docs)} doc(s), {len(parsed_req_ids)} req(s))"

    try:
        run, results = _create_and_launch_audit(
            name=name,
            document_ids=[d["id"] for d in valid_docs],
            requirement_ids=parsed_req_ids,
            is_demo=is_demo,
            sync=sync,
        )
        if sync:
            return jsonify({"audit_run": run, "results": results}), 200
        return jsonify({"audit_run": run}), 202
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


@app.route("/api/audits", methods=["GET"])
def api_list_audits():
    return jsonify({"audits": list_audit_runs(limit=50)})


@app.route("/api/audits/<int:run_id>", methods=["GET"])
def api_get_audit(run_id: int):
    run = get_audit_run(run_id)
    if not run:
        return jsonify({"error": "Audit run not found."}), 404
    results = get_audit_results(run_id) if run["status"] == "completed" else []
    docs = [get_document(did) for did in (run.get("document_ids") or [])]
    docs = [d for d in docs if d is not None]
    return jsonify({"audit_run": run, "results": results, "documents": docs})


@app.route("/api/audits/<int:run_id>", methods=["DELETE"])
def api_delete_audit(run_id: int):
    run = get_audit_run(run_id)
    if not run:
        return jsonify({"error": "Audit run not found."}), 404
    conn = get_conn()
    try:
        conn.execute("DELETE FROM audit_runs WHERE id = ?", (run_id,))
        conn.commit()
    finally:
        conn.close()
    log_activity("AUDIT_DELETED", "audit_run", f"Deleted audit run #{run_id} ({run['name']}).", run_id)
    return jsonify({"deleted": True, "id": run_id})


@app.route("/api/audits/<int:run_id>/report.pdf", methods=["GET"])
def api_download_pdf_report(run_id: int):
    run = get_audit_run(run_id)
    if not run:
        return jsonify({"error": "Audit run not found."}), 404
    if run["status"] != "completed":
        return jsonify({"error": "Audit run is not completed yet."}), 400
    results = get_audit_results(run_id)
    docs = [get_document(did) for did in (run.get("document_ids") or [])]
    docs = [d for d in docs if d is not None]
    pdf_bytes = generate_audit_pdf(run, docs, results)
    return send_file(
        io.BytesIO(pdf_bytes),
        mimetype="application/pdf",
        as_attachment=True,
        download_name=f"PROOFIX_AI_Audit_Report_{run_id}.pdf",
    )


@app.route("/api/audits/<int:run_id>/export.json", methods=["GET"])
def api_export_json(run_id: int):
    run = get_audit_run(run_id)
    if not run:
        return jsonify({"error": "Audit run not found."}), 404
    results = get_audit_results(run_id)
    docs = [get_document(did) for did in (run.get("document_ids") or [])]
    payload = {
        "generated_by": "PROOFIX AI — Grounded Software Spec-to-Compliance Checker",
        "disclaimer": "Evidence signal scores are heuristic/model estimates, not verified accuracy percentages. Demo runs are not formal compliance certifications.",
        "audit_run": run,
        "documents": [d for d in docs if d],
        "results": results,
    }
    return Response(
        json.dumps(payload, indent=2),
        mimetype="application/json",
        headers={"Content-Disposition": f"attachment; filename=PROOFIX_AI_Audit_{run_id}.json"},
    )


@app.route("/api/audits/<int:run_id>/export.csv", methods=["GET"])
def api_export_csv(run_id: int):
    run = get_audit_run(run_id)
    if not run:
        return jsonify({"error": "Audit run not found."}), 404
    results = get_audit_results(run_id)
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow([
        "Req ID", "Title", "Category", "Severity", "Status",
        "Evidence Signal", "Source Document", "Page", "Evidence Excerpt",
        "Explanation", "Missing Evidence", "Recommended Action",
        "Contradiction", "Outdated Doc", "Keyword Baseline Status",
    ])
    for r in results:
        writer.writerow([
            r["req_code"], r["req_title"], r["req_category"], r["req_severity"], r["status"],
            r["confidence_score"], r["document_filename"] or "", r["page_number"] or "",
            r["evidence_excerpt"] or "", r["explanation"], r["missing_evidence"] or "",
            r["recommended_action"] or "",
            "Yes" if r["is_contradiction"] else "No",
            "Yes" if r["is_outdated"] else "No",
            r["keyword_status"] or "",
        ])
    return Response(
        out.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": f"attachment; filename=PROOFIX_AI_Audit_{run_id}.csv"},
    )


# ---------------------------------------------------------------------------
# Demo Workspace API
# ---------------------------------------------------------------------------
@app.route("/api/demo/reset", methods=["POST"])
def api_demo_reset():
    info = seed_demo_data(force=True)
    return jsonify({"status": "reset", **info})


@app.route("/api/demo/run", methods=["POST"])
def api_demo_run():
    seed_demo_data(force=False)
    demo_docs = [d for d in list_documents(include_demo=True) if d["is_demo"] and d["status"] == "processed"]
    demo_reqs = [r for r in list_requirements(include_demo=True) if r["is_demo"]]
    if not demo_docs or not demo_reqs:
        return jsonify({"error": "Demo workspace data is missing. Try resetting demo data."}), 400
    data = request.get_json(silent=True) or {}
    sync = bool(data.get("sync", False))
    run, results = _create_and_launch_audit(
        name="Judge Demo — AcmePay Spec-to-Compliance Audit",
        document_ids=[d["id"] for d in demo_docs],
        requirement_ids=[r["id"] for r in demo_reqs],
        is_demo=True,
        sync=sync,
    )
    if sync:
        return jsonify({"audit_run": run, "results": results}), 200
    return jsonify({"audit_run": run}), 202


# ---------------------------------------------------------------------------
# Unified Search API
# ---------------------------------------------------------------------------
@app.route("/api/search", methods=["GET"])
def api_global_search():
    q = (request.args.get("q") or "").strip().lower()
    if len(q) < 2:
        return jsonify({"documents": [], "requirements": [], "passages": []})

    docs = [d for d in list_documents(include_demo=True) if q in d["original_filename"].lower() or q in d["file_type"].lower()]
    reqs = [
        r for r in list_requirements(include_demo=True)
        if q in r["req_code"].lower() or q in r["title"].lower() or q in r["description"].lower() or q in r["category"].lower()
    ]
    conn = get_conn()
    try:
        rows = conn.execute(
            """
            SELECT c.id, c.document_id, c.page_number, c.section_heading, c.text, d.original_filename
            FROM document_chunks c
            JOIN documents d ON d.id = c.document_id
            WHERE LOWER(c.text) LIKE ?
            LIMIT 12
            """,
            (f"%{q}%",),
        ).fetchall()
        passages = [dict(r) for r in rows]
    finally:
        conn.close()

    return jsonify({"documents": docs[:8], "requirements": reqs[:10], "passages": passages})


if __name__ == "__main__":
    print(f"[PROOFIX AI] Starting Flask API on http://127.0.0.1:{PORT}")
    print(f"[PROOFIX AI] Active Engine: {get_ai_status()['label']}")
    app.run(host="127.0.0.1", port=PORT, debug=False, threaded=True)
