# Module 13: Batch ETL Pipeline Orchestration

<!-- hero: hld -->
**Track 06: Background Processing & Realtime · Lesson 14 of 16** · Prerequisites: Task dependencies (`01-task-dependencies-and-groups`), Scheduling recurring jobs (`03-scheduling-recurring-jobs`)

> [!sixty]
> 1. **Model multi-step ETL as explicit DAGs, never blind cron scripts.** A bash script without `set -e` or dependency barriers will join an empty failed extract and silently corrupt warehouse reports.
> 2. **Upstream failures must block downstream steps.** Orchestrators (Prefect, Airflow, Dagster, BullMQ Flows) immediately cancel dependent transforms and loads when any upstream extract exhausts retries.
> 3. **Retry only external I/O, not deterministic transforms.** Network extracts (`503`, timeouts) benefit from exponential backoff; retrying pure string-parsing `ValueError`s only wastes worker time.
> 4. **Write idempotently by partition (`MERGE` / `OVERWRITE`).** Blind `INSERT INTO` duplicates rows on backfills; use partition-scoped `MERGE`, `ON CONFLICT DO UPDATE`, or atomic object overwrites.
> 5. **Parameterize explicit time boundaries (`partition_date`), never `NOW()`.** Passing immutable `start_date`/`end_date` parameters lets you backfill any historical day cleanly without reading today's rows.

## Roadmap

Scheduling a single background task with a cron timer works for isolated jobs, but enterprise data pipelines must extract from multiple sources, enforce quality gates, and load clean snapshots into a warehouse. This lesson replaces brittle sequential scripts with fault-tolerant DAG orchestration.

After this lecture you will be able to:
- Design Fan-Out / Fan-In ETL Directed Acyclic Graphs (DAGs) where upstream failures block downstream loads.
- Choose between Prefect, Apache Airflow, Dagster, and Temporal based on workflow and asset requirements.
- Implement idempotent warehouse writes (`MERGE`, `ON CONFLICT`, atomic partition overwrites) and data-quality assertion gates.
- Parameterize pipelines with explicit `partition_date` windows so historical backfills are safe and repeatable.

> [!key]
> Reliable batch ETL requires an explicit DAG that halts downstream loads on upstream failure, retries only transient I/O, validates non-empty inputs before joins, and writes idempotently per `partition_date`.

Scheduling a single background task with a cron timer (Module 03) works well for self-contained, isolated operations like generating an hourly sitemap. However, production enterprise data systems require complex **Extract, Transform, and Load (ETL)** workflows: extracting transactional data from multiple disparate databases, validating schemas, joining dimensions with fact tables, and loading clean analytical snapshots into a cloud data warehouse. Chaining these multi-step operations using brittle bash scripts or uncoordinated task queues introduces severe operational hazards: upstream failures go undetected, downstream steps run on partial data, and pipelines silently write corrupted analytics that executives use to make critical business decisions.

> [!TIP]
> **The Golden Rule:** Construct batch data pipelines as explicit Directed Acyclic Graphs (DAGs) where upstream task failures immediately block dependent downstream steps, retries are isolated strictly to failing task boundaries, and partition writes are strictly idempotent (`OVERWRITE` or `UPSERT`) to guarantee safe historical backfills.

---

## 1. Visual Mental Models

### Industrial Multi-Source ETL DAG with Fan-In Synchronization

> [!model]
> Think of an ETL DAG like **an airport baggage transfer hub**: flights from three cities (Orders, Users, Stripe) must all land and clear customs (Data Quality Gates) before the connecting cargo plane (Warehouse Load) is allowed to depart—if one flight is cancelled, the loader aborts instead of flying half-empty.

> [!pitfall]
> **Using `NOW()` in extract queries and `INNER JOIN` without row-count assertions.** Querying `NOW() - INTERVAL '24 hours'` breaks historical backfills by pulling today's data, and `INNER JOIN`ing against an empty failed extract silently writes `0` rows into the warehouse.

A resilient data orchestration pipeline coordinates parallel extractions, independent transformations, and synchronized joins before loading:

```mermaid
flowchart LR
    subgraph ExtractTier ["1. Extract"]
        E_ORD["Orders<br/>(Postgres)"]
        E_USR["Users<br/>(MongoDB)"]
        E_PAY["Charges<br/>(Stripe)"]
    end

    subgraph TransformTier ["2. Transform"]
        T_ORD["Normalize<br/>Orders"]
        T_USR["Mask PII<br/>Users"]
        T_PAY["Normalize<br/>USD"]
    end

    subgraph JoinLoadTier ["3. Fan-In & Load"]
        BARRIER{{"Fan-In Barrier<br/>& Join"}}
        LOAD[("Warehouse<br/>MERGE/OVERWRITE")]
    end

    E_ORD --> T_ORD --> BARRIER
    E_USR --> T_USR --> BARRIER
    E_PAY --> T_PAY --> BARRIER
    BARRIER --> LOAD

    classDef ext fill:#e1f5fe,stroke:#0288d1,stroke-width:2px;
    classDef tr fill:#fff3e0,stroke:#f57c00,stroke-width:2px;
    classDef bar fill:#ede7f6,stroke:#512da8,stroke-width:2px;
    classDef ld fill:#e8f5e9,stroke:#388e3c,stroke-width:2px;

    class E_ORD,E_USR,E_PAY ext;
    class T_ORD,T_USR,T_PAY tr;
    class BARRIER bar;
    class LOAD ld;
```

### Upstream Failure Blocking vs. Blind Sequential Execution

A dedicated orchestrator prevents cascading data corruption by immediately canceling downstream dependent tasks when an upstream step fails:

```mermaid
sequenceDiagram
    autonumber
    participant Orch as Orchestrator
    participant E1 as Orders Task
    participant E2 as Stripe Task
    participant T as Revenue Task

    par Parallel Extraction (02:00 UTC)
        Orch->>E1: extract_orders()
        E1-->>Orch: OK (10k rows)
    and Stripe Fails
        Orch->>E2: extract_stripe()
        E2-->>Orch: FAILED (504, 3 retries)
    end

    Note over Orch,T: Upstream E2 failed: abort downstream!
    Orch->>T: Mark CANCELLED (DWH stays clean)
```

---

## 2. Structured Reference Grids

### Modern Pipeline Orchestration Engines Comparison

| Capability | Prefect 3.x | Apache Airflow | Dagster | Temporal / Cadence |
| :--- | :--- | :--- | :--- | :--- |
| **Orchestration Model** | Pure Python code as workflows (`@flow`, `@task`) | Python AST DAG definitions | Asset-based software-defined data assets | Durable event-sourced state machine |
| **Dynamic Execution** | Native Python loops & conditionals | Complex (requires dynamic task mapping) | Native asset graphs | Native code execution |
| **Granular Retries** | Declared per-task with exponential backoff | Declared per-operator | Declared per-op / per-asset | Declared per-activity |
| **Historical Backfills** | Parameterized flow runs by partition date | Built-in CLI & UI backfill engine | First-class partition backfills | Manual workflow invocation loop |
| **Primary Sweet Spot** | High-velocity Python ETL, data science, ML | Enterprise scheduled data warehousing | Modern data stack (dbt, Snowflake, DuckDB)| Long-running business transactions & sagas |

### Partitioning & Idempotency Strategy Matrix

| Storage Target | Partition Key | Idempotent Write Strategy | Anti-Pattern to Avoid |
| :--- | :--- | :--- | :--- |
| **BigQuery / Snowflake** | `partition_date` (`YYYY-MM-DD`) | `MERGE INTO target USING staging ON target.date = staging.date` | Blind `INSERT INTO target SELECT ...` (Duplicates historical rows) |
| **PostgreSQL / MySQL** | `run_id` or `day_bucket` | `INSERT ... ON CONFLICT (date_bucket, id) DO UPDATE` | Truncating tables before load without transactional rollback |
| **S3 / Cloud Storage** | `s3://bucket/year/month/day/` | Atomic file overwrite (`PUT s3://.../part-00.parquet`) | Appending to unversioned CSV files |

---

## 3. Production War Story

### The Blind Bash Cron That Corrupted 6 Months of Revenue Reports

#### The Incident
An enterprise e-commerce business generated board-level executive revenue reports via a nightly bash script on an EC2 instance:
```bash
#!/bin/bash
python3 extract_shopify.py
python3 extract_stripe.py
python3 join_and_load.py
```
On a Sunday night, the Stripe API experienced a 20-minute maintenance window. `extract_stripe.py` printed a connection error and crashed with exit code 1. Because the bash script omitted `set -e`, it happily proceeded to execute `join_and_load.py`. The loading script joined Shopify orders with an empty Stripe dataset, treating the missing payment confirmations as uncollected cash. For the next 6 weeks, revenue rollups underreported gross operating revenue by $4.5 million. The executive team suspended hiring and initiated cost cuts based on the corrupted financial report before a financial auditor discovered the missing Stripe records.

