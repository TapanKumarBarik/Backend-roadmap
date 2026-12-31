# How to Approach an AI Design Problem

**Track 28: AI System Design Case Studies · Lesson 1 of 6** · **Estimated Time:** ~30 min reading · 40 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Start with the product contract, not the model.** Before picking a foundation model or vector database, define functional requirements, latency SLAs, failure tolerance, and whether the feature is assistive (human-in-the-loop) or autonomous.
> 2. **Choose the simplest adaptation layer that works.** Default to prompt engineering to validate feasibility, add retrieval-augmented generation (RAG) when knowledge is private or changes daily, and reserve fine-tuning for stable style, schema, or latency compression with 1,000+ labeled examples.
> 3. **Size capacity, latency, and cost on the back of an envelope.** Convert DAU and requests/day into average and peak QPS, then compute monthly token spend with prompt caching and end-to-end p95 latency (`retrieval + TTFT + output_tokens * ms/token`).
> 4. **Every complete AI design covers seven core parts.** Requirements and non-goals, architecture and trust boundaries, model/retrieval strategy, guardrails and fallbacks, offline/online evaluation, cost/capacity model, and staged rollout.
> 5. **Design for graceful degradation.** LLMs are probabilistic: every critical path needs deterministic schema validation, confidence thresholds, and a cheap fallback (cached answer, deterministic rule, or human handoff).

> [!key]
> An AI system design succeeds or fails on its surrounding engineering—requirements, data freshness, trust boundaries, evaluation loops, and unit economics—not on which foundation model sits in the middle.

<!-- play: genai-agent-cost -->

---

## Why this matters

In traditional backend system design, you reason about deterministic state transitions: a cache hit returns the exact row, and a database constraint rejects invalid writes. When you add a language model to the critical path, outputs become probabilistic, latency scales with generated token count (`TTFT + N * ITL`), and unit cost scales with every prompt and context chunk.

Engineers who skip structured AI design make three predictable mistakes:
- **Premature fine-tuning:** Spending weeks curating training runs for a knowledge-lookup problem that changes every day, when RAG over a clean index solves it in hours.
- **Unbounded unit economics:** Shipping a 10k-token prompt to a frontier model for every trivial classification request, then discovering the feature costs more per user than the subscription tier.
- **No evaluation or fallback:** Deploying based on five cherry-picked demo prompts without an offline golden dataset, online guardrail metrics, or a deterministic fallback when the model hallucinates or times out.

This lesson establishes a repeatable framework for **requirements for an AI feature**, **choosing between prompting, retrieval, and fine-tuning**, and **the parts every design covers** before diving into four concrete case studies and the capstone design document.

---

## How it works

### 1. The 4-Step AI Design Framework

When given an open-ended AI design prompt (*"Design a support copilot"* or *"Design a code-review bot"*), walk through four structured stages in order:

```mermaid
flowchart LR
    R["1. Requirements & Non-Goals"] --> S["2. Strategy: Prompt vs RAG vs FT"]
    S --> A["3. Architecture, Guardrails & Fallbacks"]
    A --> E["4. Eval, Capacity/Cost & Rollout"]
```

1. **Requirements & Non-Goals:** Clarify user persona, scale (DAU, peak QPS), latency budget (streaming TTFT vs batch p95), accuracy/hallucination tolerance, privacy/compliance constraints, and explicit non-goals (e.g., *"no autonomous financial mutations above \$50"*).
2. **Adaptation Strategy:** Decide whether the gap between a base model and your task is **instructions** (prompting), **external/private knowledge** (RAG), or **specialized behavior/latency** (fine-tuning).
3. **Architecture & Trust Boundaries:** Map data ingestion, retrieval, prompt assembly, inference, output validation, tool gates, and human escalation.
4. **Evaluation, Economics & Rollout:** Define offline golden sets, online business metrics, token/GPU cost models, and shadow -> canary -> GA rollout gates.

### 2. Request-Time Execution & Fallback Flow

