---
title: "3.11 Module 3 Review & Cypher Querying Quiz"
seo_title: "Module 3 Review: Cypher & Neo4j Ingestion Quiz (Lesson 3.11)"
description: "Review Cypher MATCH, OPTIONAL MATCH, WITH, variable paths, MERGE idempotency, CALL subqueries, UNWIND ingestion, APOC, PROFILE, and ISO GQL."
slug: "module-3-review-and-quiz"
primary_keyword: "cypher mastery quiz"
secondary_keywords:
  - "neo4j cypher review"
  - "unwind merge profile"
  - "openalex neo4j milestone"
difficulty: "Intermediate"
reading_time: "20 min"
prerequisites:
  - "3.1"
  - "3.2"
  - "3.3"
  - "3.4"
  - "3.5"
  - "3.6"
  - "3.7"
  - "3.8"
  - "3.9"
  - "3.10"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  neo4j_driver: "6.x"
---

# 3.11 · Module 3 Review & Cypher Querying Quiz

You can now ingest, query, aggregate, traverse, and performance-tune a live Neo4j Knowledge Graph from Python. Before pivoting to **W3C RDF, Turtle, JSON-LD, and SPARQL** in Module 4, lock in Module 3 with this review.

---

## Module 3 Synthesis

```mermaid
flowchart LR
  R["Read: MATCH / OPTIONAL MATCH / WITH"] --> P["Paths: *1..4 & shortestPath"]
  P --> W["Write: MERGE + UNWIND Batches"]
  W --> T["Tune: EXPLAIN / PROFILE & APOC"]
  T --> G["Standard: ISO/IEC 39075:2024 GQL"]
```

---

## Module 3 Mastery Quiz

1. Which Cypher clause keeps rows when an optional pattern is missing?
   - A) `OPTIONAL MATCH`
   - B) `WHERE NOT`
   - C) `UNWIND`
   - D) `MERGE`
2. Why should `MERGE (w:Work {openalex_id: $oid})` contain *only* `openalex_id` inside `{...}`?
   - A) Putting mutable properties in `MERGE` causes duplicate-key errors or unwanted new nodes when those properties change
   - B) Cypher forbids more than 1 property per node
   - C) It disables `RETURN`
   - D) Required by `rdflib`
3. Which operator in `PROFILE` signals a missing index on an entry-point lookup?
   - A) `NodeByLabelScan`
   - B) `NodeUniqueIndexSeek`
   - C) `ProduceResults`
   - D) `Limit`
4. Which batching pattern is recommended for live Python ETL into Neo4j?
   - A) `UNWIND $rows AS row` in chunks of 200–1,000 rows
   - B) 1 transaction per row for 100,000 rows
   - C) 1 transaction for 1,000,000 rows
   - D) `neo4j-admin import` on a live Aura Free DB
5. What does `COUNT { (w)<-[:CITES]-(:Work) }` avoid compared to `OPTIONAL MATCH`?
   - A) Multiplying outer rows and distorting aggregations
   - B) Using Bolt
   - C) Creating constraints
   - D) Sorting

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

---

## Guided Project Milestone Check
- [x] `src/load_neo4j_openalex.py` loads `data/openalex_slice.jsonl` idempotently into Neo4j.
- [x] `PROFILE` confirms `NodeUniqueIndexSeek` on `Work.openalex_id`.

---

## Next Lesson
Proceed to **Module 4: RDF and Linked Data** (`4.1`: *RDF Fundamentals: Triples, IRIs, Literals, and Blank Nodes*) to build the Semantic Web / OWL side of your Knowledge Graph!

---

## Further Reading
- [Neo4j Cypher Manual](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation

---

## BIBLE UPDATE
- **Lesson:** `3.11 — Module 3 Review & Cypher Querying Quiz` — **Module 3 Complete.**
- **New Glossary Entries:** None.
- **Project Schema & State:** OpenAlex slice loaded idempotently into Neo4j v1 schema with tuned Cypher queries.
- **Technical Decisions:** None.
- **Verification Items:** None.
