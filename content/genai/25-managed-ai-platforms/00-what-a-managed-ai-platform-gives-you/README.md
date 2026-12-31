# What a Managed AI Platform Gives You

**Track 25: Managed AI Platforms · Lesson 1 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> **In 60 seconds:** A managed AI platform (AWS Bedrock, Google Vertex AI, Azure AI Foundry) puts frontier and open-weight models behind a single cloud-authenticated API, absorbs GPU provisioning, autoscaling, batching, and base-model security patching, and layers on enterprise controls (IAM, VPC private endpoints, guardrails, and evaluation). You keep ownership of your prompts, retrieval data, tool code, business logic, and cost budgets.

> [!key]
> **Key takeaway:** Managed AI platforms trade per-token margin for zero GPU operations, instant access to multiple model families, and cloud-native compliance—making them the default starting point until steady high utilization or strict weight/air-gap constraints justify self-hosting.

<!-- play: genai-cloud-cost -->

## Why this matters

Every team building an LLM feature faces the same infrastructure fork: rent GPUs and run vLLM yourself, or call a managed AI platform inside your existing cloud account. Hosting your own 70B-parameter model on 2× H100 GPUs for high availability costs roughly \$5,110/month in raw compute (\$3.50/hr × 2 × 730h) before you count on-call SREs, CUDA driver upgrades, KV-cache OOM debugging, or multi-region failover. If your product handles 50,000 requests a month, most of that GPU capacity sits idle at 1–10% utilization.

A managed AI platform flips that cost curve. You pay per token (or per provisioned throughput unit at high volume) while the cloud provider manages the inference cluster, continuous batching, KV-cache scheduling, weight hosting, and SOC 2 / HIPAA / ISO-27001 compliance boundaries. Just as important, a managed platform is not merely a "model API": it integrates with your cloud's IAM roles, KMS customer-managed encryption keys (CMKs), VPC private backbones, and billing/budget alerts from day one.

Understanding exactly where the provider's responsibility ends and yours begins prevents both surprise cloud bills and security gaps—and gives you an objective framework for knowing when to stay on pay-as-you-go, when to reserve provisioned throughput, and when to graduate to self-hosted vLLM.

## How it works

### Hosted models behind one API

Instead of integrating separate SDKs, billing accounts, and data-processing agreements for OpenAI, Anthropic, Meta, and Mistral, a managed platform exposes a unified control plane and inference endpoint:

```mermaid
flowchart LR
    App["Your Backend Service"] --> Auth["Cloud IAM + Private Endpoint"]
    Auth --> GW["Managed Platform Gateway<br/>(Bedrock / Vertex AI / Foundry)"]
    GW --> Guard["Platform Guardrails<br/>(PII, Toxicity, Prompt Shield)"]
    Guard --> Pool["Hosted Model Pool<br/>(Claude, Gemini, GPT, Llama)"]
    GW --> Obs["Cloud Logging & Cost Metering"]
```

On AWS Bedrock, the `Converse` and `ConverseStream` APIs normalize message roles, tool-use schemas, and streaming events across Claude, Llama, Mistral, and Amazon Nova models. On Azure AI Foundry, the `Azure AI Model Inference` API provides one OpenAI-compatible schema across GPT, Llama, Mistral, and DeepSeek deployments. On Google Vertex AI, Gemini and partner models (like Claude via Model Garden) share IAM, VPC Service Controls, and Cloud Monitoring.

Separating the **control plane** (IAM policies, model access grants, guardrail versions, quota configuration) from the **data plane** (low-latency inference calls over private endpoints) means your application code never handles raw vendor API keys. Short-lived STS, ADC, or Entra ID tokens authenticate every request automatically.

### Multi-provider routing, fallback, and circuit breaking

A common misconception is that adopting a managed platform eliminates the need for resilience patterns in your own backend. Even managed endpoints experience regional `429 Too Many Requests` throttling, transient `503` capacity brownouts, or elevated tail latency. Production architectures place a thin **gateway / router** in front of the managed endpoints to enforce budgets, track quotas, and fail over gracefully:

```mermaid
flowchart TD
    Req["Incoming Request"] --> Cache{"Prompt / Semantic<br/>Cache Hit?"}
    Cache -- Yes --> Fast["Return Cached Response"]
    Cache -- No --> CB{"Primary Circuit<br/>Healthy? (Bedrock us-east-1)"}
    CB -- Open / 429 --> Sec["Secondary Region<br/>(Bedrock us-west-2)"]
    CB -- Closed --> Pri["Invoke Primary Endpoint"]
    Pri -- "200 OK" --> GuardOut["Post-check & Emit Telemetry"]
    Pri -- "429 / 503" --> Sec
    Sec -- "200 OK" --> GuardOut
    Sec -- "429 / 503" --> Cross["Cross-Cloud Fallback<br/>(Vertex AI / Azure Foundry)"]
    Cross -- "200 OK" --> GuardOut
    Cross -- "Failed" --> Degrade["Graceful Fallback / Queue"]
```

Notice two critical details in this flow:
1. **Cache before inference:** Checking a prefix or semantic cache before hitting the model gateway cuts both latency and token spend.
2. **Circuit breaking across regions and clouds:** Because managed platforms enforce quotas *per region*, failing over from `us-east-1` to `us-west-2` (or to another cloud) turns a regional quota exhaustion into a minor latency bump rather than a user-facing outage.

### What is managed and what stays yours

Managed AI platforms follow a **shared-responsibility model** analogous to managed databases (RDS / Cloud SQL):

| Layer | Managed by the Cloud Provider | Owned by Your Engineering Team |
| :--- | :--- | :--- |
| **Compute & Serving** | GPU procurement, CUDA/vLLM/TensorRT-LLM runtime, continuous batching, KV-cache memory | Choosing model tier, streaming vs. batch, and provisioned vs. PAYG capacity |
| **Availability** | Multi-AZ replication, health checks, base-model weight loading | Client-side retries with jittered backoff, cross-region failover, circuit breakers |
| **Security & Network** | Physical isolation, KMS encryption at rest, zero-data-retention guarantees | IAM least-privilege roles, VPC PrivateLink/PSC setup, CMK policy, PII redaction |
| **Application & Quality** | Optional content filters, prompt-attack classifiers, hosted eval runners | System prompts, RAG chunking/retrieval, tool execution sandboxing, domain evals |

### Structured Platform Matrix: Bedrock vs. Vertex AI vs. Azure AI Foundry vs. Self-Hosted vLLM

When evaluating where to anchor your AI workloads, compare the three hyperscaler platforms and self-hosted vLLM across the operational dimensions that matter in production reviews:

| Dimension | AWS Bedrock | Google Vertex AI | Azure AI Foundry | Self-Hosted (vLLM / SGLang) |
| :--- | :--- | :--- | :--- | :--- |
| **IAM & Auth** | IAM roles, STS temporary creds, resource policies | Service Accounts, ADC, Workload Identity | Microsoft Entra ID, RBAC, Managed Identities | Custom API gateway (JWT / mTLS / API keys) |
| **VPC & Private Network** | AWS PrivateLink (`bedrock-runtime` VPC endpoint) | Private Service Connect (PSC) + VPC Service Controls | Azure Private Endpoint + VNet integration | Runs natively inside your private VPC/K8s cluster |
| **Pricing Model** | PAYG per-token, Batch (50% off), Provisioned Throughput | PAYG per-token, Batch, Provisioned Throughput, Context Cache | PAYG per-token, Batch, PTU (Provisioned), Managed Compute | 24/7 GPU instance cost + storage + network + SRE FTE |
| **PTU / Capacity Reservation** | Hourly/monthly Provisioned Throughput (1-mo / 6-mo commits) | Provisioned Throughput (GSU/throughput units) | Provisioned Throughput Units (PTUs) with reservations | Dedicated GPU nodes (On-Demand, Spot, or 1–3 yr Reserved) |
| **Guardrails & Safety** | Bedrock Guardrails (PII, denied topics, contextual grounding) | Safety filters, Grounding with Google Search / Vertex Search | Azure AI Content Safety, Prompt Shields, Groundedness | Must build/host your own (Llama Guard, Presidio, regex) |
| **Model Catalog & Lock-in** | Claude, Nova, Llama, Mistral, Titan; `Converse` API | Gemini, Claude (Model Garden), Llama, open weights | GPT-4o / o-series, Llama, Mistral, DeepSeek; OpenAI schema | Any open-weight Hugging Face model (no frontier closed models) |

### A map of the main offerings

