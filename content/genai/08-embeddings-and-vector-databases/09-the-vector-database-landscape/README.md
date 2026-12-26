# The Vector Database Landscape

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Choosing a Vector Store:**
> **Size the problem before you shop.** A vector store is a place that holds N vectors of d numbers, answers "which k are closest to this one" and, usually, "which of them also match this filter". Whether you need a separate server for that depends on three numbers you can compute in an afternoon: how many bytes the vectors take, how long an exact scan takes on your hardware, and how selective your filters are. Most first projects have fewer than a million vectors, where a scan takes tens of milliseconds and an extension to a database you already run is enough. Move to a dedicated engine when one of those numbers says you must, not because the diagram has more boxes.

---

After this lesson you can name the five places a vector index can live (a library in your process, an embedded store, an extension of a general database, a dedicated server, a managed service) and say what each one gives you and costs you, compute the memory of N vectors from first principles and check the number against a real index, measure how long an exact search takes on your machine as N grows (so you know the point at which you actually need an approximate index), explain why filtering after the search starves small tenants of results and what the alternatives do, and read a vendor's documentation page for the facts that decide a choice. Every number below was run on this machine or read from a vendor page on 2026-12-26, and the pages that do not state a fact are marked as such.

## 1. The question this lesson answers

Lessons 00 to 08 turned text into chunks and chunks into vectors with records. Now the vectors need a home. The market has dozens of names (FAISS, Chroma, pgvector, Qdrant, Weaviate, Milvus, Pinecone, and the vector features of search engines and document databases), and each one's documentation claims to be fast and scalable. So: what are the real categories, what separates them in practice, how do you decide between them with numbers instead of with a feature matrix, and what are the questions about filtering, durability and cost that the matrix leaves out?

---

## 2. Visual Mental Models: Five Homes and One Hard Problem

### Where does the index live?

```mermaid
flowchart TD
    A["Your application"] --> L["1. Library in your process: FAISS"]
    L -- "adds files and metadata" --> E["2. Embedded store: Chroma"]
    E -- "adds SQL, transactions, backups" --> X["3. Extension of a database: pgvector"]
    X -- "adds its own index engine and scaling" --> S["4. Dedicated server: Qdrant, Weaviate, Milvus"]
    S -- "adds operation by a vendor" --> M["5. Managed service: Pinecone and hosted offers"]
```

Moving down the list, the system gets more separate from your application. A library is a function call: no network, no durability, no filters unless you write them. An embedded store adds persistence and metadata but still lives and dies with your process. An extension puts vectors next to your other tables, with transactions, backups and SQL filters you already have. A dedicated server is built around the index and scales by itself, at the price of one more system to run and one more copy of the data to keep in sync. A managed service removes the operating but not the integration, and you pay for it by the hour or by the query.

### The hard problem: a filter and a nearest neighbour at once

```mermaid
flowchart TD
    Q["Query vector + filter: tenant = A"] --> P["Post-filter: take the top M, then drop what does not match"]
    Q --> R["Pre-filter: find the matching rows, then search only those"]
    Q --> I["In-search filter: the index walk checks the condition as it goes"]
    P --> P2["Fewer than k results when the filter is selective"]
    R --> R2["Exact over the subset: always k, but cost grows with the subset"]
    I --> I2["Always k if the index supports it, with its own recall risks"]
```

An index finds neighbours; a filter says which rows are eligible. How the two are combined is the single place where products differ most, and the place that fails silently: a query with a very selective filter returns two results instead of ten and nobody gets an error. Section 5 measures this.

### What the documentation says, as read on 2026-12-26

I opened one official page for each product (links in the sources). Where a page does not state a fact I say so, instead of filling it in from memory.

| Product | How it runs | License as stated | Index types the page names | Filtering as the page describes it |
|---|---|---|---|---|
| FAISS | a C++ library with Python wrappers, CPU and optional GPU | MIT | exact search, HNSW, NSG and compressed-code indexes | none described; no persistence, metadata or server features are described on the page |
| Chroma | run locally, self-host, or Chroma Cloud | Apache 2.0 | not stated on the page | metadata filtering, full-text and regex search, dense, sparse and hybrid search |
| pgvector | an extension of Postgres (the README says Postgres 15 and later) | PostgreSQL License (read from the LICENSE file) | HNSW and IVFFlat | ordinary `WHERE`; iterative index scans for filtered queries; exact indexes suit selective conditions |
| Qdrant | client-server: Managed Cloud, Hybrid Cloud, Private Cloud, Open Source | not stated on the page | HNSW | payload indexes extend the HNSW graph so that filters apply during the search |
| Weaviate | Weaviate Cloud, Docker, Kubernetes, or embedded from Python or JS | not stated on the page | not stated on the page | hybrid search is described; how structured filters combine with vector search is not on that page |
| Milvus | Milvus Lite (a Python library), Standalone (one Docker image), Distributed (Kubernetes) | Apache 2.0 | HNSW, IVF, FLAT, SCANN, DiskANN, and a GPU index (CAGRA) | vectors searched "together with structured metadata" |
| Pinecone | a service; Bring Your Own Cloud is also described | not stated on the page | not stated on the page | metadata filters, with namespaces to keep tenants apart |

