# Monitoring Quality and Feedback Loops

**Track 26: LLMOps in Production · Lesson 5 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **HTTP 200 does not mean the answer was good.** An LLM can return `200 OK` in `400 ms` with a polite, fluent hallucination; quality monitoring requires behavioral and semantic signals.
> 2. **Combine implicit, explicit, and automated signals.** Explicit thumbs-down has low volume (~1–3%); pair it with implicit signals (immediate retries, user edits, copy/abandonment) and sampled LLM-as-judge checks.
> 3. **Monitor by slice, not just global averages.** A `2%` global regression often hides a `20%` failure spike in one domain slice such as `exports` or `billing`.
> 4. **Close the loop by promoting failures into regression tests.** Every high-impact production failure should become a curated, anonymized test case in your offline golden set.
> 5. **Log OpenTelemetry GenAI traces with release fingerprints.** Linking user feedback directly to `trace_id`, `release_fingerprint`, and retrieved chunks turns vague complaints into actionable fixes.

> [!key]
> Production quality monitoring pairs low-latency implicit and explicit signals with slice-level drift detection, then feeds deduplicated failure clusters directly back into your CI regression suite.

<!-- play: genai-api-budget -->

## Why this matters

Traditional APM dashboards track CPU, memory, HTTP `5xx` rate, and p95 latency. An LLM system can look completely green on all four while silently failing users—giving outdated policy answers, dropping citations, or refusing valid requests.

To catch silent quality degradation early, you need **signals of quality in production**, reliable ways of **collecting user feedback**, and a repeatable pipeline for **turning failures into test cases** so the same bug never ships twice.

---

## How it works

Production traces flow into both real-time slice monitors and an asynchronous eval-promotion pipeline:

```mermaid
flowchart LR
    APP["LLM App (OTel Trace + release_fingerprint)"] --> SIG["Signal Collector (Schema, Latency, Retries, Thumbs)"]
    SIG --> MON["Slice Drift Monitor (billing, auth, search, exports)"]
    MON -->|"NegFB > 10% or SchemaErr > 2%"| ALT["Drift Alert to On-Call / Owner"]
    SIG -->|"Failed or Thumbs-Down Traces"| CLU["Deduplicate & Redact PII"]
    CLU --> REG["Promote Top Clusters to CI Regression Set"]
```

### The Production-to-CI Feedback Flywheel

Promoting raw production logs straight into Git leaks customer PII and bloats your test suite with duplicates. A disciplined flywheel scrubs, clusters, and labels failures before appending them to the immutable regression dataset:

```mermaid
flowchart TD
    FAIL["Failing / Thumbs-Down Traces (trace_id, fp)"] --> SCRUB["1. Automated PII & Secret Scrubber"]
    SCRUB --> CLUST["2. Cluster by (slice, error_type, semantic_signature)"]
    CLUST --> REV["3. Weekly Human Triage (top 5 clusters)"]
    REV -->|"Valid failure"| GOLD["4. Append Sanitized Case + Expected Rubric to Golden Set"]
    GOLD --> CI["5. CI Release Gate Prevents Recurrence"]
```

### Concrete numerical example: Why global averages hide slice drift

Suppose your assistant serves `1,000` requests/hour evenly across `4` slices (`~250` requests each):
- `billing`, `auth`, `search`: healthy at `~2.3%` negative feedback (`~18` bad responses across `778` requests)
- `exports`: degrades to `23.0%` negative feedback (`51` bad responses out of `222` requests)

Across the whole app, negative feedback is $(18 + 51) / 1000 = 6.9\%$, which stays comfortably below a naive `10%` global alert threshold. Breaking telemetry down by slice immediately surfaces `exports` at `23.0%` (`DRIFT_ALERT`) and `7.21%` schema errors—while also applying a `min_samples >= 30` guard so a tiny `5`-request VIP slice doesn't page on-call on `1` bad response.

---

## Structured Comparison Matrix: Quality Signals & Alerting Thresholds

