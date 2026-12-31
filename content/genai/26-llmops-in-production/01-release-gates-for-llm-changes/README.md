# Release Gates for LLM Changes

**Track 26: LLMOps in Production · Lesson 2 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Offline evaluation must run before any merge or deploy.** Every prompt, model, or index change runs against a versioned regression suite in CI before reaching production traffic.
> 2. **Aggregate pass rates hide critical slice regressions.** A `+1.0%` overall gain can mask a `-5.0%` drop on `refunds` or `auth`; gate on both overall and per-slice floors.
> 3. **Separate deterministic checks from LLM-as-judge.** Run fast schema, regex, and tool-call assertions first; reserve LLM-as-judge for semantic quality on smaller stratified sets.
> 4. **Statistical significance prevents chasing eval noise.** Use a two-proportion z-test or bootstrap CI so a random 2-item swing on 100 cases does not block valid releases.
> 5. **Tie approval tiers to blast radius.** Small prompt edits that pass all gates can auto-merge; model swaps, safety-slice changes, or cost increases require human sign-off.

> [!key]
> A release gate is a multi-dimensional contract—combining overall pass rate, per-slice floors, zero P0 safety/schema regressions, latency, and cost ceilings—with explicit approval tiers based on risk.

<!-- play: genai-rag-metrics -->

## Why this matters

In deterministic software, unit tests give a binary pass/fail. In LLM systems, changing a single sentence in a system prompt to fix one edge case frequently breaks five other cases—a phenomenon known as **prompt whack-a-mole**. Without automated **offline evaluation before a release**, teams ship regressions into production and only discover them when users complain.

Conversely, overly brittle gates (e.g., blocking on a single noisy LLM-judge score fluctuation) paralyze shipping velocity. Designing effective **regression sets** and defining **who approves what** turns releases from anxious manual checks into fast, repeatable engineering.

---

## How it works

A CI release gate runs a candidate manifest through a tiered evaluation pipeline and checks every threshold before assigning an approval tier:

```mermaid
flowchart LR
    PR["Candidate Manifest PR"] --> D["Tier 1: Deterministic Checks (JSON schema, regex, P0 safety)"]
    D -->|"Fail"| BLK["BLOCK: Immediate CI Failure"]
    D -->|"Pass"| R["Tier 2: Regression Set + Slice Eval"]
    R --> G{"Overall >= -1% AND Slices >= -2% AND Cost/Latency OK?"}
    G -->|"No"| BLK
    G -->|"Yes"| A{"Model Swap or Safety Scope?"}
    A -->|"No"| AUTO["PASS: Auto-Merge"]
    A -->|"Yes"| HUM["PASS: Tech Lead + Safety Approval"]
```

### Concrete numerical example: Overall gain vs. slice regression

Suppose your golden regression set has `N = 500` cases across three slices:
- `billing` (`200` cases): baseline `94.0%`, candidate `95.0%` (`+1.0%`)
- `auth` (`150` cases): baseline `92.0%`, candidate `93.0%` (`+1.0%`)
- `refunds` (`150` cases): baseline `91.0%`, candidate `86.0%` (`-5.0%`)

Overall, the baseline passed `465 / 500 = 93.0%`, and the candidate passed `462 / 500 = 92.4%` (`delta = -0.6%`, two-proportion $z = -0.36$). An overall-only gate with a `-1.0%` tolerance would **pass** this release! A slice-aware gate catches the `-5.0%` drop on `refunds` (exceeding the `-2.0%` slice floor) and blocks the release before it breaks refund workflows.

### Who approves what (Approval Matrix)

| Change Type | Automated Gate Required | Human Approver |
|---|---|---|
| Minor prompt wording / few-shot addition | Tier 1 + Tier 2 regression pass | Auto-merge (or 1 peer review) |
| Output schema or tool signature change | Tier 1 + Tier 2 + contract tests | Service Tech Lead |
| Model snapshot upgrade or router threshold | Full regression + cost/latency benchmark | Tech Lead + Platform Owner |
| Safety / guardrail / PII filter change | Full regression + red-team suite | Tech Lead + Security/Safety Lead |

---

## Build it step by step

This pure-Python standard-library evaluator checks P0 safety failures, schema regressions, overall pass-rate delta, per-slice floors, p95 latency, and cost per 1,000 requests, and computes the two-proportion z-score between baseline and candidate.

