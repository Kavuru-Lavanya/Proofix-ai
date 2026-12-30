import hashlib
import math
import re
from typing import Optional

import numpy as np
import requests

from config import (
    GEMINI_API_KEY,
    GEMINI_EMBED_MODEL,
    OPENAI_API_KEY,
    OPENAI_EMBED_MODEL,
    get_ai_status,
)

STOP_WORDS = {
    "a", "an", "the", "and", "or", "but", "if", "then", "else", "when", "at", "by",
    "for", "with", "about", "against", "between", "into", "through", "during",
    "before", "after", "above", "below", "to", "from", "up", "down", "in", "out",
    "on", "off", "over", "under", "again", "further", "once", "here", "there",
    "where", "why", "how", "all", "any", "both", "each", "few", "more", "most",
    "other", "some", "such", "no", "nor", "not", "only", "own", "same", "so",
    "than", "too", "very", "s", "t", "can", "will", "just", "don", "should", "now",
    "is", "are", "was", "were", "be", "been", "being", "have", "has", "had", "do",
    "does", "did", "of", "as", "that", "this", "these", "those", "it", "its",
    "their", "they", "them", "we", "our", "you", "your", "must", "shall", "may",
    "also", "used", "using", "use", "via", "per", "etc",
}

# Semantic concept clusters used by local embedding projection so related compliance terms align
CONCEPT_CLUSTERS: dict[str, list[str]] = {
    "encryption": [
        "encrypt", "encrypted", "encryption", "cipher", "aes", "aes-256", "aes256",
        "gcm", "kms", "cmk", "cryptographic", "crypto", "tde", "encrypted_at_rest",
        "bitlocker", "sse-kms", "sse", "hsm", "chacha20",
    ],
    "at_rest": [
        "rest", "at rest", "at-rest", "storage", "database", "postgresql", "mysql",
        "mongodb", "rds", "s3", "bucket", "disk", "volume", "ebs", "backup",
        "backups", "snapshot", "snapshots", "stored", "persisted", "archive", "data store",
    ],
    "in_transit": [
        "transit", "in transit", "in-transit", "transport", "tls", "tls 1.3", "tls 1.2",
        "ssl", "https", "mtls", "hsts", "wire", "network", "api communication",
        "channel", "endpoint", "http", "encrypted transport", "certificate", "cipher suite",
    ],
    "sensitive_data": [
        "sensitive", "pii", "phi", "pci", "personal", "customer", "secret", "secrets",
        "credential", "credentials", "password", "passwords", "token", "tokens", "ssn",
        "payment", "cardholder", "confidential", "private", "financial",
    ],
    "authentication": [
        "auth", "authenticate", "authenticated", "authentication", "login", "sign-in",
        "oauth", "oauth2", "oidc", "jwt", "sso", "saml", "mfa", "2fa", "totp",
        "identity", "idp", "verify", "bearer", "api key", "unauthenticated", "anonymous",
    ],
    "authorization_rbac": [
        "rbac", "role", "roles", "role-based", "permission", "permissions", "privilege",
        "privileges", "least privilege", "access control", "authorization", "authorized",
        "scope", "scopes", "policy", "admin", "viewer", "analyst", "matrix", "acl", "abac",
    ],
    "logging_audit": [
        "log", "logs", "logged", "logging", "audit", "audit log", "audit trail",
        "siem", "cloudtrail", "splunk", "datadog", "elk", "syslog", "immutable",
        "tamper-evident", "retention", "event", "events", "activity", "monitoring", "trace",
    ],
    "vulnerability_scanning": [
        "vulnerability", "vulnerabilities", "scan", "scanning", "scanner", "sast",
        "dast", "sca", "dependabot", "snyk", "trivy", "cve", "patch", "patching",
        "dependency", "dependencies", "ci/cd", "pipeline", "penetration", "security testing",
    ],
    "incident_response": [
        "incident", "incident response", "breach", "notification", "sla", "playbook",
        "runbook", "escalation", "forensics", "containment", "post-mortem", "recovery",
        "disaster", "dr", "on-call", "tabletop", "72 hours", "response plan",
    ],
    "key_management": [
        "key", "keys", "rotation", "rotate", "rotated", "key rotation", "90 days",
        "kms", "vault", "hsm", "lifecycle", "key management", "rekey", "expir",
        "secret manager", "secrets manager", "certificate rotation",
    ],
    "backup_resilience": [
        "backup", "backups", "restore", "recovery", "rpo", "rto", "replication",
        "failover", "redundancy", "high availability", "snapshot", "archive", "retention",
    ],
    "network_segregation": [
        "vpc", "firewall", "waf", "subnet", "private", "ingress", "egress", "sg",
        "security group", "zero trust", "isolation", "dmz", "segmentation",
    ],
}

LOCAL_EMBED_DIM = 384
CONCEPT_DIM_OFFSET = 320  # Reserve 64 dims at end for cybersecurity concepts


def tokenize(text: str) -> list[str]:
    lowered = text.lower()
    tokens = re.findall(r"[a-z0-9][a-z0-9.\-_/]{1,32}", lowered)
    return [t for t in tokens if t not in STOP_WORDS and len(t) > 1]


def _hash_bucket(token: str, dim: int) -> tuple[int, float]:
    digest = hashlib.blake2b(token.encode("utf-8"), digest_size=8).digest()
    val = int.from_bytes(digest[:4], "little")
    sign = 1.0 if (digest[4] & 1) == 0 else -1.0
    return val % dim, sign


