# Lesson 14: Make It Faster — A Performance Optimization Strategy (2 s → 400 ms)

<!-- hero: hld -->
**Track 08: Performance & Traffic · Lesson 14 of 15** · Prerequisites: [Lesson 10: Profiling](../10-profiling-python/README.md) · [Lesson 11: Load Testing](../11-load-testing-vs-stress-soak-spike-tests/README.md) · [Lesson 13: Tail Latency](../13-tail-latency-at-scale/README.md)

> [!sixty]
> 1. **Set a measurable target before touching code.** Define the exact goal (e.g., "$p_{95} \le 500\text{ ms}$ at 2,000 RPS") rather than chasing a vague "make it faster" mandate.
> 2. **Trace and profile the critical path first.** Distributed tracing shows which span is waiting; profiling shows what is hot inside a span—most backend slowness is **waiting and round trips**, not language speed.
> 3. **Attack the biggest critical-path span (Amdahl's Law).** Optimizing a 5% step by 10x saves only ~4.5% overall; cutting four sequential 400 ms calls into parallel `gather`/`WhenAll` drops 1,600 ms → 400 ms.
> 4. **Exhaust cheap architectural wins before a rewrite.** Parallelize independent calls, kill N+1 queries, batch, cache/precompute, add indexes, trim payloads, and compress—months-long language rewrites rarely beat fixing round trips.
> 5. **Change *one* thing, verify under realistic load, and lock in CI guards.** Keep dashboards and CI latency thresholds in place so regressions don't creep back.

> [!TIP]
> **Free PDF Notes:** [Download SD-J-014.pdf](/notes/system-design/SD-J-014.pdf)

## Roadmap

Six-month language rewrites that gain 8% while a two-day index and parallelization fix cuts 60% are classic strategy failures. A repeatable optimization loop prevents wasted engineering months.

After this lecture you will be able to:
- Execute the 6-step optimization loop: Target → Trace → Profile → Fix biggest critical-path span → Verify under load → Monitor.
- Compute expected end-to-end gains with Amdahl's Law before investing engineering time.
- Spot and collapse sequential independent spans (e.g., 4 × 400 ms → parallel 400 ms + cache) while capping concurrency to protect pools.
- Decide objectively when a runtime/language rewrite is actually justified versus exhausting N+1, indexing, caching, and payload wins first.

> [!key]
> Set a measurable target, **trace and profile before touching code**, optimize the biggest part of the **critical path** first (Amdahl's Law), win on round trips, caching, and less data, then verify under realistic load and keep regression monitoring in place.

> [!model]
> **The Critical-Path Scissors:** Look at your distributed trace waterfall like a Gantt chart. Any work *off* the longest dependent chain gives zero end-to-end speedup. Either shorten the widest bar on the critical path, or stack independent sequential bars vertically in parallel (`asyncio.gather` / goroutines)—just cap concurrency so you don't overwhelm DB/HTTP pools.

---

## 1. Core Definition & Taxonomic Comparison

**A performance optimization strategy is a repeatable loop**, not a rewrite impulse.

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Critical path** | Longest chain of dependent work | Four sequential 400 ms calls → 1.6 s |
| **Amdahl's Law** | Speedup limited by the unimproved fraction | 5% step even ∞-fast → ~5% overall |
| **Span** | One timed operation in a trace | `db.query`, `get_recs` |
| **Target** | Measurable goal | p95 ≤ 500 ms under stated load |
| **Regression** | Performance getting worse over time | CI threshold + dashboard alerts |

**Business impact.** Six-month language rewrites that gain 8% while a two-day index + parallelization cut 60% are expensive strategy failures.

---

## 2. Component Anatomy & The Observability Gap

### Anatomy of the Loop

```text
 target (p95 ≤ 500 ms)
   → trace (where is the time?)
   → profile (what is hot inside spans?)
   → fix biggest critical-path span
   → verify under realistic load
   → keep monitoring
```

```mermaid
flowchart TD
    T["Target"] --> Tr["Trace"]
    Tr --> P["Profile"]
    P --> F["Fix biggest"]
    F --> V["Verify"]
    V --> T
```

*Figure 1. Measure, change one thing, measure again.*

### Example Trace: 2,000 ms Page

| Span | Time | Dependent? |
| :--- | :--- | :--- |
| recommendations | 400 ms | Independent |
| reviews | 400 ms | Independent |
| product | 400 ms | Independent |
| user | 400 ms | Independent |
| rendering | 400 ms | After data |

Sequential → ~1,600 ms + render. Parallel → wait for max(400) + render.

> [!pitfall]
> **Off-Critical-Path Micro-Optimizing & Rewrite-First Bias:** Optimizing a non-critical-path function or rewriting Python to Go without tracing first yields tiny gains. Equally, testing with a single local `curl` hides $p_{95}/p_{99}$ and pool saturation—and parallelizing calls without capping concurrency can exhaust downstream connection pools.

---

## 3. Mathematical Model: Amdahl's Law

$$
\text{Speedup} = \frac{1}{(1-p) + \frac{p}{s}}
$$

where $p$ = fraction improved, $s$ = local speedup.

| $p$ | $s$ | Overall speedup | Overall time saved |
| :--- | :--- | :--- | :--- |
| 0.20 | ∞ | 1.25× | 20% |
| 0.05 | 10× | ~1.047× | ~4.5% |
| 0.70 (waiting on DB) | 4× | ~2.1× | Big win |

**Worked Q9:** Speeding a 5% step by 10× → $1 / (0.95 + 0.05/10) = 1.047$ (~4.5% overall).

---

## 4. Metrics, Percentiles & Verification

| Metric | Role |
| :--- | :--- |
| **p50 / p95 / p99** | Compare before/after under load |
| **Error rate** | Faster but broken is a fail |
| **Cost / CPU** | Efficiency, not only latency |
| **Trace span %** | Where to apply Amdahl |

Never declare victory from a single local run—use [load tests](../11-load-testing-vs-stress-soak-spike-tests/README.md).

---

## 5. Compounding Effects of Bad Strategy

| Anti-pattern | Compounded waste |
| :--- | :--- |
| Optimize off critical path | Zero user-visible gain |
| Cache before measuring | Wrong layer cached; stampede risk |
| Sequential “independent” calls | Linear sum of latencies |
| N+1 queries | Latency × N rows |
| Rewrite first | Months for single-digit % |

---

## 6. Numbers Every Backend Engineer Must Know

| Scenario | Before → After |
| :--- | :--- |
| 4×400 ms sequential | 1,600 ms → **400 ms** parallel |
| + cache recommendations | → **~400 ms** page |
| N+1 join fix (example) | 1.2 s → 0.15 s |
| JSON trim + gzip | 0.2 s → 0.05 s |
| Total path | **2.0 s → ~0.4 s** |

---

## 7. Deep Dive: Round Trips Are Usually the Win

```mermaid
sequenceDiagram
    participant Page
    participant Core as User + Product
    participant Feed as Recs + Reviews

    Note over Page: BEFORE — sequential 4x400 ms
    Page->>Core: User (400 ms)
    Page->>Core: Product (400 ms)
    Page->>Feed: Recs, then Reviews (800 ms)

    Note over Page: AFTER — parallel gather (400 ms)
    par
        Page->>Core: User + Product (400 ms)
        Page->>Feed: Recs + Reviews (400 ms)
    end
```

**Toolbox (cheaper than a rewrite):**

| Tool | Example |
| :--- | :--- |
| Cache | Recommendations for 5 minutes |
| Precompute | Aggregates ahead of time |
| Paginate / trim | Needed fields and rows only |
| Index | Hot query index |
| Better structures | Set vs list for membership |
| Background jobs | Non-urgent work off request path |
| Batch / join | Kill N+1 ([Lesson 06](../06-batching/README.md)) |

---

## 8. Hierarchical Budgets on a Request

| Slice of 2.0 s | Action |
| :--- | :--- |
| 1.2 s DB / N+1 | One query / join / index |
| 0.4 s two sequential HTTP | `gather` / parallel |
| 0.2 s serialization | Trim + compress / faster codec |
| 0.2 s other | Only if still over target |

Stop when the **target** is met—further gains cost more.

---

## 9. Top Engineering Mitigation Techniques

1. **Target first** (percentile + load).
2. **Trace end-to-end**, then profile hot spans.
3. **Critical path only** (Amdahl).
4. **Round trips:** parallel, batch, N+1 kill.
5. **Cache / precompute / index / trim**.
6. **Verify** under realistic load; keep dashboards/alerts.
7. **Rewrite last**, when measurement proves runtime is the bottleneck.

---

## 10. Production War Story (SEV-1 Post-Mortem)

**Severity & Impact:** Team rewrote Python → Go for slowness. Six months later p95 improved only **8%**. Later trace: **70%** of time waiting on three sequential DB calls + missing index. Two-day fix cut latency **60%**.

```mermaid
sequenceDiagram
    participant Team
    participant App as Service
    participant Trace

    Team->>App: Language rewrite (6 months)
    App-->>Team: p95 −8%
    Team->>Trace: Measure finally
    Trace-->>Team: 70% waiting on sequential DB
    Team->>App: Index + parallel queries (2 days)
    App-->>Team: latency −60%
```

**The Fix:** Require trace + profile before optimization projects; prefer cheap wins; track targets.

**Lesson:** most slowness is waiting and round trips, not language speed.

---

## 11. Multi-Language Production Code — Parallelize the Critical Path

````carousel
```go
package page

import (
	"context"
	"golang.org/x/sync/errgroup"
)

func LoadProductPage(ctx context.Context) (Page, error) {
	var user User
	var product Product
	var recs Recs
	var reviews Reviews
	g, ctx := errgroup.WithContext(ctx)
	g.Go(func() error { var err error; user, err = getUser(ctx); return err })
	g.Go(func() error { var err error; product, err = getProduct(ctx); return err })
	g.Go(func() error { var err error; recs, err = getRecs(ctx); return err })
	g.Go(func() error { var err error; reviews, err = getReviews(ctx); return err })
	if err := g.Wait(); err != nil {
		return Page{}, err
	}
	return Page{User: user, Product: product, Recs: recs, Reviews: reviews}, nil
}

// N+1 fix: one query with ANY/IN, not per-id get_order in a loop.
```
<!-- slide -->
```typescript
/** Independent calls in parallel — wait only for the slowest (~400ms, not 1600ms). */
export async function loadProductPage(): Promise<Page> {
  const [user, product, recs, reviews] = await Promise.all([
    getUser(),
    getProduct(),
    getRecs(), // then cache
    getReviews(),
  ]);
  return { user, product, recs, reviews };
}

// N+1: await db.query("select * from orders where id = any($1)", [ids])
```
<!-- slide -->
```python
"""From 2s → ~400ms: parallelize independent I/O; then cache the slow span."""
import asyncio
from typing import Any


async def slow() -> list[Any]:
    # 4 × 400 ms = 1,600 ms
    return [await get_user(), await get_product(), await get_recs(), await get_reviews()]


async def fast() -> list[Any]:
    # waits only for the slowest ≈ 400 ms
    return await asyncio.gather(get_user(), get_product(), get_recs(), get_reviews())


# N+1 fix:
# bad:  for oid in ids: db.get_order(oid)
# good: db.execute("select * from orders where id = any(%s)", (ids,))
```
<!-- slide -->
```csharp
using System.Threading.Tasks;

public static class ProductPageLoader
{
    public static async Task<Page> LoadAsync()
    {
        // Independent I/O — parallel, not sequential awaits
        var userTask = GetUserAsync();
        var productTask = GetProductAsync();
        var recsTask = GetRecsAsync();
        var reviewsTask = GetReviewsAsync();
        await Task.WhenAll(userTask, productTask, recsTask, reviewsTask);
        return new Page(
            await userTask, await productTask, await recsTask, await reviewsTask);
    }
}
```
````

---

## 12. Hands-On CLI Verification Workflows

### 1. Amdahl toy calculation

```bash
python -c "p,s=0.05,10; print(1/((1-p)+p/s))"  # ~1.047
```

### 2. Compare sequential vs parallel timings locally

```bash
python -c "import asyncio,time
async def s(d): await asyncio.sleep(d)
async def seq():
 t=time.perf_counter();
 for _ in range(4): await s(0.05);
 print('seq',time.perf_counter()-t)
async def par():
 t=time.perf_counter();
 await asyncio.gather(*[s(0.05) for _ in range(4)]);
 print('par',time.perf_counter()-t)
asyncio.run(seq()); asyncio.run(par())"
```

### 3. Re-run load test after each change

```bash
k6 run load.js  # compare p95/p99 + errors to baseline
```

---

## 13. Common Mistakes to Avoid

- Optimizing without a target or measurement.
- Optimizing something off the critical path.
- Sequential calls that could be parallel.
- N+1 queries.
- Caching before understanding the bottleneck.
- No regression monitoring after the fix.
- Rewrite-first culture.
- Declaring win from one local request.

---

## 14. Key Terms Glossary

| Term | Interview-Ready Definition |
| :--- | :--- |
| **Critical path** | Longest chain of dependent work. |
| **Amdahl's Law** | Overall speedup limited by the unimproved part. |
| **Span** | One timed operation in a trace. |
| **Distributed tracing** | Follow a request across services. |
| **N+1 query** | One query per item instead of a set query. |
| **asyncio.gather / Task.WhenAll** | Run independent async work concurrently. |
| **Precompute** | Calculate ahead of the request. |
| **Pagination** | Return data in pages. |
| **Regression** | Performance worsening over time. |
| **Target** | Measurable goal (e.g. p95 ≤ 500 ms). |

---

## 15. Complete 12 System Design Interview Q&As

### Basic Conceptual Questions (Q1–Q4)

<details>
<summary><strong>Q1: How do you approach a make-it-faster task? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Set a measurable target, measure with tracing and profiling, optimize the biggest part of the critical path first, then verify under realistic load.

</details>

<details>
<summary><strong>Q2: What are the usual big wins? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Fewer round trips, parallel independent calls, caching and precomputation, indexes, and returning less data.

</details>

<details>
<summary><strong>Q3: What does Amdahl's Law say? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
Overall speedup is limited by the portion you do not improve—so optimize the biggest share first.

</details>

<details>
<summary><strong>Q4: What is the critical path? [BASIC]</strong></summary>

<strong>What a strong answer covers:</strong>
The longest chain of dependent work; only speeding it up reduces total latency.

</details>

### Scenario-Based Architecture Questions (Q5–Q8)

<details>
<summary><strong>Q5: A page makes four sequential calls of 400 ms. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
If independent, run them in parallel (`gather` / `WhenAll`) to wait only for the slowest; then cache the slow ones.

</details>

<details>
<summary><strong>Q6: An endpoint is slow only at p99. [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
Look at tail causes (GC, queueing, cold caches) and use tracing for slow outliers ([Lesson 13](../13-tail-latency-at-scale/README.md)).

</details>

<details>
<summary><strong>Q7: When is a rewrite justified? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
After measurement shows the language/runtime itself is the proven bottleneck and cheaper fixes are exhausted.

</details>

<details>
<summary><strong>Q8: When do you stop optimizing? [SCENARIO]</strong></summary>

<strong>What a strong answer covers:</strong>
When the target is met and remaining gains cost more than they are worth.

</details>

### Advanced & Tricky Interview Questions (Q9–Q12)

<details>
<summary><strong>Q9: Speeding up a 5% step by 10× yields what? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
About 4.5% overall: $1 / (0.95 + 0.05/10) \approx 1.047$.

</details>

<details>
<summary><strong>Q10: Why trace instead of guess? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Tracing shows real waiting—often in places teams do not expect (sequential deps, missing indexes).

</details>

<details>
<summary><strong>Q11: Can parallel calls hurt? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
They add load and can exceed pool limits—cap concurrency and size pools with Little's Law.

</details>

<details>
<summary><strong>Q12: How do you prevent regressions? [TRICKY]</strong></summary>

<strong>What a strong answer covers:</strong>
Performance tests in CI, dashboards, and alerts on the target metrics.

</details>

---

## Interview questions

> [!interview]
> **A product page takes 2,000 ms to load: four independent service calls (`recommendations`, `reviews`, `product`, `user`, 400 ms each) run sequentially, followed by 400 ms rendering. How do you get it under 500 ms?**  
> First trace the waterfall to confirm the critical path. Run the four independent calls in parallel (`asyncio.gather` / `errgroup`), dropping 1,600 ms → ~400 ms. Then cache or precompute `recommendations` and trim/optimize rendering so total $p_{95}$ drops from ~2,000 ms to ~400 ms—without rewriting any service.

> [!interview]
> **A teammate wants to spend a week optimizing a helper function that accounts for 5% of request latency, claiming they can make it 10x faster. Should you prioritize it?**  
> No. By Amdahl's Law, speeding up $p = 0.05$ by $s = 10$ gives $1 / (0.95 + 0.05/10) \approx 1.047$—less than a 5% overall improvement. Attack the largest span on the critical path instead.

> [!interview]
> **When is a language or runtime rewrite actually justified for performance?**  
> Only *after* tracing, profiling, and load testing prove that the language runtime itself is the dominant bottleneck on the critical path and cheaper wins (killing N+1s, batching, indexing, caching, parallelizing I/O, payload trimming) are exhausted.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Make It Faster Strategy Quiz](/practice/quizzes/perf-make-it-faster/).

<details>
<summary><strong>1. What is the "critical path" in a distributed trace?</strong></summary>

The longest chain of dependent spans from request start to response end—any optimization off the critical path does not improve end-to-end latency.
</details>

<details>
<summary><strong>2. Using Amdahl's Law, what is the overall speedup if you make a 5% step 10x faster?</strong></summary>

$1 / (0.95 + 0.05 / 10) = 1 / 0.955 \approx 1.047$ (~4.7% overall speedup).
</details>

<details>
<summary><strong>3. What is the most common source of backend slowness before language CPU speed?</strong></summary>

Waiting and network/DB round trips (sequential independent calls, N+1 queries, missing indexes, uncached reads).
</details>

<details>
<summary><strong>4. What risk do you introduce when you parallelize 20 independent backend calls per request?</strong></summary>

Higher instantaneous concurrency against downstream services and connection pools—you must cap concurrency (e.g., semaphore) and size pools with Little's Law.
</details>

<details>
<summary><strong>5. Why should you change only *one* thing per measurement iteration?</strong></summary>

Changing multiple variables at once makes it impossible to know which change helped, which hurt, or which introduced a regression.
</details>

<details>
<summary><strong>6. How do you prevent performance from regressing after an optimization sprint?</strong></summary>

Keep trace/percentile dashboards, alert on target SLOs, and run critical-path performance tests with hard thresholds in CI.
</details>

---

## 16. One-Page Master Cheat Sheet

> [!cheatsheet] Make It Faster — Master Cheat Sheet
> ### 1. The 6-Step Optimization Loop
> 1. Set measurable target ($p_{95}/p_{99}$ @ RPS) → 2. Trace critical path → 3. Profile hot spans → 4. Fix **one** biggest critical-path win → 5. Verify under realistic load → 6. Keep CI/dashboard guards.
>
> ### 2. Amdahl & Critical Path
> - **Amdahl's Law:** $\text{Speedup} = 1 / ((1 - p) + p/s)$ — tiny $p$ yields tiny overall gain
> - **Critical Path:** Longest dependent chain; parallelize independent calls (`gather`/`WhenAll`) with concurrency caps
>
> ### 3. High-Leverage Wins (Before Any Rewrite)
> - Parallelize independent RPCs · Kill N+1 queries · Batch · Cache/precompute · Add DB indexes · Trim/paginate payloads · Compress
> - **Worked Example:** $4 \times 400\text{ ms}$ seq ($1600\text{ ms}$) → parallel ($\sim 400\text{ ms}$) + cache recs → $\sim 400\text{ ms}$ total
>
> ### 4. Optimization Strategy Checklist
> - [ ] Define a numeric SLO target before changing any code
> - [ ] Trace first to locate waiting spans on the critical path
> - [ ] Cap concurrency when parallelizing calls to protect connection pools
> - [ ] Stop optimizing once the target is met and lock in CI regression tests

---

## Free PDF notes

Download these notes as a printable PDF with the optimization loop, Amdahl examples, and interview answers: [SD-J-014.pdf](/notes/system-design/SD-J-014.pdf).

---

## Sources

- Amdahl, *Validity of the single processor approach*
- [OpenTelemetry — Traces](https://opentelemetry.io/docs/concepts/signals/traces/)
- [Google Web Vitals](https://web.dev/articles/vitals)
- [Lesson 15: Backpressure](../15-backpressure/README.md)

---

## Next

Next → [Lesson 15: Backpressure — Bounded Queues, 429/503 & Retry-After Explained](../15-backpressure/README.md)

Track overview: [Performance and Traffic](../README.md)
