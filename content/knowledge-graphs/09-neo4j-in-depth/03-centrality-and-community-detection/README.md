# 9.3 · The Leiden Algorithm, Louvain and PageRank in Neo4j

<!-- hero: hld -->
**Track 09: Neo4j in Depth · Lesson 3 of 8** · Prerequisites: [Lesson 9.2](../02-graph-data-science-projections-and-algorithm-modes/README.md) · Estimated Reading Time: 35 minutes · Level: Intermediate–Advanced

The **Leiden algorithm** finds communities in a graph. In a citation network, it answers “Which papers form research groups?” PageRank answers a different question, “Which papers have influential citations?”

## How Leiden works on six nodes

Draw two triangles, A–B–C–A and D–E–F–D. Join them with one edge, C–D. Each triangle has three internal edges. Only one edge crosses between the groups.

| Phase | What happens in this graph |
| --- | --- |
| Local moving | Each node starts in its own group. A node can join a neighbouring group when the move improves the objective. |
| Refinement | Within each proposed group, Leiden checks which smaller groups can be joined while preserving connectivity. This is the step Louvain lacks. |
| Aggregation | Collapse the refined groups into nodes and retain the weights between them. Repeat the search on the smaller graph. |

**Check the proposed split.** With seven edges, each triangle accounts for half the total degree. At resolution 1 the modularity of this split is `2 × (3/7 − 0.5²) ≈ 0.357`. A single group scores zero. This compares two candidate partitions. It does not guarantee that a particular run will find the best one.

