# What AI Engineer Interviews Test

**Track 29: AI Engineer Interview Prep · Lesson 1 of 6** · **Estimated Time:** ~30 min reading · 40 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **AI engineer interviews test distributed systems plus probabilistic models, not just prompt cleverness.** Strong candidates connect model behavior (attention, KV cache, retrieval, tool loops) to hard engineering constraints (latency, cost, failure modes, and evaluation).
> 2. **Most loops evaluate four distinct signals:** Coding & data structures/API craft, LLM & Transformer fundamentals, AI System Design (RAG, agents, guardrails, evals), and Behavioral/Production execution.
> 3. **A single failing round blocks a hire even when your weighted average is high.** Interview debriefs use minimum bars per rubric; over-indexing on LeetCode while neglecting evaluation or KV-cache math still produces a `NO_HIRE`.
> 4. **Prepare in four concentric layers:** Foundations (transformer math & decoding) -> Core Patterns (RAG, structured outputs, tool calling) -> Production Ops (evals, latency, cost, safety) -> Timed Mock Rounds.
> 5. **The week before, shift from breadth to calibration.** Run two timed mocks, lock in your 3 production STAR stories with real metrics, and rehearse back-of-the-envelope sizing formulas.

> [!key]
> Interviewers hire AI engineers who treat an LLM as an unreliable, expensive, probabilistic component inside a deterministic, measurable software system.

<!-- play: genai-stack-load -->

## What it will cover

- The rounds and what each looks for
- How to prepare in layers
- A checklist for the week before

---

## Why this matters

Many strong backend engineers fail AI engineer interviews not because they cannot code, but because they prepare for the wrong rubric. They either spend 100% of their time grinding graph algorithms—only to freeze when asked to size a KV cache or debug a failing RAG pipeline—or they memorize buzzwords ("we'll use LangGraph and RAGAS") without being able to explain how hybrid retrieval scoring works or how to bound an agent loop.

Conversely, ML researchers sometimes fail production AI engineer loops because they treat an LLM call as the entire system rather than one stage in a service with SLAs, rate limits, schema validation, and regression gates. Understanding the exact shape of the four rounds lets you allocate study hours where they actually move the hiring bar.

---

## How it works

### 1. The Four Interview Rounds and Their Signals

A standard senior AI engineer loop splits into four 45-to-60-minute evaluations. Each round tests a different slice of the stack:

```mermaid
flowchart TB
    L["AI Engineer Interview Loop"] --> R1["Round 1: Coding & AI Primitives (45m)"]
    L --> R2["Round 2: LLM & Transformer Depth (45m)"]
    L --> R3["Round 3: AI System Design (60m)"]
    L --> R4["Round 4: Behavioral & Production Ops (45m)"]

    R1 --> S1["Clean Python, streaming parsers, rate limiters, tree/graph/search"]
    R2 --> S2["Attention scaling, KV cache, decoding, LoRA vs RAG, quantization"]
    R3 --> S3["Requirements, hybrid RAG, agent boundaries, evals, cost & latency"]
    R4 --> S4["Incident postmortems, metric-driven trade-offs, cross-team alignment"]
```

### 2. Preparing in Four Concentric Layers

Trying to learn everything at once causes shallow recall under pressure. Prepare in four sequential layers where each layer reinforces the next:

```mermaid
flowchart LR
    L1["Layer 1: Foundations (Week 1)"] -->|"Attention, KV cache, tokenization, decoding"| L2["Layer 2: Core Patterns (Week 2)"]
    L2 -->|"Chunking, hybrid BM25+dense, tool schemas, ReAct"| L3["Layer 3: Production Ops (Week 3)"]
    L3 -->|"Offline/online evals, circuit breakers, PII/injection"| L4["Layer 4: Timed Mocks (Week 4)"]
```

### Answer-Depth Rubric Matrix

Interviewers score every answer on a 1–4 scale (`Weak` to `Bar-Raiser`). Notice how the difference between `Mid` and `Senior` is almost always **quantification, failure modes, and deterministic boundaries**:

| Round Dimension | Weak (1) | Mid (2) | Senior (3) | Bar-Raiser (4) |
|---|---|---|---|---|
| **Coding & AI Primitives** | Brute-force code, misses edge cases, no tests | Working solution, handles happy path, minor bugs | Clean modular code, handles malformed inputs/timeouts, writes assertions | Idiomatic O(N) / bounded-memory solution, proactive edge cases, clear complexity proof |
| **LLM Fundamentals** | Confuses pretraining with RAG; guesses formulas | Explains attention and RAG conceptually | Derives KV-cache memory, explains GQA, temperature/top-p, LoRA vs prompting | Connects math to hardware (HBM bandwidth vs compute, batching, quantization trade-offs) |
| **AI System Design** | Draws "User -> Prompt -> LLM -> User" | Adds vector DB and basic prompt template | Specifies SLOs, hybrid retrieval + rerank, eval harness, cost/latency budget | Designs defense-in-depth trust boundaries, graceful degradation, and online-to-offline eval flywheels |
| **Behavioral & Ops** | Vague "we built a chatbot" stories | Describes features shipped without metrics | Owns a specific outage or latency/quality win with before/after numbers | Articulates second-order trade-offs, organizational alignment, and systemic prevention |

### Worked Quantitative Drill: Sizing Your Prep & Diagnosing Round Weights

Suppose a target company weights its 4-round loop as:
- Coding (`0.25`), LLM Fundamentals (`0.25`), AI System Design (`0.30`), Behavioral (`0.20`).
- Minimum passing bar per round: `3.0` (technical rounds) and `2.5` (behavioral), with an overall weighted threshold of `3.15`.

Consider a candidate who scores `4.0` in Coding, `3.33` in AI System Design, `3.5` in Behavioral, but `2.17` in LLM Fundamentals:
$$\text{Weighted Total} = 0.25(4.0) + 0.25(2.17) + 0.30(3.33) + 0.20(3.5) = 1.00 + 0.5425 + 0.999 + 0.70 = 3.2415$$

Even though `3.24 > 3.15`, the candidate receives `NO_HIRE` because `llm_fundamentals (2.17) < 3.0`. If you have **20 hours** left before the interview, allocating inversely to deficit `(4.0 - score)` gives:
- Deficits: Coding `0.25` (floored), LLM `1.83`, Design `0.67`, Behavioral `0.50` (sum = `3.25`).
- Hours: LLM gets `20 * (1.83 / 3.25) = 11.3h`, Design `4.1h`, Behavioral `3.1h`, Coding `1.5h`.

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical): The Over-Indexed LeetCode Candidate**
>
> **Assumptions:** A staff backend engineer with 8 years of Go/Python experience spends 6 weeks solving 180 graph and dynamic-programming problems for an AI Engineer loop, doing zero timed AI design or transformer-math drills.
>
> **Failure:** In Round 1 (Coding), they ace a streaming token-bucket problem (`4.0`). In Round 2 (LLM Fundamentals), they cannot explain why `sqrt(d_k)` scales dot-product attention, estimate KV-cache RAM for an 8B model at 32k context, or contrast DPO with SFT (`2.0`). In Round 3 (System Design), they propose putting 500k documents directly into a long-context prompt without analyzing TTFT or cost (`2.3`).
>
> **Root Cause:** Preparing for a generic SWE rubric instead of an AI Engineer rubric. High coding skill cannot compensate for failing the probabilistic-systems and inference-economics bars.
>
> **Remediation:** Audit your readiness against all four rubrics three weeks out. Shift 60% of remaining time to your lowest-scoring layer—specifically quantitative sizing, retrieval/agent failure modes, and timed 45-minute mock whiteboarding.

### 3. The Week-Before Checklist

1. **T-7 Days:** Run one full 45-minute System Design mock (out loud, with a timer) and one 45-minute Coding mock without autocomplete.
2. **T-5 Days:** Write out your 3 core production stories in STAR format (Situation, Task, Action, Result) with concrete numbers: p95 latency, cost/1k requests, eval score delta, or incident MTTR.
3. **T-3 Days:** Drill 5 back-of-the-envelope formulas from memory: KV-cache bytes, token/s memory bandwidth bound, RAG recall@k/MRR, monthly token cost, and agent max-cost bound.
4. **T-1 Day:** Light review of your cheat sheets only—no new topics. Verify mic, camera, scratchpad, and Python environment.

---

## Build it step by step

Let's build a pure-Python **Interview Readiness & Layered Prep Allocator** that models the four rounds, enforces per-round minimum bars, and allocates remaining study hours to your highest-leverage deficit.

