# Lesson 18: Exponential Backoff with Jitter and Safe Retries

<!-- hero: hld -->
**Track 03: API Design · Lesson 18 of 23** · Prerequisites: [Lesson 11: API Error Handling](../11-api-error-handling/README.md), [Lesson 17: API Gateway Explained](../17-api-gateway-explained/README.md), and [API Design Overview](../README.md) · Estimated Reading Time: 30–35 minutes · Target Audience: Backend engineers wiring HTTP/gRPC clients, SREs fighting thundering-herd retries, and interview candidates who must explain why “just retry” can take down a dependency.

**Exponential backoff with jitter** spreads retries over time. If 1,000 clients fail together, a fixed 100 ms delay sends all of them back together. With full jitter, each client draws its own wait between 0 and 100 ms. The next window doubles until it reaches a cap.

**Full jitter formula** · For retry number `n` starting at 1, draw a delay uniformly from zero to `min(cap, base × 2^(n − 1))`. The original request is attempt 1. Its first retry is attempt 2.

[Try the interactive retry calculator](/topics/exponential-backoff/) · [Download the five-page PDF](/notes/system-design/SD-C-018.pdf)

## Calculate three retries by hand

Use a 100 ms base, a 250 ms cap and retry numbers starting at 1. The upper limit is `min(250, 100 × 2^(retry − 1))` milliseconds.

| Retry | Upper limit | Example random draw | Wait | Total waiting |
| --- | ---: | ---: | ---: | ---: |
| 1 | 100 ms | 0.40 | 40 ms | 40 ms |
| 2 | 200 ms | 0.75 | 150 ms | 190 ms |
| 3 | 250 ms | 0.60 | 150 ms | 340 ms |

The upper limits sum to **550 ms**. Uniform sampling halves each window’s average, so the expected total wait is **275 ms** if all retries run. The table’s **340 ms** is one possible outcome.

### Python example with repeatable inputs

Use a fixed list of draws to test the calculation. A real client should draw a fresh value independently on every retry.

```python
def full_jitter_ms(retry, base, cap, draw):
    limit = min(cap, base * 2 ** (retry - 1))
    return round(limit * draw)

draws = [0.40, 0.75, 0.60]
waits = [full_jitter_ms(n, 100, 250, u)
         for n, u in enumerate(draws, start=1)]
print(waits, sum(waits))
```

```text
[40, 150, 150] 340
```

Suppose only 180 ms remain before retry 3 and the call needs 80 ms. Waiting 150 ms would leave 30 ms. **Stop here.** The table shows possible waits, and the caller’s deadline decides which ones fit. If the server gives a minimum wait, respect it or stop.

> [!sixty]
> 1. **Retry only transient failures on safe operations.** Retry `502`/`503`/`504`, connection errors, timeouts, and `429` (after `Retry-After`)—never `400`/`401`/`403`/`404`/`422`, and never non-idempotent writes without an idempotency key.
> 2. **Exponential backoff + full jitter breaks thundering herds.** `backoff(n) = min(cap, base × 2^(n-1))` gives a struggling service room, while full jitter (`U(0, backoff(n))`) spreads 1,000 synchronized clients across the entire window.
> 3. **Retry at one layer only.** Stacked retries multiply exponentially ($R^L$: 3 layers × 3 attempts = 27 downstream calls per user click); keep retries at one layer and fail fast inside.
> 4. **Enforce a retry budget and a parent deadline.** Cap fleet-wide retries at ~10% of normal RPS and ensure $n_{\max} \cdot T + \sum J_i \le D$ so retries never exceed the caller's SLO.
> 5. **Pair retries with circuit breakers.** Retries absorb brief blips; circuit breakers stop hammering a dependency that is already down.

> [!TIP]
> [Compare full, equal and decorrelated jitter in the AWS simulation](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/).

## Roadmap

Every distributed client needs a retry policy that recovers from transient blips without turning a two-second hiccup into a twenty-minute retry storm.

