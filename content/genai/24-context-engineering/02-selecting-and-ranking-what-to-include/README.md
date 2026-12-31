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

This lesson covers:
- **Retrieval as selection**: treating retrieved chunks as candidates competing for a finite token budget.
- **Ranking and filtering**: applying a minimum relevance floor (`min_score`) before packing.
- **Deduplicating overlapping material**: using Maximal Marginal Relevance (MMR) to pick diverse, non-redundant evidence.

## How it works

### Selection, filtering, and MMR deduplication pipeline

```mermaid
flowchart TD
    C["Candidate Chunks (e.g. top-20)"] --> F{"score >= min_score?"}
    F -- "No" --> Drop["Discard noise"]
    F -- "Yes" --> Loop["Compute MMR:\nlambda * relevance - (1 - lambda) * max_sim(selected)"]
    Loop --> Fit{"used + chunk.tokens\n<= budget?"}
    Fit -- "Yes" --> Add["Select chunk & update used"]
    Add --> Loop
    Fit -- "No" --> Done["Stop & return selected set"]
```

### Concrete worked example: `560`-token retrieval budget

Suppose our retrieval budget is `560` tokens and `min_score = 0.35`, with `lambda_div = 0.65`. Five candidates arrive:
1. `doc_a1` (`180` tok, `base=0.92`): *"gateway 502 error caused by expired auth-svc tls certificate"*
2. `doc_a2` (`180` tok, `base=0.90`): *"gateway 502 error happens when auth-svc tls certificate expires"* (near-duplicate of `doc_a1`!)
3. `doc_b1` (`190` tok, `base=0.84`): *"db-primary connection pool exhaustion triggers auth-svc 503"*
4. `doc_c1` (`170` tok, `base=0.78`): *"runbook rotate_cert command renews auth-svc tls certificate safely"*
5. `doc_d1` (`120` tok, `base=0.12`): *"weekly office lunch menu and cafeteria hours"*

**What naive top-3 does:** Picks `doc_a1`, `doc_a2`, and `doc_b1` (`550` tokens), wasting `180` tokens on `doc_a2` and missing the remediation command in `doc_c1`.

**What MMR + threshold does:**
- `doc_d1` (`0.12 < 0.35`) is filtered out immediately.
- Round 1: `doc_a1` wins (`mmr = 0.65 * 0.92 = 0.598`). Used: `180` tokens.
- Round 2: `doc_a2` has high Jaccard overlap with `doc_a1`, pulling its MMR down below `doc_b1` (`mmr = 0.505`). `doc_b1` wins! Used: `370` tokens.
- Round 3: `doc_c1` (`mmr = 0.414`, `170` tokens) fits (`370 + 170 = 540 <= 560`) and beats `doc_a2`.
- Result: `doc_a1 + doc_b1 + doc_c1` (`540 / 560` tokens)—three distinct facts instead of a duplicate.

## Build it step by step

Run this pure-Python 3 script to implement `select_mmr_under_budget` using Jaccard token-set similarity and verify how it skips the near-duplicate `doc_a2` and low-score `doc_d1`.

```python
from dataclasses import dataclass
import math
import re


@dataclass(frozen=True)
class Chunk:
    doc_id: str
    text: str
    tokens: int
    base_score: float


def tokenize(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9_]+", text.lower()))


def jaccard_sim(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def select_mmr_under_budget(
    chunks: list[Chunk],
    budget_tokens: int,
    lambda_div: float = 0.65,
    min_score: float = 0.35,
) -> list[tuple[Chunk, float]]:
    """Select chunks via Maximal Marginal Relevance under a hard token budget."""
    pool = [c for c in chunks if c.base_score >= min_score]
    token_sets = {c.doc_id: tokenize(c.text) for c in pool}
    selected: list[tuple[Chunk, float]] = []
    used_tokens = 0

    while pool:
        best_chunk = None
        best_mmr = -math.inf
        for cand in pool:
            if used_tokens + cand.tokens > budget_tokens:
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
        pool.remove(best_chunk)
    return selected


candidates = [
    Chunk("doc_a1", "gateway 502 error caused by expired auth-svc tls certificate", 180, 0.92),
    Chunk("doc_a2", "gateway 502 error happens when auth-svc tls certificate expires", 180, 0.90),  # near-duplicate
    Chunk("doc_b1", "db-primary connection pool exhaustion triggers auth-svc 503", 190, 0.84),
    Chunk("doc_c1", "runbook rotate_cert command renews auth-svc tls certificate safely", 170, 0.78),
    Chunk("doc_d1", "weekly office lunch menu and cafeteria hours", 120, 0.12),  # below min_score
]

picked = select_mmr_under_budget(candidates, budget_tokens=560)
print(f"Budget: 560 tokens | Candidates: {len(candidates)} | Selected: {len(picked)}")
total_tok = 0
for c, mmr in picked:
    total_tok += c.tokens
    print(f"  {c.doc_id}: base={c.base_score:.2f}, mmr={mmr:.3f}, tokens={c.tokens} | {c.text}")
print(f"Total used: {total_tok} / 560 tokens")
```

**Observed output:**

```text
Budget: 560 tokens | Candidates: 5 | Selected: 3
  doc_a1: base=0.92, mmr=0.598, tokens=180 | gateway 502 error caused by expired auth-svc tls certificate
  doc_b1: base=0.84, mmr=0.505, tokens=190 | db-primary connection pool exhaustion triggers auth-svc 503
  doc_c1: base=0.78, mmr=0.414, tokens=170 | runbook rotate_cert command renews auth-svc tls certificate safely
Total used: 540 / 560 tokens
```

## Common mistakes and debugging

- **Using fixed `top_k` without a token cap**: If document chunks vary from `100` to `1,200` tokens, `top_k=5` can swing from `500` to `6,000` tokens and blow up your context budget. Always pack against `budget_tokens`.
- **Omitting `min_score` filtering**: If a user asks an off-topic question, vector search still returns the "closest" `k` chunks. Without a threshold, irrelevant documents enter the prompt and cause grounded-sounding hallucinations.
- **Setting `lambda_div` too low (e.g., `0.1`)**: Over-penalizing similarity can cause MMR to pick tangential chunks just because they share zero words with `doc_a1`. Values between `0.5` and `0.75` usually balance relevance and diversity well.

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

> [!cheatsheet] Selecting & Ranking — Quick Reference
> - **Filter first:** Drop candidates with `score < min_score` (it is better to send 1 good chunk than 5 noisy ones).
> - **Deduplicate:** Use MMR (`lambda * rel - (1 - lambda) * max_sim`) or parent-document merging.
> - **Budget-pack:** Stop adding chunks when `used_tokens + chunk.tokens > retrieval_budget`.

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

- [Carbonell & Goldstein (1998): The Use of MMR, Diversity-Based Reranking for Reordering Documents and Producing Summaries](https://dl.acm.org/doi/10.1145/290941.291025)
- [Anthropic Engineering: Effective context engineering for AI agents](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)

## Summary

Retrieval for context engineering is a constrained selection problem. Filtering below `min_score`, deduplicating with MMR, and packing against a hard token budget ensures every retrieved token adds distinct, high-signal evidence.

---

Previous: [Context Budgets and Token Accounting](../01-context-budgets-and-token-accounting/README.md) · Next: [Compaction and Summarisation](../03-compaction-and-summarisation/README.md) · Track overview: [Track: Context Engineering](../README.md)
