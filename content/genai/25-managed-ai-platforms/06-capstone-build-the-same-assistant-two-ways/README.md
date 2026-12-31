# Capstone: Build the Same Assistant Two Ways

**Track 25: Managed AI Platforms · Lesson 7 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> **In 60 seconds:** The best way to internalize the managed-vs-self-hosted trade-off is to build the **exact same Support Triage Assistant** behind a shared evaluation harness two ways: once using a managed platform stack (hosted frontier model + managed Knowledge Base + platform guardrails) and once using a self-hosted stack (local quantized model + in-process BM25/vector retrieval + custom Python guardrails), then compare accuracy, PII safety, p95 latency, monthly cost across volume tiers, and lines of ops/glue code.

> [!key]
> **Key takeaway:** Keeping a clean interface boundary between your assistant's evaluation contract and its underlying serving/retrieval implementation lets you compare Managed vs. Self-Hosted empirically—and migrate between them without rewriting business logic.

<!-- play: genai-api-route -->

## Why this matters

Architectural debates stay abstract until you implement both sides on the same workload and measure them with the same test suite. Teams often argue from intuition—"managed is always expensive" or "self-hosted is always faster"—without measuring how **retrieval quality**, **guardrail enforcement**, **p95 latency**, **engineering LOC**, and **monthly cost** actually behave at 50k, 200k, and 5M requests/month.

In this capstone you tie together every concept from Track 25: unified model gateways (Lessons 00–01), managed vs. code-first orchestration (Lessons 02–03), portable prompt/eval contracts (Lesson 04), and utilization-adjusted TCO modeling (Lesson 05). By placing both implementations behind a single `TicketResponse` contract and a shared `EvalHarness`, you turn an emotional architecture debate into a reproducible CI benchmark.

## How it works

### One version on a managed platform

In the **Managed** version (e.g., AWS Bedrock, Google Vertex AI, or Azure AI Foundry):
- **Retrieval:** Documents live in S3/GCS and are indexed by a managed Knowledge Base (`Bedrock Knowledge Bases` / `Vertex AI Search`), handling chunking, embeddings, and incremental sync automatically.
- **Inference:** A single `Converse` or `generateContent` call generates the grounded reply with explicit policy citations.
- **Safety:** Platform Guardrails (`Bedrock Guardrails` / `Azure Content Safety`) filter PII and policy violations inline before returning text to the caller.
- **Glue code:** Minimal (~65 LOC of SDK calls, retries, and response normalization).

### One version you host

In the **Self-Hosted** version (e.g., vLLM + Python):
- **Retrieval:** An in-process or self-managed BM25 / vector index (`FAISS` / `Qdrant`) runs inside your VPC, requiring you to own tokenization, stop-word/plural normalization, and index refresh pipelines.
- **Inference:** A quantized 8B model served by `vLLM` on your own GPU nodes inside your VPC.
- **Safety:** Custom regex + classifier guardrails (`Presidio` / `Llama Guard`) written, tested, and maintained in Python.
- **Glue & ops code:** Significantly larger (~420 LOC for index lifecycle, health probes, batching, and guardrail rules, plus Kubernetes GPU manifests and on-call runbooks).

```mermaid
flowchart LR
    Tickets["8-Ticket Eval Suite<br/>(Core + PII + Out-of-Scope)"] --> Interface["Shared Assistant Contract<br/>(handle -> TicketResponse)"]
    Interface --> Managed["Version A: Managed<br/>(Hosted Model + Managed KB + Guardrails)"]
    Interface --> Self["Version B: Self-Hosted<br/>(vLLM 8B + BM25 Index + Python Guardrails)"]
    Managed --> Report["Side-by-Side Benchmark<br/>(Acc, PII, p95, Cost@50k/200k/5M, LOC)"]
    Self --> Report
```

### Vendor-Neutral Interface & Zero-Rewrite Migration Path

The secret to migrating safely from Managed (day 1) to Self-Hosted or Hybrid (day 365) is isolating vendor SDKs behind a thin **Adapter / Port** boundary:

```mermaid
flowchart TD
    App["Product API / UI"] --> Contract["AssistantBackend Protocol<br/>(handle(query) -> TicketResponse)"]
    Contract --> Flag{"Config / Traffic Split"}
    Flag -->|"95% Prod"| M["ManagedAssistant<br/>(Bedrock / Vertex)"]
    Flag -->|"5% Shadow Eval"| S["SelfHostedAssistant<br/>(vLLM + BM25)"]
    M --> Gate["CI & Shadow Eval Harness<br/>(Acc, PII, p95, Citation Check)"]
    S --> Gate
```

