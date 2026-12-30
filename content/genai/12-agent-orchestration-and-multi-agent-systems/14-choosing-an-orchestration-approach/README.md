# Choosing an Orchestration Approach

> **Prerequisites:** [When One Agent Isn't Enough](../00-when-one-agent-isnt-enough/README.md), [Multi-Agent With LangGraph](../10-multi-agent-with-langgraph/README.md), [CrewAI](../11-crewai/README.md), [AutoGen and Semantic Kernel](../12-autogen-and-semantic-kernel/README.md), and [The OpenAI Agents SDK](../13-the-openai-agents-sdk/README.md).
> **Difficulty**: Advanced | **Estimated Time**: 90m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Choosing an Orchestration Approach:**
> **Pick the simplest shape that the task's structure allows, and count what the next shape up would cost before you take it.** The shape is decided by three questions: are the steps known in advance, are the parts independent of each other, and must the parts agree on decisions. A framework is a second, later decision, and every framework has a stop guard whose default you must read: the frameworks of this track have four different defaults, from none at all to 10,007 steps.

---

After this lesson you can describe seven orchestration shapes (a single agent, a pipeline, fan-out and aggregate, orchestrator and workers, a supervisor, a group chat with a selector, and a swarm of handoffs) by what each one **costs** in model calls, in the number of calls that must happen one after another, and in prompt tokens, and you can reproduce those counts with a program that needs no model and no key. You can see the two growth shapes that matter: designs in which every call re-reads a shared history grow **faster than linearly** (the prompt tokens of a group chat with a selector grew 3.79 times when the number of subtasks doubled from 16 to 32), and designs in which workers see only their own piece grow **linearly** (1.97 times for fan-out and aggregate). You can turn the counts into the one argument that is hard to argue with: with an assumed per-call success rate, a design with 17 calls (a supervisor over 8 subtasks) needs a per-call rate of at least 0.9938 to finish 90 percent of the time, and a design with 8 calls needs 0.9869. You can write a **checklist as code**, test it on eight constructed workloads, and find its first hole yourself. And you can read the **current status and default stop guards** of the frameworks of the earlier lessons from the installed packages and from PyPI, on the date of this lesson.

The code runs on **Python 3.12.14 on 2026-12-29**. Programs 1 to 3 and the labs are plain Python with `tiktoken` for counting tokens: there is **no model, no key, and no framework import** in them. Two small scripts in the CLI section import the installed frameworks (autogen-agentchat 0.7.5, semantic-kernel 1.48.0, agent-framework 1.29.0 with agent-framework-orchestrations 1.4.2, openai-agents 0.30.0, langgraph 1.3.6) only to **read their default parameter values**, with every telemetry and tracing switch turned off before the first import, and a guard that refused every non-local connection (every program prints `blocked connection attempts: 0`). The one script that does touch the network, `status14.py`, makes read-only GET requests for public package metadata to pypi.org and sends no key and no data of mine.

## 1. The question this lesson answers

The five lessons before this one each taught one way to coordinate agents. This lesson asks the question you ask **before** them: for this task, which shape, and only then which library? The usual way to answer it is a scoring table with axes, weights and a monthly cost formula. The old version of this lesson had one, with seven axes, scores for six approaches, and a total-cost formula with an "orchestration overhead" constant of 0.04 for one approach and 0.65 for another, followed by a story about a pipeline that cost a company $62,000. None of those numbers came from a measurement or a source I could open, and the story was invented. All of it is removed. What this lesson does instead is smaller and checkable: it **counts** what each shape does (calls, sequential depth, prompt tokens), it reads what the sources I opened say about when more structure pays, and it turns the result into a checklist whose weaknesses are shown rather than hidden.

Three sources frame the discussion, all opened for this lesson on 2026-12-29. Anthropic's "Building effective agents" separates **workflows** (systems where "LLMs and tools are orchestrated through predefined code paths") from **agents** (where the model directs its own process), lists five workflow patterns (prompt chaining, routing, parallelization, orchestrator-workers, evaluator-optimizer), recommends "finding the simplest solution possible, and only increasing complexity when needed", and warns that frameworks "often create extra layers of abstraction that can obscure the underlying prompts and responses". Anthropic's "How we built our multi-agent research system" reports what a multi-agent design bought them on research tasks and what it cost: agents used about four times the tokens of a chat, multi-agent systems about fifteen times, and their lead-and-subagents setup beat a single agent by 90.2 percent on their **internal** research evaluation. They also say which tasks fit: heavily parallel work that exceeds one context, and not work where agents must share the same context or have many dependencies between them. Cognition's "Don't Build Multi-Agents" (2025-06-12) argues the other side with two principles: "Share context, and share full agent traces, not just individual messages" and "Actions carry implicit decisions, and conflicting decisions carry bad results", and recommends a single-threaded linear agent as the default.

Notice that these do not contradict each other. The first says start simple. The second says multi-agent pays when the work is parallel and large. The third says it fails when parts must agree. All three are statements about the **structure of the task**, and structure is what a checklist can test. The numbers in the first two are the authors' own, from their own systems and evaluations; I did not reproduce them and I use them only to say what they claim.

The scenarios in this lesson are **constructed by me**: a review of N services against one checklist, a team writing helpers in four modules, and eight one-line workload descriptions. No company, incident or invoice is described.

---

## 2. Visual Mental Models

### The funnel: three questions before any framework

```mermaid
flowchart TD
    Q1["Are the steps fixed in advance?"] --> W["Yes: a workflow, chain it or fan it out"]
    Q1 --> Q2["No: must the parts agree on decisions?"]
    Q2 --> S["Yes and it fits one context: one agent"]
    Q2 --> Q3["No: independent parts, or a route chosen at run time"]
```

The first question separates workflows from agents. If you can write the steps down, write them down: code decides the order, and every model call does one job. The second question is Cognition's: if the parts must make the same choices (a naming style, a schema, a tone), splitting them across agents that do not share a trace creates conflicting decisions, and one agent with one context is the safe shape. Only when the parts are **independent** (Anthropic's heavy parallel work) or the **route is unknown until run time** do orchestrator-workers, routers and handoffs enter. Section 4's Program 3 is this funnel as code.

### What the call graph looks like

```mermaid
flowchart TD
    A["Fan-out: 2 levels, workers do not see each other"] --> B["Orchestrator-workers: 3 levels, plan then work then merge"]
    B --> C["Pipeline, swarm: k levels in a row, history grows"]
    C --> D["Supervisor, selector chat: 2k levels, a routing call before every step"]
```

The four boxes are in order of **sequential depth**, which is the latency you cannot parallelise away, and also roughly in order of cost. A supervisor or a selector adds a routing call before **every** worker step, and each routing call reads the whole history. That is the doubling you measured in lesson 12 (6 calls for six turns of a round robin, 12 for a selector) and the reason the group chat is the most expensive row of Program 1.

### Where each framework's loop stops by default

