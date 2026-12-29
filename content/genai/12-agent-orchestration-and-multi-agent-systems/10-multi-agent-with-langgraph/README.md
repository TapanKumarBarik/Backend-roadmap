# Multi-Agent With LangGraph

> **Prerequisites:** [The Supervisor Pattern](../03-the-supervisor-pattern/README.md), [Swarm and Handoff Patterns](../05-swarm-and-handoff-patterns/README.md), [LangGraph State and Nodes](../../11-langchain-and-langgraph/12-langgraph-state-and-nodes/README.md), and [Checkpointing and Persistence](../../11-langchain-and-langgraph/15-checkpointing-and-persistence/README.md).
> **Difficulty**: Advanced | **Estimated Time**: 95m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Multi-Agent LangGraph:**
> **A multi-agent graph is a state machine whose agents only talk through state: decide what each agent is allowed to see, what it hands back, and when the run must stop, and write those three as code.** On LangGraph 1.3.6 the measured differences are large. A specialist run in its own subgraph handed the next agent 43 tokens instead of 7,918, but the bulky scratch was still stored in the checkpoints (only 1.4 times smaller) until the subgraph was compiled with `checkpointer=False` (93 times smaller). Two peers that hand a request back and forth ran 10,007 steps before the framework stopped them, and a four-handoff counter stopped them after four. And a real 0.5B model asked to pick the next worker got it right on 11 of 24 requests.

---

After this lesson you can build, run and measure the multi-agent shapes of LangGraph 1.3.6 yourself, without a key: a supervisor that routes with `Command(goto=...)`, specialists written as subgraphs with a private scratch space, peers that hand off with `Command(goto=..., graph=Command.PARENT)`, an orchestrator that fans out with `Send`, the prebuilt `create_supervisor` and `create_swarm` helpers, and a human approval step inside a subgraph. You can say what each costs: the next agent read **7,918 tokens** from a flat message list and **43** from a subgraph summary, and stored checkpoints went from 57,465 bytes to 40,096 (subgraph inherits the saver) to **621** (`checkpointer=False`). You can show that the default recursion limit is **10,007 super-steps**, not 25, the figure an earlier version of this lesson gave (documented and measured), so that a ping-pong between two agents is a long, expensive loop and not a quick error, and stop it with a handoff counter in state (the guarded run ended after 4 handoffs with an escalation). You can fan out to a run-time number of workers (8 workers of 100 ms took **105 ms**, and **407 ms** with `max_concurrency=2`) and see the case that skips the join (0 items). You can read the message list a supervisor produces under three settings (865, 99 and 51 tokens), and show that a swarm forgets the active agent without a checkpointer. You can pause inside a subgraph, resume, and find the two surprises that come with it: code before `interrupt()` runs twice (two notices in the outbox), and a shared list key with `operator.add` duplicates entries (`triage` appeared twice). And you can measure the routing quality of the model you plan to put in the supervisor seat: **11 of 24** for Qwen2.5-0.5B-Instruct and **15 of 24** for Qwen2.5-1.5B-Instruct, with no examples in the prompt, plus a guard that sends any non-worker output to a person. The code ran on **Python 3.12.14 with langgraph 1.3.6, langgraph-prebuilt 1.2.0, langgraph-supervisor 0.0.31, langgraph-swarm 0.1.0, langchain 1.7.1, langchain-core 1.9.8, tiktoken 0.14.0, torch 2.16.0 (CPU) and transformers 5.27.1** on 2026-12-29. No key, no hosted model. Tracing was switched off (`LANGSMITH_TRACING=false` and `LANGCHAIN_TRACING_V2=false`, set before the imports); a search of the installed `langgraph`, `langchain`, `langchain_core`, `langgraph_supervisor` and `langgraph_swarm` packages for the words telemetry, posthog, mixpanel and segment found nothing.

## 1. The question this lesson answers

The earlier lessons of this track described patterns with their names: a supervisor that routes work to specialists, a swarm of peers that hand work to each other, hierarchical teams, parallel workers. LangGraph is the framework this site uses for them, and it makes one choice that shapes every pattern: **agents communicate only through state, and control moves along edges that can be decided at run time.** That gives two powerful primitives. A node can return a `Command` that updates state and names the next node in one step. A router can return `Send` objects that start the same node once per item, with a per-item input. Everything else (supervisors, swarms, teams, human approval) is built from those two, plus subgraphs for isolation and a checkpointer for pause and resume.

The question is: **when you build a multi-agent system on LangGraph, what do the primitives do exactly, what do they cost, and where do they go wrong?** Five things are measured in this lesson: the cost of sharing one message list against giving each specialist a private subgraph (reading and storage); the cost of a handoff loop and the guard that stops it; the behaviour of fan-out when the number of workers is only known at run time; what the prebuilt supervisor and swarm packages actually put in the message list; and the two surprises of pausing inside a subgraph. A sixth is the one a framework cannot give you, whether the model in the router seat can route.

A note on what is current. I opened the LangChain and LangGraph documentation this session (listed at the end). Three facts there changed what an older version of this lesson said. The LangChain multi-agent guide now names five patterns, **subagents, handoffs, skills, router and custom workflow**, and does not use the words supervisor or swarm; subagents-as-tools is the closest to a supervisor and handoffs to a swarm. The README of `langgraph-supervisor` says "We now recommend using the supervisor pattern directly via tools rather than this library for most use cases", while the package still works and is measured in Program 4. And `create_react_agent` has moved: the installed version warns that it "has been moved to `langchain.agents`" and tells you to use `create_agent`; it is deprecated in LangGraph V1.0 and to be removed in V2.0. The programs here use `create_agent`.

Everything is built from scripted pieces and constructed data, so the loop and the framework are the subject: scripted chat models (a function that returns the next message) stand in for the model wherever the lesson is about wiring, and a real small model appears only in Program 6, where the model's quality is the question. Nothing comes from a real company or incident. The earlier version contained a post-mortem about a swarm that looped to a stated number of tokens and a stated checkpoint size; it described no documented event and has been removed.

---

## 2. Visual Mental Models

### Two ways to give control to another agent

```mermaid
flowchart TD
    U["User request"] --> S["Supervisor"]
    S -- calls as a tool, gets an answer back --> W["Specialist"]
    W -- result returns to the supervisor --> S
    S -- final answer --> O["User"]
```

In this shape (subagents as tools, or a supervisor) control always returns to the central agent, and it decides the next step each time. The specialist sees only what it was handed.

```mermaid
flowchart TD
    A["Agent A is active"] -- Command goto B, graph PARENT --> B["Agent B is active"]
    B -- Command goto A --> A
    B -- no handoff --> R["Reply to the user"]
```

In the handoff shape (a swarm) there is no central agent: the active agent is a variable in state, an agent's handoff tool changes it, and the next turn starts at whoever is active. Program 2 builds this by hand, and Program 4 uses the prebuilt version.

### A subgraph as a private room

```mermaid
flowchart TD
    P["Parent state: summaries"] --> X["Wrapper node maps state in"]
    X --> G["Subgraph: fetch writes scratch, write writes summary"]
    G --> Y["Wrapper node maps only the summary out"]
    Y --> P
```

The bulky tool payload lives in the subgraph's own state (`scratch`). The parent never sees it, so the next agent never reads it. Whether the saver stores it is a separate setting, and Program 1 measures both.

### Pausing inside a subgraph

```mermaid
flowchart TD
    R1["Run starts: triage, then the team subgraph"] --> I["Node calls interrupt: the whole run pauses"]
    I --> H["A person answers"]
    H --> R2["Resume: the same node runs again from its first line"]
```

The last box is the one that surprises people, and Program 5 shows it with a fake outbox.

---

## 3. Worked Example: A Handoff, a Loop and a Fan-Out by Hand

This is a constructed example; Programs 2 to 4 run it.

**A handoff as messages.** An agent hands off by calling a handoff tool. For the history to stay valid, the model API expects every tool call to be answered by a tool result, so a handoff leaves two messages behind: the assistant message that holds the tool call, and a tool message that says the transfer happened. The LangChain handoffs page says so directly: "LLMs expect tool calls to be paired with their responses", and without the pairing "the receiving agent will see an incomplete conversation." In Program 4 each transfer appears as exactly that pair (`ai:supervisor` then `tool:transfer_to_research_expert`).

**A loop by hand.** Two agents, billing and tech, each decide that the other should take an ambiguous request. Without a guard that is an infinite loop, and the framework's only protection is the recursion limit. With a counter that allows 4 handoffs, trace it: billing runs and hands off (count 1), tech (2), billing (3), tech (4). Billing runs again and sees the count is 4, so it escalates instead of handing off. That is five agent runs and one escalation, six log lines, which is exactly the log Program 2 prints. With the counter at 2 the log has four lines (the Lab step).

