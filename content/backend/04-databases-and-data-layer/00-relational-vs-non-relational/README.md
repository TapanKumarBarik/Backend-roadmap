# Relational vs Non-Relational Databases: Storage Engine Architecture

<!-- hero: hld -->
**Track 04: Databases & Data Layer · Lesson 1 of 12** · Prerequisites: Basic SQL familiarity, conceptual understanding of request/response flow and data persistence

> [!sixty]
> 1. **Default to relational (PostgreSQL) for core business state.** Transactional entities with foreign keys, multi-row invariants, and ad-hoc joins belong in an ACID RDBMS with schema-on-write enforcement.
> 2. **Polyglot persistence matches engine to access pattern.** Use Redis (key-value) for sub-millisecond ephemeral lookups, MongoDB (document) for polymorphic un-joined payloads, and Cassandra (wide-column) for massive write-heavy time-series ingestion.
> 3. **Schema-on-write prevents application code rot.** Relational engines reject malformed types at write time; schema-on-read shifts validation into every service handler and background worker.
> 4. **B-Tree vs. LSM-Tree governs read/write trade-offs.** Relational engines update 8 KB B-Tree pages in place (fast reads, random write I/O), whereas wide-column stores append sequentially to MemTables and immutable SSTables (massive write throughput).
> 5. **Cross-entity joins in document stores trigger N+1 storms.** Emulating relational joins in application code turns one SQL `JOIN` into dozens of sequential network roundtrips that exhaust connection pools under load.

> [!TIP]
> **The Golden Rule:** Default to **relational databases (PostgreSQL)** for transactional business data requiring strict invariants, foreign keys, and multi-entity integrity. Choose non-relational engines only when specific access patterns demand them: **Key-Value (Redis)** for sub-millisecond ephemeral caching, **Document (MongoDB)** for polymorphic un-joined payloads, and **Wide-Column (Cassandra)** for high-throughput write-heavy time-series data. Modern high-scale architectures practice **polyglot persistence**.

## Roadmap

Choosing the wrong storage engine early creates either N+1 network storms or brittle schema drift that slows every feature team for years.

After this lecture you will be able to:
- Select between relational, document, key-value, wide-column, and graph databases using access-pattern and consistency criteria.
- Contrast schema-on-write enforcement with schema-on-read flexibility and explain the long-term maintenance trade-offs.
- Explain how B-Tree page updates and LSM-Tree sequential appends affect read latency versus write throughput.
- Implement a polyglot cache-aside pattern combining PostgreSQL for transactional truth and Redis for sub-millisecond reads.

> [!key]
> Default to PostgreSQL for relational, transactional business state, and introduce specialized NoSQL engines only when a concrete access pattern—sub-millisecond caching, polymorphic documents, or massive write ingestion—demands it.

---

## 1. Visual Mental Model: Database Paradigm Taxonomy

Selecting the correct storage paradigm depends on your query access patterns, data relationships, and consistency requirements:

#### Relational vs Non-Relational Decision

```mermaid
flowchart LR
    DataReq["Storage Need"] --> RelQ{"Needs FKs &\nACID Joins?"}
    RelQ -- Yes --> Relational["Relational RDBMS\n(PostgreSQL, MySQL)"]
    RelQ -- No --> NoSQL["Non-Relational\n(See Below)"]

    classDef rdbms fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef nosql fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef check fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;

    class Relational rdbms;
    class NoSQL nosql;
    class RelQ check;
```

#### Non-Relational Paradigm Selection

```mermaid
flowchart LR
    Access{"Access Pattern?"}
    Access -- "<1ms Cache" --> KV["Key-Value (Redis)"]
    Access -- "Flexible JSON" --> Doc["Document (MongoDB)"]
    Access -- "High Write / IoT" --> Column["Wide-Column (Cassandra)"]
    Access -- "Deep Graph" --> Graph["Graph DB (Neo4j)"]

    classDef nosql fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef check fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;

    class KV,Doc,Column,Graph nosql;
    class Access check;
```

