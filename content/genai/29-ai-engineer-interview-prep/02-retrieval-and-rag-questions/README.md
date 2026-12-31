# Retrieval and RAG Questions

**Track 29: AI Engineer Interview Prep · Lesson 3 of 6** · **Estimated Time:** ~30 min reading · 40 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Separate retrieval failures from generation failures.** Before tweaking prompts, measure whether the right chunk actually appeared in the top-$k$ retrieved results (`Recall@k`, `MRR`, `nDCG@k`).
> 2. **Dense embeddings alone fail on exact identifiers.** Error codes (`ERR_4091`), SKUs, and proper nouns need sparse lexical search (BM25) combined with dense vectors via Reciprocal Rank Fusion (RRF).
> 3. **Two-stage retrieval (bi-encoder + cross-encoder reranker) balances recall and precision.** Retrieve top-50 fast with bi-encoders/BM25, then rerank top-50 down to top-5 with a cross-encoder.
> 4. **Chunking is a recall-vs-precision trade-off.** Small chunks match queries sharply but lose surrounding context; parent-document or contextual retrieval preserves both.
> 5. **Enforce access control (ACLs) *before* vector/keyword retrieval, never in the prompt.** Post-retrieval filtering leaks unauthorized chunks or collapses top-$k$ results to zero.

> [!key]
> Most "hallucinations" in RAG systems are actually retrieval or chunking failures: the generator cannot ground an answer in evidence it never received.

<!-- play: genai-rag-metrics -->

## What it will cover

- Questions with worked answers
- Failure modes and how to debug them
- Follow-ups interviewers add

---

## Why this matters

RAG is the single most common architecture in AI Engineer system design and debugging rounds. Interviewers expect you to go far beyond *"embed docs, store in a vector DB, pass top-5 to the LLM."* They will probe what happens when users search for exact error codes, when a 20-page PDF loses section headers during fixed-size chunking, when multi-tenant permissions must be enforced, and how you diagnose whether a bad answer came from the retriever, the reranker, or the generator.

---

## How it works

### 1. Hybrid Two-Stage Retrieval Architecture

```mermaid
flowchart LR
    Q["User Query + Verified ACL"] -->|"Lexical Match"| BM["BM25 Sparse Index (Top-50)"]
    Q -->|"Semantic Match"| DN["Dense Vector Index (Top-50)"]
    BM --> RRF["Reciprocal Rank Fusion (k=60)"]
    DN --> RRF
    RRF -->|"Top-30 Candidates"| CE["Cross-Encoder Reranker"]
    CE -->|"Top-5 Grounded Chunks"| LLM["Generator + Citations"]
```

### 2. The RAG Failure-Triage Flow

When an interviewer asks *"Your RAG system's answer quality dropped—how do you debug it?"*, walk through this diagnostic tree:

```mermaid
flowchart TD
    B["Bad RAG Answer"] --> C1{"Is the gold chunk in Top-50?"}
    C1 -->|"No"| F1["Retrieval / Ingestion Failure: check chunking, ACLs, hybrid BM25, embeddings"]
    C1 -->|"Yes"| C2{"Is the gold chunk in Top-5?"}
    C2 -->|"No"| F2["Ranking Failure: add/tune cross-encoder reranker or RRF weights"]
    C2 -->|"Yes"| C3{"Did the LLM ignore or contradict it?"}
    C3 -->|"Yes"| F3["Generation / Context Failure: lost-in-the-middle, conflicting chunks, prompt framing"]
```

### Answer-Depth Rubric Matrix

| RAG Topic | Weak (1) | Mid (2) | Senior (3) | Bar-Raiser (4) |
|---|---|---|---|---|
| **Dense vs Hybrid Search** | "Vector search finds similar meaning" | "Combine keyword and vector search" | Explains BM25 for exact IDs/acronyms + dense for synonyms, merged via RRF $\sum \frac{1}{k + r_i}$ | Discusses sparse/dense score normalization pitfalls, RRF $k=60$ robustness, and learned sparse (SPLADE) |
| **Chunking Strategy** | "Split every 500 characters" | "Split by tokens with 10% overlap" | Uses structure-aware/semantic splitting + metadata headers (title, section) | Implements parent-child retrieval (small child index, large parent context) and contextual prefixes |
| **Evaluation Metrics** | "Check if users like the answer" | "Measure accuracy with an LLM judge" | Splits into **Retrieval** (`Recall@k`, `MRR`, `nDCG`) and **Generation** (`Faithfulness`, `Answer Relevance`) | Connects offline metric regressions to slice-level diagnostics (e.g., exact-ID queries vs multi-hop) |
| **Multi-Tenant Security** | "Tell the prompt not to leak other tenants" | "Filter results after vector search" | Applies pre-retrieval metadata/ACL predicates in the index query | Explains HNSW post-filtering recall collapse and per-tenant index/partitioning trade-offs |

