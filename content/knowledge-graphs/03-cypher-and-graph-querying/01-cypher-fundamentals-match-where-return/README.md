# 3.1 · Cypher Fundamentals: `MATCH`, `WHERE`, `RETURN`, `ORDER BY`, and `LIMIT`

<!-- hero: hld -->
**Track 03: Cypher & Graph Querying · Lesson 1 of 11** · Prerequisites: [Lesson 2.5: Module 2 Review & Finalized v1 Schema](../../02-property-graphs-and-neo4j/05-module-2-review-and-quiz/README.md) · Estimated Reading Time: 20 minutes · Target Audience: Backend and data engineers writing their first parameterized Cypher read queries.

> [!sixty]
> 1. **Draw patterns with ASCII art in `MATCH`.** Parentheses `(:Label)` bind nodes and brackets `-[:TYPE]->` bind directed relationships without writing SQL `JOIN` chains.
> 2. **Filter early and cleanly with `WHERE`.** Use `=`, `>=`, `IN`, `STARTS WITH`, and `CONTAINS` to narrow bound patterns before sorting or projecting.
> 3. **Always pair `LIMIT` with `ORDER BY` + a unique tiebreaker.** Sorting by `w.publication_year DESC, w.openalex_id ASC` guarantees deterministic pagination across `SKIP`/`LIMIT` pages.
> 4. **Always use `$parameters` instead of string interpolation.** Parameterized queries prevent Cypher injection and let Neo4j cache and reuse compiled execution plans.
> 5. **Prefer keyset pagination for deep offsets.** `WHERE w.openalex_id > $last_id ORDER BY w.openalex_id LIMIT 20` jumps via the index instead of scanning and discarding `SKIP 10000` rows.

In SQL, querying a three-table relationship forces your brain to mentally stitch together `FROM works w JOIN authorships a ON ... JOIN authors au ON ...`. **Cypher** flips that around: you *draw* the pattern you want to find using ASCII art—`(a:Author)-[:HAS_AUTHORSHIP]->(:Authorship)-[:FOR_WORK]->(w:Work)`—and let Neo4j match it directly on the graph.

In this lesson, you will master Cypher's core read pipeline (`MATCH`, `WHERE`, `RETURN`, `ORDER BY`, `SKIP`/`LIMIT`) and execute parameterized queries cleanly from Python.

---

## Roadmap

Cypher's read pipeline mirrors the mental flow of finding a subgraph, filtering its matches, ordering them deterministically, and projecting the exact fields your application needs.

After this lesson you will be able to:
- Write pattern-matching queries with label, relationship, and property filters.
- Paginate and sort results cleanly with `ORDER BY`, `SKIP`, and `LIMIT`.
- Execute parameterized Cypher queries safely from Python.

> [!key]
> Express graph traversals as ASCII-art `MATCH` patterns, filter with `WHERE`, paginate deterministically with `ORDER BY ... SKIP ... LIMIT`, and pass all runtime values as `$parameters`.

---

## Core Concepts

### 1. ASCII-Art Pattern Matching (`MATCH`)
- **Formal Definition (Neo4j Cypher Manual):** `MATCH` specifies the graph patterns—nodes `()`, relationships `-[]->`, and labels `:Label`—that Neo4j searches for in the database.
- **Plain-English Explanation:** Parentheses `(...)` represent nodes (circles), and brackets `-[...]->` represent directed relationships (arrows). Variables like `w` or `a` bind matched elements so you can filter and return them.

### 2. Filtering (`WHERE`) & Projection (`RETURN`, `ORDER BY`, `LIMIT`)
- **`WHERE`:** Filters matched patterns using comparisons (`=`, `>=`, `IN`, `STARTS WITH`, `CONTAINS`), boolean logic (`AND`, `OR`, `NOT`), or pattern predicates.
- **`RETURN`:** Selects which properties, nodes, or computed aliases (`AS`) to send back.
- **`ORDER BY` + `SKIP` / `LIMIT`:** Sorts results (`DESC` / `ASC`) and paginates deterministically. Always pair `LIMIT` with `ORDER BY` (and a unique tiebreaker like `w.openalex_id`) so pagination never shuffles between calls!

> [!model]
> Think of a Cypher read query as a **5-stage conveyor belt**: `MATCH` stamps out matching subgraphs, `WHERE` drops non-matching rows, `ORDER BY` lines them up, `SKIP`/`LIMIT` slices a page, and `RETURN` packs the JSON response.

> [!pitfall]
> **Interpolating Python variables into Cypher f-strings.** Writing `f"WHERE w.publication_year >= {min_year}"` opens Cypher injection risks and forces Neo4j to recompile a fresh query plan on every distinct value; always pass `$min_year` as a query parameter.

---

## SQL vs. Cypher Quick Map

