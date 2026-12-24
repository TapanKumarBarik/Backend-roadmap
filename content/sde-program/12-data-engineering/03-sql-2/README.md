# SQL 2

<!-- hero: databases -->
**Track 12: Data Engineering · Lecture 149 of 182 · Day 169** · Prerequisites: [SQL 1](../02-sql-1/README.md).

> **Shared workbook** [Data pipelines and everyday SQL · PDF](/notes/sde-program/12-data-engineering/01-introduction-to-data-engineering.pdf) · See case 03, “Find the right teammates”.

> [!sixty]
> 1. **Subquery.** An inner SELECT supplies a value or set.
> 2. **LIKE.** A percent sign matches any sequence and an underscore matches one character.
> 3. **Join key.** A shared identifier relates rows in two tables.
> 4. **Watch for this.** A single NULL in a NOT IN list can make nonmatching comparisons unknown. Use a correlated NOT EXISTS to test absence.
> 5. **Try it.** Compare a prefix match with a substring match.

## Roadmap

Fay has employee ID 107. The support desk needs colleagues on her team who work in Seattle and have a role beginning with Lead. There are several teams in Seattle.

After this lecture you will be able to do four things.

- Resolve a team by ID.
- Read a prefix pattern.
- Group Boolean conditions.
- Find absent matches safely.

> [!key] Combine a scalar subquery, a join and a prefix search to find an employee’s teammates.

## Full lessons and diagrams

- [Querying and Joins: Relational Algebra & Query Execution Order](../../../backend/04-databases-and-data-layer/02-querying-and-joins/README.md)
- [Lesson 01: Relational Model & SQL Basics — Keys, Constraints, Join Types & Why SQL](../../../system-design/04-databases/01-relational-model-sql-basics/README.md)

## Find the right teammates

Resolve Fay’s department first. The unique employee ID makes the lookup scalar. Join each candidate to its department by ID to obtain the city, then apply all the filters with AND. Using the city alone also returns the Sales team.

![The team lookup narrows the search before role matching.](images/case.svg)

*The team lookup narrows the search before role matching.*

### By hand

| Candidate | Same team? | Lead prefix? | Keep? |
| --- | --- | --- | --- |
| 101 · Sales Lead | No | No | No |
| 107 · Engineer | Yes | No | No |
| 108 · Lead | Yes | Yes | Yes |

Would the pattern %Lead% include Sales Lead?

<details><summary>Check your reasoning</summary>

Yes. That pattern accepts the word anywhere. The team condition still excludes employee 101.

</details>

### How it works

Use parentheses around alternatives. To accept Lead or Manager on this team, combine the two role checks inside parentheses before applying AND. A missing reference employee gives no team and no matches. Report a missing reference separately if support needs to distinguish it from an empty team.

### Work through the SQL

Open `03.sql` in the [SQLite lab · ZIP](/downloads/data-engineering/sql-lab.zip). Load `setup.sql` once in a fresh database. This example uses the **workforce** dataset.

```sql
SELECT e.id, e.name, d.department
FROM employees AS e
JOIN departments AS d ON d.dept_id = e.dept_id
WHERE e.dept_id = (
  SELECT dept_id FROM employees WHERE id = 107
)
  AND e.id <> 107 AND d.city = 'Seattle'
  AND e.role LIKE 'Lead%'
ORDER BY e.id;
```

<details><summary>Compare with the SQLite result</summary>

| id | name | department |
| --- | --- | --- |
| 108 | Gio | Data |

</details>

### Check the logic in Python or JavaScript

Compare a prefix match with a substring match.

````carousel

```python
for role in ["Lead", "Sales Lead", "Leader"]:
    print(role, int(role.startswith("Lead")), int("Lead" in role))
```

```text
Lead 1 1
Sales Lead 0 1
Leader 1 1
```

<!-- slide -->

```javascript
for (const role of ["Lead", "Sales Lead", "Leader"]) {
  console.log(role, +role.startsWith("Lead"), +role.includes("Lead"));
}
```

```text
Lead 1 1
Sales Lead 0 1
Leader 1 1
```

````

> [!pitfall] A single NULL in a NOT IN list can make nonmatching comparisons unknown. Use a correlated NOT EXISTS to test absence.

## Practice

Return every department with no employees, even if a staff row has a missing team.

<details><summary>Reveal the answer</summary>

Start with departments d. Keep a department when NOT EXISTS (SELECT 1 FROM employees e WHERE e.dept_id = d.dept_id). Research survives.

</details>

## Project

Build a team finder. Test a missing ID, two colleagues with the same name, a literal underscore in a role and an unassigned employee.

## Interview questions

> [!interview] Why look up an employee by ID instead of name?
> Names can collide or change. A unique ID bounds the scalar lookup to one row and gives a clear missing-record case.

## Quiz

<details><summary>1. Which operator tests membership in several department IDs?</summary>

IN accepts a set of IDs. Equality against a scalar subquery assumes one value.

</details>

<details><summary>2. Does Lead% match Lead on its own?</summary>

Yes. The wildcard can match zero characters.

</details>

<details><summary>3. How many characters does the underscore match in a LIKE pattern?</summary>

Exactly one. Escape it if the underscore itself is meaningful.

</details>

<details><summary>4. What happens if employee 107 is missing?</summary>

The scalar result is NULL. Equality against that value selects no teammates.

</details>

<details><summary>5. Why join departments by ID instead of city?</summary>

Several departments can occupy one city. A city match would admit colleagues from other teams.

</details>

<details><summary>6. How do you exclude Fay if she later becomes a lead?</summary>

Keep the explicit ID exclusion. A role condition can change when Fay is promoted.

</details>

- [Relational Model & SQL Basics](/practice/quiz/db-relational-model-sql-basics/)

## Glossary and cheat sheet

- **Subquery** — An inner SELECT supplies a value or set.
- **LIKE** — A percent sign matches any sequence and an underscore matches one character.
- **Join key** — A shared identifier relates rows in two tables.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Recent releases | Beginner | [Solve it now](/practice/code/de-movies-released-after-2014/) |
| Find a keyword | Advanced | [Solve it now](/practice/code/de-keywords/) |
| Horror releases | Beginner | [Solve it now](/practice/code/de-horror-genre/) |
| Staff in Sales or Data | Beginner | [Solve it now](/practice/code/de-department-name/) |
| Employee 107 and teammates | Intermediate | [Solve it now](/practice/code/de-employee-107/) |
| Missing job history | Beginner | [Solve it now](/practice/code/de-no-job-history/) |
| US departments | Advanced | [Solve it now](/practice/code/de-department-in-us/) |
| Hired before the manager | Intermediate | [Solve it now](/practice/code/de-joined-first/) |
| Departments with no staff | Beginner | [Solve it now](/practice/code/de-department-no-emp/) |
| Human Resources roster | Intermediate | [Solve it now](/practice/code/de-human-resources/) |

## Go deeper on the site

- [Track 12 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Querying and Joins: Relational Algebra & Query Execution Order](../../../backend/04-databases-and-data-layer/02-querying-and-joins/README.md).

## Next

Previous: [SQL 1](../02-sql-1/README.md) · Next: [SQL 3](../04-sql-3/README.md) · Track overview: [Track: Data Engineering](../README.md)
