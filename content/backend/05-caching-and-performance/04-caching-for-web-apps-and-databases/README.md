# Caching for Web Apps and Databases: HTTP Caching, Stampedes & Redis Data Structures

<!-- hero: hld -->
**Track 05: Caching & Performance · Lesson 5 of 10** · Prerequisites: [03-multi-level-caching](../03-multi-level-caching/README.md)

> [!sixty]
> 1. **Never mark authenticated or personalized responses `Cache-Control: public`.** Shared CDNs will cache one user's HTML/JSON or `Set-Cookie` header and serve it to thousands of strangers; use `Cache-Control: private, no-cache` and `Vary: Cookie` / `Authorization`.
> 2. **ETags + `If-None-Match` (`304 Not Modified`) cut bandwidth without stale data.** Clients validate cached payloads with a hash and receive an empty `304` when nothing changed.
> 3. **Pick the right Redis data structure for the job.** Use `HSET` for partial object updates, `ZSET` ($O(\log N)$) for real-time leaderboards and sliding-window rate limiters, `SET` for tags, and `HyperLogLog` (12 KB fixed) for billion-scale unique DAU counts.
> 4. **Distributed locks (`SET key token NX EX`) and XFetch stop Cache Stampedes.** A Redis mutex lets only one worker recompute an expired key (released via an atomic Lua token check), while XFetch triggers probabilistic early refresh before `TTL = 0`.
> 5. **Synchronized key expirations starve Redis's single thread.** Redis's active expiration sweep loops until <25% of sampled keys are expired; always jitter TTLs so millions of keys don't expire together.

> [!TIP]
> **The Golden Rule:** Never mark authenticated or personalized responses as `public` in `Cache-Control`. Personal responses must be marked **`Cache-Control: private, no-cache`** to prevent shared CDN proxies from leaking sensitive customer profiles. At the data layer, defend hot keys against **Cache Stampedes** using **Distributed Mutex Locking (`SET key token NX EX 5`)** or **Probabilistic Early Recomputation (XFetch)**.

## Roadmap

Web and database caching span the entire stack—from browser `ETag` revalidation and Edge CDN `s-maxage` rules down to Redis data structures and distributed stampede locks.

After this lecture you will be able to:
- Configure HTTP `Cache-Control` (`public` vs `private`, `no-cache`, `s-maxage`), `Vary`, and `ETag`/`304 Not Modified` without leaking user data on CDNs.
- Choose between Redis Strings, Hashes (`HSET`), Sorted Sets (`ZSET`), Sets (`SADD`), and HyperLogLog (`PFADD`) based on complexity and memory footprint.
- Implement distributed mutex stampede protection (`SET NX EX` + atomic Lua release) in Go, real-time `ZSET` leaderboards in TypeScript, and `ETag` middleware in Python.
- Explain how Probabilistic Early Expiration (XFetch) prevents stampedes without locks and why active key expiration sweeps spike Redis CPU.

> [!key]
> Protect edge privacy with `Cache-Control: private` + `Vary`, match Redis data structures to access patterns, and shield expensive recomputations with distributed locks (`SET NX EX`) or XFetch.

<!-- play: cache-stampede-guard -->

---

## 1. Visual Mental Model: End-to-End Web & Database Caching Topology

A production web application coordinates caching across three distinct physical tiers:

```mermaid
flowchart TD
    Browser["L0: Browser (Cache-Control, ETag)"] --> CDN["L1: Edge CDN (s-maxage=3600)"]
    CDN --> Gateway["API Gateway / App"]
    Gateway --> Redis["Redis (HSET, ZSET, Locks)"]
    Redis -.->|Miss| Postgres[("PostgreSQL + Replicas")]

    classDef client fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef edge fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef redis fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    classDef db fill:#6366f1,stroke:#4338ca,stroke-width:2px,color:#fff;

    class Browser client;
    class CDN edge;
    class Gateway,Redis redis;
    class Postgres db;
```

> [!model]
> Think of **HTTP caching + Redis data structures** like **a secure building mailroom**: public brochures (`Cache-Control: public`) sit in the lobby rack for anyone, sealed personal mail (`Cache-Control: private` + `ETag`) is checked by badge number, and inside the vault (`Redis`) you pick specialized filing cabinets (`ZSET` for ranked leaderboards, `HyperLogLog` for headcount) rather than stuffing everything into one text box.

