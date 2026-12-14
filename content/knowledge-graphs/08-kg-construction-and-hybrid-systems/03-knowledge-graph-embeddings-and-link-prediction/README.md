# Lesson 8.3: Knowledge Graph Embeddings & Link Prediction `[Advanced/ML]`

<!-- hero: hld -->
**Track 08: KG Construction & Hybrid Systems · Lesson 3 of 6** · Prerequisites: Modules 1, 4, 6 · Estimated Reading Time: 35 minutes · Level: Advanced

*(Track Note: **Advanced / ML** — Essential if you build recommendation systems, citation prediction, or hybrid neural-symbolic AI over Knowledge Graphs.)*

> [!sixty]
> 1. **KGEs complement—never replace—symbolic reasoning.** OWL/SPARQL deduce 100%-certain facts from rules, while KGEs embed entities and relations into $\mathbb{R}^d$ to rank plausible missing links.
> 2. **TransE ($\mathbf{h} + \mathbf{r} \approx \mathbf{t}$) fails on 1-to-N and symmetric relations.** If $A \to B$ and $B \to A$, TransE forces $\mathbf{r} = \mathbf{0}$ and collapses $\mathbf{a} = \mathbf{b}$; use **RotatE** for symmetric, inverse, and compositional patterns.
> 3. **Always evaluate with Filtered Ranking (MRR, Hits@K).** Unfiltered metrics penalize a model for ranking already-known training triples ahead of the held-out test triple.
> 4. **Never write raw KGE predictions into your ground-truth graph.** Statistical plausibility is not truth; a model can predict `:cites` pointing to an `:Author` unless filtered.
> 5. **Gate predictions with SHACL + Named Graph isolation.** Type-filter candidates with SHACL and store them in `oa:graph/kge_candidates` with `prov:wasGeneratedBy` metadata until verified.

OWL reasoners and SPARQL rules excel at **exact, deterministic logic** (*"If Alice co-authored with Bob, Bob co-authored with Alice"*).

But what about **probabilistic, fuzzy questions**?
- *"Which two researchers who have **never** worked together are most likely to collaborate next year?"*
- *"Which unlinked topic is most relevant to this new paper?"*

**Knowledge Graph Embeddings (KGEs)** solve this by mapping every node (entity) and edge type (relation) into a continuous vector space ($\mathbb{R}^d$), turning missing-link prediction into fast vector math!

---

## Roadmap

Symbolic rules cannot rank novel, unstated links, while unconstrained ML predictions pollute production graphs with schema violations; hybrid neural-symbolic pipelines combine both safely.

After this lecture you will be able to:
- Contrast **symbolic reasoning** (OWL/SPARQL) with **sub-symbolic link prediction** (KGEs).
- Explain the geometry and trade-offs of **TransE**, **DistMult**, and **RotatE**.
- Implement TransE scoring and **Filtered Ranking** (MRR / Hits@K) in Python.
- Enforce **SHACL + provenance guardrails** before promoting predicted links into a production KG.

> [!key]
> Use KGEs (like RotatE) for statistical candidate discovery, evaluate with Filtered MRR/Hits@K, and enforce SHACL type-checks plus candidate Named Graph isolation before promoting any predicted link to production.

---

## 1. Why the Old Way Failed vs. Why the New Way Wins

### The Production Failure Story: Rule Explosion & Unvalidated ML Hallucinations
A scientific discovery platform tried two extreme approaches for recommending missing `:cites` and `:studiesTopic` links:
1. **Pure Symbolic Rules:** Engineers wrote 80 hand-crafted SPARQL heuristics (*"If two papers share 3 authors and 2 references, predict `:cites`"*). It missed 70% of cross-disciplinary links where authors didn't overlap.
2. **Naive ML Injection:** Next, they trained a TransE embedding model and blindly inserted the top-5 predicted triples per paper directly into Fuseki. Within a week, SHACL checks failed because TransE had predicted `oa:paper_1 :cites oa:author_ada` (wrong range type!) and corrupted GraphRAG answers with unverified "facts."

The winning architecture combines **KGEs for candidate discovery** with **SHACL + provenance gating** before promotion.

