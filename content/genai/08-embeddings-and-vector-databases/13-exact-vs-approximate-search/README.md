# Exact vs. Approximate Search

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Vector Search:**
> **Exact search is your ruler, not your enemy: every approximate index is only as good as its measured agreement with the exact answer on your own queries.** Scan everything while you can afford to. When you cannot, build an approximate index, and never ship it until you have counted how many of the exact top-k it returns, for which setting, on which queries, and how that moves when the data or the settings change.

---

After this lesson you can compute an exact nearest-neighbour search and its cost, define recall@k by hand and in code, build ground truth for a query set, measure the recall and latency of an HNSW index and an IVF index against it, explain why the *mean* recall hides a tail of bad queries and why a recall of 0.94 can cost almost nothing in answer quality, and write a gate that fails a build when recall drops. Everything measured here ran on this machine on 2026-12-26 (a 16-core Windows laptop shared with other work) on 50,000 real records embedded with `all-MiniLM-L6-v2`, the corpus built in Lesson 12.

## 1. The question this lesson answers

An exact search compares the query with every stored vector, so its cost grows with the number of vectors. An approximate index promises to do much less work and to return *almost* the same neighbours. How big does a collection have to be before you need one, how do you say how close "almost" is, what does the promise cost you in wrong answers, and how do you notice when it stops being true?

The old version of this lesson answered the first part with a latency table for 768-dimension vectors that had no source and a story about a click-through drop that never happened. This version measures a scan on a real machine, measures recall on real embeddings, and keeps the practice that survives: exact search is the baseline you compare against.

---

## 2. Visual Mental Models

### Two ways to answer one query

```mermaid
flowchart TD
    Q["Query vector"] --> E["Exact: score all N vectors"]
    Q --> A["Approximate: follow an index"]
    E --> T["True top-k"]
    A --> F["Found top-k"]
    T --> R["Recall at k = shared ids divided by k"]
    F --> R
```

The exact path reads the whole matrix, which is `N x d x 4` bytes for `float32`. The approximate path reads only the part of the structure its settings let it visit: a few inverted lists in an IVF index, a few hundred graph nodes in an HNSW index. The two paths meet only in the measurement: recall at k is the share of the exact top-k that the approximate search also returned. Order inside the k does not count, and neither does how good the substitutes are; Section 6 shows why that second omission matters.

### The three things an index setting trades

```mermaid
flowchart TD
    S["A search-time setting: nprobe or efSearch"] --> U["Up: more work per query"]
    S --> D["Down: less work per query"]
    U --> UR["Recall rises, latency rises"]
    D --> DR["Recall falls, latency falls"]
    M["Build-time choices: M, nlist"] --> MR["Memory and build time"]
```

Two kinds of knob. **Search-time** settings (`nprobe` for IVF, `efSearch` for HNSW) cost nothing to change and move you along a curve: more work, more recall. **Build-time** choices (HNSW's `M` and `efConstruction`, IVF's `nlist`) fix memory, build time and how good the curve can get. The mistake the next sections try to prevent is looking at one point on the curve (a default) and calling it "the recall of HNSW".

---

## 3. Worked Example: Counting Recall and Sizing a Scan

> [!NOTE]
> **A constructed scenario, not a real incident.** The ids `a` to `e` and the budgets are made up; the scan rate is measured (Section 5).

**Recall by hand.** Suppose the exact top-5 for a query is the set {a, b, c, d, e} and an index returns [a, c, b, x, y]. Three of the five true neighbours were returned (a, b, c), so recall@5 = 3/5 = 0.6. The order (c before b) does not matter, and neither does the fact that x and y may be nearly as close as d and e. Averaged over many queries this becomes the usual "recall@5 of 0.96". Two properties follow directly: recall is computed per query and then averaged, so a mean of 0.9 can be nine queries at 1.0 and one at 0.0; and it depends on k, because the same index finds the first neighbour more easily than the tenth.

**Sizing a scan.** An exact scan is limited by how fast the machine can read the matrix, not by arithmetic. On this machine the best of 60 runs of a numpy matrix-vector product over 1,000,000 vectors of 384 `float32` values (1,536 MB) took 108.93 ms. The program converts that into a rate and asks how many vectors a scan can cover inside a latency budget.

```python
# How many 384-dimension float32 vectors can one exact scan cover inside a latency budget?
# MEASURED on this machine (shared with other work, numpy matvec over 1,000,000 vectors, best of 60 runs): 1,536 MB in 108.93 ms.
bytes_per_vector = 384 * 4
measured_bw = 1_000_000 * bytes_per_vector / 0.10893          # bytes per second, best case
print(f"effective scan rate: {measured_bw / 1e9:.1f} GB/s, i.e. {measured_bw / bytes_per_vector / 1e6:.1f} million vectors per second")
for budget_ms in (5, 20, 50, 100, 500):
    n = measured_bw * budget_ms / 1000 / bytes_per_vector
    print(f"  {budget_ms:>3} ms budget -> exact scan covers about {n:>10,.0f} vectors")
# Recall as a hand count: ground truth top-5 against what an index returned
truth = ["a", "b", "c", "d", "e"]; found = ["a", "c", "b", "x", "y"]
hits = len(set(truth) & set(found))
print(f"\nrecall@5 = {hits}/5 = {hits / 5:.1f}  (order inside the five does not matter, identity does)")
```