> [!pitfall]
> **Returning `Cache-Control: public` or `Set-Cookie` on CDN-cached routes, and releasing Redis locks with a plain `DEL`.** Marking authenticated pages `public` caused the Steam Christmas leak of 34,000+ user profiles, while calling `DEL` without a Lua token check lets a slow worker delete a *different* worker's newly acquired lock after TTL expiry.

---

## 2. Redis Data Structures for Backend Applications

Selecting the correct Redis data structure dramatically reduces RAM consumption and eliminates CPU overhead:

| Data Structure | Underlying Engine | Time Complexity | Production Use Case |
| :--- | :--- | :--- | :--- |
| **String** | Dynamic raw bytes / SDS | $O(1)$ | Simple serialized JSON payloads, Distributed Locks (`SET NX EX`) |
| **Hash (`HSET` / `HGET`)** | ZipList / Hash Table | $O(1)$ field | Storing entity objects (user attributes, session properties without re-serializing) |
| **Sorted Set (`ZSET`)** | SkipList + Hash Table | $O(\log N)$ | Real-time gaming leaderboards, sliding-window rate limiters |
| **Set (`SADD` / `SISMEMBER`)** | IntSet / Hash Table | $O(1)$ | Cache invalidation tags, unique visitor tracking, permission roles |
| **HyperLogLog (`PFADD`)** | Probabilistic Cardinality | $O(1)$, fixed 12 KB | Counting billions of unique daily active users (DAUs) with 0.81% error |

---

## 3. Production War Story: The Steam Christmas CDN Private Profile Leak

### The Incident
During the 2015 Christmas Winter Sale, Valve's digital game distribution platform (Steam) experienced a catastrophic caching misconfiguration. To mitigate overwhelming holiday traffic, an operational configuration script updated reverse proxy rules in front of the Steam store and user account portal.

A caching rule mistakenly marked all account settings and shopping cart responses with:
`Cache-Control: public, max-age=300`

As a result:
1. When User A clicked "Account Details" to view their credit card and purchase history, the reverse proxy cached User A's HTML response as a shared public edge object.
2. For the next 300 seconds, the CDN served User A's cached HTML page to **thousands of other random players** worldwide who loaded the account portal.
3. Over 34,000 users had their private email addresses, home billing addresses, order histories, and masked credit card numbers exposed to strangers.
4. Valve was forced to take the entire Steam Store and Community platform completely offline on Christmas Day to purge CDN caches and remediate the configuration.

```mermaid
sequenceDiagram
    autonumber
    actor Users as Users (Alice & Bob)
    participant CDN as Edge CDN
    participant Origin as Steam Origin

    Users->>CDN: Alice: GET /account (sid_alice)
    CDN->>Origin: Forward request
    Origin-->>CDN: 200 OK (Cache-Control: public!)
    CDN-->>Users: Alice's settings
    Users->>CDN: Bob: GET /account (sid_bob)
    Note over CDN: Public cache HIT! No origin call
    CDN-->>Users: Leaks Alice's data to Bob!
```

### The Root Cause
1. **Public Directives on Private Payloads:** The origin server emitted `Cache-Control: public` on responses containing authenticated, personalized user data.
2. **Missing `Vary` Header:** The reverse proxy failed to vary on `Cookie` or `Authorization`.

### The Verified Fix
- **Strict Headers for Personalized Data:**
  `Cache-Control: private, no-cache, no-store, must-revalidate`
- **Vary by Authorization/Cookie:** Never allow shared proxies to cache responses that lack explicit `Vary: Cookie` or `Vary: Authorization`.

---

## 4. Multi-Language Production Implementation

### Go: Distributed Mutex Locking (Stampede Defense) with Redis `SET NX EX`

