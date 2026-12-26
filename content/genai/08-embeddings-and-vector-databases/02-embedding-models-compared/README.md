# Embedding Models Compared: Architecture, Benchmarks, and Production Selection

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Embedding Selection:**
> **A leaderboard tells you which model won someone else's test; only your own judged queries tell you which model to ship.** Five small open models of the same output size (384 numbers) scored between 79.5 and 84.3 nDCG@10 on one retrieval set, a spread of 4.8 points, and most of the pairwise differences were inside the noise of 300 queries. What separated working from broken setups was not the model name: it was the prefix, the pooling, the normalisation and the truncation, four details that are written in each model's folder and card.

---

After this lesson you can read an embedding model's folder and card and extract what you must know to use it correctly (dimension, maximum length, pooling, normalisation, query and passage prefixes, licence), compute recall, MRR and nDCG by hand, run a fair comparison of five real embedding models on a labelled retrieval set, put a confidence interval on the difference between two models, test whether a prefix or an instruction matters, cut vectors to fewer dimensions and measure what that costs, and say which parts of an old comparison table (hosted APIs, prices, leaderboard ranks) you should not copy into a document without opening the provider's page the same day. Every number below was measured on this machine on 2026-12-26 with the models named.

## 1. The question this lesson answers

Your team has to pick an embedding model for a search index, and there are hundreds to choose from, from 22-million-parameter models that run on a laptop CPU to hosted services behind an API. Which of them is better for *your* documents, by how much, and with what settings? And which of the dozen knobs on the model's card (prefixes, pooling, dimensions, maximum length) can silently ruin a good model?

---

## 2. Visual Mental Models

### What you read before you run anything

```mermaid
flowchart TD
    A["Model folder and card"] -- "config.json, modules.json, sentence_bert_config.json" --> B["Shape: layers, dimension, max length, pooling, normalise?"]
    A -- "model card text" --> C["Usage: query and passage prefixes, licence, training data"]
    B --> D["The recipe you must follow at index time AND at query time"]
    C --> D
```

Every item in the right-hand box is a way to get a worse index with no error message. Section 5 reads these from five real folders, and the lesson's experiments show what each costs.

### A fair comparison

```mermaid
flowchart TD
    J["Your documents and judged queries"] -- "same texts, same cut-off length" --> E["Encode with each model: its own prefixes and pooling"]
    E --> R["Rank by cosine, per query"]
    R --> M["nDCG, recall, MRR per query"]
    M -- "bootstrap over queries" --> I["Differences with an interval: is it real?"]
```

The loop has two parts that leaderboards cannot do for you: using *your* documents and queries, and putting an interval on the result. A 1.2-point gap between two models measured on 300 queries was, in this lesson's run, within the interval around zero.

### Cutting a vector

```mermaid
flowchart TD
    V["Full vector, 384 numbers, norm 1"] -- "keep the first k numbers" --> T["Cut vector: norm is now below 1"]
    T -- "divide by its own length" --> U["Unit vector again: cosine and dot product agree"]
    T -- "store as it is, index by dot product" --> W["Rankings change: long cut vectors win"]
```

Cutting is a storage trick, not a free one. Section 5 measures how much quality each model keeps at 256, 128, 64 and 32 numbers, with and without the renormalisation step.

---

## 3. Worked Example: Scoring Five Queries by Hand

> [!NOTE]
> **A constructed scenario, not a real incident.** The ranked lists and relevance judgements below are made up so the arithmetic is checkable. The real measurements are in Section 5.

**The setup.** A system has returned ten documents (`d0` to `d9`) for each of five queries, and a person has marked which are relevant. For query 1, one document (`d1`) is relevant and the system ranked it third. For query 2, two are relevant (`d2` and `d9`), ranked first and fifth. For query 3, three are relevant (`d3`, `d5`, `d7`), ranked 7th, 8th and 9th. For query 4, `d9` is relevant and ranked last; for query 5, `d5` is relevant and ranked first.

**Recall at k** asks how many of the relevant documents are in the top k. At k = 10 all five queries have recall 1.0, since every relevant document is somewhere in the ten. At k = 3 the picture differs: query 1 scores 1.0, query 2 scores 0.5 (one of two), queries 3 and 4 score 0 and query 5 scores 1.0, mean 0.500.

**Mean reciprocal rank** looks only at the first relevant hit: $1/\text{rank}$. Query 1 gives 1/3 = 0.333, query 2 gives 1, query 3 gives 1/7 = 0.143, query 4 gives 1/10 = 0.100 and query 5 gives 1, mean 0.515.

**nDCG at 10** rewards finding relevant documents early, discounting a hit at rank $r$ by $1/\log_2(r+1)$, and divides by the best possible score. For query 2: the system's gain is $1/\log_2 2 + 1/\log_2 6 = 1 + 0.387 = 1.387$, the ideal (both relevant documents at ranks 1 and 2) is $1 + 1/\log_2 3 = 1.631$, so the score is 0.850. For query 1 the hit at rank 3 gives $1/\log_2 4 = 0.5$ and the ideal is 1, so 0.500. The mean over the five queries is 0.617.

**What this shows.** The same five result lists give recall@10 of 1.000 (perfect), recall@3 of 0.500, MRR of 0.515 and nDCG of 0.617. A metric is a question: "did the answer appear at all", "how far down is the first good one", or "how well is the whole top ten ordered". Choose it to match the product: a retrieval stage that feeds a reranker cares about recall at 50 or 100, a user-facing list about nDCG or MRR at 10.

---

## 4. Runnable Python Example: Metrics and Why a Cut Vector Needs Renormalising

The program uses only the standard library, so the Run button works. Part 1 implements the three metrics and prints the table of the worked example. Part 2 builds 400 constructed vectors of 32 numbers whose signal is concentrated in the early positions (the shape Matryoshka-style training aims for), stores them with uneven lengths, makes 300 noisy queries each derived from one stored vector, and measures how often the top-1 result is the source document after keeping only the first k numbers, with cosine, with dot products on renormalised cut vectors, and with dot products on cut vectors left as they are.

