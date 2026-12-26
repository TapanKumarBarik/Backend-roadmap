# Chroma and Local Development

> **Difficulty**: Intermediate | **Estimated Time**: 70m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Local Vector Development:**
> **Decide three things yourself, because the defaults decide them for you.** Where the data lives (an in-memory client forgets everything at exit), which distance the collection uses (the default is the squared L2 distance, not cosine), and which model made the vectors (a collection that is given text embeds it with its own default model, whatever model made your stored vectors). Then check what the store did with every write, because the one that fails quietly is the write that is skipped: `add` with an id that already exists does nothing and says nothing, and a filter on the wrong type matches nothing and says nothing.

---

After this lesson you can run Chroma in its three local forms (in memory, in a folder, and as a server) and say what each one keeps and loses, create a collection with an explicit distance and read what each distance returns, tell `add` from `upsert` by what they do to an existing id, write metadata filters and know what happens when the type or the field name is wrong, say which embedding function a collection will use when you give it text, see what is on disk after you store 112 chunks, measure what 100,000 vectors cost in time and space and what a 1 percent filter does to a query, and judge the claim that an embedded store is fine for several writers by testing it. Every number below was produced on this machine on 2026-12-26 with `chromadb` 1.5.9, and the places where a result is a property of my data or my machine and not of Chroma are marked.

## 1. The question this lesson answers

Lesson 09 listed an embedded store as the second home for an index: persistence and metadata on top of a library, without a server to run. Lesson 10 put the same questions to Postgres. This lesson puts them to the store that most tutorials start with, Chroma, because that is where most projects begin. A tutorial that starts with `chromadb.Client()` and ten sentences ends in a notebook that works. The question is what it takes to go from that notebook to a service: what the three ways of running it change, what is on disk, how it behaves with a collection of 100,000 vectors and a filter, what the defaults hide, and where the embedded design stops being enough.

---

## 2. Visual Mental Models: Where the Data Lives, What Is in the Folder, and Who Makes the Vectors

### Three ways to run it

```mermaid
flowchart TD
    A["Your Python process"] --> B["EphemeralClient: everything in memory, gone at exit"]
    A --> C["PersistentClient(path): the same engine, data in a folder"]
    A -- "HTTP" --> D["chroma run --path folder: a server process that owns the folder"]
```

The first two run the engine inside your process: a call to `add` or `query` is a function call, not a network request. The third puts a separate process between your code and the folder, and any number of clients (`HttpClient`) can talk to it. The same collection code works on all three; what changes is who is allowed to touch the files. A fourth form, a hosted service (Chroma Cloud), exists and was not used for this lesson.

### What is in the folder

```mermaid
flowchart TD
    F["The persistence folder"] --> S["chroma.sqlite3: ids, documents, metadata, collection settings"]
    F --> H["One sub-folder per collection, named by its id"]
    H --> I["data_level0.bin, header.bin, length.bin, link_lists.bin: the HNSW index"]
```

This is what Section 5 found after storing 112 chunks, and what lab step 4 shows on a smaller collection. The SQLite file is the catalogue and the text; the binary files are the graph. You can copy or delete the whole folder as a unit, and you must not copy it while a process is writing into it.

### Who makes the vectors

```mermaid
flowchart TD
    W["add: ids and documents, no vectors"] -- "no vectors given" --> E["The collection's embedding function"]
    E --> V["Vectors stored with the ids"]
    X["add: ids and embeddings you computed"] --> V
    Z["query_texts: text only"] -- "same function again" --> E
```

If you hand Chroma documents without vectors, it embeds them with the collection's embedding function, and a query given as text goes through the same function. If you hand it vectors, it stores them as they are. The danger is the mixture: vectors from your model at write time and text queries at read time, which the collection embeds with a different model. Section 5 shows what the default function is and what a reopened collection reports about it.

### What a distance space returns

| Space (configuration) | What a query returns | Ordering for unit vectors | Notes |
|---|---|---|---|
| `l2` (the default) | the **squared** L2 distance | the same as cosine | for unit vectors it is 2 times the cosine distance |
| `cosine` | 1 minus the cosine similarity | the reference | between 0 and 2 |
| `ip` | 1 minus the inner product | the same as cosine for unit vectors | can be negative when vectors are longer than 1 |

The first row's "squared" and the third row's "1 minus" were checked on three constructed vectors in Section 5 (distances 1.0, 2.0 and 8.0 for squared L2, which is the square of 1, about 1.41 and about 2.83; and -5.0, -1.0 and 1.0 for the inner product space). The defaults of the HNSW index in `chromadb` 1.5.9, read from `collection.configuration`, are `space` l2, `ef_construction` 100, `ef_search` 100, `max_neighbors` 16, `resize_factor` 1.2 and `sync_threshold` 1000. The documentation page on collection configuration gives the same defaults.

---

## 3. Worked Example: The Handbook in Chroma

> [!NOTE]
> **Built from real data, not an incident.** The 112 chunks are the Markdown-structured chunks of lesson 07 (128-token sections with a heading path, from two documents of this repository), embedded with all-MiniLM-L6-v2 by our own code, and the 20 hand-written questions used since lesson 06. This is the same table that lesson 10 loaded into Postgres. The tenant labels (chunks that start on a multiple of 10 characters belong to tenant A) are made up.

We store the 112 chunks in a persistent collection, with the vectors we computed, the text of each chunk, and metadata (the document, the heading path, the character range, the tenant). Then we ask the 20 questions for their top 3 chunks. The answer lay in a retrieved chunk for 16 of the 20 questions and the whole answer in one retrieved chunk for 14, which is exactly what numpy gave in lesson 07 and Postgres gave in lesson 10. For the first question the three nearest chunks were 13, 12 and 74, with cosine distances 0.317, 0.3204 and 0.5608, again the same numbers as the Postgres table to four decimals. An exact search over 112 vectors cannot differ between engines, so this is a check of the plumbing (the ids, the vectors, the metadata) and not a comparison of speed or recall.

Two things in that run are worth the time. The first is the default space. A second collection, created without any configuration, returned the same three chunks with distances 0.634, 0.6407 and 1.1216, which are exactly twice the cosine distances. That is the identity for unit vectors, and it means that a similarity threshold you tune on one space is wrong on the other by a constant factor: a rule such as "drop results with distance above 0.5" keeps two of those three chunks in cosine and none in the default space. The second is what a reopened collection reports about its embedding function. After closing the client and opening the folder again, the collection had 112 chunks and the same scores, and `collection.configuration` named `DefaultEmbeddingFunction` as its embedding function, although we never used it to embed anything: the vectors came from our own model call.

**What goes wrong, and the fix.** Suppose that, a month later, someone writes a search endpoint that calls `collection.query(query_texts=[question])`. Chroma embeds the question with the collection's embedding function, which is the default model. If your stored vectors came from the same model, the query is fine (Section 5 shows that Chroma's default produced vectors identical to sentence-transformers' for the same text, cosine 1.000000). If they came from another model, there are two cases. When the dimensions differ, Chroma refuses with an error that names both numbers (shown below). When they happen to be equal (two different 384-dimension models), nothing is refused, and the query compares vectors from two different spaces, which gives plausible-looking, wrong neighbours. I did not run the second case, since it needs a second model, and the reasoning is that nothing in the stored data records which model made a vector. The fix is a habit: pass `embedding_function` explicitly when you create or open a collection, or never pass text and compute every vector yourself, and write the model name and version into the collection's metadata so that the next engineer can check it.

---

## 4. Runnable Python Example: Distances and a Toy Collection, by Hand

Both programs use only the standard library, so the Run button works. The first writes the three spaces out and shows when they agree. The vectors are **constructed**: three short vectors for the first table, three unit vectors for the second.

```python
"""The three distance spaces of a Chroma collection, written out, on three constructed vectors."""
import math

def sq_l2(a, b):  return sum((x - y) ** 2 for x, y in zip(a, b))               # space "l2": the SQUARED distance
def cosine(a, b):                                                                # space "cosine": 1 - cosine similarity
    return 1 - sum(x * y for x, y in zip(a, b)) / (math.hypot(*a) * math.hypot(*b))
def ip(a, b):     return 1 - sum(x * y for x, y in zip(a, b))                   # space "ip": 1 - inner product

docs = {"a": [3.0, 0.0], "b": [1.0, 1.0], "c": [0.0, 2.0]}
query = [2.0, 0.0]
for name, fn in (("l2", sq_l2), ("cosine", cosine), ("ip", ip)):
    d = {k: round(fn(query, v), 4) for k, v in docs.items()}
    print(f"space={name:6} order {sorted(d, key=d.get)}  distances {[d[k] for k in sorted(d, key=d.get)]}")

print("\nthe same three on unit vectors (what a normalised sentence model returns)")
def unit(v):
    n = math.hypot(*v); return [x / n for x in v]
u_query, u_docs = unit([2.0, 1.0]), {k: unit(v) for k, v in {"a": [3.0, 0.5], "b": [1.0, 1.0], "c": [0.1, 2.0]}.items()}
print(f"{'doc':4} {'l2':>8} {'cosine':>8} {'ip':>8} {'2 x cosine':>11}")
for k, v in u_docs.items():
    print(f"{k:4} {sq_l2(u_query, v):8.4f} {cosine(u_query, v):8.4f} {ip(u_query, v):8.4f} {2 * cosine(u_query, v):11.4f}")
print("\nfor unit vectors the squared L2 distance is 2 x the cosine distance and the ip distance equals the cosine distance:")
print("the three spaces give one ranking, and only the size of the numbers (and so any threshold you set) changes.")
```

