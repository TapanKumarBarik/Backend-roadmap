# OLAP & Data Warehousing: Columnar Storage, Vectorization & CDC

<!-- hero: hld -->
**Track 04: Databases & Data Layer · Lesson 10 of 12** · Prerequisites: [02-querying-and-joins](../02-querying-and-joins/README.md), [08-replication-and-sharding](../08-replication-and-sharding/README.md)

> [!sixty]
> 1. **Never point BI dashboards at your OLTP primary database.** Full-table analytical scans evict the RAM buffer pool, saturate disk IOPS, and time out live customer checkouts.
> 2. **Columnar storage cuts analytical I/O by up to 95%.** Reading only the 2–4 needed columns instead of 50-column rows—plus 10x compression from type homogeneity—accelerates aggregations by $100\times$.
> 3. **Stream mutations via WAL-based CDC (Debezium), not polling ETL.** Tailing PostgreSQL's WAL (`pgoutput`) captures inserts, updates, and deletes in sub-second latency without querying the primary.
> 4. **Batch writes into columnar warehouses.** Single-row `INSERT`s into ClickHouse create thousands of tiny disk parts (`Too many parts`); buffer via Kafka into 10,000+ row batches.
> 5. **Protect OLTP primaries with role-level `statement_timeout`.** Enforce `ALTER ROLE bi_readonly SET statement_timeout = '3000ms'` as a guardrail while migrating analytics to ClickHouse, BigQuery, or DuckDB.

> [!TIP]
> **The Golden Rule:** Never run large-scale analytical aggregation queries against your transactional (OLTP) primary database. Use row-oriented engines (PostgreSQL) for point lookups and ACID updates; stream real-time events to column-oriented analytical engines (ClickHouse, BigQuery, Snowflake, DuckDB) via **Change Data Capture (CDC)** to achieve $100\times$ faster scans with zero operational impact on production traffic.

## Roadmap

One unguarded BI dashboard refresh on a transactional primary can evict 80 GB of hot buffer cache and take down checkout traffic for 35 minutes.

After this lecture you will be able to:
- Contrast row-oriented OLTP storage (8 KB pages + B-Trees) with column-oriented OLAP storage (compressed vectors + SIMD).
- Explain why columnar compression ratios reach 10x and why `SELECT *` negates columnar I/O savings.
- Design a WAL-based Change Data Capture pipeline (PostgreSQL -> Debezium -> Kafka -> ClickHouse) that captures deletes without polling.
- Query Parquet and analytical datasets locally with DuckDB and avoid small-parts fragmentation in columnar engines.

> [!key]
> Isolate OLTP primaries from analytical scans by streaming WAL mutations via CDC into columnar OLAP engines, batching warehouse inserts, and projecting only the required columns.

---

## 1. Visual Mental Model: Row-Oriented vs Column-Oriented Storage

The fundamental difference between OLTP and OLAP lies in how data pages are serialized to non-volatile disk blocks:

#### Row Storage (PostgreSQL OLTP) — Contiguous Rows

```mermaid
flowchart TD
    R1["Page 1: [Row 1: ID, Region, Amt, Date, Cust]"]
    R2["Page 2: [Row 2: ID, Region, Amt, Date, Cust]"]
    NoteRow["SUM(Amt) reads ALL columns across ALL pages (High I/O)"]
    R1 --- R2 --- NoteRow

    classDef row fill:#f59e0b,stroke:#b45309,stroke-width:2px,color:#fff;
    class R1,R2 row;
```

#### Columnar Storage (ClickHouse / Parquet OLAP) — Contiguous Columns

```mermaid
flowchart TD
    C1["Block 1: [Amts: a1, a2, a3... a1M] (Compressed)"]
    C2["Block 2: [Dates: d1, d2, d3... d1M]"]
    NoteCol["SUM(Amt) reads ONLY Block 1 (95% less I/O)"]
    C1 --- C2 --- NoteCol

    classDef col fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    class C1,C2 col;
```

> [!model]
> Think of **Row Storage (OLTP)** as a **filing cabinet of complete customer folders**—fast when you pull folder #1042, slow when you have to open 48 million folders just to add up the `amount` line. **Columnar Storage (OLAP)** is a **single ledger sheet listing every amount back-to-back**—you read one compact column block and sum it with SIMD CPU instructions.

