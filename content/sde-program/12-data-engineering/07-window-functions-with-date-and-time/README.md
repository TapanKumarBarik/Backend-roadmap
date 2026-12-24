# Window Functions with Date and Time

<!-- hero: databases -->
**Track 12: Data Engineering · Lecture 153 of 182 · Day 173** · Prerequisites: [SQL 5: Window Functions](../06-sql-5-window-functions/README.md).

> **Shared workbook** [Analytical SQL and data modelling · PDF](/notes/sde-program/12-data-engineering/06-sql-5-window-functions.pdf) · See case 07, “Seven days or seven rows”.

> [!sixty]
> 1. **Half-open interval.** Include the start and exclude the next boundary.
> 2. **LAG.** Read a preceding row in the chosen order.
> 3. **Calendar spine.** A list with one row per date, including days without activity.
> 4. **Watch for this.** An inclusive end at midnight admits the first event of the next period. Subtracting a second can miss fractional timestamps.
> 5. **Try it.** Enumerate the seven included dates with a fixed UTC boundary.

## Roadmap

A seller wants sales for the previous seven complete calendar days. The report runs on 1 January. A quiet shop has only two recorded sale dates in December, so seven sales rows could reach months into history.

After this lecture you will be able to do four things.

- Choose date boundaries.
- Translate date functions.
- Detect missing dates.
- Compare adjacent days.

> [!key] Calculate complete reporting periods and see why LAG can skip a missing calendar day.

## Full lessons and diagrams

- [Lesson 18: Time-Series Databases — Downsampling, Retention & Cardinality](../../../system-design/04-databases/18-time-series-databases/README.md)
- [Querying and Joins: Relational Algebra & Query Execution Order](../../../backend/04-databases-and-data-layer/02-querying-and-joins/README.md)

## Seven days or seven rows

First choose a reporting zone. For dates already expressed in that zone the interval is 25 December through 31 December. Subtract seven days from the report date to get the lower boundary. Use the report date itself as the exclusive upper boundary. Compare the raw date column against both bounds.

![The lower boundary is included and the upper boundary is excluded.](images/case.svg)

*The lower boundary is included and the upper boundary is excluded.*

### By hand

| Comment date | Offset from 1 Jan | Include? |
| --- | --- | --- |
| 24 Dec | −8 days | No |
| 25 Dec | −7 days | Yes |
| 26 Dec | −6 days | Yes |
| 31 Dec | −1 day | Yes |
| 1 Jan | 0 days | No |

On 31 December what date does LAG return after grouping the included comments by day?

<details><summary>Check your reasoning</summary>

26 December. A window follows the rows you give it. To compare against 30 December, generate every day, left join counts and fill confirmed gaps with zero first.

</details>

### How it works

In MySQL terms DATEDIFF(end, start) compares calendar dates, DATE_ADD and DATE_SUB shift dates, and EXTRACT(YEAR FROM d) gets a year. In the SQLite lab, subtract julianday values for date-only inputs, shift with date(d, '+1 day') or date(d, '-7 days') and cast strftime('%Y', d) to INTEGER. Test leap days and end-of-month shifts explicitly when changing dialects.

### Work through the SQL

Open `07.sql` in the [SQLite lab · ZIP](/downloads/data-engineering/sql-lab.zip). Load `setup.sql` once in a fresh database. This example uses the **screenings** dataset.

```sql
WITH daily AS (
  SELECT posted, COUNT(*) AS comments
  FROM comments
  WHERE posted >= date('2025-01-01', '-7 days')
    AND posted < '2025-01-01'
  GROUP BY posted
)
SELECT posted, comments,
       LAG(posted) OVER (ORDER BY posted) AS previous
FROM daily ORDER BY posted;
```

<details><summary>Compare with the SQLite result</summary>

| posted | comments | previous |
| --- | --- | --- |
| 2024-12-25 | 1 | NULL |
| 2024-12-26 | 1 | 2024-12-25 |
| 2024-12-31 | 1 | 2024-12-26 |