```go
package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"time"

	"github.com/redis/go-redis/v9"
)

type StampedeShield struct {
	rdb *redis.Client
}

// FetchWithLock guarantees only ONE worker queries the database on a cache miss
func (s *StampedeShield) FetchWithLock(ctx context.Context, key string, ttl time.Duration, computeFn func() (string, error)) (string, error) {
	// 1. Try reading existing cache value
	val, err := s.rdb.Get(ctx, key).Result()
	if err == nil {
		return val, nil // Cache Hit!
	}

	lockKey := fmt.Sprintf("lock:%s", key)
	lockToken := generateRandomToken()

	// 2. Attempt to acquire distributed lock (SET NX EX)
	// Only 1 thread wins this lock; others will wait
	acquired, err := s.rdb.SetNX(ctx, lockKey, lockToken, 5*time.Second).Result()
	if err != nil {
		return "", err
	}

	if acquired {
		// Winner: Execute expensive DB computation
		defer s.releaseLock(ctx, lockKey, lockToken)

		computedVal, err := computeFn()
		if err != nil {
			return "", err
		}

		// Store computed value with TTL
		_ = s.rdb.Set(ctx, key, computedVal, ttl).Err()
		return computedVal, nil
	}

	// Losers: Sleep and poll cache (Max 5 attempts)
	for i := 0; i < 10; i++ {
		time.Sleep(50 * time.Millisecond)
		val, err := s.rdb.Get(ctx, key).Result()
		if err == nil {
			return val, nil // Lock winner finished computing!
		}
	}

	return "", errors.New("timeout waiting for cache computation")
}

func (s *StampedeShield) releaseLock(ctx context.Context, lockKey, lockToken string) {
	// Atomic Lua script: only release lock if token matches (avoids releasing another worker's lock)
	luaScript := `
		if redis.call("get", KEYS[1]) == ARGV[1] then
			return redis.call("del", KEYS[1])
		else
			return 0
		end
	`
	_ = s.rdb.Eval(ctx, luaScript, []string{lockKey}, lockToken).Err()
}

func generateRandomToken() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}
```

---

### Node.js (TypeScript): Redis Sorted Sets for Real-Time Leaderboards & Rate Limiting

```typescript
import { createClient } from 'redis';

export class GamingLeaderboardService {
  constructor(private redis: ReturnType<typeof createClient>) {}

  // Update player score in real-time ($O(\log N)$)
  async recordScore(leaderboardId: string, playerId: string, points: number): Promise<void> {
    const key = `lb:${leaderboardId}`;
    // ZINCRBY increments score atomically
    await this.redis.zIncrBy(key, points, playerId);
  }

  // Retrieve Top 10 players ($O(\log N + M)$)
  async getTopPlayers(leaderboardId: string): Promise<{ playerId: string; score: number; rank: number }[]> {
    const key = `lb:${leaderboardId}`;
    // ZREVRANGEBYSCORE with WITHSCORES
    const results = await this.redis.zRangeWithScores(key, 0, 9, { REV: true });

    return results.map((entry, index) => ({
      playerId: entry.value,
      score: entry.score,
      rank: index + 1,
    }));
  }
}
```

---

### Python: FastAPI HTTP Caching Directives & ETag Middleware

```python
import hashlib
from fastapi import FastAPI, Request, Response
from pydantic import BaseModel

app = FastAPI(title="HTTP Caching Gateway")

class UserSettings(BaseModel):
    user_id: str
    theme: str
    notifications: bool

@app.get("/v1/users/{user_id}/settings")
async def get_settings(user_id: str, request: Request, response: Response):
    # Simulated settings retrieval
    settings_data = '{"user_id":"usr_42","theme":"dark","notifications":true}'
    
    # Compute strong ETag
    etag = f'"{hashlib.sha256(settings_data.encode()).hexdigest()[:16]}"'

    # Check client's If-None-Match header
    client_etag = request.headers.get("if-none-match")
    if client_etag == etag:
        # Return 304 Not Modified: Saves bandwidth, zero body
        return Response(status_code=304, headers={"ETag": etag, "Cache-Control": "private, no-cache"})

    # Send response with strict security headers (Prevents CDN leakage!)
    response.headers["ETag"] = etag
    response.headers["Cache-Control"] = "private, no-cache, must-revalidate"
    return UserSettings(user_id=user_id, theme="dark", notifications=True)
```

---

## 5. Practical Hands-On Verification Matrix

### Step 1: Fetch Settings with ETag
```bash
curl.exe -i http://localhost:8000/v1/users/usr_42/settings
```
**Expected Response:**
```http
HTTP/1.1 200 OK
ETag: "w/9f2a8b..."
Cache-Control: private, no-cache, must-revalidate
Content-Type: application/json

{"user_id":"usr_42","theme":"dark","notifications":true}
```

