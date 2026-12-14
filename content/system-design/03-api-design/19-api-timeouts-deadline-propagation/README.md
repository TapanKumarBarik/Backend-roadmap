# Lesson 19: API Timeouts & Deadline Propagation — Budgets, gRPC & Cancellation

<!-- hero: hld -->
**Track 03: API Design · Lesson 19 of 23** · Prerequisites: [Lesson 18: Retries, Exponential Backoff & Jitter](../18-retries-exponential-backoff-jitter/README.md), [Lesson 03: gRPC & Protocol Buffers](../03-grpc-protocol-buffers/README.md), and [API Design Overview](../README.md)

> [!sixty]
> 1. **Size timeouts from p99, never from the mean.** Set per-attempt timeouts to roughly 1.5–2× the dependency's measured p99 and inside your endpoint SLO, leaving room for any retries.
> 2. **Propagate one absolute deadline down the chain.** Independent per-hop timeouts (e.g., 10 s at every service) ignore time already spent upstream and waste capacity after the user has left.
> 3. **Cap every child by remaining parent budget.** Compute `min(own_timeout, parent_remaining - safety_margin)` and fail fast when remaining time drops below a useful floor.
> 4. **Cancel all the way down to the database.** A timeout without cancellation only lies to the caller while Postgres keeps burning CPU; propagate gRPC/asyncio cancellation and set `statement_timeout`.
> 5. **Prefer remaining-ms over raw timestamps on HTTP.** Sending remaining milliseconds lets each hop build a local deadline without clock skew; return `504` / `DEADLINE_EXCEEDED` and never retry past the deadline.

