# Optimised Queries: Indexes and Partitioning

<!-- hero: databases -->
**Track 12: Data Engineering · Lecture 154 of 182 · Day 174** · Prerequisites: [Window Functions with Date and Time](../07-window-functions-with-date-and-time/README.md).

> **Shared workbook** [Analytical SQL and data modelling · PDF](/notes/sde-program/12-data-engineering/06-sql-5-window-functions.pdf) · See case 08, “Read a job history in order”.

> [!sixty]
> 1. **CTE.** A named query scoped to one statement.
> 2. **View.** A named query that other statements can read.
> 3. **Index.** An ordered access structure maintained when data changes.
> 4. **Watch for this.** Filtering to recent jobs before FIRST_VALUE can turn the latest raise into a fictional starting salary.
> 5. **Try it.** Turn two ordered job starts into contiguous periods.

## Roadmap

Mia joined as a sales rep and became a lead. Payroll wants the starting salary beside every job, plus the end of each period. A join to every earlier job would multiply the rows.

After this lecture you will be able to do four things.

- Derive job intervals.
- Read the first salary.
- Explain uneven buckets.
- Separate query reuse from physical storage.

> [!key] Build job histories with FIRST_VALUE and LEAD, then choose when to use a CTE, view or index.

## Full lessons and diagrams

- [Lesson 05: Composite, Covering & Partial Indexes — Column Order and Leftmost Prefix](../../../system-design/04-databases/05-composite-covering-partial-indexes/README.md)
- [Lesson 07: SQL Query Optimization — EXPLAIN ANALYZE, Join Algorithms & N+1 Problem](../../../system-design/04-databases/07-sql-query-optimization/README.md)
- [Lesson 26: Postgres Table Partitioning — Pruning, Retention & No Sharding](../../../system-design/04-databases/26-postgres-table-partitioning/README.md)

## Read a job history in order

Order each employee’s records by start date. FIRST_VALUE reads the first pay in the frame. LEAD reads the next start, which is the current period’s exclusive end. The final row has no known successor. The jobs table makes employee and start date a unique pair.

![The next recorded start closes the previous job.](images/case.svg)

*The next recorded start closes the previous job.*

### By hand

| Employee | Start | Pay | Next start |
| --- | --- | --- | --- |
| 101 | 2010-05-01 | 7000 | 2017-02-01 |
| 101 | 2017-02-01 | 15000 | NULL |
| 107 | 2024-11-05 | 13000 | NULL |
| 109 | 2019-02-10 | 11000 | NULL |

Which pay applies on 1 February 2017?

<details><summary>Check your reasoning</summary>

15000. The previous interval excludes that boundary. Use start at or before the lookup date and end strictly after it, or a missing end.

</details>

### How it works

A CTE names the timeline for one query. A view can expose the same definition to several reports. Neither promises a stored result. An index on employee_id and started can provide the required order. A physical date partition may still need older rows to recover starting pay. NTILE(4) OVER (ORDER BY pay, employee_id, started) instead splits sorted rows into four nearly equal groups and can separate equal salaries.

### Work through the SQL

Open `08.sql` in the [SQLite lab · ZIP](/downloads/data-engineering/sql-lab.zip). Load `setup.sql` once in a fresh database. This example uses the **workforce** dataset.

```sql
WITH timeline AS (
  SELECT employee_id, started, pay,
         FIRST_VALUE(pay) OVER history AS initial,
         LEAD(started) OVER history AS next_start
  FROM jobs
  WINDOW history AS (
    PARTITION BY employee_id ORDER BY started
  )
)
SELECT * FROM timeline ORDER BY employee_id, started;
```

<details><summary>Compare with the SQLite result</summary>

| employee_id | started | pay | initial | next_start |
| --- | --- | --- | --- | --- |
| 101 | 2010-05-01 | 7000 | 7000 | 2017-02-01 |
| 101 | 2017-02-01 | 15000 | 7000 | NULL |
| 107 | 2024-11-05 | 13000 | 13000 | NULL |
| 109 | 2019-02-10 | 11000 | 11000 | NULL |