> [!model]
> Think of **PostgreSQL** as a **strictly indexed double-entry ledger** where every row references valid accounts via foreign keys, **Redis** as a **desk-side sticky note pad** for instant lookups that can be rebuilt if lost, and **Cassandra** as a **high-speed append-only flight recorder** built to absorb hundreds of thousands of writes per second.

> [!pitfall]
> **Forcing relational checkout or billing models into a document store.** Splitting `orders`, `customers`, `products`, and `discounts` into separate NoSQL collections forces application code to execute dozens of sequential roundtrips per request, collapsing connection pools during traffic spikes.

---

## 2. Technical Comparison & Architecture Matrix

| Dimension | Relational (PostgreSQL) | Document (MongoDB) | Key-Value (Redis) | Wide-Column (Cassandra) |
| :--- | :--- | :--- | :--- | :--- |
| **Primary Data Unit** | Table Rows with typed Columns | BSON / JSON Documents | String / Hashes / Sorted Sets | Partition Rows with Dynamic Columns |
| **Schema Model** | **Schema-on-write** (Strictly validated by DB engine) | **Schema-on-read** (Flexible, validated by application) | Schemaless raw bytes / data structures | Typed schema per column family |
| **Relationships & Joins** | First-class SQL `JOIN` across foreign keys | Embedded sub-documents or application-side joins | None (Client joins or separate lookups) | No cross-partition joins |
| **ACID Guarantees** | Multi-table atomic transactions | Single-document atomic; multi-document available | Multi-command atomic (`MULTI`/`EXEC`), in-memory | Eventual consistency (tunable quorum) |
| **Storage Engine** | B-Tree pages with WAL (Write-Ahead Logging) | WiredTiger (B-Tree + cache) | In-memory RAM with append-only file (AOF) | Log-Structured Merge Tree (LSM) + SSTables |
| **Scaling Axis** | Vertical + Read Replicas (or Citus / Spanner) | Horizontal sharding across replica sets | In-memory clustering + Redis Cluster | Decentralized peer-to-peer ring (Dynamo style) |

---

## 3. Production War Story: The Document Store Join Cascade Outage

### The Incident
An e-commerce marketplace decided to migrate from PostgreSQL to a document database (MongoDB) under the marketing promise of "schemaless speed and horizontal auto-sharding". 

In their new document model, `orders`, `customers`, `products`, `discounts`, and `inventory` were stored in separate collections. However, rendering the checkout review page required calculating applicable coupons, checking warehouse inventory levels, verifying customer loyalty status, and retrieving product tax categories.

Because the document database lacked server-side foreign keys and efficient multi-collection relational joins, the backend application executed **54 sequential roundtrips** to fetch each related document for a single cart. During a holiday flash sale, 10,000 concurrent shoppers triggered 540,000 network roundtrips per second. The application connection pool collapsed, and p99 checkout response times spiked from 85ms to 18.4 seconds (`504 Gateway Timeout`), halting transactions for 2.5 hours.

```mermaid
sequenceDiagram
    autonumber
    actor User as Shopper
    participant API as Checkout API
    participant DocDB as MongoDB

    User->>API: GET /checkout/review (10 items)
    API->>DocDB: Fetch User Record
    DocDB-->>API: User Data
    loop For each of 10 Cart Items
        API->>DocDB: Fetch Product + Inventory
        API->>DocDB: Fetch Discount + Tax Rules
    end
    Note over API,DocDB: 41+ sequential roundtrips per request!
    API-->>User: 504 Gateway Timeout (Pool Exhausted)
```

### The Root Cause
1. **Model-Access Pattern Mismatch:** Highly relational, interdependent transactional entities were forced into a non-relational document store that does not optimize for cross-entity relational queries.
2. **Network Roundtrip Explosion (N+1 Problem):** Shifting join logic from an optimized in-database relational query engine to application code generated massive network amplification.

