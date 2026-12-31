# Data Privacy and Sensitive Information

**Track 23: AI Security and Governance · Lesson 5 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Prompts and RAG chunks are full of PII and secrets.** Users paste emails, SSNs, medical notes, and API keys into chat boxes; sending them unredacted to third-party APIs or debug logs creates immediate compliance exposure.
> 2. **Redaction vs. pseudonymization serve different needs.** Redact secrets (`[API_KEY_REDACTED]`) irreversibly; use keyed HMAC pseudonymization (`usr_7b959531b2`) when you need to correlate a user across logs without storing raw PII.
> 3. **Never log raw prompts or raw model outputs in production.** Structured logs should record scrubbed text, redaction counts, token usage, and latency—never plaintext credentials or personal data.
> 4. **Zero-retention APIs and local scrubbing work together.** Contractual zero-data-retention (ZDR) with model providers prevents training on your data, while pre-egress scrubbing ensures sensitive fields never leave your VPC in the first place.
> 5. **Retention and deletion must cover every copy.** Purging a user's record means deleting rows from the primary database, vector store chunks, and log archives on a deterministic TTL schedule.

> [!key]
> Scrub PII and secrets at the ingress/egress boundary before prompts leave your VPC or hit logs, and enforce automated TTL deletion across databases, caches, and vector indexes.

<!-- play: genai-valid-levels -->

---

## Why this matters

**OWASP LLM02: Sensitive Information Disclosure** happens in two directions:
- **Outbound leakage:** An employee pastes customer PII or a production `sk-...` API key into an external LLM, or your telemetry pipeline writes raw user prompts into S3/Datadog where dozens of engineers and contractors can read them.
- **Inbound / Cross-user leakage:** Sensitive data fine-tuned into model weights or cached in a shared semantic cache is regurgitated to another user.

Privacy regulations (GDPR, CCPA, HIPAA) also give users the right to erasure and require data minimization. If you cannot prove what PII you store, where it is replicated (SQL, vector DB, logs), and when it expires, you cannot pass a privacy audit.

---

## How it works

A privacy-preserving LLM pipeline places a **Scrubber** before external model calls and before log sinks, plus a **Retention Sweeper** across all storage tiers:

```mermaid
flowchart LR
    IN["Raw User Prompt"] --> SCRUB["PII & Secret Scrubber (Regex + NER + HMAC)"]
    SCRUB -->|"Scrubbed Prompt"| LLM["LLM Provider (ZDR)"]
    SCRUB -->|"Scrubbed Event + Counts"| LOG["Structured Audit Logs (30d TTL)"]
    LLM --> OUT["Response Scrubber"]
    OUT --> USR["User"]
```

### End-to-End Privacy & Erasure Architecture

A compliant LLM system handles privacy on two timelines: **synchronous scrubbing** at request/response time and **asynchronous erasure** across every storage tier when a TTL expires or a user exercises their right to deletion:

```mermaid
sequenceDiagram
    autonumber
    participant User as End User
    participant API as Privacy Gateway
    participant KMS as KMS (HMAC Key)
    participant LLM as External LLM (ZDR)
    participant DBs as Primary DB + Vector Index + Logs

    User->>API: Prompt containing email, SSN, sk-... key
    API->>KMS: Fetch active HMAC key (cached in memory)
    API->>API: Scrub secrets (irrev.) + HMAC-pseudonymize email
    API->>LLM: Send scrubbed prompt (zero raw PII/secrets)
    API->>DBs: Write structured log (scrubbed text + counts, 30d TTL)
    LLM-->>API: Model completion
    API->>API: Outbound secret/PII scan
    API-->>User: Safe response
    Note over DBs: Scheduled Sweeper purges expired TTL rows & cascades GDPR user_id deletions
```

### Privacy Controls Matrix: Trade-Offs and Guarantees

