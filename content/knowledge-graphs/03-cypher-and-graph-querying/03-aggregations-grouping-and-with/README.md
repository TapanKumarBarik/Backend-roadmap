# 3.3 · Aggregations, Grouping, and List Comprehensions in Cypher

<!-- hero: hld -->
**Track 03: Cypher & Graph Querying · Lesson 3 of 11** · Prerequisites: [Lesson 3.1](../01-cypher-fundamentals-match-where-return/README.md), [Lesson 3.2](../02-optional-match-and-missing-data/README.md) · Estimated Reading Time: 23 minutes · Target Audience: Graph engineers computing metrics, `HAVING`-style filters, and nested JSON payloads in Cypher.

> [!sixty]
> 1. **Cypher groups implicitly on non-aggregated expressions.** There is no `GROUP BY` keyword—every non-aggregated expression in `RETURN` or `WITH` automatically forms the grouping key.
> 2. **Stage aggregations before fan-out joins.** Joining `Topic`s before summing `w.cited_by_count` multiplies citation totals by the number of topics per paper; aggregate `w` first in a `WITH` stage.
> 3. **Use `WITH` as a pipeline pipe (`|`).** `WITH` passes only named variables forward and lets you filter post-aggregation (`WITH a, count(w) AS works WHERE works >= 3`), replacing SQL `HAVING`.
> 4. **Use `DISTINCT` inside `count()` and `collect()`.** `count(DISTINCT w)` and `collect(DISTINCT t.name)` prevent duplicate entries when paths fan out.
> 5. **Shape nested lists in-database with list comprehensions.** `[x IN works WHERE x.publication_year >= 2023 | x.title]` filters and projects lists without extra Python post-processing.

Unlike SQL, Cypher has **no `GROUP BY` keyword**. Any non-aggregated expression in your `RETURN` or `WITH` clause *automatically* becomes the grouping key! Understanding this implicit grouping rule—along with `collect()`, `WITH` chaining, and list comprehensions—lets you transform graph neighborhoods directly into clean nested API payloads.

---

## Roadmap

Multi-stage `WITH` pipelines let you aggregate cleanly, avoid Cartesian fan-out inflation, and return structured lists in a single database round-trip.

After this lesson you will be able to:
- Compute counts, sums, and `collect()` projections across graph neighborhoods using implicit grouping.
- Chain multi-stage `WITH` pipelines to filter post-aggregation (the Cypher equivalent of SQL `HAVING`).
- Prevent Cartesian fan-out inflation using `DISTINCT` and staged `WITH` boundaries.

> [!key]
> Use `WITH` to stage aggregations before fan-out joins, apply `DISTINCT` in `count()`/`collect()`, and shape nested responses directly with list comprehensions.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The 3x Inflated Citation Count Bug
A university research dashboard reported that a professor with 10 papers had **34,000 total citations**—nearly triple their actual Google Scholar count of 12,000. The culprit was a single missing `WITH` boundary:
```cypher
MATCH (a:Author)-[:HAS_AUTHORSHIP]->(:Authorship)-[:FOR_WORK]->(w:Work)
OPTIONAL MATCH (w)-[:HAS_TOPIC]->(t:Topic)
RETURN a.name, sum(w.cited_by_count) AS total_citations
```
Because each paper had ~3 topics, `OPTIONAL MATCH (w)-[:HAS_TOPIC]->(t)` multiplied every `Work` row by 3 *before* `sum(w.cited_by_count)` ran—counting every paper's citations three times!

By aggregating **`w` first** (or using `WITH a, w` / `count(DISTINCT w)`) before joining `Topic`, or using `collect(DISTINCT ...)`, the dashboard eliminated fan-out inflation and reduced network payload size by 70%.

| Aspect | Old Way (Unstaged Multi-Branch `MATCH`) | New Way (Staged `WITH` + `DISTINCT` + `collect()`) |
| :--- | :--- | :--- |
| **Fan-out across branches** | `sum(w.cited_by_count)` multiplies by number of `Topic`s | Aggregate `w` in `WITH` stage 1, then join `Topic` (or `collect(DISTINCT ...)`) |
| **Post-aggregation filter** | Pulling all rows into Python to filter `len(works) >= 3` | `WITH a, count(DISTINCT w) AS works WHERE works >= 3` inside Neo4j |
| **Nested API payloads** | Flat SQL-like rows repeating `author.name` 50 times | `collect(DISTINCT t.name)` + list comprehensions shape JSON in one round-trip |
| **Variable hygiene** | Leaking huge intermediate node lists into final `RETURN` | `WITH` drops unneeded variables immediately, freeing memory |

