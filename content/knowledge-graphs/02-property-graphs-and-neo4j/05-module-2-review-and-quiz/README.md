# 2.5 · Module 2 Review & Property Graph Modeling Quiz

You have now mastered Neo4j's **Labeled Property Graph** model from primitives (`Node`, `Label`, `Relationship`, `Property`) through question-driven schema design, uniqueness constraints, range/full-text indexes, and reification/supernode trade-offs.

---

## Learning Objectives

- Diagnose schema flaws (supernodes, missing constraints, un-reified $N$-ary facts) in property graph designs.
- Verify that your v1 OpenAlex Neo4j schema constraints and indexes are live and active via Python.
- Finalize the v1 OpenAlex Neo4j schema before bulk Cypher ingestion in Module 3.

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

## LPG Modeling Decision Flow: Node, Property, or Reified Entity?

Use this decision tree whenever a new OpenAlex field or business requirement arrives so you never accidentally create a supernode or lose $N$-ary context:

```mermaid
flowchart TD
  NEW["New Domain Concept"] --> CARD{"Low cardinality flag<br/>(e.g., is_open_access, language)?"}
  CARD -->|"Yes"| PROP["Keep as Node Property<br/>(Avoids Supernode!)"]
  CARD -->|"No"| NARY{"Involves 3+ entities<br/>(e.g., Author + Work + Institution)?"}
  NARY -->|"Yes"| REIFY["Reify Intermediate Node<br/>(:Authorship) with UNIQUE key"]
  NARY -->|"No"| REL{"Connects 2 existing nodes<br/>with optional weight/score?"}
  REL -->|"Yes"| EDGE["Model as Typed Relationship<br/>e.g. :HAS_TOPIC {score}"]
  REL -->|"No"| NODE["Create Labeled Node +<br/>UNIQUE Constraint on openalex_id"]
```

---

## Runnable Python Verification Script

Save and run `src/verify_module_2.py` (Python `3.12+`, `neo4j 6.x`) to confirm that all required `UNIQUE` constraints, `RANGE` indexes, and `FULLTEXT` indexes are `ONLINE` in your Neo4j instance:

```python
from __future__ import annotations

import os
from neo4j import GraphDatabase

EXPECTED_CONSTRAINTS = {
    ("Author", "openalex_id"),
    ("Work", "openalex_id"),
    ("Authorship", "authorship_id"),
    ("Institution", "openalex_id"),
    ("Source", "openalex_id"),
    ("Topic", "openalex_id"),
}


def verify_schema() -> None:
    uri = os.getenv("NEO4J_URI", "bolt://localhost:7687")
    user = os.getenv("NEO4J_USER", "neo4j")
    password = os.getenv("NEO4J_PASSWORD", "")
    if not password:
        raise EnvironmentError("NEO4J_PASSWORD must be set in .env or environment")

    with GraphDatabase.driver(uri, auth=(user, password)) as driver:
        driver.verify_connectivity()

        constraints, _, _ = driver.execute_query(
            "SHOW CONSTRAINTS YIELD labelsOrTypes, properties, type RETURN labelsOrTypes, properties, type"
        )
        found_unique = {
            (rec["labelsOrTypes"][0], rec["properties"][0])
            for rec in constraints
            if rec["type"] == "UNIQUENESS" and rec["labelsOrTypes"] and rec["properties"]
        }
        missing_constraints = EXPECTED_CONSTRAINTS - found_unique
        if missing_constraints:
            raise AssertionError(f"Missing UNIQUENESS constraints: {missing_constraints}")
        print(f"[OK] All {len(EXPECTED_CONSTRAINTS)} UNIQUENESS constraints active")

        indexes, _, _ = driver.execute_query(
            "SHOW INDEXES YIELD name, type, state, labelsOrTypes, properties "
            "RETURN name, type, state, labelsOrTypes, properties"
        )
        online = [r for r in indexes if r["state"] == "ONLINE"]
        has_year_range = any(
            r["type"] == "RANGE" and r["labelsOrTypes"] == ["Work"] and r["properties"] == ["publication_year"]
            for r in online
        )
        has_work_fulltext = any(
            r["type"] == "FULLTEXT" and r["labelsOrTypes"] == ["Work"]
            for r in online
        )
        assert has_year_range, "Missing ONLINE RANGE index on Work(publication_year)"
        assert has_work_fulltext, "Missing ONLINE FULLTEXT index on Work(title, abstract)"
        print("[OK] Work RANGE (publication_year) and FULLTEXT indexes are ONLINE")


if __name__ == "__main__":
    verify_schema()
```

---

## Quick Reference: LPG Schema Primitives

