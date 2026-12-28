# HNSW Explained

> **Difficulty**: Advanced | **Estimated Time**: 80m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of HNSW:**
> **HNSW is a skip list made of proximity graphs: a few long links on top to get near, many short links at the bottom to get exact, and a candidate list of size `ef` that decides how much of the neighbourhood you read.** Three settings do almost all the work: `M` (links per node) and `efConstruction` (how hard the build looks for good links) fix the graph and its memory when you build it, and `efSearch` is the dial you turn on a running index. Measure recall at the `efSearch` you will serve with, because the build settings only set how good the best of those points can be.

---

After this lesson you can describe how an HNSW graph is built and searched in terms of layers, entry point, `M`, `efConstruction` and `efSearch`; run a complete small HNSW in standard-library Python and count how many distances it computes; read a real index (`faiss.IndexHNSWFlat`) and check its layer sizes, link counts and reachability; say how the number of distance computations grows with the number of vectors on real embeddings; and choose `M` and `efConstruction` from a measured grid of recall, build time and memory. Everything measured here ran on this machine on 2026-12-26 on the 50,000-record corpus of Lesson 12 (384-dimension `all-MiniLM-L6-v2` vectors).

## Workshop · The missing policy

A return policy is one unit from the query, yet a graph search stops three units away. Can you recover the right document without scoring the entire collection?

The upper levels act like express trains. Once you reach a useful station, local connections determine which streets you can explore. A bridge can matter more than another nearby stop.

| Exercise | Related chapter | What to test |
| --- | --- | --- |
| Exact scan | 00:06:26 | Which three records form the exact top three? |
| Graph walk | 00:23:05 | Cut C–D, then raise width to eight. |
| Filters | 00:51:32 | Does a prefix of six always suffice? |

**Try it.** Keep the query and index fixed. Try widths one and two, then remove the C–D link. Compare all three answers with the exact scan.

The [illustrated guide](/notes/genai/hnsw.pdf) includes the calculations, a paper walkthrough and interview questions. Extract the [offline workshop](/downloads/genai/hnsw-workshop.zip), open `index.html` for the exercises and run `python workshop.py` for the reference example. Run python workshop.py --benchmark to compare search widths on 800 synthetic vectors. The included SQL exercise is optional and needs PostgreSQL with pgvector.

## 1. The question this lesson answers

Lesson 13 treated the index as a black box and measured it: HNSW with `M = 16` reached recall@10 of 0.938 at `efSearch` 40 in about a quarter of a millisecond, against about seven milliseconds for an exact scan on one core. Why does walking a graph find the nearest neighbours at all, why does it need layers, what do `M`, `efConstruction` and `efSearch` each change, what can go wrong inside the graph where no error message appears, and how much does it cost in memory and build time?

---

## 2. Visual Mental Models

### Layers: from a few long links to all the short ones

```mermaid
flowchart TD
    EP["Entry point on the top layer"] --> L2["Layer 2: a handful of nodes, long links"]
    L2 -- "greedy walk, ef = 1" --> L1["Layer 1: about N/M nodes"]
    L1 -- "greedy walk, ef = 1" --> L0["Layer 0: all N nodes, short links"]
    L0 -- "best-first search, ef = efSearch" --> R["Top k from the result list"]
```

Every node lives on layer 0. A node is also placed on layer 1 with probability about 1/M, on layer 2 with probability about 1/M squared, and so on; this is the skip-list idea. A search starts at the single entry point on the top layer and walks greedily: move to whichever neighbour is closer to the query, stop when no neighbour is closer, drop one layer and repeat from where you stopped. By layer 0 you are in the right neighbourhood. Only there does the search widen: it keeps a list of the best `efSearch` nodes seen so far and a queue of nodes still to expand.

### The layer-0 search: a result list and a queue

```mermaid
flowchart TD
    A["Pop the closest unexpanded candidate c"] --> B["Is c worse than the worst result?"]
    B -- "yes, and the list is full" --> S["Stop: return the best k"]
    B -- "no" --> C["Score every unvisited neighbour of c"]
    C --> D["Add neighbours that beat the worst result"]
    D --> A
```

This loop is the whole cost model. Each pass scores the neighbours of one node, so the number of distance computations is roughly the number of expanded nodes times the links per node, and a bigger `efSearch` simply lets the loop run longer before the stop rule fires. The stop rule is also the failure mode: the search ends when the best unexpanded candidate is no better than the worst current result. If the graph has no short path from the area you are in to the true neighbour, the loop stops without ever seeing it.

### Insertion: search first, then link

```mermaid
flowchart TD
    I["New vector"] --> LV["Draw its top layer: floor of minus ln of a uniform random number times mL"]
    LV --> G["Walk down greedily to that layer"]
    G --> W["On each layer from there to 0: search with ef = efConstruction"]
    W --> SEL["Pick M of the nodes found and link both ways"]
    SEL --> SH["Trim any neighbour that now has too many links"]
```

The index is built by searching itself. That explains the build settings: `efConstruction` is the `ef` of those internal searches (a bigger one finds better link candidates and takes longer), `M` is the number of links made per layer (layer 0 allows `2M` after trimming), and the level draw uses `mL = 1/ln(M)`.

---

## 3. Worked Example: One Query on a Graph You Can Read

> [!NOTE]
> **A constructed scenario, not a real incident.** Twelve points on a line and a graph made by hand, so that every step can be followed. A real index has millions of points in hundreds of dimensions, and its links are built by the insertion procedure above.

