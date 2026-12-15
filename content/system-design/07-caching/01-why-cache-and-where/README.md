# Lesson 01: Why Cache and Where — Hit Ratio, Cache Layers & What Not to Cache

<!-- hero: hld -->
**Track 07: Caching · Lesson 1 of 19** · Prerequisites: [Track: Load Balancing](../../06-load-balancing/README.md) (optional) and latency budgets from Core Fundamentals

> [!sixty]
> 1. **A cache is a fast, disposable copy—never the source of truth.** It sits in faster storage (RAM, edge POPs) to skip slow database queries or recomputation; the system must stay correct even if the cache is wiped.
> 2. **Hit ratio is the lever that controls database load.** Because traffic follows Zipf/Pareto skew, caching the hottest 10% of keys often absorbs 80–90% of reads; moving from 90% to 99% hit ratio cuts DB load by 10x.
> 3. **Latency follows the weighted average of hits and misses.** $L_{\text{avg}} = h \cdot t_{\text{cache}} + (1 - h) \cdot (t_{\text{cache}} + t_{\text{db}})$, so a small miss rate on a slow query still dominates tail latency.
> 4. **Closer to the user means faster reads, harder invalidation.** The caching stack spans browser $\to$ CDN $\to$ gateway $\to$ app RAM $\to$ Redis/Memcached $\to$ DB buffer pool; use long TTLs only for immutable/versioned assets.
> 5. **Plan for cold-cache capacity before you ship.** Databases sized only for steady-state misses will collapse when a cache restarts empty or a hot key expires without request coalescing.

> [!TIP]
> **Free PDF Notes:** [Download SD-F-001.pdf](/notes/system-design/SD-F-001.pdf)

## Roadmap

Caching is the highest-leverage latency and throughput optimization in backend systems, and also one of the easiest ways to introduce stale data and catastrophic cold-start outages.

After this lecture you will be able to:
- Calculate how hit ratio translates into database QPS reduction and average read latency.
- Explain why skewed access patterns (working set locality) let a small cache absorb most traffic.
- Place data in the right caching layer—from browser and CDN down to Redis and the DB buffer pool—based on invalidation needs.
- Identify data that should never be cached (strictly fresh, low-reuse, unscoped sensitive, or unindexed slow queries).
- Size cold-cache fallback capacity so a Redis restart does not cascade into a database outage.

> [!key]
> A cache is a fast, disposable copy of expensive data that relies on working-set locality to cut latency and database load, trading freshness and operational simplicity for speed—so you must bound staleness and plan for cold-cache capacity.

> [!pitfall]
> **Never size your database for steady-state cache hits alone.** If Redis holds 95% of your reads and restarts empty at peak, database traffic spikes 20x instantaneously. Always know your uncached capacity and pair caches with warm-up or request coalescing.

### Can a healthy cache still overload the database?

At 1,000 reads per second, a database can spare 150 queries per second. Assume one query per miss. What hit rate keeps you within budget? Then imagine the hottest key expires while many requests are in flight.

<!-- play: cache-budget -->

Try **Bypass cache** to model a complete outage. Restore it, then increase traffic by one step. Can the same hit rate still protect the database? Each miss counts as one query, with no retries or request coalescing.

<details>
<summary>Check your estimate</summary>

At most 150 of 1,000 reads can miss, so at least 850 must hit. That is an 85% hit rate. This covers the average load. A burst of misses on one key can still exhaust the database connections before the first response fills the cache.

</details>

[Open the caching lab](/tools/caching-strategies/). Try **Kill Cache & Fire Herd**, then **Enable Request Coalescing**. Compare how many queries reach the database. Would sharing one in-flight lookup still help if every request asked for a different key?

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **Cache** | Fast disposable copy of expensive data | Redis, Memcached, CDN edge, browser |
| **Source of truth** | Authoritative store the cache copies | Postgres, DynamoDB, object store |
| **Hit / miss** | Found in cache / must go to source | Every lookup ends as one or the other |
| **Hit ratio** | $\text{hits} / (\text{hits} + \text{misses})$ | Controls DB load and average latency |
| **Working set** | Hot data that receives most requests | What you actually need to keep in memory |
| **Locality** | Recently / popularly used data is reused | Why a small cache removes most load |
| **TTL** | How long an entry stays valid | Bounds staleness (Lesson 05) |
| **Cold cache** | Empty cache; every request misses | Restart / flush spike on the database |