```python
import math, random

# ---- Part 1: the three retrieval metrics on five constructed queries ----
# each query: the ranked list a system returned (doc ids) and the set of ids a person judged relevant
runs = {
    "q1": (["d3", "d7", "d1", "d9", "d2", "d5", "d8", "d4", "d6", "d0"], {"d1"}),
    "q2": (["d2", "d1", "d5", "d3", "d9", "d7", "d0", "d4", "d8", "d6"], {"d2", "d9"}),
    "q3": (["d4", "d6", "d8", "d0", "d1", "d2", "d3", "d5", "d7", "d9"], {"d3", "d5", "d7"}),
    "q4": (["d8", "d0", "d6", "d4", "d2", "d1", "d3", "d5", "d7", "d9"], {"d9"}),
    "q5": (["d5", "d3", "d1", "d7", "d9", "d2", "d4", "d6", "d8", "d0"], {"d5"}),
}
def recall_at(k, ranked, rel):  return len(set(ranked[:k]) & rel) / len(rel)
def mrr_at(k, ranked, rel):
    for i, d in enumerate(ranked[:k], 1):
        if d in rel: return 1 / i
    return 0.0
def ndcg_at(k, ranked, rel):
    dcg = sum(1 / math.log2(i + 1) for i, d in enumerate(ranked[:k], 1) if d in rel)
    ideal = sum(1 / math.log2(i + 1) for i in range(1, min(k, len(rel)) + 1))
    return dcg / ideal
print(f"{'query':<6}{'relevant':<16}{'recall@3':>9}{'recall@10':>11}{'MRR@10':>8}{'nDCG@10':>9}")
tot = [0, 0, 0, 0]
for q, (ranked, rel) in runs.items():
    m = [recall_at(3, ranked, rel), recall_at(10, ranked, rel), mrr_at(10, ranked, rel), ndcg_at(10, ranked, rel)]
    tot = [a + b for a, b in zip(tot, m)]
    print(f"{q:<6}{','.join(sorted(rel)):<16}{m[0]:>9.3f}{m[1]:>11.3f}{m[2]:>8.3f}{m[3]:>9.3f}")
print(f"{'mean':<22}" + "".join(f"{x / len(runs):>{w}.3f}" for x, w in zip(tot, (9, 11, 8, 9))))

# ---- Part 2: why a truncated vector must be renormalised (constructed vectors, variance packed into the first dimensions) ----
rng = random.Random(0)
D, N, QUERIES = 32, 400, 300
scale = [1.0 / (1 + i / 3) for i in range(D)]             # early dimensions carry more of the signal, as in a Matryoshka-trained model
unit = lambda v: [x / math.sqrt(sum(y * y for y in v)) for x in v]
dot = lambda a, b: sum(x * y for x, y in zip(a, b))
docs = [unit([rng.gauss(0, 1) * s for s in scale]) for _ in range(N)]
docs = [[x * rng.uniform(0.5, 1.5) for x in unit(d)] for d in docs]          # stored with uneven lengths, like an unnormalised model
queries = []
for _ in range(QUERIES):
    t = rng.randrange(N)
    queries.append((t, unit([x + rng.gauss(0, 0.35) * s for x, s in zip(unit(docs[t]), scale)])))

def top1(qv, dv, metric):
    return max(range(N), key=lambda i: metric(qv, dv[i]))
cosine = lambda a, b: dot(a, b) / math.sqrt(dot(a, a) * dot(b, b))
def accuracy(k, renorm, metric):
    dv = [d[:k] for d in docs]
    if renorm: dv = [unit(d) for d in dv]
    return sum(top1(unit(q[:k]), dv, metric) == t for t, q in queries) / QUERIES
print(f"\nstored vectors: {N}, full length {D}, norms between {min(math.sqrt(dot(d, d)) for d in docs):.2f} and {max(math.sqrt(dot(d, d)) for d in docs):.2f}")
print("share of queries whose top-1 result is the document the query was made from")
print(f"{'kept dims':>10}{'cosine':>9}{'dot, renormalised':>19}{'dot, NOT renormalised':>23}   norm of a cut vector (min-max)")
for k in (32, 16, 8, 4):
    cut = [math.sqrt(dot(d[:k], d[:k])) for d in docs]
    print(f"{k:>10}{accuracy(k, False, cosine):>9.3f}{accuracy(k, True, dot):>19.3f}{accuracy(k, False, dot):>23.3f}   {min(cut):.2f}-{max(cut):.2f}")
```

**Output:**

```text
query relevant         recall@3  recall@10  MRR@10  nDCG@10
q1    d1                  1.000      1.000   0.333    0.500
q2    d2,d9               0.500      1.000   1.000    0.850
q3    d3,d5,d7            0.000      1.000   0.143    0.446
q4    d9                  0.000      1.000   0.100    0.289
q5    d5                  1.000      1.000   1.000    1.000
mean                      0.500      1.000   0.515    0.617

stored vectors: 400, full length 32, norms between 0.68 and 1.45
share of queries whose top-1 result is the document the query was made from
 kept dims   cosine  dot, renormalised  dot, NOT renormalised   norm of a cut vector (min-max)
        32    0.873              0.873                  0.563   0.68-1.45
        16    0.767              0.767                  0.403   0.63-1.44
         8    0.443              0.443                  0.163   0.52-1.43
         4    0.090              0.090                  0.057   0.11-1.42
```

Part 1 reproduces the hand computation: mean recall@3 0.500, recall@10 1.000, MRR 0.515, nDCG 0.617, with the per-query rows (query 3, relevant documents at ranks 7, 8 and 9, scores recall@3 of 0 but nDCG of 0.446, not 0).

Part 2 shows three things. Cosine and dot-product-on-renormalised vectors agree exactly in every row (0.873, 0.767, 0.443, 0.090): after renormalising, the dot product is the cosine. Keeping 16 of 32 numbers loses about 10 points of top-1 accuracy (0.873 to 0.767) and keeping 8 loses about 43, because the constructed signal falls off along the vector. And leaving the cut vectors unnormalised and using a dot product is worse in every row (0.563 against 0.873 even at the full 32, where the penalty comes from the uneven stored lengths alone, and 0.163 against 0.443 at 8), because the document vectors' norms, 0.52 to 1.43 at 8 numbers, now decide the winners as much as the angles do. The vectors here are constructed; Section 5 repeats the experiment on real models.

---

## 5. Practical CLI Workflows: Comparing Five Real Models

