# Evaluating Retrieval Quality

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Retrieval Evaluation:**
> **Measure the retriever alone, on questions with known answers, before you read a single generated sentence.** A fluent generator hides a weak retriever (it answers from memory) and takes the blame for a retriever that never fetched the evidence. Six numbers, computed from a list of questions, the documents that answer them and the ranked lists your system returned, tell you which half is broken, whether a change helped and by how much: hit rate, recall, precision, reciprocal rank, average precision and nDCG. The rest of the work is choosing the questions honestly and knowing how much a difference of 0.02 is worth.

---

After this lesson you can compute hit rate, recall@k, precision@k, MRR, average precision and nDCG@k for a ranked list by hand and in code, say which of them can and cannot see a given kind of mistake, tell the three common definitions of DCG apart, run BM25, two embedding models and their fusion on a real benchmark (SciFact: 5,183 abstracts and 300 test claims) and read the table, put a confidence interval on a difference so you know whether it is real, slice the queries and see why a slice needs its own gate, separate "retrieval missed it" from "ranking buried it" with a recall ceiling, and see how a benchmark built from the documents themselves reports scores that real queries never get. Every number below was produced on this machine on 2026-12-26 by the programs shown.

## 1. The question this lesson answers

You changed the chunk size, or the embedding model, or added BM25 next to the vectors. Is retrieval better? A RAG system hides the answer from you: the final text is produced by a language model that can sound right with the wrong passages and sound wrong with the right ones. So how do you score the retriever on its own, which numbers do you report, how many questions do you need before a difference of a few points means something, and what makes a benchmark lie to you?

---

## 2. Visual Mental Models: Questions, Judgements, Rankings, Scores

### What goes in and what comes out

```mermaid
flowchart TD
    Q["Queries: what users ask"] --> R["Your retriever returns a ranked list per query"]
    J["Judgements: which documents answer each query, with a grade"] --> M["Metrics compare list and judgements"]
    R --> M
    M --> S["One number per query, then a mean and an interval"]
    S --> D["Slices: the same means for kinds of query"]
```

Three objects make an evaluation: the **queries**, the **judgements** (called `qrels` in the information retrieval literature: query, document, grade) and the **run** (the ranked list your system returned for each query). A metric is a function of one query's run and its judgements; the report is the mean over queries, and the mean is only meaningful together with how much it would move if you had drawn different queries. The slices at the bottom of the picture are the same computation over a subset of queries.

### Where the ceiling is

```mermaid
flowchart TD
    A["Whole corpus"] -- "Stage 1: BM25, vectors or both, top 50" --> B["Candidates"]
    B -- "Stage 2: cross-encoder reorders" --> C["Top 5 into the prompt"]
    B -. "relevant document not here: nothing below can fix it" .-> X["Lost for this query"]
```

A two-stage retriever (Lesson 09) has two different jobs and two different metrics. Stage 1 must put the answer somewhere in its candidate list, so its metric is recall at a deep cutoff (recall@50 or @100). Stage 2 must put it near the top, so its metric is rank-aware (MRR, nDCG@10). The candidate list is a ceiling: a reranker can only reorder what it is given. Section 5 measures both on a real benchmark.

### The six metrics in one place

Let a query have a set $G$ of relevant documents and a ranked list $r_1, r_2, \dots$, and let $\text{rel}_i$ be the grade of the document at rank $i$ (0 when it is not judged relevant).

- **Hit rate@k** (also called success@k): 1 if any relevant document is in the top $k$, else 0. It answers "did the user get at least something useful?"
- **Recall@k**: $|\text{top-}k \cap G| / |G|$. The share of the relevant documents that were found. It is the number that matters when the answer needs several documents.
- **Precision@k**: $|\text{top-}k \cap G| / k$. The share of the $k$ slots that carry evidence; the prompt budget is spent on these slots.
- **Reciprocal rank** (MRR when averaged over queries): $1/\text{rank of the first relevant document}$, or 0 if there is none in the top $k$. It rewards getting the first hit high and says nothing about the second.
- **Average precision** (MAP when averaged): the mean of precision@i taken at each rank $i$ where a relevant document appears, divided by $\min(|G|, k)$ here. It rewards putting all relevant documents high.
- **nDCG@k**: discounted cumulative gain divided by the best possible value. With graded judgements it is the only one of the six that can tell a "best document first" ranking from a "good document first" one.

| Metric | Reads the order? | Reads several relevant docs? | Reads grades? | What it cannot see |
|---|---|---|---|---|
| Hit rate@k | no | no | no | Whether the answer is first or last in the list; documents 2 and 3 |
| Recall@k | no | yes | no | Noise in the list and the order inside the top k |
| Precision@k | no | yes | no | Order; with one relevant document its maximum is $1/k$ |
| MRR@k | yes | no (first only) | no | Everything after the first hit |
| MAP@k | yes | yes | no | Grades: a tangential hit counts as much as the answer |
| nDCG@k | yes | yes | yes | Unjudged documents: they count as grade 0 |

The last cell of the table is the one that bites in practice. Every metric treats a document nobody judged as not relevant. A retriever that finds a good document the annotators never saw is punished for it.

### Three things that make a benchmark honest

- **Queries that look like the real ones.** If the questions come from the same chunk wording the retriever indexes, the test is a memory test (Section 5, Step 6 measures how large the effect is).
- **Judgements with grades and with hard negatives.** Without near-misses in the corpus, a toy retriever looks excellent. Grades (0 not relevant, 1 mentions the topic, 2 supports, 3 answers) are what make nDCG more than a fancy MAP.
- **Slices.** An average over all queries lets a small slice collapse behind a large slice's gain.

---

## 3. Worked Example: One Query, Two Rankings, Six Numbers

> [!NOTE]
> **A constructed scenario, not a real incident.** The query, its three relevant documents and the two rankings are made up so the arithmetic fits on a page. Section 5 uses a real benchmark.

**Setup.** One query has three relevant documents with grades: `d1` (grade 3, it answers the question), `d4` (grade 2, it supports the answer) and `d7` (grade 1, it mentions the topic). Retriever A returns `d4, d9, d1, d2, d7` and retriever B returns `d1, d9, d4, d7, d2`. `d9` and `d2` are judged not relevant.

**By hand, at k = 3.**

