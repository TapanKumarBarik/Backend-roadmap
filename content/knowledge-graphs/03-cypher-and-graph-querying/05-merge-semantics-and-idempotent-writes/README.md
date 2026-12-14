# 3.5 · `MERGE` Semantics, `ON CREATE` / `ON MATCH`, and Idempotent Writes

<!-- hero: hld -->
**Track 03: Cypher & Graph Querying · Lesson 5 of 11** · Prerequisites: [Lesson 2.3: Constraints & Indexes](../../02-property-graphs-and-neo4j/03-neo4j-constraints-indexes-identity/README.md), [Lesson 3.1: Cypher Fundamentals](../01-cypher-fundamentals-match-where-return/README.md) · Estimated Reading Time: 22 minutes · Target Audience: Graph engineers building retry-safe, idempotent ingestion pipelines.

> [!sixty]
> 1. **Put only the immutable unique key inside `MERGE { ... }`.** Including mutable fields like `cited_by_count` inside `MERGE` causes `ConstraintValidationFailed` crashes when those values change.
> 2. **Never `MERGE` a full `(a)-[:R]->(b)` pattern when `a` and `b` may already exist.** If `:R` is missing, `MERGE` treats the whole pattern as missing and tries to create duplicate `a` and `b` nodes.
> 3. **Always `MERGE` nodes separately, then `MERGE` the relationship.** Bind `a` and `b` by their unique IDs first, then `MERGE (a)-[:AUTHORED]->(w)`.
> 4. **Use `ON CREATE SET` and `ON MATCH SET` for conditional updates.** Set `created_at` only on first creation and update `updated_at` or mutable counters on match.
> 5. **Back every `MERGE` key with an `IS UNIQUE` constraint.** Without a uniqueness constraint, concurrent threads both miss and create duplicate nodes under race conditions.

Data pipelines crash halfway through. When you re-run your loader, `CREATE` blindly inserts duplicate nodes and relationships—corrupting every citation count in your Knowledge Graph.

**`MERGE`** makes your ingestion **idempotent** (*running the script 10 times produces the exact same graph as running it once*). However, `MERGE` has one notorious trap that trips up almost every beginner: **the full-pattern `MERGE` pitfall**.

---

## Roadmap

Retry-safe ingestion requires combining `MERGE` semantics with uniqueness constraints and separated node/edge clauses.

After this lesson you will be able to:
- Write idempotent ingestion queries using `MERGE` without creating duplicate nodes.
- Use `ON CREATE SET` and `ON MATCH SET` cleanly for audit timestamps and mutable properties.
- Avoid the classic `MERGE` full-pattern pitfall and mutable-key constraint errors.

> [!key]
> `MERGE` each node individually on its immutable, `IS UNIQUE`-backed key, update mutable attributes with `ON CREATE SET` / `ON MATCH SET`, and then `MERGE` relationships between bound variables.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The 3x Duplicate Author Crisis
An ingestion job loading 500,000 OpenAlex papers crashed at record 320,000 due to a transient network blip. Because the loader used `CREATE (a:Author ...)` without uniqueness constraints, the engineer simply restarted the script from record 0. The next morning, every paper in the first 320,000 rows had **two identical `:Author` nodes** and **two `:Work` nodes**, inflating `count(w)` by 2x!

When they switched to `MERGE (a:Author {openalex_id: $aid})-[:AUTHORED]->(w:Work {openalex_id: $wid})` *with* uniqueness constraints, a new bug appeared: `ConstraintValidationFailed` crashes whenever `a` and `w` already existed from another paper without that specific `:AUTHORED` edge!

Adopting **key-only `MERGE` per node + separate edge `MERGE`**, backed by `UNIQUE` constraints, made every retry 100% idempotent.

| Aspect | Old Way (`CREATE` or Full-Pattern `MERGE`) | New Way (Key-Only Node `MERGE` + Edge `MERGE`) |
| :--- | :--- | :--- |
| **Pipeline retry after crash** | `CREATE` duplicates nodes & corrupts counts | `MERGE` matches existing nodes; `nodes_created = 0` on retry |
| **Full pattern `(a)-[:R]->(b)`** | Fails or duplicates `a` & `b` when only `:R` is missing | `MERGE (a)` then `MERGE (b)` then `MERGE (a)-[:R]->(b)` |
| **Mutable fields (`cited_by_count`)** | Put inside `MERGE { ... }` -> constraint crash when count changes | Put **only** immutable ID in `MERGE { ... }`; update mutable fields in `ON MATCH SET` |
| **Auditability** | No way to tell when a node was first seen vs. last refreshed | `ON CREATE SET w.created_at = datetime()` / `ON MATCH SET w.updated_at = datetime()` |

