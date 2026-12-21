# Replication and Sharding: Read Replicas & Horizontal Partitioning

<!-- hero: hld -->
**Track 04: Databases & Data Layer · Lesson 9 of 12** · Prerequisites: [01-acid-and-cap-theorem](../01-acid-and-cap-theorem/README.md), [07-query-optimization-and-connection-pooling](../07-query-optimization-and-connection-pooling/README.md)

> [!sixty]
> 1. **Read replicas scale reads; sharding scales writes and storage.** Replicas still funnel 100% of writes through one primary, whereas sharding splits data and write load across $N$ independent primaries.
> 2. **Async replication lag breaks immediate post-write reads.** Without Read-Your-Own-Writes (RYOW) pinning, a user who updates their profile on Primary and refreshes onto a lagging replica sees old data.
> 3. **Pin mutating users to Primary for 5–10 seconds.** Recording `last_write_ts` in an `HttpOnly` cookie or Redis lets 98% of reads use replicas while writers always see their own updates.
> 4. **Never shard on monotonic keys like `created_at`.** Range sharding on timestamps sends 100% of new writes to the newest shard; use high-cardinality uniform keys like `hash(tenant_id) % N`.
> 5. **Async failover loses uncommitted WAL; declarative partitioning prunes local tables.** Financial ledgers need `synchronous_commit = on`, while large single-node tables benefit from `PARTITION BY RANGE` pruning.

> [!TIP]
> **The Golden Rule:** Replicas scale **reads**; sharding scales **writes and storage**. In asynchronous leader-follower replication, replicas always experience replication lag. To guarantee a user never sees stale data after an update, enforce **Read-Your-Own-Writes (RYOW)** consistency: route reads to the primary database for 5–10 seconds after any write operation.

## Roadmap

Adding read replicas without lag-aware routing causes phantom "my save didn't work" bugs, while picking the wrong shard key creates a single hot shard that melts under load.

After this lecture you will be able to:
- Decide when to use Read Replication, Declarative Table Partitioning, or Horizontal Sharding.
- Implement Read-Your-Own-Writes (RYOW) session pinning to eliminate stale reads under async replication lag.
- Choose high-cardinality shard keys (`hash(tenant_id)`) that avoid monotonic hotspotting and scatter-gather joins.
- Contrast asynchronous vs. synchronous replication (`synchronous_commit = on`) for zero-data-loss failover.

> [!key]
> Scale reads with lag-monitored replicas and RYOW primary pinning, scale single-node tables with declarative partitioning, and scale writes with uniform-hash sharding—using synchronous standbys where zero data loss is mandatory.

---

## 1. Visual Mental Model: Read/Write Split & Read-Your-Own-Writes (RYOW)

In read-heavy architectures, writes route to the primary while read queries load-balance across replicas. The RYOW router pins the specific mutating user to the primary briefly to eliminate stale read anomalies.

#### Write & Async Replication Flow

```mermaid
flowchart LR
    W["Write (POST/PUT)"] --> Primary[("Postgres Primary")]
    Primary -->|"Async WAL (~50ms)"| R1[("Replica 1")]
    Primary -->|"Async WAL (~50ms)"| R2[("Replica 2")]

    classDef primary fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef replica fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    class Primary primary;
    class R1,R2 replica;
```

#### Read & RYOW Routing Flow

```mermaid
flowchart TD
    R["Read (GET)"] --> Check{"Wrote < 5s ago?"}
    Check -- "Yes (RYOW)" --> P[("Primary")]
    Check -- "No" --> LB["Replica LB"]
    LB --> Replicas[("Replicas 1..N")]

    classDef primary fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef replica fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef check fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    class P primary;
    class Replicas replica;
    class Check,LB check;
```

> [!model]
> Think of **Read Replication** like **printing extra copies of a live newspaper**: more readers can read at once, but there is a delivery delay (replication lag) after each breaking edit. **Sharding** is **splitting an encyclopedia across 10 separate libraries** by key—each library handles its own edits, but cross-library lookups are expensive.

> [!pitfall]
> **Sharding on `created_at` or routing all `GET` requests blindly to replicas.** Monotonic shard keys funnel 100% of current writes onto one hot shard, while unpinned `GET` routing after a `POST` shows users stale pre-update data during replication lag.

---

## 2. Horizontal Scaling Architecture Comparison: Replication vs Sharding

