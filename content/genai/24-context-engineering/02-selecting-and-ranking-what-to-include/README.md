# Selecting and Ranking What to Include

**Track 24: Context Engineering · Lesson 3 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Retrieval is a selection problem, not a dump.** Top-`k` vector search often returns 3–5 overlapping chunks from the same paragraph, wasting tokens without adding new facts.
> 2. **Filter before you rank.** A hard minimum relevance threshold (`min_score`) prevents low-signal noise from entering the context even when budget is available.
> 3. **Deduplicate with Maximal Marginal Relevance (MMR).** MMR balances relevance to the query against similarity to already-selected chunks, maximizing unique information per token.
> 4. **Pack under a token budget, not a fixed `k`.** Selecting `k=5` chunks of `150` tokens vs. `900` tokens has vastly different budget impact; stop when the retrieval budget is full.

> [!key]
> **Optimize information density per token: threshold out noise, penalize redundancy with MMR, and stop packing at the retrieval token budget.**

<!-- play: genai-rag-budget -->

## Why this matters

In naive RAG pipelines, developers set `top_k = 5` and concatenate whatever the vector store returns. If three of those five chunks are overlapping slices of the same runbook section, you pay `540` tokens for `180` tokens of actual information—and push out a distinct, critical chunk ranked at position `6`. Conversely, if only one chunk is genuinely relevant and the other four score `0.12`, stuffing them in dilutes attention and invites hallucination.

Every irrelevant or redundant chunk you include carries a triple penalty:
1. **Direct token cost**: you pay prefill compute on every turn the retrieved block stays in context.
2. **Latency**: larger retrieval blocks increase Time-to-First-Token (TTFT) and sit *after* the static prefix, meaning they are rarely cached across different queries.
3. **Attention dilution**: distractors in the middle of the context window actively pull attention away from the true answer.

This lesson covers:
- **Retrieval as selection**: treating retrieved chunks as candidates competing for a finite token budget rather than a fixed `top_k` count.
- **Ranking and filtering**: applying a minimum relevance floor (`min_score`) and per-parent document caps before packing.
- **Deduplicating overlapping material**: using Maximal Marginal Relevance (MMR) to pick diverse, non-redundant evidence.

## How it works

### Selection, filtering, and MMR deduplication pipeline

```mermaid
flowchart TD
    C["Candidate Chunks (e.g. top-20)"] --> F{"score >= min_score?"}
    F -- "No" --> Drop["Discard noise"]
    F -- "Yes" --> Loop["Compute MMR:\nlambda * relevance - (1 - lambda) * max_sim(selected)"]
    Loop --> Cap{"parent_count < max_per_parent\nAND used + tokens <= budget?"}
    Cap -- "Yes" --> Add["Select chunk & update used"]
    Add --> Loop
    Cap -- "No" --> Skip["Skip chunk; check remaining pool"]
    Skip --> Done["Stop when no candidate fits"]
```

### How MMR penalizes near-duplicates across iterations

Consider why a greedy `top_k` loop fails on overlapping sliding-window chunks and how MMR fixes it step by step:

```mermaid
flowchart LR
    R1["Round 1 (selected = empty)\ndoc_a1: 0.92 | doc_a2: 0.90 | doc_b1: 0.84"] --> P1["Pick doc_a1\n(highest base_score)"]
    P1 --> R2["Round 2 (compare vs doc_a1)\ndoc_a2 sim=0.58 -> mmr=0.438\ndoc_b1 sim=0.14 -> mmr=0.497"]
    R2 --> P2["Pick doc_b1\n(beats near-duplicate doc_a2)"]
    P2 --> R3["Round 3 (compare vs doc_a1, doc_b1)\ndoc_c1 sim=0.31 -> mmr=0.399"]
    R3 --> P3["Pick doc_c1\n(3 distinct facts in 540 tok)"]
```

Notice the key mechanics:
1. **Noise gate (`min_score`)**: Before MMR runs, any chunk below `min_score` (e.g. `0.35`) is dropped immediately. Sending `0` chunks is better than sending `3` off-topic chunks.
2. **Diversity trade-off (`lambda_div`)**: MMR scores each candidate as:
   $$\text{MMR}(c) = \lambda \cdot \text{relevance}(c) - (1 - \lambda) \cdot \max_{s \in S} \text{sim}(c, s)$$
   When `lambda_div = 1.0`, MMR reduces to pure relevance ranking. When `lambda_div` is around `0.65`, near-duplicates of already-selected chunks get penalized enough for distinct supporting chunks to rise.
