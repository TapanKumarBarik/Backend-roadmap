# 3.11 · Module 3 Review & Cypher Querying Quiz

<!-- hero: hld -->
**Track 03: Cypher and Graph Querying · Lesson 11 of 11** · Prerequisites: Lessons `3.1` through `3.10` · Estimated Reading Time: 16 minutes · Target Audience: Backend and graph engineers consolidating Cypher read/write patterns, batch ETL, and `PROFILE` verification before Module 4.

> [!sixty]
> 1. **`MERGE` only on immutable natural keys.** Putting mutable properties like `title` inside `MERGE (w:Work {openalex_id: $oid, title: $t})` causes constraint collisions or duplicate nodes; set mutable fields via `ON CREATE SET` / `ON MATCH SET`.
> 2. **Prevent `OPTIONAL MATCH` row multiplication with `COUNT { ... }` or `WITH`.** Chaining multiple `OPTIONAL MATCH` clauses before `count()` inflates counts via Cartesian cross-products; use inline `COUNT { (w)<-[:CITES]-(:Work) }` or `CALL { ... }`.
> 3. **Always bound variable-length paths.** Unbounded `[:CITES*]` can exhaust memory on cyclic citation graphs; bound hops (`[:CITES*1..4]` / `->{1,4}`) or use `shortestPath(...)`.
> 4. **Batch live ETL with `UNWIND $rows AS row` (200–1,000 rows/tx).** Single-row transactions pay huge Bolt latency, while 1M-row transactions risk JVM heap OOM.
> 5. **Verify `NodeUniqueIndexSeek` via `PROFILE` in Python.** Assert `summary.profile` in `src/verify_module_3.py` so `NodeByLabelScan` never sneaks into production.

You can now ingest, query, aggregate, traverse, and performance-tune a live Neo4j Knowledge Graph from Python. Before pivoting to **W3C RDF, Turtle, JSON-LD, and SPARQL** in Module 4, lock in Module 3 with this synthesis review and automated `PROFILE` verification.

---

## Roadmap

This review consolidates every production Cypher habit from Track 03 into a repeatable `PROFILE`-driven triage loop and automated verification script.

After this lesson you will be able to:
- Audit Cypher read/write patterns for index usage, cardinality safety, and idempotent batch ingestion.
- Programmatically verify via `PROFILE` in Python (`neo4j 6.x`) that entry-point lookups use `NodeUniqueIndexSeek`.
- Diagnose and eliminate common Cypher performance traps before moving to RDF & SPARQL.

> [!key]
> Production Cypher boils down to four invariants: `MERGE` on immutable keys only, isolate optional/multi-hop cardinality with `COUNT {}` and bounded paths, batch writes in 200–1,000-row `UNWIND` or `IN TRANSACTIONS` chunks, and verify `NodeUniqueIndexSeek` with `PROFILE`.

---

## Module 3 Synthesis

```mermaid
flowchart TD
  R["Read: MATCH / OPTIONAL MATCH / WITH"] --> P["Paths: *1..4 & shortestPath"]
  P --> W["Write: MERGE + UNWIND Batches"]
  W --> T["Tune: EXPLAIN / PROFILE & APOC"]
  T --> G["Standard: ISO/IEC 39075:2024 GQL"]
```

---

## Cypher Performance & Ingestion Triage Flow

When a Cypher query slows down or an ETL script stalls, follow this `PROFILE`-driven diagnostic loop:

> [!model]
> Treat Cypher tuning as a **three-gate triage**: (1) **Entry gate** — confirm `NodeUniqueIndexSeek` instead of `NodeByLabelScan`; (2) **Cardinality gate** — prevent `OPTIONAL MATCH` / unbounded path fan-out; (3) **Transaction gate** — chunk writes into 200–1,000-row batches.