### The Verified Fix
- **Polyglot Architecture:** Re-anchor core transactional entities (`orders`, `inventory`, `discounts`) in PostgreSQL with normalized foreign keys and single-query SQL `JOIN`s ($O(1)$ query roundtrip, $<15\text{ms}$).
- **Redis for Cache Acceleration:** Use Redis to cache static product catalog metadata and pre-computed session state.
- **Rule of Thumb:** If entities require multi-row relational consistency and frequent cross-table joins, always use a relational database.

---

## 4. Multi-Language Production Implementation: Polyglot Persistence

The production standard for modern backends is **polyglot persistence**: using PostgreSQL for strict transactional operations and Redis for sub-millisecond cache lookups.

### Go: Polyglot Engine (PostgreSQL + Redis Cache-Aside)

```go
package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"time"

	"github.com/redis/go-redis/v9"
	_ "github.com/lib/pq"
)

type Product struct {
	ID        int64     `json:"id"`
	SKU       string    `json:"sku"`
	Name      string    `json:"name"`
	Price     int64     `json:"price_cents"`
	UpdatedAt time.Time `json:"updated_at"`
}

type ProductRepository struct {
	db    *sql.DB
	cache *redis.Client
}

func NewProductRepository(db *sql.DB, cache *redis.Client) *ProductRepository {
	return &ProductRepository{db: db, cache: cache}
}

// GetProductByID demonstrates Cache-Aside: Redis check first, fallback to PostgreSQL
func (r *ProductRepository) GetProductByID(ctx context.Context, id int64) (*Product, error) {
	cacheKey := fmt.Sprintf("prod:%d", id)

	// 1. Try fast in-memory cache (<1ms)
	cachedVal, err := r.cache.Get(ctx, cacheKey).Result()
	if err == nil {
		var p Product
		if json.Unmarshal([]byte(cachedVal), &p) == nil {
			return &p, nil
		}
	}

	// 2. Fallback to Relational SQL (<10ms)
	query := `SELECT id, sku, name, price_cents, updated_at FROM products WHERE id = $1`
	row := r.db.QueryRowContext(ctx, query, id)

	var p Product
	if err := row.Scan(&p.ID, &p.SKU, &p.Name, &p.Price, &p.UpdatedAt); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return nil, errors.New("product not found")
		}
		return nil, err
	}

	// 3. Populate Cache with TTL (Cache-Aside pattern)
	if data, err := json.Marshal(p); err == nil {
		_ = r.cache.Set(ctx, cacheKey, data, 10*time.Minute).Err()
	}

	return &p, nil
}
```

---

### Node.js (TypeScript): Relational Query with Typed SQL & Redis Fallback

```typescript
import { Pool } from 'pg';
import { createClient } from 'redis';

export interface CustomerOrder {
  orderId: number;
  customerName: string;
  totalCents: number;
  itemCount: number;
}

export class OrderService {
  constructor(private pgPool: Pool, private redisClient: ReturnType<typeof createClient>) {}

  // Relational Join: Gathers customer, order, and item count in ONE single query
  async getOrderSummary(orderId: number): Promise<CustomerOrder | null> {
    const cacheKey = `order:summary:${orderId}`;

    // 1. In-memory Cache check
    const cached = await this.redisClient.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    // 2. Relational SQL Join across 3 tables (Relational Superpower)
    const query = `
      SELECT 
        o.id AS "orderId",
        c.name AS "customerName",
        o.total_cents AS "totalCents",
        COUNT(oi.id)::int AS "itemCount"
      FROM orders o
      JOIN customers c ON o.customer_id = c.id
      JOIN order_items oi ON oi.order_id = o.id
      WHERE o.id = $1
      GROUP BY o.id, c.name, o.total_cents
    `;

    const result = await this.pgPool.query(query, [orderId]);
    if (result.rows.length === 0) return null;

    const orderData: CustomerOrder = result.rows[0];

    // 3. Cache for 60 seconds
    await this.redisClient.setEx(cacheKey, 60, JSON.stringify(orderData));
    return orderData;
  }
}
```

