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

### Concrete numerical example: Why global averages hide slice drift

Suppose your assistant serves `1,000` requests/hour evenly across `4` slices (`~250` requests each):
- `billing`, `auth`, `search`: healthy at `~3%` negative feedback (`~22` bad responses across `750` requests)
- `exports`: degrades to `23%` negative feedback (`~51` bad responses out of `222` requests)

Across the whole app, negative feedback is $(22 + 51) / 1000 = 7.3\%$, which might stay below a naive `10%` global alert threshold. Breaking telemetry down by slice immediately surfaces `exports` at `23.0%` (`DRIFT_ALERT`) and `7.21%` schema errors.

### Signal taxonomy

| Signal Type | Examples | Volume | Latency to Signal |
|---|---|---|---|
| **Automated deterministic** | JSON schema failure, empty output, refusal regex, latency SLO | `100%` of requests | Real-time (`< 1s`) |
| **Implicit user behavior** | Immediate regenerate/retry, heavy user edit before send, session abandon | High (`10–30%`) | Seconds to minutes |
| **Explicit user feedback** | Thumbs up/down, 1-click reason tag ("hallucinated", "too slow") | Low (`1–3%`) | Minutes |
| **Async sampled judge** | LLM-as-judge groundedness/relevance on `5%` stratified sample | Configurable (`1–10%`) | Minutes to hours |

---

## Build it step by step

This pure-Python standard-library script simulates `1,000` production trace events across four slices, detects slice-level drift in `exports`, and deduplicates failing traces into prioritized clusters ready for promotion to the CI regression set.

```python
import random
from collections import defaultdict


def simulate_monitoring(n_events: int = 1000):
    rng = random.Random(11)
    slices = ["billing", "auth", "search", "exports"]
    stats = defaultdict(lambda: {"n": 0, "neg_fb": 0, "retries": 0, "schema_err": 0})
    eval_backlog = defaultdict(int)

    for i in range(n_events):
        s = rng.choice(slices)
        # Simulate drift in 'exports' slice
        p_fail = 0.18 if s == "exports" else 0.04
        neg = rng.random() < p_fail
        retry = rng.random() < (p_fail * 0.8)
        schema_err = rng.random() < (0.05 if s == "exports" else 0.005)

        st = stats[s]
        st["n"] += 1
        st["neg_fb"] += int(neg)
        st["retries"] += int(retry)
        st["schema_err"] += int(schema_err)

        if neg or schema_err:
            sig = f"{s}:{'schema' if schema_err else 'neg_fb'}:cluster-{i % 4}"
            eval_backlog[sig] += 1

    print(f"{'Slice':<10} {'N':>5} {'NegFB%':>8} {'Retry%':>8} {'SchemaErr%':>11} {'Alert'}")
    for s in slices:
        st = stats[s]
        neg_r = st["neg_fb"] / st["n"]
        ret_r = st["retries"] / st["n"]
        sch_r = st["schema_err"] / st["n"]
        alert = "DRIFT_ALERT" if neg_r > 0.10 or sch_r > 0.02 else "OK"
        print(f"{s:<10} {st['n']:>5} {neg_r:>7.1%} {ret_r:>7.1%} {sch_r:>10.2%}  {alert}")

    print("\nTop 3 failure clusters promoted to regression set:")
    for sig, count in sorted(eval_backlog.items(), key=lambda x: -x[1])[:3]:
        print(f"  - {sig}: {count} occurrences")


simulate_monitoring()
```

**Observed output:**

```text
Slice          N   NegFB%   Retry%  SchemaErr% Alert
billing      277    3.6%    4.3%      0.36%  OK
auth         255    0.4%    2.0%      0.00%  OK
search       246    2.8%    3.3%      0.00%  OK
exports      222   23.0%   14.9%      7.21%  DRIFT_ALERT

Top 3 failure clusters promoted to regression set:
  - exports:neg_fb:cluster-1: 16 occurrences
  - exports:neg_fb:cluster-3: 13 occurrences
  - exports:neg_fb:cluster-0: 11 occurrences
```

By grouping failures by `(slice, failure_type, cluster)` before human review, engineers fix the root cause of `40` recurring failures at once instead of triaging `40` raw logs.

---

## Common mistakes and debugging

- **Relying solely on thumbs-up/down:** Only `1–3%` of users click feedback buttons, and angry users over-index on thumbs-down. Always combine explicit feedback with implicit signals (immediate regenerate, copy rate, task completion).
- **Promoting raw production logs into Git without PII redaction:** User prompts often contain emails, API keys, or health/payment data. Run automated PII scrubbing and human review before adding any trace to a shared eval dataset.
- **Running an LLM-as-judge synchronously on 100% of production traffic:** This doubles latency and inference cost. Run LLM judges asynchronously on a `1–10%` stratified sample (plus `100%` of negative-feedback traces).
- **Alerting on raw counts instead of rates per slice:** Traffic drops overnight can make raw error counts look normal during a severe outage, while daytime spikes trigger false alarms. Alert on error/feedback *rates* with a minimum sample window.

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
