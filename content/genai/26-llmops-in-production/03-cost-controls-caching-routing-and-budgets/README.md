# Cost Controls: Caching, Routing and Budgets

**Track 26: LLMOps in Production · Lesson 4 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Caching has two layers: exact/semantic response cache and prefix KV cache.** Exact-match caching avoids the LLM call completely (`$0` output tokens), while provider prompt caching discounts repeated system/context prefixes by ~50–90%.
> 2. **Most requests do not need a frontier model.** Routing simple classification, extraction, and FAQ queries to a small model cuts per-token cost by `10x–20x` with no quality loss.
> 3. **Include the release fingerprint in every cache key.** Mixing cached responses across prompt or model versions causes silent stale-answer bugs.
> 4. **Budgets need soft and hard tiers.** Warn at `75%`, gracefully downgrade to a smaller model or shorter `max_tokens` at `90%`, and hard-cap or shed load at `100%` to prevent runaway bills.
> 5. **Watch out for retry storms and runaway agent loops.** A single unguarded `while` loop or aggressive retry policy can burn a monthly budget in minutes.

> [!key]
> Combine response and prefix caching, complexity-based model routing, and tiered spend budgets with graceful degradation—cutting LLM spend by 50–80% without hurting user-facing quality.

<!-- play: genai-cache-breakeven -->

## Why this matters

A prototype that costs `$0.02` per user session feels cheap until `50,000` daily users turn it into `$1,000/day` (`$30,000/month`). Worse, sending every trivial "reset my password" query to a frontier reasoning model wastes both money and latency.

Production teams control spend with three levers: **caching what can be cached**, **routing easy requests to cheaper models**, and **budgets and alerts** that degrade gracefully instead of failing catastrophically or bankrupting the team.

---

## How it works

Every request passes through a cost-control gateway before hitting an upstream model endpoint:

```mermaid
flowchart LR
    REQ["User Request"] --> BUD{"Tenant Budget < 90%?"}
    BUD -->|"Over 100%"| CAP["429 / Cached Fallback"]
    BUD -->|"90% - 100%"| SM["Downgrade to Small Model"]
    BUD -->|"< 90%"| CACHE{"Exact Cache Hit (key = bundle + query)?"}
    CACHE -->|"Hit"| RET["Return Cached Response ($0)"]
    CACHE -->|"Miss"| RTR{"Complexity Classifier"}
    RTR -->|"Simple"| SM
    RTR -->|"Complex"| LG["Frontier Model (with Prefix Cache)"]
```

### Prompt Layout for Prefix KV Caching

Provider prompt caches match from token `0` up to the first differing token. Putting any dynamic value (`current_timestamp`, `user_id`, or `retrieved_docs`) at the top of the prompt destroys the prefix cache hit rate:

```mermaid
flowchart LR
    P1["1. Static System Prompt (cached)"] --> P2["2. Tool Definitions (cached)"]
    P2 --> P3["3. Few-Shot Examples (cached)"]
    P3 --> D1["4. Dynamic RAG Chunks (uncached)"]
    D1 --> D2["5. User Query + Timestamp (uncached)"]
```

### Concrete numerical example: Per-request cost & cache break-even

Suppose:
- **Small model:** `$0.15` / 1M input tokens, `$0.60` / 1M output tokens
- **Large model:** `$2.50` / 1M input tokens, `$10.00` / 1M output tokens (with `50%` discount on cached prefix input tokens)
- **Simple query:** `900` input tokens (`500` system + `400` user), `180` output tokens
  - Large uncached: $(900 \times 2.50 + 180 \times 10.00) / 10^6 = \$0.00405$
  - Small with `500` cached prefix: $((400 + 250) \times 0.15 + 180 \times 0.60) / 10^6 = \$0.0002055$ (**~19.7x cheaper!**)
- **Semantic cache break-even:** If an embedding + vector lookup costs `$0.00005` per query, caching breaks even as soon as hit rate $h > 0.00005 / 0.00405 \approx 1.2\%$ on large-model queries, or $h > 0.00005 / 0.0002055 \approx 24.3\%$ on small-model queries.

---

