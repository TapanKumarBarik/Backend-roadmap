# IVF, Product Quantization, and Other Indexes

> **Difficulty**: Advanced | **Estimated Time**: 85m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Compressed Indexes:**
> **Compression buys memory and scan speed by throwing information away, and the only question that matters is how much recall it costs at your corpus and your `k`.** An inverted file (IVF) decides which vectors to look at, quantization decides how coarsely each one is stored, and almost every working design ends with the same step: take a shortlist from the compressed copy and re-rank it with the exact vectors. Size the memory with the formulas, then measure recall against exact search before you believe any number from a blog post, including the ones below.

---

After this lesson you can explain how an inverted file index partitions vectors and what `nlist` and `nprobe` change; encode a vector with product quantization by hand and by program, and compute a query's approximate distances from lookup tables; compare scalar, product and binary quantization on one real corpus by bytes per vector, recall and build time; work out the memory of a flat, scalar, product-quantized and IVF-PQ index at 10 million and 100 million vectors; size a re-rank shortlist from a measured curve; and read what a real vector database (Qdrant) does when you switch quantization on. Everything measured here ran on this machine on 2026-12-26 on the 50,000-record corpus of Lesson 12 (384-dimension `all-MiniLM-L6-v2` vectors, recall measured against exact top-10 on 500 queries).

## 1. The question this lesson answers

Lesson 14 ended on a memory fact: an HNSW index keeps every vector in full precision plus its links, so 10 million 384-dimension vectors need about 16.6 GB and 100 million need about 166 GB, before the operating system, the payloads or growth. At some size the vectors no longer fit in RAM, or fit but cost more than the project can pay. What are the options that store each vector in far fewer bytes, how much recall does each give up, how do you get some of it back, and how do you decide which to use?

---

## 2. Visual Mental Models

### IVF: look only in the nearest few cells

```mermaid
flowchart TD
    B["Build: k-means on the vectors gives nlist centroids"] --> A["Assign every vector to its nearest centroid"]
    A --> L["nlist lists, each holding the vectors of one cell"]
    Q["Query"] --> C["Compare the query with the nlist centroids"]
    C -- "keep the nprobe closest cells" --> S["Scan only those lists"]
```

An inverted file index is a coarse partition. Training runs k-means to find `nlist` centroids; every vector is put in the list of its nearest centroid. A query is compared with the `nlist` centroids first (cheap, because there are few), and only the `nprobe` closest lists are scanned. If the true neighbours sit in a cell you did not probe, they are missed, which is why recall depends on `nprobe` and why neighbours that sit near a cell boundary are the ones at risk. With `nprobe` equal to `nlist` the search is exact; with `nprobe` of 1 it looks at about `1/nlist` of the data. The lists can hold the full vectors (IVFFlat) or compressed codes (IVFPQ).

### Product quantization: split, snap, and look up

```mermaid
flowchart TD
    V["Vector with d numbers"] --> SP["Cut into m pieces of d/m numbers each"]
    SP --> SN["Snap each piece to the nearest of 256 centroids of its own codebook"]
    SN --> CODE["Store m one-byte ids, the code"]
    CODE -. "decode: look up and join the m centroids" .-> AP["Approximate vector"]
```

Product quantization (PQ) trains one small k-means per piece, so each piece has its own codebook of 256 centroids (8 bits). A 384-number vector cut into 48 pieces of 8 numbers becomes 48 bytes, instead of 1,536. The name comes from the fact that the 48 codebooks together describe 256 to the power of 48 possible vectors, far more than you could ever train a single k-means over, from only 48 times 256 small centroids. The cost is that the decoded vector is the nearest point on that grid, not the original.

### Searching codes without decoding them

```mermaid
flowchart TD
    Q["Query, kept at full precision"] --> T["Table: distance from each query piece to each of its 256 centroids"]
    T --> SUM["For each stored code: add m table entries"]
    SUM --> SL["Shortlist of the best candidates"]
    SL -- "re-rank with the exact vectors" --> TOP["Final top k"]
```

