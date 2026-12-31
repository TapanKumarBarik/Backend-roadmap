# Hosted Model Services on the Major Clouds

**Track 25: Managed AI Platforms · Lesson 2 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> **In 60 seconds:** AWS Bedrock, Google Vertex AI, and Azure AI Foundry all host models behind regional endpoints with strict RPM/TPM quotas, private VPC networking (PrivateLink, Private Service Connect, Private Endpoint), and customisation paths ranging from prompt caching to LoRA fine-tuning and distilled models. Production reliability comes from treating quotas, regional failover, and private routing as first-class gateway logic.

> [!key]
> **Key takeaway:** Never hardcode a single cloud region or assume unlimited capacity—production hosted-model clients enforce private-network policies, track RPM/TPM quotas, and fail over across regions or providers on `429` throttling.

<!-- play: genai-api-route -->

## Why this matters

Calling a hosted model in a notebook takes five lines of SDK code. Running that same call in production breaks on three realities: **quotas** (`429 Too Many Requests` when a burst exceeds your tokens-per-minute limit), **regions** (data residency laws like GDPR requiring `europe-west4` or `eu-central-1`, while a frontier model may only be GA in `us-east-1`), and **private networking** (security teams forbidding LLM traffic from traversing the public internet).

Many teams discover the hard way that **TPM (Tokens Per Minute) is far easier to exhaust than RPM (Requests Per Minute)**. A RAG service sending 12,000-token prompts at just 20 requests per minute consumes 240,000 TPM—immediately saturating a default 200k TPM regional quota while RPM sits at 2% of its limit. Worse, naive SDK retry loops without jitter amplify the burst into a retry storm.

On top of that, when base models fall short on style, domain jargon, or latency, you must choose between prompt caching, retrieval-augmented generation (RAG), LoRA fine-tuning, or teacher-student distillation—each with very different hosting rules and minimum monthly commitments across Bedrock, Vertex AI, and Azure AI Foundry.

## How it works

### Calling hosted models

Each cloud wraps model inference in its own IAM and endpoint model, though all three now support streaming, tool calling, and structured JSON outputs:

| Feature | AWS Bedrock | Google Vertex AI | Azure AI Foundry |
| :--- | :--- | :--- | :--- |
| **Primary API** | `Converse` / `ConverseStream` | `generateContent` / Gemini SDK | `chat/completions` (Inference SDK) |
| **Auth mechanism** | IAM SigV4 / STS roles | OAuth2 / Service Account ADC | Entra ID / RBAC or API key |
| **Multi-region routing** | Cross-Region Inference Profiles | Global / Regional endpoints | Data Zone / Global Standard |
| **Streaming transport** | AWS EventStream binary framing | Server-Sent Events (SSE) / gRPC | Server-Sent Events (SSE) |

Using the cloud's native unified API (`Converse`, `generateContent`, `Azure AI Model Inference`) rather than raw model-specific JSON payloads (`InvokeModel` with Anthropic/Meta-specific bodies) lets you swap underlying models with a single `model_id` config change while keeping tool-use and streaming parsers identical.

#### Auth, Streaming, and Structured Output Mechanics

1. **Zero-Secret IAM Authentication:** In production, never embed static API keys in `.env` files. On AWS ECS/EKS, attach an IAM Task/IRSA role so the AWS SDK signs requests with short-lived STS credentials via SigV4. On GKE/Cloud Run, bind a Google Service Account via Workload Identity Federation (ADC). On Azure AKS/Container Apps, use Managed Identities with Entra ID RBAC (`Cognitive Services OpenAI User`).
2. **Structured Outputs (`response_format` / `toolConfig`):** When extracting JSON from unstructured text, prefer **constrained decoding** (strict JSON Schema mode on Azure/Vertex or strict `tool_use` schemas on Bedrock) over prompt-only "please return valid JSON." Constrained decoding guarantees syntactically valid JSON matching your schema at the token-sampling layer, eliminating `JSONDecodeError` retries.
3. **Batch vs. Real-Time Endpoints:** For offline jobs (nightly classification, eval scoring, document backfills), use **Batch Inference** (Bedrock Batch, Vertex AI Batch Prediction, Azure OpenAI Batch). Batch endpoints run against separate, much larger quota pools and cut token prices by **50%** in exchange for a 24-hour SLA window.

