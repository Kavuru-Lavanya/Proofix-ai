import json
import re
from typing import Callable, Optional

import requests

from config import (
    GEMINI_API_KEY,
    GEMINI_MODEL,
    OPENAI_API_KEY,
    OPENAI_MODEL,
    get_ai_status,
)
from database import get_conn, log_activity, utc_now_iso
from embedding_engine import (
    CONCEPT_CLUSTERS,
    cosine_similarity,
    embed_texts,
    extract_concepts,
    local_embed,
    tokenize,
)

# ---------------------------------------------------------------------------
# Negation, exception, roadmap/planned, and ambiguity signal patterns
# ---------------------------------------------------------------------------
NEGATION_PATTERNS = [
    r"\b(?:is|are|was|were)\s+not\s+(?:yet\s+)?(?:encrypted|implemented|enabled|enforced|configured|logged|supported|available|rotated|scanned|in\s+place|mandatory|required|forwarded)\b",
    r"\bnot\s+currently\s+(?:encrypted|implemented|enabled|enforced|configured|logged|supported|available|rotated|scanned|run)\b",
    r"\bno\s+(?:automated\s+|centralized\s+|formal\s+|documented\s+|dedicated\s+|active\s+)?(?:encryption|logging|audit\s+log|rbac|authentication|scanner|vulnerability\s+scan|incident\s+response|key\s+rotation|mfa)\b",
    r"\b(?:plaintext|plain-text|unencrypted|cleartext|clear-text|http://|port\s+80\b|port\s+8080\b)\b",
    r"\b(?:unauthenticated|without\s+authentication|anonymous\s+access|auth(?:entication)?\s+(?:disabled|bypassed)|local\s+flat-file\s+logs?\s+only)\b",
    r"\b(?:tls\s*1\.0|tls\s*1\.1|ssl\s*v?3|sslv2|md5|sha-?1|weak\s+cipher|static\s+(?:shared\s+)?(?:admin\s+)?(?:api\s+)?(?:key|token|secret))\b",
    r"\bdoes\s+not\s+(?:currently\s+)?(?:encrypt|enforce|require|log|support|run|rotate|perform|have)\b",
]

UNSPECIFIED_PATTERNS = [
    r"\bdoes\s+not\s+explicitly\s+(?:confirm|specify|state|address|cover)\b",
    r"\bnot\s+(?:currently\s+)?(?:specified|documented|defined|clarified|detailed|confirmed)\b",
    r"\b(?:unspecified|marked\s+tbd|tbd|to\s+be\s+determined)\b",
]

PARTIAL_EXCEPTION_PATTERNS = [
    r"\b(?:except\s+(?:for|that|on|in)|planned\s+for\s+q[1-4]|scheduled\s+for|roadmap|future\s+release|phase\s+2|migration\s+to\s+per-service)\b",
    r"\b(?:only\s+(?:on|applies\s+to)|subset\s+of|partially|not\s+all|excludes?|excluding)\b",
    r"\b(?:manual\s+(?:dependency\s+)?review|ad-?hoc|single\s+static\s+shared|temp(?:orary)?\s+csv|flat-file\s+logs?\s+only)\b",
]

VAGUE_PATTERNS = [
    r"\bindustry-standard\b",
    r"\bbest\s+practices\b",
    r"\bappropriate\s+(?:measures|controls|security|encryption)\b",
    r"\bperiodic(?:ally)?\s+(?:review|reviewed|check|checked|update|updated)\b",
    r"\breasonable\s+(?:safeguards|protection|security)\b",
    r"\bstandard\s+security\s+measures\b",
    r"\bwhere\s+applicable\b",
]

