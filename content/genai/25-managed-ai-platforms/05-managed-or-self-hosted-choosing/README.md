# Managed or Self-Hosted: Choosing

**Track 25: Managed AI Platforms · Lesson 6 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> **In 60 seconds:** Choosing between a managed AI platform and self-hosted inference (vLLM/SGLang on your own GPUs) comes down to three axes: **utilization-adjusted TCO** (including SRE/MLOps labor and peak-to-average headroom), **control & lock-in** (custom weights, KV-cache tuning, multi-cloud portability), and **hard compliance gates** (air-gapped VPCs, strict data residency, zero-data-retention). Most teams start managed, use hybrid routing for bulk/embedding workloads, and self-host only when steady utilization or compliance forces it.

> [!key]
> **Key takeaway:** Never justify self-hosting with raw GPU hourly math alone—include peak-to-average headroom, HA redundancy, SRE on-call cost, and compliance gates to produce a decision you can defend in an architecture review.

<!-- play: genai-cloud-cost -->

## Why this matters

Architects regularly get asked: *"Should we run vLLM on our own Kubernetes GPU nodes or stay on Bedrock/Vertex/Foundry?"* Guessing based on hype leads to expensive mistakes: either paying 3× too much in per-token bills at massive steady scale, or burning \$15,000/month on idle H100s and on-call engineering for a low-volume internal tool.

The trap is that raw GPU hourly rates look deceptively cheap on a napkin (`$3.50/hr` for an H100 vs. `$10/1M` output tokens). Napkin math ignores three real-world multipliers: **peak-to-average traffic ratios** (you must provision GPUs for 10 AM Tuesday, not 3 AM Sunday), **multi-AZ high availability** (a single GPU node is a single point of failure), and **human engineering time** (CUDA upgrades, vLLM memory leaks, autoscaler tuning, and on-call rotations). A structured decision framework turns this into an objective engineering call—and tells you exactly when to revisit it.

## How it works

### Cost, control and lock-in

1. **Utilization-adjusted TCO:**
   - **Managed PAYG** scales linearly with tokens (`$0` idle cost). Ideal when traffic is low or spiky (`utilization < 30%`).
   - **Managed Provisioned Throughput (PTU)** lowers per-token cost for steady baseline traffic while keeping GPU ops, multi-AZ failover, and driver patching with the cloud provider.
   - **Self-Hosted (vLLM / TGI / SGLang)** has high fixed costs (GPUs sized for *peak* load + HA redundancy + 0.5–1.0 FTE MLOps/SRE), so it only wins on cost when GPU utilization is high (`>= 45%–60%`) and sustained.
2. **Control:** Self-hosting lets you serve custom merged weights, quantized AWQ/FP8 checkpoints, custom speculative decoding, LoRA multi-tenancy, and deterministic model versions that never get silently deprecated by an upstream vendor.
3. **Lock-in:** Managed *models* accessed through an OpenAI-compatible or thin gateway layer have low lock-in; managed *agents, knowledge bases, and proprietary guardrail schemas* have high lock-in.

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

### Hybrid Serving Architecture: Best of Both Worlds

The choice is rarely binary. Many mature production platforms use a **hybrid router** that splits traffic by task complexity and volume:

```mermaid
flowchart LR
    Req["Incoming Request"] --> Router["Lightweight Classifier / Router"]
    Router -->|"80% Bulk: Embeddings, PII, Routing"| Self["Self-Hosted vLLM 8B<br/>(1-2x L40S in Private VPC)"]
    Router -->|"20% Complex Reasoning & Burst"| Managed["Managed Frontier API<br/>(Bedrock / Vertex / Foundry via PrivateLink)"]
    Self --> Obs["Unified Eval & Cost Telemetry"]
    Managed --> Obs
```

By offloading high-volume, predictable tasks (embeddings, intent classification, PII scrubbing, simple extraction) to a compact 8B model on 1–2 mid-tier GPUs (`L40S` / `A10G`), you slash per-token spend by 70–85% while keeping frontier reasoning (`Claude Sonnet`, `Gemini Pro`, `GPT-4o`) and traffic-burst overflow on Managed PAYG.

