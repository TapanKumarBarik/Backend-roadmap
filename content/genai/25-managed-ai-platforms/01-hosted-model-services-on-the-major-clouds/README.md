# Hosted Model Services on the Major Clouds

**Track 25: Managed AI Platforms · Lesson 2 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> **In 60 seconds:** AWS Bedrock, Google Vertex AI, and Azure AI Foundry all host models behind regional endpoints with strict RPM/TPM quotas, private VPC networking (PrivateLink, Private Service Connect, Private Endpoint), and customisation paths ranging from prompt caching to LoRA fine-tuning and distilled models. Production reliability comes from treating quotas, regional failover, and private routing as first-class gateway logic.

> [!key]
> **Key takeaway:** Never hardcode a single cloud region or assume unlimited capacity—production hosted-model clients enforce private-network policies, track RPM/TPM quotas, and fail over across regions or providers on `429` throttling.

<!-- play: genai-api-route -->

## Why this matters

Calling a hosted model in a notebook takes five lines of SDK code. Running that same call in production breaks on three realities: **quotas** (`429 Too Many Requests` when a burst exceeds your tokens-per-minute limit), **regions** (data residency laws like GDPR requiring `europe-west4` or `eu-central-1`, while a frontier model may only be GA in `us-east-1`), and **private networking** (security teams forbidding LLM traffic from traversing the public internet).

On top of that, when base models fall short on style, domain jargon, or latency, you must choose between prompt engineering, LoRA fine-tuning, full fine-tuning, or distillation—each with different hosting rules on Bedrock, Vertex AI, and Azure AI Foundry.

## How it works

### Calling hosted models

Each cloud wraps model inference in its own IAM and endpoint model, though all three now support streaming, tool calling, and structured JSON outputs:

| Feature | AWS Bedrock | Google Vertex AI | Azure AI Foundry |
| :--- | :--- | :--- | :--- |
| **Primary API** | `Converse` / `ConverseStream` | `generateContent` / Gemini SDK | `chat/completions` (Inference SDK) |
| **Auth mechanism** | IAM SigV4 / STS roles | OAuth2 / Service Account ADC | Entra ID / RBAC or API key |
| **Multi-region routing** | Cross-Region Inference Profiles | Global / Regional endpoints | Data Zone / Global Standard |

### Quotas, regions and private networking