**Output:**

```text
space=l2     order ['a', 'b', 'c']  distances [1.0, 2.0, 8.0]
space=cosine order ['a', 'b', 'c']  distances [0.0, 0.2929, 1.0]
space=ip     order ['a', 'b', 'c']  distances [-5.0, -1.0, 1.0]

the same three on unit vectors (what a normalised sentence model returns)
doc        l2   cosine       ip  2 x cosine
a      0.0884   0.0442   0.0442      0.0884
b      0.1026   0.0513   0.0513      0.1026
c      1.0174   0.5087   0.5087      1.0174

for unit vectors the squared L2 distance is 2 x the cosine distance and the ip distance equals the cosine distance:
the three spaces give one ranking, and only the size of the numbers (and so any threshold you set) changes.
```

On the three plain vectors the three spaces rank a, b, c identically but return numbers of very different sizes: squared L2 gives 1, 2 and 8, cosine gives 0, 0.2929 and 1, and the inner product space gives -5, -1 and 1. The inner product is the one that depends on the length of the vectors: document a is long (3 against the query's 2), so its inner product distance is -5, far below zero. Once the vectors are unit length, the second table shows that the squared L2 column is exactly twice the cosine column, and the inner product distance equals the cosine distance. A model that returns unit vectors (MiniLM with normalisation does) therefore gives the same ranking in any of the three spaces, and a model that does not can rank differently in each. If you do not know which kind yours is, compute the length of ten of its vectors before choosing a space.

The second program is a **toy** collection, forty lines of plain Python that follow the behaviours Section 5 observed on the real one, written down so that you can see the rules without a library: `add` skips an id that exists, `upsert` replaces it, the first vector fixes the dimension, and a filter compares both the value and the type. It is a model of the observed behaviour, not Chroma's code, and its search is exact where Chroma's is approximate.

```python
"""A toy collection that follows the behaviours of Section 5: what add, upsert, a wrong dimension and a filter do."""
import math

class ToyCollection:
    def __init__(self):
        self.rows, self.dim = {}, None                  # id -> (vector, metadata)

    def add(self, ids, vectors, metas):
        for i, v, m in zip(ids, vectors, metas):
            self._check(v)
            if i not in self.rows:                      # an existing id is skipped, silently
                self.rows[i] = (v, m)

    def upsert(self, ids, vectors, metas):
        for i, v, m in zip(ids, vectors, metas):
            self._check(v); self.rows[i] = (v, m)       # an existing id is replaced

    def _check(self, v):
        if self.dim is None:
            self.dim = len(v)                           # the first vector fixes the dimension
        elif len(v) != self.dim:
            raise ValueError(f"expecting dimension {self.dim}, got {len(v)}")

    def query(self, q, n, where=None):
        self._check(q)
        ok = lambda m: all(m.get(k, object()) == want and type(m.get(k)) is type(want) for k, want in (where or {}).items())
        hits = [(1 - sum(a * b for a, b in zip(q, v)) / (math.hypot(*q) * math.hypot(*v)), i) for i, (v, m) in self.rows.items() if ok(m)]
        return [i for _, i in sorted(hits)[:n]]         # an exact search of the rows that pass the filter

c = ToyCollection()
c.add(["x"], [[1.0, 0.0]], [{"doc_id": 1042}])
c.add(["x"], [[0.0, 1.0]], [{"doc_id": 7}])
print("add of an existing id keeps the first row:", c.rows["x"])
c.upsert(["x"], [[0.0, 1.0]], [{"doc_id": 7}])
print("upsert replaces it:                        ", c.rows["x"])
try:
    c.add(["y"], [[1.0, 0.0, 0.0]], [{}])
except ValueError as e:
    print("a vector of the wrong length:              ", e)

c2 = ToyCollection()
c2.add(["d1", "d2", "d3"], [[1, 0], [0.9, 0.1], [0, 1]], [{"doc_id": 1042}, {"doc_id": 7}, {"doc_id": 8}])
for where in ({"doc_id": 1042}, {"doc_id": "1042"}, {"nosuchfield": 1}, None):
    print(f"query with where={where!s:22} ->", c2.query([1, 0], 3, where))
print("a filter on the wrong type matches nothing and raises nothing: the result is just empty")
```

**Output:**

```text
add of an existing id keeps the first row: ([1.0, 0.0], {'doc_id': 1042})
upsert replaces it:                         ([0.0, 1.0], {'doc_id': 7})
a vector of the wrong length:               expecting dimension 2, got 3
query with where={'doc_id': 1042}       -> ['d1']
query with where={'doc_id': '1042'}     -> []
query with where={'nosuchfield': 1}     -> []
query with where=None                   -> ['d1', 'd2', 'd3']
a filter on the wrong type matches nothing and raises nothing: the result is just empty
```

The first line is the trap of the Golden Rule. Storing a second version of the note under the same id leaves the first version in place, and no exception tells you. `upsert` is the call that means "the latest version of this id wins". The last four lines are the filter: a filter on the integer 1042 finds the row, a filter on the string "1042" finds nothing, a filter on a field that does not exist finds nothing, and none of the three raises. A search that returns an empty list for a typo is a search that will be reported as "the data is missing", and the checkpoint on this in Section 8 gives the check.

---

## 5. Practical CLI Workflows: What `chromadb` 1.5.9 Does

Everything in this section ran on this machine on 2026-12-26 with `chromadb` 1.5.9, `onnxruntime` 1.32.0, `numpy` 2.5.5, `sentence-transformers` 6.3.0 and Python 3.13.14 (`pip install chromadb` is all that is needed for the first steps). The machine has 16 logical CPUs and was running other work, so timings vary by a factor of two between runs. Read the recalls, counts and sizes for their value and the timings for their order of magnitude. Every program passes `Settings(anonymized_telemetry=False)`: the documentation page I read says Chroma stopped collecting product telemetry in version 1.5.4, and the setting costs nothing. These are plain blocks because they need the library.

### Step 1: what the defaults, the spaces, ids and filters do

```python
import warnings, logging
import numpy as np, chromadb
from chromadb.config import Settings

client = chromadb.EphemeralClient(Settings(anonymized_telemetry=False))     # in memory, no usage reports sent
print("chromadb", chromadb.__version__)

col = client.create_collection("defaults")
cfg = col.configuration
print("default configuration:", {k: cfg[k] for k in ("hnsw",)})

# 1. what the three spaces return, on three constructed, NOT unit-length vectors
V = np.array([[3.0, 0.0], [1.0, 1.0], [0.0, 2.0]], dtype=np.float32)
q = np.array([[2.0, 0.0]], dtype=np.float32)
print("\nthree constructed vectors", V.tolist(), "and the query", q.tolist())
for space in ("l2", "cosine", "ip"):
    c = client.create_collection(f"space-{space}", configuration={"hnsw": {"space": space}})
    c.add(ids=["a", "b", "c"], embeddings=V)
    r = c.query(query_embeddings=q, n_results=3)
    print(f"  space={space:6} order {r['ids'][0]}  distances {[round(d, 4) for d in r['distances'][0]]}")
cos = 1 - (V @ q[0]) / (np.linalg.norm(V, axis=1) * np.linalg.norm(q[0]))
print("  by hand: squared L2", [round(float(x), 4) for x in ((V - q[0]) ** 2).sum(1)], "| 1 - cosine", [round(float(x), 4) for x in cos],
      "| 1 - inner product", [round(float(x), 4) for x in 1 - V @ q[0]])

# 2. the old way of choosing the space
print("\nmetadata={'hnsw:space': 'cosine'} on create_collection:")
try:
    c = client.create_collection("old-style", metadata={"hnsw:space": "cosine"})
    print("  accepted; collection configuration space is now:", c.configuration["hnsw"]["space"], "| metadata:", c.metadata)
except Exception as e:
    print("  ", type(e).__name__, str(e)[:200])

# 3. ids, duplicates, upsert
c = client.create_collection("ids", configuration={"hnsw": {"space": "cosine"}})
c.add(ids=["x"], embeddings=[[1.0, 0.0]], documents=["first"])
try:
    c.add(ids=["x"], embeddings=[[0.0, 1.0]], documents=["second"])
    print("\nadd with an existing id: no exception; count =", c.count(), "| stored document:", c.get(ids=["x"])["documents"])
except Exception as e:
    print("\nadd with an existing id:", type(e).__name__, str(e)[:160])
c.upsert(ids=["x"], embeddings=[[0.0, 1.0]], documents=["second"])
print("after upsert: count =", c.count(), "| stored document:", c.get(ids=["x"])["documents"])

# 4. a wrong dimension
try:
    c.query(query_embeddings=[[1.0, 0.0, 0.0]], n_results=1)
except Exception as e:
    print("\nquery with 3 numbers on a 2-number collection:", type(e).__name__, "-", str(e)[:200])
try:
    c.add(ids=["y"], embeddings=[[1.0, 0.0, 0.0]])
except Exception as e:
    print("add with 3 numbers on a 2-number collection:", type(e).__name__, "-", str(e)[:200])

# 5. filter types and n_results beyond the count
c2 = client.create_collection("filters", configuration={"hnsw": {"space": "cosine"}})
c2.add(ids=["d1", "d2", "d3"], embeddings=[[1, 0], [0.9, 0.1], [0, 1]], metadatas=[{"doc_id": 1042, "lang": "en"}, {"doc_id": 7, "lang": "de"}, {"doc_id": 8, "lang": "en"}])
for where in ({"doc_id": 1042}, {"doc_id": "1042"}, {"doc_id": {"$gte": 7}}, {"lang": {"$in": ["en", "fr"]}}, {"$and": [{"lang": "en"}, {"doc_id": {"$lt": 100}}]}, {"nosuchfield": 1}):
    r = c2.query(query_embeddings=[[1, 0]], n_results=3, where=where)
    print(f"where={where!s:55} -> {r['ids'][0]}")
r = c2.query(query_embeddings=[[1, 0]], n_results=10)
print("n_results=10 on a collection of 3:", r["ids"][0])
for bad in ("ab", "has space", "x" * 3):
    try:
        client.create_collection(bad); print(f"collection name {bad!r:12} accepted")
    except Exception as e:
        print(f"collection name {bad!r:12} refused:", str(e)[:110])
```

**Output:**

```text
chromadb 1.5.9
default configuration: {'hnsw': {'space': 'l2', 'ef_construction': 100, 'ef_search': 100, 'max_neighbors': 16, 'resize_factor': 1.2, 'sync_threshold': 1000}}

three constructed vectors [[3.0, 0.0], [1.0, 1.0], [0.0, 2.0]] and the query [[2.0, 0.0]]
  space=l2     order ['a', 'b', 'c']  distances [1.0, 2.0, 8.0]
  space=cosine order ['a', 'b', 'c']  distances [0.0, 0.2929, 1.0]
  space=ip     order ['a', 'b', 'c']  distances [-5.0, -1.0, 1.0]
  by hand: squared L2 [1.0, 2.0, 8.0] | 1 - cosine [0.0, 0.2929, 1.0] | 1 - inner product [-5.0, -1.0, 1.0]

metadata={'hnsw:space': 'cosine'} on create_collection:
  accepted; collection configuration space is now: cosine | metadata: {'hnsw:space': 'cosine'}

add with an existing id: no exception; count = 1 | stored document: ['first']
after upsert: count = 1 | stored document: ['second']

query with 3 numbers on a 2-number collection: InvalidArgumentError - Collection expecting embedding with dimension of 2, got 3
add with 3 numbers on a 2-number collection: InvalidArgumentError - Collection expecting embedding with dimension of 2, got 3
where={'doc_id': 1042}                                        -> ['d1']
where={'doc_id': '1042'}                                      -> []
where={'doc_id': {'$gte': 7}}                                 -> ['d1', 'd2', 'd3']
where={'lang': {'$in': ['en', 'fr']}}                         -> ['d1', 'd3']
where={'$and': [{'lang': 'en'}, {'doc_id': {'$lt': 100}}]}    -> ['d3']
where={'nosuchfield': 1}                                      -> []
n_results=10 on a collection of 3: ['d1', 'd2', 'd3']
collection name 'ab'         refused: Validation error: name: Expected a name containing 3-512 characters from [a-zA-Z0-9._-], starting and ending w
collection name 'has space'  refused: Validation error: name: Expected a name containing 3-512 characters from [a-zA-Z0-9._-], starting and ending w
collection name 'xxx'        accepted
```

Read it from the top. The default configuration has space `l2`. The three spaces returned squared L2 distances of 1, 2 and 8 (the square of the distance, as the documentation says), cosine distances of 0, 0.2929 and 1, and inner product distances of -5, -1 and 1, each matching the by-hand line below it. The old way of choosing the space, `metadata={"hnsw:space": "cosine"}`, was still accepted by this version: the collection's configuration then reported cosine, and the metadata dictionary was kept as given. The documentation I read describes the `configuration` argument, so write new code with that.

Adding a second row under the id `x` raised nothing, left the count at 1 and kept the first document; `upsert` replaced it. A vector of three numbers on a collection of two-number vectors was refused with `InvalidArgumentError: Collection expecting embedding with dimension of 2, got 3`, on both `query` and `add`. An earlier version of this lesson quoted a different message, with 1536 and 384 in it, which is not what this version prints. The filters behaved as the toy of Section 4 does: the integer 1042 matched, the string "1042" matched nothing, `$gte`, `$in` and `$and` worked, a field that does not exist matched nothing, and none raised. Asking for 10 results from a collection of 3 returned 3. The name `ab` was refused (the rule printed is 3 to 512 characters from letters, digits, dot, underscore and hyphen, starting and ending with a letter or digit).

### Step 2: the default embedding function

If you give Chroma text and no vectors, it needs a model. The next program does that, with no vectors anywhere, and compares what Chroma stored with what `sentence-transformers` gives for the same texts. The first time it ran, Chroma downloaded an archive of 79.3 MB into `~/.cache/chroma/onnx_models/all-MiniLM-L6-v2` (read from the progress bar of the first run). That download, from a service you did not choose, is one more reason to pass your own function or vectors in a production setting.

```python
import time
import numpy as np, chromadb
from chromadb.config import Settings
from sentence_transformers import SentenceTransformer

client = chromadb.EphemeralClient(Settings(anonymized_telemetry=False))
docs = ["Run the frontend on port 3000 so that Google sign-in works locally.",
        "The invoice is paid within thirty days of receipt.",
        "Chroma stores vectors next to their documents and metadata."]

col = client.create_collection("default-ef", configuration={"hnsw": {"space": "cosine"}})
t = time.perf_counter()
col.add(ids=["a", "b", "c"], documents=docs)            # no embeddings given: the collection's embedding function runs
print(f"add(documents=...) with no embeddings took {time.perf_counter() - t:.1f} s here (the model file had been downloaded by an earlier run)")
stored = np.array(col.get(include=["embeddings"])["embeddings"])
ids = col.get()["ids"]
print("default embedding function:", type(col.configuration["embedding_function"]).__name__, "| stored shape:", stored.shape, "| row norms:", np.round(np.linalg.norm(stored, axis=1), 4).tolist())

m = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
mine = m.encode(docs, normalize_embeddings=True)
order = [ids.index(x) for x in ["a", "b", "c"]]
cos = [float(stored[order[i]] @ mine[i] / np.linalg.norm(stored[order[i]])) for i in range(3)]
print("cosine between Chroma's stored vector and sentence-transformers' vector of the same text:", [round(c, 6) for c in cos])

q = col.query(query_texts=["Which port do I use for Google sign-in?"], n_results=3)
print("query_texts result order:", q["ids"][0], "distances", [round(d, 4) for d in q["distances"][0]])
```

**Output:**

```text
add(documents=...) with no embeddings took 1.1 s here (the model file had been downloaded by an earlier run)
default embedding function: DefaultEmbeddingFunction | stored shape: (3, 384) | row norms: [1.0, 1.0, 1.0]
cosine between Chroma's stored vector and sentence-transformers' vector of the same text: [1.0, 1.0, 1.0]
query_texts result order: ['a', 'c', 'b'] distances [0.3397, 0.9431, 1.0913]
```

The default function is the all-MiniLM-L6-v2 model run through ONNX (not through the `sentence-transformers` library), it returns 384 numbers of unit length, and its vectors were identical to the `sentence-transformers` vectors of the same texts (cosine 1.0 at six decimals), so the two can be mixed for this one model. The query "Which port do I use for Google sign-in?" ranked the sign-in sentence first at distance 0.3397 and the invoice sentence last.

### Step 3: the 112 chunks in a folder

This is the program behind Section 3. It uses the chunker and the embedder of lesson 07 (`markdown_chunks`, `embed` and `setup`, which load the two documents and the 20 gold questions), so it is a library-dependent block, shown for its Chroma calls.

```python
import os, shutil
import numpy as np, chromadb
from chromadb.config import Settings
from chunkers import *

docs, gold = setup()                                   # two documents of this repository and 20 hand-written questions (lesson 06)
PATH = "chroma_gold"
shutil.rmtree(PATH, ignore_errors=True)
S = Settings(anonymized_telemetry=False)

rows = [(d, p.strip(), s, e, docs[d][s:e], p + docs[d][s:e]) for d, t in docs.items() for s, e, p in markdown_chunks(t, 128)]
E = embed([r[5] for r in rows]).astype(np.float32)     # the vectors come from our own model call: Chroma stores them as they are
Q = embed([g["q"] for g in gold]).astype(np.float32)

client = chromadb.PersistentClient(path=PATH, settings=S)
col = client.create_collection("handbook", configuration={"hnsw": {"space": "cosine"}})
col.add(ids=[str(i + 1) for i in range(len(rows))], embeddings=E, documents=[r[4] for r in rows],
        metadatas=[{"doc": r[0], "heading": r[1], "start": r[2], "end": r[3], "tenant": "A" if r[2] % 10 == 0 else "B"} for r in rows])
print(f"stored {col.count()} chunks of {E.shape[1]} numbers")


def score(collection, k=3):
    touched = whole = 0
    for qi, g in enumerate(gold):
        r = collection.query(query_embeddings=Q[qi:qi + 1], n_results=k, include=["metadatas"])
        top = r["metadatas"][0]
        touched += any(m["doc"] == g["doc"] and m["start"] < g["end"] and m["end"] > g["start"] for m in top)
        whole += any(m["doc"] == g["doc"] and m["start"] <= g["start"] and m["end"] >= g["end"] for m in top)
    return touched, whole


print("top 3 over the 112 chunks (cosine): touched %d of 20, whole %d of 20   (lesson 07 and lesson 10: 16 and 14)" % score(col))

r = col.query(query_embeddings=Q[:1], n_results=3, include=["distances", "metadatas"])
print("\nquestion 1:", gold[0]["q"])
print("  Chroma ids and cosine distances:", list(zip(r["ids"][0], [round(d, 4) for d in r["distances"][0]])), "(lesson 10, Postgres: 13 0.317, 12 0.3204, 74 0.5608)")
by_hand = 1 - E @ Q[0]
print("  by hand:", [(str(i + 1), round(float(by_hand[i]), 4)) for i in np.argsort(by_hand)[:3]])

l2 = client.create_collection("handbook-l2")           # no configuration: the default space
l2.add(ids=[str(i + 1) for i in range(len(rows))], embeddings=E, documents=[r[4] for r in rows],
       metadatas=[{"doc": r[0], "start": r[2], "end": r[3]} for r in rows])
r2 = l2.query(query_embeddings=Q[:1], n_results=3, include=["distances"])
print("  default space:", l2.configuration["hnsw"]["space"], "| ids", r2["ids"][0], "| distances", [round(d, 4) for d in r2["distances"][0]],
      "= 2 x the cosine distances for unit vectors:", [round(2 * d, 4) for d in r["distances"][0]])
print("  same test with the default space: touched %d of 20, whole %d of 20" % score(l2))

# a metadata filter and a document filter
doc0 = list(docs)[0]
r = col.query(query_embeddings=Q[:1], n_results=3, where={"doc": doc0}, include=["metadatas"])
print(f"\nwhere doc == {doc0!r}: ids {r['ids'][0]}, documents {[m['doc'] for m in r['metadatas'][0]]}")
r = col.query(query_embeddings=Q[:1], n_results=3, where_document={"$contains": "Google"}, include=["documents"])
print("where_document $contains 'Google': ids", r["ids"][0])

# persistence: close nothing explicitly, open a second client on the same folder
del client, col, l2
client2 = chromadb.PersistentClient(path=PATH, settings=S)
col2 = client2.get_collection("handbook")
print("\nreopened the folder with a new client: collections", [c.name for c in client2.list_collections()], "| count", col2.count(),
      "| embedding function:", type(col2.configuration["embedding_function"]).__name__ if col2.configuration["embedding_function"] else None)
print("same score after the reopen: touched %d of 20, whole %d of 20" % score(col2))

print("\nfiles on disk:")
total = 0
for root, _, files in os.walk(PATH):
    for f in sorted(files):
        p = os.path.join(root, f); total += os.path.getsize(p)
        print(f"  {os.path.relpath(p, PATH).replace(os.sep, '/')[:60]:60} {os.path.getsize(p):>9,} bytes")
print(f"  total {total:,} bytes for 2 collections of 112 chunks (raw vectors per collection: {112 * 384 * 4:,} bytes)")
```

**Output:**

```text
stored 112 chunks of 384 numbers
top 3 over the 112 chunks (cosine): touched 16 of 20, whole 14 of 20   (lesson 07 and lesson 10: 16 and 14)

question 1: Which port must I use for the frontend so that Google sign-in works locally, and why?
  Chroma ids and cosine distances: [('13', 0.317), ('12', 0.3204), ('74', 0.5608)] (lesson 10, Postgres: 13 0.317, 12 0.3204, 74 0.5608)
  by hand: [('13', 0.317), ('12', 0.3204), ('74', 0.5608)]
  default space: l2 | ids ['13', '12', '74'] | distances [0.634, 0.6407, 1.1216] = 2 x the cosine distances for unit vectors: [0.634, 0.6407, 1.1216]
  same test with the default space: touched 16 of 20, whole 14 of 20

where doc == 'LOCAL-SETUP.md': ids ['13', '12', '1'], documents ['LOCAL-SETUP.md', 'LOCAL-SETUP.md', 'LOCAL-SETUP.md']
where_document $contains 'Google': ids ['13', '12', '74']

reopened the folder with a new client: collections ['handbook', 'handbook-l2'] | count 112 | embedding function: DefaultEmbeddingFunction
same score after the reopen: touched 16 of 20, whole 14 of 20

files on disk:
  chroma.sqlite3                                               1,576,960 bytes
  37d05cce-1170-4188-894d-fb8a059978e8/data_level0.bin           167,600 bytes
  37d05cce-1170-4188-894d-fb8a059978e8/header.bin                    100 bytes
  37d05cce-1170-4188-894d-fb8a059978e8/length.bin                    400 bytes
  37d05cce-1170-4188-894d-fb8a059978e8/link_lists.bin                  0 bytes
  efd21d15-937b-4f7e-b323-735171010dc5/data_level0.bin           167,600 bytes
  efd21d15-937b-4f7e-b323-735171010dc5/header.bin                    100 bytes
  efd21d15-937b-4f7e-b323-735171010dc5/length.bin                    400 bytes
  efd21d15-937b-4f7e-b323-735171010dc5/link_lists.bin                  0 bytes
  total 1,913,160 bytes for 2 collections of 112 chunks (raw vectors per collection: 172,032 bytes)
```

The scores are the ones of Section 3, before and after reopening the folder with a second client. A `where` on the document name returned only chunks of that document, and `where_document` with `$contains` found a chunk by a word in its text. The folder held `chroma.sqlite3` (1,576,960 bytes for two collections of 112 chunks with their text and metadata) and, for each collection, four binary files; the main one, `data_level0.bin`, was 167,600 bytes next to 172,032 bytes of raw vectors. For a collection this small, the SQLite file is the larger part of the folder.

### Step 4: 100,000 vectors, with and without a filter

The data are the **constructed** clustered vectors of lesson 10 (the same seed: 1,000 centres plus noise, 384 dimensions, 200 queries, about 1 percent of the rows per tenant), so the recalls describe this data and not your collection. They were added in batches of 5,461, which is the largest batch this client accepts (`get_max_batch_size()`). The queries run in the same process, with no network, so the times are not comparable to the client times of lesson 10, and the index settings are not the same either (Chroma's defaults are `ef_construction` 100 and `ef_search` 100, where lesson 10's index used 64 and 40).

```python
import os, shutil, time
import numpy as np, chromadb
from chromadb.config import Settings

N, D, K, NQ = 100_000, 384, 10, 200
rng = np.random.default_rng(3)                          # the same constructed data as lesson 10
centres = rng.standard_normal((1000, D), dtype=np.float32); centres /= np.linalg.norm(centres, axis=1, keepdims=True)
X = centres[rng.integers(0, 1000, N)] + 0.03 * rng.standard_normal((N, D), dtype=np.float32)
X /= np.linalg.norm(X, axis=1, keepdims=True)
Q = X[rng.integers(0, N, NQ)] + 0.03 * rng.standard_normal((NQ, D), dtype=np.float32)
Q /= np.linalg.norm(Q, axis=1, keepdims=True)
tenant = rng.integers(0, 100, N)
truth = np.argsort(-(Q @ X.T), axis=1)[:, :K]
rows7 = np.flatnonzero(tenant == 7)
truth7 = [rows7[np.argsort(-(X[rows7] @ q))[:K]] for q in Q]

PATH = "chroma_scale"
shutil.rmtree(PATH, ignore_errors=True)
client = chromadb.PersistentClient(path=PATH, settings=Settings(anonymized_telemetry=False))
print("max batch size of this client:", client.get_max_batch_size())
col = client.create_collection("items", configuration={"hnsw": {"space": "cosine"}})


def disk():
    return sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(PATH) for f in fs)


t0 = time.perf_counter()
B = client.get_max_batch_size()
for s in range(0, N, B):
    col.add(ids=[str(i) for i in range(s, min(s + B, N))], embeddings=X[s:s + B], metadatas=[{"tenant": int(t)} for t in tenant[s:s + B]])
print(f"added {col.count():,} vectors in {time.perf_counter() - t0:.1f} s; folder {disk() / 2**20:.0f} MiB (raw vectors {N * D * 4 / 2**20:.1f} MiB)")


def measure(label, where=None, tr=truth):
    rec, ms, n = [], [], []
    for j, q in enumerate(Q):
        t = time.perf_counter()
        r = col.query(query_embeddings=q[None, :], n_results=K, where=where)
        ms.append((time.perf_counter() - t) * 1e3)
        ids = {int(i) for i in r["ids"][0]}
        rec.append(len(ids & set(map(int, tr[j]))) / K); n.append(len(ids))
    print(f"  {label:34} recall {np.mean(rec):.3f} | rows returned {np.mean(n):4.1f} of 10 | median {np.median(ms):6.2f} ms (in process)")


print("\nunfiltered, the default configuration (ef_search 100, max_neighbors 16, ef_construction 100)")
measure("default configuration")

print(f"\nwhere tenant == 7 ({len(rows7)} of {N:,} rows, {len(rows7) / N:.1%})")
measure("filter on an int metadata field", where={"tenant": 7}, tr=truth7)
r = col.query(query_embeddings=Q[:1], n_results=10, where={"tenant": {"$in": [7, 8]}})
print("  two tenants ($in [7, 8]) returned", len(r["ids"][0]), "rows")
t = time.perf_counter(); got = col.get(where={"tenant": 7}, limit=5000, include=[]); print(f"  get(where tenant == 7) returned {len(got['ids'])} ids in {(time.perf_counter() - t) * 1e3:.1f} ms")
```

**Output:**

```text
max batch size of this client: 5461
added 100,000 vectors in 91.0 s; folder 193 MiB (raw vectors 146.5 MiB)

unfiltered, the default configuration (ef_search 100, max_neighbors 16, ef_construction 100)
  default configuration              recall 1.000 | rows returned 10.0 of 10 | median   4.97 ms (in process)

where tenant == 7 (1045 of 100,000 rows, 1.0%)
  filter on an int metadata field    recall 0.998 | rows returned 10.0 of 10 | median  86.04 ms (in process)
  two tenants ($in [7, 8]) returned 10 rows
  get(where tenant == 7) returned 1045 ids in 36.2 ms
```

Adding 100,000 vectors took 91 s, and the folder was 193 MiB for 146.5 MiB of raw vectors, 1.32 times. At the default configuration the unfiltered recall against the exact top 10 was 1.000, with a median of 5.0 ms per query in the process. A filter on `tenant == 7` (1,045 rows, 1 percent) returned 10 rows of 10 on every query, with a recall of 0.998 against the exact filtered top 10, and a median of 86 ms. Two things stand out against lesson 10. A Chroma filter that selects 1 percent of the rows did not starve: where the Postgres index scan with the iterative scan off returned 0.45 of the 10 true neighbours, Chroma returned the full 10 at a recall of 0.998. The price was time, 86 ms for the filtered query against 5 ms for the unfiltered one. The documentation page on metadata filtering does not say whether the filter is applied before or after the nearest-neighbour search, and I did not look inside; the behaviour is what was measured, on this data, with this filter. `get(where=...)` returned the 1,045 ids in 36 ms.

### Step 5: the index parameters, and a setting that did not change anything

```python
import shutil, time
import numpy as np, chromadb
from chromadb.config import Settings

N, D, K, NQ = 20_000, 384, 10, 100
rng = np.random.default_rng(3)                          # a smaller constructed set, built the same way as the 100,000 rows
centres = rng.standard_normal((1000, D), dtype=np.float32); centres /= np.linalg.norm(centres, axis=1, keepdims=True)
X = centres[rng.integers(0, 1000, N)] + 0.03 * rng.standard_normal((N, D), dtype=np.float32)
X /= np.linalg.norm(X, axis=1, keepdims=True)
Q = X[rng.integers(0, N, NQ)] + 0.03 * rng.standard_normal((NQ, D), dtype=np.float32)
Q /= np.linalg.norm(Q, axis=1, keepdims=True)
truth = np.argsort(-(Q @ X.T), axis=1)[:, :K]
S = Settings(anonymized_telemetry=False)


def build(client, name, cfg):
    col = client.create_collection(name, configuration={"hnsw": {"space": "cosine", **cfg}})
    t = time.perf_counter()
    for s in range(0, N, 5000):
        col.add(ids=[str(i) for i in range(s, s + 5000)], embeddings=X[s:s + 5000])
    return col, time.perf_counter() - t


def recall(col):
    ms, rec = [], []
    for q, t in zip(Q, truth):
        s = time.perf_counter(); r = col.query(query_embeddings=q[None, :], n_results=K); ms.append((time.perf_counter() - s) * 1e3)
        rec.append(len({int(i) for i in r["ids"][0]} & set(map(int, t))) / K)
    return np.mean(rec), np.median(ms)


client = chromadb.EphemeralClient(S)
print(f"{N:,} constructed vectors of {D} numbers, 100 queries, recall@10 against an exact search")
print(f"{'max_neighbors':>13} {'ef_construction':>15} {'ef_search':>9} | {'add time':>8} {'recall':>7} {'median ms':>10}")
for i, (m, efc, efs) in enumerate([(16, 100, 100), (16, 100, 10), (16, 10, 100), (4, 10, 10), (4, 10, 100), (4, 10, 400)]):
    col, t_add = build(client, f"cfg-{i}", {"max_neighbors": m, "ef_construction": efc, "ef_search": efs})
    r, ms = recall(col)
    print(f"{m:13} {efc:15} {efs:9} | {t_add:6.1f} s {r:7.3f} {ms:10.2f}")

print("\nchanging ef_search afterwards with modify(): the collection built with (4, 10, 10)")
shutil.rmtree("params_p", ignore_errors=True)
pc = chromadb.PersistentClient(path="params_p", settings=S)
col, _ = build(pc, "lowm", {"max_neighbors": 4, "ef_construction": 10, "ef_search": 10})
print(f"  created with ef_search 10:            configuration says {col.configuration['hnsw']['ef_search']:3}, recall {recall(col)[0]:.3f}")
col.modify(configuration={"hnsw": {"ef_search": 400}})
print(f"  after modify to 400, same client:     configuration says {col.configuration['hnsw']['ef_search']:3}, recall {recall(col)[0]:.3f}")
del pc, col
col = chromadb.PersistentClient(path="params_p", settings=S).get_collection("lowm")
print(f"  after reopening the folder:           configuration says {col.configuration['hnsw']['ef_search']:3}, recall {recall(col)[0]:.3f}")
```

**Output:**

```text
20,000 constructed vectors of 384 numbers, 100 queries, recall@10 against an exact search
max_neighbors ef_construction ef_search | add time  recall  median ms
           16             100       100 |    2.3 s   1.000       1.83
           16             100        10 |    2.1 s   0.971       0.91
           16              10       100 |    1.7 s   0.926       1.15
            4              10        10 |    1.7 s   0.111       0.67
            4              10       100 |    1.7 s   0.352       1.00
            4              10       400 |    2.0 s   0.598       2.65

changing ef_search afterwards with modify(): the collection built with (4, 10, 10)
  created with ef_search 10:            configuration says  10, recall 0.094
  after modify to 400, same client:     configuration says 400, recall 0.094
  after reopening the folder:           configuration says 400, recall 0.094
```

On 20,000 vectors the default build (`max_neighbors` 16, `ef_construction` 100, `ef_search` 100) had recall 1.000 in 1.8 ms per query. Lowering `ef_search` to 10 at build time gave 0.971, lowering `ef_construction` to 10 gave 0.926, and a graph with only 4 neighbours per node and the low construction width gave 0.111, which rose with `ef_search` to 0.352 at 100 and 0.598 at 400 but never recovered. The settings that shape the graph, `max_neighbors` and `ef_construction`, are fixed when the index is built, and a poor graph cannot be repaired at query time.

The last three lines are a result I did not expect and did not explain. The documentation page on collection configuration lists `ef_search` as modifiable after creation with `collection.modify`. In this test, `modify` changed what `collection.configuration` reports (10, then 400, and 400 again after reopening the folder) and changed nothing else: the recall stayed at 0.094 in all three states. Either the setting does not reach the index in this version in this situation, or my test (a deliberately poor graph) hides it. I did not find out which. The practical rule is the same either way: choose `ef_search` when you create the collection, and measure the recall after any change instead of trusting the configuration printout.

### Step 6: several processes, and the server

The old lesson's checkpoint was about a web service with 4 workers, each opening `PersistentClient` on the same folder. This test does exactly that, with 4 processes writing batches of vectors into one collection of one folder, and then the same writes through a `chroma run` server with an `HttpClient` in each process. The server was started and stopped by the script (`chroma run --path ... --port 58001`), and the first block of output also reads three endpoints of that server.

```python
import multiprocessing as mp, os, shutil, subprocess, sys, time, urllib.request, urllib.error
import numpy as np, chromadb
from chromadb.config import Settings

S = Settings(anonymized_telemetry=False)
STRESS = os.environ.get("STRESS") == "1"
WORKERS, BATCHES, PER, DIM = (4, 25, 100, 384) if STRESS else (4, 20, 10, 8)   # 800 vectors of 8 numbers, or 10,000 of 384


def writer(mode, target, wid, out):
    errs = []
    try:
        if mode == "embedded":
            client = chromadb.PersistentClient(path=target, settings=S)
        else:
            client = chromadb.HttpClient(host="localhost", port=target, settings=S)
        col = client.get_or_create_collection("shared", configuration={"hnsw": {"space": "cosine"}})
        rng = np.random.default_rng(wid)
        for b in range(BATCHES):
            try:
                col.add(ids=[f"w{wid}-b{b}-{i}" for i in range(PER)], embeddings=rng.standard_normal((PER, DIM)).astype(np.float32))
            except Exception as e:
                errs.append(f"{type(e).__name__}: {str(e)[:90]}")
    except Exception as e:
        errs.append(f"setup {type(e).__name__}: {str(e)[:90]}")
    out.put((wid, errs))


def run(mode, target):
    out = mp.Queue()
    ps = [mp.Process(target=writer, args=(mode, target, w, out)) for w in range(WORKERS)]
    t = time.perf_counter()
    [p.start() for p in ps]
    res = [out.get(timeout=300) for _ in ps]
    [p.join() for p in ps]
    el = time.perf_counter() - t
    errs = [e for _, es in res for e in es]
    print(f"  {WORKERS} writer processes, {WORKERS * BATCHES * PER:,} vectors of {DIM} numbers in {WORKERS * BATCHES} batches: {len(errs)} batches failed, {el:.1f} s")
    for e in sorted(set(errs))[:3]:
        print("    writer error:", e, f"(x{errs.count(e)})")
    try:
        if mode == "embedded":
            count = chromadb.PersistentClient(path=target, settings=S).get_collection("shared").count()
        else:
            count = chromadb.HttpClient(host="localhost", port=target, settings=S).get_collection("shared").count()
        print(f"  count() afterwards: {count:,} of {WORKERS * BATCHES * PER:,}")
    except Exception as e:
        print(f"  count() afterwards failed: {type(e).__name__}: {str(e)[:140]}")


if __name__ == "__main__":
    print("embedded: four processes, each with its own PersistentClient on one folder")
    shutil.rmtree("chroma_multi", ignore_errors=True)
    run("embedded", "chroma_multi")

    print("\nserver: one `chroma run` process, four processes with an HttpClient")
    shutil.rmtree("chroma_srv", ignore_errors=True)
    exe = os.path.join(os.path.dirname(sys.executable), "chroma.exe")
    srv = subprocess.Popen([exe, "run", "--path", "chroma_srv", "--port", "58001"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                           env={**os.environ, "ANONYMIZED_TELEMETRY": "False", "CHROMA_ANONYMIZED_TELEMETRY": "False"})
    try:
        for _ in range(60):
            try:
                urllib.request.urlopen("http://localhost:58001/api/v2/heartbeat", timeout=2); break
            except Exception:
                time.sleep(1)
        else:
            raise SystemExit("server did not answer within 60 s")
        for path in ("/api/v2/heartbeat", "/api/v1/heartbeat", "/api/v2/version"):
            try:
                r = urllib.request.urlopen("http://localhost:58001" + path, timeout=5); print(f"  GET {path}: {r.status} {r.read().decode()[:80]}")
            except urllib.error.HTTPError as e:
                print(f"  GET {path}: HTTP {e.code} {e.read().decode()[:100]}")
        run("server", 58001)
    finally:
        srv.terminate(); srv.wait(timeout=30)
        print("  server process stopped, exit code", srv.returncode)
```

**Output of the run with 800 small vectors (8 numbers each):**

```text
embedded: four processes, each with its own PersistentClient on one folder
  4 writer processes, 800 vectors of 8 numbers in 80 batches: 0 batches failed, 4.0 s
  count() afterwards: 800 of 800

server: one `chroma run` process, four processes with an HttpClient
  GET /api/v2/heartbeat: 200 {"nanosecond heartbeat":1798300486412224900}
  GET /api/v1/heartbeat: HTTP 410 {"error":"Unimplemented","message":"The v1 API is deprecated. Please use /v2 apis"}
  GET /api/v2/version: 200 "1.0.0"
  4 writer processes, 800 vectors of 8 numbers in 80 batches: 0 batches failed, 5.6 s
  count() afterwards: 800 of 800
  server process stopped, exit code 1
```

**Output with `STRESS=1`, 10,000 vectors of 384 numbers in batches of 100:**

```text
embedded: four processes, each with its own PersistentClient on one folder
  4 writer processes, 10,000 vectors of 384 numbers in 100 batches: 0 batches failed, 7.8 s
  count() afterwards failed: InternalError: Error executing plan: Error sending backfill request to compactor: Error constructing hnsw segment reader: Error creating hnsw segment reade

server: one `chroma run` process, four processes with an HttpClient
  GET /api/v2/heartbeat: 200 {"nanosecond heartbeat":1798300530596549900}
  GET /api/v1/heartbeat: HTTP 410 {"error":"Unimplemented","message":"The v1 API is deprecated. Please use /v2 apis"}
  GET /api/v2/version: 200 "1.0.0"
  4 writer processes, 10,000 vectors of 384 numbers in 100 batches: 0 batches failed, 7.3 s
  count() afterwards: 10,000 of 10,000
  server process stopped, exit code 1
```

Four findings. First, with 800 vectors of 8 numbers, nothing went wrong in either mode: all 800 were stored, no batch failed, and the old checkpoint's `database is locked` did not appear (this is a small, short test, which proves less than a failure would). Second, with 10,000 vectors of 384 numbers, the embedded mode misbehaved in a way the old text did not predict. None of the 100 batches reported an error, and then a fresh `PersistentClient` could not even count the collection: `count()` raised an `InternalError` that ends in "Error constructing hnsw segment reader". The same failure happened in a second run of the same test, so I call it reproducible on this machine and not an accident of one run. Third, the same 10,000 vectors written through the server were all stored (count 10,000 of 10,000). Fourth, the server answered `/api/v2/heartbeat` and `/api/v2/version`, and the old lesson's `/api/v1/heartbeat` returned HTTP 410 with the message that the v1 API is deprecated.

What I can and cannot conclude: four independent processes with their own embedded engines on one folder is a configuration that failed on this machine once the writes were big enough, and one process that owns the folder (the server) was not. I did not look for the mechanism, so I do not say that SQLite locking is or is not the cause, and I did not test fewer or slower writers, so I do not say where the limit is. (An earlier, larger attempt with 8 writers and 40,000 vectors ended with a worker process aborting with `memory allocation of 2162704 bytes failed` and the test hanging; I stopped it and did not use it, since the machine was shared and I cannot separate its memory use from the test.) The documentation page on the client-server mode that I read does not mention concurrency at all. The rule that follows from the test is cheap: give a folder one writing process.

---

## 6. Going Deeper: What the Choice Really Turns On

**Ephemeral is a test fixture, not a store.** `EphemeralClient` and the argument-free `Client()` keep everything in memory and lose it at exit. They are right for unit tests (a fresh store for each test, no cleanup) and wrong for everything that has to survive a restart. The lab's last step shows that a fresh in-memory client sees no collections even when the folder next to it holds some.

**One folder, one writer.** The embedded modes run the engine in your process, so every process that opens the folder runs its own engine on it. Section 5 gave a failure of that design in two of two runs of the larger concurrent test, and no failure under the server. If your service runs several workers, either route all writes through one process (a server, or a queue and a single writer) or give each worker its own folder. Reading from several processes was not tested here.

**The default is a decision someone else made.** The squared L2 space, the default embedding function with its 79 MB download, 100 for both `ef_construction` and `ef_search`: each is a reasonable default for a tutorial and none is written in your data. Put the space, the model name and the model version into your collection's metadata, and have one function build a collection, so that the settings live in one place in your code.

**`add` is not `upsert`.** Ingestion pipelines are re-run, documents are edited and ids repeat. With `add`, the second run is silently ignored for ids that exist, which is a wonderful property for idempotence and a terrible one for edits (the checkpoint in Section 8 gives the scenario). With `upsert`, the latest write wins. Choose on purpose, and when you choose `add`, compare the count before and after.

**Filters are strict and silent.** A filter compares values and types, a field name that does not exist is not an error, and an empty result is a valid answer. Validate filters at the boundary of your service, and in tests assert that a filter you know should match returns something. For a metadata field that you filter on often, store it with one type everywhere (the order number as an integer or as a string, never as both), and write that in the schema of the service that writes it.

**Filtering cost is not free.** At 1 percent selectivity the filtered query took 86 ms against 5 ms unfiltered. That may be fine for a tool and wrong for an endpoint with a 50 ms budget. Measure the filters your product uses, with the cardinalities your product has, and compare with the alternatives of lesson 09 (a collection per tenant, or an exact scan of the slice).

**When to leave.** The embedded store is the right first home for a project: nothing to run, one folder to back up, a test fixture for free. It stops being enough when you need several writers (use the server mode and treat it as a service: a volume, backups, authentication, upgrades), when the collection no longer fits in the memory of one machine (100,000 vectors of 384 numbers took 193 MiB on disk, and the index is searched in memory), or when you need transactions that span your other data, which is the case for the Postgres extension of lesson 10. None of those thresholds was measured here beyond the numbers above.

**What this lesson did not measure.** Concurrent readers, the Docker image of the server, authentication, Chroma Cloud, multi-modal and sparse features, the hybrid search that the documentation describes, memory use, and anything beyond 100,000 vectors. Each can change a decision.

---

## 7. Hands-On Lab: Five Behaviours on a Menu of Six Documents

**Goal.** See the behaviours of Section 5 on a collection small enough to read. The documents are **constructed**: six foods as points on a plane, whose coordinates mean nothing. You need only `pip install chromadb`.

### Step 1: create, add, query

```python
import chromadb
from chromadb.config import Settings

client = chromadb.EphemeralClient(Settings(anonymized_telemetry=False))
docs = {"pasta": [0.9, 0.1], "pizza": [0.8, 0.3], "salad": [0.4, 0.7], "soup": [0.2, 0.9], "tea": [0.0, 1.0], "toast": [0.7, 0.2]}
col = client.create_collection("menu", configuration={"hnsw": {"space": "cosine"}})
col.add(ids=list(docs), embeddings=list(docs.values()), documents=[f"the {k}" for k in docs], metadatas=[{"price": i + 3} for i in range(len(docs))])
print("count:", col.count())
r = col.query(query_embeddings=[[1.0, 0.0]], n_results=3)
for i, d, doc in zip(r["ids"][0], r["distances"][0], r["documents"][0]):
    print(f"  {i:6} distance {d:.4f}  document {doc!r}")
```

```text
count: 6
  pasta  distance 0.0061  document 'the pasta'
  toast  distance 0.0385  document 'the toast'
  pizza  distance 0.0637  document 'the pizza'
```

The query `[1.0, 0.0]` points along the first axis, and the three nearest documents by cosine distance are pasta, toast and pizza, in that order. The distances are tiny because the angles are small. Note that the collection was created with `"space": "cosine"` explicitly, which is the habit of the Golden Rule.

### Step 2: the same id twice, and a vector of the wrong length

```python
import chromadb
from chromadb.config import Settings

client = chromadb.EphemeralClient(Settings(anonymized_telemetry=False))
col = client.create_collection("notes", configuration={"hnsw": {"space": "cosine"}})
col.add(ids=["n1"], embeddings=[[1.0, 0.0]], documents=["version 1 of the note"])
col.add(ids=["n1"], embeddings=[[1.0, 0.0]], documents=["version 2 of the note"])
print("after add of an existing id:", col.get(ids=["n1"])["documents"], "count", col.count())
col.upsert(ids=["n1"], embeddings=[[1.0, 0.0]], documents=["version 2 of the note"])
print("after upsert:               ", col.get(ids=["n1"])["documents"], "count", col.count())
try:
    col.add(ids=["n2"], embeddings=[[1.0, 0.0, 0.0]])
except Exception as e:
    print("a vector of 3 numbers:      ", type(e).__name__, "-", e)
```

```text
after add of an existing id: ['version 1 of the note'] count 1
after upsert:                ['version 2 of the note'] count 1
a vector of 3 numbers:       InvalidArgumentError - Collection expecting embedding with dimension of 2, got 3
```

The second `add` left version 1 in place and the count at 1. `upsert` replaced it. The vector of three numbers was refused with a message that names both dimensions. Which of the two calls would you use in a job that re-indexes edited documents every night?

### Step 3: filters, right and wrong

```python
import chromadb
from chromadb.config import Settings

client = chromadb.EphemeralClient(Settings(anonymized_telemetry=False))
col = client.create_collection("orders", configuration={"hnsw": {"space": "cosine"}})
col.add(ids=["a", "b", "c", "d"], embeddings=[[1, 0], [0.9, 0.1], [0.5, 0.5], [0, 1]],
        metadatas=[{"order": 1042, "paid": True}, {"order": 7, "paid": False}, {"order": 8, "paid": True}, {"order": 9, "paid": True}])
for where in ({"order": 1042}, {"order": "1042"}, {"order": {"$gt": 7}}, {"paid": True}, {"$and": [{"paid": True}, {"order": {"$lt": 9}}]}, {"orders": 1042}):
    r = col.query(query_embeddings=[[1, 0]], n_results=4, where=where)
    print(f"where={where!s:48} -> {r['ids'][0]}")
```

```text
where={'order': 1042}                                  -> ['a']
where={'order': '1042'}                                -> []
where={'order': {'$gt': 7}}                            -> ['a', 'c', 'd']
where={'paid': True}                                   -> ['a', 'c', 'd']
where={'$and': [{'paid': True}, {'order': {'$lt': 9}}]} -> ['c']
where={'orders': 1042}                                 -> []
```

The integer 1042 finds row `a`. The string "1042" finds nothing, and so does a misspelt field name (`orders`). The comparison, the boolean and the `$and` filters work as expected. Nothing raised in any of the six queries, which is why you need a test that expects a non-empty answer.

### Step 4: persistence

```python
import os, shutil
import chromadb
from chromadb.config import Settings

S = Settings(anonymized_telemetry=False)
shutil.rmtree("lab_data", ignore_errors=True)
client = chromadb.PersistentClient(path="lab_data", settings=S)
col = client.create_collection("keep", configuration={"hnsw": {"space": "cosine"}})
col.add(ids=["a", "b"], embeddings=[[1.0, 0.0], [0.0, 1.0]], documents=["first", "second"])
del client, col

again = chromadb.PersistentClient(path="lab_data", settings=S)
print("collections after reopening:", [c.name for c in again.list_collections()], "| count:", again.get_collection("keep").count())
print("a fresh in-memory client sees:", [c.name for c in chromadb.EphemeralClient(S).list_collections()])
for root, _, files in os.walk("lab_data"):
    for f in files:
        rel = os.path.relpath(os.path.join(root, f), "lab_data").replace(os.sep, "/")
        print("  ", ("<collection id>/" + rel.split("/")[-1]) if "/" in rel else rel, os.path.getsize(os.path.join(root, f)), "bytes")
```

```text
collections after reopening: ['keep'] | count: 2
a fresh in-memory client sees: []
   chroma.sqlite3 188416 bytes
   <collection id>/data_level0.bin 14800 bytes
   <collection id>/header.bin 100 bytes
   <collection id>/length.bin 400 bytes
   <collection id>/link_lists.bin 0 bytes
```

The second client opened the folder and found the collection and its two rows; an in-memory client in the same process saw nothing. The folder holds the SQLite file and one directory with the four index files, the layout of the diagram in Section 2.

### Change one thing and predict

Create two collections, one with the default space and one with `"space": "cosine"`, and store two vectors in each: `near` at `[1.0, 0.3]`, and `far-same-direction` at `[10.0, 0.0]`. Query each collection with `[1.0, 0.0]` and then with `[10.0, 0.0]`. Before you read the answer, predict for each collection and each query which document comes first, and whether the answer changes when you scale the query.

<details>
<summary>Answer</summary>

```text
default-l2 query [1.0, 0.0] -> ['near', 'far-same-direction'] [0.09, 81.0]
default-l2 query [10.0, 0.0] -> ['far-same-direction', 'near'] [0.0, 81.09]
cosine     query [1.0, 0.0] -> ['far-same-direction', 'near'] [0.0, 0.042]
cosine     query [10.0, 0.0] -> ['far-same-direction', 'near'] [0.0, 0.042]
```

In the default (squared L2) space the answer depends on the length of the query: `near` wins for the short query (0.09 against 81.0) and `far-same-direction` wins for the long one (0.0 against 81.09). In the cosine space `far-same-direction` wins both times, at distance 0.0, because only the direction counts. Neither is wrong. They answer different questions, and for vectors that are not of unit length, the choice of space is a choice of answer. If you predicted that the default space would behave like cosine, you were thinking of normalised vectors, for which they agree up to a factor of 2.
</details>

### Stretch

Add a `where_document={"$contains": "the soup"}` filter to the Step 1 query and a second metadata field of your own, then write the filter that selects rows with a price above 4 that are not `toast`. Then look in the documentation page on metadata filtering for what `$nin` does for a row that lacks the field, and test it. No solution is given.

### What you should have noticed

- The space you did not choose (squared L2) is the default, and it ranks by length as well as direction for vectors that are not unit length.
- `add` on an existing id changed nothing and said nothing; `upsert` is the call that replaces.
- A filter with the wrong type or a misspelt field returns an empty list, not an error.
- A persistent client's data survives the process, and an in-memory client's does not.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A corrected document still shows the old text in answers.</b></summary>

**Situation.** A nightly job re-reads the handbook and stores every chunk with an id built from the file name and the chunk number. After an edit to a paragraph, searches keep returning the old wording. The job reports success and the count is unchanged.

**Question.** What is the cause and what do you check?

**Answer.** The job uses `add`, and for an id that already exists `add` keeps the stored row and ignores the new one, without an error (lab step 2: the document stayed at version 1 and the count at 1). Check by reading the row: `collection.get(ids=[the id])` and compare its document with the file. The repairs are `upsert` for rows that may exist, or a content hash in the id (lesson 08), which turns an edit into a new id, with a delete of the old one. A pass is a test that edits a chunk, runs the job twice, and finds the new text and the same count.
</details>

<details>
<summary><b>Checkpoint 2: A search with a filter returns nothing for a customer who has data.</b></summary>

**Situation.** The search box with a filter on the customer's order number returns an empty list for a customer you know has documents. The unfiltered search finds the documents.

**Question.** What do you check first?

**Answer.** The type and the spelling of the filter, since the store raises neither. The rows were stored with the order number as an integer, and the front end sent a string (lab step 3: 1042 matched, "1042" did not), or the field name differs between the writer and the reader. Run `collection.get(where=your filter, limit=5)` for the same filter and look at the stored metadata of one row (`include=["metadatas"]`). The repair is one type for each field, enforced by the code that writes and the code that builds filters, and a test that asserts a non-empty answer for a known customer. A pass is that test, plus an alert on filtered queries that return nothing for a customer with stored rows.
</details>

<details>
<summary><b>Checkpoint 3: The service runs four workers on one folder, and the store goes bad after a bulk load.</b></summary>

**Situation.** An API with four worker processes opens the same persistent folder in each, and a bulk import runs through them. No request failed. A day later, opening the collection raises an error about the index.

**Question.** What does this lesson's test suggest, and what do you run?

**Answer.** The test of Section 5 reproduced a close relative: four embedded writers on one folder reported no failed batch, and a fresh client then failed on `count()` with "Error constructing hnsw segment reader", twice in two runs, while the same writes through one server process were all stored. Treat the embedded mode as single-writer. Move the import to one process, or put the folder behind `chroma run` and use `HttpClient` in the workers. Check after every bulk load, from a new process: `count()` equals the number written, and one known query returns the known answer. A pass is that check on a copy of production data with the real batch sizes, since the small test (800 vectors of 8 numbers) passed in both modes and proved nothing.
</details>

---

## Key takeaways

- **What are the three ways to run it?** In memory (gone at exit), in a folder with `PersistentClient`, and as a server with `chroma run` and `HttpClient`; the first two run the engine in your process.
- **Which distance does a new collection use?** Squared L2, not cosine: for unit vectors its numbers are twice the cosine distances (0.634 against 0.317 for the first question), so a threshold tuned on one is wrong on the other.
- **What do the three spaces return?** Squared L2, 1 minus the cosine similarity, and 1 minus the inner product, which gave 1, 2 and 8, 0, 0.2929 and 1, and -5, -1 and 1 for the same three constructed vectors.
- **What does `add` do with an existing id?** Nothing and without an error: the count stayed 1 and the first document stayed; `upsert` replaced it.
- **What does a wrong filter do?** Returns an empty list: the string "1042" does not match the integer 1042, and a field name that does not exist matches nothing.
- **Who embeds your text?** The collection's embedding function, which is all-MiniLM-L6-v2 through ONNX by default (identical to the `sentence-transformers` vectors at cosine 1.0) and is named by a reopened collection even if you never used it.
- **What did 100,000 vectors cost?** 91 s to add, 193 MiB on disk (1.32 times the raw vectors), recall 1.000 and 5 ms per query at the defaults, and 86 ms with a 1 percent filter that still returned 10 rows at recall 0.998.
- **How many writers may share an embedded folder?** One: four embedded writers of 10,000 vectors reported no failed batch and then `count()` failed on a fresh client, twice in two runs, while the server stored all 10,000.

## Glossary: terms in one line

- **embedded store**: a store whose engine runs inside your process and keeps its data in files you point it at.
- **collection**: a named set of ids with vectors, documents and metadata, with one distance space and one embedding function.
- **embedding function**: the model that Chroma calls to turn documents or query text into vectors when you do not supply them.
- **space**: the distance a collection uses (`l2`, `cosine` or `ip`), chosen when the collection is created.
- **upsert**: a write that inserts a new id or replaces an existing one, as opposed to `add`, which skips an existing id.
- **`where`**: a filter on metadata, with equality, comparison, `$in`, `$and` and `$or`, that compares both value and type.
- **`where_document`**: a filter on the stored text, such as `$contains`.
- **`ef_search`**: the width of the index search at query time; the documentation says it can be modified later, and the test of Step 5 did not see an effect.
- **persistence folder**: the directory with `chroma.sqlite3` and one sub-folder of index files per collection.
- **`chroma run`**: the command that starts a Chroma server process that owns a persistence folder.

---

## Further Reading & Sources

All of these were opened for this lesson (2026-12-26) unless marked otherwise. Where a page did not state a fact, the lesson says so.

- [Chroma: collection configuration](https://docs.trychroma.com/docs/collections/configure) - HNSW parameters and their defaults, `space` default `l2` (squared L2), which settings the page says can be modified, embedding function persisted in the configuration.
- [Chroma: metadata filtering](https://docs.trychroma.com/docs/querying-collections/metadata-filtering) - the operators, the value types, `where_document`; it does not say whether a filter applies before or after the nearest-neighbour search.
- [Chroma: open-source overview](https://docs.trychroma.com/docs/overview/oss) - single-node and distributed deployment, and the statement that product telemetry stopped in 1.5.4.
- [Chroma: client-server mode](https://docs.trychroma.com/docs/run-chroma/client-server) - `chroma run --path`, the HTTP clients; it does not discuss concurrency.
- [Chroma introduction](https://docs.trychroma.com/docs/overview/introduction) - what Chroma stores and how it runs, Apache 2.0 license (opened earlier in this track's work and cited in lesson 09).
- [all-MiniLM-L6-v2 model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) - the 384-dimension model used for the chunks (opened earlier in this track's work).

---

## Next

Continue to **[12-pinecone-weaviate-and-qdrant](../12-pinecone-weaviate-and-qdrant/README.md)** for the other side of the table of lesson 09: the dedicated servers and the managed service, read from their own documentation and compared on the questions this lesson and the last one asked.
