# The Threat Model for an LLM Application

**Track 23: AI Security and Governance · Lesson 1 of 8** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **An LLM has no hardware privilege ring.** Unlike an OS kernel that separates user space from kernel space, a language model processes system instructions, user text, and retrieved documents in the same token stream.
> 2. **Threat modeling starts with assets, attackers, and entry points.** Before choosing guardrails, enumerate what you must protect (credentials, tenant data, tool APIs, inference budget) and every path untrusted bytes take to reach them.
> 3. **Trust boundaries mark where untrusted data crosses into privileged execution.** In a RAG or agent app, there are at least three critical boundaries: user-to-prompt, corpus-to-context, and model-output-to-tool.
> 4. **Published taxonomies are checklists, not architectures.** Map frameworks like the OWASP Top 10 for LLM Applications onto your actual data-flow diagram so each risk lands on a concrete component and owner.
> 5. **Prioritize controls by risk score and blast radius.** Scoring threats with a structured rubric (such as DREAD) prevents teams from spending weeks on low-impact prompt tweaks while leaving unauthenticated tool endpoints open.

> [!key]
> Every LLM vulnerability is a trust-boundary failure: untrusted tokens from a user, document, or external package are allowed to steer a privileged action without an independent enforcement layer.

<!-- play: genai-prompt-fence -->

---

## Why this matters

Teams often treat LLM security as a game of whack-a-mole—adding a regex filter after someone jailbreaks a demo, or patching a system prompt after a chatbot quotes internal pricing. That approach fails because an LLM application is not a single prompt; it is a distributed system combining an untrusted client, a retrieval index, a foundation model, third-party weights, and downstream APIs.

Without a written threat model, two costly mistakes happen in production:
- **Misplaced controls:** Engineers spend sprint cycles polishing polite refusals in the system prompt while leaving a RAG vector store without per-tenant access control or an agent tool with write permissions to production databases.
- **Unbounded blast radius:** When an attacker inevitably bypasses a soft guardrail, there is no hard boundary (schema check, least-privilege IAM role, or budget cap) to contain the damage.

A threat model gives you a repeatable engineering map: what assets exist, who can reach them, where trust changes, and which deterministic control sits at each boundary.

---

## How it works

A practical LLM threat model follows four steps:

1. **Inventory assets:** System prompts/IP, tenant documents in the vector database, API keys/secrets, downstream tool capabilities (`send_email`, `sql_query`), model weights, and GPU/token budget.
2. **Identify attackers and entry points:** External end users (chat input), malicious insiders or external authors (poisoned web pages, PDFs, tickets ingested into RAG), and compromised upstream registries (Hugging Face hubs, PyPI packages).
3. **Draw trust boundaries on the data-flow diagram:** Any arrow crossing from an untrusted zone into a trusted zone requires validation, isolation, or authorization *outside* the model.
4. **Map published risks (OWASP LLM Top 10 / MITRE ATLAS) onto components and score them:**

```mermaid
flowchart LR
    U["Untrusted User"] -->|"Boundary 1: Chat Input (LLM01)"| GW["API Gateway & Fence"]
    KB["External / Multi-Tenant Docs"] -->|"Boundary 2: RAG Ingestion (LLM02, LLM08)"| RET["ACL-Filtered Retriever"]
    GW --> LLM["LLM Inference (LLM10 Budget)"]
    RET --> LLM
    LLM -->|"Boundary 3: Model Output (LLM05, LLM06)"| TOOL["Tool Gate & Schema Check"]
    TOOL --> API["Downstream DB / APIs"]
```

### Worked numerical example: Scoring threats with DREAD

Suppose a customer-support RAG + agent app has five candidate threats. Each threat is scored 1–10 on **D**amage, **R**eproducibility, **E**xploitability, **A**ffected users, and **D**iscoverability, with overall risk $\text{DREAD} = (D + R + E + A + D) / 5$:

| Threat ID | OWASP Category | D | R | E | A | D | Score | Priority |
|---|---|---|---|---|---|---|---|---|
| `T-01` | LLM01: Prompt Injection | 9 | 9 | 9 | 8 | 9 | **8.80** | Critical |
| `T-03` | LLM06: Excessive Agency | 10 | 8 | 8 | 8 | 8 | **8.40** | Critical |
| `T-05` | LLM10: Unbounded Consumption | 7 | 9 | 9 | 9 | 8 | **8.40** | Critical |
| `T-02` | LLM02: Sensitive Info Disclosure | 10 | 7 | 7 | 9 | 7 | **8.00** | High |
| `T-04` | LLM03: Supply Chain | 9 | 5 | 6 | 10 | 5 | **7.00** | Medium-High |

Notice that `T-01`, `T-03`, and `T-05` all score above `8.0` because they are trivially reproducible over a public endpoint (`R=9, E=9`). Even though `T-04` (supply chain) affects 100% of users (`A=10`), its lower exploitability/discoverability (`E=6, D=5`) puts it behind immediate runtime boundary controls, while still requiring CI/CD hash pinning.