#### Normalizing Tool Calls and Stop Reasons Across Clouds

Even with unified SDKs, three subtle schema differences trip up multi-cloud gateways if you do not normalize them at your adapter boundary:
- **Stop reasons:** Bedrock `Converse` returns `end_turn`, `tool_use`, `max_tokens`, or `guardrail_intervened`. Azure `chat/completions` returns `stop`, `tool_calls`, `length`, or `content_filter`. Vertex AI returns `STOP`, `MAX_TOKENS`, `SAFETY`, or `FUNCTION_CALL` parts. Map all three to an internal enum (`COMPLETED`, `TOOL_CALL`, `TRUNCATED`, `BLOCKED`).
- **Tool-call IDs:** Bedrock and OpenAI/Azure require echoing back a unique `tool_call_id` / `toolUseId` in the subsequent tool-result message, whereas Gemini's `functionResponse` matches by `name` (though newer SDKs support IDs). Always generate and preserve deterministic IDs in your gateway's canonical message list.
- **System prompt placement:** Bedrock and Vertex AI accept `system` instructions as a top-level parameter separate from `messages`, whereas OpenAI/Azure pass `{"role": "system", ...}` as the first message. Keep system instructions separate in your internal `Request` dataclass and serialize per provider.

#### Cross-Region Inference Profiles vs. Single-Region Pinning

| Routing Mode | How It Works | Best For | Residency & Compliance Trade-Off |
| :--- | :--- | :--- | :--- |
| **Single-Region Pinning** | All requests hit one region (e.g., `eu-central-1` or `europe-west4`) | Strict GDPR / country-level data residency | Lower burst ceiling; requires your own gateway failover |
| **Geo-Fenced Cross-Region** | Routes across approved regions inside one boundary (Bedrock `us.` / `eu.`, Azure `DataZone`) | High availability + burst absorption within US or EU | Prompts stay inside US or EU, but may cross state/country lines within that zone |
| **Global Standard** | Routes to any available region worldwide | Non-sensitive dev/eval workloads needing max throughput | Data may leave your home geography; unsuitable for strict residency |

#### Streaming Timeouts and Connection Pooling

Hosted model endpoints have very different timeout characteristics from standard REST CRUD APIs:
- **Short connect timeout, long read timeout:** Set TCP/TLS connect timeouts to `2–3 s`, but allow `60–120 s` for non-streaming read timeouts (or `15–30 s` per-chunk idle timeout for streaming `ConverseStream` / SSE responses) so long reasoning outputs are not aborted mid-generation.
- **Reuse HTTP/2 / TLS connection pools:** Creating a fresh TLS handshake per LLM call adds `80–150 ms` to TTFT and risks ephemeral port exhaustion under bursty load. Keep a shared `boto3` / `httpx` / `aiohttp` client pool per worker process.

#### Five-Gate Fine-Tuning Readiness Checklist

Before committing engineering time and Provisioned Throughput budget to LoRA fine-tuning on Bedrock or Vertex AI, pass all five gates:
1. **Eval set exists:** You have at least 100–200 held-out, human-verified examples with a deterministic or calibrated metric.
2. **Prompting + Context Caching exhausted:** You already tested structured outputs, few-shot examples, and prompt caching on the base model.
3. **RAG / Grounding separated:** You are not trying to "teach" the model rapidly changing facts via weights (facts belong in RAG; style/format/classification belong in LoRA).
4. **Teacher-student gap measured:** A frontier model (`Sonnet` / `GPT-4o`) beats your target small model (`Haiku` / `Flash` / `8B`) by `> 8–10%`, confirming headroom for distillation or LoRA.
5. **Hosting TCO modeled:** You accounted for any mandatory Provisioned Throughput hourly hosting fees on the target cloud.

### Quotas, regions and private networking