## Structured Comparison Matrix: Cost-Control Levers

| Lever | Typical Savings | Latency Impact | Primary Risk | Required Guardrail |
|---|---|---|---|---|
| **Exact Response Cache** | `100%` on hits (often `20–40%` of FAQ traffic) | `-95%` (`< 10 ms` Redis lookup) | Serving stale or wrong-tenant data | Include `release_fingerprint` + `tenant_id` (for private RAG) in key |
| **Semantic Cache** | `15–35%` on paraphrased queries | `-85%` on hits; `+15 ms` on misses | False positives ("enable" vs. "disable") | High cosine threshold (`>= 0.95`) + exclude action/mutation intents |
| **Prefix / KV Prompt Cache** | `50–90%` on repeated system/tool tokens | Faster Time-To-First-Token (TTFT) | Prefix invalidation by dynamic headers | Put static instructions/tools first; dynamic context/timestamps last |
| **Complexity Model Router** | `60–85%` on routed simple queries | `-50%` to `-70%` faster generation | Under-routing hard queries to weak model | Validate router accuracy on Tier 2 slices + fallback on low confidence |
| **Tiered Spend Budgets** | Caps worst-case runaway spend | None until `90%` / `100%` tier | Abrupt `429` outages if only hard cap exists | `75%` warn -> `90%` soft downgrade to small model -> `100%` hard cap |

---

## Constructed Engineering Scenario (Hypothetical Failure)

> [!NOTE]
> **Hypothetical Incident: The Uncapped Agent Loop & Broken Prefix Cache**
>
> **Context:** An internal engineering copilot serves `4,000` sessions/day on a frontier model (`$2.50 / 1M` input, `$10.00 / 1M` output) with a `$200/day` soft budget alert—sent via daily billing email—and no per-session step cap.
>
> **What went wrong:**
> 1. An engineer adds `Current time: {iso_timestamp}` to line 1 of the `3,000`-token system prompt. That single change drops provider prefix cache hit rate from `88%` to `0%`, immediately doubling input token spend on every turn.
> 2. At 01:00 UTC, a flaky internal search tool returns `503` without a circuit breaker. An agent loop retries `tool_call -> error -> retry` for `40` turns per session across `300` queued background jobs (`12,000` extra LLM calls averaging `6,000` input + `400` output tokens each).
>
> **Impact Math:**
> - Loop cost: $12,000 \times (6,000 \times 2.50 + 400 \times 10.00) / 10^6 = 12,000 \times \$0.019 = \$228$ burned in `18` minutes.
> - Combined with the `0%` prefix cache hit rate across normal daytime traffic, the daily bill spikes from `$95/day` to `$460/day` before the billing email arrives 24 hours later.
>
> **Remediation:**
> 1. Move `{iso_timestamp}` to the final user message turn, restoring `88%` prefix cache hits.
> 2. Enforce a hard `max_steps = 8` and `max_session_usd = $0.25` in the agent harness.
> 3. Replace daily email alerts with real-time gateway `BudgetGuard` counters (`75%` warn, `90%` soft downgrade to small model, `100%` shed background jobs).

---

## Build it step by step

This pure-Python standard-library cost-control simulator implements:
- `call_cost`: exact token pricing with `50%` prefix cache discount on leading static tokens.
- `make_cache_key`: normalized query hashing scoped by `release_fingerprint` and `tenant_id` (for private RAG).
- `BudgetGuard`: 3-tier spend controller (`75%` warn, `90%` soft downgrade from `large` to `small`, `100%` hard cap).
- `simulate_day` + unit tests verifying tenant/fingerprint cache isolation, budget tiers, `62.6%` savings on a normal day, and graceful degradation + load shedding under a tight `$2.50` cap.

