# Reranking with Cross-Encoders

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Reranking:**
> **A reranker is a second, slower reader that you point at a short list. Give it the candidates that the cheap legs already found (their recall is the ceiling), measure how much it moves the top of the list for the extra time it costs, and keep a way to answer without it when it is slow or unsure.** In the runs below one small cross-encoder moved nDCG@10 on SciFact from 0.684 (the hybrid list of Lesson 07) to at most 0.690, a change smaller than the noise of 300 claims, while it lifted a weaker first stage clearly; the same runs show what the step cost, what happens when the model cannot see the whole passage, and that its score is not a probability.

---

After this lesson you can say what a cross-encoder reads that a bi-encoder does not, rerank the top N of a first-stage list and choose N from a measured table, say what a rerank costs per candidate and what a long passage does to it, use the raw score as a gate that refuses questions the corpus cannot answer (and see where that gate fails), and put a deadline around the step so that a slow reranker costs quality instead of availability. The retrieval data are BEIR **SciFact** (the 5,183 abstracts and 300 test claims of Lessons 06 to 08), the constructed Brindle Cloud documents of Lesson 01, and a few constructed sentence pairs. Every number was produced on this machine on 2026-12-26. The reranker is `cross-encoder/ms-marco-MiniLM-L6-v2`, a small model with about 22.7 million parameters, so every result is a result about a small reranker on a CPU.

---

## 1. The question this lesson answers

Lesson 07 ended with a list of 100 candidates per claim in which the right abstract was present for 95.5 percent of the claims (recall@100 of 0.955) but at the top for far fewer. A first stage that has to search millions of passages in milliseconds can only afford to look at each passage **without the question in front of it**: BM25 counts words, and a bi-encoder turns each passage into one vector before any question exists. The question this lesson answers is what happens when a model finally reads the question and a candidate passage **together**, how much that is worth, and what it costs, which is the part that decides whether you can ship it.

The sections answer in order: what the two kinds of model look like and why the second one is slow (Section 2), what a constructed example shows and does not show (Sections 3 and 4), what the numbers are on a real benchmark (Section 5: reranking depth, who wins and loses, cost and truncation, a score gate and a deadline), what the papers say (Section 6), and then exercises and checks.

---

## 2. Visual Mental Models: Two Stages and Two Kinds of Reader

### The two-stage funnel

```mermaid
flowchart TD
    Q["Question"] --> L["Stage 1: BM25 and embeddings, fused (Lesson 07)"]
    L -- "top 100 candidates, recall is fixed here" --> R["Stage 2: cross-encoder reads question and each candidate"]
    R -- "top 5 to 10" --> P["Prompt (Lesson 10)"]
```

Stage 1 decides which passages can be found at all: whatever it leaves out, Stage 2 cannot bring back. Stage 2 decides the order of the few it was given. The two have different jobs and are measured differently: recall at the depth you rerank for Stage 1, nDCG@10 for Stage 2.

### What each model reads

```mermaid
flowchart TD
    A["Bi-encoder: passage alone"] --> V["One vector per passage, stored in advance"]
    B["Bi-encoder: question alone"] --> W["One vector per question"]
    V --> S["Score: dot product of two vectors"]
    W --> S
```

```mermaid
flowchart TD
    C["Cross-encoder input: question and passage in one sequence"] --> T["One forward pass, attention across both"]
    T --> U["One number: how well the passage answers the question"]
```

The first picture is why a bi-encoder is cheap: the passage side was computed when the index was built, so a query costs one encoding plus a search. The second is why a cross-encoder is expensive: nothing can be computed in advance, because the input is the *pair*. Scoring 100 candidates is 100 forward passes over question-plus-passage sequences, and the cost grows with the number of candidates and with the length of each passage.

### Score, gate and deadline

```mermaid
flowchart TD
    A["Candidates from Stage 1"] --> B{"Deadline left?"}
    B -- "no" --> F["Return the Stage 1 order"]
    B -- "yes" --> C["Cross-encoder scores"]
    C --> D{"Best score above the gate?"}
    D -- "no" --> E["Say the corpus does not answer it"]
    D -- "yes" --> G["Sorted list to the prompt"]
```

Two decisions sit around the model. The deadline protects the user from a slow reranker. The gate protects the user from a confident answer built on passages that do not answer the question. Section 5 measures both and finds that the second is much weaker than it looks.

---

## 3. Worked Example: Three Questions and Three Candidate Sets

> [!NOTE]
> **A constructed scenario, not a real incident.** The questions and passages are made up for this lesson. The scores are real: Program 1 computes them with the bi-encoder `all-MiniLM-L6-v2` and the cross-encoder `ms-marco-MiniLM-L6-v2`.

**Setup.** Each question comes with three candidate passages. One answers it. One is a near copy that differs in the one detail that matters. The third is unrelated. For every pair the program prints the bi-encoder cosine and the cross-encoder score, and the rank each gives.

**Question 1: "Does the billing service call the auth service?"** The candidates are "The billing service calls the auth service to check tokens", "The auth service calls the billing service to report new accounts" (the direction is reversed), and "The billing service sends invoices by email". The cosines are 0.834, 0.794 and 0.588. The cross-encoder scores are 9.66, 9.63 and -3.98. Both models put the unrelated passage last by a wide margin and the answering passage first, but the cross-encoder's two top scores differ by 0.03, which is nothing: it did not read the direction. The bi-encoder's cosines (0.834 against 0.794) are also close, and also in the right order.

**Question 2: "Is the early cancellation fee waived for a customer who spent 60,000?"** The candidates are "The early cancellation fee is waived unless total spend exceeds 50,000" (so, for 60,000, not waived), "The early cancellation fee is waived when total spend exceeds 50,000" (so waived, the answering passage) and an unrelated one about the refund window. The bi-encoder ranks the "unless" passage first (0.862 against 0.827), the wrong way round. The cross-encoder ranks the "when" passage first (7.96 against 7.88), the right way, by a margin of 0.08 that I would not trust.

**Question 3: "How many requests per minute does the Pro plan allow?"** The candidates are the current limit (600), an outdated one ("was limited to 300 requests per minute before 2026-01-15") and an error-code passage. The cross-encoder gives 10.88 and 9.71, the bi-encoder 0.940 and 0.835, and both get the order right, with a gap that is large compared with the first two questions.

**What this shows, and the fix.** A cross-encoder's advantage is that it sees the question while it reads the passage. On these three sets that advantage is **not** a reading of logic. For a reversed direction (Question 1) and a negated condition (Question 2) the small model's top two scores are almost equal: it recognised that both passages are about the billing service and the auth service, or about the fee and the spend, and could not tell which one answers. Where the two passages differ by *which entity or number is mentioned* (Question 3), it separated them clearly. Do not expect a 22-million-parameter reranker to repair a retrieval error that is a matter of direction or negation. The checks that catch this are the ones this lesson builds toward: look at the score **gap** between rank 1 and rank 2, not only the order, and measure on questions that look like yours. The old version of this lesson claimed that cross-encoders resolve such cases; a model of this size does not do so reliably in the three tests I ran.