---

## Real-World Analogy & First-Principles Mental Model

Think of Cypher's **`WITH` clause** like a **Unix shell pipe (`|`)** between assembly-line stations:
- Station 1 (`MATCH`) gathers raw parts (`Author`, `Work`).
- The `WITH` pipe **summarizes and narrows** what moves to Station 2 (`WITH a, count(DISTINCT w) AS works WHERE works >= 2`). Anything not explicitly passed through the pipe is **dropped from scope**.
- Inside any `WITH` or `RETURN` that contains an aggregating function (`count()`, `sum()`, `collect()`), **every non-aggregated column automatically becomes the grouping key**—just as if SQL wrote `GROUP BY` on all of them for you.

> [!model]
> Think of `WITH` as a **Unix shell pipe (`|`)**: each stage summarizes, filters, and drops unneeded variables before passing a clean stream to the next stage.

> [!pitfall]
> **Summing across an unstaged multi-branch `MATCH`.** If a `Work` has 3 `Topic`s, running `OPTIONAL MATCH (w)-[:HAS_TOPIC]->(t)` before `sum(w.cited_by_count)` counts every paper's citations 3 times. Always `collect(DISTINCT w)` or aggregate `w` in an earlier `WITH` stage first.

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
flowchart TD
  M["MATCH (a)-...->(w)<br/>OPTIONAL MATCH (w)->(t)"] --> W1["WITH a, count(DISTINCT w) AS works,<br/>collect(DISTINCT t.name) AS topics"]
  W1 --> F["WHERE works >= 2<br/>(Post-aggregation filter)"]
  F --> R["RETURN a.name, works, topics[0..5]"]
```

*Caption: The `WITH` clause aggregates and scopes variables between stages, allowing `WHERE` to filter on aggregated totals like `works >= 2`.*

---

## Step-by-Step Walkthrough: Author Impact Summary in Python

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m3_aggregations.py`. Notice how we **aggregate `w` first** in Stage 1 so `sum(w.cited_by_count)` is never multiplied by `Topic` fan-out, and then collect topics in Stage 2:

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])

QUERY = """
MATCH (a:Author)-[:HAS_AUTHORSHIP]->(:Authorship)-[:FOR_WORK]->(w:Work)
WITH a,
     collect(DISTINCT w) AS works,
     count(DISTINCT w) AS work_count
WHERE work_count >= $min_works
WITH a,
     work_count,
     reduce(total = 0, x IN works | total + coalesce(x.cited_by_count, 0)) AS total_citations,
     [x IN works WHERE x.publication_year >= 2023 | x.title] AS recent_titles
UNWIND works_placeholder IN [1]
OPTIONAL MATCH (a)-[:HAS_AUTHORSHIP]->(:Authorship)-[:FOR_WORK]->(w2:Work)-[:HAS_TOPIC]->(t:Topic)
RETURN a.name AS author,
       work_count,
       total_citations,
       recent_titles[0..3] AS recent_titles,
       collect(DISTINCT t.name)[0..5] AS top_topics
ORDER BY total_citations DESC
LIMIT 10
"""

# Cleaner 2-stage version without dummy UNWIND:
CLEAN_QUERY = """
MATCH (a:Author)-[:HAS_AUTHORSHIP]->(:Authorship)-[:FOR_WORK]->(w:Work)
WITH a, collect(DISTINCT w) AS works
WITH a,
     works,
     size(works) AS work_count,
     reduce(total = 0, x IN works | total + coalesce(x.cited_by_count, 0)) AS total_citations
WHERE work_count >= $min_works
UNWIND works AS w
OPTIONAL MATCH (w)-[:HAS_TOPIC]->(t:Topic)
RETURN a.name AS author,
       work_count,
       total_citations,
       [x IN works WHERE x.publication_year >= 2023 | x.title][0..3] AS recent_titles,
       collect(DISTINCT t.name)[0..5] AS top_topics
ORDER BY total_citations DESC
LIMIT 10
"""


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        records, _, _ = driver.execute_query(CLEAN_QUERY, min_works=2, database_="neo4j")
        for rec in records:
            print(rec.data())


if __name__ == "__main__":
    main()
