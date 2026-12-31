# Google's Agent Development Kit

**Track 25: Managed AI Platforms · Lesson 4 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> **In 60 seconds:** Google's Agent Development Kit (ADK) is an open-source, code-first Python/TypeScript/Go/Java framework for building and deploying agents. It models agents as composable `BaseAgent` trees (`LlmAgent`, `SequentialAgent`, `ParallelAgent`, `LoopAgent`) communicating through an append-only `Event` stream and shared `session.state`, and deploys seamlessly to Cloud Run or Vertex AI Agent Engine.

> [!key]
> **Key takeaway:** ADK separates *deterministic workflow orchestration* (`SequentialAgent`, `ParallelAgent`, `LoopAgent`) from *LLM reasoning* (`LlmAgent`), giving you the testability of Python code locally and one-command deployment to managed cloud runtimes.

<!-- play: genai-agent-cost -->

## Why this matters

In Lesson 02 we saw the limits of opaque managed agent services: hidden orchestration prompts, rigid step caps, and console-configured workflows that are hard to unit-test in CI. Yet writing every multi-agent orchestrator, session store, streaming UI, and deployment wrapper from scratch slows teams down.

Google's **Agent Development Kit (ADK)** bridges that gap: your agent logic lives in version-controlled Python code (not a cloud console form), runs locally with a built-in dev UI (`adk web`) and CLI (`adk run`), and deploys to **Vertex AI Agent Engine** or **Cloud Run** without rewriting the runtime. Because control flow is expressed in deterministic workflow agents (`SequentialAgent`, `ParallelAgent`, `LoopAgent`) rather than praying an LLM remembers to call step B after step A, you get predictable latency, testable state transitions, and clean observability.

## How it works

### The building blocks of an agent

ADK models every agent system as a tree of `BaseAgent` nodes orchestrated by a `Runner`:

- **`LlmAgent`:** Wraps a model (Gemini by default, or any model via LiteLLM—including Claude, GPT, and local vLLM/Ollama), system instructions, `output_key` (where its response is written in `session.state`), and Python function tools.
- **Workflow Agents (`SequentialAgent`, `ParallelAgent`, `LoopAgent`):** Deterministic, non-LLM orchestrators that control execution order without spending tokens on routing:
  - `SequentialAgent`: runs sub-agents one after another in fixed order.
  - `ParallelAgent`: fans out sub-agents concurrently to gather independent context (e.g., sentiment + policy + account history) in one wall-clock round-trip.
  - `LoopAgent`: repeats sub-agents until `max_iterations` or a sub-agent emits `Event(escalate=True)`.
- **`Runner`, `Session`, and `Event`:** The `Runner` executes the root agent, applies each `Event.state_delta` to `session.state`, persists the `Event` log via `SessionService`, and streams events back to the caller. Tools read and mutate `session.state` via `ToolContext` rather than mutating global variables.

```mermaid
flowchart TD
    Runner["ADK Runner + Session State"] --> Seq["SequentialAgent: triage_root"]
    Seq --> Par["ParallelAgent: gather_context"]
    Par --> S1["LlmAgent: sentiment_agent"]
    Par --> S2["LlmAgent: policy_agent"]
    Seq --> Loop["LoopAgent: refine_loop (max=3)"]
    Loop --> D["LlmAgent: drafter"]
    Loop --> C["LlmAgent: critic<br/>(escalate=True when score >= 0.85)"]
```

### Event-Sourced State, Callbacks, and Local-to-Cloud Deployment

Two architectural features make ADK practical for production backend teams:

1. **Deterministic Guardrail Callbacks (`before_model_callback`, `before_tool_callback`):** Instead of putting safety rules only in the prompt, ADK lets you attach Python callbacks before every model call (for PII redaction or prompt-injection checks) and before every tool call (for RBAC authorization or argument validation). Returning a response from a callback short-circuits the model or tool call deterministically.
2. **Same Agent Tree, Three Deployment Targets:** You write the `BaseAgent` tree once and promote it from local laptop debugging to managed cloud production without changing business logic:

```mermaid
flowchart LR
    Code["Versioned Python Agent Tree<br/>(LlmAgent + Workflow Agents)"] --> Local["1. Local Dev<br/>(adk run / adk web + pytest)"]
    Code --> Container["2. Containerized Runtime<br/>(adk api_server -> Cloud Run / GKE)"]
    Code --> Engine["3. Managed Cloud Runtime<br/>(adk deploy agent_engine -> Vertex AI)"]
    Local -->|"Pass golden evals"| Container
    Local -->|"Pass golden evals"| Engine
```

- **Local CLI & Dev Web UI:** `adk run` and `adk web` inspect every `Event`, `state_delta`, and tool call in real time, while `pytest` exercises `Runner` offline with mock models or recorded fixtures.
- **Containerized Self-Hosting:** `adk api_server` or a FastAPI wrapper deploys to Cloud Run or Kubernetes when you need custom VPC ingress, sidecars, or self-hosted vLLM endpoints.
- **Managed Runtime:** `adk deploy agent_engine` packages the agent into Vertex AI Agent Engine for managed `SessionService` persistence, autoscaling, IAM/PSC security, and Cloud Trace observability.

### State Scoping and Memory Hygiene

ADK `session.state` uses key prefixes to separate lifetimes cleanly:
- **Unprefixed keys** (e.g., `draft`, `score`): scoped to the current session.
- **`user:` keys** (e.g., `user:preferred_language`): persisted across sessions for the same user when backed by a persistent `SessionService`.
- **`app:` keys**: shared application-wide configuration or read-only metadata.
- **`temp:` keys**: scratchpad state discarded at the end of the current invocation so intermediate tool blobs do not bloat long-term session storage.

### Sub-Agent Delegation, Streaming, and A2A Interoperability

Beyond deterministic workflow agents, ADK supports two additional production patterns:
1. **Dynamic Delegation (`sub_agents` + `transfer_to_agent`):** When a root `LlmAgent` owns specialized sub-agents (e.g., `billing_agent`, `shipping_agent`), ADK automatically exposes `transfer_to_agent(agent_name)` as a tool. Use dynamic delegation when user intent is open-ended; use `SequentialAgent`/`ParallelAgent` when the execution order is fixed.
2. **Bidirectional Streaming & A2A:** ADK supports SSE/WebSocket streaming for real-time text and audio/video (`LiveRequestQueue`), and exposes **Agent2Agent (A2A)** agent cards so an ADK agent on Vertex AI can delegate tasks to remote agents running on AWS Bedrock or LangGraph over standard HTTP/JSON-RPC.

### Testing ADK Agents in CI Without Live LLM Calls

Because `BaseAgent` and `Runner` are plain Python classes, you can run fast, deterministic CI suites before touching any cloud endpoint:
- **Unit tests:** Swap the model backend for a scripted stand-in (as in the implementation below) to verify `ParallelAgent` key isolation, `LoopAgent` early-exit invariants, and `before_tool_callback` authorization.
- **Trajectory evals (`adk eval`):** Record golden `(user_prompt, expected_tool_sequence, expected_final_answer)` JSON fixtures and run them against a staging model on every PR to catch regressions before `adk deploy agent_engine`.

### Session Persistence Backends (`SessionService`)

Because `Runner` decouples agent logic from storage, you can swap session backends by environment with one configuration change:
- **`InMemorySessionService`:** Zero-setup local development and `pytest` suites; state disappears when the process exits.
- **`DatabaseSessionService` (SQLite / Cloud SQL Postgres):** Self-hosted persistence for Cloud Run or GKE deployments where you own the VPC and database backups.
- **`VertexAiSessionService`:** Managed, horizontally scalable session and event store inside Vertex AI Agent Engine, paired with automatic Cloud Trace spans for every `LlmAgent` and tool call.

### Standard ADK Project Layout