# Specific facet rules for domain compliance verification
# Each rule checks semantic concepts + concrete control indicators (never a lone keyword!)
FACET_RULES = {
    "encryption_at_rest": {
        "trigger_concepts": {"encryption", "at_rest"},
        "must_have_all_triggers": True,
        "required_facets": {
            "encryption_mechanism": r"\b(?:aes(?:[- ]?(?:128|192|256))?(?:[- ]?gcm)?|tde|transparent\s+data\s+encryption|kms|sse-kms|sse|bitlocker|chacha20|disk\s+encryption|field-level\s+encryption|encrypted\s+at\s+rest|encryption\s+at\s+rest)\b",
            "storage_scope": r"\b(?:at\s+rest|at-rest|database|postgresql|postgres|mysql|mongodb|rds|s3|bucket|object\s+storage|disk|volume|ebs|storage|persisted|backup|backups|snapshot|snapshots|warehouse|data\s+store)\b",
        },
        "coverage_warnings": r"\b(?:backup|backups|export|exports|csv|temp|temporary|cache|redis|analytics|log\s+files?|replica)\b.{0,80}\b(?:not\s+encrypted|plaintext|unencrypted|pending|planned|excluded|unverified|todo)\b",
        "action": "Document and enforce AES-256 (or KMS-managed) encryption at rest across all sensitive data stores, including primary databases, backups, snapshots, replicas, and temporary exports.",
    },
    "encrypted_transport": {
        "trigger_concepts": {"in_transit"},
        "must_have_all_triggers": False,
        "extra_check": lambda text: bool(re.search(r"\b(transport|transit|api|communication|https|tls|ssl)\b", text.lower())),
        "required_facets": {
            "tls_mechanism": r"\b(?:tls\s*(?:1\.2|1\.3)|https|mtls|mutual\s+tls|hsts|encrypted\s+transport|encrypted\s+in\s+transit)\b",
            "scope_confirmed": r"\b(?:api|endpoint|gateway|service|communication|traffic|transit|in-transit|transport|client|external|internal|all\s+requests)\b",
        },
        "weak_or_negated": r"\b(?:http://|unencrypted\s+http|plaintext\s+http|tls\s*1\.0|tls\s*1\.1|ssl\s*v?3|sslv2|port\s+80\b|port\s+8080\b|insecure\s+http)\b",
        "action": "Enforce TLS 1.2/1.3 (prefer TLS 1.3 with HSTS and mTLS for service-to-service traffic) on every external and internal API endpoint, and decommission any plaintext HTTP listeners.",
    },
    "authentication": {
        "trigger_concepts": {"authentication"},
        "must_have_all_triggers": False,
        "extra_check": lambda text: bool(re.search(r"\b(authenticat|login|oauth|oidc|jwt|mfa|sso)\b", text.lower())),
        "required_facets": {
            "auth_mechanism": r"\b(?:oauth\s*2(?:\.0)?|oidc|openid\s+connect|jwt|rs256|saml|sso|mfa|2fa|totp|webauthn|bearer\s+token|identity\s+provider|idp|signed\s+token|authenticate[sd]?|authentication\s+(?:is\s+)?required)\b",
            "resource_protection": r"\b(?:sensitive|protected|all\s+(?:api\s+)?endpoints?|resources?|routes?|requests?|api\s+gateway|before\s+granting|reject(?:ed|s)?\s+(?:with\s+)?401|mandatory|enforced)\b",
        },
        "weak_or_negated": r"\b(?:unauthenticated|anonymous\s+access|no\s+authentication|auth(?:entication)?\s+(?:disabled|bypassed|optional)|skip(?:ped|s)?\s+auth)\b",
        "action": "Require strong authentication (OAuth 2.0/OIDC with short-lived signed tokens and MFA for privileged users) on all sensitive API endpoints and fail closed with HTTP 401.",
    },
    "security_logging": {
        "trigger_concepts": {"logging_audit"},
        "must_have_all_triggers": False,
        "extra_check": lambda text: bool(re.search(r"\b(log|logged|logging|audit\s+trail|siem)\b", text.lower())),
        "required_facets": {
            "logging_mechanism": r"\b(?:audit\s+logs?|security\s+logs?|structured\s+(?:json\s+)?logs?|siem|cloudtrail|splunk|datadog|elk|syslog|immutable|append-only|tamper-evident|centralized\s+logging)\b",
            "security_events": r"\b(?:auth(?:entication)?|login|failed\s+login|admin|privilege|role\s+change|data\s+access|api\s+request|mutation|security[- ]relevant|access\s+event|retention|\d+\s+days?)\b",
        },
        "weak_or_negated": r"\b(?:no\s+(?:centralized\s+|audit\s+)?logging|logs?\s+(?:not\s+retained|disabled|discarded)|logging\s+not\s+implemented)\b",
        "action": "Enable immutable, centralized security audit logging capturing authentication, authorization changes, admin actions, and sensitive data access with defined retention (e.g., 365 days).",
    },
    "rbac": {
        "trigger_concepts": {"authorization_rbac"},
        "must_have_all_triggers": False,
        "extra_check": lambda text: bool(re.search(r"\b(rbac|role-based|role\s+based|permissions?)\b", text.lower())),
        "required_facets": {
            "rbac_mechanism": r"\b(?:rbac|role[- ]based\s+access\s+control|least\s+privilege|permission\s+matrix|roles?\s+(?:such\s+as|include|defined|\:)|role\s+assignments?|scoped\s+permissions?)\b",
            "role_enforcement": r"\b(?:viewer|analyst|admin|operator|editor|read-only|enforced|authorization\s+middleware|403|forbidden|deny\s+by\s+default|policy\s+check|scoped\s+token)\b",
        },
        "weak_or_negated": r"\b(?:shared\s+admin|single\s+static\s+(?:admin\s+)?(?:api\s+)?(?:key|token)|no\s+rbac|all\s+users?\s+(?:have\s+|are\s+)?admin|flat\s+permissions?)\b",
        "action": "Enforce least-privilege RBAC across both user-facing portals and internal service-to-service APIs, replacing any shared static admin tokens with scoped, per-service identities.",
    },
    "vulnerability_scanning": {
        "trigger_concepts": {"vulnerability_scanning"},
        "must_have_all_triggers": False,
        "extra_check": lambda text: bool(re.search(r"\b(vulnerabilit|sast|dast|sca|cve|dependabot|trivy|snyk)\b", text.lower())),
        "required_facets": {
            "scanning_tool": r"\b(?:sast|dast|sca|dependabot|snyk|trivy|codeql|semgrep|sonar|nessus|qualys|automated\s+(?:vulnerability|security)\s+scan|dependency\s+scan)\b",
            "cadence_or_ci": r"\b(?:ci/cd|pipeline|pull\s+request|build|nightly|weekly|daily|automated|block(?:s|ed)?\s+merge|sla|patch(?:ed|ing)?\s+within)\b",
        },
        "weak_or_negated": r"\b(?:no\s+automated\s+(?:sca|sast|dast|vulnerability)\s+scan|scanner\s+(?:is\s+)?not\s+configured|not\s+currently\s+run|manual\s+only|planned\s+for\s+future)\b",
        "action": "Integrate automated SAST, SCA dependency scanning, and container image scanning into CI/CD pipelines with severity-based gating and documented patching SLAs.",
    },
    "incident_response": {
        "trigger_concepts": {"incident_response"},
        "must_have_all_triggers": False,
        "extra_check": lambda text: bool(re.search(r"\b(incident\s+response|breach\s+notification|playbook|escalation)\b", text.lower())),
        "required_facets": {
            "ir_plan": r"\b(?:incident\s+response\s+plan|ir\s+plan|playbook|runbook|escalation\s+matrix|response\s+team|containment)\b",
            "sla_or_notification": r"\b(?:notification\s+sla|breach\s+notification|72\s+hours?|24\s+hours?|post-mortem|tabletop|disclosure)\b",
        },
        "weak_or_negated": r"\b(?:no\s+(?:documented\s+|formal\s+)?incident\s+response|not\s+yet\s+documented|breach\s+notification\s+(?:undefined|missing|tbd))\b",
        "action": "Create and approve a formal Incident Response Plan with defined severity tiers, on-call escalation paths, forensics procedures, and regulatory breach notification SLAs (e.g., 72 hours).",
    },
    "key_rotation": {
        "trigger_concepts": {"key_management"},
        "must_have_all_triggers": False,
        "extra_check": lambda text: bool(re.search(r"\b(key\s+rotation|rotat\w+|cryptographic\s+key|90\s+days?)\b", text.lower())),
        "required_facets": {
            "rotation_policy": r"\b(?:automat(?:ed|ic)\s+(?:key\s+)?rotation|rotat(?:e|ed|ion)\s+(?:every|schedule|policy|cycle)|rekey(?:ed|ing)?)\b",
            "rotation_interval": r"\b(?:30|60|90)\s*days?|quarterly|annual(?:ly)?\s+with\s+90|every\s+three\s+months|every\s+90\s+days\b",
        },
        "weak_or_negated": r"\b(?:keys?\s+(?:never|not)\s+rotated|no\s+rotation|manual\s+rotation\s+only|periodic\s+review\s+only|rotation\s+interval\s+(?:unspecified|tbd))\b",
        "action": "Implement automated cryptographic key rotation at least every 90 days (e.g., AWS KMS automatic rotation / Vault lease TTL) and document the exact schedule and revocation procedure.",
    },
}


def _match_rule_key(req_text: str) -> Optional[str]:
    concepts = extract_concepts(req_text)
    lowered = req_text.lower()
    # Check most specific rules first
    if "encryption" in concepts and "at_rest" in concepts:
        return "encryption_at_rest"
    if "key_management" in concepts and ("rotat" in lowered or "90" in lowered or "lifecycle" in lowered):
        return "key_rotation"
    if "in_transit" in concepts or ("transport" in lowered and "encrypt" in lowered):
        return "encrypted_transport"
    if "vulnerability_scanning" in concepts:
        return "vulnerability_scanning"
    if "incident_response" in concepts:
        return "incident_response"
    if "authorization_rbac" in concepts and ("role" in lowered or "rbac" in lowered or "permission" in lowered):
        return "rbac"
    if "authentication" in concepts:
        return "authentication"
    if "logging_audit" in concepts:
        return "security_logging"
    return None


def _split_sentences(passage: str) -> list[str]:
    normalized = re.sub(r"\s+", " ", passage.strip())
    sentences = re.split(r"(?<=[.!?])\s+", normalized)
    return [s.strip() for s in sentences if len(s.strip()) > 12]


def _select_best_sentence(passage: str, query_tokens: set[str], req_concepts: set[str], prefer_pattern: Optional[str] = None) -> str:
    sentences = _split_sentences(passage)
    if not sentences:
        return re.sub(r"\s+", " ", passage.strip())[:420]
    scored = []
    for sent in sentences:
        stoks = set(tokenize(sent))
        overlap = len(stoks & query_tokens)
        c_overlap = len(extract_concepts(sent) & req_concepts)
        bonus = 0.0
        if prefer_pattern and re.search(prefer_pattern, sent, re.IGNORECASE):
            bonus += 4.0
        if re.search(r"\b(not\s+currently|does\s+not\s+explicitly|plaintext|http://|port\s+8080|aes|tls\s*1\.[23]|oauth|jwt|rbac|siem|kms|90\s*days)\b", sent, re.I):
            bonus += 0.8
        scored.append((c_overlap * 2.5 + overlap + bonus, sent))
    scored.sort(key=lambda x: x[0], reverse=True)
    return scored[0][1][:440]


