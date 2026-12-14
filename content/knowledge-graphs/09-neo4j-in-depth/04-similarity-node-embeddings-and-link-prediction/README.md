# 9.4 · Similarity, Node Embeddings and Link Prediction

<!-- hero: hld -->
**Track 09: Neo4j in Depth · Lesson 4 of 8** · Prerequisites: [Lesson 9.3](../03-centrality-and-community-detection/README.md), [Lesson 8.3](../../08-kg-construction-and-hybrid-systems/03-knowledge-graph-embeddings-and-link-prediction/README.md) · Estimated Reading Time: 35 minutes · Level: Intermediate–Advanced

> [!sixty]
> 1. **Graph signals beat text-only similarity.** Node Similarity (Jaccard) and FastRP embeddings capture shared citations and neighbourhood structure, filtering out isolated or duplicate-abstract papers.
> 2. **FastRP + KNN is fast and training-free.** Use `fastRP.mutate` (e.g., 128 dimensions) inside the projection, then `knn.write` to persist top-$K$ `SIMILAR_TO` edges.
> 3. **Never call GDS at request time.** Precompute `SIMILAR_TO` relationships in a scheduled job so live API requests run plain Cypher in milliseconds.
> 4. **Prevent data leakage in link prediction.** Always hide test edges *before* computing FastRP/node embeddings; otherwise the model reads the test answers from the vectors.
> 5. **Blend graph and text embeddings for cold-start nodes.** New papers with zero citations have no structural signal—combine abstract text embeddings with graph embeddings once links arrive.

Centrality and communities describe the graph you *have*. This lesson predicts the graph you *should* have: "papers like this one", "authors who should collaborate", "a citation that is probably missing". The tools are **similarity scores**, **node embeddings** (vectors learned from structure) and **link prediction**.

---

## Roadmap

Combining structural similarity, FastRP node embeddings, and leak-free link prediction turns graph topology into fast recommendations and missing-edge discovery.

After this lecture you will be able to:
- Compute **Node Similarity** (Jaccard) from shared neighbours.
- Create **FastRP** node embeddings and find nearest neighbours with **KNN**.
- Explain how link prediction pipelines are trained and why leakage ruins them.
- Decide when graph embeddings beat plain text embeddings, and when to combine them.

> [!key]
> Use FastRP (`mutate`) + KNN (`write`) to precompute `SIMILAR_TO` edges for millisecond Cypher serving, hide test edges before embedding to prevent leakage, and blend text embeddings for cold-start nodes.

---

## Prerequisites

- [Lesson 9.3: Centrality and Community Detection](../03-centrality-and-community-detection/README.md) and [Lesson 8.3: Knowledge Graph Embeddings](../../08-kg-construction-and-hybrid-systems/03-knowledge-graph-embeddings-and-link-prediction/README.md).

---

## Why the Old Way Failed vs. Why the New Way Wins

### Production Failure Story: "Related Papers" That Were Only Related by Words
A "related work" panel used text-embedding similarity of abstracts. It recommended papers that *sounded* alike, including a retracted paper with a copied abstract, and missed methods papers that used different words but were cited by the same set of authors. Adding **graph signals** fixed it: Node Similarity on shared citations, and FastRP embeddings that include each paper's neighbourhood. Click-through on the panel rose 22 percent, and the retracted copy dropped out because nothing cited it.

| Signal | Old Way (text only) | New Way (text + graph) |
| :--- | :--- | :--- |
| **"Related to X"** | Abstract wording | Shared citations, shared authors, neighbourhood structure |
| **New paper (no abstract yet)** | No recommendation | Still has references, so it gets a graph embedding |
| **Missing citation** | Invisible | Link prediction scores likely missing edges |
| **Cheating or duplicate content** | Looks relevant | Poorly connected, scores low |

---

## Real-World Analogy & First-Principles Mental Model

Two people are similar not only if they *describe* themselves alike but if they **know the same people**. Node Similarity counts the friends in common. A node embedding goes one step further: it summarises *who you know, who they know, and so on* into a short vector. Two people with similar vectors move in similar circles even if they share no direct friends.

