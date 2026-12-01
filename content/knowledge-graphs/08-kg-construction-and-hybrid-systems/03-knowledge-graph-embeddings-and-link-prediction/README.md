# Lesson 8.3: Knowledge Graph Embeddings & Link Prediction `[Advanced/ML]`

> **Time:** ~35 minutes | **Level:** Advanced | **Prerequisites:** Modules 1, 4, 6

*(Track Note: **Advanced / ML** — Essential if you build recommendation systems, citation prediction, or hybrid neural-symbolic AI over Knowledge Graphs.)*

OWL reasoners and SPARQL rules excel at **exact, deterministic logic** (*"If Alice co-authored with Bob, Bob co-authored with Alice"*).

But what about **probabilistic, fuzzy questions**?
- *"Which two researchers who have **never** worked together are most likely to collaborate next year?"*
- *"Which unlinked topic is most relevant to this new paper?"*

**Knowledge Graph Embeddings (KGEs)** solve this by mapping every node (entity) and edge type (relation) into a continuous vector space ($\mathbb{R}^d$), turning missing-link prediction into fast vector math!

---

## 1. How TransE & KGEs Work

In **TransE** (Translating Embeddings), every entity $h, t$ and relation $r$ gets a vector $\mathbf{h}, \mathbf{r}, \mathbf{t} \in \mathbb{R}^d$. A true triple $(h, r, t)$ should satisfy:

$$\mathbf{h} + \mathbf{r} \approx \mathbf{t}$$

```mermaid
flowchart LR
    H["Vector h (oa:ada)"] -->|"+ Vector r (:authored)"| SUM["h + r"]
    SUM -. "Small distance = High link probability!" .-> T["Vector t (oa:paper_1)"]
```

### Popular KGE Models Compared

| Model | Geometry | Strength | Limitation |
| :--- | :--- | :--- | :--- |
| **TransE** | Vector translation ($\mathbf{h} + \mathbf{r} \approx \mathbf{t}$) | Simple, fast baseline for 1-to-1 & hierarchical links | Struggles with 1-to-N (*one author -> 50 papers*) and symmetric relations |
| **RotatE** | Complex-plane rotation ($\mathbf{h} \circ \mathbf{r} \approx \mathbf{t}$) | Captures **symmetric, antisymmetric, inverse, and compositional** patterns | Higher compute than TransE |
| **DistMult** | Bilinear dot product | Great for **symmetric** relations (`:coauthoredWith`) | Cannot distinguish link direction (`A -> B` vs. `B -> A`) |

---

## 2. Scoring Candidate Links with TransE in Python

You don't need a GPU cluster to understand KGE scoring! Here is the exact TransE distance function in pure Python (`math.dist` / L2 norm) ranking candidate `:cites` targets:

```python
import math

def transe_score(h: list[float], r: list[float], t: list[float]) -> float:
    """Lower L2 distance ||h + r - t|| means higher plausibility."""
    predicted_t = [hi + ri for hi, ri in zip(h, r)]
    return math.dist(predicted_t, t)

# Learned 3D toy embeddings
emb_w1 = [1.0, 0.2, 0.5]
emb_cites = [0.5, 0.3, -0.1]

candidates = {
    "oa:w2 (Graph Reasoners)": [1.48, 0.52, 0.39],
    "oa:w3 (Cooking Recipes)": [-2.0, 1.5, 3.0],
}

ranked = sorted(
    ((name, transe_score(emb_w1, emb_cites, vec)) for name, vec in candidates.items()),
    key=lambda x: x[1],
)
for name, dist in ranked:
    print(f"{name}: L2 distance = {dist:.4f}")
```

**Output:**
```text
oa:w2 (Graph Reasoners): L2 distance = 0.0300
oa:w3 (Cooking Recipes): L2 distance = 4.4601
```

> [!WARNING]
> **Embeddings Predict—They Do Not Guarantee Truth:** A KGE score is a **statistical plausibility rank**, never a verified fact. Always run **SHACL validation** or human/source verification before writing predicted links back into a production Knowledge Graph!

---

## 3. Common Mistakes & How to Avoid Them

1. **Using TransE for `1-to-N` relations without checking:** In TransE, if `oa:ada :authored` 50 papers, all 50 paper vectors are pushed toward the single point $\mathbf{ada} + \mathbf{authored}$. Use **RotatE** or **ComplEx** for multi-valued relations.
2. **Evaluating KGEs without Filtered Ranking:** During evaluation, don't penalize a model for ranking *another already-known true paper* above your test paper—filter out known training triples when computing **MRR** (Mean Reciprocal Rank) and **Hits@10**.

---

## 4. Exercises

### Exercise 1: TransE Symmetry Limitation
Why does TransE struggle when `:coauthoredWith` is symmetric ($A \to B$ and $B \to A$)?

<details>
<summary>Show Solution</summary>

If $\mathbf{a} + \mathbf{r} = \mathbf{b}$ and $\mathbf{b} + \mathbf{r} = \mathbf{a}$, then adding them gives $2\mathbf{r} = \mathbf{0}$, forcing $\mathbf{r} = \mathbf{0}$ and collapsing $\mathbf{a} = \mathbf{b}$!

</details>

### Exercise 2: Pick the Right Model
Which KGE model (`TransE`, `DistMult`, `RotatE`) handles *both* symmetric (`:coauthoredWith`) and inverse (`:authored` / `:authoredBy`) relations cleanly?

<details>
<summary>Show Solution</summary>

**RotatE** (180-degree complex-plane rotation handles symmetry, while conjugate rotation handles inverses).

</details>

### Exercise 3: Safe Link Prediction Workflow
If a KGE model predicts `oa:w1 :fundedBy oa:grant_99` with high confidence, what should happen before inserting it into Fuseki?

<details>
<summary>Show Solution</summary>

Tag it as a **candidate/predicted edge** (or via RDF-star provenance with confidence score) and verify with SHACL (`oa:grant_99 a :Grant`) and human/LLM source evidence before promoting it to ground truth.

</details>

---

## Summary
- **Knowledge Graph Embeddings (KGEs)** map entities and relations into vectors for **link prediction** and recommendation.
- **TransE** ($\mathbf{h} + \mathbf{r} \approx \mathbf{t}$) is a simple baseline; **RotatE** handles symmetry, inverses, and composition.
- Keep predicted links separate from verified facts until validated.

## Glossary
- **Knowledge Graph Embedding (KGE):** Mapping graph entities and relations into low-dimensional vectors so link plausibility can be scored mathematically.
- **TransE:** A foundational KGE model representing relations as vector translations ($\mathbf{h} + \mathbf{r} \approx \mathbf{t}$).
- **Link Prediction:** Inferring missing or future edges $(h, r, ?)$ using graph topology or embeddings.

## Next Lesson
In [Lesson 8.4: GraphRAG & LLM-to-KG Integration](../04-graphrag-and-llm-kg-integration/README.md), we combine Knowledge Graphs with Large Language Models—both using KGs to stop LLM hallucinations (**GraphRAG**) and using schemas + SHACL to constrain LLM triple extraction!

## Further Reading
- [NetworkX Documentation](https://networkx.org/documentation/stable/)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/)

---

## BIBLE UPDATE
- **Added `[Advanced/ML]` Track:** KGE fundamentals (`TransE`, `DistMult`, `RotatE`), Python L2 scoring demo, and candidate-link validation guardrails.