These ran on 2026-12-26 on this machine (CPU only, a laptop shared with other jobs) with Python 3.13, `numpy` 2.5.5, `sentence-transformers` 6.3.0, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1. They need those libraries, so they are plain blocks. The models are the Hugging Face copies of `sentence-transformers/all-MiniLM-L6-v2`, `BAAI/bge-small-en-v1.5`, `intfloat/e5-small-v2`, `thenlper/gte-small` and `mixedbread-ai/mxbai-embed-xsmall-v1`. The test data is **SciFact** (scientific claims, with the abstracts that support or contradict them) from the BEIR collection, in the copy `mteb/scifact`; its dataset card gives the licence as "unknown", so I used it for local measurement only and quote none of its text.

### Step 1: read the folders

Five models of the same output size, and the differences that matter are in the files. The program reads each snapshot's `config.json`, `1_Pooling/config.json`, `sentence_bert_config.json`, the front matter of the card, and the size of the weights.

```python
import glob, json, os, re
models = ["sentence-transformers/all-MiniLM-L6-v2", "BAAI/bge-small-en-v1.5", "intfloat/e5-small-v2", "thenlper/gte-small", "mixedbread-ai/mxbai-embed-xsmall-v1"]
print(f"{'model':<40}{'layers':>7}{'dim':>5}{'pos.':>6}{'ST max':>8}  {'pooling':<8}{'licence':<12}{'weights (MB)':>13}")
for name in models:
    root = glob.glob(os.path.expanduser("~/.cache/huggingface/hub/models--" + name.replace("/", "--") + "/snapshots/*/"))[0]
    cfg = json.load(open(os.path.join(root, "config.json")))
    pool = json.load(open(os.path.join(root, "1_Pooling/config.json")))
    mode = "CLS" if pool.get("pooling_mode_cls_token") else "mean" if pool.get("pooling_mode_mean_tokens") else "other"
    sb = os.path.join(root, "sentence_bert_config.json")
    mx = json.load(open(sb))["max_seq_length"] if os.path.exists(sb) else "none"
    lic = re.search(r"^license:\s*(\S+)", open(os.path.join(root, "README.md"), encoding="utf8").read(), re.M)
    w = os.path.getsize(os.path.join(root, "model.safetensors")) / 1e6
    print(f"{name:<40}{cfg['num_hidden_layers']:>7}{cfg['hidden_size']:>5}{cfg['max_position_embeddings']:>6}{str(mx):>8}  {mode:<8}{(lic.group(1) if lic else '?'):<12}{w:>13.1f}")
```

**Output:**

```text
model                                    layers  dim  pos.  ST max  pooling licence      weights (MB)
sentence-transformers/all-MiniLM-L6-v2        6  384   512     256  mean    apache-2.0           90.9
BAAI/bge-small-en-v1.5                       12  384   512     512  CLS     mit                 133.5
intfloat/e5-small-v2                         12  384   512     512  mean    mit                 133.5
thenlper/gte-small                           12  384   512     512  mean    mit                  66.7
mixedbread-ai/mxbai-embed-xsmall-v1           6  384  4096    none  mean    apache-2.0           48.2
```

Reading across: all five produce 384 numbers; two (MiniLM and mxbai) have 6 layers and three have 12; **bge-small pools with the `[CLS]` token and the others by mean**, so code that assumes mean pooling would be wrong for it; the `ST max` column is the maximum sequence length the sentence-transformers wrapper uses (256 for MiniLM and 512 for the 12-layer models), while mxbai ships no such file, though its `max_position_embeddings` is 4096 and its model card advertises "4096 context support". Licences are Apache-2.0 for MiniLM and mxbai and MIT for the others. The weights column is bytes on disk and is not parameters times 4: gte-small (66.7 MB) and mxbai (48.2 MB) are stored in half precision, which also means loading them gives a half-precision model on CPU unless you ask for float32 (the library says so in a warning; the comparison below loads every model in float32).

What the cards say about usage, which I read in the model folders: the `e5-small-v2` card says each input must begin with `query: ` or `passage: `, that otherwise "you will see a performance degradation", and that symmetric tasks should use `query: ` on both sides. The `bge-small-en-v1.5` card lists the query instruction `Represent this sentence for searching relevant passages: ` for retrieval, and says version 1.5 improved retrieval "without instruction". A search of the cards of MiniLM, gte-small and mxbai-embed-xsmall for prefix or instruction wording found none. Whether a card mentions a prefix is therefore the first thing to check, and the prefix is part of the model.

### Step 2: the comparison

The program builds a fixed subset of SciFact: all 283 documents that any of the 300 test queries has as relevant, plus random other documents up to 800 (fixed seed), so the numbers are *higher* than they would be on the full 5,183-document corpus. It cuts every document at 256 tokens for every model, encodes with each model's own prefixes (and a second time without them for bge and e5), normalises every vector (some of these models do not), and reports nDCG@10, recall@10 and MRR@10 over the 300 queries. The run was done in two sessions: the first five rows, then the last two after I added `dtype=float32` to the loading call when I noticed the half-precision weights; the five earlier models are stored in float32, so that line changes nothing for them.

```python
import glob, json, random, numpy as np
ROOT = glob.glob("C:/Users/tapan/.cache/huggingface/hub/datasets--mteb--scifact/snapshots/*/")[0]
def load_subset(n_docs=800, seed=0):
    corpus = {}
    for line in open(ROOT + "corpus.jsonl", encoding="utf8"):
        r = json.loads(line); corpus[r["_id"]] = (r["title"] + ". " + r["text"]).strip()
    queries = {}
    for line in open(ROOT + "queries.jsonl", encoding="utf8"):
        r = json.loads(line); queries[r["_id"]] = r["text"]
    qrels = {}
    for i, line in enumerate(open(ROOT + "qrels/test.tsv", encoding="utf8")):
        if i == 0: continue
        q, d, s = line.split("\t")
        if int(s) > 0: qrels.setdefault(q, set()).add(d)
    relevant = sorted({d for ds in qrels.values() for d in ds})
    rest = sorted(set(corpus) - set(relevant)); random.Random(seed).shuffle(rest)
    ids = relevant + rest[: n_docs - len(relevant)]
    random.Random(seed + 1).shuffle(ids)
    qids = sorted(qrels)
    return ids, [corpus[i] for i in ids], qids, [queries[q] for q in qids], [qrels[q] for q in qids]
def metrics(Q, D, ids, rels, k=10):
    S = Q @ D.T
    ndcg, rec, mrr = [], [], []
    for s, rel in zip(S, rels):
        top = np.argsort(-s)[:k]; got = [ids[i] for i in top]
        dcg = sum(1 / np.log2(r + 2) for r, d in enumerate(got) if d in rel)
        ideal = sum(1 / np.log2(r + 2) for r in range(min(k, len(rel))))
        ndcg.append(dcg / ideal); rec.append(len(set(got) & rel) / len(rel))
        mrr.append(next((1 / (r + 1) for r, d in enumerate(got) if d in rel), 0.0))
    return 100 * np.mean(ndcg), 100 * np.mean(rec), 100 * np.mean(mrr)
def ndcg_per_query(Q, D, ids, rels, k=10):
    S = Q @ D.T; out = []
    for s, rel in zip(S, rels):
        got = [ids[i] for i in np.argsort(-s)[:k]]
        dcg = sum(1 / np.log2(r + 2) for r, d in enumerate(got) if d in rel)
        out.append(dcg / sum(1 / np.log2(r + 2) for r in range(min(k, len(rel)))))
    return np.array(out)
```