> [!TIP]
> **Free PDF Notes:** [Download SD-C-019.pdf](/notes/system-design/SD-C-019.pdf) · [Phase 2, API Design (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf)

> [!NOTE]
> **The Golden Rule of Deadlines:** A child call should never get more time than the parent has left. Prefer an **absolute deadline** ("stop at `T+2.000s`") over a fresh "10 s timeout" at every hop, and when the caller gives up, **cancel all the way down**—including `statement_timeout` on the database.

## Roadmap

Unbounded or uncoordinated timeouts turn slow dependencies into cascading thread-pool and database exhaustion.

After this lecture you will be able to:
- Size per-attempt timeouts from measured p99 latency and endpoint SLOs rather than averages or guesses.
- Propagate an end-to-end deadline across gRPC and HTTP call chains without clock-skew bugs.
- Compute child call budgets (`min(own, parent_remaining - safety)`) and decide whether retries fit.
- Propagate cancellation through application handlers down to PostgreSQL `statement_timeout`.
- Return explicit `504 Gateway Timeout` / `DEADLINE_EXCEEDED` errors instead of vague `500`s.

> [!key]
> Set each timeout at ~1.5–2× dependency p99 inside your SLO, propagate one remaining budget down every hop, and cancel downstream work—including DB queries—the moment the deadline expires.

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **Timeout** | Max duration you will wait for one attempt. | Derived from dependency p99 and remaining budget. |
| **Deadline** | Absolute moment the answer becomes useless. | Propagated down the chain; every hop computes time left. |
| **Budget** | Total time a request may spend end-to-end. | Owned by the edge/SLO; retries consume the same budget. |
| **p99** | Latency 99% of requests beat. | Baseline for sizing timeouts (~1.5–2× p99). |
| **SLO** | Latency/error target the endpoint promises. | Caps every downstream timeout. |
| **DEADLINE_EXCEEDED** | gRPC status when time runs out. | Prefer over a vague `500`. |
| **Cancellation** | Stop in-flight work when the caller leaves. | gRPC propagates; asyncio cancels tasks; DB needs `statement_timeout`. |
| **Clock skew** | Servers’ clocks disagree. | Absolute timestamps over HTTP are risky; prefer remaining-ms headers. |

---

## Visual Mental Models & Architecture

### The Problem: Independent Timeouts

A user taps Search. The API gateway gives the whole request **2 seconds**. Behind it, search calls ranking, which calls a feature store. If each hop sets its own independent **10-second** timeout, the user gives up long before the backend does—and servers keep working on an answer nobody will ever see. That wasted work holds threads, connections, and database time that real users need.

```mermaid
sequenceDiagram
    participant User
    participant Search
    participant Down as Ranking → Features

    User->>Search: budget 2s
    Search->>Down: timeout 10s each hop
    Note over User: gives up at 2s
    Note over Down: still working — wasted CPU
```

### Everyday Picture: A Train You Must Catch

If your train leaves at noon, telling each taxi leg “you have 10 minutes” after you’ve already spent 8 minutes is nonsense. You hand each driver the **deadline: noon** and they decide whether the remaining minutes are enough to start the trip.

> [!model]
> Think of an end-to-end request budget like a **shared hourglass**: every hop and every retry drains sand from the same glass—downstream services cannot turn the glass upside down and grant themselves a fresh 10 seconds.

> [!pitfall]
> **Timing out at the edge without cancelling downstream work.** Returning `504` to the client while leaving HTTP handlers, gRPC calls, and Postgres queries running creates "zombie work" that saturates CPU and connection pools long after the caller left.

### Choosing a Timeout from the Distribution

Start from data, not guesses. Set timeout ≈ **1.5–2× dependency p99**, inside your SLO, leaving room for retries.

```text
p50 80 ms    p99 200 ms    timeout ≈ 360 ms (1.8 × p99)
|-------- normal slow OK --------|-- stuck: fail fast --→
```

**Observability gap:** Server handlers often measure only handler time *after* accepting the request, missing queue wait. Clients measure full RTT. Deadlines must account for **queueing + network + handler**. Log `deadline_remaining_ms` at each hop and which hop returned `504` / `DEADLINE_EXCEEDED`.

---

## Systematic Reference & Comparison Grid

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Per-attempt timeout** | Cap on one try. | HTTP client `timeout=120ms`. |
| **Deadline** | Absolute end time for the whole logical RPC. | gRPC deadline; `X-Request-Deadline-Ms` remaining. |
| **SLO** | User-facing latency promise. | Search `p99 ≤ 300 ms`. |
| **Idle timeout (proxy)** | LB closes quiet connections. | Often 60 s—irrelevant if you hold work after the user left. |

| Approach | Behavior | Risk |
| :--- | :--- | :--- |
| No timeout | Client waits forever | Thread/conn exhaustion |
| Fixed 10 s every hop | Ignores time already spent | Wasted work after user gone |
| Absolute deadline | Each hop sees true remaining | Correct; watch clock skew on raw timestamps |
| Remaining-ms header | Receiver sets local deadline | Avoids skew; common over HTTP |

---

## Mathematical Model: Budgets & Child Timeouts

$$\text{child timeout} = \min(\text{own timeout},\; \text{parent remaining} - \text{safety margin})$$

**Worked example — does a retry fit?**  
Endpoint SLO `300 ms` p99. Pricing p99 = `80 ms`. Timeout `1.5×80 = 120 ms` leaves `180 ms`. One retry after `20 ms` jitter: `120 + 20 + 120 = 260 ms`, leaving `40 ms` for own work. Tight, but fits.  
If pricing p99 = `150 ms`, timeout `225 ms` leaves **no** retry room—drop the retry or fix the dependency/SLO mismatch.

### Utilization Reminder

Stuck calls without timeouts drive utilization $\rho \to 1$ and latency $\propto \frac{1}{1-\rho}$:

| $\rho$ | Multiplier |
| :--- | :--- |
| 70% | ~3.3× |
| 90% | 10× |
| 95% | 20× |
| 99% | 100× |

Failing fast is a **capacity** tool, not only a UX tool.

---

## Metrics, Percentiles & Statistical Distributions

| Percentile | Timeout placement |
| :--- | :--- |
| Near $p_{50}$ | Too tight—fails healthy traffic |
| ~1.5–2× $p_{99}$ | Sweet spot for stuck detection |
| ≫ SLO | Useless—user already left |
| Average latency | Lies; never size timeouts from the mean |

**Averages deceive:** 90×40 ms + 9×300 ms + 1×2,000 ms → mean ≈ `83 ms`, but a `100 ms` timeout fails ~10% of healthy-ish traffic while a `10 s` timeout lets stuck calls pile up. Use the **histogram**, not the mean.

---

## Compounding Effects Across Hops

If each of $N$ hops independently exceeds its local “looks fine” timeout with probability $0.01$:

$$P(\text{somewhere slow}) = 1 - 0.99^N$$

| $N$ hops | $P(\ge 1$ slow$)$ |
| :--- | :--- |
| 1 | 1% |
| 5 | ~5% |
| 10 | ~10% |
| 20 | ~18% |

Deadline propagation ensures the **sum** of work still respects the user budget even when hops vary.

---

## Numbers Every Backend Engineer Must Know

| Item | Typical value | Note |
| :--- | :--- | :--- |
| Timeout vs p99 | 1.5–2× | Room for normal slow |
| Safety margin | 10–50 ms | Network + serialization |
| Default many HTTP clients | **∞ / very large** | Always set explicitly |
| Proxy idle timeout | ~60 s | Does not cancel DB work |
| Postgres `statement_timeout` | match remaining budget | Backstop for abandoned queries |
| gRPC deadline | first-class metadata | Prefer over ad-hoc headers |

---

## Protocol & Network Deep Dive

**gRPC:** client sets a deadline; it travels with the call; servers use `context.time_remaining()` (Python) / `ctx.Deadline()` (Go) and pass a smaller deadline downstream. On expiry → `DEADLINE_EXCEEDED`. Cancellation propagates automatically.

**HTTP:** send remaining milliseconds (or a deadline header your fleet agrees on). Each service converts to a local absolute time using **its** clock. Prefer remaining-ms over wall-clock timestamps to reduce **clock skew** risk.

```mermaid
sequenceDiagram
    participant GW as Gateway
    participant Search
    participant Down as Ranking → Postgres

    Note over GW: T=0, deadline T+2.000s
    GW->>Search: remaining ≈1.95s (50ms auth)
    Search->>Down: remaining ≈1.80s (100ms work)
    Down->>Down: statement_timeout ≤ remaining
    Note over Down: if remaining < 50ms → fail fast
```

*Figure: One deadline, many hops. Solid = time spent; each hop forwards remaining budget.*

---

## Hierarchical Budgets & Capacity Sizing

Example gateway budget **2.0 s**:

| Hop | Spend | Remaining passed down |
| :--- | :--- | :--- |
| Gateway auth | 50 ms | 1.95 s |
| Search own work | 100 ms | ~1.80 s (minus margin) |
| Ranking | ≤ remaining | may fail fast if &lt; 50 ms |
| Feature store | ≤ ranking remaining | |
| Retries | must fit same 2.0 s | 3×1 s attempts **do not fit** |

---

## Top Engineering Mitigation Techniques

1. Size timeouts from **measured p99**, not folklore.  
2. Propagate **one absolute deadline** (or remaining-ms).  
3. Cap children by parent remaining − safety margin.  
4. **Cancel** on caller abandon (gRPC, asyncio, context).  
5. Set DB **`statement_timeout`** as backstop.  
6. Return **`504` / `DEADLINE_EXCEEDED`**, not vague `500`; never retry after deadline.

---

## Production War Story (SEV-1 Post-Mortem)

**Severity & Impact:** SEV-2 escalating to SEV-1. Users saw timeouts at 2 s; Postgres CPU stayed &gt;90% for 12 more minutes; connection pool saturation blocked healthy traffic.

**What Happened:** Edge timed out and returned `504`, but search did not cancel the ranking RPC, and Postgres had no `statement_timeout`. Abandoned analytical-ish queries kept running.

```mermaid
sequenceDiagram
    participant Edge as Client / Gateway
    participant Search
    participant PG as Postgres

    Edge->>Search: Search (2s budget)
    Search->>PG: heavy query (no statement_timeout)
    Edge--xEdge: client / edge timeout at 2s
    Note over PG: query still running for minutes
    PG-->>Search: finally returns (wasted)
```

**RCA:** Timeout without cancellation = lie to the user while still paying full backend cost.

**Fix:** Propagate gRPC deadlines + cancellation; wrap async work in `asyncio.timeout`; `SET statement_timeout`; emit `504` with `deadline_hop=ranking`; refuse retries once deadline passed.

---

## Multi-Language Production Patterns

````carousel
```go
package deadlines

import (
	"context"
	"time"
)

func CallDownstream(ctx context.Context, safety time.Duration, call func(context.Context) error) error {
	deadline, ok := ctx.Deadline()
	if !ok {
		return call(ctx)
	}
	remaining := time.Until(deadline) - safety
	if remaining <= 0 {
		return context.DeadlineExceeded
	}
	child, cancel := context.WithTimeout(ctx, remaining)
	defer cancel()
	return call(child)
}
```
<!-- slide -->
```typescript
export function childTimeoutMs(parentDeadlineMs: number, nowMs: number, safetyMs = 20): number {
  const remaining = parentDeadlineMs - nowMs - safetyMs;
  if (remaining <= 0) throw Object.assign(new Error("deadline exceeded"), { code: "DEADLINE_EXCEEDED" });
  return remaining;
}

export async function withDeadline<T>(ms: number, fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    return await fn(ac.signal);
  } finally {
    clearTimeout(t);
  }
}
```
<!-- slide -->
```python
import asyncio
from datetime import datetime, timezone


async def call_with_remaining(parent_deadline: datetime, safety_s: float, coro_factory):
    remaining = (parent_deadline - datetime.now(timezone.utc)).total_seconds() - safety_s
    if remaining <= 0:
        raise TimeoutError("DEADLINE_EXCEEDED")
    async with asyncio.timeout(remaining):
        return await coro_factory()


# Postgres backstop (SQL):
# SET statement_timeout = '1500ms';
```
<!-- slide -->
```csharp
public static async Task<T> CallWithRemainingAsync<T>(
    DateTimeOffset deadlineUtc,
    TimeSpan safety,
    Func<CancellationToken, Task<T>> call,
    CancellationToken outer)
{
    var remaining = deadlineUtc - DateTimeOffset.UtcNow - safety;
    if (remaining <= TimeSpan.Zero)
        throw new TimeoutException("DEADLINE_EXCEEDED");

    using var linked = CancellationTokenSource.CreateLinkedTokenSource(outer);
    linked.CancelAfter(remaining);
    return await call(linked.Token);
}
```
````

---

## Practical Hands-On Verification CLI Workflows

### 1. Prove a client timeout fires

```bash
curl -sS -m 1 https://httpbin.org/delay/5 -w "code:%{http_code} time:%{time_total}\n" -o NUL
```

### 2. Compute child remaining

```bash
python -c "budget=2.0; auth=0.05; search=0.1; margin=0.05; print(budget-auth-search-margin)"
```

### 3. Sanity-check timeout vs p99

```bash
python -c "p99=0.2; print('timeout', round(1.8*p99,3), 's')"
```

---

## Common Mistakes & Troubleshooting

- No timeout at all (many HTTP clients wait forever by default).  
- Inner timeouts longer than outer ones.  
- Retrying after the deadline has already passed.  
- Timing out the caller but leaving the downstream query running.  
- Returning a vague `500` instead of `504` / `DEADLINE_EXCEEDED`.  
- Shipping absolute wall-clock deadlines over HTTP without skew controls.

---

## Key Terms Glossary

| Term | Interview-ready definition |
| :--- | :--- |
| **Budget** | Total time a request may spend. |
| **Deadline** | Absolute moment the answer becomes useless. |
| **DEADLINE_EXCEEDED** | gRPC status when the deadline passes. |
| **statement_timeout** | Postgres limit on one query’s run time. |
| **Cancellation** | Stopping downstream work when the caller gives up. |

---

## Interview questions

> [!interview]
> **Why is propagating an absolute deadline better than configuring a fixed 10 s timeout at each hop?**  
> Fixed per-hop timeouts ignore time already spent upstream, so a 3-hop chain can keep working for 30 s even when the user's gateway budget was 2 s. Propagating the remaining deadline lets every hop cap its work to what is actually left and fail fast when the budget is exhausted.

> [!interview]
> **Users see `504` timeouts at 2 s, yet database CPU stays above 90% for minutes afterward. What is missing?**  
> Cancellation is not propagating to the database. The edge gave up, but downstream handlers and SQL queries kept running; you need context/task cancellation (`ctx.Done()`, `asyncio.timeout`, `AbortSignal`) plus a Postgres `statement_timeout` at or below the remaining RPC budget.

> [!interview]
> **Why is sending remaining milliseconds over HTTP safer than sending an absolute wall-clock timestamp?**  
> Servers can have clock skew (e.g., 300 ms apart), which silently inflates or shrinks budgets when comparing raw timestamps. Sending remaining milliseconds lets each receiver compute its own local deadline using its own clock, which is also how gRPC encodes deadlines on the wire.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question API Timeouts & Deadline Propagation Quiz](/practice/quizzes/api-design-timeouts-deadline-propagation/).