Keeping a consistent directory structure lets `adk web`, `adk run`, `pytest`, and `adk deploy` discover your root agent automatically:

```text
support_triage_agent/
  __init__.py          # Exports root_agent
  agent.py             # SequentialAgent / ParallelAgent / LoopAgent tree
  tools.py             # Typed Python tools + ToolContext state updates
  callbacks.py         # before_model_callback & before_tool_callback guards
  tests/
    test_pipeline.py   # Offline unit tests + LoopAgent escalation checks
    eval_set.json      # Golden trajectory fixtures for `adk eval`
```

### Structured Platform Matrix: Google ADK vs. Managed & Code-First Alternatives

| Dimension | Google ADK (on Agent Engine / Cloud Run) | AWS Bedrock Agents | LangGraph (Track 11) | Self-Hosted Loop + vLLM |
| :--- | :--- | :--- | :--- | :--- |
| **IAM & Auth** | GCP Service Accounts, ADC, Workload Identity | IAM roles + Resource policies | Bring-your-own (API keys / cloud IAM) | Custom gateway (JWT / mTLS) |
| **VPC & Private Network** | Private Service Connect + VPC Service Controls | AWS PrivateLink + Lambda in VPC | Runs in your VPC / LangGraph Cloud | 100% inside your private VPC / K8s |
| **Pricing & PTU** | Open-source SDK (free); pay for Gemini/LiteLLM + Cloud Run/Engine; supports Vertex PTU | Pay per token + KB + Lambda; supports Bedrock PTU | Open-source SDK; optional LangGraph Platform fee | 24/7 GPU instances + SRE FTE |
| **Guardrails** | `before_model_callback` / `before_tool_callback` + Gemini safety | Native Bedrock Guardrails + Return of Control | Custom graph nodes / middleware | Custom Python + classifier guardrails |
| **Orchestration Model** | Hierarchical tree (`LlmAgent` + `Sequential`/`Parallel`/`Loop`) | Managed single/multi-agent ReAct runtime | Explicit `StateGraph` (nodes + conditional edges) | Custom `while` loop / state machine |
| **Model Portability** | Gemini-native + LiteLLM (Claude, GPT, vLLM, Ollama) | Bedrock model catalog only | Model-agnostic via LangChain | Any open-weight model in vLLM |

### Comparison with the frameworks in tracks 11 and 12

| Dimension | Google ADK | LangGraph (Track 11) | CrewAI / AutoGen (Track 12) |
| :--- | :--- | :--- | :--- |
| **Core abstraction** | Hierarchical agent tree (`LlmAgent` + workflow agents) | Explicit state graph (nodes + conditional edges) | Role-playing crews / conversational actors |
| **State & memory** | `session.state` updated via `Event.state_delta` | Typed `StateGraph` reducer + checkpointers | Shared crew memory / message history |
| **Model portability** | Gemini-native + LiteLLM for 100+ models | Model-agnostic via LangChain chat models | Model-agnostic via LiteLLM / OpenAI SDK |
| **Managed cloud path** | Native `adk deploy agent_engine` / Cloud Run | LangGraph Platform / LangSmith | Self-hosted or vendor cloud |

### Constructed Engineering Scenario

> [!NOTE]
> **Hypothetical Failure Scenario: `ParallelAgent` Key Collision and Unbounded `LoopAgent` Spend**
>
> A support-engineering team builds an ADK triage pipeline with a `ParallelAgent` (`sentiment_agent` + `policy_agent`) followed by a `LoopAgent` (`drafter` + `critic`, `max_iterations=5`). During rollout on **50,000 tickets/month**, two bugs slip past manual testing:
> 1. Both parallel branches write to `output_key="context"`, causing `policy_agent` to silently overwrite `sentiment_agent`'s output whenever it finishes second.
> 2. The `critic` agent writes `score=0.92` into `state_delta` but forgets to set `escalate=True`.
>
> **The math & failure:**
> - Because `escalate=True` is never emitted, every single ticket runs all **5 iterations** instead of exiting at iteration 2.
> - Each iteration averages **3,200 input+output tokens** (`16,000` tokens/ticket vs. `6,400` tokens/ticket with early exit).
> - Across 50,000 tickets, wasted tokens total `50,000 × 9,600 = 480M` extra tokens/month—adding **~\$2,880/month** in unnecessary model spend and pushing p95 response latency from **2.6 s** to **7.4 s**.
>
> **Root cause:** Missing `output_key` collision validation in `ParallelAgent` and missing unit tests asserting early exit on `LoopAgent` escalation.
>
> **Fix:** Assign unique `output_key`s (`sentiment`, `policy`) with a `ParallelAgent` key-overlap guard, emit `Event(escalate=True)` when `score >= 0.85`, and add `pytest` assertions verifying `attempt == 2` and collision detection in CI.

