# LangGraph: Cycles and Loops

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory
>
> **Prerequisites:** [Why LangGraph: The Limits of Chains](../11-why-langgraph-the-limits-of-chains/README.md), [LangGraph: State and Nodes](../12-langgraph-state-and-nodes/README.md) and [LangGraph: Edges and Conditional Routing](../13-langgraph-edges-and-conditional-routing/README.md).

> [!TIP]
> **The Golden Rule of a Cycle:**
> **A cycle is a loop that you did not write an exit for until you wrote one.** The recursion limit of the framework is a ceiling, not a guard: on the installed version it is 10,007 steps, far past the point where a model call stops fitting in the context window. Give every cycle three things of your own: a counter in the state that stops it at the number of rounds you expect, a detector for a loop that goes nowhere (the same call again, the same result again, a score that stops rising), and a `recursion_limit` calculated from the loop's shape. Make every exit carry a name and, where it can, a partial answer.

---

After this lesson you can build the two loops that most LangGraph agents are made of (a model-and-tools loop and a write-and-critique loop), say exactly what the recursion limit counts and compute the smallest value that lets a run finish, make a run end with a partial answer before the limit instead of an exception, read what survives after `GraphRecursionError`, and measure what a loop costs in tokens when every hop re-sends the whole history. Every program was run on **Python 3.12.14, langgraph 1.3.6, langchain-core 1.9.7, langchain 1.7.1, tiktoken 0.14.0, on 2026-12-28**. There is no hosted model and no key: the "model" in every loop is LangChain's `GenericFakeChatModel` replaying scripted messages (some with `tool_calls`), a real framework object with scripted answers, and the tools are small local Python functions. Timings are from this machine, one run each.

## 1. The question this lesson answers

What stops a graph that points back at itself?

A chain cannot loop; a graph can, and that is why you use one: the useful agent patterns are all loops (call the model, run what it asked for, call the model again; write, judge, rewrite). The same feature makes the worst failure of an agent: a loop whose model keeps asking for one more tool call. The framework has a backstop, and Section 4 shows what it is worth. The question the lesson answers is how to make the exit part of the design: what to count, what to detect, what to return when the exit fires, and what the loop costs while it runs.

---

## 2. Visual Mental Models: The Loop, the Count, the Exits

### A model-and-tools loop with its exits

```mermaid
flowchart TD
    S["START"] --> A["agent: calls the model"]
    A --> G{"Guards: hops, repeats, progress, steps left"}
    G -- "model asked for a tool" --> T["tools: run the call"]
    T --> A
    G -- "answer, or a guard fired" --> E["END with a named stop"]
```

The loop is the pair of edges `agent -> tools` and `tools -> agent`. The decision is the conditional edge after `agent`. The guards of this lesson sit in the `agent` node (they need the state and can write a partial answer) and the decision routes to `END` when any of them fires. The picture is the same for every agent built on a graph; the code inside the guards is what differs.

### What the recursion limit counts

```mermaid
flowchart TD
    R1["Super-step 1: agent"] --> R2["Super-step 2: tools"]
    R2 --> R3["Super-step 3: agent"]
    R3 --> R4["...one node run per super-step"]
    R4 --> R5["Run ends, but the limit must be one larger than the runs"]
```

In this loop only one node runs per super-step, so a super-step is a node run. The limit caps super-steps. Program 2 measures the exact rule: a run that needs $r$ node runs needs `recursion_limit` of at least $r + 1$. For an agent that makes $k$ tool calls and then answers, $r = 2k + 1$ (the agent runs $k+1$ times, the tools node $k$ times), so the limit must be at least $2k + 2$.

### A write-and-critique loop with three exits

```mermaid
flowchart TD
    W["writer: revise the draft"] --> C["critic: score the draft"]
    C --> D{"Score high enough? Plateau? Too many rounds?"}
    D -- "keep going" --> W
    D -- "any exit" --> X["accepted, plateau or max_rounds"]
```

A critique loop has no tool call to count, so it needs a different set of exits: a score that is good enough, a score that has stopped rising, and a ceiling on the number of rounds. Program 6 runs all three.

---

## 3. Worked Example: One Loop, Three Numbers

> [!NOTE]
> **A constructed scenario, not a real incident.** The tool calls, the 113-token observation and the budget of 20,000 tokens are chosen to make the arithmetic visible. The code of Section 4 reproduces every number; the token counts come from the `o200k_base` encoding of the `tiktoken` package, applied to the messages as plain text (an estimate of what a provider would count, not its bill).

An agent may make up to 3 tool calls and then must answer. Its graph has two nodes, `agent` and `tools`. **Number 1, the limit.** The agent runs 4 times and the tools node 3 times: 7 node runs, so `recursion_limit` must be at least 8. At 7 the run raises `GraphRecursionError` on its last step, at 8 it finishes (Lab step 1 runs both). **Number 2, the cost.** Each model call receives the whole history. If the first prompt is $S$ tokens and each hop adds $d$ tokens (the model's tool call and the tool's observation), the $n$ model calls of a run send

<!-- play: genai-lc-recursion -->

$$\sum_{i=0}^{n-1} (S + i\,d) \;=\; nS + d\,\frac{n(n-1)}{2}$$

tokens in total. With the measured $S = 7$ and $d = 113.1$, a run of 20 hops (21 model calls) sends 23,898 tokens by the formula; the run of Program 7 counted 23,877. **Number 3, the budget.** A token budget of 20,000 buys at most 18 hops (Lab step 3: 19,456 tokens at 18 hops, 21,610 at 19). The limit of 8 and the budget of 20,000 protect against different things: the first is about the number of steps, the second about what they cost, and a loop whose observations are large hits the budget long before the limit.

---

## 4. Runnable Python Example: The Backstop, the Count, the Guards

Programs 1 to 8 need `langgraph`, `langchain-core` and (Program 7) `tiktoken`: `uv pip install langchain langchain-core langgraph tiktoken`. They are plain code blocks, not Run-button blocks.

### Program 1: a loop with no exit, and the default limit

