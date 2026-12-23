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

## Going deeper: where the time and money go, what retries do to load, and what a trace shows

Section 1 names the layers and Section 4 runs a gateway. Three questions about them are answered with arithmetic here, each with its limit. The lab reproduces every number. **Every figure below is an assumption of a sketch, not a measurement of any system or a price list;** put your own numbers into the programs.

**Which layer takes the time and the money.** Take one question answered with 4 retrieved passages of 250 tokens, a 400-token system prompt and a 50-token question: the prompt is $400 + 50 + 4 \times 250 = 1{,}450$ tokens. With 250 tokens out, \$1 per million in and \$4 per million out, the model call costs $1450/10^6 \times 1 + 250/10^6 \times 4 = \$0.00245$. Time: 0.5 s to the first token plus $250 \times 0.020 = 5.0$ s of generation, 5.5 s in all. Retrieval (0.080 s), the gateway (0.002 s), prompt assembly (0.001 s) and a small guardrail check (0.120 s) add 0.203 s, so the request takes 5.703 s and the model call is 96.4% of it. *The harder case:* double the passages to 8 and the prompt grows to 2,450 tokens, the cost to \$0.00345 (41% more) and the waiting time, in this sketch, does not change at all. *The limit:* that last result is an artifact of the sketch, which makes generation time depend only on the output length. A real model also spends time reading a longer prompt, so measure the effect of a longer prompt on your own system before believing either number.

**What retries do to the load.** If each call fails with probability $p$ and up to $R$ retries are allowed, call number $i + 1$ happens only if the first $i$ all failed, so the expected number of calls is $1 + p + p^2 + \dots + p^R$. At $p = 0.01$ that is about 1.01 whatever $R$ is; at $p = 0.10$ with $R = 2$ it is 1.110; at $p = 0.50$ with $R = 3$ it is 1.875. *The harder case:* when the provider is down, $p = 1$, and every request sends $R + 1$ calls: 4 at $R = 3$. A retry policy that is harmless in normal operation quadruples the traffic to a service that is already failing, which is why gateways add backoff, a budget and a circuit breaker. *The limit:* this assumes failures are independent from call to call; an outage is not, which is the case $p = 1$.

**What the longest wait can be.** With a 3 s timeout and a 0.5 s backoff that doubles after each failure, one provider with no retry waits at most $3.0 + 0.5 = 3.5$ s, one retry takes it to $3.5 + 4.0 = 7.5$ s, and two providers with one retry each to 15.0 s (the code of Section 4 also counts the backoff after the last failure). A user who will wait about 10 s cannot be served by the last design in its worst case unless the budget stops it earlier, and Section 4 showed that a budget checked only before each call can still be overrun by the length of one timeout. *The limit:* the worst case is the sum of the timeouts, which is a bound and not a typical value; typical waits come from your own latency histogram.

**What a trace shows.** One request becomes a tree of spans that share a trace id; each child names its parent. That structure answers "where did the time go" without guessing: in the lab's trace the request spans 5.703 s, its slowest child is the model call with 96.4%, and the model call's own time splits into 0.500 s to the first token and 5.000 s of decoding. *The limit:* a trace tells you where time went, not why: it cannot say whether the 5.0 s was a slow model, a long answer or a busy server, and prompts and retrieved documents recorded in spans can contain personal data, so decide what you store.

---

<!-- play: genai-stack-load -->

## Hands-on lab: a layer-by-layer cost sketch, retries, and one request as a trace

**Goal.** By the end you will have built a cost and latency table for one request across the layers, seen what retries and fallbacks do to expected load and worst-case waiting, priced a cache, and built a small trace and read the time off it.

**Setup.** All steps are standard-library Python (Run button). Every number is an assumption written at the top of each program; the point is the method.

### Step 1: A cost and latency table for one request

