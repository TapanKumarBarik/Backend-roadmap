# Lesson 12: Rate Limiting Algorithms — Token Bucket vs Sliding Window vs Fixed Window

<!-- hero: hld -->
**Track 03: API Design · Lesson 12 of 23** · Prerequisites: [Lesson 11: API Error Handling](../11-api-error-handling/README.md).

> [!sixty]
> 1. **Fixed window counters allow 2× boundary bursts.** Sending 100 requests at `12:00:59` and 100 at `12:01:00` passes both windows (`≤ 100` each) while slamming the backend with 200 requests in 2 seconds.
> 2. **Token bucket is the standard choice for public APIs.** Storing just two numbers per key (`tokens` and `last_refill_ts`), it permits controlled bursts up to bucket capacity $C$ and sustains a steady average refill rate $r$.
> 3. **Refill token buckets lazily on request arrival—never with per-key timers.** Compute `tokens = min(C, tokens + Δt * rate)` when a request arrives, keeping state at $O(K)$ across millions of keys.
> 4. **Sliding window log is exact but memory-heavy ($O(K \cdot L)$).** Storing a timestamp per request blows up memory at high limits (1M keys × 1,000 req/min); **sliding window counter** approximates it with just 2 integers per key.
> 5. **Leaky bucket smooths egress traffic to a fixed rate.** When protecting a strict downstream provider (like an SMS gateway), queue/drain requests at a constant rate instead of allowing bursts.

