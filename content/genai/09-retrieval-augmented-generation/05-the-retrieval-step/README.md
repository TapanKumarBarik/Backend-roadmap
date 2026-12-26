# The Retrieval Step

> **Difficulty**: Intermediate | **Estimated Time**: 85m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Retrieval:** **A top-k search always returns k results, so something other than the search must decide whether any of them is an answer.** Filter by who may see what *before* you rank, not after; set a score floor from your own data, not from a table in a blog; avoid filling the k slots with copies of one fact; and measure the step on its own (did the right chunk come back, and at what rank) before you look at the generated answer.

---

After this lesson you can describe retrieval as five decisions (who may see a chunk, how to score it, how many to take, which to refuse, which to drop as a duplicate), compute and measure why filtering after a search starves small tenants, choose a score floor from the scores of answerable and unanswerable questions, apply maximal marginal relevance to remove near-duplicates, measure hit rate at k and mean reciprocal rank on a question set, compare exact search with an HNSW index on real paragraphs, and test a filtered HNSW search against the exact answer. Everything is measured on the Brindle Cloud corpus of the earlier lessons or on the repository's own lesson text, and the lesson says what the measurements cannot show.

## 1. The question this lesson answers

Lesson 01 ended with a search: embed the question, take the nearest chunks by cosine similarity, put them in the prompt. That was enough to run a demonstration and not enough to run a system. The first real question asks for something the demonstration cannot answer: **given a question, which chunks may this person see, which of those are worth showing the model, and is the best of them good enough to answer from at all?**

Each part of that sentence is a place where a naive top-k fails without an error. A search that ignores permissions leaks. A search that applies permissions after ranking returns fewer results than asked for, or none. A search that always returns k chunks hands the model k chunks for a question the corpus cannot answer, and the model tries. A search that returns five copies of one fact crowds out the second fact the question also needs. And a pipeline that only looks at the final answer cannot tell which of these happened. This lesson takes the five decisions one at a time, measures each, and ends with the numbers to track.

---

## 2. Visual Mental Models: Decide Who, Rank, Cut, Diversify

### The retrieval step as a sequence of decisions

```mermaid
flowchart TD
    Q["Question and the caller's identity"] -- "from the server, never from the request body" --> F["Filter: which chunks may this caller see"]
    F -- "embed the question, score the allowed chunks" --> S["Ranked list with scores"]
    S -- "take k" --> K["Top k"]
    K -- "score floor and drop-off" --> G{"Any chunk good enough?"}
    G -- "no" --> R["Refuse: say there is no answer"]
    G -- "yes" --> M["Remove near-duplicates"]
    M --> C["Chunks for the prompt"]
```

The order matters. The filter comes first, because a chunk the caller may not see must never enter the candidate list, and because filtering later changes how many results you get. The floor comes after ranking, because only the scores say how good the best match is. Diversification comes last, because it works on the chunks that survived.

### Filtering after the search against filtering inside it

```mermaid
flowchart TD
    A["Post-filter: search everything, take the top k"] -- "then drop chunks of other tenants" --> B["Fewer than k results, often none"]
    C["Pre-filter: restrict the search to the tenant's chunks"] -- "rank only those" --> D["k results, if the tenant has k chunks"]
```

A post-filter asks the index for the nearest chunks of *everyone* and then throws away most of them. If the caller owns 1% of the index, about 99 of every 100 neighbours are thrown away, and the expected number of survivors out of k is k times 0.01. A pre-filter ranks only among the allowed chunks. The cost of the pre-filter is in the index: a graph index must be able to search among a subset of its vectors, which Step 6 measures.

---

## 3. Worked Example: How Many Results Survive a Post-Filter

> [!NOTE]
> **A constructed scenario, not a real incident.** The index size, the tenant sizes and the independence assumption are made up for the arithmetic. Program 3 simulates the same counting on random vectors, and Step 6 tests a real index.

**Setup.** An index holds 1,000,000 chunks. Tenant B owns 5,000 of them: a share of p = 0.005. A question is answered by taking the top k = 20 chunks of the whole index and keeping those that belong to tenant B.

**The arithmetic.** If the neighbours of a question belong to tenants in proportion to their share of the index (an assumption: real neighbours cluster by topic, and a tenant may be much more or less likely than its share), each of the 20 chunks belongs to tenant B with probability 0.005. The expected number of survivors is 20 x 0.005 = 0.1 chunks per question. The probability that none survives is (1 - 0.005)^20 = 0.9046, so about 90% of questions return nothing, although tenant B has 5,000 chunks. To get 20 survivors you would have to fetch about k / p = 4,000 chunks and filter them, and for a filter of 1 in 5,000 (a department inside a tenant inside a year) 100,000.

**What the pre-filter does.** It searches only tenant B's 5,000 chunks and returns the 20 nearest of those: 20 results every time, whatever the share.

**The part that is easy to get wrong.** The independence assumption is the weakest point, and it can fail in either direction. If tenant B's documents are about the same topic as the question, they are over-represented among the neighbours and the post-filter does better than the formula. If a tenant writes in a style that no query resembles, it does worse. The formula gives the order of magnitude; Program 3 and Step 6 measure what happens on data.

**What goes wrong, and the fix.** The failure is silent: a post-filter returns an empty list, the prompt has no context, and the model answers from its weights or refuses. The fix is to put the filter inside the search, and to test with the *smallest* tenant, not the average one. The same applies to any permission filter: test with a caller who can see almost nothing.

---

## 4. Runnable Python Example: Scores, Diversity, Filters and Metrics

All four programs use only the standard library, so the Run button works. Where a program needs vectors it builds them itself: a bag-of-words vector for Program 1 (crude, but every score can be read) and constructed numbers for Programs 2 to 4.

### Program 1: top-k always returns k, so something must refuse

```python
# Top-k always returns k results. A score floor and a relative drop decide whether any of them is an answer.
# The "embedding" is a bag of words with idf weights: crude, but it has real scores and lets us read every number.
import math, re
from collections import Counter
DOCS = {
 "refunds.md":   "A customer may ask for a refund within 14 days of the first payment. Refunds are paid within 7 business days.",
 "archive.md":   "Archived refund policy: refunds were possible within 30 days. This policy was replaced and is no longer in force.",
 "retention.md": "Request logs are kept for 90 days. Database backups are kept for 35 days.",
 "sla.md":       "Monthly uptime is 99.95 percent. Below 99.0 percent the service credit is 25 percent of the monthly fee.",
 "limits.md":    "The API allows 600 requests per minute for each key. Above that the API answers 429.",
 "support.md":   "Support is open on weekdays. Gold customers have a phone line open 24 hours.",
}
STOP = set("a an the of to is are was were for do does i we you how what which who in on at and or be it this that with by from per each".split())
def toks(t): return [w for w in re.findall(r"[a-z0-9]+(?:\.[0-9]+)?", t.lower()) if w not in STOP]
df = Counter(w for d in DOCS.values() for w in set(toks(d)))
idf = {w: math.log((1 + len(DOCS)) / (1 + n)) + 1 for w, n in df.items()}
def vec(t):
    c = Counter(w for w in toks(t) if w in idf); v = {w: n * idf[w] for w, n in c.items()}
    norm = math.sqrt(sum(x * x for x in v.values())) or 1.0
    return {w: x / norm for w, x in v.items()}
def cos(a, b): return sum(x * b.get(w, 0.0) for w, x in a.items())
index = {d: vec(t) for d, t in DOCS.items()}
def search(q, k=3):
    qv = vec(q); return sorted(((cos(qv, v), d) for d, v in index.items()), reverse=True)[:k]
def answer_or_refuse(q, k=3, floor=0.25, max_drop=0.6):
    hits = search(q, k); best = hits[0][0]
    keep = [(s, d) for s, d in hits if s >= floor and s >= best * max_drop]          # absolute floor and relative drop-off
    return hits, keep
for q in ("How many days do I have to ask for a refund?", "Which API rate limit applies per minute?", "Who won the football world cup?"):
    hits, keep = answer_or_refuse(q)
    print(q)
    print("   top 3  :", [(d, f'{s:.2f}') for s, d in hits])
    print("   kept   :", [(d, f'{s:.2f}') for s, d in keep] or "nothing: refuse to answer")
```

**Output:**

```text
How many days do I have to ask for a refund?
   top 3  : [('refunds.md', '0.38'), ('archive.md', '0.18'), ('retention.md', '0.16')]
   kept   : [('refunds.md', '0.38')]
Which API rate limit applies per minute?
   top 3  : [('limits.md', '0.61'), ('support.md', '0.00'), ('sla.md', '0.00')]
   kept   : [('limits.md', '0.61')]
Who won the football world cup?
   top 3  : [('support.md', '0.00'), ('sla.md', '0.00'), ('retention.md', '0.00')]
   kept   : nothing: refuse to answer
```

The search returns the three best-scoring documents for every question, because that is what top-k means. For the refund question the best score is 0.38 and the next ones are 0.18 and 0.16: the first is far ahead, and the floor and the relative drop-off (keep a result only if it scores at least 0.6 of the best) keep only `refunds.md`. For the rate-limit question the same happens with a best score of 0.61 and nothing close behind. For the football question every score is 0.00, the search still returns three documents, and the refusal rule keeps none of them. Two rules did the work and they ask different things: the **floor** asks whether the best match is good in absolute terms, and the **drop-off** asks whether a weaker result is close enough to the best to be worth showing. Note what the program does not do: the `archive.md` document, which says the opposite of `refunds.md` (30 days against 14), scored 0.18 here and was dropped by the floor and the drop-off, but for another phrasing of the question it could score higher. A score cannot tell a current policy from an archived one; metadata can (Step 3).

The numbers 0.25 and 0.6 belong to this toy scoring and this corpus. A bag-of-words score and an embedding score live on different scales, and the same embedding model scores differently on a different corpus. A floor is calibrated, not copied: Step 1 does it on real embeddings and Step 4 shows that two models give different scales.

### Program 2: maximal marginal relevance

```python
# Maximal marginal relevance (MMR): pick results that are relevant to the query AND different from what is already picked.
# Constructed 3-number vectors: three near-copies of one fact (A1, A2, A3) and two other facts (B, C).
import math
V = {"A1": (1.00, 0.10, 0.00), "A2": (0.98, 0.12, 0.02), "A3": (0.99, 0.08, 0.05), "B": (0.55, 0.80, 0.10), "C": (0.45, 0.10, 0.90)}
Q = (0.85, 0.45, 0.20)
def unit(v): n = math.sqrt(sum(x * x for x in v)); return tuple(x / n for x in v)
def dot(a, b): return sum(x * y for x, y in zip(a, b))
V = {k: unit(v) for k, v in V.items()}; Q = unit(Q)
def mmr(k, lam):
    chosen, pool = [], dict(V)
    while pool and len(chosen) < k:
        def score(d): return lam * dot(Q, pool[d]) - (1 - lam) * max((dot(pool[d], V[c]) for c in chosen), default=0.0)
        best = max(pool, key=score); chosen.append(best); pool.pop(best)
    return chosen
print("similarity to the query:", {d: round(dot(Q, v), 3) for d, v in V.items()})
print("similarity of A1 to A2 and A3:", round(dot(V["A1"], V["A2"]), 3), round(dot(V["A1"], V["A3"]), 3), "; A1 to B:", round(dot(V["A1"], V["B"]), 3))
for lam in (1.0, 0.7, 0.5, 0.3):
    print(f"lambda {lam}: top 3 =", mmr(3, lam))
```

**Output:**

```text
similarity to the query: {'A1': 0.907, 'A2': 0.918, 'A3': 0.908, 'B': 0.884, 'C': 0.612}
similarity of A1 to A2 and A3: 1.0 0.999 ; A1 to B: 0.642
lambda 1.0: top 3 = ['A2', 'A3', 'A1']
lambda 0.7: top 3 = ['A2', 'B', 'A3']
lambda 0.5: top 3 = ['A2', 'B', 'C']
lambda 0.3: top 3 = ['A2', 'C', 'B']
```

There are five chunks: three near-copies of one fact (A1, A2, A3, pairwise similarity of 0.998 or more), one chunk B that adds a second relevant fact, and one chunk C that is only loosely related. Ranking by similarity to the query alone (lambda 1.0) returns the three copies first. MMR chooses the next chunk by `lambda * similarity to the query - (1 - lambda) * similarity to the closest already chosen chunk`, so a copy of a chosen chunk loses most of its score. With lambda 0.7 the second pick is B and the third is a copy; with lambda 0.5 the list is A2, B, C. As lambda falls the list gets more varied and less relevant: at 0.3 the loosely related C is picked before B. The setting is a trade, and the right value depends on how often your corpus holds near-duplicates (several versions of a page, a chunk overlap of 20%, a policy and its changelog) and whether your questions need more than one fact.

### Program 3: filtering after the search against filtering inside it

```python
# Filtering after the search (post-filter) against filtering inside the search (pre-filter), on CONSTRUCTED data:
# 6,000 random unit vectors of 8 numbers, each owned by one tenant. Random vectors say nothing about real text;
# the point is the counting, which does not depend on the vectors.
import math, random
rng = random.Random(7)
N, D, K, QUERIES = 6000, 8, 10, 200
def unit():
    v = [rng.gauss(0, 1) for _ in range(D)]; n = math.sqrt(sum(x * x for x in v)); return [x / n for x in v]
vecs = [unit() for _ in range(N)]
share = {"tenant_a": 0.50, "tenant_b": 0.10, "tenant_c": 0.01}                 # fraction of all vectors owned by each tenant
owner = []
for i in range(N):
    r = rng.random(); acc = 0.0; o = "other"
    for t, p in share.items():
        acc += p
        if r < acc: o = t; break
    owner.append(o)
print("vectors per tenant:", {t: owner.count(t) for t in share})
queries = [unit() for _ in range(QUERIES)]
ranked = []                                                                    # for each query, ids sorted by similarity, best first
for q in queries:
    ranked.append(sorted(range(N), key=lambda i: -sum(a * b for a, b in zip(q, vecs[i]))))
print("\n" + f"{'tenant':<10} {'design':>6} " + f"{'post-filter, fetch k=10: results kept (mean)':>46} {'fetch needed for 10 results (mean)':>36}")
for t, p in share.items():
    kept = need = 0
    for order in ranked:
        kept += sum(1 for i in order[:K] if owner[i] == t)
        seen = 0
        for n, i in enumerate(order, 1):
            seen += owner[i] == t
            if seen == K: need += n; break
    print(f"{t:<10} {p:>6.0%} {kept / QUERIES:>46.2f} {need / QUERIES:>36.0f}")
print("\npre-filter (search only the tenant's vectors) returns 10 results for every tenant, as long as the tenant owns at least 10 vectors")
```

**Output:**

```text
vectors per tenant: {'tenant_a': 3028, 'tenant_b': 636, 'tenant_c': 65}

tenant     design   post-filter, fetch k=10: results kept (mean)   fetch needed for 10 results (mean)
tenant_a      50%                                           5.11                                   20
tenant_b      10%                                           1.00                                   97
tenant_c       1%                                           0.12                                  936

pre-filter (search only the tenant's vectors) returns 10 results for every tenant, as long as the tenant owns at least 10 vectors
```

The index is 6,000 random vectors in 8 dimensions, owned by three tenants and everyone else; the tenants own about 50%, 10% and 1% (the counts are printed). For 200 random queries the post-filter of the top 10 kept 5.11 results for the 50% tenant, 1.00 for the 10% tenant and 0.12 for the 1% tenant, which are close to k times the share (5, 1 and 0.1). To get 10 results by fetching more and filtering, the mean fetch had to be 20, 97 and 936, close to k divided by the share actually drawn (20, 94 and 923 for 50.5%, 10.6% and 1.1%). The pre-filter returns 10 for all of them. Random vectors are not text, so the agreement with the independence formula is expected here; real neighbours cluster, and Step 6 tests a real index.

### Program 4: hit rate at k and mean reciprocal rank

```python
# Measuring retrieval: hit rate at k and mean reciprocal rank (MRR) from the rank at which the right chunk appeared.
# The ranks are CONSTRUCTED for 12 questions (None = the right chunk was not in the top 10).
ranks = [1, 1, 1, 2, 1, 3, 1, None, 2, 1, 5, 1]
def hit_at(k): return sum(1 for r in ranks if r is not None and r <= k) / len(ranks)
mrr = sum(1 / r for r in ranks if r is not None) / len(ranks)
for k in (1, 3, 5, 10): print(f"hit@{k:<2} = {hit_at(k):.2f}")
print(f"MRR    = {mrr:.3f}")
r2 = [1, 1, 1, 1, 1, 3, 1, None, 2, 1, 1, 1]                                  # a change fixed questions 4 and 11 and nothing else
print("\nafter a change that moved questions 4 and 11 to rank 1:")
print("hit@1 =", round(sum(1 for r in r2 if r == 1) / len(r2), 2), " hit@10 =", round(sum(1 for r in r2 if r is not None) / len(r2), 2), " MRR =", round(sum(1 / r for r in r2 if r is not None) / len(r2), 3))
```

**Output:**

```text
hit@1  = 0.58
hit@3  = 0.83
hit@5  = 0.92
hit@10 = 0.92
MRR    = 0.711

after a change that moved questions 4 and 11 to rank 1:
hit@1 = 0.75  hit@10 = 0.92  MRR = 0.819
```

Retrieval is measured by where the right chunk ranks. **Hit rate at k** is the share of questions whose answer-bearing chunk is in the top k; **MRR** averages 1 divided by the rank of the first right chunk (1 for rank 1, 0.5 for rank 2, 0 if it is absent). On the constructed list of 12 questions, hit@1 is 0.58, hit@3 is 0.83 and hit@10 is 0.92, and the MRR is 0.711. After a change that fixes two questions, hit@1 rises to 0.75 and MRR to 0.819, and hit@10 stays at 0.92 because the question with no hit stayed missing. These numbers, unlike a generated answer, do not depend on a language model: they test the search alone. With only 12 questions a single question moves hit@1 by 8 points, so a real evaluation needs enough questions that one flip is small, a point Lesson 12 comes back to.

---

## 5. Practical CLI Workflows: Real Embeddings, Real Scores, a Real Index

These ran on this machine on 2026-12-26 with Python 3.13, `sentence-transformers` 6.3.0, `faiss-cpu` 1.16.1 and `numpy`. Steps 1 to 4 use `brindle.py` and `rag.py` from Lesson 01 and the models `all-MiniLM-L6-v2` and `BAAI/bge-small-en-v1.5`. Steps 5 and 6 read the repository's own lesson files (tracks 00 to 07 of the GenAI course, as they were on that day), so your numbers will differ slightly. Run from the root of the repository. The machine was shared with other jobs, so every time is a rough figure; the counts and recalls are exact for the run.

### Step 1: rank, hit rate and a floor chosen from data

For each of the 16 questions the code finds the rank of the first chunk that contains the answer. It then scores six off-topic questions, four unrelated to the corpus and two that sound on topic ("Who is the CEO of Brindle Cloud?", "What does the Enterprise plan cost per year?") and have no answer anywhere in the corpus, and sweeps a floor over the best scores.

```python
import numpy as np
from rag import *
chunks = load_chunks(); texts = [c for _, _, c in chunks]; E = embed(texts)
print(len(chunks), "chunks of the Brindle corpus (40-word windows, 8 overlap), vectors", E.shape)
rank_of_answer = []; best = []
for q, gold, acc in QA:
    qv = embed([q])[0]; order = topk(qv, E, len(chunks))
    best.append(order[0][1])
    rank_of_answer.append(next((r for r, (i, s) in enumerate(order, 1) if chunks[i][0] == gold and graded(chunks[i][2], acc)), None))
print("rank of the first chunk that holds the answer, per question:", rank_of_answer)
for k in (1, 3, 5, 10): print(f"hit@{k:<2} = {sum(1 for r in rank_of_answer if r and r <= k)}/{len(QA)}")
print("MRR =", round(sum(1 / r for r in rank_of_answer if r) / len(QA), 3))
OFF = ["What is the capital of France?", "Who won the football world cup in 2018?", "How do I bake sourdough bread?",
       "What is the airspeed velocity of an unladen swallow?", "Who is the CEO of Brindle Cloud?", "What does the Enterprise plan cost per year?"]
off_best = [topk(embed([q])[0], E, 1)[0][1] for q in OFF]
print("\nbest score of each off-topic question (the last two sound on topic and have no answer in the corpus):")
for q, s in zip(OFF, off_best): print(f"   {s:.3f}  {q}")
print(f"\nanswerable questions: best scores from {min(best):.3f} to {max(best):.3f}")
print(f"{'floor':>6} {'answerable kept':>16} {'off-topic refused (first 4)':>28} {'on-topic, unanswerable refused (last 2)':>40}")
for floor in (0.20, 0.30, 0.40, 0.50, 0.60):
    print(f"{floor:>6.2f} {sum(1 for b in best if b >= floor):>13}/16 {sum(1 for s in off_best[:4] if s < floor):>25}/4 {sum(1 for s in off_best[4:] if s < floor):>37}/2")
```

**Output:**

```text
25 chunks of the Brindle corpus (40-word windows, 8 overlap), vectors (25, 384)
rank of the first chunk that holds the answer, per question: [2, 1, 4, 2, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1]
hit@1  = 12/16
hit@3  = 15/16
hit@5  = 16/16
hit@10 = 16/16
MRR = 0.859

best score of each off-topic question (the last two sound on topic and have no answer in the corpus):
   0.184  What is the capital of France?
   0.094  Who won the football world cup in 2018?
   0.100  How do I bake sourdough bread?
   0.092  What is the airspeed velocity of an unladen swallow?
   0.505  Who is the CEO of Brindle Cloud?
   0.602  What does the Enterprise plan cost per year?

answerable questions: best scores from 0.443 to 0.823
 floor  answerable kept  off-topic refused (first 4)  on-topic, unanswerable refused (last 2)
  0.20            16/16                         4/4                                     0/2
  0.30            16/16                         4/4                                     0/2
  0.40            16/16                         4/4                                     0/2
  0.50            14/16                         4/4                                     0/2
  0.60            13/16                         4/4                                     1/2
```

The corpus is 25 chunks. The answer-bearing chunk is at rank 1 for 12 of 16 questions, in the top 3 for 15 and in the top 5 for 16, with an MRR of 0.859. The four questions that missed rank 1 had the answer at ranks 2, 4, 2 and 2; the first question of the list (the refund window) is one of them, and Step 3 shows why: the archived policy outranks the current one. The same 12 of 16 was found in Lesson 01, which is a useful consistency check of a rerun, not a new result.

Now the scores. The four unrelated questions had best scores of 0.092 to 0.184, far below the lowest best-score of an answerable question, 0.443. Any floor between 0.19 and 0.44 refuses all four and keeps all 16 answerable questions: at 0.20, 0.30 and 0.40 the table shows 16 of 16 kept and 4 of 4 refused. The two questions that sound on topic are the problem. "Who is the CEO of Brindle Cloud?" scored 0.505 and "What does the Enterprise plan cost per year?" scored 0.602, *higher* than the lowest answerable question. No floor refuses them without also refusing answerable questions: a floor of 0.50 refuses 2 answerable questions and no on-topic unanswerable ones, and a floor of 0.60 refuses 3 answerable questions and one of the two. The score measures how close the question is to the text in topic, and "close in topic" is what these two questions are. A floor catches the unrelated question, which is a real gain, and does not catch the question that is about your product and not in your documents. That second case needs a different tool: a prompt that requires quotation, an answerability check, or a reranker (Lesson 09). This is 16 questions and 6 off-topic ones on one small corpus, so the particular numbers are specific to it; the shape (a clean gap for unrelated questions, no gap for related ones) is what to test on your own data.

### Step 2: maximal marginal relevance on real vectors

The same MMR as Program 2, now over the MiniLM chunk vectors of Step 1 (`E` and `chunks` are still in memory), with lambda 0.8 and 0.5.

```python
def mmr(qv, E, k, lam):
    sims = E @ qv; chosen = []; pool = list(range(len(E)))
    while pool and len(chosen) < k:
        def score(i): return lam * sims[i] - (1 - lam) * max((float(E[i] @ E[c]) for c in chosen), default=0.0)
        best = max(pool, key=score); chosen.append(best); pool.remove(best)
    return chosen
for q in ("How long do I have to ask for a refund?", "How many requests per minute does the Pro plan allow?"):
    qv = embed([q])[0]; sims = E @ qv
    print(q)
    print("   plain top 5:", [(chunks[i][0], round(float(sims[i]), 2)) for i, _ in topk(qv, E, 5)])
    for lam in (0.8, 0.5):
        print(f"   MMR {lam}    :", [(chunks[i][0], round(float(sims[i]), 2)) for i in mmr(qv, E, 5, lam)])
```

**Output:**

```text
How long do I have to ask for a refund?
   plain top 5: [('refunds_archive.md', 0.75), ('refunds.md', 0.7), ('billing_v1_DRAFT.md', 0.57), ('changelog.md', 0.55), ('refunds.md', 0.55)]
   MMR 0.8    : [('refunds_archive.md', 0.75), ('refunds.md', 0.7), ('refunds.md', 0.55), ('billing_v1_DRAFT.md', 0.57), ('changelog.md', 0.55)]
   MMR 0.5    : [('refunds_archive.md', 0.75), ('sla.md', 0.37), ('webhooks.md', 0.15), ('support.md', 0.3), ('refunds.md', 0.55)]
How many requests per minute does the Pro plan allow?
   plain top 5: [('rate_limits.md', 0.75), ('changelog.md', 0.53), ('changelog.md', 0.52), ('support.md', 0.49), ('plans.md', 0.49)]
   MMR 0.8    : [('rate_limits.md', 0.75), ('changelog.md', 0.53), ('support.md', 0.49), ('changelog.md', 0.52), ('plans.md', 0.49)]
   MMR 0.5    : [('rate_limits.md', 0.75), ('support.md', 0.49), ('changelog.md', 0.53), ('plans.md', 0.43), ('regions.md', 0.11)]
```

For the refund question, plain top-5 returns the archived policy (0.75), the current policy (0.70), the draft (0.57), a changelog chunk (0.55) and a second chunk of the current policy (0.55). With lambda 0.8, MMR keeps the same five chunks and reorders them: the second chunk of the current policy moves up to third place, ahead of the draft, because it is less similar to the first chosen chunk than the draft is. With lambda 0.5 the result is worse: the current policy (0.70) disappears from second place, and the list becomes the archive, `sla.md` (0.37), `webhooks.md` (0.15), `support.md` (0.30) and one chunk of the current policy at fifth place with 0.55. The current policy was a near-copy of the archived one in the embedding space (they differ by "14 days" against "30 days"), so MMR treated it as redundant, and then filled the slots with chunks that have little to do with the question.

That is the main lesson of the step: **MMR cannot tell a duplicate from a different version of the same page, and it will drop the page that you most need.** MMR is for corpora with real duplicates, such as overlapping windows and mirrored pages. For versions, filter by status first (Step 3). The second question shows the mild case: with lambda 0.8 the list changes little (the order of the changelog and support chunks), and with 0.5 the fifth slot goes to `regions.md` with a score of 0.11, a chunk with nothing to do with rate limits. Lower lambda values buy variety at the price of relevance.

### Step 3: a metadata filter for status

Two Brindle documents are not current: `refunds_archive.md` (replaced) and `billing_v1_DRAFT.md` (never published). The code assigns each document a status, and applies "published only" as a pre-filter by setting the score of every other chunk to -1 before ranking.

```python
STATUS = {d: "published" for d in DOCS}; STATUS["refunds_archive.md"] = "archived"; STATUS["billing_v1_DRAFT.md"] = "draft"
allowed = np.array([STATUS[d] == "published" for d, _, _ in chunks])
def top_doc(q, only_published):
    s = E @ embed([q])[0]
    if only_published: s = np.where(allowed, s, -1.0)                       # pre-filter: excluded chunks can never be returned
    i = int(np.argmax(s)); return chunks[i][0], round(float(s[i]), 3)
for q in ("How long do I have to ask for a refund?", "Within how many days is a refund paid?", "What is the refund window?", "Are usage charges refunded?"):
    print(q); print("   no filter       :", top_doc(q, False), "\n   status=published:", top_doc(q, True))
s = E @ embed(["How long do I have to ask for a refund?"])[0]
order = [int(i) for i in np.argsort(-s)]
post = [i for i in order[:3] if allowed[i]]
print("\npost-filter on the top 3 of the refund question keeps", len(post), "of 3:", [chunks[i][0] for i in post])
print("number of chunks by status:", {st: sum(1 for d, _, _ in chunks if STATUS[d] == st) for st in ("published", "archived", "draft")})
```

**Output:**

```text
How long do I have to ask for a refund?
   no filter       : ('refunds_archive.md', 0.749) 
   status=published: ('refunds.md', 0.695)
Within how many days is a refund paid?
   no filter       : ('refunds_archive.md', 0.766) 
   status=published: ('refunds.md', 0.744)
What is the refund window?
   no filter       : ('refunds_archive.md', 0.492) 
   status=published: ('changelog.md', 0.486)
Are usage charges refunded?
   no filter       : ('refunds.md', 0.543) 
   status=published: ('refunds.md', 0.543)

post-filter on the top 3 of the refund question keeps 1 of 3: ['refunds.md']
number of chunks by status: {'published': 23, 'archived': 1, 'draft': 1}
```

With the filter, the first two questions change from the archived policy to the current one: the refund window question goes from `refunds_archive.md` at 0.749 to `refunds.md` at 0.695, and the payment-time question from 0.766 to 0.744. The third question shows what a filter does and does not do. "What is the refund window?" went from the archive (0.492) to `changelog.md` (0.486), not to `refunds.md`: the current policy page never uses the word "window", while the changelog line says "the refund window changed from 30 days to 14 days". The changelog chunk does contain the answer, so this is a good outcome by luck of wording, but it is a history line and not the policy, and nothing in the score says which kind of page you got. The filter removed the stale page; what came next was decided by the wording of the question. If the changelog had said nothing useful, the filtered search would still have returned its best-scoring chunk, because top-k always returns something (Program 1). The fourth question was not affected, as it should not be.

The last two lines are about post-filtering. The top 3 of the refund question were the archive, the current policy and the draft, so a post-filter on "published" kept 1 of 3 results. On a corpus of 25 chunks with 2 unpublished, that is a small cost; Program 3 and Step 6 show what the same operation does at larger scale and smaller shares.

### Step 4: the query instruction and the scale of the scores

`bge-small-en-v1.5` has a documented option: a short instruction can be put in front of a query. Its model card (read from the local copy of the card) says that for the v1.5 models "no instruction only has a slight degradation in retrieval performance", that the instruction is recommended for short queries against long passages, that passages never get it, and that the best setting is "choosing the setting that achieves better performance on your task". The code tests that on our 16 questions and also prints the score ranges, because a floor chosen for one model does not carry over to another.

```python
from sentence_transformers import SentenceTransformer
BGE = "Represent this sentence for searching relevant passages: "
qs = [q for q, _, _ in QA]
def evaluate(name, model, prefix):
    Ec = model.encode(texts, normalize_embeddings=True); Qv = model.encode([prefix + q for q in qs], normalize_embeddings=True)
    gold = ans = 0; scores = []
    for (q, g, acc), qv in zip(QA, Qv):
        i = topk(qv, Ec, 1)[0]; gold += chunks[i[0]][0] == g; ans += chunks[i[0]][0] == g and graded(chunks[i[0]][2], acc); scores.append(i[1])
    off = [topk(model.encode([prefix + o], normalize_embeddings=True)[0], Ec, 1)[0][1] for o in OFF[:4]]
    print(f"{name:<34} gold doc@1 {gold}/16, answer chunk@1 {ans}/16, answerable best scores {min(scores):.2f}-{max(scores):.2f}, off-topic best {min(off):.2f}-{max(off):.2f}")
evaluate("MiniLM, plain query", model(), "")
bge = SentenceTransformer("BAAI/bge-small-en-v1.5")
evaluate("bge-small-en-v1.5, plain query", bge, "")
evaluate("bge-small-en-v1.5, with instruction", bge, BGE)
```

**Output:**

```text
MiniLM, plain query                gold doc@1 15/16, answer chunk@1 12/16, answerable best scores 0.44-0.82, off-topic best 0.09-0.18
bge-small-en-v1.5, plain query     gold doc@1 15/16, answer chunk@1 13/16, answerable best scores 0.69-0.89, off-topic best 0.45-0.49
bge-small-en-v1.5, with instruction gold doc@1 15/16, answer chunk@1 13/16, answerable best scores 0.67-0.88, off-topic best 0.42-0.46
```

MiniLM and `bge-small-en-v1.5` found the right document first for 15 of 16 questions, and the answer chunk first for 12 and 13 of 16; the instruction made no difference in hits on these 16 questions (13 of 16 with and without), which agrees with the model card's statement that the v1.5 models degrade only slightly without it. The scores are where they differ. MiniLM's answerable questions had best scores of 0.44 to 0.82 and the off-topic ones 0.09 to 0.18. For `bge` the answerable range is 0.69 to 0.89 without the instruction and 0.67 to 0.88 with it, while the unrelated questions scored 0.45 to 0.49 and 0.42 to 0.46. So a floor of 0.30, which works for MiniLM, would let all four unrelated questions through when `bge` is used, and a floor for `bge` has to sit between about 0.49 and 0.69. The gap is still there (about 0.20 against 0.26 for MiniLM) but it is in a different place. The instruction lowered every score slightly here; without a test of your own you cannot say whether it helps on your questions, and the card says the same.

### Step 5: exact search against an HNSW index, on real paragraphs

The corpus is every paragraph of 40 or more words in the lesson files of tracks 00 to 07 of this course: 2,000 of them are indexed and 200 other paragraphs, cut to their first 25 words, are the held-out queries. Exact search is a flat inner-product index; HNSW has M = 32 and efConstruction = 200. Recall is the share of the exact top 10 that HNSW also returns.

```python
import glob, re, time, faiss
paths = sorted(glob.glob("content/genai/0[0-7]-*/*/README.md"))
paras = []
for p in paths:
    for para in re.split(r"\n\s*\n", open(p, encoding="utf8").read()):
        para = " ".join(para.split())
        if len(para.split()) >= 40 and not para.startswith(("|", "```", "-", "<")): paras.append(para)
rng = np.random.RandomState(0); idx = rng.permutation(len(paras))[:2200]
docs = [paras[i] for i in idx[:2000]]; queries = [" ".join(paras[i].split()[:25]) for i in idx[2000:]]    # held-out: 200 queries are never in the index
print(len(paths), "lesson files,", len(paras), "paragraphs of 40+ words; index", len(docs), "paragraphs; 200 held-out queries")
t = time.time(); D = embed(docs); Qm = embed(queries); print(f"embedding took {time.time() - t:.0f} s for {len(docs) + len(queries)} texts on a shared CPU")
d = D.shape[1]; flat = faiss.IndexFlatIP(d); flat.add(D)
t = time.time(); _, exact = flat.search(Qm, 10); t_exact = (time.time() - t) / len(Qm) * 1000
hn = faiss.IndexHNSWFlat(d, 32, faiss.METRIC_INNER_PRODUCT); hn.hnsw.efConstruction = 200
t = time.time(); hn.add(D); print(f"HNSW build, M=32, efConstruction=200: {time.time() - t:.1f} s")
print(f"exact scan: {t_exact:.2f} ms per query")
print(f"{'efSearch':>9} {'recall@10 vs exact':>20} {'ms per query':>13}")
for ef in (1, 4, 16, 64, 256):
    hn.hnsw.efSearch = ef; t = time.time(); _, got = hn.search(Qm, 10); ms = (time.time() - t) / len(Qm) * 1000
    print(f"{ef:>9} {np.mean([len(set(a) & set(b)) / 10 for a, b in zip(exact, got)]):>20.3f} {ms:>13.2f}")
```

**Output:**

```text
139 lesson files, 6682 paragraphs of 40+ words; index 2000 paragraphs; 200 held-out queries
embedding took 163 s for 2200 texts on a shared CPU
HNSW build, M=32, efConstruction=200: 1.2 s
exact scan: 0.60 ms per query
 efSearch   recall@10 vs exact  ms per query
        1                0.477          0.05
        4                0.787          0.02
       16                0.962          0.02
       64                1.000          0.02
      256                1.000          0.08
```

The lesson files give 6,682 paragraphs of 40 words or more; 2,000 were indexed and 200 held out as queries. Embedding the 2,200 texts took 163 s on the shared CPU (96 s in an earlier run of the same code), which is why index builds belong in the ingestion job and not in the query path. HNSW built in 1.2 s. At `efSearch` 1 the index found 0.477 of the exact top 10, at 4 it found 0.787, at 16 it found 0.962, and at 64 and 256 it found all of them (recall 1.000). So the recall of an approximate index is a setting, and the default is not always enough: a value of 16 here loses 4% of the true top 10.

Do not read the timings as a comparison. On 2,000 vectors an exact scan took 0.60 ms per query in this run and 0.17 ms in the earlier one (the batch of 200 queries was timed as a whole, on a shared machine), and the HNSW search took 0.02 to 0.08 ms. Both are negligible, and at this size the sensible choice is the exact scan, which has no recall to tune. The recall figures are the finding; the size at which HNSW pays for its tuning is much larger, and Track 08, Lesson 13 covers the trade-off. The queries were the first 25 words of other paragraphs of the same course, so they are easier than real user questions, and recall at a given `efSearch` on your data may be lower.

### Step 6: a filtered HNSW search against the exact filtered answer

A constructed tenant is a random share of the 2,000 paragraphs. FAISS accepts an id selector in the search parameters, so the HNSW search can be told which vectors are allowed. The code compares its top 10 with the exact top 10 computed among the allowed vectors only, at three tenant sizes and three values of `efSearch`.

```python
rng = np.random.RandomState(1)
print(f"{'share of the index':>19} {'vectors allowed':>16} {'recall@10, efSearch 16':>23} {'efSearch 64':>12} {'efSearch 256':>13} {'results returned (64)':>22}")
for p in (0.50, 0.10, 0.01):
    allowed = np.where(rng.rand(len(D)) < p)[0].astype("int64")                  # a constructed tenant: a random p of the paragraphs
    sel = faiss.IDSelectorBatch(allowed)
    exact_f = allowed[np.argsort(-(Qm @ D[allowed].T), axis=1)[:, :10]]
    row = []
    for ef in (16, 64, 256):
        params = faiss.SearchParametersHNSW(); params.sel = sel; params.efSearch = ef
        _, got = hn.search(Qm, 10, params=params)
        row.append((np.mean([len(set(a.tolist()) & set(b.tolist())) / 10 for a, b in zip(exact_f, got)]), float(np.mean((got >= 0).sum(1)))))
    print(f"{p:>19.0%} {len(allowed):>16} {row[0][0]:>23.3f} {row[1][0]:>12.3f} {row[2][0]:>13.3f} {row[1][1]:>22.1f}")
```

**Output:**

```text
 share of the index  vectors allowed  recall@10, efSearch 16  efSearch 64  efSearch 256  results returned (64)
                50%              965                   0.931        0.998         1.000                   10.0
                10%              191                   0.743        0.971         1.000                   10.0
                 1%               24                   0.296        0.644         0.960                    8.1
```

With 50% of the index allowed (965 vectors), filtered HNSW found 0.931 of the exact filtered top 10 at `efSearch` 16, 0.998 at 64 and 1.000 at 256. With 10% allowed (191 vectors) the figures were 0.743, 0.971 and 1.000. With 1% allowed, just 24 vectors, recall was 0.296 at 16, 0.644 at 64 and 0.960 at 256, and at 64 the search returned only 8.1 results on average out of the 10 asked for, although 24 vectors were allowed. The smaller the allowed set, the further the graph walk has to go through vectors it must discard, and the more candidates it needs to keep (a larger `efSearch`) to find the allowed ones. At the smallest filter the default setting returns fewer results than requested and misses most of the true neighbours; the same shape as post-filtering, milder, and with a remedy.

For an allowed set of 24 vectors the remedy is not a larger `efSearch`. An exact scan of 24 vectors is trivial and has recall 1.000 by definition, so the planner described in Section 6 (count the allowed vectors, scan exactly when there are few) would have given the right answer at no cost. The allowed sets here are random subsets, which is the easy case for a graph index: a tenant whose paragraphs are all on one topic forms a cluster, and the behaviour may differ. This is one index type in one library at one size, and the way to apply it is to repeat the test with your engine and your smallest filter.

---

## 6. Going Deeper: Filters, Fallbacks and What Else Moves the Numbers

**Filtered search in graph indexes.** The ACORN paper (Patel, Kraft, Guestrin and Zaharia, 2024; its abstract was read for this lesson) addresses hybrid search, which combines vector similarity with structured attributes, and states that existing approaches either perform poorly or support only a narrow set of filters. Its method extends HNSW with "predicate subgraph traversal" and reports 2 to 1,000 times higher throughput at a fixed recall on its benchmarks. This lesson did not run ACORN, and what Step 6 measured is a different, simpler thing: FAISS's id selector on a standard HNSW graph. The practical reading is that filtered graph search is an area where engines differ, so test your engine with your smallest filter at the `efSearch` you plan to use, and compare with an exact scan of the allowed vectors, which is cheap when the allowed set is small.

**Exact scan as a fallback.** When the allowed set is small enough, ranking it exactly costs little and removes the approximation. Where the line sits depends on the machine and the dimension: Step 5 measured the cost of an exact scan on 2,000 vectors, and you should measure it at your sizes. A planner that counts the allowed vectors first and chooses between an exact scan and a graph search is a common design; Track 08 covers the indexes.

**Permissions are not a ranking feature.** The filter must come from the server's knowledge of who the caller is, never from the request body or from an argument a language model produced for a tool call, because both can be influenced by the very text the system retrieves. Two consequences follow. A cache of retrieval results must be keyed by the filter as well as by the query, or one caller's chunks are served to another. And a test for isolation should try to *break* it: ask as tenant A for text that only tenant B has and require an empty result.

**How many chunks to take.** Lesson 01 measured the answer rate and the prompt size at k of 1, 3 and 6 on this corpus: 11, 13 and 14 of 16 questions answered, with mean prompts of 110, 211 and 367 tokens. More chunks help until the extra ones are noise, and they cost prompt tokens at every call. The retrieval step is the place to retrieve generously (a candidate pool) and cut later; Lesson 09 adds a reranker for the cut. Liu and colleagues' "Lost in the Middle" paper (its abstract was read) reports that models use information at the start and end of a long context better than in the middle; Lesson 00 tested a small version of this on one 0.5B model and did not see an effect, so treat position effects as something to test on your own model.

**Scores are not probabilities.** A cosine of 0.5 does not mean "50% likely to be relevant". It is a distance between two points of one model's space, and Step 4 shows that two models give different ranges on the same questions. Use scores to order and, with a floor calibrated on labelled answerable and unanswerable questions, to refuse; do not compare them across models or treat them as confidence.

**Small chunks to large context.** Small chunks match precisely and read poorly. A common pattern is to search over small chunks, then replace each hit with its parent section (or add its neighbours) before building the prompt, deduplicating when several hits share a parent. Lesson 10 covers context assembly.

---

## 7. Hands-On Lab: Find Your Own Floor and Break Your Own Filter

**Goal.** By the end you will have chosen a score floor from your own labelled questions and tested a filter with the smallest tenant you have.

**Setup.** Steps 1 and 2 use Programs 1 and 3 (Run button). Steps 3 and 4 use the code of Section 5.

### Step 1: move the floor

In Program 1, change `floor=0.25` to 0.45 and run it. Predict before you run which questions are refused.

### Change one thing and predict

With the floor at 0.45, **predict** the output for the refund question and for the rate-limit question.

<details>
<summary>Answer</summary>

The refund question's best score is 0.38, below 0.45, so it is refused: nothing is kept, although the corpus can answer it. The rate-limit question's best score is 0.61, above 0.45, so `limits.md` is still kept. The football question stays refused. A floor that is too high converts an answerable question into a refusal, which is also a failure (the user is told there is no answer), and the answer is to choose the floor between the lowest score of answerable questions and the highest of unanswerable ones, as Step 1 of Section 5 does with real embeddings, and not to pick a round number.
</details>

### Step 2: break the filter

In Program 3, change the smallest tenant's share to 0.2% (`"tenant_c": 0.002`) and run it. How many vectors does the tenant own, and what happens to the pre-filter's promise to return 10 results?

### Step 3: a duplicate-heavy corpus

In Program 2, add two more near-copies of `A1` and run MMR with lambda 0.7. How does the top 3 change, and what does that say about choosing lambda for a corpus with many versions of each page?

### Step 4: label your own questions

Write 20 questions for a corpus you have, 5 of which the corpus cannot answer, and find the rank of the right chunk for each of the others (by hand, using Step 1 of Section 5 as the template). Compute hit@1, hit@5 and MRR, and choose a floor.

### Stretch

Add a metadata filter to Step 1 so that the search runs only among chunks of one document, and show that the best score of an off-topic question changes. No solution is given.

### What you should have noticed

The refusal rule has to be calibrated on both kinds of question, because a floor that refuses everything off-topic may also refuse hard but answerable questions. The filter's failure is not visible in any single answer: it appears when you test the smallest allowed set. And none of the measurements needed a language model.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: One customer's assistant keeps saying it has no information.</b></summary>

**Situation.** Most customers get answers. One small customer's assistant answers "I don't have information" for questions whose answers are in their documents.

**Question.** What do you check first?

**Answer.** Run the query as that customer with the filter inside the search and count the results; then run it with the filter applied after a top-k. If the count differs, the system is filtering after the search and the small customer's share of the index is starving it (Program 3: 0.12 results of 10 at a 1% share). Move the filter into the search or into a per-tenant partition, and add the smallest tenant to the retrieval tests.
</details>

<details>
<summary><b>Checkpoint 2: The assistant answers questions the corpus cannot answer.</b></summary>

**Situation.** Questions about prices or people that appear nowhere in the documents get confident answers made of nearby facts.

**Question.** What do you check, and what can a score floor not do?

**Answer.** Look at the best scores of those questions. If they sit near the scores of answerable questions (Step 1: the on-topic questions with no answer scored higher than the off-topic ones), a floor cannot separate them without refusing answerable questions; retrieval alone cannot tell "related" from "answers the question". Combine the floor with a prompt that requires the answer to be quoted from the context, an answerability check on the retrieved text, or a reranker (Lesson 09), and measure the refusal rate on both kinds of question.
</details>

<details>
<summary><b>Checkpoint 3: After switching the embedding model, answers get worse or the floor refuses everything.</b></summary>

**Situation.** The team replaced the embedding model, re-embedded the corpus, and kept the old floor.

**Question.** What is wrong?

**Answer.** The floor is a number on one model's scale. Step 4 measured different ranges for two models on the same questions, so a floor chosen for one is too high or too low for the other. Recalibrate on labelled answerable and unanswerable questions every time the model, the chunking or the corpus changes, store the floor with the index metadata of Lesson 02, and test the query instruction the model recommends.
</details>

---

## Key takeaways

- **What does top-k guarantee?** Only that k results come back; whether any is an answer needs a floor and a drop-off calibrated on your own scores, as in Program 1 and Step 1.
- **Why filter before ranking?** A post-filter keeps about k times the tenant's share of the results: 5.11, 1.00 and 0.12 of 10 for shares of 50%, 10% and 1% in Program 3, while a pre-filter returns 10.
- **How do you pick a score floor?** Between the lowest best-score of answerable questions and the highest of unanswerable ones, from labelled data, and again whenever the model, the chunking or the corpus changes.
- **Can a floor catch every unanswerable question?** No: questions that sound on topic can score higher than answerable ones, so it needs help from prompts, answerability checks or reranking.
- **What does MMR do?** It trades relevance for variety by penalising a candidate for being close to one already chosen; lambda sets the trade, and too low a lambda picks loosely related chunks.
- **How do you measure retrieval alone?** With hit rate at k and MRR on labelled questions, which need no language model.
- **Does an HNSW index return the exact answer?** Not necessarily: recall depends on `efSearch`, and filtered search needs its own test at the smallest filter.
- **What can a metadata filter do that a score cannot?** Separate a current document from an archived one that says something else; Step 3 removed the archived refund policy from the answer.

## Glossary: terms in one line

- **top-k**: the k chunks with the highest scores for a query.
- **score floor**: the minimum best score below which the system refuses to answer.
- **drop-off**: a rule that keeps a result only if its score is close enough to the best one.
- **MMR (maximal marginal relevance)**: a selection rule that penalises similarity to chunks already chosen.
- **hit rate at k**: the share of questions whose right chunk is in the top k.
- **MRR (mean reciprocal rank)**: the average of 1 divided by the rank of the first right chunk.
- **pre-filter / post-filter**: restricting the candidates before the search, or removing results after it.
- **selectivity**: the share of the index that a filter allows.
- **recall (of an approximate index)**: the share of the exact top k that the index returns.
- **efSearch**: the HNSW setting for how many candidates the graph search keeps; larger is slower and more accurate.

---

## Further Reading & Sources

These were opened for this lesson (2026-12-26): the abstract of the ACORN paper on arXiv, the abstract of "Lost in the Middle" (read for Lesson 00), and the model card of `BAAI/bge-small-en-v1.5` from its local copy. FAISS and `numpy` behaviour is reported as observed in the runs above, and the FAISS documentation was not read for this lesson.

- [ACORN: Performant and Predicate-Agnostic Search Over Vector Embeddings and Structured Data (Patel, Kraft, Guestrin, Zaharia, 2024)](https://arxiv.org/abs/2403.04871) - filtered HNSW search; abstract read.
- [BAAI/bge-small-en-v1.5 model card](https://huggingface.co/BAAI/bge-small-en-v1.5) - the query instruction and when to use it.
- [Liu et al., Lost in the Middle: How Language Models Use Long Contexts](https://arxiv.org/abs/2307.03172) - abstract read; position of information in a long context.
- Related lessons: [Lesson 01: Naive RAG end to end](../01-naive-rag-end-to-end/README.md), [Track 08, Lesson 13: Exact vs. approximate search](../../08-embeddings-and-vector-databases/13-exact-vs-approximate-search/README.md), [Track 08, Lesson 14: HNSW explained](../../08-embeddings-and-vector-databases/14-hnsw-explained/README.md) and [Track 08, Lesson 16: Metadata filtering and hybrid queries](../../08-embeddings-and-vector-databases/16-metadata-filtering-and-hybrid-queries/README.md).

---

## Next

Continue to **[06-keyword-search-and-bm25](../06-keyword-search-and-bm25/README.md)** to see what an exact-word search finds that embeddings miss, and the reverse.