```mermaid
flowchart TD
    F1["OpenAI Agents SDK: 10 turns"] --> F2["Semantic Kernel strategy: 99 iterations"]
    F2 --> F3["LangGraph: 10,007 steps"]
    F3 --> F4["AutoGen and Agent Framework group chat: no limit at all"]
```

The boxes are ordered from the tightest default to none. They come from the installed packages (section 5 reads them) and they matter more than any feature table: the framework you choose also chooses **how long a runaway loop runs before anything stops it**. In every case the fix is the same, your own cap on turns and tokens, set before the first real call.

---

## 3. Worked Example: Counting Seven Shapes by Hand

This is a constructed example and Program 1 prints its numbers. A task has **k independent subtasks**, for example "check the retry and timeout settings of each of k services". Assume each subtask needs exactly one model call of real work, and a result is a short fixed string. Now count, for each shape, three things: the **model calls**, the **levels** (the calls that cannot start until an earlier one has finished, which is the sequential depth), and the **prompt tokens** (the sum over calls of the full text each call receives).

**Single agent.** It does the k items one after another in one context, then writes the report: k + 1 calls, k + 1 levels. Each call re-reads everything before it, so the tokens grow with the square of k.

**Pipeline.** Stage i receives only the report so far and adds its finding: k calls, k levels. It re-reads the report each time, so it also grows quadratically, with a smaller constant because it does not carry the task text and the history separately.

**Fan-out and aggregate.** k workers run at the same time, each seeing the task and **its own item only**; one aggregator reads the k results: k + 1 calls, **2 levels**. A worker's prompt does not grow with k. Only the aggregator's does, and linearly.

**Orchestrator and workers.** One call plans, k workers run at the same time, one call merges: k + 2 calls, 3 levels, and a total that grows linearly. It costs a little more than fan-out because the plan is written and then read again, and in return the plan can differ per run, which a fixed fan-out cannot do.

**Supervisor.** Before **every** worker the supervisor decides who goes next, and once more at the end to say finish: 2k + 1 calls, 2k + 1 levels. Each of the k + 1 supervisor calls and each worker call reads the shared history.

**Group chat with a selector.** The same, with the selector's prompt also listing every participant: 2k calls and 2k levels. This is the shape of AutoGen's `SelectorGroupChat` and Agent Framework's group chat with a selection function.

**Swarm of handoffs.** The active agent does its item and hands off by a tool call, with no separate router call: k calls, k levels, history re-read each time.

So for k = 4 the counts by hand are 5, 4, 5, 6, 9, 8 and 4 calls; for k = 8 they are 9, 8, 9, 10, 17, 16 and 8, which is what the program prints. The by-hand count of **levels** is the more important one for a product: fan-out and orchestrator-workers are the only shapes whose latency does not grow with k.

**What the example does not show.** It does not say which shape gives a better answer. The model is absent, so quality is not in the numbers. It also leaves out everything else that costs: tool calls, retries, the aggregator's context limit. It prices the **coordination structure** and nothing else.

---

## 4. Runnable Python Example: Three Programs and a Checklist

All programs share the guard in `nonet.py`, which sets every telemetry and tracing variable I know of to off and refuses any connection that is not to the local machine.

```python
"""nonet.py: switch telemetry off and refuse every non-loopback network connection (import this first)."""
import os
for k, v in {"OTEL_SDK_DISABLED": "true", "ANONYMIZED_TELEMETRY": "false",
             "OPENAI_AGENTS_DISABLE_TRACING": "1", "ENABLE_INSTRUMENTATION": "false", "AGENT_FRAMEWORK_USER_AGENT_DISABLED": "true",
             "SEMANTICKERNEL_EXPERIMENTAL_GENAI_ENABLE_OTEL_DIAGNOSTICS": "false"}.items():
    os.environ[k] = v
import socket
_real_connect = socket.socket.connect
attempts = []
def _guarded(self, address, *a, **k):
    host = address[0] if isinstance(address, tuple) else address
    if host not in ("127.0.0.1", "::1", "localhost"):
        attempts.append(str(address))
        raise OSError(f"nonet: blocked connection to {address}")
    return _real_connect(self, address, *a, **k)
socket.socket.connect = _guarded
```

### Program 1: the cost of each shape, counted

The program defines each shape as a function that builds the prompts the shape would send, counts their tokens with `cl100k_base`, and groups calls into levels. Every "result" is a fixed string of about twenty tokens. **The prompts are short and fixed on purpose**, so the system text dominates at small k and the absolute numbers mean little. The finding is the **shape of the growth**.

```python
"""Program 1: what each topology costs, counted. Plain Python, no model: every reply is a fixed string."""
import nonet  # refuses non-local connections, switches telemetry off
import tiktoken

enc = tiktoken.get_encoding("cl100k_base")
tok = lambda s: len(enc.encode(s))

TASK = "Review the retry and timeout settings of each listed service and write one report."
SYS = "You are an agent in a review team. Follow the task and use the history."
SEL = "Pick the next speaker from the list below. Answer with one name."


def item(i):          # the work of one subtask and its result: fixed strings, ~20 tokens each
    return f"Service {i}: the client uses the default timeout and has no retry budget."


def run(kind, k):
    """Return (calls, levels, prompt_tokens). A level is a group of calls that can run at the same time."""
    levels = []                      # each entry: list of prompt token counts
    hist = []                        # the shared message list (strings)
    H = lambda: "\n".join(hist)
    if kind == "single agent":
        for i in range(1, k + 1):
            levels.append([tok(SYS + TASK + H())]); hist.append(item(i))
        levels.append([tok(SYS + TASK + H())])                      # final answer
    elif kind == "pipeline":
        report = ""
        for i in range(1, k + 1):
            levels.append([tok(f"Stage {i} of {k}. " + SYS + report)]); report += item(i) + "\n"
    elif kind == "fan-out + aggregate":
        levels.append([tok(f"Worker {i}. " + SYS + TASK + f" Item {i}.") for i in range(1, k + 1)])
        levels.append([tok(SYS + TASK + "\n".join(item(i) for i in range(1, k + 1)))])
    elif kind == "orchestrator-workers":
        plan = "\n".join(f"Item {i}: check the retry settings." for i in range(1, k + 1))
        levels.append([tok(SYS + TASK)])                             # plan
        levels.append([tok(f"Worker {i}. " + SYS + TASK + f" Item {i}.") for i in range(1, k + 1)])
        levels.append([tok(SYS + TASK + plan + "\n".join(item(i) for i in range(1, k + 1)))])
    elif kind == "supervisor":
        for i in range(1, k + 1):
            levels.append([tok("Supervisor: route to a worker or FINISH. " + TASK + H())])
            levels.append([tok(f"Worker {i}. " + SYS + TASK + H())]); hist.append(item(i))
        levels.append([tok("Supervisor: route to a worker or FINISH. " + TASK + H())])
    elif kind == "group chat + selector":
        names = "\n".join(f"Worker {i}: reviews item {i}." for i in range(1, k + 1))
        for i in range(1, k + 1):
            levels.append([tok(SEL + names + TASK + H())])           # selector call
            levels.append([tok(f"Worker {i}. " + SYS + TASK + H())]); hist.append(item(i))
    elif kind == "swarm (handoffs)":
        for i in range(1, k + 1):
            levels.append([tok(f"Worker {i}. " + SYS + TASK + H())]); hist.append(item(i))
    else:
        raise ValueError(kind)
    calls = sum(len(l) for l in levels)
    return calls, len(levels), sum(sum(l) for l in levels)


KINDS = ["single agent", "pipeline", "fan-out + aggregate", "orchestrator-workers",
         "supervisor", "group chat + selector", "swarm (handoffs)"]

if __name__ == "__main__":
    k = 8
    print(f"k = {k} independent subtasks, one model call of work each")
    print(f"{'topology':24} {'calls':>5} {'levels':>6} {'prompt tokens':>14}")
    for kind in KINDS:
        c, lv, t = run(kind, k)
        print(f"{kind:24} {c:5d} {lv:6d} {t:14d}")
    print()
    print("prompt tokens as k doubles (ratio of the next row to this row)")
    print(f"{'topology':24} " + " ".join(f"{'k=' + str(k):>8}" for k in (2, 4, 8, 16, 32)))
    for kind in KINDS:
        row = [run(kind, k)[2] for k in (2, 4, 8, 16, 32)]
        ratios = " ".join(f"{row[j + 1] / row[j]:8.2f}" for j in range(4))
        print(f"{kind:24} " + " ".join(f"{t:8d}" for t in row))
        print(f"{'  ratio':24} " + ratios)
    print()
    print("6 turns of a chat, to compare with the measured runs of lesson 12:")
    for kind in ("swarm (handoffs)", "group chat + selector"):
        print(f"  {kind:24} calls = {run(kind, 6)[0]}")
    print("blocked connection attempts:", len(nonet.attempts))
```

