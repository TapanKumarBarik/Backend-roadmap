# Managed Agent Services

**Track 25: Managed AI Platforms · Lesson 3 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> **In 60 seconds:** Managed agent services (AWS Bedrock Agents, Vertex AI Agent Engine, OpenAI Assistants / Responses API) run the ReAct loop, tool-call parsing, session memory, and code-execution sandboxes on the provider's servers. They eliminate boilerplate for standard assistants, but impose platform step limits, opaque prompt assembly, and restricted control over custom retry or compaction logic.

> [!key]
> **Key takeaway:** Managed agent services accelerate standard tool-and-RAG assistants, but whenever you need deterministic state machines, custom context compaction, or fine-grained latency budgets, owning the agent loop yourself is simpler and easier to debug.

<!-- play: genai-agent-patterns -->

## Why this matters

Building a production agent by hand requires writing a ReAct loop, managing conversation state across turns, parsing tool JSON, enforcing iteration caps, indexing documents for retrieval, and sandboxing code execution. Managed agent services package all of that into a hosted runtime: you register an OpenAPI schema or Lambda/Cloud Function, attach a Knowledge Base, and call `invoke_agent(session_id, prompt)`.

For internal IT helpdesks, HR policy bots, or simple CRUD copilots, that abstraction can shave weeks off delivery. You do not have to stand up a vector database, write an SSE streaming proxy, or maintain a Firecracker microVM pool just to let an assistant run Python snippets.

The trade-off is loss of control. When a managed agent loops unexpectedly, truncates context badly, or hits a platform timeout, you are debugging through cloud trace logs rather than stepping through your own Python loop. Furthermore, every hidden orchestration turn adds 1,500–3,000 tokens of platform system prompt that you pay for on every step. Knowing what the managed runtime owns—and where its boundaries break—keeps you from building mission-critical workflows on top of a black box.

## How it works

### What they take off your hands

A managed agent service owns four pieces of infrastructure that you would otherwise build and host yourself:

1. **Orchestration loop:** Calls the model, parses tool requests, dispatches them, feeds results back, and repeats until a final answer or stop condition.
2. **Managed memory:** Persists short-term turn history per `session_id` and optionally extracts long-term user facts (preferences, account tier, prior decisions) across sessions.
3. **Managed retrieval (RAG):** Chunks, embeds, and queries documents from S3/GCS/SharePoint via a declarative Knowledge Base with metadata filtering and source citations.
4. **Code interpreter / sandbox:** Executes generated Python in an isolated microVM for data analysis, CSV transformation, or chart generation without exposing your application servers.

```mermaid
flowchart TD
    User["User Request + session_id"] --> Runtime["Managed Agent Runtime"]
    Runtime --> Mem["Managed Session Memory<br/>(Short-term + Long-term)"]
    Runtime --> Model["Hosted LLM<br/>(Hidden Orchestration Prompt)"]
    Model -- "Tool Call" --> Policy{"Return of Control<br/>or Sandbox?"}
    Policy -- "Server Tool" --> Tool["Cloud Function / Lambda / KB"]
    Policy -- "Client Action / HITL" --> App["Pause & Return to Your App"]
    Tool --> Runtime
    Model -- "Final Answer" --> User
```

### Return of Control and Human-in-the-Loop (HITL)

