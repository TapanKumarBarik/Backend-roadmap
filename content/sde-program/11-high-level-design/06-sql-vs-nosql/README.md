# SQL vs NoSQL

<!-- hero: hld -->
**Track 11: High-Level Design · Lecture 134 of 182 · Day 151 · Day 153** · Prerequisites: [CAP Theorem and Master-Slave Replication](../05-cap-theorem-and-master-slave-replication/README.md).

> **Shared workbook** [Scaling, caching and data choices · PDF](/notes/sde-program/11-high-level-design/01-hld-basics-and-consistent-hashing.pdf) · See case 06, “A renamed customer and an old invoice”.

> [!sixty]
> 1. **Access path.** List the exact reads and writes before choosing storage.
> 2. **Relationship.** Reference a customer to display the current name.
> 3. **Snapshot.** Store the accepted invoice fields at issue time.
> 4. **Watch for this.** The label NoSQL alone tells you little about an engine’s consistency, transactions or operational cost.
> 5. **Try it.** Compare two read models. Change a customer’s display name after checkout while preserving the printed invoice.

## Roadmap

Ana changes her name to Anita. Her profile and the order history should display Anita, but invoices already issued must retain Ana in this example. Which copy of the name is supposed to change?

After this lecture you will be able to do four things.

- Identify access paths.
- Separate shared and historical data.
- Compare database families.
- Budget for secondary views.

> [!key] Choose a storage model by tracing reads, writes and invariants. A current name and an issued invoice can require different representations of the same fact.

## Full lessons and diagrams

- [Lesson 13: NoSQL Explained — 4 Families, BASE vs ACID & When Not to Use It](../../../system-design/04-databases/13-nosql-explained/README.md)
- [Lesson 33: How to Choose a Database — Access Patterns & Polyglot Persistence](../../../system-design/04-databases/33-how-to-choose-a-database/README.md)
- [Lesson 01: Relational Model & SQL Basics — Keys, Constraints, Join Types & Why SQL](../../../system-design/04-databases/01-relational-model-sql-basics/README.md)

## A renamed customer and an old invoice

A relational model can join orders to customers by ID. A document model can keep the fields needed for one invoice together. Both approaches can store either a reference or a snapshot. Start with the meaning of the fields. A current name follows the customer. An issued name belongs to the historical document.

![Changing a profile leaves the issued document intact.](images/case.svg)

*Changing a profile leaves the issued document intact.*

### By hand

| Read | Lookup | Expected |
| --- | --- | --- |
| Customer profile | Customer 7 | Anita |
| Order 11 display | Customer 7 | Anita |
| Invoice 11 | Issued copy | Ana |
| Invoice 12 | Issued copy | Ana |

How many invoice records need updating when the profile changes?

<details><summary>Check your reasoning</summary>

Zero under this contract. Updating every invoice would destroy the historical value the business explicitly wants to keep.

</details>

### How it works

Use a key-value store for a direct session lookup, a document for an aggregate read together, a wide-column model for ordered ranges within a known partition and a graph for relationship traversals. Relational storage is a strong starting point when constraints and unforeseen joins matter. Check transaction boundaries, secondary queries and hot partitions for the specific engine.

### Run the example

Compare two read models. Change a customer’s display name after checkout while preserving the printed invoice.

````carousel

```python
names = {7: "Ana"}
orders = [(11, 7), (12, 7)]
invoices = {order: names[user] for order, user in orders}
names[7] = "Anita"
for order, user in orders:
    print(order, names[user], invoices[order])
```

```text
11 Anita Ana
12 Anita Ana
```

<!-- slide -->

```javascript
const names = new Map([[7, "Ana"]]);
const orders = [[11, 7], [12, 7]];
const invoices = new Map(orders.map(([id, user]) => [id, names.get(user)]));
names.set(7, "Anita");
for (const [id, user] of orders) {
  console.log(id, names.get(user), invoices.get(id));
}
```

```text
11 Anita Ana
12 Anita Ana
```

````

> [!pitfall] The label NoSQL alone tells you little about an engine’s consistency, transactions or operational cost.

## Practice

If a support agent needs every unpaid order across customers, what changes?

<details><summary>Reveal the answer</summary>

A customer-keyed layout alone may require a scan. Add an index or a maintained view keyed by status and time, then describe how it catches up after a missed update.

</details>

## Project

Design a customer table, an order reference and an invoice snapshot. Write down one point read, one reporting query and one correction workflow. Explain which data each may change.

## Interview questions

> [!interview] When should a team add another database?
> Identify a measured workload the existing store cannot serve economically. Budget for dual writes, recovery, reconciliation and operations. Try a suitable index or query change first.

## Quiz

- [NoSQL Explained: 4 Families, BASE vs ACID](/practice/quiz/db-nosql-explained/)
- [How to Choose a Database — Access Patterns & Polyglot Persistence](/practice/quiz/db-how-to-choose-a-database/)

## Glossary and cheat sheet

- **Access path** — List the exact reads and writes before choosing storage.
- **Relationship** — Reference a customer to display the current name.
- **Snapshot** — Store the accepted invoice fields at issue time.

## Practice problems for this lecture

| Problem | Level | Practice Center |
|---|---|---|
| Customers Who Never Ordered | Intermediate | [Solve it now](/practice/code/customers-with-no-orders/) |
| Order with Lines | Beginner | [Solve it now](/practice/code/order-with-lines/) |

## Go deeper on the site

- [Track 11 study routes](../README.md)
- [System design library](../../../system-design/README.md)

## Further reading & sources

For the underlying concepts and further examples, see [Lesson 13: NoSQL Explained — 4 Families, BASE vs ACID & When Not to Use It](../../../system-design/04-databases/13-nosql-explained/README.md).

## Next

Previous: [CAP Theorem and Master-Slave Replication](../05-cap-theorem-and-master-slave-replication/README.md) · Next: [NoSQL Internals](../07-nosql-internals/README.md) · Track overview: [Track: High-Level Design](../README.md)
