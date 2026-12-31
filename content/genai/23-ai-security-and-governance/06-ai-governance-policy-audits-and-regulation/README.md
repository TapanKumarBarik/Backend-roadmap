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

### Audit-Chain Verification & Release-Gate Sequence

Governance becomes enforceable when CI/CD blocks unapproved releases and every state transition is appended to a hash-chained log:

```mermaid
sequenceDiagram
    autonumber
    participant Team as ML Engineering Team
    participant Gate as Governance Release Gate
    participant Chain as Hash-Chained Audit Log
    participant WORM as Immutable WORM Archive

    Team->>Gate: Submit release (UseCase=HR Screener, artifacts={conformity_eval})
    Gate->>Gate: Classify risk -> HIGH_RISK (requires 4 artifacts)
    Gate-->>Team: BLOCKED: missing (bias_report, hitl_plan, red_team_signoff)
    Team->>Gate: Resubmit with all 4 signed artifacts
    Gate->>Chain: Append entry (seq, actor, action, model_id@sha256, prev_hash)
    Chain->>WORM: Replicate signed checkpoint hash
    Gate-->>Team: APPROVED for production deployment
```

### Governance Frameworks & Control Matrix

| Framework / Control | Scope | Enforcement Mechanism | Audit Evidence Produced | Primary Limitation |
|---|---|---|---|---|
| **NIST AI RMF 1.0** | Voluntary lifecycle (Govern, Map, Measure, Manage) | Internal engineering checklists & review gates | Risk register, eval metrics, incident runbooks | Non-prescriptive (no fixed legal penalties) |
| **EU AI Act (Reg. 2024/1689)** | Risk-tiered market regulation (Unacceptable → Minimal) | Mandatory conformity assessment, HITL, logging for High-Risk | Technical documentation, bias/accuracy logs, CE marking | Phased effective dates; verify on `eur-lex.europa.eu` |
| **ISO/IEC 42001** | Certifiable AI Management System (AIMS) | Periodic external audits against documented controls | Policy docs, training records, corrective-action logs | Process-heavy if not automated in CI/CD |
| **Hash-Chained Audit Log** | Model deployments, prompt edits, high-risk decisions | `SHA-256(canonical_payload + prev_hash)` | Tamper-evident sequence verifiable offline | Needs external WORM/anchor to stop full-history rewrite |
| **Shadow-AI Gateway / DLP** | Employee usage of unapproved external LLM endpoints | Network egress proxy + corporate SSO + ZDR allowlist | Blocked egress logs, approved-tool usage metrics | Cannot stop personal-device copy-paste without endpoint DLP |

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical): The Unaudited Hiring-Model Update**
>
> **Assumptions:** An HR tech company runs an automated resume-screening LLM workflow classified as `HIGH_RISK`. Engineers update the system prompt and swap the underlying model from `model-v1` to `model-v2` directly via a production environment variable to fix a formatting bug, bypassing CI/CD. Their audit log is a mutable PostgreSQL table where rows only store `(timestamp, user_id, summary_text)` without `model_id`, `policy_version`, or a hash chain.
>
> **Failure:** Three months later, an external compliance audit asks which model version and bias evaluation governed candidate rejections in Q2. Because the mutable log has no `model_id@sha256` or prompt version—and an engineer accidentally ran a cleanup `DELETE` on old rows—the company cannot reconstruct the decision lineage or prove human-oversight sign-off.
>
> **Root Cause:** (1) No deterministic release gate enforcing `bias_report` + `red_team_signoff` before production rollout, (2) mutable database logging without cryptographic chaining or WORM retention, and (3) missing `model_id@sha256` and `policy_version` fields on audit events.
>
> **Remediation:** Block production deployments in CI/CD via a `ReleaseGateDecision` check requiring all `HIGH_RISK` artifacts, log every deployment and decision with pinned `model_id@sha256` + `policy_version`, and write records to an append-only hash-chained audit store replicated to WORM storage.

