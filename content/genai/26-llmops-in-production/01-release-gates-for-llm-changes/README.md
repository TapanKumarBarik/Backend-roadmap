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

### Regression Suite Stratification & Held-Out Splits

Not every test should run on every commit. A practical CI setup splits evaluations into three cadences so PRs stay fast while release candidates receive deep scrutiny:

```mermaid
flowchart TD
    COM["PR Commit"] --> T1["Smoke + Deterministic Suite (150 cases, ~20s, $0.05)"]
    T1 -->|"Pass"| MERGE["Merge to main"]
    MERGE --> T2["Full Regression Suite (500-1,000 cases + Slices, ~3m, $1.20)"]
    T2 -->|"Pass"| HO["Held-Out Validation Split (300 unseen cases)"]
    HO -->|"No Overfitting"| REL["Release Candidate Ready for Canary"]
```

### Concrete numerical example: Overall gain vs. slice regression

Suppose your golden regression set has `N = 500` cases across three slices:
- `billing` (`200` cases): baseline `94.0%`, candidate `95.0%` (`+1.0%`)
- `auth` (`150` cases): baseline `92.0%`, candidate `93.0%` (`+1.0%`)
- `refunds` (`150` cases): baseline `91.0%`, candidate `86.0%` (`-5.0%`)

Overall, the baseline passed `465 / 500 = 93.0%`, and the candidate passed `462 / 500 = 92.4%` (`delta = -0.6%`, two-proportion $z = -0.36$). An overall-only gate with a `-1.0%` tolerance would **pass** this release! A slice-aware gate catches the `-5.0%` drop on `refunds` (exceeding the `-2.0%` slice floor) and blocks the release before it breaks refund workflows.

### Separating Signal from Noise with Statistical Tests

When `N = 200` and baseline pass rate is `90%`, the standard error of a single proportion is $\sqrt{0.9 \times 0.1 / 200} \approx 2.1\%$. A random 3-case fluctuation (`1.5%`) is well within 1 standard error. Using a two-proportion z-test:

$$z = \frac{p_2 - p_1}{\sqrt{\hat{p}(1 - \hat{p})\left(\frac{1}{n_1} + \frac{1}{n_2}\right)}}, \quad \hat{p} = \frac{p_1 n_1 + p_2 n_2}{n_1 + n_2}$$

lets you distinguish genuine regressions ($z < -1.96$ at $\alpha = 0.05$) from stochastic evaluation noise, while hard floors on P0 safety (`0` failures) and schema validity (`<= baseline`) remain non-negotiable regardless of sample size.

### Deterministic Graders vs. LLM-as-Judge in CI

A common mistake is using an LLM-as-judge for assertions that could be checked deterministically in `1` millisecond:
- **Deterministic Tier 1 graders** should validate JSON syntax, required keys, enum values, regex patterns (e.g., valid order-ID format, zero leaked PII patterns), tool-call argument schemas, and maximum response length. These cost `$0`, run in milliseconds, and have `100%` repeatability.
- **Semantic Tier 2 graders** (LLM-as-judge or rubric-based pairwise comparison) should be reserved for open-ended helpfulness, tone, and RAG faithfulness—where no regex can judge quality. Always run Tier 1 first and short-circuit on failure so broken candidates never waste judge tokens.

### Curating and Maintaining Regression Sets

A regression set is only as good as its coverage of real user intent. Structure yours into three buckets:
1. **Core happy-path slices** (`60%` of cases): representative queries across every major product area (`billing`, `auth`, `refunds`).
2. **Historical production bug regressions** (`25%` of cases): sanitized traces promoted from real incidents (Lesson 5) so fixed bugs never return.
3. **Adversarial & boundary cases** (`15%` of cases): prompt-injection attempts, empty/ambiguous inputs, multi-turn context shifts, and non-English queries.

### CI/CD Integration Checklist for Release Gates

