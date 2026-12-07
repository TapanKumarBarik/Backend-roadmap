# 9.2 · Graph Data Science: Projections and Algorithm Modes

Cypher answers questions about *specific* nodes: "who wrote this paper". **Graph Data Science (GDS)** answers questions about the *shape of the whole graph*: "which papers are the most influential", "which authors form research communities". It does this by copying part of your graph into memory and running tuned algorithms on that copy.

---

## Learning Objectives

- Install the GDS library and understand the **graph catalog**.
- Create **native** and **Cypher** projections of the OpenAlex graph.
- Choose between the four execution modes: `stream`, `stats`, `mutate`, `write`.
- Estimate memory before running, and drop projections when done.

---

## Prerequisites

- [Lesson 9.1: Inside Neo4j](../01-inside-neo4j-storage-transactions-and-memory/README.md) and [Lesson 3.3: Aggregations](../../03-cypher-and-graph-querying/03-aggregations-grouping-and-with/README.md).

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: PageRank in a Cypher Loop
A team wanted an influence score for 2 million papers. They wrote the PageRank loop in Python, pulling the citation edges out with Cypher on every iteration. One iteration took 40 minutes, and 20 were needed. A second attempt used a variable-length Cypher pattern per paper and ran out of heap. With GDS, the citation graph was projected once into a compressed in-memory structure, and PageRank converged in **under 30 seconds**, using all CPU cores. The scores were written back to the `:Work` nodes as a property and indexed.

| Aspect | Old Way (Hand-rolled in Cypher or Python) | New Way (GDS projection) |
| :--- | :--- | :--- |
| **Data access** | Read edges from the store each iteration | One in-memory projection, reused by many algorithms |
| **Speed** | Minutes to hours | Seconds, parallel |
| **Correctness** | Your own PageRank, easy to get wrong | Tested, documented algorithms |
| **Impact on the live database** | Heavy read load for a long time | One read to project, then no store reads |

---

## Real-World Analogy & First-Principles Mental Model

Think of the production database as a **busy library** and GDS as **photocopying the chapters you need onto a big table** before studying them. You copy only the parts you care about (a *projection*), analyse the copies as fast as you like with many readers, and only then write your notes back into the library (*write mode*). The library keeps serving visitors while you work.

---

## Core Concepts

### 1. Install GDS
GDS is a plugin. With Docker:

```bash
docker run -d --name neo4j-gds -p 7474:7474 -p 7687:7687 \
  -e NEO4J_AUTH=neo4j/change-me-please \
  -e NEO4J_PLUGINS='["graph-data-science"]' \
  neo4j:5
```

Check it with `RETURN gds.version()`. In **Community Edition** GDS runs with a concurrency cap of 4 and has no graph persistence or per-user access control. **Enterprise** removes those limits.

### 2. The Graph Catalog and Projections
A **projection** is a named, in-memory graph stored in the **graph catalog**. It holds node IDs, relationships and only the properties you ask for. It is a *copy*: changing the real database does not change it.

**Native projection** (fast, by label and type):

```cypher
CALL gds.graph.project(
  'citations',
  'Work',
  { CITES: { orientation: 'NATURAL' } }
)
YIELD graphName, nodeCount, relationshipCount;
```

`orientation` is `NATURAL` (as stored), `REVERSE`, or `UNDIRECTED` (each edge usable both ways). Many algorithms require a specific one: PageRank works on `NATURAL`, Louvain requires `UNDIRECTED`.

**Cypher projection** (when the graph you want is *derived*), for example co-authorship, which is not stored as a relationship:

```cypher
MATCH (a:Author)-[:AUTHORED]->(:Work)<-[:AUTHORED]-(b:Author)
WHERE a <> b
WITH gds.graph.project('coauthors', a, b) AS g
RETURN g.graphName, g.nodeCount, g.relationshipCount;
```

Manage the catalog:

```cypher
CALL gds.graph.list() YIELD graphName, nodeCount, relationshipCount, memoryUsage;
CALL gds.graph.drop('citations');
```

