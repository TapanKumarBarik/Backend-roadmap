# SQL 4

<!-- hero: databases -->
**Track 12: Data Engineering · Lecture 151 of 182 · Day 171** · Prerequisites: [SQL 3](../04-sql-3/README.md).

> **Shared workbook** [Data pipelines and everyday SQL · PDF](/notes/sde-program/12-data-engineering/01-introduction-to-data-engineering.pdf) · See case 05, “Count people, including empty teams”.

> [!sixty]
> 1. **Grain.** The meaning of one output row.
> 2. **GROUP BY.** Collect rows with equal grouping keys.
> 3. **HAVING.** Filter groups after aggregation.
> 4. **Watch for this.** COUNT(*) includes the placeholder row. COUNT(e.id) ignores its NULL key.
> 5. **Try it.** Compare row count with the count of known employee IDs.

## Roadmap

A staffing report shows one person in Research even though the department has no hires. The query counted the placeholder created by a left join.

After this lecture you will be able to do four things.

- State the group key.
- Preserve empty departments.
- Compare counts.
- Filter the completed groups.

> [!key] Count active staff and calculate payroll by department, including teams with no active employees.

## Full lessons and diagrams

- [Querying and Joins: Relational Algebra & Query Execution Order](../../../backend/04-databases-and-data-layer/02-querying-and-joins/README.md)
- [Lesson 30: OLTP vs OLAP — Row vs Column Stores, Warehouses, ETL vs ELT](../../../system-design/04-databases/30-oltp-vs-olap/README.md)

## Count people, including empty teams

Start from the departments list so empty teams survive. Put the active employment condition in ON. A department containing only former staff also needs a placeholder. Count a required employee key, then compute payroll and replace an empty sum with zero for this report.

![Count only matched employee IDs in the Research group.](images/case.svg)

*Count only matched employee IDs in the Research group.*

### By hand

| Department | Joined rows | Active IDs | Payroll |
| --- | --- | --- | --- |
| Sales | 4 | 4 | 43000 |
| Human Resources | 1 | 1 | 8000 |
| Data | 2 | 2 | 28000 |
| Research | 1 | 0 | 0 |
| Finance | 1 | 1 | 11000 |

Which departments meet a minimum of two active employees?

<details><summary>Check your reasoning</summary>

Sales and Data. HAVING COUNT(e.id) >= 2 selects them after grouping.

</details>

### How it works

WHERE removes individual rows before grouping. HAVING tests the aggregate. Group by a stable identifier plus the display name so two teams with the same label stay separate. To calculate a company average, divide the total salary by the number of known salaries. Averaging departmental averages gives a small team as much weight as a large one.

### Work through the SQL

Open `05.sql` in the [SQLite lab · ZIP](/downloads/data-engineering/sql-lab.zip). Load `setup.sql` once in a fresh database. This example uses the **workforce** dataset.

```sql
SELECT d.department, COUNT(e.id) AS staff,
       COALESCE(SUM(e.salary), 0) AS payroll
FROM departments AS d
LEFT JOIN employees AS e
  ON e.dept_id = d.dept_id AND e.ended IS NULL
GROUP BY d.dept_id, d.department
HAVING COUNT(e.id) >= 2
ORDER BY d.dept_id;
```

<details><summary>Compare with the SQLite result</summary>

| department | staff | payroll |
| --- | --- | --- |
| Sales | 4 | 43000 |
| Data | 2 | 28000 |

</details>

### Check the logic in Python or JavaScript

Compare row count with the count of known employee IDs.

````carousel

```python
for ids in [[107, 108], [None]]:
    print(len(ids), sum(i is not None for i in ids))
```

```text
2 2
1 0
```

<!-- slide -->

```javascript
for (const ids of [[107, 108], [null]]) {
  console.log(ids.length, ids.filter(i => i !== null).length);
}
```

```text
2 2
1 0
```

````

> [!pitfall] COUNT(*) includes the placeholder row. COUNT(e.id) ignores its NULL key.

## Practice

What is the active company mean in the table?

<details><summary>Reveal the answer</summary>

The total is 90000 across eight active staff, or 11250. Exclude missing salaries from both numerator and denominator when calculating a mean of known values.

</details>

## Project

Make an audit with headcount, total pay and average pay by team. Add a department with only former employees and check that it reports zero headcount and an undefined average.

## Interview questions

> [!interview] When does COUNT(DISTINCT employee_id) fail to fix the dashboard?
> It can repair headcount while duplicated bonus or job rows still inflate payroll. Aggregate each input to one row per employee before combining measures.

## Quiz

<details><summary>1. What is the grain of the report?</summary>

One row per department that meets the group filter.

</details>

<details><summary>2. Which condition checks whether a group is large enough?</summary>

HAVING compares the aggregate count with the staffing threshold.

</details>

<details><summary>3. Why keep department ID in GROUP BY?</summary>

A display name might identify several distinct teams.

</details>

<details><summary>4. How many rows remain if the minimum headcount becomes three?</summary>

One. Only Sales has at least three active employees.

</details>

<details><summary>5. What is the average salary of an empty team?</summary>

Undefined. AVG returns NULL because there are no known salaries.

</details>

<details><summary>6. Why can a team containing only former staff disappear?</summary>

Filtering after a join can remove all its matches. Apply the active condition in ON to preserve it.

</details>

- [SQL joins, grouping and NULL](/practice/quiz/sql-joins-and-grouping/)

## Glossary and cheat sheet

- **Grain** — The meaning of one output row.
- **GROUP BY** — Collect rows with equal grouping keys.
- **HAVING** — Filter groups after aggregation.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Third highest salary | Advanced | [Solve it now](/practice/code/de-3rd-highest/) |
| Departments with four or more people | Intermediate | [Solve it now](/practice/code/de-4-or-more-employees/) |
| Candidates with both skills | Intermediate | [Solve it now](/practice/code/de-candidates-skills/) |
| Salary floor of 9000 | Intermediate | [Solve it now](/practice/code/de-atleast-9000/) |
| Below the team average | Intermediate | [Solve it now](/practice/code/de-less-salary/) |
| Average salary by team | Beginner | [Solve it now](/practice/code/de-average-salary/) |
| Employee count by department | Intermediate | [Solve it now](/practice/code/de-no-of-employees/) |
| More than 40 percent of payroll | Advanced | [Solve it now](/practice/code/de-salary-40/) |
| Department staffing levels | Advanced | [Solve it now](/practice/code/de-department-level/) |
| Recommendations from similar buyers | Intermediate | [Solve it now](/practice/code/de-products-recommendation/) |

## Go deeper on the site

- [Track 12 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Querying and Joins: Relational Algebra & Query Execution Order](../../../backend/04-databases-and-data-layer/02-querying-and-joins/README.md).

## Next

Previous: [SQL 3](../04-sql-3/README.md) · Next: [SQL 5: Window Functions](../06-sql-5-window-functions/README.md) · Track overview: [Track: Data Engineering](../README.md)