<details>
<summary><strong>1. How should you size a per-attempt timeout for a downstream dependency?</strong></summary>

Set it to roughly **1.5–2× the dependency's measured p99** latency, capped by your endpoint's SLO and remaining budget—never from the mean latency.
</details>

<details>
<summary><strong>2. Your endpoint SLO is 300 ms p99 and a dependency has p99 = 80 ms (timeout 120 ms) with 20 ms retry jitter. Can one retry fit?</strong></summary>

Yes: `120 + 20 + 120 = 260 ms`, leaving 40 ms for own work. If p99 were 150 ms (timeout 225 ms), a retry would not fit and should be dropped.
</details>

<details>
<summary><strong>3. What formula determines a child call's timeout?</strong></summary>

`min(own_timeout, parent_remaining - safety_margin)`. If the result is at or below zero (or a minimum useful floor), fail fast immediately.
</details>

<details>
<summary><strong>4. What status codes should be returned when a request's time budget expires?</strong></summary>

`504 Gateway Timeout` at the HTTP edge or `DEADLINE_EXCEEDED` in gRPC—never a vague `500 Internal Server Error`.
</details>

<details>
<summary><strong>5. Should a service retry a downstream call after receiving `DEADLINE_EXCEEDED`?</strong></summary>

No. Nobody is waiting for the answer anymore, and another retry only wastes backend capacity.
</details>

