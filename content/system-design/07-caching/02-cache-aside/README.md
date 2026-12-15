# Lesson 02: Cache-Aside (Lazy Loading) — Reads, Writes & Why Delete on Write

<!-- hero: hld -->
**Track 07: Caching · Lesson 2 of 19** · Prerequisites: [Lesson 01: Why Cache and Where](../01-why-cache-and-where/README.md)

> [!sixty]
> 1. **The application owns the cache in cache-aside.** On a read, check Redis first; on a miss, query the DB, `SET` the value with a TTL, and return it.
> 2. **Lazy loading keeps only the working set in RAM.** Nothing is preloaded at startup—data enters the cache only when requested, saving memory at the cost of a slow first read per key.
> 3. **On write, update the DB first, then `DEL` the key.** Never `SET` the new value on write: concurrent writers can arrive at Redis out of order and leave an older value cached.
> 4. **Always pair invalidation with a jittered TTL.** A ±10–20% jitter spreads out expirations, while the TTL bounds staleness if a `DEL` fails or a rare read-write race writes back stale data.
> 5. **Fail open with short cache timeouts.** If Redis hangs or crashes, time out in milliseconds and fall back to the DB behind rate limits or a circuit breaker rather than stalling every request.

> [!TIP]
> **Free PDF Notes:** [Download SD-F-002.pdf](/notes/system-design/SD-F-002.pdf)

## Roadmap

Cache-aside is the default caching pattern for Redis and Memcached because it works with any database and keeps the cache disposable.

After this lecture you will be able to:
- Trace the exact read-hit, read-miss, and write-invalidation sequences in cache-aside.
- Explain why `UPDATE DB` followed by `DEL key` beats `SET key` on concurrent writes.
- Identify the read-miss vs. write-delete race window and bound it with TTLs, double-delete, or versioning.
- Add ±10–20% TTL jitter to prevent synchronized expiration spikes.
- Configure short timeouts and fail-open behavior so a Redis outage does not hang your application.

> [!key]
> In cache-aside, the application checks the cache on reads (filling misses lazily with a jittered TTL) and updates the database first then deletes the cache key on writes, trading a brief stale window and cold-start misses for simplicity and resilience.

> [!model]
> **Why `DEL` beats `SET` on write:** Two concurrent writers (`W1` then `W2`) can commit to the database in order `W1 -> W2`, yet hit Redis in reverse order `W2 -> W1`. `SET` leaves `W1`'s stale value in Redis until TTL expiry; `DEL` is idempotent and forces the next reader to load the authoritative `W2` row.

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **Cache-aside** | App checks cache, fills on miss | Default Redis + Postgres pattern |
| **Lazy loading** | Only requested data is cached | Working set fills itself |
| **Invalidation** | Removing a stale entry | `DEL product:v1:42` after UPDATE |
| **Stale window** | Time cache can show old data | ms between DB write and delete |
| **Double delete** | Delete again after a short delay | Clears late write-backs |
| **Jitter** | Random spread on TTLs | Prevents synchronised expiry |
| **Fail open** | Fall back to DB if cache fails | Short Redis timeout + swallow errors |
| **CDC** | Change events from DB log | Invalidation when writers forget |

---

## Visual Mental Models & Architecture

### Read Path

```mermaid
sequenceDiagram
    participant A as App
    participant C as Cache
    participant D as Database
    A->>C: GET product:v1:42
    alt hit
        C-->>A: value (~0.5 ms)
    else miss
        C-->>A: nil
        A->>D: SELECT
        D-->>A: row
        A->>C: SET key TTL
    end
```

*Figure 1. Lazy: only requested keys enter the cache. The first request for each key is slow.*

### Write Path: Update DB, Delete Key

```mermaid
flowchart LR
    W[Writer] -->|1 UPDATE| DB[(Database)]
    W -->|2 DEL key| C[Cache]
    R[Next reader] -->|miss| DB
    R -->|SET fresh| C
```

*Figure 2. Never write the new value into the cache on the write path — remove the old one and let the next reader refill.*

---

## Core Definition & Taxonomic Comparison