After this lecture you will be able to:
- Classify errors into retryable transient failures vs non-retryable client/domain errors, and guard writes with idempotency keys.
- Compute capped exponential backoff schedules with full jitter vs equal jitter.
- Eliminate $R^L$ retry amplification across multi-tier call chains and size retry budgets (~10% of RPS) against parent deadlines.
- Combine retries, `Retry-After` honoring, and circuit breakers with proper upstream attempt telemetry.

> [!key]
> Retry only transient failures on idempotent or keyed operations, sleep with capped exponential backoff plus full jitter, bound attempts with a parent deadline and ~10% retry budget, and retry at one layer only.

> [!NOTE]
> **The Golden Rule of Retries:** Retries add load at exactly the moment the dependency has the least capacity to spare. If you cannot name (1) why the failure is transient, (2) why the op is safe to repeat, (3) your backoff+jitter schedule, and (4) which single layer retries—you are not ready to enable retries in production.

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **Transient failure** | An error likely to succeed if tried again soon. | Connection errors, timeouts, `502`/`503`/`504`, and `429` after `Retry-After`. |
| **Exponential backoff** | Delay doubles each attempt, up to a cap. | Gives a struggling service room instead of hammering harder. |
| **Jitter** | Random component of the wait. | Breaks synchronized retry waves across thousands of clients. |
| **Full jitter** | `sleep = random(0, backoff(n))`. | AWS analysis: spreads load best and finishes work with fewest total calls. |
| **Retry budget** | Cap retries as a share of normal traffic (e.g. 10%). | Stops retries from doubling load during an outage. |
| **Retry amplification** | Retries multiply across stacked layers. | Gateway×service×DB client = `3×3×3 = 27` downstream calls. |
| **Idempotent op** | Safe to repeat: same effect as doing it once. | Reads, status sets, or writes guarded by an idempotency key. |
| **Circuit breaker** | Stops calling a dependency that is clearly down. | Complements retries: retries fix blips; breakers protect during outages. |

---

## Visual Mental Models & Architecture

### The Question: Why Did One 503 Become a Twenty-Minute Outage?

Your checkout service calls inventory, which briefly returns `503`. One retry would have fixed it. But a thousand clients retrying instantly, all at the same moment, can turn a two-second blip into a twenty-minute outage. Retries are powerful—and dangerous.

### Everyday Picture: Everyone Redials the Busy Restaurant

When a restaurant line is busy, if every caller redials every second in lockstep, the phone never frees for a completed booking. Staggered redials (backoff + jitter) let the line clear. A “retry budget” is the policy: only 10% of staff may be on redial duty at once.

> [!model]
> Think of **retries** as tapping a jammed vending machine (good for a brief blip), **exponential backoff + full jitter** as everyone stepping back at random intervals instead of kicking it in unison, and a **circuit breaker** as putting an "Out of Order" sign on the machine once it's clearly broken.

> [!pitfall]
> **Enabling 3 retries at every tier.** If Gateway, Checkout, and DB Client each retry 3 times, a single user click generates $3^3 = 27$ database calls during an outage—turning a minor slowdown into total pool exhaustion.

### The Two Questions Before Any Retry

```text
Retry (transient)                         Don't retry (will fail again)
connection errors, timeouts               400 bad request · 422 validation
502, 503, 504                             401 / 403 auth · 404 not found
429, after the Retry-After delay

…and only if the operation is safe to repeat:
a read, an idempotent write, or a write with an idempotency key
```

**Observability gap:** Client dashboards show “success after retry” as green while upstream QPS has already doubled. Export `retry_attempts_total`, `retry_budget_exhausted_total`, and distinguish **user-visible errors** from **upstream attempt errors**. A rising retry rate is often the first sign of downstream trouble.

```mermaid
sequenceDiagram
    participant Client
    participant Gateway
    participant Inventory

    Client->>Gateway: Place order
    Gateway->>Inventory: Reserve stock
    Inventory-->>Gateway: 503
    Note over Gateway: backoff + full jitter
    Gateway->>Inventory: Retry #1
    Inventory-->>Gateway: 200 OK
    Gateway-->>Client: 201 Created
```