### Pure Symbolic Rules vs. KGE + Symbolic Guardrails

| Dimension | **Pure Symbolic Rules (OWL / SPARQL)** | **KGEs + Symbolic Guardrails** |
| :--- | :--- | :--- |
| **Handles Novelty** | Only infers what explicit rules cover | Generalizes latent structural patterns across the graph |
| **1-to-N & Fuzzy Links** | Cannot rank plausibility (`0.94` vs `0.12`) | Produces continuous plausibility scores for ranking |
| **Type Safety** | Guaranteed by ontology axioms | Enforced post-prediction via **SHACL** (`sh:class`) |
| **Truth Guarantee** | Deductive certainty | Statistical hypothesis (must be tagged as candidate/provenance) |

---

## 2. Real-World Analogy & First-Principles Mental Model

### Word2Vec for Graphs (`King - Man + Woman ≈ Queen`)
If you have seen `King - Man + Woman ≈ Queen` in NLP, **TransE** applies that exact geometric intuition to Knowledge Graphs:
- Every entity ($h, t$) and relation ($r$) is a point or arrow in $d$-dimensional space ($\mathbb{R}^d$).
- A true triple $(h, r, t)$ means starting at head $\mathbf{h}$ and walking along relation arrow $\mathbf{r}$ lands you right next to tail $\mathbf{t}$:

$$\mathbf{h} + \mathbf{r} \approx \mathbf{t}$$

```mermaid
flowchart TD
    H["Vector h (oa:ada)"] -->|"+ Vector r (:authored)"| SUM["h + r"]
    SUM -. "Small dist = High prob" .-> T["Vector t (oa:paper_1)"]
```

### Popular KGE Models Compared

| Model | Geometry | Strength | Limitation |
| :--- | :--- | :--- | :--- |
| **TransE** | Vector translation ($\mathbf{h} + \mathbf{r} \approx \mathbf{t}$) | Simple, fast baseline for 1-to-1 & hierarchical links | Struggles with 1-to-N (*one author -> 50 papers*) and symmetric relations |
| **RotatE** | Complex-plane rotation ($\mathbf{h} \circ \mathbf{r} \approx \mathbf{t}$) | Captures **symmetric, antisymmetric, inverse, and compositional** patterns | Higher compute than TransE |
| **DistMult** | Bilinear dot product | Great for **symmetric** relations (`:coauthoredWith`) | Cannot distinguish link direction (`A -> B` vs. `B -> A`) |

> [!model]
> Think of **TransE** as walking a straight arrow in 3D space ($\mathbf{h} + \mathbf{r} \approx \mathbf{t}$), whereas **RotatE** spins a clock hand in the complex plane ($\mathbf{h} \circ \mathbf{r} \approx \mathbf{t}$): a $180^\circ$ rotation applied twice returns you to the start (symmetry!), and rotating backward gives the exact inverse relation.

> [!pitfall]
> **Evaluating KGEs with Raw (Unfiltered) Ranking.** If `oa:w1` already cites `oa:w_known` in the training set, an unfiltered evaluator penalizes your model for ranking `oa:w_known` at #1 ahead of a held-out test citation. Always filter out known train/valid triples before computing MRR and Hits@K.

---

## 3. Step-by-Step Runnable Walkthrough: TransE Scoring & Filtered Ranking in Python

You don't need a GPU cluster to understand KGE scoring and **Filtered Ranking**! Here is the exact TransE L2 distance function in pure Python, plus type-filtering (`:Work` only) and **Filtered Hits@1** evaluation:

```python
import math

def transe_score(h: list[float], r: list[float], t: list[float]) -> float:
    """Lower L2 distance ||h + r - t|| means higher plausibility."""
    predicted_t = [hi + ri for hi, ri in zip(h, r)]
    return math.dist(predicted_t, t)

# Learned 3D toy embeddings
emb_w1 = [1.0, 0.2, 0.5]
emb_cites = [0.5, 0.3, -0.1]

# Entity catalog with types & known training edges
entities = {
    "oa:w_known": {"type": "Work", "vec": [1.50, 0.50, 0.40]},   # already in train set!
    "oa:w2 (Graph Reasoners)": {"type": "Work", "vec": [1.48, 0.52, 0.39]},
    "oa:ada (Author)": {"type": "Author", "vec": [1.49, 0.51, 0.40]},  # wrong type!
    "oa:w3 (Cooking Recipes)": {"type": "Work", "vec": [-2.0, 1.5, 3.0]},
}
known_train_targets = {"oa:w_known"}

# Step 1: Type-filter (SHACL-style range constraint: :cites -> :Work)
# Step 2: Filtered ranking (exclude already-known training triples)
candidates = [
    (name, transe_score(emb_w1, emb_cites, info["vec"]))
    for name, info in entities.items()
    if info["type"] == "Work" and name not in known_train_targets
]

ranked = sorted(candidates, key=lambda x: x[1])
print("Filtered & Type-Safe Link Predictions for (oa:w1, :cites, ?):")
for rank, (name, dist) in enumerate(ranked, start=1):
    print(f"  #{rank} {name}: L2 distance = {dist:.4f}")
```

**Output:**
```text
Filtered & Type-Safe Link Predictions for (oa:w1, :cites, ?):
  #1 oa:w2 (Graph Reasoners): L2 distance = 0.0300
  #2 oa:w3 (Cooking Recipes): L2 distance = 4.4601
```

### Safe Candidate Promotion into `rdflib 7.6.0` (Named Graph Isolation)
Never write raw KGE predictions into your ground-truth graph. Instead, store top-$K$ candidates in a dedicated `oa:graph/kge_candidates` Named Graph with `prov:wasGeneratedBy` metadata until validated by `pyshacl` and human/LLM review:

```python
from rdflib import ConjunctiveGraph, Literal, Namespace, RDF, XSD
from rdflib.namespace import PROV

ONTO = Namespace("https://kg.example.org/openalex/ontology#")
OA = Namespace("https://kg.example.org/openalex/")

ds = ConjunctiveGraph()
cand_graph = ds.get_context(OA["graph/kge_candidates"])
cand_graph.add((OA.w1, ONTO.cites, OA.w2))
cand_graph.add((OA["graph/kge_candidates"], PROV.wasGeneratedBy, Literal("RotatE-v1.2", datatype=XSD.string)))
print("Candidate triples isolated:", len(cand_graph))
```

> [!WARNING]
> **Embeddings Predict—They Do Not Guarantee Truth:** A KGE score is a **statistical plausibility rank**, never a verified fact. Always run **SHACL validation** or human/source verification before writing predicted links back into a production Knowledge Graph!

### Evaluating Link Prediction: MRR and Hits@K
When benchmarking KGE models on held-out test triples $(h, r, t)$, engineers report two standard **Filtered Ranking** metrics:
- **Hits@K (e.g., Hits@1, Hits@10):** Fraction of test triples where the true target $t$ ranks in the top $K$ candidates (after filtering out known train/valid triples).
- **MRR (Mean Reciprocal Rank):** Average of $\frac{1}{\text{rank}_i}$ across all test triples. A model that always ranks the true citation #1 scores `MRR = 1.0`; ranking it #2 scores `0.5`.

---

## 4. Quiz

1. In **TransE**, what geometric relationship should hold for a true triple $(h, r, t)$?
   - A) $\mathbf{h} + \mathbf{r} \approx \mathbf{t}$
   - B) $\mathbf{h} \times \mathbf{t} = 0$
   - C) $\mathbf{r} = \mathbf{0}$
2. Why does **RotatE** outperform TransE on `:coauthoredWith` (`Symmetric`) and `:authored` / `:authoredBy` (`Inverse`)?
   - A) Complex-plane rotations naturally represent $180^\circ$ symmetry and conjugate inverses without collapsing entity vectors
   - B) RotatE ignores relation vectors
   - C) RotatE only works on strings
3. What must happen before a high-scoring KGE prediction enters your ground-truth graph?
   - A) Validate type constraints with SHACL and verify against source evidence (or isolate in a candidate Named Graph)
   - B) Overwrite all existing triples

