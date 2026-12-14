# 9.1 · Inside Neo4j: Storage, Index-Free Adjacency, Transactions and Memory

<!-- hero: hld -->
**Track 09: Neo4j in Depth · Lesson 1 of 8** · Prerequisites: [Lesson 2.1](../../02-property-graphs-and-neo4j/01-lpg-model-nodes-relationships-properties/README.md), [Lesson 3.9](../../03-cypher-and-graph-querying/09-query-tuning-explain-and-profile/README.md) · Estimated Reading Time: 35 minutes · Level: Intermediate–Advanced

> [!sixty]
> 1. **Index-free adjacency makes hops $O(1)$ per relationship.** Every node record points directly to its doubly linked relationship chain, so traversal cost follows neighbourhood degree—not total graph size.
> 2. **Indexes only find the starting point.** Use one selective index seek to land on the entry node, then expand via pointers.
> 3. **Give most RAM to the page cache, not the JVM heap.** Keep `heap.initial_size == heap.max_size` at 4–16 GB to avoid long GC pauses, and size `pagecache.size` to store size + growth (aiming for >98–99% hit ratio).
> 4. **Commits append sequentially to the transaction log.** Dirty pages are applied in the page cache and flushed later by checkpoints; crash recovery replays from the last checkpoint.
> 5. **Retry `Neo.TransientError` deadlocks and lock in a consistent order.** Managed transactions retry transient errors automatically, and sorting hot node IDs prevents opposite-order lock deadlocks.

You can write good Cypher without knowing how Neo4j stores a graph. You cannot *tune* it, size it, or explain an outage without that knowledge. This lesson opens the box: what is on disk, why traversals are cheap, what a transaction really does, and where your RAM goes.

---

## Roadmap

Understanding Neo4j's fixed-size record store, write-ahead transaction log, and memory split is essential before tuning queries or sizing production servers.

After this lecture you will be able to:
- Explain **index-free adjacency** and why a traversal costs the same on 1 thousand or 100 million nodes.
- Describe the record store (nodes, relationships, properties) and the write-ahead transaction log.
- Split server memory correctly between the **JVM heap** and the **page cache**.
- Recognise lock contention and deadlocks, and retry them safely.

> [!key]
> Size the page cache to hold your working graph (>98% hit ratio), keep the JVM heap modest and fixed (`4–16 GB`), start traversals with one selective index seek, and retry `TransientError` deadlocks safely.

---

## Prerequisites

- [Lesson 2.1: The LPG Model](../../02-property-graphs-and-neo4j/01-lpg-model-nodes-relationships-properties/README.md) and [Lesson 3.9: Query Tuning](../../03-cypher-and-graph-querying/09-query-tuning-explain-and-profile/README.md).

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: The 64 GB Server That Was Slow
A team moved a 90 GB citation graph to a new server with 64 GB of RAM and gave "most of it" to the JVM: `heap.max_size=48G`. Queries that took 40 ms on the old box now took 2 seconds, and every few minutes the whole database froze for 8 seconds. Two things were wrong. First, the **page cache** (the memory that holds graph data) had only the leftover few gigabytes, so almost every traversal went to disk. Second, a 48 GB heap made garbage-collection pauses long. Setting the heap to 8 GB and the page cache to 40 GB brought the p99 back to 35 ms and the freezes disappeared.

| Aspect | Old Way (Guess the memory) | New Way (Understand the store) |
| :--- | :--- | :--- |
| **Memory split** | Give the JVM everything | Small heap for queries, large page cache for graph data |
| **Sizing** | "It has 64 GB, so it is fine" | `neo4j-admin server memory-recommendation` and store size on disk |
| **Deadlock error** | Treat as a bug, return HTTP 500 | Recognise it as transient and retry the transaction |
| **Why traversals are fast** | "Graph databases are just faster" | Relationships are pointers, so cost follows the *neighbourhood*, not the data size |

---

## Real-World Analogy & First-Principles Mental Model

Think of a relational join as **looking a name up in a phone book for every hop**: each hop searches an index, which costs $O(\log N)$, and gets slower as the book grows. Neo4j is a **city where every house has a list of doors written on it**. To go from house A to a neighbour you read the door list on A and walk through. You never open the phone book, so the cost depends only on how many doors A has, not on how big the city is. That property is called **index-free adjacency**.

