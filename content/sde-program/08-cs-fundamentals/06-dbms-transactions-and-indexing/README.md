# DBMS: Transactions and Indexing

<!-- hero: databases -->
**Track 08: CS Fundamentals · Lecture 89 of 182 · Day 92** · Prerequisites: [Introduction to the program](../../01-introduction/README.md).

> **Shared workbook** [Database design and SQL · PDF](/notes/sde-program/08-cs-fundamentals/01-dbms-1-er-diagrams-and-functional-dependencies.pdf) · See case 06, “Reserve the last seat”.

> [!sixty]
> 1. **Atomicity.** A claim and its ticket belong in one unit.
> 2. **Isolation.** Concurrent operations can observe different states.
> 3. **Conditional write.** Check availability at the point of modification.
> 4. **Watch for this.** A successful update followed by a failed ticket insert must roll back. Include both writes in one transaction.
> 5. **Try it.** Retry an aborted transaction from a fresh read.

## Roadmap

Two checkouts read one seat left. Each writes the value zero and issues a ticket. The inventory counter looks right. Why are there two tickets?

> [!key] A claim and its ticket belong in one unit. Concurrent operations can observe different states.

## Full lessons and diagrams

- [ACID Explained — Atomicity, Consistency, Isolation, Durability & the WAL](../../../system-design/04-databases/08-acid-explained/README.md)
- [Isolation Levels & Write Skew — Snapshot Isolation vs Serializable](../../../system-design/04-databases/09-isolation-levels-write-skew/README.md)
- [Database Locks & Deadlocks — Shared vs Exclusive, Lock Ordering](../../../system-design/04-databases/11-database-locks-deadlocks/README.md)

## Reserve the last seat

Atomicity groups the claim and ticket insert. Consistency concerns the constraints the transaction preserves. Isolation governs which concurrent effects can be observed. Durability concerns committed results after failure. A transaction around a stale read and an unconditional update can still lose a business decision.

### By hand

| Step | Buyer A | Buyer B |
| --- | --- | --- |
| 1 | Claim one row | Try same row |
| 2 | Insert and commit | Wait or conflict |
| 3 | Ticket confirmed | Recheck or retry |
| 4 | No further write | Zero seats remain |

Why can an index alone fail to protect inventory?

<details><summary>Check your reasoning</summary>

It improves lookup cost. The conditional write and transaction enforce the decision. A constraint on a request ID can separately prevent replaying the same purchase.

</details>

### How it works

Try `UPDATE seats SET left_count = left_count - 1 WHERE event_id = 7 AND left_count > 0`. Insert a ticket only after one affected row, in the same transaction. An index on event_id locates the row. At stronger isolation a conflict may instead require retrying the entire transaction. Read committed can see changes between statements. Repeatable read and snapshot behavior vary by engine. Serializable requires an outcome equivalent to some serial order.

### Run the example

Model the two claims in a valid serial order. The database must enforce the atomic check.

````carousel

```python
stock = 1
for buyer in ['A','B']:
    changed = int(stock > 0)
    stock -= changed
    print(buyer, changed, 'rows claimed')
```

```text
A 1 rows claimed
B 0 rows claimed
```

<!-- slide -->

```javascript
let stock = 1;
for (const buyer of ['A','B']) {
  const changed = Number(stock > 0);
  stock -= changed;
  console.log(buyer,changed,'rows claimed');
}
```

```text
A 1 rows claimed
B 0 rows claimed
```

````

> [!pitfall] A successful update followed by a failed ticket insert must roll back. Include both writes in one transaction.

## Practice

If a claim updates zero rows, should the service insert a ticket?

<details><summary>Reveal the answer</summary>

No. The condition failed or no row exists. A separate uniquely identified earlier request may already have its own ticket.

</details>

## Project

Write a two-session schedule for the last seat. Add a forced failure after claiming stock and a repeated request after a lost response. Specify the ticket count in both cases.

## Interview questions

> [!interview] What is write skew?
> Two transactions read the same invariant and change different rows, so their combined changes violate it. For example each of two on-call engineers sees the other present and signs off.

## Quiz

Test yourself with [Database Locks & Deadlocks](/practice/quiz/db-database-locks-deadlocks/).

For another round, try [Database transactions and isolation levels](/practice/quiz/database-transactions-and-isolation-levels/).

## Cheat sheet

- **Atomicity** — A claim and its ticket belong in one unit.
- **Isolation** — Concurrent operations can observe different states.
- **Conditional write** — Check availability at the point of modification.
- **Review** — Retry an aborted transaction from a fresh read.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 89 on the problem map](/practice/problem-map/#lecture-89)

## Further reading & sources

For the full explanation and references, see [ACID Explained — Atomicity, Consistency, Isolation, Durability & the WAL](../../../system-design/04-databases/08-acid-explained/README.md).

## Next

Previous: [DBMS: SQL Joins](../05-dbms-sql-joins/README.md) · Next: [DBMS: Indexing](../07-dbms-indexing/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