**Setup.** The points sit at positions 3, 8, 14, 21, 27, 34, 41, 47, 55, 62, 70 and 78 (nodes 0 to 11). Layer 0 links each node to its two nearest on each side. Layer 1 holds only nodes 1, 5 and 9 (positions 8, 34 and 62) in a chain. Layer 2 holds node 5 alone, the entry point. The query is at position 60 and we want the three nearest points, so `ef = 3`. The nearest three are nodes 9, 8 and 10 (positions 62, 55 and 70).

```python
# A hand-built three-layer graph over 12 points on a line, and one query traced step by step.
pos = [3, 8, 14, 21, 27, 34, 41, 47, 55, 62, 70, 78]               # node i sits at position pos[i]
layers = {
    2: {5: []},                                                    # top layer: node 5 alone (the entry point)
    1: {1: [5], 5: [1, 9], 9: [5]},                                # layer 1: nodes 1, 5, 9 in a chain
    0: {i: [j for j in (i - 2, i - 1, i + 1, i + 2) if 0 <= j < 12] for i in range(12)},   # layer 0: every node, links to the 2 nearest on each side
}
q = 60; evaluated = set()                                           # count each node's distance once, as a real search would cache it
def d(i):
    evaluated.add(i); return abs(pos[i] - q)
print(f"query at {q}; true nearest three: {sorted(range(12), key=lambda i: abs(pos[i] - q))[:3]} (positions {sorted(pos, key=lambda p: abs(p - q))[:3]})")
cur = 5
for lc in (2, 1):                                                  # greedy descent: move to a closer neighbour until none is closer
    best = d(cur)
    while True:
        step = min(layers[lc][cur], key=d, default=None)
        if step is None or d(step) >= best: break
        cur, best = step, d(step)
    print(f"layer {lc}: stop at node {cur} (position {pos[cur]}, distance {best}); distinct distances computed so far: {len(evaluated)}")
# layer 0: keep a candidate list and a result list of size ef = 3
ef = 3; visited = {cur}; cand = [(d(cur), cur)]; res = [(d(cur), cur)]
while cand:
    cand.sort(); dd, c = cand.pop(0)
    if len(res) == ef and dd > max(res)[0]: break
    new = [e for e in layers[0][c] if e not in visited]; visited.update(new)
    for e in new:
        de = d(e)
        if len(res) < ef or de < max(res)[0]:
            cand.append((de, e)); res.append((de, e)); res = sorted(res)[:ef]
    print(f"layer 0: expanded node {c} (distance {dd}); results now {[e for _, e in sorted(res)]}")
print(f"answer {[e for _, e in sorted(res)]} after {len(evaluated)} distinct distance computations; an exact scan needs 12")
```

**Output:**

```text
query at 60; true nearest three: [9, 8, 10] (positions [62, 55, 70])
layer 2: stop at node 5 (position 34, distance 26); distinct distances computed so far: 1
layer 1: stop at node 9 (position 62, distance 2); distinct distances computed so far: 3
layer 0: expanded node 9 (distance 2); results now [9, 8, 10]
layer 0: expanded node 8 (distance 5); results now [9, 8, 10]
layer 0: expanded node 10 (distance 10); results now [9, 8, 10]
answer [9, 8, 10] after 8 distinct distance computations; an exact scan needs 12
```

**Reading the trace.** The top layer has only the entry point, so the walk costs one distance. On layer 1 the walk looks at the neighbours of node 5, finds that node 9 (position 62) is far closer than node 1, and moves there: two more distances. That one hop skipped the three nodes of layer 0 that lie between positions 34 and 62. Layer 0 then expands node 9, node 8 and node 10 in order of distance; the third expansion no longer improves the result list, and the stop rule fires on node 7 (distance 13), the best unexpanded candidate, because it is worse than the worst result (10). Eight distances against twelve is a modest saving, and the number is not the point: with 12 points an index is overhead, as Lesson 13 said. The point is the shape. The top-down walk costs a handful of distances however many points there are, and the layer-0 search costs about `efSearch` expansions however many points there are. The next section shows this at 1,000 and 10,000 points.

**What goes wrong, and the fix.** Change the graph so that node 9 on layer 1 has no link to node 5: the walk stays at node 5 (distance 26), layer 0 starts from the wrong end of the line, and the loop would walk many nodes one hop at a time before reaching position 60. A search can be correct and slow, or fast and wrong, depending on whether the long links exist. In a real index nothing prints which links are missing; Section 5 measures the symptoms (nodes that nothing links to) and the fix is a gate on recall like the one in Lesson 13.

---

## 4. Runnable Python Example: A Complete Small HNSW

The program below uses only the standard library, so the Run button works. It is a readable implementation of the construction and search procedures of the HNSW paper (Malkov and Yashunin) on constructed data: 1,000 points in 8 dimensions drawn around 20 cluster centres. It draws each point's level with `mL = 1/ln(M)`, inserts with `efConstruction`, links to the closest `M` nodes found (the paper's simple selection; a flag switches to the paper's diversity heuristic, used in the next block), trims over-full nodes (layer 0 keeps `2M`), and searches with and without the layer descent. It counts every distance it computes, so the cost of a query is a number, not an impression.

