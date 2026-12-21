# Query Optimization and Connection Pooling: EXPLAIN Plans & PgBouncer

<!-- hero: hld -->
**Track 04: Databases & Data Layer · Lesson 8 of 12** · Prerequisites: [03-schema-design-and-indexing](../03-schema-design-and-indexing/README.md), [05-orms-and-migrations](../05-orms-and-migrations/README.md)

> [!sixty]
> 1. **More DB connections degrade throughput, not improve it.** PostgreSQL forks an OS process (~10 MB RAM) per connection; thousands of active connections cause OOM kills and CPU context-switch thrashing.
> 2. **Size physical DB pools near `(CPU Cores * 2) + Effective Spindles`.** Use PgBouncer in `transaction` pooling mode to multiplex 15,000 pod connections down to ~48 physical PostgreSQL connections.
> 3. **Always release pooled connections in `finally` / `async with`.** Unhandled exceptions that skip `client.release()` leak pool slots until the service starves with 500 errors.
> 4. **Diagnose slow SQL with `EXPLAIN (ANALYZE, BUFFERS)`.** Compare `Seq Scan` vs `Index Scan` vs `Index Only Scan` and watch `shared hit` (RAM) vs `read` (disk) buffers.
> 5. **Replace deep `OFFSET` pagination with keyset (cursor) pagination.** `OFFSET 100000` forces Postgres to scan and discard 100,000 rows per request, whereas `WHERE id > :last_seen_id` jumps in $O(\log N)$.

> [!TIP]
> **The Golden Rule:** More database connections do **not** increase throughput—they degrade it through CPU context switching and RAM exhaustion. Size your application pool conservatively using the hardware formula: $\text{Connections} = (\text{CPU Cores} \times 2) + \text{Effective Spindles}$. Always use an external connection pooler like **PgBouncer** in transaction pooling mode for high-scale microservices, and diagnose slow queries using **`EXPLAIN (ANALYZE, BUFFERS)`**.

## Roadmap

Autoscaling Kubernetes pods from 40 to 450 instances without a connection pooler can OOM-kill your primary database in 90 seconds—even when every SQL query is fast.

After this lecture you will be able to:
- Size database connection pools using hardware core counts and deploy PgBouncer in transaction pooling mode.
- Explain why PostgreSQL's process-per-connection model fails at 10,000+ direct connections and how to avoid transaction-mode prepared-statement traps.
- Read `EXPLAIN (ANALYZE, BUFFERS)` plans (`Seq Scan`, `Index Scan`, `Index Only Scan`, `Bitmap Heap Scan`, `shared hit` vs `read`).
- Prevent connection leaks with `try-finally` / context managers and replace deep `OFFSET` pagination with keyset cursors.

> [!key]
> Multiplex high-concurrency microservice connections through PgBouncer down to a core-matched physical pool, guard every checkout with `finally` release, and tune queries with `EXPLAIN (ANALYZE, BUFFERS)` and keyset pagination.

---

## 1. Visual Mental Model: Connection Pool Architecture with PgBouncer

Opening a direct connection to PostgreSQL requires a full TCP handshake, TLS negotiation, authentication, and a dedicated backend OS process fork consuming 5–10 MB of RAM. Placing an external connection pooler like PgBouncer in front multiplexes thousands of transient client connections over a compact pool of physical connections.

```mermaid
flowchart TD
    Pods["100 API Microservice Pods\n(20 pool conns each)"] -->|"2,000 Client Conns"| PB["PgBouncer (Transaction Mode)\nMultiplexes client transactions"]
    PB -->|"36 Physical Conns"| PhysicalPool["PostgreSQL Primary (16 vCPUs)\n1:1 core match, zero context thrash"]

    classDef app fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef pooler fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    classDef db fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;

    class Pods app;
    class PB pooler;
    class PhysicalPool db;
```

> [!model]
> Think of **PgBouncer in transaction mode** as a **busy restaurant host stand**: 2,000 diners (app pods) may be waiting in the lobby, but only 48 waiters (physical Postgres backend processes) serve tables—the moment a diner finishes one course (transaction), that waiter is immediately freed for the next diner.

> [!pitfall]
> **Setting `max_connections = 1000+` directly on PostgreSQL or forgetting `finally: client.release()`.** Thousands of forked Postgres processes exhaust RAM and thrash CPU caches, while a single leaked connection path starves the pool after a handful of errors.