---

## Real-World Analogy & First-Principles Mental Model

Think of `MERGE` like **checking into a hotel with a reservation**:
- **`MERGE (w:Work {openalex_id: $oid})`** checks the front desk for your **passport number (`openalex_id`)**—not your current haircut or suitcase count (`cited_by_count`).
- If you aren't in the system yet, they create your profile (`ON CREATE SET`). If you already stayed before, they pull up your existing profile and update your last-visit date (`ON MATCH SET`).
- **The Full-Pattern Trap** is like asking the hotel: *"Find me a room where Alice AND Bob AND their specific Tuesday dinner reservation all already exist together—and if the dinner reservation is missing, build a brand-new Alice and a brand-new Bob!"* Obviously you look up Alice first, look up Bob second, and *then* merge their dinner reservation.

> [!model]
> Think of `MERGE (w:Work {openalex_id: $oid})` as a **hotel front-desk lookup by passport number**: it matches your immutable ID, creates a profile only if missing (`ON CREATE SET`), and updates your latest stay details (`ON MATCH SET`).

> [!pitfall]
> **Putting mutable properties inside `MERGE { ... }`.** Writing `MERGE (w:Work {openalex_id: $oid, cited_by_count: $cites})` fails with a uniqueness constraint error as soon as `cited_by_count` changes from `10` to `12`. Keep only the immutable key in `MERGE { ... }`.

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

#### Safe Pattern (Nodes First, Then Edge)

```mermaid
flowchart TD
  S1["MERGE (a:Author {id})"] --> S2["MERGE (w:Work {id})"]
  S2 --> S3["MERGE (a)-[:AUTHORED]->(w)"]
```

#### Trap (Full-Pattern MERGE)

```mermaid
flowchart TD
  T1["MERGE (a {id})-[:AUTHORED]->(w {id})"] -->|"Edge missing"| T2["Tries to create duplicate a & w!"]
```

*Caption: Merging endpoints individually before merging the relationship prevents duplicate-node creation and constraint errors.*

---

## Step-by-Step Walkthrough: Safe `ON CREATE` / `ON MATCH` Ingestion in Python

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m3_merge_idempotent.py` to verify idempotency across two consecutive runs—observing `nodes_created=1` on Run 1 and `nodes_created=0` on Run 2 while `cited_by_count` updates cleanly:

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])

UPSERT_WORK = """
MERGE (w:Work {openalex_id: $oid})
ON CREATE SET w.title = $title,
              w.cited_by_count = $cites,
              w.created_at = datetime()
ON MATCH SET  w.cited_by_count = $cites,
              w.updated_at = datetime()
RETURN w.openalex_id AS id, w.cited_by_count AS cites
"""

LINK_AUTHOR_WORK = """
MERGE (a:Author {openalex_id: $aid})
  ON CREATE SET a.name = $author_name
MERGE (w:Work {openalex_id: $oid})
MERGE (a)-[r:AUTHORED]->(w)
  ON CREATE SET r.position = $position
RETURN a.openalex_id AS aid, w.openalex_id AS oid
"""


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        for run, cites in ((1, 10), (2, 12)):
            recs, summary, _ = driver.execute_query(
                UPSERT_WORK,
                oid="W_35_DEMO",
                title="Idempotent Merge Demo",
                cites=cites,
                database_="neo4j",
            )
            print(
                f"Run {run} -> nodes_created={summary.counters.nodes_created}, "
                f"cites={recs[0]['cites']}"
            )

        _, rel_summary, _ = driver.execute_query(
            LINK_AUTHOR_WORK,
            aid="A_35_DEMO",
            author_name="Ada Lovelace",
            oid="W_35_DEMO",
            position=1,
            database_="neo4j",
        )
        print(f"Edge link -> rels_created={rel_summary.counters.relationships_created}")

        driver.execute_query(
            "MATCH (n) WHERE n.openalex_id IN ['W_35_DEMO', 'A_35_DEMO'] DETACH DELETE n",
            database_="neo4j",
        )


if __name__ == "__main__":
    main()
```

**Expected Output:**
```text
Run 1 -> nodes_created=1, cites=10
Run 2 -> nodes_created=0, cites=12
Edge link -> rels_created=1
```

