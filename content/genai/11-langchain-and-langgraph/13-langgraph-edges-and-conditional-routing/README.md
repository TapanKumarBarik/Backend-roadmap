# LangGraph: Edges and Conditional Routing

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory
>
> **Prerequisites:** [Why LangGraph: The Limits of Chains](../11-why-langgraph-the-limits-of-chains/README.md) and [LangGraph: State and Nodes](../12-langgraph-state-and-nodes/README.md).

> [!TIP]
> **The Golden Rule of LangGraph Routing:**
> **Decide in one place, name every destination, and never trust a label you did not map.** A route is a decision, so put it where it can be seen: either in a router function whose possible results are listed in a `path_map` (checked when the graph is compiled), or in a node that returns `Command(update=..., goto=...)` with a `Literal` return annotation so that the update and the jump cannot disagree. Treat anything a model wrote as an untrusted string: normalise it, look it up, and have a fallback. When the number of branches is known only at run time, use `Send`, give the shared key a reducer, and cap the concurrency.

---

After this lesson you can choose between the four ways a LangGraph graph picks its next node (`add_edge`, `add_conditional_edges`, `Command` and `Send`), say what each one checks when the graph is compiled and what it leaves to run time, write a router that survives a model label such as `"Billing "` or `"security_review "`, fan out over a list whose length you do not know, and tell from a step-by-step trace whether a join node ran once or twice. Every program below was run on the installed framework, with versions printed: **Python 3.12.14, langgraph 1.3.6, langchain-core 1.9.7, langchain 1.7.1, on 2026-12-28**. There is no hosted model and no key anywhere in this lesson. Where a model is needed, it is LangChain's own `GenericFakeChatModel` replaying scripted replies: a real framework object, scripted answers. Where a worker would call a model, it sleeps for a fixed time instead, and the timings are from this machine, one run each.

## 1. The question this lesson answers

When a node has finished, who decides what runs next, and what happens when that decision is wrong?

In a chain (Lesson 06) the answer is "the next link", fixed when you wrote the code. In a graph the answer has four forms, and the difference between them is not style: it is **when a mistake is caught**. A typo in a fixed edge fails when you build the graph. A typo in a label that a model returned fails when the user's request arrives, in the middle of a run, with a `KeyError`. A `Command` that jumps somewhere the drawing does not show makes the diagram lie. A fan-out with no cap sends every request at once. This lesson takes the four forms one at a time, breaks each on purpose, and shows the error text the installed version gives.

---

## 2. Visual Mental Models: Four Ways to Choose the Next Node

### Which primitive, by three questions

```mermaid
flowchart TD
    N["A node finishes and its update is merged"] --> Q1{"Is the next node fixed?"}
    Q1 -- "yes" --> E1["add_edge"]
    Q1 -- "no" --> Q2{"Does the node itself decide?"}
    Q2 -- "yes" --> E2["Command: update + goto"]
    Q2 -- "no" --> Q3{"How many branches: known only at run time?"}
    Q3 -- "yes" --> E3["Send, one per item"]
    Q3 -- "no" --> E4["add_conditional_edges"]
```

A **normal edge** always goes to the same place. A **conditional edge** calls a function on the state after the source node's update has been merged, and the function returns a node name (or a list of names, or `END`). A **`Command`** is returned by the node itself and carries both the state update and the destination. A **`Send`** carries a destination and the *input that one run of that node will see*, so a list of them runs the same node once per item. All four work inside the same cycle: the framework runs the nodes that are due, merges their updates into the state (this is a *super-step*), then asks which nodes are due next. Parallel nodes share a super-step; nodes in sequence take one each.

### The data flow of a fan-out

```mermaid
flowchart TD
    F["fan_out returns N Send objects"] --> W1["review: file 1"]
    F --> W2["review: file 2"]
    F --> W3["review: file N"]
    W1 --> J["summaries: reducer joins the N lists"]
    W2 --> J
    W3 --> J
```

Each `review` call sees only its own small input (`{"file": "f3.py"}`), not the whole state. Each returns `{"summaries": ["..."]}`. The key `summaries` has a reducer (`operator.add`), so the framework concatenates the N one-item lists instead of failing on N writes to one key. Lesson 12 introduced reducers; here is the place where they stop being optional.

### Where a join runs twice

```mermaid
flowchart TD
    S["START"] --> A1["a1"]
    S --> B["b"]
    A1 --> A2["a2"]
    A2 -- "separate edge" --> C["c"]
    B -- "separate edge" --> C
```

When one branch has two nodes and the other has one, a join written as two separate edges starts `c` as soon as `b` is done and again after `a2`. Section 4 runs this and prints the super-step of each run. Joining with a single edge from a list makes the join wait for all of them.

---

## 3. Worked Example: A Support Router With Five Replies

> [!NOTE]
> **A constructed scenario, not a real incident.** The ticket texts, the scripted replies and the 0.2-second workers are chosen to make behaviour visible. Every output in this lesson comes from a run of the code shown.

A support graph has a `classify` node that asks a model for one word, and three destinations: `billing`, `faq` and `human`. The model is scripted to answer, in order: `"Billing "` (a trailing space), `"faq"`, `"security_review "` (a label the graph has never heard of), `"FAQ."` (upper case with a full stop) and `"billing"`. A router that compares the raw string to `"billing"` sends only the last reply where it should. A router that strips whitespace, lower-cases, drops a trailing full stop and falls back to `human` for everything unknown sends all five somewhere sensible, and the unknown one to a person. That is the whole design: **normalise, look up, fall back**. The second half of the example is a review of 12 files by 12 workers: with no cap all 12 run at once, with a cap of 4 they run in three waves, and the clock shows 0.21 s against 0.60 s. The arithmetic of that is in Section 4, Program 5.

---

## 4. Runnable Python Example: The Four Primitives, Broken on Purpose

Programs 1 to 4, 6 to 8 need `langgraph` and `langchain-core` (`uv pip install langchain langchain-core langgraph`) and are plain code blocks. Program 5 uses only the standard library. Run them in any order; each prints what it does.

