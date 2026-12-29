# Keyword Search and BM25

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Keyword Search:**
> **BM25 scores a document by the rare words it shares with the query, with two brakes: a word's contribution saturates as it repeats, and long documents are discounted. It is exact where an embedding is fuzzy and literal where an embedding is flexible, so measure both on your own questions before you choose.** The ranking function is five lines. What decides whether it works is the tokenizer in front of it (is `ERR_4092` one token, three, or none?) and, much less than the folklore says, the two constants `k1` and `b`.

---

After this lesson you can compute a BM25 score by hand and say which of its three factors (rarity, saturation, length) moved a document up or down, build an inverted index and a BM25 ranker in about forty lines of standard-library Python, explain why the popular `rank_bm25` package ranks differently from Lucene, read a per-term score breakdown the way you would read an `explain` output, choose a tokenizer by measuring, and say when a small embedding model beats keyword search and when it does not. Every number below comes from a run on this machine on 2026-12-26: BM25 against the BEIR **SciFact** benchmark (5,183 scientific abstracts, 300 test claims) and against the constructed Brindle Cloud documents of Lesson 01.

## 1. The question this lesson answers

Lesson 05 retrieved by meaning: embed the question, embed the chunks, take the nearest. That works when the words differ and the meaning is the same ("how long until my money comes back" and "refunds are paid within 7 business days"). It is weaker when the user types something that has no meaning to embed, only identity: a plan code like `SKU-ENT-2025`, an error code like `ERR_4092`, a function name, a drug name, a surname. For those, the oldest idea in search is still the best one: find the documents that contain that exact string, rank the ones that contain rarer strings higher, and do not read anything into the rest.

So the questions are concrete. How exactly does BM25 turn "which documents contain these words" into a ranking? What are `k1` and `b`, what do the defaults of Lucene and Elasticsearch (1.2 and 0.75) do to the score, and does tuning them matter? What does the tokenizer decide before BM25 sees anything? How good is plain BM25 on a real benchmark, how does it compare with an embedding model of 22 million parameters, and on which questions does each win?

---

## 2. Visual Mental Models: The Index and the Score

### The inverted index: a table from word to documents

```mermaid
flowchart TD
    D["Documents"] -- "tokenizer" --> T["Terms per document"]
    T -- "count tf, length dl" --> P["Postings: term to list of doc and tf"]
    Q["Query"] -- "same tokenizer" --> QT["Query terms"]
    QT -- "read only these lists" --> P
    P -- "sum a score per document" --> R["Top k documents"]
```

An index is built once: for every term, a list (the *posting list*) of the documents that contain it with how often. A query is cheap because it reads only the lists of its own terms, never the whole corpus. The same tokenizer must run on both sides. If the document side keeps `err_4092` whole and the query side splits it into `err` and `4092`, nothing matches and no error is raised.

### The score: three factors multiplied per term, added over terms

```mermaid
flowchart TD
    A["idf: how rare is the term in the corpus"] --> S["Contribution of one term"]
    B["tf factor: how often in this document, saturating"] --> S
    C["Length factor: this document against the average"] --> S
    S -- "sum over the query terms" --> Z["BM25 score of the document"]
```

For a query $q$ and a document $d$ the score, in the form Lucene and Elasticsearch use, is

$$\text{BM25}(q,d)=\sum_{t\in q}\ \text{idf}(t)\cdot\frac{f_{t,d}\,(k_1+1)}{f_{t,d}+k_1\left(1-b+b\,\frac{|d|}{\text{avgdl}}\right)},\qquad \text{idf}(t)=\ln\!\left(1+\frac{N-n_t+0.5}{n_t+0.5}\right)$$

where $f_{t,d}$ is how many times term $t$ occurs in $d$, $|d|$ is the document length in tokens, avgdl is the average length, $N$ is the number of documents and $n_t$ the number that contain $t$. The Lucene documentation gives the idf as `log(1 + (docCount - docFreq + 0.5)/(docFreq + 0.5))` and the defaults as `k1 = 1.2`, `b = 0.75`; the Elasticsearch similarity page gives the same two defaults. Robertson and Zaragoza, who wrote the standard survey of the function in 2009, derive it from a probabilistic model and give it as the "classic BM25 term-weighting" (their Equation 3.15), without the $(k_1+1)$ in the numerator. They note that this constant is the same for every term, so it does not change the ranking.

**Three factors, three jobs.** *Rarity* (idf): a term found in 147 of 5,183 abstracts (`interleukin`, idf 3.56) says more than one found in 668 (`mice`, idf 2.05), and a term found in nearly all of them says almost nothing (`the` has document frequency 5,159 and idf 0.005). The largest idf this corpus can produce is 8.148, for a term in a single abstract. *Saturation* (the $k_1$ term): the second occurrence of a word counts less than the first, the tenth much less, and the total can never exceed $(k_1+1)\times$ idf. *Length* (the $b$ term): the same count in a long document is weaker evidence than in a short one, because a long text mentions many things. With $b=0$ the length is ignored, with $b=1$ the term-frequency is divided by the full relative length.

### Where keyword search and meaning split

```mermaid
flowchart TD
    Q["The user types a question"] --> L{"Does the answer text share the user's words"}
    L -- "yes, and they are rare" --> K["Keyword search finds it at once"]
    L -- "no, different words same meaning" --> M["Only an embedding can find it"]
    K --> X["Risk: same words with another sense, or the right words in a long text"]
    M --> Y["Risk: two near identical codes look alike"]
```

The two methods fail in different places, which is the entire reason Lesson 07 combines them. This lesson measures each side's failure first.

---

## 3. Worked Example: Four Lines, Every Number by Hand

> [!NOTE]
> **A constructed scenario, not a real incident.** The four one-line documents below are made up so that every number fits on a page. The scoring formula is the real one, and Section 4's first program recomputes each figure.

**Setup.** The corpus has $N=4$ documents of 9, 7, 7 and 16 tokens, so avgdl is $39/4=9.75$. The query is `early cancellation fee`, with $k_1=1.2$ and $b=0.75$.

- `d1`: "early cancellation costs 25 percent of the remaining fee" (9 tokens)
- `d2`: "cancel at any time with no fee" (7 tokens)
- `d3`: "refunds are paid within 7 business days" (7 tokens)
- `d4`: "early cancellation before the end of the term costs 25 percent early cancellation is a fee" (16 tokens, the two key words twice)

**Rarity.** `early` and `cancellation` are each in 2 of 4 documents: $\text{idf}=\ln(1+(4-2+0.5)/(2+0.5))=\ln 2=0.6931$. `fee` is in 3 of 4: $\ln(1+1.5/3.5)=0.3567$. A word everyone has counts less, as it should.

**Length factor.** For `d1` ($|d|=9$) the denominator constant is $K=1.2\,(0.25+0.75\cdot 9/9.75)=1.131$. For `d4` ($|d|=16$) it is $K=1.777$, because the document is longer than average.

**The two interesting contributions.** For `early` in `d1`: $0.6931\cdot 1\cdot 2.2/(1+1.131)=0.7157$. In `d4` the word occurs twice: $0.6931\cdot 2\cdot 2.2/(2+1.777)=0.8075$. Doubling the count raised the contribution by only 13% (0.7157 to 0.8075), and `d4` also pays the length penalty. Summing the three terms: `d4` 1.8976, `d1` 1.7996, `d2` 0.4032 (it has only `fee`), and `d3` shares no term, so it is not scored.

**What goes wrong, and the fix.** The flaw to notice is that `d4` wins although it is the clumsier sentence: it repeats the key words, and repetition still pays a little. Saturation limits that gain instead of removing it, which is why the ranking is only as good as the text is natural, and why a chunk that was stuffed or duplicated by an ingestion bug (Lesson 02) can float to the top of a keyword ranking. The check that catches it is to print the per-term breakdown for the document that won, as Section 5 does for a real query.

<!-- play: genai-rag-bm25 -->

---

## 4. Runnable Python Example: BM25 From Scratch

### Program 1: the worked example, recomputed

This uses only the standard library, so the Run button works. It prints every term's idf and every document's contribution, exactly the quantities of the worked example.

