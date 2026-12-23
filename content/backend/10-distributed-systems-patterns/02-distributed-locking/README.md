# Module 02: Distributed Locking

<!-- hero: hld -->
**Track 10: Distributed Systems Patterns · Lesson 2 of 9** · Prerequisites: [01-idempotency-in-practice](../01-idempotency-in-practice/README.md), Redis fundamentals, PostgreSQL transactions

> [!sixty]
> 1. **In-process mutexes stop at the container boundary.** `sync.Mutex` and `threading.Lock` only coordinate threads inside one process; multi-replica fleets require an external coordinator like Redis, etcd, or PostgreSQL advisory locks.
> 2. **Every distributed lock must have a bounded TTL.** Without `EX`/`PX` expiration, a crashed worker leaves an orphaned lock forever; acquire atomically with `SET key uuid NX EX ttl`.
> 3. **Never release a lock with a bare `DEL`.** A slow worker whose TTL expired would delete another worker's active lock; use an atomic Lua `GET` + `DEL` script that checks ownership `uuid`.
> 4. **GC pauses break TTL-based mutual exclusion.** If Worker 1 freezes for 14s on a 10s lock, Worker 2 acquires the lock and both write concurrently (split-brain).
> 5. **Correctness locks require Fencing Tokens.** The lock service issues a monotonically increasing token (`33`, `34`, …) and the storage layer rejects any write carrying a token lower than the highest seen.

## Roadmap

When scaling from one process to a fleet of containers, `threading.Lock` silently stops protecting shared resources—and naive Redis locks fail just as badly under GC pauses and stale `DEL` calls.

After this lecture you will be able to:
- Distinguish **efficiency locks** (avoiding duplicate work) from **correctness locks** (preventing data corruption).
- Implement atomic lock acquisition (`SET ... NX EX`) and ownership-checked Lua release scripts in Redis.
- Explain why stop-the-world GC pauses cause split-brain writes and how **Fencing Tokens** prevent them at the storage layer.
- Choose between Redis, PostgreSQL advisory locks (`pg_advisory_xact_lock`), and consensus-backed locks (etcd/ZooKeeper).

> [!key]
> A distributed lock service alone cannot guarantee mutual exclusion against process pauses—true correctness requires the downstream storage engine to enforce monotonically increasing Fencing Tokens.