3. **Parent cap (`max_per_parent`)**: Even if two chunks from the same long document use slightly different vocabulary, capping chunks per `parent_id` ensures one long runbook cannot crowd out other sources.
4. **Budget-aware packing**: If a high-scoring `700`-token chunk exceeds `budget_tokens = 560`, we skip it rather than stopping the loop, allowing smaller high-value chunks (`170–190` tokens) to fill the budget cleanly.

### Two-stage retrieval: hybrid recall + MMR packing

In production RAG systems, selection works best as a two-stage funnel:
1. **Stage 1 — Broad candidate generation (`top_20`–`top_50`)**: Combine dense vector similarity with lexical BM25 (via Reciprocal Rank Fusion) so exact error codes (`ERR_CERT_EXPIRED`, `502`) and semantic paraphrases are both captured.
2. **Stage 2 — Precision filtering + MMR packing**: Apply `min_score`, optional cross-encoder reranking, `max_per_parent`, and MMR under `budget_tokens`. This keeps Stage 2 fast (`O(k^2)` over `20–50` candidates takes `<2ms`) while guaranteeing high information density.

### Tuning `min_score`, `lambda_div`, and `max_per_parent`

Selecting the right hyperparameters depends on your corpus structure and query mix:
- **`min_score` (`0.30–0.45` for normalized scores)**: Too low lets off-topic chunks dilute attention; too high causes false negatives on paraphrase-heavy queries. Calibrate on a labeled set of in-domain and out-of-domain queries.
- **`lambda_div` (`0.55–0.75`)**: Lower values (`0.50`) aggressively diversify across topics (ideal for multi-part questions); higher values (`0.80`) favor top-ranked precision (ideal for single-fact lookups).
- **`max_per_parent` (`1–3`)**: Set to `1` when chunks are large (`500+` tokens) or come from short FAQs; set to `2–3` when long technical runbooks contain distinct troubleshooting steps in different sections.

### Observability: telemetry for retrieval selection

Log these four selection metrics on every RAG turn:
- **`noise_filter_rate`**: Fraction of retrieved candidates dropped by `min_score`. If this exceeds `80%` consistently, your embedding index or query rewriter needs attention.
- **`unique_parent_ratio` (`unique_parents / len(selected)`)**: Measures source diversity; values near `1.0` indicate MMR and `max_per_parent` are preventing single-document dominance.
- **`retrieval_budget_utilization` (`used_tokens / budget_tokens`)**: Shows whether your chunks fit cleanly or if oversized chunks are being skipped.
- **`zero_chunk_rate`**: Fraction of queries returning `0` chunks after `min_score` filtering—useful for spotting coverage gaps in your knowledge base.

### When to skip retrieval altogether

Not every turn in a multi-turn agent needs RAG. Triggering vector search on conversational turns (*"Yes, go ahead and rotate the cert"*, *"Thanks, summarize what we just did"*) injects irrelevant chunks and wastes tokens:
- **Skip retrieval** when the user message is a short confirmation, clarification, or follow-up referencing an already-loaded tool output.
- **Trigger retrieval** only when the query introduces a new entity, error code, or policy question not already present in `working_memory` or `recent_turns`.

### Selection anti-patterns vs. production fixes

| Anti-Pattern | What Goes Wrong | Production Fix |
| :--- | :--- | :--- |
| **Fixed `top_k = 5` with no token cap** | Long chunks (`1,000+` tok) overflow `history` | Pack greedily against `budget_tokens` |
| **No `min_score` floor** | Off-topic queries receive `0.15`-score distractors | Drop all candidates `< min_score` before MMR |
| **No deduplication** | Overlapping sliding-window chunks repeat 1 fact | Apply MMR (`lambda = 0.65`) + `max_per_parent` |
| **Breaking loop on 1 oversized chunk** | Top `700`-tok chunk blocks `3` smaller `180`-tok chunks | `continue` past oversized chunks; pack smaller fits |
| **Burying top chunk in the middle** | Highest-signal fact lands in the attention trough | Place highest-MMR chunk first or just before query |

### Sensitivity analysis: how `lambda_div` changes the selected set

