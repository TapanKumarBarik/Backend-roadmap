# Lesson 03: Read-Through vs Write-Through Caching (vs Cache-Aside, DAX)

<!-- hero: hld -->
**Track 07: Caching · Lesson 3 of 19** · Prerequisites: [Lesson 02: Cache-Aside](../02-cache-aside/README.md)

> [!sixty]
> 1. **Read-through moves the miss loader into the cache layer.** The application only talks to the cache; on a miss, the cache itself runs a configured loader function against the database and stores the result.
> 2. **Write-through keeps cache and database synchronized on writes.** Every write goes to the cache, which synchronously writes to the database before confirming—eliminating the post-write stale window at the cost of higher write latency.
> 3. **Read-through + write-through pair naturally.** Reads fill via the loader while writes keep entries current, keeping caching boilerplate out of business logic (e.g., Caffeine, Hazelcast, DynamoDB DAX).
> 4. **Plain Redis is NOT natively read-through.** Redis has no built-in SQL/API loader—to get read-through behavior with Redis, you wrap it in an application helper or proxy that owns loading and coalescing.
> 5. **Write-through still needs TTLs and DB-first safety.** Writing everything to the cache pollutes RAM with write-heavy, rarely-read records, and cache-first writes without rollback create phantom cache values if the DB write fails.

> [!TIP]
> **Free PDF Notes:** [Download SD-F-003.pdf](/notes/system-design/SD-F-003.pdf)

## Roadmap

Read-through and write-through shift caching ownership from every caller into a unified cache abstraction, which changes both your code boundaries and your failure modes.

After this lecture you will be able to:
- Contrast cache-aside with read-through in terms of loader ownership and request coalescing.
- Trace synchronous write-through and explain why DB-first or rollback is required on DB failure.
- Identify when write-through pollutes the cache (write-heavy, rarely-read data) and when to switch to write-around.
- Explain why plain Redis requires a wrapper or library to behave like a read-through cache, unlike Caffeine or DAX.
- Decide when to pair read-through + write-through versus sticking with cache-aside.

> [!key]
> Read-through and write-through delegate miss loading and synchronous DB writes to the cache layer itself, centralizing logic and keeping reads fresh after writes at the cost of slower writes, unread-write caching, and requiring a loader-capable cache.

> [!pitfall]
> **Avoid write-through on write-heavy, rarely-read workloads.** If you ingest 5,000 logs or events per second through write-through, every write pays two network hops and fills RAM with cold records that evict your hot working set. Use write-around or cache-aside instead.

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **Read-through** | Cache runs the loader on miss | Caffeine, Ehcache, Hazelcast, DAX |
| **Write-through** | Cache + DB updated synchronously | Fresh reads after writes |
| **Loader** | Function that fetches from the source | `id -> repository.findById(id)` |
| **Coalescing** | One load per key; others wait | Built into many LoadingCaches |
| **DAX** | DynamoDB Accelerator | Managed RT+WT with DynamoDB API |
| **Refresh-ahead** | Reload before hard expiry | Caffeine `refreshAfterWrite` |
| **Rollback** | Undo cache write if DB fails | Prevents phantom values |
| **Pairing** | RT + WT together | Classic managed-cache combo |

---

## Visual Mental Models & Architecture

```mermaid
flowchart TD
    subgraph CA["Cache-aside"]
        direction LR
        A1[App] --> C1[Cache]
        A1 --> D1[(DB)]
    end
    subgraph RT["Read-through"]
        direction LR
        A2[App] --> C2[Cache]
        C2 --> D2[(DB)]
    end
    CA ~~~ RT
```

*Figure 1. Same miss flow; ownership moves from every service into one loader.*

```mermaid
sequenceDiagram
    participant A as App
    participant C as Cache
    participant D as Database
    A->>C: write(value)
    C->>D: write(value)
    D-->>C: ok
    C-->>A: ok
    Note over A,D: Confirm only when both updated · prefer DB-first order
```

*Figure 2. Write-through: write latency ≈ cache write + DB write.*

---

## Core Definition & Taxonomic Comparison

**What it is:** Cache-owned loading (read-through) and synchronous dual write (write-through). **What it isn’t:** Free consistency across multi-node caches, or a reason to write-through rarely-read data.

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| Cache-aside | App owns miss + invalidate | Redis helper in each service |
| Read-through | Cache runs loader on miss | Caffeine `LoadingCache` |
| Write-through | Sync write to cache and DB | DAX item put |
| Write-behind | Ack from cache; flush later | Lesson 04 |
| Write-around | Write DB only; skip cache | Bulk imports |