| SQL Clause | Cypher Equivalent | Purpose |
| :--- | :--- | :--- |
| `SELECT ...` | `RETURN ...` | Project columns / aliases |
| `FROM ... JOIN ...` | `MATCH (a)-[:REL]->(b)` | Traverse graph patterns |
| `WHERE ...` | `WHERE ...` | Filter rows/paths |
| `ORDER BY ... LIMIT N` | `ORDER BY ... SKIP M LIMIT N` | Sort & paginate |

---

## Visual Diagram: Cypher Read Pipeline

```mermaid
flowchart TD
  M["MATCH — Bind patterns"] --> W["WHERE — Filter rows"]
  W --> O["ORDER BY — Sort results"]
  O --> L["SKIP / LIMIT — Paginate"]
  L --> R["RETURN — Project fields"]
```

*Caption: Data flows left-to-right through Cypher's read pipeline from pattern binding to sorted, paginated projection.*

---

## Hands-On Walkthrough: Query OpenAlex Patterns in Python

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m3_cypher_basics.py` (inserts 3 sample works if not present, runs parameterized `MATCH`/`WHERE`/`ORDER BY`/`LIMIT`, and cleans up or keeps them cleanly):

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])

QUERY = """
MATCH (a:Author)-[:HAS_AUTHORSHIP]->(:Authorship)-[:FOR_WORK]->(w:Work)
WHERE w.publication_year >= $min_year AND w.is_oa = true
RETURN w.openalex_id AS id, w.title AS title, w.publication_year AS year, a.name AS author
ORDER BY w.publication_year DESC, w.openalex_id ASC
SKIP $offset
LIMIT $limit
"""


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        # Seed 2 minimal works for immediate verification
        driver.execute_query(
            """
            MERGE (a:Author {openalex_id: 'A_31'}) SET a.name = 'Ada Lovelace'
            MERGE (w1:Work {openalex_id: 'W_31_1'}) SET w1.title = 'GraphRAG Intro', w1.publication_year = 2025, w1.is_oa = true
            MERGE (w2:Work {openalex_id: 'W_31_2'}) SET w2.title = 'Old Notes', w2.publication_year = 2020, w2.is_oa = true
            MERGE (au1:Authorship {authorship_id: 'W_31_1::A_31'})
            MERGE (au2:Authorship {authorship_id: 'W_31_2::A_31'})
            MERGE (a)-[:HAS_AUTHORSHIP]->(au1)-[:FOR_WORK]->(w1)
            MERGE (a)-[:HAS_AUTHORSHIP]->(au2)-[:FOR_WORK]->(w2)
            """,
            database_="neo4j",
        )
        records, _, _ = driver.execute_query(QUERY, min_year=2023, offset=0, limit=5, database_="neo4j")
        for r in records:
            print(r.data())

        driver.execute_query(
            "MATCH (n) WHERE n.openalex_id IN ['A_31','W_31_1','W_31_2'] OR n.authorship_id STARTS WITH 'W_31_' DETACH DELETE n",
            database_="neo4j",
        )


if __name__ == "__main__":
    main()
```

<!-- play: kg-cypher-match -->

---

## Common Mistakes

1. **Mistake:** Using `LIMIT` without `ORDER BY`.
   - **Fix:** Always include `ORDER BY` with a unique tiebreaker (`w.openalex_id`) for deterministic pages.
2. **Mistake:** Interpolating Python variables directly into Cypher strings (`f"... >= {min_year}"`).
   - **Fix:** Always pass `$min_year` parameters to prevent Cypher injection and preserve query plan caching.

---

## Practice Exercises

### Easy: Filter by Topic Name
Write a Cypher query returning `w.title` for works connected via `[:HAS_TOPIC]` to a `Topic` whose `name` starts with `"Knowledge"`.

<details>
<summary>Show Solution</summary>

```cypher
MATCH (w:Work)-[:HAS_TOPIC]->(t:Topic)
WHERE t.name STARTS WITH 'Knowledge'
RETURN w.title AS title, t.name AS topic
ORDER BY w.title
```

</details>

### Medium: Keyset Pagination
Why is `WHERE w.openalex_id > $last_id ORDER BY w.openalex_id LIMIT 20` faster than `SKIP 10000 LIMIT 20` on deep pages?

<details>
<summary>Show Solution</summary>

`SKIP 10000` still walks and discards the first 10,000 rows; keyset pagination jumps directly via the `openalex_id` index.

</details>

### Challenging: Multi-Criteria Filter in Python
Extend `src/m3_cypher_basics.py` to accept optional `min_year`, `is_oa`, and `title_substr` parameters using `WHERE ($title_substr IS NULL OR toLower(w.title) CONTAINS toLower($title_substr))`.

<details>
<summary>Show Solution</summary>