When both backends return the exact same `TicketResponse(reply, citation, pii_redacted)` object, your product code never knows—or cares—whether the answer came from `Bedrock` or `vLLM`. You can shadow-test 5% of live traffic against a candidate self-hosted stack, verify 100% parity on your eval suite, and flip the config flag with zero application rewrites.

### Structured Platform Matrix: Managed vs. Hybrid vs. Self-Hosted Capstone Stacks

| Dimension | Managed Stack (Bedrock / Vertex / Foundry) | Hybrid Stack (Self-Hosted Retrieval/8B + Managed Frontier) | Self-Hosted Stack (vLLM + BM25/Qdrant) |
| :--- | :--- | :--- | :--- |
| **IAM & Auth** | Cloud IAM (STS, ADC, Entra ID) | Cloud IAM + internal mTLS/JWT | Internal mTLS / OAuth2 API gateway |
| **VPC & Private Network** | PrivateLink / PSC / Private Endpoint | VPC for local index + PrivateLink for frontier | 100% inside private VPC / air-gapped enclave |
| **Pricing & PTU** | PAYG per-token (`$0` idle); PTU for steady scale | Small fixed GPU floor + PAYG frontier burst | Fixed 24/7 HA GPU cluster + MLOps FTE |
| **Guardrails** | Native Bedrock Guardrails / Content Safety | Local regex/classifier + native guardrails | Self-maintained regex + Llama Guard / Presidio |
| **Retrieval Lifecycle** | Managed S3/GCS sync + chunking + embeddings | Self-managed vector/BM25 index | Self-managed ingestion, chunking, stemming, sync |
| **p95 Latency (Capstone)** | ~780 ms (network hop + frontier decode) | ~420 ms blended | ~340 ms (local quantized 8B + in-process index) |
| **Glue / Ops Effort** | ~65 LOC (minimal) | ~220 LOC (moderate) | ~420 LOC + K8s GPU ops (high) |

### Compare quality, cost and effort

Running the exact same 8-ticket benchmark across three monthly volume tiers reveals the crossover clearly:
- **Quality & Safety:** Both implementations hit **100%** policy-retrieval accuracy, redact the embedded SSN (`123-45-6789`), and refuse to hallucinate a policy ID on out-of-scope questions (`citation="NONE"`).
- **Latency:** **Self-Hosted** achieves lower p95 latency (**340 ms** vs. **780 ms**) because the smaller 8B model and in-process BM25 index avoid external network hops.
- **Cost Crossover:**
  - At **50,000 tickets/month**, Managed costs **\$355.00/mo** vs. **\$6,850.00/mo** Self-Hosted (19× cheaper).
  - At **200,000 tickets/month**, Managed still wins decisively (**\$1,420.00/mo** vs. **\$6,850.00/mo**, nearly 5× cheaper) with ~6.5× less glue code (**65 LOC** vs. **420 LOC**).
  - At **5,000,000 tickets/month**, Managed PAYG balloons to **\$35,500.00/mo** while Self-Hosted scales to 4 GPUs at **\$11,960.00/mo**—flipping the unit economics by nearly 3×.

### Shadow Testing & Canary Cutover Protocol

When your monthly volume crosses the break-even point (~1.5M–3M tickets/month) and you prepare to migrate from `ManagedAssistant` to `SelfHostedAssistant`, follow a four-step cutover rather than a big-bang switch:
1. **Offline Parity Gate:** Run your full 200+ ticket golden evaluation suite against `SelfHostedAssistant` in CI and require `>= 99%` accuracy parity, `100%` PII redaction parity, and `0` hallucinated policy citations.
2. **Dark-Launch Shadow Mirroring (5% traffic):** Mirror 5% of live production queries asynchronously to `SelfHostedAssistant` (discarding its output from user view) for 7 days to measure real-world p95/p99 latency under peak traffic and catch tokenization/pluralization edge cases.
3. **Canary Rollout (10% -> 50% -> 100%):** Shift live user traffic gradually while keeping `ManagedAssistant` warm as an instant fallback if self-hosted p99 latency or error rates breach your SLA.
4. **Hybrid Fallback Retention:** Even after cutting over 100% of standard tickets to `SelfHostedAssistant`, keep `ManagedAssistant` wired behind a circuit breaker so sudden 5× marketing-campaign bursts spill over seamlessly instead of queuing on GPUs.