<details>
<summary><strong>6. What happens to queuing latency as utilization $\rho$ approaches 100% due to stuck calls without timeouts?</strong></summary>

Latency scales roughly as $1 / (1 - \rho)$: at 90% utilization it is 10×, and at 99% it is 100×, turning stuck calls into a capacity collapse.
</details>

---

## Interview Practice Questions

<details>
<summary><strong>1. How do you choose a timeout value? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
From measured latency: about 1.5–2× the dependency's p99, within your own SLO, and within the caller's remaining budget, leaving room for any retries. A dependency with p99 = 200 ms gets roughly 300–400 ms.

</details>

<details>
<summary><strong>2. What is deadline propagation? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Passing an absolute deadline down the call chain (a gRPC deadline or a deadline/remaining header) so every service knows how much time remains, gives its children less, fails fast when time is up, and cancels work nobody needs anymore.

</details>

<details>
<summary><strong>3. Why an absolute deadline instead of a fixed duration per hop? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
A fixed 10 s per hop ignores time already spent upstream. With an absolute deadline every hop computes the true remaining time, so the chain as a whole never exceeds the user's budget.

</details>

<details>
<summary><strong>4. What should you return when time runs out? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
`504 Gateway Timeout` at the HTTP edge or `DEADLINE_EXCEEDED` in gRPC—not a vague `500`—and log which hop ran out of time.

