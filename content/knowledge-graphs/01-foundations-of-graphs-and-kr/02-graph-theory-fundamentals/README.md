---
title: "1.2 Graph Theory Fundamentals: Nodes, Edges, Paths, and Connectivity"
seo_title: "Graph Theory Fundamentals for Knowledge Graphs (Lesson 1.2)"
description: "Master nodes, directed and weighted edges, degree centrality, paths, cycles, and connected components with runnable Python examples."
slug: "graph-theory-fundamentals"
primary_keyword: "graph theory fundamentals"
secondary_keywords:
  - "directed vs undirected graph"
  - "in-degree out-degree"
  - "connected components"
  - "dag citation graph"
difficulty: "Beginner"
reading_time: "30 min"
prerequisites:
  - "1.1"
last_updated: "2026-11-30"
pinned_versions:
  python: "3.12+"
---

# 1.2 · Graph Theory Fundamentals: Nodes, Edges, Paths, and Connectivity

When a social network suggests *"People you may know,"* when Google Maps routes around traffic, or when a citation graph identifies a foundational paper, every one of those features relies on basic **graph theory**. Without knowing the difference between **directed** and **undirected** edges, **in-degree** vs. **out-degree**, or **cycles** vs. **DAGs**, it is easy to write graph queries that hang in infinite loops or miscount influence.

In this lesson, you will build intuition for the core mathematical vocabulary of graphs and compute degree, shortest paths, and connected components in Python.

---

## Learning Objectives

- Define directed, undirected, weighted, and multigraph structures.
- Compute node degree, shortest paths, and connected components on sample data.

---

## Prerequisites

- [Lesson 1.1: Comparing Relational, Document, and Graph Data Models](../01-relational-document-and-graph-models/README.md).

---

## Core Concepts

### 1. Graph $G = (V, E)$
- **Formal Definition:** A graph $G = (V, E)$ consists of a finite set of **vertices** (or **nodes**) $V$ and a set of **edges** (or **relationships**) $E$ connecting pairs of vertices.
- **Graph Variants:**
  - **Undirected Graph:** Edges are symmetric (`{u, v}`), e.g., *Co-authored with*.
  - **Directed Graph (Digraph):** Edges have direction `(u -> v)`, e.g., *Paper A cites Paper B*.
  - **Weighted Graph:** Edges carry a numeric weight $w(e)$, e.g., *collaboration count = 5* or *latency = 12 ms*.
  - **Multigraph:** Multiple distinct edges allowed between the same pair of nodes (e.g., Alice both `AUTHORED` and `REVIEWED` Paper 1). Both Neo4j LPGs and RDF graphs are **directed labeled multigraphs**.
- **Maturity:** **Foundational mathematics used across all graph engines.**

### 2. Degree, In-Degree, and Out-Degree
- **Plain-English Explanation:**
  - **Degree:** Total number of edges connected to a node.
  - **In-Degree ($\deg^-$):** Incoming edges pointing *to* a node (in OpenAlex, **citation count**!).
  - **Out-Degree ($\deg^+$):** Outgoing edges leaving a node (in OpenAlex, **reference list length**!).

### 3. Paths, Cycles, DAGs, and Connected Components
- **Path:** A sequence of vertices $(v_0, v_1, \dots, v_k)$ where each consecutive pair is connected by an edge. **Path length** is $k$ (the number of edges).
- **Cycle:** A path starting and ending at the same vertex ($v_0 = v_k$).
- **DAG (Directed Acyclic Graph):** A directed graph with **no cycles** (e.g., ideal paper citation timelines or task dependency trees).
- **Connected Component:** A maximal subgraph in which every pair of nodes is reachable from one another (ignoring edge direction = *weakly connected*; respecting direction = *strongly connected*).

---

## Graph Types Compared

| Type | Edge Symmetry | Multiple Edges Allowed? | Example in Knowledge Graphs |
| :--- | :--- | :--- | :--- |
| **Simple Undirected** | Symmetric | No | Co-authorship network |
| **Directed (Digraph)** | Asymmetric (`u -> v`) | No | Citation network (`CITES`) |
| **Weighted Graph** | Either | Optional | Co-authorship strength (`weight = 4`) |
| **Directed Labeled Multigraph** | Asymmetric + Typed | Yes | **Neo4j & RDF** (`REVIEWED`, `AUTHORED`) |

---

## Visual Diagram