> [!model]
> Think of **Node Similarity** as counting mutual friends (exact overlap), **FastRP** as summarizing each person's 1-hop and 2-hop social circle into a 128-number fingerprint, and **KNN** as finding the 5 people with the closest fingerprints.

> [!pitfall]
> **Leaving supernodes in Node Similarity projections or running GDS per page view.** A supernode linked to everyone causes all-pairs comparisons to explode, and calling GDS on every HTTP request ties API latency and uptime to heavy batch compute. Filter supernodes out and precompute `SIMILAR_TO` on a schedule.

---

## Core Concepts

### 1. Node Similarity (Jaccard)
For two nodes with neighbour sets $A$ and $B$:

$$J(A,B) = \frac{|A \cap B|}{|A \cup B|}$$

GDS `nodeSimilarity` compares nodes of one kind through shared neighbours of another kind, for example two `:Work` nodes through the `:Author` nodes they share, or the works they cite. Settings: `topK` (neighbours kept per node), `similarityCutoff` (drop weak pairs).

```cypher
CALL gds.nodeSimilarity.stream('cite-dir', { topK: 5, similarityCutoff: 0.2 })
YIELD node1, node2, similarity
RETURN gds.util.asNode(node1).title AS paper,
       gds.util.asNode(node2).title AS similar,
       round(similarity, 3) AS jaccard
ORDER BY jaccard DESC LIMIT 10;
```

Cost grows with the number of node pairs that share *something*, so a supernode that everyone links to can blow it up. Filter such nodes out of the projection.

### 2. Node Embeddings with FastRP
**FastRP** (Fast Random Projection) builds a vector of fixed size (for example 128 numbers) for each node from its neighbourhood. It is fast, needs no training, and is a good default. Key settings:

| Setting | Meaning | Typical |
| :--- | :--- | :--- |
| `embeddingDimension` | Vector length | 128 to 256 |
| `iterationWeights` | How much each hop distance counts | `[0.0, 1.0, 1.0]` (hops 1 and 2) |
| `randomSeed` | Repeatability | any fixed number |

Other options are **node2vec** (random-walk based) and **GraphSAGE** (learns a model, can embed *new* nodes, needs training).

### 3. KNN: Nearest Neighbours of Vectors
`gds.knn` takes the embedding property and finds each node's most similar nodes by cosine similarity:

```cypher
CALL gds.fastRP.mutate('cite-und', { embeddingDimension: 128, mutateProperty: 'emb', randomSeed: 7 });
CALL gds.knn.stream('cite-und', { nodeProperties: ['emb'], topK: 5 })
YIELD node1, node2, similarity
RETURN gds.util.asNode(node1).title, gds.util.asNode(node2).title, similarity LIMIT 10;
```

Because `fastRP.mutate` stores the vectors *in the projection*, no database write is needed.

### 4. Link Prediction
A **link prediction pipeline** learns which pairs of nodes are likely to be connected:

1. **Hide** some real relationships (the *test set*) and treat others as positive training examples.
2. **Sample** pairs without a relationship as negative examples.
3. **Compute features** for each pair (for example from embeddings).
4. **Train** a classifier and measure it (AUCPR) on the hidden relationships.
5. **Predict** scores for unconnected pairs.

```mermaid
flowchart TD
  G["Citation graph"] --> SPLIT["Hide 20% of CITES edges"]
  SPLIT --> EMB["FastRP on remaining graph"]
  EMB --> TRAIN["Train classifier"]
  TRAIN --> EVAL["Score hidden edges: AUCPR"]
  EVAL --> PRED["Predict missing citations"]
```

*Caption: Embeddings must be computed on the graph **after** hiding the test edges, otherwise the model has already seen the answers.*

> [!WARNING]
> **Leakage.** If an embedding was computed on the full graph and the test edges were part of it, the evaluation looks excellent and production results are poor. GDS pipelines split the graph for you. If you build features by hand, split first.

---

## Step-by-Step Walkthrough: Related Papers from the Graph

**Pinned Versions:** `Python 3.12+`, `graphdatascience 1.x`, `Neo4j 5.x`, `GDS 2.x`