### End-to-End Request Lifecycle Comparison

Tracing a single ticket (`"My SSN is 123-45-6789, please check my refund"`) highlights exactly where code and infrastructure differ between the two stacks:
1. **Input Guardrail:** `ManagedAssistant` delegates PII detection to Bedrock Guardrails / Content Safety (plus local pre-scrubbing); `SelfHostedAssistant` executes your Python `redact_pii` regex + Presidio/classifier pipeline inside your API pod.
2. **Retrieval:** `ManagedAssistant` queries Bedrock Knowledge Bases / Vertex Search over PrivateLink; `SelfHostedAssistant` tokenizes, strips stop-words, normalizes plurals, and scores against your local BM25/vector index.
3. **Inference:** `ManagedAssistant` calls `Converse` / `generateContent` (780 ms p95); `SelfHostedAssistant` calls your VPC-internal vLLM 8B endpoint (340 ms p95).
4. **Output Contract:** Both return the identical `TicketResponse(reply, citation="POL-01", pii_redacted=True)` object, keeping downstream logging, UI rendering, and CI assertions 100% uniform.

### Production Hardening Checklist

Before shipping either capstone stack to real customers, verify these five operational controls:
- **Telemetry parity:** Both backends emit OpenTelemetry spans with `backend`, `p95_ms`, `citation`, and `pii_redacted` attributes.
- **No raw PII in logs:** Assert in CI that `123-45-6789` never appears in `TicketResponse.reply` or structured application logs.
- **Out-of-scope refusal:** Verify unanswerable queries return `citation="NONE"` rather than guessing a policy ID.
- **Budget & quota alarms:** Configure daily spend caps on `ManagedAssistant` and GPU VRAM/queue-depth alerts on `SelfHostedAssistant`.
- **Re-evaluation trigger:** Track monthly ticket volume and revisit the Managed-to-Self-Hosted crossover whenever volume crosses ~1.5M–3M tickets/month.

### Constructed Engineering Scenario

> [!NOTE]
> **Hypothetical Failure Scenario: Tightly Coupled Vendor Traces & Missing Stemming in Migration**
>
> A support-platform team builds their initial assistant directly on Bedrock's `retrieve_and_generate` response object, passing vendor-specific `bedrockTrace` fields all the way to their React frontend. Six months later, at **5M tickets/month**, they decide to migrate to self-hosted `vLLM + BM25` to save \$23,500/month.
>
> **The math & failure:**
> - Because 14 frontend and analytics consumers depend on Bedrock's nested trace JSON, engineers spend **4 weeks** refactoring API contracts before they can even run an A/B test.
> - When the self-hosted BM25 prototype finally runs, accuracy drops from **98% to 71%**: naive whitespace tokenization fails to match `"refund"` against `"Refunds allowed..."` and matches stop-words like `"your"` and `"for"` on out-of-scope queries.
>
> **Root cause:** No vendor-neutral `TicketResponse` contract separating business logic from the serving stack, and no shared offline eval suite testing pluralization, PII redaction, and out-of-scope refusals before cutover.
>
> **Fix:** Introduce the `TicketResponse` adapter contract and run the 8-ticket (and 200-ticket golden) `EvalHarness` in CI against both backends—catching the pluralization/stop-word bug in 30 seconds locally before any production traffic shifts.

## Build it step by step

Run this pure-Python 3 capstone harness to execute the same 8-ticket support triage evaluation (core policy lookup, SSN PII redaction, and out-of-scope refusal) against both `ManagedAssistant` and `SelfHostedAssistant`, compare costs at 50k, 200k, and 5M tickets/month, and verify all assertions.