| Control | Data Protected | Latency Overhead | Bypass Risk if Alone | Detection vs. Prevention |
|---|---|---|---|---|
| **Regex Secret & Structured PII Scrubber** | `sk-` keys, JWTs, SSNs, credit cards, emails | ~1–3 ms | **Medium** (misses unstructured names/addresses) | **Prevention** |
| **NER-Based PII Detector (e.g., Presidio)** | Unstructured person names, street addresses, orgs | ~15–50 ms (CPU NLP) | **Medium** (false negatives on non-English / slang) | **Prevention** |
| **Keyed HMAC-SHA256 Pseudonymization** | Correlatable user IDs / emails in analytics & logs | <1 ms | **Low** (requires KMS key to invert) | **Prevention** (irreversible without key) |
| **Zero Data Retention (ZDR) Contract** | Prompts/outputs stored or trained on by LLM vendor | 0 ms | **High** if local logs/caches still leak raw PII | **Policy / Legal** |
| **Per-Tenant / Per-User Semantic Cache Partitioning** | Cross-user response leakage in vector caches | <1 ms | **Low** | **Prevention** |
| **Multi-Tier TTL & GDPR Erasure Sweeper** | Primary DB, vector embeddings, and log archives | 0 ms at inference (async) | **Medium** if vector store lacks `user_id` metadata | **Compliance / Cleanup** |

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical): The Unencrypted Telemetry & Shared-Cache Leak**
>
> **Assumptions:** A fintech support assistant signs a Zero Data Retention (ZDR) addendum with its LLM provider, assuming privacy compliance is covered. However, its APM middleware logs full HTTP request/response JSON bodies to Datadog with a 90-day retention window, and its Redis semantic cache keys responses solely by `cosine_similarity(prompt_embedding) > 0.94` without a `tenant_id` or `user_id` prefix.
>
> **Failure:** Customer A pastes their SSN and an internal `sk-live-...` webhook key while debugging an integration. The ZDR provider discards the prompt, but Datadog indexes the raw SSN and API key for 300 engineers. Two hours later, Customer B asks a similarly worded question (`cosine_similarity = 0.95`) and receives Customer A's cached troubleshooting reply containing the masked account summary.
>
> **Root Cause:** (1) Relying on vendor ZDR while skipping local ingress/egress scrubbing before telemetry sinks, and (2) using a global semantic cache key without tenant/user isolation.
>
> **Remediation:** Insert a deterministic `PrivacyScrubber` before both LLM egress and structured logging, partition semantic caches by `(tenant_id, user_id)` (or disable caching on authenticated PII routes), and tag all DB/vector/log records with `user_id` and a 30-day TTL.

### Redaction vs. Pseudonymization vs. Reversible Vaulting

Choosing the right privacy transform depends on whether downstream analytics or the user response needs to reconstruct or correlate the identifier:

| Strategy | Example Output | Reversible? | Best Used For | Key Risk if Misconfigured |
|---|---|---|---|---|
| **Irreversible Redaction** | `[SSN_REDACTED]` | No | Secrets (`sk-`, JWTs), SSNs, credit cards | Over-redacting benign numbers if regex lacks boundaries |
| **Keyed HMAC Pseudonymization** | `[EMAIL:usr_4134dc552e]` | No (without KMS key) | Correlating user sessions in logs/analytics | Using unsalted SHA-256 instead of keyed HMAC |
| **Encrypted Token Vaulting** | `<EMAIL_1>` → restored on exit | Yes (short-lived lookup) | Workflows where the model processes structure, then app restores real value for authorized user | Leaving vault entries unencrypted or without TTL |

### Production Hardening Checklist

- **Scrub before telemetry:** Place `PrivacyScrubber` ahead of APM/HTTP request loggers so raw prompts never reach Datadog, Splunk, or S3.
- **Order patterns high-to-low specificity:** Match JWTs and prefixed API keys (`sk-`, `ghp_`) before generic email/number patterns.
- **Manage HMAC keys in KMS:** Rotate keys on a documented schedule and never hardcode keys in source repositories.
- **Partition semantic caches:** Key caches by `(tenant_id, user_id, prompt_hash)` or disable caching on routes handling PII.
- **Automate cascading deletion:** Tag every primary DB row, vector chunk, and log entry with `user_id` and `created_at` for deterministic TTL and GDPR erasure sweeps.