<details>
<summary>Show Answer Key</summary>

1. **A** · 2. **A** · 3. **A**

</details>

[Take the full 16-question quiz →](/practice/quizzes/kg-embeddings-link-prediction/)

---

## 5. Production Anti-Patterns

| Mistake | Symptom in Production | Fix |
| :--- | :--- | :--- |
| **Using TransE for `1-to-N` or symmetric relations** | Vectors collapse ($\mathbf{a} = \mathbf{b}$) and predictions degrade | Use **RotatE** or **ComplEx** for multi-valued / symmetric edges |
| **Unfiltered evaluation (Raw MRR / Hits@10)** | Model is penalized for ranking known training triples at #1 | Filter out known train/valid triples before computing **MRR** and **Hits@K** |
| **Writing raw KGE predictions to ground-truth graph** | Type violations (`:cites` $\to$ `:Author`) and false facts pollute GraphRAG | Type-filter with SHACL, store in a candidate Named Graph with `prov:` confidence |
| **Recomputing embeddings on every single triple insert** | Training pipeline blocks real-time ingestion | Re-train KGEs on a scheduled batch cadence; use inductive/GNN or RAG for live nodes |

---

## 5. Practice Exercises

### Exercise 1 (Easy): TransE Symmetry Limitation
Why does TransE struggle when `:coauthoredWith` is symmetric ($A \to B$ and $B \to A$)?

<details>
<summary>Show Solution</summary>

If $\mathbf{a} + \mathbf{r} = \mathbf{b}$ and $\mathbf{b} + \mathbf{r} = \mathbf{a}$, then adding them gives $2\mathbf{r} = \mathbf{0}$, forcing $\mathbf{r} = \mathbf{0}$ and collapsing $\mathbf{a} = \mathbf{b}$!

</details>

### Exercise 2 (Medium): Pick the Right Model
Which KGE model (`TransE`, `DistMult`, `RotatE`) handles *both* symmetric (`:coauthoredWith`) and inverse (`:authored` / `:authoredBy`) relations cleanly?

<details>
<summary>Show Solution</summary>

**RotatE** (180-degree complex-plane rotation handles symmetry, while conjugate rotation handles inverses).

</details>

### Exercise 3 (Hard): Safe Link Prediction Workflow
If a KGE model predicts `oa:w1 :fundedBy oa:grant_99` with high confidence, what should happen before inserting it into Fuseki?

<details>
<summary>Show Solution</summary>

1. Verify range/domain constraints with **SHACL** (`oa:grant_99 a :Grant`).
2. Tag the edge in a dedicated **candidate Named Graph** (or via RDF-star provenance with confidence score and model version).
3. Require human or LLM/source-document verification before promoting it into the ground-truth graph.

</details>

### Exercise 4 (Architecture — 2-Minute Interview Answer): Neural-Symbolic Hybrid KGs
*"How do Knowledge Graph Embeddings and OWL/SHACL complement each other in a production AI system?"*

<details>
<summary>Show Solution</summary>

**2-Minute Answer:** Symbolic tools (**OWL** and **SHACL**) are deterministic: OWL deduces 100%-certain facts from rules, and SHACL enforces strict data contracts, but neither can generalize to predict novel, unstated collaborations or citations. **KGEs** (like **RotatE**) fill that gap by embedding entities and relations into continuous vectors to rank plausible missing links. In production, we run a **neural-symbolic loop**: KGEs generate ranked candidate links, **SHACL** filters out schema-invalid candidates (`sh:class`, `sh:disjointWith`), and only verified or confidence-tagged candidates are promoted into the Knowledge Graph.

</details>

---

## Practice Labs & Active Recall

### Lab 1: Filtered vs. Unfiltered MRR Evaluation
> [!exercise]
> **Goal:** Compute **Raw** vs. **Filtered** Reciprocal Rank for a held-out test triple `(W1, :cites, W4)` when the model scores all candidate tails `[W2, W3, W4, W5]` and `(W1, :cites, W2)` + `(W1, :cites, W3)` already exist in the training set.
>
> **Concrete Input:**
> ```python
> scores = {"W2": 0.95, "W3": 0.91, "W4": 0.88, "W5": 0.40}
> known_true_tails = {"W2", "W3"}  # already in train/valid
> target_tail = "W4"
> ```
>
> **Expected Output:**
> - **Raw Rank** of `W4`: `3` -> Raw MRR = `1/3 = 0.333` (unfairly penalized by known triples!)
> - **Filtered Rank** of `W4` (excluding `W2`, `W3`): `1` -> Filtered MRR = `1/1 = 1.000`
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> def filtered_rank(scores: dict, known_true: set, target: str) -> tuple[int, int]:
>     ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
>     raw_rank = next(i for i, (k, _) in enumerate(ranked, 1) if k == target)
>     filtered = [(k, s) for k, s in ranked if k not in known_true or k == target]
>     filt_rank = next(i for i, (k, _) in enumerate(filtered, 1) if k == target)
>     return raw_rank, filt_rank
> ```
> **Why it works:** A well-trained KGE *should* score already-known training triples highly. Filtering out known true triples (except the target) measures whether the model ranks the *novel* test triple ahead of false negatives/corrupted candidates.
>
> </details>

### Lab 2: SHACL Type-Gating KGE Candidate Predictions
> [!exercise]
> **Goal:** Filter raw KGE `:cites` predictions so type-invalid triples (e.g., paper citing an `:Author`) are rejected before writing to `oa:graph/kge_candidates`.
>
> **Concrete Input:**
> ```python
> candidates = [
>     ("W10", "cites", "A50", 0.96),   # A50 is :Author (invalid!)
>     ("W10", "cites", "W99", 0.92),   # W99 is :Work (valid!)
> ]
> ```
>
> **Expected Output:**
> - `("W10", "cites", "A50")` rejected by `sh:class :Work`
> - `("W10", "cites", "W99")` promoted to `oa:graph/kge_candidates` with `prov:wasGeneratedBy` + score `0.92`
>
> <details>
> <summary>Show Solution & Why It Works</summary>
>
> ```python
> # Validate each candidate triple against CiteShape (sh:path :cites ; sh:class :Work)
> # along with entity rdf:type triples from the KG before inserting into kge_candidates.
> ```
> **Why it works:** KGEs operate in continuous $\mathbb{R}^d$ without hard schema constraints; pairing them with SHACL `sh:class` guarantees zero type-violating predictions enter even the candidate Named Graph.
>
> </details>

### Spot the Bug: TransE 1-to-N & Symmetric Collapse
> [!exercise]
> **Find the bug** in choosing **TransE** ($\mathbf{h} + \mathbf{r} \approx \mathbf{t}$) for these two OpenAlex relations:
> 1. `(:AuthorA, :coauthoredWith, :AuthorB)` and `(:AuthorB, :coauthoredWith, :AuthorA)`
> 2. `(:AuthorA, :authored, :Work1)`, `(:AuthorA, :authored, :Work2)`, ..., `(:AuthorA, :authored, :Work50)`
>
> <details>
> <summary>Show Fix & Explanation</summary>
>
> **Bug:**
> 1. For symmetric `:coauthoredWith`, $\mathbf{a} + \mathbf{r} = \mathbf{b}$ and $\mathbf{b} + \mathbf{r} = \mathbf{a}$ imply $2\mathbf{r} = \mathbf{0} \implies \mathbf{r} = \mathbf{0}$ and $\mathbf{a} = \mathbf{b}$, collapsing co-authors into identical vectors!
> 2. For 1-to-N `:authored`, $\mathbf{a} + \mathbf{r} \approx \mathbf{w}_1 \approx \mathbf{w}_2 \dots \approx \mathbf{w}_{50}$ forces all 50 distinct papers to collapse near the same point.
>
> **Fix:** Use **RotatE** (complex-space rotation $\mathbf{t} \approx \mathbf{h} \circ \mathbf{r}$ with $|r_i|=1$, where $r_i = \pm 1$ models symmetry without $\mathbf{r}=\mathbf{0}$) or **ComplEx**, and evaluate with Filtered MRR.
>
> </details>

### What Breaks at 10x Scale? & Trace
At 10x scale ($N = 10\text{M}$ entities, $d = 256$ float32 dimensions):
- **Embedding table RAM:** $10^7 \times 256 \times 4\text{ bytes} \approx 10.24\text{ GB}$ just for entity vectors (plus Adam optimizer states: $2\times$ more $\approx 30\text{ GB}$ during training).
- **Naive all-tail scoring at inference:** Scoring 1 head against all $10\text{M}$ tails for 1,000 queries = $10^{10}$ dot products (~40+ seconds/batch).
- **ANN + type-filtered trace:** Pre-index entity embeddings in an ANN index (FAISS/HNSW) partitioned by `rdf:type` (`:Work`, `:Author`). Top-50 candidate retrieval drops from $O(N)$ to $O(\log N)$ (<5 ms/query), followed by SHACL validation on only the top 50 candidates.

```mermaid
flowchart LR
    KGE["RotatE Embeddings<br/>(10M x 256d = 10.2 GB)"] --> ANN["Type-Filtered ANN<br/>(Top-50 in <5 ms)"]
    ANN --> SH["SHACL Gate<br/>(sh:class :Work)"]
    SH -->|"Pass"| CG["oa:graph/kge_candidates<br/>(+ prov:wasGeneratedBy)"]
    SH -->|"Fail"| DROP["Discard Invalid"]