```python
# Program 1: a loop with no exit, run with the default recursion limit of the installed version.
import importlib.metadata as md, platform, time
from typing import TypedDict
from langgraph.graph import StateGraph, START
from langgraph.errors import GraphRecursionError
from langgraph.managed import RemainingSteps

print("python", platform.python_version(), "| langgraph", md.version("langgraph"), "| langchain-core", md.version("langchain-core"))

class State(TypedDict):
    n: int
    remaining_steps: RemainingSteps          # filled in by the framework: how many super-steps are left

seen = []                                   # (node, remaining_steps) for every node run
def agent(state):
    seen.append(("agent", state["remaining_steps"])); return {"n": state["n"] + 1}
def tools(state):
    seen.append(("tools", state["remaining_steps"])); return {}

b = StateGraph(State)
b.add_node("agent", agent); b.add_node("tools", tools)
b.add_edge(START, "agent"); b.add_edge("agent", "tools"); b.add_edge("tools", "agent")   # a cycle with no exit
graph = b.compile()

t = time.perf_counter()
try:
    graph.invoke({"n": 0})
except GraphRecursionError as e:
    print(type(e).__name__ + ":", str(e).splitlines()[0])
print(f"{len(seen)} node runs in {time.perf_counter() - t:.1f} s; first runs {seen[:3]}; last runs {seen[-2:]}")

print("\nthe same cycle with explicit limits:")
print(f"{'recursion_limit':>16} {'node runs':>10}  first remaining_steps")
for limit in (1, 2, 5, 10, 25):
    seen.clear()
    try:
        graph.invoke({"n": 0}, {"recursion_limit": limit})
    except GraphRecursionError:
        pass
    print(f"{limit:>16} {len(seen):>10}  {seen[0][1]}")
```

**Output:**

```text
python 3.12.14 | langgraph 1.3.6 | langchain-core 1.9.7
GraphRecursionError: Recursion limit of 10007 reached without hitting a stop condition. You can increase the limit by setting the `recursion_limit` config key.
10007 node runs in 1.8 s; first runs [('agent', 10006), ('tools', 10005), ('agent', 10004)]; last runs [('tools', 1), ('agent', 0)]

the same cycle with explicit limits:
 recursion_limit  node runs  first remaining_steps
               1          1  0
               2          2  1
               5          5  4
              10         10  9
              25         25  24
```

The graph is two nodes in a cycle with no edge to `END`. With no limit passed, the run did not stop at 25 steps, or at 1,000: it ran **10,007 node runs** before `GraphRecursionError`. The Graph API page of the LangGraph docs (opened 2026-12-28) says the same: the default has been 10,007 super-steps since version 1.1.4, and 10,000 between 1.0.6 and 1.1.3. The older version of this lesson stated the default as 25; on the installed version that is wrong. The run took under two seconds because the nodes do nothing; replace the nodes with model calls and the same 10,007 runs are 10,007 requests. The `remaining_steps` column is a value the framework fills in for a state key typed `RemainingSteps`: on the first node run it is `limit - 1`, and it reaches 0 on the last run the limit allows (the table shows the first value for each limit: 0, 1, 4, 9, 24). The error text names the config key to change, `recursion_limit`.

### Program 2: the smallest limit for a model-and-tools loop

```python
# Program 2: how large must recursion_limit be? A real agent/tools loop (ToolNode, tools_condition, a real @tool) driven by a
# scripted chat model that makes k tool calls and then answers. For each k, find the smallest limit that lets the run finish.
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.tools import tool
from langgraph.graph import StateGraph, START, MessagesState
from langgraph.prebuilt import ToolNode, tools_condition
from langgraph.errors import GraphRecursionError

@tool
def add_one(x: int) -> int:
    """Return x plus one."""
    return x + 1

def scripted(k):                                             # the scripted stand-in for the model: k tool calls, then an answer
    for i in range(k):
        yield AIMessage(content="", tool_calls=[{"name": "add_one", "args": {"x": i}, "id": f"call_{i}"}])
    yield AIMessage(content="done")

def build(k):
    model = GenericFakeChatModel(messages=scripted(k))
    b = StateGraph(MessagesState)
    b.add_node("agent", lambda s: {"messages": [model.invoke(s["messages"])]})
    b.add_node("tools", ToolNode([add_one]))
    b.add_edge(START, "agent"); b.add_conditional_edges("agent", tools_condition); b.add_edge("tools", "agent")
    return b.compile()

def min_limit(k):
    for limit in range(1, 100):
        try:
            out = build(k).invoke({"messages": [HumanMessage("go")]}, {"recursion_limit": limit})
            return limit, out
        except GraphRecursionError:
            pass

print(f"{'tool calls k':>12} {'node runs':>10} {'smallest limit':>15} {'2k + 2':>7}")
for k in (0, 1, 2, 3, 5, 8):
    limit, out = min_limit(k)
    runs = len(out["messages"]) - 1                            # every message but the question came from one node run
    print(f"{k:>12} {runs:>10} {limit:>15} {2 * k + 2:>7}")
```

**Output:**

```text
tool calls k  node runs  smallest limit  2k + 2
           0          1               2       2
           1          3               4       4
           2          5               6       6
           3          7               8       8
           5         11              12      12
           8         17              18      18
```

This is the real prebuilt machinery: `ToolNode` runs a `@tool` function, `tools_condition` routes to the tools node when the last message has tool calls and to the end otherwise, and `GenericFakeChatModel` replays $k$ tool calls and then an answer. For $k = 0, 1, 2, 3, 5, 8$ the smallest limit that finished was $2k + 2$, which is the number of node runs ($2k + 1$) plus one. I checked the "plus one" separately on plain chains of 1 to 4 nodes (the smallest limits were 2, 3, 4, 5 for 1, 2, 3, 4 nodes), so it is a property of how the framework counts, not of this loop. In practice: choose the largest number of tool calls $M$ you will allow, and set `recursion_limit` to $2M + 2$; and remember that the same number covers any extra node in the loop (a node that runs on each hop adds to $r$).

### Program 3: a soft landing with `RemainingSteps`

