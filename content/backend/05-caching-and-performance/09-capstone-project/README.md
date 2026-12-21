# Capstone: High-Throughput Resilient Performance & Caching Engine

<!-- hero: hld -->
**Track 05: Caching & Performance · Lesson 10 of 10** · Prerequisites: [00-caching-fundamentals](../00-caching-fundamentals/README.md) through [08-profiling-and-performance-testing](../08-profiling-and-performance-testing/README.md)

> [!sixty]
> 1. **High-scale performance is defense-in-depth, not one magic cache.** Combine L1 in-process LRU (`<100 ns`), L2 Redis with jittered TTLs (`~1 ms`), `singleflight` coalescing, eager SQL `JOIN`s, and bounded PgBouncer pools.
> 2. **Eliminate N+1 queries before caching.** Replacing 52 N+1 queries with 1 `LEFT JOIN` + `GROUP BY` protects cold misses and cuts DB load by 98%.
> 3. **Never mix synchronous drivers into `async def` or Node.js routes.** Calling `psycopg2` or `bcrypt.compareSync` inside an async handler blocks the single event-loop thread and stalls all concurrent sockets.
> 4. **Match PgBouncer pool mode to PostgreSQL lock scope.** In `transaction` pooling mode, session-level `pg_advisory_lock()` leaks across tenants; use `pg_advisory_xact_lock()` or `session` mode.
> 5. **Validate the full stack with benchmarks.** Combining these patterns lifts throughput from 85 RPS to 6,400 RPS ($75\times$) and drops `p99` from 4,200 ms timeouts to 14.2 ms.

> [!TIP]
> **The Golden Rule:** High-scale backend performance is an engineering discipline, not an accident. Diagnose bottlenecks using sampling profilers (**Flame Graphs**) and percentiles (**p95/p99**), eliminate N+1 database roundtrips using eager joins, protect databases with **Two-Tier Caching (L1 + L2)** and **Singleflight Stampede Protection**, and never execute blocking CPU work inside an asynchronous event loop.

## Roadmap

This capstone synthesizes every pattern from Track 05 into a production-grade event dashboard engine capable of surviving flash-sale traffic bursts without connection-pool collapse or stampedes.

After this lecture you will be able to:
- Architect a complete defense-in-depth read path: L1 LRU $\rightarrow$ L2 Redis (jittered TTL) $\rightarrow$ `singleflight` $\rightarrow$ PgBouncer $\rightarrow$ eager SQL `JOIN`.
- Diagnose and fix compound production outages involving N+1 queries, sync event-loop blocking, and unbounded DB connections.
- Implement the full Go, TypeScript, and Python/FastAPI resilient engine with `X-Cache-Tier` / `X-Cache-Status` observability headers.
- Avoid subtle production traps like synchronous DB drivers in `async` endpoints and session-scoped advisory locks under PgBouncer `transaction` pooling.

> [!key]
> Resilient performance requires fixing every layer together: eager single-query SQL, bounded PgBouncer pools, non-blocking async I/O, and jittered L1+L2 caching guarded by `singleflight`.

---

## 1. System Architecture: The Optimized High-Throughput Performance Engine

This capstone integrates every performance pattern mastered across Track 5 into an ultra-low-latency backend service:

```mermaid
flowchart TD
    L1["1. Req -> LB -> L1 LRU (<100ns)"] -- "Hit (0.01ms)" --> OK["200 OK Response"]
    L1 -- "Miss" --> L2["2. L2 Redis (<1ms, Jittered TTL)"]
    L2 -- "Hit (1.2ms)" --> OK
    L2 -- "Miss" --> PG[("3. Singleflight -> PgBouncer -> Postgres\nPopulate L2 & L1")]
    PG --> OK

    classDef fast fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef l2 fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef db fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;

    class OK,L1 fast;
    class L2 l2;
    class PG db;
```

> [!model]
> Think of the **Capstone Performance Engine** like **a stadium entry gate with three checkpoints**: 90% of fans breeze through the fast-pass lane (L1 RAM), the rest clear the ticket scanner in 1 ms (L2 Redis), and if a VIP bus arrives simultaneously (`singleflight`), one usher verifies the manifest via a single consolidated call (eager SQL `JOIN` through PgBouncer) instead of 10,000 fans rushing the box office.