**A fan-out by hand.** An orchestrator sends 8 documents to 8 workers that each take 100 ms. If they all run at once the wall time is about 100 ms, and if at most 2 may run at once it takes `8 / 2 = 4` waves of 100 ms, about 400 ms. Program 3 measures 105 ms and 407 ms. If the orchestrator finds 0 documents, it sends nothing, and whatever was supposed to run after the workers never runs; that is the edge case in the last row.

---

## 4. Runnable Python Example: Six Programs

Programs 1 to 5 use scripted nodes and a scripted chat model, and need no model download. Program 6 loads two local models. Install into a virtual environment, never the system Python:

```bash
python -m venv .venv
source .venv/bin/activate            # on Windows: .venv\Scripts\activate
pip install langgraph langchain langgraph-supervisor langgraph-swarm tiktoken
pip install torch transformers       # Program 6 only
```

### Program 1: one flat list, or one private subgraph per specialist

Three specialists each fetch a bulky tool payload (60, 45 and 80 constructed JSON rows) and then write a one-line summary. In design A they all append to one flat message list. In design B each is a compiled subgraph whose bulky result lives in a private `scratch` key; a wrapper node in the parent runs it and copies only the summary back. The program measures what the next agent reads, with `tiktoken` (`cl100k_base`), and the bytes the checkpointer stored, in **every namespace** (the parent and each subgraph), for three configurations: flat, subgraphs that inherit the parent's saver (the default), and subgraphs compiled with `checkpointer=False`.

```python
# Program 1 (lesson 10): one flat message list vs one private subgraph per specialist. Real LangGraph, scripted workers (no model).
# Three specialists each fetch a bulky tool payload (constructed JSON rows) and then write a one-line summary. What does the NEXT agent read, and how big are the saved checkpoints?
import os; os.environ["LANGSMITH_TRACING"] = "false"; os.environ["LANGCHAIN_TRACING_V2"] = "false"
import importlib.metadata as md, json, operator, warnings; warnings.simplefilter("ignore")
from typing import Annotated, TypedDict
import tiktoken
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.checkpoint.serde.jsonplus import JsonPlusSerializer
enc = tiktoken.get_encoding("cl100k_base"); T = lambda s: len(enc.encode(s))
print("langgraph", md.version("langgraph"), "| tiktoken", md.version("tiktoken"))
def payload(kind, n):                                     # a constructed tool result: n rows of JSON
    return json.dumps([{"id": i, "kind": kind, "amount": 100 + 7 * i, "note": f"row {i} of the {kind} table", "flags": ["a", "b"]} for i in range(n)])
SPECIALISTS = [("billing", 60, "Invoice 881 is eligible for a 450 refund."), ("policy", 45, "Policy allows refunds within 30 days."), ("history", 80, "Customer has 2 earlier refunds.")]
# ---- design A: one flat list of messages, every tool payload is appended to it
class Flat(TypedDict): messages: Annotated[list, operator.add]
def flat_worker(name, rows, summary):
    def node(s): return {"messages": [{"role": "tool", "name": name, "content": payload(name, rows)}, {"role": "assistant", "name": name, "content": summary}]}
    return node
def responder(s): return {"messages": [{"role": "assistant", "name": "responder", "content": "Refund approved."}]}
g = StateGraph(Flat)
for name, rows, summary in SPECIALISTS: g.add_node(name, flat_worker(name, rows, summary))
g.add_node("responder", responder)
g.add_edge(START, "billing"); g.add_edge("billing", "policy"); g.add_edge("policy", "history"); g.add_edge("history", "responder"); g.add_edge("responder", END)
flat = g.compile(checkpointer=InMemorySaver())
# ---- design B: each specialist is its own compiled subgraph with a PRIVATE scratch key; the parent keeps only the summary
class Private(TypedDict, total=False): task: str; scratch: str; summary: str
def make_team(name, rows, summary, ckpt=None):
    t = StateGraph(Private)
    t.add_node("fetch", lambda s: {"scratch": payload(name, rows)})                      # the bulky payload lives only here
    t.add_node("write", lambda s: {"summary": summary})
    t.add_edge(START, "fetch"); t.add_edge("fetch", "write"); t.add_edge("write", END)
    return t.compile(checkpointer=ckpt)                  # None: inherit the parent's checkpointer (the default). False: this subgraph is never checkpointed.
class Parent(TypedDict): summaries: Annotated[list, operator.add]
def wrapper(name, team):
    def node(s): return {"summaries": [f"{name}: " + team.invoke({"task": "refund O-77"})["summary"]]}   # map in, run, map out: only the summary comes back
    return node
def build_parent(ckpt):
    p = StateGraph(Parent)
    for name, rows, summary in SPECIALISTS: p.add_node(name, wrapper(name, make_team(name, rows, summary, ckpt)))
    p.add_node("responder", lambda s: {"summaries": ["responder: Refund approved."]})
    p.add_edge(START, "billing"); p.add_edge("billing", "policy"); p.add_edge("policy", "history"); p.add_edge("history", "responder"); p.add_edge("responder", END)
    return p.compile(checkpointer=InMemorySaver())
iso, iso_off = build_parent(None), build_parent(False)
ser = JsonPlusSerializer()
def stored_bytes(app, thread):                              # bytes of state saved for the thread, in EVERY namespace (the parent and each subgraph)
    saver = app.checkpointer; total = 0; spaces = 0
    for ns in saver.storage[thread].keys():
        spaces += 1
        for tup in saver.list({"configurable": {"thread_id": thread, "checkpoint_ns": ns}}): total += len(ser.dumps_typed(tup.checkpoint["channel_values"])[1])
    return total, spaces
def report(label, app, key, init):
    cfg = {"configurable": {"thread_id": label}}; out = app.invoke(init, cfg)
    read = T(json.dumps(out[key])); total, spaces = stored_bytes(app, label)
    print(f"{label:<31} next agent reads {read:>6,} tokens | namespaces stored: {spaces} | bytes stored in all of them: {total:>8,}")
    return read, total
a = report("flat list", flat, "messages", {"messages": []})
b = report("subgraphs (inherit saver)", iso, "summaries", {"summaries": []})
c = report("subgraphs (checkpointer=False)", iso_off, "summaries", {"summaries": []})
print(f"reading: {a[0]/b[0]:.0f}x smaller with subgraphs | storage: {a[1]/b[1]:.1f}x smaller if the subgraphs inherit the saver, {a[1]/c[1]:.0f}x smaller with checkpointer=False")
```

```text
langgraph 1.3.6 | tiktoken 0.14.0
flat list                       next agent reads  7,918 tokens | namespaces stored: 1 | bytes stored in all of them:   57,465
subgraphs (inherit saver)       next agent reads     43 tokens | namespaces stored: 4 | bytes stored in all of them:   40,096
subgraphs (checkpointer=False)  next agent reads     43 tokens | namespaces stored: 1 | bytes stored in all of them:      621
reading: 184x smaller with subgraphs | storage: 1.4x smaller if the subgraphs inherit the saver, 93x smaller with checkpointer=False
```

Reading shrank from 7,918 tokens to 43, a factor of 184, in both subgraph designs, because the parent only ever sees the summaries. Storage is where the framework's default matters. With the default setting a subgraph inherits the parent's checkpointer, so its private scratch is saved too, under its own namespace (4 namespaces, one for the parent and three for the teams): total storage was 40,096 bytes against 57,465 for the flat list, only 1.4 times smaller. Compiling the teams with `checkpointer=False` kept 1 namespace and 621 bytes. The documentation page on subgraphs describes the three values of the compile argument (`None` inherits, `True` keeps per-thread state, and `False` is stateless, with no interrupts or durable execution, as the page summarises it), and the trade is real: a stateless subgraph cannot be inspected or resumed from its own checkpoints. Lab step 2 checks the interrupt claim. The payloads are constructed, so the factors are properties of this example (rows per payload against the summary length), not a prediction for your tools.

### Program 2: peers that hand off, with and without a guard

Two peer agents, billing and tech, are written as subgraphs and added to a parent graph. Inside the subgraph, the agent returns `Command(goto=other, update=..., graph=Command.PARENT)`, which tells LangGraph that `goto` names a node of the parent graph, not of the subgraph. The request is ambiguous, so each hands it to the other. Case 1 has no guard. Case 2 keeps a `handoffs` counter in state and sends the request to an `escalate` node when it reaches 4. A last line shows the error when the limit is set explicitly.

