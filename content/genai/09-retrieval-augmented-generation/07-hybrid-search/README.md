# Hybrid Search

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Hybrid Search:**
> **Run the keyword search and the embedding search side by side, merge the two ranked lists, and measure the merge on your own questions. Reciprocal rank fusion needs no tuning and already beats either list alone. A weighted sum of normalised scores did better in the run below, but only after you tune one number on labelled queries, and it can still lose an exact match that a leg got right.** The merge function is ten lines. What matters is which candidates each leg contributes, how deep each list is, and whether a leg that fails or times out takes the whole search with it.

---

After this lesson you can say why a keyword score and a cosine score cannot be added directly, compute reciprocal rank fusion and a convex combination of normalised scores by hand, run both on a real benchmark and read the table (hybrid against BM25 against a small embedding model, with the constant `k`, the depth of the lists and the weight `alpha` varied), split the queries into those each leg finds, find which kinds of query fusion fixes and which it loses, and build a two-leg search that still answers when one leg is slow. The data are the BEIR **SciFact** benchmark (5,183 abstracts, 300 test claims and 809 training claims with relevance judgements) and the Brindle Cloud documents of Lesson 01. Every number was produced on this machine on 2026-12-26.

## 1. The question this lesson answers

Lesson 06 ended with two retrievers that disagree. On 300 SciFact claims BM25 and an embedding model each found a relevant abstract in the top 10 for about 80% of the claims, and they were not the same 80%: 25 claims were found by BM25 only, 23 by the embedding model only, 217 by both, 35 by neither. A system that runs both and merges the lists has the chance to get 265 of them. How much of that chance does it keep, how should the two lists be merged when one scores 28.5 and the other 0.63, what do the settings of the merge change, and what does the system do on the day one of the two legs is down?

---

## 2. Visual Mental Models: Two Legs and One Merge

### The shape of a hybrid search

```mermaid
flowchart TD
    Q["Query"] --> K["Keyword leg: BM25 top n"]
    Q --> E["Embedding leg: nearest top n"]
    K --> M["Merge: fuse the two lists"]
    E --> M
    M --> R["One ranked list for the next stage"]
```

The two legs read the same question and know nothing of each other. Each returns its own top `n` (the *depth*), with its own scores. The merge is the only place they meet, so it is the only place where a design choice can combine their strengths or lose one of them. Filters (tenant, language, date) must be applied inside each leg, before its top `n` is cut; filtering the merged list leaves fewer than `n` results when the filter removes most of them.

### Two ways to merge: by rank or by score

```mermaid
flowchart TD
    L["Ranked list with scores per leg"] --> A["By rank: use only the position"]
    L --> B["By score: rescale, then take a weighted sum"]
    A --> C["Reciprocal rank fusion: sum of 1 over k plus rank"]
    B --> D["Convex combination: alpha times dense plus 1 minus alpha times keyword"]
```

**Reciprocal rank fusion (RRF)** discards the scores and uses only the position. Each list gives a document $\frac{1}{k+\text{rank}}$, and a document's score is the sum over the lists it appears in:

$$\text{RRF}(d)=\sum_{\text{lists } L}\frac{1}{k+\text{rank}_L(d)}$$

Cormack, Clarke and Büttcher introduced it in 2009 with $k=60$, "fixed during a pilot investigation and not altered during subsequent validation". Their reasoning for the form: highly ranked documents matter more, but "the importance of lower-ranked documents does not vanish" as it would under an exponential, and the constant "mitigates the impact of high rankings by outlier systems". A document missing from a list simply gets nothing from it.

**Convex combination** keeps the scores, which carry information RRF throws away (a BM25 score of 116 against 9 says "this is the match" far more loudly than "rank 1 against rank 2"). The scores live on different scales, so each list is first rescaled, most simply by **min-max** to $[0,1]$ using its own lowest and highest score, or by **z-score**, and then $\alpha\cdot\text{dense}+(1-\alpha)\cdot\text{keyword}$ is computed. A document missing from a list takes that list's lowest value.

### Why the raw scores cannot simply be added

On the 300 SciFact test claims the top BM25 score ranges from 8.81 to 116.81 with a median of 28.51; the top cosine similarity of the embedding model ranges from 0.33 to 0.88 with a median of 0.63 (Section 5, Step 2). Add them and BM25 decides everything; the embedding leg is a rounding error. BM25 scores also depend on the length of the query (more terms, more to sum), and a cosine on the model, so neither is comparable between queries. That is the reason for rescaling per query, and also the reason the rescaling can go wrong, as the worked example shows.

### What the system does when a leg fails

```mermaid
flowchart TD
    Q["Query"] --> S["Start both legs at once"]
    S --> W["Wait up to the deadline"]
    W --> Y{"Which legs answered"}
    Y -- "both" --> F["Fuse both lists"]
    Y -- "one" --> O["Use that list alone and record the fallback"]
    Y -- "none" --> X["Return an error or a cached answer"]
```

Two legs are two dependencies. A hybrid that waits for both has the latency of the slower and the availability of the product of the two. The deadline and the fallback are part of the design, not an afterthought, and Section 4 measures a bug that breaks the deadline in a way that looks correct.

---

## 3. Worked Example: Five Chunks and One Query

> [!NOTE]
> **A constructed scenario, not a real incident.** The scores below are made up to show the arithmetic of the two merges on a case where the legs disagree. Program 1 in Section 4 recomputes every number.

**Setup.** One query, "ERR_4092 rate limit", and five chunks A to E. Chunk A holds the exact error code. BM25 scores A at 14.0 and the rest at 3.1, 3.0, 2.9 and 0 (nobody else contains the code). The embedding model likes B, C and D (cosines 0.71, 0.66, 0.60) and puts A fourth (0.55), ahead only of E (0.50). So the BM25 ranks are A, B, C, D, E and the dense ranks are B, C, D, A, E.

**RRF with $k=60$.** A gets $1/61+1/64=0.0320$ and B gets $1/62+1/61=0.0325$, so **B wins by 0.0005** and A is within the rounding of C (0.0320). With $k=1$ it is not close: B $0.8333$ against A $0.7000$. RRF sees that B is good in both lists and A is first in one and fourth in the other, and it does not see that A's BM25 score was 14.0 against 3.1 for everyone else.

**Convex combination with min-max.** After rescaling, BM25 gives A 1.0 and B, C, D about 0.21 (the three scores sit in a band of 0.2 above the minimum, next to the 14.0), and the embedding gives B 1.0, C 0.762, D 0.476 and A 0.238. With $\alpha=0.5$ A scores $0.5\cdot0.238+0.5\cdot1.0=0.6190$ and B $0.6107$: **A wins**, because its large BM25 margin survived. With $\alpha=0.8$ B wins ($0.8443$ against $0.3905$ for A). So the same two lists give opposite answers depending on one number the merge needs and RRF does not.