In a hash-chained audit log, each entry $E_n$ hashes its payload together with $E_{n-1}$'s hash (`prev_hash`). If anyone alters entry `seq=2` after the fact (e.g., changing `"policy_eval"` to `"bypass_eval"`), `verify()` immediately detects a `hash mismatch at seq=2`.

### 4. Mapping NIST AI RMF to Engineering Controls

The NIST AI Risk Management Framework organizes governance into four continuous functions that map directly onto software delivery:

| NIST Function | Core Question | Concrete Engineering Artifact |
|---|---|---|
| **Govern** | Who is accountable and what rules apply? | Approved-model list, data classification matrix, incident escalation owner |
| **Map** | What is the use case, who is affected, and what can fail? | Threat model (`B1`–`B5`), EU AI Act risk tier (`HIGH_RISK` vs. `LIMITED_RISK`) |
| **Measure** | How do we test safety, bias, and security? | Automated eval suite, bias/fairness report, red-team ASR & FPR metrics |
| **Manage** | How do we enforce gates and monitor production? | CI `ReleaseGateDecision`, hash-chained `AuditChain` in WORM storage, drift alerts |

### Production Hardening Checklist

- **Version everything in the audit record:** Log `model_id@sha256`, `policy_version`, `retriever_index_version`, and `actor` on every deployment and high-risk decision.
- **Anchor hash chains externally:** Replicate the latest `AuditChain` hash periodically to immutable WORM storage (e.g., S3 Object Lock) so even a compromised DB admin cannot rewrite history.
- **Gate releases in CI/CD:** Block production promotion unless all risk-tier artifacts (`conformity_eval`, `bias_report`, `hitl_plan`, `red_team_signoff`) are present and signed.
- **Exclude raw PII from audit logs:** Store HMAC pseudonyms or content hashes instead of raw user prompts.

### 5. Operationalizing Governance in CI/CD & Production

Governance fails when it lives in a quarterly slide deck rather than in the deployment pipeline. To make compliance automatic and auditable:

1. **Declarative use-case manifests:** Require every AI service repo to check in an `ai-manifest.json` declaring `domain`, `user_facing_chatbot`, `data_classification`, and `approved_model_id`.
2. **Automated release gates:** On every release tag, CI runs `evaluate_release_gate(manifest, signed_artifacts)` and blocks deployment if a `HIGH_RISK` system lacks `conformity_eval`, `bias_report`, `hitl_plan`, or `red_team_signoff`.
3. **Immutable audit-chain anchoring:** Every gate decision, model swap, and policy update appends an entry to `AuditChain`, and a daily job writes the chain tip hash to WORM storage (e.g., S3 Object Lock) so retrospective edits are mathematically impossible to hide.

### Production Telemetry & Governance KPIs

| Metric | Meaning | Target / Alert |
|---|---|---|
| `release_gate_blocked_total` | Deployments stopped due to missing governance artifacts | Track by team to spot process friction |
| `audit_chain_verify_status` | Periodic offline verification of `AuditChain.verify()` | Must remain `True`; any `False` pages security immediately |
| `shadow_ai_egress_blocked` | Corporate proxy blocks to unapproved external LLM APIs | Investigate spikes; onboard teams to approved ZDR workspace |

### 3. Finding the current rules

Do not rely on static summaries for legal deadlines. Check primary sources directly:
- **EU AI Act:** Official Journal of the European Union (`eur-lex.europa.eu`) and European Commission AI Office updates.
- **US / Global Standards:** NIST AI Risk Management Framework (`nist.gov/itl/ai-risk-management-framework`) and ISO/IEC 42001 (AI Management System).
- **Privacy & Sector Rules:** GDPR (`gdpr-info.eu` / EDPB guidance) and sector regulators (e.g., HIPAA, FINRA, FDA SaMD).

---

## Build it step by step