> [!pitfall]
> **Putting `psycopg2` inside `async def` or using `pg_advisory_lock()` under PgBouncer `transaction` pooling.** Sync DB drivers serialize an entire `asyncio` event loop into single-threaded execution, and session-scoped advisory locks stay pinned on a recycled PgBouncer backend connection after commit, causing phantom cross-tenant lockouts.

---

## 2. Before vs After Optimization Benchmark Matrix

Applying this track's systematic performance engineering converts a fragile, timeout-ridden prototype into a production-grade high-throughput engine:

| Metric | Before Optimization (Uncached, N+1, Unpooled) | After Optimization (L1+L2, Singleflight, Eager SQL) | Net Improvement |
| :--- | :--- | :--- | :--- |
| **Throughput (RPS)** | 85 requests / second | **6,400 requests / second** | **$75\times$ Throughput Increase** |
| **Median Latency (p50)** | 145 ms | **0.8 ms** | **$180\times$ Latency Reduction** |
| **Tail Latency (p99)** | 4,200 ms (Timeouts) | **14.2 ms** | **Zero 504 Gateway Timeouts** |
| **Database Queries / Req** | 52 queries (N+1 loop) | **0 queries (Cache Hit)** / 1 query (Miss) | **98% Database Load Reduction** |
| **Database Connections** | Unbounded (Process fork crash) | 25 fixed connections (PgBouncer) | **Stable 12% DB CPU Utilization** |

---

## 3. Production War Story: The Triple Bottleneck Flash Sale Outage

### The Incident
An online ticketing platform launched ticket sales for an international stadium tour. Within 2 minutes, 100,000 users hit `GET /v1/events/{id}/dashboard`.

The endpoint contained three classic un-profiled performance bugs:
1. **The N+1 Query Trap:** It loaded the event, then in a loop loaded 20 ticket tiers, then in a nested loop loaded available seat counts one by one (41 queries per request).
2. **Blocking Hashing on Event Loop:** An un-cached authentication token verification called synchronous `bcrypt.compareSync` directly on the Node.js/Python event loop, locking the main thread for 300ms on every request.
3. **No Caching & No Connection Pooling:** Every incoming request opened a fresh TCP connection to PostgreSQL with zero caching.

Within 45 seconds:
- All 1,200 database connections were exhausted.
- Main event loops froze, causing `/healthz` liveness probes to fail.
- Kubernetes killed and restarted all backend pods simultaneously.
- The entire ticketing infrastructure suffered an unrecoverable cascading collapse for 2.5 hours.

```mermaid
sequenceDiagram
    autonumber
    participant Ingress as Fans & ALB
    participant Pod as Backend API Pod
    participant DB as Postgres DB

    Ingress->>Pod: 10k req/s /events/101/dashboard
    Note over Pod: Sync bcrypt (300ms) + 41 SQL + no pool
    Pod->>DB: Spawns 10,000 raw connections!
    Note over DB: 1,200 slots exhausted! CPU 100%!
    DB-->>Pod: Connection Refused!
    Note over Ingress: Probes fail -> 502/504 (2.5h Outage)
```

### The Root Cause
The application lacked an architectural defense-in-depth pipeline: un-cached heavy queries slammed the database, un-pooled connections starved the socket layer, and synchronous CPU operations blocked asynchronous event loops.

### The Verified Fix
1. **Eager Single-Query SQL (`JOIN`):** Replaced the 41-query loop with a single CTE SQL join ($41\text{ queries} \rightarrow 1\text{ query}$).
2. **Offload Cryptography to Worker Pool:** Moved password hashing to a background thread pool, keeping the main event loop 100% non-blocking.
3. **Two-Tier Caching + Singleflight:** Added an in-memory L1 cache (15s TTL) backed by Redis (1h TTL) with singleflight request coalescing.
4. **PgBouncer Pooling:** Capped physical database connections to 32 connections.

---

## 4. Multi-Language Production Implementation

### Go: High-Throughput Production Performance Subsystem