---

## 4. Runnable Python Example: A Bi-Encoder and a Cross-Encoder on the Same Pairs

Program 1 loads both models and prints, for every constructed question, the cosine and the cross-encoder score with their ranks. The output follows. Below it, the whole of the "rerank" function the rest of the lesson uses is four lines: score each pair, sort by score, keep the unscored tail in its old order.

```python
"""A bi-encoder and a cross-encoder score the same constructed (query, passage) pairs."""
import numpy as np
from sentence_transformers import SentenceTransformer, CrossEncoder

bi = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
ce = CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2", device="cpu")

cases = [
    ("Does the billing service call the auth service?", [
        "The billing service calls the auth service to check tokens.",
        "The auth service calls the billing service to report new accounts.",
        "The billing service sends invoices by email.",
    ], 0),
    ("Is the early cancellation fee waived for a customer who spent 60,000?", [
        "The early cancellation fee is waived unless total spend exceeds 50,000.",
        "The early cancellation fee is waived when total spend exceeds 50,000.",
        "The refund window is 14 days from the first payment.",
    ], 1),
    ("How many requests per minute does the Pro plan allow?", [
        "The Pro plan allows 600 requests per minute.",
        "The Pro plan was limited to 300 requests per minute before 2026-01-15.",
        "Error ERR_4092 means the rate limit was exceeded.",
    ], 0),
]
for q, passages, gold in cases:
    qv = bi.encode(q, normalize_embeddings=True)
    pv = bi.encode(passages, normalize_embeddings=True)
    cos = pv @ qv
    logit = ce.predict([(q, p) for p in passages], show_progress_bar=False)
    print("QUERY:", q)
    for i, p in enumerate(passages):
        mark = "  <- answers the query" if i == gold else ""
        print(f"  cosine {cos[i]:5.3f}  rank {int((cos > cos[i]).sum()) + 1}   cross-encoder {logit[i]:7.2f}  rank {int((logit > logit[i]).sum()) + 1}   {p}{mark}")
    print()
```

**Output:**

```text
QUERY: Does the billing service call the auth service?
  cosine 0.834  rank 1   cross-encoder    9.66  rank 1   The billing service calls the auth service to check tokens.  <- answers the query
  cosine 0.794  rank 2   cross-encoder    9.63  rank 2   The auth service calls the billing service to report new accounts.
  cosine 0.588  rank 3   cross-encoder   -3.98  rank 3   The billing service sends invoices by email.

QUERY: Is the early cancellation fee waived for a customer who spent 60,000?
  cosine 0.862  rank 1   cross-encoder    7.88  rank 2   The early cancellation fee is waived unless total spend exceeds 50,000.
  cosine 0.827  rank 2   cross-encoder    7.96  rank 1   The early cancellation fee is waived when total spend exceeds 50,000.  <- answers the query
  cosine 0.405  rank 3   cross-encoder  -10.32  rank 3   The refund window is 14 days from the first payment.

QUERY: How many requests per minute does the Pro plan allow?
  cosine 0.940  rank 1   cross-encoder   10.88  rank 1   The Pro plan allows 600 requests per minute.  <- answers the query
  cosine 0.835  rank 2   cross-encoder    9.71  rank 2   The Pro plan was limited to 300 requests per minute before 2026-01-15.
  cosine 0.272  rank 3   cross-encoder  -11.42  rank 3   Error ERR_4092 means the rate limit was exceeded.
```

The rerank step as a function (this is what Programs 3 to 7 do, written out once):

```python
def rerank(ce, question, candidates, texts, n=50):
    """candidates: ids best first. The first n are re-sorted by cross-encoder score, the rest keep their place."""
    scores = ce.predict([(question, texts[c]) for c in candidates[:n]], batch_size=32)
    head = [c for _, c in sorted(zip(-scores, candidates[:n]))]
    return head + candidates[n:]
```

Two things in this code decide everything that follows. `candidates[:n]` is the depth: it fixes the cost and the part of the list that can change. And `batch_size` and the passage length decide how the time is spent. The cross-encoder's raw output is an unbounded number (the model's documentation says the raw value can reasonably range between -10 and 10), not a probability; the output above shows scores from -11.42 to 10.88.

## 5. Practical CLI Workflows: Reranking on a Real Benchmark

These ran on this machine on 2026-12-26 with Python 3.13.14, `torch` 2.16.0 (CPU build), `transformers` 5.27.1, `sentence-transformers` 6.3.0 and `numpy` 2.5.5. The reranker is `cross-encoder/ms-marco-MiniLM-L6-v2` (22,713,601 parameters, one output per pair, 512 tokens by default) and the first stages are the BM25 and `all-MiniLM-L6-v2` legs of Lessons 06 and 07 (their files `scifact.py`, `bm25.py`, `fusion.py`, `brindle.py` and `runs.pkl`, the saved top-100 lists, are used as they were). The machine was shared with other jobs, so milliseconds are for this run only and ratios are what carry over. The programs need `torch`, `sentence-transformers` and the Lesson 06 files, so they are plain blocks.

### Step 1: score every candidate once

The expensive part is the cross-encoder, so Program 2 runs it once over the **union** of the BM25 top 100 and the MiniLM top 100 of every test claim (about 172 abstracts per claim, 51,686 pairs in all) and saves the scores. Every later table reads the saved scores, so reranking the BM25 list, the embedding list or the fused list differs only in which candidates are looked up. The run stopped once when the machine ran out of memory (the retry and the smaller batch of 16 in the listing are the fix) and resumed from the saved scores; the last line it printed was `done 300 claims 51686 pairs 2038 s` for the resumed part. Taking more than half an hour on this CPU is the first fact about reranking in this lesson: **scoring a few hundred thousand pairs is a job, not a query**.

```python
"""Score every (claim, abstract) pair in the union of the BM25 and MiniLM top 100 with a cross-encoder, and save the scores."""
import os, pickle, time
from sentence_transformers import CrossEncoder
from scifact import load

corpus, queries, qrels = load()
runs = pickle.load(open("runs.pkl", "rb"))["test"]
ce = CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2", device="cpu")   # max_length 512 by default
path = "scores.pkl"
scores = pickle.load(open(path, "rb")) if os.path.exists(path) else {}
t0, pairs_done = time.time(), 0
for i, (q, (lex, dense, text, rel)) in enumerate(runs.items()):
    if q in scores: continue
    docs = list(dict.fromkeys([d for d, _ in lex] + [d for d, _ in dense]))
    for attempt in range(20):                      # the machine is shared and memory runs out now and then: wait and retry
        try:
            s = ce.predict([(text, corpus[d]) for d in docs], batch_size=16, show_progress_bar=False); break
        except RuntimeError as e:
            print("retry after:", str(e)[:60], flush=True); time.sleep(20)
    scores[q] = dict(zip(docs, map(float, s))); pairs_done += len(docs)
    if i % 10 == 9:
        pickle.dump(scores, open(path, "wb"))
        print(f"{len(scores)} claims, {pairs_done} pairs, {time.time() - t0:.0f} s", flush=True)
pickle.dump(scores, open(path, "wb"))
print("done", len(scores), "claims", sum(len(v) for v in scores.values()), "pairs", f"{time.time() - t0:.0f} s")
```