```python
import hashlib
import random
from dataclasses import dataclass


MODELS = {
    "small": {"in_per_1m": 0.15, "out_per_1m": 0.60, "cached_discount": 0.50},
    "large": {"in_per_1m": 2.50, "out_per_1m": 10.00, "cached_discount": 0.50},
}


def call_cost(model: str, in_tok: int, out_tok: int, cached_in: int = 0) -> float:
    p = MODELS[model]
    cached_in = min(cached_in, in_tok)
    uncached_in = in_tok - cached_in
    in_cost = (uncached_in + cached_in * (1.0 - p["cached_discount"])) * p["in_per_1m"]
    out_cost = out_tok * p["out_per_1m"]
    return (in_cost + out_cost) / 1_000_000


def make_cache_key(release_fp: str, tenant_id: str, query: str, is_private_rag: bool) -> str:
    scope = tenant_id if is_private_rag else "global"
    norm = " ".join(query.lower().strip().split())
    payload = f"{release_fp}:{scope}:{norm}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:16]


@dataclass
class BudgetGuard:
    daily_limit_usd: float
    spent_usd: float = 0.0

    def decide(self, requested_model: str) -> tuple[str, str]:
        ratio = self.spent_usd / self.daily_limit_usd if self.daily_limit_usd > 0 else 1.0
        if ratio >= 1.0:
            return "shed", "HARD_CAP_100%"
        if ratio >= 0.90 and requested_model == "large":
            return "small", "SOFT_DOWNGRADE_90%"
        if ratio >= 0.75:
            return requested_model, "WARN_75%"
        return requested_model, "OK"


def simulate_day(n_requests: int = 2000, daily_budget_usd: float = 12.0, release_fp: str = "caa9df2d038d") -> dict:
    rng = random.Random(42)
    exact_cache: dict[str, float] = {}
    guard = BudgetGuard(daily_limit_usd=daily_budget_usd)
    baseline_cost = 0.0
    cache_hits = 0
    routed_small = 0
    downgrades = 0
    shed_count = 0

    for i in range(n_requests):
        q_text = f"FAQ {rng.randint(0, 99)}" if rng.random() < 0.35 else f"Unique query {i}"
        tenant = f"tenant-{i % 10}"
        complexity = "simple" if rng.random() < 0.65 else "complex"
        in_tok, out_tok = (900, 180) if complexity == "simple" else (1800, 420)

        baseline_cost += call_cost("large", in_tok, out_tok)

        key = make_cache_key(release_fp, tenant, q_text, is_private_rag=False)
        if key in exact_cache:
            cache_hits += 1
            continue

        desired = "small" if complexity == "simple" else "large"
        model, action = guard.decide(desired)
        if action == "HARD_CAP_100%":
            shed_count += 1
            continue
        if action == "SOFT_DOWNGRADE_90%":
            downgrades += 1
        if model == "small":
            routed_small += 1

        cost = call_cost(model, in_tok, out_tok, cached_in=500)
        guard.spent_usd += cost
        exact_cache[key] = cost

    savings = (1.0 - guard.spent_usd / baseline_cost) * 100
    return {
        "n_requests": n_requests,
        "cache_hits": cache_hits,
        "routed_small": routed_small,
        "downgrades": downgrades,
        "shed_count": shed_count,
        "baseline_cost": baseline_cost,
        "controlled_cost": guard.spent_usd,
        "savings_pct": savings,
    }


def run_tests() -> None:
    # 1. Cache key isolates tenants for private RAG and isolates release fingerprints
    k_t1 = make_cache_key("fp1", "acme", "Reset  key ", is_private_rag=True)
    k_t2 = make_cache_key("fp1", "globex", "reset key", is_private_rag=True)
    k_fp2 = make_cache_key("fp2", "acme", "reset key", is_private_rag=True)
    assert k_t1 != k_t2
    assert k_t1 != k_fp2

    # Public FAQ normalizes whitespace and casing across tenants
    k_pub1 = make_cache_key("fp1", "acme", "  How to  reset? ", is_private_rag=False)
    k_pub2 = make_cache_key("fp1", "globex", "how to reset?", is_private_rag=False)
    assert k_pub1 == k_pub2

    # 2. Budget guard tiers
    g = BudgetGuard(daily_limit_usd=10.0, spent_usd=9.2)
    assert g.decide("large") == ("small", "SOFT_DOWNGRADE_90%")
    g.spent_usd = 10.0
    assert g.decide("small") == ("shed", "HARD_CAP_100%")

    # 3. Normal day simulation ($12 budget)
    res_norm = simulate_day(n_requests=2000, daily_budget_usd=12.0)
    assert res_norm["controlled_cost"] < res_norm["baseline_cost"] * 0.5
    assert res_norm["shed_count"] == 0

    # 4. Tight budget simulation ($2.50 budget triggers soft downgrade + hard cap)
    res_tight = simulate_day(n_requests=2500, daily_budget_usd=2.50)
    assert res_tight["downgrades"] > 0
    assert res_tight["shed_count"] > 0

    print(
        f"Normal day ($12 cap): hits={res_norm['cache_hits']}/{res_norm['n_requests']} "
        f"({res_norm['cache_hits']/res_norm['n_requests']:.1%}), "
        f"baseline=${res_norm['baseline_cost']:.2f}, controlled=${res_norm['controlled_cost']:.2f} "
        f"(saved {res_norm['savings_pct']:.1f}%)"
    )
    print(
        f"Tight cap ($2.50 cap): controlled=${res_tight['controlled_cost']:.2f}, "
        f"downgrades={res_tight['downgrades']}, shed={res_tight['shed_count']}"
    )
    print("All assertions passed!")


if __name__ == "__main__":
    run_tests()
```