### Compliance, data residency, and ZDR

- **Zero Data Retention (ZDR) & Private Networking:** All three major clouds offer ZDR agreements (prompts/outputs not logged for training) and private VPC endpoints (`PrivateLink`, `PSC`, `Private Endpoint`).
- **Customer-Managed Keys (CMK) & BAAs:** Regulated healthcare (HIPAA), finance (PCI-DSS / SOC 2), and government workloads routinely run on Bedrock, Vertex AI, and Azure AI Foundry under signed Business Associate Agreements (BAAs) with CMK encryption.
- **Data Residency:** Pin regional endpoints (`eu-central-1`, `europe-west4`, `swedencentral`) rather than global/cross-region profiles when GDPR or national rules apply.
- **Air-Gapped / Classified Enclaves:** If outbound cloud API calls are prohibited entirely, self-hosting inside your own enclave is mandatory regardless of token volume.

### Structured Platform Matrix: Managed PAYG vs. PTU vs. Hybrid vs. Self-Hosted vLLM

| Dimension | Managed PAYG (Bedrock / Vertex / Foundry) | Managed Provisioned (PTU) | Hybrid (Self-Hosted 8B + Managed Frontier) | Full Self-Hosted (vLLM / SGLang) |
| :--- | :--- | :--- | :--- | :--- |
| **IAM & Auth** | Cloud IAM (STS, ADC, Entra ID) | Cloud IAM (STS, ADC, Entra ID) | Cloud IAM + internal mTLS/JWT for vLLM | Custom API gateway (mTLS, JWT, RBAC) |
| **VPC & Network** | PrivateLink / PSC / Private Endpoint | PrivateLink / PSC / Private Endpoint | Private VPC for 8B + PrivateLink for frontier | 100% inside your private VPC / air-gap |
| **Pricing Model** | Pure per-token (`$0` idle cost) | Hourly/monthly reserved capacity | Fixed small GPU floor + PAYG frontier | Fixed 24/7 GPU fleet + storage + SRE FTE |
| **PTU / Capacity** | Shared multi-tenant pool (subject to 429) | Dedicated reserved throughput SLA | Dedicated 8B + elastic frontier burst | Dedicated GPUs sized for peak + HA |
| **Guardrails** | Native (Bedrock Guardrails / Content Safety) | Native platform guardrails | Local classifier + native guardrails | Must build/host your own (Llama Guard) |
| **Vendor Lock-in** | Low (with thin `ModelClient` wrapper) | Medium (1–6 mo term commitment) | Low (portable router + open weights) | Very low (you own weights & runtime) |
| **Ops Burden** | Near zero | Near zero | Low–medium (1 small GPU pool) | High (CUDA, KV cache, autoscaling, on-call) |

### A decision you can defend

A defensible Architecture Decision Record (ADR) states four things explicitly:
1. **Workload profile:** Monthly token volume, output-to-input ratio, and peak-to-average ratio.
2. **Hard compliance gates:** Residency, ZDR, BAA/HIPAA, air-gap, and custom-weight requirements.
3. **Full TCO:** Including HA GPU count, peak headroom, and MLOps/SRE FTE—not just raw GPU hourly rates.
4. **A quantitative re-evaluation trigger:** E.g., *"Start on Managed PAYG; revisit Provisioned Throughput if monthly spend exceeds \$5,000 for two consecutive quarters, or Self-Hosted vLLM if steady utilization exceeds 50% and monthly spend exceeds \$20,000."*

#### Break-Even Sensitivity: How Utilization Shifts the Winner

Because Managed PAYG has zero fixed floor (`$0` at idle) while Self-Hosted starts at a steep fixed floor (`2 GPUs + MLOps FTE ≈ $10,610/mo`), utilization and peak-to-average ratio dictate the winner more than per-token list price:

| Monthly Volume | Peak-to-Avg | Avg GPU Util | Managed PAYG | Self-Hosted (HA + Ops) | Winner & Margin |
| :--- | :---: | :---: | ---: | ---: | :--- |
| **100M tokens** | 5.0× | 4% | \$300 | \$10,610 | **Managed PAYG** (35× cheaper) |
| **500M tokens** | 3.5× | 16% | \$1,500 | \$13,165 | **Managed PAYG** (8.8× cheaper) |
| **2,000M tokens** | 2.5× | 38% | \$6,000 | \$18,275 | **Managed PAYG / PTU** (3× cheaper) |
| **8,000M tokens** | 1.5× | 68% | \$24,000 | \$23,385 | **Self-Hosted** (breaks even) |
| **20,000M tokens** | 1.3× | 78% | \$60,000 | \$38,715 | **Self-Hosted** (35% cheaper) |

#### Hidden Operational Costs of Self-Hosting

When teams estimate self-hosted vLLM costs, they routinely forget five infrastructure items:
1. **Multi-AZ High Availability:** Running 1 GPU node means every AZ blip or spot preemption causes a 100% outage. Production requires `>= 2` replicas across AZs.
2. **Model Weight Storage & Pull Bandwidth:** Keeping 70B FP16/FP8 checkpoints in fast NVMe/S3 cache across nodes adds storage and cross-AZ transfer costs.
3. **Autoscaling Warm Pool:** Because loading 70B weights into VRAM takes 3–8 minutes, you must maintain warm standby headroom rather than scaling from zero.
4. **Guardrail & Observability Stack:** Managed platforms bundle PII/toxicity filters and token-metering metrics; self-hosting requires running your own classifiers (e.g., Llama Guard + Presidio) and Prometheus/DCGM GPU exporters.
5. **Security Patching & Driver Cadence:** You own CVE patching for CUDA, PyTorch, vLLM, and container base images on an ongoing basis.

#### Exit Strategy: Avoiding One-Way Doors

Whichever option you pick today, keep the migration door open:
- **Standardize the wire contract:** Speak OpenAI-compatible `chat/completions` or a thin internal `ModelClient` interface across all services.
- **Decouple retrieval & evals:** Keep your golden eval dataset and chunking logic in your own repository—never locked inside a proprietary console wizard.
- **Shadow-test before switching:** When crossing the break-even threshold, mirror 5% of production traffic asynchronously to the candidate self-hosted vLLM or PTU endpoint and compare p95 latency and eval scores for two weeks before cutting over.

#### GPU VRAM & Quantization Quick-Reference for Self-Hosting

When estimating `gpus_needed` for self-hosted vLLM, memory bandwidth and VRAM—not just FLOPS—set the floor:
- **70B Model in FP16 (`~140 GB` weights):** Requires at least **2× H100 80GB** (`160 GB` total VRAM) just to load weights, leaving minimal room for long-context KV caches; production concurrency often demands 4× H100s per replica.
- **70B Model in FP8 / AWQ 4-bit (`~38–70 GB` weights):** Fits on **1–2× H100 80GB** or **2× L40S 48GB** with ample KV-cache headroom, cutting GPU count by 2× while typically retaining >98% of FP16 eval accuracy.
- **8B Model in FP8/FP16 (`~8–16 GB` weights):** Runs comfortably on a single **L4 24GB** or **L40S 48GB**, making it ideal for the compact tier of a Hybrid architecture.

#### Architecture Review Sign-Off Checklist

Before approving either a Managed or Self-Hosted design doc, verify:
1. Peak-to-average ratio is measured (or conservatively estimated at 3×–5× for interactive apps).
2. Self-hosted TCO includes `>= 2` AZs for HA plus MLOps/SRE on-call FTE.
3. Compliance gates (ZDR, BAA, PrivateLink/PSC, regional pinning) are explicitly listed.
4. A quantitative re-evaluation trigger (monthly spend + utilization threshold) is documented.

#### Spot vs. On-Demand vs. Reserved GPU Economics

If you do self-host vLLM, how you purchase GPU capacity dramatically changes both TCO and reliability:

| Capacity Tier | Typical Discount | Preemption Risk | Best Workload Fit |
| :--- | :---: | :--- | :--- |
| **On-Demand GPUs** | 0% (baseline) | None (subject to AZ stockouts) | Initial self-hosted rollout, burst capacity |
| **Spot / Preemptible GPUs** | 60%–70% off | High (30s–2m eviction notice) | Offline batch inference, async evals, non-critical workers |
| **1-Yr / 3-Yr Reserved** | 30%–55% off | None (dedicated reservation) | Steady 24/7 production baseline after PMF |

