# Evaluation, Safety and Production Questions

**Track 29: AI Engineer Interview Prep · Lesson 5 of 6** · **Estimated Time:** ~30 min reading · 40 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **An AI feature without an offline eval suite is unshippable.** Combine deterministic checks (JSON schema, regex, exact/tool match) with calibrated LLM-as-judge rubrics run in CI before every prompt or model change.
> 2. **LLM-as-judge has known biases that interviewers test:** position bias (prefers first/second option), verbosity bias, and self-preference—mitigate with pairwise swap, binary/low-scale rubrics, and human-label calibration.
> 3. **Production LLM gateways need resilience primitives:** token-bucket rate limits (per-tenant TPM/RPM), 3-state circuit breakers (`CLOSED -> OPEN -> HALF_OPEN`), timeouts, and fallback model routing.
> 4. **Optimize unit economics systematically:** prompt caching (up to 90% discount on repeated system/RAG prefixes), semantic/exact caching, model routing (small model for easy queries), and `max_tokens` caps.
> 5. **Monitor both system health and quality drift:** track `TTFT`, `TPOT`, `p95` latency, cost per task, guardrail trigger rate, and user correction/thumbs signals.

> [!key]
> In production rounds, strong candidates treat prompts and model versions like code deployments: gated by offline regression evals, protected by circuit breakers and token budgets, and observed with slice-level telemetry.

<!-- play: genai-agent-breaker -->

## What it will cover

- Questions with worked answers
- Cost, latency and monitoring follow-ups
- Follow-ups interviewers add

---

## Why this matters

Shipping a prototype is easy; keeping an AI service accurate, fast, affordable, and safe at 100k+ requests/day is what separates senior AI engineers from hobbyists. Interviewers use this round to test whether you have operated real systems: *How do you catch a silent quality regression when an API provider updates a model? What happens when your primary LLM provider returns 429s or 503s for 10 minutes? How do you cut monthly inference spend by 60% without tanking accuracy?*

---

## How it works

### 1. The Offline-to-Online Evaluation Flywheel

```mermaid
flowchart LR
    G["Golden Dataset (200+ cases + edge slices)"] --> CI["CI Eval Gate: Deterministic + Calibrated Judge"]
    CI -->|"Pass"| DEP["Canary / Production Deployment"]
    CI -->|"Regression"| BLK["Block Deploy"]
    DEP --> MON["Online Telemetry: TTFT, p95, Cost, User Edits"]
    MON -->|"Sample Failures & Drift"| G
```

### 2. Resilient LLM Gateway & Circuit Breaker State Machine

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN: "failures >= threshold (route to fallback model)"
    OPEN --> HALF_OPEN: "recovery_timeout elapsed (send 1 probe)"
    HALF_OPEN --> CLOSED: "probe succeeds (reset failures)"
    HALF_OPEN --> OPEN: "probe fails (reset timer)"