| Dimension | Cache-aside | Read-through |
| :--- | :--- | :--- |
| Who loads on miss | Application | Cache via loader |
| App code | Check / query / fill | `cache.get(key)` only |
| Needs loader support | No (Redis OK) | Yes |
| Coalescing | DIY | Often built-in |

---

## Component Breakdown & Anatomy

### Read-Through Benefits

- One loader, one place — no ten slightly different copies.
- Built-in coalescing: five concurrent misses → one DB query.
- Optional refresh-ahead so users rarely hit the cliff.

### Write-Through Trade-offs

| Gain | Cost |
| :--- | :--- |
| Fresh reads after writes | Write latency = sum of both writes |
| No delete-then-refill miss | Caches unread written data |
| Simpler app write path | Must handle DB failure after cache write |

Safer order: **write DB first**, then update/delete cache — or use a library with proper rollback.

### Observability Gap

| Signal | Captures | Hides |
| :--- | :--- | :--- |
| Loader latency | Miss fill time | App thinking cache is "magic" |
| Write latency p99 | Dual-write cost | Cache-first order leaving phantoms |
| DAX hit ratio | Item cache health | Query/scan cache stale until TTL |
| Cache size growth | Write-through pollution | Need for TTLs on rarely-read keys |

---

## Mathematical Model & Worked Example

Write-through latency:

$$
L_{write} = t_{cache} + t_{db}
$$

Read average with hit ratio $h$ (DAX-style):

$$
L_{read} = h \cdot t_{hit} + (1-h)\cdot t_{miss}
$$

Example: DynamoDB read ~5 ms, DAX hit ~0.3 ms, $h=0.95$:

$$
L_{read} \approx 0.95\times0.3 + 0.05\times5 \approx 0.54\ \text{{ms}}
$$

Provisioned read capacity falls roughly by $1/(1-h)$ for cacheable item gets (~20× at 95%).

---

## Metrics, Percentiles & Statistical Distributions

| Percentile | Read-through meaning | Write-through meaning |
| :--- | :--- | :--- |
| $p_{50}$ | Mostly loader-coalesced hits | Dual write on primary path |
| $p_{99}$ | Loader + DB under contention | DB failover / rollback path |
| Loader concurrency | Single-flight effectiveness | N/A |

---

## Compounding Effects & System Scale

Without coalescing, $N$ concurrent misses on one key ⇒ $N$ identical queries. With read-through single-flight ⇒ 1 query per process (still × servers unless a distributed lock). Write-through on write-heavy unread data: cache churn ∝ write rate, hit ratio collapses.

---

## Numbers Every Backend Engineer Must Know

| Item | Typical |
| :--- | :--- |
| DAX hit | hundreds of µs |
| DynamoDB read | single-digit ms |
| Caffeine in-process hit | sub-µs–µs |
| Write-through extra cost | +1 full DB write latency |

---

## Protocol & Network Deep Dive

```mermaid
flowchart TB
    App[Application] --> DAX[DAX cluster]
    DAX -->|hit µs| App
    DAX -->|miss| DDB[(DynamoDB)]
    DDB --> DAX
    App -->|write-through| DAX
    DAX --> DDB
```

*Figure 3. DAX: swap the DynamoDB client; no explicit cache code. Strongly consistent reads can bypass the cache.*

---

## Hierarchical Budgets & Capacity Sizing

| Workload | Prefer |
| :--- | :--- |
| Read-heavy, any cache | Cache-aside |
| Read-heavy, simple code + loader cache | Read-through |
| Read soon after write | Write-through (+ RT) |
| Write-heavy, read rarely | Write-around (next lesson) |

---

## Top Engineering Mitigation Techniques

1. Pair read-through with write-through when the product supports both.
2. Always **DB-first** or compensate/rollback on failure.
3. TTL every write-through entry — unread data must age out.
4. Coalesce loads (library or wrapper) for hot keys.
5. Bypass cache for strongly consistent reads when required (DAX pattern).

---

## Production War Story (SEV-1 Post-Mortem)

**Severity & Impact:** Warehouse write-through library wrote cache first, then DB. During a ~20 s DB failover, ~3,000 stock updates succeeded in cache and failed in DB. Orders accepted against stock that never existed. Restarting the cache "fixed" numbers by discarding cache-only updates.