- **AWS Bedrock:** Serverless pay-as-you-go (`Converse` / `InvokeModel`), Provisioned Throughput, Bedrock Guardrails, Bedrock Knowledge Bases, and Bedrock Agents. Strongest when your data, S3 buckets, and IAM already live in AWS.
- **Google Vertex AI:** First-party Gemini models plus Model Garden (Claude, Llama, open weights on Cloud Run/GKE), Grounding with Google Search, Context Caching, and Agent Engine / ADK. Strongest for long-context multimodal workloads and Google Cloud data estates (BigQuery/GCS).
- **Azure AI Foundry:** First-party OpenAI (`GPT-4o`, `o3-mini`) plus serverless and managed-compute model catalog, Azure AI Content Safety, and tight Entra ID / VNet integration. Strongest when your enterprise identity and compliance posture already center on Microsoft Entra ID.

### Token, Latency, and Batch Economics

Beyond raw per-million-token list prices, three platform levers routinely change your monthly bill by 2×–5×:

1. **Prompt / Context Caching (50%–90% input discount):** Long system prompts, tool JSON schemas, and static policy documents are hashed into a KV-cache prefix on the provider's inference cluster. Cache hits skip prefill computation, cutting both input token cost and Time-To-First-Token (TTFT).
2. **Asynchronous Batch Inference (50% discount):** Offline workloads—nightly document classification, synthetic eval generation, bulk embeddings—do not need sub-second streaming. Bedrock Batch Inference, Vertex AI Batch Prediction, and Azure OpenAI Batch API process queued JSONL files within 24 hours at half the synchronous token price and separate, higher quota pools.
3. **Model Tiering (Router Pattern):** Routing simple intent classification or extraction to a fast tier (`Haiku`, `Gemini Flash`, `GPT-4o-mini` at ~\$0.10–\$0.80/1M input) and reserving frontier reasoning models for the 15–20% of complex queries cuts blended cost by >60% without hurting accuracy.

### Enterprise Security & Compliance Checklist

Before promoting a managed AI workload to production, verify five controls in your Infrastructure-as-Code (Terraform/CDK/Bicep):

- **Private Backbone Only:** Disable public internet egress from app subnets and route inference through `AWS PrivateLink`, `GCP Private Service Connect`, or `Azure Private Endpoint` with DNS private zones.
- **Customer-Managed Keys (CMK):** Encrypt fine-tuned weights, prompt caches, knowledge-base vector indices, and evaluation logs with a KMS/Cloud KMS/Key Vault key you control and can revoke.
- **Zero Data Retention (ZDR) & Logging Hygiene:** Confirm enterprise no-training terms, disable provider-side prompt logging where not needed, and scrub PII before writing application observability traces.
- **Least-Privilege IAM Scoping:** Scope `bedrock:InvokeModel` or `aiplatform.endpoints.predict` to specific model ARNs/resource IDs and environments rather than `*`.
- **Hard Budget & Quota Alarms:** Configure cloud billing alerts and gateway-level daily token caps so a buggy retry loop cannot burn a month's budget overnight.

### Latency, Streaming, and Guardrail Buffering

Managed platforms expose both synchronous (`Converse`) and streaming (`ConverseStream`) APIs. For interactive UX, streaming reduces perceived latency by showing the first token in 300–700 ms (Time-To-First-Token, **TTFT**) while decoding subsequent tokens at 40–100 tokens/s (Inter-Token Latency, **ITL**).

However, **streaming interacts with output guardrails**. If your guardrail classifier needs a full sentence or paragraph before checking for PII or policy violations, you must buffer chunks (e.g., 150–300 ms or sentence-boundary windows) before flushing to the client. Otherwise, a leaked SSN or policy-violating token reaches the user's browser before the guardrail can redact it.

### Observability, Metering, and Cost Attribution

When five product teams share one AWS account or GCP project, a single `$40,000` monthly Bedrock or Vertex AI bill is impossible to debug unless every call carries attribution metadata:

- **Application Inference Profiles / Deployment Tags:** On AWS Bedrock, create tagged **Application Inference Profiles** per feature or tenant (e.g., `support-copilot-prod`, `contract-review-prod`) so AWS Cost Explorer breaks down token spend automatically without parsing application logs. On Vertex AI and Azure AI Foundry, use resource labels/tags or separate Foundry deployments per environment.
- **OpenTelemetry GenAI Semantic Conventions:** Emit structured spans containing `gen_ai.system`, `gen_ai.request.model`, `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, `gen_ai.usage.cache_read_input_tokens`, and `ttft_ms`. Never log raw unredacted user prompts into shared APM dashboards—hash or redact PII first.
- **Per-Tenant Rate & Spend Guardrails:** Enforce token-bucket rate limits and soft/hard monthly spend caps at your internal gateway layer before calling the cloud API, because cloud-level billing alarms often lag by 4–24 hours.

#### Multi-Tenant Budget Governance & Anomaly Detection

In B2B SaaS products, a single runaway customer script or prompt-injection loop can exhaust your entire regional quota and affect all other tenants. Protect shared managed endpoints with three gateway-level controls:
1. **Per-tenant TPM token buckets:** Cap each tenant's burst rate (e.g., 20k TPM) in Redis before forwarding to Bedrock or Vertex AI, returning a tenant-scoped `429` without starving other customers.
2. **Soft vs. hard monthly spend caps:** At 80% of a tenant's budget, automatically downgrade non-critical background jobs from a frontier model (`Sonnet`/`GPT-4o`) to a fast model (`Haiku`/`Flash`); at 100%, reject new requests or require explicit overage approval.
3. **Rolling 15-minute spend velocity alerts:** Alert on sudden 3× jumps in `output_tokens / request`, which usually indicate a prompt regression or infinite agent loop long before the daily cloud invoice arrives.

### Designing for Portability Without Over-Engineering

Teams often ask whether using a managed platform's native SDK locks them in forever. The practical rule is **thin abstraction at the boundary, native features where they pay for themselves**:

- Keep a 100-line internal `ModelClient` interface (`generate(messages, tools, schema) -> Response`) so swapping `Converse` for `generateContent` or `vLLM` takes days, not quarters.
- Avoid scattering provider-specific JSON shapes across 40 microservices.
- Do not build a lowest-common-denominator wrapper that blocks high-ROI features like prompt caching or structured outputs; expose them via optional capability flags on your internal interface.

### Model Lifecycle, Pinning, and Deprecation Management

Unlike self-hosted weights sitting in your own S3 bucket, hosted foundation models have finite lifecycles (typically 12–24 months before retirement):

- **Pin explicit snapshot IDs** (e.g., `claude-3-7-sonnet-20250219` or `gpt-4o-2024-11-20`) rather than floating `latest` aliases in production, so a silent upstream weight swap never alters your JSON formatting or refusal rate overnight.
- **Maintain a golden regression suite** (50–200 representative inputs + automated assertions) that runs in CI before you bump a model ID or switch regions.
- **Track cloud End-of-Life (EOL) notices** via automated calendar/Slack alerts at 90, 60, and 30 days before deprecation, giving your team time to re-run evaluations (or re-compile DSPy programs, covered in Lesson 04) on the replacement snapshot.

### Pre-Flight Architecture Review Questions

Before promoting a managed AI feature to production, answer these five questions in your design doc:
1. **What is the output-to-input token ratio?** If outputs are verbose, cap `max_tokens` and use structured schemas.
2. **Which static prefix can be cached?** Move system instructions and tool definitions to the top of the prompt to unlock 50–90% cache discounts.
3. **What is the regional failover target?** Verify that your model is enabled in at least two regions and that your gateway handles `429`/`503` with jittered backoff.
4. **Where are PII and secrets scrubbed?** Enforce input/output guardrails and tool-argument validation in code, not just in the system prompt.
5. **What is the PTU / self-hosting break-even trigger?** Document the monthly spend or steady utilization threshold that triggers an architecture review.

### Constructed Engineering Scenario

> [!NOTE]
> **Hypothetical Failure Scenario: Premature Self-Hosting at Low Utilization**
>
> A Series B B2B SaaS team launches an internal + customer-facing support copilot handling **120,000 requests/month** (avg 1,400 input tokens, 350 output tokens) with a **6× daytime-to-nighttime traffic ratio**. Wanting "predictable GPU bills," the team deploys an open-weight 70B model on **4× H100 GPUs** in a single `us-east-1` Kubernetes node group (`$3.50/hr` per GPU).
>
> **The math & failure:**
> - **Monthly GPU compute:** `4 × $3.50 × 730 hrs = $10,220/month`.
> - **SRE / MLOps overhead:** `0.5 FTE` for driver updates, vLLM tuning, and on-call = `~$7,500/month`.
> - **Total self-hosted TCO:** **`$17,720/month`** while average 24/7 GPU utilization sits at **~7.8%**.
> - **Incident:** During a routine CUDA + vLLM minor upgrade to fix a KV-cache memory leak, a node-pool rollout stalls due to GPU quota exhaustion in the AZ, causing a **42-minute production outage**.
>
> **Root cause:** Provisioning fixed 24/7 GPU infrastructure for spiky, low-utilization traffic—without hitting the utilization break-even threshold or building multi-AZ GPU failover.
>
> **Fix:** Migrate the workload to **Managed PAYG** with prompt caching (`80%` hit rate on the `60%` static system/policy prefix) and cross-region failover. Monthly spend drops to:
> - Uncached input: `120k × 1,400 × (1 - 0.48) / 1M × $2.50 = $218.40`
> - Cached input: `120k × 1,400 × 0.48 / 1M × $0.25 = $20.16`
> - Output: `120k × 350 / 1M × $10.00 = $420.00`
> - Guardrails: `120 × $0.75 = $90.00`
> - **Total Managed PAYG:** **`$748.56/month`** (a **95.8% cost reduction**) with multi-AZ SLA and zero GPU ops.

### Worked example: Pilot vs. Scale TCO

Suppose a support assistant processes 1,200 input tokens and 300 output tokens per request at \$2.50/1M input (\$0.25/1M cached) and \$10.00/1M output tokens, plus \$0.75 per 1,000 requests for managed guardrails:

- **At 50,000 requests/month (pilot, 5× peak-to-avg, 0% cache):**
  - Input: `50,000 × 1,200 = 60M tokens` → `60 × $2.50 = $150.00`
  - Output: `50,000 × 300 = 15M tokens` → `15 × $10.00 = $150.00`
  - Guardrails: `50 × $0.75 = $37.50`
  - **Total Managed PAYG:** **\$337.50/month** (vs. **\$11,110.00/month** for 2 HA GPUs + SRE ops).
- **At 15,000,000 requests/month (high-volume steady state, 1.8× peak-to-avg, 50% cache on 40% prefix):**
  - PAYG balloons to **\$93,150.00/month**, whereas Provisioned Throughput drops to **\$66,922.00/month**, and a 15-GPU self-hosted cluster at **53.3% utilization** with dedicated ops lands at **\$44,325.00/month**.

## Build it step by step

Run this pure-Python 3 TCO & capacity-planning engine to model the monthly cost crossover between Managed PAYG (with prompt caching), Managed Provisioned Throughput (PTU sizing from peak TPM), and Self-Hosted GPUs (with HA minimum and SRE FTE), complete with edge-case unit tests.

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Workload:
    name: str
    requests_per_month: int
    avg_input_tokens: int
    avg_output_tokens: int
    peak_to_avg_ratio: float
    cache_hit_rate: float = 0.0
    cached_prefix_share: float = 0.0


@dataclass(frozen=True)
class CostBreakdown:
    option: str
    compute_usd: float
    guardrails_usd: float
    ops_fte_usd: float
    total_usd: float
    utilization_pct: float


def managed_payg_cost(
    w: Workload,
    in_per_m: float = 2.50,
    cached_in_per_m: float = 0.25,
    out_per_m: float = 10.00,
    guardrail_per_1k_req: float = 0.75,
) -> CostBreakdown:
    total_in_m = w.requests_per_month * w.avg_input_tokens / 1_000_000
    cached_share = max(0.0, min(1.0, w.cache_hit_rate * w.cached_prefix_share))
    uncached_in_cost = total_in_m * (1.0 - cached_share) * in_per_m
    cached_in_cost = total_in_m * cached_share * cached_in_per_m
    out_cost = (w.requests_per_month * w.avg_output_tokens / 1_000_000) * out_per_m
    guard_cost = (w.requests_per_month / 1_000) * guardrail_per_1k_req
    compute = uncached_in_cost + cached_in_cost + out_cost
    return CostBreakdown(
        option="Managed PAYG",
        compute_usd=round(compute, 2),
        guardrails_usd=round(guard_cost, 2),
        ops_fte_usd=0.0,
        total_usd=round(compute + guard_cost, 2),
        utilization_pct=100.0 if w.requests_per_month > 0 else 0.0,
    )


def managed_provisioned_cost(
    w: Workload,
    ptu_hourly: float = 2.20,
    tokens_per_ptu_min: int = 35_000,
    guardrail_per_1k_req: float = 0.50,
) -> CostBreakdown:
    # Output tokens typically weigh 3x in PTU capacity planning.
    weighted_tokens_mo = w.requests_per_month * (w.avg_input_tokens + 3 * w.avg_output_tokens)
    avg_tpm = weighted_tokens_mo / 43_800.0
    peak_tpm = avg_tpm * w.peak_to_avg_ratio
    ptus_needed = max(1, int((peak_tpm + tokens_per_ptu_min - 1) // tokens_per_ptu_min))
    compute = ptu_hourly * ptus_needed * 730
    guard_cost = (w.requests_per_month / 1_000) * guardrail_per_1k_req
    util = min(100.0, (avg_tpm / (ptus_needed * tokens_per_ptu_min)) * 100.0) if ptus_needed else 0.0
    return CostBreakdown(
        option=f"Managed PTU ({ptus_needed})",
        compute_usd=round(compute, 2),
        guardrails_usd=round(guard_cost, 2),
        ops_fte_usd=0.0,
        total_usd=round(compute + guard_cost, 2),
        utilization_pct=round(util, 1),
    )


def self_hosted_cost(
    w: Workload,
    gpu_hourly: float = 3.50,
    tokens_per_gpu_min: int = 90_000,
    ops_fte_monthly: float = 6_000.0,
) -> CostBreakdown:
    weighted_tokens_mo = w.requests_per_month * (w.avg_input_tokens + 3 * w.avg_output_tokens)
    avg_tpm = weighted_tokens_mo / 43_800.0
    peak_tpm = avg_tpm * w.peak_to_avg_ratio
    # Minimum 2 GPUs for multi-AZ / HA failover even at low volume.
    gpus_needed = max(2, int((peak_tpm + tokens_per_gpu_min - 1) // tokens_per_gpu_min))
    compute = gpu_hourly * gpus_needed * 730
    util = min(100.0, (avg_tpm / (gpus_needed * tokens_per_gpu_min)) * 100.0) if gpus_needed else 0.0
    return CostBreakdown(
        option=f"Self-Hosted ({gpus_needed} GPUs)",
        compute_usd=round(compute, 2),
        guardrails_usd=0.0,
        ops_fte_usd=round(ops_fte_monthly, 2),
        total_usd=round(compute + ops_fte_monthly, 2),
        utilization_pct=round(util, 1),
    )


def recommend_architecture(w: Workload) -> tuple[CostBreakdown, list[CostBreakdown]]:
    candidates = [
        managed_payg_cost(w),
        managed_provisioned_cost(w),
        self_hosted_cost(w),
    ]
    best = min(candidates, key=lambda c: c.total_usd)
    return best, candidates


def run_tests() -> None:
    # 1. Zero-traffic edge case: PAYG must be $0 while self-hosted still pays HA floor + SRE.
    idle = Workload("idle_dev", 0, 1_000, 200, peak_to_avg_ratio=1.0)
    best_idle, _ = recommend_architecture(idle)
    assert best_idle.option == "Managed PAYG" and best_idle.total_usd == 0.0

    # 2. Prompt caching reduces PAYG input cost significantly without touching output cost.
    no_cache = Workload("uncached", 500_000, 2_000, 200, peak_to_avg_ratio=3.0)
    cached = Workload("cached", 500_000, 2_000, 200, peak_to_avg_ratio=3.0,
                      cache_hit_rate=0.90, cached_prefix_share=0.75)
    assert managed_payg_cost(cached).total_usd < managed_payg_cost(no_cache).total_usd

    # 3. Output-token asymmetry: doubling output tokens costs more than doubling input tokens.
    heavy_in = Workload("heavy_in", 100_000, 2_000, 200, peak_to_avg_ratio=2.0)
    heavy_out = Workload("heavy_out", 100_000, 1_000, 1_200, peak_to_avg_ratio=2.0)
    assert managed_payg_cost(heavy_out).total_usd > managed_payg_cost(heavy_in).total_usd

    # 4. High steady volume favors Provisioned or Self-Hosted over PAYG.
    scale = Workload("scale_15m", 15_000_000, 1_200, 300, peak_to_avg_ratio=1.8,
                     cache_hit_rate=0.5, cached_prefix_share=0.4)
    best_scale, _ = recommend_architecture(scale)
    assert best_scale.option != "Managed PAYG"


def main() -> None:
    run_tests()
    workloads = [
        Workload("pilot_50k", 50_000, 1_200, 300, peak_to_avg_ratio=5.0),
        Workload("growth_1m", 1_000_000, 1_200, 300, peak_to_avg_ratio=3.5,
                 cache_hit_rate=0.80, cached_prefix_share=0.60),
        Workload("scale_15m", 15_000_000, 1_200, 300, peak_to_avg_ratio=1.8,
                 cache_hit_rate=0.50, cached_prefix_share=0.40),
    ]
    print(f"{'Workload':<12} {'PAYG ($/mo)':>12} {'PTU ($/mo)':>12} {'Self ($/mo)':>12}  Cheapest (Util)")
    print("-" * 78)
    for w in workloads:
        best, (payg, ptu, self_h) = recommend_architecture(w)
        print(
            f"{w.name:<12} {payg.total_usd:>12,.2f} {ptu.total_usd:>12,.2f} "
            f"{self_h.total_usd:>12,.2f}  {best.option} ({best.utilization_pct}%)"
        )
    print("All assertions passed.")


if __name__ == "__main__":
    main()
```