---

## Visual Mental Models & Architecture

### The Same Query, Thousands of Times a Second

Your shop’s product page runs the same database query for the same product thousands of times a second on data that changes once a day. The database sits at 90% CPU, pages take half a second, and every new customer makes it worse. A cache remembers the answer: the first request pays full price; the next thousand get the stored copy in a fraction of a millisecond.

```mermaid
flowchart TD
    subgraph HIT["Cache hit (~0.5 ms)"]
        direction LR
        A1[App] -->|GET product:42| C1[Cache]
        C1 -->|value| A1
        DB1[(DB)] -. skipped .-> C1
    end
    subgraph MISS["Cache miss (~0.5 + 8 + 0.5 ms)"]
        direction LR
        A2[App] -->|GET -> miss| C2[Cache]
        A2 -->|SELECT| DB2[(DB)]
        DB2 -->|row| A2
        A2 -->|SET + TTL| C2
    end
    HIT ~~~ MISS
```

*Figure 1. A miss is slower than having no cache at all — you pay for the cache check plus the database round trip.*

### Layers Along One Request

```mermaid
flowchart TB
    B[Browser / app HTTP cache] --> CDN[CDN edge]
    CDN --> GW[Gateway / proxy]
    GW --> APP[App memory / Redis]
    APP --> DB[Database buffer pool]
```

*Figure 2. Closer to the user = faster and less load behind, but harder to invalidate. Most system-design discussions focus on the application cache (Redis).*

---

## Core Definition & Taxonomic Comparison

**What it is:** A fast, disposable copy of data that is expensive to fetch or compute. **What it isn’t:** A source of truth, a durability guarantee, or a fix for an unindexed 4-second query.

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Cache** | Fast copy; system must stay correct if it vanishes | Redis product JSON for 10 minutes |
| **Source of truth** | Authoritative durable store | `products` table in Postgres |
| **Buffer pool** | DB’s own page cache | Postgres shared buffers |
| **CDN edge** | Shared HTTP cache near users | CloudFront / Fastly for `/static/*` |
| **Working set** | Hot subset that receives most traffic | Top 10% of SKUs ≈ 80% of views |
| **Hit ratio** | Share of lookups served from cache | Redis `keyspace_hits / (hits+misses)` |

| Layer | What is cached | Who controls it | Shared by users? | Typical lifetime |
| :--- | :--- | :--- | :--- | :--- |
| Browser / app | Responses, images, scripts | `Cache-Control` (browser decides) | No | minutes–year (versioned files) |
| CDN edge | Static files, some API | Headers + purge APIs | Yes, per region | seconds–days |
| Gateway / proxy | Whole HTTP responses | Your config | Yes | seconds–minutes |
| App (in-process) | Objects, config, computed values | Your code | One process | seconds–minutes |
| Redis / Memcached | Objects, sessions, query results | Your code | All app servers | seconds–hours |
| DB buffer pool | Hot disk pages | Database engine | Yes | automatic (LRU-like) |

---

## Component Breakdown & Anatomy

### Why It Is Faster

Speed comes from *where* the data lives. Memory is built for fast random access; a database parses, plans, finds pages, locks, reads, and sends over the network.

| Operation | Typical latency | Relative to local RAM |
| :--- | :--- | :--- |
| Local process memory | ~100 ns | $1\times$ |
| Redis GET, same zone | ~0.5 ms | ~$5{,}000\times$ |
| Simple indexed Postgres query | 1–10 ms | ~$10{,}000$–$100{,}000\times$ |
| Call to another service | 10–100 ms | orders of magnitude more |
| Heavy join / report | 50–500 ms | even worse |

A single Redis node handles well over 100,000 simple reads/s; a typical Postgres instance doing real queries handles a few thousand.

### Locality and Skewed Popularity

Caching pays off only if the same data is asked for again:

1. **Temporal locality** — what was used a moment ago is likely used again.
2. **Skewed popularity (Zipf / 80–20)** — a small part of the data receives most requests.

