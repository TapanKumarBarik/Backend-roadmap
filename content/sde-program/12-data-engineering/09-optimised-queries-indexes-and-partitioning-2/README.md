# Optimised Queries: Indexes and Partitioning 2

<!-- hero: databases -->
**Track 12: Data Engineering · Lecture 155 of 182 · Day 175** · Prerequisites: [Optimised Queries: Indexes and Partitioning](../08-optimised-queries-indexes-and-partitioning/README.md).

> **Shared workbook** [Analytical SQL and data modelling · PDF](/notes/sde-program/12-data-engineering/06-sql-5-window-functions.pdf) · See case 09, “Prove the database can skip work”.

> [!sixty]
> 1. **Plan.** The database’s chosen access and join operations.
> 2. **Range scan.** Read a contiguous interval of ordered index keys.
> 3. **Pruning.** Skip partitions whose bounds cannot match the predicate.
> 4. **Watch for this.** Applying a formatting function to sold may prevent a normal range lookup. Compare the column directly with precomputed limits.
> 5. **Try it.** Check overlap using month numbers where January of next year is 13.

## Roadmap

The monthly sales export slows down as history grows. The team proposes indexing every column. First isolate one request for product 2 in December and decide which records it should read.

After this lecture you will be able to do four things.

- Predict the retained months.
- Inspect plan operations.
- Choose index key order.
- Check a performance claim.

> [!key] Read a SQLite query plan and distinguish index access from monthly partition pruning.

## Full lessons and diagrams

- [Lesson 07: SQL Query Optimization — EXPLAIN ANALYZE, Join Algorithms & N+1 Problem](../../../system-design/04-databases/07-sql-query-optimization/README.md)
- [Lesson 26: Postgres Table Partitioning — Pruning, Retention & No Sharding](../../../system-design/04-databases/26-postgres-table-partitioning/README.md)
- [Lesson 23: Range vs Hash Partitioning — Scans, Hot Spots & Compound Keys](../../../system-design/04-databases/23-range-vs-hash-partitioning/README.md)

## Prove the database can skip work

Use a composite index on (product_id, sold). An equality on product selects a contiguous group. Two date bounds narrow that group. In a separate design with monthly date partitions, compare each partition’s bounds to the requested range before choosing how to read inside it.

![Only December overlaps the requested range.](images/case.svg)

*Only December overlaps the requested range.*

### By hand

| Partition | Overlaps December? | Product 2 rows read as matches |
| --- | --- | --- |
| October | No | 0 |
| November | No | 0 |
| December | Yes | 2 |
| January | No | 0 |

Which two IDs survive and what is the revenue?

<details><summary>Check your reasoning</summary>

IDs 3 and 4 contribute 80 and 60. The December total is 140. Product 2 also sold in October, outside the requested interval.

</details>

### How it works

In SQLite run EXPLAIN QUERY PLAN before and after creating the index. SCAN means visiting a table or index broadly. SEARCH names constraints used to locate a subset. Check for a temporary sort too. The small lab demonstrates index selection. For actual partition pruning, inspect the children selected in a partitioned database and compare their bounds against this table.

### Work through the SQL

Open `09.sql` in the [SQLite lab · ZIP](/downloads/data-engineering/sql-lab.zip). Load `setup.sql` once in a fresh database. This example uses the **market** dataset.

```sql
SELECT id, sold, amount FROM sales
WHERE product_id = 2
  AND sold >= '2024-12-01' AND sold < '2025-01-01'
ORDER BY sold;
```

<details><summary>Compare with the SQLite result</summary>

| id | sold | amount |
| --- | --- | --- |
| 3 | 2024-12-05 | 80 |
| 4 | 2024-12-06 | 60 |

</details>

Run this statement between two copies of the query prefixed with `EXPLAIN QUERY PLAN`. The lab also includes both steps in `plans.sql`.

```sql
CREATE INDEX sales_lookup ON sales(product_id, sold);
```

One SQLite run produced these plan details. The ordering of the index keys also satisfies the requested sort.

```text
Before  SCAN sales
Before  USE TEMP B-TREE FOR ORDER BY
After   SEARCH sales USING INDEX sales_lookup (product_id=? AND sold>? AND sold<?)
```

### Check the logic in Python or JavaScript

Check overlap using month numbers where January of next year is 13.

````carousel

```python
for start in [10, 11, 12, 13]:
    if start < 13 and start + 1 > 12:
        print(start)
```

```text
12
```

<!-- slide -->

```javascript
for (const start of [10, 11, 12, 13]) {
  if (start < 13 && start + 1 > 12) console.log(start);
}
```

```text
12
```

````

> [!pitfall] Applying a formatting function to sold may prevent a normal range lookup. Compare the column directly with precomputed limits.

## Practice

A report includes all products for December. Is the same index still ideal?

<details><summary>Reveal the answer</summary>

The leading product key is unconstrained. Compare a date-first index or a scan of the retained month. Measure on representative data before adding write overhead.

</details>

## Project

Save both plans for a December query. Repeat with one product and all products, verify identical totals for each before and after indexing, and estimate the partitions touched by a two-month interval.

## Interview questions

> [!interview] Why might a scan win even with a usable index?
> If most rows qualify, many index lookups plus table fetches can cost more than a sequential pass. Check statistics, selectivity and actual work on realistic volumes.

## Quiz

<details><summary>1. Does a month boundary equal to the exclusive end overlap the request?</summary>

A partition that starts exactly there cannot match.

</details>

<details><summary>2. What is the benefit of using a bare sold column in the comparison?</summary>

It gives the optimiser a direct range to match against ordered keys.

</details>

<details><summary>3. Does a SEARCH operation prove the query is fast?</summary>

No. It describes access. Many qualifying rows can still make the query expensive.

</details>

<details><summary>4. What does a temporary sort indicate?</summary>

The selected access path does not supply the requested order directly.

</details>

<details><summary>5. Why compare results before comparing timings?</summary>

A fast rewrite that loses a boundary row is incorrect.

</details>

<details><summary>6. Which maintenance cost comes with an additional index?</summary>

Inserts, deletes and updates to indexed keys require extra work and space.

</details>

- [Postgres Table Partitioning](/practice/quiz/db-postgres-table-partitioning/)

## Glossary and cheat sheet

- **Plan** — The database’s chosen access and join operations.
- **Range scan** — Read a contiguous interval of ordered index keys.
- **Pruning** — Skip partitions whose bounds cannot match the predicate.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Orders in March | Beginner | [Solve it now](/practice/code/orders-in-a-month/) |
| Each Customer's First Order | Intermediate | [Solve it now](/practice/code/first-order-per-customer/) |
| Six complete months of sales | Intermediate | [Solve it now](/practice/code/de-six-months/) |

## Go deeper on the site

- [Track 12 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Lesson 07: SQL Query Optimization — EXPLAIN ANALYZE, Join Algorithms & N+1 Problem](../../../system-design/04-databases/07-sql-query-optimization/README.md).

## Next

Previous: [Optimised Queries: Indexes and Partitioning](../08-optimised-queries-indexes-and-partitioning/README.md) · Next: [SQL: FAANG Question Prep](../10-sql-faang-question-prep/README.md) · Track overview: [Track: Data Engineering](../README.md)
