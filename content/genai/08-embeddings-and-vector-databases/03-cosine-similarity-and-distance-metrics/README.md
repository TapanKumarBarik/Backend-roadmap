# Cosine Similarity and Distance Metrics: Measuring Closeness in Vector Space

> **Difficulty**: Intermediate | **Estimated Time**: 65m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Distance Metrics:**
> **Cosine, dot product and Euclidean distance give the same ranking when the vectors have length 1, and your index must be told which one you mean when they do not.** On unit vectors, $\lVert u - v \rVert^2 = 2 - 2\cos\theta$ and $u \cdot v = \cos\theta$, so the three are interchangeable. On vectors of unequal length they are three different questions, and the wrong one silently returns a different top ten: in this lesson's run on a real model whose output is not normalised, the dot product shared only 7.4 of 10 results with cosine.

---

After this lesson you can define cosine similarity, dot product, Euclidean and Manhattan distance and say what each one ignores; prove that they agree on unit vectors and show with numbers how they disagree otherwise; convert a threshold between cosine, cosine distance and L2 distance; read the four pgvector operators and their sign conventions; measure on a real model how much the choice of metric changes retrieval quality; and avoid two floating-point traps (a cosine slightly above 1 that turns `arccos` into NaN, and the effect of float16 storage). Every number below is from a run on this machine on 2026-12-26.

## 1. The question this lesson answers

An embedding model gives you vectors, and your database asks one more question before it will search: which distance? Cosine, inner product and L2 are all on the menu, and they often give the same results, so people pick the one the tutorial used. When do they differ, how much, which one matches the model you chose, and how do you move a similarity threshold from one metric to another without changing what it means?

---

## 2. Visual Mental Models

### What each metric looks at

```mermaid
flowchart TD
    V["Two vectors u and v"] --> A["Angle between them"]
    V --> B["Lengths of u and v"]
    A --> C["Cosine: uses the angle only"]
    A --> D["Dot product: angle times both lengths"]
    B --> D
    A --> E["Euclidean: both, as the straight-line gap"]
    B --> E
```

Cosine throws the lengths away and keeps the angle. The dot product multiplies the angle's cosine by both lengths, so a long document vector wins by length alone. The Euclidean distance is the gap between the two tips, which depends on the angle and on how different the lengths are.

### On the unit sphere they collapse into one

```mermaid
flowchart TD
    U["All vectors have length 1"] --> I1["dot(u, v) = cos(theta)"]
    U --> I2["L2 squared = 2 - 2 cos(theta)"]
    I1 --> R["Same ranking: largest dot, smallest L2, largest cosine"]
    I2 --> R
    R --> P["Use the fastest one: the plain dot product"]
```

The last box is why most text-embedding setups normalise once at ingestion and then use the inner product: it saves two square roots and a division per comparison, and nothing in the ranking changes.

### How a database exposes them

```mermaid
flowchart TD
    Q["ORDER BY embedding OP query ASC"] --> O1["OP is the L2 operator: smaller is closer"]
    Q --> O2["OP is the inner-product operator: returns the NEGATIVE dot product"]
    Q --> O3["OP is the cosine operator: returns 1 - cosine"]
    O1 --> X["The index must be built for the same operator class"]
    O2 --> X
    O3 --> X
```

Databases are built around ascending order and distances ("smaller is closer"), so a similarity has to be turned into a distance by a sign change (inner product) or by subtracting from 1 (cosine). Section 5 prints all four pgvector operators on a small example, so you can see the signs.

---

## 3. Worked Example: One Query, Four Documents, Three Winners

> [!NOTE]
> **A constructed scenario, not a real incident.** Two-dimensional vectors so every number can be checked by hand.

**The setup.** The query is $q = (1.0, 0.2)$. Document A is $(4.0, 0.8)$, which is exactly $4q$: the same direction, four times as long. Document B is $(0.9, 0.2)$: almost the same direction as $q$, and shorter than $q$. Document C is $(2.0, 1.5)$, pointing somewhat away. Document D is $(0.3, 0.9)$, pointing well away.

**The numbers.** The lengths are 4.079, 0.922, 2.500 and 0.949. The dot products with the query are 4.160, 0.940, 2.300 and 0.480. The cosines are 1.000, 1.000 (0.9998), 0.902 and 0.496. The Euclidean distances to the query are 3.059, 0.100, 1.640 and 0.990.

**Three rankings.** By dot product, largest first: A, C, B, D. By cosine, largest first: A, B, C, D. By L2 distance, smallest first: B, D, C, A. Each is right for the question it asks. The dot product says "which document points the same way *and* is large", so the long, aligned A wins and the long, misaligned C beats the short, aligned B. Cosine says "which points the same way" and puts B ahead of C. L2 says "which tip is physically nearest the query's tip", so the short vectors B and D win, and the perfectly aligned but distant A comes last, behind D, which points in an entirely different direction.

