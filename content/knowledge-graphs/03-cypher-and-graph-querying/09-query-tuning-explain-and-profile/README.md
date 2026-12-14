# 3.9 · Cypher Query Tuning with `EXPLAIN` and `PROFILE`

<!-- hero: hld -->
**Track 03: Cypher and Graph Querying · Lesson 9 of 11** · Prerequisites: [Lesson 3.3](../03-aggregations-grouping-and-with/README.md), [Lesson 3.7](../07-bulk-ingestion-load-csv-unwind-admin-import/README.md) · Estimated Reading Time: 22 minutes · Target Audience: Backend and graph engineers diagnosing slow Cypher queries, missing indexes, and `Eager` memory spikes.

> [!sixty]
> 1. **Use `EXPLAIN` for dry-runs and `PROFILE` for real metrics.** `EXPLAIN` shows the estimated plan without executing (safe for `DELETE`/`MERGE`); `PROFILE` runs the query and reports actual `Rows` and `DbHits`.
> 2. **Aim for `NodeUniqueIndexSeek` at the leaf.** A `NodeByLabelScan` scans every node of that label ($O(N)$) and spikes `DbHits` as the graph grows.
> 3. **Never wrap indexed properties in functions inside `WHERE`.** `WHERE toLower(a.name) = 'ada'` defeats a range index; store a pre-normalized `name_lower` property or use a Full-Text Index.
> 4. **Eliminate `CartesianProduct` and `Eager` operators.** Disconnected `MATCH (a), (b)` patterns multiply rows ($N \times M$), while `Eager` buffers 100% of upstream rows in JVM heap before downstream writes.
> 5. **Verify plans in Python CI via `summary.profile`.** Walk `summary.profile` in tests to assert `NodeUniqueIndexSeek` and fail fast if a schema migration drops an index.

A Cypher query that returns in 15 milliseconds on 200 test papers can stall for 45 seconds on 2 million papers. Guessing why it's slow is futile—you need to inspect Neo4j's **query execution plan**.

- **`EXPLAIN`** shows the *estimated* operator tree **without running the query** (safe for writes!).
- **`PROFILE`** actually *runs* the query and reports exact **Rows** and **DbHits** (storage engine reads/writes) at every operator.

---

## Roadmap

Reading Cypher execution plans turns query tuning from guesswork into a repeatable `EXPLAIN` → fix → `PROFILE` engineering loop.

After this lesson you will be able to:
- Read `EXPLAIN` and `PROFILE` execution plans (`NodeUniqueIndexSeek`, `NodeByLabelScan`, `DbHits`, `Eager`).
- Eliminate `CartesianProduct`, index-defeating function wrappers, and `Eager` operators.
- Programmatically verify query plans in Python using `summary.profile`.

> [!key]
> Always run `EXPLAIN` first (especially on writes), eliminate `NodeByLabelScan`, `CartesianProduct`, and `Eager` operators, and confirm minimal `DbHits` with `PROFILE` and `summary.profile` assertions.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The `toLower()` Index Bypass
An autocomplete endpoint (`WHERE toLower(a.name) STARTS WITH 'ada'`) worked fine in staging with 1,000 authors. After importing 1.5 million OpenAlex authors, p99 latency jumped to **6.4 seconds** and CPU pegged at 100%. The team had created a range index on `a.name`, so they assumed the lookup was $O(\log N)$.

Running `PROFILE` revealed the truth: wrapping `a.name` in `toLower(...)` prevented Neo4j from using the range index, forcing a **`NodeByLabelScan`** with **3,000,000+ `DbHits`** on every keystroke! Storing a pre-lowercased `a.name_lower` property (or using a Full-Text Index) switched the plan to **`NodeIndexSeek`**, dropping `DbHits` to **12** and latency to **3 ms**.

| Aspect | Old Way (Guessing / Unprofiled Cypher) | New Way (`EXPLAIN` -> Fix -> `PROFILE`) |
| :--- | :--- | :--- |
| **Lookup strategy** | `NodeByLabelScan` scanning 1.5M nodes | `NodeUniqueIndexSeek` / `NodeIndexSeek` ($O(\log N)$) |
| **Case-insensitive filter** | `WHERE toLower(a.name) = 'ada'` (defeats index) | `WHERE a.name_lower = 'ada'` (uses range index) or Full-Text Index |
| **Disconnected patterns** | `MATCH (a:Author), (i:Institution)` -> `CartesianProduct` | Connect patterns explicitly or filter early |
| **Write safety** | Running `PROFILE DELETE ...` (executes the delete!) | Always run `EXPLAIN` first on writes; `PROFILE` only on reads/rollbacks |