### Step 2: how deep, and on top of which first stage?

Program 3 reorders the first N candidates of three first stages by cross-encoder score and leaves ranks N+1 to 100 where they were. `none` is the first stage alone.

```python
"""Rerank the top N of three first stages with the cross-encoder, for N = 10, 20, 50, 100, on the 300 SciFact test claims."""
import pickle
from scifact import load, evaluate
from fusion import rrf, ranked

corpus, queries, qrels = load()
runs = pickle.load(open("runs.pkl", "rb"))["test"]
scores = pickle.load(open("scores.pkl", "rb"))
assert len(scores) == 300

def first_stage(name):
    out = {}
    for q, (lex, dense, text, rel) in runs.items():
        l, d = [x for x, _ in lex], [x for x, _ in dense]
        out[q] = l if name == "BM25" else d if name == "MiniLM" else ranked(rrf([l, d], 60), 100)
    return out

def rerank(order, q, n):
    head = sorted(order[q][:n], key=lambda d: -scores[q][d])
    return head + order[q][n:]

print(f"{'first stage':<12}{'rerank top N':>13}{'nDCG@10':>9}{'R@10':>7}{'R@100':>7}")
for name in ["BM25", "MiniLM", "hybrid RRF"]:
    order = first_stage(name.replace("hybrid RRF", "RRF"))
    r = evaluate(order, qrels, ks=(10, 100))
    print(f"{name:<12}{'none':>13}{r['ndcg@10']:>9.3f}{r['recall@10']:>7.3f}{r['recall@100']:>7.3f}")
    for n in (10, 20, 50, 100):
        r = evaluate({q: rerank(order, q, n) for q in qrels}, qrels, ks=(10, 100))
        print(f"{'':<12}{n:>13}{r['ndcg@10']:>9.3f}{r['recall@10']:>7.3f}{r['recall@100']:>7.3f}")
# the cross-encoder on its own, over the union of both legs' top 100
union = {q: sorted(scores[q], key=lambda d: -scores[q][d]) for q in qrels}
r = evaluate(union, qrels, ks=(10, 100))
print(f"{'union of legs':<12}{'all':>13}{r['ndcg@10']:>9.3f}{r['recall@10']:>7.3f}{r['recall@100']:>7.3f}   (about {sum(len(v) for v in scores.values()) / 300:.0f} abstracts per claim; recall@100 is over the sorted union)")
```

**Output:**

```text
first stage  rerank top N  nDCG@10   R@10  R@100
BM25                 none    0.660  0.788  0.886
                       10    0.671  0.788  0.886
                       20    0.682  0.801  0.886
                       50    0.678  0.796  0.886
                      100    0.673  0.786  0.886
MiniLM               none    0.648  0.788  0.925
                       10    0.682  0.788  0.925
                       20    0.689  0.812  0.925
                       50    0.688  0.809  0.925
                      100    0.687  0.809  0.925
hybrid RRF           none    0.684  0.809  0.955
                       10    0.685  0.809  0.955
                       20    0.690  0.816  0.955
                       50    0.689  0.816  0.955
                      100    0.685  0.806  0.955
union of legs          all    0.684  0.802  0.957   (about 172 abstracts per claim; recall@100 is over the sorted union)
```

Read the table by rows of the first stage. **The embedding list gains the most:** MiniLM goes from 0.648 to 0.689 at N = 20, and already to 0.682 at N = 10, where the same ten abstracts are only put in a better order (recall@10 stays at 0.788). **BM25 gains less:** 0.660 to 0.682 at N = 20, and 0.673 at N = 100. **The hybrid list gains almost nothing:** 0.684 to 0.690 at N = 20 and 0.685 at N = 100. Three things stand out. First, deeper is not better: for every first stage the best value is at N = 20 and the value at N = 100 is lower. Second, the cross-encoder alone, sorting the whole union of about 172 abstracts, scores 0.684, exactly what reciprocal rank fusion reached with no model. Third, recall@100 never changes, because reranking inside a pool cannot add to it; the ceiling is the first stage's, 0.955 for the hybrid list and 0.957 for the union.

The BEIR paper's `BM25 + CE` row reranks the top 100 BM25 hits with this same 6-layer MiniLM cross-encoder and reports 0.688 on SciFact; Program 3 gets 0.673 from the same setup, 0.015 lower, from a BM25 that scores 0.660 here and 0.665 there. I did not find the cause (the way the title and the text are joined into one string, the BM25 implementation and the truncation are candidates), so treat this lesson's absolute values as this lesson's.

### Step 3: who gains, who loses, and is it more than noise?

An average hides the claims that got worse. Program 4 counts, for every claim, whether nDCG@10 went up or down, splits the claims by which first-stage legs found a relevant abstract in their top 10 (the four groups of Lesson 06), and ends with a paired bootstrap over the 300 claims: resample the claims 2,000 times, and report the mean change with the range that holds 95 percent of the resampled means.

```python
"""Which claims does reranking help or hurt? Per claim and by the four groups of Lesson 06."""
import pickle
from scifact import load, ndcg_at
from fusion import rrf, ranked

corpus, queries, qrels = load()
runs = pickle.load(open("runs.pkl", "rb"))["test"]
scores = pickle.load(open("scores.pkl", "rb"))
hit = lambda order, rel: any(d in rel for d in order[:10])

for n in (20, 100):
    better = worse = same = 0
    groups = {"both find it": [0, 0, 0], "BM25 only": [0, 0, 0], "dense only": [0, 0, 0], "neither": [0, 0, 0]}
    for q, (lex, dense, text, rel) in runs.items():
        l, d = [x for x, _ in lex], [x for x, _ in dense]
        base = ranked(rrf([l, d], 60), 100)
        rr = sorted(base[:n], key=lambda x: -scores[q][x]) + base[n:]
        a, b = ndcg_at(base, rel), ndcg_at(rr, rel)
        better += b > a + 1e-9; worse += b < a - 1e-9; same += abs(a - b) <= 1e-9
        g = "both find it" if hit(l, rel) and hit(d, rel) else "BM25 only" if hit(l, rel) else "dense only" if hit(d, rel) else "neither"
        groups[g][0] += 1; groups[g][1] += hit(base, rel); groups[g][2] += hit(rr, rel)
    print(f"rerank the top {n} of the hybrid ranking: nDCG@10 better for {better} claims, worse for {worse}, unchanged for {same}")
    print(f"  {'group (by the two legs)':<26}{'claims':>7}{'hybrid has a hit in top 10':>28}{'after rerank':>14}")
    for g, (c, h0, h1) in groups.items():
        print(f"  {g:<26}{c:>7}{h0:>28}{h1:>14}")
    print()

# is the difference bigger than the noise of 300 claims? paired bootstrap over claims, hybrid vs hybrid + cross-encoder
import random
random.seed(0)
def diffs(first, n):
    out = []
    for q, (lex, dense, text, rel) in runs.items():
        l, d = [x for x, _ in lex], [x for x, _ in dense]
        base = {"hybrid": ranked(rrf([l, d], 60), 100), "BM25": l, "MiniLM": d}[first]
        rr = sorted(base[:n], key=lambda x: -scores[q][x]) + base[n:]
        out.append(ndcg_at(rr, rel) - ndcg_at(base, rel))
    return out
print("change in nDCG@10 from reranking (mean and 95 % bootstrap interval over the 300 claims, 2000 resamples)")
for first, n in (("hybrid", 20), ("hybrid", 100), ("BM25", 20), ("MiniLM", 20)):
    x = diffs(first, n)
    means = sorted(sum(random.choices(x, k=len(x))) / len(x) for _ in range(2000))
    print(f"  {first:<7} top {n:<4} mean {sum(x) / len(x):+.3f}   interval {means[50]:+.3f} to {means[1949]:+.3f}")
```

