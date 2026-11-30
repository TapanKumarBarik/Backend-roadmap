---
title: "2.2 Designing a Property Graph Schema from Domain Requirements"
seo_title: "Designing a Neo4j Property Graph Schema (Lesson 2.2)"
description: "Translate competency questions into clean Neo4j node labels, relationship types, directionality, and our v1 Guided Project schema."
slug: "designing-property-graph-schema"
primary_keyword: "neo4j property graph schema design"
secondary_keywords:
  - "graph data modeling"
  - "competency questions neo4j"
  - "nodes vs properties"
  - "relationship directionality"
difficulty: "Beginner"
reading_time: "35 min"
prerequisites:
  - "2.1"
  - "1.6"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  neo4j_driver: "6.x"
---

# 2.2 · Designing a Property Graph Schema from Domain Requirements

The fastest way to ruin a graph database is to mirror your SQL tables 1-to-1—or worse, dump raw JSON keys into nodes without thinking about the questions users will ask. A good property graph schema is **question-driven**: every label, relationship, and direction exists to make real queries fast, readable, and unambiguous.

In this lesson, you will apply a repeatable 4-step modeling method to turn Competency Questions into the **v1 OpenAlex Property Graph Schema** (with parallel hints for MusicBrainz, Open Food Facts, and BYOD).

---

## Learning Objectives

- Translate competency questions into node labels, relationship types, and directionality.
- Design the initial OpenAlex Neo4j property graph schema.

---

## Prerequisites

- [Lesson 1.6: Module 1 Review & ADR-01](../../01-foundations-of-graphs-and-kr/06-module-1-review-and-quiz/README.md) and [Lesson 2.1: LPG Model](../01-lpg-model-nodes-relationships-properties/README.md).

---

## Core Concepts

### 1. The 4-Step Question-Driven Modeling Method
1. **List Competency Questions (CQs):** What must the graph answer?
   - *CQ1:* Which works did Author $X$ publish in Topic $T$ since 2023?
   - *CQ2:* Which institutions collaborate most frequently with Institution $Y$?
   - *CQ3:* What papers are 1–2 citation hops away from Work $W$?
2. **Extract Nouns → Candidate Nodes vs. Properties:**
   - **Rule of Thumb:** If an attribute is shared across many entities and you will **traverse or group by it** (e.g., `Institution`, `Topic`, `Source/Venue`), make it a **Node**. If it is descriptive metadata specific to one entity (e.g., `title`, `publication_year`, `is_oa`), keep it as a **Property**.
3. **Extract Verbs → Directed Relationships:**
   - Choose active, domain-meaningful verbs (`AUTHORED`, `CITES`, `PUBLISHED_IN`, `HAS_TOPIC`, `AFFILIATED_WITH`).
   - Pick the natural reading direction (`(:Author)-[:AUTHORED]->(:Work)`).
4. **Verify Against CQs:** Trace every CQ visually on your diagram before writing a single line of ingestion code.

---

## Node vs. Property Decision Guide

| Field | Keep as Property? | Promote to Node? | Why |
| :--- | :--- | :--- | :--- |
| `title`, `abstract` | Yes | No | Unique to a single `Work` |
| `publication_year` | Yes | Sometimes | Property for range filters (`>= 2023`); Year node only if doing timeline hubs |
| `topic` / `genre` / `category` | No | **Yes** | Shared across thousands of works; forms a hierarchy (`BROADER_THAN`) |
| `institution` / `brand` | No | **Yes** | Shared across authors/products; traversed for collaboration & lineage |

---

## Guided Project v1 Schema Diagram (Track A: OpenAlex)