---

## Systematic Reference & Comparison Grid

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Retry** | Re-issue a failed call under policy. | HTTP client retries `503` up to 3 times. |
| **Backoff** | Wait that grows between attempts. | `100 → 200 → 400 → …` ms. |
| **Jitter** | Randomization of that wait. | Full jitter spreads 1,000 clients over `[0, backoff]`. |
| **Hedging** | Send a parallel speculative request after a delay. | Different from retries; can also amplify load—use sparingly. |

| Retry? | Status / error | Why |
| :--- | :--- | :--- |
| Yes (after wait) | `429` | Honor `Retry-After` |
| Yes | `502`, `503`, `504`, connect/timeout | Transient |
| No | `400`, `401`, `403`, `404`, `422` | Request is wrong |
| Only if idempotent / keyed | Timed-out `POST /charge` | Unknown whether work completed |

---

## Mathematical Model: Exponential Backoff

$$\text{backoff}(n) = \min(\text{cap},\; \text{base} \times 2^{n-1}) \quad n = 1, 2, 3, \ldots$$

With `base = 100 ms`, `cap = 10 s`:

| Attempt $n$ | Raw backoff | Capped |
| :--- | :--- | :--- |
| 1 | 100 ms | 100 ms |
| 2 | 200 ms | 200 ms |
| 3 | 400 ms | 400 ms |
| 4 | 800 ms | 800 ms |
| 5 | 1.6 s | 1.6 s |
| 6 | 3.2 s | 3.2 s |
| 7 | 6.4 s | 6.4 s |
| 8 | 12.8 s | **10 s** |

Without a cap, attempt 11 waits $100 \times 2^{10} = 102{,}400\text{ ms} \approx 102\text{ s}$.

### Full Jitter vs Equal Jitter

- **Full jitter:** $\text{sleep} = U(0, \text{backoff}(n))$
- **Equal jitter:** $\text{sleep} = \frac{\text{backoff}(n)}{2} + U(0, \frac{\text{backoff}(n)}{2})$

AWS’s Architecture Blog (“Exponential Backoff and Jitter”) found **full jitter** spreads load best.

<!-- play: backoff-jitter -->

**Worked example:** Base `100 ms`, cap `10 s`, full jitter. Attempt 3 waits uniform `0–400 ms`. 1,000 clients that failed together now retry spread over a 400 ms window ≈ **2.5 per ms** instead of 1,000 in the same instant.

---

## Metrics, Percentiles & Saturation Under Retry Storms

If steady traffic is $\lambda$ and each request retries until success with mean attempts $A$:

$$\lambda_{\text{upstream}} \approx \lambda \times A$$

During an outage, without a budget, $A$ can jump from `1.05` to `3+` and $\rho$ crosses the cliff:

| Utilization $\rho$ | Latency multiplier $\frac{1}{1-\rho}$ |
| :--- | :--- |
| 50% | 2× |
| 70% | ~3.3× |
| 90% | 10× |
| 95% | 20× |
| 99% | 100× |

Retries that push a dependency from 70% → 95% utilization turn a blip into collapse.

| Percentile of user wait | Meaning with retries |
| :--- | :--- |
| $p_{50}$ | Often still first-attempt success |
| $p_{95}$ | Includes one backoff sleep |
| $p_{99}$ | Multiple attempts; watch deadline |
| $p_{99.9}$ | Budget/deadline exhaustion |

---

## Compounding: Retry Amplification Across Layers

If each of $L$ layers retries up to $R$ attempts:

$$\text{worst-case downstream calls} = R^{L}$$

| Layers | Attempts each | Downstream calls |
| :--- | :--- | :--- |
| 1 | 3 | 3 |
| 2 | 3 | 9 |
| 3 | 3 | **27** |
| 4 | 3 | 81 |

```mermaid
flowchart TD
    U["User 1 call"] --> G["Gateway ≤3"]
    G --> S["Service ≤3"]
    S --> D["DB client ≤3 → 27"]
```

*Figure: Retries multiply across layers. Retry at **one** layer only; inner layers fail fast.*