```python
import math
from dataclasses import dataclass


@dataclass
class EvalMetrics:
    total: int
    passed: int
    safety_failures: int
    schema_failures: int
    p95_latency_ms: float
    cost_per_1k_usd: float
    slice_pass: dict[str, float]

    @property
    def pass_rate(self) -> float:
        return self.passed / self.total


def two_prop_z(p1: float, n1: int, p2: float, n2: int) -> float:
    p_pool = (p1 * n1 + p2 * n2) / (n1 + n2)
    se = math.sqrt(p_pool * (1 - p_pool) * (1 / n1 + 1 / n2))
    return 0.0 if se == 0 else (p2 - p1) / se


def evaluate_gate(baseline: EvalMetrics, candidate: EvalMetrics) -> tuple[str, str, list[str]]:
    reasons = []
    if candidate.safety_failures > 0:
        reasons.append(f"P0 safety failures={candidate.safety_failures} (must be 0)")
    if candidate.schema_failures > baseline.schema_failures:
        reasons.append(f"schema failures increased: {baseline.schema_failures} -> {candidate.schema_failures}")
    delta = candidate.pass_rate - baseline.pass_rate
    if delta < -0.01:
        reasons.append(f"overall pass rate dropped {delta:+.3f} (limit -0.010)")
    for s, b_rate in baseline.slice_pass.items():
        c_rate = candidate.slice_pass.get(s, 0.0)
        if c_rate - b_rate < -0.02:
            reasons.append(f"slice '{s}' dropped {c_rate - b_rate:+.3f} (limit -0.020)")
    if candidate.p95_latency_ms > 1800:
        reasons.append(f"p95 latency {candidate.p95_latency_ms:.0f}ms > 1800ms")
    if candidate.cost_per_1k_usd > 4.50:
        reasons.append(f"cost ${candidate.cost_per_1k_usd:.2f}/1k > $4.50")

    z = two_prop_z(baseline.pass_rate, baseline.total, candidate.pass_rate, candidate.total)
    status = "BLOCK" if reasons else "PASS"
    approver = "auto-merge" if (status == "PASS" and abs(delta) < 0.02) else "tech-lead + safety"
    return status, f"{approver} (z={z:+.2f}, delta={delta:+.3f})", reasons


base = EvalMetrics(
    total=500, passed=465, safety_failures=0, schema_failures=2,
    p95_latency_ms=1420, cost_per_1k_usd=3.80,
    slice_pass={"billing": 0.94, "auth": 0.92, "refunds": 0.91},
)
cand_bad = EvalMetrics(
    total=500, passed=462, safety_failures=0, schema_failures=2,
    p95_latency_ms=1510, cost_per_1k_usd=4.10,
    slice_pass={"billing": 0.95, "auth": 0.93, "refunds": 0.86},
)
cand_good = EvalMetrics(
    total=500, passed=472, safety_failures=0, schema_failures=1,
    p95_latency_ms=1390, cost_per_1k_usd=3.95,
    slice_pass={"billing": 0.95, "auth": 0.93, "refunds": 0.92},
)

for label, cand in [("candidate_bad_slice", cand_bad), ("candidate_good", cand_good)]:
    status, meta, reasons = evaluate_gate(base, cand)
    print(f"[{label}] {status} | {meta}")
    for r in reasons:
        print(f"  - {r}")
```

**Observed output:**

```text
[candidate_bad_slice] BLOCK | tech-lead + safety (z=-0.36, delta=-0.006)
  - slice 'refunds' dropped -0.050 (limit -0.020)
[candidate_good] PASS | auto-merge (z=+0.91, delta=+0.014)
```

Even though `candidate_bad_slice` only dropped `-0.6%` overall, the slice-level check caught the `-5.0%` regression in `refunds` and blocked the release.

---

## Common mistakes and debugging

- **Gating only on overall average accuracy:** High-volume easy slices mask failures on critical low-volume slices (`refunds`, `medical`, `security`). Always assert per-slice floors.
- **Letting the regression set go stale:** If your golden set never adds real production failures, your gate will pass releases that fail on current user phrasing. Continuously promote production failures into the regression set.
- **Running an expensive LLM-judge on 5,000 cases on every commit:** Slow, costly CI encourages developers to skip gates. Run a fast 100–200 case deterministic + smoke suite on every PR, and run the full 1,000+ case suite before release promotion.
- **Overfitting to the regression set:** Engineers sometimes tune prompts specifically for test-set wording. Keep a held-out validation split that is only run at release-candidate time.

