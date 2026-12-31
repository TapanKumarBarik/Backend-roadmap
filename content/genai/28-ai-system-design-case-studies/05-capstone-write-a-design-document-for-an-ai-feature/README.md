# Capstone: Write a Design Document for an AI Feature

**Track 28: AI System Design Case Studies · Lesson 6 of 6** · **Estimated Time:** ~30 min reading · 40 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **A great AI design doc makes trade-offs explicit before code is written.** It locks down measurable goals, non-goals, trust boundaries, evaluation thresholds, unit economics, and rollback triggers in one reviewable artifact.
> 2. **Non-goals and deterministic mitigations are where senior designs shine.** Every high-severity risk (hallucination, data leak, unbounded cost, excessive agency) must pair with a deterministic code control—not a wishful prompt instruction.
> 3. **Evaluation must specify *both* offline gates and online metrics.** Define a baseline score, a target score on a golden dataset, and live product metrics (acceptance rate, reopen rate, p95 latency) that block or roll back deployment.
> 4. **Roll out in three gated stages: Shadow -> Canary -> GA.** Shadow mode validates latency and cost on real traffic with zero user impact; canary (1–5%) validates user acceptance before general availability.
> 5. **Unit economics must close positively.** Prove `cost_per_task < value_per_task` at peak QPS so scaling usage grows margin rather than burning cash.

> [!key]
> A production AI design document is an engineering contract: it proves what the feature will *not* do, how it will be measured, what it will cost, and exactly when it will roll back.

<!-- play: genai-agent-plan -->

---

## Why this matters

Across this track, you learned the core AI design framework, then applied it to a customer-support assistant, an enterprise document QA system, a code-review assistant, and a real-time voice agent. In real engineering teams, however, you don't just sketch boxes on a whiteboard—you write a **design document** (RFC / tech spec) that security, product, SRE, and finance reviewers can sign off on.

Without a structured design doc covering **problem, goals and non-goals**, **architecture, risks and evaluation plan**, and **rollout, cost and open questions**, AI launches stall in late-stage security reviews or ship with unmonitored regressions.

---

## How it works

### 1. Anatomy of an AI Feature Design Document

Every section in a complete AI design doc feeds a concrete engineering decision:

```mermaid
flowchart LR
    P["1. Problem, Goals & Non-Goals"] --> A["2. Architecture & Trust Boundaries"]
    A --> R["3. Risks & Deterministic Mitigations"]
    R --> E["4. Offline & Online Eval Plan"]
    E --> C["5. Cost, Capacity & Rollout Gates"]
    C --> O["6. Open Questions & Sign-Off"]
```

### 2. Gated Rollout & Automated Rollback Flow

```mermaid
sequenceDiagram
    autonumber
    participant Prod as Production Traffic
    participant Shadow as Shadow Pipeline (0% UI)
    participant Canary as Canary (5% Users)
    participant Eval as Online Guardrail Monitor
    participant GA as General Availability (100%)

    Prod->>Shadow: Mirror 10% requests (no user-facing output)
    Shadow->>Eval: Verify p95 latency, schema validity >= 99.5%, cost/task
    Eval-->>Canary: Promote if all shadow gates pass
    Prod->>Canary: Route 5% live users
    Canary->>Eval: Monitor acceptance rate, error rate, spend spike
    alt Guardrail Breach
        Eval-->>Prod: Automated rollback to deterministic baseline
    else Healthy for 48h
        Eval-->>GA: Ramp 25% -> 100%
    end
```

### 3. Design-Doc Section Checklist & Review Criteria

| Section | Must Contain | Common Review Failure |
|---|---|---|
| **1. Problem, Goals & Non-Goals** | User pain, target SLA, explicit out-of-scope actions | Vague goal (*"make search better"*) with zero non-goals |
| **2. Architecture & Trust Boundaries** | DFD showing untrusted inputs, ACLs, model router, tool gates | Treating the LLM as a trusted monolith with direct DB/API keys |
| **3. Risks & Mitigations** | Top risks ranked by severity + deterministic code controls | *"We will tell the model in the system prompt not to lie"* |
| **4. Evaluation Plan** | Golden set size, baseline vs target score, online metrics | *"We tested 10 prompts and they looked good"* |
| **5. Cost & Capacity** | Avg/peak QPS, monthly token spend, `cost_per_task` vs `value_per_task` | Missing peak burst factor or unbudgeted output tokens |
| **6. Rollout & Rollback** | Shadow -> Canary -> GA stages + automated rollback triggers | Big-bang 100% launch with no kill switch |
| **7. Open Questions** | Unresolved product/legal/infra decisions with named owners | Hiding unknowns until launch week |