</details>

<details>
<summary><strong>5. Your endpoint's SLO is 300 ms p99 and a dependency has a 2 s timeout. What's wrong? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
That one call alone can take ~6× the whole SLO. Reduce it to fit, e.g. 1.5× the dependency's p99, and cap it by the request's remaining time.

</details>

<details>
<summary><strong>6. Gateway budget 2 s, auth takes 50 ms, search takes 100 ms. What does ranking get? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
About `2.0 − 0.05 − 0.1 = 1.85 s`, minus a safety margin, so roughly 1.8 s. If ranking sees under ~50 ms left, it returns `DEADLINE_EXCEEDED` at once.

</details>

<details>
<summary><strong>7. Users time out but database CPU stays high for minutes afterwards. Why? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
The work isn't cancelled: queries keep running after the caller left. Propagate cancellation (gRPC, asyncio task cancellation), and set a `statement_timeout` so abandoned queries are killed.

</details>

<details>
<summary><strong>8. Can three 1 s attempts fit in a 2 s budget? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
No—retries share the same budget. Either shorten attempt timeouts, reduce attempts, or drop retries when remaining time cannot cover another try.

</details>

<details>
<summary><strong>9. Over HTTP, what is risky about sending an absolute timestamp? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Clock skew: if servers differ by 300 ms, the budget is wrong by 300 ms. Sending remaining milliseconds, which each receiver turns into a local deadline, avoids that; gRPC sends remaining timeout on the wire for this reason.

