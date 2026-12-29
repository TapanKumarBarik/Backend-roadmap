# The Curse of Dimensionality: Geometry and Intrinsic Dimensions

> **Difficulty**: Intermediate | **Estimated Time**: 70m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of High-Dimensional Search:**
> **The number of coordinates in a vector tells you little; the number of directions the data actually varies in tells you what search will do.** Random points in 384 dimensions are nearly all the same distance from any query (in the run below the farthest was only 18 percent farther than the nearest), while real sentence vectors of the same size had a spread of distances about three times wider, a nearest-to-farthest contrast four times larger, and an intrinsic dimension estimated at about 15 against 116 for random vectors. Nearest-neighbour search on embeddings works because the data is far simpler than its coordinate count, and it stops being easy when that simplicity is lost.

---

After this lesson you can compute how much of a hypercube a ball fills and where the volume of a ball sits; measure distance concentration (the nearest and farthest neighbours becoming equally far) and say why it follows from adding independent coordinates; measure hubness, the way a few points become everyone's neighbour and others nobody's; estimate the intrinsic dimension of a set of embeddings and compare it with the number PCA gives; show with a timing why a k-d tree beats brute force at 8 dimensions and loses to it at 16 or more, and why it does better on data with low intrinsic dimension; and say what can be reduced, and by how much, before retrieval quality suffers. Every number below is from a run on this machine on 2026-12-26.

## 1. The question this lesson answers

Geometry in a few hundred dimensions behaves in ways that low-dimensional intuition gets wrong: almost all of a ball's volume sits in a thin outer shell, random points are almost all equally far apart, and a k-d tree that makes 3-D search fast makes 64-D search slower than doing nothing clever. And yet nearest-neighbour search on 384-number embeddings works well enough to run production search. Why does it work, when does it stop working, and which of the standard remedies (fewer dimensions, a different index, a second-stage reranker) actually help?

---

## 2. Visual Mental Models

### Three symptoms and one escape

```mermaid
flowchart TD
    A["Many independent coordinates"] --> B["Distances concentrate: nearest is barely nearer than farthest"]
    A --> C["Hubness: a few points are in everyone's neighbour list"]
    A --> D["Space-splitting trees stop pruning"]
    E["But real data has few real degrees of freedom"] -- "low intrinsic dimension" --> F["Search stays meaningful"]
```

The first three boxes describe *random* data in many dimensions. The last describes the data you actually have. Everything in this lesson is a measurement of how far apart those two pictures are for sentence embeddings.

### Ambient against intrinsic

```mermaid
flowchart TD
    S["384 numbers per vector: the ambient dimension"] --> T["Points lie on a thin, curved sheet"]
    T --> U["Few directions matter locally: the intrinsic dimension"]
    U --> V["Distances keep contrast, neighbours stay meaningful"]
```

A sheet of paper crumpled in a room is a two-dimensional object in three-dimensional space. Embedding vectors are such a crumpled sheet of a much higher order: the model makes only so many distinctions between texts, however many numbers it uses to write them down.

### What each remedy touches

```mermaid
flowchart TD
    P["Remedies"] --> Q["Reduce dimension: PCA, truncation, random projection"]
    P --> R["Change the index: graph, inverted lists, quantisation"]
    P --> W["Add a second stage: reranker, keyword match"]
    Q --> X["Cuts memory and time, risks losing resolution"]
    R --> Y["Trades exactness for speed, Lessons 13 to 15"]
    W --> Z["Fixes the top of the list, not the geometry"]
```

---

## 3. Worked Example: A Ball in a Box, and Why Distances Bunch

> [!NOTE]
> **A constructed scenario, not a real incident.** Formulas and sizes chosen so each number can be checked.

**The ball in the box.** Take the cube $[-0.5, 0.5]^d$ (volume 1) and the largest ball inside it, of radius 0.5. In two dimensions the ball is a circle in a square, with area $\pi/4 = 0.785$. In three it is a sphere in a cube: $\pi/6 = 0.524$. In five dimensions the share is 0.1645, in ten it is $2.49 \times 10^{-3}$ and in twenty it is $2.46 \times 10^{-8}$. The ball's volume formula is $\pi^{d/2} r^d / \Gamma(d/2 + 1)$, and the share is $10^{-27.8}$ at $d = 50$ and $10^{-376.7}$ at 384 (the program prints these exponents, since the values underflow an ordinary float). Almost all of the cube sits in its corners, far from the centre.

**The shell.** Inside a unit ball, the share of the volume within 1 percent of the surface is $1 - 0.99^d$: 1.99 percent at $d = 2$, 9.56 percent at 10, 39.5 percent at 50, and 97.9 percent at 384. In high dimensions a "typical" point is near the boundary, and *every* point is.