```text
k = 8 independent subtasks, one model call of work each
topology                 calls levels  prompt tokens
single agent                 9      9            856
pipeline                     8      8            633
fan-out + aggregate          9      2            479
orchestrator-workers        10      3            582
supervisor                  17     17           1531
group chat + selector       16     16           1978
swarm (handoffs)             8      8            729

prompt tokens as k doubles (ratio of the next row to this row)
topology                      k=2      k=4      k=8     k=16     k=32
single agent                  142      316      856     2704     9472
  ratio                      2.23     2.71     3.16     3.50
pipeline                       63      189      633     2289     8673
  ratio                      3.00     3.35     3.62     3.79
fan-out + aggregate           143      255      479      927     1823
  ratio                      1.78     1.88     1.94     1.97
orchestrator-workers          192      322      582     1102     2142
  ratio                      1.68     1.81     1.89     1.94
supervisor                    211      523     1531     5083    18331
  ratio                      2.48     2.93     3.32     3.61
group chat + selector         196      590     1978     7154    27106
  ratio                      3.01     3.35     3.62     3.79
swarm (handoffs)               87      237      729     2481     9057
  ratio                      2.72     3.08     3.40     3.65

6 turns of a chat, to compare with the measured runs of lesson 12:
  swarm (handoffs)         calls = 6
  group chat + selector    calls = 12
blocked connection attempts: 0
```

**Reading.** At k = 8 the fan-out design used 479 prompt tokens and 2 levels, the single agent 856 tokens and 9 levels, the supervisor 1,531 tokens and 17 levels, and the group chat with a selector 1,978 tokens and 16 levels: about **four times** the fan-out for the same eight items. The second table is the more useful one. Each row shows the totals at k = 2, 4, 8, 16 and 32, and under it the ratio of each total to the one before it. A linear design would show 2.00 each time, and fan-out (1.78, 1.88, 1.94, 1.97) and orchestrator-workers (1.68, 1.81, 1.89, 1.94) approach it from below as the fixed text stops mattering. A design that re-reads a shared history approaches 4.00, which is what quadratic means: the group chat shows 3.01, 3.35, 3.62, 3.79, the pipeline the same, the swarm 2.72 to 3.65, and the single agent 2.23 to 3.50. At k = 32 the group chat needed 27,106 tokens and the fan-out 1,823: **about fifteen times** as much.

The last two lines connect to lesson 12, where the real AutoGen runs measured 6 calls for six turns of a round robin and 12 for a selector: this program's count for the same six turns is 6 and 12. That agreement is a check on the call structure only. The token numbers of this program are not comparable with the real runs, whose prompts were different texts.

What this does **not** show. The single agent is not as bad as the table suggests for small k: at k = 2 it used 142 tokens against 143 for fan-out, and the lab below finds the crossover. And a real model's single-agent run may need fewer or more tool-call round trips than the one-call-per-item I assumed.

### Program 2: from counts to success rates and waiting time

The second program is arithmetic on the first. It takes the calls and levels of each shape at k = 8 and computes the time (levels times a **setting** of two seconds per call) and the probability that all calls succeed if each succeeds with a **hypothetical** probability p and the calls are independent. Neither the two seconds nor any p is a measurement. The independence is an assumption, and a wrong one in practice: failures of real systems are correlated, so this arithmetic is a floor for how fast confidence decays, not a forecast.

```python
"""Program 2: arithmetic on the counts of Program 1. P and SECONDS are SETTINGS, not measurements of any model."""
import nonet
from c1_topologies import KINDS, run

SECONDS = 2.0                 # setting: seconds per model call
K = 8
print(f"k = {K}; one call takes {SECONDS} s (a setting); calls are assumed independent (an assumption)")
print(f"{'topology':24} {'calls':>5} {'levels':>6} {'seconds':>8} {'ok@0.99':>8} {'ok@0.95':>8} {'p needed for 90%':>17}")
for kind in KINDS:
    calls, levels, _ = run(kind, K)
    need = 0.90 ** (1 / calls)          # per-call success p such that p ** calls == 0.90
    print(f"{kind:24} {calls:5d} {levels:6d} {levels * SECONDS:8.1f} {0.99 ** calls:8.3f} {0.95 ** calls:8.3f} {need:17.4f}")
print("blocked connection attempts:", len(nonet.attempts))
```

```text
k = 8; one call takes 2.0 s (a setting); calls are assumed independent (an assumption)
topology                 calls levels  seconds  ok@0.99  ok@0.95  p needed for 90%
single agent                 9      9     18.0    0.914    0.630            0.9884
pipeline                     8      8     16.0    0.923    0.663            0.9869
fan-out + aggregate          9      2      4.0    0.914    0.630            0.9884
orchestrator-workers        10      3      6.0    0.904    0.599            0.9895
supervisor                  17     17     34.0    0.843    0.418            0.9938
group chat + selector       16     16     32.0    0.851    0.440            0.9934
swarm (handoffs)             8      8     16.0    0.923    0.663            0.9869
blocked connection attempts: 0
```

