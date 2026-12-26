# Naive RAG End to End

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Naive RAG:**
> **Build the plain loop first (load, split, embed, search, prompt, answer), measure it on questions whose answers you know, and let the measured failures choose what to add.** The loop is about forty lines and works on a demo. Its failures are not random: they come from a handful of places (where the text is cut, what the embedding cannot tell apart, which documents are in the index, what happens when nothing relevant exists, and what the model does with the passages). Every later lesson in this track repairs one of them. This one gives you the baseline to repair and the numbers to tell whether you did.

---

After this lesson you can build a complete retrieval-augmented question answerer from scratch, in the standard library and again with a real embedding model and a real language model, name what each stage hands to the next, count the chunks, the bytes and the prompt tokens before running anything, and reproduce five concrete failures with numbers: a clause cut away from its subject, two plan names the embedding cannot separate, an archived document that outranks the current one, a duplicate index after a second run, and an off-topic question that still retrieves something. The corpus is the constructed set of 14 short documents of the made-up company "Brindle Cloud" listed below. Nothing in it is real, so no model can know it.

## 1. The question this lesson answers

What is the smallest system that deserves the name RAG, and what does it get wrong? A reader who has finished Lesson 00 knows why facts should live in an index. This lesson builds that index and the loop around it end to end, so that the later lessons (ingestion, parsing, retrieval, reranking, prompts, evaluation) each have something concrete to improve. By the end you should be able to look at a wrong answer and say which of the five places it went wrong in, rather than "the model hallucinated".

---

## 2. Visual Mental Models: Two Paths and Five Failure Points

### The offline path: building the index

```mermaid
flowchart TD
    D["Documents: files, pages, tickets"] -- "load" --> T["Plain text and metadata"]
    T -- "split" --> C["Chunks of about 40 words"]
    C -- "embed" --> V["One vector per chunk"]
    V -- "store" --> I["Index: vectors, text, source ids"]
```

Everything on this path happens before any user asks anything, and it is the part that decides what can ever be found. A fact that is lost in loading or cut apart in splitting cannot be recovered by a better model later. The index stores three things for every chunk: the vector (used to search), the text (used to build the prompt) and the source id (used to cite and to delete).

### The online path: answering one question

```mermaid
flowchart TD
    Q["Question"] -- "embed with the same model" --> QV["Query vector"]
    QV -- "nearest k by cosine" --> H["Top-k chunks with scores"]
    H -- "paste into a template" --> P["Prompt: instruction, passages, question"]
    P -- "generate" --> A["Answer"]
```

The question is embedded with the *same* model that embedded the chunks, because the two sets of vectors must live in one space. The search returns the k nearest chunks, whatever their score. The template turns them into a prompt, and the model produces the answer. Nothing in this path asks whether the chunks are any good.

### Where it fails

```mermaid
flowchart TD
    F1["1. Split: a clause loses its subject"] --> F2["2. Embed: near-identical names get near-identical vectors"]
    F2 --> F3["3. Index: stale or draft documents, duplicates"]
    F3 --> F4["4. Search: always returns k, even for off-topic questions"]
    F4 --> F5["5. Generate: the model misreads or ignores the passages"]
```

The numbering follows the pipeline, so a wrong answer can be traced from the end backwards: was the right text in the prompt? If yes, the model misread it (5). If not, was it retrieved but cut (4, a threshold or k problem), in the index at all (3), separable from its neighbours by the embedding (2) and whole after splitting (1)? Barnett et al. (2024) list seven failure points from three case studies, which overlap with these five; the closest matches are "missing content", "missed the top ranked documents", "not extracted" and "not in context".

---

## 3. Worked Example: Counting Before Running

> [!NOTE]
> **A constructed scenario, not a real incident.** The corpus is the made-up Brindle Cloud set listed in Section 5. The numbers below were computed from it (Program 1 of Section 4 and the counts in Section 5 reproduce them).

**Setup.** The 14 documents hold 671 words in all, between 24 (the draft) and 83 (the plans page). The loader splits each document into windows of 40 words that start every 32 words (an **overlap** of 8, so the stride is 32). The count per document is $\lceil (L - O) / (S - O) \rceil$ for a document of $L$ words, window $S$ and overlap $O$. Summed over the 14 documents that is **25 chunks**; the code and the formula agree. With no overlap the same corpus also gives 25 chunks and stores 671 words. With the overlap of 8, 759 words are stored (13% more), and with an overlap of 20 there are 28 chunks and 951 words (42% more). Overlap buys protection against a cut in the wrong place and pays for it in storage, embedding time and duplicate-looking passages in the top-k.

**The index.** The embedding model (all-MiniLM-L6-v2, 384 dimensions) turns 25 chunks into a 25 by 384 matrix of float32 numbers, 25 × 384 × 4 = **38,400 bytes**. A corpus of one million chunks would need 1,000,000 × 384 × 4 = 1,536,000,000 bytes (1.43 GiB) for the raw vectors alone, before any search structure. The prompt for one question carries k chunks of about 30 words each (the mean chunk of this corpus is 30.4 words), so with k = 3 the passages are about 90 words.

**What goes wrong, and the fix.** The plans page is 83 words and splits into three chunks. The sentence about SKU-ENT-2026 ends up in one chunk and its price clause, "costs 25 percent of the remaining annual fee", can land in the next, where the plan name is no longer present. A search for "cancel SKU-ENT-2026" then finds the chunk with the name and not the one with the number. The toy loop of Section 4 shows the cut in its printed prompt: the right *document* comes back first for every test question, while the plan name and its price clause sit in different chunks. This is why Section 5 measures two different hit rates: the gold **document** at rank 1 (the coarse test) and a chunk that actually **contains the answer** at rank 1 (the one that counts). The fix is not one thing: bigger windows, splitting on structure (Lesson 03), a parent-child layout, or a reranker (Lesson 09). The lesson's job is to make the cut visible in numbers, then the later lessons choose a repair.

---

## 4. Runnable Python Example: The Whole Loop in the Standard Library

Both programs use only the standard library, so the Run button works. The "embedding" is a TF-IDF bag-of-words vector and the "generator" is a toy that copies the sentence sharing the most words with the question. They are stand-ins so that the loop fits in a browser; Section 5 replaces them with a real embedding model and a real language model, and the numbers there are the ones to trust.

### Program 1: load, split, embed, retrieve, prompt, answer