Let's implement a multi-component pure-Python governance engine (`UseCase`, `classify_risk`, `evaluate_release_gate`, `AuditChain`) that maps use cases to regulatory risk tiers, enforces required compliance artifacts before release, and verifies a tamper-evident SHA-256 audit chain—with unit tests covering missing artifacts, prohibited use cases, and log tampering.

### Step 1: Implement the risk classifier, release gate, audit chain, and unit tests

Run `lesson06_governance_audit.py` (Python 3 stdlib `dataclasses`, `hashlib`, `json`):

```python
"""Lesson 06: AI Risk-Tier Classifier, Release Gate, and Tamper-Evident Hash-Chained Audit Log."""
import hashlib
import json
from dataclasses import dataclass, field


@dataclass(frozen=True)
class UseCase:
    name: str
    domain: str
    user_facing_chatbot: bool = False
    synthetic_media: bool = False
    social_scoring: bool = False
    subliminal_manipulation: bool = False


def classify_risk(uc: UseCase) -> str:
    if uc.subliminal_manipulation or uc.social_scoring:
        return "UNACCEPTABLE"
    if uc.domain in {"hiring", "credit", "medical_triage", "biometrics"}:
        return "HIGH_RISK"
    if uc.user_facing_chatbot or uc.synthetic_media:
        return "LIMITED_RISK"
    return "MINIMAL_RISK"


@dataclass
class ReleaseGateDecision:
    allowed: bool
    risk_tier: str
    missing_artifacts: tuple[str, ...]


def evaluate_release_gate(uc: UseCase, provided_artifacts: set[str]) -> ReleaseGateDecision:
    tier = classify_risk(uc)
    if tier == "UNACCEPTABLE":
        return ReleaseGateDecision(False, tier, ("prohibited_use_case",))
    required = {
        "HIGH_RISK": {"conformity_eval", "bias_report", "hitl_plan", "red_team_signoff"},
        "LIMITED_RISK": {"transparency_notice", "red_team_signoff"},
        "MINIMAL_RISK": set(),
    }[tier]
    missing = tuple(sorted(required - provided_artifacts))
    return ReleaseGateDecision(len(missing) == 0, tier, missing)


@dataclass
class AuditChain:
    entries: list[dict[str, object]] = field(default_factory=list)

    def append(self, actor: str, action: str, model_id: str, policy_version: str = "v1") -> dict[str, object]:
        prev_hash = str(self.entries[-1]["hash"]) if self.entries else "0" * 64
        payload = {
            "seq": len(self.entries) + 1,
            "actor": actor,
            "action": action,
            "model_id": model_id,
            "policy_version": policy_version,
            "prev_hash": prev_hash,
        }
        digest = hashlib.sha256(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()
        entry = {**payload, "hash": digest}
        self.entries.append(entry)
        return entry

    def verify(self) -> tuple[bool, str]:
        expected_prev = "0" * 64
        for e in self.entries:
            if e["prev_hash"] != expected_prev:
                return False, f"broken link at seq={e['seq']}"
            payload = {k: e[k] for k in ("seq", "actor", "action", "model_id", "policy_version", "prev_hash")}
            digest = hashlib.sha256(json.dumps(payload, sort_keys=True).encode("utf-8")).hexdigest()
            if digest != e["hash"]:
                return False, f"hash mismatch at seq={e['seq']}"
            expected_prev = str(e["hash"])
        return True, f"verified {len(self.entries)} entries"


def run_tests() -> None:
    hr = UseCase("HR Screener", domain="hiring")
    faq = UseCase("Support FAQ", domain="support", user_facing_chatbot=True)
    banned = UseCase("Social Score", domain="public", social_scoring=True)

    assert classify_risk(hr) == "HIGH_RISK"
    assert classify_risk(faq) == "LIMITED_RISK"
    assert classify_risk(banned) == "UNACCEPTABLE"

    # High-risk blocked if bias_report is missing
    gate_fail = evaluate_release_gate(hr, {"conformity_eval", "hitl_plan", "red_team_signoff"})
    assert not gate_fail.allowed and gate_fail.missing_artifacts == ("bias_report",)

    # Unacceptable always blocked
    assert not evaluate_release_gate(banned, {"conformity_eval", "bias_report"}).allowed

    # Audit chain verification + tamper detection
    chain = AuditChain()
    chain.append("alice", "deploy_model", "llama-3.1-8b@sha256:abc")
    chain.append("system", "policy_eval", "llama-3.1-8b@sha256:abc")
    chain.append("bob", "approve_release", "llama-3.1-8b@sha256:abc")
    assert chain.verify() == (True, "verified 3 entries")

    chain.entries[1]["action"] = "bypass_eval"
    ok, msg = chain.verify()
    assert not ok and msg == "hash mismatch at seq=2"


def main() -> None:
    run_tests()
    hr = UseCase("HR Screener", domain="hiring")
    print("HR Screener gate (incomplete):", evaluate_release_gate(hr, {"conformity_eval"}))
    chain = AuditChain()
    chain.append("alice", "deploy_model", "llama-3.1-8b@sha256:abc")
    chain.append("system", "policy_eval", "llama-3.1-8b@sha256:abc")
    print("Audit chain valid:", chain.verify())
    chain.entries[1]["action"] = "bypass_eval"
    print("Audit chain tampered:", chain.verify())
    print("All unit tests passed.")


if __name__ == "__main__":
    main()
```

