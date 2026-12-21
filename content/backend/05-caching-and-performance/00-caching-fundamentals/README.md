# Caching Fundamentals: The Latency Hierarchy & Failure Modes

<!-- hero: hld -->
**Track 05: Caching & Performance · Lesson 1 of 10** · Prerequisites: Database query basics (`backend/02-databases-and-storage`), HTTP request/response lifecycle (`backend/01-request-response-fundamentals`)

> [!sixty]
> 1. **A cache is an accelerator, never the source of truth.** Any cached key must be safe to evict or lose at any moment without data loss; the primary database remains authoritative.
> 2. **Latency spans orders of magnitude.** Moving a read from a 10 ms PostgreSQL query to a 0.5 ms Redis lookup or 100 ns L1 RAM cuts read latency by 20x–100,000x.
> 3. **Cache Stampedes (Thundering Herds) happen on hot-key expiration.** When a popular key expires, thousands of concurrent requests miss simultaneously and slam the database unless coalesced with `singleflight` or mutex locking.
> 4. **Cache Penetration bypasses the cache completely.** Queries for non-existent IDs (`id = -9999`) never populate the cache and punch straight through to the database unless blocked by null-object caching or a Bloom filter.
> 5. **Cache Avalanches are synchronized expiration cliffs.** Refreshing millions of keys with the exact same TTL causes them to expire together; adding random TTL jitter (`base_ttl +/- jitter`) spreads the reload smoothly.

> [!TIP]
> **The Golden Rule:** A cache is an accelerator, never the source of truth. It must be safe to evict or lose any cached key at any time without data loss. Always protect primary databases from **Cache Stampedes** using mutex locks / singleflight, protect against **Cache Penetration** using null-caching or Bloom filters, and prevent **Cache Avalanches** by adding random jitter to all TTLs.

## Roadmap

Every high-throughput backend eventually hits a wall where the primary database cannot keep up with read volume. Caching solves that—unless a missing key, synchronized TTL, or hot-key expiration turns your cache into a database-crushing amplifier.

After this lecture you will be able to:
- Quantify why caching works using the hardware latency hierarchy (L1 CPU, RAM, Redis LAN, NVMe SSD, PostgreSQL, cross-continent RTT).
- Distinguish Cache Stampede, Cache Penetration, and Cache Avalanche by their root causes and failure mechanics.
- Implement `singleflight` / in-flight promise coalescing to collapse concurrent misses on the same hot key into one database query.
- Defend against penetration and avalanches using short-TTL null-object caching, Bloom filters, and randomized TTL jitter.

> [!key]
> A cache only protects your database when miss paths are bounded: coalesce concurrent hot-key misses with `singleflight`, cache negative lookups (or check a Bloom filter), and jitter every TTL.

---

## 1. Visual Mental Model: The Latency Hierarchy & Cache Tiers

Caching exists because hardware access latencies vary by orders of magnitude. Shifting reads from disk to RAM cuts latency by $1,000\times$:

```
┌────────────────────────────────────────────────────────────────────────┐
│             The Latency Numbers Every Engineer Should Know             │
├───────────────────────────────┬───────────────────┬────────────────────┤
│ Operation                     │ Real-World Latency│ Scaled to Human    │
├───────────────────────────────┼───────────────────┼────────────────────┤
│ L1 CPU Cache Reference        │ 1 nanosecond      │ 1 second           │
│ Main Memory (RAM) Access      │ 100 nanoseconds   │ 1.5 minutes        │
│ Redis In-Memory Lookup (LAN)  │ 0.5 milliseconds  │ 5.8 days           │
│ NVMe SSD Random Disk Read     │ 0.1 milliseconds  │ 1.2 days           │
│ PostgreSQL Relational Query   │ 10 milliseconds   │ 4 months           │
│ Cross-Continent Network Round │ 150 milliseconds  │ 5 years            │
└───────────────────────────────┴───────────────────┴────────────────────┘
```

```mermaid
flowchart TD
    L1["1. Client -> L1 Local RAM (<100ns)"] -- "Hit (0.1ms)" --> Fast["Return Response"]
    L1 -- "Miss" --> L2["2. L2 Redis (<1ms)"]
    L2 -- "Hit (1.2ms)" --> Fast
    L2 -- "Miss" --> DB[("3. Singleflight -> PostgreSQL\nPopulate L2 (Jittered TTL) & L1")]
    DB --> Fast

    classDef fast fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef dist fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef db fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;

    class Fast fast;
    class L1,L2 dist;
    class DB db;
```