```mermaid
%%{init: {'sequence': {'actorMargin': 25, 'width': 110}}}%%
sequenceDiagram
    autonumber
    participant Cron
    participant Shop as Shopify
    participant Stripe
    participant Join as Loader
    participant DWH

    Cron->>Shop: extract_shopify.py
    Shop-->>Cron: Exit 0 (OK)
    Cron->>Stripe: extract_stripe.py
    Stripe-->>Cron: Exit 1 (504!)
    Cron->>Join: join_and_load.py (No error gate!)
    Join->>DWH: INSERT revenue_fact ($0!)
    Note over DWH: $4.5M missing silently!
```

#### The Root Cause
1. **Lack of Dependency Enforcement:** The shell script executed downstream steps regardless of upstream completion.
2. **Missing Granular Retries:** A 3-minute transient gateway blip caused an unrecoverable failure because the script had no automated retry logic.
3. **Destructive Non-Idempotent Inserts:** Re-running the script manually appended duplicate rows into the warehouse.

#### The Verified Production Fix
1. Replaced the bash crontab with a **Prefect DAG Flow**. If `extract_stripe` fails after its 3 configured retries, downstream aggregation steps are immediately marked `CANCELLED` and never execute.
2. Migrated database loading queries to use SQL `MERGE` statements keyed by `transaction_date`, making backfills and re-runs completely idempotent.

---

## 4. Multi-Language Production Implementations

### Go (DAG Orchestrator with `errgroup` & Barrier Synchronization)

```go
package main

import (
	"context"
	"fmt"
	"log"
	"time"

	"golang.org/x/sync/errgroup"
)

type ExtractedData struct {
	Source string
	Rows   int
}

// ExecuteETLPipeline coordinates an explicit Fan-Out / Fan-In DAG
func ExecuteETLPipeline(ctx context.Context, partitionDate string) error {
	log.Printf("[Pipeline] Starting ETL for partition: %s", partitionDate)

	// Step 1: Parallel Fan-Out Extractions
	g, ctx := errgroup.WithContext(ctx)
	results := make([]ExtractedData, 2)

	g.Go(func() error {
		data, err := extractSourceWithRetry(ctx, "Postgres Orders", 3)
		if err != nil {
			return fmt.Errorf("postgres extract failed: %w", err)
		}
		results[0] = data
		return nil
	})

	g.Go(func() error {
		data, err := extractSourceWithRetry(ctx, "Stripe Gateway", 3)
		if err != nil {
			return fmt.Errorf("stripe extract failed: %w", err)
		}
		results[1] = data
		return nil
	})

	// Wait for all upstream extractions to finish
	if err := g.Wait(); err != nil {
		// CRITICAL: Upstream failed, abort immediately! Downstream will not run!
		return fmt.Errorf("[Pipeline Aborted] Upstream dependency failure: %w", err)
	}

	log.Printf("[Pipeline] All extracts succeeded. Entering Fan-In Barrier...")

	// Step 2: Downstream Aggregation & Idempotent Load
	if err := loadWarehousePartition(ctx, partitionDate, results); err != nil {
		return fmt.Errorf("warehouse load failed: %w", err)
	}

	log.Printf("[Pipeline] Partition %s processed successfully.", partitionDate)
	return nil
}

func extractSourceWithRetry(ctx context.Context, source string, maxRetries int) (ExtractedData, error) {
	for attempt := 1; attempt <= maxRetries; attempt++ {
		log.Printf("[Extract] Fetching %s (Attempt %d/%d)...", source, attempt, maxRetries)
		// Simulate network call
		if attempt == 1 && source == "Stripe Gateway" {
			time.Sleep(100 * time.Millisecond)
			continue // Simulate 1 transient retry
		}
		return ExtractedData{Source: source, Rows: 5000}, nil
	}
	return ExtractedData{}, fmt.Errorf("exhausted retries for %s", source)
}

func loadWarehousePartition(ctx context.Context, partitionDate string, data []ExtractedData) error {
	log.Printf("[Warehouse] Executing MERGE INTO daily_revenue PARTITION ('%s')...", partitionDate)
	time.Sleep(150 * time.Millisecond)
	return nil
}
```

---

### Node.js / TypeScript (`BullMQ` Multi-Step Flow DAG)