```mermaid
flowchart LR
  W1["Work 1<br/>(in-deg: 2, out-deg: 1)"] -->|"CITES"| W3["Work 3<br/>(in-deg: 1, out-deg: 0)"]
  W2["Work 2<br/>(in-deg: 0, out-deg: 2)"] -->|"CITES"| W1
  W2 -->|"CITES"| W3
  W4["Work 4 (Isolated Component)"] -->|"CITES"| W1
```

*Caption: A directed citation graph showing in-degree (citations received) vs. out-degree (references made).*

---

## Hands-On Walkthrough: Compute Graph Metrics in Python

**Pinned Versions:** `Python 3.12+`

Create `src/m1_graph_theory.py`:

```python
from collections import defaultdict, deque

EDGES = [
    ("W2", "W1"),
    ("W2", "W3"),
    ("W1", "W3"),
    ("W4", "W1"),
    ("W5", "W6"),  # Separate component
]


def compute_degrees(edges: list[tuple[str, str]]) -> dict[str, dict[str, int]]:
    deg: dict[str, dict[str, int]] = defaultdict(lambda: {"in": 0, "out": 0})
    for u, v in edges:
        deg[u]["out"] += 1
        deg[v]["in"] += 1
    return dict(deg)


def shortest_path(edges: list[tuple[str, str]], start: str, goal: str) -> list[str] | None:
    adj: dict[str, list[str]] = defaultdict(list)
    for u, v in edges:
        adj[u].append(v)

    q = deque([[start]])
    visited = {start}
    while q:
        path = q.popleft()
        node = path[-1]
        if node == goal:
            return path
        for nbr in adj[node]:
            if nbr not in visited:
                visited.add(nbr)
                q.append([*path, nbr])
    return None


def connected_components(edges: list[tuple[str, str]]) -> list[set[str]]:
    undirected: dict[str, set[str]] = defaultdict(set)
    for u, v in edges:
        undirected[u].add(v)
        undirected[v].add(u)

    seen: set[str] = set()
    comps: list[set[str]] = []
    for node in undirected:
        if node in seen:
            continue
        comp = set()
        q = deque([node])
        seen.add(node)
        while q:
            cur = q.popleft()
            comp.add(cur)
            for nbr in undirected[cur]:
                if nbr not in seen:
                    seen.add(nbr)
                    q.append(nbr)
        comps.append(comp)
    return comps


if __name__ == "__main__":
    print("Degrees:", compute_degrees(EDGES))
    print("Shortest W4 -> W3:", shortest_path(EDGES, "W4", "W3"))
    print("Components:", connected_components(EDGES))
```

**Expected Output:**
```text
Degrees: {'W2': {'in': 0, 'out': 2}, 'W1': {'in': 2, 'out': 1}, 'W3': {'in': 2, 'out': 0}, 'W4': {'in': 0, 'out': 1}, 'W5': {'in': 0, 'out': 1}, 'W6': {'in': 1, 'out': 0}}
Shortest W4 -> W3: ['W4', 'W1', 'W3']
Components: [{'W2', 'W1', 'W3', 'W4'}, {'W5', 'W6'}]
```

---

## Common Mistakes

1. **Mistake:** Omitting a `visited` set in BFS/DFS on a graph with cycles.
   - **What you will observe:** Infinite loop or `RecursionError`.
   - **Fix:** Always track visited nodes (or visited edges when walking every edge once).
2. **Mistake:** Confusing **in-degree** with **out-degree** in directed graphs.
   - **Fix:** Always read arrow direction explicitly (`(Paper)-[:CITES]->(CitedPaper)` means `in-degree` = citations received).
3. **Mistake:** Assuming a real-world citation graph is always a strict DAG.
   - **Fix:** Simultaneous preprints or data errors can create 2-node citation cycles—always guard traversals!

---

## Practice Exercises

### Easy: Find Most-Cited Work
Using `compute_degrees(EDGES)`, write a one-liner returning the node with the highest `in`-degree.

<details>
<summary>Show Solution</summary>

```python
degs = compute_degrees(EDGES)
top = max(degs.items(), key=lambda item: item[1]["in"])
print(top)
```

</details>

### Medium: Cycle Detector
Write `has_cycle(edges)` for a directed graph using 3-color DFS (`0=unvisited`, `1=visiting`, `2=done`).

<details>
<summary>Show Solution</summary>

```python
from collections import defaultdict


def has_cycle(edges: list[tuple[str, str]]) -> bool:
    adj: dict[str, list[str]] = defaultdict(list)
    nodes = set()
    for u, v in edges:
        adj[u].append(v)
        nodes.update((u, v))
    state = {n: 0 for n in nodes}

    def dfs(u: str) -> bool:
        state[u] = 1
        for v in adj[u]:
            if state[v] == 1 or (state[v] == 0 and dfs(v)):
                return True
        state[u] = 2
        return False

    return any(state[n] == 0 and dfs(n) for n in nodes)
```