</details>

### Check the logic in Python or JavaScript

Turn two ordered job starts into contiguous periods.

````carousel

```python
starts = ["2010-05-01", "2017-02-01"]
for start, end in zip(starts, starts[1:] + ["open"]):
    print(start, end)
```

```text
2010-05-01 2017-02-01
2017-02-01 open
```

<!-- slide -->

```javascript
const starts = ["2010-05-01", "2017-02-01"];
starts.forEach((start, i) => console.log(start, starts[i + 1] ?? "open"));
```

```text
2010-05-01 2017-02-01
2017-02-01 open
```

````

> [!pitfall] Filtering to recent jobs before FIRST_VALUE can turn the latest raise into a fictional starting salary.

## Practice

How does NTILE(4) split ten rows?

<details><summary>Reveal the answer</summary>

Bucket sizes are 3, 3, 2 and 2. If equal pay must stay together, clarify whether distinct pay ranks would be a better policy.

</details>

## Project

Create a view with job start, next start and initial pay. Test an exact promotion date, an employee with one job and a lookup before hiring.

## Interview questions

> [!interview] Is a window partition a storage partition?
> A window partition defines which rows take part in a calculation. A table partition physically separates subsets that the database may skip when reading.

## Quiz

<details><summary>1. What value does LEAD return for the final job by default?</summary>

NULL. There is no next record in that partition.

</details>

<details><summary>2. Can an ordinary view guarantee faster reads?</summary>

No. The database still needs to execute its definition or an equivalent plan.

</details>

<details><summary>3. Which calculation can split tied pay values across groups?</summary>

NTILE. It allocates row positions across buckets.

</details>

<details><summary>4. Why include employee_id before started in the lookup index?</summary>

A search for one employee can then read that employee’s entries in date order.

</details>

<details><summary>5. What does the CTE name refer to after the statement ends?</summary>

Nothing persistent. Use a view when the definition should be available to later queries.

</details>

<details><summary>6. When is a job’s effective end equal to its next job’s start?</summary>

When the history is continuous and the business rule uses exclusive end dates. Record an explicit end if gaps are possible.

</details>

- [Index design and B-trees](/practice/quiz/cs-index-design-basics/)

## Glossary and cheat sheet

- **CTE** — A named query scoped to one statement.
- **View** — A named query that other statements can read.
- **Index** — An ordered access structure maintained when data changes.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| First recorded job | Intermediate | [Solve it now](/practice/code/de-first-day-job/) |
| Starting salary | Intermediate | [Solve it now](/practice/code/de-first-job-salary/) |
| Consecutive busy days | Advanced | [Solve it now](/practice/code/de-human-traffic/) |
| Salary quartiles | Beginner | [Solve it now](/practice/code/de-quartile/) |
| Net salary with bonus | Beginner | [Solve it now](/practice/code/de-net-salary/) |
| Employee directory view | Advanced | [Solve it now](/practice/code/de-emp-view/) |
| Sales totals by product | Advanced | [Solve it now](/practice/code/de-total-sales/) |
| Manager details view | Advanced | [Solve it now](/practice/code/de-manager-details/) |
| One row per store | Beginner | [Solve it now](/practice/code/de-rearranging-products/) |
| Grand Slam titles | Advanced | [Solve it now](/practice/code/de-grand-slam/) |

## Go deeper on the site

- [Track 12 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Lesson 05: Composite, Covering & Partial Indexes — Column Order and Leftmost Prefix](../../../system-design/04-databases/05-composite-covering-partial-indexes/README.md).

## Next

Previous: [Window Functions with Date and Time](../07-window-functions-with-date-and-time/README.md) · Next: [Optimised Queries: Indexes and Partitioning 2](../09-optimised-queries-indexes-and-partitioning-2/README.md) · Track overview: [Track: Data Engineering](../README.md)