- Both lists contain two of the three relevant documents in the top 3: hit rate 1, recall 2/3 = 0.667, precision 2/3 = 0.667.
- Both put a relevant document at rank 1: reciprocal rank 1.0.
- Average precision at 3: A has relevant documents at ranks 1 and 3, so precision at those ranks is 1/1 and 2/3, and the sum is 1.667, divided by $\min(3, 3) = 3$, gives 0.556. B has them at ranks 1 and 3 too (`d1` and `d4`), so it also gets 0.556.
- So **five metrics see no difference between A and B**, yet A puts a grade-2 document first and buries the grade-3 answer at rank 3, while B puts the answer first.
- nDCG at 3 with gain $2^{g} - 1$ and discount $1/\log_2(i + 1)$: for A the gains are 3 (rank 1, grade 2), 0, and 7 (rank 3, grade 3), so DCG = 3/1 + 0/1.585 + 7/2 = 6.5. The best order is grades 3, 2, 1 and its DCG is 7/1 + 3/1.585 + 1/2 = 9.393. So nDCG = 6.5 / 9.393 = 0.692. For B, DCG = 7 + 0 + 3/2 = 8.5, so nDCG = 8.5 / 9.393 = 0.905.

**What this shows.** nDCG is the metric that sees the difference, because it is the one that reads grades. If your labels are binary, it adds nothing that MAP does not, and that is the case in the real benchmark of Section 5 (all 339 judgements have grade 1).

**A trap in the formula.** "DCG" names three different computations. The 2002 paper that introduced it (Järvelin and Kekäläinen) uses the grade itself as the gain, and divides by $\log_2$ of the rank from rank 2 on, leaving rank 1 undiscounted. The trec_eval tool and scikit-learn use the grade as the gain and divide by $\log_2(i + 1)$. Many libraries and tutorials use $2^{g} - 1$ as the gain, which makes a grade-3 document worth 7 and a grade-1 document worth 1. They are all called nDCG and they give different numbers on graded data, as the program below shows (0.692, 0.735 and 0.691 for A at the same cutoff). The exponential form is not in the 2002 paper, which defines the gain as the grade. Pick one, write it in your report, and never compare numbers across conventions.

<!-- play: genai-rag-metrics -->

---

## 4. Runnable Python Example: The Metrics From Scratch, and a Slice Gate

The program is standard library only, so the Run button works. Part one scores the two rankings of the worked example. Part two is a slice gate on constructed counts: the all-query average goes up while one slice collapses.

```python
import math

def hit_rate(ranked, rel, k):
    return 1.0 if any(rel.get(d, 0) > 0 for d in ranked[:k]) else 0.0

def recall(ranked, rel, k):
    good = [d for d, g in rel.items() if g > 0]
    return sum(d in good for d in ranked[:k]) / len(good) if good else 0.0

def precision(ranked, rel, k):
    return sum(rel.get(d, 0) > 0 for d in ranked[:k]) / k

def rr(ranked, rel, k):
    for i, d in enumerate(ranked[:k], 1):
        if rel.get(d, 0) > 0:
            return 1.0 / i
    return 0.0

def ap(ranked, rel, k):
    good = sum(g > 0 for g in rel.values())
    hits, total = 0, 0.0
    for i, d in enumerate(ranked[:k], 1):
        if rel.get(d, 0) > 0:
            hits += 1
            total += hits / i
    return total / min(good, k) if good else 0.0

# Three conventions for DCG that all circulate under the same name:
#   "paper"  Jarvelin and Kekalainen 2002: gain = grade, divide by log2(rank) from rank 2 on (rank 1 undiscounted)
#   "linear" trec_eval style: gain = grade, divide by log2(rank + 1)
#   "exp"    gain = 2**grade - 1, divide by log2(rank + 1)  (what the lesson uses from here on)
def dcg(grades, conv="exp"):
    total = 0.0
    for i, g in enumerate(grades, 1):
        if conv == "paper":
            total += g if i == 1 else g / math.log2(i)
        elif conv == "linear":
            total += g / math.log2(i + 1)
        else:
            total += (2 ** g - 1) / math.log2(i + 1)
    return total

def ndcg(ranked, rel, k, conv="exp"):
    got = dcg([rel.get(d, 0) for d in ranked[:k]], conv)
    ideal = dcg(sorted(rel.values(), reverse=True)[:k], conv)
    return got / ideal if ideal else 0.0

# One constructed query with graded labels: 3 = answers it, 2 = supporting, 1 = mentions the entity, absent = 0
rel = {"d1": 3, "d4": 2, "d7": 1}
run_a = ["d4", "d9", "d1", "d2", "d7"]
run_b = ["d1", "d9", "d4", "d7", "d2"]
print("graded labels:", rel)
for name, run in (("A", run_a), ("B", run_b)):
    print(f"run {name}: {run}")
    for k in (3, 5):
        print(f"  k={k}: hit {hit_rate(run, rel, k):.0f}  recall {recall(run, rel, k):.3f}  precision {precision(run, rel, k):.3f}  "
              f"rr {rr(run, rel, k):.3f}  ap {ap(run, rel, k):.3f}  ndcg {ndcg(run, rel, k):.3f}")

print("\nDCG pieces for run A at k=3:")
for i, d in enumerate(run_a[:3], 1):
    g = rel.get(d, 0)
    print(f"  rank {i} {d} grade {g}: gain {2 ** g - 1} / log2({i}+1) = {(2 ** g - 1) / math.log2(i + 1):.3f}")
print(f"  DCG@3 = {dcg([rel.get(d, 0) for d in run_a[:3]]):.3f}   ideal order {sorted(rel.values(), reverse=True)} -> IDCG@3 = {dcg(sorted(rel.values(), reverse=True)):.3f}")

print("\nthe same two runs under three DCG conventions, nDCG@3:")
for name, run in (("A", run_a), ("B", run_b)):
    print(f"  run {name}: paper {ndcg(run, rel, 3, 'paper'):.3f}  linear {ndcg(run, rel, 3, 'linear'):.3f}  exp {ndcg(run, rel, 3, 'exp'):.3f}")

# A slice gate with constructed hit@5 counts: the average goes up, one slice collapses
slices = {"prose": (80, 60, 72), "sku": (20, 18, 8)}     # (queries, hits before, hits after)
n = sum(v[0] for v in slices.values())
print("\nslice        queries  before  after   change")
for name, (q, b, a) in slices.items():
    print(f"{name:<12} {q:>7}  {b / q:6.3f}  {a / q:5.3f}  {a / q - b / q:+.3f}")
b_all = sum(v[1] for v in slices.values()) / n
a_all = sum(v[2] for v in slices.values()) / n
print(f"{'all':<12} {n:>7}  {b_all:6.3f}  {a_all:5.3f}  {a_all - b_all:+.3f}")
failed = [s for s, (q, b, a) in slices.items() if a / q - b / q < -0.03]
print("gate (no slice may drop more than 0.03):", "FAIL " + ", ".join(failed) if failed else "pass")
```