Illustrative catalogue of 1,000,000 products: top 1% ≈ 50% of views, next 9% ≈ 30%, remaining 90% ≈ 20%. Keep the hottest 10% (~100,000 products) in memory and ~80% of reads never touch the database.

### The Observability Gap

| Signal | Captures | Hides |
| :--- | :--- | :--- |
| Redis `INFO stats` hit/miss | Global keyspace ratio | One useless key family drowning in a healthy global ratio |
| App `product_cache.hit` / `.miss` | Per-cache, per-key-type ratio | Cross-region / multi-replica skew |
| Average latency alone | Blended hit+miss | That p99 is all misses |
| DB QPS | Miss traffic | That cache is about to restart empty |
| Cache memory used | Capacity pressure | Working-set size vs cache size |

Measure hit ratio **per cache and per key type** in the application, not only Redis globals.

---

## Mathematical Model & Worked Example

Average latency with hit ratio $h$, cache time $t_c$, database time $t_{db}$:

$$
L_{\text{avg}} = h \cdot t_c + (1 - h) \cdot (t_c + t_{db})
$$

Database load at traffic $\lambda$:

$$
\lambda_{db} = (1 - h) \cdot \lambda
$$

| Hit ratio | Reads reaching DB (10,000/s) | Avg latency ($t_c{=}1$ ms, $t_{db}{=}20$ ms) | Comment |
| :--- | :--- | :--- | :--- |
| 50% | 5,000/s | 11 ms | Barely worth the extra system |
| 80% | 2,000/s | 5 ms | Good start |
| 90% | 1,000/s | 3 ms | Typical target for read-heavy data |
| 95% | 500/s | 2 ms | DB load $\div$ 20 vs uncached |
| 99% | 100/s | 1.2 ms | Great — watch staleness & stampedes |

Going from 90% → 99% does **not** make the cache “10% better”; it cuts database traffic **ten times**.

### Sizing a Product Cache

1. 1,000,000 products × ~2 KB JSON ⇒ whole catalogue ≈ 2 GB.
2. Top 10% (100,000 products, 200 MB) gets ~80% of reads.
3. Redis overhead ~50–100 bytes/key ⇒ ~220 MB for the hot set.
4. Cache **300 MB** for headroom → ~80–85% hit ratio in week one; 1 GB pushes past 90%.

Hit ratio rises quickly for the first few percent of data and flattens: the last 60% of memory often adds only a couple of hit-ratio points.

---

## Metrics, Percentiles & Statistical Distributions

| Percentile | Who it describes in a cached path | What it often reveals |
| :--- | :--- | :--- |
| $p_{50}$ | Mostly hits | Cache health under normal load |
| $p_{95}$ | Mix of hits and occasional misses | Working-set fit |
| $p_{99}$ | Almost all misses / slow fills | Stampede risk, cold keys |
| $p_{99.9}$ | Worst miss path + queueing | Connection-pool exhaustion |

**How averages lie:** 9,500 requests at 0.5 ms (hits) and 500 at 20 ms (misses) → average ≈ 1.5 ms, but the miss cohort still sees 20 ms and the database still sees 500 QPS. Report hit ratio **and** miss latency separately.

---

## Compounding Effects & System Scale

With $N$ independent cacheable lookups on a page, each with miss probability $m = 1 - h$:

$$
P(\text{at least one miss}) = 1 - h^{N}
$$

| $N$ lookups | $h = 0.99$ | $h = 0.95$ | $h = 0.90$ |
| :--- | :--- | :--- | :--- |
| 1 | 1.0% miss chance | 5% | 10% |
| 5 | 4.9% | 23% | 41% |
| 10 | 9.6% | 40% | 65% |
| 20 | 18% | 64% | 88% |
| 50 | 39% | 92% | 99.5% |

A “99% hit ratio” still leaves almost 40% of 50-key pages paying at least one miss. Multi-key pages need coalescing and budgets, not only a global hit ratio.

---

## Numbers Every Backend Engineer Must Know

| Operation | Hardware layer | Typical cost | Architectural implication |
| :--- | :--- | :--- | :--- |
| L1/L2 cache line | CPU | 1–10 ns | In-process caches win for tiny hot objects |
| DRAM random read | Memory | ~100 ns | Ideal for working set |
| Redis same-AZ RTT | Network + process | ~0.2–1 ms | Shared cache across fleet |
| Postgres indexed row | Disk/cache + CPU | 1–10 ms | Miss path cost |
| Cross-AZ Redis | Network | +1–2 ms | Prefer same zone for L2 |
| Cross-region | WAN | 50–150 ms+ | CDN / regional caches |