### Handling Unstructured PII: Regex + NER Defense in Depth

Regular expressions excel at deterministic formats (`sk-...` API keys, JWTs, `XXX-XX-XXXX` SSNs, email addresses) with sub-millisecond latency and near-zero false negatives on exact patterns. However, regexes cannot reliably detect unstructured personal data such as full names (`"Dr. Elena Vance"`), street addresses, or free-text medical conditions.

In regulated environments (GDPR, HIPAA, PCI-DSS), combine both stages:
1. **Stage 1 (Fast Regex Scrubber, ~1–2 ms):** Strip all secrets, tokens, and structured IDs first so credentials never reach even an internal NLP service.
2. **Stage 2 (CPU NER Scrubber, ~15–40 ms):** Run a lightweight named-entity recognizer (e.g., Microsoft Presidio / spaCy) on remaining text for `PERSON`, `LOCATION`, and `PHONE_NUMBER` entities.
3. **Stage 3 (KMS-Keyed HMAC):** Pseudonymize correlatable identifiers (`email`, `user_id`) so telemetry remains debuggable without exposing raw PII.

### Production Telemetry & Audit Signals

| Metric | Meaning | Alert Threshold |
|---|---|---|
| `pii_redacted_total{type}` | Count of redacted emails, SSNs, API keys, JWTs | Sudden spike in `api_key` or `jwt` (developer/user secret paste alert) |
| `outbound_secret_blocked` | Model completion caught echoing a credential | **Any `> 0`** (investigate prompt/RAG source immediately) |
| `retention_purge_lag_hours` | Time since last successful TTL & erasure sweep | `> 24 hours` (compliance SLA breach risk) |
| `erasure_request_tiers_pending` | Remaining records for a deleted `user_id` | Must reach `0` across DB, vector index, and caches within SLA |

### Worked example: Redaction, HMAC pseudonymization, and TTL purge

Suppose a user sends:
`"User alice@example.com (SSN 123-45-6789) sent key sk-AbCdEf1234567890XyZ."`

1. **Email → HMAC-SHA256 pseudonym:** Using a KMS-managed key, `alice@example.com` becomes `[EMAIL:usr_7b959531b2]`. The same email always maps to `usr_7b959531b2` for session analytics, but an attacker reading logs cannot invert the HMAC without the secret key.
2. **SSN → Irreversible redaction:** `123-45-6789` becomes `[SSN_REDACTED]`.
3. **API key → Irreversible redaction:** `sk-AbCdEf...` becomes `[API_KEY_REDACTED]`.
4. **Retention sweep (`ttl_days=30`):** On `2026-06-01`, records older than `2026-05-02` (`r1` from `2026-04-01`) are purged, leaving `['r2', 'r3']`.

---

## Build it step by step

Let's implement a multi-component pure-Python privacy layer (`PrivacyScrubber`, `StorageRecord`, `RetentionManager`) supporting irreversible redaction for SSNs/API keys/JWTs, keyed HMAC-SHA256 pseudonymization for emails, structured JSON logging, and multi-tier TTL + GDPR erasure sweeps—with unit tests verifying edge cases.

### Step 1: Implement the scrubber, retention manager, and unit tests

Run `lesson04_pii_redaction.py` (Python 3 stdlib `dataclasses`, `datetime`, `hashlib`, `hmac`, `json`, `re`):