### Worked Quantitative Drill: RRF, Recall@k, MRR, and nDCG@k

Suppose a user queries `"ERR_4091 session expired"` across 4 documents, where `doc_err` (relevance grade `3`) and `doc_auth` (relevance grade `2`) are relevant:
- **BM25 ranking:** `['doc_err', 'doc_auth', 'doc_cache', 'doc_vec']`
- **Dense ranking:** `['doc_auth', 'doc_vec', 'doc_err', 'doc_cache']`

Compute **Reciprocal Rank Fusion** with $k=60$:
- `doc_auth`: $\frac{1}{60+2} + \frac{1}{60+1} = 0.01613 + 0.01639 = 0.03252$ (Rank 1)
- `doc_err`: $\frac{1}{60+1} + \frac{1}{60+3} = 0.01639 + 0.01587 = 0.03226$ (Rank 2)
- `doc_vec`: $0.01563 + 0.01613 = 0.03176$ (Rank 3)

Now evaluate the fused ranking `['doc_auth', 'doc_err', 'doc_vec', 'doc_cache']` at $k=2$:
- $\text{Recall@2} = \frac{|\{\text{doc\_auth}, \text{doc\_err}\} \cap \{\text{doc\_err}, \text{doc\_auth}\}|}{2} = 1.00$
- $\text{MRR} = \frac{1}{1} = 1.00$ (first relevant doc is at rank 1)
- $\text{DCG@2} = \frac{2^2 - 1}{\log_2(2)} + \frac{2^3 - 1}{\log_2(3)} = 3.0 + \frac{7}{1.58496} = 7.4165$
- $\text{IDCG@2} = \frac{2^3 - 1}{\log_2(2)} + \frac{2^2 - 1}{\log_2(3)} = 7.0 + 1.8928 = 8.8928$
- $\text{nDCG@2} = \frac{7.4165}{8.8928} = 0.834$ (a cross-encoder reranker would swap `doc_err` above `doc_auth` to reach `1.000`).

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical): The Silent Chunking Regression**
>
> **Assumptions:** An engineering knowledge-base RAG serves 4,000 queries/day over internal RFCs and runbooks. Previously, markdown documents were split by `##` headings with the document title prepended to each chunk. A pipeline refactor switches to a generic 512-character fixed-window splitter without title prefixes.
>
> **Failure:** Over the next week, `Recall@5` drops from `0.88` to `0.61`, and users report that the assistant confuses PostgreSQL failover steps with Redis failover steps.
>
> **Root Cause:** Fixed-window splitting severed section bodies from their parent headings (`"Step 2: Promote standby..."` lost `"PostgreSQL Failover"`), and tables were split mid-row. Because the retriever had no document/section context in the chunk text, dense embeddings matched generic `"failover"` chunks across unrelated databases.
>
> **Remediation:** Restore structure-aware chunking (split on headings/tables), prepend `[Doc Title > Section Heading]` to every chunk before embedding, and add an automated `Recall@5` + `nDCG@5` CI check on 100 golden queries before any ingestion PR merges.

---

## Build it step by step

Let's implement a pure-Python **Hybrid Retriever (BM25 + Dense + RRF)** and **Retrieval Evaluation Suite (`Recall@k`, `MRR`, `nDCG@k`)** with unit assertions.