To see why `lambda_div = 0.65` is a strong default, compare what `RetrievalSelector` picks on our 6-candidate pool as `lambda_div` varies:
- **`lambda_div = 1.00` (pure relevance)**: Picks `doc_a1` (`0.92`), `doc_a2` (`0.90`, near-duplicate!), and `doc_b1` (`0.84`). `doc_c1` (`rotate_cert`) is crowded out.
- **`lambda_div = 0.65` (balanced MMR)**: Picks `doc_a1` (`0.92`), `doc_b1` (`0.84`), and `doc_c1` (`0.78`)—three distinct facts across three parent documents.
- **`lambda_div = 0.25` (over-diversified)**: Heavily penalizes any word overlap with `doc_a1` (`gateway`, `auth-svc`, `tls`), risking promotion of weakly related chunks over essential domain evidence.

### Chunking strategy interaction: why chunk size drives MMR

MMR cannot fix poorly sized chunks on its own. Keep chunking and selection aligned:
- **Too small (`< 80` tokens)**: Fragments context across 10+ tiny pieces, forcing MMR to spend extra iterations and framing tokens to reconstruct one paragraph.
- **Too large (`> 800` tokens)**: A single oversized chunk (`doc_e1` = `700` tok) fails to fit inside a `560`-token budget and gets skipped completely.
- **Sweet spot (`180–350` tokens with `10%–15%` overlap)**: Small enough to pack `3–5` diverse facts into a `1,000`–`1,500`-token retrieval budget, while large enough for each chunk to be self-contained.

### Concrete worked example: `560`-token retrieval budget

Suppose our retrieval budget is `560` tokens, `min_score = 0.35`, `lambda_div = 0.65`, and `max_per_parent = 2`. Six candidates arrive:
1. `doc_a1` (`runbook_502`, `180` tok, `base=0.92`): *"gateway 502 error caused by expired auth-svc tls certificate"*
2. `doc_a2` (`runbook_502`, `180` tok, `base=0.90`): *"gateway 502 error happens when auth-svc tls certificate expires"* (near-duplicate of `doc_a1`!)
3. `doc_b1` (`runbook_db`, `190` tok, `base=0.84`): *"db-primary connection pool exhaustion triggers auth-svc 503"*
4. `doc_c1` (`runbook_cert`, `170` tok, `base=0.78`): *"runbook rotate_cert command renews auth-svc tls certificate safely"*
5. `doc_d1` (`office_faq`, `120` tok, `base=0.12`): *"weekly office lunch menu and cafeteria hours"*
6. `doc_e1` (`huge_dump`, `700` tok, `base=0.88`): *"full cluster audit dump oversized chunk"*

**What naive top-3 does:** Picks `doc_a1`, `doc_e1` (overflows `560` budget!), or `doc_a1`, `doc_a2`, `doc_b1` (`550` tokens), wasting `180` tokens on `doc_a2` and missing the remediation command in `doc_c1`.

**What `RetrievalSelector` does:**
- `doc_d1` (`0.12 < 0.35`) is filtered out immediately as noise.
- `doc_e1` (`700 > 560`) is skipped because it cannot fit in the retrieval budget.
- Round 1: `doc_a1` wins (`mmr = 0.598`). Used: `180 / 560` tokens.
- Round 2: `doc_a2` shares heavy Jaccard overlap with `doc_a1`, pulling its MMR below `doc_b1` (`mmr = 0.505`). `doc_b1` wins! Used: `370 / 560` tokens.
- Round 3: `doc_c1` (`mmr = 0.414`, `170` tokens) fits (`370 + 170 = 540 <= 560`) and beats `doc_a2`.
- Result: `doc_a1 + doc_b1 + doc_c1` (`540 / 560` tokens, `3` unique parent documents)—three distinct facts instead of a duplicate.

### Retrieval selection strategies: comparison matrix