**Why distances concentrate.** Take two independent random points whose $d$ coordinates are standard normal. The squared distance between them is a sum of $d$ independent terms, each with mean 2 and variance 8, so its mean is $2d$ and its standard deviation $\sqrt{8d}$. The relative spread of the squared distance is $\sqrt{8d}/(2d) = \sqrt{2/d}$, and for the distance itself (a square root halves a relative spread) about $1/\sqrt{2d}$. At $d = 2$ that is 0.5, at $d = 128$ it is 0.0625, at $d = 1024$ it is 0.0221. Adding independent coordinates adds to the mean in proportion to $d$ but to the spread only in proportion to $\sqrt{d}$, so the spread, relative to the mean, shrinks. The program below measures 0.509, 0.053 and 0.019 at those sizes.

**What this does to search.** If every point in the collection is within a few percent of the same distance from the query, "nearest" is decided by small differences that noise can overturn, and the *contrast*, defined as (farthest - nearest) / nearest, collapses: the program measures 37.5 at $d = 2$, 0.31 at 128 and 0.10 at 1,024. This is the first of the three symptoms. The measurement that matters is the last section of the program: points with only 5 degrees of freedom stored in 512 numbers kept a contrast of 4.17, against 0.14 for random points at the same 512. The curse is about random-looking data. Structured data escapes it.

<!-- play: genai-emb-concentration -->

---

## 4. Runnable Python Example: Volume, Concentration, Hubs

Two programs, both standard-library only, so the Run button works (about 3 seconds each). The first prints the volume table, measures distance concentration on random Gaussian points (120 points and 6 queries per row, so the numbers are noisy at the second decimal), and then repeats the test on points that live on a 5-dimensional sheet inside 512 numbers. The second measures hubness: for each of 200 random points it finds the 10 nearest others and counts, for every point, how many lists it appears in (its $N_{10}$, whose mean is 10 by construction), and reports the maximum, the share of points that appear in no list at all, and the skewness of the count.

```python
import math, random

# ---- 1. Where the volume goes ----
print("share of the cube [-0.5, 0.5]^d inside the inscribed ball of radius 0.5, and share of a unit ball inside its outer 1% shell")
print(f"  {'d':>5}{'ball / cube':>16}{'outer 1% shell':>18}")
for d in (2, 3, 5, 10, 20, 50, 384):
    log10_ball = (d / 2 * math.log(math.pi) - math.lgamma(d / 2 + 1) + d * math.log(0.5)) / math.log(10)
    print(f"  {d:>5}{'10^' + format(log10_ball, '.1f'):>16}{100 * (1 - 0.99 ** d):>17.4f}%")

# ---- 2. Distance concentration: random points, one query, nearest against farthest ----
rng = random.Random(0)
N, Q = 120, 6
print(f"\n{N} random Gaussian points, {Q} queries per row. contrast = (farthest - nearest) / nearest distance")
print(f"  {'d':>5}{'mean dist':>11}{'std/mean':>10}{'1/sqrt(2d)':>12}{'contrast':>10}")
for d in (2, 8, 32, 128, 512, 1024):
    pts = [[rng.gauss(0, 1) for _ in range(d)] for _ in range(N)]
    stds, means, cons = [], [], []
    for _ in range(Q):
        q = [rng.gauss(0, 1) for _ in range(d)]
        ds = [math.sqrt(sum((a - b) ** 2 for a, b in zip(q, p))) for p in pts]
        m = sum(ds) / N
        means.append(m); stds.append(math.sqrt(sum((x - m) ** 2 for x in ds) / N)); cons.append((max(ds) - min(ds)) / min(ds))
    print(f"  {d:>5}{sum(means) / Q:>11.2f}{sum(s / m for s, m in zip(stds, means)) / Q:>10.3f}{1 / math.sqrt(2 * d):>12.3f}{sum(cons) / Q:>10.2f}")

# ---- 3. The same, when the data really has only 5 degrees of freedom inside 512 numbers ----
d_amb, d_int = 512, 5
basis = [[rng.gauss(0, 1) for _ in range(d_amb)] for _ in range(d_int)]
def lift(z):
    return [sum(zi * b[j] for zi, b in zip(z, basis)) + rng.gauss(0, 0.05) for j in range(d_amb)]
pts = [lift([rng.gauss(0, 1) for _ in range(d_int)]) for _ in range(N)]
cons = []
for _ in range(Q):
    q = lift([rng.gauss(0, 1) for _ in range(d_int)])
    ds = [math.sqrt(sum((a - b) ** 2 for a, b in zip(q, p))) for p in pts]
    cons.append((max(ds) - min(ds)) / min(ds))
print(f"\nsame test on points with {d_int} degrees of freedom stored in {d_amb} numbers (plus a little noise): contrast {sum(cons) / Q:.2f}")
print("(compare with the d = 512 row above: the ambient size is the same, the geometry the search sees is not)")
```

**Output:**