The query is not compressed. Once per query, the program builds a table with `m` rows of 256 entries (the squared distance from each piece of the query to each centroid of that piece's codebook). The distance from the query to any stored code is then the sum of `m` table lookups, with no multiplication over the original dimensions. This is called asymmetric distance computation. It is fast, and it is approximate in a precise way: every vector that shares a code with another gets exactly the same score, whatever its true distance. The shortlist step exists to repair that.

---

## 3. Worked Example: A Quantizer You Can Do by Hand

Four numbers per vector, cut into two pieces of two numbers, with four centroids per piece (two bits each, so a code is two small ids). The codebooks below are chosen by hand to make the arithmetic visible; a real index learns them with k-means. The vectors `a` and `d` are deliberately close to each other.

```python
# A product quantizer small enough to do by hand: 4 dimensions, 2 sub-vectors of 2 dimensions, 4 centroids each (2 bits per sub-vector).
def dist(a, b): return sum((x - y) ** 2 for x, y in zip(a, b))
books = [
    [(0, 0), (1, 0), (0, 1), (1, 1)],      # codebook for dimensions 0-1
    [(0, 0), (2, 0), (0, 2), (2, 2)],      # codebook for dimensions 2-3
]
vectors = {"a": (0.9, 0.1, 1.8, 0.2), "b": (0.1, 0.9, 0.1, 1.9), "c": (1.0, 1.0, 2.0, 2.0), "d": (0.8, 0.0, 2.1, 0.3)}
def encode(v):
    return [min(range(4), key=lambda c: dist(v[2 * s:2 * s + 2], books[s][c])) for s in range(2)]
def decode(code): return tuple(x for s, c in enumerate(code) for x in books[s][c])
codes = {n: encode(v) for n, v in vectors.items()}
for n, v in vectors.items():
    print(f"{n}: {v} -> code {codes[n]} -> decoded {decode(codes[n])}, squared error {dist(v, decode(codes[n])):.2f}")
q = (0.8, 0.2, 1.7, 0.1)
tables = [[dist(q[2 * s:2 * s + 2], books[s][c]) for c in range(4)] for s in range(2)]
print("\nquery", q)
for s in range(2): print(f"  table {s} (query part to each of the 4 centroids):", [round(x, 2) for x in tables[s]])
print(f"\n{'vector':<7}{'code':<9}{'table sum':>10}{'exact distance':>16}")
for n, v in vectors.items():
    approx = sum(tables[s][codes[n][s]] for s in range(2))
    print(f"{n:<7}{str(codes[n]):<9}{approx:>10.2f}{dist(q, v):>16.2f}")
```

Running it gave:

```text
a: (0.9, 0.1, 1.8, 0.2) -> code [1, 1] -> decoded (1, 0, 2, 0), squared error 0.10
b: (0.1, 0.9, 0.1, 1.9) -> code [2, 2] -> decoded (0, 1, 0, 2), squared error 0.04
c: (1.0, 1.0, 2.0, 2.0) -> code [3, 3] -> decoded (1, 1, 2, 2), squared error 0.00
d: (0.8, 0.0, 2.1, 0.3) -> code [1, 1] -> decoded (1, 0, 2, 0), squared error 0.14

query (0.8, 0.2, 1.7, 0.1)
  table 0 (query part to each of the 4 centroids): [0.68, 0.08, 1.28, 0.68]
  table 1 (query part to each of the 4 centroids): [2.9, 0.1, 6.5, 3.7]

vector code      table sum  exact distance
a      [1, 1]         0.18            0.04
b      [2, 2]         7.78            6.78
c      [3, 3]         4.38            4.38
d      [1, 1]         0.18            0.24
```

Read the output in four steps. First, encoding: vector `a` is `(0.9, 0.1, 1.8, 0.2)`. Its first piece `(0.9, 0.1)` is nearest to centroid 1 of the first book, `(1, 0)`, and its second piece `(1.8, 0.2)` is nearest to centroid 1 of the second book, `(2, 0)`, so the code is `[1, 1]` and the decoded vector is `(1, 0, 2, 0)`, with squared error 0.10. Second, the tables: for the query `(0.8, 0.2, 1.7, 0.1)` the first piece is 0.68 from centroid 0, 0.08 from centroid 1, and so on; the second piece is 0.1 from its centroid 1. Third, the score of a stored code is the sum of one entry per table: for `[1, 1]` it is 0.08 + 0.1 = 0.18, and for `[3, 3]` it is 0.68 + 3.7 = 4.38. Fourth, the loss: vectors `a` and `d` have the same code `[1, 1]` and therefore the same score, 0.18, although their exact distances to the query are 0.04 and 0.24, six times apart. Vector `c` happens to sit exactly on centroids, so its approximate and exact distances agree (4.38), while `b` is off by one (7.78 against 6.78). That is the whole mechanism and the whole problem: the score is the distance to the cell a vector was snapped into, so it cannot rank two vectors from the same cell.

At 48 pieces and 256 centroids per piece there are 256^48 cells, so ties are rarer than in this toy, but the error does not go away: the next sections measure it.

**What is being saved.** This is the arithmetic that decides whether you need any of this. Dimensions and counts are the ones people actually meet; the formulas are the per-vector byte counts from the FAISS wiki (flat: `4d`; scalar quantizer 8 bit: `d`; PQ: `m` bytes with 8-bit codes; IVFPQ: `m` bytes plus 8 bytes for the id; one bit per dimension: `d/8`):

```python
# Memory arithmetic for compressing vectors; formulas from the FAISS wiki's per-vector byte counts.
import math
def gb(b): return b / 1e9
print(f"{'N':>12} {'d':>5} {'flat f32':>10} {'SQ8':>9} {'PQ (8 dims/code)':>17} {'IVF-PQ +8B id':>14} {'1 bit/dim':>10}")
for n in (10_000_000, 100_000_000):
    for d in (384, 1536):
        m = d // 8                                              # 8 dimensions per sub-vector, 8 bits per code: m bytes per vector
        flat = n * d * 4; sq = n * d; pq = n * m; ivfpq = n * (m + 8); binary = n * d // 8
        print(f"{n:>12,} {d:>5} {gb(flat):>8.1f}GB {gb(sq):>7.1f}GB {gb(pq):>11.2f}GB (m={m}) {gb(ivfpq):>8.2f}GB {gb(binary):>8.2f}GB")
# what the shared parts cost
d, m, ks, nlist = 384, 48, 256, 1024
print(f"\nPQ codebooks, d=384, m=48, 256 centroids of 8 floats each: {m * ks * (d // m) * 4 / 1e6:.2f} MB, once for the whole index")
print(f"IVF centroids, nlist=1024, d=384: {nlist * d * 4 / 1e6:.2f} MB")
print(f"per query, building the PQ distance tables: {m} x {ks} = {m * ks:,} sub-distances of {d // m} dimensions each = {m * ks * (d // m):,} multiply-adds,")
print(f"  against {50_000 * d:,} for one exact scan of 50,000 vectors; scanning a code costs {m} table lookups instead of {d} multiply-adds")
# FAISS wiki guideline for the number of lists and the training set
for n in (50_000, 1_000_000):
    lo, hi = 4 * math.sqrt(n), 16 * math.sqrt(n)
    print(f"N={n:>9,}: nlist between {lo:,.0f} and {hi:,.0f}; training set between {30 * lo:,.0f} and {256 * hi:,.0f} vectors (30 to 256 per list)")
```

```text
           N     d   flat f32       SQ8  PQ (8 dims/code)  IVF-PQ +8B id  1 bit/dim
  10,000,000   384     15.4GB     3.8GB        0.48GB (m=48)     0.56GB     0.48GB
  10,000,000  1536     61.4GB    15.4GB        1.92GB (m=192)     2.00GB     1.92GB
 100,000,000   384    153.6GB    38.4GB        4.80GB (m=48)     5.60GB     4.80GB
 100,000,000  1536    614.4GB   153.6GB       19.20GB (m=192)    20.00GB    19.20GB

PQ codebooks, d=384, m=48, 256 centroids of 8 floats each: 0.39 MB, once for the whole index
IVF centroids, nlist=1024, d=384: 1.57 MB
per query, building the PQ distance tables: 48 x 256 = 12,288 sub-distances of 8 dimensions each = 98,304 multiply-adds,
  against 19,200,000 for one exact scan of 50,000 vectors; scanning a code costs 48 table lookups instead of 384 multiply-adds
N=   50,000: nlist between 894 and 3,578; training set between 26,833 and 915,893 vectors (30 to 256 per list)
N=1,000,000: nlist between 4,000 and 16,000; training set between 120,000 and 4,096,000 vectors (30 to 256 per list)
```

A hundred million 1,536-dimension vectors are 614 GB in float32, 154 GB with 8-bit scalar quantization and 19 GB as 192-byte PQ codes. Two things to keep in view. The codebooks and centroids are small and shared (0.39 MB and 1.57 MB here), so the cost of the scheme is per vector, not fixed. And **these are RAM numbers for the compressed copy only**: if you re-rank with the exact vectors, those vectors still exist somewhere, on SSD or in object storage, and that is a capacity and an I/O cost the table does not show. Finally, the line about the distance tables shows why PQ search is cheap per candidate but not free per query: building the tables takes 98,304 multiply-adds, against 19,200,000 for one exact scan of these 50,000 vectors, so for a small collection the tables are not what saves you.

---

## 4. Runnable Python Example: Three Quantizers in the Standard Library

These run in the browser Run button (each under the 10-second limit) and need no packages. They are toys on small, clustered random data (the real-corpus numbers come in Section 5), built to show the mechanism and the failure modes.

### Product quantization with real k-means

Sixteen dimensions cut into four pieces, 32 centroids (five bits) per piece, 800 vectors in 20 clusters, 25 queries. It trains the codebooks, encodes, reports the reconstruction error, searches with asymmetric distances, and then re-ranks a shortlist.

```python
import random, math

random.seed(15)
DIM, M, KSTAR, N, NQ = 16, 4, 32, 800, 25          # 16 dims split into 4 sub-vectors of 4 dims; 32 centroids (5 bits) per sub-vector
SUB = DIM // M

def dist(a, b): return sum((x - y) ** 2 for x, y in zip(a, b))
centres = [[random.gauss(0, 1) for _ in range(DIM)] for _ in range(20)]
def sample(): c = random.choice(centres); return [x + random.gauss(0, 0.5) for x in c]
data = [sample() for _ in range(N)]; queries = [sample() for _ in range(NQ)]

def kmeans(points, k, iters=5):
    cents = random.sample(points, k)
    for _ in range(iters):
        groups = [[] for _ in range(k)]
        for p in points: groups[min(range(k), key=lambda c: dist(p, cents[c]))].append(p)
        for c, g in enumerate(groups):
            if g: cents[c] = [sum(x) / len(g) for x in zip(*g)]
    return cents

# train: one small k-means per sub-vector (the "product" in product quantization)
books = [kmeans([v[s * SUB:(s + 1) * SUB] for v in data], KSTAR) for s in range(M)]
def encode(v): return [min(range(KSTAR), key=lambda c: dist(v[s * SUB:(s + 1) * SUB], books[s][c])) for s in range(M)]
codes = [encode(v) for v in data]
def decode(code): return [x for s, c in enumerate(code) for x in books[s][c]]

mse = sum(dist(v, decode(c)) for v, c in zip(data, codes)) / N
energy = sum(sum(x * x for x in v) for v in data) / N
print(f"float32 vector: {DIM * 4} bytes; PQ code: {M} sub-codes of {int(math.log2(KSTAR))} bits = {M * int(math.log2(KSTAR)) / 8:g} bytes ({DIM * 4 / (M * math.log2(KSTAR) / 8):.0f}x smaller)")
print(f"reconstruction error: mean squared {mse:.3f} against mean squared length {energy:.1f} ({100 * mse / energy:.1f}% of the signal)")
print(f"codebooks: {M} x {KSTAR} centroids x {SUB} floats = {M * KSTAR * SUB * 4} bytes, shared by all {N} vectors")

def adc(q):
    """Asymmetric distance: the query stays exact; one table of query-to-centroid distances per sub-vector, then M lookups per code."""
    tables = [[dist(q[s * SUB:(s + 1) * SUB], books[s][c]) for c in range(KSTAR)] for s in range(M)]
    return [sum(tables[s][code[s]] for s in range(M)) for code in codes]

truth = [sorted(range(N), key=lambda i: dist(q, data[i]))[:10] for q in queries]
r_pq, r_rr = [], []
for q, t in zip(queries, truth):
    d = adc(q); order = sorted(range(N), key=lambda i: d[i])
    r_pq.append(len(set(order[:10]) & set(t)) / 10)
    short = order[:50]                                   # shortlist 50 by the compressed distance, then re-rank with the exact vectors
    r_rr.append(len(set(sorted(short, key=lambda i: dist(q, data[i]))[:10]) & set(t)) / 10)
print(f"recall@10 from the compressed codes alone: {sum(r_pq) / NQ:.3f}")
print(f"recall@10 after re-ranking a shortlist of 50 with the exact vectors: {sum(r_rr) / NQ:.3f}")
```

Output, from a run on 2026-12-26:

```text
float32 vector: 64 bytes; PQ code: 4 sub-codes of 5 bits = 2.5 bytes (26x smaller)
reconstruction error: mean squared 2.684 against mean squared length 21.4 (12.5% of the signal)
codebooks: 4 x 32 centroids x 4 floats = 2048 bytes, shared by all 800 vectors
recall@10 from the compressed codes alone: 0.516
recall@10 after re-ranking a shortlist of 50 with the exact vectors: 1.000
```

The code is 2.5 bytes against 64, 26 times smaller. The decoded vectors are off by 12.5% of the signal (mean squared error 2.684 against a mean squared length of 21.4). Ranked by the codes alone, only 0.516 of the true top ten are found; take the 50 best by code, re-rank them with the exact vectors, and the answer is 1.000. This is the pattern the rest of the lesson keeps measuring: a coarse score is poor at the top of the list but good at deciding which few dozen candidates deserve a precise look.

### Scalar and binary quantization, and what a shifted mean does to binary

Scalar quantization (SQ8) maps each number to one of 256 levels between that dimension's minimum and maximum. Binary quantization keeps only the sign of each number, and compares two vectors by counting how many signs differ (the Hamming distance). The program runs both on the same clustered data twice: once centred on zero and once with every value shifted by 1.5.

```python
# Scalar (8-bit) and binary (1-bit) quantization on clustered data, standard library only.
import random
random.seed(7)
DIM, N, NQ, CL = 64, 1200, 25, 15
centres = [[random.gauss(0, 1) for _ in range(DIM)] for _ in range(CL)]
def sample(offset): c = random.choice(centres); return [x + random.gauss(0, 0.6) + offset for x in c]
def dist(a, b): return sum((x - y) ** 2 for x, y in zip(a, b))
def topk(q, vs, k=10): return sorted(range(len(vs)), key=lambda i: dist(q, vs[i]))[:k]
def recall(found, truth): return sum(len(set(f) & set(t)) / 10 for f, t in zip(found, truth)) / len(truth)

for offset in (0.0, 1.5):
    data = [sample(offset) for _ in range(N)]; queries = [sample(offset) for _ in range(NQ)]
    truth = [topk(q, data) for q in queries]
    # scalar quantization: per dimension, map [min, max] to 0..255 and keep one byte
    lo = [min(v[d] for v in data) for d in range(DIM)]; hi = [max(v[d] for v in data) for d in range(DIM)]
    def sq(v): return [round((x - lo[d]) / (hi[d] - lo[d]) * 255) if hi[d] > lo[d] else 0 for d, x in enumerate(v)]
    def unsq(c): return [lo[d] + c[d] / 255 * (hi[d] - lo[d]) for d in range(DIM)]
    sdata = [unsq(sq(v)) for v in data]
    err = sum(dist(v, w) for v, w in zip(data, sdata)) / N
    r_sq = recall([topk(q, sdata) for q in queries], truth)
    # binary quantization: keep only the sign of each value, compare by the number of differing bits (Hamming)
    def bits(v): return [1 if x > 0 else 0 for x in v]
    bdata = [bits(v) for v in data]
    def ham(a, b): return sum(x != y for x, y in zip(a, b))
    def btop(q, k): bq = bits(q); return sorted(range(N), key=lambda i: ham(bq, bdata[i]))[:k]
    r_bin = recall([btop(q, 10) for q in queries], truth)
    r_rr = recall([sorted(btop(q, 100), key=lambda i: dist(q, data[i]))[:10] for q in queries], truth)
    ones = sum(sum(b) for b in bdata) / (N * DIM)
    print(f"mean value shifted by {offset}: share of 1-bits {ones:.2f}")
    print(f"  SQ8: {DIM * 4} bytes -> {DIM} bytes, mean squared error {err:.5f} (mean squared length {sum(sum(x*x for x in v) for v in data)/N:.1f}), recall@10 {r_sq:.3f}")
    print(f"  binary: {DIM * 4} bytes -> {DIM // 8} bytes, recall@10 {r_bin:.3f}, after re-ranking 100 candidates with the exact vectors {r_rr:.3f}")
```

```text
mean value shifted by 0.0: share of 1-bits 0.52
  SQ8: 256 bytes -> 64 bytes, mean squared error 0.00356 (mean squared length 88.6), recall@10 0.984
  binary: 256 bytes -> 8 bytes, recall@10 0.268, after re-ranking 100 candidates with the exact vectors 1.000
mean value shifted by 1.5: share of 1-bits 0.90
  SQ8: 256 bytes -> 64 bytes, mean squared error 0.00367 (mean squared length 237.9), recall@10 0.996
  binary: 256 bytes -> 8 bytes, recall@10 0.200, after re-ranking 100 candidates with the exact vectors 0.892
```

SQ8 is nearly lossless here (recall 0.984 and 0.996, error 0.004) at one quarter of the bytes. Binary reduces 256 bytes to 8 and loses most of the ranking: recall 0.268 when the data are centred (52% of bits are 1), and 0.200 when the data are shifted so that 90% of bits are 1, because a sign bit that is almost always 1 carries almost no information. Re-ranking 100 candidates with the exact vectors repairs the centred case to 1.000 but only to 0.892 in the shifted case, because the shortlist itself had missed some of the true neighbours. The lesson of the second run is a precondition, not a recipe: binary quantization works on data whose values are balanced around zero, and Section 5 checks whether that holds for a real embedding model.

---

## 5. Practical CLI Workflows: Measure Every Index on One Corpus

Everything below needs `numpy` and `faiss-cpu` (version 1.16.1 here) and the matrices of Lesson 12: `D.npy` (50,000 vectors of 384 numbers, unit length), `Q.npy` (500 queries) and `gt100.npy` (the exact top 100 for each query, which is the ground truth for recall@10). Step 4 also needs the Qdrant binary of Lesson 12 and `qdrant-client` 1.21.0.

### Step 1: one table with bytes, recall, and build time

```python
import numpy as np, faiss, time, statistics, importlib.metadata as md
print("faiss-cpu", md.version("faiss-cpu"))
D = np.load("D.npy"); Q = np.load("Q.npy"); GT = np.load("gt100.npy"); N = len(D)
def rec(I, k=10): return np.mean([len(set(I[i, :k]) & set(GT[i, :k])) / k for i in range(len(I))])
def ms(index, n=100):
    best = []                                   # 5 passes over the same queries, median of each pass, keep the quietest pass
    for _ in range(5):
        ts = []
        for q in Q[:n]:
            t = time.perf_counter(); index.search(q[None], 10); ts.append(time.perf_counter() - t)
        best.append(statistics.median(ts) * 1000)
    return min(best)
rows = []
def report(name, bytes_per_vec, rcl, t_ms, build_s, note=""):
    rows.append((name, bytes_per_vec, rcl, t_ms, build_s))
    print(f"{name:<30} {bytes_per_vec:>8} {rcl:>10.3f} {t_ms:>9.3f} {build_s:>8.1f}  {note}", flush=True)
print(f"{'index':<30} {'bytes/vec':>8} {'recall@10':>10} {'ms/query':>9} {'build s':>8}")
faiss.omp_set_num_threads(4)
flat = faiss.IndexFlatIP(384); flat.add(D)
faiss.omp_set_num_threads(1)
report("Flat float32", 384 * 4, 1.0, ms(flat), 0.0)
# scalar quantisation, 8 bits per component
faiss.omp_set_num_threads(4); t = time.time(); sq = faiss.IndexScalarQuantizer(384, faiss.ScalarQuantizer.QT_8bit, faiss.METRIC_INNER_PRODUCT); sq.train(D); sq.add(D); bt = time.time() - t
faiss.omp_set_num_threads(1); _, I = sq.search(Q, 10); report("SQ8 (1 byte per component)", 384, rec(I), ms(sq), bt)
# product quantisation, exhaustive (no inverted file)
for m in (16, 48, 96):
    faiss.omp_set_num_threads(4); t = time.time(); pq = faiss.IndexPQ(384, m, 8, faiss.METRIC_INNER_PRODUCT); pq.train(D); pq.add(D); bt = time.time() - t
    faiss.omp_set_num_threads(1); _, I = pq.search(Q, 10); report(f"PQ{m}x8 (exhaustive)", m, rec(I), ms(pq), bt)
    if m == 48:
        _, I100 = pq.search(Q, 100)                                   # shortlist 100 by PQ, then re-rank with the exact float vectors
        I2 = np.array([I100[i][np.argsort(-(D[I100[i]] @ Q[i]))[:10]] for i in range(len(Q))])
        report("PQ48 shortlist 100 + exact re-rank", m, rec(I2), ms(pq) , bt, "(time is the PQ scan only; re-rank adds 100 dot products)")
        recon = pq.sa_decode(pq.sa_encode(D[:2000])); err = ((recon - D[:2000]) ** 2).sum(1).mean(); cs = (recon * D[:2000]).sum(1) / np.linalg.norm(recon, axis=1)
        print(f"   PQ48 reconstruction: mean squared error {err:.4f} per vector (unit-norm vectors have squared length 1), mean cosine to the original {cs.mean():.3f}")
# binary quantisation: the sign of each component, 384 bits = 48 bytes
bits = np.packbits(D > 0, axis=1); qbits = np.packbits(Q > 0, axis=1)
bi = faiss.IndexBinaryFlat(384); bi.add(bits)
_, Ib = bi.search(qbits, 10); t1 = []
for _ in range(5):
    pass_t = []
    for q in qbits[:100]:
        t = time.perf_counter(); bi.search(q[None], 10); pass_t.append(time.perf_counter() - t)
    t1.append(statistics.median(pass_t))
report("Binary sign bits (Hamming)", 48, rec(Ib), min(t1) * 1000, 0.0)
_, Ib100 = bi.search(qbits, 100)
I2 = np.array([Ib100[i][np.argsort(-(D[Ib100[i]] @ Q[i]))[:10]] for i in range(len(Q))])
report("Binary shortlist 100 + exact re-rank", 48, rec(I2), min(t1) * 1000, 0.0, "(time is the Hamming scan only)")
# inverted file with full vectors
faiss.omp_set_num_threads(4); t = time.time(); qz = faiss.IndexFlatIP(384); ivf = faiss.IndexIVFFlat(qz, 384, 1024, faiss.METRIC_INNER_PRODUCT); ivf.train(D); ivf.add(D); bt = time.time() - t
faiss.omp_set_num_threads(1)
sizes = np.array([ivf.invlists.list_size(i) for i in range(1024)])
print(f"   IVF1024 list sizes: min {sizes.min()}, median {int(np.median(sizes))}, max {sizes.max()}, empty lists {(sizes == 0).sum()}")
for npb in (8, 32):
    ivf.nprobe = npb; _, I = ivf.search(Q, 10); report(f"IVF1024,Flat nprobe={npb}", 384 * 4 + 8, rec(I), ms(ivf), bt)
# inverted file with product-quantised residuals
faiss.omp_set_num_threads(4); t = time.time(); qz2 = faiss.IndexFlatIP(384); ivfpq = faiss.IndexIVFPQ(qz2, 384, 1024, 48, 8, faiss.METRIC_INNER_PRODUCT); ivfpq.train(D); ivfpq.add(D); bt = time.time() - t
faiss.omp_set_num_threads(1)
for npb in (8, 32):
    ivfpq.nprobe = npb; _, I = ivfpq.search(Q, 10); report(f"IVF1024,PQ48 nprobe={npb}", 48 + 8, rec(I), ms(ivfpq), bt)
ivfpq.nprobe = 32; _, I100 = ivfpq.search(Q, 100)
I2 = np.array([[j for j in I100[i][np.argsort(-(D[np.maximum(I100[i], 0)] @ Q[i]))] if j >= 0][:10] for i in range(len(Q))])
report("IVF1024,PQ48 np=32 + re-rank 100", 48 + 8, rec(I2), ms(ivfpq), bt, "(re-rank needs the float vectors somewhere)")
```

```text
faiss-cpu 1.16.1
index                          bytes/vec  recall@10  ms/query  build s
Flat float32                       1536      1.000    14.402      0.0  
SQ8 (1 byte per component)          384      0.991    36.000      0.2  
PQ16x8 (exhaustive)                  16      0.306     1.614     20.0  
PQ48x8 (exhaustive)                  48      0.638    12.073     64.9  
PQ48 shortlist 100 + exact re-rank       48      0.989     9.257     64.9  (time is the PQ scan only; re-rank adds 100 dot products)
   PQ48 reconstruction: mean squared error 0.2757 per vector (unit-norm vectors have squared length 1), mean cosine to the original 0.851
PQ96x8 (exhaustive)                  96      0.798    21.740    111.5  
Binary sign bits (Hamming)           48      0.485     0.627      0.0  
Binary shortlist 100 + exact re-rank       48      0.908     0.627      0.0  (time is the Hamming scan only)
   IVF1024 list sizes: min 2, median 42, max 190, empty lists 0
IVF1024,Flat nprobe=8              1544      0.757     0.238     10.2  
IVF1024,Flat nprobe=32             1544      0.914     0.557     10.2  
IVF1024,PQ48 nprobe=8                56      0.569     0.223     74.6  
IVF1024,PQ48 nprobe=32               56      0.614     0.476     74.6  
IVF1024,PQ48 np=32 + re-rank 100       56      0.911     0.436     74.6  (re-rank needs the float vectors somewhere)
```

How to read it. The first column that matters is `bytes/vec`: flat is 1,536, SQ8 is 384, PQ with 48 pieces is 48, the sign bits are 48, IVFFlat is 1,544 (the vector plus an 8-byte id), and IVF with PQ is 56. The second is recall@10 against exact. SQ8 loses almost nothing (0.991). Plain PQ loses a lot: 0.306 with 16 bytes, 0.638 with 48 and 0.798 with 96, and its reconstruction of one vector has a mean cosine to the original of only 0.851. Sign bits at 48 bytes give 0.485. **None of those is a number you would ship alone.** The rows that matter are the shortlist rows: a shortlist of 100 taken from the 48-byte PQ scan and re-ranked with exact vectors reaches 0.989 recall, and the same shortlist from the sign bits reaches 0.908.

Two cautions about the rest. IVF depends on `nprobe`: IVFFlat reaches 0.757 at `nprobe` 8 and 0.914 at 32, and the version with PQ codes inside the lists reaches only 0.569 and 0.614, and 0.911 after re-ranking 100 candidates: that final number is almost the same as IVFFlat's 0.914 at the same `nprobe`, because re-ranking cannot recover a neighbour that sat in a list you never probed. The recall of an IVF-plus-compression index is limited by the IVF step first. And the `ms/query` column is not trustworthy. The flat scan took 6.9 ms in Lesson 13 and 14.4 ms here, on a machine other jobs were using, and SQ8 came out at 36 ms, slower than the flat scan, which I did not investigate; I therefore read the column only as a rough guide that the 48-byte binary scan and the IVF searches (0.2 to 0.6 ms) are much cheaper than the others, and draw no ratio from it. The `build s` column was measured with 4 threads under the same contention: PQ training grows with the number of pieces (20.0, 64.9 and 111.5 seconds for 16, 48 and 96) and IVF training was 10.2 seconds.

### Step 2: do the formulas match the files?

Serialise each index and divide by the number of vectors.

```python
import numpy as np, faiss, time
D = np.load("D.npy"); Q = np.load("Q.npy"); GT = np.load("gt100.npy"); N = len(D)
def rec(I, k=10): return np.mean([len(set(I[i, :k]) & set(GT[i, :k])) / k for i in range(len(I))])
faiss.omp_set_num_threads(4)
# 1. bytes of the serialised index, against the FAISS wiki formulas
def size(ix): return len(faiss.serialize_index(ix))
print("serialised size of each index (50,000 vectors, d=384) against the formula, bytes per vector")
rows = []
flat = faiss.IndexFlatIP(384); flat.add(D); rows.append(("IndexFlatIP", size(flat), 4 * 384))
sq = faiss.IndexScalarQuantizer(384, faiss.ScalarQuantizer.QT_8bit, faiss.METRIC_INNER_PRODUCT); sq.train(D); sq.add(D); rows.append(("SQ8", size(sq), 384))
pq = faiss.IndexPQ(384, 48, 8, faiss.METRIC_INNER_PRODUCT); pq.train(D); pq.add(D); rows.append(("PQ48x8", size(pq), 48))
bi = faiss.IndexBinaryFlat(384); bi.add(np.packbits(D > 0, axis=1)); rows.append(("Binary 384 bit", len(faiss.serialize_index_binary(bi)), 48))
ivfpq = faiss.IndexIVFPQ(faiss.IndexFlatIP(384), 384, 1024, 48, 8, faiss.METRIC_INNER_PRODUCT); ivfpq.train(D); ivfpq.add(D); rows.append(("IVF1024,PQ48", size(ivfpq), 48 + 8))
for n, s, f in rows: print(f"  {n:<16} {s:>12,} bytes = {s / N:>8.1f} per vector   formula {f} + shared tables")
shared = {n: s - f * N for n, s, f in rows}
print("  size minus formula x N (codebooks, centroids, headers):", {n: f"{v:,}" for n, v in shared.items()})
# 2. how big a shortlist does the re-rank need?
_, I400 = pq.search(Q, 400)
bits = np.packbits(Q > 0, axis=1); _, B400 = bi.search(bits, 400)
print("\nre-rank shortlist size against recall@10 (the shortlist comes from the compressed index, the final order from the exact vectors)")
print(f"{'shortlist':>10} {'PQ48':>8} {'binary':>8}")
for L in (10, 20, 50, 100, 200, 400):
    out = []
    for I in (I400, B400):
        I2 = np.array([I[i][:L][np.argsort(-(D[I[i][:L]] @ Q[i]))[:10]] for i in range(len(Q))]); out.append(rec(I2))
    print(f"{L:>10} {out[0]:>8.3f} {out[1]:>8.3f}")
# 3. how much training data does IVF need?
print("\nIVF1024,Flat: size of the training sample against recall@10 at nprobe 8 and 32, and the largest list")
rng = np.random.default_rng(0)
for ntrain in (2048, 10240, 30720, 50000):
    sample = D[rng.choice(N, ntrain, replace=False)]
    ix = faiss.IndexIVFFlat(faiss.IndexFlatIP(384), 384, 1024, faiss.METRIC_INNER_PRODUCT); ix.train(sample); ix.add(D)
    sizes = np.array([ix.invlists.list_size(i) for i in range(1024)]); r = []
    for npb in (8, 32):
        ix.nprobe = npb; _, I = ix.search(Q, 10); r.append(rec(I))
    print(f"  train {ntrain:>6} ({ntrain / 1024:>5.1f} per list): nprobe 8 {r[0]:.3f}, nprobe 32 {r[1]:.3f}, lists min {sizes.min()} median {int(np.median(sizes))} max {sizes.max()}, empty {(sizes == 0).sum()}")
```

```text
serialised size of each index (50,000 vectors, d=384) against the formula, bytes per vector
  IndexFlatIP        76,800,045 bytes =   1536.0 per vector   formula 1536 + shared tables
  SQ8                19,203,153 bytes =    384.1 per vector   formula 384 + shared tables
  PQ48x8              2,793,302 bytes =     55.9 per vector   formula 48 + shared tables
  Binary 384 bit      2,400,033 bytes =     48.0 per vector   formula 48 + shared tables
  IVF1024,PQ48        4,774,452 bytes =     95.5 per vector   formula 56 + shared tables
  size minus formula x N (codebooks, centroids, headers): {'IndexFlatIP': '45', 'SQ8': '3,153', 'PQ48x8': '393,302', 'Binary 384 bit': '33', 'IVF1024,PQ48': '1,974,452'}
```

The sizes match the formulas to the byte: 1,536.0, 384.1 and 48.0 bytes per vector for flat, SQ8 and the binary index. PQ and IVFPQ look larger than 48 and 56 only because of the shared tables, which the last line separates out: 393,302 bytes for PQ48 (the codebooks are 48 x 256 x 8 floats x 4 bytes = 393,216 bytes) and 1,974,452 for IVF1024,PQ48 (those codebooks plus 1,024 centroids x 384 floats x 4 bytes = 1,572,864). At 50,000 vectors the shared part is 14% of the PQ index, and at 100 million it is nothing. So the per-vector formulas of Section 3 are safe to plan with, and at small N you should add the fixed part.

### Step 3: how big a shortlist does the re-rank need?

The same script then re-ranked a shortlist of each size taken from the compressed index:

```text
re-rank shortlist size against recall@10 (the shortlist comes from the compressed index, the final order from the exact vectors)
 shortlist     PQ48   binary
        10    0.638    0.485
        20    0.832    0.651
        50    0.956    0.827
       100    0.989    0.908
       200    0.998    0.957
       400    1.000    0.982
```

This is the curve to measure before choosing a shortlist size. For PQ with 48 bytes it climbs fast and flattens: 10 candidates re-ranked is just the PQ answer (0.638), 50 gives 0.956, 100 gives 0.989, 200 gives 0.998 and 400 gives 1.000. For sign bits it is slower: 0.485 at 10, 0.908 at 100, 0.957 at 200, 0.982 at 400. The shortlist size is a cost you pay in exact distance computations per query and in fetches of full vectors; the table says a binary scan needs a shortlist about four times as long as PQ to reach the same recall on this corpus.

### Step 4: how much training data does IVF need?

```text
IVF1024,Flat: size of the training sample against recall@10 at nprobe 8 and 32, and the largest list
WARNING clustering 2048 points to 1024 centroids: please provide at least 39936 training points
  train   2048 (  2.0 per list): nprobe 8 0.691, nprobe 32 0.872, lists min 1 median 27 max 533, empty 0
WARNING clustering 10240 points to 1024 centroids: please provide at least 39936 training points
  train  10240 ( 10.0 per list): nprobe 8 0.731, nprobe 32 0.896, lists min 1 median 34 max 345, empty 0
WARNING clustering 30720 points to 1024 centroids: please provide at least 39936 training points
  train  30720 ( 30.0 per list): nprobe 8 0.740, nprobe 32 0.911, lists min 1 median 41 max 230, empty 0
  train  50000 ( 48.8 per list): nprobe 8 0.757, nprobe 32 0.911, lists min 1 median 44 max 175, empty 0
```

The FAISS wiki's rule is at least 30 and up to 256 training vectors per list, and the library itself prints a warning below 39 per centroid (39,936 points for 1,024 centroids), which is the first three rows. The effect on this corpus is real but moderate: with 2 vectors per list, recall at `nprobe` 8 was 0.691 and the largest list had 533 vectors (about twenty times the median of 27, so some queries scan a much larger list than others); with the full 50,000 (48.8 per list), recall was 0.757 and the largest list 175. No list was empty in any run. The measured cost of too little training data is therefore uneven list sizes and 6.6 points of recall at `nprobe` 8, not a crash, which is exactly why it goes unnoticed.

### Step 5: what a real vector database does when you turn quantization on

Qdrant 1.21.0, run locally (the binary of Lesson 12, no hosted service). The script creates one collection per setting, with the same HNSW parameters as before (`m` 16, `ef_construct` 100), uploads the 50,000 vectors, waits for the index, then searches with `hnsw_ef` 128 and compares each of the quantization search options with the exact top 10, on the first 200 of the 500 queries.

```python
import os, time, numpy as np, importlib.metadata as md
from qdrant_client import QdrantClient, models
print("qdrant-client", md.version("qdrant-client"))
c = QdrantClient(url="http://127.0.0.1:16333", prefer_grpc=False, timeout=300)
D = np.load("D.npy"); Q = np.load("Q.npy"); GT = np.load("gt100.npy")
STORE = "qx/s/collections"   # the storage path the Qdrant server was started with
configs = {
    "none": None,
    "scalar int8": models.ScalarQuantization(scalar=models.ScalarQuantizationConfig(type=models.ScalarType.INT8, quantile=0.99, always_ram=True)),
    "binary": models.BinaryQuantization(binary=models.BinaryQuantizationConfig(always_ram=True)),
    "product x16": models.ProductQuantization(product=models.ProductQuantizationConfig(compression=models.CompressionRatio.X16, always_ram=True)),
}
def rec(res_ids, k=10): return np.mean([len(set(r[:k]) & set(GT[i, :k])) / k for i, r in enumerate(res_ids)])
def dirsize(path, pat=None):
    tot = 0
    for root, _, files in os.walk(path):
        for f in files:
            if pat is None or pat in f: tot += os.path.getsize(os.path.join(root, f))
    return tot
for label, qc in configs.items():
    name = "q15_" + label.replace(" ", "_")
    if c.collection_exists(name): c.delete_collection(name)
    c.create_collection(name, vectors_config=models.VectorParams(size=384, distance=models.Distance.COSINE),
                        hnsw_config=models.HnswConfigDiff(m=16, ef_construct=100), quantization_config=qc,
                        optimizers_config=models.OptimizersConfigDiff(indexing_threshold=1000))
    t = time.time()
    for s in range(0, len(D), 1000):
        c.upsert(name, points=[models.PointStruct(id=i, vector=D[i].tolist()) for i in range(s, min(s + 1000, len(D)))], wait=True)
    t_up = time.time() - t; t = time.time()
    while True:
        info = c.get_collection(name)
        if info.indexed_vectors_count == info.points_count and str(info.status).lower().endswith("green"): break
        time.sleep(1)
        if time.time() - t > 900: break
    print(f"\n[{label}] upload {t_up:.0f} s, index wait {time.time() - t:.0f} s, status {info.status}, indexed {info.indexed_vectors_count}/{info.points_count}, segments {info.segments_count}", flush=True)
    base = os.path.join(STORE, name)
    qsz = dirsize(base, "quantized"); tot = dirsize(base)
    print(f"  files named quantized*: {qsz / 1e6:.1f} MB; whole collection directory: {tot / 1e6:.1f} MB", flush=True)
    def run(**sp):
        out = []; t = time.time()
        for q in Q[:200]:
            r = c.query_points(name, query=q.tolist(), limit=10, search_params=models.SearchParams(hnsw_ef=128, **sp))
            out.append([p.id for p in r.points])
        return out, (time.time() - t) / 200 * 1000
    if qc is None:
        r, ms = run(); print(f"  hnsw_ef 128: recall@10 {rec(r):.3f}  {ms:.1f} ms/query (client round trip included)", flush=True)
    else:
        r, ms = run(quantization=models.QuantizationSearchParams(ignore=True)); print(f"  quantization ignored:        recall@10 {rec(r):.3f}  {ms:.1f} ms", flush=True)
        r, ms = run(quantization=models.QuantizationSearchParams(rescore=False)); print(f"  codes only, no rescore:      recall@10 {rec(r):.3f}  {ms:.1f} ms", flush=True)
        for ov in (1.0, 2.0, 4.0):
            r, ms = run(quantization=models.QuantizationSearchParams(rescore=True, oversampling=ov)); print(f"  rescore, oversampling {ov}:    recall@10 {rec(r):.3f}  {ms:.1f} ms", flush=True)
```

The result, from `q15.log`:

```text
qdrant-client 1.21.0

[none] upload 76 s, index wait 3 s, status green, indexed 50000/50000, segments 8
  files named quantized*: 0.0 MB; whole collection directory: 4252.7 MB
  hnsw_ef 128: recall@10 0.997  37.9 ms/query (client round trip included)

[scalar int8] upload 46 s, index wait 4 s, status green, indexed 50000/50000, segments 8
  files named quantized*: 79.1 MB; whole collection directory: 5630.0 MB
  quantization ignored:        recall@10 0.995  29.3 ms
  codes only, no rescore:      recall@10 0.975  25.1 ms
  rescore, oversampling 1.0:    recall@10 0.995  21.2 ms
  rescore, oversampling 2.0:    recall@10 0.995  21.6 ms
  rescore, oversampling 4.0:    recall@10 0.995  20.9 ms

[binary] upload 47 s, index wait 3 s, status green, indexed 50000/50000, segments 8
  files named quantized*: 9.8 MB; whole collection directory: 6621.4 MB
  quantization ignored:        recall@10 0.995  26.1 ms
  codes only, no rescore:      recall@10 0.488  20.0 ms
  rescore, oversampling 1.0:    recall@10 0.855  21.9 ms
  rescore, oversampling 2.0:    recall@10 0.891  21.1 ms
  rescore, oversampling 4.0:    recall@10 0.928  21.6 ms

[product x16] upload 46 s, index wait 261 s, status green, indexed 50000/50000, segments 8
  files named quantized*: 14.5 MB; whole collection directory: 578.6 MB
  quantization ignored:        recall@10 0.994  34.5 ms
  codes only, no rescore:      recall@10 0.807  24.1 ms
  rescore, oversampling 1.0:    recall@10 0.990  30.4 ms
  rescore, oversampling 2.0:    recall@10 0.993  46.7 ms
  rescore, oversampling 4.0:    recall@10 0.994  29.5 ms
```

The script's own count of files named `quantized*` printed 79.1, 9.8 and 14.5 MB, which is about four times what the arithmetic predicts, and its directory totals were in gigabytes. I did not find out why (leftover segments awaiting deletion are my guess, unchecked). Counting the `quantized.data` files again afterwards, one per segment, gave the sizes that match the arithmetic:

```bash
for n in none scalar_int8 binary product_x16; do echo $n $(find qx/s/collections/q15_$n -name quantized.data -printf '%s\n' | awk '{s+=$1} END {print s, NR}'); done
```

```text
none 0
scalar_int8 19400000 7
binary 2400000 7
product_x16 4800000 7
```

That is 19.4 MB for scalar int8, 2.4 MB for binary and 4.8 MB for product x16, against 76.8 MB for the full vectors: 388, 48 and 96 bytes per vector (the scalar figure includes a little per-segment overhead over 384). Recall with the codes only was 0.975 for scalar, 0.807 for product and 0.488 for binary; and notice that the binary figure is almost the 0.485 that the sign-bit scan in Step 1 reached outside any database. With rescoring against the original vectors it was 0.995 for scalar, 0.990 to 0.994 for product, and 0.855, 0.891 and 0.928 for binary at oversampling 1, 2 and 4. Three honest limits on these numbers. The latency column printed includes the Python client and an HTTP round trip and moved by 20 to 47 ms between identical settings on a busy machine, so I make no timing claim from it. I did not establish how many candidates the oversampling factor produces in terms of the graph search (the documentation describes it as a multiplier on the requested limit), so read it as a knob, not as a shortlist length. And the product-quantized collection took 261 seconds to finish indexing, against 3 or 4 seconds for the others, which is the cost of its training and is worth knowing before you enable it on a collection that is rebuilt often. I use only the `quantized.data` sizes above for memory.

### Step 6: is a real embedding model centred, and does it matter?

Binary quantization depends on balanced signs. Two checks on the real vectors:

```python
import numpy as np, faiss
D = np.load("D.npy"); Q = np.load("Q.npy"); GT = np.load("gt100.npy")
def rec(I, k=10): return np.mean([len(set(I[i, :k]) & set(GT[i, :k])) / k for i in range(len(I))])
pos = (D > 0).mean(axis=0)
print(f"share of vectors with a positive value, per dimension: min {pos.min():.3f}, median {np.median(pos):.3f}, max {pos.max():.3f}")
print(f"dimensions where fewer than 10% or more than 90% of vectors are positive: {int(((pos < .1) | (pos > .9)).sum())} of 384")
mu = D.mean(axis=0); print(f"norm of the mean vector: {np.linalg.norm(mu):.3f} (each vector has norm 1)")
def binary_recall(Dm, Qm):
    bi = faiss.IndexBinaryFlat(384); bi.add(np.packbits(Dm > 0, axis=1)); _, I = bi.search(np.packbits(Qm > 0, axis=1), 10); return rec(I)
print(f"binary recall@10, sign of the raw value:         {binary_recall(D, Q):.3f}")
print(f"binary recall@10, sign after subtracting the mean: {binary_recall(D - mu, Q - mu):.3f}")
shift = np.full(384, 0.05, dtype=np.float32)
print(f"binary recall@10, vectors shifted by +0.05 in every dimension, not centred: {binary_recall(D + shift, Q + shift):.3f}")
print(f"binary recall@10, same shift, then centred again:                          {binary_recall(D + shift - (D + shift).mean(0), Q + shift - (D + shift).mean(0)):.3f}")
```

```text
share of vectors with a positive value, per dimension: min 0.000, median 0.498, max 0.809
dimensions where fewer than 10% or more than 90% of vectors are positive: 2 of 384
norm of the mean vector: 0.228 (each vector has norm 1)
binary recall@10, sign of the raw value:         0.485
binary recall@10, sign after subtracting the mean: 0.496
binary recall@10, vectors shifted by +0.05 in every dimension, not centred: 0.298
binary recall@10, same shift, then centred again:                          0.498
```

For this model the signs are already balanced: the median dimension is positive in 49.8% of vectors and only 2 of 384 dimensions are positive in under 10% or over 90% of them. Subtracting the mean helped by 1.1 points (0.485 to 0.496), a small gain. But a constant shift of 0.05 in every dimension, which is small against the unit-length vectors, dropped recall to 0.298 and centring brought it back to 0.498. So the precondition is real, it is satisfied here, and it is a property of the model that you check rather than assume. Embeddings from another model may behave differently and I did not test one.

---

## 6. Going Deeper: Choosing, and What the Sources Say

**The FAISS guidance.** The FAISS wiki page on choosing an index gives the starting point for `nlist` as between `4*sqrt(N)` and `16*sqrt(N)`, which is 894 to 3,578 for the 50,000 vectors here and 4,000 to 16,000 for a million, and says a training set of 30 to 256 points per list is the usual range. For one to ten million vectors it suggests an IVF with an HNSW quantizer on top (`IVF65536_HNSW32`) so that finding the nearest centroids is itself fast. The wiki's "faster search" page notes that `nprobe` defaults to 1 and that search time grows roughly linearly with it, which fits Lesson 13's IVF curve (0.405 recall at 1 probe, 0.952 at 64). The per-vector byte formulas used in Section 3 are on the "Faiss indexes" page, and Step 2 confirmed them on real files.

**What Qdrant's quantization guide says.** As I read the Qdrant quantization guide this session: scalar quantization to int8 gives a four-times memory reduction with an error that is "usually less than 1%"; binary quantization gives a 32-times reduction and, in the guide's words, up to a 40-times speed-up, and is efficient only for vectors of high dimension whose values are centred (the guide reports lower accuracy with rescoring for a 512-dimension model than for a 3,072-dimension one); product quantization compresses furthest (up to 64 times) but is not SIMD-friendly, so it is slower than scalar and loses more accuracy; rescoring against the original vectors and an oversampling factor are the two controls for recovering recall. I did not reproduce the guide's accuracy figures, because they depend on its embedding models. What I reproduced is the shape: scalar costs little, binary costs a lot without rescoring, and product sits between them, in Step 5. The 32 times for binary is the per-vector arithmetic of Step 5 (384 floats to 48 bytes); it is not a claim about total memory, which still includes the graph and the payloads.

**Quantization inside the index, not around it.** Everything in this lesson compresses vectors and then searches them exhaustively or by cell. The graph and quantization compose: the Qdrant collections above kept their HNSW graph and turned quantization on beside it. Two research systems go further and are worth knowing by name. ScaNN (Guo and others, arXiv 1908.10396) changes the quantization objective itself: its anisotropic vector quantization weights quantization error unequally by direction (as I read the abstract, error parallel to the data point counts for more than error orthogonal to it, because that is what moves inner-product rankings), which is a change to how the codebook is trained, not to the search. DiskANN (Subramanya and others, NeurIPS 2019) keeps a graph (called Vamana) on SSD with compressed vectors in memory, and its abstract reports indexing a billion-point collection on a single 64 GB workstation, with over 5,000 queries per second at under 3 ms mean latency and recall above 95% (1-recall@1) on SIFT1B using 16 cores, and holding 5 to 10 times more points per node than HNSW or NSG at high recall. Those figures are the authors' on their hardware and data; I read the abstract and did not run either system.

**The original PQ paper.** Product quantization is from Jegou, Douze and Schmid, "Product quantization for nearest neighbor search", IEEE TPAMI 33(1), 2011, pages 117 to 128 (DOI 10.1109/TPAMI.2010.57). I could not open the paper's text this session, so I took its details from the citation only and verified the mechanism by running it: the codebooks per piece, the asymmetric distance tables and the byte counts above are all things I ran, not things I read in the paper.

**What the previous version of this lesson said and I could not support.** It contained an incident story about a "ten times latency spike from an un-cached PQ lookup table"; it was invented and has been removed. It said SQ8 gives under 1% recall loss in all cases, which is a claim about someone else's data (here the measured loss was 0.9 points at recall@10, 0.991, and Qdrant's guide says "usually less than 1%"); it said binary quantization on 1,536-dimension vectors from a named commercial model gives recall under 15% unless the data are centred, which I could not reproduce because I did not use that model: on this corpus the raw signs gave 0.485 and centring helped by 1.1 points. And it gave a table of FP16 and PQ recall losses with no source. None of those numbers appears here.