**What goes wrong, and the fix.** Add one outlier to the keyword list, a chunk F with a BM25 score of 40 (say, a page stuffed with the keyword). Min-max scales by the highest score, so A's rescaled BM25 drops from 1.0 to 0.35 and F, which the embedding put at 0.52, wins the merge (0.5476) ahead of B (0.5387) and A (0.2940). A single extreme score changed the whole ranking. The checks that catch it are to print the per-query minimum and maximum of each list before merging (Section 5, Step 2 does), to clip or use z-score instead (Step 3 compares), and to measure the merge on queries with known answers, which is the rest of this lesson.

<!-- play: genai-rag-fusion -->

---

## 4. Runnable Python Example: Merging Two Lists

### Program 1: the worked example, recomputed

Standard library only, so the Run button works.

```python
# CONSTRUCTED scores for one query, "ERR_4092 rate limit", over five chunks A to E.
bm25 = {"A": 14.0, "B": 3.1, "C": 3.0, "D": 2.9, "E": 0.0}      # A holds the exact code, nobody else does
dense = {"B": 0.71, "C": 0.66, "D": 0.60, "A": 0.55, "E": 0.50}  # the embedding likes B, finds A only fourth

def ranks(scores):
    return {d: r for r, d in enumerate(sorted(scores, key=lambda d: -scores[d]), 1)}
rb, rd = ranks(bm25), ranks(dense)
print("ranks  BM25:", rb)
print("ranks dense:", rd)

def rrf(k):
    return {d: 1 / (k + rb[d]) + 1 / (k + rd[d]) for d in bm25}
def minmax(s):
    lo, hi = min(s.values()), max(s.values())
    return {d: (v - lo) / (hi - lo) for d, v in s.items()}
def show(name, score):
    order = sorted(score, key=lambda d: -score[d])
    print(f"{name:<34}" + "  ".join(f"{d} {score[d]:.4f}" for d in order))

print("\nreciprocal rank fusion, score = 1/(k + rank in BM25) + 1/(k + rank in dense)")
show("k = 60", rrf(60))
show("k = 1", rrf(1))

print("\nconvex combination of min-max scores, alpha is the weight of the dense list")
nb, nd = minmax(bm25), minmax(dense)
print("min-max BM25 :", {d: round(v, 3) for d, v in nb.items()})
print("min-max dense:", {d: round(v, 3) for d, v in nd.items()})
for alpha in (0.5, 0.8):
    show(f"alpha = {alpha}", {d: alpha * nd[d] + (1 - alpha) * nb[d] for d in bm25})

print("\nthe same query, but BM25 had one outlier chunk F scoring 40 (a stuffed page)")
bm25b = dict(bm25, F=40.0); dense_b = dict(dense, F=0.52)
nb2 = minmax(bm25b)
print("min-max BM25 with the outlier:", {d: round(v, 3) for d, v in nb2.items()})
nd2 = minmax(dense_b)
show("alpha = 0.5 with the outlier", {d: 0.5 * nd2[d] + 0.5 * nb2[d] for d in bm25b})
```

**Output:**

```text
ranks  BM25: {'A': 1, 'B': 2, 'C': 3, 'D': 4, 'E': 5}
ranks dense: {'B': 1, 'C': 2, 'D': 3, 'A': 4, 'E': 5}

reciprocal rank fusion, score = 1/(k + rank in BM25) + 1/(k + rank in dense)
k = 60                            B 0.0325  A 0.0320  C 0.0320  D 0.0315  E 0.0308
k = 1                             B 0.8333  A 0.7000  C 0.5833  D 0.4500  E 0.3333

convex combination of min-max scores, alpha is the weight of the dense list
min-max BM25 : {'A': 1.0, 'B': 0.221, 'C': 0.214, 'D': 0.207, 'E': 0.0}
min-max dense: {'B': 1.0, 'C': 0.762, 'D': 0.476, 'A': 0.238, 'E': 0.0}
alpha = 0.5                       A 0.6190  B 0.6107  C 0.4881  D 0.3417  E 0.0000
alpha = 0.8                       B 0.8443  C 0.6524  D 0.4224  A 0.3905  E 0.0000

the same query, but BM25 had one outlier chunk F scoring 40 (a stuffed page)
min-max BM25 with the outlier: {'A': 0.35, 'B': 0.077, 'C': 0.075, 'D': 0.072, 'E': 0.0, 'F': 1.0}
alpha = 0.5 with the outlier      F 0.5476  B 0.5387  C 0.4185  A 0.2940  D 0.2743  E 0.0000
```

The first block confirms that B edges A by 0.0005 under $k=60$ and that $k=1$ separates them clearly. In the second block, `alpha = 0.5` puts A first and `alpha = 0.8` puts B first. The last block shows the outlier: the rescaled BM25 of A drops to 0.35 and F, the stuffed page, takes first place. Note that in the RRF block the printed scores of A and C look equal (0.0320); they are $0.032018$ and $0.032002$, and a real system should not depend on a difference like that.

### Program 2: the merge functions

Save this as `fusion.py`. It holds the three ways of merging used in the rest of the lesson. `rrf` takes ranked lists of document ids and a constant, `convex` takes two `{doc: score}` dictionaries and a weight, `minmax` and `zscore` are the two normalisations.

```python
"""Three ways to merge a keyword ranking and an embedding ranking."""

def rrf(runs, k=60, weights=None):
    """Reciprocal rank fusion: each ranked list of doc ids adds weight / (k + rank) to every document in it."""
    weights = weights or [1.0] * len(runs)
    score = {}
    for run, w in zip(runs, weights):
        for rank, doc in enumerate(run, start=1):
            score[doc] = score.get(doc, 0.0) + w / (k + rank)
    return score

def minmax(scores):
    """Rescale {doc: score} to 0..1 using the lowest and highest score in the list."""
    lo, hi = min(scores.values()), max(scores.values())
    return {d: (s - lo) / (hi - lo) if hi > lo else 0.0 for d, s in scores.items()}

def zscore(scores):
    vals = list(scores.values()); mean = sum(vals) / len(vals)
    sd = (sum((v - mean) ** 2 for v in vals) / len(vals)) ** 0.5 or 1.0
    return {d: (s - mean) / sd for d, s in scores.items()}

def convex(lex, dense, alpha, norm=minmax):
    """alpha * dense + (1 - alpha) * lexical, after normalising each list. A document missing from one list gets that list's minimum."""
    a, b = norm(lex), norm(dense)
    floor_a, floor_b = min(a.values()), min(b.values())
    return {d: alpha * b.get(d, floor_b) + (1 - alpha) * a.get(d, floor_a) for d in set(a) | set(b)}

def ranked(score, k=100):
    return [d for d, _ in sorted(score.items(), key=lambda x: (-x[1], x[0]))[:k]]
```

### Program 3: two legs, one deadline

The architecture of Section 2 as code. The two "searches" are `sleep` calls with a fixed result, because the point is the control flow: both legs start together, the merge waits at most a deadline, and the answer uses whatever came back. This is constructed and uses only the standard library.