| Dimension | Read Replication | Horizontal Database Sharding |
| :--- | :--- | :--- |
| **Problem Solved** | Read query volume exceeds primary CPU capacity | Total data size exceeds disk space, or write volume exceeds 1 node I/O |
| **Write Scalability** | **Zero:** All writes must funnel through the single primary | **Linear:** Writes split across $N$ independent primary shards |
| **Data Distribution** | Every node holds 100% of the entire dataset | Each shard holds a disjoint subset ($1/N$) of the data |
| **Query Complexity** | Normal SQL joins, transactions, and foreign keys work unchanged | Cross-shard joins are disabled; distributed transactions require 2PC or Sagas |
| **Failover / HA** | Promote a replica to become new primary in $<30\text{s}$ | Each shard requires its own replica set for high availability |
| **Operational Overhead** | Low to moderate | High: Requires consistent hashing, rebalancing, and shard routing proxy |

---

## 3. Production War Story: The Replication Lag Stale Profile Bug

### The Incident
A social networking platform with 5,000,000 daily active users enabled read replicas to offload 90% of database traffic. 

A user updated their account bio and avatar image:
1. `POST /v1/profile` executed an `UPDATE users SET bio = ...` on the primary database $\rightarrow$ Committed successfully.
2. The user's browser immediately redirected to `GET /v1/profile` to render the updated page.
3. The load balancer routed the `GET` request to `replica-03`.
4. Because the primary was under a burst of batch analytics writes, `replica-03` had a **1.4-second replication lag**.
5. The replica returned the *old* bio and old avatar image.
6. Believing their save had failed, the user frantically re-typed their changes and submitted the form four more times, filing a critical bug report: *"Profile updates are completely broken."*

```mermaid
sequenceDiagram
    autonumber
    participant API as API Router
    participant Primary as Postgres Primary
    participant Replica as Read Replica (1.4s lag)

    Note over API: User submits POST /v1/profile
    API->>Primary: UPDATE users SET bio = 'Senior Eng'
    Primary-->>API: Committed to Primary WAL
    Note over API: User redirects to GET /v1/profile
    API->>Replica: SELECT bio FROM users WHERE id = 42
    Note over Replica: WAL 1.4s behind, still has old bio!
    Replica-->>API: bio = 'Junior Dev' (Stale!)
```

### The Root Cause
1. **Unconditional Read Routing:** The API router routed all `GET` requests to replicas without tracking whether the current user had just performed a write.
2. **Replication Lag Invisibility:** The application lacked Read-Your-Own-Writes (RYOW) session stickiness.

### The Verified Fix
- **Read-Your-Own-Writes (RYOW) Session Pinning:** On any mutating request (`POST`/`PUT`/`DELETE`), set a short-lived `HttpOnly` cookie or Redis timestamp (`last_write_ts`) and route that user's reads to the **Primary** for 5 seconds:
  ```go
  // Pin reader to Primary for 5 seconds after any write by this user
  if time.Now().Unix()-lastWriteTs < 5 {
      return cluster.Primary
  }
  return cluster.NextReplica()
  ```
- **Result:** Mutating users immediately see their own updates from the primary, while 98% of read traffic continues scaling horizontally across read replicas.

---

## 3.5 Production Anti-Patterns & Pitfalls

| Anti-Pattern / Mistake | Production Symptom | Verified Fix |
| :--- | :--- | :--- |
| **Unconditional `GET` Routing to Replicas** | Users see stale data right after saving a profile or order | Enforce **RYOW pinning** (5–10s primary stickiness) after every write. |
| **Sharding on `created_at` (Monotonic Key)** | 100% of new writes slam the newest shard while old shards sit idle | Shard on high-cardinality uniform keys (`hash(tenant_id) % N`). |
| **Async Replication for Financial Ledgers** | Primary crash before WAL flush permanently loses committed payments | Enable `synchronous_commit = on` with at least one synchronous standby. |
| **Ignoring Replica Lag in Health Checks** | Load balancer sends traffic to a replica lagging 60 seconds behind | Evict replicas from LB pool when `pg_last_xact_replay_timestamp()` lag > 2s. |
| **Cross-Shard `JOIN`s in Scatter-Gather** | Queries fan out to all $N$ shards, multiplying tail latency | Co-locate related tables by the same shard key (`tenant_id`). |

---

## 4. Multi-Language Production Implementation

### Go: Context-Aware Dual Database Router (Primary vs Replica)