```python
import math, re
from collections import Counter

# A constructed mini corpus: four one-line "documents", so every number can be checked by hand.
docs = {
    "d1": "early cancellation costs 25 percent of the remaining fee",
    "d2": "cancel at any time with no fee",
    "d3": "refunds are paid within 7 business days",
    "d4": "early cancellation before the end of the term costs 25 percent early cancellation is a fee",
}
tok = lambda s: re.findall(r"[a-z0-9]+", s.lower())
tokens = {d: tok(t) for d, t in docs.items()}
N = len(docs)
avgdl = sum(len(t) for t in tokens.values()) / N
k1, b = 1.2, 0.75
query = ["early", "cancellation", "fee"]
print(f"N = {N}, document lengths = {[len(t) for t in tokens.values()]}, avgdl = {avgdl:.2f}, k1 = {k1}, b = {b}")

total = Counter()
for term in query:
    df = sum(term in t for t in tokens.values())
    idf = math.log(1 + (N - df + 0.5) / (df + 0.5))
    print(f"\nterm {term!r}: df = {df}, idf = ln(1 + ({N} - {df} + 0.5) / ({df} + 0.5)) = {idf:.4f}")
    for d, t in tokens.items():
        tf = t.count(term)
        if tf == 0:
            continue
        norm = k1 * (1 - b + b * len(t) / avgdl)
        part = idf * tf * (k1 + 1) / (tf + norm)
        total[d] += part
        print(f"  {d}: tf = {tf}, dl = {len(t)}, K = {norm:.3f}, contribution = {idf:.4f} * {tf} * {k1 + 1:.1f} / ({tf} + {norm:.3f}) = {part:.4f}")

print("\nranking by BM25:")
for d, s in total.most_common():
    print(f"  {d}: {s:.4f}   {docs[d]}")
```

**Output:**

```text
N = 4, document lengths = [9, 7, 7, 16], avgdl = 9.75, k1 = 1.2, b = 0.75

term 'early': df = 2, idf = ln(1 + (4 - 2 + 0.5) / (2 + 0.5)) = 0.6931
  d1: tf = 1, dl = 9, K = 1.131, contribution = 0.6931 * 1 * 2.2 / (1 + 1.131) = 0.7157
  d4: tf = 2, dl = 16, K = 1.777, contribution = 0.6931 * 2 * 2.2 / (2 + 1.777) = 0.8075

term 'cancellation': df = 2, idf = ln(1 + (4 - 2 + 0.5) / (2 + 0.5)) = 0.6931
  d1: tf = 1, dl = 9, K = 1.131, contribution = 0.6931 * 1 * 2.2 / (1 + 1.131) = 0.7157
  d4: tf = 2, dl = 16, K = 1.777, contribution = 0.6931 * 2 * 2.2 / (2 + 1.777) = 0.8075

term 'fee': df = 3, idf = ln(1 + (4 - 3 + 0.5) / (3 + 0.5)) = 0.3567
  d1: tf = 1, dl = 9, K = 1.131, contribution = 0.3567 * 1 * 2.2 / (1 + 1.131) = 0.3683
  d2: tf = 1, dl = 7, K = 0.946, contribution = 0.3567 * 1 * 2.2 / (1 + 0.946) = 0.4032
  d4: tf = 1, dl = 16, K = 1.777, contribution = 0.3567 * 1 * 2.2 / (1 + 1.777) = 0.2826

ranking by BM25:
  d4: 1.8976   early cancellation before the end of the term costs 25 percent early cancellation is a fee
  d1: 1.7996   early cancellation costs 25 percent of the remaining fee
  d2: 0.4032   cancel at any time with no fee
```

The numbers match the hand calculation: idf 0.6931 for the two words in half of the documents and 0.3567 for `fee`, `K` of 1.131 for `d1` and 1.777 for `d4`, and the final order `d4`, `d1`, `d2`. `d3` never appears because an inverted index only visits documents that share a term; a document with no shared term has score 0, and a keyword engine returns fewer than $k$ results when fewer than $k$ documents match. An embedding search never does that, which is the "always returns k" problem of Lesson 05 seen from the other side.

### Program 2: how fast saturation is, and what `b` does

Before the full ranker, two tables that the formula implies and the worked example only hints at. Again standard library only.

```python
import math

def tf_part(tf, dl, avgdl, k1, b):
    """The term-frequency factor of BM25, before it is multiplied by idf."""
    return tf * (k1 + 1) / (tf + k1 * (1 - b + b * dl / avgdl))

N, df = 5183, 1                       # the SciFact corpus size; a term that occurs in one abstract
print(f"largest possible idf for N = {N}: ln(1 + ({N} - 1 + 0.5) / (1 + 0.5)) = {math.log(1 + (N - df + 0.5) / (df + 0.5)):.3f}")
print(f"smallest: a term in every document (df = N): {math.log(1 + 0.5 / (N + 0.5)):.5f}")

print("\nterm-frequency factor for an average-length document (dl = avgdl), as tf grows")
print("tf        " + "".join(f"k1={k:<6}" for k in (0.0, 0.6, 1.2, 2.0, 5.0)))
for tf in (1, 2, 3, 5, 10, 50, 1000):
    print(f"{tf:<10}" + "".join(f"{tf_part(tf, 225, 225, k, 0.75):<9.3f}" for k in (0.0, 0.6, 1.2, 2.0, 5.0)))
print("asymptote (k1 + 1): " + "  ".join(f"{k + 1:.1f}" for k in (0.0, 0.6, 1.2, 2.0, 5.0)))

print("\nthe same term, tf = 3, in a short, an average and a long document (avgdl = 225)")
print("dl      " + "".join(f"b={b:<8}" for b in (0.0, 0.25, 0.75, 1.0)))
for dl in (50, 225, 900):
    print(f"{dl:<8}" + "".join(f"{tf_part(3, dl, 225, 1.2, b):<10.3f}" for b in (0.0, 0.25, 0.75, 1.0)))
```

**Output:**

```text
largest possible idf for N = 5183: ln(1 + (5183 - 1 + 0.5) / (1 + 0.5)) = 8.148
smallest: a term in every document (df = N): 0.00010

term-frequency factor for an average-length document (dl = avgdl), as tf grows
tf        k1=0.0   k1=0.6   k1=1.2   k1=2.0   k1=5.0
1         1.000    1.000    1.000    1.000    1.000
2         1.000    1.231    1.375    1.500    1.714
3         1.000    1.333    1.571    1.800    2.250
5         1.000    1.429    1.774    2.143    3.000
10        1.000    1.509    1.964    2.500    4.000
50        1.000    1.581    2.148    2.885    5.455
1000      1.000    1.599    2.197    2.994    5.970
asymptote (k1 + 1): 1.0  1.6  2.2  3.0  6.0

the same term, tf = 3, in a short, an average and a long document (avgdl = 225)
dl      b=0.0     b=0.25    b=0.75    b=1.0
50      1.571     1.664     1.886     2.020
225     1.571     1.571     1.571     1.571
900     1.571     1.294     0.957     0.846
```

Read the first table down a column. With `k1` 1.2 the factor goes 1, 1.375, 1.571, 1.774 for a term seen once, twice, three and five times, then 1.964 at ten and 2.197 at a thousand, against an asymptote of 2.2: nearly all of the gain is in the first few occurrences. With `k1` 0 the factor is 1 whatever the count, so the function only asks whether the term is present; with `k1` 5 it is still climbing at 50 (5.455 of a possible 6). Read the second table across a row. For the average-length document `b` changes nothing, as it should. For a short one (50 tokens) a larger `b` raises the factor (1.571 to 2.020); for a long one (900) it lowers it (1.571 to 0.846), and below 1 means the three occurrences count for less than a single one in an average document.

### Program 3: the ranker used in the rest of the track

Save this as `bm25.py`. It is the inverted index of Section 2 and the formula above, and nothing else. (The idf range quoted in Section 2, 8.148 down to 0.0001, is printed by Program 2.) The default tokenizer is the simplest useful one: lowercase, keep runs of letters and digits.