Two cautions follow from the table. A cell that says "not stated on the page" does not mean the feature is absent; it means that this page, which I read, did not say. And the Milvus page makes performance claims ("outperforms other vector databases by 2-5x", citing a benchmark, and 30 to 70 percent better than FAISS and HNSWLib) without giving the hardware, data or parameters on that page; they are the vendor's claims, and I did not reproduce them.

---

## 3. Worked Example: Sizing Before Shopping

> [!NOTE]
> **A constructed scenario, not a real incident.** The three projects are made up. The arithmetic is exact, the 1.1 factor for an HNSW index is the one measured in Section 5, and the machine is a 16 GB server.

**Project A: a handbook assistant.** 40,000 chunks of the all-MiniLM-L6-v2 model (d = 384, float32). Raw bytes: 40,000 x 384 x 4 = 61.4 MB. Even with an index of 1.1 times the raw size that is 0.07 GB. Section 5 measures an exact scan of 50,000 such vectors at about 6 ms per query. Nothing here calls for a server: an in-process library or an embedded store is enough, and the question is only where the vectors survive a restart.

**Project B: a product catalogue.** 2,000,000 items, d = 768. Raw bytes 6.14 GB, 6.76 GB with an index. That fits in 60 percent of 16 GB (9.6 GB), which leaves 40 percent for the operating system, the application and spikes. But a second copy of it for a replica is 13.52 GB, and then it does not fit. In float16 (half the bytes per value) the same vectors take 3.07 GB, which does fit twice. The decision here is about memory, replicas and filters, not about the algorithm.

**Project C: a web-scale crawl.** 500 million vectors, d = 1,024. Raw bytes 2,048 GB. No single machine of 256 GB holds it in float32, so the design must shard across machines, compress the vectors, or keep part of the index on disk. This is the only one of the three where a distributed engine is forced by arithmetic.

**What goes wrong, and the fix.** The flaw in choosing by feature lists is that it ignores these three numbers and the choice is then driven by the demo. The fix is the order of questions: (1) how many bytes (arithmetic, Section 4), (2) how long does an exact scan take for your N on your hardware (measure, Section 5), (3) how selective are your filters (look at your data and measure, Section 5), and only then (4) which of the five homes meets those numbers with the operations your team can carry. The programs in Section 4 compute the first and simulate the third; Section 5 measures all three on this machine.

---

## 4. Runnable Python Example: Sizing and the Filter Trap

Both programs use only the standard library, so the Run button works. The first prints the sizing of Section 3. Replace the scenarios with your own.

```python
# Sizing before choosing. All inputs are assumptions you replace with your own; the scenarios are CONSTRUCTED.
GB = 1e9

def raw_bytes(n, d, bytes_per_value=4):
    return n * d * bytes_per_value

def plan(name, n, d, ram_gb, bytes_per_value=4, index_factor=1.1, copies=1):
    raw = raw_bytes(n, d, bytes_per_value)
    need = raw * index_factor * copies
    fits = need <= ram_gb * GB * 0.6          # leave 40 percent of the memory to the operating system, the application and spikes
    print(f"{name:34} n={n:>11,} d={d:>4}  raw {raw / GB:8.2f} GB  with index x{index_factor}, copies={copies}: {need / GB:8.2f} GB  "
          f"{'fits' if fits else 'does NOT fit'} in 60% of {ram_gb} GB")

plan("handbook assistant", 40_000, 384, 16)
plan("one product catalogue", 2_000_000, 768, 16)
plan("same catalogue, one replica", 2_000_000, 768, 16, copies=2)
plan("same catalogue in float16", 2_000_000, 768, 16, bytes_per_value=2)
plan("web-scale crawl", 500_000_000, 1024, 256)
print("\nthe 1.1 is the HNSW overhead measured in this lesson (1.09 x the raw vectors for M = 16); other indexes differ")
```

**Output:**