```python
import math
import re
from collections import Counter


def tokenize(text: str) -> list[str]:
    return re.findall(r"[a-z0-9_]+", text.lower())


def bm25_scores(
    query: str,
    corpus: dict[str, str],
    k1: float = 1.5,
    b: float = 0.75,
) -> dict[str, float]:
    docs_tokens = {doc_id: tokenize(text) for doc_id, text in corpus.items()}
    n_docs = len(docs_tokens)
    avgdl = sum(len(t) for t in docs_tokens.values()) / max(1, n_docs)

    df: Counter[str] = Counter()
    for tokens in docs_tokens.values():
        for term in set(tokens):
            df[term] += 1

    q_terms = tokenize(query)
    scores: dict[str, float] = {}
    for doc_id, tokens in docs_tokens.items():
        tf = Counter(tokens)
        dl = len(tokens)
        score = 0.0
        for term in q_terms:
            if df[term] == 0:
                continue
            idf = math.log(1.0 + (n_docs - df[term] + 0.5) / (df[term] + 0.5))
            freq = tf[term]
            denom = freq + k1 * (1.0 - b + b * (dl / avgdl))
            score += idf * (freq * (k1 + 1.0)) / max(1e-9, denom)
        scores[doc_id] = score
    return scores


def reciprocal_rank_fusion(
    rankings: list[list[str]],
    k: int = 60,
) -> list[tuple[str, float]]:
    fused: dict[str, float] = {}
    for ranking in rankings:
        for rank_idx, doc_id in enumerate(ranking, start=1):
            fused[doc_id] = fused.get(doc_id, 0.0) + 1.0 / (k + rank_idx)
    return sorted(fused.items(), key=lambda item: (-item[1], item[0]))


def recall_at_k(ranked_ids: list[str], relevant: set[str], k: int) -> float:
    return len(set(ranked_ids[:k]) & relevant) / len(relevant) if relevant else 0.0


def mrr(ranked_ids: list[str], relevant: set[str]) -> float:
    for idx, doc_id in enumerate(ranked_ids, start=1):
        if doc_id in relevant:
            return 1.0 / idx
    return 0.0


def ndcg_at_k(ranked_ids: list[str], relevance_grades: dict[str, int], k: int) -> float:
    dcg = sum(
        (2 ** relevance_grades.get(d, 0) - 1) / math.log2(i + 1)
        for i, d in enumerate(ranked_ids[:k], 1)
        if relevance_grades.get(d, 0) > 0
    )
    ideal = sorted(relevance_grades.values(), reverse=True)[:k]
    idcg = sum((2 ** r - 1) / math.log2(i + 1) for i, r in enumerate(ideal, 1) if r > 0)
    return dcg / idcg if idcg > 0 else 0.0


def run_tests() -> None:
    corpus = {
        "doc_err": "Error code ERR_4091 indicates a stale OAuth2 refresh token in gateway.",
        "doc_auth": "Authentication sessions expire after 24 hours; users must sign in again.",
        "doc_cache": "Redis LRU cache eviction policy prevents memory exhaustion on spikes.",
        "doc_vec": "Hybrid search combines sparse lexical matching with dense embeddings.",
    }
    query = "ERR_4091 session expired"
    bm25 = bm25_scores(query, corpus)
    bm25_rank = [d for d, _ in sorted(bm25.items(), key=lambda x: -x[1])]

    # Dense vector search catches semantic match (doc_auth) but ranks exact error code lower
    dense_sims = {"doc_auth": 0.89, "doc_vec": 0.62, "doc_err": 0.58, "doc_cache": 0.21}
    dense_rank = [d for d, _ in sorted(dense_sims.items(), key=lambda x: -x[1])]

    rrf_rank = [d for d, _ in reciprocal_rank_fusion([bm25_rank, dense_rank], k=60)]
    relevant = {"doc_err", "doc_auth"}
    grades = {"doc_err": 3, "doc_auth": 2}

    assert bm25_rank[0] == "doc_err"
    assert dense_rank[0] == "doc_auth"
    assert set(rrf_rank[:2]) == {"doc_err", "doc_auth"}
    assert recall_at_k(rrf_rank, relevant, 2) == 1.0
    assert mrr(rrf_rank, relevant) == 1.0
    assert ndcg_at_k(rrf_rank, grades, 2) > 0.80

    print("BM25 ranking:", bm25_rank)
    print("Dense ranking:", dense_rank)
    print("RRF ranking:", rrf_rank)
    print(f"RRF Recall@2={recall_at_k(rrf_rank, relevant, 2):.2f}, MRR={mrr(rrf_rank, relevant):.2f}, nDCG@2={ndcg_at_k(rrf_rank, grades, 2):.3f}")
    print("All Lesson 02 assertions passed.")


if __name__ == "__main__":
    run_tests()
```