> [!pitfall]
> **Ignoring `OPTIONAL MATCH` cross-product inflation during aggregations.** Two consecutive `OPTIONAL MATCH` clauses multiply $M \times N$ rows before `count()` runs, silently over-counting citations or authorships—always aggregate across a `WITH` boundary or use `COUNT { ... }`.

```mermaid
flowchart TD
  SCAN(["1. PROFILE: NodeByLabelScan?"]) -->|"Yes"| IDX["Add Constraint<br/>or Index"]
  SCAN -->|"No"| ROWS(["2. OPTIONAL MATCH<br/>DbHits spike?"])
  ROWS -->|"Yes"| SUB["Use COUNT {}<br/>or CALL {}"]
  ROWS -->|"No"| WRITE(["3. Bulk ingest ><br/>10s / 10k rows?"])
  WRITE -->|"Yes"| BATCH["Batch UNWIND<br/>(200-1k / tx)"]
  WRITE -->|"No"| OK["Query & ETL Tuned"]
```

---

## Runnable Python Verification Script

Save and run `src/verify_module_3.py` (Python `3.12+`, `neo4j 6.x`) to verify that `src/load_neo4j_openalex.py` exists, your OpenAlex slice is loaded, and `PROFILE` confirms `NodeUniqueIndexSeek` on `Work.openalex_id`:

```python
from __future__ import annotations

import os
from pathlib import Path
from neo4j import GraphDatabase


def _collect_operators(plan: dict) -> set[str]:
    ops = {plan.get("operatorType", "").split("@")[0]}
    for child in plan.get("children", []):
        ops |= _collect_operators(child)
    return ops


def verify_module_3(root: Path) -> None:
    loader = root / "src" / "load_neo4j_openalex.py"
    if not loader.exists():
        raise FileNotFoundError(f"Missing ingestion script: {loader}")
    print(f"[OK] Found {loader}")

    uri = os.getenv("NEO4J_URI", "bolt://localhost:7687")
    user = os.getenv("NEO4J_USER", "neo4j")
    password = os.getenv("NEO4J_PASSWORD", "")
    if not password:
        raise EnvironmentError("NEO4J_PASSWORD must be set in .env or environment")

    with GraphDatabase.driver(uri, auth=(user, password)) as driver:
        driver.verify_connectivity()

        records, _, _ = driver.execute_query(
            "MATCH (w:Work) RETURN count(w) AS total, min(w.openalex_id) AS sample_oid"
        )
        total = records[0]["total"]
        sample_oid = records[0]["sample_oid"]
        assert total > 0, "No :Work nodes found; run src/load_neo4j_openalex.py first"
        print(f"[OK] Loaded {total:,} :Work nodes (sample: {sample_oid})")

        _, summary, _ = driver.execute_query(
            "PROFILE MATCH (w:Work {openalex_id: $oid}) "
            "RETURN w.title AS title, COUNT { (w)<-[:CITES]-(:Work) } AS citations",
            oid=sample_oid,
        )
        ops = _collect_operators(summary.profile)
        assert "NodeUniqueIndexSeek" in ops, f"Expected NodeUniqueIndexSeek, got {ops}"
        assert "NodeByLabelScan" not in ops, f"Unexpected full label scan in plan: {ops}"
        print(f"[OK] PROFILE verified NodeUniqueIndexSeek (operators: {sorted(ops)})")


if __name__ == "__main__":
    verify_module_3(Path.cwd())
```

---

## Quick Reference: Production Cypher & GQL Patterns

| Pattern | Use Case | Why It Matters |
| :--- | :--- | :--- |
| `MERGE (n:Label {key: $id}) ON CREATE SET ...` | Idempotent entity upserts | Prevents duplicate nodes on pipeline retries |
| `UNWIND $rows AS row` (200–1,000 rows) | Bulk Python → Neo4j ETL | Balances Bolt round-trips and transaction heap |
| `COUNT { (w)<-[:CITES]-(:Work) }` | Inline degree aggregation | Eliminates `OPTIONAL MATCH` row multiplication |
| `PROFILE` + `NodeUniqueIndexSeek` | Query plan verification | Guarantees $O(\log N)$ entry instead of $O(N)$ label scan |
| `[:CITES*1..4]` / `shortestPath(...)` | Bounded multi-hop traversal | Prevents runaway recursion on cyclic citation graphs |