```python
"""Lesson 04: Multi-component PII/Secret Scrubber, HMAC Pseudonymizer, Safe Logger, and TTL Retention Sweeper."""
import hashlib
import hmac
import json
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone

EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
SSN_RE = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
API_KEY_RE = re.compile(r"\b(?:sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,})\b")
JWT_RE = re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b")


@dataclass
class PrivacyScrubber:
    hmac_key: bytes

    def pseudonymize(self, value: str) -> str:
        normalized = value.strip().lower().encode("utf-8")
        digest = hmac.new(self.hmac_key, normalized, hashlib.sha256).hexdigest()[:10]
        return f"usr_{digest}"

    def scrub(self, text: str) -> tuple[str, dict[str, int]]:
        counts = {"email": 0, "ssn": 0, "api_key": 0, "jwt": 0}

        def sub_email(m: re.Match[str]) -> str:
            counts["email"] += 1
            return f"[EMAIL:{self.pseudonymize(m.group(0))}]"

        def sub_ssn(m: re.Match[str]) -> str:
            counts["ssn"] += 1
            return "[SSN_REDACTED]"

        def sub_key(m: re.Match[str]) -> str:
            counts["api_key"] += 1
            return "[API_KEY_REDACTED]"

        def sub_jwt(m: re.Match[str]) -> str:
            counts["jwt"] += 1
            return "[JWT_REDACTED]"

        out = JWT_RE.sub(sub_jwt, text)
        out = API_KEY_RE.sub(sub_key, out)
        out = SSN_RE.sub(sub_ssn, out)
        out = EMAIL_RE.sub(sub_email, out)
        return out, counts


@dataclass
class StorageRecord:
    record_id: str
    user_id: str
    tier: str  # "primary_db" | "vector_index" | "audit_log"
    created_at: datetime
    payload: str


@dataclass
class RetentionManager:
    records: list[StorageRecord] = field(default_factory=list)

    def purge_expired(self, now: datetime, ttl_days: int = 30) -> int:
        cutoff = now - timedelta(days=ttl_days)
        before = len(self.records)
        self.records = [r for r in self.records if r.created_at >= cutoff]
        return before - len(self.records)

    def delete_user_erasure(self, user_id: str) -> dict[str, int]:
        removed_by_tier = {"primary_db": 0, "vector_index": 0, "audit_log": 0}
        kept: list[StorageRecord] = []
        for r in self.records:
            if r.user_id == user_id:
                removed_by_tier[r.tier] = removed_by_tier.get(r.tier, 0) + 1
            else:
                kept.append(r)
        self.records = kept
        return removed_by_tier


def run_tests() -> None:
    scrubber = PrivacyScrubber(hmac_key=b"kms-managed-key-v1")
    raw = (
        "User Alice@Example.com (SSN 123-45-6789) pasted key sk-AbCdEf1234567890XyZ "
        "and token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3OCJ9.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c."
    )
    scrubbed, counts = scrubber.scrub(raw)
    assert "Alice@Example.com" not in scrubbed
    assert "123-45-6789" not in scrubbed
    assert "sk-AbCdEf1234567890XyZ" not in scrubbed
    assert "eyJhbGciOiJIUzI1NiJ9" not in scrubbed
    assert counts == {"email": 1, "ssn": 1, "api_key": 1, "jwt": 1}

    # Case-insensitive email pseudonymization stability
    p1 = scrubber.pseudonymize("Alice@Example.com")
    p2 = scrubber.pseudonymize("alice@example.com")
    assert p1 == p2 and p1.startswith("usr_")

    # Different KMS key produces different pseudonym (prevents rainbow tables)
    other = PrivacyScrubber(hmac_key=b"different-key")
    assert other.pseudonymize("alice@example.com") != p1

    # Retention + GDPR erasure across all 3 tiers
    now = datetime(2026, 6, 1, tzinfo=timezone.utc)
    mgr = RetentionManager([
        StorageRecord("r1", "u1", "primary_db", datetime(2026, 4, 1, tzinfo=timezone.utc), "old"),
        StorageRecord("r2", "u1", "vector_index", datetime(2026, 5, 20, tzinfo=timezone.utc), "vec"),
        StorageRecord("r3", "u1", "audit_log", datetime(2026, 5, 25, tzinfo=timezone.utc), "log"),
        StorageRecord("r4", "u2", "primary_db", datetime(2026, 5, 29, tzinfo=timezone.utc), "keep"),
    ])
    assert mgr.purge_expired(now, ttl_days=30) == 1
    erased = mgr.delete_user_erasure("u1")
    assert erased == {"primary_db": 0, "vector_index": 1, "audit_log": 1}
    assert [r.record_id for r in mgr.records] == ["r4"]


def main() -> None:
    run_tests()
    scrubber = PrivacyScrubber(hmac_key=b"kms-managed-key-v1")
    raw = "User alice@example.com (SSN 123-45-6789) sent key sk-AbCdEf1234567890XyZ."
    scrubbed, counts = scrubber.scrub(raw)
    print("Scrubbed log:", json.dumps({"event": "prompt_received", "text": scrubbed, "redacted": counts}))
    print("All unit tests passed.")


if __name__ == "__main__":
    main()
```