Create `src/m9_related_papers.py`:

```python
import os
from graphdatascience import GraphDataScience

gds = GraphDataScience(
    os.environ["NEO4J_URI"],
    auth=(os.environ["NEO4J_USER"], os.environ["NEO4J_PASSWORD"]),
)

G, _ = gds.graph.project("cite-und", "Work", {"CITES": {"orientation": "UNDIRECTED"}})
try:
    # 1. Learn a 128-number vector for every paper from its citation neighbourhood
    gds.fastRP.mutate(
        G, embeddingDimension=128, iterationWeights=[0.0, 1.0, 1.0],
        mutateProperty="emb", randomSeed=7,
    )

    # 2. Keep the 5 nearest papers per paper and write them as real relationships
    res = gds.knn.write(
        G, nodeProperties=["emb"], topK=5, similarityCutoff=0.5,
        writeRelationshipType="SIMILAR_TO", writeProperty="score",
    )
    print("relationships written:", res["relationshipsWritten"])
finally:
    G.drop()
    gds.close()
```

The application then needs only plain Cypher, with no GDS at request time:

```cypher
MATCH (:Work {openalex_id: $id})-[s:SIMILAR_TO]->(r:Work)
RETURN r.title, s.score ORDER BY s.score DESC LIMIT 5;
```

**Expected Output (shape):**
```text
relationships written: 6400
```

> [!TIP]
> Precompute and store the result as `SIMILAR_TO` relationships, then rerun the job on a schedule. Calling GDS from every page view is slow and ties your API's uptime to a heavy algorithm.

---

## Production Anti-Patterns

| Mistake | Symptom | Fix |
| :--- | :--- | :--- |
| **Evaluating on edges the embedding saw** | Great offline score, poor live results | Split first, compute embeddings on the training graph only |
| **Node Similarity through a supernode** | Runs for hours, huge output | Remove very high degree nodes from the projection |
| **Different `randomSeed` per run** | Recommendations reshuffle daily | Fix the seed, or accept and monitor drift |
| **Recomputing at request time** | High latency | Precompute to `SIMILAR_TO` and refresh by schedule |
| **Choosing dimension 1024 "for quality"** | Memory and KNN cost grow, no gain | Start at 128, measure before raising |
| **Only graph signals** | Cold-start nodes with no links get nothing | Blend with text embeddings (Lesson 8.4) |

---

## Practice Exercises

### Easy: Compute Jaccard
Paper A cites {1, 2, 3, 4}. Paper B cites {3, 4, 5}. What is their Jaccard similarity?

<details>
<summary>Show Solution</summary>

Intersection {3, 4} has 2 items, union {1, 2, 3, 4, 5} has 5 items, so $J = 2/5 = 0.4$.

</details>

### Medium: Pick the Method
You need recommendations for papers published **today** that have no citations yet. Does FastRP help?

<details>
<summary>Show Solution</summary>

Not by itself: a node with no relationships gets no structural signal. Use text embeddings of the abstract for cold start, then switch to graph signals once links exist. GraphSAGE can embed unseen nodes from their features, but it needs training.

</details>

### Hard: Spot the Leak
A teammate computes FastRP on the whole graph, then splits edges into train and test and reports AUCPR 0.97. Explain the problem.

<details>
<summary>Show Solution</summary>

The embeddings already used the test edges as neighbours, so the model can read the answer from the vectors. Hide the test edges first, compute embeddings on the remaining graph, then score the hidden edges. GDS link prediction pipelines do this split for you.

</details>

### Architecture: 2-Minute Interview Answer
*Prompt:* "Design 'related papers' for a graph with 5 million papers."

<details>
<summary>Show Solution</summary>

"Two candidate sources. A graph source: FastRP on the undirected citation graph followed by KNN, written as `SIMILAR_TO` relationships. A text source: abstract embeddings in a vector index. I merge both candidate lists, rank with a small blend (graph score, text score, PageRank), and serve from precomputed relationships so latency stays in milliseconds. A nightly job on a secondary instance refreshes the graph source. I measure click-through and run offline evaluation with held-out citations, making sure the split happens before embedding."

