# Mock Interview: A Design Round and a Coding Round

**Track 29: AI Engineer Interview Prep · Lesson 6 of 6** · **Estimated Time:** ~30 min reading · 40 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Simulate real interview constraints:** 45 minutes for the design prompt (5m clarify, 10m architecture, 20m deep dives, 10m failures/evals) and 35 minutes for the coding prompt (5m edge cases, 20m clean code, 10m tests & complexity).
> 2. **In the design round, lead with constraints and numbers.** A strong design for an enterprise policy assistant immediately pins down QPS, corpus size, ACLs, TTFT/p95 SLOs, and monthly token budget.
> 3. **In the coding round, handle messy LLM outputs defensively.** Building a streaming/truncated JSON-repair parser tests state machines, string/escape handling, and edge-case discipline without needing external libraries.
> 4. **Score yourself honestly on a 1–4 rubric immediately after.** Any dimension below `3.0` is your highest-priority drill before the real loop.
> 5. **Narrate trade-offs, not just answers.** Saying *"I chose RRF over weighted sum because BM25 scores are unbounded; the trade-off is..."* signals senior engineering judgment.

> [!key]
> Mock interviews expose pacing and communication gaps that passive reading never reveals—treat every mock as a timed dress rehearsal with a written scorecard.

<!-- play: genai-lc-repair -->

## What it will cover

- A timed design question
- A timed coding question
- Scoring yourself

---

## Why this matters

Knowledge alone does not pass an AI Engineer interview; **execution under a 45-minute clock** does. Candidates who know RAG, agents, and Python cold still fail when they spend 25 minutes over-explaining ingestion and run out of time before covering evaluation or failure modes, or when they code a parser without handling escaped quotes or nested brackets. This capstone walks you through a complete, timed Design Round and Coding Round, with reference solutions and an executable self-scoring harness.

---

## How it works

### 1. Timed Design Round (45 Minutes): Multi-Tenant Enterprise Policy Copilot

**Prompt:** *"Design an internal AI assistant that answers employee questions over 250,000 company policy, HR, and engineering documents (PDFs, Markdown, Confluence) with citations, strict role-based access control, and a 2.5s p95 TTFT SLO."*

```mermaid
flowchart LR
    U["Employee + SSO JWT"] --> GW["API Gateway: Rate Limit + PII Redact"]
    GW --> RET["Hybrid Retriever: Pre-ACL Filter + BM25 + Dense"]
    RET --> RRF["RRF + Cross-Encoder (Top-50 -> Top-5)"]
    RRF --> LLM["LLM Router (8B vs Frontier) + Citation Prompt"]
    LLM --> OUT["Output Gate: Citation Verify + Eval Log"]
    OUT --> U
```

**Time-boxed Pacing Plan:**
- **0:00–5:00 (Clarify):** 20,000 employees, ~40 peak RPS, 250k docs (~2.5M chunks), HR/Legal docs restricted by department/role, `TTFT <= 1.5s`, `p95 total <= 4.0s`, zero hallucinated policy numbers.
- **5:00–15:00 (Architecture):** Ingestion pipeline (layout-aware chunking + heading prefix + incremental tombstones) + Online path (SSO JWT -> Pre-retrieval ACL -> Hybrid BM25+Dense -> RRF -> Cross-Encoder -> Streaming LLM with `[doc_id]` citations).
- **15:00–35:00 (Deep Dives):**
  1. *Security:* Pre-retrieval ACL predicate (`allowed_groups IN user.groups`) so restricted HR memos never enter context.
  2. *Quality & Evals:* Offline golden set of 200 queries (`Recall@5 >= 0.90`, `Faithfulness >= 0.95`), plus online citation-click & fallback rate monitoring.
- **35:00–45:00 (Failures & Cost):** Circuit breaker to secondary provider, prompt caching on static policy instructions, and semantic/exact cache scoped by `acl_hash` for common company-wide FAQs.

### 2. Timed Coding Round (35 Minutes): Streaming LLM JSON-Repair Parser

**Prompt:** *"LLM streams often wrap JSON in Markdown code fences, include trailing commas, or truncate mid-stream due to `max_tokens`. Write a pure-Python function `repair_and_parse_json(raw: str)` that recovers valid JSON cleanly."*

```mermaid
flowchart LR
    RAW["Raw LLM Output"] --> FENCE["1. Strip Markdown Fences"]
    FENCE --> COMMA["2. Remove Trailing Commas"]
    COMMA --> SCAN["3. Scan String/Escape & Bracket Stack"]
    SCAN --> CLOSE["4. Close Unclosed Quote & Reversed Stack"]
    CLOSE --> PARSE["5. json.loads()"]
```