def _compute_keyword_baseline(req: dict, all_chunks: list[dict]) -> dict:
    """Naive keyword matcher for transparent side-by-side comparison against semantic grounded verification."""
    raw_tokens = tokenize(f"{req['title']} {req['description']}")
    # Keep salient terms (ignore very generic verbs)
    generic = {"system", "application", "data", "user", "users", "access", "security", "must", "require", "required", "follow", "activities", "relevant", "resources", "communication", "documented"}
    salient = [t for t in dict.fromkeys(raw_tokens) if t not in generic and len(t) >= 3]
    if not salient:
        salient = list(dict.fromkeys(raw_tokens))[:5]

    best_hit = None
    best_count = 0
    matched_terms: list[str] = []

    for ch in all_chunks:
        text_l = ch["text"].lower()
        hits = []
        for term in salient:
            # Naive substring matching — intentionally mirrors classic brittle keyword search
            stem = term[:6] if len(term) > 7 else term
            if stem in text_l:
                hits.append(term)
        if len(hits) > best_count:
            best_count = len(hits)
            best_hit = ch
            matched_terms = hits

    # Naive keyword rule: if >= 1 key term appears (or >= 2 for longer reqs), falsely claims MATCH/SUPPORTED!
    threshold = 1 if len(salient) <= 3 else 2
    # Special classic false-positive case: "encrypt*" matches generic "encryption"
    if best_hit and best_count >= 1:
        has_keyword_match = best_count >= threshold or any(
            k in best_hit["text"].lower() for k in ("encrypt", "tls", "auth", "role", "log", "key", "scan", "incident")
            if any(k in t for t in salient)
        )
    else:
        has_keyword_match = False

    if has_keyword_match and best_hit:
        excerpt = _select_best_sentence(best_hit["text"], set(salient), set())
        return {
            "keyword_status": "KEYWORD MATCH (Claimed Pass)",
            "keyword_excerpt": excerpt,
            "keyword_document": best_hit["document_filename"],
            "keyword_page": best_hit["page_number"],
            "keyword_note": f"Naive matcher triggered on term(s): {', '.join(matched_terms[:5])}. Does not verify scope, negation, completeness, or cross-document contradictions.",
        }

    return {
        "keyword_status": "NO KEYWORD MATCH",
        "keyword_excerpt": best_hit["text"][:220] if best_hit else None,
        "keyword_document": best_hit["document_filename"] if best_hit else None,
        "keyword_page": best_hit["page_number"] if best_hit else None,
        "keyword_note": f"No sufficient exact/stem matches found for terms: {', '.join(salient[:5])}.",
    }


def _detect_cross_doc_contradictions(retrieved: list[dict], rule_key: Optional[str]) -> tuple[bool, Optional[str]]:
    """Detect real contradictions between retrieved passages across documents."""
    if len(retrieved) < 2:
        return False, None

    positive_docs = []
    negative_docs = []

    for ch in retrieved:
        txt = ch["text"]
        tl = txt.lower()
        doc_ref = f"{ch['document_filename']} (p. {ch['page_number']})"

        if rule_key == "encrypted_transport":
            has_pos = bool(re.search(r"\b(?:tls\s*1\.[23]|https|hsts|mtls|all\s+api\s+(?:traffic|endpoints?)\s+(?:must|use|enforce)\s+tls)\b", tl))
            has_neg = bool(re.search(r"\b(?:http://|unencrypted\s+http|plaintext\s+http|tls\s*1\.[01]|ssl\s*v?3|port\s+8080|port\s+80\b)\b", tl))
            if has_pos and not has_neg:
                positive_docs.append((doc_ref, _select_best_sentence(txt, {"tls", "https", "http"}, {"in_transit"})))
            if has_neg:
                negative_docs.append((doc_ref, _select_best_sentence(txt, {"http", "plaintext", "tls", "port"}, {"in_transit"})))
        elif rule_key == "authentication":
            has_pos = bool(re.search(r"\b(?:oauth|oidc|jwt|mfa|authentication\s+required|all\s+endpoints?\s+require)\b", tl))
            has_neg = bool(re.search(r"\b(?:unauthenticated|anonymous|bypass(?:es|ed)?\s+auth|no\s+authentication)\b", tl))
            if has_pos and not has_neg:
                positive_docs.append((doc_ref, _select_best_sentence(txt, {"oauth", "jwt", "auth"}, {"authentication"})))
            if has_neg:
                negative_docs.append((doc_ref, _select_best_sentence(txt, {"unauthenticated", "anonymous", "bypass"}, {"authentication"})))
        elif rule_key == "rbac":
            has_pos = bool(re.search(r"\b(?:rbac|role-based|least\s+privilege|viewer|analyst)\b", tl))
            has_neg = bool(re.search(r"\b(?:shared\s+admin|single\s+static\s+(?:admin\s+)?(?:api\s+)?(?:key|token)|no\s+rbac)\b", tl))
            if has_pos and not has_neg:
                positive_docs.append((doc_ref, _select_best_sentence(txt, {"rbac", "role", "admin"}, {"authorization_rbac"})))
            if has_neg:
                negative_docs.append((doc_ref, _select_best_sentence(txt, {"shared", "static", "token", "admin"}, {"authorization_rbac"})))
        elif rule_key == "encryption_at_rest":
            has_pos = bool(re.search(r"\b(?:aes-?256|encrypted\s+at\s+rest|kms|tde)\b", tl))
            has_neg = bool(re.search(r"\b(?:plaintext|unencrypted|not\s+(?:yet\s+)?encrypted)\b", tl))
            if has_pos and not has_neg:
                positive_docs.append((doc_ref, _select_best_sentence(txt, {"aes", "encrypted", "rest"}, {"encryption", "at_rest"})))
            if has_neg:
                negative_docs.append((doc_ref, _select_best_sentence(txt, {"plaintext", "unencrypted", "encrypted"}, {"encryption", "at_rest"})))
        elif rule_key == "security_logging":
            has_pos = bool(re.search(r"\b(?:audit\s+log|siem|immutable|centralized\s+logging|365\s+days)\b", tl))
            has_neg = bool(re.search(r"\b(?:no\s+(?:centralized\s+|audit\s+)?log|logs?\s+(?:not\s+retained|disabled|local\s+only))\b", tl))
            if has_pos and not has_neg:
                positive_docs.append((doc_ref, _select_best_sentence(txt, {"audit", "siem", "log"}, {"logging_audit"})))
            if has_neg:
                negative_docs.append((doc_ref, _select_best_sentence(txt, {"no", "log", "disabled", "local"}, {"logging_audit"})))

    if positive_docs and negative_docs:
        pos_ref, pos_sent = positive_docs[0]
        neg_ref, neg_sent = negative_docs[0]
        if pos_ref != neg_ref:
            detail = (
                f"Contradictory statements detected across documents: {pos_ref} indicates control enforcement "
                f"(\"{pos_sent[:160]}\"), whereas {neg_ref} reports an exception or conflicting practice "
                f"(\"{neg_sent[:160]}\"). Human review required to confirm whether the conflicting document is legacy or still active in production."
            )
            return True, detail
    return False, None