---

## Real-World Analogy & First-Principles Mental Model

Think of **`EXPLAIN`** and **`PROFILE`** like a **flight plan vs. a black-box flight recorder**:
- **`EXPLAIN`** is the **flight plan before takeoff**: it shows the route Neo4j *intends* to fly (`NodeByLabelScan` vs. `NodeUniqueIndexSeek`) without burning a drop of fuel or mutating a single node.
- **`PROFILE`** is the **flight recorder after landing**: it actually flies the route and records exact fuel burned (**`DbHits`**) and passengers carried (**`Rows`**) at every leg.
- **`DbHits`** is the universal currency of Cypher performance: every property read, label check, and relationship traversal costs `DbHits`. Fewer `DbHits` = faster query.

> [!model]
> Think of **`EXPLAIN`** as the **pre-flight route plan** (zero fuel burned, safe for writes) and **`PROFILE`** as the **black-box flight recorder** (flies the route and logs exact `DbHits` fuel burned and `Rows` carried at every hop).

> [!pitfall]
> **Running `PROFILE` on a `DELETE` or `MERGE` query in production.** Unlike `EXPLAIN`, `PROFILE` *actually executes* the statement and commits mutations. Always dry-run write plans with `EXPLAIN` first, or wrap `PROFILE` inside a rolled-back explicit transaction.

---

## Execution Plan Red Flags

| Operator | Meaning | Fix |
| :--- | :--- | :--- |
| **`NodeByLabelScan`** | Scanning *every* node of a label | Add a `UNIQUE` constraint or `INDEX` on the lookup property |
| **`CartesianProduct`** | Two disconnected `MATCH` patterns multiplied ($N \times M$) | Connect the patterns or filter early |
| **`Eager`** | Buffers *all* rows in memory before the next write/read | Split reads and writes cleanly or isolate stages |
| **High `DbHits`** | Excessive storage reads per row | Start from the most selective node/index first |

### How to Read a Plan Tree (Bottom-Up!)
Neo4j execution plans read **from the bottom/leaves upward to `ProduceResults`**:
1. **Leaf Operator (e.g., `NodeUniqueIndexSeek`):** Your entry point into the graph. Aim for `NodeUniqueIndexSeek` or `NodeIndexSeek`, never `NodeByLabelScan` on large labels.
2. **Middle Operators (`Expand(All)`, `Filter`, `Apply`):** Traverse relationships and check predicates. Check `Rows` at each step to verify cardinality doesn't explode unexpectedly.
3. **Blocking Operators (`Sort`, `EagerAggregation`, `Eager`):** Must consume all upstream rows before emitting any downstream row. Keep `LIMIT` close to `Sort` (`Top` operator) whenever possible.

```mermaid
flowchart TD
  Q["Cypher Query"] --> EXP["1. EXPLAIN (No execution)"]
  EXP -->|"Scans / Cartesian / Eager"| FIX["Add Constraint / Index or Rewrite"]
  EXP -->|"Clean Plan"| PROF["2. PROFILE (Measures DbHits)"]
  PROF -->|"NodeUniqueIndexSeek"| FAST["Low DbHits & Fast Latency"]
```

*Caption: Always inspect `EXPLAIN` first (especially on writes), fix plan red flags, and then confirm low `DbHits` with `PROFILE`.*

---