```python
import time
from concurrent.futures import ThreadPoolExecutor, wait

# CONSTRUCTED legs: each "search" is a sleep standing in for a network call, followed by a fixed ranking.
def keyword_leg(query, delay):
    time.sleep(delay); return ["A", "B", "C"]
def dense_leg(query, delay):
    time.sleep(delay); return ["B", "C", "D"]

def rrf(runs, k=60):
    score = {}
    for run in runs:
        for rank, doc in enumerate(run, 1):
            score[doc] = score.get(doc, 0) + 1 / (k + rank)
    return sorted(score, key=lambda d: -score[d])

def hybrid(query, delays, deadline=0.25, join_stragglers=False):
    """Start both legs together, wait at most `deadline` seconds, fuse whatever came back."""
    t0 = time.perf_counter()
    pool = ThreadPoolExecutor(2)
    futures = {pool.submit(keyword_leg, query, delays[0]): "keyword", pool.submit(dense_leg, query, delays[1]): "dense"}
    done, late = wait(futures, timeout=deadline)
    answered = {futures[f]: f.result() for f in done}
    pool.shutdown(wait=join_stragglers, cancel_futures=True)   # wait=True would hold the request until the slow leg finishes
    took = time.perf_counter() - t0
    runs = [answered[name] for name in ("keyword", "dense") if name in answered]
    return rrf(runs), sorted(answered), took

print(f"{'case':<38}{'legs that answered':<24}{'result':<22}waited")
for label, delays in (("both fast (0.02 s and 0.05 s)", (0.02, 0.05)), ("dense leg slow (0.02 s and 0.60 s)", (0.02, 0.60)), ("both slow (0.60 s each)", (0.60, 0.60))):
    result, answered, took = hybrid("q", delays)
    print(f"{label:<38}{answered!s:<24}{result!s:<22}{took:.2f} s")
result, answered, took = hybrid("q", (0.02, 0.60), join_stragglers=True)
print(f"{'dense slow, but joining the pool':<38}{answered!s:<24}{result!s:<22}{took:.2f} s   <- the deadline was not honoured")
```

**Output:**

```text
case                                  legs that answered      result                waited
both fast (0.02 s and 0.05 s)         ['dense', 'keyword']    ['B', 'C', 'A', 'D']  0.05 s
dense leg slow (0.02 s and 0.60 s)    ['keyword']             ['A', 'B', 'C']       0.26 s
both slow (0.60 s each)               []                      []                    0.25 s
dense slow, but joining the pool      ['keyword']             ['A', 'B', 'C']       0.60 s   <- the deadline was not honoured
```

When both legs answer, the result is the fused list `B, C, A, D`. When the dense leg takes 0.60 s the request returns after 0.26 s with the keyword results alone. When both are slow it returns an empty list after 0.25 s, and the caller must decide what that means. The last line is the trap: the same code with `join_stragglers=True` (which is what `with ThreadPoolExecutor() as pool:` does when its block ends) waited 0.60 s, so the deadline was not honoured. The program would have looked correct on every test in which the legs are fast.

---

## 5. Practical CLI Workflows: Hybrid on a Real Benchmark

These ran on this machine on 2026-12-26 with Python 3.13.14, `numpy` 2.5.5 and `sentence-transformers` 6.3.0. They reuse `scifact.py` (now with a `split` argument that also loads the 809 training claims), `bm25.py` and the embedding files from Lesson 06, and `brindle.py` from Lesson 01. They need `sentence-transformers` for the model and are plain blocks. The embedding model is `sentence-transformers/all-MiniLM-L6-v2`; no generator is involved yet.

### Step 0: what is on disk

Lesson 06, Step 7, wrote the abstract embeddings as `emb_docs.npy` (5,183 rows of 384 floats) and the 300 test-claim embeddings as `emb_queries.npy`. The size is arithmetic you can check:

```bash
ls -l emb_docs.npy emb_queries.npy | awk '{print $5, $9}'
python -c "print(5183 * 384 * 4, 300 * 384 * 4)"
```

```text
7961216 emb_docs.npy
460928 emb_queries.npy
7961088 460800
```

The files are 128 bytes longer than the raw floats, which is the `.npy` header. The whole dense index is 7.96 MB. The keyword index of the same corpus is sized in Step 4.

### Step 1: how big are the two scores?

The program computes the top 100 of each leg for the 300 test claims and for the 809 training claims, stores them in `runs.pkl`, and prints the spread of the scores, which is the reason a plain sum fails.

```python
import pickle, statistics, numpy as np
from sentence_transformers import SentenceTransformer
from scifact import load
from bm25 import BM25

corpus, _, _ = load("test")
ids = list(corpus)
D = np.load("emb_docs.npy")                                        # 5,183 x 384, saved by Lesson 06
model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
bm = BM25(corpus)

runs = {}                                                          # split -> query id -> (BM25 top 100, dense top 100), both as [(doc, score)]
for split in ("test", "train"):
    _, queries, qrels = load(split)
    qids = list(queries)
    Q = np.load("emb_queries.npy") if split == "test" else model.encode([queries[q] for q in qids], normalize_embeddings=True)
    S = Q @ D.T
    runs[split] = {}
    for i, q in enumerate(qids):
        dense = [(ids[j], float(S[i, j])) for j in np.argsort(-S[i])[:100]]
        runs[split][q] = (bm.search(queries[q], 100), dense, queries[q], qrels[q])
    print(f"{split}: {len(qids)} queries scored")
pickle.dump(runs, open("runs.pkl", "wb"))

print("\nscores of the top 100 results, over the 300 test queries")
for name, k in (("BM25", 0), ("MiniLM cosine", 1)):
    top1 = [r[k][0][1] for r in runs["test"].values()]
    low = [r[k][99][1] for r in runs["test"].values()]
    print(f"{name:<14} top-1 score: min {min(top1):6.2f} median {statistics.median(top1):6.2f} max {max(top1):6.2f}   100th score median {statistics.median(low):6.2f}")
spread = [r[0][0][1] - r[0][99][1] for r in runs["test"].values()]
print(f"BM25 top-1 minus 100th, per query: min {min(spread):.2f} median {statistics.median(spread):.2f} max {max(spread):.2f}")
spread = [r[1][0][1] - r[1][99][1] for r in runs["test"].values()]
print(f"cosine top-1 minus 100th, per query: min {min(spread):.3f} median {statistics.median(spread):.3f} max {max(spread):.3f}")
```

**Output:**

```text
test: 300 queries scored
train: 809 queries scored

scores of the top 100 results, over the 300 test queries
BM25           top-1 score: min   8.81 median  28.51 max 116.81   100th score median   7.80
MiniLM cosine  top-1 score: min   0.33 median   0.63 max   0.88   100th score median   0.33
BM25 top-1 minus 100th, per query: min 4.91 median 20.71 max 104.77
cosine top-1 minus 100th, per query: min 0.104 median 0.276 max 0.645
```

BM25's top score ranges from 8.81 to 116.81 across claims, while the cosine's goes from 0.33 to 0.88. Within one claim the BM25 top-1 minus 100th gap is 20.71 at the median and up to 104.77; for the cosine it is 0.276 at the median. So a min-max rescale of a BM25 list is dominated by the highest score of that query, which is the outlier problem of the worked example, and it is why a hybrid needs a rule for scale and not a hope.