```typescript
import { FlowProducer, Worker, Job } from 'bullmq';
import IORedis from 'ioredis';

const connection = new IORedis('redis://127.0.0.1:6379', { maxRetriesPerRequest: null });
const flowProducer = new FlowProducer({ connection });

export async function scheduleDailyETLFlow(partitionDate: string) {
  // Construct DAG: Parent (Load) waits for all Children (Extract & Transform)
  const flow = await flowProducer.add({
    name: 'load-warehouse-fact-table',
    queueName: 'etl-load-queue',
    data: { partitionDate },
    opts: { failParentOnFailure: true }, // Upstream failure immediately cancels parent
    children: [
      {
        name: 'extract-orders',
        queueName: 'etl-extract-queue',
        data: { source: 'postgres', partitionDate },
        opts: { attempts: 3, backoff: { type: 'exponential', delay: 2000 } },
      },
      {
        name: 'extract-stripe-charges',
        queueName: 'etl-extract-queue',
        data: { source: 'stripe', partitionDate },
        opts: { attempts: 3, backoff: { type: 'exponential', delay: 2000 } },
      },
    ],
  });

  console.log(`[ETL Orchestrator] Enqueued DAG flow for partition: ${partitionDate}`);
  return flow.job.id;
}

// 1. Worker for Extract Tasks
export const extractWorker = new Worker(
  'etl-extract-queue',
  async (job: Job) => {
    console.log(`[Extract Task] Fetching data for ${job.data.source} (${job.data.partitionDate})`);
    return { source: job.data.source, rowCount: 10420 };
  },
  { connection }
);

// 2. Worker for Final Aggregation (Fan-In Barrier)
export const loadWorker = new Worker(
  'etl-load-queue',
  async (job: Job) => {
    // Only runs if ALL children succeeded
    const childrenValues = await job.getChildrenValues();
    console.log(`[Load Task] All extractions complete. Loading partition ${job.data.partitionDate}`);
    console.log(`[Load Task] Input data sources:`, childrenValues);
    return { status: 'PARTITION_LOADED', partitionDate: job.data.partitionDate };
  },
  { connection }
);
```

---

### Python (`Prefect 3.x` Native Function DAG with Retries & Backfill)

```python
import time
from datetime import date
from prefect import flow, task

@task(retries=3, retry_delay_seconds=2)
def extract_orders(partition_date: str) -> list[dict]:
    print(f"[Extract] Querying PostgreSQL orders for date: {partition_date}")
    time.sleep(0.5)
    return [{"order_id": 101, "amount": 50.0}, {"order_id": 102, "amount": 75.0}]

@task(retries=3, retry_delay_seconds=2)
def extract_stripe_payments(partition_date: str) -> list[dict]:
    print(f"[Extract] Querying Stripe API for date: {partition_date}")
    time.sleep(0.5)
    return [{"order_id": 101, "fee": 1.50}, {"order_id": 102, "fee": 2.25}]

@task
def transform_and_join(orders: list[dict], payments: list[dict]) -> list[dict]:
    """Pure in-memory transform (No retries needed for deterministic code)"""
    print("[Transform] Joining order items with gateway fee records...")
    payment_map = {p["order_id"]: p["fee"] for p in payments}
    
    enriched = []
    for o in orders:
        fee = payment_map.get(o["order_id"], 0.0)
        enriched.append({"order_id": o["order_id"], "net_revenue": o["amount"] - fee})
    return enriched

@task
def load_idempotent_partition(partition_date: str, aggregated_records: list[dict]):
    """
    Idempotent SQL MERGE or partition replacement.
    Safe to execute repeatedly across historical backfills.
    """
    print(f"[Warehouse Load] OVERWRITE PARTITION ({partition_date}) with {len(aggregated_records)} rows.")
    # SQL: MERGE INTO analytics.daily_revenue USING staging ...
    return True

@flow(name="Daily-Financial-Rollup-ETL")
def daily_financial_etl_flow(partition_date: str = None):
    if partition_date is None:
        partition_date = str(date.today())

    # Step 1: Parallel Extracts
    orders_future = extract_orders(partition_date)
    payments_future = extract_stripe_payments(partition_date)

    # Step 2: Transform (Fan-In Barrier: Automatically waits for both futures)
    enriched_data = transform_and_join(orders_future, payments_future)

    # Step 3: Idempotent Load
    load_idempotent_partition(partition_date, enriched_data)

if __name__ == "__main__":
    # Can run live or backfill historical dates safely
    daily_financial_etl_flow("2026-11-08")
```