Observed output:

```text
Scrubbed log: {"event": "prompt_received", "text": "User [EMAIL:usr_4134dc552e] (SSN [SSN_REDACTED]) sent key [API_KEY_REDACTED].", "redacted": {"email": 1, "ssn": 1, "api_key": 1, "jwt": 0}}
All unit tests passed.
```

---

## Common mistakes and debugging

- **Using plain SHA-256 without a secret key for pseudonymization:** An unsalted `sha256(email)` can be reversed via a rainbow table of known emails. *Fix:* Use keyed `hmac.new(secret_key, ...)` with a KMS-managed key and normalize case/whitespace before hashing.
- **Relying on regex alone for unstructured PII:** Regexes catch structured tokens (SSNs, emails, `sk-` keys, JWTs) well, but miss free-text names or addresses. *Fix:* Pair regexes with an NER detector (e.g., Presidio) when handling unstructured customer text.
- **Logging before scrubbing in HTTP middleware:** Framework request loggers often capture raw request bodies *before* the LLM handler runs. *Fix:* Place the scrubber at the edge middleware or disable body logging in APM agents.
- **Forgetting vector stores during GDPR deletion:** Deleting a user from PostgreSQL while leaving their support-ticket embeddings in Pinecone/pgvector violates deletion guarantees. *Fix:* Tag every chunk with `user_id` and run cascading deletion across primary DB, vector index, and caches.
- **Semantic caching across users:** Caching `(prompt_embedding -> response)` globally can serve User A's private answer to User B. *Fix:* Partition caches by `tenant_id` and `user_id` (or disable caching for authenticated routes).

---

## Interview practice

<details>
<summary><strong>1. When should you use irreversible redaction vs. keyed HMAC pseudonymization?</strong></summary>

Use irreversible redaction (`[SSN_REDACTED]`, `[API_KEY_REDACTED]`) for secrets and high-sensitivity identifiers that should never be correlated. Use keyed HMAC pseudonymization when you need consistent correlation across events (e.g., counting unique users or debugging a session) without storing raw PII.
</details>

<details>
<summary><strong>2. Why is an unsalted SHA-256 hash insufficient for anonymizing emails or phone numbers?</strong></summary>

Emails and phone numbers have small, enumerable input spaces; an attacker can precompute SHA-256 hashes of candidate emails and reverse them instantly. Keyed HMAC prevents precomputation without the secret key.
</details>

<details>
<summary><strong>3. What happens if a user requests data deletion under GDPR in a RAG application?</strong></summary>

You must delete their records from the primary database, purge all associated chunks and embeddings from the vector index by `user_id`, invalidate any per-user caches, and ensure logs either exclude raw PII or age out within your documented TTL.
</details>

<details>
<summary><strong>4. Why does Zero Data Retention (ZDR) with an LLM vendor not eliminate the need for local PII scrubbing?</strong></summary>

ZDR stops the vendor from storing or training on prompts, but unredacted secrets/PII still cross the network boundary and can leak into your own application logs, APM traces, or model responses.
</details>

<details>
<summary><strong>5. How can training or fine-tuning data memorization cause LLM02 leakage, and how do you prevent it?</strong></summary>

Models fine-tuned on unredacted customer transcripts can memorize and regurgitate rare sequences (SSNs, API keys, addresses) under targeted prompting. Prevent it by deduplicating and scrubbing PII *before* fine-tuning, keeping private tenant data in ACL-gated RAG rather than model weights, and running memorization probes before release.
</details>

<details>
<summary><strong>6. What is the difference between reversible tokenization (vaulting) and irreversible redaction?</strong></summary>