```go
package main

import (
	"context"
	"database/sql"
	"errors"
	"log/slog"
	"net/http"
	"time"

	_ "github.com/lib/pq"
)

type DBCluster struct {
	Primary  *sql.DB
	Replicas []*sql.DB
	nextIdx  uint64
}

type RouterContextKey struct{}

func (c *DBCluster) GetReader(ctx context.Context) *sql.DB {
	// If context has ForcePrimary flag (from recent write), return Primary
	if force, ok := ctx.Value(RouterContextKey{}).(bool); ok && force {
		return c.Primary
	}

	// Otherwise, round-robin load balance across replicas
	if len(c.Replicas) == 0 {
		return c.Primary
	}
	idx := c.nextIdx % uint64(len(c.Replicas))
	c.nextIdx++
	return c.Replicas[idx]
}

func (c *DBCluster) GetWriter() *sql.DB {
	return c.Primary
}

// RYOWMiddleware detects recent writes via cookie and pins reader to Primary
func RYOWMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		forcePrimary := false

		if cookie, err := r.Cookie("last_write_ts"); err == nil {
			var writeTime int64
			_, _ = fmt.Sscanf(cookie.Value, "%d", &writeTime)
			// Pin to primary for 5 seconds after write
			if time.Now().Unix()-writeTime < 5 {
				forcePrimary = true
			}
		}

		ctx := context.WithValue(r.Context(), RouterContextKey{}, forcePrimary)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}
```

---

### Node.js (TypeScript): Primary/Replica Query Routing with RYOW Cookie

```typescript
import { Pool } from 'pg';
import { Request, Response, NextFunction } from 'express';

const primaryPool = new Pool({ connectionString: process.env.PRIMARY_DB_URL });
const replicaPool = new Pool({ connectionString: process.env.REPLICA_DB_URL });

export class ClusteredDB {
  static getClient(req: Request) {
    const lastWrite = req.cookies?.['last_write'];
    const now = Date.now();

    // If client wrote within the last 5,000ms, read from PRIMARY to prevent stale reads
    if (lastWrite && now - parseInt(lastWrite, 10) < 5000) {
      return primaryPool;
    }

    // Otherwise, route to Read Replica
    return req.method === 'GET' ? replicaPool : primaryPool;
  }
}

// Write Handler: Updates Primary and sets RYOW cookie
export async function updateProfileHandler(req: Request, res: Response) {
  const { userId, bio } = req.body;

  await primaryPool.query('UPDATE users SET bio = $1 WHERE id = $2', [bio, userId]);

  // Set 5-second RYOW cookie
  res.cookie('last_write', Date.now().toString(), {
    maxAge: 5000,
    httpOnly: true,
    sameSite: 'lax',
  });

  res.json({ status: 'updated' });
}
```

---

### Python: FastAPI Native Postgres Declarative Table Partitioning

```python
import asyncpg
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="Partitioned Storage API")
db_pool: asyncpg.Pool = None

@app.on_event("startup")
async def startup():
    global db_pool
    db_pool = await asyncpg.create_pool("postgresql://postgres:pass@localhost:5432/events_db")
    
    # Declarative Range Partitioning by Year
    async with db_pool.acquire() as conn:
        await conn.execute("""
            CREATE TABLE IF NOT EXISTS audit_logs (
                id BIGSERIAL,
                created_at TIMESTAMPTZ NOT NULL,
                tenant_id TEXT NOT NULL,
                action TEXT NOT NULL,
                PRIMARY KEY (id, created_at)
            ) PARTITION BY RANGE (created_at);

            -- Sub-partition for 2026
            CREATE TABLE IF NOT EXISTS audit_logs_2026 PARTITION OF audit_logs
                FOR VALUES FROM ('2026-01-01 00:00:00') TO ('2027-01-01 00:00:00');
        """)

@app.get("/v1/audit-logs")
async def get_logs(start_date: str, end_date: str):
    # PostgreSQL performs Partition Pruning: Scans ONLY audit_logs_2026!
    query = """
        SELECT id, tenant_id, action, created_at 
        FROM audit_logs 
        WHERE created_at >= $1::timestamptz AND created_at < $2::timestamptz
        LIMIT 50;
    """
    async with db_pool.acquire() as conn:
        rows = await conn.fetch(query, start_date, end_date)
        return [dict(r) for r in rows]
```

---

## 5. Practical Hands-On Verification Matrix

### Step 1: Query Partitioned Table with Pruning Verification
Execute inside `psql` to verify partition pruning:
```sql
EXPLAIN SELECT * FROM audit_logs WHERE created_at >= '2026-06-01' AND created_at < '2026-07-01';
```
**Expected Output:**
```text
Append  (cost=0.00..25.88 rows=12 width=48)
  ->  Seq Scan on audit_logs_2026 audit_logs_1  (cost=0.00..25.88 rows=12 width=48)
        Filter: ((created_at >= '2026-06-01 00:00:00+00'::timestamptz) AND (created_at < '2026-07-01 00:00:00+00'::timestamptz))
```
*(Notice that other year partitions are completely excluded from the query plan!)*