**Reading.** The fan-out finished in **4 seconds** on the setting and the supervisor in **34**, because their levels are 2 and 17. If each call succeeded 99 times in 100, the end-to-end success for the 8-call chain was 0.923 and for the 17-call supervisor 0.843. At 0.95 per call the 17-call supervisor succeeded in 0.418 of runs, about two in five. The last column inverts the question: to reach 90 percent, the supervisor design needs a per-call success of **0.9938** and the 8-call designs 0.9869. Nothing here says a real model's rate is 0.99 or 0.95. It says that every call you add to the chain raises the bar on every other call, and that a routing call is a call.

<!-- play: genai-ma-shapes -->

### Program 3: the checklist as code

This is the funnel of section 2 as a function. It is a **heuristic written by me from the three sources**, with the first matching rule winning and a few modifiers added afterwards. It is not a benchmark, and it was not tuned on data. The eight workloads are constructed one-liners, and the "expected" values in the test are the ones **I** wrote down before running it, so the assertion shows that the code does what I meant, not that what I meant is right.

```python
"""Program 3: a checklist as code. A HEURISTIC written from the three sources of this lesson, not a benchmark."""
import nonet
from dataclasses import dataclass


@dataclass
class Workload:
    name: str
    steps_known: bool = False          # the sequence of steps is fixed in advance
    independent_subtasks: int = 0      # subtasks that do not need each other's results
    shared_decisions: bool = False     # the parts must agree on choices (a style, a schema, a name)
    fits_one_context: bool = True      # the whole task fits in one context window
    unknown_route: bool = False        # which specialist is needed is known only at run time
    distinct_permissions: bool = False # specialists hold different tools or credentials
    needs_checkpoint: bool = False     # runs long, waits for a human, or must resume after a crash
    needs_second_opinion: bool = False # a written criterion exists that a critic can apply


def choose(w):
    """Return (topology, reasons). The first matching rule wins; modifiers are added after."""
    why = []
    if w.shared_decisions and w.fits_one_context:
        top = "single agent"; why.append("the parts must agree and one context holds them all")
    elif w.steps_known and w.independent_subtasks >= 2:
        top = "fan-out + aggregate (a workflow)"; why.append("fixed steps, independent parts: no model needs to route")
    elif w.steps_known:
        top = "pipeline (a workflow)"; why.append("fixed steps, each needs the last: a chain")
    elif w.independent_subtasks >= 2 and not w.shared_decisions and not w.fits_one_context:
        top = "orchestrator-workers"; why.append("independent parts that do not fit one context")
    elif w.unknown_route and w.distinct_permissions:
        top = "router or handoff to specialists"; why.append("the route is decided at run time and the tools differ")
    elif w.unknown_route:
        top = "router (one call picks a path)"; why.append("the route is decided at run time, one agent can hold the tools")
    else:
        top = "single agent"; why.append("nothing above needs more")
    if w.needs_checkpoint:
        why.append("use a runtime that saves state between steps")
    if w.needs_second_opinion:
        why.append("add a critic step with a round limit")
    why.append("set a hard cap on turns and tokens")
    return top, why


CASES = [
    (Workload("summarise one document", fits_one_context=True), "single agent"),
    (Workload("check 12 services against one checklist", steps_known=True, independent_subtasks=12), "fan-out + aggregate (a workflow)"),
    (Workload("extract, validate, load an invoice", steps_known=True), "pipeline (a workflow)"),
    (Workload("research a question over 40 sources", independent_subtasks=6, fits_one_context=False), "orchestrator-workers"),
    (Workload("edit one code base in 3 places", independent_subtasks=3, shared_decisions=True), "single agent"),
    (Workload("support desk: billing, tech, account", unknown_route=True, distinct_permissions=True, needs_checkpoint=True), "router or handoff to specialists"),
    (Workload("classify a ticket then answer", unknown_route=True), "router (one call picks a path)"),
    (Workload("write a report against a rubric", needs_second_opinion=True), "single agent"),
]

if __name__ == "__main__":
    for w, expected in CASES:
        top, why = choose(w)
        assert top == expected, (w.name, top)
        print(f"{w.name}\n  -> {top}")
        for r in why:
            print(f"     - {r}")
    print(f"{len(CASES)} workloads, all as expected")
    print("blocked connection attempts:", len(nonet.attempts))
```

```text
summarise one document
  -> single agent
     - nothing above needs more
     - set a hard cap on turns and tokens
check 12 services against one checklist
  -> fan-out + aggregate (a workflow)
     - fixed steps, independent parts: no model needs to route
     - set a hard cap on turns and tokens
extract, validate, load an invoice
  -> pipeline (a workflow)
     - fixed steps, each needs the last: a chain
     - set a hard cap on turns and tokens
research a question over 40 sources
  -> orchestrator-workers
     - independent parts that do not fit one context
     - set a hard cap on turns and tokens
edit one code base in 3 places
  -> single agent
     - the parts must agree and one context holds them all
     - set a hard cap on turns and tokens
support desk: billing, tech, account
  -> router or handoff to specialists
     - the route is decided at run time and the tools differ
     - use a runtime that saves state between steps
     - set a hard cap on turns and tokens
classify a ticket then answer
  -> router (one call picks a path)
     - the route is decided at run time, one agent can hold the tools
     - set a hard cap on turns and tokens
write a report against a rubric
  -> single agent
     - nothing above needs more
     - add a critic step with a round limit
     - set a hard cap on turns and tokens
8 workloads, all as expected
blocked connection attempts: 0
```

**Reading.** Each workload got one shape and one or more reasons. Four decisions deserve a sentence. "Check 12 services against one checklist" came out as a **workflow** (fan-out and aggregate) and not as an agent team, because the steps are known and the parts independent: no model has to decide who goes next. "Edit one code base in 3 places" came out as a **single agent** even though it has three independent subtasks, because the edits must agree and the code base fits one context, which is Cognition's argument as a rule. "Support desk" got a router with handoffs because the route is unknown until the request arrives and the specialists hold different permissions, plus a note that a runtime with saved state is needed for the long wait. And "write a report against a rubric" stayed a single agent with an added critic step, which is Anthropic's evaluator-optimizer: the criterion exists, so a second opinion has something to apply. The cap line is attached to every answer, because every shape needs one.

Three things the checklist does not know. It does not know the **model**, so a task that needs a capability one model lacks is out of its reach. It does not know the **team**: who will debug the shape in production is a real constraint that I have not tried to score. And it knows nothing about **cost limits**, which Program 1 only partly covers. Section 6 comes back to this.

---

## 5. Practical CLI Workflows: Reading Status and Defaults Before You Commit

Three small scripts answer, in seconds and without a model, "is this library alive" and "what stops its loop by default". Both questions should be asked **on the day of the decision**, because the answers move.

### Step 1: is the library alive

```text
$ python status14.py
```