### Step 2: Conditional Revalidation (304 Not Modified)
```bash
curl.exe -i http://localhost:8000/v1/users/usr_42/settings \
  -H 'If-None-Match: "w/9f2a8b..."'
```
**Expected Response:**
```http
HTTP/1.1 304 Not Modified
ETag: "w/9f2a8b..."
Cache-Control: private, no-cache
```

---

## 6. Operational Verification Quizzes

<details>
<summary><b>Checkpoint 1: The Danger of Caching Set-Cookie Responses on CDNs</b></summary>

**Scenario:** An edge CDN rule caches `GET /login` with `Cache-Control: public, s-maxage=3600`. The origin server attaches `Set-Cookie: session_id=xyz`. What happens to the next 10,000 visitors who load the login page?

**Correct Analysis:** Session Hijacking / Cookie Overwriting. The CDN caches the entire HTTP response headers including the `Set-Cookie` header. Every subsequent visitor who requests the login page receives the exact same cached `Set-Cookie: session_id=xyz`. All 10,000 visitors are forced into the same session ID. Reverse proxies must be configured to strip `Set-Cookie` headers from cacheable responses or forbid caching on any response containing cookies.
</details>

<details>
<summary><b>Checkpoint 2: The Probabilistic Early Expiration (XFetch) Algorithm</b></summary>

**Scenario:** A cache key takes 8 seconds of heavy CPU calculation to regenerate. If we wait until the key completely expires at $TTL=0$, a cache stampede occurs. How does XFetch eliminate stampedes without mutex locks?

**Correct Analysis:** Early Probabilistic Recomputation. Under the XFetch algorithm, worker threads reading the cache evaluate a mathematical probability function based on remaining TTL and computation time $\delta$:
$$-\beta \times \delta \times \ln(\text{rand}()) > \text{expiry} - \text{now}$$
As the key approaches its expiration, the probability that an incoming read initiates a background recomputation approaches 100%. One lucky request recomputes and extends the TTL *before* it hits zero, so regular traffic experiences 100% continuous cache hits with zero stampede.
</details>

<details>
<summary><b>Checkpoint 3: The Danger of Redis Key Expiration Sweeps on Large Datasets</b></summary>

**Scenario:** 10,000,000 keys expire at the exact same minute. The Redis server CPU jumps to 100% and latency spikes to 500ms, even though read traffic is low. Why?

**Correct Analysis:** Active Key Expiration Blocking. Redis uses two mechanisms to evict expired keys: passive (when accessed) and active (background periodic sweep). When millions of keys expire simultaneously, the active expiration loop samples keys and refuses to yield the main thread until the percentage of expired keys in the sample falls below 25%. This starves the single-threaded event loop, blocking all other client operations. Always add random jitter to TTLs.
</details>

---

> [!cheatsheet] Caching for Web Apps & Databases — Master Cheat Sheet
> ### 1. HTTP Caching & Privacy
> - **Public static assets:** `Cache-Control: public, max-age=31536000, immutable` (hashed filenames).
> - **Personalized / authenticated APIs:** `Cache-Control: private, no-cache, must-revalidate` + `ETag` (`304 Not Modified`).
> - **Never** cache responses containing `Set-Cookie` or `Authorization` on a shared CDN without explicit stripping/varying.
>
> ### 2. Redis Data Structures Cheat Sheet
> - **String:** Serialized payloads, distributed locks (`SET key token NX EX 5`).
> - **Hash (`HSET`):** Object fields updated independently without full re-serialization.
> - **Sorted Set (`ZSET`):** Leaderboards, sliding-window rate limiters ($O(\log N)$).
> - **Set (`SADD`):** Surrogate invalidation tags, unique role membership ($O(1)$).
> - **HyperLogLog (`PFADD`):** Billion-scale unique cardinality in **12 KB** (~0.81% error).
>
> ### 3. Production Checklist
> - [ ] Audit all authenticated routes for `Cache-Control: private` and no `public` CDN override
> - [ ] Use `SET key <random_token> NX EX <ttl>` + atomic Lua `GET == ARGV[1] -> DEL` for distributed locks
> - [ ] Consider XFetch (`-beta * delta * ln(rand()) > expiry - now`) for lock-free hot-key refresh
> - [ ] Jitter TTLs so Redis's active expiration sweep never hits >25% expired samples at once