---

## 5. Practical Hands-On Verification

### 1. Trigger Parameterized Historical Backfill via Prefect CLI

Trigger an isolated historical re-run for a specific historical partition:

```bash
prefect deployment run 'Daily-Financial-Rollup-ETL/production-deployment' \
  --param partition_date="2026-11-01"
```

**Output:**
```text
Created run 'radiant-badger' for deployment 'Daily-Financial-Rollup-ETL/production-deployment'
Flow run 'radiant-badger' - Task 'extract_orders' [COMPLETED]
Flow run 'radiant-badger' - Task 'extract_stripe_payments' [COMPLETED]
Flow run 'radiant-badger' - Task 'transform_and_join' [COMPLETED]
Flow run 'radiant-badger' - Task 'load_idempotent_partition' [COMPLETED]
Flow run 'radiant-badger' - Flow run COMPLETED in 2.14s
```

### 2. Verify Warehouse Partition Idempotency

Ensure that running the backfill twice does not duplicate rows in the analytics database:

```sql
SELECT partition_date, COUNT(*) as row_count 
FROM analytics.daily_revenue 
WHERE partition_date = '2026-11-01' 
GROUP BY partition_date;
```

**Output:**
```text
partition_date | row_count
---------------+----------
2026-11-01     | 2
```
*(Row count remains exactly 2 regardless of how many times the backfill is triggered).*

---

## 6. Operational Validation Checkpoints

<details>
<summary><strong>Checkpoint 1: In-Memory Transforms vs. External Network Retries</strong></summary>

**Scenario:** A junior data engineer configures `@task(retries=5, retry_delay_seconds=10)` across all tasks in a flow, including `clean_timestamps()` which performs pure string manipulation. When a data anomaly causes a `ValueError: Invalid date format '2026-99-99'`, the pipeline pauses and retries the calculation 5 times before failing 1 minute later. What design rule was broken?

*Explanation:*
Retries are designed exclusively for **transient external conditions** (e.g., HTTP 503 timeouts, network socket disconnects, database deadlocks). Deterministic code errors (e.g., `ValueError`, `KeyError`, `ZeroDivisionError`) will fail identically on every execution attempt. Retrying deterministic transforms simply delays the inevitable failure and clogs worker compute.
**The Rule:** Apply retries only to tasks performing external I/O (extracts and warehouse loads).
</details>

<details>
<summary><strong>Checkpoint 2: The Silent Missing Key in Fan-In Joins</strong></summary>

**Scenario:** A transform step joins an orders table with a newly introduced shipping carriers table using a standard SQL `INNER JOIN`. If the carrier extraction task produces 0 rows due to an upstream API outage, what happens to the final fact table?

*Explanation:*
An `INNER JOIN` against an empty table returns zero rows. The pipeline loads 0 records into the warehouse, wiping out the day's order metrics without throwing an explicit Python error.
**The Fix:** Implement **Data Quality Assertion Gates** (e.g., Great Expectations or Prefect artifacts). Before running downstream joins, assert that `assert len(orders) > 0 and len(carriers) > 0`. If a required dimension is empty, fail the task explicitly to prevent writing blank reports.
</details>

<details>
<summary><strong>Checkpoint 3: The Danger of Global State in Backfills</strong></summary>

**Scenario:** A pipeline extracts orders using the query `SELECT * FROM orders WHERE updated_at >= NOW() - INTERVAL '24 hours'`. When you trigger a backfill to fix corrupted data from two weeks ago, the pipeline extracts today's data instead of historical data. Why?

*Explanation:*
The task query uses dynamic wall-clock references (`NOW()`) instead of an explicit, parameterized partition boundary.
**The Rule:** Every ETL task must accept explicit, immutable time boundaries: `WHERE order_date >= :start_date AND order_date < :end_date`. A backfill simply passes the historical date range (`start_date="2026-10-15"`) to execute cleanly on historical partitions.
</details>

---