### Answer-Depth Rubric Matrix (Self-Scoring Guide)

| Mock Dimension | Weak (1) | Mid (2) | Senior (3) | Bar-Raiser (4) |
|---|---|---|---|---|
| **Design: Clarification** | Starts drawing boxes immediately | Asks 1–2 generic questions | Pins down QPS, corpus size, latency SLO, and ACL constraints in <5 min | Derives token/s and storage sizing from those numbers |
| **Design: Architecture & Boundaries** | Generic "Vector DB + GPT-4" | Includes hybrid search and citations | Pre-retrieval ACLs, two-stage reranking, streaming, circuit breaker | Explains HNSW pre-filter trade-offs, cache-key ACL scoping, and graceful degradation |
| **Design: Evals & Ops** | "We'll test manually" | Mentions LLM-as-judge | Separates retrieval (`Recall@k`) from generation (`Faithfulness`) + CI gate | Connects online failure sampling back to golden slices + unit economics |
| **Coding: Correctness & Edge Cases** | Handles only clean JSON | Strips fences, breaks on truncated strings/escapes | Tracks `in_string`, `escape`, and bracket stack cleanly; passes all tests | Clean $O(N)$ single-pass state machine with clear complexity and comprehensive unit assertions |

### Worked Quantitative Drill: Sizing the Enterprise Policy Copilot

- **Corpus & Index:** `250,000` docs $\times$ `10` chunks/doc = `2.5M` chunks. At `1,536` dims (`float32` = 6 KB/vec), raw vectors = `15 GB`; with HNSW graph overhead (~1.5x) + metadata = `~25 GB` RAM (fits on a single `32–64 GB` vector node).
- **Peak Traffic & Cost:** `40 RPS` peak, average `8 RPS` across 8 work hours/day ($\approx 230{,}000$ queries/day, `~5M` queries/month). With `4,000` input tokens (`2,000` cached prefix) and `300` output tokens on a mid-tier model (`$0.50/1M` in, `$0.05/1M` cached, `$1.50/1M` out):
  - Per query: $\frac{2000(0.50) + 2000(0.05) + 300(1.50)}{10^6} = \$0.00155$/query $\approx \$7,750$/month.

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical): The 20-Minute Design Tangent**
>
> **Assumptions:** A strong backend candidate is given the 45-minute Enterprise Policy Copilot design prompt.
>
> **Failure:** They spend 22 minutes debating PDF OCR libraries and Kafka partitioning for document ingestion, leaving only 6 minutes for retrieval quality, ACL security, evaluation, and failure modes. Their scorecard reads: `Clarification: 3`, `Architecture: 3`, `Evals & Safety: 1` -> `NO_HIRE`.
>
> **Root Cause:** Poor time-boxing. Ingestion is important, but in an AI Engineer interview, **retrieval ranking, security boundaries, evaluation, and inference economics** carry the majority of the rubric weight.
>
> **Remediation:** Set silent checkpoints at `0:05`, `0:15`, and `0:35`. Explicitly tell the interviewer: *"I'll sketch ingestion in 2 minutes so we have time to go deep on ACLs, hybrid retrieval, and our eval harness—let me know if you want to zoom in on ingestion instead."*

---

## Build it step by step

Let's implement the **Coding-Round JSON-Repair Parser** (handling code fences, trailing commas, escaped quotes, and truncated nested structures) alongside the **Mock Interview Self-Scorer**, and verify all assertions.