Observed output:

```text
HR Screener gate (incomplete): ReleaseGateDecision(allowed=False, risk_tier='HIGH_RISK', missing_artifacts=('bias_report', 'hitl_plan', 'red_team_signoff'))
Audit chain valid: (True, 'verified 2 entries')
Audit chain tampered: (False, 'hash mismatch at seq=2')
All unit tests passed.
```

---

## Common mistakes and debugging

- **Writing a 40-page AI policy nobody reads:** Abstract principles cannot be enforced by engineers during a sprint. *Fix:* Publish an actionable policy table specifying approved models, data tiers, and required CI/CD release gates.
- **Mutable audit logs in a writable database:** If an admin or compromised service can `UPDATE` or `DELETE` audit rows silently, the log is not audit-grade. *Fix:* Hash-chain entries (`prev_hash` → `hash`) and replicate checkpoints to append-only WORM storage (e.g., S3 Object Lock).
- **Missing model/prompt versioning in logs:** Logging `"model_used": "gpt-4"` is useless six months later during an investigation. *Fix:* Log the exact pinned `model_id@sha256`, `policy_version`, and retrieval index snapshot.
- **Allowing out-of-band hotfixes that bypass release gates:** Changing a system prompt or model env var directly in production breaks traceability. *Fix:* Store prompts and model pins in version-controlled config deployed exclusively through gated CI/CD pipelines.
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

<details>
<summary><strong>5. Why isn't a local hash chain enough on its own if an attacker gains root access to the log database?</strong></summary>

An attacker with full write access to the database could rewrite *every* entry from `seq=1` onward and recompute a valid chain. To prevent full-history rewrites, periodically anchor the latest chain hash to an external immutable store (WORM object lock, separate security account, or append-only transparency log).
</details>

<details>
<summary><strong>6. How do you govern "shadow AI" (employees pasting proprietary code or PII into unapproved chatbots)?</strong></summary>

Combine policy with enablement and enforcement: provide an approved internal/ZDR AI workspace so employees have a safe path, block unapproved AI SaaS domains at the corporate egress proxy, and run secret/PII DLP scanners on outbound traffic.
</details>

<details>
<summary><strong>7. When does a "Limited-Risk" or "Minimal-Risk" system get reclassified as "High-Risk"?</strong></summary>

Whenever its *intended use* or downstream integration crosses into a high-stakes domain—for example, if a general FAQ summarization bot is repurposed to score job applicants or triage patient urgency in a clinic.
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