```python
from dataclasses import dataclass, field


@dataclass(frozen=True)
class RoundRubric:
    name: str
    weight: float
    signals: tuple[str, ...]
    min_passing_score: float = 3.0


@dataclass
class CandidateAssessment:
    candidate_id: str
    scores: dict[str, dict[str, float]]
    prep_hours_by_layer: dict[str, float] = field(default_factory=dict)


INTERVIEW_ROUNDS: tuple[RoundRubric, ...] = (
    RoundRubric("coding", 0.25, ("problem_decomposition", "edge_cases_and_tests", "time_space_clarity"), 3.0),
    RoundRubric("llm_fundamentals", 0.25, ("attention_kv_cache", "decoding_and_post_training", "quantitative_intuition"), 3.0),
    RoundRubric("ai_system_design", 0.30, ("requirements_and_slos", "retrieval_and_agent_boundaries", "eval_cost_safety"), 3.0),
    RoundRubric("behavioral_execution", 0.20, ("production_ownership", "tradeoff_communication", "incident_postmortem"), 2.5),
)


def evaluate_candidate(
    assessment: CandidateAssessment,
    rubrics: tuple[RoundRubric, ...] = INTERVIEW_ROUNDS,
) -> dict[str, object]:
    round_averages: dict[str, float] = {}
    weighted_total = 0.0
    failed_rounds: list[str] = []

    for rubric in rubrics:
        signal_scores = assessment.scores.get(rubric.name, {})
        missing = [s for s in rubric.signals if s not in signal_scores]
        if missing:
            raise ValueError(f"Missing signals for {rubric.name}: {missing}")
        avg = sum(signal_scores[s] for s in rubric.signals) / len(rubric.signals)
        round_averages[rubric.name] = round(avg, 2)
        weighted_total += avg * rubric.weight
        if avg < rubric.min_passing_score:
            failed_rounds.append(rubric.name)

    weakest_round = min(round_averages, key=round_averages.__getitem__)
    decision = "HIRE" if not failed_rounds and weighted_total >= 3.15 else "NO_HIRE"
    return {
        "candidate_id": assessment.candidate_id,
        "round_averages": round_averages,
        "weighted_total": round(weighted_total, 3),
        "failed_rounds": failed_rounds,
        "weakest_round": weakest_round,
        "decision": decision,
    }


def allocate_layered_prep(
    total_hours: float,
    round_averages: dict[str, float],
) -> dict[str, float]:
    """Allocate remaining study hours inversely proportional to current round scores."""
    deficits = {r: max(0.25, 4.0 - score) for r, score in round_averages.items()}
    total_deficit = sum(deficits.values())
    return {
        r: round(total_hours * (d / total_deficit), 1)
        for r, d in deficits.items()
    }


def run_tests() -> None:
    strong = CandidateAssessment("cand_senior_01", {
        "coding": {"problem_decomposition": 3.5, "edge_cases_and_tests": 3.5, "time_space_clarity": 3.0},
        "llm_fundamentals": {"attention_kv_cache": 3.5, "decoding_and_post_training": 3.0, "quantitative_intuition": 3.5},
        "ai_system_design": {"requirements_and_slos": 3.5, "retrieval_and_agent_boundaries": 4.0, "eval_cost_safety": 3.5},
        "behavioral_execution": {"production_ownership": 3.5, "tradeoff_communication": 3.0, "incident_postmortem": 3.5},
    })
    res_strong = evaluate_candidate(strong)
    assert res_strong["decision"] == "HIRE"
    assert res_strong["failed_rounds"] == []

    imbalanced = CandidateAssessment("cand_imbalanced_02", {
        "coding": {"problem_decomposition": 4.0, "edge_cases_and_tests": 4.0, "time_space_clarity": 4.0},
        "llm_fundamentals": {"attention_kv_cache": 2.0, "decoding_and_post_training": 2.5, "quantitative_intuition": 2.0},
        "ai_system_design": {"requirements_and_slos": 3.5, "retrieval_and_agent_boundaries": 3.5, "eval_cost_safety": 3.0},
        "behavioral_execution": {"production_ownership": 3.5, "tradeoff_communication": 3.5, "incident_postmortem": 3.5},
    })
    res_imb = evaluate_candidate(imbalanced)
    assert res_imb["decision"] == "NO_HIRE"
    assert res_imb["failed_rounds"] == ["llm_fundamentals"]

    plan = allocate_layered_prep(20.0, res_imb["round_averages"])
    assert abs(sum(plan.values()) - 20.0) <= 0.2
    assert plan["llm_fundamentals"] > plan["coding"]

    print("Strong candidate:", res_strong)
    print("Imbalanced candidate:", res_imb)
    print("20h prep allocation:", plan)
    print("All Lesson 00 assertions passed.")


if __name__ == "__main__":
    run_tests()
```