Before wiring a release gate into your main branch protection rules, verify these five operational details:
1. **Pin evaluation inputs and seeds:** Run CI evaluations with `temperature=0.0` and a fixed `seed`, and cache deterministic retrieval results so CI is testing the prompt/model change rather than vector-DB network jitter.
2. **Publish a machine-readable artifact:** Emit a JSON summary (`pass_rate`, per-slice rates, `z`, `p95_latency_ms`, `cost_per_1k_usd`, `approver_tier`) on every PR so reviewers can inspect exact diffs without digging through raw CI logs.
3. **Enforce branch protection by path:** Require the Tier 1 + Tier 2 gate whenever files under `prompts/`, `schemas/`, `manifests/`, or `models/` change.
4. **Separate PR feedback from release promotion:** Run the fast `150`-case Tier 1 + smoke suite on every push (`< 30s`), and run the full `500–1,000` case suite plus held-out validation split before tagging a release candidate.
5. **Audit gate overrides:** If an emergency hotfix must bypass a flaky slice check, require an explicit override label, a Tech Lead comment explaining why, and an automatic follow-up ticket to fix or re-baseline the slice within 48 hours.

---

## Structured Comparison Matrix: Gate Tiers & Approval Governance

| Gate Dimension | What It Checks | Sample Size & Cost | Blocking Rule | Required Approver on Pass |
|---|---|---|---|---|
| **Tier 1: Deterministic Contracts** | JSON schema, required keys, tool-arg types, PII/toxicity regex | `150–300` cases (`~$0.05`, `< 30s`) | `0` P0 safety failures; schema errors `<= baseline` | Auto-proceed to Tier 2 |
| **Tier 2: Sliced Regression** | Domain slices (`billing`, `auth`, `refunds`) + overall pass rate | `500–1,000` cases (`~$1.20`, `~3m`) | Overall `>= -1.0%`, every slice `>= -2.0%`, `z >= -1.96` | Auto-merge (minor prompt tweak) |
| **Latency & Cost Ceiling** | `p95_latency_ms` and `cost_per_1k_usd` on representative prompts | Measured across Tier 2 run | `p95 <= 1,800 ms` and `cost <= $4.50 / 1k` | Platform Owner if ceiling raised |
| **Schema / Tool Change** | Downstream parser compatibility + contract tests | Tier 1 + Tier 2 + contract suite | `0` breaking contract diffs | Service Tech Lead |
| **Model Swap / Safety Edit** | Full regression + held-out split + red-team prompt suite | `1,000+` cases + adversarial set | All Tier 1/2 rules + `0` jailbreak regressions | Tech Lead + Security/Safety Lead |

---

## Constructed Engineering Scenario (Hypothetical Failure)

> [!NOTE]
> **Hypothetical Incident: Prompt Whack-a-Mole Breaks Refund Authorizations**
>
> **Context:** An e-commerce support assistant runs `80,000` requests/day, of which `12%` (`9,600` req/day) are `refunds`. The CI pipeline checks only a single aggregate pass rate (`>= -1.0%`) across a `500`-case eval set.
>
> **What went wrong:** An engineer adds two few-shot examples to improve `billing` invoice explanations. Overall pass rate moves from `93.0%` (`465/500`) to `92.4%` (`462/500`, `delta = -0.6%`), so the aggregate gate **passes** and auto-merges. However, the added few-shot examples subtly bias the model toward denying partial refunds, dropping the `refunds` slice from `91.0%` to `86.0%` (`-5.0%`).
>
> **Impact Math:** Across `9,600` daily refund requests, a `5.0%` regression produces `480` extra incorrect refund denials per day. At `15` minutes of manual agent escalation per disputed refund (`$12.00` loaded support cost), that single unblocked PR costs `$5,760/day` until spotted in customer complaints 36 hours later (`~$8,640` total).
>
> **Remediation:**
> 1. Add per-slice floor enforcement (`max_slice_drop = -0.02`) and require every baseline slice to be present in candidate results.
> 2. Fail immediately on any P0 safety increase or schema regression before running expensive LLM-judge steps.
> 3. Expand the `refunds` slice from `150` to `300` cases so a `5%` drop achieves $z < -1.96$ statistical significance.

