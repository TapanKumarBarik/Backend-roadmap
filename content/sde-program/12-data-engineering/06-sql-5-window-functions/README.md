# SQL 5: Window Functions

<!-- hero: databases -->
**Track 12: Data Engineering · Lecture 152 of 182 · Day 172** · Prerequisites: [SQL 4](../05-sql-4/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/12-data-engineering/06-sql-5-window-functions.pdf) (11 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Window.** Calculate across related rows while retaining each input row.
> 2. **Partition.** Restart a window calculation for each group of keys.
> 3. **Peer group.** Rows equal on every window ordering expression are peers.
> 4. **Watch for this.** Putting the employee ID in the DENSE_RANK ordering breaks salary ties. Use it only for a separate row number or final display sort.
> 5. **Try it.** Insert a fifth salary and locate the gap after the tie.

## Roadmap

A manager wants the top three salaries in Sales. Two employees earn 9000. Should you return three people or everyone in the three highest distinct pay bands?

After this lecture you will be able to do four things.

- Rank tied salaries.
- Keep employee detail.
- Choose an explicit frame.
- Filter a window result.

> [!key] Compare RANK, DENSE_RANK and ROW_NUMBER on tied salaries and calculate team totals with a window.

## Full lessons and diagrams

- [Querying and Joins: Relational Algebra & Query Execution Order](../../../backend/04-databases-and-data-layer/02-querying-and-joins/README.md)
- [Lesson 07: SQL Query Optimization — EXPLAIN ANALYZE, Join Algorithms & N+1 Problem](../../../system-design/04-databases/07-sql-query-optimization/README.md)

## Rank people or pay bands

Start with employees in descending pay order within each department. ROW_NUMBER assigns a unique position. RANK gives ties the first position of the group and leaves a gap after it. DENSE_RANK counts distinct pay values. Add a hypothetical fifth salary of 8000 to make the gap visible.

![A tie occupies two positions but only one pay band.](images/case.svg)

*A tie occupies two positions but only one pay band.*

### By hand

| Pay | Row number | Rank | Dense rank |
| --- | --- | --- | --- |
| 15000 | 1 | 1 | 1 |
| 10000 | 2 | 2 | 2 |
| 9000 | 3 | 3 | 3 |
| 9000 | 4 | 3 | 3 |
| 8000 | 5 | 5 | 4 |

Which filter returns exactly three people if at least three exist?

<details><summary>Check your reasoning</summary>

Use ROW_NUMBER with a stable ID as a tie-breaker and filter positions up to three in an outer query. Dense rank up to three returns four people here.

</details>

### How it works

SUM(salary) OVER (PARTITION BY dept_id) repeats the full team payroll on every employee row. Adding ORDER BY changes the default frame for an aggregate. For a transaction-by-transaction cumulative sum use an explicit ROWS frame from unbounded preceding to the current row and a unique ordering.

### Work through the SQL

Open `06.sql` in the [SQLite lab · ZIP](/downloads/data-engineering/sql-lab.zip). Load `setup.sql` once in a fresh database. This example uses the **workforce** dataset.

```sql
SELECT id, salary,
       RANK() OVER by_pay AS place,
       DENSE_RANK() OVER by_pay AS band,
       SUM(salary) OVER (PARTITION BY dept_id) AS payroll
FROM employees
WHERE dept_id = 1
WINDOW by_pay AS (PARTITION BY dept_id ORDER BY salary DESC)
ORDER BY salary DESC, id;
```

<details><summary>Compare with the SQLite result</summary>

| id | salary | place | band | payroll |
| --- | --- | --- | --- | --- |
| 101 | 15000 | 1 | 1 | 43000 |
| 103 | 10000 | 2 | 2 | 43000 |
| 102 | 9000 | 3 | 3 | 43000 |
| 104 | 9000 | 3 | 3 | 43000 |

</details>

### Check the logic in Python or JavaScript

Insert a fifth salary and locate the gap after the tie.

````carousel

```python
pay = [15000, 10000, 9000, 9000, 8000]
bands = sorted(set(pay), reverse=True)
for p in pay:
    print(p, pay.index(p) + 1, bands.index(p) + 1)
```

```text
15000 1 1
10000 2 2
9000 3 3
9000 3 3
8000 5 4
```

<!-- slide -->

```javascript
const pay = [15000, 10000, 9000, 9000, 8000];
const bands = [...new Set(pay)];
for (const p of pay) {
  console.log(p, pay.indexOf(p) + 1, bands.indexOf(p) + 1);
}
```

```text
15000 1 1
10000 2 2
9000 3 3
9000 3 3
8000 5 4
```

````

> [!pitfall] Putting the employee ID in the DENSE_RANK ordering breaks salary ties. Use it only for a separate row number or final display sort.

## Practice

A department pays 12, 12 and 9. What is the second highest salary?

<details><summary>Reveal the answer</summary>

DENSE_RANK gives 1, 1, 2 so the answer is 9. RANK gives 1, 1, 3 so there is no row at rank two.

</details>

## Project

Produce one report for the top two distinct salary bands and another for exactly two employee IDs per department. Show the difference with a tie at the boundary.

## Interview questions

> [!interview] Why filter a rank in an outer SELECT?
> The window operates on the rows that survived WHERE and grouping. A derived table or common table expression lets the next query filter the calculated column.

## Quiz

<details><summary>1. What changes when rank restarts for each team?</summary>

The partition key determines which employees compete against one another.

</details>

<details><summary>2. Does a window sum remove detail rows?</summary>

No. A window adds a value to each surviving input row.

</details>

<details><summary>3. Which rank comes after three people tied in first position?</summary>

RANK returns four next. DENSE_RANK returns two.

</details>

<details><summary>4. How do you guarantee a reproducible row number across tied salaries?</summary>

Order by salary and then a unique stable ID inside ROW_NUMBER.

</details>

<details><summary>5. Does the order inside OVER guarantee display order?</summary>

No. Add ORDER BY to the final SELECT.

</details>

<details><summary>6. Which sum gives every row the entire team payroll?</summary>

Use SUM over the department partition without a window ordering or specify the full frame explicitly.

</details>

- [SQL window functions and query tuning](/practice/quiz/sql-window-functions-and-query-tuning/)

## Glossary and cheat sheet

- **Window** — Calculate across related rows while retaining each input row.
- **Partition** — Restart a window calculation for each group of keys.
- **Peer group** — Rows equal on every window ordering expression are peers.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Dense salary ranks | Beginner | [Solve it now](/practice/code/de-department-wise-salary-analysis/) |
| Shared salaries | Intermediate | [Solve it now](/practice/code/de-same-salaries/) |
| Fifth highest pay band | Beginner | [Solve it now](/practice/code/de-5th-highest/) |
| Longest winning streak | Advanced | [Solve it now](/practice/code/de-winning-streak/) |
| Take-home pay by team | Intermediate | [Solve it now](/practice/code/de-salaries-after-taxes/) |

## Go deeper on the site

- [Track 12 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Querying and Joins: Relational Algebra & Query Execution Order](../../../backend/04-databases-and-data-layer/02-querying-and-joins/README.md).

## Next

Previous: [SQL 4](../05-sql-4/README.md) · Next: [Window Functions with Date and Time](../07-window-functions-with-date-and-time/README.md) · Track overview: [Track: Data Engineering](../README.md)