**Output:**

```text
graded labels: {'d1': 3, 'd4': 2, 'd7': 1}
run A: ['d4', 'd9', 'd1', 'd2', 'd7']
  k=3: hit 1  recall 0.667  precision 0.667  rr 1.000  ap 0.556  ndcg 0.692
  k=5: hit 1  recall 1.000  precision 0.600  rr 1.000  ap 0.756  ndcg 0.733
run B: ['d1', 'd9', 'd4', 'd7', 'd2']
  k=3: hit 1  recall 0.667  precision 0.667  rr 1.000  ap 0.556  ndcg 0.905
  k=5: hit 1  recall 1.000  precision 0.600  rr 1.000  ap 0.806  ndcg 0.951

DCG pieces for run A at k=3:
  rank 1 d4 grade 2: gain 3 / log2(1+1) = 3.000
  rank 2 d9 grade 0: gain 0 / log2(2+1) = 0.000
  rank 3 d1 grade 3: gain 7 / log2(3+1) = 3.500
  DCG@3 = 6.500   ideal order [3, 2, 1] -> IDCG@3 = 9.393

the same two runs under three DCG conventions, nDCG@3:
  run A: paper 0.691  linear 0.735  exp 0.692
  run B: paper 0.757  linear 0.840  exp 0.905

slice        queries  before  after   change
prose             80   0.750  0.900  +0.150
sku               20   0.900  0.400  -0.500
all              100   0.780  0.800  +0.020
gate (no slice may drop more than 0.03): FAIL sku
```

Read the first block against the hand computation: hit 1, recall 0.667, precision 0.667 and reciprocal rank 1.000 for both runs, average precision 0.556 for both at k = 3, and the nDCG column splitting them (0.692 for A, 0.905 for B). At k = 5 both runs have found all three relevant documents (recall 1.0), average precision now separates them a little (0.756 against 0.806) and nDCG at 0.733 against 0.951 still separates them a lot, because the grade-3 document is at rank 3 in A.

The DCG line shows the three terms of A at k = 3 (3.000, 0.000 and 3.500, total 6.500) and the ideal 9.393. The "three conventions" block prints the same two runs three ways: A is 0.691 under the paper's definition, 0.735 with a linear gain and the $\log_2(i+1)$ discount, and 0.692 with the exponential gain; B is 0.757, 0.840 and 0.905. The exponential gain widens the gap between the two runs because it pays 7 for a grade-3 document and 3 for a grade-2 one.

The last block is the reason to slice. Prose queries (80 of them) rise from 0.750 to 0.900 hit rate@5, SKU-style queries (20 of them) fall from 0.900 to 0.400, and the overall hit rate goes from 0.780 to 0.800, a "+0.020" that a dashboard would show in green. The gate rule "no slice may drop by more than 0.03" fails on `sku` and the change is blocked. The counts are made up; the arithmetic is the point: the average weights each query equally, so a big slice can pay for a small slice's collapse.

---

## 5. Practical CLI Workflows: A Real Benchmark, Real Retrievers

These ran on this machine on 2026-12-26 with Python 3.13, `rank-bm25` 0.2.2, `sentence-transformers` 6.3.0, `torch` 2.16.0 (CPU) and `pytrec-eval-terrier` 0.5.11. They need those libraries, so they are plain code blocks, not Run buttons. The data is SciFact as packaged in the BEIR collection (the Hugging Face copy `mteb/scifact`): scientific abstracts as the corpus and one-sentence claims as the queries.

### Step 1: look at the files before you trust the numbers

```bash
D=$(ls -d ~/.cache/huggingface/hub/datasets--mteb--scifact/snapshots/*/)
cd "$D"
ls
wc -l corpus.jsonl queries.jsonl qrels/test.tsv
head -3 qrels/test.tsv
# how many relevant documents per query?
tail -n +2 qrels/test.tsv | cut -f1 | sort | uniq -c | awk '{print $1}' | sort -n | uniq -c
# the distribution of grades
tail -n +2 qrels/test.tsv | cut -f3 | sort | uniq -c
```

**Output:**

```text
README.md
corpus.jsonl
qrels
queries.jsonl
   5183 corpus.jsonl
   1109 queries.jsonl
    340 qrels/test.tsv
   6632 total
query-id	corpus-id	score
1	31715818	1
3	14717500	1
    277 1
     14 2
      4 3
      3 4
      2 5
    339 1
```

The corpus has 5,183 abstracts, the test file has 339 judged pairs for 300 queries, and every grade is 1. Of the 300 queries, 277 have exactly one relevant abstract, 14 have two and the rest have three to five. This is a benchmark where each question has one right document: hit rate, recall and nDCG will be close to each other and MRR will track them. In your own data, check this table first; it decides which metric can say anything.

### Step 2: check your own metric code against two independent implementations

Before you trust a number from code you wrote, score the toy query of Section 3 with `pytrec_eval` (the binding of `trec_eval`, the reference program of the TREC evaluations) and scikit-learn.

```python
# the toy query from the lesson, scored by two independent implementations
import pytrec_eval
from sklearn.metrics import ndcg_score
rel = {"d1": 3, "d4": 2, "d7": 1}
runs = {"A": ["d4", "d9", "d1", "d2", "d7"], "B": ["d1", "d9", "d4", "d7", "d2"]}
ev = pytrec_eval.RelevanceEvaluator({"q": rel}, {"ndcg_cut_3", "ndcg_cut_5", "recall_3", "map_cut_3", "recip_rank"})
docs = ["d1", "d2", "d4", "d7", "d9"]
for name, run in runs.items():
    res = ev.evaluate({"q": {d: float(10 - i) for i, d in enumerate(run)}})["q"]
    sk = ndcg_score([[rel.get(d, 0) for d in docs]], [[10 - run.index(d) for d in docs]], k=3)
    print(name, "pytrec_eval ndcg_cut_3 %.3f  sklearn ndcg_score k=3 %.3f  recall_3 %.3f  map_cut_3 %.3f  recip_rank %.3f" %
          (res["ndcg_cut_3"], sk, res["recall_3"], res["map_cut_3"], res["recip_rank"]))
```