def local_embed(text: str) -> list[float]:
    """Build deterministic L2-normalized local semantic vector (hashed unigrams + bigrams + domain concepts)."""
    vec = np.zeros(LOCAL_EMBED_DIM, dtype=np.float32)
    lowered = text.lower()
    toks = tokenize(text)
    if not toks:
        return vec.tolist()

    tf: dict[str, int] = {}
    for t in toks:
        tf[t] = tf.get(t, 0) + 1

    # Unigrams (log-scaled TF)
    for term, count in tf.items():
        weight = 1.0 + math.log(count)
        idx, sign = _hash_bucket(term, CONCEPT_DIM_OFFSET)
        vec[idx] += sign * weight

    # Bigrams capture phrases like "at rest", "role based", "audit log"
    for i in range(len(toks) - 1):
        bg = f"{toks[i]}_{toks[i+1]}"
        idx, sign = _hash_bucket(bg, CONCEPT_DIM_OFFSET)
        vec[idx] += sign * 1.15

    # Explicit semantic concept dimensions
    concept_keys = list(CONCEPT_CLUSTERS.keys())
    for c_idx, concept_name in enumerate(concept_keys):
        if CONCEPT_DIM_OFFSET + c_idx >= LOCAL_EMBED_DIM:
            break
        phrases = CONCEPT_CLUSTERS[concept_name]
        hits = 0
        for phrase in phrases:
            if " " in phrase or "-" in phrase:
                if phrase in lowered:
                    hits += 2
            elif re.search(rf"\b{re.escape(phrase)}\b", lowered):
                hits += 1
        if hits > 0:
            vec[CONCEPT_DIM_OFFSET + c_idx] = min(4.5, 1.5 + math.log(1 + hits) * 1.6)

    norm = float(np.linalg.norm(vec))
    if norm > 1e-8:
        vec /= norm
    return [round(float(x), 6) for x in vec.tolist()]


def _embed_gemini(texts: list[str]) -> Optional[list[list[float]]]:
    if not GEMINI_API_KEY:
        return None
    results: list[list[float]] = []
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_EMBED_MODEL}:batchEmbedContents"
    headers = {"x-goog-api-key": GEMINI_API_KEY, "Content-Type": "application/json"}
    # Process in batches of 32
    for start in range(0, len(texts), 32):
        batch = texts[start : start + 32]
        payload = {
            "requests": [
                {
                    "model": f"models/{GEMINI_EMBED_MODEL}",
                    "content": {"parts": [{"text": t[:4000]}]},
                }
                for t in batch
            ]
        }
        try:
            resp = requests.post(url, headers=headers, json=payload, timeout=20)
            if resp.status_code != 200:
                return None
            data = resp.json()
            embeddings = data.get("embeddings", [])
            if len(embeddings) != len(batch):
                return None
            for emb in embeddings:
                values = emb.get("values", [])
                arr = np.array(values, dtype=np.float32)
                n = float(np.linalg.norm(arr))
                if n > 1e-8:
                    arr /= n
                results.append(arr.tolist())
        except Exception:
            return None
    return results


def _embed_openai(texts: list[str]) -> Optional[list[list[float]]]:
    if not OPENAI_API_KEY:
        return None
    results: list[list[float]] = []
    url = "https://api.openai.com/v1/embeddings"
    headers = {"Authorization": f"Bearer {OPENAI_API_KEY}", "Content-Type": "application/json"}
    for start in range(0, len(texts), 64):
        batch = [t[:6000] for t in texts[start : start + 64]]
        try:
            resp = requests.post(
                url,
                headers=headers,
                json={"model": OPENAI_EMBED_MODEL, "input": batch},
                timeout=25,
            )
            if resp.status_code != 200:
                return None
            items = resp.json().get("data", [])
            if len(items) != len(batch):
                return None
            for item in items:
                arr = np.array(item["embedding"], dtype=np.float32)
                n = float(np.linalg.norm(arr))
                if n > 1e-8:
                    arr /= n
                results.append(arr.tolist())
        except Exception:
            return None
    return results


def embed_texts(texts: list[str], preferred_provider: Optional[str] = None) -> tuple[list[list[float]], str]:
    """Generate semantic embeddings via configured cloud provider or deterministic local semantic vectors."""
    if not texts:
        return [], "local-tfidf-concept-v1"
    provider = preferred_provider or get_ai_status()["provider"]

    if provider == "gemini":
        cloud = _embed_gemini(texts)
        if cloud is not None:
            return cloud, f"gemini:{GEMINI_EMBED_MODEL}"

    if provider == "openai":
        cloud = _embed_openai(texts)
        if cloud is not None:
            return cloud, f"openai:{OPENAI_EMBED_MODEL}"

    return [local_embed(t) for t in texts], "local-tfidf-concept-v1"


def cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    a = np.asarray(vec_a, dtype=np.float32)
    b = np.asarray(vec_b, dtype=np.float32)
    denom = float(np.linalg.norm(a) * np.linalg.norm(b))
    if denom < 1e-8:
        return 0.0
    return float(np.dot(a, b) / denom)


def extract_concepts(text: str) -> set[str]:
    lowered = text.lower()
    matched = set()
    for name, phrases in CONCEPT_CLUSTERS.items():
        for phrase in phrases:
            if " " in phrase or "-" in phrase:
                if phrase in lowered:
                    matched.add(name)
                    break
            elif re.search(rf"\b{re.escape(phrase)}\b", lowered):
                matched.add(name)
                break
    return matched