| Signal Category | Concrete Metrics | Coverage & Latency | Best Alerting Threshold | Common Blind Spot |
|---|---|---|---|---|
| **Deterministic Contracts** | JSON schema errors, empty responses, refusal regex, `p95` latency | `100%` of requests, `< 1s` | `SchemaErr > 2.0%` (min `N=30`) | Cannot tell if valid JSON contains a fluent hallucination |
| **Implicit User Behavior** | Immediate regenerate (`< 30s`), heavy user edit before accept, session abandon | `100%` of sessions, seconds–minutes | `Retry% > 12%` or `2x` baseline | Power users may regenerate to explore alternatives, not due to errors |
| **Explicit User Feedback** | Thumbs up/down, 1-click reason tags ("hallucinated", "outdated") | `1–3%` of requests, minutes | `NegFB% > 10.0%` (min `N=30`) | Selection bias: frustrated users click thumbs-down far more than happy users |
| **Async Sampled LLM-Judge** | Groundedness (faithfulness to RAG chunks), answer relevance | `1–10%` stratified sample + `100%` of NegFB | `Groundedness < 0.85` over 1h | Judge shares blind spots with generator if from same model family |
| **Downstream Business KPI** | Support ticket deflection, SQL query execution success, code compile rate | `100%` of workflows, minutes–hours | `Deflection < baseline - 5%` | Lagging indicator; other product changes can confound attribution |

---

## Constructed Engineering Scenario (Hypothetical Failure)

> [!NOTE]
> **Hypothetical Incident: Silent Quality Collapse in the `exports` Slice**
>
> **Context:** A SaaS analytics assistant handles `24,000` requests/day (`1,000` req/hr) across four equal slices: `billing`, `auth`, `search`, and `exports`. The team monitors global HTTP `5xx` (`0.1%`), global `p95` latency (`1,100 ms`), and global thumbs-down rate (`alert > 10%`).
>
> **What went wrong:** A backend team changes the CSV export API's date parameter from `start_date` to `from_date` without updating the LLM tool schema. Every `exports` query now triggers a malformed tool call or a hallucinated workaround, pushing `exports` negative feedback to `23.0%` and schema errors to `7.21%`.
>
> **Why alerts stayed silent:** Because `billing`, `auth`, and `search` remain healthy (`0.4%–3.6%` negative feedback), the global negative feedback rate is only `6.9%`—below the `10%` global threshold. The outage goes undetected for `14` hours (`3,500` `exports` requests $\times 23\% = 805$ failed user workflows) until an enterprise customer emails their account manager.
>
> **Remediation:**
> 1. Replace global-only quality alerts with per-slice alerts (`NegFB% > 10%` or `SchemaErr% > 2%` with `min_samples >= 30`).
> 2. Log `trace_id` + `release_fingerprint` + `slice_name` on every OpenTelemetry GenAI span.
> 3. Scrub PII (`EMAIL_RE`, `KEY_RE`) from the top `exports` failure clusters and promote them into the CI Tier 1 schema regression suite.

---

## Build it step by step

This pure-Python standard-library monitoring pipeline implements:
- `scrub_pii`: regex redaction of emails and API keys (`sk-...`) before any trace enters a shared eval backlog.
- `analyze_slices`: per-slice aggregation of `NegFB%`, `Retry%`, and `SchemaErr%` with a `min_samples=30` (`LOW_N`) guard to prevent noisy alerts on tiny slices.
- Failure clustering by `(slice_name, error_type, cluster_id)` returning sanitized top clusters for CI promotion.
- Unit tests verifying PII redaction, `LOW_N` guarding, `exports` drift detection, and `billing` health.