### Worked example: Parallel gather + Critique-refine loop

In the code below, `triage_root` (`SequentialAgent`) first runs `sentiment_agent` (`output_key="sentiment"`) and `policy_agent` (`output_key="policy"`) inside a `ParallelAgent` that snapshots state and raises a `ValueError` if two branches ever collide on the same state key. Next, `refine_loop` (`LoopAgent`, `max_iterations=3`) runs `drafter` and `critic`. On iteration 1, `critic` scores the draft `0.55` (`escalate=False`). On iteration 2, `drafter` reads `policy` via `ToolContext` and incorporates `"30-day-refund"`, `critic` scores `0.92`, and `escalate=True` exits the loop early.

## Build it step by step

Run this pure-Python 3 implementation of ADK's core primitives (`Event`, `Session`, `ToolContext`, `Runner`, `LlmAgent`, `ParallelAgent` with collision detection, `SequentialAgent`, `LoopAgent`) and its unit tests.

```python
from dataclasses import dataclass, field
from typing import Callable


@dataclass
class Event:
    author: str
    content: str
    state_delta: dict = field(default_factory=dict)
    escalate: bool = False


@dataclass
class Session:
    session_id: str
    state: dict = field(default_factory=dict)
    events: list[Event] = field(default_factory=list)


class ToolContext:
    def __init__(self, state: dict):
        self._state = state
        self.pending_delta: dict = {}

    def get(self, key: str, default=None):
        if key in self.pending_delta:
            return self.pending_delta[key]
        return self._state.get(key, default)

    def set(self, key: str, value) -> None:
        self.pending_delta[key] = value


class BaseAgent:
    def __init__(self, name: str):
        self.name = name

    def run(self, state: dict) -> list[Event]:
        raise NotImplementedError


class LlmAgent(BaseAgent):
    def __init__(self, name: str, fn: Callable[[ToolContext], Event], output_key: str | None = None):
        super().__init__(name)
        self.fn = fn
        self.output_key = output_key

    def run(self, state: dict) -> list[Event]:
        ctx = ToolContext(state)
        ev = self.fn(ctx)
        merged_delta = {**ctx.pending_delta, **ev.state_delta}
        if self.output_key and self.output_key not in merged_delta:
            merged_delta[self.output_key] = ev.content
        ev.state_delta = merged_delta
        state.update(merged_delta)
        return [ev]


class ParallelAgent(BaseAgent):
    def __init__(self, name: str, sub_agents: list[BaseAgent]):
        super().__init__(name)
        self.sub_agents = sub_agents

    def run(self, state: dict) -> list[Event]:
        events: list[Event] = []
        written_keys: set[str] = set()
        for agent in self.sub_agents:
            # Snapshot state so sibling branches do not depend on execution order.
            branch_state = dict(state)
            produced = agent.run(branch_state)
            for ev in produced:
                overlap = written_keys & set(ev.state_delta.keys())
                if overlap:
                    raise ValueError(f"ParallelAgent key collision on {sorted(overlap)} from {agent.name}")
                written_keys.update(ev.state_delta.keys())
                state.update(ev.state_delta)
            events.extend(produced)
        return events


class SequentialAgent(BaseAgent):
    def __init__(self, name: str, sub_agents: list[BaseAgent]):
        super().__init__(name)
        self.sub_agents = sub_agents

    def run(self, state: dict) -> list[Event]:
        events: list[Event] = []
        for agent in self.sub_agents:
            events.extend(agent.run(state))
        return events


class LoopAgent(BaseAgent):
    def __init__(self, name: str, sub_agents: list[BaseAgent], max_iterations: int = 3):
        super().__init__(name)
        self.sub_agents = sub_agents
        self.max_iterations = max_iterations

    def run(self, state: dict) -> list[Event]:
        events: list[Event] = []
        for _ in range(self.max_iterations):
            for agent in self.sub_agents:
                produced = agent.run(state)
                events.extend(produced)
                if any(e.escalate for e in produced):
                    return events
        return events


class Runner:
    def __init__(self, root_agent: BaseAgent):
        self.root_agent = root_agent
        self.sessions: dict[str, Session] = {}

    def run_turn(self, session_id: str, user_input: str) -> Session:
        sess = self.sessions.setdefault(session_id, Session(session_id))
        sess.state["last_user_input"] = user_input
        produced = self.root_agent.run(sess.state)
        sess.events.extend(produced)
        return sess


def build_triage_pipeline() -> SequentialAgent:
    sentiment = LlmAgent(
        "sentiment_agent",
        lambda ctx: Event("sentiment_agent", "frustrated", {"sentiment": "high"}),
        output_key="sentiment",
    )
    policy = LlmAgent(
        "policy_agent",
        lambda ctx: Event("policy_agent", "30-day-refund", {"policy": "30-day-refund"}),
        output_key="policy",
    )
    parallel_gather = ParallelAgent("gather_context", [sentiment, policy])

    def draft_fn(ctx: ToolContext) -> Event:
        attempt = ctx.get("attempt", 0) + 1
        ctx.set("attempt", attempt)
        policy_name = ctx.get("policy", "")
        draft = f"We can refund this under our {policy_name} policy." if attempt >= 2 else "Sorry about that."
        return Event("drafter_agent", draft, {"draft": draft})

    def review_fn(ctx: ToolContext) -> Event:
        score = 0.92 if "30-day-refund" in ctx.get("draft", "") else 0.55
        return Event("critic_agent", f"score={score}", {"score": score}, escalate=(score >= 0.85))

    refine_loop = LoopAgent(
        "refine_loop",
        [LlmAgent("drafter", draft_fn), LlmAgent("critic", review_fn)],
        max_iterations=3,
    )
    return SequentialAgent("triage_root", [parallel_gather, refine_loop])


def run_tests() -> None:
    # 1. LoopAgent exits early on escalate=True (2 attempts instead of 3).
    runner = Runner(build_triage_pipeline())
    sess = runner.run_turn("s-early", "Item arrived broken")
    assert sess.state["attempt"] == 2 and sess.state["score"] == 0.92

    # 2. LoopAgent caps at max_iterations when escalate is never True.
    never_stop = LoopAgent("never", [LlmAgent("c", lambda ctx: Event("c", "low", {"n": ctx.get("n", 0) + 1}))], max_iterations=3)
    s_cap: dict = {}
    evs = never_stop.run(s_cap)
    assert len(evs) == 3 and s_cap["n"] == 3

    # 3. ParallelAgent catches output_key collisions across concurrent branches.
    bad_parallel = ParallelAgent("bad", [
        LlmAgent("a", lambda ctx: Event("a", "x"), output_key="shared"),
        LlmAgent("b", lambda ctx: Event("b", "y"), output_key="shared"),
    ])
    try:
        bad_parallel.run({})
        assert False, "Expected ValueError on ParallelAgent key collision"
    except ValueError as exc:
        assert "shared" in str(exc)

    # 4. Runner persists session.state across multiple turns.
    s_multi = Runner(LlmAgent("counter", lambda ctx: Event("counter", "ok", {"turns": ctx.get("turns", 0) + 1})))
    s_multi.run_turn("s-1", "hi")
    sess2 = s_multi.run_turn("s-1", "again")
    assert sess2.state["turns"] == 2 and len(sess2.events) == 2


def main() -> None:
    run_tests()
    runner = Runner(build_triage_pipeline())
    sess = runner.run_turn("ticket-42", "Item arrived broken")
    for ev in sess.events:
        print(f"[{ev.author:<15}] content={ev.content!r} delta={ev.state_delta} escalate={ev.escalate}")
    print("Final session.state:", sess.state)
    print("All assertions passed.")


if __name__ == "__main__":
    main()
```