```text
share of the cube [-0.5, 0.5]^d inside the inscribed ball of radius 0.5, and share of a unit ball inside its outer 1% shell
      d     ball / cube    outer 1% shell
      2         10^-0.1           1.9900%
      3         10^-0.3           2.9701%
      5         10^-0.8           4.9010%
     10         10^-2.6           9.5618%
     20         10^-7.6          18.2093%
     50        10^-27.8          39.4994%
    384       10^-376.7          97.8918%

120 random Gaussian points, 6 queries per row. contrast = (farthest - nearest) / nearest distance
      d  mean dist  std/mean  1/sqrt(2d)  contrast
      2       1.66     0.509       0.500     37.53
      8       3.55     0.228       0.250      2.86
     32       8.11     0.106       0.125      0.86
    128      15.59     0.053       0.062      0.31
    512      32.15     0.027       0.031      0.14
   1024      45.26     0.019       0.022      0.10

same test on points with 5 degrees of freedom stored in 512 numbers (plus a little noise): contrast 4.17
(compare with the d = 512 row above: the ambient size is the same, the geometry the search sees is not)
```

The first table is the arithmetic of Section 3. In the second, the measured `std/mean` follows $1/\sqrt{2d}$ closely (0.509 against 0.500 at $d = 2$, 0.228 against 0.250 at 8, 0.053 against 0.062 at 128, 0.019 against 0.022 at 1,024), with the measured values slightly under the formula for larger $d$: the formula is a first-order result and the sample is small. The contrast falls from 37.5 to 0.10: at 1,024 dimensions the farthest random point is only 10 percent farther than the nearest. The last line is the escape: the 5-degree-of-freedom data kept a contrast of 4.17.

```python
import math, random

# Hubness: for every point, count how many other points have it among their 10 nearest neighbours (its "k-occurrence" N10).
# The average N10 is always exactly 10. What changes with dimension is how unevenly it is shared out.
rng = random.Random(0)
N, K = 200, 10
print(f"{N} random Gaussian points per row, K = {K} (the mean N10 is {K} by construction)")
print(f"  {'d':>5}{'max N10':>9}{'N10 = 0':>10}{'skewness':>10}")
for d in (2, 8, 32, 128):
    pts = [[rng.gauss(0, 1) for _ in range(d)] for _ in range(N)]
    count = [0] * N
    dist = [[0.0] * N for _ in range(N)]
    for i in range(N):
        for j in range(i + 1, N):
            dist[i][j] = dist[j][i] = sum((a - b) ** 2 for a, b in zip(pts[i], pts[j]))
    for i in range(N):
        for j in sorted((j for j in range(N) if j != i), key=dist[i].__getitem__)[:K]:
            count[j] += 1
    m = sum(count) / N
    sd = math.sqrt(sum((c - m) ** 2 for c in count) / N)
    skew = sum((c - m) ** 3 for c in count) / N / sd ** 3
    print(f"  {d:>5}{max(count):>9}{100 * sum(c == 0 for c in count) / N:>9.1f}%{skew:>10.2f}")
```

**Output:**

```text
200 random Gaussian points per row, K = 10 (the mean N10 is 10 by construction)
      d  max N10   N10 = 0  skewness
      2       16      0.0%     -0.62
      8       37      2.5%      0.99
     32       90      8.5%      2.90
    128      119     12.0%      3.70
```

In two dimensions every point is in 16 or fewer lists and none is in zero (skewness -0.62, a nearly symmetric distribution). By 8 dimensions the most popular point appears in 37 lists, 2.5 percent of the points appear in none, and the distribution is skewed (0.99). At 32 dimensions the most popular point is in 90 of the 200 lists and 8.5 percent of points are in none; at 128, 119 and 12.0 percent, skewness 3.70. This is **hubness** (Radovanović, Nanopoulos and Ivanović, 2010): a small set of points becomes the neighbour of everyone, and a larger set of "anti-hubs" is the neighbour of no one and so is never returned. The data here is random, with no cluster structure, so the effect comes from dimension alone.

---

## 5. Practical CLI Workflows: Real Embeddings, Reduction and Trees

These ran on 2026-12-26 on this machine (CPU only, a laptop shared with other jobs) with Python 3.13, `numpy` 2.5.5 and `scipy` 1.18.1. They need those libraries, so they are plain blocks. The data are the vectors that Lesson 02 saved (800 SciFact documents and 300 queries, from `all-MiniLM-L6-v2`, `bge-small-en-v1.5` and `gte-small`) and random vectors for comparison; the helpers in `l02_lib.py` are from Lesson 02.

### Step 1: how far are real embeddings from random ones?