```python
import random
import re
from collections import defaultdict
from dataclasses import dataclass


EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
KEY_RE = re.compile(r"sk-[A-Za-z0-9]{12,}")


def scrub_pii(text: str) -> str:
    text = EMAIL_RE.sub("[REDACTED_EMAIL]", text)
    text = KEY_RE.sub("[REDACTED_KEY]", text)
    return text


@dataclass(frozen=True)
class TraceEvent:
    trace_id: str
    slice_name: str
    release_fp: str
    neg_fb: bool
    retry: bool
    schema_err: bool
    prompt_text: str
    cluster_id: str


def analyze_slices(events: list[TraceEvent], min_samples: int = 30) -> tuple[dict, list[tuple[str, int, str]]]:
    stats = defaultdict(lambda: {"n": 0, "neg_fb": 0, "retries": 0, "schema_err": 0})
    backlog: dict[str, int] = defaultdict(int)
    sample_prompt: dict[str, str] = {}

    for ev in events:
        st = stats[ev.slice_name]
        st["n"] += 1
        st["neg_fb"] += int(ev.neg_fb)
        st["retries"] += int(ev.retry)
        st["schema_err"] += int(ev.schema_err)
        if ev.neg_fb or ev.schema_err:
            sig = f"{ev.slice_name}:{'schema' if ev.schema_err else 'neg_fb'}:{ev.cluster_id}"
            backlog[sig] += 1
            if sig not in sample_prompt:
                sample_prompt[sig] = scrub_pii(ev.prompt_text)

    report = {}
    for s, st in sorted(stats.items()):
        n = st["n"]
        neg_r = st["neg_fb"] / n
        ret_r = st["retries"] / n
        sch_r = st["schema_err"] / n
        if n < min_samples:
            alert = "LOW_N"
        elif neg_r > 0.10 or sch_r > 0.02:
            alert = "DRIFT_ALERT"
        else:
            alert = "OK"
        report[s] = {"n": n, "neg_r": neg_r, "ret_r": ret_r, "sch_r": sch_r, "alert": alert}

    top_clusters = [
        (sig, cnt, sample_prompt[sig])
        for sig, cnt in sorted(backlog.items(), key=lambda x: -x[1])[:3]
    ]
    return report, top_clusters


def run_tests() -> None:
    # 1. PII scrubber strips emails and API keys before eval promotion
    raw = "Export failed for alice@acme.com using key sk-1234567890abcdef"
    scrubbed = scrub_pii(raw)
    assert "alice@acme.com" not in scrubbed and "sk-1234567890abcdef" not in scrubbed
    assert "[REDACTED_EMAIL]" in scrubbed and "[REDACTED_KEY]" in scrubbed

    # 2. Low sample guard prevents noisy alerts on tiny slices
    tiny = [TraceEvent(f"t{i}", "vip", "fp1", True, False, False, "hi", "c0") for i in range(5)]
    rep_tiny, _ = analyze_slices(tiny, min_samples=30)
    assert rep_tiny["vip"]["alert"] == "LOW_N"

    # 3. 1,000-event simulation with drift in 'exports'
    rng = random.Random(11)
    slices = ["billing", "auth", "search", "exports"]
    events: list[TraceEvent] = []
    for i in range(1000):
        s = rng.choice(slices)
        p_fail = 0.18 if s == "exports" else 0.04
        neg = rng.random() < p_fail
        retry = rng.random() < (p_fail * 0.8)
        schema_err = rng.random() < (0.05 if s == "exports" else 0.005)
        events.append(
            TraceEvent(
                trace_id=f"tr_{i:04d}",
                slice_name=s,
                release_fp="caa9df2d038d",
                neg_fb=neg,
                retry=retry,
                schema_err=schema_err,
                prompt_text=f"Run {s} for user{i}@example.com with sk-abcdef1234567890",
                cluster_id=f"cluster-{i % 4}",
            )
        )

    report, top_clusters = analyze_slices(events, min_samples=30)
    assert report["exports"]["alert"] == "DRIFT_ALERT"
    assert report["billing"]["alert"] == "OK"
    assert all("@" not in p and "sk-" not in p for _, _, p in top_clusters)

    print(f"{'Slice':<10} {'N':>5} {'NegFB%':>8} {'Retry%':>8} {'SchemaErr%':>11} {'Alert'}")
    for s in slices:
        r = report[s]
        print(f"{s:<10} {r['n']:>5} {r['neg_r']:>7.1%} {r['ret_r']:>7.1%} {r['sch_r']:>10.2%}  {r['alert']}")

    print("\nTop 3 sanitized failure clusters for CI regression set:")
    for sig, cnt, sample in top_clusters:
        print(f"  - {sig}: {cnt} occurrences | sample={sample!r}")
    print("All assertions passed!")


if __name__ == "__main__":
    run_tests()
```