```python
import random, math, heapq, sys

random.seed(14)
DIM, NQ, M, EFC = 8, 50, 8, 24
N = int(sys.argv[1]) if len(sys.argv) > 1 else 1000            # the points; try 10000 on your own machine
HEURISTIC = len(sys.argv) > 2 and sys.argv[2] == 'heuristic'  # neighbour selection: plain closest-M, or the paper's diversity rule
MMAX0 = 2 * M                                   # level 0 keeps twice as many links, as the HNSW paper does
mL = 1 / math.log(M)                            # level-generation constant used by the paper's default

def dist(a, b): return sum((x - y) ** 2 for x, y in zip(a, b))
centres = [[random.gauss(0, 1) for _ in range(DIM)] for _ in range(20)]
def sample(): c = random.choice(centres); return [x + random.gauss(0, 0.4) for x in c]
data = [sample() for _ in range(N)]; queries = [sample() for _ in range(NQ)]

graph = []                                      # graph[level][node] = list of neighbour ids
level_of = []; entry = None; calls = [0]
def d(q, i): calls[0] += 1; return dist(q, data[i])

def search_layer(q, eps, ef, lc):
    visited = set(eps); cand = [(d(q, e), e) for e in eps]; heapq.heapify(cand)
    res = [(-dd, e) for dd, e in cand]; heapq.heapify(res)
    while cand:
        dd, c = heapq.heappop(cand)
        if dd > -res[0][0]: break               # the closest unexplored candidate is worse than our worst result: stop
        for e in graph[lc].get(c, []):
            if e not in visited:
                visited.add(e); de = d(q, e)
                if len(res) < ef or de < -res[0][0]:
                    heapq.heappush(cand, (de, e)); heapq.heappush(res, (-de, e))
                    if len(res) > ef: heapq.heappop(res)
    return sorted((-nd, e) for nd, e in res)

def select(base, found, m):
    """found: list of (distance to base, id), nearest first. Plain: the m closest. Heuristic: keep a candidate only if it is
    closer to the base than to every neighbour already kept, so links point in different directions."""
    if not HEURISTIC: return [e for _, e in found[:m]]
    kept = []
    for dd, e in found:
        if all(dd < dist(data[e], data[r]) for r in kept): kept.append(e)
        if len(kept) == m: break
    for _, e in found:                                      # top up with the nearest rejected ones if fewer than m were kept
        if len(kept) == m: break
        if e not in kept: kept.append(e)
    return kept

def insert(i):
    global entry
    lvl = int(-math.log(1 - random.random()) * mL); level_of.append(lvl)
    while len(graph) <= lvl: graph.append({})
    for l in range(lvl + 1): graph[l][i] = []
    if entry is None: entry = i; return
    q = data[i]; ep = [entry]; top = level_of[entry]
    for lc in range(top, lvl, -1): ep = [search_layer(q, ep, 1, lc)[0][1]]       # greedy descent through the upper layers
    for lc in range(min(top, lvl), -1, -1):
        found = search_layer(q, ep, EFC, lc); ep = [e for _, e in found]
        for e in select(q, found, M):                                             # choose which M of the found nodes to link to
            graph[lc][i].append(e); graph[lc][e].append(i)
            cap = MMAX0 if lc == 0 else M
            if len(graph[lc][e]) > cap:                                           # over capacity: drop the farthest link
                graph[lc][e] = select(data[e], sorted((dist(data[e], data[x]), x) for x in graph[lc][e]), cap)
    if lvl > top: entry = i

for i in range(N): insert(i)
print(f"{N} points, M={M}, efConstruction={EFC}, selection={'heuristic' if HEURISTIC else 'closest M'}; top layer {len(graph) - 1}, entry point {entry}")
print("nodes per layer:", [len(g) for g in graph], " expected about N / M^l:", [round(N / M ** l, 1) for l in range(len(graph))])
print("mean links per node at layer 0:", round(sum(len(v) for v in graph[0].values()) / N, 1))

def search(q, ef, use_layers=True):
    if use_layers:
        ep = [entry]
        for lc in range(level_of[entry], 0, -1): ep = [search_layer(q, ep, 1, lc)[0][1]]
    else:
        ep = [0]                                  # no hierarchy: start the level-0 search from an arbitrary node
    return [e for _, e in search_layer(q, ep, ef, 0)]

truth = [sorted(range(N), key=lambda i: dist(q, data[i]))[:10] for q in queries]
print(f"\n{'ef':>4} {'layers':>7} {'recall@10':>10} {'distances computed per query':>30}")
for ef in (10, 20, 40, 80):
    for use in (True, False):
        calls[0] = 0; rs = []
        for q, t in zip(queries, truth):
            rs.append(len(set(search(q, ef, use)[:10]) & set(t)) / 10)
        print(f"{ef:>4} {str(use):>7} {sum(rs) / NQ:>10.3f} {calls[0] / NQ:>30.0f}")
print(f"exact search computes {N} distances per query")
```

**Output (N = 1,000):**

```text
1000 points, M=8, efConstruction=24, selection=closest M; top layer 3, entry point 61
nodes per layer: [1000, 113, 14, 1]  expected about N / M^l: [1000.0, 125.0, 15.6, 2.0]
mean links per node at layer 0: 12.5

  ef  layers  recall@10 distances computed per query
  10    True      0.964                             82
  10   False      0.918                             97
  20    True      0.992                             96
  20   False      0.978                            112
  40    True      0.998                            119
  40   False      0.998                            132
  80    True      1.000                            202
  80   False      1.000                            202
exact search computes 1000 distances per query
```

The layers come out as the theory says: 113 nodes on layer 1 (the expected 125), 14 on layer 2 (15.6), one on layer 3. A query at `ef` 40 computes 119 distances for a recall of 0.998, 12% of what exact search needs; at `ef` 10 it computes 82. At 1,000 points the hierarchy helps a little (82 against 97 distances, and 0.964 against 0.918 recall at `ef` 10) and nothing at `ef` 80. That is a small-N result, and it is deliberately not oversold. The next block runs the same program at ten times the size. It takes about a minute, so it is a plain block: `python hnsw.py 10000` and `python hnsw.py 10000 heuristic`.