```mermaid
flowchart LR
  A["Author<br/>(openalex_id, name, orcid)"] -->|":AUTHORED<br/>{position}"| W["Work<br/>(openalex_id, title, year, is_oa, cited_by_count)"]
  A -->|":AFFILIATED_WITH"| I["Institution<br/>(openalex_id, name, country_code, ror)"]
  W -->|":CITES"| W2["Work"]
  W -->|":PUBLISHED_IN"| S["Source<br/>(openalex_id, name, issn)"]
  W -->|":HAS_TOPIC<br/>{score}"| T["Topic<br/>(openalex_id, name, level)"]
  T -->|":BROADER_THAN"| T2["Topic"]
```

*Caption: The v1 OpenAlex Labeled Property Graph schema connecting Authors, Works, Institutions, Sources, and hierarchical Topics.*

*(For **MusicBrainz**: `Artist -[:PERFORMED]-> Recording -[:ON_RELEASE]-> Release -[:BY_LABEL]-> Label`; for **Open Food Facts**: `Product -[:BY_BRAND]-> Brand`, `Product -[:CONTAINS_INGREDIENT]-> Ingredient`, `Product -[:IN_CATEGORY]-> Category`.)*

---

## Hands-On Walkthrough: Document & Validate Schema Metadata in Python

Create `schemas/neo4j_v1_schema.json` (or inspect via Python `src/m2_schema_check.py`) to keep our schema contract explicit in version control:

```python
SCHEMA_V1 = {
    "nodes": {
        "Work": ["openalex_id", "title", "publication_year", "is_oa", "cited_by_count"],
        "Author": ["openalex_id", "name", "orcid"],
        "Institution": ["openalex_id", "name", "country_code", "ror"],
        "Source": ["openalex_id", "name", "issn"],
        "Topic": ["openalex_id", "name", "level"],
    },
    "relationships": [
        ("Author", "AUTHORED", "Work", ["position"]),
        ("Author", "AFFILIATED_WITH", "Institution", []),
        ("Work", "CITES", "Work", []),
        ("Work", "PUBLISHED_IN", "Source", []),
        ("Work", "HAS_TOPIC", "Topic", ["score"]),
        ("Topic", "BROADER_THAN", "Topic", []),
    ],
}

if __name__ == "__main__":
    print("Nodes:", list(SCHEMA_V1["nodes"].keys()))
    print("Relationships:", [r[1] for r in SCHEMA_V1["relationships"]])
```

---

## Common Mistakes

1. **Mistake:** Storing `topic_names: ["AI", "Graphs"]` only as a string array property and trying to do taxonomy rollups.
   - **Fix:** Model `(:Topic)` as nodes linked by `[:BROADER_THAN]` so traversals work naturally.
2. **Mistake:** Creating redundant bidirectional relationships (`AUTHORED` *and* `AUTHORED_BY`).
   - **Fix:** Store **one** directed relationship (`AUTHORED`) and traverse backwards in Cypher (`(w)<-[:AUTHORED]-(a)`).

---

## Practice Exercises

### Easy: Node or Property?
For `doi`, `country_code`, and `publisher_name`, decide whether each should start as a property or its own node in OpenAlex v1.

<details>
<summary>Show Solution</summary>

- `doi`: Property on `:Work` (unique per paper).
- `country_code`: Property on `:Institution` (or `:Country` node if querying country-to-country collaboration networks heavily).
- `publisher_name`: Property on `:Source` (or `:Publisher` node if tracking publisher consolidation).

</details>