### Step 2: the merge table

The program runs each method over the 300 test claims and prints nDCG@10, recall@10 and recall@100. Then it sweeps $\alpha$ from 0 to 1 for both normalisations on the test claims **and** on the 809 training claims, picks the best $\alpha$ on the training claims, and reports what that choice scores on the test claims.

```python
import pickle
from scifact import evaluate
from fusion import rrf, convex, minmax, zscore, ranked

runs = pickle.load(open("runs.pkl", "rb"))

def run_split(split, make, depth=100):
    """make(lex, dense) gets two {doc: score} dicts (the top `depth` of each list) and returns {doc: fused score}."""
    out, qrels = {}, {}
    for q, (lex, dense, _, rel) in runs[split].items():
        out[q] = ranked(make(dict(lex[:depth]), dict(dense[:depth])), 100)
        qrels[q] = rel
    return evaluate(out, qrels)

def row(name, split, make, depth=100):
    e = run_split(split, make, depth)
    print(f"{name:<34}{e['ndcg@10']:>9.3f}{e['recall@10']:>9.3f}{e['recall@100']:>9.3f}")
    return e["ndcg@10"]

print(f"{'300 test queries':<34}{'nDCG@10':>9}{'R@10':>9}{'R@100':>9}")
row("BM25 alone", "test", lambda lex, dense: lex)
row("MiniLM alone", "test", lambda lex, dense: dense)
row("RRF, k = 60", "test", lambda lex, dense: rrf([ranked(lex), ranked(dense)], 60))
row("RRF, k = 60, BM25 weight 3", "test", lambda lex, dense: rrf([ranked(lex), ranked(dense)], 60, [3, 1]))
for k in (1, 10, 200, 1000):
    row(f"RRF, k = {k}", "test", lambda lex, dense, k=k: rrf([ranked(lex), ranked(dense)], k))
for depth in (10, 20, 50):
    row(f"RRF, k = 60, top {depth} of each", "test", lambda lex, dense: rrf([ranked(lex), ranked(dense)], 60), depth)

print("\nconvex combination alpha * dense + (1 - alpha) * BM25: nDCG@10 by alpha")
alphas = [i / 10 for i in range(11)]
print(f"{'alpha':<16}" + "".join(f"{a:>7.1f}" for a in alphas))
best = {}
for name, norm in (("min-max", minmax), ("z-score", zscore)):
    for split in ("train", "test"):
        vals = [run_split(split, lambda lex, dense, a=a: convex(lex, dense, a, norm))["ndcg@10"] for a in alphas]
        best[(name, split)] = vals
        print(f"{name + ' ' + split:<16}" + "".join(f"{v:>7.3f}" for v in vals))
for name in ("min-max", "z-score"):
    tr, te = best[(name, "train")], best[(name, "test")]
    a = max(range(11), key=lambda i: tr[i])
    print(f"{name}: best alpha on the 809 training claims = {alphas[a]:.1f} (train {tr[a]:.3f}); on the 300 test claims it gives {te[a]:.3f}; the best test alpha would be {alphas[max(range(11), key=lambda i: te[i])]:.1f} at {max(te):.3f}")
```

**Output:**

```text
300 test queries                    nDCG@10     R@10    R@100
BM25 alone                            0.660    0.788    0.886
MiniLM alone                          0.648    0.788    0.925
RRF, k = 60                           0.684    0.809    0.955
RRF, k = 60, BM25 weight 3            0.695    0.820    0.886
RRF, k = 1                            0.706    0.846    0.955
RRF, k = 10                           0.705    0.847    0.955
RRF, k = 200                          0.682    0.806    0.955
RRF, k = 1000                         0.682    0.806    0.955
RRF, k = 60, top 10 of each           0.703    0.853    0.875
RRF, k = 60, top 20 of each           0.699    0.848    0.922
RRF, k = 60, top 50 of each           0.687    0.821    0.954

convex combination alpha * dense + (1 - alpha) * BM25: nDCG@10 by alpha
alpha               0.0    0.1    0.2    0.3    0.4    0.5    0.6    0.7    0.8    0.9    1.0
min-max train     0.669  0.686  0.699  0.706  0.714  0.719  0.715  0.702  0.688  0.675  0.660
min-max test      0.660  0.680  0.698  0.711  0.709  0.712  0.715  0.698  0.686  0.670  0.648
z-score train     0.669  0.686  0.701  0.708  0.718  0.722  0.720  0.706  0.692  0.679  0.660
z-score test      0.660  0.680  0.697  0.712  0.716  0.717  0.719  0.705  0.691  0.672  0.648
min-max: best alpha on the 809 training claims = 0.5 (train 0.719); on the 300 test claims it gives 0.712; the best test alpha would be 0.6 at 0.715
z-score: best alpha on the 809 training claims = 0.5 (train 0.722); on the 300 test claims it gives 0.717; the best test alpha would be 0.6 at 0.719
```

Reading the table from the top.

- **Either list alone**: BM25 0.660, MiniLM 0.648.
- **RRF with the standard $k=60$** over the top 100 of each: nDCG@10 **0.684**, recall@10 0.809, recall@100 0.955 (against 0.886 and 0.925 for the legs alone). Merging helps without any tuning, and the union of the two top-100 lists holds more relevant abstracts than either list.
- **Weights in RRF.** Giving the BM25 list three times the weight (with $k=60$) scored 0.695, above the equal-weight 0.684, and recall@100 went back to 0.886, BM25's own. That one is arithmetic: a BM25 candidate at rank 100 scores $3/160=0.0188$, more than the best an embedding-only candidate can get ($1/61=0.0164$), so the first 100 places all belong to BM25.
- **The constant $k$ matters more here than the original paper suggests.** Cormack et al. found $k=60$ "near-optimal, but ... the choice was not critical" on their TREC runs. On SciFact $k=1$ and $k=10$ reach 0.706 and 0.705, against 0.684 for 60 and 0.682 for 200 and 1,000. A small $k$ makes the top ranks count for much more than the tail, and with 100 candidates from each leg the tail is mostly noise. The depth acts the same way: the same $k=60$ over the top 10 of each list gives 0.703, over the top 20 0.699, over the top 50 0.687. Shallower lists score better at rank 10 and worse at rank 100 (recall@100 0.875 for the top 10 of each, because at most 20 documents exist to fill the list).
- **A convex combination with $\alpha=0.5$** scores 0.719 on the training claims and 0.712 on the test claims with min-max, and 0.722 and 0.717 with z-score. The best $\alpha$ on the 809 training claims was 0.5 for both normalisations; the best on the test claims would have been 0.6 (0.715 and 0.719), so choosing on the training claims lost 0.003 and 0.002. Both normalisations beat RRF at its standard setting by 0.028 to 0.033 and RRF with the best small $k$ by 0.006 to 0.011. The curve over $\alpha$ is also broad: on the test claims every $\alpha$ from 0.3 to 0.6 lands within 0.01 of the best.