**Output:**

```text
A pytrec_eval ndcg_cut_3 0.735  sklearn ndcg_score k=3 0.735  recall_3 0.667  map_cut_3 0.556  recip_rank 1.000
B pytrec_eval ndcg_cut_3 0.840  sklearn ndcg_score k=3 0.840  recall_3 0.667  map_cut_3 0.556  recip_rank 1.000
```

`ndcg_cut_3` and scikit-learn's `ndcg_score` both give 0.735 for A and 0.840 for B, the "linear" column of Section 4, not the exponential one (0.692 and 0.905). Recall@3 (0.667), average precision at 3 (0.556) and reciprocal rank (1.000) agree with the hand computation. This is how you find out which convention a library uses: run the toy example through it.

### Step 3: four retrievers, one table

The program below builds BM25 (rank-bm25, a lowercase `\w+` tokenizer), loads document and query embeddings of `all-MiniLM-L6-v2` and `bge-small-en-v1.5` computed beforehand (cosine similarity on normalised vectors; BGE gets its documented query instruction prefix), fuses BM25 with BGE by reciprocal rank fusion ($k = 60$, Lesson 07), and prints the metrics. It then checks its own nDCG and recall against `pytrec_eval`, the Python binding of the `trec_eval` program that information-retrieval papers use, prints a 95% bootstrap interval on each system, tests the paired differences, and slices the queries.

```python
# Real retrievers on a real benchmark: SciFact (BEIR copy, 5,183 abstracts, 300 test claims, binary qrels).
# Needs: numpy, rank-bm25, sentence-transformers, pytrec-eval-terrier (cross-check).  Embeddings were cached by a separate script.
import glob, json, math, os, re, time
import numpy as np
from rank_bm25 import BM25Okapi
import pytrec_eval

root = glob.glob(os.path.expanduser("~/.cache/huggingface/hub/datasets--mteb--scifact/snapshots/*/"))[0]
docs = [json.loads(l) for l in open(root + "corpus.jsonl", encoding="utf8")]
qtext = {j["_id"]: j["text"] for j in map(json.loads, open(root + "queries.jsonl", encoding="utf8"))}
qrels = {}
for line in open(root + "qrels/test.tsv", encoding="utf8").read().splitlines()[1:]:
    q, d, s = line.split("\t")
    qrels.setdefault(q, {})[d] = int(s)
ids = json.load(open("cache/ids.json"))
doc_ids, test_q = ids["doc_ids"], ids["test_q"]
print(f"{len(docs)} documents, {len(test_q)} test queries, {sum(len(v) for v in qrels.values())} relevant pairs "
      f"({sum(len(v) for v in qrels.values()) / len(qrels):.2f} per query), grades used: {sorted({g for v in qrels.values() for g in v.values()})}")

tok = lambda s: re.findall(r"\w+", s.lower())
bm25 = BM25Okapi([tok(d["title"] + " " + d["text"]) for d in docs])

def ranking(scores, n=100):
    return [doc_ids[i] for i in np.argsort(-scores)[:n]]

runs = {"bm25": {}, "minilm": {}, "bge": {}}
t = time.perf_counter()
for q in test_q:
    runs["bm25"][q] = ranking(bm25.get_scores(tok(qtext[q])))
print(f"BM25: {1000 * (time.perf_counter() - t) / len(test_q):.0f} ms per query on this machine")
for name in ("minilm", "bge"):
    E, Q = np.load(f"cache/{name}_docs.npy"), np.load(f"cache/{name}_q.npy")
    for j, q in enumerate(test_q):
        runs[name][q] = ranking(E @ Q[j])

def rrf(lists, k=60, n=100):
    s = {}
    for lst in lists:
        for r, d in enumerate(lst, 1):
            s[d] = s.get(d, 0) + 1 / (k + r)
    return [d for d, _ in sorted(s.items(), key=lambda x: -x[1])[:n]]

runs["hybrid"] = {q: rrf([runs["bm25"][q], runs["bge"][q]]) for q in test_q}

def dcg(gs): return sum((2 ** g - 1) / math.log2(i + 1) for i, g in enumerate(gs, 1))
def ndcg(r, rel, k): 
    ideal = dcg(sorted(rel.values(), reverse=True)[:k]); return dcg([rel.get(d, 0) for d in r[:k]]) / ideal
def recall(r, rel, k): return sum(d in rel for d in r[:k]) / len(rel)
def mrr(r, rel, k): return next((1 / i for i, d in enumerate(r[:k], 1) if d in rel), 0.0)
def hit(r, rel, k): return float(any(d in rel for d in r[:k]))

print(f"\n{'system':<8} {'hit@5':>6} {'R@10':>6} {'R@50':>6} {'R@100':>6} {'MRR@10':>7} {'nDCG@10':>8}")
for name, run in runs.items():
    f = lambda fn, k: np.mean([fn(run[q], qrels[q], k) for q in test_q])
    print(f"{name:<8} {f(hit,5):6.3f} {f(recall,10):6.3f} {f(recall,50):6.3f} {f(recall,100):6.3f} {f(mrr,10):7.3f} {f(ndcg,10):8.3f}")

# cross-check against trec_eval (pytrec_eval): my numbers must match
ev = pytrec_eval.RelevanceEvaluator(qrels, {"ndcg_cut_10", "recall_10", "recall_100"})
for name in ("bm25", "bge"):
    res = ev.evaluate({q: {d: float(100 - i) for i, d in enumerate(runs[name][q])} for q in test_q})
    mine = np.mean([ndcg(runs[name][q], qrels[q], 10) for q in test_q]); ref = np.mean([res[q]["ndcg_cut_10"] for q in test_q])
    print(f"cross-check {name}: mine {mine:.6f}  pytrec_eval {ref:.6f}  recall@100 mine {np.mean([recall(runs[name][q], qrels[q], 100) for q in test_q]):.6f} ref {np.mean([res[q]['recall_100'] for q in test_q]):.6f}")

# how sure are we?  bootstrap over queries
rng = np.random.default_rng(0)
per = {n: np.array([ndcg(runs[n][q], qrels[q], 10) for q in test_q]) for n in runs}
def ci(x): 
    b = [x[rng.integers(0, len(x), len(x))].mean() for _ in range(2000)]; return np.percentile(b, [2.5, 97.5])
print("\nnDCG@10, 95% bootstrap interval over the 300 queries (2,000 resamples, seed 0)")
for n in runs: 
    lo, hi = ci(per[n]); print(f"  {n:<7} {per[n].mean():.3f}  [{lo:.3f}, {hi:.3f}]")
for a, b in (("hybrid", "bge"), ("bge", "minilm"), ("hybrid", "bm25")):
    d = per[a] - per[b]; lo, hi = ci(d); print(f"  paired difference {a} - {b}: {d.mean():+.3f}  [{lo:+.3f}, {hi:+.3f}]  better on {int((d>0).sum())} queries, worse on {int((d<0).sum())}")

# slices that exist in real traffic: queries that contain a digit, and long queries
digit = [q for q in test_q if re.search(r"\d", qtext[q])]; nodigit = [q for q in test_q if q not in set(digit)]
long_q = [q for q in test_q if len(tok(qtext[q])) >= 20]; short_q = [q for q in test_q if len(tok(qtext[q])) < 20]
print(f"\nnDCG@10 by slice")
print(f"{'slice':<22} {'n':>4} " + " ".join(f"{n:>7}" for n in runs))
for label, qs in (("all", test_q), ("contains a digit", digit), ("no digit", nodigit), (">= 20 words", long_q), ("< 20 words", short_q)):
    print(f"{label:<22} {len(qs):>4} " + " ".join(f"{np.mean([ndcg(runs[n][q], qrels[q], 10) for q in qs]):7.3f}" for n in runs))

json.dump(runs, open("runs.json", "w"))          # saved so the next program can reuse the rankings

# how wide is the interval on a slice?  (bge, same bootstrap)
print("\nbge nDCG@10 on each slice with its 95% interval")
for label, qs in (("contains a digit", digit), ("no digit", nodigit), (">= 20 words", long_q)):
    x = np.array([ndcg(runs["bge"][q], qrels[q], 10) for q in qs]); lo, hi = ci(x)
    print(f"  {label:<18} n={len(qs):>3}  {x.mean():.3f}  [{lo:.3f}, {hi:.3f}]  width {hi - lo:.3f}")
```