Observed output:

```text
Workload      PAYG ($/mo)   PTU ($/mo)  Self ($/mo)  Cheapest (Util)
------------------------------------------------------------------------------
pilot_50k          337.50     1,631.00    11,110.00  Managed PAYG (100.0%)
growth_1m        5,454.00     8,530.00    11,110.00  Managed PAYG (100.0%)
scale_15m       93,150.00    66,922.00    44,325.00  Self-Hosted (15 GPUs) (53.3%)
All assertions passed.
```

## Common mistakes and debugging

- **Treating a managed API as a data-governance silver bullet:** Managed platforms do not automatically redact PII from your prompts or prevent your tool code from leaking secrets. Configure IAM least-privilege boundaries, VPC private endpoints, KMS customer-managed keys, and output filters explicitly.
- **Forgetting output-token asymmetry:** Output tokens typically cost 3×–5× more than input tokens because autoregressive decoding is memory-bandwidth bound. A verbose chain-of-thought prompt on a managed API can triple your bill even when request volume stays flat.
- **Ignoring ops labor and peak headroom in TCO comparisons:** Comparing raw GPU hourly rates against per-token pricing without adding MLOps/SRE on-call hours and peak-to-average GPU sizing makes self-hosting look artificially cheap at low and medium scale.
- **Assuming managed endpoints handle client resilience automatically:** Managed APIs return `429` when your quota is exhausted and `503` during transient capacity dips. Without client-side jittered retries, circuit breakers, and cross-region fallback, a regional spike becomes an application outage.
- **Breaking prompt-cache prefixes with dynamic timestamps:** Placing `current_time` or `request_id` at the top of the system prompt invalidates server-side prompt caching on every call, silently forfeiting 50–90% input-token discounts. Keep static instructions and schemas first, and append dynamic variables at the end.

