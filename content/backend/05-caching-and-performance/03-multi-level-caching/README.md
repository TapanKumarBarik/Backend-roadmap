# Multi-Level Caching: L1 In-Process, L2 Redis & Coherence Protocols

<!-- hero: hld -->
**Track 05: Caching & Performance · Lesson 4 of 10** · Prerequisites: [02-cache-eviction-and-invalidation](../02-cache-eviction-and-invalidation/README.md)

> [!sixty]
> 1. **Stacking L1 in-process RAM in front of L2 Redis eliminates network hops for hot keys.** L1 hits return in `<100 ns` without touching the network, while L2 Redis serves shared misses in `~1 ms`.
> 2. **Cumulative hit ratios compound multiplicatively.** An 80% L1 hit rate plus a 90% L2 hit rate on the remaining 20% yields a 98% total hit rate, sending only 2% of traffic to PostgreSQL.
> 3. **L1 caches introduce distributed cache coherence.** Updating L2 Redis does not purge Pod B's local RAM; mutators must broadcast invalidations via **Redis Pub/Sub** or **RESP3 Client-Side Tracking**.
> 4. **Always bound L1 with both max capacity and a short TTL.** Unbounded in-process maps leak memory until OOM kill, and Pub/Sub is fire-and-forget—a 5–15 second L1 TTL caps staleness if a pod misses a broadcast.
> 5. **Stale L1 on a subset of pods creates erratic A/B oscillation.** Users hitting Pod 4 see old feature flags while users hitting Pod 7 see new ones until all L1s are coherently purged.

> [!TIP]
> **The Golden Rule:** Multi-level caching (L1 In-Process + L2 Redis) delivers sub-microsecond reads, but introduces the distributed cache coherence problem. When mutating data, never update L2 alone: you must broadcast an invalidation message across all application instances using **Redis Pub/Sub** or **Redis Client-Side Caching (RESP3 Tracking)** to purge stale local L1 caches simultaneously.

## Roadmap

Adding an in-process L1 cache can slash p99 latency and cut Redis network bandwidth by 80%—or cause phantom feature-flag bugs where half your Kubernetes pods serve stale state for an hour.

After this lecture you will be able to:
- Design a two-tier L1 (in-process LRU) + L2 (Redis) read/write path and compute cumulative hit ratios.
- Implement distributed L1 coherence using Redis Pub/Sub invalidation broadcasts in Go and TypeScript.
- Bound L1 caches with `max` item limits and short safety TTLs (5–15 s) to prevent OOM kills and missed Pub/Sub messages.
- Diagnose split-brain / oscillating responses across Kubernetes pods caused by unpurged local L1 caches.

> [!key]
> Every L1 in-process cache needs three guardrails: bounded LRU capacity, a Pub/Sub (or RESP3) invalidation bus, and a short 5–15 s safety TTL as an upper bound on staleness.

---

## 1. Visual Mental Model: The Hierarchical Multi-Level Architecture

Stacking an in-process L1 cache in front of a shared L2 Redis cluster eliminates network overhead for your hottest keys while maintaining centralized scale:

```mermaid
flowchart TD
    CheckL1["1. Client -> L1 LRU (<100ns)"] -- "HIT (0.001ms)" --> ReturnFast["Return Response"]
    CheckL1 -- "MISS" --> CheckL2["2. L2 Redis (<1.5ms)"]
    CheckL2 -- "HIT (1.2ms)" --> ReturnFast
    CheckL2 -- "MISS" --> QueryDB[("3. Postgres (15-50ms)\nPopulate L2 (1h) & L1 (30s)")]
    QueryDB --> ReturnFast

    classDef l1 fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef l2 fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef db fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;

    class CheckL1,ReturnFast l1;
    class CheckL2 l2;
    class QueryDB db;
```

> [!model]
> Think of **L1 + L2 caching** like **a sticky note on your monitor (L1) backed by a shared team whiteboard (L2)**: reading your sticky note takes zero walk across the room, but if a teammate updates the whiteboard and forgets to shout "wipe your sticky note!" (Pub/Sub), you'll keep acting on outdated numbers.

