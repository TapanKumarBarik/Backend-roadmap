# Design a Question-Answering System over Company Documents

**Track 28: AI System Design Case Studies · Lesson 3 of 6** · **Estimated Time:** ~30 min reading · 40 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Enterprise QA fails on permissions before it fails on prompts.** Never filter access controls *after* retrieval; enforce user/group ACLs as a pre-retrieval metadata predicate so unauthorized chunks never enter the ranking pool or LLM context.
> 2. **Hybrid search beats single-mode retrieval.** Combine BM25/lexical search (exact acronyms, error codes, product SKUs) with dense vector search (semantic phrasing) via Reciprocal Rank Fusion (RRF), followed by a cross-encoder reranker.
> 3. **Freshness is a first-class ranking signal.** Company wikis accumulate outdated "2023 Policy" pages that look semantically identical to "2026 Policy"; apply time-decay weighting and tombstone deleted/archived docs via incremental CDC sync.
> 4. **Citations must be verified deterministically.** Require chunk-level citations (`[c1]`) and verify post-generation that every cited ID actually came from the authorized retrieved set—otherwise abstain or flag.
> 5. **Evaluate retrieval and generation separately.** Measure `Recall@K` and `MRR` on the retriever independently from `Faithfulness` and `Answer Relevance` on the generator so you know which stage broke.

> [!key]
> In enterprise document QA, retrieval quality, ACL enforcement, and corpus freshness determine 80% of answer accuracy—the LLM is just the final synthesis layer.

<!-- play: genai-rag-fusion -->

---

## Why this matters

Every company has thousands of Confluence pages, Google Docs, Notion specs, and Slack threads—and most employees cannot find the current answer in under five minutes. Yet naive RAG demos fail quickly in production:
- **Permission leaks:** An engineer asks *"What is the Q4 restructuring plan?"* and the vector index returns an executive M&A memo because the index has no group-level ACLs.
- **Stale answers:** The retriever pulls an archived 2023 PTO policy instead of the 2026 policy because both share 95% of the same keywords.
- **Exact-match misses:** Dense embeddings struggle with internal project codenames (`PRJ-4092`) or error codes (`ERR_QUOTA_EXCEEDED`).

Solving these requires engineering **ingestion and access control**, **retrieval and answer quality**, and **freshness and evaluation** as one cohesive pipeline.

---

## How it works

### 1. Ingestion & Access Control Pipeline

Documents flow from SaaS connectors (Confluence, Drive, Git, Slack) through incremental change-data-capture (CDC), chunking, ACL metadata extraction, and dual indexing (lexical + vector):

```mermaid
flowchart LR
    SRC["Confluence / Drive / Git (CDC)"] --> PARSE["Parse, Dedupe & Chunk (400-600 tokens)"]
    PARSE --> ACL["Attach ACLs (allowed_groups) + updated_at"]
    ACL --> LEX["Lexical Index (BM25)"]
    ACL --> VEC["Vector Index (Dense Embeddings)"]
    DEL["Delete / Archive Webhook"] -->|"Tombstone / Purge"| LEX
    DEL -->|"Tombstone / Purge"| VEC
```

### 2. Query-Time Hybrid Retrieval, Freshness & Citation Verification

```mermaid
sequenceDiagram
    autonumber
    participant User as Employee (JWT Groups)
    participant Auth as Identity & Group Resolver
    participant Ret as ACL-Filtered Hybrid Retriever
    participant LLM as Synthesis LLM
    participant Ver as Citation & Grounding Verifier

    User->>Auth: Query: "What is our 2026 PTO policy?"
    Auth-->>Ret: Verified groups: {"all-staff", "engineering"}
    Ret->>Ret: Pre-filter allowed_groups, fuse BM25 + Dense via RRF, apply freshness decay
    Ret-->>LLM: Top-K authorized chunks [c1, c4, c2]
    LLM->>Ver: Answer + inline citations [c1]
    Ver->>Ver: Check all cited IDs in {c1, c4, c2} & faithfulness
    Ver-->>User: Grounded answer with clickable source links
```

