# Capstone Project: A Multi-Tenant Hybrid Search Service

> **Difficulty**: Advanced | **Estimated Time**: 120m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of the Capstone:**
> **A search service is finished when an automated check you wrote before tuning says it is, not when a demo query looks right.** Write the acceptance gate first (recall against exact search overall and per tenant, isolation, hit rates per query class, a latency bound), run it on the simplest design, and let each failing line tell you which lesson of this track to apply. A gate that your design passes only after you change the threshold is not a gate.

---

After this lesson you can assemble the pieces of this track (embeddings, an HNSW index, exact search, a tenant filter, BM25, rank fusion) into one small search service in Python; choose between exact and in-graph filtering per tenant with a planner whose rule you can state; route identifier-like queries so that fusion does not bury them; write an evaluation harness that measures recall against exact search, per-tenant recall, tenant isolation, hit rates on three query classes and latency percentiles; turn the measurements into an acceptance gate with an exit code; and read a failed gate back to the design change that fixes it. Everything measured here ran on this machine on 2026-12-26 on the 50,000-record corpus of Lesson 12 (384-dimension `all-MiniLM-L6-v2` vectors) with FAISS 1.16.1, `rank_bm25` 0.2.2 and NumPy 2.5.5.

## 1. The question this lesson answers

You have studied every part of a retrieval stack separately: what an embedding is, how to compare vectors, how to chunk and embed at scale, how exact and approximate search differ, how HNSW, IVF and quantization trade memory against recall, and how filters and hybrid queries behave. Put together, how do you know the whole is any good? What would you build, what would you measure, which numbers would you refuse to accept, and when a measurement fails, how do you find the part of the design to change?

The project here is deliberately small enough to run on one machine and to read in one sitting, and deliberately built from the decisions that the earlier lessons measured, so that every choice in it has a number behind it.

---

## 2. Visual Mental Models

### The service: one build path and one query path

```mermaid
flowchart TD
    R["Records: title, text, tenant"] --> E["Embed once with the same model as the queries"]
    E --> H["HNSW index over the vectors"]
    R --> B["BM25 index over the words"]
    H --> S["Search service"]
    B --> S
    S --> A["Answers for one tenant"]
```

Build once: embed every record, add the vectors to an HNSW index, build a BM25 index from the same text, and keep a map from each tenant to its record ids. Query: the service takes the query text, its embedding and an optional tenant, and returns the ten best record ids, all of which belong to that tenant.

### The query path: planner, two legs, router

```mermaid
flowchart TD
    Q["Query text, vector, tenant"] --> P["Planner: how many records may be answers?"]
    P -- "5,000 or fewer" --> X["Dense leg: exact scan of the tenant"]
    P -- "more than 5,000" --> G["Dense leg: filtered graph walk, wider for a larger share"]
    X --> F["Fuse with the keyword leg by RRF"]
    G --> F
    F --> RT["Router: a word found in at most 5 records? put the keyword hit first"]
    RT --> OUT["Top 10"]
```

Each box is a decision measured earlier: exact below a share, a wider walk above it (Lesson 16), RRF with `k = 60` over two pools of 100 (Lesson 16), and a router for the case RRF handles badly, a unique keyword match (Lesson 16, Step 4). The keyword leg is filtered inside itself by tenant, so the fusion only ever sees records the tenant may see.

### The harness: measure, compare, gate

```mermaid
flowchart TD
    M["Measure: recall, per-tenant recall, isolation, hit rates, latency"] --> G["Gate: each metric against a rule fixed in advance"]
    G -- "all pass" --> OK["Exit code 0"]
    G -- "any fail" --> NO["Exit code 1, with the failing lines"]
    NO --> FIX["Change the design, not the rule"]
    FIX --> M
```

The harness is the other half of the project. The service is a few dozen lines; the harness is what makes it possible to change those lines without guessing.

---

## 3. Worked Example: The Planner and the Gate, Decided on Paper First

Two decisions in the service are small enough to compute by hand, and both are worth writing as code you can run before any index exists. The program below uses only the standard library.

**The planner.** Given how many records a tenant owns, it either scans them exactly or walks the graph with a width that grows as the tenant's share falls. The threshold (5,000 records, a tenth of the corpus) and the width rule (`64 / share`, at most 2,560, at least the pool of 100) come from Lesson 16's measurements: exact scanning of a few thousand vectors is cheap and exact; in-graph search at a 10% filter needed `efSearch` 640 for recall 0.991, and at 50% a smaller one. They are a starting design, and the gate decides whether they are good enough on this data.

**The gate.** A list of rules, each with a metric, a direction and a threshold; the function returns the exit code that a CI job would see. The metrics in the two runs are constructed, not measured, to show what a gate is for: in run B one tenant regressed while the rest are fine.