> [!model]
> Think of a cache like **keeping your most-used reference books open on your desk instead of walking to the library vault every time**: L1 local RAM is the page open in front of you, Redis is the bookshelf in your office, and PostgreSQL is the central archive across town. If the book isn't on your desk, only one person should walk to the archive to fetch a copy for everyone waiting (`singleflight`).

> [!pitfall]
> **Uniform TTLs on batch-warmed keys and uncached 404s.** Setting `EX 86400` on millions of keys in a midnight cron job guarantees a synchronized **Cache Avalanche** 24 hours later, while skipping cache writes on `sql.ErrNoRows` lets bots or bad clients trigger **Cache Penetration** directly against your primary database.

---

## 2. The Three Classic Cache Disasters & Defenses

| Disaster | Root Cause | Failure Mechanics | Production Defense |
| :--- | :--- | :--- | :--- |
| **Cache Stampede** (Thundering Herd) | A popular hot key expires during peak traffic | 10,000 concurrent requests simultaneously observe a cache miss and slam the database at once | **Singleflight / Mutex Locking:** Only 1 thread executes DB query; others wait for result |
| **Cache Penetration** | Malicious traffic queries non-existent keys (`id = -9999`) | Keys never exist in DB, so cache is never populated; 100% of requests hit the database | **Null Object Caching:** Cache `(key, NULL, TTL=60s)` or check **Bloom Filter** upfront |
| **Cache Avalanche** | Millions of keys expire at the exact same second (e.g. at midnight) | The cache hit ratio drops from 98% to 0% in 1 millisecond, crushing the database | **TTL Jitter:** Set `TTL = base_ttl + rand(-60s, +60s)` to stagger expirations smoothly |

---

## 3. Production War Story: The Midnight Cache Avalanche Blackout

### The Incident
A media streaming service cached user home screen recommendations in Redis with a 24-hour expiration. An ETL script ran every night at 00:00:00 UTC and refreshed all 4,000,000 customer recommendation rows in Redis with:
`SET user:rec:<id> <payload> EX 86400`

At exactly 00:00:00 UTC the following night:
1. All 4,000,000 keys expired at the **exact same microsecond**.
2. Cache hit ratio dropped instantly from 99.4% to 0%.
3. Over 25,000 active app users clicked the home screen simultaneously. Every single incoming HTTP request experienced a cache miss.
4. 25,000 complex multi-table SQL joins hit the primary PostgreSQL cluster at once.
5. Database CPU spiked to 100%, query latency jumped from 4ms to 32 seconds, and the connection pool completely crashed.
6. The streaming platform suffered a 50-minute complete outage across North America until engineers restarted the database and manually seeded Redis.

```mermaid
sequenceDiagram
    autonumber
    participant API as API Fleet
    participant Cache as Redis Cluster
    participant DB as Postgres DB

    Note over Cache: 00:00:00 UTC: 4M keys (EX 86400) expire together!
    Note over API: 25,000 req/s hit GET /v1/home
    API->>Cache: GET user:rec:* (100% MISS)
    API->>DB: 25,000 heavy SQL joins!
    Note over DB: CPU 100%, 1,200 pool slots locked
    DB-->>API: 504 Gateway Timeout
    Note over API: App Crash (50-min Blackout)
```

### The Root Cause
1. **Uniform TTL Expiration (Zero Jitter):** Synchronized batch writes without expiration jitter created a temporal cliff.
2. **Missing Singleflight Protection:** Handlers failed to deduplicate concurrent requests for the same missing key.

### The Verified Fix
- **Staggered Expiration with Random Jitter:**
  ```python
  # Add +/- 15% random jitter to TTL
  jitter = random.randint(-1800, 1800)
  ttl = 86400 + jitter
  redis.setex(key, ttl, value)
  ```
- **Singleflight In-Flight Coalescing:** Group identical concurrent requests into a single execution.

---

## 4. Multi-Language Production Implementation

### Go: Cache-Aside with Singleflight & TTL Jitter