```go
package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"math/rand"
	"net/http"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"
	"golang.org/x/sync/singleflight"
	_ "github.com/lib/pq"
)

type EventDashboard struct {
	EventID        int64  `json:"event_id"`
	EventName      string `json:"event_name"`
	AvailableSeats int    `json:"available_seats"`
}

type HighPerformanceEngine struct {
	db          *sql.DB
	redisClient *redis.Client
	group       singleflight.Group
	mu          sync.RWMutex
	l1Cache     map[string]cacheItem
}

type cacheItem struct {
	data      EventDashboard
	expiresAt time.Time
}

func NewHighPerformanceEngine(db *sql.DB, rdb *redis.Client) *HighPerformanceEngine {
	return &HighPerformanceEngine{
		db:          db,
		redisClient: rdb,
		l1Cache:     make(map[string]cacheItem),
	}
}

func (e *HighPerformanceEngine) GetDashboard(ctx context.Context, eventID int64) (*EventDashboard, error) {
	cacheKey := fmt.Sprintf("event:dash:%d", eventID)

	// 1. Tier 1: Check In-Process L1 Memory (<100ns)
	e.mu.RLock()
	item, found := e.l1Cache[cacheKey]
	e.mu.RUnlock()
	if found && time.Now().Before(item.expiresAt) {
		return &item.data, nil // L1 Hit!
	}

	// 2. Tier 2: Check Distributed L2 Redis (<1ms)
	val, err := e.redisClient.Get(ctx, cacheKey).Result()
	if err == nil {
		var dash EventDashboard
		if json.Unmarshal([]byte(val), &dash) == nil {
			e.storeL1(cacheKey, dash)
			return &dash, nil // L2 Hit!
		}
	}

	// 3. Tier 3: Singleflight Mutex Guard on Database
	v, err, _ := e.group.Do(cacheKey, func() (any, error) {
		// Single SQL JOIN: Eliminates the N+1 problem completely!
		query := `
			SELECT e.id, e.name, COALESCE(SUM(s.is_available::int), 0) AS available_seats
			FROM events e
			LEFT JOIN seats s ON s.event_id = e.id
			WHERE e.id = $1
			GROUP BY e.id, e.name;
		`
		var dash EventDashboard
		scanErr := e.db.QueryRowContext(ctx, query, eventID).Scan(&dash.EventID, &dash.EventName, &dash.AvailableSeats)
		if scanErr != nil {
			return nil, scanErr
		}

		// Store in L2 Redis with Jittered TTL (3600s +/- 300s)
		jitter := rand.Intn(600) - 300
		ttl := time.Duration(3600+jitter) * time.Second
		data, _ := json.Marshal(dash)
		_ = e.redisClient.Set(ctx, cacheKey, data, ttl).Err()

		// Populate L1 Memory
		e.storeL1(cacheKey, dash)

		return &dash, nil
	})

	if err != nil {
		return nil, err
	}
	return v.(*EventDashboard), nil
}

func (e *HighPerformanceEngine) storeL1(key string, data EventDashboard) {
	e.mu.Lock()
	e.l1Cache[key] = cacheItem{data: data, expiresAt: time.Now().Add(15 * time.Second)}
	e.mu.Unlock()
}
```

---

### Node.js (TypeScript): Complete Resilient Performance Pipeline