```python
# The two small decisions at the heart of the capstone, standard library only: the filter planner and the acceptance gate.
N, EXACT_MAX, POOL = 50_000, 5_000, 100
def plan(n_allowed):
    """Few allowed records: scan them exactly. Many: walk the graph, widening the search as the share falls."""
    if n_allowed <= EXACT_MAX: return "exact scan", n_allowed
    share = n_allowed / N
    return "filtered graph", max(POOL, min(2560, int(64 / share)))
print(f"{'tenant records':>15} {'share':>7}  plan                work")
for n in (15131, 10208, 7440, 4953, 3899, 1888, 102):
    how, work = plan(n)
    print(f"{n:>15,} {n / N:>7.1%}  {how:<15}  " + (f"{work:,} distances, exact" if how == "exact scan" else f"efSearch {work}"))

RULES = [("recall@10 unfiltered", ">=", 0.95), ("worst tenant recall@10", ">=", 0.95), ("tenant isolation violations", "<=", 0), ("p95 ms", "<=", 250.0)]
def gate(metrics):
    failed = 0
    for name, op, thr in RULES:
        v = metrics[name]; ok = v >= thr if op == ">=" else v <= thr; failed += not ok
        print(f"  {name:<30} {v:>8.3f} {op} {thr:<6} {'PASS' if ok else 'FAIL'}")
    return 1 if failed else 0                       # the exit code a CI job would see
good = {"recall@10 unfiltered": 0.968, "worst tenant recall@10": 0.982, "tenant isolation violations": 0, "p95 ms": 121.0}
bad = dict(good, **{"worst tenant recall@10": 0.711})
print("\nrun A:"); print("  exit code", gate(good))
print("run B (one tenant regressed; the average would still look fine):"); print("  exit code", gate(bad))
```

```text
 tenant records   share  plan                work
         15,131   30.3%  filtered graph   efSearch 211
         10,208   20.4%  filtered graph   efSearch 313
          7,440   14.9%  filtered graph   efSearch 430
          4,953    9.9%  exact scan       4,953 distances, exact
          3,899    7.8%  exact scan       3,899 distances, exact
          1,888    3.8%  exact scan       1,888 distances, exact
            102    0.2%  exact scan       102 distances, exact

run A:
  recall@10 unfiltered              0.968 >= 0.95   PASS
  worst tenant recall@10            0.982 >= 0.95   PASS
  tenant isolation violations       0.000 <= 0      PASS
  p95 ms                          121.000 <= 250.0  PASS
  exit code 0
run B (one tenant regressed; the average would still look fine):
  recall@10 unfiltered              0.968 >= 0.95   PASS
  worst tenant recall@10            0.711 >= 0.95   FAIL
  tenant isolation violations       0.000 <= 0      PASS
  p95 ms                          121.000 <= 250.0  PASS
  exit code 1
```

Reading the planner table: the three biggest tenants (30.3%, 20.4% and 14.9% of the records) go to the graph, with `efSearch` 211, 313 and 430; the tenant at 9.9% (4,953 records) is just under the threshold and is scanned exactly, 4,953 distances; the smaller ones are cheaper still, 102 distances for the smallest. Reading the gate: run A passes, exit code 0. In run B the overall recall is the same 0.968 and the check on the **worst** tenant fails (0.711), so the exit code is 1. An average over tenants, or a recall measured with no filter, would not have shown it. This is why the gate in the full project measures every tenant separately.

---

## 4. The Service: One File, Read It Whole

The full service and harness are one Python file, below. They need `numpy`, `faiss-cpu` 1.16.1 and `rank_bm25` 0.2.2 and the files of Lesson 12 (`corpus.json`, `D.npy` and `Q.npy` for the corpus vectors and query vectors, `hq.json` and the three query-embedding files), so the Run button cannot run it; Section 5 gives the output of real runs. Read it in three parts: the `Engine` class (the service), the measurement blocks (the harness) and the `gates` list (the acceptance rules).