```python
import sys, time, numpy as np, torch, sentence_transformers
from sentence_transformers import SentenceTransformer
from l02_lib import load_subset, metrics
ids, docs, qids, queries, rels = load_subset()
lens = [len(d.split()) for d in docs]
print(f"sentence-transformers {sentence_transformers.__version__}, torch {torch.__version__}")
print(f"SciFact subset: {len(docs)} documents (all {len({d for r in rels for d in r})} judged-relevant ones plus random others), {len(queries)} test queries")
print(f"document length in words: median {int(np.median(lens))}, 90th percentile {int(np.percentile(lens, 90))}, max {max(lens)}; all models cut at 256 tokens here\n")
CONFIGS = [
    ("sentence-transformers/all-MiniLM-L6-v2", "MiniLM-L6", "", ""),
    ("BAAI/bge-small-en-v1.5", "bge-small, with instruction", "Represent this sentence for searching relevant passages: ", ""),
    ("BAAI/bge-small-en-v1.5", "bge-small, no instruction", "", ""),
    ("intfloat/e5-small-v2", "e5-small, with prefixes", "query: ", "passage: "),
    ("intfloat/e5-small-v2", "e5-small, NO prefixes", "", ""),
    ("thenlper/gte-small", "gte-small", "", ""),
    ("mixedbread-ai/mxbai-embed-xsmall-v1", "mxbai-xsmall", "", ""),
]
print(f"{'model':<30}{'dim':>5}{'params(M)':>10}{'layers':>7}{'doc s':>7}{'nDCG@10':>9}{'recall@10':>10}{'MRR@10':>8}")
loaded = {}
first = int(sys.argv[1]) if len(sys.argv) > 1 else 0           # resume point: rows before it were run in an earlier session
for repo, label, qp, dp in CONFIGS[first:]:
    if repo not in loaded:
        t = time.perf_counter(); m = SentenceTransformer(repo, model_kwargs={"dtype": torch.float32}); m.max_seq_length = 256; loaded = {repo: (m, time.perf_counter() - t)}
    m, t_load = loaded[repo]
    t = time.perf_counter()
    D = m.encode([dp + d for d in docs], batch_size=32, normalize_embeddings=True); t_doc = time.perf_counter() - t
    Q = m.encode([qp + q for q in queries], batch_size=64, normalize_embeddings=True)
    np.save("emb/" + label.replace(" ", "_").replace(",", "") + "_D.npy", D); np.save("emb/" + label.replace(" ", "_").replace(",", "") + "_Q.npy", Q)
    n, r, mr = metrics(Q, D, ids, rels)
    params = sum(p.numel() for p in m[0].auto_model.parameters()) / 1e6
    print(f"{label:<30}{D.shape[1]:>5}{params:>10.1f}{m[0].auto_model.config.num_hidden_layers:>7}{t_doc:>7.0f}{n:>9.1f}{r:>10.1f}{mr:>8.1f}", flush=True)
```

**Output:**

```text
sentence-transformers 6.3.0, torch 2.16.0+cpu
SciFact subset: 800 documents (all 283 judged-relevant ones plus random others), 300 test queries
document length in words: median 202, 90th percentile 329, max 1070; all models cut at 256 tokens here

model                           dim params(M) layers  doc s  nDCG@10 recall@10  MRR@10
MiniLM-L6                       384      22.7      6     99     80.5      89.1    78.1
bge-small, with instruction     384      33.4     12    270     83.1      93.6    80.1
bge-small, no instruction       384      33.4     12    236     83.2      92.7    80.2
e5-small, with prefixes         384      33.4     12    194     81.9      91.5    79.2
e5-small, NO prefixes           384      33.4     12    167     81.3      91.5    78.4
gte-small                       384      33.4     12    162     84.3      93.7    81.3
mxbai-xsmall                    384      24.1      6     36     79.5      89.8    76.4
```

Read the table in four passes. **Ranking.** gte-small is first (nDCG@10 84.3), then bge-small (83.1 with the instruction, 83.2 without), e5-small (81.9 with prefixes), MiniLM-L6 (80.5) and mxbai-xsmall (79.5), a spread of 4.8 points. **Prefixes.** For e5, dropping the `query: ` and `passage: ` prefixes cost 0.6 points of nDCG (81.9 to 81.3) and 0.8 of MRR here, much smaller than the card's wording suggests, and it did not change recall@10 (91.5 for both). For bge, the instruction made no difference to nDCG (83.1 against 83.2), and recall@10 was 93.6 against 92.7. Do not read these as "prefixes do not matter": SciFact's queries are claims, not questions, and 300 queries cannot resolve a 0.6-point effect (the next step puts numbers on that). Follow the card unless you measured otherwise. **Size.** The 12-layer models (33.4M parameters) are the top three, and the 6-layer ones (22.7M and 24.1M) are the bottom two, so depth probably helps on this data, though gte and mxbai also differ in training data. **Time.** The `doc s` column is the time to encode the 800 documents on a shared CPU, and I do not trust it for comparison: the two bge rows encode *identical documents* and differ by 14 percent (270 s and 236 s), mxbai (36 s) and MiniLM (99 s) have the same depth but differ by a factor of 2.8, and the load on the machine varied during the hour-long run. Measure speed on a quiet machine with a fixed batch size, as Lesson 05 does.

### Step 3: is a gap real?

With 300 queries, a difference of one or two points can come from which queries happened to be asked. The program resamples the queries with replacement 10,000 times (the same draws for every model) and reports a 95 percent interval for the difference in mean nDCG@10, from the saved vectors.

