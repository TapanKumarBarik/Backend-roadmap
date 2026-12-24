# Data Modelling

<!-- hero: databases -->
**Track 12: Data Engineering · Lecture 157 of 182 · Day 177** · Prerequisites: [SQL: FAANG Question Prep](../10-sql-faang-question-prep/README.md).

> **Shared workbook** [Analytical SQL and data modelling · PDF](/notes/sde-program/12-data-engineering/06-sql-5-window-functions.pdf) · See case 11, “Keep history when a buyer moves”.

> [!sixty]
> 1. **Fact.** One measurable event at a declared grain.
> 2. **Dimension.** Descriptive context such as buyer, product or sale date.
> 3. **Surrogate key.** An internal identifier for one dimension row or version.
> 4. **Watch for this.** A current balance is a snapshot. Summing daily closing balances repeats the same money. Sum disjoint sales flows instead.
> 5. **Try it.** Check both sides of the move and the exact first day in Delhi.

## Roadmap

Buyer 11 moves from Pune to Delhi on 1 December. A July bag purchase must remain in Pune. A report that joins all purchases to today’s customer profile rewrites history.

After this lecture you will be able to do four things.

- Choose a fact grain.
- Link descriptive tables.
- Preserve history.
- Check that totals survive a join.

> [!key] Model sales with a star schema and preserve historical customer regions using Type 2 dimensions.

## Full lessons and diagrams

- [OLAP & Data Warehousing: Columnar Storage, Vectorization & CDC](../../../backend/04-databases-and-data-layer/09-olap-and-data-warehousing/README.md)
- [Lesson 03: Denormalization — Counter Caches, Materialized Views & Consistency](../../../system-design/04-databases/03-denormalization/README.md)
- [Lesson 30: OLTP vs OLAP — Row vs Column Stores, Warehouses, ETL vs ELT](../../../system-design/04-databases/30-oltp-vs-olap/README.md)

## Keep history when a buyer moves

Draw a star with a sale at its centre and buyer, product and calendar dimensions around it. One row represents one sale ID in this lab. Keep the source buyer ID for reconciliation and resolve the version key during loading. Track changes with start-inclusive, end-exclusive dates.

![Each sale links to one version of each dimension.](images/case.svg)

*Each sale links to one version of each dimension.*

### By hand

| Sale ID | Sold | Buyer version | City | Amount |
| --- | --- | --- | --- | --- |
| 2 | 1 Jul | 51 | Pune | 100 |
| 3 | 5 Dec | 52 | Delhi | 80 |
| 4 | 6 Dec | 52 | Delhi | 60 |

How much revenue belongs to each city?

<details><summary>Check your reasoning</summary>

Pune receives 100 and Delhi receives 140. A join to the current row alone would give Delhi all 240. Joining both versions by buyer ID alone doubles the total.

</details>

### How it works

A Type 1 change overwrites an attribute, useful for correcting a spelling error. A Type 2 change closes the old row and creates a new surrogate key. Check that each incoming sale matches exactly one interval. Store that key so reporting needs only an equality join. Flattening descriptive fields into the dimension reduces joins but makes consistent updates more important.

### Work through the SQL

Open `11.sql` in the [SQLite lab · ZIP](/downloads/data-engineering/sql-lab.zip). Load `setup.sql` once in a fresh database. This example uses the **market** dataset.

```sql
WITH buyers(sk, buyer_id, city, since, until) AS (
  VALUES (51, 11, 'Pune', '2024-01-01', '2024-12-01'),
         (52, 11, 'Delhi', '2024-12-01', NULL)
)
SELECT b.sk, b.city, SUM(s.amount) AS revenue
FROM sales AS s
JOIN buyers AS b ON b.buyer_id = s.buyer_id
 AND s.sold >= b.since
 AND (b.until IS NULL OR s.sold < b.until)
WHERE s.buyer_id = 11
GROUP BY b.sk, b.city ORDER BY b.sk;
```

<details><summary>Compare with the SQLite result</summary>

| sk | city | revenue |
| --- | --- | --- |
| 51 | Pune | 100 |
| 52 | Delhi | 140 |

</details>

### Check the logic in Python or JavaScript

Check both sides of the move and the exact first day in Delhi.

````carousel

```python
versions = [(51, "2024-01-01", "2024-12-01"), (52, "2024-12-01", None)]
for day in ["2024-07-01", "2024-12-01", "2024-12-05"]:
    matches = [k for k, a, b in versions if a <= day and (not b or day < b)]
    assert len(matches) == 1
    print(day, matches[0])
```