**Output (N = 10,000, plain closest-M selection; one run on this machine, 52 s):**

```text
10000 points, M=8, efConstruction=24, selection=closest M; top layer 4, entry point 4495
nodes per layer: [10000, 1246, 143, 14, 3]  expected about N / M^l: [10000.0, 1250.0, 156.2, 19.5, 2.4]
mean links per node at layer 0: 12.4

  ef  layers  recall@10 distances computed per query
  10    True      0.856                            124
  10   False      0.592                            163
  20    True      0.906                            175
  20   False      0.754                            228
  40    True      0.940                            248
  40   False      0.890                            322
  80    True      0.956                            358
  80   False      0.932                            432
exact search computes 10000 distances per query
```

**Output (N = 10,000, with the diversity heuristic; 94 s):**

```text
10000 points, M=8, efConstruction=24, selection=heuristic; top layer 4, entry point 4495
nodes per layer: [10000, 1246, 143, 14, 3]  expected about N / M^l: [10000.0, 1250.0, 156.2, 19.5, 2.4]
mean links per node at layer 0: 12.6

  ef  layers  recall@10 distances computed per query
  10    True      0.966                            132
  10   False      0.926                            186
  20    True      0.990                            185
  20   False      0.950                            236
  40    True      0.996                            260
  40   False      0.996                            316
  80    True      0.998                            373
  80   False      0.998                            424
exact search computes 10000 distances per query
```

Three results. **The layers matter more as N grows.** At 10,000 points and `ef` 10 the layered search reached recall 0.856 with 124 distances and the flat one 0.592 with 163: it was more accurate and cheaper. **Cost barely follows N.** At `ef` 40 the layered search computed 119 distances at 1,000 points and 248 at 10,000: ten times the data, about twice the work, and 2.5% of an exact scan. **The neighbour-selection rule matters on clustered data.** With the paper's heuristic (a candidate is kept only if it is closer to the new node than to every neighbour already kept, so links point in different directions rather than all into the nearest cluster), the same data and settings gave recall 0.966 at `ef` 10 against 0.856, and 0.996 at `ef` 40 against 0.940, for 260 distances against 248. The paper reports that its heuristic "significantly increases performance at high recall and in case of highly clustered data"; this is a small constructed demonstration of the same direction, in one dimension of the parameter space, not a replication of its figures. How `M` and `efConstruction` change the graph on real embeddings is measured in the next section.

---

## 5. Practical CLI Workflows: Open a Real HNSW Index

These ran on this machine on 2026-12-26 with Python 3.13.14, `numpy` 2.5.5 and `faiss-cpu` 1.16.1 on the 50,000-record corpus of Lesson 12, and the index `hnsw13.faiss` written in Lesson 13 (`IndexHNSWFlat(384, 16)`, `efConstruction = 100`). They need those libraries and files, so they are plain blocks. Searches use one thread; builds in Steps 3 and 4 use four.

### Step 1: what is inside the index, and can every node be reached?

```python
import numpy as np, faiss, time, collections, importlib.metadata as md
print("faiss-cpu", md.version("faiss-cpu"))
D = np.load("D.npy"); Q = np.load("Q.npy"); GT = np.load("gt100.npy")
ix = faiss.read_index("hnsw13.faiss"); h = ix.hnsw
N, M = ix.ntotal, 16
print(f"index: {N} vectors, M={M}, efConstruction={h.efConstruction}, top level {h.max_level}, entry point {h.entry_point}")
lv = faiss.vector_to_array(h.levels) - 1                      # faiss stores level+1
print("nodes whose top level is at least l:", {l: int((lv >= l).sum()) for l in range(h.max_level + 1)})
print("expected N / M^l                     :", {l: round(N / M ** l, 1) for l in range(h.max_level + 1)})
print("max links per node: level 0 =", h.nb_neighbors(0), ", upper levels =", h.nb_neighbors(1))
off = faiss.vector_to_array(h.offsets).astype(np.int64); nb = faiss.vector_to_array(h.neighbors)
cum = faiss.vector_to_array(h.cum_nneighbor_per_level).astype(np.int64)
# level-0 links of node i live in nb[off[i] : off[i] + cum[1]]
out0 = [nb[off[i]: off[i] + cum[1]] for i in range(N)]
deg = np.array([(o >= 0).sum() for o in out0])
indeg = np.zeros(N, dtype=int)
for o in out0:
    for j in o[o >= 0]: indeg[j] += 1
print(f"level 0 out-degree: mean {deg.mean():.1f}, min {deg.min()}, max {deg.max()}; in-degree: mean {indeg.mean():.1f}, min {indeg.min()}, max {indeg.max()}, nodes nobody links to: {(indeg == 0).sum()}")
# which nodes can be reached by walking level-0 links from the entry point?
seen = np.zeros(N, bool); frontier = [h.entry_point]; seen[h.entry_point] = True
while frontier:
    nxt = []
    for u in frontier:
        for j in out0[u]:
            if j >= 0 and not seen[j]: seen[j] = True; nxt.append(j)
    frontier = nxt
print(f"nodes reachable from the entry point through level-0 links: {seen.sum()} of {N}")
```

**Output:**

```text
faiss-cpu 1.16.1
index: 50000 vectors, M=16, efConstruction=100, top level 4, entry point 20288
nodes whose top level is at least l: {0: 50000, 1: 3180, 2: 167, 3: 12, 4: 1}
expected N / M^l                     : {0: 50000.0, 1: 3125.0, 2: 195.3, 3: 12.2, 4: 0.8}
max links per node: level 0 = 32 , upper levels = 16
level 0 out-degree: mean 23.1, min 1, max 32; in-degree: mean 23.1, min 0, max 86, nodes nobody links to: 1
nodes reachable from the entry point through level-0 links: 49999 of 50000
```

