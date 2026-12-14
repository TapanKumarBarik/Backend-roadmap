# 1.1 · Comparing Relational, Document, and Graph Data Models

<!-- hero: hld -->
**Track 01: Foundations of Graphs & Knowledge Representation · Lesson 1 of 6** · Prerequisites: [Lesson 0.1: Course Roadmap, Learning Tracks, and Guided Project Overview](../../00-environment-setup/01-course-roadmap-and-guided-project/README.md)

> [!sixty]
> 1. **Every data model optimizes a different query shape.** Relational tables excel at tabular transactions and set aggregates; Document stores excel at self-contained nested payloads; Graph databases excel at multi-hop traversals.
> 2. **SQL pays a join tax on deep hops.** Finding 3–6 hop blast radiuses or citation paths in PostgreSQL requires recursive CTEs (`WITH RECURSIVE`), cycle guards, and repeated global index lookups.
> 3. **Document stores struggle with cross-document reverse hops.** Embedded ID arrays (`"authors": ["a1", "a2"]`) still require inverted indexes or expensive `$graphLookup` scans for reverse queries.
> 4. **Graphs make relationships first-class citizens.** Direct adjacency pointers let traversals touch only the visited neighborhood rather than scanning whole tables.
> 5. **Real systems are polyglot.** Keep flat accounting ledgers and append-only logs in SQL/columnar engines; use graphs where relationship patterns and hop depth drive value.

Suppose you are building an internal developer portal that answers: *"If Microservice A goes down, which customer-facing checkout flows break—even three or four service hops away?"* In PostgreSQL, you store services in a `services` table and calls in a `service_dependencies` junction table. Finding 1-hop dependencies is easy; finding 4-hop blast radiuses requires recursive CTEs (`WITH RECURSIVE`), careful cycle guards, and repeated index lookups as the table grows.

Every database model optimizes for a different shape of question. **Relational databases** optimize for tabular transactions and set-based aggregates; **Document databases** optimize for self-contained hierarchical payloads (like an order with its line items); and **Graph databases** optimize for connected traversals where relationships are first-class citizens.

In this lesson, you will compare all three models concretely—and simulate in Python why multi-hop traversals behave so differently across them.

---

## Roadmap

After this lesson, you will be able to:
- Compare SQL joins, JSON documents, and graph traversals on multi-hop queries.
- Quantify the multi-hop traversal advantage of direct adjacency over relational junction-table scans in Python.
- Evaluate when a graph database outperforms or underperforms relational and document stores.

> [!key]
> Use **Relational** for ACID tabular transactions, **Document** for self-contained nested trees, and **Graph** when multi-hop traversals and relationship patterns are central to your queries.

---

## Core Concepts

### 1. Relational Data Model
- **Formal Definition (Codd, 1970):** A data model organizing facts into mathematical relations (tables) of fixed columns (attributes) and rows (tuples), linked across tables via primary keys and foreign keys.
- **Plain-English Explanation:** Data lives in strict spreadsheets; connections between rows are recomputed at query time by matching IDs (`JOIN`).
- **Real-World Use:** Financial ledgers, payroll, inventory balances, and **ACID** *(Atomicity, Consistency, Isolation, Durability—all-or-nothing safe transactions)* systems.
- **Maturity:** **Widely used in industry.**

### 2. Document Data Model
- **Plain-English Explanation:** Data is stored as self-contained nested JSON/BSON trees (documents). Everything about an entity—like a blog post and its comments—can be read in one disk fetch.
- **Limitation:** Cross-document references (like citation networks where Paper A cites Paper B, which cites Paper C) still require application-level lookups or `$graphLookup` scans.
- **Maturity:** **Widely used in industry.**

### 3. Graph Data Model
- **Plain-English Explanation:** Entities (**nodes**) and connections (**edges**) are stored directly as connected structures. Traversing from a node to its neighbors does not require scanning a global foreign-key index.
- **Analogy:** Relational is a filing cabinet with cross-reference slips; Document is a folder holding all pages for one case; Graph is a corkboard with yarn directly connecting related pins.
- **Maturity:** **Widely used in industry.**

> [!model]
> **The Join Tax vs. Direct Adjacency:** A relational `JOIN` probes an index of size $O(\log N)$ at every hop and multiplies intermediate row sets. Direct adjacency follows pointers in $O(1)$ per edge, so traversal cost depends on local branching factor rather than total database size.