### 3. Retrieval & Indexing Trade-Off Matrix

| Design Choice | Option A | Option B | Recommended Production Choice |
|---|---|---|---|
| **ACL Enforcement** | Post-retrieval filtering (filter top-K after search) | **Pre-retrieval metadata predicate** | **Pre-retrieval** — post-filtering can leave 0 authorized results or leak existence via timing |
| **Search Mode** | Dense vector only | **Hybrid (BM25 + Dense + RRF)** | **Hybrid + RRF** — captures both exact SKUs/acronyms and semantic paraphrases |
| **Freshness** | Static weekly full re-index | **Incremental CDC + time-decay boost** | **CDC + decay** — deletes propagate in minutes; newer docs outrank archived duplicates |
| **Chunking** | Fixed 1,000-char slices | **Structure-aware (400–600 tokens + title/header context)** | **Structure-aware** — preserves section headings so chunks stay self-contained |
| **Unanswerable Queries** | Let LLM answer from pretraining | **Similarity/rerank threshold + explicit abstention** | **Abstain** — *"No authorized company document covers this"* prevents hallucinations |

### 4. Back-of-the-Envelope Capacity, Freshness & Cost Math

Suppose an enterprise has **500,000 documents**, averaging `4` chunks per doc (`2,000,000` chunks total), `1536`-dim `float32` embeddings, and **5,000 employees** averaging `6` queries/day:

- **Vector storage footprint:**
  - Raw vectors: $2{,}000{,}000 \times 1{,}536 \times 4\text{ bytes} \approx 12.29\text{ GB}$.
  - With HNSW graph overhead (~1.5x) + text/ACL metadata (~2 KB/chunk = 4 GB): **~22–25 GB RAM/SSD** (fits comfortably on a single high-memory node or managed shard).
- **Query traffic:**
  - Daily queries: $5{,}000 \times 6 = 30{,}000\text{ req/day}$ (~0.35 avg QPS, ~1.4 peak QPS at 4x burst).
- **Monthly LLM synthesis cost** (`3,000` input tokens with 5 retrieved chunks, `250` output tokens, at \$0.15/1M in, \$0.60/1M out):
  - Monthly requests: $30{,}000 \times 30 = 900{,}000$.
  - Input: $0.9\text{M} \times 3{,}000 / 10^6 \times \$0.15 = \$405\text{/month}$.
  - Output: $0.9\text{M} \times 250 / 10^6 \times \$0.60 = \$135\text{/month}$.
  - **Total LLM cost:** **~\$540/month** (~0.11/employee/month).
- **Latency budget (p95):** `Auth/Group lookup (10 ms) + Hybrid search (40 ms) + Rerank (80 ms) + LLM TTFT (220 ms) + 250 tokens * 12 ms (3,000 ms) = ~3.35 s total` (first token at ~350 ms).

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical): The Ghost Policy Leak**
>
> **Assumptions:** A 2,000-person company deploys an internal QA bot over Google Drive and Confluence. Access control is implemented as a *post-filter* on the top-5 vector results, and deleted/archived docs are only purged during a monthly full re-index.
>
> **Failure:** Two incidents occur in week one: (1) an engineer queries *"layoff severance"* and gets `"I found no results"` even though an HR FAQ exists for all staff—because the top-5 vector hits were all restricted HR/Exec drafts that got filtered out post-search; (2) when the company updates its travel reimbursement cap, employees still receive last year's higher limit for 18 days.
>
> **Root Cause:** Post-retrieval ACL filtering starved valid results, and batch-only indexing left stale/deleted chunks in the live index.
>
> **Remediation:** Move `allowed_groups` into a pre-retrieval filter predicate, add an incremental CDC webhook for edits/deletes, and apply an exponential freshness weight (`half_life = 180 days`) in RRF scoring.

---