```text
handbook assistant                 n=     40,000 d= 384  raw     0.06 GB  with index x1.1, copies=1:     0.07 GB  fits in 60% of 16 GB
one product catalogue              n=  2,000,000 d= 768  raw     6.14 GB  with index x1.1, copies=1:     6.76 GB  fits in 60% of 16 GB
same catalogue, one replica        n=  2,000,000 d= 768  raw     6.14 GB  with index x1.1, copies=2:    13.52 GB  does NOT fit in 60% of 16 GB
same catalogue in float16          n=  2,000,000 d= 768  raw     3.07 GB  with index x1.1, copies=1:     3.38 GB  fits in 60% of 16 GB
web-scale crawl                    n=500,000,000 d=1024  raw  2048.00 GB  with index x1.1, copies=1:  2252.80 GB  does NOT fit in 60% of 256 GB

the 1.1 is the HNSW overhead measured in this lesson (1.09 x the raw vectors for M = 16); other indexes differ
```

The handbook assistant is 0.07 GB. The catalogue fits once and not twice, and halving the bytes per value brings it back. The crawl is 2,253 GB with an index, nearly nine times the memory of its machine. The last line is the caveat on the factor: 1.1 is the overhead of one index type at one setting on one data set, measured below, and other indexes and settings differ, so replace it with a measurement for the index you will really use.

The second program models filtering after the search, the trap of Section 2. It is **constructed**: the filter label is independent of the vectors, so the top M of the whole collection is a random sample of the rows and each of them matches with probability equal to the share of matching rows. That is the most favourable case for post-filtering, because real filters are often correlated with the query (a tenant's questions are about that tenant's documents), which makes the top M richer in matching rows, and equally often anti-correlated, which makes it poorer.

```python
import random

# A CONSTRUCTED model of filtering after the search. The filter label is independent of the vectors, so the top M
# of the whole collection is a random sample of the rows, and each of its rows matches with probability = share.
rnd = random.Random(5)
K, N, QUERIES = 10, 100_000, 400

def after_filter(share, M):
    return min(K, sum(rnd.random() < share for _ in range(M)))

print(f"k={K}. Average results returned when the top M of the whole collection is filtered afterwards:")
print(f"{'rows that match':>16} " + " ".join(f"M={m:>5}" for m in (10, 50, 200, 1000)) + " | iterative: M doubles from 10 until k results: rounds, candidates examined")
for share in (0.5, 0.1, 0.01, 0.001):
    cells, rounds, seen = [], [], []
    for M in (10, 50, 200, 1000):
        cells.append(sum(after_filter(share, M) for _ in range(QUERIES)) / QUERIES)
    for _ in range(QUERIES):
        M, r = 10, 1
        while after_filter(share, M) < K and M < N:
            M, r = M * 2, r + 1
        rounds.append(r); seen.append(M)
    print(f"{share:15.1%} " + " ".join(f"{c:7.2f}" for c in cells) + f" | {sum(rounds) / QUERIES:5.1f} rounds, {sum(seen) / QUERIES:9,.0f} candidates")
```

**Output:**

```text
k=10. Average results returned when the top M of the whole collection is filtered afterwards:
 rows that match M=   10 M=   50 M=  200 M= 1000 | iterative: M doubles from 10 until k results: rounds, candidates examined
          50.0%    5.03   10.00   10.00   10.00 |   2.4 rounds,        29 candidates
          10.0%    0.99    5.21   10.00   10.00 |   4.7 rounds,       141 candidates
           1.0%    0.11    0.50    1.83    8.55 |   8.0 rounds,     1,370 candidates
           0.1%    0.01    0.04    0.21    1.00 |  11.4 rounds,    14,285 candidates
```

When half the rows match, taking the top 50 and filtering is enough for 10 results. When 1 percent match, the top 50 yields 0.50 results on average, the top 200 yields 1.83, and even the top 1,000 yields only 8.55. When 0.1 percent match, the top 1,000 yields 1.00. The last column is the repair that several systems offer, iterative scans: keep doubling M until k results survive. It always ends with k results (unless the filter matches fewer than k rows), but at a cost: at 1 percent matching it needs 8.0 rounds and examines 1,370 candidates on average, and at 0.1 percent 11.4 rounds and 14,285 candidates, which is 14 percent of the collection for a query that wanted ten rows. A filter that selective is the case where scanning the matching rows exactly is cheaper than any index walk.

---

## 5. Practical CLI Workflows: Memory, Scan Time and Filters on This Machine

These ran on this machine on 2026-12-26 with Python 3.13.14, `numpy` 2.5.5 and `faiss-cpu` 1.16.1 (the `hnswlib` package would not build here because no C++ compiler is installed, so it is not used). The vectors are random unit vectors of dimension 384, which is right for memory and for the time of an exact scan (which does not depend on the values) and wrong for any statement about the recall or the speed of an approximate index (which depends on the data: lessons 13 to 15). The machine has 16 logical CPUs and other work was running on it, so repeat runs vary by 20 to 30 percent. These are plain blocks because they need the libraries.

### Step 1: how many bytes, and what an index adds