---

## Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant A as App (from Client)
    participant R as Redis
    participant D as Postgres
    A->>R: GET product:v1:42
    alt hit
        R-->>A: JSON (~0.5 ms)
    else miss
        R-->>A: nil
        A->>D: SELECT ... WHERE id=42
        D-->>A: row (~8 ms)
        A->>R: SET ... EX 600
    end
```

*Figure 3. Cold Redis connection (DNS + TCP + AUTH) adds another RTT on first use — pool and keep-alive Redis clients the same way you pool DB connections.*

---

## Hierarchical Budgets & Capacity Sizing

| Tier | Latency budget (example p99) | Role |
| :--- | :--- | :--- |
| Gateway | 5 ms | Auth, routing |
| Cache hit path | 1–2 ms | Redis + deserialize |
| Cache miss + DB | 15–30 ms | Fill + return |
| Headroom | 20–30% | Queueing under load |

**Cold-cache capacity:** if peak traffic is 10,000 rps at 95% hit ratio, the DB sees 500 QPS normally. Size the DB (and connection pools) for a realistic **cache-down** scenario (partial or full miss), not only the happy path. Load-test “Redis empty at peak.”

---

## Top Engineering Mitigation Techniques

1. **Cache the working set first** — hottest 10% often delivers most of the win.
2. **Measure hit ratio per key family** — kill caches that sit at 10% hits.
3. **TTL + invalidation plan before launch** — never “cache forever.”
4. **Warm before traffic** — preload top keys after restart; roll replicas one at a time.
5. **Protect the source** — connection limits, circuit breakers, load shedding when the cache fails.

---

## Production War Story (SEV-1 Post-Mortem)

**Severity & Impact:** Black Friday peak, 10,000 rps, 95% hit ratio → DB sized for ~2,000 QPS with normal miss load ~500 QPS. Routine Redis config restart at noon → ~25 minutes near-total outage.

**What Happened:** Cache emptied → hit ratio 0% → DB received ~10,000 QPS (5× capacity). Queues filled, pages went from 20 ms to 30 s, clients retried and amplified load. Even as the cache tried to refill, the DB was too busy to answer the misses that would warm it.

```mermaid
sequenceDiagram
    participant T as Traffic 10k rps
    participant R as Redis (empty)
    participant D as Postgres (cap 2k QPS)
    T->>R: every GET misses
    T->>D: 10,000 QPS
    D-->>T: queue / timeout
    T->>D: retries amplify
    Note over D: Collapse for ~25 min
```

**Root Cause:** Database sized for misses only; no warm-up; restart at peak; no miss coalescing.

**The Fix & Hardening:**
1. Never restart/flush cache at peak; roll clustered nodes one at a time in a quiet window.
2. Warm top keys from a list or replica before taking traffic.
3. Coalesce misses (Lesson 10); circuit-break and shed when DB saturates.
4. Document and load-test **cache-down** capacity.

---

## Multi-Language Production Code

````carousel
```go
// Go: cache-aside product lookup with hit/miss metrics
package cache

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/redis/go-redis/v9"
)

type Product struct {
	ID    int64   `json:"id"`
	Name  string  `json:"name"`
	Price float64 `json:"price"`
}

func GetProduct(ctx context.Context, rdb *redis.Client, id int64, fetch func(context.Context, int64) (*Product, error)) (*Product, error) {
	key := fmt.Sprintf("product:v1:%d", id)
	raw, err := rdb.Get(ctx, key).Bytes()
	if err == nil {
		metricsIncr("product_cache.hit")
		var p Product
		if err := json.Unmarshal(raw, &p); err != nil {
			return nil, err
		}
		return &p, nil
	}
	if err != redis.Nil {
		// Prefer failing open: treat cache errors as misses.
	}
	metricsIncr("product_cache.miss")
	p, err := fetch(ctx, id)
	if err != nil || p == nil {
		return p, err
	}
	b, _ := json.Marshal(p)
	_ = rdb.Set(ctx, key, b, 10*time.Minute).Err()
	return p, nil
}
```

<!-- slide -->

```typescript
// TypeScript / Node: cache-aside with Redis and counters
import Redis from "ioredis";

