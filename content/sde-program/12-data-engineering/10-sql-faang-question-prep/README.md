# SQL: FAANG Question Prep

<!-- hero: databases -->
**Track 12: Data Engineering · Lecture 156 of 182 · Day 176** · Prerequisites: [Optimised Queries: Indexes and Partitioning 2](../09-optimised-queries-indexes-and-partitioning-2/README.md).

> **Shared workbook** [Analytical SQL and data modelling · PDF](/notes/sde-program/12-data-engineering/06-sql-5-window-functions.pdf) · See case 10, “Turn an interview prompt into a query”.

> [!sixty]
> 1. **Contract.** Specify output grain, period and tie policy before writing SQL.
> 2. **Preaggregation.** Combine purchases at the buyer and product grain before ranking.
> 3. **Tie policy.** Decide whether the limit counts rows or distinct scores.
> 4. **Watch for this.** LIMIT 2 at the end restricts the entire result. It cannot enforce a separate limit for each buyer.
> 5. **Try it.** Combine repeat purchases before choosing the winning product.

## Roadmap

An interviewer asks for each buyer’s two best products. Ask whether best means revenue or units, whether ties count and whether repeat purchases should be combined. Here we use lifetime revenue and include ties.

After this lecture you will be able to do four things.

- Clarify a ranking contract.
- Combine purchases.
- Apply a per-buyer limit.
- Test refunds and ties.

> [!key] Solve a top-products interview question by grouping purchases before ranking and testing ties.

## Full lessons and diagrams

- [Lesson 07: SQL Query Optimization — EXPLAIN ANALYZE, Join Algorithms & N+1 Problem](../../../system-design/04-databases/07-sql-query-optimization/README.md)
- [Querying and Joins: Relational Algebra & Query Execution Order](../../../backend/04-databases-and-data-layer/02-querying-and-joins/README.md)

## Turn an interview prompt into a query

Buyer 11 bought a bag for 100 and two cups for 80 and 60. Ranking the individual purchases puts the bag first. Combining sales by buyer and product puts the cup first. Compute the ranking only after producing those totals.

![Rank the grouped amounts for buyer 11.](images/case.svg)

*Rank the grouped amounts for buyer 11.*

### By hand

| Stage | Bag | Cup |
| --- | --- | --- |
| Raw sales | 100 | 80 and 60 |
| Grouped revenue | 100 | 140 |
| Dense rank | 2 | 1 |
| Returned? | Yes | Yes |

A lamp also earns 100. How many rows should this buyer get?

<details><summary>Check your reasoning</summary>

Three. Cup occupies band one. Lamp and bag share band two. For exactly two rows use ROW_NUMBER and a documented tie-breaker instead.

</details>

### How it works

Use a CTE for each change of grain. Name each intermediate result, inspect one buyer by hand, then filter the rank in an outer query. Finish with a stable sort. A useful interview follow-up changes one assumption, such as ranking within a month or excluding returned items.

### Work through the SQL

Open `10.sql` in the [SQLite lab · ZIP](/downloads/data-engineering/sql-lab.zip). Load `setup.sql` once in a fresh database. This example uses the **market** dataset.

```sql
WITH totals AS (
  SELECT buyer_id, product_id, SUM(amount) AS revenue
  FROM sales
  GROUP BY buyer_id, product_id
), ranked AS (
  SELECT *, DENSE_RANK() OVER (
    PARTITION BY buyer_id ORDER BY revenue DESC
  ) AS band
  FROM totals
)
SELECT buyer_id, product_id, revenue, band
FROM ranked WHERE band <= 2
ORDER BY buyer_id, band, product_id;
```

<details><summary>Compare with the SQLite result</summary>

| buyer_id | product_id | revenue | band |
| --- | --- | --- | --- |
| 10 | 1 | 100 | 1 |
| 11 | 2 | 140 | 1 |
| 11 | 1 | 100 | 2 |
| 12 | 1 | 40 | 1 |
| 12 | 2 | 20 | 2 |
| 12 | 3 | 20 | 2 |
| 13 | 4 | 10 | 1 |