Observed output:

```text
BM25 ranking: ['doc_err', 'doc_auth', 'doc_cache', 'doc_vec']
Dense ranking: ['doc_auth', 'doc_vec', 'doc_err', 'doc_cache']
RRF ranking: ['doc_auth', 'doc_err', 'doc_vec', 'doc_cache']
RRF Recall@2=1.00, MRR=1.00, nDCG@2=0.834
All Lesson 02 assertions passed.
```

---

## Common mistakes and debugging

1. **Evaluating RAG end-to-end only:** Without separate retrieval metrics (`Recall@k`, `MRR`), you cannot tell whether a bad answer needs better chunking/retrieval or a better generation prompt.
2. **Post-filtering ACLs on an HNSW index:** Fetching top-10 globally and filtering `tenant_id` afterward often leaves 0–1 results for smaller tenants; push the predicate into pre-filtering or use per-tenant partitions.
3. **Naively summing BM25 and cosine scores:** BM25 is unbounded (e.g., `0–25+`) while cosine similarity lies in `[-1, 1]`. Use Reciprocal Rank Fusion (RRF) or calibrated min-max/z-score normalization.
4. **Stuffing 30+ chunks into the prompt:** Even if they fit in the context window, irrelevant chunks increase latency, cost, and "lost-in-the-middle" distraction. Rerank down to top-5–8 high-signal chunks.
5. **Forgetting incremental re-indexing & tombstones:** Deleting or updating a source document without removing stale chunk IDs causes the assistant to cite outdated policies.

---

## Interview practice

<details>
<summary><strong>1. Why does Reciprocal Rank Fusion (RRF) work better than raw score addition for hybrid search?</strong></summary>

BM25 scores are unbounded and vary across queries, whereas dense cosine similarities cluster tightly (e.g., `0.72–0.86`). Adding raw scores lets BM25 dominate unpredictably. RRF uses only rank positions (`1 / (k + rank)` with `k=60`), making it scale-invariant and robust without needing score calibration.
</details>

<details>
<summary><strong>2. Explain the difference between a bi-encoder and a cross-encoder in RAG.</strong></summary>

A **bi-encoder** embeds the query and each document *independently* into fixed vectors, enabling fast approximate nearest-neighbor (ANN) search over millions of chunks in milliseconds. A **cross-encoder** concatenates `[query, document]` and runs full cross-attention between every query and document token—far more accurate for fine-grained relevance, but too slow for millions of docs, so it is used to rerank the top-30–50 candidates.
</details>

<details>
<summary><strong>3. Follow-up: What if a user asks a multi-hop question like "Compare the SLA of Service A and Service B"?</strong></summary>

Single-vector retrieval often pulls chunks for only Service A. Solutions include **query decomposition** (splitting into two sub-queries: SLA of A, SLA of B), **iterative/agentic retrieval** (retrieve A, notice B is missing, retrieve B), and **metadata-filtered parallel lookups**.
</details>

<details>
<summary><strong>4. How do you handle tables, code blocks, and PDFs with multi-column layouts in RAG ingestion?</strong></summary>

Generic text extractors scramble column order and break table rows. Use layout-aware PDF parsers, convert tables to Markdown/HTML so headers stay attached to rows, keep code blocks intact via AST/function boundaries, and store a table summary alongside the raw table for better semantic matching.
</details>

<details>
<summary><strong>5. What is "lost in the middle," and how do you mitigate it?</strong></summary>

LLMs attend more strongly to tokens at the very beginning and very end of the context window than to chunks buried in the middle. Mitigate it by reranking to fewer, higher-precision chunks (top-5 instead of top-20) and ordering the highest-scoring chunks at the edges (first and last) of the retrieved block.
</details>

<details>
<summary><strong>6. When should you use HyDE (Hypothetical Document Embeddings) or query rewriting, and what is the risk?</strong></summary>