> [!model]
> Think of the **page cache** as your workbench (holding the hot graph pages in RAM) and the **JVM heap** as your clipboard (holding active query state). Giving 48 GB of 64 GB to the clipboard leaves almost no workbench, forcing every pointer follow to walk to the SSD warehouse.

> [!pitfall]
> **Setting `heap.initial_size` different from `heap.max_size` or starving the page cache.** Dynamic heap resizing causes latency spikes under load, and a page cache smaller than the active store turns $O(1)$ pointer follows into millisecond disk faults.

---

## Core Concepts

### 1. The Record Store
Neo4j stores the graph in separate files of **fixed-size records**. A record's position in the file is its ID, so finding record number 1,000,000 is arithmetic, not a search.

| Store | Holds | Notes |
| :--- | :--- | :--- |
| **Node store** | One record per node | Points to the node's first relationship, first property and its labels |
| **Relationship store** | One record per relationship | Holds start node, end node, type, and pointers to the neighbouring relationships of *both* ends |
| **Property store** | Property chains | Small values are inlined, long strings and arrays go to separate dynamic stores |

Every node's relationships form a **doubly linked list**. Walking `(a)-[:CITES]->(b)` means: read the node record of `a`, follow its first-relationship pointer, then follow `next` pointers while checking the type. Nothing is searched.

```mermaid
flowchart TD
  N1["Node record: Work A"] --> R1["Rel record: CITES to B"]
  R1 --> R2["Rel record: CITES to C"]
  R2 --> R3["Rel record: HAS_TOPIC to T"]
  R1 --> N2["Node record: Work B"]
  R2 --> N3["Node record: Work C"]
```

*Caption: A node points at its first relationship. Relationships chain to each other and point at both end nodes. A hop is a pointer follow.*

> [!NOTE]
> **Dense nodes (supernodes).** A node with very many relationships (a topic cited by millions of papers) would have a very long chain. Neo4j switches such nodes to a *group* layout organised by relationship type and direction, so `MATCH (t)-[:HAS_TOPIC]->()` does not have to skip other types. Filtering by type and direction in your pattern lets Neo4j use this, as Lesson 2.4 explained.

### 2. Indexes Only Find the Starting Point
Indexes (Lesson 2.3) answer "which node do I start from". Once you have a node, traversal uses pointers. This is why the tuning rule is "one selective index seek, then expand".

### 3. Transactions and the Write-Ahead Log
Neo4j is **ACID**. When you commit:

1. The changes are written as a **command batch** to the **transaction log** and flushed to disk. This is the durable commit point.
2. The changes are applied to the store files **in the page cache**.
3. A **checkpoint** later flushes dirty pages to the store files. After a crash, Neo4j replays the log from the last checkpoint.

So a commit is a sequential log append (fast), and the heavy random writes are deferred and batched.

### 4. Locks and Deadlocks
Writes take **locks** on the nodes and relationships they change. Two transactions that lock the same two nodes in opposite order can deadlock. Neo4j detects this and aborts one with `Neo.TransientError.Transaction.DeadlockDetected`. The prefix **`TransientError`** is the contract: *retry the whole transaction*. The official drivers' managed transactions do that for you (Lesson 9.5).

### 5. Memory: Heap vs Page Cache

| Region | Setting | Holds | Sizing rule |
| :--- | :--- | :--- | :--- |
| **JVM heap** | `server.memory.heap.initial_size`, `server.memory.heap.max_size` | Query execution state, transaction state, intermediate rows | Set both equal. Usually 4 to 16 GB. Bigger heaps pause longer |
| **Page cache** | `server.memory.pagecache.size` | Cached pages of the store files and indexes | Ideally the **store size plus growth** so the hot graph fits in RAM |
| **OS and the rest** | (what is left) | File system cache for logs, other processes | Leave at least 1 to 2 GB |

```mermaid
flowchart TB
  RAM["Server RAM"] --> HEAP["JVM heap:<br/>query & tx state"]
  RAM --> PC["Page cache:<br/>graph store & indexes"]
  RAM --> OS["OS & logs"]
  PC --> DISK["Store files<br/>on SSD"]
```

*Caption: Give the page cache enough to hold the working graph. A huge heap steals from it and adds GC pauses.*

