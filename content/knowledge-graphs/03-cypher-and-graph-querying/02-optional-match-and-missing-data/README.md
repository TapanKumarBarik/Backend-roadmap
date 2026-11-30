---
title: "3.2 Handling Missing Data with OPTIONAL MATCH and COALESCE"
seo_title: "Cypher OPTIONAL MATCH & COALESCE Null Handling (Lesson 3.2)"
description: "Prevent silent row drops on sparse graphs using Cypher OPTIONAL MATCH, COALESCE fallbacks, and safe NULL semantics."
slug: "optional-match-and-missing-data"
primary_keyword: "cypher optional match coalesce"
secondary_keywords:
  - "neo4j left join optional match"
  - "cypher null semantics"
  - "sparse knowledge graph queries"
difficulty: "Beginner"
reading_time: "25 min"
prerequisites:
  - "3.1"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
  neo4j_driver: "6.x"
---

# 3.2 · Handling Missing Data with `OPTIONAL MATCH` and `COALESCE`

Real-world Knowledge Graphs are messy and incomplete. In OpenAlex, a preprint might have no `Source` (journal), or an `Author` might lack an `Institution` affiliation. If you write a plain `MATCH (w:Work)-[:PUBLISHED_IN]->(s:Source)`, **every preprint silently disappears** from your query results—just like an inner join in SQL!

**`OPTIONAL MATCH`** is Cypher's equivalent of a SQL `LEFT OUTER JOIN`: if the optional pattern exists, it binds; if not, the row is kept with `null` values, which you can cleanly replace using **`COALESCE`**.

---

## Learning Objectives

- Query sparse graph patterns safely without dropping unmatched records.
- Handle `NULL` semantics in aggregations and expressions.

---

## Prerequisites

- [Lesson 3.1: Cypher Fundamentals](../01-cypher-fundamentals-match-where-return/README.md).

---

## Core Concepts

### 1. `OPTIONAL MATCH`
- **Plain-English Explanation:** Matches a pattern if present, or binds its new variables to `null` if absent—never dropping the rows already bound by earlier `MATCH` clauses.
- **Crucial Rule:** Put filters on optional nodes inside the `OPTIONAL MATCH`'s `WHERE`, **not** in a later `WHERE` (or `WHERE s.name = 'Nature'` will accidentally turn your left join back into an inner join by rejecting `null`!).

### 2. `NULL` Semantics & `COALESCE`
- In Cypher, almost any comparison with `null` (`null = 'x'`, `null <> 'x'`) evaluates to `null` (falsy in `WHERE`). Always check `IS NULL` or `IS NOT NULL`.
- **`coalesce(expr1, expr2, ...)`** returns the first non-null argument (e.g., `coalesce(s.name, 'Unpublished / Preprint')`).

---

## Visual Diagram

```mermaid
flowchart LR
  W["Work (Matched)"] -->|"Has :PUBLISHED_IN"| S1["Source: Nature"]
  W -->|"Missing :PUBLISHED_IN"| N["s = null -> coalesce(s.name, 'Preprint')"]
```

*Caption: `OPTIONAL MATCH` preserves `Work` rows even when `:PUBLISHED_IN` is absent, binding `s` to `null`.*

---

## Hands-On Walkthrough: Safe Sparse Queries in Python

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m3_optional_match.py`:

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])

QUERY = """
MATCH (w:Work)
OPTIONAL MATCH (w)-[:PUBLISHED_IN]->(s:Source)
RETURN w.title AS title,
       coalesce(s.name, 'Preprint / Unknown Venue') AS venue,
       coalesce(w.cited_by_count, 0) AS citations
ORDER BY citations DESC, w.title ASC
LIMIT 10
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

1. **Mistake:** Filtering an optional variable in a *separate* `WHERE` without checking `IS NULL`.
   - **Fix:** Put `WHERE s.country = 'US'` immediately on the `OPTIONAL MATCH` clause, or use `WHERE s IS NULL OR s.country = 'US'`.
2. **Mistake:** Writing `WHERE w.abstract != null` instead of `WHERE w.abstract IS NOT NULL`.
   - **Fix:** `!= null` evaluates to `null` (false) for *every* node! Always use `IS NULL` / `IS NOT NULL`.

---

## Practice Exercises

### Easy: Default Citation Count
Return `coalesce(w.cited_by_count, 0) AS citations` for all works.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (w:Work) RETURN w.title, coalesce(w.cited_by_count, 0) AS citations
```

