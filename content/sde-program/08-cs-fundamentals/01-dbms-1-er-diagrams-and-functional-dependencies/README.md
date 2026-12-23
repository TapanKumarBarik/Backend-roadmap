# DBMS 1: ER Diagrams and Functional Dependencies

<!-- hero: databases -->
**Track 08: CS Fundamentals · Lecture 84 of 182 · Day 87** · Prerequisites: [Introduction to the program](../../01-introduction/README.md).

> [!TIP]
> **PDF:** [Download the study guide](/notes/sde-program/08-cs-fundamentals/01-dbms-1-er-diagrams-and-functional-dependencies.pdf) (10 pages): the ideas of this lecture explained in depth, with diagrams, pseudocode and interview questions, to read offline or print.

> [!sixty]
> 1. **Enrollment.** Record one attempt at a time.
> 2. **Dependency.** Equal determinants must imply equal values.
> 3. **Counterexample.** Two conflicting rows can invalidate a key.
> 4. **Watch for this.** A generated enrollment ID makes each row addressable. It still permits duplicate business attempts unless the natural combination is constrained.
> 5. **Try it.** List the unique constraints before adding a surrogate ID.

## Roadmap

A training site needs to record a grade every time a learner takes a course. Mina took Databases in March and again in June. Should the second grade replace the first?

> [!key] Record one attempt at a time. Equal determinants must imply equal values. Two conflicting rows can invalidate a key.

## Full lessons and diagrams

- [Relational Model & SQL Basics — Keys, Constraints, Join Types & Why SQL](../../../system-design/04-databases/01-relational-model-sql-basics/README.md)
- [Database Normalization — 1NF, 2NF, 3NF, Anomalies & Junction Tables](../../../system-design/04-databases/02-database-normalization/README.md)

## Enrollment has a key of its own

An entity has an identity that persists when its attributes change. Student S7 can change her name. Course C2 can change its title. Enrollment is the relationship that records a particular attempt. A student can have many enrollments and a course can have many enrollments. Each enrollment here belongs to exactly one of each.

![One enrollment refers to one student and one course.](images/case.svg)

*One enrollment refers to one student and one course.*

### By hand

| Student | Course | Term | Grade |
| --- | --- | --- | --- |
| S7 | C2 | March | B |
| S7 | C2 | June | A |
| S8 | C2 | June | C |

Which two columns look like a key until the second row arrives?

<details><summary>Check your reasoning</summary>

Student and course repeat across terms. Adding the term distinguishes both attempts. The rule about allowed repeats, together with the examples, justifies the key.

</details>

### How it works

Assume at most one attempt per student, course and term. Then (student, course, term) determines grade. Student determines name and course determines title. A functional dependency X → Y means that any two legal rows agreeing on X must agree on Y. A counterexample refutes it immediately.

### Run the example

Compare the proposed key with the key that includes the term.

````carousel

```python
rows = [('S7','C2','Mar'), ('S7','C2','Jun'), ('S8','C2','Jun')]
for fields in (2,3):
    print(len({r[:fields] for r in rows}), 'distinct keys')
```

```text
2 distinct keys
3 distinct keys
```

<!-- slide -->

```javascript
const rows = [['S7','C2','Mar'], ['S7','C2','Jun'], ['S8','C2','Jun']];
for (const fields of [2,3]) {
  const keys = rows.map(r => JSON.stringify(r.slice(0,fields)));
  console.log(new Set(keys).size, 'distinct keys');
}
```

```text
2 distinct keys
3 distinct keys
```

````

> [!pitfall] A generated enrollment ID makes each row addressable. It still permits duplicate business attempts unless the natural combination is constrained.

## Practice

What is the closure of student, course and term under the registration rules?

<details><summary>Reveal the answer</summary>

It includes all three starting attributes, student name, course title and grade. That covers the entire example relation.

</details>

## Project

Draw a second relationship for instructors teaching courses. Allow a course to have two instructors in a term. Give the teaching assignment its own key and show why putting one instructor on Course loses a fact.

## Interview questions

> [!interview] What changes if a student can retake an exam twice in June?
> Add an attempt number or identify a particular sitting. Grade then depends on the sitting as well. Keep an explicit unique constraint for the new rule.

## Quiz

Test yourself with [Keys, relationships and dependencies](/practice/quiz/cs-er-keys-dependencies/).

## Cheat sheet

- **Enrollment** — Record one attempt at a time.
- **Dependency** — Equal determinants must imply equal values.
- **Counterexample** — Two conflicting rows can invalidate a key.
- **Review** — List the unique constraints before adding a surrogate ID.

## Practice problems for this lecture

Try the assigned questions before revealing each answer. The [scored quiz](/practice/quiz/cs-er-keys-dependencies/) includes answer explanations.

<details><summary>1. Which entity represents a student signing up for a course in a specific term?</summary>

Enrollment. Enrollment captures facts about one occurrence of the relationship.

</details>

<details><summary>2. Which property must a candidate key have in addition to uniqueness?</summary>

Minimality. Removing any column must destroy the guarantee of uniqueness.

</details>

<details><summary>3. What does course_id → title mean?</summary>

Equal course IDs imply equal titles. The determinant fixes the right side. The reverse needs another rule.

</details>

<details><summary>4. Two customers share a display name. What fails?</summary>

Name as a candidate key. A shared name cannot distinguish both people.

</details>

<details><summary>5. Where should a grade for one course attempt live?</summary>

Enrollment. The grade depends on the particular attempt.

</details>

<details><summary>6. What enforces a non-null customer reference to an existing customer?</summary>

A foreign key and NOT NULL. The foreign key checks the target and the null constraint requires a value.

</details>

<details><summary>7. A customer has zero or more orders. Each order belongs to one customer. Which side carries the reference?</summary>

Order. The many side stores the customer identifier.

</details>

<details><summary>8. How can you represent a many-to-many link?</summary>

A junction table. Each junction row represents one link.

</details>

<details><summary>9. A determines B and B determines C. What follows?</summary>

A determines C. Transitivity lets equal A values force equal C values.

</details>

<details><summary>10. Can five distinct emails in a sample prove a permanent key?</summary>

No, the business needs a uniqueness rule. An instance can disprove a dependency but cannot establish it for future rows.

</details>

<details><summary>11. A student can repeat a course in another term. Which key allows one attempt per term?</summary>

Student, course, term. Each dimension is needed to distinguish all allowed attempts.

</details>

<details><summary>12. What remains possible after adding a surrogate enrollment ID?</summary>

Duplicate business enrollments. Enforce the business rule with a separate unique constraint.

</details>

<details><summary>13. Which pair of rows disproves X → Y?</summary>

(2,a) and (2,b). Equal determinants cannot select different dependent values.

</details>

<details><summary>14. Given A → B and B → C, what is the closure of A in ABC?</summary>

ABC. Add B first. That unlocks C on the next pass.

</details>

<details><summary>15. Can a course exist without an enrollment in a separate Course table?</summary>

Yes. An independent entity can exist before its first relationship.

</details>

## Go deeper on the site

- [CS Fundamentals](../README.md)
- [Lecture 84 on the problem map](/practice/problem-map/#lecture-84)

## Further reading & sources

For the full explanation and references, see [Relational Model & SQL Basics — Keys, Constraints, Join Types & Why SQL](../../../system-design/04-databases/01-relational-model-sql-basics/README.md).

## Next

Next: [DBMS 2: Normalization](../02-dbms-2-normalization/README.md) · Track overview: [Track: CS Fundamentals](../README.md)