1. **Quotas (RPM & TPM):** Managed services enforce **Requests Per Minute (RPM)** and **Tokens Per Minute (TPM)** per region and per model. Some platforms also apply an output-token multiplier (e.g., 1 output token counting as 3–5 input tokens against TPM) or a **Concurrency / Burndown** limit on long-context requests.
2. **Regions & Residency:** Cross-region inference profiles (e.g., Bedrock's `us.` or `eu.` inference profiles, or Azure's `DataZoneStandard`) automatically route traffic across approved geographies to absorb spikes, while strict regional endpoints pin data to a single jurisdiction.
3. **Private Networking:** Enterprise workloads route inference over private backbones so prompts never hit public DNS/internet:
   - **AWS:** VPC Interface Endpoints (`AWS PrivateLink`) to `bedrock-runtime.<region>.amazonaws.com`, paired with an Endpoint Policy restricting which IAM principals and models are reachable.
   - **GCP:** `Private Service Connect` (PSC) + `VPC Service Controls` perimeters to prevent data exfiltration outside the project perimeter.
   - **Azure:** `Azure Private Endpoint` on the Foundry / OpenAI resource with `publicNetworkAccess: Disabled` and Private DNS Zones (`privatelink.openai.azure.com`).

#### Quota Math: Why Output Multipliers and Retry Storms Break SLAs

When capacity-planning a hosted endpoint, remember three rules that trip up naive calculators:
- **Reserved + Actual Token Accounting:** Gateways estimate `prompt_tokens + max_tokens` at request admission, then reconcile against actual usage on completion. Setting `max_tokens=8192` when you only expect 300 output tokens can prematurely lock 8× your needed TPM budget.
- **Output-Token Weighting:** Some platforms weight output tokens at 3×–5× input tokens in Provisioned Throughput burndown because autoregressive decoding is memory-bandwidth bound.
- **Full-Jitter Exponential Backoff:** When a `429` arrives, honor the `Retry-After` header if present; otherwise sleep `random.uniform(0, min(max_cap, base * (2 ** attempt)))`. Fixed-interval retries synchronize across worker pods and turn a 2-second burst into a multi-minute outage.

```mermaid
flowchart LR
    Svc["App in Private VPC"] --> Policy{"Private Link<br/>Required?"}
    Policy -- Yes --> R1["Primary Region (PrivateLink)<br/>Quota: RPM/TPM"]
    R1 -- "429 Throttled" --> R2["Secondary Region (PrivateLink)<br/>Failover"]
    R1 -- "200 OK" --> Out["Model + Optional LoRA"]
    R2 -- "200 OK" --> Out
    Policy -- No --> Pub["Global / Cross-Region Endpoint"]
```

### Fine-tuning, prompt caching, and distillation

Before training custom weights, climb the customisation ladder from lowest operational friction to highest:

```mermaid
flowchart TD
    Base["1. Base Model + Prompting"] -->|"Static prefix >= 1,024 tokens"| Cache["2. Prompt / Context Caching<br/>(-50% to -90% input cost & TTFT)"]
    Cache -->|"Needs fresh private facts"| RAG["3. RAG / Grounding<br/>(Bedrock KB / Vertex Search)"]
    RAG -->|"Needs lower latency or cost"| Distill["4. Teacher-Student Distillation<br/>(Frontier teacher -> 8B/Mini student)"]
    RAG -->|"Needs strict domain format/tone"| LoRA["5. LoRA Fine-Tuning<br/>(Often requires PTU hosting)"]
```

- **Prompt Caching / Context Caching:** Caches long system prompts, tool schemas, or static documents on the server side, cutting input token cost and time-to-first-token (TTFT) by 50–90% without changing weights. Bedrock and Vertex AI require minimum prefix lengths (typically 1,024–2,048+ tokens) and a 5–60 minute TTL.
- **LoRA / Parameter-Efficient Fine-Tuning:** Trains lightweight adapter weights (`< 1%` of base parameters). Platforms like Bedrock (`Custom Model Import` / `Fine-Tuning`) and Vertex AI host your LoRA weights alongside the base model, though **many clouds require Provisioned Throughput (hourly capacity) to serve custom fine-tuned models** rather than pure PAYG.
- **Distillation:** Uses a large teacher model (e.g., `Claude Sonnet` or `GPT-4o`) to generate synthetic, verified training pairs for a smaller student model (`Haiku`, `Gemini Flash`, `GPT-4o-mini`, or `Llama 3 8B`), cutting per-call latency and token cost by 5×–10× while preserving task accuracy.

### Structured Platform Matrix: Hosted Model Services