Observed output:

```text
[sentiment_agent] content='frustrated' delta={'sentiment': 'high'} escalate=False
[policy_agent   ] content='30-day-refund' delta={'policy': '30-day-refund'} escalate=False
[drafter_agent  ] content='Sorry about that.' delta={'attempt': 1, 'draft': 'Sorry about that.'} escalate=False
[critic_agent   ] content='score=0.55' delta={'score': 0.55} escalate=False
[drafter_agent  ] content='We can refund this under our 30-day-refund policy.' delta={'attempt': 2, 'draft': 'We can refund this under our 30-day-refund policy.'} escalate=False
[critic_agent   ] content='score=0.92' delta={'score': 0.92} escalate=True
Final session.state: {'last_user_input': 'Item arrived broken', 'sentiment': 'high', 'policy': '30-day-refund', 'attempt': 2, 'draft': 'We can refund this under our 30-day-refund policy.', 'score': 0.92}
All assertions passed.
```

## Common mistakes and debugging

- **Forgetting `escalate=True` in a `LoopAgent`:** Without an escalation signal from a critic or stop tool, the `LoopAgent` always burns through `max_iterations`, wasting tokens and latency.
- **State key collisions in `ParallelAgent`:** Concurrent sub-agents writing to the same `session.state` key overwrite each other non-deterministically. Give each parallel branch a distinct `output_key` (e.g., `sentiment`, `policy`).
- **Thinking ADK only works with Gemini:** ADK integrates LiteLLM, allowing you to use Claude, GPT, or local vLLM/Ollama models with the same `LlmAgent` and `Runner` abstractions.
- **Mutating `session.state` directly inside tools instead of via `ToolContext`:** Bypassing `ToolContext` skips `Event.state_delta` tracking, which breaks session persistence and `adk web` event replay when deployed to Vertex AI Agent Engine.
- **Stuffing large raw payloads into unprefixed `session.state` keys:** Storing 50 KB API responses in persistent state bloats every subsequent turn's session load. Use `temp:` keys for single-turn scratchpads or store artifacts via `ArtifactService`.