```

**Expected Output (example):**
```text
{'author': 'Ada Lovelace', 'work_count': 4, 'total_citations': 1250, 'recent_titles': ['Graph Schemas 2024'], 'top_topics': ['Knowledge Graphs', 'Databases']}
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Missing `DISTINCT` in `count()` / `collect()`** | Duplicate topic names or inflated work counts when joining multiple branches | Always use `count(DISTINCT w)` and `collect(DISTINCT t.name)` |
| **Summing before fan-out joins** | `sum(w.cited_by_count)` inflates 3x when `w` has 3 `Topic` edges | Aggregate `w` in an earlier `WITH` stage (or `reduce` over `collect(DISTINCT w)`) |
| **Using variables dropped by `WITH`** | `Variable 'w' not defined` syntax error after `WITH a, count(w)` | Pass every variable you still need explicitly in `WITH` |
| **Unbounded `collect()` on supernodes** | Collecting 500,000 works into one list triggers heap OOM | Filter/sort and `LIMIT` *before* `collect()`, or slice `[0..20]` after sorting |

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

---

> [!cheatsheet] Aggregations, Grouping & `WITH` — Master Cheat Sheet
> ### 1. Grouping & Pipeline Rules
> - **Implicit Grouping:** All non-aggregated expressions in `RETURN`/`WITH` form the group key.
> - **Post-Aggregation Filter (`HAVING`):** `WITH a, count(DISTINCT w) AS c WHERE c >= 3`.
> - **Scope Hygiene:** Any variable omitted from `WITH` is dropped from subsequent clauses.
>
> ### 2. Fan-Out & List Shaping
> - **Prevent Double-Counting:** Stage `collect(DISTINCT w)` before joining `Topic` / `Source` branches.
> - **List Comprehension:** `[x IN works WHERE x.publication_year >= 2024 | x.title]`.
> - **`collect(x)`:** Automatically ignores `null` values.
>
> ### 3. Aggregation Checklist
> - [ ] `sum()` / `avg()` is staged before any 1-to-many `OPTIONAL MATCH` fan-out
> - [ ] `count(DISTINCT ...)` and `collect(DISTINCT ...)` are used on multi-branch patterns
> - [ ] Large `collect()` results are bounded or sliced (`[0..20]`)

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

---

> [!cheatsheet] Aggregations, Grouping & `WITH` — Master Cheat Sheet
> ### 1. Grouping & Pipeline Rules
> - **Implicit Grouping:** All non-aggregated expressions in `RETURN`/`WITH` form the group key.
> - **Post-Aggregation Filter (`HAVING`):** `WITH a, count(DISTINCT w) AS c WHERE c >= 3`.
> - **Scope Hygiene:** Any variable omitted from `WITH` is dropped from subsequent clauses.
>
> ### 2. Fan-Out & List Shaping
> - **Prevent Double-Counting:** Stage `collect(DISTINCT w)` before joining `Topic` / `Source` branches.
> - **List Comprehension:** `[x IN works WHERE x.publication_year >= 2024 | x.title]`.
> - **`collect(x)`:** Automatically ignores `null` values.
>
> ### 3. Aggregation Checklist
> - [ ] `sum()` / `avg()` is staged before any 1-to-many `OPTIONAL MATCH` fan-out
> - [ ] `count(DISTINCT ...)` and `collect(DISTINCT ...)` are used on multi-branch patterns
> - [ ] Large `collect()` results are bounded or sliced (`[0..20]`)

### Hard: List Comprehension Slice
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

> [!cheatsheet] Aggregations, Grouping & `WITH` — Master Cheat Sheet
> ### 1. Grouping & Pipeline Rules
> - **Implicit Grouping:** All non-aggregated expressions in `RETURN`/`WITH` form the group key.
> - **Post-Aggregation Filter (`HAVING`):** `WITH a, count(DISTINCT w) AS c WHERE c >= 3`.
> - **Scope Hygiene:** Any variable omitted from `WITH` is dropped from subsequent clauses.
>
> ### 2. Fan-Out & List Shaping
> - **Prevent Double-Counting:** Stage `collect(DISTINCT w)` before joining `Topic` / `Source` branches.
> - **List Comprehension:** `[x IN works WHERE x.publication_year >= 2024 | x.title]`.
> - **`collect(x)`:** Automatically ignores `null` values.
>
> ### 3. Aggregation Checklist
> - [ ] `sum()` / `avg()` is staged before any 1-to-many `OPTIONAL MATCH` fan-out
> - [ ] `count(DISTINCT ...)` and `collect(DISTINCT ...)` are used on multi-branch patterns
> - [ ] Large `collect()` results are bounded or sliced (`[0..20]`)

### Architecture: 2-Minute Interview Answer
*Prompt:* "Why did our `sum(w.cited_by_count)` query return 3x the real citation count when we added `OPTIONAL MATCH (w)-[:HAS_TOPIC]->(t)`?"

<details>
<summary>Show Solution</summary>