```cypher
WHERE w.publication_year >= $min_year
  AND ($is_oa IS NULL OR w.is_oa = $is_oa)
  AND ($title_substr IS NULL OR toLower(w.title) CONTAINS toLower($title_substr))
```

</details>

---

## Interview questions

> [!interview]
> **Why should you always include a unique tiebreaker in `ORDER BY` when paginating with `SKIP` and `LIMIT`?**  
> If multiple works share the same `publication_year`, Neo4j makes no guarantee about their relative order across separate queries. Adding a unique property like `w.openalex_id ASC` makes page boundaries deterministic.

> [!interview]
> **Why is keyset pagination (`WHERE w.openalex_id > $last_id`) preferred over `SKIP 10000 LIMIT 20` for deep pages?**  
> `SKIP 10000` still materializes and discards the first 10,000 rows on every request ($O(offset + limit)$), whereas keyset pagination seeks directly into the backing index in $O(\log N + limit)$.

> [!interview]
> **What are the two main benefits of using `$parameters` instead of string interpolation in Cypher?**  
> Parameters prevent Cypher injection attacks and allow Neo4j to cache and reuse the compiled query execution plan across calls with different argument values.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Cypher Fundamentals Quiz](/practice/quizzes/kg-cypher-fundamentals/).

1. What do parentheses `(w:Work)` represent in Cypher?
   - A) A relationship
   - B) A node with label `Work` bound to variable `w`
   - C) A SQL subquery
   - D) A comment
2. Why add a unique tiebreaker to `ORDER BY w.publication_year DESC`?
   - A) Prevents duplicate or skipped rows across `SKIP`/`LIMIT` pages when years tie
   - B) Required by Python `httpx`
   - C) Deletes null nodes
   - D) Enables full-text search
3. Which operator checks case-sensitive prefix matching in Cypher?
   - A) `STARTS WITH`
   - B) `LIKE`
   - C) `PREFIX`
   - D) `BEGINS`
4. Why pass `$min_year` as a parameter instead of an f-string?
   - A) Prevents Cypher injection and lets Neo4j reuse the compiled query plan
   - B) Cypher forbids numbers in strings
   - C) Required only in Turtle
   - D) Parameters bypass indexes
5. What happens if `WHERE` is omitted?
   - A) All matching patterns for the `MATCH` clause are returned
   - B) Neo4j raises a syntax error
   - C) Zero rows are returned
   - D) Nodes are deleted

<details>
<summary>Show Answer Key</summary>

1. **B** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

---

> [!cheatsheet] Cypher Fundamentals (`MATCH`, `WHERE`, `RETURN`) — Master Cheat Sheet
> ### 1. Core Read Pipeline
> - **`MATCH`:** Bind node `(w:Work)` and edge `-[:AUTHORED]->` patterns.
> - **`WHERE`:** Filter with `=`, `>=`, `IN`, `STARTS WITH`, `CONTAINS`, `IS NOT NULL`.
> - **`ORDER BY` + `SKIP`/`LIMIT`:** Sort with a unique tiebreaker (`w.openalex_id ASC`).
> - **`RETURN`:** Project properties and aliases (`AS`).
>
> ### 2. Safety & Pagination Rules
> - **Parameters:** Always pass `$param` values—never f-strings.
> - **Deep Pages:** Use keyset pagination (`WHERE w.openalex_id > $last_id`) over large `SKIP`.
>
> ### 3. Query Review Checklist
> - [ ] All runtime inputs are passed as `$parameters`
> - [ ] Every `LIMIT` query has an `ORDER BY` with a unique tiebreaker
> - [ ] String prefix filters use `STARTS WITH` so range indexes can be leveraged

---

## Guided Project Update
- **Added:** `src/m3_cypher_basics.py` demonstrating parameterized `MATCH`/`WHERE`/`ORDER BY`/`LIMIT` queries.

---

## Summary
1. Cypher uses ASCII-art `()-[:TYPE]->()` patterns inside `MATCH`.
2. Filter with `WHERE`, project with `RETURN`, and paginate deterministically with `ORDER BY ... SKIP ... LIMIT`.
3. Always use `$parameters` for user/runtime values.

---

## Glossary
- **Pattern Matching:** Finding subgraphs in the database that match a specified node-and-relationship template.
- **Query Parameter (`$param`):** A typed placeholder passed separately from the Cypher query string for safety and plan caching.

---

## Next Lesson
In [Lesson 3.2: Handling Missing Data with `OPTIONAL MATCH` and `COALESCE`](../02-optional-match-and-missing-data/README.md), you will keep sparse records in your results instead of silently dropping them.

---

## Further Reading
- [Neo4j Cypher Manual: MATCH, WHERE, RETURN](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation
- [Neo4j Python Driver Manual](https://neo4j.com/docs/python-manual/current/) — Neo4j Official Documentation