```

### Answer-Depth Rubric Matrix

| Production Topic | Weak (1) | Mid (2) | Senior (3) | Bar-Raiser (4) |
|---|---|---|---|---|
| **Offline Evals & Judges** | "Eyeball 10 outputs before shipping" | "Use GPT-4 to score 1–5" | Uses deterministic checks first + binary/anchored LLM judge calibrated against human labels | Mitigates judge position/verbosity bias, tracks Cohen's $\kappa$ agreement, and gates CI on slice metrics |
| **Latency & Streaming** | "Use a faster model" | "Stream tokens with SSE" | Separates TTFT (prefill) vs TPOT (decode), uses prompt caching and parallel retrieval | Tunes speculative/quantized serving, semantic cache hit rates, and hedged requests on tail p99 |
| **Cost Optimization** | "Use a cheaper model everywhere" | "Shorten the prompt" | Uses tiered routing (classifier -> 8B vs 70B/frontier), prompt caching, and output token caps | Calculates unit cost per completed task, optimizes cache-prefix stability, and batches offline jobs |
| **Safety & Guardrails** | "Ask the model to be safe" | "Add a regex blocklist" | Places deterministic PII redaction, schema validation, and input/output classifiers at gateway boundaries | Designs defense-in-depth with latency budgets (<30 ms guardrails), audit logs, and red-team regression tests |

### Worked Quantitative Drill: Prompt Caching & Tiered Routing Economics

Suppose a support assistant handles **1,000,000 requests/month**, each with:
- `8,000` input tokens (`6,000` shared system prompt + policy prefix, `2,000` user ticket/RAG)
- `500` output tokens
- Frontier pricing: `$2.50 / 1M` uncached input, `$0.25 / 1M` cached input, `$10.00 / 1M` output.

1. **Baseline (no caching, all frontier):**
   - Input: $\frac{8000 \times 2.50}{10^6} = \$0.02000$/req
   - Output: $\frac{500 \times 10.00}{10^6} = \$0.00500$/req
   - Total: `$0.02500`/req -> **`$25,000/month`**.
2. **With Prompt Caching (6,000 prefix tokens cached at 90% off):**
   - Input: $\frac{2000 \times 2.50 + 6000 \times 0.25}{10^6} = \$0.00500 + \$0.00150 = \$0.00650$/req
   - Output: `$0.00500`/req
   - Total: `$0.01150`/req -> **`$11,500/month`** (54% savings with zero quality loss).
3. **Add Tiered Routing (70% easy tickets routed to a small model at `$0.15/1M` in, `$0.60/1M` out):**
   - Small-model cost $\approx \$0.00150$/req; blended cost drops to **`~$4,500/month`** (82% total savings).

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical): The Retry Storm Outage**
>
> **Assumptions:** A production AI gateway serves 150 RPS using an external LLM API. No circuit breaker or per-tenant token bucket is configured; every `429`/`503` triggers 5 immediate synchronous retries.
>
> **Failure:** During a 4-minute upstream provider brownout, 30% of requests return `503`. Synchronous retries amplify outbound traffic by ~3x, exhausting the gateway's worker thread pool and causing `p95` latency to spike from `1.2s` to `28s`—taking down unrelated health checks.
>
> **Root Cause:** Unbounded synchronous retries without exponential backoff/jitter or a circuit breaker turned a partial upstream slowdown into a self-inflicted cascading outage.
>
> **Remediation:** Add a 3-state `CircuitBreaker` (`failure_threshold=5`, `recovery_timeout=15s`) that fast-fails over to a secondary model/provider when `OPEN`, enforce exponential backoff with full jitter (`max_retries=2`), and apply per-tenant `TokenBucket` rate limits at the edge.

---

## Build it step by step

Let's implement a pure-Python **Production LLM Gateway Toolkit**: a `TokenBucket` rate limiter, a 3-state `CircuitBreaker`, percentile latency tracker (`p50`/`p95`), and cached vs uncached request cost calculator.

```python
from dataclasses import dataclass


@dataclass
class TokenBucket:
    capacity: float
    refill_per_sec: float
    tokens: float
    last_ts: float

    def allow(self, cost: float, now: float) -> bool:
        elapsed = max(0.0, now - self.last_ts)
        self.tokens = min(self.capacity, self.tokens + elapsed * self.refill_per_sec)
        self.last_ts = now
        if self.tokens >= cost:
            self.tokens -= cost
            return True
        return False


class CircuitBreaker:
    def __init__(self, failure_threshold: int = 3, recovery_timeout: float = 30.0) -> None:
        self.failure_threshold = failure_threshold
        self.recovery_timeout = recovery_timeout
        self.state = "CLOSED"
        self.failures = 0
        self.opened_at = 0.0

    def allow_request(self, now: float) -> bool:
        if self.state == "CLOSED":
            return True
        if self.state == "OPEN":
            if now - self.opened_at >= self.recovery_timeout:
                self.state = "HALF_OPEN"
                return True
            return False
        return True

    def record_success(self) -> None:
        self.failures = 0
        self.state = "CLOSED"

    def record_failure(self, now: float) -> None:
        self.failures += 1
        if self.state == "HALF_OPEN" or self.failures >= self.failure_threshold:
            self.state = "OPEN"
            self.opened_at = now


def percentile(values: list[float], p: float) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    return s[int(round((p / 100.0) * (len(s) - 1)))]


def request_cost_usd(
    input_tokens: int,
    cached_tokens: int,
    output_tokens: int,
    in_per_1m: float = 2.50,
    cached_per_1m: float = 0.25,
    out_per_1m: float = 10.00,
) -> float:
    uncached = max(0, input_tokens - cached_tokens)
    return (uncached * in_per_1m + cached_tokens * cached_per_1m + output_tokens * out_per_1m) / 1_000_000.0