### 3. The Four Execution Modes
Every algorithm comes in the same four modes:

| Mode | Returns | Changes anything? | Use when |
| :--- | :--- | :--- | :--- |
| **`stream`** | One row per node or pair, to the client | No | Explore results, small outputs |
| **`stats`** | Summary numbers (counts, convergence) | No | Check that settings behave before committing |
| **`mutate`** | Summary, and stores result **in the projection** | Projection only | Chain algorithms (for example embeddings, then similarity) |
| **`write`** | Summary, and stores result **in the database** | Yes | Persist scores for your application to query |

```mermaid
flowchart TD
  DB["Neo4j database"] -->|"gds.graph.project"| PROJ["In-memory projection"]
  PROJ --> ALG["Algorithm:<br/>PageRank, Louvain, FastRP"]
  ALG -->|"stream / stats"| CLIENT["Client sees results"]
  ALG -->|"mutate"| PROJ
  ALG -->|"write"| DB
```

*Caption: Project once, run many algorithms, then stream, mutate or write the results.*

### 4. Estimate Before You Run
Memory is the limit of GDS. Every algorithm has an `.estimate` variant that touches nothing:

```cypher
CALL gds.pageRank.stream.estimate('citations', {})
YIELD nodeCount, relationshipCount, bytesMin, bytesMax, requiredMemory;
```

If `requiredMemory` is larger than the free heap, shrink the projection (fewer labels, types or properties) or add memory.

---

## Step-by-Step Walkthrough: Project and Inspect with the Python Client

**Pinned Versions:** `Python 3.12+`, `graphdatascience 1.x`, `Neo4j 5.x`, `GDS 2.x`

Install: `pip install graphdatascience`. Create `src/m9_gds_project.py`:

```python
import os
from graphdatascience import GraphDataScience

gds = GraphDataScience(
    os.environ["NEO4J_URI"],
    auth=(os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"]),
)
print("GDS version:", gds.version())

# 1. Project the citation graph (Work nodes, CITES edges as stored)
G, result = gds.graph.project("citations", "Work", "CITES")
print(f"projected {result['nodeCount']} nodes, {result['relationshipCount']} relationships")

# 2. Estimate before running anything heavy
est = gds.pageRank.stream.estimate(G)
print("PageRank needs about", est["requiredMemory"])

# 3. Stream a first look: the 5 most-cited-by-influence papers
scores = gds.pageRank.stream(G, maxIterations=20, dampingFactor=0.85)
top = scores.sort_values("score", ascending=False).head(5)
for _, row in top.iterrows():
    title = gds.run_cypher(
        "MATCH (w) WHERE id(w) = $id RETURN w.title AS title", {"id": int(row["nodeId"])}
    )["title"][0]
    print(f"{row['score']:.4f}  {title}")

# 4. Always release the memory
G.drop()
gds.close()
```

**Expected Output (shape):**
```text
GDS version: 2.x.y
projected 1800 nodes, 9600 relationships
PageRank needs about [1 MiB ... 2 MiB]
2.8412  Attention Is All You Need
...
```

> [!WARNING]
> Projections live in memory until you drop them or the server restarts. A forgotten projection is a slow memory leak. Name them clearly and drop them in a `finally` block or a job cleanup.

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Projecting everything** | Out of memory, slow projection | Project only the labels, types and properties the algorithm needs |
| **Skipping `.estimate`** | Heap exhaustion mid-run | Estimate, then run |
| **Wrong orientation** | Error or meaningless results (for example Louvain on `NATURAL`) | Check the algorithm's required orientation |
| **Never dropping projections** | Memory creeps up | `gds.graph.drop` in cleanup |
| **Using `write` before checking `stats`** | A bad run overwrites good scores | Try `stats` first, write to a *new* property name, then swap |
| **Running GDS on the primary serving users** | Latency spikes | Run on a secondary or a dedicated analytics instance (Lesson 9.7) |

---