---

## 6. Operational Verification Quizzes

<details>
<summary><b>Checkpoint 1: The Cascading Failure of Read Replica Lag</b></summary>

**Scenario:** A company's primary database processes 2,000 writes/sec. A read replica falls 45 seconds behind due to a long-running reporting query on the replica. The application load balancer continues sending user read traffic to that lagging replica. What happens?

**Correct Analysis:** Users experience severe state desynchronization (e.g. balance transfers, comments, and profile edits appear to have disappeared). More dangerously, if the replica is placed in an automatic health check group, health checkers monitoring replication delay (`EXTRACT(EPOCH FROM now() - pg_last_xact_replay_timestamp())`) must remove the lagging replica from the active pool. If the replica is evicted, all read load slams into remaining replicas, potentially triggering a cascading replica collapse.
</details>

<details>
<summary><b>Checkpoint 2: The Choice of Shard Key in High-Scale Architectures</b></summary>

**Scenario:** An architect shards an e-commerce database on `created_at` (Range Sharding by month). Within 3 weeks, Shard 1 (current month) is operating at 100% CPU and disk utilization while older shards are 99% idle. What design flaw caused this?

**Correct Analysis:** Hotspotting / Uneven Shard Distribution. Range sharding on monotonically increasing timestamps causes 100% of current writes and reads to target the single shard handling the current date. Shard keys should have high cardinality and even distribution—such as **Hash Sharding on `customer_id` or `tenant_id` (`hash(tenant_id) % num_shards`)**—so write traffic is uniformly spread across all physical shards.
</details>

<details>
<summary><b>Checkpoint 3: The Danger of Asynchronous Failover (Data Loss)</b></summary>

**Scenario:** A primary database server experiences a sudden hardware power failure. Automated orchestrator promotes the closest read replica to become the new primary. After promotion, it is discovered that 1.2 seconds of committed payments are missing. Why?

**Correct Analysis:** Asynchronous Replication Lag. In asynchronous replication, the primary commits transactions locally to its own Write-Ahead Log (WAL) and sends a success confirmation to the client *before* the WAL records are confirmed received by the replicas. If the primary crashes before WAL segments are transmitted over the network, those transactions are lost forever upon replica promotion. Zero-data-loss failover requires **Synchronous Replication (`synchronous_commit = on`)** with at least one standby replica.
</details>

---

## Download Printable Reference & Diagrams

Download the notes for each video on this page as a printable PDF, with every diagram and interview questions: [SD-E-019: Leader-Follower Replication](/notes/system-design/SD-E-019.pdf), [SD-E-020: Read Replicas & Replication Lag](/notes/system-design/SD-E-020.pdf), [SD-E-021: Multi-Leader & Leaderless Replication](/notes/system-design/SD-E-021.pdf), [SD-E-022: Database Sharding Fundamentals](/notes/system-design/SD-E-022.pdf), [SD-E-023: Range vs Hash Partitioning](/notes/system-design/SD-E-023.pdf), [SD-E-024: Rebalancing & Hot Partitions](/notes/system-design/SD-E-024.pdf), [SD-E-025: Secondary Indexes in Partitioned Data](/notes/system-design/SD-E-025.pdf), [SD-E-026: Postgres Table Partitioning](/notes/system-design/SD-E-026.pdf), [SD-E-027: Distributed ID Generation](/notes/system-design/SD-E-027.pdf), [SD-E-032: Distributed SQL Explained](/notes/system-design/SD-E-032.pdf). Each section in one file: [Phase 2, Databases (PDF)](/notes/system-design/Phase2_Databases_Notes.pdf).

---

> [!cheatsheet] Replication & Sharding — Master Cheat Sheet
> ### 1. Scaling Axis
> - **Read Replicas:** Scales read QPS; 100% of writes still hit Primary; normal SQL joins work.
> - **Declarative Partitioning (`PARTITION BY RANGE`):** Single-node table pruning (`EXPLAIN` shows only matching child partitions).
> - **Horizontal Sharding:** Scales write QPS & storage ($1/N$ data per shard); co-locate related tables by shard key.
>
> ### 2. Consistency & Lag Controls
> - **RYOW Pinning:** Set `last_write_ts` cookie/Redis key on write; route that user's `GET`s to Primary for 5–10s.
> - **Lag Eviction:** Remove replicas from LB when `pg_last_xact_replay_timestamp()` lag > 2s.
> - **Zero Data Loss:** Use `synchronous_commit = on` with at least one sync standby for financial ledgers.
>
> ### 3. Scaling Checklist
> - [ ] Pin mutating users to Primary for 5–10s (RYOW) after `POST`/`PUT`/`DELETE`
> - [ ] Monitor `pg_last_xact_replay_timestamp()` lag and evict severely lagging replicas
> - [ ] Shard on uniform high-cardinality keys (`hash(tenant_id)`), never monotonic `created_at`
> - [ ] Exhaust read replicas, PgBouncer, and declarative partitioning before sharding