The layers follow the geometric rule: 3,180 nodes on layer 1 (the formula says 3,125), 167 on layer 2 (195), 12 on layer 3 and one at the top. Layer 0 allows 32 links (2M) and the upper layers 16 (M), as the paper prescribes. The mean node has 23.1 links on layer 0, well under the cap, and the spread matters: one node has only one outgoing link, the most linked-to node has 86 links pointing at it, and **one node has no incoming link at all: no search that walks links can ever return it.** It is 1 in 50,000, so it costs 0.002% of recall on a typical query. It is the concrete form of the failure noted in Section 3: HNSW gives you a graph that is overwhelmingly connected, and never a guarantee. If a record must be findable (a legal-hold document, a canary), test it by querying with its own vector, not by trusting the index.

### Step 2: how many distances does a query compute, and what happens below `k`?

```python
faiss.omp_set_num_threads(1)
st = faiss.cvar.hnsw_stats
print(f"{'efSearch':>9} {'recall@10':>10} {'distances/query':>16} {'hops/query':>11} {'share of N':>11}")
for ef in (10, 20, 40, 80, 160, 320):
    ix.hnsw.efSearch = ef; st.reset(); _, I = ix.search(Q, 10)
    r = np.mean([len(set(I[i]) & set(GT[i, :10])) / 10 for i in range(len(Q))])
    print(f"{ef:>9} {r:>10.3f} {st.ndis / len(Q):>16.0f} {st.nhops / len(Q):>11.1f} {st.ndis / len(Q) / N:>11.2%}")
print("\nefSearch below k:")
ix.hnsw.efSearch = 10; _, I10 = ix.search(Q, 100)
ix.hnsw.efSearch = 100; _, I100 = ix.search(Q, 100)
rec = lambda I: np.mean([len(set(I[i]) & set(GT[i, :100])) / 100 for i in range(len(Q))])
print(f"k=100, efSearch=10 : {int((I10 >= 0).sum(axis=1).min())} ids returned for every query, recall@100 {rec(I10):.3f}")
print(f"k=100, efSearch=100: recall@100 {rec(I100):.3f}")
```

**Output:**

```text
 efSearch  recall@10  distances/query  hops/query  share of N
       10      0.752              354        20.6       0.71%
       20      0.864              523        30.2       1.05%
       40      0.938              824        49.5       1.65%
       80      0.970             1350        88.8       2.70%
      160      0.986             2223       168.3       4.45%
      320      0.993             3622       328.0       7.24%

efSearch below k:
k=100, efSearch=10 : 100 ids returned for every query, recall@100 0.483
k=100, efSearch=100: recall@100 0.924
```

`ndis` and `nhops` are FAISS's own search counters (`faiss.cvar.hnsw_stats`). At the setting that gave recall 0.938, a query computed 824 distances, 1.65% of the 50,000 an exact scan needs, in about 50 hops; doubling `efSearch` roughly doubles both, with diminishing recall (0.938 to 0.970 for 64% more distances). The second block is a trap that raises no error: asking for 100 neighbours with `efSearch = 10` returned 100 ids for every query, all of them valid, and the recall against the true top-100 was 0.483, against 0.924 at `efSearch = 100`. FAISS did not refuse, did not warn and did not quietly raise `efSearch`; the answer held 100 ids of which, on average, 48 were among the true 100 neighbours. The rule is to set `efSearch` to at least `k`, in the code path that sets `k`, not in a config file somewhere else.

### Step 3: how the cost grows with N

```python
print("Growth with N (HNSW M=16 efConstruction=100, efSearch=40, subsets of the corpus; built with 4 threads):")
print(f"{'N':>7} {'build s':>8} {'recall@10':>10} {'distances/query':>16} {'exact would be':>15}")
for n in (5000, 10000, 25000, 50000):
    X = D[:n]; fl = faiss.IndexFlatIP(384); fl.add(X); _, g = fl.search(Q, 10)
    if n == 50000: idx = ix; bt = float("nan")
    else:
        faiss.omp_set_num_threads(4); t = time.time(); idx = faiss.IndexHNSWFlat(384, 16, faiss.METRIC_INNER_PRODUCT); idx.hnsw.efConstruction = 100; idx.add(X); bt = time.time() - t
        faiss.omp_set_num_threads(1)
    idx.hnsw.efSearch = 40; st.reset(); _, I = idx.search(Q, 10)
    r = np.mean([len(set(I[i]) & set(g[i])) / 10 for i in range(len(Q))])
    print(f"{n:>7,} {bt:>8.1f} {r:>10.3f} {st.ndis / len(Q):>16.0f} {n:>15,}")
```

**Output:**

```text
Growth with N (HNSW M=16 efConstruction=100, efSearch=40, subsets of the corpus; built with 4 threads):
      N  build s  recall@10 distances/query exact would be
  5,000      2.4      0.974              635           5,000
 10,000      2.4      0.962              698          10,000
 25,000      6.0      0.948              771          25,000
 50,000      nan      0.938              824          50,000
```

(The 50,000 row reuses the index from Lesson 13, so it has no build time here. The two small builds are timings on a machine in use by other work.) Ten times as many vectors, from 5,000 to 50,000, raised the distances per query from 635 to 824, a factor of 1.3, while an exact scan costs ten times as much. The cost is nearly flat, and it is not free: **recall fell from 0.974 to 0.938 at the same `efSearch`**. A search of fixed width finds a smaller share of the true neighbours in a bigger graph, so an index that passed its recall gate at 5,000 vectors can fail it at 50,000 with no change in settings. This is the mechanism behind a "recall drifted" report after a collection grows (Checkpoint 1). The honest summary of the HNSW paper's logarithmic claim on this data: the cost grows very slowly with N, and the recall at fixed `efSearch` falls slowly, so the budget has to be re-spent as the collection grows.