---

### Python: FastAPI Relational vs Document Paradigm Adapter

```python
import json
from typing import Optional
from fastapi import FastAPI, HTTPException, status
from pydantic import BaseModel
import asyncpg
import redis.asyncio as aioredis

app = FastAPI(title="Polyglot Storage API")

# Global clients
db_pool: Optional[asyncpg.Pool] = None
redis_client: Optional[aioredis.Redis] = None

class OrderSummary(BaseModel):
    order_id: int
    customer_name: str
    total_cents: int
    item_count: int

@app.on_event("startup")
async def startup():
    global db_pool, redis_client
    # Relational Primary
    db_pool = await asyncpg.create_pool("postgresql://postgres:pass@localhost:5432/orders_db")
    # Cache / Key-Value
    redis_client = aioredis.from_url("redis://localhost:6379", decode_responses=True)

@app.get("/v1/orders/{order_id}", response_model=OrderSummary)
async def get_order(order_id: int):
    cache_key = f"order:{order_id}"
    
    # 1. Fast Key-Value Cache Check
    cached = await redis_client.get(cache_key)
    if cached:
        return json.loads(cached)

    # 2. Relational SQL Join (Schema-on-write integrity)
    query = """
        SELECT 
            o.id AS order_id,
            c.name AS customer_name,
            o.total_cents AS total_cents,
            COUNT(oi.id) AS item_count
        FROM orders o
        JOIN customers c ON o.customer_id = c.id
        JOIN order_items oi ON oi.order_id = o.id
        WHERE o.id = $1
        GROUP BY o.id, c.name, o.total_cents
    """
    async with db_pool.acquire() as conn:
        row = await conn.fetchrow(query, order_id)
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
        
        data = dict(row)
        # 3. Store in cache
        await redis_client.setex(cache_key, 60, json.dumps(data))
        return data
```

---

## 5. Practical Hands-On Verification Matrix

Test relational query execution, transactional integrity, and cache-aside hydration via terminal commands.

### Step 1: Query API for Order Summary (Cache Miss -> DB Relational Join)
```bash
curl.exe -i http://localhost:8000/v1/orders/101
```
**Expected Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json
X-Cache-Lookup: MISS

{
  "order_id": 101,
  "customer_name": "Acme Industrial",
  "total_cents": 12450,
  "item_count": 4
}
```

### Step 2: Repeat Query Immediately (Cache Hit from Redis)
```bash
curl.exe -i http://localhost:8000/v1/orders/101
```
**Expected Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json
X-Cache-Lookup: HIT

{
  "order_id": 101,
  "customer_name": "Acme Industrial",
  "total_cents": 12450,
  "item_count": 4
}
```

---

## 6. Operational Verification Quizzes

<details>
<summary><b>Checkpoint 1: Schema-on-Write vs Schema-on-Read at Scale</b></summary>

**Scenario:** A startup builds an application with MongoDB without schema validation. After 18 months, three versions of the mobile client have written user profiles with fields named `phone`, `phoneNumber`, and `telephone_number`. What software crisis emerges?

**Correct Analysis:** Application Code Rot and Silent Corrupted State. In "Schema-on-read", the burden of data validation shifts from the database engine to every application handler and background worker. Developers must litter the entire codebase with defensive boilerplate (`doc.get('phone') or doc.get('phoneNumber') or doc.get('telephone_number')`). When building core business models, relational schema-on-write guarantees that invalid or misspelled attributes are rejected before touching disk.
</details>

<details>
<summary><b>Checkpoint 2: When Wide-Column (Cassandra) Outperforms Relational B-Trees</b></summary>

**Scenario:** An IoT telematics system receives 250,000 sensor telemetry metrics per second ($250\text{k}$ writes/sec). Why does a standard PostgreSQL relational database struggle with this workload while Cassandra excels?