---

## Interview questions

> [!interview]
> **A user updates their profile and immediately refreshes the page, only to see their old bio. Why does this happen and how do you fix it?**  
> The `POST` updated the Primary, but the immediate `GET` was routed to an asynchronous read replica lagging by e.g. 1.4 seconds. Fix it with Read-Your-Own-Writes (RYOW) pinning: record a `last_write_ts` cookie or Redis timestamp on any mutation and route that user's reads to the Primary for 5–10 seconds.

> [!interview]
> **Why is sharding an e-commerce database by `created_at` (month) a bad idea?**  
> Monotonic timestamps create a hot partition: 100% of new inserts and recent-order reads hit the single current-month shard at 100% CPU while older shards sit idle. Hash-sharding on `tenant_id` or `customer_id` spreads writes evenly across all shards.

> [!interview]
> **When you promote an asynchronous read replica after a primary power failure, why can 1.2 seconds of committed payments vanish?**  
> In async replication, the primary confirms `COMMIT` to clients after writing its local WAL, before WAL segments finish shipping over the network to replicas. Preventing data loss on failover requires synchronous replication (`synchronous_commit = on`) to at least one standby.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Replication & Sharding Quiz](/practice/quiz/backend-db-replication-and-sharding/).

<details>
<summary><strong>1. What is the fundamental difference between what Read Replicas scale vs what Sharding scales?</strong></summary>

Read Replicas scale **read throughput** (every node holds 100% of the data, and all writes still hit one Primary). Sharding scales **write throughput and storage** (each shard holds $1/N$ of the data and handles writes independently).
</details>

<details>
<summary><strong>2. How does Read-Your-Own-Writes (RYOW) routing prevent stale profile reads?</strong></summary>

After a user executes a write (`POST`/`PUT`/`DELETE`), the router pins that user's read requests to the **Primary** for 5–10 seconds via an `HttpOnly` cookie or Redis timestamp, then resumes routing to replicas.
</details>

<details>
<summary><strong>3. Why should load-balancer health checks inspect <code>pg_last_xact_replay_timestamp()</code>?</strong></summary>

To detect replicas that have fallen behind (e.g., > 2 seconds lag) and evict them from the read pool before users see severely stale state.
</details>

<details>
<summary><strong>4. What happens in PostgreSQL when you query a <code>PARTITION BY RANGE (created_at)</code> table with a June 2026 date filter?</strong></summary>

PostgreSQL performs **Partition Pruning**: `EXPLAIN` shows it scans only `audit_logs_2026` and skips all other year partitions completely.
</details>

<details>
<summary><strong>5. Why are cross-shard SQL <code>JOIN</code>s avoided in sharded architectures?</strong></summary>

Cross-shard joins require scatter-gather network fan-out across all $N$ shards, multiplying tail latency and breaking single-node ACID guarantees. Co-locate related tables by the same shard key (`tenant_id`).
</details>

<details>
<summary><strong>6. What setting is required in PostgreSQL to guarantee zero data loss during an unexpected primary crash and replica failover?</strong></summary>

Synchronous replication (`synchronous_commit = on`) with at least one synchronous standby replica confirming WAL receipt before `COMMIT` returns.
</details>

---

## Further Reading & Sources

- [PostgreSQL Documentation: Chapter 27. High Availability, Load Balancing, and Replication](https://www.postgresql.org/docs/current/high-availability.html)
- [PostgreSQL Documentation: Table Partitioning](https://www.postgresql.org/docs/current/ddl-partitioning.html)
- [Martin Kleppmann: Designing Data-Intensive Applications (Chapter 5: Replication & Chapter 6: Partitioning)](https://dataintensive.net/)

---

## Next Steps

Advance to the next module:
[../09-olap-and-data-warehousing/README.md](../09-olap-and-data-warehousing/README.md)
Explore transactional vs analytical systems: OLTP vs OLAP, Columnar storage (Parquet, ClickHouse, BigQuery), and Change Data Capture (CDC with Debezium).
