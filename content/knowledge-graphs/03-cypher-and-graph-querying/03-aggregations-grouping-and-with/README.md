---
title: "3.3 Aggregations, Grouping, and List Comprehensions in Cypher"
seo_title: "Cypher Aggregations, collect() & WITH Pipelines (Lesson 3.3)"
description: "Compute graph metrics using count, sum, collect(), WITH pipelines, and Cypher list comprehensions for clean JSON-ready outputs."
slug: "aggregations-grouping-and-with"
primary_keyword: "cypher aggregations collect with"
secondary_keywords:
  - "neo4j group by implicit"
  - "cypher list comprehension"
  - "cypher with clause"
difficulty: "Intermediate"
reading_time: "30 min"
prerequisites:
  - "3.1"
  - "3.2"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  neo4j_driver: "6.x"
---

# 3.3 · Aggregations, Grouping, and List Comprehensions in Cypher

Unlike SQL, Cypher has **no `GROUP BY` keyword**. Any non-aggregated expression in your `RETURN` or `WITH` clause *automatically* becomes the grouping key! Understanding this implicit grouping rule—along with `collect()`, `WITH` chaining, and list comprehensions—lets you transform graph neighborhoods directly into clean nested API payloads.

---

## Learning Objectives

- Compute counts, averages, and `collect()` projections across graph neighborhoods.
- Use `WITH` pipelines to chain multi-stage aggregations.

---

## Prerequisites

- [Lesson 3.1](../01-cypher-fundamentals-match-where-return/README.md) and [Lesson 3.2](../02-optional-match-and-missing-data/README.md).

---

## Core Concepts

### 1. Implicit Grouping & `collect()`
- **`count(DISTINCT x)`, `sum()`, `avg()`, `min()`, `max()`:** Aggregate over grouped rows.
- **`collect(x)`:** Gathers values into a list (skipping `null`s!), e.g., collecting all co-authors or topics for a paper into one row.

### 2. `WITH` Pipelines (Chaining Stages)
- **`WITH`** acts like a Unix pipe `|` between query stages: it passes only the variables you name forward, letting you filter *after* an aggregation (like SQL `HAVING`), e.g., `WITH a, count(w) AS works WHERE works >= 3`.

### 3. List Comprehensions
- Just like Python `[x.name for x in items if x.active]`, Cypher supports `[t IN topics WHERE t.level = 3 | t.name]`.

---

## Visual Diagram: `WITH` Pipeline Scoping

```mermaid
flowchart LR
  M["MATCH (a)-...->(w)<br/>OPTIONAL MATCH (w)->(t)"] --> W1["WITH a, count(DISTINCT w) AS works,<br/>collect(DISTINCT t.name) AS topics"]
  W1 --> F["WHERE works >= 2<br/>(Post-aggregation filter)"]
  F --> R["RETURN a.name, works, topics[0..5]"]
```

*Caption: The `WITH` clause aggregates and scopes variables between stages, allowing `WHERE` to filter on aggregated totals like `works >= 2`.*

---

## Hands-On Walkthrough: Author Impact Summary in Python

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m3_aggregations.py`:

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])

QUERY = """
MATCH (a:Author)-[:HAS_AUTHORSHIP]->(:Authorship)-[:FOR_WORK]->(w:Work)
OPTIONAL MATCH (w)-[:HAS_TOPIC]->(t:Topic)
WITH a,
     count(DISTINCT w) AS work_count,
     sum(coalesce(w.cited_by_count, 0)) AS total_citations,
     collect(DISTINCT t.name) AS topics
WHERE work_count >= $min_works
RETURN a.name AS author, work_count, total_citations, topics[0..5] AS top_topics
ORDER BY total_citations DESC
LIMIT 10
"""


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        records, _, _ = driver.execute_query(QUERY, min_works=2, database_="neo4j")
        for rec in records:
            print(rec.data())


if __name__ == "__main__":
    main()
```

---

## Common Mistakes

1. **Mistake:** Forgetting `DISTINCT` inside `count()` or `collect()` when multiple paths reach the same node.
   - **Fix:** Always use `count(DISTINCT w)` and `collect(DISTINCT t.name)` when joining multiple optional branches!