Vaulting replaces `alice@example.com` with a surrogate token `<EMAIL_1>` stored in a short-lived, encrypted lookup table so the original value can be restored when formatting the final response to the authorized user. Irreversible redaction (`[SSN_REDACTED]`) destroys the original value permanently and is preferred for secrets and regulated identifiers that downstream models never need to see.
</details>

<details>
<summary><strong>7. Why should you test PII scrubbing order (e.g., JWTs and API keys before emails)?</strong></summary>

Complex tokens or custom identifiers can contain substrings that partially match simpler patterns. Ordering high-specificity patterns (JWTs, prefixed API keys) before general patterns prevents partial redaction that could leave sensitive token fragments intact.
</details>

---

> [!cheatsheet] Data Privacy & PII — Quick Reference
> ### 1. Scrubbing Pipeline
> - **Secrets (`sk-`, JWTs, passwords):** Irreversible redaction before LLM call and before logging.
> - **Structured PII (SSN, CC):** Irreversible redaction or tokenization.
> - **Correlatable IDs (email, user_id):** Keyed `HMAC-SHA256` pseudonymization.
>
> ### 2. Logging & Lifecycle
> - Never log raw prompts/completions in production; log scrubbed text + redaction counts.
> - Partition semantic caches by `tenant_id` and `user_id`.
> - Enforce automated TTL deletion across DBs, vector indexes, and log stores.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Data Privacy and Sensitive Information Quiz](/practice/quiz/genai-23-04-data-privacy-and-sensitive-information/).

<details>
<summary><strong>1. Why did `lesson04_pii_redaction.py` use `hmac.new(SECRET_KEY, ...)` instead of `hashlib.sha256(...)` for emails?</strong></summary>

Without a secret key, anyone with the log can hash candidate emails and match them (dictionary/rainbow attack). HMAC requires the secret key.
</details>

<details>
<summary><strong>2. What should a production LLM telemetry log record instead of the raw prompt?</strong></summary>

Scrubbed/redacted text (or hashes), redaction counts, latency, token counts, and request IDs.
</details>

<details>
<summary><strong>3. Why is a global semantic cache dangerous in a multi-user LLM app?</strong></summary>

A semantically similar query from User B could hit User A's cached response and leak private context.
</details>

<details>
<summary><strong>4. Which storage layers must a "right to erasure" deletion job cover in a RAG system?</strong></summary>

Primary relational/document databases, vector store chunks/embeddings, caches, and any PII-bearing log archives.
</details>

<details>
<summary><strong>5. True or False: Signing a Zero Data Retention (ZDR) agreement with an LLM provider means you no longer need to scrub API keys from prompts.</strong></summary>

False. Secrets can still leak into your own observability logs, error traces, or be echoed back in the model's completion.
</details>

<details>
<summary><strong>6. In `apply_retention`, what happened to record `r1` (`2026-04-01`) when `now` was `2026-06-01` and `ttl_days=30`?</strong></summary>

It was older than the 30-day cutoff (`2026-05-02`) and was purged (`purged=1`).
</details>

---

## References

- [OWASP LLM02: Sensitive Information Disclosure](https://genai.owasp.org/llmrisk/llm02-sensitive-information-disclosure/) — preventing PII, credential, and proprietary data leakage.
- [NIST SP 800-122: Guide to Protecting the Confidentiality of PII](https://csrc.nist.gov/pubs/sp/800/122/final) — data minimization, anonymization, and retention principles.
- [Python `hmac` Documentation](https://docs.python.org/3/library/hmac.html) — keyed-hashing for pseudonymization.

---

## Summary

Protecting privacy in an LLM application requires minimizing what leaves your boundary, scrubbing secrets and PII before both inference and logging, using keyed HMAC pseudonymization when correlation is needed, and automating TTL deletion across every database, cache, and vector index.

---

Previous: [Securing Tools and Agents](../03-securing-tools-and-agents/README.md) · Next: [Supply Chain: Models, Packages and Data](../05-supply-chain-models-packages-and-data/README.md) · Track overview: [Track: AI Security and Governance](../README.md)