> [!TIP]
> **Free PDF Notes:** [Download SD-C-012.pdf](/notes/system-design/SD-C-012.pdf) · [Phase 2, API Design (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf)

> [!NOTE]
> **The Golden Rule of Rate Algorithms:** Document limits as **rate + burst**, implement refill **lazily** from elapsed time (no background timer per key), and never claim a fixed window is “exact”—clients can get **2×** across a boundary.

## Roadmap

Choosing the wrong rate-limiting algorithm either lets 2× boundary spikes melt your origin or blows up Redis memory storing per-request timestamps.

After this lecture you will be able to:
- Compare Fixed Window, Sliding Window Log, Sliding Window Counter, Token Bucket, and Leaky Bucket across memory, accuracy, and burst behavior.
- Explain why Fixed Window allows 2× bursts at minute boundaries and how Sliding Window Counter eliminates that cliff with two integers.
- Implement lazy Token Bucket refill math (`tokens = min(C, tokens + Δt * rate)`) with $O(K)$ state per key.
- Select the right algorithm for public APIs (Token Bucket), strict per-minute quotas (Sliding Counter), and smooth downstream egress (Leaky Bucket).

> [!key]
> Token Bucket (`tokens` + `last_refill_ts`, refilled lazily) is the go-to public API limiter for rate + controlled burst, Sliding Window Counter enforces strict per-window quotas in $O(1)$ space per key, and Leaky Bucket smooths bursty traffic into a steady egress rate.

---

## 1. Core Definition & Taxonomic Comparison

Your public API allows 100 requests/minute per API key with short bursts up to 20. Enforcement depends on **how you count**.

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Fixed window** | One counter per key per wall-clock window | `rl:key42:12:00` INCR; resets at `:01` |
| **Sliding window log** | Timestamp per request; count last $N$ seconds | Exact; memory ∝ limit |
| **Sliding window counter** | Two weighted counters | Approx; 2 ints per key |
| **Token bucket** | Refill rate + capacity (burst) | Stripe / AWS API Gateway style |
| **Leaky bucket** | Queue drained at fixed rate | Smooth SMS provider egress |

---

## 2. Component Breakdown, Anatomy & Observability Gap

<!-- play: token-bucket -->

> [!model]
> Think of a **token bucket** as a coffee punch card that automatically earns fractional punches over time up to a max cap $C$: an idle user can spend a burst of $C$ punches at once, then is paced by the steady refill rate.

> [!pitfall]
> **Using Sliding Window Log at high limits or running a background timer to refill Token Buckets.** Storing 1,000 timestamps per key across 1M keys consumes gigabytes of Redis RAM (`O(K × L)`), and spawning background refill jobs for millions of keys wastes CPU on idle users—always refill lazily on arrival.

**Fixed window boundary problem:** 100 at `12:00:59` + 100 at `12:01:00` ⇒ **200 in ~2 seconds**, yet each window says ≤ 100.

**Sliding counter estimate** at $t$ seconds into the window:

$$
\text{estimate} = C_{\text{curr}} + C_{\text{prev}} \times \left(1 - \frac{t}{W}\right)
$$

Example: previous 80, current 30, $t=15$, $W=60$:

$$
30 + 80 \times (1 - 15/60) = 30 + 60 = 90 \quad (\text{allow if limit } 100)
$$

**Token bucket lazy refill:**

$$
tokens = \min(C,\ tokens + \Delta t \times rate)
$$

> [!WARNING]
> **The Observability Gap:** Gateway `429` counts show rejects; they do **not** show boundary double-burst *allows*. Measure **requests in rolling 1 s / 10 s** histograms per key, not only per-minute counters, or you will bless a fixed-window design that still melts origin.

```mermaid
flowchart TD
    subgraph FW[Fixed window]
      direction TB
      A[100 at 12:00:59] --> B[100 at 12:01:00]
      B --> C[200 in 2s allowed]
    end
    subgraph TB[Token bucket]
      direction TB
      D[capacity 20] --> E[refill 100/min]
      E --> F[burst then pace]
    end
```

---

## 3. Mathematical Model & Saturation

Token bucket after idle (full): first minute max throughput:

$$
N_{\max}(T) = C + rate \times T
$$

With $C=20$, $rate=100/\text{min}$, $T=1\text{ min}$: up to **120** requests in that minute; long-run average = rate.

| Algorithm | State/key | Accuracy | Burst behavior |
| :--- | :--- | :--- | :--- |
| Fixed window | 1 counter | Up to 2× at edges | Double burst |
| Sliding log | 1 ts / request | Exact | None beyond limit |
| Sliding counter | 2 counters | Within a few % | None beyond limit |
| Token bucket | tokens + ts | Exact rate | Up to capacity |
| Leaky bucket | queue / level | Exact output rate | Queued, not served |

**Headroom:** Prefer token bucket for public APIs; sliding counter when you need strict per-minute without 2× edges.

---

## 4. Metrics, Percentiles & Distributions

| Metric | Use |
| :--- | :--- |
| `429` rate per key | Abuse vs mis-tuned clients |
| Tokens remaining p50 | Burst headroom |
| Rolling 1 s RPS p99 | Catch boundary spikes |
| Memory / key | Log vs bucket cost |

---

## 5. Compounding Effects at Scale

Sliding log memory for $K$ keys at limit $L$:

$$
M \approx K \times L \times \text{sizeof(timestamp)}
$$

$K=10^{6}$, $L=1000$, 8 B → **8 billion bytes ≈ 8 GB** just for timestamps (plus Redis overhead → tens of GB). Token bucket: ~2 numbers × $10^{6}$ → tens of MB.

| Keys | Algorithm | Order of memory |
| :--- | :--- | :--- |
| 1M @ 1k/min | Sliding log | Tens of GB |
| 1M | Token bucket | Tens of MB |
| 1M | Sliding counter | Tens of MB |

---

## 6. Numbers Every Backend Engineer Must Know

| Fact | Value |
| :--- | :--- |
| Common public default | 100/min + burst 20 |
| Refill interval @ 100/min | 1 token / 0.6 s |
| Fixed-window worst case | 2× limit |
| AWS API GW / Stripe | Token bucket family |

---

## 7. Protocol & Network Deep Dive

Reject with `429 Too Many Requests`. Compare burst under each algorithm (limit 100/min, bucket 20, leak 1/0.6 s)—idle client sends 60 at once; first 6 seconds:

| Algorithm | Through in first 6 s |
| :--- | :--- |
| Fixed window | Up to 60 (or 200 across boundary) |
| Sliding window | Up to 60; never >100 in any 60 s |
| Token bucket | 20 + ~10 refill ≈ 30; rest 429 |
| Leaky bucket | ~10 served; others wait/drop |

```mermaid
sequenceDiagram
    participant Client
    participant Limiter
    Client->>Limiter: 25 req in 1s (full bucket=20)
    Limiter-->>Client: 20 × 200
    Limiter-->>Client: 5 × 429
    Note over Limiter: then ~1 token / 0.6s
```

---

## 8. Hierarchical Budgets & Capacity Sizing

| Knob | Budget |
| :--- | :--- |
| Sustained rate | Protect origin RPS / DB |
| Burst capacity | One page-load fan-out (5–20) |
| State memory | Prefer O(1) per key |
| Decision latency | Sub-ms local; ms if Redis |

---

## 9. Top Engineering Mitigation Techniques

1. Token bucket for public APIs (rate + burst).
2. Sliding counter when strict per-minute matters.
3. Leaky bucket toward fragile downstreams (SMS).
4. Lazy refill from timestamps.
5. Avoid sliding logs at high limits.

---

## 10. Production War Story (SEV-1 Post-Mortem)

**Impact:** Origin DB CPU 95% every minute boundary. Fixed-window limiter allowed 2× marketing blast at `:00`.

```mermaid
sequenceDiagram
    participant Campaign
    participant GW
    participant DB
    Note over Campaign: 50k clients fire at 12:00:00
    Campaign->>GW: burst (new window counters = 0)
    GW->>DB: 2× intended QPS for 2s
    DB-->>GW: timeouts → 503 cascade
```

**Fix:** Token bucket with burst 20; rolling RPS alerts; document rate+burst in developer docs.

---

## 11. Multi-Language Production Code

````carousel
```go
package ratelimit

import "time"

type TokenBucket struct {
	Capacity float64
	Rate     float64 // tokens per second
	Tokens   float64
	Last     time.Time
}

func (b *TokenBucket) Allow(now time.Time) bool {
	elapsed := now.Sub(b.Last).Seconds()
	b.Tokens = min(b.Capacity, b.Tokens+elapsed*b.Rate)
	b.Last = now
	if b.Tokens < 1 {
		return false
	}
	b.Tokens--
	return true
}
```
<!-- slide -->
```typescript
export class TokenBucket {
  constructor(
    private capacity: number,
    private ratePerSec: number,
    private tokens = capacity,
    private last = Date.now(),
  ) {}

  allow(now = Date.now()): boolean {
    const elapsed = (now - this.last) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.ratePerSec);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

export function slidingEstimate(prev: number, curr: number, elapsedSec: number, windowSec: number) {
  return curr + prev * (1 - elapsedSec / windowSec);
}
```
<!-- slide -->
```python
import time

class TokenBucket:
    def __init__(self, capacity: float, rate_per_sec: float):
        self.capacity = capacity
        self.rate = rate_per_sec
        self.tokens = capacity
        self.ts = time.monotonic()

    def allow(self) -> bool:
        now = time.monotonic()
        self.tokens = min(self.capacity, self.tokens + (now - self.ts) * self.rate)
        self.ts = now
        if self.tokens < 1:
            return False
        self.tokens -= 1
        return True

def sliding_estimate(prev: float, curr: float, elapsed: float, window: float) -> float:
    return curr + prev * (1 - elapsed / window)
```
<!-- slide -->
```csharp
public sealed class TokenBucket
{
    private readonly double _capacity;
    private readonly double _ratePerSec;
    private double _tokens;
    private long _lastTicks = Environment.TickCount64;

    public TokenBucket(double capacity, double ratePerSec)
    {
        _capacity = capacity;
        _ratePerSec = ratePerSec;
        _tokens = capacity;
    }

    public bool Allow()
    {
        var now = Environment.TickCount64;
        var elapsed = (now - _lastTicks) / 1000.0;
        _tokens = Math.Min(_capacity, _tokens + elapsed * _ratePerSec);
        _lastTicks = now;
        if (_tokens < 1) return false;
        _tokens -= 1;
        return true;
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows

```bash
python -c "
from math import inf
prev,curr,t,W,limit=80,30,15,60,100
est=curr+prev*(1-t/W)
print(est, 'allow' if est<limit else 'deny')
"

python -c "
class TB:
  def __init__(s,c,r): s.c=c; s.r=r; s.t=c; s.ts=0
  def allow(s,now):
    s.t=min(s.c,s.t+(now-s.ts)*s.r); s.ts=now
    if s.t<1: return False
    s.t-=1; return True
b=TB(20,100/60)
print(sum(b.allow(0) for _ in range(25)), 'of 25 at t=0')
"
```

---

## 13. Common Mistakes to Avoid

- Quoting fixed window as exact.
- Sliding log at high limits (memory blowup).
- Background job to refill every bucket.
- No separate burst knob for token bucket.
- Using leaky bucket when users expect low latency bursts.

---

## 14. Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| **Fixed window** | One counter per key per window |
| **Boundary burst** | 2× limit across a window edge |
| **Sliding log** | Exact; one timestamp per request |
| **Sliding counter** | Two weighted counters |
| **Token bucket** | Refill rate + bucket size |
| **Leaky bucket** | Queue drained at fixed rate |
| **Lazy refill** | Compute tokens from elapsed time |
| **429** | Too Many Requests |

---

## Interview questions

> [!interview]
> **Why does a Fixed Window rate limiter allow 2× the documented rate, and how does Sliding Window Counter fix it?**  
> Fixed Window resets at wall-clock boundaries (`12:00`, `12:01`), so a client can send 100 requests at `12:00:59` and 100 more at `12:01:00`—200 requests in 2 seconds. Sliding Window Counter weights the previous window's count by the overlap fraction: `curr + prev * (1 - t / W)`, smoothing out boundary spikes using only 2 integers per key.

> [!interview]
> **How do you implement Token Bucket without running a background timer for every API key?**  
> Store `(tokens, last_ts)` per key and refill lazily on each incoming request: `tokens = min(C, tokens + (now - last_ts) * rate)`. If `tokens >= 1`, decrement by 1, update `last_ts = now`, and allow; otherwise reject with `429`.

> [!interview]
> **When would you choose Leaky Bucket over Token Bucket?**  
> When protecting a downstream dependency that cannot tolerate bursts at all (e.g., an SMS provider or legacy payment gateway with a strict per-second ceiling). Leaky Bucket queues/shapes traffic into a constant output rate, whereas Token Bucket permits bursts up to capacity $C$.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Rate Limiting Algorithms Quiz](/practice/quizzes/api-design-rate-limiting-algorithms/).

<details>
<summary><strong>1. In a Token Bucket with capacity $C = 20$ and refill rate $r = 100/\text{min}$, how many requests can a full bucket serve in its first minute?</strong></summary>

Up to `120` requests (`N_max = C + rate * T = 20 + 100 * 1 = 120`), after which the long-run average settles to `100/min`.
</details>

<details>
<summary><strong>2. Using Sliding Window Counter ($W = 60\text{ s}$, limit $= 100$), if `prev = 80`, `curr = 30`, and we are $t = 15\text{ s}$ into the current window, what is the estimated count?</strong></summary>

`30 + 80 × (1 - 15/60) = 30 + 60 = 90`, which is under `100`, so the request is allowed.
</details>

<details>
<summary><strong>3. Why does Sliding Window Log fail to scale for 1M API keys with a limit of 1,000 req/min?</strong></summary>

Its memory is `O(K × L)`—storing up to 1,000 timestamps per key across 1M keys requires ~1 billion timestamp entries in Redis.
</details>

<details>
<summary><strong>4. What is the memory complexity per key for Token Bucket and Sliding Window Counter?</strong></summary>

`O(1)` per key (`O(K)` total)—Token Bucket stores 2 floats (`tokens`, `last_ts`) and Sliding Window Counter stores 2 integers (`prev`, `curr`).
</details>

<details>
<summary><strong>5. Why is counting `429` rejections at the gateway insufficient to detect Fixed Window boundary bursts?</strong></summary>

The 2× burst (`100` at `:59` + `100` at `:00`) is **allowed**, so it generates zero `429`s; you must measure rolling 1 s / 10 s request histograms per key.
</details>

<details>
<summary><strong>6. Which algorithm is best when you want to smooth bursty internal jobs into a steady egress rate to a third-party SMS API?</strong></summary>

Leaky Bucket, because it drains at a fixed output rate rather than forwarding bursts.
</details>

---

## 15. Complete 12 System Design Interview Q&As

<details>
<summary><strong>Q1. Compare token bucket and sliding window. [BASIC]</strong></summary>

Token bucket stores tokens + timestamp, refills steadily, allows bursts up to capacity. Sliding window counts requests in the last N seconds (exact log or approx two counters)—stricter, no separate burst allowance.

</details>

<details>
<summary><strong>Q2. Which for a public API, and why? [BASIC]</strong></summary>

Token bucket per API key (e.g. 100/min, burst 20). Real clients are bursty; two numbers per key; “rate + burst” is easy to document.

</details>

<details>
<summary><strong>Q3. What is the fixed-window boundary problem? [BASIC]</strong></summary>

Clients can spend the full limit at the end of one window and again at the start of the next—up to 2× in a short span.

</details>

<details>
<summary><strong>Q4. What does lazy refill mean? [BASIC]</strong></summary>

On each request, add `elapsed × rate` tokens up to capacity—no per-key timer thread.

</details>

<details>
<summary><strong>Q5. Sliding counter: prev 80, curr 30, 15 s in, limit 100. Allow? [SCENARIO]</strong></summary>

$30 + 80 × (1 - 15/60) = 90$ → under 100 → allow.

</details>

<details>
<summary><strong>Q6. Full token bucket capacity 20, refill 100/min, 25 requests in 1 s? [SCENARIO]</strong></summary>

First 20 succeed, 5 get `429`; then ~1 token every 0.6 s.

</details>

<details>
<summary><strong>Q7. Downstream SMS accepts 10 msg/s. Which algorithm? [SCENARIO]</strong></summary>

Leaky bucket draining at 10/s—bursts queue; drop only when queue is full.

</details>

<details>
<summary><strong>Q8. Marketing blast hits every minute boundary. Fix? [SCENARIO]</strong></summary>

Replace fixed window with token bucket or sliding counter; stagger campaign traffic; alert on rolling 1 s RPS.

</details>

<details>
<summary><strong>Q9. Memory for 1M keys at 1k/min: sliding log vs token bucket? [TRICKY]</strong></summary>

Log: up to 1B timestamps → tens of GB. Bucket: ~2M numbers → tens of MB.

</details>

<details>
<summary><strong>Q10. Can a token bucket exceed the stated per-minute rate? [TRICKY]</strong></summary>

Yes in a single minute: $C + rate×T$ (e.g. 120). Long-run average equals refill rate.

</details>

<details>
<summary><strong>Q11. Is sliding counter fair under highly skewed previous-minute traffic? [TRICKY]</strong></summary>

It assumes even spread in the previous window, so it can over/under-estimate by a few percent. For strict fairness use a log (if limit small) or token bucket.

</details>

<details>
<summary><strong>Q12. Why not only leaky bucket for a public HTTP API? [TRICKY]</strong></summary>

Leaky bucket queues/smooths—page loads that need 10 parallel calls feel slow. Token bucket serves the burst immediately up to capacity, which matches browser/mobile fan-out.

</details>

---

## 16. One-Page Master Cheat Sheet

> [!cheatsheet] Rate Limiting Algorithms — Master Cheat Sheet
> ### 1. Algorithm Selection Guide
> - **Token Bucket:** Default for public APIs (rate + controlled burst $C$, $O(K)$ state).
> - **Sliding Window Counter:** Strict per-window limit without 2× boundary spikes (2 ints/key).
> - **Sliding Window Log:** Exact per-request timestamps ($O(K \cdot L)$ memory — low limits only).
> - **Leaky Bucket:** Smooths bursty traffic into a constant egress rate.
> - **Fixed Window:** Simplest (1 counter), but allows 2× bursts across window boundaries.
>
> ### 2. Core Equations
> - **Token Bucket Lazy Refill:** `tokens = min(C, tokens + dt * rate)` · First-minute max: `N_max(T) = C + rate * T`.
> - **Sliding Counter Estimate:** `est = curr + prev * (1 - t / W)`.
>
> ### 3. Rate Limiting Checklist
> - [ ] Document limits explicitly as **rate + burst** (e.g., 100/min, burst 20)
> - [ ] Implement Token Bucket refill lazily on request arrival (no per-key timers)
> - [ ] Return `429 Too Many Requests` with `Retry-After` and rate-limit headers
> - [ ] Monitor rolling 1 s / 10 s per-key histograms to catch boundary bursts

---

## Free PDF notes

[SD-C-012.pdf](/notes/system-design/SD-C-012.pdf) · [Phase 2, API Design (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf)

---

## Sources

- [AWS API Gateway throttling](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-request-throttling.html)
- [Stripe rate limits](https://stripe.com/docs/rate-limits)

---

## Next

Next: [Lesson 13: Distributed Rate Limiting](../13-distributed-rate-limiting/README.md). Track: [API Design overview](../README.md).
