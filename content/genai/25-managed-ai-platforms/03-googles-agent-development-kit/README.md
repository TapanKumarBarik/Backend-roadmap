# Google's Agent Development Kit

**Track 25: Managed AI Platforms · Lesson 4 of 7** · **Estimated Time:** ~25 min reading · 30 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> **In 60 seconds:** Google's Agent Development Kit (ADK) is an open-source, code-first Python/TypeScript/Go/Java framework for building and deploying agents. It models agents as composable `BaseAgent` trees (`LlmAgent`, `SequentialAgent`, `ParallelAgent`, `LoopAgent`) communicating through an append-only `Event` stream and shared `session.state`, and deploys seamlessly to Cloud Run or Vertex AI Agent Engine.

> [!key]
> **Key takeaway:** ADK separates *deterministic workflow orchestration* (`SequentialAgent`, `ParallelAgent`, `LoopAgent`) from *LLM reasoning* (`LlmAgent`), giving you the testability of Python code locally and one-command deployment to managed cloud runtimes.

<!-- play: genai-agent-cost -->

## Why this matters

In Lesson 02 we saw the limits of opaque managed agent services: hidden prompts and rigid loops. Yet writing every multi-agent orchestrator, session store, streaming UI, and deployment wrapper from scratch is slow. Google's **Agent Development Kit (ADK)** bridges that gap: your agent logic lives in version-controlled Python code (not a cloud console form), runs locally with a built-in dev UI and CLI, and deploys to Vertex AI Agent Engine or Cloud Run without rewriting the runtime.

## How it works

### The building blocks of an agent

ADK models every agent system as a tree of `BaseAgent` nodes orchestrated by a `Runner`:

- **`LlmAgent`:** Wraps a model (Gemini by default, or any model via LiteLLM—including Claude, GPT, and local Ollama), instructions, and Python function tools.
- **Workflow Agents (`SequentialAgent`, `ParallelAgent`, `LoopAgent`):** Deterministic, non-LLM orchestrators that control execution order:
  - `SequentialAgent`: runs sub-agents one after another.
  - `ParallelAgent`: fans out sub-agents concurrently to gather independent context.
  - `LoopAgent`: repeats sub-agents until `max_iterations` or a sub-agent emits `Event(escalate=True)`.
- **`Runner`, `Session`, and `Event`:** The `Runner` executes the root agent, applies each `Event.state_delta` to `session.state`, and streams events back to the caller. Tools read and mutate `session.state` via `ToolContext`.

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

### Running and deploying an agent

ADK supports three progression stages with zero code changes to the agent tree:
1. **Local CLI & Dev Web UI:** `adk run` and `adk web` inspect every `Event`, `state_delta`, and tool call in real time.
2. **Containerized Self-Hosting:** `adk api_server` or a FastAPI wrapper deployed to Cloud Run or Kubernetes.
3. **Managed Runtime:** `adk deploy agent_engine` packages the agent into Vertex AI Agent Engine for managed sessions, scaling, and Cloud Trace observability.

### Comparison with the frameworks in tracks 11 and 12

| Dimension | Google ADK | LangGraph (Track 11) | CrewAI / AutoGen (Track 12) |
| :--- | :--- | :--- | :--- |
| **Core abstraction** | Hierarchical agent tree (`LlmAgent` + workflow agents) | Explicit state graph (nodes + conditional edges) | Role-playing crews / conversational actors |
| **State & memory** | `session.state` updated via `Event.state_delta` | Typed `StateGraph` reducer + checkpointers | Shared crew memory / message history |
| **Model portability** | Gemini-native + LiteLLM for 100+ models | Model-agnostic via LangChain chat models | Model-agnostic via LiteLLM / OpenAI SDK |
| **Managed cloud path** | Native `adk deploy agent_engine` / Cloud Run | LangGraph Platform / LangSmith | Self-hosted or vendor cloud |

### Worked example: Parallel gather + Critique-refine loop

In the code below, `triage_root` (`SequentialAgent`) first runs `sentiment_agent` and `policy_agent` in a `ParallelAgent`, writing `sentiment='high'` and `policy='30-day-refund'` into `session.state`. Next, `refine_loop` (`LoopAgent`) runs `drafter` and `critic`. On iteration 1, `critic` scores the draft `0.55` (`escalate=False`). On iteration 2, `drafter` incorporates the policy, `critic` scores `0.92`, and `escalate=True` exits the loop early.

## Build it step by step

Run this pure-Python 3 implementation of ADK's core primitives (`Event`, `LlmAgent`, `ParallelAgent`, `SequentialAgent`, `LoopAgent`) to trace the exact state deltas and loop escalation.