### Program 1: a conditional edge, a path map and a scripted model

```python
# Program 1: a conditional edge with a path_map, fed by a scripted model.
# The model is a LangChain GenericFakeChatModel (a real framework object) that replays scripted replies, so the labels are
# deterministic. The framework around it (StateGraph, add_conditional_edges, compile) is the real one.
import importlib.metadata as md, platform
from typing import Annotated, TypedDict
import operator
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langgraph.graph import StateGraph, START, END

print("python", platform.python_version(), "| langgraph", md.version("langgraph"), "| langchain-core", md.version("langchain-core"))

SCRIPTED = ["Billing ", "faq", "security_review ", "FAQ.", "billing"]       # what the scripted "model" will answer, in order
model = GenericFakeChatModel(messages=iter(SCRIPTED))

class State(TypedDict):
    text: str
    label: str
    log: Annotated[list, operator.add]

def classify(state):
    reply = model.invoke(f"Classify: {state['text']}")            # a real chat-model call on the scripted model
    return {"label": reply.content, "log": ["classify"]}

PATH_MAP = {"billing": "billing", "faq": "faq", "other": "human"}

def route(state):
    key = state["label"].strip().lower().rstrip(".")               # normalise what the model wrote
    return key if key in PATH_MAP else "other"                     # safe fallback key

def make(name):
    return lambda state: {"log": [name]}

def build(path_map):
    b = StateGraph(State)
    b.add_node("classify", classify)
    for name in ("billing", "faq", "human"):
        b.add_node(name, make(name))
        b.add_edge(name, END)
    b.add_edge(START, "classify")
    b.add_conditional_edges("classify", route, path_map)
    return b.compile()

graph = build(PATH_MAP)
for i, text in enumerate(["my invoice is wrong", "how do refunds work?", "is my repo safe?", "refund window?", "charge twice"]):
    out = graph.invoke({"text": text, "label": "", "log": []})
    print(f"{SCRIPTED[i]!r:20} -> {out['log'][-1]}")

print("\nthe same graph, but with a path_map that has no 'other' key:")
broken = build({"billing": "billing", "faq": "faq"})
model = GenericFakeChatModel(messages=iter(["security_review "]))
try:
    broken.invoke({"text": "is my repo safe?", "label": "", "log": []})
except Exception as e:
    print(type(e).__name__, e)

print("\na path_map that names a node which does not exist:")
try:
    build({"billing": "billing", "faq": "faq", "other": "escalate"})
except Exception as e:
    print(type(e).__name__, e)
```

**Output:**

```text
python 3.12.14 | langgraph 1.3.6 | langchain-core 1.9.7
'Billing '           -> billing
'faq'                -> faq
'security_review '   -> human
'FAQ.'               -> faq
'billing'            -> billing

the same graph, but with a path_map that has no 'other' key:
KeyError 'other'

a path_map that names a node which does not exist:
ValueError At 'classify' node, 'route' branch found unknown target 'escalate'
```

Read the output. The router maps `'Billing '`, `'faq'`, `'FAQ.'` and `'billing'` to a real destination and sends `'security_review '` to `human` through the `other` key. The two failure demonstrations are the point. With a `path_map` that has no `other` key, the unknown label raises a bare `KeyError: 'other'` **at run time**, after `classify` has already run and spent its model call. With a `path_map` that names a node which does not exist (`"escalate"`), the error is a `ValueError` naming the node, the router and the unknown target, and it is raised when the graph is **compiled**: in the program the call that fails is `b.compile()`, not `add_conditional_edges`, which accepts the map without checking it. So a `path_map` buys two different protections: a wrong *node name* is caught early, but a wrong *key coming out of the router* is caught only when that key actually occurs. That is why the router in Program 1 maps its own result into the key set (`key if key in PATH_MAP else "other"`) instead of passing the model's string through.

### Program 2: `Command`, the `Literal` hint and the mixed-edge rule

```python
# Program 2: Command (update + goto in one return) and the rule about mixing it with a static edge.
from typing import Annotated, Literal, TypedDict
import operator
from langgraph.graph import StateGraph, START, END
from langgraph.types import Command

class State(TypedDict):
    score: float
    decision: str
    log: Annotated[list, operator.add]

def triage(state) -> Command[Literal["auto", "review"]]:
    decision = "auto" if state["score"] >= 0.85 else "review"
    return Command(update={"decision": decision, "log": ["triage"]}, goto=decision)

def triage_no_hint(state):                                          # same logic, no Literal annotation
    decision = "auto" if state["score"] >= 0.85 else "review"
    return Command(update={"decision": decision, "log": ["triage"]}, goto=decision)

def step(name): return lambda state: {"log": [name]}

def build(triage_fn, extra_edge=False):
    b = StateGraph(State)
    b.add_node("triage", triage_fn)
    b.add_node("auto", step("auto")); b.add_node("review", step("review"))
    b.add_edge(START, "triage"); b.add_edge("auto", END); b.add_edge("review", END)
    if extra_edge:
        b.add_edge("triage", "review")                             # a static edge next to Command.goto
    return b.compile()

print("with the Literal hint")
g = build(triage)
for score in (0.9, 0.5):
    print(" ", score, g.invoke({"score": score, "decision": "", "log": []}))
print("  edges:", [(e.source, e.target, "conditional" if e.conditional else "static") for e in g.get_graph().edges])

print("without the hint")
g = build(triage_no_hint)
print(" ", 0.9, g.invoke({"score": 0.9, "decision": "", "log": []}))
print("  edges:", [(e.source, e.target, "conditional" if e.conditional else "static") for e in g.get_graph().edges])

print("with the hint AND a static edge triage -> review")
g = build(triage, extra_edge=True)
print(" ", 0.9, g.invoke({"score": 0.9, "decision": "", "log": []}))
```

**Output:**

