---
title: "1.1 Comparing Relational, Document, and Graph Data Models"
seo_title: "Relational vs Document vs Graph Data Models (Lesson 1.1)"
description: "Compare SQL tables, JSON document stores, and graph databases on multi-hop queries, schema evolution, and real-world engineering trade-offs."
slug: "relational-document-and-graph-models"
primary_keyword: "relational vs document vs graph database"
secondary_keywords:
  - "sql joins vs graph traversal"
  - "when to use a graph database"
  - "knowledge graph data models"
  - "multi-hop query performance"
difficulty: "Beginner"
reading_time: "25 min"
prerequisites:
  - "0.1"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
---

# 1.1 · Comparing Relational, Document, and Graph Data Models

Suppose you are building an internal developer portal that answers: *"If Microservice A goes down, which customer-facing checkout flows break—even three or four service hops away?"* In PostgreSQL, you store services in a `services` table and calls in a `service_dependencies` junction table. Finding 1-hop dependencies is easy; finding 4-hop blast radiuses requires recursive CTEs (`WITH RECURSIVE`), careful cycle guards, and repeated index lookups as the table grows.

Every database model optimizes for a different shape of question. **Relational databases** optimize for tabular transactions and set-based aggregates; **Document databases** optimize for self-contained hierarchical payloads (like an order with its line items); and **Graph databases** optimize for connected traversals where relationships are first-class citizens.

In this lesson, you will compare all three models concretely—and simulate in Python why multi-hop traversals behave so differently across them.

---

## Learning Objectives

- Compare SQL joins, JSON documents, and graph traversals on multi-hop queries.
- Evaluate when a graph database outperforms or underperforms relational tables.

---

## Prerequisites

- [Lesson 0.1: Course Roadmap, Learning Tracks, and Guided Project Overview](../../00-environment-setup/01-course-roadmap-and-guided-project/README.md) — Python `3.12+` workspace ready.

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

```mermaid
flowchart LR
  subgraph Relational["Relational (JOIN at Read Time)"]
    T1["authors"] -.->|"FK join"| T2["authorships"] -.->|"FK join"| T3["works"]
  end
  subgraph Graph["Graph (Direct Edge Pointer)"]
    A["Author: Ada"] -->|"AUTHORED"| W["Work: Paper 1"]
  end
```

*Caption: Relational tables resolve connections via foreign-key joins at query time, whereas graph models store direct typed relationships.*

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

## Quiz

1. Which workload is **least** suited for a graph database?
   - A) Fraud-ring detection across 4 hops
   - B) Summing monthly payroll tax across 100,000 flat employee rows
   - C) Shortest citation path between two papers
   - D) Impact analysis across microservice dependencies
2. Why can recursive CTEs in SQL slow down on deep graphs?
   - A) SQL does not support integers
   - B) Each hop performs repeated index/table joins across growing intermediate sets
   - C) SQL cannot store strings
   - D) Graphs cannot have cycles
3. What is the main strength of a Document database?
   - A) Cross-document multi-hop joins
   - B) Reading/writing a self-contained nested entity in one operation
   - C) OWL 2 logical inference
   - D) Automatic SHACL validation
4. Which data model treats relationships as first-class stored elements?
   - A) Relational
   - B) Document
   - C) Graph
   - D) Key-Value
5. When analyzing OpenAlex co-authorship across 3+ hops, which representation avoids scanning all rows per hop?
   - A) Unindexed CSV
   - B) Direct adjacency / graph edges
   - C) Base64 blobs
   - D) Plain text logs

<details>
<summary>Show Answer Key</summary>

1. **B** — Flat tabular aggregations belong in SQL/columnar engines.
2. **B** — Repeated join work grows quickly with hop depth and fan-out.
3. **B** — Document stores excel at aggregate/nested payloads.
4. **C** — Graph models store relationships directly.
5. **B** — Adjacency pointers inspect only connected neighbors.

</details>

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

---

## BIBLE UPDATE
- **Lesson:** `1.1 — Comparing Relational, Document, and Graph Data Models` — Contrasted SQL, Document, and Graph models with a Python 2-hop benchmark helper.
- **New Glossary Entries:** `Relational Data Model`, `Document Data Model`, `Graph Data Model`, `Recursive CTE`.
- **Project Schema & State:** `src/m1_compare_models.py` added.
- **Technical Decisions:** None.
- **Verification Items:** None.