Try adding several links between the triangles. Recompute the score and inspect which nodes change groups. For the implementation parameters, see the [Neo4j Leiden reference](https://neo4j.com/docs/graph-data-science/current/algorithms/leiden/).

> [!sixty]
> 1. **Choose the right centrality metric.** Degree counts raw links, **PageRank** weights links by the citer's importance, and **Betweenness** finds bridges across groups (sample on large graphs).
> 2. **Run Weakly Connected Components (WCC) first.** If most nodes are isolated, check whether the dataset is sparse or whether the projection dropped relationships.
> 3. **Prefer Leiden over Louvain on `UNDIRECTED` projections.** Leiden refines Louvain to guarantee well-connected communities; compare modularity on the same projection and inspect representative groups.
> 4. **Numeric `communityId`s are ephemeral labels, not stable identities.** Set `randomSeed` for repeatability and name communities by their top `:Topic` nodes or Jaccard overlap across runs.
> 5. **Write results back for plain Cypher serving.** Persist `pagerank` and `communityId` via `write` mode (after checking `stats` and `didConverge`) so live APIs never invoke GDS.

Two questions come up in every real knowledge graph: **"which things matter most?"** (centrality) and **"which things belong together?"** (communities). This lesson answers both on the OpenAlex graph, and shows how to read the numbers without fooling yourself.

---

## Roadmap

Centrality and community detection reveal structural influence and hidden clusters that raw citation counts and static topic labels miss.

After this lecture you will be able to:
- Choose between degree, PageRank and betweenness centrality for a business question.
- Find disconnected pieces with **Weakly Connected Components**.
- Detect communities with **Louvain** or **Leiden** and judge them with modularity.
- Write results back and use them in ordinary Cypher.

> [!key]
> Check graph connectivity with WCC first, rank influence with PageRank (`NATURAL`), detect well-connected clusters with Leiden (`UNDIRECTED` + `randomSeed`), and write results back so live queries stay plain Cypher.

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

> [!model]
> Think of **WCC** as checking whether your city's road map is actually connected before measuring traffic flow: if 41,000 of 45,000 houses have no roads between them, fixing the road loader (`CITES` ingestion) matters more than tuning PageRank.

> [!pitfall]
> **Treating `communityId` integers as permanent business IDs or ignoring `didConverge`.** Louvain and Leiden assign arbitrary numeric IDs that can shift across runs, and an unconverged PageRank (`didConverge: false`) produces incomplete scores. Always check `didConverge`, fix `randomSeed`, and label communities by their content.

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

**Modularity** (from $-0.5$ to $1$) compares the fraction of edges inside communities with what a random graph would give. There is no universal pass mark. Compare partitions on the same graph and inspect their members.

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
    # Compare this score with other runs on the same projection and resolution.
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

## Practice Labs & Active Recall

### Lab 1: WCC Sanity Check Before PageRank
> [!exercise]
> **Goal:** Run Weakly Connected Components (`gds.wcc.stats`) on a projected citation graph, detect an ingestion fragmentation bug, and then run `gds.pageRank.stats` (`NATURAL`) to verify convergence (`didConverge: true`).
>
> **Concrete Input:**
> - Projected graph `cit`: `45,000` `:Work` nodes.
> - `wcc.stats` returns `componentCount: 41,200` (almost every node is isolated!).
>
> **Expected Output:**
> - Halt ranking! Diagnose missing `:CITES` edges in ETL before trusting PageRank.
> - After fixing `:CITES` load (`componentCount: 12`, largest component `94%`), run `gds.pageRank.stats` -> `didConverge: true`.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```cypher
> CALL gds.wcc.stats('cit') YIELD componentCount, componentDistribution;
> // Verify largest component covers most of the graph before running PageRank:
> CALL gds.pageRank.stats('cit', {maxIterations: 20, dampingFactor: 0.85})
> YIELD didConverge, ranIterations, centralityDistribution;
> ```
> **Why it works:** PageRank on a disconnected graph of 41,200 singletons produces uniform baseline scores (`0.15`) that look plausible on a small sample but reflect broken ingestion, not citation influence.
>
> </details>

### Lab 2: Deterministic Leiden Communities + Topic Naming
> [!exercise]
> **Goal:** Run `gds.leiden.write` on an `UNDIRECTED` projection with `randomSeed: 42`, record the modularity, and label each numeric `communityId` by its top `:Topic` via plain Cypher.
>
> **Concrete Input:**
> - Projection `cit_undir` (`CITES` with `orientation: 'UNDIRECTED'`).
>
> **Expected Output:**
> - Community count, modularity, and a Cypher summary mapping `communityId -> top_topic` (e.g., `17 -> "Graph Neural Networks"`).
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```cypher
> CALL gds.leiden.write('cit_undir', {
>   writeProperty: 'communityId',
>   randomSeed: 42
> }) YIELD communityCount, modularity;
>
> MATCH (w:Work)-[:HAS_TOPIC]->(t:Topic)
> WHERE w.communityId IS NOT NULL
> WITH w.communityId AS cid, t.name AS topic, count(*) AS cnt
> ORDER BY cid, cnt DESC
> RETURN cid, collect(topic)[0] AS label, sum(cnt) AS works;
> ```
> **Why it works:** Leiden guarantees well-connected communities (fixing Louvain's disconnected-cluster edge case), `randomSeed` makes runs reproducible, and mapping `communityId` to its dominant `:Topic` gives humans stable, meaningful labels.
>
> </details>

### Spot the Bug: Directed Louvain & Raw Citation Ranking
> [!exercise]
> **Find the 2 bugs** in this analytics script:
> ```cypher
> CALL gds.graph.project('cit_nat', 'Work', 'CITES'); // default NATURAL (directed)
> CALL gds.louvain.write('cit_nat', {writeProperty: 'comm'});
> ```
> And in the API:
> ```cypher
> // "Most influential papers"
> MATCH (w:Work)<-[r:CITES]-() RETURN w.title, count(r) AS score ORDER BY score DESC LIMIT 10;
> ```
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **Bug 1 (Louvain on `NATURAL` directed projection):** Community detection (Louvain/Leiden) optimizes undirected modularity; running on a directed `NATURAL` projection ignores incoming/outgoing symmetry and produces fragmented or invalid communities. **Fix:** Project `CITES` with `orientation: 'UNDIRECTED'` and prefer `gds.leiden` with `randomSeed`.
> 2. **Bug 2 (Raw citation count for influence):** A 2009 survey with 9,000 trivial citations outranks a 2023 breakthrough cited by the top 5 seminal papers. **Fix:** Precompute `gds.pageRank.write` and `ORDER BY w.pagerank DESC`.
>
> </details>

### What Breaks at 10x Scale? & Trace
At 10x scale ($N = 10\text{M}$ nodes, $E = 150\text{M}$ edges):
- **Exact Betweenness Centrality timeout:** Exact shortest-paths betweenness is $O(N \cdot E) \approx 1.5 \times 10^{15}$ operations—taking **days** on 10M nodes!
- **Instability of numeric `communityId`:** Re-running Leiden after adding 50k new papers shifts numeric IDs (`17` becomes `402`), breaking hardcoded dashboard filters.
- **Production trace:** Use `samplingSize: 1000` for Betweenness (<30 s), run PageRank (20 iterations, ~18 s) and Leiden (`UNDIRECTED`, ~25 s) on a secondary, and match new communities to previous ones by **Jaccard overlap** of member IDs or top `:Topic` labels.

```mermaid
flowchart LR
    WCC["1. WCC Sanity Check<br/>(componentCount OK?)"] --> PR["2. PageRank (NATURAL)<br/>(didConverge == true)"]
    WCC --> LEI["3. Leiden (UNDIRECTED)<br/>(inspect groups)"]
    PR --> WR["4. Write Props<br/>(Serve Plain Cypher)"]
    LEI --> WR
```

### When to Use vs. When NOT to Use Centrality & Community Detection
| Question / Scenario | Algorithm to Use | Anti-Pattern to Avoid |
| :--- | :--- | :--- |
| **"Which papers are most influential?"** | **PageRank** (`NATURAL`) | Don't use raw in-degree if citer prestige matters. |
| **"Which node bridges two research fields?"** | **Betweenness** (with `samplingSize` at scale) | Don't run exact all-pairs Betweenness on >100k nodes. |
| **"Which papers form tight clusters?"** | **Leiden** (`UNDIRECTED`, `randomSeed`) | Don't treat numeric `communityId` as a permanent ID across runs. |
| **"Is our ingestion graph connected?"** | **WCC** first | Don't skip WCC and tune PageRank on a broken, disconnected graph. |

### Explain Out Loud in 60s (Active Recall)
1. **Why should you run Weakly Connected Components (WCC) before PageRank or Leiden?**
   <details><summary>Model Answer</summary>WCC immediately reveals ingestion or projection bugs—if `componentCount` is nearly equal to your node count, your edges didn't load properly and downstream centrality or community scores are meaningless.</details>
2. **Why is Leiden preferred over Louvain, and what modularity score signals real structure?**
   <details><summary>Model Answer</summary>Louvain can occasionally produce internally disconnected communities; Leiden adds a refinement phase guaranteeing well-connected clusters. Compare the score with a baseline on the same graph and inspect the resulting groups.</details>
3. **Why shouldn't downstream APIs hardcode `w.communityId = 17`?**
   <details><summary>Model Answer</summary>Numeric `communityId`s are arbitrary cluster labels assigned per run and can shift as the graph grows; instead, name communities by their top `:Topic` or match across runs using Jaccard overlap.</details>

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

[Take the full 16-question quiz →](/practice/quiz/kg-neo4j-centrality-community/)

---

## Interview questions

> [!interview]
> How would you build a "most influential & related papers" feature on a 5-million-paper citation graph?

<details><summary>What a strong answer covers</summary>

- Project the citation graph (`NATURAL` for PageRank, `UNDIRECTED` for WCC and Leiden).
- Run WCC as a sanity check, then PageRank (checking `didConverge`) and Leiden (`randomSeed`, comparing modularity).
- Write `pagerank` and `communityId` back to `:Work` nodes (writing to a new property and swapping after `stats` checks) on a secondary instance so live requests use fast indexed Cypher.

</details>

> [!interview]
> WCC returns `componentCount = 41,000` on a 45,000-node citation graph. What happened and what do you do next?

<details><summary>What a strong answer covers</summary>

- Nearly every node is isolated, pointing to missing `CITES` relationships in ingestion or a wrong relationship type in the GDS projection.
- Halt downstream centrality/community jobs, inspect the ETL loader and projection definition, and fix connectivity before re-running analytics.

</details>

> [!interview]
> How do you keep Leiden community names stable across nightly re-runs?

<details><summary>What a strong answer covers</summary>

- Numeric `communityId`s are arbitrary labels, not stable identities.
- Fix `randomSeed` (and `concurrency: 1` if strict determinism is needed), name each community from its top `:Topic` nodes, and match new communities to previous ones by member-set Jaccard overlap.

</details>

---

> [!cheatsheet] Centrality & Community Detection — Master Cheat Sheet
> ### 1. Algorithm Selection
> - **Degree:** Raw neighbour count (`any` orientation, very cheap).
> - **PageRank:** Weighted influence (`NATURAL` orientation; check `didConverge`).
> - **Betweenness:** Shortest-path bridges (`UNDIRECTED`, expensive—sample on large graphs).
> - **WCC:** Connectivity sanity check (`UNDIRECTED`; run first).
> - **Leiden / Louvain:** Community detection (`UNDIRECTED`; check `modularity` and set `randomSeed`).
>
> ### 2. Production Checklist
> - [ ] WCC run first to verify graph connectivity
> - [ ] `PageRank` verified with `didConverge == True`
> - [ ] `Leiden` run on `UNDIRECTED` projection with `randomSeed` and `modularity`
> - [ ] Communities named by top `:Topic`s or member overlap rather than raw `communityId`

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