Even a simple AI feature needs explicit routing between fast deterministic paths, LLM inference, and safe fallbacks:

```mermaid
sequenceDiagram
    autonumber
    participant Client as Client App
    participant GW as API Gateway & Quota
    participant Cache as Semantic / Exact Cache
    participant Ret as Retriever (if RAG)
    participant LLM as Model Router & LLM
    participant Val as Schema & Policy Gate

    Client->>GW: Request + tenant auth
    GW->>Cache: Check exact/semantic cache
    alt Cache Hit
        Cache-->>Client: Return cached response (<20 ms)
    else Cache Miss
        GW->>Ret: Fetch authorized context (if needed)
        Ret-->>LLM: Context + fenced prompt
        LLM->>Val: Generated output / tool call
        alt Validation Pass
            Val-->>Client: Streamed verified response
        else Validation Fail or Timeout
            Val-->>Client: Deterministic fallback / human queue
        end
    end
```

### 3. Choosing Between Prompting, Retrieval (RAG), and Fine-Tuning

| Dimension | Prompt Engineering | Retrieval-Augmented Generation (RAG) | Fine-Tuning (SFT / LoRA / DPO) |
|---|---|---|---|
| **Primary strength** | Fast iteration on task framing, few-shot examples, and JSON formatting | Injects fresh, private, or citations-backed facts at query time | Internalizes domain tone, compact schemas, or distills a small fast model |
| **Knowledge freshness** | Static (frozen at model training cutoff) | Real-time to minutes (updates as index updates) | Static (requires retraining to update facts) |
| **Data requirement** | 0–10 curated few-shot examples | Document corpus + chunking + metadata ACLs | 1,000–50,000+ clean input/output pairs |
| **Latency overhead** | Baseline (`TTFT + decode`) | `+20–120 ms` (embedding + hybrid search + rerank) | Lowest if distilled to a smaller model (shorter prompts) |
| **Failure mode** | Prompt sensitivity, context-length bloat | Retrieval miss, stale chunks, indirect injection | Overfitting, catastrophic forgetting, training-serving skew |
| **When to choose first** | Always start here to establish a baseline | Whenever private or changing facts are required | Only after prompting/RAG hits a quality, latency, or cost ceiling |

### 4. The Seven Parts Every AI Design Covers

Every production AI design doc—and every senior system design interview answer—should explicitly address:

1. **Problem, Goals, and Non-Goals:** Measurable user/business outcome and explicit out-of-scope boundaries.
2. **Data Flow & Trust Boundaries:** Where untrusted user or document text enters, and where deterministic checks sit.
3. **Model & Context Strategy:** Model tiering (router -> small/fast vs frontier), prompt caching, and RAG vs fine-tuning rationale.
4. **Guardrails & Fallbacks:** Input validation, structured output schemas, tool authorization, and timeout/low-confidence fallbacks.
5. **Evaluation Plan:** Offline golden dataset + LLM-as-judge/deterministic checks, plus online acceptance/deflection/escalation metrics.
6. **Capacity, Latency & Cost Model:** QPS sizing, p95 latency budget, and monthly token/GPU unit economics.
7. **Rollout & Observability:** Shadow mode, canary percentage, automated rollback triggers, and trace/cost dashboards.

### 5. Back-of-the-Envelope Capacity, Latency, and Cost Math

Suppose you are designing an internal **Policy Copilot** for `10,000` daily active users (DAU), each averaging `4` queries/day:

- **Daily requests:** $10{,}000 \times 4 = 40{,}000\text{ req/day}$.
- **Average QPS:** $40{,}000 / 86{,}400 \approx 0.46\text{ QPS}$.
- **Peak QPS ($3\times$ burst):** $0.46296 \times 3 \approx 1.39\text{ QPS}$.
- **Monthly token volume (30 days, avg 1,800 input tokens, 220 output tokens):**
  - Monthly requests: $40{,}000 \times 30 = 1{,}200{,}000$.
  - Input tokens: $1.2\text{M} \times 1{,}800 = 2{,}160\text{M}$ tokens/month.
  - Output tokens: $1.2\text{M} \times 220 = 264\text{M}$ tokens/month.
