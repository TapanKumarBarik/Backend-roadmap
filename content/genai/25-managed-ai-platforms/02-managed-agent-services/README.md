# Managed Agent Services

**Track 25: Managed AI Platforms · Lesson 3 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> **In 60 seconds:** Managed agent services (AWS Bedrock Agents, Vertex AI Agent Engine, OpenAI Assistants / Responses API) run the ReAct loop, tool-call parsing, session memory, and code-execution sandboxes on the provider's servers. They eliminate boilerplate for standard assistants, but impose platform step limits, opaque prompt assembly, and restricted control over custom retry or compaction logic.

> [!key]
> **Key takeaway:** Managed agent services accelerate standard tool-and-RAG assistants, but whenever you need deterministic state machines, custom context compaction, or fine-grained latency budgets, owning the agent loop yourself is simpler and easier to debug.

<!-- play: genai-agent-patterns -->

## Why this matters

Building a production agent by hand requires writing a ReAct loop, managing conversation state across turns, parsing tool JSON, enforcing iteration caps, indexing documents for retrieval, and sandboxing code execution. Managed agent services package all of that into a hosted runtime: you register an OpenAPI schema or Lambda/Cloud Function, attach a Knowledge Base, and call `invoke_agent(session_id, prompt)`.

The trade-off is loss of control. When a managed agent loops unexpectedly, truncates context badly, or hits a platform timeout, you are debugging through cloud trace logs rather than stepping through your own Python loop.

## How it works

### What they take off your hands

A managed agent service owns four pieces of infrastructure that you would otherwise build and host yourself:

1. **Orchestration loop:** Calls the model, parses tool requests, dispatches them, feeds results back, and repeats until a final answer or stop condition.
2. **Managed memory:** Persists short-term turn history per `session_id` and optionally extracts long-term user facts across sessions.
3. **Managed retrieval (RAG):** Chunks, embeds, and queries documents from S3/GCS/SharePoint via a declarative Knowledge Base.
4. **Code interpreter / sandbox:** Executes generated Python in an isolated microVM for data analysis without exposing your app servers.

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

### Tools, memory and orchestration as a service

- **Tool execution models:** Tools can run **server-side** (the platform invokes an AWS Lambda or Cloud Run endpoint directly) or via **Return of Control** (the platform pauses the loop and returns the proposed tool call + arguments to your backend so you can execute it locally or request human-in-the-loop approval).
- **Session state:** Instead of serializing and resending the full message array on every HTTP request, you pass a `session_id` and the platform reloads history and session attributes.

### Where they limit you

| Constraint | What happens in practice | Impact on production |
| :--- | :--- | :--- |
| **Hidden orchestration prompts** | Platform injects its own ReAct/tool-use system template | Harder to tune edge-case behavior or debug prompt regressions |
| **Fixed iteration & timeout caps** | Platform aborts after e.g. 5–10 steps or 60–120s | Multi-step research or batch workflows fail mid-flight |
| **Rigid context compaction** | History is truncated or summarized by platform rules | Important tool outputs may be dropped silently |
| **Vendor lock-in** | Agent definitions, session stores, and trace formats are provider-specific | Migrating to another cloud or self-hosted loop requires a rewrite |

### Worked example: Small refund vs. HITL pause vs. platform step cap

Consider a support agent runtime with `max_iterations = 4` and a human-in-the-loop (HITL) rule requiring Return of Control whenever `issue_refund` exceeds \$100:
- **Order `ORD-101` (\$45):** `lookup_order` → `issue_refund($45)` completes in 2 steps inside the managed runtime.
- **Order `ORD-202` (\$240):** `lookup_order` → `issue_refund($240)` triggers `paused_for_approval` (Return of Control) at step 2 so your app can ask a human supervisor before executing.
- **Runaway loop (`ORD-999`):** 6 repeated `lookup_order` calls hit `max_iterations = 4` and terminate with `stopped_max_iterations`.

## Build it step by step

Run this pure-Python 3 simulation of a managed agent runtime to see session memory persistence, tool dispatch, Return-of-Control pausing, and platform step-cap enforcement.

