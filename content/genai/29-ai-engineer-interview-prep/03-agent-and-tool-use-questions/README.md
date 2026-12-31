# Agent and Tool-Use Questions

**Track 29: AI Engineer Interview Prep · Lesson 4 of 6** · **Estimated Time:** ~30 min reading · 40 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Prefer deterministic workflows over open-ended agent loops whenever the control flow is known.** Agents add latency, cost, and variance; use an agent loop only when the number and order of steps cannot be fixed ahead of time.
> 2. **Every agent loop needs four hard bounds:** `max_steps`, `token_budget`, per-tool timeouts, and **cycle/loop detection** (halting repeated identical tool calls).
> 3. **Tool execution is a security boundary.** Validate arguments against a strict JSON schema, enforce an explicit tool allowlist and user-scoped IAM permissions, and require Human-in-the-Loop (HITL) confirmation for irreversible side effects.
> 4. **Make side-effecting tools idempotent.** Retries after network timeouts or agent self-correction must pass an `idempotency_key` so a refund or email is never executed twice.
> 5. **Evaluate agents on both trajectory and outcome.** Check not just whether the final answer looks right, but whether the agent chose valid tools, respected constraints, and stayed within step/cost budgets.

> [!key]
> An agent is a `while` loop around a probabilistic planner; production reliability comes from the deterministic guardrails, schemas, and budgets wrapping that loop.

<!-- play: genai-agent-react -->

## What it will cover

- Questions with worked answers
- Reliability and safety follow-ups
- Follow-ups interviewers add

---

## Why this matters

Agentic workflows are where backend engineering and LLM orchestration collide. Interviewers love agent questions because naive candidates propose an unbounded `while True:` loop that gives an LLM unrestricted API keys, whereas senior engineers immediately ask: *How do we bound cost and latency? How do we prevent infinite retry loops? What happens if a tool times out mid-workflow? How do we stop prompt injection in a tool response from hijacking the next tool call?*

---

## How it works

### 1. The Bounded ReAct Execution Loop

A production ReAct (Reason + Act) runtime treats the LLM as an untrusted proposer and places a deterministic **Tool Gateway** between every model decision and execution:

```mermaid
flowchart TD
    S["Start: Goal + Budgets (max_steps, token_budget)"] --> B{"Steps & Tokens OK?"}
    B -->|"No"| STOP["Halt: Budget Exceeded + Partial Summary"]
    B -->|"Yes"| LLM["LLM Proposes Action or Final Answer"]
    LLM -->|"Final Answer"| DONE["Return Verified Response"]
    LLM -->|"Tool Call"| GATE["Tool Gate: Allowlist + Schema + Loop Check"]
    GATE -->|"Invalid / Loop"| ERR["Feed Structured Error or Halt"]
    ERR --> B
    GATE -->|"Valid"| HITL{"Side-Effecting & High Risk?"}
    HITL -->|"Yes"| CONF["Require Idempotency Key + HITL Approval"]
    HITL -->|"No"| EXEC["Execute Tool with Timeout"]
    CONF --> EXEC
    EXEC -->|"Observation"| B
```

### 2. Idempotency & Prompt-Injection Defense Across Tool Calls

```mermaid
sequenceDiagram
    autonumber
    participant Agent as Agent Runtime
    participant Gate as Tool Gateway
    participant API as Downstream Billing API

    Agent->>Gate: issue_refund(order_id="ord_101", amount=45, key="k1")
    Gate->>Gate: Check allowlist + schema + amount <= $100 cap
    Gate->>API: POST /refunds (Idempotency-Key: k1)
    API-->>Gate: 504 Gateway Timeout (network drop)
    Gate-->>Agent: Retryable timeout error
    Agent->>Gate: Retry issue_refund(order_id="ord_101", amount=45, key="k1")
    Gate->>API: POST /refunds (Idempotency-Key: k1)
    API-->>Gate: 200 OK (replays original refund, no double charge)
```

### Answer-Depth Rubric Matrix