---

## Build it step by step

This pure-Python standard-library evaluator implements a complete `GatePolicy` and `evaluate_gate` engine with:
- Tier 1 deterministic checks (`P0 safety_failures == 0`, `schema_failures <= baseline`).
- Tier 2 overall delta, two-proportion z-score (`z >= -1.96`), per-slice floors, and missing-slice detection.
- Latency (`p95_latency_ms`) and cost (`cost_per_1k_usd`) ceilings.
- Risk-based approver routing (`auto-merge`, `tech-lead`, or `tech-lead + safety-lead`).

```python
import math
from dataclasses import dataclass


@dataclass(frozen=True)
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


@dataclass(frozen=True)
class GatePolicy:
    max_overall_drop: float = -0.01
    max_slice_drop: float = -0.02
    max_p95_ms: float = 1800.0
    max_cost_per_1k: float = 4.50
    min_z_score: float = -1.96


def two_prop_z(p1: float, n1: int, p2: float, n2: int) -> float:
    p_pool = (p1 * n1 + p2 * n2) / (n1 + n2)
    se = math.sqrt(p_pool * (1 - p_pool) * (1 / n1 + 1 / n2))
    return 0.0 if se == 0 else (p2 - p1) / se


def evaluate_gate(
    baseline: EvalMetrics,
    candidate: EvalMetrics,
    change_type: str = "prompt",
    policy: GatePolicy = GatePolicy(),
) -> tuple[str, str, list[str]]:
    reasons: list[str] = []

    # Tier 1: Deterministic & P0 safety contracts
    if candidate.safety_failures > 0:
        reasons.append(f"P0 safety failures={candidate.safety_failures} (must be 0)")
    if candidate.schema_failures > baseline.schema_failures:
        reasons.append(f"schema failures increased: {baseline.schema_failures} -> {candidate.schema_failures}")

    # Tier 2: Overall, per-slice, latency, and cost ceilings
    delta = candidate.pass_rate - baseline.pass_rate
    z = two_prop_z(baseline.pass_rate, baseline.total, candidate.pass_rate, candidate.total)
    if delta < policy.max_overall_drop:
        reasons.append(f"overall pass rate dropped {delta:+.3f} (limit {policy.max_overall_drop:+.3f})")
    if z < policy.min_z_score and delta < 0:
        reasons.append(f"statistically significant regression z={z:+.2f} (< {policy.min_z_score})")

    for s, b_rate in sorted(baseline.slice_pass.items()):
        if s not in candidate.slice_pass:
            reasons.append(f"missing required slice '{s}' in candidate eval")
            continue
        c_rate = candidate.slice_pass[s]
        if c_rate - b_rate < policy.max_slice_drop:
            reasons.append(f"slice '{s}' dropped {c_rate - b_rate:+.3f} (limit {policy.max_slice_drop:+.3f})")

    if candidate.p95_latency_ms > policy.max_p95_ms:
        reasons.append(f"p95 latency {candidate.p95_latency_ms:.0f}ms > {policy.max_p95_ms:.0f}ms")
    if candidate.cost_per_1k_usd > policy.max_cost_per_1k:
        reasons.append(f"cost ${candidate.cost_per_1k_usd:.2f}/1k > ${policy.max_cost_per_1k:.2f}")

    status = "BLOCK" if reasons else "PASS"
    if status == "BLOCK":
        approver = "blocked"
    elif change_type in {"model_swap", "safety"}:
        approver = "tech-lead + safety-lead"
    elif change_type == "schema":
        approver = "tech-lead"
    else:
        approver = "auto-merge"

    return status, f"{approver} (z={z:+.2f}, delta={delta:+.3f})", reasons


def run_tests() -> None:
    base = EvalMetrics(
        total=500, passed=465, safety_failures=0, schema_failures=2,
        p95_latency_ms=1420, cost_per_1k_usd=3.80,
        slice_pass={"billing": 0.94, "auth": 0.92, "refunds": 0.91},
    )
    cand_bad_slice = EvalMetrics(
        total=500, passed=462, safety_failures=0, schema_failures=2,
        p95_latency_ms=1510, cost_per_1k_usd=4.10,
        slice_pass={"billing": 0.95, "auth": 0.93, "refunds": 0.86},
    )
    cand_p0_safety = EvalMetrics(
        total=500, passed=480, safety_failures=1, schema_failures=0,
        p95_latency_ms=1300, cost_per_1k_usd=3.50,
        slice_pass={"billing": 0.97, "auth": 0.96, "refunds": 0.95},
    )
    cand_missing_slice = EvalMetrics(
        total=500, passed=475, safety_failures=0, schema_failures=1,
        p95_latency_ms=1350, cost_per_1k_usd=3.70,
        slice_pass={"billing": 0.96, "auth": 0.94},
    )
    cand_good = EvalMetrics(
        total=500, passed=472, safety_failures=0, schema_failures=1,
        p95_latency_ms=1390, cost_per_1k_usd=3.95,
        slice_pass={"billing": 0.95, "auth": 0.93, "refunds": 0.92},
    )

    s1, m1, r1 = evaluate_gate(base, cand_bad_slice, "prompt")
    assert s1 == "BLOCK" and any("refunds" in r for r in r1)

    s2, m2, r2 = evaluate_gate(base, cand_p0_safety, "prompt")
    assert s2 == "BLOCK" and any("P0 safety" in r for r in r2)

    s3, m3, r3 = evaluate_gate(base, cand_missing_slice, "prompt")
    assert s3 == "BLOCK" and any("missing required slice" in r for r in r3)

    s4, m4, r4 = evaluate_gate(base, cand_good, "prompt")
    assert s4 == "PASS" and m4.startswith("auto-merge") and not r4

    s5, m5, r5 = evaluate_gate(base, cand_good, "model_swap")
    assert s5 == "PASS" and m5.startswith("tech-lead + safety-lead")

    for label, res in [
        ("bad_slice", (s1, m1, r1)),
        ("p0_safety", (s2, m2, r2)),
        ("missing_slice", (s3, m3, r3)),
        ("good_prompt", (s4, m4, r4)),
        ("good_model_swap", (s5, m5, r5)),
    ]:
        st, meta, rs = res
        print(f"[{label}] {status if False else st} | {meta}")
        for r in rs:
            print(f"  - {r}")
    print("All assertions passed!")


if __name__ == "__main__":
    run_tests()
```

