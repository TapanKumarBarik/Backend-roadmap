# SQL 3

<!-- hero: databases -->
**Track 12: Data Engineering · Lecture 150 of 182 · Day 170** · Prerequisites: [SQL 2](../03-sql-2/README.md).

> **Shared workbook** [Data pipelines and everyday SQL · PDF](/notes/sde-program/12-data-engineering/01-introduction-to-data-engineering.pdf) · See case 04, “Keep the employees without a bonus”.

> [!sixty]
> 1. **Inner join.** Keep matching pairs.
> 2. **Left join.** Keep every left row, filling missing right columns with NULL.
> 3. **Self join.** Use two aliases to describe roles in one table.
> 4. **Watch for this.** A left join preserves a left row at least once. Two matching payments still produce two output rows.
> 5. **Try it.** Keep every employee while filtering the optional lookup.

## Roadmap

Finance wants every Sales employee, their manager and any bonus below 1000. Large bonuses must be hidden and employees without a qualifying payment must stay on the roster.

After this lecture you will be able to do four things.

- Match managers to employees.
- Preserve optional rows.
- Decide where a predicate belongs.
- Detect a join that multiplies pay.

> [!key] Use inner, left and self joins to keep a complete roster when optional bonus data is missing.

## Full lessons and diagrams

- [Querying and Joins: Relational Algebra & Query Execution Order](../../../backend/04-databases-and-data-layer/02-querying-and-joins/README.md)
- [Lesson 02: Database Normalization — 1NF, 2NF, 3NF, Anomalies & Junction Tables](../../../system-design/04-databases/02-database-normalization/README.md)

## Keep the employees without a bonus

Use employees twice. The employee alias supplies manager_id and the manager alias supplies the corresponding name. A left join preserves Mia, who has no manager. The bonus subquery exposes only eligible payments. A missing result means there is no eligible payment, which differs from a recorded zero.

![The left join keeps both names.](images/case.svg)

*The left join keeps both names.*

### By hand

| Employee | Manager | Stored bonus | Displayed |
| --- | --- | --- | --- |
| Mia | none | 1000 | NULL |
| Ari | Mia | 400 | 400 |
| Bo | Mia | none | NULL |
| Cy | Mia | 2000 | NULL |

If the bonus limit moves to the outer WHERE clause, who survives?

<details><summary>Check your reasoning</summary>

Only Ari. Bo’s missing value fails the comparison, and Mia and Cy have values outside the limit.

</details>

### How it works

An inner join against departments is appropriate when a matching Sales department is required. For optional data, put eligibility in ON or prefilter the joined input. Check the right key for uniqueness. If bonuses are monthly, aggregate at the requested employee and month grain before joining.

### Work through the SQL

Open `04.sql` in the [SQLite lab · ZIP](/downloads/data-engineering/sql-lab.zip). Load `setup.sql` once in a fresh database. This example uses the **workforce** dataset.

```sql
SELECT e.name, m.name AS manager, b.bonus
FROM employees AS e
JOIN departments AS d ON d.dept_id = e.dept_id
LEFT JOIN employees AS m ON m.id = e.manager_id
LEFT JOIN (
  SELECT employee_id, bonus FROM bonuses
  WHERE bonus < 1000
) AS b ON b.employee_id = e.id
WHERE d.department = 'Sales'
ORDER BY e.id;
```

<details><summary>Compare with the SQLite result</summary>

| name | manager | bonus |
| --- | --- | --- |
| Mia | NULL | NULL |
| Ari | Mia | 400 |
| Bo | Mia | NULL |
| Cy | Mia | NULL |

</details>

### Check the logic in Python or JavaScript

Keep every employee while filtering the optional lookup.

````carousel

```python
bonus = {101: 1000, 102: 400, 104: 2000}
for emp in range(101, 105):
    value = bonus.get(emp)
    print(emp, value if value is not None and value < 1000 else "-")
```

```text
101 -
102 400
103 -
104 -
```

<!-- slide -->

```javascript
const bonus = new Map([[101, 1000], [102, 400], [104, 2000]]);
for (let emp = 101; emp <= 104; emp++) {
  const value = bonus.get(emp);
  console.log(emp, value != null && value < 1000 ? value : "-");
}
```

```text
101 -
102 400
103 -
104 -
```

````

> [!pitfall] A left join preserves a left row at least once. Two matching payments still produce two output rows.

## Practice

What if the report should exclude people who received a large bonus but retain people with no bonus?

<details><summary>Reveal the answer</summary>

Join all bonuses first. Then keep rows where the bonus is below 1000 or the matched bonus key is missing. That returns Ari and Bo.

</details>

## Project

Add two bonus instalments for one employee in a separate table. Produce one line per employee and compare filtering each instalment with filtering the monthly sum.

## Interview questions

> [!interview] How do you spot accidental row multiplication?
> Compare counts before and after the join, then group by the expected key and inspect groups with more than one result. Trace one key through both inputs.

## Quiz

<details><summary>1. Why can Mia have a NULL manager and still appear?</summary>

The manager lookup is a left join from her employee row.

</details>

<details><summary>2. Does a bonus of exactly 1000 appear?</summary>

No. The subquery uses a strict upper limit.

</details>

<details><summary>3. What happens to a stored bonus of zero?</summary>

It qualifies. Zero is a known payment value.

</details>

<details><summary>4. Can the filtered result distinguish a hidden bonus from a missing bonus?</summary>

No. Both lead to NULL here. Compute a separate flag before filtering if authorised to expose it.

</details>

<details><summary>5. How many rows does an employee with three qualifying matches generate?</summary>

Three. Aggregate first if the report requires one row per employee.

</details>

<details><summary>6. Which alias supplies the manager’s display name?</summary>

The second employees alias, m. The employee row e only carries the manager ID.

</details>

- [SQL joins, grouping and NULL](/practice/quiz/sql-joins-and-grouping/)

## Glossary and cheat sheet

- **Inner join** — Keep matching pairs.
- **Left join** — Keep every left row, filling missing right columns with NULL.
- **Self join** — Use two aliases to describe roles in one table.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| African cities | Beginner | [Solve it now](/practice/code/de-african-cities/) |
| Best placement offers | Intermediate | [Solve it now](/practice/code/de-placements/) |
| Ad-free sessions | Intermediate | [Solve it now](/practice/code/de-ad-free-sessions/) |
| Small or missing bonus | Intermediate | [Solve it now](/practice/code/de-bonus-less-than-1000/) |
| Sellers without lamp sales | Advanced | [Solve it now](/practice/code/de-sales-person/) |
| Sales roles | Advanced | [Solve it now](/practice/code/de-job-like-sales/) |
| European assignments | Advanced | [Solve it now](/practice/code/de-europe/) |
| Manager has left | Intermediate | [Solve it now](/practice/code/de-manager-left/) |
| Product sales detail | Beginner | [Solve it now](/practice/code/de-product-sales/) |
| Replace the employee ID | Beginner | [Solve it now](/practice/code/de-replace-the-employee-id/) |

## Go deeper on the site

- [Track 12 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Querying and Joins: Relational Algebra & Query Execution Order](../../../backend/04-databases-and-data-layer/02-querying-and-joins/README.md).

## Next

Previous: [SQL 2](../03-sql-2/README.md) · Next: [SQL 4](../05-sql-4/README.md) · Track overview: [Track: Data Engineering](../README.md)