| Selection Strategy | Latency Impact | KV-Cache Prefix-Hit Impact | Multi-Fact Recall | Token Cost | Best For |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Fixed `top_k` (no filter)** | High (large uncached RAG block) | Neutral (RAG sits after static prefix) | Low-medium (duplicates crowd out tail facts) | Unpredictable (`k * chunk_len`) | Quick prototypes only |
| **Score-threshold + token cap** | Low-medium | Neutral | Medium (drops noise, keeps duplicates) | Strictly bounded | Homogeneous, non-overlapping docs |
| **MMR + `min_score` + token cap** | Medium (`O(k^2)` similarity over small pool) | Neutral (fewer uncached tokens to prefill!) | High (maximizes distinct facts per token) | Strictly bounded & high density | Sliding-window RAG, multi-hop QA |
| **Cross-encoder rerank + MMR** | Higher (+30–80ms reranker call) | Neutral | Highest (calibrated relevance + diversity) | Lowest (fewer chunks needed for same recall) | Production RAG with strict accuracy SLAs |

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical):**
> An enterprise policy assistant uses sliding-window chunking (`400`-token chunks with `200`-token overlap) and retrieves `top_k = 8` chunks per query with a `2,400`-token retrieval budget.
> - **Failure symptom:** Users ask *"What is the PTO rollover limit and how do I request an exception?"* The model answers the rollover limit accurately (`5` days) but hallucinates the exception process (`28%` failure rate on two-part questions).
> - **Root cause:** Because of `50%` chunk overlap, ranks `1–5` are five overlapping slices of the *Rollover Policy* section (`5 * 400 = 2,000` tokens), while the *Exception Request* section sits at rank `7` and gets truncated at the `2,400`-token cap.
> - **Token math:** With naive `top_k`, `2,000 / 2,400` (`83.3%`) of the retrieval budget is spent repeating the same `~600` unique tokens of rollover text. Enabling `min_score = 0.40`, `max_per_parent = 2`, and `MMR (lambda = 0.65)` selects `2` chunks from Rollover Policy (`800` tokens) and `2` chunks from Exception Request (`800` tokens), fitting all required facts in `1,600` tokens (`33.3%` fewer retrieval tokens) and dropping two-part question failures.

## Build it step by step

Run this pure-Python 3 script to implement `RetrievalSelector` with noise filtering (`min_score`), Jaccard-based MMR deduplication, per-parent caps (`max_per_parent`), budget-aware packing, and edge-case unit tests.

```python
from dataclasses import dataclass
import math
import re


@dataclass(frozen=True)
class Chunk:
    doc_id: str
    parent_id: str
    text: str
    tokens: int
    base_score: float


@dataclass
class SelectionReport:
    selected: list[tuple[Chunk, float]]
    filtered_noise: list[str]
    skipped_for_budget_or_cap: list[str]
    used_tokens: int
    budget_tokens: int

    @property
    def unique_parents(self) -> int:
        return len({c.parent_id for c, _ in self.selected})


def tokenize(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9_]+", text.lower()))


def jaccard_sim(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


class RetrievalSelector:
    """Filters low-signal noise, deduplicates with MMR, and packs under a token budget."""

    @staticmethod
    def select_mmr_under_budget(
        chunks: list[Chunk],
        budget_tokens: int,
        lambda_div: float = 0.65,
        min_score: float = 0.35,
        max_per_parent: int = 2,
    ) -> SelectionReport:
        filtered_noise = [c.doc_id for c in chunks if c.base_score < min_score]
        pool = [c for c in chunks if c.base_score >= min_score]
        token_sets = {c.doc_id: tokenize(c.text) for c in pool}

        selected: list[tuple[Chunk, float]] = []
        parent_counts: dict[str, int] = {}
        used_tokens = 0

        while pool:
            best_chunk = None
            best_mmr = -math.inf
            for cand in pool:
                if used_tokens + cand.tokens > budget_tokens:
                    continue
                if parent_counts.get(cand.parent_id, 0) >= max_per_parent:
                    continue
                max_sim = max(
                    (jaccard_sim(token_sets[cand.doc_id], token_sets[s.doc_id]) for s, _ in selected),
                    default=0.0,
                )
                mmr = lambda_div * cand.base_score - (1.0 - lambda_div) * max_sim
                if mmr > best_mmr:
                    best_mmr = mmr
                    best_chunk = cand
            if best_chunk is None:
                break
            selected.append((best_chunk, best_mmr))
            used_tokens += best_chunk.tokens
            parent_counts[best_chunk.parent_id] = parent_counts.get(best_chunk.parent_id, 0) + 1
            pool.remove(best_chunk)

        skipped = [c.doc_id for c in pool]
        return SelectionReport(selected, filtered_noise, skipped, used_tokens, budget_tokens)


def main() -> None:
    candidates = [
        Chunk("doc_a1", "runbook_502", "gateway 502 error caused by expired auth-svc tls certificate", 180, 0.92),
        Chunk("doc_a2", "runbook_502", "gateway 502 error happens when auth-svc tls certificate expires", 180, 0.90),
        Chunk("doc_b1", "runbook_db", "db-primary connection pool exhaustion triggers auth-svc 503", 190, 0.84),
        Chunk("doc_c1", "runbook_cert", "runbook rotate_cert command renews auth-svc tls certificate safely", 170, 0.78),
        Chunk("doc_d1", "office_faq", "weekly office lunch menu and cafeteria hours", 120, 0.12),
        Chunk("doc_e1", "huge_dump", "full cluster audit dump oversized chunk", 700, 0.88),
    ]

    rep = RetrievalSelector.select_mmr_under_budget(candidates, budget_tokens=560)
    print(f"Budget: {rep.budget_tokens} tok | Used: {rep.used_tokens} tok | Unique parents: {rep.unique_parents}")
    print(f"Filtered noise (<0.35): {rep.filtered_noise}")
    print(f"Skipped (budget/cap): {rep.skipped_for_budget_or_cap}")
    for c, mmr in rep.selected:
        print(f"  {c.doc_id} (parent={c.parent_id}): base={c.base_score:.2f}, mmr={mmr:.3f}, tok={c.tokens}")

    # Unit tests for edge cases
    # 1. All noise returns empty selection
    noise_only = RetrievalSelector.select_mmr_under_budget([candidates[4]], budget_tokens=500, min_score=0.35)
    assert len(noise_only.selected) == 0 and noise_only.filtered_noise == ["doc_d1"]

    # 2. lambda_div = 1.0 disables diversity penalty (picks doc_a2 before doc_b1)
    pure_rel = RetrievalSelector.select_mmr_under_budget(candidates[:4], budget_tokens=560, lambda_div=1.0)
    assert [c.doc_id for c, _ in pure_rel.selected] == ["doc_a1", "doc_a2", "doc_b1"]

    # 3. Oversized chunk doc_e1 (700 > 560) does not block smaller chunks
    assert "doc_e1" in rep.skipped_for_budget_or_cap and len(rep.selected) == 3

    # 4. max_per_parent=1 blocks doc_a2 even with lambda_div=1.0
    capped = RetrievalSelector.select_mmr_under_budget(candidates[:4], budget_tokens=560, lambda_div=1.0, max_per_parent=1)
    assert [c.doc_id for c, _ in capped.selected] == ["doc_a1", "doc_b1", "doc_c1"]
    print("All assertions passed.")


if __name__ == "__main__":
    main()
```

