# What a Managed AI Platform Gives You

**Track 25: Managed AI Platforms · Lesson 1 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> **In 60 seconds:** A managed AI platform (AWS Bedrock, Google Vertex AI, Azure AI Foundry) puts frontier and open-weight models behind a single cloud-authenticated API, absorbs GPU provisioning, autoscaling, batching, and base-model security patching, and layers on enterprise controls (IAM, VPC private endpoints, guardrails, and evaluation). You keep ownership of your prompts, retrieval data, tool code, business logic, and cost budgets.

> [!key]
> **Key takeaway:** Managed AI platforms trade per-token margin for zero GPU operations, instant access to multiple model families, and cloud-native compliance—making them the default starting point until steady high utilization or strict weight/air-gap constraints justify self-hosting.

<!-- play: genai-cloud-cost -->

## Why this matters

Every team building an LLM feature faces the same infrastructure fork: rent GPUs and run vLLM yourself, or call a managed AI platform inside your existing cloud account. Hosting your own 70B-parameter model on 2× H100 GPUs costs roughly \$4,500–\$6,000 per month in raw compute before you count on-call SREs, CUDA driver upgrades, or multi-region failover. If your product handles 50,000 requests a month, most of that GPU capacity sits idle at 5–15% utilization.

A managed AI platform flips that cost curve. You pay per token (or per provisioned throughput unit at high volume) while the cloud provider manages the inference cluster, KV-cache scheduling, weight hosting, and SOC 2 / HIPAA / ISO compliance boundaries. Understanding exactly where the provider's responsibility ends and yours begins prevents both surprise cloud bills and security gaps.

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

On AWS Bedrock, the `Converse` API normalizes message roles, tool schemas, and streaming events across Claude, Llama, and Nova models. On Azure AI Foundry, the `Azure AI Model Inference` API provides one OpenAI-compatible schema across GPT, Llama, Mistral, and DeepSeek deployments. On Google Vertex AI, Gemini and partner models (like Claude) share IAM, VPC Service Controls, and Cloud Monitoring.

### What is managed and what stays yours

Managed AI platforms follow a **shared-responsibility model** analogous to managed databases (RDS / Cloud SQL):

| Layer | Managed by the Cloud Provider | Owned by Your Engineering Team |
| :--- | :--- | :--- |
| **Compute & Serving** | GPU procurement, CUDA/vLLM/TensorRT-LLM runtime, continuous batching, KV-cache memory | Choosing model tier, streaming vs. batch, and provisioned vs. PAYG capacity |
| **Availability** | Multi-AZ replication, health checks, base-model weight loading | Client-side retries with backoff, cross-region failover, circuit breakers |
| **Security & Network** | Physical isolation, KMS encryption at rest, zero-data-retention guarantees | IAM least-privilege roles, VPC PrivateLink/PSC setup, PII redaction |
| **Application & Quality** | Optional content filters, prompt-attack classifiers, hosted eval runners | System prompts, RAG chunking/retrieval, tool execution, domain evals |

### A map of the main offerings

- **AWS Bedrock:** Serverless pay-as-you-go (`Converse` / `InvokeModel`), Provisioned Throughput, Bedrock Guardrails, Bedrock Knowledge Bases, and Bedrock Agents. Strongest when your data and IAM already live in AWS.
- **Google Vertex AI:** First-party Gemini models plus Model Garden (Claude, Llama, open weights on Cloud Run/GKE), Grounding with Google Search, Context Caching, and Agent Engine / ADK.
- **Azure AI Foundry:** First-party OpenAI (`GPT-4o`, `o3-mini`) plus serverless and managed-compute model catalog, Azure AI Content Safety, and tight Entra ID / VNet integration.

### Worked example: Pilot vs. Scale TCO

Suppose a support assistant processes 1,200 input tokens and 300 output tokens per request at \$2.50/1M input and \$10.00/1M output tokens, plus \$0.75 per 1,000 requests for managed guardrails:

- **At 50,000 requests/month (pilot):**
  - Input: `50,000 × 1,200 = 60M tokens` → `60 × $2.50 = $150.00`
  - Output: `50,000 × 300 = 15M tokens` → `15 × $10.00 = $150.00`
  - Guardrails: `50 × $0.75 = $37.50`
  - **Total Managed PAYG:** **\$337.50/month** (vs. **\$10,672/month** for 2 peak GPUs + 0.5 FTE ops).
- **At 15,000,000 requests/month (high-volume steady state):**
  - PAYG balloons to **\$101,250/month**, whereas Provisioned Throughput drops to **\$36,408/month** and a 12-GPU self-hosted cluster with dedicated ops lands at **\$34,032/month**.

## Build it step by step

Run this pure-Python 3 script to model the monthly cost crossover between Managed Pay-As-You-Go, Managed Provisioned Throughput, and Self-Hosted GPUs across three traffic tiers.

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Workload:
    name: str
    requests_per_month: int
    avg_input_tokens: int
    avg_output_tokens: int
    peak_to_avg_ratio: float