**What it is:** Application-owned caching: the cache is a passive key-value store; the app talks to both cache and database. **What it isn’t:** Read-through (cache runs the loader), write-through (cache syncs writes), or a strongly consistent store.

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **Cache-aside** | App loads on miss, deletes on write | FastAPI + Redis products |
| **Read-through** | Cache provider runs loader | Caffeine `LoadingCache`, DAX |
| **Write-through** | Cache writes DB synchronously | DAX item writes |
| **Lazy loading** | Cache only what was requested | Hot SKUs fill; cold SKUs stay out |

| Pattern | Who talks to DB? | Cache contents | If cache dies |
| :--- | :--- | :--- | :--- |
| Cache-aside | Application | Only requested | App still works (slower) |
| Read-through | Cache on miss | Only requested | Depends on product |
| Write-through | Cache on write | Everything written | Writes may fail |

---

## Component Breakdown & Anatomy

### Why Delete Instead of Update

Concurrent writers can reach the cache in a different order than the database:

| Step | Who | Database | Cache |
| :--- | :--- | :--- | :--- |
| 1 | A UPDATE price=10 | 10 | old |
| 2 | B UPDATE price=12 | 12 | old |
| 3 | B SET cache=12 | 12 | 12 |
| 4 | A SET cache=10 (late) | 12 | **10** |

Deleting is safe: whatever the order of deletes, the next reader loads what the DB currently holds. Extra reasons: no wasted work caching unread keys; derived views rebuild only if needed.

### The Stale Window That Remains

1. **Small window** between DB write and cache delete (milliseconds) — readers can still see the old value.
2. **Rare race:** a slow reader SELECTs the old row before the update and SETs after the delete — stale until TTL.

How teams handle it: always set a TTL; delayed double delete (~500 ms); versioned values / refuse older sets; CDC when many services write.

### The Observability Gap

| Signal | Captures | Hides |
| :--- | :--- | :--- |
| Hit ratio | Lazy fill health | One write path that never deletes |
| Delete QPS | Invalidation volume | Jobs updating DB without helpers |
| Redis errors | Cache availability | Silent fail-open flooding the DB |
| TTL distribution | Expiry spread | Synchronised bulk warm without jitter |

---

## Mathematical Model & Worked Example

With traffic $\lambda$, hit ratio $h$, and write rate $w$:

$$
\lambda_{db,read} = (1-h)\lambda, \qquad \text{invalidations} \approx w
$$

TTL with jitter (base $T$, spread $s$, e.g. $0.15$):

$$
TTL = T + U(-sT,\, sT)
$$

Delayed double-delete delay $\delta$ should exceed fill-path $p_{99.9}$:

$$
\delta \ge p_{99.9}(\text{SELECT + serialize + SET})
$$

Typical: $\delta = 500$ ms when fill $p_{99.9} \approx 200$–$300$ ms.

| Situation | DB impact | Defence |
| :--- | :--- | :--- |
| Cache down | All traffic → DB | Short timeouts, fail open, rate limits |
| Cold cache | Burst of misses | Warm keys; roll replicas off-peak |
| Hot-key stampede | Many identical queries | Coalesce / lock (Lesson 10) |
| Synchronised expiry | Periodic miss walls | Jitter ±10–20% |

---

## Metrics, Percentiles & Statistical Distributions

| Metric | Good signal | Bad signal |
| :--- | :--- | :--- |
| Hit ratio | Stable 90%+ | Drops after deploys or every TTL |
| Miss latency $p_{99}$ | ≈ DB $p_{99}$ | Cache timeout hanging requests |
| Delete lag | Sub-ms after commit | Writers skipping delete |
| Redis timeout rate | Near zero | Fail-open → DB overload |

**How averages lie:** a healthy global hit ratio can hide one endpoint that never deletes, leaving a cohort of users on stale data for the full TTL.

---

## Compounding Effects & System Scale

With $N$ independent write paths, if each forgets invalidation with probability $p$:

$$
P(\text{at least one forgets}) = 1 - (1-p)^{N}
$$