| Agent Topic | Weak (1) | Mid (2) | Senior (3) | Bar-Raiser (4) |
|---|---|---|---|---|
| **Workflow vs Agent** | "Use multi-agent crews for everything" | "Use agents when tasks are complex" | Distinguishes fixed DAG workflows (routing, map-reduce) from dynamic ReAct loops | Justifies latency/cost/variance trade-offs and starts with the simplest deterministic state machine |
| **Tool Reliability** | "Pass tool functions to the LLM" | "Use JSON mode and retry on error" | Validates strict schemas, feeds concise error messages back for self-correction, caps retries | Adds idempotency keys, circuit breakers, per-tool timeouts, and loop/cycle detection |
| **Safety & Excessive Agency** | "Tell the prompt not to delete data" | "Only give read-only tools if possible" | Enforces user-scoped OAuth/IAM, tool allowlists, and HITL gates for writes | Isolates untrusted tool outputs (indirect injection), separates read/write identities, audits every call |
| **Agent Evaluation** | "Check if the final text looks good" | "Run end-to-end test prompts" | Evaluates final state + tool-call accuracy (`precision/recall` of args) + step/cost efficiency | Uses deterministic sandboxes/mocks, tests adversarial tool failures, and tracks pass@k vs pass^k |

### Worked Quantitative Drill: Worst-Case Latency & Cost of an Unbounded vs Bounded Agent

Suppose an agent uses a frontier model (`$2.50 / 1M` input tokens, `$10.00 / 1M` output tokens), and each ReAct step appends `1,500` tokens of tool definitions + conversation history and generates `250` output tokens:
- **Step 1:** `1,500` in, `250` out (`1,750` total context)
- **Step $k$:** Context grows linearly: $\text{In}_k \approx 1,500 + (k-1)\cdot 500$ tokens.
- Over `max_steps = 5`:
  - Total input tokens $\approx 1500 + 2000 + 2500 + 3000 + 3500 = 12{,}500$ tokens (`$0.03125`).
  - Total output tokens $= 5 \times 250 = 1{,}250$ tokens (`$0.01250`).
  - **Bounded cost:** `$0.04375` per run; if each step takes ~1.8s (LLM + tool), worst-case latency is `~9.0s`.
- **Without `max_steps` or loop detection** (an agent stuck retrying a broken search 40 times):
  - Input tokens balloon to $> 450{,}000$ tokens (`>$1.12` per single stuck user!) and latency exceeds `72s` before hitting context limits.

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical): The Infinite Retry Refund Loop**
>
> **Assumptions:** A customer-support agent has `lookup_order` and `issue_refund` tools. There is no `max_steps` cap, no loop detector, and `issue_refund` is not idempotent.
>
> **Failure:** A downstream payment gateway returns a transient `502 Bad Gateway` after processing a \$50 refund. The agent interprets the `502` as "refund failed, try again" and calls `issue_refund` 6 more times before the user closes the tab—issuing \$350 in duplicate refunds.
>
> **Root Cause:** Three missing controls: (1) no `idempotency_key` on `issue_refund`, (2) no cycle/loop detector stopping repeated identical `(tool, args)` calls, and (3) no HITL or autonomous-cap gate on financial write tools.
>
> **Remediation:** Require a deterministic `idempotency_key` derived from `(conversation_id, order_id, action)`, cap `max_steps=5`, halt immediately on repeated identical tool calls, and route any refund above \$100 to a human approval queue.

---

## Build it step by step

Let's implement a pure-Python **Bounded ReAct Agent Runtime** with strict schema validation, allowlist policy enforcement, loop detection, and idempotency caching for side-effecting tools.