```text
2024-07-01 51
2024-12-01 52
2024-12-05 52
```

<!-- slide -->

```javascript
const versions = [[51, "2024-01-01", "2024-12-01"], [52, "2024-12-01", null]];
for (const day of ["2024-07-01", "2024-12-01", "2024-12-05"]) {
  const matches = versions.filter(([, a, b]) => a <= day && (!b || day < b));
  if (matches.length !== 1) throw Error("ambiguous history");
  console.log(day, matches[0][0]);
}
```

```text
2024-07-01 51
2024-12-01 52
2024-12-05 52
```

````

> [!pitfall] A current balance is a snapshot. Summing daily closing balances repeats the same money. Sum disjoint sales flows instead.

## Practice

A delivery row gains packed, shipped and delivered timestamps. Should each update create another sale?

<details><summary>Reveal the answer</summary>

Use an accumulating snapshot at one row per shipment for milestones. Keep the sales measure on the original fact, especially when one sale ships in two boxes.

</details>

## Project

Build a buyer dimension with a change on 1 December. Test the day before, the exact boundary and a late July event. Prove that row count and total revenue survive the join.

## Interview questions

> [!interview] What should happen when an old sale arrives after the move?
> Use the sale date to resolve the historical version. Quarantine zero or multiple matches, repair missing or overlapping intervals and replay by sale ID.

## Quiz

<details><summary>1. Many order lines reference one product version. How should they join?</summary>

**Each line carries a foreign key to one dimension row**

A unique dimension key gives each fact at most one match.

</details>

<details><summary>2. What makes this design a star schema?</summary>

**A central sales fact joins directly to product, store and day dimensions**

Each dimension supplies descriptive context via a direct join to the fact.

</details>

<details><summary>3. The grain is one delivered order line. Which field is a measure on that fact?</summary>

**Units delivered**

Units describe the event and can be summed across compatible lines.

</details>

<details><summary>4. How should a slowly changing dimension preserve the region at sale time after a customer moves?</summary>

**Close the old version and insert a new one with a new key**

Type 2 keeps both versions. The fact references the version effective at event time.

</details>

<details><summary>5. Why repeat a category label in a product dimension?</summary>

**To reduce the joins needed to group by category**

A flattened dimension makes reads simpler while repeating values.

</details>

<details><summary>6. An order can contain several lines and line numbers restart per order. What identifies a line?</summary>

**Order ID and line number together**

Neither individual field distinguishes every line. Enforce uniqueness on the pair.

</details>

<details><summary>7. A customer ID remains fixed across two historical versions. What distinguishes them in a Type 2 dimension?</summary>

**A different surrogate key per version**

An internal key identifies the exact version even when the source identifier is stable.

</details>

<details><summary>8. One row per shipment gains packed, dispatched and delivered dates over time. Which fact design fits?</summary>

**Accumulating snapshot**

The row follows one process as milestones arrive. A periodic snapshot instead samples state at fixed times.

</details>

<details><summary>9. Which measure can be added across days and stores for one currency?</summary>

**Net sales amount for disjoint order lines**

Summing flows across disjoint events is valid. A balance repeats state and an average needs its denominator.

</details>

<details><summary>10. A manager renames a category copied onto many product rows. What risk does this add?</summary>

**Partial updates produce inconsistent labels**

Each copy must follow the same update policy. Check that the intended versions agree after a rename.

</details>

- [Dimensional modelling](/practice/quiz/de-dimensional-models/)

## Glossary and cheat sheet

- **Fact** — One measurable event at a declared grain.
- **Dimension** — Descriptive context such as buyer, product or sale date.
- **Surrogate key** — An internal identifier for one dimension row or version.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Revenue per Category | Intermediate | [Solve it now](/practice/code/revenue-per-category/) |
| Orders per Customer | Intermediate | [Solve it now](/practice/code/orders-per-customer/) |
| Average Order Value by Country | Advanced | [Solve it now](/practice/code/average-order-value-by-country/) |
| Dimensional modelling · 10 questions | Intermediate | [Take the quiz](/practice/quiz/de-dimensional-models/) |

## Go deeper on the site

- [Track 12 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [OLAP & Data Warehousing: Columnar Storage, Vectorization & CDC](../../../backend/04-databases-and-data-layer/09-olap-and-data-warehousing/README.md).

## Next

Previous: [SQL: FAANG Question Prep](../10-sql-faang-question-prep/README.md) · Next: [Data Warehousing with Apache Hive](../12-data-warehousing-with-apache-hive/README.md) · Track overview: [Track: Data Engineering](../README.md)