| Dimension | AWS Bedrock | Google Vertex AI | Azure AI Foundry | Self-Hosted (vLLM / SGLang) |
| :--- | :--- | :--- | :--- | :--- |
| **IAM & Auth** | IAM roles, SigV4, STS temp tokens | Service Accounts, ADC, Workload Identity | Entra ID RBAC, Managed Identities | Custom API gateway (mTLS / JWT) |
| **VPC / Private Network** | AWS PrivateLink + VPC Endpoint Policies | Private Service Connect + VPC Service Controls | Azure Private Endpoint + VNet Integration | Native inside private VPC / K8s cluster |
| **Pricing & Quotas** | PAYG, Batch (50% off), Provisioned; regional RPM/TPM | PAYG, Batch, Provisioned, Context Cache; regional RPM/TPM | PAYG, Batch, PTU; Global/DataZone/Regional RPM/TPM | 24/7 GPU cost; capacity bounded by GPU VRAM & KV cache |
| **PTU & Fine-Tuned Hosting** | Custom fine-tuned models typically require Provisioned Throughput | Fine-tuned Gemini supports PAYG or Provisioned; Model Garden LoRA on GKE/Cloud Run | Fine-tuned GPT models incur hourly hosting + per-token or PTU | Serve unlimited LoRA adapters dynamically via vLLM multi-LoRA |
| **Guardrails** | Bedrock Guardrails (decoupled `ApplyGuardrail` API + inline) | Configurable Gemini safety filters + Grounding | Azure AI Content Safety + Prompt Shields | Self-hosted classifiers (Llama Guard, Presidio) |
| **Multi-Region Failover** | Cross-Region Inference Profiles (`us.`, `eu.`) | Global endpoint / regional fallback | Global Standard / Data Zone routing | Multi-region K8s ingress + DNS failover |

### Constructed Engineering Scenario

> [!NOTE]
> **Hypothetical Failure Scenario: TPM Exhaustion and Retry Storm on a RAG Pipeline**
>
> A legal-tech team deploys a contract-review assistant in `us-east-1` with a **200,000 TPM** and **500 RPM** regional quota. Each request sends a **12,000-token** prompt (2,000-token rubric + 10,000-token contract excerpt) and generates 500 output tokens.
>
> **The math & failure:**
> - At **18 requests/minute**, RPM is only `18 / 500` (**3.6%** of RPM quota)—so the team's RPM dashboard looks completely green.
> - Meanwhile, TPM consumption hits `18 × 12,000 = 216,000 TPM` (**108%** of the 200k TPM quota).
> - Every request past 16 RPM receives **`429 Too Many Requests`**. The client SDK's default retry loop retries immediately without jitter, adding another 18 req/min of retry traffic and driving p95 latency from **1.8 s** to **21.4 s** before timing out.
>
> **Root cause:** Monitoring RPM instead of TPM, sending an uncached 2,000-token static rubric on every call, and lacking cross-region failover and jittered exponential backoff.
>
> **Fix:**
> 1. Enable **Prompt/Context Caching** on the static 2,000-token rubric and standard clauses, cutting effective uncached TPM and TTFT.
> 2. Switch to a **Cross-Region Inference Profile** (or gateway failover to `us-west-2` / secondary cloud) so bursts spill over automatically.
> 3. Add a **client-side TPM token bucket** + **exponential backoff with full jitter** (`sleep = random(0, min(cap, base * 2**attempt))`), eliminating retry storms and keeping p95 latency under **2.2 s**.

### Worked example: Multi-region quota & private-link routing

Suppose your primary `bedrock:us-east-1` endpoint has a `2 RPM / 6,000 TPM` test quota, `bedrock:us-west-2` has `3 RPM / 4,500 TPM`, `vertex:europe-west4` lacks a private link (`private_link=False`), and `azure_foundry:eastus2` has `5 RPM / 20,000 TPM` with a private endpoint. On requests 1–2 (2,000 tokens each), `us-east-1` succeeds. On request 3 (3,000 tokens), `us-east-1` hits `429_rpm_exceeded` and fails over to `us-west-2`. On request 4 (3,000 tokens), `us-west-2` still has RPM headroom (`1 < 3`) but exceeds TPM (`3,000 + 3,000 > 4,500`), returning `429_tpm_exceeded`; `vertex:europe-west4` is skipped due to `require_private=True`, and `azure_foundry:eastus2` serves requests 4–6 cleanly.

