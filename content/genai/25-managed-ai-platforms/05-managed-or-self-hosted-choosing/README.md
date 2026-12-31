# Managed or Self-Hosted: Choosing

**Track 25: Managed AI Platforms · Lesson 6 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> **In 60 seconds:** Choosing between a managed AI platform and self-hosted inference (vLLM/SGLang on your own GPUs) comes down to three axes: **utilization-adjusted TCO** (including SRE/MLOps labor), **control & lock-in** (custom weights, KV-cache tuning, multi-cloud portability), and **hard compliance gates** (air-gapped VPCs, strict data residency, zero-data-retention). Most teams start managed, use hybrid routing for bulk/embedding workloads, and self-host only when steady utilization or compliance forces it.

> [!key]
> **Key takeaway:** Never justify self-hosting with raw GPU hourly math alone—include peak-to-average headroom, SRE on-call cost, and compliance gates to produce a decision you can defend in an architecture review.

<!-- play: genai-cloud-cost -->

## Why this matters

Architects regularly get asked: *"Should we run vLLM on our own Kubernetes GPU nodes or stay on Bedrock/Vertex/Foundry?"* Guessing based on hype leads to expensive mistakes: either paying 3× too much in per-token bills at massive steady scale, or burning \$15,000/month on idle H100s and on-call engineering for a low-volume internal tool. A structured decision framework turns this into an objective engineering call.

## How it works

### Cost, control and lock-in

1. **Utilization-adjusted TCO:**
   - **Managed PAYG** scales linearly with tokens (`$0` idle cost). Ideal when traffic is low or spiky (`utilization < 30%`).
   - **Managed Provisioned Throughput** lowers per-token cost for steady baseline traffic while keeping GPU ops with the cloud provider.
   - **Self-Hosted (vLLM / TGI / SGLang)** has high fixed costs (GPUs sized for *peak* load + 0.5–1.0 FTE MLOps/SRE), so it only wins on cost when GPU utilization is high (`>= 45%–60%`) and sustained.
2. **Control:** Self-hosting lets you serve custom merged weights, quantized AWQ/FP8 checkpoints, custom speculative decoding, and deterministic model versions that never get silently deprecated.
3. **Lock-in:** Managed *models* accessed through an OpenAI-compatible or gateway layer have low lock-in; managed *agents, knowledge bases, and proprietary guardrails* have high lock-in.

```mermaid
flowchart TD
    Start["New AI Workload"] --> Gate1{"Air-gapped or<br/>strict custom weights?"}
    Gate1 -- Yes --> Self["Self-Hosted<br/>(vLLM / SGLang in VPC)"]
    Gate1 -- No --> Gate2{"Steady GPU utilization<br/>>= 45% and high volume?"}
    Gate2 -- Yes --> Compare{"Provisioned Throughput<br/>cheaper than Self + Ops?"}
    Compare -- Yes --> Prov["Managed Provisioned<br/>+ Private Endpoint"]
    Compare -- No --> Self
    Gate2 -- No --> PAYG["Managed PAYG<br/>+ ZDR / Private Endpoint"]
```

### Compliance and data residency

- **Zero Data Retention (ZDR) & Private Networking:** All three major clouds offer ZDR agreements (prompts/outputs not logged for training) and private VPC endpoints (`PrivateLink`, `PSC`, `Private Endpoint`).
- **Data Residency:** Pin regional endpoints (`eu-central-1`, `europe-west4`) rather than global/cross-region profiles when GDPR or national rules apply.
- **Air-Gapped / Classified Enclaves:** If outbound cloud API calls are prohibited entirely, self-hosting inside your own enclave is mandatory regardless of token volume.

### A decision you can defend

A defensible architecture doc states:
1. Monthly token volume and peak-to-average ratio,
2. Hard compliance gates (residency, ZDR, air-gap, custom weights),
3. Full TCO including MLOps FTE, and
4. A **re-evaluation trigger** (e.g., *"Start on Managed PAYG; revisit Provisioned Throughput or Self-Hosted vLLM if monthly token spend exceeds \$15,000/month for two consecutive quarters"*).

### Worked example: Four real-world scenarios