**Output:**

```text
rerank the top 20 of the hybrid ranking: nDCG@10 better for 56 claims, worse for 49, unchanged for 195
  group (by the two legs)    claims  hybrid has a hit in top 10  after rerank
  both find it                  217                         217           216
  BM25 only                      25                          19            17
  dense only                     23                           7            11
  neither                        35                           5             6

rerank the top 100 of the hybrid ranking: nDCG@10 better for 58 claims, worse for 57, unchanged for 185
  group (by the two legs)    claims  hybrid has a hit in top 10  after rerank
  both find it                  217                         217           211
  BM25 only                      25                          19            15
  dense only                     23                           7            13
  neither                        35                           5             7

change in nDCG@10 from reranking (mean and 95 % bootstrap interval over the 300 claims, 2000 resamples)
  hybrid  top 20   mean +0.007   interval -0.018 to +0.030
  hybrid  top 100  mean +0.002   interval -0.029 to +0.033
  BM25    top 20   mean +0.022   interval -0.004 to +0.049
  MiniLM  top 20   mean +0.041   interval +0.014 to +0.069
```

At N = 20, 56 claims got a better nDCG@10, 49 a worse one and 195 were unchanged: close to a coin flip with a small edge. The groups show where it moves. The 7 claims that only the embedding leg found in its top 10 rise to 11 hits after reranking, and the 5 that neither found rise to 6; but the 25 that only BM25 found fall from 19 to 17 hits and, at N = 100, from 19 to 15, and 6 of the 217 claims that both legs found lose their hit at N = 100. The bootstrap says which of these changes are bigger than the noise: the hybrid list's gain (+0.007 at N = 20, interval -0.018 to +0.030) and (+0.002 at N = 100, interval -0.029 to +0.033) are indistinguishable from zero, BM25's (+0.022, interval -0.004 to +0.049) just touches zero, and only the embedding leg's (+0.041, interval +0.014 to +0.069) is clearly positive. **On this benchmark, with this small model, reranking a hybrid list is not a measurable improvement and reranking an embedding-only list is.** That is a statement about a scientific-claim corpus and an MS MARCO-trained model; the same code on your questions can give a different answer, which is what the code is for.

### Step 4: what it costs, and what a long abstract does

Program 5 measures three things: how long the abstracts are in the cross-encoder's tokens, how long scoring the top N takes (mean of 5 claims), and what happens to quality when each pair is cut to its first L tokens, for the top 20 of the hybrid list on the first 100 test claims.

```python
"""What does a rerank cost, and what does truncation do? Timings are for this shared CPU; read the ratios, not the milliseconds."""
import pickle, time, statistics
import numpy as np
from sentence_transformers import CrossEncoder
from scifact import load, evaluate
from fusion import rrf, ranked

corpus, queries, qrels = load()
runs = pickle.load(open("runs.pkl", "rb"))["test"]
ce = CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2", device="cpu")
tok = ce.tokenizer

# 1. how long are the abstracts in tokens?
lens = np.array([len(x) for x in tok([corpus[d] for d in corpus], add_special_tokens=False)["input_ids"]])
print("abstract length in tokens (title + text), 5,183 abstracts")
print(f"  median {int(np.median(lens))}, 90th percentile {int(np.percentile(lens, 90))}, longest {lens.max()}")
for L in (64, 128, 256, 512):
    print(f"  longer than {L:>3} tokens: {int((lens > L).sum()):>5} ({100 * (lens > L).mean():.1f} %)")
print()

# 2. time to score the top N of the hybrid list, one claim, batch size 32
orders = {q: ranked(rrf([[x for x, _ in lex], [x for x, _ in dense]], 60), 100) for q, (lex, dense, text, rel) in runs.items()}
qs = list(runs)[:6]
ce.predict([(runs[qs[0]][2], corpus[orders[qs[0]][0]])], show_progress_bar=False)   # warm up
print("seconds to score the top N of the hybrid list for one claim (mean of 5 claims, batch size 32)")
for n in (10, 20, 50, 100):
    ts = []
    for q in qs[1:]:
        pairs = [(runs[q][2], corpus[d]) for d in orders[q][:n]]
        t = time.perf_counter(); ce.predict(pairs, batch_size=32, show_progress_bar=False); ts.append(time.perf_counter() - t)
    print(f"  N = {n:>3}: {statistics.mean(ts):6.2f} s   {1000 * statistics.mean(ts) / n:5.1f} ms per pair")
q = qs[1]
for bs in (1, 8, 32):
    pairs = [(runs[q][2], corpus[d]) for d in orders[q][:32]]
    t = time.perf_counter(); ce.predict(pairs, batch_size=bs, show_progress_bar=False); dt = time.perf_counter() - t
    print(f"  32 pairs at batch size {bs:>2}: {dt:5.2f} s")
print()

# 3. truncation: score only the first L tokens of each pair, top 20 of the hybrid list, first 100 claims
sub = list(runs)[:100]
sub_qrels = {q: qrels[q] for q in sub}
base = {q: orders[q] for q in sub}
r = evaluate(base, sub_qrels)
print("rerank the top 20 of the hybrid list, first 100 claims, when the pair is cut to L tokens")
print(f"  {'no rerank':<10} nDCG@10 {r['ndcg@10']:.3f}")
for L in (32, 64, 128, 256, 512):
    ce.max_length = L
    out = {}
    for q in sub:
        top = orders[q][:20]
        s = ce.predict([(runs[q][2], corpus[d]) for d in top], batch_size=32, show_progress_bar=False)
        out[q] = [d for _, d in sorted(zip(-s, top))] + orders[q][20:]
    r = evaluate(out, sub_qrels)
    print(f"  L = {L:<5}  nDCG@10 {r['ndcg@10']:.3f}")
```

**Output:**