---

## Common Module 3 Pitfalls

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| Putting mutable properties inside `MERGE (w:Work {openalex_id: $oid, title: $t})` | Duplicate-key `ConstraintValidationFailed` or unintended duplicate nodes when `title` changes | `MERGE` on the immutable key only; set mutable fields via `ON CREATE SET` / `ON MATCH SET` |
| Chaining multiple `OPTIONAL MATCH` clauses before `count()` | Cartesian row multiplication inflates citation and authorship counts | Use `COUNT { (w)<-[:CITES]-(:Work) }` or `WITH` aggregation boundaries |
| Unbounded variable-length paths `MATCH (a)-[:CITES*]->(b)` | Memory exhaustion / query timeout on cyclic or dense citation subgraphs | Always bound hops (`[:CITES*1..4]`) or use `shortestPath(...)` |
| Committing 100k rows in 1-row transactions or a single giant transaction | Either Bolt round-trip latency explodes or Neo4j heap OOMs | Chunk into `200–1,000`-row batches using `UNWIND $rows AS row` |

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Fix `OPTIONAL MATCH` Count Inflation with `COUNT { ... }`**
>
> **Input Graph & Buggy Query:**
> ```cypher
> CREATE (w:Work {openalex_id: 'W1', title: 'GraphRAG'})
> CREATE (c1:Work {openalex_id: 'W2'}), (c2:Work {openalex_id: 'W3'})
> CREATE (a1:Author {name: 'Ada'}), (a2:Author {name: 'Grace'}), (a3:Author {name: 'Alan'})
> CREATE (c1)-[:CITES]->(w), (c2)-[:CITES]->(w)
> CREATE (a1)-[:AUTHORED]->(w), (a2)-[:AUTHORED]->(w), (a3)-[:AUTHORED]->(w);
>
> // Buggy: returns citation_count = 6 instead of 2!
> MATCH (w:Work {openalex_id: 'W1'})
> OPTIONAL MATCH (w)<-[:CITES]-(c:Work)
> OPTIONAL MATCH (w)<-[:AUTHORED]-(a:Author)
> RETURN w.title, count(c) AS citation_count, count(a) AS author_count;
> ```
>
> **Task:** Rewrite the query using inline `COUNT { ... }` subqueries so both counts are exact.
>
> **Expected Output:**
> ```text
> w.title = 'GraphRAG', citation_count = 2, author_count = 3
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```cypher
> MATCH (w:Work {openalex_id: 'W1'})
> RETURN w.title,
>        COUNT { (w)<-[:CITES]-(:Work) } AS citation_count,
>        COUNT { (w)<-[:AUTHORED]-(:Author) } AS author_count;
> ```
>
> **Why it works:** Chaining two `OPTIONAL MATCH` clauses creates a $2 \times 3 = 6$ row Cartesian cross-product before `count()` runs. Inline `COUNT { ... }` subqueries evaluate per `w` row without multiplying the working table.
>
> </details>

> [!exercise]
> **Lab 2: Idempotent `UNWIND` Batch Upsert with Immutable-Key `MERGE`**
>
> **Input Parameter (`$rows`):**
> ```json
> [
>   {"oid": "W100", "title": "Cypher Tuning", "year": 2025},
>   {"oid": "W100", "title": "Cypher Tuning (2nd Ed.)", "year": 2026}
> ]
> ```
>
> **Task:** Write an idempotent `UNWIND` Cypher statement that creates `W100` once and updates `title` and `year` on the second row without throwing `ConstraintValidationFailed`.
>
> **Expected Output:**
> ```text
> 1 :Work node with openalex_id = 'W100', title = 'Cypher Tuning (2nd Ed.)', year = 2026
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```cypher
> UNWIND $rows AS row
> MERGE (w:Work {openalex_id: row.oid})
> ON CREATE SET w.title = row.title, w.year = row.year, w.created_at = timestamp()
> ON MATCH SET w.title = row.title, w.year = row.year, w.updated_at = timestamp()
> RETURN w.openalex_id AS oid, w.title AS title, w.year AS year;
> ```
>
> **Why it works:** `MERGE` matches *only* on the immutable unique key `openalex_id`. Putting mutable `title` inside `MERGE` would fail to match the second row and attempt to `CREATE` a duplicate `W100`, colliding with the `UNIQUE` constraint.
>
> </details>