def _verify_local_grounded(req: dict, retrieved: list[dict]) -> dict:
    """Transparent, grounded local verification that NEVER relies on keyword match alone."""
    req_full = f"{req['title']}. {req['description']}"
    req_tokens = set(tokenize(req_full))
    req_concepts = extract_concepts(req_full)
    rule_key = _match_rule_key(req_full)

    if not retrieved or max(r["similarity"] for r in retrieved) < 0.14:
        return {
            "status": "UNSUPPORTED",
            "confidence_score": 0.22,
            "confidence_label": "Low evidence signal (no relevant passages retrieved)",
            "evidence_excerpt": None,
            "primary_chunk": None,
            "evidence_relevance": round(retrieved[0]["similarity"], 3) if retrieved else 0.0,
            "explanation": (
                f"Semantic retrieval across the uploaded documents found no passage with sufficient relevance "
                f"to address requirement {req['req_code']}. Because no supporting evidence exists in the corpus, "
                f"this requirement is reported as UNSUPPORTED rather than assumed compliant."
            ),
            "missing_evidence": f"No documentation specifying how '{req['title']}' is implemented, enforced, or monitored.",
            "recommended_action": FACET_RULES[rule_key]["action"] if rule_key else f"Add explicit architecture or policy documentation detailing controls that satisfy: {req['description']}",
            "is_contradiction": False,
            "contradiction_detail": None,
            "is_outdated": False,
            "outdated_detail": None,
            "verification_method": "local-grounded-rule-engine",
        }

    # Check top passages
    top_chunks = [c for c in retrieved if c["similarity"] >= 0.16][:4]
    if not top_chunks:
        top_chunks = retrieved[:2]
    primary = top_chunks[0]
    combined_text = "\n\n".join(c["text"] for c in top_chunks)
    combined_lower = combined_text.lower()

    is_contradiction, contradiction_detail = _detect_cross_doc_contradictions(top_chunks, rule_key)

    # Check staleness on retrieved passages
    outdated_sources = []
    for ch in top_chunks:
        if ch.get("staleness_warning"):
            outdated_sources.append(f"{ch['document_filename']} (p. {ch['page_number']}): {ch['staleness_warning']}")
    is_outdated = len(outdated_sources) > 0
    outdated_detail = " | ".join(dict.fromkeys(outdated_sources)) if is_outdated else None

    # Use domain facet verification when rule applies
    if rule_key and rule_key in FACET_RULES:
        rule = FACET_RULES[rule_key]
        weak_pat = rule.get("weak_or_negated")

        # Require actual conceptual overlap for a rule-based requirement; otherwise no evidence exists
        concept_relevant_chunks = [
            c for c in top_chunks if (extract_concepts(c["text"]) & req_concepts)
        ]
        if not concept_relevant_chunks:
            return {
                "status": "UNSUPPORTED",
                "confidence_score": 0.24,
                "confidence_label": "Low evidence signal (no matching control passages found)",
                "evidence_excerpt": None,
                "primary_chunk": None,
                "evidence_relevance": round(primary["similarity"], 3),
                "explanation": (
                    f"No passage addressing the core controls required by {req['req_code']} ({req['title']}) "
                    f"was found in the uploaded documents. Unrelated operational passages were excluded to prevent false citations."
                ),
                "missing_evidence": f"Documentation explicitly specifying: {req['description']}",
                "recommended_action": rule["action"],
                "is_contradiction": False,
                "contradiction_detail": None,
                "is_outdated": False,
                "outdated_detail": None,
                "verification_method": "local-grounded-rule-engine",
            }

        top_chunks = concept_relevant_chunks
        primary = top_chunks[0]

        # Recompute staleness & contradiction strictly over concept-relevant chunks
        is_contradiction, contradiction_detail = _detect_cross_doc_contradictions(top_chunks, rule_key)
        outdated_sources = []
        for ch in top_chunks:
            if ch.get("staleness_warning"):
                outdated_sources.append(f"{ch['document_filename']} (p. {ch['page_number']}): {ch['staleness_warning']}")
        is_outdated = len(outdated_sources) > 0
        outdated_detail = " | ".join(dict.fromkeys(outdated_sources)) if is_outdated else None

        # Evaluate each facet strictly against NON-negated, NON-unspecified sentences!
        def _sent_is_negative_or_unspecified(sent: str) -> bool:
            if weak_pat and re.search(weak_pat, sent, re.IGNORECASE):
                return True
            if any(re.search(p, sent, re.IGNORECASE) for p in NEGATION_PATTERNS):
                return True
            if any(re.search(p, sent, re.IGNORECASE) for p in UNSPECIFIED_PATTERNS):
                return True
            return False

        facet_hits: dict[str, list[dict]] = {}
        missing_facets: list[str] = []
        for facet_name, pattern in rule["required_facets"].items():
            matched_chunks = []
            for c in top_chunks:
                positive_sents = [
                    s for s in _split_sentences(c["text"])
                    if not _sent_is_negative_or_unspecified(s)
                ]
                if any(re.search(pattern, s, re.IGNORECASE) for s in positive_sents):
                    matched_chunks.append(c)
            facet_hits[facet_name] = matched_chunks
            if not matched_chunks:
                missing_facets.append(facet_name.replace("_", " "))

        # Detect explicit negation sentences that ACTUALLY pertain to this requirement's concepts
        neg_hits: list[tuple[dict, str]] = []
        unspecified_hits: list[tuple[dict, str]] = []
        partial_hits: list[tuple[dict, str]] = []
        rule_positive_union = "|".join(rule["required_facets"].values())

        for c in top_chunks:
            for sent in _split_sentences(c["text"]):
                # Skip positive enforcement statements like "Plaintext HTTP requests are rejected/dropped/redirected"
                if re.search(
                    r"\b(?:rejected|blocked|dropped|denied|redirected|disallowed|prohibited|forbidden|not\s+permitted|not\s+allowed)\b",
                    sent,
                    re.IGNORECASE,
                ) and re.search(
                    r"\b(?:plaintext|plain-text|unencrypted|cleartext|http\s+requests?|http://|unauthenticated|anonymous|without\s+auth|lacking\s+a\s+valid\s+token|tls\s*1\.[01]|ssl\s*v?3)\b",
                    sent,
                    re.IGNORECASE,
                ):
                    continue

                sent_concepts = extract_concepts(sent)
                shares_concept = bool(sent_concepts & req_concepts)
                matches_weak = bool(weak_pat and re.search(weak_pat, sent, re.IGNORECASE))
                matches_rule_term = bool(re.search(rule_positive_union, sent, re.IGNORECASE))

                if matches_weak or (
                    (shares_concept or matches_rule_term)
                    and any(re.search(p, sent, re.IGNORECASE) for p in NEGATION_PATTERNS)
                ):
                    # Avoid letting an RBAC shared-admin-key note override mandatory user authentication
                    if rule_key == "authentication" and not matches_weak and re.search(r"\brbac\b|service-to-service|microservice", sent, re.IGNORECASE):
                        continue
                    neg_hits.append((c, sent))
                elif (shares_concept or matches_rule_term) and any(
                    re.search(p, sent, re.IGNORECASE) for p in UNSPECIFIED_PATTERNS
                ):
                    unspecified_hits.append((c, sent))
                elif (shares_concept or matches_rule_term) and any(
                    re.search(p, sent, re.IGNORECASE) for p in PARTIAL_EXCEPTION_PATTERNS
                ):
                    partial_hits.append((c, sent))

        # Check coverage warning pattern if present
        coverage_warn_pat = rule.get("coverage_warnings")
        if coverage_warn_pat:
            for c in top_chunks:
                for sent in _split_sentences(c["text"]):
                    if re.search(coverage_warn_pat, sent, re.IGNORECASE):
                        partial_hits.append((c, sent))

        # Prioritize most informative chunk as primary citation
        neg_chunk_ids = {c["id"] for c, _ in neg_hits}

        def chunk_priority(ch):
            score = ch["similarity"] * 1.15
            hits = sum(1 for fname, fchunks in facet_hits.items() if ch in fchunks)
            score += hits * 0.5
            if ch["id"] in neg_chunk_ids:
                score += 0.15
            return score

        best_chunk = max(top_chunks, key=chunk_priority)
        excerpt = _select_best_sentence(best_chunk["text"], req_tokens, req_concepts, prefer_pattern=rule_positive_union)

        vague_hits = [p for p in VAGUE_PATTERNS if re.search(p, best_chunk["text"], re.IGNORECASE)]
        all_facets_met = len(missing_facets) == 0

        # Decision tree grounded strictly in extracted evidence facets:
        if neg_hits and not all_facets_met:
            status = "UNSUPPORTED"
            target_ch, target_sent = neg_hits[0]
            excerpt = target_sent[:440]
            best_chunk = target_ch
            conf = min(0.88, 0.58 + target_ch["similarity"] * 0.35)
            conf_label = "Moderate-High signal (explicit negative/missing control statement found)"
            explanation = (
                f"Retrieved evidence from {best_chunk['document_filename']} (page {best_chunk['page_number']}) "
                f"explicitly states that this control is missing, disabled, or not configured, failing to satisfy {req['req_code']}."
            )
            missing_evidence = (
                f"Verified implementation evidence for: {', '.join(missing_facets)}."
                if missing_facets
                else "Evidence showing the stated gap/disabled control has been remediated."
            )

        elif unspecified_hits and not all_facets_met:
            status = "INSUFFICIENT EVIDENCE"
            target_ch, target_sent = unspecified_hits[0]
            excerpt = target_sent[:440]
            best_chunk = target_ch
            conf = min(0.68, 0.42 + target_ch["similarity"] * 0.32)
            conf_label = "Moderate signal (documentation explicitly leaves required details unspecified)"
            explanation = (
                f"The passage in {best_chunk['document_filename']} (page {best_chunk['page_number']}) touches on "
                f"{req['req_code']} but explicitly leaves critical details unconfirmed or unspecified "
                f"({', '.join(missing_facets)}). A generic mention cannot establish compliance."
            )
            missing_evidence = f"Explicit, verifiable documentation covering: {', '.join(missing_facets)}."

        elif neg_hits and all_facets_met:
            status = "PARTIALLY SUPPORTED"
            neg_ch, neg_sent = neg_hits[0]
            conf = min(0.84, 0.54 + best_chunk["similarity"] * 0.35)
            conf_label = "Moderate signal (conflicting or excepted control evidence)"
            neg_ref = f"{neg_ch['document_filename']} (p. {neg_ch['page_number']})"
            explanation = (
                f"Supporting evidence was found in {best_chunk['document_filename']} (page {best_chunk['page_number']}), "
                f"meeting baseline control requirements. However, {neg_ref} reveals a conflicting practice or exception: "
                f"\"{neg_sent[:220]}\"."
            )
            missing_evidence = (
                f"Confirmation that the conflicting/excepted path cited in {neg_ref} has been remediated or formally retired."
            )

        elif all_facets_met and partial_hits:
            status = "PARTIALLY SUPPORTED"
            warn_ch, warn_sent = partial_hits[0]
            conf = min(0.80, 0.52 + best_chunk["similarity"] * 0.32)
            conf_label = "Moderate signal (control present with noted scope limitation or exception)"
            explanation = (
                f"Core control evidence appears in {best_chunk['document_filename']} (page {best_chunk['page_number']}), "
                f"but {warn_ch['document_filename']} (page {warn_ch['page_number']}) notes a scope limitation or pending item: "
                f"\"{warn_sent[:220]}\"."
            )
            missing_evidence = "Unconditional coverage across all in-scope components, environments, and exceptions."

        elif all_facets_met and unspecified_hits:
            status = "INSUFFICIENT EVIDENCE"
            target_ch, target_sent = unspecified_hits[0]
            excerpt = target_sent[:440]
            best_chunk = target_ch
            conf = min(0.66, 0.42 + target_ch["similarity"] * 0.30)
            conf_label = "Moderate signal (explicit scope/verification caveat left unconfirmed)"
            explanation = (
                f"Although related controls appear in {target_ch['document_filename']} (page {target_ch['page_number']}), "
                f"the document explicitly leaves compliance unconfirmed for the required scope of {req['req_code']}: "
                f"\"{target_sent[:220]}\". Per strict grounded verification, this cannot be marked SUPPORTED."
            )
            missing_evidence = f"Explicit confirmation that all in-scope data stores and assets satisfy {req['req_code']}."

        elif all_facets_met:
            status = "SUPPORTED"
            conf = min(0.92, 0.64 + best_chunk["similarity"] * 0.38)
            conf_label = "High evidence signal (all required control facets grounded in text)"
            explanation = (
                f"Grounded evidence in {best_chunk['document_filename']} (page {best_chunk['page_number']}) "
                f"explicitly addresses all required aspects of {req['req_code']} ({', '.join(f.replace('_', ' ') for f in rule['required_facets'].keys())}). "
                f"No contradicting statements or exceptions were identified in the retrieved passages."
            )
            missing_evidence = "None identified within uploaded documents. (Runtime configuration verification is outside static document review.)"

        elif rule_key == "incident_response" and not facet_hits.get("ir_plan"):
            status = "UNSUPPORTED"
            conf = min(0.45, 0.25 + best_chunk["similarity"] * 0.22)
            conf_label = "Low evidence signal (no incident response plan found)"
            explanation = (
                f"Only general operational monitoring/alerting was found in {best_chunk['document_filename']} (page {best_chunk['page_number']}), "
                f"with no documented incident response plan, breach notification SLA, or escalation playbook required by {req['req_code']}."
            )
            missing_evidence = f"Formal documentation covering: {', '.join(missing_facets)}."

        elif len(missing_facets) == len(rule["required_facets"]):
            if vague_hits or (extract_concepts(best_chunk["text"]) & req_concepts):
                status = "INSUFFICIENT EVIDENCE"
                conf = min(0.64, 0.36 + best_chunk["similarity"] * 0.32)
                conf_label = "Low-Moderate signal (vague or incomplete mention — cannot verify)"
                explanation = (
                    f"The retrieved passage from {best_chunk['document_filename']} (page {best_chunk['page_number']}) "
                    f"references general security concepts related to {req['req_code']}, but does not specify "
                    f"concrete mechanisms or scope ({', '.join(missing_facets)}). A generic mention is NOT sufficient to establish compliance."
                )
                missing_evidence = f"Specific, verifiable documentation covering: {', '.join(missing_facets)}."
            else:
                status = "UNSUPPORTED"
                conf = min(0.50, 0.25 + best_chunk["similarity"] * 0.25)
                conf_label = "Low evidence signal (no matching control details found)"
                explanation = (
                    f"No evidence was found establishing the required controls for {req['req_code']}."
                )
                missing_evidence = f"Explicit implementation evidence for: {', '.join(missing_facets)}."

        else:
            present_facets = [f.replace("_", " ") for f in rule["required_facets"] if f.replace("_", " ") not in missing_facets]
            status = "INSUFFICIENT EVIDENCE"
            if rule_key == "encryption_at_rest" and "storage scope" in missing_facets:
                explanation = (
                    f"The passage in {best_chunk['document_filename']} (page {best_chunk['page_number']}) mentions "
                    f"encryption, but does not confirm whether sensitive data is specifically encrypted AT REST. "
                    f"Per strict grounded verification, encryption alone does not satisfy {req['req_code']}."
                )
            elif rule_key == "key_rotation" and "rotation interval" in missing_facets:
                explanation = (
                    f"Key management/review is mentioned in {best_chunk['document_filename']} (page {best_chunk['page_number']}), "
                    f"but no concrete rotation interval or automated 90-day schedule is documented."
                )
            else:
                explanation = (
                    f"Passage in {best_chunk['document_filename']} (page {best_chunk['page_number']}) addresses "
                    f"({', '.join(present_facets)}), but omits required verification details ({', '.join(missing_facets)}). "
                    f"Cannot confirm full compliance without explicit evidence."
                )
            conf = min(0.68, 0.38 + best_chunk["similarity"] * 0.34)
            conf_label = "Moderate signal (incomplete facets — additional evidence needed)"
            missing_evidence = f"Explicit confirmation of: {', '.join(missing_facets)}."

        return {
            "status": status,
            "confidence_score": round(conf, 2),
            "confidence_label": conf_label,
            "evidence_excerpt": excerpt,
            "primary_chunk": best_chunk,
            "evidence_relevance": round(best_chunk["similarity"], 3),
            "explanation": explanation,
            "missing_evidence": missing_evidence,
            "recommended_action": (
                "Maintain control documentation and verify via periodic technical audits / configuration tests."
                if status == "SUPPORTED"
                else rule["action"]
            ),
            "is_contradiction": is_contradiction,
            "contradiction_detail": contradiction_detail,
            "is_outdated": is_outdated,
            "outdated_detail": outdated_detail,
            "verification_method": "local-grounded-rule-engine",
        }

    # Generic fallback grounded verifier for custom user-added requirements
    overlap_terms = set(tokenize(primary["text"])) & req_tokens
    coverage_ratio = len(overlap_terms) / max(1, len(req_tokens))
    has_neg = any(re.search(p, primary["text"], re.IGNORECASE) for p in NEGATION_PATTERNS)
    has_partial = any(re.search(p, primary["text"], re.IGNORECASE) for p in PARTIAL_EXCEPTION_PATTERNS)
    excerpt = _select_best_sentence(primary["text"], req_tokens, req_concepts)

    if has_neg:
        status = "UNSUPPORTED"
        explanation = f"Passage from {primary['document_filename']} (page {primary['page_number']}) contains language indicating the required control is missing, disabled, or not implemented."
        missing = "Evidence confirming remediation and active enforcement of this requirement."
        conf = 0.58
    elif coverage_ratio >= 0.45 and primary["similarity"] >= 0.36 and not has_partial:
        status = "SUPPORTED"
        explanation = f"Passage from {primary['document_filename']} (page {primary['page_number']}) aligns closely with requirement {req['req_code']} (overlapping concepts: {', '.join(sorted(overlap_terms)[:6])}). Note: evaluated via local heuristic verification; review excerpt directly."
        missing = "None clearly missing from text excerpt; recommend human review for custom requirements."
        conf = min(0.78, 0.45 + coverage_ratio * 0.4)
    elif coverage_ratio >= 0.25 and primary["similarity"] >= 0.24:
        status = "PARTIALLY SUPPORTED" if has_partial else "INSUFFICIENT EVIDENCE"
        explanation = (
            f"Retrieved passage from {primary['document_filename']} (page {primary['page_number']}) touches on "
            f"related topics ({', '.join(sorted(overlap_terms)[:5])}) but lacks explicit confirmation of all clauses in {req['req_code']}."
        )
        missing = f"Complete, unambiguous evidence verifying every clause of: '{req['description']}'."
        conf = 0.48
    else:
        status = "UNSUPPORTED"
        explanation = f"No sufficiently grounded passage directly supports requirement {req['req_code']} across uploaded documents."
        missing = f"Documentation explicitly demonstrating compliance with: '{req['description']}'."
        conf = 0.28

    return {
        "status": status,
        "confidence_score": round(conf, 2),
        "confidence_label": "Heuristic estimate (custom requirement — human review advised)",
        "evidence_excerpt": excerpt,
        "primary_chunk": primary,
        "evidence_relevance": round(primary["similarity"], 3),
        "explanation": explanation,
        "missing_evidence": missing,
        "recommended_action": f"Review and expand technical documentation to explicitly specify controls, scope, and enforcement for: {req['title']}.",
        "is_contradiction": is_contradiction,
        "contradiction_detail": contradiction_detail,
        "is_outdated": is_outdated,
        "outdated_detail": outdated_detail,
        "verification_method": "local-grounded-rule-engine",
    }