Never run interactive user-facing traffic 100% on Spot GPUs without either On-Demand/Reserved baseline replicas or automatic fallback to a Managed PAYG API during Spot evictions.

#### Latency vs. Throughput: Continuous Batching & KV Cache

Managed platforms and self-hosted vLLM both use **continuous batching** and **PagedAttention** to share GPU memory across concurrent requests. As batch size rises, aggregate throughput (`tokens/sec`) increases, but individual request Inter-Token Latency (**ITL**) degrades slightly. Always benchmark **both** p95 TTFT and p95 ITL at your expected peak concurrency—not just single-request latency on an idle GPU.

### Constructed Engineering Scenario

> [!NOTE]
> **Hypothetical Failure Scenario: Under-Sized Self-Hosted Cluster Causes Peak Queue Spikes**
>
> A digital-health startup processing **400M tokens/month** rejects AWS Bedrock over perceived "high per-token costs" and deploys a self-hosted 70B model on **2× A100 80GB GPUs** (`$2.80/hr` each) in a single Kubernetes cluster, sized for their *average* load (`~150 tokens/sec`).
>
> **The math & failure:**
> - **Monthly GPU + ops cost:** `2 × $2.80 × 730 = $4,088/mo` in GPUs + `0.5 FTE` MLOps (`~$6,500/mo`) + managed NAT/ingress (`$400/mo`) = **`$10,988/month`**.
> - **Peak failure:** Clinic traffic spikes **4×** between 9 AM and 12 PM (`~600 tokens/sec`). The 2-GPU cluster saturates its KV cache, queueing requests and pushing p99 latency from **1.6 s** to **9.2 s**—breaking their clinical UI timeout.
> - **Alternative cost on Managed PAYG:** `400M` blended tokens at `$3.00/1M` on Bedrock (under an AWS HIPAA BAA + PrivateLink) costs **`$1,200/month`** with elastic burst absorption and **1.4 s** p99 latency.
>
> **Root cause:** Sizing self-hosted GPUs for *average* throughput instead of *peak* throughput and omitting SRE labor from the TCO comparison.
>
> **Fix:** Move clinical inference to Managed PAYG with HIPAA BAA, PrivateLink, and ZDR—cutting monthly TCO by **89%** (`$10,988 -> $1,200`) and eliminating peak-hour queue timeouts. Set a re-evaluation trigger at `$15,000/month` steady spend.

### Worked example: Five real-world scenarios

- **`spiky_saas` (300M tokens/mo, 15% utilization):** Managed PAYG = **\$900.00/mo** vs. Self-Hosted = **\$13,165.00/mo** → **Managed PAYG**.
- **`fintech_eu` (1,200M tokens/mo, 55% util, ZDR):** Managed PTU = **\$2,520.00/mo** vs. PAYG **\$3,600.00/mo** vs. Self-Hosted **\$15,720.00/mo** → **Managed Provisioned + ZDR**.
- **`hybrid_support` (2,500M tokens/mo, 80% simple classification):** Hybrid (1× L40S for 80% + Managed PAYG for 20%) = **\$4,314.00/mo**, beating PAYG (**\$7,500.00/mo**), PTU (**\$5,775.00/mo**), and Self-Hosted (**\$25,940.00/mo**).
- **`high_vol_batch` (4,500M tokens/mo, 75% util, custom weights):** Custom weights + high utilization forces **Self-Hosted (10 GPUs)**.
- **`defense_enclave` (150M tokens/mo, air-gapped):** Even though PAYG is \$450.00/mo, the air-gap gate forces **Self-Hosted**.

## Build it step by step

Run this pure-Python 3 decision evaluator to compute monthly TCO across **Managed PAYG**, **Managed PTU**, **Hybrid**, and **Self-Hosted vLLM**, apply compliance gates, emit re-evaluation triggers, and verify edge-case unit tests.

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Requirements:
    name: str
    monthly_tokens_m: float
    utilization: float
    air_gapped: bool
    custom_weights: bool
    zero_data_retention: bool
    simple_task_share: float = 0.0  # Fraction of tokens suitable for compact 8B/classifier model