<!-- play: kg-merge-idempotency -->

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Mutable properties inside `MERGE { ... }`** | `ConstraintValidationFailed` when `cited_by_count` changes from `5` to `6` | Put **only** the immutable key (`openalex_id`) in `MERGE { ... }`; use `SET` / `ON MATCH SET` |
| **Full-pattern `MERGE (a)-[:R]->(b)`** | Tries to recreate existing `a` and `b` when only `:R` is missing | `MERGE (a)` and `MERGE (b)` separately first, then `MERGE (a)-[:R]->(b)` |
| **`MERGE` without a `UNIQUE` constraint** | Concurrent threads both miss and create duplicate nodes (race condition) | Always pair `MERGE (n:Label {id})` with `CREATE CONSTRAINT ... IS UNIQUE` |
| **`MERGE` with `null` key** | `Cannot merge the following node because of null property value` error | Filter out `null` IDs in Python or `WHERE row.id IS NOT NULL` before `MERGE` |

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

---

> [!cheatsheet] `MERGE` Semantics & Idempotent Writes — Master Cheat Sheet
> ### 1. Safe `MERGE` Pattern
> - **Nodes First:** `MERGE (a:Author {openalex_id: $aid})` and `MERGE (w:Work {openalex_id: $wid})`.
> - **Edges Second:** `MERGE (a)-[:AUTHORED]->(w)`.
> - **Conditional Updates:** `ON CREATE SET` for initial creation; `ON MATCH SET` for refreshes.
>
> ### 2. Guardrails
> - **Key-Only `MERGE`:** Never put mutable properties inside `MERGE { ... }`.
> - **Concurrency Lock:** Every `MERGE` key requires an `IS UNIQUE` constraint.
> - **Null Guard:** Filter `WHERE row.id IS NOT NULL` before `MERGE`.
>
> ### 3. Idempotency Checklist
> - [ ] All `MERGE` node clauses specify only the immutable unique ID
> - [ ] Relationships are merged in a separate `MERGE` after their endpoint nodes
> - [ ] Re-running the loader yields `nodes_created = 0` and `relationships_created = 0`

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

---

> [!cheatsheet] `MERGE` Semantics & Idempotent Writes — Master Cheat Sheet
> ### 1. Safe `MERGE` Pattern
> - **Nodes First:** `MERGE (a:Author {openalex_id: $aid})` and `MERGE (w:Work {openalex_id: $wid})`.
> - **Edges Second:** `MERGE (a)-[:AUTHORED]->(w)`.
> - **Conditional Updates:** `ON CREATE SET` for initial creation; `ON MATCH SET` for refreshes.
>
> ### 2. Guardrails
> - **Key-Only `MERGE`:** Never put mutable properties inside `MERGE { ... }`.
> - **Concurrency Lock:** Every `MERGE` key requires an `IS UNIQUE` constraint.
> - **Null Guard:** Filter `WHERE row.id IS NOT NULL` before `MERGE`.
>
> ### 3. Idempotency Checklist
> - [ ] All `MERGE` node clauses specify only the immutable unique ID
> - [ ] Relationships are merged in a separate `MERGE` after their endpoint nodes
> - [ ] Re-running the loader yields `nodes_created = 0` and `relationships_created = 0`

### Hard: Idempotent Re-Run Test in Python
Write a Python test running the `MERGE` loader twice on the same payload and asserting node count stays `1`.

<details>
<summary>Show Solution</summary>

```python
_, s1, _ = driver.execute_query(UPSERT_WORK, oid="W_TEST", title="Test", cites=1, database_="neo4j")
_, s2, _ = driver.execute_query(UPSERT_WORK, oid="W_TEST", title="Test", cites=2, database_="neo4j")
assert s1.counters.nodes_created == 1
assert s2.counters.nodes_created == 0
```

</details>

---

> [!cheatsheet] `MERGE` Semantics & Idempotent Writes — Master Cheat Sheet
> ### 1. Safe `MERGE` Pattern
> - **Nodes First:** `MERGE (a:Author {openalex_id: $aid})` and `MERGE (w:Work {openalex_id: $wid})`.
> - **Edges Second:** `MERGE (a)-[:AUTHORED]->(w)`.
> - **Conditional Updates:** `ON CREATE SET` for initial creation; `ON MATCH SET` for refreshes.
>
> ### 2. Guardrails
> - **Key-Only `MERGE`:** Never put mutable properties inside `MERGE { ... }`.
> - **Concurrency Lock:** Every `MERGE` key requires an `IS UNIQUE` constraint.
> - **Null Guard:** Filter `WHERE row.id IS NOT NULL` before `MERGE`.
>
> ### 3. Idempotency Checklist
> - [ ] All `MERGE` node clauses specify only the immutable unique ID
> - [ ] Relationships are merged in a separate `MERGE` after their endpoint nodes
> - [ ] Re-running the loader yields `nodes_created = 0` and `relationships_created = 0`