### Medium: Trace CQ2 on the Schema
Write the Cypher pattern (no execution needed yet) that traverses from `Institution` $Y$ to collaborating institutions via co-authored works.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (i1:Institution)<-[:AFFILIATED_WITH]-(:Author)-[:AUTHORED]->(w:Work)<-[:AUTHORED]-(:Author)-[:AFFILIATED_WITH]->(i2:Institution)
WHERE i1 <> i2
RETURN i2.name, count(DISTINCT w) AS shared_works
```

</details>

### Challenging: Adapt Schema for Track B or C
Sketch the 5 core node labels and 5 relationship types for either **MusicBrainz** or **Open Food Facts** following the same naming conventions.

<details>
<summary>Show Solution</summary>

For **Open Food Facts**:
- Nodes: `Product`, `Brand`, `Ingredient`, `Allergen`, `Category`
- Rels: `(Product)-[:BY_BRAND]->(Brand)`, `(Product)-[:CONTAINS]->(Ingredient)`, `(Product)-[:HAS_ALLERGEN]->(Allergen)`, `(Product)-[:IN_CATEGORY]->(Category)`, `(Category)-[:BROADER_THAN]->(Category)`.

</details>

---

## Quiz

1. When should an attribute become its own Node instead of a Property?
   - A) Never
   - B) When it is shared across entities and traversed/grouped in queries
   - C) Whenever it is a boolean
   - D) Only when it is longer than 10 characters
2. Why shouldn't you store both `(:Author)-[:AUTHORED]->(:Work)` and `(:Work)-[:AUTHORED_BY]->(:Author)`?
   - A) Neo4j traverses relationships in both directions at equal speed; storing both doubles writes and risks drift
   - B) Cypher forbids two relationship types in one database
   - C) It breaks Python imports
   - D) Neo4j cannot traverse `<-`
3. What drives a clean property graph schema?
   - A) Alphabetical column sorting
   - B) Concrete Competency Questions
   - C) Copying SQL foreign keys verbatim
   - D) Maximum node count
4. In `(:Work)-[:HAS_TOPIC {score: 0.92}]->(:Topic)`, why is `score` on the relationship?
   - A) The relevance score belongs to that specific Work–Topic pairing
   - B) Neo4j doesn't allow floats on nodes
   - C) Topics can only have 1 property
   - D) Scores are global constants
5. Which property belongs on `:Work` rather than `:Author`?
   - A) `orcid`
   - B) `publication_year`
   - C) `author_name`
   - D) `affiliation_country`

<details>
<summary>Show Answer Key</summary>

1. **B** · 2. **A** · 3. **B** · 4. **A** · 5. **B**

</details>

---

## Guided Project Update
- **Added:** `src/m2_schema_check.py` defining our v1 OpenAlex LPG schema (5 node labels, 6 relationship types).

---

## Summary
1. Design schemas around **Competency Questions**, not raw JSON dumps.
2. Promote shared, traversable concepts (`Institution`, `Topic`, `Source`) to **Nodes**.
3. Store **one** relationship direction and traverse both ways in Cypher.
4. Put pair-specific attributes (`position`, `score`) on **relationships**.
5. Keep an explicit schema spec in source control.

---

## Glossary
- **Schema:** The structural contract of node labels, relationship types, properties, and constraints in a graph.
- **Competency Question (CQ):** A concrete domain question used to design and verify a graph schema or ontology.

---

## Next Lesson
In [Lesson 2.3: Neo4j Constraints, Indexes, and Identity Management](../03-neo4j-constraints-indexes-identity/README.md), you will lock down node identity with uniqueness constraints and speed up lookups with B-tree/range and full-text indexes.

---

## Further Reading
- [Neo4j Graph Data Modeling Best Practices](https://neo4j.com/docs/getting-started/current/data-modeling/) — Neo4j Official Documentation
- [OpenAlex Documentation](https://docs.openalex.org/) — OpenAlex

---

## BIBLE UPDATE
- **Lesson:** `2.2 — Designing a Property Graph Schema` — Designed the v1 OpenAlex LPG schema (`Work`, `Author`, `Institution`, `Source`, `Topic`) driven by CQs.
- **New Glossary Entries:** `Schema`, `Competency Question (CQ)`.
- **Project Schema & State:** `v1` LPG schema finalized (`5` node labels, `6` relationship types) in `src/m2_schema_check.py`.
- **Technical Decisions:** Single-direction relationships only (never duplicate inverse edges in Neo4j).
- **Verification Items:** None.