These agree with the abstract of Bruch, Gai and Ingber (2022), who report that convex combination outperforms RRF in and out of domain, that it is sample-efficient (a small labelled set is enough to tune its one parameter), and that RRF is sensitive to its parameters. I read the abstract and the introduction, not every experiment, and this is one benchmark and one embedding model, so treat it as one consistent data point and not a rule. The practical reading is that you can ship RRF the day you have no labelled queries, and move to a tuned convex combination when you have a few hundred.

### Step 3: who is rescued, who is lost

For every claim the program checks whether a relevant abstract is in the top 10 of each leg, groups the claims as in Lesson 06, and counts how many of each group the fused list keeps.

```python
import pickle
from fusion import rrf, convex, ranked

runs = pickle.load(open("runs.pkl", "rb"))["test"]
def hit(order, rel): return any(d in rel for d in order[:10])

groups = {"both find it": [], "BM25 only": [], "dense only": [], "neither": []}
for q, (lex, dense, text, rel) in runs.items():
    a, b = hit([d for d, _ in lex], rel), hit([d for d, _ in dense], rel)
    groups["both find it" if a and b else "BM25 only" if a else "dense only" if b else "neither"].append(q)

print(f"{'group':<14}{'queries':>8}{'RRF k=60':>10}{'convex .5':>11}{'BM25':>7}{'dense':>7}   (relevant abstract in the top 10)")
for name, qs in groups.items():
    n = {"RRF": 0, "CC": 0}
    for q in qs:
        lex, dense, _, rel = runs[q]
        n["RRF"] += hit(ranked(rrf([[d for d, _ in lex], [d for d, _ in dense]], 60)), rel)
        n["CC"] += hit(ranked(convex(dict(lex), dict(dense), 0.5)), rel)
    base_l = sum(hit([d for d, _ in runs[q][0]], runs[q][3]) for q in qs); base_d = sum(hit([d for d, _ in runs[q][1]], runs[q][3]) for q in qs)
    print(f"{name:<14}{len(qs):>8}{n['RRF']:>10}{n['CC']:>11}{base_l:>7}{base_d:>7}")
tot = {"RRF": 0, "CC": 0, "BM25": 0, "dense": 0}
for q, (lex, dense, _, rel) in runs.items():
    tot["RRF"] += hit(ranked(rrf([[d for d, _ in lex], [d for d, _ in dense]], 60)), rel)
    tot["CC"] += hit(ranked(convex(dict(lex), dict(dense), 0.5)), rel)
    tot["BM25"] += hit([d for d, _ in lex], rel); tot["dense"] += hit([d for d, _ in dense], rel)
print("all 300:", tot)
```

**Output:**

```text
group          queries  RRF k=60  convex .5   BM25  dense   (relevant abstract in the top 10)
both find it       217       217        217    217    217
BM25 only           25        19         19     25      0
dense only          23         7         16      0     23
neither             35         5          2      0      0
all 300: {'RRF': 248, 'CC': 254, 'BM25': 242, 'dense': 240}
```

Of the 217 claims both legs found, both merges keep all 217. Of the 25 that only BM25 found, RRF and the convex combination each keep 19 and lose 6. Of the 23 only the embedding found, RRF keeps 7 and the convex combination keeps 16. And of the 35 claims neither leg had in its top 10, RRF brings a relevant abstract into the top 10 for 5 and the convex combination for 2. The totals are 248 (RRF) and 254 (convex) against 242 (BM25) and 240 (embedding): fusion finds more than either leg, **and loses some of what each leg found alone**. I did not trace individual claims, but the arithmetic of RRF allows both effects: a document ranked 1 in the embedding list and absent from the keyword top 100 gets only $1/61=0.0164$, less than a document ranked 20th in both lists ($2/80=0.025$), and the same sum lifts a document that sits just outside the top 10 of both lists above documents that only one list likes.

### Step 4: what it costs

The program times the two legs and the merge on the 300 test claims (median of repeats) and prints the sizes of both indexes.

```python
import pickle, statistics, time, numpy as np
from scifact import load
from bm25 import BM25
from fusion import rrf, convex, ranked

corpus, queries, qrels = load("test")
D = np.load("emb_docs.npy"); Q = np.load("emb_queries.npy")
print(f"dense index: {D.shape[0]:,} x {D.shape[1]} float32 = {D.nbytes / 1e6:.2f} MB")
bm = BM25(corpus)
entries = sum(len(p) for p in bm.postings.values())
print(f"keyword index: {len(bm.postings):,} terms, {entries:,} postings of (doc id, count)")

def per_query(fn, repeat=5):
    times = []
    for _ in range(repeat):
        t0 = time.perf_counter(); fn(); times.append((time.perf_counter() - t0) / len(queries))
    return statistics.median(times) * 1000
texts = list(queries.values())
t_lex = per_query(lambda: [bm.search(t, 100) for t in texts], 3)
t_dense = per_query(lambda: [np.argsort(-(Q[i] @ D.T))[:100] for i in range(len(texts))])
lex = [bm.search(t, 100) for t in texts]; dense = [[(str(j), 0.0) for j in np.argsort(-(Q[i] @ D.T))[:100]] for i in range(len(texts))]
t_fuse = per_query(lambda: [rrf([[d for d, _ in lex[i]], [d for d, _ in dense[i]]], 60) for i in range(len(texts))])
print(f"median per query on this machine (one run of 300 queries, repeated): BM25 {t_lex:.1f} ms, dense search {t_dense:.2f} ms, RRF merge {t_fuse:.3f} ms")
print("embedding the query itself (not included above) needs one forward pass of the model; Lesson 05 and track 08 cover that cost")
```

**Output:**

```text
dense index: 5,183 x 384 float32 = 7.96 MB
keyword index: 35,734 terms, 633,514 postings of (doc id, count)
median per query on this machine (one run of 300 queries, repeated): BM25 9.8 ms, dense search 0.36 ms, RRF merge 0.048 ms
embedding the query itself (not included above) needs one forward pass of the model; Lesson 05 and track 08 cover that cost
```

These are timings on this machine in one session; earlier in the session, with other jobs running on the same CPU, the same BM25 loop took four to eight times longer, so read the ratio and not the milliseconds. The dense search is a matrix product (0.36 ms for 5,183 vectors) and the keyword search is pure Python (9.8 ms); the merge is 0.048 ms and is never the cost. The cost of the embedding leg is the query encoder (one forward pass of the model) and, at scale, the approximate-nearest-neighbour index of Track 08; the cost of the keyword leg is the posting lists of Lesson 06. Running the legs in parallel gives the latency of the slower one, not the sum.

### Step 5: the Brindle documents, questions and paraphrases

The 46 Brindle chunks, with the 16 questions of Lesson 01 plus eight paraphrases that share no word with the document. A hit means the gold document's first chunk is at rank 1.