**Observed output:**

```text
Budget: 560 tok | Used: 540 tok | Unique parents: 3
Filtered noise (<0.35): ['doc_d1']
Skipped (budget/cap): ['doc_a2', 'doc_e1']
  doc_a1 (parent=runbook_502): base=0.92, mmr=0.598, tok=180
  doc_b1 (parent=runbook_db): base=0.84, mmr=0.505, tok=190
  doc_c1 (parent=runbook_cert): base=0.78, mmr=0.414, tok=170
All assertions passed.
```

### Extending this prototype to production

- **Walkthrough of `RetrievalSelector`**:
  - First, candidates with `base_score < min_score` are recorded in `filtered_noise` and excluded from the pool.
  - Each iteration computes `mmr = lambda_div * base_score - (1 - lambda_div) * max_sim` against already-selected chunks, skipping candidates that would exceed `budget_tokens` or `max_per_parent`.
  - Returning `SelectionReport` gives callers both the selected `(Chunk, mmr)` pairs and audit lists (`filtered_noise`, `skipped_for_budget_or_cap`) for debugging.
- **Use embedding cosine similarity in MMR**: When your vector store already returns chunk embeddings, swap `jaccard_sim` for cosine similarity between embeddings so paraphrased duplicates are caught even when they use different words.
- **Add parent-document expansion**: If two adjacent small chunks from `runbook_502` are both selected, merge them into one contiguous parent section to eliminate duplicated overlap headers and save tokens.
- **Order selected chunks for recency**: Place the highest-MMR chunk (`doc_a1`) right before the user query (or first in the retrieval block) rather than burying it in the middle of `5` chunks.

## Common mistakes and debugging