## Interview practice

1. **Question:** A startup wants to fine-tune and self-host Llama 3 70B on 4× H100s for 100k monthly requests. How would you evaluate that proposal?
   **Answer:** Show the utilization math: 100k requests/month averages ~0.04 req/s, leaving 4× H100s >95% idle while costing ~\$10,220/month in GPUs plus SRE engineering time. Recommend starting on Managed PAYG (\$500–\$1,000/month) and revisiting self-hosting only after steady utilization crosses ~45–50%.
2. **Question:** Where does the cloud provider's responsibility end on AWS Bedrock or Vertex AI?
   **Answer:** The provider secures and operates the inference cluster, base weights, and regional APIs. The customer owns IAM policies, VPC private networking, prompt/RAG data quality, tool-execution sandboxing, client-side failover, and domain evaluation.
3. **Question:** Why does a "Managed AI Platform" differ from simply calling an independent model vendor's API?
   **Answer:** A managed cloud platform unifies multiple model families behind your existing cloud IAM, billing, KMS keys, and private VPC backbone (PrivateLink/PSC/Private Endpoint), eliminating separate vendor DPA/security reviews and API-key sprawl.
4. **Question:** How do you decide between Managed PAYG and Provisioned Throughput (PTU)?
   **Answer:** Model your weighted TPM (`input + 3×output`) and peak-to-average ratio. If traffic is spiky or low-volume, PAYG wins because idle capacity costs \$0. Once steady baseline traffic keeps PTUs above ~50–60% utilization, PTU beats PAYG on both unit cost and p99 latency stability.