def run_tests() -> None:
    bucket = TokenBucket(1000.0, 100.0, 1000.0, 0.0)
    assert bucket.allow(600.0, 0.0) is True
    assert bucket.allow(600.0, 1.0) is False
    assert bucket.allow(600.0, 2.0) is True

    cb = CircuitBreaker(failure_threshold=2, recovery_timeout=10.0)
    assert cb.allow_request(0.0) is True
    cb.record_failure(1.0)
    cb.record_failure(2.0)
    assert cb.state == "OPEN"
    assert cb.allow_request(5.0) is False
    assert cb.allow_request(12.0) is True
    assert cb.state == "HALF_OPEN"
    cb.record_success()
    assert cb.state == "CLOSED"

    latencies = [180, 210, 240, 290, 310, 350, 420, 480, 790, 1450]
    p50, p95 = percentile(latencies, 50), percentile(latencies, 95)
    assert p50 <= p95

    cost_no_cache = request_cost_usd(8000, 0, 500)
    cost_cached = request_cost_usd(8000, 6000, 500)
    assert cost_cached < cost_no_cache

    print(f"Latency p50={p50}ms, p95={p95}ms")
    print(f"Cost uncached=${cost_no_cache:.5f} vs cached=${cost_cached:.5f}")
    print("All Lesson 04 assertions passed.")


if __name__ == "__main__":
    run_tests()