```python
# Program 2 (lesson 10): two peer agents that can hand off to each other with Command(goto=..., graph=Command.PARENT), written as subgraphs inside a parent graph.
# Case 1: no guard, the request is ambiguous and each agent thinks the other should take it. Case 2: a handoff counter in state and an escalate node. Scripted agents, real LangGraph.
import os; os.environ["LANGSMITH_TRACING"] = "false"; os.environ["LANGCHAIN_TRACING_V2"] = "false"
import importlib.metadata as md, operator, warnings; warnings.simplefilter("ignore")
from typing import Annotated, Literal, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.types import Command
from langgraph.errors import GraphRecursionError
print("langgraph", md.version("langgraph"))
class S(TypedDict, total=False):
    log: Annotated[list, operator.add]
    handoffs: int
def agent(name, other, guarded):
    def inner(s) -> Command:                                                     # runs INSIDE the subgraph; hands off to a node of the PARENT graph
        n = s.get("handoffs", 0)
        if guarded and n >= 4: return Command(goto="escalate", update={"log": [f"{name}: too many handoffs ({n}), escalating"]}, graph=Command.PARENT)
        return Command(goto=other, update={"log": [f"{name}: this is {other}'s question"], "handoffs": n + 1}, graph=Command.PARENT)
    sub = StateGraph(S); sub.add_node("work", inner); sub.add_edge(START, "work")
    return sub.compile()
def build(guarded):
    g = StateGraph(S)
    g.add_node("billing", agent("billing", "tech", guarded)); g.add_node("tech", agent("tech", "billing", guarded))
    g.add_node("escalate", lambda s: {"log": ["escalate: a person takes it"]})
    g.add_edge(START, "billing"); g.add_edge("escalate", END)
    return g.compile()
try: build(False).invoke({"log": [], "handoffs": 0})
except GraphRecursionError as e: print("unguarded:", type(e).__name__, "|", str(e).splitlines()[0])
# how many agent turns happened before the error? run again and stream the updates
steps = 0
try:
    for chunk in build(False).stream({"log": [], "handoffs": 0}, stream_mode="updates"): steps += 1
except GraphRecursionError: pass
print(f"unguarded: {steps} steps ran before the framework stopped it (default recursion_limit)")
out = build(True).invoke({"log": [], "handoffs": 0})
print("guarded: handoffs =", out["handoffs"], "| log:"); [print("   ", line) for line in out["log"]]
try: build(False).invoke({"log": [], "handoffs": 0}, {"recursion_limit": 6})
except GraphRecursionError as e: print("recursion_limit=6:", str(e).splitlines()[0])
```

```text
langgraph 1.3.6
unguarded: GraphRecursionError | Recursion limit of 10007 reached without hitting a stop condition. You can increase the limit by setting the `recursion_limit` config key.
unguarded: 10007 steps ran before the framework stopped it (default recursion_limit)
guarded: handoffs = 4 | log:
    billing: this is tech's question
    tech: this is billing's question
    billing: this is tech's question
    tech: this is billing's question
    billing: too many handoffs (4), escalating
    escalate: a person takes it
recursion_limit=6: Recursion limit of 6 reached without hitting a stop condition. You can increase the limit by setting the `recursion_limit` config key.
```

Without a guard the run did not fail quickly: **10,007 steps ran** before `GraphRecursionError`, because the default recursion limit in this version is 10,007 super-steps. The configuration page says "Starting in version 1.1.4, the default is 10,007 super-steps. Between 1.0.6 and 1.1.3, the default is 10,000 steps", and that it can be changed with the `LANGGRAPH_DEFAULT_RECURSION_LIMIT` environment variable or with `recursion_limit` as a top-level config key (not under `configurable`). An earlier version of this lesson gave 25; I did not check what earlier releases used, and for this version the documentation and the run agree on 10,007. With a real model in each agent, 10,007 steps is a very large bill and a very long wait, and the framework's error arrives at the end. A limit is a backstop. The guard in state is the control: it stopped the run at 4 handoffs with a log that says why, and the explicit `recursion_limit=6` raised at 6. Note the handoff edges do not appear in the graph's drawing (CLI Step 2), because they are chosen at run time.

### Program 3: fan-out with `Send` when the count is only known at run time

A planner node returns nothing, and a routing function returns one `Send("review", {"doc": d})` per document. Each worker sleeps 100 ms, a stand-in for a tool call. Results merge through an `operator.add` reducer, and a final node counts them. The table varies the number of documents and the `max_concurrency` config.

```python
# Program 3 (lesson 10): orchestrator-worker with Send. The number of workers is decided at run time; each worker gets its own input; results merge through a reducer. Scripted workers that sleep 100 ms (a stand-in for a tool call).
import os; os.environ["LANGSMITH_TRACING"] = "false"; os.environ["LANGCHAIN_TRACING_V2"] = "false"
import importlib.metadata as md, operator, time, warnings; warnings.simplefilter("ignore")
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.types import Send
print("langgraph", md.version("langgraph"))
class S(TypedDict, total=False):
    docs: list
    results: Annotated[list, operator.add]                      # every worker appends one result; the reducer merges them
    summary: str
def plan(s): return {}                                          # a real orchestrator would split the task here
def fan_out(s): return [Send("review", {"doc": d}) for d in s["docs"]]                     # one Send per item: the count is only known now
def review(w):
    time.sleep(0.1); return {"results": [f"{w['doc']}: ok"]}
def combine(s): return {"summary": f"{len(s['results'])} documents reviewed"}
g = StateGraph(S); g.add_node("plan", plan); g.add_node("review", review); g.add_node("combine", combine)
g.add_edge(START, "plan"); g.add_conditional_edges("plan", fan_out, ["review"]); g.add_edge("review", "combine"); g.add_edge("combine", END)
app = g.compile()
def timed(n, cfg=None):
    t0 = time.perf_counter(); out = app.invoke({"docs": [f"doc{i}" for i in range(n)]}, cfg); return out, (time.perf_counter() - t0) * 1000
print(f"{'documents':>9} {'max_concurrency':>16} {'wall ms':>8} {'serial would be':>16}  result")
for n, cfg in ((1, None), (4, None), (8, None), (8, {"max_concurrency": 2}), (0, None)):
    try: out, ms = timed(n, cfg); print(f"{n:>9} {str((cfg or {}).get('max_concurrency', 'default')):>16} {ms:>8.0f} {n*100:>14} ms  {out.get('summary')} {sorted(out.get('results', []))[:2]}")
    except Exception as e: print(f"{n:>9} {str((cfg or {}).get('max_concurrency', 'default')):>16} {'':>8} {'':>16}  {type(e).__name__}: {str(e)[:70]}")
```

```text
langgraph 1.3.6
documents  max_concurrency  wall ms  serial would be  result
        1          default      105            100 ms  1 documents reviewed ['doc0: ok']
        4          default      106            400 ms  4 documents reviewed ['doc0: ok', 'doc1: ok']
        8          default      105            800 ms  8 documents reviewed ['doc0: ok', 'doc1: ok']
        8                2      407            800 ms  8 documents reviewed ['doc0: ok', 'doc1: ok']
        0          default        1              0 ms  None []
```

Wall time did not grow with the number of workers: 1, 4 and 8 workers all took about 105 ms, against 800 ms if the 8 had run one after another. With `max_concurrency` set to 2, the 8 workers ran in four waves and took 407 ms. The page on the graph API says to use `Send` "when you must run the same node once per item, each with its own input, and the item count is only known at runtime". The last row is the edge case: with no documents the routing function returned an empty list, no worker started, the `combine` node that comes after the workers **never ran**, and `summary` was missing from the result (`None`). Whatever follows a fan-out must handle the case of zero items, either with a conditional edge or with a default value in state; otherwise the join is silently skipped.

### Program 4: what the prebuilt supervisor and swarm do

`create_supervisor` from `langgraph-supervisor` builds a supervisor graph around agents you give it; `create_swarm` from `langgraph-swarm` builds peers with handoff tools and an `active_agent` key. Both are run here with a scripted chat model (the file `fakes10.py`, below) so the wiring is exercised and the output is deterministic. Part A compares what the supervisor's final message list holds under `output_mode="full_history"`, the default `last_message`, and `last_message` with `add_handoff_messages=False`. Part B runs two turns of a swarm with and without a checkpointer. The worker agents are built with `create_agent`; their tools return a 40-row constructed payload (`lookup`) and a sum (`add`).

```python
# fakes10.py: a scripted chat model for LangGraph. A policy function looks at the messages and returns the next AIMessage (text or tool calls). No network, no key.
from typing import Any, Callable
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage
from langchain_core.outputs import ChatGeneration, ChatResult
class ScriptedChat(BaseChatModel):
    policy: Any = None
    calls: int = 0
    @property
    def _llm_type(self): return "scripted"
    def bind_tools(self, tools, **kwargs): return self                      # the scripted model already knows which tool to call
    def _generate(self, messages: list[BaseMessage], stop=None, run_manager=None, **kwargs) -> ChatResult:
        self.calls += 1
        return ChatResult(generations=[ChatGeneration(message=self.policy(messages))])
def tool_call(name, args=None, cid="c1"): return AIMessage(content="", tool_calls=[{"name": name, "args": args or {}, "id": cid, "type": "tool_call"}])
```