```python
"""A small search service over the 50,000-record corpus: dense HNSW + BM25, tenant filter with a planner, rank fusion with a router,
and an evaluation harness whose last step is an acceptance gate that exits 0 or 1.
Usage: python capstone.py [--ef=N]   (the service as designed; efSearch N for unfiltered queries, default 64)
       python capstone.py --naive    (a plain post-filter, ef 10, no router: the version the gate should reject)"""
import json, re, sys, time, numpy as np, faiss, importlib.metadata as md
from rank_bm25 import BM25Okapi
NAIVE = "--naive" in sys.argv
EF = next((int(a.split("=")[1]) for a in sys.argv if a.startswith("--ef=")), 64)
K, POOL, RRF_K = 10, 100, 60
EXACT_MAX = 5000          # a tenant with at most this many records is searched exactly
RARE_DF = 5               # a query word found in at most this many records makes the query "identifier-like"
print("faiss-cpu", md.version("faiss-cpu"), "rank_bm25", md.version("rank_bm25"), "numpy", np.__version__, "| mode:", "naive" if NAIVE else "designed")
tok = lambda s: re.findall(r"[a-z0-9]+", s.lower())

class Engine:
    def __init__(self, D, texts, tenant):
        self.D, self.tenant, self.N = D, tenant, len(D)
        t = time.time(); self.hnsw = faiss.IndexHNSWFlat(D.shape[1], 16, faiss.METRIC_INNER_PRODUCT)
        self.hnsw.hnsw.efConstruction = 100; self.hnsw.add(D); self.t_hnsw = time.time() - t
        t = time.time(); self.bm = BM25Okapi([tok(x) for x in texts]); self.t_bm = time.time() - t
        self.df = {}
        for d in self.bm.doc_freqs:
            for w in d: self.df[w] = self.df.get(w, 0) + 1                  # in how many records does each word occur?
        self.members = {int(c): np.flatnonzero(tenant == c) for c in np.unique(tenant)}
        self.selectors = {c: faiss.IDSelectorBatch(m.astype("int64")) for c, m in self.members.items()}
    def dense(self, qv, tenant=None, pool=POOL):
        """Returns (ids, how): the planner picks exact search for small tenants and a filtered graph walk, widened by 1/share, for large ones."""
        if tenant is None:
            p = faiss.SearchParametersHNSW(); p.efSearch = EF if not NAIVE else 10
            _, I = self.hnsw.search(qv[None], pool, params=p); return I[0].tolist(), "graph"
        m = self.members[tenant]
        if NAIVE:                                              # post-filter: fetch k, keep what belongs to the tenant
            p = faiss.SearchParametersHNSW(); p.efSearch = 10
            _, I = self.hnsw.search(qv[None], K, params=p); return [i for i in I[0] if self.tenant[i] == tenant], "post"
        if len(m) <= EXACT_MAX:
            return m[np.argsort(-(self.D[m] @ qv))[:pool]].tolist(), "exact"
        share = len(m) / self.N; p = faiss.SearchParametersHNSW(); p.sel = self.selectors[tenant]; p.efSearch = max(pool, min(2560, int(64 / share)))
        _, I = self.hnsw.search(qv[None], pool, params=p); return [i for i in I[0] if i >= 0], "filtered graph"
    def keyword(self, text, tenant=None, pool=POOL):
        b = self.bm.get_scores(tok(text))
        if tenant is not None: b = np.where(self.tenant == tenant, b, 0.0)
        order = np.argsort(-b)[:pool]; return order[b[order] > 0].tolist()     # documents that share no word with the query are not results
    def rare(self, text):
        df = [self.df[w] for w in tok(text) if w in self.df]; return bool(df) and min(df) <= RARE_DF
    @staticmethod
    def rrf(*lists, k=RRF_K):
        sc = {}
        for lst in lists:
            for r, d in enumerate(lst, start=1): sc[d] = sc.get(d, 0.0) + 1.0 / (k + r)
        return sorted(sc, key=lambda d: -sc[d])
    def search(self, text, qv, tenant=None, k=K):
        dn, _ = self.dense(qv, tenant); kw = self.keyword(text, tenant)
        if NAIVE: return dn[:k]
        fused = self.rrf(dn, kw)
        if self.rare(text) and kw:                              # identifier-like query: the keyword hit leads, fusion fills the rest
            fused = kw[:1] + [d for d in fused if d != kw[0]]
        return fused[:k]

# ---------------------------------------------------------------- data
corpus = json.load(open("corpus.json")); docs = corpus["docs"]; D = np.load("D.npy"); Q = np.load("Q.npy"); hq = json.load(open("hq.json"))
weights = np.array([.30, .20, .15, .10, .08, .06, .04, .03, .02, .01, .005, .003, .002])        # a synthetic tenant attribute, skewed on purpose
tenant = np.random.default_rng(17).choice(len(weights), size=len(D), p=weights / weights.sum())
eng = Engine(D, [f"{a} {b}" for a, b, _ in docs], tenant)
print(f"built: HNSW {eng.t_hnsw:.0f} s, BM25 {eng.t_bm:.0f} s; tenant sizes {sorted((len(m) for m in eng.members.values()), reverse=True)}")
metrics = {}
# 1. unfiltered recall@10 of the dense leg against exact search
truth = [set(np.argsort(-(D @ q))[:K].tolist()) for q in Q]
metrics["recall@10 unfiltered"] = float(np.mean([len(set(eng.dense(q)[0][:K]) & t) / K for q, t in zip(Q, truth)]))
# 2. recall inside every tenant, and the isolation check on the full search path
worst, viol, plans = 1.0, 0, {}
for c, m in eng.members.items():
    rs = []
    for qi in range(40):
        q = Q[qi]; t = set(m[np.argsort(-(D[m] @ q))[:K]].tolist())
        ids, how = eng.dense(q, c); plans[c] = how
        rs.append(len(set(ids[:K]) & t) / len(t) if t else 1.0)
        full = eng.search(corpus["queries"][qi][0], q, c); viol += int(any(tenant[i] != c for i in full))
    worst = min(worst, float(np.mean(rs)))
metrics["worst tenant recall@10"] = worst; metrics["tenant isolation violations"] = viol
print("plan chosen per tenant (largest first):", [plans[c] for c in sorted(eng.members, key=lambda c: -len(eng.members[c]))])
# 3. can every record be found by its own vector?
sample = np.random.default_rng(3).choice(len(D), 300, replace=False)
metrics["self-query hit@1"] = float(np.mean([eng.dense(D[i])[0][0] == i for i in sample]))
# 4. the three query classes, each method, no filter
T = np.load("title_emb.npy"); sel = json.load(open("title_sel.json"))
sets = {"rare word": (hq["rare"], np.load("hq_rare.npy")), "typos": (hq["typos"], np.load("hq_typos.npy")), "clean title": ([(i, docs[i][0]) for i in sel], T)}
print(f"\n{'query set':<12} {'method':<16} {'hit@1':>7} {'hit@10':>7}")
for name, (qs, E) in sets.items():
    res = {m: [] for m in ("dense", "keyword", "RRF", "service")}
    for (i, text), e in zip(qs, E):
        dn = eng.dense(e)[0]; kw = eng.keyword(text)
        res["dense"].append(dn[:K]); res["keyword"].append(kw[:K]); res["RRF"].append(eng.rrf(dn, kw)[:K]); res["service"].append(eng.search(text, e))
    for m, rr in res.items():
        print(f"{name:<12} {m:<16} {np.mean([r[:1] == [i] for r, (i, _) in zip(rr, qs)]):>7.3f} {np.mean([i in r for r, (i, _) in zip(rr, qs)]):>7.3f}")
    s = res["service"]; metrics[f"{name} hit@1"] = float(np.mean([r[:1] == [i] for r, (i, _) in zip(s, qs)])); metrics[f"{name} hit@10"] = float(np.mean([i in r for r, (i, _) in zip(s, qs)]))
# 5. latency of the whole service call (embedding of the query is not included: the vectors were embedded beforehand)
qs, E = sets["clean title"]; ts = []
for (i, text), e in list(zip(qs, E))[:200]:
    t = time.perf_counter(); eng.search(text, e, tenant=int(tenant[i])); ts.append((time.perf_counter() - t) * 1000)
metrics["p50 ms"], metrics["p95 ms"] = float(np.percentile(ts, 50)), float(np.percentile(ts, 95))
# ---------------------------------------------------------------- the acceptance gate
gates = [("recall@10 unfiltered", ">=", 0.95), ("worst tenant recall@10", ">=", 0.95), ("tenant isolation violations", "<=", 0), ("self-query hit@1", ">=", 0.99),
         ("rare word hit@1", ">=", 0.95), ("clean title hit@1", ">=", 0.97), ("typos hit@10", ">=", 0.40), ("p95 ms", "<=", 250.0)]
print(f"\n{'check':<30} {'measured':>9}   {'rule':<9} result")
failed = 0
for name, op, thr in gates:
    v = metrics[name]; ok = v >= thr if op == ">=" else v <= thr; failed += (not ok)
    print(f"{name:<30} {v:>9.3f}   {op} {thr:<6} {'PASS' if ok else 'FAIL'}")
print(f"(p50 {metrics['p50 ms']:.1f} ms)\nGATE {'PASSED' if not failed else 'FAILED: ' + str(failed) + ' check(s)'}")
sys.exit(1 if failed else 0)
```