```python
import numpy as np
from l02_lib import load_subset, ndcg_per_query
ids, docs, qids, queries, rels = load_subset()
files = {"MiniLM-L6": "MiniLM-L6", "bge-small": "bge-small_with_instruction", "e5-small": "e5-small_with_prefixes", "gte-small": "gte-small", "mxbai-xsmall": "mxbai-xsmall"}
per = {n: ndcg_per_query(np.load(f"emb/{f}_Q.npy"), np.load(f"emb/{f}_D.npy"), ids, rels) for n, f in files.items()}
rng = np.random.default_rng(0)
boot = rng.integers(0, len(qids), size=(10000, len(qids)))          # resample the 300 queries with replacement, same draws for every model
print(f"paired bootstrap over {len(qids)} queries, 10,000 resamples: difference in nDCG@10 (points) with a 95% interval")
print(f"{'':<26}{'difference':>11}   95% interval          includes 0?")
for a, b in (("bge-small", "MiniLM-L6"), ("e5-small", "MiniLM-L6"), ("gte-small", "MiniLM-L6"), ("mxbai-xsmall", "MiniLM-L6"), ("bge-small", "e5-small"), ("bge-small", "gte-small")):
    d = per[a] - per[b]; bs = 100 * d[boot].mean(axis=1); lo, hi = np.percentile(bs, [2.5, 97.5])
    print(f"{a + ' - ' + b:<26}{100 * d.mean():>+11.1f}   [{lo:+5.1f}, {hi:+5.1f}]         {'yes' if lo <= 0 <= hi else 'no'}")
print("\nper-query nDCG@10: share of queries where the model scores 1.0 (perfect list) / 0.0 (nothing relevant in the top 10)")
for n, v in per.items():
    print(f"  {n:<14}{100 * np.mean(v > 0.999):5.1f}%  /  {100 * np.mean(v == 0):4.1f}%")
```

**Output:**

```text
paired bootstrap over 300 queries, 10,000 resamples: difference in nDCG@10 (points) with a 95% interval
                           difference   95% interval          includes 0?
bge-small - MiniLM-L6            +2.6   [ +0.4,  +4.9]         no
e5-small - MiniLM-L6             +1.4   [ -0.9,  +3.6]         yes
gte-small - MiniLM-L6            +3.7   [ +1.3,  +6.3]         no
mxbai-xsmall - MiniLM-L6         -1.0   [ -2.3,  +0.3]         yes
bge-small - e5-small             +1.2   [ -0.7,  +3.3]         yes
bge-small - gte-small            -1.1   [ -2.8,  +0.4]         yes

per-query nDCG@10: share of queries where the model scores 1.0 (perfect list) / 0.0 (nothing relevant in the top 10)
  MiniLM-L6      70.0%  /  10.3%
  bge-small      71.0%  /   6.0%
  e5-small       68.3%  /   8.0%
  gte-small      72.7%  /   6.0%
  mxbai-xsmall   67.0%  /  10.0%
```

Two differences from MiniLM are resolvable: bge-small (+2.6, interval +0.4 to +4.9) and gte-small (+3.7, +1.3 to +6.3). The differences of e5-small (+1.4) and mxbai-xsmall (-1.0) are inside the noise, as is the gap between the top models (bge against gte, -1.1 with an interval that includes 0). So on this data the honest ranking is "gte and bge above MiniLM, the rest not separable", which is a weaker statement than the table's six distinct ranks. The last lines are a second, different view: between 6.0 and 10.3 percent of the queries get *no* relevant document in the top 10 under any model, and 67 to 72.7 percent get a perfect list. Averages hide that most of the difference between models is a handful of queries.

### Step 4: cutting vectors, with and without renormalising

The program loads the vectors saved by Step 2, keeps the first k numbers (k from 384 down to 32), renormalises, and recomputes nDCG@10. The second table leaves the stored document vectors unnormalised and ranks by dot product.

```python
import numpy as np
from l02_lib import load_subset, metrics
ids, docs, qids, queries, rels = load_subset()
names = {"MiniLM-L6": "MiniLM-L6", "bge-small_with_instruction": "bge-small", "e5-small_with_prefixes": "e5-small", "gte-small": "gte-small", "mxbai-xsmall": "mxbai-xsmall"}
dims = (384, 256, 192, 128, 64, 32)
def cut(X, k, renorm):
    X = X[:, :k]
    return X / np.linalg.norm(X, axis=1, keepdims=True) if renorm else X
print("nDCG@10 on the SciFact subset after keeping only the first k numbers of each vector, then renormalising")
print(f"{'model':<14}" + "".join(f"{k:>7}" for k in dims) + "   keep 64 of 384 = 1/6 of the storage")
res = {}
for f, n in names.items():
    D, Q = np.load(f"emb/{f}_D.npy"), np.load(f"emb/{f}_Q.npy")
    res[n] = [metrics(cut(Q, k, True), cut(D, k, True), ids, rels)[0] for k in dims]
    print(f"{n:<14}" + "".join(f"{x:>7.1f}" for x in res[n]) + f"   kept {100 * res[n][4] / res[n][0]:.0f}% of the full-vector score at 64")
print("\nsame cut, but the stored document vectors are NOT renormalised and the index uses the dot product (query renormalised):")
print(f"{'model':<14}" + "".join(f"{k:>7}" for k in dims))
for f, n in names.items():
    D, Q = np.load(f"emb/{f}_D.npy"), np.load(f"emb/{f}_Q.npy")
    print(f"{n:<14}" + "".join(f"{metrics(cut(Q, k, True), cut(D, k, False), ids, rels)[0]:>7.1f}" for k in dims))
D = np.load("emb/mxbai-xsmall_D.npy")
print("\nnorm of the first 64 numbers of a stored mxbai-xsmall document vector (full vectors have norm 1): min %.2f, mean %.2f, max %.2f" % tuple(f(np.linalg.norm(D[:, :64], axis=1)) for f in (np.min, np.mean, np.max)))
```

**Output:**