## Build it step by step

Let's implement a pure-Python **Enterprise QA Retriever & Citation Verifier** (`lesson02_enterprise_qa.py`). It enforces pre-retrieval group ACLs, fuses lexical and dense ranks with Reciprocal Rank Fusion (RRF), applies exponential freshness decay, and deterministically validates answer citations.

```python
"""Lesson 02: Enterprise Document QA with ACL Pre-Filtering, RRF Hybrid Fusion, Freshness & Citation Verification."""
from dataclasses import dataclass
import math


@dataclass(frozen=True)
class DocChunk:
    chunk_id: str
    title: str
    allowed_groups: frozenset[str]
    age_days: int
    lexical_rank: int
    dense_rank: int


@dataclass(frozen=True)
class RankedChunk:
    chunk_id: str
    title: str
    rrf_score: float
    freshness_weight: float
    final_score: float


def retrieve_authorized_hybrid(
    chunks: list[DocChunk],
    user_groups: set[str],
    top_k: int = 3,
    rrf_k: int = 60,
    half_life_days: float = 180.0,
) -> list[RankedChunk]:
    authorized = [c for c in chunks if not user_groups.isdisjoint(c.allowed_groups)]
    scored: list[RankedChunk] = []
    for c in authorized:
        rrf = (1.0 / (rrf_k + c.lexical_rank)) + (1.0 / (rrf_k + c.dense_rank))
        freshness = math.exp(-math.log(2) * (c.age_days / half_life_days))
        final = rrf * (0.7 + 0.3 * freshness)
        scored.append(
            RankedChunk(
                chunk_id=c.chunk_id,
                title=c.title,
                rrf_score=round(rrf, 6),
                freshness_weight=round(freshness, 4),
                final_score=round(final, 6),
            )
        )
    scored.sort(key=lambda x: x.final_score, reverse=True)
    return scored[:top_k]


def verify_citations(answer_citations: list[str], retrieved: list[RankedChunk]) -> tuple[bool, list[str]]:
    allowed_ids = {r.chunk_id for r in retrieved}
    invalid = [cid for cid in answer_citations if cid not in allowed_ids]
    return (len(invalid) == 0 and len(answer_citations) > 0, invalid)


def run_tests() -> None:
    corpus = [
        DocChunk("c1", "2026 PTO Policy", frozenset({"all-staff"}), 10, 2, 1),
        DocChunk("c2", "2023 PTO Policy (Archived)", frozenset({"all-staff"}), 900, 1, 2),
        DocChunk("c3", "Exec M&A Memo", frozenset({"exec-board"}), 5, 1, 1),
        DocChunk("c4", "Engineering On-Call Runbook", frozenset({"engineering"}), 30, 3, 4),
    ]
    eng_results = retrieve_authorized_hybrid(corpus, {"all-staff", "engineering"}, top_k=3)
    assert all(r.chunk_id != "c3" for r in eng_results)
    assert eng_results[0].chunk_id == "c1"  # fresher 2026 policy beats 2023 archived policy

    ok, bad = verify_citations(["c1", "c4"], eng_results)
    assert ok and bad == []
    ok_bad, invalid = verify_citations(["c1", "c3"], eng_results)
    assert not ok_bad and invalid == ["c3"]


if __name__ == "__main__":
    run_tests()
    corpus = [
        DocChunk("c1", "2026 PTO Policy", frozenset({"all-staff"}), 10, 2, 1),
        DocChunk("c2", "2023 PTO Policy (Archived)", frozenset({"all-staff"}), 900, 1, 2),
        DocChunk("c3", "Exec M&A Memo", frozenset({"exec-board"}), 5, 1, 1),
        DocChunk("c4", "Engineering On-Call Runbook", frozenset({"engineering"}), 30, 3, 4),
    ]
    results = retrieve_authorized_hybrid(corpus, {"all-staff", "engineering"}, top_k=3)
    for r in results:
        print(f"{r.chunk_id} | {r.title:28s} | rrf={r.rrf_score:.5f} | fresh={r.freshness_weight:.3f} | final={r.final_score:.5f}")
    print("Citation check ['c1', 'c4']:", verify_citations(["c1", "c4"], results))
    print("Citation check ['c1', 'c3']:", verify_citations(["c1", "c3"], results))
    print("All unit tests passed.")
```