**Observed output:**

```text
Slice          N   NegFB%   Retry%  SchemaErr% Alert
billing      277    3.6%    4.3%      0.36%  OK
auth         255    0.4%    2.0%      0.00%  OK
search       246    2.8%    3.3%      0.00%  OK
exports      222   23.0%   14.9%      7.21%  DRIFT_ALERT

Top 3 sanitized failure clusters for CI regression set:
  - exports:neg_fb:cluster-1: 16 occurrences | sample='Run exports for [REDACTED_EMAIL] with [REDACTED_KEY]'
  - exports:neg_fb:cluster-3: 13 occurrences | sample='Run exports for [REDACTED_EMAIL] with [REDACTED_KEY]'
  - exports:neg_fb:cluster-0: 11 occurrences | sample='Run exports for [REDACTED_EMAIL] with [REDACTED_KEY]'
All assertions passed!
```

By grouping failures by `(slice, failure_type, cluster)` and scrubbing PII before human review, engineers fix the root cause of `40` recurring failures at once instead of triaging `40` raw logs—without risking customer data leaks in Git.

### Walkthrough of the Slice Monitor & PII-Safe Promotion Pipeline

Every step in `analyze_slices` addresses a real-world observability failure mode:
- **Regex PII & secret scrubbing (`scrub_pii`)**: Replaces email addresses (`[REDACTED_EMAIL]`) and API keys (`[REDACTED_KEY]`) *before* storing sample prompts in `eval_backlog`, ensuring no customer credentials ever enter a CI dataset PR.
- **Slice-level aggregation**: Computes `NegFB%`, `Retry%`, and `SchemaErr%` independently for each `slice_name` (`billing`, `auth`, `search`, `exports`), preventing healthy slices from diluting a localized failure.
- **`min_samples=30` (`LOW_N`) guard**: Returns `"LOW_N"` instead of `"DRIFT_ALERT"` when a slice has fewer than `30` events, eliminating false pages on low-volume features or overnight traffic dips.
- **Deduplicated backlog clustering**: Groups failures by `(slice, error_type, cluster_id)` and ranks by frequency (`-x[1]`), so reviewers triage the highest-impact systemic bug first rather than reading duplicate logs.
- **Unit-test coverage**: Assertions verify that PII/secrets are stripped, `vip` with `5` events returns `LOW_N`, `exports` triggers `DRIFT_ALERT`, `billing` stays `OK`, and zero raw `@` or `sk-` strings appear in promoted clusters.

### Designing Low-Friction User Feedback Signals

Explicit thumbs-up/down buttons suffer from severe selection bias (`1–3%` click rate). To get high-signal feedback without annoying users:
1. **Capture implicit behavioral proxies automatically:** Log `regenerated_within_30s`, `edited_before_send`, `copied_code_block`, and `session_abandoned_after_turn` on the same `trace_id`. A user who copies a generated SQL query or accepts a code diff is giving a strong positive signal; a user who hits Regenerate twice is giving a strong negative signal.
2. **Ask for 1-click structured reason tags on thumbs-down:** When a user *does* click thumbs-down, show 3–4 compact chips (`Incorrect fact`, `Wrong format`, `Too slow`, `Refused valid request`). Those tags automatically route failures into the right cluster (`hallucination` vs. `latency` vs. `over-refusal`) for weekly triage.
3. **Stratify async LLM-as-judge sampling:** Instead of a flat `5%` random sample, evaluate `100%` of negative-feedback traces, `25%` of high-latency outliers, and `3%` of normal traffic—ensuring every judge dollar targets the highest-information traces.

### Weekly Error-Analysis & Promotion Cadence

