# Query Rewriting and Expansion

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Query Rewriting:**
> **A rewrite is a second system that guesses, so it must earn its place on measured questions. Rewrite when the question cannot be understood without something the retriever does not have (the earlier turns of a conversation), be careful when a model adds words (hypothetical answers, extra queries), and never let a rewrite touch an exact string the user typed on purpose.** In the runs below a 0.5B model's expansions lowered retrieval quality on a scientific benchmark, its conversational rewrites often just repeated the previous question, and a plain concatenation of the last question and the follow-up beat both on the easy cases and failed completely on the hard ones.

---

After this lesson you can name the gaps between what a user types and what an index contains (words, context, compound questions), apply and measure the standard repairs (pseudo-relevance feedback, a hypothetical answer, several generated queries fused with RRF, a standalone rewrite of a follow-up), say what each costs in model calls and latency, read a table in which a small model's rewrites hurt and explain why that does not settle the question for a larger model, and put a guard in front of the rewriter so that error codes, plan codes and gene names pass through untouched. The retrieval data are BEIR **SciFact** (the same 5,183 abstracts and 300 test claims as Lessons 06 and 07), the constructed Brindle Cloud documents of Lesson 01, and ten plus three constructed conversations. Every number was produced on this machine on 2026-12-26. The generator is `Qwen/Qwen2.5-0.5B-Instruct`, which is far weaker than a hosted model, so every result about rewriting quality is a result about a small model.

## 1. The question this lesson answers

Lessons 06 and 07 improved how the index is searched. This lesson improves what is searched *for*. The text a user types is often a poor query: it uses other words than the documents ("car" against "automobile"), it assumes the conversation ("and for the legacy one?"), or it packs several questions into one. A rewriting stage sits between the user and the legs of Lesson 07 and tries to repair that. Which repairs exist, what does each assume, what do they cost at query time, which of them improved retrieval in a real run and which made it worse, and what should the stage refuse to touch?

---

## 2. Visual Mental Models: Four Repairs and One Guard

### Where rewriting sits

```mermaid
flowchart TD
    U["User message and conversation"] --> G{"Guard: exact strings or a clear standalone question?"}
    G -- "yes, skip" --> R["Retrieval legs"]
    G -- "no" --> W["Rewriter: standalone, expand, or split"]
    W --> R
    R --> M["Merge and rerank"]
```

The guard decides whether a rewrite is allowed at all. The rewriter is one model call (sometimes several) before retrieval, so everything it costs is added to every query that passes through it.

### The four standard repairs

```mermaid
flowchart TD
    A["Standalone rewrite: put the missing context into the question"] --> X["Follow-ups such as: and for the legacy one?"]
    B["Hypothetical answer, HyDE: write a passage and search with it"] --> Y["Questions whose words differ from the documents"]
    C["Multi-query: write several phrasings and fuse their results"] --> Z["Ambiguous or broad questions"]
    D["Step back or split: ask a more general or smaller question"] --> V["Compound or reasoning questions"]
```

A fifth repair needs no model: **pseudo-relevance feedback** takes the best terms of the first-pass top results and adds them to the query. It is an old idea (the "RM3" family is a well-known variant) and a useful control: if a model-based expansion cannot beat it, the model was not needed.

### Why expansion can hurt

```mermaid
flowchart TD
    Q["Query: jaguar"] --> E["Expansion adds words"]
    E --> A["Right sense: animal, jungle"]
    E --> B["Wrong sense: car, vehicle"]
    A --> C["Better ranking"]
    B --> D["Query drift: the new words outvote the user's"]
```

Added words are guesses. A guess in the right direction fills a vocabulary gap, and a guess in the wrong direction pulls in documents about the guess. The user's own words are the only evidence you have, so expansion terms should weigh less than they do, and the evaluation has to count claims that got worse, not only the average.

---

## 3. Worked Example: Eight Documents and Two Queries

> [!NOTE]
> **A constructed scenario, not a real incident.** The eight one-line documents are made up. The BM25 scoring is the real function of Lesson 06 with a weight per query term, and Program 1 recomputes everything below.

**Setup.** Documents `d1`, `d2`, `d3`, `d7` and `d8` are about motor cars, but only `d2`, `d7` and `d8` use the word "car"; `d1` says "automobile" and `d3` says "vehicle". Document `d6` is about the animal jaguar and `d7` is about a Jaguar car.

**Query 1: `car`.** Plain BM25 returns `d2`, `d7`, `d8` and stops: three of the five relevant documents. Adding the synonyms "automobile" and "vehicle" at weight 0.5 returns `d2`, `d3`, `d1`, `d7`: the two missing documents arrive and four of the five relevant ones are in the top four (`d8` fell out of the top four to make room). Pseudo-relevance feedback from the single best result (`d2`, "a car dealer sells used cars") adds `dealer`, `sells`, `used`, `cars`, none of which the missing documents contain, and changes nothing. Feedback can only borrow vocabulary from documents that already matched.

**Query 2: `jaguar`.** Plain BM25 puts the car `d7` first and the animal `d6` second. Expanding with the same style of synonyms ("car", "vehicle") makes it worse: `d7` stays first and two more car documents enter the list. Expanding with the right sense ("animal", "jungle") puts `d6` first.

**What goes wrong, and the fix.** The same mechanism produced both the gain on query 1 and the loss on query 2, and nothing in the mechanism told them apart: whether the added words help depends on whether they match what the user meant. The check that catches this is to evaluate on queries with known answers and to count the queries that got worse. Section 5 does both on a real benchmark, and Section 5, Step 5 shows what happens to the identifier-shaped queries.

---

## 4. Runnable Python Example: Expansion by Hand and by Feedback

### Program 1: the worked example, recomputed

Standard library only, so the Run button works. It is BM25 with a weight per query term.

```python
import math, re
from collections import Counter

# CONSTRUCTED: eight one-line documents. Some say "car", some say the same thing in other words.
docs = {
    "d1": "the automobile recall affects the brake pedals",
    "d2": "a car dealer sells used cars",
    "d3": "the vehicle manual explains the engine",
    "d4": "apple pie recipe with cinnamon",
    "d5": "the apple stock price rose after earnings",
    "d6": "the jaguar lives in the jungle and hunts at night",
    "d7": "the new jaguar sedan has a car engine",
    "d8": "a car needs an engine and brake pedals",
}
tok = lambda s: re.findall(r"[a-z]+", s.lower())
toks = {d: tok(t) for d, t in docs.items()}
N = len(docs); avgdl = sum(map(len, toks.values())) / N

def search(weighted_query, k1=1.2, b=0.75):
    """BM25 where each query term has its own weight (1.0 for the user's words)."""
    score = Counter()
    for term, w in weighted_query.items():
        df = sum(term in t for t in toks.values())
        if not df:
            continue
        idf = math.log(1 + (N - df + 0.5) / (df + 0.5))
        for d, t in toks.items():
            tf = t.count(term)
            if tf:
                score[d] += w * idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * len(t) / avgdl))
    return [d for d, _ in score.most_common()]

def report(label, query, relevant):
    ranked = search(query)[:4]
    ranks = [ranked.index(d) + 1 if d in ranked else None for d in sorted(relevant)]
    print(f"{label:<46} top 4 {ranked!s:<26} first is relevant: {ranked[0] in relevant!s:<6} relevant in top 4: {sum(r is not None for r in ranks)} of {len(relevant)}")

cars = {"d1", "d2", "d3", "d7", "d8"}          # everything about motor cars
print("user query: car   (relevant: documents about motor cars)")
report("plain query", {"car": 1}, cars)
report("+ synonyms automobile, vehicle (weight 0.5)", {"car": 1, "automobile": .5, "vehicle": .5}, cars)
report("+ pseudo-relevance feedback (top 1 doc)", {"car": 1, **{t: .5 for t in toks[search({"car": 1})[0]] if t not in ("a", "the")}}, cars)

animals = {"d6"}
print("\nuser query: jaguar   (relevant: the animal)")
report("plain query", {"jaguar": 1}, animals)
report("+ the same synonym style: car, vehicle (0.5)", {"jaguar": 1, "car": .5, "vehicle": .5}, animals)
report("+ the right sense: animal, jungle (0.5)", {"jaguar": 1, "animal": .5, "jungle": .5}, animals)
```

**Output:**

```text
user query: car   (relevant: documents about motor cars)
plain query                                    top 4 ['d2', 'd7', 'd8']         first is relevant: True   relevant in top 4: 3 of 5
+ synonyms automobile, vehicle (weight 0.5)    top 4 ['d2', 'd3', 'd1', 'd7']   first is relevant: True   relevant in top 4: 4 of 5
+ pseudo-relevance feedback (top 1 doc)        top 4 ['d2', 'd7', 'd8']         first is relevant: True   relevant in top 4: 3 of 5

user query: jaguar   (relevant: the animal)
plain query                                    top 4 ['d7', 'd6']               first is relevant: False  relevant in top 4: 1 of 1
+ the same synonym style: car, vehicle (0.5)   top 4 ['d7', 'd6', 'd3', 'd2']   first is relevant: False  relevant in top 4: 1 of 1
+ the right sense: animal, jungle (0.5)        top 4 ['d6', 'd7']               first is relevant: True   relevant in top 4: 1 of 1
```

The first three lines are the car query: plain, with synonyms, with feedback. The last three are the jaguar query: plain, with the wrong-sense expansion, with the right-sense expansion. Note that "first is relevant" is `False` for the plain jaguar query: BM25 alone already prefers the car document, because `d7` says "jaguar" once in a shorter text.

### Program 2: pseudo-relevance feedback as a function

This is the model-free expansion. It needs `bm25.py` and `scifact.py` of Lessons 06 and 07, so it is a plain block. `weighted_search` is BM25 with a weight per term; `feedback_terms` takes the top `docs` results of the user's own words, scores every other term by its frequency in those documents times its idf, and returns the best `terms` of them.

```python
import math
from collections import defaultdict
from scifact import load, evaluate
from bm25 import BM25, words

corpus, queries, qrels = load()
idx = BM25(corpus)

def weighted_search(weights, k=100):
    """BM25 with a weight per query term, so expansion terms can count for less than the user's own words."""
    score = defaultdict(float)
    for term, w in weights.items():
        idf = idx.idf(term)
        for d, tf in idx.postings.get(term, ()):
            norm = idx.k1 * (1 - idx.b + idx.b * idx.length[d] / idx.avgdl)
            score[d] += w * idf * tf * (idx.k1 + 1) / (tf + norm)
    return [d for d, _ in sorted(score.items(), key=lambda x: (-x[1], x[0]))[:k]]

def feedback_terms(query, docs=5, terms=10):
    """Pseudo-relevance feedback: take the best terms of the top `docs` results as extra query words."""
    own = set(words(query))
    top = weighted_search({t: 1.0 for t in own}, docs)
    weight = defaultdict(float)
    for d in top:
        toks = idx.tokenize(corpus[d])
        for t in set(toks):
            if t not in own:
                weight[t] += toks.count(t) / len(toks) * idx.idf(t)
    return sorted(weight, key=lambda t: -weight[t])[:terms]

def run(docs, terms, w):
    out = {}
    for q, text in queries.items():
        weights = {t: 1.0 for t in set(words(text))}
        if terms:
            weights.update({t: w for t in feedback_terms(text, docs, terms)})
        out[q] = weighted_search(weights)
    return evaluate(out, qrels)

print(f"{'setting':<40}{'nDCG@10':>9}{'R@10':>8}{'R@100':>8}")
e = run(0, 0, 0)
print(f"{'no expansion':<40}{e['ndcg@10']:>9.3f}{e['recall@10']:>8.3f}{e['recall@100']:>8.3f}")
for docs, terms, w in ((3, 5, 0.5), (3, 10, 0.5), (3, 20, 0.5), (10, 10, 0.5), (3, 10, 0.25), (3, 10, 1.0), (3, 10, 0.1), (3, 10, 0.05)):
    e = run(docs, terms, w)
    print(f"{f'top {docs} docs, {terms} terms, weight {w}':<40}{e['ndcg@10']:>9.3f}{e['recall@10']:>8.3f}{e['recall@100']:>8.3f}", flush=True)
sample = list(queries.values())[2]
print("\nexample claim:", sample)
print("terms added from the top 3 results:", feedback_terms(sample, 3, 10))
```

The next section runs it.

### Program 3: asking a small model to rewrite

Save this as `rewrite.py`. It loads `Qwen/Qwen2.5-0.5B-Instruct` with `transformers` (needs `torch`), pads on the left so a batch of prompts can be generated together, uses greedy decoding, and sets `repetition_penalty=1.0` explicitly: the model's own `generation_config.json` ships 1.1, which would otherwise change the text of every rewrite.

```python
"""Ask Qwen2.5-0.5B-Instruct (greedy, CPU) to rewrite or expand a batch of queries."""
import time, torch
from transformers import AutoTokenizer, AutoModelForCausalLM

torch.set_num_threads(8)
NAME = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME, padding_side="left")
lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()

def generate(prompts, max_new=80, batch=20, system="You are a helpful assistant."):
    """Greedy decoding with repetition_penalty set explicitly to 1.0 (the model's own config ships 1.1)."""
    out = []
    for i in range(0, len(prompts), batch):
        msgs = [[{"role": "system", "content": system}, {"role": "user", "content": p}] for p in prompts[i:i + batch]]
        enc = tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt", return_dict=True, padding=True)
        with torch.no_grad():
            ids = lm.generate(**enc, max_new_tokens=max_new, do_sample=False, repetition_penalty=1.0)
        out += [tok.decode(row[enc["input_ids"].shape[1]:], skip_special_tokens=True).strip() for row in ids]
    return out
```

---

## 5. Practical CLI Workflows: Rewriting on a Real Benchmark

These ran on this machine on 2026-12-26 with Python 3.13.14, `torch` 2.16.0 (CPU build), `transformers` 5.27.1, `sentence-transformers` 6.3.0 and `numpy` 2.5.5. The models are `Qwen/Qwen2.5-0.5B-Instruct` (generation) and `sentence-transformers/all-MiniLM-L6-v2` (embeddings). They need those libraries and the files of Lessons 06 and 07, so they are plain blocks. A 0.5B model is much weaker than the models the papers cited below used, so read every table as "what a small model does", not "what rewriting does".

### Step 1: expansion with no model at all

Program 2, run over the 300 SciFact test claims, for eight settings of feedback documents, number of added terms and the weight of those terms. The last lines show the terms it added to one claim.

```text
setting                                   nDCG@10    R@10   R@100
no expansion                                0.660   0.788   0.886
top 3 docs, 5 terms, weight 0.5             0.622   0.795   0.900
top 3 docs, 10 terms, weight 0.5            0.604   0.805   0.915
top 3 docs, 20 terms, weight 0.5            0.598   0.805   0.911
top 10 docs, 10 terms, weight 0.5           0.578   0.801   0.911
top 3 docs, 10 terms, weight 0.25           0.640   0.803   0.908
top 3 docs, 10 terms, weight 1.0            0.549   0.771   0.895
top 3 docs, 10 terms, weight 0.1            0.664   0.802   0.904
top 3 docs, 10 terms, weight 0.05           0.669   0.798   0.898

example claim: 1/2000 in UK have abnormal PrP positivity.
terms added from the top 3 results: ['prion', 'vcjd', 'adam10', 'prnp', 'appendix', '129', 'archived', 'blot', 'immunohistochemistry', 'shedding']
```

Without expansion BM25 scores nDCG@10 of 0.660 and recall@100 of 0.886. At a weight of 0.25 or more for the added terms every setting **lowers** nDCG@10 (to between 0.549 and 0.640) and **raises** recall@100 (to between 0.895 and 0.915), and the two move with the weight: at 0.25 the loss is 0.020 and the gain 0.022; at 1.0 (added words count as much as the user's) the loss is 0.111 and the gain only 0.009. More feedback documents hurt too (10 documents give 0.578 against 0.604 for 3). Only the two smallest weights improved both numbers: at 0.1 nDCG@10 is 0.664 and recall@100 0.904, at 0.05 they are 0.669 and 0.898, gains of 0.004 and 0.009 in nDCG@10 that are at the edge of what 300 claims can resolve. For the claim "1/2000 in UK have abnormal PrP positivity" the added terms are `prion`, `vcjd`, `adam10`, `prnp`, `appendix`, `129`, `archived`, `blot`, `immunohistochemistry`, `shedding`: the first four are the vocabulary a reader would add (the claim is about prion disease), the rest are what the top three abstracts happened to mention. Feedback widens the net, so recall at depth rises, and a heavy weight blurs the top of the list, so precision at rank 10 falls. Whether that trade is worth it depends on what follows: a reranker (Lesson 09) can sort a wider pool, and nothing sorts it for you otherwise.

### Step 2: what the small model writes

Program 3 was used on the first 100 test claims with two prompts: "write a short passage (two or three sentences) from a scientific abstract that would help verify or refute this claim" (up to 70 new tokens) and "write three different search queries, one per line, that would help find scientific papers about this claim" (up to 60). The generation took this long on this machine, with other jobs running (the same prompts took 469 s and 112 s in an earlier attempt, so treat the seconds as a measure of a shared CPU):

```text
hyde: 100 prompts, max 70 new tokens each, 95 s in total on this machine, 0.9 s per claim
multi: 100 prompts, max 60 new tokens each, 440 s in total on this machine, 4.4 s per claim
```

and these are some of the outputs:

```text
a passage the model wrote (claim 4 of the 100):
  claim  : 5% of perinatal mortality is due to low birth weight.
  passage: The study found that 5% of perinatal mortality is due to low birth weight, with a prevalence of 10% in low birth weight infants. This suggests that low birth weight is a significant risk factor for perinatal mortality.

passage length in words over the 100 claims: min 14, median 42, max 65

two claims where the three queries collapsed into one:
  claim: 0-dimensional biomaterials show inductive properties.
  kept : ['0-dimensional biomaterials: Inductive properties']
  claim: Dexamethasone decreases risk of postoperative bleeding.
  kept : ['Dexamethasone and postoperative bleeding: a systematic review and meta-analysis']

one that worked as intended:
  claim: 1,000 genomes project enables mapping of genetic sequence variation consisting of rare variants with larger penetrance effects than common variants.
   - 1,000 Genomes Project: Mapping of Genetic Sequence Variation with Rare Variants
   - 1,000 Genomes Project: Genetic Sequence Variation with Larger Penetrance Effects
   - 1,000 Genomes Project: Rare Variants with
```

The passage for "5% of perinatal mortality is due to low birth weight" repeats the claim and adds "with a prevalence of 10% in low birth weight infants", a number nobody provided. That is the property the HyDE paper says to expect ("the generated document is not real, can contain factual errors") and its method is to rely on the encoder to filter such details out. The multi-query prompt produced three different queries for the genomes claim, but for two of the first claims it collapsed to one query, and the third query for the genomes claim was cut mid-sentence by the 60-token limit.

### Step 3: does it help retrieval?

For each of the 100 claims the program builds the retrieval runs below and scores them with nDCG@10, recall@10 and recall@100. "claim x5 + passage" repeats the claim five times before the passage, the BM25 recipe of the query2doc paper; "claim + passage averaged" averages the two embeddings, which is the HyDE paper's equation 8 with one generated passage instead of its N samples at temperature 0.7. The first three rows are the controls. These 100 claims are the first 100 of the 300, so they score differently from the 300 of Lessons 06 and 07 (BM25 0.717 here against 0.660 there).

```python
import json, re, numpy as np
from sentence_transformers import SentenceTransformer
from scifact import load, evaluate
from bm25 import BM25
from fusion import rrf, ranked

corpus, queries, qrels = load()
gen = json.load(open("generated.json", encoding="utf8"))
ids = gen["ids"]; sub_qrels = {q: qrels[q] for q in ids}
doc_ids = list(corpus)
D = np.load("emb_docs.npy")
bm = BM25(corpus)
model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
enc = lambda texts: model.encode(texts, normalize_embeddings=True)

def lex(text): return [d for d, _ in bm.search(text, 100)]
def dense(vec): return [doc_ids[j] for j in np.argsort(-(D @ vec))[:100]]
def fuse(*lists, k=60): return ranked(rrf(list(lists), k), 100)

claims = gen["claims"]
Qv = enc(claims)
passages = [p.replace("\n", " ") for p in gen["hyde"]]
Pv = enc(passages)
Mv = Qv + Pv; Mv /= np.linalg.norm(Mv, axis=1, keepdims=True)           # query and passage averaged, as in HyDE's equation 8 with N = 1

def parse(text, original):
    out = []
    for line in text.split("\n"):
        line = re.sub(r"^\s*(\d+[.)]|[-*])\s*", "", line).strip().strip('"').strip()
        if line and line.lower() not in [o.lower() for o in out]:
            out.append(line)
    return out[:3]
multi = [parse(m, c) for m, c in zip(gen["multi"], claims)]

runs = {}
runs["BM25, the claim"] = {q: lex(c) for q, c in zip(ids, claims)}
runs["MiniLM, the claim"] = {q: dense(Qv[i]) for i, q in enumerate(ids)}
runs["hybrid RRF, the claim"] = {q: fuse(lex(c), dense(Qv[i])) for i, (q, c) in enumerate(zip(ids, claims))}
runs["BM25, passage only"] = {q: lex(p) for q, p in zip(ids, passages)}
runs["BM25, claim x5 + passage"] = {q: lex(" ".join([c] * 5 + [p])) for q, c, p in zip(ids, claims, passages)}
runs["MiniLM, passage only"] = {q: dense(Pv[i]) for i, q in enumerate(ids)}
runs["MiniLM, claim + passage averaged"] = {q: dense(Mv[i]) for i, q in enumerate(ids)}
runs["hybrid of the two expanded legs"] = {q: fuse(lex(" ".join([c] * 5 + [p])), dense(Mv[i])) for i, (q, c, p) in enumerate(zip(ids, claims, passages))}
runs["BM25, claim + 3 queries, RRF"] = {q: fuse(lex(c), *[lex(m) for m in ms]) for q, c, ms in zip(ids, claims, multi)}
runs["MiniLM, claim + 3 queries, RRF"] = {q: fuse(dense(Qv[i]), *[dense(enc([m])[0]) for m in ms]) for i, (q, ms) in enumerate(zip(ids, multi))}
runs["hybrid, claim + 3 queries, 8 lists"] = {q: fuse(lex(c), dense(Qv[i]), *[lex(m) for m in ms], *[dense(enc([m])[0]) for m in ms]) for i, (q, c, ms) in enumerate(zip(ids, claims, multi))}

print(f"{len(ids)} claims (the first 100 of the 300 test claims)")
print(f"{'method':<38}{'nDCG@10':>9}{'R@10':>8}{'R@100':>8}")
for name, run in runs.items():
    e = evaluate(run, sub_qrels)
    print(f"{name:<38}{e['ndcg@10']:>9.3f}{e['recall@10']:>8.3f}{e['recall@100']:>8.3f}")

print(f"\ngeneration: passages {gen['hyde_seconds']:.0f} s and queries {gen['multi_seconds']:.0f} s for {len(ids)} claims on this machine (CPU, other jobs running), {(gen['hyde_seconds'] + gen['multi_seconds']) / len(ids):.1f} s per claim")
counts = [len(m) for m in multi]
print(f"queries kept after removing duplicates: {sum(c == 3 for c in counts)} claims with 3, {sum(c == 2 for c in counts)} with 2, {sum(c <= 1 for c in counts)} with 1 or none")
copies = sum(any(m.lower().rstrip('.') == c.lower().rstrip('.') for m in ms) for ms, c in zip(multi, claims))
print(f"claims for which one of the generated queries is the claim itself, word for word: {copies}")
```

**Output:**

```text
100 claims (the first 100 of the 300 test claims)
method                                  nDCG@10    R@10   R@100
BM25, the claim                           0.717   0.858   0.925
MiniLM, the claim                         0.701   0.816   0.940
hybrid RRF, the claim                     0.769   0.875   0.970
BM25, passage only                        0.593   0.760   0.902
BM25, claim x5 + passage                  0.610   0.765   0.920
MiniLM, passage only                      0.646   0.778   0.915
MiniLM, claim + passage averaged          0.706   0.838   0.935
hybrid of the two expanded legs           0.698   0.833   0.980
BM25, claim + 3 queries, RRF              0.685   0.818   0.925
MiniLM, claim + 3 queries, RRF            0.693   0.811   0.935
hybrid, claim + 3 queries, 8 lists        0.723   0.858   0.980

generation: passages 95 s and queries 440 s for 100 claims on this machine (CPU, other jobs running), 5.3 s per claim
queries kept after removing duplicates: 72 claims with 3, 24 with 2, 4 with 1 or none
claims for which one of the generated queries is the claim itself, word for word: 2
```

Read the table in three blocks.

**The controls.** On these claims BM25 scores 0.717, the embedding model 0.701 and their RRF merge 0.769, which is the Lesson 07 result again on a different subset.

**Hypothetical passages.** BM25 with the passage alone falls to 0.593 and with the claim repeated five times to 0.610, both far below 0.717. The embedding of the passage alone falls to 0.646 and the average of claim and passage ends at 0.706, no better than the claim's 0.701 (a difference of 0.005 on 100 claims is noise). The hybrid of the two expanded legs scores 0.698, below the unexpanded hybrid's 0.769, although its recall@100 is the highest in the table, 0.980 against 0.970. So the small model's passages helped candidates reach the top 100 and pushed the right ones down within it. In the HyDE paper's Table 2, with InstructGPT and a Contriever encoder, SciFact nDCG@10 is 69.1 for HyDE against 67.9 for BM25 and 64.9 for Contriever, a gain of 1.2 over BM25; a 175B-class generator and a 0.5B generator are not the same experiment, and I did not run theirs.

**Multi-query.** Fusing the claim with its three generated queries gives 0.685 for BM25 (against 0.717 for the claim alone) and 0.693 for the embedding (against 0.701), and 0.723 for the 8-list hybrid against 0.769, with recall@100 of 0.980 against 0.970. The RAG-Fusion paper reports the same shape in words: generated queries "contextualizing the original query from various perspectives" help, and "some answers strayed off topic when the generated queries' relevance to the original query is insufficient". The 0.5B model's queries are paraphrases of the claim more often than new angles: 72 of the 100 claims kept three distinct queries after removing duplicates, 24 two, 4 one or none, and for 2 claims one query was the claim word for word.

### Step 4: a guard, and what it protects

The program in `guard.py` flags a query that holds an identifier-like string: letters joined to digits with a hyphen or underscore (`SKU-ENT-2025`, `ERR_4092`), mixed letters and digits (`p150n`, `CX3CR1`) or an upper-case word with an underscore. The code is below, followed by a program that prints what it flags.

```python
import re
# A guard: do not let a model rewrite a query that holds an exact string the user typed on purpose.
IDENT = re.compile(r"\b(?:[A-Za-z]+[-_][A-Za-z0-9_-]*\d[A-Za-z0-9_-]*|[A-Za-z]*\d+[A-Za-z]+\d*|[A-Z]{2,}_\w+)\b")

def needs_guard(query):
    return IDENT.findall(query)
```

```python
from brindle import QA
from scifact import load

from guard import needs_guard

print("Brindle questions routed around the rewriter:")
for q, _, _ in QA:
    hit = needs_guard(q)
    if hit:
        print(f"  {hit!s:<20} {q}")
print(f"  -> {sum(bool(needs_guard(q)) for q, _, _ in QA)} of {len(QA)} questions")

_, claims, _ = load()
flagged = [(needs_guard(t), t) for t in claims.values() if needs_guard(t)]
print(f"\nSciFact claims routed around the rewriter: {len(flagged)} of {len(claims)}")
for hit, t in flagged[:8]:
    print(f"  {hit!s:<22} {t[:70]}")
```

**Output:**

```text
Brindle questions routed around the rewriter:
  ['SKU-ENT-2026']     What does it cost to cancel an Enterprise SKU-ENT-2026 contract early?
  ['SKU-ENT-2025']     What does it cost to cancel SKU-ENT-2025 early?
  ['ERR_4092']         What does error ERR_4092 mean?
  ['ERR_4029']         What does error ERR_4029 mean?
  -> 4 of 16 questions

SciFact claims routed around the rewriter: 41 of 300
  ['PPM1D']              Activation of PPM1D suppresses p53 function.
  ['p150n']              Arginine 90 in p150n is important for interaction with EB1.
  ['phosphatidylinositol-3'] Assembly of invadopodia is triggered by focal generation of phosphatid
  ['anti-interleukin-2'] Autologous transplantation of mesenchymal stem cells causes a higher r
  ['anti-interleukin-2'] Autologous transplantation of mesenchymal stem cells causes fewer oppo
  ['anti-interleukin-2'] Autologous transplantation of mesenchymal stem cells has lower rates o
  ['TDP-43', 'TDP-43-induced'] Blocking the interaction between TDP-43 and respiratory complex I prot
  ['CX3CR1']             CX3CR1 on the Th2 cells impairs T cell survival
```

On the Brindle questions it routes exactly the four that hold a plan code or an error code around the rewriter (4 of 16). On SciFact it flags 41 of the 300 claims, and the flagged ones are mostly gene and protein names (`PPM1D`, `p150n`, `CX3CR1`, `TDP-43`) and chemical names. The next program asks what the guard would have saved in the expansion of Step 3, on the 100 claims.

```python
import json, re, numpy as np
from sentence_transformers import SentenceTransformer
from scifact import load, ndcg_at
from bm25 import BM25
from fusion import rrf, ranked
from guard import needs_guard

corpus, queries, qrels = load()
gen = json.load(open("generated.json", encoding="utf8"))
ids, claims = gen["ids"], gen["claims"]
doc_ids = list(corpus); D = np.load("emb_docs.npy"); bm = BM25(corpus)
model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
enc = lambda t: model.encode(t, normalize_embeddings=True)
Qv, Pv = enc(claims), enc([p.replace("\n", " ") for p in gen["hyde"]])
Mv = Qv + Pv; Mv /= np.linalg.norm(Mv, axis=1, keepdims=True)

def lex(text): return [d for d, _ in bm.search(text, 100)]
def dense(v): return [doc_ids[j] for j in np.argsort(-(D @ v))[:100]]
plain, expanded = [], []
for i, (q, c, p) in enumerate(zip(ids, claims, gen["hyde"])):
    p = p.replace("\n", " ")
    plain.append(ndcg_at(ranked(rrf([lex(c), dense(Qv[i])], 60), 100), qrels[q]))
    expanded.append(ndcg_at(ranked(rrf([lex(" ".join([c] * 5 + [p])), dense(Mv[i])], 60), 100), qrels[q]))
flag = [bool(needs_guard(c)) for c in claims]
mean = lambda xs: sum(xs) / len(xs)
print(f"{len(claims)} claims, {sum(flag)} contain an identifier-like string")
print(f"{'':<34}{'all':>8}{'flagged':>9}{'not flagged':>13}")
for name, xs in (("hybrid on the claim", plain), ("hybrid on the expanded query", expanded)):
    print(f"{name:<34}{mean(xs):>8.3f}{mean([x for x, f in zip(xs, flag) if f]):>9.3f}{mean([x for x, f in zip(xs, flag) if not f]):>13.3f}")
guarded = [p if f else e for p, e, f in zip(plain, expanded, flag)]
print(f"{'expand only the unflagged claims':<34}{mean(guarded):>8.3f}")
better = sum(e > p + 1e-9 for p, e in zip(plain, expanded)); worse = sum(e < p - 1e-9 for p, e in zip(plain, expanded))
print(f"per claim, expansion changed nDCG@10: better for {better}, worse for {worse}, same for {len(claims) - better - worse}")
```

**Output:**

```text
100 claims, 14 contain an identifier-like string
                                       all  flagged  not flagged
hybrid on the claim                  0.769    0.879        0.751
hybrid on the expanded query         0.698    0.735        0.692
expand only the unflagged claims     0.718
per claim, expansion changed nDCG@10: better for 10, worse for 27, same for 63
```

14 of the 100 claims contain such a string. Expansion with the small model's passage takes the hybrid from 0.879 to 0.735 on those flagged claims and from 0.751 to 0.692 on the others. So the guard would have saved most of the loss on 14 claims but not on the other 86, and expanding only the unflagged claims scores 0.718 against 0.769 for no expansion at all. Per claim, expansion improved nDCG@10 for 10 claims and made it worse for 27. A guard is a necessary part of the design and it is not sufficient: here the thing that needed deciding was whether to expand at all.

### Step 5: rewriting a conversation

Thirteen constructed conversations over the Brindle documents: ten where the follow-up stays in the same document as the previous question ("And the backups?" after a question about log retention), and three where it moves to a different document but still leans on the conversation ("And how fast is support for that plan?" after a question about the Pro plan's request limit). For each follow-up the program sends four different queries to BM25, to the embedding model, and to the RRF merge, and counts how often the gold document is at rank 1: the follow-up alone, the previous question and the follow-up joined, a rewrite by `Qwen2.5-0.5B-Instruct` ("Rewrite the next message as one complete question that can be understood without the conversation"), and a rewrite I wrote by hand.

```python
import numpy as np
from sentence_transformers import SentenceTransformer
from bm25 import BM25
from brindle import DOCS
from fusion import rrf, ranked
from rewrite import generate

chunks = {f"{n}:{i}": line for n, t in DOCS.items() for i, line in enumerate(t.split("\n")[1:]) if line.strip()}
ids = list(chunks)
model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
E_ = model.encode([chunks[i] for i in ids], normalize_embeddings=True)
bm = BM25(chunks)

# CONSTRUCTED conversations over the Brindle documents: (previous question, follow-up, gold document, a human's standalone rewrite)
convs = [
 ("What does it cost to cancel an Enterprise SKU-ENT-2026 contract early?", "And for the legacy one?", "plans.md", "What does it cost to cancel the legacy Enterprise plan SKU-ENT-2025 early?"),
 ("How many requests per minute does the Pro plan allow?", "What about Enterprise?", "rate_limits.md", "How many requests per minute do the Enterprise plans allow?"),
 ("How long are request logs kept?", "And the backups?", "retention.md", "How long are database backups kept?"),
 ("How long do I have to ask for a refund?", "How fast is the money paid back?", "refunds.md", "How fast is a refund paid back?"),
 ("What does error ERR_4092 mean?", "And ERR_4029?", "rate_limits.md", "What does error ERR_4029 mean?"),
 ("When is the sandbox reset?", "How long does setup take for Enterprise?", "onboarding.md", "How long does Enterprise account setup take?"),
 ("Which plans can use SAML single sign-on?", "Is the data encrypted too?", "security.md", "Is data encrypted at rest and in transit?"),
 ("How many times is a failed webhook retried?", "What happens after the last one?", "webhooks.md", "What happens after the fifth failed webhook delivery?"),
 ("What service credit do I get if uptime was 99.5 percent?", "And if it was 98 percent?", "sla.md", "What service credit do I get if uptime was 98 percent?"),
 ("Can I change my data region after creating the account?", "Which regions exist?", "regions.md", "Which regions can data be stored in?"),
 # the follow-up moves to a different document but still leans on the conversation
 ("How many requests per minute does the Pro plan allow?", "And how fast is support for that plan?", "support.md", "How fast is the first response for the Pro plan on a severity 2 incident?"),
 ("Which plans can use SAML single sign-on?", "How long does it take to set that up?", "onboarding.md", "How long does Enterprise account setup take?"),
 ("What does it cost to cancel SKU-ENT-2025 early?", "When was it closed to new customers?", "changelog.md", "When was SKU-ENT-2025 closed to new customers?"),
]
SWITCH = 10                                     # conversations from this index on change document
prompt = ("Conversation so far:\nUser: {h}\n\nThe user's next message is: {f}\n\n"
          "Rewrite the next message as one complete question that can be understood without the conversation. Return only the question.")
qwen = generate([prompt.format(h=h, f=f) for h, f, _, _ in convs], max_new=40, batch=10)
qwen = [q.split("\n")[0].strip() for q in qwen]

def gold_rank(order, gold):
    return next((i for i, c in enumerate(order, 1) if c.split(":")[0] == gold), None)
def retrieve(q, gold):
    lex = bm.search(q, len(ids)); s = E_ @ model.encode(q, normalize_embeddings=True)
    dense = [ids[j] for j in np.argsort(-s)]
    hy = ranked(rrf([[c for c, _ in lex], dense], 60), len(ids))
    return gold_rank([c for c, _ in lex], gold), gold_rank(dense, gold), gold_rank(hy, gold)

variants = {"the follow-up alone": lambda h, f, i: f, "previous question + follow-up": lambda h, f, i: h + " " + f,
            "Qwen2.5-0.5B rewrite": lambda h, f, i: qwen[i], "a human's rewrite": lambda h, f, i: convs[i][3]}
print(f"{'query sent to retrieval':<34}{'same document as before (10)':>31}{'new document (3)':>24}")
print(f"{'':<34}{'BM25':>8}{'dense':>8}{'hybrid':>8}{'':>3}{'BM25':>8}{'dense':>8}{'hybrid':>8}")
for name, make in variants.items():
    res = [retrieve(make(h, f, i), g) for i, (h, f, g, _) in enumerate(convs)]
    a = [sum(r[k] == 1 for r in res[:SWITCH]) for k in range(3)]; b = [sum(r[k] == 1 for r in res[SWITCH:]) for k in range(3)]
    print(f"{name:<34}" + "".join(f"{x:>8}" for x in a) + f"{'':>3}" + "".join(f"{x:>8}" for x in b))
print("\nwhat the model wrote (follow-up -> rewrite):")
for (h, f, g, human), q in zip(convs, qwen):
    print(f"  {f:<40} -> {q}")
```

**Output:**

```text
query sent to retrieval              same document as before (10)        new document (3)
                                      BM25   dense  hybrid       BM25   dense  hybrid
the follow-up alone                      4       6       7          3       2       3
previous question + follow-up           10       9      10          1       0       0
Qwen2.5-0.5B rewrite                     8       9       9          1       0       0
a human's rewrite                        9       9       9          3       3       3

what the model wrote (follow-up -> rewrite):
  And for the legacy one?                  -> What is the cost to cancel an Enterprise SKU-ENT-2026 contract early?
  What about Enterprise?                   -> How many requests per minute does the Enterprise plan allow?
  And the backups?                         -> How long are request logs kept?
  How fast is the money paid back?         -> How long do I have to wait for the money to be returned?
  And ERR_4029?                            -> What does the error code ERR_4029 represent?
  How long does setup take for Enterprise? -> How long does it typically take to set up an Enterprise environment?
  Is the data encrypted too?               -> Is the data encrypted during the SAML single sign-on process?
  What happens after the last one?         -> How many times is a failed webhook retried?
  And if it was 98 percent?                -> What is the credit for a 99.5% uptime?
  Which regions exist?                     -> Can you change your data region after creating an account?
  And how fast is support for that plan?   -> How many requests per minute does the Pro plan allow?
  How long does it take to set that up?    -> How long does it take to set up SAML single sign-on?
  When was it closed to new customers?     -> How much does it cost to cancel SKU-ENT-2025?
```

The follow-up alone is bad (BM25 4 of 10, the embedding 6, the hybrid 7). **Joining the two messages is the best method on the ten same-document conversations**: 10, 9 and 10 of 10, better than the hand rewrite (9, 9, 9) because the previous question carries the topic words. On the three conversations where the topic moves, joining fails (1, 0 and 0 of 3) because the old question's words dominate the new one's, and the hand rewrite gets all three (3, 3, 3). The small model's rewrites reach 8, 9 and 9 of 10 on the easy set and 1, 0 and 0 of 3 on the hard one. Read the listing of what it wrote: for "And for the legacy one?" it wrote the *previous* question back (about SKU-ENT-2026, not the legacy plan), for "And the backups?" it wrote "How long are request logs kept?", for "What happens after the last one?" the earlier question about retries, and for "And how fast is support for that plan?" the Pro plan rate-limit question. In 7 of the 13 the rewrite is the previous question itself or a near copy of it (follow-ups 1, 3, 8, 9, 10, 11 and 13 in the listing), which is the opposite of what was asked. One more is ambiguous: for "How long does it take to set that up?" after a SAML question the model chose SAML setup, where my constructed gold document is the Enterprise onboarding page; I scored it against my gold. With 13 conversations this is a pattern and not a measurement; what it shows is that a standalone rewrite is a model task that a 0.5B model does unreliably, and that the cheap baseline (join the turns) is worth having to compare against.

### Step 6: hypothetical answers invent facts

The last program writes a hypothetical passage for each of the 16 Brindle questions and retrieves with it: the question alone, the passage alone, and the question five times plus the passage.

```python
import numpy as np
from sentence_transformers import SentenceTransformer
from bm25 import BM25
from brindle import DOCS, QA
from fusion import rrf, ranked
from rewrite import generate

chunks = {f"{n}:{i}": line for n, t in DOCS.items() for i, line in enumerate(t.split("\n")[1:]) if line.strip()}
ids = list(chunks)
model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
E_ = model.encode([chunks[i] for i in ids], normalize_embeddings=True)
bm = BM25(chunks)

questions = [(q, g) for q, g, _ in QA]
prompt = "Write a short passage (two sentences) from a company's documentation that answers this question.\nQuestion: {}"
passages = [p.replace("\n", " ") for p in generate([prompt.format(q) for q, _ in questions], max_new=60, batch=16)]

def gold_rank(order, gold):
    return next((i for i, c in enumerate(order, 1) if c.split(":")[0] == gold), None)
def ranks(text, vec):
    lex = [c for c, _ in bm.search(text, len(ids))]
    dense = [ids[j] for j in np.argsort(-(E_ @ vec))]
    return lex, dense

variants = {"the question": lambda q, p: (q, model.encode(q, normalize_embeddings=True)),
            "the passage alone": lambda q, p: (p, model.encode(p, normalize_embeddings=True)),
            "question x5 + passage": lambda q, p: (" ".join([q] * 5 + [p]), model.encode(q + " " + p, normalize_embeddings=True))}
print(f"{'sent to retrieval':<24}{'BM25 rank 1':>12}{'dense rank 1':>14}{'hybrid rank 1':>15}")
for name, make in variants.items():
    hits = [0, 0, 0]
    for (q, g), p in zip(questions, passages):
        text, vec = make(q, p)
        lex, dense = ranks(text, vec)
        hyb = ranked(rrf([lex, dense], 60), len(ids))
        for k, o in enumerate((lex, dense, hyb)):
            hits[k] += gold_rank(o, g) == 1
    print(f"{name:<24}{hits[0]:>9}/{len(questions)}{hits[1]:>11}/{len(questions)}{hits[2]:>12}/{len(questions)}")

print("\nwhat the model wrote for three of the questions:")
for k in (3, 2, 5):
    print(f"  Q: {questions[k][0]}\n  P: {passages[k][:230]}")
```

**Output:**

```text
sent to retrieval        BM25 rank 1  dense rank 1  hybrid rank 1
the question                   13/16         15/16          16/16
the passage alone              13/16         15/16          14/16
question x5 + passage          13/16         15/16          14/16

what the model wrote for three of the questions:
  Q: What does error ERR_4092 mean?
  P: Error ERR_4092 indicates that the requested resource is not available or cannot be found.
  Q: What does it cost to cancel SKU-ENT-2025 early?
  P: To cancel SKU-ENT-2025 early, you will need to pay a cancellation fee of $100.
  Q: What service credit do I get if uptime was 99.5 percent?
  P: If your company's uptime is 99.5 percent, you will receive a service credit of 100% for the duration of your contract.
```

The passage did not help here either: the plain question gets the gold document at rank 1 for 13 (BM25), 15 (embedding) and 16 (hybrid) of 16 questions, and the variants with the passage get 13, 15 and 14. The three passages shown are the reason to be careful: for `ERR_4092` the model writes that the error "indicates that the requested resource is not available" (the real meaning, in the documents, is that the rate limit was exceeded), for `SKU-ENT-2025` it invents "a cancellation fee of $100", and for the 99.5 percent uptime it invents a service credit of "100% for the duration of your contract". A retriever that searches with those sentences is searching with fabricated facts; the plausible-looking passage contains a dollar figure and a percentage that exist nowhere in the Brindle documents. This is the example behind the guard of Step 4, and behind the rule that a rewritten query is never shown to the user as if it were theirs.

---

## 6. Going Deeper: What the Papers Say and What Rewriting Costs

**HyDE (Gao, Ma, Lin and Callan, 2022).** An instruction-following model writes a hypothetical document for the query; a contrastive encoder embeds it, and the embedding is used to search the corpus, so the encoder's "dense bottleneck" filters out invented details. They sample N documents at temperature 0.7 and average their embeddings, optionally with the query's own (their equation 8). On BEIR's SciFact the paper's Table 2 gives nDCG@10 of 67.9 for BM25, 64.9 for Contriever and 69.1 for HyDE, and recall@100 of 92.5, 92.6 and 96.4. Those use InstructGPT (`text-davinci-003`) and Contriever; Step 3 used one greedy passage from a 0.5B model and MiniLM, and the direction was the opposite for BM25 and neutral for the embedding.

**Query2doc (Wang, Yang and Wei, 2023).** Few-shot prompt a large model (four labelled examples) to write a pseudo-document, then concatenate it to the query. For BM25 the query is repeated five times first, to balance the weight of the short query against the long pseudo-document, which is what the `claim x5 + passage` row copies. The paper's abstract reports BM25 improvements of 3% to 15% on ad-hoc retrieval datasets such as MS MARCO and TREC DL. The few-shot examples and the model size are what the small-model run lacked.

**RAG-Fusion (Rackauckas, 2024).** Generate several queries, retrieve for each, fuse with RRF, and answer from the fused documents. The paper's own limitations are in its abstract (answers that strayed off topic when the generated queries drifted) and in its measurements: the RAG-Fusion chatbot took 1.77 times as long per query as the plain RAG one in its setting. That is the cost shape of every method here: one or more model calls before retrieval starts, in series with it.

**Step-back prompting (Zheng et al., 2023).** Ask the model for a more general question first ("what physical principle is involved?") and use the principle to answer or to retrieve. The paper reports gains on reasoning tasks, for example, for PaLM-2L, 7% and 11% on MMLU physics and chemistry and 27% on TimeQA; what it does not tell you is whether the same move helps a 0.5B model's retrieval, and I did not test it.

**What a rewrite costs.** Each model call is an extra round trip before retrieval. Rewriting 100 claims with two prompts took 535 s on this machine in the final run and 581 s in the first, an average of 5.3 to 5.8 s per claim (the run is CPU only and the machine was shared), against about 10 ms for the BM25 leg and under 1 ms for the dense search (Lesson 07, Step 4). With a hosted model the arithmetic is tokens times price: 70 output tokens for a passage at the made-up round price of 3.00 per million output tokens (the price used in Lesson 00, not a real price list) is 70 x 3.00 / 1,000,000 = 0.00021 per query, plus the input tokens of the prompt. The money is small and the latency is not: a rewriter on the critical path of every query adds a model's time to a search that otherwise answers in milliseconds, which is why a guard, a cache of rewrites for repeated queries, and a rule that only conversations with at least one earlier turn are rewritten are all common.

**What this lesson did not test.** A larger generator, few-shot prompts, sampling N passages, a query classifier trained on your logs, decomposition of compound questions into sub-queries, and rewriting at index time (document expansion, which moves the cost off the query path). The BEIR paper's docT5query row (Lesson 06) is that last idea.

---

## 7. Hands-On Lab: Make It Better, Then Make It Worse

**Goal.** By the end you will have measured a feedback setting on SciFact, rewritten a conversation by hand and by model and compared them, and built a guard that you can test.

**Setup.** The files of Lessons 06 and 07 plus `rewrite.py`, `guard.py` and `generated.json` (or generate your own with a prompt of yours). Step 1 needs only the standard library; the rest need `torch`, `transformers` and `sentence-transformers`.

### Step 1: by hand

Run Program 1. Then change the synonym weight for the `car` query from 0.5 to 2.0 and note which relevant documents are in the top four and which fall out.

### Change one thing and predict

In Program 2's `run` function the feedback weight is a parameter. **Predict** how recall@100 and nDCG@10 move when the weight goes from 0.5 to 0.05 for the setting "top 3 documents, 10 terms".

<details>
<summary>Answer</summary>

The loss in nDCG@10 shrinks with the weight and the recall gain shrinks with it, but not to nothing: with weight 0.5 the run gave 0.604 and 0.915, with 0.25 it gave 0.640 and 0.908, with 0.1 it gave 0.664 and 0.904, and with 0.05 it gave 0.669 and 0.898, against 0.660 and 0.886 without expansion. So at 0.05 *both* numbers are above the unexpanded ones, by 0.009 and 0.012, and the "nearly inert" guess was wrong in a useful way: a very light touch is where feedback paid off, and it is the one place on the curve where the added words only break ties. The nDCG@10 gain is at the edge of what 300 claims resolve.
</details>

### Step 2: a guard of your own

Add three patterns to `guard.py` that it misses on the SciFact claims (look at the 41 flagged ones and at 20 unflagged claims). Report how many of the 300 are now flagged and say, for three claims, whether the flag was right.

### Step 3: your own conversations

Write five conversations over the Brindle documents where the follow-up moves to a different document, and run Step 5. Does a rewrite prompt of your own ("The user is talking about ... Rewrite ...") beat the one in the lesson with the same model?

### Step 4: when would you skip the model?

Using Step 3's table and the run time of 5.3 s per claim, write the one-line rule your system would use to decide when to call a rewriter, and one measurement that would tell you the rule is wrong.

### Stretch

Add document expansion: ask the model for a one-line question that each Brindle chunk answers, append it to the chunk at index time, and measure the Brindle questions again. No solution is given.

### What you should have noticed

The expansions that read well on a few examples lowered the averages. The improvement that did hold, a higher recall@100, is only useful if something after retrieval (Lesson 09) can sort the larger pool. The cheapest method (joining turns) won where the topic stayed and lost where it moved.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A follow-up question retrieves the wrong document.</b></summary>

**Situation.** Users ask "and for the Pro plan?" and the assistant answers about the Enterprise plan.

**Question.** What do you check?

**Answer.** Print what was sent to retrieval for that turn, not what the user typed. If it is the follow-up alone, there is no rewrite; if it is a rewrite, check whether the model returned the *previous* question (Step 5: several rewrites were copies of the earlier question); if it is a concatenation, check whether the old words drown the new ones (Step 5, the three conversations that moved topic). Keep a set of conversations with a known right document and score each way of building the query. A pass: the query sent to retrieval contains the new entity. A fail: it contains only the old one.
</details>

<details>
<summary><b>Checkpoint 2: Query expansion improved recall but made answers worse.</b></summary>

**Situation.** After adding a hypothetical-passage step, recall@100 rose and the answers got worse.

**Question.** What do you check?

**Answer.** Measure a ranking metric (nDCG@10 or the rank of the gold document), not only recall at depth. Step 3 shows exactly this split: recall@100 up to 0.980 while nDCG@10 fell from 0.769 to 0.698 for the hybrid. Then look at the claims that got worse (27 of 100 in Step 4) and read the hypothetical passages for invented facts (Step 6). Either rerank the larger pool (Lesson 09), weigh the expansion less, or drop it. A pass: nDCG@10 and recall both hold or rise on a held-out set. A fail: one rises and the other falls and nobody decides which matters.
</details>

<details>
<summary><b>Checkpoint 3: An exact code query returns a plausible wrong page.</b></summary>

**Situation.** A search for `ERR_4092` returns an article about HTTP 404 after the rewriter was introduced.

**Question.** What do you check?

**Answer.** Look at the rewritten query. Step 6 shows a 0.5B model rewriting the meaning of `ERR_4092` as "the requested resource is not available". Put a guard in front of the rewriter that passes identifier-shaped queries through unchanged (the `guard.py` of Step 4) and add the codes in your own corpus as test cases. A pass: the guard flags every code in a list of known identifiers and does not flag ordinary questions. A fail: any known code is rewritten.
</details>

---

## Key takeaways

- **What gaps does a rewriter fill?** Vocabulary (car against automobile), context (a follow-up that lacks its subject) and compound questions; pseudo-relevance feedback, a hypothetical passage, several queries fused with RRF and a standalone rewrite each target one of them.
- **Does model-free expansion help?** Only when it is light: on SciFact weights of 0.25 to 1.0 for the added terms lowered nDCG@10 (0.549 to 0.640 against 0.660) while raising recall@100 (0.895 to 0.915 against 0.886), and weights of 0.1 and 0.05 gave small gains in both (0.664 and 0.669).
- **Did a 0.5B model's hypothetical passages help?** No: on 100 claims BM25 fell from 0.717 to 0.593 (passage only) and 0.610 (claim x5 plus passage), the embedding stayed at 0.701 to 0.706, and the expanded hybrid fell from 0.769 to 0.698 while its recall@100 rose to 0.980; HyDE's paper reports 69.1 against 67.9 for BM25 with a much larger generator.
- **Did multi-query help?** Not here: fusing the claim with three generated queries gave 0.685 (BM25), 0.693 (embedding) and 0.723 (hybrid, 8 lists) against 0.717, 0.701 and 0.769, and 28 of the 100 claims lost a query to duplicate removal.
- **Is a model the best way to rewrite a follow-up?** Not necessarily: joining the previous question and the follow-up gave 10 of 10 on the same-document conversations but 0 or 1 of 3 on the ones that changed document; the 0.5B rewrite gave 8 to 9 of 10 and 0 or 1 of 3, because it often repeated the previous question; a hand rewrite gave 9 of 10 and 3 of 3.
- **Why are hypothetical answers risky?** They contain invented facts: the model wrote a $100 cancellation fee and a 100% service credit that exist nowhere in the documents, and a meaning for `ERR_4092` that contradicts them.
- **What must a guard do?** Pass identifier-shaped queries (plan codes, error codes, gene names) through untouched: the guard flagged 4 of 16 Brindle questions and 41 of 300 SciFact claims, and guarding alone did not fix the loss (0.718 against 0.769 for no expansion).
- **What does a rewrite cost?** One or more model calls in series before retrieval: 5.3 s per claim on this CPU, against about 10 ms for BM25; RAG-Fusion's paper reports 1.77 times the runtime of plain RAG in its setting.

## Glossary: terms in one line

- **query rewriting**: replacing the user's text with a different query before retrieval.
- **query expansion**: adding words to the user's query.
- **pseudo-relevance feedback (PRF)**: expanding the query with terms taken from the top first-pass results.
- **HyDE**: searching with the embedding of a model-written hypothetical answer instead of the question's.
- **multi-query**: generating several phrasings of a question and fusing their rankings.
- **standalone question**: a follow-up rewritten so that it can be understood without the conversation.
- **query drift**: the added words pulling the search away from what the user meant.
- **step-back question**: a more general question asked first to retrieve background.
- **guard**: a rule that sends some queries around the rewriter unchanged.
- **document expansion**: adding generated text to a document at index time instead of to the query.

---

## Further Reading & Sources

All of these were opened for this lesson (read on 2026-12-26).

- [Precise Zero-Shot Dense Retrieval without Relevance Labels (Gao et al., 2022)](https://arxiv.org/abs/2212.10496) - HyDE: Section 3.2 (the method, the equations 6 to 8), Table 2 (SciFact and other BEIR sets).
- [Query2doc: Query Expansion with Large Language Models (Wang et al., 2023)](https://arxiv.org/abs/2303.07678) - the few-shot pseudo-document and the repeated query for BM25.
- [RAG-Fusion: a New Take on Retrieval-Augmented Generation (Rackauckas, 2024)](https://arxiv.org/abs/2402.03367) - multiple generated queries with RRF, the off-topic drift and the 1.77 times runtime.
- [Take a Step Back: Evoking Reasoning via Abstraction in Large Language Models (Zheng et al., 2023)](https://arxiv.org/abs/2310.06117) - step-back prompting (the abstract's gains were read; the experiments were not reproduced).
- [BEIR: A Heterogenous Benchmark for Zero-shot Evaluation of Information Retrieval Models (Thakur et al., 2021)](https://arxiv.org/abs/2104.08663) - the benchmark and the SciFact numbers.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the generator used for every rewrite.
- [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) - the embedding model.
- Related lessons: [Lesson 07, Hybrid Search](../07-hybrid-search/README.md) and [Lesson 05, The Retrieval Step](../05-the-retrieval-step/README.md).

---

## Next

Continue to **[09-reranking-with-cross-encoders](../09-reranking-with-cross-encoders/README.md)** to sort the larger candidate pool that fusion and expansion produce.