```python
# Program 3: a soft landing. The scripted model never stops asking for tools. The agent node reads remaining_steps and,
# when only a few super-steps are left, writes its own final answer instead of calling the model again.
from typing import Annotated
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.tools import tool
from langgraph.graph import StateGraph, START, MessagesState
from langgraph.managed import RemainingSteps
from langgraph.prebuilt import ToolNode, tools_condition
from langgraph.errors import GraphRecursionError

@tool
def lookup(topic: str) -> str:
    """Look a topic up in a tiny local table."""
    return {"alpha": "alpha: 3 items", "beta": "beta: 5 items"}.get(topic, f"{topic}: no entry")

def endless():                                               # the scripted model: a new tool call every time, never an answer
    i = 0
    while True:
        yield AIMessage(content="", tool_calls=[{"name": "lookup", "args": {"topic": ["alpha", "beta", "gamma"][i % 3]}, "id": f"c{i}"}]); i += 1

class State(MessagesState):
    remaining_steps: RemainingSteps

def build(soft, threshold=2):
    model = GenericFakeChatModel(messages=endless())
    def agent(state):
        if soft and state["remaining_steps"] <= threshold:   # land before the limit, not on it
            found = [m.content for m in state["messages"] if m.type == "tool"]
            return {"messages": [AIMessage(content=f"Stopped early with {len(found)} lookups done: {found[:2]} ...")]}
        return {"messages": [model.invoke(state["messages"])]}
    b = StateGraph(State)
    b.add_node("agent", agent); b.add_node("tools", ToolNode([lookup]))
    b.add_edge(START, "agent"); b.add_conditional_edges("agent", tools_condition); b.add_edge("tools", "agent")
    return b.compile()

for soft in (False, True):
    try:
        out = build(soft).invoke({"messages": [HumanMessage("find everything")]}, {"recursion_limit": 12})
        print(f"soft landing={soft}: finished with {len(out['messages'])} messages; last: {out['messages'][-1].content}")
    except GraphRecursionError as e:
        print(f"soft landing={soft}: GraphRecursionError, no answer ({str(e).splitlines()[0][:50]}...)")

print("\nhow late can the node answer? the threshold is the remaining_steps value at which it answers instead of calling the model")
for threshold in (0, 1, 2, 3):
    try:
        out = build(True, threshold).invoke({"messages": [HumanMessage("find everything")]}, {"recursion_limit": 12})
        print(f"  threshold {threshold}: answered, {len(out['messages'])} messages")
    except GraphRecursionError:
        print(f"  threshold {threshold}: GraphRecursionError")
```

**Output:**

```text
soft landing=False: GraphRecursionError, no answer (Recursion limit of 12 reached without hitting a st...)
soft landing=True: finished with 12 messages; last: Stopped early with 5 lookups done: ['alpha: 3 items', 'beta: 5 items'] ...

how late can the node answer? the threshold is the remaining_steps value at which it answers instead of calling the model
  threshold 0: GraphRecursionError
  threshold 1: answered, 12 messages
  threshold 2: answered, 12 messages
  threshold 3: answered, 10 messages
```

The scripted model asks for a tool in every reply and never answers. Without a soft landing the run raises `GraphRecursionError` and the caller gets nothing, although the run had already done six lookups. With the agent node reading `remaining_steps` and answering from the tool messages it has, the same run **finished** with 12 messages and a final message that lists what was found. The second table asks how late the node can do this: it is a race with the counter. At a threshold of 0 (answer only when no steps remain) the run still failed, because the node's own run is the last the limit allows and `END` needs one more step; thresholds 1, 2 and 3 all worked. So a node that writes the final answer must run with `remaining_steps` of at least 1. A threshold of 2 or 3 leaves a margin, at the cost of one or two unused steps. `RemainingSteps` is a Python-only managed value; the control-flow page of the docs (opened 2026-12-28) describes it as the proactive way to route to a completion node before the error, in contrast to catching the error outside the graph.

### Program 4: catching `GraphRecursionError` where the request enters

```python
# Program 4: catching GraphRecursionError at the edge of a service, and what is still readable afterwards.
# The graph is compiled with an in-memory checkpointer (Lesson 15 explains it); without one there is nothing to read.
from langgraph.checkpoint.memory import InMemorySaver
from typing import Annotated, TypedDict
import operator
from langgraph.graph import StateGraph, START
from langgraph.errors import GraphRecursionError

class State(TypedDict):
    findings: Annotated[list, operator.add]

def search(state):  return {"findings": [f"fact {len(state['findings']) + 1}"]}
def check(state):   return {}
b = StateGraph(State)
b.add_node("search", search); b.add_node("check", check)
b.add_edge(START, "search"); b.add_edge("search", "check"); b.add_edge("check", "search")      # never ends
graph = b.compile(checkpointer=InMemorySaver())

def handle(request_id):
    config = {"configurable": {"thread_id": request_id}, "recursion_limit": 8}
    try:
        return {"status": "ok", "findings": graph.invoke({"findings": []}, config)["findings"]}
    except GraphRecursionError:
        snap = graph.get_state(config)                      # the last saved state of this thread
        return {"status": "budget_exhausted", "findings": snap.values["findings"], "next": snap.next}

print(handle("req-1"))
```

**Output:**

```text
{'status': 'budget_exhausted', 'findings': ['fact 1', 'fact 2', 'fact 3', 'fact 4'], 'next': ('search',)}
```

When the proactive route is not enough, catch the error where the graph is called. What you can read afterwards depends on a checkpointer (Lesson 15): this graph is compiled with `InMemorySaver`, and `get_state(config)` returns the last saved state of the thread, here four findings and the node that would have run next. Without a checkpointer the exception is all there is. The status string in the returned dictionary is the name of the exit, in the same spirit as the stop reasons of the next programs. A web endpoint can return this as a partial result instead of a server error.

### Program 5: three guards that end the run with a name