- **`spiky_saas` (300M tokens/mo, 15% utilization):** Managed PAYG = **\$900/mo** vs. Self-Hosted = **\$13,165/mo** → **Managed PAYG**.
- **`fintech_eu` (800M tokens/mo, 40% util, ZDR):** Managed = **\$2,400/mo** vs. Self-Hosted = **\$13,165/mo** → **Managed Provisioned + ZDR**.
- **`high_vol_batch` (4,500M tokens/mo, 75% util, custom weights):** Managed PAYG = **\$13,500/mo** and requires custom weights → **Self-Hosted**.
- **`defense_enclave` (150M tokens/mo, air-gapped):** Even though PAYG is \$450/mo, the air-gap gate forces **Self-Hosted**.

## Build it step by step

Run this pure-Python 3 decision evaluator to compute monthly TCO and apply compliance gates across four workload profiles.

```python
from dataclasses import dataclass


@dataclass
class Requirements:
    name: str
    monthly_tokens_m: float
    utilization: float
    air_gapped: bool
    custom_weights: bool
    zero_data_retention: bool


def evaluate_choice(req: Requirements) -> dict:
    # Managed PAYG ($3.00 / 1M blended tokens) vs Self-Hosted (H100 @ $3.50/hr + $5,500/mo MLOps).
    payg_cost = req.monthly_tokens_m * 3.00
    gpus_needed = max(1, round((req.monthly_tokens_m / 600.0) / max(req.utilization, 0.05)))
    self_cost = gpus_needed * 3.50 * 730 + 5500.0

    if req.air_gapped:
        verdict = "Self-Hosted (air-gap gate)"
    elif req.custom_weights and req.utilization >= 0.45:
        verdict = "Self-Hosted (custom weights + high utilization)"
    elif payg_cost < self_cost and not req.custom_weights:
        verdict = "Managed Provisioned + ZDR" if req.zero_data_retention else "Managed PAYG"
    else:
        verdict = "Self-Hosted vLLM"

    return {"name": req.name, "payg": payg_cost, "self": self_cost, "gpus": gpus_needed, "verdict": verdict}


def main() -> None:
    scenarios = [
        Requirements("spiky_saas", monthly_tokens_m=300, utilization=0.15,
                     air_gapped=False, custom_weights=False, zero_data_retention=False),
        Requirements("fintech_eu", monthly_tokens_m=800, utilization=0.40,
                     air_gapped=False, custom_weights=False, zero_data_retention=True),
        Requirements("high_vol_batch", monthly_tokens_m=4500, utilization=0.75,
                     air_gapped=False, custom_weights=True, zero_data_retention=True),
        Requirements("defense_enclave", monthly_tokens_m=150, utilization=0.20,
                     air_gapped=True, custom_weights=False, zero_data_retention=True),
    ]
    print(f"{'Scenario':<17} {'PAYG ($/mo)':>12} {'Self ($/mo)':>12} {'GPUs':>5}  Recommendation")
    print("-" * 82)
    for s in scenarios:
        r = evaluate_choice(s)
        print(f"{r['name']:<17} {r['payg']:>12,.2f} {r['self']:>12,.2f} {r['gpus']:>5}  {r['verdict']}")


if __name__ == "__main__":
    main()
```

Observed output:

```text
Scenario           PAYG ($/mo)  Self ($/mo)  GPUs  Recommendation
----------------------------------------------------------------------------------
spiky_saas              900.00    13,165.00     3  Managed PAYG
fintech_eu            2,400.00    13,165.00     3  Managed Provisioned + ZDR
high_vol_batch       13,500.00    31,050.00    10  Self-Hosted (custom weights + high utilization)
defense_enclave         450.00     8,055.00     1  Self-Hosted (air-gap gate)
```

## Common mistakes and debugging

- **Sizing self-hosted GPUs for average load instead of peak load:** Traffic is rarely flat. Sizing for average tokens/sec causes queue spikes and SLA breaches at peak; sizing for peak drops average utilization and raises TCO.
- **Confusing "model lock-in" with "platform lock-in":** Swapping `Converse` or `chat/completions` models is easy; migrating away from proprietary managed agent loops and vector stores is hard.
- **Assuming compliance always requires self-hosting:** Regulated healthcare and fintech teams routinely run on Bedrock, Vertex AI, and Azure AI Foundry using BAAs, ZDR, KMS customer-managed keys, and Private Endpoints.