The script asks pypi.org for the newest release of each package. These are public GET requests with no key, run on 2026-12-29:

```python
# status14.py: newest PyPI release of the packages this track talks about (public read-only GET requests, no key).
import json, urllib.request
def get(url):
    with urllib.request.urlopen(url, timeout=20) as r:
        return json.load(r)
rows = ["langgraph", "langgraph-supervisor", "langgraph-swarm", "crewai", "autogen-agentchat", "semantic-kernel",
        "agent-framework", "openai-agents"]
for pkg in rows:
    try:
        d = get(f"https://pypi.org/pypi/{pkg}/json")
        v = d["info"]["version"]
        print(f"{pkg:<22} {v:<10} uploaded {d['releases'][v][0]['upload_time'][:10]}  requires Python {d['info'].get('requires_python')}")
    except Exception as e:
        print(f"{pkg:<22} not read: {type(e).__name__}")
```

```text
langgraph              1.3.6      uploaded 2026-12-22  requires Python >=3.11
langgraph-supervisor   0.0.31     uploaded 2025-11-19  requires Python >=3.10
langgraph-swarm        0.1.0      uploaded 2025-12-04  requires Python >=3.10
crewai                 1.15.56    uploaded 2026-12-27  requires Python <3.14,>=3.10
autogen-agentchat      0.7.5      uploaded 2025-09-30  requires Python >=3.10
semantic-kernel        1.48.0     uploaded 2026-12-08  requires Python >=3.11
agent-framework        1.29.0     uploaded 2026-12-18  requires Python >=3.11
openai-agents          0.30.0     uploaded 2026-12-24  requires Python >=3.10
```

**Reading.** Read the dates, not the version numbers. `langgraph` 1.3.6 was uploaded a week before this lesson, `crewai` 1.15.56 two days before, `semantic-kernel` 1.48.0 three weeks before, `agent-framework` 1.29.0 eleven days before, and `openai-agents` 0.30.0 five days before: all moving. `autogen-agentchat` 0.7.5 was uploaded on **2025-09-30**, more than a year ago, and lesson 12 recorded why: the AutoGen repository and its documentation say the project is archived and point to Microsoft Agent Framework as the successor, and the Semantic Kernel README says it "is now Microsoft Agent Framework" while still shipping releases. `langgraph-supervisor` 0.0.31 and `langgraph-swarm` 0.1.0 are separate packages with pre-1.0 versions, the second with no update since December 2025. A recent release date does not prove quality, and an old one is not always bad (a stable library may simply be finished), but "archived" with no migration plan is a fact to put in a design document. Also note the version of `openai-agents`: 0.30.0 is pre-1.0, which means its own authors have not promised the interface will stay put.

### Step 2: what stops a runaway loop

```text
$ python defaults14.py
```

The script imports the installed packages and prints their **default** limits, read from the constructors and from the module constants. For LangGraph it also builds a graph with one node that loops to itself and runs it twice, once with the default limit and once with a limit of 25. No model is involved.

```python
# defaults14.py: the default stop guards of each framework, read from the installed packages (no model, no network).
import os
os.environ.update({"LANGSMITH_TRACING": "false", "LANGCHAIN_TRACING_V2": "false"})
import nonet, inspect
from importlib.metadata import version

def default(fn, name):
    p = inspect.signature(fn).parameters[name]
    return p.default

from autogen_agentchat.teams import RoundRobinGroupChat, SelectorGroupChat, Swarm
print("autogen-agentchat", version("autogen-agentchat"))
print("  RoundRobinGroupChat max_turns =", default(RoundRobinGroupChat.__init__, "max_turns"), "| termination_condition =", default(RoundRobinGroupChat.__init__, "termination_condition"))
print("  SelectorGroupChat   max_turns =", default(SelectorGroupChat.__init__, "max_turns"), "| max_selector_attempts =", default(SelectorGroupChat.__init__, "max_selector_attempts"))
print("  Swarm               max_turns =", default(Swarm.__init__, "max_turns"))

from semantic_kernel.agents.strategies import TerminationStrategy
from semantic_kernel.agents.orchestration.group_chat import GroupChatManager
print("semantic-kernel", version("semantic-kernel"))
print("  TerminationStrategy.maximum_iterations =", TerminationStrategy.model_fields["maximum_iterations"].default)
print("  GroupChatManager.max_rounds =", GroupChatManager.model_fields["max_rounds"].default)

from agent_framework.orchestrations import GroupChatBuilder
print("agent-framework", version("agent-framework"), "/ orchestrations", version("agent-framework-orchestrations"))
print("  GroupChatBuilder max_rounds =", default(GroupChatBuilder.__init__, "max_rounds"), "| termination_condition =", default(GroupChatBuilder.__init__, "termination_condition"))

from agents.run_config import DEFAULT_MAX_TURNS
print("openai-agents", version("openai-agents"), "\n  DEFAULT_MAX_TURNS =", DEFAULT_MAX_TURNS)

import time
from langgraph._internal._config import DEFAULT_RECURSION_LIMIT
from langgraph.errors import GraphRecursionError
from langgraph.graph import StateGraph
from typing_extensions import TypedDict
class S(TypedDict): n: int
g = StateGraph(S); g.add_node("a", lambda s: {"n": s["n"] + 1}); g.set_entry_point("a"); g.add_edge("a", "a")
app = g.compile()
print("langgraph", version("langgraph"), "\n  DEFAULT_RECURSION_LIMIT =", DEFAULT_RECURSION_LIMIT, "(env LANGGRAPH_DEFAULT_RECURSION_LIMIT overrides)")
for limit in (None, 25):
    cfg = {} if limit is None else {"recursion_limit": limit}
    steps = {"n": 0}
    t0 = time.perf_counter()
    try:
        app.invoke({"n": 0}, cfg)
    except GraphRecursionError as e:
        print(f"  a graph that loops forever, recursion_limit={limit or 'default'}: GraphRecursionError after {time.perf_counter() - t0:.2f} s: {str(e).splitlines()[0]}")
print("blocked connection attempts:", len(nonet.attempts))
```

```text
autogen-agentchat 0.7.5
  RoundRobinGroupChat max_turns = None | termination_condition = None
  SelectorGroupChat   max_turns = None | max_selector_attempts = 3
  Swarm               max_turns = None
semantic-kernel 1.48.0
  TerminationStrategy.maximum_iterations = 99
  GroupChatManager.max_rounds = None
agent-framework 1.29.0 / orchestrations 1.4.2
  GroupChatBuilder max_rounds = None | termination_condition = None
openai-agents 0.30.0 
  DEFAULT_MAX_TURNS = 10
langgraph 1.3.6 
  DEFAULT_RECURSION_LIMIT = 10007 (env LANGGRAPH_DEFAULT_RECURSION_LIMIT overrides)
  a graph that loops forever, recursion_limit=default: GraphRecursionError after 1.17 s: Recursion limit of 10007 reached without hitting a stop condition. You can increase the limit by setting the `recursion_limit` config key.
  a graph that loops forever, recursion_limit=25: GraphRecursionError after 0.00 s: Recursion limit of 25 reached without hitting a stop condition. You can increase the limit by setting the `recursion_limit` config key.
blocked connection attempts: 0
```