def _call_llm_verification(req: dict, retrieved: list[dict], provider: str) -> Optional[dict]:
    """Call Gemini or OpenAI API strictly grounded on retrieved passages. Validates citations."""
    if not retrieved:
        return None

    context_blocks = []
    valid_chunk_map: dict[int, dict] = {}
    for ch in retrieved[:5]:
        valid_chunk_map[ch["id"]] = ch
        context_blocks.append(
            f"[CHUNK_ID={ch['id']} | DOC={ch['document_filename']} | PAGE={ch['page_number']} | SECTION={ch.get('section_heading') or 'N/A'} | SIMILARITY={ch['similarity']:.3f}]\n{ch['text']}"
        )
    context_str = "\n\n---\n\n".join(context_blocks)

    system_prompt = (
        "You are PROOFIX AI, a strict evidence-grounded software compliance auditor. "
        "ONLY use the provided retrieved passages. NEVER invent facts, citations, documents, or page numbers. "
        "A keyword match alone does NOT prove compliance (e.g., mentioning 'encryption' does not prove data is encrypted AT REST). "
        "If evidence is vague or incomplete, return INSUFFICIENT EVIDENCE. "
        "If evidence confirms only part of the requirement or has exceptions/contradictions, return PARTIALLY SUPPORTED. "
        "If evidence is absent or explicitly negates the control, return UNSUPPORTED. "
        "Return STRICT JSON ONLY with keys: "
        '{"status": "SUPPORTED"|"PARTIALLY SUPPORTED"|"UNSUPPORTED"|"INSUFFICIENT EVIDENCE", '
        '"confidence_score": 0.0-1.0, '
        '"primary_chunk_id": integer or null, '
        '"evidence_excerpt": "exact verbatim quote from the cited chunk or null", '
        '"explanation": "clear grounded reasoning", '
        '"missing_evidence": "what is missing or None identified", '
        '"recommended_action": "concrete remediation step", '
        '"is_contradiction": boolean, '
        '"contradiction_detail": string or null}'
    )

    user_prompt = (
        f"REQUIREMENT {req['req_code']} ({req['severity']} | {req['category']})\n"
        f"Title: {req['title']}\n"
        f"Full Description: {req['description']}\n\n"
        f"RETRIEVED DOCUMENT PASSAGES:\n{context_str}"
    )

    raw_text = None
    try:
        if provider == "gemini" and GEMINI_API_KEY:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
            headers = {"x-goog-api-key": GEMINI_API_KEY, "Content-Type": "application/json"}
            payload = {
                "contents": [{"parts": [{"text": f"{system_prompt}\n\n{user_prompt}"}]}],
                "generationConfig": {"temperature": 0.0, "responseMimeType": "application/json"},
            }
            resp = requests.post(url, headers=headers, json=payload, timeout=30)
            if resp.status_code != 200:
                return None
            raw_text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
        elif provider == "openai" and OPENAI_API_KEY:
            url = "https://api.openai.com/v1/chat/completions"
            headers = {"Authorization": f"Bearer {OPENAI_API_KEY}", "Content-Type": "application/json"}
            payload = {
                "model": OPENAI_MODEL,
                "temperature": 0.0,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
            }
            resp = requests.post(url, headers=headers, json=payload, timeout=30)
            if resp.status_code != 200:
                return None
            raw_text = resp.json()["choices"][0]["message"]["content"]
        else:
            return None

        parsed = json.loads(raw_text)
        allowed_statuses = {"SUPPORTED", "PARTIALLY SUPPORTED", "UNSUPPORTED", "INSUFFICIENT EVIDENCE"}
        status = str(parsed.get("status", "")).upper().strip()
        if status not in allowed_statuses:
            return None

        # Grounding validation: cited chunk MUST exist in our retrieved chunks
        cited_id = parsed.get("primary_chunk_id")
        primary_chunk = (
            valid_chunk_map.get(cited_id)
            if isinstance(cited_id, int)
            else (retrieved[0] if (retrieved and status != "UNSUPPORTED") else None)
        )

        outdated_sources = [
            f"{c['document_filename']} (p. {c['page_number']}): {c['staleness_warning']}"
            for c in retrieved[:3]
            if c.get("staleness_warning")
        ]

        return {
            "status": status,
            "confidence_score": round(max(0.0, min(1.0, float(parsed.get("confidence_score", 0.5)))), 2),
            "confidence_label": f"LLM verification signal ({provider}) — not verified accuracy",
            "evidence_excerpt": parsed.get("evidence_excerpt") if primary_chunk else None,
            "primary_chunk": primary_chunk,
            "evidence_relevance": round(primary_chunk["similarity"], 3) if primary_chunk else 0.0,
            "explanation": str(parsed.get("explanation", "")).strip(),
            "missing_evidence": str(parsed.get("missing_evidence", "None specified.")).strip(),
            "recommended_action": str(parsed.get("recommended_action", "")).strip(),
            "is_contradiction": bool(parsed.get("is_contradiction", False)),
            "contradiction_detail": parsed.get("contradiction_detail"),
            "is_outdated": len(outdated_sources) > 0,
            "outdated_detail": " | ".join(dict.fromkeys(outdated_sources)) if outdated_sources else None,
            "verification_method": f"{provider}:{GEMINI_MODEL if provider == 'gemini' else OPENAI_MODEL}",
        }
    except Exception:
        return None


