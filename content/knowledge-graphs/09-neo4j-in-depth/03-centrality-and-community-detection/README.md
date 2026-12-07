# 9.3 · Centrality and Community Detection: PageRank, Components, Louvain and Leiden

Two questions come up in every real knowledge graph: **"which things matter most?"** (centrality) and **"which things belong together?"** (communities). This lesson answers both on the OpenAlex graph, and shows how to read the numbers without fooling yourself.

---

## Learning Objectives

- Choose between degree, PageRank and betweenness centrality for a business question.
- Find disconnected pieces with **Weakly Connected Components**.
- Detect communities with **Louvain** or **Leiden** and judge them with modularity.
- Write results back and use them in ordinary Cypher.

---

## Prerequisites

- [Lesson 9.2: GDS Projections and Algorithm Modes](../02-graph-data-science-projections-and-algorithm-modes/README.md).

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: "Most Cited" Was Not "Most Important"
A research-intelligence product ranked papers by raw citation count. A 2009 survey with 9,000 citations always topped every list, while a small 2022 paper that the *top three* papers all cited stayed invisible. Switching the ranking to **PageRank** (a citation from an important paper counts more than one from an obscure paper) surfaced the breakout paper and cut "irrelevant top result" complaints by half. Separately, a "find related fields" feature used topic labels and missed communities that labels did not capture. **Louvain** on the co-citation graph found 14 communities, and 3 of them did not match any official topic.

| Question | Old Way | New Way |
| :--- | :--- | :--- |
| **Most important paper** | `ORDER BY count(citations)` | PageRank (weights citations by the citer's importance) |
| **Who bridges two fields** | Guess | Betweenness centrality |
| **Is the graph one piece** | Eyeball a visualisation | Weakly Connected Components |
| **Which papers cluster** | Official topic labels only | Louvain or Leiden on the actual links |

---

## Real-World Analogy & First-Principles Mental Model

- **Degree centrality** is *how many friends you have*.
- **PageRank** is *how many friends you have, weighted by how popular those friends are*. A recommendation from a famous scientist outweighs ten from strangers.
- **Betweenness** is *how often you are on the only route between two groups*, like the one person who knows both the design team and the finance team.
- **Communities** are *the clusters at a party*: people talk much more within a cluster than across clusters.

---

## Core Concepts

### 1. Centrality Algorithms

| Algorithm | Measures | Orientation | Cost | Good for |
| :--- | :--- | :--- | :--- | :--- |
| **Degree** | Count of relationships | any | very low | Quick popularity, spotting supernodes |
| **PageRank** | Importance by who points at you | `NATURAL` | low, iterative | Ranking influence in citations or links |
| **Betweenness** | Share of shortest paths through a node | `UNDIRECTED` | **high** (sample on big graphs) | Bridges and bottlenecks |

PageRank key settings: `dampingFactor` (default 0.85, the chance of following a link instead of jumping at random), `maxIterations` (default 20), `tolerance`. The result `didConverge` tells you whether it settled.

### 2. Weakly Connected Components (WCC)
WCC labels every node with a `componentId`. Nodes with the same id can reach each other if you ignore edge direction. It is the first thing to run on a new graph: if 99 percent of nodes are in one component and thousands are isolated single nodes, you have an ingestion problem (missing links), not a data-science problem.

### 3. Community Detection

| Algorithm | Idea | Notes |
| :--- | :--- | :--- |
| **Louvain** | Greedily move nodes to raise **modularity**, then merge communities and repeat | Fast, needs an `UNDIRECTED` projection |
| **Leiden** | Louvain plus a refinement step | Guarantees well-connected communities, usually preferred |
| **Label Propagation** | Nodes adopt the most common neighbour label | Very fast, less stable |

**Modularity** (from $-0.5$ to $1$) compares the fraction of edges inside communities with what a random graph would give. Roughly, above $0.3$ shows real structure, but **always check communities by reading some of them**.

```mermaid
flowchart TD
  P["Projection:<br/>UNDIRECTED"] --> WCC["WCC:<br/>one piece?"]
  P --> PR["PageRank:<br/>influence"]
  P --> LV["Leiden:<br/>communities"]
  WCC --> W["write:<br/>componentId"]
  PR --> W2["write:<br/>pagerank"]
  LV --> W3["write:<br/>communityId"]
```

*Caption: Project once, run the three cheap diagnostics, and write each result as its own node property.*

---

## Step-by-Step Walkthrough: Rank, Check, Cluster

**Pinned Versions:** `Python 3.12+`, `graphdatascience 1.x`, `Neo4j 5.x`, `GDS 2.x`

Create `src/m9_centrality_communities.py`:

```python
import os
from graphdatascience import GraphDataScience

gds = GraphDataScience(
    os.environ["NEO4J_URI"],
    auth=(os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"]),
)

# Directed projection for PageRank, undirected one for components and communities
G_dir, _ = gds.graph.project("cite-dir", "Work", "CITES")
G_und, _ = gds.graph.project("cite-und", "Work", {"CITES": {"orientation": "UNDIRECTED"}})

try:
    # 1. Influence: stats first, then write to a NEW property
    stats = gds.pageRank.stats(G_dir, maxIterations=30)
    print("pagerank converged:", stats["didConverge"], "iterations:", stats["ranIterations"])
    gds.pageRank.write(G_dir, maxIterations=30, writeProperty="pagerank")

    # 2. Is the graph one piece?
    wcc = gds.wcc.stats(G_und)
    print("components:", wcc["componentCount"])

    # 3. Communities with Leiden, written back
    leiden = gds.leiden.write(G_und, writeProperty="communityId", randomSeed=42)
    print("communities:", leiden["communityCount"], "modularity:", round(leiden["modularity"], 3))
    assert leiden["modularity"] > 0.3, "No clear community structure: check the projection"
finally:
    G_dir.drop()
    G_und.drop()
    gds.close()
```

**Expected Output (shape):**
```text
pagerank converged: True iterations: 19
components: 3
communities: 14 modularity: 0.62
```

The results are now ordinary properties, so the application can query them with plain Cypher:

```cypher
// Top 5 papers in the biggest community, ranked by influence
MATCH (w:Work)
WITH w.communityId AS c, count(*) AS size ORDER BY size DESC LIMIT 1
MATCH (w:Work {communityId: c})
RETURN w.title, w.pagerank ORDER BY w.pagerank DESC LIMIT 5;
```

> [!TIP]
> Set `randomSeed` (and `concurrency: 1` if you need exactly repeatable runs) when you want the same communities tomorrow. Louvain and Leiden are randomised, and numeric community ids are **labels, not stable identities**. Do not store "community 7" as a business fact, store what the community *contains* or name it from its top topics.

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Louvain on a directed projection** | Error or wrong result | Project `UNDIRECTED` |
| **Treating community ids as stable** | Ids change after the next run | Re-label from content, store a stable name |
| **Running exact betweenness on millions of nodes** | Runs for hours | Use the sampling option or run on a subgraph |
| **Trusting a single run** | Different communities each time | Set `randomSeed`, compare modularity across runs |
| **Overwriting `pagerank` on every run** | A bad run breaks the product | Write a dated property or swap after a `stats` check |
| **Ignoring `didConverge`** | Scores are not final | Raise `maxIterations` or check the graph |

---

## Practice Exercises

### Easy: Which Algorithm?
"Which author connects two otherwise separate research groups?" Pick one algorithm.

<details>
<summary>Show Solution</summary>

Betweenness centrality on the co-authorship graph. Authors with high betweenness lie on many shortest paths between groups.

</details>

### Medium: Read a Result
WCC on your citation graph returns `componentCount = 41,000` for 45,000 nodes. What does it tell you?

<details>
<summary>Show Solution</summary>

Almost every node is isolated, so the `CITES` relationships were barely loaded or the projection used the wrong type. Fix ingestion before running anything else.

</details>

### Hard: Stable Names
Leiden gives you community ids 0 to 13. Describe how to give them names that survive the next run.

<details>
<summary>Show Solution</summary>

For each community compute its three most frequent `:Topic` nodes (a Cypher aggregation), name it from those, and store the name as a property. After a rerun, match new communities to old ones by overlap of member nodes (for example Jaccard similarity of member sets) and carry the old names over.

</details>

### Architecture: 2-Minute Interview Answer
*Prompt:* "How would you add a 'related papers' feature using the graph?"

<details>
<summary>Show Solution</summary>

"I would project the citation graph undirected, run Leiden to get communities, and write `communityId` to each paper. Related papers are the same-community papers ordered by PageRank, optionally filtered by shared topics. I would run the job nightly on a secondary, write to a new property and swap it, and monitor modularity so a bad run is detected before it reaches users."

</details>

---

## Quiz

1. PageRank differs from raw citation count because:
   - A) A citation from an important paper counts more
   - B) It ignores relationships
   - C) It only counts recent papers
   - D) It needs no projection