```text
nDCG@10 on the SciFact subset after keeping only the first k numbers of each vector, then renormalising
model             384    256    192    128     64     32   keep 64 of 384 = 1/6 of the storage
MiniLM-L6        80.5   79.2   77.7   77.3   66.0   52.1   kept 82% of the full-vector score at 64
bge-small        83.1   80.8   79.6   75.6   65.5   47.6   kept 79% of the full-vector score at 64
e5-small         81.9   79.3   75.9   68.9   52.9   29.2   kept 65% of the full-vector score at 64
gte-small        84.3   82.9   79.9   77.5   69.3   53.9   kept 82% of the full-vector score at 64
mxbai-xsmall     79.5   78.8   77.5   75.7   64.5   49.3   kept 81% of the full-vector score at 64

same cut, but the stored document vectors are NOT renormalised and the index uses the dot product (query renormalised):
model             384    256    192    128     64     32
MiniLM-L6        80.5   78.8   76.5   74.7   61.7   44.3
bge-small        83.1   79.6   77.4   66.8   52.3   27.8
e5-small         81.9   66.7   50.4   39.6   12.8    5.7
gte-small        84.3   77.4   72.6   58.6   33.7   15.3
mxbai-xsmall     79.5   78.1   76.9   73.8   60.5   42.4

norm of the first 64 numbers of a stored mxbai-xsmall document vector (full vectors have norm 1): min 0.31, mean 0.42, max 0.53
```

With renormalisation, all five models lose a little at 256 (a third fewer numbers: 0.7 to 2.6 points), more at 128 and a lot at 64 (one sixth of the storage): MiniLM keeps 82 percent of its full-vector score, gte-small 82, mxbai 81, bge-small 79 and e5-small only 65 (52.9 against 81.9). At 32 numbers the range is 29.2 to 53.9. The model whose card advertises Matryoshka training (mxbai-xsmall) did *not* stand out in this test: at 256 it kept 99 percent of its score (78.8 of 79.5), which is consistent with the "96.2 percent" its card gives for a 33 percent reduction, but MiniLM kept 98 percent at the same cut, and at 64 the two were level. Do not conclude that Matryoshka training does nothing; the one thing this test shows is that on *this* data, with *these* small models, the advertised property did not translate into a visible advantage over an ordinary model, and any decision to truncate must be measured on your own corpus, model by model.

The second table is the cautionary one. Without renormalisation, ranking by dot product, e5-small drops from 81.9 to 12.8 at 64 numbers, gte-small to 33.7, bge-small to 52.3, against 61.7 for MiniLM and 60.5 for mxbai. The last line explains the mechanism for one model: the first 64 numbers of a stored mxbai vector have norms between 0.31 and 0.53, and their *spread* decides which documents win when the angle is the same. Which models degrade most differs by model, so there is no safe guess.

### Step 5: two library behaviours that bite

The last program checks two facts about the tooling, on two of the models.

```python
import numpy as np, torch
from sentence_transformers import SentenceTransformer
texts = ["How do embeddings represent meaning?", "A kitten rested on the rug."]
for repo, norm_in_model in (("mixedbread-ai/mxbai-embed-xsmall-v1", False), ("sentence-transformers/all-MiniLM-L6-v2", True)):
    full = SentenceTransformer(repo, model_kwargs={"dtype": torch.float32})
    cut = SentenceTransformer(repo, truncate_dim=64, model_kwargs={"dtype": torch.float32})
    a, b = full.encode(texts), cut.encode(texts)
    print(repo.split("/")[1])
    print("  modules:", [type(m).__name__ for m in full], "| full shape", a.shape, "norms", np.round(np.linalg.norm(a, axis=1), 4))
    print("  truncate_dim=64: shape", b.shape, "norms", np.round(np.linalg.norm(b, axis=1), 4), "| equals a[:, :64]:", bool(np.allclose(a[:, :64], b, atol=1e-6)))
    print("  manual cut then renormalise: norms", np.round(np.linalg.norm(a[:, :64] / np.linalg.norm(a[:, :64], axis=1, keepdims=True), axis=1), 4))
q = SentenceTransformer("intfloat/e5-small-v2", model_kwargs={"dtype": torch.float32})
x = q.encode(["query: how much protein should a female eat"])
y = q.encode(["how much protein should a female eat"], prompt="query: ")
print("\ne5-small-v2: text with the prefix typed in vs prompt='query: ' argument, max difference:", float(np.abs(x - y).max()))
```

**Output:**

```text
mxbai-embed-xsmall-v1
  modules: ['Transformer', 'Pooling'] | full shape (2, 384) norms [4.9294 5.99  ]
  truncate_dim=64: shape (2, 64) norms [2.0217 2.4108] | equals a[:, :64]: True
  manual cut then renormalise: norms [1. 1.]
all-MiniLM-L6-v2
  modules: ['Transformer', 'Pooling', 'Normalize'] | full shape (2, 384) norms [1. 1.]
  truncate_dim=64: shape (2, 64) norms [0.4054 0.4043] | equals a[:, :64]: True
  manual cut then renormalise: norms [1. 1.]

e5-small-v2: text with the prefix typed in vs prompt='query: ' argument, max difference: 0.0
```

First, **mxbai-embed-xsmall-v1 has no normalise step**: its output norms are 4.93 and 5.99, not 1, so a database set up for cosine on unit vectors, or an inner-product index fed with its raw output, would behave unlike the MiniLM setup (the comparison above passed `normalize_embeddings=True` for every model). Second, `truncate_dim=64` in sentence-transformers returns exactly the first 64 numbers (`equals a[:, :64]: True`) **without renormalising**: for MiniLM the norms came out 0.4054 and 0.4043, as the Step 4 effect would predict. The renormalise step in the last line is yours to add. The last line shows that passing `prompt="query: "` to `encode` is identical to typing the prefix into the text (difference 0.0), which is the less error-prone way to apply a prefix.

### Hosted models

Hosted APIs follow the same rules with different names. I opened OpenAI's embeddings guide for this lesson (2026-12-26): it states the default vector length as 1,536 for `text-embedding-3-small` and 3,072 for `text-embedding-3-large`, recommends the `dimensions` parameter for shorter vectors, says you must normalise yourself if you shorten them manually, and its model table lists a maximum input of 8,192 tokens for both (the old version of this lesson said 8,191). I did not open the pages of other providers, so I give no dimensions, limits or prices for them: they change, and a number without a date is a liability.

---

## 6. Going Deeper: What the Papers and Cards Say