```python
# Program 5: three guards inside the graph (hop cap, repeated call, no progress), each ending the run with a NAME and a partial
# answer. The model is a scripted stand-in (GenericFakeChatModel replaying tool calls); the graph, ToolNode-style loop and
# state are the real framework. The tools are local: a keyword search over four constructed documents, and an exhausted pager.
import json, re
from typing import Annotated, TypedDict
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langgraph.graph import StateGraph, START, END, MessagesState

DOCS = {"d1": "The Brindle API allows 600 requests per minute on the Pro plan.", "d2": "Error ERR_4092 means the rate limit was exceeded.",
        "d3": "Refunds are paid within 7 business days.", "d4": "Request logs are kept for 90 days."}
def search(query):
    q = {w for w in re.findall(r"[a-z0-9_]+", query.lower()) if len(w) > 3}
    hits = [f"{k}: {v}" for k, v in DOCS.items() if q & set(re.findall(r"[a-z0-9_]+", v.lower()))]
    return "\n".join(hits[:2]) or "no results"
def page(n): return f"page {n}: no more results"
TOOLS = {"search": lambda a: search(a["query"]), "page": lambda a: page(a["n"])}

class State(MessagesState):
    hops: int
    seen: list          # canonical form of every call made
    shapes: list        # every observation with its digits blanked
    stop: str

MAX_HOPS, REPEAT_LIMIT, STALL_LIMIT = 6, 2, 3

def build(script):
    model = GenericFakeChatModel(messages=iter(script))
    def agent(state):
        reply = model.invoke(state["messages"])
        if not reply.tool_calls:
            return {"messages": [reply], "stop": "final_answer"}
        call = reply.tool_calls[0]
        key = json.dumps([call["name"], call["args"]], sort_keys=True)
        found = [m.content for m in state["messages"] if m.type == "tool"]
        partial = lambda why: AIMessage(content=f"Stopped ({why}). Found so far: {found[:2]}")
        if state["seen"].count(key) >= REPEAT_LIMIT:
            return {"messages": [partial("repeated_call")], "stop": "repeated_call"}
        if state["hops"] >= MAX_HOPS:
            return {"messages": [partial("max_hops")], "stop": "max_hops"}
        if len(state["shapes"]) >= STALL_LIMIT and len(set(state["shapes"][-STALL_LIMIT:])) == 1:
            return {"messages": [partial("no_progress")], "stop": "no_progress"}
        return {"messages": [reply], "seen": state["seen"] + [key], "hops": state["hops"] + 1}
    def tools(state):
        call = state["messages"][-1].tool_calls[0]
        obs = TOOLS[call["name"]](call["args"])
        return {"messages": [ToolMessage(content=obs, tool_call_id=call["id"])], "shapes": state["shapes"] + [re.sub(r"\d+", "#", obs)]}
    b = StateGraph(State)
    b.add_node("agent", agent); b.add_node("tools", tools)
    b.add_edge(START, "agent")
    b.add_conditional_edges("agent", lambda s: END if s["stop"] or not getattr(s["messages"][-1], "tool_calls", None) else "tools", ["tools", END])
    b.add_edge("tools", "agent")
    return b.compile()

def call(i, name, **args): return AIMessage(content="", tool_calls=[{"name": name, "args": args, "id": f"c{i}"}])
SCRIPTS = {
    "finishes":           [call(0, "search", query="requests per minute"), call(1, "search", query="ERR_4092 error"), AIMessage(content="Pro allows 600 per minute; ERR_4092 is the limit.")],
    "same call again":    [call(i, "search", query="refunds paid") for i in range(6)],
    "new args, same shape": [call(i, "page", n=i + 1) for i in range(8)],
    "never finishes":     [call(i, "search", query=q) for i, q in enumerate(["requests", "refunds", "error", "logs", "plan", "days", "pro", "limit", "paid"])],
}
print(f"{'scenario':<22}{'stop reason':<16}{'hops':>5}{'messages':>9}  last message")
for name, script in SCRIPTS.items():
    out = build(script).invoke({"messages": [HumanMessage("Answer the support question.")], "hops": 0, "seen": [], "shapes": [], "stop": ""}, {"recursion_limit": 40})
    print(f"{name:<22}{out['stop']:<16}{out['hops']:>5}{len(out['messages']):>9}  {out['messages'][-1].content[:78]}")
```

**Output:**

```text
scenario              stop reason      hops messages  last message
finishes              final_answer        2        6  Pro allows 600 per minute; ERR_4092 is the limit.
same call again       repeated_call       2        6  Stopped (repeated_call). Found so far: ['d3: Refunds are paid within 7 busines
new args, same shape  no_progress         3        8  Stopped (no_progress). Found so far: ['page 1: no more results', 'page 2: no m
never finishes        max_hops            6       14  Stopped (max_hops). Found so far: ['d1: The Brindle API allows 600 requests pe
```

The guards live in the `agent` node, because that is where the state and the new call are both visible. **Repeated call**: the canonical form of each call (the name and the arguments as JSON with sorted keys) is kept in the state, and the third identical call is refused (`REPEAT_LIMIT = 2`). **No progress**: each observation is stored with its digits blanked, and three identical shapes in a row end the run; the page-by-page scenario changes its arguments every time, so the repeat guard never fires, but every result reads "page #: no more results". **Hop cap**: the agent with a new query every time and a document found each time stops at 6 hops. Each stop returns a message that says why and what was found, and the `stop` key of the state carries the name. The model is scripted, so these are the guards' behaviours, not the behaviours of any real model. They are the same ideas as the guards of the from-scratch loop in the AI Agents track, rebuilt as graph nodes.

### Program 6: a write-and-critique cycle with three exits

```python
# Program 6: a critique-revise cycle (writer -> critic -> writer ...) with three exits: accepted, plateau, max_rounds.
# The writer and the critic are plain scripted functions (the critic scores a draft by how many of four required points it
# mentions), so the cycle is deterministic. The graph, state and routing are the real framework.
from typing import TypedDict
from langgraph.graph import StateGraph, START, END

POINTS = ["rate limit", "retry", "backoff", "idempotency"]
class State(TypedDict):
    draft: str
    scores: list
    round: int
    stop: str

def make(writer_script):
    def writer(state):
        add = writer_script[min(state["round"], len(writer_script) - 1)]
        return {"draft": (state["draft"] + " " + add).strip(), "round": state["round"] + 1}
    def critic(state):
        score = sum(p in state["draft"].lower() for p in POINTS) / len(POINTS)
        return {"scores": state["scores"] + [score]}
    def route(state):
        s = state["scores"]
        if s[-1] >= 0.75: return "accepted"
        if state["round"] >= 5: return "max_rounds"
        if len(s) >= 3 and s[-1] - s[-3] < 0.05: return "plateau"       # no gain over the last two rounds
        return "writer"
    b = StateGraph(State)
    b.add_node("writer", writer); b.add_node("critic", critic)
    b.add_node("accepted", lambda s: {"stop": "accepted"}); b.add_node("plateau", lambda s: {"stop": "plateau"}); b.add_node("max_rounds", lambda s: {"stop": "max_rounds"})
    b.add_edge(START, "writer"); b.add_edge("writer", "critic")
    b.add_conditional_edges("critic", route, ["writer", "accepted", "plateau", "max_rounds"])
    for n in ("accepted", "plateau", "max_rounds"): b.add_edge(n, END)
    return b.compile()

CASES = {
    "improves each round":  ["Mention the rate limit.", "Retry on 429.", "Use backoff between tries.", "Send an idempotency key."],
    "stops improving":      ["Mention the rate limit.", "Mention the rate limit again.", "Say it once more: rate limit."],
    "improves too slowly":  ["rate limit.", "x.", "retry.", "y.", "z.", "backoff."],
}
print(f"{'case':<22}{'stop':<12}{'rounds':>7}  scores per round")
for name, script in CASES.items():
    out = make(script).invoke({"draft": "", "scores": [], "round": 0, "stop": ""}, {"recursion_limit": 40})
    print(f"{name:<22}{out['stop']:<12}{out['round']:>7}  {out['scores']}")
```