## Step-by-Step Walkthrough: Inspect `PROFILE` in Python

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m3_query_profile.py` to walk the operator tree returned by `summary.profile` and assert that our `Work.openalex_id` lookup uses `NodeUniqueIndexSeek` with minimal `DbHits`:

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])


def collect_operators(plan: dict, depth: int = 0) -> list[tuple[int, str, int, int]]:
    rows = [(depth, plan["operatorType"], plan.get("dbHits", 0), plan.get("rows", 0))]
    for child in plan.get("children", []):
        rows.extend(collect_operators(child, depth + 1))
    return rows


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        _, summary, _ = driver.execute_query(
            "PROFILE MATCH (w:Work {openalex_id: $oid}) RETURN w.title",
            oid="W_NONEXISTENT",
            database_="neo4j",
        )
        ops = collect_operators(summary.profile)
        for depth, op_type, hits, rows in ops:
            print(f"{'  ' * depth}{op_type} (dbHits={hits}, rows={rows})")

        op_names = [op for _, op, _, _ in ops]
        assert any("IndexSeek" in op for op in op_names), f"Expected IndexSeek, got {op_names}"
        assert not any("LabelScan" in op for op in op_names), "Unexpected NodeByLabelScan!"


if __name__ == "__main__":
    main()
```

**Expected Output:**
```text
ProduceResults@neo4j (dbHits=0, rows=0)
  Projection@neo4j (dbHits=0, rows=0)
    NodeUniqueIndexSeek@neo4j (dbHits=1, rows=0)
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Function wrapper on indexed key** | `WHERE toLower(a.name) = 'ada'` triggers `NodeByLabelScan` | Index a pre-normalized `name_lower` property or use a Full-Text Index |
| **Running `PROFILE` on `DELETE`/`MERGE`** | `PROFILE` *executes* the write and mutates production data | Always use `EXPLAIN` for write queries |
| **Comma-separated `MATCH (a), (b)`** | `CartesianProduct` multiplies $N \times M$ rows before filtering | Connect `(a)` and `(b)` via a path or filter each to 1 row first |
| **Read-then-write in same query** | `Eager` operator materializes all rows in RAM to preserve snapshot isolation | Separate into two queries or use `CALL { ... } IN TRANSACTIONS` |

---

## Practice Exercises

### Easy: Spot the Scan
Run `EXPLAIN MATCH (w:Work) WHERE toLower(w.title) = 'test' RETURN w` and note why it scans.

<details>
<summary>Show Solution</summary>

Wrapping `w.title` in `toLower()` prevents `NodeIndexSeek` and triggers `NodeByLabelScan`.

</details>

### Medium: Eliminate a Cartesian Product
Fix `MATCH (a:Author), (i:Institution) WHERE a.name = 'Ada' AND i.name = 'MIT' RETURN a, i` if they are actually connected via `:Authorship`.

<details>
<summary>Show Solution</summary>

Connect them explicitly in `MATCH (a:Author {name: 'Ada'})-[:HAS_AUTHORSHIP]->(:Authorship)-[:AT_INSTITUTION]->(i:Institution {name: 'MIT'})` instead of comma-separating disconnected patterns.

</details>

### Hard: Measure `DbHits` Before vs. After Index
Compare `summary.profile` `dbHits` for `WHERE w.publication_year = 2025` with vs. without `work_year_idx`.

<details>
<summary>Show Solution</summary>

With `work_year_idx`, the plan uses `NodeIndexSeek` with $O(\log N)$ `dbHits` instead of scanning every `:Work` node via `NodeByLabelScan`.

</details>

### Architecture: 2-Minute Interview Answer
*Prompt:* "You run `EXPLAIN` on a bulk update query and see an `Eager` operator in the middle of the plan. Why did Neo4j insert `Eager`, and why is it dangerous at scale?"

<details>
<summary>Show Solution</summary>

"Neo4j guarantees that a Cypher query cannot read its own mid-query writes in a way that creates infinite feedback loops (for example, matching `(w:Work)` and creating new `:Work` nodes in the same query). To enforce that isolation, the planner inserts an **`Eager`** operator—which pulls **100% of upstream rows into memory** before allowing the downstream write operator to start. On 500 rows, `Eager` is invisible; on 5 million rows, it causes massive JVM heap pressure and OOM crashes. We eliminate `Eager` by splitting the read and write into separate queries, or by batching with `CALL { ... } IN TRANSACTIONS`."

</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Eliminate `NodeByLabelScan` on Case-Insensitive Author Search**
>
> **Input Graph & Query:**
> ```cypher
> CREATE CONSTRAINT author_oid IF NOT EXISTS FOR (a:Author) REQUIRE a.openalex_id IS UNIQUE;
> CREATE INDEX author_name IF NOT EXISTS FOR (a:Author) ON (a.name);
> CREATE (:Author {openalex_id: 'A1', name: 'Ada Lovelace'});
>
> EXPLAIN MATCH (a:Author) WHERE toLower(a.name) = 'ada lovelace' RETURN a;
> ```
>
> **Task:** Explain why `EXPLAIN` still shows `NodeByLabelScan`, add a pre-normalized property + index, and verify `NodeIndexSeek` with `PROFILE`.
>
> **Expected Output:**
> ```text
> Before: NodeByLabelScan@neo4j -> Filter (scans all :Author nodes)
> After:  NodeIndexSeek@neo4j (dbHits=2, rows=1)
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```cypher
> CREATE INDEX author_name_lower IF NOT EXISTS FOR (a:Author) ON (a.name_lower);
> MATCH (a:Author {openalex_id: 'A1'}) SET a.name_lower = toLower(a.name);
> PROFILE MATCH (a:Author) WHERE a.name_lower = 'ada lovelace' RETURN a;
> ```
>
> **Why it works:** A range index stores raw `a.name` values, so wrapping `a.name` in `toLower(...)` makes the predicate opaque to the index. Storing and indexing `a.name_lower` lets the planner jump directly via `NodeIndexSeek` in $O(\log N)$ time.
>
> </details>