const redis = new Redis({ host: "cache", port: 6379, connectTimeout: 50 });

export async function getProduct(
  productId: number,
  fetchFromDb: (id: number) => Promise<Record<string, unknown> | null>,
  metrics: { incr: (k: string) => void }
) {
  const key = `product:v1:${productId}`;
  try {
    const raw = await redis.get(key);
    if (raw != null) {
      metrics.incr("product_cache.hit");
      return JSON.parse(raw);
    }
  } catch {
    /* fail open */
  }
  metrics.incr("product_cache.miss");
  const row = await fetchFromDb(productId);
  if (row) {
    try {
      await redis.set(key, JSON.stringify(row), "EX", 600);
    } catch {
      /* never fail the request because cache failed */
    }
  }
  return row;
}
```

<!-- slide -->

```python
# Python: product lookup with Redis (cache-aside), counting hits and misses
import json
import redis

r = redis.Redis(host="cache", port=6379)

def get_product(product_id: int, db, metrics) -> dict | None:
    key = f"product:v1:{product_id}"  # namespace + version + id
    raw = r.get(key)
    if raw is not None:
        metrics.incr("product_cache.hit")
        return json.loads(raw)  # hit: about 0.5 ms
    metrics.incr("product_cache.miss")
    row = db.fetch_one(
        "SELECT id, name, price FROM products WHERE id = %s", product_id
    )
    if row is not None:
        r.set(key, json.dumps(row), ex=600)  # keep for 10 minutes
    return row  # miss: DB time + small extra cost
```

<!-- slide -->

```csharp
// C#: cache-aside with StackExchange.Redis
using System.Text.Json;
using StackExchange.Redis;

public static class ProductCache
{
    public static async Task<Product?> GetAsync(
        IDatabase redis, long id, Func<long, Task<Product?>> fetch, IMetrics metrics)
    {
        var key = $"product:v1:{id}";
        var raw = await redis.StringGetAsync(key);
        if (raw.HasValue)
        {
            metrics.Incr("product_cache.hit");
            return JsonSerializer.Deserialize<Product>((string)raw!);
        }
        metrics.Incr("product_cache.miss");
        var row = await fetch(id);
        if (row is not null)
            await redis.StringSetAsync(key, JsonSerializer.Serialize(row), TimeSpan.FromMinutes(10));
        return row;
    }
}

public record Product(long Id, string Name, decimal Price);
```
````

---

## Hands-On CLI Verification Workflows

```bash
# 1. Hit-ratio math: 10k rps, h=0.95, tc=1ms, tdb=20ms
python -c "h,tc,tdb,lam=0.95,1,20,10000; print('Lavg', h*tc+(1-h)*(tc+tdb), 'ms'); print('DBqps', (1-h)*lam)"

# 2. Redis keyspace hits/misses (after traffic)
redis-cli INFO stats | findstr keyspace

# 3. Simulate cold cache impact
python -c "print('normal DB', 0.05*10000); print('cold DB', 1.0*10000)"

