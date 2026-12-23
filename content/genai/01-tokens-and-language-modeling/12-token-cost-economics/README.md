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

<!-- play: genai-cache-breakeven -->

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

## Going deeper: when does paying to write a cache pay back?

Section 3 says a cache write can cost more than sending the prompt with no cache. This is the arithmetic behind that sentence, using the Section 5 units (input 1.0, cache read 0.1, output 5.0) and the two write prices Anthropic's page lists (1.25x for the 5-minute lifetime, 2x for the 1-hour one). The request is the lesson's own: a 14,000-token fixed prefix, 250 variable tokens, 400 output tokens.

**Mechanism, step by step.**

1. Request 1 finds no entry. It pays the write price on the prefix: $250 + 14{,}000 \times 1.25 + 400 \times 5 = 19{,}750$ units, against 16,250 with no caching. The first request is always a loss of 3,500 units (5-minute write) or 14,000 (1-hour write, $30{,}250 - 16{,}250$).
2. Every later request that arrives while the entry lives pays the read price: $250 + 14{,}000 \times 0.1 + 2{,}000 = 3{,}650$ units, a saving of 12,600 over no caching.
3. So the first request's loss is repaid by the second request when the write premium is smaller than one saving: 3,500 < 12,600 for the 5-minute write, but for the 1-hour write 14,000 > 12,600, so the second request does not repay it and the third does.

The lab's Step 1 prints this table. What decides the break-even is the *write premium divided by the saving per read*, not the size of the prefix: both scale with it.

**A harder case: the entry has to still be alive.** Anthropic's documentation says the 5-minute cache "is refreshed for no additional cost each time the cached content is used", and that the lifetime "is measured from the start of the request that writes or reads the cache entry, not from the end of its response". So a steady stream keeps an entry alive indefinitely, but a pause longer than the lifetime throws it away, and the next request pays a write again. Traffic that arrives every 6 minutes never hits a 5-minute cache, yet pays the write surcharge on every request: the Section 4 failure again, with a slow clock instead of a timestamp. A second trap is concurrency: the same page says "A cache entry becomes available only after the first response starts", so ten requests sent together each write their own entry. Steps 2 and 3 of the lab price both.

**An honest limit.** All of this is a model with assumed multipliers, on one provider's documented rules. It ignores the time a response takes to stream, minimum cacheable lengths (a shorter prompt is not cached at all), and the per-model differences in the multipliers (the pricing page lists 0.025x and 0.05x reads for some models). OpenAI's page, as read for this lesson, listed no separate write fee, and with a write multiplier of 1.0 the first request costs the same as with no cache: then the model says caching cannot lose, which is a statement about the model, not a guarantee. Re-run the lab with your provider's current numbers before deciding anything.

---

## Hands-on lab: price the break-even, the lifetime, a parallel burst, and a cache-busting prompt

**Goal.** By the end you will have computed after how many requests each cache option pays back, found the traffic gap at which each option stops working, priced a burst of parallel requests, and measured with a real tokenizer how much of a prompt can be shared when per-request data sits first, in the middle or last.

**Setup.** Steps 1 to 3 are standard-library Python (Run button). Step 4 needs `pip install tiktoken` (version 0.14.0 produced the output).

### Step 1: The break-even table

```python
FIXED, VARIABLE, OUT = 14_000, 250, 400
READ, OUT_X = 0.1, 5.0
WRITE = {"5-minute": 1.25, "1-hour": 2.0}


def no_cache_units():
    return (FIXED + VARIABLE) + OUT * OUT_X


def first_units(write):
    return VARIABLE + FIXED * write + OUT * OUT_X


def later_units(read=READ):
    return VARIABLE + FIXED * read + OUT * OUT_X


def total(n, write, read=READ):
    """n requests that all fall inside the cache lifetime: 1 write, then n-1 reads."""
    return first_units(write) + (n - 1) * later_units(read)


print(f"no caching: {no_cache_units():,.0f} units per request")
print(f"{'requests':>8} {'no cache':>10} {'5-min write':>12} {'1-hour write':>13}")
for n in range(1, 6):
    print(f"{n:>8} {n * no_cache_units():>10,.0f} {total(n, 1.25):>12,.0f} {total(n, 2.0):>13,.0f}")
for label, w in WRITE.items():
    n = next(n for n in range(1, 100) if total(n, w) < n * no_cache_units())
    print(f"{label} write ({w}x): caching is cheaper from request {n} on")
```

**Output:**

```text
no caching: 16,250 units per request
requests   no cache  5-min write  1-hour write
       1     16,250       19,750        30,250
       2     32,500       23,400        33,900
       3     48,750       27,050        37,550
       4     65,000       30,700        41,200
       5     81,250       34,350        44,850
5-minute write (1.25x): caching is cheaper from request 2 on
1-hour write (2.0x): caching is cheaper from request 3 on
```

At request 2 the 5-minute option is already ahead (23,400 against 32,500) and the 1-hour option is still behind (33,900), exactly as the three-step trace predicted. By request 5 the 5-minute option costs 42% of no caching (34,350 against 81,250).