Some choices in it need an explanation, because each is a decision, not a default.

- **The tenant attribute is synthetic.** The corpus has categories but no tenants, so the script assigns each record to one of 13 tenants with skewed weights (30% of records for the largest tenant down to 0.2% for the smallest: 15,131 to 102 records). That is on purpose: a multi-tenant system's tenants are not equal, and the planner has to be tested on both ends.
- **The keyword leg ignores records with a zero score.** A record that shares no word with the query is not a result. Lesson 16 showed that padding the pool with zero-score records changes a weighted fusion's answer, and for RRF it adds noise lists.
- **The router is the identifier rule.** If any query word occurs in at most 5 records of the corpus, the first keyword hit goes first and fusion orders the rest. Without it, RRF ties a unique keyword match with the top dense hit (Lesson 16, Step 4).
- **`--naive` is the design to reject.** It filters after the search (fetch 10, keep the tenant's records), uses `efSearch` 10 and has no router. It exists to prove the gate can fail.
- **Latency does not include the embedding of the query**, because the query vectors were embedded beforehand. A real service pays for one embedding call per query, and that is usually larger than everything measured here.

---

## 5. Practical CLI Workflows: Run the Gate, Read the Failures, Fix the Design

### Step 1: the first design, with `efSearch` 64

```bash
python capstone.py
```

```text
faiss-cpu 1.16.1 rank_bm25 0.2.2 numpy 2.5.5 | mode: designed
built: HNSW 2 s, BM25 1 s; tenant sizes [15131, 10208, 7440, 4953, 3899, 3031, 1888, 1458, 983, 533, 243, 131, 102]
plan chosen per tenant (largest first): ['filtered graph', 'filtered graph', 'filtered graph', 'exact', 'exact', 'exact', 'exact', 'exact', 'exact', 'exact', 'exact', 'exact', 'exact']

query set    method             hit@1  hit@10
rare word    dense              0.043   0.077
rare word    keyword            1.000   1.000
rare word    RRF                0.167   1.000
rare word    service            1.000   1.000
typos        dense              0.210   0.343
typos        keyword            0.067   0.140
typos        RRF                0.200   0.383
typos        service            0.190   0.383
clean title  dense              0.937   0.953
clean title  keyword            0.980   1.000
clean title  RRF                0.943   0.997
clean title  service            0.973   0.997

check                           measured   rule      result
recall@10 unfiltered               0.959   >= 0.95   PASS
worst tenant recall@10             0.982   >= 0.95   PASS
tenant isolation violations        0.000   <= 0      PASS
self-query hit@1                   1.000   >= 0.99   PASS
rare word hit@1                    1.000   >= 0.95   PASS
clean title hit@1                  0.973   >= 0.97   PASS
typos hit@10                       0.383   >= 0.4    FAIL
p95 ms                           110.832   <= 250.0  PASS
(p50 49.5 ms)
GATE FAILED: 1 check(s)
exit 1
```

Read the output from the bottom. The gate failed one check out of eight: `typos hit@10` was below 0.40. The rule had been written before the run (it is a floor a little below the best figure any method reached in Lesson 16, 0.457), and the design missed it. Every other line passed: recall against exact search 0.959, the worst tenant's recall 0.982, no record from another tenant in any answer, every sampled record found by its own vector, rare words ranked first for all of them, and a p95 latency within the bound.

The table above the gate says where the typos went. On the typo queries the dense leg alone found the target in the top 10 for 34.3% of queries, against 40.0% for the exact search of Lesson 12: a typo moves the query vector away from the target, the target sits in a less well-connected part of the neighbourhood, and an `efSearch` of 64 reaches it less often. Raising the dense leg's recall is the lever. A different lever, relaxing the rule to 0.35, would make the line pass and would change nothing about the service.

### Step 2: the same service with a wider search

```bash
python capstone.py --ef=256
```

```text
faiss-cpu 1.16.1 rank_bm25 0.2.2 numpy 2.5.5 | mode: designed
built: HNSW 4 s, BM25 2 s; tenant sizes [15131, 10208, 7440, 4953, 3899, 3031, 1888, 1458, 983, 533, 243, 131, 102]
plan chosen per tenant (largest first): ['filtered graph', 'filtered graph', 'filtered graph', 'exact', 'exact', 'exact', 'exact', 'exact', 'exact', 'exact', 'exact', 'exact', 'exact']

query set    method             hit@1  hit@10
rare word    dense              0.037   0.097
rare word    keyword            1.000   1.000
rare word    RRF                0.210   1.000
rare word    service            1.000   1.000
typos        dense              0.220   0.380
typos        keyword            0.067   0.140
typos        RRF                0.227   0.420
typos        service            0.210   0.420
clean title  dense              0.973   0.990
clean title  keyword            0.980   1.000
clean title  RRF                0.980   1.000
clean title  service            0.977   1.000

check                           measured   rule      result
recall@10 unfiltered               0.991   >= 0.95   PASS
worst tenant recall@10             0.982   >= 0.95   PASS
tenant isolation violations        0.000   <= 0      PASS
self-query hit@1                   1.000   >= 0.99   PASS
rare word hit@1                    1.000   >= 0.95   PASS
clean title hit@1                  0.977   >= 0.97   PASS
typos hit@10                       0.420   >= 0.4    PASS
p95 ms                           107.095   <= 250.0  PASS
(p50 47.5 ms)
GATE PASSED
exit 0
```

The gate passes and the exit code is 0. Dense recall against exact search rose from 0.959 to 0.991, the typo `hit@10` of the service from 0.383 to 0.420, and the clean-title `hit@1` from 0.973 to 0.977, while the p95 was 107 ms against 111 ms (single runs on a shared machine, so the difference is noise). The worst tenant's recall stayed at 0.982 in both runs because the per-tenant path (exact scans for the ten tenants at or below 4,953 records, a widened filtered walk for the three largest) does not use this setting.

The table above the gate is the lesson of the whole track in one view. On **rare words** keyword search finds the record every time (1.000), dense search almost never (0.037), plain RRF puts it in the top 10 every time but first only 21.0% of the time, and the service, with its router, ranks it first for all 300. On **typos** nothing exceeds 0.227 at rank 1: dense and RRF are nearly the same, keyword is worst (0.067) and the router gains nothing (service 0.210 against plain RRF 0.227, which is within the noise of 300 queries). On **clean titles** everything is at least 0.973; keyword and plain RRF are best at 0.980, and the service is at 0.977. A hybrid service is a way to be adequate on all three at once, not a way to be best on one.

### Step 3: the design the gate should reject

```bash
python capstone.py --naive
```

```text
faiss-cpu 1.16.1 rank_bm25 0.2.2 numpy 2.5.5 | mode: naive
built: HNSW 2 s, BM25 2 s; tenant sizes [15131, 10208, 7440, 4953, 3899, 3031, 1888, 1458, 983, 533, 243, 131, 102]
plan chosen per tenant (largest first): ['post', 'post', 'post', 'post', 'post', 'post', 'post', 'post', 'post', 'post', 'post', 'post', 'post']

query set    method             hit@1  hit@10
rare word    dense              0.030   0.047
rare word    keyword            1.000   1.000
rare word    RRF                0.083   1.000
rare word    service            0.030   0.047
typos        dense              0.127   0.240
typos        keyword            0.067   0.140
typos        RRF                0.127   0.293
typos        service            0.127   0.240
clean title  dense              0.787   0.803
clean title  keyword            0.980   1.000
clean title  RRF                0.793   0.977
clean title  service            0.787   0.803

check                           measured   rule      result
recall@10 unfiltered               0.752   >= 0.95   FAIL
worst tenant recall@10             0.003   >= 0.95   FAIL
tenant isolation violations        0.000   <= 0      PASS
self-query hit@1                   0.997   >= 0.99   PASS
rare word hit@1                    0.030   >= 0.95   FAIL
clean title hit@1                  0.787   >= 0.97   FAIL
typos hit@10                       0.240   >= 0.4    FAIL
p95 ms                           100.439   <= 250.0  PASS
(p50 46.2 ms)
GATE FAILED: 5 check(s)
exit 1
```

Five of eight checks fail and the exit code is 1. Each failure points back to a lesson. Recall against exact search of 0.752 is the figure Lesson 13 measured for this index at `efSearch` 10. The worst tenant's recall of 0.003 is Lesson 16's post-filtering: fetching ten and keeping the tenant's records leaves almost nothing for small tenants. The rare-word `hit@1` of 0.030 is Lesson 12's finding that a model of meaning cannot see a rare word. The clean-title `hit@1` of 0.787 equals the dense-only row, because the naive service returns the dense list alone. And the isolation check passes, which is worth noticing: **a naive post-filter does not leak other tenants' records**, it just returns too few. Isolation and recall are separate properties and need separate checks.

### Step 4: where the latency goes

The harness reports p50 and p95 of the whole call. To see which leg costs what, I timed each step on 200 clean-title queries with one thread:

```bash
python e17t.py
```

```text
step                                               p50 ms   p95 ms   (200 clean-title queries, one thread, this machine)
dense, efSearch 256, pool 100                        0.84     1.47
keyword: BM25 scores for all 50,000 documents       44.45   108.73
exact scan of 5,000 gathered vectors                 1.80     2.79
```

The HNSW search of 100 neighbours at `efSearch` 256 takes 0.84 ms at the median, an exact scan of 5,000 gathered vectors 1.80 ms, and scoring BM25 over the whole corpus 44.45 ms, with 108.73 ms at the 95th percentile. The keyword leg is essentially the whole latency of this service, and it is a property of the `rank_bm25` package, which scores all 50,000 documents for each query word, not of keyword search: an inverted index looks up only the documents that contain the words. That is a reason to treat the p95 number of the gate as a statement about this implementation and to replace the keyword leg first if latency becomes the constraint. These are single runs on a machine other jobs share, so they show the order of magnitude, not a benchmark.

### Step 5: what the gate does not test

A gate is only as good as what it measures. This one does not measure: relevance as judged by a person (all the ground truth is either exact nearest neighbours or the record a query was made from); queries across tenants, updates, deletions, or concurrent load; a real tenant distribution (the tenants here are random, so a tenant's records are unrelated to each other, which is the easy case for a filter and the hard one for a graph); typo queries beyond one deleted letter per word; or drift when the embedding model changes. Each of those is a metric you would add, not a reason to doubt the ones that exist.

---

## 6. Going Deeper: From This Project to a Production System

**What was removed from the previous version.** It opened with an incident in which unthrottled ingestion locked a shared index and caused a multi-tenant outage; it was invented and has been removed, and so have its storage "manifesto" for 10 million chunks at 768 dimensions, its table of component SLAs, and its Go and TypeScript copies, none of which had a source or a run behind it. It also said to "never expose raw similarity scores" and to enforce tenant isolation at the namespace level; the second is sensible, but the claim here is limited to what the harness measured: no cross-tenant record in the answers of 13 tenants x 40 queries, with a filter applied inside both legs.

**Sizing from the formulas, not from a table.** The per-vector byte counts verified in Lessons 14 and 15 scale directly. An HNSW index of 10 million 384-dimension vectors with `M = 16` is `10,000,000 x (384 x 4 + 16 x 2 x 4)` bytes, 16.64 GB; with 8-bit scalar quantization for the stored copy (and the originals on disk for re-ranking) the vector part falls to 3.84 GB; with 48-byte PQ codes to 0.48 GB, at the recall costs measured in Lesson 15 (0.991 for SQ8, 0.638 for PQ48 before a re-rank). At this capstone's 50,000 records the index file was 84.0 MB (Lesson 14) and the vectors 76.8 MB, which is why nothing here needed compression.

**What a production version adds, and where this track has the evidence.**

| Need | What to add | Where the evidence is |
|---|---|---|
| Fresh data | Upserts and deletes with a rebuild or merge policy | Lesson 12 (indexing thresholds, segments); deletion behaviour was not measured in this track |
| Real tenants | Per-tenant partitions or payload indexes created before loading | Lesson 16 (Qdrant, Step 3) |
| Faster keyword leg | An inverted index, or sparse vectors in the vector database | Lesson 16 (Step 5) and this lesson, Step 4 |
| Quality after fusion | A cross-encoder re-ranker on the top 50 or so | Not measured in this track |
| Memory | SQ8 or PQ with a re-rank from disk | Lesson 15 |
| Drift | The gate run on a schedule against a fixed query set | This lesson |

The last row is the idea of the previous version's third checkpoint, which stands: keep a fixed evaluation set, compare the production index with exact search, and alert on the numbers. What changes here is that the thresholds in the gate are the ones your own measurements gave, not 95% by decree.

**Why a threshold is a design input.** The gate's thresholds are not universal. 0.95 recall against exact search is a common target and, here, a design requirement I chose; a service whose users always read the first three results might want `hit@3` instead, and one that feeds a language model might care about the answer text, not the record id. The method is the part to keep: decide what failure means in numbers, write it down before you tune, and run it on every change.

---

## 7. Hands-On Lab: Change One Rule and One Design Choice

**Goal.** By the end you will have run the gate against three versions of the service, read each failure back to a lesson, and seen that moving a threshold is not the same as improving the service.

**Setup.** Steps 2 to 4 need the packages and files of Section 4. Step 1 is standard library (Run button).

### Step 1: the planner on paper

Run the program of Section 3. Add the tenant sizes `5001` and `4999` to the loop and run it again.

### Change one thing and predict

**Predict** the plan and the work for a tenant of 5,001 records and one of 4,999.

<details>
<summary>Answer</summary>

4,999 records is at most 5,000, so it is scanned exactly: 4,999 distances. 5,001 is above the threshold, so it goes to the filtered graph with `efSearch = max(100, min(2560, int(64 / 0.10002)))`, which is 639 (the share is 10.0%). The rule is a step: a tenant gaining three records changes the strategy from an exact scan of 5,000 vectors to a graph walk of 639 candidates, and its recall and latency can change with it. That is why the gate measures every tenant separately, and why a tenant near the threshold is the first place to look if recall is borderline.
</details>

### Step 2: run the three versions

Run `python capstone.py`, `python capstone.py --ef=256` and `python capstone.py --naive`. Record which checks fail in each.

### Step 3: change a rule, then a design choice

First lower `typos hit@10` to 0.35 in the `gates` list and run the first version again: it now passes. Then restore 0.40 and instead remove the router (delete the `if self.rare(text) and kw:` block) and run with `--ef=256`. Which check fails now, and by how much? What does the first change tell you about the service, and what does the second?

### Step 4: add a check of your own

Add a gate on `clean title hit@10` of at least 0.999 and run `--ef=256`. Did it pass? Then add a check that the keyword leg alone for the rare-word queries is at least 0.99, and explain which design decision it protects.

### Stretch

Replace `rank_bm25` with an inverted index of your own (a dictionary from word to a list of record ids and counts, BM25 scored over only the matching records), check that its top hit and score match `rank_bm25` on the 300 rare-word queries, and re-time Step 4. No solution is given.

### What you should have noticed

The gate caught a real weakness (typo recall at a narrow search) that no single query would have shown, and the right response was to widen the search, not to lower the rule. The naive version failed for four distinct reasons, each from a different lesson, and passed isolation by returning too little. The latency belonged to a package, not to the algorithm. And the exact thresholds are choices: write them down first, then keep them.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The gate fails on one line after a model or setting change.</b></summary>

**Situation.** After switching the dense leg to a cheaper setting, the gate fails only on `typos hit@10` (0.383 against a 0.40 floor); every other line passes.

**Question.** Do you lower the floor?

**Answer.** No. Read what changed: in Section 5, Step 1, the dense leg at `efSearch` 64 found 34.3% of typo targets in the top 10 against 40.0% for exact search, and raising `efSearch` to 256 gave 0.420 for the service. The floor was set before the run from what the best method reached (0.457), so the failure is information about the service. The decision to make is whether the cost of the wider search (latency of 0.84 ms for the dense leg at `efSearch` 256) is acceptable, and here it is. Pass: the gate passes with the original floor. Fail: the only way to pass is to move the floor, which means the requirement was wrong or the design cannot meet it, and that is a decision for whoever owns the requirement.
</details>

<details>
<summary><b>Checkpoint 2: A tenant near the planner's threshold looks slower and less accurate.</b></summary>

**Situation.** A tenant grows from 4,900 to 5,200 records. After the change its queries are slower and its recall dips, though nothing else changed.

**Question.** Why, and what do you check?

**Answer.** The planner moved it from an exact scan to the filtered graph (Section 3's step). Check the tenant's own recall against exact search at the new plan, which the harness does for every tenant; in Lesson 16 the in-graph recall at a 10% filter was 0.771 at `efSearch` 40 and 0.991 at 640, so the width rule matters here. If recall is below the rule, raise the threshold (exact scans of 5,200 vectors cost a couple of milliseconds, 1.80 ms for 5,000 in Step 4) or widen the walk for that range. Pass: the tenant's recall meets the rule in both plans. Fail: it dips only in the graph plan, and the threshold should move up.
</details>

<details>
<summary><b>Checkpoint 3: Isolation passes and a tenant still sees too few results.</b></summary>

**Situation.** The isolation check reports zero violations, yet users in small tenants complain that search returns two or three results.

**Question.** Is the isolation check wrong?

**Answer.** No, it answers a different question. In Section 5, Step 3 the naive version passed isolation (0 violations) while the worst tenant's recall was 0.003, because a post-filter never returns another tenant's record and often returns almost nothing. Isolation is "nothing that should not be seen is returned"; recall is "everything that should be returned is". Keep both checks: isolation as a hard zero, recall per tenant against an exact search inside the tenant. Pass: both hold for every tenant. Fail: either one, and the two failures have different fixes (a missing filter against a starved one).
</details>

---

## Key takeaways

- **What is the service made of?** An HNSW index and a BM25 index over the same records, a tenant map, a planner that picks exact or filtered-graph search by the tenant's size, RRF with `k = 60` over two pools of 100, and a router for identifier-like queries.
- **What does the gate check?** Recall against exact search (0.95), the worst tenant's recall (0.95), zero cross-tenant results, self-query hit rate (0.99), per-class hit rates and a p95 bound, with every threshold fixed before the run.
- **What did the first design miss?** Typo `hit@10` of 0.383 against a 0.40 floor at `efSearch` 64; at 256 it was 0.420 and the gate passed, so the fix was a wider search, not a lower floor.
- **What did the naive design show?** Five of eight checks failed: recall 0.752, worst tenant 0.003, rare-word hit@1 0.030, clean-title hit@1 0.787 and typos 0.240, and isolation passed anyway.
- **What does hybrid buy?** Adequacy on every class, not the best on one: rare words 1.000 (keyword 1.000, dense 0.037), clean titles 0.977 (keyword 0.980), typos 0.210 at rank 1 (nothing exceeded 0.227).
- **Why does the router exist?** Plain RRF ranked the rare-word target first for only 21.0% of queries; with the router, all 300.
- **Where does the latency go?** Nearly all in the keyword leg: 44.45 ms median for `rank_bm25` against 0.84 ms for the HNSW search and 1.80 ms for an exact 5,000-vector scan.
- **Is a threshold a result?** No, it is a requirement: moving a failing rule to a passing value changes the report and not the service.

## Glossary: terms in one line

- **capstone**: a project that combines the parts of a track into one working system.
- **acceptance gate**: an automated check of measured metrics against fixed rules whose exit code says pass or fail.
- **planner**: the part of a search service that chooses how to execute a query from facts such as the share of records a filter allows.
- **tenant**: one customer's slice of the data, which only that customer's queries may see.
- **isolation**: the property that no result belongs to a tenant other than the one that asked.
- **router**: a rule that sends some queries (here, those containing a rare word) down a different path.
- **hit@k**: the share of queries whose single correct record appears in the top k.
- **recall@10 against exact search**: the share of the true ten nearest neighbours that the approximate search returned.
- **p50, p95**: the median and the 95th percentile of the measured latencies.
- **exit code**: the number a program returns to the shell, 0 for success, which CI uses to pass or fail a job.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-26 (the sources for the individual decisions are in the earlier lessons of the track).

- [Efficient and robust approximate nearest neighbor search using Hierarchical Navigable Small World graphs (Malkov and Yashunin)](https://arxiv.org/abs/1603.09320) - the index behind the dense leg.
- [Cormack, Clarke and Buttcher: Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods (SIGIR 2009)](https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf) - the fusion rule and `k = 60`.
- The Faiss wiki pages [Faiss indexes](https://github.com/facebookresearch/faiss/wiki/Faiss-indexes) and [Guidelines to choose an index](https://github.com/facebookresearch/faiss/wiki/Guidelines-to-choose-an-index) - the per-vector byte counts used in the sizing arithmetic.
- [Qdrant: Filtering](https://qdrant.tech/documentation/concepts/filtering/) and [Hybrid queries](https://qdrant.tech/documentation/concepts/hybrid-queries/) - the same ideas in a vector database.
- [ANN-Benchmarks (Aumüller, Bernhardsson, Faithfull, 2018)](https://arxiv.org/abs/1807.05614) - how approximate indexes are compared.
- Data and model: [fancyzhx/dbpedia_14](https://huggingface.co/datasets/fancyzhx/dbpedia_14) (CC BY-SA 3.0) and [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2).

---

## Next

Continue to **[Track 09: Retrieval-Augmented Generation](../../09-retrieval-augmented-generation/README.md)**, where the retrieval service built here becomes the first stage of a system that answers questions with a language model.