```go
package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"log/slog"
	"math/rand"
	"time"

	"github.com/redis/go-redis/v9"
	"golang.org/x/sync/singleflight"
)

type UserProfile struct {
	ID    int64  `json:"id"`
	Name  string `json:"name"`
	Tier  string `json:"tier"`
}

type CachedProfileRepository struct {
	db    *sql.DB
	cache *redis.Client
	group singleflight.Group // Eliminates Thundering Herd / Stampede
}

func NewCachedProfileRepository(db *sql.DB, cache *redis.Client) *CachedProfileRepository {
	return &CachedProfileRepository{db: db, cache: cache}
}

func (r *CachedProfileRepository) GetProfile(ctx context.Context, userID int64) (*UserProfile, error) {
	cacheKey := fmt.Sprintf("user:prof:%d", userID)

	// 1. Check Redis Cache First
	val, err := r.cache.Get(ctx, cacheKey).Result()
	if err == nil {
		if val == "NULL_OBJECT" {
			// Cache Penetration Defense: Key does not exist in DB
			return nil, errors.New("user not found")
		}
		var p UserProfile
		if json.Unmarshal([]byte(val), &p) == nil {
			return &p, nil // Cache Hit!
		}
	}

	// 2. Singleflight: Coalesce concurrent requests for the same user ID into 1 DB query
	v, err, _ := r.group.Do(cacheKey, func() (any, error) {
		// Only ONE goroutine executes this SQL query; all other waiting callers share the result!
		query := `SELECT id, name, tier FROM users WHERE id = $1`
		row := r.db.QueryRowContext(ctx, query, userID)

		var p UserProfile
		scanErr := row.Scan(&p.ID, &p.Name, &p.Tier)
		if errors.Is(scanErr, sql.ErrNoRows) {
			// Cache Penetration Defense: Cache the missing state for 60s
			_ = r.cache.Set(ctx, cacheKey, "NULL_OBJECT", 60*time.Second).Err()
			return nil, errors.New("user not found")
		}
		if scanErr != nil {
			return nil, scanErr
		}

		// Calculate Jittered TTL: 1 hour +/- 10 minutes to prevent Cache Avalanche
		jitterSeconds := rand.Intn(1200) - 600
		ttl := time.Duration(3600+jitterSeconds) * time.Second

		data, _ := json.Marshal(p)
		_ = r.cache.Set(ctx, cacheKey, data, ttl).Err()

		return &p, nil
	})

	if err != nil {
		return nil, err
	}
	return v.(*UserProfile), nil
}
```

---

### Node.js (TypeScript): Cache-Aside with In-Flight Request Deduplication

```typescript
import { createClient } from 'redis';
import { Pool } from 'pg';

export class CachedProductService {
  private inFlight = new Map<string, Promise<any>>();

  constructor(private redis: ReturnType<typeof createClient>, private pool: Pool) {}

  async getProduct(productId: number): Promise<any> {
    const key = `prod:${productId}`;

    // 1. Fast Cache Check
    const cached = await this.redis.get(key);
    if (cached) {
      if (cached === 'NULL_OBJECT') return null;
      return JSON.parse(cached);
    }

    // 2. Coalesce in-flight promises (Singleflight in JS)
    if (this.inFlight.has(key)) {
      return this.inFlight.get(key);
    }

    const promise = (async () => {
      try {
        const query = 'SELECT id, name, price_cents FROM products WHERE id = $1';
        const result = await this.pool.query(query, [productId]);

        if (result.rows.length === 0) {
          // Cache Penetration Defense: 60-second Null Object
          await this.redis.setEx(key, 60, 'NULL_OBJECT');
          return null;
        }

        const product = result.rows[0];

        // TTL Jitter: 1800s +/- 120s
        const jitter = Math.floor(Math.random() * 240) - 120;
        await this.redis.setEx(key, 1800 + jitter, JSON.stringify(product));

        return product;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
    return promise;
  }
}
```

---

### Python: FastAPI Cache-Aside with Null Caching & Random Jitter

```python
import json
import random
from typing import Optional
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import asyncpg
import redis.asyncio as aioredis

app = FastAPI(title="Resilient Caching Engine")
db_pool: asyncpg.Pool = None
redis_client: aioredis.Redis = None

@app.on_event("startup")
async def startup():
    global db_pool, redis_client
    db_pool = await asyncpg.create_pool("postgresql://postgres:pass@localhost:5432/app_db")
    redis_client = aioredis.from_url("redis://localhost:6379", decode_responses=True)

class ProductOut(BaseModel):
    id: int
    name: str
    price_cents: int

@app.get("/v1/products/{product_id}", response_model=ProductOut)
async def get_product(product_id: int):
    cache_key = f"prod:{product_id}"

    # 1. Read from Redis
    val = await redis_client.get(cache_key)
    if val:
        if val == "__NULL__":
            raise HTTPException(status_code=404, detail="Product not found")
        return json.loads(val)

    # 2. Database Fallback
    async with db_pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT id, name, price_cents FROM products WHERE id = $1",
            product_id
        )

        if not row:
            # Cache Penetration Defense: 60s TTL for missing objects
            await redis_client.setex(cache_key, 60, "__NULL__")
            raise HTTPException(status_code=404, detail="Product not found")

        data = dict(row)

        # Cache Avalanche Defense: Jittered TTL (3600s +/- 300s)
        jitter = random.randint(-300, 300)
        await redis_client.setex(cache_key, 3600 + jitter, json.dumps(data))

        return data
```