</details>

---

## Practice Labs & Active Recall

### Lab 1: FastRP (`mutate`) + KNN (`write`) Precomputation
> [!exercise]
> **Goal:** Generate 128-dimensional FastRP embeddings in memory (`mutate`), materialize top-5 `SIMILAR_TO` edges (`write`) with KNN, and query recommendations via plain Cypher.
>
> **Concrete Input:**
> - Projected graph `papers` (`Work`, `CITES` `UNDIRECTED`).
>
> **Expected Output:**
> - `SIMILAR_TO` edges with `score` property persisted in Neo4j; live Cypher query returns top-5 related papers in `<5 ms`.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```cypher
> CALL gds.fastRP.mutate('papers', {
>   embeddingDimension: 128,
>   randomSeed: 42,
>   mutateProperty: 'fastrp'
> });
> CALL gds.knn.write('papers', {
>   nodeProperties: ['fastrp'],
>   topK: 5,
>   writeRelationshipType: 'SIMILAR_TO',
>   writeProperty: 'score'
> });
> // Live serving query (plain Cypher, zero GDS):
> MATCH (w:Work {id: $id})-[r:SIMILAR_TO]->(rec:Work)
> RETURN rec.title, r.score ORDER BY r.score DESC;
> ```
> **Why it works:** FastRP summarizes 1-hop and 2-hop neighborhoods into a 128-d vector without slow neural training, KNN materializes top-5 edges once in batch, and live APIs stay fast and decoupled from GDS.
>
> </details>

### Lab 2: Leak-Free Link Prediction Split
> [!exercise]
> **Goal:** Design a train/test split for predicting missing `:CITES` edges so FastRP embeddings never leak held-out test edges.
>
> **Concrete Input:**
> - `100,000` `:CITES` edges; `80%` train, `20%` test.
>
> **Expected Output:**
> - `gds.alpha.pipeline.linkPrediction` (or manual split) hides the `20%` test edges *before* computing FastRP/Node Similarity features.
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```cypher
> // Wrong: compute FastRP on full graph, then split edges 80/20.
> // Right: project ONLY train edges -> compute FastRP -> score (train + negative) -> evaluate on held-out test edges.
> ```
> **Why it works:** If test edges are present when FastRP runs, the embedding vectors directly encode the test neighbors—inflating validation AUC to ~0.99 while failing completely on truly unseen future citations.
>
> </details>

