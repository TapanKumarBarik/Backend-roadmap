# 3.8 · Extending Cypher with APOC Procedures and Functions

<!-- hero: hld -->
**Track 03: Cypher and Graph Querying · Lesson 8 of 11** · Prerequisites: [Lesson 3.7: Bulk Ingestion](../07-bulk-ingestion-load-csv-unwind-admin-import/README.md) · Estimated Reading Time: 20 minutes · Target Audience: Backend and graph engineers running bulk mutations, entity deduplication, and string/collection transforms in Neo4j.

> [!sixty]
> 1. **Chunk large writes to protect JVM heap.** A single `DETACH DELETE` or `SET` over millions of nodes buffers all locks and state in heap until `COMMIT`, risking `OutOfMemoryError`; batch with `apoc.periodic.iterate` or native `IN TRANSACTIONS`.
> 2. **Know APOC Core vs. APOC Extended.** **APOC Core** (`apoc.periodic.iterate`, `apoc.text.*`, `apoc.coll.*`, `apoc.refactor.*`) ships on Community, Docker, and **Aura Free**; **APOC Extended** (`apoc.load.jdbc`, triggers) is self-hosted only.
> 3. **Keep `parallel: false` when touching relationships.** Creating or deleting edges locks both endpoint nodes; parallel workers touching shared hub nodes cause `DeadlockDetected` lock cycles.
> 4. **Always `YIELD errorMessages` in `apoc.periodic.iterate`.** Failed inner batches are recorded in `errorMessages` instead of aborting the outer call, so silently ignoring it hides partial failures.
> 5. **Prefer native `CALL { ... } IN TRANSACTIONS` on Neo4j 5+.** For straightforward chunked updates or deletes, Neo4j 5+'s native subquery batching avoids any plugin dependency.

Pure Cypher handles 90% of graph queries cleanly—but sooner or later you need to **batch-delete 2 million stale nodes without blowing up RAM**, **normalize messy Unicode strings**, or **dynamically merge duplicate nodes**. That is why Neo4j built **APOC (*Awesome Procedures on Cypher*)**.

---

## Roadmap

APOC extends Cypher with battle-tested procedures for chunked batching, entity refactoring, and string/collection manipulation.

After this lesson you will be able to:
- Use core APOC utilities (`apoc.periodic.iterate`, `apoc.text.*`, `apoc.coll.*`, `apoc.refactor.*`).
- Distinguish Community/Aura-available **APOC Core** vs. **APOC Extended**.
- Choose between `apoc.periodic.iterate` and native Neo4j 5+ `CALL { ... } IN TRANSACTIONS`.

> [!key]
> Use **APOC Core** (`apoc.periodic.iterate` with `parallel: false` for edge writes, `apoc.refactor.mergeNodes`, `apoc.text.*`, `apoc.coll.*`) or native Neo4j 5+ `CALL { ... } IN TRANSACTIONS` to keep bulk graph mutations bounded in memory and safe on Aura Free.

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The 2-Million-Node `DETACH DELETE` Heap Crash
During a schema cleanup, an engineer ran `MATCH (n:StaleWork) DETACH DELETE n` on 2.1 million nodes in a single transaction. Because Neo4j buffers all uncommitted transaction state (locks, deleted records, index updates) in JVM heap until `COMMIT`, the server hit `OutOfMemoryError: Java heap space` after 4 minutes—leaving the database unresponsive and rolling back the entire delete!

Switching to **`apoc.periodic.iterate`** with `{batchSize: 1000, parallel: false}` (or native `IN TRANSACTIONS OF 1000 ROWS`) committed 1,000 nodes per mini-transaction, keeping heap usage flat at <200 MB and finishing cleanly in 35 seconds.

| Aspect | Old Way (Single Giant Write Transaction) | New Way (Chunked Batching: APOC / `IN TRANSACTIONS`) |
| :--- | :--- | :--- |
| **Memory footprint** | Buffers all 2M mutations in JVM heap -> OOM crash | Commits every 500–1,000 rows -> flat heap memory |
| **Failure recovery** | 100% rolled back if anything fails at 99% | Already-committed batches stay persisted |
| **Entity deduplication** | Writing fragile custom edge-copying Cypher | `apoc.refactor.mergeNodes([n1, n2])` transfers all edges safely |
| **Aura Free compatibility** | Assuming all plugins work in managed cloud | Stick to **APOC Core** + native `IN TRANSACTIONS` |

