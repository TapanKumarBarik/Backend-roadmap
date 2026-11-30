---
title: "3.5 MERGE Semantics, ON CREATE / ON MATCH, and Idempotent Writes"
seo_title: "Cypher MERGE Idempotent Writes & Pitfalls (Lesson 3.5)"
description: "Write crash-safe, re-runnable Neo4j ingestion queries using MERGE, ON CREATE SET, ON MATCH SET, and avoid the full-pattern MERGE trap."
slug: "merge-semantics-and-idempotent-writes"
primary_keyword: "cypher merge idempotent writes"
secondary_keywords:
  - "neo4j merge on create on match"
  - "merge full pattern trap"
  - "idempotent graph ingestion"
difficulty: "Intermediate"
reading_time: "30 min"
prerequisites:
  - "2.3"
  - "3.1"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  neo4j_driver: "6.x"
---

# 3.5 · `MERGE` Semantics, `ON CREATE` / `ON MATCH`, and Idempotent Writes

Data pipelines crash halfway through. When you re-run your loader, `CREATE` blindly inserts duplicate nodes and relationships—corrupting every citation count in your Knowledge Graph.

**`MERGE`** makes your ingestion **idempotent** (*running the script 10 times produces the exact same graph as running it once*). However, `MERGE` has one notorious trap that trips up almost every beginner: **the full-pattern `MERGE` pitfall**.

---

## Learning Objectives

- Write idempotent ingestion queries using `MERGE` without creating duplicate nodes.
- Avoid the classic `MERGE` full-pattern pitfall.

---

## Prerequisites

- [Lesson 2.3: Constraints & Indexes](../../02-property-graphs-and-neo4j/03-neo4j-constraints-indexes-identity/README.md) and [Lesson 3.1: Cypher Fundamentals](../01-cypher-fundamentals-match-where-return/README.md).

---

## Core Concepts

### 1. How `MERGE` Works (`ON CREATE` / `ON MATCH`)
- `MERGE (w:Work {openalex_id: $oid})` searches for an existing `:Work` with that `openalex_id`.
- If missing → creates it and runs **`ON CREATE SET`** (e.g., `w.created_at = datetime()`).
- If found → binds to it and runs **`ON MATCH SET`** (e.g., `w.updated_at = datetime()`, `w.cited_by_count = $cites`).

### 2. The Classic Full-Pattern `MERGE` Trap
- **BAD:** `MERGE (a:Author {openalex_id: $aid})-[:AUTHORED]->(w:Work {openalex_id: $wid})`
  - If `a` and `w` *already exist* without that relationship, `MERGE` treats the *entire* pattern as missing and **tries to create duplicate `a` and `w` nodes** (either duplicating them or crashing on the unique constraint!).
- **GOOD:** `MERGE` each node individually on its unique ID **first**, then `MERGE` the relationship between the bound variables:
  ```cypher
  MERGE (a:Author {openalex_id: $aid})
  MERGE (w:Work {openalex_id: $wid})
  MERGE (a)-[:AUTHORED]->(w)
  ```

---

## Visual Diagram: Safe `MERGE` Order vs. Full-Pattern Trap

```mermaid
flowchart LR
  subgraph Safe["Safe Pattern (Nodes First, Then Edge)"]
    S1["MERGE (a:Author {id})"] --> S2["MERGE (w:Work {id})"] --> S3["MERGE (a)-[:AUTHORED]->(w)"]
  end
  subgraph Trap["Trap (Full-Pattern MERGE)"]
    T1["MERGE (a {id})-[:AUTHORED]->(w {id})"] -->|"Edge missing"| T2["Tries to create duplicate a & w!"]
  end
```

*Caption: Merging endpoints individually before merging the relationship prevents duplicate-node creation and constraint errors.*

---

## Hands-On Walkthrough: Safe `ON CREATE` / `ON MATCH` Ingestion in Python

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m3_merge_idempotent.py`:

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])

UPSERT_WORK = """
MERGE (w:Work {openalex_id: $oid})
ON CREATE SET w.title = $title, w.cited_by_count = $cites, w.created_at = datetime()
ON MATCH SET  w.cited_by_count = $cites, w.updated_at = datetime()
RETURN w.openalex_id AS id, w.cited_by_count AS cites
"""


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        for run, cites in ((1, 10), (2, 12)):
            _, summary, _ = driver.execute_query(
                UPSERT_WORK, oid="W_35_DEMO", title="Idempotent Merge Demo", cites=cites, database_="neo4j"
            )
            print(f"Run {run} -> nodes_created={summary.counters.nodes_created}")

        driver.execute_query("MATCH (w:Work {openalex_id: 'W_35_DEMO'}) DELETE w", database_="neo4j")


if __name__ == "__main__":
    main()
```

---

## Common Mistakes