## Build it step by step

Run this pure-Python 3 gateway simulation to observe simultaneous **RPM + TPM** quota tracking, **private-link** and **data-residency** policy filtering, **circuit breaking** on `503` errors, **LoRA adapter** routing, and automated unit tests.

```python
from dataclasses import dataclass, field


@dataclass
class RegionEndpoint:
    provider: str
    region: str
    residency_zone: str
    model_id: str
    rpm_limit: int
    tpm_limit: int
    private_link: bool
    used_rpm: int = 0
    used_tpm: int = 0
    consecutive_503: int = 0
    circuit_open: bool = False
    circuit_threshold: int = 2

    def record_503(self) -> None:
        self.consecutive_503 += 1
        if self.consecutive_503 >= self.circuit_threshold:
            self.circuit_open = True

    def try_acquire(self, estimated_tokens: int) -> tuple[bool, str]:
        if self.circuit_open:
            return False, "503_circuit_open"
        if self.used_rpm + 1 > self.rpm_limit:
            return False, "429_rpm_exceeded"
        if self.used_tpm + estimated_tokens > self.tpm_limit:
            return False, "429_tpm_exceeded"
        self.used_rpm += 1
        self.used_tpm += estimated_tokens
        self.consecutive_503 = 0
        return True, "200_ok"


@dataclass
class ModelGateway:
    endpoints: list[RegionEndpoint] = field(default_factory=list)
    stats: dict[str, int] = field(default_factory=lambda: {"ok": 0, "429": 0, "503": 0, "policy_skip": 0})

    def invoke(
        self,
        prompt: str,
        estimated_tokens: int = 1_000,
        require_private: bool = True,
        required_residency: str | None = None,
        adapter: str | None = None,
    ) -> dict:
        trace = []
        for ep in self.endpoints:
            if require_private and not ep.private_link:
                self.stats["policy_skip"] += 1
                trace.append(f"{ep.provider}:{ep.region}->skipped(no_private_link)")
                continue
            if required_residency and ep.residency_zone != required_residency:
                self.stats["policy_skip"] += 1
                trace.append(f"{ep.provider}:{ep.region}->skipped(residency:{ep.residency_zone})")
                continue
            ok, status = ep.try_acquire(estimated_tokens)
            trace.append(f"{ep.provider}:{ep.region}->{status}")
            if ok:
                self.stats["ok"] += 1
                target_model = f"{ep.model_id}+lora:{adapter}" if adapter else ep.model_id
                return {
                    "status": "ok",
                    "provider": ep.provider,
                    "region": ep.region,
                    "model": target_model,
                    "tokens": estimated_tokens,
                    "trace": trace,
                }
            if status.startswith("429"):
                self.stats["429"] += 1
            elif status.startswith("503"):
                self.stats["503"] += 1
        return {"status": "failed", "trace": trace}


def run_tests() -> None:
    # 1. TPM exhaustion even when RPM has plenty of headroom.
    ep_tpm = RegionEndpoint("bedrock", "us-east-1", "US", "claude-sonnet", rpm_limit=100, tpm_limit=5_000, private_link=True)
    gw_tpm = ModelGateway([ep_tpm])
    assert gw_tpm.invoke("small", estimated_tokens=3_000)["status"] == "ok"
    res_over = gw_tpm.invoke("large", estimated_tokens=3_000)
    assert res_over["status"] == "failed" and "429_tpm_exceeded" in res_over["trace"][0]

    # 2. Private-link policy blocks public endpoints.
    ep_pub = RegionEndpoint("vertex", "europe-west4", "EU", "gemini-flash", rpm_limit=10, tpm_limit=50_000, private_link=False)
    gw_priv = ModelGateway([ep_pub])
    res_priv = gw_priv.invoke("secret", require_private=True)
    assert res_priv["status"] == "failed" and "skipped(no_private_link)" in res_priv["trace"][0]

    # 3. Data residency filter pins EU traffic to EU endpoints only.
    ep_us = RegionEndpoint("bedrock", "us-east-1", "US", "claude-sonnet", rpm_limit=10, tpm_limit=50_000, private_link=True)
    ep_eu = RegionEndpoint("azure_foundry", "swedencentral", "EU", "gpt-4o-mini", rpm_limit=10, tpm_limit=50_000, private_link=True)
    gw_res = ModelGateway([ep_us, ep_eu])
    res_eu = gw_res.invoke("gdpr", required_residency="EU")
    assert res_eu["status"] == "ok" and res_eu["region"] == "swedencentral"

    # 4. Circuit breaker trips after threshold 503 failures.
    ep_flaky = RegionEndpoint("bedrock", "us-east-1", "US", "claude-sonnet", rpm_limit=10, tpm_limit=50_000, private_link=True)
    ep_flaky.record_503()
    ep_flaky.record_503()
    assert ep_flaky.circuit_open is True
    assert ep_flaky.try_acquire(100) == (False, "503_circuit_open")


def main() -> None:
    run_tests()
    gw = ModelGateway([
        RegionEndpoint("bedrock", "us-east-1", "US", "anthropic.claude-sonnet", rpm_limit=2, tpm_limit=6_000, private_link=True),
        RegionEndpoint("bedrock", "us-west-2", "US", "anthropic.claude-sonnet", rpm_limit=3, tpm_limit=4_500, private_link=True),
        RegionEndpoint("vertex", "europe-west4", "EU", "gemini-2.5-flash", rpm_limit=5, tpm_limit=50_000, private_link=False),
        RegionEndpoint("azure_foundry", "eastus2", "US", "gpt-4o-mini", rpm_limit=5, tpm_limit=20_000, private_link=True),
    ])
    requests = [
        (2_000, None),
        (2_000, "support-v3"),
        (3_000, None),
        (3_000, "support-v3"),
        (2_500, None),
        (2_500, "support-v3"),
    ]
    for i, (toks, adapter) in enumerate(requests, start=1):
        res = gw.invoke(f"Ticket #{i}", estimated_tokens=toks, require_private=True, required_residency="US", adapter=adapter)
        print(
            f"req={i} ({toks} tok) -> {res['status']} via {res.get('provider')}:{res.get('region')} "
            f"model={res.get('model')} | trace={res['trace']}"
        )
    print("Gateway stats:", gw.stats)
    print("All assertions passed.")


if __name__ == "__main__":
    main()
```