Centralise `save_listing()` or invalidate from CDC. Without jitter, keys warmed together expire together — miss burst ≈ warmed_keys in one second at expiry.

---

## Numbers Every Backend Engineer Must Know

| Item | Typical value |
| :--- | :--- |
| Redis GET same zone | ~0.5 ms |
| Redis socket timeout (fail fast) | 20–50 ms |
| Product TTL | 5–10 min + jitter |
| Double-delete delay | 300–1000 ms |
| Jitter | ±10–20% of base TTL |

---

## Protocol & Network Deep Dive

```mermaid
sequenceDiagram
    participant RW as Reader / Writer
    participant C as Cache
    participant D as DB
    RW->>C: Reader: GET -> miss
    RW->>D: Reader: SELECT (slow) reads 10
    RW->>D: Writer: UPDATE -> 12
    RW->>C: Writer: DEL (nothing)
    RW->>C: Reader: SET 10 (late)
    Note over C: Stale 10 until TTL · double-delete fixes
```

*Figure 3. The rare stale-write race. TTL bounds damage; delayed second delete removes most late write-backs.*

---

## Hierarchical Budgets & Capacity Sizing

| Path | Budget |
| :--- | :--- |
| Hit | ≤ 2 ms |
| Miss fill | DB budget + ~1 ms SET |
| Redis timeout | ≪ DB timeout (fail open) |
| Cold cache | Know DB cache-down QPS |

---

## Top Engineering Mitigation Techniques

1. **Delete-on-write, never SET-on-write.**
2. **TTL + jitter on every key.**
3. **Delayed double delete** for late write-backs.
4. **One helper owns miss + invalidate;** jobs call it or CDC deletes.
5. **Fail open** with short Redis timeouts; protect the DB with limits.

---

## Production War Story (SEV-1 Post-Mortem)

**Severity & Impact:** Marketplace listings with a 6-hour TTL. Web edits deleted keys correctly; a nightly bulk import updated Postgres directly and never touched the cache. Thousands of listings showed yesterday’s prices for up to 6 hours. Shortening TTL to 30 minutes cut staleness but raised DB load fivefold.

```mermaid
sequenceDiagram
    participant J as Job / Buyer
    participant D as Postgres
    participant C as Redis
    J->>D: Bulk import: UPDATE prices (no DEL)
    J->>C: Buyer: GET -> HIT old price
    Note over J,C: Stale up to 6h · DB was correct
```

**Root Cause:** Cache-aside only works if *every* write path invalidates.

**The Fix:**
1. Central `save_listing()` including cache invalidation for all writers.
2. CDC `listing_changed` for legacy jobs that cannot call the helper.
3. TTL returned to 6 hours as a safety net, not the fix.

---

## Multi-Language Production Code

````carousel
```go
// Go: cache-aside get + delete-on-write
package products

import (
	"context"
	"encoding/json"
	"fmt"
	"math/rand"
	"time"

	"github.com/redis/go-redis/v9"
)

type Product struct {
	ID    int64   `json:"id"`
	Name  string  `json:"name"`
	Price float64 `json:"price"`
}

func GetProduct(ctx context.Context, rdb *redis.Client, id int64, fetch func(context.Context, int64) (Product, error)) (Product, error) {
	key := fmt.Sprintf("product:v1:%d", id)
	if raw, err := rdb.Get(ctx, key).Bytes(); err == nil {
		var p Product
		_ = json.Unmarshal(raw, &p)
		return p, nil
	}
	p, err := fetch(ctx, id)
	if err != nil {
		return p, err
	}
	ttl := time.Duration(300+rand.Intn(61)) * time.Second
	b, _ := json.Marshal(p)
	_ = rdb.Set(ctx, key, b, ttl).Err()
	return p, nil
}

func UpdateProduct(ctx context.Context, rdb *redis.Client, id int64, price float64, update func(context.Context, int64, float64) error) error {
	if err := update(ctx, id, price); err != nil {
		return err
	}
	return rdb.Del(ctx, fmt.Sprintf("product:v1:%d", id)).Err() // delete, do not SET
}
```

<!-- slide -->