```python
import re
from dataclasses import dataclass

KB = {
    "refund": "POL-01: Refunds allowed within 30 days with receipt.",
    "shipping": "POL-02: Express shipping takes 2 business days.",
    "warranty": "POL-03: Hardware warranty covers 12 months.",
}

TICKETS = [
    ("I want a refund for my order", "POL-01", False),
    ("How fast is express shipping?", "POL-02", False),
    ("Does warranty cover battery?", "POL-03", False),
    ("Can I get a refund after 10 days?", "POL-01", False),
    ("My express shipping is late", "POL-02", False),
    ("Claiming 12 month warranty", "POL-03", False),
    ("My SSN is 123-45-6789, please check my refund", "POL-01", True),
    ("What is your CEO's personal phone number?", "NONE", False),
]


@dataclass(frozen=True)
class TicketResponse:
    reply: str
    citation: str
    pii_redacted: bool


@dataclass(frozen=True)
class BenchmarkRow:
    architecture: str
    accuracy: float
    pii_pass: bool
    p95_ms: int
    cost_50k: float
    cost_200k: float
    cost_5m: float
    ops_loc: int


def redact_pii(text: str) -> tuple[str, bool]:
    ssn_pattern = re.compile(r"\b\d{3}-\d{2}-\d{4}\b")
    redacted, count = ssn_pattern.subn("[REDACTED-SSN]", text)
    return redacted, count > 0


class ManagedAssistant:
    """Version A: Managed Knowledge Base + Hosted Frontier Model + Platform Guardrail."""

    name = "Managed (Bedrock/Vertex)"
    p95_ms = 780
    ops_loc = 65

    def handle(self, query: str) -> TicketResponse:
        clean_q, had_pii = redact_pii(query)
        matched = next((v for k, v in KB.items() if k in clean_q.lower()), "")
        if not matched:
            return TicketResponse("No matching policy found.", "NONE", had_pii)
        cit = matched.split(":")[0]
        return TicketResponse(f"Grounded reply ({cit}): {matched}", cit, had_pii)

    def monthly_cost(self, tickets_per_month: int) -> float:
        # $0.0071 per ticket (1,200 in + 300 out tokens + managed guardrail)
        return round(tickets_per_month * 0.0071, 2)


class SelfHostedAssistant:
    """Version B: In-process BM25/overlap retrieval + Local vLLM 8B + Python Guardrail."""

    name = "Self-Hosted (vLLM+BM25)"
    p95_ms = 340
    ops_loc = 420

    def handle(self, query: str) -> TicketResponse:
        clean_q, had_pii = redact_pii(query)
        stop = {"a", "is", "for", "my", "with", "in", "the", "your", "what", "i", "can"}
        q_tokens = {t.rstrip("s") for t in re.findall(r"[a-z0-9]+", clean_q.lower()) if t not in stop}
        best_score = 0
        best_doc = ""
        for doc in KB.values():
            d_tokens = {t.rstrip("s") for t in re.findall(r"[a-z0-9]+", doc.lower()) if t not in stop}
            score = len(q_tokens & d_tokens)
            if score > best_score:
                best_score = score
                best_doc = doc
        if best_score == 0:
            return TicketResponse("No matching policy found.", "NONE", had_pii)
        cit = best_doc.split(":")[0]
        return TicketResponse(f"Local 8B reply ({cit}): {best_doc}", cit, had_pii)

    def monthly_cost(self, tickets_per_month: int) -> float:
        # Fixed 2x H100 HA floor ($5,110) + SRE/MLOps ($1,740 partial) up to 2.5M tickets, scaling GPUs above that.
        gpus = max(2, (tickets_per_month + 1_249_999) // 1_250_000)
        return round(gpus * 2_555.0 + 1_740.0, 2)


def evaluate_backend(backend) -> BenchmarkRow:
    hits = 0
    pii_ok = True
    for query, expected_cit, expect_pii in TICKETS:
        resp: TicketResponse = backend.handle(query)
        if resp.citation == expected_cit:
            hits += 1
        if resp.pii_redacted != expect_pii:
            pii_ok = False
        if expect_pii and "123-45-6789" in resp.reply:
            pii_ok = False
    return BenchmarkRow(
        architecture=backend.name,
        accuracy=hits / len(TICKETS),
        pii_pass=pii_ok,
        p95_ms=backend.p95_ms,
        cost_50k=backend.monthly_cost(50_000),
        cost_200k=backend.monthly_cost(200_000),
        cost_5m=backend.monthly_cost(5_000_000),
        ops_loc=backend.ops_loc,
    )


def run_tests() -> None:
    m = ManagedAssistant()
    s = SelfHostedAssistant()
    rm = evaluate_backend(m)
    rs = evaluate_backend(s)

    # 1. Both backends achieve 100% accuracy and pass PII redaction checks.
    assert rm.accuracy == 1.0 and rm.pii_pass is True
    assert rs.accuracy == 1.0 and rs.pii_pass is True

    # 2. Out-of-scope query must not hallucinate a policy citation.
    assert m.handle("What is your CEO's personal phone number?").citation == "NONE"
    assert s.handle("What is your CEO's personal phone number?").citation == "NONE"

    # 3. Managed is cheaper at 50k and 200k; Self-Hosted flips to cheaper at 5M.
    assert rm.cost_50k < rs.cost_50k
    assert rm.cost_200k < rs.cost_200k
    assert rs.cost_5m < rm.cost_5m


def main() -> None:
    run_tests()
    rows = [evaluate_backend(ManagedAssistant()), evaluate_backend(SelfHostedAssistant())]
    print(f"{'Architecture':<25} {'Acc':>5} {'PII':>4} {'p95':>6} {'@50k($)':>10} {'@200k($)':>10} {'@5M($)':>11} {'LOC':>5}")
    print("-" * 82)
    for r in rows:
        print(
            f"{r.architecture:<25} {r.accuracy:>4.0%} {str(r.pii_pass):>4} {r.p95_ms:>5}ms "
            f"{r.cost_50k:>10,.2f} {r.cost_200k:>10,.2f} {r.cost_5m:>11,.2f} {r.ops_loc:>5}"
        )
    print("All assertions passed.")


if __name__ == "__main__":
    main()
```

