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

### Worked example: Redaction, HMAC pseudonymization, and TTL purge

Suppose a user sends:
`"User alice@example.com (SSN 123-45-6789) sent key sk-AbCdEf1234567890XyZ."`

1. **Email → HMAC-SHA256 pseudonym:** Using a KMS-managed key, `alice@example.com` becomes `[EMAIL:usr_7b959531b2]`. The same email always maps to `usr_7b959531b2` for session analytics, but an attacker reading logs cannot invert the HMAC without the secret key.
2. **SSN → Irreversible redaction:** `123-45-6789` becomes `[SSN_REDACTED]`.
3. **API key → Irreversible redaction:** `sk-AbCdEf...` becomes `[API_KEY_REDACTED]`.
4. **Retention sweep (`ttl_days=30`):** On `2026-06-01`, records older than `2026-05-02` (`r1` from `2026-04-01`) are purged, leaving `['r2', 'r3']`.

---

## Build it step by step

Let's implement a pure-Python PII/secret scrubber with keyed HMAC pseudonymization, safe JSON logging, and a TTL retention sweeper.

### Step 1: Scrubbing, safe logging, and retention enforcement

Run `lesson04_pii_redaction.py` (Python 3 stdlib `hashlib`, `hmac`, `json`, `re`, `datetime`):

```python
"""Lesson 04: PII redaction, HMAC pseudonymization, safe logging, and retention."""
import hashlib
import hmac
import json
import re
from datetime import datetime, timedelta, timezone

SECRET_KEY = b"demo-hmac-key-rotate-via-kms"
EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
SSN_RE = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
API_KEY_RE = re.compile(r"\bsk-[A-Za-z0-9]{16,}\b")

def pseudonymize(value: str) -> str:
    digest = hmac.new(SECRET_KEY, value.encode("utf-8"), hashlib.sha256).hexdigest()[:10]
    return f"usr_{digest}"

def scrub_text(text: str) -> tuple[str, dict[str, int]]:
    counts = {"email": 0, "ssn": 0, "api_key": 0}
    def sub_email(m: re.Match) -> str:
        counts["email"] += 1
        return f"[EMAIL:{pseudonymize(m.group(0))}]"
    def sub_ssn(m: re.Match) -> str:
        counts["ssn"] += 1
        return "[SSN_REDACTED]"
    def sub_key(m: re.Match) -> str:
        counts["api_key"] += 1
        return "[API_KEY_REDACTED]"
    out = EMAIL_RE.sub(sub_email, text)
    out = SSN_RE.sub(sub_ssn, out)
    out = API_KEY_RE.sub(sub_key, out)
    return out, counts

def apply_retention(records: list[dict], now: datetime, ttl_days: int = 30) -> tuple[list[dict], int]:
    cutoff = now - timedelta(days=ttl_days)
    kept = [r for r in records if datetime.fromisoformat(r["ts"]) >= cutoff]
    return kept, len(records) - len(kept)

def main() -> None:
    raw = "User alice@example.com (SSN 123-45-6789) sent key sk-AbCdEf1234567890XyZ."
    scrubbed, counts = scrub_text(raw)
    print("Scrubbed log:", json.dumps({"event": "prompt_received", "text": scrubbed, "redacted": counts}))

    now = datetime(2026, 6, 1, tzinfo=timezone.utc)
    records = [
        {"id": "r1", "ts": "2026-04-01T00:00:00+00:00"},
        {"id": "r2", "ts": "2026-05-20T00:00:00+00:00"},
        {"id": "r3", "ts": "2026-05-31T12:00:00+00:00"},
    ]
    kept, purged = apply_retention(records, now, ttl_days=30)
    print(f"Retention (30d): kept={[r['id'] for r in kept]}, purged={purged}")

if __name__ == "__main__":
    main()
```

Observed output:

```text
Scrubbed log: {"event": "prompt_received", "text": "User [EMAIL:usr_7b959531b2] (SSN [SSN_REDACTED]) sent key [API_KEY_REDACTED].", "redacted": {"email": 1, "ssn": 1, "api_key": 1}}
Retention (30d): kept=['r2', 'r3'], purged=1
```

---

## Common mistakes and debugging

- **Using plain SHA-256 without a secret key for pseudonymization:** An unsalted `sha256(email)` can be reversed via a rainbow table of known emails. Always use keyed `hmac.new(secret_key, ...)` with a KMS-managed key.
- **Relying on regex alone for unstructured PII:** Regexes catch structured tokens (SSNs, emails, `sk-` keys) well, but miss free-text names or addresses. Pair regexes with an NER detector (e.g., Presidio) when handling unstructured customer text.
- **Forgetting vector stores during GDPR deletion:** Deleting a user from PostgreSQL while leaving their support-ticket embeddings in Pinecone/pgvector violates deletion guarantees. Tag every chunk with `user_id` so deletion cascades cleanly.
- **Semantic caching across users:** Caching `(prompt_embedding -> response)` globally can serve User A's private answer to User B. Partition caches by `tenant_id` and `user_id` (or disable caching for authenticated routes).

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