---

## Step-by-Step Walkthrough: Measure Your Store and Get a Memory Recommendation

**Pinned Versions:** `Neo4j 5.x`, `Python 3.12+`, `neo4j 6.x`

1. Ask the server how big the store is (run in Neo4j Browser):

```cypher
CALL dbms.queryJmx('org.neo4j:instance=kernel#0,name=Store file sizes')
YIELD attributes
RETURN attributes.TotalStoreSize.value AS storeBytes;
```

2. In a shell on the server, ask for a sizing suggestion for a machine with 32 GB of RAM:

```bash
neo4j-admin server memory-recommendation --memory=32g
```

**Expected Output (shape):**
```text
server.memory.heap.initial_size=12900m
server.memory.heap.max_size=12900m
server.memory.pagecache.size=12000m
```

3. Verify the page cache is hit and not missed. After running your normal workload, check the hit ratio from Python:

```python
import os
from neo4j import GraphDatabase

URI = os.environ["NEO4J_URI"]
AUTH = (os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"])

QUERY = """
CALL dbms.queryJmx('org.neo4j:instance=kernel#0,name=Page cache')
YIELD attributes
RETURN attributes.Hits.value AS hits, attributes.Faults.value AS faults
"""

with GraphDatabase.driver(URI, auth=AUTH) as driver:
    records, _, _ = driver.execute_query(QUERY, database_="neo4j")
    hits, faults = records[0]["hits"], records[0]["faults"]
    ratio = hits / max(hits + faults, 1)
    print(f"page cache hit ratio: {ratio:.3%}")
    assert ratio > 0.98, "Working set does not fit the page cache: raise server.memory.pagecache.size"
```

> [!TIP]
> A healthy production graph has a page-cache hit ratio above about 98 to 99 percent. A low ratio with plenty of free RAM almost always means the page cache is too small.

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Heap set to most of the RAM** | Long GC pauses, slow traversals, tiny page cache | Heap 4 to 16 GB, the rest to the page cache |
| **`initial_size` different from `max_size`** | Heap resizes under load, latency spikes | Set them equal |
| **Not retrying transient errors** | Random 500s under write concurrency | Use managed transactions or retry on `TransientError` |
| **Locking nodes in different orders** | Frequent deadlocks | Always touch hot nodes in the same order, or batch by node ID |
| **Huge write transactions** | Heap pressure, long locks | Batch with `CALL { ... } IN TRANSACTIONS OF 10000 ROWS` |
| **Spinning disks** | Page faults take milliseconds | Use SSD or NVMe |

---

## Practice Exercises

### Easy: Why No Phone Book?
In one sentence, say why a 5-hop traversal on a 100 million node graph can be as fast as on a 1 000 node graph.

<details>
<summary>Show Solution</summary>

Each hop follows pointers stored on the node and relationship records, so the cost depends on the number of relationships touched, not on the total number of nodes.

</details>

### Medium: Size a Server
Your store is 22 GB and you expect 30 percent growth. The server has 64 GB of RAM. Propose heap and page cache.

<details>
<summary>Show Solution</summary>

About 22 × 1.3 ≈ 29 GB of page cache plus headroom, so `pagecache.size=32G`. Heap `max_size=initial_size=12G`. That leaves about 20 GB for the OS, logs and file system cache. Confirm with `neo4j-admin server memory-recommendation`.

</details>

### Hard: Find the Deadlock
Two jobs run: job 1 updates `(a)` then `(b)`, job 2 updates `(b)` then `(a)`. Explain why this deadlocks and give two fixes.

<details>
<summary>Show Solution</summary>

Each job holds a write lock on its first node and waits for the other. Neo4j aborts one with `DeadlockDetected`. Fix by (1) making both jobs lock in the same order, for example sorted by node ID, and (2) retrying the aborted transaction with backoff.

</details>

### Architecture: 2-Minute Interview Answer
*Prompt:* "Why are graph traversals faster than SQL joins, and when is that advantage lost?"

<details>
<summary>Show Solution</summary>

"Neo4j uses index-free adjacency: relationship records are linked to their nodes by direct pointers, so each hop is constant time per relationship and does not depend on database size. A join pays an index lookup per hop. The advantage is lost when the working set does not fit the page cache, because pointer follows become disk reads, or when a query starts from a label scan or a supernode and touches millions of relationships. Then I fix the memory split, add a selective index for the entry point, or filter by relationship type and direction."