```python
import numpy as np
from sentence_transformers import SentenceTransformer
from bm25 import BM25
from brindle import DOCS, QA
from fusion import rrf, convex, ranked

chunks = {f"{name}:{i}": line for name, text in DOCS.items() for i, line in enumerate(text.split("\n")[1:]) if line.strip()}
ids = list(chunks)
model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
E_ = model.encode([chunks[i] for i in ids], normalize_embeddings=True)
bm = BM25(chunks)

paraphrases = [   # no word of the question needs to appear in the document
    ("how long until my money comes back", "refunds.md"), ("what if my signature is rejected", "rate_limits.md"),
    ("can I move my data to another country later", "regions.md"), ("how long do you keep our logs", "retention.md"),
    ("who can log in with company credentials", "security.md"), ("what happens when my endpoint keeps failing", "webhooks.md"),
    ("how soon will someone answer during an outage", "support.md"), ("when does my test environment get wiped", "onboarding.md"),
]
questions = [(q, gold, "question") for q, gold, _ in QA] + [(q, g, "paraphrase") for q, g in paraphrases]

def doc_rank(order, gold):
    return next((i for i, c in enumerate(order, 1) if c.split(":")[0] == gold), None)

methods = {"BM25": [], "dense": [], "RRF k=60": [], "convex .5": []}
detail = []
for q, gold, kind in questions:
    lex = bm.search(q, len(ids))
    s = E_ @ model.encode(q, normalize_embeddings=True)
    dense = [(ids[j], float(s[j])) for j in np.argsort(-s)]
    orders = {"BM25": [c for c, _ in lex], "dense": [c for c, _ in dense],
              "RRF k=60": ranked(rrf([[c for c, _ in lex], [c for c, _ in dense]], 60), len(ids)),
              "convex .5": ranked(convex(dict(lex), dict(dense), 0.5), len(ids))}
    for m, o in orders.items():
        methods[m].append((kind, doc_rank(o, gold)))
    detail.append((q, kind, {m: doc_rank(o, gold) for m, o in orders.items()}))

print(f"{'':<12}" + "".join(f"{m:>12}" for m in methods))
for kind in ("question", "paraphrase", "all"):
    cells = []
    for m, r in methods.items():
        rs = [x for k, x in r if kind in ("all", k)]
        top1 = sum(1 for x in rs if x == 1)
        mrr = sum(1 / x if x else 0 for x in rs) / len(rs)
        cells.append(f"{top1}/{len(rs)} {mrr:.2f}")
    print(f"{kind:<12}" + "".join(f"{c:>12}" for c in cells))
print("\n(cell = questions with the gold document at rank 1 / questions, then mean reciprocal rank of the gold document)")
print("\nquestions where the methods disagree about rank 1:")
for q, kind, r in detail:
    if len({v == 1 for v in r.values()}) > 1:
        print(f"  {kind:<10} {q[:58]:<58} " + "  ".join(f"{m} {v}" for m, v in r.items()))
```

**Output:**

```text
                    BM25       dense    RRF k=60   convex .5
question      13/16 0.91  15/16 0.97  16/16 1.00  15/16 0.97
paraphrase      4/8 0.69    6/8 0.88    5/8 0.78    4/8 0.75
all           17/24 0.83  21/24 0.94  21/24 0.93  19/24 0.90

(cell = questions with the gold document at rank 1 / questions, then mean reciprocal rank of the gold document)

questions where the methods disagree about rank 1:
  question   How long do I have to ask for a refund?                    BM25 1  dense 2  RRF k=60 1  convex .5 2
  question   What does it cost to cancel an Enterprise SKU-ENT-2026 con BM25 2  dense 1  RRF k=60 1  convex .5 1
  question   What does it cost to cancel SKU-ENT-2025 early?            BM25 2  dense 1  RRF k=60 1  convex .5 1
  question   How long does Enterprise setup take?                       BM25 2  dense 1  RRF k=60 1  convex .5 1
  paraphrase who can log in with company credentials                    BM25 1  dense 1  RRF k=60 1  convex .5 2
  paraphrase how soon will someone answer during an outage              BM25 None  dense 1  RRF k=60 4  convex .5 2
  paraphrase when does my test environment get wiped                    BM25 2  dense 1  RRF k=60 1  convex .5 1
```

With 24 questions, the differences between 17, 21, 21 and 19 are small enough that one question moves them, and I would not rank the methods from this table. What it shows is the pattern. On the written questions BM25 got 13 of 16 at rank 1 and the embedding 15; RRF got all 16. On the paraphrases BM25 got 4 of 8, the embedding 6, RRF 5 and the convex combination 4. Look at the disagreement list. For `how soon will someone answer during an outage` BM25 returned **no** chunk of the gold document at all (None), the embedding put it first, and RRF put it fourth: the keyword leg returned other chunks that share common words with the question (I did not print which), each adding about $1/61$ or less, and the single good embedding result could not outrank them. That is the cost of equal weights when one leg has nothing useful to say. A keyword leg that returns weak matches should be gated (drop BM25 results under a minimum score, or give the leg a smaller weight) rather than merged blindly.

### Step 6: the exact-code case, where merging can lose

Back to the constructed error-code corpus of Lesson 06: 1,000 lines `Error ERR_<code> means <one of 30 meanings>.` with unique codes, and 100 queries "What does error ERR_xxxx mean?". Lesson 06 showed BM25 right on all 100 and the embedding right on 23. What does a merge do?

```python
import random, numpy as np
from sentence_transformers import SentenceTransformer
from bm25 import BM25
from fusion import rrf, convex, ranked

# CONSTRUCTED, as in Lesson 06: lines "Error ERR_<code> means <one of 30 meanings>." with a unique code per line.
meanings = ["the rate limit was exceeded", "the request signature is invalid", "the request body is too large", "the API key has expired",
    "the account is suspended", "the region is not available", "the webhook endpoint did not answer", "the plan does not include this feature",
    "the page size is above 200", "the session token was revoked", "the sandbox is being reset", "the order form is not signed",
    "the invoice is overdue", "the backup is still running", "the record was already deleted", "the SAML assertion is invalid",
    "the retry limit was reached", "the timestamp is too old", "the signing secret is missing", "the export is not ready",
    "the tenant id is unknown", "the payment method was declined", "the quota for this month is used up", "the file type is not allowed",
    "the request was blocked by a policy", "the idempotency key was reused", "the cursor is no longer valid", "the cluster is read only",
    "the certificate has expired", "the template does not exist"]
rng = random.Random(7)
codes = rng.sample(range(1000, 10000), 1000)
lines = {c: f"Error ERR_{c} means {meanings[rng.randrange(30)]}." for c in codes}

model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
E_ = model.encode([lines[c] for c in codes], normalize_embeddings=True, batch_size=128)
bm = BM25({c: lines[c] for c in codes})
queries = [(c, f"What does error ERR_{c} mean?") for c in codes[:100]]
Q = model.encode([q for _, q in queries], normalize_embeddings=True)

methods = {"BM25": 0, "dense": 0, "RRF k=60": 0, "RRF, BM25 weight 3": 0, "convex alpha .5": 0, "convex alpha .2": 0}
for i, (c, q) in enumerate(queries):
    lex = bm.search(q, 1000)
    s = Q[i] @ E_.T
    dense = [(codes[j], float(s[j])) for j in np.argsort(-s)[:100]]
    lex100 = lex[:100]
    top = {"BM25": lex[0][0], "dense": dense[0][0],
           "RRF k=60": ranked(rrf([[d for d, _ in lex100], [d for d, _ in dense]], 60), 1)[0],
           "RRF, BM25 weight 3": ranked(rrf([[d for d, _ in lex100], [d for d, _ in dense]], 60, [3, 1]), 1)[0],
           "convex alpha .5": ranked(convex(dict(lex100), dict(dense), 0.5), 1)[0],
           "convex alpha .2": ranked(convex(dict(lex100), dict(dense), 0.2), 1)[0]}
    for m, d in top.items():
        methods[m] += d == c
print("top-1 hits out of 100 queries, 1,000 lines, query 'What does error ERR_xxxx mean?'")
for m, n in methods.items():
    print(f"  {m:<22}{n:>4}")
```