**After normalising.** Divide every vector, query included, by its own length. A becomes (0.981, 0.196), B (0.976, 0.217), C (0.8, 0.6) and D (0.316, 0.949). Now the dot products equal the cosines (1.000, 1.000, 0.902, 0.496) and the L2 distances are 0.000, 0.021, 0.442 and 1.004, and all three metrics rank A, B, C, D.

**The point.** Whether a metric is "wrong" depends on what your vector lengths mean. For a recommender whose vector length encodes popularity, the dot product may be what you want. For text embeddings, where length is often an accident of the text's length and of how the model was trained, it usually is not. Section 5 measures how long the document vectors of a real model are and how much that matters.

<!-- play: genai-emb-metrics -->

---

## 4. Runnable Python Example: Three Metrics, One Identity, One Simulation

The program uses only the standard library, so the Run button works (about 5 seconds). Part 1 prints the table of the worked example and the three rankings, then the same after normalising. Part 2 checks the unit-vector identity on 1,000 random pairs and prints equivalent thresholds for the three scales. Part 3 asks how much the dot product and L2 rankings drift from the cosine ranking as the lengths of stored vectors spread out: 300 random directions in 16 dimensions, each scaled by $e^{\sigma g}$ with $g$ a standard normal draw, 40 random unit queries, and the average overlap of the top 10.

```python
import math, random

dot = lambda a, b: sum(x * y for x, y in zip(a, b))
norm = lambda a: math.sqrt(dot(a, a))
cos = lambda a, b: dot(a, b) / (norm(a) * norm(b))
l2 = lambda a, b: math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))
unit = lambda a: [x / norm(a) for x in a]

# ---- Part 1: one query, four documents, three metrics, three different winners ----
q = [1.0, 0.2]
docs = {"A": [4.0, 0.8], "B": [0.9, 0.2], "C": [2.0, 1.5], "D": [0.3, 0.9]}
def table(title, query, d):
    print(title)
    print(f"  {'doc':<4}{'vector':<14}{'norm':>6}{'dot':>8}{'cosine':>8}{'L2 dist':>9}")
    for k, v in d.items():
        print(f"  {k:<4}{str([round(x, 3) for x in v]):<14}{norm(v):>6.3f}{dot(query, v):>8.3f}{cos(query, v):>8.3f}{l2(query, v):>9.3f}")
    for name, key, rev in (("dot product (largest first)", lambda k: dot(query, d[k]), True), ("cosine (largest first)", lambda k: cos(query, d[k]), True), ("L2 distance (smallest first)", lambda k: l2(query, d[k]), False)):
        print(f"  ranking by {name:<30}", " > ".join(sorted(d, key=key, reverse=rev)))
table("raw vectors, query (1.0, 0.2):", q, docs)
print()
table("same vectors after dividing each by its length:", unit(q), {k: unit(v) for k, v in docs.items()})

# ---- Part 2: the identity for unit vectors, and moving a threshold between metrics ----
rng = random.Random(0)
worst = 0.0
for _ in range(1000):
    a, b = unit([rng.gauss(0, 1) for _ in range(8)]), unit([rng.gauss(0, 1) for _ in range(8)])
    worst = max(worst, abs(l2(a, b) ** 2 - (2 - 2 * dot(a, b))))
print(f"\nunit vectors: largest gap between L2^2 and 2 - 2 cos over 1000 random pairs = {worst:.2e}")
print("equivalent thresholds for unit vectors:")
print(f"  {'cosine >=':>10}{'cosine distance <=':>20}{'L2 distance <=':>16}")
for t in (0.95, 0.90, 0.85, 0.80, 0.70, 0.50, 0.0):
    print(f"  {t:>10.2f}{1 - t:>20.2f}{math.sqrt(2 - 2 * t):>16.4f}")
print(f"an L2 limit of 0.85 (a common slip) admits every pair with cosine >= {1 - 0.85 ** 2 / 2:.5f}")

# ---- Part 3: how much do the three metrics disagree as the lengths of the stored vectors spread? ----
D, N, Q, K = 16, 300, 40, 10
print(f"\n{N} random directions in {D} dimensions, lengths exp(sigma * gauss); average top-{K} overlap with the cosine ranking over {Q} queries")
print(f"  {'sigma':>6}{'dot vs cosine':>16}{'L2 vs cosine':>15}")
for sigma in (0.0, 0.25, 0.5, 1.0):
    rng = random.Random(1)
    base = [unit([rng.gauss(0, 1) for _ in range(D)]) for _ in range(N)]
    scales = [math.exp(sigma * rng.gauss(0, 1)) for _ in range(N)]
    docs_ = [[x * s for x in v] for v, s in zip(base, scales)]
    od = ol = 0
    for _ in range(Q):
        qv = unit([rng.gauss(0, 1) for _ in range(D)])
        top = lambda f, rev: set(sorted(range(N), key=lambda i: f(qv, docs_[i]), reverse=rev)[:K])
        c = top(cos, True)
        od += len(c & top(dot, True)); ol += len(c & top(l2, False))
    print(f"  {sigma:>6.2f}{od / Q:>13.1f}/{K}{ol / Q:>12.1f}/{K}")
```