```python
import json
import re


def repair_and_parse_json(raw: str) -> dict | list:
    """Repair common LLM JSON output defects (fences, trailing commas, truncated brackets)."""
    text = raw.strip()
    fence_match = re.search(r"```(?:json)?\s*(.*?)```", text, flags=re.DOTALL | re.IGNORECASE)
    if fence_match:
        text = fence_match.group(1).strip()
    elif text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE).strip()

    # Remove trailing commas before } or ]
    text = re.sub(r",\s*([}\]])", r"\1", text)

    # Single-pass state machine to close unclosed strings and nested brackets
    in_string = False
    escape = False
    stack: list[str] = []
    for ch in text:
        if escape:
            escape = False
            continue
        if ch == "\\":
            escape = True
            continue
        if ch == '"':
            in_string = not in_string
            continue
        if not in_string:
            if ch == "{":
                stack.append("}")
            elif ch == "[":
                stack.append("]")
            elif ch in ("}", "]") and stack and stack[-1] == ch:
                stack.pop()

    if in_string:
        text += '"'
    if stack:
        text += "".join(reversed(stack))

    return json.loads(text)


def score_mock_interview(
    design_scores: dict[str, int],
    coding_scores: dict[str, int],
) -> dict[str, object]:
    """Score a 2-round mock interview (each dimension 1..4)."""
    d_avg = sum(design_scores.values()) / len(design_scores)
    c_avg = sum(coding_scores.values()) / len(coding_scores)
    overall = round(0.55 * d_avg + 0.45 * c_avg, 2)
    passed = d_avg >= 3.0 and c_avg >= 3.0 and overall >= 3.1
    return {
        "design_avg": round(d_avg, 2),
        "coding_avg": round(c_avg, 2),
        "overall": overall,
        "result": "PASS" if passed else "NEEDS_WORK",
    }


def run_tests() -> None:
    s1 = 'Here is the result:\n```json\n{"action": "refund", "amount": 50,}\n```'
    assert repair_and_parse_json(s1) == {"action": "refund", "amount": 50}

    s2 = '{"steps": ["retrieve", "rerank'
    assert repair_and_parse_json(s2) == {"steps": ["retrieve", "rerank"]}

    s3 = '```json\n{"tool": "search", "args": {"k": 5, "filters": ["billing"'
    assert repair_and_parse_json(s3) == {"tool": "search", "args": {"k": 5, "filters": ["billing"]}}

    mock_res = score_mock_interview(
        design_scores={"clarification": 3, "architecture": 4, "sizing": 3, "eval_safety": 3},
        coding_scores={"correctness": 4, "edge_cases": 3, "tests": 3, "clarity": 4},
    )
    assert mock_res["result"] == "PASS"

    print("Repaired s1:", repair_and_parse_json(s1))
    print("Repaired s2:", repair_and_parse_json(s2))
    print("Repaired s3:", repair_and_parse_json(s3))
    print("Mock score:", mock_res)
    print("All Lesson 05 assertions passed.")


if __name__ == "__main__":
    run_tests()
```

Observed output:

```text
Repaired s1: {'action': 'refund', 'amount': 50}
Repaired s2: {'steps': ['retrieve', 'rerank']}
Repaired s3: {'tool': 'search', 'args': {'k': 5, 'filters': ['billing']}}
Mock score: {'design_avg': 3.25, 'coding_avg': 3.5, 'overall': 3.36, 'result': 'PASS'}
All Lesson 05 assertions passed.
```

---

## Common mistakes and debugging

1. **Ignoring escaped quotes (`\"`) in a JSON parser:** Toggling `in_string` on every `"` without tracking `escape` breaks as soon as an LLM outputs `"msg": "say \"hi\""`.
2. **Leaving trailing commas unstripped inside nested objects:** In strict `json.loads()`, `{"a": [1, 2,],}` raises `JSONDecodeError`; stripping `,\s*([}\]])` handles both arrays and objects.
3. **Never checking your time during the design round:** Spending 25 minutes on ingestion leaves zero time for evals and safety—always keep a visible timer.
4. **Skipping unit tests at the end of the coding round:** Writing 3–4 crisp `assert` tests (happy path, truncated string, nested truncation, malformed input) is an easy +0.5 bump on the coding rubric.
5. **Grading yourself softly on mocks:** If you needed hints or forgot failure modes, score that dimension as `2` (`Mid`), not `3` (`Senior`), so your final prep targets real gaps.

---

## Interview practice

<details>
<summary><strong>1. In the Enterprise Policy Copilot design, why must semantic caching include an `acl_hash` in the cache key?</strong></summary>

If an executive asks *"What is the Q4 layoff policy?"* and receives a restricted HR document, caching that answer globally would leak restricted policy details to any employee who asks a similar question. Including the user's sorted `acl_hash` (or restricting semantic cache to public company-wide docs) prevents cross-group leakage.
</details>

<details>
<summary><strong>2. Follow-up: What happens if a document's permissions change in Confluence—how quickly must the RAG index reflect it?</strong></summary>

If permissions are stored inline on 10,000 chunks, updating them takes seconds via metadata batch update or an incremental CDC worker. For strict real-time enforcement, store only `doc_id` on chunks and resolve final ACLs against a low-latency permission service (or Redis cache with short TTL) before passing chunks to the LLM.
</details>

<details>
<summary><strong>3. In `repair_and_parse_json`, what is the time and space complexity, and what edge case could still fail?</strong></summary>

The scanner runs in $O(N)$ time and $O(N)$ space (for the bracket stack and output string). An edge case that still fails is truncation *mid-key* without a value (e.g., `{"a": 1, "b"` -> `{"a": 1, "b"}` is invalid JSON because `"b"` has no `: null`), or a trailing comma inside a string literal if regex runs before string-aware parsing.
</details>

<details>
<summary><strong>4. How do you explain why you chose a 2.5M-chunk single-node vs distributed vector store?</strong></summary>

At `2.5M` 1536-dim vectors (`~25 GB` total with HNSW), a single `64 GB` RAM node handles 40 RPS with `<15 ms` p95 search latency without distributed scatter-gather complexity. You only shard across nodes when memory exceeds single-node RAM or QPS saturates CPU cores.
</details>

<details>
<summary><strong>5. How do you handle "I don't know" cases in the Enterprise Policy Copilot?</strong></summary>

Set a minimum reranker relevance threshold and instruct the generator to refuse when no retrieved chunk passes the threshold, returning `"I couldn't find a verified policy document for this—please check with #ask-hr"` instead of guessing. Track this refusal rate in online telemetry.
</details>

<details>
<summary><strong>6. What is the single best way to recover if you blank on a formula mid-interview?</strong></summary>

Derive it from units! For example, KV-cache memory is `2 (K+V) * layers * kv_heads * head_dim * tokens * batch * bytes_per_number`. Checking units (`tensors * elements * bytes`) immediately catches missing factors.
</details>

<details>
<summary><strong>7. After finishing this mock, what should your final 48-hour prep plan look like?</strong></summary>

Review the dimensions where you scored `< 3`, re-implement the coding patterns from scratch once without looking, rehearse your 3 STAR stories out loud in under 2 minutes each, and rest well the night before.
</details>

---

> [!cheatsheet] Mock Interview Quick Reference
> ### 1. 45-Min Design Pacing
> - `0–5m`: Clarify QPS, corpus, SLOs, ACLs.
> - `5–15m`: End-to-end architecture.
> - `15–35m`: Deep dives (Retrieval/ACL + Evals/Cost).
> - `35–45m`: Failure modes, circuit breakers, trade-offs.
>
> ### 2. 35-Min Coding Pacing
> - `0–5m`: Clarify input/output & edge cases.
> - `5–25m`: Clean $O(N)$ implementation.
> - `25–35m`: Write `assert` tests + state time/space complexity.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Mock Interview Quiz](/practice/quiz/genai-29-05-mock-interview-a-design-round-and-a-coding-round/).

<details>
<summary><strong>1. In a 45-minute AI System Design round, how much time should you spend clarifying requirements?</strong></summary>

About 5 minutes—long enough to pin down QPS, corpus size, latency SLOs, and security/ACL constraints before drawing boxes.
</details>

<details>
<summary><strong>2. Why does `repair_and_parse_json` track both `in_string` and `escape` while scanning brackets?</strong></summary>

Brackets (`{`, `}`, `[`, `]`) inside string literals must be ignored, and escaped quotes (`\"`) must not prematurely close `in_string`.
</details>

<details>
<summary><strong>3. What happens if you close an unclosed bracket stack in FIFO order instead of LIFO (reversed) order?</strong></summary>

Nested structures like `{"a": [` would close as `{"a": []}`? No, FIFO would emit `}]` instead of `]}`, producing invalid JSON. Reversing the stack (`LIFO`) closes inner structures first.
</details>

<details>
<summary><strong>4. Why should a design candidate explicitly state time-boxing transitions out loud?</strong></summary>

It signals senior communication and ensures you reach high-weight rubric areas (evals, ACLs, failure modes) instead of getting stuck on ingestion details.
</details>

<details>
<summary><strong>5. True or False: In `score_mock_interview`, a candidate with 4.0 in Coding and 2.5 in Design passes the mock.</strong></summary>

False. Both `design_avg >= 3.0` and `coding_avg >= 3.0` are required to pass, reflecting real per-round hiring bars.
</details>

<details>
<summary><strong>6. What is the approximate RAM footprint of 2.5M 1536-dim float32 vectors with HNSW overhead?</strong></summary>

Raw vectors are $2.5\text{M} \times 1536 \times 4\text{ bytes} \approx 15.36\text{ GB}$; with ~1.5x HNSW graph and metadata overhead, roughly `23–25 GB` RAM.
</details>

---

## References

- [Anthropic — Building Effective Agents](https://www.anthropic.com/engineering/building-effective-agents) — practical design patterns and simplicity principles.
- [Python `json` Standard Library Documentation](https://docs.python.org/3/library/json.html) — RFC 8259 JSON parsing semantics.
- [Kwon et al. — PagedAttention / vLLM](https://arxiv.org/abs/2309.06180) — production serving architecture for SLO sizing.

---

## Summary

Passing an AI Engineer loop comes down to structured execution under time pressure: clarify constraints and size the system first in Design, write clean defensive code with explicit `assert` tests in Coding, and calibrate your weak spots with timed mocks before the real interview.

---

Previous: [Evaluation, Safety and Production Questions](../04-evaluation-safety-and-production-questions/README.md) · Track overview: [Track: AI Engineer Interview Prep](../README.md)