A monitoring dashboard only improves quality if a human closes the loop every week:
1. **Automated nightly clustering:** Group all negative-feedback, retry, and schema-error traces by `(slice_name, error_type, semantic_cluster)` and run the PII/secret scrubber.
2. **30-minute weekly triage:** Each slice owner reviews the top `3–5` new failure clusters from the past 7 days, inspecting `5–10` scrubbed traces per cluster.
3. **Root-cause tagging:** Classify each cluster as *retrieval miss* (chunk not found), *prompt ambiguity* (wrong instruction followed), *schema/tool bug*, or *model limitation*.
4. **Promote to golden set:** For every confirmed bug, write a clear expected output or grading rubric and append the sanitized case to the versioned CI regression dataset.
5. **Track regression-set growth:** Measure how many production incidents were caught by tests promoted from prior incidents—proving the flywheel is compounding reliability over time.

---

## Common mistakes and debugging

- **Relying solely on thumbs-up/down:** Only `1–3%` of users click feedback buttons, and angry users over-index on thumbs-down. Always combine explicit feedback with implicit signals (immediate regenerate, copy rate, task completion).
- **Promoting raw production logs into Git without PII redaction:** User prompts often contain emails, API keys, or health/payment data. Run automated PII scrubbing and human review before adding any trace to a shared eval dataset.
- **Running an LLM-as-judge synchronously on 100% of production traffic:** This doubles latency and inference cost. Run LLM judges asynchronously on a `1–10%` stratified sample (plus `100%` of negative-feedback traces).
- **Alerting on raw counts instead of rates per slice:** Traffic drops overnight can make raw error counts look normal during a severe outage, while daytime spikes trigger false alarms. Alert on error/feedback *rates* with a minimum sample window (`min_samples >= 30`).
- **Sampling uniformly instead of stratifying by slice and outcome:** Uniform `5%` sampling misses rare high-risk slices (`0.5%` of traffic). Over-sample negative-feedback traces, high-latency outliers, and critical business slices.

---

## Interview practice

1. **Users rarely click thumbs-down in your AI coding assistant. How else can you measure answer quality in production?**
   <details>
   <summary>Model Answer</summary>

   Track implicit behavioral signals tied to `trace_id`: acceptance rate of suggested diffs, copy-to-clipboard events, immediate "regenerate" or follow-up correction turns ("no, I meant..."), time-to-next-query, and deterministic checks like syntax/lint pass rates on generated code. Combine those with asynchronous LLM-as-judge scoring on a stratified 5% sample.
   </details>

2. **How do you turn a production failure into a durable regression test without leaking customer data?**
   <details>
   <summary>Model Answer</summary>

   Export the failing `trace_id` (input, retrieved context, tool outputs, and expected behavior), run a PII/secret scrubber to redact or synthesize sensitive entities, cluster similar failures so you don't bloat the suite with duplicates, have a domain reviewer write the expected assertion, and append the sanitized case to the versioned regression dataset.
   </details>

3. **How do you monitor RAG groundedness in production without ground-truth labels?**
   <details>
   <summary>Model Answer</summary>

   Run an asynchronous LLM-as-judge (or NLI faithfulness classifier) on a stratified sample of traces, giving it *only* the retrieved chunks and the model's answer, and asking it to verify whether every claim in the answer is supported by the chunks. Track citation coverage (`%` of answers with valid doc IDs) and unsupported-claim rate over time by slice.
   </details>

4. **Why is a `min_samples` guard necessary for slice-level quality alerts?**
   <details>
   <summary>Model Answer</summary>

   Small slices (like a new feature or VIP tier receiving 5 requests/hour) have huge variance: 1 user clicking thumbs-down produces a `20%` negative feedback rate. Requiring `N >= 30` (or using a Wilson score lower bound) prevents false-positive pages while still catching sustained drift.
   </details>

5. **What OpenTelemetry attributes should every production LLM span carry?**
   <details>
   <summary>Model Answer</summary>

   Follow OpenTelemetry GenAI semantic conventions (`gen_ai.system`, `gen_ai.request.model`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, `gen_ai.response.finish_reasons`) plus your custom `release_fingerprint`, `slice_name`, `tenant_id` (hashed if needed), and `cache_hit` boolean so every quality or cost anomaly can be sliced immediately.
   </details>