### Architecture: 2-Minute Interview Answer
*Prompt:* "We already have `MERGE (w:Work {openalex_id: $id})` in our ingestion pipeline, yet we still ended up with two duplicate `:Work` nodes under high concurrency. How is that possible?"

<details>
<summary>Show Solution</summary>

"`MERGE` without a **`UNIQUE` constraint** does not acquire a lock on a non-existent key before checking! If two parallel worker threads both run `MERGE (w:Work {openalex_id: 'W123'})` at the exact same millisecond before `'W123'` exists, both threads see 'not found' and both create a `:Work` node. Adding `CREATE CONSTRAINT work_id_unique IF NOT EXISTS FOR (w:Work) REQUIRE w.openalex_id IS UNIQUE` forces Neo4j to take an index-backed lock during `MERGE`—guaranteeing that only one thread creates the node while the second thread waits and then matches it."

</details>

---

> [!cheatsheet] `MERGE` Semantics & Idempotent Writes — Master Cheat Sheet
> ### 1. Safe `MERGE` Pattern
> - **Nodes First:** `MERGE (a:Author {openalex_id: $aid})` and `MERGE (w:Work {openalex_id: $wid})`.
> - **Edges Second:** `MERGE (a)-[:AUTHORED]->(w)`.
> - **Conditional Updates:** `ON CREATE SET` for initial creation; `ON MATCH SET` for refreshes.
>
> ### 2. Guardrails
> - **Key-Only `MERGE`:** Never put mutable properties inside `MERGE { ... }`.
> - **Concurrency Lock:** Every `MERGE` key requires an `IS UNIQUE` constraint.
> - **Null Guard:** Filter `WHERE row.id IS NOT NULL` before `MERGE`.
>
> ### 3. Idempotency Checklist
> - [ ] All `MERGE` node clauses specify only the immutable unique ID
> - [ ] Relationships are merged in a separate `MERGE` after their endpoint nodes
> - [ ] Re-running the loader yields `nodes_created = 0` and `relationships_created = 0`

---

## Practice Labs & Active Recall

### Guided Labs

> [!exercise] **Lab 1: Idempotent Node + Edge `MERGE` with `ON CREATE` / `ON MATCH`**
> Write a Cypher statement that merges `:Author {openalex_id: $aid}` and `:Work {openalex_id: $wid}` separately, sets `w.created_at = timestamp()` only on creation and `w.updated_at = timestamp()` on match, and then merges `(a)-[:AUTHORED {position: $pos}]->(w)` safely. Re-running with the same parameters must create 0 new nodes or relationships.
>
> **Expected Output:**
> ```text
> Run 1: nodes_created = 2, relationships_created = 1
> Run 2: nodes_created = 0, relationships_created = 0
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```cypher
MERGE (a:Author {openalex_id: $aid})
ON CREATE SET a.display_name = $author_name, a.created_at = timestamp()
ON MATCH SET a.display_name = $author_name, a.updated_at = timestamp()

MERGE (w:Work {openalex_id: $wid})
ON CREATE SET w.title = $title, w.created_at = timestamp()
ON MATCH SET w.title = $title, w.updated_at = timestamp()