</details>

### Medium: Chained `OPTIONAL MATCH`
Match `(w:Work)`, optionally match its `Source` AND optionally match its primary `Topic`, returning `'Uncategorized'` when no topic exists.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (w:Work)
OPTIONAL MATCH (w)-[:PUBLISHED_IN]->(s:Source)
OPTIONAL MATCH (w)-[:HAS_TOPIC]->(t:Topic)
RETURN w.title, coalesce(s.name, 'Preprint') AS venue, coalesce(t.name, 'Uncategorized') AS topic
```

</details>

### Challenging: Counting Missing Relationships
Write a query returning how many `:Work` nodes have **no** `:HAS_TOPIC` relationship.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (w:Work)
WHERE NOT EXISTS { (w)-[:HAS_TOPIC]->(:Topic) }
RETURN count(w) AS untagged_works
```

</details>

---

## Quiz

1. What happens when `OPTIONAL MATCH` finds no matching edge?
   - A) The entire row is dropped
   - B) The existing row is kept and the new variables become `null`
   - C) Neo4j throws an error
   - D) A dummy node is created
2. What does `w.abstract = null` evaluate to in Cypher?
   - A) `true` when missing
   - B) `null` (falsy) — you must use `IS NULL`
   - C) `0`
   - D) Syntax error
3. What does `coalesce(a, b, 'N/A')` return?
   - A) The first non-null value among `a`, `b`, and `'N/A'`
   - B) Always `'N/A'`
   - C) Concatenation of all three
   - D) A list
4. Why keep `WHERE` filters for optional nodes attached to `OPTIONAL MATCH`?
   - A) Otherwise `null` rows get filtered out, turning the left join into an inner join
   - B) Because Cypher forbids `WHERE` after `MATCH`
   - C) To speed up Bolt
   - D) To delete nulls
5. Which aggregation ignores `null` values?
   - A) `count(s)` ignores `null`s, while `count(*)` counts rows including `null`s
   - B) Both behave identically
   - C) `count(*)` ignores `null`s
   - D) Neither works with `OPTIONAL MATCH`

<details>
<summary>Show Answer Key</summary>

1. **B** · 2. **B** · 3. **A** · 4. **A** · 5. **A**

</details>

---

## Guided Project Update
- **Added:** `OPTIONAL MATCH` + `coalesce()` pattern for preprints missing `Source` or `Topic` links.

---

## Summary
1. Use `OPTIONAL MATCH` whenever a relationship might be absent.
2. Always test missingness with `IS NULL` / `IS NOT NULL` (never `= null`).
3. Use `coalesce()` for clean default values, and remember `count(var)` skips `null`s.

---

## Glossary
- **`OPTIONAL MATCH`:** A Cypher clause matching patterns if present and binding missing variables to `null` without dropping the row.
- **`COALESCE`:** A Cypher function returning the first non-null expression in its argument list.

---

## Next Lesson
In [Lesson 3.3: Aggregations, Grouping, and List Comprehensions in Cypher](../03-aggregations-grouping-and-with/README.md), you will aggregate graph neighborhoods and chain multi-stage `WITH` pipelines.

---

## Further Reading
- [Neo4j Cypher Manual: OPTIONAL MATCH & Expressions](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation

---

## BIBLE UPDATE
- **Lesson:** `3.2 — Handling Missing Data with OPTIONAL MATCH and COALESCE` — Covered sparse graph matching, `IS NULL` semantics, and `coalesce()`.
- **New Glossary Entries:** `OPTIONAL MATCH`, `COALESCE`.
- **Project Schema & State:** No schema changes.
- **Technical Decisions:** Use `NOT EXISTS { ... }` for anti-patterns (finding missing edges) and `coalesce()` for sparse projections.
- **Verification Items:** None.