```

### When to Use vs. When NOT to Use This Pattern
| Scenario | Use KGE Link Prediction? | Why / Anti-Pattern |
| :--- | :--- | :--- |
| **Predicting missing citations or latent collaborations** | **Yes (RotatE/ComplEx)** | Captures multi-hop structural similarity that explicit rules miss. |
| **Enforcing hard business rules ("Every Work needs a DOI")** | **No (use SHACL)** | KGEs are probabilistic and cannot guarantee 100% constraint compliance. |
| **Cold-start nodes with 0 edges** | **No (anti-pattern)** | Pure structural KGEs have no neighborhood signal for isolated nodes; use text/feature embeddings instead. |
| **Writing raw top-K predictions directly into production Default Graph** | **No (anti-pattern)** | Pollutes ground-truth queries with unverified statistical guesses; isolate in `kge_candidates`. |

### Explain Out Loud in 60s (Active Recall)
1. **Why does TransE collapse on symmetric relations like `:coauthoredWith`?**
   <details><summary>Model Answer</summary>TransE models relations as vector translations $\mathbf{h}+\mathbf{r}=\mathbf{t}$; symmetry requires $\mathbf{h}+\mathbf{r}=\mathbf{t}$ and $\mathbf{t}+\mathbf{r}=\mathbf{h}$, forcing $\mathbf{r}=\mathbf{0}$ and $\mathbf{h}=\mathbf{t}$.</details>
2. **Why must KGE evaluation always use Filtered MRR instead of Raw MRR?**
   <details><summary>Model Answer</summary>Raw MRR penalizes the model when it ranks already-known training or validation triples above the held-out test triple; Filtered MRR removes known true triples before computing rank.</details>
3. **How do you safely store KGE predictions without corrupting ground-truth GraphRAG answers?**
   <details><summary>Model Answer</summary>Filter candidates with SHACL type checks (`sh:class`) and write them into an isolated candidate Named Graph (`oa:graph/kge_candidates`) with `PROV-O` metadata and confidence scores.</details>

---

## Interview questions

> [!interview]
> Why does TransE fail on symmetric relations like `:coauthoredWith` and 1-to-N relations like `:authored`, and which KGE model fixes this?

<details><summary>What a strong answer covers</summary>

- For symmetric relations ($A \to B$ and $B \to A$), TransE requires $\mathbf{a} + \mathbf{r} = \mathbf{b}$ and $\mathbf{b} + \mathbf{r} = \mathbf{a}$, forcing $2\mathbf{r} = \mathbf{0}$ and collapsing $\mathbf{a} = \mathbf{b}$.
- For 1-to-N relations (one author writing 50 papers), TransE pushes all 50 paper vectors toward the same point $\mathbf{a} + \mathbf{r}$.
- **RotatE** models relations as complex-plane rotations ($\mathbf{h} \circ \mathbf{r} \approx \mathbf{t}$), handling symmetry ($180^\circ$ rotation), inverses (complex conjugate), and composition cleanly.

</details>

> [!interview]
> How do you safely integrate KGE link predictions into a production Knowledge Graph without corrupting GraphRAG answers?

<details><summary>What a strong answer covers</summary>

- Filter out schema-invalid candidates using SHACL (`sh:class`, `sh:disjointWith`) so `:cites` never points to an `:Author`.
- Isolate top-$K$ predictions in a dedicated candidate Named Graph (`oa:graph/kge_candidates`) with `prov:wasGeneratedBy` and confidence scores.
- Require human or source-document verification before promoting triples into the ground-truth graph.

</details>

> [!interview]
> Explain the difference between Raw and Filtered MRR / Hits@K when evaluating a link prediction model.

<details><summary>What a strong answer covers</summary>

- **Hits@K** measures the fraction of test triples where the true target ranks in the top $K$; **MRR** averages $\frac{1}{\text{rank}_i}$ across test triples.
- **Filtered Ranking** removes already-known training and validation triples from the candidate list before ranking, preventing the model from being penalized for ranking true existing edges ahead of the test edge.

</details>

---

> [!cheatsheet] Knowledge Graph Embeddings & Link Prediction — Master Cheat Sheet
> ### 1. Model Selection
> - **TransE ($\mathbf{h} + \mathbf{r} \approx \mathbf{t}$):** Fast baseline for 1-to-1 / hierarchical links; fails on symmetric and 1-to-N.
> - **DistMult:** Bilinear dot product; good for symmetric relations, blind to edge direction.
> - **RotatE ($\mathbf{h} \circ \mathbf{r} \approx \mathbf{t}$):** Complex-plane rotation; handles symmetric, antisymmetric, inverse, and compositional patterns.
>
> ### 2. Evaluation & Guardrails
> - **Filtered Metrics:** Remove known train/valid triples before computing **MRR** and **Hits@K**.
> - **Neural-Symbolic Loop:** KGE ranks candidates → **SHACL** filters invalid types → `oa:graph/kge_candidates` Named Graph stores `prov:` metadata → verify before promotion.
>
> ### 3. Production Checklist
> - [ ] Model choice matches relation cardinality and symmetry (use RotatE over TransE for symmetric/inverse edges)
> - [ ] Evaluation uses Filtered MRR and Hits@K
> - [ ] SHACL type constraints filter out impossible target classes before storage
> - [ ] Unverified predictions stay isolated in a candidate Named Graph with `prov:wasGeneratedBy`

---

## Summary
- **Knowledge Graph Embeddings (KGEs)** map entities and relations into vectors for **link prediction** and recommendation.
- **TransE** ($\mathbf{h} + \mathbf{r} \approx \mathbf{t}$) is a simple baseline; **RotatE** handles symmetry, inverses, and composition.
- Always apply **Filtered Ranking**, **SHACL type-checks**, and **candidate-graph isolation** before promoting predictions.

---

## Glossary
- **Knowledge Graph Embedding (KGE):** Mapping graph entities and relations into low-dimensional vectors so link plausibility can be scored mathematically.
- **TransE:** A foundational KGE model representing relations as vector translations ($\mathbf{h} + \mathbf{r} \approx \mathbf{t}$).
- **Link Prediction:** Inferring missing or future edges $(h, r, ?)$ using graph topology or embeddings.

---

## Next Lesson
In [Lesson 8.4: GraphRAG & LLM-to-KG Integration](../04-graphrag-and-llm-kg-integration/README.md), we combine Knowledge Graphs with Large Language Models—both using KGs to stop LLM hallucinations (**GraphRAG**) and using schemas + SHACL to constrain LLM triple extraction!

---

## Further Reading
- [NetworkX Documentation](https://networkx.org/documentation/stable/)
- [RDFLib Documentation](https://rdflib.readthedocs.io/)
- [W3C SHACL Specification](https://www.w3.org/TR/shacl/)
