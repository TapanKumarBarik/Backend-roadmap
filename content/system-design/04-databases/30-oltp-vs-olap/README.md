# Lesson 30: OLTP vs OLAP — Row vs Column Stores, Warehouses, ETL vs ELT

<!-- hero: hld -->
**Track 04: Databases · Lesson 30 of 33** · Prerequisites: [Lesson 01: Relational Model & SQL Basics](../01-relational-model-sql-basics/README.md)

> [!sixty]
> 1. **OLTP and OLAP have opposite access patterns.** OLTP runs thousands of tiny, low-latency row lookups and updates per second; OLAP runs a few massive scans and `GROUP BY` aggregations across millions or billions of rows.
> 2. **Row stores win OLTP; column stores win OLAP.** Row storage keeps all columns of one record contiguous for fast single-row reads/writes; columnar storage groups one column across rows so `SUM(amount)` reads only 1/20th of the data and compresses 5–10×.
> 3. **Never run heavy BI queries on the production primary.** Long analytical scans thrash the buffer pool, saturate I/O, and delay autovacuum—causing checkout latency spikes.
> 4. **Read replicas are a stopgap, not a data warehouse.** A replica isolates primary CPU, but it is still a row store with limited history and can suffer replication lag or query cancellation during long scans.
> 5. **Move data to a columnar warehouse (BigQuery, Snowflake, Redshift) via ETL or ELT.** Modern pipelines favor **ELT** (load raw via CDC/batch, then transform in-warehouse with dbt into a star schema of `fact` and `dim` tables).

> [!TIP]
> **Free PDF Notes:** [Download SD-E-030.pdf](/notes/system-design/SD-E-030.pdf) · [Phase 2, Notes (PDF)](/notes/system-design/Phase2_Databases_Notes.pdf)

## Roadmap

Understanding why row-oriented transactional databases collapse under analytical reporting—and how to decouple them—is essential for both production stability and system design interviews.

After this lecture you will be able to:
- Contrast OLTP and OLAP workloads by query shape, latency target, concurrency, and storage layout.
- Quantify the I/O and compression advantage of columnar storage over row storage for analytical aggregations.
- Explain why read replicas and OLTP materialized views do not replace a columnar data warehouse.
- Design an ELT pipeline (CDC/batch → warehouse → dbt star schema) and avoid costly `SELECT *` anti-patterns.

> [!key]
> Keep OLTP (many small row operations) separate from OLAP (few huge column scans): serve the app from a row store and replicate data via ETL/ELT into a columnar warehouse modeled as a star schema.

> [!TIP]
> **The Golden Rule of OLTP vs OLAP:** Never run heavy BI on the production primary. Short term: replica / off-peak. Long term: **CDC or batch → columnar warehouse** (BigQuery/Snowflake/Redshift) with a star schema + dbt. Row stores win point lookups; column stores win aggregates.

---

## Words You'll Meet Today

| Word | In Plain Words | Role in a Live Backend System |
| :--- | :--- | :--- |
| **OLTP** | Many small transactions on few rows. | Checkout, get-user, place-order. |
| **OLAP** | Few large scans and aggregations. | Revenue by month/country. |
| **Row store** | Each row stored together. | Postgres, MySQL. |
| **Column store** | Each column stored together. | Warehouses; great compression. |
| **Vectorized execution** | CPU batches many values. | Columnar engine speedup. |
| **Data warehouse** | Columnar store for analytics. | Snowflake, BigQuery, Redshift, Synapse. |
| **Star schema** | Fact table + dimension tables. | `fact_orders` + dims. |
| **ETL / ELT** | Transform before vs after load. | ELT + dbt is common modern path. |

---

## Visual Mental Models & Architecture

### The Monday-Morning Slowdown

Finance runs a 2-year revenue scan on production at 09:00 Monday. Checkout crawls. The report is fine — it’s in the **wrong place**.

### Everyday Picture: Cash Register vs Warehouse Inventory Count

- **OLTP:** ringing up one cart — grab the whole ticket (row).
- **OLAP:** counting every item’s price across the warehouse — walk only the **price aisle** (column), not every full pallet.

> [!model]
> **Disk layout dictates the winner:** Row stores co-locate all attributes of *one entity* (1 seek for `GET /orders/42`). Column stores co-locate *one attribute* across *billions of entities* (1 sequential compressed scan for `SUM(revenue)`).

> [!pitfall]
> **Running `SELECT *` in a columnar warehouse.** In BigQuery or Snowflake, you pay in both latency and dollars for bytes/columns scanned—`SELECT *` forces the engine to reconstruct every column file, erasing the columnar advantage.