```

Observed output:

```text
Latency p50=310ms, p95=1450ms
Cost uncached=$0.02500 vs cached=$0.01150
All Lesson 04 assertions passed.
```

---

## Common mistakes and debugging

1. **Breaking prompt-cache prefix stability:** Putting a dynamic timestamp, `request_id`, or user name at the very top of the system prompt invalidates the KV prefix cache on every request. Always place static instructions and few-shot examples *first*, and dynamic per-request context *last*.
2. **Using an uncalibrated 1–10 LLM judge score:** Models struggle to distinguish a `6` from a `7`. Use binary (`PASS`/`FAIL`) or 3-level anchored rubrics (`0/1/2`) and validate judge agreement against 50–100 human-labeled examples.
3. **Logging raw prompts containing PII/secrets:** Production traces are invaluable for debugging, but logging unredacted emails, SSNs, or API keys violates privacy/compliance. Run deterministic PII scrubbing before persisting traces.
4. **Measuring only average latency instead of `p95`/`p99` and `TTFT`:** A `1.5s` average hides a `12s` `p99` tail caused by long outputs or provider throttling.
5. **Pinning to floating model aliases (e.g., `-latest`) without canary evals:** Silent upstream weight updates can alter formatting or refusal rates overnight; pin immutable model snapshots and run your eval suite before upgrading.

---

## Interview practice

<details>
<summary><strong>1. How do you design an LLM-as-judge evaluation so you can actually trust its scores?</strong></summary>

First, handle everything deterministic with code (JSON validity, regex, citation IDs, tool calls). For subjective quality, use a binary or 3-point anchored rubric with explicit failure examples, run pairwise comparisons in both `(A, B)` and `(B, A)` orders to cancel position bias, and measure agreement (Cohen's $\kappa$ or F1) against a human-labeled calibration set.
</details>

<details>
<summary><strong>2. Follow-up: What if the LLM judge is too slow or expensive to run on every PR?</strong></summary>

Run a fast deterministic + small-slice smoke suite (50–100 critical cases) on every PR, and run the full 500+ case judge suite nightly or before release. You can also distill the frontier judge into a smaller, cheaper fine-tuned classifier once you have 1,000+ labeled judge decisions.
</details>

<details>
<summary><strong>3. How do you reduce p95 latency in a RAG + LLM service without hurting quality?</strong></summary>

1. Stream tokens via SSE to cut perceived wait (`TTFT` instead of full generation time).
2. Put static system prompts and few-shot examples first to hit prompt caching.
3. Parallelize independent I/O (BM25 + dense search + guardrail pre-checks).
4. Route simple queries to a smaller, faster model and cap `max_tokens`.
</details>

<details>
<summary><strong>4. Explain how a Circuit Breaker protects an AI service during an upstream LLM outage.</strong></summary>

In `CLOSED` state, requests go to the primary provider. Once consecutive/windowed failures exceed a threshold, the breaker trips `OPEN` and immediately routes traffic to a fallback (secondary provider, smaller local model, or graceful cached/degraded response) without waiting on timeouts. After `recovery_timeout`, it enters `HALF_OPEN` to send a probe request and closes if healthy.
</details>

<details>
<summary><strong>5. How do you detect silent quality drift in production when users don't click thumbs-down?</strong></summary>

Track **implicit behavioral signals**: user regeneration/retry rate, copy-or-edit distance (how much users rewrite a draft), conversation abandonment rate, tool-error rate, and output length/refusal rate distributions. Sample 1–2% of production traffic daily for automated judge + human audit.
</details>

<details>
<summary><strong>6. What is semantic caching, and when does it backfire?</strong></summary>

Semantic caching embeds incoming queries and returns a cached response if cosine similarity exceeds a high threshold (e.g., `0.95+`). It works great for repetitive FAQ queries, but backfires on **personalized, time-sensitive, or multi-tenant** queries (e.g., *"What is my account balance?"*) unless scoped strictly by `tenant_id`/`user_id` and excluded for stateful intents.
</details>

<details>
<summary><strong>7. How do you defend against prompt injection and PII leakage at the gateway without adding 500ms of latency?</strong></summary>

Run fast deterministic checks (<5 ms) synchronously—Unicode normalization, PII regex/NER redaction, strict JSON schema validation, and pre-retrieval ACLs—while running heavier classifier guardrails in parallel with retrieval or asynchronously for audit/circuit-breaking.
</details>

---

> [!cheatsheet] Evaluation, Safety & Production Quick Reference
> ### 1. Evaluation Pyramid
> - **Deterministic:** Schema, types, regex, tool-call match (fast, zero variance).
> - **Calibrated Judge:** Binary/3-point rubric, swapped pairwise order, human-calibrated.
> - **Online Signals:** `TTFT`, `p95`, cost/task, retry/edit rate, guardrail hits.
>
> ### 2. Production Resilience & Cost
> - **Gateway:** `TokenBucket` (TPM/RPM) + `CircuitBreaker` (`CLOSED`/`OPEN`/`HALF_OPEN`) + fallback model.
> - **Cost Levers:** Prompt caching (static prefix first), tiered routing (8B vs frontier), semantic cache (stateless FAQs only).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Evaluation, Safety and Production Questions Quiz](/practice/quiz/genai-29-04-evaluation-safety-and-production-questions/).

<details>
<summary><strong>1. Why should static system instructions be placed at the very beginning of the prompt?</strong></summary>

Prefix-based prompt caching reuses KV states only for matching leading tokens; placing dynamic timestamps or user IDs first breaks the cache on every request.
</details>

<details>
<summary><strong>2. What does the HALF_OPEN state in a circuit breaker do?</strong></summary>

After `recovery_timeout` elapses, it allows a single probe request through to test if the upstream provider has recovered before returning to `CLOSED`.
</details>

<details>
<summary><strong>3. Name two common biases of LLM-as-judge and how to mitigate them.</strong></summary>

Position bias (mitigate by swapping A/B order) and verbosity bias (mitigate with explicit binary/anchored rubrics and length-neutral criteria).
</details>

<details>
<summary><strong>4. Why are unbounded synchronous retries dangerous during an upstream LLM brownout?</strong></summary>

They multiply request volume during a degraded period, exhausting worker pools and causing cascading latency spikes and outages.
</details>

<details>
<summary><strong>5. True or False: Semantic caching is safe to enable globally across all multi-tenant user queries.</strong></summary>

False. Caching personalized or tenant-specific responses globally leaks data or returns stale user state; semantic caches must be scoped or restricted to public stateless queries.
</details>

<details>
<summary><strong>6. What is the difference between TTFT and TPOT?</strong></summary>

TTFT (Time To First Token) measures prefill + queue wait until the first token streams; TPOT (Time Per Output Token) measures decode speed between subsequent tokens.
</details>

---

## References

- [Zheng et al. — Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena](https://arxiv.org/abs/2306.05685) — analysis of position, verbosity, and self-enhancement biases.
- [Hamel Husain — Your AI Product Needs Evals](https://hamel.dev/blog/posts/evals/) — practical engineering guide to building eval flywheels.
- [NIST AI Risk Management Framework (AI RMF 1.0)](https://www.nist.gov/itl/ai-risk-management-framework) — measurement, monitoring, and governance controls.

---

## Summary

Production AI engineering is about closing the loop: gate deployments with deterministic and calibrated offline evals, protect live traffic with token buckets, circuit breakers, and fallback routing, cut unit costs with prefix caching and tiered routing, and feed production failures back into your golden dataset.

---

Previous: [Agent and Tool-Use Questions](../03-agent-and-tool-use-questions/README.md) · Next: [Mock Interview: A Design Round and a Coding Round](../05-mock-interview-a-design-round-and-a-coding-round/README.md) · Track overview: [Track: AI Engineer Interview Prep](../README.md)