---

## 2. Reading `EXPLAIN (ANALYZE, BUFFERS)` Plans

When tuning slow queries, `EXPLAIN (ANALYZE, BUFFERS)` reveals exact execution bottlenecks:

```sql
EXPLAIN (ANALYZE, BUFFERS) 
SELECT id, total_cents FROM orders WHERE customer_id = 42;
```

```text
                                                    QUERY PLAN
------------------------------------------------------------------------------------------------------------------
 Index Scan using idx_orders_customer on orders  (cost=0.43..8.45 rows=2 width=16)
                                                 (actual time=0.024..0.028 rows=3 loops=1)
   Index Cond: (customer_id = 42)
   Buffers: shared hit=4 read=0
 Planning Time: 0.12 ms
 Execution Time: 0.05 ms
```

### Key Execution Node Interpretation Guide

| Node Type | Cost Profile | Diagnosis & Action Required |
| :--- | :--- | :--- |
| **`Seq Scan`** | High ($O(N)$) | Full table scan. If filtering a small subset of rows, add an index. |
| **`Index Scan`** | Low ($O(\log N)$) | Traverses B-Tree, then reads matching pages from heap table. |
| **`Index Only Scan`** | **Lowest** ($O(\log N)$) | Answers query entirely from index leaf nodes; zero heap table fetches (`Heap Fetches: 0`). |
| **`Bitmap Heap Scan`** | Moderate | Index finds many scattered rows; creates a memory bitmap to visit table blocks in physical order. |
| **`Nested Loop`** | Fast for small datasets | Loops over inner table for each outer row. Efficient when outer set is small and inner table is indexed. |
| **`Hash Join`** | Fast for large datasets | Builds an in-memory hash table of smaller relation, probes it with larger relation. |
| **`shared hit vs read`** | Memory vs Disk | `hit`: read from RAM buffer cache ($<0.01\text{ms}$). `read`: fetched from physical NVMe disk. |

---

## 3. Production War Story: The 10,000 Process Fork Outage

### The Incident
A fast-growing SaaS application operated 40 microservices on Kubernetes. During a marketing campaign, Kubernetes Horizontal Pod Autoscaler (HPA) automatically scaled the service pods from 40 to 450 instances.

Each application container initialized its own connection pool with `max_connections = 25`. Within 90 seconds:
1. $450 \text{ pods} \times 25 \text{ connections} = \mathbf{11,250 \text{ concurrent connections}}$ opened to the PostgreSQL primary.
2. PostgreSQL (which forks an entire operating system process per connection) attempted to spawn 11,250 backend worker processes.
3. Memory consumption spiked: each process required 10 MB of RAM, instantly consuming 112 GB of memory on a 64 GB database instance.
4. The Linux kernel Out-Of-Memory (OOM) killer awoke and forcibly killed the PostgreSQL master process (`postmaster`).
5. Every microservice pod threw `500 Internal Server Error` and went down for 40 minutes while database crash recovery ran.

```mermaid
sequenceDiagram
    autonumber
    participant Pods as 450 API Pods
    participant DB as Postgres (64GB)
    participant OOM as Linux OOM Killer

    Note over Pods: K8s HPA scales 40 -> 450 pods
    Pods->>DB: Open 11,250 TCP connections (450 x 25)
    Note over DB: Forks 11,250 processes (~112GB RAM)<br/>Exceeds 64GB hardware limit!
    OOM->>DB: SIGKILL 'postmaster'
    DB-->>Pods: Connection Refused (40m Blackout)
```

### The Root Cause
1. **Unbounded Connection Scaling:** Sizing pools at the application tier without an external proxy caused connection counts to scale linearly with container instances.
2. **PostgreSQL Process Model:** PostgreSQL is process-based, not thread-based; thousands of connections cause severe kernel memory exhaustion and CPU context switching thrash.

### The Verified Fix
- **Deploy PgBouncer in Transaction Pooling Mode:** Placed PgBouncer between Kubernetes pods and PostgreSQL, capping physical backend connections to **48** (matching 16 vCPUs $\times 3$):
  ```ini
  ; /etc/pgbouncer/pgbouncer.ini
  [pgbouncer]
  pool_mode = transaction
  max_client_conn = 15000
  default_pool_size = 48
  reserve_pool_size = 5
  server_idle_timeout = 300
  ```