```python
# ASSUMPTIONS (every number is an assumption of this sketch: replace them with your own measurements)
K_PASSAGES = 4                 # retrieved passages per question
TOKENS_PER_PASSAGE = 250
SYSTEM_TOKENS, QUESTION_TOKENS, OUT_TOKENS = 400, 50, 250
PRICE_IN, PRICE_OUT = 1.00, 4.00        # dollars per million tokens
TTFT_S, SECONDS_PER_OUT_TOKEN = 0.5, 0.020   # time to first token, then 20 ms per generated token

in_tokens = SYSTEM_TOKENS + QUESTION_TOKENS + K_PASSAGES * TOKENS_PER_PASSAGE
layers = [
    # (layer, what happens, seconds, dollars)
    ("2 gateway", "cache lookup, routing", 0.002, 0.0),
    ("4 retrieval", "embed the question, search", 0.030 + 0.050, 0.0),
    ("3 prompt", "assemble the prompt", 0.001, 0.0),
    ("1 model", f"{in_tokens} tokens in, {OUT_TOKENS} out", TTFT_S + OUT_TOKENS * SECONDS_PER_OUT_TOKEN,
     in_tokens / 1e6 * PRICE_IN + OUT_TOKENS / 1e6 * PRICE_OUT),
    ("7 guardrail", "a small checker on the answer", 0.120, 0.0),
]
total_s = sum(s for _, _, s, _ in layers)
total_usd = sum(d for _, _, _, d in layers)
print(f"{K_PASSAGES} passages of {TOKENS_PER_PASSAGE} tokens: prompt = {in_tokens} tokens\n")
print(f"{'layer':<13} {'what':<32} {'seconds':>8} {'share':>6} {'dollars':>9}")
for name, what, s, d in layers:
    print(f"{name:<13} {what:<32} {s:>8.3f} {s / total_s:>6.1%} {d:>9.5f}")
print(f"{'total':<13} {'':<32} {total_s:>8.3f} {'':>6} {total_usd:>9.5f}")
print(f"\nthe model call is {layers[3][2] / total_s:.1%} of the waiting time and {layers[3][3] / total_usd:.1%} of the money in this sketch")
```

**Output:**

```text
4 passages of 250 tokens: prompt = 1450 tokens

layer         what                              seconds  share   dollars
2 gateway     cache lookup, routing               0.002   0.0%   0.00000
4 retrieval   embed the question, search          0.080   1.4%   0.00000
3 prompt      assemble the prompt                 0.001   0.0%   0.00000
1 model       1450 tokens in, 250 out             5.500  96.4%   0.00245
7 guardrail   a small checker on the answer       0.120   2.1%   0.00000
total                                             5.703          0.00245

the model call is 96.4% of the waiting time and 100.0% of the money in this sketch
```

Read it column by column. The model row holds 96.4% of the time and all of the money; the gateway, retrieval, prompt and guardrail rows are cheap in this sketch. That is an assumption here, and the kind of thing a trace of your own system confirms or refutes. The prompt is $400 + 50 + 1000 = 1450$ tokens, and the cost is $0.001450 + 0.001000 = \$0.00245$.

### Change one thing and predict

Change `K_PASSAGES = 4` to `K_PASSAGES = 8`. **Before you run it**, predict the new prompt size, the new cost, and whether the time changes.

<details>
<summary>Answer</summary>

```text
8 passages of 250 tokens: prompt = 2450 tokens

layer         what                              seconds  share   dollars
2 gateway     cache lookup, routing               0.002   0.0%   0.00000
4 retrieval   embed the question, search          0.080   1.4%   0.00000
3 prompt      assemble the prompt                 0.001   0.0%   0.00000
1 model       2450 tokens in, 250 out             5.500  96.4%   0.00345
7 guardrail   a small checker on the answer       0.120   2.1%   0.00000
total                                             5.703          0.00345

the model call is 96.4% of the waiting time and 100.0% of the money in this sketch
```

The prompt becomes $400 + 50 + 2000 = 2450$ tokens and the cost \$0.00345, which is 41% more. The time does not change: the sketch does not model the time spent reading the prompt, so it cannot tell you the real effect. If you only watched the cost you would call the extra passages cheap; if you only watched this time you would call them free. A real measurement would show whether they help the answer and what they do to the latency.
</details>

### Step 2: Retries, worst-case waits and a cache