---

## Build it step by step

Let's build a pure-Python threat-model registry and DREAD risk scorer that maps OWASP Top 10 for LLM Applications categories to trust boundaries and ranks mitigations.

### Step 1: Define the threat registry and risk scorer

Save and run `lesson00_threat_model.py` (uses only Python 3 standard library `dataclasses`):

```python
"""Lesson 00: Threat model scorer and OWASP LLM risk mapper (pure Python stdlib)."""
from dataclasses import dataclass

@dataclass(frozen=True)
class Threat:
    threat_id: str
    owasp_id: str
    component: str
    boundary: str
    damage: int
    reproducibility: int
    exploitability: int
    affected_users: int
    discoverability: int
    control: str

    @property
    def dread_score(self) -> float:
        return (self.damage + self.reproducibility + self.exploitability + self.affected_users + self.discoverability) / 5.0

THREATS = [
    Threat("T-01", "LLM01: Prompt Injection", "Chat Gateway -> LLM", "User Input -> System Prompt", 9, 9, 9, 8, 9, "Delimiter fencing + output schema"),
    Threat("T-02", "LLM02: Sensitive Info Disclosure", "RAG Retriever -> LLM", "Internal Docs -> User Response", 10, 7, 7, 9, 7, "Pre-retrieval ACLs + PII scrubber"),
    Threat("T-03", "LLM06: Excessive Agency", "Agent -> Tool Executor", "LLM Output -> Privileged API", 10, 8, 8, 8, 8, "Least-privilege scopes + HITL gate"),
    Threat("T-04", "LLM03: Supply Chain", "Model Loader", "External Hub -> Prod Runtime", 9, 5, 6, 10, 5, "SHA-256 pinning + Safetensors only"),
    Threat("T-05", "LLM10: Unbounded Consumption", "Inference API", "Public Endpoint -> GPU Pool", 7, 9, 9, 9, 8, "Per-tenant token & cost quotas"),
]

def main() -> None:
    ranked = sorted(THREATS, key=lambda t: t.dread_score, reverse=True)
    print(f"{'ID':<5} {'DREAD':>5}  {'OWASP Category':<32} {'Trust Boundary':<28} {'Primary Control'}")
    print("-" * 112)
    for t in ranked:
        print(f"{t.threat_id:<5} {t.dread_score:>5.2f}  {t.owasp_id:<32} {t.boundary:<28} {t.control}")
    high_risk = sum(1 for t in ranked if t.dread_score >= 8.0)
    print(f"\nSummary: {len(ranked)} threats modeled, {high_risk} critical/high (DREAD >= 8.0).")

if __name__ == "__main__":
    main()
```

Observed output:

```text
ID    DREAD  OWASP Category                   Trust Boundary               Primary Control
----------------------------------------------------------------------------------------------------------------
T-01   8.80  LLM01: Prompt Injection          User Input -> System Prompt  Delimiter fencing + output schema
T-03   8.40  LLM06: Excessive Agency          LLM Output -> Privileged API Least-privilege scopes + HITL gate
T-05   8.40  LLM10: Unbounded Consumption     Public Endpoint -> GPU Pool  Per-tenant token & cost quotas
T-02   8.00  LLM02: Sensitive Info Disclosure Internal Docs -> User Response Pre-retrieval ACLs + PII scrubber
T-04   7.00  LLM03: Supply Chain              External Hub -> Prod Runtime SHA-256 pinning + Safetensors only

Summary: 5 threats modeled, 4 critical/high (DREAD >= 8.0).
```

---

## Common mistakes and debugging

- **Treating the system prompt as a security boundary:** Putting `"Never reveal secrets"` in the system prompt is a behavioral hint, not an access control. If a secret should never reach the user, do not place it in the model's context window.
- **Threat-modeling only the chat box:** Indirect entry points—ingested PDFs, Slack messages, Jira tickets, email bodies, and MCP tool responses—carry untrusted tokens into the exact same context window.
- **Copying a taxonomy verbatim without mapping components:** Listing "LLM01 through LLM10" in a doc without naming the specific microservice, database, or API endpoint responsible for each control leaves vulnerabilities unowned.
- **Ignoring availability and cost (LLM10):** An attacker does not need to steal data to hurt you; triggering recursive agent loops or max-context prompts can exhaust GPU capacity and run up cloud bills in minutes.

---

## Interview practice

<details>
<summary><strong>1. Why can't an LLM enforce its own trust boundaries the way an OS kernel does?</strong></summary>

An OS kernel enforces privilege rings in hardware and memory management units; user-space data cannot overwrite kernel instructions. In an LLM, system instructions, user messages, and retrieved documents are concatenated into a single token sequence processed by the same attention weights, so untrusted text can influence instruction following.
</details>