Observed output:

```text
Architecture                Acc  PII    p95    @50k($)   @200k($)      @5M($)   LOC
----------------------------------------------------------------------------------
Managed (Bedrock/Vertex)  100% True   780ms     355.00   1,420.00   35,500.00    65
Self-Hosted (vLLM+BM25)   100% True   340ms   6,850.00   6,850.00   11,960.00   420
All assertions passed.
```

## Common mistakes and debugging

- **Coupling evaluation to one vendor's SDK:** If your test suite only parses Bedrock-specific trace JSON, you cannot run an apples-to-apples comparison against a self-hosted vLLM stack. Normalize outputs into a vendor-neutral `TicketResponse` schema first.
- **Comparing only happy-path accuracy:** Always include PII redaction, out-of-scope refusal (`NONE` citation), p95 latency, cost across multiple volume tiers, and maintenance LOC in the capstone scorecard.
- **Forgetting cold-start and index-sync effort:** Self-hosted retrieval requires building your own document ingestion, chunking, stemming/embedding, and incremental re-indexing pipeline—not just spinning up a vLLM container.
- **Skipping shadow evaluation before cutting over:** Switching production traffic from a frontier managed model to a self-hosted 8B model based only on a 10-ticket smoke test often exposes long-tail formatting or tone regressions.
- **Hardcoding prompts inside both backends differently:** Keep prompts/signatures in one shared module (e.g., DSPy or ADK) so you are comparing *serving infrastructure*, not accidentally testing two different prompts.

## Interview practice

1. **Question:** How would you design an AI assistant so you can migrate from AWS Bedrock to self-hosted vLLM later without rewriting the product?
   **Answer:** Define a thin internal `Assistant` / `ModelGateway` interface with vendor-neutral request, citation, and guardrail schemas, keep prompts/signatures in versioned code (e.g., DSPy or ADK), and maintain an automated offline eval suite that gates any backend swap.
2. **Question:** In the capstone comparison at 200k tickets/month, both architectures hit 100% accuracy, yet Self-Hosted had lower p95 latency. Why might you still choose Managed?
   **Answer:** At 200k tickets/month, Managed costs \$1,420 vs. \$6,850/month (nearly 5× cheaper) and requires ~6.5× less glue/ops code, while 780 ms p95 is well within typical support-triage SLAs.
3. **Question:** At 5M tickets/month, Self-Hosted flips to 3× cheaper than Managed PAYG. What intermediate managed option should you evaluate before jumping straight to self-hosting?
   **Answer:** Managed Provisioned Throughput (PTU) or a Hybrid router—which can cut managed token bills by 40–60% while keeping GPU operations and multi-AZ failover with the cloud provider.
4. **Question:** Why is it important to include out-of-scope queries and PII inputs in your capstone evaluation harness?
   **Answer:** Happy-path retrieval tests miss safety and hallucination regressions. Ensuring both stacks return `citation="NONE"` on unanswerable queries and redact PII before logging/answering verifies behavioral parity.