</details>

### Check the logic in Python or JavaScript

Combine repeat purchases before choosing the winning product.

````carousel

```python
totals = {}
for p, amount in [("Bag", 100), ("Cup", 80), ("Cup", 60)]:
    totals[p] = totals.get(p, 0) + amount
for p in sorted(totals, key=totals.get, reverse=True):
    print(p, totals[p])
```

```text
Cup 140
Bag 100
```

<!-- slide -->

```javascript
const totals = new Map();
for (const [p, amount] of [["Bag", 100], ["Cup", 80], ["Cup", 60]]) {
  totals.set(p, (totals.get(p) ?? 0) + amount);
}
for (const [p, amount] of [...totals].sort((a, b) => b[1] - a[1])) {
  console.log(p, amount);
}
```

```text
Cup 140
Bag 100
```

````

> [!pitfall] LIMIT 2 at the end restricts the entire result. It cannot enforce a separate limit for each buyer.

## Practice

A refund arrives as a negative sale. When should it affect rank?

<details><summary>Reveal the answer</summary>

For net revenue, include it in the correct product total before ranking. If the contract excludes nonpositive totals, apply HAVING after summing.

</details>

## Project

Run a timed mock interview. State assumptions in two minutes, solve the ranking problem, then defend your output for a tie, one buyer with one product and an empty input.

## Interview questions

> [!interview] How would you solve a session question instead of a ranking question?
> Order events by user, time and ID. LAG finds the previous event. Mark the first event and qualifying gaps, then cumulative SUM of the flags gives a session number. Agree what happens at exactly 30 minutes.

## Quiz

<details><summary>1. What does one row represent immediately before ranking?</summary>

One buyer and product pair with revenue summed over the agreed period.

</details>

<details><summary>2. Why is Bag not first for buyer 11?</summary>

The cup purchases combine to 140, exceeding the single bag purchase of 100.

</details>

<details><summary>3. What happens when a buyer has only one product?</summary>

The product is in the first band and survives the filter.

</details>

<details><summary>4. Which condition limits the output to two price levels per buyer?</summary>

Filter the dense rank to values at most two in the outer query.

</details>

<details><summary>5. What changes for monthly winners?</summary>

Include month in the grouping key and in the ranking partition alongside the buyer.

</details>

<details><summary>6. How can you detect a missing product after a rewrite?</summary>

Compare complete ordered buyer and product keys with a hand-checked fixture containing ties and repeated purchases.

</details>

- [SQL window functions and query tuning](/practice/quiz/sql-window-functions-and-query-tuning/)

## Glossary and cheat sheet

- **Contract** — Specify output grain, period and tie policy before writing SQL.
- **Preaggregation** — Combine purchases at the buyer and product grain before ranking.
- **Tie policy** — Decide whether the limit counts rows or distinct scores.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Top Two Products in Each Category | Advanced | [Solve it now](/practice/code/top-two-products-per-category/) |
| Sessionise a User's Events | Advanced | [Solve it now](/practice/code/sessionize-events-sql/) |
| Running Revenue by Day | Intermediate | [Solve it now](/practice/code/running-revenue/) |
| The Second Highest Salary | Intermediate | [Solve it now](/practice/code/second-highest-salary/) |
| Month-over-Month Revenue Growth | Advanced | [Solve it now](/practice/code/month-over-month-growth/) |

## Go deeper on the site

- [Track 12 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Lesson 07: SQL Query Optimization — EXPLAIN ANALYZE, Join Algorithms & N+1 Problem](../../../system-design/04-databases/07-sql-query-optimization/README.md).

## Next

Previous: [Optimised Queries: Indexes and Partitioning 2](../09-optimised-queries-indexes-and-partitioning-2/README.md) · Next: [Data Modelling](../11-data-modelling/README.md) · Track overview: [Track: Data Engineering](../README.md)