**Correct Analysis:** B-Tree random write I/O vs LSM sequential disk writes. Relational databases update B-Trees in place on 8 KB disk pages. Random inserts across millions of sensor keys require extensive random I/O and Write-Ahead Log (WAL) locks. Apache Cassandra uses **Log-Structured Merge Trees (LSM)**: all incoming writes are appended sequentially to an in-memory `MemTable` and commit log, achieving massive write throughput before flushing sequentially to immutable `SSTables` on disk without read-before-write overhead.
</details>

<details>
<summary><b>Checkpoint 3: The Danger of Treating Redis as a Primary Transactional Database</b></summary>

**Scenario:** A company stores all account balances and financial ledger entries purely in Redis to achieve 0.2ms latency, relying on Redis AOF (Append-Only File) for persistence. What risk do they face during an abrupt server power loss?

**Correct Analysis:** Data Loss and Inconsistent Financial Transactions. Even with `appendfsync everysec`, Redis can lose up to 1 second of transactions during a sudden crash or OS freeze. Furthermore, Redis lacks multi-entity relational integrity constraints, foreign keys, and point-in-time recovery tooling standard in relational engines. High-security financial transactions must commit to a true relational ACID storage engine (PostgreSQL).
</details>

---

## Download Printable Reference & Diagrams

Download the notes for each video on this page as a printable PDF, with every diagram and interview questions: [SD-E-001: Relational Model & SQL Basics](/notes/system-design/SD-E-001.pdf), [SD-E-013: NoSQL Explained](/notes/system-design/SD-E-013.pdf), [SD-E-014: Key-Value Stores Explained](/notes/system-design/SD-E-014.pdf), [SD-E-015: Document Databases Explained](/notes/system-design/SD-E-015.pdf), [SD-E-016: Wide-Column Stores](/notes/system-design/SD-E-016.pdf), [SD-E-017: Graph Databases Explained](/notes/system-design/SD-E-017.pdf), [SD-E-018: Time-Series Databases](/notes/system-design/SD-E-018.pdf), [SD-E-033: How to Choose a Database](/notes/system-design/SD-E-033.pdf). Each section in one file: [Phase 2, Databases (PDF)](/notes/system-design/Phase2_Databases_Notes.pdf).

---

> [!cheatsheet] Relational vs Non-Relational Databases — Master Cheat Sheet
> ### 1. Paradigm Selection Matrix
> - **Relational (PostgreSQL):** Schema-on-write, foreign keys, multi-table ACID transactions, B-Tree pages + WAL.
> - **Key-Value (Redis):** In-memory sub-millisecond lookups, AOF/RDB persistence, ideal for cache-aside and session state.
> - **Document (MongoDB):** Schema-on-read BSON/JSON documents, best when entities are fetched as self-contained aggregates.
> - **Wide-Column (Cassandra):** LSM-Tree + MemTable + SSTables, tunable quorum, built for high-throughput time-series/IoT writes.
>
> ### 2. Polyglot Persistence Pattern
> - **Source of Truth:** Keep `orders`, `customers`, and `inventory` in PostgreSQL with single-query SQL `JOIN`s.
> - **Read Acceleration:** Cache hot read payloads in Redis with explicit TTLs (`SETEX`) and cache-aside fallback.
>
> ### 3. Production Selection Checklist
> - [ ] Verify whether queries require cross-entity joins or multi-row ACID invariants before considering NoSQL
> - [ ] Never treat Redis (`appendfsync everysec`) as the sole durable store for financial balances
> - [ ] Enforce schema validation at the database layer when multiple services or clients write to the same records
> - [ ] Benchmark write-heavy IoT/telemetry workloads on LSM-Tree engines rather than in-place B-Tree updates

---

## Interview questions