</details>

<details>
<summary><strong>10. Should you retry after DEADLINE_EXCEEDED? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
No—nobody is waiting for the answer, and another attempt still consumes capacity. Fail fast and surface the deadline error.

</details>

<details>
<summary><strong>11. Where should statement_timeout sit relative to the RPC deadline? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
At or below the remaining RPC budget (minus a tiny margin). Longer than the RPC deadline leaves abandoned queries running after the API has already failed.

</details>

<details>
<summary><strong>12. Client timeout vs server deadline—must both exist? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Yes. Client timeout protects the caller UX; server deadline/cancellation protects capacity. Either alone leaves a gap (orphaned work or stuck clients).

</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] API Timeouts & Deadline Propagation — Master Cheat Sheet
> ### 1. Core Principle
> Size each timeout at ~1.5–2× dependency p99 inside your SLO, propagate one remaining budget down the entire call chain, and cancel work all the way to the database when time expires.
>
> ### 2. Budget & Sizing Rules
> - **Per-attempt timeout:** `1.5–2× p99` (never size from the mean; averages hide tail spikes).
> - **Child timeout:** `min(own_timeout, parent_remaining - safety_margin)` (margin ~10–50 ms).
> - **Retries:** Share the same end-to-end budget (`3 × 1 s` attempts do not fit in a `2 s` budget).
> - **Utilization law:** Stuck calls push $\rho \to 1$, multiplying latency by $\frac{1}{1-\rho}$ (10× at 90%, 100× at 99%).
>
> ### 3. Propagation, Cancellation & Status
> - **gRPC:** First-class deadline metadata; auto-propagates cancellation; returns `DEADLINE_EXCEEDED`.
> - **HTTP:** Pass remaining milliseconds (`X-Request-Deadline-Ms`) to avoid clock skew; return `504 Gateway Timeout`.
> - **Cancellation:** `ctx.Done()` (Go), `AbortSignal` (TS), `asyncio.timeout` (Python), `CancellationToken` (C#), and Postgres `statement_timeout` as backstop.
>
> ### 4. Production Checklist
> - [ ] Explicit timeouts set on every HTTP/gRPC client (never rely on infinite defaults)
> - [ ] Child calls capped by `parent_remaining - safety_margin` and fail fast when `< floor`
> - [ ] Cancellation propagates to async tasks and DB `statement_timeout`
> - [ ] Retries aborted immediately once the request deadline has passed
> - [ ] `deadline_remaining_ms` and `deadline_hop` logged on `504` / `DEADLINE_EXCEEDED`

---

## Free PDF notes

[SD-C-019.pdf](/notes/system-design/SD-C-019.pdf) · [Phase 2, API Design (PDF)](/notes/system-design/Phase2_APIs_Notes.pdf)

---

## Sources

- [gRPC Deadline documentation](https://grpc.io/blog/deadlines/)
- [Postgres statement_timeout](https://www.postgresql.org/docs/current/runtime-config-client.html)
- [asyncio timeouts (Python)](https://docs.python.org/3/library/asyncio-task.html#timeouts)

---

## Next

Next comes [Lesson 20: Webhooks](../20-webhooks/README.md): outbox delivery, HMAC signing, retries for days, and idempotent receivers. See [the track overview](../README.md).