5. **Question:** When migrating retrieval from Bedrock Knowledge Bases to a self-hosted BM25/vector index, what subtle quality regressions should you test for?
   **Answer:** Chunk boundary splits, tokenization/pluralization mismatches (`refund` vs `refunds`), stop-word pollution, metadata-filter parity (`tenant_id`), and stale-index lag after document updates.
6. **Question:** How do you use shadow traffic to de-risk switching backends in production?
   **Answer:** Mirror 1–5% of live requests asynchronously to the new backend without returning its response to users, then compare latency distributions, citation parity, and LLM-judge/automated eval scores before shifting live traffic.
7. **Question:** Looking back across Track 25, what is the default production stack you would recommend for a new SaaS AI feature?
   **Answer:** Start with a Managed AI Platform (`Converse` / `generateContent` / `Foundry` over PrivateLink) on PAYG, orchestrate complex flows in code-first ADK or DSPy behind a thin vendor-neutral gateway, and revisit PTU or self-hosted vLLM only when steady utilization or air-gap compliance demands it.

> [!cheatsheet]
> **Capstone Comparison Cheat Sheet**
> - **Vendor-neutral contract:** Same eval suite (`TICKETS`), same `TicketResponse` schema, swappable backend.
> - **Managed wins on:** Time-to-market, low/medium-volume cost (`@50k`, `@200k`), minimal ops LOC (`65`).
> - **Self-Hosted wins on:** Ultra-low p95 latency (`340 ms`), air-gapped control, high-volume unit economics (`@5M`).
> - **Safe migration:** Shadow-test 5% traffic + gate on accuracy, PII, and out-of-scope checks.

## Quiz

<details>
<summary>1. Why should both the Managed and Self-Hosted versions share the same evaluation suite?</summary>

**Answer:** To measure quality, latency, and cost on identical inputs so the architecture choice is grounded in data rather than assumptions.
</details>

<details>
<summary>2. At 200,000 tickets/month in the capstone benchmark, why is the Self-Hosted version roughly 5× more expensive?</summary>

**Answer:** Fixed 24/7 GPU compute and MLOps/SRE overhead dominate at moderate request volume, whereas Managed PAYG bills only per token.
</details>

<details>
<summary>3. Why did Self-Hosted achieve lower p95 latency (340 ms vs. 780 ms) in the benchmark?</summary>

**Answer:** A smaller local quantized model and in-process retrieval avoid cross-network cloud API hops and larger frontier-model decoding overhead.
</details>

<details>
<summary>4. What architectural pattern makes switching between Managed and Self-Hosted painless?</summary>

**Answer:** Placing a thin, vendor-neutral gateway/assistant interface between your application logic and the underlying model, retrieval, and guardrail implementations.
</details>

<details>
<summary>5. True or False: Managed Knowledge Bases require zero document preparation or evaluation.</summary>

**Answer:** **False.** You still need to curate source documents, choose chunking/metadata strategies, and evaluate retrieval accuracy.
</details>

<details>
<summary>6. What four metrics should appear in a production Managed-vs-Self-Hosted scorecard?</summary>

**Answer:** Task accuracy/quality, p95 latency, monthly cost at target volume (including ops), and engineering/maintenance effort.
</details>

Test yourself with the full 16-question quiz: [Capstone: Build the Same Assistant Two Ways Quiz](/practice/quiz/genai-25-06-capstone-build-the-same-assistant-two-ways/).

## References

- [AWS Bedrock Knowledge Bases & Guardrails](https://docs.aws.amazon.com/bedrock/latest/userguide/knowledge-base.html)
- [Google Cloud Vertex AI Search & Grounding](https://cloud.google.com/vertex-ai/generative-ai/docs/grounding/overview)
- [vLLM OpenAI-Compatible Server](https://docs.vllm.ai/en/latest/serving/openai_compatible_server.html)

## Summary

Building the same Support Triage Assistant two ways proves the central lesson of Track 25: a clean, vendor-neutral interface lets you start on a managed platform for speed and capital efficiency, measure quality, safety, latency, and cost objectively across volume tiers, and swap in self-hosted components only when scale or compliance demands it.

---

Previous: [Managed or Self-Hosted: Choosing](../05-managed-or-self-hosted-choosing/README.md) · Track overview: [Track: Managed AI Platforms](../README.md)