```python
from dataclasses import dataclass, field


@dataclass
class ManagedAgentRuntime:
    max_iterations: int = 4
    hitl_refund_threshold: float = 100.0
    sessions: dict[str, list[dict]] = field(default_factory=dict)

    def _run_tool(self, name: str, args: dict) -> dict:
        if name == "lookup_order":
            orders = {"ORD-101": {"total": 45.0, "status": "delivered"},
                      "ORD-202": {"total": 240.0, "status": "damaged"}}
            return orders.get(args["order_id"], {"error": "not_found"})
        if name == "issue_refund":
            return {"refunded": args["amount"], "order_id": args["order_id"]}
        return {"error": f"unknown_tool:{name}"}

    def run_turn(self, session_id: str, order_id: str, scripted_plan: list[tuple[str, dict]]) -> dict:
        history = self.sessions.setdefault(session_id, [])
        history.append({"role": "user", "order_id": order_id})
        for step, (tool, args) in enumerate(scripted_plan, start=1):
            if step > self.max_iterations:
                return {"status": "stopped_max_iterations", "steps": step - 1, "history_len": len(history)}
            if tool == "issue_refund" and args["amount"] > self.hitl_refund_threshold:
                history.append({"role": "return_of_control", "tool": tool, "args": args})
                return {"status": "paused_for_approval", "steps": step, "pending_tool": tool, "args": args}
            result = self._run_tool(tool, args)
            history.append({"role": "tool", "tool": tool, "result": result})
        return {"status": "completed", "steps": len(scripted_plan), "history_len": len(history)}


def main() -> None:
    runtime = ManagedAgentRuntime(max_iterations=4, hitl_refund_threshold=100.0)
    r1 = runtime.run_turn("sess-a", "ORD-101", [
        ("lookup_order", {"order_id": "ORD-101"}),
        ("issue_refund", {"order_id": "ORD-101", "amount": 45.0}),
    ])
    r2 = runtime.run_turn("sess-b", "ORD-202", [
        ("lookup_order", {"order_id": "ORD-202"}),
        ("issue_refund", {"order_id": "ORD-202", "amount": 240.0}),
    ])
    r3 = runtime.run_turn("sess-c", "ORD-999", [
        ("lookup_order", {"order_id": "ORD-999"}) for _ in range(6)
    ])
    for label, res in [("small_refund", r1), ("large_refund_hitl", r2), ("platform_step_cap", r3)]:
        print(f"{label:<20} -> {res}")


if __name__ == "__main__":
    main()
```

Observed output:

```text
small_refund         -> {'status': 'completed', 'steps': 2, 'history_len': 3}
large_refund_hitl    -> {'status': 'paused_for_approval', 'steps': 2, 'pending_tool': 'issue_refund', 'args': {'order_id': 'ORD-202', 'amount': 240.0}}
platform_step_cap    -> {'status': 'stopped_max_iterations', 'steps': 4, 'history_len': 5}
```

## Common mistakes and debugging

- **Putting authorization only in the agent's instructions:** Never rely on "ask a human before refunding > \$100" in the system prompt. Enforce it in code via Return of Control or tool-side authorization checks.
- **Debugging without orchestration traces:** Always enable trace/event logging on managed agent calls so you can inspect the exact tool arguments, retrieved chunks, and token counts per step.
- **Using a managed agent for a fixed workflow:** If your task is always `step A -> step B -> step C`, a plain deterministic pipeline in Python is faster, cheaper, and 100% predictable compared to a managed ReAct agent.

## Interview practice

1. **Question:** What is "Return of Control" in a managed agent service, and why is it essential for enterprise apps?
   **Answer:** Return of Control lets the managed runtime pause mid-loop and return a proposed tool invocation to your application instead of executing it server-side. It is essential for human-in-the-loop approvals, calling private internal APIs not exposed to the cloud runtime, and enforcing code-level authorization.
2. **Question:** When should a team migrate off a managed agent service to a self-hosted loop (or ADK/LangGraph)?
   **Answer:** When they hit platform step/timeout caps, need custom context compaction or deterministic branching, want multi-cloud portability, or need sub-second control over streaming and tool retries.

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