> [!pitfall]
> **Unbounded L1 dictionaries and long L1 TTLs without Pub/Sub.** Using a raw `dict` / `map` without a max-size LRU evicts nothing and triggers container OOM kills, while a 1-hour L1 TTL without Pub/Sub broadcasts leaves pods serving inconsistent feature flags whenever a network blip drops a message.

---

## 2. Multi-Level Cache Invalidation & Coherence Protocol

When Pod A handles a write, Pod B's local in-memory L1 cache does not know the data has changed unless notified via a pub/sub invalidation bus:

```mermaid
sequenceDiagram
    autonumber
    participant PodA as API Pod A (Mutator)
    participant Redis as Redis L2 & Pub/Sub
    participant PodB as API Pod B (Reader)

    Note over PodA: POST /banner -> UPDATE Postgres
    PodA->>Redis: DEL config:banner
    PodA->>Redis: PUBLISH cache:invalidate
    Redis-->>PodB: Push "config:banner"
    Note over PodB: Purge L1 -> Next GET misses L1
    PodB->>Redis: GET config:banner -> MISS
    Note over PodB: Read fresh state from Postgres
```

---

## 3. Production War Story: The Phantom Pod Feature Flag Desynchronization

### The Incident
A SaaS platform rolled out a new enterprise checkout flow behind a feature flag: `flags:new_checkout`. To optimize performance, developers implemented an in-memory L1 cache using an in-process dictionary (`cachetools.LRUCache`) with a 1-hour expiration.

During deployment, a critical payment calculation bug was discovered. An engineer opened the administrative console and toggled `flags:new_checkout = false`. The admin tool updated PostgreSQL and deleted the key in Redis (L2).

However:
1. The 20 backend Kubernetes pods had already loaded `flags:new_checkout = true` into their local L1 process memory.
2. The admin tool did not implement a Pub/Sub broadcast to notify active pods.
3. For the next 45 minutes, whenever a customer's request was routed by the load balancer to Pod 4 or Pod 12, their local L1 cache returned `true`, redirecting users to the broken payment flow.
4. When the user refreshed the page, the request hit Pod 7 (which had restarted or evicted the key), returning `false`.
5. 1,800 customers were caught in an erratic A/B oscillation loop where payments failed unpredictably.

```mermaid
sequenceDiagram
    autonumber
    participant Admin as Admin Console
    participant Redis as Redis L2
    participant Pod4 as API Pod 4 (Stale L1)

    Note over Admin: Flag OFF -> UPDATE Postgres
    Admin->>Redis: DEL flags:new_checkout
    Note over Admin,Pod4: BUG: Pod 4 not notified! L1 stays 'true'
    Note over Pod4: Shopper GET /v1/checkout
    Pod4->>Pod4: L1 HIT -> true (Stale!)
    Note over Pod4: Renders broken checkout flow!
```

### The Root Cause
**L1 Cache Isolation without Coherence Protocol:** In-process L1 memory cannot be purged by external database or Redis mutations unless an active inter-process signaling mechanism (Pub/Sub or Redis Client-Side Tracking) is implemented.

### The Verified Fix
- **Redis Pub/Sub Invalidation Channel:** When any worker invalidates a key, publish a message to a broadcast channel. All pods subscribe on startup and immediately evict the key from their local L1.
- **Short L1 TTLs:** Cap in-process L1 TTL to **5–15 seconds** as a safety bound against missed messages.

---

## 4. Multi-Language Production Implementation

### Go: Two-Tier Cache (GoCache L1 + Redis L2) with Pub/Sub Coherence