Observed output:

```text
req=1 (2000 tok) -> ok via bedrock:us-east-1 model=anthropic.claude-sonnet | trace=['bedrock:us-east-1->200_ok']
req=2 (2000 tok) -> ok via bedrock:us-east-1 model=anthropic.claude-sonnet+lora:support-v3 | trace=['bedrock:us-east-1->200_ok']
req=3 (3000 tok) -> ok via bedrock:us-west-2 model=anthropic.claude-sonnet | trace=['bedrock:us-east-1->429_rpm_exceeded', 'bedrock:us-west-2->200_ok']
req=4 (3000 tok) -> ok via azure_foundry:eastus2 model=gpt-4o-mini+lora:support-v3 | trace=['bedrock:us-east-1->429_rpm_exceeded', 'bedrock:us-west-2->429_tpm_exceeded', 'vertex:europe-west4->skipped(no_private_link)', 'azure_foundry:eastus2->200_ok']
req=5 (2500 tok) -> ok via azure_foundry:eastus2 model=gpt-4o-mini | trace=['bedrock:us-east-1->429_rpm_exceeded', 'bedrock:us-west-2->429_tpm_exceeded', 'vertex:europe-west4->skipped(no_private_link)', 'azure_foundry:eastus2->200_ok']
req=6 (2500 tok) -> ok via azure_foundry:eastus2 model=gpt-4o-mini+lora:support-v3 | trace=['bedrock:us-east-1->429_rpm_exceeded', 'bedrock:us-west-2->429_tpm_exceeded', 'vertex:europe-west4->skipped(no_private_link)', 'azure_foundry:eastus2->200_ok']
Gateway stats: {'ok': 6, '429': 7, '503': 0, 'policy_skip': 3}
All assertions passed.
```

## Common mistakes and debugging