Observed output:

```text
Strong candidate: {'candidate_id': 'cand_senior_01', 'round_averages': {'coding': 3.33, 'llm_fundamentals': 3.33, 'ai_system_design': 3.67, 'behavioral_execution': 3.33}, 'weighted_total': 3.433, 'failed_rounds': [], 'weakest_round': 'coding', 'decision': 'HIRE'}
Imbalanced candidate: {'candidate_id': 'cand_imbalanced_02', 'round_averages': {'coding': 4.0, 'llm_fundamentals': 2.17, 'ai_system_design': 3.33, 'behavioral_execution': 3.5}, 'weighted_total': 3.242, 'failed_rounds': ['llm_fundamentals'], 'weakest_round': 'llm_fundamentals', 'decision': 'NO_HIRE'}
20h prep allocation: {'coding': 1.5, 'llm_fundamentals': 11.3, 'ai_system_design': 4.1, 'behavioral_execution': 3.1}
All Lesson 00 assertions passed.
```

---

## Common mistakes and debugging

1. **Treating AI coding rounds as pure LeetCode:** Many AI engineer coding rounds ask you to implement a streaming SSE/JSON parser, a token-bucket rate limiter, cosine similarity/BM25, or a bounded retry loop rather than a segment tree.
2. **Skipping clarification in System Design:** Jumping straight into "we'll use Pinecone and GPT-4" without asking about QPS, p95 latency, corpus size, freshness SLA, or data-privacy constraints immediately caps you at `Mid (2)`.
3. **Giving framework names instead of mechanisms:** Saying "we'll use LangChain/RAGAS" is a red flag if you cannot explain what happens inside (e.g., how RRF merges rankings, or how faithfulness is scored against retrieved context).
4. **Ignoring unit economics:** Proposing a 3-pass agentic reflection loop with a frontier model on every query without calculating tokens-per-request and monthly spend signals lack of production maturity.
5. **Unstructured behavioral stories:** Spending 8 minutes on background context and 30 seconds on what *you* built and what metric moved.

---

## Interview practice

<details>
<summary><strong>1. How does an AI Engineer interview differ from a traditional ML Engineer or Backend SWE interview?</strong></summary>

Backend SWE interviews focus on deterministic storage, concurrency, and APIs; research ML interviews focus on model training, loss functions, and math derivations. AI Engineer interviews sit at the intersection: you must understand LLM internals (attention, KV cache, decoding, fine-tuning trade-offs) well enough to reason about latency, cost, and failure modes, while building reliable distributed systems (RAG, tool execution, eval pipelines, guardrails) around them.
</details>

<details>
<summary><strong>2. In a 45-minute AI System Design round, how should you budget your time?</strong></summary>

- **0–5 min:** Clarify functional requirements, scale (QPS, corpus size), latency SLO (TTFT, end-to-end p95), and compliance/privacy constraints.
- **5–15 min:** High-level architecture (ingestion, retrieval/orchestration, inference, guardrails, observability).
- **15–30 min:** Deep dive on the two hardest bottlenecks (usually retrieval quality + evals, or agent reliability + cost).
- **30–40 min:** Failure modes, fallbacks, security boundaries, and online monitoring.
- **40–45 min:** Trade-offs and what you would change at 10x scale.
</details>

<details>
<summary><strong>3. What makes a "Bar-Raiser" answer when an interviewer asks "How do you know your AI feature works?"</strong></summary>

A weak answer says "we tested some prompts." A bar-raiser answer separates **offline regression evals** (golden dataset of 100+ queries with deterministic checks + calibrated LLM-as-judge run in CI before deploy) from **online production monitoring** (user thumbs/edits, citation click-through, latency/cost per task, and sampling production failures back into the golden set).
</details>

<details>
<summary><strong>4. Why do companies enforce per-round minimum bars instead of just averaging scores?</strong></summary>

Production AI systems fail at their weakest link. An engineer who writes fast Python (`4.0`) but cannot design a retrieval evaluation or bound an agent (`2.0`) will ship brittle, unmeasurable features. Minimum bars ensure baseline competence across all four pillars.
</details>

<details>
<summary><strong>5. How should you answer "Tell me about a time an LLM feature failed in production"?</strong></summary>

Use a crisp postmortem structure: (1) **Symptom & Impact** (what users saw and the metric affected), (2) **Root Cause** (e.g., silent chunking regression, missing tool timeout, or prompt drift), (3) **Immediate Mitigation** (rollback, circuit breaker, fallback model), and (4) **Systemic Fix** (regression eval gate or schema check added to CI so it cannot recur).
</details>

