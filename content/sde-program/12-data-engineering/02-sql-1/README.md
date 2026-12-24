# SQL 1

<!-- hero: databases -->
**Track 12: Data Engineering · Lecture 148 of 182 · Day 168** · Prerequisites: [Introduction to Data Engineering](../01-introduction-to-data-engineering/README.md).

> **Shared workbook** [Data pipelines and everyday SQL · PDF](/notes/sde-program/12-data-engineering/01-introduction-to-data-engineering.pdf) · See case 02, “A payroll export for Seattle”.

> [!sixty]
> 1. **Projection.** SELECT chooses columns and expressions.
> 2. **Predicate.** WHERE keeps only rows for which the condition is true.
> 3. **CASE.** Return the result of the first matching branch.
> 4. **Watch for this.** A comparison with NULL evaluates to unknown. Test missing end dates with IS NULL.
> 5. **Try it.** Try a salary just below and exactly on the threshold.

## Roadmap

Payroll asks for active employees based in Seattle, with names in capitals and salaries grouped into two bands. An earlier export included a former employee. Start by defining exactly who belongs.

After this lecture you will be able to do four things.

- Pick the correct input rows.
- Use a subquery for membership.
- Label salaries with CASE.
- Separate reporting from transactional edits.

> [!key] Use SELECT, WHERE, IN and CASE to turn a staff table into a filtered payroll export.

## Full lessons and diagrams

- [Lesson 01: Relational Model & SQL Basics — Keys, Constraints, Join Types & Why SQL](../../../system-design/04-databases/01-relational-model-sql-basics/README.md)
- [Lesson 30: OLTP vs OLAP — Row vs Column Stores, Warehouses, ETL vs ELT](../../../system-design/04-databases/30-oltp-vs-olap/README.md)
- [Querying and Joins: Relational Algebra & Query Execution Order](../../../backend/04-databases-and-data-layer/02-querying-and-joins/README.md)

## A payroll export for Seattle

Read the query from the input outwards. Start with employees, retain rows with no end date, then ask whether the department ID is in the set returned by the Seattle query. Compute the labels only for the remaining rows. UPPER changes the display value without rewriting the stored name.

![The upper band starts at 10,000.](images/case.svg)

*The upper band starts at 10,000.*

### By hand

| ID | Department | Salary | Decision |
| --- | --- | --- | --- |
| 101 | 1 · Seattle | 15000 | upper |
| 102 | 1 · Seattle | 9000 | standard |
| 103 | 1 · Seattle | 10000 | upper |
| 105 | 2 · Paris | 12000 | exclude |
| 110 | missing | 7000 | exclude |

What happens at exactly 10000?

<details><summary>Check your reasoning</summary>

The inclusive comparison puts Bo in the upper band. Using a strict greater-than sign moves that boundary employee.

</details>

### How it works

The payroll app uses online transaction processing (OLTP) for individual edits. Historical reporting uses online analytical processing (OLAP) to scan many pay periods. Roll up months to quarters, drill back to a month, slice a single city or dice a subset of cities and roles. A reporting copy should expose its refresh time so a recent transfer is explainable.

### Work through the SQL

Open `02.sql` in the [SQLite lab · ZIP](/downloads/data-engineering/sql-lab.zip). Load `setup.sql` once in a fresh database. This example uses the **workforce** dataset.

```sql
SELECT id, UPPER(name) AS employee,
       CASE WHEN salary >= 10000 THEN 'upper'
            ELSE 'standard' END AS band
FROM employees
WHERE ended IS NULL
  AND dept_id IN (
    SELECT dept_id FROM departments
    WHERE city = 'Seattle'
  )
ORDER BY id;
```

<details><summary>Compare with the SQLite result</summary>

| id | employee | band |
| --- | --- | --- |
| 101 | MIA | upper |
| 102 | ARI | standard |
| 103 | BO | upper |
| 104 | CY | standard |
| 107 | FAY | upper |
| 108 | GIO | upper |

</details>