```python
import faiss, numpy as np, time

D = 384
print("raw vector bytes = N x d x bytes per value (float32 = 4, float16 = 2, int8 = 1)")
print(f"{'N':>12} | " + " | ".join(f"d={d:>4} f32" for d in (384, 768, 1536, 3072)) + " | d=384 f16 | d=384 int8")
for N in (10_000, 100_000, 1_000_000, 10_000_000, 100_000_000):
    cells = [N * d * 4 for d in (384, 768, 1536, 3072)] + [N * 384 * 2, N * 384]
    fmt = lambda b: f"{b / 1e9:8.2f} GB" if b >= 1e9 else f"{b / 1e6:8.1f} MB"
    print(f"{N:12,} | " + " | ".join(fmt(c) for c in cells))

# measured: a numpy array and two faiss indexes over 100,000 random vectors
rng = np.random.default_rng(0)
N = 100_000
X = rng.standard_normal((N, D), dtype=np.float32)
X /= np.linalg.norm(X, axis=1, keepdims=True)
print(f"\nnumpy array {N:,} x {D} float32: {X.nbytes:,} bytes (computed {N * D * 4:,})")
flat = faiss.IndexFlatIP(D); flat.add(X)
print(f"faiss IndexFlatIP serialised: {len(faiss.serialize_index(flat)):,} bytes")
t = time.perf_counter()
hnsw = faiss.IndexHNSWFlat(D, 16, faiss.METRIC_INNER_PRODUCT); hnsw.hnsw.efConstruction = 100; hnsw.add(X)
build = time.perf_counter() - t
size = len(faiss.serialize_index(hnsw))
print(f"faiss IndexHNSWFlat M=16 efConstruction=100 serialised: {size:,} bytes = {size / X.nbytes:.2f} x the raw vectors; built in {build:.1f} s")
```

**Output:**

```text
raw vector bytes = N x d x bytes per value (float32 = 4, float16 = 2, int8 = 1)
           N | d= 384 f32 | d= 768 f32 | d=1536 f32 | d=3072 f32 | d=384 f16 | d=384 int8
      10,000 |     15.4 MB |     30.7 MB |     61.4 MB |    122.9 MB |      7.7 MB |      3.8 MB
     100,000 |    153.6 MB |    307.2 MB |    614.4 MB |     1.23 GB |     76.8 MB |     38.4 MB
   1,000,000 |     1.54 GB |     3.07 GB |     6.14 GB |    12.29 GB |    768.0 MB |    384.0 MB
  10,000,000 |    15.36 GB |    30.72 GB |    61.44 GB |   122.88 GB |     7.68 GB |     3.84 GB
 100,000,000 |   153.60 GB |   307.20 GB |   614.40 GB |  1228.80 GB |    76.80 GB |    38.40 GB

numpy array 100,000 x 384 float32: 153,600,000 bytes (computed 153,600,000)
faiss IndexFlatIP serialised: 153,600,045 bytes
faiss IndexHNSWFlat M=16 efConstruction=100 serialised: 168,033,274 bytes = 1.09 x the raw vectors; built in 54.1 s
```

The table is arithmetic and agrees with what the machine holds: a numpy array of 100,000 x 384 float32 values is 153,600,000 bytes, exactly N x d x 4, and a flat FAISS index serialises to 153,600,045 bytes, 45 bytes of header. An HNSW index with M = 16 over the same vectors serialises to 168,033,274 bytes, 1.09 times the raw vectors, which is where the 1.1 of Section 3 comes from. It was built in 54.1 seconds on random data with `efConstruction` 100, which is the cost that a flat index does not have (random vectors are a hard case for graph building, so do not read 54 seconds as typical). Look also at the right-hand columns: float16 halves the table and int8 quarters it, at a price in accuracy that this lesson did not measure.

### Step 2: how long does an exact scan take?

For each N the program times a top-10 search by brute force with numpy (one query per call, and 100 queries per call) and with a flat FAISS index (one query, with all threads and with one).