```python
from dataclasses import dataclass, field
from typing import Callable


@dataclass(frozen=True)
class ToolSpec:
    name: str
    required_args: tuple[str, ...]
    arg_types: dict[str, type]
    side_effecting: bool
    handler: Callable[[dict], dict]


@dataclass
class AgentState:
    max_steps: int
    token_budget: int
    steps_taken: int = 0
    tokens_used: int = 0
    seen_calls: set[tuple[str, str]] = field(default_factory=set)
    idempotency_cache: dict[str, dict] = field(default_factory=dict)
    trace: list[str] = field(default_factory=list)


def validate_tool_call(spec: ToolSpec, args: dict) -> str | None:
    for req in spec.required_args:
        if req not in args:
            return f"Missing required arg '{req}'"
    for key, expected_type in spec.arg_types.items():
        if key in args and not isinstance(args[key], expected_type):
            return f"Arg '{key}' must be {expected_type.__name__}"
    return None


def run_bounded_agent(
    planned_actions: list[dict],
    tools: dict[str, ToolSpec],
    max_steps: int = 5,
    token_budget: int = 2000,
) -> dict[str, object]:
    state = AgentState(max_steps=max_steps, token_budget=token_budget)

    for action in planned_actions:
        if state.steps_taken >= state.max_steps:
            return {"status": "STOPPED_MAX_STEPS", "steps": state.steps_taken, "tokens": state.tokens_used, "trace": state.trace}
        step_tokens = int(action.get("tokens", 250))
        if state.tokens_used + step_tokens > state.token_budget:
            return {"status": "STOPPED_TOKEN_BUDGET", "steps": state.steps_taken, "tokens": state.tokens_used, "trace": state.trace}

        state.steps_taken += 1
        state.tokens_used += step_tokens

        if action.get("type") == "final":
            state.trace.append(f"step={state.steps_taken}:final")
            return {"status": "COMPLETED", "answer": action["answer"], "steps": state.steps_taken, "tokens": state.tokens_used, "trace": state.trace}

        tool_name = action.get("tool", "")
        args = action.get("args", {})
        if tool_name not in tools:
            state.trace.append(f"step={state.steps_taken}:blocked_unknown_tool:{tool_name}")
            return {"status": "STOPPED_POLICY", "reason": f"Unknown tool '{tool_name}'", "steps": state.steps_taken, "trace": state.trace}

        spec = tools[tool_name]
        err = validate_tool_call(spec, args)
        if err:
            state.trace.append(f"step={state.steps_taken}:validation_error:{err}")
            continue

        sig = (tool_name, repr(sorted(args.items())))
        if sig in state.seen_calls:
            state.trace.append(f"step={state.steps_taken}:loop_detected:{tool_name}")
            return {"status": "STOPPED_LOOP", "steps": state.steps_taken, "tokens": state.tokens_used, "trace": state.trace}
        state.seen_calls.add(sig)

        idem_key = action.get("idempotency_key")
        if spec.side_effecting and idem_key and idem_key in state.idempotency_cache:
            result = state.idempotency_cache[idem_key]
            state.trace.append(f"step={state.steps_taken}:idempotent_replay:{tool_name}")
        else:
            result = spec.handler(args)
            if spec.side_effecting and idem_key:
                state.idempotency_cache[idem_key] = result
            state.trace.append(f"step={state.steps_taken}:executed:{tool_name}")

    return {"status": "STOPPED_NO_FINAL", "steps": state.steps_taken, "tokens": state.tokens_used, "trace": state.trace}


def run_tests() -> None:
    side_effect_count = 0

    def lookup_order(args: dict) -> dict:
        return {"order_id": args["order_id"], "amount": 45}

    def issue_refund(args: dict) -> dict:
        nonlocal side_effect_count
        side_effect_count += 1
        return {"refunded": args["amount"], "ok": True}

    tools = {
        "lookup_order": ToolSpec("lookup_order", ("order_id",), {"order_id": str}, False, lookup_order),
        "issue_refund": ToolSpec("issue_refund", ("order_id", "amount"), {"order_id": str, "amount": int}, True, issue_refund),
    }

    happy_plan = [
        {"type": "tool", "tool": "lookup_order", "args": {"order_id": "ord_101"}, "tokens": 300},
        {"type": "tool", "tool": "issue_refund", "args": {"order_id": "ord_101", "amount": "45"}, "tokens": 200},
        {"type": "tool", "tool": "issue_refund", "args": {"order_id": "ord_101", "amount": 45}, "idempotency_key": "k1", "tokens": 300},
        {"type": "final", "answer": "Refunded $45 for ord_101.", "tokens": 200},
    ]
    res1 = run_bounded_agent(happy_plan, tools)
    assert res1["status"] == "COMPLETED" and side_effect_count == 1

    res2 = run_bounded_agent([
        {"type": "tool", "tool": "lookup_order", "args": {"order_id": "ord_101"}, "tokens": 200},
        {"type": "tool", "tool": "lookup_order", "args": {"order_id": "ord_101"}, "tokens": 200},
    ], tools)
    assert res2["status"] == "STOPPED_LOOP"

    res3 = run_bounded_agent([{"type": "tool", "tool": "drop_database", "args": {}, "tokens": 100}], tools)
    assert res3["status"] == "STOPPED_POLICY"

    print("Happy path:", res1)
    print("Loop guard:", res2)
    print("Policy guard:", res3)
    print("All Lesson 03 assertions passed.")


if __name__ == "__main__":
    run_tests()
```