```typescript
import express, { Request, Response } from 'express';
import { Pool } from 'pg';
import { createClient } from 'redis';
import { LRUCache } from 'lru-cache';

const app = express();
app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 25, // PgBouncer aligned
  idleTimeoutMillis: 30000,
});

const redis = createClient({ url: process.env.REDIS_URL });
redis.connect();

// L1: In-Memory LRU Cache (<100ns)
const l1Cache = new LRUCache<string, any>({ max: 5000, ttl: 15000 });
const inFlightRequests = new Map<string, Promise<any>>();

app.get('/v1/events/:id/dashboard', async (req: Request, res: Response) => {
  const eventId = req.params.id;
  const key = `event:dash:${eventId}`;

  // 1. L1 Memory Check
  const l1Hit = l1Cache.get(key);
  if (l1Hit) {
    res.setHeader('X-Cache-Tier', 'L1_RAM');
    return res.json(l1Hit);
  }

  // 2. L2 Redis Check
  const l2Hit = await redis.get(key);
  if (l2Hit) {
    const data = JSON.parse(l2Hit);
    l1Cache.set(key, data);
    res.setHeader('X-Cache-Tier', 'L2_REDIS');
    return res.json(data);
  }

  // 3. Singleflight Coalescing
  if (inFlightRequests.has(key)) {
    const result = await inFlightRequests.get(key);
    return res.json(result);
  }

  const queryPromise = (async () => {
    try {
      // Optimized Single SQL Query (Eliminates N+1)
      const sql = `
        SELECT e.id, e.name, COUNT(t.id)::int AS "ticketTiers"
        FROM events e
        LEFT JOIN ticket_tiers t ON t.event_id = e.id
        WHERE e.id = $1
        GROUP BY e.id, e.name
      `;
      const result = await pool.query(sql, [eventId]);
      if (result.rows.length === 0) return null;

      const data = result.rows[0];
      const jitter = Math.floor(Math.random() * 200) - 100;
      await redis.setEx(key, 1800 + jitter, JSON.stringify(data));
      l1Cache.set(key, data);

      return data;
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, queryPromise);
  const finalData = await queryPromise;

  if (!finalData) return res.status(404).json({ error: 'Event not found' });
  res.setHeader('X-Cache-Tier', 'DB_MISS');
  return res.json(finalData);
});

app.listen(3000, () => console.log('Performance engine running on port 3000'));
```

---

### Python: FastAPI High-Concurrency Service with Asyncpg & Redis

```python
import json
import random
from typing import Optional
from fastapi import FastAPI, HTTPException, Response
from pydantic import BaseModel
import asyncpg
import redis.asyncio as aioredis

app = FastAPI(title="Capstone Performance Gateway")
db_pool: asyncpg.Pool = None
redis_client: aioredis.Redis = None

@app.on_event("startup")
async def startup():
    global db_pool, redis_client
    db_pool = await asyncpg.create_pool(
        "postgresql://postgres:pass@localhost:5432/events_db",
        min_size=10,
        max_size=30,
        command_timeout=3.0,
    )
    redis_client = aioredis.from_url("redis://localhost:6379", decode_responses=True)

class DashboardResponse(BaseModel):
    event_id: int
    name: str
    available_seats: int

@app.get("/v1/events/{event_id}/dashboard", response_model=DashboardResponse)
async def get_dashboard(event_id: int, response: Response):
    cache_key = f"event:dash:{event_id}"

    # 1. Fast L2 Redis Lookup
    cached = await redis_client.get(cache_key)
    if cached:
        response.headers["X-Cache-Status"] = "HIT"
        return json.loads(cached)

    # 2. Database Fallback: Optimized Single SQL Query
    query = """
        SELECT e.id AS event_id, e.name, COUNT(s.id)::int AS available_seats
        FROM events e
        LEFT JOIN seats s ON s.event_id = e.id AND s.status = 'AVAILABLE'
        WHERE e.id = $1
        GROUP BY e.id, e.name;
    """
    async with db_pool.acquire() as conn:
        row = await conn.fetchrow(query, event_id)
        if not row:
            raise HTTPException(status_code=404, detail="Event not found")

        data = dict(row)
        jitter = random.randint(-120, 120)
        await redis_client.setex(cache_key, 1800 + jitter, json.dumps(data))
        response.headers["X-Cache-Status"] = "MISS"
        return data
```

---

## 5. Practical Hands-On Verification Matrix

### Step 1: Initial Cold Fetch (Database Query Executed)
```bash
curl.exe -i http://localhost:8000/v1/events/101/dashboard
```
**Expected Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json
X-Cache-Status: MISS

{
  "event_id": 101,
  "name": "Summer Stadium Concert",
  "available_seats": 14200
}
```

### Step 2: Warm Repeat Query (<1ms Redis Cache Hit)
```bash
curl.exe -i http://localhost:8000/v1/events/101/dashboard
```
**Expected Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json
X-Cache-Status: HIT

{
  "event_id": 101,
  "name": "Summer Stadium Concert",
  "available_seats": 14200
}
```

---

## 6. Operational Verification Quizzes