**How to choose.**

| Situation | Reasonable first design | Why |
|---|---|---|
| Fits in RAM, a few million vectors | HNSW on full vectors | Best recall and speed (Lesson 14); compression buys nothing you need |
| Fits, but memory is the cost | Scalar int8 with HNSW | A quarter of the vector bytes for about a point of recall (Steps 1 and 5) |
| Does not fit | IVF or HNSW over PQ or binary codes, with exact vectors on SSD for the re-rank | Compressed copy in RAM, shortlist re-ranked from disk |
| Must be rebuilt often | Avoid PQ training in the loop | PQ training took 65 s here in FAISS and 261 s in Qdrant at 50,000 vectors |
| Inner-product ranking at the top matters | Re-rank always | Codes alone gave 0.64 (PQ48) or 0.49 (sign bits) |

---

## 7. Hands-On Lab: Break the Quantizer

**Goal.** By the end you will have changed a codebook and watched the error move, measured recall as a function of the shortlist on your own run, and checked whether your own embedding model is centred.

**Setup.** Step 1 is the standard library (Run button). Steps 2 to 4 need `numpy`, `faiss-cpu` and the matrices of Lesson 12, or any matrix of unit-length vectors and a set of queries.

### Step 1: the hand-made quantizer

Run the program of Section 3 and note the table sums for `a` and `d`.