---

## Real-World Analogy & First-Principles Mental Model

Think of `apoc.periodic.iterate` like **moving 10,000 boxes across town in a van** instead of trying to lift the entire warehouse onto one flatbed truck:
- A single `MATCH ... DETACH DELETE` tries to load **all 10,000 boxes** onto one truck at once—the axle snaps (JVM heap OOM).
- **`apoc.periodic.iterate`** makes 20 quick trips of 500 boxes each, unloading and committing at the end of every trip.
- **`parallel: false`** ensures two drivers aren't trying to grab the same shared box at the same time (preventing relationship/node write deadlocks).

> [!model]
> Think of `apoc.periodic.iterate` as a **moving van making 20 trips of 500 boxes** rather than one overloaded flatbed truck trying to haul 10,000 boxes at once: each trip commits and frees JVM heap before the next begins.

> [!pitfall]
> **Enabling `parallel: true` on relationship writes or ignoring `errorMessages`.** Parallel workers lock shared endpoint nodes in opposite orders (`DeadlockDetected`), and `apoc.periodic.iterate` swallows inner batch failures into `errorMessages` rather than throwing—always `YIELD errorMessages` and assert it is empty.

---

## APOC Core vs. APOC Extended

| Tier | Where Available | Key Capabilities |
| :--- | :--- | :--- |
| **APOC Core** | Neo4j Community, Docker, **Aura Free** | `apoc.periodic.iterate`, `apoc.text.*`, `apoc.coll.*`, `apoc.refactor.*`, `apoc.map.*` |
| **APOC Extended** | Self-hosted / Desktop plugin | `apoc.load.jdbc`, custom triggers, file-system exports |

*(Note: In Neo4j 5+, `CALL { ... } IN TRANSACTIONS OF 1000 ROWS` also provides native batching without needing APOC!)*

---

## Core APOC Procedures You Will Use in Production

1. **`apoc.periodic.iterate(cypherIterate, cypherAction, config)`:** Streams IDs/nodes from `cypherIterate` and runs `cypherAction` in bounded transactions (`batchSize`, `parallel`, `retries`).
2. **`apoc.refactor.mergeNodes([node1, node2], {properties: 'combine', mergeRels: true})`:** Safely collapses duplicate entities discovered during entity resolution while preserving all incoming/outgoing relationships.
3. **`apoc.text.clean()` / `apoc.text.jaroWinklerDistance()`:** Normalizes noisy strings and computes fuzzy similarity scores directly in Cypher.
4. **`apoc.coll.toSet()` / `apoc.coll.flatten()`:** Deduplicates and flattens nested lists produced by multi-hop `collect()` pipelines.

---

## Visual Diagram: Chunked Batching (`apoc.periodic.iterate` vs. `IN TRANSACTIONS`)

```mermaid
flowchart LR
  ALL["Outer Read: 100,000 Works"] --> B1["Tx Batch 1 (500 rows) -> Commit"]
  ALL --> B2["Tx Batch 2 (500 rows) -> Commit"]
  ALL --> BN["Tx Batch N (500 rows) -> Commit"]
```

*Caption: Batching splits one giant write into small bounded transactions so Neo4j's heap memory stays flat.*

---

## Step-by-Step Walkthrough: Safe Batching & APOC Check in Python

**Pinned Versions:** `Python 3.12+`, `neo4j 6.x`, `Neo4j 5.x`

Create `src/m3_apoc_batch.py` to verify APOC Core availability, run a chunked property normalization batch, and demonstrate `apoc.coll` / `apoc.text` helpers:

```python
import os
from dotenv import load_dotenv
from neo4j import GraphDatabase

load_dotenv()
URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])


def main() -> None:
    with GraphDatabase.driver(URI, auth=AUTH) as driver:
        recs, _, _ = driver.execute_query("RETURN apoc.version() AS version", database_="neo4j")
        print("APOC Core version:", recs[0]["version"])

        batch_res, _, _ = driver.execute_query(
            """
            CALL apoc.periodic.iterate(
              "MATCH (w:Work) WHERE w.title_lower IS NULL RETURN w",
              "SET w.title_lower = toLower(w.title)",
              {batchSize: 500, parallel: false}
            ) YIELD batches, total, errorMessages
            RETURN batches, total, errorMessages
            """,
            database_="neo4j",
        )
        print("Batch result:", batch_res[0].data())

        text_res, _, _ = driver.execute_query(
            """
            RETURN apoc.text.clean('  Knowledge—Graphs & AI!  ') AS cleaned,
                   apoc.coll.toSet(['AI', 'KG', 'AI']) AS unique_tags
            """,
            database_="neo4j",
        )
        print("Utility functions:", text_res[0].data())


if __name__ == "__main__":
    main()
```