**Output:**

```text
case                  stop         rounds  scores per round
improves each round   accepted          3  [0.25, 0.5, 0.75]
stops improving       plateau           3  [0.25, 0.25, 0.25]
improves too slowly   max_rounds        5  [0.25, 0.25, 0.5, 0.5, 0.5]
```

The critic scores a draft by how many of four required points it mentions, so the score is a number you can compute by hand. Case 1: each revision adds a point, and the third round reaches 0.75 and is accepted. Case 2: the writer keeps repeating the first point, the score stays at 0.25 for three rounds, and the plateau exit fires (no gain over the last two rounds). Case 3: the draft improves, but slowly, and the ceiling of 5 rounds ends it with a score of 0.5. In a real loop the critic is a model and its scores are noisy, so a plateau rule needs a margin; here it is exactly zero because the critic is deterministic. All three exits are nodes that write the name into the state and go to `END`, so the caller can tell them apart.

### Program 7: what a loop costs in tokens

```python
# Program 7: what a cycle costs. Every hop sends the whole message history again. This loop runs H tool calls with a scripted
# model and counts the tokens of the messages handed to the model on every call, with tiktoken's o200k_base encoding.
import json
import tiktoken
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langchain_core.tools import tool
from langgraph.graph import StateGraph, START, MessagesState
from langgraph.prebuilt import ToolNode, tools_condition

enc = tiktoken.get_encoding("o200k_base")
def tokens(messages):                                            # role + content + tool calls, as plain text (an estimate of what is sent)
    return sum(len(enc.encode(f"{m.type}: {m.content} {json.dumps(getattr(m, 'tool_calls', []))}")) for m in messages)

@tool
def fetch(i: int) -> str:
    """Return a paragraph of fixed length for item i."""
    return f"Item {i}: " + "the quick brown fox jumps over the lazy dog " * 8

class State(MessagesState):
    sent: int

def run(H):
    script = [AIMessage(content="", tool_calls=[{"name": "fetch", "args": {"i": i}, "id": f"c{i}"}]) for i in range(H)] + [AIMessage(content="done")]
    model = GenericFakeChatModel(messages=iter(script))
    def agent(state):
        return {"messages": [model.invoke(state["messages"])], "sent": state.get("sent", 0) + tokens(state["messages"])}
    b = StateGraph(State)
    b.add_node("agent", agent); b.add_node("tools", ToolNode([fetch]))
    b.add_edge(START, "agent"); b.add_conditional_edges("agent", tools_condition); b.add_edge("tools", "agent")
    out = b.compile().invoke({"messages": [HumanMessage("Fetch every item.")], "sent": 0}, {"recursion_limit": 2 * H + 5})
    return out, tokens(out["messages"])

print(f"{'hops H':>7} {'tokens sent in total':>21} {'tokens in the final history':>28} {'sent / history':>15}")
rows = {}
for H in (1, 5, 10, 20, 40):
    out, final = run(H)
    rows[H] = (out["sent"], final)
    print(f"{H:>7} {out['sent']:>21} {final:>28} {out['sent'] / final:>15.1f}")
S = tokens([HumanMessage("Fetch every item.")])
d = (rows[40][1] - S) / 40
print(f"\nmeasured: question S = {S} tokens, each hop adds d = {d:.1f} tokens")
print("formula n*S + d*n*(n-1)/2 with n = H + 1 model calls:")
for H in (5, 10, 20, 40):
    n = H + 1
    print(f"  H = {H:>2}: {n * S + d * n * (n - 1) / 2:>9.0f}   (measured {rows[H][0]})")

n = 10_007 // 2                                                  # model calls if the default limit of 10,007 node runs were used up (half are agent runs)
print(f"\nextrapolation, not a run: {n} model calls at d = {d:.1f} would send about {n * S + d * n * (n - 1) / 2:,.0f} tokens in total,")
print(f"and the history of the last call alone would be about {S + d * n:,.0f} tokens")
```

**Output:**

```text
 hops H  tokens sent in total  tokens in the final history  sent / history
      1                   127                          124             1.0
      5                  1737                          576             3.0
     10                  6292                         1141             5.5
     20                 23877                         2271            10.5
     40                 92947                         4531            20.5

measured: question S = 7 tokens, each hop adds d = 113.1 tokens
formula n*S + d*n*(n-1)/2 with n = H + 1 model calls:
  H =  5:      1738   (measured 1737)
  H = 10:      6298   (measured 6292)
  H = 20:     23898   (measured 23877)
  H = 40:     93029   (measured 92947)

extrapolation, not a run: 5003 model calls at d = 113.1 would send about 1,415,199,110 tokens in total,
and the history of the last call alone would be about 565,846 tokens
```

The agent node counts the tokens of the messages it hands to the model, on every call. The total grows with the square of the number of hops while the history grows linearly: at 40 hops the loop sent 92,947 tokens although its final history is 4,531 tokens, a factor of 20.5. The fit of $nS + d\,n(n-1)/2$ with the measured $S = 7$ and $d = 113.1$ is within 0.1 percent. The last two lines are an **extrapolation, not a run**: if the default limit were used up, about 5,000 model calls would send about 1.4 billion tokens in total, and the final call alone would carry a history of about 566,000 tokens. A history that long does not fit the context window of any model I would name here, so a real loop ends with a context-length error long before the framework's ceiling. The ceiling is not a guard.

### Program 8: reading the step counter, and a mistake with the config

```python
# Program 8: reading the step counter from a node, and a common mistake: recursion_limit placed under "configurable".
from typing import TypedDict
from langgraph.graph import StateGraph, START
from langgraph.errors import GraphRecursionError

class State(TypedDict):
    n: int

steps = []
def spin(state, config):                                           # a node may take the run config as its second argument
    steps.append(config["metadata"]["langgraph_step"])
    return {"n": state["n"] + 1}

b = StateGraph(State)
b.add_node("spin", spin)
b.add_edge(START, "spin"); b.add_edge("spin", "spin")             # a one-node cycle
g = b.compile()

for label, config in (("top level key", {"recursion_limit": 6}), ("under configurable", {"configurable": {"recursion_limit": 6}})):
    steps.clear()
    try:
        g.invoke({"n": 0}, config)
    except GraphRecursionError as e:
        print(f"{label:<20} -> {str(e).split(' reached')[0]}; node runs: {len(steps)}; langgraph_step seen: {steps[:6]}{' ...' if len(steps) > 6 else ''}")
```

