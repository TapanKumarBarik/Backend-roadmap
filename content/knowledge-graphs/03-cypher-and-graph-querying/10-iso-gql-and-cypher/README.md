---
title: "3.10 ISO GQL (ISO/IEC 39075:2024) and Its Relationship to Cypher"
seo_title: "ISO GQL Standard (ISO/IEC 39075:2024) & Cypher (Lesson 3.10)"
description: "Understand ISO/IEC 39075:2024 (GQL)—the first international standard property graph query language—and how Neo4j Cypher maps to it."
slug: "iso-gql-and-cypher"
primary_keyword: "iso gql 39075 cypher"
secondary_keywords:
  - "graph query language standard"
  - "gql vs cypher"
  - "neo4j gql compliance"
difficulty: "Intermediate"
reading_time: "25 min"
prerequisites:
  - "3.1"
  - "3.6"
last_updated: "2026-11-30"
pinned_versions:
  gql_standard: "ISO/IEC 39075:2024"
  neo4j_db: "5.x / Aura Free"
---

# 3.10 · ISO GQL (`ISO/IEC 39075:2024`) and Its Relationship to Cypher

For nearly 40 years, relational databases had **SQL** (an international ISO standard), and RDF graphs had **SPARQL** (a W3C standard)—but Labeled Property Graphs had no universal standard: Neo4j used Cypher, TinkerPop used Gremlin, and TigerGraph used GSQL.

In **April 2024**, ISO published **`ISO/IEC 39075:2024` — GQL (Graph Query Language)**, the first international standard query language for Property Graphs, heavily influenced by Cypher and SQL/PGQ. *(Maturity: **Emerging industry standard**, rapidly being adopted into Cypher 5/25 and peer graph engines.)*

---

## Learning Objectives

- Explain the structure and goals of the `ISO/IEC 39075:2024` GQL standard.
- Map Cypher syntax to standardized GQL pattern matching.

---

## Prerequisites

- [Lesson 3.1](../01-cypher-fundamentals-match-where-return/README.md) and [Lesson 3.6](../06-subqueries-call-exists-count/README.md).

---

## Cypher vs. ISO GQL Mapping

| Concept | Classic Cypher | ISO GQL / Modern Cypher 5.23+ |
| :--- | :--- | :--- |
| **Graph Pattern** | `(a:Author)-[:AUTHORED]->(w:Work)` | `(a:Author)-[:AUTHORED]->(w:Work)` |
| **Label Boolean Expressions** | `(n:Work:OpenAccess)` | `(n:Work&OpenAccess)` / `(n:Work\|Dataset)` |
| **Bounded Quantified Path** | `[:CITES*1..4]` | `-[:CITES]->{1,4}` |
| **Filter** | `FILTER` / `WHERE` | `FILTER` & `WHERE` |
| **Finish without Return** | *(write-only)* | `FINISH` |

---

## Visual Diagram: Standards Landscape

```mermaid
flowchart LR
  SQL["SQL (ISO/IEC 9075)<br/>Tables & SQL/PGQ"] --- GQL["GQL (ISO/IEC 39075:2024)<br/>Property Graphs"]
  CYP["Neo4j Cypher<br/>(Major GQL Contributor)"] --> GQL
  W3C["SPARQL 1.1 / 1.2<br/>(W3C Standard)"] --- RDF["RDF Knowledge Graphs"]
```

*Caption: Property Graphs now have ISO/IEC 39075:2024 (GQL), paralleling SQL for tables and W3C SPARQL for RDF.*

---

## Common Mistakes

1. **Mistake:** Confusing **GQL (ISO Graph Query Language)** with **GraphQL** (Meta's API query language).
   - **Fix:** **GraphQL** is a REST-alternative API schema language; **GQL** (`ISO/IEC 39075:2024`) is a database query language for property graphs!

---

## Practice Exercises

### Easy: GQL vs. GraphQL
Explain in one sentence why `ISO/IEC 39075:2024` GQL is completely different from GraphQL.

<details>
<summary>Show Solution</summary>

GraphQL is an application-layer API query language; ISO GQL is a full database query language for property graphs (with pattern matching, quantified paths, and graph updates).

</details>

### Medium: Translate Label Expressions
Rewrite `(n:Work:OpenAccess)` using GQL label-expression syntax (`&` / `|`).

<details>
<summary>Show Solution</summary>

`(n:Work&OpenAccess)` matches nodes with both labels; `(n:Work|Dataset)` matches either label.

</details>

### Challenging: Quantified Path Pattern
Translate `MATCH (a:Work)-[:CITES*1..3]->(b:Work)` into GQL quantified path syntax.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (a:Work)-[:CITES]->{1,3}(b:Work)
RETURN a.title, b.title
```

</details>

---

## Quiz

1. When was `ISO/IEC 39075` (GQL) officially published?
   - A) April 2024
   - B) 1998
   - C) 2012
   - D) Not yet published
2. Is GQL the same thing as GraphQL?
   - A) No — GQL is an ISO property-graph database query language; GraphQL is an API query language
   - B) Yes, identical
   - C) GraphQL is for SQL only
   - D) GQL is only for CSS
3. Which syntax expresses 1-to-4 hops in GQL quantified path patterns?
   - A) `->{1,4}`
   - B) `->[1:4]`
   - C) `->(1..4)`
   - D) `->?`

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

---

## Guided Project Update
- **Added:** Awareness of GQL (`ISO/IEC 39075:2024`) label expressions (`&`, `|`) and quantified paths (`->{1,4}`) alongside classic Cypher.

---

## Summary
1. **`ISO/IEC 39075:2024` (GQL)** is the international standard query language for Property Graphs.
2. Neo4j Cypher heavily shaped GQL and adopts GQL features (`&`/`|` label expressions, `->{1,4}` quantified paths).
3. Do not confuse **ISO GQL** with **GraphQL**.

---

## Glossary
- **GQL (`ISO/IEC 39075:2024`):** The international ISO standard query language for Labeled Property Graphs, published in April 2024.

---

## Next Lesson
In [Lesson 3.11: Module 3 Review & Cypher Querying Quiz](../11-module-3-review-and-quiz/README.md), you will consolidate all of Module 3 before entering the **RDF & Semantic Web** half of the course in **Module 4**!

---

## Further Reading
- [Neo4j Cypher Manual & GQL Alignment](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation

---

## BIBLE UPDATE
- **Lesson:** `3.10 — ISO GQL and Cypher` — Covered `ISO/IEC 39075:2024` GQL standard and Cypher alignment.
- **New Glossary Entries:** `GQL (ISO/IEC 39075:2024)`.
- **Project Schema & State:** No schema changes.
- **Technical Decisions:** None.
- **Verification Items:** None.