<details>
<summary><strong>6. What coding patterns appear most often in AI Engineer coding rounds?</strong></summary>

Expect practical data-processing and systems-adjacent Python: incremental/streaming JSON or SSE parsing, token-bucket or sliding-window rate limiters, inverted index / BM25 / cosine top-k retrieval, bounded BFS/ReAct state machines with cycle detection, and async fan-out/fan-in with timeouts and retries.
</details>

<details>
<summary><strong>7. How do you handle an interview question about a topic you haven't used in production?</strong></summary>

State clearly what you know from first principles, anchor it to an analogous system you *have* built, and reason explicitly about the trade-offs. Interviewers penalize bluffing far more than saying "I haven't operated X in production, but based on its architecture, the primary bottleneck would be Y."
</details>

---

> [!cheatsheet] AI Engineer Interview Prep — Quick Reference
> ### 1. The Four Rounds
> - **Coding:** Clean Python, edge cases, complexity, streaming/rate-limit/retrieval primitives.
> - **LLM Fundamentals:** Attention scaling, KV cache math, GQA, decoding, SFT/DPO/LoRA.
> - **AI System Design:** SLOs -> Architecture -> Deep Dives (RAG/Agents/Evals) -> Failure Modes.
> - **Behavioral:** 3 STAR stories with hard numbers (latency, cost, accuracy, MTTR).
>
> ### 2. Layered Prep Order
> - **Layer 1:** Transformer & inference math.
> - **Layer 2:** RAG (BM25 + dense + rerank) & structured tool calling.
> - **Layer 3:** Evals, guardrails, observability, cost/latency optimization.
> - **Layer 4:** Timed mocks + week-before calibration.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question What AI Engineer Interviews Test Quiz](/practice/quiz/genai-29-00-what-ai-engineer-interviews-test/).

<details>
<summary><strong>1. Why can a candidate with a 4.0 in Coding still receive a NO_HIRE?</strong></summary>

Most interview loops enforce a minimum passing bar per round; failing LLM Fundamentals or AI System Design blocks a hire regardless of a high weighted average.
</details>

<details>
<summary><strong>2. What are the first 5 minutes of an AI System Design round for?</strong></summary>

Clarifying functional scope, scale (QPS, corpus size), latency/cost SLOs, and privacy/compliance constraints before drawing boxes.
</details>

<details>
<summary><strong>3. What distinguishes a Senior (3) answer from a Mid (2) answer in AI interviews?</strong></summary>

Quantification (real numbers/sizing), explicit failure modes, and deterministic engineering boundaries around probabilistic model calls.
</details>

<details>
<summary><strong>4. In the 4-layer prep model, why do Timed Mocks come last (Layer 4)?</strong></summary>

Mocks calibrate pacing and communication under pressure; running them before you have the underlying mental models in Layers 1–3 wastes practice prompts.
</details>

<details>
<summary><strong>5. True or False: Naming a popular orchestration framework (like LangGraph) is enough to satisfy the System Design rubric.</strong></summary>

False. Interviewers test whether you understand the underlying mechanisms (state bounds, retries, schema validation, and evals), not library names.
</details>

<details>
<summary><strong>6. What should you focus on during the final 24 hours before an interview?</strong></summary>

Light review of cheat sheets, formulas, and STAR metrics, plus verifying your technical setup—avoid cramming new topics.
</details>

---

## References

- [Anthropic — Building Effective Agents](https://www.anthropic.com/engineering/building-effective-agents) — practical patterns for workflows, tool use, and bounded agents.
- [OpenAI — A Practical Guide to Building Agents](https://cdn.openai.com/business-guides-and-resources/a-practical-guide-to-building-agents.pdf) — orchestration, guardrails, and production readiness.
- [Chip Huyen — Designing Machine Learning Systems](https://www.oreilly.com/library/view/designing-machine-learning/9781098107956/) — end-to-end production ML and evaluation principles.

---

## Summary

AI engineer interviews test your ability to wrap probabilistic models in reliable, measurable software systems. By preparing in four layers—fundamentals, core patterns, production ops, and timed mocks—and calibrating against per-round rubrics, you eliminate blind spots before interview day.

---

Next: [Language Model and Transformer Questions](../01-language-model-and-transformer-questions/README.md) · Track overview: [Track: AI Engineer Interview Prep](../README.md)