```text
with the Literal hint
  0.9 {'score': 0.9, 'decision': 'auto', 'log': ['triage', 'auto']}
  0.5 {'score': 0.5, 'decision': 'review', 'log': ['triage', 'review']}
  edges: [('__start__', 'triage', 'static'), ('triage', 'auto', 'conditional'), ('triage', 'review', 'conditional'), ('auto', '__end__', 'static'), ('review', '__end__', 'static')]
without the hint
  0.9 {'score': 0.9, 'decision': 'auto', 'log': ['triage', 'auto']}
  edges: [('__start__', 'triage', 'static'), ('triage', '__end__', 'static')]
with the hint AND a static edge triage -> review
  0.9 {'score': 0.9, 'decision': 'auto', 'log': ['triage', 'auto', 'review']}
```

Three things to read. First, with the `Literal["auto", "review"]` return annotation the graph's edge list contains two conditional edges out of `triage`, so the picture shows where the node can go. Second, **without** the annotation the routing still works (`0.9` reaches `auto`) but the edge list has a single edge, `triage -> __end__`: the drawing says the graph ends at `triage` while the run went on to `auto`. The framework cannot read a destination out of a function body; the annotation is the only declaration. Third, a static `add_edge("triage", "review")` next to the `Command` does not replace the jump, it adds to it: both `auto` and `review` ran for a score of 0.9. LangGraph's own guide says the same: `Command` adds dynamic edges and static edges from the same node still run, so use one or the other for a node.

### Program 3: `Send`, a reducer, `max_concurrency`

```python
# Program 3: Send (dynamic fan-out), the reducer that makes it legal, and max_concurrency. The workers sleep 0.2 s each
# instead of calling a model; the timings are from this machine, one run each.
import threading, time
from typing import Annotated, TypedDict
import operator
from langgraph.graph import StateGraph, START, END
from langgraph.types import Send

class Worker(TypedDict):
    file: str

active = peak = 0
lock = threading.Lock()

def review(w: Worker):
    global active, peak
    with lock:
        active += 1; peak = max(peak, active)
    time.sleep(0.2)
    with lock:
        active -= 1
    return {"summaries": [f"{w['file']}: {len(w['file'])} chars"]}

def build(with_reducer=True):
    class State(TypedDict):
        files: list[str]
        summaries: Annotated[list[str], operator.add] if with_reducer else list[str]
        report: str
    def fan_out(state):
        return [Send("review", {"file": f}) for f in state["files"]]   # one Send per item, the count is known only now
    def join(state):
        return {"report": f"{len(state['summaries'])} files reviewed"}
    b = StateGraph(State)
    b.add_node("review", review); b.add_node("join", join)
    b.add_conditional_edges(START, fan_out, ["review"])
    b.add_edge("review", "join"); b.add_edge("join", END)
    return b.compile()

files = [f"f{i}.py" for i in range(12)]
graph = build()
print(f"{'max_concurrency':>16} {'peak workers':>13} {'seconds':>8} {'summaries':>10}")
for mc in (None, 6, 4, 3, 1):
    peak = 0
    t = time.perf_counter()
    out = graph.invoke({"files": files, "summaries": []}, {"max_concurrency": mc} if mc else {})
    print(f"{str(mc):>16} {peak:>13} {time.perf_counter() - t:>8.2f} {len(out['summaries']):>10}")
print("report:", out["report"])

print("\nwithout a reducer on 'summaries':")
try:
    build(with_reducer=False).invoke({"files": files, "summaries": []})
except Exception as e:
    print(type(e).__name__, str(e).splitlines()[0])

print("\nan empty list of Send objects:")
print(graph.invoke({"files": [], "summaries": []}))
```

**Output:**

```text
 max_concurrency  peak workers  seconds  summaries
            None            12     0.21         12
               6             6     0.40         12
               4             4     0.60         12
               3             3     0.81         12
               1             1     2.41         12
report: 12 files reviewed

without a reducer on 'summaries':
InvalidUpdateError At key 'summaries': Can receive only one value per step. Use an Annotated key to handle multiple values.

an empty list of Send objects:
{'files': [], 'summaries': []}
```

The first table is the fan-out of 12 sleeping workers under five settings of `max_concurrency` (a key of the config you pass to `invoke`). With no cap all 12 ran at once (0.21 s); a cap of 6 gave two waves (0.40 s), a cap of 4 three waves (0.60 s), a cap of 3 four waves (0.81 s), a cap of 1 ran them one after another (2.41 s). The `summaries` key came back with all 12 entries each time: the reducer did its job whatever the timing. Without the reducer the framework refuses the step with `InvalidUpdateError: At key 'summaries': Can receive only one value per step. Use an Annotated key to handle multiple values.` The official page for that error (code `INVALID_CONCURRENT_GRAPH_UPDATE`) gives the same cause and the same fix: several nodes wrote the same key in one step, so give the key a reducer. The last line is a trap worth knowing: the fan-out function returned an **empty list**, the graph ended at once, `join` never ran, and the result has no `report` key at all. A fan-out over zero items needs a route to the next step, or a join that tolerates not running.

### Program 4: two ways to join branches of different length

```python
# Program 4: two ways to join branches of different length. stream_mode="debug" reports, for every node run, the super-step
# it ran in and the state it read.
from typing import Annotated, TypedDict
import operator
from langgraph.graph import StateGraph, START, END

class State(TypedDict):
    log: Annotated[list, operator.add]

def mk(name): return lambda state: {"log": [name]}

def build(join):
    b = StateGraph(State)
    for name in ("a1", "a2", "b", "c"):
        b.add_node(name, mk(name))
    b.add_edge(START, "a1"); b.add_edge("a1", "a2")                # branch A has two nodes
    b.add_edge(START, "b")                                         # branch B has one
    join(b)
    b.add_edge("c", END)
    return b.compile()

variants = {
    "two separate edges   ": lambda b: (b.add_edge("a2", "c"), b.add_edge("b", "c")),
    "one edge from a list ": lambda b: b.add_edge(["a2", "b"], "c"),
}
for name, join in variants.items():
    print(name)
    for ev in build(join).stream({"log": []}, stream_mode="debug"):
        if ev["type"] == "task":
            print(f"   super-step {ev['step']}: {ev['payload']['name']:<3} read {ev['payload']['input']['log']}")
```

**Output:**