### Change one thing and predict

Change the second codebook's second centroid from `(2, 0)` to `(1.8, 0.2)` (the line `(0, 0), (2, 0), (0, 2), (2, 2)` becomes `(0, 0), (1.8, 0.2), (0, 2), (2, 2)`). **Predict** the new squared errors of `a` and `d`, whether `a` and `d` still tie, and what happens to the ranking of `a` against `d` for the query.

<details>
<summary>Answer</summary>

Vector `a`'s second piece `(1.8, 0.2)` now sits exactly on a centroid, so its squared error falls from 0.10 to 0.02. Vector `d`'s second piece is `(2.1, 0.3)`; the nearest centroid is still the changed one, `(1.8, 0.2)`, at squared distance 0.10, the same as it was to `(2, 0)`, so `d`'s error stays at 0.14. Both vectors still have the code `[1, 1]`, so they still tie, now at 0.10 in the table sum (the second table's entry for centroid 1 falls from 0.1 to 0.02, the first stays 0.08), while their exact distances remain 0.04 and 0.24. Making one codebook fit one vector better did not separate it from its neighbour: only a code that differs can. That is why codes alone cannot order vectors that fall in the same cell, and why a better quantizer reduces the average error but a re-rank is still needed for the top of the list.
</details>

### Step 2: the measured table