```python
import numpy as np, time, faiss

D, K = 384, 10
rng = np.random.default_rng(1)
Q = rng.standard_normal((100, D), dtype=np.float32); Q /= np.linalg.norm(Q, axis=1, keepdims=True)


def topk(X, q):
    s = X @ q
    i = np.argpartition(-s, K)[:K]
    return i[np.argsort(-s[i])]


print(f"exact search on random unit vectors, d={D}, top {K}, float32; times are this machine (16 logical CPUs), median of 30 queries")
print(f"{'N':>8} {'raw MB':>8} | {'numpy 1 query':>14} {'numpy 100 queries/call':>23} | {'faiss Flat, all threads':>24} {'faiss Flat, 1 thread':>21}")
for N in (10_000, 50_000, 100_000, 250_000, 500_000):
    X = rng.standard_normal((N, D), dtype=np.float32); X /= np.linalg.norm(X, axis=1, keepdims=True)
    one = []
    for q in Q[:30]:
        t = time.perf_counter(); topk(X, q); one.append(time.perf_counter() - t)
    t = time.perf_counter(); S = Q @ X.T; np.argpartition(-S, K, axis=1)[:, :K]; batch = (time.perf_counter() - t) / len(Q)
    fl = faiss.IndexFlatIP(D); fl.add(X)
    ft, f1 = [], []
    for q in Q[:30]:
        t = time.perf_counter(); fl.search(q[None, :], K); ft.append(time.perf_counter() - t)
    faiss.omp_set_num_threads(1)
    for q in Q[:30]:
        t = time.perf_counter(); fl.search(q[None, :], K); f1.append(time.perf_counter() - t)
    faiss.omp_set_num_threads(faiss.omp_get_max_threads())
    print(f"{N:8,} {X.nbytes / 1e6:8.0f} | {np.median(one) * 1e3:11.2f} ms {batch * 1e3:20.2f} ms | {np.median(ft) * 1e3:21.2f} ms {np.median(f1) * 1e3:18.2f} ms")
```

**Output:**

```text
exact search on random unit vectors, d=384, top 10, float32; times are this machine (16 logical CPUs), median of 30 queries
       N   raw MB |  numpy 1 query  numpy 100 queries/call |  faiss Flat, all threads  faiss Flat, 1 thread
  10,000       15 |        1.09 ms                 0.74 ms |                  3.84 ms               4.32 ms
  50,000       77 |        5.85 ms                 3.11 ms |                 19.91 ms              23.47 ms
 100,000      154 |       10.59 ms                 6.24 ms |                 39.08 ms              36.65 ms
 250,000      384 |       17.20 ms                14.33 ms |                 88.44 ms              95.19 ms
 500,000      768 |       40.65 ms                23.62 ms |                172.52 ms             184.54 ms
```

At 100,000 vectors (154 MB) a single query takes 10.6 ms, and 6.2 ms each when 100 are sent in one call. At 500,000 (768 MB) it is 40.7 ms and 23.6 ms. The curve is roughly linear in N because an exact scan reads every byte once; the single-query numpy time is memory-bound, and the batch version does better by reusing the matrix across queries. The flat FAISS index with a single query was slower than numpy on this machine (39 ms at 100,000 against 10.6) whichever thread count was set; I did not investigate why, and it should not be read as a statement about FAISS in general. At 1,000,000 vectors (1.5 GB) a separate run gave 83.4 ms for one query and 53.5 ms each in a batch of 100:

```text
N=1,000,000: raw 1,536 MB; one query 83.4 ms; 100 queries in one call 53.5 ms each
```

The reading for a decision: if your collection is under about 100,000 vectors, one exact query costs about ten milliseconds on a laptop-class CPU, which most interactive applications can afford without any index at all. Between 100,000 and 1,000,000 the exact scan runs from about 10 to 80 ms, and what you need depends on the queries per second you must serve, since each query uses the cores for its whole duration. Above that, or when the latency budget is a few milliseconds, an approximate index starts to pay for its build time, its memory overhead and its recall risk (lessons 13 to 15).

### Step 3: what a filter does to the result count

The program takes 100,000 random vectors and 200 queries, computes the exact ranking, and for four filter shares (50, 10, 1 and 0.1 percent of rows matching) reports the average number of results (out of k = 10) after post-filtering the top M, and the number of results and the time per query when the matching rows are selected first and searched exactly.

```python
import numpy as np, time

D, N, K = 384, 100_000, 10
rng = np.random.default_rng(2)
X = rng.standard_normal((N, D), dtype=np.float32); X /= np.linalg.norm(X, axis=1, keepdims=True)
Q = rng.standard_normal((200, D), dtype=np.float32); Q /= np.linalg.norm(Q, axis=1, keepdims=True)
S = Q @ X.T                                        # exact scores of 200 queries against every vector
order = np.argsort(-S, axis=1)[:, :2000]           # the 2,000 best of every query, in rank order

print(f"{N:,} random unit vectors, 200 queries, k={K}. The filter is a random label that matches a share of the rows,")
print("independent of the vectors (the most favourable case for filtering after the search).")
print(f"{'rows that match':>16} | results after filtering the top M: " + "  ".join(f"M={m:>4}" for m in (10, 50, 200, 1000)) + " | filter first, then exact: results, ms/query")
for share in (0.5, 0.1, 0.01, 0.001):
    mask = rng.random(N) < share
    cells = []
    for M in (10, 50, 200, 1000):
        hits = mask[order[:, :M]].sum(axis=1)
        cells.append(f"{np.minimum(hits, K).mean():6.2f}")
    idx = np.flatnonzero(mask); sub = X[idx]
    t = time.perf_counter()
    got = []
    for q in Q:
        s = sub @ q
        got.append(min(K, len(idx)))
        np.argpartition(-s, min(K, len(idx) - 1))[:K]
    ms = (time.perf_counter() - t) / len(Q) * 1e3
    print(f"{share:15.1%} {len(idx):7,} rows | " + "  ".join(cells) + f" | {np.mean(got):5.2f}, {ms:6.2f} ms")
```

