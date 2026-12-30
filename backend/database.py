import json
import sqlite3
from datetime import datetime, timezone
from typing import Any, Optional

from config import DATABASE_PATH


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DATABASE_PATH), timeout=30)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


def init_db() -> None:
    conn = get_conn()
    try:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS documents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                filename TEXT NOT NULL,
                original_filename TEXT NOT NULL,
                file_type TEXT NOT NULL,
                file_size INTEGER NOT NULL,
                page_count INTEGER NOT NULL DEFAULT 1,
                page_numbering_mode TEXT NOT NULL DEFAULT 'exact',
                char_count INTEGER NOT NULL DEFAULT 0,
                chunk_count INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'processing',
                error_message TEXT,
                is_demo INTEGER NOT NULL DEFAULT 0,
                doc_date TEXT,
                staleness_warning TEXT,
                sha256 TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS document_chunks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                document_id INTEGER NOT NULL,
                chunk_index INTEGER NOT NULL,
                page_number INTEGER NOT NULL,
                section_heading TEXT,
                text TEXT NOT NULL,
                char_start INTEGER NOT NULL DEFAULT 0,
                char_end INTEGER NOT NULL DEFAULT 0,
                embedding_json TEXT,
                embedding_model TEXT,
                is_demo INTEGER NOT NULL DEFAULT 0,
                FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_chunks_doc_id ON document_chunks(document_id);

            CREATE TABLE IF NOT EXISTS requirements (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                req_code TEXT NOT NULL UNIQUE,
                title TEXT NOT NULL,
                description TEXT NOT NULL,
                category TEXT NOT NULL,
                severity TEXT NOT NULL DEFAULT 'High',
                is_demo INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS audit_runs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                mode TEXT NOT NULL,
                embedding_mode TEXT NOT NULL,
                is_demo INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'running',
                current_step TEXT,
                progress_pct INTEGER NOT NULL DEFAULT 0,
                document_ids_json TEXT NOT NULL,
                requirement_ids_json TEXT NOT NULL,
                summary_json TEXT,
                started_at TEXT NOT NULL,
                completed_at TEXT,
                error_message TEXT
            );

            CREATE TABLE IF NOT EXISTS audit_results (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                audit_run_id INTEGER NOT NULL,
                requirement_id INTEGER,
                req_code TEXT NOT NULL,
                req_title TEXT NOT NULL,
                req_description TEXT NOT NULL,
                req_category TEXT NOT NULL,
                req_severity TEXT NOT NULL,
                status TEXT NOT NULL,
                confidence_score REAL NOT NULL DEFAULT 0.0,
                confidence_label TEXT NOT NULL,
                evidence_excerpt TEXT,
                document_id INTEGER,
                document_filename TEXT,
                page_number INTEGER,
                section_heading TEXT,
                chunk_id INTEGER,
                evidence_relevance REAL NOT NULL DEFAULT 0.0,
                explanation TEXT NOT NULL,
                missing_evidence TEXT,
                recommended_action TEXT,
                retrieved_chunks_json TEXT,
                keyword_status TEXT,
                keyword_excerpt TEXT,
                keyword_document TEXT,
                keyword_page INTEGER,
                keyword_note TEXT,
                is_contradiction INTEGER NOT NULL DEFAULT 0,
                contradiction_detail TEXT,
                is_outdated INTEGER NOT NULL DEFAULT 0,
                outdated_detail TEXT,
                verification_method TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (audit_run_id) REFERENCES audit_runs(id) ON DELETE CASCADE,
                FOREIGN KEY (requirement_id) REFERENCES requirements(id) ON DELETE SET NULL
            );

            CREATE INDEX IF NOT EXISTS idx_results_run_id ON audit_results(audit_run_id);

            CREATE TABLE IF NOT EXISTS activity_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                action TEXT NOT NULL,
                entity_type TEXT NOT NULL,
                entity_id INTEGER,
                detail TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'Security Engineer',
                is_demo INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                last_login_at TEXT
            );

            CREATE TABLE IF NOT EXISTS user_sessions (
                token_hash TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON user_sessions(user_id);
            """
        )
        conn.commit()
    finally:
        conn.close()


def log_activity(action: str, entity_type: str, detail: str, entity_id: Optional[int] = None) -> None:
    conn = get_conn()
    try:
        conn.execute(
            "INSERT INTO activity_logs (action, entity_type, entity_id, detail, created_at) VALUES (?, ?, ?, ?, ?)",
            (action, entity_type, entity_id, detail, utc_now_iso()),
        )
        conn.commit()
    finally:
        conn.close()


def row_to_dict(row: Optional[sqlite3.Row]) -> Optional[dict[str, Any]]:
    if row is None:
        return None
    d = dict(row)
    for key in list(d.keys()):
        if key.endswith("_json") and d[key] is not None:
            new_key = key[:-5]
            try:
                d[new_key] = json.loads(d[key])
            except (json.JSONDecodeError, TypeError):
                d[new_key] = None
            del d[key]
    for bool_key in ("is_demo", "is_contradiction", "is_outdated"):
        if bool_key in d:
            d[bool_key] = bool(d[bool_key])
    return d


def list_documents(include_demo: bool = True) -> list[dict]:
    conn = get_conn()
    try:
        if include_demo:
            rows = conn.execute("SELECT * FROM documents ORDER BY created_at DESC, id DESC").fetchall()
        else:
            rows = conn.execute("SELECT * FROM documents WHERE is_demo = 0 ORDER BY created_at DESC, id DESC").fetchall()
        return [row_to_dict(r) for r in rows]
    finally:
        conn.close()


def get_document(doc_id: int) -> Optional[dict]:
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (doc_id,)).fetchone()
        return row_to_dict(row)
    finally:
        conn.close()


def get_document_chunks(doc_id: int, include_embeddings: bool = False) -> list[dict]:
    conn = get_conn()
    try:
        cols = (
            "*"
            if include_embeddings
            else "id, document_id, chunk_index, page_number, section_heading, text, char_start, char_end, embedding_model, is_demo"
        )
        rows = conn.execute(
            f"SELECT {cols} FROM document_chunks WHERE document_id = ? ORDER BY page_number ASC, chunk_index ASC",
            (doc_id,),
        ).fetchall()
        return [row_to_dict(r) for r in rows]
    finally:
        conn.close()


def list_requirements(include_demo: bool = True) -> list[dict]:
    conn = get_conn()
    try:
        if include_demo:
            rows = conn.execute("SELECT * FROM requirements ORDER BY req_code ASC").fetchall()
        else:
            rows = conn.execute("SELECT * FROM requirements WHERE is_demo = 0 ORDER BY req_code ASC").fetchall()
        return [row_to_dict(r) for r in rows]
    finally:
        conn.close()


def get_requirement(req_id: int) -> Optional[dict]:
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM requirements WHERE id = ?", (req_id,)).fetchone()
        return row_to_dict(row)
    finally:
        conn.close()


def list_audit_runs(limit: int = 50) -> list[dict]:
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM audit_runs ORDER BY started_at DESC, id DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [row_to_dict(r) for r in rows]
    finally:
        conn.close()


def get_audit_run(run_id: int) -> Optional[dict]:
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM audit_runs WHERE id = ?", (run_id,)).fetchone()
        return row_to_dict(row)
    finally:
        conn.close()


def get_audit_results(run_id: int) -> list[dict]:
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM audit_results WHERE audit_run_id = ? ORDER BY req_code ASC",
            (run_id,),
        ).fetchall()
        return [row_to_dict(r) for r in rows]
    finally:
        conn.close()


def get_latest_completed_run() -> Optional[dict]:
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM audit_runs WHERE status = 'completed' ORDER BY completed_at DESC, id DESC LIMIT 1"
        ).fetchone()
        return row_to_dict(row)
    finally:
        conn.close()


def list_activity_logs(limit: int = 20) -> list[dict]:
    conn = get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM activity_logs ORDER BY created_at DESC, id DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def _public_user(row: Optional[sqlite3.Row]) -> Optional[dict[str, Any]]:
    if row is None:
        return None
    d = dict(row)
    d.pop("password_hash", None)
    if "is_demo" in d:
        d["is_demo"] = bool(d["is_demo"])
    return d


def get_user_by_email(email: str, include_hash: bool = False) -> Optional[dict]:
    conn = get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM users WHERE LOWER(email) = LOWER(?)",
            (email.strip(),),
        ).fetchone()
        if row is None:
            return None
        return dict(row) if include_hash else _public_user(row)
    finally:
        conn.close()


def get_user_by_id(user_id: int) -> Optional[dict]:
    conn = get_conn()
    try:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return _public_user(row)
    finally:
        conn.close()


def create_user(name: str, email: str, password_hash: str, role: str = "Security Engineer", is_demo: bool = False) -> dict:
    now = utc_now_iso()
    conn = get_conn()
    try:
        cur = conn.execute(
            """
            INSERT INTO users (name, email, password_hash, role, is_demo, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (name.strip(), email.strip().lower(), password_hash, role.strip() or "Security Engineer", 1 if is_demo else 0, now),
        )
        user_id = cur.lastrowid
        conn.commit()
    finally:
        conn.close()
    return get_user_by_id(user_id)  # type: ignore[return-value]


def update_user_last_login(user_id: int) -> None:
    conn = get_conn()
    try:
        conn.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (utc_now_iso(), user_id))
        conn.commit()
    finally:
        conn.close()