1. **Using fixed `top_k` without a token cap**:
   - *Symptom:* Retrieval occasionally spikes from `800` tokens to `6,500` tokens, pushing conversation history out of the window.
   - *Root cause:* Document chunk lengths vary widely (`100–1,200` tokens), so `top_k=5` has no predictable token bound.
   - *Fix:* Retrieve a larger candidate pool (e.g., `top_k=20`) and pack deterministically against `budget_tokens`.

2. **Omitting `min_score` filtering**:
   - *Symptom:* On off-topic or out-of-domain queries, the model fabricates answers loosely inspired by unrelated retrieved documents.
   - *Root cause:* Vector similarity always returns the nearest `k` neighbors even if their absolute similarity is `0.12`.
   - *Fix:* Enforce a calibrated `min_score` threshold so low-signal queries receive `0` chunks rather than distractors.

3. **Setting `lambda_div` too low (e.g., `0.1`)**:
   - *Symptom:* After picking the top chunk, MMR selects tangential documents just because they share zero vocabulary with the first chunk.
   - *Root cause:* `(1 - lambda_div) = 0.9` overwhelms `base_score`, rewarding uniqueness over relevance.
   - *Fix:* Keep `lambda_div` in `[0.55, 0.75]` for most RAG workloads and tune on your golden eval set.

4. **Running MMR on unnormalized similarity scores**:
   - *Symptom:* `min_score` or `lambda_div` behaves erratically across different embedding models or BM25 + dense hybrids.
   - *Root cause:* Raw dot products or BM25 scores are not bounded in `[0, 1]`.
   - *Fix:* Normalize `base_score` to `[0, 1]` (or use a calibrated cross-encoder probability) before combining with Jaccard/cosine similarity.

5. **Letting an oversized first chunk stall selection**:
   - *Symptom:* Retrieval returns `0` chunks even though `500` tokens of budget are available.
   - *Root cause:* Breaking out of the selection loop when the top candidate exceeds `budget_tokens` instead of skipping it and checking smaller candidates.
   - *Fix:* Use `continue` when `used_tokens + cand.tokens > budget_tokens`, and `break` only when no remaining candidate fits.

## Interview practice

1. **How does Maximal Marginal Relevance (MMR) improve RAG context quality under a tight token budget?**
   <details>
   <summary>Model Answer</summary>

   MMR scores each remaining candidate by `lambda * relevance - (1 - lambda) * max_similarity_to_selected`. By penalizing candidates that overlap heavily with already-chosen chunks, MMR avoids spending scarce tokens on near-duplicates and surfaces distinct supporting facts.
   </details>

2. **Why is a minimum relevance threshold (`min_score`) necessary even when you have leftover token budget?**
   <details>
   <summary>Model Answer</summary>

   Empty space in a context window is free in accuracy terms, whereas irrelevant chunks act as distractors that lower signal-to-noise ratio and increase both cost and hallucination risk.
   </details>

3. **When does `Jaccard` token similarity fall short for MMR, and what would you use instead?**
   <details>
   <summary>Model Answer</summary>

   Jaccard measures exact word overlap, so two chunks expressing the same fact with synonyms ("expired cert" vs. "invalid TLS key") will have low Jaccard similarity. In production, you can compute cosine similarity over the chunks' existing embedding vectors—which are already stored in the vector DB—at virtually zero extra cost.
   </details>

4. **Why combine MMR with `max_per_parent` when chunks come from long PDFs or runbooks?**
   <details>
   <summary>Model Answer</summary>

   Two adjacent sections of the same document might use different words (passing MMR) while still representing only one source perspective. `max_per_parent` caps how many chunks can come from a single document, forcing source diversity across multiple documents.
   </details>

5. **How does retrieval order affect the "lost in the middle" problem?**
   <details>
   <summary>Model Answer</summary>

   If you place `10` retrieved chunks in the middle of the prompt, chunks `4–7` sit in the attention trough. Keep the selected set small via MMR + budget caps, and place the highest-scoring chunk either first or immediately before the user query (recency) rather than burying it mid-list.
   </details>

6. **What is the trade-off between `top_k` vector search + MMR vs. adding a cross-encoder reranker?**
   <details>
   <summary>Model Answer</summary>

   Bi-encoder vector search + Jaccard/cosine MMR is very fast (`<5ms`), whereas a cross-encoder reranker jointly attends to `(query, chunk)` pairs for much higher precision at the cost of `30–100ms` latency. A common production pattern is `top_50` vector search → cross-encoder rerank to `top_15` → MMR + token-budget packing.
   </details>