6. **How do you handle a case where LLM-as-judge scores stay flat at 0.90, yet user thumbs-down rate doubles?**
   <details>
   <summary>Model Answer</summary>

   Trust user behavior over the automated judge: inspect the thumbs-down traces manually (error analysis). Common causes are latency/verbosity frustration, stale knowledge-base docs that look "grounded" to the judge, or a rubric blind spot—which you fix by updating the judge rubric and adding those traces to your golden set.
   </details>

7. **How do you prevent feedback-loop poisoning if a malicious user spams thumbs-down on valid answers?**
   <details>
   <summary>Model Answer</summary>

   Deduplicate feedback per `(user_id, trace_id)`, weight explicit feedback alongside implicit signals and async judge scores, and require human review before any clustered failure is promoted into the CI golden regression set.
   </details>

---

> [!cheatsheet] Monitoring Quality & Feedback Loops — Cheat Sheet
> - **Signals:** Deterministic (`100%` sync) + Implicit (retries, edits, abandons) + Explicit (thumbs) + Async Judge (`1–10%` sample)
> - **Slicing:** Track `NegFB%`, `Retry%`, `SchemaErr%`, and `p95` per domain slice (`billing`, `auth`, `exports`)
> - **Feedback Flywheel:** `Trace -> Scrub PII -> Cluster -> Label Expected Output -> Add to CI Regression Set`
> - **Trace Link:** Always attach `trace_id` and `release_fingerprint` to every feedback event

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Monitoring Quality and Feedback Loops Quiz](/practice/quiz/genai-26-04-monitoring-quality-and-feedback-loops/).

<details>
<summary><strong>1. Why is HTTP <code>200 OK</code> insufficient for monitoring an LLM endpoint?</strong></summary>

An LLM endpoint can return `200 OK` with low latency while producing hallucinations, policy violations, or off-topic answers.
</details>

<details>
<summary><strong>2. What is an example of an implicit quality signal in production?</strong></summary>

A user immediately clicking "Regenerate", re-asking the same question within 30 seconds, or abandoning a workflow without copying/accepting the output.
</details>

<details>
<summary><strong>3. Why should production LLM-as-judge evaluations run asynchronously on a sample rather than synchronously on every request?</strong></summary>

Running a judge synchronously adds significant latency to every user response and substantially increases token cost.
</details>

<details>
<summary><strong>4. What must happen before a failing production trace is committed to a CI regression dataset?</strong></summary>

PII and secrets must be scrubbed/anonymized, duplicates clustered, and the expected output or grading rubric verified by a reviewer.
</details>

<details>
<summary><strong>5. Why does slice-level monitoring catch regressions that global averages miss?</strong></summary>

A severe failure spike in a smaller slice (e.g., 20% of traffic) can be diluted below global alert thresholds by healthy high-volume slices.
</details>

<details>
<summary><strong>6. Why should every user feedback event store <code>trace_id</code> and <code>release_fingerprint</code>?</strong></summary>

So engineers can attribute feedback to the exact prompt, model snapshot, and retrieval index version that generated the response.
</details>

---

## References

- [OpenTelemetry GenAI Observability](https://opentelemetry.io/docs/specs/semconv/gen-ai/) — standard telemetry attributes for traces, tokens, and model responses.
- [Google SRE Book: Monitoring Distributed Systems](https://sre.google/sre-book/monitoring-distributed-systems/) — symptom-based alerting and signal selection.
- [Hamel Husain: Your AI Product Needs Evals](https://hamel.dev/blog/posts/evals/) — practical workflow for turning production traces into error-analysis clusters and regression tests.

---

## Summary

You now know how to monitor LLM quality beyond HTTP status codes using deterministic, implicit, explicit, and sampled-judge signals, detect slice-level drift, and close the feedback loop by promoting sanitized failure clusters into CI regression tests.

---

Previous: [Cost Controls: Caching, Routing and Budgets](../03-cost-controls-caching-routing-and-budgets/README.md) · Next: [Incident Response for LLM Applications](../05-incident-response-for-llm-applications/README.md) · Track overview: [Track: LLMOps in Production](../README.md)