**Output:**

```text
100,000 random unit vectors, 200 queries, k=10. The filter is a random label that matches a share of the rows,
independent of the vectors (the most favourable case for filtering after the search).
 rows that match | results after filtering the top M: M=  10  M=  50  M= 200  M=1000 | filter first, then exact: results, ms/query
          50.0%  49,927 rows |   4.92   10.00   10.00   10.00 | 10.00,   8.56 ms
          10.0%  10,181 rows |   0.87    4.83    9.99   10.00 | 10.00,   2.94 ms
           1.0%     970 rows |   0.10    0.49    1.82    8.66 | 10.00,   0.18 ms
           0.1%      89 rows |   0.01    0.03    0.12    0.90 | 10.00,   0.04 ms
```

This is the real-array version of the constructed model, and the two agree (4.92 and 5.03 for a 50 percent filter at M = 10; 8.66 and 8.55 for 1 percent at M = 1,000). With 1 percent of rows matching, the top 10 gives 0.10 results and the top 1,000 gives 8.66. The pre-filtered exact search returns 10 results every time, and its time falls with the subset: 8.56 ms for 49,927 rows, 2.94 ms for 10,181, 0.18 ms for 970 and 0.04 ms for 89. So when the filter is very selective, the pre-filter plus an exact scan is both complete and the cheapest of the options. When the filter matches half the rows the exact scan over the subset costs nearly as much as over everything (8.56 ms against about 10 ms for the whole collection at this N), and an index is needed again. The crossover between "scan the subset" and "walk the index with the filter" is why products differ and why selectivity is a number to know about your own data.

### Step 4: read the documentation like a checklist

The table of Section 2 was filled from one official page per product. For your own decision, take each candidate and write down, from its documentation and with the page and the date, the answers to these questions, leaving blanks where the page is silent:

1. Which index types does it offer, and which distance functions (cosine, inner product, L2)?
2. How is a filter combined with the nearest-neighbour search, and what happens when the filter is very selective?
3. What are the durability and consistency guarantees: after a write returns, is the vector visible to the next query?
4. How is a tenant kept apart from another: a namespace, a collection, a filter, a database?
5. What is the maximum number of dimensions the index supports? For pgvector's README the numbers are 2,000 for `vector`, 4,000 for `halfvec` and 64,000 for `bit`.
6. What is the license, and what can you run yourself?

The pgvector README describes iterative index scans for filtered queries, which are the repair shown in Section 4, and gives `hnsw.ef_search` a default of 40 and `hnsw.max_scan_tuples` a default of 20,000. It also says that HNSW results are limited by the maximum number of tuples to visit: a filtered query can therefore return fewer rows than asked for when the scan limit is reached before enough rows pass the filter. Which version has which setting on by default is something to read from the server you run, and lesson 10 does that on a real Postgres.

---

## 6. Going Deeper: What the Choice Really Turns On

**Operations are the biggest cost.** A dedicated server is one more system to deploy, back up, secure, upgrade and monitor, and the data lives in two places (your database and the vector store) which must be kept consistent. An extension keeps one system and gets transactions and backups you already have, and in return shares CPU and memory with your other queries. An embedded store has the least to operate and the weakest story for several writers. A managed service moves most of the work to a vendor and adds a network hop, a bill and a dependency. None of these costs appears in a benchmark.

**Consistency decides how the application is written.** If a vector is not visible to queries right after the write returns, code that writes a document and then asks a question about it can fail intermittently. The Pinecone overview page I read does not state its consistency behaviour, so I make no claim about it: that is a question for its detailed documentation and for a write-then-query test of your own (write, query immediately, count the misses over 1,000 tries), which takes ten minutes and settles it for any store.

**Benchmarks are about somebody's data.** The vendor claims in Section 2 come without conditions on that page. A fair comparison needs your embeddings, your filter selectivity, your concurrency and a recall target set first: a fast index at 80 percent recall and a slower one at 99 percent are different products. Recall against an exact search is the measure (lesson 13), and without it a latency is not comparable.

**Quantization and dimension are levers on the same number.** Raw memory is N x d x bytes per value. Dropping from float32 to float16 or int8 divides it by 2 or 4, using fewer dimensions divides it by the ratio, and product quantization (lesson 15) goes much further, each at a cost in accuracy that you measure on your own queries. The table in Step 1 is the budget those levers work against.