5. **Question:** What happens if your application puts a per-user `session_id` at the very start of the system prompt?
   **Answer:** It breaks prefix-based prompt/context caching across requests, forcing the platform to re-process the entire system prompt and tool definitions at full input-token price and full time-to-first-token (TTFT).
6. **Question:** A security team asks if using Bedrock or Vertex AI means prompts train the cloud provider's models. How do you verify and enforce this?
   **Answer:** Point to the provider's Zero Data Retention / no-training guarantee for enterprise APIs, disable optional prompt-logging or store logs only in your own encrypted S3/GCS bucket with a CMK, and route all traffic over PrivateLink/PSC.
7. **Question:** How would you architect a multi-cloud fallback without rewriting your entire application?
   **Answer:** Wrap `Converse` / `generateContent` / `chat/completions` behind a thin internal gateway interface with normalized message, tool, and error schemas, and configure circuit breakers that fail over from primary region → secondary region → alternate cloud provider on `429`/`503`.

> [!cheatsheet]
> **Managed AI Platform Cheat Sheet**
> - **Unified APIs:** Bedrock `Converse`, Vertex AI `generateContent`, Azure AI Foundry `chat/completions`.
> - **Provider owns:** GPU fleet, vLLM/TensorRT serving, batching, KV cache, base-model patching.
> - **You own:** Prompts, RAG data, tool code, IAM/VPC config, evals, cost caps, failover.
> - **Crossover rule:** Low/spiky traffic → Managed PAYG; high steady traffic → Provisioned Throughput or Self-Hosted.