```typescript
// TypeScript: fail-open cache-aside
import Redis from "ioredis";

export async function getProduct(
  redis: Redis,
  id: number,
  fetch: (id: number) => Promise<object | null>
) {
  const key = `product:v1:${id}`;
  try {
    const raw = await redis.get(key);
    if (raw) return JSON.parse(raw);
  } catch {
    /* use DB */
  }
  const row = await fetch(id);
  if (!row) return null;
  const ttl = 300 + Math.floor(Math.random() * 61);
  try {
    await redis.set(key, JSON.stringify(row), "EX", ttl);
  } catch {
    /* never fail because cache failed */
  }
  return row;
}

export async function updateProduct(
  redis: Redis,
  id: number,
  price: number,
  updateDb: (id: number, price: number) => Promise<void>
) {
  await updateDb(id, price);
  await redis.del(`product:v1:${id}`);
}
```

<!-- slide -->

```python
# Python FastAPI + redis.asyncio: cache-aside
import json, random
import redis.asyncio as redis
from fastapi import FastAPI, HTTPException

app = FastAPI()
r = redis.Redis(host="cache", port=6379, socket_timeout=0.05)

def key(product_id: int) -> str:
    return f"product:v1:{product_id}"

@app.get("/products/{product_id}")
async def get_product(product_id: int):
    try:
        raw = await r.get(key(product_id))
        if raw is not None:
            return json.loads(raw)
    except redis.RedisError:
        pass
    row = await db.fetchrow(
        "SELECT id, name, price FROM products WHERE id = $1", product_id
    )
    if row is None:
        raise HTTPException(404)
    product = dict(row)
    ttl = 300 + random.randint(0, 60)
    try:
        await r.set(key(product_id), json.dumps(product), ex=ttl)
    except redis.RedisError:
        pass
    return product

@app.put("/products/{product_id}")
async def update_product(product_id: int, body: dict):
    await db.execute(
        "UPDATE products SET price=$2 WHERE id=$1", product_id, body["price"]
    )
    await r.delete(key(product_id))  # delete, do not update
    return {"ok": True}
```

<!-- slide -->

```csharp
// C#: delete-on-write with StackExchange.Redis
using System.Text.Json;
using StackExchange.Redis;

public static class ProductCacheAside
{
    public static async Task<Product?> GetAsync(
        IDatabase redis, long id, Func<long, Task<Product?>> fetch)
    {
        var key = $"product:v1:{id}";
        var raw = await redis.StringGetAsync(key);
        if (raw.HasValue)
            return JsonSerializer.Deserialize<Product>((string)raw!);
        var row = await fetch(id);
        if (row is null) return null;
        var ttl = TimeSpan.FromSeconds(300 + Random.Shared.Next(0, 61));
        await redis.StringSetAsync(key, JsonSerializer.Serialize(row), ttl);
        return row;
    }

    public static async Task UpdateAsync(
        IDatabase redis, long id, decimal price,
        Func<long, decimal, Task> updateDb)
    {
        await updateDb(id, price);
        await redis.KeyDeleteAsync($"product:v1:{id}");
    }
}

public record Product(long Id, string Name, decimal Price);
```
````

---

## Hands-On CLI Verification Workflows

```bash
# 1. Jittered TTL samples
python -c "import random; print([300+random.randint(0,60) for _ in range(5)])"

# 2. Redis delete-on-write simulation
redis-cli SET product:v1:42 "{\"price\":10}" EX 300
redis-cli DEL product:v1:42
redis-cli GET product:v1:42

# 3. Fail-fast timeout intuition
python -c "print('Redis timeout 50ms << DB p99; fail open')"
```

---

## Common Mistakes to Avoid

1. Updating the cache on write instead of deleting.
2. Deleting the cache before writing the database.
3. No TTL — one missed invalidation means forever stale.
4. Failing the request when Redis is slow instead of falling open.
5. One write path invalidates; jobs/scripts do not.
6. Copy-pasted miss logic in many endpoints.
7. Keys missing language, currency, or tenant.
8. No jitter → synchronised expiry spikes.

---

## Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| Cache-aside | App reads and fills the cache itself |
| Lazy loading | Only requested data is cached |
| Cache miss | Key not found; load from DB |
| Invalidation | Removing or refreshing a stale entry |
| Stale window | Time during which cache can show old data |
| TTL | Expiry that bounds staleness |
| Jitter | Random variation added to TTLs |
| Double delete | Delete again after a short delay |
| Cold cache | Empty cache after a restart |
| Fail open | Fall back to DB when cache fails |
| CDC | Change data capture from DB log |
| Versioned key | Key with format version, e.g. `product:v1:42` |

---

## Interview Practice Questions

### Basic (Q1–Q4)

<details>
<summary><strong>Q1: Walk through cache-aside reads and writes. [BASIC]</strong></summary>

Read: check the cache; on a hit return it; on a miss read the database, store the result with a TTL and return it. Write: update the database, then delete the cache key.

</details>

<details>
<summary><strong>Q2: Why is it called lazy loading? [BASIC]</strong></summary>

Nothing is loaded in advance. Data enters the cache only when it is first requested, so the cache holds just the working set.

</details>

<details>
<summary><strong>Q3: Why delete the key on write rather than update it? [BASIC]</strong></summary>

Concurrent writers can reach the cache in a different order than the database and leave the older value cached. A delete always forces the next read to load current data, and it avoids caching data nobody reads.

</details>

<details>
<summary><strong>Q4: Why write the database before touching the cache? [BASIC]</strong></summary>

The database is the source of truth. If the app crashes between the steps you get a stale cache entry bounded by the TTL, not a lost write, and you avoid a reader refilling the old value before the update lands.

</details>

### Scenario (Q5–Q8)

<details>
<summary><strong>Q5: A user updates their profile and still sees the old one. Where do you look? [SCENARIO]</strong></summary>

Check that the write path deletes the key (and every other write path too), that the key matches what the read path uses, the TTL, and whether a late write-back or replica lag refilled the old value.

</details>

<details>
<summary><strong>Q6: Redis goes down during peak. What should happen? [SCENARIO]</strong></summary>

Reads fall through to the database with a short cache timeout so they don't hang. Protect the database with rate limits, a circuit breaker and shedding. Know that capacity in advance.

</details>

<details>
<summary><strong>Q7: You deploy and restart the cache. The site slows down for 10 minutes. Why? [SCENARIO]</strong></summary>

A cold cache: every key misses until it is reloaded, so the database gets the full load. Warm hot keys first, restart one node at a time, avoid peak hours and coalesce misses.

</details>

<details>
<summary><strong>Q8: A popular key with a 5-minute TTL causes a database spike every 5 minutes. What is going on? [SCENARIO]</strong></summary>

A stampede at expiry: many requests miss together. Use request coalescing or a lock, refresh early before the TTL ends, and add jitter.

</details>

### Tricky (Q9–Q12)

<details>
<summary><strong>Q9: Describe a race that still exists with delete-on-write. [TRICKY]</strong></summary>

A reader misses, reads the old row, then a writer updates and deletes, and then the reader writes the old value into the cache. A TTL bounds it; a delayed second delete or versioned values reduce it.

</details>

<details>
<summary><strong>Q10: Is cache-aside strongly consistent? [TRICKY]</strong></summary>

No. It is eventually consistent, with a short stale window after writes and rare races. Use the source of truth for data that must be exact.

</details>

<details>
<summary><strong>Q11: What is the downside of cache-aside compared with read-through? [TRICKY]</strong></summary>

The application contains the miss logic (and must keep every caller consistent), and the first request for each key always pays the full cost. Wrap the logic in one helper.

</details>

<details>
<summary><strong>Q12: Why add jitter to TTLs? [TRICKY]</strong></summary>

Keys loaded together expire together and cause a burst of misses. A random spread of ±10–20% smooths the load on the database.

</details>

---

## Interview questions

> [!interview]
> **Walk through the read and write paths of cache-aside.**  
> On a read, the app queries Redis; on a hit it returns immediately, and on a miss it queries the database, writes the result to Redis with a jittered TTL, and returns it. On a write, it updates the database first and then sends `DEL` to Redis so the next reader reloads fresh data.