- **Result:** PgBouncer comfortably absorbed 15,000 incoming pod connections, multiplexing them into 48 dedicated physical connections with average query latencies dropping by **70%**.

---

## 3.5 Production Anti-Patterns & Pitfalls

| Anti-Pattern / Mistake | Production Symptom | Verified Fix |
| :--- | :--- | :--- |
| **Setting `max_connections = 1000+` on Postgres** | RAM exhaustion (10MB/proc), CPU context-switch thrashing, OOM crash | Cap DB connections near `(Cores × 2) + Spindles` and multiplex via PgBouncer. |
| **Missing `finally: client.release()`** | Unhandled exceptions leak connections until pool starves with 500 errors | Always wrap acquisitions in `try-finally` or `async with db_pool.acquire()`. |
| **Using `SELECT *` on Wide Tables** | Forces heap table lookups and prevents fast `Index Only Scan` | Select only needed columns and use covering indexes (`INCLUDE (col)`). |
| **Deep `OFFSET 100000` Pagination** | Postgres scans and discards 100,000 rows on every page request | Use **Keyset (Cursor) Pagination**: `WHERE id > :last_seen_id ORDER BY id LIMIT 50`. |
| **Prepared Statements in `transaction` Mode** | `prepared statement does not exist` errors across pooled clients | Disable unnamed/server-side prepared statements or use `prepare_threshold=None`. |

---

## 4. Multi-Language Production Implementation

### Go: Tuned `database/sql` Connection Pool Configuration

```go
package main

import (
	"context"
	"database/sql"
	"log/slog"
	"net/http"
	"time"

	_ "github.com/lib/pq"
)

func InitOptimizedDB(connStr string) (*sql.DB, error) {
	db, err := sql.Open("postgres", connStr)
	if err != nil {
		return nil, err
	}

	// Sizing Rules for Production:
	// MaxOpenConns = (Available DB Cores * 2) / Number of App Pods
	db.SetMaxOpenConns(25)

	// MaxIdleConns = Keep warm connections ready (typically equal or slightly lower than MaxOpen)
	db.SetMaxIdleConns(25)

	// ConnMaxLifetime = Force periodic reconnection to allow DNS rotation & prevent stale memory leaks
	db.SetConnMaxLifetime(30 * time.Minute)

	// ConnMaxIdleTime = Close connections idle for longer than 5 minutes to release server RAM
	db.SetConnMaxIdleTime(5 * time.Minute)

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	if err := db.PingContext(ctx); err != nil {
		return nil, err
	}

	slog.Info("Connection pool initialized with hardened production settings")
	return db, nil
}
```

---

### Node.js (TypeScript): Pool Configuration & Connection Leak Defense

```typescript
import { Pool, PoolClient } from 'pg';

export const pgPool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,                       // Max active connections per container
  idleTimeoutMillis: 30000,      // Close idle connections after 30s
  connectionTimeoutMillis: 2000, // Abort request if connection cannot be acquired in 2s
  maxLifetimeSeconds: 1800,      // Recycle connections every 30m
});

// Guard against connection leaks using try-finally wrapper
export async function withTransaction<T>(callback: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pgPool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    // CRITICAL: Always release back to pool to prevent connection leaks!
    client.release();
  }
}
```

---

### Python: FastAPI Asyncpg Pool Tuning & Context Lifecycles

```python
import asyncpg
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI(title="Optimized Connection Pool API")
db_pool: asyncpg.Pool = None

@app.on_event("startup")
async def startup():
    global db_pool
    # Production asyncpg pool configuration
    db_pool = await asyncpg.create_pool(
        dsn="postgresql://postgres:pass@localhost:5432/app_db",
        min_size=5,             # Minimum warm connections
        max_size=20,            # Maximum pool slots per worker
        max_queries=50000,      # Recycle connection after 50k queries to eliminate leaks
        max_inactive_connection_lifetime=300.0, # Close idle after 5 mins
        command_timeout=5.0,    # Default statement timeout
    )

@app.get("/v1/health/db")
async def db_health():
    async with db_pool.acquire() as conn:
        val = await conn.fetchval("SELECT 1")
        # Pool stats
        return {
            "status": "healthy",
            "free_connections": db_pool.get_idle_size(),
            "total_connections": db_pool.get_size(),
        }
```