</details>

---

## Practice Labs & Active Recall

### Lab 1: Memory Sizing & Page-Cache Hit Ratio Audit
> [!exercise]
> **Goal:** Size `heap.initial_size`, `heap.max_size`, and `pagecache.size` for a 64 GB RAM server hosting a 38 GB Neo4j store (expected to grow to 45 GB), and compute the page-cache hit ratio from JMX/metrics counters.
>
> **Concrete Input:**
> - Server RAM: `64 GB`, Store + Indexes on disk: `38 GB` (target +20% growth = `45.6 GB`)
> - Metrics snapshot: `pageCacheHits = 98,420,000`, `pageCachePageFaults = 1,580,000`
>
> **Expected Output:**
> - `server.memory.heap.initial_size=8g`
> - `server.memory.heap.max_size=8g`
> - `server.memory.pagecache.size=46g` (leaves ~10 GB for OS/kernel)
> - Hit ratio: `98,420,000 / (98,420,000 + 1,580,000) = 98.42%` (healthy, >98% target)
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```ini
> server.memory.heap.initial_size=8g
> server.memory.heap.max_size=8g
> server.memory.pagecache.size=46g
> ```
> **Why it works:** Setting `initial_size == max_size` avoids dynamic JVM heap resizing pauses, keeping the heap at 8 GB prevents multi-second GC stop-the-world freezes, and sizing the page cache to `46g` keeps the entire active store + index pages in RAM so index-free adjacency stays $O(1)$ in memory rather than faulting to SSD.
>
> </details>

### Lab 2: Preventing Deadlocks with Consistent Lock Ordering
> [!exercise]
> **Goal:** Fix a concurrent citation-update workload where Transaction A locks `W1` then `W2` while Transaction B locks `W2` then `W1`, causing `Neo.TransientError.Transaction.DeadlockDetected`.
>
> **Concrete Input:**
> - Edge batch: `[("W2", "W1"), ("W1", "W2")]` running across 8 concurrent worker threads.
>
> **Expected Output:**
> - Zero deadlocks by sorting lock targets (`min(src, dst)` before `max(src, dst)`) + wrapping in `execute_write` for automatic transient retries.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```cypher
> // Always acquire node locks in canonical ID order before updating relationships:
> WITH CASE WHEN $a < $b THEN [$a, $b] ELSE [$b, $a] END AS ordered
> MATCH (n1:Work {id: ordered[0]}), (n2:Work {id: ordered[1]})
> SET n1.touch = timestamp(), n2.touch = timestamp()
> ```
> **Why it works:** Deadlocks require a circular wait (`A -> B` and `B -> A`). Canonical ordering breaks the cycle so all threads acquire locks in the same global order.
>
> </details>

### Spot the Bug: Starved Page Cache & Label-Scan Entry
> [!exercise]
> **Find the 2 performance bugs** on a 64 GB Neo4j server with a 50 GB graph:
> ```ini
> server.memory.heap.initial_size=4g
> server.memory.heap.max_size=48g
> server.memory.pagecache.size=8g
> ```
> ```cypher
> MATCH (w:Work)-[:CITES]->(ref:Work)
> WHERE w.doi = "10.1000/xyz"   // no index on :Work(doi)
> RETURN ref.title
> ```
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **Bug 1 (`heap.max_size=48g`, `pagecache=8g`, mismatched `initial`/`max`):** Only 8 GB of a 50 GB store fits in page cache, causing ~84% page faults (SSD reads on every hop), while a 48 GB heap causes long GC freezes. **Fix:** `heap.initial_size=8g`, `heap.max_size=8g`, `pagecache.size=48g` (or `50g` if OS allows).
> 2. **Bug 2 (Unindexed `w.doi`):** Without a `UNIQUE` constraint or index on `:Work(doi)`, Neo4j performs an $O(N)$ `NodeByLabelScan` across all `:Work` nodes before ever using index-free adjacency. **Fix:** `CREATE CONSTRAINT work_doi FOR (w:Work) REQUIRE w.doi IS UNIQUE`.
>
> </details>