---

## 5. Practical Hands-On Verification Matrix

### Step 1: Initial Read (Cache Miss -> DB Lookup)
```bash
curl.exe -i http://localhost:8000/v1/products/101
```
**Expected Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id":101,"name":"Mechanical Keyboard","price_cents":14900}
```

### Step 2: Repeat Query (Sub-Millisecond Cache Hit)
```bash
curl.exe -i http://localhost:8000/v1/products/101
```
**Expected Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json
```

### Step 3: Query Missing Record (Null Object Caching Defense)
```bash
curl.exe -i http://localhost:8000/v1/products/9999999
```
**Expected Response:**
```http
HTTP/1.1 404 Not Found
```

---

## 6. Operational Verification Quizzes

<details>
<summary><b>Checkpoint 1: Why Singleflight is Crucial for High-Traffic Homepages</b></summary>

**Scenario:** The homepage recommendation banner key `home:banner` expires at 12:00:00. The site receives 10,000 requests per second. Without singleflight, what happens to the database?

**Correct Analysis:** A Classic Cache Stampede. Within the 50ms window before the first worker thread completes the database query and writes the result back to Redis, all 500 concurrent requests arriving during those 50ms see a cache miss. All 500 threads fire identical heavy SQL queries simultaneously, saturating database connections. **Singleflight (or mutex locking)** ensures only 1 thread executes the DB query; the other 499 threads wait and share the single result.
</details>

<details>
<summary><b>Checkpoint 2: Cache Penetration via Distributed Botnet Attacks</b></summary>

**Scenario:** A botnet scans an e-commerce API querying random UUIDs: `/v1/products/<random_uuid>`. The application checks Redis, misses, queries PostgreSQL, misses, and returns 404 without caching. The database crashes under 100% CPU. Why?

**Correct Analysis:** Cache Penetration. Because the queried keys never exist in the database, the cache is never populated. 100% of the botnet requests punch straight through the cache and hit the relational database. Mitigate this by: (1) **Caching Null Objects (`__NULL__`)** with a short TTL (e.g. 60 seconds), or (2) Checking a probabilistic **Bloom Filter** upfront; if the Bloom filter says the ID does not exist, reject immediately with 404 without querying Redis or the database.
</details>

<details>
<summary><b>Checkpoint 3: The Danger of Caching Sensitive User Data Under Shared Keys</b></summary>

**Scenario:** A developer caches the user profile endpoint with key `cache:profile`. When User Alice views her profile, the server sets `cache:profile = alice_json`. When User Bob loads his profile a second later, he sees Alice's full address and credit card number. What bug occurred?

**Correct Analysis:** Key Collision / Unscoped Cache Namespacing. Cache keys must always be explicitly scoped to the unique subject or tenant identifier: `user:profile:<user_id>`. Furthermore, public CDNs and shared reverse proxies must never cache HTTP responses containing private `Set-Cookie` or `Authorization` headers unless `Cache-Control: private` is strictly configured.
</details>

---

> [!cheatsheet] Caching Fundamentals — Master Cheat Sheet
> ### 1. Hardware Latency Hierarchy
> - **L1 CPU Cache:** ~1 ns | **Main RAM:** ~100 ns | **NVMe SSD:** ~0.1 ms | **Redis (LAN):** ~0.5 ms | **PostgreSQL Query:** ~10 ms | **Cross-Continent RTT:** ~150 ms.
>
> ### 2. Three Classic Failure Modes & Defenses
> - **Cache Stampede (Hot-Key Expiration):** Coalesce concurrent misses with `singleflight` / in-flight promise map or mutex lock.
> - **Cache Penetration (Non-Existent Keys):** Cache `NULL_OBJECT` / `__NULL__` with short TTL (e.g., 60s) or front with a Bloom filter.
> - **Cache Avalanche (Synchronized Expiry):** Add random jitter (`base_ttl + rand(-jitter, +jitter)`) to every TTL.
>
> ### 3. Production Safety Checklist
> - [ ] Scope every cache key to its subject/tenant (`user:prof:<id>`, never shared `cache:profile`)
> - [ ] Add +/- 10–15% random jitter to all batch-populated or long-lived TTLs
> - [ ] Coalesce concurrent misses on hot keys with `singleflight` before hitting the DB
> - [ ] Cache negative lookups (`404` / `ErrNoRows`) with a short TTL or Bloom filter