---

## Interview practice

1. **Your candidate prompt improves overall pass rate from 91% to 93% on a 500-item eval set, but fails 15% more on JSON schema validation. Should it ship?**
   <details>
   <summary>Model Answer</summary>

   No. Schema validity is a hard contract for downstream parsers; a 15% increase in schema failures will cause production 500s or broken UI rendering regardless of semantic quality gains. Tier 1 deterministic schema checks should block the release immediately.
   </details>

2. **How do you decide whether a 1.5% drop on a 200-sample eval set is a real regression or evaluation noise?**
   <details>
   <summary>Model Answer</summary>

   Compute a statistical significance test (such as a two-proportion z-test or McNemar's test on paired pass/fail outcomes) and re-run with a fixed temperature (`0.0`). On $N=200$ at $p=0.90$, the standard error is $\approx 2.1\%$, so a $1.5\%$ swing is within noise; you should inspect the exact failing cases and expand the slice sample size if it is a critical domain.
   </details>

---

> [!cheatsheet] Release Gates for LLM Changes — Cheat Sheet
> - **Tier 1 (Fast):** JSON schema, regex, tool-call format, P0 safety/PII checks (must be 0 failures)
> - **Tier 2 (Regression):** Overall delta $\ge -1\%$, per-slice floor $\ge -2\%$, p95 latency & cost ceilings
> - **Statistical Sanity:** Use two-proportion z-test or McNemar's test to separate signal from noise
> - **Governance:** Auto-merge low-risk prompt tweaks; require Tech Lead + Safety sign-off for model/guardrail changes

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Release Gates for LLM Changes Quiz](/practice/quiz/genai-26-01-release-gates-for-llm-changes/).

<details>
<summary><strong>1. Why should deterministic checks (schema, regex, safety) run before LLM-as-judge evaluations in CI?</strong></summary>

Deterministic checks are fast, free, and catch hard contract breaks immediately, avoiding wasted LLM-judge tokens on broken candidates.
</details>

<details>
<summary><strong>2. What is the main risk of gating only on an overall pass-rate average?</strong></summary>

Improvements on high-volume easy slices can hide severe regressions on smaller, business-critical slices like billing or refunds.
</details>

<details>
<summary><strong>3. What is a held-out regression split used for?</strong></summary>

To detect overfitting to the everyday PR test set by evaluating release candidates on unseen examples.
</details>

<details>
<summary><strong>4. Why include cost per 1,000 requests and p95 latency in a release gate?</strong></summary>

A prompt that adds 1,500 tokens of chain-of-thought or few-shot examples might raise accuracy by 1% while doubling inference cost and breaching latency SLOs.
</details>

<details>
<summary><strong>5. Which type of change typically requires both Tech Lead and Security/Safety approval?</strong></summary>

Changes to safety filters, PII redaction, jailbreak guardrails, or major model snapshot upgrades.
</details>

<details>
<summary><strong>6. What happens if a regression set is never updated after launch?</strong></summary>

It drifts away from real user traffic patterns and fails to catch regressions on new product features or emerging user phrasing.
</details>

---

## References

- [Google SRE Workbook: Canarying Releases](https://sre.google/workbook/canarying-releases/) — principles of pre-release validation and automated gating criteria.
- [OpenAI Evals Documentation](https://platform.openai.com/docs/guides/evals) — structuring regression datasets, graders, and eval runs.
- [Anthropic: Evaluating AI Systems](https://docs.anthropic.com/en/docs/test-and-evaluate/develop-tests) — designing deterministic and model-graded evaluation suites.

---

## Summary

You now know how to structure a two-tier offline release gate that enforces P0 safety and schema contracts, prevents slice-level regressions, bounds latency and cost, and maps change risk to clear approval tiers.

---

Previous: [Versioning Prompts, Models and Datasets](../00-versioning-prompts-models-and-datasets/README.md) · Next: [Rollouts, Canaries and Rollback](../02-rollouts-canaries-and-rollback/README.md) · Track overview: [Track: LLMOps in Production](../README.md)