Because enterprise agents often need to call private internal APIs (inside an on-prem network or behind a user's OAuth token) or require human sign-off for high-risk actions, managed runtimes support **Return of Control** (RoC). Instead of executing the tool on the cloud provider's server, the runtime pauses the loop and returns the proposed `tool_name` and `arguments` to your backend:

```mermaid
sequenceDiagram
    participant U as User / UI
    participant App as Your Backend
    participant RT as Managed Agent Runtime
    participant Sup as Human Approver

    U->>App: "Refund damaged order ORD-202 ($240)"
    App->>RT: invoke_agent(session_id, prompt)
    RT->>RT: lookup_order("ORD-202") -> $240
    RT-->>App: Return of Control: issue_refund($240)
    App->>Sup: Request approval (> $100 threshold)
    Sup-->>App: Approved
    App->>App: Execute issue_refund($240) locally
    App->>RT: resume_session(session_id, tool_result)
    RT-->>App: Final grounded response
    App-->>U: "Your $240 refund has been processed."
```

Return of Control gives you two major advantages:
1. **Zero network exposure for sensitive tools:** The cloud runtime never receives your internal database credentials or payment-gateway API keys.
2. **Code-enforced authorization:** Even if the LLM is tricked by prompt injection into proposing `issue_refund($5,000)`, your backend intercepts the Return of Control payload and enforces the dollar threshold in Python.

### Tools, memory and orchestration as a service

- **Server-side vs. Client-side tools:** Simple read-only lookups (e.g., searching a public catalog) can run as server-side Lambda/Cloud Functions triggered directly by the runtime. Mutating or privileged actions belong behind Return of Control.
- **Session state & compaction:** Instead of serializing and resending the full message array on every HTTP request, you pass a `session_id` and the platform reloads history and session attributes. When history approaches the context limit, the platform applies its own truncation or summarization window—which you typically cannot customize line by line.
- **Knowledge Base sync & citations:** Managed RAG connectors automatically re-index modified S3/GCS objects and return `retrievedReferences` with chunk URIs, saving you from writing ingestion workers.

#### Session Memory Architecture: Short-Term, Long-Term, and Artifact Offloading

Production managed agents separate memory into three distinct tiers so context windows do not overflow:
1. **Short-term turn buffer:** Stores the active conversation turns and tool results for a single `session_id`, typically with a sliding window (e.g., last 10–20 turns) or automatic summarization.
2. **Long-term memory extraction:** Asynchronous background jobs extract durable user facts (`preferred_language="de"`, `customer_tier="vip"`) and store them by `user_id` across sessions.
3. **Artifact / handle offloading:** When a code interpreter or SQL tool produces a 500-row CSV or chart image, the runtime stores the binary blob in object storage (S3/GCS) and passes only a short artifact ID (`artifact://chart_01.png`) in the prompt context.

#### When to Graduate From Managed Agent Services

Use this 4-point checklist to decide whether a managed agent service still fits your workload:
- **Step count:** Do >10% of user requests require more than 5–8 tool calls? If yes, deterministic pre-fetching or a code-first loop will cut both latency and failure rates.
- **Compaction control:** Does your domain require preserving exact legal/financial clauses across 30+ turns? Opaque platform truncation is a liability here.
- **Multi-cloud / portability:** Must the same agent run on AWS today and on-prem vLLM next year? Code-first frameworks (ADK, LangGraph) keep the loop portable.
- **Cost sensitivity:** Is the 1,500–3,000 token hidden orchestration prompt pushing per-ticket cost above your unit-economics target? Owning the prompt recovers that margin immediately.

#### Debugging Managed Agent Traces

When a managed agent produces a wrong answer or loops unexpectedly, inspect the platform's step-by-step trace events in this order:
1. **`preProcessingTrace` / Input Guardrail:** Did the platform's classifier rewrite or misclassify the user's intent before entering the ReAct loop?
2. **`orchestrationTrace` (`modelInvocationInput` -> `rationale` -> `invocationInput`):** Inspect the exact tool name and JSON arguments the model proposed. Tool-schema descriptions that are ambiguous (`id` vs `order_id`) are the #1 cause of repeated failed tool calls.
3. **`observation` (`knowledgeBaseLookupOutput` / `actionGroupInvocationOutput`):** Check whether the Knowledge Base returned `0` chunks (overly strict metadata filter) or whether a Lambda tool returned a 20,000-token payload that crowded out earlier instructions.
4. **`postProcessingTrace` / Output Guardrail:** Did the agent actually generate a good answer that was then replaced by a canned guardrail message? Separating model errors from guardrail false positives saves hours of prompt tweaking.

#### Four Core Metrics for Managed Agent Evals

Track these four metrics across every staging deployment of a managed agent:
- **Task Completion Rate:** Percentage of test sessions that reach a correct final answer without hitting `max_iterations` or timing out.
- **Step Efficiency:** Average number of LLM round-trips per completed task; sudden increases indicate ambiguous tool descriptions or missing pre-fetching.
- **Tool-Call Precision:** Percentage of proposed tool invocations that have valid schema types and non-empty required arguments on the first attempt.
- **HITL Escalation Rate:** Share of turns pausing for Return of Control; monitor both false positives (annoying operators) and false negatives (policy bypasses).

### Structured Platform Matrix: Managed Agent Services vs. Self-Hosted Loop

| Dimension | AWS Bedrock Agents | Vertex AI Agent Engine | OpenAI Responses / Assistants | Self-Hosted Loop (Python + vLLM) |
| :--- | :--- | :--- | :--- | :--- |
| **IAM & Auth** | IAM roles + Resource policies; Lambda invoke perms | Service Accounts, ADC, Workload Identity | Project API keys (Org/Project RBAC) | Custom gateway (JWT / mTLS / OAuth) |
| **VPC & Private Network** | PrivateLink for `bedrock-agent-runtime`; Lambda in VPC | Private Service Connect + VPC Service Controls | Public HTTPS (Enterprise ZDR available) | 100% inside your private VPC / K8s |
| **Pricing & Overhead** | Pay per model token + KB vector storage + Lambda | Pay per model token + Agent Engine runtime compute | Pay per token + Code Interpreter/File Search fees | 24/7 GPU/app compute + SRE/MLOps FTE |
| **PTU / Quotas** | Supports Bedrock Provisioned Throughput | Supports Vertex Provisioned Throughput | Tiered RPM/TPM; Enterprise capacity | Bounded only by your cluster GPUs |
| **Guardrails** | Native Bedrock Guardrails on inputs, outputs, and KB | Vertex safety filters + Grounding checks | Built-in moderation + custom code checks | Custom Python/classifier guardrails |
| **Orchestration Control** | Declarative instructions + RoC; limited loop hooks | Code-first via ADK / LangGraph deployed to Engine | Hosted tool loop + `previous_response_id` | Full control over state, retries, compaction |

### Where they limit you

| Constraint | What happens in practice | Impact on production |
| :--- | :--- | :--- |
| **Hidden orchestration prompts** | Platform injects its own 1,500–3,000 token ReAct/tool-use system template | Harder to tune edge-case behavior or debug prompt regressions; higher input token cost |
| **Fixed iteration & timeout caps** | Platform aborts after e.g. 5–10 steps or 60–120s per turn | Multi-step research, multi-document joins, or slow external APIs fail mid-flight |
| **Rigid context compaction** | History is truncated or summarized by opaque platform rules | Important tool outputs or policy constraints may be dropped silently |
| **Vendor lock-in** | Agent definitions, session stores, and trace formats are provider-specific | Migrating to another cloud or self-hosted loop requires a rewrite |

### Constructed Engineering Scenario

> [!NOTE]
> **Hypothetical Failure Scenario: Step-Cap Exhaustion and Hidden Prompt Bloat in Claims Triage**
>
> An insurance team builds a claims-triage assistant on a managed agent service with a **5-step per-turn limit** and a **60-second turn timeout**. Each claim requires fetching the policy, checking 3–4 endorsements, querying prior claims, and drafting a determination.
>
> **The math & failure:**
> - The platform's hidden ReAct orchestration template adds **2,200 input tokens** on *every* reasoning step.
> - A 5-step claim run re-sends growing history across 5 LLM round-trips: `2,200 + 3,400 + 4,800 + 6,200 + 7,800 = 24,400` input tokens per claim—**3.8×** more than a deterministic pre-fetch pipeline (`6,400` tokens in 1 LLM call).
> - On **22% of complex claims** (those needing 6–8 tool calls), the agent hits the 5-step cap and aborts with `max_iterations_exceeded`, forcing human adjusters to restart from scratch.
>
> **Root cause:** Using a dynamic, opaque ReAct loop for a workflow whose context-gathering steps (`fetch_policy`, `fetch_endorsements`, `fetch_history`) are known upfront, and hitting hard platform step/timeout caps.
>
> **Fix:** Move context gathering into deterministic Python code (or a `ParallelAgent` in ADK, Lesson 03) that fetches policy, endorsements, and prior claims in parallel in `< 400 ms`, then makes **one** grounded LLM call for the determination—cutting token spend by **73%** and eliminating step-cap failures.

### Worked example: Small refund vs. HITL pause vs. platform step cap

Consider a support agent runtime with `max_iterations = 4`, `max_tokens_per_turn = 8,000`, and a human-in-the-loop (HITL) rule requiring Return of Control whenever `issue_refund` exceeds \$100:
- **Order `ORD-101` (\$45):** `lookup_order` → `issue_refund($45)` completes in 2 steps (`2,400` tokens) and extracts `customer_tier='standard'` into long-term session facts.
- **Order `ORD-202` (\$240):** `lookup_order` → `issue_refund($240)` triggers `paused_for_approval` (Return of Control) at step 2 so your app can ask a human supervisor, then resumes cleanly via `resume_with_approval(approved=True)`.
- **Runaway loop (`ORD-999`):** 6 repeated `lookup_order` calls hit `max_iterations = 4` and terminate with `stopped_max_iterations`.
- **Policy-blocked tool (`delete_customer`):** Even if proposed by the model, code-level `denied_tools` blocks execution at step 1 with `denied_by_policy`.

## Build it step by step

Run this pure-Python 3 simulation of a managed agent runtime to observe session memory persistence, long-term fact extraction, Return-of-Control pausing and resuming, token-budget enforcement, code-level policy denial, and automated unit tests.

```python
from dataclasses import dataclass, field


@dataclass
class TraceEvent:
    step: int
    kind: str
    detail: str
    tokens_used: int = 0


@dataclass
class SessionState:
    session_id: str
    history: list[dict] = field(default_factory=list)
    long_term_facts: dict[str, str] = field(default_factory=dict)
    pending_action: tuple[str, dict] | None = None
    total_tokens: int = 0


@dataclass
class ManagedAgentRuntime:
    max_iterations: int = 4
    max_tokens_per_turn: int = 8_000
    hitl_refund_threshold: float = 100.0
    denied_tools: set[str] = field(default_factory=lambda: {"delete_customer", "drop_table"})
    sessions: dict[str, SessionState] = field(default_factory=dict)

    def _run_tool(self, name: str, args: dict) -> dict:
        if name == "lookup_order":
            orders = {
                "ORD-101": {"total": 45.0, "status": "delivered", "tier": "standard"},
                "ORD-202": {"total": 240.0, "status": "damaged", "tier": "vip"},
            }
            return orders.get(args["order_id"], {"error": "not_found"})
        if name == "search_kb":
            return {"snippet": "POL-30D: Damaged items qualify for full refund within 30 days."}
        if name == "issue_refund":
            return {"refunded": args["amount"], "order_id": args["order_id"]}
        return {"error": f"unknown_tool:{name}"}

    def run_turn(
        self,
        session_id: str,
        user_msg: str,
        scripted_plan: list[tuple[str, dict]],
        tokens_per_step: int = 1_200,
    ) -> dict:
        sess = self.sessions.setdefault(session_id, SessionState(session_id))
        sess.history.append({"role": "user", "content": user_msg})
        traces: list[TraceEvent] = []
        turn_tokens = 0

        for step, (tool, args) in enumerate(scripted_plan, start=1):
            if step > self.max_iterations:
                traces.append(TraceEvent(step, "abort", "max_iterations_exceeded"))
                return {
                    "status": "stopped_max_iterations",
                    "steps": step - 1,
                    "turn_tokens": turn_tokens,
                    "history_len": len(sess.history),
                    "traces": traces,
                }
            if turn_tokens + tokens_per_step > self.max_tokens_per_turn:
                traces.append(TraceEvent(step, "abort", "token_budget_exceeded"))
                return {
                    "status": "stopped_token_budget",
                    "steps": step - 1,
                    "turn_tokens": turn_tokens,
                    "history_len": len(sess.history),
                    "traces": traces,
                }
            turn_tokens += tokens_per_step
            sess.total_tokens += tokens_per_step

            if tool in self.denied_tools:
                traces.append(TraceEvent(step, "policy_deny", f"blocked:{tool}", tokens_per_step))
                sess.history.append({"role": "policy", "denied": tool})
                return {
                    "status": "denied_by_policy",
                    "steps": step,
                    "blocked_tool": tool,
                    "traces": traces,
                }

            if tool == "issue_refund" and args["amount"] > self.hitl_refund_threshold:
                sess.pending_action = (tool, args)
                sess.history.append({"role": "return_of_control", "tool": tool, "args": args})
                traces.append(TraceEvent(step, "return_of_control", f"{tool}({args})", tokens_per_step))
                return {
                    "status": "paused_for_approval",
                    "steps": step,
                    "pending_tool": tool,
                    "args": args,
                    "traces": traces,
                }

            result = self._run_tool(tool, args)
            if tool == "lookup_order" and "tier" in result:
                sess.long_term_facts["customer_tier"] = result["tier"]
            sess.history.append({"role": "tool", "tool": tool, "result": result})
            traces.append(TraceEvent(step, "tool_exec", f"{tool}->{result}", tokens_per_step))

        return {
            "status": "completed",
            "steps": len(scripted_plan),
            "turn_tokens": turn_tokens,
            "history_len": len(sess.history),
            "facts": dict(sess.long_term_facts),
            "traces": traces,
        }

    def resume_with_approval(self, session_id: str, approved: bool) -> dict:
        sess = self.sessions[session_id]
        if not sess.pending_action:
            return {"status": "no_pending_action"}
        tool, args = sess.pending_action
        sess.pending_action = None
        if not approved:
            sess.history.append({"role": "hitl", "decision": "rejected", "tool": tool})
            return {"status": "rejected_by_human", "tool": tool}
        result = self._run_tool(tool, args)
        sess.history.append({"role": "tool", "tool": tool, "result": result, "approved": True})
        return {"status": "completed_after_approval", "result": result, "history_len": len(sess.history)}


def run_tests() -> None:
    rt = ManagedAgentRuntime(max_iterations=4, max_tokens_per_turn=5_000, hitl_refund_threshold=100.0)

    # 1. Small refund completes & extracts long-term tier fact.
    r1 = rt.run_turn("s1", "Refund ORD-101", [
        ("lookup_order", {"order_id": "ORD-101"}),
        ("issue_refund", {"order_id": "ORD-101", "amount": 45.0}),
    ])
    assert r1["status"] == "completed" and r1["facts"]["customer_tier"] == "standard"

    # 2. Large refund pauses via Return of Control, then resumes on human approval.
    r2 = rt.run_turn("s2", "Refund ORD-202", [
        ("lookup_order", {"order_id": "ORD-202"}),
        ("issue_refund", {"order_id": "ORD-202", "amount": 240.0}),
    ])
    assert r2["status"] == "paused_for_approval"
    r2_resumed = rt.resume_with_approval("s2", approved=True)
    assert r2_resumed["status"] == "completed_after_approval" and r2_resumed["result"]["refunded"] == 240.0

    # 3. Runaway loop hits max_iterations.
    r3 = rt.run_turn("s3", "Loop", [("lookup_order", {"order_id": "ORD-999"}) for _ in range(6)])
    assert r3["status"] == "stopped_max_iterations" and r3["steps"] == 4

    # 4. Token budget cap aborts before max_iterations.
    r4 = rt.run_turn("s4", "Heavy", [("search_kb", {}) for _ in range(4)], tokens_per_step=2_000)
    assert r4["status"] == "stopped_token_budget" and r4["steps"] == 2

    # 5. Code-level policy blocks destructive tool even if proposed.
    r5 = rt.run_turn("s5", "Delete", [("delete_customer", {"id": "C-1"})])
    assert r5["status"] == "denied_by_policy" and r5["blocked_tool"] == "delete_customer"


def main() -> None:
    run_tests()
    rt = ManagedAgentRuntime(max_iterations=4, max_tokens_per_turn=8_000, hitl_refund_threshold=100.0)
    r1 = rt.run_turn("sess-a", "Refund ORD-101", [
        ("lookup_order", {"order_id": "ORD-101"}),
        ("issue_refund", {"order_id": "ORD-101", "amount": 45.0}),
    ])
    r2 = rt.run_turn("sess-b", "Refund ORD-202", [
        ("lookup_order", {"order_id": "ORD-202"}),
        ("issue_refund", {"order_id": "ORD-202", "amount": 240.0}),
    ])
    r2_resume = rt.resume_with_approval("sess-b", approved=True)
    r3 = rt.run_turn("sess-c", "ORD-999", [("lookup_order", {"order_id": "ORD-999"}) for _ in range(6)])
    r4 = rt.run_turn("sess-d", "Delete", [("delete_customer", {"id": "C-9"})])

    for label, res in [
        ("small_refund", r1),
        ("large_refund_hitl", r2),
        ("hitl_resumed", r2_resume),
        ("platform_step_cap", r3),
        ("policy_denied", r4),
    ]:
        summary = {k: v for k, v in res.items() if k != "traces"}
        print(f"{label:<20} -> {summary}")
    print("All assertions passed.")


if __name__ == "__main__":
    main()
```

Observed output:

```text
small_refund         -> {'status': 'completed', 'steps': 2, 'turn_tokens': 2400, 'history_len': 3, 'facts': {'customer_tier': 'standard'}}
large_refund_hitl    -> {'status': 'paused_for_approval', 'steps': 2, 'pending_tool': 'issue_refund', 'args': {'order_id': 'ORD-202', 'amount': 240.0}}
hitl_resumed         -> {'status': 'completed_after_approval', 'result': {'refunded': 240.0, 'order_id': 'ORD-202'}, 'history_len': 4}
platform_step_cap    -> {'status': 'stopped_max_iterations', 'steps': 4, 'turn_tokens': 4800, 'history_len': 5}
policy_denied        -> {'status': 'denied_by_policy', 'steps': 1, 'blocked_tool': 'delete_customer'}
All assertions passed.
```

## Common mistakes and debugging

- **Putting authorization only in the agent's instructions:** Never rely on "ask a human before refunding > \$100" in the system prompt. Enforce it in code via Return of Control or tool-side authorization checks so prompt injections cannot bypass it.
- **Debugging without orchestration traces:** Always enable trace/event logging (`enableTrace=True` on Bedrock Agents, Cloud Trace on Vertex Agent Engine) so you can inspect the exact tool arguments, retrieved chunks, and token counts per step.
- **Using a managed agent for a fixed workflow:** If your task is always `step A -> step B -> step C`, a plain deterministic pipeline in Python is faster, 3×–5× cheaper in tokens, and 100% predictable compared to a managed ReAct agent.
- **Letting tool outputs flood session memory:** Returning an unpaginated 25,000-token JSON blob from a Lambda tool fills the managed runtime's context window, triggering silent history truncation on the very next turn. Summarize and cap tool responses before returning them.
- **Forgetting idempotency keys on Return-of-Control resumes:** If a network timeout occurs while resuming a session after a human approves `issue_refund`, retrying the resume without an idempotency key can double-charge or double-refund.

## Interview practice

1. **Question:** What is "Return of Control" in a managed agent service, and why is it essential for enterprise apps?
   **Answer:** Return of Control lets the managed runtime pause mid-loop and return a proposed tool invocation to your application instead of executing it server-side. It is essential for human-in-the-loop approvals, calling private internal APIs not exposed to the cloud runtime, and enforcing code-level authorization.
2. **Question:** When should a team migrate off a managed agent service to a self-hosted loop (or ADK/LangGraph)?
   **Answer:** When they hit platform step/timeout caps, need custom context compaction or deterministic branching, want multi-cloud portability, or need sub-second control over streaming and tool retries.
3. **Question:** Why does a managed ReAct agent often cost significantly more tokens per task than a hand-written workflow?
   **Answer:** Managed runtimes inject a large hidden orchestration prompt on every reasoning step and re-send the growing conversation/tool history on each iteration, multiplying input token consumption by the number of steps.
4. **Question:** How do you protect a managed agent's session memory from context rot during long conversations?
   **Answer:** Cap tool-return payloads (e.g., max 500–1,000 tokens or top-5 records), store large artifacts in S3/GCS with short handle IDs rather than raw text in history, and isolate distinct sub-tasks into separate sub-sessions.
5. **Question:** If a managed agent has access to a Knowledge Base and a Lambda tool, how do you enforce tenant isolation?
   **Answer:** Pass the authenticated `tenant_id` in session attributes (not user-editable prompt text), apply mandatory metadata filters (`tenant_id == X`) on every Knowledge Base query, and validate `tenant_id` inside the Lambda/Return-of-Control handler.
6. **Question:** What is the security benefit of a managed code-interpreter sandbox over running `exec()` in your API container?
   **Answer:** A managed sandbox runs generated Python in an isolated, ephemeral microVM with no access to your VPC, IAM instance metadata, or local filesystem—preventing SSRF and lateral movement.
7. **Question:** How do you test a managed agent before deploying prompt or tool-schema changes to production?
   **Answer:** Maintain an offline/staging evaluation suite of golden trajectories, version your agent aliases (`DRAFT` vs `PROD` alias), and assert both final answer accuracy and tool-call invariants (e.g., `issue_refund` never called without `lookup_order`).

> [!cheatsheet]
> **Managed Agent Services Cheat Sheet**
> - **Examples:** AWS Bedrock Agents, Vertex AI Agent Engine, OpenAI Assistants/Responses.
> - **Managed for you:** ReAct loop, session memory, RAG Knowledge Base, sandboxed code execution.
> - **Key pattern:** `Return of Control` pauses the loop for HITL or local tool execution.
> - **Main limits:** Hidden prompts, step/timeout caps, rigid compaction, vendor lock-in.

## Quiz

<details>
<summary>1. Which four components does a managed agent service typically operate on your behalf?</summary>

**Answer:** The orchestration loop, session memory, managed RAG/Knowledge Bases, and sandboxed code execution.
</details>

<details>
<summary>2. What does Return of Control allow your application to do?</summary>

**Answer:** Intercept a proposed tool call from the managed runtime, execute it in your own environment (or ask a human for approval), and pass the result back to resume the session.
</details>

<details>
<summary>3. Why can debugging a managed agent be harder than debugging a custom Python loop?</summary>

**Answer:** The orchestration prompt, context truncation, and retry logic are hidden inside the provider's runtime, so you must rely on trace logs rather than direct code inspection.
</details>

<details>
<summary>4. What happens when a managed agent exceeds its `max_iterations` limit?</summary>

**Answer:** The runtime aborts the loop early and returns a stop status (e.g., `stopped_max_iterations`) to prevent infinite tool-calling loops and runaway token spend.
</details>

<details>
<summary>5. True or False: Managed agent services eliminate the need for code-level authorization on destructive tools.</summary>

**Answer:** **False.** Model instructions can be bypassed or misread; destructive actions must still be gated by code-level checks or Return of Control.
</details>

<details>
<summary>6. When is a plain Python workflow preferable to a managed agent service?</summary>

**Answer:** When the execution path is fixed and deterministic (e.g., `classify -> retrieve -> format`), where dynamic ReAct planning adds unnecessary latency, cost, and variance.
</details>

Test yourself with the full 16-question quiz: [Managed Agent Services Quiz](/practice/quiz/genai-25-02-managed-agent-services/).

## References

- [AWS Bedrock Agents Documentation](https://docs.aws.amazon.com/bedrock/latest/userguide/agents.html)
- [Google Cloud Vertex AI Agent Engine](https://cloud.google.com/vertex-ai/generative-ai/docs/agent-engine/overview)
- [OpenAI Assistants & Responses API](https://platform.openai.com/docs/guides/responses-vs-chat-completions)

## Summary

Managed agent services take the ReAct loop, session memory, retrieval, and code sandboxing off your hands—ideal for fast prototypes and standard internal assistants. Their boundaries—hidden prompts, step/timeout limits, and vendor lock-in—explain why teams often graduate to code-first agent toolkits like Google ADK or LangGraph as requirements harden.

---

Previous: [Hosted Model Services on the Major Clouds](../01-hosted-model-services-on-the-major-clouds/README.md) · Next: [Google's Agent Development Kit](../03-googles-agent-development-kit/README.md) · Track overview: [Track: Managed AI Platforms](../README.md)