**Benchmarks.** MTEB (Muennighoff et al., 2022) put 33 models through 8 task types over 58 datasets and 112 languages and concluded that "no particular text embedding method dominates across all tasks". BEIR (Thakur et al., 2021) did the zero-shot retrieval version, over 18 datasets (SciFact is one of them), and found BM25 a robust baseline with dense models efficient but often weaker out of domain. Both are good ways to shortlist; neither is evidence about your corpus. A score on a public benchmark can also be inflated if a model's training data overlapped with it, which I did not check for any model here.

**Training recipes.** The E5 paper (Wang et al., 2022) describes weakly supervised contrastive pre-training on a large text-pair dataset (CCPairs) followed by fine-tuning, and says E5 was the first model to beat BM25 on BEIR without labelled data. The BGE models come from the C-Pack paper (Xiao et al.), which released English and Chinese models and data. The `query: ` and `passage: ` prefixes of E5 and the instruction of BGE are artefacts of that training: the model saw texts marked as queries or passages, so it learned different handling for the two roles. A prefix is a switch, and using the wrong one is like running the model in a mode it was not trained for, to a degree this lesson's test could not resolve for the claims in SciFact.

**Matryoshka representation learning.** Kusupati et al. (2022) train one vector so that its first m numbers form a usable vector on their own for several m at once, "coarse-to-fine", with no extra inference cost. Models trained this way (the mxbai card says its model supports MRL, and OpenAI's guide offers a `dimensions` parameter for shortened vectors) are meant to be cut. For models not trained that way, cutting also works to a degree, as MiniLM showed (it kept 82 percent at one sixth of the size), and the amount differs by model, which this lesson measured and did not explain.

**Maximum length.** The maximum is both a limit and a trap: MiniLM's wrapper says 256 and the 12-layer models 512, and everything beyond is dropped. In SciFact, the 90th percentile of document length was 329 words, so a 256-token cut touched a good share of the documents, and was equal for every model (a fairness choice, not a quality statement: a longer cut would probably help the models that allow one). Longer-context models help only if the *relevant* content sits late in the text, and cost more per document (quadratic attention).

**What this lesson did not establish.** Five small English models, one scientific retrieval set of 800 documents and 300 queries, one machine. It says nothing about multilingual text, code, long documents, domain-specific vocabulary, or models of 100 times the size. It does show the method: read the card, fix the cut-off, give each model its own prefix, put an interval on the difference, and test the truncation you plan to ship.

---

## 7. Hands-On Lab: Pick a Model for Your Documents

**Goal.** By the end you will have scored a ranking by hand, run a comparison on texts you know, found out whether a prefix matters for your queries, and measured the cost of cutting vectors in half.

**Setup.** Step 1 is standard-library Python (Run button). Steps 2 to 4 need `sentence-transformers`, `numpy` and the model files in a virtual environment; the models are 50 to 140 MB each. The SciFact files come from the `mteb/scifact` dataset on the Hugging Face hub; any labelled retrieval data of your own (queries with a set of relevant document ids) works in its place with the same code.

### Step 1: metrics by hand

Run the first program of Section 4. For query 3, compute nDCG@10 by hand: the relevant documents `d3`, `d5`, `d7` sit at ranks 7, 8 and 9, and the ideal places them at ranks 1, 2 and 3. Check that you get 0.446.

### Change one thing and predict

In the program, swap the order of the ranked list for query 4 so that `d9` is in position 2 instead of position 10 (move `"d9"` to the second slot). **Predict** the new MRR for query 4 and the new mean MRR and mean nDCG before you run it.

<details>
<summary>Answer</summary>

The reciprocal rank of query 4 becomes 1/2 = 0.500 (from 0.100), so the mean MRR is $(0.333 + 1 + 0.143 + 0.5 + 1)/5 = 0.595$ (from 0.515). The nDCG of query 4 becomes $1/\log_2 3 = 0.631$ (from 0.289, since rank 10 gives $1/\log_2 11 = 0.289$), so the mean nDCG@10 is $(0.500 + 0.850 + 0.446 + 0.631 + 1.000)/5 = 0.685$ (from 0.617). Recall@10 stays at 1.000, because the document was already inside the top ten: this is why recall at a fixed k is blind to ordering inside the list. Recall@3 does move, from 0.500 to 0.700, since the document entered the top three. If your numbers differ, check that the other four lists did not move.
</details>

### Step 2: your corpus

Take 200 documents you know (support articles, your own notes, a code README set) and write 20 queries for which you know the right document. Embed with `all-MiniLM-L6-v2` and one other model from Section 5 and compute recall@5 and MRR@10 for both. Is the gap larger than you would expect from 20 queries? Use the bootstrap of Step 3 to find out.

### Step 3: the prefix

For `e5-small-v2`, run your Step 2 queries and documents with and without `query: ` and `passage: ` (use `prompt=` in `encode`). Report recall@5 for both. Then write five queries as *questions* ("how do I reset my password?") and five as *keywords* ("reset password"). Does the prefix matter more for one style?

### Step 4: the cut

For one model, cut the vectors to 192, 96 and 48 numbers with renormalisation and compute your metric at each size. At what size does it fall more than 5 percent below the full vector? Then repeat the cut at 96 numbers *without* renormalising and ranking by dot product, and compare.

### Stretch

Find a pair of your own documents that a model scores as nearly identical but that say opposite things, as Lesson 01 showed for negation. Does the model that won your Step 2 comparison handle it any better than the others? No solution is given.

### What you should have noticed

The usable differences between small, current embedding models are modest and need an interval to be believed; the details around the model (prefix, pooling, normalisation, length, truncation) can matter as much as the choice of the model; and a model that is good on a public benchmark may not beat a smaller one on your texts.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: "The leaderboard says model A beats model B by 1.5 points, so switch."</b></summary>

**Situation.** A proposal to re-embed 20 million documents because a leaderboard ranks a new model 1.5 points above the current one.

**Question.** What do you check before spending the compute?

**Answer.** Run both models on a few hundred of your own judged queries and compute an interval on the difference, as in Step 3: in this lesson's run, differences of 1.0 to 1.4 points between models measured on 300 queries had intervals that included zero. A pass is an interval above zero on data like yours, that also covers the cost of re-embedding, the new vector size and any change in maximum length. Remember that the model's training data may overlap with a public benchmark, and that benchmark documents are often shorter and cleaner than yours.
</details>

<details>
<summary><b>Checkpoint 2: "Relevance dropped after the move to the new model, with no errors."</b></summary>

**Situation.** A team swaps in a model whose card requires `query: ` and `passage: ` prefixes and a different pooling, but reuses the old encoding wrapper, which does neither.

**Question.** What do you check, and in what order?

**Answer.** First, the card: prefixes, pooling and normalisation, and whether the wrapper reads them from the model folder (`modules.json`, `1_Pooling/config.json`). Second, a tiny regression test: encode the same ten documents with the reference code in the card and with your wrapper and compare the vectors (the maximum absolute difference should be near 0, as in `prompt="query: "` against the typed prefix, which was 0.0). Third, the index: its metric must match the normalisation (unit vectors for cosine or inner product; mxbai's raw output had norms near 5 to 6). The measured prefix effect here was small (0.6 points for e5), but you should not rely on that for a different corpus.
</details>

<details>
<summary><b>Checkpoint 3: "We halved the vector size to save memory, and ranking got strange."</b></summary>

**Situation.** Vectors are cut to their first 192 numbers with a slice in the ingestion code, stored in an inner-product index, and queries are the full-length vectors.

**Question.** What is wrong, and how do you verify the fix?

**Answer.** Three things: the slice does not renormalise (a slice of a unit vector has a norm below 1, 0.4054 for MiniLM at 64 numbers), the query must be cut to the same length as the documents (a 384-number query against 192-number documents will fail or compare unrelated coordinates), and the dot product on unnormalised cut vectors favours long ones (e5-small fell from 81.9 to 12.8 nDCG@10 at 64 numbers this way). Cut, then divide by the new length, for both sides; verify with nDCG@10 on your labelled set at the new size, and with a unit test that asserts `abs(norm - 1) < 1e-5` for every stored vector.
</details>

---

## Key takeaways

- **What do I read before using an embedding model?** Its folder and card: dimension, layers, maximum length (256 for MiniLM, 512 for the 12-layer models here), pooling (CLS for bge-small, mean for the others), whether it normalises (mxbai did not: norms 4.93 and 5.99), prefixes and licence.
- **How big were the differences between five small 384-number models?** nDCG@10 ranged from 79.5 (mxbai-xsmall) to 84.3 (gte-small) on an 800-document SciFact subset, and only gte-small (+3.7) and bge-small (+2.6) were resolvably above MiniLM, with bootstrap intervals of +1.3 to +6.3 and +0.4 to +4.9.
- **Is a 1-point gap on 300 queries evidence?** No: e5-small (+1.4) and mxbai-xsmall (-1.0) against MiniLM had intervals that included zero, so measure with an interval before you re-embed a corpus.
- **Do prefixes matter?** They are part of the model: e5 without prefixes lost 0.6 nDCG points and bge without its instruction lost none on SciFact, which does not tell you what happens on your queries.
- **What does cutting vectors cost?** With renormalisation, going from 384 to 64 numbers kept 65 to 82 percent of the nDCG score depending on the model, and at 32 numbers 29.2 to 53.9 points remained.
- **What does cutting without renormalising cost?** Much more: ranking by dot product on uncut-length vectors dropped e5-small from 81.9 to 12.8 at 64 numbers, and `truncate_dim` in sentence-transformers does not renormalise (norms 0.4054 and 0.4043).
- **Does Matryoshka training guarantee better truncation?** Not in this test: mxbai-xsmall kept 99 percent at 256 numbers but MiniLM kept 98 percent, and at 64 numbers the two were level, so measure the cut on your own data.
- **Which numbers should I not copy from a comparison table?** Prices, hosted-model dimensions, context limits and ranks, unless you opened the provider page the same day: OpenAI's guide, opened for this lesson, lists a maximum input of 8,192 tokens where the old version of this lesson said 8,191.

## Glossary: terms in one line

- **nDCG@10**: a score of how well the top ten results are ordered, discounting each relevant hit by the log of its rank and normalising by the best possible order.
- **recall@k**: the share of the relevant documents that appear in the top k results.
- **MRR**: the mean over queries of one over the rank of the first relevant result.
- **query and passage prefix**: a short string put before a text so a model trained with roles knows which it is, such as `query: ` and `passage: ` for E5.
- **pooling**: how the per-token vectors are combined into one, by the `[CLS]` vector or by their mean.
- **Matryoshka representation learning**: training a vector so that its first m numbers are themselves a usable, smaller embedding.
- **renormalisation**: dividing a cut or edited vector by its own length so it has norm 1 again.
- **bootstrap interval**: a range for a measured difference found by resampling the queries many times.
- **BEIR**: a benchmark of 18 retrieval datasets for testing models on data they were not trained on.

---

## Further Reading & Sources

All of these were opened for this lesson (on 2026-12-26).

- [MTEB: Massive Text Embedding Benchmark (Muennighoff et al., 2022)](https://arxiv.org/abs/2210.07316) - 8 tasks, 58 datasets, 112 languages, 33 models, and the finding that no method dominates all tasks.
- [BEIR: A Heterogenous Benchmark for Zero-shot Evaluation of Information Retrieval Models (Thakur et al., 2021)](https://arxiv.org/abs/2104.08663) - the 18-dataset zero-shot benchmark SciFact comes from.
- [Text Embeddings by Weakly-Supervised Contrastive Pre-training (Wang et al., 2022)](https://arxiv.org/abs/2212.03533) - the E5 recipe.
- [C-Pack: Packed Resources For General Chinese Embeddings (Xiao et al., 2023)](https://arxiv.org/abs/2309.07597) - the paper behind the BGE models and their English release.
- [Matryoshka Representation Learning (Kusupati et al., 2022)](https://arxiv.org/abs/2205.13147) - nested, coarse-to-fine representations.
- Model cards: [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2), [bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5), [e5-small-v2](https://huggingface.co/intfloat/e5-small-v2), [gte-small](https://huggingface.co/thenlper/gte-small), [mxbai-embed-xsmall-v1](https://huggingface.co/mixedbread-ai/mxbai-embed-xsmall-v1).
- [mteb/scifact](https://huggingface.co/datasets/mteb/scifact) - the data used in Section 5 (licence listed as unknown).
- [OpenAI embeddings guide](https://developers.openai.com/api/docs/guides/embeddings) - default dimensions, the `dimensions` parameter and the normalisation advice, read on 2026-12-26.

---

## Next

Continue to **[03-cosine-similarity-and-distance-metrics](../03-cosine-similarity-and-distance-metrics/README.md)** to see how cosine, dot product and Euclidean distance rank the same vectors, and when they disagree.