```mermaid
flowchart TD
  subgraph OLTP
    direction LR
    A["thousands of tiny key lookups"] --> R["row store"]
  end
  subgraph OLAP
    direction LR
    B["few huge GROUP BYs"] --> C["column store"]
  end
  R -->|ETL/ELT/CDC| C
```

*Figure 1. Same business data; different engines.*

---

## Systematic Reference & Comparison Grid

| | OLTP | OLAP |
| :--- | :--- | :--- |
| Pattern | Many small txns | Few large scans |
| Latency | ms | seconds–minutes |
| Engine | Row store | Column store |
| Examples | Postgres, MySQL | Snowflake, BigQuery, Redshift |

### Worked I/O Example

1B rows × 20 columns ≈ 200 B/row → **200 GB**.  
`SUM(amount)` on row store reads ~200 GB.  
Column store reads `amount` only: 1B × 8 B = 8 GB; ~5× compression → **~1.6 GB** → >100× less I/O before parallelism.

---

## Core Definition & Taxonomic Comparison

| Term | Precise Meaning | Production Example |
| :--- | :--- | :--- |
| **ETL** vs **ELT** | Clean before load vs load raw then SQL transform. | Legacy Informatica vs dbt in Snowflake. |
| **Replica** vs **warehouse** | Same row engine, off primary vs columnar analytics. | Read replica ≠ warehouse. |
| **Fact** vs **dimension** | Events/measures vs descriptive attributes. | `fact_orders` / `dim_date`. |

---

## Component Anatomy & The Observability Gap

```text
 OLTP primary (row) 
   |-- optional read replica (still row)
   +-- CDC/batch → warehouse (column) → dbt models → BI
```

| Vantage Point | Captures | Hides |
| :--- | :--- | :--- |
| **Primary CPU at 09:00** | Report collision | “App regression” misdiagnosis |
| **Vacuum age / bloat** | Long OLAP on OLTP holds dead tuples | — |
| **Warehouse bytes scanned** | `SELECT *` tax in columnar | — |

Why not analytics on OLTP?

1. Resource fight (CPU/disk/cache).  
2. Bloat (long queries delay vacuum).  
3. Wrong shape (normalized for writes).  
4. Missing history.

---

## Mathematical Model of Columnar Advantage

### 1. Bytes Read

$$B_{\text{row}} \approx N \cdot W_{\text{row}}, \quad B_{\text{col}} \approx N \cdot W_{\text{col}} / C$$

With $N=10^9$, $W_{\text{row}}=200$, $W_{\text{col}}=8$, $C=5$: $B_{\text{row}}=200\text{GB}$, $B_{\text{col}}=1.6\text{GB}$.

### 2. Freshness Choice

| Need | Path |
| :--- | :--- |
| ≤5 minutes | CDC stream ([lesson 31](../31-change-data-capture/README.md)) |
| Daily OK | Nightly batch ELT |

### 3. Mitigations

1. Separate warehouses.  
2. Star schemas for BI.  
3. ELT + dbt; keep raw.  
4. Avoid `SELECT *` in columnar.  
5. Replica only as a stopgap.

---

## Production War Story Post-Mortem: Monday Finance Job

- **Severity & Impact:** Weekly SEV-2. Checkout p95 8× for 40 minutes.
- **Detection:** `pg_stat_activity` showed `GROUP BY` scan on `orders`.

```mermaid
sequenceDiagram
  participant BI as Finance report
  participant Primary
  participant Checkout

  BI->>Primary: scan 2 years
  Checkout->>Primary: point updates
  Note over Primary: cache thrash, IO queue
  Primary-->>Checkout: slow
```

### The Fix

Short term: replica + off-peak. Long term: CDC → BigQuery, dbt revenue model, BI pointed at warehouse.

---

## Multi-Language Production Implementation

````carousel
```go
package oltp

// Illustrative: app stays on OLTP; analytics query runs in warehouse SQL only.
const WarehouseRevenueSQL = `
SELECT d.month, s.country, SUM(f.amount) AS revenue
  FROM fact_orders f
  JOIN dim_date  d ON d.date_key  = f.date_key
  JOIN dim_store s ON s.store_key = f.store_key
 WHERE d.year IN (2025, 2026)
 GROUP BY d.month, s.country;`
```
<!-- slide -->
```typescript
/** Do not run this against the OLTP primary. */
export const revenueByMonthCountry = `
SELECT d.month, s.country, SUM(f.amount) AS revenue
  FROM fact_orders f
  JOIN dim_date  d ON d.date_key  = f.date_key
  JOIN dim_store s ON s.store_key = f.store_key
 WHERE d.year IN (2025, 2026)
 GROUP BY d.month, s.country;`;

export type Pipeline = "etl" | "elt";
export function preferModern(): Pipeline {
  return "elt"; // load raw, transform with dbt in warehouse
}
```
<!-- slide -->
```python
ROW_BYTES = 200
COLS = 20
AMOUNT_BYTES = 8
N = 1_000_000_000
COMPRESSION = 5


def row_scan_gb() -> float:
    return N * ROW_BYTES / 1e9


def col_sum_gb() -> float:
    return N * AMOUNT_BYTES / COMPRESSION / 1e9


if __name__ == "__main__":
    print(row_scan_gb(), col_sum_gb())
```
<!-- slide -->
```csharp
public static class OlapIoMath
{
    public static double RowScanGb(long n = 1_000_000_000, int rowBytes = 200)
        => n * rowBytes / 1e9;

    public static double ColSumGb(long n = 1_000_000_000, int amountBytes = 8, int compression = 5)
        => n * amountBytes / (double)compression / 1e9;
}
```
````