---

### Spot the Bug Challenge

Spot the three Module 3 production bugs in this ETL snippet:

```cypher
UNWIND $all_100k_rows AS row
MERGE (w:Work {openalex_id: row.oid, title: row.title})
WITH w, row
MATCH (w)-[:CITES*]->(cited:Work)
WHERE toLower(cited.title) = 'attention is all you need'
RETURN w.openalex_id, count(cited);
```

<details>
<summary>Show Bug Analysis & Fix</summary>

1. **Mutable Property in `MERGE`:** Including `title: row.title` inside `MERGE` causes `ConstraintValidationFailed` whenever a paper's title is corrected upstream.
2. **Unbounded `[:CITES*]` + 100k-row `UNWIND`:** Passing 100,000 rows in one transaction risks JVM heap OOM, and unbounded `[:CITES*]` can traverse cycles indefinitely.
3. **Index-Defeating `toLower(cited.title)`:** Wrapping `cited.title` in `toLower()` forces a `NodeByLabelScan` instead of `NodeIndexSeek`.

**Fixed Approach:** Chunk `$rows` to `200–1,000` rows for `MERGE (w:Work {openalex_id: row.oid}) ON CREATE SET ... ON MATCH SET ...`, bound paths to `[:CITES*1..4]`, and filter on an indexed `cited.title_lower = 'attention is all you need'`.

</details>

---

### What Breaks at 10x Scale? & Trace

At **10x scale** (**5M `:Work` nodes**, **50M `:CITES` edges**), skipping `PROFILE` verification in CI lets two silent regressions compound:
- **1x (500k works):** A missing `Work.openalex_id` constraint triggers `NodeByLabelScan` (~1M `DbHits`, ~400 ms—barely noticed in dev).
- **10x (5M works):** `NodeByLabelScan` hits ~10M `DbHits` per lookup (~4.5s each); combined with an unchunked 500k-row `UNWIND`, Neo4j's transaction memory spikes past 4 GB and triggers `OutOfMemoryError`.
- **With Module 3 invariants (`NodeUniqueIndexSeek` + 500-row `UNWIND`):** Entry lookup stays at **1–2 `DbHits`** (~1 ms) and write heap stays flat at **<200 MB**.

---

### When to Use vs. When NOT to Use

| Pattern | When to Use | When NOT to Use (Anti-Pattern) |
| :--- | :--- | :--- |
| **`MERGE` on natural key** | Idempotent live ETL (`UNWIND` 200–1,000 rows) | Never put mutable fields (`title`, `updated_at`) inside `MERGE { ... }` |
| **`COUNT { ... }` subquery** | Counting relationships without row multiplication | Don't use `OPTIONAL MATCH` chains before `count()` |
| **`neo4j-admin database import`** | Initial offline billion-edge load into empty self-hosted DB | Never use on a running Aura Free or live production DB |
| **`PROFILE` in Python CI** | Asserting `NodeUniqueIndexSeek` on read queries | Never run `PROFILE` on unrolled-back `DELETE`/`MERGE` in prod |

---

### Explain Out Loud in 60s (Active Recall)

