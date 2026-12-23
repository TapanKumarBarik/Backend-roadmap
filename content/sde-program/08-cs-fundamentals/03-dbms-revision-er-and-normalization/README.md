# DBMS Revision: ER and Normalization

<!-- hero: databases -->
**Track 08: CS Fundamentals · Lecture 86 of 182 · Day 89** · Prerequisites: [Introduction to the program](../../01-introduction/README.md).

> **Shared workbook** [Database design and SQL · PDF](/notes/sde-program/08-cs-fundamentals/01-dbms-1-er-diagrams-and-functional-dependencies.pdf) · See case 03, “Can a join invent a booking?”.

> [!sixty]
> 1. **Lossless join.** Restore every original tuple without adding any.
> 2. **Grain.** State what one row represents before joining.
> 3. **Projection.** Dropping an attribute can destroy an association.
> 4. **Watch for this.** Row counts can match by accident. Test the set of tuples in both directions and argue from the constraints.
> 5. **Try it.** Join the projections and check the new combinations.

## Roadmap

A hotel records guest, room and night. An engineer proposes keeping just guest–room and room–night pairs. Would a join recover the original bookings?

> [!key] Restore every original tuple without adding any. State what one row represents before joining.

## Full lessons and diagrams

- [Database Normalization — 1NF, 2NF, 3NF, Anomalies & Junction Tables](../../../system-design/04-databases/02-database-normalization/README.md)
- [Relational Model & SQL Basics — Keys, Constraints, Join Types & Why SQL](../../../system-design/04-databases/01-relational-model-sql-basics/README.md)
- [DBMS 1: ER Diagrams and Functional Dependencies](../../../sde-program/08-cs-fundamentals/01-dbms-1-er-diagrams-and-functional-dependencies/README.md)

## Can a join invent a booking?

Write the rule first. A room has at most one guest per night. Thus room plus night identifies the guest. Room alone does not. The two facts in a booking must stay associated through a key. A foreign key to Room checks membership but says nothing about which guest stayed on which night.

![The crossing lines are the two stays invented by joining on room alone.](images/case.svg)

*The crossing lines are the two stays invented by joining on room alone.*

### By hand

| Guest | Room | Night | Verdict |
| --- | --- | --- | --- |
| Ana | 7 | Mon | Original |
| Ana | 7 | Tue | Invented |
| Bo | 7 | Mon | Invented |
| Bo | 7 | Tue | Original |

Which table should hold the nightly rate actually paid?

<details><summary>Check your reasoning</summary>

Keep it in Booking(room, night, guest, ratePaid) under this rule. Put a room’s current class in Room(room, class). Joining those tables on room is lossless because room determines its class.

</details>

### How it works

Try the two-row test. Ana stays in 7 on Monday and Bo stays in 7 on Tuesday. Both projected tables contain two rows for room 7. Joining on room combines every guest with every night. The two extra bookings expose a lossy decomposition even though no original row disappeared.

### Run the example

Join the two projections. Count the invented stays.

````carousel

```python
stays = [('Ana',7,'Mon'), ('Bo',7,'Tue')]
guests = {(g,r) for g,r,d in stays}
nights = {(r,d) for g,r,d in stays}
joined = {(g,r,d) for g,r in guests for s,d in nights if r == s}
print(len(joined), 'joined,', len(joined-set(stays)), 'invented')
```

```text
4 joined, 2 invented
```

<!-- slide -->

```javascript
const stays = [['Ana',7,'Mon'], ['Bo',7,'Tue']];
const guests = stays.map(([g,r]) => [g,r]);
const nights = stays.map(([,r,d]) => [r,d]);
const joined = guests.flatMap(([g,r]) =>
  nights.filter(([s]) => s === r).map(([,d]) => [g,r,d]));
const original = new Set(stays.map(row => JSON.stringify(row)));
console.log(joined.length, 'joined,',
  joined.filter(row => !original.has(JSON.stringify(row))).length, 'invented');
```

```text
4 joined, 2 invented
```

````

> [!pitfall] Row counts can match by accident. Test the set of tuples in both directions and argue from the constraints.

## Practice

How would you test the decomposition if two guests both stayed on different nights in room 8 too?

<details><summary>Reveal the answer</summary>

Each room creates four candidate combinations from two stays. Across two rooms eight combinations appear for four true stays.

</details>

## Project

Build a three-row counterexample with one repeat guest. Compare projected pairs with the original triples. Add a room-class change and specify whether a snapshot is needed.

## Interview questions

> [!interview] What if a guest can reserve two rooms on the same night?
> Guest plus night is no longer unique. The room plus night key still works if a room has a single booking that night.

## Quiz

Test yourself with [Database Normalization](/practice/quiz/db-database-normalization/).

## Cheat sheet

- **Lossless join** — Restore every original tuple without adding any.
- **Grain** — State what one row represents before joining.
- **Projection** — Dropping an attribute can destroy an association.
- **Review** — Join the projections and check the new combinations.

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 86 on the problem map](/practice/problem-map/#lecture-86)

## Further reading & sources

For the full explanation and references, see [Database Normalization — 1NF, 2NF, 3NF, Anomalies & Junction Tables](../../../system-design/04-databases/02-database-normalization/README.md).

## Next

Previous: [DBMS 2: Normalization](../02-dbms-2-normalization/README.md) · Next: [DBMS 4: SQL Queries](../04-dbms-4-sql-queries/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
