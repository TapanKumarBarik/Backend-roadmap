# The Modern GenAI Stack: Production Architectural Patterns

> **Difficulty**: Intermediate-Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of GenAI System Design:**
> **Climb one step at a time, and only when the step below fails a test.** Anthropic's guide to building agents puts it this way: "we recommend finding the simplest solution possible, and only increasing complexity when needed", and notes that "Agentic systems often trade latency and cost for better task performance". Start with a single prompt, add retrieval when the model lacks the data, add tools when it must act, add a fixed workflow when the steps are known, and give a model control of its own loop last. Section 3 counts what each step costs.

---

## 1. Visual Mental Models: An Eight-Layer Map

The eight layers below are **this course's mental model, not an industry standard**: a way to ask "which layer is this problem in?". Each layer has more tools than the example named; the examples are ones whose documentation was read for this lesson (see *Further Reading & Sources*), and which tool you pick matters less than knowing the layer.

**Step 1: From the application down to the model**

```mermaid
flowchart TD
    L7["Layer 7: Observability, evals and guardrails<br/>(traces, scores, policy checks)"] -.-> L6["Layer 6: Orchestration<br/>(LangGraph)"]
    L6 --> L5["Layer 5: Tools and agents<br/>(MCP)"]
    L5 --> L4["Layer 4: Retrieval<br/>(vector or keyword search over your data)"]
    L4 --> L3["Layer 3: Prompts and output schemas"]
```

**Step 2: The model and how it is served**

```mermaid
flowchart TD
    L3Out["From Layer 3: the structured prompt"] --> L2["Layer 2: AI gateway<br/>(LiteLLM)"]
    L2 --> L1["Layer 1: Foundation models<br/>(hosted API or open weights)"]
    L1 --> L0["Layer 0: Inference runtime<br/>(vLLM)"]
```

| Layer | The question it answers | Example, and what its own documentation says |
| :--- | :--- | :--- |
| **0 Inference runtime** | How do the weights serve many requests? | vLLM: "a fast and easy-to-use library for LLM inference and serving", with PagedAttention, continuous batching and an OpenAI-compatible API server |
| **1 Foundation models** | Which model, hosted or self-served? | Provider pages list current models, prices and knowledge cutoffs; they change with every release, so this lesson names none |
| **2 AI gateway** | How does the application reach several providers? | LiteLLM: a library "to call 100+ LLMs", plus a proxy, a "self-hosted gateway for platform teams", with retry and fallback logic, load balancing and per-key, team and user spend tracking |
| **3 Prompts and schemas** | What exactly is sent and what shape comes back? | Lesson 09's schema and recomputation checks |
| **4 Retrieval** | Where do the facts come from? | Lesson 10: put the ground truth in the prompt |
| **5 Tools and agents** | How does the model reach other systems? | MCP: "an open-source standard for connecting AI applications to external systems" |
| **6 Orchestration** | Who controls the flow of steps? | LangGraph: "a low-level orchestration framework and runtime for long-running, stateful agents"; graphs "build sequences, branches, and loops", with a recursion limit |
| **7 Observability** | What happened inside one request? | OpenTelemetry: a trace is "the big picture of what happens when a request is made"; a span "represents a unit of work or operation" |

---

## 2. The Natural Order of Escalation

Anthropic's guide separates **workflows** ("systems where LLMs and tools are orchestrated through predefined code paths") from **agents** ("systems where LLMs dynamically direct their own processes and tool usage"). That gives a ladder, and each step hands more control to the model:

```mermaid
flowchart TD
    Q1{"Does one prompt pass your tests?"} -->|Yes| P1["Tier 1: a single prompt"]
    Q1 -->|No: data is missing| P2["Tier 2: add retrieval"]
    P2 --> Q3{"Must it act on other systems?"}
    Q3 -->|Yes| P3["Tier 3: add tools"]
    Q3 -->|No| Q4
    P3 --> Q4{"Are the steps known in advance?"}
    Q4 -->|Yes| P4["Tier 4: a workflow in code"]
    Q4 -->|No| P5["Tier 5: an agent loop, with limits"]
```