```python
from dataclasses import dataclass, field
from typing import Callable


@dataclass
class Event:
    author: str
    content: str
    state_delta: dict = field(default_factory=dict)
    escalate: bool = False


class BaseAgent:
    def __init__(self, name: str):
        self.name = name

    def run(self, state: dict) -> list[Event]:
        raise NotImplementedError


class LlmAgent(BaseAgent):
    def __init__(self, name: str, fn: Callable[[dict], Event]):
        super().__init__(name)
        self.fn = fn

    def run(self, state: dict) -> list[Event]:
        ev = self.fn(state)
        state.update(ev.state_delta)
        return [ev]


class ParallelAgent(BaseAgent):
    def __init__(self, name: str, sub_agents: list[BaseAgent]):
        super().__init__(name)
        self.sub_agents = sub_agents

    def run(self, state: dict) -> list[Event]:
        events = []
        for agent in self.sub_agents:
            events.extend(agent.run(state))
        return events


class SequentialAgent(BaseAgent):
    def __init__(self, name: str, sub_agents: list[BaseAgent]):
        super().__init__(name)
        self.sub_agents = sub_agents

    def run(self, state: dict) -> list[Event]:
        events = []
        for agent in self.sub_agents:
            events.extend(agent.run(state))
        return events


class LoopAgent(BaseAgent):
    def __init__(self, name: str, sub_agents: list[BaseAgent], max_iterations: int = 3):
        super().__init__(name)
        self.sub_agents = sub_agents
        self.max_iterations = max_iterations

    def run(self, state: dict) -> list[Event]:
        events = []
        for _ in range(self.max_iterations):
            for agent in self.sub_agents:
                produced = agent.run(state)
                events.extend(produced)
                if any(e.escalate for e in produced):
                    return events
        return events


def main() -> None:
    sentiment = LlmAgent("sentiment_agent", lambda s: Event("sentiment_agent", "frustrated", {"sentiment": "high"}))
    policy = LlmAgent("policy_agent", lambda s: Event("policy_agent", "30d return", {"policy": "30-day-refund"}))
    parallel_gather = ParallelAgent("gather_context", [sentiment, policy])

    def draft_fn(s: dict) -> Event:
        attempt = s.get("attempt", 0) + 1
        draft = "We can refund this under our 30-day policy." if attempt >= 2 else "Sorry about that."
        return Event("drafter_agent", draft, {"attempt": attempt, "draft": draft})

    def review_fn(s: dict) -> Event:
        score = 0.92 if "30-day" in s.get("draft", "") else 0.55
        return Event("critic_agent", f"score={score}", {"score": score}, escalate=(score >= 0.85))

    refine_loop = LoopAgent("refine_loop", [LlmAgent("drafter", draft_fn), LlmAgent("critic", review_fn)], 3)
    pipeline = SequentialAgent("triage_root", [parallel_gather, refine_loop])

    session_state = {"ticket": "Item arrived broken"}
    for ev in pipeline.run(session_state):
        print(f"[{ev.author:<15}] content={ev.content!r} delta={ev.state_delta} escalate={ev.escalate}")
    print("Final session.state:", session_state)


if __name__ == "__main__":
    main()
```

Observed output:

```text
[sentiment_agent] content='frustrated' delta={'sentiment': 'high'} escalate=False
[policy_agent   ] content='30d return' delta={'policy': '30-day-refund'} escalate=False
[drafter_agent  ] content='Sorry about that.' delta={'attempt': 1, 'draft': 'Sorry about that.'} escalate=False
[critic_agent   ] content='score=0.55' delta={'score': 0.55} escalate=False
[drafter_agent  ] content='We can refund this under our 30-day policy.' delta={'attempt': 2, 'draft': 'We can refund this under our 30-day policy.'} escalate=False
[critic_agent   ] content='score=0.92' delta={'score': 0.92} escalate=True
Final session.state: {'ticket': 'Item arrived broken', 'sentiment': 'high', 'policy': '30-day-refund', 'attempt': 2, 'draft': 'We can refund this under our 30-day policy.', 'score': 0.92}
```

## Common mistakes and debugging

- **Forgetting `escalate=True` in a `LoopAgent`:** Without an escalation signal from a critic or stop tool, the `LoopAgent` always burns through `max_iterations`, wasting tokens and latency.
- **State key collisions in `ParallelAgent`:** Concurrent sub-agents writing to the same `session.state` key overwrite each other non-deterministically. Give each parallel branch a distinct `output_key`.
- **Thinking ADK only works with Gemini:** ADK integrates LiteLLM, allowing you to use Claude, GPT, or local Ollama models with the same `LlmAgent` and `Runner` abstractions.

## Interview practice

1. **Question:** How does ADK combine deterministic control with LLM flexibility?
   **Answer:** It wraps `LlmAgent` reasoning nodes inside deterministic workflow agents (`SequentialAgent`, `ParallelAgent`, `LoopAgent`) so control flow, fan-out, and loop bounds are enforced in code rather than left to prompt luck.
2. **Question:** Contrast ADK's `session.state` + `Event.state_delta` model with LangGraph's `StateGraph`.
   **Answer:** Both pass structured state between steps; ADK uses an event-sourced append-only `Event` stream on a `Session` managed by a `Runner`, whereas LangGraph defines an explicit typed state dictionary with reducer functions on graph edges.

> [!cheatsheet]
> **Google ADK Cheat Sheet**
> - **Agents:** `LlmAgent` (reasoning + tools), `SequentialAgent`, `ParallelAgent`, `LoopAgent` (deterministic flow).
> - **Runtime:** `Runner` executes the tree, persists `Session`, and applies `Event.state_delta`.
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

Google's Agent Development Kit (ADK) gives you a code-first, hierarchical agent model (`LlmAgent` + `SequentialAgent`, `ParallelAgent`, `LoopAgent`) backed by an `Event` stream and `session.state`. You get local debugging and multi-model portability without giving up a one-command deployment path to Vertex AI Agent Engine.

---

Previous: [Managed Agent Services](../02-managed-agent-services/README.md) · Next: [DSPy: Programming Prompts Instead of Writing Them](../04-dspy-programming-prompts-instead-of-writing-them/README.md) · Track overview: [Track: Managed AI Platforms](../README.md)