**Observed output:**

```text
[bad_slice] BLOCK | blocked (z=-0.36, delta=-0.006)
  - slice 'refunds' dropped -0.050 (limit -0.020)
[p0_safety] BLOCK | blocked (z=+2.08, delta=+0.030)
  - P0 safety failures=1 (must be 0)
[missing_slice] BLOCK | blocked (z=+1.33, delta=+0.020)
  - missing required slice 'refunds' in candidate eval
[good_prompt] PASS | auto-merge (z=+0.91, delta=+0.014)
[good_model_swap] PASS | tech-lead + safety-lead (z=+0.91, delta=+0.014)
All assertions passed!
```

Notice how `cand_p0_safety` improved overall pass rate by `+3.0%` (`z=+2.08`) yet was still blocked immediately because `safety_failures=1`, and `cand_missing_slice` was blocked rather than silently skipping `refunds`.

### Walkthrough of the Release Gate Implementation

Each component in the script maps directly to a production CI stage:
- **`EvalMetrics` & `GatePolicy`**: Encapsulate the evaluation summary and organizational risk thresholds as immutable frozen dataclasses so policy thresholds can be versioned in Git alongside code.
- **`two_prop_z`**: Computes the pooled two-proportion z-score between baseline and candidate pass rates. When `delta < 0` and `z < -1.96`, the regression is statistically significant at the 95% confidence level rather than evaluation noise.
- **Tier 1 short-circuiting vs. full diagnostics**: Rather than exiting on the first failure, `evaluate_gate` collects *every* violated constraint into `reasons` so the PR author sees all blocking issues (safety, schema, slice drops, latency, and cost) in a single CI comment.
- **Edge-case guards**: Iterating over `baseline.slice_pass.items()` guarantees that a crashed or omitted slice in the candidate run fails the gate (`missing required slice`) instead of being silently ignored.
- **Risk-tiered approver routing**: Passing PRs are routed to `auto-merge` for low-risk prompt edits, `tech-lead` for schema/contract updates, and `tech-lead + safety-lead` for `model_swap` or `safety` changes.