| Tier | What you add | What it adds to the bill | Control |
| :--- | :--- | :--- | :--- |
| **1. Single prompt** | nothing | 1 model call | code |
| **2. Retrieval** | a search step before the call | the search, plus a longer prompt | code |
| **3. Tools** | the model chooses calls to your functions | at least 2 model calls per tool round | shared |
| **4. Workflow** | several calls in an order you wrote | one call per step | code |
| **5. Agent loop** | the model decides how many steps | unbounded unless you cap it | model |

The table has no latency or cost *figures* because those depend on the model and your prompts. Anthropic's report on its own multi-agent research system gives the one sourced order of magnitude: "agents typically use about 4× more tokens than chat interactions, and multi-agent systems use about 15× more tokens than chats" (their data, June 2025), and says multi-agent systems need "tasks where the value of the task is high enough to pay for the increased performance". Section 3 shows with arithmetic what a loop without a cap does.

---

## 3. Worked Example: A Review Loop With No Cap

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show the mechanism. It names no real company, team or date. Every figure is an assumption stated in the program or arithmetic computed from it.

**Setup (assumptions).** A support page answers "what is your refund policy?" with a small team of model-driven roles: a drafter, a tone reviewer and a fact reviewer who pass the text round and round until all three agree. Nothing caps the number of rounds. Assume each call sends 2,000 tokens and gets 300 back, costs \$1 per million input tokens and \$4 per million output tokens (an assumed price list: use your provider's), takes 2 seconds, and that the calls run one after another.

```python
"""
escalation_cost.py
What each step up the ladder adds, counted in model calls, tokens, money and waiting time.
Every number in the ASSUMPTIONS block is an assumption of the example, not a measurement or a price list.
Standard library only.
"""
# ASSUMPTIONS
IN_TOKENS = 2_000            # prompt tokens per model call
OUT_TOKENS = 300             # generated tokens per model call
PRICE_IN = 1.00              # dollars per million input tokens
PRICE_OUT = 4.00             # dollars per million output tokens
SECONDS_PER_CALL = 2.0       # waiting time per model call (calls in a loop run one after another)
QUERIES_PER_DAY = 1_000

per_call = IN_TOKENS / 1e6 * PRICE_IN + OUT_TOKENS / 1e6 * PRICE_OUT
print(f"one model call: {IN_TOKENS} in + {OUT_TOKENS} out tokens = ${per_call:.4f}, {SECONDS_PER_CALL} s (assumed)\n")

print(f"{"design":<52} {'calls':>6} {'cost/query':>11} {'wait':>9} {'cost/day':>10}")


def row(name, calls):
    cost = calls * per_call
    print(f"{name:<52} {calls:>6} ${cost:>10.4f} {calls * SECONDS_PER_CALL:>7.1f} s ${cost * QUERIES_PER_DAY:>9,.2f}")


row("1. one prompt", 1)
row("2. retrieval, then one prompt (search not counted)", 1)
row("3. one tool round: call, tool, call", 2)
row("4. workflow of 3 fixed steps", 3)
for rounds in (3, 10, 85):
    row(f"5. 3 reviewing roles, {rounds} rounds" + (" (nothing stops it)" if rounds == 85 else " (capped)"), 3 * rounds)

print("\nthe same loop capped at 3 rounds, against 85 rounds: "
      f"{3 * 85 / (3 * 3):.1f} times the calls, the cost and the waiting time")
```

**Output:**

```text
one model call: 2000 in + 300 out tokens = $0.0032, 2.0 s (assumed)

design                                                calls  cost/query      wait   cost/day
1. one prompt                                             1 $    0.0032     2.0 s $     3.20
2. retrieval, then one prompt (search not counted)        1 $    0.0032     2.0 s $     3.20
3. one tool round: call, tool, call                       2 $    0.0064     4.0 s $     6.40
4. workflow of 3 fixed steps                              3 $    0.0096     6.0 s $     9.60
5. 3 reviewing roles, 3 rounds (capped)                   9 $    0.0288    18.0 s $    28.80
5. 3 reviewing roles, 10 rounds (capped)                 30 $    0.0960    60.0 s $    96.00
5. 3 reviewing roles, 85 rounds (nothing stops it)      255 $    0.8160   510.0 s $   816.00

the same loop capped at 3 rounds, against 85 rounds: 28.3 times the calls, the cost and the waiting time
```

One call costs $0.0032 ($0.002 for the input, $0.0012 for the output) and takes 2.0 seconds. A single prompt, or retrieval and a single prompt, is that. A loop of three roles that agrees after 3 rounds makes 9 calls: $0.0288 and 18 seconds. If the roles keep finding something to change, nothing stops the loop: at 85 rounds it makes 255 calls, $0.816 and 510 seconds (8.5 minutes) for one answer, which is 28.3 times the capped case in cost and in waiting time, and 1,000 such questions a day would cost $816 instead of $28.80. (The figures describe the assumptions, not any real system. The 85 is a number chosen to show scale.)

```mermaid
sequenceDiagram
    autonumber
    participant U as Customer
    participant S as Supervisor
    participant R as Role agents

    U->>S: refund policy?
    S->>R: draft, then tone review, then fact review
    R-->>S: a change is requested
    Note over S,R: Without a round cap, the loop repeats
    S-->>U: a late or failed reply
```

### What Went Wrong, and the Fix

- **The flaw:** a loop controlled by the model, with no bound set by code, on a question whose answer is a fixed paragraph in a policy document.
- **The fixes**, in the order the ladder suggests: answer from the policy with retrieval and one call (Tier 2); if a review step is wanted, make it a workflow of fixed steps (Tier 4); if a loop is really needed, cap it. LangGraph's documentation describes a recursion limit that "caps how many super-steps one run may execute" and raises `GraphRecursionError` when it is exceeded; whatever framework you use, write the cap in code.

---

## 4. Runnable Python Example

The program below uses only the standard library, so the Run button on it runs it in your browser. The output shown was produced by running it. It is the core of an AI gateway: one entry point, a time budget, a per-call timeout, retries with backoff, a fallback provider and an exact-match cache. The providers are fakes with scripted behaviour and time is a virtual clock, so there is no network and every run is identical.

### Python (`gateway_router.py`)

```python
"""
gateway_router.py
The core of an AI gateway: one entry point, a time budget, retries with backoff, a fallback provider, and a cache.
The providers are simulated (no network) and time is a virtual clock, so every run prints the same output.
Standard library only.
"""


class ProviderError(Exception):
    pass


class Provider:
    """A fake provider: `script` lists what each successive call does, as (seconds taken, error text or None)."""

    def __init__(self, name, script):
        self.name, self.script, self.calls = name, list(script), 0

    def call(self, prompt):
        seconds, error = self.script[min(self.calls, len(self.script) - 1)]
        self.calls += 1
        return seconds, error, f"[{self.name}] answer to: {prompt}"


class Gateway:
    def __init__(self, providers, budget_s=10.0, retries=1, backoff_s=0.5, per_call_timeout_s=3.0):
        self.providers, self.budget_s, self.retries = providers, budget_s, retries
        self.backoff_s, self.timeout_s = backoff_s, per_call_timeout_s
        self.cache = {}

    def ask(self, prompt):
        if prompt in self.cache:                                   # exact-match cache: no provider call at all
            return {"text": self.cache[prompt], "via": "cache", "elapsed_s": 0.0, "log": ["cache hit"]}
        clock, log = 0.0, []
        for provider in self.providers:
            for attempt in range(self.retries + 1):
                if clock >= self.budget_s:
                    raise TimeoutError(f"budget of {self.budget_s}s used up after {log}")
                seconds, error, text = provider.call(prompt)
                if seconds > self.timeout_s:                       # a slow answer counts as a failure and costs the timeout
                    clock += self.timeout_s
                    log.append(f"{provider.name}: timeout at {self.timeout_s}s")
                elif error:
                    clock += seconds
                    log.append(f"{provider.name}: {error}")
                else:
                    clock += seconds
                    self.cache[prompt] = text
                    log.append(f"{provider.name}: ok in {seconds}s")
                    return {"text": text, "via": provider.name, "elapsed_s": round(clock, 2), "log": log}
                clock += self.backoff_s * (2 ** attempt)           # wait before the next attempt: 0.5 s, then 1 s, ...
        raise RuntimeError(f"all providers failed: {log}")


def show(title, gateway, prompt):
    print(f"--- {title}")
    try:
        r = gateway.ask(prompt)
        print(f"    served by {r['via']} after {r['elapsed_s']}s; log: {r['log']}")
    except Exception as err:                                       # the gateway's job is to fail in a way the caller can handle
        print(f"    {type(err).__name__}: {err}")


if __name__ == "__main__":
    fine = Provider("A", [(0.8, None)])
    show("1. primary healthy", Gateway([fine, Provider("B", [(1.0, None)])]), "q1")

    slow_then_ok = Provider("A", [(5.0, None), (0.9, None)])
    show("2. primary too slow once, retried", Gateway([slow_then_ok, Provider("B", [(1.0, None)])]), "q2")

    down = Provider("A", [(0.2, "503 Service Unavailable")])
    show("3. primary down: falls back to B", Gateway([down, Provider("B", [(1.0, None)])]), "q3")

    def failing():
        return [Provider("A", [(0.2, "503 Service Unavailable")]), Provider("B", [(4.0, None)])]

    show("4a. both providers failing: an error with the whole story", Gateway(failing(), budget_s=60.0), "q4")
    show("4b. same, with a budget of 3 s (checked before each call)", Gateway(failing(), budget_s=3.0), "q4")

    cached = Gateway([Provider("A", [(0.8, None)])])
    show("5a. first call", cached, "same question")
    show("5b. identical call again", cached, "same question")
    print(f"    provider A was called {cached.providers[0].calls} time(s)")
```

**Output:**

```text
--- 1. primary healthy
    served by A after 0.8s; log: ['A: ok in 0.8s']
--- 2. primary too slow once, retried
    served by A after 4.4s; log: ['A: timeout at 3.0s', 'A: ok in 0.9s']
--- 3. primary down: falls back to B
    served by B after 2.9s; log: ['A: 503 Service Unavailable', 'A: 503 Service Unavailable', 'B: ok in 1.0s']
--- 4a. both providers failing: an error with the whole story
    RuntimeError: all providers failed: ['A: 503 Service Unavailable', 'A: 503 Service Unavailable', 'B: timeout at 3.0s', 'B: timeout at 3.0s']
--- 4b. same, with a budget of 3 s (checked before each call)
    TimeoutError: budget of 3.0s used up after ['A: 503 Service Unavailable', 'A: 503 Service Unavailable', 'B: timeout at 3.0s']
--- 5a. first call
    served by A after 0.8s; log: ['A: ok in 0.8s']
--- 5b. identical call again
    served by cache after 0.0s; log: ['cache hit']
    provider A was called 1 time(s)
```

Read the five cases against the code. Case 2: provider A is too slow once (timeout at 3.0 s, then a 0.5 s backoff) and succeeds on the retry, so the answer arrives at $3.0 + 0.5 + 0.9 = 4.4$ s. Case 3: A answers 503 twice (0.2 + 0.5, then 0.2 + 1.0), so B is called at 1.9 s and finishes at 2.9 s. Case 4a: both providers fail, and the error carries the whole log; case 4b: with a budget of 3 s the gateway refuses to start another call once the budget is spent. **The limit** is visible in the log: the budget is checked *before* each call, so a call that starts at 1.9 s with a 3 s timeout can end at 4.9 s, past the budget; to make the budget a hard limit, give each call only the time that is left. Case 5: the second identical question is served from the cache and provider A is called once. An exact-match cache only helps when the same text comes back; a cache keyed on meaning (a "semantic cache") trades that for the risk of serving an answer to a question that only looks the same, which needs its own test.

---

## 5. Practical Hands-On Verification Workflows

### Verification 1: Break the gateway on purpose

Change the scripts in Section 4: make A fail three times, give B a 2.5 s answer, set `retries` to 0, set the budget to 1.0. For each change, predict the log before you run it.

### Verification 2: Time a real call (needs a key; not run for this lesson)

`curl` can print the status and total time of one call. Use your provider's endpoint and model name:

```bash
curl -s -o /dev/null -w "HTTP %{http_code} | total %{time_total}s\n" \
  https://api.openai.com/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $OPENAI_API_KEY" \
  -d "{\"model\": \"$MODEL\", \"messages\": [{\"role\": \"user\", \"content\": \"Reply with OK\"}], \"max_tokens\": 5}"
```

Run it ten times and look at the spread, not the average: the timeout of a gateway has to be set above the usual spread and below what your user will wait.

### Verification 3: Read how your gateway tool handles fallbacks

LiteLLM's documentation describes "built-in retry / fallback logic across multiple deployments" in its Router. Read the page for the version you install, and compare its retry and timeout settings with the five you wrote by hand in Section 4.

---

## 6. Operational Validation Checkpoints

### Scenario 1: What an AI gateway is for
<details>
<summary><strong>Question:</strong> What is the purpose of an AI gateway (Layer 2) in a microservice architecture?</summary>

**Answer:**
It puts one interface between your services and the model providers. The LiteLLM documentation lists a single, unified interface to call 100+ LLMs (and a proxy that is an OpenAI-compatible endpoint your existing clients can point to), retry and fallback logic across deployments, load balancing, and cost tracking per key, team and user. Section 4 shows the shape of the core: a time budget, retries with backoff, a fallback and a cache. What a gateway cannot do is make the answers of two different models equivalent: a fallback model can answer differently, so test the fallback path with your own prompts before you rely on it.
</details>

### Scenario 2: Workflow versus agent
<details>
<summary><strong>Question:</strong> When should a multi-step system be a workflow in code instead of an agent loop?</summary>

**Answer:**
When you know the steps in advance. In Anthropic's wording a workflow is "orchestrated through predefined code paths", an agent is one where the model "dynamically" directs its own process. A workflow gives you a fixed number of calls and a place for each check; an agent loop gives you flexibility and an open-ended bill (Section 3). A graph framework can express either: LangGraph's documentation says graphs can have "sequences, branches, and loops" and describes a recursion limit that stops a run that goes on too long, so a graph framework is not limited to acyclic graphs. If a loop is needed, cap it in code and send a person the cases that hit the cap.
</details>

### Scenario 3: Tracing one request
<details>
<summary><strong>Question:</strong> Why does an AI pipeline need distributed tracing, and what does a trace hold?</summary>

**Answer:**
One user request can pass through retrieval, a model call, a tool call and a guardrail check, and when the answer is wrong you need to see which step produced what. OpenTelemetry's model: a *trace* is the path of one request, made of *spans*, each "a unit of work or operation"; a child span has a `parent_id` that matches its parent's `span_id`, and spans of one trace share a `trace_id`. For a GenAI pipeline, record at least the prompt version, the retrieved passages, the token counts and the latency of each span, and keep in mind that prompts and documents can contain personal data: decide what you store.
</details>

---

## Further Reading & Sources

- [Building effective agents (Anthropic, 19 December 2024)](https://www.anthropic.com/research/building-effective-agents) - the simplest-solution rule, workflows versus agents.
- [How we built our multi-agent research system (Anthropic, 13 June 2025)](https://www.anthropic.com/research/multi-agent-research-system) - the token multipliers quoted in Section 2.
- [LangGraph overview](https://docs.langchain.com/oss/python/langgraph/overview) and [Graph API](https://docs.langchain.com/oss/python/langgraph/graph-api) - stateful orchestration, loops, the recursion limit.
- [LiteLLM documentation](https://docs.litellm.ai/docs/) - the SDK, the proxy, fallbacks, load balancing, spend tracking.
- [Model Context Protocol: introduction](https://modelcontextprotocol.io/docs/getting-started/intro) - what MCP is.
- [vLLM documentation](https://docs.vllm.ai/en/latest/) - serving, PagedAttention, continuous batching.
- [OpenTelemetry: traces](https://opentelemetry.io/docs/concepts/signals/traces/) - traces, spans, trace and parent IDs.

---

## Next

Continue to **[12-what-ai-engineer-actually-means](../12-what-ai-engineer-actually-means/README.md)** to see how the work around this stack splits between an AI engineer, a machine-learning engineer and a backend engineer.