```python
TIMEOUT_S, BACKOFF_S = 3.0, 0.5

print("expected model calls per request when each call fails with probability p and up to R retries are allowed")
print(f"{'p':>6} " + " ".join(f"{'R=' + str(r):>7}" for r in (0, 1, 2, 3)))
for p in (0.01, 0.10, 0.50, 1.00):
    cells = []
    for retries in (0, 1, 2, 3):
        expected = sum(p ** i for i in range(retries + 1))      # call i+1 happens only if the first i all failed
        cells.append(f"{expected:>7.3f}")
    print(f"{p:>6.2f} " + " ".join(cells))
print("at p = 1.00 (the provider is down) every request sends R + 1 calls: retries multiply the load on a struggling service")


def worst_case(providers, retries):
    """Longest wait when every call runs to its timeout, with doubling backoff after each failed attempt."""
    total = 0.0
    for _ in range(providers):
        for attempt in range(retries + 1):
            total += TIMEOUT_S + BACKOFF_S * 2 ** attempt
    return total


print(f"\nworst-case wait with a {TIMEOUT_S} s timeout and {BACKOFF_S} s backoff that doubles")
print(f"{'providers':>9} {'retries':>8} {'worst case':>11}")
for providers, retries in ((1, 0), (1, 1), (2, 1), (2, 2), (3, 2)):
    print(f"{providers:>9} {retries:>8} {worst_case(providers, retries):>9.1f} s")

print("\ncache: expected cost per request = (1 - hit rate) x cost of a call; the call costs $0.0032 (the Section 3 assumption)")
for hit in (0.0, 0.1, 0.3, 0.5):
    print(f"  hit rate {hit:>4.0%}: ${(1 - hit) * 0.0032:.5f} per request, ${(1 - hit) * 0.0032 * 1000:.2f} per 1,000")
```

**Output:**

```text
expected model calls per request when each call fails with probability p and up to R retries are allowed
     p     R=0     R=1     R=2     R=3
  0.01   1.000   1.010   1.010   1.010
  0.10   1.000   1.100   1.110   1.111
  0.50   1.000   1.500   1.750   1.875
  1.00   1.000   2.000   3.000   4.000
at p = 1.00 (the provider is down) every request sends R + 1 calls: retries multiply the load on a struggling service

worst-case wait with a 3.0 s timeout and 0.5 s backoff that doubles
providers  retries  worst case
        1        0       3.5 s
        1        1       7.5 s
        2        1      15.0 s
        2        2      25.0 s
        3        2      37.5 s

cache: expected cost per request = (1 - hit rate) x cost of a call; the call costs $0.0032 (the Section 3 assumption)
  hit rate   0%: $0.00320 per request, $3.20 per 1,000
  hit rate  10%: $0.00288 per request, $2.88 per 1,000
  hit rate  30%: $0.00224 per request, $2.24 per 1,000
  hit rate  50%: $0.00160 per request, $1.60 per 1,000
```

Read the first table: with $p = 0.10$ and 2 retries the expected calls are 1.110, and with the provider down ($p = 1.00$) a policy of 3 retries sends 4 calls per request. The second table shows that the worst case grows by adding providers and retries: 3.5 s, 7.5 s, 15.0 s, 25.0 s, 37.5 s. The third prices the cache with the \$0.0032 call of Section 3: a hit rate of 30% takes the cost per 1,000 requests from \$3.20 to \$2.24.

### Step 3: One request as a trace

```python
import itertools

ids = itertools.count(1)


def span(trace_id, parent, name, start, duration):
    return {"trace_id": trace_id, "span_id": f"s{next(ids)}", "parent_id": parent, "name": name, "start": start, "duration": duration}


# One request, as spans. The durations are the assumptions of Step 1 (seconds); the structure is what matters.
T = "trace-1"
root = span(T, None, "POST /ask", 0.000, 5.703)
spans = [root]
clock = 0.0
for name, duration in (("gateway.route", 0.002), ("retrieval", 0.080), ("prompt.assemble", 0.001), ("llm.call", 5.500), ("guardrail.check", 0.120)):
    spans.append(span(T, root["span_id"], name, clock, duration))
    clock += duration
llm = spans[4]
spans.append(span(T, llm["span_id"], "llm.first_token", llm["start"], 0.500))
spans.append(span(T, llm["span_id"], "llm.decode", llm["start"] + 0.500, 5.000))

by_id = {s["span_id"]: s for s in spans}
assert all(s["parent_id"] is None or s["parent_id"] in by_id for s in spans), "every parent_id must name a span of the same trace"
assert len({s["trace_id"] for s in spans}) == 1
print(f"{len(spans)} spans, one trace id, one root (the only span without a parent_id)\n")


def show(parent_id, depth):
    for s in spans:
        if s["parent_id"] == parent_id:
            children = sum(c["duration"] for c in spans if c["parent_id"] == s["span_id"])
            print(f"{'  ' * depth}{s['name']:<{22 - 2 * depth}} {s['duration']:>6.3f} s   (time not in a child: {s['duration'] - children:>6.3f} s)")
            show(s["span_id"], depth + 1)


show(None, 0)
slowest = max((s for s in spans if s["parent_id"] == root["span_id"]), key=lambda s: s["duration"])
print(f"\nslowest direct child of the request: {slowest['name']} ({slowest['duration'] / root['duration']:.1%} of the request)")
```

