# Pricing, Rate Limits and Quotas

> **Difficulty**: Intermediate | **Estimated Time**: 85m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Rate Limits and Quotas:**
> **A 429 is not one error but at least two: a rate limit that a wait will cure, and a spend or credit limit that no wait will cure.** Retry the first with the server's own wait and jitter; stop on the second, alert a human and stop the traffic. Every other decision in this lesson, from the cost formula to the budget guard, follows from knowing which of the two you are looking at, and from measuring your own client instead of trusting its defaults: the official SDKs retry both kinds, as Step 2 shows.

---

After this lesson you can compute what a request costs from token counts and a price list, and check your function against a worked example from the provider's own page; decide when prompt caching and the Batch API pay for themselves; explain how a token bucket enforces "60 requests per minute" and why a burst can be refused under the limit; work out which of two limits (requests or tokens) binds for your traffic; build a retry policy that tells transient errors from quota errors, honours the server's wait and spreads retries with jitter; see what the OpenAI and Anthropic SDKs do on a 429 by pointing them at a local stand-in; and put a budget guard in front of a model so a month's spend degrades gracefully instead of stopping. Prices, limits and tiers change, so every price in this lesson's programs is a made-up round number, and the figures I quote from provider pages are marked with the page and the date I opened it (2026-12-26). All outputs in Sections 4 and 5 come from a local stand-in server that follows the documented shapes, not from a provider, and no key or paid call was used.

## 1. The question this lesson answers

A model call costs money per token and is allowed only so often. What does a request cost, and how do you estimate a month before you have one? Which of the provider's discounts (caching, batch) are worth the engineering? What exactly does a limit like "1,000 requests per minute and 400,000 tokens per minute" permit, and why do you get a 429 when you are under both on average? When a request fails with a 429, how does your code know whether to wait and retry or to stop? What do the client libraries do for you, and what do they do to you? And how do you keep a bill inside a budget without the first sign of trouble being a hard stop in production?

---

## 2. Visual Mental Models

### What to do with a 429

```mermaid
flowchart TD
    A["Response is 429 or 503"] --> B["Read the error code and the headers"]
    B -- "spend, credit or billing code" --> C["Stop: alert a human, trip the breaker"]
    B -- "rate limit or overloaded" --> D["Wait: the server's retry-after, else full jitter"]
    D --> E["Retry until the deadline or the attempt cap"]
```

The branch on the second line is the whole lesson. A rate limit comes back by itself after a short wait. A spend cap comes back when the month turns or when a person raises the cap, so retrying it only adds load, delay and (on some providers) failed-request noise. The two share a status code, so the code has to read the body.

### Two budgets, and whichever runs out first

```mermaid
flowchart TD
    R["Request arrives"] --> Q["Request budget left?"]
    Q -- "no" --> X["429"]
    Q -- "yes" --> T["Token budget left?"]
    T -- "no" --> X
    T -- "yes" --> OK["Served"]
```

Providers meter requests per minute and tokens per minute (and sometimes per day, or input and output separately), and a request is refused when any one of them is empty. Small requests are limited by the request budget and large requests by the token budget; Section 4 puts numbers on the crossover.

---

## 3. Worked Example: A Month of Requests, Priced Before It Exists

> [!NOTE]
> **A constructed scenario, not a real incident.** The product, the volume and the prices are made up. The pricing multipliers (cache write, cache hit, batch) are the ones on Anthropic's pricing page, opened 2026-12-26. Real prices change often, so the program uses round numbers you can replace.

**Setup.** A support assistant sends 1,000,000 requests a month, each with 2,000 input tokens and 500 output tokens. The made-up price list is $1.00 per million input tokens and $4.00 per million output tokens. Question: what is the monthly cost, what does the Batch API change, and when does a cached prefix pay?

**The function.** Cost is `(fresh input x input price + cached input x input price x hit multiplier + cache-write input x input price x write multiplier + output x output price) / 1,000,000`, with the Batch discount applied to the whole sum. Before using it, the program checks itself against the one worked example on the Anthropic pricing page (a one-hour coding session on a model priced at $4 input and $20 output per million tokens, a 0.05 cache-hit multiplier and $0.08 per session-hour): the page says $0.58 without cache hits and $0.428 with 40,000 of the 50,000 input tokens read from cache.

```python
from dataclasses import dataclass

@dataclass
class Price:
    """USD per million tokens (MTok). The multipliers are the ones in the Anthropic pricing page's cache table."""
    inp: float
    out: float
    cache_write: float = 1.25        # 5-minute cache write, times the input price
    cache_read: float = 0.1          # cache hit, times the input price ("all other models use the standard 0.1x")
    batch: float = 0.5               # Batch API: 50 percent on input and output

def cost(p, fresh_in=0, cached_in=0, cache_write_in=0, out=0, batch=False, hours=0.0, hour_rate=0.0):
    usd = (fresh_in * p.inp + cached_in * p.inp * p.cache_read + cache_write_in * p.inp * p.cache_write + out * p.out) / 1e6
    return usd * (p.batch if batch else 1.0) + hours * hour_rate

# 1. Check the function against the worked example on the Anthropic pricing page (a 1-hour agent session; $4 in, $20 out, hit multiplier 0.05, $0.08 per session-hour)
page = Price(inp=4, out=20, cache_read=0.05)
print("page example, no cache  :", round(cost(page, fresh_in=50_000, out=15_000, hours=1, hour_rate=0.08), 4), "(page: 0.58)")
print("page example, with cache:", round(cost(page, fresh_in=10_000, cached_in=40_000, out=15_000, hours=1, hour_rate=0.08), 4), "(page: 0.428)")

# 2. A made-up price list, round numbers on purpose: $1 per MTok in, $4 per MTok out
P = Price(inp=1.00, out=4.00)
print("\nmade-up price: $1 in, $4 out per MTok")
req = dict(fresh_in=2_000, out=500)
print(f"one request, 2,000 in and 500 out : ${cost(P, **req):.5f}")
print(f"1,000,000 such requests a month   : ${cost(P, **req) * 1_000_000:,.0f}  (batch: ${cost(P, batch=True, **req) * 1_000_000:,.0f})")

# 3. Caching: a 10,000-token shared prefix, then k more requests that reuse it; compare with sending the prefix fresh each time
print("\nprefix of 10,000 tokens, 5-minute cache, k reads inside the window")
for k in (0, 1, 2, 5, 20):
    plain = (k + 1) * cost(P, fresh_in=10_000)
    cached = cost(P, cache_write_in=10_000) + k * cost(P, cached_in=10_000)
    print(f"  k={k:>2}: no cache ${plain:.4f}, cache ${cached:.4f}  -> {'cache cheaper' if cached < plain else 'cache not cheaper' if cached > plain else 'equal'}")
print("1-hour cache write is 2x input:")
for k in (1, 2, 3):
    plain = (k + 1) * 10_000 * P.inp / 1e6; cached = (2 * 10_000 * P.inp + k * 10_000 * P.inp * P.cache_read) / 1e6
    print(f"  k={k}: no cache ${plain:.4f}, 1h cache ${cached:.4f}  -> {'cache cheaper' if cached < plain else 'not cheaper'}")
```