## Interview practice

1. **Question:** How does ADK combine deterministic control with LLM flexibility?
   **Answer:** It wraps `LlmAgent` reasoning nodes inside deterministic workflow agents (`SequentialAgent`, `ParallelAgent`, `LoopAgent`) so control flow, fan-out, and loop bounds are enforced in code rather than left to prompt luck.
2. **Question:** Contrast ADK's `session.state` + `Event.state_delta` model with LangGraph's `StateGraph`.
   **Answer:** Both pass structured state between steps; ADK uses an event-sourced append-only `Event` stream on a `Session` managed by a `Runner`, whereas LangGraph defines an explicit typed state dictionary with reducer functions on graph edges.
3. **Question:** Why is `ParallelAgent` safer than asking a single `LlmAgent` to call three tools sequentially?
   **Answer:** `ParallelAgent` fans out independent sub-agents concurrently in one wall-clock round-trip, cutting latency by ~3×, and isolates each branch's context window so tool outputs from branch A do not distract branch B.
4. **Question:** Where do you enforce PII redaction or tool authorization in an ADK application?
   **Answer:** In `before_model_callback` (for PII scrubbing and prompt-injection checks) and `before_tool_callback` (for RBAC and parameter validation), so rules are enforced in Python code rather than relying on system-prompt compliance.