> [!pitfall]
> **Graph-Everything Syndrome:** Moving flat payroll tables, append-only logs, or simple key-value CRUD into a graph database adds operational complexity with zero traversal benefit. Always match the model to the query shape.

---

## Model Comparison

| Dimension | Relational (SQL) | Document (JSON) | Graph (LPG / RDF) |
| :--- | :--- | :--- | :--- |
| **Primary Unit** | Row in a table | Nested JSON document | Node + Edge (or RDF Triple) |
| **Relationships** | Foreign keys + `JOIN`s | Embedded arrays or ID refs | First-class pointers / triples |
| **Multi-Hop Queries (3–6 hops)** | Recursive CTEs; cost grows with index size | Awkward; multiple round-trips | Fast, natural pattern matching |
| **Schema Flexibility** | Strict DDL (`ALTER TABLE`) | Schemaless / JSON Schema | Flexible labels + optional constraints/SHACL |
| **When NOT to Use Graph** | Simple tabular reporting, accounting sums, flat time-series | Self-contained CRUD payloads with no cross-entity hops | — |

---

## Visual Diagram

#### Relational (JOIN at Read Time)

```mermaid
flowchart LR
  T1["authors"] -.->|"FK join"| T2["authorships"] -.->|"FK join"| T3["works"]
```

#### Graph (Direct Edge Pointer)

```mermaid
flowchart LR
  A["Author: Ada"] -->|"AUTHORED"| W["Work: Paper 1"]
```

*Caption: Relational tables resolve connections via foreign-key joins at query time, whereas graph models store direct typed relationships.*

<!-- play: kg-traversal -->

---

## Hands-On Walkthrough: Multi-Hop Cost in Python

**Pinned Versions:** `Python 3.12+`

Create `src/m1_compare_models.py` to compare finding 2-hop co-authors in a relational-style lookup table vs. a direct adjacency graph:

```python
from collections import defaultdict


# 1. Relational representation: junction rows (author_id, work_id)
AUTHORSHIPS = [
    ("a1", "w1"), ("a2", "w1"),
    ("a2", "w2"), ("a3", "w2"),
    ("a3", "w3"), ("a4", "w3"),
]


def two_hop_relational(rows: list[tuple[str, str]], start_author: str) -> set[str]:
    # Simulates scanning/joining junction rows repeatedly
    works_of_start = {w for a, w in rows if a == start_author}
    coauthors_1hop = {a for a, w in rows if w in works_of_start and a != start_author}
    works_1hop = {w for a, w in rows if a in coauthors_1hop}
    coauthors_2hop = {
        a for a, w in rows
        if w in works_1hop and a != start_author and a not in coauthors_1hop
    }
    return coauthors_2hop


# 2. Graph representation: direct adjacency list
def build_graph(rows: list[tuple[str, str]]) -> dict[str, set[str]]:
    adj: dict[str, set[str]] = defaultdict(set)
    by_work: dict[str, list[str]] = defaultdict(list)
    for author, work in rows:
        by_work[work].append(author)
    for authors in by_work.values():
        for u in authors:
            for v in authors:
                if u != v:
                    adj[u].add(v)
    return adj


def two_hop_graph(adj: dict[str, set[str]], start: str) -> set[str]:
    hop1 = adj[start]
    hop2 = {nbr for u in hop1 for nbr in adj[u]}
    return hop2 - hop1 - {start}


if __name__ == "__main__":
    print("Relational 2-hop:", two_hop_relational(AUTHORSHIPS, "a1"))
    graph = build_graph(AUTHORSHIPS)
    print("Graph 2-hop:     ", two_hop_graph(graph, "a1"))
```

**Expected Output:**
```text
Relational 2-hop: {'a3'}
Graph 2-hop:      {'a3'}
```

---

## Common Mistakes

1. **Mistake:** Moving every table into a graph database just because graphs are trendy.
   - **Fix:** Keep flat logs, billing ledgers, and simple CRUD documents in SQL/Document stores; use graphs where **connections and multi-hop paths** are central.
2. **Mistake:** Storing comma-separated IDs inside a document array and expecting fast reverse lookups.
   - **Fix:** Reverse queries ("who cites this paper?") require either inverted indexes or a graph edge.
3. **Mistake:** Ignoring cycle guards in recursive SQL CTEs.
   - **Fix:** Citation or dependency cycles cause infinite loops unless `CYCLE` / visited tracking is added.

---

## Practice Exercises