@dataclass(frozen=True)
class DecisionReport:
    name: str
    payg_usd: float
    ptu_usd: float
    hybrid_usd: float
    self_hosted_usd: float
    gpus_needed: int
    verdict: str
    re_eval_trigger: str


def evaluate_choice(req: Requirements) -> DecisionReport:
    # 1. Managed PAYG ($3.00 / 1M blended tokens)
    payg_cost = req.monthly_tokens_m * 3.00

    # 2. Managed PTU ($2.10 / 1M effective at high steady utilization, min $2,200/mo floor)
    ptu_cost = max(2_200.0, req.monthly_tokens_m * (2.10 / max(req.utilization, 0.25)) * 0.55)

    # 3. Self-Hosted vLLM (H100 @ $3.50/hr * 730h + $5,500/mo MLOps; HA min 2 GPUs unless air-gapped single-node)
    min_gpus = 1 if req.air_gapped and req.monthly_tokens_m < 300 else 2
    gpus_needed = max(min_gpus, round((req.monthly_tokens_m / 600.0) / max(req.utilization, 0.05)))
    self_cost = gpus_needed * 3.50 * 730 + 5_500.0

    # 4. Hybrid: compact self-hosted (1x L40S @ $1.80/hr + $1,500 ops) for simple_task_share + Managed PAYG for remainder
    if req.simple_task_share > 0.0 and not req.air_gapped:
        managed_rem = req.monthly_tokens_m * (1.0 - req.simple_task_share) * 3.00
        hybrid_cost = managed_rem + (1.80 * 730) + 1_500.0
    else:
        hybrid_cost = float("inf")

    if req.air_gapped:
        verdict = "Self-Hosted (air-gap gate)"
        trigger = "Mandatory enclave policy; review GPU utilization quarterly."
    elif req.custom_weights and req.utilization >= 0.45:
        verdict = "Self-Hosted (custom weights + high util)"
        trigger = "Review quantized FP8/AWQ throughput every 6 months."
    elif hybrid_cost < min(payg_cost, ptu_cost, self_cost) and not req.custom_weights:
        verdict = "Hybrid (Self-Hosted 8B + Managed Frontier)"
        trigger = "Revisit full self-hosting if frontier share > 50% and spend > $15k/mo."
    elif payg_cost <= min(ptu_cost, self_cost) and not req.custom_weights:
        verdict = "Managed PAYG + ZDR" if req.zero_data_retention else "Managed PAYG"
        trigger = "Re-evaluate PTU when monthly spend exceeds $5,000 for 2 consecutive quarters."
    elif ptu_cost < self_cost and not req.custom_weights:
        verdict = "Managed Provisioned + ZDR" if req.zero_data_retention else "Managed Provisioned (PTU)"
        trigger = "Re-evaluate Self-Hosted vLLM if steady utilization > 60% and spend > $20k/mo."
    else:
        verdict = "Self-Hosted vLLM"
        trigger = "Review GPU utilization and Spot/Reserved mix quarterly."

    return DecisionReport(
        name=req.name,
        payg_usd=round(payg_cost, 2),
        ptu_usd=round(ptu_cost, 2),
        hybrid_usd=round(hybrid_cost, 2) if hybrid_cost != float("inf") else 0.0,
        self_hosted_usd=round(self_cost, 2),
        gpus_needed=gpus_needed,
        verdict=verdict,
        re_eval_trigger=trigger,
    )