Observed output:

```text
Happy path: {'status': 'COMPLETED', 'answer': 'Refunded $45 for ord_101.', 'steps': 4, 'tokens': 1000, 'trace': ['step=1:executed:lookup_order', "step=2:validation_error:Arg 'amount' must be int", 'step=3:executed:issue_refund', 'step=4:final']}
Loop guard: {'status': 'STOPPED_LOOP', 'steps': 2, 'tokens': 400, 'trace': ['step=1:executed:lookup_order', 'step=2:loop_detected:lookup_order']}
Policy guard: {'status': 'STOPPED_POLICY', 'reason': "Unknown tool 'drop_database'", 'steps': 1, 'trace': ['step=1:blocked_unknown_tool:drop_database']}
All Lesson 03 assertions passed.
```

---

## Common mistakes and debugging

1. **Passing 40+ tool schemas in every prompt:** Bloats input tokens, increases TTFT, and degrades tool-selection accuracy. Group or dynamically retrieve only the 3–8 relevant tools per intent.
2. **Returning raw 50KB API payloads into the agent context:** A single giant JSON response can overflow context or bury key fields. Summarize/project tool outputs to only the fields the agent needs.
3. **Allowing the LLM to supply `user_id` or `tenant_id` as a tool argument:** A prompt injection can spoof another user's ID. Always inject authenticated identity from the server session context inside the Tool Gateway.
4. **No distinction between retryable and non-retryable tool errors:** Retrying a `400 Validation Error` with identical arguments wastes budget; return the schema error to the model so it can fix its arguments, or halt on `403 Forbidden`.
5. **Evaluating agents only on `pass@1` without `pass^k`:** An agent that succeeds 1 out of 3 tries (`pass@3` high) is unacceptable in production if reliability across 5 consecutive runs (`pass^5`) collapses.

---

## Interview practice

<details>
<summary><strong>1. When should you build a fixed workflow (DAG) instead of an autonomous agent?</strong></summary>

Use a fixed workflow whenever the sequence of steps is predictable (e.g., classify intent -> retrieve -> generate -> validate). Fixed workflows are faster, cheaper, easier to test, and deterministic. Reserve autonomous agent loops for open-ended tasks where the required tools and step count depend dynamically on intermediate observations.
</details>

<details>
<summary><strong>2. How do you prevent an indirect prompt injection inside a web search or email tool from hijacking the agent?</strong></summary>

Treat all tool outputs as untrusted data: (1) wrap tool observations in explicit data delimiters, (2) enforce least-privilege tool scopes (read-only sessions cannot invoke write tools), (3) require deterministic HITL confirmation before any state-changing action (sending emails, transferring funds, deleting records), and (4) validate all tool arguments against strict server-side schemas.
</details>

<details>
<summary><strong>3. Follow-up: What happens when an agent hits `max_steps` before finishing?</strong></summary>

Never crash with a raw `500` or silent timeout. Exit the loop cleanly, log the full trajectory for offline debugging, and run a single final synthesis pass (with tools disabled) that summarizes what was accomplished, what failed, and what the user can do next.
</details>

<details>
<summary><strong>4. How do you design tool descriptions and schemas so models make fewer calling errors?</strong></summary>

Write crisp docstrings stating *when* to use (and *not* use) the tool, use strict enums and explicit types (`Literal`, `int`, `ISO-8601 date`), keep parameter counts minimal, and return actionable error strings (`"Expected integer cents, got string '$45'"`) so the model can self-correct on the next step.
</details>

<details>
<summary><strong>5. Why is `idempotency_key` critical for agentic tool execution?</strong></summary>

Agents frequently retry after transient network timeouts or ambiguous tool responses. Without an idempotency key checked by the downstream service, retrying a `create_ticket` or `issue_refund` call creates duplicate records or double charges.
</details>