When scaling an application from a single process to a fleet of container replicas, in-process synchronization primitives (`sync.Mutex`, `threading.Lock`, or Java's `synchronized`) become completely ineffective. An in-memory mutex only coordinates threads sharing the same process address space; it has zero visibility into concurrent workers running on separate containers or physical servers. If multiple microservices must guarantee that only one node executes a critical operation at a time—such as generating a sequential invoice, draining a shared payment queue, or running a nightly reconciliation—they require **Distributed Locking**. However, distributed locks are notoriously prone to subtle, high-severity bugs: orphaned locks from unexpected crashes, accidental lock releases from expired TTLs, and catastrophic split-brain writes caused by garbage collection pauses.

> [!TIP]
> **The Golden Rule:** For efficiency locks, acquire with atomic `SET key uuid NX EX ttl` and release exclusively via an atomic Lua script verifying ownership; for correctness locks, the protected resource MUST enforce monotonically increasing Fencing Tokens to reject writes from paused or expired lock holders.

---

## 1. Visual Mental Models

### The Stop-the-World Pause & The Dual-Writer Catastrophe

Even with an explicit TTL, a distributed lock cannot prevent split-brain execution if a process pauses (due to garbage collection, virtual machine migration, or disk I/O):

```mermaid
sequenceDiagram
    autonumber
    participant W1 as Worker 1
    participant Redis as Redis Lock
    participant DB as Shared Storage

    W1->>Redis: SET lock:1042 tok_A NX EX 10
    Note over W1: 14s JVM GC Pause!
    Note over Redis: 10s elapse -> Lock EXPIRES!
    Note over Redis,DB: Worker 2 acquires lock (tok_B) & writes clean file
    Note over W1: W1 wakes up (unaware lock expired)
    W1->>DB: Write stale file (SPLIT-BRAIN!)
    Note over DB: Overwrites Worker 2's clean data!
```

### The Fencing Token Defense Architecture

Because the lock service cannot stop an expired worker from transmitting across a network socket, the destination resource itself must enforce mutual exclusion using a monotonically increasing **Fencing Token**:

```mermaid
flowchart TD
    GRANT["Lock Service (Monotonic Counter)"]
    GRANT -->|Token 33| W1["Worker 1 (Pauses 15s)"]
    GRANT -->|Token 34| W2["Worker 2 (Active)"]
    W2 -->|Write w/ Token 34| ST["Storage (Max Token: 34)<br/>ACCEPTED"]
    W1 -->|Stale Write w/ Token 33| REJ["Storage: 33 < 34<br/>REJECTED (Fenced Off)"]

    classDef lk fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;
    classDef wk fill:#fff3e0,stroke:#f57c00,stroke-width:2px;
    classDef st fill:#e8f5e9,stroke:#388e3c,stroke-width:2px;
    classDef err fill:#ffebee,stroke:#c62828,stroke-width:2px;

    class GRANT lk;
    class W1,W2 wk;
    class ST st;
    class REJ err;
```

> [!model]
> Think of a **Fencing Token** like a **hotel keycard with an incrementing generation number**: when a new guest checks in, the front desk issues keycard `#34`; the door lock updates its memory to `34`, so even if the previous guest wakes up later with old keycard `#33`, the door refuses to open.

> [!pitfall]
> **Releasing a Redis lock with unconditional `redis.delete(key)`.** If Worker A stalls past its TTL and Worker B acquires the lock, Worker A's unconditional `DEL` deletes Worker B's active lock—opening the door for Worker C to enter while Worker B is still mutating state.

---

## 2. Structured Reference Grids

### Distributed Locking Technology Comparison

| Technology | Primitives | Failover Safety | Performance | Ideal Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **Redis (Single Node)** | `SET key token NX EX ttl` + Lua release | Low (Lost on unpersisted crash) | **Ultra Fast (< 1ms)** | Short-lived operational efficiency locks (e.g. cache rebuilding) |
| **PostgreSQL Advisory Locks** | `pg_try_advisory_lock(key)` | **High (Strict ACID transactional bound)**| Fast (1–5ms) | Business-critical operations where PostgreSQL is already the primary DB |
| **etcd / Consul** | Distributed Leases + Raft Consensus | **Highest (Tolerates minority node failures)**| Moderate (5–15ms) | Long-lived leader election, microservice cluster topology |
| **ZooKeeper** | Ephemeral Sequential znodes | **Highest (Native monotonic fencing tokens)** | Moderate (5–15ms) | Big data platforms (Kafka, Hadoop, Cassandra coordination) |

### Efficiency Locks vs. Correctness Locks

| Dimension | Efficiency Lock | Correctness Lock |
| :--- | :--- | :--- |
| **Primary Objective** | Avoid duplicate, redundant, or expensive computation | Guarantee data integrity, prevent double-spending or file corruption |
| **Impact of Split-Brain Failure** | Minor: Duplicate work performed (e.g., two workers warm the same cache) | **Catastrophic**: Corrupted databases, duplicate bank charges, lost files |
| **Required Mechanism** | Simple Redis `SETNX` with TTL | Redis lock **PLUS Fencing Tokens** enforced at the storage engine |
| **Typical Workload** | Nightly sitemap generation, video thumbnail extraction | Debit card balance withdrawal, warehouse inventory reserve |

---

## 3. Production War Story

### The 14-Second JVM Garbage Collection & The $1.4M S3 File Overwrite

#### The Incident
A distributed analytics engine processed financial ledger transactions in 10-minute batches. To prevent concurrent runs, the team implemented a Redis lock:
```bash
SET lock:batch:2026-11 token_123 NX EX 10
```
During an end-of-quarter calculation, Worker 1 acquired the lock. Halfway through compiling the final $1.4M journal entry, Worker 1 suffered a major 14-second Stop-The-World JVM garbage collection pause. Because the lock TTL was 10 seconds, Redis cleanly expired the key. Worker 2 noticed the key was vacant, acquired the lock, processed the corrected journal entry, and successfully uploaded `journal_final.parquet` to AWS S3. Seconds later, Worker 1 completed its GC pause. Believing it was still the legitimate lock holder, Worker 1 uploaded its stale, uncorrected calculation to S3, overwriting the clean file and corrupting the financial database.

```mermaid
sequenceDiagram
    autonumber
    participant W1 as Worker 1 (Java)
    participant Redis as Redis Lock
    participant S3 as AWS S3 Bucket

    W1->>Redis: SET lock:ledger tok_1 NX EX 10
    Note over W1: JVM GC freezes threads 14s!
    Note over Redis: 10s elapse -> Lock EXPIRES!
    Note over Redis,S3: Worker 2 acquires lock & PUTs clean $1.4M file
    Note over W1: W1 wakes up with stale reference
    W1->>S3: PUT journal_2026.parquet (Stale!)
    Note over S3: Clean calculation overwritten!
```

#### The Root Cause
1. **Unchecked Lock Expiry:** Worker 1 performed an external write without verifying whether its lock lease had expired during processing.
2. **Missing Fencing Tokens:** S3 has no native version comparison during standard `PUT` operations; the storage layer blindly accepted the older write.

#### The Verified Production Fix
1. Shifted lock coordination to PostgreSQL Advisory Locks coupled with an incrementing integer `fencing_token`.
2. Storage writes enforce an atomic conditional update:
   ```sql
   UPDATE financial_ledger 
   SET data = :payload, fencing_token = :current_token 
   WHERE batch_id = :id AND fencing_token < :current_token;
   ```
3. If a stale worker attempts to write after being delayed, PostgreSQL detects that `fencing_token` has already advanced and discards the write.

---

## 4. Multi-Language Production Implementations

### Go (`go-redsync/redsync/v4` with Heartbeat Auto-Extension)

```go
package main

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/go-redsync/redsync/v4"
	"github.com/go-redsync/redsync/v4/redis/goredis/v9"
	"github.com/redis/go-redis/v9"
)

type DistributedMutexManager struct {
	rs *redsync.Redsync
}

func NewMutexManager(redisAddr string) *DistributedMutexManager {
	client := redis.NewClient(&redis.Options{Addr: redisAddr})
	pool := goredis.NewPool(client)
	return &DistributedMutexManager{
		rs: redsync.New(pool),
	}
}

func (m *DistributedMutexManager) ExecuteWithLock(ctx context.Context, resourceName string, action func() error) error {
	// Configure mutex with 10s TTL and fast retry
	mutex := m.rs.NewMutex(
		resourceName,
		redsync.WithExpiry(10*time.Second),
		redsync.WithTries(3),
		redsync.WithRetryDelay(200*time.Millisecond),
	)

	// 1. Acquire Lock
	if err := mutex.LockContext(ctx); err != nil {
		return fmt.Errorf("failed to acquire distributed lock for %s: %w", resourceName, err)
	}

	// 2. Background Watchdog Ticker (Extends TTL for long-running work)
	stopHeartbeat := make(chan struct{})
	defer close(stopHeartbeat)

	go func() {
		ticker := time.NewTicker(3 * time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-ticker.C:
				ok, err := mutex.Extend()
				if !ok || err != nil {
					log.Printf("[Warning] Failed to extend lock lease: %v", err)
					return
				}
			case <-stopHeartbeat:
				return
			}
		}
	}()

	// 3. Guaranteed Safe Release
	defer func() {
		if ok, err := mutex.Unlock(); !ok || err != nil {
			log.Printf("[Error] Failed to release distributed lock: %v", err)
		}
	}()

	// 4. Execute Protected Critical Section
	log.Printf("[Lock] Acquired mutual exclusion for %s", resourceName)
	return action()
}
```

---

### Node.js / TypeScript (Atomic Lua Script Release + Fencing Token)

```typescript
import IORedis from 'ioredis';
import { v4 as uuidv4 } from 'uuid';

const redis = new IORedis('redis://127.0.0.1:6379');

// Lua script guarantees atomic comparison and release
const RELEASE_LOCK_LUA = `
  if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
  else
    return 0
  end
`;

export class DistributedLock {
  private key: string;
  private token: string;
  private ttlSeconds: number;

  constructor(resource: string, ttlSeconds = 15) {
    this.key = `lock:${resource}`;
    this.token = uuidv4(); // Unique ownership token
    this.ttlSeconds = ttlSeconds;
  }

  async acquire(): Promise<boolean> {
    // Atomic SET if Not Exists with Expiry
    const result = await redis.set(this.key, this.token, 'EX', this.ttlSeconds, 'NX');
    return result === 'OK';
  }

  async release(): Promise<boolean> {
    // Execute atomic Lua script
    const result = await redis.eval(RELEASE_LOCK_LUA, 1, this.key, this.token);
    return result === 1;
  }

  async getFencingToken(): Promise<number> {
    // Increment global monotonic counter for resource
    return await redis.incr(`fencing_counter:${this.key}`);
  }
}

// Usage Example
export async function runExclusiveTask() {
  const lock = new DistributedLock('nightly-settlement', 30);
  const acquired = await lock.acquire();

  if (!acquired) {
    console.log('[Lock Busy] Another node is executing nightly settlement. Skipping.');
    return;
  }

  try {
    const fencingToken = await lock.getFencingToken();
    console.log(`[Lock Acquired] Running task with Monotonic Fencing Token: ${fencingToken}`);
    
    // Critical Section: Pass fencingToken to database query
    // await db.query('UPDATE ledgers SET balance = $1 WHERE fencing_token < $2', [bal, fencingToken]);
  } finally {
    const released = await lock.release();
    console.log(`[Lock Released] Ownership verified: ${released}`);
  }
}
```

---

### Python (`redis-py` Context Manager with Atomic Lua & Postgres Alternative)

```python
import uuid
import time
import redis
from contextlib import contextmanager

redis_client = redis.Redis(host='127.0.0.1', port=6379, db=0)

# Atomic Lua release script
RELEASE_LUA = """
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
else
    return 0
end
"""

@contextmanager
def distributed_lock(resource_name: str, ttl_seconds: int = 10, acquire_timeout: float = 2.0):
    lock_key = f"lock:{resource_name}"
    owner_token = str(uuid.uuid4())
    deadline = time.time() + acquire_timeout
    acquired = False

    try:
        # Acquire loop with backoff
        while time.time() < deadline:
            if redis_client.set(lock_key, owner_token, nx=True, ex=ttl_seconds):
                acquired = True
                break
            time.sleep(0.05) # 50ms polling delay

        if not acquired:
            raise TimeoutError(f"Could not acquire distributed lock for {resource_name}")

        print(f"[Lock Acquired] Resource: {resource_name} (Owner: {owner_token[:8]})")
        yield owner_token

    finally:
        if acquired:
            # Atomic release: only delete if owner_token still matches!
            result = redis_client.eval(RELEASE_LUA, 1, lock_key, owner_token)
            if result == 1:
                print(f"[Lock Released] Successfully released {resource_name}")
            else:
                print(f"[Lock Warning] Lock {resource_name} expired before release; skipped deletion.")

# ==============================================================================
# PostgreSQL Advisory Lock Alternative (Strong ACID Consistency)
# ==============================================================================
def execute_with_postgres_advisory_lock(conn, lock_id: int, action_fn):
    """
    PostgreSQL session-level advisory lock.
    Guaranteed clean release upon connection close/network drop!
    """
    cursor = conn.cursor()
    # 64-bit integer lock namespace
    cursor.execute("SELECT pg_try_advisory_lock(%s);", (lock_id,))
    acquired = cursor.fetchone()[0]

    if not acquired:
        print("[Postgres Lock] Another transaction holds lock. Skipping.")
        return False

    try:
        action_fn()
        return True
    finally:
        cursor.execute("SELECT pg_advisory_unlock(%s);", (lock_id,))
```

---

## 5. Practical Hands-On Verification

### 1. Test Atomic Lock Acquisition via Redis CLI

Terminal 1: Acquire lock for 30 seconds:
```bash
redis-cli SET lock:order:8901 "worker_node_alpha" NX EX 30
```

**Output:**
```text
OK
```

Terminal 2: Attempt concurrent acquisition while Terminal 1 holds lock:
```bash
redis-cli SET lock:order:8901 "worker_node_beta" NX EX 30
```

**Output:**
```text
(nil)
```
*(Mutual exclusion holds: Terminal 2 receives `(nil)` and cannot execute).*

### 2. Verify Atomic Lua Script Safe Release

Execute atomic Lua release script to ensure you cannot delete someone else's expired lock:

```bash
# Correct Token Matches
redis-cli EVAL "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end" 1 lock:order:8901 "worker_node_alpha"
```
**Output:** `(integer) 1` *(Successfully deleted).*

```bash
# Wrong Token (Simulating Stale Release after Expiry)
redis-cli EVAL "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end" 1 lock:order:8901 "wrong_stale_token"
```
**Output:** `(integer) 0` *(Refused: Key is preserved, protecting peer worker).*

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: The Unconditional `DEL` Stale Release Disaster</strong></summary>

**Scenario:** A developer writes a distributed lock:
```python
def release_lock(key):
    redis.delete(key) # Unconditional DEL!
```
Worker A acquires the lock for 10 seconds. It encounters a slow query and takes 12 seconds. At 10 seconds, the lock expires in Redis. Worker B acquires the lock. At 12 seconds, Worker A finishes and calls `release_lock(key)`. What happens next?

*Explanation:*
Worker A deletes the lock key that is **currently held by Worker B**. Now, the lock key is completely empty. Worker C immediately acquires the lock while Worker B is actively running. You now have two concurrent processes running the critical section simultaneously.
**The Fix:** Always release locks using an atomic Lua script that compares the stored token against the worker's unique UUID before deleting.
</details>

<details>
<summary><strong>Checkpoint 2: The Redlock Algorithm & Physical Clock Drift Flaw</strong></summary>

**Scenario:** A company deploys the multi-node Redlock algorithm across 5 Redis nodes. System administrators configure NTP time synchronization. On Node 3, the hardware clock experiences a sudden 2-second forward leap. Why does this invalidate Redlock's safety?

*Explanation:*
Redlock calculates lock validity by subtracting elapsed time from TTL: $\text{validity} = \text{TTL} - (\text{now} - \text{start})$.
If a physical clock leaps forward, the node believes the lock expired much earlier than it actually did, permitting another worker to acquire the same lock on a quorum of nodes.
**The Principle:** In asynchronous distributed networks, never rely on physical wall-clock time for correctness. Use **logical clocks or monotonically increasing fencing tokens**.
</details>

<details>
<summary><strong>Checkpoint 3: PostgreSQL Transaction-Level vs. Session-Level Advisory Locks</strong></summary>

**Scenario:** You use PostgreSQL advisory locks for distributed mutual exclusion. A worker acquires `pg_advisory_lock(1001)` inside an open database transaction. During a network blip, the transaction rolls back, but the application connection pool keeps the underlying TCP connection open to reuse for other requests. Does the lock release?

*Explanation:*
No! `pg_advisory_lock` is a **session-level lock**—it lives until explicitly released or until the physical database connection closes. Reusing that pooled connection leaves the lock held forever, deadlocking other workers.
**The Fix:** For operations bound to database transactions, use `pg_advisory_xact_lock(1001)`. Transaction-level advisory locks **automatically release the microsecond the transaction commits or rolls back**, guaranteeing zero lock leaks.
</details>

---

> [!cheatsheet] Distributed Locking — Master Cheat Sheet
> ### 1. Efficiency vs. Correctness Locks
> - **Efficiency lock:** Prevents redundant work (e.g., cache rebuild); occasional overlap is harmless. Single-instance Redis `SET NX EX` + Lua release suffices.
> - **Correctness lock:** Prevents data corruption or double-billing; overlap is fatal. Requires **Fencing Tokens** verified by the target storage/DB, or consensus-backed leases (etcd/ZooKeeper).
>
> ### 2. Safe Redis Lock Primitives
> - **Acquire:** `SET lock:{resource} {unique_uuid} NX EX {ttl_seconds}`
> - **Release (Lua):** `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`
>
> ### 3. Production Safety Checklist
> - [ ] Always set a finite TTL (`NX EX`) so crashed workers cannot deadlock the fleet
> - [ ] Always verify the owner UUID inside an atomic Lua script before deleting the key
> - [ ] Enforce monotonic Fencing Tokens in the destination database/storage for correctness locks
> - [ ] Prefer `pg_advisory_xact_lock` over session-level `pg_advisory_lock` when using connection pools

---

## Interview questions

> [!interview]
> **Why is `SET lock_key true NX EX 10` followed by `DEL lock_key` unsafe in production?**  
> First, `true` does not identify the lock owner. If Worker A pauses for 12 seconds, its 10s lock expires and Worker B acquires the key; when Worker A finishes and calls `DEL`, it deletes Worker B's lock. You must store a unique per-attempt UUID and release only via an atomic Lua script that compares `GET` against that UUID.

> [!interview]
> **How can two workers hold the same Redis lock at the same time even when using `SET NX EX` and Lua release?**  
> Through a stop-the-world GC pause or VM stall. Worker 1 acquires the lock with a 10s TTL, freezes for 14s, and wakes up unaware its TTL expired. Meanwhile, Worker 2 legitimately acquires the lock. Both workers now execute the critical section simultaneously. Only **Fencing Tokens** validated by the storage layer prevent Worker 1's stale write.

> [!interview]
> **When should you use PostgreSQL `pg_advisory_xact_lock` instead of Redis for distributed locking?**  
> When the protected state already lives in PostgreSQL and you want ACID-backed mutual exclusion tied to the database transaction lifecycle—`pg_advisory_xact_lock` automatically releases on `COMMIT` or `ROLLBACK`, avoiding connection-pool lock leaks and clock-drift issues.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Distributed Locking Quiz](/practice/quiz/backend-ds-distributed-locking/).