**Output:**

```text
top level key        -> Recursion limit of 6; node runs: 6; langgraph_step seen: [1, 2, 3, 4, 5, 6]
under configurable   -> Recursion limit of 10007; node runs: 10007; langgraph_step seen: [1, 2, 3, 4, 5, 6] ...
```

A node can take the run config as a second argument, and `config["metadata"]["langgraph_step"]` is the number of the current super-step (the docs' control-flow page shows the same key). The second line is a mistake that is easy to make: the Graph API page says `recursion_limit` is a top-level config key, "not under `configurable`", and the run confirms it: placed under `configurable` the limit was ignored and the loop ran the default 10,007 node runs.

---

## 5. Practical CLI Workflows: Watching a Loop From the Outside

These ran in the same environment on 2026-12-28.

**The installed versions** (the default limit differs between versions, so print them first):

```text
langchain                   1.7.1
langchain-core              1.9.7
langgraph                   1.3.6
langgraph-checkpoint        4.4.2
langgraph-prebuilt          1.2.0
tiktoken                    0.14.0
```

**Change the default for a whole process with an environment variable.** The Graph API page names `LANGGRAPH_DEFAULT_RECURSION_LIMIT`. This is a useful safety net in a test run or a worker: a runaway graph fails in a few steps instead of in thousands. It does not replace a limit calculated from the loop, because the right value is a property of each graph:

```text
$ LANGGRAPH_DEFAULT_RECURSION_LIMIT=6 python cli1.py
LANGGRAPH_DEFAULT_RECURSION_LIMIT = 6
Recursion limit of 6 reached without hitting a stop condition. You can increase the limit by setting the `recursion_limit` config key.
$ python cli1.py
LANGGRAPH_DEFAULT_RECURSION_LIMIT = None
Recursion limit of 10007 reached without hitting a stop condition. You can increase the limit by setting the `recursion_limit` config key.
```

**Watch the steps climb.** `stream_mode="debug"` emits an event per task and per task result with the super-step number; the exception arrives after the last result. When a production loop hits the limit, this is how you reproduce it with a small limit and read the sequence of node names:

```python
# watch a loop climb and fall: stream_mode="debug" gives the super-step of every node run; the error arrives after the last one
from typing import TypedDict
from langgraph.graph import StateGraph, START
from langgraph.errors import GraphRecursionError
class State(TypedDict):
    n: int
b = StateGraph(State)
b.add_node("agent", lambda s: {"n": s["n"] + 1}); b.add_node("tools", lambda s: {"n": s["n"] + 1})
b.add_edge(START, "agent"); b.add_edge("agent", "tools"); b.add_edge("tools", "agent")
g = b.compile()
try:
    for ev in g.stream({"n": 0}, {"recursion_limit": 5}, stream_mode="debug"):
        if ev["type"] == "task_result":
            print(f"step {ev['step']}: {ev['payload']['name']:<6} wrote {ev['payload']['result']}")
except GraphRecursionError as e:
    print("raised after the last step:", type(e).__name__)
```

**Output:**

```text
step 1: agent  wrote {'n': 1}
step 2: tools  wrote {'n': 2}
step 3: agent  wrote {'n': 3}
step 4: tools  wrote {'n': 4}
step 5: agent  wrote {'n': 5}
raised after the last step: GraphRecursionError
```

**Draw the loop.** `get_graph().draw_mermaid()` gives the structure of the guarded loop of Program 5. The cycle is the pair `agent --> tools` and `tools --> agent`; the dotted edges out of `agent` are the conditional exits:

```python
# the guarded loop of Program 5 as a picture: the cycle is the pair of edges agent -> tools and tools -> agent
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p5_guards as p
print(p.build(p.SCRIPTS["finishes"]).get_graph().draw_mermaid(with_styles=False))
```

**Output:**

```text
graph TD;
	__start__ --> agent;
	agent -.-> __end__;
	agent -.-> tools;
	tools --> agent;
```

---

## 6. Going Deeper: Reactive Versus Proactive, and What to Count

**Two ways to meet the limit.** The control-flow page of the docs (opened 2026-12-28) separates a *reactive* approach, catching `GraphRecursionError` outside the graph and stopping, from a *proactive* one, where a node reads `RemainingSteps` and routes to a completion node. Programs 3 and 4 are one each. The proactive one keeps the run inside the graph (so its steps appear in the stream and its answer is a normal state), the reactive one is the last resort at the service boundary. Use both: the soft landing for the normal "ran out of steps" case, and the `except` for the case where a node failed to notice.

**Counting hops is not the same as counting steps.** The limit counts super-steps; your guard may count hops (model calls). In Program 5 the hop cap of 6 corresponds to 13 super-steps (7 agent runs and 6 tool runs). A guard in the state is easier to reason about, and it travels with the thread: with a checkpointer (Lesson 15) a resumed run keeps its hop count, while a limit passed in the config applies to each `invoke`. I did not test how the limit behaves across a resumed run; check it before relying on either.

**Loops with several nodes per hop.** If a hop is `plan -> act -> observe`, each hop costs 3 super-steps and the formula becomes $r = 3k + \ldots$; the rule to carry over is "the limit is one more than the node runs", not the particular $2k + 2$. When two nodes run in the same super-step (Lesson 13), they count once.

**What a plateau rule needs.** Program 6's plateau rule compares the last score with the one two rounds before. With a noisy model as critic you would also compare a window and require a margin, and you would log every score: a loop that "plateaus" at 0.5 on half of your inputs is telling you about the critic or the writer, not about the guard.

**Small models in the loop.** I did not run a real local model in these loops: the lesson is about the graph's control flow, which does not depend on who writes the tool calls, and the scripted model makes every number reproducible. The effect of a real small model (the repeated calls, the narrated tool calls) is measured in the AI Agents track, Lesson 07, for a loop built from scratch.

**What I did not verify.** How `recursion_limit` interacts with subgraphs (whether a subgraph's steps count against the parent's limit), and the `langgraph_step` value inside a subgraph. Both are questions for the docs and a small experiment before you rely on a budget across graph boundaries.

---

## 7. Hands-On Lab: Set the Limit, Land Softly, Spend a Budget

**Goal:** compute and check a limit for a known loop, see a guard that is too strict, pick a hop count from a token budget, and read what survives the error. Save Programs 2, 4, 5 and 7 as `p2_minr.py`, `p4_boundary.py`, `p5_guards.py` and `p7_tokens.py` in one folder; each script below imports from them.

### Step 1: the limit for three tool calls

```python
# Lab step 1: set the limit for a known budget. Save Program 2 as p2_minr.py. A budget of 3 tool calls: is 2*3+2 = 8 enough, and is 7?
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p2_minr as p
from langchain_core.messages import HumanMessage
from langgraph.errors import GraphRecursionError
for limit in (7, 8):
    try:
        out = p.build(3).invoke({"messages": [HumanMessage("go")]}, {"recursion_limit": limit})
        print(f"recursion_limit={limit}: finished, last message {out['messages'][-1].content!r}")
    except GraphRecursionError:
        print(f"recursion_limit={limit}: GraphRecursionError")
```

**Output:**

```text
recursion_limit=7: GraphRecursionError
recursion_limit=8: finished, last message 'done'
```

Seven node runs need a limit of 8: at 7 the run fails on its last step. This is the smallest-limit rule applied to a number you chose.

### Step 2: a guard can be wrong

```python
# Lab step 2: a guard can be wrong. Save Program 5 as p5_guards.py. Three searches find nothing, the fourth finds the answer.
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p5_guards as p
from langchain_core.messages import AIMessage, HumanMessage
script = [p.call(0, "search", query="zzz one"), p.call(1, "search", query="zzz two"), p.call(2, "search", query="zzz three"),
          p.call(3, "search", query="refunds paid"), AIMessage(content="Refunds are paid within 7 business days.")]
print(f"{'STALL_LIMIT':>12} {'stop reason':<14} last message")
for limit in (3, 4, 5):
    p.STALL_LIMIT = limit
    out = p.build(list(script)).invoke({"messages": [HumanMessage("When are refunds paid?")], "hops": 0, "seen": [], "shapes": [], "stop": ""}, {"recursion_limit": 40})
    print(f"{limit:>12} {out['stop']:<14} {out['messages'][-1].content[:60]}")
```

**Output:**

```text
 STALL_LIMIT stop reason    last message
           3 no_progress    Stopped (no_progress). Found so far: ['no results', 'no resu
           4 final_answer   Refunds are paid within 7 business days.
           5 final_answer   Refunds are paid within 7 business days.
```

The documents are searched four times; the first three queries find nothing and the fourth finds the answer. With `STALL_LIMIT = 3` the no-progress guard stopped the run one step before it would have succeeded; with 4 or 5 the run finished. This is the cost of a detector: a limit that is too tight kills a run that was one step from the answer. Choose the limit from the number of empty steps your *successful* runs contain, not from the runs that failed.

### Step 3: a token budget

```python
# Lab step 3: a token budget. Save Program 7 as p7_tokens.py. What is the largest number of hops H whose total tokens sent stay under 20,000?
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p7_tokens as p
best = 0
for H in range(1, 30):
    out, final = p.run(H)
    if out["sent"] <= 20000: best = H
    else: break
print("largest H under 20,000 tokens sent:", best)
print("H =", best, "->", p.run(best)[0]["sent"], "tokens;  H =", best + 1, "->", p.run(best + 1)[0]["sent"], "tokens")
```

**Output:**

```text
largest H under 20,000 tokens sent: 18
H = 18 -> 19456 tokens;  H = 19 -> 21610 tokens
```

The largest number of hops under 20,000 tokens sent is 18. A hop cap in the state set to the value this calculation gives, with a measured $d$ for your own tools, protects the budget; the recursion limit cannot, because 18 hops is 38 super-steps and the limit would not fire until 10,007.

### Step 4: what survives the error

```python
# Lab step 4: the service boundary. Save Program 4 as p4_boundary.py (it prints one line on import; that is fine).
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p4_boundary as p
from langgraph.errors import GraphRecursionError
for limit in (3, 8, 15):
    config = {"configurable": {"thread_id": f"t{limit}"}, "recursion_limit": limit}
    try:
        p.graph.invoke({"findings": []}, config)
    except GraphRecursionError:
        snap = p.graph.get_state(config)
        print(f"limit {limit:>2}: {len(snap.values['findings'])} findings kept, next node to run: {snap.next}")
```

**Output:**

```text
limit  3: 2 findings kept, next node to run: ('check',)
limit  8: 4 findings kept, next node to run: ('search',)
limit 15: 8 findings kept, next node to run: ('check',)
```

With a limit of 3 two findings were kept and the next node to run was `check`; with 8, four findings and `search` next; with 15, eight findings. The state at the moment of the error is the last committed super-step: the framework keeps what finished, and `next` says what would have run. This is what a partial result at the service boundary is made of.

### Change one thing and predict

The limit is 10 and the agent-and-tools loop is that of Program 2. **How many tool calls can the model make and still produce its answer?** Predict before opening the answer.

<details>
<summary>Answer</summary>

Four. The smallest limit for $k$ tool calls is $2k + 2$, so 10 allows $k = 4$ and not $k = 5$:

```python
# Change-one-thing: the limit is 10 and the agent/tools loop is the one of Program 2 (save it as p2_minr.py). How many tool calls can the model make and still answer?
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p2_minr as p
from langchain_core.messages import HumanMessage
from langgraph.errors import GraphRecursionError
for k in (3, 4, 5):
    try:
        p.build(k).invoke({"messages": [HumanMessage("go")]}, {"recursion_limit": 10}); print(f"k={k}: answered")
    except GraphRecursionError:
        print(f"k={k}: GraphRecursionError")
```

**Output:**

```text
k=3: answered
k=4: answered
k=5: GraphRecursionError
```
</details>

### Stretch

Make the plateau rule of Program 6 tolerant of noise: stop only when the best score of the last three rounds is no better than the best score before them. Then write two scripted score sequences, one that your rule must stop and one that it must let finish. No solution is given.

### What you should have noticed

- On langgraph 1.3.6 the default limit is 10,007, not 25, and the limit counts super-steps: a run needing $r$ node runs needs a limit of $r + 1$.
- A node that writes the final answer must run with `remaining_steps` of at least 1, or the run still fails.
- The guards of Program 5 and the exits of Program 6 each end the run with a name and a partial result; the bare exception ends it with nothing.
- A detector that is too strict ends successful runs (Step 2), and one that is too loose lets a loop run on.
- Total tokens sent grow with the square of the hops (20 times the history at 40 hops), so a budget in tokens, not the limit, is what keeps a loop affordable.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The logs show GraphRecursionError for some requests.</b></summary>

**Situation.** A few requests end with `Recursion limit of N reached without hitting a stop condition`.

**Question.** Is it a runaway loop or a legitimate long run, and what do you check?

**Answer.** Reproduce one with `stream_mode="debug"` and read the node names by step. A runaway shows the same pair of nodes repeating with the same call arguments (the canonical-form check of Program 5 would have caught it); a legitimate run shows different arguments and growing results. Compare $N$ with $2M + 2$ for the number of tool calls $M$ you meant to allow: if $N$ is 10,007 you never set a limit. A pass is a limit that matches the design and a stop reason in the state; a fail is a bare exception or a limit that someone raised until the error went away.
</details>

<details>
<summary><b>Checkpoint 2: Runs that hit the cap return an apology with no content.</b></summary>

**Situation.** The loop ends by the hop cap or the limit, and the user sees a fixed message although the run had found most of what was asked.

**Question.** What is missing, and how do you test the fix?

**Answer.** A route that writes an answer from the state before the end (Program 3) and a handler for the exception that reads the saved state (Program 4). Test with a scripted model that never stops, as in Program 3: the run must return a message that lists what was found, the stop reason must be in the state, and the message must say it is partial. Also run it with a limit one step too small, as in the threshold table: if the final-answer node runs with `remaining_steps` of 0, the run still fails.
</details>

<details>
<summary><b>Checkpoint 3: The cost per request grows faster than the number of steps.</b></summary>

**Situation.** Requests with twice as many hops cost four times as much.

**Question.** How do you confirm the cause and what do you change?

**Answer.** Count the tokens handed to the model on each call (the counter of Program 7) and compare the total with $nS + d\,n(n-1)/2$ using your measured $S$ and $d$; if the fit is close, the cost is the re-sent history. The fix is on $d$ (shorten what each hop adds: cap observations, summarise old tool results) or on the number of hops (a cap in the state from the budget, Lab step 3). A pass is a measured total within a few percent of the formula and a hop cap computed from it.
</details>

---

## Key takeaways

- **What stops a LangGraph cycle?** Only what you add, and then the recursion limit: on langgraph 1.3.6 the default limit is 10,007 super-steps (the older lesson said 25, which is wrong for this version), a ceiling far beyond any context window.
- **What does the recursion limit count?** Super-steps, which are node runs in a one-node-per-step loop, and the smallest limit that lets a run finish is the node runs plus one: $2k + 2$ for $k$ tool calls in an agent-and-tools loop.
- **How does a run end with an answer instead of an exception?** A node reads `remaining_steps` (a `RemainingSteps` key in the state) and writes the final answer from what it has; it must run with a value of at least 1.
- **What is left after `GraphRecursionError`?** With a checkpointer, `get_state(config)` gives the last committed state and `next` names the node that would have run; without one, nothing.
- **Which guards belong in the state?** A hop count, the canonical form of each call (repeats), the shape of each observation with digits blanked (no progress), each ending the run with a named stop reason and a partial message.
- **What stops a write-and-critique loop?** Three exits: a good-enough score, a plateau in the scores, and a maximum number of rounds, each a node that writes its name into the state.
- **What does a loop cost?** About $nS + d\,n(n-1)/2$ tokens for $n$ model calls: at 40 hops the measured total was 92,947 tokens for a final history of 4,531, so a token budget gives a hop cap and the limit does not.
- **Where does `recursion_limit` go?** In the top level of the config, not under `configurable`; placed there it was ignored and the run used the default.

## Glossary: terms in one line

- **cycle**: a path in the graph that returns to a node it has already run, such as `agent -> tools -> agent`.
- **super-step**: one round of the graph in which the due nodes run and their updates are merged.
- **recursion limit**: the config key that caps the super-steps of one run; exceeding it raises `GraphRecursionError`.
- **RemainingSteps**: a managed value, Python only, filled with the number of super-steps left before the limit.
- **soft landing**: ending a run with a final answer before the limit, by reading the remaining steps.
- **stop reason**: the name of the exit a run took, such as `repeated_call`, `no_progress`, `max_hops` or `plateau`.
- **canonical form**: a fixed spelling of a call (name and sorted-key JSON arguments) so equal calls compare equal.
- **plateau**: scores that have stopped improving over the last rounds, used as an exit of a critique loop.
- **hop**: one round of model call plus tool run in an agent loop.
- **token budget**: the largest total number of tokens a run may send, which with a measured per-hop cost gives a hop cap.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-28.

- [Graph API overview (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/graph-api) - the recursion limit section: the default of 10,007 since 1.1.4, `GraphRecursionError`, `LANGGRAPH_DEFAULT_RECURSION_LIMIT`, and `recursion_limit` as a top-level key.
- [Control flow with the graph API (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/graph-api-control-flow) - imposing a recursion limit, reading `langgraph_step` from the run metadata, `RemainingSteps` and the reactive versus proactive handling.
- [GRAPH_RECURSION_LIMIT (LangGraph error reference)](https://docs.langchain.com/oss/python/langgraph/errors/GRAPH_RECURSION_LIMIT) - the cause (often an infinite loop) and the two fixes (check the cycle, or raise the limit when the graph is legitimately long).
- [tiktoken (OpenAI, on GitHub)](https://github.com/openai/tiktoken) - the tokenizer package behind Program 7; the `o200k_base` encoding was loaded from the installed package.
- Related lessons: [LangGraph: Edges and Conditional Routing](../13-langgraph-edges-and-conditional-routing/README.md), [Checkpointing and Persistence](../15-checkpointing-and-persistence/README.md) and, for the from-scratch version of these guards, [The Agent Loop: Termination and Limits](../../10-ai-agents/07-the-agent-loop-termination-and-limits/README.md).

---

## Next

Continue to **[15-checkpointing-and-persistence](../15-checkpointing-and-persistence/README.md)**: how a graph saves the state of every super-step, so that a run can be resumed, inspected and rewound.