> [!interview]
> **Why do we `DEL` the cache key on write instead of `SET`ting the new value?**  
> Concurrent writes can interleave differently at the database and the cache, leaving an older write's value stuck in Redis until the TTL expires. Deleting the key is idempotent and also avoids populating the cache with writes that nobody reads.

> [!interview]
> **What race condition still exists with update-DB-then-delete, and how do you bound it?**  
> A reader can miss, read an old row from the DB, pause, let a writer update the DB and `DEL` the key, and then resume and `SET` the stale row into Redis. You bound this with a finite TTL, and optionally reduce it with delayed double-delete, versioned values, or Memcache leases.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Cache-Aside Quiz](/practice/quizzes/cache-aside/).

<details>
<summary><strong>1. Why is cache-aside also called lazy loading?</strong></summary>

Data is never preloaded into the cache; entries are populated only when a read request actually misses on them, keeping memory focused on the active working set.
</details>

<details>
<summary><strong>2. Why must you update the database before deleting the cache key?</strong></summary>

If you delete first and crash or get preempted before updating the DB, a concurrent reader will miss and immediately refill the cache with the old database value. Updating the DB first ensures the source of truth is authoritative.
</details>

<details>
<summary><strong>3. What happens if a background cron job updates a product price in Postgres without deleting the Redis key?</strong></summary>

Users will see the stale cached price until the key's TTL expires. Every write path (web handlers, admin tools, batch jobs) must invalidate the same key, or you must use CDC (Change Data Capture) from the DB log.
</details>

<details>
<summary><strong>4. Why add ±10–20% jitter to cache TTLs?</strong></summary>

Keys loaded in a batch or during a warm-up would otherwise expire at the exact same second, causing a synchronized burst of database misses.
</details>

<details>
<summary><strong>5. What should your application do when Redis times out during a peak read?</strong></summary>

Fail open with a short timeout (e.g., 5–20 ms), log/metric the error, and fall back to the database—protected by circuit breakers and rate limits so the DB isn't overwhelmed.
</details>

<details>
<summary><strong>6. What is the main operational downside of cache-aside compared to read-through?</strong></summary>

The application owns the miss-loading and invalidation code, so every service or writer that touches the data must implement the exact same key naming and deletion logic.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Cache-Aside (Lazy Loading) — Master Cheat Sheet
> ### 1. Core Read & Write Paths
> - **Read:** `GET key` $\to$ hit? return $\to$ miss? `SELECT` DB $\to$ `SET key val EX ttl+jitter` $\to$ return.
> - **Write:** `UPDATE` DB first $\to$ `DEL key` (never `SET` new value on write).
>
> ### 2. Failure Modes & Mitigations
> - **Stale write-back race:** Reader misses, writer updates + deletes, reader `SET`s old row $\to$ bound with TTL, delayed double-delete, or versioned keys.
> - **Forgotten writers:** Batch jobs / admin scripts skip `DEL` $\to$ centralize write helpers or use CDC.
> - **Synchronized expiry:** Keys expire together $\to$ add ±10–20% TTL jitter.
> - **Redis outage:** Never hang on Redis $\to$ short timeout + fail open to rate-limited DB.
>
> ### 3. Production Checklist
> - [ ] Every `SET` includes an explicit TTL with jitter
> - [ ] Version key prefixes (e.g., `product:v1:42`) for safe schema changes
> - [ ] Every write path (API, worker, migration) invalidates the same key
> - [ ] Redis client uses short connect/read timeouts and fails open

---

## Free PDF notes

[SD-F-002.pdf](/notes/system-design/SD-F-002.pdf)

---

## Sources

- AWS Whitepaper — *Database Caching Strategies Using Redis* (lazy loading).  
- Facebook — *Scaling Memcache at Facebook* (delete on write, leases).  
- Redis docs — key eviction and SET options.

---

## Next

Next: [Lesson 03: Read-Through vs Write-Through Caching](../03-read-through-vs-write-through-caching/README.md).