```text
two separate edges   
   super-step 1: a1  read []
   super-step 1: b   read []
   super-step 2: a2  read ['a1', 'b']
   super-step 2: c   read ['a1', 'b']
   super-step 3: c   read ['a1', 'b', 'a2', 'c']
one edge from a list 
   super-step 1: a1  read []
   super-step 1: b   read []
   super-step 2: a2  read ['a1', 'b']
   super-step 3: c   read ['a1', 'b', 'a2']
```

`stream_mode="debug"` reports each node run with its super-step number and the state it read. With two separate edges into `c`, the node ran twice: in super-step 2, **together with `a2`**, having read `['a1', 'b']` (half of the work), and again in super-step 3 after `a2`. With one `add_edge(["a2", "b"], "c")` the node ran once, in super-step 3, with all three entries in its input. The list form means "wait for every source". If your join node writes to a database or calls a model, the separate-edge version does that work twice, the first time on incomplete input.

### Program 5: how long does a fan-out take, and what cap does a quota allow?

```python
# Program 5 (standard library only): how long does a fan-out of n equal workers take with a concurrency cap of m?
# And how many workers may run at once under a rate limit? The quota below is a made-up round number, not a provider's.
import math

def seconds(n, m, worker_s, join_s=0.0):
    return math.ceil(n / m) * worker_s + join_s                    # equal workers: ceil(n/m) waves

print("n=12 workers of 0.2 s each")
print(f"{'cap m':>6} {'waves':>6} {'formula s':>10}")
for m in (1, 2, 3, 4, 5, 6, 12):
    print(f"{m:>6} {math.ceil(12 / m):>6} {seconds(12, m, 0.2):>10.1f}")

def max_cap(rpm, worker_s):
    return max(1, math.floor(rpm * worker_s / 60))                  # m workers send m/worker_s requests per second

print("\nwith an assumed quota of 600 requests per minute and one request per worker:")
for worker_s in (0.2, 2, 20):
    print(f"  a worker that takes {worker_s:>4} s: cap at most {max_cap(600, worker_s)}")
```

**Output:**

```text
n=12 workers of 0.2 s each
 cap m  waves  formula s
     1     12        2.4
     2      6        1.2
     3      4        0.8
     4      3        0.6
     5      3        0.6
     6      2        0.4
    12      1        0.2

with an assumed quota of 600 requests per minute and one request per worker:
  a worker that takes  0.2 s: cap at most 2
  a worker that takes    2 s: cap at most 20
  a worker that takes   20 s: cap at most 200
```

For $n$ equal workers of duration $d$ and a cap of $m$ concurrent calls, the run takes about $\lceil n/m \rceil \cdot d$ plus whatever the join takes: 12 workers of 0.2 s at a cap of 4 is 3 waves, 0.6 s, and Program 3 measured 0.60 s. Note the row for $m = 5$: $\lceil 12/5 \rceil = 3$ waves, the same as $m = 4$, so a cap of 5 buys nothing over 4 for this $n$. The second half answers a different question: a quota is a rate, so workers that each send one request and take $d$ seconds send $m/d$ requests per second, and the largest cap that stays under a quota of $R$ requests per minute is $\lfloor R \cdot d / 60 \rfloor$. The 600-per-minute quota is made up; use your provider's real figure from its own page.

### Program 6 and 7: what "no cap" means

```python
# Program 6: what "no cap" means. With max_concurrency unset the workers run on a thread pool of the default size.
import os, threading, time
from typing import Annotated, TypedDict
import operator
from langgraph.graph import StateGraph, START, END
from langgraph.types import Send

active = peak = 0
lock = threading.Lock()
def worker(w):
    global active, peak
    with lock:
        active += 1; peak = max(peak, active)
    time.sleep(0.3)
    with lock:
        active -= 1
    return {"done": [w["i"]]}
class State(TypedDict):
    n: int
    done: Annotated[list, operator.add]
b = StateGraph(State); b.add_node("worker", worker)
b.add_conditional_edges(START, lambda s: [Send("worker", {"i": i}) for i in range(s["n"])], ["worker"])
b.add_edge("worker", END); g = b.compile()
print("os.cpu_count():", os.cpu_count(), "| ThreadPoolExecutor default max_workers = min(32, cpu_count + 4) =", min(32, os.cpu_count() + 4))
for n in (12, 40, 100):
    peak = 0
    g.invoke({"n": n, "done": []})
    print(f"n={n:>3} workers, no cap: most running at once = {peak}")
```

**Output:**

```text
os.cpu_count(): 16 | ThreadPoolExecutor default max_workers = min(32, cpu_count + 4) = 20
n= 12 workers, no cap: most running at once = 12
n= 40 workers, no cap: most running at once = 20
n=100 workers, no cap: most running at once = 20
```

```python
# Program 7: the same fan-out with async nodes and ainvoke. Async workers are not limited by a thread pool.
import asyncio
from typing import Annotated, TypedDict
import operator
from langgraph.graph import StateGraph, START, END
from langgraph.types import Send

active = peak = 0
async def worker(w):
    global active, peak
    active += 1; peak = max(peak, active)
    await asyncio.sleep(0.3)
    active -= 1
    return {"done": [w["i"]]}
class State(TypedDict):
    n: int
    done: Annotated[list, operator.add]
b = StateGraph(State); b.add_node("worker", worker)
b.add_conditional_edges(START, lambda s: [Send("worker", {"i": i}) for i in range(s["n"])], ["worker"])
b.add_edge("worker", END); g = b.compile()

async def main():
    global peak
    for n, cap in ((100, None), (100, 10)):
        peak = 0
        await g.ainvoke({"n": n, "done": []}, {"max_concurrency": cap} if cap else {})
        print(f"ainvoke, n={n}, max_concurrency={cap}: most running at once = {peak}")
asyncio.run(main())
```

**Output:**

```text
ainvoke, n=100, max_concurrency=None: most running at once = 100
ainvoke, n=100, max_concurrency=10: most running at once = 10
```