### Easy: Document Nesting Trap
Given `work = {"id": "w1", "authors": ["a1", "a2"]}`, write a Python function `works_by_author(works, author_id)` and explain its time complexity when there are $N$ works.

<details>
<summary>Show Solution</summary>

```python
def works_by_author(works: list[dict], author_id: str) -> list[str]:
    return [w["id"] for w in works if author_id in w["authors"]]
```
Without an inverted index, scanning all $N$ documents is $O(N \times \text{avg\_authors})$.

</details>

### Medium: $k$-Hop BFS in Python
Generalize `two_hop_graph(adj, start)` into `k_hop_neighbors(adj, start, k)` using a queue (`collections.deque`) and a `visited` set.

<details>
<summary>Show Solution</summary>

```python
from collections import deque


def k_hop_neighbors(adj: dict[str, set[str]], start: str, k: int) -> set[str]:
    visited = {start}
    q = deque([(start, 0)])
    result = set()
    while q:
        node, dist = q.popleft()
        if dist == k:
            continue
        for nbr in adj.get(node, ()):
            if nbr not in visited:
                visited.add(nbr)
                result.add(nbr)
                q.append((nbr, dist + 1))
    return result
```

</details>

### Challenging: Hybrid Architecture Sketch
Explain how an e-commerce backend combines PostgreSQL (orders/payments), Document JSON (product catalog), and a Graph DB (recommendations/fraud).

<details>
<summary>Show Solution</summary>

- **PostgreSQL:** ACID payment transactions, inventory locking, and invoices.
- **Document Store / Search:** Rich nested product specs and full-text facets.
- **Graph DB:** Multi-hop co-purchase recommendations, shared-device fraud rings, and category taxonomy traversal.

</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise] Lab 1: Benchmark 3-Hop Relational Join vs. Direct Adjacency
> **Goal:** Extend `src/m1_compare_models.py` to compute **3-hop** co-authors on a synthetic 2,000-authorship dataset and count how many row/edge inspections each approach performs.
>
> **Input:** A chain/mesh of 1,000 authors and 1,000 works (`2,000` `(author, work)` pairs), querying 3 hops from `"a1"`.
>
> **Expected Output:**
> ```text
> Relational row scans: ~6,000+ (3 full passes over rows)
> Graph adjacency ops:  ~6–20 (only visited neighborhood)
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Count iterations in a 3-hop relational filter vs. a 3-hop BFS on `adj`:
>    ```python
>    # Relational: each hop scans the full junction list (3 * len(rows))
>    # Graph: BFS visits only nodes within distance <= 3
>    def three_hop_graph(adj: dict[str, set[str]], start: str) -> tuple[set[str], int]:
>        visited = {start}
>        frontier = {start}
>        ops = 0
>        for _ in range(3):
>            nxt = set()
>            for u in frontier:
>                for v in adj[u]:
>                    ops += 1
>                    if v not in visited:
>                        visited.add(v)
>                        nxt.add(v)
>            frontier = nxt
>        return visited - {start}, ops
>    ```
> 2. **Why it works:** Even as total rows scale to millions, `ops` in `three_hop_graph` depends only on the local degree of visited nodes, whereas unindexed/recursive junction scans scale with total table size.
>
> </details>

> [!exercise] Lab 2: Spot the SQL Recursive CTE Cycle Trap
> **Goal:** Write a SQL `WITH RECURSIVE` query for paper citations and observe why missing a `CYCLE` / path guard causes infinite recursion when `W1 -> W2 -> W1` exists.
>
> **Input:** Edges `("W1", "W2"), ("W2", "W3"), ("W3", "W1")` in a `citations(src, dst)` table.
>
> **Expected Output:**
> - **Without cycle guard:** Infinite loop (hits `max_recursion_depth` / statement timeout).
> - **With cycle guard (`NOT dst = ANY(path)` or PostgreSQL `CYCLE`):** Terminates cleanly with `['W1', 'W2', 'W3']`.
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Safe PostgreSQL recursive CTE with path array check:
>    ```sql
>    WITH RECURSIVE cite_path(node, path) AS (
>      SELECT 'W1'::text, ARRAY['W1'::text]
>      UNION ALL
>      SELECT c.dst, p.path || c.dst
>      FROM cite_path p
>      JOIN citations c ON c.src = p.node
>      WHERE NOT (c.dst = ANY(p.path))
>        AND array_length(p.path, 1) < 5
>    )
>    SELECT * FROM cite_path;
>    ```
> 2. **Why it works:** Tracking `path` (and capping depth) prevents revisiting `W1` when a dirty citation cycle exists.
>
> </details>

### Spot the Bug Challenge

Diagnose what is broken in this Python `k_hop_neighbors` implementation:

```python
from collections import deque