**Reading.** Five frameworks, four different defaults. AutoGen's three team classes and Agent Framework's `GroupChatBuilder` have **no limit and no termination condition by default**: a team with neither runs until your own code or the process stops it. Semantic Kernel's termination strategy stops after **99** iterations, and the `GroupChatManager` of its newer orchestration has no round limit. The OpenAI Agents SDK stops after **10** turns. LangGraph's default recursion limit is **10,007** steps, which the script confirmed by running a one-node infinite loop: it raised `GraphRecursionError` after about a second and a quarter on this machine, and with a limit of 25 it raised at once. A step of a real agent graph is a model call, so 10,007 is a bound that exists to be tripped by a bug, not a budget. The environment variable `LANGGRAPH_DEFAULT_RECURSION_LIMIT` changes it.

### Step 3: what a graph runtime offers beyond the loop

```text
$ python ck14.py
```

The checklist says "use a runtime that saves state between steps" for long or human-gated work. This script checks only that the installed LangGraph package ships the pieces that sentence needs:

```python
import os
os.environ.update({"LANGSMITH_TRACING": "false", "LANGCHAIN_TRACING_V2": "false"})
import nonet
from importlib.metadata import version
import langgraph.checkpoint.memory as m, langgraph.types as t
print("langgraph", version("langgraph"), "| langgraph-checkpoint", version("langgraph-checkpoint"))
print("checkpoint saver class in the package:", [n for n in dir(m) if "Saver" in n])
print("interrupt in langgraph.types:", hasattr(t, "interrupt"), "| Command:", hasattr(t, "Command"))
print("blocked connection attempts:", len(nonet.attempts))
```

```text
langgraph 1.3.6 | langgraph-checkpoint 4.4.2
checkpoint saver class in the package: ['BaseCheckpointSaver', 'InMemorySaver', 'MemorySaver']
interrupt in langgraph.types: True | Command: True
blocked connection attempts: 0
```

**Reading.** The package has checkpoint saver classes (`InMemorySaver`, `MemorySaver`, and the abstract `BaseCheckpointSaver`) and an `interrupt` function. That is **all** this proves: the names exist in the installed code. I did not run a checkpoint, an interrupt or a resume, and I did not open the documentation of LangGraph's persistence for this lesson, so I make no claim about how they behave. Lesson 10 is where they are used.

---

## 6. Going Deeper

**The five workflow patterns are topologies you already know.** Anthropic's five patterns map onto the shapes of Program 1. Prompt chaining is the pipeline. Parallelization (sectioning, or voting on the same item) is fan-out and aggregate. Orchestrator-workers is the shape of the same name, with the difference from parallelization that the subtasks are not fixed in advance. Routing is the router of Program 3 (one call picks a path and the path is a fixed workflow or a specialist). Evaluator-optimizer is a loop with a critic and, as Program 3 shows, needs a **round limit**. The "agent" of that article, a model choosing its own steps, is the single-agent row with tools. So the choice among frameworks is largely a choice among **who writes the loop**: you in plain code, a graph runtime, a group chat manager, or the model.

**What the research-system numbers do and do not tell you.** Anthropic's post says that on their internal research evaluation a lead agent with subagents beat a single agent by 90.2 percent, and that token usage by itself explained 80 percent of the variance in a browsing benchmark they used. Read together these say that part of the gain is **spending more tokens in parallel on a task that rewards breadth**, which is exactly where Program 1's fan-out and orchestrator-workers rows are cheap in latency. The same post says multi-agent systems used about fifteen times the tokens of a chat, so they only pay when the value of the task covers that, and they say coding tasks have fewer parallelizable parts. I did not reproduce any of these numbers and cannot say how they transfer to your task.

**What Cognition's two principles mean in code.** "Share full traces" means that a worker should receive the decisions made so far, not just a task sentence. Lab step 2 builds the smallest possible version: four scripted workers that choose a naming style from their own habit unless the context states one. Without a shared decision they disagreed (two styles), with one line written into every prompt they agreed, at a cost of 20 more prompt tokens in total. The worker policy was written by me, so this shows **what each design allows**, not how often a real model would disagree. The practical rule is the one the checklist uses: if the parts must agree, either keep them in one context or have the coordinator write the shared decisions into every worker's prompt, and treat each decision it forgets as a bug.

**A framework is a bundle of defaults.** From Step 2: stop guards differ by orders of magnitude. From lesson 13: whether a handoff passes the history, and whether a guardrail runs beside the first turn, differ by framework. From lesson 12: whether a stop condition matches a substring. Before adopting one, run the three scripts of this lesson's section 5 against the version you will pin, and write the defaults you change in the design document. When two candidates tie on shape, prefer the one whose **prompts and loop you can read**, which is Anthropic's warning about abstractions that obscure prompts and responses.

**Status and lock-in are part of the choice.** The state of AutoGen (archived) and Semantic Kernel (merged into Agent Framework by its own README) means that a new project on either needs a reason, and an existing project needs a migration note. The pre-1.0 numbers of `openai-agents` (0.30.0) and of the LangGraph add-on packages (0.0.31 and 0.1.0) mean interface changes are allowed. Putting your own thin layer (your own `Agent` interface and your own loop limits) between your product code and any framework is a cost now and an exit later, and Programs 1 and 3 are written without any framework, so they work as an example of the code that stays when the framework changes.

**The checklist has holes, and that is its use.** The change-one-thing step of the lab asks for a workload that the rules mishandle, and the answer is not a bug in the example: any short checklist has such a case. When the parts must agree **and** the task does not fit one context, my rules fall through to "single agent" with a reason that does not apply. The real answer needs a decision the checklist does not make (compact the context, or hand off sequentially with the full trace). The right reaction to a hole is to add a rule **and a test for it**, which is what the stretch asks you to do.

**What I did not test.** No real model in any program, so nothing here says how often a shape produces a correct answer, and no quality comparison between shapes. The per-call success rates and the 2 seconds per call are settings. Token counts use `cl100k_base`, which is not the tokenizer of every model. I did not run LangGraph beyond its default limit and the presence of its checkpoint classes, did not install CrewAI (only its PyPI metadata was read), and did not run `langgraph-supervisor` or `langgraph-swarm`. The Anthropic and Cognition figures are theirs, read from their pages, not reproduced.

---

## 7. Hands-On Lab: Crossovers, Shared Decisions and a Budget of Calls

**Goal.** Find out from which number of subtasks fan-out beats one agent, see a shared decision make parts agree, find how many calls a chain can afford, and find a hole in the checklist. Outputs are from the lab code, run on this machine.

### Step 1: from which k does fan-out win

The lab reuses Program 1 and searches for the first k at which each parallel shape uses fewer prompt tokens than the single agent.