<details>
<summary><strong>1. Why does an in-process `sync.Mutex` or `threading.Lock` fail in a Kubernetes deployment with 5 replicas?</strong></summary>

Each pod/process has its own isolated memory address space; an in-process mutex cannot coordinate threads running in other containers or hosts.
</details>

<details>
<summary><strong>2. What two flags make a Redis `SET` command an atomic lock acquisition with crash protection?</strong></summary>

`NX` (set only if the key does not exist) and `EX <seconds>` (or `PX <ms>`, automatic TTL expiration if the holder crashes).
</details>

<details>
<summary><strong>3. Why must lock ownership verification and deletion happen inside a Lua script rather than `GET` followed by `DEL`?</strong></summary>

Redis executes a Lua script atomically without interleaving other commands; a separate `GET` then `DEL` has a race window where the TTL can expire between the two calls.
</details>

<details>
<summary><strong>4. What is a Fencing Token and where is it checked?</strong></summary>

A monotonically increasing number issued by the lock service on each acquisition (`33`, `34`, …) and checked by the **destination storage/database**, which rejects writes with a token smaller than the highest token already processed.
</details>

<details>
<summary><strong>5. Why is `pg_advisory_xact_lock` safer than `pg_advisory_lock` behind PgBouncer or an application connection pool?</strong></summary>

`pg_advisory_lock` is session-level and stays held when a pooled TCP connection is returned to the pool, whereas `pg_advisory_xact_lock` releases automatically when the transaction commits or rolls back.
</details>

<details>
<summary><strong>6. Why does a sudden NTP clock jump invalidate Redlock's safety assumptions?</strong></summary>

Redlock relies on physical wall-clock elapsed time (`TTL - (now - start)`) to judge lock validity; a forward clock jump can cause a node to expire a lock prematurely while the holder is still active.
</details>

---

## Next

[03-distributed-transactions-and-two-phase-commit](../03-distributed-transactions-and-two-phase-commit/README.md)
— locks coordinate access to a single shared resource; the next problem is bigger:
how do you make a change that spans *multiple* independent services or databases
happen atomically — all commit or all abort? The next module examines two-phase
commit, the coordinator it requires, why it scales poorly, and — crucially — when
you actually need it versus when you're about to reach for the saga pattern
instead.