```mermaid
sequenceDiagram
    participant A as App
    participant C as Cache
    participant D as DB
    A->>C: stock=12
    C-->>A: ok
    A->>D: write FAILS
    Note over C,D: Cache 12, DB 10 — phantom inventory
```

**Fix:** DB first then cache; alert on failed writes + DLQ; sample compare cache vs DB for drift.

---

## Multi-Language Production Code

````carousel
```go
// Go: read-through wrapper with single-flight
package cache

import (
	"context"
	"encoding/json"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"
	"golang.org/x/sync/singleflight"
)

type ReadThrough struct {
	rdb    *redis.Client
	loader func(context.Context, string) (any, error)
	ttl    time.Duration
	sf     singleflight.Group
}

func (rt *ReadThrough) Get(ctx context.Context, key string) (any, error) {
	if raw, err := rt.rdb.Get(ctx, key).Bytes(); err == nil {
		var v any
		_ = json.Unmarshal(raw, &v)
		return v, nil
	}
	v, err, _ := rt.sf.Do(key, func() (any, error) {
		val, err := rt.loader(ctx, key)
		if err != nil {
			return nil, err
		}
		b, _ := json.Marshal(val)
		_ = rt.rdb.Set(ctx, key, b, rt.ttl).Err()
		return val, nil
	})
	return v, err
}

// Write-through: DB first, then cache update
func WriteThrough(ctx context.Context, rdb *redis.Client, key string, val any, persist func() error, ttl time.Duration) error {
	if err := persist(); err != nil {
		return err
	}
	b, _ := json.Marshal(val)
	return rdb.Set(ctx, key, b, ttl).Err()
}

var _ = sync.Mutex{}
```

<!-- slide -->

```typescript
// TypeScript: read-through + write-through helpers
import Redis from "ioredis";

const inflight = new Map<string, Promise<unknown>>();

export async function readThrough<T>(
  redis: Redis,
  key: string,
  loader: () => Promise<T>,
  ttlSec = 300
): Promise<T> {
  const raw = await redis.get(key);
  if (raw) return JSON.parse(raw) as T;
  let p = inflight.get(key) as Promise<T> | undefined;
  if (!p) {
    p = (async () => {
      const value = await loader();
      await redis.set(key, JSON.stringify(value), "EX", ttlSec);
      return value;
    })().finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

export async function writeThrough<T>(
  redis: Redis,
  key: string,
  value: T,
  persist: () => Promise<void>,
  ttlSec = 300
) {
  await persist(); // DB first
  await redis.set(key, JSON.stringify(value), "EX", ttlSec);
}
```

<!-- slide -->

```python
# Python: read-through with single-flight + write-through (DB first)
import asyncio, json, random
import redis.asyncio as redis

class ReadThrough:
    def __init__(self, r, loader, ttl=300):
        self.r, self.loader, self.ttl = r, loader, ttl
        self.inflight: dict[str, asyncio.Future] = {}

    async def get(self, key: str):
        if (raw := await self.r.get(key)) is not None:
            return json.loads(raw)
        if key in self.inflight:
            return await self.inflight[key]
        fut = self.inflight[key] = asyncio.ensure_future(self._load(key))
        try:
            return await fut
        finally:
            self.inflight.pop(key, None)

    async def _load(self, key: str):
        value = await self.loader(key)
        await self.r.set(key, json.dumps(value), ex=self.ttl + random.randint(0, 30))
        return value

async def write_through(r, key, value, persist, ttl=300):
    await persist()  # database first
    await r.set(key, json.dumps(value), ex=ttl)
```

<!-- slide -->

```csharp
// C#: read-through coalesce + write-through
using System.Collections.Concurrent;
using System.Text.Json;
using StackExchange.Redis;

public sealed class ReadThroughCache
{
    private readonly IDatabase _redis;
    private readonly ConcurrentDictionary<string, Task<object?>> _inflight = new();

    public ReadThroughCache(IDatabase redis) => _redis = redis;

    public async Task<T?> GetAsync<T>(string key, Func<Task<T?>> loader, TimeSpan ttl)
    {
        var raw = await _redis.StringGetAsync(key);
        if (raw.HasValue) return JsonSerializer.Deserialize<T>((string)raw!);

        var task = _inflight.GetOrAdd(key, _ => LoadAsync(key, loader, ttl));
        try { return (T?)await task; }
        finally { _inflight.TryRemove(key, out _); }
    }

    private async Task<object?> LoadAsync<T>(string key, Func<Task<T?>> loader, TimeSpan ttl)
    {
        var value = await loader();
        if (value is not null)
            await _redis.StringSetAsync(key, JsonSerializer.Serialize(value), ttl);
        return value;
    }

    public static async Task WriteThroughAsync<T>(
        IDatabase redis, string key, T value, Func<Task> persist, TimeSpan ttl)
    {
        await persist();
        await redis.StringSetAsync(key, JsonSerializer.Serialize(value), ttl);
    }
}
```
````