## Interview practice

1. **Question:** Your team spends \$2,000/month on Managed PAYG with spiky daytime traffic. An engineer proposes self-hosting an 8B model on 2× L40S GPUs to "save money." How do you respond?
   **Answer:** Show that 24/7 GPU compute plus MLOps engineering time exceeds \$2,000/month while adding on-call risk and losing frontier-model fallback. Recommend staying on Managed PAYG (or optimizing prompts/caching/routing to smaller hosted models) until spend and steady utilization cross break-even.
2. **Question:** What is a "hybrid" serving architecture?
   **Answer:** Routing high-volume, predictable tasks (like embeddings, classification, or PII redaction) to compact self-hosted models while sending complex reasoning or burst overflow to a managed frontier API.

> [!cheatsheet]
> **Managed vs. Self-Hosted Cheat Sheet**
> - **Choose Managed PAYG:** Low/spiky traffic (`< 30%` util), fast time-to-market, frontier models.
> - **Choose Managed Provisioned:** Steady high volume, predictable latency SLAs, no GPU ops.
> - **Choose Self-Hosted (vLLM):** Air-gapped enclaves, custom/quantized weights, or sustained `>= 45%–60%` GPU utilization.
> - **Always include:** Peak-to-average ratio + MLOps FTE + re-evaluation trigger.

## Quiz

<details>
<summary>1. Why does low utilization hurt self-hosted economics more than Managed PAYG?</summary>

**Answer:** Self-hosted GPUs and MLOps labor are fixed 24/7 costs regardless of idle time, whereas Managed PAYG charges only for tokens actually processed.
</details>

<details>
<summary>2. Which requirement forces self-hosting even at very low token volume?</summary>

**Answer:** An air-gapped network or strict enclave policy prohibiting any outbound cloud API calls.
</details>

<details>
<summary>3. What does Zero Data Retention (ZDR) mean on a managed AI platform?</summary>

**Answer:** The provider commits not to store prompts/completions beyond request processing or use them to train foundation models.
</details>

<details>
<summary>4. Which part of a managed AI platform creates the highest vendor lock-in?</summary>

**Answer:** Proprietary orchestration layers (managed agent runtimes, knowledge bases, and platform-specific guardrail schemas), rather than standard chat-completion APIs.
</details>

<details>
<summary>5. True or False: Regulated industries like finance and healthcare can never use managed AI platforms.</summary>

**Answer:** **False.** Cloud platforms support HIPAA/SOC2/PCI compliance via BAAs, ZDR, customer-managed KMS keys, and private VPC endpoints.
</details>

<details>
<summary>6. What should every "Managed vs. Self-Hosted" architecture decision include so it ages well?</summary>

**Answer:** A quantitative re-evaluation trigger (such as monthly spend or utilization thresholds) that prompts a review as traffic grows.
</details>

Test yourself with the full 16-question quiz: [Managed or Self-Hosted: Choosing Quiz](/practice/quiz/genai-25-05-managed-or-self-hosted-choosing/).

## References

- [AWS Bedrock Security & Data Protection](https://docs.aws.amazon.com/bedrock/latest/userguide/security.html)
- [Google Cloud Vertex AI Data Governance & Residency](https://cloud.google.com/vertex-ai/generative-ai/docs/data-governance)
- [vLLM Production Serving Architecture](https://docs.vllm.ai/en/latest/)

## Summary

Choosing between managed and self-hosted AI is an engineering trade-off across utilization-adjusted TCO, operational control, and compliance gates. Start managed for speed and zero idle cost, protect against lock-in with a thin gateway abstraction, and self-host when air-gaps, custom weights, or high steady utilization make the math clear.

---

Previous: [DSPy: Programming Prompts Instead of Writing Them](../04-dspy-programming-prompts-instead-of-writing-them/README.md) · Next: [Capstone: Build the Same Assistant Two Ways](../06-capstone-build-the-same-assistant-two-ways/README.md) · Track overview: [Track: Managed AI Platforms](../README.md)
