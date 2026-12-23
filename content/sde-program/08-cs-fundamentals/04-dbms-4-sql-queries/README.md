# DBMS 4: SQL Queries

<!-- hero: databases -->
**Track 08: CS Fundamentals · Lecture 87 of 182 · Day 90** · Prerequisites: [Introduction to the program](../../01-introduction/README.md).

> **Shared workbook** [Database design and SQL · PDF](/notes/sde-program/08-cs-fundamentals/01-dbms-1-er-diagrams-and-functional-dependencies.pdf) · See case 04, “Filter rows before groups”.

> [!sixty]
> 1. **WHERE.** Filter individual rows before grouping.
> 2. **HAVING.** Filter groups by aggregate results.
> 3. **Scalar subquery.** Produce one value for an outer comparison.
> 4. **Watch for this.** A missing ORDER BY gives no reliable row order. A tied total needs a second sort key when the judge requires deterministic output.
> 5. **Try it.** Break ordering ties with a stable identifier.

## Roadmap

A shop wants customers with at least two paid orders, sorted by paid total. A cancelled order for 500 must have no effect. Which filter belongs before aggregation?

> [!key] Filter individual rows before grouping. Filter groups by aggregate results.

## Full lessons and diagrams

- [Querying and Joins: Relational Algebra & Query Execution Order](../../../backend/04-databases-and-data-layer/02-querying-and-joins/README.md)
- [Relational Model & SQL Basics — Keys, Constraints, Join Types & Why SQL](../../../system-design/04-databases/01-relational-model-sql-basics/README.md)
- [SQL Query Optimization — EXPLAIN ANALYZE, Join Algorithms & N+1 Problem](../../../system-design/04-databases/07-sql-query-optimization/README.md)

## Filter rows before groups

SELECT describes result columns. FROM supplies rows. WHERE keeps individual rows. GROUP BY establishes one result per customer. HAVING checks a group after aggregation. ORDER BY orders the surviving rows. This is a logical explanation of a query, while the engine can choose a different physical plan.

### By hand

| Customer | Status | Amount |
| --- | --- | --- |
| A | paid | 30 |
| A | paid | 20 |
| B | paid | 90 |
| B | cancelled | 500 |

Who passes the group filter, and which single order beats the average paid order?

<details><summary>Check your reasoning</summary>

A qualifies with 50. The paid average is 140 divided by 3. Only B’s 90 beats it. These are different reports.

</details>

### How it works

Use `SELECT customer, SUM(amount) AS total FROM orders WHERE status = 'paid' GROUP BY customer HAVING COUNT(*) >= 2 ORDER BY total DESC, customer`. To keep only orders above the overall paid average, compare amount with the scalar subquery (SELECT AVG(amount) FROM orders WHERE status = 'paid') inside the paid-row filter.

### Run the example

Reproduce the SQL grouping by hand in a small report.

````carousel

```python
rows = [('A',30,1),('A',20,1),('B',90,1),('B',500,0)]
paid = {}
for customer,amount,ok in rows:
    if ok:
        paid.setdefault(customer, []).append(amount)
for customer,amounts in paid.items():
    if len(amounts) >= 2:
        print(customer,sum(amounts))
```

```text
A 50
```

<!-- slide -->

```javascript
const rows = [['A',30,1],['A',20,1],['B',90,1],['B',500,0]];
const paid = new Map();
for (const [customer,amount,ok] of rows) {
  if (!ok) continue;
  if (!paid.has(customer)) paid.set(customer,[]);
  paid.get(customer).push(amount);
}
for (const [name,values] of paid) {
  if (values.length >= 2) console.log(name,values.reduce((a,b) => a+b,0));
}
```

```text
A 50
```

````

> [!pitfall] A missing ORDER BY gives no reliable row order. A tied total needs a second sort key when the judge requires deterministic output.

## Practice

Add a second paid order of 10 for B. What changes?