**Output:**

```text
raw vectors, query (1.0, 0.2):
  doc vector          norm     dot  cosine  L2 dist
  A   [4.0, 0.8]     4.079   4.160   1.000    3.059
  B   [0.9, 0.2]     0.922   0.940   1.000    0.100
  C   [2.0, 1.5]     2.500   2.300   0.902    1.640
  D   [0.3, 0.9]     0.949   0.480   0.496    0.990
  ranking by dot product (largest first)    A > C > B > D
  ranking by cosine (largest first)         A > B > C > D
  ranking by L2 distance (smallest first)   B > D > C > A

same vectors after dividing each by its length:
  doc vector          norm     dot  cosine  L2 dist
  A   [0.981, 0.196] 1.000   1.000   1.000    0.000
  B   [0.976, 0.217] 1.000   1.000   1.000    0.021
  C   [0.8, 0.6]     1.000   0.902   0.902    0.442
  D   [0.316, 0.949] 1.000   0.496   0.496    1.004
  ranking by dot product (largest first)    A > B > C > D
  ranking by cosine (largest first)         A > B > C > D
  ranking by L2 distance (smallest first)   A > B > C > D

unit vectors: largest gap between L2^2 and 2 - 2 cos over 1000 random pairs = 1.33e-15
equivalent thresholds for unit vectors:
   cosine >=  cosine distance <=  L2 distance <=
        0.95                0.05          0.3162
        0.90                0.10          0.4472
        0.85                0.15          0.5477
        0.80                0.20          0.6325
        0.70                0.30          0.7746
        0.50                0.50          1.0000
        0.00                1.00          1.4142
an L2 limit of 0.85 (a common slip) admits every pair with cosine >= 0.63875

300 random directions in 16 dimensions, lengths exp(sigma * gauss); average top-10 overlap with the cosine ranking over 40 queries
   sigma   dot vs cosine   L2 vs cosine
    0.00         10.0/10        10.0/10
    0.25          6.1/10         5.7/10
    0.50          4.5/10         4.3/10
    1.00          2.8/10         4.0/10
```

Part 1 reproduces the worked example. Part 2 shows the identity to rounding error (the largest gap over 1,000 pairs is 1.33e-15) and a conversion table that you should keep next to your configuration: a cosine threshold of 0.85 is a cosine distance of 0.15 and an L2 distance of 0.5477. The last line is a common slip: a threshold of 0.85 written for cosine and carried unchanged into an L2 query admits every pair with cosine at or above 0.63875.

Part 3 is the quantitative answer to "does it matter?": with equal lengths ($\sigma = 0$) all three rankings are the same (10.0 of 10); as the lengths spread, the overlap with the cosine ranking falls, to 6.1 of 10 for the dot product and 5.7 for L2 at $\sigma = 0.25$, 4.5 and 4.3 at 0.5, and 2.8 and 4.0 at 1.0. These are random directions, with no real structure to protect the order, so real text embeddings will behave differently; the next section measures a real one.

---

## 5. Practical CLI Workflows: Metrics on a Real Model and in a Database

These ran on 2026-12-26 on this machine (CPU only) with Python 3.13, `numpy` 2.5.5, `scipy` 1.18.1, `sentence-transformers` 6.3.0 and `torch` 2.16.0 (CPU build). They need those libraries, so they are plain blocks. The data are the 800-document, 300-query SciFact subset of Lesson 02 (helpers in `l02_lib.py` from that lesson) and the vectors it saved.

### Step 1: the four pgvector operators, with their signs

