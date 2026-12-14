# 1.2 · Graph Theory Fundamentals: Nodes, Edges, Paths, and Connectivity

<!-- hero: hld -->
**Track 01: Foundations of Graphs & Knowledge Representation · Lesson 2 of 6** · Prerequisites: [Lesson 1.1: Comparing Relational, Document, and Graph Data Models](../01-relational-document-and-graph-models/README.md)

> [!sixty]
> 1. **Knowledge graphs are directed labeled multigraphs.** Both Neo4j LPGs and RDF graphs allow multiple typed, directed edges between the same pair of vertices.
> 2. **In-degree vs. out-degree depends on arrow direction.** In `(Paper)-[:CITES]->(CitedPaper)`, `in-degree` is citations received and `out-degree` is reference list length; by the handshake rule, $\sum_v \deg(v) = 2|E|$.
> 3. **Real-world knowledge graphs are sparse and full of hubs.** Density is near zero, most nodes have few edges, and a few supernodes (hubs) dominate traversal fan-out.
> 4. **Trees vs. DAGs vs. Bipartite graphs.** Trees give every node one parent ($n-1$ edges); DAGs allow multiple parents (like SKOS polyhierarchies); bipartite graphs have no odd cycles and project into co-occurrence graphs.
> 5. **Always guard traversals with a `visited` set.** Even citation graphs can contain cycles from simultaneous preprints or dirty data.

When a social network suggests *"People you may know,"* when Google Maps routes around traffic, or when a citation graph identifies a foundational paper, every one of those features relies on basic **graph theory**. Without knowing the difference between **directed** and **undirected** edges, **in-degree** vs. **out-degree**, or **cycles** vs. **DAGs**, it is easy to write graph queries that hang in infinite loops or miscount influence.

In this lesson, you will build intuition for the core mathematical vocabulary of graphs and compute degree, shortest paths, and connected components in Python.

---

## Roadmap

After this lesson, you will be able to:
- Define directed, undirected, weighted, unweighted, and multigraph structures.
- Compute node degree (verified with the handshake rule), shortest paths, and connected components in Python.
- Recognise trees, forests, DAGs, bipartite graphs, and dense vs. sparse graphs, and explain which ones knowledge graphs exhibit.

> [!key]
> Both Neo4j LPGs and RDF graphs are **sparse, directed labeled multigraphs**—understand **degree/hubs**, **trees vs. DAGs**, **bipartite projections**, and **`visited` cycle guards** before writing queries.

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
- **Degree in each kind of graph:**
  - *Undirected:* the degree is the number of edges at the node. A **self-loop** (an edge from a node to itself) counts **twice**, because it touches the node at both ends.
  - *Directed:* the degree is the in-degree plus the out-degree. In `A -> B -> C`, node `B` has in-degree 1 and out-degree 1, so its degree is 2.
- **The handshake rule:** add up the degree of every node and you get exactly twice the number of edges, $\sum_{v} \deg(v) = 2|E|$, because every edge has two ends. In a directed graph the in-degrees add up to $|E|$ on their own, and so do the out-degrees. If your total comes out odd, you miscounted, which makes this a free check on any degree result.
- **Hubs:** in a real graph most nodes have a handful of edges and a few have a huge number. A node with a huge degree is a **hub** (graph databases often call the troublesome ones *supernodes*, see [Lesson 2.4](../../02-property-graphs-and-neo4j/04-modeling-tradeoffs-supernodes-reification/README.md)). A traversal that passes through a hub has to look at all of its edges, so degree is one of the first things to check when a query is slow.
- **In Cypher:** an inline `COUNT { ... }` (see [Lesson 3.6](../../03-cypher-and-graph-querying/06-subqueries-call-exists-count/README.md)) gives the in-degree of every work without multiplying rows:

```cypher
MATCH (w:Work)
RETURN w.title AS work, COUNT { (w)<-[:CITES]-(:Work) } AS inDegree
ORDER BY inDegree DESC
LIMIT 5;
```

### 3. Paths, Cycles, DAGs, and Connected Components
- **Path:** A sequence of vertices $(v_0, v_1, \dots, v_k)$ where each consecutive pair is connected by an edge. **Path length** is $k$ (the number of edges).
- **Cycle:** A path starting and ending at the same vertex ($v_0 = v_k$).
- **DAG (Directed Acyclic Graph):** A directed graph with **no cycles** (e.g., ideal paper citation timelines or task dependency trees).
- **Connected Component:** A maximal subgraph in which every pair of nodes is reachable from one another (ignoring edge direction = *weakly connected*; respecting direction = *strongly connected*).