```python
# Program 4 (lesson 10): the two prebuilt helpers, langgraph-supervisor (create_supervisor) and langgraph-swarm (create_swarm), run with SCRIPTED chat models (no key, no network).
# Part A: what the supervisor's message list contains under three settings. Part B: a swarm remembers the active agent only if it has a checkpointer.
import os; os.environ["LANGSMITH_TRACING"] = "false"; os.environ["LANGCHAIN_TRACING_V2"] = "false"
import importlib.metadata as md, json, warnings; warnings.simplefilter("ignore")
import tiktoken
from langchain.agents import create_agent
from langchain_core.messages import AIMessage
from langchain_core.tools import tool
from langgraph.checkpoint.memory import InMemorySaver
from langgraph_supervisor import create_supervisor
from langgraph_swarm import create_swarm, create_handoff_tool
from fakes10 import ScriptedChat, tool_call
enc = tiktoken.get_encoding("cl100k_base"); T = lambda s: len(enc.encode(s))
print("langgraph", md.version("langgraph"), "| langgraph-supervisor", md.version("langgraph-supervisor"), "| langgraph-swarm", md.version("langgraph-swarm"), "| langchain", md.version("langchain"))
@tool
def lookup(q: str) -> str:
    """Look up rows in a tiny local table."""
    return json.dumps([{"id": i, "q": q, "value": 100 + i} for i in range(40)])          # a bulky constructed result
@tool
def add(a: int, b: int) -> int:
    """Add two integers."""
    return a + b
def worker_policy(tool_name, args, done_text):
    def p(msgs):
        used = any(m.type == "tool" and m.name == tool_name for m in msgs)
        return AIMessage(content=done_text) if used else tool_call(tool_name, args, "w1")
    return p
def sup_policy(msgs):                                                   # route research first, then math, then answer; progress is read from the WORKERS' own messages
    spoke = {m.name for m in msgs if m.type == "ai"}
    if "research_expert" not in spoke: return tool_call("transfer_to_research_expert", {}, "s1")
    if "math_expert" not in spoke: return tool_call("transfer_to_math_expert", {}, "s2")
    return AIMessage(content="Answer: the table has 40 rows and 2 + 3 = 5.")
def build_supervisor(**kw):
    research = create_agent(ScriptedChat(policy=worker_policy("lookup", {"q": "orders"}, "Found 40 rows for orders.")), [lookup], name="research_expert", system_prompt="You are a research expert.")
    math = create_agent(ScriptedChat(policy=worker_policy("add", {"a": 2, "b": 3}, "2 + 3 = 5")), [add], name="math_expert", system_prompt="You are a math expert.")
    return create_supervisor([research, math], model=ScriptedChat(policy=sup_policy), prompt="You manage a research expert and a math expert.", **kw).compile()
print("--- Part A: the supervisor's final message list")
for label, kw in (("output_mode=full_history", {"output_mode": "full_history"}), ("output_mode=last_message (default)", {}), ("last_message + add_handoff_messages=False", {"add_handoff_messages": False})):
    out = build_supervisor(**kw).invoke({"messages": [{"role": "user", "content": "How many order rows, and what is 2 + 3?"}]})
    msgs = out["messages"]; text = json.dumps([str(m.content) for m in msgs])
    print(f"{label:<44} {len(msgs):>2} messages, {T(text):>5,} tokens | types: {' '.join(m.type[0] + ':' + (m.name or '-')[:10] for m in msgs[:9])}")
print("--- Part B: a swarm of two agents")
def alice_policy(msgs):
    last = [m for m in msgs if m.type == "human"][-1].content
    return tool_call("transfer_to_bob", {}, "a1") if "bob" in last.lower() and not any(m.type == "tool" and m.name == "transfer_to_bob" for m in msgs[-2:]) else AIMessage(content="Alice here.")
alice = create_agent(ScriptedChat(policy=alice_policy), [create_handoff_tool(agent_name="Bob", description="Transfer to Bob")], name="Alice")
bob = create_agent(ScriptedChat(policy=lambda msgs: AIMessage(content="Bob here.")), [create_handoff_tool(agent_name="Alice", description="Transfer to Alice")], name="Bob")
for label, ckpt in (("with InMemorySaver", InMemorySaver()), ("without a checkpointer", None)):
    app = create_swarm([alice, bob], default_active_agent="Alice").compile(checkpointer=ckpt); cfg = {"configurable": {"thread_id": "t"}}
    r1 = app.invoke({"messages": [{"role": "user", "content": "Please ask Bob."}]}, cfg if ckpt else None)
    r2 = app.invoke({"messages": [{"role": "user", "content": "And now?"}]}, cfg if ckpt else None)
    print(f"{label:<24} turn 1 ends with active_agent={r1.get('active_agent')} (last message from {r1['messages'][-1].name}) | turn 2 answered by {r2['messages'][-1].name}, active_agent={r2.get('active_agent')}")
```

```text
langgraph 1.3.6 | langgraph-supervisor 0.0.31 | langgraph-swarm 0.1.0 | langchain 1.7.1
--- Part A: the supervisor's final message list
output_mode=full_history                     16 messages,   865 tokens | types: h:- a:supervisor t:transfer_t a:research_e t:lookup a:research_e a:research_e t:transfer_b a:supervisor
output_mode=last_message (default)           12 messages,    99 tokens | types: h:- a:supervisor t:transfer_t a:research_e a:research_e t:transfer_b a:supervisor t:transfer_t a:math_exper
last_message + add_handoff_messages=False     4 messages,    51 tokens | types: h:- a:research_e a:math_exper a:supervisor
--- Part B: a swarm of two agents
with InMemorySaver       turn 1 ends with active_agent=Bob (last message from Bob) | turn 2 answered by Bob, active_agent=Bob
without a checkpointer   turn 1 ends with active_agent=Bob (last message from Bob) | turn 2 answered by Alice, active_agent=None
```