| Primitive | Purpose in OpenAlex v1 | Constraint / Index Strategy |
| :--- | :--- | :--- |
| `:Work`, `:Author`, `:Institution`, `:Source`, `:Topic` | Core domain entities | `UNIQUE` constraint on `openalex_id` |
| `:Authorship` | Reified $N$-ary paper-author-institution edge | `UNIQUE` constraint on `authorship_id` |
| `:CITES`, `:PUBLISHED_IN`, `:HAS_TOPIC`, `:BROADER_THAN` | Directed typed relationships | Single direction; optional `{score}` property |
| `publication_year`, `title`, `abstract` | Filterable & searchable attributes | `RANGE` index (`publication_year`), `FULLTEXT` (`title`, `abstract`) |

---

## Common Module 2 Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| Turning booleans/enums (`is_open_access`) into shared nodes | Single node accumulates millions of edges (**supernode**), stalling traversals | Keep low-cardinality flags as properties on `:Work` and index only if selective |
| Running `MERGE` on a property without a `UNIQUE` constraint | Full label scan on every write (`O(N)` per row) and duplicate nodes under concurrency | Create `CREATE CONSTRAINT ... FOR (n:Label) REQUIRE n.openalex_id IS UNIQUE` first |
| Storing paper-specific affiliations directly on `:Author` | Cannot tell *which* institution an author belonged to on a specific 2019 vs. 2024 paper | Reify `:Authorship` linking `:Author`, `:Work`, and `:Institution` |
| Creating bidirectional inverse edges (`:CITES` and `:CITED_BY`) | Doubles storage and risks asymmetric updates during partial ETL failures | Store `:CITES` in one direction; Neo4j traverses `<-[:CITES]-` in $O(1)$ per hop |

---

## Module 2 Mastery Quiz

1. Why should `title` and `abstract` have a **Full-Text Index** while `openalex_id` has a **Uniqueness Constraint**?
   - A) `openalex_id` needs exact $O(\log N)$ lookup and duplicate prevention; `title`/`abstract` need tokenized keyword search
   - B) Uniqueness constraints cannot index strings
   - C) Full-text indexes prevent duplicates
   - D) Range indexes only work on booleans

<details>
<summary>Show Answer</summary>

**A) `openalex_id` needs exact $O(\log N)$ lookup and duplicate prevention; `title`/`abstract` need tokenized keyword search** — Uniqueness constraints back exact-match `MERGE` keys and enforce entity identity, whereas Lucene-backed Full-Text indexes tokenize prose for phrase, fuzzy, and relevance-scored search.

</details>

2. Which mistake creates a **supernode**?
   - A) Promoting `is_open_access: true/false` into a shared `:OpenAccessStatus` node linked to 5 million papers
   - B) Giving `:Work` a `publication_year` property
   - C) Constraining `Author.openalex_id`
   - D) Using `MERGE`

<details>
<summary>Show Answer</summary>

**A) Promoting `is_open_access: true/false` into a shared `:OpenAccessStatus` node linked to 5 million papers** — A node with millions of incident relationships forces degree-explosion during pattern matching and lock contention during writes. Keep low-cardinality flags as node properties.

</details>

3. How do you model an Author's **paper-specific** university affiliation in an LPG?
   - A) Store all universities in a comma-separated string on `:Author`
   - B) Reify `:Authorship` as an intermediate node connecting `Author`, `Work`, and `Institution`
   - C) Delete `Institution`
   - D) Use `DETACH DELETE`

<details>
<summary>Show Answer</summary>

**B) Reify `:Authorship` as an intermediate node connecting `Author`, `Work`, and `Institution`** — Because a property graph edge can only connect two nodes, an $N$-ary relationship (`Author` + `Work` + `Institution` + `position`) must be reified as a first-class `:Authorship` node.

</details>

4. Why do we store `(:Author)-[:HAS_AUTHORSHIP]->(:Authorship)` in one direction instead of storing inverse edges too?
   - A) Neo4j traverses incoming and outgoing relationships equally fast; storing both wastes space and risks inconsistency
   - B) Cypher cannot match `<-`
   - C) Neo4j Community only allows 1 relationship per node
   - D) Inverse edges require Protégé

<details>
<summary>Show Answer</summary>

**A) Neo4j traverses incoming and outgoing relationships equally fast; storing both wastes space and risks inconsistency** — Neo4j stores doubly-linked relationship chains in both directions at the storage layer, so `<-[:HAS_AUTHORSHIP]-` is just as fast as `-[:HAS_AUTHORSHIP]->`.

</details>

5. On Neo4j Community / Aura Free, how should you enforce `NOT NULL` on `Work.title`?
   - A) Validate in Python before running `MERGE` (since `IS NOT NULL` constraints are Enterprise-only)
   - B) Use `CREATE FULLTEXT`
   - C) Ignore missing titles
   - D) Use `py2neo`

<details>
<summary>Show Answer</summary>

**A) Validate in Python before running `MERGE` (since `IS NOT NULL` constraints are Enterprise-only)** — Property existence (`IS NOT NULL`) and property type constraints require Neo4j Enterprise; on Community/Aura Free, enforce non-null invariants in your Python Pydantic/ingestion layer before writing.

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