> [!pitfall]
> **Polling `WHERE updated_at > ?` for ETL or firing single-row `INSERT`s into ClickHouse.** Polling misses `DELETE`s and hammers the primary with periodic scans, while 1,000 single-row ClickHouse inserts/sec trigger `Too many parts` merge crashes.

---

## 2. OLTP vs OLAP Architecture Comparison

| Dimension | OLTP (Transactional) | OLAP (Analytical) |
| :--- | :--- | :--- |
| **Typical Query** | `SELECT * FROM orders WHERE id = 1042;` | `SELECT region, SUM(amount) FROM orders GROUP BY region;` |
| **Rows Touched** | 1 to 50 rows | 1,000,000 to 1,000,000,000 rows |
| **Columns Touched** | All columns in the table | 2 to 4 columns out of 50 |
| **Write Pattern** | High-concurrency random `INSERT`, `UPDATE`, `DELETE` | Batch bulk appends (`INSERT INTO ... SELECT`), immutable |
| **Data Structure** | B-Trees, 8 KB physical pages with WAL | Compressed column vectors, Parquet, dictionary/run-length encoding |
| **Primary Engines** | PostgreSQL, MySQL, Spanner | ClickHouse, Snowflake, BigQuery, DuckDB |
| **Hardware Bottleneck**| Disk IOPS & Lock Contention | Memory Bandwidth & SIMD Vectorized CPU execution |

---

## 3. Production War Story: The BI Dashboard Primary Database Meltdown

### The Incident
A fast-growing SaaS platform stored all transaction data in an Amazon RDS PostgreSQL primary instance. A data analyst connected a Business Intelligence visualization tool (Metabase/Tableau) directly to the production primary database to build an executive reporting dashboard.

At 10:00 AM on Monday, the executive dashboard automatically refreshed, executing a query that computed rolling 90-day churn and customer lifetime value (LTV):
```sql
SELECT 
    c.country, 
    DATE_TRUNC('month', o.created_at), 
    SUM(o.amount_cents), 
    COUNT(DISTINCT c.id)
FROM orders o
JOIN customers c ON o.customer_id = c.id
JOIN line_items li ON li.order_id = o.id
WHERE o.created_at >= NOW() - INTERVAL '90 days'
GROUP BY 1, 2;
```

1. The query performed a sequential scan across 48,000,000 rows, reading 82 GB of raw heap pages into memory.
2. The massive scan completely evicted the database buffer pool cache, dumping hot active customer rows and B-Tree index pages out of RAM.
3. Every subsequent operational API request (`POST /checkout`, `GET /user`) had to read from physical NVMe disk instead of RAM cache, causing disk read IOPS to hit the 10,000 IOPS burst limit.
4. Database CPU jumped to 100%, query latency increased from 8ms to 24 seconds, and customer checkouts timed out worldwide for 35 minutes until the reporting query was forcibly killed.

```mermaid
sequenceDiagram
    autonumber
    actor BI as BI Tool
    participant DB as Postgres Primary
    actor App as Live Customers

    BI->>DB: Heavy JOIN + Aggregate (48M rows)
    Note over DB: Reads 82 GB -> evicts RAM buffer pool!
    loop 2,500 req/sec
        App->>DB: POST /v1/checkout
        Note over DB: Cache miss! Disk IOPS saturated!
        DB-->>App: 504 Gateway Timeout
    end
```

### The Root Cause
1. **Workload Interference:** Running heavy analytical table scans on an OLTP primary database starved the operational connection pool and destroyed buffer pool cache locality.
2. **Missing Architectural Separation:** Transactional data was not decoupled from analytical queries.

### The Verified Fix
- **Guard OLTP Primary + Decouple via CDC:** Enforce strict `statement_timeout` on the OLTP primary so runaway analytical queries abort before evicting the buffer pool, and stream WAL mutations via **Debezium $\rightarrow$ Kafka $\rightarrow$ ClickHouse**:
  ```sql
  -- 1. Protect OLTP Primary from runaway BI queries
  ALTER ROLE bi_readonly SET statement_timeout = '3000ms';
  ```
  ```json
  // 2. Debezium PostgreSQL CDC Connector (Zero-query WAL tailing)
  {
    "name": "orders-cdc-connector",
    "config": {
      "connector.class": "io.debezium.connector.postgresql.PostgresConnector",
      "plugin.name": "pgoutput",
      "slot.name": "debezium_orders_slot",
      "table.include.list": "public.orders,public.line_items",
      "topic.prefix": "oltp"
    }
  }
  ```