**Output:**

```text
page example, no cache  : 0.58 (page: 0.58)
page example, with cache: 0.428 (page: 0.428)

made-up price: $1 in, $4 out per MTok
one request, 2,000 in and 500 out : $0.00400
1,000,000 such requests a month   : $4,000  (batch: $2,000)

prefix of 10,000 tokens, 5-minute cache, k reads inside the window
  k= 0: no cache $0.0100, cache $0.0125  -> cache not cheaper
  k= 1: no cache $0.0200, cache $0.0135  -> cache cheaper
  k= 2: no cache $0.0300, cache $0.0145  -> cache cheaper
  k= 5: no cache $0.0600, cache $0.0175  -> cache cheaper
  k=20: no cache $0.2100, cache $0.0325  -> cache cheaper
1-hour cache write is 2x input:
  k=1: no cache $0.0200, 1h cache $0.0210  -> not cheaper
  k=2: no cache $0.0300, 1h cache $0.0220  -> cache cheaper
  k=3: no cache $0.0400, 1h cache $0.0230  -> cache cheaper
```

**Reading it.** The function reproduces both numbers on the page, to the cent, so the arithmetic matches what the provider will bill for that shape of request (the page's example has no other charges than tokens and the session-hour). The scenario: 2,000 x $1 + 500 x $4 per million is $0.004 per request, **$4,000 a month**, and **$2,000** if the whole workload can wait for the Batch API's 50 percent discount (the Anthropic page says 50 percent on input and output, and the OpenAI batch guide says "50% cost discount compared to synchronous APIs" with a "24-hour completion window", both opened 2026-12-26). Whether a support chat can wait 24 hours is a product question, not an arithmetic one.

For caching, take a 10,000-token prefix shared by many requests. A 5-minute cache write costs 1.25 times the input price and a hit costs 0.1 times, so with no reads the cache costs more ($0.0125 against $0.0100), after **one** read it is already cheaper ($0.0135 against $0.0200), and with 20 reads it is $0.0325 against $0.2100. The 1-hour write is 2 times, which needs **two** reads to win ($0.0220 against $0.0300; at one read it still loses, $0.0210 against $0.0200). Both thresholds match what the pricing page says ("the 5-minute cache saves money after one read, and the 1-hour cache after two"), which I derived and did not take on trust. What the program cannot tell you is how many reads you will get inside the window: that is a measurement of your traffic, and caching a prefix that is read once is a loss.

**One more way a price list misleads.** The Anthropic page says its newer tokenizer "produces approximately 30 percent more tokens for the same text" than the older one. A price per million tokens is not comparable across models without the token count of your own text, so compare cost per request on your data, not the price column.

---

## 4. Runnable Python Example: Limits, Buckets and Retry Storms

Three programs, all standard library, so the Run button works.

**A token bucket.** The Anthropic rate-limits page says the API "uses the token bucket algorithm", so that "capacity is continuously replenished up to your maximum limit, rather than being reset at fixed intervals", and that "a rate of 60 requests per minute (RPM) might be enforced as 1 request per second", so that "short bursts of requests can exceed the limit and trigger rate limit errors". The program implements a bucket and tries both readings of a 60-per-minute limit on a burst of 10 requests in half a second.

```python
class Bucket:
    """Token bucket: capacity is refilled continuously at `rate` per second, never above `capacity`."""
    def __init__(self, rate, capacity): self.rate, self.capacity, self.level, self.t = rate, capacity, capacity, 0.0
    def allow(self, now, cost=1.0):
        self.level = min(self.capacity, self.level + (now - self.t) * self.rate); self.t = now
        if self.level >= cost: self.level -= cost; return True
        return False

def accepted(bucket, times): return sum(bucket.allow(t) for t in times)

RPM = 60                                              # "60 requests per minute" is one request per second on average
burst = [i * 0.05 for i in range(10)]                 # 10 requests in half a second
steady = [float(i) for i in range(10)]                # 10 requests, one per second
print(f"limit {RPM} per minute = {RPM / 60:.0f} per second")
print(f"{'how the limit is enforced':<44}{'burst of 10 in 0.5 s':>22}{'10 requests, 1 per s':>22}")
for label, capacity in (("a bucket that holds a whole minute (60)", 60), ("a bucket that holds one second (1)", 1)):
    print(f"{label:<44}{accepted(Bucket(RPM / 60, capacity), burst):>16} of 10{accepted(Bucket(RPM / 60, capacity), steady):>16} of 10")

print("\nnot a fixed window: a bucket that is empty refills a little at a time")
b = Bucket(rate=1.0, capacity=5)
for t in (0, 0, 0, 0, 0, 0, 0.5, 1.0, 1.5, 2.0, 2.5):
    print(f"  t={t:>3}: {'accepted' if b.allow(t) else 'rejected'}  (level {b.level:.2f})")
```

**Output:**

```text
limit 60 per minute = 1 per second
how the limit is enforced                     burst of 10 in 0.5 s  10 requests, 1 per s
a bucket that holds a whole minute (60)                   10 of 10              10 of 10
a bucket that holds one second (1)                         1 of 10              10 of 10

not a fixed window: a bucket that is empty refills a little at a time
  t=  0: accepted  (level 4.00)
  t=  0: accepted  (level 3.00)
  t=  0: accepted  (level 2.00)
  t=  0: accepted  (level 1.00)
  t=  0: accepted  (level 0.00)
  t=  0: rejected  (level 0.00)
  t=0.5: rejected  (level 0.50)
  t=1.0: accepted  (level 0.00)
  t=1.5: rejected  (level 0.50)
  t=2.0: accepted  (level 0.00)
  t=2.5: rejected  (level 0.50)
```

A bucket that can hold a minute's worth of requests takes the whole burst. A bucket that holds one second's worth takes the first request and refuses the other nine, although 10 requests in 10 seconds are all accepted by both. So "I send fewer than 60 a minute" does not tell you that you will not be refused: the shape of your traffic matters. The second table shows the refill: after the five-request burst empties the bucket, one request is accepted at each whole second and the half-second ones are refused, because the level only reaches 1.00 at the whole second.

<!-- play: genai-api-bucket -->

**Two limits at once.** A request budget and a token budget are both enforced, and the next program computes which binds for a given request size, with made-up limits of 1,000 requests and 400,000 tokens per minute. It also shows what a cache-aware input limit does, using the Anthropic page's own figure of 2,000,000 input tokens per minute.

```python
# Two limits at once: a request is refused when EITHER its request budget or its token budget is gone.
RPM, TPM = 1_000, 400_000                    # made-up limits

def max_requests_per_minute(tokens_per_request):
    return min(RPM, TPM / tokens_per_request)

print(f"limits: {RPM:,} requests/min and {TPM:,} tokens/min (made up)")
print(f"{'tokens per request':>20}{'requests/min allowed':>22}  binding limit")
for tokens in (100, 400, 1_000, 4_000, 20_000):
    n = max_requests_per_minute(tokens)
    print(f"{tokens:>20,}{n:>22,.0f}  {'requests' if n == RPM else 'tokens'}")

# If a provider reserves max_tokens up front, a generous cap costs throughput even when answers are short.
print("\nreserve-up-front model: each request is charged input + max_tokens when it arrives (an assumption, not a documented formula)")
for max_tokens in (1_024, 4_096, 16_384):
    charged = 1_000 + max_tokens
    print(f"  max_tokens {max_tokens:>6,}: charged {charged:>6,} -> {max_requests_per_minute(charged):>6,.0f} requests/min")
print(f"  if answers really average 300 tokens (1,300 per request with the 1,000 input): {max_requests_per_minute(1_300):,.0f} requests/min")

# Cache-aware input limit (Anthropic rate-limits page: cache reads do not count toward ITPM; cache writes and fresh input do)
ITPM = 2_000_000                                  # the page's own example figure
print(f"\ncache-aware input limit of {ITPM:,} tokens/min, requests of 10,000 input tokens")
for hit in (0.0, 0.5, 0.8, 0.95):
    counted = 10_000 * (1 - hit)
    print(f"  cache hit rate {hit:>4.0%}: {counted:>7,.0f} counted tokens per request -> {ITPM / counted:>6,.0f} requests/min")
```

**Output:**

```text
limits: 1,000 requests/min and 400,000 tokens/min (made up)
  tokens per request  requests/min allowed  binding limit
                 100                 1,000  requests
                 400                 1,000  requests
               1,000                   400  tokens
               4,000                   100  tokens
              20,000                    20  tokens

reserve-up-front model: each request is charged input + max_tokens when it arrives (an assumption, not a documented formula)
  max_tokens  1,024: charged  2,024 ->    198 requests/min
  max_tokens  4,096: charged  5,096 ->     78 requests/min
  max_tokens 16,384: charged 17,384 ->     23 requests/min
  if answers really average 300 tokens (1,300 per request with the 1,000 input): 308 requests/min

cache-aware input limit of 2,000,000 tokens/min, requests of 10,000 input tokens
  cache hit rate   0%:  10,000 counted tokens per request ->    200 requests/min
  cache hit rate  50%:   5,000 counted tokens per request ->    400 requests/min
  cache hit rate  80%:   2,000 counted tokens per request ->  1,000 requests/min
  cache hit rate  95%:     500 counted tokens per request ->  4,000 requests/min
```

Below 400 tokens per request the request limit binds (1,000 per minute); above it the token limit does, and at 20,000 tokens only 20 requests fit in a minute. The middle block is an *assumption*, labelled in the output: if the provider counts `max_tokens` against your budget when the request arrives, a cap of 16,384 allows 23 requests a minute where answers of 300 tokens would allow 308. The OpenAI guide warns that "an output limit that's too high can cause rate limit errors" and says nothing precise about the formula (the page's own wording is guidance, not a formula), while the Anthropic page says its OTPM limits "count only the tokens that the model generates", and that a higher `max_tokens` "has no rate limit downside". Providers differ, so read the page for the one you use and then test it with a real call. The last block is the Anthropic cache rule: cache reads "do NOT count toward ITPM", so with 10,000-token requests an 80% hit rate turns 200 requests per minute into 1,000, which is the page's own "10,000,000 total input tokens per minute" example restated per request. (The request limit would cap this too; the program ignores it.)

**A retry storm.** The next program simulates 200 clients that start in the same second (a deploy, a restart) against a server that accepts 20 requests per second and refuses the rest. Each refused client retries by one of three policies. The server's work is free in this model, so the numbers show what the *retries* cost and how long clients wait. The simulation is seeded and in whole seconds.

```python
import random

CAPACITY = 20            # requests the server accepts per second; the rest get a 429
CLIENTS = 200            # clients that all start in second 0 (a deploy, a cron job, a restart)

def run(policy, seed=1):
    rng = random.Random(seed)
    attempts = [0] * CLIENTS
    due = [0.0] * CLIENTS                    # time of each client's next attempt
    done = [None] * CLIENTS
    per_second = {}
    t = 0
    while any(d is None for d in done) and t < 600:
        ready = [i for i in range(CLIENTS) if done[i] is None and due[i] < t + 1]
        rng.shuffle(ready)                   # who gets in first is arbitrary
        per_second[t] = len(ready)
        for rank, i in enumerate(ready):
            attempts[i] += 1
            if rank < CAPACITY:
                done[i] = t
            else:                            # 429: choose the next attempt time
                n = attempts[i]
                if policy == "fixed 1 s":            wait = 1.0
                elif policy == "exponential":        wait = min(2.0 ** n, 64)
                elif policy == "full jitter":        wait = rng.uniform(0, min(2.0 ** n, 64))
                due[i] = t + wait
        t += 1
    return sum(attempts), max(done), sorted(done)[CLIENTS // 2]

print(f"{CLIENTS} clients start together, the server takes {CAPACITY} requests per second (so {CLIENTS // CAPACITY} seconds is the best possible finish)")
print(f"{'retry policy':<14}{'requests sent':>14}{'refused (429)':>15}{'median done at':>16}{'last done at':>14}")
for policy in ("fixed 1 s", "exponential", "full jitter"):
    sent, last, median = run(policy)
    print(f"{policy:<14}{sent:>14,}{sent - CLIENTS:>15,}{median:>14} s{last:>12} s")
```

**Output:**

```text
200 clients start together, the server takes 20 requests per second (so 10 seconds is the best possible finish)
retry policy   requests sent  refused (429)  median done at  last done at
fixed 1 s              1,100            900             5 s           9 s
exponential            1,100            900            62 s         318 s
full jitter              670            470             5 s          18 s
```

A fixed one-second wait finishes first (everyone is served by second 9, the best possible is 10 seconds of capacity) but sends 1,100 requests to serve 200, so 900 are refused. **Exponential backoff without jitter sends the same 1,100 requests**, because all 180 refused clients wait the same 2 seconds, then the same 4, and arrive together each time: the median client is served at second 62 and the last at second 318. **Full jitter**, where each client waits a random time between zero and the exponential cap, sends **670 requests** (470 refused, 48% fewer than the others) and finishes at second 18: later than the fixed wait, in exchange for much less wasted load. In this model a refusal costs the server nothing, so the fixed wait looks best; on a real service the refusals are not free, and the Golden Rule of the lesson that retries should be spread is what the jitter column is for. The AWS Architecture Blog post on exponential backoff and jitter (listed below, not opened for this lesson) is the source usually cited for the "full jitter" name; I make no claim from it.

---

## 5. Practical CLI Workflows: What the Providers Say, and What Your Client Does

These ran on 2026-12-26 with Python 3.12, `openai` 3.76.1 and `anthropic` 2.25.0 (the versions installed in the lesson's virtual environment), against stand-in servers on `127.0.0.1`. The stand-ins follow the shapes in the documentation pages opened the same day; where the pages do not give a shape (for example the `type` of an OpenAI spend error) the stand-in uses a placeholder and says so. No key was used: the SDKs require a string for the key, and the programs pass a dummy that no server checks.

### Step 1: what the three pages say

| | OpenAI (rate-limits guide, batch guide) | Anthropic (rate-limits and pricing pages) | Gemini (rate-limits page) |
|---|---|---|---|
| What is metered | RPM, RPD, TPM, TPD, IPM; a limit is hit "on whichever metric is reached first" | RPM, ITPM, OTPM per model class; a separate monthly spend cap per tier | RPM, TPM, RPD; some models also have other limits |
| Scope | Organisation and project, per model | Organisation, with optional workspace limits | "Per project, not per API key"; daily quotas reset at midnight Pacific time |
| Remaining-budget headers | `x-ratelimit-limit-requests`, `x-ratelimit-remaining-requests`, `x-ratelimit-reset-requests`, and the same three for `tokens` | `anthropic-ratelimit-requests-remaining`, `-reset` (RFC 3339), and the same for `tokens`, `input-tokens`, `output-tokens` | not described on the page as headers |
| Retry hints | `retry-after-ms`, `Retry-After`, `x-should-retry` (if `false`, stop) | `retry-after` in seconds, "not every 429 carries it" | suggests waiting and retrying |
| 429 that must not be retried | codes such as `billing_not_active`, `credit_balance_exhausted` and `*_spend_limit_exceeded`; "check `error.code` before retrying" | spend cap: 429 `rate_limit_error` with `error.details.error_code` `enforced_spend_limit_reached` and no `retry-after`; your own spend limit gives a 400 | spend-based limits return `429 RESOURCE_EXHAUSTED` |
| Cheaper for work that can wait | Batch: "50% cost discount", 24-hour window, 50,000 requests and 200 MB per file | Batch: 50 percent on input and output | not opened for this lesson |

Three further sentences matter for design. OpenAI: "If your worker manages retries, disable SDK retries so the two layers don't multiply attempts", after stating that two retries allow three attempts. Anthropic: a **ramp limit** can return a 429 with `error_code` `ramp_limit_exceeded` even when you are under your rate limits, after "a sharp increase in usage", and the advice is to start bulk jobs at a low rate. And the tiers: the Anthropic page lists monthly spend caps by tier (Start $500, Build $1,000, Scale $200,000 on 2026-12-26) and the Gemini page ties its tiers to billing history (a $250 cap for Tier 1 on that date). These numbers change; they are quoted to show that a cap exists and is small at first, not as a current price list.

### Step 2: what the official SDKs do on a 429

The program starts one stand-in that always answers 429 and sends one call per row through the real `openai` and `anthropic` clients with `max_retries` set to 0, 2 and 5. It counts the requests the server saw. The "rate limit" rows carry a short `retry-after-ms` (OpenAI shape) or `retry-after` of 1 second (Anthropic shape); the "spend" rows carry an error code from the lists above and no wait header.

```python
import json, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import anthropic, openai

STATE = {"mode": "rate", "hits": 0}

class StandIn(BaseHTTPRequestHandler):
    """A local stand-in: it always answers 429, with the body and headers of the mode chosen by the test."""
    def log_message(self, *a): pass
    def do_POST(self):
        self.rfile.read(int(self.headers.get("content-length", 0)))
        STATE["hits"] += 1
        mode, path = STATE["mode"], self.path
        if "chat/completions" in path:     # OpenAI-shaped bodies: error.code names are the ones on the rate-limits guide (opened 2026-12-26)
            code = "rate_limit_exceeded" if mode == "rate" else "credit_balance_exhausted"
            body = {"error": {"message": f"stand-in: {code}", "type": "stand_in_error", "param": None, "code": code}}
            extra = {"retry-after-ms": "20"} if mode == "rate" else {}
        else:                              # Anthropic-shaped bodies: the spend-cap body follows the shape on the rate-limits page
            body = {"type": "error", "error": {"type": "rate_limit_error", "message": "stand-in: " + mode}}
            if mode == "spend": body["error"]["details"] = {"error_code": "enforced_spend_limit_reached"}
            extra = {"retry-after": "1"} if mode == "rate" else {}
        data = json.dumps(body).encode()
        self.send_response(429); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(data)))
        for k, v in extra.items(): self.send_header(k, v)
        self.end_headers(); self.wfile.write(data)

server = ThreadingHTTPServer(("127.0.0.1", 0), StandIn); port = server.server_address[1]
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{port}"

def call_openai(retries):
    c = openai.OpenAI(base_url=base + "/v1", api_key="stand-in-not-a-key", max_retries=retries)
    try: c.chat.completions.create(model="stand-in", messages=[{"role": "user", "content": "hi"}])
    except openai.RateLimitError as e: return type(e).__name__, e.status_code
def call_anthropic(retries):
    c = anthropic.Anthropic(base_url=base, api_key="stand-in-not-a-key", max_retries=retries)
    try: c.messages.create(model="stand-in", max_tokens=8, messages=[{"role": "user", "content": "hi"}])
    except anthropic.RateLimitError as e: return type(e).__name__, e.status_code

call_openai(0); call_anthropic(0)        # warm-up: the first call pays for imports and connection set-up
print(f"openai {openai.__version__}, anthropic {anthropic.__version__}; every request below goes to a local stand-in that always answers 429")
print(f"{'SDK':<10}{'429 is a':<28}{'max_retries':>12}{'requests the server saw':>25}{'seconds':>9}")
for sdk, call, modes in (("openai", call_openai, ("rate", "quota")), ("anthropic", call_anthropic, ("rate", "spend"))):
    for mode in modes:
        for retries in (0, 2, 5):
            STATE.update(mode=mode, hits=0); t0 = time.time(); call(retries)
            label = {"rate": "rate limit", "quota": "spend/credit limit", "spend": "spend-cap limit"}[mode]
            print(f"{sdk:<10}{label:<28}{retries:>12}{STATE['hits']:>25}{time.time() - t0:>9.2f}")
```

**Output:**

```text
openai 3.76.1, anthropic 2.25.0; every request below goes to a local stand-in that always answers 429
SDK       429 is a                     max_retries  requests the server saw  seconds
openai    rate limit                             0                        1     0.01
openai    rate limit                             2                        3     0.10
openai    rate limit                             5                        6     0.19
openai    spend/credit limit                     0                        1     0.04
openai    spend/credit limit                     2                        3     1.31
openai    spend/credit limit                     5                        6    12.80
anthropic rate limit                             0                        1     0.04
anthropic rate limit                             2                        3     2.04
anthropic rate limit                             5                        6     5.05
anthropic spend-cap limit                        0                        1     0.03
anthropic spend-cap limit                        2                        3     1.50
anthropic spend-cap limit                        5                        6    13.43
```

Three results. **`max_retries` is the number of retries**: 2 gives 3 requests at the server and 5 gives 6, which matches the OpenAI guide's sentence about two retries and three attempts. **The wait comes from the server when it sends one**: the OpenAI-shaped rate limit with `retry-after-ms: 20` retried five times in 0.19 s, and the Anthropic-shaped one with `retry-after: 1` took 2.04 s for two retries. **Both SDKs retry the spend and credit errors as well.** With five retries the OpenAI client made six requests over 12.8 s and the Anthropic client six over 13.4 s to a limit that would not lift, and with the default of two it made three. A wrapper with its own loop of 3 attempts around a client with the default 2 retries sends up to 9 requests per call, 3 times the intended load. This is what the guide's "disable SDK retries" advice prevents. The fix is the policy of Step 3, built on `max_retries=0`.

### Step 3: a policy that reads the error

The stand-in now has four scripted behaviours (a rate limit that clears after two refusals, a 503 overloaded that clears after two, a spend cap that never clears, and a 400). The client uses only the standard library. Its rules, in order: stop if `x-should-retry` is `false`; stop on a spend or credit code; on a 429 or a 5xx wait for `retry-after-ms`, else `retry-after`, else a full-jitter delay; stop when the next wait would pass the deadline; stop on any other 4xx. After a success it reads the Anthropic remaining and reset headers to pace the next request.

```python
import json, random, threading, time, urllib.request, urllib.error
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# ---------- a local stand-in with four scripted behaviours (header names follow the Anthropic rate-limits page, opened 2026-12-26) ----------
SEEN = {}
class StandIn(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        self.rfile.read(int(self.headers.get("content-length", 0)))
        scenario = self.headers["x-scenario"]; SEEN[scenario] = n = SEEN.get(scenario, 0) + 1
        status, body, headers = 200, {"type": "message", "content": [{"type": "text", "text": "ok"}]}, {}
        if scenario == "rate" and n <= 2:
            status, headers = 429, {"retry-after-ms": "30"}
            body = {"type": "error", "error": {"type": "rate_limit_error", "message": "stand-in: rate limit"}}
        elif scenario == "spend":
            status = 429                                           # no retry-after on a spend cap, as on the page
            body = {"type": "error", "error": {"type": "rate_limit_error", "message": "stand-in: spend cap", "details": {"error_code": "enforced_spend_limit_reached"}}}
        elif scenario == "overloaded" and n <= 2:
            status, body = 503, {"type": "error", "error": {"type": "overloaded_error", "message": "stand-in: overloaded"}}
        elif scenario == "bad":
            status, body = 400, {"type": "error", "error": {"type": "invalid_request_error", "message": "stand-in: bad request"}}
        if status == 200:
            headers = {"anthropic-ratelimit-requests-remaining": "0" if scenario == "rate" else "17", "anthropic-ratelimit-requests-reset": "2026-12-26T10:00:02Z"}
        data = json.dumps(body).encode()
        self.send_response(status); self.send_header("content-length", str(len(data)))
        for k, v in headers.items(): self.send_header(k, v)
        self.end_headers(); self.wfile.write(data)

server = ThreadingHTTPServer(("127.0.0.1", 0), StandIn); threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{server.server_address[1]}/v1/messages"

# ---------- the client policy ----------
NO_RETRY_CODES = {"enforced_spend_limit_reached", "credit_balance_exhausted", "billing_not_active", "api_key_spend_limit_exceeded"}

def post(scenario):
    req = urllib.request.Request(URL, data=b"{}", headers={"x-scenario": scenario, "content-type": "application/json"})
    try:
        with urllib.request.urlopen(req) as r: return r.status, json.load(r), r.headers
    except urllib.error.HTTPError as e: return e.code, json.load(e), e.headers

def decide(status, body, headers, attempt):
    """Return ('done'|'stop'|'retry', seconds_to_wait, reason)."""
    if status == 200: return "done", 0, "ok"
    code = (body.get("error", {}).get("details") or {}).get("error_code") or body.get("error", {}).get("code")
    if headers.get("x-should-retry") == "false": return "stop", 0, "server says do not retry"
    if code in NO_RETRY_CODES: return "stop", 0, f"quota or spend limit ({code}): a human has to act"
    if status in (429, 500, 502, 503, 529):
        if headers.get("retry-after-ms"): return "retry", int(headers["retry-after-ms"]) / 1000, "server gave retry-after-ms"
        if headers.get("retry-after"): return "retry", float(headers["retry-after"]), "server gave retry-after"
        return "retry", random.uniform(0, min(0.05 * 2 ** attempt, 2.0)), "full jitter"
    return "stop", 0, f"HTTP {status} is not transient"

def send(scenario, max_attempts=5, deadline=3.0):
    start = time.monotonic(); log = []
    for attempt in range(1, max_attempts + 1):
        status, body, headers = post(scenario)
        verdict, wait, why = decide(status, body, headers, attempt)
        log.append(f"{status}")
        if verdict != "retry": return verdict, attempt, why, headers, "->".join(log)
        if time.monotonic() - start + wait > deadline: return "stop", attempt, "wait would pass the deadline", headers, "->".join(log)
        time.sleep(wait)
    return "stop", max_attempts, "attempts used up", headers, "->".join(log)

random.seed(3)
print(f"{'scenario':<12}{'outcome':<8}{'attempts':>9}  {'statuses':<14}reason")
for scenario in ("rate", "overloaded", "spend", "bad"):
    verdict, attempts, why, headers, log = send(scenario)
    print(f"{scenario:<12}{verdict:<8}{attempts:>9}  {log:<14}{why}")

# ---------- pacing from the documented headers on a success ----------
remaining = int(post("rate")[2]["anthropic-ratelimit-requests-remaining"])      # the third call to "rate" succeeds, with remaining 0
reset = datetime.fromisoformat(post("rate")[2]["anthropic-ratelimit-requests-reset"].replace("Z", "+00:00"))
now = datetime(2026, 12, 26, 10, 0, 0, tzinfo=timezone.utc)                    # a fixed clock so the output is repeatable
print(f"\nheaders on a success: requests-remaining {remaining}, reset {reset:%H:%M:%S}Z -> pause {max(0, (reset - now).total_seconds()):.0f} s before the next request, instead of sending one and getting a 429")
```

**Output:**

```text
scenario    outcome  attempts  statuses      reason
rate        done            3  429->429->200 ok
overloaded  done            3  503->503->200 ok
spend       stop            1  429           quota or spend limit (enforced_spend_limit_reached): a human has to act
bad         stop            1  400           HTTP 400 is not transient

headers on a success: requests-remaining 0, reset 10:00:02Z -> pause 2 s before the next request, instead of sending one and getting a 429
```

The rate limit and the overload each took three attempts (two refusals, one success). The spend cap stopped on the first response, with the reason written in the log: **one request, not six**. The 400 stopped immediately because retrying a malformed request cannot help. The last line is the pacing rule: when a success reports zero requests remaining and a reset time two seconds away, wait for the reset instead of sending a request that will be refused. (OpenAI's guide tells you not to schedule retries from its `x-ratelimit-reset-*` headers, so use those for monitoring and `retry-after` for waiting; the program's pacing follows the Anthropic page's definition of its reset header.)

### Step 4: the same two responses from a shell

A 20-line stand-in, `serve_429.py`, answers 429 with a `retry-after` on one path and with a spend-cap body and no `retry-after` on the other. From a shell:

```bash
python serve_429.py 8766 &
curl -si -X POST -d '{}' http://127.0.0.1:8766/v1/messages/rate
curl -si -X POST -d '{}' http://127.0.0.1:8766/v1/messages/spend
```

**Output:**

```text
--- POST /v1/messages/rate
HTTP/1.0 429 Too Many Requests
Server: BaseHTTP/0.6 Python/3.12.14
Date: Sat, 26 Dec 2026 09:49:27 GMT
content-type: application/json
content-length: 79
retry-after: 2
anthropic-ratelimit-requests-remaining: 0

{"type": "error", "error": {"type": "rate_limit_error", "message": "stand-in"}}
--- POST /v1/messages/spend
HTTP/1.0 429 Too Many Requests
Server: BaseHTTP/0.6 Python/3.12.14
Date: Sat, 26 Dec 2026 09:49:28 GMT
content-type: application/json
content-length: 138

{"type": "error", "error": {"type": "rate_limit_error", "message": "stand-in", "details": {"error_code": "enforced_spend_limit_reached"}}}
```

The difference between the two is in the body and in the absence of a header: nothing in the status line separates them. A monitor that counts "429s" as one number cannot tell a busy minute from a month that has ended; count them by `error.code` (or by `error.details.error_code`).

### Step 5: a budget guard in front of the model

The last program is a guard for a made-up monthly cap of $50 and a soft limit at 80% of it. Before each call it reserves the worst case (input tokens plus the `max_tokens` you set, priced at the output rate); past the soft limit it switches to a cheaper model; at the cap it refuses. It then runs a month of 12,000 requests (400 a day) with the same traffic once without the guard and once with it. Prices: $1 and $4 per million tokens for the large model, $0.10 and $0.40 for the small one, all made up.

```python
import random

PRICE = {"big": (1.00, 4.00), "small": (0.10, 0.40)}          # made-up USD per million tokens: (input, output)
CAP, SOFT = 50.00, 0.80                                          # a monthly cap of $50 and a soft limit at 80% of it

class Guard:
    """Reserve the worst case before a call, settle the real cost after it, degrade at the soft limit, refuse at the cap."""
    def __init__(self): self.spent = 0.0; self.refused = 0; self.degraded = 0; self.served = 0
    def worst_case(self, model, tokens_in, max_tokens): p = PRICE[model]; return (tokens_in * p[0] + max_tokens * p[1]) / 1e6
    def choose(self, tokens_in, max_tokens):
        if self.spent + self.worst_case("big", tokens_in, max_tokens) > CAP * SOFT:
            if self.spent + self.worst_case("small", tokens_in, max_tokens) > CAP: self.refused += 1; return None
            self.degraded += 1; return "small"
        return "big"
    def settle(self, model, tokens_in, tokens_out): p = PRICE[model]; self.spent += (tokens_in * p[0] + tokens_out * p[1]) / 1e6; self.served += 1

rng = random.Random(11)
requests = [(rng.randint(500, 4000), rng.randint(100, 900)) for _ in range(30 * 400)]      # 400 requests a day for 30 days: (input tokens, output tokens)

def month(guarded):
    g = Guard(); unguarded = 0.0; milestones = {}
    for i, (tin, tout) in enumerate(requests):
        day = i // 400 + 1
        if guarded:
            model = g.choose(tin, 1_000)                      # the application sets max_tokens = 1,000
            if model: g.settle(model, tin, tout)
            spent = g.spent
        else:
            unguarded += (tin * PRICE["big"][0] + tout * PRICE["big"][1]) / 1e6; spent = unguarded
        if (i + 1) % 400 == 0 and day % 5 == 0: milestones[day] = spent
    return g, unguarded, milestones

g, _, m_g = month(True); _, _, m_u = month(False); unguarded = m_u[30]
print(f"{'day':>4}{'no guard: spent':>17}{'guard: spent':>15}")
for day in sorted(m_u): print(f"{day:>4}{'$' + format(m_u[day], '.2f'):>17}{'$' + format(m_g[day], '.2f'):>15}")
print(f"\nno guard : ${unguarded:.2f} for {len(requests):,} requests (over the $50 cap)")
print(f"guard    : ${g.spent:.2f}; served {g.served:,} ({g.degraded:,} of them on the small model), refused {g.refused:,}")
```

**Output:**

```text
 day  no guard: spent   guard: spent
   5            $8.41          $8.41
  10           $16.95         $16.95
  15           $25.47         $25.47
  20           $33.90         $33.90
  25           $42.44         $40.24
  30           $50.85         $41.08

no guard : $50.85 for 12,000 requests (over the $50 cap)
guard    : $41.08; served 12,000 (2,573 of them on the small model), refused 0
```

Without a guard the month costs $50.85, over the cap, and the provider's limit (if you have set one) would fire as a refusal in the last days. With the guard the spend is $41.08, all 12,000 requests were served, and 2,573 of them, the ones after the soft limit of $40 was crossed on day 24, ran on the small model. What the guard does *not* decide is whether the small model is good enough for those requests: Lesson 14's measurement of a small model on your own task is the input to that choice, and Lesson 17 puts the switch inside a router.

---

## 6. Going Deeper: Where the Numbers Come From and Where They Hide

**Spend limits and rate limits are different mechanisms.** Anthropic's page separates them at the top: "Spend limits set a maximum monthly cost an organization can incur", and "rate limits set the maximum number of API requests an organization can make over a defined period of time". The OpenAI page lists spend-related 429 codes next to the rate codes. In both, a cap you set yourself below the tier's cap is possible, and on Anthropic reaching it returns a 400 rather than a 429. So a client that handles only 429 will miss one of the two. The design consequence is a central place that classifies every provider error into a small set (retry later, stop for money, fix the request, provider fault), which is what Lesson 17's abstraction layer is for.

**Output tokens are the expensive ones.** On the Anthropic pricing page every listed model charges several times more per output token than per input token (for the rows I read, 5 times), so a long answer costs more than a long prompt of the same length, and a verbose system prompt matters less than a verbose answer. The made-up price list in this lesson uses a ratio of 4, to make the same point without quoting a price.

**Reasoning and tool overhead are billed as tokens.** The pricing page lists a tool-use system prompt of several hundred tokens per request when tools are present, and web search at $10 per 1,000 searches on the Claude API on 2026-12-26, in addition to tokens. A cost model that counts only your own prompt will undercount; measure the `usage` fields the API returns for a day of real traffic and compare them with your estimate.

**Where limits bite in a real system.** Not at the average but at the burst: a batch job that starts on the hour, a deploy that restarts every worker, a cache that expires for everyone at once. Four defences, in order of how often they matter: smooth the start (a queue with a rate that is a fraction of the limit), spread retries (jitter), cap concurrency (a semaphore), and ramp up after a pause (the Anthropic page asks for "at most one step per minute" after a ramp-limit refusal). Lesson 17's router adds a fifth: send overflow to a second provider or a smaller model.

**Quota as a design input.** A limit is part of the capacity plan: requests per minute that you can serve is the smaller of your request limit and your token limit divided by your tokens per request (Section 4), and your token count per request is something you control through prompt length, caching and `max_tokens`. If a plan needs more than the limit, there are three levers (shrink the tokens, spread the load, ask the provider for a higher tier) and the third is the slowest.

**What this lesson does not cover.** Provider-specific price tables, the per-model limit tables (I read the structure and not the numbers, because they change), per-user quotas inside your own product, and billing alerts in a cloud console. For a per-user quota the token bucket of Section 4 is the building block, with one bucket per user.

---

## 7. Hands-On Lab: Price, Limit, Retry, Cap

**Goal.** By the end you will have priced your own workload with a function you checked against a documented example, found which limit binds for it, watched the SDK retry a spend error, and put a guard in front of a call.

**Setup.** Python 3.10 or newer. `pip install openai anthropic` for Step 3 only (the other steps are standard library). The programs of Sections 3 to 5 are the lab. No key and no network are needed.

### Step 1: price your workload

In `cost.py` replace the made-up prices with the ones from the page of the provider you use (open the page, note the date) and your own token counts per request (take them from the `usage` field of a few real responses). Keep the two page checks at the top: they should still print 0.58 and 0.428 if you keep the page's inputs.

### Step 2: find the binding limit

In `limits.py` set `RPM` and `TPM` to your tier's numbers and your own tokens per request. Is your traffic limited by requests or by tokens? What is the smallest change (shorter prompts, caching, a lower `max_tokens`) that raises the throughput the most?

### Change one thing and predict

In `herd.py`, change `CAPACITY = 20` to `CAPACITY = 40` and keep 200 clients. **Predict** the requests sent under the fixed one-second wait and under full jitter, and the second at which the last client is served under the fixed wait.

<details>
<summary>Answer</summary>

With 40 requests accepted per second the 200 clients are served in 5 seconds at best. The fixed one-second wait serves 40 clients in each of the seconds 0 to 4, so it sends 200 + 160 + 120 + 80 + 40 = 600 requests and the last client is served at second 4. Full jitter spreads the retries and sends fewer than the 670 of the original run. The run:

```text
200 clients start together, the server takes 40 requests per second (so 5 seconds is the best possible finish)
retry policy   requests sent  refused (429)  median done at  last done at
fixed 1 s                600            400             2 s           4 s
exponential              600            400             6 s          30 s
full jitter              492            292             2 s           8 s
```

Doubling the capacity cuts the fixed wait's requests from 1,100 to 600 and its last second from 9 to 4, and full jitter now sends 492 requests against 670. The lesson is that capacity and retry policy interact: a retry policy tuned for a tight limit is wasteful after the limit is raised, and one tuned for a loose limit melts down when the limit is lowered, so test the policy against a stand-in with the limit set below your real one.
</details>

### Step 3: watch your SDK

Run `sdk_retries.py`, then change the spend-limit stand-in to answer with the status and body you have seen from your provider, if you have any logs. Does your SDK version retry it? Set `max_retries=0` in your application's client and put the policy of Step 3 of Section 5 around it.

### Step 4: the guard

In `budget_guard.py` set `CAP` to 40.00 and `SOFT` to 0.50. On which day does the first request move to the small model, and how many requests in the month run on it? Then set `SOFT` to 1.0: what changes? What would you tell the product owner about the choice of soft limit?

### Stretch

Add a per-user bucket to `retry_client.py` so that one user cannot spend more than 10% of the request budget in a minute, and measure how many of 100 simulated users get refused when one of them sends a burst. No solution is given.

### What you should have noticed

A cost function is easy to check against a documented example and should be. Two limits bind in turn, and the one that binds depends on request size. The same status code can mean "wait" or "stop", the SDK defaults do not distinguish them, and retries multiply when layered. A budget guard turns an abrupt cap into a gradual degradation, and what it degrades to is a quality decision that needs a measurement.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The error rate is 100% for ten minutes after a deploy, and then recovers on its own.</b></summary>

**Situation.** Every worker restarts at once after a deploy, and for several minutes most calls fail with 429, although the average traffic is far under the limit.

**Question.** What do you check?

**Answer.** The shape of the traffic, not the average (Section 4, bucket and herd): all workers start together and send a burst, and then retry together. Look at requests per second at the start in your logs, count how many attempts each call made, and check whether retries carry jitter and the server's `retry-after`. Fix by staggering the restart or adding a start-up delay with jitter, capping concurrency, and ramping the traffic up (the Anthropic page asks for steps, not jumps). Also check for layered retries: the SDK's own retries multiply with a wrapper's (Step 2).
</details>

<details>
<summary><b>Checkpoint 2: Retries run for minutes and then the application reports a 429 that never clears.</b></summary>

**Situation.** Logs show the same request being retried with growing waits, and the provider's console shows the account has reached a monthly cap.

**Question.** What do you check?

**Answer.** The error code in the body, which your client should have read at the first response (Step 3). A spend, credit or billing code is not transient: the page says access resumes at the start of the next month or when the cap is raised, and that retrying fails until then. Add the code to the stop list, trip a circuit breaker, alert the person who owns the account, and make the user-facing behaviour explicit (a message, a fallback to a cheaper model or a queue) rather than a long hang. Review the guard of Step 5: a soft limit would have degraded the service days before the cap.
</details>

<details>
<summary><b>Checkpoint 3: The bill is higher than the estimate made from prompt lengths.</b></summary>

**Situation.** The monthly bill is 40% above the estimate, and request counts match the forecast.

**Question.** What do you check?

**Answer.** The token fields that the estimate left out. Sum the `usage` fields of a day of real responses (input, output, cached and written-to-cache tokens, reasoning tokens if the model reports them) and compare with the estimate line by line. Common gaps are output length (output costs several times as much as input), the system prompt and tool definitions added to every request, a tokenizer that produces more tokens for your text than the one used to estimate (the Anthropic page says about 30 percent for its newer tokenizer), retries that were billed, and cache writes that were never read (Section 3). Then re-run `cost.py` with the measured numbers and check that it reproduces the bill.
</details>

---

## Key takeaways

- **Is a 429 always a reason to wait?** No: a rate limit clears with a short wait, and a spend, credit or billing limit does not; in Step 3 the first took 3 attempts and the second 1, and the code in the body is what tells them apart.
- **Do the SDKs know the difference?** No: with `max_retries` of 2 both the `openai` and `anthropic` clients sent 3 requests to a stand-in that answered a spend error, and with 5 they sent 6 over about 13 seconds; set `max_retries=0` and own the policy.
- **What do retries cost?** More than they look: 200 clients against a 20-per-second limit sent 1,100 requests with fixed or exponential waits and 670 with full jitter, and layered retries multiply (3 by 3 is 9).
- **Why can you be refused under the stated limit?** Because limits are enforced as buckets that refill continuously: a limit of 60 per minute enforced as one per second refused 9 of 10 requests sent in half a second.
- **Which of two limits binds?** The smaller of the request limit and the token limit divided by tokens per request: with 1,000 requests and 400,000 tokens per minute the crossover is 400 tokens per request, and a 20,000-token request allows 20 per minute.
- **When does caching pay?** After one read for a 5-minute write (1.25x write, 0.1x read) and after two for a 1-hour write (2x write), which I checked against the pricing page's own statement; with no reads it is a loss.
- **How do you keep a bill in a budget?** Reserve the worst case before the call, settle the real cost after it, degrade at a soft limit and refuse at the cap: the month in Step 5 cost $41.08 against $50.85 with every request served.
- **Can you trust a price from a lesson?** Not for long: the numbers here are made up or dated 2026-12-26, so read the provider's page, note the date, and keep the cost function checked against a worked example.

## Glossary: terms in one line

- **rate limit**: a cap on requests or tokens per unit of time, enforced as a bucket.
- **spend limit**: a cap on money per month, which returns an error that waiting does not cure.
- **RPM, TPM, RPD**: requests per minute, tokens per minute and requests per day, as providers meter them.
- **ITPM, OTPM**: input and output tokens per minute, metered separately by some providers.
- **token bucket**: a counter that refills at a fixed rate up to a capacity and is drained by each request.
- **full jitter**: waiting a random time between zero and the exponential cap before a retry.
- **thundering herd**: many clients retrying at the same moments and overloading a recovering service.
- **retry-after**: a header with the time to wait before the next attempt.
- **prompt caching**: storing a processed prompt prefix so later requests read it at a lower price.
- **Batch API**: asynchronous processing at a discount, with a completion window of hours.

---

## Further Reading & Sources

Pages opened through WebFetch for this lesson (2026-12-26); no figure is quoted from a page that was not opened.

- [OpenAI: Rate limits](https://developers.openai.com/api/docs/guides/rate-limits) - limit types, the `x-ratelimit-*`, `retry-after-ms`, `Retry-After` and `x-should-retry` headers, the 429 codes, the SDK retry sentences, the `max_tokens` warning.
- [OpenAI: Batch API](https://developers.openai.com/api/docs/guides/batch) - the 50% discount, the 24-hour window, the file format and the limits per batch.
- [Anthropic: Rate limits](https://platform.claude.com/docs/en/api/rate-limits) - spend limits and rate limits, the token bucket statement, cache-aware ITPM, ramp limits, the response headers, workspace limits.
- [Anthropic: Pricing](https://platform.claude.com/docs/en/about-claude/pricing) - cache multipliers, the Batch discount, the tokenizer note, the worked example the cost function is checked against.
- [Gemini API: Rate limits](https://aistudio.google.com/docs/rate-limits) - RPM, TPM and RPD, per-project scope, tiers, `RESOURCE_EXHAUSTED`.
- [AWS Architecture Blog: Exponential Backoff and Jitter](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/) - not opened for this lesson; listed as the usual source for the names of the jitter variants.

---

## Next

Continue to **[17-provider-abstraction-and-model-routing](../17-provider-abstraction-and-model-routing/README.md)** to put one interface in front of several providers, and to route each request to a model by cost, capacity and quality.