**Output:**

```text
top-1 hits out of 100 queries, 1,000 lines, query 'What does error ERR_xxxx mean?'
  BM25                   100
  dense                   23
  RRF k=60                90
  RRF, BM25 weight 3     100
  convex alpha .5         90
  convex alpha .2        100
```

Plain RRF and the equal-weight convex combination both **lose** 10 of the 100 queries that BM25 alone got right (90 of 100), and the arithmetic shows how it can happen: every line contains `err`, `error` and `means`, so BM25 gives the lines after the exact match small scores in an order that carries no meaning, and a wrong line that the embedding ranks 1st and BM25 ranks 2nd gets $1/61+1/62=0.0325$, more than the right line when the embedding ranks it 3rd or lower ($1/61+1/63=0.0323$). Two weak votes beat one very confident vote, because RRF cannot see that confidence. Giving the keyword leg three times the weight in RRF, or $\alpha=0.2$ in the convex combination, restores all 100. The same weights did not hurt on SciFact: RRF with BM25 weight 3 scored 0.695 there against 0.684 for equal weights (Step 2), while the convex combination with $\alpha=0.2$ scored 0.698 against 0.712 at $\alpha=0.5$. So a heavier keyword weight is safe on both corpora in the RRF case and costs 0.014 in the convex case; it is a setting to measure, not to assume, which is why Step 2's recommendation is to tune on your queries, and why a router that sends identifier-shaped queries to a higher keyword weight is a common refinement (Lesson 08 builds the query side of that).

---

## 6. Going Deeper: What the Papers and the Engines Say

**Reciprocal rank fusion.** Cormack et al. (SIGIR 2009) compared it with Condorcet Fuse and CombMNZ and with learned rankers on TREC runs and the LETOR 3 data; they report it "consistently yields better results than any individual system". Their note that $k=60$ was set in a pilot and left unchanged is the only justification the number has. It is a default from one experimental setting, which is why the sweep in Step 2 is worth running on your own data. The idea that a small $k$ is better when lists are long and noisy is consistent with the observation that a larger $k$ flattens the weights toward a plain vote count.

**Convex combination.** Bruch, Gai and Ingber (2022) analyse $\alpha\,f_{\text{sem}}+(1-\alpha)\,f_{\text{lex}}$ and show, in the paper's own words from the arXiv abstract, that it is "sample efficient" and that learning the fusion is "generally agnostic to the choice of score normalization". That is what Step 2 saw: min-max and z-score gave almost the same curve. They note that RRF has parameters of its own and is sensitive to them, which Step 2 also saw with $k$ and with the depth.

**What the engines do.** The Elasticsearch reference describes RRF with the same formula and a `rank_constant` that defaults to 60; it requires at least two child retrievers, and states that each carries an equal weight. Equal weights are exactly what Step 6 shows going wrong on exact codes, so with such an engine the usual levers are to change the candidate depth (`rank_window_size`), to filter or boost inside a leg, or to merge in your own code as Program 2 does. I did not test any engine; the claim is about what its documentation says.

**Candidates, not just ranks.** Fusion can only promote what a leg returned. The union of two top-100 lists has recall@100 of 0.955 here; a fused list can never exceed the recall of its candidate pool. When you widen the depth, the merge and later stages (Lesson 09) do more work, which is the tradeoff of Step 4.

**Learned sparse and late interaction** are the other ways to get lexical and semantic signals in one model. In the BEIR paper's Table 2, SciFact is 0.665 for BM25, 0.643 for TAS-B, 0.671 for ColBERT and 0.688 for BM25 with a cross-encoder reranker; the hybrid of this lesson (0.684 to 0.717 on our test claims) is in the same range as the best of those, using no model beyond the one that was already there. The numbers come from different pipelines and should not be ranked against each other to the third decimal.

---

## 7. Hands-On Lab: Break the Merge on Purpose

**Goal.** By the end you will have merged two lists by hand and in code, tuned a weight on training queries and tested it on held-out ones, and made the merge lose a query on purpose.

**Setup.** `fusion.py`, `scifact.py`, `bm25.py`, `brindle.py` and the files of Lesson 06 in one folder; `sentence-transformers` in a virtual environment. Step 1 is standard library only.

### Step 1: by hand

Run Program 1. Change the dense score of A from 0.55 to 0.65 and **predict**, before running, who wins under RRF with $k=60$ and under the convex combination with $\alpha=0.5$.

### Change one thing and predict