```text
abstract length in tokens (title + text), 5,183 abstracts
  median 315, 90th percentile 501, longest 1938
  longer than  64 tokens:  5183 (100.0 %)
  longer than 128 tokens:  5071 (97.8 %)
  longer than 256 tokens:  3669 (70.8 %)
  longer than 512 tokens:   453 (8.7 %)

seconds to score the top N of the hybrid list for one claim (mean of 5 claims, batch size 32)
  N =  10:   0.61 s    61.2 ms per pair
  N =  20:   1.17 s    58.7 ms per pair
  N =  50:   2.57 s    51.4 ms per pair
  N = 100:   4.61 s    46.1 ms per pair
  32 pairs at batch size  1:  1.61 s
  32 pairs at batch size  8:  1.62 s
  32 pairs at batch size 32:  1.63 s

rerank the top 20 of the hybrid list, first 100 claims, when the pair is cut to L tokens
  no rerank  nDCG@10 0.769
  L = 32     nDCG@10 0.606
  L = 64     nDCG@10 0.669
  L = 128    nDCG@10 0.678
  L = 256    nDCG@10 0.723
  L = 512    nDCG@10 0.730
```

**Length.** The median abstract is 315 tokens, the 90th percentile 501 and the longest 1,938. 453 of the 5,183 abstracts (8.7 percent) are longer than the model's 512-token limit before a single token of the claim is added, so for those the end of the abstract is never read. (The warning `548 > 512` the program printed is the tokenizer counting an abstract without cutting it; the scoring cuts at 512.) For a corpus of chunks of a few hundred tokens the limit does not bite, which is one more reason to keep chunks smaller than the reranker's window.

**Time.** On this shared CPU the top 10, 20, 50 and 100 took 0.61, 1.17, 2.57 and 4.61 seconds, about 61 to 46 milliseconds per candidate, against about 10 ms for the BM25 leg and under 1 ms for the dense search of Lesson 07, Step 4. Cost grows almost in proportion to the depth (the per-candidate time falls a little as the fixed cost is shared). Batch size made no difference on this CPU: 32 pairs took 1.61, 1.62 and 1.63 seconds at batch sizes 1, 8 and 32. That is a result for a CPU, where there is no idle parallel hardware to fill; advice that batching matters comes from GPUs, which I did not test.

**Truncation.** On those 100 claims the hybrid list alone scores 0.769, and cutting each pair to L tokens before reranking its top 20 gives 0.606 (L = 32), 0.669 (64), 0.678 (128), 0.723 (256) and 0.730 (512). Quality rises with every doubling of what the model may read, and **the reranker is worse than the first stage at every L on this slice**: the first 100 claims are an easier set for the hybrid list than all 300 (0.769 against 0.684), and the cross-encoder's order is worse than the fused one there. That does not contradict Step 3 (it gave +0.007 on all 300 claims); it is the reason to measure on a sample as large as you can and not on the first few questions.

### Step 5: can the score refuse a question?

A cross-encoder gives every pair a number, and the best number for a question could be used as a gate: if even the best candidate scores low, say that the corpus does not answer, instead of passing weak passages to a generator. Program 6 tries this on the 16 Brindle questions of Lesson 01 (answerable), 8 constructed questions that are off topic (the capital of France, a password reset) and 8 constructed **near misses**: questions about the right topic whose answer is not in the fourteen documents (the Starter plan's rate limit, how many API keys an account can have). For each question the hybrid list's top 10 chunks are reranked and the best score is kept.

```python
"""Does the cross-encoder score tell an answerable question from one the corpus cannot answer? Constructed Brindle Cloud questions."""
import numpy as np
from sentence_transformers import SentenceTransformer, CrossEncoder
from bm25 import BM25
from brindle import DOCS, QA
from fusion import rrf, ranked

chunks = {f"{n}:{i}": line for n, t in DOCS.items() for i, line in enumerate(t.split("\n")[1:]) if line.strip()}
ids = list(chunks)
bi = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
E_ = bi.encode([chunks[i] for i in ids], normalize_embeddings=True)
bm = BM25(chunks)
ce = CrossEncoder("cross-encoder/ms-marco-MiniLM-L6-v2", device="cpu")

OUT = [  # constructed: nothing in the fourteen documents answers these
    "What is the price of the Pro plan per month?",
    "Does Brindle Cloud offer GPU instances?",
    "How do I reset my password?",
    "Who is the chief executive of Brindle Cloud?",
    "Which programming languages have official client libraries?",
    "What is the capital of France?",
    "Can I pay with cryptocurrency?",
    "How many employees work at Brindle Cloud?",
]

NEAR = [  # constructed near misses: about the right topic, but the documents do not hold the answer
    "How many requests per minute does the Starter plan allow?",
    "What is the early cancellation fee for a 24 month Enterprise term?",
    "How long are backups kept after an account is closed?",
    "What is the uptime promise for the sandbox?",
    "How fast is the first response for a severity 1 incident on the Pro plan?",
    "How many API keys can one account have?",
    "What is the maximum size of a webhook payload?",
    "Which payment methods are accepted for invoices?",
]

def best(q, n=10):
    lex = [d for d, _ in bm.search(q, 20)]
    dense = [ids[j] for j in np.argsort(-(E_ @ bi.encode(q, normalize_embeddings=True)))[:20]]
    top = ranked(rrf([lex, dense], 60), n)
    s = ce.predict([(q, chunks[c]) for c in top], show_progress_bar=False)
    k = int(np.argmax(s)); return top[k], float(s[k]), top[0]

print(f"{'question':<75}{'gold at 1?':>11}{'best score':>11}   best chunk")
ans = []
for q, gold, _ in QA:
    c, s, first = best(q); ans.append(s)
    print(f"{q[:73]:<75}{'yes' if c.split(':')[0] == gold else 'NO':>11}{s:>11.2f}   {c}")
print()
print(f"{'question the corpus cannot answer':<75}{'':>11}{'best score':>11}")
out = []
for q in OUT:
    c, s, first = best(q); out.append(s)
    print(f"{q[:73]:<75}{'':>11}{s:>11.2f}   best chunk: {c}")
print()
print(f"{'near miss: right topic, no answer in the documents':<75}{'':>11}{'best score':>11}")
near = []
for q in NEAR:
    c, s, first = best(q); near.append(s)
    print(f"{q[:73]:<75}{'':>11}{s:>11.2f}   best chunk: {c}")
print()
print("threshold t: answer only if the best score is at least t")
print(f"{'t':>5}{'answerable kept (of 16)':>26}{'off-topic refused (of 8)':>27}{'near misses refused (of 8)':>29}")
for t in (-8, -6, -4, -2, 0, 2, 4, 6):
    print(f"{t:>5}{sum(s >= t for s in ans):>26}{sum(s < t for s in out):>27}{sum(s < t for s in near):>29}")
print(f"\nanswerable: lowest {min(ans):.2f}, highest {max(ans):.2f}   off-topic: lowest {min(out):.2f}, highest {max(out):.2f}   near misses: lowest {min(near):.2f}, highest {max(near):.2f}")
```

**Output:**

```text
question                                                                    gold at 1? best score   best chunk
How long do I have to ask for a refund?                                             NO       8.49   refunds_archive.md:1
What does it cost to cancel an Enterprise SKU-ENT-2026 contract early?             yes       8.41   plans.md:3
What does it cost to cancel SKU-ENT-2025 early?                                    yes       8.21   plans.md:4
What does error ERR_4092 mean?                                                     yes      10.05   rate_limits.md:1
What does error ERR_4029 mean?                                                     yes       9.73   rate_limits.md:2
What service credit do I get if uptime was 99.5 percent?                           yes       7.65   sla.md:1
How many requests per minute does the Pro plan allow?                              yes      10.96   rate_limits.md:0
How long are request logs kept?                                                    yes      10.20   retention.md:0
How fast is the first response for a severity 1 incident on Enterprise?            yes       9.35   support.md:1
Which plans can use SAML single sign-on?                                           yes       9.05   security.md:2
How many times is a failed webhook retried?                                        yes      10.00   webhooks.md:0
Can I change my data region after creating the account?                            yes       6.36   regions.md:0
When is the sandbox reset?                                                         yes       9.27   onboarding.md:1
How long does Enterprise setup take?                                               yes       5.33   onboarding.md:0
What is the late payment interest?                                                 yes       6.91   invoices.md:1
How many days are database backups kept?                                           yes       9.66   retention.md:0

question the corpus cannot answer                                                      best score
What is the price of the Pro plan per month?                                                -0.60   best chunk: plans.md:2
Does Brindle Cloud offer GPU instances?                                                     -0.35   best chunk: sla.md:0
How do I reset my password?                                                                 -8.55   best chunk: onboarding.md:1
Who is the chief executive of Brindle Cloud?                                                -0.27   best chunk: plans.md:0
Which programming languages have official client libraries?                                -10.87   best chunk: refunds.md:0
What is the capital of France?                                                             -11.15   best chunk: plans.md:3
Can I pay with cryptocurrency?                                                             -10.85   best chunk: invoices.md:1
How many employees work at Brindle Cloud?                                                    1.66   best chunk: sla.md:0

near miss: right topic, no answer in the documents                                     best score
How many requests per minute does the Starter plan allow?                                    7.12   best chunk: rate_limits.md:0
What is the early cancellation fee for a 24 month Enterprise term?                           5.47   best chunk: plans.md:3
How long are backups kept after an account is closed?                                        5.92   best chunk: retention.md:1
What is the uptime promise for the sandbox?                                                 -1.73   best chunk: onboarding.md:1
How fast is the first response for a severity 1 incident on the Pro plan?                    7.35   best chunk: support.md:1
How many API keys can one account have?                                                     -0.22   best chunk: security.md:1
What is the maximum size of a webhook payload?                                              -6.59   best chunk: webhooks.md:0
Which payment methods are accepted for invoices?                                            -2.60   best chunk: invoices.md:0

threshold t: answer only if the best score is at least t
    t   answerable kept (of 16)   off-topic refused (of 8)   near misses refused (of 8)
   -8                        16                          4                            0
   -6                        16                          4                            1
   -4                        16                          4                            1
   -2                        16                          4                            2
    0                        16                          7                            4
    2                        16                          8                            4
    4                        16                          8                            4
    6                        15                          8                            6

answerable: lowest 5.33, highest 10.96   off-topic: lowest -11.15, highest 1.66   near misses: lowest -6.59, highest 7.35
```

For the answerable questions the best score ranges from 5.33 to 10.96. For the off-topic ones it is between -11.15 and 1.66, so any gate between 2 and 5 keeps all 16 answerable questions and refuses all 8 off-topic ones. **The near misses break the gate:** their best scores run from -6.59 to 7.35, and the Starter plan's rate-limit question (7.12) and the Pro plan's severity 1 question (7.35) score as high as questions that are answered. At a gate of 4, 4 of the 8 near misses are refused; at 6, 6 of 8 are refused but one answerable question (15 of 16 kept) is lost. There is no threshold that keeps every answerable question and refuses every near miss. The reason is in what the model learned: it scores how well a passage matches the question's topic and wording, not whether the passage contains the specific fact that was asked for. One more thing the first column shows: for "How long do I have to ask for a refund?" the top chunk is from the **archived** policy (30 days) with a score of 8.49, not from the current one. A reranker has no notion of which version is in force; that has to be a filter on the metadata before it, as in Lesson 07.

### Step 6: a deadline around the step

A reranker that takes 4.6 seconds for 100 candidates (Step 4) must not decide whether the user gets an answer. Program 7 wraps the step in a deadline of 300 ms for 50 candidates scored in batches of ten, and chooses between two policies when it will not finish: **all-or-none** returns the first-stage order, **partial** sorts the candidates already scored and leaves the rest in first-stage order. The clock is simulated (each batch adds its cost, with no sleeping), so the counts are exact; the scores are the real saved ones.

```python
"""A deadline around the rerank step. The scorer returns the cross-encoder's cached scores and advances a simulated clock,
so the timing is exact and the run takes seconds. The 300 SciFact test claims, 50 candidates from the hybrid list."""
import pickle
from scifact import load, evaluate
from fusion import rrf, ranked

corpus, queries, qrels = load()
runs = pickle.load(open("runs.pkl", "rb"))["test"]
cached = pickle.load(open("scores.pkl", "rb"))
orders = {q: ranked(rrf([[x for x, _ in lex], [x for x, _ in dense]], 60), 100) for q, (lex, dense, text, rel) in runs.items()}

def rerank_with_deadline(q, n, deadline_ms, ms_per_pair, batch=10, partial=False):
    """Score the candidates in batches. Before each batch, stop if it could not finish inside the deadline.
    all-or-none: return the first-stage order. partial: sort what was scored, keep the rest in first-stage order."""
    clock, got = 0.0, {}
    for i in range(0, n, batch):
        if clock + batch * ms_per_pair > deadline_ms:
            if partial and got:
                return sorted(got, key=lambda d: -got[d]) + [d for d in orders[q] if d not in got], "partial"
            return orders[q], "fallback"
        clock += batch * ms_per_pair                              # the model call takes this long
        for d in orders[q][i:i + batch]: got[d] = cached[q][d]
    return sorted(got, key=lambda d: -got[d]) + orders[q][n:], "reranked"

print("deadline 300 ms, 50 candidates, batches of 10, 300 claims (simulated clock); ms per pair is how slow the scorer is today")
print(f"{'ms per pair':>12}  {'policy':<12}{'reranked':>9}{'partial':>9}{'fallback':>9}{'nDCG@10':>9}")
for ms in (2, 6, 10, 30):
    for partial in (False, True):
        res = {q: rerank_with_deadline(q, 50, 300, ms, partial=partial) for q in qrels}
        st = [s for _, s in res.values()]
        r = evaluate({q: o for q, (o, s) in res.items()}, qrels)
        print(f"{ms:>12}  {'partial' if partial else 'all-or-none':<12}{st.count('reranked'):>9}{st.count('partial'):>9}{st.count('fallback'):>9}{r['ndcg@10']:>9.3f}")
r0 = evaluate({q: orders[q] for q in qrels}, qrels)
print(f"for reference, no rerank: nDCG@10 {r0['ndcg@10']:.3f}")
```

**Output:**

```text
deadline 300 ms, 50 candidates, batches of 10, 300 claims (simulated clock); ms per pair is how slow the scorer is today
 ms per pair  policy       reranked  partial fallback  nDCG@10
           2  all-or-none       300        0        0    0.689
           2  partial           300        0        0    0.689
           6  all-or-none       300        0        0    0.689
           6  partial           300        0        0    0.689
          10  all-or-none         0        0      300    0.684
          10  partial             0      300        0    0.685
          30  all-or-none         0        0      300    0.684
          30  partial             0      300        0    0.685
for reference, no rerank: nDCG@10 0.684
```

At 2 and 6 milliseconds per pair all 300 requests finish and nDCG@10 is 0.689. At 10 ms a full pass (500 ms) cannot finish in 300 ms: all-or-none falls back for all 300 requests and returns 0.684, while partial scores the first 30 candidates and returns 0.685. At 30 ms per pair partial manages one batch of ten. The point of the output is the shape, not the numbers: the policies cost a fraction of a point on this benchmark because the reranker's gain here is small, and on a first stage where the reranker helps more (the embedding-only list of Step 2) the same policy would give up more. In both cases the request is answered. Count the fallbacks (a `rerank_fallback_total` metric, or whatever you call it) so that a month of silent degradation shows up on a graph.

---

## 6. Going Deeper: What the Papers Say, and What This Lesson Did Not Test

**Passage re-ranking with BERT (Nogueira and Cho, 2019).** The paper describes a simple adaptation of BERT for ranking passages by their relevance to a query: the query and the passage go into the model as one sequence and a classifier on the output scores the pair. Its abstract reports the top entry on the MS MARCO passage retrieval leaderboard at the time and an improvement over the previous state of the art of 27% (relative) in MRR@10. That is the design of `ms-marco-MiniLM-L6-v2` too, in a much smaller model: a cross-encoder trained on MS MARCO to score a (question, passage) pair.

**ColBERT (Khattab and Zaharia, 2020).** The abstract's idea is **late interaction**: encode the query and the document independently with BERT, and compare them with a cheap, fine-grained step afterwards, so that document representations can be computed offline. The authors report effectiveness competitive with other BERT-based models while running about two orders of magnitude faster and needing far fewer FLOPs per query. This lesson did not run ColBERT; it sits between the two models of Section 2, and a system that cannot afford a cross-encoder at its depth is where it is considered.

**BEIR (Thakur et al., 2021).** BEIR's `BM25 + CE` system is the closest published relative of Step 2. It reranks the **top 100 BM25 hits** with a 6-layer, 384-dimension MiniLM cross-encoder and the paper's Table 6 links `cross-encoder/ms-marco-MiniLM-L-6-v2`, the model used here. On SciFact its Table 2 gives nDCG@10 of 0.688 for BM25 + CE against 0.665 for BM25. BEIR also reports that re-ranking models cost the most latency (more than 350 ms for a query on DBPedia, on the paper's hardware) while dense retrievers are 20 to 30 times faster, under 20 ms, and that it truncates every document to the first 512 word pieces for all its neural models. Those three sentences are the whole shape of the trade-off in this lesson.

**What the library documentation says.** The Sentence Transformers pages describe the retrieve-and-rerank pattern: the retriever must be fast but "might return irrelevant candidates"; a cross-encoder "performs attention across the query and the document"; and "Scoring thousands or millions of (query, document)-pairs would be rather slow", which is why the retriever first narrows the set to about 100 candidates. The page of pretrained cross-encoders lists `ms-marco-MiniLM-L6-v2` with an nDCG@10 of 74.30 on TREC DL 19, an MRR@10 of 39.01 on the MS MARCO dev set and 1800 documents per second (I did not find the hardware for that speed on the pages I opened, so I do not compare it with the CPU timings of Step 4), and says the raw score "can reasonably range between -10 and 10".

**What this lesson did not test.** A larger cross-encoder; a GPU or a quantised model (which change the milliseconds, not the shape of the table); a reranker fine-tuned on your own questions; LLM-based listwise rerankers; sliding windows over long passages; non-English text (this model was trained on English MS MARCO); and reranking after a rewriter (Lesson 08). The numbers below are those of one small model on one scientific benchmark and a constructed corpus.

---

## 7. Hands-On Lab: Rerank, Measure, Then Doubt It

**Goal.** By the end you will have scored pairs of your own with a cross-encoder, reproduced the depth table, and found the point where a gate or a deadline breaks on questions you wrote.

**Setup.** The files of Lessons 06 and 07 plus `score.py` and Programs 1 to 7 above. Program 1 needs only `sentence-transformers` and runs in a minute or two once the models are downloaded. Program 2 is the long one (more than half an hour on a shared CPU). To try the rest without waiting, stop it after it has saved 50 claims, delete the `assert len(scores) == 300` line in Program 3, and replace `qrels` by `{q: qrels[q] for q in scores}` where those programs loop over it.

### Step 1: your own pairs

Add two cases to Program 1: one where the right passage differs from a wrong one **by a number** (a limit of 600 against 300) and one where it differs **by a negation** ("is allowed" against "is not allowed"). For each, write down the cross-encoder's two scores and their gap before you look at the cosines. Which of the two cases gives the larger gap?

### Change one thing and predict

In Program 6 the gate is a threshold on the best score. **Predict** how many of the 8 near misses are refused, and how many of the 16 answerable questions are kept, when the threshold is set to 4.

<details>
<summary>Answer</summary>

The run gave: at a threshold of 4, all 16 answerable questions are kept, all 8 off-topic questions are refused and 4 of the 8 near misses are refused. The four near misses that pass score 5.47 to 7.35 (the 24-month Enterprise term, the backups after closing, the Starter plan's rate limit, the Pro plan's severity 1 response), above the lowest answerable question (5.33). If you guessed that the gate would catch all of them because the answers are not in the documents, the reason it does not is in Step 5: the score measures how well a passage matches the question, and these questions match passages about the same topic closely.
</details>

### Step 2: depth on your own first stage

Change the first N in Program 3's loop to 5, 30 and 200 (200 needs scores for more than the top 100 of each leg, so score only what you have). Plot or tabulate nDCG@10 against N and say where the curve is flat. What would you put in the configuration of a system, and what measurement would make you change it?

### Step 3: a deadline for your latency

Time one rerank of the top 20 on your machine (Program 5 does this for 10, 20, 50 and 100). Choose a deadline that is about three times the median, run Program 7 with the milliseconds per pair you measured, and say what fraction of requests would fall back at your measured p95 if the scorer got twice as slow.

### Step 4: a rule you can defend

Using Steps 2 and 3 of Section 5, write a single sentence that says when your system would rerank at all (always, only when the first-stage scores are close, only for the embedding-only route) and one number you would put on a dashboard to show the rule has stopped working.

### Stretch

Several SciFact abstracts are longer than 512 tokens. Score every abstract in windows of 256 tokens with a stride of 128, take the maximum window score per abstract, and rerun the depth table. Does it close the gap to the 512-token column of Step 4? No solution is given.

### What you should have noticed

The small cross-encoder's gain was real on one first stage (the embedding list) and not measurable on the fused list, so the first thing to measure is the first stage you actually have. The two guards around it behaved differently: a deadline is a mechanical fix that always works, while a score gate only refuses questions that are far off topic, not the near misses that cause most wrong answers.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The reranker was added and the answers did not get better.</b></summary>

**Situation.** After adding a cross-encoder, answer quality on your evaluation set is flat and a few hand-picked questions got worse.

**Question.** What do you check?

**Answer.** Compute the per-question change in a ranking metric, not only the mean, and put a bootstrap interval around it (Step 3). On SciFact the hybrid list's change was +0.007 with an interval from -0.018 to +0.030: flat, with 56 questions better and 49 worse. Then check the first stage's recall at the depth you rerank (a reranker cannot raise it), and whether the questions that got worse lost a document that both legs had found (6 of 217 at N = 100). If the interval includes zero and the cost is real (Step 4), the honest conclusion is that the step is not paying for itself on this data.
</details>

<details>
<summary><b>Checkpoint 2: Latency spikes make the whole endpoint time out.</b></summary>

**Situation.** The reranker is the slowest step and on a busy hour the request takes several seconds longer.

**Question.** What do you check, and what do you change?

**Answer.** Measure the time per candidate at your depth (Step 4 found about 50 ms per pair on a shared CPU, so 100 candidates took 4.6 s) and cap the depth, because the cost grows with it and the gain did not (best at N = 20 in the table). Put a deadline around the call with a fallback to the first-stage order and count the fallbacks (Step 6). Do not rely on batching to rescue a CPU deployment: batch sizes 1, 8 and 32 took the same time here.
</details>

<details>
<summary><b>Checkpoint 3: The system answers a question the documents do not answer.</b></summary>

**Situation.** A user asks something close to the documents' topic ("how many requests per minute on the Starter plan") and the assistant answers with the Pro plan's limit.

**Question.** What do you check?

**Answer.** Look at the best reranker score for that question. In Step 5 the Starter-plan question scored 7.12, above the lowest answerable question (5.33), so a score gate cannot refuse it without also refusing real questions. Use the score for the far-off-topic cases (it separated all 8 of those) and check the other end: the generated answer must be supported by a cited passage (Lesson 11), and the passage must contain the thing asked for, not only the topic.
</details>

---

## Key takeaways

- **What does a cross-encoder read that a bi-encoder does not?** The question and the passage together in one sequence, so nothing about the passage can be computed in advance; that is why it can only be run on a short list and why its cost grows with the number of candidates and their length.
- **How much did it help?** On SciFact the embedding list went from 0.648 to 0.689 nDCG@10 (an interval of +0.014 to +0.069 over 300 claims), BM25 from 0.660 to 0.682 (interval touching zero), and the hybrid list from 0.684 to 0.690 (interval -0.018 to +0.030, not measurable).
- **How deep should you rerank?** Not as deep as you can afford: the best value was at 20 candidates for every first stage and fell at 100, and recall@100 never changes because reranking only reorders the pool.
- **What does a rerank cost?** About 50 ms per candidate on this shared CPU, 0.61 s for 10 and 4.61 s for 100, against about 10 ms for BM25 and under 1 ms for the dense search; batching made no difference on a CPU.
- **What does a long passage do?** 8.7 percent of the abstracts are longer than 512 tokens and are cut, and cutting every pair to 128 tokens instead of 512 lowered nDCG@10 from 0.730 to 0.678 on the slice measured.
- **Can the score refuse a question?** Only the far-off-topic ones: all 8 off-topic questions scored at most 1.66 and the 16 answerable ones at least 5.33, but near misses scored up to 7.35, and a threshold of 4 refused 4 of 8 of them.
- **Does it understand logic and versions?** No: for a reversed direction and a negated condition its top two scores differed by 0.03 and 0.08, and it put an archived 30-day refund policy first for the refund question.
- **What keeps a slow reranker from taking the service down?** A deadline that returns the first-stage order (or the part already scored), with a counter for the fallbacks, so the service gets worse by a fraction of a point instead of failing.

## Glossary: terms in one line

- **cross-encoder**: a model that reads the question and a passage as one sequence and outputs one relevance score for the pair.
- **bi-encoder**: a model that embeds the question and the passage separately and compares the vectors.
- **reranking**: reordering a short candidate list from a first stage with a more expensive model.
- **first stage**: the cheap retrieval step (BM25, embeddings, or their fusion) that decides which candidates can be found at all.
- **rerank depth (N)**: how many top candidates of the first stage are rescored.
- **late interaction**: comparing separately encoded query and document tokens with a cheap step afterwards, as ColBERT does.
- **logit**: the raw score before any squashing; for this model it can reasonably range between -10 and 10 and is not a probability.
- **score gate**: refusing to answer when the best candidate's score is below a threshold.
- **near miss**: a question on the right topic whose answer is not in the documents.
- **circuit breaker (deadline fallback)**: returning the first-stage order when the reranker cannot finish in time.

---

## Further Reading & Sources

All of these were opened for this lesson (read on 2026-12-26).

- [Passage Re-ranking with BERT (Nogueira and Cho, 2019)](https://arxiv.org/abs/1901.04085) - the abstract: BERT adapted to rerank passages for a query, the MS MARCO leaderboard result and the 27 percent relative MRR@10 improvement.
- [ColBERT: Efficient and Effective Passage Search via Contextualized Late Interaction over BERT (Khattab and Zaharia, 2020)](https://arxiv.org/abs/2004.12832) - the abstract: late interaction, offline document representations, about two orders of magnitude faster than other BERT-based models.
- [BEIR: A Heterogenous Benchmark for Zero-shot Evaluation of Information Retrieval Models (Thakur et al., 2021)](https://arxiv.org/abs/2104.08663) - the BM25 + CE system (Section 4), Table 2 (SciFact), Table 3 (latency), Table 6 (the model link) and the 512 word-piece truncation.
- [Sentence Transformers: Pretrained Cross-Encoders](https://www.sbert.net/docs/cross_encoder/pretrained_models.html) - the scores listed for `ms-marco-MiniLM-L6-v2` and the note on the raw score range.
- [Sentence Transformers: Retrieve and Re-Rank](https://www.sbert.net/examples/sentence_transformer/applications/retrieve_rerank/README.html) - why a fast retriever is followed by a cross-encoder over about 100 candidates.
- Related lessons: [Lesson 07, Hybrid Search](../07-hybrid-search/README.md) and [Lesson 08, Query Rewriting and Expansion](../08-query-rewriting-and-expansion/README.md).

---

## Next

Continue to **[10-context-assembly-and-prompt-construction](../10-context-assembly-and-prompt-construction/README.md)** to turn the reranked passages into a prompt within a token budget.
