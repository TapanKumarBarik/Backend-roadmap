# 9.4 · Similarity, Node Embeddings and Link Prediction

Centrality and communities describe the graph you *have*. This lesson predicts the graph you *should* have: "papers like this one", "authors who should collaborate", "a citation that is probably missing". The tools are **similarity scores**, **node embeddings** (vectors learned from structure) and **link prediction**.

---

## Learning Objectives

- Compute **Node Similarity** (Jaccard) from shared neighbours.
- Create **FastRP** node embeddings and find nearest neighbours with **KNN**.
- Explain how link prediction pipelines are trained and why leakage ruins them.
- Decide when graph embeddings beat plain text embeddings, and when to combine them.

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
flowchart LR
  G["Citation graph"] --> SPLIT["Hide 20 percent of CITES edges"]
  SPLIT --> EMB["FastRP on remaining graph"]
  EMB --> TRAIN["Train classifier"]
  TRAIN --> EVAL["Score the hidden edges: AUCPR"]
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