2. **Mistake:** Expecting a variable from before `WITH` to still exist after `WITH` without listing it.
   - **Fix:** Anything not listed in `WITH` goes out of scope.

---

## Practice Exercises

### Easy: Top Cited Topics
Count distinct works per `Topic` and return the top 5 topics by `work_count`.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (w:Work)-[:HAS_TOPIC]->(t:Topic)
RETURN t.name AS topic, count(DISTINCT w) AS works
ORDER BY works DESC LIMIT 5
```

</details>

### Medium: `HAVING` via `WITH`
Find all `Institution` nodes with at least 5 distinct affiliated authors.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (a:Author)-[:HAS_AUTHORSHIP]->(:Authorship)-[:AT_INSTITUTION]->(i:Institution)
WITH i, count(DISTINCT a) AS authors
WHERE authors >= 5
RETURN i.name, authors ORDER BY authors DESC
```

</details>

### Challenging: List Comprehension Slice
Collect all works for an author and return only titles from 2024+ using a Cypher list comprehension.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (a:Author)-[:HAS_AUTHORSHIP]->(:Authorship)-[:FOR_WORK]->(w:Work)
WITH a, collect(DISTINCT w) AS works
RETURN a.name, [x IN works WHERE x.publication_year >= 2024 | x.title] AS recent_titles
```

</details>

---

## Quiz

1. How does Cypher determine grouping keys in `RETURN a.name, count(w)`?
   - A) Every non-aggregated expression (`a.name`) is automatically the grouping key
   - B) You must write `GROUP BY a.name`
   - C) It groups by random node ID
   - D) Cypher cannot aggregate
2. What does `collect(x)` do when `x` is `null` on some rows?
   - A) Appends `null`
   - B) Skips `null` values automatically
   - C) Raises `NullPointerException`
   - D) Returns `0`
3. How do you express SQL's `HAVING count(w) > 3` in Cypher?
   - A) `WITH a, count(w) AS c WHERE c > 3`
   - B) `HAVING count(w) > 3`
   - C) `FILTER count(w) > 3`
   - D) `LIMIT 3`
4. Why use `count(DISTINCT w)` when matching multiple branches?
   - A) Prevents counting the same work multiple times due to fan-out across topics/authors
   - B) Makes queries slower
   - C) Deletes duplicate nodes
   - D) Required for integers
5. What happens to variables omitted from a `WITH` clause?
   - A) They are dropped from scope for subsequent clauses
   - B) They remain global
   - C) They are written to disk
   - D) They become `null`

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **B** · 3. **A** · 4. **A** · 5. **A**

</details>

---

## Guided Project Update
- **Added:** Author impact & topic aggregation query pattern using `WITH`, `count(DISTINCT ...)`, and `collect()`.

---

## Summary
1. Cypher groups implicitly on all non-aggregated expressions.
2. `WITH` chains query stages and enables post-aggregation `WHERE` filtering.
3. `collect()` + list comprehensions shape graph results into nested lists directly in the DB.

---

## Glossary
- **Implicit Grouping:** Cypher's rule where all non-aggregated columns in `RETURN`/`WITH` automatically form the grouping key.
- **`WITH` Clause:** A pipeline boundary that projects, aggregates, and scopes variables between Cypher query stages.

---

## Next Lesson
In [Lesson 3.4: Variable-Length Paths, `shortestPath`, and Cycle Avoidance](../04-variable-length-paths-and-shortest-path/README.md), you will traverse multi-hop citation chains and taxonomies safely.

---

## Further Reading
- [Neo4j Cypher Manual: Aggregating Functions & WITH](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation

---

## BIBLE UPDATE
- **Lesson:** `3.3 — Aggregations, Grouping & List Comprehensions` — Covered implicit grouping, `collect(DISTINCT ...)`, `WITH` pipelines, and list comprehensions.
- **New Glossary Entries:** `Implicit Grouping`, `WITH Clause`.
- **Project Schema & State:** No schema changes.
- **Technical Decisions:** Always use `DISTINCT` inside `count()`/`collect()` on multi-branch matches.
- **Verification Items:** None.