- **Ignoring TPM while watching only RPM:** A batch job sending 10 requests/minute with 40,000 tokens each consumes 400k TPM and triggers `429` throttling even if your RPM limit is 1,000. Always meter both `RPM` and `TPM` (and check whether your cloud applies an output-token multiplier).
- **Mixing cross-region inference with strict residency:** Using a `US` or `Global` inference profile can route prompts outside a specific country/state boundary; pin regional endpoints and enforce residency metadata in your gateway when GDPR or national rules apply.
- **Fine-tuning before measuring prompt + RAG baselines:** Fine-tuning locks you to a specific base model snapshot and often requires provisioned hourly hosting. Always exhaust context caching and retrieval improvements first.
- **Retrying `429` without jitter or circuit breaking:** Immediate synchronized retries from 50 worker pods turn a brief quota dip into a sustained retry storm. Use exponential backoff with full jitter and fail over to a secondary region after 1–2 `429`s.
- **Assuming PrivateLink works without Private DNS:** Creating a VPC Interface Endpoint or Azure Private Endpoint without disabling public network access and configuring Private Hosted Zones can silently route traffic over the public internet.

### Debugging Playbook: `429`, `403`, and `503` on Hosted Endpoints

| HTTP Code | Typical Root Cause | First Diagnostic Check | Permanent Fix |
| :--- | :--- | :--- | :--- |
| **`429 Too Many Requests`** | TPM or `max_tokens` reservation spike | Compare `used_tpm` vs. `max_tokens` in gateway logs | Lower `max_tokens`, enable prompt caching, add cross-region failover |
| **`403 Forbidden` (PrivateLink/PSC)** | Missing VPC Endpoint Policy or Private DNS resolution | `nslookup` endpoint hostname from inside VPC pod | Enable Private DNS Zone + allow principal in VPC Endpoint Policy |
| **`400` Model Not Enabled** | Model access / EULA not enabled in target region | Check Bedrock Model Access / Vertex Model Garden | Enable model in *both* primary and failover regions via IaC |
| **`503 Service Unavailable`** | Transient regional capacity brownout | Check cloud health dashboard & p99 TTFT | Trip circuit breaker after 2–3 failures and route to secondary region |

When debugging `403` errors on PrivateLink or Azure Private Endpoints, verify three layers in order:
1. **DNS:** Does the endpoint resolve to a private `10.x` / `172.x` / `192.168.x` IP inside your container?
2. **Network Policy:** Do Security Groups / NSGs / VPC Service Controls allow port `443` from the app subnet to the endpoint ENI?
3. **IAM & Resource Policy:** Does both the caller's IAM role *and* the VPC Endpoint Policy permit `bedrock:InvokeModel` (or `aiplatform.endpoints.predict`) on the target model ARN?

## Interview practice

1. **Question:** How do you prevent `429` throttling from breaking a user-facing LLM feature on Bedrock or Azure OpenAI?
   **Answer:** Combine client-side RPM/TPM token-bucket rate limiting, exponential backoff with full jitter, cross-region inference profiles (or gateway failover to secondary regions/providers), and Provisioned Throughput for steady baseline traffic.
2. **Question:** When would you choose LoRA fine-tuning on a managed platform over context caching?
   **Answer:** Use context caching when the model already performs the task well given a large static instruction/document prefix. Use LoRA fine-tuning when you need consistent domain formatting, specialized classification, or lower per-call prompt tokens on a smaller model.
3. **Question:** Why might a LoRA fine-tuned model on Bedrock cost more at low traffic than calling the base Frontier model?
   **Answer:** Many managed platforms require hosting custom fine-tuned weights on dedicated Provisioned Throughput (hourly capacity) rather than pure pay-as-you-go, creating a high fixed monthly floor when utilization is low.
4. **Question:** How do you guarantee that prompts from EU customers never leave EU data centers when using cross-region failover?
   **Answer:** Configure an EU-only inference profile (e.g., Bedrock `eu.` or Azure `DataZone` EU) or enforce a strict `residency_zone == "EU"` filter in your gateway alongside private endpoints in EU regions (`eu-central-1`, `europe-west4`, `swedencentral`).
5. **Question:** What is the difference between Teacher-Student Distillation and LoRA fine-tuning?
   **Answer:** LoRA adapts a model's weights on labeled examples; distillation specifically uses a larger, more accurate teacher model (`Sonnet`, `GPT-4o`) to generate high-quality synthetic labels/traces to train a smaller, faster student model (`Haiku`, `Flash`, `8B`).
