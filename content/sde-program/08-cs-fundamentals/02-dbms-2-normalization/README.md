# DBMS 2: Normalization

<!-- hero: databases -->
**Track 08: CS Fundamentals · Lecture 85 of 182 · Day 88** · Prerequisites: [Introduction to the program](../../01-introduction/README.md).

> **Shared workbook** [Database design and SQL · PDF](/notes/sde-program/08-cs-fundamentals/01-dbms-1-er-diagrams-and-functional-dependencies.pdf) · See case 02, “Repair an update anomaly”.

> [!sixty]
> 1. **Normalization.** Store each independent fact with its determinant.
> 2. **Anomaly.** An unrelated fact can change or disappear during an edit.
> 3. **BCNF.** Test every nontrivial determinant for uniqueness.
> 4. **Watch for this.** Splitting on tutor → subject preserves the original rows on a join but can make one-tutor-per-student-and-subject harder to enforce. Check dependency preservation separately.
> 5. **Try it.** Verify both a lossless join and dependency preservation.

## Roadmap

A store repeats product names and supplier phone numbers on every order line. One supplier changes its number. How many rows must be edited to keep one fact consistent?

> [!key] Store each independent fact with its determinant. An unrelated fact can change or disappear during an edit.

## Full lessons and diagrams

- [Database Normalization — 1NF, 2NF, 3NF, Anomalies & Junction Tables](../../../system-design/04-databases/02-database-normalization/README.md)
- [Denormalization — Counter Caches, Materialized Views & Consistency](../../../system-design/04-databases/03-denormalization/README.md)

## Repair an update anomaly

Start with atomic fields and one row per order and product, the intended 1NF representation. Quantity depends on both keys. Product name depends on product alone. That partial dependency of a non-prime attribute violates 2NF. Move product details into Product. Supplier phone still depends on supplier ID through Product, so move it into Supplier for 3NF.

![Order lines reference products. Products reference suppliers.](images/case.svg)

*Order lines reference products. Products reference suppliers.*

### By hand

| Relation | Key | Dependent facts |
| --- | --- | --- |
| OrderLine | Order and product | Quantity, price paid |
| Product | Product ID | Current name and supplier ID |
| Supplier | Supplier ID | Current phone |

Why keep the sale price on the order line when Product stores a price?

<details><summary>Check your reasoning</summary>

The price paid records a historical transaction. The current catalog price has a different meaning. Editing the catalog must leave prior invoices intact.

</details>

### How it works

For each nontrivial dependency X → A, 3NF requires X to be a superkey or A to belong to some candidate key. BCNF always requires X to be a superkey. With R(student, subject, tutor), assume student plus subject determines tutor and tutor determines subject. Student plus tutor is another key. The second dependency passes 3NF because subject is prime, but fails BCNF because tutor cannot identify a student.

### Run the example

Find a closure by repeatedly applying dependencies until nothing changes.

````carousel

```python
rules = [('product','supplier'), ('supplier','phone')]
known = {'product'}
while True:
    size = len(known)
    for left,right in rules:
        if left in known:
            known.add(right)
    if len(known) == size:
        break
print(*sorted(known))
```

```text
phone product supplier
```

<!-- slide -->

```javascript
const rules = [['product','supplier'], ['supplier','phone']];
const known = new Set(['product']);
let size;
do {
  size = known.size;
  for (const [left,right] of rules) if (known.has(left)) known.add(right);
} while (known.size !== size);
console.log(...[...known].sort());
```

```text
phone product supplier
```

````

> [!pitfall] Splitting on tutor → subject preserves the original rows on a join but can make one-tutor-per-student-and-subject harder to enforce. Check dependency preservation separately.

## Practice

Why can the supplier phone change in one row after decomposition?

<details><summary>Reveal the answer</summary>

The supplier ID identifies one supplier row. Product and order lines refer to that row indirectly.

</details>

## Project

Take an order with three products from one supplier. Draw the rows before and after normalization. Demonstrate an insertion, deletion and phone-number update in both designs.

## Interview questions

> [!interview] When would you cache a total on Order?
> Measure repeated aggregation cost first. Define which writer updates it, what happens on a retry, and how a reconciliation query compares it with the authoritative lines.

## Quiz

Test yourself with [Normal forms and anomalies](/practice/quiz/cs-normal-forms-review/).

## Cheat sheet

- **Normalization** — Store each independent fact with its determinant.
- **Anomaly** — An unrelated fact can change or disappear during an edit.
- **BCNF** — Test every nontrivial determinant for uniqueness.
- **Review** — Verify both a lossless join and dependency preservation.

## Practice problems for this lecture

Try the assigned questions before revealing each answer. The [scored quiz](/practice/quiz/cs-normal-forms-review/) includes answer explanations.

<details><summary>1. What is the risk of storing multiple contact numbers in one comma-separated field?</summary>

Individual contacts are hard to constrain. Separate rows let each contact participate in constraints and joins.

</details>

<details><summary>2. A non-prime column depends on part of a candidate key. Which rule fails?</summary>

2NF. Second normal form disallows partial dependencies of non-prime attributes.

</details>

<details><summary>3. Order ID determines customer ID, which determines address. What is the address dependency on order ID through customer ID?</summary>

Transitive. The address follows through an intermediate determinant.

</details>

<details><summary>4. What is a lossless decomposition?</summary>

Joining restores exactly the original relation. Losslessness rules out missing facts and invented combinations.

</details>

<details><summary>5. Which condition does BCNF impose for each nontrivial functional dependency?</summary>

The determinant is a superkey. Every determinant must determine the whole relation.

</details>

<details><summary>6. Deleting the last registration also erases the course title. Which anomaly occurred?</summary>

Deletion. An unrelated fact vanished with the relationship.

</details>

<details><summary>7. In R(A,B,C) with only A → B and B → C as a basis, what is the highest form among 1NF, 2NF and 3NF for atomic fields?</summary>

2NF. A is the sole candidate key. B is not a superkey and C is non-prime.

</details>

<details><summary>8. What can 3NF allow that BCNF forbids?</summary>

A non-key determinant with a prime dependent attribute. The prime-attribute exception belongs to 3NF.

</details>

<details><summary>9. What should accompany a deliberately cached order total?</summary>

An update and reconciliation rule. A duplicated fact needs a way to detect and repair drift.

</details>

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 85 on the problem map](/practice/problem-map/#lecture-85)

## Further reading & sources

For the full explanation and references, see [Database Normalization — 1NF, 2NF, 3NF, Anomalies & Junction Tables](../../../system-design/04-databases/02-database-normalization/README.md).

## Next

Previous: [DBMS 1: ER Diagrams and Functional Dependencies](../01-dbms-1-er-diagrams-and-functional-dependencies/README.md) · Next: [DBMS Revision: ER and Normalization](../03-dbms-revision-er-and-normalization/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