**Exact search is a legitimate production choice.** The scan times of Step 2 are the argument. A system with 200,000 vectors, a few queries per second and a filter that selects a tenant's slice may be best served by a table in the database it already has, with an exact scan over the filtered rows. It has perfect recall, no tuning, nothing extra to run, and it keeps working when the filter changes.

**Sources of change.** Product features, licenses and prices change. Everything in the table of Section 2 is as read on 2026-12-26 and should be re-read before a decision, and no price appears in this lesson because I did not read one from an official page.

---

## 7. Hands-On Lab: Size, Scan and Filter

**Goal.** Decide, with numbers, which of the five homes your own project needs.

### Step 1: size your project

Edit `p1.py` with your own numbers and run it. For a reference, plan 5 million vectors of dimension 1,024 on a 32 GB machine, in float32 and in float16:

```text
5M vectors, d=1024                 n=  5,000,000 d=1024  raw    20.48 GB  with index x1.1, copies=1:    22.53 GB  does NOT fit in 60% of 32 GB
5M vectors, d=1024, float16        n=  5,000,000 d=1024  raw    10.24 GB  with index x1.1, copies=1:    11.26 GB  fits in 60% of 32 GB
```

The float32 version needs 22.53 GB against 19.2 GB available (60 percent of 32), so it does not fit. In float16 it needs 11.26 GB and does. Which would you choose, given that float16 has a cost in accuracy that you have not measured? Write down the test that would settle it.

### Step 2: your scan time

Run `v2_latency.py` with your own dimension (`D`) and your largest plausible N. Compare the single-query time with your latency budget and with the queries per second you must serve. If one query takes 40 ms and you need 100 queries per second, how many cores' worth of scanning is that? (Four: 100 x 0.040 s = 4 cores, ignoring everything else the machine does.)

### Step 3: your selectivity

For the filters your application will use, count the share of rows that match for a typical tenant or category. Locate it in the table of Step 3. At what share does post-filtering at M = 200 stop returning 10 results? (Between 10 percent, 9.99, and 1 percent, 1.82.)

### Step 4: the checklist

Fill the six questions of Section 5, Step 4 for two candidates from the documentation, with page and date, and mark every blank. Which blank would change your choice?

### Change one thing and predict

In `v2_latency.py` the numpy single-query time was 40.65 ms at N = 500,000. Predict the time at N = 1,000,000 before you read the next line.

<details>
<summary>Answer</summary>

83.4 ms in a separate run, a little more than double, and 53.5 ms each when 100 queries share one call (23.6 ms at 500,000). Linear growth is the first guess and it is close; both numbers are for one run on a laptop with other work running, so they are known only to within 20 to 30 percent. If you predicted more than a factor of three, you assumed a cliff somewhere between the two sizes; none showed up.
</details>

### Stretch

Build a table with the same columns as Section 2 for two products of your choice that are not in it (for instance a search engine with vector fields, or a document database), from their official pages, with the date, leaving blanks where the page is silent. No solution is given.

### What you should have noticed

- Raw memory is exact arithmetic (N x d x 4 bytes for float32) and an HNSW index with M = 16 added 9 percent on top of it.
- An exact scan of 100,000 vectors took about 10 ms, so below that size an index buys little.
- A selective filter applied after the search returns almost nothing, and applied before the search on an exact scan it is both complete and the cheapest.
- The documentation pages leave several decisive facts unstated (license, index types, consistency), and the checklist is how you find the blanks.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A dedicated vector server is proposed for 80,000 chunks.</b></summary>

**Situation.** The design review proposes a clustered vector database for a handbook assistant with about 80,000 chunks, d = 384.

**Question.** What do you check before agreeing?

**Answer.** The size and the scan time. 80,000 x 384 x 4 bytes is 123 MB, and an exact scan of 100,000 such vectors took about 10 ms on this machine, so one query costs well under that. Ask for the required queries per second and the latency budget: at 20 queries per second and 10 ms each, the scan uses 20 percent of one core. A pass for the simple option is that these numbers fit with a wide margin, and that filters are simple. A fail is a hard budget of a few milliseconds, many filters of high selectivity, or growth by a factor of 20, which should be written down with the date when the plan will be revisited.
</details>

<details>
<summary><b>Checkpoint 2: A small tenant gets few results or none.</b></summary>

**Situation.** Searches for a small customer return two or three results where ten were requested, with no error, and larger customers are fine.

**Question.** What is the likely cause and how do you confirm it?