- **Monthly LLM API cost** (assuming \$0.15 / 1M input, \$0.60 / 1M output, 35% prompt-cache hit rate at 50% input discount):
  - Uncached input (65%): $2{,}160 \times 0.65 \times \$0.15 = \$210.60$.
  - Cached input (35% at \$0.075/1M): $2{,}160 \times 0.35 \times \$0.075 = \$56.70$.
  - Output: $264 \times \$0.60 = \$158.40$.
  - **Total monthly inference cost:** $\$210.60 + \$56.70 + \$158.40 = \$425.70\text{/month}$ (about \$0.043/DAU/month).
- **End-to-end p95 latency:**
  - `retrieval (45 ms) + TTFT (220 ms) + 220 tokens * 12 ms/token (2,640 ms) = 2,905 ms` (~2.9 s total, with first tokens visible at ~265 ms).

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical): The Over-Engineered Classifier**
>
> **Assumptions:** A SaaS team wants to classify 100,000 incoming support emails per day into 12 billing/product categories with a 600 ms p95 latency SLA and \$250/month inference budget.
>
> **Failure:** Without doing back-of-the-envelope math, the team routes every email through a frontier reasoning model with a 2,000-token few-shot + RAG prompt. At \$2.50/1M input and \$10.00/1M output, monthly cost hits \$5,400/month—21x over budget—and p95 latency averages 3,200 ms, breaching the SLA.
>
> **Root Cause:** Treating a static, high-volume classification problem (5,000+ historical labeled tickets already available) as a frontier RAG task instead of fine-tuning a compact classifier or small model.
>
> **Remediation:** Distill/fine-tune a small model on 5,000 labeled tickets with a 400-token input and 25-token JSON output. Monthly cost drops to ~\$193.50/month and p95 latency drops to 520 ms.

---

## Build it step by step

Let's implement a pure-Python 3 standard-library **AI Feature Strategy Selector and Capacity/Cost/Latency Estimator** (`lesson00_ai_design_estimator.py`). It models a `FeatureSpec`, selects between Prompting, RAG, and Fine-Tuning, computes QPS, monthly token spend with prompt caching, and p95 latency, and verifies all invariants with unit tests.