### 4. Worked Example: Release-Notes Copilot Spec & Unit Economics

Suppose you are writing the capstone design doc for an internal **Release-Notes Copilot** that drafts customer-facing release notes from merged PRs:

- **Goal:** Draft accurate, plain-English release notes from merged PR titles/summaries in `<15 s` p95.
- **Non-Goals:** Never auto-publish to customer docs without PM sign-off; never include internal-only security patches or customer names.
- **Capacity & Cost:** `400` releases/month (`~0.00015` avg QPS, burst `0.2` QPS); `8,000` input tokens + `600` output tokens per draft -> **~\$0.04/task** vs **~\$4.50/task** in PM drafting time (`112x` positive ROI).
- **Eval Plan:** Offline golden set of `150` historical releases; baseline zero-shot prompt scores `0.68` rubric quality, target `>= 0.88` with `0%` leaked internal PRs.
- **Rollout & Rollback:** 1 week Shadow (check internal-tag filter + latency) -> 10% Canary teams -> GA; auto-rollback if schema failure > `1%` or PM edit-discard rate > `30%`.

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical): The Unreviewed Big-Bang Launch**
>
> **Assumptions:** A product team skips writing a design doc for an AI "Auto-Reply Drafter" and launches straight to 100% of users on Friday afternoon.
>
> **Failure:** Over the weekend, an edge case in long email threads causes prompts to exceed the fast model's context limit, silently falling back to a frontier model at 20x the price. Meanwhile, there is no kill switch or canary metric, so \$18,000 in unexpected token spend accrues before Monday morning.
>
> **Root Cause:** No written capacity/cost model, no shadow/canary rollout, and no automated spend-based rollback trigger.
>
> **Remediation:** Require a completed `AIDesignDoc` review before production traffic: enforce per-tenant token caps, run 48 hours of shadow traffic to measure real token distributions, and wire a circuit breaker that disables the feature if hourly spend exceeds 2x forecast.

---

## Build it step by step

Let's implement a pure-Python **AI Design Document Readiness Validator** (`lesson05_design_doc_validator.py`). It programmatically audits a structured `AIDesignDoc` spec—verifying goals/non-goals, trust boundaries, evaluation improvement over baseline, positive unit economics, shadow+canary rollout, rollback triggers, and deterministic mitigations for all `HIGH`-severity risks.