**Expected Output (example):**
```text
APOC Core version: 5.24.0
Batch result: {'batches': 4, 'total': 1850, 'errorMessages': {}}
Utility functions: {'cleaned': 'knowledgegraphsai', 'unique_tags': ['AI', 'KG']}
```

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Setting `parallel: true` on edge writes** | Deadlock / `TransientError` lock-contention when two threads touch the same hub node | Set `parallel: false` whenever batches create/delete relationships or shared nodes |
| **Ignoring `errorMessages` from `iterate`** | `apoc.periodic.iterate` silently skips failed batches unless you inspect `YIELD errorMessages` | Always `YIELD batches, total, errorMessages` and assert `size(errorMessages) = 0` |
| **Using APOC Extended on Aura** | `Procedure not found: apoc.load.jdbc` in Neo4j Aura | Stick to **APOC Core** procedures or native `IN TRANSACTIONS` |
| **Using APOC for simple 500-row writes** | Extra plugin dependency when native Cypher suffices | Use native `CALL { ... } IN TRANSACTIONS OF 500 ROWS` on Neo4j 5+ |

---

## Practice Exercises

### Easy: Check `apoc.coll.toSet`
Use `RETURN apoc.coll.toSet(['AI', 'KG', 'AI'])` to deduplicate a list in Cypher.

<details>
<summary>Show Solution</summary>

`RETURN apoc.coll.toSet(['AI', 'KG', 'AI']) AS unique_tags` → `['AI', 'KG']`.

</details>

### Medium: Safe Batch Cleanup
Write an `apoc.periodic.iterate` call that deletes all `:TempNode` nodes in batches of 1,000.

<details>
<summary>Show Solution</summary>

```cypher
CALL apoc.periodic.iterate(
  "MATCH (n:TempNode) RETURN n",
  "DETACH DELETE n",
  {batchSize: 1000, parallel: false}
) YIELD batches, total, errorMessages
RETURN batches, total, errorMessages
```

</details>

### Hard: Native `IN TRANSACTIONS` Alternative
Rewrite the batch `title_lower` update using Neo4j 5 native `CALL { ... } IN TRANSACTIONS OF 500 ROWS` (zero APOC required).

<details>
<summary>Show Solution</summary>

```cypher
MATCH (w:Work) WHERE w.title_lower IS NULL
CALL {
  WITH w
  SET w.title_lower = toLower(w.title)
} IN TRANSACTIONS OF 500 ROWS
```

</details>

### Architecture: 2-Minute Interview Answer
*Prompt:* "Why did our `apoc.periodic.iterate` job throw `DeadlockDetected` errors when we enabled `parallel: true` to speed up creating `:CITES` edges?"

<details>
<summary>Show Solution</summary>

"In Neo4j, creating or deleting a relationship acquires write locks on **both** endpoint nodes. When `parallel: true` runs 4–8 worker threads concurrently, Thread A might lock `Work1` and wait for `Work2`, while Thread B locks `Work2` and waits for `Work1`—causing a classic lock-cycle deadlock on popular hub papers. For any batch that writes relationships or updates shared hub nodes, we keep `parallel: false` (or partition the outer query by disjoint shard keys) and tune `batchSize` (typically 500–2,000) to keep throughput high without contention."