**Output:**

```text
5183 documents, 300 test queries, 339 relevant pairs (1.13 per query), grades used: [1]
BM25: 27 ms per query on this machine

system    hit@5   R@10   R@50  R@100  MRR@10  nDCG@10
bm25      0.757  0.774  0.866  0.873   0.619    0.652
minilm    0.757  0.788  0.889  0.925   0.607    0.648
bge       0.783  0.830  0.928  0.943   0.673    0.706
hybrid    0.787  0.817  0.947  0.965   0.677    0.707
cross-check bm25: mine 0.651893  pytrec_eval 0.651893  recall@100 mine 0.873056 ref 0.873056
cross-check bge: mine 0.705676  pytrec_eval 0.705676  recall@100 mine 0.943333 ref 0.943333

nDCG@10, 95% bootstrap interval over the 300 queries (2,000 resamples, seed 0)
  bm25    0.652  [0.605, 0.699]
  minilm  0.648  [0.603, 0.691]
  bge     0.706  [0.661, 0.750]
  hybrid  0.707  [0.664, 0.749]
  paired difference hybrid - bge: +0.001  [-0.029, +0.030]  better on 55 queries, worse on 57
  paired difference bge - minilm: +0.057  [+0.030, +0.084]  better on 74 queries, worse on 38
  paired difference hybrid - bm25: +0.055  [+0.031, +0.078]  better on 71 queries, worse on 28

nDCG@10 by slice
slice                     n    bm25  minilm     bge  hybrid
all                     300   0.652   0.648   0.706   0.707
contains a digit        114   0.678   0.674   0.725   0.715
no digit                186   0.636   0.632   0.694   0.701
>= 20 words              45   0.655   0.714   0.755   0.737
< 20 words              255   0.651   0.637   0.697   0.701

bge nDCG@10 on each slice with its 95% interval
  contains a digit   n=114  0.725  [0.652, 0.793]  width 0.141
  no digit           n=186  0.694  [0.639, 0.746]  width 0.107
  >= 20 words        n= 45  0.755  [0.648, 0.847]  width 0.200
```

Read the table first. BM25 and MiniLM are indistinguishable on nDCG@10 (0.652 against 0.648) and on hit rate@5 (both 0.757), but they fail on different queries, which is what fusion exploits: recall@100 is 0.873 for BM25 and 0.925 for MiniLM. BGE is better than both (nDCG@10 0.706, MRR@10 0.673), and the BM25 plus BGE fusion has the highest recall at depth (0.947 at 50, 0.965 at 100) with an nDCG@10 of 0.707, the same as BGE alone. BM25 took 27 ms per query for 5,183 documents on this machine; that is a cost of scoring every document and is why real systems use an inverted index.

The two cross-check lines are the evidence that the metric code is right: `trec_eval`'s nDCG@10 and recall@100 match mine to six decimals. Because every grade is 1, the three DCG conventions of Section 3 agree here; on graded data they would not.

### Step 4: is the difference real?

The interval lines answer a question the table cannot. Each system's nDCG@10 has a 95% interval of about plus or minus 0.045 (for example BGE 0.706, interval 0.661 to 0.750), computed by resampling the 300 queries 2,000 times. The intervals of BM25 (0.605 to 0.699) and BGE overlap, so comparing them on their own would be misleading; the **paired** difference is the right test, because both systems answer the same queries. It reads:

- Hybrid minus BM25: +0.055, interval +0.031 to +0.078. The interval excludes 0, and hybrid was better on 71 queries and worse on 28. Real.
- BGE minus MiniLM: +0.057, interval +0.030 to +0.084; better on 74, worse on 38. Real.
- Hybrid minus BGE: +0.001, interval -0.029 to +0.030; better on 55 queries and worse on 57. No evidence of any difference, although fusion's recall at 50 is 0.947 against 0.928. The reason to keep fusion is the recall ceiling, which this nDCG number does not show.