</details>

### Check the logic in Python or JavaScript

Enumerate the seven included dates with a fixed UTC boundary.

````carousel

```python
from datetime import date, timedelta
end = date(2025, 1, 1)
for days in range(7, 0, -1):
    print(end - timedelta(days=days))
```

```text
2024-12-25
2024-12-26
2024-12-27
2024-12-28
2024-12-29
2024-12-30
2024-12-31
```

<!-- slide -->

```javascript
const end = Date.UTC(2025, 0, 1);
for (let days = 7; days > 0; days--) {
  console.log(new Date(end - days * 86400000).toISOString().slice(0, 10));
}
```

```text
2024-12-25
2024-12-26
2024-12-27
2024-12-28
2024-12-29
2024-12-30
2024-12-31
```

````

> [!pitfall] An inclusive end at midnight admits the first event of the next period. Subtracting a second can miss fractional timestamps.

## Practice

How would you compare the previous six complete months on 18 August?

<details><summary>Reveal the answer</summary>

Set the exclusive end to 1 August first. Subtract six months from that boundary to obtain 1 February. Include February through July.

</details>

## Project

Construct a daily series across New Year. Include a blank day and two events on one date. Show daily counts, previous calendar-day counts and a trailing seven-day sum.

## Interview questions

> [!interview] How can a rolling seven-day total be wrong even with ROWS 6 PRECEDING?
> Several events may share a day, or whole days may be absent. Aggregate per day, add missing dates, include the six warm-up days and filter the displayed period last.

## Quiz

<details><summary>1. What is the first included date for the seven days before 1 January?</summary>

25 December of the preceding year.

</details>

<details><summary>2. Why is 1 January excluded?</summary>

It is the reporting boundary. The current day may still be incomplete.

</details>

<details><summary>3. What is the previous value for the first included row in this query?</summary>

NULL. LAG cannot see a row before the filtered input.

</details>

<details><summary>4. How many dates are present in the sample result?</summary>

Three. There are comments on the 25th, 26th and 31st.

</details>

<details><summary>5. What must you check before filling missing dates with zero?</summary>

Confirm that collection was healthy. Missing input can indicate a pipeline failure.

</details>

<details><summary>6. How do you extract a numeric year in SQLite?</summary>

Cast the text produced by strftime with the %Y format to INTEGER.

</details>

- [SQL window functions and query tuning](/practice/quiz/sql-window-functions-and-query-tuning/)

## Glossary and cheat sheet

- **Half-open interval** — Include the start and exclude the next boundary.
- **LAG** — Read a preceding row in the chosen order.
- **Calendar spine** — A list with one row per date, including days without activity.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Age 28 on the reference date | Beginner | [Solve it now](/practice/code/de-28-years/) |
| Calendar fields | Intermediate | [Solve it now](/practice/code/de-day-month-year/) |
| At least 25 years of service | Intermediate | [Solve it now](/practice/code/de-25-yrs-experience/) |
| Comments in the previous week | Beginner | [Solve it now](/practice/code/de-fb-comments/) |
| Hiring year | Beginner | [Solve it now](/practice/code/de-extract-year/) |
| Three-month review | Intermediate | [Solve it now](/practice/code/de-three-months/) |
| Less than one year | Intermediate | [Solve it now](/practice/code/de-less-than-a-year/) |
| Six complete months of sales | Intermediate | [Solve it now](/practice/code/de-six-months/) |

## Go deeper on the site

- [Track 12 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Lesson 18: Time-Series Databases — Downsampling, Retention & Cardinality](../../../system-design/04-databases/18-time-series-databases/README.md).

## Next

Previous: [SQL 5: Window Functions](../06-sql-5-window-functions/README.md) · Next: [Optimised Queries: Indexes and Partitioning](../08-optimised-queries-indexes-and-partitioning/README.md) · Track overview: [Track: Data Engineering](../README.md)