### Spot the Bug: Data Leakage & Supernode Explosion
> [!exercise]
> **Find the 2 bugs** in this similarity/link-prediction workflow:
> 1. Engineer runs `gds.fastRP.mutate('full_graph', ...)` on all `:CITES` edges, *then* splits `:CITES` 80/20 to train a link-prediction classifier.
> 2. Engineer runs `gds.nodeSimilarity.write` on `(Author)-[:AFFILIATED_WITH]->(Institution)` where `"Unknown Institution"` has 180,000 connected authors.
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> 1. **Bug 1 (Test-edge data leakage):** Computing FastRP before hiding test edges leaks the target links into the node embeddings. **Fix:** Split/hide test edges *first* (or use GDS's built-in `splitRelationships` in the Link Prediction pipeline) before generating embeddings.
> 2. **Bug 2 (Supernode $O(D^2)$ blowup):** `"Unknown Institution"` creates $\frac{180,000^2}{2} \approx 1.62 \times 10^{10}$ candidate pairs in Node Similarity, hanging or OOMing the server. **Fix:** Filter out sentinel/supernodes (`degreeCutoff` or Cypher projection `WHERE inst.id <> 'UNKNOWN'`) before running Node Similarity.
>
> </details>

### What Breaks at 10x Scale? & Trace
At 10x scale ($N = 10\text{M}$ nodes, $d = 128$ float32 FastRP embeddings):
- **FastRP vector memory:** $10^7 \times 128 \times 4\text{ bytes} \approx 5.12\text{ GB}$ just for node properties in the projection.
- **Brute-force KNN:** $O(N^2)$ pairwise cosine similarity = $5 \times 10^{13}$ comparisons (impossible!).
- **Production trace:** GDS KNN uses **NN-Descent** (approximate nearest neighbors, ~$O(N \log N)$), finishing 10M × 128-d top-5 KNN in ~2–4 minutes on 16 cores; writing `topK: 5` creates 50M `SIMILAR_TO` edges served by plain Cypher in `<3 ms`.

```mermaid
flowchart LR
    SPLIT["1. Hide 20% Test Edges<br/>(Zero Leakage)"] --> FRP["2. FastRP.mutate (128d)<br/>(~5.1 GB for 10M nodes)"]
    FRP --> KNN["3. KNN.write (NN-Descent)<br/>(topK=5 SIMILAR_TO)"]
    KNN --> CYP["4. Live Cypher Serve<br/>(<3 ms, Zero GDS)"]
```

### When to Use vs. When NOT to Use Graph Similarity & Embeddings
| Scenario | Use FastRP + KNN / Node Similarity? | Why / Anti-Pattern |
| :--- | :--- | :--- |
| **"Related papers" combining structure + neighborhood** | **Yes** | Captures co-citation circles and filters out isolated duplicate-abstract spam. |
| **Cold-start papers with 0 citations/authors** | **No (blend text embeddings)** | Pure structural embeddings have no signal for disconnected nodes. |
| **Running GDS FastRP/KNN on every user page load** | **No (anti-pattern)** | Ties API latency to batch graph algorithms; precompute `SIMILAR_TO` on a schedule. |
| **Including uncleaned supernodes (`"Unknown"`) in Node Similarity** | **No (anti-pattern)** | Triggers $O(D^2)$ pair explosions; filter supernodes out of the projection. |

### Explain Out Loud in 60s (Active Recall)
1. **Why do graph signals (Node Similarity / FastRP) beat abstract-only text embeddings for "Related Papers"?**
   <details><summary>Model Answer</summary>Text embeddings only measure wording similarity, so they can recommend retracted or duplicate-abstract papers and miss methods papers using different terminology; graph signals capture shared citations and 2-hop neighborhood structure.</details>
2. **What is data leakage in link prediction and how do you prevent it?**
   <details><summary>Model Answer</summary>Data leakage happens when held-out test edges are still present in the graph while FastRP or topological features are computed, letting the model read the test answers. Prevent it by hiding test edges *before* computing embeddings.</details>
3. **Why should live APIs query precomputed `SIMILAR_TO` edges instead of calling GDS at request time?**
   <details><summary>Model Answer</summary>GDS algorithms require in-memory projections and heavy batch CPU/RAM; precomputing `topK` `SIMILAR_TO` edges via `knn.write` lets live APIs serve recommendations in milliseconds using plain Cypher.</details>

---

## Quiz

1. Jaccard similarity of sets $A$ and $B$ is:
   - A) The size of the intersection divided by the size of the union
   - B) The sum of the sizes
   - C) The larger set minus the smaller
   - D) The number of nodes
2. What does FastRP produce?
   - A) A fixed-length vector per node summarising its neighbourhood
   - B) A new database
   - C) A Cypher index
   - D) A backup
3. Why can a supernode ruin Node Similarity?
   - A) Everything connects to it, so the number of compared pairs explodes
   - B) It deletes edges
   - C) It disables KNN
   - D) It has no properties
4. What is leakage in link prediction?
   - A) The model sees the test edges during feature creation or training
   - B) Memory running out
   - C) A network error
   - D) A slow query
5. Why precompute `SIMILAR_TO` relationships?
   - A) Requests become cheap Cypher lookups, independent of GDS
   - B) It is required by Neo4j
   - C) It lowers modularity
   - D) It deletes the projection

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A** · 4. **A** · 5. **A**

</details>

[Take the full 16-question quiz →](/practice/quizzes/kg-neo4j-similarity-embeddings/)

---

## Interview questions

> [!interview]
> Design a "related papers" recommender for a 5-million-paper graph with millisecond API latency.

<details><summary>What a strong answer covers</summary>