The words "no cap" mean different things for sync and async code. Sync nodes run on a thread pool, and without `max_concurrency` the size of that pool is the default of Python's `ThreadPoolExecutor`: on this machine (16 logical CPUs) 20 workers, so a fan-out of 100 ran 20 at a time. The reference page for `RunnableConfig.max_concurrency` says the same thing: it is the "maximum number of parallel calls to make", and if you do not set it, it falls back to the default of `ThreadPoolExecutor`. With async nodes and `ainvoke` there is no pool in the way: 100 workers ran 100 at once, and a cap of 10 held them to 10. The same graph is therefore gentle on a provider when run with `invoke` on a small machine and a flood when run with `ainvoke`. Do not depend on the pool size to protect a quota; set the cap.

### Program 8: `Command` and `Send` together

```python
# Program 8: a node can return Command(goto=[Send, Send]): update the state and fan out in one return.
from typing import Annotated, Literal, TypedDict
import operator
from langgraph.graph import StateGraph, START, END
from langgraph.types import Command, Send

class State(TypedDict):
    items: list[str]
    out: Annotated[list[str], operator.add]

def split(state) -> Command[Literal["shout"]]:
    return Command(update={"out": [f"split {len(state['items'])} items"]},
                   goto=[Send("shout", {"items": [it], "out": []}) for it in state["items"]])

def shout(state):
    return {"out": [state["items"][0].upper()]}

b = StateGraph(State)
b.add_node("split", split); b.add_node("shout", shout)
b.add_edge(START, "split"); b.add_edge("shout", END)
print(b.compile().invoke({"items": ["a", "b", "c"], "out": []}))
print("Command.PARENT =", repr(Command.PARENT))
```

**Output:**

```text
{'items': ['a', 'b', 'c'], 'out': ['split 3 items', 'A', 'B', 'C']}
Command.PARENT = '__parent__'
```

A node can return `Command(update=..., goto=[Send(...), ...])`: one return that updates the state and fans out. The last line shows that `Command.PARENT` is the string `'__parent__'`: a node in a subgraph returns `Command(graph=Command.PARENT, goto="node_in_parent")` to jump to a node of the parent graph.

---

## 5. Practical CLI Workflows: Reading a Graph as Data

A graph you built is an object you can interrogate, and doing so is the fastest way to find a routing bug before a request does. These commands ran in the same virtual environment on 2026-12-28.

**Which versions are installed.** Routing behaviour changed between releases (the recursion limit, `Command`, the `version="v2"` result type), so the first line of any bug report is the versions:

```bash
uv pip list --python venv/Scripts/python.exe | grep -E "^(langchain|langchain-core|langgraph|langgraph-checkpoint|langgraph-prebuilt|langsmith) "
```

```text
langchain                   1.7.1
langchain-core              1.9.7
langgraph                   1.3.6
langgraph-checkpoint        4.4.2
langgraph-prebuilt          1.2.0
langsmith                   0.18.3
```