## Quiz

<details>
<summary>1. Which layer remains your team's responsibility on a managed AI platform?</summary>

**Answer:** Prompt engineering, RAG data quality, tool execution security, IAM roles, and domain-specific evaluations. The cloud provider manages the GPU fleet and inference runtime.
</details>

<details>
<summary>2. Why does Managed PAYG beat Self-Hosted at 50,000 requests/month?</summary>

**Answer:** Self-hosting incurs fixed 24/7 GPU and MLOps costs regardless of low utilization, whereas PAYG charges only for the tokens actually processed.
</details>

<details>
<summary>3. What is the main advantage of a unified API like AWS Bedrock Converse?</summary>

**Answer:** It normalizes request, response, and tool-calling schemas across multiple model providers behind one cloud-authenticated endpoint.
</details>

<details>
<summary>4. Which pricing tier bridges the gap between PAYG and self-hosting for steady, high-volume traffic?</summary>

**Answer:** Provisioned Throughput (or PTUs), which reserves dedicated capacity at a lower effective per-token rate than PAYG without requiring you to manage GPUs.
</details>

<details>
<summary>5. True or False: Using a managed AI platform guarantees zero hallucinations and automatic PII redaction.</summary>

**Answer:** **False.** You must explicitly enable guardrails, grounding/RAG, and domain evaluations to control hallucinations and PII.
</details>

<details>
<summary>6. Why do output tokens matter disproportionately in managed API cost modeling?</summary>

**Answer:** Output tokens are priced 3×–5× higher per million tokens than input tokens because autoregressive decoding is memory-bandwidth bound.
</details>

Test yourself with the full 16-question quiz: [What a Managed AI Platform Gives You Quiz](/practice/quiz/genai-25-00-what-a-managed-ai-platform-gives-you/).

## References

- [AWS Bedrock Documentation](https://docs.aws.amazon.com/bedrock/)
- [Google Cloud Vertex AI Generative AI Docs](https://cloud.google.com/vertex-ai/generative-ai/docs/learn/overview)
- [Azure AI Foundry Documentation](https://learn.microsoft.com/en-us/azure/ai-studio/)

## Summary

A managed AI platform puts multiple frontier and open-weight models behind one cloud-authenticated API while absorbing GPU operations, scaling, and base-model patching. Your team retains ownership of prompts, retrieval data, tool code, IAM/network posture, failover, and evaluation—making Managed PAYG the fastest, most capital-efficient starting point for most workloads.

---

Next: [Hosted Model Services on the Major Clouds](../01-hosted-model-services-on-the-major-clouds/README.md) · Track overview: [Track: Managed AI Platforms](../README.md)