**Observed output:**

```text
Normal day ($12 cap): hits=577/2000 (28.8%), baseline=$11.40, controlled=$4.27 (saved 62.6%)
Tight cap ($2.50 cap): controlled=$2.50, downgrades=275, shed=212
All assertions passed!
```

Combining a `28.8%` cache hit rate with routing `simple` queries to the small model cut the daily bill from `$11.40` to `$4.27`—a `62.6%` reduction—while under a tight `$2.50` cap, `BudgetGuard` gracefully downgraded `275` large-model requests before shedding `212` requests at `$2.50`.

### Walkthrough of the Cost-Control Gateway

The simulation models three layered defenses working together in request order:
- **Scoped `make_cache_key`**: Normalizes whitespace and casing (`" ".join(query.lower().strip().split())`) to maximize FAQ hit rates, while prepending `release_fp` (so new prompt/model releases never serve stale answers) and `tenant_id` whenever `is_private_rag=True` (preventing cross-tenant data leaks).
- **Prefix-discounted `call_cost`**: Clamps `cached_in = min(cached_in, in_tok)` and applies the `50%` provider discount only to the static leading tokens (`500` tokens in the simulation), while charging full price for dynamic input tokens and output tokens.
- **Tiered `BudgetGuard`**: Instead of a binary on/off switch, `BudgetGuard` warns at `75%`, downgrades `large` requests to `small` at `90%` (`SOFT_DOWNGRADE_90%`) to preserve availability, and only sheds load (`HARD_CAP_100%`) when `100%` of the daily budget is exhausted.
- **Unit-test coverage**: Assertions explicitly verify private-RAG tenant isolation, release-fingerprint isolation, public FAQ normalization, `90%` vs. `100%` budget transitions, and both normal-day (`> 50%` savings) and tight-cap (`downgrades > 0` and `shed_count > 0`) regimes.

### Token Accounting and Output-Token Leverage

When optimizing LLM spend, remember the asymmetry between input and output tokens:
- **Output tokens cost `3x–4x` more per token than input tokens** (`$10.00 / 1M` vs. `$2.50 / 1M` in our example) and dominate wall-clock latency because decoding is sequential.
- **Tightening `max_tokens` and response verbosity** ("Answer in 2–3 concise sentences" or structured JSON with short fields) often saves more money and p95 latency than trimming `200` input tokens.
- **Batching offline workloads:** Any non-interactive job (nightly document summarization, eval runs, bulk classification) should use provider Batch APIs (typically `50%` cheaper with 24-hour SLA) and run under a separate API key/budget pool so background jobs never exhaust interactive user rate limits.

### Production Cost-Governance Checklist