</details>

### Challenging: Weighted Shortest Path (Dijkstra)
Given weighted edges `(u, v, cost)`, implement `dijkstra(edges, start, goal)` using `heapq`.

<details>
<summary>Show Solution</summary>

```python
from collections import defaultdict
import heapq


def dijkstra(edges: list[tuple[str, str, int]], start: str, goal: str) -> int | None:
    adj: dict[str, list[tuple[str, int]]] = defaultdict(list)
    for u, v, w in edges:
        adj[u].append((v, w))
    pq = [(0, start)]
    best = {start: 0}
    while pq:
        cost, u = heapq.heappop(pq)
        if u == goal:
            return cost
        if cost > best.get(u, float("inf")):
            continue
        for v, w in adj[u]:
            nc = cost + w
            if nc < best.get(v, float("inf")):
                best[v] = nc
                heapq.heappush(pq, (nc, v))
    return None
```

</details>

---

## Quiz

1. In `(PaperA)-[:CITES]->(PaperB)`, what does `PaperB`'s **in-degree** measure?
   - A) Number of papers `PaperB` cites
   - B) Number of papers citing `PaperB`
   - C) Number of authors on `PaperB`
   - D) Length of `PaperB`'s abstract
2. Which structure best describes both Neo4j LPGs and RDF graphs?
   - A) Undirected simple tree
   - B) Directed labeled multigraph
   - C) Binary heap
   - D) Unordered array
3. What is a **DAG**?
   - A) A graph with at least one self-loop
   - B) A directed graph containing no cycles
   - C) An undirected complete graph
   - D) A disconnected graph
4. What prevents infinite loops when traversing graphs that may contain cycles?
   - A) Disabling recursion
   - B) Maintaining a `visited` set
   - C) Removing all labels
   - D) Using floats instead of ints
5. Two nodes in different **connected components** have:
   - A) Path length 1
   - B) No path connecting them
   - C) Equal in-degree
   - D) A self-loop

<details>
<summary>Show Answer Key</summary>

1. **B** — Incoming `:CITES` edges count citations received.
2. **B** — Both support multiple typed, directed edges between the same nodes.
3. **B** — Directed Acyclic Graph.
4. **B** — Tracking visited nodes/paths prevents revisiting cycles forever.
5. **B** — Separate components have no connecting path.

</details>

---

## Guided Project Update
- **Added:** `src/m1_graph_theory.py` computing in/out-degree, BFS shortest paths, and connected components.

---

## Summary
1. Graphs consist of vertices $V$ and edges $E$; both Neo4j and RDF are **directed labeled multigraphs**.
2. **In-degree** and **out-degree** measure incoming vs. outgoing connections.
3. **Paths** measure reachability; **cycles** require `visited` guards during traversal.
4. **DAGs** prohibit cycles and model clean dependency/taxonomy hierarchies.
5. **Connected components** reveal isolated islands in your dataset.

---

## Glossary
- **Vertex (Node):** A fundamental entity in a graph $G = (V, E)$.
- **Edge (Relationship):** A connection between two vertices.
- **Directed Graph (Digraph):** A graph whose edges have an explicit source and target direction.
- **Multigraph:** A graph permitting multiple distinct edges between the same pair of vertices.
- **In-Degree / Out-Degree:** The count of incoming vs. outgoing edges on a directed node.
- **DAG (Directed Acyclic Graph):** A directed graph with zero cycles.
- **Connected Component:** A maximal subgraph where every node is reachable from every other node.

---

## Next Lesson
In [Lesson 1.3: The Semantic Spectrum](../03-taxonomy-thesaurus-ontology-kg/README.md), you will see how plain tags evolve into taxonomies, thesauri, formal OWL ontologies, and full Knowledge Graphs.

---

## Further Reading
- *Introduction to Graph Theory* — Richard J. Trudeau
- [Neo4j Cypher Manual: Patterns & Paths](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation

---

## BIBLE UPDATE
- **Lesson:** `1.2 — Graph Theory Fundamentals` — Covered graph variants, degree, paths, DAGs, and connected components with Python implementations.
- **New Glossary Entries:** `Vertex (Node)`, `Edge (Relationship)`, `Directed Graph (Digraph)`, `Multigraph`, `In-Degree / Out-Degree`, `DAG`, `Connected Component`.
- **Project Schema & State:** `src/m1_graph_theory.py` added.
- **Technical Decisions:** None.
- **Verification Items:** None.
