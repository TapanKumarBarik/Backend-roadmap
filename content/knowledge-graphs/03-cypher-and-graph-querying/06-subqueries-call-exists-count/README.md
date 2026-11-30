---
title: "3.6 Subqueries (CALL { ... }) and Composable Cypher Pipelines"
seo_title: "Cypher Subqueries: CALL, EXISTS & COUNT (Lesson 3.6)"
description: "Isolate per-row aggregations, top-N-per-group queries, and UNION branches using Cypher CALL { ... } subqueries and EXISTS/COUNT predicates."
slug: "subqueries-call-exists-count"
primary_keyword: "cypher call subqueries"
secondary_keywords:
  - "neo4j call subquery"
  - "cypher exists count predicate"
  - "top n per group cypher"
difficulty: "Intermediate"
reading_time: "30 min"
prerequisites:
  - "3.3"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  neo4j_driver: "6.x"
---

# 3.6 · Subqueries (`CALL { ... }`) and Composable Cypher Pipelines

Suppose you want to fetch the **top 3 most-cited papers *per* Topic** in one query. A plain `ORDER BY ... LIMIT 3` gives you 3 papers *globally*, not 3 *per topic*!

Cypher's **`CALL (topic) { ... }`** (or Neo4j 5 `CALL { WITH topic ... }`) subquery runs an isolated pipeline **once per outer row**, making top-N-per-group, isolated `UNION` branches, and safe post-subquery projections effortless.

---

## Learning Objectives

- Isolate per-row aggregations and union branches using `CALL { ... }` subqueries.
- Apply `EXISTS { ... }` and `COUNT { ... }` predicates.

---

## Prerequisites

- [Lesson 3.3: Aggregations & `WITH`](../03-aggregations-grouping-and-with/README.md).

---

## Core Concepts

### 1. Correlated `CALL { ... }` Subqueries
- Each outer row enters the `CALL` block, runs its own `MATCH`/`ORDER BY`/`LIMIT`, and returns results back to the outer query without affecting sibling outer rows.
- In Neo4j 5.23+/GQL, `CALL (t) { ... }` imports `t` directly; in earlier 5.x, start the block with `WITH t`.

### 2. `EXISTS { ... }` and `COUNT { ... }` Subquery Expressions
- **`EXISTS { (w)-[:CITES]->(:Work) }`:** Returns `true`/`false` cleanly without multiplying rows or distorting outer `count()`s.
- **`COUNT { (w)<-[:CITES]-(:Work) }`:** Counts matching patterns inline inside `RETURN` or `WHERE` without needing a separate `OPTIONAL MATCH` + `WITH`!

---

## Visual Diagram: Correlated `CALL { ... }` Per-Row Scope

```mermaid
flowchart LR
  OUT["Outer Rows: Topic t1, t2, t3"] -->|"1 row at a time"| SUB["CALL { WITH t ...<br/>ORDER BY local_cites DESC LIMIT 3 }"]
  SUB --> RES["Top 3 Works PER Topic"]
```

*Caption: Unlike global `LIMIT 3`, a correlated `CALL { ... }` subquery applies `ORDER BY` and `LIMIT 3` independently for each outer `Topic` row.*

---

## Hands-On Walkthrough: Top 3 Papers per Topic + Inline `COUNT { ... }` in Python

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m3_subqueries.py`:

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])

QUERY = """
MATCH (t:Topic)
CALL {
  WITH t
  MATCH (w:Work)-[:HAS_TOPIC]->(t)
  RETURN w.title AS title, COUNT { (w)<-[:CITES]-(:Work) } AS local_cites
  ORDER BY local_cites DESC, w.openalex_id ASC
  LIMIT 3
}
RETURN t.name AS topic, title, local_cites
"""


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        records, _, _ = driver.execute_query(QUERY, database_="neo4j")
        for rec in records:
            print(rec.data())


if __name__ == "__main__":
    main()
```

---

## Common Mistakes

1. **Mistake:** Importing a variable inside `CALL { WITH t ... }` and trying to `RETURN t` again with the same name.
   - **Fix:** Only `RETURN` the newly computed columns (`title`, `local_cites`); `t` is already in scope outside!
2. **Mistake:** Using `OPTIONAL MATCH` just to count edges when `COUNT { ... }` is cleaner and avoids row multiplication.

---

## Practice Exercises