Run Section 5, Step 1 on your own corpus (or at least the SQ8, PQ and binary rows). Record bytes per vector, recall@10, and the reconstruction error of PQ. Check that your bytes per vector agree with the formulas.

### Step 3: the shortlist

Run the shortlist loop from Section 5, Steps 2 and 3 (it is in the same script). For PQ and for sign bits, find the smallest shortlist that gives recall of at least 0.98 on your data. How does it compare with 100 and 400 here?

### Step 4: centring

Run Section 5, Step 6 on your embeddings. How balanced are your signs? What does a shift of 0.05 do to your binary recall?

### Stretch

Combine IVF and PQ yourself: train IVF with 256 lists, build a PQ with 48 pieces on the residuals (`faiss.IndexIVFPQ` does this), and plot recall against `nprobe` with and without a re-rank of 100. At which `nprobe` does the re-rank stop helping? No solution is given.

### What you should have noticed

Memory fell by factors of 4 (SQ8) to 32 (sign bits) while recall behaved very differently: SQ8 lost 0.9 points, PQ with 48 bytes lost 36, sign bits lost 51. A shortlist of 100 re-ranked with exact vectors restored 0.989 and 0.908. IVF compounded the loss, and the recall of a combined index could not exceed that of its IVF step. And the table of the formulas was right to the byte, but the real total included shared tables and, for any re-rank, the full vectors stored somewhere else.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Will 100 million 1,536-dimension vectors fit in 64 GB?</b></summary>