### Step 4: choosing `M` and `efConstruction` from a measured grid

```python
import itertools
print(f"{'M':>3} {'efC':>4} {'build s':>8} {'index MB':>9} {'recall ef=40':>13} {'recall ef=100':>14} {'dist/query ef=40':>17}")
for M, efc in itertools.product((8, 16, 32), (40, 100, 200)):
    faiss.omp_set_num_threads(4); t = time.time()
    ix2 = faiss.IndexHNSWFlat(384, M, faiss.METRIC_INNER_PRODUCT); ix2.hnsw.efConstruction = efc; ix2.add(D); bt = time.time() - t
    faiss.omp_set_num_threads(1); mb = len(faiss.serialize_index(ix2)) / 1e6
    out = []
    for ef in (40, 100):
        ix2.hnsw.efSearch = ef; st.reset(); _, I = ix2.search(Q, 10)
        out.append((np.mean([len(set(I[i]) & set(GT[i, :10])) / 10 for i in range(len(Q))]), st.ndis / len(Q)))
    print(f"{M:>3} {efc:>4} {bt:>8.1f} {mb:>9.1f} {out[0][0]:>13.3f} {out[1][0]:>14.3f} {out[0][1]:>17.0f}", flush=True)
```

**Output (50,000 vectors, 4-thread builds, one run):**

```text
  M  efC  build s  index MB  recall ef=40  recall ef=100  dist/query ef=40
  8   40      4.8      80.8         0.820          0.905               463
  8  100      9.6      80.8         0.851          0.939               499
  8  200     12.4      80.8         0.862          0.946               505
 16   40      5.1      84.0         0.898          0.952               668
 16  100     28.1      84.0         0.938          0.975               824
 16  200     55.6      84.0         0.939          0.983               902
 32   40     21.7      90.4         0.953          0.977              1102
 32  100     43.6      90.4         0.957          0.986              1085
 32  200     93.5      90.4         0.969          0.992              1273
```

Read the grid by columns. **Memory** depends on `M` only: 80.8, 84.0 and 90.4 MB for `M` = 8, 16 and 32, against 80.0, 83.2 and 89.6 MB from the FAISS formula `d*4 + M*2*4` bytes per vector over 50,000 vectors (the file adds about 0.8 MB of fixed overhead). Doubling `M` from 8 to 16 added 4% to the file; the vectors themselves are 76.8 MB of it. **Recall at fixed `efSearch`** rises with both: at `efSearch` 40, `M` = 8 gives 0.820 to 0.862 and `M` = 32 gives 0.953 to 0.969. **Query cost** rises with `M` too, because each expanded node has more neighbours to score: 463 to 505 distances at `M` = 8, 668 to 902 at 16 and 1,085 to 1,273 at 32, so a larger `M` is not a free recall gain; compare at equal cost, not equal `efSearch`. **`efConstruction`** pays most when it is low: from 40 to 100 gained 0.031 to 0.040 of recall at `M` = 8 and 16 and cost 2 to 5.5 times the build time; from 100 to 200 gained 0.001 to 0.012 at `efSearch` 40 and cost 1.3 to 2.1 times the build time again. The build times are noisy (16 with 40 at 5.1 s and 100 at 28.1 s on a machine other work was using). The takeaway is the shape: raise `efConstruction` until the recall curve at your `efSearch` stops moving, then stop.

---

## 6. Going Deeper: What the Paper Says and What It Does Not

**The parameters, from the paper.** The HNSW paper (Malkov and Yashunin; arXiv v1 2016, v4 2018) chooses a node's maximum layer by drawing `floor(-ln(uniform(0,1)) * mL)` and states that a simple choice for the optimal `mL` is `1/ln(M)`, "this corresponds to the skip list parameter p=1/M with an average single element overlap between the layers". It says "a reasonable range of M is from 5 to 48", with smaller `M` generally better for lower recall and lower-dimensional data and bigger `M` for high recall and high-dimensional data, and that memory is proportional to `M`. It suggests `2*M` for `Mmax0`, the layer-0 link limit: setting `Mmax0` to `M` "leads to a very strong performance penalty at high recall" and setting it higher "leads to performance degradation and excessive memory usage". For `efConstruction` it says the value has to be large enough to give recall "close to unity during the construction process (0.95 is enough for the most use-cases)". These are the origin of the shapes in Section 5: 32 links on layer 0 and 16 above for `M = 16`, 3,180 nodes on layer 1 for an expected 3,125.

**What the old rules of thumb got wrong.** The previous version of this lesson said to use `M = 16` for dimensions up to 768 and `M = 32` to 64 above 1,536, and to set `efConstruction` to two to four times `M`. I could not find either rule in the paper, which gives a range of 5 to 48 and a recall criterion for `efConstruction` rather than a multiple of `M`, nor in the FAISS pages I opened, so this lesson does not repeat them. The measured grid says what the criterion looks like in practice: on this corpus `efConstruction` of 40 was clearly worse than 100 for `M` of 8 and 16. For `M` = 16, a value of 40 is 2.5 times `M`, inside the old rule's range, yet recall at `efSearch` 40 was 0.898 against 0.938 for 100.