# 4. Working-set size estimate
python -c "print('hot 10% MB', 100_000*2/1024, 'plus overhead ~220 MB')"
```

---

## Common Mistakes to Avoid

1. Adding a cache before measuring — unknown reachable hit ratio and unknown real bottleneck.
2. Caching one-off / unique-per-request data (hit ratio stuck near 10%).
3. No expiry or invalidation plan — stale forever.
4. Keys that omit user, language, currency, or version — wrong or private data.
5. Sizing the database for the cached hit ratio with no cold-cache plan.
6. Treating the cache as a database — only copy of important data lives in Redis.
7. Not monitoring hit ratio, evictions, memory, and cache latency itself.
8. Using a cache to hide a 4-second unindexed query instead of fixing the query first.

---

## Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| Cache | Fast copy of data that is costly to get |
| Source of truth | Original data the cache copies |
| Hit / miss | Found in cache / not found |
| Hit ratio | $\text{hits} \div (\text{hits}+\text{misses})$ |
| Working set | Hot data receiving most requests |
| Locality | Recently or popularly used data is used again |
| TTL | Time to live — how long an entry stays valid |
| Staleness | How out of date a copy is |
| Cold cache | Empty cache; every request misses |
| Warm-up | Preloading hot data before traffic arrives |
| Eviction | Removing entries to free memory |
| Buffer pool | Database’s own in-memory page cache |

---

## Interview Practice Questions

### Basic (Q1–Q4)

<details>
<summary><strong>Q1: What is a cache, and why does it make a system faster? [BASIC]</strong></summary>

A fast copy of data that is expensive to fetch or compute, kept in a faster place (usually memory). Requests that hit it skip the slow path, and because a small hot set gets most traffic, a small cache removes most of the load.

</details>

<details>
<summary><strong>Q2: Where can caching happen in a request path? [BASIC]</strong></summary>

In the browser or app, the CDN, the API gateway or reverse proxy, the application (in-process or Redis/Memcached), and the database’s own buffer pool.

</details>

<details>
<summary><strong>Q3: What is the hit ratio, and why does it matter? [BASIC]</strong></summary>

The share of requests served from the cache. The database only sees the misses, so going from 90% to 99% cuts database traffic by ten times.

</details>

<details>
<summary><strong>Q4: What data should not be cached? [BASIC]</strong></summary>

Data that must be exactly current (balances, checkout stock), data with low reuse, one-off personalised results, and sensitive data without per-user scoping.

</details>

### Scenario (Q5–Q8)

<details>
<summary><strong>Q5: Your hit ratio is 80%. How much database load do you save by reaching 98%? [SCENARIO]</strong></summary>

Misses fall from 20% to 2%, so the database does ten times fewer reads.

</details>

<details>
<summary><strong>Q6: 10,000 reads/s, 95% hit ratio, 1 ms cache and 20 ms database. What is average latency and DB load? [SCENARIO]</strong></summary>

Average $\approx 0.95\times1 + 0.05\times21 = 2$ ms. The database receives 5% of 10,000 = 500 QPS.

</details>

<details>
<summary><strong>Q7: You have 1M products of 2 KB each. How much memory would a cache need? [SCENARIO]</strong></summary>

The whole catalogue is 2 GB, but with skewed traffic the hottest 10% (~200 MB plus overhead) gives about 80% of the hits. Start with a few hundred MB and tune using measured hit ratio.

</details>

<details>
<summary><strong>Q8: Should you cache a user's account balance? [SCENARIO]</strong></summary>

Not for decisions such as transfers or payments, which must read the source of truth. A display-only balance could be cached for a few seconds and invalidated on every transaction.

</details>

### Tricky (Q9–Q12)

<details>
<summary><strong>Q9: Why can adding a cache make an outage worse? [TRICKY]</strong></summary>

The database is sized for the misses only. If the cache fails or restarts empty, all traffic reaches the database at once. Warm-up, miss coalescing, rate limits, and not restarting at peak protect you.

</details>

<details>
<summary><strong>Q10: A teammate wants to cache a query that takes 4 seconds. What do you say? [TRICKY]</strong></summary>

Find out why it is slow first. A cache hides it for hot keys but every miss and cold start is still 4 seconds. Fix the index or query, then cache if the load still justifies it.

</details>

<details>
<summary><strong>Q11: Why is the closest cache to the user not always the best? [TRICKY]</strong></summary>

It is the fastest and removes the most load, but you cannot invalidate it on demand. Use long lifetimes only for data that never changes (versioned static files); short ones for the rest.

</details>

<details>
<summary><strong>Q12: Is a cache the same as a database? [TRICKY]</strong></summary>

No. A cache is disposable and can be wrong or empty at any time; the system must stay correct without it. A database is the source of truth and must be durable.

</details>

---

## Interview questions

> [!interview]
> **What is a cache, and why does a small cache remove most database load?**  
> A cache is a fast, disposable copy of data that is slow to fetch or compute. Real-world traffic has strong temporal and popularity locality (often 80/20 or 90/10 skew), so keeping just the hot working set in RAM absorbs the vast majority of reads.

> [!interview]
> **Your hit ratio improves from 90% to 99%. How much does database read load drop?**  
> Misses drop from 10% to 1%, which is a 10x reduction in database read QPS. In caching, you should always reason about the *miss ratio* $(1 - h)$, because that is what hits the origin.

> [!interview]
> **Why can adding a cache make a database outage worse?**  
> Teams often size the database only for the 5–10% miss traffic. If the cache flushes, restarts empty, or goes down at peak, 100% of reads slam the database simultaneously. Mitigate this with warm-up, request coalescing, rate limiting, and knowing your uncached ceiling.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Why Cache & Where Quiz](/practice/quizzes/cache-why-cache-and-where/).

<details>
<summary><strong>1. At 10,000 reads/s with a 95% hit ratio (1 ms cache, 20 ms DB), how many QPS reach the database?</strong></summary>

`10,000 × (1 - 0.95) = 500 QPS`. Average latency is roughly `0.95 × 1 + 0.05 × (1 + 20) = 2.0 ms`.
</details>

<details>
<summary><strong>2. Why is a browser or CDN cache harder to invalidate than Redis?</strong></summary>

Browser and CDN caches sit across millions of user devices or global edge POPs outside your private network. You cannot synchronously `DEL` a key on every user's device; you must rely on short TTLs, versioned URLs, or async CDN Purge APIs.
</details>

<details>
<summary><strong>3. Which type of data should NOT be cached for decision-making?</strong></summary>

Strictly current transactional state like account balances during a transfer or checkout inventory counts—those decisions must read the authoritative source of truth.
</details>

<details>
<summary><strong>4. A teammate wants to put Redis in front of a 4-second unindexed SQL query. Why push back?</strong></summary>

The cache only hides the slow query on hits. Every cold start, cache miss, or TTL expiry still triggers a 4-second query that ties up DB connections and risks cascading timeouts. Fix the index/query first, then cache if load justifies it.
</details>

<details>
<summary><strong>5. What is the difference between a cache and a database?</strong></summary>

A database is the durable source of truth; a cache is a disposable performance layer. Your application must remain functionally correct (even if slower) when the cache is empty or unavailable.
</details>

<details>
<summary><strong>6. What four metrics should you monitor on every production cache?</strong></summary>

Hit ratio per key prefix, cache latency (p50/p99), eviction rate (memory pressure), and cold-start / miss-path DB QPS.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Why Cache and Where — Master Cheat Sheet
> ### 1. Core Formula & Working Set
> - **Hit Ratio:** $h = \text{hits} / (\text{hits} + \text{misses})$ — DB only sees $(1 - h) \times \text{traffic}$.
> - **Average Latency:** $L_{\text{avg}} = h \cdot t_{\text{cache}} + (1 - h) \cdot (t_{\text{cache}} + t_{\text{db}})$.
> - **Working Set:** Skewed traffic means caching the hottest ~10% of keys often yields 80–90%+ hits.
>
> ### 2. Caching Layers (Fastest $\to$ Deepest)
> - **Browser / App:** Sub-ms, zero server load, impossible to revoke synchronously (use versioned URLs).
> - **CDN Edge:** Global POPs, offloads static/public reads, requires async Purge API or short `max-age`.
> - **API Gateway / Reverse Proxy:** Protects upstream app servers for shared public responses.
> - **App In-Process RAM:** Nanosecond reads, but diverges across replicas (use only for immutable/short-TTL data).
> - **Shared Cache (Redis / Memcached):** ~0.5–1 ms, single shared view across all app replicas.
> - **DB Buffer Pool:** Built-in page cache; avoids disk I/O without adding a new system.
>
> ### 3. What Not to Cache & Safety Checklist
> - [ ] Never cache must-be-exact transactional state (payments, stock locks) or unscoped sensitive data
> - [ ] Fix slow unindexed queries before putting a cache in front of them
> - [ ] Attach a TTL or explicit invalidation to every key
> - [ ] Size DB fallback capacity and warm-up procedures for cold-cache restarts

---

## Free PDF notes

[SD-F-001.pdf](/notes/system-design/SD-F-001.pdf)

---

## Sources

- Redis docs — client-side caching and `INFO` command.  
- AWS Whitepaper — *Database Caching Strategies Using Redis*.  
- Kleppmann, M. — *Designing Data-Intensive Applications* (replication & caching trade-offs).

---

## Next

Next: [Lesson 02: Cache-Aside (Lazy Loading)](../02-cache-aside/README.md).