### Easy: Filter with `EXISTS`
Find all `Work` nodes that cite at least one open-access work (`w2.is_oa = true`).

<details>
<summary>Show Solution</summary>

```cypher
MATCH (w:Work)
WHERE EXISTS { (w)-[:CITES]->(w2:Work) WHERE w2.is_oa = true }
RETURN w.title
```

</details>

### Medium: `COUNT { ... }` in `ORDER BY`
Order authors by `COUNT { (a)-[:HAS_AUTHORSHIP]->(:Authorship) }` descending.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (a:Author)
RETURN a.name, COUNT { (a)-[:HAS_AUTHORSHIP]->(:Authorship) } AS papers
ORDER BY papers DESC LIMIT 10
```

</details>

### Challenging: `CALL { ... }` with `UNION`
Combine direct citations and co-authored works for a researcher inside one `CALL { ... }` block using `UNION`.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (a:Author {openalex_id: $aid})
CALL {
  WITH a
  MATCH (a)-[:HAS_AUTHORSHIP]->(:Authorship)-[:FOR_WORK]->(w:Work)
  RETURN w.title AS title, 'authored' AS relation
  UNION
  WITH a
  MATCH (a)-[:HAS_AUTHORSHIP]->(:Authorship)-[:FOR_WORK]->(:Work)-[:CITES]->(w:Work)
  RETURN w.title AS title, 'cited' AS relation
}
RETURN title, relation
```

</details>

---

## Quiz

1. What problem does `CALL { WITH t ... LIMIT 3 }` solve?
   - A) Top-N results **per group** (`t`)
   - B) Global `LIMIT 3`
   - C) Creating indexes
   - D) Exporting Turtle
2. Why is `EXISTS { ... }` preferred over `OPTIONAL MATCH` for existence checks?
   - A) It returns a boolean without multiplying rows
   - B) It deletes edges
   - C) It skips constraints
   - D) It runs only in Python
3. What does `COUNT { (w)<-[:CITES]-(:Work) }` return?
   - A) Integer count of incoming `:CITES` edges on `w`
   - B) A list of nodes
   - C) Boolean
   - D) `null`
4. Can `CALL { ... }` wrap a `UNION` query so you can sort/limit the combined result afterward?
   - A) Yes! Outer `ORDER BY` and `LIMIT` apply to the unified subquery output
   - B) No
   - C) Only in SQL
   - D) Only in Protégé
5. What happens if a `CALL` subquery returns 0 rows for an outer row?
   - A) That outer row is dropped (use `OPTIONAL CALL` in newer Neo4j 5.24+ or `OPTIONAL MATCH` if you want to keep it)
   - B) Neo4j crashes
   - C) It returns `1`
   - D) It deletes the node

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

---

## Guided Project Update
- **Added:** Top-N-per-Topic and inline `COUNT { ... }` query patterns.

---

## Summary
1. `CALL { ... }` isolates per-row subqueries (top-N-per-group, `UNION` post-processing).
2. `EXISTS { ... }` and `COUNT { ... }` evaluate patterns inline without multiplying outer rows.

---

## Glossary
- **Correlated Subquery (`CALL { ... }`):** A nested Cypher block executed once per row from the outer query.
- **Subquery Expression (`EXISTS` / `COUNT`):** An inline expression evaluating a graph pattern to a boolean or integer count.

---

## Next Lesson
In [Lesson 3.7: Bulk Ingestion: `LOAD CSV`, `UNWIND` Batching, and `neo4j-admin import`](../07-bulk-ingestion-load-csv-unwind-admin-import/README.md), you will load the entire `data/openalex_slice.jsonl` dataset idempotently into Neo4j!

---

## Further Reading
- [Neo4j Cypher Manual: Subqueries](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation

---

## BIBLE UPDATE
- **Lesson:** `3.6 — Subqueries (CALL, EXISTS, COUNT)` — Covered correlated `CALL { ... }` subqueries and `EXISTS`/`COUNT` expressions.
- **New Glossary Entries:** `Correlated Subquery (CALL)`, `Subquery Expression (EXISTS / COUNT)`.
- **Project Schema & State:** No schema changes.
- **Technical Decisions:** Use `COUNT { ... }` and `EXISTS { ... }` for inline pattern checks instead of row-multiplying `OPTIONAL MATCH`.
- **Verification Items:** None.
