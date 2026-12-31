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

### Concrete numerical example: Per-request cost & cache break-even

Suppose:
- **Small model:** `$0.15` / 1M input tokens, `$0.60` / 1M output tokens
- **Large model:** `$2.50` / 1M input tokens, `$10.00` / 1M output tokens (with `50%` discount on cached prefix input tokens)
- **Simple query:** `900` input tokens (`500` system + `400` user), `180` output tokens
  - Large uncached: $(900 \times 2.50 + 180 \times 10.00) / 10^6 = \$0.00405$
  - Small with `500` cached prefix: $((400 + 250) \times 0.15 + 180 \times 0.60) / 10^6 = \$0.0002055$ (**~19.7x cheaper!**)
- **Semantic cache break-even:** If an embedding + vector lookup costs `$0.00005` per query, caching breaks even as soon as hit rate $h > 0.00005 / 0.00405 \approx 1.2\%$ on large-model queries, or $h > 0.00005 / 0.0002055 \approx 24.3\%$ on small-model queries.

---

## Build it step by step

This pure-Python standard-library simulation runs `2,000` requests through an exact FAQ cache, a complexity router (`simple` vs `complex`), prefix caching (`500` system-prompt tokens), and a `90%` daily budget downgrade guard.

```python
import hashlib
import random


MODELS = {
    "small": {"in_per_1m": 0.15, "out_per_1m": 0.60},
    "large": {"in_per_1m": 2.50, "out_per_1m": 10.00},
}


def call_cost(model: str, in_tok: int, out_tok: int, cached_in: int = 0) -> float:
    p = MODELS[model]
    uncached_in = in_tok - cached_in
    return (uncached_in * p["in_per_1m"] + cached_in * p["in_per_1m"] * 0.5 + out_tok * p["out_per_1m"]) / 1_000_000


def simulate_day(n_requests: int = 2000, daily_budget_usd: float = 12.0):
    rng = random.Random(42)
    exact_cache: dict[str, float] = {}
    baseline_cost = 0.0
    controlled_cost = 0.0
    cache_hits = 0
    routed_small = 0
    budget_downgrades = 0

    for i in range(n_requests):
        # 35% of queries repeat top-100 FAQs
        q_id = f"faq-{rng.randint(0, 99)}" if rng.random() < 0.35 else f"uniq-{i}"
        complexity = "simple" if rng.random() < 0.65 else "complex"
        in_tok, out_tok = (900, 180) if complexity == "simple" else (1800, 420)

        baseline_cost += call_cost("large", in_tok, out_tok)

        key = hashlib.sha256(q_id.encode()).hexdigest()[:16]
        if key in exact_cache:
            cache_hits += 1
            continue

        model = "small" if complexity == "simple" else "large"
        if controlled_cost >= daily_budget_usd * 0.90 and model == "large":
            model = "small"
            budget_downgrades += 1
        if model == "small":
            routed_small += 1

        cost = call_cost(model, in_tok, out_tok, cached_in=500)  # 500-token system prompt cached
        controlled_cost += cost
        exact_cache[key] = cost

    savings = (1 - controlled_cost / baseline_cost) * 100
    print(f"Requests: {n_requests} | Cache hits: {cache_hits} ({cache_hits/n_requests:.1%})")
    print(f"Routed to small: {routed_small} | Budget downgrades: {budget_downgrades}")
    print(f"Baseline cost (all large, uncached): ${baseline_cost:.2f}")
    print(f"Controlled cost (cache+route+cap):   ${controlled_cost:.2f} (saved {savings:.1f}%)")


simulate_day()
```

**Observed output:**

```text
Requests: 2000 | Cache hits: 577 (28.8%)
Routed to small: 918 | Budget downgrades: 0
Baseline cost (all large, uncached): $11.40
Controlled cost (cache+route+cap):   $4.27 (saved 62.6%)
```

Combining a `28.8%` cache hit rate with routing `simple` queries to the small model cut the daily bill from `$11.40` to `$4.27`—a `62.6%` reduction—without even hitting the `$10.80` (`90%`) budget-downgrade threshold.

---

## Common mistakes and debugging

- **Caching without user/tenant or bundle scoping:** Returning a cached answer containing Tenant A's private data to Tenant B is a P0 security breach. Always include `tenant_id` (for private RAG) and `release_fingerprint` in the cache key.
- **Putting dynamic timestamps or user IDs at the start of the system prompt:** This invalidates provider prefix KV caching on every single request. Put static instructions and tool schemas first, and dynamic context at the end.
- **Setting semantic cache similarity threshold too low (e.g., `0.80`):** "Cancel my order" and "Check my order" are close in embedding space but require opposite actions. Use high thresholds (`>= 0.95`) or exact normalized keys for action-taking queries.
- **Only alerting on monthly cloud billing emails:** Billing emails arrive 24–48 hours late. Track real-time token spend per tenant and per route in your gateway metrics.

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