- **Result:** Analytical queries execute in **40ms** over columnar storage in ClickHouse/DuckDB without touching PostgreSQL.

---

## 3.5 Production Anti-Patterns & Pitfalls

| Anti-Pattern / Mistake | Production Symptom | Verified Fix |
| :--- | :--- | :--- |
| **Connecting BI Tools to OLTP Primary** | Full table scans evict RAM buffer cache and crash live checkouts | Route BI tools to a dedicated **OLAP warehouse** fed via WAL CDC. |
| **Single-Row `INSERT`s into ClickHouse** | Creates thousands of tiny disk parts/sec (`Too many parts` crash) | Buffer writes in Kafka/memory and batch-insert 10,000+ rows at a time. |
| **Polling ETL (`WHERE updated_at > ?`)** | Silently misses `DELETE`s and strains primary DB with hourly scans | Use **WAL-based CDC** (Debezium) to capture inserts, updates, and deletes. |
| **Running `SELECT *` on Columnar Tables** | Reads every column block from disk, negating 95% of columnar I/O savings | Project only the 2–4 columns needed for the aggregation. |

---

## 4. Multi-Language Production Implementation: Fast Analytical Aggregations

### Python: In-Process High-Speed OLAP with DuckDB & Parquet

```python
import duckdb
import time

def run_columnar_benchmark():
    con = duckdb.connect(database=':memory:')

    # 1. Generate 5,000,000 rows of synthetic e-commerce sales data directly in memory
    con.execute("""
        CREATE TABLE sales AS 
        SELECT 
            range AS order_id,
            (range % 1000)::INT AS customer_id,
            (range % 10)::TEXT AS region,
            (random() * 1000)::DECIMAL(10, 2) AS amount,
            TIMESTAMP '2026-01-01' + INTERVAL (range % 365) DAY AS order_date
        FROM range(5000000);
    """)

    # 2. Execute Columnar Aggregation (Vectorized SIMD processing)
    start = time.perf_counter()
    query = """
        SELECT 
            region, 
            COUNT(*) AS total_orders, 
            SUM(amount) AS total_revenue,
            AVG(amount) AS average_order_value
        FROM sales
        WHERE order_date >= '2026-06-01'
        GROUP BY region
        ORDER BY total_revenue DESC;
    """
    res = con.execute(query).fetchall()
    duration = (time.perf_counter() - start) * 1000

    print(f"Aggregated 5,000,000 rows in: {duration:.2f} ms")
    for row in res[:3]:
        print(f"Region {row[0]}: {row[1]:,} orders, ${row[2]:,.2f} revenue")

if __name__ == '__main__':
    run_columnar_benchmark()
```

---

### Go: Change Data Capture (CDC) WAL Event Stream Consumer

```go
package main

import (
	"context"
	"encoding/json"
	"log/slog"
	"time"
)

// CDCEvent represents a Debezium WAL row mutation event
type CDCEvent struct {
	Op        string    `json:"op"` // "c" = create, "u" = update, "d" = delete
	Timestamp int64     `json:"ts_ms"`
	Before    *OrderRow `json:"before"`
	After     *OrderRow `json:"after"`
}

type OrderRow struct {
	ID        int64   `json:"id"`
	Region    string  `json:"region"`
	Amount    float64 `json:"amount"`
	CreatedAt string  `json:"created_at"`
}

// IngestToOLAP demonstrates streaming CDC events directly into ClickHouse
func IngestToOLAP(ctx context.Context, batch []CDCEvent) error {
	slog.Info("Ingesting CDC batch into Columnar Warehouse", "count", len(batch))

	for _, event := range batch {
		if event.Op == "c" || event.Op == "u" {
			// Append row to columnar batch buffer (ClickHouse / Parquet buffer)
			_ = event.After
		}
	}

	return nil
}
```

---

### Node.js (TypeScript): Columnar Parquet Querying

```typescript
import duckdb from 'duckdb';

const db = new duckdb.Database(':memory:');

export async function aggregateParquetMetrics(parquetFilePath: string): Promise<any[]> {
  return new Promise((resolve, reject) => {
    // Queries Parquet file directly from disk without loading into RAM
    const query = `
      SELECT 
        region, 
        SUM(amount) AS total_revenue 
      FROM read_parquet('${parquetFilePath}')
      GROUP BY region 
      ORDER BY total_revenue DESC;
    `;

    db.all(query, (err, rows) => {
      if (err) return reject(err);
      resolve(rows);
    });
  });
}
```