With 300 queries the smallest difference this test can detect is about 0.03 here. A change that moves the mean by 0.01 cannot be separated from noise with this set, however carefully you code it.

### Step 5: slices, and why they are noisy

The slice table splits the same 300 queries by whether the claim contains a digit (114 do) and by length. The tempting story is "lexical search wins on queries with numbers". The data does not say that: BM25 scores 0.678 on queries with a digit and 0.636 without, but BGE scores 0.725 and 0.694, so every system finds the digit queries easier, and the fusion is *not* ahead of BGE on them (0.715 against 0.725). The last block shows why not to over-read it: the 95% interval of BGE on the digit slice is 0.652 to 0.793, a width of 0.141, and on the 45 long queries it is 0.648 to 0.847, a width of 0.200. A slice of 45 queries cannot show a difference of 0.04. For a slice gate you need either enough queries per slice to make the interval narrow (hundreds) or a rule that is explicit about the noise (block only when the paired interval excludes zero).

### Step 6: where is the ceiling, and what does a benchmark made from the documents do?

Two further checks on the same runs. First, rerank the top 50 of the hybrid run with the cross-encoder `ms-marco-MiniLM-L6-v2` and compare with an **oracle** that sorts the same 50 candidates by the true judgements; the oracle is the best any reranker could do with those candidates. Second, build the circular benchmark that the golden rule warns against: take the first sentence of each query's relevant abstract and use it as the query.

```python
# Two checks on the same SciFact runs: (1) where is the ceiling, retrieval or ranking?  (2) what does a circular benchmark do?
import glob, json, math, os, re, time
import numpy as np
from sentence_transformers import CrossEncoder

root = glob.glob(os.path.expanduser("~/.cache/huggingface/hub/datasets--mteb--scifact/snapshots/*/"))[0]
docs = {j["_id"]: j for j in map(json.loads, open(root + "corpus.jsonl", encoding="utf8"))}
qtext = {j["_id"]: j["text"] for j in map(json.loads, open(root + "queries.jsonl", encoding="utf8"))}
qrels = {}
for line in open(root + "qrels/test.tsv", encoding="utf8").read().splitlines()[1:]:
    q, d, s = line.split("\t"); qrels.setdefault(q, {})[d] = int(s)
runs = json.load(open("runs.json")); test_q = list(qrels)

def dcg(gs): return sum((2 ** g - 1) / math.log2(i + 1) for i, g in enumerate(gs, 1))
def ndcg(r, rel, k): return dcg([rel.get(d, 0) for d in r[:k]]) / dcg(sorted(rel.values(), reverse=True)[:k])
def recall(r, rel, k): return sum(d in rel for d in r[:k]) / len(rel)

# (1) rerank the top 50 of the hybrid run with a cross-encoder, and compare with an oracle that orders the same 50 perfectly
ce = CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2", device="cpu")
t = time.time(); reranked = {}
for q in test_q:
    cand = runs["hybrid"][q][:50]
    s = ce.predict([(qtext[q], docs[d]["title"] + ". " + docs[d]["text"]) for d in cand], batch_size=50, show_progress_bar=False)
    reranked[q] = [cand[i] for i in np.argsort(-s)]
print(f"cross-encoder over 300 x 50 pairs: {time.time() - t:.0f} s on this machine")
oracle = {q: sorted(runs["hybrid"][q][:50], key=lambda d: -qrels[q].get(d, 0)) for q in test_q}
rows = {"hybrid top-50 as retrieved": runs["hybrid"], "hybrid top-50 reranked": reranked, "oracle order of the same 50": oracle}
print(f"\n{'ranking':<30} {'nDCG@10':>8} {'R@10':>6} {'R@50':>6}")
for name, run in rows.items():
    print(f"{name:<30} {np.mean([ndcg(run[q], qrels[q], 10) for q in test_q]):8.3f} {np.mean([recall(run[q], qrels[q], 10) for q in test_q]):6.3f} {np.mean([recall(run[q][:50], qrels[q], 50) for q in test_q]):6.3f}")
miss = [q for q in test_q if recall(runs["hybrid"][q], qrels[q], 50) == 0]
print(f"queries whose relevant abstracts are all outside the top 50: {len(miss)} of {len(test_q)} (no reranker can fix these)")

# (2) a circular benchmark: the "query" is the first sentence of the relevant abstract itself
from rank_bm25 import BM25Okapi
ids = json.load(open("cache/ids.json"))["doc_ids"]
tok = lambda s: re.findall(r"\w+", s.lower())
bm25 = BM25Okapi([tok(docs[i]["title"] + " " + docs[i]["text"]) for i in ids])
leak_hits = real_hits = 0; n = 0
for q in test_q:
    gold = next(iter(qrels[q]))
    first = re.split(r"(?<=[.!?])\s", docs[gold]["text"].strip())[0]
    top5 = [ids[i] for i in np.argsort(-bm25.get_scores(tok(first)))[:5]]
    leak_hits += gold in top5; real_hits += any(d in qrels[q] for d in runs["bm25"][q][:5]); n += 1
print(f"\nBM25 hit@5 with the real claims:                      {real_hits / n:.3f}")
print(f"BM25 hit@5 with 'first sentence of the answer doc':   {leak_hits / n:.3f}")
```

**Output:**

```text
cross-encoder over 300 x 50 pairs: 1320 s on this machine

ranking                         nDCG@10   R@10   R@50
hybrid top-50 as retrieved        0.707  0.817  0.947
hybrid top-50 reranked            0.692  0.822  0.947
oracle order of the same 50       0.948  0.947  0.947
queries whose relevant abstracts are all outside the top 50: 15 of 300 (no reranker can fix these)

BM25 hit@5 with the real claims:                      0.757
BM25 hit@5 with 'first sentence of the answer doc':   1.000
```

**The ceiling.** Reranking the hybrid run's top 50 with the cross-encoder took 1,320 seconds for 15,000 query-passage pairs on this machine (CPU, with other jobs running at the same time, so treat it as an upper bound; this is why the reranker only sees a short list). The three rows of the table are the answer to "where is the headroom?":