def create_session(token_hash: str, user_id: int, expires_at: str) -> None:
    conn = get_conn()
    try:
        conn.execute(
            "INSERT INTO user_sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
            (token_hash, user_id, utc_now_iso(), expires_at),
        )
        conn.commit()
    finally:
        conn.close()


def get_user_by_session_hash(token_hash: str) -> Optional[dict]:
    conn = get_conn()
    try:
        row = conn.execute(
            """
            SELECT u.*, s.expires_at
            FROM user_sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token_hash = ?
            """,
            (token_hash,),
        ).fetchone()
        if row is None:
            return None
        expires_at = row["expires_at"]
        try:
            exp_dt = datetime.fromisoformat(str(expires_at).replace("Z", "+00:00"))
            if exp_dt <= datetime.now(timezone.utc):
                conn.execute("DELETE FROM user_sessions WHERE token_hash = ?", (token_hash,))
                conn.commit()
                return None
        except Exception:
            return None
        user = _public_user(row)
        if user:
            user.pop("expires_at", None)
        return user
    finally:
        conn.close()


def delete_session(token_hash: str) -> None:
    conn = get_conn()
    try:
        conn.execute("DELETE FROM user_sessions WHERE token_hash = ?", (token_hash,))
        conn.commit()
    finally:
        conn.close()


def delete_other_sessions(user_id: int, keep_token_hash: str) -> None:
    conn = get_conn()
    try:
        conn.execute(
            "DELETE FROM user_sessions WHERE user_id = ? AND token_hash != ?",
            (user_id, keep_token_hash),
        )
        conn.commit()
    finally:
        conn.close()


def update_user_profile(user_id: int, name: str, role: str) -> Optional[dict]:
    conn = get_conn()
    try:
        conn.execute(
            "UPDATE users SET name = ?, role = ? WHERE id = ?",
            (name.strip(), role.strip() or "Security Engineer", user_id),
        )
        conn.commit()
    finally:
        conn.close()
    return get_user_by_id(user_id)


def update_user_password(user_id: int, password_hash: str) -> None:
    conn = get_conn()
    try:
        conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (password_hash, user_id))
        conn.commit()
    finally:
        conn.close()