</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise]
> **Lab 1: Deduplicate `:Author` Nodes with `apoc.refactor.mergeNodes`**
>
> **Input Graph:**
> ```cypher
> CREATE (a1:Author {openalex_id: 'A1', name: 'Ada Lovelace', h_index: 12})
> CREATE (a2:Author {openalex_id: 'A1_DUP', name: 'A. Lovelace', orcid: '0000-0001-0000-0001'})
> CREATE (w1:Work {openalex_id: 'W1', title: 'Analytical Engine Notes'})
> CREATE (w2:Work {openalex_id: 'W2', title: 'Symbolic Logic'})
> CREATE (a1)-[:AUTHORED]->(w1)
> CREATE (a2)-[:AUTHORED]->(w2);
> ```
>
> **Task:** Merge `a2` into `a1` using `apoc.refactor.mergeNodes` so that `a1` keeps `'Ada Lovelace'` as `name`, gains `orcid`, and owns both `:AUTHORED` edges.
>
> **Expected Output:**
> ```text
> a1.name = 'Ada Lovelace', a1.orcid = '0000-0001-0000-0001', authored_count = 2
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```cypher
> MATCH (keep:Author {openalex_id: 'A1'}), (dup:Author {openalex_id: 'A1_DUP'})
> CALL apoc.refactor.mergeNodes([keep, dup], {
>   properties: {name: 'discard', `.*`: 'combine'},
>   mergeRels: true
> }) YIELD node
> RETURN node.name AS name, node.orcid AS orcid, COUNT { (node)-[:AUTHORED]->(:Work) } AS authored_count;
> ```
>
> **Why it works:** `apoc.refactor.mergeNodes` treats the first node in `[keep, dup]` as the surviving node. `properties: {name: 'discard', '.*': 'combine'}` keeps `keep.name` while merging non-conflicting properties like `orcid`, and `mergeRels: true` atomically rewires `a2`'s `:AUTHORED` edge onto `a1` before deleting `a2`.
>
> </details>

> [!exercise]
> **Lab 2: Normalize Dirty Titles & Deduplicate Topic Lists with `apoc.text` and `apoc.coll`**
>
> **Input Data:**
> ```cypher
> CREATE (:Work {openalex_id: 'W10', title: '  Graph-RAG & Knowledge Graphs!  ', raw_tags: ['KG', 'AI', 'KG', 'GraphRAG', 'AI']});
> ```
>
> **Task:** Use `apoc.periodic.iterate` (or `CALL { ... } IN TRANSACTIONS`) with `apoc.text.clean` and `apoc.coll.toSet` to set `w.title_clean` and `w.unique_tags`, yielding `batches`, `total`, and `errorMessages`.
>
> **Expected Output:**
> ```text
> batches: 1, total: 1, errorMessages: {}
> w.title_clean = 'graphragknowledgegraphs', w.unique_tags = ['KG', 'AI', 'GraphRAG']
> ```
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```cypher
> CALL apoc.periodic.iterate(
>   "MATCH (w:Work) WHERE w.title_clean IS NULL RETURN w",
>   "SET w.title_clean = apoc.text.clean(w.title), w.unique_tags = apoc.coll.toSet(w.raw_tags)",
>   {batchSize: 500, parallel: false}
> ) YIELD batches, total, errorMessages
> RETURN batches, total, errorMessages;
> ```
>
> **Why it works:** `apoc.text.clean` strips whitespace, punctuation, and lowercases the title for deterministic fuzzy-matching keys, while `apoc.coll.toSet` removes list duplicates in-place. Wrapping the update in `apoc.periodic.iterate` bounds transaction heap memory regardless of total `:Work` count.
>
> </details>

---

### Spot the Bug Challenge

Find the two bugs in this production relationship-backfill job:

```cypher
CALL apoc.periodic.iterate(
  "MATCH (w:Work) RETURN w",
  "MATCH (t:Topic {name: w.primary_topic_name})
   MERGE (w)-[:HAS_TOPIC]->(t)",
  {batchSize: 10000, parallel: true}
) YIELD batches, total
RETURN batches, total
```

<details>
<summary>Show Bug Analysis & Fix</summary>

1. **Deadlock & Heap Spike (`parallel: true`, `batchSize: 10000`):** Creating `:HAS_TOPIC` relationships acquires write locks on *both* `w` and popular hub `t` (`Topic`) nodes. With `parallel: true`, concurrent workers lock shared `:Topic` hubs in opposite orders, triggering `DeadlockDetected` transient errors, while `batchSize: 10000` buffers excessive locks in heap.
2. **Swallowed Failures (Missing `errorMessages`):** Not yielding `errorMessages` hides inner batch failures (for example, deadlocks or missing nodes) while the outer `CALL` still returns `batches` and `total`.

**Fixed Query:**
```cypher
CALL apoc.periodic.iterate(
  "MATCH (w:Work) WHERE w.primary_topic_name IS NOT NULL RETURN w",
  "MATCH (t:Topic {name: w.primary_topic_name})
   MERGE (w)-[:HAS_TOPIC]->(t)",
  {batchSize: 500, parallel: false, retries: 3}
) YIELD batches, total, errorMessages
RETURN batches, total, errorMessages
```

</details>

---

### What Breaks at 10x Scale? & Trace

At **10x scale** (e.g., **20M `:Work` nodes** and **80M `:CITES` edges**), a single unbatched `MATCH (w:Work) SET w.title_lower = toLower(w.title)` buffers 20M lock records and property-store deltas in JVM heap before `COMMIT`, causing GC thrashing and `OutOfMemoryError`. Conversely, setting `apoc.periodic.iterate` with `batchSize: 50` pays 400,000 separate transaction commits, saturating the transaction log.

```mermaid
flowchart LR
  IN["Outer Query: 20M Works"] -->|"Stream Batches (500 rows)"| W1["Tx 1: Lock + Write 500 -> Commit & Free Heap"]
  W1 --> W2["Tx 2: Lock + Write 500 -> Commit & Free Heap"]
  W2 --> ERR{"errorMessages empty?"}
  ERR -->|"Yes"| DONE["Flat Heap (<200 MB), 0 Deadlocks"]
  ERR -->|"No"| FAIL["Fail Fast & Inspect Failed Batch"]