**Output:**

```text
effective scan rate: 14.1 GB/s, i.e. 9.2 million vectors per second
    5 ms budget -> exact scan covers about     45,901 vectors
   20 ms budget -> exact scan covers about    183,604 vectors
   50 ms budget -> exact scan covers about    459,010 vectors
  100 ms budget -> exact scan covers about    918,021 vectors
  500 ms budget -> exact scan covers about  4,590,104 vectors

recall@5 = 3/5 = 0.6  (order inside the five does not matter, identity does)
```

**What goes wrong, and the fix.** The scan-capacity table is a best case on one machine: 14.1 GB/s was the best of 60 runs, and the median run was about half as fast because other work was using the machine. A service has to plan with the slow end, with the other work its machine does, with concurrent queries sharing the same memory bandwidth (two queries at once do not each get 14.1 GB/s), and with the cost of top-k selection on top of the product. So read the table as "a few hundred thousand vectors fit in 50 ms on a good day", not as a promise, and re-measure on the machine that will serve. The fix for being wrong in either direction is the same measurement: time your own scan at your own N, because below that size an index is an extra moving part with a recall below 1.0 and no benefit, and above it the scan is the bottleneck.

---

## 4. Runnable Python Example: A Toy Index and Its Recall

The program below uses only the standard library, so the Run button works. It builds 2,000 random unit vectors in 16 dimensions grouped into 30 loose clusters (constructed data, not embeddings), answers 50 queries exactly, and then answers them with a tiny inverted-file index: pick 30 random data points as list centres, put every vector in the list of its nearest centre, and at query time scan only the `nprobe` lists whose centres are nearest to the query. It reports recall@10 against the exact answer and how many vectors had to be scored.

```python
import random, math, time

random.seed(13)
DIM, CLUSTERS, N, NQ, K = 16, 30, 2000, 50, 10

def unit(v):
    n = math.sqrt(sum(x * x for x in v)); return [x / n for x in v]
def dot(a, b): return sum(x * y for x, y in zip(a, b))

# constructed data: 30 loose clusters of unit vectors
centres = [unit([random.gauss(0, 1) for _ in range(DIM)]) for _ in range(CLUSTERS)]
def sample(): c = random.choice(centres); return unit([x + random.gauss(0, 0.35) for x in c])
data = [sample() for _ in range(N)]
queries = [sample() for _ in range(NQ)]

# exact search: score every vector
def exact(q, k=K):
    return sorted(range(N), key=lambda i: -dot(q, data[i]))[:k]

# approximate search: a tiny inverted file. Pick 30 random data points as centroids, put each vector in its nearest list,
# and at query time scan only the `nprobe` lists whose centroid is nearest to the query.
cent = random.sample(range(N), 30)
lists = {c: [] for c in cent}
for i, v in enumerate(data):
    lists[max(cent, key=lambda c: dot(v, data[c]))].append(i)
def approx(q, nprobe, k=K):
    probe = sorted(cent, key=lambda c: -dot(q, data[c]))[:nprobe]
    cand = [i for c in probe for i in lists[c]]
    return sorted(cand, key=lambda i: -dot(q, data[i]))[:k], len(cand) + len(cent)

truth = [exact(q) for q in queries]
def recall(found, true): return len(set(found) & set(true)) / len(true)

print(f"{N} vectors, {NQ} queries, k={K}; exact search scores {N} vectors per query")
print(f"list sizes: min {min(map(len, lists.values()))}, max {max(map(len, lists.values()))}")
print(f"{'nprobe':>6} {'mean recall@10':>15} {'vectors scored':>15} {'share of exact':>15}")
for nprobe in (1, 2, 4, 8):
    rs, cost = [], []
    for q, t in zip(queries, truth):
        found, c = approx(q, nprobe); rs.append(recall(found, t)); cost.append(c)
    print(f"{nprobe:>6} {sum(rs) / NQ:>15.3f} {sum(cost) / NQ:>15.0f} {sum(cost) / NQ / N:>14.0%}")
```

**Output:**

```text
2000 vectors, 50 queries, k=10; exact search scores 2000 vectors per query
list sizes: min 33, max 102
nprobe  mean recall@10 vectors scored  share of exact
     1           0.270              99             5%
     2           0.418             165             8%
     4           0.620             306            15%
     8           0.820             576            29%
```