Query rewriting (e.g., resolving pronouns in multi-turn chat) and HyDE (generating a hypothetical answer to embed) bridge vocabulary gaps between short user questions and long documents. The risk is added TTFT latency (an extra LLM call) and HyDE hallucinating wrong entities that steer retrieval off-topic—so always evaluate against a baseline.
</details>

<details>
<summary><strong>7. How do you measure "Faithfulness" vs "Answer Relevance" in RAG generation?</strong></summary>

- **Faithfulness (Groundedness):** Breaks the answer into atomic claims and checks whether each claim is entailed by the retrieved chunks (catches hallucinations).
- **Answer Relevance:** Checks whether the generated answer actually addresses the user's question (catches answers that are faithful to retrieved chunks but off-topic).
</details>

---

> [!cheatsheet] Retrieval & RAG Interview Quick Reference
> ### 1. Core Pipeline
> - **Hybrid:** BM25 (exact IDs) + Dense (semantics) -> **RRF** ($\sum \frac{1}{60 + r_i}$) -> **Cross-Encoder** (top-50 to top-5).
> - **Chunking:** Structure-aware + parent-heading prefix + tombstones on update/delete.
> - **Security:** Pre-retrieval ACL/tenant predicates (never prompt-only).
>
> ### 2. Metrics
> - **Retrieval:** `Recall@k` (did we find it?), `MRR` (how high is the first hit?), `nDCG@k` (graded order quality).
> - **Generation:** `Faithfulness` (grounded in context) + `Answer Relevance` (answers the query).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Retrieval and RAG Questions Quiz](/practice/quiz/genai-29-02-retrieval-and-rag-questions/).

<details>
<summary><strong>1. Why does pure dense vector search struggle with queries containing error codes like ERR_4091?</strong></summary>

Dense embeddings compress text into semantic concepts and often treat rare alphanumeric identifiers as noise, whereas sparse lexical search (BM25) matches exact tokens.
</details>

<details>
<summary><strong>2. In a two-stage RAG pipeline, why don't we run the cross-encoder over the entire 1M-chunk corpus?</strong></summary>

A cross-encoder must run full transformer attention over every `(query, chunk)` pair at query time, which is computationally infeasible for millions of documents without pre-computed embeddings.
</details>

<details>
<summary><strong>3. Which metric measures whether the *first* relevant document appears near the top of the ranking?</strong></summary>

Mean Reciprocal Rank (MRR), computed as $1 / \text{rank\_of\_first\_relevant\_doc}$.
</details>

<details>
<summary><strong>4. What happens if you apply tenant ACL filtering *after* retrieving top-10 from a shared HNSW index?</strong></summary>

If most top-10 global hits belong to other tenants, filtering afterward can leave zero results for the querying tenant (recall collapse).
</details>

<details>
<summary><strong>5. True or False: Increasing top-k from 5 to 30 always improves RAG answer accuracy.</strong></summary>

False. Adding lower-relevance chunks increases noise, latency, cost, and "lost-in-the-middle" errors.
</details>

<details>
<summary><strong>6. What is the purpose of prepending document title and section headers to each chunk?</strong></summary>

It preserves hierarchical context so embeddings and readers know which entity, product, or section a chunk describes even when split from its parent document.
</details>

---

## References

- [Cormack, Clarke & Buettcher — Reciprocal Rank Fusion outperforms Condorcet and individual Rank Learning Methods](https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf) — original RRF paper.
- [Lewis et al. — Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks](https://arxiv.org/abs/2005.11401) — foundational RAG formulation.
- [Liu et al. — Lost in the Middle: How Language Models Use Long Contexts](https://arxiv.org/abs/2307.03172) — empirical study of position bias in long contexts.

---

## Summary

RAG interview questions test your ability to combine lexical and semantic retrieval, structure chunks without losing context, enforce pre-retrieval ACLs, and separate retrieval metrics (`Recall@k`, `MRR`, `nDCG@k`) from generation metrics (`Faithfulness`, `Relevance`).

---

Previous: [Language Model and Transformer Questions](../01-language-model-and-transformer-questions/README.md) · Next: [Agent and Tool-Use Questions](../03-agent-and-tool-use-questions/README.md) · Track overview: [Track: AI Engineer Interview Prep](../README.md)