5. **Question:** What is the purpose of `temp:` vs `user:` prefixes in ADK `session.state`?
   **Answer:** `temp:` keys exist only for the current invocation and are discarded afterward, preventing scratchpad bloat; `user:` keys persist across sessions for the same user when using a persistent `SessionService`.
6. **Question:** When would you deploy an ADK agent to Cloud Run instead of Vertex AI Agent Engine?
   **Answer:** When you need custom container sidecars, fine-grained Kubernetes/Cloud Run VPC ingress controls, or want to run against self-hosted vLLM endpoints without using Vertex's managed agent runtime.
7. **Question:** How do you prevent a `LoopAgent` from running forever if the critic model never approves a draft?
   **Answer:** Always set a tight `max_iterations` bound on `LoopAgent` *and* pair it with a deterministic fallback step after the loop (e.g., escalating to a human queue if `score < 0.85`).

> [!cheatsheet]
> **Google ADK Cheat Sheet**
> - **Agents:** `LlmAgent` (reasoning + tools), `SequentialAgent`, `ParallelAgent`, `LoopAgent` (deterministic flow).
> - **Runtime:** `Runner` executes the tree, persists `Session`, and applies `Event.state_delta` via `ToolContext`.
> - **Loop exit:** `max_iterations` or `Event(escalate=True)`.
> - **Deploy:** `adk web` (local) → Cloud Run / Vertex AI Agent Engine (managed).

## Quiz

<details>
<summary>1. Which ADK agent type executes sub-agents concurrently to gather independent context?</summary>

**Answer:** `ParallelAgent`.
</details>

<details>
<summary>2. How does a sub-agent signal a `LoopAgent` to stop early before reaching `max_iterations`?</summary>

**Answer:** By emitting an `Event` with `escalate=True`.
</details>

<details>
<summary>3. What is the role of `Event.state_delta` in ADK?</summary>

**Answer:** It records incremental updates to `session.state` produced by an agent or tool turn so the `Runner` can persist and replay state changes cleanly.
</details>

<details>
<summary>4. True or False: Google ADK can only call Gemini models.</summary>

**Answer:** **False.** ADK supports non-Gemini models (including Claude, GPT, and local models) via LiteLLM integration.
</details>

<details>
<summary>5. Why should parallel branches inside a `ParallelAgent` use distinct `output_key` names?</summary>

**Answer:** Because they share `session.state`; writing to the same key concurrently causes race conditions and overwritten results.
</details>

<details>
<summary>6. What is the main operational benefit of ADK compared to a console-only managed agent service?</summary>

**Answer:** You author and test the agent tree in version-controlled code locally (`adk web`) and can deploy to either self-hosted containers (Cloud Run) or managed Vertex AI Agent Engine.
</details>

Test yourself with the full 16-question quiz: [Google's Agent Development Kit Quiz](/practice/quiz/genai-25-03-googles-agent-development-kit/).

## References

- [Google Agent Development Kit (ADK) Documentation](https://google.github.io/adk-docs/)
- [ADK Workflow Agents: Sequential, Parallel, Loop](https://google.github.io/adk-docs/agents/workflow-agents/)
- [Deploy ADK Agents to Vertex AI Agent Engine](https://google.github.io/adk-docs/deploy/agent-engine/)

## Summary

Google's Agent Development Kit (ADK) gives you a code-first, hierarchical agent model (`LlmAgent` + `SequentialAgent`, `ParallelAgent`, `LoopAgent`) backed by an `Event` stream, `ToolContext`, and `session.state`. You get local debugging, guardrail callbacks, and multi-model portability without giving up a one-command deployment path to Cloud Run or Vertex AI Agent Engine.

---

Previous: [Managed Agent Services](../02-managed-agent-services/README.md) · Next: [DSPy: Programming Prompts Instead of Writing Them](../04-dspy-programming-prompts-instead-of-writing-them/README.md) · Track overview: [Track: Managed AI Platforms](../README.md)