To keep unit economics predictable as traffic scales, enforce these five controls in your LLM gateway:
1. **Per-request token and step caps:** Set explicit `max_tokens` on every completion call and `max_steps` on every agent loop so a single malformed prompt cannot generate `16,000` runaway tokens.
2. **Real-time spend counters:** Increment Redis or in-memory atomic cost counters (`input_tokens * price_in + output_tokens * price_out`) on every response rather than waiting 24–48 hours for provider billing exports.
3. **Cache hit-rate observability:** Track `cache_hit_rate` and `prefix_cached_tokens / total_input_tokens` on your main dashboard; a sudden drop to `0%` usually signals a dynamic header accidentally placed at the top of the system prompt.
4. **Router calibration:** Periodically sample `5%` of queries routed to `small` and run them through `large` offline to verify that routing thresholds haven't degraded quality on evolving user phrasing.
5. **Graceful fallback templates:** When `HARD_CAP_100%` triggers for a free-tier or runaway tenant, return a clear, helpful fallback (e.g., top-3 vector search snippets or a cached FAQ match) instead of an opaque `500` error.

---

## Common mistakes and debugging

- **Caching without user/tenant or bundle scoping:** Returning a cached answer containing Tenant A's private data to Tenant B is a P0 security breach. Always include `tenant_id` (for private RAG) and `release_fingerprint` in the cache key.
- **Putting dynamic timestamps or user IDs at the start of the system prompt:** This invalidates provider prefix KV caching on every single request. Put static instructions and tool schemas first, and dynamic context at the end.
- **Setting semantic cache similarity threshold too low (e.g., `0.80`):** "Cancel my order" and "Check my order" are close in embedding space but require opposite actions. Use high thresholds (`>= 0.95`) or exact normalized keys for action-taking queries.
- **Only alerting on monthly cloud billing emails:** Billing emails arrive 24–48 hours late. Track real-time token spend per tenant and per route in your gateway metrics.
- **Forgetting `max_tokens` and `max_steps` caps on agent loops:** A single stuck loop or verbose chain-of-thought can burn thousands of output tokens per request—where output tokens cost `3x–4x` more than input tokens.

---

## Interview practice

1. **How do you structure a prompt to maximize provider prompt/prefix caching?**
   <details>
   <summary>Model Answer</summary>

   Place all static content—system instructions, tool definitions, and few-shot examples—at the very beginning of the prompt, and append dynamic per-request content (retrieved chunks, conversation history, timestamps, user query) at the end. Because prefix caches match from token 0 up to the first divergence, any dynamic token near the top invalidates the entire cache.
   </details>

2. **Your semantic cache has a 40% hit rate, yet support tickets about wrong answers are rising. What is the first thing you check?**
   <details>
   <summary>Model Answer</summary>

   Check the cosine similarity threshold and whether tenant/context variables are included in the cache key. A loose threshold (`< 0.92`) often conflates semantically similar but factually opposite queries (like "enable SSO" vs. "disable SSO"), and missing context keys can serve stale or wrong-tenant answers.
   </details>

3. **How do you build a complexity router that doesn't add 500ms of latency on its own?**
   <details>
   <summary>Model Answer</summary>

   Use ultra-fast signals first: deterministic rules (token count, presence of tool-calling keywords, intent classification from a `< 10 ms` DistilBERT/small classifier, or regex) rather than calling a large LLM to route to a small LLM. Only escalate to the frontier model when the fast classifier's confidence is below threshold or the task explicitly requires multi-step reasoning.
   </details>

4. **Why does a provider's prefix cache have a TTL (e.g., 5 minutes), and how does that affect low-traffic apps?**
   <details>
   <summary>Model Answer</summary>

   Prefix KV caches occupy expensive GPU HBM memory, so providers evict idle prefixes after ~5–10 minutes. If your service only receives 1 request every 15 minutes, prefix cache hit rate drops near 0%. In that regime, exact/semantic response caching in Redis or batching requests together yields far better savings.
   </details>

5. **How do you prevent a single enterprise tenant from exhausting your shared LLM rate limits and budget?**
   <details>
   <summary>Model Answer</summary>

   Enforce per-tenant token-bucket rate limits and per-tenant daily/monthly `BudgetGuard` quotas in the LLM gateway, separate from global provider limits. Pair this with priority queues so interactive user chats preempt background batch jobs when quotas tighten.
   </details>