6. **Question:** Why is `AWS PrivateLink` or `Azure Private Endpoint` alone insufficient for zero-exfiltration security?
   **Answer:** Private endpoints keep traffic off the public internet, but you also need endpoint policies (or GCP VPC Service Controls), least-privilege IAM, and disabled public network access so compromised credentials cannot call external accounts or exfiltrate data.
7. **Question:** How does a gateway decide between failing over on `429` vs. waiting with backoff?
   **Answer:** For interactive user requests with tight latency SLAs (< 3 s), fail over immediately to a healthy secondary region on `429` and trip a short circuit breaker. For async batch jobs, honor the `Retry-After` header with jittered backoff instead of spilling into more expensive fallback tiers.

> [!cheatsheet]
> **Major Cloud Hosted Model Services Cheat Sheet**
> - **Quotas:** Track both `RPM` and `TPM`; `429` means quota exhausted, not server crash.
> - **Private Networking:** AWS `PrivateLink`, GCP `Private Service Connect`, Azure `Private Endpoint`.
> - **Customisation ladder:** Prompting + Context Caching → RAG → Distillation / LoRA fine-tuning → Provisioned Throughput.
> - **Resilience:** Circuit breakers + jittered backoff + residency-aware multi-region failover.

## Quiz

<details>
<summary>1. Which two rate-limit dimensions do managed model endpoints enforce simultaneously?</summary>

**Answer:** Requests Per Minute (RPM) and Tokens Per Minute (TPM).
</details>

<details>
<summary>2. What is the purpose of AWS PrivateLink, GCP Private Service Connect, and Azure Private Endpoint for LLM calls?</summary>

**Answer:** They keep model inference traffic on the cloud provider's private network backbone instead of traversing the public internet.
</details>

<details>
<summary>3. Why might a fine-tuned model cost more per month at low traffic than a base model on PAYG?</summary>

**Answer:** Many managed platforms require purchasing dedicated Provisioned Throughput (hourly capacity) to host custom fine-tuned weights rather than billing purely per token.
</details>

<details>
<summary>4. What does Context / Prompt Caching optimize?</summary>

**Answer:** It caches repeated prompt prefixes (system instructions, tool schemas, static docs) on the inference server, reducing input token cost and time-to-first-token.
</details>

<details>
<summary>5. True or False: Cross-region inference profiles guarantee that prompts never leave a single country.</summary>

**Answer:** **False.** Cross-region profiles route across multiple regions within a broader geography (e.g., US or EU); strict single-country residency requires pinning a single regional endpoint.
</details>

<details>
<summary>6. In the gateway example, why was `vertex:europe-west4` skipped during failover?</summary>

**Answer:** `require_private=True` was enabled and that endpoint had `private_link=False`, enforcing the network security policy before quota checks.
</details>

Test yourself with the full 16-question quiz: [Hosted Model Services on the Major Clouds Quiz](/practice/quiz/genai-25-01-hosted-model-services-on-the-major-clouds/).

## References

- [AWS Bedrock Converse API & Inference Profiles](https://docs.aws.amazon.com/bedrock/latest/userguide/conversation-inference.html)
- [Google Cloud Vertex AI Context Caching & Fine-Tuning](https://cloud.google.com/vertex-ai/generative-ai/docs/context-cache/context-cache-overview)
- [Azure AI Foundry Model Inference & Private Endpoints](https://learn.microsoft.com/en-us/azure/ai-foundry/model-inference/overview)

## Summary

Hosted model services on AWS Bedrock, Google Vertex AI, and Azure AI Foundry give you managed scaling and multi-model access, but production reliability depends on your gateway: enforce private endpoints and residency filters, budget both RPM and TPM quotas, circuit-break and fail over across regions, and climb the customisation ladder (caching → RAG → distillation/LoRA) only when baselines justify it.

---

Previous: [What a Managed AI Platform Gives You](../00-what-a-managed-ai-platform-gives-you/README.md) · Next: [Managed Agent Services](../02-managed-agent-services/README.md) · Track overview: [Track: Managed AI Platforms](../README.md)