```python
"""Lab 1: from which k does fan-out cost fewer prompt tokens than one agent doing the items in turn."""
import nonet
from c1_topologies import run

for other in ("fan-out + aggregate", "orchestrator-workers"):
    k = 1
    while run(other, k)[2] >= run("single agent", k)[2]:
        k += 1
    print(f"{other}: first k with fewer prompt tokens than the single agent = {k}"
          f"  ({run(other, k)[2]} against {run('single agent', k)[2]})")
for k in (2, 3):
    print(f"  k={k}: single {run('single agent', k)[2]}, fan-out {run('fan-out + aggregate', k)[2]},"
          f" orchestrator-workers {run('orchestrator-workers', k)[2]}")
print("levels at k=8: single", run("single agent", 8)[1], "fan-out", run("fan-out + aggregate", 8)[1])
print("blocked connection attempts:", len(nonet.attempts))
```

```text
fan-out + aggregate: first k with fewer prompt tokens than the single agent = 3  (199 against 221)
orchestrator-workers: first k with fewer prompt tokens than the single agent = 5  (387 against 427)
  k=2: single 142, fan-out 143, orchestrator-workers 192
  k=3: single 221, fan-out 199, orchestrator-workers 257
levels at k=8: single 9 fan-out 2
blocked connection attempts: 0
```

**Reading.** Fan-out and aggregate overtook the single agent at **k = 3** (199 tokens against 221), orchestrator-workers at **k = 5** (387 against 427), because the orchestrator writes a plan and reads it again. At k = 2 the single agent was ahead (142 against 143 and 192). The tiny prompts make the exact k meaningless for your task. What carries over is the order: parallel shapes have a fixed overhead, the single agent has a growing one, and a crossover exists. In levels, the gap at k = 8 is 9 against 2 whatever the tokens do, which is why fan-out is chosen for **latency** even where it does not save tokens.

### Step 2: parts that must agree

Four scripted workers each need a naming style. Each uses the style stated in its context if there is a line starting `STYLE:`, and otherwise its own habit. This is a stand-in with a rule written by me.

```python
"""Lab 2: parts that must agree. Scripted workers: each picks a naming style from its context if the context states one,
otherwise from its own default. A stand-in with a rule written by me; it shows what each design ALLOWS, not how often a real model disagrees."""
import nonet
import tiktoken

enc = tiktoken.get_encoding("cl100k_base")
tok = lambda s: len(enc.encode(s))
DEFAULT = {1: "snake_case", 2: "camelCase", 3: "snake_case", 4: "camelCase"}   # each worker's own habit (a setting)


def worker(i, context):
    for line in context.splitlines():
        if line.startswith("STYLE:"):
            return line.split(":", 1)[1].strip()
    return DEFAULT[i]


def run(shared):
    styles, tokens = [], 0
    for i in range(1, 5):
        ctx = f"Task: add a helper to module {i}."
        if shared:
            ctx = "STYLE: snake_case\n" + ctx            # the orchestrator's decision, written into every worker prompt
        styles.append(worker(i, ctx)); tokens += tok(ctx)
    return styles, tokens


for shared in (False, True):
    styles, tokens = run(shared)
    print(f"decision shared with workers = {shared!s:5}  styles = {styles}  distinct = {len(set(styles))}  prompt tokens = {tokens}")
print("blocked connection attempts:", len(nonet.attempts))
```

```text
decision shared with workers = False  styles = ['snake_case', 'camelCase', 'snake_case', 'camelCase']  distinct = 2  prompt tokens = 40
decision shared with workers = True   styles = ['snake_case', 'snake_case', 'snake_case', 'snake_case']  distinct = 1  prompt tokens = 60
blocked connection attempts: 0
```

**Reading.** With no shared decision the four workers produced two styles; with the orchestrator's decision written into every prompt they produced one. The price was 20 prompt tokens (40 against 60). This is the mechanism of Cognition's second principle in its smallest form. It says nothing about a real model's chance of disagreeing. It says that the **design** either carries the decision to the workers or leaves each to guess.

### Step 3: a budget of calls

Given a per-call success probability (a setting) and a target of 90 percent, how long may a chain of calls be?

```python
"""Lab 3: how many model calls fit in a chain if it must succeed 90 percent of the time. p is a setting."""
import nonet
for p in (0.995, 0.99, 0.98, 0.95, 0.90):
    n = 0
    while p ** (n + 1) >= 0.90:
        n += 1
    print(f"per-call success {p}: at most {n} calls keep {p ** n:.3f} >= 0.90 (call {n + 1} would give {p ** (n + 1):.3f})")
print("blocked connection attempts:", len(nonet.attempts))
```

```text
per-call success 0.995: at most 21 calls keep 0.900 >= 0.90 (call 22 would give 0.896)
per-call success 0.99: at most 10 calls keep 0.904 >= 0.90 (call 11 would give 0.895)
per-call success 0.98: at most 5 calls keep 0.904 >= 0.90 (call 6 would give 0.886)
per-call success 0.95: at most 2 calls keep 0.902 >= 0.90 (call 3 would give 0.857)
per-call success 0.9: at most 1 calls keep 0.900 >= 0.90 (call 2 would give 0.810)
blocked connection attempts: 0
```

**Reading.** With p = 0.98, a chain of 5 calls was the longest that kept 90 percent, and the sixth call dropped it to 0.886. Compare with Program 2: an 8-call design needs 0.9869, and a 17-call design 0.9938. If you have **measured** your own per-call success rate on your own task, this is the arithmetic that tells you how long a chain you can afford without a retry or a check between steps, and it is a reason to add a deterministic check in the middle of a long chain instead of another agent.

### Change one thing and predict

Program 3 sends "independent subtasks, not fitting one context" to orchestrator-workers. **Predict** what `choose` returns for a workload that has six independent subtasks, does not fit one context, **and** needs its parts to agree on a house style (`shared_decisions=True`). Then check the reasons it prints.

<details>
<summary>Answer</summary>

It returns **single agent**, with the reason "nothing above needs more". Rule 1 needs the task to fit one context, rule 4 refuses when decisions are shared, no other rule matches, and the final `else` branch fires. The answer is a shape with a reason that is **wrong**: the task does not fit one context, so a single agent cannot simply do it. This is a hole in the checklist, found by changing one flag. The lab code and its output are real:

```python
"""Lab 4 (the predict): shared decisions AND not fitting one context."""
import nonet
from c3_choose import Workload, choose
w = Workload("research with a house style", independent_subtasks=6, fits_one_context=False, shared_decisions=True)
top, why = choose(w)
print(top)
for r in why:
    print("  -", r)
print("blocked connection attempts:", len(nonet.attempts))
```

```text
single agent
  - nothing above needs more
  - set a hard cap on turns and tokens
blocked connection attempts: 0
```

A better rule would say: parts must agree and the task is too large for one context, so keep one coordinator that writes the shared decisions into each worker's prompt, or run the parts one after another handing over the full trace, and say that the cost is latency. The stretch asks you to write it.
</details>