## Practice Exercises

### Easy: Pick the Mode
You want the scores to appear in your API's `MATCH` queries tomorrow. Which mode?

<details>
<summary>Show Solution</summary>

`write`, to a property on the nodes (for example `w.pagerank`), then add an index if you filter or sort by it.

</details>

### Medium: Project Co-Authorship
Write the projection that gives an undirected author-to-author graph, and name it `coauthors`.

<details>
<summary>Show Solution</summary>

Use the Cypher aggregation form shown above: `MATCH (a:Author)-[:AUTHORED]->(:Work)<-[:AUTHORED]-(b:Author) WHERE a <> b WITH gds.graph.project('coauthors', a, b) AS g RETURN g.graphName`. Because each pair is found in both directions, the result can be used as undirected.

</details>

### Hard: Memory Budget
`gds.pageRank.stream.estimate` says `bytesMax` is 6 GiB and your free heap is 4 GiB. Give three ways forward.

<details>
<summary>Show Solution</summary>

(1) Project a smaller graph, for example only works since 2020. (2) Drop other projections in the catalog. (3) Run on a larger analytics instance or raise heap carefully, remembering the page-cache trade-off from Lesson 9.1.

</details>

### Architecture: 2-Minute Interview Answer
*Prompt:* "Why not compute PageRank with a Cypher query?"

<details>
<summary>Show Solution</summary>

"PageRank is iterative: every iteration needs every node's current score and every edge. Cypher is built for pattern lookups from a starting point, so I would re-read the store each iteration and pay for it in time and heap. GDS copies the relevant subgraph once into a compact in-memory structure, runs a parallel, tested implementation until it converges, and either streams or writes the result. I estimate memory first, project only what is needed, and drop the projection afterwards."

</details>

---

## Quiz

1. What is a GDS projection?
   - A) A named in-memory copy of part of the graph in the graph catalog
   - B) A new relationship type in the database
   - C) A Cypher index
   - D) A backup file
2. Which mode stores results back into the database?
   - A) `write`
   - B) `stream`
   - C) `stats`
   - D) `estimate`
3. Which mode lets you chain one algorithm's output into the next without touching the database?
   - A) `mutate`
   - B) `write`
   - C) `drop`
   - D) `list`
4. What is `.estimate` for?
   - A) Predicting memory use without running the algorithm
   - B) Deleting the projection
   - C) Creating an index
   - D) Encrypting properties
5. What happens if you never drop a projection?
   - A) It keeps using memory until the server restarts
   - B) It is dropped automatically after one query
   - C) It corrupts the store
   - D) Nothing, it uses no memory

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

---

## Guided Project Update
- **Added:** `src/m9_gds_project.py`, which projects the OpenAlex citation graph, estimates memory, streams a PageRank top 5 and drops the projection.

---

## Summary
1. GDS runs algorithms on an in-memory projection, not on the store.
2. Native projections are fast, Cypher projections build derived graphs.
3. Use `stream` or `stats` to explore, `mutate` to chain, `write` to persist.
4. Estimate first and always drop projections.

---

## Glossary
- **Graph catalog:** The server's list of named in-memory projections.
- **Projection:** An in-memory copy of selected nodes, relationships and properties.
- **Orientation:** Whether relationships are used as stored, reversed, or both ways.
- **Mutate mode:** Writes an algorithm's result into the projection only.

---

## Next Lesson
In [Lesson 9.3: Centrality and Community Detection](../03-centrality-and-community-detection/README.md), you will find the most influential papers and the research communities in the citation graph.

---

## Further Reading
- [Neo4j Graph Data Science Manual](https://neo4j.com/docs/graph-data-science/current/) — Neo4j Official Documentation
- [GDS: Graph catalog and projections](https://neo4j.com/docs/graph-data-science/current/management-ops/graph-catalog-ops/) — Neo4j Official Documentation
- [GDS Python client](https://neo4j.com/docs/graph-data-science-client/current/) — Neo4j Official Documentation