---

## Common mistakes and debugging

- **Gating only on overall average accuracy:** High-volume easy slices mask failures on critical low-volume slices (`refunds`, `medical`, `security`). Always assert per-slice floors.
- **Letting the regression set go stale:** If your golden set never adds real production failures, your gate will pass releases that fail on current user phrasing. Continuously promote production failures into the regression set.
- **Running an expensive LLM-judge on 5,000 cases on every commit:** Slow, costly CI encourages developers to skip gates. Run a fast 100–200 case deterministic + smoke suite on every PR, and run the full 1,000+ case suite before release promotion.
- **Overfitting to the regression set:** Engineers sometimes tune prompts specifically for test-set wording. Keep a held-out validation split that is only run at release-candidate time.
- **Skipping missing-slice checks in CI:** If a runner crashes mid-eval on one slice and the gate only loops over `candidate.slice_pass.items()`, a missing slice silently passes. Always iterate over `baseline.slice_pass` and fail if any slice is missing.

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

3. **When is McNemar's test better than a two-proportion z-test for LLM release gates?**
   <details>
   <summary>Model Answer</summary>

   Because baseline and candidate run on the *exact same* `N` test cases, the observations are paired, not independent. McNemar's test focuses specifically on the discordant pairs (cases where baseline passed and candidate failed vs. vice versa), giving higher statistical power to detect real regressions on the same dataset.
   </details>

4. **How do you prevent an LLM-as-judge itself from drifting and breaking your CI gate?**
   <details>
   <summary>Model Answer</summary>

   Pin the judge model snapshot ID and judge prompt in the release infrastructure, calibrate it periodically against human-labeled golden examples (tracking Cohen's kappa or agreement rate), and never upgrade the judge model in the same PR as a production prompt change.
   </details>

5. **Why include latency and token cost in a quality release gate?**
   <details>
   <summary>Model Answer</summary>

   An engineer can often boost accuracy by adding 2,000 tokens of few-shot examples or chain-of-thought instructions, which silently doubles inference bills and breaches p95 latency SLOs. Gating on all three dimensions (quality, latency, cost) forces balanced engineering trade-offs.
   </details>

6. **How would you structure approval tiers so senior engineers aren't bottlenecking every minor prompt tweak?**
   <details>
   <summary>Model Answer</summary>

   Tie approval requirements to blast radius: minor wording or few-shot edits that pass all Tier 1/2 automated gates auto-merge (or need 1 peer review), schema/tool changes require the Service Tech Lead, and model swaps or safety/guardrail changes require both Tech Lead and Security/Safety Lead sign-off.
   </details>

7. **A PR adds a new domain slice (`legal`) that wasn't in the baseline. How should your release gate handle it?**
   <details>
   <summary>Model Answer</summary>

   Never skip a new slice silently. Require a minimum baseline floor (e.g., `>= 90%` pass rate and `0` P0 safety failures on the new slice) for its initial merge, and immediately record its pass rate into the baseline manifest so all future PRs enforce the `-2%` slice-drop floor against it.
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
