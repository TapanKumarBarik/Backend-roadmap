# Metadata Filtering and Hybrid Queries

> **Difficulty**: Advanced | **Estimated Time**: 85m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Filtered and Hybrid Search:**
> **A filter changes which points are allowed to be answers, so measure recall inside the filter, per selectivity; and a hybrid query merges two different judges, so fuse them in a way whose behaviour you have measured on your own kinds of query.** Filtering after the vector search starves the result list as the filter gets narrower, filtering inside the search needs a wider search to keep recall, and a very narrow filter is better answered by exact search over the few points it allows. For hybrid, rank fusion (RRF) avoids comparing scores of different scales but cannot tell a unique keyword match from a weak one; weighted fusion can, but its answer depends on how the scores are scaled. Neither replaces a small labelled query set for each query class.

---

After this lesson you can explain the three ways a vector search can honour a filter (after, during, before) and predict when each one returns too few or the wrong results; measure recall inside a filter for post-filtering, in-graph filtering and exact pre-filtering on a real index; show with a real Qdrant server what creating a payload index before or after loading data does; write reciprocal rank fusion and weighted fusion by hand and run both on real keyword and vector rankings; show why the pool you fuse from changes a weighted-fusion answer; and read what Qdrant's server-side fusion actually computes. Everything measured here ran on this machine on 2026-12-26 on the 50,000-record corpus of Lesson 12 (384-dimension `all-MiniLM-L6-v2` vectors, 14 categories) with FAISS 1.16.1, `rank_bm25` 0.2.2 and a local Qdrant 1.21.0 server.

## 1. The question this lesson answers

A real query is rarely only "find similar text". It is "find similar text, but only in this tenant, this language, this year" and "it must match this exact product code". The first half is a filter over metadata; the second is a keyword condition that a model of meaning cannot see. If you filter the approximate result list afterwards, how many answers survive when the filter keeps 1% of the data? If you filter during the graph walk, how much wider must the walk be? When is it better not to use the index at all? And when a vector ranking and a keyword ranking disagree, how do you merge them, what does each merge rule throw away, and where does the filter go in a hybrid query?

---

## 2. Visual Mental Models

### Three places to apply a filter

```mermaid
flowchart TD
    Q["Query plus a filter"] --> P1["Post-filter: search the index for k, drop the points that fail"]
    Q --> P2["In-graph: search, skipping or not returning points that fail"]
    Q --> P3["Pre-filter: list the allowed points first, then scan them exactly"]
    P1 --> R["Fewer than k results when many fail"]
    P2 --> R2["Needs a wider search as the filter narrows"]
    P3 --> R3["Exact, but cost grows with the number of allowed points"]
```