**The graph as nodes and edges, then as Mermaid.** `get_graph()` returns the drawable form; `edges` tells you for every edge whether it is conditional and what its label is. Paste the Mermaid text into any Mermaid renderer (this page's diagrams use the same syntax). The program imports Program 1 (save it as `p1_router.py`) and prints the structure of its graph:

```python
# the real graph of Program 1, read as data: nodes and edges, then the Mermaid text
import sys; sys.argv = ["x"]
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p1_router as p
g = p.graph.get_graph()
print("nodes:", list(g.nodes))
for e in g.edges:
    print(f"{e.source:>10} -> {e.target:<8} {'conditional' if e.conditional else 'static':<12} label={e.data}")
print()
print(g.draw_mermaid(with_styles=False))
```

**Output:**

```text
nodes: ['__start__', 'classify', 'billing', 'faq', 'human', '__end__']
 __start__ -> classify static       label=None
  classify -> billing  conditional  label=None
  classify -> faq      conditional  label=None
  classify -> human    conditional  label=other
   billing -> __end__  static       label=None
       faq -> __end__  static       label=None
     human -> __end__  static       label=None

graph TD;
	__start__ --> classify;
	classify -.-> billing;
	classify -.-> faq;
	classify -. &nbsp;other&nbsp; .-> human;
	billing --> __end__;
	faq --> __end__;
	human --> __end__;
```

Only the edge for the key `other` has a label, because its key (`other`) differs from its target (`human`); for the two keys that equal their node names the label is dropped. If your picture shows edges with no labels and you expected labels, check that the keys of the `path_map` are not the same as the names of the nodes.

**One run, three views.** `stream_mode="updates"` prints what each node returned; `"values"` prints the whole state after each super-step. The first is what you read to see *which route was taken*, the second to see *what the state held at the time*:

```python
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p1_router as p
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
p.model = GenericFakeChatModel(messages=iter(["Billing "]))
inp = {"text": "my invoice is wrong", "label": "", "log": []}
for mode in ("updates", "values"):
    print("stream_mode =", mode)
    for ev in p.graph.stream(inp, stream_mode=mode):
        print("  ", ev)
    p.model = GenericFakeChatModel(messages=iter(["Billing "]))
```

**Output:**

```text
stream_mode = updates
   {'classify': {'label': 'Billing ', 'log': ['classify']}}
   {'billing': {'log': ['billing']}}
stream_mode = values
   {'text': 'my invoice is wrong', 'label': '', 'log': []}
   {'text': 'my invoice is wrong', 'label': 'Billing ', 'log': ['classify']}
   {'text': 'my invoice is wrong', 'label': 'Billing ', 'log': ['classify', 'billing']}
```

The `updates` view shows `classify` returning the raw label `'Billing '` (with its space), then `billing` running. The `values` view shows the initial state, then the state after `classify`, then after `billing`. A routing bug shows up in the `updates` stream as the wrong node name in the second line.

---

## 6. Going Deeper: What the Docs Say and What I Checked

**Super-steps.** The Graph API page (opened 2026-12-28) says that multiple outgoing edges from a node run in parallel in the next super-step, and that nodes in sequence use separate super-steps. Program 4's debug stream confirms it: `a1` and `b` share super-step 1, `a2` and the early `c` share super-step 2. This matters for two reasons. A conditional edge is evaluated *after* the super-step's updates are merged, so the router reads the merged state. And two nodes in one super-step cannot see each other's updates: `c` in super-step 2 read `['a1', 'b']`, not `a2`'s write.

**The router's return value.** The Graph API page lists what a routing function may return: a node name, a list of names, `END`, or `Send` objects, with an optional mapping from the function's output to node names. Program 1 used the dictionary form. Program 3 (`b.add_conditional_edges(START, fan_out, ["review"])`) used a list of possible targets, which is enough for the drawing and for the compile-time check of node names, and it is the right form when the router returns `Send` objects, since a `Send` names its target inside the object. I did not check whether the list form validates unknown names as the dictionary form does; the dictionary form is what Program 1 shows.

**Telling the drawing about a router without a map.** A router with neither a map nor a return annotation is drawn as a single edge to `END` (I ran this: `('a', '__end__')` only). A router annotated `-> Literal["x", "y"]` is drawn with both conditional edges, with no map. Between a map and an annotation, the map is the better choice for a router that normalises strings, because it also gives the compile-time check on node names.

**`Command` and its relatives.** The page lists four fields: `update`, `goto`, `graph` (with `Command.PARENT`, a jump out of a subgraph) and `resume` (the value returned by a paused `interrupt()`, Lesson 16). Only `resume` is meant as an *input* to `invoke`; the others are for returning from nodes. One more rule from the page: passing `Command(update=...)` alone as the input resumes from the latest checkpoint rather than from `START`, which Lesson 15 uses.

**Why a router should not call a model.** A conditional-edge function runs after the node and is not a node itself. I ran a router that calls the scripted model: the `updates` stream showed only the two nodes (`a` and `n`), with no entry for the call, and the state held no trace of it. The design in Lab step 2 puts the model call in the node, returns a `Command`, and so leaves the decision in the stream and, once Lesson 15 adds a checkpointer, in the saved state. That is a design argument from how the pieces fit; the older version of this lesson stated it as a rule, and I treat it as advice.

**What I did not run.** A router using `model.with_structured_output(...)` with a real model, because every model in this lesson is scripted. The method of Program 1 (normalise, look up, fall back) is the part that does not depend on how the label was produced, and it is what the tests of Section 8 check.

---

## 7. Hands-On Lab: Break the Router, Then Cap the Fan-Out

**Goal:** see which model replies reach which node, move the decision into a node, pick a cap from a quota, and predict the time of a fan-out of unequal workers. Save Program 1 as `p1_router.py` in a folder; every script below sits next to it.

### Step 1: a table of replies

```python
# Lab step 1: which scripted labels reach which node? Save Program 1 as p1_router.py (the lab imports its router and path map).
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p1_router as p
labels = ["billing", "Billing ", "BILLING", "faq", "FAQ.", "faq\n", "billing, probably", "security_review ", "", "I think this is about billing", "docs", "human"]
print(f"{'raw label':<34} {'route() key':<12} destination")
fallbacks = 0
for raw in labels:
    key = p.route({"label": raw})
    dest = p.PATH_MAP[key]
    fallbacks += key == "other"
    print(f"{raw!r:<34} {key:<12} {dest}")
print(f"\n{fallbacks} of {len(labels)} labels fell back to 'other'")
```

**Output:**

```text
raw label                          route() key  destination
'billing'                          billing      billing
'Billing '                         billing      billing
'BILLING'                          billing      billing
'faq'                              faq          faq
'FAQ.'                             faq          faq
'faq\n'                            faq          faq
'billing, probably'                other        human
'security_review '                 other        human
''                                 other        human
'I think this is about billing'    other        human
'docs'                             other        human
'human'                            other        human

6 of 12 labels fell back to 'other'
```

Half of the twelve replies fell back to `human`. Three of them are replies a stricter prompt or a structured-output schema would prevent (`'billing, probably'`, `'I think this is about billing'`, `''`), one is a label the graph does not know (`security_review `), one is a plausible new route (`docs`), and one, `human`, is a label that should map to `human` but is not in the map (a bug in the map, not in the model). Reading this table for your own labels is the check: **the fallback is a feature, but its rate is a number you watch**.

### Step 2: the same router as a `Command` node

```python
# Lab step 2: the same router written as a Command node. The classification is now part of the node, so it is in the
# state and in every checkpoint, and there is no separate router function that could read a different field.
import importlib.metadata as md
from typing import Annotated, Literal, TypedDict
import operator
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langgraph.graph import StateGraph, START, END
from langgraph.types import Command

model = GenericFakeChatModel(messages=iter(["Billing ", "FAQ.", "security_review "]))
KNOWN = {"billing", "faq"}

class State(TypedDict):
    text: str
    label: str
    log: Annotated[list, operator.add]

def classify(state) -> Command[Literal["billing", "faq", "human"]]:
    raw = model.invoke(f"Classify: {state['text']}").content
    key = raw.strip().lower().rstrip(".")
    target = key if key in KNOWN else "human"
    return Command(update={"label": key, "log": [f"classify({raw!r})"]}, goto=target)

def step(name): return lambda state: {"log": [name]}

b = StateGraph(State)
b.add_node("classify", classify)
for n in ("billing", "faq", "human"):
    b.add_node(n, step(n)); b.add_edge(n, END)
b.add_edge(START, "classify")
g = b.compile()
for text in ("invoice", "refunds?", "repo"):
    out = g.invoke({"text": text, "label": "", "log": []})
    print(out["label"].ljust(16), out["log"])
print([(e.source, e.target) for e in g.get_graph().edges if e.conditional])
```

**Output:**

```text
billing          ["classify('Billing ')", 'billing']
faq              ["classify('FAQ.')", 'faq']
security_review  ["classify('security_review ')", 'human']
[('classify', 'billing'), ('classify', 'faq'), ('classify', 'human')]
```

The model call and the decision are in one node; the node returns the key it computed in the state (`label`) and the jump in one object. The `Literal` annotation gives three conditional edges in the drawing. The third reply (`'security_review '`) went to `human` through the fallback, and the log shows the raw text of what the model said, which a plain router function cannot write into the state.

### Step 3: pick the cap from a quota

```python
# Lab step 3: choose the cap. 30 workers of 0.5 s each with a made-up quota of 12 requests per second. A cap is safe when cap / 0.5 s <= 12, so cap <= 6.
import math, threading, time
from typing import Annotated, TypedDict
import operator
from langgraph.graph import StateGraph, START, END
from langgraph.types import Send

starts = []                                                       # when each worker started, relative to the run start
lock = threading.Lock(); t0 = 0.0

def worker(w):
    with lock:
        starts.append(time.perf_counter() - t0)
    time.sleep(0.5)
    return {"done": [w["i"]]}

class State(TypedDict):
    n: int
    done: Annotated[list, operator.add]

b = StateGraph(State)
b.add_node("worker", worker)
b.add_conditional_edges(START, lambda s: [Send("worker", {"i": i}) for i in range(s["n"])], ["worker"])
b.add_edge("worker", END)
g = b.compile()

QUOTA_PER_S = 12
print(f"{'cap':>4} {'seconds':>8} {'most requests started in any 1 s window':>40}")
for cap in (30, 10, 6, 3):
    starts.clear(); t0 = time.perf_counter()
    g.invoke({"n": 30, "done": []}, {"max_concurrency": cap})
    secs = time.perf_counter() - t0
    peak = max(sum(1 for s in starts if a <= s < a + 1) for a in [x for x in starts])
    flag = "over quota" if peak > QUOTA_PER_S else "ok"
    print(f"{cap:>4} {secs:>8.2f} {peak:>10} ({flag})")
```

**Output:**

```text
 cap  seconds  most requests started in any 1 s window
  30     0.51         30 (over quota)
  10     1.51         20 (over quota)
   6     2.51         12 (ok)
   3     5.01          6 (ok)
```

The made-up quota is 12 requests per second, and each worker takes 0.5 s, so a cap of $m$ sends $2m$ requests per second: the largest safe cap is 6. The table counts how many workers *started* in the busiest one-second window. Caps of 30 and 10 broke the quota (30 and 20 starts); caps of 6 and 3 stayed within it, at 2.51 s and 5.01 s. The price of the safe cap is time: 2.51 s against 0.51 s. If the quota is real, you pay it.

### Change one thing and predict

Six workers, cap 2. One worker takes 0.4 s and five take 0.1 s. The "waves" formula of Program 5 with the slowest worker says $\lceil 6/2 \rceil \cdot 0.4 = 1.2$ s. **Predict the measured time before opening the answer.**

<details>
<summary>Answer</summary>

The workers are taken from a pool as they free up, not in lock-step waves. One slot is busy with the 0.4 s worker for 0.4 s; the other slot runs the five 0.1 s workers one after another in 0.5 s. The run ends when the slower slot ends:

```python
# Change-one-thing: unequal workers. Six workers; one takes 0.4 s, five take 0.1 s. Cap 2. What does the "waves" formula say, and what happens?
import math, time
from typing import Annotated, TypedDict
import operator
from langgraph.graph import StateGraph, START, END
from langgraph.types import Send

DUR = [0.4, 0.1, 0.1, 0.1, 0.1, 0.1]
def worker(w):
    time.sleep(DUR[w["i"]]); return {"done": [w["i"]]}
class State(TypedDict):
    done: Annotated[list, operator.add]
b = StateGraph(State); b.add_node("worker", worker)
b.add_conditional_edges(START, lambda s: [Send("worker", {"i": i}) for i in range(6)], ["worker"])
b.add_edge("worker", END); g = b.compile()
print("waves formula, using the slowest worker:", f"{math.ceil(6 / 2) * max(DUR):.1f}", "s")
t = time.perf_counter(); g.invoke({"done": []}, {"max_concurrency": 2}); print(f"measured: {time.perf_counter() - t:.2f} s")
```

**Output:**

```text
waves formula, using the slowest worker: 1.2 s
measured: 0.51 s
```

The formula with $\max(d)$ is an upper bound for unequal workers; use the sum of the durations divided by the cap as a lower bound ($0.9 / 2 = 0.45$ s here) and treat the truth as between them.
</details>

### Step 4: read a join

Add a third one-node branch `d` to Program 4 and join all three with one list edge. Predict the super-step of `c` before reading the output.

```python
# Lab step 4: a third branch d joins c through the same list edge.
from typing import Annotated, TypedDict
import operator
from langgraph.graph import StateGraph, START, END

class State(TypedDict):
    log: Annotated[list, operator.add]
def mk(name): return lambda state: {"log": [name]}
b = StateGraph(State)
for name in ("a1", "a2", "b", "d", "c"):
    b.add_node(name, mk(name))
b.add_edge(START, "a1"); b.add_edge("a1", "a2"); b.add_edge(START, "b"); b.add_edge(START, "d")
b.add_edge(["a2", "b", "d"], "c"); b.add_edge("c", END)
for ev in b.compile().stream({"log": []}, stream_mode="debug"):
    if ev["type"] == "task":
        print(f"super-step {ev['step']}: {ev['payload']['name']:<3} read {ev['payload']['input']['log']}")
```

**Output:**

```text
super-step 1: a1  read []
super-step 1: b   read []
super-step 1: d   read []
super-step 2: a2  read ['a1', 'b', 'd']
super-step 3: c   read ['a1', 'b', 'd', 'a2']
```

`c` ran once, in super-step 3, after `a2`, which is in super-step 2 because its branch has two nodes: the join waits for the longest branch, and it read all four earlier writes.

### Stretch

Write a router for five labels of your choice that returns the key `"other"` for anything unknown, and a test that feeds it 20 strings (case changes, spaces, punctuation, an empty string, a sentence) and asserts that the result is always a key of the map. No solution is given.

### What you should have noticed

- A `path_map` catches a wrong *node name* at `compile()`, but a wrong *key* at run time, and the error for it is a bare `KeyError`.
- Without a `Literal` annotation, a `Command` jump is invisible to the drawing; with a static edge beside it, both run.
- A `Send` fan-out with a shared key needs a reducer, and an empty list of `Send`s ends the graph early.
- `max_concurrency` is the only thing between a fan-out and the provider's quota with async nodes, and the thread-pool default of sync nodes is a size you did not choose.
- For unequal workers the "waves" formula is an upper bound.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Some tickets end in a KeyError raised by the router.</b></summary>

**Situation.** The graph works on the test set, but a few percent of live requests fail with `KeyError` from the conditional edge.

**Question.** What do you check?

**Answer.** A router that returns a model's string unchanged will fail on every string it did not expect. Log the raw label for each failed run, then add the test of Lab step 1: feed the router your logged labels plus case, whitespace, punctuation and empty variants, and assert that the result is always a key of the `path_map`. A pass is "every input maps to a key"; a fail is any exception. Then decide for each unknown label: a new route, a normalisation rule, or the fallback. Watch the fallback rate as a metric.
</details>

<details>
<summary><b>Checkpoint 2: A node that writes to a database ran twice for one request.</b></summary>

**Situation.** A join node is called twice per run, once with partial data.

**Question.** How do you confirm the cause and fix it?

**Answer.** Run the graph with `stream_mode="debug"` and read the `task` events: if the join appears in two super-steps and the first read an incomplete state, it has two incoming edges from branches of different length (Program 4). Replace the separate edges with one edge from a list of sources and re-run: the join should appear once, in a later super-step, with the full state. A pass is one task event for the join; a fail is two.
</details>

<details>
<summary><b>Checkpoint 3: The fan-out got slow, or got rate-limited, as inputs grew.</b></summary>

**Situation.** A review graph that took 3 files per request now takes 80.

**Question.** What do you measure and set?

**Answer.** Log the number of `Send` objects per run, and the peak number of workers running at once (the counter pattern of Program 3). Compute the largest cap your quota allows with the formula of Program 5, set `max_concurrency` to it, and re-measure the wall time against $\lceil n/m \rceil \cdot d$. If the run uses `ainvoke`, remember the cap is the only limit. Also test the empty list: a request with zero items must still end with a report, not with a state that has no report key.
</details>

---

## Key takeaways

- **When is a routing mistake caught?** A wrong node name in a `path_map` is caught when the graph is compiled (`ValueError ... found unknown target`), but a router that returns a key the map lacks fails at run time with a bare `KeyError`, so map every result into the key set and add a fallback.
- **What does `Command` add over a conditional edge?** The node returns the state update and the destination in one object, so the two cannot drift apart; annotate the return as `Command[Literal[...]]`, because without it the drawing shows the node ending the graph.
- **What happens if a node has both `Command(goto=...)` and a static edge?** Both run: in Program 2 both `auto` and `review` ran for a score of 0.9, so use one mechanism per node.
- **What does `Send` do?** It runs one node once per item with an input of its own, which is how you fan out when the number of items is known only at run time; the shared output key needs a reducer, or the step fails with `InvalidUpdateError`.
- **How do you join branches of different length?** Use one edge from a list of sources (`add_edge(["a2", "b"], "c")`), which waits for all of them; two separate edges ran the join twice, the first time on half the state.
- **What does `max_concurrency` cap, and what is the default?** The number of parallel node runs in a call, set in the config; unset, sync nodes use the `ThreadPoolExecutor` default (20 workers on this machine) and async nodes run all at once (100 of 100).
- **How long does a capped fan-out take?** About $\lceil n/m \rceil \cdot d$ for equal workers (12 workers of 0.2 s at a cap of 4: 0.6 s, measured 0.60 s), and that is an upper bound when the workers differ.
- **What does an empty list of `Send` objects do?** It ends the graph at once, so the join never runs and the result has no key it would have written.

## Glossary: terms in one line

- **super-step**: one round of the graph in which all due nodes run, then their updates are merged into the state.
- **normal edge**: `add_edge(a, b)`, a fixed transition from `a` to `b`.
- **conditional edge**: `add_conditional_edges(source, router, path_map)`, a router function chooses the next node from the state.
- **path_map**: the mapping from a router's result to a node name, checked for unknown nodes at compile time.
- **Command**: the object a node returns to update the state and choose the next node (`goto`) in one step.
- **Send**: an object holding a node name and that node's own input, used to fan out a node once per item.
- **reducer**: the function attached to a state key (`Annotated[list, operator.add]`) that merges several writes in one step.
- **fan-in**: several branches joining into one node; a single edge from a list waits for all sources.
- **max_concurrency**: a config key that caps how many node runs execute in parallel.
- **fallback key**: the router result used for any label not in the map, such as `"other"` mapped to `human`.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-28.

- [Graph API overview (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/graph-api) - edges, conditional edges, `Send`, `Command` and its fields, the static-versus-dynamic edge rule, the recursion limit, reducers.
- [Use the graph API (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/use-graph-api) - the `Send` map-reduce example and the `Command` example. It does not mention `max_concurrency`; that behaviour comes from the runs above.
- [INVALID_CONCURRENT_GRAPH_UPDATE (LangGraph error reference)](https://docs.langchain.com/oss/python/langgraph/errors/INVALID_CONCURRENT_GRAPH_UPDATE) - the error code of Program 3, its cause and the reducer fix.
- [RunnableConfig.max_concurrency (LangChain reference)](https://reference.langchain.com/python/langchain-core/runnables/config/RunnableConfig/max_concurrency) - "Maximum number of parallel calls to make", with the `ThreadPoolExecutor` default.
- Related lessons: [LangGraph: State and Nodes](../12-langgraph-state-and-nodes/README.md) (reducers), [LangGraph: Cycles and Loops](../14-langgraph-cycles-and-loops/README.md), [Checkpointing and Persistence](../15-checkpointing-and-persistence/README.md) and [Human-in-the-Loop With LangGraph](../16-human-in-the-loop-with-langgraph/README.md) (`Command(resume=...)`).

---

## Next

Continue to **[14-langgraph-cycles-and-loops](../14-langgraph-cycles-and-loops/README.md)**: edges that point backwards, the loops they make, and the recursion limit that stops a loop that never ends.
