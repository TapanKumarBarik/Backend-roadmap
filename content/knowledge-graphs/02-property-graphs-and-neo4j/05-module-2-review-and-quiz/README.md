---
title: "2.5 Module 2 Review & Property Graph Modeling Quiz"
seo_title: "Module 2 Review: Neo4j Schema & Modeling Quiz (Lesson 2.5)"
description: "Review LPG primitives, question-driven schema design, constraints, indexes, and supernode trade-offs—and finalize your v1 Neo4j schema."
slug: "module-2-review-and-quiz"
primary_keyword: "neo4j property graph review"
secondary_keywords:
  - "neo4j schema quiz"
  - "lpg modeling checklist"
  - "openalex neo4j schema"
difficulty: "Beginner"
reading_time: "15 min"
prerequisites:
  - "2.1"
  - "2.2"
  - "2.3"
  - "2.4"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  neo4j_driver: "6.x"
---

# 2.5 · Module 2 Review & Property Graph Modeling Quiz

You have now mastered Neo4j's **Labeled Property Graph** model from primitives (`Node`, `Label`, `Relationship`, `Property`) through question-driven schema design, uniqueness constraints, range/full-text indexes, and reification/supernode trade-offs.

---

## Learning Objectives

- Diagnose schema flaws in sample property graph designs.
- Finalize the v1 OpenAlex Neo4j schema.

---

## Prerequisites

- Lessons `2.1` through `2.4`.

---

## Finalized v1 OpenAlex Neo4j Schema

```mermaid
flowchart LR
  A["Author<br/>UNIQUE openalex_id"] -->|":HAS_AUTHORSHIP"| AU["Authorship<br/>UNIQUE authorship_id<br/>{position, year}"]
  AU -->|":FOR_WORK"| W["Work<br/>UNIQUE openalex_id<br/>INDEX publication_year<br/>FULLTEXT title, abstract"]
  AU -->|":AT_INSTITUTION"| I["Institution<br/>UNIQUE openalex_id"]
  W -->|":CITES"| W2["Work"]
  W -->|":PUBLISHED_IN"| S["Source<br/>UNIQUE openalex_id"]
  W -->|":HAS_TOPIC {score}"| T["Topic<br/>UNIQUE openalex_id"]
  T -->|":BROADER_THAN"| T2["Topic"]
```

---

## Module 2 Mastery Quiz

1. Why should `title` and `abstract` have a **Full-Text Index** while `openalex_id` has a **Uniqueness Constraint**?
   - A) `openalex_id` needs exact $O(\log N)$ lookup and duplicate prevention; `title`/`abstract` need tokenized keyword search
   - B) Uniqueness constraints cannot index strings
   - C) Full-text indexes prevent duplicates
   - D) Range indexes only work on booleans
2. Which mistake creates a **supernode**?
   - A) Promoting `is_open_access: true/false` into a shared `:OpenAccessStatus` node linked to 5 million papers
   - B) Giving `:Work` a `publication_year` property
   - C) Constraining `Author.openalex_id`
   - D) Using `MERGE`
3. How do you model an Author's **paper-specific** university affiliation in an LPG?
   - A) Store all universities in a comma-separated string on `:Author`
   - B) Reify `:Authorship` as an intermediate node connecting `Author`, `Work`, and `Institution`
   - C) Delete `Institution`
   - D) Use `DETACH DELETE`
4. Why do we store `(:Author)-[:HAS_AUTHORSHIP]->(:Authorship)` in one direction instead of storing inverse edges too?
   - A) Neo4j traverses incoming and outgoing relationships equally fast; storing both wastes space and risks inconsistency
   - B) Cypher cannot match `<-`
   - C) Neo4j Community only allows 1 relationship per node
   - D) Inverse edges require Protégé
5. On Neo4j Community / Aura Free, how should you enforce `NOT NULL` on `Work.title`?
   - A) Validate in Python before running `MERGE` (since `IS NOT NULL` constraints are Enterprise-only)
   - B) Use `CREATE FULLTEXT`
   - C) Ignore missing titles
   - D) Use `py2neo`

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **B** · 4. **A** · 5. **A**

</details>

---

## Summary
1. You can design clean LPG schemas from Competency Questions.
2. Every `MERGE` key is backed by a `UNIQUE` constraint.
3. Reified `:Authorship` nodes capture exact $N$-ary paper-author-institution facts.
4. Low-cardinality flags stay as properties to avoid supernodes.
5. Your v1 Neo4j schema is ready for full Cypher querying and bulk ingestion in **Module 3**!

---

## Next Lesson
In **Module 3**, Lesson `3.1`: *Cypher Fundamentals: `MATCH`, `WHERE`, `RETURN`, `ORDER BY`, and `LIMIT`*, you will start querying and loading data into your Neo4j graph!

---

## Further Reading
- [Neo4j Data Modeling Guide](https://neo4j.com/docs/getting-started/data-modeling/guide-data-modeling/) — Neo4j Official Docs
- [Neo4j Cypher Constraints & Indexes](https://neo4j.com/docs/cypher-manual/current/constraints/) — Neo4j Cypher Manual

---

## BIBLE UPDATE
- **Lesson:** `2.5 — Module 2 Review & Property Graph Modeling Quiz` — Finalized v1 OpenAlex Neo4j schema with constraints, indexes, and `:Authorship` reification.
- **New Glossary Entries:** None.
- **Project Schema & State:** **v1 OpenAlex Neo4j Schema Finalized** (`Author`, `Authorship`, `Work`, `Institution`, `Source`, `Topic`, all constrained and indexed).
- **Technical Decisions:** Ready for Module 3 (Cypher & Ingestion).
- **Verification Items:** None.