Post-filtering is the cheapest to build and the first to fail: if the filter keeps a share `s` of the points and the nearest `k` points are a typical sample, about `k * s` of them survive. In-graph filtering (Qdrant, Weaviate and FAISS's selector all do some version of it) keeps walking until it has enough allowed points, so it returns a full list, but a narrow filter makes most of the graph unusable and the walk wanders. Pre-filtering turns the problem into an exact scan over the allowed points, which is the best answer there is whenever few points are allowed.

### Two judges and a merge

```mermaid
flowchart TD
    Q["Query text"] --> E["Embed: dense ranking"]
    Q --> T["Tokenise: BM25 keyword ranking"]
    E --> F["Fusion: RRF or a weighted sum"]
    T --> F
    F --> TOP["Final top k"]
```

The two rankings are produced by different machines with different strengths. A model of meaning handles paraphrase and loose wording and is blind to a rare identifier it has never seen as a word; BM25 matches exact tokens (and scores zero for a token that is misspelt), and it knows nothing about meaning. The fusion step is where you decide how much each judge counts.

### Where the filter goes in a hybrid query

```mermaid
flowchart TD
    Q["Hybrid query plus filter"] --> D["Dense search, filtered"]
    Q --> S["Keyword search, filtered"]
    D --> F["Fuse the two filtered lists"]
    S --> F
    F --> TOP["Top k, all of which pass the filter"]
```

Apply the filter inside each leg, before fusing. If you fuse first and filter the merged list, the filter sees only the survivors of two top-100 cuts, and a narrow filter can leave nothing, exactly as in post-filtering. Section 5, Step 5 does it inside each leg and gets every result inside the category.

---

## 3. Worked Example: Fusing Two Lists by Hand, and Why Selectivity Decides

### Two ranked lists, three merge rules

One query, two judges. The semantic list has five documents with scores bunched between 0.66 and 0.71 (cosine similarities live in a narrow band). The keyword list has four documents and one very strong exact match, `d6` at 14.2, then a tail near 2 (BM25 scores are unbounded and corpus-dependent). The scores are constructed, but of the right shape; Section 5 measures the real ones.

```python
# Two ranked lists for one query, and three ways to merge them. The scores are constructed to look like real ones:
# cosine similarities live between 0 and 1, BM25 scores are unbounded and depend on the corpus.
dense = {"d1": 0.71, "d2": 0.70, "d3": 0.69, "d4": 0.68, "d5": 0.66}          # semantic list: all close together
bm25 = {"d6": 14.2, "d3": 2.1, "d7": 1.9, "d2": 1.1}                            # keyword list: one strong exact match, then a tail
def ranks(scores): return {d: r for r, d in enumerate(sorted(scores, key=lambda d: -scores[d]), start=1)}
def rrf(lists, k):
    out = {}
    for lst in lists:
        for d, r in ranks(lst).items(): out[d] = out.get(d, 0.0) + 1.0 / (k + r)
    return out
def minmax(s):
    lo, hi = min(s.values()), max(s.values()); return {d: (x - lo) / (hi - lo) for d, x in s.items()}
def alpha(a):
    dn, bn = minmax(dense), minmax(bm25)
    return {d: a * dn.get(d, 0.0) + (1 - a) * bn.get(d, 0.0) for d in set(dn) | set(bn)}
def show(name, scores): print(f"{name:<26}", ", ".join(f"{d} {s:.4f}" for d, s in sorted(scores.items(), key=lambda kv: -kv[1])))
show("RRF k=60", rrf([dense, bm25], 60))
show("RRF k=1", rrf([dense, bm25], 1))
show("alpha 0.5, min-max", alpha(0.5))
show("alpha 0.9, min-max", alpha(0.9))
print("\nd3 is rank 3 in the dense list and rank 2 in the BM25 list; d6 is rank 1 in BM25 only; d1 is rank 1 in dense only")
print("one-list contribution of rank 1 / 2 / 3 / 10 at k=60:", [round(1 / (60 + r), 5) for r in (1, 2, 3, 10)])
print("one-list contribution of rank 1 / 2 / 3 / 10 at k=1: ", [round(1 / (1 + r), 5) for r in (1, 2, 3, 10)])
```

```text
RRF k=60                   d3 0.0320, d2 0.0318, d1 0.0164, d6 0.0164, d7 0.0159, d4 0.0156, d5 0.0154
RRF k=1                    d3 0.5833, d2 0.5333, d1 0.5000, d6 0.5000, d7 0.2500, d4 0.2000, d5 0.1667
alpha 0.5, min-max         d6 0.5000, d1 0.5000, d2 0.4000, d3 0.3382, d4 0.2000, d7 0.0305, d5 0.0000
alpha 0.9, min-max         d1 0.9000, d2 0.7200, d3 0.5476, d4 0.3600, d6 0.1000, d7 0.0061, d5 0.0000

d3 is rank 3 in the dense list and rank 2 in the BM25 list; d6 is rank 1 in BM25 only; d1 is rank 1 in dense only
one-list contribution of rank 1 / 2 / 3 / 10 at k=60: [0.01639, 0.01613, 0.01587, 0.01429]
one-list contribution of rank 1 / 2 / 3 / 10 at k=1:  [0.5, 0.33333, 0.25, 0.09091]
```

Read it line by line. Reciprocal rank fusion (RRF) gives each document `1/(k + rank)` from every list it appears in. With `k = 60` a document at rank 1 scores 0.01639 and one at rank 3 scores 0.01587: the whole spread between first and third place of a single list is 0.0005, so what decides the final order is mostly **how many lists a document is in**: `d3` is in both (ranks 3 and 2) and wins at 0.0320, `d2` also is (0.0318), while `d1` (dense rank 1 only) and `d6` (keyword rank 1 only) tie at 0.0164. With `k = 1` the first ranks matter more (0.5, 0.333, 0.25) but the order of the top four is the same here. Notice what RRF cannot see: the keyword leg's 14.2 against 2.1 is a very strong signal that `d6` is the exact match, and RRF throws that margin away: `d6` ties with a document whose dense score is only 0.01 above the next one.

Weighted fusion keeps the margins, and that is both its strength and its danger. After min-max scaling to 0 to 1, `alpha = 0.5` puts `d6` and `d1` at the top, tied at 0.5, and `alpha = 0.9` puts `d1` first and `d6` fifth at 0.1: scaling stretches the dense list's tiny differences (0.66 to 0.71) to the same 0 to 1 range as the keyword list's huge ones, so the dense side outvotes. Section 5, Step 4 measures how strong that effect is on real data.

### Why selectivity decides the filter strategy

Suppose a filter keeps a share `s` of the points. A post-filter that fetches `k = 10` results keeps about `10 * s` of them on average if the filter is unrelated to the query: 5 at `s = 50%`, 1 at `s = 10%`, 0.1 at `s = 1%`. To end with 10 you would have to fetch about `10 / s`: 20, 100, 1,000. An exact pre-filter scans `s * N` vectors: 25,000 at `s = 50%` of 50,000 points, 500 at 1%, 50 at 0.1%. Those two costs cross: past some share, scanning the allowed points exactly is cheaper than fetching enough from an approximate index, and below that share it is also exact, so there is no recall to lose. A query planner needs only the share (an estimate of how many points pass) to choose, and the rest of this lesson measures where the lines fall on a real index.

---

## 4. Runnable Python Example: Filter Strategies on 3,000 Constructed Points

The Run button can run this: standard library only, about a second. Ten clusters of 300 points each, 16 dimensions, a numeric attribute that is a random number unrelated to the vector. For each filter it reports how many results a post-filter returns and its recall against exact search inside the filter, with and without fetching ten times more before filtering.

```python
# Filter strategies on 3,000 constructed points, standard library only.
import random
random.seed(16)
DIM, N, NQ, K = 16, 3000, 40, 10
centres = [[random.gauss(0, 1) for _ in range(DIM)] for _ in range(10)]
pts = []
for i in range(N):
    c = i % 10
    pts.append(([x + random.gauss(0, 0.7) for x in centres[c]], c, random.random()))   # vector, cluster, a random number unrelated to the vector
def dist(a, b): return sum((x - y) ** 2 for x, y in zip(a, b))
queries = [(([x + random.gauss(0, 0.7) for x in centres[q % 10]]), q % 10) for q in range(NQ)]
def run(name, allowed):
    got_post = rec_post = rec_x10 = got_x10 = 0
    for q, qc in queries:
        order = sorted(range(N), key=lambda i: dist(q, pts[i][0]))
        truth = [i for i in order if allowed(i, qc)][:K]
        if not truth: continue
        post = [i for i in order[:K] if allowed(i, qc)]
        x10 = [i for i in order[:10 * K] if allowed(i, qc)][:K]
        got_post += len(post); got_x10 += len(x10)
        rec_post += len(set(post) & set(truth)) / len(truth); rec_x10 += len(set(x10) & set(truth)) / len(truth)
    share = sum(allowed(i, 0) for i in range(N)) / N
    print(f"{name:<44} allowed {share:>5.1%} | post-filter: {got_post / NQ:>4.1f} results, recall {rec_post / NQ:.2f} | fetch 10x: {got_x10 / NQ:>4.1f} results, recall {rec_x10 / NQ:.2f}")
run("same cluster as the query (correlated)", lambda i, qc: pts[i][1] == qc)
run("a different cluster (anti-correlated)", lambda i, qc: pts[i][1] == (qc + 5) % 10)
for share in (0.5, 0.1, 0.01):
    run(f"random attribute below {share}", lambda i, qc, s=share: pts[i][2] < s)
```

Output from a run on 2026-12-26:

```text
same cluster as the query (correlated)       allowed 10.0% | post-filter:  9.8 results, recall 0.98 | fetch 10x: 10.0 results, recall 1.00
a different cluster (anti-correlated)        allowed 10.0% | post-filter:  0.0 results, recall 0.00 | fetch 10x:  0.1 results, recall 0.01
random attribute below 0.5                   allowed 50.6% | post-filter:  4.7 results, recall 0.47 | fetch 10x: 10.0 results, recall 1.00
random attribute below 0.1                   allowed 10.5% | post-filter:  1.1 results, recall 0.11 | fetch 10x:  9.3 results, recall 0.93
random attribute below 0.01                  allowed  1.2% | post-filter:  0.1 results, recall 0.01 | fetch 10x:  1.1 results, recall 0.11

real	0m1.143s
user	0m0.015s
sys	0m0.015s
```

Three behaviours to read off the rows, all of which return in the real measurements below. When the filter is **correlated** with the query (the same cluster as the query), 10% of the points are allowed but the nearest 10 are almost all inside the cluster, so a plain post-filter loses nothing (9.8 results, recall 0.98). When the filter is **anti-correlated** (a different cluster), the nearest hundred points are all in the query's own cluster, so even fetching ten times more returns 0.1 results out of 10: widening a post-filter does not help when the nearest points all fail. When it is **unrelated** (the random attribute), the share does the work: 4.7 results at 50%, 1.1 at 10% and 0.1 at 1%, and the ten-times fetch recovers 10.0 and 9.3 results at 50% and 10% but only 1.1 at 1%. The filter's relationship to the query, not just its selectivity, decides what a post-filter returns.

---

## 5. Practical CLI Workflows: Measure Filters and Fusion on the Real Corpus

Everything needs the matrices of Lesson 12 (`D.npy`, `Q.npy`, `corpus.json`, `hq.json` and the query embeddings), `numpy`, `faiss-cpu` 1.16.1, `rank_bm25` 0.2.2 and, for Steps 3 and 5, the Qdrant 1.21.0 binary of Lesson 12 and `qdrant-client` 1.21.0. The index in Steps 1 and 2 is the HNSW with `M = 16`, `efConstruction = 100` that Lesson 13 built and saved.

### Step 1: three strategies on a real index

For each filter the script computes the exact answer inside the filter (the truth), then measures recall@10 against it for a plain post-filter (fetch 10, drop failures), a post-filter that fetches 100 first, in-graph filtering through a FAISS `IDSelector`, and exact pre-filtering. `efSearch` is 40 throughout; 200 queries per row. "short" counts the queries that returned fewer results than the filter allowed.

```python
import numpy as np, faiss, json, time, importlib.metadata as md
print("faiss-cpu", md.version("faiss-cpu"))
D = np.load("D.npy"); Q = np.load("Q.npy"); N = len(D)
corpus = json.load(open("corpus.json")); cat = np.array([d[2] for d in corpus["docs"]]); qcat = np.array([d[2] for d in corpus["queries"]])
words = np.array([len(d[1].split()) for d in corpus["docs"]])
rng = np.random.default_rng(16)
tag = rng.random(N)                                   # a synthetic attribute: uniform in [0, 1), independent of the text
faiss.omp_set_num_threads(4)
hn = faiss.read_index("hnsw13.faiss"); hn.hnsw.efSearch = 40
faiss.omp_set_num_threads(1)
def exact_filtered(q, allowed, k=10):
    idx = np.flatnonzero(allowed); s = D[idx] @ q
    return idx[np.argsort(-s)[:k]]
def run(name, allowed_for_query, k=10, nq=200):
    rows = {"post": [], "post x10": [], "in-graph": [], "pre-filter exact": []}; short = {"post": 0, "post x10": 0, "in-graph": 0}
    sel_shares = []
    for qi in range(nq):
        q = Q[qi]; allowed = allowed_for_query(qi); sel_shares.append(allowed.mean())
        truth = set(exact_filtered(q, allowed, k).tolist())
        if not truth: continue
        # post-filter: fetch k, drop what fails
        _, I = hn.search(q[None], k); got = [j for j in I[0] if allowed[j]]; rows["post"].append(len(set(got) & truth) / len(truth)); short["post"] += len(got) < min(k, len(truth))
        # post-filter with 10x over-fetch
        _, I = hn.search(q[None], 10 * k); got = [j for j in I[0] if allowed[j]][:k]; rows["post x10"].append(len(set(got) & truth) / len(truth)); short["post x10"] += len(got) < min(k, len(truth))
        # in-graph: skip nodes that fail the filter during traversal (FAISS IDSelector)
        sel = faiss.IDSelectorBatch(np.flatnonzero(allowed).astype("int64"))
        params = faiss.SearchParametersHNSW(); params.sel = sel; params.efSearch = 40
        _, I = hn.search(q[None], k, params=params); got = [j for j in I[0] if j >= 0]; rows["in-graph"].append(len(set(got) & truth) / len(truth)); short["in-graph"] += len(got) < min(k, len(truth))
        rows["pre-filter exact"].append(1.0)
    n = len(rows["post"])
    print(f"{name:<46} share allowed {np.mean(sel_shares):>7.2%} | " + " | ".join(f"{k} {np.mean(v):.3f}" + (f" (short {short[k]})" if k in short else "") for k, v in rows.items()))
print(f"{'filter':<46} {'':<20}   recall@10 against exact search inside the filter")
run("same category as the query (correlated)", lambda qi: cat == qcat[qi])
other = {c: i for i, c in enumerate(sorted(set(cat)))}
run("a different category (anti-correlated)", lambda qi: cat == sorted(set(cat))[(other[qcat[qi]] + 5) % 14])
for share in (0.5, 0.1, 0.01, 0.001):
    run(f"synthetic random attribute, {share:.1%}", lambda qi, s=share: tag < s)
run("words >= 100 (a real numeric attribute)", lambda qi: words >= 100)
```

```text
faiss-cpu 1.16.1
filter                                                                recall@10 against exact search inside the filter
same category as the query (correlated)        share allowed   7.14% | post 0.831 (short 99) | post x10 0.932 (short 4) | in-graph 0.932 (short 1) | pre-filter exact 1.000
a different category (anti-correlated)         share allowed   7.16% | post 0.013 (short 200) | post x10 0.072 (short 194) | in-graph 0.171 (short 123) | pre-filter exact 1.000
synthetic random attribute, 50.0%              share allowed  49.76% | post 0.482 (short 200) | post x10 0.915 (short 0) | in-graph 0.915 (short 0) | pre-filter exact 1.000
synthetic random attribute, 10.0%              share allowed   9.84% | post 0.099 (short 200) | post x10 0.757 (short 86) | in-graph 0.771 (short 0) | pre-filter exact 1.000
synthetic random attribute, 1.0%               share allowed   0.99% | post 0.014 (short 200) | post x10 0.093 (short 200) | in-graph 0.372 (short 150) | pre-filter exact 1.000
synthetic random attribute, 0.1%               share allowed   0.11% | post 0.002 (short 200) | post x10 0.010 (short 200) | in-graph 0.073 (short 200) | pre-filter exact 1.000
words >= 100 (a real numeric attribute)        share allowed   0.16% | post 0.001 (short 200) | post x10 0.011 (short 200) | in-graph 0.088 (short 200) | pre-filter exact 1.000
```

The pattern matches the toy. A filter that matches the query's own category (7.1% of the points) is the friendly case: post-filtering gets 0.831 recall with 99 of 200 queries returning fewer than 10 results, and both the ten-times fetch and in-graph filtering reach 0.932. A **different** category (also 7.2%) is the hostile case: post-filtering 0.013, the ten-times fetch 0.072, in-graph 0.171, because the nearest points to a query in one topic are almost never in another topic. For a filter unrelated to the text the share decides: at 50% post-filtering gives 0.482 (all 200 queries were short) and both better strategies give 0.915; at 10% the ten-times fetch gives 0.757 and the in-graph search 0.771; at 1% they give 0.093 and 0.372; at 0.1% and for `words >= 100`, which keeps 0.16% (80 records), every approximate strategy is near zero (0.073 and 0.088 at best), while exact pre-filtering is 1.000 by construction. The last rows are the point: for narrow filters the index is the wrong tool.

### Step 2: how wide must the in-graph search be, and what does exact cost?

The in-graph numbers above used `efSearch` 40. Two more measurements: the same in-graph search at larger `efSearch`, and the time of the exact alternative, which gathers the allowed vectors and scores them with one matrix product.

```python
import numpy as np, faiss, time, statistics
D = np.load("D.npy"); Q = np.load("Q.npy"); N = len(D)
rng = np.random.default_rng(16); tag = rng.random(N)
faiss.omp_set_num_threads(1)
hn = faiss.read_index("hnsw13.faiss")
def exact_filtered(q, idx, k=10): return idx[np.argsort(-(D[idx] @ q))[:k]]
print("in-graph filtering: recall@10 against exact search inside the filter, by efSearch (random attribute, 200 queries)")
print(f"{'share allowed':>14} " + " ".join(f"ef={e:<5}" for e in (40, 160, 640, 2560)))
for share in (0.5, 0.1, 0.01):
    allowed = np.flatnonzero(tag < share); sel = faiss.IDSelectorBatch(allowed.astype("int64")); row = []
    for ef in (40, 160, 640, 2560):
        r = []
        for qi in range(200):
            truth = set(exact_filtered(Q[qi], allowed).tolist())
            p = faiss.SearchParametersHNSW(); p.sel = sel; p.efSearch = ef
            _, I = hn.search(Q[qi][None], 10, params=p); r.append(len(set(I[0]) & truth) / 10)
        row.append(np.mean(r))
    print(f"{share:>14.0%} " + " ".join(f"{x:<8.3f}" for x in row), flush=True)
print("\npre-filter exact scan (gather the allowed vectors, one matrix product): best of 30 runs, this machine, one thread")
for share in (0.5, 0.1, 0.01, 0.001):
    allowed = np.flatnonzero(tag < share); q = Q[0]; best = 1e9
    for _ in range(30):
        t = time.perf_counter(); exact_filtered(q, allowed); best = min(best, time.perf_counter() - t)
    print(f"  share {share:>6.1%}: {len(allowed):>6} vectors, {best * 1000:.3f} ms")
```

```text
in-graph filtering: recall@10 against exact search inside the filter, by efSearch (random attribute, 200 queries)
 share allowed ef=40    ef=160   ef=640   ef=2560 
           50% 0.915    0.981    0.996    0.999   
           10% 0.771    0.949    0.991    1.000   
            1% 0.372    0.695    0.936    0.995   

pre-filter exact scan (gather the allowed vectors, one matrix product): best of 30 runs, this machine, one thread
  share  50.0%:  24880 vectors, 40.571 ms
  share  10.0%:   4922 vectors, 7.333 ms
  share   1.0%:    494 vectors, 0.088 ms
  share   0.1%:     57 vectors, 0.017 ms
```

Widening works, at a price. At a 10% filter, recall goes 0.771, 0.949, 0.991, 1.000 as `efSearch` goes 40, 160, 640, 2560; at 1% it goes 0.372, 0.695, 0.936, 0.995. A narrower filter needs a roughly proportionally wider search for the same recall, and I did not time those searches, so I do not claim a cost ratio. The exact side: the 57 allowed vectors of a 0.1% filter score in 0.017 ms, 494 vectors (1%) in 0.088 ms, and 4,922 vectors (10%) in 7.3 ms. For comparison, a full unfiltered exact scan of all 50,000 vectors took 6.9 ms on one thread in Lesson 13, so the 10% figure of 7.3 ms is no better than scanning everything (the gather, which copies the selected rows, dominates: at 50% it was 40.6 ms, about six times the full scan). These timings are best of 30 runs on a machine other jobs share and the jump from 7.3 ms to 0.088 ms is steeper than the vector counts alone explain, which I did not investigate. What they support is the shape: exact search over the allowed points is nearly free below a few hundred points, and loses its advantage somewhere around a tenth of the corpus.

### Step 3: a real server, with and without a payload index

The same filter experiment on Qdrant 1.21.0: three collections with the same vectors and HNSW settings, differing only in when the payload index on `category` is created: before loading (`f16_index_first`), after the data is indexed (`f16_index_after`), or never (`f16_no_index`). Filters are the categories `Plant` (3,558 points) and `Film`; recall is against Qdrant's own exact search under the same filter.

```python
import json, time, urllib.request, numpy as np, statistics
H = "http://127.0.0.1:16333"
def req(method, path, body=None):
    r = urllib.request.Request(H + path, json.dumps(body).encode() if body is not None else None, {"Content-Type": "application/json"}, method=method)
    return json.load(urllib.request.urlopen(r))
D = np.load("D.npy"); Q = np.load("Q.npy"); docs = json.load(open("corpus.json"))["docs"]
def make(name, index_first, index_after):
    try: req("DELETE", f"/collections/{name}")
    except Exception: pass
    req("PUT", f"/collections/{name}", {"vectors": {"size": 384, "distance": "Cosine"}, "hnsw_config": {"m": 16, "ef_construct": 100, "full_scan_threshold": 10}, "optimizers_config": {"indexing_threshold": 1000}})
    if index_first: req("PUT", f"/collections/{name}/index?wait=true", {"field_name": "category", "field_schema": "keyword"})
    for s in range(0, len(D), 1000):
        pts = [{"id": i, "vector": D[i].tolist(), "payload": {"category": docs[i][2]}} for i in range(s, min(s + 1000, len(D)))]
        req("PUT", f"/collections/{name}/points?wait=true", {"points": pts})
    t = time.time()
    while True:
        info = req("GET", f"/collections/{name}")["result"]
        if info["indexed_vectors_count"] == info["points_count"] and info["status"] == "green": break
        time.sleep(1)
        if time.time() - t > 600: break
    if index_after: req("PUT", f"/collections/{name}/index?wait=true", {"field_name": "category", "field_schema": "keyword"}); time.sleep(5)
    return name
def measure(name, cat_value, n=100, **params):
    ids, times = [], []
    flt = {"must": [{"key": "category", "match": {"value": cat_value}}]}
    for q in Q[:n]:
        r = req("POST", f"/collections/{name}/points/query", {"query": q.tolist(), "limit": 10, "filter": flt, "params": params})
        ids.append([p["id"] for p in r["result"]["points"]]); times.append(r["time"] * 1000)
    return ids, statistics.median(times)
rec = lambda a, b: np.mean([len(set(x) & set(y)) / 10 for x, y in zip(a, b)])
print(f"{'collection':<34} {'filter':<22} {'recall@10':>9} {'median server ms':>17}")
for name, first, after in (("f16_index_first", True, False), ("f16_index_after", False, True), ("f16_no_index", False, False)):
    t = time.time(); make(name, first, after); print(f"-- {name}: built and indexed in {time.time() - t:.0f} s", flush=True)
    for value in ("Plant", "Film"):
        gt, tg = measure(name, value, exact=True)
        for ef in (16, 64):
            r, t_ = measure(name, value, hnsw_ef=ef)
            print(f"{name:<34} {value + ' hnsw_ef=' + str(ef):<22} {rec(r, gt):>9.3f} {t_:>17.2f}   (exact: {tg:.2f} ms)", flush=True)
```

The first run used the default collection settings and every cell was 1.000:

```text
collection                         filter                 recall@10  median server ms
-- f16_index_first: built and indexed in 44 s
f16_index_first                    Plant hnsw_ef=16           1.000              2.20   (exact: 2.84 ms)
f16_index_first                    Plant hnsw_ef=64           1.000              3.08   (exact: 2.84 ms)
f16_index_first                    Film hnsw_ef=16            1.000              2.58   (exact: 3.44 ms)
f16_index_first                    Film hnsw_ef=64            1.000              3.92   (exact: 3.44 ms)
-- f16_index_after: built and indexed in 45 s
f16_index_after                    Plant hnsw_ef=16           1.000              3.95   (exact: 4.27 ms)
f16_index_after                    Plant hnsw_ef=64           1.000              2.97   (exact: 4.27 ms)
f16_index_after                    Film hnsw_ef=16            1.000              3.09   (exact: 2.95 ms)
f16_index_after                    Film hnsw_ef=64            1.000              3.02   (exact: 2.95 ms)
-- f16_no_index: built and indexed in 54 s
f16_no_index                       Plant hnsw_ef=16           1.000             26.48   (exact: 28.60 ms)
f16_no_index                       Plant hnsw_ef=64           1.000             23.02   (exact: 28.60 ms)
f16_no_index                       Film hnsw_ef=16            1.000             17.38   (exact: 17.77 ms)
f16_no_index                       Film hnsw_ef=64            1.000             18.17   (exact: 17.77 ms)
```

That is not a sign that filtering is free. The most likely reason is the default `full_scan_threshold` (10,000 kB): 3,558 vectors of 384 floats are 5.5 MB, under it, so the planner would have preferred a full scan to graph traversal, and these queries were exact. The second run below tests that explanation. To look at the graph, I set `full_scan_threshold` to 10 kB (the minimum the server accepts: it rejected 1 with "must be 10 or larger") in the script above and ran it again:

```text
collection                         filter                 recall@10  median server ms
-- f16_index_first: built and indexed in 36 s
f16_index_first                    Plant hnsw_ef=16           0.900              1.58   (exact: 2.18 ms)
f16_index_first                    Plant hnsw_ef=64           0.993              2.17   (exact: 2.18 ms)
f16_index_first                    Film hnsw_ef=16            0.939              1.93   (exact: 1.94 ms)
f16_index_first                    Film hnsw_ef=64            0.998              3.61   (exact: 1.94 ms)
-- f16_index_after: built and indexed in 42 s
f16_index_after                    Plant hnsw_ef=16           0.831              3.14   (exact: 2.95 ms)
f16_index_after                    Plant hnsw_ef=64           0.968              4.42   (exact: 2.95 ms)
f16_index_after                    Film hnsw_ef=16            0.865              1.61   (exact: 1.05 ms)
f16_index_after                    Film hnsw_ef=64            0.988              2.48   (exact: 1.05 ms)
-- f16_no_index: built and indexed in 32 s
f16_no_index                       Plant hnsw_ef=16           0.837             14.74   (exact: 12.02 ms)
f16_no_index                       Plant hnsw_ef=64           0.973             15.96   (exact: 12.02 ms)
f16_no_index                       Film hnsw_ef=16            0.870             15.81   (exact: 14.06 ms)
f16_no_index                       Film hnsw_ef=64            0.987             15.68   (exact: 14.06 ms)
```

Now the graph is in use. With the payload index created **before** the data was loaded, recall at `hnsw_ef` 16 was 0.900 for `Plant` and 0.939 for `Film`, and 0.993 and 0.998 at `hnsw_ef` 64. With the index created **after** the data it was 0.831 and 0.865 at 16, and 0.968 and 0.988 at 64: the same server and data, a few points lower. With **no** payload index it was 0.837 and 0.870 at 16, and 0.973 and 0.987 at 64, but with a median server time of 15 to 16 ms against 1.6 to 4.4 ms for the indexed collections, because every candidate's payload has to be read to test the condition. The Qdrant documentation says to create payload indexes before uploading data so the graph can be built with extra links for the indexed values (the filterable HNSW design), and the ordering of the first two collections is consistent with that. It is one run of 100 queries on a busy machine with no repeat, so treat the 0.03 to 0.07 differences as suggestive, not as a measurement of the size of the effect. The server times in both runs are medians of the server's own reported time, from a shared machine.

### Step 4: hybrid on real keyword and vector rankings

Three sets of 300 queries from Lesson 12, each with exactly one right answer: a **rare word** (a word that appears in no other record), **typos** (the title with a letter deleted from every long word) and the **clean title**. The script also reports the top score each side gives, so the scales are measured, and a fourth test on whole-record queries with a weak proxy for relevance (the share of the top 10 in the query record's own category).

```python
import json, re, numpy as np, time, importlib.metadata as md
from rank_bm25 import BM25Okapi
print("rank_bm25", md.version("rank_bm25"), "numpy", np.__version__)
corpus = json.load(open("corpus.json")); docs = corpus["docs"]; D = np.load("D.npy"); hq = json.load(open("hq.json")); Q = np.load("Q.npy")
tok = lambda s: re.findall(r"[a-z0-9]+", s.lower())
bm = BM25Okapi([tok(f"{a} {b}") for a, b, _ in docs])
cat = [d[2] for d in docs]
def norm(x):
    lo, hi = x.min(), x.max()
    return (x - lo) / (hi - lo) if hi > lo else np.zeros_like(x)
def bm_top(b, pool=100, keep_zeros=False):
    order = np.argsort(-b)[:pool]
    return order if keep_zeros else order[b[order] > 0]            # a document with BM25 score 0 shares no word with the query: it is not a result
def alpha_fuse(v, b, alpha, pool=100):
    cand = np.array(sorted(set(np.argsort(-v)[:pool]) | set(bm_top(b, pool))))
    return cand[np.argsort(-(alpha * norm(v[cand]) + (1 - alpha) * norm(b[cand])))]
def rrf(v, b, k=60, pool=100, keep_zeros=False):
    score = {}
    for lst in (np.argsort(-v)[:pool], bm_top(b, pool, keep_zeros)):
        for rank, d in enumerate(lst, start=1): score[d] = score.get(d, 0.0) + 1.0 / (k + rank)
    return np.array(sorted(score, key=lambda d: -score[d]))
methods = {"dense only": lambda v, b: np.argsort(-v)[:100], "BM25 only": lambda v, b: bm_top(b),
           "alpha 0.5": lambda v, b: alpha_fuse(v, b, 0.5), "alpha 0.75": lambda v, b: alpha_fuse(v, b, 0.75),
           "RRF k=1": lambda v, b: rrf(v, b, 1), "RRF k=60": lambda v, b: rrf(v, b, 60), "RRF k=600": lambda v, b: rrf(v, b, 600),
           "RRF k=60, zeros kept": lambda v, b: rrf(v, b, 60, keep_zeros=True)}
T = np.load("title_emb.npy"); sel = json.load(open("title_sel.json"))
sets = {"rare word": (hq["rare"], np.load("hq_rare.npy")), "typos": (hq["typos"], np.load("hq_typos.npy")), "clean title": ([(i, docs[i][0]) for i in sel], T)}
print(f"{'query set':<12} {'method':<21} {'target at rank 1':>17} {'target in top 10':>17}")
scales = {}
for name, (qs, E) in sets.items():
    hit1 = {m: 0 for m in methods}; hit10 = {m: 0 for m in methods}; vmax, bmax = [], []
    for (i, text), e in zip(qs, E):
        v = D @ e; b = bm.get_scores(tok(text)); vmax.append(v.max()); bmax.append(b.max())
        for m, f in methods.items():
            r = f(v, b); hit1[m] += int(len(r) > 0 and r[0] == i); hit10[m] += int(i in r[:10])
    scales[name] = (min(vmax), float(np.median(vmax)), max(vmax), min(bmax), float(np.median(bmax)), max(bmax))
    for m in methods: print(f"{name:<12} {m:<21} {hit1[m] / len(qs):>17.3f} {hit10[m] / len(qs):>17.3f}", flush=True)
print("\ntop-1 score scales per query set (min / median / max over queries): cosine, then BM25")
for n, s in scales.items(): print(f"  {n:<12} cosine {s[0]:.3f} / {s[1]:.3f} / {s[2]:.3f}    BM25 {s[3]:.1f} / {s[4]:.1f} / {s[5]:.1f}")
# whole-passage queries: relevance = same category as the query record (a weak proxy, stated as such)
print("\nwhole-record queries (60 test records as the query text), precision@10 = share of the top 10 in the query's own category")
prec = {m: [] for m in methods}
for qi in range(60):
    t, c, qc = corpus["queries"][qi]
    v = D @ Q[qi]; b = bm.get_scores(tok(f"{t} {c}"))
    for m, f in methods.items(): prec[m].append(np.mean([cat[d] == qc for d in f(v, b)[:10]]))
for m in methods: print(f"  {m:<21} {np.mean(prec[m]):.3f}")
```

```text
rank_bm25 0.2.2 numpy 2.5.5
query set    method                 target at rank 1  target in top 10
rare word    dense only                        0.040             0.103
rare word    BM25 only                         1.000             1.000
rare word    alpha 0.5                         0.650             1.000
rare word    alpha 0.75                        0.073             0.190
rare word    RRF k=1                           0.237             1.000
rare word    RRF k=60                          0.237             1.000
rare word    RRF k=600                         0.237             1.000
rare word    RRF k=60, zeros kept              0.233             1.000
typos        dense only                        0.223             0.400
typos        BM25 only                         0.067             0.140
typos        alpha 0.5                         0.257             0.457
typos        alpha 0.75                        0.257             0.450
typos        RRF k=1                           0.220             0.430
typos        RRF k=60                          0.240             0.443
typos        RRF k=600                         0.240             0.437
typos        RRF k=60, zeros kept              0.227             0.423
clean title  dense only                        0.983             1.000
clean title  BM25 only                         0.980             1.000
clean title  alpha 0.5                         0.997             1.000
clean title  alpha 0.75                        1.000             1.000
clean title  RRF k=1                           0.990             1.000
clean title  RRF k=60                          0.990             1.000
clean title  RRF k=600                         0.990             1.000
clean title  RRF k=60, zeros kept              0.990             1.000

top-1 score scales per query set (min / median / max over queries): cosine, then BM25
  rare word    cosine 0.283 / 0.487 / 0.706    BM25 4.8 / 9.6 / 17.4
  typos        cosine 0.300 / 0.472 / 0.763    BM25 0.0 / 5.5 / 43.8
  clean title  cosine 0.491 / 0.740 / 0.919    BM25 12.1 / 28.9 / 78.2

whole-record queries (60 test records as the query text), precision@10 = share of the top 10 in the query's own category
  dense only            0.840
  BM25 only             0.828
  alpha 0.5             0.863
  alpha 0.75            0.865
  RRF k=1               0.848
  RRF k=60              0.870
  RRF k=600             0.873
  RRF k=60, zeros kept  0.870
```

Several findings, in order. **The scales are different, as the old lesson said, but not as it said.** The top cosine score was 0.28 to 0.76 for rare-word and typo queries and 0.49 to 0.92 for clean titles; the top BM25 score ranged 4.8 to 17.4 (rare word), 0.0 to 43.8 (typos, where a misspelt query can score exactly zero) and 12.1 to 78.2 (clean titles). The variation inside the keyword scale is as large as the gap between the scales, which is why a fixed weight on raw scores cannot work.

**Pure keyword search wins rare words** (1.000) and pure vector search nearly never finds them (0.040 at rank 1); **typos reverse it** (dense 0.223, BM25 0.067); on **clean titles** both are at least 0.980 and every fusion is 0.990 or better. So hybrid is for the mixture.

**RRF gets the rare word into the top 10 every time (1.000) but puts it first only 23.7% of the time**, at every `k` I tried (1, 60 and 600). The reason is in Section 3: for a rare word only the keyword leg knows the answer, so the target scores `1/(k + 1)` from one list, exactly what the dense list's top document scores from the other, and the tie is broken by position. RRF has no way to know that a BM25 score of 14 is a unique match. The number measures this implementation's tie rule (dense list first), and a different tie rule would give a different number: the local Qdrant gave 0.613 on the same queries in Step 5. **Weighted fusion with `alpha` 0.5 did better on that class** (0.650 at rank 1 and 1.000 in the top 10) but fell apart at `alpha` 0.75 (0.073 and 0.190), for the min-max reason in Section 3. On typos nothing helps much (0.220 to 0.257 at rank 1; 0.457 at best in the top 10), because a typo defeats the keyword leg and weakens the vector leg. On whole-record queries all methods are within 0.05 of each other (0.828 for BM25 only to 0.873 for RRF with `k` 600, a spread of 0.045), which with 60 queries and a proxy metric is not a ranking of the methods.

**The pool you fuse from changes a weighted result.** The first run of this script kept BM25's top 100 including documents that scored exactly zero (they share no word with the query, so they are not results at all, but `argsort` returns something). That changes `alpha 0.5` on rare words from 0.650 to 1.000:

```text
rare word    dense only              0.040             0.103
rare word    BM25 only               1.000             1.000
rare word    alpha 0.5               1.000             1.000
rare word    alpha 0.75              0.320             0.563
rare word    RRF k=1                 0.237             1.000
rare word    RRF k=60                0.233             1.000
rare word    RRF k=600               0.233             1.000
```

Why: min-max scaling uses the smallest and largest score in the candidate pool, and the zero-score padding added unrelated documents with very low cosine scores, which stretched the dense side's range and changed every other document's scaled value. The same method, the same queries and a different pool give different answers, so the number of candidates and which ones is part of the algorithm. The version in this step excludes zero-score documents (`bm_top`); the version Lesson 12 printed did not, and its figures (rare word 1.000 at `alpha` 0.5 and 0.320 at 0.75) are for the padded pool.

### Step 5: server-side hybrid, and what its fusion computes

Qdrant can hold a dense vector and a sparse vector on one point and fuse two sub-queries on the server. The script stores each document's BM25 weights as a sparse vector (so the sparse dot product equals the BM25 score), fuses with `Fusion.RRF`, and compares the server's fused scores with RRF computed here from the same two ranked lists.

```python
import json, re, math, time, numpy as np, importlib.metadata as md
from rank_bm25 import BM25Okapi
from qdrant_client import QdrantClient, models
print("qdrant-client", md.version("qdrant-client"))
c = QdrantClient(url="http://127.0.0.1:16333", prefer_grpc=False, timeout=300)
corpus = json.load(open("corpus.json")); docs = corpus["docs"]; D = np.load("D.npy"); hq = json.load(open("hq.json"))
tok = lambda s: re.findall(r"[a-z0-9]+", s.lower())
bm = BM25Okapi([tok(f"{a} {b}") for a, b, _ in docs])
vocab = {w: i for i, w in enumerate(bm.idf)}
def doc_sparse(i):
    dl = bm.doc_len[i]; idx, val = [], []
    for w, tf in bm.doc_freqs[i].items():
        idx.append(vocab[w]); val.append(bm.idf[w] * tf * (bm.k1 + 1) / (tf + bm.k1 * (1 - bm.b + bm.b * dl / bm.avgdl)))
    return models.SparseVector(indices=idx, values=val)           # the BM25 weight of each word of the document
def query_sparse(text):
    ws = sorted({w for w in tok(text) if w in vocab}); return models.SparseVector(indices=[vocab[w] for w in ws], values=[1.0] * len(ws))
name = "h16"
if c.collection_exists(name): c.delete_collection(name)
c.create_collection(name, vectors_config={"dense": models.VectorParams(size=384, distance=models.Distance.COSINE)},
                    sparse_vectors_config={"bm25": models.SparseVectorParams()}, hnsw_config=models.HnswConfigDiff(m=16, ef_construct=100),
                    optimizers_config=models.OptimizersConfigDiff(indexing_threshold=1000))
c.create_payload_index(name, "category", models.PayloadSchemaType.KEYWORD)
t = time.time()
for s in range(0, len(D), 500):
    c.upsert(name, points=[models.PointStruct(id=i, vector={"dense": D[i].tolist(), "bm25": doc_sparse(i)}, payload={"category": docs[i][2]}) for i in range(s, min(s + 500, len(D)))], wait=True)
print(f"uploaded in {time.time() - t:.0f} s")
while True:
    info = c.get_collection(name)
    if info.indexed_vectors_count >= info.points_count and str(info.status).lower().endswith("green"): break
    time.sleep(1)
print("status", info.status, "points", info.points_count)
E = np.load("hq_rare.npy"); rare = hq["rare"]
# 1. does the sparse vector reproduce rank_bm25?
agree = 0
for (i, text), e in list(zip(rare, E))[:50]:
    r = c.query_points(name, query=query_sparse(text), using="bm25", limit=10).points
    b = bm.get_scores(tok(text)); agree += int(r[0].id == i and abs(r[0].score - b[i]) < 1e-3)
print(f"sparse BM25 in Qdrant: top hit is the target with the same score as rank_bm25 for {agree} of 50 rare-word queries")
# 2. server-side RRF against RRF computed here from the two ranked lists
def mine(lists, k):
    sc = {}
    for lst in lists:
        for rank, d in enumerate(lst, start=1): sc[d] = sc.get(d, 0.0) + 1.0 / (k + rank)
    return sorted(sc.items(), key=lambda kv: -kv[1])
(i, text), e = rare[3], E[3]
dense_ids = [p.id for p in c.query_points(name, query=e.tolist(), using="dense", limit=100).points]
sparse_ids = [p.id for p in c.query_points(name, query=query_sparse(text), using="bm25", limit=100).points]
res = c.query_points(name, prefetch=[models.Prefetch(query=e.tolist(), using="dense", limit=100), models.Prefetch(query=query_sparse(text), using="bm25", limit=100)],
                     query=models.FusionQuery(fusion=models.Fusion.RRF), limit=5, with_payload=False).points
print(f"\nquery {text!r}: dense list length {len(dense_ids)}, sparse list length {len(sparse_ids)}")
print("server RRF, top 5 (id, score):", [(p.id, round(p.score, 4)) for p in res])
for k in (2, 60):
    print(f"RRF computed here with k={k}, top 5:", [(d, round(s, 4)) for d, s in mine([dense_ids, sparse_ids], k)[:5]])
# 3. quality of the server-side hybrid on the three query sets
T = np.load("title_emb.npy"); sel = json.load(open("title_sel.json"))
sets = {"rare word": (rare, E), "typos": (hq["typos"], np.load("hq_typos.npy")), "clean title": ([(i, docs[i][0]) for i in sel], T)}
print(f"\n{'query set':<12} {'mode':<18} {'target at rank 1':>17} {'in top 10':>10}")
for sname, (qs, EE) in sets.items():
    for mode in ("dense", "sparse", "hybrid RRF"):
        h1 = h10 = 0
        for (i, text), e in zip(qs, EE):
            if mode == "dense": r = c.query_points(name, query=e.tolist(), using="dense", limit=10).points
            elif mode == "sparse": r = c.query_points(name, query=query_sparse(text), using="bm25", limit=10).points
            else: r = c.query_points(name, prefetch=[models.Prefetch(query=e.tolist(), using="dense", limit=100), models.Prefetch(query=query_sparse(text), using="bm25", limit=100)], query=models.FusionQuery(fusion=models.Fusion.RRF), limit=10).points
            ids = [p.id for p in r]; h1 += int(bool(ids) and ids[0] == i); h10 += int(i in ids)
        print(f"{sname:<12} {mode:<18} {h1 / len(qs):>17.3f} {h10 / len(qs):>10.3f}", flush=True)
# 4. a filter inside the hybrid query
flt = models.Filter(must=[models.FieldCondition(key="category", match=models.MatchValue(value=docs[rare[0][0]][2]))])
res = c.query_points(name, prefetch=[models.Prefetch(query=E[0].tolist(), using="dense", limit=100, filter=flt), models.Prefetch(query=query_sparse(rare[0][1]), using="bm25", limit=100, filter=flt)],
                     query=models.FusionQuery(fusion=models.Fusion.RRF), limit=5, with_payload=True).points
print(f"\nfiltered hybrid for {rare[0][1]!r} inside category {docs[rare[0][0]][2]!r}:", [(p.id, p.payload["category"]) for p in res], "target", rare[0][0])
```

```text
qdrant-client 1.21.0
uploaded in 20 s
status green points 50000
sparse BM25 in Qdrant: top hit is the target with the same score as rank_bm25 for 50 of 50 rare-word queries

query 'prowse': dense list length 100, sparse list length 1
server RRF, top 5 (id, score): [(49140, 0.5), (33985, 0.5), (45374, 0.3333), (44478, 0.25), (39570, 0.2)]
RRF computed here with k=2, top 5: [(33985, 0.3333), (49140, 0.3333), (45374, 0.25), (44478, 0.2), (39570, 0.1667)]
RRF computed here with k=60, top 5: [(33985, 0.0164), (49140, 0.0164), (45374, 0.0161), (44478, 0.0159), (39570, 0.0156)]

query set    mode                target at rank 1  in top 10
rare word    dense                          0.033      0.100
rare word    sparse                         1.000      1.000
rare word    hybrid RRF                     0.613      1.000
typos        dense                          0.220      0.383
typos        sparse                         0.067      0.140
typos        hybrid RRF                     0.213      0.413
clean title  dense                          0.980      0.997
clean title  sparse                         0.980      1.000
clean title  hybrid RRF                     0.983      1.000

filtered hybrid for 'camanche' inside category 'MeanOfTransportation': [(9211, 'MeanOfTransportation'), (19017, 'MeanOfTransportation'), (23326, 'MeanOfTransportation'), (19427, 'MeanOfTransportation'), (22445, 'MeanOfTransportation')] target 19017
```

The sparse encoding reproduces `rank_bm25` (the top hit and its score matched for 50 of 50 rare-word queries), so the server's keyword leg is BM25 and the comparison with Step 4 is fair. For the query `'prowse'` the keyword list had length 1 (only one document contains that word), the dense list 100. The server's fused scores were 0.5, 0.5, 0.3333, 0.25, 0.2: one over 2, 2, 3, 4, 5, which is `1/(k + rank)` with `k = 1` and ranks counting from 1 (equivalently `1/(rank + 2)` with ranks counting from 0). My RRF with `k = 2` and with the paper's `k = 60` both differ in score; the five ids are the same, with the two tied leaders in the other order. To be sure it is exactly `k = 1`, one more check over 40 queries:

```python
import json, re, math, time, numpy as np, importlib.metadata as md
from rank_bm25 import BM25Okapi
from qdrant_client import QdrantClient, models
print("qdrant-client", md.version("qdrant-client"))
c = QdrantClient(url="http://127.0.0.1:16333", prefer_grpc=False, timeout=300)
corpus = json.load(open("corpus.json")); docs = corpus["docs"]; D = np.load("D.npy"); hq = json.load(open("hq.json"))
tok = lambda s: re.findall(r"[a-z0-9]+", s.lower())
bm = BM25Okapi([tok(f"{a} {b}") for a, b, _ in docs])
vocab = {w: i for i, w in enumerate(bm.idf)}
def doc_sparse(i):
    dl = bm.doc_len[i]; idx, val = [], []
    for w, tf in bm.doc_freqs[i].items():
        idx.append(vocab[w]); val.append(bm.idf[w] * tf * (bm.k1 + 1) / (tf + bm.k1 * (1 - bm.b + bm.b * dl / bm.avgdl)))
    return models.SparseVector(indices=idx, values=val)           # the BM25 weight of each word of the document
def query_sparse(text):
    ws = sorted({w for w in tok(text) if w in vocab}); return models.SparseVector(indices=[vocab[w] for w in ws], values=[1.0] * len(ws))
name = "h16"
E = np.load("hq_rare.npy"); rare = hq["rare"]
def mine(lists, k):
    sc = {}
    for lst in lists:
        for rank, d in enumerate(lst, start=1): sc[d] = sc.get(d, 0.0) + 1.0 / (k + rank)
    return sorted(sc.items(), key=lambda kv: -kv[1])
same_ids = same_scores = 0
for (i, text), e in list(zip(rare, E))[:40]:
    dense_ids = [p.id for p in c.query_points(name, query=e.tolist(), using="dense", limit=100).points]
    sparse_ids = [p.id for p in c.query_points(name, query=query_sparse(text), using="bm25", limit=100).points]
    res = c.query_points(name, prefetch=[models.Prefetch(query=e.tolist(), using="dense", limit=100), models.Prefetch(query=query_sparse(text), using="bm25", limit=100)],
                         query=models.FusionQuery(fusion=models.Fusion.RRF), limit=10).points
    m = mine([dense_ids, sparse_ids], 1)[:10]
    same_scores += int(all(abs(p.score - s_) < 1e-4 for p, (d, s_) in zip(res, m)))
    same_ids += int(sorted(p.id for p in res if p.score > m[-1][1] + 1e-9) == sorted(d for d, s_ in m if s_ > m[-1][1] + 1e-9))
print(f"server RRF scores equal 1/(k+rank) with k=1 and ranks starting at 1 (so 1/(rank0+2)): {same_scores} of 40 queries have all ten scores equal, {same_ids} have the same ids above the tie at the cut")
```

```text
qdrant-client 1.21.0
server RRF scores equal 1/(k+rank) with k=1 and ranks starting at 1 (so 1/(rank0+2)): 40 of 40 queries have all ten scores equal, 40 have the same ids above the tie at the cut
```

All 40 queries had all ten scores equal to RRF with `k = 1`, and the same ids above the tie at the cut. So Qdrant's server-side RRF is much more top-heavy than the paper's `k = 60` (rank 1 is 0.5, rank 2 0.333, rank 10 0.091), and any "industry standard `k = 60`" advice does not describe it; I did not find a way to set `k` through the client and did not test one. In the same run the hybrid on rare words got the target first 61.3% of the time and in the top 10 every time (RRF with `k = 60` here: 23.7% and 100%), the difference being the tie order. Last, the filter placed **inside both sub-queries** returned five results, every one in the category of the target (`MeanOfTransportation`) and including the target (id 19017), which is the filtered hybrid of Section 2.

---

## 6. Going Deeper: What the Sources Say and What They Do Not

**Reciprocal rank fusion.** RRF is from Cormack, Clarke and Buttcher, "Reciprocal rank fusion outperforms Condorcet and individual rank learning methods" (SIGIR 2009). The score of a document is the sum over rankings of `1/(k + rank)`; the paper fixes `k = 60` after a pilot investigation. I read the paper this session. What the paper cannot tell you is how it behaves against your queries: the rare-word rows of Step 4 show a case it handles poorly at rank 1 and well at rank 10, and the Qdrant measurement shows a server whose constant is not 60.

**Filtering in the index.** The Qdrant design article on filterable HNSW (2019) explains why skipping graph nodes that fail a filter can disconnect the graph, and describes building extra links per indexed payload value. Weaviate's filtering documentation describes pre-filtering with an allow list, switching to a flat (exact) search when the filter is narrow (a cutoff I did not measure; the documentation gives the default as about 15% of the objects) and the ACORN strategy, which is the default in recent versions (I read the page; I did not run Weaviate). Qdrant's indexing documentation has the `full_scan_threshold` setting that Step 3 changed, and the behaviour measured there (exact answers under a small filter, graph traversal after lowering the threshold) is consistent with a planner that prefers a full scan when few points are allowed. The common design in all three is: estimate the share, go exact below some share, walk the graph above it, and keep payload indexes for the fields you filter on.

**What the previous version of this lesson said and I could not support.** It contained a "production incident" in which exact invoice-number searches failed on a billing platform after moving to vector search; it was invented and is removed. It said a rare model number's BM25 score "exceeds 45.0" and dwarfs a cosine score. Measured here, the top BM25 scores of the rare-word queries were 4.8 to 17.4, with 78.2 the highest of any set, so the scales do differ by an order of magnitude, but that specific figure is not from a measurement. It said RRF "guarantees predictable, balanced merging" and that `k = 60` is "the industry default": the first is contradicted by the rank-1 tie measured in Step 4 (RRF merges ranks without balance, and a unique match can tie with a dense top hit) and the second by the Qdrant measurement (`k = 1` in the paper's convention). It gave latencies ("below 0.05 ms", "below 2 ms") for the pre-filter and in-graph cases with no source or run: the measured pre-filter times were 0.017 ms for 57 vectors and 7.3 ms for 4,922, and I did not time in-graph searches. Its diagram applied the metadata filter after fusion; Section 2 explains why the filter belongs inside each leg. And its Go and TypeScript copies are removed.

**Limits of what I measured.** One corpus, one embedding model, 14 categories, one HNSW build. The proxy metric for whole-record queries counts category matches and is not human relevance. The Qdrant filter comparison is one run of 100 queries. I did not run Weaviate or Pinecone, so I cannot report how their planners behave beyond what their documentation says. And I measured only dense-plus-BM25: learned sparse models (SPLADE-style) or a cross-encoder re-ranker after fusion, both common in practice, are not covered.

---

## 7. Hands-On Lab: Make a Filter Fail, and Make a Fusion Choose

**Goal.** By the end you will have watched a filtered search return too few results and recovered them three ways, and watched a fusion rule choose between a unique keyword match and a semantic top hit.

**Setup.** Step 1 and the first prediction are the standard library (Run button). Steps 2 to 4 need the packages and the corpus of Section 5.

### Step 1: starve a post-filter

Run the program of Section 4. Then change the line `random attribute below 0.01` to `random attribute below 0.001` (the loop `for share in (0.5, 0.1, 0.01)` becomes `(0.5, 0.1, 0.01, 0.001)`) and run it again.

### Change one thing and predict

With 3,000 points, a filter at 0.1% allows about three points. **Predict** the number of results a plain post-filter returns, the number the ten-times fetch returns, and what the exact answer is.

<details>
<summary>Answer</summary>

About 0.1% of 3,000 is 3 points, so the exact answer inside the filter has at most 3 results, and the "truth" for that row is a handful of points (queries whose filter happens to allow none are skipped). A post-filter fetching 10 keeps on average `10 * 0.001 = 0.01` of them, so it returns almost nothing (about 0.0 results, recall close to 0), and fetching 100 keeps about 0.1. In other words, no amount of over-fetching from 100 results rescues a filter that keeps three points in 3,000: you would have to fetch all 3,000. The exact scan of 3 points is trivial. That is the argument for choosing the strategy from the share.
</details>

### Step 2: the real index

Run Section 5, Steps 1 and 2 on your index. For your filter, write down the share it allows, the recall of each strategy, and the share at which exact pre-filtering becomes cheaper than the full scan on your hardware.

### Step 3: the payload index

Run Section 5, Step 3 against your own Qdrant: first with the default threshold, then with `full_scan_threshold` set to 10. Are the first-run results exact? Does creating the index before loading change recall?

### Step 4: choose a fusion

Run Section 5, Step 4 on your own queries (at least 50 per class). Which fusion do you pick, per query class? Then change the pool from 100 to 20 and run it again: how much does the winner's number move?

### Stretch

Write a rule that routes a query to keyword-only search when it contains a token that appears in at most five documents, and fuses otherwise. Measure it on the three query sets and on whole-record queries. No solution is given.

### What you should have noticed

How good a filter strategy is depends on the share the filter allows and on whether the filter is related to the query; the exact scan wins at narrow shares and loses nothing there. A server's planner can hide the graph entirely behind a threshold (the first run). Fusion rules differ on a unique keyword match: RRF ties it with a dense top hit, a weighted sum keeps its margin but depends on the pool and scaling. And the numbers you get from a fusion are properties of the whole pipeline, including a detail as small as whether documents with a score of zero are in the pool.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A tenant filter returns three results instead of ten.</b></summary>

**Situation.** A multi-tenant search service filters by tenant. Large tenants get full result lists; small ones sometimes get two or three results, though they have hundreds of documents.

**Question.** Why, and what do you check?

**Answer.** The likely cause is post-filtering: the index returns its top `k` over all tenants and the filter drops the other tenants' results. Measure it: for a small tenant, run the query with the filter applied by the index and by hand over the top 100, and compare the counts. In Section 5, Step 1, a plain post-filter with 10 fetched returned fewer than 10 results for 99 of 200 queries even when the filter matched the query's own category (7% of the data), and for unrelated filters at 10% and below every query was short. The fix is to apply the filter inside the search, or to give small tenants their own partition or exact scan: with 57 allowed vectors an exact scan took 0.017 ms. Pass: result counts equal `min(k, tenant size)`. Fail: counts shrink with the tenant's share.
</details>

<details>
<summary><b>Checkpoint 2: An identifier query ranks the right record fifth.</b></summary>

**Situation.** A team adds hybrid search with reciprocal rank fusion. Queries for an exact part code now return the right record in the top 10 but not first, where keyword search alone returned it first.

**Question.** Is the fusion broken, and what would you change?

**Answer.** It is working as defined. For a rare word, Section 5, Step 4 found the target in the top 10 for all 300 queries but first for only 23.7% (at `k` 1, 60 and 600): only the keyword leg knows the answer, and RRF gives a rank-1 keyword hit the same score as a rank-1 dense hit. Options, to be measured on your labelled queries per class: route identifier-shaped queries to keyword search first; use weighted fusion and test its sensitivity to the candidate pool (the same `alpha` 0.5 gave 0.650 or 1.000 at rank 1 depending on whether zero-score documents were in the pool); or add a re-ranker after fusion. Pass: the identifier class meets its target rank-1 rate and the natural-language class does not drop. Fail: one class improves while another drops.
</details>

<details>
<summary><b>Checkpoint 3: Filtered hybrid returns an empty list.</b></summary>

**Situation.** A hybrid query with a category filter returns nothing for a category that has documents. Without the filter it returns ten results.

**Question.** Where was the filter applied, and how do you fix it?

**Answer.** Most likely after fusion: each leg returned its top 100 over the whole corpus, the fusion merged them, and the filter removed everything outside the category, which for a narrow category is almost everything (the starvation of Section 5, Step 1, applied to the merged list). Apply the filter inside each leg, as in Section 5, Step 5, where both sub-queries carried the filter and all five results were in the category and included the target. Check with a query whose category you know has few documents. Pass: results are returned and every one passes the filter. Fail: the list is empty or contains documents that fail the filter.
</details>

---

## Key takeaways

- **What are the three ways to apply a filter?** After the search (post-filter), during it (in-graph) or before it (exact scan of the allowed points); each fails differently as the share of allowed points shrinks.
- **How badly does post-filtering starve?** On a real index, a filter keeping 50% gave recall 0.482 with fetch 10 (every query short), 10% gave 0.099 and 1% gave 0.014; fetching 100 first recovered 0.915 at 50% and 0.757 at 10% but only 0.093 at 1%.
- **Does the filter's relation to the query matter?** Yes: a filter matching the query's category gave 0.831 for a plain post-filter, a different category 0.013, at the same 7% share.
- **How wide must an in-graph search be?** It grows as the filter narrows: for 0.99 or better recall, `efSearch` 640 at a 10% filter and 2,560 at 1% (recall 0.991 and 0.995).
- **When is exact better?** For narrow filters: 57 allowed vectors scored in 0.017 ms and 494 in 0.088 ms, and every approximate strategy was below 0.4 recall at 1% and below 0.1 at 0.1%.
- **What does a payload index do?** Without one, filtered queries took 15 to 16 ms against 1.6 to 4.4 ms; created before loading data, recall at `hnsw_ef` 16 was 0.900 against 0.831 when created after (one run of 100 queries).
- **Does RRF find a unique keyword match?** It puts it in the top 10 every time (1.000) but first only 23.7% of the time, because a rank-1 hit in one list ties with a rank-1 hit in the other; weighted fusion at `alpha` 0.5 gave 0.650 or 1.000 depending on whether zero-score documents were in the pool.
- **Is `k` 60 universal?** No: the paper uses 60, and Qdrant's server-side RRF matched `1/(k + rank)` with `k = 1` on 40 of 40 queries; where the filter goes matters too, and inside each leg is the only placement that kept results in the category.

## Glossary: terms in one line

- **metadata filter**: a condition on stored fields (category, tenant, date) that every returned point must satisfy.
- **selectivity (share)**: the fraction of points a filter allows.
- **post-filter**: searching first and dropping results that fail the filter.
- **in-graph filtering**: applying the filter while walking the index, so the result list is filled with allowed points.
- **pre-filter**: building the list of allowed points first and scanning only them, exactly.
- **payload index**: an index over a metadata field that makes filter conditions cheap to check and lets the vector index build links for it.
- **BM25**: a keyword ranking function that scores a document by the words it shares with the query, weighted by rarity and length.
- **sparse vector**: a vector with a few non-zero entries, such as one per word, used to store keyword weights.
- **reciprocal rank fusion (RRF)**: merging rankings by summing `1/(k + rank)` over the lists a document appears in.
- **weighted fusion (alpha)**: merging by a weighted sum of scaled scores from the two judges.
- **min-max scaling**: mapping a list of scores to 0 to 1 using that list's smallest and largest value.
- **candidate pool**: the documents that enter fusion from each judge.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-26.

- [Cormack, Clarke and Buttcher: Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods (SIGIR 2009)](https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf) - the RRF formula and `k = 60`; the full text was read from this PDF copy.
- [Qdrant: Filtering](https://qdrant.tech/documentation/concepts/filtering/), [Indexing](https://qdrant.tech/documentation/concepts/indexing/) and [Hybrid queries](https://qdrant.tech/documentation/concepts/hybrid-queries/) - payload indexes, `full_scan_threshold`, and `prefetch` with fusion.
- [Qdrant: Filterable HNSW (2019 design article)](https://qdrant.tech/articles/filterable-hnsw/) - why filtering graph nodes can disconnect the graph and the extra links that prevent it.
- [Weaviate: Filtering concepts](https://docs.weaviate.io/weaviate/concepts/filtering) and [Hybrid search](https://docs.weaviate.io/weaviate/search/hybrid) - pre-filtering with allow lists, the flat-search cutoff, ACORN, and fusion methods.
- [Faiss wiki](https://github.com/facebookresearch/faiss/wiki) - the `IDSelector` used for in-graph filtering in Step 1.
- Data and model: [fancyzhx/dbpedia_14](https://huggingface.co/datasets/fancyzhx/dbpedia_14) (CC BY-SA 3.0) and [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2).

---

## Next

Continue to **[17-capstone-project](../17-capstone-project/README.md)** to put the embedding, index, filter and hybrid pieces together in one search service and test it against a recall and latency budget.