Read it as a curve. Scoring 5% of the vectors finds 27% of the true neighbours; 15% finds 62%; 29% finds 82%. The "vectors scored" column includes the 30 centroid comparisons made to pick the lists, which is why `nprobe = 1` costs 99 and not about 67. This toy is deliberately poor: its centres are random data points, not trained, so its lists are uneven (33 to 102 vectors), and a real IVF index (Lesson 15) trains its centres with k-means and does much better at the same scan share. Two things carry over to every real index. Cost and recall rise together as the search-time setting rises, and no setting below "scan everything" gives recall 1.0 on every query.

<!-- play: genai-emb-ivf -->

---

## 5. Practical CLI Workflows: Measure the Scan, the Curve and the Gate

These ran on this machine on 2026-12-26 with Python 3.13.14, `numpy` 2.5.5 and `faiss-cpu` 1.16.1 on the 50,000-record corpus of Lesson 12 (`D.npy`, 50,000 x 384, unit norm) and its 500 query vectors (`Q.npy`). They need those libraries and files, so they are plain blocks. The machine has 16 cores and was in use by other work during the runs, so timings are noisy; where it matters I give the median and the best of 60 runs, and `faiss` is set to one thread so that a per-query time means one core.

### Step 1: how long does an exact scan take as N grows?

```python
import numpy as np, time, platform, faiss, statistics, importlib.metadata as md
print("python", platform.python_version(), "numpy", np.__version__, "faiss-cpu", md.version("faiss-cpu"), "cores", __import__("os").cpu_count())
D = np.load("D.npy"); Q = np.load("Q.npy")
def timeit(fn, reps):
    reps = max(reps, 60); ts = []
    for _ in range(reps):
        t = time.perf_counter(); fn(); ts.append(time.perf_counter() - t)
    return statistics.median(ts) * 1000, min(ts) * 1000
rng = np.random.default_rng(0)
print("\nExact scan with numpy, one query against N vectors of 384 float32 (median and best of 60 runs)")
print(f"{'N':>10} {'bytes read':>11} {'matvec med':>11} {'best':>6} {'+top10 med':>11} {'best':>6}")
for n in (10_000, 50_000, 200_000, 1_000_000):
    X = D if n == 50_000 else None
    if X is None:
        X = rng.standard_normal((n, 384), dtype=np.float32) if n != 10_000 else D[:10_000]
        if n != 10_000: X /= np.linalg.norm(X, axis=1, keepdims=True)
    q = Q[0]
    t1, b1 = timeit(lambda: X @ q, 20)
    def full(): s = X @ q; return np.argpartition(-s, 10)[:10]
    t2, b2 = timeit(full, 20)
    print(f"{n:>10,} {X.nbytes/1e6:>9.0f} MB {t1:>9.2f}ms {b1:>5.2f} {t2:>9.2f}ms {b2:>5.2f}")
    del X
print("(10,000 and 50,000 are the real corpus; 200,000 and 1,000,000 are random unit vectors, which cost the same to scan)")
Qb = Q[:200]
t = time.perf_counter(); S = Qb @ D.T; tb = (time.perf_counter() - t) * 1000
print(f"\nbatch of 200 queries against the 50,000 real vectors, one matrix product: {tb:.0f} ms, {tb/200:.2f} ms per query")
faiss.omp_set_num_threads(1)
fl = faiss.IndexFlatIP(384); fl.add(D)
t1, b1 = timeit(lambda: fl.search(Q[:1], 10), 30)
n1, nb = timeit(lambda: D @ Q[0], 30)
print(f"faiss IndexFlatIP, 1 thread, one query: median {t1:.2f} ms, best {b1:.2f} ms; numpy matvec on the same data: median {n1:.2f} ms, best {nb:.2f} ms")
```

**Output:**

```text
python 3.13.14 numpy 2.5.5 faiss-cpu 1.16.1 cores 16

Exact scan with numpy, one query against N vectors of 384 float32 (median and best of 60 runs)
         N  bytes read  matvec med   best  +top10 med   best
    10,000        15 MB      0.72ms  0.32      0.84ms  0.40
    50,000        77 MB      4.63ms  1.86      5.69ms  2.10
   200,000       307 MB     13.34ms  8.27     14.40ms  9.02
 1,000,000      1536 MB    207.07ms 108.93    148.46ms 81.78
(10,000 and 50,000 are the real corpus; 200,000 and 1,000,000 are random unit vectors, which cost the same to scan)

batch of 200 queries against the 50,000 real vectors, one matrix product: 203 ms, 1.02 ms per query
faiss IndexFlatIP, 1 thread, one query: median 18.82 ms, best 9.25 ms; numpy matvec on the same data: median 6.83 ms, best 1.86 ms
```