---

## Practical Hands-On Verification CLI Workflows

### 1. I/O ratio

```bash
python3 -c "N=10**9; print(N*200/1e9, N*8/5/1e9)"
```

### 2. Remind yourself replicas are still row stores

```bash
echo "read replica ≠ columnar warehouse"
```

### 3. Sketch star schema

```text
fact_orders(amount, qty, date_key, store_key, product_key)
dim_date / dim_store / dim_product
```

---

## Pause and Think

> [!exercise] Dashboard needs ≤5 minutes freshness. Nightly batch or CDC?

<details><summary>Answer</summary>

CDC — continuous commit stream; warehouse lag seconds–minutes. Nightly batch can be up to 24h stale.

</details>

---

## Common Mistakes & Troubleshooting

- Heavy reports on production primary.
- Treating a read replica as a warehouse.
- Column store for app point lookups / single-row updates.
- `SELECT *` in columnar warehouses.
- Choosing ETL vs ELT by fashion without ops constraints.

---

## Recap in Three Lines

1. OLTP row vs OLAP column — separate them.
2. Warehouses + star schemas + ELT/dbt.
3. CDC for freshness; never starve checkout for BI.

---

## Interview Practice Questions

### Basic Conceptual Questions (Q1–Q4)

<details><summary><strong>Q1: Why not run analytics on the OLTP database? [BASIC]</strong></summary>

Large scans compete with transactions for CPU/I/O/cache, slow users, delay vacuum/bloat, and a normalized row store is inefficient for aggregating few columns over billions of rows. Move to a columnar warehouse via ETL/ELT.

</details>

<details><summary><strong>Q2: Why are column stores faster for analytics? [BASIC]</strong></summary>

Read only needed columns; similar values compress 5–10×; vectorized batches. `SUM` over 1 of 20 columns reads ~1/20 of data, less after compression.

</details>

<details><summary><strong>Q3: ETL vs ELT? [BASIC]</strong></summary>

ETL transforms before load. ELT loads raw then transforms in-warehouse (e.g. dbt). ELT is common because warehouse compute is elastic and raw data stays re-transformable.

</details>

<details><summary><strong>Q4: What is a star schema? [BASIC]</strong></summary>

A large fact table of events/measures surrounded by dimension tables (date, store, product) that describe them — join + `GROUP BY` for reports.

</details>

### Scenario-Based Architecture Questions (Q5–Q8)

<details><summary><strong>Q5: Finance report slows checkout every Monday 9am. Fix short and long term. [SCENARIO]</strong></summary>

Short: replica or off-peak. Long: CDC/batch into BigQuery/Snowflake, dbt revenue table, point report there.

</details>

<details><summary><strong>Q6: Schema for revenue by month, country, product category. [SCENARIO]</strong></summary>

`fact_orders` + `dim_date`, `dim_store` (country), `dim_product` (category); join and group.

</details>

<details><summary><strong>Q7: ≤5 minutes freshness — batch or CDC? [SCENARIO]</strong></summary>

CDC.

</details>

<details><summary><strong>Q8: When is a read replica enough? [SCENARIO]</strong></summary>

Light reporting that tolerates row-store scan cost and limited history — as a **first step**, not a warehouse substitute.

</details>

### Advanced & Tricky Interview Questions (Q9–Q12)

<details><summary><strong>Q9: Why not use a column store for the app itself? [TRICKY]</strong></summary>

Fetching/updating one order touches many column files; single-row updates are slow on large compressed blocks. Row stores win point reads/writes.

</details>

<details><summary><strong>Q10: Is a read replica enough for analytics? [TRICKY]</strong></summary>

Isolates primary CPU but still row storage; scans slow; long queries may cancel/cause lag; limited history. Fine as a stopgap, not a warehouse.

</details>

<details><summary><strong>Q11: Why does `SELECT *` hurt more in columnar warehouses? [TRICKY]</strong></summary>