---

## Hands-On CLI Verification Workflows

```bash
# Latency model for DAX-like hit ratio
python -c "h,th,tm=0.95,0.3,5; print(h*th+(1-h)*tm)"

# Coalescing intuition: 500 waiters → 1 load
python -c "print('without', 500, 'with single-flight', 1)"
```

---

## Common Mistakes to Avoid

1. Write-through for write-heavy rarely-read data.
2. Updating cache before DB with no rollback.
3. Assuming write-through ⇒ strong consistency across nodes.
4. Expecting plain Redis to be read-through without a wrapper.
5. No TTL on write-through caches.
6. Loader that is not concurrency-safe or returns inconsistent shapes.

---

## Key Terms Glossary

| Term | Definition |
| :--- | :--- |
| Read-through | Cache loads missing data itself |
| Write-through | Cache writes to DB synchronously |
| Loader | Function the cache calls on a miss |
| Coalescing | One load per key; the rest wait |
| Synchronous write | Caller waits until both stores updated |
| Rollback | Undo cache write when DB write fails |
| DAX | DynamoDB Accelerator |
| Refresh-ahead | Reload an entry before it expires |

---

## Interview Practice Questions

### Basic (Q1–Q4)

<details>
<summary><strong>Q1: Compare cache-aside with read-through. [BASIC]</strong></summary>

Same miss flow, different owner. Cache-aside: app checks cache, loads from DB, fills cache. Read-through: cache provider runs a loader; app talks only to the cache.

</details>

<details>
<summary><strong>Q2: What is write-through caching? [BASIC]</strong></summary>

Every write goes to the cache, which synchronously writes it to the database before confirming. The cache stays in sync and reads after writes are fresh.

</details>

<details>
<summary><strong>Q3: What is the cost of write-through? [BASIC]</strong></summary>

Higher write latency (two writes), caching data that may never be read, and handling a failed DB write after a cache write.

</details>

<details>
<summary><strong>Q4: Why are read-through and write-through usually used together? [BASIC]</strong></summary>

Reads fill via the loader while writes keep entries in sync, so the cache stays current without application-level cache code.

</details>


### Scenario (Q5–Q8)

<details>
<summary><strong>Q5: You use Redis and want read-through behaviour. What do you do? [SCENARIO]</strong></summary>

Redis has no loader — wrap it with a helper that checks Redis, calls your loader on miss, stores with TTL, and coalesces concurrent loads. Or use Caffeine/DAX.

</details>

<details>
<summary><strong>Q6: Your service writes 5,000 records/s that are almost never read. Which pattern? [SCENARIO]</strong></summary>

Not write-through. Write straight to the DB (write-around) and cache only what is read.

</details>

<details>
<summary><strong>Q7: The database write fails after the cache write in write-through. What do you do? [SCENARIO]</strong></summary>

Roll back or delete the cache entry and return the error. Prefer writing the database first and the cache second.

</details>

<details>
<summary><strong>Q8: Reads right after a write must show the new value. Which pattern helps? [SCENARIO]</strong></summary>

Write-through (or cache-aside with delete-on-write plus read-your-writes). Write-through updates the cache as part of the write.

</details>


### Tricky (Q9–Q12)

<details>
<summary><strong>Q9: Is write-through strongly consistent? [TRICKY]</strong></summary>

Between one cache and one DB it removes the stale window, but multi-node caches/replicas/concurrent writers can still diverge briefly. Not a substitute for transactions.

</details>

<details>
<summary><strong>Q10: Why can read-through protect against a stampede? [TRICKY]</strong></summary>

The cache owns the loader, so it can allow one load per key and make other callers wait for that result.

</details>

<details>
<summary><strong>Q11: When would you still prefer cache-aside? [TRICKY]</strong></summary>