```python
"""Okapi BM25 with an inverted index, standard library only (Lucene's idf)."""
import math, re
from collections import Counter, defaultdict

def words(text):
    return re.findall(r"[a-z0-9]+", text.lower())

class BM25:
    def __init__(self, texts, k1=1.2, b=0.75, tokenize=words):
        """texts: {doc_id: text}. Builds postings[term] = [(doc_id, tf), ...] and the document lengths."""
        self.k1, self.b, self.tokenize = k1, b, tokenize
        self.postings = defaultdict(list)
        self.length = {}
        for doc_id, text in texts.items():
            tokens = tokenize(text)
            self.length[doc_id] = len(tokens)
            for term, tf in Counter(tokens).items():
                self.postings[term].append((doc_id, tf))
        self.n = len(texts)
        self.avgdl = sum(self.length.values()) / self.n

    def idf(self, term):
        df = len(self.postings.get(term, ()))
        return math.log(1 + (self.n - df + 0.5) / (df + 0.5))

    def scores(self, query):
        """Score every document that shares at least one term with the query."""
        out = defaultdict(float)
        for term in set(self.tokenize(query)):
            idf = self.idf(term)
            for doc_id, tf in self.postings.get(term, ()):
                norm = self.k1 * (1 - self.b + self.b * self.length[doc_id] / self.avgdl)
                out[doc_id] += idf * tf * (self.k1 + 1) / (tf + norm)
        return out

    def search(self, query, k=10):
        s = self.scores(query)
        return sorted(s.items(), key=lambda x: (-x[1], x[0]))[:k]
```

It builds `postings[term]` as a list of `(doc_id, tf)` pairs and the length of every document, takes Lucene's idf, and scores only documents that appear in the posting list of at least one query term. Ties are broken by document id so a run is repeatable.

---

## 5. Practical CLI Workflows: Real Data, Real Numbers

These ran on this machine on 2026-12-26 with Python 3.13.14, `numpy` 2.5.5, `rank-bm25` 0.2.2, `snowballstemmer` 3.2.1 and `sentence-transformers` 6.3.0 on the CPU. They read two corpora, which is why they are plain blocks: the Brindle Cloud documents (`brindle.py` from Lesson 01, Step 0) and **SciFact** from the BEIR benchmark, loaded from the Hugging Face hub as the dataset `mteb/scifact`. SciFact is 5,183 abstracts of biomedical papers and 300 test claims, each with one or more abstracts judged relevant. The BEIR paper (Thakur et al., 2021) lists it with 213.63 words per document on average and 1.1 relevant documents per query, and lists the license as CC BY-NC 2.0, so nothing from it is copied into this lesson beyond a few query strings.

### Step 0: look at the data before ranking it

```bash
# $ROOT is the folder the hub download returned (the dataset's snapshot directory)
wc -l $ROOT/corpus.jsonl $ROOT/queries.jsonl $ROOT/qrels/test.tsv
head -c 420 $ROOT/corpus.jsonl
head -3 $ROOT/qrels/test.tsv
```

```text
   5183 corpus.jsonl
   1109 queries.jsonl
    340 qrels/test.tsv
   6632 total
{"_id": "4983", "title": "Microstructural development of human newborn cerebral white matter assessed in vivo by diffusion tensor magnetic resonance imaging.", "text": "Alterations of the architecture of cerebral white matter in the developing human brain can affect cortical development and result in functional disabilities. A line scan diffusion-weighted magnetic resonance imaging (MRI) sequence with diffusion tenso
query-id	corpus-id	score
1	31715818	1
3	14717500	1
```

The query file holds 1,109 claims, but only 300 have a judgement in the test file (339 relevant pairs, the header line makes it 340), and the other 809 belong to the training split. Every program below keeps the 300. Save this loader and scorer as `scifact.py` (it takes a `split` argument, `"test"` by default; Lesson 07 uses `"train"` too); it computes nDCG@10 and recall@k in the usual way (nDCG with a $1/\log_2(\text{rank}+1)$ discount, divided by the best possible value for that query).

```python
"""Load BEIR SciFact (mteb/scifact on the Hugging Face hub) and score a ranking."""
import json, math
from huggingface_hub import snapshot_download

ROOT = snapshot_download("mteb/scifact", repo_type="dataset")

def jsonl(path):
    with open(f"{ROOT}/{path}", encoding="utf8") as f:
        return [json.loads(line) for line in f]

def load(split="test"):
    """Returns corpus, queries, qrels. split is 'test' (300 claims) or 'train' (809 claims)."""
    corpus = {r["_id"]: r["title"] + ". " + r["text"] for r in jsonl("corpus.jsonl")}
    queries = {r["_id"]: r["text"] for r in jsonl("queries.jsonl")}
    qrels = {}
    for r in jsonl(f"qrels/{split}.jsonl"):
        if float(r["score"]) > 0:
            qrels.setdefault(r["query-id"], set()).add(r["corpus-id"])
    queries = {q: t for q, t in queries.items() if q in qrels}
    return corpus, queries, qrels

def ndcg_at(ranked, relevant, k=10):
    dcg = sum(1 / math.log2(i + 2) for i, d in enumerate(ranked[:k]) if d in relevant)
    ideal = sum(1 / math.log2(i + 2) for i in range(min(k, len(relevant))))
    return dcg / ideal

def recall_at(ranked, relevant, k):
    return len(set(ranked[:k]) & relevant) / len(relevant)

def evaluate(run, qrels, ks=(10, 100)):
    """run: {query_id: [doc_id, ...] best first}. Returns nDCG@10 and recall@k averaged over queries."""
    out = {"ndcg@10": sum(ndcg_at(run[q], qrels[q]) for q in qrels) / len(qrels)}
    for k in ks:
        out[f"recall@{k}"] = sum(recall_at(run[q], qrels[q], k) for q in qrels) / len(qrels)
    return out
```

### Step 1: BM25 on SciFact, and the package that disagrees with Lucene

The program builds the index, prints the posting statistics, evaluates, then evaluates the same data with `rank_bm25`'s `BM25Okapi`, with the same tokenizer, `k1` and `b`.

```python
import math
from collections import Counter
from rank_bm25 import BM25Okapi
from scifact import load, evaluate
from bm25 import BM25, words

corpus, queries, qrels = load()
print(f"{len(corpus):,} documents, {len(queries)} test queries, {sum(len(v) for v in qrels.values())} relevant pairs")

idx = BM25(corpus, k1=1.2, b=0.75)
entries = sum(len(p) for p in idx.postings.values())
print(f"index: {len(idx.postings):,} distinct terms, {entries:,} postings, avgdl {idx.avgdl:.1f} tokens")
for term in ("the", "of", "mice", "interleukin"):
    print(f"  df({term!r}) = {len(idx.postings[term]):>5}   idf = {idx.idf(term):.3f}")

run = {q: [d for d, _ in idx.search(text, 100)] for q, text in queries.items()}
print("\nours (Lucene idf, k1 1.2, b 0.75):", {k: round(v, 3) for k, v in evaluate(run, qrels).items()})

# What does an inverted index save? It visits only the postings of the query's terms.
visited = [sum(len(idx.postings.get(t, ())) for t in set(words(text))) for text in queries.values()]
print(f"postings visited per query: mean {sum(visited) / len(visited):,.0f} (a scan touches {len(corpus):,} documents)")
cut = lambda text: " ".join(t for t in words(text) if idx.idf(t) >= 0.1)      # drop terms that are in nearly every document
visited2 = [sum(len(idx.postings.get(t, ())) for t in set(words(cut(text)))) for text in queries.values()]
run_cut = {q: [d for d, _ in idx.search(cut(text), 100)] for q, text in queries.items()}
print(f"dropping terms with idf < 0.1: postings visited {sum(visited2) / len(visited2):,.0f}, ", {k: round(v, 3) for k, v in evaluate(run_cut, qrels).items()})

# the library most tutorials use: rank_bm25, same tokenizer, same k1 and b
ids = list(corpus)
lib = BM25Okapi([words(corpus[d]) for d in ids], k1=1.2, b=0.75)
run2 = {}
for q, text in queries.items():
    sc = lib.get_scores(words(text))
    run2[q] = [ids[i] for i in sorted(range(len(ids)), key=lambda i: -sc[i])[:100]]
print("rank_bm25 BM25Okapi (k1 1.2, b 0.75):", {k: round(v, 3) for k, v in evaluate(run2, qrels).items()})
same = sum(run[q][:10] == run2[q][:10] for q in queries)
print(f"queries whose top 10 is identical in both: {same} of {len(queries)}")
print(f"rank_bm25 idf('the') = {lib.idf['the']:.3f}, idf('mice') = {lib.idf['mice']:.3f}; avg idf = {lib.average_idf:.3f}, epsilon floor = {lib.epsilon * lib.average_idf:.3f}")
```

**Output:**