---

## 5. Practical Hands-On Verification Matrix

### Step 1: Healthcheck Pool Allocation
```bash
curl.exe -i http://localhost:8000/v1/health/db
```
**Expected Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "status": "healthy",
  "free_connections": 18,
  "total_connections": 20
}
```

---

## 6. Operational Verification Quizzes

<details>
<summary><b>Checkpoint 1: The Connection Leak Disaster (Missing finally Release)</b></summary>

**Scenario:** A route handler acquires a database connection, executes an SQL query, and throws an unhandled validation error before calling `client.release()`. What happens to the backend after 20 similar errors occur?

**Correct Analysis:** Complete Connection Pool Starvation. Every unhandled exception that bypasses `client.release()` leaves an open connection checked out of the pool indefinitely. Once all 20 connections in the pool are leaked, subsequent requests hang waiting for a connection until timing out with `connectionTimeoutMillis exceeded` (`500 Internal Server Error`). All database operations must be wrapped in `try-finally` blocks (or context managers) to guarantee releases.
</details>

<details>
<summary><b>Checkpoint 2: The Fallacy of Setting Max Connections to 1,000</b></summary>

**Scenario:** A team runs a 16-core database server with SSD storage. Under peak load, queries are slow. The developer changes `max_connections` from 50 to 1,000, believing "more connections means more concurrent work". Throughput immediately plummets by 65%. Why?

**Correct Analysis:** CPU Context Switching and Cache Invalidation. A 16-core CPU can only execute 16 computational instructions simultaneously. When 1,000 active connections compete for 16 CPU cores, the OS kernel spends most of its CPU cycles thrashing between process context switches, flushing L1/L2/L3 CPU caches, and arbitrating disk locks rather than executing query logic. Sizing the connection pool close to the CPU core count maximizes hardware throughput.
</details>

<details>
<summary><b>Checkpoint 3: PgBouncer Session vs Transaction Pooling Modes</b></summary>

**Scenario:** A company enables PgBouncer in `transaction` pooling mode. The application uses `SET timezone = 'UTC'` and prepared statements (`PREPARE stmt`). Strange bugs appear where prepared statements fail with `prepared statement does not exist`. Why?

**Correct Analysis:** Connection Disassociation. In `transaction` pooling mode, PgBouncer assigns a physical connection to a client only for the duration of a single transaction. Once the transaction commits, the physical connection is returned to the pool and may be handed to a completely different client. Session-level state (prepared statements, session variables `SET`, temporary tables) does not persist across transactions. In transaction mode, applications must use protocol-level unnamed statements or set `pool_mode = session`.
</details>

---

## Download Printable Reference & Diagrams

Download the notes for each video on this page as a printable PDF, with every diagram and interview questions: [SD-B-019: Connection Pooling & Keep-Alive](/notes/system-design/SD-B-019.pdf), [SD-E-007: SQL Query Optimization](/notes/system-design/SD-E-007.pdf), [SD-E-029: Database Connection Pooling](/notes/system-design/SD-E-029.pdf). Each section in one file: [Phase 2, Networking (PDF)](/notes/system-design/Phase2_Networking_Notes.pdf) and [Phase 2, Databases (PDF)](/notes/system-design/Phase2_Databases_Notes.pdf).

---

> [!cheatsheet] Query Optimization & Connection Pooling — Master Cheat Sheet
> ### 1. Connection Pooling & PgBouncer
> - **Formula:** `Connections = (CPU Cores * 2) + Effective Spindles`.
> - **PgBouncer `transaction` mode:** Multiplexes thousands of pod connections onto ~48 physical backends; disable server-side named prepared statements (`prepare_threshold=None`).
> - **Lifecycle Tuning:** Set `MaxOpenConns`, `ConnMaxLifetime` (30m), `ConnMaxIdleTime` (5m), and `connectionTimeoutMillis` (2s).
>
> ### 2. `EXPLAIN (ANALYZE, BUFFERS)` Guide
> - **`Index Only Scan` + `Heap Fetches: 0`:** Fastest; answered from index leaves.
> - **`shared hit` vs `read`:** RAM buffer hit (<0.01 ms) vs NVMe disk read.
> - **Keyset Pagination:** `WHERE id > :last_seen_id ORDER BY id LIMIT 50` instead of `OFFSET 100000`.
>
> ### 3. Production Optimization Checklist
> - [ ] Place PgBouncer (`pool_mode = transaction`) in front of autoscaling Kubernetes pods
> - [ ] Wrap every `pool.connect()` in `try ... finally { client.release(); }`
> - [ ] Replace deep `OFFSET` pagination and `SELECT *` with keyset cursors and explicit columns
> - [ ] Inspect `EXPLAIN (ANALYZE, BUFFERS)` for `Seq Scan` and high `shared read` counts

---

## Interview questions

> [!interview]
> **Why did autoscaling from 40 to 450 Kubernetes pods OOM-kill PostgreSQL, and how does PgBouncer fix it?**  
> Each pod opened 25 connections (`450 * 25 = 11,250` connections), and PostgreSQL forks a ~10 MB OS process per connection (~112 GB RAM on a 64 GB host), triggering the Linux OOM killer. Placing PgBouncer in `transaction` pooling mode multiplexes 15,000 client connections onto 48 physical backend connections.

> [!interview]
> **Why does `prepared statement does not exist` happen after enabling PgBouncer in `transaction` pooling mode?**  
> In `transaction` mode, a physical Postgres connection is returned to the pool after `COMMIT`/`ROLLBACK` and may serve a different client next. Session-scoped state (`PREPARE`, `SET timezone`, temp tables) disappears between transactions. Disable server-side prepared statements or use `pool_mode = session`.

> [!interview]
> **When you run `EXPLAIN (ANALYZE, BUFFERS)`, what is the difference between `shared hit` and `shared read`?**  
> `shared hit` means the 8 KB page was already in PostgreSQL's shared buffer RAM cache (<0.01 ms). `shared read` means PostgreSQL had to fetch the page from OS cache or physical NVMe disk, which is orders of magnitude slower.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Query Optimization & Connection Pooling Quiz](/practice/quiz/backend-db-query-optimization-and-pooling/).

<details>
<summary><strong>1. What is the hardware-sizing formula for physical database connections?</strong></summary>

`Connections = (CPU Cores * 2) + Effective Spindles`.
</details>

<details>
<summary><strong>2. Why does raising PostgreSQL <code>max_connections</code> from 50 to 1,000 on a 16-core host reduce throughput?</strong></summary>

1,000 active backend processes thrash 16 CPU cores with OS context switches, L1/L2/L3 cache invalidation, and lock contention instead of executing queries.
</details>

<details>
<summary><strong>3. What happens if an exception is thrown between <code>pgPool.connect()</code> and <code>client.release()</code> without a <code>finally</code> block?</strong></summary>

The connection leaks out of the pool indefinitely; once `max` connections leak, all subsequent requests hang until `connectionTimeoutMillis` triggers `500` errors.
</details>

<details>
<summary><strong>4. Why does <code>OFFSET 100000 LIMIT 50</code> degrade as tables grow, and what replaces it?</strong></summary>

PostgreSQL must scan and discard all 100,000 preceding rows on every request. Replace it with keyset (cursor) pagination: `WHERE id > :last_seen_id ORDER BY id LIMIT 50`.
</details>

<details>
<summary><strong>5. Which <code>EXPLAIN</code> node type indicates PostgreSQL answered the query without reading heap table pages?</strong></summary>

`Index Only Scan` (with `Heap Fetches: 0`).
</details>

<details>
<summary><strong>6. Why should Go's <code>SetConnMaxLifetime(30 * time.Minute)</code> be configured on production pools?</strong></summary>

Recycling connections periodically allows DNS rotation (e.g., during primary failovers) and prevents long-lived backend process memory bloat.
</details>

---

## Further Reading & Sources

- [PgBouncer Official Documentation & Architecture](https://www.pgbouncer.org/)
- [PostgreSQL Documentation: Chapter 14. Performance Tips (Using EXPLAIN)](https://www.postgresql.org/docs/current/using-explain.html)
- [HikariCP: About Pool Sizing Formula](https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing)

---

## Next Steps

Advance to the next module:
[../08-replication-and-sharding/README.md](../08-replication-and-sharding/README.md)
Explore database scaling: Leader-Follower replication, read replicas, replication lag (Read-Your-Own-Writes consistency), and horizontal sharding.