<details>
<summary><strong>6. How do you test an agent in CI without calling live external APIs or spending $50/run?</strong></summary>

Build a deterministic **Tool Sandbox / Mock Environment** that replays recorded tool responses and simulates failure modes (timeouts, `400` schema errors, injected text). Assert both **final state** (e.g., database mock reflects 1 refund) and **trajectory constraints** (steps <= 4, no forbidden tools called).
</details>

<details>
<summary><strong>7. Single-agent vs multi-agent: when does splitting into multiple agents actually help?</strong></summary>

Split only when a single context window gets polluted by too many tools (>15–20) or conflicting system instructions, or when sub-tasks can run **in parallel** with isolated read-only contexts (e.g., parallel research subagents returning compact summaries to a coordinator). Otherwise, multi-agent handoffs add latency, coordination bugs, and token overhead.
</details>

---

> [!cheatsheet] Agent & Tool-Use Interview Quick Reference
> ### 1. Mandatory Loop Guardrails
> - `max_steps` (e.g., 5–8) + `token_budget` + per-tool timeout.
> - **Cycle detector:** Halt on repeated identical `(tool, args)`.
> - **Clean exit:** Graceful partial summary when budget expires.
>
> ### 2. Tool Gateway Security & Reliability
> - **Identity:** Inject `user_id` / `tenant_id` server-side (never LLM-supplied).
> - **Validation:** Strict JSON schema + allowlist + HITL gate for high-risk writes.
> - **Idempotency:** Deterministic `idempotency_key` for all side-effecting tools.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Agent and Tool-Use Questions Quiz](/practice/quiz/genai-29-03-agent-and-tool-use-questions/).

<details>
<summary><strong>1. Why should you prefer a deterministic workflow over a ReAct agent when the step order is known?</strong></summary>

Fixed workflows have lower latency, lower token cost, predictable execution paths, and much simpler testing and debugging.
</details>

<details>
<summary><strong>2. What is the purpose of a cycle/loop detector in an agent runtime?</strong></summary>

It detects when the model repeatedly proposes the exact same `(tool, args)` call and halts the loop early instead of burning the entire step and token budget.
</details>

<details>
<summary><strong>3. Why should `tenant_id` or `user_id` never be an LLM-populated tool parameter?</strong></summary>

An attacker using prompt injection could instruct the LLM to pass another user's ID; identity must come from the authenticated server session.
</details>

<details>
<summary><strong>4. What does `idempotency_key` prevent in side-effecting agent tools?</strong></summary>

It prevents duplicate side effects (such as double refunds or duplicate emails) when a network timeout or agent retry re-submits the same tool call.
</details>

<details>
<summary><strong>5. True or False: Returning a raw 50KB JSON blob from a tool directly into the agent context is good practice.</strong></summary>

False. Oversized tool outputs bloat token cost, increase latency, and distract attention; project and summarize outputs to essential fields first.
</details>

<details>
<summary><strong>6. What two things should an agent evaluation suite measure besides final answer text?</strong></summary>

Tool-selection/argument correctness (trajectory) and operational efficiency/constraints (steps taken, token cost, and policy compliance).
</details>

---

## References

- [Anthropic — Building Effective Agents](https://www.anthropic.com/engineering/building-effective-agents) — workflows vs agents and tool design principles.
- [Yao et al. — ReAct: Synergizing Reasoning and Acting in Language Models](https://arxiv.org/abs/2210.03629) — foundational Thought/Action/Observation loop.
- [OWASP Top 10 for LLM Applications](https://owasp.org/www-project-top-10-for-large-language-model-applications/) — LLM01 (Prompt Injection) and LLM06 (Excessive Agency).

---

## Summary

Agent interview questions test whether you can turn a probabilistic `while` loop into a safe, bounded service: start with deterministic workflows when possible, enforce `max_steps`, `token_budget`, and loop detection, validate every tool call behind a server-side gateway with idempotency keys, and evaluate trajectories in deterministic sandboxes.

---

Previous: [Retrieval and RAG Questions](../02-retrieval-and-rag-questions/README.md) · Next: [Evaluation, Safety and Production Questions](../04-evaluation-safety-and-production-questions/README.md) · Track overview: [Track: AI Engineer Interview Prep](../README.md)