**Situation.** A team plans 100 million vectors of 1,536 numbers and a server with 64 GB of RAM.

**Question.** Which designs fit, and what else must be planned?

**Answer.** From the table of Section 3: flat float32 is 614.4 GB and SQ8 is 153.6 GB, so neither fits; PQ with 192 bytes per vector is 19.2 GB and IVF-PQ with the 8-byte id is 20.0 GB, which fit with headroom. A sign-bit copy is 19.2 GB as well. But compressed codes alone are not enough: on this corpus 48-byte PQ gave recall@10 of 0.638 and sign bits gave 0.485, and the fix was a re-rank (0.989 and 0.908 with a shortlist of 100), which needs the 614.4 GB of exact vectors on SSD or object storage and 100 random reads per query. Pass: a measured recall at the target shortlist on a sample of your own data, plus a plan for where the full vectors live. Fail: the plan assumes compression removes the need to store the originals.
</details>

<details>
<summary><b>Checkpoint 2: Recall stays at 0.91 however large the re-rank shortlist.</b></summary>

**Situation.** An IVF-PQ index with `nprobe` 32 reaches recall@10 of 0.911 after re-ranking 100 candidates. The team raises the shortlist to 1,000 and recall barely moves.

**Question.** Why, and what do you change?

**Answer.** The shortlist is taken only from the lists that were probed. In Section 5, Step 1, IVFFlat with exactly the same `nprobe` and no quantization at all reached 0.914, so 0.911 is already at the ceiling that the IVF step allows. A longer shortlist cannot return a neighbour from a list that was never scanned. The fix is more `nprobe` (or more lists probed per query, or a smaller `nlist`), measured against recall and cost, not a longer shortlist. Pass: recall rises with `nprobe`. Fail: recall is flat in both knobs, which would point to a problem in training (Step 4) or in the ground truth.
</details>