```go
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/redis/go-redis/v9"
)

type TwoTierCache struct {
	redisClient *redis.Client
	mu          sync.RWMutex
	l1          map[string]cacheEntry
}

type cacheEntry struct {
	value     string
	expiresAt time.Time
}

func NewTwoTierCache(rdb *redis.Client) *TwoTierCache {
	c := &TwoTierCache{
		redisClient: rdb,
		l1:          make(map[string]cacheEntry),
	}
	// Start background subscriber for distributed invalidation
	go c.listenForInvalidations()
	return c
}

func (c *TwoTierCache) Get(ctx context.Context, key string) (string, bool) {
	// 1. Check L1 In-Process RAM (<100ns)
	c.mu.RLock()
	entry, found := c.l1[key]
	c.mu.RUnlock()

	if found && time.Now().Before(entry.expiresAt) {
		return entry.value, true // L1 Hit!
	}

	// 2. Check L2 Redis (<1ms)
	val, err := c.redisClient.Get(ctx, key).Result()
	if err == nil {
		// Populate L1 with short safety TTL (15s)
		c.mu.Lock()
		c.l1[key] = cacheEntry{value: val, expiresAt: time.Now().Add(15 * time.Second)}
		c.mu.Unlock()
		return val, true // L2 Hit!
	}

	return "", false // Full Miss
}

func (c *TwoTierCache) Invalidate(ctx context.Context, key string) error {
	// 1. Delete L2 Redis
	_ = c.redisClient.Del(ctx, key).Err()

	// 2. Broadcast Invalidation to all active pods
	return c.redisClient.Publish(ctx, "cache:invalidation:bus", key).Err()
}

func (c *TwoTierCache) listenForInvalidations() {
	pubsub := c.redisClient.Subscribe(context.Background(), "cache:invalidation:bus")
	defer pubsub.Close()

	ch := pubsub.Channel()
	for msg := range ch {
		// Purge local L1 memory immediately
		c.mu.Lock()
		delete(c.l1, msg.Payload)
		c.mu.Unlock()
		slog.Info("L1 local cache purged via pub/sub", "key", msg.Payload)
	}
}
```

---

### Node.js (TypeScript): L1 LRU + Redis L2 with Pub/Sub Invalidation

```typescript
import { createClient } from 'redis';
import { LRUCache } from 'lru-cache';

export class MultiTierCache {
  private l1: LRUCache<string, string>;
  private subClient: ReturnType<typeof createClient>;

  constructor(private redis: ReturnType<typeof createClient>) {
    // L1: In-process LRU (Max 5,000 items, TTL: 10s)
    this.l1 = new LRUCache({ max: 5000, ttl: 10000 });

    this.subClient = redis.duplicate();
    this.initPubSub();
  }

  private async initPubSub() {
    await this.subClient.connect();
    await this.subClient.subscribe('cache:invalidation', (key) => {
      this.l1.delete(key); // Evict from local L1
    });
  }

  async get(key: string): Promise<string | null> {
    // 1. L1 Check
    const localVal = this.l1.get(key);
    if (localVal !== undefined) return localVal;

    // 2. L2 Redis Check
    const redisVal = await this.redis.get(key);
    if (redisVal !== null) {
      this.l1.set(key, redisVal);
      return redisVal;
    }

    return null;
  }

  async invalidate(key: string): Promise<void> {
    await this.redis.del(key);
    await this.redis.publish('cache:invalidation', key);
    this.l1.delete(key);
  }
}
```

---

### Python: FastAPI Multi-Tier Caching with Redis Tracking

```python
import time
from typing import Optional
from fastapi import FastAPI
from pydantic import BaseModel
import redis.asyncio as aioredis

app = FastAPI(title="Multi-Level Caching API")
redis_client: aioredis.Redis = None

# Local in-process L1 dictionary
l1_cache: dict[str, tuple[str, float]] = {}

@app.on_event("startup")
async def startup():
    global redis_client
    redis_client = aioredis.from_url("redis://localhost:6379", decode_responses=True)

@app.get("/v1/config/{key}")
async def get_config(key: str):
    now = time.time()
    # 1. L1 Memory Check (<100ns)
    if key in l1_cache:
        val, exp = l1_cache[key]
        if now < exp:
            return {"source": "L1_RAM", "value": val}

    # 2. L2 Redis Check (<1ms)
    val = await redis_client.get(key)
    if val:
        l1_cache[key] = (val, now + 15.0) # 15s L1 TTL
        return {"source": "L2_REDIS", "value": val}

    return {"source": "MISS", "value": None}
```