**Reference numbers.** The FAISS wiki page on indexing one million vectors reports, for HNSW on SIFT1M with 20 threads, R@1 of 0.8740 at `efSearch` 16 (0.011 ms per query), 0.9779 at 64 (0.033 ms) and 0.9920 at 256 (0.104 ms), and says HNSW gives much better operating points than IVFFlat "at a higher memory cost". Those are 128-dimension SIFT vectors and 1-nearest-neighbour recall; this lesson's numbers are 384-dimension text embeddings and recall@10, so they should not be lined up. The pattern is the same: recall climbs fast and then flattens as `efSearch` grows.

**What HNSW does not give you.** It gives no guarantee of recall for any single query (the worst query in Lesson 13 found none of its ten). It gives no guarantee that every point is reachable (Step 1). It has no cheap exact fallback, and deletions are awkward: a removed node leaves holes in other nodes' link lists, which real systems handle by marking nodes deleted and filtering, or by rebuilding segments; I did not run a deletion test, so I do not give a number. And filters are not free: Lesson 12 cited the Qdrant design note that skipping graph nodes which fail a filter can break the graph apart, and Lesson 16 measures what happens to recall.

**When HNSW is the wrong tool.** When the vectors do not fit in RAM (the links are only 8% of the vectors at 384 dimensions, but the vectors are the bulk), when the data is rewritten constantly, or when a recall target must hold per query. Lesson 15 covers the indexes that compress vectors (product quantization) or partition them (IVF).

---

## 7. Hands-On Lab: Break the Hierarchy and the Width

**Goal.** By the end you will have run an HNSW in your own Python, counted its distance computations, turned its layers off, changed its neighbour selection, and read the same quantities from a real index.

**Setup.** Step 1 is stdlib Python (Run button). Steps 2 to 4 need `numpy`, `faiss-cpu` and the corpus of Lesson 12 (or any matrix of unit vectors).

### Step 1: the toy graph

Run the programs of Sections 3 and 4. In Section 3, delete the link between nodes 5 and 9 on layer 1 (change `1: {1: [5], 5: [1, 9], 9: [5]}` to `1: {1: [5], 5: [1], 9: []}`) and run it again.

### Change one thing and predict

After removing the layer-1 link between nodes 5 and 9, **predict** where the greedy walk stops on layer 1, how many distinct distances the layer-0 search computes, and whether the answer is still [9, 8, 10].

<details>
<summary>Answer</summary>

On layer 1 node 5 now only links to node 1 (position 8, farther from the query at 60 than node 5 at position 34), so the walk stays at node 5. Layer 0 then starts from node 5 and has to expand outwards through the chain, past nodes 6 and 7, before it reaches 9 and 10. Measured: the layer-1 walk stops at node 5 (distance 26) after 2 distinct distances, layer 0 starts from node 5 and expands nodes 5, 7, 9, 8 and 10 in turn (the first results are [7, 6, 5]), and the answer is still [9, 8, 10], but after 10 distinct distances instead of 8. Layer 0 connects everything, so the answer survives; the missing long link only costs work, and at 12 points that is 2 distances. On a graph of millions of nodes the same missing link would cost many hops. A missing short link on layer 0 is the one that could cost correctness.
</details>

### Step 2: the width

Run the Section 4 program with `python hnsw.py 10000` (or the Run button with `N = 3000`). Record recall and distances at `ef` 10, 20, 40, 80 with and without layers.

### Step 3: the selection rule

Run `python hnsw.py 10000 heuristic` and compare its row at `ef` 20 with the plain one: recall, distances, and the mean links per node.

### Step 4: the real index

Run Section 5, step 1 and step 2 on your own index. Report: layer sizes against N/M^l, nodes nobody links to, distances per query at your `efSearch`, and what `efSearch` below `k` does on your FAISS version.

### Stretch

Make a recall gate (Lesson 13, Step 4) that also asserts that every one of 200 randomly chosen indexed vectors is returned as its own nearest neighbour at `efSearch` equal to your serving value. Does it ever fail on a real index? Which vectors fail first? No solution is given.

### What you should have noticed

The index changed three things at once: distances per query (cost), recall, and what the graph looks like. Cost barely followed N while recall at fixed `efSearch` fell with it (0.974 at 5,000 vectors to 0.938 at 50,000). `M` set memory (80.8, 84.0, 90.4 MB) and had to be compared at equal cost. And one node of 50,000 had no incoming link, so it could not be returned by any search.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The collection grew tenfold and recall fell with unchanged settings.</b></summary>

**Situation.** A service passed its recall gate at 5,000 vectors with `efSearch` 40. After a bulk import to 50,000 vectors, the same gate reports a lower number and nothing else changed.

**Question.** Is the index broken, and what do you do?

**Answer.** Probably not. In Section 5, step 3, the same settings gave recall@10 of 0.974 at 5,000 vectors and 0.938 at 50,000, while the distances per query rose only from 635 to 824. A fixed-width search finds a smaller share of the true neighbours in a bigger graph. The check is to re-run the gate at the new size over a range of `efSearch` and read the curve; the fix is a larger `efSearch` (Lesson 13 gives the cost curve) or a larger `M` if recall plateaus below the target. Pass: a setting on the curve meets the gate at the new size. Fail: no `efSearch` reaches it, so rebuild with a higher `M` or `efConstruction`.
</details>

<details>
<summary><b>Checkpoint 2: A specific record is never returned, even for its own text.</b></summary>

**Situation.** Users report that one document never appears in search results, though its text is the query. The vector is stored and the id exists.

**Question.** What do you check?