1. **Why must `MERGE` contain only immutable keys, and where do mutable attributes go?**
   <details>
   <summary>Model Answer</summary>
   `MERGE` performs an exact match on all properties inside `{...}`. If a mutable property like `title` changes, `MERGE` fails to find the existing node and tries to `CREATE` a new node with the same `openalex_id`, crashing with `ConstraintValidationFailed`. Put only the immutable key in `MERGE` and update mutable fields in `ON CREATE SET` / `ON MATCH SET`.
   </details>

2. **How do you size `UNWIND` batches for live Python ETL, and why do both 1-row and 1M-row transactions fail?**
   <details>
   <summary>Model Answer</summary>
   Batch `UNWIND $rows AS row` into 200–1,000 rows per transaction. 1-row transactions pay a Bolt network round-trip and Raft/WAL commit per row, crushing throughput; 1M-row transactions buffer all locks and mutations in JVM heap until `COMMIT`, causing OOM crashes.
   </details>

3. **What three checks does `src/verify_module_3.py` perform to certify Module 3 readiness?**
   <details>
   <summary>Model Answer</summary>
   It verifies that `src/load_neo4j_openalex.py` exists, confirms `:Work` nodes are loaded in Neo4j, and runs `PROFILE` on a `Work.openalex_id` lookup to assert `NodeUniqueIndexSeek` is present and `NodeByLabelScan` is absent.
   </details>

---

## Interview questions

> [!interview]
> **A dashboard query returns inflated citation counts when you add a second `OPTIONAL MATCH` for institutions. Why, and how do you fix it?**  
> Each `OPTIONAL MATCH` multiplies the working row table (e.g., 5 citations × 3 institutions = 15 rows), so `count(c)` counts 15 instead of 5. Fix it by using inline `COUNT { (w)<-[:CITES]-(:Work) }` subqueries or aggregating each branch across a `WITH` boundary.

> [!interview]
> **Why did `MERGE (w:Work {openalex_id: $oid, title: $title})` fail with `ConstraintValidationFailed` on a re-run?**  
> `MERGE` matches on *all* properties inside `{...}`. If `title` changed upstream, `MERGE` finds no exact match and tries to `CREATE` a second `:Work` node with the same `openalex_id`, violating the `UNIQUE` constraint. Always `MERGE` on the immutable key only and update mutable fields with `ON CREATE SET` / `ON MATCH SET`.

> [!interview]
> **How do you choose between `UNWIND` batching, `apoc.periodic.iterate`, and `neo4j-admin database import`?**  
> Use `neo4j-admin database import` only for initial offline billion-edge bootstraps into an empty self-hosted DB. For live production ETL and Aura Free, use `UNWIND $rows AS row` in 200–1,000-row transactions; use `apoc.periodic.iterate` (with `parallel: false` for edge writes) or `CALL { ... } IN TRANSACTIONS` for in-DB bulk cleanups.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Module 3 Cypher Review Quiz](/practice/quizzes/kg-module-3-cypher-review/).

1. Which Cypher clause keeps rows when an optional pattern is missing?
   - A) `OPTIONAL MATCH`
   - B) `WHERE NOT`
   - C) `UNWIND`
   - D) `MERGE`

<details>
<summary>Show Answer</summary>

**A) `OPTIONAL MATCH`** — Like a SQL `LEFT OUTER JOIN`, `OPTIONAL MATCH` preserves the incoming row and binds unmatched pattern variables to `null` rather than filtering the row out.

</details>

2. Why should `MERGE (w:Work {openalex_id: $oid})` contain *only* `openalex_id` inside `{...}`?
   - A) Putting mutable properties in `MERGE` causes duplicate-key errors or unwanted new nodes when those properties change
   - B) Cypher forbids more than 1 property per node
   - C) It disables `RETURN`
   - D) Required by `rdflib`

<details>
<summary>Show Answer</summary>

