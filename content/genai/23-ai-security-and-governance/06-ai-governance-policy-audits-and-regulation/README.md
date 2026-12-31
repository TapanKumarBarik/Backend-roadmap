# AI Governance: Policy, Audits and Regulation

**Track 23: AI Security and Governance · Lesson 7 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **An AI policy turns abstract principles into engineering gates.** It defines approved models, prohibited data classes, human-oversight rules, and release sign-off criteria before a system ships.
> 2. **Audits require tamper-evident records, not ad-hoc screenshots.** Every model deployment, prompt/policy change, and high-risk decision needs an immutable trail linking `actor`, `action`, `model_id`, and `prev_hash`.
> 3. **Regulations classify AI by *use-case risk*, not just model size.** Under the EU AI Act, a small classifier used for hiring or credit scoring is High-Risk, while a large chatbot for FAQ support is Limited-Risk.
> 4. **NIST AI RMF structures governance into four continuous functions.** *Govern, Map, Measure, Manage* gives engineering teams a vendor-neutral lifecycle that maps cleanly onto major regulations.
> 5. **Always verify current regulatory effective dates from official portals.** AI rules evolve on phased timelines; your compliance process must link to primary government texts rather than stale blog summaries.

> [!key]
> Governance is operationalized engineering: classify each use case by risk tier, enforce release gates via policy, and maintain tamper-evident audit logs linking every decision to an exact model and version.

<!-- play: genai-agent-guards -->

---

## Why this matters

Technical controls (prompt fencing, ACLs, tool gates) stop individual exploits, but organizations still fail audits—or face regulatory fines—when they cannot answer basic governance questions:
- *Which model version and system prompt produced this customer-facing decision last Tuesday?*
- *Who approved deploying this hiring/credit model, and what bias/red-team evaluations passed?*
- *Are employees pasting confidential source code into unapproved shadow-AI tools?*

AI governance connects engineering reality to legal and organizational accountability.

---

## How it works

### 1. What an organizational AI policy contains

A practical internal AI policy covers five concrete areas:
1. **Approved models & vendors:** Which hosted APIs (with ZDR) and self-hosted weights are cleared for use.
2. **Data classification rules:** Which data tiers (Public, Internal, Confidential, Regulated/PII) may enter prompts, RAG indexes, or fine-tuning jobs.
3. **Risk tiering & human oversight:** When a human must review or approve outputs (e.g., medical, hiring, financial decisions).
4. **Incident response & disclosure:** How AI security incidents, hallucinations, or leaks are reported, and when users must be notified they are interacting with AI.
5. **Release & audit requirements:** Required evals, red-team sign-off, and retention of deployment/decision logs.

### 2. Risk-based regulation & tamper-evident audit trails

```mermaid
flowchart LR
    UC["AI Use Case"] --> CLF["Risk Classifier (Unacceptable / High / Limited / Minimal)"]
    CLF -->|"High Risk"| GATE["Conformity, Bias Eval & Human Oversight"]
    CLF -->|"Limited Risk"| DISC["Transparency Disclosure"]
    GATE --> LOG["Hash-Chained Audit Log (seq, actor, action, model_id, prev_hash)"]
    DISC --> LOG
```

In a hash-chained audit log, each entry $E_n$ hashes its payload together with $E_{n-1}$'s hash (`prev_hash`). If anyone alters entry `seq=2` after the fact (e.g., changing `"policy_eval"` to `"bypass_eval"`), `verify()` immediately detects a `hash mismatch at seq=2`.

### 3. Finding the current rules

Do not rely on static summaries for legal deadlines. Check primary sources directly:
- **EU AI Act:** Official Journal of the European Union (`eur-lex.europa.eu`) and European Commission AI Office updates.
- **US / Global Standards:** NIST AI Risk Management Framework (`nist.gov/itl/ai-risk-management-framework`) and ISO/IEC 42001 (AI Management System).
- **Privacy & Sector Rules:** GDPR (`gdpr-info.eu` / EDPB guidance) and sector regulators (e.g., HIPAA, FINRA, FDA SaMD).

---

## Build it step by step

Let's implement a pure-Python risk-tier classifier and a tamper-evident hash-chained audit log, then demonstrate detecting a post-hoc log modification.

### Step 1: Classify use cases and verify audit-chain integrity

