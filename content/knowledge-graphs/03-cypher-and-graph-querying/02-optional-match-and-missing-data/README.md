# 3.2 · Handling Missing Data with `OPTIONAL MATCH` and `COALESCE`

<!-- hero: hld -->
**Track 03: Cypher & Graph Querying · Lesson 2 of 11** · Prerequisites: [Lesson 3.1: Cypher Fundamentals](../01-cypher-fundamentals-match-where-return/README.md) · Estimated Reading Time: 22 minutes · Target Audience: Graph developers querying incomplete, real-world knowledge graphs without silently dropping sparse records.

> [!sixty]
> 1. **Use `OPTIONAL MATCH` for sparse relationships.** Like a SQL `LEFT OUTER JOIN`, `OPTIONAL MATCH` preserves matched rows from earlier clauses and binds missing pattern variables to `null`.
> 2. **Scope optional filters inside `OPTIONAL MATCH`.** Putting `WHERE s.is_oa = true` after `WITH` or in a separate block rejects `s = null` rows and silently turns your left join back into an inner join.
> 3. **Never compare `= null` or `!= null`.** Cypher uses three-valued logic where any comparison with `null` evaluates to `null` (falsy in `WHERE`); always use `IS NULL` or `IS NOT NULL`.
> 4. **Separate independent optional branches.** Combining `(w)-->(s), (w)-->(t)` in one `OPTIONAL MATCH` fails the whole optional block if either `s` or `t` is missing.
> 5. **Default missing values with `coalesce()` and mind `count()`.** `coalesce(s.name, 'Preprint')` supplies clean defaults, while `count(s)` skips `null`s and `count(*)` counts all rows.

Real-world Knowledge Graphs are messy and incomplete. In OpenAlex, a preprint might have no `Source` (journal), or an `Author` might lack an `Institution` affiliation. If you write a plain `MATCH (w:Work)-[:PUBLISHED_IN]->(s:Source)`, **every preprint silently disappears** from your query results—just like an inner join in SQL!

**`OPTIONAL MATCH`** is Cypher's equivalent of a SQL `LEFT OUTER JOIN`: if the optional pattern exists, it binds; if not, the row is kept with `null` values, which you can cleanly replace using **`COALESCE`**.

---

## Roadmap

Sparse graph data requires defensive pattern matching so missing edges become explicit defaults rather than silent data loss.

After this lesson you will be able to:
- Query sparse graph patterns safely without dropping unmatched records.
- Avoid the "accidental inner join" bug caused by misplaced `WHERE` clauses.
- Handle three-valued `NULL` semantics in comparisons, `count()`, and `coalesce()`.

> [!key]
> Pair separate `OPTIONAL MATCH` clauses for independent branches with scoped `WHERE` filters, `IS NULL` / `IS NOT NULL` checks, and `coalesce()` defaults.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The Vanishing Preprints Incident
An academic search API shipped a new endpoint to rank "Top 20 AI Papers of 2025" using:
```cypher
MATCH (w:Work)-[:PUBLISHED_IN]->(s:Source)
WHERE w.publication_year = 2025
RETURN w.title, s.name, w.cited_by_count
ORDER BY w.cited_by_count DESC LIMIT 20
```
The very next morning, researchers reported that **every arXiv preprint and institutional working paper had vanished** from the leaderboard—even papers with 1,500+ citations! Because preprints had no `:PUBLISHED_IN` edge, the strict `MATCH` dropped them silently. Worse, a quick hotfix added `OPTIONAL MATCH` but left `WHERE s.is_oa = true` *outside* the `OPTIONAL MATCH` block, which still rejected `s = null` and kept preprints invisible.

Moving to **`OPTIONAL MATCH` + scoped `WHERE` + `coalesce()`** restored all preprints immediately while preserving journal metadata wherever present.