<details><summary>Reveal the answer</summary>

B now qualifies with 100 and ranks ahead of A with 50. The new average is 37.5.

</details>

## Project

Use the SQL workbench to solve a filter, a grouped report and a subquery. Add one exact-boundary row to a paper test for each query. Predict which results change.

## Interview questions

> [!interview] Does COUNT(amount) always equal COUNT(*)?
> No. COUNT(amount) skips missing amounts. COUNT(*) counts the rows, including those where amount is NULL.

## Quiz

Test yourself with [SQL joins, grouping and NULL](/practice/quiz/sql-joins-and-grouping/).

For another round, try [SQL window functions and query tuning](/practice/quiz/sql-window-functions-and-query-tuning/).

## Cheat sheet

- **WHERE** — Filter individual rows before grouping.
- **HAVING** — Filter groups by aggregate results.
- **Scalar subquery** — Produce one value for an outer comparison.
- **Review** — Break ordering ties with a stable identifier.

## Practice problems for this lecture

Work through the 17 SQL exercises in this order. The editor includes tables, a query runner and checks against alternate data.

| # | Exercise | Task |
|---|---|---|
| 1 | [Cheap Products](/practice/code/cheap-products/) | List the products that cost less than 20, cheapest first. |
| 2 | [Customers Without an Email](/practice/code/customers-without-email/) | Find the customers whose email address is missing, which in SQL means NULL. |
| 3 | [Orders in March](/practice/code/orders-in-a-month/) | Pick out the orders placed between two dates, both ends included. |
| 4 | [The Second Highest Salary](/practice/code/second-highest-salary/) | Find the second highest distinct salary, and return NULL, not nothing, when there is none. |
| 5 | [Best Run of Each Experiment](/practice/code/best-run-per-experiment/) | Pick the training run with the highest validation accuracy in every experiment, ignoring runs that failed. |
| 6 | [Share of Failed Runs per Model Type](/practice/code/failed-run-share/) | Find out which kinds of model fail most often in training. |
| 7 | [Actors and their Movies](/practice/code/actors-and-their-movies/) | List every credited actor and film pair once. |
| 8 | [Short Films](/practice/code/short-films/) | Return title and minutes for films shorter than 40 minutes. |
| 9 | [Movie Character](/practice/code/movie-character/) | Return the character column for every role Nia Ray played in Pulse, in alphabetical order. |
| 10 | [Neutral Reviewers](/practice/code/neutral-reviewers/) | List each reviewer who left at least one review and never supplied a numeric rating. |
| 11 | [The Classics](/practice/code/the-classics/) | List title and year for films released before 1990. |
| 12 | [Highly Paid](/practice/code/highly-paid/) | Return name and salary for employees earning more than 150000. |
| 13 | [Not Alone](/practice/code/not-alone/) | Return id and name for each employee who shares a non-null department with at least one other employee. |
| 14 | [Here in India](/practice/code/here-in-india/) | Return id and name for customers whose country code is IN. |
| 15 | [Orders per Customer](/practice/code/orders-per-customer/) | Count each customer's orders, keeping the customers who have none with a count of 0. |
| 16 | [Departments Paying Above the Average](/practice/code/departments-above-company-average/) | Compare each department's average salary with the average of the whole company, using a subquery in HAVING. |
| 17 | [Top Earner in Each Department](/practice/code/top-earner-per-department/) | Find the best paid employee of every department, keeping everyone who ties for the top. |

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 87 on the problem map](/practice/problem-map/#lecture-87)

## Further reading & sources

For the full explanation and references, see [Querying and Joins: Relational Algebra & Query Execution Order](../../../backend/04-databases-and-data-layer/02-querying-and-joins/README.md).

## Next

Previous: [DBMS Revision: ER and Normalization](../03-dbms-revision-er-and-normalization/README.md) · Next: [DBMS: SQL Joins](../05-dbms-sql-joins/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