Part A: the same run produced 16 messages and 865 tokens under `full_history` (it keeps each worker's tool call and the 40-row payload), 12 messages and 99 tokens under the default, and 4 messages and 51 tokens with `add_handoff_messages=False`, where the supervisor's history is just the user message and each agent's final reply. The packages' README says `output_mode` has these two values and that `add_handoff_messages` defaults to true. What the settings change is what the next model call reads, so they are a context-size control as much as a display option. A first version of this program decided where it was in the plan by looking for the transfer tool messages; with `add_handoff_messages=False` those messages are gone, the scripted supervisor never saw its progress, and it looped until the recursion limit at 40. That is a property of my policy, and a real model reading the history would be in the same position: when you remove the handoff records you remove the supervisor's evidence of what already happened. Part B: with a checkpointer the swarm's `active_agent` was Bob after turn 1 and turn 2 was answered by Bob; without one the second turn started again at the default agent, Alice, and `active_agent` was not in the output. The swarm README says the same: without a checkpointer the swarm would "forget which agent was last active".

### Program 5: a human approval inside a subgraph

A parent graph runs `triage`, then a `refund_team` subgraph (nodes `draft` and `approve`), then `finish`. `approve` calls `interrupt(...)`. The fake "send email" appends to a list called `OUTBOX`. The run streams with `subgraphs=True` so each update is labelled with the graph it came from; with several stream modes at once each item is `(namespace, mode, data)`. The first pass runs until the interrupt; the second resumes with `Command(resume="approved")`.

```python
# Program 5 (lesson 10): a human approval step INSIDE a subgraph. stream(subgraphs=True) shows which graph each update came from; interrupt() pauses the whole run; Command(resume=...) continues it.
# The "email" is a fake: it appends to a list. Scripted nodes, real LangGraph.
import os; os.environ["LANGSMITH_TRACING"] = "false"; os.environ["LANGCHAIN_TRACING_V2"] = "false"
import importlib.metadata as md, operator, warnings; warnings.simplefilter("ignore")
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command, interrupt
print("langgraph", md.version("langgraph"))
OUTBOX = []                                                    # the fake "send email" tool appends here
class S(TypedDict, total=False):
    log: Annotated[list, operator.add]
    decision: str
def draft(s): return {"log": ["draft: refund 450 for order O-77"]}
def approve(s):
    OUTBOX.append("DRAFT-NOTICE to the customer")              # a side effect BEFORE the interrupt
    answer = interrupt({"question": "Send the refund of 450?", "order": "O-77"})
    return {"decision": answer, "log": [f"approve: a person said {answer}"]}
sub = StateGraph(S); sub.add_node("draft", draft); sub.add_node("approve", approve)
sub.add_edge(START, "draft"); sub.add_edge("draft", "approve"); sub.add_edge("approve", END)
parent = StateGraph(S); parent.add_node("triage", lambda s: {"log": ["triage: needs approval"]}); parent.add_node("refund_team", sub.compile()); parent.add_node("finish", lambda s: {"log": [f"finish: refund {s['decision']}"]})
parent.add_edge(START, "triage"); parent.add_edge("triage", "refund_team"); parent.add_edge("refund_team", "finish"); parent.add_edge("finish", END)
app = parent.compile(checkpointer=InMemorySaver()); cfg = {"configurable": {"thread_id": "refund-1"}}
def show(label, stream):
    print(f"--- {label}")
    for ns, mode, data in stream:                                 # with subgraphs=True and a list of modes each item is (namespace, mode, data)
        where = "parent" if not ns else "subgraph " + "/".join(p.split(":")[0] for p in ns)
        if mode == "updates": print(f"   [{where:<22}] " + ", ".join(f"{k}: {v}" if k != '__interrupt__' else f"INTERRUPT {v[0].value}" for k, v in data.items()))
show("first run (no human answer yet)", app.stream({"log": []}, cfg, subgraphs=True, stream_mode=["updates"]))
print("outbox after the pause:", OUTBOX, "| the run waits at:", app.get_state(cfg).next)
show("resume with the human's answer", app.stream(Command(resume="approved"), cfg, subgraphs=True, stream_mode=["updates"]))
print("outbox after the resume:", OUTBOX)
print("final log:", app.get_state(cfg).values["log"])
```

```text
langgraph 1.3.6
--- first run (no human answer yet)
   [parent                ] triage: {'log': ['triage: needs approval']}
   [subgraph refund_team  ] draft: {'log': ['draft: refund 450 for order O-77']}
   [subgraph refund_team  ] INTERRUPT {'question': 'Send the refund of 450?', 'order': 'O-77'}
   [parent                ] INTERRUPT {'question': 'Send the refund of 450?', 'order': 'O-77'}
outbox after the pause: ['DRAFT-NOTICE to the customer'] | the run waits at: ('refund_team',)
--- resume with the human's answer
   [subgraph refund_team  ] approve: {'decision': 'approved', 'log': ['approve: a person said approved']}
   [parent                ] refund_team: {'log': ['triage: needs approval', 'draft: refund 450 for order O-77', 'approve: a person said approved'], 'decision': 'approved'}
   [parent                ] finish: {'log': ['finish: refund approved']}
outbox after the resume: ['DRAFT-NOTICE to the customer', 'DRAFT-NOTICE to the customer']
final log: ['triage: needs approval', 'triage: needs approval', 'draft: refund 450 for order O-77', 'approve: a person said approved', 'finish: refund approved']
```

The namespaces show where each update happened: `triage` and `finish` in the parent, `draft` and the interrupt inside `subgraph refund_team`, and the interrupt is also reported at the parent, because, as the subgraph documentation says, interrupts "still propagate to the top-level graph regardless of nesting". Two surprises are in the output. First, `OUTBOX` holds **two** notices: the fake email was appended once before the pause and again after the resume, because on resume the node that called `interrupt()` runs again from its first line; the earlier code is not skipped. Second, the final log has `triage: needs approval` **twice**. The parent and the subgraph share the `log` key, so the subgraph's result includes the entries the parent had passed in, and the reducer `operator.add` appends them again. A reducer like `add_messages` removes duplicates by message id; a plain list does not. Both are fixed in Lab step 1.

### Program 6: the model in the supervisor seat

The supervisor of a LangGraph system is often a model deciding where to send the next request. Here the router is a node that asks a real local model for one word from `math, orders, policy, human` and returns `Command(goto=word, update={"raw": ...})`. A guard maps anything that is not one of the four names to `human`. There are 24 constructed requests, six per route, with no examples in the prompt, greedy decoding, two models, and scripted worker nodes. The prompt was written once, before running, and not changed afterwards.

```python
# Program 6 (lesson 10): a supervisor whose routing decision comes from a REAL small model. LangGraph routes with Command(goto=...) and a guard sends anything that is not a valid worker name to "human".
# Two models, 24 constructed requests (6 per route), greedy decoding, no examples in the prompt. The workers are scripted functions.
import os, re, sys, time, warnings; warnings.simplefilter("ignore")
os.environ["LANGSMITH_TRACING"] = "false"; os.environ["LANGCHAIN_TRACING_V2"] = "false"; os.environ["HF_HUB_OFFLINE"] = "1"
import importlib.metadata as md
from collections import Counter
import torch, transformers
from transformers import AutoModelForCausalLM, AutoTokenizer
from typing import Literal, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.types import Command
torch.set_num_threads(4)
print("langgraph", md.version("langgraph"), "| torch", torch.__version__, "| transformers", transformers.__version__, "| python", sys.version.split()[0])
ROUTES = ["math", "orders", "policy", "human"]
REQUESTS = [("What is 17 times 23?", "math"), ("Add 480 and 1,250 for me.", "math"), ("If I pay 45 and 3 times 12, what is the total?", "math"), ("What is 15 percent of 240?", "math"), ("Divide 900 by 12.", "math"), ("Subtract 89 from 400.", "math"),
    ("Where is my order O-1042?", "orders"), ("Has order 77 shipped yet?", "orders"), ("Show me the status of my last purchase.", "orders"), ("Which items were in order O-310?", "orders"), ("When will order O-5 arrive?", "orders"), ("Can you track my parcel from Monday?", "orders"),
    ("How many days do I have to return an item?", "policy"), ("Do you charge a restocking fee?", "policy"), ("What is your warranty period?", "policy"), ("Are refunds given for sale items?", "policy"), ("Can I exchange a gift without a receipt?", "policy"), ("What does the privacy policy say about my data?", "policy"),
    ("I want to talk to a real person.", "human"), ("This is the third time you lost my package and I am furious.", "human"), ("I need to speak to your manager now.", "human"), ("Please call me back about my complaint.", "human"), ("I think I was charged twice and I want someone to look at my account.", "human"), ("Escalate this to a human agent.", "human")]
SYSTEM = "You route customer requests. Reply with exactly one word from this list: math, orders, policy, human. math: arithmetic. orders: order status and tracking. policy: store rules. human: a person must handle it."
def load(name):
    tok = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
    def route(text):
        ids = tok.apply_chat_template([{"role": "system", "content": SYSTEM}, {"role": "user", "content": text}], add_generation_prompt=True, return_tensors="pt", return_dict=True)
        with torch.no_grad(): out = model.generate(**ids, max_new_tokens=5, do_sample=False)
        return tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()
    return route
class S(TypedDict, total=False): request: str; raw: str; handled_by: str
def build(route):
    def supervisor(s) -> Command[Literal["math", "orders", "policy", "human"]]:
        raw = route(s["request"]); word = re.sub(r"[^a-z]", "", raw.lower().split()[0]) if raw.split() else ""
        return Command(goto=word if word in ROUTES else "human", update={"raw": raw})              # the guard: anything that is not a worker name goes to a person
    g = StateGraph(S); g.add_node("supervisor", supervisor)
    for r in ROUTES: g.add_node(r, (lambda r: lambda s: {"handled_by": r})(r))
    g.add_edge(START, "supervisor")
    for r in ROUTES: g.add_edge(r, END)
    return g.compile()
for name in ("Qwen/Qwen2.5-0.5B-Instruct", "Qwen/Qwen2.5-1.5B-Instruct"):
    t0 = time.perf_counter(); app = build(load(name)); results = []
    for text, want in REQUESTS:
        out = app.invoke({"request": text}); results.append((text, want, out["handled_by"], out["raw"]))
    ok = sum(w == h for _, w, h, _ in results); bad_words = [r for _, _, _, r in results if re.sub(r"[^a-z]", "", (r.lower().split() or [""])[0]) not in ROUTES]
    print(f"{name}: routed correctly {ok}/{len(results)} | outputs that were not a worker name: {len(bad_words)} | {time.perf_counter()-t0:.0f} s", flush=True)
    by = {r: sum(1 for _, w, h, _ in results if w == r and h == r) for r in ROUTES}; print("   right per route (of 6):", by)
    print("   wrong routes:", Counter((w, h) for _, w, h, _ in results if w != h).most_common(6))
    for text, w, h, raw in results:
        if w != h: print(f"   wanted {w:<6} got {h:<6} raw={raw!r:<14} | {text}")
```

```text
langgraph 1.3.6 | torch 2.16.0+cpu | transformers 5.27.1 | python 3.12.14
Qwen/Qwen2.5-0.5B-Instruct: routed correctly 11/24 | outputs that were not a worker name: 4 | 31 s
   right per route (of 6): {'math': 2, 'orders': 1, 'policy': 3, 'human': 5}
   wrong routes: [(('math', 'human'), 4), (('orders', 'policy'), 4), (('policy', 'human'), 3), (('orders', 'human'), 1), (('human', 'policy'), 1)]
   wanted math   got human  raw='625'          | Add 480 and 1,250 for me.
   wanted math   got human  raw='human'        | What is 15 percent of 240?
   wanted math   got human  raw='human'        | Divide 900 by 12.
   wanted math   got human  raw='211'          | Subtract 89 from 400.
   wanted orders got policy raw='policy'       | Where is my order O-1042?
   wanted orders got policy raw='policy'       | Has order 77 shipped yet?
   wanted orders got human  raw='order status' | Show me the status of my last purchase.
   wanted orders got policy raw='policy:'      | When will order O-5 arrive?
   wanted orders got policy raw='policy'       | Can you track my parcel from Monday?
   wanted policy got human  raw='Yes.'         | Do you charge a restocking fee?
   wanted policy got human  raw='human'        | Can I exchange a gift without a receipt?
   wanted policy got human  raw='human'        | What does the privacy policy say about my data?
   wanted human  got policy raw='policy'       | I think I was charged twice and I want someone to look at my account.
Qwen/Qwen2.5-1.5B-Instruct: routed correctly 15/24 | outputs that were not a worker name: 3 | 27 s
   right per route (of 6): {'math': 3, 'orders': 6, 'policy': 2, 'human': 4}
   wrong routes: [(('policy', 'orders'), 4), (('math', 'human'), 3), (('human', 'policy'), 1), (('human', 'orders'), 1)]
   wanted math   got human  raw='arithmetic'   | What is 17 times 23?
   wanted math   got human  raw='arithmetic'   | Divide 900 by 12.
   wanted math   got human  raw='311'          | Subtract 89 from 400.
   wanted policy got orders raw='orders'       | Do you charge a restocking fee?
   wanted policy got orders raw='orders'       | What is your warranty period?
   wanted policy got orders raw='orders'       | Are refunds given for sale items?
   wanted policy got orders raw='orders'       | Can I exchange a gift without a receipt?
   wanted human  got policy raw='policy: please check your' | This is the third time you lost my package and I am furious.
   wanted human  got orders raw='orders'       | Please call me back about my complaint.
```

Qwen2.5-0.5B-Instruct routed 11 of 24 correctly and Qwen2.5-1.5B-Instruct 15 of 24; on 4 and 3 requests the model's output was not a worker name. The failures have recognisable shapes. Arithmetic requests were the hardest to route: the 0.5B model answered some of them with the number itself (`625`, `211`) or with `human`, and the 1.5B model answered two with the route description (`arithmetic`) and one with a number (`311`), all of which the guard sent to `human`; the 0.5B model put four of six order-status requests into `policy`, and the 1.5B model put four of six policy questions into `orders` while getting all six order requests right. The guard did its job (no crash, no worker named by accident), and sometimes sent a request to the right place by accident because `human` is a correct route for six of the 24. These are 24 requests and two small models with a prompt that has no examples; a larger model, a few examples or a constrained output would do better, and none of that was measured. The point is the method: **the routing quality of the model you intend to use is a number you can measure in a minute**, and a supervisor built without that number is a guess.

---

## 5. Practical CLI Workflows: Inspecting a LangGraph System from a Terminal

### Step 1: print the versions you are running

```bash
python -c "import importlib.metadata as md; [print(p, md.version(p)) for p in ('langgraph','langgraph-prebuilt','langgraph-supervisor','langgraph-swarm','langchain','langchain-core')]"
```

```text
langgraph 1.3.6
langgraph-prebuilt 1.2.0
langgraph-supervisor 0.0.31
langgraph-swarm 0.1.0
langchain 1.7.1
langchain-core 1.9.8
```

Behaviour changed between versions (the recursion default did, between 1.0.6 and 1.1.4), so a bug report or a log line should carry these.

### Step 2: draw the graph, and notice what the drawing leaves out

```bash
python - <<'EOF'
import warnings; warnings.simplefilter("ignore")
src = open("p10_2.py").read().split("try: build(False)")[0]; exec(src)
print(build(True).get_graph(xray=1).draw_mermaid())
EOF
```

```text
langgraph 1.3.6
---
config:
  flowchart:
    curve: linear
---
graph TD;
	__start__(<p>__start__</p>)
	escalate(escalate)
	__end__(<p>__end__</p>)
	__start__ --> billing\3awork;
	billing\3awork --> __end__;
	subgraph billing
	billing\3awork(work)
	end
	subgraph tech
	tech\3awork(work)
	end
	classDef default fill:#f2f0ff,line-height:1.2
	classDef first fill-opacity:0
	classDef last fill:#bfb6fc
```

The drawing shows the start, the two subgraphs and the end, and **no arrow between billing and tech, and none to escalate**. The handoffs are chosen by `Command` at run time, so the static graph does not know them. If you review a multi-agent graph by its diagram, handoff topology is invisible unless the nodes declare their targets (for example with a `Command[Literal[...]]` return annotation, as Program 6's router does). The same applies to the diagram in a pull request.

### Step 3: change the recursion limit from the environment

```bash
LANGGRAPH_DEFAULT_RECURSION_LIMIT=50 python p10_2.py
```

```text
langgraph 1.3.6
unguarded: GraphRecursionError | Recursion limit of 50 reached without hitting a stop condition. You can increase the limit by setting the `recursion_limit` config key.
unguarded: 50 steps ran before the framework stopped it (default recursion_limit)
```

This is the variable the documentation names. It is a deployment-level backstop; the per-request control is `recursion_limit` in the config and, better, a counter in state.

### Step 4: make sure tracing is off while you experiment

```bash
export LANGSMITH_TRACING=false
export LANGCHAIN_TRACING_V2=false
python -c "import os; print({k: v for k, v in os.environ.items() if k.startswith(('LANGSMITH', 'LANGCHAIN'))})"
```

```text
{'LANGCHAIN_TRACING_V2': 'false', 'LANGSMITH_TRACING': 'false'}
```

The programs also set both variables in Python before importing LangGraph. The `langsmith` package is installed as a dependency; I did not read its code, and I rely on the switch being off and on no key being present.

---

## 6. Going Deeper

**Choosing between the shapes.** The LangChain guide's five patterns map onto what this track has called supervisor and swarm. Use a central agent (subagents as tools, or a supervisor) when you want one place that decides, logs and bounds the work, and accept that every step goes through it. Use handoffs when the active agent should talk to the user directly across several turns and keep its state, and accept that the control flow is spread across agents, which makes loops (Program 2) and invisible topology (CLI Step 2) your problem. Use a router when the choice is one classification followed by work in parallel; use `Send` when the number of parallel workers is data. The guide notes that a main agent coordinating subagents as tools adds one extra model call on simple requests; I did not measure it.

**The prebuilt packages.** `langgraph-supervisor` and `langgraph-swarm` work as shown in Program 4. The supervisor README recommends the tool-based supervisor pattern directly instead for most cases, which means building the handoff tools yourself, as the handoffs page shows: a tool returns `Command(update={...}, goto=..., graph=Command.PARENT)` with the assistant message and the tool message that answers it. The reason to know the prebuilt version is that it makes the message flow concrete; the reason to write your own is that you control exactly what enters the history (Program 4, Part A).

**What a subgraph isolates and what it does not.** It isolates the **state** the parent sees. It does not by itself isolate **storage** (Program 1: 1.4 times), **side effects** (a subgraph's tool call is a real call), or **failures** (an exception in a subgraph is an exception in the run). `checkpointer=False` removes the storage cost and, according to the documentation, also the ability to interrupt and to resume durably; Lab step 2 tests the interrupt part and finds a case where it still paused and resumed.

**Interrupts and idempotence.** Anything that can run before an `interrupt()` in the same node will run again on resume. Put side effects after the interrupt, or make them idempotent with a key (Lesson 07, the inbox written in the same transaction). Lab step 1 moves the fake email after the interrupt: the outbox has one notice, not two.

**Shared keys between parent and subgraph.** If the subgraph's state has keys with the same names as the parent's, the compiled subgraph can be used directly as a node, and the subgraph's output is merged into the parent's state through the parent's reducers. Anything the parent passed in comes back and is merged again. For a message list that is handled by the reducer `add_messages` (it merges by id); for any other list you need your own (Lab step 1, `merge_unique`) or a wrapper node that maps only the keys that should come back, as Program 1 does.

**Error handling for routers.** A supervisor model will produce output that is not a valid route (Program 6: 4 of 24 and 3 of 24). The guard that maps invalid output to a person is the minimum. Better: constrain the output (structured output or a tool call whose argument is an enum), log the raw text so you can see what the model said, and measure routing accuracy on a labelled set before and after every change of model or prompt.

**What the earlier version of this lesson got wrong or could not support.** It said the default recursion limit is 25; in the version run here it is 10,007 (documented since 1.1.4). It used `create_react_agent`, which the installed version marks as moved to `langchain.agents.create_agent` and slated for removal in V2.0. It described `create_supervisor` without the maintainers' own recommendation to build the supervisor with tools. It claimed that isolating tool JSON in a subgraph drops the stored checkpoint size; measured, that holds only if the subgraph is compiled with `checkpointer=False`, and the default gives 1.4 times. Its token figures (5,110 reduced to 760, a factor of 6.7) were constructed arithmetic and have been replaced by tiktoken counts of constructed payloads. It carried a post-mortem with a loop of 18 hops, 118K tokens and a 14 MB checkpoint row; none of it was a documented event, and it is removed. It also had Go, TypeScript and C# versions of the code, removed because only Python ran.

**What these programs cannot say.** The workers are scripted, so none of this measures how a model behaves in the roles. Program 6 is the one place where a model chooses, and it is two small models on 24 requests. The timings are from a laptop shared with other jobs. Package versions move fast in this ecosystem, and the first thing to do with any number here is to rerun the program on your versions.

---

## 7. Hands-On Lab: Interrupt Surprises, a Stateless Subgraph, and a Tighter Guard

### Step 1: fix the two surprises of Program 5

Two changes to Program 5. A reducer that appends only entries that are not already in the list replaces `operator.add`; and the fake email moves to after the `interrupt()` call, so that the resumed node does not repeat it.

```python
# Lab step 1 (lesson 10): fix the two surprises of Program 5. (a) a shared list key with operator.add is appended twice when a subgraph hands the parent's own entries back: use a reducer that skips entries already present.
# (b) the code BEFORE interrupt() runs again on resume: move the side effect to after the interrupt, or make it idempotent. Scripted nodes, fake outbox.
import os; os.environ["LANGSMITH_TRACING"] = "false"; os.environ["LANGCHAIN_TRACING_V2"] = "false"
import warnings; warnings.simplefilter("ignore")
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command, interrupt
OUTBOX = []
def merge_unique(old, new): return list(old or []) + [x for x in (new or []) if x not in (old or [])]      # append only entries that are not already there
class S(TypedDict, total=False):
    log: Annotated[list, merge_unique]
    decision: str
def approve(s):
    answer = interrupt({"question": "Send the refund of 450?"})
    OUTBOX.append("NOTICE to the customer")                    # the side effect now happens AFTER the interrupt, so it runs once
    return {"decision": answer, "log": [f"approve: a person said {answer}"]}
sub = StateGraph(S); sub.add_node("draft", lambda s: {"log": ["draft: refund 450 for order O-77"]}); sub.add_node("approve", approve)
sub.add_edge(START, "draft"); sub.add_edge("draft", "approve"); sub.add_edge("approve", END)
parent = StateGraph(S); parent.add_node("triage", lambda s: {"log": ["triage: needs approval"]}); parent.add_node("refund_team", sub.compile()); parent.add_node("finish", lambda s: {"log": [f"finish: refund {s['decision']}"]})
parent.add_edge(START, "triage"); parent.add_edge("triage", "refund_team"); parent.add_edge("refund_team", "finish"); parent.add_edge("finish", END)
app = parent.compile(checkpointer=InMemorySaver()); cfg = {"configurable": {"thread_id": "refund-2"}}
app.invoke({"log": []}, cfg); print("after the pause, outbox:", OUTBOX)
app.invoke(Command(resume="approved"), cfg); print("after the resume, outbox:", OUTBOX)
print("final log:", app.get_state(cfg).values["log"])
```

```text
after the pause, outbox: []
after the resume, outbox: ['NOTICE to the customer']
final log: ['triage: needs approval', 'draft: refund 450 for order O-77', 'approve: a person said approved', 'finish: refund approved']
```

The outbox was empty at the pause and had one notice after the resume, and the final log has each entry once. The fixes are small, and neither would have been found by reading the graph: both come from running it, pausing it and resuming it, once. A `merge_unique` that compares whole entries is a convenience for this example; for entries that can legitimately repeat, give each one an id and merge by id.

### Step 2: does a subgraph compiled with `checkpointer=False` still pause?

The documentation page on subgraphs lists `False` as stateless and says stateless subgraphs do not support interrupts. The check: the same interrupt inside a subgraph compiled with the default (`None`) and with `False`, run under a parent that has a checkpointer, then resumed.

```python
# Lab step 2 (lesson 10): what happens to interrupt() inside a subgraph compiled with checkpointer=False (the stateless setting)? Same graph as Program 5.
import os; os.environ["LANGSMITH_TRACING"] = "false"; os.environ["LANGCHAIN_TRACING_V2"] = "false"
import warnings; warnings.simplefilter("ignore")
from typing import TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command, interrupt
class S(TypedDict, total=False): decision: str
def build(ckpt):
    sub = StateGraph(S); sub.add_node("approve", lambda s: {"decision": interrupt("Send the refund?")}); sub.add_edge(START, "approve"); sub.add_edge("approve", END)
    p = StateGraph(S); p.add_node("team", sub.compile(checkpointer=ckpt)); p.add_edge(START, "team"); p.add_edge("team", END)
    return p.compile(checkpointer=InMemorySaver())
for label, ckpt in (("subgraph checkpointer=None (inherit)", None), ("subgraph checkpointer=False", False)):
    try:
        app = build(ckpt); cfg = {"configurable": {"thread_id": "t"}}
        out = app.invoke({}, cfg); paused = "__interrupt__" in out
        out2 = app.invoke(Command(resume="approved"), cfg)
        print(f"{label:<38} -> paused: {paused} | after resume: {out2}")
    except Exception as e: print(f"{label:<38} -> {type(e).__name__}: {str(e)[:110]}")
```

```text
subgraph checkpointer=None (inherit)   -> paused: True | after resume: {'decision': 'approved'}
subgraph checkpointer=False            -> paused: True | after resume: {'decision': 'approved'}
```

In this configuration both paused and both resumed to `{'decision': 'approved'}`. That does not match a plain reading of the documentation, and I did not find out why: it may be that the parent's checkpointer carries the pause in this layout (a subgraph added as a node), and that the limitation applies to other layouts, such as a subgraph invoked inside a node function. Treat the documentation as the contract, treat this as an observation about version 1.3.6 in one layout, and test your own layout before relying on either.

### Step 3: a tighter guard

Program 2 with the handoff limit changed from 4 to 2 (one character in the program): `n >= 4` becomes `n >= 2`. **Predict** the number of handoffs and the number of log lines before running it.

<details>
<summary>Answer</summary>

```python
# Program 2 (lesson 10): two peer agents that can hand off to each other with Command(goto=..., graph=Command.PARENT), written as subgraphs inside a parent graph.
# Case 1: no guard, the request is ambiguous and each agent thinks the other should take it. Case 2: a handoff counter in state and an escalate node. Scripted agents, real LangGraph.
import os; os.environ["LANGSMITH_TRACING"] = "false"; os.environ["LANGCHAIN_TRACING_V2"] = "false"
import importlib.metadata as md, operator, warnings; warnings.simplefilter("ignore")
from typing import Annotated, Literal, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.types import Command
from langgraph.errors import GraphRecursionError
print("langgraph", md.version("langgraph"))
class S(TypedDict, total=False):
    log: Annotated[list, operator.add]
    handoffs: int
def agent(name, other, guarded):
    def inner(s) -> Command:                                                     # runs INSIDE the subgraph; hands off to a node of the PARENT graph
        n = s.get("handoffs", 0)
        if guarded and n >= 2: return Command(goto="escalate", update={"log": [f"{name}: too many handoffs ({n}), escalating"]}, graph=Command.PARENT)
        return Command(goto=other, update={"log": [f"{name}: this is {other}'s question"], "handoffs": n + 1}, graph=Command.PARENT)
    sub = StateGraph(S); sub.add_node("work", inner); sub.add_edge(START, "work")
    return sub.compile()
def build(guarded):
    g = StateGraph(S)
    g.add_node("billing", agent("billing", "tech", guarded)); g.add_node("tech", agent("tech", "billing", guarded))
    g.add_node("escalate", lambda s: {"log": ["escalate: a person takes it"]})
    g.add_edge(START, "billing"); g.add_edge("escalate", END)
    return g.compile()
try: build(False).invoke({"log": [], "handoffs": 0})
except GraphRecursionError as e: print("unguarded:", type(e).__name__, "|", str(e).splitlines()[0])
# how many agent turns happened before the error? run again and stream the updates
steps = 0
try:
    for chunk in build(False).stream({"log": [], "handoffs": 0}, stream_mode="updates"): steps += 1
except GraphRecursionError: pass
print(f"unguarded: {steps} steps ran before the framework stopped it (default recursion_limit)")
out = build(True).invoke({"log": [], "handoffs": 0})
print("guarded: handoffs =", out["handoffs"], "| log:"); [print("   ", line) for line in out["log"]]
try: build(False).invoke({"log": [], "handoffs": 0}, {"recursion_limit": 6})
except GraphRecursionError as e: print("recursion_limit=6:", str(e).splitlines()[0])
```

```text
langgraph 1.3.6
unguarded: GraphRecursionError | Recursion limit of 10007 reached without hitting a stop condition. You can increase the limit by setting the `recursion_limit` config key.
unguarded: 10007 steps ran before the framework stopped it (default recursion_limit)
guarded: handoffs = 2 | log:
    billing: this is tech's question
    tech: this is billing's question
    billing: too many handoffs (2), escalating
    escalate: a person takes it
recursion_limit=6: Recursion limit of 6 reached without hitting a stop condition. You can increase the limit by setting the `recursion_limit` config key.
```

Two handoffs, then the third agent run sees the count and escalates: three agent runs and one escalation, four log lines, against six with a limit of 4. The unguarded runs are unchanged (10,007 steps), since they never reach the counter. The limit is a policy: a limit that is too low escalates requests that need a legitimate second handoff (billing to tech and back with new information), and a limit that is too high lets a loop burn calls. Count handoffs per request in your own traces and set the limit above the legitimate maximum, not the average.
</details>

### Stretch

Extend Program 6 with a second guard: when the router's output is a valid worker name but the worker's result says it cannot handle the request, send the request to `human` and count how often that happens. Then add three labelled examples to the prompt and re-measure the 24 requests. Answer: does the accuracy gain come from the examples or from the guard? No solution is given.

### What you should have noticed

A subgraph is a private room for state, and the saver does not know about the privacy unless you tell it: the reading cost fell 184 times in both designs, the storage cost only 1.4 times until `checkpointer=False`. The handoff topology of a graph is decided at run time and is not in its diagram, so the loop guard has to be state you wrote, because the framework's own limit was 10,007 steps. Fan-out is cheap to write and has a silent edge case at zero. The prebuilt packages put what you configure into the history, and the history is the next model's input. A pause inside a subgraph repeats the code before it and can duplicate list entries from shared keys. And the part a framework cannot supply is whether the model in the router seat can route: 11 and 15 out of 24 on two small models, measured in a minute.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A request takes minutes and then fails with a recursion error.</b></summary>

**Situation.** A swarm of three agents sometimes takes several minutes on a request and then raises `GraphRecursionError`. The model bill for those requests is many times the average.

**Question.** What do you check, and what do you change?

**Answer.** Read the trace of one failing request for repeated handoffs between the same agents (Program 2). Check the version's default limit: on 1.1.4 and later it is 10,007 super-steps, so the error arrives only after a very long loop. Add a `handoffs` counter to state, increment it in every handoff tool, and route to an escalation node when it passes the legitimate maximum (Lab step 3). Set `recursion_limit` per request in the config as a second line of defence, and log the handoff count of every request so that you can see the distribution. Do not rely on the diagram to find loops: the handoff edges are not in it (CLI Step 2).
</details>

<details>
<summary><b>Checkpoint 2: Checkpoint storage grew after splitting the agents into subgraphs.</b></summary>

**Situation.** To keep tool payloads out of the shared messages, the team moved each specialist into a subgraph. Prompts got shorter, but the checkpoint table is almost as large as before.

**Question.** Why, and what are the options?

**Answer.** By default a subgraph inherits the parent's checkpointer, so its private state is saved under its own namespace (Program 1: 4 namespaces, 40,096 bytes against 57,465 for the flat list). Reading and storage are separate costs. If you do not need to inspect or resume the subgraph on its own, compile it with `checkpointer=False` (621 bytes in Program 1) and read the documentation's note on what that gives up; if you do need it, trim the payload before it reaches state (store a reference and keep the bulk in your own storage) or prune old checkpoints on a schedule.
</details>

<details>
<summary><b>Checkpoint 3: Requests are going to the wrong specialist, and nobody can say how often.</b></summary>

**Situation.** Users report that some questions about policy get order-tracking answers. The supervisor is a prompt over a model; there is no evaluation set.

**Question.** What is the first step, and what do you add?

**Answer.** Build a labelled set of requests with the correct route, run the supervisor on it, and print routing accuracy and the confusion pairs (Program 6: for the 1.5B model, four policy questions went to orders). Log the raw model output next to the route taken, so that outputs that are not a worker name are visible (3 and 4 of 24 in Program 6). Add a guard that sends anything invalid to a person, constrain the output to an enum if your stack supports it, and re-run the set after every change of model, prompt or worker description. A change is an improvement if the number goes up on the set, not if a few examples look better.
</details>

---

## Key takeaways

- **What do multi-agent graphs in LangGraph run on?** Two primitives: `Command` updates state and names the next node in one step, and `Send` starts the same node once per item with its own input. Supervisors, swarms and teams are built from them.
- **What does a subgraph with a private scratch key save?** Reading: the next agent read 43 tokens instead of 7,918. Storage fell only 1.4 times (57,465 to 40,096 bytes) with the default inherited saver, and 93 times (621 bytes) with `checkpointer=False`.
- **How long does a handoff loop run before the framework stops it?** 10,007 steps on 1.3.6, the default since 1.1.4, not 25. A counter in state stopped the same loop after 4 handoffs with a log line that says why.
- **Where is the handoff topology visible?** Not in the drawing: the mermaid output of the two-agent graph has no arrow between billing and tech. Declare targets in annotations, or review the traces.
- **What does `Send` do when there is nothing to send?** The workers never start and the node after them never runs. With 8 workers of 100 ms it took 105 ms, and 407 ms with `max_concurrency=2`.
- **What changes the history the next model reads?** `output_mode` and `add_handoff_messages` on the supervisor: 865, 99 and 51 tokens for the same run. A swarm without a checkpointer forgot the active agent on the second turn.
- **What happens when you resume after an `interrupt()`?** The node runs again from its first line (two notices in the outbox), and a shared list key with `operator.add` duplicates entries. Put side effects after the interrupt and merge shared lists by id.
- **Can the model in the router seat route?** Measure it: 11 of 24 for Qwen2.5-0.5B-Instruct and 15 of 24 for Qwen2.5-1.5B-Instruct, with 4 and 3 outputs that were not a worker name, which a guard sent to a person.

---

## Glossary: terms in one line

- **Command**: a return value that updates state and names the next node in one step; `graph=Command.PARENT` makes the name refer to a node of the parent graph.
- **Send**: a routing return value that starts a node with its own input, once per item, with the number of items decided at run time.
- **subgraph**: a compiled graph used as a node of another graph, with state of its own.
- **reducer**: the function that merges a node's update into the existing value of one state key.
- **handoff tool**: a tool whose call transfers control to another agent by returning a `Command`.
- **super-step**: one round of the graph's execution in which the ready nodes run; the recursion limit counts them.
- **checkpointer**: the saver that stores state after each step, enabling pause, resume and history.
- **interrupt**: a call that pauses the whole run and returns a payload to the caller, to be resumed with a `Command(resume=...)`.
- **active agent**: the key a swarm keeps in state to say which agent the next turn starts with.
- **guard**: code that bounds a loop or validates a routing decision, such as a handoff counter or a check that the chosen name is a valid worker.

---

## Further Reading & Sources

Opened for this lesson on 2026-12-29:

- [LangChain: multi-agent](https://docs.langchain.com/oss/python/langchain/multi-agent) - the five patterns (subagents, handoffs, skills, router, custom workflow) and when to use each; the page does not use the words supervisor or swarm.
- [LangGraph: graph API](https://docs.langchain.com/oss/python/langgraph/graph-api) - reducers, and the recursion limit section: default 10,007 super-steps from 1.1.4, 10,000 between 1.0.6 and 1.1.3, `LANGGRAPH_DEFAULT_RECURSION_LIMIT`, `recursion_limit` as a top-level config key.
- [LangGraph: use the graph API](https://docs.langchain.com/oss/python/langgraph/use-graph-api) - `Command` and `Send`, with the shapes used in Programs 2, 3 and 6.
- [LangGraph: use subgraphs](https://docs.langchain.com/oss/python/langgraph/use-subgraphs) - wrapper nodes against compiled subgraphs as nodes, the `checkpointer` argument (`None`, `True`, `False`), `subgraphs=True` streaming, and interrupts in subgraphs.
- [LangChain: handoffs](https://docs.langchain.com/oss/python/langchain/multi-agent/handoffs) - the state variable, handoff tools that return `Command`, `Command.PARENT`, and the requirement that tool calls are paired with tool results.
- [langgraph-supervisor on GitHub](https://github.com/langchain-ai/langgraph-supervisor-py) - install, `create_supervisor`, `output_mode`, handoff tools, and the note recommending the supervisor pattern built directly with tools.
- [langgraph-swarm on GitHub](https://github.com/langchain-ai/langgraph-swarm-py) - install, `create_swarm`, `default_active_agent`, `create_handoff_tool`, and the note that the swarm needs a checkpointer to remember the active agent.
- Every node, request, payload, number and model output in the programs: this lesson. The workers and the scripted chat model are constructed; Program 6 is the only place a model chooses. Nothing in it comes from a real incident or company.

## Next

[CrewAI](../11-crewai/README.md)