def run_tests() -> None:
    # 1. Air-gap forces Self-Hosted even at low volume.
    air = evaluate_choice(Requirements("enclave", 150, 0.20, air_gapped=True, custom_weights=False, zero_data_retention=True))
    assert "Self-Hosted" in air.verdict and air.payg_usd < air.self_hosted_usd

    # 2. Spiky low-volume SaaS picks Managed PAYG.
    spiky = evaluate_choice(Requirements("spiky", 300, 0.15, air_gapped=False, custom_weights=False, zero_data_retention=False))
    assert spiky.verdict == "Managed PAYG"

    # 3. High-volume custom-weights workload picks Self-Hosted.
    hv = evaluate_choice(Requirements("hv", 4500, 0.75, air_gapped=False, custom_weights=True, zero_data_retention=True))
    assert "Self-Hosted" in hv.verdict

    # 4. Hybrid workload (80% simple classification + 20% complex reasoning) wins on cost.
    hyb = evaluate_choice(Requirements("hyb", 2500, 0.50, air_gapped=False, custom_weights=False, zero_data_retention=False, simple_task_share=0.80))
    assert "Hybrid" in hyb.verdict and hyb.hybrid_usd < hyb.payg_usd


def main() -> None:
    run_tests()
    scenarios = [
        Requirements("spiky_saas", 300, 0.15, air_gapped=False, custom_weights=False, zero_data_retention=False),
        Requirements("fintech_eu", 1200, 0.55, air_gapped=False, custom_weights=False, zero_data_retention=True),
        Requirements("hybrid_support", 2500, 0.50, air_gapped=False, custom_weights=False, zero_data_retention=False, simple_task_share=0.80),
        Requirements("high_vol_batch", 4500, 0.75, air_gapped=False, custom_weights=True, zero_data_retention=True),
        Requirements("defense_enclave", 150, 0.20, air_gapped=True, custom_weights=False, zero_data_retention=True),
    ]
    print(f"{'Scenario':<16} {'PAYG($)':>10} {'PTU($)':>10} {'Hybrid($)':>10} {'Self($)':>10} {'GPUs':>5}  Recommendation")
    print("-" * 98)
    for s in scenarios:
        r = evaluate_choice(s)
        hyb_str = f"{r.hybrid_usd:,.2f}" if r.hybrid_usd > 0 else "N/A"
        print(f"{r.name:<16} {r.payg_usd:>10,.2f} {r.ptu_usd:>10,.2f} {hyb_str:>10} {r.self_hosted_usd:>10,.2f} {r.gpus_needed:>5}  {r.verdict}")
    print("All assertions passed.")


if __name__ == "__main__":
    main()