- As retrieved, the hybrid top 50 scores nDCG@10 of 0.707 and recall@50 of 0.947.
- An oracle that orders the same 50 candidates perfectly scores 0.948. So the candidates contain almost everything (0.947 is the share of relevant abstracts present in them), and the distance between 0.707 and 0.948, about 0.24, is **ordering** headroom that a good Stage 2 could in principle collect.
- 15 of the 300 queries (5%) have no relevant abstract in the top 50. No reranker can help those; only a better Stage 1 (another leg, a bigger model, query rewriting from Lesson 08) can.
- The off-the-shelf cross-encoder did **not** collect the headroom here: reranked nDCG@10 is 0.692 against 0.707 before, with recall@10 about the same (0.822 against 0.817). The model was trained on web-search passages (MS MARCO, per its card) and these are scientific claims; a 0.015 change is inside the noise of Step 4 and is best read as "no gain on this data". The general point stands: a reranker is a model with its own training distribution and has to be measured on your queries before it is trusted, with the oracle row to tell you whether it is worth trying at all.

**The circular benchmark.** Using the first sentence of each query's relevant abstract as the "question" gives BM25 a hit rate@5 of 1.000, against 0.757 with the real claims. Every one of the 300 constructed questions is answered by the first document, because its words are the document's words. A team that tuned on such a set would see a perfect score before it changed anything and would have no signal left to tune with; a system change that hurt real queries would not show. This is the cheapest version of the trick (no language model, no paraphrase); a model-written question that stays close to the passage's wording behaves the same way to a degree that depends on the prompt, and you can measure it the same way: compare the score on the generated set with the score on a few dozen real queries.

---

## 6. Going Deeper: What Published Evaluations Do and Where They Mislead

**BEIR.** The benchmark behind the SciFact copy is described by Thakur et al. (2021): 18 public datasets across several retrieval tasks, ten systems (lexical, sparse, dense, late interaction and reranking), and the headline that BM25 is a robust baseline, that reranking and late interaction have the best zero-shot average at a high compute cost, and that dense and sparse models are cheaper but often generalise worse. The lesson of the benchmark is the reason to build your own: the ranking of systems changes with the dataset, so a model's score on a public leaderboard is not your score.

**Incomplete judgements.** Annotators cannot read a whole corpus. Judgements are made on documents that some systems returned (pooling), and everything else counts as not relevant. SciFact has 1.13 relevant abstracts per query; a retriever that returns a second abstract which also supports the claim is scored as if it had returned junk. This biases comparisons against systems unlike the ones that built the pool. Practical consequence: when two systems differ, read the disagreements by hand (Lab step 4) before you trust the difference, and treat absolute scores as a ruler for comparison and nothing more.

**Choosing k for RAG.** The metric that matches the prompt is the one at the number of passages you pass to the generator. If the prompt holds 5 passages, recall@5 is the ceiling on what the generator can use, and precision@5 is the share of the prompt that is evidence. nDCG@10 is a ranking-quality number and a good one for comparing retrievers; it does not tell you whether your 5 passages contain the answer.

**How many queries?** The interval in Step 4 comes from 300 queries and has a half-width of about 0.045 on a mean of 0.70. Because the standard error shrinks with the square root of the number of queries, halving the interval needs four times as many queries. 100 queries give a half-width of about 0.08, enough to see a large change and not a small one. Paired comparisons are tighter than the single-system intervals (Step 4: plus or minus 0.03 for a pair), which is why you compare two systems on the same queries.

**Where queries come from.** Real logs, support tickets and user interviews give the right distribution and need anonymising and labelling. Language models can write candidate questions, but a question generated from a passage by a model that sees the passage inherits the passage's wording (Step 6 measures the effect with the cheapest version of the trick). A better synthetic protocol is to generate from the passage, rewrite the question without copying its terms, and check that a human can still answer it from that passage alone; even then, call the set what it is.

**Beyond one relevant document.** Multi-hop questions need two or more documents together. Recall@k counts them separately; the quantity you want is the share of queries for which *all* needed documents are in the top $k$ (Lesson 15 measures it on a multi-hop benchmark).

**What retrieval metrics cannot say.** A high recall@5 does not guarantee a good answer: the passages may be in the wrong order, truncated by the prompt budget, contradictory or ignored by the model. Lesson 13 scores the generation. Retrieval metrics are necessary and not sufficient.

---

## 7. Hands-On Lab: Score, Compare, Slice

**Goal.** By the end you will have scored a ranking by hand, found a metric that cannot tell two rankings apart, checked a table against `trec_eval`, put an interval on a difference, and read the disagreements between two retrievers.

**Setup.** Step 1 is standard-library Python (Run button). Steps 2 to 4 need the SciFact files and the cached embeddings of Section 5 in a virtual environment.

### Step 1: grades matter

Run the program of Section 4. Then change run B to `["d1", "d9", "d7", "d4", "d2"]` (the grade-1 document ahead of the grade-2 one) and, before running, **predict** nDCG@3 under the exponential convention.

### Change one thing and predict

With B as `d1, d9, d7, d4, d2`, what are B's recall@3 and nDCG@3?

<details>
<summary>Answer</summary>

The top 3 is `d1` (grade 3), `d9` (0), `d7` (grade 1): two relevant documents, so recall@3 is still 0.667 and precision@3 0.667. DCG@3 = 7/1 + 0 + 1/2 = 7.5, and the ideal is 9.393, so nDCG@3 = 7.5 / 9.393 = 0.798, between A (0.692) and the original B (0.905). Recall does not change because `d4` is in the top 5 and not the top 3 in both versions, and only a rank-aware, grade-aware metric registers that the weaker document was shown at rank 3 instead of the stronger one.
</details>

### Step 2: check your numbers against trec_eval

Take the cross-check of Step 3 and add `ndcg_cut_10` for the MiniLM run. Report the largest absolute difference between your nDCG@10 and `pytrec_eval`'s over all 300 queries (not just the mean).

### Step 3: the interval

Re-run the bootstrap with 200 resamples instead of 2,000 and with seeds 0, 1 and 2. How much does the interval of the hybrid minus BM25 difference move? Then subsample 100 queries and report whether the interval still excludes zero.

### Step 4: read the disagreements

Print the 10 queries on which BGE has nDCG@10 of 1.0 and BM25 has 0.0, and the 10 for the opposite. Read the claim and the first sentence of the relevant abstract in each. Write one sentence on what kind of claim each system loses.

### Stretch

Add a fifth system: BM25 over only the title field. Does it beat BM25 over title plus abstract on recall@100? Is the difference larger than the paired interval? No solution is given.