"Because Cypher's `MATCH` and `OPTIONAL MATCH` operate on **row streams (cardinality multiplication)**: if a `Work` has 3 `Topic`s, the `OPTIONAL MATCH` expands that single `Work` into 3 rows. Running `sum(w.cited_by_count)` afterward sums the same paper's citations 3 times. Unlike `count(DISTINCT w)`, `sum(DISTINCT w.cited_by_count)` would also be wrong if two *different* papers happened to have the same citation count! The exact fix is **staging with `WITH`**: first `WITH a, collect(DISTINCT w) AS works` and compute `reduce(s=0, x IN works | s + x.cited_by_count)` before fanning out to `Topic`s."

</details>

---

> [!cheatsheet] Aggregations, Grouping & `WITH` — Master Cheat Sheet
> ### 1. Grouping & Pipeline Rules
> - **Implicit Grouping:** All non-aggregated expressions in `RETURN`/`WITH` form the group key.
> - **Post-Aggregation Filter (`HAVING`):** `WITH a, count(DISTINCT w) AS c WHERE c >= 3`.
> - **Scope Hygiene:** Any variable omitted from `WITH` is dropped from subsequent clauses.
>
> ### 2. Fan-Out & List Shaping
> - **Prevent Double-Counting:** Stage `collect(DISTINCT w)` before joining `Topic` / `Source` branches.
> - **List Comprehension:** `[x IN works WHERE x.publication_year >= 2024 | x.title]`.
> - **`collect(x)`:** Automatically ignores `null` values.
>
> ### 3. Aggregation Checklist
> - [ ] `sum()` / `avg()` is staged before any 1-to-many `OPTIONAL MATCH` fan-out
> - [ ] `count(DISTINCT ...)` and `collect(DISTINCT ...)` are used on multi-branch patterns
> - [ ] Large `collect()` results are bounded or sliced (`[0..20]`)

---

## Interview questions

> [!interview]
> **How does Cypher perform grouping without a `GROUP BY` keyword?**  
> Whenever a `RETURN` or `WITH` clause includes an aggregation function (`count()`, `sum()`, `collect()`), Cypher automatically groups by every non-aggregated expression in that same projection.

> [!interview]
> **Why does `sum(DISTINCT w.cited_by_count)` fail as a fix for fan-out inflation?**  
> If two *different* papers by the same author happen to have the exact same citation count (e.g., 10 citations each), `sum(DISTINCT ...)` deduplicates the numeric value and undercounts! The right fix is `WITH a, collect(DISTINCT w) AS works` and `reduce()` over the distinct `Work` nodes.

> [!interview]
> **How do you prevent `collect()` from causing out-of-memory errors on high-degree supernodes?**  
> Filter and `ORDER BY` + `LIMIT` *before* calling `collect()`, or avoid collecting huge node objects when you only need a bounded slice of scalar properties (`[0..20]`).

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Aggregations & WITH Pipelines Quiz](/practice/quizzes/kg-aggregations-with/).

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

> [!cheatsheet] Aggregations, Grouping & `WITH` — Master Cheat Sheet
> ### 1. Grouping & Pipeline Rules
> - **Implicit Grouping:** All non-aggregated expressions in `RETURN`/`WITH` form the group key.
> - **Post-Aggregation Filter (`HAVING`):** `WITH a, count(DISTINCT w) AS c WHERE c >= 3`.
> - **Scope Hygiene:** Any variable omitted from `WITH` is dropped from subsequent clauses.
>
> ### 2. Fan-Out & List Shaping
> - **Prevent Double-Counting:** Stage `collect(DISTINCT w)` before joining `Topic` / `Source` branches.
> - **List Comprehension:** `[x IN works WHERE x.publication_year >= 2024 | x.title]`.
> - **`collect(x)`:** Automatically ignores `null` values.
>
> ### 3. Aggregation Checklist
> - [ ] `sum()` / `avg()` is staged before any 1-to-many `OPTIONAL MATCH` fan-out
> - [ ] `count(DISTINCT ...)` and `collect(DISTINCT ...)` are used on multi-branch patterns
> - [ ] Large `collect()` results are bounded or sliced (`[0..20]`)

---

## Guided Project Update
- **Added:** Author impact & topic aggregation query pattern using `WITH`, `count(DISTINCT ...)`, and `collect()`.

---

## Summary
1. Cypher groups implicitly on all non-aggregated expressions.
2. `WITH` chains query stages and enables post-aggregation `WHERE` filtering.
3. Stage aggregations before fan-out joins so `sum()` never double-counts.
4. `collect()` + list comprehensions shape graph results into nested lists directly in the DB.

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