**Output:**

```text
8 spans, one trace id, one root (the only span without a parent_id)

POST /ask               5.703 s   (time not in a child:  0.000 s)
  gateway.route         0.002 s   (time not in a child:  0.002 s)
  retrieval             0.080 s   (time not in a child:  0.080 s)
  prompt.assemble       0.001 s   (time not in a child:  0.001 s)
  llm.call              5.500 s   (time not in a child:  0.000 s)
    llm.first_token     0.500 s   (time not in a child:  0.500 s)
    llm.decode          5.000 s   (time not in a child:  5.000 s)
  guardrail.check       0.120 s   (time not in a child:  0.120 s)

slowest direct child of the request: llm.call (96.4% of the request)
```

The program checks the two rules of a trace (one trace id, and every `parent_id` names a span of the same trace) and then prints the tree with each span's own time, the part not covered by a child. The root has no time of its own; the model call has none either, since it is fully split into first token and decoding. The slowest direct child is the model call with 96.4% of the request.

### Stretch

(1) Add a fallback provider to Step 2's worst-case table with a different timeout and find the design that fits a 10 s budget. (2) Add a cache hit to Step 3's trace (a request with no `llm.call`) and compare the two traces. No solution is given.

### What you should have noticed

Cost and waiting time are not spread evenly across the layers, and where they land depends on numbers you have to measure. Resilience features (retries, fallbacks) add their own load and their own worst cases. A trace is a data structure with two simple rules, and reading it is subtraction. Each of these is arithmetic you can run, so run it with your numbers.

---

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

## Key takeaways

- **What is the rule for climbing the stack?** One step at a time and only when the step below fails a test; Anthropic's guide: "find the simplest solution possible, and only increase complexity when needed".
- **What does a review loop with no cap cost?** In the lab's assumptions one call was 0.0032 dollars and 2.0 s; a 3-role loop capped at 3 rounds made 9 calls (0.0288 dollars, 18 s) and an uncapped 85-round loop made 255 (0.816 dollars, 510 s), 28.3 times as much.
- **Where does the time and money of one request go?** In the sketch the model call was 96.4% of the 5.703 s and all of the 0.00245 dollars; going from 4 to 8 passages raised the prompt from 1,450 to 2,450 tokens and the cost by 41%.
- **What do retries do when a provider is down?** Every request sends R plus 1 calls: with 3 retries and p equal to 1, four times the traffic; at p equal to 0.10 with 2 retries the expected calls are only 1.110.
- **Is a gateway budget a hard limit?** Not when it is checked only before each call: a call that starts at 1.9 s with a 3 s timeout can end at 4.9 s, so give each call only the time that is left.
- **What does a trace hold?** Spans that share a trace id, each naming its parent; the root has none, and the time not covered by a child is the span's own time.

## Glossary: terms in one line

- **AI gateway**: one entry point between your services and model providers, doing routing, retries, fallback, caching and spend tracking.
- **workflow versus agent**: in Anthropic's words, LLMs and tools orchestrated through predefined code paths, versus the model directing its own process.
- **recursion limit**: a cap on how many steps one graph run may take, stopping a loop that does not end.
- **exponential backoff**: waiting longer after each failed attempt, for example 0.5 s then 1 s then 2 s.
- **span and trace**: a unit of work with a start and a duration, and the tree of spans that make up one request.
- **exact-match cache**: a stored answer returned only when the identical input comes again.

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