### What you should have noticed

Binary labels make hit rate, MAP and nDCG nearly the same number, grades are what separate them. A table of means says little until each cell has an interval, and a difference of 0.01 to 0.02 is inside the noise of 300 queries. A cross-check against an independent implementation costs five lines and removes a whole class of silent errors.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The new embedding model wins on the benchmark and users complain about product codes.</b></summary>

**Situation.** Overall nDCG@10 rose from 0.68 to 0.70. Support reports that searches for part numbers and error codes get worse.

**Question.** What do you check?

**Answer.** Whether the evaluation set contains such queries at all, and how many. If it has 12 of 300, the slice is too small to show anything (Step 5: a slice of 45 had an interval 0.2 wide). Pull real queries of that kind from the logs, label them, build a slice of at least a few hundred or accept a wide interval and use a per-query diff, and compare the two systems per query. A pass: the paired interval on the slice excludes any drop larger than your tolerance. A fail: the point estimate is lower and the interval does not exclude it; ship nothing until the lexical component (Lesson 06) is back in the fusion.
</details>

<details>
<summary><b>Checkpoint 2: Recall@5 is high and answers are still wrong.</b></summary>

**Situation.** The retriever scores recall@5 of 0.90 on your set, and reviewers find that a quarter of the answers are wrong.

**Question.** Which numbers do you look at next?

**Answer.** First, whether the relevant passage is actually in the prompt (context assembly may have dropped or truncated it: Lesson 10). Second, the precision@5 and the position of the relevant passage (a passage in the middle of a long prompt is used less). Third, the generation metrics of Lesson 13 on the cases where retrieval succeeded. A pass for the retriever is "the relevant passage is in the final prompt in at least 90% of the cases where recall@5 says it was retrieved"; if it is lower, the loss is between retrieval and prompt.
</details>

<details>
<summary><b>Checkpoint 3: The benchmark score is far above production.</b></summary>

**Situation.** Offline hit rate@5 is 0.95 and a sample of real queries, labelled by hand, gives 0.60.

**Question.** What are the likely causes and the first check?

**Answer.** The offline queries are easier than real ones, usually because they were written from the passages (Step 6), or because the corpus has no near-duplicates and no outdated versions. Compare a few dozen offline and real queries side by side for length, vocabulary overlap with the relevant document, and the share that have an answer in the corpus at all. Rebuild part of the set from logs, keep the old set as a smoke test and report the two numbers separately.
</details>

---

## Key takeaways

- **Why evaluate the retriever alone?** Because the generator can hide a bad retriever and be blamed for it; score ranked lists against judgements before any prompt work.
- **Which metric reads which mistake?** Hit rate and recall read membership, MRR reads the first hit, MAP reads all hits, and only nDCG reads grades; in the worked example five metrics tied two rankings that nDCG separated (0.692 against 0.905).
- **Is "nDCG" one formula?** No: the 2002 paper uses the grade as gain, trec_eval and scikit-learn use the grade with a $\log_2(i+1)$ discount, and many libraries use $2^g - 1$; the same run scored 0.691, 0.735 and 0.692 and run B beats run A by 0.07 under the first, 0.105 under the second and 0.213 under the third.
- **How do you know a difference is real?** Put a paired bootstrap interval on it: on SciFact hybrid beat BM25 by +0.055 (interval +0.031 to +0.078) and did not beat BGE (+0.001, interval -0.029 to +0.030).
- **Why do slices need their own gate?** The average hides a collapsing slice (constructed: +0.020 overall, -0.500 on one slice), and a real slice of 45 queries had an interval 0.2 wide, so size the slice before you trust it.
- **What is the recall ceiling?** The share of relevant documents that Stage 1 puts in the candidate list; a reranker cannot exceed it (on SciFact 5% of queries had no relevant abstract in the top 50, and an oracle order of those 50 would have reached nDCG@10 0.948 against 0.707 as retrieved).
- **Why not generate the test queries from the documents?** The wording leaks: BM25 scored a hit rate@5 of 1.000 on questions made from the first sentence of the answer document and 0.757 on the real claims.
- **What do judgements leave out?** Unjudged documents count as not relevant, so absolute scores are a ruler for comparison and not a promise about users.

## Glossary: terms in one line

- **qrels**: the judgements file, one line per query, document and grade.
- **run**: the ranked list of documents a system returned for each query.
- **hit rate@k**: the share of queries with at least one relevant document in the top k.
- **recall@k**: the share of a query's relevant documents found in the top k.
- **MRR**: the mean over queries of 1 divided by the rank of the first relevant document.
- **nDCG@k**: discounted cumulative gain of the top k divided by the best possible value, so 1.0 is a perfect ordering.
- **paired bootstrap**: resampling queries with replacement to get an interval on the difference between two systems scored on the same queries.
- **hard negative**: a document that looks relevant and is not (an outdated version, a similar product).
- **oracle ranking**: the best possible order of a given candidate list, used to measure the headroom of a reranker.

---

## Further Reading & Sources

All of these were opened for this lesson.

- [BEIR: A Heterogeneous Benchmark for Zero-shot Evaluation of Information Retrieval Models (Thakur et al., 2021)](https://arxiv.org/abs/2104.08663) - the abstract page: 18 datasets, ten systems, BM25 as a robust baseline.
- [Cumulated Gain-based Evaluation of IR Techniques (Järvelin and Kekäläinen, ACM TOIS 20(4), 2002)](https://doi.org/10.1145/582415.582418) - the definition of DCG (equation 2: grade as gain, log discount from rank b); read from the authors' PDF copy.
- [SciFact copy used here: mteb/scifact on Hugging Face](https://huggingface.co/datasets/mteb/scifact) - corpus, queries and qrels files (the card lists the license as unknown; Lesson 06 quotes the BEIR paper's CC BY-NC 2.0, so nothing from the data is copied here).
- [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2), [BAAI/bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5) and [cross-encoder/ms-marco-MiniLM-L6-v2](https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2) - the models of Section 5.
- [Lesson 07: Hybrid search](../07-hybrid-search/README.md) and [Lesson 09: Reranking with cross-encoders](../09-reranking-with-cross-encoders/README.md) - the two stages measured here.

---

## Next

Continue to **[13-evaluating-generation-quality](../13-evaluating-generation-quality/README.md)** to score the answer the generator writes from the passages you just measured.