```python
"""Lesson 00: AI Feature Strategy Selector and Capacity/Cost/Latency Estimator."""
from dataclasses import dataclass


@dataclass(frozen=True)
class FeatureSpec:
    name: str
    daily_active_users: int
    requests_per_user_per_day: float
    avg_input_tokens: int
    avg_output_tokens: int
    knowledge_changes_daily: bool
    needs_private_data: bool
    labeled_examples: int
    p95_latency_budget_ms: int


@dataclass(frozen=True)
class StrategyRecommendation:
    approach: str
    rationale: str


@dataclass(frozen=True)
class SystemBudget:
    daily_requests: int
    avg_qps: float
    peak_qps: float
    monthly_input_tokens_m: float
    monthly_output_tokens_m: float
    monthly_cost_usd: float
    estimated_p95_ms: int
    meets_latency_sla: bool


def select_approach(spec: FeatureSpec) -> StrategyRecommendation:
    if spec.knowledge_changes_daily or spec.needs_private_data:
        return StrategyRecommendation(
            approach="RAG + Structured Prompting",
            rationale="Dynamic or private knowledge requires retrieval at query time rather than baking facts into weights.",
        )
    if spec.labeled_examples >= 1000 and spec.p95_latency_budget_ms <= 600:
        return StrategyRecommendation(
            approach="Fine-Tuned Small Model",
            rationale="Stable task with >=1,000 labeled examples and tight latency SLA favors a fine-tuned compact model.",
        )
    return StrategyRecommendation(
        approach="Prompt Engineering",
        rationale="Static, general-domain task with low setup cost is best validated via prompting first.",
    )


def estimate_system_budget(
    spec: FeatureSpec,
    burst_factor: float = 3.0,
    cache_hit_rate: float = 0.35,
    input_cost_per_1m: float = 0.15,
    output_cost_per_1m: float = 0.60,
    cached_input_discount: float = 0.50,
    retrieval_ms: int = 45,
    ttft_ms: int = 220,
    ms_per_output_token: float = 12.0,
) -> SystemBudget:
    daily_requests = int(round(spec.daily_active_users * spec.requests_per_user_per_day))
    avg_qps = daily_requests / 86_400.0
    peak_qps = avg_qps * burst_factor

    monthly_requests = daily_requests * 30
    monthly_in_m = (monthly_requests * spec.avg_input_tokens) / 1_000_000.0
    monthly_out_m = (monthly_requests * spec.avg_output_tokens) / 1_000_000.0

    effective_in_cost = (
        monthly_in_m * (1.0 - cache_hit_rate) * input_cost_per_1m
        + monthly_in_m * cache_hit_rate * input_cost_per_1m * (1.0 - cached_input_discount)
    )
    total_cost = effective_in_cost + (monthly_out_m * output_cost_per_1m)

    uses_rag = spec.knowledge_changes_daily or spec.needs_private_data
    overhead_ms = retrieval_ms if uses_rag else 0
    estimated_p95_ms = int(round(overhead_ms + ttft_ms + spec.avg_output_tokens * ms_per_output_token))

    return SystemBudget(
        daily_requests=daily_requests,
        avg_qps=round(avg_qps, 2),
        peak_qps=round(peak_qps, 2),
        monthly_input_tokens_m=round(monthly_in_m, 2),
        monthly_output_tokens_m=round(monthly_out_m, 2),
        monthly_cost_usd=round(total_cost, 2),
        estimated_p95_ms=estimated_p95_ms,
        meets_latency_sla=estimated_p95_ms <= spec.p95_latency_budget_ms,
    )


def run_tests() -> None:
    rag_spec = FeatureSpec("Policy Copilot", 10_000, 4.0, 1800, 220, True, True, 200, 3500)
    assert select_approach(rag_spec).approach == "RAG + Structured Prompting"

    ft_spec = FeatureSpec("Ticket Tagger", 50_000, 2.0, 400, 25, False, False, 5000, 550)
    assert select_approach(ft_spec).approach == "Fine-Tuned Small Model"

    prompt_spec = FeatureSpec("Email Summarizer", 2_000, 1.5, 900, 120, False, False, 50, 3000)
    assert select_approach(prompt_spec).approach == "Prompt Engineering"

    b_nocache = estimate_system_budget(rag_spec, cache_hit_rate=0.0)
    b_cached = estimate_system_budget(rag_spec, cache_hit_rate=0.40)
    assert b_cached.monthly_cost_usd < b_nocache.monthly_cost_usd
    assert b_cached.peak_qps == 1.39
    assert b_cached.meets_latency_sla is True


if __name__ == "__main__":
    run_tests()
    specs = [
        FeatureSpec("Policy Copilot", 10_000, 4.0, 1800, 220, True, True, 200, 3500),
        FeatureSpec("Ticket Tagger", 50_000, 2.0, 400, 25, False, False, 5000, 550),
        FeatureSpec("Email Summarizer", 2_000, 1.5, 900, 120, False, False, 50, 3000),
    ]
    for s in specs:
        rec = select_approach(s)
        bud = estimate_system_budget(s)
        print(
            f"{s.name:17s} | {rec.approach:26s} | peak_qps={bud.peak_qps:5.2f} "
            f"| cost=${bud.monthly_cost_usd:7.2f}/mo | p95={bud.estimated_p95_ms}ms (sla_ok={bud.meets_latency_sla})"
        )
    print("All unit tests passed.")
```

Observed output:

```text
Policy Copilot    | RAG + Structured Prompting | peak_qps= 1.39 | cost=$ 425.70/mo | p95=2905ms (sla_ok=True)
Ticket Tagger     | Fine-Tuned Small Model     | peak_qps= 3.47 | cost=$ 193.50/mo | p95=520ms (sla_ok=True)
Email Summarizer  | Prompt Engineering         | peak_qps= 0.10 | cost=$  16.50/mo | p95=1660ms (sla_ok=True)
All unit tests passed.
```

---

## Common mistakes and debugging

- **Jumping straight to fine-tuning for factual updates:** Weights are a poor database; facts change faster than training cycles. *Fix:* Use RAG for changing or private knowledge, and reserve fine-tuning for format, style, or latency distillation.
- **Sizing capacity from average QPS instead of peak QPS:** A system with 0.46 avg QPS can easily see 1.4–2.5 QPS during morning spikes, causing rate-limit `429` errors. *Fix:* Apply a 3x–5x burst multiplier and configure fallback model endpoints.
- **Ignoring output-token latency:** Output tokens dominate p95 latency because decoding is autoregressive (e.g., 220 tokens at 12 ms/token = 2.64 s). *Fix:* Cap `max_tokens`, stream responses to optimize TTFT, and keep schemas concise.
- **Evaluating only on "happy-path" examples:** A 5-prompt demo hides hallucinations, empty retrievals, and adversarial inputs. *Fix:* Build an offline golden dataset that includes negative/unanswerable cases and schema edge cases.
- **Omitting explicit non-goals:** Without non-goals, scope creeps from "draft an answer" to "execute refunds autonomously," multiplying risk. *Fix:* Write non-goals in section 1 of every design doc.

---

## Interview practice

<details>
<summary><strong>1. How do you decide between prompting, RAG, and fine-tuning in the first 5 minutes of an AI design interview?</strong></summary>

Ask two questions: (1) *Does the model need private or frequently changing facts?* If yes, you need RAG. (2) *Do we have 1,000+ labeled examples and a strict latency/cost target that prompting cannot meet?* If yes, fine-tune a smaller model. Otherwise, start with structured prompting and few-shot examples to validate the product contract first.
</details>

<details>
<summary><strong>2. Why is Time-to-First-Token (TTFT) often more important than total generation time for user-facing chat?</strong></summary>

Users perceive latency from when they hit send until the first words appear. Streaming tokens with a ~250 ms TTFT feels responsive even if a 300-token answer takes 3.5 seconds to finish, whereas blocking until completion feels frozen.
</details>

<details>
<summary><strong>3. What belongs in the "Non-Goals" section of an AI design document, and why does it matter?</strong></summary>

Non-goals explicitly list capabilities the system will *not* support in v1—such as autonomous financial writes, multi-language support, or unverified medical/legal advice. They bound the blast radius, prevent scope creep, and keep evaluation criteria testable.
</details>

<details>
<summary><strong>4. How does prompt caching change your back-of-the-envelope cost model?</strong></summary>

In RAG and agentic apps, system instructions, tool schemas, and few-shot examples are identical across requests. Prompt caching discounts repeated prefix tokens (often by 50–90%), which can cut monthly input spend by 20–40% if you keep the static prefix deterministic at the start of the prompt.
</details>

<details>
<summary><strong>5. A stakeholder asks for "99.9% accuracy" from an LLM feature. How do you reframe that requirement?</strong></summary>

Probabilistic text generation cannot guarantee 99.9% semantic accuracy on open-ended inputs. Reframe it into measurable system guarantees: (a) 99.9% availability/schema validity via deterministic parsing and fallbacks, (b) high-confidence routing so uncertain cases escalate to humans or abstain, and (c) measurable offline precision/faithfulness targets (e.g., >=92% groundedness on the golden set).
</details>

<details>
<summary><strong>6. When should you use model tiering (routing) in an AI architecture?</strong></summary>