<details>
<summary><strong>2. What are the three primary trust boundaries in a RAG-based agent application?</strong></summary>

1. **User-to-Prompt boundary:** Untrusted client text entering the prompt builder.
2. **Corpus-to-Context boundary:** External or multi-tenant documents entering the retrieval pipeline and context window.
3. **Model-Output-to-Tool boundary:** Unvalidated model-generated JSON or arguments crossing into code execution, SQL, or external APIs.
</details>

<details>
<summary><strong>3. How do you use the OWASP Top 10 for LLM Applications during a design review?</strong></summary>

Treat it as a coverage checklist against your architecture's data-flow diagram: for each component (gateway, retriever, model loader, tool executor), verify which OWASP risks apply (e.g., LLM01/LLM02/LLM06/LLM10) and attach a deterministic, testable control outside the model.
</details>

<details>
<summary><strong>4. A team says "our chatbot has no tools, so we don't need a threat model." What risks still apply?</strong></summary>

Even without tools, a chatbot is exposed to sensitive information disclosure (leaking system prompts, training data, or RAG documents across tenants), output handling risks (XSS if rendered as raw HTML/Markdown), supply-chain compromise (malicious model weights or packages), and unbounded consumption (denial-of-wallet).
</details>

---

> [!cheatsheet] LLM Threat Modeling — Quick Reference
> ### 1. Core Questions
> - **Assets:** Secrets, tenant data, tool write access, model IP, compute budget.
> - **Entry Points:** Chat input, RAG ingestion sources, tool responses, model/package registries.
> - **Boundaries:** User → Prompt, Docs → Context, Model Output → Downstream Sink.
>
> ### 2. OWASP LLM Top 10 Mapping
> - **LLM01 Prompt Injection** → Delimiter fencing + output validation + least privilege.
> - **LLM02 Sensitive Info Disclosure** → Pre-retrieval ACLs + PII scrubbing.
> - **LLM03 Supply Chain** → SHA-256 pinning + Safetensors + lockfiles.
> - **LLM06 Excessive Agency** → Scoped tool tokens + schema validation + HITL gates.
> - **LLM10 Unbounded Consumption** → Per-tenant rate, token, and dollar quotas.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Threat Model for an LLM Application Quiz](/practice/quiz/genai-23-00-the-threat-model-for-an-llm-application/).

<details>
<summary><strong>1. Why is concatenating system instructions and user input into one prompt risky?</strong></summary>

Both occupy the same token stream with no hardware or cryptographic separation, so adversarial user tokens can override or confuse instruction-following behavior.
</details>

<details>
<summary><strong>2. Which OWASP LLM category covers an agent calling a destructive API because of a crafted prompt?</strong></summary>

LLM06: Excessive Agency (often triggered via LLM01: Prompt Injection).
</details>

<details>
<summary><strong>3. In a RAG system, why is an ingested PDF considered an untrusted entry point?</strong></summary>

Its text is placed into the model's context window at query time; if an external party authored or edited the PDF, it can carry indirect prompt injections or poisoned facts.
</details>

<details>
<summary><strong>4. What is the purpose of scoring threats (e.g., with DREAD) during threat modeling?</strong></summary>

It ranks risks by impact and ease of exploitation so engineering teams implement high-leverage boundary controls first instead of guessing.
</details>

<details>
<summary><strong>5. True or False: Putting "Do not output API keys" in the system prompt guarantees secrets in the context window cannot leak.</strong></summary>

False. System prompts are soft guidance, not deterministic access control; secrets must never be placed in the untrusted model context.
</details>

<details>
<summary><strong>6. Which trust boundary sits between the LLM's generated JSON and a production SQL database?</strong></summary>

The Model-Output-to-Tool (or Output-Handling) boundary, where deterministic schema validation, parameterized queries, and role-based authorization must run.
</details>

---

## References

- [OWASP Top 10 for Large Language Model Applications](https://owasp.org/www-project-top-10-for-large-language-model-applications/) — canonical taxonomy of LLM01–LLM10 risks.
- [NIST AI Risk Management Framework (AI RMF 1.0)](https://www.nist.gov/itl/ai-risk-management-framework) — Govern, Map, Measure, and Manage lifecycle for AI systems.
- [MITRE ATLAS (Adversarial Threat Landscape for Artificial-Intelligence Systems)](https://atlas.mitre.org/) — adversary tactics and techniques targeting AI systems.

---

## Summary

Threat modeling an LLM application means mapping assets, attackers, and entry points onto a concrete data-flow diagram and placing deterministic controls at every trust boundary. Published lists like OWASP LLM Top 10 and NIST AI RMF help ensure no surface—chat input, RAG ingestion, tool execution, supply chain, or inference budget—is overlooked.

---

Next: [Prompt Injection in Depth](../01-prompt-injection-in-depth/README.md) · Track overview: [Track: AI Security and Governance](../README.md)