**A) Putting mutable properties in `MERGE` causes duplicate-key errors or unwanted new nodes when those properties change** — `MERGE` matches the *entire* map pattern. If `title` differs slightly, `MERGE` attempts to create a new node, colliding with the `UNIQUE` constraint on `openalex_id`.

</details>

3. Which operator in `PROFILE` signals a missing index on an entry-point lookup?
   - A) `NodeByLabelScan`
   - B) `NodeUniqueIndexSeek`
   - C) `ProduceResults`
   - D) `Limit`

<details>
<summary>Show Answer</summary>

**A) `NodeByLabelScan`** — `NodeByLabelScan` scans every node carrying that label ($O(N)$), whereas `NodeUniqueIndexSeek` jumps directly to the matching node ($O(\log N)$) using your `UNIQUE` constraint.

</details>

4. Which batching pattern is recommended for live Python ETL into Neo4j?
   - A) `UNWIND $rows AS row` in chunks of 200–1,000 rows
   - B) 1 transaction per row for 100,000 rows
   - C) 1 transaction for 1,000,000 rows
   - D) `neo4j-admin import` on a live Aura Free DB

<details>
<summary>Show Answer</summary>

**A) `UNWIND $rows AS row` in chunks of 200–1,000 rows** — Chunked `UNWIND` amortizes network and transaction-commit overhead without exhausting heap memory on a single massive transaction.

</details>

5. What does `COUNT { (w)<-[:CITES]-(:Work) }` avoid compared to `OPTIONAL MATCH`?
   - A) Multiplying outer rows and distorting aggregations
   - B) Using Bolt
   - C) Creating constraints
   - D) Sorting

<details>
<summary>Show Answer</summary>

**A) Multiplying outer rows and distorting aggregations** — A `COUNT { ... }` subquery evaluates per row without expanding the working table, preventing cross-product inflation when you later aggregate other relationships.

</details>

---

> [!cheatsheet] Module 3: Cypher & Graph Querying — Master Cheat Sheet
> ### 1. Core Read & Traversal Rules
> - **Entry Lookup:** Always hit a `UNIQUE` constraint or `INDEX` (`NodeUniqueIndexSeek`).
> - **Missing Data:** Use `OPTIONAL MATCH` (preserves row with `null`) or `COUNT { ... }` (zero row multiplication).
> - **Multi-Hop:** Always bound paths (`[:CITES*1..4]` or GQL `->{1,4}`) or use `shortestPath(...)`.
>
> ### 2. Idempotent Write & Batching Rules
> - **Key-Only `MERGE`:** `MERGE (w:Work {openalex_id: $oid})` + `ON CREATE SET` / `ON MATCH SET`.
> - **Batch Size:** `200–1,000` rows per `UNWIND` or `IN TRANSACTIONS` chunk.
> - **APOC Core:** Use `parallel: false` when mutating edges and always `YIELD errorMessages`.
>
> ### 3. Module 3 Verification Checklist
> - [ ] `src/load_neo4j_openalex.py` loads `data/openalex_slice.jsonl` idempotently
> - [ ] `PROFILE` confirms `NodeUniqueIndexSeek` and zero `NodeByLabelScan` / `CartesianProduct` / `Eager`
> - [ ] All multi-hop queries have explicit hop bounds or `shortestPath`
> - [ ] `src/verify_module_3.py` passes cleanly against your Neo4j instance

---

## Guided Project Milestone Check
- [x] `src/load_neo4j_openalex.py` loads `data/openalex_slice.jsonl` idempotently into Neo4j.
- [x] `PROFILE` confirms `NodeUniqueIndexSeek` on `Work.openalex_id`.

---

## Next Lesson
Proceed to **Module 4: RDF and Linked Data** (`4.1`: *RDF Fundamentals: Triples, IRIs, Literals, and Blank Nodes*) to build the Semantic Web / OWL side of your Knowledge Graph!

---

## Further Reading
- [Neo4j Cypher Manual](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation
