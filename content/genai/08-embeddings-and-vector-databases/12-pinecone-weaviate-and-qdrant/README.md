# Pinecone, Weaviate, and Qdrant

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Dedicated Vector Engines:**
> **Pick the engine by the question you must answer on every query, not by a feature list: which tenant, which filter, which mix of words and meaning.** All three engines store a vector, an id and a small bag of metadata, and all three search it with a graph index. They differ in how you say "only this customer's records" (a namespace, a tenant shard, a payload filter), in what happens when you forget to say it, and in where you can run them. Check those three things first, and measure the rest on your own data.

---

After this lesson you can say how Pinecone, Weaviate and Qdrant each model a record, a partition and a filter; write the request shapes for a Pinecone upsert and query; run a real Qdrant server on your own machine, create a collection and a payload index, and read its status fields; explain why a freshly loaded collection can report `indexed_vectors_count` of 0 and still answer correctly; and show with numbers why one hybrid weight (`alpha`) cannot be right for every query. Everything that ran, ran on this machine on 2026-12-26: a real Qdrant 1.21.0 server, a Pinecone-shaped stand-in that follows the documented request shapes, and 50,000 real text records embedded with `all-MiniLM-L6-v2`.

## 1. The question this lesson answers

Lesson 09 mapped the landscape and lessons 10 and 11 used Postgres and Chroma. Now the three names that most often appear next to "production vector database": Pinecone (a managed service), Weaviate (open source, with a managed cloud) and Qdrant (open source, with a managed cloud). When a team says "we outgrew pgvector", which of these do they move to, what changes in the code, what new mistakes become possible, and how do you test an engine you cannot, or do not want to, pay for?

You will not get a ranking. A benchmark between products would need the same hardware, the same index settings and your data, and nothing in this lesson claims one. What you get is the model each engine asks you to hold in your head, the exact request shapes, and a method for finding the failures that are silent.

---

## 2. Visual Mental Models

### What each engine makes you name on every request

```mermaid
flowchart TD
    A["Your application"] --> P["Pinecone: index plus namespace"]
    A --> W["Weaviate: collection plus tenant"]
    A --> Q["Qdrant: collection plus payload filter"]
    P --> R["Records: id, vector, metadata"]
    W --> S["Objects: uuid, properties, vector"]
    Q --> T["Points: id, vector, payload"]
```

The words differ and the thing is the same: a stored item is an id, a vector and some fields. What differs is the partition. In Pinecone the namespace is a first-class part of every call: the documentation says every upsert, query and other data operation targets one namespace. In Weaviate, a collection can have multi-tenancy turned on, and then each tenant is its own shard with its own vector index and object store. In Qdrant there is no partition object by default: you add a `tenant` field to the payload, index it, and filter on it in every query. You can mark that index as a tenant index (`is_tenant`), which the documentation lists among the payload index options.

### Where the three designs put the cost of getting it wrong

```mermaid
flowchart TD
    Q1["Query with the partition named"] --> OK["Only that tenant's records"]
    Q2["Query with the partition left out"] --> N1["Pinecone: not run here, see text"]
    Q2 --> N2["Weaviate: not run here, see text"]
    Q2 --> N3["Qdrant: searches every point"]
```

This second picture needs care. The Pinecone documentation names the default namespace `__default__` and states that each operation targets one namespace. The page I read does not say what a query without a namespace does, so the stand-in in Section 4 treats it as the default namespace and labels that as its own assumption. For Weaviate, the multi-tenancy page says a tenant collection holds one shard per tenant, and I did not run a Weaviate server, so I do not state what an untargeted query returns; read the current client error for your version. For Qdrant I ran it: a query without a filter searches every point, and a filter on a tenant value that does not exist returns an empty list and no error (Section 5). The practical rule is the same for all three: put the partition in one function that every query goes through, and make that function refuse an empty value.

### How hybrid search joins two result lists

```mermaid
flowchart TD
    Q["Query text and its embedding"] --> V["Vector search: nearest by meaning"]
    Q --> B["BM25: shared rare words"]
    V --> F["Fusion: alpha weights the two scores"]
    B --> F
    F --> R["One ranked list"]
```

Weaviate's documentation describes hybrid search as a vector search and a BM25F keyword search whose results are fused, with `alpha = 1` meaning pure vector search and `alpha = 0` pure keyword search. Relative Score Fusion has been the default since version 1.24; Ranked Fusion combines positions instead of scores. Qdrant builds the same idea from a different part: a query with `prefetch` sub-queries and a fusion step such as reciprocal rank fusion (Lesson 16). Pinecone supports records that carry a dense and a sparse vector. The weighting is yours to choose, and Section 4 shows a case where no single weight is right.

---

## 3. Worked Example: Sizing and Partitioning Before You Pick

> [!NOTE]
> **A constructed scenario, not a real incident.** The numbers below are arithmetic on this lesson's own corpus (50,000 text records, 14 categories, 384-dimension vectors), not a customer's workload. The method is the one you would apply to yours.

**Setup.** Suppose the 14 categories of the corpus were 14 customers, each allowed to see only its own records. There are two ways to partition: one namespace (or tenant) per customer, or one shared collection with a `tenant` field and a filter. The vectors are `float32`, so each takes $4d = 1{,}536$ bytes. The FAISS wiki gives a per-vector memory cost of `d*4 + M*2*4` bytes for an HNSW index over flat vectors, which for $M = 16$ adds 128 bytes of graph links on top of the 1,536.

**Calculation.** The program below applies that formula at four sizes and compares a shared 50,000-record space with 14 partitions of about 3,571 records.

```python
# Memory arithmetic for the raw vectors and an HNSW graph, using the FAISS wiki's per-vector formulas.
def gb(n_bytes): return n_bytes / 1e9
d, M = 384, 16
for n in (50_000, 1_000_000, 10_000_000, 100_000_000):
    raw = n * d * 4                               # float32 vectors: 4 * d bytes each
    hnsw = n * (d * 4 + M * 2 * 4)                # FAISS wiki: d*4 + M*2*4 bytes per vector for HNSW,Flat
    print(f"N={n:>11,}: raw vectors {gb(raw):>7.2f} GB, with HNSW links (M={M}) {gb(hnsw):>7.2f} GB, links add {100 * (hnsw - raw) / raw:.0f}%")

# Namespace-per-tenant against one shared namespace, using this lesson's 50,000 records
per_tenant = 50_000 // 14
print(f"\n14 tenants of about {per_tenant:,} records: {per_tenant * d * 4 / 1e6:.1f} MB of vectors each; one shared namespace: {50_000 * d * 4 / 1e6:.1f} MB")
print(f"a query that must scan the whole shared namespace touches {14}x the data of a query inside one tenant's namespace")
```

**Output:**

```text
N=     50,000: raw vectors    0.08 GB, with HNSW links (M=16)    0.08 GB, links add 8%
N=  1,000,000: raw vectors    1.54 GB, with HNSW links (M=16)    1.66 GB, links add 8%
N= 10,000,000: raw vectors   15.36 GB, with HNSW links (M=16)   16.64 GB, links add 8%
N=100,000,000: raw vectors  153.60 GB, with HNSW links (M=16)  166.40 GB, links add 8%

14 tenants of about 3,571 records: 5.5 MB of vectors each; one shared namespace: 76.8 MB
a query that must scan the whole shared namespace touches 14x the data of a query inside one tenant's namespace
```

**What the numbers say.** At 384 dimensions the links are only 8% of the raw vectors, so the memory question is almost entirely about the vectors: 15.36 GB at ten million records, 153.6 GB at a hundred million. A single machine with 64 GB of RAM holds the first and not the second, which is the practical point at which a team starts to talk about sharding, quantisation (Lesson 15) or a managed service. The second half matters for cost rather than memory. The Pinecone page on multitenancy says search cost is based on namespace size at 1 read unit per 1 GB, and that a shared namespace with metadata filters costs more "because searches scan the entire namespace regardless of filters". If that rule is linear, a query inside one 5.5 MB tenant namespace reads one fourteenth of the data that a query over the 76.8 MB shared one does. The page does not give a price per read unit, so no money figure is computed here; the lesson is that the partition choice changes the amount of data a query touches.

**What goes wrong, and the fix.** Partitioning by namespace gives isolation by construction but puts a limit on the count: the Pinecone docs give 100 namespaces per serverless index on the Starter plan up to 1,000,000 on Enterprise (the page I read on 2026-12-26; plans change, so check yours). Partitioning by a payload filter has no such limit and relies on every query carrying the filter. The check that catches the failure is a test, not a review: run each tenant's query as a different tenant and assert that none of the returned ids belong to the first.

---

## 4. Runnable Python Example: A Pinecone-Shaped Stand-In and a Weaviate-Style Alpha

Pinecone is a hosted service and needs an API key, which this course does not use. The program below is a **local stand-in**: a small `http.server` that accepts the request bodies the Pinecone documentation describes and returns the documented response fields. It is not Pinecone. Its search is an exact cosine scan over a Python dictionary, it models no cost, no consistency delay and no limits beyond what is written, and every output below is "from a local stand-in that follows the documented shape, not from the provider".

What I took from the official pages (opened 2026-12-26): upsert takes `vectors` (each with `id`, `values`, optional `metadata`) and an optional `namespace`, and returns `upsertedCount`; the docs recommend batches of up to 1,000 vectors. Query takes `vector`, `topK` (1 to 10,000), `namespace`, `filter`, `includeMetadata` and `includeValues`, and returns `matches` (each with `id`, `score` and, if asked for, `metadata` and `values`) and the `namespace`. The only filter operators shown on the page I read were `$eq` and `$in`, so those are the only two the stand-in implements. Metadata must be a flat object whose values are strings, numbers, booleans or lists of strings, with 40 KB allowed per record. The default namespace is named `__default__`.

```python
import json, math, threading, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer

# ---- stand-in: follows the documented request/response SHAPE of Pinecone's upsert and query, not its behaviour at scale
STORE = {}                                   # namespace -> {id: (values, metadata)}
DEFAULT_NS = "__default__"                   # the documented name of the default namespace

def cosine(a, b):
    return sum(x * y for x, y in zip(a, b)) / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)))

def matches_filter(meta, flt):               # only $eq and $in, the two operators the docs page shows
    for field, cond in (flt or {}).items():
        if "$eq" in cond and meta.get(field) != cond["$eq"]: return False
        if "$in" in cond and meta.get(field) not in cond["$in"]: return False
    return True

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        ns = body.get("namespace") or DEFAULT_NS          # ASSUMPTION of the stand-in: omitted namespace means the default one
        if self.path == "/vectors/upsert":
            space = STORE.setdefault(ns, {})
            for v in body["vectors"]:
                space[v["id"]] = (v["values"], v.get("metadata", {}))
            out = {"upsertedCount": len(body["vectors"])}
        elif self.path == "/query":
            space = STORE.get(ns, {})
            scored = [(cosine(body["vector"], vals), i, meta, vals) for i, (vals, meta) in space.items()
                      if matches_filter(meta, body.get("filter"))]
            scored.sort(key=lambda t: -t[0])
            ms = []
            for s, i, meta, vals in scored[:body["topK"]]:
                m = {"id": i, "score": round(s, 4)}
                if body.get("includeMetadata"): m["metadata"] = meta
                if body.get("includeValues"): m["values"] = vals
                ms.append(m)
            out = {"matches": ms, "namespace": ns}
        else:
            self.send_error(404); return
        data = json.dumps(out).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(data)

server = HTTPServer(("127.0.0.1", 0), Handler); PORT = server.server_address[1]
threading.Thread(target=server.serve_forever, daemon=True).start()

def call(path, payload):
    req = urllib.request.Request(f"http://127.0.0.1:{PORT}{path}", json.dumps(payload).encode(), {"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req))

# ---- constructed data: 3-dimensional vectors, two tenants, plus two legacy records loaded without a namespace
upsert = {"namespace": "hospital-a", "vectors": [
    {"id": "a1", "values": [1.0, 0.1, 0.0], "metadata": {"topic": "dosage", "year": 2024}},
    {"id": "a2", "values": [0.9, 0.3, 0.1], "metadata": {"topic": "triage", "year": 2023}}]}
print("upsert request :", json.dumps(upsert))
print("upsert response:", call("/vectors/upsert", upsert))
call("/vectors/upsert", {"namespace": "hospital-b", "vectors": [{"id": "b1", "values": [1.0, 0.2, 0.0], "metadata": {"topic": "dosage", "year": 2024}}]})
call("/vectors/upsert", {"vectors": [{"id": "legacy1", "values": [1.0, 0.0, 0.0], "metadata": {"topic": "dosage", "year": 2019}},
                                     {"id": "legacy2", "values": [0.0, 1.0, 0.0], "metadata": {"topic": "billing", "year": 2019}}]})
print("namespaces now :", {ns: sorted(space) for ns, space in STORE.items()})

query = {"vector": [1.0, 0.0, 0.0], "topK": 3, "namespace": "hospital-a", "includeMetadata": True, "filter": {"topic": {"$eq": "dosage"}}}
print("\nquery request  :", json.dumps(query))
print("query response :", json.dumps(call("/query", query)))

# ---- the guard: a tenant id is required, and an empty one is an error, not "search everything"
def tenant_search(tenant, vector, top_k=3):
    if not tenant or not tenant.strip():
        raise ValueError("tenant id is required")
    return call("/query", {"vector": vector, "topK": top_k, "namespace": tenant, "includeMetadata": True})["matches"]

for label, tenant in (("hospital-a", "hospital-a"), ("empty string", ""), ("None", None)):
    try:
        ids = [m["id"] for m in tenant_search(tenant, [1.0, 0.0, 0.0])]
        print(f"guarded search with tenant {label!r:14}: {ids}")
    except ValueError as e:
        print(f"guarded search with tenant {label!r:14}: rejected ({e})")
print("unguarded call with no namespace        :", [m["id"] for m in call("/query", {"vector": [1.0, 0.0, 0.0], "topK": 3})["matches"]])
leak = [m["id"] for m in call("/query", {"vector": [1.0, 0.0, 0.0], "topK": 5, "namespace": "hospital-a"})["matches"]]
assert not any(i.startswith("b") for i in leak), "tenant isolation broken"
print("isolation test: hospital-a results", leak, "contain no hospital-b record")
server.shutdown()
```

**Output (from a local stand-in that follows the documented shape, not from the provider):**

```text
upsert request : {"namespace": "hospital-a", "vectors": [{"id": "a1", "values": [1.0, 0.1, 0.0], "metadata": {"topic": "dosage", "year": 2024}}, {"id": "a2", "values": [0.9, 0.3, 0.1], "metadata": {"topic": "triage", "year": 2023}}]}
upsert response: {'upsertedCount': 2}
namespaces now : {'hospital-a': ['a1', 'a2'], 'hospital-b': ['b1'], '__default__': ['legacy1', 'legacy2']}

query request  : {"vector": [1.0, 0.0, 0.0], "topK": 3, "namespace": "hospital-a", "includeMetadata": true, "filter": {"topic": {"$eq": "dosage"}}}
query response : {"matches": [{"id": "a1", "score": 0.995, "metadata": {"topic": "dosage", "year": 2024}}], "namespace": "hospital-a"}
guarded search with tenant 'hospital-a'  : ['a1', 'a2']
guarded search with tenant 'empty string': rejected (tenant id is required)
guarded search with tenant 'None'        : rejected (tenant id is required)
unguarded call with no namespace        : ['legacy1', 'legacy2']
isolation test: hospital-a results ['a1', 'a2'] contain no hospital-b record
```

The filtered query returned one record, not three, because only `a1` has `topic` equal to `dosage`: a filter narrows the candidate set before the top-k is cut. The unguarded call shows the shape of the risk without claiming that Pinecone does exactly this: a request that names no partition ran against whatever the service treats as the default, and here that held two legacy records that belonged to nobody. The guard is five lines, and the test at the end is the one to keep in your CI: it asks as one tenant and asserts that no id of another appears. A test like this fails only if the isolation is actually broken, which is why it is worth more than a code review that "checks the namespace is passed".

### A Weaviate-style alpha on real text

Weaviate's hybrid call takes an `alpha`. The next program is **my implementation of the idea, not Weaviate's code**: it takes the top 100 candidates from a vector search and the top 100 from BM25 (the `rank_bm25` package, 0.2.2), scales each side's scores to 0 to 1 within the candidate set, and ranks by `alpha * vector + (1 - alpha) * bm25`. Weaviate's own relative score fusion is described on its page as using the keyword and vector relative scores; I did not read its source, so treat the numbers below as a property of this simple scheme.

The corpus is 50,000 records sampled with a fixed seed (`random.Random(0)`) from the DBpedia-14 train split (`fancyzhx/dbpedia_14`, CC BY-SA 3.0): an entity title and an abstract, embedded as `title. abstract` with `sentence-transformers/all-MiniLM-L6-v2` truncated to 128 tokens. Lessons 13 to 17 reuse exactly this corpus. This is the script that builds it (plain block: it needs `datasets` and `sentence-transformers`, and I ran it with sentence-transformers 6.3.0 and torch 2.16.0 on the CPU; embedding the 50,000 records took 477 seconds on this shared machine):

```python
import numpy as np, random, json
from datasets import load_dataset
from sentence_transformers import SentenceTransformer
ds = load_dataset("fancyzhx/dbpedia_14")
names = ds["train"].features["label"].names
idx = random.Random(0).sample(range(len(ds["train"])), 50000)
docs = [(ds["train"][i]["title"], ds["train"][i]["content"].strip(), names[ds["train"][i]["label"]]) for i in idx]
qi = random.Random(1).sample(range(len(ds["test"])), 500)               # 500 query records from the test split
qs = [(ds["test"][i]["title"], ds["test"][i]["content"].strip(), names[ds["test"][i]["label"]]) for i in qi]
json.dump({"docs": docs, "queries": qs}, open("corpus.json", "w"))
m = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu"); m.max_seq_length = 128
D = m.encode([f"{a}. {b}" for a, b, _ in docs], batch_size=128, normalize_embeddings=True)
Q = m.encode([f"{a}. {b}" for a, b, _ in qs], batch_size=64, normalize_embeddings=True)
np.save("D.npy", D.astype(np.float32)); np.save("Q.npy", Q.astype(np.float32))
print(D.shape, Q.shape, "unit norm:", float(np.linalg.norm(D[0])))
```

The 14 category names are Company, EducationalInstitution, Artist, Athlete, OfficeHolder, MeanOfTransportation, Building, NaturalPlace, Village, Animal, Plant, Album, Film and WrittenWork, between 3,471 and 3,668 records each in the sample.

Three sets of 300 queries each have exactly one right answer, the record they were made from. **Rare word**: one alphabetic word of at least six letters that appears in no other record of the 50,000 and not in its own title. **Typos**: the entity's title with one inner letter deleted from every word of four letters or more. **Clean title**: the title as written. The program reports how often the target is ranked first. The helper that builds the rare-word and typo sets (`hq.json`; the title sets are the titles of 300 randomly chosen records, `random.Random(5)`) is:

```python
import json, re, random, collections
docs = json.load(open("corpus.json"))["docs"]
tok = lambda s: re.findall(r"[a-z0-9]+", s.lower())
df = collections.Counter()
for a, b, _ in docs: df.update(set(tok(a + " " + b)))             # in how many records does each word appear?
rng = random.Random(7)
order = list(range(len(docs))); rng.shuffle(order)
rare = []
for i in order:
    title = set(tok(docs[i][0]))
    cand = [w for w in tok(docs[i][1]) if df[w] == 1 and w not in title and len(w) >= 6 and w.isalpha()]
    if cand: rare.append((i, rng.choice(cand)))
    if len(rare) == 300: break
def typo(w, r):
    if len(w) < 4: return w
    k = r.randrange(1, len(w) - 1); return w[:k] + w[k + 1:]
typos = [(i, " ".join(typo(w, rng) for w in docs[i][0].split())) for i in order[:300]]
json.dump({"rare": rare, "typos": typos}, open("hq.json", "w"))
print(rare[:3], typos[:3])
```

The rare-word and typo queries are then embedded with the same model, in the same way as the documents (saved as `hq_rare.npy`, `hq_typos.npy` and `title_emb.npy`).

```python
import json, re, numpy as np, time, importlib.metadata as md
from rank_bm25 import BM25Okapi
print("rank_bm25", md.version("rank_bm25"), "numpy", np.__version__)
docs = json.load(open("corpus.json"))["docs"]; D = np.load("D.npy"); hq = json.load(open("hq.json"))
tok = lambda s: re.findall(r"[a-z0-9]+", s.lower())
bm = BM25Okapi([tok(f"{a} {b}") for a, b, _ in docs])
def norm(x):
    lo, hi = x.min(), x.max()
    return (x - lo) / (hi - lo) if hi > lo else np.zeros_like(x)
def fuse(v, b, alpha, pool=100):    # each side contributes its top 100, scores min-max scaled, then alpha * vector + (1 - alpha) * bm25
    cand = np.array(sorted(set(np.argsort(-v)[:pool]) | set(np.argsort(-b)[:pool])))
    s = alpha * norm(v[cand]) + (1 - alpha) * norm(b[cand])
    return cand[np.argsort(-s)]
sets = {"rare word": (hq["rare"], np.load("hq_rare.npy")), "typos": (hq["typos"], np.load("hq_typos.npy"))}
T = np.load("title_emb.npy"); sel = json.load(open("title_sel.json"))
sets["clean title"] = ([(i, docs[i][0]) for i in sel], T)
alphas = [0.0, 0.25, 0.5, 0.75, 1.0]
print("example queries:", {k: v[0][:2] for k, v in sets.items()})
print(f"{'query set':<12}" + "".join(f"  a={a:<4}" for a in alphas) + "   (share of 300 queries with the target document at rank 1)")
for name, (qs, E) in sets.items():
    hit = {a: 0 for a in alphas}
    for (i, text), e in zip(qs, E):
        v = D @ e; b = bm.get_scores(tok(text))
        for a in alphas: hit[a] += int(fuse(v, b, a)[0] == i)
    print(f"{name:<12}" + "".join(f"  {hit[a]/len(qs):.3f} " for a in alphas))
```

This program needs `numpy`, `rank_bm25` and the embedded corpus, so it is a plain block, not a Run-button block.

**Output:**

```text
rank_bm25 0.2.2 numpy 2.5.5
example queries: {'rare word': [[19017, 'camanche'], [11078, 'cincinnatia']], 'typos': [[15305, 'Gainboro Brach of the Ronoke Ciy Publc Librry'], [15232, 'Cliffrd Hnsen']], 'clean title': [(40822, 'Elvin Jones'), (16740, 'Richard Osborne')]}
query set     a=0.0   a=0.25  a=0.5   a=0.75  a=1.0    (share of 300 queries with the target document at rank 1)
rare word     1.000   1.000   1.000   0.320   0.040 
typos         0.067   0.223   0.253   0.257   0.223 
clean title   0.980   0.990   0.997   1.000   0.983 
```

Read the table by rows. For a **rare word**, pure BM25 finds the record every time (1.000) and pure vector search finds it for 4% of queries: MiniLM has no way to know that "camanche" is the word that identifies one record. The row also shows something the Weaviate page does not warn about: with this scaling, `alpha = 0.75` already drops to 0.320, because after min-max scaling the vector side's small differences are stretched to the same 0 to 1 range as BM25's large ones, so they outvote it. For **typos**, the order reverses: BM25 gets 6.7% because a misspelt token matches nothing, vector search gets 22.3%, and a mix gets at most 25.7% (still poor: a 384-dimension model with sub-word tokens survives typos only partly). For **clean titles** everything works and the best is 1.000 at 0.75. No `alpha` is best on all three rows: 0.5 is the best compromise here (1.000, 0.253, 0.997), but only because these are the three query mixes I made. Your users' mix is the thing to measure, and the identifier-heavy part of it is exactly where a high `alpha` hurts.

**A caveat found later (Lesson 16).** The BM25 side of this program takes the top 100 by score even when fewer than 100 documents contain the query word, so for a rare word it pads the pool with documents that score exactly zero and have nothing to do with the query. Min-max scaling uses the pool's smallest and largest values, so that padding changes the fused scores: when Lesson 16 left the zero-score documents out, the same `alpha = 0.5` ranked the target first for 0.650 of the rare-word queries instead of 1.000 (and `alpha = 0.75` gave 0.073 instead of 0.320). The table above is correct for the program as printed, and the conclusion that no single `alpha` fits every query class stands, but the exact figures belong to this pool; the dependence on the pool is itself the finding.

---

## 5. Practical CLI Workflows: A Real Qdrant Server

Qdrant publishes a Windows build of the server. I downloaded `qdrant-x86_64-pc-windows-msvc.zip` (32,905,601 bytes) from the project's GitHub release `v1.21.0` (published 2026-12-21 according to the release API), unzipped it into its own folder and ran `qdrant.exe` with the HTTP port set to 16333 and telemetry off. No Docker was used. Python client: `qdrant-client` 1.21.0, which matches. The REST outputs below are pasted from `curl`; I replaced the numeric `time` field of each response with `T` to keep the listing short.

### Step 1: is it up, and which version?

```bash
curl -s http://127.0.0.1:16333/
curl -s http://127.0.0.1:16333/healthz
```

```text
{"title":"qdrant - vector search engine","version":"1.21.0","commit":"59dc45d1027ff33546093a6448b28a53d719544b"}
healthz check passed
```

### Step 2: a collection, a tenant index, three points, a filtered query

The tenant index is created before any data, because the Qdrant documentation says to create payload indexes before ingesting data and that filter-aware HNSW edges are only added when the HNSW index is built after the payload indexes exist.

```bash
H=http://127.0.0.1:16333
curl -s -X PUT $H/collections/cli12 -H 'Content-Type: application/json' -d '{"vectors":{"size":4,"distance":"Cosine"}}'
curl -s -X PUT $H/collections/cli12/index -H 'Content-Type: application/json' -d '{"field_name":"tenant","field_schema":{"type":"keyword","is_tenant":true}}'
curl -s -X PUT "$H/collections/cli12/points?wait=true" -H 'Content-Type: application/json' -d '{"points":[{"id":1,"vector":[1,0,0,0],"payload":{"tenant":"a","topic":"dosage"}},{"id":2,"vector":[0.9,0.3,0,0],"payload":{"tenant":"b","topic":"dosage"}},{"id":3,"vector":[0,1,0,0],"payload":{"tenant":"a","topic":"billing"}}]}'
curl -s -X POST $H/collections/cli12/points/query -H 'Content-Type: application/json' -d '{"query":[1,0,0,0],"limit":2,"filter":{"must":[{"key":"tenant","match":{"value":"a"}}]},"with_payload":true}'
```

```text
{"result":true,"status":"ok","time":T}
{"result":{"operation_id":2,"status":"acknowledged"},"status":"ok","time":T}
{"result":{"operation_id":3,"status":"completed"},"status":"ok","time":T}
{"result":{"points":[{"id":1,"version":3,"score":1.0,"payload":{"tenant":"a","topic":"dosage"}},{"id":3,"version":3,"score":0.0,"payload":{"tenant":"a","topic":"billing"}}]},"status":"ok","time":T}
```

Two details. The index request returned `"status":"acknowledged"`, not `"completed"`, because I did not pass `wait=true`: the call returned before the work finished, which matters in a script that creates an index and immediately loads data. And point 2, which is closer to the query than point 3 (cosine 0.949 against 0.0), is absent: it belongs to tenant `b`, so the filter removed it before ranking.

### Step 3: what a wrong tenant looks like

```bash
curl -s -X POST $H/collections/cli12/points/query -H 'Content-Type: application/json' -d '{"query":[1,0,0,0],"limit":2,"filter":{"must":[{"key":"tenant","match":{"value":"zzz"}}]}}'
curl -s $H/collections/cli12 | python -c "import json,sys; r=json.load(sys.stdin)['result']; print({k:r[k] for k in ('status','points_count','indexed_vectors_count','segments_count','payload_schema')})"
```

```text
{"result":{"points":[]},"status":"ok","time":T}
{'status': 'green', 'points_count': 3, 'indexed_vectors_count': 0, 'segments_count': 8, 'payload_schema': {'tenant': {'data_type': 'keyword', 'params': {'type': 'keyword', 'is_tenant': True}, 'points': 3}}}
```

A tenant that does not exist is not an error: HTTP 200, status `ok`, an empty list. So "no results" can mean a tenant with no data, a typo in the tenant string, or a bug upstream that sent the wrong tenant, and the engine will not tell you which. The status line shows a collection with three points, eight segments and no vectors indexed; the next section explains why that is expected.

### Step 4: 50,000 real points, and the surprise in `indexed_vectors_count`

The script creates a collection with `m=16` and `ef_construct=100`, two payload indexes (`category` as a keyword, `words` as an integer) before the load, and uploads the 50,000 embedded records in batches of 1,000 with payload `{title, category, words}`.

```python
import json, time, numpy as np, importlib.metadata as md
from qdrant_client import QdrantClient, models
print("qdrant-client", md.version("qdrant-client"))
c = QdrantClient(url="http://127.0.0.1:16333", prefer_grpc=False, timeout=120)
docs = json.load(open("corpus.json"))["docs"]; D = np.load("D.npy"); Q = np.load("Q.npy")
name = "docs12"
c.create_collection(name, vectors_config=models.VectorParams(size=384, distance=models.Distance.COSINE),
                    hnsw_config=models.HnswConfigDiff(m=16, ef_construct=100))
c.create_payload_index(name, "category", models.PayloadSchemaType.KEYWORD)
c.create_payload_index(name, "words", models.PayloadSchemaType.INTEGER)
t = time.time()
for s in range(0, len(docs), 1000):
    pts = [models.PointStruct(id=i, vector=D[i].tolist(), payload={"title": docs[i][0], "category": docs[i][2], "words": len(docs[i][1].split())})
           for i in range(s, min(s + 1000, len(docs)))]
    c.upsert(name, points=pts, wait=True)
print(f"upserted {len(docs)} points in {time.time()-t:.1f} s")
def show(tag):
    info = c.get_collection(name)
    print(f"{tag}: status {info.status}, points {info.points_count}, indexed_vectors {info.indexed_vectors_count}, segments {info.segments_count}, indexing_threshold {info.config.optimizer_config.indexing_threshold} kB")
    return info
time.sleep(10); info = show("after the upload")
print("hnsw config:", info.config.hnsw_config)
print("payload schema:", {k: (str(v.data_type), v.points) for k, v in info.payload_schema.items()})
def run(filt=None, n=200, **params):
    out = []; t = time.time()
    for q in Q[:n]:
        r = c.query_points(name, query=q.tolist(), limit=10, query_filter=filt, search_params=models.SearchParams(**params))
        out.append([p.id for p in r.points])
    return out, (time.time() - t) / n * 1000
def rec(a, b): return np.mean([len(set(x) & set(y)) / 10 for x, y in zip(a, b)])
gt, lat = run(exact=True); print(f"exact=True: {lat:.1f} ms per query (this includes the HTTP round trip and JSON of the Python client)")
r, lat = run(); print(f"default, no HNSW built yet: recall@10 {rec(r, gt):.3f}, {lat:.1f} ms per query")
t = time.time()
c.update_collection(name, optimizers_config=models.OptimizersConfigDiff(indexing_threshold=1000))
while True:
    info = c.get_collection(name)
    if info.indexed_vectors_count == info.points_count and str(info.status).lower().endswith("green"): break
    time.sleep(1)
print(f"lowered indexing_threshold to 1000 kB; waited {time.time()-t:.0f} s")
info = show("after indexing")
```

The program is library-dependent (`qdrant-client`, `numpy`, a running server), so it is a plain block.

**Output (this machine, one run, 2026-12-26, real Qdrant 1.21.0 server):**

```text
qdrant-client 1.21.0
upserted 50000 points in 21.2 s
after the upload: status green, points 50000, indexed_vectors 0, segments 8, indexing_threshold 10000 kB
hnsw config: m=16 ef_construct=100 full_scan_threshold=10000 max_indexing_threads=0 on_disk=False memory=None payload_m=None inline_storage=None indexing_algorithm=None indexing_effort=None
payload schema: {'words': ('integer', 50000), 'category': ('keyword', 50000)}
exact=True: 32.4 ms per query (this includes the HTTP round trip and JSON of the Python client)
default, no HNSW built yet: recall@10 1.000, 39.6 ms per query
lowered indexing_threshold to 1000 kB; waited 17 s
after indexing: status green, points 50000, indexed_vectors 50000, segments 8, indexing_threshold 1000 kB
```

This is the part worth remembering. After a successful upload the collection was `green` and held 50,000 points, but `indexed_vectors_count` was 0: no HNSW graph existed yet, so every default search was a full scan of the segments (the recall against exact search was 1.000 because it *was* exact). The reason is Qdrant's optimiser: its `indexing_threshold` (10,000 kB here) is the segment size above which a segment is given a vector index, and the upload had been spread over 8 segments of about 6,250 points. At 384 float32 dimensions that is 6,250 x 1,536 bytes = 9.6 MB per segment, just under the threshold; this arithmetic is consistent with the 0, but I did not read the optimiser's source to prove it is the rule at work. Lowering the threshold to 1,000 kB made the optimiser build the graphs, which took 17 seconds, and `indexed_vectors_count` became 50,000. A deployment that checks `status == green` and nothing else would have run on full scans while believing it had an ANN index.

### Step 5: recall and server time, with the index built

The Python client's per-call time includes its own HTTP and JSON work (about 35 ms per call here, whatever the search did), so this step posts to the REST endpoint directly and reads the `time` field of the response, which Qdrant reports as the server's own processing time in seconds. Recall is measured against `exact: true` over the first 200 query records, `hnsw_ef` is the search-time beam width (Lesson 14), and the filtered runs use `category = Plant`, which matches 3,558 of the 50,000 points.

```python
import json, urllib.request, numpy as np, statistics
Q = np.load("Q.npy")
URL = "http://127.0.0.1:16333/collections/docs12/points/query"
def post(url, body):
    req = urllib.request.Request(url, json.dumps(body).encode(), {"Content-Type": "application/json"})
    return json.load(urllib.request.urlopen(req))
def run(n=200, flt=None, **params):
    ids, times = [], []
    for q in Q[:n]:
        body = {"query": q.tolist(), "limit": 10, "params": params}
        if flt: body["filter"] = flt
        r = post(URL, body); ids.append([p["id"] for p in r["result"]["points"]]); times.append(r["time"] * 1000)
    return ids, statistics.median(times)
rec = lambda a, b: np.mean([len(set(x) & set(y)) / 10 for x, y in zip(a, b)])
gt, t = run(exact=True); print(f"exact=true          : median server time {t:.2f} ms")
for ef in (8, 16, 64, 256):
    r, t = run(hnsw_ef=ef); print(f"hnsw_ef={ef:>3}          : recall@10 {rec(r, gt):.3f}, median server time {t:.2f} ms")
f = {"must": [{"key": "category", "match": {"value": "Plant"}}]}
gtf, t = run(flt=f, exact=True); print(f"Plant, exact=true   : median server time {t:.2f} ms")
r, t = run(flt=f, hnsw_ef=64); print(f"Plant, hnsw_ef=64   : recall@10 {rec(r, gtf):.3f}, median server time {t:.2f} ms")
f2 = {"must": [{"key": "category", "match": {"value": "Plant"}}, {"key": "words", "range": {"gte": 80}}]}
n = post("http://127.0.0.1:16333/collections/docs12/points/count", {"filter": f2, "exact": True})["result"]["count"]
gtf2, t = run(flt=f2, exact=True); r, t2 = run(flt=f2, hnsw_ef=64)
print(f"Plant and words>=80 ({n} points): exact {t:.2f} ms; hnsw_ef=64 recall@10 {rec(r, gtf2):.3f}, {t2:.2f} ms")
```

**Output (this machine, one run, shared with other work):**

```text
exact=true          : median server time 11.40 ms
hnsw_ef=  8         : recall@10 0.968, median server time 9.95 ms
hnsw_ef= 16         : recall@10 0.980, median server time 11.87 ms
hnsw_ef= 64         : recall@10 0.998, median server time 15.22 ms
hnsw_ef=256         : recall@10 0.999, median server time 13.68 ms
Plant, exact=true   : median server time 4.18 ms
Plant, hnsw_ef=64   : recall@10 1.000, median server time 3.79 ms
Plant and words>=80 (185 points): exact 1.55 ms; hnsw_ef=64 recall@10 1.000, 1.63 ms
```

Recall rises with `hnsw_ef` as it should (0.968 at 8, 0.998 at 64), and the filtered searches found every true neighbour (1.000) at 64. What the table does not show is a speed advantage: at 50,000 points in 8 segments, exact search took 11.40 ms and the HNSW searches 10 to 15 ms, and the ordering among them (15.22 ms at 64, 13.68 ms at 256) is noise from a machine that other work was using. An index pays off when the scan it replaces is big; at this size it mostly does not, which is why lesson 13 builds the argument on larger N. Filters shrink the scan too: with 185 matching points the exact search is faster than any ANN search could be, which is the behaviour a query planner exploits.

---

## 6. Going Deeper: What the Engines Document

**Pinecone's storage model.** The architecture page describes each namespace's data as immutable files called slabs in distributed object storage, built by an index builder; writes are logged first ("Your write is durable at this point, and Pinecone processes it in the background"), new data sits in an in-memory memtable that every read also checks, and the builder moves it into slabs, using lightweight indexing for small slabs and heavier indexing as they merge into larger ones. Slabs are usually cached in memory or on local SSD, and a query for an uncached slab fetches it from object storage. Two consequences follow from the page and nothing more: a fresh write is searchable before it is indexed, and a rarely queried namespace may be slower on its first query than on its hundredth because its slabs are not cached. The page does not give a latency, so this lesson gives none for Pinecone. The same page does not use the phrase "eventual consistency", so this lesson does not either.

**Pinecone's limits that shape code.** Metadata is flat (no nested objects, no nulls), up to 40 KB per record. A query's `topK` is capped at 10,000 and a query vector at 20,000 values. A record's id is at most 512 characters; the upsert reference recommends batches of up to 1,000 vectors, and for imports of ten million or more records it points to a bulk import instead of upserts. The namespace count limit depends on the plan.

**Weaviate's filtering.** The concepts page describes pre-filtering: the inverted index produces an allow list of object ids, and the HNSW search runs over the graph normally but only admits ids on the list as results. The default filter strategy since version 1.34 is ACORN, aimed at filters that are uncorrelated with the query vector; `sweeping` is the older strategy, and a third, `pathseer`, was added in 1.40. When a filter is very restrictive the traversal becomes nearly exhaustive, so Weaviate can switch to a brute-force scan of the filtered set; the page gives the cutoff as "~15% of the dataset size" (configurable per collection). Tenants have states: active, inactive (stored on local disk) and offloaded (cloud storage; S3 only, on the page I read).

**Weaviate's client.** I installed `weaviate-client` 4.25.1 and inspected it without a server: `HybridFusion` has exactly two members, `RANKED` and `RELATIVE_SCORE`; `collection.query.hybrid` accepts `query`, `alpha`, `vector`, `query_properties`, `fusion_type`, `filters`, `limit` and more; and both `alpha` and `fusion_type` default to `None` in the client signature, which is the "depends on your client" the documentation hints at: if you do not set `alpha`, the server's default applies, not a number in your code. Set it explicitly and log it.

**Qdrant's indexes.** The indexing page lists the payload index types: keyword, integer, float, bool, geo, datetime, text and uuid, plus options for tenant indexes (`is_tenant`) and for the memory tier a payload index lives in. It also says the payload indexes let the query planner estimate how many points a filter matches, which is how it chooses a strategy. The 2019 design article on filterable HNSW explains why: if you simply skip graph nodes that fail the filter, then past a critical removal threshold the graph falls apart into disconnected islands and recall collapses, so Qdrant adds extra edges per payload value. That article is a design note from 2019, not a description of today's code, and the Qdrant search page lists an `acorn` search parameter, so the details have moved on. Lesson 16 measures what filters do to recall.

**What this lesson did not measure.** No latency comparison between the three products, no throughput under concurrency, no cost. The Qdrant timings in this lesson are one machine shared with other work, 8 segments and 50,000 points; at that size an exact scan finished in about the same server time as the HNSW search (Section 5, step 5). That says "do not benchmark at 50,000 points", not that HNSW does not help at 50 million.

---

## 7. Hands-On Lab: Run a Real Engine and Break Its Isolation

**Goal.** By the end you will have run the stand-in and a real Qdrant server, checked what the status fields say before and after indexing, and written the tenant test that fails when isolation fails.

**Setup.** Step 1 is stdlib Python (Run button). Steps 2 to 4 need a Qdrant server (the release zip for your platform, or `docker run -p 6333:6333 qdrant/qdrant`), `qdrant-client`, `numpy`, and the corpus of Section 4. Put the server's storage on a short path (see "What you should have noticed").

### Step 1: the stand-in and its guard

Run the program of Section 4. Add a record `b2` to `hospital-b` that is the closest vector to the query and assert that a search as `hospital-a` still returns neither `b1` nor `b2`. Then comment out the `if not tenant` line of `tenant_search` and call it with `""`. Which ids come back?

### Step 2: start the server and read the status

Start Qdrant, run Section 5 step 1 and step 2, and record the `version`. Then create a collection with 3 points and read `segments_count` and `indexed_vectors_count`.

### Step 3: the unindexed collection

Run Section 5 step 4. Record `indexed_vectors` after the upload and after you lower `indexing_threshold`, and the seconds it took on your machine.

### Step 4: a wrong tenant

Query the real collection with a filter `category = "plant"` (lower case) and then `category = "Plant"`. Record the number of results and the HTTP status of each.

### Change one thing and predict

In Step 4, filter on `category = "plant"` (lower case, but the stored value is `Plant`). **Predict** the HTTP status, the length of `points` and whether anything in the response tells you the value does not exist.

<details>
<summary>Answer</summary>

HTTP 200 and an empty `points` list; nothing marks the value as unknown. This is the same behaviour as the `zzz` tenant in Section 5 step 3, which returned `{"result":{"points":[]},"status":"ok"}`. A keyword match is exact and case sensitive, so `plant` matches no stored value. The defence is to validate tenant and category values against a known list before the query, and to treat an empty result for an expected tenant as an alert, not as "no data".
</details>

### Stretch

Create the collection a second time without the two payload indexes, load the same data, and compare filtered recall and server time for `category = "Plant"` with the indexed collection. Then add the indexes after loading, and check whether the answer changes after the optimiser has finished. No solution is given.

### What you should have noticed

Three things that never raised an error. A collection can be `green` with nothing indexed. A tenant that does not exist returns an empty list. And the machine matters: on this Windows laptop my first Qdrant run, with the storage path under a 140-character scratch folder, failed every payload index creation with `failed to open mutable map index on gridstore: The system cannot find the path specified (os error 3)`, while the same calls worked once the storage and snapshot paths were short (`C:\Users\tapan\AppData\Local\Temp\qx\s`). I suspect the 260-character Windows path limit; I did not confirm that in Qdrant's source, so treat it as a lead. A second Windows detail: my Python client took about 2 seconds per call with `http://localhost:16333` and about 35 ms with `http://127.0.0.1:16333`. I did not investigate the cause (name resolution is the usual suspect); use the numeric address when a local loop is slow.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets. None is an incident report.

<details>
<summary><b>Checkpoint 1: A tenant's search returns nothing, and the tenant exists.</b></summary>

**Situation.** Support reports that one customer's search returns an empty list since a deploy. The customer has data. No error is logged.

**Question.** What do you check, in order?

**Answer.** First, the exact string the service sends as the tenant, against the stored value (case, whitespace, an id that changed format): Section 5 showed that an unknown tenant gives 200 and an empty list, so the engine will not flag it. Second, count the customer's records with the filter alone (`POST /collections/NAME/points/count` with the filter and `"exact": true`): a count of 0 means the value is wrong or the data was never written, a positive count means the problem is in the vector part of the query. Third, the filter's field name: a misspelt payload key also matches nothing. A pass is a positive count and a result list that contains only that tenant. A fail is a count of 0, and the fix is on the writer's side or in the string the reader sends.
</details>

<details>
<summary><b>Checkpoint 2: Exact part numbers stop being found after switching on hybrid search.</b></summary>

**Situation.** A support-search team adds hybrid search with `alpha = 0.75` to improve natural-language queries. Queries that contain an exact identifier (a part code, an error number) now return the wrong record first.

**Question.** What do you check and what do you change?