| Aspect | Old Way (Strict `MATCH` / Naive `!= null`) | New Way (`OPTIONAL MATCH` + `COALESCE`) |
| :--- | :--- | :--- |
| **Missing `:PUBLISHED_IN` edge** | Entire `Work` row is silently dropped | `Work` row is preserved with `s = null` |
| **Filtering optional nodes** | `WHERE s.is_oa = true` after `OPTIONAL MATCH` drops `null`s | `OPTIONAL MATCH (w)-[:PUBLISHED_IN]->(s:Source) WHERE s.is_oa = true` keeps `w` |
| **Null checks** | `w.abstract != null` (evaluates to `null`, drops all rows!) | `w.abstract IS NOT NULL` (evaluates to `true`/`false`) |
| **API defaults** | Returning `null` strings to downstream JSON clients | `coalesce(s.name, 'Preprint / Unknown Venue')` |

---

## Real-World Analogy & First-Principles Mental Model

Think of `MATCH` vs. `OPTIONAL MATCH` like a **customs checkpoint with an optional baggage declaration**:
- **`MATCH`** is the **passport check**: if you don't have a valid passport (`Work`), you do not enter the country (the row is dropped).
- **`OPTIONAL MATCH`** is the **agricultural declaration line**: if you have fruit (`Source`), we inspect and record it (`s = Source`); if you don't, you still pass through with an empty form (`s = null`).
- **`COALESCE`** is the **default stamp**: wherever the form is blank (`null`), stamp `'Preprint / Unknown Venue'` so downstream systems never crash on missing fields.

From first principles, Cypher uses **three-valued logic** (`true`, `false`, `null`). Any comparison with `null` (`null = 'x'`, `null <> 'x'`) yields `null`, and `WHERE` treats `null` as **falsy**.

> [!model]
> Think of `MATCH` as a **mandatory passport check** (no passport, no entry) and `OPTIONAL MATCH` as an **optional customs declaration** (if you have nothing to declare, you still pass through with `null` on the form, which `coalesce()` stamps with a default).

> [!pitfall]
> **Placing `WHERE s.is_oa = true` after `WITH` instead of on `OPTIONAL MATCH`.** Once `WITH` separates the clause, `s = null` fails `null.is_oa = true` and drops every preprint—silently reverting your left join into an inner join.

---

## Core Concepts

### 1. `OPTIONAL MATCH`
- **Plain-English Explanation:** Matches a pattern if present, or binds its new variables to `null` if absent—never dropping the rows already bound by earlier `MATCH` clauses.
- **Crucial Rule:** Put filters on optional nodes inside the `OPTIONAL MATCH`'s `WHERE`, **not** in a later `WHERE` (or `WHERE s.name = 'Nature'` will accidentally turn your left join back into an inner join by rejecting `null`!).

### 2. `NULL` Semantics & `COALESCE`
- In Cypher, almost any comparison with `null` (`null = 'x'`, `null <> 'x'`) evaluates to `null` (falsy in `WHERE`). Always check `IS NULL` or `IS NOT NULL`.
- **`coalesce(expr1, expr2, ...)`** returns the first non-null argument (e.g., `coalesce(s.name, 'Unpublished / Preprint')`).
- **Aggregation Note:** `count(s)` ignores `null`s (counting only works that *have* a `Source`), whereas `count(*)` counts all rows including `null`s!

---

## Visual Diagram

```mermaid
flowchart LR
  W["Work (Matched)"] -->|"Has :PUBLISHED_IN"| S1["Source: Nature"]
  W -->|"Missing :PUBLISHED_IN"| N["s = null -> coalesce(s.name, 'Preprint')"]
```

*Caption: `OPTIONAL MATCH` preserves `Work` rows even when `:PUBLISHED_IN` is absent, binding `s` to `null`.*

---

## Step-by-Step Walkthrough: Safe Sparse Queries in Python

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m3_optional_match.py` to query works with optional venues and optional primary topics without dropping preprints or untagged papers:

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
  WHERE s.is_oa = true
OPTIONAL MATCH (w)-[:HAS_TOPIC]->(t:Topic)
WITH w, s, collect(DISTINCT t.name) AS topic_names
RETURN w.title AS title,
       coalesce(s.name, 'Preprint / Unknown Venue') AS venue,
       coalesce(w.cited_by_count, 0) AS citations,
       CASE WHEN size(topic_names) = 0 THEN ['Uncategorized'] ELSE topic_names END AS topics
ORDER BY citations DESC, w.title ASC
LIMIT 10
"""


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        records, _, _ = driver.execute_query(QUERY, database_="neo4j")
        for rec in records:
            row = rec.data()
            print(f"[{row['citations']:>4} cites] {row['title']} | {row['venue']} | {row['topics']}")


if __name__ == "__main__":
    main()
```

**Expected Output (example):**
```text
[1420 cites] Attention Is All You Need | Preprint / Unknown Venue | ['Deep Learning', 'NLP']
[ 815 cites] Graph Neural Networks Survey | IEEE TPAMI | ['Graph Learning']
[  42 cites] Early Draft on KG Validation | Preprint / Unknown Venue | ['Uncategorized']
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Post-`OPTIONAL` `WHERE` filter** | `OPTIONAL MATCH (w)-->(s) WHERE s.country = 'US'` drops all `s = null` rows | Attach `WHERE` to the `OPTIONAL MATCH` or write `WHERE s IS NULL OR s.country = 'US'` |
| **Using `= null` or `!= null`** | `WHERE w.abstract != null` returns 0 rows silently | Always use `IS NULL` or `IS NOT NULL` |
| **Chaining one giant `OPTIONAL MATCH`** | `OPTIONAL MATCH (w)-->(s), (w)-->(t)` fails the *whole* pattern if either `s` or `t` is missing | Use **separate** `OPTIONAL MATCH` clauses for independent optional branches |
| **Confusing `count(*)` and `count(s)`** | Counting `count(*)` reports total works instead of works *with* a `Source` | Use `count(s)` (or `count(DISTINCT s)`) to skip `null`s |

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

---

> [!cheatsheet] `OPTIONAL MATCH` & Missing Data — Master Cheat Sheet
> ### 1. Left-Join & Null Rules
> - **Separate Branches:** Use one `OPTIONAL MATCH` per independent optional pattern.
> - **Scoped Filters:** Keep optional `WHERE` attached directly to `OPTIONAL MATCH` (or allow `s IS NULL OR ...`).
> - **Three-Valued Logic:** Always test `IS NULL` / `IS NOT NULL` (never `= null` or `!= null`).
>
> ### 2. Defaults & Counting
> - **`coalesce(expr, default)`:** Returns the first non-null argument.
> - **`count(var)` vs `count(*)`:** `count(var)` skips `null`s; `count(*)` counts all rows.
>
> ### 3. Sparse Query Checklist
> - [ ] Independent optional patterns are in separate `OPTIONAL MATCH` clauses
> - [ ] No `= null` or `!= null` comparisons appear anywhere in `WHERE`
> - [ ] Optional filters are scoped to their `OPTIONAL MATCH` block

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

---

> [!cheatsheet] `OPTIONAL MATCH` & Missing Data — Master Cheat Sheet
> ### 1. Left-Join & Null Rules
> - **Separate Branches:** Use one `OPTIONAL MATCH` per independent optional pattern.
> - **Scoped Filters:** Keep optional `WHERE` attached directly to `OPTIONAL MATCH` (or allow `s IS NULL OR ...`).
> - **Three-Valued Logic:** Always test `IS NULL` / `IS NOT NULL` (never `= null` or `!= null`).
>
> ### 2. Defaults & Counting
> - **`coalesce(expr, default)`:** Returns the first non-null argument.
> - **`count(var)` vs `count(*)`:** `count(var)` skips `null`s; `count(*)` counts all rows.
>
> ### 3. Sparse Query Checklist
> - [ ] Independent optional patterns are in separate `OPTIONAL MATCH` clauses
> - [ ] No `= null` or `!= null` comparisons appear anywhere in `WHERE`
> - [ ] Optional filters are scoped to their `OPTIONAL MATCH` block

### Hard: Counting Missing Relationships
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

> [!cheatsheet] `OPTIONAL MATCH` & Missing Data — Master Cheat Sheet
> ### 1. Left-Join & Null Rules
> - **Separate Branches:** Use one `OPTIONAL MATCH` per independent optional pattern.
> - **Scoped Filters:** Keep optional `WHERE` attached directly to `OPTIONAL MATCH` (or allow `s IS NULL OR ...`).
> - **Three-Valued Logic:** Always test `IS NULL` / `IS NOT NULL` (never `= null` or `!= null`).
>
> ### 2. Defaults & Counting
> - **`coalesce(expr, default)`:** Returns the first non-null argument.
> - **`count(var)` vs `count(*)`:** `count(var)` skips `null`s; `count(*)` counts all rows.
>
> ### 3. Sparse Query Checklist
> - [ ] Independent optional patterns are in separate `OPTIONAL MATCH` clauses
> - [ ] No `= null` or `!= null` comparisons appear anywhere in `WHERE`
> - [ ] Optional filters are scoped to their `OPTIONAL MATCH` block

### Architecture: 2-Minute Interview Answer
*Prompt:* "Why did our `OPTIONAL MATCH (w)-[:PUBLISHED_IN]->(s:Source) WHERE s.is_oa = true` query still drop preprints, and what's the difference between putting `WHERE` on `OPTIONAL MATCH` vs. after `WITH`?"

<details>
<summary>Show Solution</summary>

"In Cypher, a `WHERE` clause belongs to the immediately preceding `MATCH` or `OPTIONAL MATCH`—or to `WITH`. When `WHERE s.is_oa = true` is scoped to `OPTIONAL MATCH`, Neo4j filters the *optional* match candidates; if no open-access `Source` matches, `w` is still preserved with `s = null`. However, if you put `WITH w, s WHERE s.is_oa = true`, `WITH` separates the `WHERE` from the `OPTIONAL MATCH`: for preprints where `s` is `null`, `null.is_oa = true` evaluates to `null` (falsy), so `WITH ... WHERE` drops the entire preprint row—turning your left outer join back into an inner join."

</details>

---

> [!cheatsheet] `OPTIONAL MATCH` & Missing Data — Master Cheat Sheet
> ### 1. Left-Join & Null Rules
> - **Separate Branches:** Use one `OPTIONAL MATCH` per independent optional pattern.
> - **Scoped Filters:** Keep optional `WHERE` attached directly to `OPTIONAL MATCH` (or allow `s IS NULL OR ...`).
> - **Three-Valued Logic:** Always test `IS NULL` / `IS NOT NULL` (never `= null` or `!= null`).
>
> ### 2. Defaults & Counting
> - **`coalesce(expr, default)`:** Returns the first non-null argument.
> - **`count(var)` vs `count(*)`:** `count(var)` skips `null`s; `count(*)` counts all rows.
>
> ### 3. Sparse Query Checklist
> - [ ] Independent optional patterns are in separate `OPTIONAL MATCH` clauses
> - [ ] No `= null` or `!= null` comparisons appear anywhere in `WHERE`
> - [ ] Optional filters are scoped to their `OPTIONAL MATCH` block

---

## Practice Labs & Active Recall

### Guided Labs

> [!exercise] **Lab 1: Scoped `OPTIONAL MATCH` with `COALESCE`**
> Match `:Work` nodes (`openalex_id IN ['W_1', 'W_2']`) and optionally their `:Source` via `:PUBLISHED_IN`. Return `w.openalex_id` and `source_name`, defaulting to `'Unpublished'` when no `:Source` exists.
>
> **Expected Output:**
> ```text
> openalex_id: 'W_1' | source_name: 'NeurIPS'
> openalex_id: 'W_2' | source_name: 'Unpublished'
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```cypher
MATCH (w:Work)
WHERE w.openalex_id IN ['W_1', 'W_2']
OPTIONAL MATCH (w)-[:PUBLISHED_IN]->(s:Source)
RETURN w.openalex_id AS openalex_id,
       coalesce(s.display_name, 'Unpublished') AS source_name
ORDER BY w.openalex_id ASC;
```

**Why it works:** `OPTIONAL MATCH` preserves the `:Work` row with `s = null` when `:PUBLISHED_IN` is absent, and `coalesce(s.display_name, 'Unpublished')` replaces `null` cleanly at projection time.

</details>

> [!exercise] **Lab 2: Filtering Inside `OPTIONAL MATCH` Without Dropping Rows**
> Match all `:Author` nodes for work `'W_1'`, and optionally match their `:Institution` **only if** `i.country_code = 'US'`, without dropping non-US authors from the result.
>
> **Expected Output:**
> ```text
> author: 'A_1' | us_institution: 'MIT'
> author: 'A_2' | us_institution: null
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```cypher
MATCH (w:Work {openalex_id: 'W_1'})<-[:AUTHORED]-(a:Author)
OPTIONAL MATCH (a)-[:AFFILIATED_WITH]->(i:Institution)
WHERE i.country_code = 'US'
RETURN a.display_name AS author,
       i.display_name AS us_institution
ORDER BY author ASC;
```

**Why it works:** Putting `WHERE i.country_code = 'US'` immediately after `OPTIONAL MATCH` scopes the filter to the optional pattern. Non-US authors keep their row with `i = null`, whereas placing that filter after a subsequent `MATCH` or `WITH` would turn it into an inner-join filter and drop them.

</details>

### Spot the Bug Challenge

A developer wrote this query to find all works and their open-access sources, expecting works without a source to still appear:

```cypher
MATCH (w:Work)
OPTIONAL MATCH (w)-[:PUBLISHED_IN]->(s:Source)
WITH w, s
WHERE s.is_oa = true
RETURN w.openalex_id, s.display_name;
```

Why did works without a `:Source` disappear from the output?

<details>
<summary>Show Bug Diagnosis & Fix</summary>

1. **Unscoped `WHERE` after `WITH`:** After `WITH w, s`, `WHERE s.is_oa = true` applies to the entire pipeline. When `s` is `null`, `null.is_oa = true` evaluates to `null` (falsy), so Neo4j drops the row—silently converting the `OPTIONAL MATCH` into an inner `MATCH`.
2. **Fix:** Move `WHERE s.is_oa = true` directly onto the `OPTIONAL MATCH` clause (or explicitly allow `s IS NULL` if you want missing-source works too).

```cypher
MATCH (w:Work)
OPTIONAL MATCH (w)-[:PUBLISHED_IN]->(s:Source)
WHERE s.is_oa = true
RETURN w.openalex_id, s.display_name;
```

</details>

### What Breaks at 10x Scale? & Execution Trace

Chaining **4+ `OPTIONAL MATCH` clauses** in a single query without aggregating between them creates a **multiplicative Cartesian fan-out**: if a `:Work` has 10 authors, 8 topics, 20 citations, and 5 funders, `10 × 8 × 20 × 5 = 8,000` intermediate rows are generated *per work* (~80,000+ DB hits/work). At **100k works**, that's **800M intermediate rows** and OOM.
- **Fix:** Aggregate or use `COLLECT { ... }` / `COUNT { ... }` per branch so each work stays **1 row** (~45 DB hits/work).

```mermaid
flowchart LR
    A["NodeIndexSeek :Work (~2 db hits)"] --> B["OptionalExpand(All) -[:PUBLISHED_IN]-> (~2 db hits)"]
    B --> C["Filter s.is_oa = true (scoped to OptionalExpand)"]
    C --> D["Projection coalesce(s.display_name, 'Unpublished')"]
```

### When to Use vs. When NOT to Use

| Pattern | When to Use | When NOT to Use (Anti-Pattern) |
|---|---|---|
| **`OPTIONAL MATCH` + `WHERE` (immediately attached)** | Preserving left-side rows when right-side pattern or filter may be missing | Placing `WHERE s.prop = ...` after a `WITH` (silently turns into inner join) |
| **`x IS NULL` / `x IS NOT NULL`** | Testing for missing nodes, edges, or properties | Writing `x = null` or `x <> null` (always evaluates to `null` in three-valued logic) |
| **Chained `OPTIONAL MATCH` + `collect(DISTINCT ...)`** | Small 1–2 optional branches on a single entity | 3+ unaggregated `OPTIONAL MATCH` fan-outs (multiplicative row explosion) |

### Explain Out Loud in 60s (Active Recall)

1. **Why does `WHERE n.prop = null` never match anything in Cypher?**
<details>
<summary>Show Model Answer</summary>

Cypher uses SQL-style three-valued logic (`true`, `false`, `null`). Any comparison with `null` using `=` or `<>` yields `null` (unknown), and `WHERE` only keeps rows where the predicate evaluates strictly to `true`. You must always use `IS NULL` or `IS NOT NULL`.

</details>

2. **How does `OPTIONAL MATCH` differ from `MATCH` when a pattern fails to bind?**
<details>
<summary>Show Model Answer</summary>

`MATCH` acts like an inner join—if any part of the pattern doesn't exist, the row is discarded. `OPTIONAL MATCH` acts like a SQL `LEFT OUTER JOIN`—it preserves the existing bindings from earlier clauses and binds any unmatched variables in the optional pattern to `null`.

</details>

3. **Why is chaining multiple `OPTIONAL MATCH` clauses before `RETURN` dangerous?**
<details>
<summary>Show Model Answer</summary>

Each `OPTIONAL MATCH` multiplies the current row cardinality by the number of matches in that branch. Chaining three branches with 10 matches each turns 1 node into 1,000 rows, inflating `count()` results and memory usage unless you aggregate or use `COLLECT { ... }` subqueries per branch.

</details>

---

## Interview questions

> [!interview]
> **Why can putting `WHERE s.is_oa = true` after `OPTIONAL MATCH` still drop rows where `s` is missing?**  
> If the `WHERE` is separated by a `WITH` clause (or written in a later `MATCH`), Neo4j evaluates `null.is_oa = true` -> `null` (falsy) and filters out the row. Keeping `WHERE` directly attached to `OPTIONAL MATCH` filters only the optional candidate match while preserving the anchor row with `s = null`.

> [!interview]
> **Why should independent optional patterns be written as separate `OPTIONAL MATCH` clauses?**  
> A single `OPTIONAL MATCH (w)-->(s), (w)-->(t)` is all-or-nothing: if `w` has a `Source` `s` but no `Topic` `t`, both `s` and `t` become `null`. Separate `OPTIONAL MATCH` clauses bind each branch independently.

> [!interview]
> **What is the difference between `count(*)` and `count(s)` after an `OPTIONAL MATCH`?**  
> `count(*)` counts every row in the stream, including rows where `s` is `null`. `count(s)` ignores `null` values and counts only rows where `s` actually bound to a node.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question OPTIONAL MATCH & Missing Data Quiz](/practice/quizzes/kg-optional-match/).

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

> [!cheatsheet] `OPTIONAL MATCH` & Missing Data — Master Cheat Sheet
> ### 1. Left-Join & Null Rules
> - **Separate Branches:** Use one `OPTIONAL MATCH` per independent optional pattern.
> - **Scoped Filters:** Keep optional `WHERE` attached directly to `OPTIONAL MATCH` (or allow `s IS NULL OR ...`).
> - **Three-Valued Logic:** Always test `IS NULL` / `IS NOT NULL` (never `= null` or `!= null`).
>
> ### 2. Defaults & Counting
> - **`coalesce(expr, default)`:** Returns the first non-null argument.
> - **`count(var)` vs `count(*)`:** `count(var)` skips `null`s; `count(*)` counts all rows.
>
> ### 3. Sparse Query Checklist
> - [ ] Independent optional patterns are in separate `OPTIONAL MATCH` clauses
> - [ ] No `= null` or `!= null` comparisons appear anywhere in `WHERE`
> - [ ] Optional filters are scoped to their `OPTIONAL MATCH` block

---

## Guided Project Update
- **Added:** `OPTIONAL MATCH` + `coalesce()` pattern for preprints missing `Source` or `Topic` links.

---

## Summary
1. Use `OPTIONAL MATCH` whenever a relationship might be absent.
2. Always test missingness with `IS NULL` / `IS NOT NULL` (never `= null`).
3. Use separate `OPTIONAL MATCH` clauses for independent optional branches.
4. Use `coalesce()` for clean default values, and remember `count(var)` skips `null`s.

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