### Stretch

Add a rule to `choose` for the hole above, make `Workload("research with a house style", ...)` return it, and add a test for the reason text. Then write a ninth workload of your own for which you think the checklist is wrong, and say what rule would fix it. No solution is given.

### What you should have noticed

The shape is mostly decided by the **structure** of the task, which you can write down before choosing a library. Coordination has a price you can count: in calls, in sequential depth and in tokens, and the price of a design that re-reads a shared history grows faster than the work does. Parallelism buys latency and, past a small k, tokens, but it needs independent parts, and parts that must agree need either one context or a decision carried into every prompt. And a short checklist is a useful tool because it is short enough for you to find where it fails.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A proposal says to use a group chat for a fixed five-step document pipeline.</b></summary>

**Situation.** The steps (extract, validate, enrich, format, publish) are always the same and each needs the output of the last. Someone proposes a team of five agents with a selector.

**Question.** What do you check?

**Answer.** Count before you argue. Run Program 1's shapes at k = 5 and compare: a pipeline is 5 calls in 5 levels, a group chat with a selector is 10 calls in 10 levels, and the selector re-reads the history five more times. Then ask Program 3's first question: are the steps fixed? Yes, so a **workflow** needs no model to choose who speaks next. Replace the selector with code, keep one model call per step, and put a deterministic check (a schema validation) between steps. If the proposer has a reason that the order must vary, ask for the cases where it varies and write them as a router.
</details>

<details>
<summary><b>Checkpoint 2: Parallel workers return results that cannot be merged.</b></summary>

**Situation.** An orchestrator splits a task into independent-looking parts. The workers return answers that contradict each other in format or in a decision (a name, a unit, a schema), and the merge step has to guess.

**Question.** What do you check, and what do you change?

**Answer.** Read the worker prompts, not the results. If a decision that matters appears in none of them, each worker made its own (Lab step 2). Either write the decisions into **every** worker prompt before the fan-out (cost: a few tokens per worker) or give up the parallelism for the parts that depend on each other and run them in one context. Add a check at the merge that fails loudly on disagreement instead of resolving it silently. The test is the lab's: same decision line, count the distinct outcomes, assert one.
</details>

<details>
<summary><b>Checkpoint 3: A team wants to start a new project on a framework you read about last year.</b></summary>

**Situation.** The proposal names AutoGen, because a tutorial and an old design document use it.

**Question.** What do you check before agreeing?

**Answer.** Run Step 1 and Step 2 of section 5 against the version they would pin, on the day of the review. The newest AutoGen release in this lesson was uploaded on 2025-09-30, and its repository and documentation describe the project as archived with Agent Framework as the successor. That does not forbid using it, but the design document must say so, name a migration path, and record the default stop guards (none) and the caps the team will set. Then ask whether the shape needs a framework at all: if Program 3 returns a workflow or a single agent, the answer may be plain code and a model client.
</details>

---

## Key takeaways

- **What decides the orchestration shape?** The structure of the task: whether the steps are known in advance, whether the parts are independent, and whether they must agree on decisions. The library comes after.
- **What does a shape cost?** Three counts: model calls, levels (calls that must wait for another), and prompt tokens. At 8 subtasks the counts were 8 to 17 calls and 2 to 17 levels, and the group chat with a selector used about four times the prompt tokens of fan-out.
- **Why do some shapes get expensive so fast?** Every call re-reads a shared history, so the total grows with the square of the work: ratios of 3.0 to 3.8 per doubling for a group chat, against 1.7 to 2.0 for fan-out.
- **When does parallelism pay?** For independent parts it cuts the levels from 9 to 2 at 8 subtasks and beat one agent on tokens from 3 subtasks in the toy count. The cited research system's gains came on breadth-heavy research at about fifteen times a chat's tokens.
- **When does it fail?** When the parts must agree: workers that do not share a decision disagree by design (2 styles against 1 in the lab), so write the decision into every worker prompt or keep one context.
- **Why does the number of calls matter beyond cost?** Under an assumed per-call success rate, a longer chain needs a higher rate: 0.9938 per call for 17 calls, 0.9869 for 8, to reach 90 percent. A routing call is a call.
- **What does the framework choose for you?** The stop guard: none for AutoGen teams and the Agent Framework group chat, 99 for the Semantic Kernel strategy, 10,007 for LangGraph, 10 for the OpenAI Agents SDK. Set your own cap either way.
- **Is the library alive?** Read the dates: AutoGen's newest release is from 2025-09-30 and the project is archived, and the Semantic Kernel README points to Agent Framework. Check status on the day you decide, and pin the version.

---

## Glossary: terms in one line

- **workflow**: a system in which code, not the model, fixes the order of the steps.
- **agent**: a system in which the model decides its own next step and tool use.
- **level**: a group of calls that can run at the same time, so the number of levels is the sequential depth.
- **fan-out and aggregate**: workers run on separate parts at once and one call merges their results.
- **orchestrator-workers**: one call plans the parts at run time, workers do them, and the orchestrator merges.
- **supervisor**: a routing call before every worker step that decides who goes next or whether to stop.
- **selector**: a group chat component that picks the next speaker, by a model call or by a function.
- **handoff**: passing the conversation to another agent by a tool call, with no separate router.
- **stop guard**: the limit on turns, rounds, steps or tokens that ends a loop that has not ended itself.
- **checklist as code**: a short function that maps workload properties to a shape and returns its reasons, testable and extendable.

---

## Further Reading & Sources

Opened for this lesson on 2026-12-29:

- [Building effective agents (Anthropic)](https://www.anthropic.com/engineering/building-effective-agents) - workflows and agents defined, the five workflow patterns, the advice to find the simplest solution, the warning about abstraction layers.
- [How we built our multi-agent research system (Anthropic)](https://www.anthropic.com/engineering/multi-agent-research-system) - the token multiples, the 90.2 percent figure on their internal evaluation, the 80 percent variance statement, which tasks fit and which do not.
- [Don't Build Multi-Agents (Cognition, 2025-06-12)](https://cognition.com/blog/dont-build-multi-agents) - the two principles on shared context and conflicting decisions, and the single-threaded default.
- PyPI package pages read through the public JSON interface (pypi.org) for langgraph, langgraph-supervisor, langgraph-swarm, crewai, autogen-agentchat, semantic-kernel, agent-framework and openai-agents: versions, upload dates and Python requirements in Step 1.
- The installed source of the packages named in section 5, read while writing: the default stop guards in Step 2 and the checkpoint names in Step 3.
- Lesson 12 of this track: the measured call counts of the group chats (6 and 12 calls for six turns) and the archived status of AutoGen.
- Every scenario, prompt, workload and number in the programs: this lesson. Nothing in it comes from a real incident or a real company.

## Next

[Multi-Agent Failure Modes](../15-multi-agent-failure-modes/README.md)