---

## Interview questions

> [!interview]
> **What is the difference between a Cache Stampede, Cache Penetration, and a Cache Avalanche?**  
> A **Cache Stampede** happens when one popular hot key expires and thousands of concurrent requests miss and hit the DB simultaneously; defend with `singleflight` / mutex locking. **Cache Penetration** happens when requests query keys that do not exist in the DB (e.g., `id = -9999`), so the cache is never populated; defend with short-TTL null-object caching or a Bloom filter. A **Cache Avalanche** happens when millions of keys expire at the exact same timestamp (or a cache cluster goes down), dropping hit rate to 0%; defend with randomized TTL jitter and high-availability replicas.

> [!interview]
> **How does Go's `singleflight.Group` (or in-flight promise coalescing in Node.js) stop a thundering herd?**  
> When 500 concurrent requests miss Redis for `user:prof:42` within the same 50 ms window, `singleflight.Do("user:prof:42", fn)` allows only the first goroutine to execute `fn` (the SQL query + Redis `SET`). The other 499 callers block on the same in-flight call and receive the shared result once it completes, reducing 500 DB queries to 1.

> [!interview]
> **Why must you add random jitter to cache TTLs even when your cache cluster has plenty of memory?**  
> Memory capacity does not prevent synchronized expiration. If an overnight ETL job warms 4 million keys with an identical `EX 86400`, all 4 million keys expire at the exact same second the next night, causing a sudden 100% miss storm that saturates database CPU and connection pools. Adding `rand(-10%, +10%)` to each TTL flattens the reload curve.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Caching Fundamentals Quiz](/practice/quiz/backend-cache-fundamentals/).

<details>
<summary><strong>1. Why is a cache never treated as the source of truth?</strong></summary>

Because caches live in volatile memory and may evict keys under memory pressure, restart, or expire entries at any time; the primary database must always be able to reconstruct any missing key without data loss.
</details>

<details>
<summary><strong>2. Roughly how much slower is a 10 ms PostgreSQL query than a 0.5 ms LAN Redis lookup?</strong></summary>

About **20x slower** (and 100,000x slower than a 100 ns local RAM access), which is why shifting hot reads to Redis or in-process memory dramatically lowers p99 latency.
</details>

<details>
<summary><strong>3. A hot homepage key expires at noon and 500 requests arrive in the next 50 ms. What failure mode occurs without coalescing?</strong></summary>

A **Cache Stampede (Thundering Herd)**: all 500 requests see a cache miss and fire identical heavy queries at the database simultaneously.
</details>

<details>
<summary><strong>4. How does caching a sentinel value like <code>__NULL__</code> for 60 seconds defend against Cache Penetration?</strong></summary>

Repeated requests for a non-existent ID hit the cached sentinel in Redis and return `404` immediately instead of punching through to PostgreSQL on every request.
</details>

<details>
<summary><strong>5. Why did a midnight ETL job setting <code>EX 86400</code> on 4 million keys cause an outage 24 hours later?</strong></summary>

All 4 million keys expired at the exact same second (**Cache Avalanche**), dropping the cache hit ratio from >99% to 0% instantaneously and overwhelming the database.
</details>

<details>
<summary><strong>6. What bug occurs if you cache a user's private profile under the key <code>cache:profile</code> instead of <code>user:profile:&lt;user_id&gt;</code>?</strong></summary>

**Key collision / cross-tenant data leak**: subsequent users hitting the endpoint receive the first user's cached profile.
</details>

---

## Further Reading & Sources

- [Redis Official Documentation: Caching Patterns](https://redis.io/docs/manual/client-side-caching/)
- [Martin Fowler: Two Hard Things in Computer Science](https://martinfowler.com/bliki/TwoHardThings.html)
- [Singleflight Package in Go (Golang.org/x/sync/singleflight)](https://pkg.go.dev/golang.org/x/sync/singleflight)

---

## Next Steps

Advance to the next module:
[../01-caching-strategies/README.md](../01-caching-strategies/README.md)
Explore caching patterns: Cache-Aside (Lazy Loading), Read-Through, Write-Through, Write-Behind (Write-Back), and their consistency trade-offs.