```text
5,183 documents, 300 test queries, 339 relevant pairs
index: 35,734 distinct terms, 633,514 postings, avgdl 225.2 tokens
  df('the') =  5159   idf = 0.005
  df('of') =  5173   idf = 0.002
  df('mice') =   668   idf = 2.048
  df('interleukin') =   147   idf = 3.560

ours (Lucene idf, k1 1.2, b 0.75): {'ndcg@10': 0.66, 'recall@10': 0.788, 'recall@100': 0.886}
postings visited per query: mean 14,941 (a scan touches 5,183 documents)
dropping terms with idf < 0.1: postings visited 6,446,  {'ndcg@10': 0.66, 'recall@10': 0.788, 'recall@100': 0.886}
rank_bm25 BM25Okapi (k1 1.2, b 0.75): {'ndcg@10': 0.655, 'recall@10': 0.779, 'recall@100': 0.876}
queries whose top 10 is identical in both: 10 of 300
rank_bm25 idf('the') = 1.810, idf('mice') = 1.910; avg idf = 7.239, epsilon floor = 1.810
```

Plain BM25 with the Lucene idf scores nDCG@10 of 0.660 and recall@100 of 0.886. For comparison, the BEIR paper's Table 2 lists BM25 on SciFact at 0.665 nDCG@10 and its Table 9 lists recall@100 of 0.908; that run used Anserini's BM25 with default parameters and the title and the text as separate fields, so a gap of 0.005 and 0.022 against a one-field model with a different tokenizer is plausible, but I did not check which of those differences causes it.

Two things in the output deserve attention. First, **`rank_bm25` is a different ranker**. Its top-10 list is identical to ours for only 10 of the 300 queries. It scores nDCG@10 of 0.655, not far off, but it computes idf as $\ln\frac{N-n+0.5}{n+0.5}$ without the `1 +`, which is negative for a term in more than half the documents, and then replaces negative values by an epsilon times the average idf. Here that floor is 1.810, so `the` weighs 1.810 in `rank_bm25` and 0.005 in Lucene, three hundred times more. A tutorial that says "BM25" and a search engine that says "BM25" are not the same function, so a number reproduced in one is not a number reproduced in the other. Second, **an inverted index does not guarantee less work**. The average query touches 14,941 postings, three times the 5,183 documents, because the common words in a natural-language claim have posting lists that are nearly as long as the corpus. Dropping the terms whose idf is below 0.1 cuts the work to 6,446 postings and leaves every metric unchanged to three places, which is the idea that production engines turn into dynamic pruning.

### Step 2: read a score the way you would read `explain`

Opening one query shows what the formula does. The program finds a claim whose relevant abstract is not ranked first and prints each query term's contribution to the top document and to the relevant one.

```python
from collections import Counter
from scifact import load
from bm25 import BM25, words

corpus, queries, qrels = load()
idx = BM25(corpus, k1=1.2, b=0.75)

def explain(query, doc_id):
    """Per-term breakdown of a BM25 score, like Elasticsearch's explain API."""
    tf = Counter(words(corpus[doc_id]))
    dl = idx.length[doc_id]
    K = idx.k1 * (1 - idx.b + idx.b * dl / idx.avgdl)
    rows = []
    for term in sorted(set(words(query))):
        if tf[term]:
            idf = idx.idf(term)
            rows.append((idf * tf[term] * (idx.k1 + 1) / (tf[term] + K), term, tf[term], len(idx.postings[term]), idf))
    return dl, K, sorted(rows, reverse=True)

# find a query whose relevant document is not ranked first
for qid, text in queries.items():
    ranked = [d for d, _ in idx.search(text, 100)]
    gold = next(iter(qrels[qid]))
    if gold in ranked and ranked.index(gold) in (1, 2, 3):
        break
print(f"query {qid}: {text}")
print(f"relevant document {gold} is at rank {ranked.index(gold) + 1}\n")
for label, d in (("rank 1", ranked[0]), ("relevant", gold)):
    dl, K, rows = explain(text, d)
    total = sum(r[0] for r in rows)
    print(f"{label}: doc {d}, {dl} tokens, K = {K:.2f}, score {total:.2f}")
    print(f"  {corpus[d][:110]}...")
    for part, term, tf, df, idf in rows[:6]:
        print(f"    {term:<14} tf {tf:>2}  df {df:>5}  idf {idf:5.2f}  contributes {part:5.2f}")
missing = [t for t in sorted(set(words(text))) if not Counter(words(corpus[gold]))[t]]
print("\nquery terms the relevant document does not contain:", missing)
```

**Output:**

```text
query 3: 1,000 genomes project enables mapping of genetic sequence variation consisting of rare variants with larger penetrance effects than common variants.
relevant document 14717500 is at rank 2

rank 1: doc 3672261, 213 tokens, K = 1.15, score 27.05
  Natural variation in the parameters of innate immune cells is preferentially driven by genetic factors. The qu...
    variation      tf  4  df   128  idf  3.70  contributes  6.32
    genetic        tf  5  df   457  idf  2.43  contributes  4.34
    variants       tf  1  df    80  idf  4.17  contributes  4.26
    000            tf  1  df   125  idf  3.72  contributes  3.81
    effects        tf  2  df   742  idf  1.94  contributes  2.71
    common         tf  1  df   416  idf  2.52  contributes  2.58
relevant: doc 14717500, 284 tokens, K = 1.43, score 26.62
  Rare Variants Create Synthetic Genome-Wide Associations. Genome-wide association studies (GWAS) have now ident...
    variants       tf  6  df    80  idf  4.17  contributes  7.39
    rare           tf  3  df    66  idf  4.36  contributes  6.48
    common         tf  6  df   416  idf  2.52  contributes  4.48
    000            tf  1  df   125  idf  3.72  contributes  3.36
    genetic        tf  2  df   457  idf  2.43  contributes  3.11
    than           tf  1  df  1106  idf  1.54  contributes  1.40

query terms the relevant document does not contain: ['1', 'consisting', 'effects', 'enables', 'genomes', 'larger', 'mapping', 'penetrance', 'project', 'sequence', 'variation']
```

The winner and the relevant document are 0.43 points apart (27.05 against 26.62). The winner is an abstract about "natural variation in the parameters of innate immune cells" that contains `variation` four times and `genetic` five times. The relevant one is about rare variants and contains `variants` six times and `rare` three times, the two rarest words of the query (idf 4.17 and 4.36). Look at the query terms the relevant abstract does not contain: `genomes`, `variation`, `sequence`, `mapping`. The claim says "1,000 genomes project", the abstract does not, so BM25 cannot use it. And notice what the tokenizer did to the first words: `1,000` became the two tokens `1` and `000`, and `000` matched in 125 abstracts as if it were a word. That is the tokenizer's decision, not BM25's.

### Step 3: do `k1` and `b` matter?

The grid evaluates nDCG@10 for three values of $k_1$ and five of $b$.

```python
from scifact import load, evaluate
from bm25 import BM25

corpus, queries, qrels = load()
print("nDCG@10 on the 300 SciFact test queries; rows k1, columns b")
bs = (0.0, 0.25, 0.5, 0.75, 1.0)
print("k1     " + "  ".join(f"b={b:<4}" for b in bs))
best = (0, None)
for k1 in (0.6, 1.2, 2.0):
    row = []
    for b in bs:
        idx = BM25(corpus, k1=k1, b=b)
        run = {q: [d for d, _ in idx.search(t, 10)] for q, t in queries.items()}
        v = evaluate(run, qrels, ks=())["ndcg@10"]
        row.append(v)
        if v > best[0]:
            best = (v, (k1, b))
    print(f"{k1:<6} " + "  ".join(f"{v:.3f}  " for v in row), flush=True)
print(f"best cell: k1 = {best[1][0]}, b = {best[1][1]} -> {best[0]:.3f}")
```

**Output:**

```text
nDCG@10 on the 300 SciFact test queries; rows k1, columns b
k1     b=0.0   b=0.25  b=0.5   b=0.75  b=1.0
0.6    0.649    0.655    0.659    0.660    0.666
1.2    0.646    0.658    0.662    0.660    0.666
2.0    0.642    0.656    0.664    0.662    0.664
best cell: k1 = 0.6, b = 1.0 -> 0.666
```

The whole grid spans 0.642 to 0.666, a range of 0.024, and the Lucene default (`k1` 1.2, `b` 0.75) scores 0.660, inside it. The pattern is mild: `b` of 0 (no length normalisation at all) is the worst column in every row, and the best cell, `k1` 0.6 with `b` 1.0 at 0.666, differs from the default by 0.006, which on 300 queries is well inside the noise a different sample of claims would bring. The survey by Robertson and Zaragoza says the same in words: values "such as 0.5 < b < 0.8 and 1.2 < k1 < 2 are reasonably good in many circumstances", and that "optimal values do depend on other factors (such as the type of documents or queries)". On this data the practical rule is: keep the defaults, and spend the time on the tokenizer.

### Step 4: the tokenizer matters more

The program rebuilds the index with five tokenizers and evaluates each on the same queries.

```python
import snowballstemmer, re
from scifact import load, evaluate
from bm25 import BM25, words

corpus, queries, qrels = load()
stem = snowballstemmer.stemmer("english")
STOP = set("a an and are as at be by for from has have in is it its of on or that the this to was were which with".split())

def with_stop(text):
    return [w for w in words(text) if w not in STOP]
def with_stem(text):
    return stem.stemWords(words(text))
def stop_stem(text):
    return stem.stemWords(with_stop(text))
def prefix5(text):
    return [w[:5] for w in words(text)]            # a crude "stemmer": keep the first 5 letters
def with_title_twice(text):
    return words(text)

variants = {
    "lowercase words": words,
    "minus 28 stopwords": with_stop,
    "Snowball (English) stemmer": with_stem,
    "stopwords and stemmer": stop_stem,
    "first 5 letters": prefix5,
}
print(f"{'tokenizer':<30}{'terms':>8}{'nDCG@10':>9}{'R@100':>8}")
for name, tk in variants.items():
    idx = BM25(corpus, tokenize=tk)
    run = {q: [d for d, _ in idx.search(t, 100)] for q, t in queries.items()}
    e = evaluate(run, qrels)
    print(f"{name:<30}{len(idx.postings):>8,}{e['ndcg@10']:>9.3f}{e['recall@100']:>8.3f}", flush=True)
print("stemmer examples:", {w: stem.stemWord(w) for w in ("cancellation", "cancel", "kubernetes", "postgres", "mice", "mouse", "studies")})
```

**Output:**

```text
tokenizer                        terms  nDCG@10   R@100
lowercase words                 35,734    0.660   0.886
minus 28 stopwords              35,707    0.663   0.886
Snowball (English) stemmer      26,414    0.687   0.925
stopwords and stemmer           26,394    0.684   0.921
first 5 letters                 20,343    0.687   0.924
stemmer examples: {'cancellation': 'cancel', 'cancel': 'cancel', 'kubernetes': 'kubernet', 'postgres': 'postgr', 'mice': 'mice', 'mouse': 'mous', 'studies': 'studi'}
```

Removing 28 common words changes almost nothing (0.660 to 0.663): idf already gives them near-zero weight, so the stopword list is a speed trick, not a quality one. **Stemming is worth 0.027 nDCG@10 and 0.039 recall@100** (0.660 to 0.687, and 0.886 to 0.925), the largest effect in this lesson, because a claim that says "mutations" should find an abstract that says "mutation". A crude stemmer that keeps the first five letters does as well (0.687). That is a result about this corpus, which is scientific English. It is not a license to stem everything: the stemmer examples at the end of the output show `cancellation` and `cancel` merged (useful), and also `kubernetes` cut to `kubernet` and `postgres` to `postgr`. For product names, identifiers and code, a stemmed field would give the same stem to words that should stay apart; the usual answer is two fields, one stemmed and one exact, and the stemmer is also language-specific.

### Step 5: chunks instead of whole documents

RAG indexes chunks, not abstracts. The program splits every abstract into 50-word pieces (24,979 chunks), ranks chunks, and scores a document by its best chunk.

```python
import statistics
from scifact import load, evaluate
from bm25 import BM25

corpus, queries, qrels = load()
def chunk(text, size=50):
    w = text.split()
    return [" ".join(w[i:i + size]) for i in range(0, len(w), size)]
chunks = {f"{d}#{i}": c for d, t in corpus.items() for i, c in enumerate(chunk(t))}
L = [len(c.split()) for c in chunks.values()]
whole = [len(t.split()) for t in corpus.values()]
print(f"whole abstracts: {len(corpus):,}, length mean {statistics.mean(whole):.0f}, stdev {statistics.stdev(whole):.0f}, CV {statistics.stdev(whole) / statistics.mean(whole):.2f}")
print(f"50-word chunks : {len(chunks):,}, length mean {statistics.mean(L):.0f}, stdev {statistics.stdev(L):.0f}, CV {statistics.stdev(L) / statistics.mean(L):.2f}")

print(f"\n{'b':>5}{'whole docs':>13}{'chunks, best chunk':>20}")
for b in (0.0, 0.25, 0.5, 0.75, 1.0):
    w = BM25(corpus, b=b); c = BM25(chunks, b=b)
    run_w = {q: [d for d, _ in w.search(t, 10)] for q, t in queries.items()}
    run_c = {}
    for q, t in queries.items():
        seen = []
        for cid, _ in c.search(t, 60):
            d = cid.split("#")[0]
            if d not in seen:
                seen.append(d)
        run_c[q] = seen[:10]
    print(f"{b:>5}{evaluate(run_w, qrels, ks=())['ndcg@10']:>13.3f}{evaluate(run_c, qrels, ks=())['ndcg@10']:>20.3f}", flush=True)
```

**Output:**

```text
whole abstracts: 5,183, length mean 215, stdev 87, CV 0.41
50-word chunks : 24,979, length mean 45, stdev 13, CV 0.28

    b   whole docs  chunks, best chunk
  0.0        0.646               0.608
 0.25        0.658               0.612
  0.5        0.662               0.609
 0.75        0.660               0.606
  1.0        0.666               0.606
```

Chunking made the lengths more uniform (a coefficient of variation of 0.28 against 0.41), and the effect on `b` is the opposite of the folklore that chunked corpora need a small $b$: across $b$ from 0 to 1 the chunked nDCG@10 moves between 0.606 and 0.612, flat. The more important number is the gap between the columns: ranking by the best 50-word chunk gives 0.606 to 0.612 where whole abstracts give 0.646 to 0.666, a loss of about 0.05. A claim is matched by several sentences of an abstract together, and a 50-word window sees only some of them. That is a reason to treat chunk size as a retrieval parameter (Track 08, Lesson 06 measured it for embeddings), not only a generation one.

### Step 6: the Brindle documents, with identifiers

Now the part keyword search is for. The program cuts each Brindle document into one chunk per line (46 chunks), builds the index twice, once with the plain tokenizer and once with one that keeps each identifier whole as well as in parts, and asks for the chunk that holds the answer to six queries.

```python
import re
from bm25 import BM25, words
from brindle import DOCS

# One chunk per line of each document (the heading line is dropped): the simplest chunking there is.
chunks = {f"{name}:{i}": line for name, text in DOCS.items()
          for i, line in enumerate(text.split("\n")[1:]) if line.strip()}
print(f"{len(DOCS)} documents -> {len(chunks)} chunks")

def keep_ids(text):
    """Lowercase words, plus every identifier such as sku-ent-2025 or err_4092 kept whole as well."""
    out = []
    for raw in re.findall(r"[A-Za-z0-9](?:[A-Za-z0-9_.\-]*[A-Za-z0-9])?", text):
        low = raw.lower()
        out.append(low)
        parts = re.findall(r"[a-z0-9]+", low)
        if len(parts) > 1:
            out.extend(parts)
    return out

print("words    :", words("Early SKU-ENT-2025 cancels with ERR_4092."))
print("keep_ids :", keep_ids("Early SKU-ENT-2025 cancels with ERR_4092."))

queries = [
    ("SKU-ENT-2025", "SKU-ENT-2025 is the legacy"),
    ("SKU-ENT-2026", "SKU-ENT-2026 is Enterprise"),
    ("ERR_4092", "Error ERR_4092 means"),
    ("ERR_4029", "Error ERR_4029 means"),
    ("What does it cost to cancel SKU-ENT-2025 early?", "SKU-ENT-2025 is the legacy"),
    ("What does error ERR_4029 mean?", "Error ERR_4029 means"),
]
for name, tk in (("words", words), ("keep_ids", keep_ids)):
    idx = BM25(chunks, k1=1.2, b=0.75, tokenize=tk)
    print(f"\n--- tokenizer: {name}  ({len(idx.postings)} distinct terms, avgdl {idx.avgdl:.1f})")
    for q, gold in queries:
        ranked = [c for c, _ in idx.search(q, 46)]
        rank = next(i for i, c in enumerate(ranked, 1) if gold in chunks[c])
        top = idx.search(q, 2)
        print(f"gold at rank {rank}  top1 {top[0][0]:20} {top[0][1]:6.2f} (#2 {top[1][1]:5.2f})  {q}")
```

**Output:**

```text
14 documents -> 46 chunks
words    : ['early', 'sku', 'ent', '2025', 'cancels', 'with', 'err', '4092']
keep_ids : ['early', 'sku-ent-2025', 'sku', 'ent', '2025', 'cancels', 'with', 'err_4092', 'err', '4092']

--- tokenizer: words  (268 distinct terms, avgdl 14.5)
gold at rank 2  top1 changelog.md:2        10.08 (#2  6.35)  SKU-ENT-2025
gold at rank 2  top1 changelog.md:2         8.23 (#2  5.32)  SKU-ENT-2026
gold at rank 1  top1 rate_limits.md:1       5.53 (#2  2.74)  ERR_4092
gold at rank 1  top1 rate_limits.md:2       5.97 (#2  2.54)  ERR_4029
gold at rank 2  top1 changelog.md:2        11.48 (#2  9.73)  What does it cost to cancel SKU-ENT-2025 early?
gold at rank 1  top1 rate_limits.md:2       8.71 (#2  5.09)  What does error ERR_4029 mean?

--- tokenizer: keep_ids  (290 distinct terms, avgdl 15.1)
gold at rank 2  top1 changelog.md:2        12.05 (#2  8.75)  SKU-ENT-2025
gold at rank 2  top1 changelog.md:2        10.26 (#2  7.59)  SKU-ENT-2026
gold at rank 1  top1 rate_limits.md:1       8.28 (#2  2.72)  ERR_4092
gold at rank 1  top1 rate_limits.md:2       9.12 (#2  2.47)  ERR_4029
gold at rank 2  top1 changelog.md:2        13.34 (#2 12.13)  What does it cost to cancel SKU-ENT-2025 early?
gold at rank 1  top1 rate_limits.md:2      11.84 (#2  4.95)  What does error ERR_4029 mean?
```

The error-code questions are won at rank 1 under both tokenizers, and the identifier-keeping tokenizer widens the gap between the best chunk and the second from 5.53 against 2.74 to 8.28 against 2.72 for `ERR_4092` (and from 5.97 against 2.54 to 9.12 against 2.47 for `ERR_4029`), which is what an exact match should look like. The two `SKU-ENT` queries put the gold chunk at rank 2, and the reason is instructive. The changelog line mentions both `SKU-ENT-2026` and `SKU-ENT-2025`, so for any query naming either of them it matches more terms than the plan line that actually answers. The full question ("what does it cost to cancel SKU-ENT-2025 early?") also contains `cancel` and `cost`, but the plan line says `cancellation` and `costs`, and with no stemming those are different terms. Rank 2 is the honest outcome of keyword matching with this tokenizer, and it is exactly what a reranker (Lesson 09) or a stemmed second field would fix.

### Step 7: against an embedding model, on identifiers and on claims

First the claims. The program embeds the 5,183 abstracts with `sentence-transformers/all-MiniLM-L6-v2` (384 dimensions, texts cut at 256 word pieces) and compares it with BM25 on the same 300 queries.

```python
import time, numpy as np
from sentence_transformers import SentenceTransformer
from scifact import load, evaluate
from bm25 import BM25

corpus, queries, qrels = load()
ids = list(corpus); qids = list(queries)
model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
print(f"model max_seq_length = {model.max_seq_length}, dimension = {model.get_sentence_embedding_dimension()}")
t0 = time.perf_counter()
D = model.encode([corpus[d] for d in ids], batch_size=64, normalize_embeddings=True)
print(f"embedded {len(ids):,} abstracts in {time.perf_counter() - t0:.0f} s on this machine's CPU -> matrix {D.shape}")
Q = model.encode([queries[q] for q in qids], normalize_embeddings=True)
np.save("emb_docs.npy", D); np.save("emb_queries.npy", Q)

S = Q @ D.T
dense = {q: [ids[j] for j in np.argsort(-S[i])[:100]] for i, q in enumerate(qids)}
idx = BM25(corpus)
lex = {q: [d for d, _ in idx.search(queries[q], 100)] for q in qids}
for name, run in (("BM25", lex), ("MiniLM dense", dense)):
    print(f"{name:<14}", {k: round(v, 3) for k, v in evaluate(run, qrels).items()})

# which queries does each side find that the other misses? (a relevant document in the top 10)
def hit(run, q): return any(d in qrels[q] for d in run[q][:10])
both = sum(hit(lex, q) and hit(dense, q) for q in qids)
only_lex = [q for q in qids if hit(lex, q) and not hit(dense, q)]
only_dense = [q for q in qids if hit(dense, q) and not hit(lex, q)]
neither = sum(not hit(lex, q) and not hit(dense, q) for q in qids)
print(f"\nrelevant document in the top 10: both {both}, BM25 only {len(only_lex)}, dense only {len(only_dense)}, neither {neither}  (of {len(qids)})")
for label, group in (("BM25 only", only_lex), ("dense only", only_dense)):
    for q in group[:3]:
        print(f"  {label}: {queries[q][:100]}")
```

**Output:**

```text
model max_seq_length = 256, dimension = 384
embedded 5,183 abstracts in 482 s on this machine's CPU -> matrix (5183, 384)
BM25           {'ndcg@10': 0.66, 'recall@10': 0.788, 'recall@100': 0.886}
MiniLM dense   {'ndcg@10': 0.648, 'recall@10': 0.788, 'recall@100': 0.925}

relevant document in the top 10: both 217, BM25 only 25, dense only 23, neither 35  (of 300)
  BM25 only: A total of 1,000 people in the UK are asymptomatic carriers of vCJD infection.
  BM25 only: Activation of PPM1D suppresses p53 function.
  BM25 only: Arterioles have a larger lumen diameter than venules.
  dense only: 0-dimensional biomaterials show inductive properties.
  dense only: AMP-activated protein kinase (AMPK) activation increases inflammation-related fibrosis in the lungs.
  dense only: Cells undergoing methionine restriction may activate miRNAs.
```

The small embedding model and BM25 are close. BM25 has nDCG@10 of 0.660 and the model 0.648; both have recall@10 of 0.788; the model has the better recall@100 (0.925 against 0.886). The BEIR paper's Table 2 lists bi-encoders below BM25 on this dataset (TAS-B 0.643, ANCE 0.507, DPR 0.318), so a model of 22.7 million parameters (counted in code) landing within 0.012 of BM25 is consistent with it, not a contradiction. The useful result is the overlap: for **217 of the 300 queries both** find a relevant abstract in the top 10, **25 only BM25**, **23 only the model**, and **35 neither**. The two methods disagree on 48 queries, which is the room Lesson 07 uses. The BM25-only examples are the ones with exact numbers and names ("1,000 people", "PPM1D", "arterioles"), the dense-only ones paraphrase.

The embedding model is not hopeless on codes with a small corpus, as the next program shows. It asks the same six identifier-style questions of the 46 Brindle chunks and prints the rank of the gold chunk.

```python
import numpy as np
from sentence_transformers import SentenceTransformer
from bm25 import BM25
from brindle import DOCS

chunks = {f"{name}:{i}": line for name, text in DOCS.items()
          for i, line in enumerate(text.split("\n")[1:]) if line.strip()}
ids = list(chunks)
model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
E_ = model.encode([chunks[i] for i in ids], normalize_embeddings=True)
bm = BM25(chunks)
queries = [
    ("SKU-ENT-2025", "SKU-ENT-2025 is the legacy"),
    ("ERR_4092", "Error ERR_4092 means"),
    ("ERR_4029", "Error ERR_4029 means"),
    ("What does error ERR_4029 mean?", "Error ERR_4029 means"),
    ("How do I cancel the old Enterprise plan?", "SKU-ENT-2025 is the legacy"),
    ("What if my signature is rejected?", "Error ERR_4029 means"),
    ("how long until my money comes back", "Refunds are paid back to the original"),
]
print(f"{'query':<42}{'BM25 rank':>10}{'dense rank':>11}")
for q, gold in queries:
    lex = [c for c, _ in bm.search(q, len(ids))]
    # BM25 returns only chunks that share a term; the rest are not ranked at all
    r_lex = next((i for i, c in enumerate(lex, 1) if gold in chunks[c]), None)
    s = E_ @ model.encode(q, normalize_embeddings=True)
    order = [ids[j] for j in np.argsort(-s)]
    r_dense = next(i for i, c in enumerate(order, 1) if gold in chunks[c])
    print(f"{q:<42}{('none' if r_lex is None else r_lex):>10}{r_dense:>11}")
print("\nthe two near-identical error lines, as cosine similarity to the query 'ERR_4092':")
s = E_ @ model.encode("ERR_4092", normalize_embeddings=True)
for j in np.argsort(-s)[:4]:
    print(f"  {s[j]:.3f}  {chunks[ids[j]][:80]}")
```

**Output:**

```text
query                                      BM25 rank dense rank
SKU-ENT-2025                                       2          3
ERR_4092                                           1          1
ERR_4029                                           1          1
What does error ERR_4029 mean?                     1          1
How do I cancel the old Enterprise plan?           2          1
What if my signature is rejected?                  2          2
how long until my money comes back                 2          2

the two near-identical error lines, as cosine similarity to the query 'ERR_4092':
  0.543  Error ERR_4092 means the rate limit was exceeded: wait for the number of seconds
  0.470  Error ERR_4029 means the request signature is invalid: check the signing secret
  0.298  Status: archived.
  0.251  After the fifth failure the endpoint is marked as disabled and an email is sent
```

With 46 chunks the embedding finds `ERR_4092` and `ERR_4029` at rank 1 too, and for the paraphrase "how do I cancel the old Enterprise plan" it is at rank 1 where BM25 is at rank 2. The risk is in the margin: the cosine similarity of `ERR_4092` to the right line is 0.543 and to the line about the other error code is 0.470, a gap of 0.07, while BM25's scores were 8.28 against 2.72. A gap that small is what fails when the corpus has hundreds of such lines. The last program makes that visible with a constructed corpus: $N$ lines of the form `Error ERR_<code> means <one of 30 meanings>.`, with each code unique, and queries that name a code.

```python
import random, numpy as np
from sentence_transformers import SentenceTransformer
from bm25 import BM25

# CONSTRUCTED: error-code lines. 30 meanings are shared by hundreds of codes, so the number is the only thing that tells two lines apart.
meanings = ["the rate limit was exceeded", "the request signature is invalid", "the request body is too large", "the API key has expired",
    "the account is suspended", "the region is not available", "the webhook endpoint did not answer", "the plan does not include this feature",
    "the page size is above 200", "the session token was revoked", "the sandbox is being reset", "the order form is not signed",
    "the invoice is overdue", "the backup is still running", "the record was already deleted", "the SAML assertion is invalid",
    "the retry limit was reached", "the timestamp is too old", "the signing secret is missing", "the export is not ready",
    "the tenant id is unknown", "the payment method was declined", "the quota for this month is used up", "the file type is not allowed",
    "the request was blocked by a policy", "the idempotency key was reused", "the cursor is no longer valid", "the cluster is read only",
    "the certificate has expired", "the template does not exist"]
rng = random.Random(7)
all_codes = rng.sample(range(1000, 10000), 1000)
lines = {c: f"Error ERR_{c} means {meanings[rng.randrange(30)]}." for c in all_codes}

model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
def acc(n, template):
    codes = all_codes[:n]
    texts = {c: lines[c] for c in codes}
    bm = BM25({c: t for c, t in texts.items()})
    E = model.encode([texts[c] for c in codes], normalize_embeddings=True, batch_size=128)
    qs = [template.format(c) for c in codes[:100]]
    Q = model.encode(qs, normalize_embeddings=True)
    d_hit = sum(codes[int(np.argmax(Q[i] @ E.T))] == codes[i] for i in range(len(qs)))
    b_hit = sum(bm.search(qs[i], 1)[0][0] == codes[i] for i in range(len(qs)))
    return b_hit, d_hit

print("top-1 hits out of min(100, N) queries; the corpus has N lines, each with its own code")
for template in ("ERR_{}", "What does error ERR_{} mean?"):
    print(f"\nquery form: {template!r}")
    print(f"{'N':>6}{'BM25':>7}{'MiniLM':>8}")
    for n in (30, 100, 300, 1000):
        b, d = acc(n, template)
        print(f"{n:>6}{b:>7}{d:>8}   (of {min(n, 100)})", flush=True)
```

**Output:**

```text
top-1 hits out of min(100, N) queries; the corpus has N lines, each with its own code

query form: 'ERR_{}'
     N   BM25  MiniLM
    30     30      25   (of 30)
   100    100      64   (of 100)
   300    100      52   (of 100)
  1000    100      40   (of 100)

query form: 'What does error ERR_{} mean?'
     N   BM25  MiniLM
    30     30      21   (of 30)
   100    100      49   (of 100)
   300    100      36   (of 100)
  1000    100      23   (of 100)
```

This is a constructed test, so the percentages describe this setup and not a typical corpus: 30 meanings shared across hundreds of codes mean the number is the only thing that separates two lines. BM25 gets every query right at every size, because a code that appears in exactly one line has the highest idf there is. The embedding model gets 25 of 30 right with 30 lines, 64 of 100 with 100, 52 of 100 with 300, 40 of 100 with 1,000, and when the query is the full question "What does error ERR_xxxx mean?" the figures fall to 21 of 30, 49, 36 and 23 of 100. More lines that look alike give the nearest-neighbour search more near-ties, and a number is a poor thing to embed. This is the case the golden rule is about; the same experiment on claims (the previous step) is the case where the model is as good as BM25. Both statements are measured.

---

## 6. Going Deeper: Standard Practice and Where BM25 Ends

**What Lucene and Elasticsearch add.** The defaults are `k1 = 1.2` and `b = 0.75` in both; Elasticsearch documents `k1` as the control of term-frequency saturation and `b` as the control of how much document length normalises the term frequency, and a third setting, `discount_overlaps`, that by default does not count tokens at the same position (as a synonym filter produces) when computing the length. The Lucene page describes the length handling through a per-document "norm" that the similarity computes at index time, so a real engine's length factor is not guaranteed to match this lesson's code to the last digit. I did not run Lucene for this lesson: the comparison above is between this lesson's BM25 and the `rank_bm25` package, and the formula and the defaults are those of the Lucene and Elasticsearch documentation.

**Fields.** The BEIR run indexed title and text as separate fields; Robertson and Zaragoza present BM25F (their Section 3.6) as the way to give a title more weight without letting a short field fool the length factor: term frequencies from the fields are combined with weights before the saturation function is applied, instead of adding two BM25 scores. A practical consequence for RAG: if every chunk has a heading, put it in its own field or repeat the section title in the text of every chunk, and measure that it helps.

**Why not just stem, remove stopwords and call it done.** Step 4 showed the answer: it depends on the text. For prose, stemming is the largest lever. For identifiers, the right tool is a tokenizer that emits the whole string and its parts, the thing the `keep_ids` function in Step 6 does, and it should be applied to the query and to the documents alike.

**The word `BM25` hides choices.** The idf form (with or without the `1 +`), the $(k_1+1)$ numerator (harmless), the tokenizer, whether fields are combined, the treatment of repeated query terms (the survey says the original had a term for within-query frequency and later versions made it linear). Two systems that both say BM25 can differ by more than the 0.005 between this lesson's run and the benchmark paper's, as the `rank_bm25` comparison showed.

**Where BM25 ends.** It cannot use a word that is not in the document. The BEIR paper lists methods that add the missing words: docT5query expands each document with generated queries and, in the paper's table, scores 0.675 on SciFact against BM25's 0.665; DeepCT and SPARTA, which learn term weights, score lower (0.630 and 0.582). A cross-encoder reranker over BM25's top 100 scores 0.688 there (BM25+CE). Those methods cost more at indexing or at query time; Lessons 07 to 09 pick up two of them.

---

## 7. Hands-On Lab: Break the Tokenizer, Move the Constants

**Goal.** By the end you will have a BM25 ranker you wrote, a measurement of what each choice is worth on a real benchmark, and one tokenizer bug you introduced on purpose and found.

**Setup.** Save `bm25.py`, `scifact.py` and `brindle.py` in one folder and install `sentence-transformers`, `rank-bm25` and `snowballstemmer` in a virtual environment. Step 1 needs only the standard library.

### Step 1: by hand and by program

Run Program 1. Then change the query to `cancellation fee` and, before running, write down which document wins and by how much.

### Change one thing and predict

In Program 1, make `d4` longer by appending "and so on and so forth and so on and so forth" (12 more tokens, 28 in all). **Predict** whether `d4` still beats `d1`, and whether the contribution of `early` in `d4` goes up or down.

<details>
<summary>Answer</summary>

The count of `early` in `d4` is still 2 but `dl` is now 28, so `K` rises from 1.777 to 2.276 and the contribution of `early` falls from 0.8075 to 0.7132 (the same for `cancellation`), and `fee` falls from 0.2826 to 0.2395. `d4` totals 1.6658. `d1` rises, from 1.7996 to 1.9814, because the average length went up to 12.75 and `d1` is now shorter than average. So `d1` wins, and the filler cost `d4` 0.23 points without changing a word that matches. That is how length normalisation is meant to work, and why a chunk padded with boilerplate headers loses to a clean one.
</details>

### Step 2: the `b` column

Run the grid program of Step 3 for `k1 = 1.2` only and print nDCG@10 for $b$ from 0 to 1 in steps of 0.1. Find the first $b$ at which you can no longer tell the cells apart from the one at 0.75, given that 300 queries cannot resolve a difference below about 0.01.

### Step 3: break the tokenizer

Replace `words` in `bm25.py` with `lambda t: t.lower().split()` (split on whitespace only, so punctuation stays glued to words) and rerun Step 1. Report nDCG@10 and recall@100, and print five query terms that no longer match anything because of a trailing comma or parenthesis.

### Step 4: your own identifier test

Add a line to the Brindle documents with an identifier of your own (for example `ERR_4092B`) and a second with `ERR_4092` followed by a full stop. Run Step 6's program and check whether both are found by the query `ERR_4092`, with each tokenizer.

### Stretch

Implement BM25F for SciFact: keep the title and the abstract as two fields, weight the title's term counts by 2 or 3 before the saturation function, and compare with the single-field number. No solution is given.

### What you should have noticed

Constants are cheap to change and rarely matter; the tokenizer changes what the index can see. A shorter document with the same count scores higher, a repeated word scores a little higher, and a word in every document scores nothing. Nobody should say "we use BM25" without saying which tokenizer and which idf.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Searching for a code returns nothing, or the wrong page.</b></summary>

**Situation.** Users search for `ERR_4092` and the keyword leg of the system returns no result, although the documents contain the string.

**Question.** What do you check?

**Answer.** Run the document and the query through the *same* tokenizer function and print the token lists side by side, as the first lines of the output of Step 6 do. If one side holds `err_4092` and the other `err` and `4092`, they cannot match. Then check whether the query went through a query parser that treats a character (`-`, `:`, `/`) as an operator; and whether punctuation at the end of a sentence stayed attached (`ERR_4092.` as one token). A pass: the token lists share the identifier. A fail: no common token.
</details>

<details>
<summary><b>Checkpoint 2: Quality dropped after changing the analyzer.</b></summary>

**Situation.** A change from a plain to a stemmed analyzer improves most queries but a few product-name queries now return unrelated pages.

**Question.** How do you decide whether to keep the change?

**Answer.** Measure on a fixed set of queries with known answers, before and after, and split the result by query type, not only the average. Step 4 shows stemming lifts recall on scientific prose by 0.039 at rank 100, and its stemmer examples show the cost for names (`postgres` to `postgr`). If the average rises and the name queries fall, index two fields (stemmed and exact) and score both. Pass: the average rises and no query type falls by more than the noise you measured. Fail: a type falls and you have no per-type table.
</details>

<details>
<summary><b>Checkpoint 3: A BM25 number does not reproduce.</b></summary>

**Situation.** A teammate reports nDCG@10 of 0.655 with a Python package and you get 0.660 with your own code, and a paper says 0.665.

**Question.** Which of the three is wrong?

**Answer.** Possibly none. Step 1 shows two correct-looking implementations disagree on the top 10 for 290 of 300 queries and differ by 0.005 on the metric, because their idf formulas treat common words differently; the paper's run used a different engine and field setup. Before comparing numbers, compare: the tokenizer, the idf, `k1` and `b`, whether the title is indexed, which queries are scored, and the cutoff. A pass: you can explain each difference. A fail: "it is all BM25".
</details>

---

## Key takeaways

- **What does BM25 compute?** For each query term, rarity (idf) times a saturating term-frequency factor times a length discount, summed; with `k1` 1.2 and `b` 0.75 a term repeated twice in a document the size of the average one counts 1.375 times as much as once, never more than 2.2 times.
- **What does the inverted index buy?** Reading only the posting lists of the query's terms, but on natural-language queries the common words make that 14,941 postings per query against 5,183 documents, and dropping terms with idf below 0.1 cut it to 6,446 with no change in the metrics.
- **Do `k1` and `b` need tuning?** Not much on SciFact: the whole grid of three `k1` and five `b` values spans nDCG@10 0.642 to 0.666 and the defaults score 0.660; chunking into 50-word pieces left `b` flat between 0.606 and 0.612.
- **What matters more than the constants?** The tokenizer: Snowball stemming lifted SciFact from 0.660 to 0.687 nDCG@10 and from 0.886 to 0.925 recall@100, while it would cut `kubernetes` to `kubernet` and `postgres` to `postgr`, so identifiers need a second, exact field.
- **Is `rank_bm25` the same as Lucene's BM25?** No: its idf floors common words at 1.810 where Lucene gives `the` 0.005, its top 10 matched ours on 10 of 300 queries, and its nDCG@10 was 0.655 against 0.660.
- **Does keyword search beat embeddings?** On SciFact they are close (0.660 against 0.648 nDCG@10 for MiniLM) and disagree on 48 of 300 queries; on a constructed corpus of unique error codes BM25 got every query right while MiniLM fell from 25 of 30 to 40 of 100 as the corpus grew to 1,000 lines.
- **What does BM25 not do?** It cannot use a word the document lacks (the claim "1,000 genomes project" against an abstract that never says it), and it does not rank a one-line summary above the section that holds the detail; a reranker or a second leg has to.

## Glossary: terms in one line

- **inverted index**: a map from each term to the list of documents that contain it, with counts.
- **posting list**: the list of `(document, term frequency)` entries for one term.
- **tf (term frequency)**: how many times a term occurs in one document.
- **df (document frequency)**: how many documents contain a term.
- **idf**: a weight that is large for rare terms and near zero for terms in almost every document.
- **saturation**: the flattening of the tf factor so that each extra occurrence counts less, controlled by `k1`.
- **length normalisation**: the discount for long documents, controlled by `b`.
- **tokenizer / analyzer**: the code that turns text into index terms; the same one must run on documents and queries.
- **stemming**: cutting words to a common stem so `mutations` and `mutation` match.
- **nDCG@10**: a ranking score for the top 10 that rewards relevant documents near the top.

---

## Further Reading & Sources

All of these were opened for this lesson (read on 2026-12-26).

- [The Probabilistic Relevance Framework: BM25 and Beyond (Robertson and Zaragoza, 2009)](https://www.staff.city.ac.uk/~sbrp622/papers/foundations_bm25_review.pdf) - Section 3.4 and 3.5 (the formula, the ranges of `k1` and `b`, the variations), Section 3.6 (BM25F).
- [BEIR: A Heterogenous Benchmark for Zero-shot Evaluation of Information Retrieval Models (Thakur et al., 2021)](https://arxiv.org/abs/2104.08663) - Table 1 (dataset statistics), Table 2 (nDCG@10 per model), Table 9 (recall@100).
- [Apache Lucene BM25Similarity](https://lucene.apache.org/core/9_9_0/core/org/apache/lucene/search/similarities/BM25Similarity.html) - the idf formula and the default `k1` and `b`.
- [Elasticsearch: similarity module](https://www.elastic.co/guide/en/elasticsearch/reference/current/index-modules-similarity.html) - the BM25 settings and their defaults.
- [mteb/scifact on the Hugging Face hub](https://huggingface.co/datasets/mteb/scifact) - the data used in Section 5 (the BEIR SciFact copy).
- [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) - the embedding model.
- Related lessons: [Lesson 05, The Retrieval Step](../05-the-retrieval-step/README.md) and [Track 08, Lesson 06: Chunking, fixed-size strategies](../../08-embeddings-and-vector-databases/06-chunking-fixed-size-strategies/README.md).

---

## Next

Continue to **[07-hybrid-search](../07-hybrid-search/README.md)** to combine the keyword ranking of this lesson with the embedding ranking of Lesson 05, and to measure whether the combination beats each alone.