Observed output:

```text
c1 | 2026 PTO Policy              | rrf=0.03252 | fresh=0.962 | final=0.03215
c4 | Engineering On-Call Runbook  | rrf=0.03150 | fresh=0.891 | final=0.03047
c2 | 2023 PTO Policy (Archived)   | rrf=0.03252 | fresh=0.031 | final=0.02307
Citation check ['c1', 'c4']: (True, [])
Citation check ['c1', 'c3']: (False, ['c3'])
All unit tests passed.
```

---

## Common mistakes and debugging

- **Applying ACLs after vector top-K:** Post-filtering can drop all 5 results when restricted docs score highest, returning false "no results" or leaking existence. *Fix:* Filter by `allowed_groups` inside the search query itself.
- **Relying on dense embeddings alone:** Semantic vectors miss exact error codes, ticket IDs, and internal acronyms. *Fix:* Pair BM25 with dense search using RRF (`1 / (60 + rank)`).
- **Forgetting deletes and permission revocations:** If a doc becomes private or is deleted in Confluence, stale chunks remain searchable until the next full crawl. *Fix:* Subscribe to permission-change and delete webhooks to update/tombstone chunks immediately.
- **Chunking without parent headers:** A chunk reading *"Applies only to contractors"* is useless if the document title (*"2026 US Equipment Policy"*) was stripped. *Fix:* Prepend document title and section breadcrumb to every chunk before embedding.
- **Evaluating end-to-end answers without checking `Recall@K`:** If the right chunk wasn't retrieved, prompt tuning won't fix the answer. *Fix:* Maintain a `(query, expected_doc_id)` retrieval benchmark separate from answer faithfulness.

---

## Interview practice

<details>
<summary><strong>1. Why must document ACLs be enforced pre-retrieval rather than post-retrieval?</strong></summary>

Post-retrieval filtering searches the entire corpus first and discards unauthorized hits afterward. If the top-K hits are all restricted, the user gets zero results even when authorized documents exist at rank K+1, and timing/empty-result differences can leak information. Pre-retrieval filtering restricts the candidate set to authorized documents from the start.
</details>

<details>
<summary><strong>2. How does Reciprocal Rank Fusion (RRF) combine BM25 and dense vector results?</strong></summary>

RRF ignores incompatible raw score scales (BM25 unbounded floats vs cosine `[-1, 1]`) and sums `1 / (k + rank)` across each retriever (typically `k = 60`). Documents appearing near the top of *both* lists receive the highest combined score.
</details>

<details>
<summary><strong>3. How do you handle outdated documents that still score high on semantic similarity?</strong></summary>

Exclude explicitly archived/deprecated docs at ingestion, propagate delete/edit webhooks via CDC, and apply a soft time-decay multiplier (`exp(-ln(2) * age_days / half_life)`) during ranking so current policies outrank older ones.
</details>

<details>
<summary><strong>4. How do you evaluate an enterprise QA system when there is no single "ground-truth" wording?</strong></summary>

Split evaluation into two layers: (1) **Retrieval** (`Recall@K`, `MRR`, `NDCG@K` against known source doc IDs) and (2) **Generation** (`Faithfulness`—are all claims supported by the retrieved chunks?—and `Answer Relevance`, scored via an LLM judge + human spot checks).
</details>

<details>
<summary><strong>5. What happens if a user's group membership is revoked in Okta/Google Workspace?</strong></summary>

At query time, always resolve groups from the live identity token/directory (with a short TTL, e.g., 1–5 min) rather than caching permissions indefinitely. On the corpus side, sync document ACL changes via incremental webhooks.
</details>