Billing/performance track bytes/columns scanned — pulling unused columns multiplies I/O and cost deliberately avoided by columnar layout.

</details>

<details><summary><strong>Q12: Can materialized views on OLTP replace a warehouse? [TRICKY]</strong></summary>

They can accelerate specific aggregates but still share OLTP resources, rarely match elastic columnar scale, and don’t solve multi-source history/BI ecosystems. Useful tactically, not strategically.

</details>

---

## Interview questions

> [!interview]
> **Why do column stores beat row stores by 10–100× on analytical aggregations, and why don't we use them for OLTP?**  
> On a 20-column, 1-billion-row table, `SUM(amount)` in a column store reads only 1 column (~5% of data) and compresses homogeneous values 5–10× with vectorized CPU execution. Conversely, updating or fetching a single order in a column store must touch 20 separate column files/compressed blocks, making OLTP point writes slow.

> [!interview]
> **Finance's Monday 9 AM revenue report slows down checkout. How do you fix it short-term and long-term?**  
> Short-term: route the report to a dedicated read replica or schedule it off-peak with `statement_timeout`. Long-term: stream changes via CDC or batch jobs into a columnar warehouse (BigQuery/Snowflake) transformed via dbt into a star schema (`fact_orders` + `dim_date`, `dim_store`, `dim_product`).

> [!interview]
> **Why has ELT largely replaced traditional ETL for modern cloud warehouses?**  
> Cloud warehouses provide elastic, cheap storage and massively parallel SQL compute. Loading raw data first (ELT) lets teams transform it in-place with versioned SQL (dbt) and re-run transformations later without re-extracting from production OLTP databases.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question OLTP vs OLAP Quiz](/practice/quiz/db-oltp-vs-olap/).

<details>
<summary><strong>1. Why does a heavy BI report on an OLTP primary hurt checkout latency even if it only runs `SELECT`?</strong></summary>

Large table scans evict hot OLTP index pages from the buffer pool, saturate disk I/O and CPU, and hold back autovacuum's ability to clean dead tuples.
</details>

<details>
<summary><strong>2. Why do columns compress much better than rows in an OLAP store?</strong></summary>

Values in a single column share the same data type and low-entropy patterns (e.g., repeated country codes or sorted timestamps), enabling run-length, dictionary, and delta encoding (5–10× compression).
</details>

<details>
<summary><strong>3. What are the two table types in a dimensional star schema?</strong></summary>

A central **fact table** containing measurable events (`fact_orders`) surrounded by **dimension tables** (`dim_date`, `dim_product`, `dim_store`) used for filtering and grouping.
</details>

<details>
<summary><strong>4. When is a Postgres read replica NOT enough for analytics?</strong></summary>

When queries scan billions of rows (still a slow row store), need multi-year history beyond OLTP retention, or join across multiple microservices' databases.
</details>

<details>
<summary><strong>5. If analytics dashboards require ≤5-minute data freshness, should you use nightly batch dumps or CDC?</strong></summary>

Change Data Capture (CDC), which streams committed WAL/binlog changes continuously rather than waiting for nightly batch exports.
</details>

<details>
<summary><strong>6. Why is `SELECT *` especially expensive in BigQuery or Snowflake?</strong></summary>

Columnar engines read and bill per column scanned; selecting all columns defeats column pruning and multiplies I/O and cost.
</details>

---

## One-Page Master Cheat Sheet

> [!cheatsheet] OLTP vs OLAP — Master Cheat Sheet
> ### 1. Workload & Storage
> - **OLTP (Row Store):** Many tiny point lookups/updates, low-latency, Postgres/MySQL.
> - **OLAP (Column Store):** Few huge scans & `GROUP BY`s, 5–10× compression, vectorized execution, BigQuery/Snowflake/Redshift.
>
> ### 2. Pipelines & Modeling
> - **ETL vs ELT:** Modern stacks load raw first, then transform in-warehouse with **dbt** (ELT).
> - **Star Schema:** `fact_orders` + `dim_date`, `dim_product`, `dim_store`.
>
> ### 3. Guardrails
> - [ ] Never run heavy BI queries on the OLTP primary
> - [ ] Treat read replicas as a temporary stopgap, not a warehouse
> - [ ] Select only needed columns (avoid `SELECT *` in columnar stores)

---

## Free PDF notes

[SD-E-030.pdf](/notes/system-design/SD-E-030.pdf)

## Sources

- Kimball — dimensional modeling / star schemas
- BigQuery / Snowflake architecture overviews
- dbt documentation — ELT

## Next

[Lesson 31: Change Data Capture (CDC) — Debezium, Kafka & the Dual-Write Problem](../31-change-data-capture/README.md)
