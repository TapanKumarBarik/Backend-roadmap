# DBMS: SQL Joins

<!-- hero: databases -->
**Track 08: CS Fundamentals · Lecture 88 of 182 · Day 91** · Prerequisites: [Introduction to the program](../../01-introduction/README.md).

> **Shared workbook** [Database design and SQL · PDF](/notes/sde-program/08-cs-fundamentals/01-dbms-1-er-diagrams-and-functional-dependencies.pdf) · See case 05, “Keep customers with no orders”.

> [!sixty]
> 1. **Match.** ON decides which rows pair.
> 2. **Preserve.** A left join keeps unmatched left rows.
> 3. **Count.** Count a non-null key on the matching side.
> 4. **Watch for this.** Joining another one-to-many table can multiply order rows. Aggregate each child table to the target grain before joining totals.
> 5. **Try it.** Test with zero, one and multiple child rows.

## Roadmap

A customer dashboard drops accounts that have never placed a paid order. One customer has two paid orders, one has a cancelled order and one has none. How do we show 2, 0 and 0?

> [!key] ON decides which rows pair. A left join keeps unmatched left rows. Count a non-null key on the matching side.

## Full lessons and diagrams

- [Querying and Joins: Relational Algebra & Query Execution Order](../../../backend/04-databases-and-data-layer/02-querying-and-joins/README.md)
- [Relational Model & SQL Basics — Keys, Constraints, Join Types & Why SQL](../../../system-design/04-databases/01-relational-model-sql-basics/README.md)
- [SQL Query Optimization — EXPLAIN ANALYZE, Join Algorithms & N+1 Problem](../../../system-design/04-databases/07-sql-query-optimization/README.md)

## Keep customers with no orders

An inner join keeps matching pairs. A left join also emits a null-extended row for an unmatched left record. A right join preserves the other side and can be written by swapping the inputs of a left join. A full outer join preserves unmatched records on both sides. A self join gives one table two roles, such as employee and manager.

### By hand

| Customer | Paid matches | COUNT(*) | COUNT(o.id) |
| --- | --- | --- | --- |
| A | 2 | 2 | 2 |
| B | 0 | 1 | 0 |
| C | 0 | 1 | 0 |

Why does moving the status test into WHERE break the dashboard?

<details><summary>Check your reasoning</summary>

WHERE evaluates the joined result. The missing status on a null-extended row cannot satisfy equality to paid. That removes B and C.

</details>

### How it works

Use `SELECT c.id, COUNT(o.id) FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'paid' GROUP BY c.id ORDER BY c.id`. The match condition restricts orders before unmatched customers are preserved. COUNT(o.id) sees only real non-null order IDs.

### Run the example

Preserve all customers even when the match list is empty.

````carousel

```python
orders = [('A','paid'),('A','paid'),('B','cancelled')]
for c in 'ABC':
    print(c,sum(k == c and s == 'paid' for k,s in orders))
```

```text
A 2
B 0
C 0
```

<!-- slide -->

```javascript
const orders = [['A','paid'],['A','paid'],['B','cancelled']];
for (const c of 'ABC') {
  console.log(c,orders.filter(([k,s]) => k===c && s==='paid').length);
}
```

```text
A 2
B 0
C 0
```

````

> [!pitfall] Joining another one-to-many table can multiply order rows. Aggregate each child table to the target grain before joining totals.

## Practice

A has two orders and three addresses. How many rows after joining both child lists independently?

<details><summary>Reveal the answer</summary>

Six. Each order appears with each address. Aggregate orders or select the intended address before joining.

</details>

## Project

Join employees to managers using aliases e and m, with e.manager_id = m.id. Keep the person with no manager. Then write a second report listing only managers who have at least one report.

## Interview questions

> [!interview] When is EXISTS clearer than a join?
> When the question is whether at least one matching order exists. A correlated EXISTS preserves the outer row once regardless of how many matches it finds.

## Quiz

Test yourself with [SQL joins, grouping and NULL](/practice/quiz/sql-joins-and-grouping/).

Try [Employees and Their Managers](/practice/code/employees-and-managers/) and [Customers Without Orders](/practice/code/customers-with-no-orders/).

## Cheat sheet

- **Match** — ON decides which rows pair.
- **Preserve** — A left join keeps unmatched left rows.
- **Count** — Count a non-null key on the matching side.
- **Review** — Test with zero, one and multiple child rows.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 88 on the problem map](/practice/problem-map/#lecture-88)

## Further reading & sources

For the full explanation and references, see [Querying and Joins: Relational Algebra & Query Execution Order](../../../backend/04-databases-and-data-layer/02-querying-and-joins/README.md).

## Next

Previous: [DBMS 4: SQL Queries](../04-dbms-4-sql-queries/README.md) · Next: [DBMS: Transactions and Indexing](../06-dbms-transactions-and-indexing/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
