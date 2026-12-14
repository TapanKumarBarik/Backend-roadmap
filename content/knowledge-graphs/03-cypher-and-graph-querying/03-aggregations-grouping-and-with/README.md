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

## Practice Labs & Active Recall

### Guided Labs

> [!exercise] **Lab 1: Author Impact Summary with `WITH` Pipeline Scoping**
> For each `:Author` who has authored at least 2 `:Work` nodes, compute `work_count` and `total_citations` (`sum(coalesce(w.cited_by_count, 0))`), then return the top 5 authors sorted by `total_citations DESC`.
>
> **Expected Output:**
> ```text
> author: 'Ada Lovelace' | work_count: 3 | total_citations: 142
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```cypher
MATCH (a:Author)-[:AUTHORED]->(w:Work)
WITH a,
     count(DISTINCT w) AS work_count,
     sum(coalesce(w.cited_by_count, 0)) AS total_citations
WHERE work_count >= 2
RETURN a.display_name AS author,
       work_count,
       total_citations
ORDER BY total_citations DESC, a.openalex_id ASC
LIMIT 5;
```

**Why it works:** `WITH` acts as a pipeline boundary that groups by `a` (the non-aggregated expression) and materializes `work_count` so `WHERE work_count >= 2` can filter on the aggregated value (like SQL `HAVING`).

</details>

> [!exercise] **Lab 2: Bounded `collect()` Slice for Top Papers per Topic**
> For each `:Topic`, collect up to the top 3 most-cited `:Work` titles (`ORDER BY w.cited_by_count DESC` before `collect()`), avoiding unbounded list growth.
>
> **Expected Output:**
> ```text
> topic: 'Graph Databases' | top_titles: ['Cypher Internals', 'LPG Design', 'Index-Free Adjacency']
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```cypher
MATCH (t:Topic)<-[:HAS_TOPIC]-(w:Work)
WITH t, w
ORDER BY w.cited_by_count DESC, w.openalex_id ASC
WITH t, collect(w.title)[0..3] AS top_titles
RETURN t.name AS topic, top_titles
ORDER BY topic ASC;
```

**Why it works:** Sorting `(t, w)` in a `WITH` stage before `collect(w.title)` guarantees deterministic list order, and `[0..3]` slices the list to at most 3 titles per topic.

</details>

### Spot the Bug Challenge

A developer tried to count both works and topics per author in one `MATCH` and got inflated numbers:

```cypher
MATCH (a:Author)-[:AUTHORED]->(w:Work)-[:HAS_TOPIC]->(t:Topic)
RETURN a.display_name,
       count(w) AS work_count,
       sum(w.cited_by_count) AS total_citations;
```

Why are `work_count` and `total_citations` both wrong?

<details>
<summary>Show Bug Diagnosis & Fix</summary>

1. **Multiplicative row inflation from `(w)-[:HAS_TOPIC]->(t)`:** If a paper has 4 topics, that single `:Work` appears 4 times in the intermediate stream, so `count(w)` counts it 4 times and `sum(w.cited_by_count)` multiplies its citations by 4!
2. **Fix:** Aggregate `(a)-[:AUTHORED]->(w)` in a `WITH` stage *before* expanding to `:Topic`, or use `count(DISTINCT w)` when you don't need `sum()` over `w`.

```cypher
MATCH (a:Author)-[:AUTHORED]->(w:Work)
WITH a,
     count(DISTINCT w) AS work_count,
     sum(coalesce(w.cited_by_count, 0)) AS total_citations
RETURN a.display_name, work_count, total_citations;
```

</details>

### What Breaks at 10x Scale? & Execution Trace

Suppose `:Topic` grows to **500k works per topic** and a query runs `WITH t, collect(w) AS all_works`:
- **Unbounded `collect(w)`:** `EagerAggregation` buffers **500k full `Node` objects** per topic in JVM heap, triggering GC pauses or `MemoryPoolOutOfMemoryError`.
- **Stage-by-stage `WITH` + `LIMIT` / `COUNT { ... }`:** Using `WITH` early or `COUNT { (t)<-[:HAS_TOPIC]-(:Work) }` reads degree metadata in **1 DB hit** without buffering nodes.

```mermaid
flowchart LR
    A["NodeByLabelScan :Author (~50k db hits)"] --> B["Expand(All) -[:AUTHORED]-> (~200k db hits)"]
    B --> C["EagerAggregation WITH a, count(DISTINCT w), sum(...)"]
    C --> D["Filter work_count >= 2 &amp; TopN LIMIT 5"]
```

### When to Use vs. When NOT to Use

| Aggregation / `WITH` Pattern | When to Use | When NOT to Use (Anti-Pattern) |
|---|---|---|
| **`WITH a, count(DISTINCT w)`** | Grouping and filtering on aggregates (`HAVING` equivalent) | Dropping needed variables across `WITH` (variables not listed in `WITH` go out of scope) |
| **`WITH ... ORDER BY` before `collect()`** | Small bounded top-K lists (`[0..10]`) per group | Unbounded `collect(n)` on supernodes (causes JVM heap OOM) |
| **`sum(coalesce(x, 0))` / `count(w)`** | Safe totals when some properties may be `null` | `count(*)` when you meant `count(w)` (`count(*)` counts `null` rows from `OPTIONAL MATCH`) |

### Explain Out Loud in 60s (Active Recall)

1. **How does `WITH` determine the `GROUP BY` key in Cypher?**
<details>
<summary>Show Model Answer</summary>

Cypher has no explicit `GROUP BY` keyword. Instead, every non-aggregated expression in a `WITH` or `RETURN` clause automatically becomes the grouping key for all aggregation functions (`count`, `sum`, `collect`, `avg`) in that same clause.

</details>

2. **Why does `count(*)` behave differently from `count(w)` after an `OPTIONAL MATCH`?**
<details>
<summary>Show Model Answer</summary>

`count(*)` counts all rows in the stream, including rows where optional variables are `null`—so an author with zero works still yields `1`! `count(w)` skips `null` values of `w`, accurately returning `0` when no work matched.

</details>

3. **Why must you watch out for `sum(w.cited_by_count)` after joining `w` to another many-valued relationship like `:HAS_TOPIC`?**
<details>
<summary>Show Model Answer</summary>

Expanding `w` to `t:Topic` duplicates the `w` row once per topic. `sum(w.cited_by_count)` then adds the paper's citations multiple times. Always aggregate `sum()` before expanding to another 1-to-many branch.

</details>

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