```python
"""Lesson 05: Capstone AI Design Document Readiness Validator."""
from dataclasses import dataclass


@dataclass(frozen=True)
class RiskItem:
    risk_id: str
    severity: str  # "HIGH", "MEDIUM", "LOW"
    has_deterministic_mitigation: bool


@dataclass(frozen=True)
class AIDesignDoc:
    title: str
    goals: list[str]
    non_goals: list[str]
    has_trust_boundaries: bool
    eval_baseline_score: float
    eval_target_score: float
    cost_per_task_usd: float
    value_per_task_usd: float
    rollout_stages: list[str]
    has_rollback_trigger: bool
    risks: list[RiskItem]
    open_questions: list[str]


def validate_design_doc(doc: AIDesignDoc) -> tuple[bool, list[str]]:
    errors: list[str] = []
    if not doc.goals or not doc.non_goals:
        errors.append("Missing explicit goals or non-goals")
    if not doc.has_trust_boundaries:
        errors.append("Architecture lacks explicit trust boundaries")
    if doc.eval_target_score <= doc.eval_baseline_score:
        errors.append("Evaluation target must improve over baseline")
    if doc.cost_per_task_usd >= doc.value_per_task_usd:
        errors.append("Unit economics negative: cost_per_task >= value_per_task")
    if "shadow" not in doc.rollout_stages or "canary" not in doc.rollout_stages:
        errors.append("Rollout plan must include shadow and canary stages")
    if not doc.has_rollback_trigger:
        errors.append("Missing automated rollback trigger")
    for r in doc.risks:
        if r.severity == "HIGH" and not r.has_deterministic_mitigation:
            errors.append(f"High-severity risk {r.risk_id} lacks deterministic mitigation")
    return (len(errors) == 0, errors)


def run_tests() -> None:
    good_doc = AIDesignDoc(
        title="Release-Notes Copilot",
        goals=["Draft customer-facing release notes from merged PRs in <15s"],
        non_goals=["Auto-publish without human PM sign-off"],
        has_trust_boundaries=True,
        eval_baseline_score=0.68,
        eval_target_score=0.88,
        cost_per_task_usd=0.04,
        value_per_task_usd=4.50,
        rollout_stages=["shadow", "canary", "ga"],
        has_rollback_trigger=True,
        risks=[
            RiskItem("R-1", "HIGH", True),
            RiskItem("R-2", "MEDIUM", False),
        ],
        open_questions=["Should internal-only PRs be excluded via label or repo path?"],
    )
    ok, errs = validate_design_doc(good_doc)
    assert ok and errs == []

    bad_doc = AIDesignDoc(
        title="Unbounded Bot",
        goals=["Answer everything"],
        non_goals=[],
        has_trust_boundaries=False,
        eval_baseline_score=0.80,
        eval_target_score=0.75,
        cost_per_task_usd=0.50,
        value_per_task_usd=0.25,
        rollout_stages=["ga"],
        has_rollback_trigger=False,
        risks=[RiskItem("R-9", "HIGH", False)],
        open_questions=[],
    )
    ok_bad, errs_bad = validate_design_doc(bad_doc)
    assert not ok_bad and len(errs_bad) == 7


if __name__ == "__main__":
    run_tests()
    good = AIDesignDoc(
        title="Release-Notes Copilot",
        goals=["Draft customer-facing release notes from merged PRs in <15s"],
        non_goals=["Auto-publish without human PM sign-off"],
        has_trust_boundaries=True,
        eval_baseline_score=0.68,
        eval_target_score=0.88,
        cost_per_task_usd=0.04,
        value_per_task_usd=4.50,
        rollout_stages=["shadow", "canary", "ga"],
        has_rollback_trigger=True,
        risks=[RiskItem("R-1", "HIGH", True)],
        open_questions=["Exclude internal-only PRs by label or path?"],
    )
    ok, errs = validate_design_doc(good)
    print(f"Doc '{good.title}' approved={ok}, errors={errs}")
    print("All unit tests passed.")
```

Observed output:

```text
Doc 'Release-Notes Copilot' approved=True, errors=[]
All unit tests passed.
```

---

## Common mistakes and debugging

- **Writing a design doc after building the feature:** Post-hoc docs rationalize bad shortcuts instead of catching them early. *Fix:* Review the 1-page spec before writing production pipelines.
- **Listing risks without deterministic mitigations:** Saying *"we'll monitor for hallucinations"* is not a mitigation. *Fix:* Pair every high-severity risk with a hard code gate (ACL filter, schema validator, dollar cap, or kill switch).
- **Skipping shadow mode:** Launching straight to users exposes them to latency spikes and malformed outputs. *Fix:* Mirror production traffic in shadow mode first to measure real token counts, latency, and cost.
- **No explicit rollback trigger:** Without pre-agreed thresholds, teams debate during an outage whether to turn the feature off. *Fix:* Define numeric triggers (e.g., `schema_error > 1%` or `hourly_spend > 2x_budget`) wired to a feature flag.
- **Hiding open questions:** Pretending every decision is settled delays alignment. *Fix:* Put unresolved questions in a dedicated table with an owner and a decision deadline.

---

## Interview practice

<details>
<summary><strong>1. Why is shadow mode especially valuable for AI features compared to traditional microservices?</strong></summary>

AI features have unpredictable token distributions, retrieval hit rates, and latency tails on real user inputs. Shadow mode lets you measure true p95 latency, schema-validation pass rate, and unit cost on live traffic before any user sees an imperfect response.
</details>

<details>
<summary><strong>2. What makes an evaluation plan in a design doc credible to a senior reviewer?</strong></summary>

It specifies a concrete golden dataset (including negative/adversarial cases), a measured baseline (e.g., zero-shot prompt or existing heuristic), a quantitative launch threshold, and ongoing online metrics tied to user behavior.
</details>

<details>
<summary><strong>3. How do you decide on automated rollback triggers for an LLM feature?</strong></summary>