**Answer.** The filter is applied after the nearest-neighbour search, or the index stops its scan before enough rows pass the filter. Confirm with a count: for a tenant with a given share of rows, run the query with and without the filter and compare the number of results returned with k. In this lesson a 1 percent share gave 0.10 results at M = 10, 1.82 at M = 200 and 8.66 at M = 1,000. The repairs are a filter inside the search (an engine that supports it), iterative scans with a stated limit, a separate collection or partition per tenant, or an exact scan over the tenant's rows when that is small. A pass is k results for every tenant in a test that includes the smallest one.
</details>

<details>
<summary><b>Checkpoint 3: The memory bill doubled after adding a replica.</b></summary>

**Situation.** A catalogue of 2 million vectors of dimension 768 ran fine on one 16 GB node, and a replica for availability now makes the nodes swap.

**Question.** What do you check, and what are the options?

**Answer.** The sizing arithmetic: 6.14 GB raw and 6.76 GB with an index fit once in 60 percent of 16 GB (9.6 GB), and two copies in one process (13.52 GB) do not. The check is the sizing program with `copies` set to what actually shares the machine. The options are a bigger node, a replica on its own node, float16 or int8 vectors if the accuracy loss measured on your queries is acceptable (float16 gives 3.38 GB with the index), fewer dimensions, or an index that keeps part of the data on disk (lesson 15). A pass is that the sum of all copies and indexes on a machine stays under the memory share you reserved for it.
</details>

---

## Key takeaways

- **What are the five homes of a vector index?** A library in your process, an embedded store, an extension of a database you run, a dedicated server and a managed service, in order of increasing separation from your application.
- **How many bytes do N vectors take?** N x d x bytes per value, exactly: 153,600,000 bytes for 100,000 vectors of 384 float32 values, and an HNSW index with M = 16 added 9 percent (168,033,274 bytes).
- **When is an index not needed?** When the scan is cheap enough: an exact top-10 search of 100,000 vectors of 384 numbers took about 10 ms on this machine and 500,000 took about 41 ms, so measure N, d and the latency budget first.
- **Why does filtering after the search lose results?** The top M of the whole collection holds few matching rows when the filter is selective: with 1 percent matching, the top 10 gave 0.10 results and the top 1,000 gave 8.66 of 10.
- **What is the cheapest answer to a very selective filter?** Select the matching rows first and scan them exactly: always 10 results, and 0.18 ms when 970 rows match.
- **What does a documentation page leave out?** Often the decisive facts: of seven pages read, the license, index types, filtering or consistency were not stated on at least four of them.
- **What decides the choice in the end?** Operations and consistency, which no benchmark shows, and a recall target measured on your own data.
- **What is a vendor benchmark worth?** Nothing until it states hardware, data, recall target and filter selectivity, and you have reproduced it.

## Glossary: terms in one line

- **vector store**: a system that stores vectors with ids and metadata and returns the nearest ones to a query.
- **embedded store**: a store that runs inside your process and keeps its data in files you point it at.
- **extension**: code added to an existing database, such as pgvector in Postgres, that gives it vector types and indexes.
- **post-filtering**: taking the top M by similarity and then dropping rows that do not match a condition.
- **pre-filtering**: selecting the matching rows first and then searching only those.
- **iterative scan**: repeating the index search with a larger candidate budget until enough rows pass the filter.
- **selectivity**: the share of rows that match a filter; a selective filter matches few.
- **exact (flat) search**: comparing the query with every vector, which has perfect recall and a cost linear in N.
- **replica**: a second copy of the data on another node, for availability or read capacity.

---

## Further Reading & Sources

All of these were opened for this lesson (2026-12-26). Where a page did not state a fact, the lesson says so.

- [pgvector README](https://github.com/pgvector/pgvector) and its [LICENSE](https://raw.githubusercontent.com/pgvector/pgvector/master/LICENSE) - dimension limits, index types, iterative scans, `hnsw.ef_search` and `hnsw.max_scan_tuples` defaults, PostgreSQL License.
- [FAISS on GitHub](https://github.com/facebookresearch/faiss) - library description, MIT license, index families.
- [Chroma introduction](https://docs.trychroma.com/docs/overview/introduction) - what Chroma stores and its three ways to run, Apache 2.0.
- [Qdrant overview](https://qdrant.tech/documentation/overview/) - collections, points, payload indexes that extend the HNSW graph, deployment options.
- [Weaviate documentation](https://docs.weaviate.io/weaviate) - deployment options and hybrid search.
- [Milvus overview](https://milvus.io/docs/overview.md) - Lite, Standalone and Distributed, index types, Apache 2.0, the vendor's own performance claims.
- [Pinecone overview](https://docs.pinecone.io/guides/get-started/overview) - namespaces, metadata filters, Bring Your Own Cloud.

---

## Next

Continue to **[10-pgvector-and-postgres](../10-pgvector-and-postgres/README.md)** to run the extension on a real Postgres, build both of its index types, and measure what the filter and the index do to each other.