---

## Numbers Every Backend Engineer Must Know

| Concept | Number | Implication |
| :--- | :--- | :--- |
| Typical max attempts | 2–3 | Enough for blips; not infinite hope |
| Base delay | 50–200 ms | Start small relative to SLO |
| Cap | 5–30 s | Bound tail wait |
| Retry budget | ~10% of RPS | At 2,000 RPS → ≤200 retries/s fleet-wide |
| `Retry-After` | Server-specified | Ignoring it is an anti-pattern |
| Amplification | $R^L$ | One retry layer |

---

## Protocol & Network Deep Dive

Honor protocol hints: HTTP `429`/`503` with `Retry-After`, gRPC `UNAVAILABLE`/`DEADLINE_EXCEEDED` (usually do **not** retry after deadline). Pair with circuit breakers: open after e.g. 50% errors over 10 s; half-open probe; close on success.

```mermaid
sequenceDiagram
    participant C as Clients (1000)
    participant S as Service (recovering)

    Note over C,S: No jitter — synchronized waves
    C->>S: t=0 fail
    C->>S: t=100ms wave #1 overload
    C->>S: t=200ms wave #2 overload

    Note over C,S: Full jitter — trickle
    C->>S: t∈[0,100ms] spread
    C->>S: t∈[0,200ms] spread
```

---

## Hierarchical Budgets & Sizing

Parent deadline $D$. Each attempt timeout $T$, pause $J$:

$$n_{\max} \cdot T + \sum J_i \le D$$

**Worked fit check:** SLO 300 ms; dependency p99 80 ms; timeout $1.5\times80=120$ ms; one retry after ~20 ms jitter → $120+20+120=260$ ms + 40 ms own work. Fits. If dependency p99 were 150 ms, timeout 225 ms leaves **no** retry room—drop the retry or renegotiate the SLO.

---

## Top Engineering Mitigation Techniques

1. Retry only transient + safe/idempotent operations.  
2. Exponential backoff **with full jitter**.  
3. Cap attempts, honor deadlines, enforce a **retry budget**.  
4. Retry at **one layer**; fail fast inside.  
5. Pair with **circuit breakers** and idempotency keys for writes.

---

## Production War Story (SEV-1 Post-Mortem)

**Severity & Impact:** SEV-1, 22 minutes. Inventory CPU pegged; checkout success rate fell from 99.2% → 41%.

**What Happened:** Gateway, checkout service, and DB client each retried 3 times with **zero jitter** on all errors including `400`-class timeouts misclassified as transient.

```mermaid
sequenceDiagram
    participant GW as User → Gateway (×3)
    participant Svc as Checkout (×3)
    participant DB as DB pool (×3)

    GW->>Svc: attempt
    Svc->>DB: attempt ×3
    Note over DB: 27× load from 1 click
    DB--xSvc: pool exhaustion
    Svc--xGW: 503
    GW->>Svc: synchronized retry wave
```

**RCA:** Retry amplification $3^3=27$ plus lockstep backoff without jitter.

**Fix:** Single retry layer at checkout with full jitter; max 3 attempts; 10% retry budget; inner clients fail-fast; circuit breaker on inventory; idempotency keys on reserve/charge.

---

## Multi-Language Production Patterns