With A's cosine at 0.65, A's dense rank becomes 3 (it is above D's 0.60), and C's 0.66 stays above it. **Predict** the order of the top two under each merge.

<details>
<summary>Answer</summary>

The dense ranks are now B 1, C 2, A 3, D 4. RRF with $k=60$: A $=1/61+1/63=0.0323$, B $=1/62+1/61=0.0325$, C $=1/63+1/62=0.0320$. B is still ahead by a hair, A second. For the convex combination the dense min-max changes: the minimum is E at 0.50 and the maximum B at 0.71, so A's rescaled dense score is $(0.65-0.50)/0.21=0.714$ and with $\alpha=0.5$ A scores $0.5\cdot0.714+0.5\cdot1.0=0.857$, B $0.5\cdot1+0.5\cdot0.221=0.611$. A wins by a wide margin. The rank-based merge moved A by one place, and the score-based merge moved it by 0.24, because the score-based merge saw how much closer the embedding had put A.
</details>

### Step 2: tune on training, test on test

Run the program of Step 2 with a smaller grid (steps of 0.05 between 0.3 and 0.7). Report the best $\alpha$ on the training claims and its test score. Then pick the best $\alpha$ on the first 50 training claims only and report what it scores on the test claims: how much does a small tuning set cost?

### Step 3: break the deadline

Run Program 3 with `join_stragglers=True` for all three cases and write down the three waits. Then change `deadline` to 0.8 and explain why the "both slow" case now returns a result.

### Step 4: lose a query on purpose

In Step 6's program, change the BM25 weight in RRF from 3 to 1, then to 2. Find the smallest weight that gets 100 of 100. Then take the 100 queries of the form `ERR_xxxx` alone (no question words) and see whether the best weight changes.

### Stretch

Add a third list, the embedding ranking of a second model (for example `BAAI/bge-small-en-v1.5` if you have it), to RRF and measure whether three lists beat two on the 300 test claims. No solution is given.

### What you should have noticed

Fusion never reaches the union of what each leg found: it gains some claims (the 35 neither-found claims in which agreement promotes a document) and loses some (6 of the 25 BM25-only wins). The merge parameters matter more on a corpus where one leg is much better than the other (Step 6) and less where the legs are similar (SciFact). And a design that is correct when everything is fast (the thread pool) can fail its own deadline without any error.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Hybrid is worse than keyword search alone on a set of queries.</b></summary>

**Situation.** After adding the embedding leg, searches for product codes got worse while paraphrased questions got better.

**Question.** What do you check?

**Answer.** Split the evaluation by query type, as Steps 3 and 6 do, before looking at an average. For each type, print the rank of the known-good document in each leg and in the merge. If the keyword leg has the document at rank 1 and the merge at rank 2 or 3, the weights are the cause (Step 6: 90 of 100 with equal weights, 100 of 100 with BM25 weight 3). A pass: no query type loses more than the noise you measured against the better leg alone. A fail: a type loses and you have only the average.
</details>

<details>
<summary><b>Checkpoint 2: The hybrid search is slower than either leg.</b></summary>

**Situation.** Latency of the hybrid endpoint is the sum of the two legs, and when the embedding service is slow the whole search is slow.

**Question.** What do you check?

**Answer.** Whether the legs run concurrently and whether the deadline is real. Program 3 shows the typical bug: a `with ThreadPoolExecutor()` block waits for stragglers and returns after 0.60 s when the deadline was 0.25. The check is a test that makes one leg sleep longer than the deadline and asserts the response time and the recorded fallback. Also log which legs answered, so a quiet degradation to keyword-only is visible in a dashboard and not only in user complaints.
</details>

<details>
<summary><b>Checkpoint 3: A filter makes results disappear or leak.</b></summary>

**Situation.** Users in one tenant see too few results, or a result from another tenant, after the hybrid change.

**Question.** What do you check?

**Answer.** Where the filter is applied. If it is applied to the merged list, a filter that removes most of the top 100 leaves a handful of results; and if one leg forgot the filter, documents of another tenant enter the candidate pool through that leg and can be promoted by agreement. The check is to run the same query as two tenants, with the other tenant's documents known, and assert that no returned id belongs to the wrong one, for each leg separately and for the merged list. Apply the filter inside each leg so each returns a full top `n` of allowed documents.
</details>

---

## Key takeaways

- **Why not add the two scores?** They are on different scales (BM25 top scores 8.81 to 116.81, cosine 0.33 to 0.88 on SciFact claims) and BM25's scale changes with the query, so the keyword score would decide everything.
- **What does reciprocal rank fusion do?** It sums $1/(k+\text{rank})$ over the lists and ignores scores; with $k=60$ it took SciFact nDCG@10 from 0.660 and 0.648 for the two legs to 0.684 and recall@100 from 0.886 and 0.925 to 0.955 with no tuning.
- **Is $k=60$ the right constant?** It is the default of the 2009 paper and of Elasticsearch, but on SciFact $k=1$ and $k=10$ scored 0.706 and 0.705 against 0.684, and shallower lists (top 10 of each) scored 0.703 at rank 10, so sweep it.
- **When does a weighted sum beat RRF?** When you can tune $\alpha$ on labelled queries: $\alpha=0.5$ chosen on 809 training claims gave 0.712 (min-max) and 0.717 (z-score) on the 300 test claims, while the best test $\alpha$ was only 0.003 higher.
- **Does fusion keep everything each leg found?** No: of 25 BM25-only successes the merges kept 19, of 23 embedding-only successes RRF kept 7 and the convex combination 16, while 5 and 2 of the 35 neither-found claims were rescued.
- **Can a merge lose an exact match?** Yes: on 100 exact-code queries BM25 alone was right on 100, equal-weight RRF and equal-weight convex on 90, and a BM25 weight of 3 (RRF) or $\alpha=0.2$ (convex) restored 100.
- **What happens when one leg is slow?** Fuse what arrived before the deadline and record the fallback; `with ThreadPoolExecutor()` waited 0.60 s for a 0.25 s deadline because leaving the block joins the threads.
- **Where must filters go?** Inside each leg, before the top `n` is cut, and the check is a cross-tenant test per leg and for the merged list.

## Glossary: terms in one line

- **hybrid search**: running a keyword search and an embedding search and merging their results.
- **leg**: one of the two retrievers in a hybrid search.
- **depth**: how many results each leg contributes to the merge.
- **reciprocal rank fusion (RRF)**: merging by summing $1/(k+\text{rank})$ over the lists.
- **convex combination**: a weighted sum $\alpha a + (1-\alpha) b$ of two normalised scores.
- **min-max / z-score normalisation**: rescaling a list of scores to $[0,1]$, or to zero mean and unit variance.
- **candidate pool**: the union of the legs' results, the most a merge can return.
- **graceful degradation**: answering with the legs that responded when another is slow or down.
- **recall@k**: the share of relevant documents found in the top k.

---

## Further Reading & Sources

All of these were opened for this lesson (read on 2026-12-26).

- [Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods (Cormack, Clarke and Büttcher, SIGIR 2009)](http://cormack.uwaterloo.ca/cormack/cormacksigir09-rrf.pdf) - the two-page paper: the formula, $k=60$ fixed in a pilot, the comparison with Condorcet Fuse and CombMNZ.
- [An Analysis of Fusion Functions for Hybrid Retrieval (Bruch, Gai and Ingber, 2022)](https://arxiv.org/abs/2210.11934) - convex combination against RRF, normalisation, sample efficiency (the abstract and the introduction were read, not every experiment).
- [Elasticsearch reference: reciprocal rank fusion](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion) - the formula, the default `rank_constant` of 60, equal weights.
- [BEIR: A Heterogenous Benchmark for Zero-shot Evaluation of Information Retrieval Models (Thakur et al., 2021)](https://arxiv.org/abs/2104.08663) - Table 2, SciFact column.
- [mteb/scifact on the Hugging Face hub](https://huggingface.co/datasets/mteb/scifact) - the data, both splits.
- [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) - the embedding model.
- Related lessons: [Lesson 06, Keyword Search and BM25](../06-keyword-search-and-bm25/README.md) and [Track 08, Lesson 16: Metadata filtering and hybrid queries](../../08-embeddings-and-vector-databases/16-metadata-filtering-and-hybrid-queries/README.md).

---

## Next

Continue to **[08-query-rewriting-and-expansion](../08-query-rewriting-and-expansion/README.md)** to improve what the legs receive: rewriting the question before either leg sees it.