### Change one thing and predict

Add the line `print([ (n, total(n, 2.0, read=0.5), n * no_cache_units()) for n in range(1, 6) ])` and run it. Predict, for a cache whose reads cost 0.5x instead of 0.1x, from which request the 1-hour write pays back.

<details>
<summary>Answer</summary>

From request 4. A read now costs $250 + 14{,}000 \times 0.5 + 2{,}000 = 9{,}250$ units, saving only 7,000 against no caching, so the 14,000 premium of the 1-hour write needs two repayments. At request 3 the two options are exactly equal (48,750 units each), and a tie is not a saving; at request 4 the cache costs 58,000 against 65,000. A dearer read moves the break-even later, which is why the per-model read multiplier on the pricing page matters.
</details>

### Step 2: What the lifetime does to a slow stream

The same 20 requests, with one request every `gap` minutes. A request is a hit if the last request that used the prefix started less than the lifetime ago, and every use refreshes it. (This is a model of the documented rules, not a measurement of a provider.)

```python
FIXED, VARIABLE, OUT = 14_000, 250, 400
READ, OUT_X = 0.1, 5.0
NO_CACHE = FIXED + VARIABLE + OUT * OUT_X                                # 16,250


def request_units(hit, write):
    prefix = FIXED * (READ if hit else write)
    return VARIABLE + prefix + OUT * OUT_X


def run(gap_minutes, requests, ttl_minutes, write):
    """One prefix. A request hits if the last request that wrote or read it started less than ttl ago.
    Every use refreshes the lifetime (measured from the start of the request)."""
    last_use = None
    total, hits = 0.0, 0
    for i in range(requests):
        now = i * gap_minutes
        hit = last_use is not None and now - last_use < ttl_minutes
        total += request_units(hit, write)
        hits += hit
        last_use = now
    return total, hits


N = 20
print(f"{N} requests, one prefix; no caching = {N * NO_CACHE:,.0f} units")
print(f"{'gap (min)':>9} | {'5-min cache':>11} {'hits':>4} {'vs none':>8} | {'1-hour cache':>12} {'hits':>4} {'vs none':>8}")
for gap in (1, 4, 6, 30, 90):
    t5, h5 = run(gap, N, 5, 1.25)
    t60, h60 = run(gap, N, 60, 2.0)
    print(f"{gap:>9} | {t5:>11,.0f} {h5:>4} {t5 / (N * NO_CACHE):>7.2f}x | {t60:>12,.0f} {h60:>4} {t60 / (N * NO_CACHE):>7.2f}x")
```

**Output:**

```text
20 requests, one prefix; no caching = 325,000 units
gap (min) | 5-min cache hits  vs none | 1-hour cache hits  vs none
        1 |      89,100   19    0.27x |       99,600   19    0.31x
        4 |      89,100   19    0.27x |       99,600   19    0.31x
        6 |     395,000    0    1.22x |       99,600   19    0.31x
       30 |     395,000    0    1.22x |       99,600   19    0.31x
       90 |     395,000    0    1.22x |      605,000    0    1.86x
```

The cliff is sharp. At a 4-minute gap the 5-minute cache gives 19 hits in 20 requests and costs 27% of no caching; at 6 minutes it gives none and costs 122%, because every request pays the 1.25x write for nothing. The 1-hour cache survives a 30-minute gap (31%), but at a 90-minute gap it too is worse than no caching (186%: a 2x write each time). Neither lifetime is "better": the right one depends on the gap between requests for the same prefix.

### Step 3: Ten requests at once

```python
FIXED, VARIABLE, OUT = 14_000, 250, 400
READ, OUT_X = 0.1, 5.0


def request_units(hit, write):
    return VARIABLE + FIXED * (READ if hit else write) + OUT * OUT_X


parallel = 10 * request_units(False, 1.25)
staggered = request_units(False, 1.25) + 9 * request_units(True, 1.25)
print(f"all ten write: {parallel:,.0f} units; wait for the first response, then send nine: {staggered:,.0f} units")
```

**Output:**

```text
all ten write: 197,500 units; wait for the first response, then send nine: 52,600 units
```

Anthropic's page says an entry "becomes available only after the first response starts", so a burst of identical prompts all miss. Sending one request first and the other nine after it costs 27% as much (52,600 against 197,500). Whether your provider and model behave this way is documented per provider: check it, and check `cache_read_input_tokens` in the responses.

### Step 4: How much of a prompt can a cache share?

On your machine. The program builds a 6,000-token protocol document and puts the per-request data (an ID, a timestamp, the question) first, in the middle, or last. For two requests that differ only in that data it counts the leading tokens the two prompts have in common: this is Section 4's CI test, written out.