<details>
<summary><b>Checkpoint 3: Binary quantization worked on one model and failed on another.</b></summary>

**Situation.** A team enabled binary quantization with rescoring on a collection and recall was fine. After changing the embedding model, recall at the same settings fell sharply.

**Question.** What do you check first?

**Answer.** The share of positive values per dimension, as in Step 6: the sign bit only carries information when a dimension is positive for about half the vectors. For the model measured here the median dimension was positive in 49.8% of vectors, and a constant shift of 0.05 took recall from 0.485 to 0.298 (the toy of Section 4 went from 0.268 to 0.200 with 90% ones). If the new model's vectors are not centred, subtract the mean of a sample before quantizing, and re-measure recall at your oversampling factor; if the dimensionality also fell, expect the quantizer to have fewer bits to work with. Pass: balanced bits and recall at the gate with rescoring. Fail: bits skewed or recall below the gate, in which case use scalar quantization instead.
</details>

---

## Key takeaways

- **What does IVF do?** It partitions the vectors into `nlist` cells with k-means and scans only the `nprobe` closest cells; recall rises with `nprobe` (0.757 at 8 and 0.914 at 32 for 1,024 lists here) and cost rises with it.
- **What is product quantization?** It cuts each vector into `m` pieces and stores for each piece the id of the nearest of 256 centroids, so 384 floats (1,536 bytes) become 48 bytes, and searches with distance tables the query builds once.
- **How much recall do the quantizers lose?** On this corpus at recall@10: SQ8 0.991 (384 bytes), PQ with 48 bytes 0.638, sign bits 0.485 (48 bytes); Qdrant's codes-only recall was 0.975, 0.807 and 0.488 for scalar, product x16 and binary.
- **What does a re-rank recover?** A shortlist of 100 from the 48-byte PQ scan, re-ranked with exact vectors, gave 0.989, and from the sign bits 0.908; the shortlist sizes for 0.98 or better were about 100 (PQ) and 400 (sign bits).
- **Does compression remove the need for the full vectors?** No: it reduces what must be in RAM, and any re-rank needs the originals somewhere else, so a plan that stops at the table of compressed sizes is incomplete.
- **What limits an IVF plus compression index?** The IVF step: IVF with PQ codes and a re-rank of 100 reached 0.911, against 0.914 for IVFFlat at the same `nprobe`, so a longer shortlist cannot fix a list that was never probed.
- **Do the memory formulas hold?** Yes, to the byte on real files (1,536.0, 384.1 and 48.0 bytes per vector), plus a shared part (0.39 MB for the PQ codebooks, 1.57 MB for 1,024 IVF centroids) that matters only at small N.
- **When does binary quantization work?** When the values are balanced around zero: the model here was nearly balanced (median 49.8% positive), but a constant shift of 0.05 cut recall from 0.485 to 0.298, so check your own model instead of assuming.