def _update_run_progress(run_id: int, step: str, pct: int, status: str = "running") -> None:
    conn = get_conn()
    try:
        conn.execute(
            "UPDATE audit_runs SET current_step = ?, progress_pct = ?, status = ? WHERE id = ?",
            (step, pct, status, run_id),
        )
        conn.commit()
    finally:
        conn.close()


def execute_audit_pipeline(
    run_id: int,
    document_ids: list[int],
    requirement_ids: list[int],
    progress_callback: Optional[Callable[[str, int], None]] = None,
) -> dict:
    """
    Execute the complete 8-step PROOFIX AI grounded verification pipeline:
      1. Reading documents
      2. Verifying extracted text & chunks
      3. Generating/validating semantic embeddings
      4. Retrieving relevant passages per requirement
      5. Comparing evidence against full requirement
      6. Determining compliance status & gap flags
      7. Generating grounded explanations & keyword comparison
      8. Saving audit results & summary to SQLite
    """
    ai_info = get_ai_status()
    provider = ai_info["provider"]
    embedding_mode = ai_info["embedding_engine"]

    def report(step_label: str, pct: int):
        _update_run_progress(run_id, step_label, pct)
        if progress_callback:
            progress_callback(step_label, pct)

    try:
        # Step 1 & 2: Load documents, chunks, and requirements
        report("Reading documents", 12)
        conn = get_conn()
        try:
            doc_placeholders = ",".join("?" for _ in document_ids)
            docs = [
                dict(r)
                for r in conn.execute(
                    f"SELECT * FROM documents WHERE id IN ({doc_placeholders}) AND status = 'processed'",
                    document_ids,
                ).fetchall()
            ]
            if not docs:
                raise ValueError("No processed documents found for the selected IDs.")

            req_placeholders = ",".join("?" for _ in requirement_ids)
            requirements = [
                dict(r)
                for r in conn.execute(
                    f"SELECT * FROM requirements WHERE id IN ({req_placeholders}) ORDER BY req_code ASC",
                    requirement_ids,
                ).fetchall()
            ]
            if not requirements:
                raise ValueError("No compliance requirements selected.")

            report("Extracting text", 28)
            doc_map = {d["id"]: d for d in docs}
            chunk_rows = conn.execute(
                f"SELECT * FROM document_chunks WHERE document_id IN ({doc_placeholders}) ORDER BY document_id, page_number, chunk_index",
                document_ids,
            ).fetchall()
            all_chunks = []
            for cr in chunk_rows:
                ch = dict(cr)
                d = doc_map[ch["document_id"]]
                ch["document_filename"] = d["original_filename"]
                ch["file_type"] = d["file_type"]
                ch["doc_date"] = d["doc_date"]
                ch["staleness_warning"] = d["staleness_warning"]
                try:
                    ch["embedding"] = json.loads(ch["embedding_json"]) if ch["embedding_json"] else None
                except (json.JSONDecodeError, TypeError):
                    ch["embedding"] = None
                all_chunks.append(ch)
        finally:
            conn.close()

        if not all_chunks:
            raise ValueError("Selected documents contain no searchable text chunks.")

        # Step 3: Ensure embeddings match active mode (re-embed chunks missing vectors or mismatched dim)
        report("Retrieving relevant evidence", 45)
        expected_model = embedding_mode
        chunks_needing_embed = [
            c for c in all_chunks
            if not c["embedding"] or (provider != "local" and c.get("embedding_model") != expected_model)
        ]
        if chunks_needing_embed:
            vecs, used_emb_model = embed_texts([c["text"] for c in chunks_needing_embed], preferred_provider=provider)
            embedding_mode = used_emb_model
            conn = get_conn()
            try:
                for ch, vec in zip(chunks_needing_embed, vecs):
                    ch["embedding"] = vec
                    ch["embedding_model"] = used_emb_model
                    conn.execute(
                        "UPDATE document_chunks SET embedding_json = ?, embedding_model = ? WHERE id = ?",
                        (json.dumps(vec), used_emb_model, ch["id"]),
                    )
                conn.commit()
            finally:
                conn.close()
        else:
            # Verify embedding_mode reflects stored model
            stored_models = {c.get("embedding_model") for c in all_chunks if c.get("embedding_model")}
            if stored_models:
                embedding_mode = next(iter(stored_models))

        # Embed all requirements using same embedding engine
        req_texts = [f"{r['req_code']} {r['title']}. {r['description']}" for r in requirements]
        if embedding_mode.startswith("local"):
            req_vecs = [local_embed(t) for t in req_texts]
        else:
            req_vecs, _ = embed_texts(req_texts, preferred_provider=provider)
            # If fallback happened on query embedding, embed chunks locally on the fly
            if req_vecs and all_chunks and len(req_vecs[0]) != len(all_chunks[0]["embedding"]):
                for c in all_chunks:
                    c["embedding"] = local_embed(c["text"])
                embedding_mode = "local-tfidf-concept-v1"

        # Step 4-7: Retrieve & verify every requirement
        report("Verifying requirements", 62)
        results_to_save = []
        status_counts = {
            "SUPPORTED": 0,
            "PARTIALLY SUPPORTED": 0,
            "UNSUPPORTED": 0,
            "INSUFFICIENT EVIDENCE": 0,
        }
        contradiction_count = 0
        outdated_count = 0
        high_sev_gaps = 0
        false_positive_keywords = 0

        for idx, (req, qvec) in enumerate(zip(requirements, req_vecs)):
            pct = 62 + int(((idx + 1) / len(requirements)) * 26)
            report(f"Verifying requirements ({idx + 1}/{len(requirements)}: {req['req_code']})", pct)

            # Cosine similarity retrieval + small concept overlap boost
            req_concepts = extract_concepts(f"{req['title']} {req['description']}")
            scored_chunks = []
            for ch in all_chunks:
                sim = cosine_similarity(qvec, ch["embedding"])
                ch_concepts = extract_concepts(ch["text"])
                concept_boost = min(0.12, 0.04 * len(req_concepts & ch_concepts))
                total_rel = min(0.99, max(0.0, sim + concept_boost))
                scored_chunks.append((total_rel, ch))

            scored_chunks.sort(key=lambda x: x[0], reverse=True)
            retrieved = []
            for rel, ch in scored_chunks[:5]:
                retrieved.append(
                    {
                        "id": ch["id"],
                        "document_id": ch["document_id"],
                        "document_filename": ch["document_filename"],
                        "file_type": ch["file_type"],
                        "page_number": ch["page_number"],
                        "section_heading": ch["section_heading"],
                        "text": ch["text"],
                        "similarity": round(float(rel), 4),
                        "staleness_warning": ch.get("staleness_warning"),
                        "doc_date": ch.get("doc_date"),
                    }
                )

            # Run LLM verification if configured, otherwise transparent local grounded verifier
            verified = None
            if provider in ("gemini", "openai"):
                verified = _call_llm_verification(req, retrieved, provider)
            if verified is None:
                verified = _verify_local_grounded(req, retrieved)

            # Run side-by-side naive keyword comparison on the exact same corpus
            kw_comp = _compute_keyword_baseline(req, all_chunks)
            if kw_comp["keyword_status"].startswith("KEYWORD MATCH") and verified["status"] != "SUPPORTED":
                false_positive_keywords += 1

            status = verified["status"]
            status_counts[status] = status_counts.get(status, 0) + 1
            if verified["is_contradiction"]:
                contradiction_count += 1
            if verified["is_outdated"]:
                outdated_count += 1
            if status in ("UNSUPPORTED", "INSUFFICIENT EVIDENCE", "PARTIALLY SUPPORTED") and req["severity"] in ("Critical", "High"):
                high_sev_gaps += 1

            pc = verified.get("primary_chunk")
            results_to_save.append(
                {
                    "audit_run_id": run_id,
                    "requirement_id": req["id"],
                    "req_code": req["req_code"],
                    "req_title": req["title"],
                    "req_description": req["description"],
                    "req_category": req["category"],
                    "req_severity": req["severity"],
                    "status": status,
                    "confidence_score": verified["confidence_score"],
                    "confidence_label": verified["confidence_label"],
                    "evidence_excerpt": verified["evidence_excerpt"],
                    "document_id": pc["document_id"] if pc else None,
                    "document_filename": pc["document_filename"] if pc else None,
                    "page_number": pc["page_number"] if pc else None,
                    "section_heading": pc.get("section_heading") if pc else None,
                    "chunk_id": pc["id"] if pc else None,
                    "evidence_relevance": verified["evidence_relevance"],
                    "explanation": verified["explanation"],
                    "missing_evidence": verified["missing_evidence"],
                    "recommended_action": verified["recommended_action"],
                    "retrieved_chunks_json": json.dumps(
                        [
                            {
                                "id": r["id"],
                                "document_id": r["document_id"],
                                "document_filename": r["document_filename"],
                                "page_number": r["page_number"],
                                "section_heading": r["section_heading"],
                                "text": r["text"],
                                "similarity": r["similarity"],
                                "staleness_warning": r["staleness_warning"],
                            }
                            for r in retrieved
                        ]
                    ),
                    "keyword_status": kw_comp["keyword_status"],
                    "keyword_excerpt": kw_comp["keyword_excerpt"],
                    "keyword_document": kw_comp["keyword_document"],
                    "keyword_page": kw_comp["keyword_page"],
                    "keyword_note": kw_comp["keyword_note"],
                    "is_contradiction": 1 if verified["is_contradiction"] else 0,
                    "contradiction_detail": verified["contradiction_detail"],
                    "is_outdated": 1 if verified["is_outdated"] else 0,
                    "outdated_detail": verified["outdated_detail"],
                    "verification_method": verified["verification_method"],
                    "created_at": utc_now_iso(),
                }
            )

        # Step 8: Persist results & summary
        report("Generating audit results", 94)
        total = len(results_to_save)
        coverage_pct = round((status_counts["SUPPORTED"] / total) * 100, 1) if total > 0 else 0.0
        weighted_score = (
            round(
                ((status_counts["SUPPORTED"] + 0.5 * status_counts["PARTIALLY SUPPORTED"]) / total) * 100,
                1,
            )
            if total > 0
            else 0.0
        )

        summary = {
            "total_requirements": total,
            "total_documents": len(docs),
            "supported": status_counts["SUPPORTED"],
            "partially_supported": status_counts["PARTIALLY SUPPORTED"],
            "unsupported": status_counts["UNSUPPORTED"],
            "insufficient_evidence": status_counts["INSUFFICIENT EVIDENCE"],
            "compliance_coverage_pct": coverage_pct,
            "weighted_readiness_pct": weighted_score,
            "contradictions": contradiction_count,
            "outdated_references": outdated_count,
            "high_severity_gaps": high_sev_gaps,
            "keyword_false_positives": false_positive_keywords,
            "chunks_searched": len(all_chunks),
        }

        conn = get_conn()
        try:
            conn.execute("DELETE FROM audit_results WHERE audit_run_id = ?", (run_id,))
            for res in results_to_save:
                cols = ", ".join(res.keys())
                placeholders = ", ".join("?" for _ in res)
                conn.execute(
                    f"INSERT INTO audit_results ({cols}) VALUES ({placeholders})",
                    list(res.values()),
                )
            conn.execute(
                """
                UPDATE audit_runs
                SET status = 'completed',
                    current_step = 'Completed',
                    progress_pct = 100,
                    embedding_mode = ?,
                    summary_json = ?,
                    completed_at = ?
                WHERE id = ?
                """,
                (embedding_mode, json.dumps(summary), utc_now_iso(), run_id),
            )
            conn.commit()
        finally:
            conn.close()

        log_activity(
            "AUDIT_COMPLETED",
            "audit_run",
            f"Completed audit #{run_id}: {status_counts['SUPPORTED']}/{total} supported, {high_sev_gaps} high-severity gaps across {len(docs)} documents.",
            run_id,
        )
        return summary

    except Exception as exc:
        conn = get_conn()
        try:
            conn.execute(
                "UPDATE audit_runs SET status = 'failed', current_step = 'Failed', error_message = ?, completed_at = ? WHERE id = ?",
                (str(exc), utc_now_iso(), run_id),
            )
            conn.commit()
        finally:
            conn.close()
        log_activity("AUDIT_FAILED", "audit_run", f"Audit #{run_id} failed: {exc}", run_id)
        raise