7. **Why can Reciprocal Rank Fusion (RRF) + MMR outperform dense-only retrieval on SRE or codebases?**
   <details>
   <summary>Model Answer</summary>

   Dense embeddings often struggle with exact identifiers like `auth_svc_v2` or error code `0x80070005`, whereas lexical BM25 matches them exactly. Combining BM25 and dense search via RRF surfaces both exact-match and semantic candidates, and MMR then deduplicates overlapping chunks before packing into the token budget.
   </details>

### Production checklist for retrieval selection

- Normalize all similarity scores to `[0, 1]` before applying `min_score` and MMR.
- Size chunks in the `180–350` token sweet spot so multiple diverse facts fit comfortably inside `budget_tokens`.
- Retrieve `top_20`–`top_50` candidates from your hybrid index so MMR has enough diversity to choose from after filtering noise.
- Enforce `max_per_parent` alongside `budget_tokens` so one long document cannot monopolize the retrieval slot.
- Skip retrieval on trivial confirmation turns (*"yes, proceed"*) to avoid injecting distractors.
- Log `filtered_noise`, `skipped_for_budget_or_cap`, and `unique_parents` on every RAG call to spot chunking or threshold issues early.

### Edge cases in `RetrievalSelector`

- **All candidates below `min_score`**: Returns `selected = []` rather than injecting low-signal distractors into the prompt.
- **`lambda_div = 1.0`**: Disables the redundancy penalty completely, matching pure relevance ordering under `budget_tokens`.
- **Single oversized chunk**: `doc_e1` (`700 > 560`) is skipped with `continue`, allowing smaller relevant chunks (`170–190` tok) to fill the remaining budget.

> [!cheatsheet] Selecting & Ranking — Quick Reference
> - **Filter first:** Drop candidates with `score < min_score` (it is better to send 1 good chunk than 5 noisy ones).
> - **Deduplicate:** Use MMR (`lambda * rel - (1 - lambda) * max_sim`) or parent-document caps (`max_per_parent`).
> - **Budget-pack:** Stop adding chunks when no remaining candidate fits `budget_tokens`.

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Selecting & Ranking Quiz](/practice/quiz/genai-24-02-selecting-and-ranking-what-to-include/).

<details>
<summary><strong>1. What two terms does the MMR formula trade off?</strong></summary>

Relevance to the query (`base_score`) and redundancy/similarity (`max_sim`) against chunks already selected.
</details>

<details>
<summary><strong>2. Why did `doc_d1` (`base_score=0.12`) never enter the MMR loop in our script?</strong></summary>

Because it failed the `min_score = 0.35` threshold filter before selection began.
</details>

<details>
<summary><strong>3. What happens when `lambda_div = 1.0` in MMR?</strong></summary>

The diversity penalty term `(1 - lambda)` becomes `0`, reducing MMR to pure relevance ranking with no deduplication.
</details>

<details>
<summary><strong>4. Why should retrieval stop based on `budget_tokens` rather than a fixed `top_k`?</strong></summary>

Chunk lengths vary; a token budget guarantees retrieval never overflows its allocation or starves history and output reserve.
</details>

<details>
<summary><strong>5. True or False: Near-duplicate chunks from overlapping sliding-window splits improve accuracy because repeating a fact reinforces it.</strong></summary>

False. Near-duplicates waste tokens and crowd out distinct evidence that could answer other parts of the query.
</details>

<details>
<summary><strong>6. In the worked example, why was `doc_b1` (`0.84`) chosen before `doc_a2` (`0.90`)?</strong></summary>

Because `doc_a2` had high Jaccard overlap with already-selected `doc_a1`, reducing its MMR score below `doc_b1`.
</details>

## References

- [Carbonell & Goldstein (1998): The Use of MMR, Diversity-Based Reranking for Reordering Documents and Producing Summaries](https://dl.acm.org/doi/10.1145/290941.290947)
- [Anthropic Engineering: Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)

## Summary

Retrieval for context engineering is a constrained selection problem. Filtering below `min_score`, deduplicating with MMR and parent caps, and packing against a hard token budget ensures every retrieved token adds distinct, high-signal evidence.

---

Previous: [Context Budgets and Token Accounting](../01-context-budgets-and-token-accounting/README.md) · Next: [Compaction and Summarisation](../03-compaction-and-summarisation/README.md) · Track overview: [Track: Context Engineering](../README.md)