```

Observed output:

```text
Scenario            PAYG($)     PTU($)  Hybrid($)    Self($)  GPUs  Recommendation
--------------------------------------------------------------------------------------------------
spiky_saas           900.00   2,200.00        N/A  13,165.00     3  Managed PAYG
fintech_eu         3,600.00   2,520.00        N/A  15,720.00     4  Managed Provisioned + ZDR
hybrid_support     7,500.00   5,775.00   4,314.00  25,940.00     8  Hybrid (Self-Hosted 8B + Managed Frontier)
high_vol_batch    13,500.00   6,930.00        N/A  31,050.00    10  Self-Hosted (custom weights + high util)
defense_enclave      450.00   2,200.00        N/A   8,055.00     1  Self-Hosted (air-gap gate)
All assertions passed.
```

## Common mistakes and debugging

- **Sizing self-hosted GPUs for average load instead of peak load:** Traffic is rarely flat. Sizing for average tokens/sec causes queue spikes and SLA breaches at peak; sizing for peak drops average utilization and raises TCO.
- **Confusing "model lock-in" with "platform lock-in":** Swapping `Converse` or `chat/completions` models is easy; migrating away from proprietary managed agent loops, knowledge bases, and guardrail schemas is hard.
- **Assuming compliance always requires self-hosting:** Regulated healthcare and fintech teams routinely run on Bedrock, Vertex AI, and Azure AI Foundry using BAAs, ZDR, KMS customer-managed keys, and Private Endpoints.
- **Ignoring cold-start and autoscaling lag on self-hosted GPUs:** Pulling a 40–140 GB model checkpoint into GPU VRAM during a traffic spike takes 3–10 minutes on Kubernetes—far too slow for interactive traffic without warm standby replicas or managed burst spillover.
- **Locking into 1-year GPU or PTU reservations before product-market fit:** Committing to multi-month PTUs or reserved GPU instances before prompt caching, model distillation, and traffic patterns stabilize traps you in capacity you cannot downgrade.

## Interview practice

1. **Question:** Your team spends \$2,000/month on Managed PAYG with spiky daytime traffic. An engineer proposes self-hosting an 8B model on 2× L40S GPUs to "save money." How do you respond?
   **Answer:** Show that 24/7 GPU compute (~\$2,600/mo) plus MLOps engineering time exceeds \$2,000/month while adding on-call risk and losing frontier-model fallback. Recommend staying on Managed PAYG (or optimizing prompts/caching/routing to smaller hosted models) until spend and steady utilization cross break-even.
2. **Question:** What is a "hybrid" serving architecture, and when does it shine?
   **Answer:** Routing high-volume, predictable tasks (like embeddings, classification, or PII redaction) to compact self-hosted models while sending complex reasoning or burst overflow to a managed frontier API. It shines when 70–85% of tokens are simple tasks that saturate a small, cheap GPU pool.
3. **Question:** Why is "GPU autoscaling" in Kubernetes much harder than CPU microservice autoscaling?
   **Answer:** LLM container images (CUDA + PyTorch + vLLM) are 10–20 GB and model weights are 15–140 GB, taking minutes to pull and load into VRAM. You cannot scale from 0 to 4 replicas in 5 seconds; you must either keep warm headroom or spill bursts to a managed API.
4. **Question:** How do you prevent vendor lock-in while still using managed AI platforms?
   **Answer:** Wrap model calls behind a thin OpenAI/Converse-compatible gateway, store prompts and orchestration in versioned code (ADK or DSPy) rather than cloud console forms, and avoid coupling your core business logic to proprietary managed-agent state formats.
5. **Question:** What distinguishes a workload that belongs on Managed PTU from one that belongs on Self-Hosted vLLM?
   **Answer:** Managed PTU gives you dedicated throughput SLAs and lower unit cost for steady high-volume *closed frontier models* (like Claude Sonnet or GPT-4o) with zero GPU ops; Self-Hosted vLLM makes sense when you run *open-weight/custom models*, need air-gapping, or have enough sustained volume to amortize an MLOps team.
6. **Question:** An enterprise CISO demands "no customer data leaves our cloud perimeter." Does that force self-hosting?
   **Answer:** Usually no—unless outbound cloud APIs are banned completely (air-gapped). AWS PrivateLink, GCP Private Service Connect + VPC Service Controls, and Azure Private Endpoints keep inference inside the cloud backbone with ZDR and CMK encryption.
7. **Question:** What should every Managed-vs-Self-Hosted Architecture Decision Record include so it ages well?
   **Answer:** Peak-adjusted token math, full SRE/MLOps FTE cost, explicit compliance gates, and a quantitative re-evaluation trigger (e.g., monthly spend and utilization thresholds) so the team knows exactly when to revisit the call.

> [!cheatsheet]
> **Managed vs. Self-Hosted Cheat Sheet**
> - **Choose Managed PAYG:** Low/spiky traffic (`< 30%` util), fast time-to-market, frontier models.
> - **Choose Managed Provisioned:** Steady high volume, predictable latency SLAs, no GPU ops.
> - **Choose Hybrid:** 70–80% simple bulk tasks on 1–2 small GPUs + complex/burst on Managed PAYG.
> - **Choose Self-Hosted (vLLM):** Air-gapped enclaves, custom/quantized weights, or sustained `>= 45%–60%` GPU utilization.
> - **Always include:** Peak-to-average ratio + HA redundancy + MLOps FTE + re-evaluation trigger.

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

Choosing between managed and self-hosted AI is an engineering trade-off across utilization-adjusted TCO, operational control, and compliance gates. Start managed for speed and zero idle cost, use hybrid routing when bulk tasks can be offloaded to small GPUs, protect against lock-in with a thin gateway abstraction, and self-host when air-gaps, custom weights, or high steady utilization make the math clear.

---

Previous: [DSPy: Programming Prompts Instead of Writing Them](../04-dspy-programming-prompts-instead-of-writing-them/README.md) · Next: [Capstone: Build the Same Assistant Two Ways](../06-capstone-build-the-same-assistant-two-ways/README.md) · Track overview: [Track: Managed AI Platforms](../README.md)