### What Breaks at 10x Scale? & Trace
At 10x scale (100M nodes, 500M relationships, ~120 GB store on a 64 GB server):
- **Page-cache thrashing:** Working set exceeds 48 GB page cache; hit ratio drops from `99.2%` to `78%`. At `0.15 ms` per NVMe random read, a 3-hop traversal touching 800 relationships with a 22% fault rate incurs $176 \times 0.15\text{ ms} \approx 26.4\text{ ms}$ of raw disk I/O *per query* (vs. `<1 ms` in RAM), collapsing throughput under concurrency.
- **Unbatched 500k-row transaction:** Holds all locks and transaction state in JVM heap -> `OutOfMemoryError` or 15s GC pause.
- **Production trace:** Scale RAM to >=128 GB (`pagecache=96g`, `heap=12g`) or offload analytics to a secondary, and batch bulk writes with `CALL { ... } IN TRANSACTIONS OF 2000 ROWS` so heap stays flat (<200 MB/batch) and WAL checkpoints stay smooth.

### When to Use vs. When NOT to Use Deep Memory/Storage Tuning
| Scenario | Tune Heap/PageCache & Lock Order? | Why / Anti-Pattern |
| :--- | :--- | :--- |
| **Production Neo4j >10 GB store or high-concurrency writes** | **Yes** | Prevents page-cache thrashing, GC pauses, and `DeadlockDetected` storms. |
| **Giving 75% of server RAM to JVM Heap ("more heap = faster")** | **No (anti-pattern)** | Starves the off-heap page cache and triggers multi-second JVM GC pauses. |
| **Small <500 MB dev/CI container** | **No** | Default modest settings (`heap=1g`, `pagecache=1g`) are plenty; focus on indexes first. |

### Explain Out Loud in 60s (Active Recall)
1. **Why is index-free adjacency $O(1)$ per hop, and when does it lose that advantage?**
   <details><summary>Model Answer</summary>Each node record stores direct pointers to its doubly linked relationship chain, so hop cost depends only on node degree—not total graph size. It loses that advantage when the page cache misses (pointer follows become SSD reads) or when a query starts with a label scan instead of an index seek.</details>
2. **Why does Neo4j want a modest, fixed JVM heap (`initial == max`) and a large page cache?**
   <details><summary>Model Answer</summary>The page cache holds the graph store and indexes off-heap for fast traversals, while the JVM heap only holds active query/transaction state; keeping heap modest (4–16 GB) and fixed avoids GC stop-the-world pauses and dynamic resizing.</details>
3. **How do the Write-Ahead Log (WAL) and checkpoints work together?**
   <details><summary>Model Answer</summary>Commits append sequentially and flush to the transaction log for durability, dirty pages stay in the page cache for speed, and background checkpoints periodically flush dirty pages to store files to bound crash-recovery replay time.</details>

---

## Quiz

1. What does index-free adjacency mean?
   - A) Nodes hold direct pointers to their relationships, so hops need no index lookup
   - B) The database has no indexes
   - C) Relationships are stored in a separate SQL table
   - D) Indexes are rebuilt on every query
2. Where does the durable commit point happen?
   - A) When the transaction log is flushed to disk
   - B) When the checkpoint runs
   - C) When the client disconnects
   - D) When the heap is garbage-collected
3. What should the page cache ideally be sized to?
   - A) The store size plus growth, so the hot graph fits in RAM
   - B) Exactly 1 GB
   - C) Equal to the heap
   - D) Zero
4. `Neo.TransientError.Transaction.DeadlockDetected` means:
   - A) Retry the whole transaction
   - B) The database is corrupt
   - C) The password is wrong
   - D) The index is missing
5. Why is a very large JVM heap harmful?
   - A) It takes memory from the page cache and lengthens garbage-collection pauses
   - B) Cypher forbids it
   - C) It disables ACID
   - D) It deletes indexes

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

[Take the full 16-question quiz →](/practice/quizzes/kg-neo4j-internals/)

---

## Interview questions

> [!interview]
> Why are graph traversals faster than SQL joins, and when is that advantage lost in Neo4j?

<details><summary>What a strong answer covers</summary>