2. Which projection orientation do Louvain and Leiden need?
   - A) `UNDIRECTED`
   - B) `NATURAL`
   - C) `REVERSE`
   - D) None
3. What does `componentCount` near the node count indicate?
   - A) Almost all nodes are isolated, so links are probably missing
   - B) A perfectly connected graph
   - C) A fast query
   - D) A full page cache
4. What is **modularity**?
   - A) A score of how much more edge density is inside communities than expected at random
   - B) The number of labels
   - C) A memory setting
   - D) A Cypher keyword
5. Why should you not store a raw `communityId` as a stable fact?
   - A) It is a label that can change between runs
   - B) Property names cannot be numbers
   - C) Neo4j forbids integers
   - D) It always equals 0

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

---

## Guided Project Update
- **Added:** `pagerank`, `componentId` check and `communityId` properties on `:Work`, plus `src/m9_centrality_communities.py`.

---

## Summary
1. Degree, PageRank and betweenness answer different "importance" questions.
2. Run WCC first to catch ingestion problems.
3. Leiden (or Louvain) finds communities on an undirected projection. Judge them by modularity and by reading them.
4. Write results to new properties so the application can use plain Cypher.

---

## Glossary
- **PageRank:** Importance score where links from important nodes count more.
- **WCC:** Weakly Connected Components, groups reachable when direction is ignored.
- **Modularity:** A measure of community quality from $-0.5$ to $1$.
- **Leiden:** A community algorithm that refines Louvain and guarantees connected communities.

---

## Next Lesson
In [Lesson 9.4: Similarity, Node Embeddings and Link Prediction](../04-similarity-node-embeddings-and-link-prediction/README.md), you will recommend related papers with similarity scores and learned vectors.

---

## Further Reading
- [GDS Manual: Centrality algorithms](https://neo4j.com/docs/graph-data-science/current/algorithms/centrality/) — Neo4j Official Documentation
- [GDS Manual: Community detection](https://neo4j.com/docs/graph-data-science/current/algorithms/community/) — Neo4j Official Documentation
- [Traag, Waltman, van Eck: From Louvain to Leiden (Scientific Reports, 2019)](https://www.nature.com/articles/s41598-019-41695-z) — Nature Scientific Reports