> [!cheatsheet] Batch ETL Pipeline Orchestration — Master Cheat Sheet
> ### 1. Orchestrator Selection
> - **Prefect 3.x:** Pythonic `@flow`/`@task` workflows, parameterized backfills, fast iteration.
> - **Apache Airflow:** Mature enterprise DAG scheduler with rich operator ecosystem.
> - **Dagster:** Asset-centric software-defined data assets and partition backfills.
> - **Temporal / Cadence:** Durable event-sourced state machines for long-running sagas.
>
> ### 2. Idempotent Write & Boundary Patterns
> - **BigQuery / Snowflake:** `MERGE INTO target USING staging ON target.date = staging.date`.
> - **PostgreSQL / MySQL:** `INSERT ... ON CONFLICT (date_bucket, id) DO UPDATE`.
> - **S3 / Object Storage:** Atomic partition overwrite (`s3://bucket/year/month/day/part-00.parquet`).
> - **Time Window:** Always filter by explicit `:start_date` and `:end_date` parameters, never `NOW()`.
>
> ### 3. Production Readiness Checklist
> - [ ] Enforce DAG dependency barriers so any upstream failure cancels downstream joins/loads
> - [ ] Attach retries only to external I/O tasks, not deterministic in-memory transforms
> - [ ] Add non-empty data quality assertions before `INNER JOIN`s
> - [ ] Verify running the same `partition_date` backfill twice produces the exact same row count

---

## Interview questions

> [!interview]
> **Why is a bash script running three Python ETL scripts sequentially in cron dangerous in production?**  
> Without explicit DAG dependency tracking, if `extract_stripe.py` fails during a transient API outage, a naive script continues to `join_and_load.py`, joining orders against an empty payment table and silently corrupting revenue reports. An orchestrator (Prefect, Airflow, Dagster) retries only the failed extract and blocks all downstream tasks if it still fails.

> [!interview]
> **How do you make a daily warehouse ETL pipeline safe to re-run for historical backfills without duplicating rows?**  
> First, parameterize every extract query with explicit immutable boundaries (`partition_date`) rather than `NOW()`. Second, make the load step idempotent using SQL `MERGE`, `INSERT ... ON CONFLICT DO UPDATE`, or atomic partition overwrite (`OVERWRITE PARTITION`) so running the same date twice yields identical row counts.

> [!interview]
> **A pipeline's `extract_carriers` task succeeds with 0 rows because an upstream API returned an empty page, and the downstream `INNER JOIN` wipes out the day's metrics. How do you prevent this?**  
> Add explicit **Data Quality Assertion Gates** between extract and transform/load stages (for example asserting `len(carriers) > 0` or schema/row-count thresholds). Failing fast at the assertion gate halts the DAG before the `INNER JOIN` overwrites the warehouse partition with zero rows.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Batch ETL Orchestration Quiz](/practice/quiz/backend-bg-batch-etl-pipeline-orchestration/).

<details>
<summary><strong>1. In a Fan-Out / Fan-In ETL DAG, what should happen to the downstream `load` task if one parallel `extract` task fails after exhausting retries?</strong></summary>

The orchestrator must immediately cancel/block the downstream `load` task so partial or corrupted data is never written to the warehouse.
</details>

<details>
<summary><strong>2. Why should you avoid using `NOW() - INTERVAL '24 hours'` inside an ETL extract query?</strong></summary>

Using wall-clock `NOW()` makes historical backfills impossible—re-running the job for two weeks ago will still extract today's data instead of the target `partition_date`.
</details>

<details>
<summary><strong>3. Which ETL tasks should have automatic retries configured, and which should not?</strong></summary>

Configure retries on tasks performing external network/DB I/O (extracts and loads), and omit retries on pure deterministic in-memory transforms where a `ValueError` or `KeyError` will fail identically every time.
</details>

<details>
<summary><strong>4. Which SQL pattern makes a BigQuery or Snowflake partition load idempotent across re-runs?</strong></summary>

`MERGE INTO target USING staging ON ...` (or atomic partition `OVERWRITE`), rather than a blind `INSERT INTO target SELECT ...`.
</details>

<details>
<summary><strong>5. In BullMQ `FlowProducer`, what option ensures an upstream child failure immediately fails the parent aggregation job?</strong></summary>

`opts: { failParentOnFailure: true }`.
</details>

<details>
<summary><strong>6. How do you prevent an `INNER JOIN` against an unexpectedly empty dimension table from silently loading 0 rows?</strong></summary>

Add a data quality assertion gate (`assert len(rows) > 0`) before the join so the task fails loudly instead of writing an empty report.
</details>

---

## Next

[14-object-storage-and-large-files](../14-object-storage-and-large-files/README.md)
— the last building block before the capstone. You'll handle large files
the right way: why they don't belong in your database, object storage
(S3-style) concepts, multipart uploads in FastAPI, chunked/streamed
downloads, and presigned URLs that let clients upload and download
directly to storage without proxying gigabytes through your API.