1. **Mistake:** Putting mutable properties inside `MERGE` braces: `MERGE (w:Work {openalex_id: $oid, cited_by_count: $cites})`.
   - **What you will observe:** When `cited_by_count` changes from `5` to `6`, `MERGE` doesn't match and fails with a uniqueness error!
   - **Fix:** Put **only** the immutable unique key inside `MERGE { ... }` and put mutable fields in `SET` / `ON MATCH SET`.
2. **Mistake:** Full-pattern `MERGE (a {id: 1})-[:REL]->(b {id: 2})`.
   - **Fix:** Always `MERGE (a)` and `MERGE (b)` separately before `MERGE (a)-[:REL]->(b)`.

---

## Practice Exercises

### Easy: Track First Seen vs. Last Seen
Write a `MERGE` statement on `:Topic {openalex_id: $tid}` setting `first_seen = datetime()` only on creation and `last_seen = datetime()` on match.

<details>
<summary>Show Solution</summary>

```cypher
MERGE (t:Topic {openalex_id: $tid})
ON CREATE SET t.name = $name, t.first_seen = datetime()
ON MATCH SET t.last_seen = datetime()
```

</details>

### Medium: Fix the Broken `MERGE`
Fix: `MERGE (a:Author {openalex_id: $aid, name: $name})-[:AFFILIATED_WITH]->(i:Institution {openalex_id: $iid})`.

<details>
<summary>Show Solution</summary>

```cypher
MERGE (a:Author {openalex_id: $aid}) SET a.name = $name
MERGE (i:Institution {openalex_id: $iid})
MERGE (a)-[:AFFILIATED_WITH]->(i)
```

</details>

### Challenging: Idempotent Re-Run Test in Python
Write a Python test running the `MERGE` loader twice on the same payload and asserting node count stays `1`.

<details>
<summary>Show Solution</summary>

Check `summary.counters.nodes_created == 1` on run 1 and `== 0` on run 2.

</details>

---

## Quiz

1. What does **idempotent** mean for a graph loader?
   - A) Re-running the loader produces the exact same graph state with no duplicates
   - B) The loader deletes the database first
   - C) It runs without Python
   - D) It only works once
2. Which properties belong inside `MERGE (w:Work { ... })`?
   - A) Only the unique identity key (`openalex_id`)
   - B) Every mutable property including `cited_by_count`
   - C) Full abstract text
   - D) Timestamps
3. Why is `MERGE (a {id: 1})-[:R]->(b {id: 2})` dangerous?
   - A) If `a` and `b` already exist without `:R`, `MERGE` tries to create the entire pattern including duplicate `a` and `b`
   - B) Cypher forbids arrows in `MERGE`
   - C) It deletes `a`
   - D) It disables Bolt
4. When does `ON CREATE SET` run?
   - A) Only when `MERGE` actually creates a new node/relationship
   - B) On every match
   - C) Only on `DELETE`
   - D) Never
5. When does `ON MATCH SET` run?
   - A) Only when the pattern already existed
   - B) Only on creation
   - C) On syntax errors
   - D) On `DROP`

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

---

## Guided Project Update
- **Added:** Strict `MERGE`-key-only + separate node/edge `MERGE` rule for all OpenAlex ingestion scripts.

---

## Summary
1. **Idempotency** makes ETL pipelines safe to retry after crashes.
2. Put **only** the unique key in `MERGE { ... }`; put other attributes in `SET` / `ON CREATE SET` / `ON MATCH SET`.
3. Never `MERGE` an entire `(a)-[:R]->(b)` pattern when `a` and `b` may already exist—`MERGE` nodes first, then the edge.

---

## Glossary
- **Idempotency:** The property that executing an operation multiple times yields the same final state as executing it once.
- **`ON CREATE SET` / `ON MATCH SET`:** Subclauses of `MERGE` that run conditionally depending on whether the pattern was newly created or already existed.

---

## Next Lesson
In [Lesson 3.6: Subqueries (`CALL { ... }`) and Composable Cypher Pipelines](../06-subqueries-call-exists-count/README.md), you will isolate per-row logic and use `EXISTS { ... }` / `COUNT { ... }` predicates cleanly.

---

## Further Reading
- [Neo4j Cypher Manual: MERGE](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation

---

## BIBLE UPDATE
- **Lesson:** `3.5 — MERGE Semantics & Idempotent Writes` — Covered `ON CREATE`/`ON MATCH` and avoiding the full-pattern `MERGE` trap.
- **New Glossary Entries:** `Idempotency`, `ON CREATE SET / ON MATCH SET`.
- **Project Schema & State:** No schema changes.
- **Technical Decisions:** Put only constrained unique IDs inside `MERGE { ... }`; always `MERGE` nodes before relationships.
- **Verification Items:** None.