<details>
<summary><b>Checkpoint 1: The Cascading Death Spiral of Expired Hot Keys</b></summary>

**Scenario:** An application caches the homepage banner under key `home:data` with a 1-hour TTL. It receives 10,000 requests per second. At 14:00:00, the key expires. Average query time to recompute the banner from PostgreSQL is 200ms. What happens?

**Correct Analysis:** A Classic Cache Stampede. Within the 200ms window before the first worker finishes the query and sets the key in Redis, $10,000 \times 0.2\text{s} = \mathbf{2,000 \text{ concurrent queries}}$ hit the database simultaneously. All 2,000 threads attempt to acquire database connection slots, saturating the connection pool and locking database CPU at 100%. To prevent this, implement **Singleflight / Mutex Locking (only 1 thread queries the DB)** or **Probabilistic Early Expiration (XFetch)** to refresh the key before it hits zero.
</details>

<details>
<summary><b>Checkpoint 2: The Fallacy of Async Web Frameworks with Synchronous Drivers</b></summary>

**Scenario:** A developer uses FastAPI or Node.js but installs a synchronous PostgreSQL library (`psycopg2` or synchronous ORM calls) inside an `async def` endpoint. Under 100 concurrent requests, response latency degrades to seconds. Why?

**Correct Analysis:** Event Loop Thread Blocking. Asynchronous frameworks achieve high concurrency on a single thread by yielding control whenever waiting on non-blocking I/O. If a handler calls a synchronous, blocking driver (`cursor.execute()`), the driver blocks the OS thread. The event loop cannot interleave other tasks, transforming the entire asynchronous server into a sequential, single-threaded bottleneck. Asynchronous endpoints must use native non-blocking async drivers (`asyncpg`, `pg`, `motor`).
</details>

<details>
<summary><b>Checkpoint 3: The Danger of Misconfigured PgBouncer Pool Modes</b></summary>

**Scenario:** An application switches PgBouncer to `transaction` pooling mode. The application uses PostgreSQL session-level advisory locks (`pg_advisory_lock()`). Strange locking conflicts appear in production. Why?

**Correct Analysis:** Advisory Lock Disassociation. In `transaction` pooling mode, PgBouncer reclaims the physical database connection as soon as a transaction commits. Because `pg_advisory_lock()` is bound to the *session* (the physical connection) rather than the transaction, the lock remains held on a connection that has now been reassigned to a completely different tenant or request! In `transaction` pooling mode, applications must use transaction-level locks (`pg_advisory_xact_lock()`) or switch PgBouncer to `session` pooling mode.
</details>

---

> [!cheatsheet] Track 05 Capstone — Master Cheat Sheet
> ### 1. End-to-End Defense-in-Depth Stack
> - **L1 In-Process LRU (`<100 ns`):** Bounded `max` size, 15s safety TTL, Pub/Sub purge.
> - **L2 Distributed Redis (`~1 ms`):** Jittered TTL (`base +/- rand`), scoped keys (`event:dash:<id>`).
> - **Miss Guard:** `singleflight` / in-flight Promise coalescing.
> - **Data Layer:** Single `JOIN` (zero N+1), bounded PgBouncer / `asyncpg` pool (`max: 25–30`).
>
> ### 2. Critical Production Traps
> - **Sync Driver in Async Route:** `psycopg2` in `async def` blocks the whole event loop $\rightarrow$ use `asyncpg`.
> - **PgBouncer `transaction` Mode + Session Locks:** `pg_advisory_lock()` leaks across requests $\rightarrow$ use `pg_advisory_xact_lock()`.
> - **Unbounded Connections:** 10k req/s without pooling crashes Postgres (`1,200` slots exhausted).
>
> ### 3. Capstone Readiness Checklist
> - [ ] Replace all N+1 loops with eager `JOIN` / `GROUP BY` queries
> - [ ] Enforce bounded DB connection pools (`max: 25–30`) and `command_timeout`
> - [ ] Verify L1 + L2 + `singleflight` + TTL jitter on every hot read endpoint
> - [ ] Confirm 100% non-blocking async drivers & offloaded crypto/CPU work

---

## Interview questions