---

## 5. Practical Hands-On Verification Matrix

### Step 1: Read Key (L2 Hit -> Populates L1)
```bash
curl.exe -i http://localhost:8000/v1/config/theme
```
**Expected Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json

{"source":"L2_REDIS","value":"dark_mode"}
```

### Step 2: Immediate Re-Read (Sub-Microsecond L1 RAM Hit)
```bash
curl.exe -i http://localhost:8000/v1/config/theme
```
**Expected Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json

{"source":"L1_RAM","value":"dark_mode"}
```

---

## 6. Operational Verification Quizzes

<details>
<summary><b>Checkpoint 1: Calculating Cumulative Hit Ratios Across Multi-Level Caches</b></summary>

**Scenario:** An application implements an L1 cache with an 80% hit ratio ($H_{L1} = 0.80$) and an L2 Redis cache with a 90% hit ratio on remaining traffic ($H_{L2} = 0.90$). What percentage of overall requests hit the database?

**Correct Analysis:** 2% Database Traffic.
$$\text{L1 Misses} = 1 - 0.80 = 20\%$$
$$\text{L2 Misses (Full Misses)} = 20\% \times (1 - 0.90) = 2\%$$
The cumulative hit ratio is:
$$\text{Total Hit Ratio} = 80\% + (20\% \times 90\%) = 98\%$$
Only 2 out of every 100 requests ever reach PostgreSQL.
</details>

<details>
<summary><b>Checkpoint 2: The Silent Memory Leak of Unbounded L1 Dictionaries</b></summary>

**Scenario:** A developer implements L1 caching by adding an unconstrained global dictionary in Python: `cache = {}`. Under production traffic, memory consumption grows steadily until the OS kernel triggers an OOM kill. Why?

**Correct Analysis:** Lack of Maximum Capacity Bounding and Eviction. Unlike Redis which has a hard `maxmemory` ceiling, a standard language hash map / dictionary grows infinitely as new keys arrive. Without an explicit eviction algorithm (such as an LRU cache with `max_size=5000`), abandoned customer keys remain in memory permanently, leaking RAM until the process crashes.
</details>

<details>
<summary><b>Checkpoint 3: Network Partitions and Pub/Sub Invalidation Failure</b></summary>

**Scenario:** In a multi-tier cache using Redis Pub/Sub for invalidation, Pod 3 experiences a temporary 1-second network disconnect during which an invalidation message is broadcast. Does Pod 3 receive the message when it reconnects?

**Correct Analysis:** No. Redis Pub/Sub is fire-and-forget; it does not buffer messages for disconnected subscribers. Pod 3 misses the invalidation and will continue serving stale data from its local L1 cache until the key's local TTL expires. This is why **all L1 in-process caches must enforce a short maximum TTL (e.g. 5–15 seconds)** to act as an automatic upper bound on staleness.
</details>

---

> [!cheatsheet] Multi-Level Caching — Master Cheat Sheet
> ### 1. Tiered Latency & Hit Math
> - **L1 (In-Process RAM):** `<100 ns`, zero network hop, per-pod isolated.
> - **L2 (Redis Cluster):** `~0.5–1.5 ms`, shared across all pods.
> - **Combined DB Load:** $(1 - H_{L1}) \times (1 - H_{L2})$ *(e.g., 80% L1 + 90% L2 = 2% DB traffic)*.
>
> ### 2. Coherence Protocols
> - **Redis Pub/Sub:** Mutator runs `DEL key` -> `PUBLISH channel key`; all pods delete `key` from local L1.
> - **RESP3 Client-Side Tracking:** Redis tracks keys read by each client and pushes invalidations automatically.
> - **Safety TTL:** Cap L1 TTL at **5–15 seconds** because Pub/Sub is fire-and-forget.
>
> ### 3. Production Checklist
> - [ ] Always use a bounded LRU (`max` entries) for L1—never an unbounded global map
> - [ ] Cap L1 TTL to 5–15s to bound staleness during transient Pub/Sub disconnects
> - [ ] Broadcast invalidations to all pods on every L2 `DEL`
> - [ ] Avoid L1 for per-user mutable state unless sticky routing or instant invalidation is guaranteed