````carousel
```go
package retry

import (
	"context"
	"math/rand"
	"time"
)

func Do(ctx context.Context, attempts int, base, cap time.Duration, fn func(context.Context) error) error {
	var err error
	for n := 1; n <= attempts; n++ {
		if err = ctx.Err(); err != nil {
			return err
		}
		err = fn(ctx)
		if err == nil || n == attempts || !IsTransient(err) {
			return err
		}
		backoff := base << (n - 1)
		if backoff > cap {
			backoff = cap
		}
		sleep := time.Duration(rand.Int63n(int64(backoff) + 1))
		timer := time.NewTimer(sleep)
		select {
		case <-ctx.Done():
			timer.Stop()
			return ctx.Err()
		case <-timer.C:
		}
	}
	return err
}
```
<!-- slide -->
```typescript
export function fullJitter(backoffMs: number): number {
  return Math.floor(Math.random() * (backoffMs + 1));
}

export async function withRetry<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  opts: { attempts: number; baseMs: number; capMs: number; signal?: AbortSignal; isTransient: (e: unknown) => boolean }
): Promise<T> {
  let last: unknown;
  for (let n = 1; n <= opts.attempts; n++) {
    if (opts.signal?.aborted) throw opts.signal.reason ?? new Error("aborted");
    try {
      return await fn(opts.signal ?? new AbortController().signal);
    } catch (e) {
      last = e;
      if (n === opts.attempts || !opts.isTransient(e)) throw e;
      const backoff = Math.min(opts.capMs, opts.baseMs * 2 ** (n - 1));
      await new Promise((r) => setTimeout(r, fullJitter(backoff)));
    }
  }
  throw last;
}
```
<!-- slide -->
```python
from tenacity import (
    retry,
    stop_after_attempt,
    wait_random_exponential,
    retry_if_exception_type,
    before_sleep_log,
)
import logging
import httpx

log = logging.getLogger("retry")


class Transient503(Exception):
    pass


@retry(
    stop=stop_after_attempt(3),
    wait=wait_random_exponential(multiplier=0.5, max=10),
    retry=retry_if_exception_type((Transient503, httpx.TimeoutException)),
    before_sleep=before_sleep_log(log, logging.WARNING),
)
def get_stock(sku: str) -> dict:
    ...
```
<!-- slide -->
```csharp
public static class RetryFullJitter
{
    public static async Task<T> RunAsync<T>(
        Func<CancellationToken, Task<T>> action,
        int attempts,
        TimeSpan baseDelay,
        TimeSpan cap,
        Func<Exception, bool> isTransient,
        CancellationToken ct)
    {
        Exception? last = null;
        for (var n = 1; n <= attempts; n++)
        {
            ct.ThrowIfCancellationRequested();
            try { return await action(ct); }
            catch (Exception ex) when (isTransient(ex) && n < attempts)
            {
                last = ex;
                var backoff = TimeSpan.FromTicks(Math.Min(cap.Ticks, baseDelay.Ticks * (1L << (n - 1))));
                var jitter = TimeSpan.FromTicks(Random.Shared.NextInt64(0, backoff.Ticks + 1));
                await Task.Delay(jitter, ct);
            }
        }
        throw last!;
    }
}
```
````

---

## Practical Hands-On Verification CLI Workflows

### 1. Print a backoff schedule

```bash
python -c "base=0.1; cap=10
for n in range(1,9):
 b=min(cap, base*2**(n-1)); print(n, round(b,3))"
```

### 2. Simulate full jitter spread for 1,000 clients on attempt 3

```bash
python -c "import random; xs=[random.random()*0.4 for _ in range(1000)]; print(min(xs), max(xs), sum(xs)/len(xs))"
```

### 3. Confirm Retry-After handling idea

```bash
curl -sS -D - -o /dev/null https://httpbin.org/status/429 | findstr /I "Retry-After HTTP"
```

---

## Common Mistakes & Troubleshooting

- Instant retries in a tight loop.  
- Backoff with no jitter (lockstep waves).  
- Retrying 4xx or non-idempotent writes without an idempotency key.  
- Retries at every layer (`3×3×3=27`).  
- No attempt cap, deadline, or budget.  
- Ignoring `Retry-After` on `429`/`503`.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **Transient failure** | Likely to succeed if tried again. |
| **Exponential backoff** | Delay doubles each attempt, up to a cap. |
| **Full jitter** | Uniform random wait in `[0, backoff]`. |
| **Retry budget** | Retries capped at a share of traffic (e.g. 10%). |
| **Retry amplification** | Retries multiply across layers. |
| **Circuit breaker** | Stops calling a dependency that is clearly down. |

---

## Interview Practice Questions

<details>
<summary><strong>1. Which failures should you retry? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Transient ones: connection errors, timeouts, `502`, `503`, `504`, and `429` after `Retry-After`. Not `400`, `401`, `403`, `404`, or `422`. And only for safe operations: reads, idempotent writes, or writes with an idempotency key.