6. **When is it worth paying for a small fine-tuned model instead of prompting a frontier model?**
   <details>
   <summary>Model Answer</summary>

   When you have high volume (`> 100k` requests/day) on a narrow, well-defined task (classification, entity extraction, SQL generation) with thousands of labeled examples, and the frontier prompt requires a huge `2,000+` token few-shot prefix. Fine-tuning bakes the examples into weights, cutting input tokens and per-token price by `10x–30x`.
   </details>

7. **How do you handle a budget hard-cap (`100%`) for paying enterprise customers vs. free-tier users?**
   <details>
   <summary>Model Answer</summary>

   Never apply a single global hard cap across all tiers. Separate budget pools by tier: free-tier users hit `SOFT_DOWNGRADE` at `80%` and `HARD_CAP` (cached/template fallback) at `100%`, while enterprise tenants have dedicated per-tenant caps with burst overage allowances and account-manager alerts rather than sudden `429` outages.
   </details>

---

> [!cheatsheet] Cost Controls: Caching, Routing & Budgets — Cheat Sheet
> - **Cache Key:** `(release_fingerprint, tenant_scope, normalized_query)` — never share private RAG caches across tenants
> - **Prefix Ordering:** Static system prompt + tools first; dynamic RAG + user turn last
> - **Routing:** Send classification/extraction/FAQ to small models (`10x–20x` cheaper); reserve frontier models for multi-step reasoning
> - **Budget Tiers:** `75%` alert -> `90%` downgrade to small model / cap `max_tokens` -> `100%` rate-limit or fallback

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Cost Controls: Caching, Routing and Budgets Quiz](/practice/quiz/genai-26-03-cost-controls-caching-routing-and-budgets/).

<details>
<summary><strong>1. What is the difference between an exact/semantic response cache and a provider prefix cache?</strong></summary>

A response cache returns the stored output and skips the LLM call completely (`$0` output tokens), whereas a prefix cache still runs generation but discounts repeated leading input tokens.
</details>

<details>
<summary><strong>2. Why must dynamic values like <code>current_timestamp</code> or <code>user_id</code> go at the end of a prompt?</strong></summary>

Prefix caches match from the first token onward; placing a changing value at the top breaks prefix matching for the rest of the prompt.
</details>

<details>
<summary><strong>3. What happens if you omit <code>release_fingerprint</code> from a response cache key?</strong></summary>

After deploying a prompt or model fix, users continue receiving stale responses generated by the old version until the cache TTL expires.
</details>

<details>
<summary><strong>4. Why is a 90% soft budget downgrade better than only having a 100% hard cutoff?</strong></summary>

Softly routing to a smaller model or capping `max_tokens` preserves service availability for users instead of abruptly returning `429` errors.
</details>

<details>
<summary><strong>5. When can semantic caching actually increase total cost?</strong></summary>

When the hit rate is below the break-even threshold, meaning you pay for embedding generation and vector search on every miss without saving enough LLM calls.
</details>

<details>
<summary><strong>6. Why are output tokens typically priced 3x–4x higher than input tokens?</strong></summary>

Input tokens are processed in parallel during prefill, whereas output tokens are generated sequentially one token at a time (memory-bandwidth bound).
</details>

---

## References

- [OpenAI Prompt Caching Guide](https://platform.openai.com/docs/guides/prompt-caching) — prefix matching mechanics and prompt layout rules.
- [Anthropic Prompt Caching](https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching) — cache breakpoints, TTLs, and cost discounts.
- [RouteLLM (LMSYS)](https://lmsys.org/blog/2024-07-01-routellm/) — routing queries between strong and weak models to cut inference cost.

---

## Summary

You now know how to combine response caching, prefix-friendly prompt layout, complexity-based model routing, and tiered spend budgets to slash production LLM costs while protecting availability.

---

Previous: [Rollouts, Canaries and Rollback](../02-rollouts-canaries-and-rollback/README.md) · Next: [Monitoring Quality and Feedback Loops](../04-monitoring-quality-and-feedback-loops/README.md) · Track overview: [Track: LLMOps in Production](../README.md)