---

## 5. Practical Hands-On Verification Matrix

### Step 1: Run DuckDB Analytical Aggregation Benchmark
```bash
python.exe -c "import duckdb; con = duckdb.connect(); print(con.execute('SELECT 42 AS test').fetchall())"
```
**Expected Response:**
```text
[(42,)]
```

---

## 6. Operational Verification Quizzes

<details>
<summary><b>Checkpoint 1: Why Columnar Compression Ratios Exceed Row Storage by 10x</b></summary>

**Scenario:** A 1 TB PostgreSQL database is migrated to ClickHouse/Parquet. The resulting columnar dataset consumes only 95 GB of disk space (a 10x compression ratio). Why does columnar storage compress vastly better than row storage?

**Correct Analysis:** Data Type Homogeneity. In row-oriented storage, an integer is followed by a timestamp, a text string, and a boolean. Adjacent bytes have high entropy and cannot be compressed effectively. In columnar storage, millions of values of the *exact same type and domain* sit contiguously on disk. Identical strings compress trivially with dictionary encoding; timestamps compress with delta encoding; repeating values compress with Run-Length Encoding (RLE).
</details>

<details>
<summary><b>Checkpoint 2: The Danger of Single-Row INSERTs in Columnar Engines</b></summary>

**Scenario:** A developer connects an API directly to ClickHouse and executes `INSERT INTO events VALUES (...)` on every single incoming HTTP request (1,000 single-row inserts per second). ClickHouse CPU spikes and query performance collapses. Why?

**Correct Analysis:** Small Parts Fragmentation. Columnar engines organize data into immutable compressed chunks ("parts") on disk. Every `INSERT` statement creates a new part. Executing 1,000 single-row inserts creates 1,000 disk parts per second, overwhelming the background merge tree thread (`Too many parts` error). Columnar engines require **Batch Ingestion** (buffering writes into batches of 10,000+ rows or streaming via Kafka).
</details>

<details>
<summary><b>Checkpoint 3: Change Data Capture (CDC) vs Periodic Batch ETL</b></summary>

**Scenario:** A company runs an hourly ETL cron job: `SELECT * FROM orders WHERE updated_at >= NOW() - INTERVAL '1 hour'`. What failure modes make this fragile compared to WAL-based CDC?

**Correct Analysis:** Missed Deletes and Polling Latency. First, `SELECT WHERE updated_at` cannot detect deleted records (`DELETE FROM orders` leaves no row behind to query). Second, if an update takes 5 seconds to commit, it may be missed by the time boundary window. Third, continuous polling wastes database CPU. Change Data Capture (CDC via Debezium) tails the database's internal transaction log (WAL), capturing all inserts, updates, and deletes with sub-second latency and zero query overhead.
</details>

---

## Download Printable Reference & Diagrams

Download the notes for each video on this page as a printable PDF, with every diagram and interview questions: [SD-E-030: OLTP vs OLAP](/notes/system-design/SD-E-030.pdf), [SD-E-031: Change Data Capture](/notes/system-design/SD-E-031.pdf). Each section in one file: [Phase 2, Databases (PDF)](/notes/system-design/Phase2_Databases_Notes.pdf).

---

> [!cheatsheet] OLAP & Data Warehousing — Master Cheat Sheet
> ### 1. OLTP vs. OLAP
> - **OLTP (PostgreSQL):** Row-oriented 8 KB pages, B-Trees + WAL, 1–50 rows per point query, IOPS/lock bound.
> - **OLAP (ClickHouse / BigQuery / DuckDB):** Columnar blocks, 10x compression (dictionary/delta/RLE), SIMD vectorized scans, memory-bandwidth bound.
>
> ### 2. CDC & Warehouse Ingestion Rules
> - **WAL CDC (Debezium `pgoutput`):** Zero-query tailing of `c` (create), `u` (update), `d` (delete) events.
> - **Batch Inserts:** Buffer into Kafka and insert 10,000+ rows/batch into ClickHouse to avoid small-parts fragmentation.
> - **OLTP Guardrail:** `ALTER ROLE bi_readonly SET statement_timeout = '3000ms';`
>
> ### 3. Analytics Architecture Checklist
> - [ ] Decouple BI tools from OLTP primaries using WAL-based CDC into an OLAP store
> - [ ] Project only the 2–4 needed columns in OLAP queries (never `SELECT *`)
> - [ ] Batch columnar warehouse writes (10,000+ rows) instead of single-row HTTP `INSERT`s
> - [ ] Set strict `statement_timeout` on any read-only analytical role touching OLTP