### 4. Weighted and Unweighted Graphs
- **Unweighted graph:** an edge only says *"these two are related"*, and every edge counts the same. The cost of a path is its number of edges (hops), and a breadth-first search finds the path with the fewest hops.
- **Weighted graph:** every edge also carries a number, a cost or a strength: kilometres, milliseconds, how many papers two authors wrote together. The cost of a path is the sum of the weights along it, and the path with the fewest edges is not always the cheapest, so you need an algorithm made for weights (Dijkstra's, in the Challenging exercise below, which needs weights that are not negative).
- **In a graph database:** the weight is just a property on the relationship, for example `(:Author)-[:CO_AUTHORED {papers: 4}]->(:Author)`. An RDF triple has no slot for a number, so a weight is attached to the statement itself, for example with RDF-star ([Lesson 4.4](../../04-rdf-and-linked-data/04-rdf-12-and-rdf-star-metadata/README.md)).

### 5. Connected, Disconnected, Dense, and Sparse Graphs
- **Connected graph:** a path exists between every pair of nodes. A **disconnected** graph has at least two separate islands (components), like `W5` and `W6` in the script below.
- **Density:** the share of the possible edges that actually exist. In a simple graph (no self-loops, no repeated edges) with $n$ nodes, an undirected graph can have at most $n(n-1)/2$ edges and a directed one $n(n-1)$, so:
  - undirected: $D = \dfrac{2|E|}{n(n-1)}$
  - directed: $D = \dfrac{|E|}{n(n-1)}$

  A **complete graph** has every possible edge (density 1), and a graph with no edges has density 0.
- **Sparse versus dense:** there is no official cut-off. A graph is *sparse* when it has far fewer edges than are possible (roughly, the edges grow in step with the nodes) and *dense* when the edges come close to the number possible. Graphs made of people, papers and the things they point at are usually sparse: your friends are a tiny share of everyone. A sparse graph is cheap to keep as a list of the edges that exist, where a table of every possible pair would be almost all empty.
- **Density is not degree:** density describes the whole graph, while degree describes one node.

### 6. Trees and Forests
- **Tree:** a connected graph with **no cycles**. These facts are equivalent: exactly one path joins any two nodes, and a tree with $n$ nodes has exactly $n - 1$ edges (take any edge away and it falls into two pieces; add one between two nodes it already has and it makes a cycle).
- **Forest:** a graph with no cycles that may be in several pieces, so each of its connected components is a tree.
- **Rooted tree:** pick one node as the **root** and point every edge away from it: every node except the root now has in-degree exactly 1, one parent. Folders on a disk and an org chart where everyone has one manager are the usual examples.
- **Tree versus DAG:** a tree gives every node one parent, a DAG lets a node have several. Many knowledge-graph hierarchies are DAGs, not trees. SKOS, the W3C standard for taxonomies ([Lesson 6.7](../../06-ontology-engineering/07-skos-taxonomies-and-concept-schemes/README.md)), says so in its Primer: *"a SKOS concept can be attached to several broader concepts at the same time"*, for example a dog under both *mammals* and *domesticated animals*.

### 7. Bipartite Graphs
- **Bipartite graph:** the nodes fall into two groups, and every edge joins a node in one group to a node in the other, never two in the same group. Authors and the works they wrote, students and the courses they take, users and the movies they rated.
- **How to test it:** colour one group red and the other blue. If every node can be coloured so that each edge joins a red to a blue, the graph is bipartite. The same thing, said another way: it has **no cycle of odd length** (in a simple graph the smallest odd cycle is a triangle, which is why a triangle is not bipartite). A breadth-first search that colours each new node opposite to the one it came from does the check in linear time, and that is the `two_colour` function below.
- **Why it matters in a knowledge graph:** the `(:Author)-[:AUTHORED]->(:Work)` graph is bipartite by construction. Folding it into one group, authors linked when they share a work, gives the co-authorship graph. That fold is called a **projection**, and projections of user-and-item graphs are one way to build "people who liked this also liked" recommendations.

> [!model]
> **Handshake Rule & Sparse Scaling:** In any graph, $\sum_v \deg(v) = 2|E|$ (and $\sum \deg^- = \sum \deg^+ = |E|$ in digraphs). Because real knowledge graphs are **sparse** ($|E| \ll |V|^2$), adjacency lists take $O(|V| + |E|)$ space instead of $O(|V|^2)$ matrices.

> [!pitfall]
> **Cycles, Supernodes, and Odd-Cycle Traps:** Assuming a citation graph or SKOS taxonomy is a strict tree causes infinite loops or double-counted descendants. Always use a `visited` set, watch out for high-degree **hubs/supernodes**, and check for odd cycles before assuming bipartiteness.

---

## Graph Types Compared

| Type | Edge Symmetry | Multiple Edges Allowed? | Example in Knowledge Graphs |
| :--- | :--- | :--- | :--- |
| **Simple Undirected** | Symmetric | No | Co-authorship network |
| **Directed (Digraph)** | Asymmetric (`u -> v`) | No | Citation network (`CITES`) |
| **Weighted Graph** | Either | Optional | Co-authorship strength (`weight = 4`) |
| **Directed Labeled Multigraph** | Asymmetric + Typed | Yes | **Neo4j & RDF** (`REVIEWED`, `AUTHORED`) |

### More Types You Will Meet

| Type | The test | Everyday example | In a knowledge graph |
| :--- | :--- | :--- | :--- |
| **Unweighted** | Every edge counts the same | "Follows" on a social network | Most relationships: `CITES`, `AUTHORED` |
| **Connected / disconnected** | A path joins every pair / some pairs have none | Two research groups that never co-author | Run a components check on every new dataset |
| **Tree** | Connected, no cycles, one parent each | Folders on a disk, an org chart | A strict taxonomy |
| **DAG** | Directed, no cycles, several parents allowed | Task dependencies, citations through time | Taxonomies and class hierarchies that allow several parents |
| **Bipartite** | Two groups, edges only between them | Authors and works | Any "who did what" link |
| **Sparse / dense** | Few / many of the possible edges exist | Friends out of everyone | Almost always sparse |

---

## Visual Diagram

```mermaid
flowchart TD
  W2["Work 2<br/>(in: 0, out: 2)"] -->|"CITES"| W1["Work 1<br/>(in: 2, out: 1)"]
  W2 -->|"CITES"| W3["Work 3<br/>(in: 1, out: 0)"]
  W4["Work 4<br/>(Isolated)"] -->|"CITES"| W1
  W1 -->|"CITES"| W3
```

*Caption: A directed citation graph showing in-degree (citations received) vs. out-degree (references made).*

Three more shapes. First a **tree**: every node except the root has exactly one parent.

```mermaid
flowchart TD
  Root["Root"] --> Left["Left"]
  Root --> Right["Right"]
  Left --> Leaf["Leaf"]
```

*Caption: Four nodes, three edges (n - 1), and one path between any two nodes.*

Next a **bipartite** graph: every edge crosses from the authors to the works, and none joins two authors or two works.

```mermaid
flowchart LR
  subgraph AUTH["Authors"]
    Ada["Ada"]
    Bo["Bo"]
  end
  subgraph WORKS["Works"]
    W1["W1"]
    W2["W2"]
  end
  Ada --- W1
  Ada --- W2
  Bo --- W2
```

*Caption: Two groups, and every edge goes between them. `W2` has two authors, which is how a projection later links `Ada` and `Bo`.*

Last, an **odd cycle**, which is what stops a graph being bipartite.

```mermaid
flowchart LR
  A["A"] --- B["B"]
  B --- C["C"]
  C --- A
```

*Caption: A triangle is a cycle of three edges. Give `A` one colour and `B` the other, and `C` touches both, so no two colours can work.*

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

## Hands-On Walkthrough: Recognise the Shape of a Graph

The first script worked on citations, a directed graph. This one takes the other side of the data, **who wrote what**, and answers four questions about its shape: the degrees, the density, whether it is bipartite, and whether it is a tree. It also folds the authors and works into a co-authorship graph.

**Pinned Versions:** `Python 3.12+`

Create `src/m1_graph_shapes.py`:

```python
from collections import defaultdict, deque

# AUTHORED edges, (author, work): authors on one side, works on the other.
AUTHORED = [
    ("Ada", "W1"),
    ("Ada", "W2"),
    ("Bo", "W2"),
    ("Bo", "W3"),
    ("Cy", "W3"),
]


def degrees(edges: list[tuple[str, str]]) -> dict[str, int]:
    """Degree of every node of an undirected graph (a self-loop would add 2)."""
    deg: dict[str, int] = defaultdict(int)
    for u, v in edges:
        deg[u] += 1
        deg[v] += 1
    return dict(deg)


def density(n_nodes: int, n_edges: int, directed: bool = False) -> float:
    """Edges present divided by edges possible, for a graph with no loops and no repeated edges."""
    possible = n_nodes * (n_nodes - 1)
    if not directed:
        possible //= 2
    return n_edges / possible if possible else 0.0


def two_colour(edges: list[tuple[str, str]]) -> dict[str, int] | None:
    """Give every node colour 0 or 1 so that no edge joins two nodes of one colour; None if that is impossible."""
    adj: dict[str, set[str]] = defaultdict(set)
    for u, v in edges:
        adj[u].add(v)
        adj[v].add(u)
    colour: dict[str, int] = {}
    for start in adj:
        if start in colour:
            continue
        colour[start] = 0
        q = deque([start])
        while q:
            u = q.popleft()
            for v in adj[u]:
                if v not in colour:
                    colour[v] = 1 - colour[u]
                    q.append(v)
                elif colour[v] == colour[u]:
                    return None  # an odd cycle
    return colour


def is_tree(edges: list[tuple[str, str]]) -> bool:
    """A tree is connected and has exactly one edge fewer than it has nodes."""
    nodes = {n for edge in edges for n in edge}
    if not nodes or len(edges) != len(nodes) - 1:
        return False
    adj: dict[str, set[str]] = defaultdict(set)
    for u, v in edges:
        adj[u].add(v)
        adj[v].add(u)
    start = next(iter(nodes))
    seen = {start}
    q = deque([start])
    while q:
        for v in adj[q.popleft()]:
            if v not in seen:
                seen.add(v)
                q.append(v)
    return seen == nodes


def co_authors(edges: list[tuple[str, str]]) -> list[tuple[str, str]]:
    """Fold the bipartite graph into a one-sided one: two authors are linked if they share a work."""
    by_work: dict[str, list[str]] = defaultdict(list)
    for author, work in edges:
        by_work[work].append(author)
    pairs = set()
    for authors in by_work.values():
        for i, a in enumerate(authors):
            for b in authors[i + 1:]:
                pairs.add(tuple(sorted((a, b))))
    return sorted(pairs)


if __name__ == "__main__":
    deg = degrees(AUTHORED)
    print("Degrees:", deg)
    print("Sum of degrees:", sum(deg.values()), "= 2 x", len(AUTHORED), "edges")
    print("Density:", round(density(len(deg), len(AUTHORED)), 3))
    print("Bipartite:", two_colour(AUTHORED) is not None)
    print("Tree:", is_tree(AUTHORED))
    print("Co-authors:", co_authors(AUTHORED))
    closed = AUTHORED + [("Cy", "W1")]
    print("Cy also on W1 -> tree:", is_tree(closed), "| bipartite:", two_colour(closed) is not None)
    triangle = [("A", "B"), ("B", "C"), ("C", "A")]
    print("Triangle -> bipartite:", two_colour(triangle) is not None)
```

**Expected Output:**
```text
Degrees: {'Ada': 2, 'W1': 1, 'W2': 2, 'Bo': 2, 'W3': 2, 'Cy': 1}
Sum of degrees: 10 = 2 x 5 edges
Density: 0.333
Bipartite: True
Tree: True
Co-authors: [('Ada', 'Bo'), ('Bo', 'Cy')]
Cy also on W1 -> tree: False | bipartite: True
Triangle -> bipartite: False
```

Read the last three lines together. Putting `Cy` on `W1` as well closes a loop of six edges, an even number, so the graph stays bipartite but is no longer a tree (six nodes, now six edges). **Bipartite and tree are separate questions:** every tree is bipartite, but a bipartite graph can have cycles. Only an *odd* cycle, like the triangle, breaks bipartiteness.

---

## Common Mistakes

1. **Mistake:** Omitting a `visited` set in BFS/DFS on a graph with cycles.
   - **What you will observe:** Infinite loop or `RecursionError`.
   - **Fix:** Always track visited nodes (or visited edges when walking every edge once).
2. **Mistake:** Confusing **in-degree** with **out-degree** in directed graphs.
   - **Fix:** Always read arrow direction explicitly (`(Paper)-[:CITES]->(CitedPaper)` means `in-degree` = citations received).
3. **Mistake:** Assuming a real-world citation graph is always a strict DAG.
   - **Fix:** Simultaneous preprints or data errors can create 2-node citation cycles—always guard traversals!
4. **Mistake:** Counting a self-loop once when adding up degrees.
   - **What you will observe:** The handshake check `sum(degrees) == 2 * edges` comes up one short for every loop.
   - **Fix:** A loop touches its node at both ends, so it adds 2 to that node's degree.
5. **Mistake:** Treating a taxonomy as a tree when a concept has two parents.
   - **What you will observe:** A walk down the hierarchy reaches the same concept by two routes, so a count of descendants is too high.
   - **Fix:** Treat a hierarchy as a DAG (and keep a `visited` set) unless you have checked that every node has one parent.
6. **Mistake:** Using the directed density formula on an undirected graph, or the reverse.
   - **What you will observe:** The density comes out twice too small or twice too large (a complete graph does not score 1).
   - **Fix:** Divide by $n(n-1)/2$ possible edges when edges have no direction and by $n(n-1)$ when they do.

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

### Easy: Density of the Citation Graph
`EDGES` in the first script has six nodes and five edges. What is its density if the edges are directed, and what if they are not?

<details>
<summary>Show Solution</summary>

```python
n, e = 6, 5
print(round(e / (n * (n - 1)), 3))      # directed: 5 possible out of 30
print(round(e / (n * (n - 1) / 2), 3))  # undirected: 5 out of 15
```

This prints `0.167` and then `0.333`. Either way the graph is sparse: most of the possible edges are missing.

</details>

### Medium: Break the Bipartite Graph
Add the edge `("Ada", "Bo")` (an author linked straight to another author) to `AUTHORED`. Is the graph still bipartite? Explain it with the odd-cycle rule, then confirm with `two_colour`.

<details>
<summary>Show Solution</summary>

No. `Ada - W2 - Bo - Ada` is a cycle of three edges, an odd cycle, so no two-colouring can work: `Ada` and `Bo` are both next to `W2`, so they need the same colour, and the new edge joins them.

```python
print(two_colour(AUTHORED + [("Ada", "Bo")]))
```

This prints `None`, the function's answer for "cannot be coloured".

</details>

---

## Practice Labs & Active Recall

### In-Page Guided Labs

> [!exercise] Lab 1: Verify the Handshake Rule & Bipartite Projection in Python
> **Goal:** Compute $\sum_v \deg(v)$ on `EDGES` to verify $\sum_v \deg(v) = 2|E|$, then project the bipartite `AUTHORED` graph onto an undirected co-authorship graph.
>
> **Input:** `EDGES` (5 directed edges) and `AUTHORED = [("Ada", "W1"), ("Ada", "W2"), ("Bo", "W2"), ("Cy", "W2")]`.
>
> **Expected Output:**
> ```text
> Sum of degrees: 10 == 2 * 5 (Handshake OK)
> Co-author pairs: {('Ada', 'Bo'), ('Ada', 'Cy'), ('Bo', 'Cy')}
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Verify handshake rule on `compute_degrees(EDGES)`:
>    ```python
>    deg = compute_degrees(EDGES)
>    total_deg = sum(d["in"] + d["out"] for d in deg.values())
>    assert total_deg == 2 * len(EDGES)
>    print(f"Sum of degrees: {total_deg} == 2 * {len(EDGES)} (Handshake OK)")
>    ```
> 2. Project `AUTHORED` onto co-authors:
>    ```python
>    from collections import defaultdict
>    by_work = defaultdict(list)
>    for author, work in [("Ada", "W1"), ("Ada", "W2"), ("Bo", "W2"), ("Cy", "W2")]:
>        by_work[work].append(author)
>    pairs = {tuple(sorted((u, v))) for auths in by_work.values() for i, u in enumerate(auths) for v in auths[i+1:]}
>    print("Co-author pairs:", pairs)
>    ```
> 3. **Why it works:** Every edge contributes 1 to `out-degree` and 1 to `in-degree`, so total degree always equals $2|E|$. Projecting a bipartite graph links two nodes in partition A whenever they share a neighbor in partition B.
>
> </details>

> [!exercise] Lab 2: Detect Cycles & Check Graph Density Before Running Traversal
> **Goal:** Run `has_cycle()` and compute directed density $D = |E| / (n(n-1))$ on a citation graph before and after adding a dirty back-edge `("W3", "W2")`.
>
> **Input:** `EDGES` (6 nodes, 5 edges) vs. `EDGES + [("W3", "W2")]`.
>
> **Expected Output:**
> ```text
> Before: has_cycle=False, directed_density=0.167
> After:  has_cycle=True,  directed_density=0.200
> ```
>
> <details>
> <summary>Step-by-Step Solution & Why It Works</summary>
>
> 1. Run `has_cycle(EDGES)` -> `False` (it's a DAG).
> 2. Add `("W3", "W2")` -> `W2 -> W1 -> W3 -> W2` forms a 3-cycle, so `has_cycle(...)` returns `True`.
> 3. **Why it works:** Real citation datasets occasionally contain simultaneous-preprint cycles; checking `has_cycle` tells you whether topological sort is valid or whether `visited` guards are mandatory.
>
> </details>

### Spot the Bug Challenge

Diagnose why this bipartite `two_colour` check crashes or returns the wrong answer on disconnected graphs:

```python
from collections import deque

def is_bipartite(adj: dict[str, list[str]], start: str) -> bool:
    colour = {start: 0}
    q = deque([start])
    while q:
        u = q.popleft()
        for v in adj.get(u, []):
            if v not in colour:
                colour[v] = 1 - colour[u]
                q.append(v)
            elif colour[v] == colour[u]:
                return False
    return True
```

<details>
<summary>Show Diagnosis & Fix</summary>

1. **Bug (Only checks the connected component of `start`):** If the graph has two disconnected components—e.g. `Ada - W1` (bipartite) and `X - Y - Z - X` (an odd cycle in component 2)—calling `is_bipartite(adj, "Ada")` returns `True` because it never visits component 2!
2. **Fix:** Loop over **every** node `n` in `adj` and start a BFS whenever `n not in colour`.

</details>

### What Breaks at 10x Scale? & Trace

Suppose your bipartite `(:Author)-[:AUTHORED]->(:Work)` graph grows **10x**, and a single mega-consortium paper (e.g., CERN/ATLAS with **3,000 co-authors**) is projected into a co-authorship graph:

1. **Bipartite Projection Explosion (`O(k^2)`):**
   - A normal paper with 4 authors creates $\binom{4}{2} = 6$ co-author edges.
   - A 3,000-author paper creates $\binom{3000}{2} = \mathbf{4,498,500}$ co-author edges from **one single node**!
   - Across 10x papers, dense mega-papers turn a sparse graph into a near-complete clique locally, blowing up memory and causing 2-hop traversals to fan out across millions of edges.
2. **Dense Adjacency Matrix (`O(|V|^2)`):** At 100k nodes (10x of 10k), an adjacency matrix needs $10^{10}$ entries (**~80 GB** for 64-bit ints) vs. **<50 MB** for a sparse adjacency list.
3. **Trace:** `1 Mega-Paper (3,000 Authors) -> Naive Bipartite Projection -> 4.5M Clique Edges -> Supernode Fan-Out & OOM`.

### When to Use vs. When NOT to Use Graph Representations & Projections

| Structure / Technique | Use When... | Anti-Pattern / When NOT to Use |
| :--- | :--- | :--- |
| **Sparse Adjacency List** | Real-world KGs ($|E| \ll |V|^2$) | **Anti-pattern:** Allocating a $|V| \times |V|$ matrix for 100k+ nodes |
| **DAG Assumption** | Provenance, strict timelines, dependency trees | **Anti-pattern:** Omitting `visited` sets on real citation/web graphs |
| **Bipartite Projection** | Small-degree collaborations ($k < 50$) | **Anti-pattern:** Unfiltered projection of 3,000-author mega-papers (keep the `Work` hub node instead) |

### Explain Out Loud in 60s (Active Recall)

1. **What is the Handshake Rule and how is it useful for debugging?**
   <details>
   <summary>Model Answer</summary>

   $\sum_v \deg(v) = 2|E|$ (and $\sum \deg^- = \sum \deg^+ = |E|$ in directed graphs) because every edge has two endpoints. If your computed degree sum is odd or doesn't equal $2|E|$, you have a counting or self-loop bug.
   </details>

2. **How do Trees, DAGs, and Bipartite graphs differ?**
   <details>
   <summary>Model Answer</summary>

   A **Tree** is connected, acyclic, and gives each non-root node one parent ($n-1$ edges). A **DAG** is directed and acyclic but allows multiple parents (like SKOS polyhierarchies). A **Bipartite graph** splits nodes into two disjoint sets with edges only between them (no odd cycles).
   </details>

3. **Why is a naive bipartite projection dangerous at scale?**
   <details>
   <summary>Model Answer</summary>

   A single hub node with degree $k$ generates $k(k-1)/2$ projected edges—so one 3,000-author paper explodes into 4.5 million co-author edges, turning a sparse graph dense and creating supernodes.
   </details>

---

## Interview questions

> [!interview]
> **What is the difference between a Tree and a DAG, and which one do Knowledge Graph taxonomies usually form?**  
> A **Tree** is a connected acyclic graph where every non-root node has exactly one parent ($n - 1$ edges). A **DAG (Directed Acyclic Graph)** is directed with no cycles, but allows a node to have *multiple* parents. Real-world KG taxonomies (such as SKOS concept schemes) are usually **DAGs**, not strict trees, because concepts often belong to multiple broader categories.

> [!interview]
> **How do you detect whether a graph is bipartite, and how are bipartite graphs used in Knowledge Graphs?**  
> A graph is **bipartite** if and only if it contains **no odd-length cycles**—tested in $O(V + E)$ time via 2-coloring BFS. In Knowledge Graphs, event/interaction links like `(:Author)-[:AUTHORED]->(:Work)` or `(:User)-[:RATED]->(:Movie)` are bipartite; **projecting** them onto one side yields co-authorship or "people who liked this also liked" networks.

> [!interview]
> **Why do high-degree hubs ("supernodes") hurt graph query latency, and how does the handshake rule help sanity-check degree metrics?**  
> A traversal passing through a hub must inspect all of its incident edges, causing fan-out explosions. The **handshake rule** ($\sum_v \deg(v) = 2|E|$) provides an instant $O(1)$ sanity check on degree computations: if the sum of degrees is odd or doesn't equal $2|E|$, you miscounted (often by forgetting that self-loops add 2).

---

## Quiz

Test your understanding with these 10 quick questions, or take the full [16-question Graph Theory Fundamentals Quiz](/practice/quizzes/kg-graph-theory-fundamentals/).

<details>
<summary><strong>1. In <code>(PaperA)-[:CITES]->(PaperB)</code>, what does <code>PaperB</code>'s in-degree measure?</strong></summary>

Number of papers **citing** `PaperB` (incoming `:CITES` edges).
</details>

<details>
<summary><strong>2. Which structure best describes both Neo4j LPGs and RDF graphs?</strong></summary>

**Directed labeled multigraph** — both support multiple typed, directed edges between the same pair of nodes.
</details>

<details>
<summary><strong>3. What is a DAG?</strong></summary>

A **Directed Acyclic Graph** — a directed graph containing no cycles.
</details>

<details>
<summary><strong>4. What prevents infinite loops when traversing graphs that may contain cycles?</strong></summary>

Maintaining a **`visited`** set (tracking visited nodes or paths).
</details>

<details>
<summary><strong>5. Two nodes in different connected components have:</strong></summary>

**No path connecting them** — separate components are isolated islands.
</details>

<details>
<summary><strong>6. An undirected graph with no self-loops has 5 edges. What do the degrees of all its nodes add up to?</strong></summary>

**10** — by the handshake rule, every edge has two ends, so $\sum \deg(v) = 2 \times 5 = 10$.
</details>

<details>
<summary><strong>7. A connected graph with 8 nodes and no cycles has how many edges?</strong></summary>

**7** — a tree on $n$ nodes always has $n - 1 = 7$ edges.
</details>

<details>
<summary><strong>8. Which of these is NOT bipartite?</strong></summary>

**A triangle (`A-B`, `B-C`, `C-A`)** — it is an odd-length cycle (3 edges), so no 2-coloring can work.
</details>

<details>
<summary><strong>9. A directed graph has 4 nodes and 6 edges (no loops, no repeated edges). What is its density?</strong></summary>

**0.5** — a directed graph on 4 nodes has $4 \times 3 = 12$ possible edges, and $6 / 12 = 0.5$.
</details>

<details>
<summary><strong>10. Why can a SKOS hierarchy not be assumed to be a tree?</strong></summary>

A SKOS concept may have **several broader concepts** (polyhierarchy), making it a DAG rather than a strict single-parent tree.
</details>

---

> [!cheatsheet] Graph Theory Fundamentals — Master Cheat Sheet
> ### 1. Core Formulas & Rules
> - **Handshake rule:** $\sum_v \deg(v) = 2|E|$ (self-loop adds 2); in digraphs $\sum \deg^- = \sum \deg^+ = |E|$.
> - **Density:** Undirected $D = \frac{2|E|}{n(n-1)}$ · Directed $D = \frac{|E|}{n(n-1)}$.
> - **Tree:** Connected, acyclic, $|E| = |V| - 1$, 1 parent per non-root node.
>
> ### 2. Structural Shapes in KGs
> - **DAG:** Directed, acyclic, multiple parents allowed (SKOS hierarchies).
> - **Bipartite:** 2 groups, no odd cycles; project onto 1 group for co-authorship / recommendations.
> - **Sparse:** $|E| \ll |V|^2$ (store as adjacency lists, watch out for hub/supernode fan-out).
>
> ### 3. Traversal Safety Checklist
> - [ ] Track a `visited` set in BFS/DFS to survive cycles
> - [ ] Check `sum(degrees) == 2 * len(edges)` to verify degree counts
> - [ ] Use BFS for unweighted shortest paths and Dijkstra (`heapq`) for non-negative weighted paths

---

## Guided Project Update
- **Added:** `src/m1_graph_theory.py` computing in/out-degree, BFS shortest paths, and connected components.
- **Added:** `src/m1_graph_shapes.py` computing degrees, density, a bipartite check, a tree check, and the co-authorship projection.

---

## Summary
1. Graphs consist of vertices $V$ and edges $E$; both Neo4j and RDF are **directed labeled multigraphs**.
2. **In-degree** and **out-degree** measure incoming vs. outgoing connections.
3. **Paths** measure reachability; **cycles** require `visited` guards during traversal.
4. **DAGs** prohibit cycles and model clean dependency/taxonomy hierarchies.
5. **Connected components** reveal isolated islands in your dataset.
6. A node's **degree** is the number of edges at it, and the degrees of a whole graph add up to twice the number of edges (the handshake rule), a quick check on any result.
7. A graph is **weighted** or **unweighted**, **connected** or **disconnected**, **dense** or **sparse**, and the graphs you meet in practice are usually sparse.
8. A **tree** gives each node one parent, a **DAG** allows several, and a **bipartite** graph links two groups (an odd cycle breaks it); folding a bipartite graph into one group gives a projection such as co-authorship.

---

## Glossary
- **Vertex (Node):** A fundamental entity in a graph $G = (V, E)$.
- **Edge (Relationship):** A connection between two vertices.
- **Directed Graph (Digraph):** A graph whose edges have an explicit source and target direction.
- **Multigraph:** A graph permitting multiple distinct edges between the same pair of vertices.
- **In-Degree / Out-Degree:** The count of incoming vs. outgoing edges on a directed node.
- **DAG (Directed Acyclic Graph):** A directed graph with zero cycles.
- **Connected Component:** A maximal subgraph where every node is reachable from every other node.
- **Degree:** The number of edges at a node; a self-loop counts twice.
- **Handshake Rule:** The degrees of all nodes add up to twice the number of edges.
- **Hub (Supernode):** A node with a very large degree.
- **Weighted / Unweighted Graph:** Edges carry a number (a cost or strength) / every edge counts the same.
- **Density:** Edges present divided by edges possible, between 0 and 1.
- **Tree:** A connected graph with no cycles; $n$ nodes, $n - 1$ edges. A **forest** is a graph with no cycles that may be in several pieces.
- **Bipartite Graph:** A graph whose nodes split into two groups with every edge going between the groups; equivalently, one with no odd cycle.
- **Projection:** The one-group graph made from a bipartite one by linking nodes that share a neighbour (authors who share a work).

---

## Next Lesson
In [Lesson 1.3: The Semantic Spectrum](../03-taxonomy-thesaurus-ontology-kg/README.md), you will see how plain tags evolve into taxonomies, thesauri, formal OWL ontologies, and full Knowledge Graphs.

---

## Further Reading
- *Introduction to Graph Theory* — Richard J. Trudeau
- [Neo4j Cypher Manual: Patterns & Paths](https://neo4j.com/docs/cypher-manual/current/) — Neo4j Official Documentation
- [The SKOS Simple Knowledge Organization System Primer](https://www.w3.org/TR/skos-primer/) — W3C (section 2.3.1: a concept with several broader concepts)
- [Handshaking lemma](https://en.wikipedia.org/wiki/Handshaking_lemma), [Bipartite graph](https://en.wikipedia.org/wiki/Bipartite_graph), [Tree (graph theory)](https://en.wikipedia.org/wiki/Tree_(graph_theory)), and [Dense graph](https://en.wikipedia.org/wiki/Dense_graph) — Wikipedia