</details>

<details>
<summary><strong>2. Why add jitter to backoff? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Without it, clients that failed together retry together in synchronized waves that keep overloading the recovering service. Jitter spreads retries randomly. Full jitter: `random(0, backoff)`.

</details>

<details>
<summary><strong>3. Write the backoff schedule for base 100 ms, cap 10 s. [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
100, 200, 400, 800 ms, 1.6, 3.2, 6.4 s, then 10 s (12.8 capped). With full jitter each is the upper bound of a random wait.

</details>

<details>
<summary><strong>4. What is a retry budget? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
A fleet-wide cap on retry traffic as a fraction of normal RPS (often ~10%). Beyond the budget, calls fail fast instead of retrying so an outage cannot multiply load without bound.

</details>

<details>
<summary><strong>5. How can retries make an outage worse? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
They multiply traffic exactly when a service is struggling: instant retries, no limits, and multi-layer amplification (`3×3×3=27`). Use backoff with jitter, attempt caps, budgets, one retry layer, and circuit breakers.

</details>

<details>
<summary><strong>6. A payment call timed out. Should the client retry? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Only with an idempotency key. The timeout doesn't say whether the charge happened. With the same key, the server returns the first result; without one, check payment status first.

</details>

<details>
<summary><strong>7. Normal traffic is 2,000 RPS. What does a 10% retry budget mean? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
At most about 200 retries per second across the fleet. Beyond that, fail fast so a dependency outage adds at most 10% extra load instead of doubling or tripling it.

</details>

<details>
<summary><strong>8. Inventory returns 429 with Retry-After: 30. Your client uses 100 ms backoff. What do you do? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Honor `Retry-After` (wait ~30 s or fail within deadline). Ignoring it wastes attempts, burns the retry budget, and aggravates rate limiting.

</details>

<details>
<summary><strong>9. Gateway, service and DB client all retry 3 times. What do you change? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Keep retries at one layer—usually the outermost or the one with the most context—and set inner layers to fail fast. Add a deadline so retries stop when the user's budget is gone.

</details>

<details>
<summary><strong>10. Retries vs circuit breaker: why use both? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Retries handle brief, random failures. A circuit breaker notices a dependency is clearly down (e.g. 50% errors over 10 s) and stops calling it so retries don't keep hammering. Retries fix blips; breakers protect during outages.

</details>

<details>
<summary><strong>11. Is hedging the same as retrying? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
No. Hedging sends a speculative parallel request after a delay; retries are sequential after failure. Both can amplify load. Prefer retries with budgets first; hedge only for read-heavy, idempotent, capacity-proven paths.

</details>

<details>
<summary><strong>12. Why can “success rate after retries” look healthy while the dependency is melting? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
User-visible success hides multiplied upstream attempts. Watch upstream QPS, retry rate, budget exhaustion, and dependency saturation—not only client success after retry.

</details>

---

## Interview questions

> [!interview]
> **Why can naive retries turn a brief 503 blip into a 20-minute outage?**  
> Retries inject extra traffic at the exact moment a dependency is least able to handle it. Without jitter, thousands of clients retry in lockstep waves; without a retry budget, average attempts jump from ~1.05 to 3+, pushing utilization $\rho$ past 90–95% where queuing delay explodes ($\frac{1}{1-\rho}$); and without single-layer discipline, stacked retries multiply as $R^L$.

> [!interview]
> **What is full jitter, and why is it preferred over pure exponential backoff or equal jitter?**  
> Pure exponential backoff (`base × 2^(n-1)`) still aligns all clients that failed together onto the exact same retry timestamps. **Full jitter** sleeps `random(0, min(cap, base × 2^(n-1)))`, spreading 1,000 synchronized clients evenly across the entire interval so the recovering service sees a smooth trickle instead of periodic spikes.

> [!interview]
> **A `POST /charge` payment request timed out. Should the client retry?**  
> Only if the request carries an **idempotency key**. A client-side timeout does not tell you whether the payment server actually processed the charge. With the same idempotency key, the server safely returns the original outcome; without one, retrying risks double-charging the customer, so you must query payment status first.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Retries, Exponential Backoff & Jitter Quiz](/practice/quiz/api-design-retries-backoff-jitter/).

