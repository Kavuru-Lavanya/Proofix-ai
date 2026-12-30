import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent

# Load .env from project root first, then backend/
load_dotenv(PROJECT_ROOT / ".env")
load_dotenv(BASE_DIR / ".env")


def _resolve_path(env_key: str, default_rel: str) -> Path:
    raw = os.getenv(env_key, default_rel)
    p = Path(raw)
    return p if p.is_absolute() else (BASE_DIR / p).resolve()


PORT = int(os.getenv("PORT", "5000"))
FLASK_DEBUG = os.getenv("FLASK_DEBUG", "false").lower() in ("1", "true", "yes")
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000",
    ).split(",")
    if o.strip()
]

DATABASE_PATH = _resolve_path("DATABASE_PATH", "data/proofix.db")
UPLOAD_FOLDER = _resolve_path("UPLOAD_FOLDER", "data/uploads")
DEMO_DOCS_DIR = BASE_DIR / "demo_docs"
MAX_CONTENT_LENGTH_MB = int(os.getenv("MAX_CONTENT_LENGTH_MB", "20"))
MAX_CONTENT_LENGTH = MAX_CONTENT_LENGTH_MB * 1024 * 1024

ALLOWED_EXTENSIONS = {"pdf", "docx", "txt"}

LLM_PROVIDER = os.getenv("LLM_PROVIDER", "auto").strip().lower()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.0-flash").strip()
GEMINI_EMBED_MODEL = os.getenv("GEMINI_EMBED_MODEL", "text-embedding-004").strip()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "").strip()
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()
OPENAI_EMBED_MODEL = os.getenv("OPENAI_EMBED_MODEL", "text-embedding-3-small").strip()

# Ensure runtime directories exist
DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
UPLOAD_FOLDER.mkdir(parents=True, exist_ok=True)
DEMO_DOCS_DIR.mkdir(parents=True, exist_ok=True)


def get_ai_status() -> dict:
    """Return active verification and embedding engine status without exposing keys."""
    if LLM_PROVIDER == "local":
        active = "local"
    elif LLM_PROVIDER == "gemini" and GEMINI_API_KEY:
        active = "gemini"
    elif LLM_PROVIDER == "openai" and OPENAI_API_KEY:
        active = "openai"
    elif LLM_PROVIDER == "auto":
        if GEMINI_API_KEY:
            active = "gemini"
        elif OPENAI_API_KEY:
            active = "openai"
        else:
            active = "local"
    else:
        active = "local"

    labels = {
        "gemini": f"Gemini AI ({GEMINI_MODEL}) + Cloud Embeddings",
        "openai": f"OpenAI ({OPENAI_MODEL}) + Cloud Embeddings",
        "local": "Local Grounded Verification Mode (Semantic TF-IDF + Rule-Based Engine)",
    }

    return {
        "provider": active,
        "is_local_fallback": active == "local",
        "model": GEMINI_MODEL if active == "gemini" else (OPENAI_MODEL if active == "openai" else "local-grounded-v1"),
        "embedding_engine": (
            f"gemini:{GEMINI_EMBED_MODEL}"
            if active == "gemini"
            else (f"openai:{OPENAI_EMBED_MODEL}" if active == "openai" else "local-tfidf-concept-v1")
        ),
        "label": labels[active],
        "has_gemini_key": bool(GEMINI_API_KEY),
        "has_openai_key": bool(OPENAI_API_KEY),
    }
