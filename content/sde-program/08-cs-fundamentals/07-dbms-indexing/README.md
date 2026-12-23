# DBMS: Indexing

<!-- hero: databases -->
**Track 08: CS Fundamentals · Lecture 90 of 182 · Day 93** · Prerequisites: [Introduction to the program](../../01-introduction/README.md).

> **Shared workbook** [Database design and SQL · PDF](/notes/sde-program/08-cs-fundamentals/01-dbms-1-er-diagrams-and-functional-dependencies.pdf) · See case 07, “Read an index in key order”.

> [!sixty]
> 1. **B+ tree.** Internal separators route lookups to leaves.
> 2. **Composite key.** Keys compare from left to right.
> 3. **Range scan.** Seek the first match and walk adjacent entries.
> 4. **Watch for this.** A small table or a very broad result can make a sequential scan cheaper. Verify the chosen plan with representative data.
> 5. **Try it.** Measure reads and write overhead together.

## Roadmap

A customer timeline fetches one person’s orders after a date. An existing date-only index also scans other customers. What changes with an index on (customer, date)?

> [!key] Internal separators route lookups to leaves. Keys compare from left to right.

## Full lessons and diagrams

- [B-Tree Indexes Explained — Fan-Out, Range Scans, Write Cost & UUIDv4 Keys](../../../system-design/04-databases/04-b-tree-indexes-explained/README.md)
- [Composite, Covering & Partial Indexes — Column Order and Leftmost Prefix](../../../system-design/04-databases/05-composite-covering-partial-indexes/README.md)
- [SQL Query Optimization — EXPLAIN ANALYZE, Join Algorithms & N+1 Problem](../../../system-design/04-databases/07-sql-query-optimization/README.md)

## Read an index in key order

A balanced B-tree keeps search paths to leaves at the same depth. A B+ tree keeps record references in leaves and uses internal separators to choose a child. Linked leaves make range scans efficient. A clustered organization stores table data in the clustering order or in its leaf level, depending on the engine. A secondary index typically carries a row locator or primary key.

### By hand

| Key | Order | Decision |
| --- | --- | --- |
| A 01 | 11 | Before lower bound |
| A 03 | 12 | Keep |
| A 07 | 13 | Keep |
| B 03 | 14 | End of A range |

For an internal page with four separator keys, how many child intervals are there?

<details><summary>Check your reasoning</summary>

Five. Values before the first separator, three between adjacent separators and one after the last. The precise equal-key routing convention must match the implementation.

</details>

### How it works

A composite index sorts by the first key, then breaks ties with the next. Seek to the first entry at or after (A, 03) and scan while the customer remains A. A date-only report can span many separated ranges here. Indexes add storage and maintenance on writes.

### Run the example

Locate the lower bound in an ordered index and stop at the next customer.

````carousel

```python
from bisect import bisect_left
keys = [('A',1), ('A',3), ('A',7), ('B',3)]
i = bisect_left(keys, ('A',3))
while i < len(keys) and keys[i][0] == 'A':
    print(*keys[i])
    i += 1
```

```text
A 3
A 7
```

<!-- slide -->

```javascript
const keys = [['A',1], ['A',3], ['A',7], ['B',3]];
let lo=0, hi=keys.length;
while (lo < hi) {
  const mid = (lo+hi) >> 1;
  const [c,d] = keys[mid];
  if (c < 'A' || (c === 'A' && d < 3)) lo=mid+1;
  else hi=mid;
}
while (lo<keys.length && keys[lo][0]==='A') console.log(...keys[lo++]);
```

```text
A 3
A 7
```

````

> [!pitfall] A small table or a very broad result can make a sequential scan cheaper. Verify the chosen plan with representative data.

## Practice

With five children per internal node and three full branching levels, how many leaves can be reached?

<details><summary>Reveal the answer</summary>

At most 5 × 5 × 5 = 125 leaves. Levels here count edges from root to leaf.

</details>

## Project

Sort six pairs by (customer, date), then by (date, customer). Mark the entries read by one timeline and by a report for all customers on one date. Choose the index for the busier workload.

## Interview questions

> [!interview] Why can a covering index save work?
> If all required columns are available from the index, some engines can avoid table lookups when visibility rules permit. Wider index entries reduce fanout.

## Quiz

Test yourself with [Index design and B-trees](/practice/quiz/cs-index-design-basics/).

For another round, try [Composite, Covering & Partial Indexes](/practice/quiz/db-composite-covering-partial-indexes/).

## Cheat sheet

- **B+ tree** — Internal separators route lookups to leaves.
- **Composite key** — Keys compare from left to right.
- **Range scan** — Seek the first match and walk adjacent entries.
- **Review** — Measure reads and write overhead together.

## Practice problems for this lecture

Try the assigned questions before revealing each answer. The [scored quiz](/practice/quiz/cs-index-design-basics/) includes answer explanations.

<details><summary>1. Which ordinary composite index best fits equality on customer and a range on date?</summary>

Customer then date. Within one customer the dates are contiguous in index order.

</details>

<details><summary>2. A B-tree node holds at most five keys. How many children can an internal node have at most?</summary>

6. Five separators divide the key space into six intervals.

</details>

<details><summary>3. In a conventional B-tree, what happens when a full root is split?</summary>

A new root raises the height. A separator and two children form a new level.

</details>

<details><summary>4. Why are B+ tree leaves commonly linked?</summary>

To scan a range after locating its start. The next leaf continues the sorted key order.

</details>

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 90 on the problem map](/practice/problem-map/#lecture-90)

## Further reading & sources

For the full explanation and references, see [B-Tree Indexes Explained — Fan-Out, Range Scans, Write Cost & UUIDv4 Keys](../../../system-design/04-databases/04-b-tree-indexes-explained/README.md).

## Next

Previous: [DBMS: Transactions and Indexing](../06-dbms-transactions-and-indexing/README.md) · Next: [Operating Systems 1](../08-operating-systems-1/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