---

## Interview questions

> [!interview]
> **How did a single `Cache-Control: public` header cause the Steam Christmas private profile leak, and how do you prevent it?**  
> Marking authenticated account pages `Cache-Control: public, max-age=300` told the edge CDN to store User A's personalized HTML and serve it to every subsequent visitor for 5 minutes—exposing 34,000+ users' private details. Prevent it by emitting `Cache-Control: private, no-cache, no-store, must-revalidate` on personalized endpoints, setting `Vary: Cookie, Authorization`, and stripping `Set-Cookie` from any edge-cached route.

> [!interview]
> **Why must a Redis distributed lock (`SET NX EX`) store a random unique token and release via an atomic Lua script instead of a plain `DEL`?**  
> If Worker A acquires a 5-second lock, pauses for 6 seconds (e.g., GC pause), and the lock expires, Worker B acquires the same lock key. If Worker A wakes up and runs a plain `DEL`, it deletes **Worker B's** active lock. Checking `redis.call("get", KEYS[1]) == ARGV[1]` inside an atomic Lua script guarantees a worker can only delete its own lock.

> [!interview]
> **How do you count 100 million daily active users (DAUs) in Redis using only 12 KB of memory?**  
> Use a **Redis HyperLogLog (`PFADD` / `PFCOUNT`)**. It is a probabilistic cardinality estimator that tracks unique elements in $O(1)$ time using a fixed **12 KB** per key with a standard error of ~0.81%, compared to hundreds of megabytes for a `SET`.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Caching for Web Apps & Databases Quiz](/practice/quiz/backend-cache-web-apps-and-databases/).

<details>
<summary><strong>1. Which `Cache-Control` directive must be used for authenticated user profile endpoints?</strong></summary>

`Cache-Control: private, no-cache` (never `public`), so shared CDNs and reverse proxies do not serve one user's data to another.
</details>

<details>
<summary><strong>2. What HTTP status code does FastAPI return when a client's `If-None-Match` header matches the server's `ETag`?</strong></summary>

**`304 Not Modified`** with an empty body, saving bandwidth while confirming the client's cached copy is still fresh.
</details>

<details>
<summary><strong>3. Which Redis data structure powers real-time gaming leaderboards in $O(\log N)$ time?</strong></summary>

**Sorted Set (`ZSET`)**, using `ZINCRBY` to update scores and `ZRANGE ... REV WITHSCORES` to fetch the top players.
</details>

<details>
<summary><strong>4. Why does `StampedeShield.releaseLock` use a Lua script instead of calling `rdb.Del` directly?</strong></summary>

To atomically verify that the lock still holds this worker's random `lockToken` before deleting it, preventing a slow worker from releasing another worker's lock.
</details>

<details>
<summary><strong>5. How does Probabilistic Early Expiration (XFetch) prevent Cache Stampedes without distributed locks?</strong></summary>

As a key nears expiration, incoming reads evaluate $-\beta \cdot \delta \cdot \ln(\text{rand}()) > \text{expiry} - \text{now}$; one request probabilistically recomputes and refreshes the key *before* `TTL` hits 0.
</details>

<details>
<summary><strong>6. Why can 10,000,000 keys expiring in the same minute freeze Redis even when read traffic is low?</strong></summary>

Redis's active expiration background loop samples keys and refuses to yield the single-threaded event loop until fewer than 25% of sampled keys are expired.
</details>

---

## Further Reading & Sources

- [RFC 9111: HTTP Caching Standards](https://www.rfc-editor.org/rfc/rfc9111.html)
- [Optimal Probabilistic Cache Stampede Prevention (Vattani et al., VLDB 2015)](https://www.vldb.org/pvldb/vol8/p886-vattani.pdf)
- [Redis Official Documentation: Data Types Tutorial](https://redis.io/docs/data-types/)

---

## Next Steps

Advance to the next module:
[../05-performance-bottlenecks-and-identifying-them/README.md](../05-performance-bottlenecks-and-identifying-them/README.md)
Explore system performance diagnostic methodologies: Amdahl's Law, the USE method (Utilization, Saturation, Errors), the RED method, and Linux tracing tools.