<details>
<summary><strong>6. When does a cross-encoder reranker pay off, and what is its latency trade-off?</strong></summary>

Reranking the top 30–50 hybrid candidates down to top 5–8 boosts precision significantly on nuanced enterprise queries, at a cost of ~50–120 ms on GPU. It pays off whenever synthesis quality depends on putting the exact right 5 chunks into a bounded context window.
</details>

---

> [!cheatsheet] Enterprise Document QA — Quick Reference
> ### 1. Retrieval Stack
> - **Pre-filter:** `user_groups ∩ doc.allowed_groups ≠ ∅`
> - **Hybrid:** `RRF(d) = 1/(60 + rank_bm25) + 1/(60 + rank_dense)`
> - **Freshness:** `final = rrf * (0.7 + 0.3 * exp(-ln(2) * age / half_life))`
>
> ### 2. Verification & Eval
> - **Citation check:** Every `[id]` in output must exist in `retrieved_ids`.
> - **Split metrics:** Retrieval (`Recall@K`, `MRR`) vs Generation (`Faithfulness`, `Abstention accuracy`).

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question QA over Company Documents Quiz](/practice/quiz/genai-28-02-design-a-question-answering-system-over-company-documents/).

<details>
<summary><strong>1. Why is hybrid search (BM25 + dense vectors) preferred over dense search alone for company docs?</strong></summary>

Dense vectors capture semantic meaning, while BM25 excels at exact matches like internal project codes, error strings, and acronyms.
</details>

<details>
<summary><strong>2. What problem does Reciprocal Rank Fusion (RRF) solve?</strong></summary>

It combines rankings from heterogeneous retrievers (like BM25 and cosine similarity) without needing to normalize incompatible raw score distributions.
</details>

<details>
<summary><strong>3. True or False: Post-retrieval ACL filtering is safe as long as you fetch `top_k = 5` and filter before sending to the LLM.</strong></summary>

False. If the top 5 hits belong to restricted groups, filtering afterward returns zero results even if authorized documents exist at rank 6.
</details>

<details>
<summary><strong>4. Why should document titles and section headers be prepended to each chunk?</strong></summary>

So each chunk retains its topic and scope context when retrieved in isolation from the rest of the document.
</details>

<details>
<summary><strong>5. How do you detect whether a bad QA answer was caused by retrieval or by the LLM?</strong></summary>

Check `Recall@K` on the retrieved chunks first: if the target chunk is missing from top-K, it's a retrieval failure; if the chunk is present but ignored or misquoted, it's a generation/faithfulness failure.
</details>

<details>
<summary><strong>6. What should the system do when an answer cites a chunk ID not present in the retrieved set?</strong></summary>

Reject the unverified citation (or abstain/regenerate) so fabricated or unauthorized references are never shown to the user.
</details>

---

## References

- [Cormack et al., Reciprocal Rank Fusion (SIGIR 2009)](https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf) — original RRF formulation for combining ranked lists.
- [RAG Evaluation Metrics (Ragas)](https://docs.ragas.io/) — separating context recall/precision from answer faithfulness.
- [OWASP LLM02 & LLM08: Info Disclosure & Vector Weaknesses](https://owasp.org/www-project-top-10-for-large-language-model-applications/) — securing multi-tenant retrieval pipelines.

---

## Summary

Designing a question-answering system over company documents requires treating permissions, hybrid retrieval, freshness, and citation verification as core systems problems. By enforcing ACLs pre-retrieval, fusing lexical and semantic search with freshness decay, and evaluating retrieval independently from grounded generation, you deliver accurate answers without leaking restricted data.

---

Previous: [Design a Customer-Support Assistant](../01-design-a-customer-support-assistant/README.md) · Next: [Design a Code-Review Assistant](../03-design-a-code-review-assistant/README.md) · Track overview: [Track: AI System Design Case Studies and the Design Document](../README.md)
