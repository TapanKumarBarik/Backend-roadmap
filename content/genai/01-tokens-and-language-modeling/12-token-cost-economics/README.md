# Module 12: Token Cost Economics

> **Prerequisites:** [Module 07: Comparing Tokenizers Across Models](../07-comparing-tokenizers-across-models/README.md), [Module 11: Context Windows Explained](../11-context-windows-explained/README.md)  
> **Estimated Reading Time:** 25 minutes  
> **Target Audience:** AI Platform Architects, FinOps Engineers, Backend Engineering Leads

> [!TIP]
> **The Golden Rule of Token Cost Economics**  
> Output tokens cost several times more than input tokens (5x on the two providers' pricing pages read for this lesson), while **cached input costs a small fraction of the normal input price** (0.025x to 0.1x). Financial optimization is an architectural discipline: keep the prompt prefix stable so the cache hits, constrain output length with schemas, and send work that can wait to the Batch APIs (50% off on both providers read).

---

## 1. Visual Mental Models & Billing Mechanics

Hosted LLM APIs such as OpenAI's and Anthropic's (the two whose pricing pages were read for this lesson) bill with an asymmetric formula:

$$\text{Total Cost} = \left(N_{\text{uncached\_in}} \times P_{\text{in}}\right) + \left(N_{\text{cached\_in}} \times P_{\text{cached}}\right) + \left(N_{\text{out}} \times P_{\text{out}}\right)$$

Where $P_{\text{out}} > P_{\text{in}} > P_{\text{cached}}$ (and some providers add a fee to write the cache, as Section 3 shows).

### Why Output Tokens Cost More Than Input Tokens

Providers do not publish their costs, but the usual technical explanation is how the two phases use the hardware (a general account, not a statement about any provider's accounting):
1. **Input phase (prefill):** The prompt is processed in parallel, as large matrix-matrix multiplications that keep the GPU's arithmetic units busy.
2. **Output phase (decoding):** Tokens are generated one at a time. Each step reads the model weights (and the KV cache) from GPU memory to produce a single token, so it is typically limited by memory bandwidth (Lesson 08's Section 6 estimates the read time of the output matrix alone).

```mermaid
sequenceDiagram
    autonumber
    participant App as App Gateway
    participant Cache as KV Cache Store
    participant GPU as GPU Cluster

    App->>Cache: Evaluate 4k-token prefix
    alt Cache Hit (Exact Prefix)
        Cache-->>GPU: Reuse KV tensors (cache-read rate, a fraction of input)
    else Cache Miss
        GPU->>Cache: Full prefill at the input rate (+ cache write where charged)
    end
    GPU-->>App: Sequential decode at the output rate -> stream output
```

---

## 2. Prompt Caching: The Prefix-Match Requirement

Prompt caching lowers cost by reusing already-computed attention state (the KV cache of Lesson 11) across requests. Both providers read for this lesson require an **exact prefix match**:

**Step 1: Optimal Prompt Layout (Cache HIT)**

```mermaid
flowchart TD
    O1["1. Stable System Prompt (2,500 Tokens)"] --> O2["2. Fixed Few-Shot Examples (1,500 Tokens)"]
    O2 --> O3["3. Reused RAG Doc (8k) -> 4. Dynamic Query (150)"]
```

**Step 2: Broken Prompt Layout (Cache MISS)**

```mermaid
flowchart TD
    B1["1. Dynamic Timestamp / Session ID (20 Tokens)"] --> B2["2. Stable System Prompt (2,500 Tokens)"]
    B2 --> B3["3. Fixed Few-Shot (1,500) -> 4. RAG Doc (8k) [Reprocessed!]"]
```

> [!WARNING]
> Dynamic content at the top of a prompt (a timestamp, a random request ID, a per-user header) makes every request's prefix different, so the cache cannot match anything after it and the whole prompt is processed and billed at the full input rate (or worse, see Section 4).

---

## 3. Pricing Structure (and Why This Lesson Shows No Price List)

Model names and prices change every few months; a table of dollar figures in a lesson is wrong soon after it is written. What changes slowly is the **structure**. This is what the providers' own pages said when read on 2026-12-23 (check them again, they are the source of truth):

| Structure | [Anthropic pricing page](https://platform.claude.com/docs/en/about-claude/pricing) | [OpenAI pricing page](https://developers.openai.com/api/docs/pricing) |
| :--- | :--- | :--- |
| **Output price vs input price** | 5x for every model in its table | 5x for each of the four standard-tier models in its short-context table |
| **Cached input (cache read)** | 0.1x of base input for most models; 0.05x or 0.025x for some newer ones ("What a cache hit costs depends on the model") | 0.05x or 0.1x of input in the same table |
| **Cache write** | 1.25x (5-minute) or 2x (1-hour) of base input: a surcharge for storing a prefix | The page read did not list a separate write fee |
| **Batch API** | 50% off input and output | 50% off Standard |
| **Other modifiers** | A newer tokenizer (Claude 4.7 and later) "produces approximately 30% more tokens for the same text"; one model's price depends on prompt length (above 100,000 tokens) | Long-context requests (above 272K input tokens) are billed at higher rates; other tiers (fast, flex, background) change the price |

Three lessons from the structure, none of which depends on a dollar figure:

1. **Output is expensive per token** (5x at both providers), so cutting 100 output tokens saves more than cutting 100 input tokens.
2. **A cache hit is cheap, a cache write can be dearer than no cache** (Anthropic's 1.25x write surcharge). Caching pays only when the same prefix is read again.
3. **A different tokenizer is a price change.** Anthropic's own page says its newer tokenizer produces about 30% more tokens for the same text, which raises the cost of the same prompt even at an unchanged per-token price. This is Lesson 07's golden rule, stated by a vendor.

The two providers' *caching rules* are consistent with Section 2: Anthropic's documentation says "Cache hits require 100 percent identical prompt segments" and OpenAI's says "Cache reuse requires the entire rendered prefix to match". Minimum sizes differ by model (Anthropic: 512 to 4,096 tokens depending on the model; OpenAI: 1,024 for the newest models and "varies by request settings for earlier models"): a shorter prompt is processed without caching and no error is returned.

---

## 4. Worked Example: The Cache-Busting Line at the Top of a Prompt

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumptions).** An application sends, on every request, a fixed 14,000-token protocol document, then about 250 tokens that change per request, and gets about 400 tokens back. It relies on prompt caching with the multipliers assumed in Section 5: cache read 0.1x, cache write 1.25x, output 5x. A change adds a line at the very top of the prompt: `System Audit: RequestID=<random id> Timestamp=<now>`. Every request now starts with different text.

**The arithmetic** (the program in Section 5 prints it; units are "input-token equivalents"):

| Situation | Per request | Relative |
| :--- | ---: | ---: |
| Warm cache: 250 fresh + 14,000 x 0.1 read + 400 x 5 out = 250 + 1,400 + 2,000 | 3,650 | 1.00x |
| No caching at all: 14,250 + 400 x 5 | 16,250 | 4.45x |
| Prefix changes every call, and the request still asks to cache it: 250 + 14,000 x 1.25 write + 2,000 | 19,750 | **5.41x** |

The last row is the unpleasant one: when the prefix differs on every call, nothing is ever read from the cache, and if the request still marks the prefix for caching, each call pays the cache-write surcharge as well. The bill is *higher than with caching switched off*.

```mermaid
sequenceDiagram
    autonumber
    participant App as Application
    participant Prov as Provider cache
    participant Bill as Usage and billing

    App->>Prov: Request: [audit line with a new ID] + 14,000-token document
    Note over Prov: Prefix differs from every stored prefix at the first token
    Prov-->>App: Response
    Prov->>Bill: 0 cache-read tokens, 14,000 cache-write tokens
    Note over Bill: 5.41x the warm-cache cost per request
```

### What Went Wrong, and the Fix

- **The flaw**: per-request data (IDs, timestamps, user names) placed *before* the stable content, so the stable content could never match a stored prefix.
- **The fix**:
  1. Put stable content first (system prompt, tools, documents) and per-request data last. Pass request IDs for logging in headers or metadata, not in the prompt.
  2. Watch the usage fields of every response: cache-read tokens for Anthropic (`cache_read_input_tokens`), and `prompt_tokens_details.cached_tokens` for OpenAI. A cache-read share that falls to zero is the alarm. Section 5 turns those fields into a hit ratio.
  3. Test it: a CI check that renders two requests with different per-request data and asserts the first N tokens of the two prompts are identical.

---

## 5. Runnable Python Example: Cost Units and Cache-Hit Ratio

The program below uses only the standard library, so the Run button on it runs it in your browser. The rates are assumptions (relative multipliers), not any provider's prices. The output shown was produced by running it.

### Python (`token_cost_telemetry.py`)

```python
"""
token_cost_telemetry.py
Turns the `usage` object of an LLM response into "input-token equivalents" and a cache-hit ratio.
It uses RELATIVE multipliers (assumptions, see RATES) instead of dollar prices, because prices
and model names change; plug in your provider's current multipliers. Standard library only.
"""
from dataclasses import dataclass
from typing import Any, Dict


@dataclass
class Rates:
    """Price of each kind of token, as a multiple of the normal input price (assumed values)."""
    input: float = 1.0
    cache_read: float = 0.1     # cached input, e.g. 0.1x (providers document 0.025x to 0.1x)
    cache_write: float = 1.25   # the extra charge some providers make to store a prefix
    output: float = 5.0         # output tokens, e.g. 5x the input price


def cost_units(uncached_in: int, cache_read: int, cache_write: int, output: int, r: Rates = Rates()) -> float:
    return uncached_in * r.input + cache_read * r.cache_read + cache_write * r.cache_write + output * r.output


def from_openai_usage(usage: Dict[str, Any]) -> Dict[str, float]:
    """OpenAI-style usage: prompt_tokens includes the cached ones, listed in prompt_tokens_details.cached_tokens."""
    prompt = usage.get("prompt_tokens", 0)
    cached = usage.get("prompt_tokens_details", {}).get("cached_tokens", 0)
    return {
        "units": cost_units(prompt - cached, cached, 0, usage.get("completion_tokens", 0)),
        "cache_hit_pct": round(cached / prompt * 100, 1) if prompt else 0.0,
    }


def from_anthropic_usage(usage: Dict[str, Any]) -> Dict[str, float]:
    """Anthropic-style usage: input_tokens, cache_creation_input_tokens and cache_read_input_tokens are separate counts."""
    fresh = usage.get("input_tokens", 0)
    written = usage.get("cache_creation_input_tokens", 0)
    read = usage.get("cache_read_input_tokens", 0)
    total_in = fresh + written + read
    return {
        "units": cost_units(fresh, read, written, usage.get("output_tokens", 0)),
        "cache_hit_pct": round(read / total_in * 100, 1) if total_in else 0.0,
    }


if __name__ == "__main__":
    print("=== ONE REQUEST: 14,000-token fixed document + 250 variable tokens + 400 output tokens ===")
    cases = {
        "no caching": cost_units(14_250, 0, 0, 400),
        "warm cache (prefix read from cache)": cost_units(250, 14_000, 0, 400),
        "prefix changes every call, cache write each time": cost_units(250, 0, 14_000, 400),
    }
    warm = cases["warm cache (prefix read from cache)"]
    for name, units in cases.items():
        print(f"  {name:<50} {units:>9,.0f} units  ({units / warm:.2f}x the warm-cache cost)")

    print("\n=== PARSING A RESPONSE'S usage OBJECT (sample numbers, not from a real call) ===")
    openai_usage = {"prompt_tokens": 12_500, "completion_tokens": 350,
                    "prompt_tokens_details": {"cached_tokens": 11_000}}
    anthropic_usage = {"input_tokens": 250, "cache_creation_input_tokens": 0,
                       "cache_read_input_tokens": 14_000, "output_tokens": 400}
    print("  OpenAI-style:    ", from_openai_usage(openai_usage))
    print("  Anthropic-style: ", from_anthropic_usage(anthropic_usage))
```

**Output:**

```text
=== ONE REQUEST: 14,000-token fixed document + 250 variable tokens + 400 output tokens ===
  no caching                                            16,250 units  (4.45x the warm-cache cost)
  warm cache (prefix read from cache)                    3,650 units  (1.00x the warm-cache cost)
  prefix changes every call, cache write each time      19,750 units  (5.41x the warm-cache cost)

=== PARSING A RESPONSE'S usage OBJECT (sample numbers, not from a real call) ===
  OpenAI-style:     {'units': 4350.0, 'cache_hit_pct': 88.0}
  Anthropic-style:  {'units': 3650.0, 'cache_hit_pct': 98.2}
```

---

## 6. Practical Hands-On Verification Workflows

These two workflows call real APIs: they need an API key and cost a little. They were **not run** for this lesson, so there is no output to paste; read the fields named in each. Set `OPENAI_MODEL` and `ANTHROPIC_MODEL` to a model you have access to (model names change often, so none is hard-coded).

### Verification 1: Reading cached tokens in an OpenAI response

Send the same long prompt twice (the system text must be at least the provider's minimum for caching, 1,024 tokens for the newest models) and compare the second response's `usage`:

```bash
curl -s https://api.openai.com/v1/chat/completions \
  -H "Authorization: Bearer $OPENAI_API_KEY" \
  -H "Content-Type: application/json" \
  -d "{\"model\": \"$OPENAI_MODEL\", \"messages\": [{\"role\": \"system\", \"content\": \"$(python -c "print('Reference text. ' * 600)")\"}, {\"role\": \"user\", \"content\": \"Say hello\"}]}" | jq '.usage'
```

On the second call, look for `prompt_tokens_details.cached_tokens` greater than zero. If it stays zero, the prefix differs or is below the minimum length.

### Verification 2: Reading cache fields in an Anthropic response

```bash
curl -s https://api.anthropic.com/v1/messages \
  -H "x-api-key: $ANTHROPIC_API_KEY" \
  -H "anthropic-version: 2023-06-01" \
  -H "content-type: application/json" \
  -d "{\"model\": \"$ANTHROPIC_MODEL\", \"max_tokens\": 50, \"system\": [{\"type\": \"text\", \"text\": \"$(python -c "print('Reference text. ' * 1200)")\", \"cache_control\": {\"type\": \"ephemeral\"}}], \"messages\": [{\"role\": \"user\", \"content\": \"Say hello\"}]}" | jq '.usage'
```

The first call should report `cache_creation_input_tokens` greater than zero; a repeat within the cache lifetime (5 minutes by default) should report `cache_read_input_tokens` greater than zero. A prefix below the model's minimum cacheable length is processed without caching and returns no error, so use a long enough system text.

---

## 7. Operational Validation Checkpoints

### Scenario 1: The Asymmetric Optimization Tradeoff
<details>
<summary><strong>Question:</strong> An engineering team wants to reduce its LLM bill. Feature A shortens the system prompt by 300 input tokens. Feature B constrains responses with a strict schema and saves 100 output tokens on average. Assume output tokens cost 5x input tokens (the ratio on both providers' pages above). Which feature saves more per request?</summary>

**Answer:**
In input-token equivalents:
- **Feature A:** $300 \times 1 = 300$.
- **Feature B:** $100 \times 5 = 500$.

**Feature B saves $500 / 300 = 1.67$ times as much** (67% more), although it trims one third as many tokens. If the real output-to-input ratio is different for your model, redo the sum with your ratio; and remember that Feature A's saving is larger still if the prompt is read from a cache at 0.1x, because then the 300 tokens are worth only 30.
</details>

### Scenario 2: Caching with Ephemeral Timestamps
<details>
<summary><strong>Question:</strong> A developer enables prompt caching. The prompt begins: <code>System: The current time is 2026-11-10T14:23:01Z. Assist the user with scheduling.</code> The cache-read count is always zero. Explain why and give the fix.</summary>

**Answer:**
Caching matches an **exact prefix**. The timestamp changes every second, so the very first tokens of every request differ, and nothing after them can be matched.

**The fix:**
1. Remove the timestamp from the start of the prompt.
2. Put stable instructions and tools first.
3. Pass the time near the end, for example at the start of the final user message: `Current time: 2026-11-10T14:23:01Z. <the user's request>`.
</details>

### Scenario 3: Batch API vs. Synchronous Routing
<details>
<summary><strong>Question:</strong> A media-monitoring job analyzes 500,000 news articles every night between 1:00 and 5:00. It calls the chat endpoint synchronously with 50 worker threads. What improves if it moves to a batch API?</summary>

**Answer:**
1. **Cost:** both providers' pricing pages (read 2026-12-23) list Batch at 50% off input and output.
2. **Operations:** you submit a file of requests and collect results later, instead of running a worker pool with retries and backoff against rate limits (batch jobs typically have their own queue limits; check your provider's).
3. **Trade-off:** results arrive within the provider's stated completion window, not immediately, so batch suits work that can wait. Combining batch with caching is allowed where the provider says so (Anthropic's page says the discounts can be combined).
</details>

---

## Further Reading & Sources

- [Anthropic: Pricing](https://platform.claude.com/docs/en/about-claude/pricing) - cache multipliers (read, 5-minute and 1-hour write), Batch 50%, output prices, the note on the newer tokenizer producing about 30% more tokens. Read 2026-12-23.
- [Anthropic: Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) - exact-match prefix rule, minimum lengths per model, 5-minute default lifetime.
- [OpenAI: Pricing](https://developers.openai.com/api/docs/pricing) - input, cached input and output prices by tier, Batch 50% off. Read 2026-12-23.
- [OpenAI: Prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching) - "Cache reuse requires the entire rendered prefix to match"; `cached_tokens` in the usage object.

---

## 8. Summary & Next Steps

Token cost is a structure, not a price list. Remember:
- Output tokens cost more per token than input tokens (5x on the two providers' pages read for this lesson); cut output where you can.
- Caching needs an exact prefix. Cache reads are 0.025x to 0.1x of the input price, and some providers charge extra to write.
- Per-request data (timestamps, IDs) belongs at the end of a prompt, never the beginning.
- Batch endpoints are 50% off at both providers, for work that can wait.
- A new tokenizer changes the token count of the same text: price per task, not per token.

Continue to [Module 13: Tokenization Pitfalls and Failure Modes](../13-tokenization-pitfalls-and-failure-modes/README.md) to explore glitch tokens, whitespace sensitivities, and adversarial token traps.