- **Index-free adjacency:** Node and relationship records link via direct pointers, so each hop is $O(1)$ per relationship touched rather than an $O(\log N)$ index lookup.
- **When it is lost:** If the working set does not fit in the **page cache** (pointer follows become SSD reads), or if a query starts with a label scan or traverses an unfiltered dense supernode.
- **Fixes:** Size `server.memory.pagecache.size` for >98% hit ratio, start from one selective index seek, and filter relationships by type and direction.

</details>

> [!interview]
> A 64 GB Neo4j server with a 90 GB store and `heap.max_size=48G` is seeing 2-second queries and 8-second freezes. Diagnose and fix it.

<details><summary>What a strong answer covers</summary>

- **Diagnosis:** A 48 GB heap leaves almost no RAM for the page cache (causing constant disk faults) and triggers long JVM GC stop-the-world pauses.
- **Fix:** Set `heap.initial_size` and `heap.max_size` equal at a modest size (e.g., 8–12 GB), allocate ~40 GB to `server.memory.pagecache.size` (verified with `neo4j-admin server memory-recommendation`), and monitor page-cache hit ratio (>98%).

</details>

> [!interview]
> How does Neo4j make commits fast and crash-safe, and how should an application handle `DeadlockDetected`?

<details><summary>What a strong answer covers</summary>

- **WAL & Checkpoints:** Commits append a command batch sequentially to the transaction log and flush to disk (durable commit point), apply changes to the page cache, and defer random store writes to checkpoints.
- **Deadlocks:** Concurrent writes locking hot nodes in opposite order trigger `Neo.TransientError.Transaction.DeadlockDetected`. Applications should use managed transactions (`execute_write`) to retry `TransientError`s and lock shared nodes in a consistent order.

</details>

---

> [!cheatsheet] Inside Neo4j Internals — Master Cheat Sheet
> ### 1. Storage & Memory Rules
> - **Record Store:** Fixed-size records (position = ID arithmetic); relationships form doubly linked lists.
> - **JVM Heap (`initial == max`):** 4–16 GB for query/tx state (never give most RAM to heap).
> - **Page Cache:** Store size + growth; target `hits / (hits + faults) > 0.98`.
>
> ### 2. Transactions & Concurrency
> - **Durable Commit:** Sequential append + flush to transaction log; checkpoints flush dirty pages later.
> - **Deadlocks:** Retry `Neo.TransientError.*` via managed transactions; order hot-node locks consistently.
>
> ### 3. Tuning Checklist
> - [ ] `server.memory.heap.initial_size` equals `server.memory.heap.max_size` (4–16 GB)
> - [ ] `server.memory.pagecache.size` sized via `neo4j-admin server memory-recommendation`
> - [ ] Page-cache hit ratio verified >98% under normal workload
> - [ ] Write batches use `CALL { ... } IN TRANSACTIONS` and retry `TransientError`s

---

## Guided Project Update
- **Added:** a memory recommendation and a page-cache hit-ratio check for the OpenAlex graph, saved as `src/m9_memory_check.py`.

---

## Summary
1. Neo4j stores fixed-size node, relationship and property records, and links relationships by pointers.
2. Indexes find the starting node. Traversals follow pointers.
3. A commit is a flushed log append. Checkpoints write store files later.
4. Give the page cache the graph, keep the heap modest, and retry transient errors.

---

## Glossary
- **Index-free adjacency:** Each node record points to its relationships, so a hop needs no index lookup.
- **Page cache:** Memory that holds pages of the store files and indexes.
- **Checkpoint:** A flush of changed pages to the store files, so crash recovery replays less log.
- **Transient error:** An error class that is safe to retry, such as a deadlock.

---

## Next Lesson
In [Lesson 9.2: Graph Data Science, Projections and Algorithm Modes](../02-graph-data-science-projections-and-algorithm-modes/README.md), you will run graph algorithms on an in-memory copy of your graph.

---

## Further Reading
- [Neo4j Operations Manual: Memory configuration](https://neo4j.com/docs/operations-manual/current/performance/memory-configuration/) — Neo4j Official Documentation
- [Neo4j Operations Manual: Transaction logs](https://neo4j.com/docs/operations-manual/current/database-internals/transaction-logs/) — Neo4j Official Documentation
- [Neo4j Developer Blog: Understanding graph storage](https://neo4j.com/blog/) — Neo4j Blog