I could not run PostgreSQL for this lesson (no database was running and I did not start the user's Docker), so the SQL below is quoted from the pgvector README, which I opened for this lesson, and is not run here. The program after it computes the same four quantities with the same definitions and signs in NumPy, on the README's own three-row example plus one extra row, and checks cosine distance against SciPy.

```sql
-- from the pgvector README, not run on this machine
SELECT * FROM items ORDER BY embedding <-> '[3,1,2]' LIMIT 5;   -- L2 distance
-- also: <#> inner product, <=> cosine distance, <+> L1 distance
-- "Note: <#> returns the negative inner product since Postgres only supports ASC order index scans on operators"
SELECT (embedding <#> '[3,1,2]') * -1 AS inner_product FROM items;   -- recover the real inner product
SELECT 1 - (embedding <=> '[3,1,2]') AS cosine_similarity FROM items;
CREATE INDEX ON items USING hnsw (embedding vector_cosine_ops);     -- vector_l2_ops, vector_ip_ops, vector_l1_ops likewise
```

```python
import numpy as np, torch
from scipy.spatial import distance
from sentence_transformers import SentenceTransformer

# The three rows of the pgvector README's own example (items [1,2,3] and [4,5,6], query [3,1,2]) plus one more,
# computed with the same definitions and signs as the four pgvector operators.
rows = {"[1,2,3]": [1, 2, 3], "[4,5,6]": [4, 5, 6], "[3,1,2]": [3, 1, 2], "[-3,-1,-2]": [-3, -1, -2]}
q = np.array([3, 1, 2], dtype=float)
print("query [3,1,2]")
print(f"{'row':<12}{'<-> L2':>9}{'<#> -dot':>10}{'<=> cos dist':>14}{'<+> L1':>9}   scipy cosine()")
for name, v in rows.items():
    v = np.array(v, dtype=float)
    print(f"{name:<12}{np.linalg.norm(q - v):>9.4f}{-(q @ v):>10.1f}{1 - q @ v / np.linalg.norm(q) / np.linalg.norm(v):>14.4f}{np.abs(q - v).sum():>9.1f}   {distance.cosine(q, v):.4f}")
for label, key in (("<->", lambda v: np.linalg.norm(q - v)), ("<#>", lambda v: -(q @ v)), ("<=>", lambda v: 1 - q @ v / np.linalg.norm(q) / np.linalg.norm(v)), ("<+>", lambda v: np.abs(q - v).sum())):
    print(f"ORDER BY embedding {label} query ASC:", " , ".join(sorted(rows, key=lambda n: key(np.array(rows[n], dtype=float)))))
for repo in ("sentence-transformers/all-MiniLM-L6-v2", "mixedbread-ai/mxbai-embed-xsmall-v1"):
    m = SentenceTransformer(repo, model_kwargs={"dtype": torch.float32})
    print(f"{repo.split('/')[1]:<24} similarity_fn_name = {m.similarity_fn_name!r}")
```

**Output:**

```text
query [3,1,2]
row            <-> L2  <#> -dot  <=> cos dist   <+> L1   scipy cosine()
[1,2,3]        2.4495     -11.0        0.2143      4.0   0.2143
[4,5,6]        5.7446     -29.0        0.1167      9.0   0.1167
[3,1,2]        0.0000     -14.0        0.0000      0.0   0.0000
[-3,-1,-2]     7.4833      14.0        2.0000     12.0   2.0000
ORDER BY embedding <-> query ASC: [3,1,2] , [1,2,3] , [4,5,6] , [-3,-1,-2]
ORDER BY embedding <#> query ASC: [4,5,6] , [3,1,2] , [1,2,3] , [-3,-1,-2]
ORDER BY embedding <=> query ASC: [3,1,2] , [4,5,6] , [1,2,3] , [-3,-1,-2]
ORDER BY embedding <+> query ASC: [3,1,2] , [1,2,3] , [4,5,6] , [-3,-1,-2]
all-MiniLM-L6-v2         similarity_fn_name = 'cosine'
mxbai-embed-xsmall-v1    similarity_fn_name = 'cosine'
```

The first row of the table is the one to study: with the query `[3,1,2]`, the row `[4,5,6]` has an inner product of 29 (printed as -29.0, as `<#>` would), larger than the 14 of the identical row `[3,1,2]`, so ordering by `<#>` puts `[4,5,6]` *first* and the exact match second, while the cosine operator puts the exact match first. The row `[-3,-1,-2]` points opposite to the query: its cosine distance is exactly 2.0, the top of the range $[0, 2]$ for cosine distance, and its negative inner product is +14. Both models report `similarity_fn_name = 'cosine'`, which is what the library falls back to when the model's configuration sets none (mxbai's `config_sentence_transformers.json` has it as null), so it is a default and not a statement about how the model was trained.

### Step 2: does the metric matter for a real model?

The program encodes the SciFact subset with `mxbai-embed-xsmall-v1`, whose output is *not* normalised (Lesson 02), ranks with cosine, dot product and negative L2 on the raw vectors, and repeats the comparison with the unit-length MiniLM vectors saved in Lesson 02. It also prints the length statistics of the raw vectors, checks the length-versus-document-size relation, and runs the two floating-point checks.