```python
import tiktoken

enc = tiktoken.get_encoding("cl100k_base")

PROTOCOL = " ".join(f"Rule {i}: the service must return a status code and a short message for case {i}." for i in range(1, 301))
print("protocol document:", len(enc.encode(PROTOCOL)), "tokens")


def shared_prefix_tokens(a, b):
    ta, tb = enc.encode(a), enc.encode(b)
    n = 0
    for x, y in zip(ta, tb):
        if x != y:
            break
        n += 1
    return n, len(ta), len(tb)


def prompt(layout, request_id, user_text, stamp="2026-12-23T10:15:00Z"):
    if layout == "audit line first":
        return f"System Audit: RequestID={request_id} Timestamp={stamp}\n{PROTOCOL}\nQuestion: {user_text}"
    if layout == "timestamp in the middle":
        half = len(PROTOCOL) // 2
        return f"{PROTOCOL[:half]}\nNow: {stamp}\n{PROTOCOL[half:]}\nQuestion: {user_text}"
    return f"{PROTOCOL}\nRequest {request_id} at {stamp}\nQuestion: {user_text}"


print(f"{'layout':<26} {'shared prefix':>13} {'prompt tokens':>14} {'cacheable':>10}")
for layout in ("audit line first", "timestamp in the middle", "per-request data last"):
    a = prompt(layout, "a81f3c", "Which rule covers case 7?", "2026-12-23T10:15:00Z")
    b = prompt(layout, "d09e47", "Which rule covers case 8?", "2026-12-23T10:15:09Z")
    shared, na, nb = shared_prefix_tokens(a, b)
    print(f"{layout:<26} {shared:>13,} {na:>14,} {shared / na:>9.1%}")
```

**Output:**

```text
protocol document: 6000 tokens
layout                     shared prefix  prompt tokens  cacheable
audit line first                       5          6,035      0.1%
timestamp in the middle            3,042          6,028     50.5%
per-request data last              6,001          6,031     99.5%
```

With the audit line first, only 5 tokens match: 0.1% of the prompt, so the document is never reused. A timestamp in the middle keeps everything before it (50.5%) and loses everything after it, even though the second half is identical. With the data last, 99.5% matches. The number is an upper bound on what can match: Anthropic's page says a cache entry is "a hash of the prefix ending at" a block you mark, so what is served from the cache is the prefix up to a marked block, not every shared token, and a prompt shorter than the model's minimum is not cached at all.

### Stretch

Extend Step 2 so a request that arrives while the previous response is still streaming cannot hit the entry (take the response time as 40 seconds and the lifetime as measured from the *start* of each request). Find the shortest gap at which a 5-minute cache still hits every time, and the gap at which a 1-hour cache stops paying for itself against no caching. No solution is given.

### What you should have noticed

A cache is a bet that the same prefix comes back soon, and the bet has a price: the write premium, repaid by savings on each later read inside the lifetime. Three things lose it: a prefix that changes (Section 4), a gap longer than the lifetime (Step 2), and a burst that sends the same prompt before the first entry exists (Step 3). Measure the first by comparing two real prompts token by token, and watch the cache-read share in `usage` for the other two.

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

## Key takeaways

- **How much is one request worth with a warm cache, with none, and with a changing prefix?** In the lab's example (14,000-token prefix, 250 fresh, 400 output tokens) 3,650, 16,250 and 19,750 input-token equivalents, the last one 5.41x the first.
- **After how many requests does a cache write pay back?** At 1.25x write and 0.1x read, from the second request; at the 1-hour 2x write, from the third; with reads at 0.5x the 1-hour write needs the fourth (a tie at the third).
- **What happens when requests for one prefix are more than 5 minutes apart?** The 5-minute entry has expired every time, so 20 requests 6 minutes apart cost 395,000 units against 325,000 with no caching (1.22x), while a 1-hour cache cost 99,600 (0.31x).
- **What does a burst of identical parallel requests cost?** Ten sent together each write the prefix (197,500 units); one sent first and nine after it cost 52,600, because an entry "becomes available only after the first response starts".
- **How much of a prompt can be shared when the per-request data comes first, in the middle or last?** 5 of 6,035 tokens (0.1%), 3,042 of 6,028 (50.5%) and 6,001 of 6,031 (99.5%).
- **Why can saving 100 output tokens beat saving 300 input tokens?** Output tokens cost 5x input on both pages read, so 100 output tokens are worth 500 units and 300 input tokens only 300.

## Glossary: terms in one line

- **input-token equivalent**: a cost unit in which one normal input token is 1.0 and every other kind of token is a multiple of it, so that plans can be compared without a price list.
- **cache write**: the first request for a prefix, which stores it and may cost a surcharge (1.25x for Anthropic's 5-minute lifetime, 2x for the 1-hour one).
- **cache read (hit)**: a later request whose prefix matches a stored entry exactly, billed at a fraction of the input price (0.1x for most Anthropic models).
- **cache lifetime**: how long an entry lives (5 minutes by default at Anthropic), measured from the start of the request that wrote or read it and refreshed by each use.
- **break-even**: the number of requests after which total cost with the cache falls below total cost without it: the write premium divided by the saving per read, rounded up.
- **cache-hit ratio**: the cached input tokens divided by all input tokens of a request, read from the `usage` fields of the response.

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