When you use Redis/Memcached, need custom per-use-case handling, or want to avoid a hidden dependency in the cache layer.

</details>

<details>
<summary><strong>Q12: Why does write-through still need TTLs? [TRICKY]</strong></summary>

It caches everything written, including unread data. TTLs and eviction remove it and bound damage from missed updates.

</details>



---

## Interview questions

> [!interview]
> **How does read-through differ from cache-aside?**  
> Both follow the same miss-load-fill path, but ownership moves. In cache-aside, application code checks the cache and queries the DB on a miss. In read-through, the app talks only to the cache, and the cache layer itself invokes a registered loader function (often coalescing concurrent misses per key).

> [!interview]
> **Why does write-through still need TTLs?**  
> Write-through populates the cache on every write, even for records that are never read again. TTLs and eviction policies are still needed to reclaim memory from cold writes and to bound any divergence from out-of-band DB updates.

> [!interview]
> **In write-through, what happens if the cache write succeeds and the database write fails?**  
> If you wrote to the cache first and didn't roll back or delete on DB failure, the cache holds a phantom value that never committed. Either write to the database first or roll back/delete the cache key on error.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Read-Through vs Write-Through Quiz](/practice/quizzes/cache-read-through-vs-write-through/).

<details>
<summary><strong>1. Can plain Redis act as a native read-through cache out of the box?</strong></summary>

No. Redis is a key-value store with no built-in database loader. To get read-through semantics with Redis, you wrap it in an application helper or use a loader-capable cache like Caffeine, Hazelcast, or DynamoDB DAX.
</details>

<details>
<summary><strong>2. Why are read-through and write-through commonly paired together?</strong></summary>

Read-through handles lazy population on misses via the loader, while write-through updates the cache synchronously on writes—keeping application code free of cache-aside boilerplate and minimizing stale windows.
</details>

<details>
<summary><strong>3. Which workload is a bad fit for write-through?</strong></summary>

Write-heavy, rarely-read data (e.g., audit logs or 5,000/sec sensor writes): write-through adds synchronous latency to every write and fills cache memory with data nobody reads.
</details>

<details>
<summary><strong>4. How can a read-through cache naturally reduce cache stampedes?</strong></summary>

Because the cache layer owns the loader, implementations like Caffeine's `LoadingCache` can coalesce concurrent misses on the same key so only one DB load runs while other callers wait.
</details>

<details>
<summary><strong>5. Does write-through guarantee strong consistency across a multi-node distributed cache?</strong></summary>

No. Between a single cache and a single DB it eliminates the typical stale window, but concurrent writers, network partitions, or multi-node replication lag can still cause brief divergence.
</details>

<details>
<summary><strong>6. What is DynamoDB DAX an example of?</strong></summary>

A managed read-through and write-through cache sitting in front of DynamoDB that speaks the DynamoDB API directly.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] Read-Through vs Write-Through — Master Cheat Sheet
> ### 1. Core Patterns
> - **Read-Through:** App $\to$ Cache only; Cache runs `loader(key)` on miss and often coalesces concurrent loads.
> - **Write-Through:** App $\to$ Cache $\to$ DB synchronously; confirms only after both succeed.
> - **Pairing:** RT + WT keeps cache code out of business logic (Caffeine, Hazelcast, DAX).
>
> ### 2. Trade-Offs vs Cache-Aside
> - **Pros:** Centralized loader/coalescing, fresh reads right after writes, clean app code.
> - **Cons:** Higher write latency (two sync hops), caches unread writes, requires loader-capable cache (plain Redis needs a wrapper).
>
> ### 3. Safety Checklist
> - [ ] Write DB first or roll back/delete cache entry if DB write fails
> - [ ] Keep TTLs on write-through keys to evict unread writes
> - [ ] Switch to write-around for write-heavy, rarely-read workloads
> - [ ] Add a coalescing wrapper if using Redis for read-through

---

## Free PDF notes

[SD-F-003.pdf](/notes/system-design/SD-F-003.pdf)

---

## Sources

- AWS docs — Amazon DynamoDB Accelerator (DAX).  
- Ben Manes — Caffeine LoadingCache and refresh.  
- Hazelcast docs — MapLoader and MapStore.

---

## Next

Next: [Lesson 04: Write-Behind vs Write-Around Caching](../04-write-behind-vs-write-around-caching/README.md).