1. **Quotas (RPM & TPM):** Managed services enforce **Requests Per Minute (RPM)** and **Tokens Per Minute (TPM)** per region and per model. Large input prompts consume TPM rapidly—even if RPM is low.
2. **Regions & Residency:** Cross-region inference profiles (e.g., Bedrock's `us.` or `eu.` inference profiles) automatically route traffic across approved geographies to absorb spikes, while strict regional endpoints pin data to a single jurisdiction.
3. **Private Networking:** Enterprise workloads route inference over private backbones so prompts never hit public DNS/internet:
   - **AWS:** VPC Interface Endpoints (`AWS PrivateLink`) to `bedrock-runtime.<region>.amazonaws.com`.
   - **GCP:** `Private Service Connect` (PSC) + `VPC Service Controls` perimeters.
   - **Azure:** `Azure Private Endpoint` on the Foundry / OpenAI resource with public network access disabled.

```mermaid
flowchart LR
    Svc["App in Private VPC"] --> Policy{"Private Link<br/>Required?"}
    Policy -- Yes --> R1["Primary Region (PrivateLink)<br/>Quota: RPM/TPM"]
    R1 -- "429 Throttled" --> R2["Secondary Region (PrivateLink)<br/>Failover"]
    R1 -- "200 OK" --> Out["Model + Optional LoRA"]
    R2 -- "200 OK" --> Out
    Policy -- No --> Pub["Global / Cross-Region Endpoint"]
```

### Fine-tuning and customisation options

- **Prompt Caching / Context Caching:** Caches long system prompts or static documents on the server side, cutting input token cost and time-to-first-token (TTFT) by 50–90% without changing weights.
- **LoRA / Parameter-Efficient Fine-Tuning:** Trains lightweight adapter weights. Platforms like Bedrock (`Custom Model Import` / `Fine-Tuning`) and Vertex AI host your LoRA weights alongside the base model, though some clouds require **Provisioned Throughput** to serve custom fine-tuned models.
- **Distillation:** Uses a large teacher model (e.g., `Claude Sonnet` or `GPT-4o`) to generate synthetic training pairs for a smaller student model (`Haiku`, `Flash`, `4o-mini`), cutting latency and cost while preserving task accuracy.

### Worked example: Multi-region quota & private-link routing

Suppose your primary `bedrock:us-east-1` endpoint has a `2 RPM` test quota, `bedrock:us-west-2` has `2 RPM`, `vertex:europe-west4` lacks a private link in your current VPC, and `azure_foundry:eastus2` has `5 RPM` with a private endpoint. On requests 1–2, `us-east-1` succeeds; on requests 3–4, `us-east-1` returns `429` and the gateway fails over to `us-west-2`; on requests 5–6, both Bedrock regions are saturated, `vertex` is skipped due to the private-link policy, and `azure_foundry` serves the traffic.

## Build it step by step

Run this pure-Python 3 gateway simulation to observe quota tracking, private-network filtering, LoRA adapter tagging, and automatic cross-region/cross-cloud failover.

```python
from dataclasses import dataclass, field


@dataclass
class RegionEndpoint:
    provider: str
    region: str
    model_id: str
    rpm_limit: int
    private_link: bool
    used_rpm: int = 0
    healthy: bool = True

    def try_acquire(self) -> tuple[bool, str]:
        if not self.healthy:
            return False, "503_unhealthy"
        if self.used_rpm >= self.rpm_limit:
            return False, "429_quota_exceeded"
        self.used_rpm += 1
        return True, "200_ok"


@dataclass
class ModelGateway:
    endpoints: list[RegionEndpoint] = field(default_factory=list)

    def invoke(self, prompt: str, require_private: bool = True, adapter: str | None = None) -> dict:
        trace = []
        for ep in self.endpoints:
            if require_private and not ep.private_link:
                trace.append(f"{ep.provider}:{ep.region}->skipped(no_private_link)")
                continue
            ok, status = ep.try_acquire()
            trace.append(f"{ep.provider}:{ep.region}->{status}")
            if ok:
                target_model = f"{ep.model_id}+lora:{adapter}" if adapter else ep.model_id
                return {"status": "ok", "provider": ep.provider, "region": ep.region,
                        "model": target_model, "trace": trace}
        return {"status": "failed", "trace": trace}


def main() -> None:
    gw = ModelGateway([
        RegionEndpoint("bedrock", "us-east-1", "anthropic.claude-sonnet", rpm_limit=2, private_link=True),
        RegionEndpoint("bedrock", "us-west-2", "anthropic.claude-sonnet", rpm_limit=2, private_link=True),
        RegionEndpoint("vertex", "europe-west4", "gemini-2.5-flash", rpm_limit=5, private_link=False),
        RegionEndpoint("azure_foundry", "eastus2", "gpt-4o-mini", rpm_limit=5, private_link=True),
    ])
    for i in range(1, 7):
        adapter = "support-v3" if i % 2 == 0 else None
        res = gw.invoke(f"Ticket #{i}", require_private=True, adapter=adapter)
        print(f"req={i} -> {res['status']} via {res.get('provider')}:{res.get('region')} "
              f"model={res.get('model')} | trace={res['trace']}")


if __name__ == "__main__":
    main()
```

Observed output:

```text
req=1 -> ok via bedrock:us-east-1 model=anthropic.claude-sonnet | trace=['bedrock:us-east-1->200_ok']
req=2 -> ok via bedrock:us-east-1 model=anthropic.claude-sonnet+lora:support-v3 | trace=['bedrock:us-east-1->200_ok']
req=3 -> ok via bedrock:us-west-2 model=anthropic.claude-sonnet | trace=['bedrock:us-east-1->429_quota_exceeded', 'bedrock:us-west-2->200_ok']
req=4 -> ok via bedrock:us-west-2 model=anthropic.claude-sonnet+lora:support-v3 | trace=['bedrock:us-east-1->429_quota_exceeded', 'bedrock:us-west-2->200_ok']
req=5 -> ok via azure_foundry:eastus2 model=gpt-4o-mini | trace=['bedrock:us-east-1->429_quota_exceeded', 'bedrock:us-west-2->429_quota_exceeded', 'vertex:europe-west4->skipped(no_private_link)', 'azure_foundry:eastus2->200_ok']
req=6 -> ok via azure_foundry:eastus2 model=gpt-4o-mini+lora:support-v3 | trace=['bedrock:us-east-1->429_quota_exceeded', 'bedrock:us-west-2->429_quota_exceeded', 'vertex:europe-west4->skipped(no_private_link)', 'azure_foundry:eastus2->200_ok']
```

## Common mistakes and debugging

- **Ignoring TPM while watching only RPM:** A batch job sending 10 requests/minute with 40,000 tokens each consumes 400k TPM and triggers `429` throttling even if your RPM limit is 1,000.
- **Mixing cross-region inference with strict residency:** Using a `US` or `Global` inference profile can route prompts outside a specific country/state boundary; pin regional endpoints when compliance requires it.
- **Fine-tuning before measuring prompt + RAG baselines:** Fine-tuning locks you to a specific base model snapshot and often requires provisioned hourly hosting. Always exhaust prompt caching and retrieval improvements first.

## Interview practice

1. **Question:** How do you prevent `429` throttling from breaking a user-facing LLM feature on Bedrock or Azure OpenAI?
   **Answer:** Combine exponential backoff with jitter, client-side token-bucket rate limiting, cross-region inference profiles (or gateway failover to secondary regions/providers), and Provisioned Throughput for baseline traffic.
2. **Question:** When would you choose LoRA fine-tuning on a managed platform over context caching?
   **Answer:** Use context caching when the model already performs the task well given a large static instruction/document prefix. Use LoRA fine-tuning when you need consistent domain formatting, specialized classification, or lower per-call prompt tokens on a smaller model.

> [!cheatsheet]
> **Major Cloud Hosted Model Services Cheat Sheet**
> - **Quotas:** Track both `RPM` and `TPM`; `429` means quota exhausted, not server crash.
> - **Private Networking:** AWS `PrivateLink`, GCP `Private Service Connect`, Azure `Private Endpoint`.
> - **Customisation ladder:** Prompting + Context Caching → RAG → Distillation / LoRA fine-tuning → Provisioned Throughput.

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

Hosted model services on AWS Bedrock, Google Vertex AI, and Azure AI Foundry give you managed scaling and multi-model access, but production reliability depends on your gateway: enforce private endpoints, budget both RPM and TPM quotas, fail over across regions, and climb the customisation ladder (caching → RAG → LoRA/distillation) only when baselines justify it.

---

Previous: [What a Managed AI Platform Gives You](../00-what-a-managed-ai-platform-gives-you/README.md) · Next: [Managed Agent Services](../02-managed-agent-services/README.md) · Track overview: [Track: Managed AI Platforms](../README.md)