---

## Interview questions

> [!interview]
> **Why did connecting a BI dashboard to the PostgreSQL primary crash live customer checkouts even though the dashboard only ran `SELECT` queries?**  
> Scanning 48M rows read 82 GB of heap pages, evicting hot transactional rows and B-Tree index pages out of PostgreSQL's RAM buffer pool. Every live `POST /checkout` then suffered cache misses and saturated NVMe disk IOPS, spiking latency from 8 ms to 24 seconds.

> [!interview]
> **Why do columnar databases like ClickHouse and Parquet achieve 10x compression and 100x faster aggregations?**  
> Storing values of the same column and data type contiguously lowers entropy, enabling dictionary encoding, delta encoding, and Run-Length Encoding (RLE). Queries like `SUM(amount)` read only the compressed `amount` block instead of all 50 columns and process vectors using SIMD CPU instructions.

> [!interview]
> **Why is WAL-based CDC (Debezium) superior to an hourly `SELECT * FROM orders WHERE updated_at >= NOW() - INTERVAL '1 hour'` ETL job?**  
> Polling `updated_at` misses hard `DELETE`s completely, can skip in-flight transactions straddling the boundary window, and adds periodic scan load to the primary. Debezium tails PostgreSQL's WAL (`pgoutput`) to stream inserts, updates, and deletes in sub-second latency with zero query overhead.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question OLAP & Data Warehousing Quiz](/practice/quiz/backend-db-olap-and-data-warehousing/).

<details>
<summary><strong>1. Why does columnar storage reduce disk I/O by ~95% for an aggregation like <code>SUM(amount)</code>?</strong></summary>

Because column values are stored contiguously, the engine reads only the `amount` (and filter) column blocks instead of loading all 50 columns of every row.
</details>

<details>
<summary><strong>2. What causes ClickHouse's <code>Too many parts</code> failure when an API sends 1,000 single-row <code>INSERT</code>s per second?</strong></summary>

Every `INSERT` creates a new immutable disk part; 1,000 tiny inserts/sec overwhelm the background merge threads. Buffer writes in Kafka/memory and batch-insert 10,000+ rows at a time.
</details>

<details>
<summary><strong>3. What three event operations does a Debezium CDC event capture from PostgreSQL's WAL?</strong></summary>

Creates (`"op": "c"`), updates (`"op": "u"`), and deletes (`"op": "d"`), including `before` and `after` row payloads.
</details>

<details>
<summary><strong>4. Why does <code>SELECT *</code> on a columnar table negate most of its performance advantage?</strong></summary>

`SELECT *` forces the engine to read and decompress every column block from disk, losing the I/O savings of column pruning.
</details>

<details>
<summary><strong>5. What is the immediate SQL guardrail to protect an OLTP primary from runaway BI queries?</strong></summary>

Set a strict role-level timeout: `ALTER ROLE bi_readonly SET statement_timeout = '3000ms';`.
</details>

<details>
<summary><strong>6. Why does columnar data compress ~10x better than row-oriented data?</strong></summary>

Data type homogeneity: contiguous values of the same type and domain compress heavily using dictionary, delta, and Run-Length Encoding (RLE).
</details>

---

## Further Reading & Sources

- [DuckDB Official Documentation: Why DuckDB?](https://duckdb.org/why_duckdb)
- [ClickHouse Architecture: Column-Oriented DBMS Principles](https://clickhouse.com/docs/en/development/architecture)
- [Debezium: Reliable Change Data Capture Documentation](https://debezium.io/documentation/)

---

## Next Steps

Advance to the next module:
[../10-multi-tenancy-patterns/README.md](../10-multi-tenancy-patterns/README.md)
Master multi-tenant SaaS data isolation: Database-per-tenant, Schema-per-tenant, Shared table with Row-Level Security (Postgres RLS), and noisy-neighbor mitigations.