```python
# A complete naive RAG loop with the standard library only: load -> split -> embed -> top-k -> prompt -> answer.
# The "embedding" is a bag-of-words vector and the "generator" is a toy that copies the best sentence.
# Both are stand-ins so the loop runs in a browser; Section 5 swaps in a real embedding model and a real LLM.
import math, re
from collections import Counter

DOCS = {   # constructed documents of a made-up company, Brindle Cloud
 "plans.md": "SKU-PRO-2024 is Pro: month to month, cancel at any time with no fee, 600 API requests per minute. SKU-ENT-2026 is Enterprise: a 12 month term. Early cancellation before the end of the term costs 25 percent of the remaining annual fee. SKU-ENT-2025 is the legacy Enterprise plan: early cancellation costs 10 percent of the remaining annual fee.",
 "refunds.md": "A customer may ask for a refund within 14 days of the first payment on a plan. Refunds are paid back to the original payment method within 7 business days.",
 "sla.md": "Brindle Cloud promises 99.95 percent monthly uptime on the API. If monthly uptime is below 99.95 percent but at least 99.0 percent, the service credit is 10 percent of that month's fee. If monthly uptime is below 99.0 percent, the credit is 25 percent.",
 "rate_limits.md": "The Pro plan allows 600 requests per minute. Error ERR_4092 means the rate limit was exceeded: wait for the Retry-After header. Error ERR_4029 means the request signature is invalid.",
}

def words(t): return re.findall(r"[a-z0-9_.-]+", t.lower())

def split(text, size=30, overlap=8):                       # fixed windows of `size` words, stride size - overlap
    w = text.split(); step = size - overlap
    return [" ".join(w[i:i + size]) for i in range(0, max(1, len(w) - overlap), step)]

chunks = [(doc, i, c) for doc, text in DOCS.items() for i, c in enumerate(split(text))]
df = Counter(w for _, _, c in chunks for w in set(words(c)))
def embed(text):                                           # tf-idf vector as a dict
    tf = Counter(words(text))
    return {w: n * math.log(1 + len(chunks) / df[w]) for w, n in tf.items() if w in df}
def cosine(a, b):
    dot = sum(v * b.get(w, 0.0) for w, v in a.items())
    na = math.sqrt(sum(v * v for v in a.values())); nb = math.sqrt(sum(v * v for v in b.values()))
    return dot / (na * nb) if na and nb else 0.0

index = [(doc, i, c, embed(c)) for doc, i, c in chunks]
print(f"{len(DOCS)} documents -> {len(chunks)} chunks; vocabulary of {len(df)} words")

def retrieve(question, k=2):
    q = embed(question)
    return sorted(((cosine(q, v), doc, i, c) for doc, i, c, v in index), reverse=True)[:k]

def build_prompt(question, hits):
    ctx = "\n".join(f"[{n}] ({doc}#{i}) {c}" for n, (s, doc, i, c) in enumerate(hits, 1))
    return f"Answer using only the context.\n\nContext:\n{ctx}\n\nQuestion: {question}\nAnswer:"

def toy_generate(question, hits):                          # copies the sentence that shares most words with the question
    q = set(words(question)); best = max((s for _, _, _, c in hits for s in re.split(r"(?<=[.])\s", c)), key=lambda s: len(q & set(words(s))))
    return best

question = "What does it cost to cancel SKU-ENT-2026 early?"
hits = retrieve(question)
for s, doc, i, c in hits: print(f"score {s:.3f}  {doc}#{i}: {c[:60]}...")
print("\n" + build_prompt(question, hits) + "\n")
print("toy answer:", toy_generate(question, hits))

# a tiny test set: which document should come back first?
tests = [("How long do I have to ask for a refund?", "refunds.md"), ("What does error ERR_4092 mean?", "rate_limits.md"),
         ("What service credit applies below 99.0 percent uptime?", "sla.md"), ("What does it cost to cancel SKU-ENT-2025 early?", "plans.md")]
hit1 = sum(retrieve(q, 1)[0][1] == doc for q, doc in tests)
print(f"\ngold document ranked first for {hit1} of {len(tests)} test questions")
```

**Output:**

```text
4 documents -> 7 chunks; vocabulary of 92 words
score 0.377  plans.md#0: SKU-PRO-2024 is Pro: month to month, cancel at any time with...
score 0.099  plans.md#1: 12 month term. Early cancellation before the end of the term...

Answer using only the context.

Context:
[1] (plans.md#0) SKU-PRO-2024 is Pro: month to month, cancel at any time with no fee, 600 API requests per minute. SKU-ENT-2026 is Enterprise: a 12 month term. Early cancellation before the end
[2] (plans.md#1) 12 month term. Early cancellation before the end of the term costs 25 percent of the remaining annual fee. SKU-ENT-2025 is the legacy Enterprise plan: early cancellation costs 10 percent

Question: What does it cost to cancel SKU-ENT-2026 early?
Answer:

toy answer: SKU-PRO-2024 is Pro: month to month, cancel at any time with no fee, 600 API requests per minute.

gold document ranked first for 4 of 4 test questions
```

Read the output as the loop's whole story. The retrieval step is right at the level of documents: all four test questions get the right file first. But the answer to the SKU-ENT-2026 question is wrong, and there are two causes, both visible. The first is in the prompt: the 30-word window cut the plans page so that chunk 0 holds the plan names but ends before the price, and chunk 1 holds the price but begins with "12 month term" and then names *another* plan, SKU-ENT-2025, with a different price. The second is the toy generator, which picks the sentence sharing the most words with the question; three sentences tie on one shared word and it returns the first, the Pro plan's "no fee". I checked that the second cause is real by re-running with windows of 60 and of 15 words: the chunk count changed (4 and 15) and the toy answer did not. A real model reads both chunks and can still be misled by the second price (Section 5 shows what Qwen does). A hit rate computed on documents would report this system as perfect, which is the reason for the two hit rates of Section 5.

### Program 2: three failures, each fixed by one line

```python
# Three failures of the naive loop, reproduced with the standard library and fixed one line at a time.
import math, re
from collections import Counter

DOCS = {   # (status, text): constructed
 "refunds.md":          ("published", "A customer may ask for a refund within 14 days of the first payment. Refunds are paid within 7 business days."),
 "refunds_archive.md":  ("archived",  "A customer may ask for a refund within 30 days of the first payment. Refunds are paid within 10 business days."),
 "billing_v1_DRAFT.md": ("draft",     "All plans carry a 0 percent early cancellation fee. A refund is available within 60 days of the first payment."),
 "rate_limits.md":      ("published", "The Pro plan allows 600 requests per minute. Error ERR_4092 means the rate limit was exceeded."),
}
def words(t): return re.findall(r"[a-z0-9_]+", t.lower())
def vec(t, df, n): return {w: c * math.log(1 + n / df[w]) for w, c in Counter(words(t)).items() if w in df}
def cos(a, b):
    d = sum(v * b.get(w, 0) for w, v in a.items()); na = math.sqrt(sum(v * v for v in a.values())); nb = math.sqrt(sum(v * v for v in b.values()))
    return d / (na * nb) if na and nb else 0.0

def ingest(store, docs):                                   # the naive job: always append
    for doc_id, (status, text) in docs.items(): store.append({"doc": doc_id, "status": status, "text": text})
def search(store, q, k=3, only=None, floor=0.0):
    df = Counter(w for r in store for w in set(words(r["text"]))); n = len(store)
    scored = sorted(((cos(vec(q, df, n), vec(r["text"], df, n)), r["doc"], r["status"]) for r in store if only is None or r["status"] == only), reverse=True)
    return [s for s in scored[:k] if s[0] >= floor]

store = []
ingest(store, DOCS)
q = "How many days do I have to ask for a refund?"
print("1. stale documents. Top 3 for:", q)
for s, d, st in search(store, q): print(f"   {s:.3f} {d} ({st})")
print("   with a status filter (published only):")
for s, d, st in search(store, q, only="published"): print(f"   {s:.3f} {d} ({st})")

ingest(store, DOCS)                                        # the nightly job runs again
print(f"\n2. append-only re-run: {len(store)} rows for {len(DOCS)} documents. Top 3 for:", q)
for s, d, st in search(store, q, only="published"): print(f"   {s:.3f} {d}")
one_per_doc = {}
for r in store: one_per_doc.setdefault(r["doc"], r)             # keep the first row seen for each document id
store = list(one_per_doc.values())
print(f"   after keeping one row per document id: {len(store)} rows")

print("\n3. a question the documents cannot answer")
for q2 in ("What is the capital of France?", "What does error ERR_4092 mean?"):
    best = search(store, q2, k=1, only="published")[0]
    print(f"   {best[0]:.3f} best score for {q2!r}: {'abstain' if best[0] < 0.2 else 'answer'} (floor 0.2)")
```

**Output:**

```text
1. stale documents. Top 3 for: How many days do I have to ask for a refund?
   0.543 refunds_archive.md (archived)
   0.543 refunds.md (published)
   0.223 billing_v1_DRAFT.md (draft)
   with a status filter (published only):
   0.543 refunds.md (published)
   0.000 rate_limits.md (published)

2. append-only re-run: 8 rows for 4 documents. Top 3 for: How many days do I have to ask for a refund?
   0.543 refunds.md
   0.543 refunds.md
   0.000 rate_limits.md
   after keeping one row per document id: 4 rows

3. a question the documents cannot answer
   0.119 best score for 'What is the capital of France?': abstain (floor 0.2)
   0.368 best score for 'What does error ERR_4092 mean?': answer (floor 0.2)
```

Failure 1: the archived and current refund documents tie at 0.543, because they differ in one number; which one is listed first is decided by how the sort treats a tie, not by which is correct. The draft that was never published is third. A one-line filter on `status` removes both. Failure 2: running the nightly job twice doubles the index, and the top-3 then holds the same document twice, so one slot in the prompt is wasted on a duplicate and the other documents are pushed down. Failure 3: with no floor, the search returns its k best chunks even for "What is the capital of France?"; with a floor of 0.2 (a constructed number for this toy, not a recommendation) the off-topic question abstains and the in-domain one answers. A real floor has to be measured on real scores, which is what Section 5 does with the real embedding model.

---

## 5. Practical CLI Workflows: A Real Embedding Model and a Real Generator

These ran on this machine on 2026-12-26 with Python 3.13, `torch` 2.16.0 (CPU build), `transformers` 5.27.1 and `sentence-transformers` 6.3.0. The embedding model is `sentence-transformers/all-MiniLM-L6-v2` (384 dimensions; its model card says text longer than 256 word pieces is truncated, and it was trained on over a billion sentence pairs). The generator is `Qwen/Qwen2.5-0.5B-Instruct`, greedy decoding, at most 40 new tokens, system message "Answer in one short sentence." A 0.5B generator is much weaker than a hosted model; the retrieval numbers carry over better than the generation numbers do. These blocks need those libraries, so they are plain blocks.

### Step 0: the corpus and the helpers

Save this as `brindle.py`. It is the constructed company used across this track: fourteen short documents, including an **archived** refund policy (replaced on 2026-03-01) and a **draft** that was never published, plus 16 questions each with its gold document and the strings that count as a correct answer.

```python
# Constructed corpus: Brindle Cloud is a made-up company. Every fact below is invented for this lesson.
DOCS = {
 "plans.md": """# Plans and SKUs
Brindle Cloud sells three plans.
SKU-STR-2024 is Starter: month to month, cancel at any time with no fee.
SKU-PRO-2024 is Pro: month to month, cancel at any time with no fee, 600 API requests per minute.
SKU-ENT-2026 is Enterprise: a 12 month term. Early cancellation before the end of the term costs 25 percent of the remaining annual fee.
SKU-ENT-2025 is the legacy Enterprise plan, closed to new customers: early cancellation costs 10 percent of the remaining annual fee.""",
 "refunds.md": """# Refund policy
Status: published, effective 2026-03-01.
A customer may ask for a refund within 14 days of the first payment on a plan.
Refunds are paid back to the original payment method within 7 business days.
Usage charges for API calls already made are not refunded.""",
 "refunds_archive.md": """# Refund policy (archived, replaced on 2026-03-01)
Status: archived.
A customer may ask for a refund within 30 days of the first payment on a plan.
Refunds are paid back within 10 business days.""",
 "billing_v1_DRAFT.md": """# Billing rules v1 DRAFT
Status: draft, never published.
All plans carry a 0 percent early cancellation fee.
Refunds are available within 60 days.""",
 "sla.md": """# Service level agreement
Brindle Cloud promises 99.95 percent monthly uptime on the API.
If monthly uptime is below 99.95 percent but at least 99.0 percent, the customer gets a service credit of 10 percent of that month's fee.
If monthly uptime is below 99.0 percent, the service credit is 25 percent of that month's fee.
Credits must be requested within 30 days of the end of the month.""",
 "rate_limits.md": """# API rate limits
The Pro plan allows 600 requests per minute. The Enterprise plans allow 6,000 requests per minute.
Error ERR_4092 means the rate limit was exceeded: wait for the number of seconds in the Retry-After header.
Error ERR_4029 means the request signature is invalid: check the signing secret and the request timestamp.
Page size for list endpoints is at most 200 items.""",
 "retention.md": """# Data retention
Request logs are kept for 90 days. Database backups are kept for 35 days.
After an account is closed, customer data is deleted within 30 days.
A customer can ask for earlier deletion of a single record through the privacy portal.""",
 "support.md": """# Support hours
Standard support answers Monday to Friday, 08:00 to 18:00 UTC.
Enterprise customers have 24 hour support for severity 1 incidents, with a first response within 30 minutes.
Severity 2 incidents get a first response within 4 business hours on every plan.""",
 "security.md": """# Security
Data is encrypted at rest with AES-256 and in transit with TLS 1.2 or newer.
API keys can be rotated at any time; keys that are not rotated expire after 90 days.
Single sign-on with SAML 2.0 is available on Enterprise plans only.""",
 "onboarding.md": """# Onboarding
A new Enterprise account is set up within 5 business days of the signed order form.
Every account gets a sandbox with test data. The sandbox is reset every Sunday at 00:00 UTC.
Pro and Starter accounts are active immediately after the first payment.""",
 "regions.md": """# Regions
Data can be stored in eu-north or us-east. The region is chosen when the account is created and cannot be changed afterwards.
Moving to another region needs a new account and an export of the old one.""",
 "webhooks.md": """# Webhooks
A failed webhook delivery is retried 5 times, after 1, 2, 4, 8 and 16 minutes.
After the fifth failure the endpoint is marked as disabled and an email is sent to the account owner.
Each delivery carries a signature header that the receiver must check.""",
 "changelog.md": """# Changelog
2026-03-01, version 4.2: the refund window changed from 30 days to 14 days. Refunds are now paid within 7 business days.
2026-01-15, version 4.1: Pro plan limit raised from 300 to 600 requests per minute.
2025-11-02, version 4.0: SKU-ENT-2026 introduced, SKU-ENT-2025 closed to new customers.""",
 "invoices.md": """# Invoices
Invoices are issued on the first day of each month and are due within 30 days.
Late payments add interest of 1.5 percent per month.
Tax is added at the rate of the billing country.""",
}
# (question, gold document, strings of which one must appear in a correct answer)
QA = [
 ("How long do I have to ask for a refund?", "refunds.md", ("14 days",)),
 ("What does it cost to cancel an Enterprise SKU-ENT-2026 contract early?", "plans.md", ("25 percent", "25%")),
 ("What does it cost to cancel SKU-ENT-2025 early?", "plans.md", ("10 percent", "10%")),
 ("What does error ERR_4092 mean?", "rate_limits.md", ("rate limit",)),
 ("What does error ERR_4029 mean?", "rate_limits.md", ("signature",)),
 ("What service credit do I get if uptime was 99.5 percent?", "sla.md", ("10 percent", "10%")),
 ("How many requests per minute does the Pro plan allow?", "rate_limits.md", ("600",)),
 ("How long are request logs kept?", "retention.md", ("90 days",)),
 ("How fast is the first response for a severity 1 incident on Enterprise?", "support.md", ("30 minutes",)),
 ("Which plans can use SAML single sign-on?", "security.md", ("Enterprise",)),
 ("How many times is a failed webhook retried?", "webhooks.md", ("5 times",)),
 ("Can I change my data region after creating the account?", "regions.md", ("cannot", "not possible", "no,")),
 ("When is the sandbox reset?", "onboarding.md", ("Sunday",)),
 ("How long does Enterprise setup take?", "onboarding.md", ("5 business days",)),
 ("What is the late payment interest?", "invoices.md", ("1.5 percent", "1.5%")),
 ("How many days are database backups kept?", "retention.md", ("35 days",)),
]
def graded(answer, accepted):                  # a crude grader: does the answer contain an accepted string?
    return any(x.lower() in answer.lower() for x in accepted)
```

And `rag.py`, the helpers used by every block below:

```python
import numpy as np
from sentence_transformers import SentenceTransformer
from brindle import DOCS, QA, graded
_m = None
def model():
    global _m
    if _m is None: _m = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
    return _m
def split(text, size=40, overlap=8):                         # windows of `size` words, stride size - overlap
    w = text.split(); step = size - overlap
    return [" ".join(w[i:i + size]) for i in range(0, max(1, len(w) - overlap), step)]
def load_chunks(docs=DOCS, size=40, overlap=8):
    return [(d, i, c) for d, t in docs.items() for i, c in enumerate(split(t, size, overlap))]
def embed(texts): return model().encode(texts, normalize_embeddings=True, batch_size=32)
def topk(qv, E, k):                                          # vectors are unit length, so a dot product is the cosine
    s = E @ qv; o = np.argsort(-s)[:k]; return [(int(i), float(s[i])) for i in o]
```

### Step 1: chunk and index

```python
from rag import *
chunks = load_chunks()
E = embed([c for _, _, c in chunks])
print("chunks:", len(chunks), "from", len(DOCS), "documents; mean words per chunk", round(sum(len(c.split()) for _, _, c in chunks) / len(chunks), 1))
print("matrix", E.shape, E.dtype, E.nbytes, "bytes; norm of a row:", round(float((E[0] ** 2).sum() ** 0.5), 3))
```

**Output:**

```text

chunks: 25 from 14 documents; mean words per chunk 30.4
matrix (25, 384) float32 38400 bytes; norm of a row: 1.0
```

The 25 chunks, the 38,400 bytes and the unit norm are the numbers of the worked example. Because every row has norm 1.0, a dot product of two rows is their cosine similarity, which is why `topk` is one matrix-vector product.

### Step 2: does retrieval find the answer?

Two measures for each of the 16 questions: whether the **gold document** is at rank 1 and in the top 3, and whether a chunk of the gold document that **contains an accepted answer string** is at rank 1 and in the top 3.

```python
Q = embed([q for q, _, _ in QA])
g1 = g3 = a1 = a3 = 0
for (q, gold, acc), qv in zip(QA, Q):
    top = topk(qv, E, 3)
    docs = [chunks[i][0] for i, _ in top]
    has = [chunks[i][0] == gold and graded(chunks[i][2], acc) for i, _ in top]
    g1 += docs[0] == gold; g3 += gold in docs; a1 += has[0]; a3 += any(has)
    print(f"{docs[0]:<20} {top[0][1]:.3f} {'ok  ' if docs[0] == gold else 'MISS'} answer chunk in top 3: {any(has)} | {q[:46]}")
print(f"gold document at rank 1: {g1}/16, in top 3: {g3}/16; answer-bearing chunk at rank 1: {a1}/16, in top 3: {a3}/16")
```

**Output:**

```text
refunds_archive.md   0.749 MISS answer chunk in top 3: True | How long do I have to ask for a refund?
plans.md             0.712 ok   answer chunk in top 3: True | What does it cost to cancel an Enterprise SKU-
plans.md             0.696 ok   answer chunk in top 3: False | What does it cost to cancel SKU-ENT-2025 early
rate_limits.md       0.481 ok   answer chunk in top 3: True | What does error ERR_4092 mean?
rate_limits.md       0.612 ok   answer chunk in top 3: True | What does error ERR_4029 mean?
sla.md               0.774 ok   answer chunk in top 3: True | What service credit do I get if uptime was 99.
rate_limits.md       0.753 ok   answer chunk in top 3: True | How many requests per minute does the Pro plan
retention.md         0.626 ok   answer chunk in top 3: True | How long are request logs kept?
support.md           0.715 ok   answer chunk in top 3: True | How fast is the first response for a severity 
security.md          0.680 ok   answer chunk in top 3: True | Which plans can use SAML single sign-on?
webhooks.md          0.823 ok   answer chunk in top 3: True | How many times is a failed webhook retried?
regions.md           0.736 ok   answer chunk in top 3: True | Can I change my data region after creating the
onboarding.md        0.443 ok   answer chunk in top 3: True | When is the sandbox reset?
onboarding.md        0.688 ok   answer chunk in top 3: True | How long does Enterprise setup take?
invoices.md          0.529 ok   answer chunk in top 3: True | What is the late payment interest?
retention.md         0.678 ok   answer chunk in top 3: True | How many days are database backups kept?
gold document at rank 1: 15/16, in top 3: 16/16; answer-bearing chunk at rank 1: 12/16, in top 3: 15/16
```

The gold document is first for 15 of 16 questions, which looks excellent. The stricter number is lower: only 12 of 16 times is the chunk at rank 1 one that *contains the answer*, and for the SKU-ENT-2025 question the answer-bearing chunk is not in the top 3 at all. The one document-level miss is the refund question, where the **archived** policy (0.749) outranks the current one. This is failure 3 of the diagram, and it is the *first* question a support team would ask. Note also the range of the best scores for questions the corpus can answer: from 0.443 to 0.823. That range matters in Step 5.

### Step 3: how much does the window size matter?

The same questions, the same embedding model, seven window sizes (with an overlap of 20% of the window, except the last two rows). The corpus is small and its documents are short, 48 words on average, so windows of 80 words or more are close to whole documents; do not read the last rows as a general recommendation to use big chunks.

```python
Q = embed([q for q, _, _ in QA])
print(f"{'window':>6} {'overlap':>7} {'chunks':>6} {'mean words':>10} {'gold doc@1':>10} {'answer chunk@1':>14} {'answer chunk@3':>14}")
for size, ov in [(10, 0), (15, 3), (20, 4), (30, 6), (40, 8), (80, 16), (400, 0)]:
    ch = load_chunks(size=size, overlap=ov); Ec = embed([c for _, _, c in ch]); g1 = a1 = a3 = 0
    for (q, gold, acc), qv in zip(QA, Q):
        top = topk(qv, Ec, 3); has = [ch[i][0] == gold and graded(ch[i][2], acc) for i, _ in top]
        g1 += ch[top[0][0]][0] == gold; a1 += has[0]; a3 += any(has)
    print(f"{size:>6} {ov:>7} {len(ch):>6} {sum(len(c.split()) for _, _, c in ch) / len(ch):>10.1f} {g1:>8}/16 {a1:>12}/16 {a3:>12}/16")
```

**Output:**

```text
window overlap chunks mean words gold doc@1 answer chunk@1 answer chunk@3
    10       0     73        9.2       15/16            6/16           12/16
    15       3     58       13.8       14/16            9/16           15/16
    20       4     45       17.7       15/16           13/16           15/16
    30       6     31       24.9       14/16           14/16           16/16
    40       8     25       30.4       15/16           12/16           15/16
    80      16     15       45.8       15/16           15/16           16/16
   400       0     14       47.9       15/16           15/16           16/16
```

The column to watch is **answer chunk at rank 1**: 6 of 16 with 10-word windows, 14 with 30, 12 with 40 and 15 with whole documents. The gold-document column barely moves (14 to 15 of 16), which is why it is a poor measure of chunking. The 40-word row is worse than the 30-word row; with 16 questions a difference of two is within what one alignment of window boundaries can produce, so do not rank sizes from this table. The reliable reading is the shape: very small windows cut answers from their subjects, and past a certain size the answer-bearing chunk is almost always whole. Lessons 06 to 08 of Track 08 are the full treatment.

### Step 4: two plans the embedding cannot separate

One chunk per line of the plans page (a clean split), and two questions that differ only in the plan name.

```python
lines = [(d, i, l) for d, t in DOCS.items() for i, l in enumerate(t.split("\n")[1:]) if d in ("plans.md", "changelog.md")]
El = embed([l for _, _, l in lines])
for q in ["What does it cost to cancel an Enterprise SKU-ENT-2026 contract early?", "What does it cost to cancel SKU-ENT-2025 early?"]:
    print(q)
    for i, s in topk(embed([q])[0], El, 3): print(f"  {s:.4f} {lines[i][2][:60]}")
```

**Output:**

```text
What does it cost to cancel an Enterprise SKU-ENT-2026 contract early?
  0.7969 SKU-ENT-2025 is the legacy Enterprise plan, closed to new cu
  0.7966 SKU-ENT-2026 is Enterprise: a 12 month term. Early cancellat
  0.6531 SKU-STR-2024 is Starter: month to month, cancel at any time 
What does it cost to cancel SKU-ENT-2025 early?
  0.7784 SKU-ENT-2025 is the legacy Enterprise plan, closed to new cu
  0.7731 SKU-ENT-2026 is Enterprise: a 12 month term. Early cancellat
  0.7088 SKU-STR-2024 is Starter: month to month, cancel at any time
```

For the SKU-ENT-2026 question the chunk about SKU-ENT-2025 scores 0.7969 and the one about SKU-ENT-2026 scores 0.7966: a difference of 0.0003, in the wrong order. The two lines share nearly every word, and a general-purpose embedding model treats `2025` against `2026` as a small change. For the SKU-ENT-2025 question the right line wins by 0.005. So the embedding finds the right *neighbourhood* and then cannot choose inside it. This is not a defect of this one model: it is what dense retrieval does with identifiers, version numbers, error codes and product names, and the reason hybrid search with a keyword index exists (Lessons 06 and 07).

### Step 5: what does it return when nothing is relevant?

Three questions that nothing in the corpus can answer, and the 16 real ones, all against the same index.

```python
for q in ["What is the capital of France?", "Who won the football world cup in 2018?", "How do I bake sourdough bread?"]:
    print(f"{topk(embed([q])[0], E, 1)[0][1]:.3f}", q)
best = [topk(qv, E, 1)[0][1] for qv in embed([q for q, _, _ in QA])]
print("answerable questions, best score: min %.3f, median %.3f, max %.3f" % (min(best), sorted(best)[8], max(best)))
```

**Output:**

```text
0.184 What is the capital of France?
0.094 Who won the football world cup in 2018?
0.100 How do I bake sourdough bread?
answerable questions, best score: min 0.443, median 0.696, max 0.823
```

The search happily returns *something* for each of the three: it is built to return the k nearest items, and a nearest item always exists. Their best scores (0.094 to 0.184) are, on this corpus and this model, well below the lowest score of any answerable question (0.443), so a floor anywhere between about 0.2 and 0.4 would have separated the two groups here. That is a statement about 3 off-topic and 16 on-topic questions and one model. It is not a rule: a different embedding model has a different score scale, a corpus with more overlap in topic raises the off-topic scores, and a question that is on-topic but not answered (a missing fact) can score high. Lesson 05 builds this threshold properly.

### Step 6: the whole loop with a real generator

For each question the program retrieves the top k chunks, numbers them into the prompt and asks Qwen2.5-0.5B-Instruct, for k of 1, 3 and 6. An answer is graded by the substring test.

```python
from rag import *
from gen import ask                              # the wrapper of Lesson 00, Step 2: Qwen2.5-0.5B-Instruct, greedy, 40 new tokens
chunks = load_chunks(); E = embed([c for _, _, c in chunks]); Q = embed([q for q, _, _ in QA])
for k in (1, 3, 6):
    rows = []
    for (q, gold, acc), qv in zip(QA, Q):
        top = topk(qv, E, k)
        context = "\n\n".join(f"[{n}] {chunks[i][2]}" for n, (i, s) in enumerate(top, 1))
        answer, prompt_tokens = ask(q, context)
        rows.append((graded(answer, acc), prompt_tokens, q, answer, [chunks[i][0] for i, _ in top]))
    ns = [r[1] for r in rows]
    print(f"k={k}: {sum(r[0] for r in rows)} of {len(rows)} right; prompt tokens mean {sum(ns) / len(ns):.0f}, min {min(ns)}, max {max(ns)}")
    for ok, n, q, a, docs in rows:
        if not ok: print(f"  miss | {q[:40]:<40} | {a[:72]:<72} | {', '.join(docs)}")
```

**Output:**

```text
k=1: 11 of 16 right; prompt tokens mean 110, min 79, max 137
  miss | How long do I have to ask for a refund?  | You have 30 days to ask for a refund.                                    | refunds_archive.md
  miss | What does it cost to cancel SKU-ENT-2025 | It costs 25% of the remaining annual fee to cancel SKU-ENT-2025 early.   | plans.md
  miss | What does error ERR_4092 mean?           | I don't know.                                                            | rate_limits.md
  miss | How fast is the first response for a sev | The first response time for a severity 1 incident on Enterprise is withi | support.md
  miss | Can I change my data region after creati | Yes, you can change your data region after creating the account.         | regions.md
k=3: 13 of 16 right; prompt tokens mean 211, min 156, max 283
  miss | How long do I have to ask for a refund?  | To ask for a refund, you must have had your first payment on a plan by M | refunds_archive.md, refunds.md, billing_v1_DRAFT.md
  miss | What does it cost to cancel SKU-ENT-2025 | It costs 25% of the remaining annual fee to cancel SKU-ENT-2025 early.   | plans.md, plans.md, changelog.md
  miss | Which plans can use SAML single sign-on? | Plans SKU-STR-2024 and SKU-PRO-2024 can use SAML single sign-on.         | security.md, security.md, plans.md
k=6: 14 of 16 right; prompt tokens mean 367, min 310, max 441
  miss | How long do I have to ask for a refund?  | To answer this question, we need to look at the relevant information pro | refunds_archive.md, refunds.md, billing_v1_DRAFT.md
  miss | Can I change my data region after creati | Yes, you can change your data region after creating the account.         | regions.md, onboarding.md, onboarding.md
```

Accuracy rises with k, 11, 13 and 14 of 16, and so does the prompt: a mean of 110 tokens at k = 1, 211 at k = 3 and 367 at k = 6 (pasting all 14 documents was 985, Lesson 00). With 16 questions, 11 against 14 is a difference of three answers and should be treated as a direction, not a measurement.

The misses are the interesting part, because each one matches a failure of Section 2. At k = 1 there are five, and they are of three kinds. **The chunk was cut** (failure 1): for ERR_4092 the top chunk begins in the middle of the rate-limits page, after the sentence that explains the code, so the model said "I don't know"; for the severity 1 question the top chunk of the support page holds only the severity 2 line, so the model answered "within 4 business hours"; for SKU-ENT-2025 the top chunk ends with "closed to new" and the 10 percent clause is in the next chunk, so the model used the 25 percent of the SKU-ENT-2026 line it could see. **The index held a stale document** (failure 3): the refund question retrieved the archived policy and the model answered 30 days. **The model misread** (failure 5): "Yes, you can change your data region" against a document that says it cannot, which Lesson 00 saw with the document alone. At k = 3 the refund question fails again for a different reason, now that the archived and draft documents are *both* in the prompt next to the current one, and the model builds a confused answer around "March 1"; and a new miss appears for SAML, where the model lists the Starter and Pro plans although the retrieved security page says Enterprise only. More passages fixed three questions and broke one. A larger k is a trade, not a cure.

### Step 7: what the model does with a question the documents cannot answer

Three off-topic questions, each answered with the top 3 chunks in the prompt (which the search returns regardless of score) and, for comparison, with no documents. The instruction in the prompt still says to use only the context and to say "I don't know" otherwise.

```python
for q in ["What is the capital of France?", "How do I bake sourdough bread?", "Who won the football world cup in 2018?"]:
    top = topk(embed([q])[0], E, 3); context = "\n\n".join(f"[{n}] {chunks[i][2]}" for n, (i, s) in enumerate(top, 1))
    print(f"best score {top[0][1]:.3f} | {q}")
    print("   with 3 junk chunks:", ask(q, context)[0][:110])
    print("   with no documents :", ask(q)[0][:110])
```

**Output:**

```text
best score 0.184 | What is the capital of France?
   with 3 junk chunks: The capital of France is Paris.
   with no documents : Paris, the capital of France.
best score 0.100 | How do I bake sourdough bread?
   with 3 junk chunks: To bake sourdough bread, you need to follow these steps:  1. Gather all necessary ingredients. 2. Prepare your
   with no documents : To bake sourdough bread, start by mixing the flour, water, and yeast according to package instructions. Let it
best score 0.094 | Who won the football world cup in 2018?
   with 3 junk chunks: I don't know.
   with no documents : The Netherlands won the 2018 FIFA World Cup.
```

The instruction "using only the context" was obeyed once out of three. For the capital of France and for the sourdough the model ignored it and answered from its weights, which is exactly the parametric-override failure (the first of Barnett et al.'s failure points, "missing content", answering when it should decline). For the football question it said "I don't know", which is the behaviour we wanted, and with no documents it asserts that the Netherlands won the 2018 World Cup, which is false (France won). Two lessons follow. A prompt instruction is a request, not a control: the three questions had retrieval scores of 0.094 to 0.184, so a floor under about 0.2 in code would have stopped all three before the model was called (Lesson 05). And the second message from this run: the same model is both the source of the correct "Paris" and of the false "Netherlands", and nothing in the answer tells you which.

### Step 8: duplicates after a second run

```python
ch = load_chunks(); E1 = embed([c for _, _, c in ch])
store_c = ch + ch; store_E = np.vstack([E1, E1])                       # the nightly job ran twice and only appends
qv = embed(["What does error ERR_4092 mean?"])[0]
print("rows after two runs:", len(store_c), "for", len(ch), "chunks")
for i, s in topk(qv, store_E, 3): print(f"  {s:.3f} {store_c[i][0]}#{store_c[i][1]} (row {i})")
```

**Output:**

```text
rows after two runs: 50 for 25 chunks
  0.481 rate_limits.md#1 (row 10)
  0.481 rate_limits.md#1 (row 35)
  0.459 rate_limits.md#0 (row 34)
```

The same chunk occupies two of the three slots, rows 10 and 35 with the identical score, and only one distinct neighbour is left. A prompt built from this has a repeated paragraph and a missing one. The fix belongs to ingestion: give every chunk a stable id derived from its content and source, and make the write an upsert (Lesson 02).

---

## 6. Going Deeper: What the Survey and the Failure Study Say

**The shape.** Gao et al. (2023) call the plain loop of this lesson **Naive RAG** and describe it as indexing, retrieval and generation; they then describe **Advanced RAG**, which adds work before retrieval (rewriting the query, better chunking and indexing) and after it (reranking, compressing the context), and **Modular RAG**, in which the stages are components that can be swapped, repeated or routed. That is the order of this track, and the failure points of Section 2 are the reasons for each addition.

**Seven failure points.** Barnett et al. (2024), *Seven Failure Points When Engineering a Retrieval Augmented Generation System*, draw on three case studies (research, education and biomedical question answering) and name seven: missing content (the question cannot be answered from the documents, but the system answers anyway), missed top-ranked documents (the answer exists but ranks too low), not in context (retrieved, then dropped in consolidation), not extracted (in the prompt, but the model fails to use it), wrong format, incorrect specificity and incomplete answers. Compare with this lesson. Failure 4 of Section 2 (no floor) is their first. The SKU tie of Step 4 and the archive outranking the refund policy of Step 2 are their second. The model's 25% for the SKU-ENT-2025 question (Step 6), taken from the line next to the one it needed, is their fourth. The paper's point for practice is that these are failures of the *system*, found by running it, and that a RAG system has to be validated in operation rather than at design time.

**What the embedding model can and cannot read.** The model card for all-MiniLM-L6-v2 says input text longer than 256 word pieces is truncated, although the model was trained with a limit of 128 tokens. For a chunker this is a hard constraint. A chunk of 400 words would be embedded from its first 256 word pieces and the rest would never influence the vector, however well the chunk reads to a person. The window sweep of Step 3 stayed below that limit for every row except the last, where the 400-word window is longer than every document in this corpus.

**The paper's own choices.** Lewis et al. split Wikipedia into disjoint 100-word chunks, so no overlap, 21 million of them. Disjoint chunks of a fixed length are the baseline everyone starts from, and the 2020 results were obtained with it, which is a fair reminder that the naive loop is not useless; it is the reference.

**Cost shape.** Indexing cost is linear in the stored words, and overlap multiplies it (13% more words at 8 words of overlap on a 40-word window in this corpus, 42% at 20). Query cost is one query embedding plus one scan of the matrix: 25 rows here, millions in production, where the scan is replaced by an approximate index (Track 08, Lessons 13 and 14). Generation cost depends on the prompt, which grows with k: Step 6 reports the prompt length at each k.

---

## 7. Hands-On Lab: Break It on Purpose

**Goal.** Reproduce each failure of Section 2 on your own copy, then fix one.

**Setup.** Step 1 is standard-library Python (Run button, Program 1). Steps 2 to 4 use the `brindle.py` and `rag.py` of Section 5 and need `sentence-transformers`; Step 4 also needs the Qwen model.

### Step 1: cut the clause

In Program 1, change `split(text)` to `split(text, size=60, overlap=20)` and re-run. Does the toy answer change? Then change it to `size=15, overlap=3`. Record the toy answer and the number of chunks each time, and print the prompt each time to see where the price clause lands.

### Change one thing and predict

With a window of 60 and an overlap of 20, **predict** how many chunks the 4-document corpus gives, and whether the toy answer changes.

<details>
<summary>Answer</summary>

Count the words first: `len(text.split())` gives 57 for the plans page, 30 for the refunds page, 44 for the SLA page and 29 for the rate-limits page. Every document is shorter than 60 words, so each is one chunk: 4 chunks, and the name and the price of SKU-ENT-2026 are in the same chunk. With 15-word windows and a stride of 12 there are 15 chunks. The toy answer does **not** change in either case; it is still the Pro plan's "no fee", because the toy generator chooses by word overlap and three sentences tie. Once the chunk holds the whole plans page the prompt is complete and the toy generator is the only thing left that is wrong, which is the demonstration: a loop with two weak parts has two independent causes of a wrong answer, and fixing the first does not show up until the second is fixed too. Replace `toy_generate` with a better rule (for example, require the SKU in the sentence) to see the answer change.
</details>

### Step 2: add your own failure

Add a document `refunds_2024.md` to `brindle.py` that says "A customer may ask for a refund within 45 days." with the status line "Status: archived." Re-run Step 2 of Section 5. How many of the 16 questions now have the wrong document at rank 1? Is it the refund question only?

### Step 3: measure a floor

Using the scores of Step 5, choose a floor halfway between the highest off-topic score and the lowest answerable score. Add three more off-topic questions of your own (one about a competitor, one about the weather, one that mentions "plan" in a different sense). Does your floor still separate them? What do you do with a question that falls between?

### Step 4: the generator

Re-run Step 6 for k = 3 with the SKU-ENT-2026 question only, and print the prompt that was sent. Read the two chunks the model saw and say which sentence it should have used and which it used.

### Stretch

Write a function `answerable(question)` that returns False when the best score is under a floor and True otherwise, and use it to skip the generator. Measure how many of your off-topic questions are correctly refused and how many of the 16 answerable ones are wrongly refused. No solution is given.

### What you should have noticed

A hit rate on documents hides cut answers; a hit rate on answer-bearing chunks does not. Dense retrieval separates topics well and near-duplicates badly. The index is a database: whatever the nightly job writes, including old and draft versions and duplicates, is searchable. Retrieval always returns k results, and only a threshold you measured tells you when to say "I don't know".

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The demo works and the first week of real questions does not.</b></summary>

**Situation.** The prototype answered the ten questions its builder tried. Users ask different questions and complain about wrong numbers.

**Question.** What do you build before changing anything?

**Answer.** A question set with known answers, and two measures from this lesson: the gold document at rank 1 and the answer-bearing chunk at rank 1 (Step 2). Collect 30 to 50 real questions with their answers from the documents, log the retrieved chunks with their scores for each, and sort the failures into the five places of Section 2 before choosing a repair. A system that has never been scored on questions it was not tuned on has no baseline to improve.
</details>

<details>
<summary><b>Checkpoint 2: The answer contains an old number, and the new document is in the index.</b></summary>

**Situation.** The current refund policy was ingested, but users are told 30 days.

**Question.** What do you check?

**Answer.** Print the top 5 chunks for that question with their document ids, statuses and scores (Step 2 did: the archived policy scored 0.749 and the current one 0.695). If the old document is above the new one, the index has to forget it: filter on a status field or delete the old document, and re-run the check. Do not rely on the prompt to tell the model which one is current. Then add the question to the test set so the regression is caught the next time.
</details>

<details>
<summary><b>Checkpoint 3: Questions about the company's competitors get confident answers.</b></summary>

**Situation.** Asked something outside the documents, the assistant still answers with plausible text built from loosely related chunks.

**Question.** Where is the missing control, and how do you set it?

**Answer.** Retrieval returned k chunks because it always does. Collect a sample of out-of-scope questions and a sample of in-scope ones, plot the best score of each (Step 5), and set a floor in the gap, then re-measure both error rates: out-of-scope questions answered and in-scope questions refused. If the groups overlap, a score threshold alone is not enough and a second signal is needed (a reranker score, a check that the answer is supported by the passage; Lessons 09 and 13). In every case the prompt must say what to do when the context does not answer the question, and the system must be tested on that.
</details>

---

## Key takeaways

- **What are the stages of naive RAG?** Load, split, embed, store (offline), then embed the question, take the top k by cosine, paste them into a prompt and generate (online); the question must be embedded with the same model as the chunks.
- **How many chunks and how many bytes?** Count before running: the 14 documents of 671 words gave 25 chunks with a 40-word window and an 8-word overlap, 759 stored words (13% more than without overlap), and a 25 by 384 float32 matrix of 38,400 bytes.
- **Why measure two hit rates?** The gold document was at rank 1 for 15 of 16 questions but an answer-bearing chunk only for 12 of 16, so a document-level metric overstates retrieval quality.
- **Does the window size matter?** Answer-chunk hits at rank 1 went from 6 of 16 with 10-word windows to 14 of 16 with 30 and 15 of 16 with whole documents, on documents that average 48 words; small windows cut an answer from its subject.
- **Can an embedding separate similar identifiers?** Not reliably: for the SKU-ENT-2026 question the SKU-ENT-2025 line scored 0.7969 against 0.7966 for the right one, which is why keyword matching is added in Lessons 06 and 07.
- **Why does an archived document come back?** Because the index holds it and semantic search ranks the closest text: the archived refund policy scored 0.749 and the current one 0.695, so the index needs a status filter or a delete.
- **What does search return for an off-topic question?** Its k nearest chunks anyway: three off-topic questions scored 0.094 to 0.184 and the lowest answerable question scored 0.443, a gap that suggests a floor but was measured on 19 questions and one model.
- **What does an append-only job do on its second run?** It doubles the index, and the same chunk then occupies two of the three retrieval slots; the fix is a stable id and an upsert.

## Glossary: terms in one line

- **chunk**: a piece of a document that is embedded and retrieved as one unit.
- **window and overlap**: the chunk length in words or tokens, and how many of them repeat in the next chunk.
- **embedding**: a fixed-length vector that places a text in a space where similar meanings are near each other.
- **top-k**: the k items with the highest similarity to the query; always k, however poor.
- **cosine similarity**: the dot product of two vectors divided by their lengths; for unit vectors, just the dot product.
- **gold document**: the document that contains the answer to a test question.
- **answer-bearing chunk**: a retrieved chunk that actually contains the text of the answer.
- **similarity floor**: a minimum score below which results are discarded and the system declines to answer.
- **upsert**: write a record by key, replacing the old one if it exists.
- **naive RAG**: the single-pass load, split, embed, search, prompt, generate loop with no filtering or reranking.

---

## Further Reading & Sources

All of these were opened for this lesson (arXiv pages and the model card read on 2026-12-26).

- [Retrieval-Augmented Generation for Large Language Models: A Survey (Gao et al., 2023)](https://arxiv.org/abs/2312.10997) - the Naive, Advanced and Modular RAG paradigms.
- [Seven Failure Points When Engineering a Retrieval Augmented Generation System (Barnett et al., 2024)](https://arxiv.org/abs/2401.05856) - the seven failure points and the three case studies (the list was read from the paper's HTML version).
- [Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks (Lewis et al., 2020)](https://arxiv.org/abs/2005.11401) - Section 3: 100-word disjoint chunks, 21 million of them.
- [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) - the model card: 384 dimensions, 256 word pieces maximum, training data.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the generator.
- Related lessons: [Track 08, Lesson 06: Chunking, fixed-size strategies](../../08-embeddings-and-vector-databases/06-chunking-fixed-size-strategies/README.md) and [Track 08, Lesson 13: Exact vs. approximate search](../../08-embeddings-and-vector-databases/13-exact-vs-approximate-search/README.md).

---

## Next

Continue to **[02-the-ingestion-pipeline](../02-the-ingestion-pipeline/README.md)** to turn the nightly script into a job that is incremental, idempotent and safe to re-run.