When request complexity is skewed—for example, 70% of queries are simple FAQ lookups or intent classifications that a fast, cheap model handles accurately, while 30% require complex multi-step reasoning. A lightweight classifier or confidence router cuts cost and p95 latency without sacrificing quality on hard queries.
</details>

---

> [!cheatsheet] AI System Design Approach — Quick Reference
> ### 1. Strategy Decision Rule
> - **Prompting:** General knowledge, fast iteration, <1,000 examples.
> - **RAG:** Private, tenant-scoped, or daily-changing facts + citations.
> - **Fine-Tuning:** Stable task, 1,000+ labeled pairs, strict latency/cost SLA.
>
> ### 2. Capacity & Latency Formulas
> - `avg_qps = (DAU * req_per_user) / 86_400` · `peak_qps = avg_qps * burst_factor`
> - `p95_latency = retrieval_ms + TTFT + (output_tokens * ms_per_token)`
>
> ### 3. The 7 Mandatory Design Doc Sections
> 1. Goals & Non-Goals · 2. Architecture & Trust Boundaries · 3. Model/RAG Strategy · 4. Guardrails & Fallbacks · 5. Eval Plan · 6. Cost & Capacity · 7. Rollout & Monitoring

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question How to Approach an AI Design Problem Quiz](/practice/quiz/genai-28-00-how-to-approach-an-ai-design-problem/).

<details>
<summary><strong>1. When is RAG strictly preferred over fine-tuning?</strong></summary>

When the system relies on private, tenant-scoped, or frequently changing facts that must be updated without retraining weights and backed by citations.
</details>

<details>
<summary><strong>2. What is the dominant contributor to total p95 latency in a non-streaming 300-token LLM response?</strong></summary>

Autoregressive output-token decoding (`output_tokens * ms_per_token`), which typically dwarfs retrieval and TTFT.
</details>

<details>
<summary><strong>3. Why should back-of-the-envelope QPS sizing include a burst factor (e.g., 3x)?</strong></summary>

Traffic is never uniform over 86,400 seconds; morning logins and batch triggers create spikes that will trigger rate limits if provisioned only for average QPS.
</details>

<details>
<summary><strong>4. True or False: Fine-tuning is the fastest way to teach a model today's updated company refund policy.</strong></summary>

False. Fine-tuning bakes static patterns into weights slowly and expensively; RAG updates knowledge in minutes by re-indexing the policy document.
</details>

<details>
<summary><strong>5. Why must static system instructions and tool definitions be placed at the very beginning of a prompt?</strong></summary>

To maximize prefix-cache hits (prompt caching), which reduces both input token cost and time-to-first-token.
</details>

<details>
<summary><strong>6. What makes an AI feature's fallback "graceful"?</strong></summary>

When the LLM times out, fails schema validation, or has low confidence, the system deterministically serves a safe alternative (cached answer, rule-based response, or human escalation) instead of crashing or hallucinating.
</details>

---

## References

- [Building Effective Agents (Anthropic)](https://www.anthropic.com/engineering/building-effective-agents) — practical patterns for workflows, routing, and starting simple before adding complexity.
- [Prompt Engineering & Model Selection Guide (OpenAI)](https://platform.openai.com/docs/guides/prompt-engineering) — baseline prompting, structured outputs, and when to reach for RAG or fine-tuning.
- [Google SRE Workbook: Implementing SLOs](https://sre.google/workbook/implementing-slos/) — framing latency, availability, and error budgets for production services.

---

## Summary

Approaching an AI design problem starts with clarifying requirements, non-goals, and risk tolerance before selecting a model. By choosing the simplest effective adaptation strategy (prompting, RAG, or fine-tuning), sizing QPS/latency/cost on the back of an envelope, and covering all seven design-doc pillars—architecture, guardrails, evaluation, economics, and rollout—you turn a fragile demo into a production-ready system.

---

Next: [Design a Customer-Support Assistant](../01-design-a-customer-support-assistant/README.md) · Track overview: [Track: AI System Design Case Studies and the Design Document](../README.md)