- **Graph source:** Run FastRP (`mutate`) + KNN (`write`) on an undirected citation projection in a nightly job on a secondary instance to precompute `SIMILAR_TO` relationships.
- **Cold-start / Text source:** Blend abstract text embeddings from a vector index for brand-new papers that have no citations yet.
- **Serving:** Live API executes a simple indexed Cypher lookup `MATCH (:Work {openalex_id: $id})-[s:SIMILAR_TO]->(r:Work)` in milliseconds without touching GDS.

</details>

> [!interview]
> A teammate computes FastRP embeddings on the full citation graph, splits edges into train/test, and reports 0.97 AUCPR. What is wrong?

<details><summary>What a strong answer covers</summary>

- **Data leakage:** The embeddings already encoded the held-out test edges as neighbours, so the classifier reads the answers from the vectors.
- **Fix:** Hide the test edges *first*, compute FastRP only on the remaining training graph, and then evaluate on the hidden edges (or use GDS's built-in link prediction pipeline, which handles the split automatically).

</details>

> [!interview]
> When should you use Node Similarity (Jaccard) vs. FastRP + KNN, and what breaks Node Similarity?

<details><summary>What a strong answer covers</summary>

- **Node Similarity:** Best when direct 1-hop shared neighbours (e.g., shared authors or references) define similarity; breaks on **supernodes** because pair counts explode quadratically.
- **FastRP + KNN:** Captures multi-hop neighbourhood structure (`iterationWeights`), scales cleanly to millions of nodes, and chains in-memory via `mutate` → `knn.write`.

</details>

---

> [!cheatsheet] Similarity, Embeddings & Link Prediction — Master Cheat Sheet
> ### 1. Methods & Settings
> - **Node Similarity:** Jaccard $J(A,B) = |A \cap B| / |A \cup B|$; filter out supernodes.
> - **FastRP:** `embeddingDimension: 128`, `iterationWeights: [0.0, 1.0, 1.0]`, fixed `randomSeed`; run in `mutate` mode.
> - **KNN:** `gds.knn.write(..., topK=5, similarityCutoff=0.5, writeRelationshipType='SIMILAR_TO')`.
>
> ### 2. Link Prediction & Serving
> - **Prevent Leakage:** Split train/test edges *before* computing embeddings.
> - **Cold Start:** Blend graph embeddings with abstract text embeddings.
>
> ### 3. Production Checklist
> - [ ] Supernodes filtered out before running Node Similarity
> - [ ] `SIMILAR_TO` relationships precomputed in batch so live API uses plain Cypher
> - [ ] Train/test split occurs before FastRP embedding in link prediction
> - [ ] Fixed `randomSeed` set for reproducible recommendations

---

## Guided Project Update
- **Added:** FastRP embeddings and KNN `SIMILAR_TO` relationships on `:Work`, written by `src/m9_related_papers.py`.

---

## Summary
1. Node Similarity counts shared neighbours. Mind supernodes.
2. FastRP turns neighbourhoods into vectors, KNN finds the nearest ones.
3. Link prediction needs a clean split before any feature is computed.
4. Precompute results as relationships so the application uses plain Cypher.

---

## Glossary
- **Jaccard similarity:** Intersection over union of two neighbour sets.
- **FastRP:** A fast, training-free method that builds node embeddings from random projections.
- **KNN:** K-nearest-neighbours search over a vector property.
- **Leakage:** Test information reaching the training or feature step.

---

## Next Lesson
In [Lesson 9.5: Using Neo4j from Applications](../05-using-neo4j-from-applications-drivers-and-transactions/README.md), you will connect a service to Neo4j safely with the official driver.

---

## Further Reading
- [GDS Manual: Similarity algorithms](https://neo4j.com/docs/graph-data-science/current/algorithms/similarity/) — Neo4j Official Documentation
- [GDS Manual: Node embeddings](https://neo4j.com/docs/graph-data-science/current/machine-learning/node-embeddings/) — Neo4j Official Documentation
- [Chen et al.: Fast and Accurate Network Embeddings via Very Sparse Random Projection (CIKM 2019)](https://arxiv.org/abs/1908.11512) — arXiv