Pick fast, unambiguous signals: JSON schema failure rate (>1%), guardrail/injection block spike, p95 latency breach (>SLA for 5 min), hourly token spend >2x forecast, or user thumbs-down/reopen rate exceeding baseline.
</details>

<details>
<summary><strong>4. Why should a design doc include `cost_per_task` vs `value_per_task`?</strong></summary>

LLM inference has a non-trivial marginal cost per request. Comparing cost per resolved task against the business value (e.g., \$0.04 draft vs \$4.50 PM time, or \$0.03 bot ticket vs \$6.50 human ticket) proves the architecture is economically viable at scale.
</details>

<details>
<summary><strong>5. What is the difference between a goal, a non-goal, and an open question?</strong></summary>

A **goal** is a committed v1 capability with a measurable target; a **non-goal** is an explicit exclusion to bound scope and risk; an **open question** is an unresolved choice that needs an owner and decision date before launch.
</details>

<details>
<summary><strong>6. How do you structure the "Risks" section so security and SRE teams sign off quickly?</strong></summary>

List each threat (prompt injection, data leak, latency tail, cost runaway), its severity, the exact trust boundary where it occurs, and the **deterministic** control + alert that contains it.
</details>

---

> [!cheatsheet] AI Feature Design Document — Quick Reference
> ### 1. Required Sections
> 1. **Problem, Goals & Non-Goals** (with SLAs)
> 2. **Architecture & Trust Boundaries** (DFD + sequence)
> 3. **Risks & Deterministic Mitigations**
> 4. **Offline & Online Eval Plan** (baseline -> target)
> 5. **Cost & Capacity Model** (`cost_per_task < value_per_task`)
> 6. **Rollout & Rollback** (`Shadow -> Canary -> GA` + kill switch)
> 7. **Open Questions** (with owners & dates)

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Capstone Design Document Quiz](/practice/quiz/genai-28-05-capstone-write-a-design-document-for-an-ai-feature/).

<details>
<summary><strong>1. What is the primary purpose of the "Non-Goals" section in an AI design doc?</strong></summary>

To explicitly bound scope and blast radius (e.g., no autonomous publishing or financial mutations) so reviewers and engineers align on what v1 will not do.
</details>

<details>
<summary><strong>2. Why must every high-severity risk have a deterministic mitigation?</strong></summary>

Probabilistic prompt instructions can be bypassed; deterministic controls (ACLs, schema checks, dollar caps, circuit breakers) guarantee containment.
</details>

<details>
<summary><strong>3. True or False: If offline golden-set evaluation passes, you can safely skip shadow mode and launch directly to 100% of users.</strong></summary>

False. Offline datasets rarely capture live traffic bursts, real token-length distributions, or unexpected user inputs; shadow and canary stages catch these safely.
</details>

<details>
<summary><strong>4. What two metrics must be compared in the unit-economics check?</strong></summary>

`cost_per_task` (inference, retrieval, and guardrail spend) against `value_per_task` (time or support cost saved), ensuring positive net value.
</details>

<details>
<summary><strong>5. What belongs in an automated rollback trigger?</strong></summary>

Objective thresholds such as schema failure rate, p95 latency breach, hourly token spend >2x forecast, or elevated user rejection rate wired to a feature flag.
</details>

<details>
<summary><strong>6. Why include an "Open Questions" section at the end of a design doc?</strong></summary>

To surface unresolved product, legal, or infrastructure decisions early with named owners and deadlines instead of discovering blockers during launch week.
</details>

---

## References

- [Google Engineering: Design Docs](https://www.industrialempathy.com/posts/design-docs-at-google/) — structure, goals/non-goals, trade-offs, and review culture.
- [Anthropic: Building Effective Agents](https://www.anthropic.com/engineering/building-effective-agents) — practical simplicity, evaluation, and tool-boundary design.
- [NIST AI Risk Management Framework (AI RMF 1.0)](https://www.nist.gov/itl/ai-risk-management-framework) — documenting risks, measurements, and governance.

---

## Summary

Writing a production AI design document brings every skill in this track together: defining clear goals and non-goals, mapping trust boundaries, pairing high-severity risks with deterministic mitigations, committing to offline and online evaluation thresholds, proving positive unit economics, and rolling out through gated shadow and canary stages with automated rollback triggers.

---

Previous: [Design a Voice Agent](../04-design-a-voice-agent/README.md) · Track overview: [Track: AI System Design Case Studies and the Design Document](../README.md)