MERGE (a)-[r:AUTHORED]->(w)
ON CREATE SET r.position = $pos
ON MATCH SET r.position = $pos;
```

**Why it works:** Putting only the immutable unique key (`openalex_id`) inside `MERGE { ... }` ensures `MERGE` always finds the existing node even when `title` or `position` changes. Merging `a` and `w` before `(a)-[r:AUTHORED]->(w)` prevents the full-pattern trap.

</details>

> [!exercise] **Lab 2: Null-Safe Batch `MERGE` Guard in Python**
> Given a batch `rows = [{"aid": "A_1", "wid": "W_1"}, {"aid": None, "wid": "W_2"}]`, write a parameterized `UNWIND` query via `driver.execute_query` that skips rows with `NULL` keys instead of raising `SemanticError: Cannot merge the following node because of null property value`.
>
> **Expected Output:**
> ```text
> merged_edges: 1
> ```

<details>
<summary>Show Solution & Why It Works</summary>

```python
rows = [{"aid": "A_1", "wid": "W_1"}, {"aid": None, "wid": "W_2"}]
records, summary, _ = driver.execute_query(
    """
    UNWIND $rows AS row
    WITH row WHERE row.aid IS NOT NULL AND row.wid IS NOT NULL
    MERGE (a:Author {openalex_id: row.aid})
    MERGE (w:Work {openalex_id: row.wid})
    MERGE (a)-[:AUTHORED]->(w)
    RETURN count(*) AS merged_edges
    """,
    rows=rows,
    database_="neo4j",
)
print(f"merged_edges: {records[0]['merged_edges']}")
```

**Why it works:** Neo4j forbids `MERGE` on a `null` key property. Filtering `WHERE row.aid IS NOT NULL AND row.wid IS NOT NULL` right after `UNWIND` drops malformed records before `MERGE` executes.

</details>

### Spot the Bug Challenge

An ingestion script ran this Cypher on every retry and crashed with `ConstraintValidationFailed` on the second run:

```cypher
MERGE (w:Work {openalex_id: $wid, cited_by_count: $cites})
MERGE (a:Author {openalex_id: $aid})
MERGE (a)-[:AUTHORED]->(w);
```

And a second script for an edge wrote:

```cypher
MERGE (a:Author {openalex_id: $aid})-[:AUTHORED]->(w:Work {openalex_id: $wid});
```

Why do **both** scripts fail or create duplicates?

<details>
<summary>Show Bug Diagnosis & Fix</summary>

1. **Mutable property `cited_by_count` inside `MERGE`:** When `cited_by_count` updates from `10` to `11`, `MERGE (w:Work {openalex_id: $wid, cited_by_count: 11})` fails to match the existing node (which has `10`), tries to create a *new* `:Work` with the same `openalex_id`, and crashes on the `UNIQUE` constraint (or creates a duplicate if no constraint exists!).
2. **Full-pattern `MERGE (a)-[:AUTHORED]->(w)`:** If `a` and `w` already exist in the graph without `:AUTHORED`, `MERGE` treats the *entire pattern* as missing and attempts to create brand-new `a` and `w` nodes!
3. **Fix:** Put only the immutable key in `MERGE`, update mutable fields in `ON CREATE SET` / `ON MATCH SET`, and `MERGE` nodes separately before the relationship.

```cypher
MERGE (w:Work {openalex_id: $wid})
SET w.cited_by_count = $cites
MERGE (a:Author {openalex_id: $aid})
MERGE (a)-[:AUTHORED]->(w);
```

</details>

### What Breaks at 10x Scale? & Execution Trace

When **16 concurrent worker threads** run `MERGE` on overlapping `:Author` or `:Topic` nodes at **10M+ edges**:
- **Without `UNIQUE` constraints:** Concurrent `MERGE` calls race past `NodeByLabelScan` (**~10M DB hits/row**) and create **thousands of duplicate nodes**.
- **With `UNIQUE` constraints + unsorted batches:** Two workers merging `(A1, W1)` and `(W1, A1)` or overlapping `:Topic` hubs in different orders contend on **index/node write locks**, causing `TransientError: DeadlockDetected`. Sorting batch keys (`ORDER BY` / deterministic ID order) and batching 1k–5k rows per transaction eliminates lock-order deadlocks and keeps `NodeUniqueIndexSeek` at **~2 DB hits/node**.

### When to Use vs. When NOT to Use

| Write Clause | When to Use | When NOT to Use (Anti-Pattern) |
|---|---|---|
| **`MERGE (n:Label {key: $id})`** | Idempotent upserts on a unique natural key backed by `IS UNIQUE` | Putting mutable attributes (`title`, `cited_by_count`) inside `{ ... }` |
| **Separate node `MERGE` then edge `MERGE`** | Connecting entities that may already exist independently | Single-clause `MERGE (a)-[:R]->(b)` when `a` or `b` already exist |
| **`CREATE` (instead of `MERGE`)** | Initial bulk load into an empty DB with guaranteed-unique pre-deduped data | Retryable incremental ETL pipelines (causes duplicate nodes on retry) |

### Explain Out Loud in 60s (Active Recall)

1. **Why does putting a mutable property like `cited_by_count` inside `MERGE` break idempotency?**
<details>
<summary>Show Model Answer</summary>

`MERGE` performs a get-or-create on the *exact* combination of label and properties inside `{ ... }`. If `cited_by_count` changes, the pattern no longer matches the existing node, so `MERGE` tries to create a second node with the same `openalex_id`—either violating the `UNIQUE` constraint or silently creating duplicates.

</details>

2. **Explain the "Full-Pattern `MERGE` Trap" with `(a)-[:AUTHORED]->(w)`.**
<details>
<summary>Show Model Answer</summary>

`MERGE` is all-or-nothing for the pattern in a single clause. If `a` and `w` already exist separately in the graph, `(a)-[:AUTHORED]->(w)` does not exist as a whole, so `MERGE` tries to create *new* `a` and `w` nodes along with the edge. Always `MERGE` `a` and `w` individually first, then `MERGE (a)-[:AUTHORED]->(w)`.

</details>

3. **How do `ON CREATE SET` and `ON MATCH SET` differ?**
<details>
<summary>Show Model Answer</summary>

`ON CREATE SET` executes only when `MERGE` actually inserts a new node or relationship (ideal for `created_at` or initial defaults). `ON MATCH SET` executes only when the pattern already existed (ideal for `updated_at` or incrementing counters). A plain `SET` after `MERGE` runs in both cases.

</details>

---

## Interview questions

> [!interview]
> **Why does `MERGE (a:Author {id: $aid})-[:AUTHORED]->(w:Work {id: $wid})` fail or create duplicates when `a` and `w` already exist?**  
> `MERGE` treats the entire pattern as an atomic unit. If `a` and `w` exist without `:AUTHORED`, `MERGE` sees the full pattern as missing and attempts to create new `a` and `w` nodes—either creating duplicates or throwing a `ConstraintError`. Always `MERGE (a)` and `MERGE (w)` separately first.

> [!interview]
> **How can `MERGE (w:Work {openalex_id: $id})` still produce duplicate nodes under concurrent writes?**  
> Without an `IS UNIQUE` constraint on `Work.openalex_id`, Neo4j does not acquire an index lock on a non-existent key. Two concurrent threads can both check, see no match, and both insert a duplicate `:Work`.

> [!interview]
> **Why should mutable attributes like `cited_by_count` never appear inside `MERGE { ... }`?**  
> If `cited_by_count` changes on a later run, `MERGE` won't match the existing node and will try to insert a new node with the same `openalex_id`, triggering a uniqueness constraint violation. Update mutable fields in `SET` or `ON MATCH SET`.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question MERGE Semantics & Idempotent Writes Quiz](/practice/quizzes/kg-merge-semantics/).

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

> [!cheatsheet] `MERGE` Semantics & Idempotent Writes — Master Cheat Sheet
> ### 1. Safe `MERGE` Pattern
> - **Nodes First:** `MERGE (a:Author {openalex_id: $aid})` and `MERGE (w:Work {openalex_id: $wid})`.
> - **Edges Second:** `MERGE (a)-[:AUTHORED]->(w)`.
> - **Conditional Updates:** `ON CREATE SET` for initial creation; `ON MATCH SET` for refreshes.
>
> ### 2. Guardrails
> - **Key-Only `MERGE`:** Never put mutable properties inside `MERGE { ... }`.
> - **Concurrency Lock:** Every `MERGE` key requires an `IS UNIQUE` constraint.
> - **Null Guard:** Filter `WHERE row.id IS NOT NULL` before `MERGE`.
>
> ### 3. Idempotency Checklist
> - [ ] All `MERGE` node clauses specify only the immutable unique ID
> - [ ] Relationships are merged in a separate `MERGE` after their endpoint nodes
> - [ ] Re-running the loader yields `nodes_created = 0` and `relationships_created = 0`

---

## Guided Project Update
- **Added:** Strict `MERGE`-key-only + separate node/edge `MERGE` rule for all OpenAlex ingestion scripts.

---

## Summary
1. **Idempotency** makes ETL pipelines safe to retry after crashes.
2. Put **only** the unique key in `MERGE { ... }`; put other attributes in `SET` / `ON CREATE SET` / `ON MATCH SET`.
3. Never `MERGE` an entire `(a)-[:R]->(b)` pattern when `a` and `b` may already exist—`MERGE` nodes first, then the edge.
4. Always back `MERGE` keys with a `UNIQUE` constraint to prevent concurrent duplicate creation.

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