```python
import numpy as np, torch
from scipy.stats import spearmanr
from sentence_transformers import SentenceTransformer
from l02_lib import load_subset, metrics
ids, docs, qids, queries, rels = load_subset()
unit = lambda X: X / np.linalg.norm(X, axis=1, keepdims=True)

def rank_scores(Q, D, how):
    if how == "dot":    return Q @ D.T
    if how == "cosine": return unit(Q) @ unit(D).T
    if how == "-L2":    return -np.sqrt(np.maximum((Q ** 2).sum(1)[:, None] + (D ** 2).sum(1)[None, :] - 2 * Q @ D.T, 0))
def ndcg(S, k=10):
    out = []
    for s, rel in zip(S, rels):
        got = [ids[i] for i in np.argsort(-s)[:k]]
        out.append(sum(1 / np.log2(r + 2) for r, d in enumerate(got) if d in rel) / sum(1 / np.log2(r + 2) for r in range(min(k, len(rel)))))
    return 100 * np.mean(out)
def overlap(S1, S2, k=10):
    return np.mean([len(set(np.argsort(-a)[:k]) & set(np.argsort(-b)[:k])) for a, b in zip(S1, S2)])

m = SentenceTransformer("mixedbread-ai/mxbai-embed-xsmall-v1", model_kwargs={"dtype": torch.float32}); m.max_seq_length = 256
D_raw, Q_raw = m.encode(docs, batch_size=32), m.encode(queries, batch_size=64)           # NOT normalised: this model has no Normalize module
np.save("emb/mxbai_raw_D.npy", D_raw); np.save("emb/mxbai_raw_Q.npy", Q_raw)
n = np.linalg.norm(D_raw, axis=1); words = np.array([len(d.split()) for d in docs])
print(f"mxbai-embed-xsmall-v1, raw output: document norms min {n.min():.2f}, mean {n.mean():.2f}, max {n.max():.2f}; query norms mean {np.linalg.norm(Q_raw, axis=1).mean():.2f}")
print(f"Spearman correlation between a document's norm and its length in words: {spearmanr(n, words).statistic:+.2f}")
print(f"\n{'vectors':<24}{'metric':<9}{'nDCG@10':>9}{'top-10 overlap with cosine':>29}")
base = rank_scores(Q_raw, D_raw, "cosine")
for how in ("cosine", "dot", "-L2"):
    S = rank_scores(Q_raw, D_raw, how); print(f"{'mxbai raw (not unit)':<24}{how:<9}{ndcg(S):>9.1f}{overlap(base, S):>25.1f}/10")
Dm, Qm = np.load("emb/MiniLM-L6_D.npy"), np.load("emb/MiniLM-L6_Q.npy")
base = rank_scores(Qm, Dm, "cosine")
for how in ("cosine", "dot", "-L2"):
    S = rank_scores(Qm, Dm, how); print(f"{'MiniLM (unit length)':<24}{how:<9}{ndcg(S):>9.1f}{overlap(base, S):>25.1f}/10")

print("\nfloating-point edges, MiniLM document vectors:")
G = Dm @ Dm.T; diag = np.diag(G)
print(f"  self-similarity (should be exactly 1): min {diag.min():.8f}, max {diag.max():.8f}, count above 1.0: {(diag > 1).sum()} of {len(diag)}")
print(f"  largest off-diagonal cosine: {np.max(G - 2 * np.eye(len(G))):.8f};  arccos of the self-similarities gives NaN for {int(np.isnan(np.arccos(diag)).sum())} of them")
print(f"  with the values clipped to [-1, 1] first: NaN for {int(np.isnan(np.arccos(np.clip(diag, -1, 1))).sum())}")
S32 = Qm @ Dm.T; S16 = Qm.astype(np.float16).astype(np.float32) @ Dm.astype(np.float16).astype(np.float32).T
print(f"  vectors rounded to float16: largest change in a cosine {np.abs(S32 - S16).max():.5f}, top-10 overlap with float32 {overlap(S32, S16):.2f}/10, nDCG@10 {ndcg(S32):.2f} -> {ndcg(S16):.2f}")
```

**Output:**

```text
mxbai-embed-xsmall-v1, raw output: document norms min 1.58, mean 2.15, max 3.38; query norms mean 4.59
Spearman correlation between a document's norm and its length in words: -0.37

vectors                 metric     nDCG@10   top-10 overlap with cosine
mxbai raw (not unit)    cosine        79.5                     10.0/10
mxbai raw (not unit)    dot           76.2                      7.4/10
mxbai raw (not unit)    -L2           79.4                      8.7/10
MiniLM (unit length)    cosine        80.5                     10.0/10
MiniLM (unit length)    dot           80.5                     10.0/10
MiniLM (unit length)    -L2           80.5                     10.0/10

floating-point edges, MiniLM document vectors:
  self-similarity (should be exactly 1): min 0.99999964, max 1.00000048, count above 1.0: 353 of 800
  largest off-diagonal cosine: 0.88731098;  arccos of the self-similarities gives NaN for 353 of them
  with the values clipped to [-1, 1] first: NaN for 0
  vectors rounded to float16: largest change in a cosine 0.00007, top-10 overlap with float32 10.00/10, nDCG@10 80.51 -> 80.51
```

**Raw lengths.** The raw document vectors have lengths from 1.58 to 3.38 (mean 2.15) and the queries about 4.59 on average. Length is mildly tied to document size: the Spearman correlation between a document's norm and its number of words is -0.37, so longer texts got *shorter* vectors, here. **The metric matters on the raw vectors.** For mxbai, cosine gives an nDCG@10 of 79.5, the negative L2 distance 79.4, and the dot product 76.2, a drop of 3.3 points; the overlap of the dot-product top ten with the cosine top ten is 7.4 of 10, and for L2 it is 8.7 of 10. (L2 is close in nDCG, but not the same list.) **The metric does not matter on unit vectors.** For MiniLM all three give 80.5 and the top tens are identical, as the algebra says. This is why the Section 3 advice holds: normalise once at ingestion, or pick the metric that matches the lengths you have.

**Floating-point edge 1.** The self-similarity of a MiniLM document vector should be exactly 1, but in float32 it ranged from 0.99999964 to 1.00000048, and 353 of 800 values were above 1.0. Taking `arccos` of those gives NaN for all 353. Clipping to $[-1, 1]$ first removes them (0 NaN). Any code that converts a cosine to an angle, or a distance to a probability, needs the clip. **Floating-point edge 2.** Rounding all vectors to float16 changed any cosine by at most 0.00007, left the top-10 overlap with float32 at 10.00 of 10 and the nDCG@10 at 80.51 to 80.51: on this data float16 storage is invisible to the ranking, which halves the memory (Lesson 05 comes back to this with cost numbers).

---

## 6. Going Deeper: Why Cosine, and Where the Rest Come From

**Why cosine is the default for text.** The Sentence-BERT paper's regression objective compares the two sentence vectors by their cosine (its triplet objective uses Euclidean distance), and the sentence-transformers library falls back to cosine as its similarity function, as the last two lines of Step 1 show. I did not verify which loss trained each model used in this track. In the models I tested, a vector's length is not something the card describes as meaningful. Cosine is also bounded in $[-1, 1]$, which makes it easier to inspect and to compare across queries *within one model* (not across models, as Lesson 00 showed).

**Why the dot product is used anyway.** On unit vectors it is the cosine and is the cheapest to compute: one multiply-add per dimension, which a CPU or GPU does as a matrix multiplication. Libraries and databases therefore tell you to normalise and use inner product. For models trained with the dot product as the score (some retrievers and recommenders), the vector's length *is* information, and normalising would throw it away. The model card is the arbiter, and when it does not say, test: Step 2 shows the size of the effect for a model that returns raw output.

**Inner product is not a distance.** A metric must satisfy $d(x, x) = 0$ and the triangle inequality, and the negative inner product satisfies neither: the example of Step 1 has `[4,5,6]` scoring better than the identical row. For exact search, that does not matter. For approximate indexes built on graph neighbourhoods (Lessons 13 to 15), the geometry the algorithm assumes is a property of the metric, so use the index's own documentation for which metrics it supports and how: pgvector's README lists operator classes for L2, inner product, cosine and L1 on its HNSW index, and says to add an index for each distance function you want to use.

**L1 and the rest.** The Manhattan distance, the sum of absolute coordinate differences, is a different shape of "near" and is offered by pgvector as `<+>`, and its README also lists Hamming and Jaccard distance for binary vectors. They matter for sparse and quantised representations; for dense text embeddings, L2 and cosine on unit vectors are the working choices.

**Thresholds.** A threshold is a point on one metric's scale, and its meaning depends on the model and the corpus (Lesson 00 measured a related pair at 0.393 and two cooking sentences at 0.483). The conversions of Section 4 are exact for unit vectors only: cosine $t$ is cosine distance $1 - t$ and L2 distance $\sqrt{2 - 2t}$. For unnormalised vectors, no conversion exists, because the L2 distance depends on the lengths.

**What this lesson did not establish.** The real-model comparison used one unnormalised model, on one scientific retrieval set. The simulation used random directions. They show the mechanism and its size in those cases, not a rule such as "dot product costs 3 points", which will differ with your model and data.

---

## 7. Hands-On Lab: Three Metrics, Three Answers

**Goal.** By the end you will have found a case where the dot product and cosine disagree, converted a threshold across metrics, and measured the effect of normalising on a model of your choice.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Steps 3 and 4 need `numpy`, `scipy`, `sentence-transformers` and the Lesson 02 helper file in a virtual environment.

```bash
uv venv venv-emb
uv pip install --python venv-emb sentence-transformers numpy scipy
```

### Step 1: the table by hand

Run the first program of Section 4. For document C and the raw query, verify by hand that $q \cdot C = 1.0 \times 2.0 + 0.2 \times 1.5 = 2.300$, that $\lVert C \rVert = 2.500$, and that the cosine is $2.300 / (2.500 \times 1.0198) = 0.902$.

### Change one thing and predict

Change document B from `[0.9, 0.2]` to `[0.5, 0.1]` (exactly half the query `[1.0, 0.2]`: the same direction as the query, at half its length). **Predict** the new dot product, the new cosine and the new L2 distance to the query, and which metrics change the ranking.

<details>
<summary>Answer</summary>