Run `lesson06_governance_audit.py` (Python 3 stdlib `hashlib`, `json`):

```python
"""Lesson 06: AI risk classification and tamper-evident hash-chained audit log."""
import hashlib
import json

def classify_risk(use_case: dict) -> str:
    if use_case.get("subliminal_manipulation") or use_case.get("social_scoring"):
        return "UNACCEPTABLE (Prohibited)"
    if use_case.get("domain") in {"hiring", "credit", "medical_triage", "biometrics"}:
        return "HIGH_RISK (Conformity + Human Oversight + Logging)"
    if use_case.get("user_facing_chatbot") or use_case.get("synthetic_media"):
        return "LIMITED_RISK (Transparency Disclosure)"
    return "MINIMAL_RISK"

class AuditChain:
    def __init__(self) -> None:
        self.entries: list[dict] = []

    def append(self, actor: str, action: str, model_id: str) -> dict:
        prev_hash = self.entries[-1]["hash"] if self.entries else "0" * 64
        payload = {"seq": len(self.entries) + 1, "actor": actor, "action": action, "model_id": model_id, "prev_hash": prev_hash}
        digest = hashlib.sha256(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()
        entry = {**payload, "hash": digest}
        self.entries.append(entry)
        return entry

    def verify(self) -> tuple[bool, str]:
        expected_prev = "0" * 64
        for e in self.entries:
            if e["prev_hash"] != expected_prev:
                return False, f"broken link at seq={e['seq']}"
            payload = {k: e[k] for k in ("seq", "actor", "action", "model_id", "prev_hash")}
            digest = hashlib.sha256(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()
            if digest != e["hash"]:
                return False, f"hash mismatch at seq={e['seq']}"
            expected_prev = e["hash"]
        return True, f"verified {len(self.entries)} entries"

def main() -> None:
    cases = [
        ("HR Resume Screener", {"domain": "hiring", "user_facing_chatbot": False}),
        ("Support FAQ Bot", {"domain": "support", "user_facing_chatbot": True}),
        ("Citizen Social Score", {"social_scoring": True}),
    ]
    for name, meta in cases:
        print(f"Use case: {name:<22} -> {classify_risk(meta)}")

    chain = AuditChain()
    chain.append("alice", "deploy_model", "llama-3.1-8b@sha256:abc")
    chain.append("system", "policy_eval", "llama-3.1-8b@sha256:abc")
    chain.append("bob", "approve_release", "llama-3.1-8b@sha256:abc")
    print("\nAudit chain before tampering:", chain.verify())
    chain.entries[1]["action"] = "bypass_eval"
    print("Audit chain after tampering: ", chain.verify())

if __name__ == "__main__":
    main()
```

Observed output:

```text
Use case: HR Resume Screener     -> HIGH_RISK (Conformity + Human Oversight + Logging)
Use case: Support FAQ Bot        -> LIMITED_RISK (Transparency Disclosure)
Use case: Citizen Social Score   -> UNACCEPTABLE (Prohibited)

Audit chain before tampering: (True, 'verified 3 entries')
Audit chain after tampering:  (False, 'hash mismatch at seq=2')
```

---

## Common mistakes and debugging

- **Writing a 40-page AI policy nobody reads:** Keep the engineering policy actionable—an explicit table of allowed models, data tiers, and required CI/CD gates.
- **Mutable audit logs in a writable database:** If an admin or compromised service can `UPDATE` audit rows silently, the log is not audit-grade. Write append-only logs to WORM storage (e.g., S3 Object Lock) or hash-chain entries with periodic external anchoring.
- **Missing model/prompt versioning in logs:** Logging `"model_used": "gpt-4"` is useless six months later; log the exact pinned model snapshot, system prompt hash, and retrieval index version.
- **Treating compliance as a one-time checkbox:** Model drift, new RAG data sources, and vendor model updates mean risk assessments must re-run on every major change.

---

## Interview practice

<details>
<summary><strong>1. What are the four functions of the NIST AI Risk Management Framework (AI RMF)?</strong></summary>

**Govern** (policies, roles, accountability), **Map** (context, stakeholders, risks), **Measure** (evaluations, metrics, red-teaming), and **Manage** (mitigations, monitoring, incident response).
</details>

<details>
<summary><strong>2. How does the EU AI Act determine whether an AI system is High-Risk vs. Limited-Risk?</strong></summary>