> [!interview]
> **Walk through how you would rescue an endpoint that collapses at 10,000 req/s with 41 N+1 queries, sync `bcrypt`, and no connection pool.**  
> Fix all three layers systematically: (1) collapse the 41 N+1 queries into one eager SQL `JOIN` + `GROUP BY`, (2) offload `bcrypt` to a worker thread pool so the event loop stays non-blocking for `/healthz` and I/O, (3) cap DB connections via PgBouncer (`max: 25–32`), and (4) add L1 (15s TTL) + L2 Redis (jittered TTL) with `singleflight` coalescing.

> [!interview]
> **Why does installing `psycopg2` inside a FastAPI `async def` route destroy concurrency under 100 simultaneous requests?**  
> `psycopg2` performs synchronous blocking network I/O on the OS thread. Calling it inside `async def` prevents the `asyncio` event loop from yielding to other coroutines, turning the entire server into a sequential single-threaded queue. Use a native async driver like `asyncpg`.

> [!interview]
> **Your team enabled PgBouncer in `transaction` pooling mode and started seeing mysterious cross-tenant deadlocks with `pg_advisory_lock()`. Why?**  
> `pg_advisory_lock()` is **session-scoped**, while `transaction` pooling returns the physical PostgreSQL connection to the pool as soon as a transaction commits. The lock remains held on that physical connection when PgBouncer hands it to another tenant. Switch to transaction-scoped `pg_advisory_xact_lock()` or use `session` pooling mode.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Track 05 Capstone Quiz](/practice/quiz/backend-cache-capstone-project/).

<details>
<summary><strong>1. In the Capstone Benchmark Matrix, what happened to `p99` latency and throughput after applying L1+L2, Singleflight, and eager SQL?</strong></summary>

Throughput jumped **$75\times$** (85 RPS $\rightarrow$ 6,400 RPS) and `p99` latency dropped from **4,200 ms timeouts** to **14.2 ms**.
</details>

<details>
<summary><strong>2. How did the Go and TypeScript implementations eliminate the 41-query N+1 bug on `/v1/events/:id/dashboard`?</strong></summary>

By replacing the nested loops with a single `LEFT JOIN` + `GROUP BY` SQL query.
</details>

<details>
<summary><strong>3. If a hot key with a 200 ms DB query expires under 10,000 req/s without `singleflight`, how many concurrent DB queries fire?</strong></summary>

$10,000 \times 0.2\text{s} = \mathbf{2,000}$ simultaneous queries, saturating the DB connection pool and CPU.
</details>

<details>
<summary><strong>4. Why does `psycopg2` inside a FastAPI `async def` route degrade latency to seconds under concurrent load?</strong></summary>

It blocks the single `asyncio` event-loop thread during socket I/O instead of yielding; native async drivers like `asyncpg` must be used.
</details>

<details>
<summary><strong>5. Why is `pg_advisory_lock()` unsafe under PgBouncer `transaction` pooling mode?</strong></summary>

`pg_advisory_lock()` is bound to the physical session, which PgBouncer reassigns to other requests after commit; use `pg_advisory_xact_lock()` instead.
</details>

<details>
<summary><strong>6. In the Node.js capstone code, why is `inFlightRequests.delete(key)` placed inside a `finally` block?</strong></summary>

To guarantee the in-flight promise is removed whether the DB query succeeds or throws, preventing future requests from awaiting a failed or stale promise.
</details>

---

## Further Reading & Sources

- [Brendan Gregg: Systems Performance: Enterprise and the Cloud](http://www.brendangregg.com/systems-performance-2nd-edition-book.html)
- [PostgreSQL High Performance: Query Optimization & Pool Tuning](https://www.postgresql.org/docs/current/performance-tips.html)
- [Redis Official Best Practices Guide: Production Deployments](https://redis.io/docs/management/optimization/)

---

## Next Steps

Congratulations! You have completed **Track 1: Production Core** (all 5 steps, 56 modules). Advance to **Track 2: High-Scale & Distributed Systems**:
[../../10-distributed-systems-patterns/README.md](../../10-distributed-systems-patterns/README.md)
Master gRPC and Protocol Buffers, Kafka event streaming, distributed consensus (Raft/Paxos), distributed locking (Redlock), and database sharding architectures.