---

## Interview questions

> [!interview]
> **An L1 cache has an 80% hit rate and L2 Redis has a 90% hit rate on L1 misses. What percentage of requests reach PostgreSQL?**  
> **2%**. 20% of requests miss L1 ($1 - 0.80$), and 10% of those miss L2 ($0.20 \times (1 - 0.90) = 0.02$), yielding a 98% cumulative hit rate.

> [!interview]
> **Why did toggling a feature flag in PostgreSQL and deleting it from Redis still leave 1,800 users seeing the old flag?**  
> Each Kubernetes pod held the old flag in its local in-process L1 LRU cache with a 1-hour TTL, and the admin tool did not publish an invalidation broadcast. Requests routed to un-restarted pods hit stale L1 memory while other pods fetched fresh state, causing erratic A/B oscillation.

> [!interview]
> **Since Redis Pub/Sub broadcasts invalidations, why do we still need a short 5–15 second TTL on L1 entries?**  
> Redis Pub/Sub is fire-and-forget and does not buffer messages for temporarily disconnected subscribers. If a pod experiences a 1-second network blip during a `PUBLISH`, it misses the purge; a short 5–15s L1 TTL guarantees bounded eventual consistency.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Multi-Level Caching Quiz](/practice/quiz/backend-cache-multi-level-caching/).

<details>
<summary><strong>1. What is the main performance advantage of adding an L1 in-process cache in front of L2 Redis?</strong></summary>

It eliminates the LAN network round-trip and serialization overhead for hot keys, serving L1 hits in `<100 ns` instead of `~1 ms`.
</details>

<details>
<summary><strong>2. If L1 has a 75% hit rate and L2 has an 80% hit rate on remaining misses, what percentage of requests hit the DB?</strong></summary>

**5%** ($25\% \times 20\% = 5\%$), giving a 95% total cache hit ratio.
</details>

<details>
<summary><strong>3. What happens when Pod A updates the database and deletes a key in L2 Redis without broadcasting via Pub/Sub?</strong></summary>

Other pods (Pod B, Pod C) continue serving stale values from their local L1 memory until their L1 TTL expires.
</details>

<details>
<summary><strong>4. Why is an unbounded Python `dict` or Go `map` dangerous as an L1 cache?</strong></summary>

Without a maximum entry limit and LRU eviction, the map grows indefinitely as new keys arrive until the container is OOM-killed.
</details>

<details>
<summary><strong>5. What happens if a pod briefly disconnects from Redis Pub/Sub right when an invalidation message is published?</strong></summary>

Because Redis Pub/Sub is fire-and-forget, the pod misses the message and serves stale L1 data until its local L1 TTL expires.
</details>

<details>
<summary><strong>6. What is Redis RESP3 Client-Side Caching (Tracking)?</strong></summary>

A Redis 6+ protocol feature where the Redis server remembers which keys a client read and automatically pushes invalidation messages to that client when those keys change.
</details>

---

## Further Reading & Sources

- [Redis 6: Client-Side Caching Protocol (RESP3 Tracking)](https://redis.io/docs/manual/client-side-caching/)
- [High Scalability: Multi-Tier Caching Architecture Patterns](http://highscalability.com/)
- [Martin Kleppmann: Designing Data-Intensive Applications (Caching Layers)](https://dataintensive.net/)

---

## Next Steps

Advance to the next module:
[../04-caching-for-web-apps-and-databases/README.md](../04-caching-for-web-apps-and-databases/README.md)
Explore specialized caching applications: Session stores, full-page HTML caching, Redis sorted sets for leaderboards, and rate-limiting token buckets.