<details>
<summary><strong>1. Which HTTP status codes are safe to retry vs never retryable?</strong></summary>

Retry transient `502`, `503`, `504`, connection/timeout errors, and `429` (after honoring `Retry-After`)—only on reads or idempotent/keyed writes. Never retry `400`, `401`, `403`, `404`, or `422`.
</details>

<details>
<summary><strong>2. If Gateway, Checkout, and DB Client each retry up to 3 times, how many DB calls can one user request trigger?</strong></summary>

`3^3 = 27` downstream calls. Always retry at **one layer** and let inner layers fail fast.
</details>

<details>
<summary><strong>3. With base = 100 ms and cap = 10 s, what is the raw vs capped backoff on attempt 8?</strong></summary>

Raw: `100 × 2^7 = 12,800 ms` (12.8 s); capped at `10 s`.
</details>

<details>
<summary><strong>4. At 2,000 normal RPS, what does a 10% retry budget allow fleet-wide?</strong></summary>

At most `~200 retries/s` across the fleet; any excess retries fail fast so an outage cannot double or triple upstream load.
</details>

<details>
<summary><strong>5. Why do we pair retries with circuit breakers instead of relying on retries alone?</strong></summary>

Retries recover from brief, random blips; a circuit breaker detects sustained failure (e.g., 50% errors over 10 s) and stops calling the dependency altogether so retries don't keep hammering a dead service.
</details>

<details>
<summary><strong>6. Your SLO is 300 ms, dependency p99 is 150 ms, and attempt timeout is 225 ms. Can you fit a retry?</strong></summary>

No—`225 + 225 = 450 ms` already exceeds the 300 ms SLO before adding backoff or your own work. Drop the retry or renegotiate the SLO.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Retries, Exponential Backoff & Jitter — Master Cheat Sheet
> ### 1. When to Retry
> - **Yes:** `502`/`503`/`504`, connect/timeout, `429` (after `Retry-After`) — **only** on reads, idempotent ops, or keyed writes.
> - **No:** `400`/`401`/`403`/`404`/`422`; never retry `POST /charge` without an idempotency key.
>
> ### 2. Backoff, Jitter & Budgets
> - **Backoff:** $\text{backoff}(n) = \min(\text{cap}, \text{base} \times 2^{n-1})$ (e.g., 100 ms $\to$ 10 s cap).
> - **Full Jitter:** $\text{sleep} = U(0, \text{backoff}(n))$ — breaks lockstep retry waves.
> - **Amplification:** $R^L$ across $L$ layers $\implies$ retry at **one layer**, inner layers fail fast.
> - **Bounds:** ~2–3 attempts, ~10% retry budget, $n_{\max} \cdot T + \sum J_i \le D$, + circuit breaker.
>
> ### 3. Production Retry Checklist
> - [ ] Restrict retries to transient errors on idempotent or keyed operations
> - [ ] Use capped exponential backoff with full jitter and honor `Retry-After`
> - [ ] Retry at one layer only, enforce a ~10% retry budget, and export `retry_attempts_total`

---

## Free PDF notes

Download these notes as a printable PDF: [SD-C-018.pdf](/notes/system-design/SD-C-018.pdf).

---

## Sources

- [AWS Architecture Blog: Exponential Backoff and Jitter](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/)
- [Google SRE: Handling Overload / Client-side throttling](https://sre.google/sre-book/handling-overload/)
- [tenacity (Python)](https://tenacity.readthedocs.io/) — production retry helpers.

---

## Next

Next comes [Lesson 19: API Timeouts & Deadline Propagation](../19-api-timeouts-deadline-propagation/README.md): budgets, absolute deadlines, gRPC cancellation, and why abandoned queries keep burning CPU. See [the track overview](../README.md).