The dot product becomes $1.0 \times 0.5 + 0.2 \times 0.1 = 0.520$, down from 0.940. The cosine is $0.52 / (0.5099 \times 1.0198) = 1.000$ (exactly 1, because B is now exactly half of the query), the same to three decimals as before (0.9998). A and B now tie at exactly 1, and the program lists A first. The L2 distance is $\sqrt{0.5^2 + 0.1^2} = 0.510$, up from 0.100. All three rankings stay as they were (dot product A, C, B, D; cosine A, B, C, D; L2 B, D, C, A), since B at 0.520 is still above D at 0.480 by dot product and still nearer than D by L2. So a length change moved the scores but no ranking, and it is the *thresholds* that would feel it: a dot-product cutoff of 0.8 keeps B at 0.940 and drops it at 0.520, an L2 cutoff of 0.3 keeps it at 0.100 and drops it at 0.510, and a cosine cutoff keeps it either way.
</details>

### Step 2: convert a threshold

A system uses `cosine >= 0.80`. Using the table in Section 4, write the equivalent condition for a cosine-distance query (`<=>`) and for an L2 query on unit vectors. Check your answer by running the identity check with $t = 0.80$.

### Step 3: your own model

Choose any sentence-transformers model that does *not* normalise its output (look for a missing `Normalize` module in `print(model)`). Encode 200 sentences, rank a few queries by cosine, dot product and negative L2, and compute the top-10 overlap as in Section 5. Report the three overlaps and the spread of the vector lengths.

### Step 4: the NaN

Reproduce Floating-point edge 1 on vectors of your own: how many self-similarities exceed 1.0, and what does `np.arccos` return for them? Then write the one-line fix and show the count of NaN after it. The program below does it for random unit vectors in float32 (800 vectors of 384 numbers) so you have a baseline to compare with.

```python
import numpy as np
rng = np.random.default_rng(0)
X = rng.normal(size=(800, 384)).astype(np.float32)
X /= np.linalg.norm(X, axis=1, keepdims=True)                  # unit vectors in float32, like a normalised model output
self_sim = np.einsum("ij,ij->i", X, X)
print("self-similarity: min %.8f, max %.8f, above 1.0: %d of %d" % (self_sim.min(), self_sim.max(), (self_sim > 1).sum(), len(X)))
with np.errstate(invalid="ignore"):
    print("NaN from arccos without a clip:", int(np.isnan(np.arccos(self_sim)).sum()))
print("NaN from arccos with np.clip(x, -1, 1):", int(np.isnan(np.arccos(np.clip(self_sim, -1, 1))).sum()))
print("float64 self-similarity of the same vectors: min %.12f, max %.12f" % tuple(f(np.einsum("ij,ij->i", X.astype(np.float64), X.astype(np.float64))) for f in (np.min, np.max)))
```

**Output:**

```text
self-similarity: min 0.99999964, max 1.00000024, above 1.0: 184 of 800
NaN from arccos without a clip: 184
NaN from arccos with np.clip(x, -1, 1): 0
float64 self-similarity of the same vectors: min 0.999999824966, max 1.000000177076
```


### Stretch

Take one pair of embeddings from your own data and compute their cosine in float32, float16 and float64. How many decimal places agree? Does the top-10 order of a query against 800 vectors ever change between float32 and float16 on your data? No solution is given.

### What you should have noticed

On unit vectors the three metrics are one metric in three costumes. On raw vectors, the dot product follows the lengths, L2 follows both, and cosine follows the angle, and the retrieval quality followed the angle for the model tested. A threshold only means something on the metric it was set on, and floating-point rounding can push a cosine just outside $[-1, 1]$.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: "The scores from the inner-product operator are negative."</b></summary>

**Situation.** A developer orders a query by `embedding <#> query_vec` and sees values like -0.89 and -0.95, then reports a bug.

**Question.** What is happening, and what do you check?

**Answer.** Nothing is broken: pgvector's README says `<#>` returns the *negative* inner product because Postgres only supports ascending-order index scans on operators, so the best match is the most negative. Recover the inner product by multiplying by -1, and the cosine similarity from `1 - (embedding <=> query_vec)`. The check is a three-row test like Section 5's: the row you expect first must be first under `ORDER BY ... ASC`. A filter written as `WHERE score > 0.7` on `<#>` returns nothing, because every value is negative, which is a classic way to a silently empty result page.
</details>

<details>
<summary><b>Checkpoint 2: "We switched the index to L2 and kept the threshold."</b></summary>

**Situation.** A service filters `cosine >= 0.85`. During a migration the vectors become unit length and the index is changed to L2, and someone changes the filter to `distance <= 0.85`.

**Question.** What is the right threshold, and what does the mistake admit?