### Check the logic in Python or JavaScript

Try a salary just below and exactly on the threshold.

````carousel

```python
for salary in [9999, 10000]:
    print(salary, "upper" if salary >= 10000 else "standard")
```

```text
9999 standard
10000 upper
```

<!-- slide -->

```javascript
for (const salary of [9999, 10000]) {
  console.log(salary, salary >= 10000 ? "upper" : "standard");
}
```

```text
9999 standard
10000 upper
```

````

> [!pitfall] A comparison with NULL evaluates to unknown. Test missing end dates with IS NULL.

## Practice

Seattle now wants three bands with thresholds of 9000 and 12000. Which branch comes first?

<details><summary>Reveal the answer</summary>

Check salary at least 12000 first, then at least 9000, then the remaining salaries. Otherwise the first test consumes the highest salaries as well.

</details>

## Project

Export an active roster with name, department and a pay band. Add a row on each boundary and explain how a missing department should be reported.

## Interview questions

> [!interview] When would a join be clearer than IN?
> Use a join if the export needs department names too. Verify that the lookup has one row per department so the join keeps one row per employee.

## Quiz

<details><summary>1. Which workload is a good fit for an analytical store?</summary>

**Compare three years of margin by region**

An analytical query reads many records and reduces them to groups.

</details>

<details><summary>2. A report goes from one quarterly total to three monthly totals for the same region. What operation is this?</summary>

**Drill down**

Drilling down adds detail within the same population. Rolling up would combine months.

</details>

<details><summary>3. Which action most needs a short OLTP transaction?</summary>

**Deduct stock and confirm the order together**

A failure between the two writes would leave inventory and orders inconsistent.

</details>

<details><summary>4. A source changes its price format. What lets you repair last week’s reports without calling the source again?</summary>

**Keep raw inputs with source versions and arrival times**

Replay needs the original values and enough metadata to select the correct parser.

</details>

<details><summary>5. A worker saves a payment, crashes before acknowledging it and receives it again. What protects the total?</summary>

**Enforce one write per stable payment ID**

The acknowledgement and the write can fail independently. A unique ID lets the sink reject a second copy.

</details>

<details><summary>6. What does SELECT UPPER(name) change in storage?</summary>

Nothing. The expression affects the result, leaving the stored value unchanged.

</details>

- [Data platforms, OLAP and OLTP](/practice/quiz/de-olap-oltp/)

## Glossary and cheat sheet

- **Projection** — SELECT chooses columns and expressions.
- **Predicate** — WHERE keeps only rows for which the condition is true.
- **CASE** — Return the result of the first matching branch.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Weighted average rating | Advanced | [Solve it now](/practice/code/de-weighted-avg-rating/) |
| Staff in Sales or Data | Beginner | [Solve it now](/practice/code/de-department-name/) |
| Employees who have left | Intermediate | [Solve it now](/practice/code/de-not-working-employee/) |
| Flag the accountants | Intermediate | [Solve it now](/practice/code/de-accountant/) |
| Seattle teams | Intermediate | [Solve it now](/practice/code/de-seattle/) |
| Preview a raise | Intermediate | [Solve it now](/practice/code/de-new-salary/) |
| Third highest revenue | Intermediate | [Solve it now](/practice/code/de-third-highest-revenue/) |
| Odd movie IDs | Advanced | [Solve it now](/practice/code/de-movies-not-boring/) |
| Data platforms, OLAP and OLTP · 5 questions | Intermediate | [Take the quiz](/practice/quiz/de-olap-oltp/) |

## Go deeper on the site

- [Track 12 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Lesson 01: Relational Model & SQL Basics — Keys, Constraints, Join Types & Why SQL](../../../system-design/04-databases/01-relational-model-sql-basics/README.md).

## Next

Previous: [Introduction to Data Engineering](../01-introduction-to-data-engineering/README.md) · Next: [SQL 2](../03-sql-2/README.md) · Track overview: [Track: Data Engineering](../README.md)