The scan time grows about linearly with N, as it must: from 0.32 ms at 10,000 vectors (best) to 108.93 ms at 1,000,000. The scatter between median and best (1M: 207 ms against 109 ms; the `+top10` column is faster than the bare product at 1M, which cannot be real and is the noise talking) is the other lesson: on a machine that other work shares, a scan's latency has a wide spread, and the p99 of an exact scan is what you promise, not its best. Batching helps a lot: 200 queries in one matrix product cost 1.02 ms each against 1.86 to 4.63 ms alone, because the matrix is read once for all of them. And `faiss.IndexFlatIP` with one thread took 9.25 ms at its best against 1.86 ms for numpy on the same data. That is not "faiss is slow": numpy's matrix-vector product may use several threads (I did not pin them) while faiss was limited to one, so the two numbers are not comparable. Use one library and one thread setting throughout when you compare.

### Step 2: the recall and latency curve of two indexes

Ground truth is the exact top-100 from `IndexFlatIP` for all 500 query vectors. Recall@10 is the average over queries of the share of the exact top-10 returned. Latency is the median over 200 queries run one at a time on one thread. HNSW is `IndexHNSWFlat(384, 16)` with `efConstruction = 100`; IVF is `IndexIVFFlat` with 1,024 lists trained on the 50,000 vectors (FAISS's guideline for under a million vectors is `nlist` between 4 and 16 times the square root of N, which is 894 to 3,578 here).

```python
import numpy as np, time, faiss, statistics, importlib.metadata as md
print("faiss-cpu", md.version("faiss-cpu"))
D = np.load("D.npy"); Q = np.load("Q.npy")
faiss.omp_set_num_threads(1)
flat = faiss.IndexFlatIP(384); flat.add(D)
S, GT = flat.search(Q, 100)                         # exact top-100 for all 500 queries (ground truth)
def recall(I, k): return np.mean([len(set(I[i, :k]) & set(GT[i, :k])) / k for i in range(len(I))])
def per_query_ms(index, k=10, n=200):
    ts = []
    for q in Q[:n]:
        t = time.perf_counter(); index.search(q[None], k); ts.append(time.perf_counter() - t)
    return statistics.median(ts) * 1000
t = time.time(); hn = faiss.IndexHNSWFlat(384, 16, faiss.METRIC_INNER_PRODUCT); hn.hnsw.efConstruction = 100; hn.add(D)
print(f"HNSW M=16 efConstruction=100: built in {time.time()-t:.1f} s (1 thread)")
print(f"{'efSearch':>9} {'recall@10':>10} {'ms/query':>9}")
for ef in (10, 20, 40, 80, 160, 320):
    hn.hnsw.efSearch = ef; _, I = hn.search(Q, 10)
    print(f"{ef:>9} {recall(I, 10):>10.3f} {per_query_ms(hn):>9.3f}")
t = time.time(); q = faiss.IndexFlatIP(384); ivf = faiss.IndexIVFFlat(q, 384, 1024, faiss.METRIC_INNER_PRODUCT); ivf.train(D); ivf.add(D)
print(f"\nIVF nlist=1024: trained and filled in {time.time()-t:.1f} s (1 thread)")
print(f"{'nprobe':>9} {'recall@10':>10} {'ms/query':>9}")
for npb in (1, 2, 4, 8, 16, 32, 64):
    ivf.nprobe = npb; _, I = ivf.search(Q, 10)
    print(f"{npb:>9} {recall(I, 10):>10.3f} {per_query_ms(ivf):>9.3f}")
print(f"\nexact IndexFlatIP: {per_query_ms(flat):.3f} ms/query")
```

**Output:**

```text
faiss-cpu 1.16.1
HNSW M=16 efConstruction=100: built in 58.5 s (1 thread)
 efSearch  recall@10  ms/query
       10      0.752     0.089
       20      0.864     0.139
       40      0.938     0.240
       80      0.970     0.443
      160      0.986     0.815
      320      0.993     1.652

IVF nlist=1024: trained and filled in 12.0 s (1 thread)
   nprobe  recall@10  ms/query
        1      0.405     0.109
        2      0.539     0.131
        4      0.658     0.163
        8      0.757     0.215
       16      0.847     0.315
       32      0.914     0.455
       64      0.952     0.753

exact IndexFlatIP: 6.939 ms/query
```

Three observations, each on this one corpus and this one run. The curves are what the diagram promised: recall climbs and then flattens (HNSW from 0.752 at `efSearch` 10 to 0.993 at 320), while time grows roughly in proportion to the setting, so the last points of recall cost the most (0.970 to 0.993 costs 3.7 times the time). At about 95% recall HNSW needs about 0.3 ms on one core (between `efSearch` 40 and 80) while IVF with `nprobe` 64 needs 0.75 ms, against 6.9 ms for the exact scan on one core, so at 50,000 vectors the index is about 9 times (IVF) to 23 times (HNSW) faster than a single-thread scan, for a few percent of recall. And the cost of the index is not in the query: HNSW took 58.5 s to build on one thread and IVF 12.0 s, against nothing for a flat index. The first Qdrant measurement in Lesson 12 (HNSW no faster than exact at the same N) and this one (10 to 20 times faster) do not contradict each other: Qdrant's query there ran on 8 segments through a server and measured a median server time of about 11 ms for an exact scan through the server's own search path, whereas here a single-thread library call is compared with a single-thread scan. Compare like with like.

### Step 3: what the mean hides

```python
hn.hnsw.efSearch = 40
print("recall at several k for HNSW, efSearch = max(40, k):")
for k in (1, 10, 100):
    hn.hnsw.efSearch = max(40, k); _, I = hn.search(Q, k); print(f"  recall@{k:<3} {recall(I, k):.3f}")
# per-query distribution at HNSW efSearch=20
hn.hnsw.efSearch = 20; Sx, I = hn.search(Q, 10)
r = np.array([len(set(I[i]) & set(GT[i, :10])) / 10 for i in range(len(Q))])
print(f"\nHNSW efSearch=20 per-query recall@10: mean {r.mean():.3f}, p5 {np.percentile(r,5):.2f}, min {r.min():.1f}, queries below 0.5: {(r<0.5).sum()} of {len(r)}, queries at 1.0: {(r==1).sum()}")
# score regret: how much cosine does the miss cost?
ex10 = S[:, :10].mean(); ap10 = Sx.mean()
print(f"mean cosine of the 10 returned: exact {ex10:.4f}, approximate {ap10:.4f}, gap {ex10-ap10:.4f}")
# ties: how close is the 10th to the 11th exact score?
gap = S[:, 9] - S[:, 10]
print(f"exact 10th minus 11th cosine: median {np.median(gap):.4f}, share of queries with gap < 0.002: {(gap < 0.002).mean():.3f}")
# a missed neighbour: how far down the exact ranking is it?
miss_ranks = []
for i in range(len(Q)):
    pos = {int(j): rnk for rnk, j in enumerate(GT[i])}
    for j in set(I[i]) - set(GT[i, :10]): miss_ranks.append(pos.get(int(j), 100))
print(f"neighbours returned that are not in the exact top-10: {len(miss_ranks)}; median exact rank of them {np.median(miss_ranks):.0f} (100 = outside the exact top-100)")
```

**Output:**

```text
recall at several k for HNSW, efSearch = max(40, k):
  recall@1   0.950
  recall@10  0.938
  recall@100 0.924

HNSW efSearch=20 per-query recall@10: mean 0.864, p5 0.50, min 0.0, queries below 0.5: 19 of 500, queries at 1.0: 207
mean cosine of the 10 returned: exact 0.5179, approximate 0.5125, gap 0.0054
exact 10th minus 11th cosine: median 0.0022, share of queries with gap < 0.002: 0.472
neighbours returned that are not in the exact top-10: 682; median exact rank of them 12 (100 = outside the exact top-100)
```

With `efSearch` 20 the mean recall@10 is 0.864, which sounds acceptable. Underneath it, 207 of the 500 queries found all ten true neighbours, 19 found fewer than five, and the worst query found none of them. The fifth percentile is 0.50: one query in twenty gets half or less of its right answer. A dashboard that plots the mean never shows that. The first block shows that recall depends on k: at `efSearch` 40 the same index finds the top-1 for 95.0% of queries and the top-10 at 93.8%; it is easier to find the nearest point than all of the nearest ten. (The `max(40, k)` is my choice for the k = 100 row, so that the row does not depend on how the library treats an `efSearch` below k; Lesson 14 measures that case and it is not harmless.) The last three lines belong to Section 6: the ten returned neighbours score almost as well as the true ten, and the ones the index missed were mostly ranked 11th to 13th.

### Step 4: a recall gate that fails the build

The previous steps measured. This step turns the measurement into a check you can put in CI. It builds the index once (here with 4 threads, 37.5 s) and writes it to disk; the file is 84.0 MB, against 83.2 MB from the FAISS wiki's formula `d*4 + M*2*4` bytes per vector over 50,000 vectors. Then a script loads the index, sets `efSearch`, measures recall against the saved exact ground truth and exits non-zero below a threshold.

```python
# gate13.py: python gate13.py <efSearch> <threshold>
import sys, numpy as np, faiss
ef, threshold = int(sys.argv[1]), float(sys.argv[2])
Q = np.load("Q.npy"); GT = np.load("gt100.npy")
index = faiss.read_index("hnsw13.faiss"); index.hnsw.efSearch = ef
_, I = index.search(Q, 10)
r = np.array([len(set(I[i]) & set(GT[i, :10])) / 10 for i in range(len(Q))])
print(f"efSearch={ef}: recall@10 mean {r.mean():.3f}, p5 {np.percentile(r, 5):.2f}, threshold {threshold}")
if r.mean() < threshold:
    print("FAIL: recall below the gate"); sys.exit(1)
print("PASS"); sys.exit(0)
```

```bash
python gate13.py 40 0.95; echo "exit code $?"
python gate13.py 80 0.95; echo "exit code $?"
```

```text
efSearch=40: recall@10 mean 0.938, p5 0.70, threshold 0.95
FAIL: recall below the gate
exit code 1
efSearch=80: recall@10 mean 0.970, p5 0.80, threshold 0.95
PASS
exit code 0
```

The mean recall at `efSearch` 40 is 0.938 here as in Step 2, though the index was built with 4 threads rather than 1: for this run the build order did not change the answer, which I would not assume for a different corpus. A gate like this belongs next to the code that sets `efSearch`, the model that makes the embeddings and the data it indexes: a change to any of the three can move recall, and none of them throws an error.

---

## 6. Going Deeper: What "Recall" Hides and What Benchmarks Do

**Counting identities is stricter than it looks.** The corpus in this lesson is hard in one specific way: the nearest neighbours of a query are not near-duplicates of it, so the exact top-10 cosines sit close together. The median gap between the 10th and the 11th exact cosine was 0.0022, and for 47.2% of the 500 queries it was below 0.002. When the 10th and 11th are that close, an index that returns the 11th instead of the 10th is counted as wrong although the answer is, for any use, as good. Step 3 shows the consequence: with `efSearch` 20 the ten returned neighbours had a mean cosine of 0.5125 against 0.5179 for the exact ten, a gap of 0.0054, and the 682 neighbours that the index returned but the exact top-10 did not contain had a median exact rank of 12. They are mostly the 11th to 13th best, not bad results.

You can build that tolerance into the metric. Count a returned neighbour as correct if its score is at least the exact 10th score minus a small epsilon. On the same index (loaded from the file written in Step 4):

```python
import numpy as np, faiss
Q = np.load("Q.npy"); GT = np.load("gt100.npy"); D = np.load("D.npy")
exact_scores = np.sort(Q @ D.T, axis=1)[:, ::-1][:, :10]            # exact top-10 cosine scores per query
index = faiss.read_index("hnsw13.faiss")
print(f"{'efSearch':>9} {'id recall@10':>13} {'tolerance 0.002':>16} {'tolerance 0.005':>16}")
for ef in (10, 20, 40, 80):
    index.hnsw.efSearch = ef; S, I = index.search(Q, 10)
    id_r = np.mean([len(set(I[i]) & set(GT[i, :10])) / 10 for i in range(len(Q))])
    row = []
    for eps in (0.002, 0.005):
        # a returned neighbour counts as correct if its score is at least the exact 10th score minus eps
        ok = (S >= exact_scores[:, 9:10] - eps).sum(axis=1) / 10
        row.append(ok.mean())
    print(f"{ef:>9} {id_r:>13.3f} {row[0]:>16.3f} {row[1]:>16.3f}")
```

```text
 efSearch  id recall@10  tolerance 0.002  tolerance 0.005
       10         0.752            0.782            0.819
       20         0.864            0.891            0.919
       40         0.938            0.955            0.973
       80         0.970            0.983            0.992
```

With a tolerance of 0.005 in cosine, `efSearch` 40 goes from 0.938 to 0.973. Neither metric is "right". The identity version is the one every library reports and the one a regression test should use because it is unambiguous; the tolerance version answers a question closer to what a user cares about. They agree on the direction, and the identity version is the pessimistic one. What you must not do is quote a recall from one definition next to a target from another. I did not read the ANN-Benchmarks source, and the repository page I opened does not define its recall (it says the datasets contain ground truth for the top-100 neighbours), so I do not state which definition it uses.

**How benchmarks compare indexes.** The ANN-Benchmarks paper (Aumüller, Bernhardsson and Faithfull, 2018) describes a tool that measures speed and result quality for many parameter settings of many algorithms on shared datasets, and finds that very different methods reach similar speed against quality balances. The repository states that it enforces single-CPU runs: "ANN-Benchmarks enforces that only one CPU is saturated during experimentation, i.e., no multi-threading." That is the same discipline as the one-thread setting here, and it is the reason a benchmark's QPS is not a server's QPS: a server runs many queries at once, shares memory bandwidth, filters, updates and serves from several segments. Use a benchmark to shortlist methods, and your own measurement to choose the setting.

**Why complexity claims need a corpus.** The HNSW paper's abstract says that searching from the upper layers, which have longer-range links, gives logarithmic scaling, and that statement is about its experimental setting. This lesson measured the cost of a scan growing linearly with N (Step 1) and measured HNSW at one N. It did not measure how HNSW's cost grows with N, so it does not say that the index is logarithmic on your data; Lesson 14 builds a graph and counts the nodes a search visits.

**Where exact search is still the right answer.** Below the size where a scan fits the budget (about 46,000 vectors in 5 ms by the table of Section 3, best case), an index is an unneeded risk. After a selective filter the candidate set is tiny: in Lesson 12 a Qdrant filter that left 185 points was answered by an exact scan in 1.55 ms. For evaluation, exact search is the only way to know what an index is missing. And for small tenants, per-tenant collections that stay under the budget can use a flat index, as the planner of many engines does when a filter is selective.

**Recall is not retrieval quality.** Recall measures how well an index reproduces *exact search over the same embeddings*. If the embedding model ranks the wrong passage first, a recall of 1.000 reproduces that mistake faithfully. The metrics for whether the right passage is in the top-k belong to the retrieval evaluation of Lesson 17 and the RAG track; do not report an index's recall as an answer-quality number.

---

## 7. Hands-On Lab: Build the Ruler and Use It

**Goal.** By the end you will have timed an exact scan at your own N, computed ground truth, measured the recall and latency curve of two indexes, looked at the per-query tail, and run a gate that fails.

**Setup.** Step 1 is stdlib Python (Run button). The rest need `numpy`, `faiss-cpu` and the corpus of Lesson 12, or any matrix of unit vectors of your own (a few thousand random ones work for the mechanics, though real embeddings behave differently).

### Step 1: the toy and the budget

Run the programs of Sections 3 and 4. Then change `random.sample(range(N), 30)` to `random.sample(range(N), 60)` (60 list centres) and run again.

### Change one thing and predict

With 60 centres, **predict** for `nprobe = 4`: does the number of vectors scored go up or down, and does recall go up or down? Then compare 60 centres at `nprobe = 8` with 30 centres at `nprobe = 4`.

<details>
<summary>Answer</summary>

Measured, with the same seed: at `nprobe = 4`, 60 centres scored 197 vectors and reached recall 0.544; 30 centres scored 306 vectors and reached 0.620. More, smaller lists mean each probe covers less, so both cost and recall fall at the same `nprobe`. The fair comparison is at similar cost: 60 centres at `nprobe = 8` scored 335 vectors and reached 0.732 against 0.620 for 30 centres at 306 vectors. So more lists is better *per vector scored*, if you can afford to probe more of them. This is the trade that `nlist` and `nprobe` make in a real IVF index, shown here on a toy with random centres.
</details>

### Step 2: your scan

Run Section 5 step 1 for your own N. Record the median and the best. Compute the N at which your median scan exceeds your latency budget.

### Step 3: ground truth and the curve

Run Section 5 step 2. Add `efSearch = 5` and `nprobe = 128` to the loops and record recall and time. Where does each curve flatten?

### Step 4: the tail and the gate

Run Section 5 steps 3 and 4. Change the threshold in the gate to 0.97 and run it at `efSearch` 80, where the mean recall is 0.970 in this lesson's run: does it pass? The gate fails only when the mean is strictly below the threshold. Then run it at 0.98 and report both exit codes and the p5 of each run.

### Stretch

Make the gate fail on the *tail* as well as on the mean (for example, require p5 of per-query recall above 0.7) and find the smallest `efSearch` that passes both gates on the corpus you used. No solution is given.

### What you should have noticed

The index changed three numbers at once (recall, latency, memory) and only the first needs an exact search to measure. The mean hid a tail: 19 of 500 queries under 0.5 recall at `efSearch` 20 with a mean of 0.864. A tolerance of 0.005 in cosine moved the same index from 0.938 to 0.973. And timings on a shared machine move by a factor of two between runs, so the order of settings is trustworthy and the milliseconds are not.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Latency is fine and users say the results got worse.</b></summary>

**Situation.** After a deploy that moved the index to a smaller instance and lowered `efSearch` to save time, dashboards show lower latency and no errors. Support reports that the answers are less relevant.

**Question.** What do you check?

**Answer.** Recall against exact search, per query, on a fixed query set, for the old and the new settings. In this lesson, `efSearch` 10 to 80 moved recall@10 from 0.752 to 0.970 on one corpus while the time per query stayed under half a millisecond, so a setting can look free on a latency graph and cost a quarter of the neighbours. Pass: mean and p5 recall are at or above the gate on the new settings. Fail: either is below, so raise the setting or change the index; a latency dashboard cannot show this failure.
</details>

<details>
<summary><b>Checkpoint 2: The index was fine last month and the gate now fails with the same settings.</b></summary>

**Situation.** Nothing changed in the index code. The nightly recall gate dropped from 0.96 to 0.91.

**Question.** What are the likely causes and the first check?

**Answer.** First, whether the ground truth is stale: it was computed against the vectors of an older embedding model or an older version of the data, and the index now holds new vectors, so you are comparing two different corpora. Recompute exact ground truth on the current vectors and measure again. Second, whether the data distribution changed (a new source of text with different clusters), which the build-time structures (graph links or trained centroids) were not tuned for; for IVF that means retraining the centres. Third, whether queries changed: recall depends on the query distribution, and the gate's 500 queries may no longer look like traffic. Pass: ground truth recomputed on current data and the gate rerun, then the cause is identified from the three. Fail: you changed the threshold to make it pass without finding which of the three moved.
</details>

<details>
<summary><b>Checkpoint 3: Should this collection have an index at all?</b></summary>

**Situation.** A team wants to add HNSW to a collection of 30,000 vectors to "be ready to scale". Queries come at about 5 per second with a 100 ms budget.

**Question.** What do you measure before agreeing?

**Answer.** Time an exact scan at that size on the serving machine under realistic load: at 384 dimensions the best case in this lesson covers about 46,000 vectors in 5 ms and 918,000 in 100 ms, so 30,000 vectors is far inside the budget at 5 queries per second and an index would add a build step, a memory overhead (about 8% for `M = 16` at 384 dimensions, by the FAISS formula) and a recall below 1.0 for no gain. Re-run the measurement with growth projected (the vectors a year from now) and with the p99 of the scan, not its best. Pass: the exact scan's p99 fits the budget with margin, so keep exact and write down the N at which you will revisit. Fail: the p99 at projected N exceeds the budget, so build the index and add the recall gate in the same change.
</details>

---

## Key takeaways

- **What is recall@k?** The share of the exact top-k ids that an approximate search also returned, averaged over queries; with truth {a, b, c, d, e} and found [a, c, b, x, y] it is 3/5 = 0.6.
- **Why is exact search the baseline?** It is the only way to know what an index misses; on this machine one exact scan of 1,000,000 vectors of 384 `float32` took 108.93 ms at best and 207 ms at the median, and 50,000 took 1.86 ms at best.
- **What does an index trade?** Recall for time along a curve set by a search-time knob: HNSW went from recall@10 0.752 at `efSearch` 10 to 0.993 at 320, and IVF from 0.405 at `nprobe` 1 to 0.952 at 64, with time rising in step.
- **Why not quote the mean alone?** Because it hides a tail: at `efSearch` 20 the mean was 0.864 while 19 of 500 queries found fewer than half of their neighbours and one found none.
- **Does recall depend on k?** Yes: at `efSearch` 40 recall@1 was 0.950, recall@10 0.938 and recall@100 0.924.
- **Is a recall of 0.94 a quality loss of 6%?** Not necessarily: on this corpus the missed neighbours had a median exact rank of 12 and the mean cosine of the returned ten was 0.0054 below the exact ten; with a cosine tolerance of 0.005 the same index scored 0.973.
- **How do you stop recall from regressing silently?** A gate that loads the index, measures recall against saved exact ground truth and exits non-zero below a threshold (`efSearch` 40 failed at 0.938 against 0.95, `efSearch` 80 passed at 0.970).
- **When is exact search the right answer?** When the scan fits the latency budget (about 46,000 vectors in 5 ms here), when a selective filter leaves few candidates, and whenever you evaluate an index.

## Glossary: terms in one line

- **exact search (flat)**: scoring the query against every stored vector, so recall is 1.0 and cost grows linearly with N.
- **approximate nearest neighbour (ANN)**: an index that visits only part of the data and returns neighbours that may differ from the exact ones.
- **ground truth**: the exact top-k for a set of queries, computed once and used to score an index.
- **recall@k**: the share of the exact top-k ids that the approximate search also returned.
- **nprobe**: the number of IVF lists scanned per query; more lists, more recall, more time.
- **efSearch**: the size of the candidate list HNSW keeps while searching; larger values raise recall and time.
- **recall gate**: an automated check that fails when measured recall falls below a threshold.
- **tail**: the queries with the lowest recall, which the mean hides; reported as a low percentile or a count below a limit.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-26.

- [ANN-Benchmarks: A Benchmarking Tool for Approximate Nearest Neighbor Algorithms (Aumüller, Bernhardsson, Faithfull, 2018)](https://arxiv.org/abs/1807.05614) - how methods are compared on speed against quality.
- [ANN-Benchmarks repository](https://github.com/erikbern/ann-benchmarks) - ground truth for the top-100 neighbours and the single-CPU rule.
- [Efficient and robust approximate nearest neighbor search using Hierarchical Navigable Small World graphs (Malkov and Yashunin)](https://arxiv.org/abs/1603.09320) - the abstract's claim of logarithmic scaling.
- [The Faiss library (Douze et al., 2024)](https://arxiv.org/abs/2401.08281) and the Faiss wiki pages [Faiss indexes](https://github.com/facebookresearch/faiss/wiki/Faiss-indexes), [Guidelines to choose an index](https://github.com/facebookresearch/faiss/wiki/Guidelines-to-choose-an-index) and [Faster search](https://github.com/facebookresearch/faiss/wiki/Faster-search) - memory per vector, the `nlist` guideline, `nprobe`.
- [Qdrant search documentation](https://qdrant.tech/documentation/concepts/search/) - the `exact` and `hnsw_ef` parameters used in Lesson 12.
- Data and model: [fancyzhx/dbpedia_14](https://huggingface.co/datasets/fancyzhx/dbpedia_14) (CC BY-SA 3.0) and [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2).

---

## Next

Continue to **[14-hnsw-explained](../14-hnsw-explained/README.md)** to open the graph index that this lesson treated as a black box, and count how many nodes a search actually visits.