def k_hop_neighbors(adj: dict[str, set[str]], start: str, k: int) -> set[str]:
    q = deque([(start, 0)])
    result = set()
    while q:
        node, dist = q.popleft()
        if dist == k:
            continue
        for nbr in adj.get(node, ()):
            result.add(nbr)
            q.append((nbr, dist + 1))
    return result
```

<details>
<summary>Show Diagnosis & Fix</summary>

1. **Bug 1 (Missing `visited` set):** On any graph with a cycle (`a1 -- a2 -- a1`), `a1` and `a2` bounce back and forth into `q` exponentially (`O(d^k)` redundant work), and `start` itself gets added to `result`.
2. **Bug 2 (No `visited` check before `q.append`):** Even in a DAG, diamond paths (`A -> B -> D` and `A -> C -> D`) enqueue `D` multiple times.
3. **Fix:** Initialize `visited = {start}` and only add/enqueue `nbr` when `nbr not in visited`.

</details>

### What Breaks at 10x Scale? & Trace

Suppose your OpenAlex dataset grows **10x** from **100k** authorships to **1M** authorships (or **10M** in production) with an average branching factor of **15 co-authors**:

1. **SQL `WITH RECURSIVE` Join Explosion:**
   - Hop 1: 15 rows -> 15 index probes
   - Hop 2: 225 rows -> 225 index probes
   - Hop 3: 3,375 rows -> 3,375 index probes
   - Hop 4: **50,625 rows** -> 50,625 global B-Tree probes (`O(log N)` each) + massive sort/hash temp buffers. At 10x table size, B-Tree pages spill out of `shared_buffers`, causing disk I/O spikes and 10–30s timeouts.
2. **Document Store Reverse Lookup:** Scanning 1M JSON documents without an inverted index on `authors[]` reads gigabytes of BSON/JSON per query.
3. **Trace:** `4-Hop Query -> Exponential Frontier (50k+ rows) -> 50k Global B-Tree Probes -> Buffer Spill & Timeout`.

### When to Use vs. When NOT to Use Graph vs. Relational vs. Document

| Workload / Query Shape | Best Model | Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| ACID financial ledgers, payroll, `SUM`/`GROUP BY` reporting | **Relational (SQL)** | Moving flat accounting tables into Neo4j |
| Self-contained nested payloads fetched by primary ID | **Document (JSON)** | Normalizing every nested field into 12 SQL tables or graph nodes |
| 3–6 hop traversals, fraud rings, blast radius, GraphRAG | **Graph (LPG / RDF)** | Deep `WITH RECURSIVE` SQL joins or unindexed `$graphLookup` |
| Mixed transactional + connected intelligence | **Polyglot (SQL + Graph)** | Forcing one database to do both poorly |

### Explain Out Loud in 60s (Active Recall)

1. **Why does a SQL `JOIN` pay a "join tax" on 4-hop queries that Neo4j avoids?**
   <details>
   <summary>Model Answer</summary>

   Every hop in SQL probes a global B-Tree index (`O(log N)`) and joins growing intermediate row sets. A native graph database stores direct physical pointers (index-free adjacency) on each node, so following an edge is `O(1)` relative to total database size.
   </details>

2. **What is the Document model's blind spot for connected data?**
   <details>
   <summary>Model Answer</summary>

   Document stores excel at reading a single nested entity (like a paper and its metadata) in one fetch, but reverse queries ("find all papers by author X" or 3-hop co-authorship) require scanning documents or maintaining secondary inverted indexes.
   </details>

3. **When is a Graph database the WRONG choice?**
   <details>
   <summary>Model Answer</summary>

   When your workload is flat tabular accounting, strict ACID financial ledgers, append-only time-series/event logs, or wide-column aggregations (`SUM`/`AVG` over billions of rows) with no multi-hop traversals.
   </details>

---

## Interview questions

> [!interview]
> **When does a Graph Database significantly outperform a Relational Database (and when doesn't it)?**  
> Graph databases outperform SQL when queries traverse 3+ hops across many-to-many relationships (fraud rings, dependency blast radius, citation paths, recommendations) because they avoid repeated global index joins. SQL outperforms graphs on flat tabular aggregations (`SUM`/`GROUP BY` over millions of rows) and strict ACID accounting ledgers.

> [!interview]
> **Why do Document Databases (like MongoDB) struggle with reverse multi-hop queries?**  
> Document stores optimize for reading one self-contained nested tree by document ID. Storing foreign IDs in an embedded array (`authors: ["a1", "a2"]`) still requires scanning or maintaining secondary/inverted indexes to answer reverse queries ("all works by `a1`") and multi-hop joins.

> [!interview]
> **What happens if you run a recursive CTE (`WITH RECURSIVE`) in SQL over a citation or dependency graph that has cycles?**  
> Without an explicit cycle guard (`CYCLE` clause or path array check), the recursive query can loop infinitely or blow up intermediate result sets. Graph traversals track visited nodes/paths natively.

---

## Quiz

Test your understanding with these 5 quick questions, or take the full [16-question Relational, Document, and Graph Models Quiz](/practice/quizzes/kg-relational-document-and-graph-models/).

<details>
<summary><strong>1. Which workload is least suited for a graph database?</strong></summary>

Summing monthly payroll tax across 100,000 flat employee rows—flat tabular aggregations belong in SQL or columnar engines.
</details>

<details>
<summary><strong>2. Why can recursive CTEs in SQL slow down on deep graphs?</strong></summary>

Each hop performs repeated index/table joins across growing intermediate sets.
</details>

<details>
<summary><strong>3. What is the main strength of a Document database?</strong></summary>

Reading and writing a self-contained nested entity (e.g., an order with line items) in a single operation.
</details>

<details>
<summary><strong>4. Which data model treats relationships as first-class stored elements?</strong></summary>

The **Graph** data model (LPG or RDF).
</details>

<details>
<summary><strong>5. When analyzing OpenAlex co-authorship across 3+ hops, which representation avoids scanning all rows per hop?</strong></summary>

Direct adjacency / graph edges.
</details>

---

> [!cheatsheet] Relational vs. Document vs. Graph — Master Cheat Sheet
> ### 1. Model Selection Matrix
> - **Relational (SQL):** Tabular ACID transactions, `SUM`/`GROUP BY` reporting, fixed schemas.
> - **Document (JSON):** Self-contained hierarchical payloads fetched by primary ID.
> - **Graph (LPG / RDF):** 3+ hop traversals, pathfinding, entity networks, and semantic reasoning.
>
> ### 2. Multi-Hop Traps
> - **SQL:** `WITH RECURSIVE` needs explicit cycle guards and pays an index-join tax per hop.
> - **Document:** Embedded ID arrays need inverted indexes for reverse lookups.
>
> ### 3. Architecture Checklist
> - [ ] Identified which entities need ACID tabular storage vs. multi-hop graph traversal
> - [ ] Verified `k_hop_neighbors` uses a `visited` set to prevent infinite loops
> - [ ] Run `python src/m1_compare_models.py` cleanly

---

## Guided Project Update
- **Added:** `src/m1_compare_models.py` comparing relational junction-row scans vs. graph adjacency traversal on authorship data.

---

## Summary
1. Relational, Document, and Graph models optimize for **tables**, **nested trees**, and **connected networks**, respectively.
2. Multi-hop queries (3+ hops) expose the join tax in relational and document models.
3. Graph databases shine when **traversal depth and relationship patterns** drive the product.
4. Do not force flat accounting or append-only logs into a graph database.
5. Real architectures are often **polyglot**, pairing SQL for transactions with Graphs for connected intelligence.

---

## Glossary
- **Relational Data Model:** Organizing data into normalized tables linked by primary and foreign keys.
- **Document Data Model:** Storing self-contained, nested tree structures (such as JSON) keyed by document ID.
- **Graph Data Model:** Representing domain data directly as interconnected nodes and relationships.
- **Recursive CTE:** A SQL `WITH RECURSIVE` query that repeatedly joins a table to itself to traverse hierarchies or paths.

---

## Next Lesson
In [Lesson 1.2: Graph Theory Fundamentals](../02-graph-theory-fundamentals/README.md), you will learn the mathematical building blocks behind every graph system: directed edges, weights, degree distributions, paths, and cycles.

---

## Further Reading
- *A Relational Model of Data for Large Shared Data Banks* — E. F. Codd (1970)
- [Neo4j Graph Data Modeling Guide](https://neo4j.com/docs/getting-started/current/data-modeling/) — Neo4j Official Documentation