```

- **1x (200k works, `batchSize: 500, parallel: false`):** 400 mini-transactions, ~150 MB steady heap, ~4 seconds total.
- **10x (20M works, `batchSize: 1000, parallel: false`):** 20,000 mini-transactions, ~180 MB steady heap (flat!), ~6 minutes total with zero OOM risk.

---

### When to Use vs. When NOT to Use

| Scenario | Use `apoc.periodic.iterate` / APOC Core? | Better Alternative / Anti-Pattern Warning |
| :--- | :--- | :--- |
| **Chunked property updates or deletes on Neo4j 5+** | Optional (prefer native) | Use native `CALL { ... } IN TRANSACTIONS OF 500 ROWS` for zero plugin dependency |
| **Merging duplicate entities with edge transfer** | **Yes** (`apoc.refactor.mergeNodes`) | Anti-pattern: manually copying relationships in Cypher (misses edge types/properties) |
| **Parallel relationship writes to shared hubs** | **No** (`parallel: true` deadlocks) | Set `parallel: false` or shard outer query by disjoint hub keys |
| **Aura Free / managed DB needing JDBC/triggers** | **No** (APOC Extended unavailable) | Stream via Python (`neo4j` driver) + `UNWIND` instead of `apoc.load.jdbc` |

---

### Explain Out Loud in 60s (Active Recall)

1. **Why does `apoc.periodic.iterate` require `YIELD errorMessages` even when the outer `CALL` succeeds?**
   <details>
   <summary>Model Answer</summary>
   Because `apoc.periodic.iterate` executes each inner batch in its own independent transaction and catches inner exceptions into the `errorMessages` map rather than aborting the outer procedure. If you omit `YIELD errorMessages` and assert it is empty, partial batch failures go completely unnoticed.
   </details>

2. **Why is `parallel: true` safe for disjoint node property updates (`SET w.title_lower = ...`) but dangerous for `MERGE (w)-[:HAS_TOPIC]->(t)`?**
   <details>
   <summary>Model Answer</summary>
   Updating a property on distinct `:Work` nodes only locks each individual `:Work` node. Creating or deleting a relationship locks *both* endpoint nodes—so multiple worker threads writing edges to the same popular `:Topic` hub acquire locks in conflicting orders and trigger `DeadlockDetected` errors.
   </details>

3. **How do you decide between APOC Core, APOC Extended, and native `CALL { ... } IN TRANSACTIONS`?**
   <details>
   <summary>Model Answer</summary>
   Use native `CALL { ... } IN TRANSACTIONS OF N ROWS` on Neo4j 5+ for simple chunked writes with no plugin dependency. Use APOC Core (available on Community, Docker, and Aura Free) for specialized utilities like `apoc.refactor.mergeNodes`, `apoc.text.*`, and `apoc.coll.*`. Never rely on APOC Extended (`apoc.load.jdbc`, triggers) if you target Aura Free.
   </details>

---

## Interview questions

> [!interview]
> **Why did `apoc.periodic.iterate` throw `DeadlockDetected` when we set `parallel: true` on a relationship-creation batch?**  
> Creating or deleting a relationship acquires write locks on **both** endpoint nodes. Concurrent threads can lock `Work1` and wait on `Work2` while another thread locks `Work2` and waits on `Work1`. Keep `parallel: false` (or shard by disjoint endpoint keys) when mutating relationships or shared hub nodes.

> [!interview]
> **When should you use `apoc.periodic.iterate` vs. native `CALL { ... } IN TRANSACTIONS OF N ROWS`?**  
> On Neo4j 5+, prefer native `CALL { ... } IN TRANSACTIONS OF N ROWS` for straightforward chunked updates/deletes with zero plugin dependencies. Use `apoc.periodic.iterate` when you need APOC-specific retry policies, dynamic Cypher strings, or older Neo4j compatibility.

> [!interview]
> **How do you safely merge duplicate `:Author` nodes discovered during entity resolution without losing their edges?**  
> Use `apoc.refactor.mergeNodes([keepNode, dupNode], {properties: 'combine', mergeRels: true})` inside a bounded transaction. It transfers all incoming and outgoing relationships onto the surviving node and removes the duplicate cleanly.

---

## Quiz

Test your understanding with these 4 quick questions, or take the full [16-question APOC Procedures & Functions Quiz](/practice/quizzes/kg-apoc-procedures-and-functions/).

1. Which APOC tier is included on Neo4j Aura Free?
   - A) APOC Core
   - B) APOC Extended
   - C) Neither
   - D) Only `apoc.load.jdbc`
2. Why set `parallel: false` in `apoc.periodic.iterate` when writing relationships?
   - A) Prevents lock contention / deadlocks on shared endpoint nodes
   - B) Required by Python
   - C) Disables transactions
   - D) Doubles memory usage
3. What native Cypher 5 feature can replace `apoc.periodic.iterate` for simple batch updates?
   - A) `CALL { ... } IN TRANSACTIONS OF N ROWS`
   - B) `OPTIONAL MATCH`
   - C) `UNWIND`
   - D) `SHACL`
4. Why should you always `YIELD errorMessages` in `apoc.periodic.iterate`?
   - A) Failed inner batches are captured in `errorMessages` rather than immediately aborting the outer call
   - B) It makes the query faster
   - C) It deletes errors from logs
   - D) It enables `parallel: true`

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A**

</details>

---

> [!cheatsheet] APOC Procedures & Batching — Master Cheat Sheet
> ### 1. Tier Selection
> - **APOC Core:** Available on Community, Docker, and Aura Free (`periodic`, `text`, `coll`, `refactor`, `map`).
> - **APOC Extended:** Self-hosted plugin only (`apoc.load.jdbc`, triggers, local file export).
> - **Native Neo4j 5+:** `CALL { ... } IN TRANSACTIONS OF 500 ROWS` needs zero plugins.
>
> ### 2. Safe Batching Rules
> - **Batch Size:** `500–2,000` rows per transaction keeps JVM heap flat.
> - **Concurrency:** Set `parallel: false` whenever creating/deleting relationships or touching hub nodes.
> - **Observability:** Always `YIELD batches, total, errorMessages` and assert `size(errorMessages) = 0`.
>
> ### 3. Production Checklist
> - [ ] Verify `apoc.version()` on target environment (Aura vs. self-hosted)
> - [ ] Replace giant `DETACH DELETE` / `SET` with `IN TRANSACTIONS` or `apoc.periodic.iterate`
> - [ ] Check `errorMessages` after every `apoc.periodic.iterate` run
> - [ ] Use `apoc.refactor.mergeNodes` for entity deduplication instead of manual edge copying

---

## Guided Project Update
- **Added:** Batch property normalization using `apoc.periodic.iterate` (and native `IN TRANSACTIONS` fallback).

---

## Summary
1. **APOC Core** is available everywhere (including Aura Free); **APOC Extended** is self-hosted only.
2. Keep `parallel: false` in `apoc.periodic.iterate` when batches touch shared nodes, and always check `errorMessages`.
3. Neo4j 5+ `IN TRANSACTIONS` handles simple chunking natively without plugins.

---

## Glossary
- **APOC Core / Extended:** The two distributions of Neo4j's APOC utility library; Core is Aura-compatible, Extended requires self-hosted plugins.

---

## Next Lesson
In [Lesson 3.9: Cypher Query Tuning with `EXPLAIN` and `PROFILE`](../09-query-tuning-explain-and-profile/README.md), you will read execution plans and eliminate `NodeByLabelScan` and `Eager` bottlenecks.

---

## Further Reading
- [Neo4j APOC Documentation](https://neo4j.com/docs/apoc/current/) — Neo4j Official Documentation