> [!exercise]
> **Lab 2: Fix `CartesianProduct` Between Disconnected Patterns**
>
> **Input Query:**
> ```cypher
> EXPLAIN
> MATCH (a:Author), (w:Work)
> WHERE a.openalex_id = 'A1' AND w.publication_year = 2025
>   AND (a)-[:AUTHORED]->(w)
> RETURN a.name, w.title;
> ```
>
> **Task:** Rewrite the query so the planner uses `NodeUniqueIndexSeek` on `a` followed by `Expand(All)` instead of `CartesianProduct`, and confirm with `PROFILE`.
>
> **Expected Output:**
> ```text
> Plan leaf: NodeUniqueIndexSeek (a:Author) -> Expand(All) (a)-[:AUTHORED]->(w) -> Filter (w.publication_year = 2025)
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```cypher
> PROFILE
> MATCH (a:Author {openalex_id: 'A1'})-[:AUTHORED]->(w:Work)
> WHERE w.publication_year = 2025
> RETURN a.name, w.title;
> ```
>
> **Why it works:** Comma-separated `MATCH (a:Author), (w:Work)` invites the planner to consider a `CartesianProduct` ($N \times M$) when `w` has a separate filter. Writing a single connected pattern anchors the plan on the unique `Author` lookup and traverses only `a`'s authored works.
>
> </details>

---

### Spot the Bug Challenge

Why is this `PROFILE` check dangerous in production, and what second performance bug hides inside the query?

```cypher
PROFILE
MATCH (w:Work)
WHERE toLower(w.title) CONTAINS 'graph'
CREATE (log:AuditLog {work_id: w.openalex_id, ts: timestamp()})
RETURN count(log);
```

<details>
<summary>Show Bug Analysis & Fix</summary>

1. **Production Mutation Bug (`PROFILE` executes writes!):** Unlike `EXPLAIN`, `PROFILE` *actually runs* the query and commits all `:AuditLog` nodes to the database. Always use `EXPLAIN` for dry-running write plans.
2. **Plan Bugs (`NodeByLabelScan` + `Eager`):** `toLower(w.title) CONTAINS 'graph'` forces a full `NodeByLabelScan` over every `:Work` node, and matching `:Work` while creating nodes in the same query can force an `Eager` operator if read/write labels overlap or pipeline state must be isolated.

**Fixed Approach:**
```cypher
// 1. Create a Full-Text Index for substring/token search
CREATE FULLTEXT INDEX work_title_ft IF NOT EXISTS FOR (w:Work) ON EACH [w.title];

// 2. Dry-run with EXPLAIN (never PROFILE) on writes, and batch with IN TRANSACTIONS
EXPLAIN
CALL db.index.fulltext.queryNodes('work_title_ft', 'graph') YIELD node AS w
CALL {
  WITH w
  CREATE (:AuditLog {work_id: w.openalex_id, ts: timestamp()})
} IN TRANSACTIONS OF 500 ROWS;
```

</details>

---

### What Breaks at 10x Scale? & Trace

At **10x scale** (**1.5M `:Author` nodes** -> **15M `:Author` nodes**), a `NodeByLabelScan` caused by `WHERE toLower(a.name) = 'ada'` does not degrade gracefully—`DbHits` scales linearly with total label cardinality.

```mermaid
flowchart TD
  Q["Query: toLower(a.name) = 'ada'"] -->|"1.5M Authors"| SCAN1["NodeByLabelScan: ~3.0M DbHits (~6.4s)"]
  Q -->|"15M Authors (10x)"| SCAN2["NodeByLabelScan: ~30.0M DbHits (Timeout / CPU 100%)"]
  FIX["Fix: Indexed a.name_lower"] -->|"15M Authors (10x)"| SEEK["NodeIndexSeek: ~14 DbHits (<4ms)"]
```

- **1x (1.5M authors):** `NodeByLabelScan` = ~3,000,000 `DbHits` (label check + `name` property read per node); `NodeIndexSeek` = ~12 `DbHits`.
- **10x (15M authors):** `NodeByLabelScan` = ~30,000,000 `DbHits` (queries time out); `NodeIndexSeek` = ~14 `DbHits` ($O(\log N)$ B-tree depth grows by only ~3–4 tree levels).

---

### When to Use vs. When NOT to Use

| Scenario | Use `EXPLAIN` or `PROFILE`? | Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| **Inspecting a `DELETE`, `MERGE`, or `SET` query** | **`EXPLAIN`** only | Never run `PROFILE` on live writes—it commits mutations |
| **Measuring actual `DbHits` & `Rows` on a read** | **`PROFILE`** | Never trust `EXPLAIN` estimated rows alone on skewed hub nodes |
| **CI regression test for critical endpoints** | **`PROFILE`** via `summary.profile` | Don't ship without asserting `NodeUniqueIndexSeek` / no `NodeByLabelScan` |
| **Case-insensitive `CONTAINS` search** | **Full-Text Index** + `PROFILE` | Don't wrap `WHERE toLower(x.prop)` on a range index |

---

### Explain Out Loud in 60s (Active Recall)

1. **What is the difference between `EXPLAIN` and `PROFILE`, and when is `PROFILE` unsafe?**
   <details>
   <summary>Model Answer</summary>
   `EXPLAIN` compiles the query and returns the estimated operator tree without executing it, making it safe for `CREATE`, `MERGE`, and `DELETE`. `PROFILE` actually executes the query and records exact `Rows` and `DbHits` per operator—so running `PROFILE` on a write statement mutates production data unless wrapped in a rolled-back transaction.
   </details>

2. **Why does Neo4j insert an `Eager` operator, and how do you eliminate it?**
   <details>
   <summary>Model Answer</summary>
   Neo4j inserts `Eager` to guarantee snapshot isolation so a query cannot read its own mid-query writes in a feedback loop. `Eager` buffers 100% of upstream rows in JVM heap before downstream writes begin, risking OOM on millions of rows. You eliminate it by separating reads and writes into distinct queries or batching with `CALL { ... } IN TRANSACTIONS`.
   </details>

3. **How do you read a Neo4j execution plan tree, and what are the top three red-flag operators?**
   <details>
   <summary>Model Answer</summary>
   Read execution plans bottom-up from the leaf operators to `ProduceResults`. The top three red flags are `NodeByLabelScan` (missing index or function-wrapped property), `CartesianProduct` (disconnected `MATCH` patterns multiplying rows), and `Eager` (full in-memory materialization).
   </details>

---

## Interview questions

> [!interview]
> **You run `EXPLAIN` on a bulk update query and see an `Eager` operator in the middle of the plan. Why did Neo4j insert it, and why is it risky at scale?**  
> Neo4j prevents a query from reading its own mid-query writes in a feedback loop. To enforce snapshot isolation, the planner inserts `Eager`, which buffers **100% of upstream rows in JVM heap** before allowing downstream writes. On millions of rows this causes OOM crashes; fix it by splitting reads and writes into separate queries or batching with `CALL { ... } IN TRANSACTIONS`.

> [!interview]
> **Why does `WHERE toLower(a.name) = 'ada'` cause a `NodeByLabelScan` even when a range index exists on `a.name`?**  
> Wrapping an indexed property in a function prevents the planner from seeking directly into the B-tree/range index because the index stores raw `a.name` values, not transformed strings. Store a pre-lowercased `a.name_lower` property with its own index, or use a Full-Text Index.

> [!interview]
> **How do you prevent performance regressions from accidentally dropped indexes in a Python/Neo4j CI pipeline?**  
> Execute critical read queries with `PROFILE` in integration tests and traverse `summary.profile` recursively to assert that `NodeUniqueIndexSeek` or `NodeIndexSeek` is present and `NodeByLabelScan` is absent.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Query Tuning (`EXPLAIN` & `PROFILE`) Quiz](/practice/quizzes/kg-query-tuning-explain-and-profile/).

1. Which keyword shows the execution plan **without** executing the query?
   - A) `EXPLAIN`
   - B) `PROFILE`
   - C) `ANALYZE`
   - D) `TRACE`
2. What does **`NodeUniqueIndexSeek`** indicate?
   - A) Fast $O(\log N)$ lookup using a uniqueness constraint index
   - B) Full database scan
   - C) Cartesian product
   - D) Memory leak
3. Why does `WHERE toLower(a.name) = 'ada'` defeat a standard range index on `a.name`?
   - A) Applying a function to the indexed property prevents direct index seek
   - B) Cypher forbids `toLower`
   - C) Range indexes only work on ints
   - D) Bolt strips lowercase
4. What does an **`Eager`** operator do?
   - A) Materializes all intermediate rows in memory before proceeding, risking OOM on huge updates
   - B) Speeds up `LIMIT 1`
   - C) Deletes indexes
   - D) Connects to Fuseki
5. What is **`DbHits`**?
   - A) Count of storage-engine read/write operations performed by an operator
   - B) Network HTTP status code
   - C) Total nodes in DB
   - D) Number of Python threads

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

---

> [!cheatsheet] Query Tuning (`EXPLAIN` & `PROFILE`) — Master Cheat Sheet
> ### 1. Plan Inspection Tools
> - **`EXPLAIN`:** Dry-run estimated operator tree; zero execution; safe for writes.
> - **`PROFILE`:** Executes query; reports actual `Rows` and `DbHits` per operator.
> - **Reading Order:** Bottom-up from leaf seeks (`NodeUniqueIndexSeek`) to `ProduceResults`.
>
> ### 2. Plan Red Flags & Fixes
> - **`NodeByLabelScan`:** Add `UNIQUE` constraint or `INDEX`, and remove `toLower()` wrappers.
> - **`CartesianProduct`:** Connect comma-separated `MATCH (a), (b)` patterns or filter early.
> - **`Eager`:** Split read and write stages or batch with `CALL { ... } IN TRANSACTIONS`.
>
> ### 3. Tuning Checklist
> - [ ] Run `EXPLAIN` before executing any new bulk write or `DELETE`
> - [ ] Confirm `NodeUniqueIndexSeek` / `NodeIndexSeek` at all entry-point leaves
> - [ ] Keep `LIMIT` close to `ORDER BY` so Neo4j uses the `Top` operator
> - [ ] Assert `summary.profile` in CI tests for latency-critical endpoints

---

## Guided Project Update
- **Added:** `PROFILE` verification snippet confirming `NodeUniqueIndexSeek` on `Work.openalex_id`.

---

## Summary
1. Use `EXPLAIN` (dry-run) and `PROFILE` (actual `DbHits` + rows).
2. Aim for `NodeUniqueIndexSeek` / `NodeIndexSeek` on entry points—avoid `NodeByLabelScan`.
3. Watch for `CartesianProduct` and `Eager` in heavy write/read queries.
4. Never wrap indexed properties in functions like `toLower()` inside `WHERE`.

---

## Glossary
- **`EXPLAIN` / `PROFILE`:** Cypher query prefixes that inspect the planned vs. actual execution operator tree and `DbHits`.
- **`DbHits`:** A unit of work representing a single storage-engine read or write operation in Neo4j.
- **`Eager` Operator:** A query plan operator that buffers all intermediate rows in memory before passing any to the next stage.

---

## Next Lesson
In [Lesson 3.10: ISO GQL (`ISO/IEC 39075:2024`) and Its Relationship to Cypher](../10-iso-gql-and-cypher/README.md), you will see how Cypher evolved into the international ISO Graph Query Language standard.

---

## Further Reading
- [Neo4j Cypher Manual: Execution Plans & Tuning](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation
