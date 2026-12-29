# Retrievers and Vector Store Integration

> **Prerequisites:** [LCEL: The LangChain Expression Language](../05-lcel-the-langchain-expression-language/README.md), [Memory in LangChain](../07-memory-in-langchain/README.md), [Tools and Toolkits](../08-tools-and-toolkits/README.md), and the retrieval lessons of the RAG track: [Hybrid Search](../../09-retrieval-augmented-generation/07-hybrid-search/README.md) and [Metadata Filtering and Hybrid Queries](../../08-embeddings-and-vector-databases/16-metadata-filtering-and-hybrid-queries/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Retrievers:**
> **A retriever is a function from a string to a list of documents, and everything that decides whether the answer is right happens before the model sees a word: which documents are allowed, how many come back, in what order and with what floor.** LangChain gives you the interface (`invoke`, `batch`, composition with the rest of LCEL) and a set of ready-made retrievers. It does not give you the right `k`, the right filter or the right fusion for your data. Measure those on questions with known answers, the way this lesson does, and push every access rule into the search itself, never into code that runs after it.

---

After this lesson you can put real embeddings behind LangChain's `Embeddings` interface and an in-memory vector store, say what a retriever object is and what its `search_type` options really do on this install (one of them raises an error), compare dense, BM25 and fused retrieval on 32 labelled questions and read why the fusion did **not** help on this corpus, show with numbers why a metadata filter must run inside the search and not after it, save and load a FAISS index and read what the loading flag protects you from, rewrite a follow-up question with `create_history_aware_retriever` and see a real 1.5B model fail at the rewrite, write your own `BaseRetriever`, and turn a retriever into an agent tool and watch two real small models decide differently whether to call it. The code runs on **langchain 1.7.1, langchain-core 1.9.7, langchain-classic 1.1.0, langchain-community 0.4.2, Python 3.12.14, on 2026-12-28**. There is no key and no hosted model. Embeddings are a real local model (`all-MiniLM-L6-v2`). Where a language model is needed it is a scripted stand-in (said each time) or a local Qwen2.5 model (said each time).

## 1. The question this lesson answers

In a retrieval-augmented system the language model only sees what the retriever hands it. If the right paragraph is not in the list, no prompt can recover it, and if three wrong paragraphs are in the list, the model may well use them. LangChain's answer to "how do I plug search into a chain" is one small contract, the **retriever**: it takes a string and returns a list of `Document` objects. The integrations page of the current documentation, opened for this lesson on 2026-12-28, says it in those words: retrievers "accept a string query as input and return a list of Document objects as output", and a retriever does not need to store documents, only to return them. That is the whole interface, and it is why a vector store, a keyword index, a web search and a function you write yourself can sit in the same place in a pipeline.

The question this lesson answers is: **given that contract, which retriever do you put in a real system, how do you set it, and how do you know it is right before a model is involved?** There are five sub-questions, and each gets a measurement.

First, what does a vector store retriever do and not do: what is its default `k`, what do the three search types do, and what happens when you ask for something the store does not support? Second, is hybrid search (a keyword index plus a vector index) a clear gain, as most tutorials say? Third, why must a filter on tenant or product be part of the search, and how big is the damage when it is not? Fourth, what changes when the question is the second turn of a conversation and says "it" and "that"? Fifth, what happens when the retriever is not called by your code at all but offered to an agent as a tool?

Two things changed since most tutorials on this topic were written, and the lesson runs both. The first is where the code lives. In the current release `langchain` is a small package (agents, chat models, embeddings, messages, tools), and the older retriever and chain helpers moved to a separate package, `langchain-classic`: `from langchain.retrievers import EnsembleRetriever` fails with `ModuleNotFoundError` on this install and `from langchain_classic.retrievers import EnsembleRetriever` works (Program 2 and the import check in Section 5). The reference pages for that package say it is maintained for security vulnerabilities until December 2026. Many community integrations (BM25, FAISS) sit in `langchain-community`, which prints a deprecation warning at import that says it is being sunset. The second change is how the current documentation builds retrieval-augmented generation: the RAG page opened for this lesson builds an agent whose retrieval is a **tool** (the page's one implementation is an agent with a `search_documentation` tool), and it does not use the fixed "retrieve, then stuff into a prompt" chain that older tutorials teach. Program 6 shows what that choice costs when the model is small.

The corpus used throughout is **constructed by me for this lesson**, and it is deliberately small: sixteen one-sentence support documents for two made-up products, Orion and Vega, with the same eight topics each (invoices, uploads, rate limits, backups, single sign-on, webhooks, audit log, mobile app) and different facts. Because the two products answer each question in nearly the same words, the corpus is hard in exactly the way real multi-product or multi-tenant corpora are hard, and small enough that every number in the lesson can be checked by eye. It is also small enough that you should not extrapolate the sizes of the effects to a real index of a million chunks; where this matters the text says so.

---

## 2. Visual Mental Models

### The retriever contract and what sits behind it

```mermaid
flowchart TD
    Q["A query string"] --> R["Retriever: invoke, batch, ainvoke"]
    R --> B["Backend: vector store, keyword index, your own code"]
    B --> D["A list of Document objects with metadata"]
    D --> P["Prompt, chain or agent tool that uses them"]
```

Everything in the second box is the same shape: a vector store gives you one with `store.as_retriever(...)`, `BM25Retriever` is one, `EnsembleRetriever` is one that **contains** other retrievers, and a class you write by subclassing `BaseRetriever` is one. Because they are all `Runnable` objects, `batch` runs several questions, and the retriever drops into an LCEL chain without glue, as Program 5 shows for a custom one.

### Where a retrieval request can go wrong, in order

```mermaid
flowchart TD
    A["Question as the user typed it"] --> B["Rewrite using history: pronouns resolved?"]
    B --> C["Search with a filter: only allowed documents?"]
    C --> D["Ranking and k: right document in the first k?"]
    D --> E["Floor: nothing returned when nothing is relevant?"]
```

Each box is a place where a retrieval system fails differently, and each has its own check. The lesson's programs take them in a different order, but if you are debugging a bad answer, walk them in this order: print the rewritten question first, then the filter, then the ranked list with scores, then the floor. Most "the model hallucinated" reports in a retrieval system are boxes B to E failing and the model doing its best with what it was given.

### Hybrid retrieval: two ranked lists become one

```mermaid
flowchart TD
    Q["Question"] --> K["Keyword retriever: BM25 ranks"]
    Q --> V["Vector retriever: cosine ranks"]
    K --> F["Rank fusion: weight divided by rank plus 60"]
    V --> F
    F --> O["One merged list"]
```

The fusion box does not look at scores, only at rank positions. `EnsembleRetriever` adds, for every document, `weight / (rank + c)` for each list it appears in, with `c = 60` (I read this in the source of the installed version; Program 2 prints the arithmetic for one question). The consequence is that the fusion cannot tell a confident first place from a barely-first place, and that with `c = 60` the difference between rank 1 and rank 5 is small compared with the difference between "in both lists" and "in one list".

---

## 3. Worked Example: One Question, Sixteen Documents, a Filter and a Floor

This is a constructed example (the corpus is mine), and every number in it is printed by Program 1 and Program 3 below.

A customer of Orion types: "how long are billing documents held after they are settled". The words *invoice* and *retention* appear nowhere in the question. A keyword index would have little to hold on to, and that is the case embeddings were made for.

The system turns the question into a vector of 384 numbers (the model used here, `all-MiniLM-L6-v2`, produces 384, normalised to length 1) and compares it with the sixteen document vectors. For vectors of length 1 the cosine similarity is the dot product, so each score is one multiplication-and-sum. The scores come out as 0.555 for Vega's invoice sentence, 0.493 for Orion's invoice sentence, then a long way down: 0.284 and 0.282 for the two audit-log sentences, which also talk about "days" and "keeping". The two invoice sentences are the only relevant ones and they sit well above the rest. The retriever with `k = 2` returns exactly them.

Now the filter. The customer is an Orion customer, and Vega's sentence says 90 days where Orion's says 31 days. Vega's sentence is ranked **first**. A system that took the first result would give an Orion customer Vega's retention period: a wrong answer that sounds right. The system knows the product from the session, not from the question, so the only safe way is to make the search ignore Vega's documents. Two ways to do it:

1. **Post-filter**: search the whole index for the top `k`, then throw away the documents of the other product. With `k = 1` the search returns Vega's sentence, the filter removes it, and the result is **empty**. With `k = 3` it returns Vega, Orion, audit-log, and the filter keeps Orion: this works by luck of `k`.
2. **Pre-filter**: tell the search to consider only Orion's documents. With `k = 1` it returns Orion's invoice sentence.

Program 3 measures how often each way finds the right document over all sixteen questions. Then, the floor. Suppose the customer types "what is the capital of France". The best score in the whole corpus is 0.026. A retriever without a floor still returns its top `k` documents, because ranking always has a first place, and the model gets two support sentences about invoices to answer a geography question with. A floor of 0.2 returns an empty list, which the prompt can turn into "I do not know". All of this is before any language model: it is the retriever's behaviour alone, and it is where the rest of the lesson looks.

---

## 4. Runnable Python Example: Six Programs on Real Retrievers

Setup for every program: a virtual environment with `langchain`, `langchain-core`, `langchain-classic`, `langchain-community`, `sentence-transformers`, `faiss-cpu`, `rank_bm25`, `transformers` and `torch` (CPU). Program 0 prints the installed versions; they are the versions in the first paragraph. All programs import the same constructed corpus.

### Program 0: the corpus and the versions

The corpus is a dictionary of eight topics, each with an Orion sentence, a Vega sentence, a question that paraphrases it without sharing its words, and a keyword-style question. `SEM` and `KEY` are the labelled questions: each is a pair of the question text and the identifier of the one document that answers it. Sixteen documents, thirty-two questions.

```python
# corpus.py: a constructed support corpus, two made-up products with the same eight topics and different facts, plus labelled questions.
from langchain_core.documents import Document
FACTS = {  # topic: (Orion text, Vega text, question about it (no product name), keyword question)
 "invoices":  ("Orion keeps paid invoices for 31 days and then moves them to cold storage.", "Vega retains settled invoices for 90 days before archiving them offline.", "how long are billing documents held after they are settled", "invoice retention period"),
 "uploads":   ("Orion splits any upload above 50 MB into 8 MB parts and sends the parts in parallel.", "Vega accepts single uploads up to 200 MB and rejects larger files with error V-413.", "what happens when I send a very large file", "upload size limit"),
 "rate":      ("Orion answers with error E-4291 when a client sends more than 100 requests per minute.", "Vega allows 600 calls per minute per key and then replies with status 429 and a retry header.", "my client is being throttled, why", "E-4291"),
 "backups":   ("Orion runs backups every night at 02:00 and keeps them for 14 days.", "Vega snapshots its data every six hours and keeps snapshots for 30 days.", "how often is my data copied for disaster recovery", "backup schedule retention"),
 "sso":       ("Orion supports single sign-on through SAML 2.0 and configures it in the admin console.", "Vega supports single sign-on through OpenID Connect and needs a client secret from the identity provider.", "can employees log in with the company identity system", "SAML single sign-on"),
 "webhooks":  ("Orion retries a failed webhook three times with delays of 1, 5 and 25 minutes.", "Vega retries a failed webhook up to eight times with exponential delays over two days.", "what if my receiving server was down when an event was sent", "webhook retry"),
 "audit":     ("Orion stores the audit log for 400 days and lets admins export it as CSV.", "Vega stores the audit log for 7 years and offers export through a signed download link.", "where can an administrator see who changed what", "audit log export"),
 "mobile":    ("Orion's mobile app works offline for up to 72 hours and syncs when the network returns.", "Vega's mobile app caches the last 200 records and needs a connection to save changes.", "does the phone application work without internet", "offline mode"),
}
DOCS = [Document(page_content=t[i], metadata={"product": p, "topic": k, "id": f"{p}-{k}"}) for k, t in FACTS.items() for i, p in ((0, "Orion"), (1, "Vega"))]
# labelled questions: (question text, id of the one relevant document)
SEM = [(f"{t[2]} ({p})", f"{p}-{k}") for k, t in FACTS.items() for p in ("Orion", "Vega")]       # paraphrase question, product named in brackets
KEY = [(f"{t[3]} {p}", f"{p}-{k}") for k, t in FACTS.items() for p in ("Orion", "Vega")]          # keyword-style question
```

```python
import sys, importlib.metadata as md
print("Python", sys.version.split()[0])
for p in ["langchain", "langchain-core", "langchain-classic", "langchain-community", "langchain-text-splitters", "sentence-transformers", "faiss-cpu", "rank_bm25", "transformers", "torch"]: print(f"{p:<26}{md.version(p)}")
```

```text
Python 3.12.14
langchain                 1.7.1
langchain-core            1.9.7
langchain-classic         1.1.0
langchain-community       0.4.2
langchain-text-splitters  1.2.0
sentence-transformers     6.3.0
faiss-cpu                 1.16.1
rank_bm25                 0.2.2
transformers              5.27.1
torch                     2.16.0
```

### Program 1: real embeddings behind LangChain's interface, a store, and what a retriever returns

`Embeddings` in `langchain-core` is an abstract class with two methods: `embed_documents` for a list of texts and `embed_query` for one. Wrapping a local sentence-transformers model in it takes one short class. `InMemoryVectorStore` ships with `langchain-core` and keeps the vectors in a Python dictionary, which is the right tool for tests, lessons and small indexes and the wrong one for anything you want to persist (it has no `save`). The program prints the scored hits, builds a retriever with `as_retriever`, runs a batch, runs MMR (maximal marginal relevance, a diversity-aware reranking that picks documents that are relevant and different from each other), and then asks for the third search type, a score threshold.

```python
# Program 1: real embeddings behind LangChain's Embeddings interface, an in-memory vector store, and what a retriever returns.
import time, numpy as np, importlib.metadata as md
from sentence_transformers import SentenceTransformer
from langchain_core.embeddings import Embeddings
from langchain_core.vectorstores import InMemoryVectorStore
from corpus import DOCS, SEM

class MiniLM(Embeddings):
    """langchain-core's Embeddings interface over sentence-transformers all-MiniLM-L6-v2 (384 dimensions, normalised)."""
    def __init__(self): self.m = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
    def embed_documents(self, texts): return self.m.encode(list(texts), normalize_embeddings=True).tolist()
    def embed_query(self, text): return self.m.encode([text], normalize_embeddings=True)[0].tolist()

emb = MiniLM()
t0 = time.time(); store = InMemoryVectorStore.from_documents(DOCS, emb); print(f"indexed {len(DOCS)} documents in {time.time()-t0:.2f}s on this machine's CPU; sentence-transformers {md.version('sentence-transformers')}")
q = "how long are billing documents held after they are settled"
for d, s in store.similarity_search_with_score(q, k=4): print(f"{s:.3f}  {d.metadata['id']:<14} {d.page_content[:60]}")
retr = store.as_retriever(search_kwargs={"k": 2})
print("retriever type:", type(retr).__name__, "| returns:", [d.metadata["id"] for d in retr.invoke(q)])
print("batch of two  :", [[d.metadata["id"] for d in r] for r in retr.batch([q, "what if my receiving server was down"])])
mmr = store.as_retriever(search_type="mmr", search_kwargs={"k": 3, "fetch_k": 8, "lambda_mult": 0.3})
print("mmr k=3       :", [d.metadata["id"] for d in mmr.invoke(q)])
thr = store.as_retriever(search_type="similarity_score_threshold", search_kwargs={"k": 4, "score_threshold": 0.45})
try: thr.invoke(q)
except NotImplementedError: print("similarity_score_threshold on InMemoryVectorStore: NotImplementedError")
def with_threshold(query, t=0.45): return [(d.metadata["id"], round(s, 2)) for d, s in store.similarity_search_with_score(query, k=4) if s >= t]
print("manual threshold 0.45:", with_threshold(q), "| off-topic query:", with_threshold("what is the capital of France"), "| top score of the off-topic query:", round(store.similarity_search_with_score("what is the capital of France", k=1)[0][1], 3))
v = np.array(emb.embed_documents([DOCS[0].page_content])[0]); print("vector dims:", v.shape[0], "| norm:", round(float(np.linalg.norm(v)), 3))
```

```text
indexed 16 documents in 0.04s on this machine's CPU; sentence-transformers 6.3.0
0.555  Vega-invoices  Vega retains settled invoices for 90 days before archiving t
0.493  Orion-invoices Orion keeps paid invoices for 31 days and then moves them to
0.284  Orion-audit    Orion stores the audit log for 400 days and lets admins expo
0.282  Vega-audit     Vega stores the audit log for 7 years and offers export thro
retriever type: VectorStoreRetriever | returns: ['Vega-invoices', 'Orion-invoices']
batch of two  : [['Vega-invoices', 'Orion-invoices'], ['Orion-webhooks', 'Orion-mobile']]
mmr k=3       : ['Vega-invoices', 'Orion-audit', 'Orion-mobile']
similarity_score_threshold on InMemoryVectorStore: NotImplementedError
manual threshold 0.45: [('Vega-invoices', 0.56), ('Orion-invoices', 0.49)] | off-topic query: [] | top score of the off-topic query: 0.026
vector dims: 384 | norm: 1.0
```

**Reading the output.**

- **Indexing sixteen sentences took well under a second** on this CPU. This is a toy number: the cost of embedding is proportional to the text, and a real corpus is embedded once, offline.
- **The scores are cosines**, higher is better, between 0 and 1 for these texts. The relevant pair is at 0.555 and 0.493, the next at 0.284. The gap of 0.2 is the signal a floor can use.
- **`as_retriever(search_kwargs={"k": 2})` gives a `VectorStoreRetriever`**, and `invoke` returns two `Document` objects with their metadata intact. `batch` runs two questions at once. The second question in the batch ("what if my receiving server was down") returned Orion's webhook sentence and Orion's mobile sentence: the second hit is not relevant, and the retriever returned it anyway, because `k` is a request for two, not a promise of two relevant ones.
- **MMR with `lambda_mult` 0.3 returned a different third document.** Plain top-3 would be Vega-invoices, Orion-invoices, Orion-audit (lab step 3 prints that); MMR with a low `lambda_mult` returned Vega-invoices, Orion-audit and Orion-mobile, dropping the second relevant document in favour of two documents that are less relevant but more different from the first. `lambda_mult=1.0` is plain relevance, 0.0 is pure diversity (lab step 3 measures both ends). MMR helps when the top results are near-duplicates, as with overlapping chunks, and hurts when two of the three best documents are both needed, as here.
- **`similarity_score_threshold` raised `NotImplementedError` on this store.** The retriever class lists three search types (`similarity`, `similarity_score_threshold`, `mmr`; I read the tuple from the installed source), and the in-memory store does not implement the second. The docs page for vector stores, opened for this lesson, lists what the in-memory store supports (delete, filtering, search with scores, async) and I did not find the threshold search type among them. Many tutorials show the threshold search type as if every store supported it. The portable form is the one the last line of the program uses: ask for scored results and apply the floor yourself. It also shows the off-topic question's top score, 0.026.
- **384 dimensions, norm 1.0**: the vectors are unit length, which is why the cosine equals the dot product, and why the FAISS distances in Program 4 are a simple function of these scores.

### Program 2: dense, BM25 and their fusion on 32 labelled questions

The question for this program: is hybrid retrieval better than the vector index alone? A claim like that needs numbers on questions with known answers. The program builds three retrievers over the same sixteen documents: the vector retriever, `BM25Retriever` (from `langchain-community`, which wraps the `rank_bm25` package), and `EnsembleRetriever` (from `langchain-classic`) with equal weights. It also builds a second keyword retriever with a text-normalising function (lower case, drop a plural *s*) because the default one splits on spaces only and so does not match "invoices" with "invoice". Each question has one right document. **recall@1** is the fraction of questions where it is first, **recall@3** where it is in the first three, **MRR** is the mean of one over its rank.

```python
# Program 2: which retriever finds the labelled document? Dense (MiniLM), BM25, and their fusion with EnsembleRetriever. 16 + 16 constructed questions.
import warnings; warnings.simplefilter("ignore")
from sentence_transformers import SentenceTransformer
from langchain_core.embeddings import Embeddings
from langchain_core.vectorstores import InMemoryVectorStore
from langchain_community.retrievers import BM25Retriever
from langchain_classic.retrievers import EnsembleRetriever
from corpus import DOCS, SEM, KEY

class MiniLM(Embeddings):
    def __init__(self): self.m = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
    def embed_documents(self, texts): return self.m.encode(list(texts), normalize_embeddings=True).tolist()
    def embed_query(self, text): return self.m.encode([text], normalize_embeddings=True)[0].tolist()

dense = InMemoryVectorStore.from_documents(DOCS, MiniLM()).as_retriever(search_kwargs={"k": 5})
import re
def norm(text):                                        # lower-case, keep letters, digits and hyphens, drop a plural s
    return [w[:-1] if len(w) > 3 and w.endswith("s") else w for w in re.findall(r"[a-z0-9-]+", text.lower())]
bm25 = BM25Retriever.from_documents(DOCS, k=5)                                  # default preprocessing: split on spaces
bm25n = BM25Retriever.from_documents(DOCS, k=5, preprocess_func=norm)
fused = EnsembleRetriever(retrievers=[bm25, dense], weights=[0.5, 0.5])
fusedn = EnsembleRetriever(retrievers=[bm25n, dense], weights=[0.5, 0.5])
def score(retr, qs):
    r1 = r3 = mrr = 0
    for q, gold in qs:
        ids = [d.metadata["id"] for d in retr.invoke(q)]
        if gold in ids: mrr += 1 / (ids.index(gold) + 1)
        r1 += ids[:1] == [gold]; r3 += gold in ids[:3]
    n = len(qs); return f"recall@1={r1/n:.2f} recall@3={r3/n:.2f} MRR={mrr/n:.2f}"
for name, qs in [("paraphrase questions", SEM), ("keyword questions", KEY)]:
    print(f"--- {name} ({len(qs)})")
    for rn, r in [("dense", dense), ("bm25", bm25), ("bm25 normalised", bm25n), ("dense+bm25", fused), ("dense+bm25n", fusedn)]: print(f"{rn:<16}", score(r, qs))
q, gold = "E-4291", "Orion-rate"
print("bare code 'E-4291':", {rn: [d.metadata['id'] for d in r.invoke(q)][:2] for rn, r in [("dense", dense), ("bm25", bm25)]})
```

```text
--- paraphrase questions (16)
dense            recall@1=0.88 recall@3=1.00 MRR=0.93
bm25             recall@1=0.25 recall@3=0.50 MRR=0.40
bm25 normalised  recall@1=0.31 recall@3=0.56 MRR=0.47
dense+bm25       recall@1=0.50 recall@3=0.94 MRR=0.69
dense+bm25n      recall@1=0.56 recall@3=0.94 MRR=0.74
--- keyword questions (16)
dense            recall@1=0.94 recall@3=1.00 MRR=0.97
bm25             recall@1=0.50 recall@3=0.81 MRR=0.66
bm25 normalised  recall@1=0.38 recall@3=0.81 MRR=0.60
dense+bm25       recall@1=0.62 recall@3=0.88 MRR=0.78
dense+bm25n      recall@1=0.50 recall@3=0.88 MRR=0.72
bare code 'E-4291': {'dense': ['Orion-rate', 'Vega-rate'], 'bm25': ['Orion-rate', 'Vega-mobile']}
```

**Reading the output.** The result is the opposite of the usual tutorial, and it is a real result.

- **Dense retrieval alone wins on this corpus**, on both kinds of question: recall@1 of 0.88 on paraphrases and 0.94 on keyword-style questions.
- **BM25 alone is poor on paraphrases** (recall@1 0.25), which is expected, since the questions share almost no words with the documents. It is also not good on the keyword questions (0.50), which is less expected. My reading, which I did not test further, is that Orion's and Vega's sentences use nearly the same words and that the keyword questions share few of them with the sentences ("invoice retention period" against "keeps paid invoices"), so the product name is often the main word in common and eight documents have it.
- **Normalising the text did not rescue it** (0.31 on paraphrases, a little better than 0.25, and 0.38 on keyword questions, worse than 0.50): matching singular and plural is not what limits keyword search on this corpus.
- **Fusing the two made the first position worse** (0.50 to 0.62 against 0.88 and 0.94), though the right document is still in the first three nearly always (0.94, 0.88 against 1.00). That is the signature of fusion with a weak partner: the fused list contains the right document, but the weak list drags it down from first place.
- **The bare error code is the one place the keyword index earns its keep.** For the query `E-4291` alone, which is Orion's rate-limit error code and has no meaning to an embedding model, both retrievers put Orion's rate-limit sentence first. The dense one found it too, although the code means nothing to the embedding model (I did not look into why), so even this case did not separate the two retrievers on this corpus.

What this does and does not say. It says that hybrid retrieval is **not free** and **not automatically better**: it depends on the corpus and on the weights, and you cannot know without labelled questions. It does not say hybrid search is useless. The RAG track's lesson on hybrid search gives the cases where keyword search wins: exact identifiers, rare names and numbers, in a corpus where the documents differ in their words and not in their facts. Our corpus has the reverse property by design.

The next program shows the arithmetic of one fused result, to make the "why" concrete.

```python
# Program 2b: one question, three ranked lists, and the arithmetic of the fusion (weight / (rank + 60)).
import warnings; warnings.simplefilter("ignore")
from sentence_transformers import SentenceTransformer
from langchain_core.embeddings import Embeddings
from langchain_core.vectorstores import InMemoryVectorStore
from langchain_community.retrievers import BM25Retriever
from langchain_classic.retrievers import EnsembleRetriever
from corpus import DOCS, SEM
class MiniLM(Embeddings):
    def __init__(self): self.m = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
    def embed_documents(self, texts): return self.m.encode(list(texts), normalize_embeddings=True).tolist()
    def embed_query(self, text): return self.m.encode([text], normalize_embeddings=True)[0].tolist()
dense = InMemoryVectorStore.from_documents(DOCS, MiniLM()).as_retriever(search_kwargs={"k": 5})
bm25 = BM25Retriever.from_documents(DOCS, k=5)
fused = EnsembleRetriever(retrievers=[bm25, dense], weights=[0.5, 0.5])
ids = lambda r, q: [d.metadata["id"] for d in r.invoke(q)]
q, gold = SEM[6]   # the Orion webhook question
print("question:", q, "| gold:", gold)
dl, bl, fl = ids(dense, q), ids(bm25, q), ids(fused, q)
print("dense  :", dl); print("bm25   :", bl); print("fused  :", fl)
for d in fl[:4]:
    sd = 0.5 / (dl.index(d) + 1 + 60) if d in dl else 0; sb = 0.5 / (bl.index(d) + 1 + 60) if d in bl else 0
    print(f"  {d:<16} dense part {sd:.5f} + bm25 part {sb:.5f} = {sd + sb:.5f}")
```

```text
question: how often is my data copied for disaster recovery (Orion) | gold: Orion-backups
dense  : ['Orion-backups', 'Orion-audit', 'Orion-invoices', 'Vega-backups', 'Orion-uploads']
bm25   : ['Vega-backups', 'Vega-invoices', 'Orion-backups', 'Orion-invoices', 'Orion-audit']
fused  : ['Orion-backups', 'Vega-backups', 'Orion-audit', 'Orion-invoices', 'Vega-invoices', 'Orion-uploads']
  Orion-backups    dense part 0.00820 + bm25 part 0.00794 = 0.01613
  Vega-backups     dense part 0.00781 + bm25 part 0.00820 = 0.01601
  Orion-audit      dense part 0.00806 + bm25 part 0.00769 = 0.01576
  Orion-invoices   dense part 0.00794 + bm25 part 0.00781 = 0.01575
```

**Reading the output.** For the Orion backup question the vector list put the right document first. The keyword list put Vega's backup sentence first and the right one third. The fused scores are 0.01613, 0.01601, 0.01576 and 0.01575: four documents within 2.4 percent of each other. With `c = 60` the term `weight / (rank + 60)` barely changes with the rank (0.5/61 against 0.5/63), so the *membership* in a list matters more than the *position* in it. The right document won here by 0.00012, by being rank 1 in one list and 3 in the other. Change the weights and the order changes (the lab does that). The default of equal weights is a guess, not a tuned value, and the constant `c` is a parameter of the class (`c: int = 60`) that you can also change.

<!-- play: genai-lc-fusion -->

### Program 3: a metadata filter inside the search against after it

The questions in this program do **not** name the product, because in a real system the product or tenant comes from the session. So for each of the sixteen paraphrase questions the program knows which product the user belongs to and the right answer is that product's sentence. `InMemoryVectorStore.similarity_search` accepts `filter=` as a Python function over the document: that is the pre-filter, applied inside the search before ranking. The post-filter searches without a filter and drops the other product's documents afterwards. The program runs both for `k` of 1, 2 and 4, and then repeats the test with five more constructed tenants (Atlas, Borealis, Cirrus, Delta, Ember) whose documents are Orion's sentences with the name replaced. That makes 56 documents and 7 tenants, with the same facts under different names, which is the worst case for a post-filter.

```python
# Program 3: metadata filtering. The user's product comes from the session, the question does not name it. Pre-filter (inside the search) vs post-filter (after top-k).
import warnings; warnings.simplefilter("ignore")
from sentence_transformers import SentenceTransformer
from langchain_core.embeddings import Embeddings
from langchain_core.vectorstores import InMemoryVectorStore
from corpus import DOCS, FACTS

class MiniLM(Embeddings):
    def __init__(self): self.m = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
    def embed_documents(self, texts): return self.m.encode(list(texts), normalize_embeddings=True).tolist()
    def embed_query(self, text): return self.m.encode([text], normalize_embeddings=True)[0].tolist()
store = InMemoryVectorStore.from_documents(DOCS, MiniLM())
cases = [(t[2], p, f"{p}-{k}") for k, t in FACTS.items() for p in ("Orion", "Vega")]           # (question without a product name, the user's product, gold id)
def pre(q, p, k):  return [d.metadata["id"] for d in store.similarity_search(q, k=k, filter=lambda d: d.metadata["product"] == p)]
def post(q, p, k): return [d.metadata["id"] for d in store.similarity_search(q, k=k) if d.metadata["product"] == p]
print(f"{len(cases)} questions, each with the user's product known from the session")
for k in (1, 2, 4):
    a = sum(g in pre(q, p, k) for q, p, g in cases); b = sum(g in post(q, p, k) for q, p, g in cases); empty = sum(post(q, p, k) == [] for q, p, g in cases)
    print(f"k={k}: pre-filter finds the gold document in {a}/16, post-filter in {b}/16 (and returned nothing at all for {empty}/16)")
q, p, g = cases[0]; print(f"example: {q!r} for {p}: pre {pre(q, p, 1)} | post {post(q, p, 1)} | unfiltered top-3 {[d.metadata['id'] for d in store.similarity_search(q, k=3)]}")

# the same test with five more constructed tenants whose documents say almost the same thing (Orion's text with another product name)
from langchain_core.documents import Document
extra = [Document(page_content=d.page_content.replace("Orion", n), metadata={**d.metadata, "product": n, "id": f"{n}-{d.metadata['topic']}"}) for n in ("Atlas", "Borealis", "Cirrus", "Delta", "Ember") for d in DOCS if d.metadata["product"] == "Orion"]
store = InMemoryVectorStore.from_documents(DOCS + extra, MiniLM())
print(f"--- {len(DOCS) + len(extra)} documents, 7 tenants")
for k in (1, 4, 8):
    a = sum(g in pre(q, p, k) for q, p, g in cases); b = sum(g in post(q, p, k) for q, p, g in cases)
    print(f"k={k}: pre-filter {a}/16, post-filter {b}/16")
```

```text
16 questions, each with the user's product known from the session
k=1: pre-filter finds the gold document in 16/16, post-filter in 8/16 (and returned nothing at all for 8/16)
k=2: pre-filter finds the gold document in 16/16, post-filter in 16/16 (and returned nothing at all for 0/16)
k=4: pre-filter finds the gold document in 16/16, post-filter in 16/16 (and returned nothing at all for 0/16)
example: 'how long are billing documents held after they are settled' for Orion: pre ['Orion-invoices'] | post [] | unfiltered top-3 ['Vega-invoices', 'Orion-invoices', 'Orion-audit']
--- 56 documents, 7 tenants
k=1: pre-filter 16/16, post-filter 4/16
k=4: pre-filter 16/16, post-filter 9/16
k=8: pre-filter 16/16, post-filter 15/16
```

**Reading the output.**

- **With two tenants and `k = 1`, the post-filter found the right document in 8 of 16 questions and returned nothing at all for the other 8.** That is exactly the case of the worked example: the other product's sentence ranks first, gets filtered out, and nothing is left. The pre-filter found 16 of 16.
- **With `k = 2` and `k = 4` the post-filter caught up** on two tenants (16 of 16), because the right document is always in the top two when only two products exist. That is the reason post-filtering survives in demos: it works until the number of tenants grows.
- **With seven tenants the post-filter collapses again**: 4 of 16 at `k = 1`, 9 of 16 at `k = 4`, and only at `k = 8` does it come close (15 of 16), while the pre-filter stays at 16 of 16. For a question that all tenants answer alike, the chance that the right tenant's document is the first of seven near-identical ones is about one in seven; the run gives 4 of 16, which is in that region. Raising `k` to compensate means the model receives `k` documents of which most are discarded, and the cost grows with the number of tenants, not with the size of one.
- **The example row shows the failure in one line**: the question for Orion with the post-filter returned `[]`, while an unfiltered top-3 was Vega-invoices, Orion-invoices, Orion-audit.

There is a second reason to filter inside the search that is not about recall. A post-filter retrieves other tenants' documents into your process before discarding them; if the filter is ever skipped by a code path, they go into the prompt. A pre-filter never fetches them. For real stores the filter is a query parameter (a dictionary or an expression, depending on the integration), and the store applies it in the index; the in-memory store takes a function, which is the easiest form to read.

### Program 4: FAISS through the community wrapper, saved to disk and loaded again

`InMemoryVectorStore` cannot be saved. `FAISS` from `langchain-community` wraps the FAISS library (Facebook's similarity search library), builds an `IndexFlatL2` (exact search, no approximation), and has `save_local` and `load_local`. The program builds it from the same documents, prints the scored hits, saves, loads without a flag and with one.

```python
# Program 4: a FAISS-backed store through langchain-community, saved to disk and loaded again. The deserialisation flag is the point.
import os, tempfile, time, warnings
from sentence_transformers import SentenceTransformer
from langchain_core.embeddings import Embeddings
from langchain_community.vectorstores import FAISS
from corpus import DOCS

class MiniLM(Embeddings):
    def __init__(self): self.m = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
    def embed_documents(self, texts): return self.m.encode(list(texts), normalize_embeddings=True).tolist()
    def embed_query(self, text): return self.m.encode([text], normalize_embeddings=True)[0].tolist()
emb = MiniLM()
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    db = FAISS.from_documents(DOCS, emb)
print("warnings while building:", sorted({type(x.message).__name__ + ": " + str(x.message)[:70] for x in w}))
q = "how long are billing documents held after they are settled"
print("top-2 (L2 distance, lower is closer):", [(d.metadata["id"], round(float(s), 3)) for d, s in db.similarity_search_with_score(q, k=2)])
folder = tempfile.mkdtemp(); db.save_local(folder)
print("files written:", sorted((f, os.path.getsize(os.path.join(folder, f))) for f in os.listdir(folder)))
try: FAISS.load_local(folder, emb)
except Exception as e: print("load without the flag:", type(e).__name__, "|", str(e)[:150])
db2 = FAISS.load_local(folder, emb, allow_dangerous_deserialization=True)
print("after load_local(..., allow_dangerous_deserialization=True):", [d.metadata["id"] for d in db2.similarity_search(q, k=2)])
print("index type:", type(db.index).__name__, "| vectors:", db.index.ntotal, "| dims:", db.index.d)
```

```text
warnings while building: []
top-2 (L2 distance, lower is closer): [('Vega-invoices', 0.89), ('Orion-invoices', 1.015)]
files written: [('index.faiss', 24621), ('index.pkl', 3572)]
load without the flag: ValueError | The de-serialization relies loading a pickle file. Pickle files can be modified to deliver a malicious payload that results in execution of arbitrary 
after load_local(..., allow_dangerous_deserialization=True): ['Vega-invoices', 'Orion-invoices']
index type: IndexFlatL2 | vectors: 16 | dims: 384
```

**Reading the output.**

- **The scores are L2 distances and lower is better**: 0.89 for Vega's invoice sentence and 1.015 for Orion's, in the order of Program 1's cosines 0.555 and 0.493. For unit vectors the squared distance is `2 - 2 * cosine`, and indeed `2 - 2 * 0.555 = 0.89` and `2 - 2 * 0.493 = 1.014`. This is the reason the old advice "always inspect `similarity_search_with_relevance_scores` before setting a threshold" exists: **the same retriever type gives you scores whose direction depends on the store**. A floor of 0.45 means "at least 0.45" on `InMemoryVectorStore` and "at most 0.45 away" on FAISS L2.
- **Two files were written**: the index (24,621 bytes: 16 vectors of 384 numbers, 4 bytes each, plus a header) and `index.pkl` (3,572 bytes), which holds the documents and the id mapping, and which is a Python **pickle**.
- **Loading without a flag raised `ValueError`** whose message begins "The de-serialization relies loading a pickle file. Pickle files can be modified to deliver a malicious payload that results in execution of arbitrary code". Loading unpickles the file, and unpickling an untrusted file can run code. The flag `allow_dangerous_deserialization=True` is your statement that you made the file yourself, or trust whoever did. Never set it for an index you downloaded from somewhere or that a user could write to.
- **The loaded index gave the same two hits** and has 16 vectors of 384 dimensions.
- **The import printed the sunset warning** for `langchain-community`, which is a decision for you and not for the lesson: the wrapper works on this release, and the maintainers say that the community package is no longer actively maintained and point to standalone integration packages (the warning links to the discussion). For a new project, check the integration page of the store you choose for a dedicated package before you depend on the community one.

### Program 5: the follow-up question, a history-aware retriever, and a custom retriever

In a chat, the second question is often not a question: "And how often is it backed up?" has no subject. Searching with it as-is is the first line of the output. `create_history_aware_retriever(llm, retriever, prompt)` lives in `langchain_classic`; the reference page, opened for this lesson, says that if there is no `chat_history` the input goes straight to the retriever, and if there is, "the prompt and LLM will be used to generate a search query". The program first uses a **scripted stand-in** for the rewriting model (a function that records what it received and returns a fixed rewrite; the framework around it is real), so the wiring can be seen, then the real **Qwen2.5-1.5B-Instruct** as the rewriter, which shows what a small model does with the job. After that it defines a custom retriever.

```python
# Program 5: the pronoun problem. A follow-up question retrieved as-is, then through create_history_aware_retriever with (a) a scripted rewriter and (b) a real Qwen2.5-1.5B rewriter. Then a custom BaseRetriever.
import sys, time, torch
from sentence_transformers import SentenceTransformer
from langchain_core.embeddings import Embeddings
from langchain_core.vectorstores import InMemoryVectorStore
from langchain_core.retrievers import BaseRetriever
from langchain_core.documents import Document
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.runnables import RunnableLambda
from langchain_core.messages import HumanMessage, AIMessage
from langchain_classic.chains import create_history_aware_retriever
from transformers import AutoTokenizer, AutoModelForCausalLM
from corpus import DOCS

class MiniLM(Embeddings):
    def __init__(self): self.m = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
    def embed_documents(self, texts): return self.m.encode(list(texts), normalize_embeddings=True).tolist()
    def embed_query(self, text): return self.m.encode([text], normalize_embeddings=True)[0].tolist()
store = InMemoryVectorStore.from_documents(DOCS, MiniLM())
base = store.as_retriever(search_kwargs={"k": 2})
ids = lambda ds: [d.metadata["id"] for d in ds]

history = [HumanMessage("How long does Orion keep paid invoices?"), AIMessage("Orion keeps paid invoices for 31 days and then moves them to cold storage.")]
follow = "And how often is it backed up?"
print("1. the follow-up on its own          :", ids(base.invoke(follow)))

seen = []
def scripted(prompt_value):          # the stand-in for the rewriting model: it only records what it was given and returns a fixed standalone question
    seen.append(prompt_value.to_string())
    return "How often is Orion backed up?"
prompt = ChatPromptTemplate.from_messages([("system", "Rewrite the last user question so it makes sense without the conversation. Return only the question."), MessagesPlaceholder("chat_history"), ("human", "{input}")])
har = create_history_aware_retriever(RunnableLambda(scripted), base, prompt)
print("2. with a scripted rewriter, history :", ids(har.invoke({"input": follow, "chat_history": history})), "| rewriter calls:", len(seen))
print("3. same, history empty               :", ids(har.invoke({"input": "How often is Orion backed up?", "chat_history": []})), "| rewriter calls still:", len(seen))
print("   what the rewriter received:\n" + "\n".join("     " + l for l in seen[0].splitlines()))

NAME = "Qwen/Qwen2.5-1.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME); lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
def qwen(prompt_value):
    msgs = [{"role": {"human": "user", "ai": "assistant", "system": "system"}[m.type], "content": m.content} for m in prompt_value.to_messages()]
    enc = tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    with torch.no_grad(): out = lm.generate(**enc, max_new_tokens=40, do_sample=False)
    return tok.decode(out[0, enc["input_ids"].shape[1]:], skip_special_tokens=True).strip()
har2 = create_history_aware_retriever(RunnableLambda(qwen), base, prompt)
t0 = time.time()
rewritten = qwen(prompt.invoke({"input": follow, "chat_history": history}))
print(f"4. real Qwen 1.5B rewrote it as       : {rewritten!r} ({time.time()-t0:.1f}s)")
print("   retrieval with that rewrite        :", ids(har2.invoke({"input": follow, "chat_history": history})))
hist2 = [HumanMessage("Which single sign-on standards does Vega support?"), AIMessage("Vega supports OpenID Connect.")]
q2 = "What about the mobile app?"
print("5. second follow-up, Qwen rewrite     :", repr(qwen(prompt.invoke({"input": q2, "chat_history": hist2}))), "->", ids(har2.invoke({"input": q2, "chat_history": hist2})))

class ProductRetriever(BaseRetriever):
    """A custom retriever: only the documents of one product, scored, with a floor, and the score put in the metadata."""
    store: object
    product: str
    k: int = 2
    floor: float = 0.2
    def _get_relevant_documents(self, query, *, run_manager=None):
        hits = self.store.similarity_search_with_score(query, k=self.k, filter=lambda d: d.metadata["product"] == self.product)
        return [Document(page_content=d.page_content, metadata={**d.metadata, "score": round(float(s), 3)}) for d, s in hits if s >= self.floor]
pr = ProductRetriever(store=store, product="Orion")
print("6. custom BaseRetriever invoke        :", [(d.metadata["id"], d.metadata["score"]) for d in pr.invoke("how often is my data copied for disaster recovery")])
print("   off-topic question                 :", pr.invoke("what is the capital of France"))
print("   is a Runnable, batch works         :", [ids(r) for r in pr.batch(["invoice retention period", "SAML single sign-on"])])
```

```text
1. the follow-up on its own          : ['Orion-backups', 'Vega-backups']
2. with a scripted rewriter, history : ['Orion-backups', 'Orion-invoices'] | rewriter calls: 1
3. same, history empty               : ['Orion-backups', 'Orion-invoices'] | rewriter calls still: 1
   what the rewriter received:
     System: Rewrite the last user question so it makes sense without the conversation. Return only the question.
     Human: How long does Orion keep paid invoices?
     AI: Orion keeps paid invoices for 31 days and then moves them to cold storage.
     Human: And how often is it backed up?
4. real Qwen 1.5B rewrote it as       : 'Orion backs up data daily.' (2.3s)
   retrieval with that rewrite        : ['Orion-backups', 'Orion-mobile']
5. second follow-up, Qwen rewrite     : 'The mobile app also supports Single Sign-On (SSO) using OpenID Connect.' -> ['Vega-sso', 'Orion-sso']
6. custom BaseRetriever invoke        : [('Orion-backups', 0.419), ('Orion-audit', 0.381)]
   off-topic question                 : []
   is a Runnable, batch works         : [['Orion-invoices', 'Orion-backups'], ['Orion-sso']]
```

**Reading the output.**

1. **Without history the follow-up returns both products' backup sentences** (Orion first, Vega second). It is not a total failure here, because the vector model matches "backed up" to the backup topic; what is missing is the *product*, which only the history knows. Whether a wrong-product document ranks first would be a coin toss in a real corpus.
2. **With the scripted rewrite the retriever returned Orion's backup sentence and then Orion's invoice sentence**, and the rewriter was called once. The third line shows the other half of the contract: with an empty history the stand-in rewriter was **not called** (the counter stayed at 1). The documented bypass is real on this version.
3. **The rewriter received a prompt of four messages**: the system instruction, the human question, the AI answer and the new question. The prompt is yours: you decide how many turns of history to send, and every extra turn is paid for on every follow-up. The memory lesson measured how fast that grows.
4. **Real Qwen 1.5B rewrote the follow-up as "Orion backs up data daily."** That is not a question and it is not a rewrite of the user's wording: it is an answer, invented from nothing (the documents say nightly backups at 02:00, which the model never saw). It still retrieved Orion's backup sentence first, because the sentence is close to the topic, so the search happened to work. A rewriter that answers instead of rewriting puts an invented claim into the search string, and with a different corpus it would steer the search toward the invented claim.
5. **The second follow-up shows the failure**: "What about the mobile app?" after a conversation about Vega's single sign-on. The 1.5B model did not rewrite the question, it answered it ("The mobile app also supports Single Sign-On (SSO) using OpenID Connect."). The retrieval then went to single sign-on (Vega's and Orion's sentences), and the mobile sentences were never retrieved. This is a measured failure of a real small model on a task that looks easy, and it is the reason the rewrite step needs its own test set: a list of follow-ups with the standalone question you expect, and a check on the output.
6. **A custom retriever is a class with one method.** `ProductRetriever` subclasses `BaseRetriever` and implements `_get_relevant_documents`. It pre-filters by product, puts the score in the metadata of each returned document, and applies a floor. `invoke` returned Orion's backup sentence at 0.419 and the audit sentence at 0.381; the geography question returned `[]`; and `batch` worked with no extra code, because `BaseRetriever` is a `Runnable`. The custom retriever is the right place for your access rules, because it is the one place every caller passes through.

### Program 6: a retriever as an agent tool, with real small models

`create_retriever_tool(retriever, name, description)` from `langchain_core.tools.retriever` turns a retriever into a tool with one argument, `query`, whose result is the retrieved documents joined into one string. The agent built by `create_agent` then **decides** whether to search. The program runs the same three questions with two real local models: Qwen2.5-1.5B-Instruct and Qwen2.5-0.5B-Instruct, through a thin `BaseChatModel` wrapper (the same adapter as in the tools lesson; the agent, the tool node and the retriever are real). The system prompt tells the model to use the tool for facts about the products. The program takes the model name as its argument (`python p6.py Qwen/Qwen2.5-1.5B-Instruct`).

```python
# Program 6: a retriever turned into an agent tool, driven by a real local model (Qwen2.5 Instruct) through create_agent.
import json, re, sys, time, torch
from sentence_transformers import SentenceTransformer
from transformers import AutoTokenizer, AutoModelForCausalLM
from langchain.agents import create_agent
from langchain_core.embeddings import Embeddings
from langchain_core.vectorstores import InMemoryVectorStore
from langchain_core.tools.retriever import create_retriever_tool
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.utils.function_calling import convert_to_openai_tool
from corpus import DOCS

class MiniLM(Embeddings):
    def __init__(self): self.m = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
    def embed_documents(self, texts): return self.m.encode(list(texts), normalize_embeddings=True).tolist()
    def embed_query(self, text): return self.m.encode([text], normalize_embeddings=True)[0].tolist()
store = InMemoryVectorStore.from_documents(DOCS, MiniLM())
NAME = sys.argv[1]
tok = AutoTokenizer.from_pretrained(NAME); lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
TOOL_CALL = re.compile(r"<tool_call>\s*(\{.*?\})\s*</tool_call>", re.S)
ROLE = {"system": "system", "human": "user", "ai": "assistant", "tool": "tool"}
class Local(BaseChatModel):
    tools_: list = []
    @property
    def _llm_type(self): return "local-qwen"
    def bind_tools(self, tools, **kw): return self.model_copy(update={"tools_": [convert_to_openai_tool(t) for t in tools]})
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        shown = []
        for m in messages:
            d = {"role": ROLE[m.type], "content": m.content}
            if m.type == "ai" and m.tool_calls: d["tool_calls"] = [{"type": "function", "function": {"name": c["name"], "arguments": c["args"]}} for c in m.tool_calls]
            shown.append(d)
        ids = tok.apply_chat_template(shown, tools=self.tools_ or None, add_generation_prompt=True, return_tensors="pt", return_dict=True)
        with torch.no_grad(): out = lm.generate(**ids, max_new_tokens=80, do_sample=False)
        text = tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()
        calls = []
        for i, mt in enumerate(TOOL_CALL.finditer(text), 1):
            try: d = json.loads(mt.group(1)); calls.append({"name": d["name"], "args": d.get("arguments", {}), "id": f"call_{i}", "type": "tool_call"})
            except (json.JSONDecodeError, KeyError): pass
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=TOOL_CALL.sub("", text).strip(), tool_calls=calls))])


tool = create_retriever_tool(store.as_retriever(search_kwargs={"k": 2}), "search_support_docs", "Search the support documentation of the products Orion and Vega. Input is a search query.")
print("tool name:", tool.name, "| args schema:", tool.args, "| response_format:", tool.response_format)
print("direct call output:\n" + tool.invoke({"query": "invoice retention period Orion"}))
agent = create_agent(Local(), tools=[tool], system_prompt="You answer support questions. Use the search tool for facts about Orion or Vega and answer only from what it returns.")
for q in ["How long does Orion keep paid invoices?", "Hello, who are you?", "Compare how Orion and Vega retry failed webhooks."]:
    t0 = time.time()
    out = agent.invoke({"messages": [{"role": "user", "content": q}]}, {"recursion_limit": 8})
    calls = [(c["name"], c["args"]) for m in out["messages"] if m.type == "ai" for c in m.tool_calls]
    obs = [[l[:48] for l in m.content.splitlines() if l.strip()] for m in out["messages"] if m.type == "tool"]
    print(f"Q: {q!r}\n   calls={calls}\n   observations={obs}\n   final={out['messages'][-1].content[:200]!r} ({time.time()-t0:.0f}s)")
```

Output with the 1.5B model:

```text
tool name: search_support_docs | args schema: {'query': {'description': 'query to look up in retriever', 'title': 'Query', 'type': 'string'}} | response_format: content
direct call output:
Orion keeps paid invoices for 31 days and then moves them to cold storage.

Vega retains settled invoices for 90 days before archiving them offline.
Q: 'How long does Orion keep paid invoices?'
   calls=[]
   observations=[]
   final="The information you're asking about specific policies regarding invoice retention by Orion might not be readily available through general support documents as they typically cover broader product func" (17s)
Q: 'Hello, who are you?'
   calls=[]
   observations=[]
   final='I am an AI assistant designed to provide information and help answer your questions. How can I assist you today?' (6s)
Q: 'Compare how Orion and Vega retry failed webhooks.'
   calls=[('search_support_docs', {'query': 'Orion retry failed webhooks'}), ('search_support_docs', {'query': 'Vega retry failed webhooks'})]
   observations=[['Orion retries a failed webhook three times with ', 'Orion answers with error E-4291 when a client se'], ['Vega retries a failed webhook up to eight times ', 'Orion retries a failed webhook three times with ']]
   final='Both Orion and Vega have mechanisms to handle failed webhooks:\n\n**Orion:**\n- Retries a failed webhook up to three times with delays of 1, 5, and 25 minutes.\n- Answers with an error code E-4291 if a cl' (37s)
```

Output with the 0.5B model, same code and questions:

```text
tool name: search_support_docs | args schema: {'query': {'description': 'query to look up in retriever', 'title': 'Query', 'type': 'string'}} | response_format: content
direct call output:
Orion keeps paid invoices for 31 days and then moves them to cold storage.

Vega retains settled invoices for 90 days before archiving them offline.
Q: 'How long does Orion keep paid invoices?'
   calls=[('search_support_docs', {'query': 'Orion invoice payment duration'})]
   observations=[['Orion keeps paid invoices for 31 days and then m', 'Orion answers with error E-4291 when a client se']]
   final="According to the information provided, Orion maintains paid invoices for 31 days before moving them to cold storage. However, there's an error code (E-4291) that indicates this limit can be exceeded b" (8s)
Q: 'Hello, who are you?'
   calls=[]
   observations=[]
   final="I'm an AI assistant designed to provide information on various topics. How can I help you today?" (2s)
Q: 'Compare how Orion and Vega retry failed webhooks.'
   calls=[]
   observations=[]
   final="To compare how Orion and Vega handle retries for failed webhooks, I'll need specific details on which versions of Orion and Vega you're referring to. However, based on typical practices:\n\n1. **Orion**" (8s)
```

**Reading the outputs.** This is the most useful table in the lesson, because the two models disagree.

- **The tool itself is simple**: its schema has one string argument named `query`, with the description "query to look up in retriever" (generated), and its direct output is the two sentences separated by a blank line. Every retrieved document is pasted into the model's context as plain text, with **no source identifier**. The tool as shipped gives the model no way to cite where a sentence came from. If you need citations, write your own tool (or use the artifact form from the tools lesson) and return the identifiers.
- **For the question that needs the documents, the 1.5B model did not call the tool.** "How long does Orion keep paid invoices?" got a final answer that said the information "might not be readily available through general support documents", with no tool call at all. The 0.5B model **did** call it, with a query ("Orion invoice payment duration"), and answered from the result.
- **For the greeting both models correctly skipped the tool.** That is the advantage of the tool form over a fixed chain: a fixed retrieve-then-answer chain would have searched for "Hello, who are you?" and put two support sentences into the prompt.
- **For the comparison question the models split the other way.** The 1.5B model issued two searches, one per product, which is the correct decomposition, and answered from both. The 0.5B model made no call and answered "based on typical practices", which is a guess.
- **Retrieved noise affects the answer.** In the 0.5B model's run the second retrieved sentence was Orion's rate-limit sentence, which was not relevant, and the final answer said "there's an error code (E-4291) that indicates this limit can be exceeded", an invented link between the two sentences. With `k = 2` there will usually be one irrelevant document; a model that is not careful reads it as part of the answer. The same happened in the 1.5B model's comparison answer, which attached Orion's rate-limit sentence to the webhook answer ("Answers with an error code E-4291").
- **Time**: 6 to 37 seconds per question with the 1.5B model on this CPU. This is a small model in plain `transformers` on a laptop CPU: it says nothing about hosted models.

What generalises: **a retrieval tool moves the decision to the model**, and the quality of that decision depends on the model. A larger or better-tuned model decides better (this is the common experience, which I did not test here, because it needs a hosted model). With a small model, use the fixed chain for questions that always need documents, or force the first tool call.

---

## 5. Practical CLI Workflows: Checking a Retriever Without a Model

### Step 1: find out where the classes live on your version

```text
$ python imp.py
```

The program runs each import statement with `exec` and prints `ok` or `FAILS` with the exception type:

```python
import warnings; warnings.simplefilter("ignore")
for stmt in ["from langchain.retrievers import EnsembleRetriever", "from langchain_classic.retrievers import EnsembleRetriever", "from langchain.chains import create_history_aware_retriever", "from langchain_classic.chains import create_history_aware_retriever", "from langchain_core.tools.retriever import create_retriever_tool", "from langchain.tools.retriever import create_retriever_tool", "from langchain_core.retrievers import BaseRetriever", "from langchain_classic.retrievers import MultiQueryRetriever, ContextualCompressionRetriever, ParentDocumentRetriever"]:
    try: exec(stmt); print("ok     ", stmt)
    except Exception as e: print("FAILS  ", stmt, "->", type(e).__name__)
```

Its output on this install:

```text
FAILS   from langchain.retrievers import EnsembleRetriever -> ModuleNotFoundError
ok      from langchain_classic.retrievers import EnsembleRetriever
FAILS   from langchain.chains import create_history_aware_retriever -> ModuleNotFoundError
ok      from langchain_classic.chains import create_history_aware_retriever
ok      from langchain_core.tools.retriever import create_retriever_tool
FAILS   from langchain.tools.retriever import create_retriever_tool -> ModuleNotFoundError
ok      from langchain_core.retrievers import BaseRetriever
ok      from langchain_classic.retrievers import MultiQueryRetriever, ContextualCompressionRetriever, ParentDocumentRetriever
```

Run this after every upgrade and before you copy an import from a tutorial. The lines that matter: the retrievers and the history-aware helper are in `langchain_classic` and fail from `langchain`, and `create_retriever_tool` is in `langchain_core.tools.retriever`, with no copy under `langchain.tools`.

### Step 2: print the ranked list with scores, for ten questions you care about

```text
$ python -c "from myapp import store, questions; [print(q, [(d.metadata['id'], round(s, 3)) for d, s in store.similarity_search_with_score(q, k=5)]) for q in questions]"
```

`myapp`, `store` and `questions` are yours. This is the single most useful retrieval debugging command, and it needs no model. Read the scores for the question that failed: is the right document in the list at all? How far is the gap between the right and the next? Does an irrelevant question have a top score near the relevant questions' (then no floor will separate them)?

### Step 3: write the labelled questions before you tune anything

A file with the question, the identifier of the right document and the tenant is what Programs 2 and 3 used: thirty-two lines, written in an hour. With it, a change of `k`, of chunk size, of embedding model, of weights or of filter is a number and not an opinion. Keep the file in the repository next to the code, and add a line every time a real question fails.

### Step 4: look at the files a store wrote

The standard library's `pickletools.dis` prints a pickle's opcodes **without running it**. Run it on a saved index (here a small one built with a fake embedding, only to have a file to read) and list the places where the pickle asks Python to import something:

```python
import tempfile, os, pickletools, io, warnings; warnings.simplefilter("ignore")
from langchain_community.vectorstores import FAISS
from langchain_core.embeddings import DeterministicFakeEmbedding
from corpus import DOCS
db = FAISS.from_documents(DOCS, DeterministicFakeEmbedding(size=8)); d = tempfile.mkdtemp(); db.save_local(d)
buf = io.StringIO(); pickletools.dis(open(os.path.join(d, "index.pkl"), "rb").read(), out=buf)
lines = buf.getvalue().splitlines()
print("opcodes:", len(lines)); print("\n".join(l for l in lines if "GLOBAL" in l)[:600])
print("\n".join(l for l in lines if "'" in l and "langchain" in l)[:600])
```

```text
opcodes: 838
   71: \x93 STACK_GLOBAL
  171: \x93     STACK_GLOBAL
   11: \x8c SHORT_BINUNICODE 'langchain_community.docstore.in_memory'
  128: \x8c     SHORT_BINUNICODE 'langchain_core.documents.base'
```

The two modules the pickle imports are the ones you expect (`langchain_community.docstore.in_memory`, which holds the documents, and `langchain_core.documents.base`, the `Document` class). A pickle that imports `os`, `subprocess`, `builtins` or anything you do not recognise is a file you must not load. Reading the opcodes does not prove a file safe (that needs a proper review), but it is a cheap first look, and the loading flag's name is honest: the file is code, not data.

---

## 6. Going Deeper

**The interface is small on purpose.** `BaseRetriever` needs one method (`_get_relevant_documents`) and an optional async twin. Everything else (`invoke`, `batch`, `ainvoke`, callbacks, tracing) comes from the `Runnable` base class. The cost is that a retriever has no standard way to return scores: Program 5's custom class had to put the score in the metadata, and Program 4's store returned a distance while Program 1's returned a similarity. If your code needs scores (for a floor, for a log, for citations), get them from the store's `*_with_score` methods or from your own class, and write down which direction is better.

**`k` is a budget, not a quality knob.** The lab's step 1 measures the trade on this corpus: the average number of unrelated documents in the context rises from about 0.1 at `k = 1` to 7 at `k = 8`, while the right document is present in 14, 15, 16 and 16 of 16 cases. Past the point where the right document is nearly always present, a larger `k` only adds noise and tokens. The memory lesson measured that every token in the context is paid for on every later model call of the run.

**Floors need a gap.** A floor works when the relevant scores and the irrelevant ones do not overlap, as here (0.026 to 0.093 for the four off-topic questions, and the sweep shows no loss of right answers until the floor passes 0.4). In a real corpus they overlap: a question on a related topic that the corpus does not answer scores 0.4 against a real match at 0.5. The floor then trades missed answers for wrong ones, and the lab's step 2 shows the first sign: at 0.5 the floor loses 2 of the 16 right answers. Tune it on labelled questions **including questions you cannot answer**, because those are the ones that tell you the cost of a floor that is too low.

**What I did not run.** `MultiQueryRetriever` (an LLM writes several rephrasings, the retriever searches for each and merges), `ContextualCompressionRetriever` (a base retriever plus a compressor or reranker) and `ParentDocumentRetriever` (search small chunks, return their larger parent) all import from `langchain_classic.retrievers` on this install (the last line of the import check). I did not run them here because each needs a model call or a second store to be meaningful, and a scripted stand-in would test nothing but the plumbing. Treat any claim about their latency from other sources, including the earlier version of this lesson, as unmeasured. The earlier version's table of latencies per retriever type (tens of milliseconds for each) had no run behind it, and is removed.

**Self-query and structured filters.** A retriever that asks a model to turn "invoices from last year for Orion" into a semantic query plus a metadata filter exists in the same package. It combines two weak spots from this lesson (a small model deciding, and a filter being constructed from user text) and needs the strongest model you can afford and a test set of its own. For access control never let a model write the filter: take the tenant from the session, as Program 3 did.

**Where the framework stops.** LangChain does not choose the embedding model, does not chunk your documents for you with good defaults (the text splitters are in `langchain-text-splitters` and are a starting point), and does not evaluate retrieval. The RAG track's lessons on chunking, on evaluating retrieval quality and on failure modes cover the data side. This lesson covers the wiring side, and the wiring side is mostly decisions about what is allowed in (filter), how many (`k`), how good (floor) and in what order (fusion, MMR), each testable without a model.

**The retriever as a tool, again.** The current RAG tutorial uses a tool, and an agent with a search tool can skip the search for a greeting, search twice for a comparison and rephrase a bad first query. Program 6 shows the skipped search working with both small models and the double search with one of them; rephrasing a bad query I did not test. The cost is a decision you no longer control: when the model decides not to search, it answers from memory, and a system that must always cite should not use the tool form with a weak model.

---

## 7. Hands-On Lab: Measure k, Floor and Diversity, Then Predict the Fusion

**Goal.** Put numbers on three settings you will otherwise choose by feel, on the same corpus, and predict one more. The outputs below are from the lab code, run on this machine.

### Steps 1 to 3: one program, three sweeps

Step 1 varies `k` over the 16 paraphrase questions (product named in brackets) and counts how often the right document is in the context and how many unrelated documents come with it. Step 2 varies the score floor and counts how many right documents survive and how many of four off-topic questions get an empty list. Step 3 varies `lambda_mult` of MMR for one question.

```python
# Lab: three small measurements on the constructed corpus.
from sentence_transformers import SentenceTransformer
from langchain_core.embeddings import Embeddings
from langchain_core.vectorstores import InMemoryVectorStore
from corpus import DOCS, SEM
class MiniLM(Embeddings):
    def __init__(self): self.m = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
    def embed_documents(self, texts): return self.m.encode(list(texts), normalize_embeddings=True).tolist()
    def embed_query(self, text): return self.m.encode([text], normalize_embeddings=True)[0].tolist()
store = InMemoryVectorStore.from_documents(DOCS, MiniLM())
words = {d.metadata["id"]: len(d.page_content.split()) for d in DOCS}
print("Step 1: k sweep over the 16 paraphrase questions (product named in brackets)")
print(f"{'k':>3} {'gold in context':>16} {'average words in context':>26} {'average unrelated documents':>29}")
for k in (1, 2, 4, 8):
    hit = 0; w = 0; junk = 0
    for q, gold in SEM:
        got = [d.metadata["id"] for d in store.similarity_search(q, k=k)]
        hit += gold in got; w += sum(words[i] for i in got); junk += len(got) - (gold in got)
    print(f"{k:>3} {hit:>13}/16 {w/16:>26.1f} {junk/16:>29.2f}")
OFF = ["what is the capital of France", "how do I bake sourdough bread", "who won the football match yesterday", "what is the boiling point of water"]
print("\nStep 2: score floor. 'answered' = the gold document is above the floor. 'empty' = off-topic questions that correctly get nothing.")
print(f"{'floor':>6} {'answered':>10} {'empty off-topic':>17}")
for t in (0.0, 0.2, 0.3, 0.4, 0.5):
    ans = 0
    for q, gold in SEM:
        ans += gold in [d.metadata["id"] for d, s in store.similarity_search_with_score(q, k=2) if s >= t]
    emp = sum(1 for q in OFF if not [1 for d, s in store.similarity_search_with_score(q, k=2) if s >= t])
    print(f"{t:>6.1f} {ans:>7}/16 {emp:>14}/4")
print("   top scores of the four off-topic questions:", [round(store.similarity_search_with_score(q, k=1)[0][1], 3) for q in OFF])
print("\nStep 3: MMR lambda_mult sweep for 'how long are billing documents held after they are settled', k=3, fetch_k=8")
q = "how long are billing documents held after they are settled"
for lam in (1.0, 0.7, 0.3, 0.0):
    r = store.as_retriever(search_type="mmr", search_kwargs={"k": 3, "fetch_k": 8, "lambda_mult": lam})
    print(f"   lambda_mult={lam}: {[d.metadata['id'] for d in r.invoke(q)]}")
print("   plain top-3                :", [d.metadata["id"] for d in store.similarity_search(q, k=3)])
```

```text
Step 1: k sweep over the 16 paraphrase questions (product named in brackets)
  k  gold in context   average words in context   average unrelated documents
  1            14/16                       15.1                          0.12
  2            15/16                       30.2                          1.06
  4            16/16                       58.6                          3.00
  8            16/16                      118.6                          7.00
Step 2: score floor. 'answered' = the gold document is above the floor. 'empty' = off-topic questions that correctly get nothing.
 floor   answered   empty off-topic
   0.0      15/16              0/4
   0.2      15/16              4/4
   0.3      15/16              4/4
   0.4      15/16              4/4
   0.5      13/16              4/4
   top scores of the four off-topic questions: [0.026, 0.091, 0.088, 0.093]
Step 3: MMR lambda_mult sweep for 'how long are billing documents held after they are settled', k=3, fetch_k=8
   lambda_mult=1.0: ['Vega-invoices', 'Orion-invoices', 'Orion-audit']
   lambda_mult=0.7: ['Vega-invoices', 'Orion-invoices', 'Vega-audit']
   lambda_mult=0.3: ['Vega-invoices', 'Orion-audit', 'Orion-mobile']
   lambda_mult=0.0: ['Vega-invoices', 'Orion-audit', 'Orion-mobile']
   plain top-3                : ['Vega-invoices', 'Orion-invoices', 'Orion-audit']
```

**Reading.**

- **Step 1**: at `k = 1` the right document is first in 14 of 16 cases, and the context is 15 words. At `k = 2` it is in 15 of 16 and 30 words with about one unrelated sentence. At `k = 4` all 16 are present, with three unrelated documents each, and at `k = 8` the context is 119 words, seven of eight of them noise. Pick the smallest `k` that reaches your target recall on your labelled questions.
- **Step 2**: a floor of 0.2 already returns nothing for all four off-topic questions (their top scores are 0.026 to 0.093) and loses none of the right answers. A floor of 0.5 loses two more (13 of 16). Between 0.2 and 0.4 nothing changes, which is what a gap looks like. On this corpus the answer is "anywhere between 0.2 and 0.4"; on a real corpus there may be no such plateau.
- **Step 3**: `lambda_mult = 1.0` gives the same three documents as plain top-3. Lower values swap in more different documents: at 0.7 the third document changes to Vega's audit sentence, and at 0.3 and 0.0 the result is Vega-invoices, Orion-audit, Orion-mobile, losing the second relevant document. MMR is a tool against redundancy; this corpus has none, so it only costs.

### Step 4: label questions for your own corpus

Take ten real questions from your logs or your colleagues, find the document or chunk that answers each, and write them as pairs. Run `similarity_search_with_score` for each with `k = 5` and print the rank and the score of the right chunk. If it is below rank 3 for more than a few, the fault is in the embedding model or the chunking, and no retriever setting will fix it.

### Change one thing and predict

In Program 2 the weights of the ensemble were `[0.5, 0.5]` and its recall@1 on the 16 paraphrase questions was 0.50, against 0.88 for the vector retriever alone. Change the weights to `[0.1, 0.9]` (keyword, vector) and to `[0.9, 0.1]`. **Predict** the recall@1 of each before you run it.

<details>
<summary>Answer</summary>

The lab code is below; its output is real.

```python
# Lab change-one-thing: the ensemble weights. Same labelled questions as Program 2.
import warnings; warnings.simplefilter("ignore")
from sentence_transformers import SentenceTransformer
from langchain_core.embeddings import Embeddings
from langchain_core.vectorstores import InMemoryVectorStore
from langchain_community.retrievers import BM25Retriever
from langchain_classic.retrievers import EnsembleRetriever
from corpus import DOCS, SEM
class MiniLM(Embeddings):
    def __init__(self): self.m = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
    def embed_documents(self, texts): return self.m.encode(list(texts), normalize_embeddings=True).tolist()
    def embed_query(self, text): return self.m.encode([text], normalize_embeddings=True)[0].tolist()
dense = InMemoryVectorStore.from_documents(DOCS, MiniLM()).as_retriever(search_kwargs={"k": 5})
bm25 = BM25Retriever.from_documents(DOCS, k=5)
def r1(retr): return sum([d.metadata["id"] for d in retr.invoke(q)][:1] == [gold] for q, gold in SEM) / len(SEM)
print(f"dense alone          recall@1 = {r1(dense):.2f}")
for w in ([0.5, 0.5], [0.1, 0.9], [0.9, 0.1]):
    print(f"weights bm25/dense = {w}  recall@1 = {r1(EnsembleRetriever(retrievers=[bm25, dense], weights=w)):.2f}")
```

```text
dense alone          recall@1 = 0.88
weights bm25/dense = [0.5, 0.5]  recall@1 = 0.50
weights bm25/dense = [0.1, 0.9]  recall@1 = 0.69
weights bm25/dense = [0.9, 0.1]  recall@1 = 0.38
```

With most of the weight on the vector retriever (0.1 keyword, 0.9 vector) recall@1 rises to 0.69, and with most on the keyword retriever it falls to 0.38. It rises toward the vector retriever's 0.88 as the weak partner's vote shrinks and **never reaches it** at 0.1: even a small keyword vote moves documents whose fused scores are within a few percent of each other. A fusion is only as good as its weaker list unless the weights say otherwise, and the weights are values to tune on labelled questions, not to leave at the default. A real keyword index earns its place when the questions contain identifiers the vectors cannot see, and this corpus did not test that case thoroughly (Program 2's bare code case was found by both).
</details>

### Stretch

Write a `HybridProductRetriever` of your own, a `BaseRetriever` subclass that pre-filters by product, takes the top 5 from the vector side and the top 5 from BM25, fuses them with weights you choose, applies a floor to the vector score only, and returns at most 3 documents with the scores in the metadata. Measure it against the vector retriever on the 32 questions of Program 2 with the product filter applied. No solution is given. The question to answer is whether the filter changes the verdict on hybrid retrieval in Program 2.

### What you should have noticed

The retriever's settings are small numbers (`k`, a floor, a weight, a lambda) and each has a measurable effect on a labelled set. The defaults are not tuned for your data. An access rule belongs in the search and not after it. A rewrite step and a tool choice that depend on a small model need their own tests. And whatever you measure on a sixteen-document corpus, you have to measure again on yours.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A multi-tenant assistant answers "no information found" for a small customer although the document exists.</b></summary>

**Situation.** The retrieval code searches the shared index with `k = 5` and then keeps only the documents whose tenant matches the caller. Large tenants are fine. A small tenant with a few percent of the vectors gets empty results for many valid questions.

**Question.** What do you check and what do you change?

**Answer.** Check the order of operations: is the tenant condition inside the search call or after it? Reproduce Program 3 on your own data: take twenty questions from the small tenant, run them with the filter inside and after, and count how often the right document is found and how often the result is empty. If the post-filter result is empty for a visible share of questions, move the condition into the store's own filter parameter (a function for the in-memory store, a dictionary or expression for others) and re-run. Remember that the failure grows with the number of tenants and shrinks with `k`, so do not "fix" it by raising `k` (Program 3's seven-tenant run needed `k = 8` for 15 of 16).
</details>

<details>
<summary><b>Checkpoint 2: After adding a keyword retriever to the vector retriever, answers got worse.</b></summary>

**Situation.** A team adds `BM25Retriever` to `EnsembleRetriever` with the default weights because a blog post said hybrid search is better. The first result is now wrong more often.

**Question.** What do you check?

**Answer.** Do what Program 2 did: build a labelled question set (at least thirty), compute recall@1, recall@3 and MRR for the vector retriever, the keyword retriever and the fusion, and compare. If the fusion is worse than the vector retriever alone, look at the ranked lists of one failed question (Program 2b printed one), see which list put the wrong document high, and try the weights (the lab's `[0.1, 0.9]`). Then check the keyword side's text handling: the default `BM25Retriever` splits on spaces and does not lower-case, so "Invoices" and "invoice" do not match. If you keep the fusion, keep the labelled set as a test that fails when it is worse than the vector retriever alone.
</details>

<details>
<summary><b>Checkpoint 3: The second question of every conversation retrieves unrelated documents.</b></summary>

**Situation.** Users ask "How do I rotate the keys?", get a good answer, then ask "How often should we do that?". The retriever returns generic scheduling documents.

**Question.** What is missing and how do you check the fix?

**Answer.** The second question is not standalone: its subject is in the history. Add a rewrite step (`create_history_aware_retriever` in `langchain_classic`, or your own step) that writes a standalone query from the history and the new question, and that does not run when there is no history (Program 5 showed the counter stay at 1). Then **test the rewriter alone**: a list of follow-ups with the standalone question you expect, run against the model you deploy, and read the outputs. Program 5's 1.5B model answered the follow-up instead of rewriting it. Trim the history sent to the rewriter to the last few turns, log the rewritten query next to the original, and compare retrieval with and without it on a set of real follow-ups.
</details>

---

## Key takeaways

- **What is a retriever in LangChain?** A `Runnable` from a string to a list of `Document` objects. A vector store, a keyword index, an ensemble and your own class all fit the same slot, so `invoke`, `batch` and LCEL composition work for all of them.
- **Where do the classes live now?** Vector stores and the retriever interface in `langchain-core`, the ensemble, multi-query and history-aware helpers in `langchain-classic`, BM25 and FAISS in `langchain-community` (which says it is being sunset). `from langchain.retrievers import ...` fails on langchain 1.7.1.
- **Is hybrid search always better?** No. On the constructed corpus the vector retriever alone had recall@1 of 0.88 and the equal-weight fusion 0.50. Weights of 0.1 and 0.9 gave 0.69. Measure on labelled questions before you add a keyword index.
- **Where must a tenant or product filter run?** Inside the search. With seven tenants the post-filter found the right document in 4 of 16 questions at `k = 1` and 9 of 16 at `k = 4`, while the pre-filter found 16 of 16 every time.
- **Which score is better, high or low?** It depends on the store: cosine similarity on the in-memory store (higher), L2 distance on FAISS (lower), related by `2 - 2 * cosine` for unit vectors. Print the scores before you set a floor, and do not trust a `similarity_score_threshold` search type to exist (it raised `NotImplementedError` on the in-memory store).
- **What does loading a FAISS index from disk require?** `allow_dangerous_deserialization=True`, because the document file is a pickle and unpickling can run code. Set it only for files you wrote yourself.
- **Can a small model rewrite a follow-up question?** Not reliably. The 1.5B model answered instead of rewriting in two of two follow-ups here, and one answer was invented text. Test the rewrite step alone, with expected outputs.
- **What changes when the retriever is a tool?** The model decides whether to search. The two small models split on which questions they searched for, and neither was right on all three. Use a fixed chain when every question needs documents and the model is small.

---

## Glossary: terms in one line

- **retriever**: an object that takes a query string and returns a list of `Document` objects, and may be built on any backend.
- **vector store**: a store of embeddings with a similarity search, such as `InMemoryVectorStore` or `FAISS`.
- **embedding**: a list of numbers for a text, here 384 of them, such that similar meanings give nearby lists.
- **top-k**: the `k` best-ranked documents of a search, returned whether or not they are relevant.
- **MMR**: maximal marginal relevance, a reranking that trades relevance against similarity to the results already chosen, set by `lambda_mult`.
- **BM25**: a keyword scoring formula based on word counts and word rarity, with no notion of meaning.
- **rank fusion**: merging several ranked lists by their positions, not their scores; here `weight / (rank + 60)` summed over the lists.
- **pre-filter and post-filter**: a condition applied inside the search before ranking, or to the top-k list after it.
- **recall@k**: the fraction of questions for which the right document is among the first `k` results.
- **pickle**: Python's serialisation format, which can execute code when loaded; the reason for the FAISS loading flag.

---

## Further Reading & Sources

Opened for this lesson on 2026-12-28:

- [LangChain docs: retriever integrations](https://docs.langchain.com/oss/python/integrations/retrievers) - the retriever contract (a string in, a list of `Document` out) and the list of integrations; it does not describe BM25 or the ensemble.
- [LangChain docs: vector store integrations](https://docs.langchain.com/oss/python/integrations/vectorstores) - the interface and the feature table by store, including the in-memory store.
- [LangChain docs: build a RAG agent](https://docs.langchain.com/oss/python/langchain/rag) - the current tutorial, which builds retrieval as an agent tool.
- [LangChain docs: what is new in LangChain v1](https://docs.langchain.com/oss/python/releases/langchain-v1) and [the migration guide](https://docs.langchain.com/oss/python/migrate/langchain-v1) - why older helpers moved to `langchain-classic`.
- [Reference: create_history_aware_retriever in langchain-classic](https://reference.langchain.com/python/langchain-classic/chains/history_aware_retriever/create_history_aware_retriever) - arguments, and the behaviour with and without chat history.
- Source of the installed packages, read with `inspect` while writing: `EnsembleRetriever` (weights, `c = 60`, `weight / (rank + c)`) and the allowed search types of `VectorStoreRetriever`.
- Constructed corpus and all programs: this lesson. Nothing in it comes from a real incident or a real company.

## Next

[LangChain Agents](../10-langchain-agents/README.md)