**Answer.** Build a small labelled set of each kind of query (identifier-style and natural-language), the way Section 4 did, and compute the share ranked first for each `alpha` you can set. In this lesson's corpus the rare-word queries went from 1.000 at `alpha = 0.5` to 0.320 at 0.75 and 0.040 at 1.0, while clean titles stayed at or above 0.983 everywhere. So the check is per query class, not an average. The fix is a lower `alpha`, or routing identifier-looking queries to keyword search, or fusing by rank (Lesson 16) so scale does not decide the winner. Pass: every class stays above your threshold at the chosen `alpha`. Fail: one class collapses, which an average over all queries would hide.
</details>

<details>
<summary><b>Checkpoint 3: The collection is green, but searches are slow and the graph looks missing.</b></summary>

**Situation.** After a bulk load a collection reports `status: green` and 50,000 points. Latency per query is higher than in the benchmark you ran last week.

**Question.** What do you look at?

**Answer.** `indexed_vectors_count` against `points_count`, and `indexing_threshold` against the size of your segments. In Section 5 the count was 0 of 50,000 after the load, and searches were full scans. Lower the threshold or wait for the optimiser, then confirm the two counts are equal, and re-run the recall check against `exact=true`. If you added a payload index after loading, remember the documentation says filter-aware edges exist only if the HNSW index is built after the payload indexes, so schedule a rebuild. Pass: counts equal, recall at your target. Fail: counts differ, or recall against exact is low.
</details>

---

## Key takeaways

- **What do the three engines have in common?** A record is an id, a vector and flat metadata; the partition is a namespace in Pinecone, a tenant shard in Weaviate and a payload filter (optionally a tenant index) in Qdrant.
- **What is the risk that none of them removes?** A request that names no partition or a wrong one: in Qdrant a tenant that does not exist returned HTTP 200 with an empty list, and a request without a filter searched every point; put the tenant in one guarded function and test isolation in CI.
- **How do you test a hosted service you do not call?** Take the request and response shapes from its documentation, run a local stand-in that follows them, and label every output as the stand-in's; the stand-in tests your code, not the provider.
- **Why can `indexed_vectors_count` be 0 on a green collection?** Because Qdrant indexes a segment only above `indexing_threshold`: 50,000 points in 8 segments of about 9.6 MB stayed under the 10,000 kB default, searches were exact scans, and lowering it to 1,000 kB gave 50,000 indexed vectors after 17 seconds.
- **Can one hybrid `alpha` serve every query?** No: on 300 queries each, rare-word queries ranked the target first 1.000 of the time at `alpha = 0` and 0.040 at `alpha = 1`, typo queries peaked at 0.257 with a mix, and clean titles were at least 0.980 everywhere; measure per query class.
- **What does the partition choice change?** The data a query touches: 14 tenants of 3,571 records are 5.5 MB each against 76.8 MB shared, and Pinecone's page prices a search by namespace size.
- **Where does the memory go at 384 dimensions?** Into the vectors: HNSW links with M = 16 add 8% on top of 1,536 bytes per vector, so 10 million records need 15.36 GB raw and 16.64 GB with links.

## Glossary: terms in one line

- **namespace**: Pinecone's partition inside an index; every data operation targets exactly one.
- **tenant**: Weaviate's unit of isolation in a multi-tenant collection, one shard with its own vector index and objects.
- **payload**: the metadata stored with a Qdrant point, which filters and payload indexes act on.
- **payload index**: a lookup structure over one payload field (keyword, integer, float, bool, geo, datetime, text or uuid) that makes filtering fast and lets the planner estimate selectivity.
- **hybrid search**: fusing a vector search with a BM25 keyword search into one ranked list.
- **alpha**: Weaviate's hybrid weight, 1 for pure vector and 0 for pure keyword.
- **indexing_threshold**: the segment size in kB above which Qdrant builds a vector index for a segment.
- **stand-in**: a local program that returns responses in a service's documented shape, used to test client code without the service.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-26 unless noted.

- [Pinecone: Indexing overview](https://docs.pinecone.io/guides/index-data/indexing-overview) - namespaces, 40 KB metadata per record, flat metadata types, namespace limits by plan.
- [Pinecone: Query API reference](https://docs.pinecone.io/reference/api/2025-10/data-plane/query) and [Upsert API reference](https://docs.pinecone.io/reference/api/2025-10/data-plane/upsert) - request and response fields, `topK` up to 10,000, batches of up to 1,000.
- [Pinecone: Implement multitenancy](https://docs.pinecone.io/guides/index-data/implement-multitenancy) and [Manage namespaces](https://docs.pinecone.io/guides/manage-data/manage-namespaces) - namespace per tenant, read-unit cost by namespace size, the `__default__` namespace.
- [Pinecone: Database architecture](https://docs.pinecone.io/guides/get-started/database-architecture) - slabs, memtable, write and read paths.
- [Weaviate: Hybrid search](https://docs.weaviate.io/weaviate/search/hybrid), [Data concepts](https://docs.weaviate.io/weaviate/concepts/data) and [Filtering concepts](https://docs.weaviate.io/weaviate/concepts/filtering) - fusion methods and alpha, tenants as shards, allow-list pre-filtering, ACORN and the flat-search cutoff.
- [Qdrant: Filtering](https://qdrant.tech/documentation/concepts/filtering/), [Indexing](https://qdrant.tech/documentation/concepts/indexing/), [Search](https://qdrant.tech/documentation/concepts/search/) and [Hybrid queries](https://qdrant.tech/documentation/concepts/hybrid-queries/) - filter JSON, payload index types and `is_tenant`, `hnsw_ef` and `exact`, prefetch and fusion.
- [Qdrant: Filterable HNSW (2019 design article)](https://qdrant.tech/articles/filterable-hnsw/) - why naive filtering during graph traversal collapses recall.
- [Qdrant v1.21.0 release](https://github.com/qdrant/qdrant/releases/tag/v1.21.0) - the server binary used here.
- [FAISS wiki: Faiss indexes](https://github.com/facebookresearch/faiss/wiki/Faiss-indexes) and [Guidelines to choose an index](https://github.com/facebookresearch/faiss/wiki/Guidelines-to-choose-an-index) - bytes per vector for flat and HNSW indexes.
- [DBpedia-14 on Hugging Face (fancyzhx/dbpedia_14)](https://huggingface.co/datasets/fancyzhx/dbpedia_14) - the corpus, CC BY-SA 3.0. Embedding model: [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2).

---

## Next

Continue to **[13-exact-vs-approximate-search](../13-exact-vs-approximate-search/README.md)** to measure what an approximate index gives up against exact search, and what it saves.