**Answer.** First query by the stored vector itself at a high `efSearch` and with exact search; if exact search returns it and HNSW never does, the node is unreachable. In the real index of Section 5, one of 50,000 nodes had no incoming link at layer 0 and 49,999 were reachable from the entry point. A graph search cannot return a node that nothing links to. The fix is to rebuild the segment or re-insert that record (a different insertion order produces a different graph); the prevention is a periodic self-query test over a sample, or over all records that must be findable. Pass: self-queries return the record at rank 1. Fail: the record is unreachable and must be re-inserted.
</details>

<details>
<summary><b>Checkpoint 3: Choosing M for a memory budget.</b></summary>

**Situation.** A team plans 10 million 384-dimension vectors and has 20 GB of RAM for the index.

**Question.** Does `M = 16` fit, and what do you check besides memory?

**Answer.** By the FAISS formula `d*4 + M*2*4` bytes per vector, `M = 16` needs 10,000,000 x (1,536 + 128) = 16.64 GB, and `M = 32` needs 10,000,000 x (1,536 + 256) = 17.92 GB (Lesson 12's table gives the 16.64 GB). Both fit in 20 GB on paper, but that leaves 3.4 GB or 2.1 GB for the operating system, the query path, payload storage and growth, which is thin. The grid in Section 5 shows what `M` buys and costs in this corpus (higher recall at fixed `efSearch`, more distances per query) and that the file size matches the formula within about 1%. Pass: a measured recall and latency at the target `efSearch` on a sample, plus the memory headroom under load. Fail: the formula fits and the headroom or the recall does not, so consider quantisation (Lesson 15).
</details>

---

## Key takeaways

- **What is HNSW?** A stack of proximity graphs: every node on layer 0, about 1/M of them on layer 1, 1/M squared on layer 2; a query walks greedily down from one entry point, then widens to a best-first search of `efSearch` candidates on layer 0.
- **What do the three settings do?** `M` is links per node (and sets memory), `efConstruction` is the width of the searches used while building, and `efSearch` is the width of the query search; on this corpus `M` = 8, 16, 32 gave 80.8, 84.0 and 90.4 MB.
- **How many distances does a query compute?** Few and nearly independent of N: 824 of 50,000 (1.65%) at recall 0.938, and from 635 at 5,000 vectors to 824 at 50,000 for ten times the data.
- **Why does recall fall as the collection grows?** At fixed `efSearch` the search finds a smaller share of the true neighbours in a larger graph: 0.974 at 5,000 vectors against 0.938 at 50,000.
- **Do the layers matter?** More as N grows: in a 10,000-point toy at `ef` 10, the layered search reached recall 0.856 at 124 distances and the flat one 0.592 at 163; at 1,000 points the difference was small.
- **Does the neighbour-selection rule matter?** On clustered data, yes: the diversity heuristic took the 10,000-point toy from 0.856 to 0.966 at `ef` 10.
- **Can HNSW lose a record?** Yes: 1 of 50,000 nodes had no incoming link and cannot be returned by any search; test findability with self-queries.
- **What happens when `efSearch` is below `k`?** FAISS returned 100 valid ids at k = 100 and `efSearch` = 10 but with recall 0.483 against 0.924 at `efSearch` = 100: no error, a worse answer.

## Glossary: terms in one line

- **HNSW**: Hierarchical Navigable Small World, a layered proximity-graph index for approximate nearest neighbour search.
- **layer**: one of the nested graphs; layer 0 holds every vector, higher layers hold exponentially fewer.
- **entry point**: the single node on the top layer where every search starts.
- **M**: the number of links made per node per layer when it is inserted; layer 0 allows `2M`.
- **efConstruction**: the candidate-list width of the internal searches used to find links during the build.
- **efSearch**: the candidate-list width of a query's layer-0 search; the knob that trades recall for time.
- **greedy search**: repeatedly moving to the neighbour closest to the query until none is closer.
- **neighbour selection heuristic**: the rule that keeps a link to a candidate only if it is closer to the new node than to every link already kept, so links point in different directions.
- **unreachable node**: a vector with no incoming link, which no graph walk can return.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-26.

- [Efficient and robust approximate nearest neighbor search using Hierarchical Navigable Small World graphs (Malkov and Yashunin)](https://arxiv.org/abs/1603.09320) - the algorithm; `mL = 1/ln(M)`, the range of `M`, `Mmax0 = 2M`, the `efConstruction` criterion and the neighbour-selection heuristic (Algorithms 1 to 4 and Section 4).
- [The Faiss library (Douze et al., 2024)](https://arxiv.org/abs/2401.08281) and the Faiss wiki pages [Guidelines to choose an index](https://github.com/facebookresearch/faiss/wiki/Guidelines-to-choose-an-index), [Faiss indexes](https://github.com/facebookresearch/faiss/wiki/Faiss-indexes) and [Indexing 1M vectors](https://github.com/facebookresearch/faiss/wiki/Indexing-1M-vectors) - bytes per vector for HNSW, and the SIFT1M `efSearch` figures.
- [Qdrant: Filterable HNSW (2019 design article)](https://qdrant.tech/articles/filterable-hnsw/) - why skipping nodes that fail a filter can disconnect the graph.
- [ANN-Benchmarks (Aumüller, Bernhardsson, Faithfull, 2018)](https://arxiv.org/abs/1807.05614) - how graph indexes are compared with others.
- Data and model: [fancyzhx/dbpedia_14](https://huggingface.co/datasets/fancyzhx/dbpedia_14) (CC BY-SA 3.0) and [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2).

---

## Next

Continue to **[15-ivf-product-quantization-and-other-indexes](../15-ivf-product-quantization-and-other-indexes/README.md)** for the indexes that partition the space or compress the vectors, and what they trade against HNSW.