For each model and for random unit vectors of the same size (800 documents, 300 queries, 384 numbers), the program measures: the spread of document-to-document distances (`std/mean`); the contrast between the nearest and farthest document for each query; the **TwoNN** intrinsic-dimension estimate (Facco et al., 2017, which uses only the ratio of each point's second to first nearest-neighbour distance); the number of PCA components needed for 90 percent of the variance; and the three hubness numbers (maximum $N_{10}$, share of documents in no list, skewness), using cosine neighbours.

```python
import numpy as np
from l02_lib import load_subset
ids, docs, qids, queries, rels = load_subset()
rng = np.random.default_rng(0)

def unit(X): return X / np.linalg.norm(X, axis=1, keepdims=True)
def pdist(A, B): return np.sqrt(np.maximum((A ** 2).sum(1)[:, None] + (B ** 2).sum(1)[None, :] - 2 * A @ B.T, 0))
def two_nn(X):                                         # Facco et al. 2017: mu = r2 / r1, maximum-likelihood estimate d = N / sum(log mu)
    D = pdist(X, X); np.fill_diagonal(D, np.inf); D.sort(axis=1)
    return len(X) / np.log(D[:, 1] / D[:, 0]).sum()
def pca_dims(X, share=0.9):
    s = np.linalg.svd(X - X.mean(0), compute_uv=False) ** 2
    return int(np.searchsorted(np.cumsum(s) / s.sum(), share) + 1)
def hubness(X, k=10):
    S = X @ X.T; np.fill_diagonal(S, -np.inf)
    nn = np.argsort(-S, axis=1)[:, :k]; c = np.bincount(nn.ravel(), minlength=len(X)).astype(float)
    return c.max(), 100 * np.mean(c == 0), ((c - c.mean()) ** 3).mean() / c.std() ** 3
def contrast(Q, D):
    d = pdist(Q, D); return np.mean((d.max(1) - d.min(1)) / d.min(1))
def spread(D):
    d = pdist(D, D)[np.triu_indices(len(D), 1)]; return d.std() / d.mean()

sets = {"MiniLM-L6 (real)": ("MiniLM-L6_D.npy", "MiniLM-L6_Q.npy"), "bge-small (real)": ("bge-small_with_instruction_D.npy", "bge-small_with_instruction_Q.npy"),
        "gte-small (real)": ("gte-small_D.npy", "gte-small_Q.npy")}
print(f"{len(docs)} document vectors and {len(queries)} query vectors of 384 numbers, unit length; the last row is random Gaussian vectors of the same size")
print(f"{'':<20}{'std/mean':>9}{'contrast':>10}{'TwoNN dim':>11}{'PCA 90%':>9}{'max N10':>9}{'N10=0':>8}{'skew':>7}")
for name, (fd, fq) in sets.items():
    D, Q = np.load("emb/" + fd), np.load("emb/" + fq)
    mx, z, sk = hubness(D)
    print(f"{name:<20}{spread(D):>9.3f}{contrast(Q, D):>10.2f}{two_nn(D):>11.1f}{pca_dims(D):>9}{mx:>9.0f}{z:>7.1f}%{sk:>7.2f}")
D, Q = unit(rng.normal(size=(800, 384))), unit(rng.normal(size=(300, 384)))
mx, z, sk = hubness(D)
print(f"{'random Gaussian':<20}{spread(D):>9.3f}{contrast(Q, D):>10.2f}{two_nn(D):>11.1f}{pca_dims(D):>9}{mx:>9.0f}{z:>7.1f}%{sk:>7.2f}")
```

**Output:**

```text
800 document vectors and 300 query vectors of 384 numbers, unit length; the last row is random Gaussian vectors of the same size
                     std/mean  contrast  TwoNN dim  PCA 90%  max N10   N10=0   skew
MiniLM-L6 (real)        0.078      0.76       14.8      142       45    0.6%   1.24
bge-small (real)        0.085      0.73       17.1      178       54    3.4%   1.45
gte-small (real)        0.071      0.82       15.3      192       33    1.1%   0.89
random Gaussian         0.026      0.18      116.4      258       22    0.0%   0.21
```

**Concentration.** The spread of distances between real documents is 0.071 to 0.085 of the mean, three times the 0.026 of random vectors, and the nearest-to-farthest contrast is 0.73 to 0.82, four times the 0.18 of random vectors. Real embeddings are *not* distance-concentrated to the degree random ones are; they are not free of it either, since a contrast of 0.76 means the farthest document is only 1.76 times as far as the nearest. **Intrinsic dimension.** TwoNN gives 14.8, 17.1 and 15.3 for the three models, against 116.4 for random vectors; PCA needs 142, 178 and 192 components for 90 percent of the variance, against 258 for random. The two numbers answer different questions: PCA counts the straight axes needed to hold variance and says "hundreds"; the local, neighbour-based estimate says "a few tens at most". One caution on the random row: its true dimension is 384, and TwoNN returned 116.4, because with only 800 points in 384 dimensions the estimator saturates and underestimates. So the numbers for real data are *lower bounds on what 800 points can show*, and their difference from the random row is the reliable part. **Hubness.** Real documents have a skewness of 0.89 to 1.45 and the most popular document is in 33 to 54 lists, against 0.21 and 22 for random vectors; 0.6 to 3.4 percent of real documents are in no list at all and none of the random ones. So in this test the real vectors are *hubbier* than random ones, not less hubby: topics form clusters, and points near the middle of a cluster, or near the centre of all the data, are close to many others. The random row has not developed hubs yet at 800 points (the 200-point random test of Section 4 had a skewness of 3.70 at 128 dimensions with different settings, so the two tables are not comparable number for number). Hubness is a property of the distribution and the collection size, and it has to be measured on your own data.

### Step 2: how much can you reduce before ranking suffers?

If the data is simpler than 384 numbers, the vectors can be shortened. The program reduces the MiniLM vectors to $k$ numbers in four ways (the first $k$ numbers, a random Gaussian projection, PCA fitted on the 800 documents with centring, and the same PCA without centring), renormalises, and measures nDCG@10 on the 300 queries.

```python
import numpy as np
from l02_lib import load_subset, metrics
ids, docs, qids, queries, rels = load_subset()
D, Q = np.load("emb/MiniLM-L6_D.npy"), np.load("emb/MiniLM-L6_Q.npy")
unit = lambda X: X / np.linalg.norm(X, axis=1, keepdims=True)
mu = D.mean(0); _, _, Vt = np.linalg.svd(D - mu, full_matrices=False)          # principal directions of the 800 document vectors
rng = np.random.default_rng(0)
print("MiniLM-L6 on the SciFact subset, nDCG@10 after reducing 384 numbers to k (every reduced vector renormalised)")
print(f"{'k':>5}{'first k numbers':>17}{'random projection':>19}{'PCA':>8}{'PCA, vectors not centred':>26}")
print(f"{384:>5}{metrics(Q, D, ids, rels)[0]:>17.1f}{'-':>19}{'-':>8}{'-':>26}")
for k in (256, 128, 64, 32, 16, 8):
    cut = metrics(unit(Q[:, :k]), unit(D[:, :k]), ids, rels)[0]
    R = rng.normal(size=(384, k)) / np.sqrt(k)
    rp = metrics(unit(Q @ R), unit(D @ R), ids, rels)[0]
    pca = metrics(unit((Q - mu) @ Vt[:k].T), unit((D - mu) @ Vt[:k].T), ids, rels)[0]
    pca_nc = metrics(unit(Q @ Vt[:k].T), unit(D @ Vt[:k].T), ids, rels)[0]
    print(f"{k:>5}{cut:>17.1f}{rp:>19.1f}{pca:>8.1f}{pca_nc:>26.1f}")
```

**Output:**

```text
MiniLM-L6 on the SciFact subset, nDCG@10 after reducing 384 numbers to k (every reduced vector renormalised)
    k  first k numbers  random projection     PCA  PCA, vectors not centred
  384             80.5                  -       -                         -
  256             79.2               77.4    79.4                      80.3
  128             77.3               72.4    78.4                      80.1
   64             66.0               66.6    73.1                      74.9
   32             52.1               47.0    64.8                      66.2
   16             30.6               28.3    51.1                      51.8
    8             14.1               10.9    34.7                      35.5
```

Full vectors score 80.5. Keeping 128 of the 384 numbers costs 3.2 points with the first-$k$ cut (77.3), 8.1 with a random projection (72.4), 2.1 with PCA (78.4) and 0.4 with PCA without centring (80.1). At 64 numbers, PCA leaves 73.1 (74.9 uncentred) against 66.0 for the first-$k$ cut and 66.6 for the random projection, and at 32 the figures are 64.8 (66.2), 52.1 and 47.0. So the direction that carries the signal matters: a learned rotation (PCA) beats the model's own first numbers (MiniLM is not trained to be cut) and beats a random rotation, and the loss is slow at first and then steep, with the steep part starting below about 64 numbers on this data. Two honest caveats: the PCA was fitted on the same 800 documents that are searched, which is the usual practice for a corpus index but should be tested on held-out documents before you trust it, and the uncentred variant did better here without my having a theory for why, so treat the difference between the two PCA columns as a measurement, not a recommendation.

### Step 3: why a k-d tree stops working

A k-d tree splits space with one coordinate at a time and prunes any branch whose region cannot contain a closer point. The program builds SciPy's `cKDTree` on 20,000 random points of 2 to 64 dimensions and compares the time of an exact 10-nearest-neighbour query against a brute-force scan (a NumPy matrix product), and also on data with 5 degrees of freedom stored in 64 numbers. It checks that the two methods return the same neighbours.

```python
import time, numpy as np
from scipy.spatial import cKDTree
rng = np.random.default_rng(0)
N, NQ, K = 20000, 200, 10
def best(f, n=3):
    ts = []
    for _ in range(n):
        t = time.perf_counter(); r = f(); ts.append(time.perf_counter() - t)
    return min(ts), r
def brute(X, Q):
    d = (Q ** 2).sum(1)[:, None] + (X ** 2).sum(1)[None, :] - 2 * Q @ X.T
    idx = np.argpartition(d, K, axis=1)[:, :K]
    return np.take_along_axis(idx, np.argsort(np.take_along_axis(d, idx, 1), axis=1), 1)
print(f"{N:,} points, {NQ} queries, exact {K}-nearest neighbours, best of 3 (this machine, shared: the tree runs on one thread, the brute force uses NumPy and its BLAS threads)")
print(f"{'data':<34}{'k-d tree ms/query':>19}{'brute force ms/query':>22}{'tree / brute':>14}")
def row(label, X, Q):
    tree = cKDTree(X)
    t_tree, (dist, idx) = best(lambda: tree.query(Q, k=K, workers=1))
    t_br, bidx = best(lambda: brute(X, Q))
    assert (np.sort(idx, 1) == np.sort(bidx, 1)).mean() > 0.999, "the two methods disagree"
    print(f"{label:<34}{1000 * t_tree / NQ:>19.3f}{1000 * t_br / NQ:>22.3f}{t_tree / t_br:>14.2f}")
for d in (2, 4, 8, 16, 32, 64):
    row(f"random uniform, d = {d}", rng.random((N, d)), rng.random((NQ, d)))
basis = rng.normal(size=(5, 64))
lift = lambda n: rng.normal(size=(n, 5)) @ basis + 0.01 * rng.normal(size=(n, 64))
row("5 degrees of freedom in 64 numbers", lift(N), lift(NQ))
```

**Output:**

```text
20,000 points, 200 queries, exact 10-nearest neighbours, best of 3 (this machine, shared: the tree runs on one thread, the brute force uses NumPy and its BLAS threads)
data                                k-d tree ms/query  brute force ms/query  tree / brute
random uniform, d = 2                           0.005                 1.116          0.00
random uniform, d = 4                           0.031                 0.948          0.03
random uniform, d = 8                           0.167                 1.152          0.14
random uniform, d = 16                          1.964                 0.840          2.34
random uniform, d = 32                          2.407                 1.365          1.76
random uniform, d = 64                          9.216                 1.513          6.09
5 degrees of freedom in 64 numbers              1.531                 1.041          1.47
```

At 2 and 4 dimensions the tree answers in 0.005 and 0.031 ms per query, about 220 and 30 times faster than the scan, and still 7 times faster at 8 (0.167 against 1.152 ms). At 16 dimensions it is 2.3 times *slower* than brute force, and at 64 it is 6.1 times slower (9.2 ms against 1.5 ms). On data with 5 degrees of freedom in 64 numbers, the tree is only 1.5 times slower than brute force (1.5 against 1.0 ms), much better than the 6.1 times slower it was on random 64-dimensional data. These timings are from a shared laptop and vary: an earlier run of the same program gave ratios of 2.63 at $d = 16$, 3.90 at 32 and 7.06 at 64. The pattern, not the digits, is the finding: exact space-partitioning search is a low-dimension method, and its failure is the third symptom. Approximate graph and quantisation methods (Lessons 13 to 15) exist because of it, and also *depend* on the intrinsic dimension of the data being low.

---

## 6. Going Deeper: What the Literature Says

**Hubness.** Radovanović, Nanopoulos and Ivanović (JMLR, 2010) describe hubness as a new aspect of the dimensionality curse that "affects the distribution of $k$-occurrences": the number of times a point appears among the $k$ nearest neighbours of other points. The two measurements here (random data whose skew grows with dimension, and real embeddings with a skew of 0.9 to 1.5 and a few documents in no list) are consistent with that description. I did not test any of the hubness-reduction methods the literature proposes.

**Intrinsic dimension.** Facco et al. (2017) propose an estimator that "using only the distance of the first and the second nearest neighbor of each point", reduces the effect of curvature and density variation, and is exact for uniformly distributed data. In practice it needs far more points than dimensions to be trustworthy, as the random row of Step 1 showed (116 for a truth of 384 with 800 points). Use it to compare datasets of the same size, not to read off an absolute dimension.

**Why embeddings behave.** A model trained to separate texts by what they say learns a representation whose variation lies in a modest number of directions, and the rest of the coordinates are used to encode them redundantly or as small corrections. The measurements above (TwoNN near 15 to 17, PCA at 142 to 192 components for 90 percent of the variance, graceful loss when cutting to 128) show it for three small models on one corpus. This is why Matryoshka-style cutting (Lesson 02) and quantisation (Lesson 15) work at all.

**What this means for a system.** First, dimension is a cost, not a quality dial: the vector storage and the scan time grow linearly with it, the geometry's difficulty depends on the intrinsic dimension, and a larger model that spreads the same information over more numbers does not give a harder or easier problem by itself. Second, exact search with a tree is out and graph or quantised indexes are in, for the reason Step 3 shows. Third, the top of the list is where the curse bites: when neighbours are separated by small margins, a few queries will return the wrong order, so first-stage recall should be set generously (top 50 to 100) and the order left to a reranker, as in Lesson 01. Fourth, keyword search catches what geometry loses: a query term that appears in only one document is a strong signal that a hubby neighbourhood can bury, which is the usual argument for hybrid retrieval (Lesson 16).

**What this lesson did not establish.** The real-data numbers are from 800 documents, three small English models and one scientific corpus. The random-data numbers are for Gaussian and uniform coordinates. Larger corpora will have more room for hubs and for contrast to shrink, and neither the exact size of those effects nor the choice of the best reduction is something this lesson can give you for your data; Steps 1 and 2 are the procedure to measure them.

---

## 7. Hands-On Lab: Measure the Curse on Your Own Vectors

**Goal.** By the end you will have seen distance concentration change with the distribution, estimated the intrinsic dimension of your own embeddings, and found the point where reducing the vectors starts to hurt retrieval.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Steps 3 and 4 need `numpy`, `scipy` and a file of embeddings you made (for example with `sentence-transformers` as in Lesson 00), plus labelled queries for step 4.

### Step 1: concentration

Run the first program of Section 4. Pick two dimensions from the table and verify that the measured `std/mean` is within 20 percent of $1/\sqrt{2d}$.

### Change one thing and predict

In the first program, replace every `rng.gauss(0, 1)` with `rng.random()` (uniform points in $[0, 1]^d$). **Predict** whether `std/mean` at $d = 128$ goes up, down, or stays about the same compared with the Gaussian value of 0.053, and what happens to the mean distance.

<details>
<summary>Answer</summary>

`std/mean` at $d = 128$ comes out at 0.048, about the same (slightly lower, and well within sampling noise for 120 points), while the mean distance falls from 15.59 to 4.59, because uniform coordinates on $[0, 1]$ have a variance of 1/12 against 1 for the standard normal, so every distance scales by about $\sqrt{1/12}$. The decay law is the same, 0.448, 0.203, 0.097, 0.048, 0.025 and 0.017 at $d$ = 2, 8, 32, 128, 512 and 1,024 against $1/\sqrt{2d}$ of 0.5, 0.25, 0.125, 0.0625, 0.031 and 0.022, because it depends on adding many independent, similar-sized coordinates, not on their exact distribution. The contrast at 128 is 0.28 (0.31 for Gaussian).
</details>

### Step 2: hubs

Change `N, K = 200, 10` to `N, K = 100, 10` in the second program and compare the maximum $N_{10}$ and the share of points with $N_{10} = 0$ at $d = 128$ with the 119 and 12.0 percent above. Does a smaller collection make hubness better or worse?

### Step 3: your embeddings

Adapt the program of Section 5, step 1 to your own vectors (documents only is enough): report `std/mean`, TwoNN, PCA components for 90 percent of the variance, and the hubness numbers. Then sample 400 of your 800 vectors and recompute TwoNN. How much does it move with the sample size, and what does that say about how far to trust it?

### Step 4: where does reduction hurt?

With labelled queries, run the reduction table of Section 5, step 2 on your vectors for $k$ = 256, 128, 64, 32. At which $k$ does your nDCG@10 (or recall@10) fall more than 5 percent below the full vector, for PCA and for the first-$k$ cut?

### Stretch

Build the k-d tree test of Section 5, step 3 on *your* embeddings (as many as you have, at least a few thousand), and find the first dimension at which brute force is faster. Does your intrinsic-dimension estimate predict it? No solution is given.

### What you should have noticed

Distance concentration is a property of many independent coordinates and appears for any similar-sized distribution; real embeddings sit far from the random limit but not out of reach of it; hubness is already visible at tens of dimensions; and the useful part of an embedding is a low-dimensional structure that you can estimate, reduce and measure on your own data.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: "An exact tree index is slower than a flat scan on our vectors."</b></summary>

**Situation.** A team builds a k-d tree over 100,000 vectors of 768 numbers and finds its queries slower than a NumPy matrix product against all of them.

**Question.** Is this a bug, and what do you do?

**Answer.** Not a bug. In Step 3 the tree went from 30 times faster than brute force at 4 dimensions to 2.3 times slower at 16 and 6.1 times slower at 64 on random data, because a query ball of radius $r$ crosses almost every splitting plane once distances concentrate, so nothing is pruned and the tree pays its pointer overhead on top. At a few hundred dimensions, use a flat scan (it is exact, simple and fast for up to a million vectors on a modern CPU) or an approximate index built for the purpose, and measure recall against the exact result.
</details>

<details>
<summary><b>Checkpoint 2: "Some documents are never returned, whatever the query."</b></summary>

**Situation.** An audit of 5,000 logged queries shows that 3 percent of the documents never appear in any top-10 list, while a handful appear in hundreds.

**Question.** What do you check, and what can you do about it?

**Answer.** Compute the $N_k$ distribution as in Step 1 (the same code with queries instead of documents): the real embeddings measured here already showed 0.6 to 3.4 percent of documents in no list and a most popular document in 33 to 54 lists. First separate hubness from content: are the never-returned documents empty, duplicated, very short or off-topic? If they are good documents, mitigate: add a lexical retrieval stage so that exact terms can surface them, retrieve a wider candidate set (top 50 or 100) and rerank, and chunk the documents so that their text is a better match for questions (Lessons 06 to 08). Re-measure the $N_k$ skewness after each change.
</details>

<details>
<summary><b>Checkpoint 3: "We want to halve the vector size. How do we know it is safe?"</b></summary>

**Situation.** A proposal to cut 768-number vectors to 384 to halve storage and scan time.

**Question.** What is the evidence you need before shipping?

**Answer.** A table like Step 2 on your own labelled queries and corpus, for the methods you could use: the model's first $k$ numbers (only if its card says it was trained for it), PCA fitted on the corpus, and a learned or random projection, with renormalisation and the same metric as production. In this lesson's run, MiniLM lost 3.2 nDCG points at 128 of 384 with the first-$k$ cut and 0.4 to 2.1 with PCA, and the loss turned steep below 64. The decision rule is a drop within the noise of your measure (use a bootstrap interval, as in Lesson 02), and the check on held-out documents if the reduction is fitted on the corpus. Then roll out with a shadow comparison of the old and new top-10 lists.
</details>

---

## Key takeaways

- **Where does a ball's volume go?** Into the corners and the shell: a ball inscribed in a cube fills 78.5 percent in 2 dimensions, $2.46 \times 10^{-8}$ in 20, and $10^{-376.7}$ in 384, and 97.9 percent of a 384-dimensional unit ball lies within 1 percent of its surface.
- **What is distance concentration?** The relative spread of distances shrinking like $1/\sqrt{2d}$: 0.509 at 2 dimensions, 0.053 at 128 and 0.019 at 1,024 in the run, and the contrast between farthest and nearest falling from 37.5 to 0.10.
- **What is hubness?** A few points being in many nearest-neighbour lists and others in none: on random data at 128 dimensions the most popular point was in 119 of 200 lists and 12.0 percent of points were in none.
- **Why does search on embeddings work at all?** Because the data's intrinsic dimension is far below 384: TwoNN gave 14.8 to 17.1 for three models against 116.4 for random vectors, and the contrast between the nearest and farthest document was 0.73 to 0.82 against 0.18.
- **Does PCA agree?** Not in size: it needed 142 to 192 components for 90 percent of the variance, because it counts straight axes and the structure is curved, which is why the two estimators answer different questions.
- **How far can I shorten the vectors?** MiniLM kept 78.4 nDCG@10 at 128 numbers with PCA (full: 80.5) against 77.3 for the first-$k$ cut and 72.4 for a random projection, and fell steeply below 64.
- **Why do k-d trees fail?** Distances concentrate so the pruning test almost never prunes: the tree was 30 times faster than brute force at 4 dimensions, 2.3 times slower at 16 and 6.1 times slower at 64, and only 1.5 times slower on 64-number data with only 5 degrees of freedom.
- **What do I do about it?** Use an approximate index tested for recall, retrieve a wide first stage and rerank, add keyword retrieval, and measure hubness and reduction on your own data.

## Glossary: terms in one line

- **curse of dimensionality**: the collection of ways geometry and search get harder as the number of independent coordinates grows.
- **distance concentration**: the relative spread of pairwise distances shrinking, so that nearest and farthest points look equally far.
- **contrast**: the gap between a query's farthest and nearest neighbour, divided by the nearest distance.
- **hubness**: the skewed distribution of how often points appear in others' nearest-neighbour lists.
- **anti-hub**: a point that appears in no nearest-neighbour list, and so is never retrieved.
- **intrinsic dimension**: the number of degrees of freedom the data really varies in, as opposed to the number of coordinates.
- **TwoNN**: an intrinsic-dimension estimator that uses only each point's first and second nearest-neighbour distances.
- **PCA**: a linear rotation that orders directions by the variance they carry, used to keep the first k.
- **k-d tree**: a tree that splits space along one coordinate at a time to prune nearest-neighbour search.

---

## Further Reading & Sources

All of these were opened for this lesson (on 2026-12-26).

- [Hubs in Space: Popular Nearest Neighbors in High-Dimensional Data (Radovanović, Nanopoulos and Ivanović, JMLR 2010)](https://jmlr.org/papers/v11/radovanovic10a.html) - hubness and the distribution of k-occurrences.
- [Estimating the intrinsic dimension of datasets by a minimal neighborhood information (Facco et al., 2017)](https://arxiv.org/abs/1803.06992) - the TwoNN estimator.
- [SciPy `cKDTree`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.spatial.cKDTree.html) - the tree used in Step 3.
- [mteb/scifact](https://huggingface.co/datasets/mteb/scifact) - the documents and queries behind the real vectors (licence listed as unknown, used for local measurement only).

---

## Next

Continue to **[05-generating-embeddings-at-scale](../05-generating-embeddings-at-scale/README.md)** to see what it takes, in time, memory and failure handling, to embed millions of texts.