## Glossary: terms in one line

- **IVF (inverted file)**: an index that partitions vectors into cells around k-means centroids and searches only the nearest cells.
- **nlist**: the number of cells (centroids) in an IVF index.
- **nprobe**: the number of cells scanned per query; the recall and cost dial of an IVF index.
- **quantization**: storing each vector in fewer bits by replacing it with a nearby point from a small set.
- **scalar quantization (SQ8)**: keeping each number as one of 256 levels, one byte per dimension.
- **product quantization (PQ)**: cutting a vector into `m` pieces and storing the id of the nearest centroid for each piece.
- **codebook**: the set of centroids for one piece; a code is a list of centroid ids.
- **asymmetric distance computation (ADC)**: scoring a query kept at full precision against stored codes through per-piece lookup tables.
- **binary quantization**: keeping only the sign of each number and comparing by Hamming distance.
- **Hamming distance**: the number of bit positions at which two bit strings differ.
- **re-ranking (rescoring)**: re-scoring a shortlist from a compressed index with the exact vectors to fix its order.
- **oversampling**: requesting more candidates than needed from the compressed index so the re-rank has something to choose from.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-26, except where noted.

- [Faiss wiki: Guidelines to choose an index](https://github.com/facebookresearch/faiss/wiki/Guidelines-to-choose-an-index), [Faiss indexes](https://github.com/facebookresearch/faiss/wiki/Faiss-indexes) and [Faster search](https://github.com/facebookresearch/faiss/wiki/Faster-search) - the `nlist` and training-set guidance, the per-vector byte formulas and the `nprobe` behaviour.
- [The Faiss library (Douze et al., 2024)](https://arxiv.org/abs/2401.08281) - the design of the indexes used here, including IVF and PQ.
- [Qdrant: Quantization guide](https://qdrant.tech/documentation/guides/quantization/) - scalar, binary and product quantization, rescoring and oversampling.
- [Accelerating Large-Scale Inference with Anisotropic Vector Quantization (ScaNN), Guo and others](https://arxiv.org/abs/1908.10396).
- [DiskANN: Fast Accurate Billion-point Nearest Neighbor Search on a Single Node (Subramanya and others, NeurIPS 2019)](https://papers.nips.cc/paper/2019/hash/09853c7fb1d3f8ee67a61b6bf4a7f8e6-Abstract.html) - the abstract was read, not the full paper.
- Jegou, Douze and Schmid, [Product quantization for nearest neighbor search](https://doi.org/10.1109/TPAMI.2010.57), IEEE TPAMI 33(1), 2011 - cited from its bibliographic record; the paper's text was not opened.
- Data and model: [fancyzhx/dbpedia_14](https://huggingface.co/datasets/fancyzhx/dbpedia_14) (CC BY-SA 3.0) and [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2).

---

## Next

Continue to **[16-metadata-filtering-and-hybrid-queries](../16-metadata-filtering-and-hybrid-queries/README.md)** for what happens to all of these indexes when a query must also satisfy a filter, and how to combine vector and keyword search.