> [!interview]
> **When would you choose PostgreSQL over MongoDB, and when does MongoDB actually win?**  
> Choose PostgreSQL when data has clear relational links, foreign keys, multi-table transactions, or evolving ad-hoc reporting needs (e.g., orders, users, inventory). MongoDB wins when payloads are genuinely polymorphic, self-contained documents fetched by primary key without cross-collection joins (e.g., CMS blocks, heterogeneous product catalogs with varying attributes).

> [!interview]
> **Why does an LSM-Tree engine like Cassandra handle 250,000 writes/sec more easily than a standard B-Tree RDBMS?**  
> A B-Tree updates 8 KB pages in place on disk, causing random write I/O and WAL/page-latch contention under heavy concurrent inserts. An LSM-Tree appends writes sequentially to a commit log and an in-memory MemTable, flushing sorted immutable SSTables sequentially to disk without read-before-write overhead.

> [!interview]
> **A team proposes storing all user wallet balances exclusively in Redis for 0.2 ms latency. What is your objection?**  
> Redis is an in-memory store whose default `appendfsync everysec` durability can lose up to 1 second of committed writes during a power failure, and it lacks relational foreign keys, multi-row constraints, and point-in-time recovery. Use PostgreSQL as the transactional source of truth and Redis strictly as a read cache.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Relational vs Non-Relational Databases Quiz](/practice/quiz/backend-db-relational-vs-non-relational/).

<details>
<summary><strong>1. What is the difference between schema-on-write and schema-on-read?</strong></summary>

Schema-on-write (relational databases) validates column types, `NOT NULL`, and foreign key constraints inside the database engine before writing to disk. Schema-on-read (document stores) accepts arbitrary fields and pushes structural validation into application code when reading documents back.
</details>

<details>
<summary><strong>2. Why did migrating an e-commerce checkout from PostgreSQL to separate MongoDB collections cause a 504 outage?</strong></summary>

Without server-side relational joins across normalized collections, the checkout service issued 54 sequential network roundtrips per cart to fetch products, inventory, discounts, and tax rules—amplifying into 540,000 roundtrips/sec and exhausting connection pools.
</details>

<details>
<summary><strong>3. Which storage engine architecture does Cassandra use, and why does it optimize for high write throughput?</strong></summary>

Cassandra uses a Log-Structured Merge Tree (LSM-Tree), appending writes sequentially to a commit log and in-memory MemTable before flushing immutable SSTables sequentially to disk, avoiding random B-Tree page I/O.
</details>

<details>
<summary><strong>4. In the cache-aside pattern with PostgreSQL and Redis, what happens on a cache miss?</strong></summary>

The application checks Redis first; on a miss, it queries PostgreSQL, serializes the result into Redis with an explicit TTL (e.g., `SETEX`), and returns the data to the caller.
</details>

<details>
<summary><strong>5. Why is Redis with <code>appendfsync everysec</code> unsafe as the sole system of record for financial ledgers?</strong></summary>

An abrupt power loss or kernel panic can lose up to 1 second of acknowledged writes, and Redis lacks multi-entity foreign key constraints and point-in-time recovery.
</details>

<details>
<summary><strong>6. What does "polyglot persistence" mean in a modern backend architecture?</strong></summary>

Using the best storage engine per workload within the same system—for example, PostgreSQL for ACID transactional records and Redis for sub-millisecond caching—rather than forcing every access pattern into a single database.
</details>

---

## Further Reading & Sources

- [PostgreSQL Official Documentation: The Relational Data Model](https://www.postgresql.org/docs/current/)
- [Martin Kleppmann: Designing Data-Intensive Applications (Chapter 2: Data Models)](https://dataintensive.net/)
- [Redis Official Architecture & Persistence Guide](https://redis.io/docs/management/persistence/)

---

## Next Steps

Advance to the next module:
[../01-acid-and-cap-theorem/README.md](../01-acid-and-cap-theorem/README.md)
Deconstruct ACID transaction guarantees (Atomicity, Consistency, Isolation, Durability) and navigate distributed trade-offs via the CAP Theorem and PACELC.