**Answer.** For unit vectors the L2 distance equivalent to cosine 0.85 is $\sqrt{2 - 2 \times 0.85} = 0.5477$, as in the table of Section 4. A limit of 0.85 admits every pair with cosine $\ge 1 - 0.85^2/2 = 0.63875$: a much looser filter, so precision falls and the result list fills with weak matches. The check is to run both the old and the new query on 100 logged queries and compare the result sets; they should be identical for unit vectors, and the table's conversions should reproduce the old counts.
</details>

<details>
<summary><b>Checkpoint 3: "Recall dropped when we moved to a model that does not normalise."</b></summary>

**Situation.** A team swaps in `mxbai-embed-xsmall-v1`, keeps an inner-product index and does no normalisation, and relevance falls a few points.

**Question.** What do you check, and what is the expected size of the effect?

**Answer.** First, whether the model has a normalise step (`print(model)` shows `Transformer` and `Pooling` and no `Normalize` for this model). Second, the length distribution of the stored vectors (1.58 to 3.38 here). Third, the ranking quality under the metrics you could use: in this lesson's run the dot product lost 3.3 nDCG points against cosine (76.2 against 79.5) and shared 7.4 of 10 results, while cosine on the raw vectors or an inner-product index on normalised vectors matched. The fix is to normalise at ingestion and at query time (or index with the cosine operator class), then re-run the same measurement.
</details>

---

## Key takeaways

- **What do the metrics look at?** Cosine uses only the angle, the dot product multiplies the angle's cosine by both lengths, and Euclidean distance depends on the angle and on how different the lengths are.
- **When do they give the same ranking?** When the vectors have length 1: then $u \cdot v = \cos\theta$ and $\lVert u - v \rVert^2 = 2 - 2\cos\theta$ (gap 1.33e-15 over 1,000 random pairs), and MiniLM gave an identical top ten under all three.
- **How big can the disagreement be?** On a raw-output model the dot product shared 7.4 of 10 results with cosine and lost 3.3 nDCG points (76.2 against 79.5), and in the random simulation the dot product's overlap fell to 2.8 of 10 (L2's to 4.0) when the lengths varied with $\sigma = 1.0$.
- **How do I move a threshold between metrics?** On unit vectors, cosine $t$ equals cosine distance $1 - t$ and L2 distance $\sqrt{2 - 2t}$: 0.85 becomes 0.15 and 0.5477, and an L2 limit of 0.85 would admit cosines down to 0.63875.
- **Why is `<#>` negative in pgvector?** Because Postgres only supports ascending-order index scans on operators, so it returns the negative inner product, and you multiply by -1 to recover the score.
- **What float trap can break an angle calculation?** A self-similarity can come out as 1.00000048 in float32 (353 of 800 here), and `arccos` of it is NaN until you clip to $[-1, 1]$.
- **Does float16 storage change the ranking?** Not on this data: the largest change in a cosine was 0.00007, the top-10 overlap 10.00 of 10 and the nDCG@10 unchanged at 80.51.
- **Which metric should I use?** The one the model was trained for, on vectors normalised once at ingestion; then the inner product is both the cheapest and the same as cosine.

## Glossary: terms in one line

- **dot product (inner product)**: the sum of the products of matching coordinates, equal to the product of the two lengths and the cosine of the angle.
- **cosine similarity**: the dot product divided by both lengths, a number in $[-1, 1]$ that depends only on the angle.
- **cosine distance**: one minus the cosine similarity, a number in $[0, 2]$, smaller meaning closer.
- **Euclidean (L2) distance**: the straight-line distance between the tips of two vectors.
- **Manhattan (L1) distance**: the sum of the absolute differences of the coordinates.
- **unit vector**: a vector of length 1, so that the dot product and the cosine coincide.
- **operator class**: the pgvector setting, such as `vector_cosine_ops`, that ties an index to one distance function.
- **clipping**: forcing a value into a range, for example a cosine into $[-1, 1]$ before taking its arccosine.

---

## Further Reading & Sources

All of these were opened for this lesson (on 2026-12-26).

- [pgvector README](https://github.com/pgvector/pgvector) - the operators `<->`, `<#>`, `<=>` and `<+>`, the negative inner product note, the operator classes, and the advice to add an index for each distance function.
- [Sentence-BERT: Sentence Embeddings using Siamese BERT-Networks (Reimers and Gurevych, 2019)](https://arxiv.org/abs/1908.10084) - cosine similarity of sentence embeddings as the comparison and training signal.
- [sentence-transformers/all-MiniLM-L6-v2 model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) and [mixedbread-ai/mxbai-embed-xsmall-v1 model card](https://huggingface.co/mixedbread-ai/mxbai-embed-xsmall-v1) - the two models measured in Section 5.
- [mteb/scifact](https://huggingface.co/datasets/mteb/scifact) - the retrieval data of Section 5 (licence listed as unknown, used for local measurement only).

---

## Next

Continue to **[04-the-curse-of-dimensionality](../04-the-curse-of-dimensionality/README.md)** to see why distances between random points bunch together as the dimension grows, and what that means for nearest-neighbour search.