By its **intended use case and domain** (e.g., hiring, creditworthiness, biometrics, medical triage are High-Risk; user-facing chatbots and synthetic media carry Limited-Risk transparency obligations), regardless of whether the model is a small classifier or a large LLM.
</details>

<details>
<summary><strong>3. What makes an audit log "tamper-evident"?</strong></summary>

Each entry includes a cryptographic hash of the previous entry (`prev_hash`) and its own canonicalized payload (`json.dumps(..., sort_keys=True)`). Any retrospective edit breaks the hash chain and is detected on verification.
</details>

<details>
<summary><strong>4. What fields should every production AI governance audit record include?</strong></summary>

Sequence/timestamp, actor identity, action/decision, exact pinned model ID and prompt/policy version, input/output hashes (not raw PII), and `prev_hash`.
</details>

---

> [!cheatsheet] AI Governance — Quick Reference
> ### 1. Core Policy & Frameworks
> - **NIST AI RMF:** Govern → Map → Measure → Manage.
> - **EU AI Act Tiers:** Unacceptable (banned) → High-Risk (conformity + HITL + logging) → Limited-Risk (disclosure) → Minimal-Risk.
> - **Internal Policy:** Approved models, data classification matrix, HITL rules, incident response.
>
> ### 2. Audit Readiness
> - Pin exact `model_id@sha256` and prompt version on every record.
> - Use append-only / hash-chained logs (`prev_hash` → `hash`) without raw PII.
> - Verify current regulatory dates from official portals (`eur-lex.europa.eu`, `nist.gov`).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question AI Governance Quiz](/practice/quiz/genai-23-06-ai-governance-policy-audits-and-regulation/).

<details>
<summary><strong>1. In `lesson06_governance_audit.py`, why was the HR Resume Screener classified as `HIGH_RISK`?</strong></summary>

Because `hiring` is a high-stakes domain affecting employment decisions, triggering conformity, human-oversight, and logging requirements.
</details>

<details>
<summary><strong>2. What did `chain.verify()` return after modifying `chain.entries[1]["action"]`?</strong></summary>

`(False, 'hash mismatch at seq=2')`, because the recomputed SHA-256 no longer matched the stored entry hash.
</details>

<details>
<summary><strong>3. What obligation typically applies to a `LIMITED_RISK` user-facing chatbot?</strong></summary>

Transparency disclosure: informing the user that they are interacting with an AI system.
</details>

<details>
<summary><strong>4. Why should audit logs use `json.dumps(payload, sort_keys=True)` before hashing?</strong></summary>

Deterministic key ordering ensures the same dictionary always produces the exact same byte sequence and SHA-256 hash.
</details>

<details>
<summary><strong>5. True or False: Under risk-based AI regulation, a small logistic regression model used for credit scoring is always Minimal-Risk.</strong></summary>

False. Risk tiering is driven by the decision's impact and domain (credit scoring is High-Risk), not parameter count.
</details>

<details>
<summary><strong>6. Where should you look to verify current legal effective dates for the EU AI Act?</strong></summary>

Primary official publications such as the Official Journal of the European Union (`eur-lex.europa.eu`) and European Commission AI Office pages.
</details>

---

## References

- [NIST AI Risk Management Framework (AI RMF 1.0)](https://www.nist.gov/itl/ai-risk-management-framework) — Govern, Map, Measure, Manage framework.
- [EUR-Lex: EU Artificial Intelligence Act (Regulation (EU) 2024/1689)](https://eur-lex.europa.eu/eli/reg/2024/1689/oj) — official legal text and risk-tier definitions.
- [OWASP Top 10 for LLM Applications — Governance & Risk](https://genai.owasp.org/llm-top-10/) — aligning technical controls with governance.

---

## Summary

AI governance translates legal and organizational expectations into concrete engineering gates: classify use cases by risk tier, enforce an internal AI policy for models and data, verify current rules from primary regulatory texts, and record every release and high-risk action in a tamper-evident audit chain.

---

Previous: [Supply Chain: Models, Packages and Data](../05-supply-chain-models-packages-and-data/README.md) · Next: [Capstone: Red-Team an LLM Application](../07-capstone-red-team-an-llm-application/README.md) · Track overview: [Track: AI Security and Governance](../README.md)