def managed_payg_cost(w: Workload, in_per_m: float = 2.50, out_per_m: float = 10.00,
                      guardrail_per_1k_req: float = 0.75) -> dict:
    in_cost = (w.requests_per_month * w.avg_input_tokens / 1_000_000) * in_per_m
    out_cost = (w.requests_per_month * w.avg_output_tokens / 1_000_000) * out_per_m
    guard_cost = (w.requests_per_month / 1_000) * guardrail_per_1k_req
    return {"compute": in_cost + out_cost, "guardrails": guard_cost, "ops_fte": 0.0,
            "total": in_cost + out_cost + guard_cost}


def managed_provisioned_cost(w: Workload, ptu_hourly: float = 2.20, ptus_needed: int = 4) -> dict:
    compute = ptu_hourly * ptus_needed * 730
    guard_cost = (w.requests_per_month / 1_000) * 0.50
    return {"compute": compute, "guardrails": guard_cost, "ops_fte": 0.0,
            "total": compute + guard_cost}


def self_hosted_cost(w: Workload, gpu_hourly: float = 3.20, gpus_for_peak: int = 4,
                     ops_fte_monthly: float = 6000.0) -> dict:
    # Self-hosted pays for peak-provisioned GPUs 24/7 plus SRE/MLOps time.
    compute = gpu_hourly * gpus_for_peak * 730
    return {"compute": compute, "guardrails": 0.0, "ops_fte": ops_fte_monthly,
            "total": compute + ops_fte_monthly}


def main() -> None:
    workloads = [
        Workload("pilot_50k", 50_000, 1_200, 300, peak_to_avg_ratio=5.0),
        Workload("growth_1m", 1_000_000, 1_200, 300, peak_to_avg_ratio=3.5),
        Workload("scale_15m", 15_000_000, 1_200, 300, peak_to_avg_ratio=2.0),
    ]
    print(f"{'Workload':<12} {'PAYG ($/mo)':>12} {'Prov ($/mo)':>12} {'Self ($/mo)':>12}  Cheapest")
    print("-" * 64)
    for w in workloads:
        payg = managed_payg_cost(w)["total"]
        ptus = 2 if w.requests_per_month < 500_000 else (4 if w.requests_per_month < 5_000_000 else 18)
        prov = managed_provisioned_cost(w, ptus_needed=ptus)["total"]
        gpus = 2 if w.requests_per_month < 500_000 else (4 if w.requests_per_month < 5_000_000 else 12)
        self_h = self_hosted_cost(w, gpus_for_peak=gpus)["total"]
        options = {"Managed PAYG": payg, "Managed Prov": prov, "Self-Hosted": self_h}
        best = min(options, key=options.get)
        print(f"{w.name:<12} {payg:>12,.2f} {prov:>12,.2f} {self_h:>12,.2f}  {best}")


if __name__ == "__main__":
    main()
```

Observed output:

```text
Workload      PAYG ($/mo)  Prov ($/mo)  Self ($/mo)  Cheapest
----------------------------------------------------------------
pilot_50k          337.50     3,237.00    10,672.00  Managed PAYG
growth_1m        6,750.00     6,924.00    15,344.00  Managed PAYG
scale_15m      101,250.00    36,408.00    34,032.00  Self-Hosted
```

## Common mistakes and debugging

- **Treating a managed API as a data-governance silver bullet:** Managed platforms do not automatically redact PII from your prompts or prevent your tool code from leaking secrets. Configure IAM boundaries, private endpoints, and output filters explicitly.
- **Forgetting output-token asymmetry:** Output tokens typically cost 3×–5× more than input tokens. A verbose chain-of-thought prompt on a managed API can triple your bill even when request volume stays flat.
- **Ignoring ops labor in TCO comparisons:** Comparing raw GPU hourly rates against per-token pricing without adding MLOps/SRE on-call hours makes self-hosting look artificially cheap at low and medium scale.

## Interview practice

1. **Question:** A startup wants to fine-tune and self-host Llama 3 70B on 4× H100s for 100k monthly requests. How would you evaluate that proposal?
   **Answer:** Show the utilization math: 100k requests/month averages ~0.04 req/s, leaving 4× H100s >95% idle while costing ~\$9,300/month in GPUs plus engineering time. Recommend starting on Managed PAYG (\$500–\$1,000/month) and revisiting self-hosting only after volume and steady utilization cross the break-even point.
2. **Question:** Where does the cloud provider's responsibility end on AWS Bedrock or Vertex AI?
   **Answer:** The provider secures and operates the inference cluster, base weights, and regional APIs. The customer owns IAM policies, VPC private networking, prompt/RAG data quality, tool-execution sandboxing, and domain evaluation.

> [!cheatsheet]
> **Managed AI Platform Cheat Sheet**
> - **Unified APIs:** Bedrock `Converse`, Vertex AI `generateContent`, Azure AI Foundry `chat/completions`.
> - **Provider owns:** GPU fleet, vLLM/TensorRT serving, batching, KV cache, base-model patching.
> - **You own:** Prompts, RAG data, tool code, IAM/VPC config, evals, cost caps.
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

A managed AI platform puts multiple frontier and open-weight models behind one cloud-authenticated API while absorbing GPU operations, scaling, and base-model patching. Your team retains ownership of prompts, retrieval data, tool code, IAM/network posture, and evaluation—making Managed PAYG the fastest, most capital-efficient starting point for most workloads.

---

Next: [Hosted Model Services on the Major Clouds](../01-hosted-model-services-on-the-major-clouds/README.md) · Track overview: [Track: Managed AI Platforms](../README.md)
