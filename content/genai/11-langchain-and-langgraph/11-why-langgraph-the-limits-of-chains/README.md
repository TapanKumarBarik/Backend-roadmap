# Why LangGraph: The Limits of Chains

> **Prerequisites:** [LCEL: The LangChain Expression Language](../05-lcel-the-langchain-expression-language/README.md), [Chains](../06-chains/README.md), and [LangChain Agents](../10-langchain-agents/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Leaving Chains for a Graph:**
> **A chain is the right tool until the program needs to remember where it is.** A loop, a failure you want to resume from, a person who answers tomorrow, two branches that write to the same place and a view of each step as it happens are all the same need: *state that outlives one function call*, kept in a place the framework can see. LangGraph is that place. Use a chain for a single forward pass, and keep chains **inside** the nodes of a graph. Do not move to a graph for fashion: Program 5 measures what it costs.

---

After this lesson you can name the five things a chain cannot do and show each one with a run: a loop you can see (a chain with a loop hidden in a lambda streams one chunk, the same loop as a graph streams every step and saves a checkpoint for each), a crash you can resume (the chain re-ran two paid steps, the graph with a SQLite checkpointer re-ran none), a pause for a person that survives a restart, two parallel branches that write one key (an error without a reducer, a merge with one), and a per-step view. You can also say what a graph costs when you do not need one (about three times a chain with no checkpointer, and more with one), and read what a real small model does inside a revise loop with a cap. The code runs on **langchain-core 1.9.7, langgraph 1.3.6, langgraph-checkpoint 4.4.2, Python 3.12.14, on 2026-12-28**. There is no key and no hosted model. The writer in the loops is a scripted stand-in (said each time: the chain, the graph and the checkpointer are real) except in Program 6, where it is a local Qwen2.5 model.

## 1. The question this lesson answers

LCEL makes a forward pipeline cheap to write: `prompt | model | parser`, with streaming, batching and retries around it. The previous lesson showed that `create_agent` runs a loop on top of a graph. This lesson asks what is wrong with doing the same job with chains, and when the answer is "nothing".

The LangGraph overview, opened for this lesson on 2026-12-28, describes the project as "a low-level orchestration framework and runtime for long-running, stateful agents", names durable execution, streaming and human-in-the-loop among its capabilities, and says to use it "when you need explicit control over state and control flow". The graph API page says that a run "advances in discrete super-steps", that "nodes that run in parallel share one super-step", that the style is "message passing, in the style of Google's Pregel system", and that the recursion limit "caps how many super-steps one run may execute", with a default of 10,007 from version 1.1.4. I did not open the Pregel paper, and nothing in this lesson depends on its details. What matters is the observable behaviour, and each of the five behaviours is measured below.

The five limits of a chain, in the form of questions you can answer with a run:

1. **The loop.** Can the program go back to an earlier step, and can you see each lap?
2. **The crash.** If step 4 of 5 fails, what do you pay for again?
3. **The wait.** Can the program stop for a person, and keep the place across a restart?
4. **The parallel write.** What happens when two branches write the same piece of state?
5. **The view.** Can a caller see the program step by step, and can you see what it knew at each step?

And the sixth question, the honest one: **what does the graph cost when you do not need it?**

The tasks are **constructed by me for this lesson**: a release-note writer that must stay under 15 words, a three-step publishing job whose last step fails once, and an approval step. Nothing in them comes from a real system.

---

## 2. Visual Mental Models

### A chain is a pipe, a graph is a map

```mermaid
flowchart TD
    A["Chain: write then check then done"] --> B["Output only: no way back to write"]
    C["Graph: write then check"] --> D{"words at most 15?"}
    D -->|"yes"| E["end"]
    D -->|"no"| C
```

The top path cannot go back, so any retry is a loop **inside** one step, and from outside that step is a single opaque call. The bottom path puts the loop in the structure: the check's answer decides the next node, and each lap is a step the framework can name, save and show.

### One superstep: what nodes can see

```mermaid
flowchart TD
    S["State at the end of step t"] --> N1["Node A reads this snapshot"]
    S --> N2["Node B reads the same snapshot"]
    N1 --> M["Merge: reducer per key, then save a checkpoint"]
    N2 --> M
    M --> T["State at the end of step t plus 1"]
```

Nodes that run in the same step both read the state from the end of the previous step. Neither sees the other's write. The writes meet at the merge, where a reducer decides how two writes to one key combine, and then the checkpoint is saved. Program 4 prints what node B saw, in parallel and in sequence.

### Chains inside a graph, not instead of it

```mermaid
flowchart TD
    G["Graph: owns state, loops, pauses, saves"] --> N["Node: a function over the state"]
    N --> C["Chain: prompt, model, parser inside the node"]
    C --> N
```

This is the shape most real systems take: the graph owns the control flow and the state, and each node calls an LCEL chain (or a model, or a tool) to do one piece of work. Nothing in the earlier lessons is thrown away.

---

## 3. Worked Example: One Release Note, Three Laps and a Crash

This is a constructed example, and the numbers come from Program 1 and Program 2 below.

A writer (scripted here, a model in a real system) must produce a release note of at most 15 words. Its first draft is **30 words**. A chain `write | check` runs once and returns the 30-word draft with `ok: False`; the retry is the caller's problem. If you hide a retry loop inside one function, the third draft (11 words) is returned after 3 model calls, and the caller sees one call and one result. As a graph, each lap is two steps: `write`, `check`, `write`, `check`, `write`, `check`, with the word counts 30, 17 and 11. Seven checkpoints are saved after the input, one per step, and each holds the whole state at that point: you can read the second draft after the run is over, or restart the run from the 17-word one.

Now the crash. The job has three steps: research (paid), draft (paid) and publish (a service that is down the first time). As a chain, run 1 pays for research and draft, then fails at publish. Run 2 has to start again, so it pays for research and draft a second time: **two paid calls repeated**. As a graph with a SQLite checkpointer, run 1 fails at publish too, but the checkpoint holds the facts and the draft and records that `publish` is next. After a restart (a new connection to the same file and a new compiled graph) `invoke(None, config)` runs **only** `publish`: zero paid calls repeated. The chain is not wrong, it just has nowhere to put what it knew.

<!-- play: genai-lc-crash -->

---

## 4. Runnable Python Example: Six Programs

Setup: a virtual environment with `langchain-core`, `langgraph`, `langgraph-checkpoint-sqlite`, and for Program 6 `transformers` and `torch` (CPU). Each program builds a `StateGraph` with the same few calls: `add_node`, `add_edge`, `add_conditional_edges`, `compile`. They are explained one by one in the next lesson, so here read them as plain wiring.

### Program 1: the write, check and revise loop, three ways

The scripted writer returns three drafts of 30, 17 and 11 words. The chain (1) runs once. The same loop is then hidden inside one `RunnableLambda` (2), and finally written as a graph with a conditional edge (3). The program prints the versions first, then streams the graph's updates and lists its checkpoints.

```python
# Program 1: a write-check-revise loop. One pass as an LCEL chain, a loop hidden inside one RunnableLambda, and the same loop as a LangGraph graph.
import importlib.metadata as md, sys, warnings; warnings.simplefilter("ignore")
from typing import TypedDict
from langchain_core.runnables import RunnableLambda
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
for p in ["langchain-core", "langgraph", "langgraph-checkpoint"]: print(f"{p:<22}{md.version(p)}")
print("Python", sys.version.split()[0])

DRAFTS = ["We have shipped a major update to the export screen that lets every customer of the Orion platform choose between CSV, JSON and Excel formats before downloading any report today",   # the scripted writer: three drafts, each shorter
          "The export screen now lets every Orion customer pick CSV, JSON or Excel before downloading a report",
          "Orion reports can now be exported as CSV, JSON or Excel"]
class Writer:                                    # the stand-in for the model: returns the next scripted draft
    def __init__(self): self.n = 0
    def __call__(self, _prompt): d = DRAFTS[min(self.n, len(DRAFTS) - 1)]; self.n += 1; return d
LIMIT = 15       # the rule: a release note of at most 15 words
words = lambda t: len(t.split())

print("--- 1. one pass as an LCEL chain: write | check")
w = Writer(); chain = RunnableLambda(lambda x: w(x)) | RunnableLambda(lambda d: {"draft": d, "words": words(d), "ok": words(d) <= LIMIT})
print(chain.invoke("release note"), "| model calls:", w.n)

print("--- 2. the loop hidden inside one RunnableLambda")
w = Writer()
def until_ok(x):
    for i in range(4):
        d = w(x)
        if words(d) <= LIMIT: return {"draft": d, "words": words(d), "ok": True, "tries": i + 1}
    return {"draft": d, "ok": False, "tries": 4}
hidden = RunnableLambda(until_ok)
print(hidden.invoke("release note"), "| model calls:", w.n)
w = Writer(); chunks = list(hidden.stream("release note")); print("chunks seen while it runs with .stream():", len(chunks))

print("--- 3. the same loop as a graph")
class S(TypedDict):
    draft: str; words: int; tries: int
w = Writer()
def write(s): return {"draft": w("release note"), "tries": s.get("tries", 0) + 1}
def check(s): return {"words": words(s["draft"])}
def route(s): return END if s["words"] <= LIMIT or s["tries"] >= 4 else "write"
b = StateGraph(S); b.add_node("write", write); b.add_node("check", check)
b.add_edge(START, "write"); b.add_edge("write", "check"); b.add_conditional_edges("check", route, ["write", END])
g = b.compile(checkpointer=InMemorySaver()); cfg = {"configurable": {"thread_id": "t1"}}
for chunk in g.stream({}, cfg, stream_mode="updates"):
    (node, upd), = chunk.items(); print(f"  {node:<6} -> {upd}")
print("final state:", g.get_state(cfg).values, "| model calls:", w.n)
print("checkpoints saved for this run:", len(list(g.get_state_history(cfg))))
for s in reversed(list(g.get_state_history(cfg))): print(f"  checkpoint: step {s.metadata['step']:>2} | source {s.metadata['source']:<5} | next {s.next}")
```

```text
langchain-core        1.9.7
langgraph             1.3.6
langgraph-checkpoint  4.4.2
Python 3.12.14
--- 1. one pass as an LCEL chain: write | check
{'draft': 'We have shipped a major update to the export screen that lets every customer of the Orion platform choose between CSV, JSON and Excel formats before downloading any report today', 'words': 30, 'ok': False} | model calls: 1
--- 2. the loop hidden inside one RunnableLambda
{'draft': 'Orion reports can now be exported as CSV, JSON or Excel', 'words': 11, 'ok': True, 'tries': 3} | model calls: 3
chunks seen while it runs with .stream(): 1
--- 3. the same loop as a graph
  write  -> {'draft': 'We have shipped a major update to the export screen that lets every customer of the Orion platform choose between CSV, JSON and Excel formats before downloading any report today', 'tries': 1}
  check  -> {'words': 30}
  write  -> {'draft': 'The export screen now lets every Orion customer pick CSV, JSON or Excel before downloading a report', 'tries': 2}
  check  -> {'words': 17}
  write  -> {'draft': 'Orion reports can now be exported as CSV, JSON or Excel', 'tries': 3}
  check  -> {'words': 11}
final state: {'draft': 'Orion reports can now be exported as CSV, JSON or Excel', 'words': 11, 'tries': 3} | model calls: 3
checkpoints saved for this run: 8
  checkpoint: step -1 | source input | next ('__start__',)
  checkpoint: step  0 | source loop  | next ('write',)
  checkpoint: step  1 | source loop  | next ('check',)
  checkpoint: step  2 | source loop  | next ('write',)
  checkpoint: step  3 | source loop  | next ('check',)
  checkpoint: step  4 | source loop  | next ('write',)
  checkpoint: step  5 | source loop  | next ('check',)
  checkpoint: step  6 | source loop  | next ()
```

**Reading the output.**

- **Chain: one pass, one verdict.** The 30-word draft came back with `ok: False` after one model call. A chain has no way to say "go back".
- **The loop hidden in a lambda works and is opaque.** It returned the 11-word draft after 3 model calls, and `.stream()` produced **one chunk**: from the outside, three drafts and two rejections are not visible. What a tracing tool shows for this lambda I did not test; this measurement is about what the caller of `.stream()` sees.
- **The graph streams every step**: `write` and `check` three times each, six updates in all, with what each one changed (the word counts 30, 17 and 11). Same result, same three model calls.
- **Eight checkpoints were saved** (here an in-memory saver): one for the input at step -1, and one for each of steps 0 to 6. Each has a `next` field that names the node to run: after step 3 the next node is `check`. This is the record that Program 2 and Program 3 use.
- The `tries` counter in the state, together with the `route` function, is the loop's guard: the loop ends when the note is short enough **or** after four tries. Without the second condition a writer that never gets short enough loops until the recursion limit (the lab measures that).

### Program 2: a crash in the last step, and what each design pays again

Three steps, two of them standing for paid model calls, the last one failing the first time. The program runs the chain twice, then the graph with a `SqliteSaver` on a file, closes everything, opens the file again with a new connection and a new compiled graph, and resumes with `invoke(None, config)`.

```python
# Program 2: a three-step job whose last step fails once. Chain re-run against graph resumed from a SQLite checkpoint, in a second "process" (new objects, same file).
import os, sqlite3, tempfile, warnings; warnings.simplefilter("ignore")
from typing import TypedDict
from langchain_core.runnables import RunnableLambda
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.sqlite import SqliteSaver

CALLS = []                         # every step records itself; research and draft stand for paid model calls
PUBLISH_UP = {"up": False}
def research(x): CALLS.append("research"); return {"facts": "3 sources"}
def draft(x):    CALLS.append("draft");    return {**x, "text": "a draft built from " + x["facts"]}
def publish(x):
    CALLS.append("publish")
    if not PUBLISH_UP["up"]: raise ConnectionError("publishing service is down")
    return {**x, "published": True}

print("--- chain: research | draft | publish")
chain = RunnableLambda(research) | RunnableLambda(draft) | RunnableLambda(publish)
try: chain.invoke({})
except ConnectionError as e: print("run 1: raised", repr(str(e)), "| calls so far:", CALLS)
PUBLISH_UP["up"] = True
print("run 2:", chain.invoke({}), "| all calls:", CALLS, "| paid calls repeated:", CALLS.count("research") - 1 + CALLS.count("draft") - 1)

print("--- graph with a SQLite checkpointer")
class S(TypedDict, total=False):
    facts: str; text: str; published: bool
def build(saver):
    b = StateGraph(S)
    b.add_node("research", lambda s: research(s)); b.add_node("draft", lambda s: {"text": draft(s)["text"]}); b.add_node("publish", lambda s: {"published": publish(s)["published"]})
    b.add_edge(START, "research"); b.add_edge("research", "draft"); b.add_edge("draft", "publish"); b.add_edge("publish", END)
    return b.compile(checkpointer=saver)
CALLS.clear(); PUBLISH_UP["up"] = False
path = os.path.join(tempfile.mkdtemp(), "run.db"); cfg = {"configurable": {"thread_id": "job-1"}}
with SqliteSaver.from_conn_string(path) as saver:
    g = build(saver)
    try: g.invoke({}, cfg)
    except ConnectionError as e: print("run 1: raised", repr(str(e)), "| calls so far:", CALLS)
    st = g.get_state(cfg); print("saved state values:", st.values, "| next node to run:", st.next)
print("file on disk:", os.path.getsize(path), "bytes")
PUBLISH_UP["up"] = True
with SqliteSaver.from_conn_string(path) as saver2:                  # a new connection and a new compiled graph, as after a restart
    g2 = build(saver2)
    print("run 2 (invoke None):", g2.invoke(None, cfg), "| all calls:", CALLS, "| paid calls repeated:", CALLS.count("research") - 1 + CALLS.count("draft") - 1)
```

```text
--- chain: research | draft | publish
run 1: raised 'publishing service is down' | calls so far: ['research', 'draft', 'publish']
run 2: {'facts': '3 sources', 'text': 'a draft built from 3 sources', 'published': True} | all calls: ['research', 'draft', 'publish', 'research', 'draft', 'publish'] | paid calls repeated: 2
--- graph with a SQLite checkpointer
run 1: raised 'publishing service is down' | calls so far: ['research', 'draft', 'publish']
saved state values: {'facts': '3 sources', 'text': 'a draft built from 3 sources'} | next node to run: ('publish',)
file on disk: 20480 bytes
run 2 (invoke None): {'facts': '3 sources', 'text': 'a draft built from 3 sources', 'published': True} | all calls: ['research', 'draft', 'publish', 'publish'] | paid calls repeated: 0
```

**Reading the output.**

- **The chain repeated two paid calls** (`research` and `draft` appear twice in its call list). With three steps the loss is small. With a ten-step job whose steps are model calls of seconds each, a failure in step 9 repeats nine of them.
- **The graph's first run raised the same error**, and the saved state at that moment held the facts and the draft with `next` equal to `('publish',)`: the failing step is known, and the two finished steps are on disk (the file is 20,480 bytes).
- **The resume ran only `publish`**: the call list of the whole graph job is `research`, `draft`, `publish` (failed), `publish` (succeeded). Nothing paid was repeated. The second run used a **new connection and a new compiled graph**, so it did not depend on anything in memory from the first.
- **The resume is `invoke(None, config)`**: `None` as the input means "continue the thread". The `thread_id` in the config is the key; a different thread id would start from the beginning.

What this does not do: it does not retry for you. The failing step ran once and raised, and the caller decided to run again. For retries inside a step, the model and tool retry middleware (previous lesson) and LangGraph's node retry policies are the tools. I did not run node retry policies here.

### Program 3: a person answers the next day

`interrupt(value)` inside a node stops the run and returns the value to the caller. The caller resumes with `Command(resume=answer)`. The program uses a SQLite file, ends the first `with` block (the first "process"), then opens the file again in a second block to answer. It logs every node entry so that you can see what is repeated.

```python
# Program 3: a human decision in the middle of a run, answered from a second "process". What is repeated on resume?
import os, tempfile, warnings; warnings.simplefilter("ignore")
from typing import TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.types import interrupt, Command

LOG = []
class S(TypedDict, total=False):
    text: str; approved: bool; published: bool
def draft(s):   LOG.append("draft");   return {"text": "Orion reports can now be exported as CSV, JSON or Excel"}
def approve(s):
    LOG.append("approve: body entered")               # anything above the interrupt call runs again on resume
    answer = interrupt({"question": "Publish this note?", "text": s["text"]})
    LOG.append(f"approve: got {answer!r}")
    return {"approved": answer == "yes"}
def publish(s): LOG.append("publish"); return {"published": s["approved"]}
def build(saver):
    b = StateGraph(S); b.add_node("draft", draft); b.add_node("approve", approve); b.add_node("publish", publish)
    b.add_edge(START, "draft"); b.add_edge("draft", "approve"); b.add_edge("approve", "publish"); b.add_edge("publish", END)
    return b.compile(checkpointer=saver)
path = os.path.join(tempfile.mkdtemp(), "hitl.db"); cfg = {"configurable": {"thread_id": "note-7"}}
with SqliteSaver.from_conn_string(path) as saver:
    g = build(saver); first = g.invoke({}, cfg)
    print("first invoke returned keys:", sorted(first.keys()))
    print("interrupt payload :", first["__interrupt__"][0].value)
    st = g.get_state(cfg); print("state while paused:", st.values, "| next:", st.next)
print("log before the answer:", LOG)
# ... hours later, a different process opens the same file ...
with SqliteSaver.from_conn_string(path) as saver2:
    g2 = build(saver2); out = g2.invoke(Command(resume="yes"), cfg)
    print("after resume      :", out)
print("log after the answer:", LOG)
```

```text
first invoke returned keys: ['__interrupt__', 'text']
interrupt payload : {'question': 'Publish this note?', 'text': 'Orion reports can now be exported as CSV, JSON or Excel'}
state while paused: {'text': 'Orion reports can now be exported as CSV, JSON or Excel'} | next: ('approve',)
log before the answer: ['draft', 'approve: body entered']
after resume      : {'text': 'Orion reports can now be exported as CSV, JSON or Excel', 'approved': True, 'published': True}
log after the answer: ['draft', 'approve: body entered', 'approve: body entered', "approve: got 'yes'", 'publish']
```

**Reading the output.**

- **The first invoke returned instead of finishing.** The result had the state (`text`) and a special key, `__interrupt__`, with the payload the node passed to `interrupt`. The state at that moment had `next` equal to `('approve',)`.
- **No process had to stay alive.** The second block opened the file with a new connection and a new graph and resumed with `Command(resume="yes")`, and the run finished: `approved` True, `published` True. A design that waits in a Python coroutine for an answer cannot do this; it holds a thread or an event loop, and it dies with the process. I did not measure the memory that a waiting coroutine would hold; the point here is only that no waiting process is needed.
- **The node that asked was run again from its beginning.** The log shows `approve: body entered` **twice**, once before the pause and once on resume, and `draft` only once. On resume the framework re-executes the node, and the `interrupt` call returns the stored answer instead of pausing. Anything in the node **above** the `interrupt` call runs twice: a side effect such as sending an email or charging a card must go **after** it, or in its own node before it. The human-in-the-loop lesson of this track builds on this.

### Program 4: two nodes in the same step

Two nodes, `a` and `b`, both write the key `notes`. The program tries three wirings and then runs the parallel one thirty times to check the merge order.

```python
# Program 4: two nodes in the same step. Same key without a reducer, with a reducer, what each node sees, and the sequential version.
import operator, warnings; warnings.simplefilter("ignore")
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END

class Plain(TypedDict, total=False):
    notes: list
class Merged(TypedDict, total=False):
    notes: Annotated[list, operator.add]         # the reducer: how two writes to one key are combined
    b_saw: int

def a(s): return {"notes": ["note from a"]}
def b(s): return {"notes": ["note from b"], "b_saw": len(s.get("notes", []))}
def run(schema, edges, label):
    g = StateGraph(schema); g.add_node("a", a); g.add_node("b", b)
    for x, y in edges: g.add_edge(x, y)
    g = g.compile()
    try: print(f"{label:<44}", g.invoke({}))
    except Exception as e: print(f"{label:<44} RAISED {type(e).__name__}: {str(e)[:130]}")
parallel = [(START, "a"), (START, "b"), ("a", END), ("b", END)]
sequential = [(START, "a"), ("a", "b"), ("b", END)]
run(Plain, parallel, "1. parallel, no reducer")
run(Merged, parallel, "2. parallel, operator.add reducer")
run(Merged, sequential, "3. sequential a then b, same reducer")
orders = {tuple(StateGraph(Merged).add_node("a", a).add_node("b", b).add_edge(START, "a").add_edge(START, "b").add_edge("a", END).add_edge("b", END).compile().invoke({})["notes"]) for _ in range(30)}
print("4. order of the merged notes over 30 runs:", orders)
```

```text
1. parallel, no reducer                      RAISED InvalidUpdateError: At key 'notes': Can receive only one value per step. Use an Annotated key to handle multiple values.
For troubleshooting, visit: h
2. parallel, operator.add reducer            {'notes': ['note from a', 'note from b'], 'b_saw': 0}
3. sequential a then b, same reducer         {'notes': ['note from a', 'note from b'], 'b_saw': 1}
4. order of the merged notes over 30 runs: {('note from a', 'note from b')}
```

**Reading the output.**

1. **Without a reducer the run raised `InvalidUpdateError`**: "At key 'notes': Can receive only one value per step. Use an Annotated key to handle multiple values." The graph API page says that with no reducer an update overwrites the previous value, and does not say what happens when two nodes write in one step. On this version the answer is an error, which is the safer one: a silent last-writer-wins would be a race.
2. **With `Annotated[list, operator.add]` both notes were kept**, in the order `a`, then `b`. Over 30 runs the order never changed (the set of observed orders has one element), so the merge is deterministic on this install even though the nodes may run concurrently. I did not test whether that holds for nodes that take different amounts of time; this test used instant nodes.
3. **Node `b` saw nothing from node `a`** in the parallel wiring (`b_saw: 0`) and saw a's note in the sequential one (`b_saw: 1`). This is the observable meaning of "nodes that run in parallel share one super-step": they read the same snapshot. A chain's `RunnableParallel` has the same isolation, but its merge is a dictionary keyed by branch name, and any combining is your own code.

### Program 5: what a graph costs when you do not need one

Three trivial steps, three ways: an LCEL chain, a graph with no checkpointer, a graph with an `InMemorySaver` and a graph with a `SqliteSaver` writing to a file. Each runs 300 times and the mean is printed. The program then shows what streaming yields.

```python
# Program 5: what does a graph cost when you do not need one? Three trivial steps as a chain, as a graph, and as a graph with a checkpointer. Plus what streaming shows.
import os, tempfile, time, warnings; warnings.simplefilter("ignore")
from typing import TypedDict
from langchain_core.runnables import RunnableLambda
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.checkpoint.sqlite import SqliteSaver

class S(TypedDict, total=False):
    x: int
inc = lambda s: {"x": s.get("x", 0) + 1}
chain = RunnableLambda(inc) | RunnableLambda(inc) | RunnableLambda(inc)
def graph(saver=None):
    b = StateGraph(S)
    for n in ("one", "two", "three"): b.add_node(n, inc)
    b.add_edge(START, "one"); b.add_edge("one", "two"); b.add_edge("two", "three"); b.add_edge("three", END)
    return b.compile(checkpointer=saver)
N = 300
def timeit(label, fn):
    fn(0); t0 = time.perf_counter()
    for i in range(N): fn(i)
    print(f"{label:<34} {(time.perf_counter() - t0) / N * 1000:7.2f} ms per run (mean of {N})")
timeit("LCEL chain of three lambdas", lambda i: chain.invoke({}))
g0 = graph(); timeit("graph, no checkpointer", lambda i: g0.invoke({}))
g1 = graph(InMemorySaver()); timeit("graph, InMemorySaver", lambda i: g1.invoke({}, {"configurable": {"thread_id": f"t{i}"}}))
with SqliteSaver.from_conn_string(os.path.join(tempfile.mkdtemp(), "o.db")) as sv:
    g2 = graph(sv); timeit("graph, SqliteSaver (file)", lambda i: g2.invoke({}, {"configurable": {"thread_id": f"t{i}"}}))
print("chunks from chain.stream({})                :", len(list(chain.stream({}))))
print("chunks from graph.stream(stream_mode=updates):", len(list(g0.stream({}, stream_mode="updates"))), "| all of them:", list(g0.stream({}, stream_mode="updates")))
```

```text
LCEL chain of three lambdas           0.21 ms per run (mean of 300)
graph, no checkpointer                0.71 ms per run (mean of 300)
graph, InMemorySaver                  1.96 ms per run (mean of 300)
graph, SqliteSaver (file)             7.74 ms per run (mean of 300)
chunks from chain.stream({})                : 1
chunks from graph.stream(stream_mode=updates): 3 | all of them: [{'one': {'x': 1}}, {'two': {'x': 2}}, {'three': {'x': 3}}]
```

**Reading the output.**

- **The graph with no checkpointer cost about three times the chain** (0.71 ms against 0.21 ms per run on this machine), the in-memory saver about nine times, and the file-based saver about thirty-seven times (7.74 ms). An earlier run of the same program gave 0.26, 0.72, 1.86 and 8.75, so read the numbers as an order of magnitude and not as a benchmark: they depend on this CPU and this moment.
- **These steps do nothing.** A real node calls a model that takes hundreds of milliseconds to seconds, and a tool that may take as long, so a few milliseconds of framework per step is not the bill. It becomes the bill only when the steps are trivial and the volume is high, and then a chain is the right tool. The measurement says: **do not use a graph (and certainly not a checkpointer) for a function that is a single forward pass of microseconds.**
- **The streams differ in kind.** `chain.stream` of three lambdas produced one chunk, the final result. `graph.stream` with `stream_mode="updates"` produced three, one per node, each named: the caller can show "step 2 of 3" and what that step changed.

### Program 6: the loop with a real model as the writer

The same graph as Program 1, with Qwen2.5-Instruct as the writer. The first prompt asks for a one-sentence release note from one fact. Each later prompt says how many words the last note had and asks for at most 15. The checker is plain Python (a word count). The loop ends at 15 words or after four tries. The program runs the graph twice (once to stream, once to print the history), so the generations are greedy and identical.

```python
# Program 6: the write-check-revise loop with a real local model (Qwen2.5 Instruct) as the writer. The graph is real, the checker is plain Python.
# usage: python p6.py MODEL
import sys, time, torch, warnings; warnings.simplefilter("ignore")
from typing import TypedDict
from transformers import AutoTokenizer, AutoModelForCausalLM
from langgraph.graph import StateGraph, START, END
NAME = sys.argv[1]; LIMIT = 15
tok = AutoTokenizer.from_pretrained(NAME); lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
def ask(text):
    ids = tok.apply_chat_template([{"role": "user", "content": text}], add_generation_prompt=True, return_tensors="pt", return_dict=True)
    with torch.no_grad(): out = lm.generate(**ids, max_new_tokens=60, do_sample=False)
    return tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip().replace("\n", " ")
FACTS = "The export screen of the Orion platform now lets customers choose CSV, JSON or Excel before they download a report."
class S(TypedDict, total=False):
    draft: str; words: int; tries: int; history: list
def write(s):
    if not s.get("draft"): prompt = f"Write a one-sentence release note from these facts: {FACTS}"
    else: prompt = f"This release note has {s['words']} words: \"{s['draft']}\"\nRewrite it in at most {LIMIT} words. Reply with the note only."
    d = ask(prompt); return {"draft": d, "tries": s.get("tries", 0) + 1}
def check(s): n = len(s["draft"].split()); return {"words": n, "history": (s.get("history") or []) + [n]}
def route(s): return END if s["words"] <= LIMIT or s["tries"] >= 4 else "write"
b = StateGraph(S); b.add_node("write", write); b.add_node("check", check)
b.add_edge(START, "write"); b.add_edge("write", "check"); b.add_conditional_edges("check", route, ["write", END])
g = b.compile()
t0 = time.time()
for chunk in g.stream({}, stream_mode="updates"):
    (node, upd), = chunk.items()
    if node == "write": print(f"  try {upd['tries']}: {upd['draft'][:110]!r}")
    else: print(f"         -> {upd['words']} words")
print(f"{NAME}: words per try {g.invoke({})['history']} ({time.time()-t0:.0f}s for both runs)")
```

```text
  try 1: "The Orion platform's export feature has been updated to allow users to select between CSV, JSON, and Excel for"
         -> 27 words
  try 2: 'Orion platform updates export feature to offer CSV, JSON, and Excel options for direct report downloads.'
         -> 16 words
  try 3: 'Orion platform enhances export capabilities, now offering CSV, JSON, and Excel formats for easy report downloa'
         -> 16 words
  try 4: 'Orion platform expands export options to include CSV, JSON, and Excel for streamlined data downloads.'
         -> 15 words
Qwen/Qwen2.5-1.5B-Instruct: words per try [27, 16, 16, 15] (37s for both runs)
  try 1: "The Orion platform's export feature has been updated to allow users to select between CSV, JSON, and Excel for"
         -> 32 words
  try 2: 'The Orion platform now offers three download options: CSV, JSON, and Excel, streamlining report downloads for '
         -> 19 words
  try 3: 'The Orion platform now supports three download formats: CSV, JSON, and Excel, enhancing efficiency in data ana'
         -> 17 words
  try 4: 'The Orion platform now offers support for three new download formats: CSV, JSON, and Excel, streamlining data '
         -> 19 words
Qwen/Qwen2.5-0.5B-Instruct: words per try [32, 19, 17, 19] (17s for both runs)
```

**Reading the output.**

- **The 1.5B model needed four tries**: 27 words, then 16, 16 and finally 15. It was told the word count and the limit, and twice produced a 16-word note, one over the limit.
- **The 0.5B model never got under the limit**: 32, 19, 17, 19. The loop ended because of the **cap of four tries**, not because the note was short enough, and the last note had 19 words, over the limit. It also **got worse** from the third try to the fourth (17 to 19).
- **What the loop gives you**: the model's improvement is visible and bounded. What it does not give you is a guarantee: after the cap the state holds a note that **fails the check**. The code that follows the loop must look at the words, not only at the end of the run, and decide: publish anyway, truncate, or ask a person. A loop whose exit does not tell you whether it succeeded is a bug waiting.
- **The cost is a call per lap**, each prompt larger than the last if you keep the history. Here the history is not kept (each rewrite prompt carries only the last note), which is a design choice that keeps the cost flat at the price of the model never seeing its earlier mistakes.

---

## 5. Practical CLI Workflows: Reading What a Graph Saved

### Step 1: list the checkpoints of a thread

```text
$ python -c "from myapp import graph; cfg = {'configurable': {'thread_id': 'job-1'}}; [print(s.metadata['step'], s.next) for s in reversed(list(graph.get_state_history(cfg)))]"
```

`myapp`, `graph` and the thread id are yours. Program 1 ended with the same listing, written out as a loop. It prints one line per saved step with the node that would run next: the quickest way to see **where** a run stopped, which node failed and which finished.

### Step 2: look at what the state was at a step

`graph.get_state(config)` returns the latest state, its `values` and its `next`. `get_state_history` returns the older ones, and each is a `StateSnapshot` with its own `config`. Passing that config to `invoke(None, config)` resumes from **that** checkpoint. I did not run that fork-from-the-past form here; it is the basis of the time-travel features, and the persistence lesson covers it.

### Step 3: open the file a SQLite checkpointer wrote

`SqliteSaver` writes a regular SQLite file, so the usual tools open it. This program runs a three-step graph and lists the tables of the file with their row counts:

```python
# List the tables of the file a SqliteSaver wrote, with their row counts after one three-step run.
import os, sqlite3, tempfile, warnings; warnings.simplefilter("ignore")
from typing import TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.sqlite import SqliteSaver
class S(TypedDict, total=False):
    n: int
b = StateGraph(S)
for i in (1, 2, 3): b.add_node(f"s{i}", lambda s: {"n": s.get("n", 0) + 1})
b.add_edge(START, "s1"); b.add_edge("s1", "s2"); b.add_edge("s2", "s3"); b.add_edge("s3", END)
path = os.path.join(tempfile.mkdtemp(), "t.db")
with SqliteSaver.from_conn_string(path) as sv: b.compile(checkpointer=sv).invoke({}, {"configurable": {"thread_id": "j"}})
con = sqlite3.connect(path)
for (name,) in con.execute("select name from sqlite_master where type='table' order by name"):
    print(f"{name:<14} rows: {con.execute(f'select count(*) from {name}').fetchone()[0]}")
```

```text
checkpoints    rows: 5
writes         rows: 6
```

Two tables: `checkpoints` (five rows for a three-step run: the input and one per step, the same count Program 1's listing gave for its run) and `writes` (six rows, apparently the updates the nodes made; I did not check how a resume uses them). I did not inspect the columns, and the format is the library's to change, so read the file for debugging and do not write code against it.

### Step 4: decide, for each program you own, which of the five limits it hits

Write down for a job: does it loop, how much does it cost when a late step fails, does it wait for a person, do any two parts write the same piece of data, who needs to see the steps. If the answer is "no" to all five, a chain is enough, and Program 5 says it is cheaper.

---

## 6. Going Deeper

**Where the state lives.** In a chain, the state is the argument that moves from one `Runnable` to the next, and each step must pass on whatever later steps need (or use `RunnablePassthrough.assign`). In a graph it is a typed object that the framework owns and saves at each step. The first design is simpler to read for three steps. The second is the only one that survives a crash. The decision follows the five questions of this lesson, not the size of the program.

**Reducers are the design decision.** Program 4 shows that the framework refuses ambiguity: two writes to one key in one step is an error until you say how to combine them. `operator.add` on a list appends, and the merge order was stable in the test. Other reducers exist (a function of two values), and the next lesson covers the one used for chat messages. The practical rule: **return only the keys a node changes**, and give every key that more than one node can write a reducer. Returning the whole state from every node combined with an appending reducer duplicates it, which the next lesson measures.

**What a checkpoint costs.** The graph with a file-based checkpointer was the slowest in Program 5, and the file grew (20,480 bytes for a three-step job). With a large state, each saved step writes the state again, so a loop of many laps over a big message list writes a lot. The persistence lesson looks at the size of what is saved and at the other checkpointer back ends.

**The recursion limit again.** The graph API page says the limit caps super-steps and that the default is 10,007 from version 1.1.4, which matches the default I found in the installed source (and `create_agent` sets its own 9,999, as the previous lesson showed). For a loop of your own, the lab measures how many node runs a limit allows: with a limit of 25, a never-satisfied revise loop ran 25 nodes (13 `write` and 12 `check`) and raised `GraphRecursionError`. A cap in the state (`tries`, as in Program 1) is the clean exit. The recursion limit is the safety net below it.

**What a graph does not do for you.** It does not make a model better, it does not retry by itself, and it does not make a side effect safe to repeat. The resume of Program 3 ran the asking node twice, and the resume of Program 2 ran the failed node a second time: a node that charges a card must be written so that running it twice does not charge twice (an idempotency key is the standard answer), and that is your code, not the framework's.

**What I did not test.** I did not run a Postgres checkpointer or any server deployment, so nothing here says how much a hosted checkpointer costs or how it behaves under load. I did not test subgraphs, the `Send` API for fan-out, or node retry policies. I did not compare against a hand-written state machine with a database (a competent alternative: a table of jobs and a worker loop), which gives you the same properties with more code and more control. LangGraph's value is that the properties come with the same three calls that define the flow.

**When to leave a graph for a chain.** The measured cost in Program 5 is small in absolute terms and large in relative terms. A request-response endpoint that does retrieval, a prompt and a parse, in a few hundred milliseconds with no loop and no wait, is a chain. A nightly batch that does the same on a million items is a chain too, with the batch method and retries. The moment one of the five limits bites, change shape, and keep the chain as the body of a node.

---

## 7. Hands-On Lab: Where a Crash Lands, and What a Limit Does to a Loop

**Goal.** Measure the repeated work after a crash at each position, see what a recursion limit does to a loop with no cap of its own, and predict what happens when you call a finished thread again. Outputs below are from the lab code, run on this machine.

### Step 1: crash at each step of a five-step job

For each position `k` from 1 to 5, the service fails once at step `k`. The program counts every call made by the chain (run, then run again) and by the graph (run, then resume from a SQLite file).

```python
# Lab: where a crash lands. Five paid steps, the service fails once at step k. Paid calls with a chain re-run and with a checkpointed graph.
import os, tempfile, warnings; warnings.simplefilter("ignore")
from typing import TypedDict
from langchain_core.runnables import RunnableLambda
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.sqlite import SqliteSaver
class S(TypedDict, total=False):
    n: int
def make(calls, fail_at, up):
    def step(i):
        def f(s):
            calls.append(i)
            if i == fail_at and not up["up"]: raise ConnectionError(f"step {i} failed")
            return {"n": s.get("n", 0) + 1}
        return f
    return step
print(f"{'crash at step':>14} {'chain: paid calls (run 1 + re-run)':>38} {'graph: paid calls (run 1 + resume)':>36}")
for k in range(1, 6):
    calls, up = [], {"up": False}; step = make(calls, k, up)
    chain = RunnableLambda(step(1)) | RunnableLambda(step(2)) | RunnableLambda(step(3)) | RunnableLambda(step(4)) | RunnableLambda(step(5))
    try: chain.invoke({})
    except ConnectionError: pass
    up["up"] = True; chain.invoke({}); c = len(calls)
    calls, up = [], {"up": False}; step = make(calls, k, up)
    b = StateGraph(S)
    for i in range(1, 6): b.add_node(f"s{i}", step(i))
    b.add_edge(START, "s1")
    for i in range(1, 5): b.add_edge(f"s{i}", f"s{i+1}")
    b.add_edge("s5", END)
    cfg = {"configurable": {"thread_id": "j"}}
    with SqliteSaver.from_conn_string(os.path.join(tempfile.mkdtemp(), "l.db")) as sv:
        g = b.compile(checkpointer=sv)
        try: g.invoke({}, cfg)
        except ConnectionError: pass
        up["up"] = True; g.invoke(None, cfg)
    print(f"{k:>14} {c:>38} {len(calls):>36}")
print("(a job with no failure makes 5 calls)")
```

```text
 crash at step     chain: paid calls (run 1 + re-run)   graph: paid calls (run 1 + resume)
             1                                      6                                    6
             2                                      7                                    6
             3                                      8                                    6
             4                                      9                                    6
             5                                     10                                    6
(a job with no failure makes 5 calls)
```

**Reading.** A job with no failure makes 5 calls. The graph made **6** calls in every row: five steps plus the failing step run a second time. The chain made 6, 7, 8, 9 and 10: five steps plus the `k` steps it had finished or started before the crash, run again. When the crash is in step 1 the two are equal (nothing had been paid yet); when it is in step 5 the chain paid for the whole job twice. The saving is exactly the work done before the failure, and it grows with the position of the failure. Which position is likely depends on your job: failures in the last step (a publish, a payment, a write) are common, because that is where the program touches the outside world.

### Step 2: a loop with no cap of its own

The check always says 30 words, so the loop never ends by itself. The program runs it with four recursion limits.

```python
# Lab: a loop that never satisfies its check, ended by the recursion limit. How many node runs happen, and what the caller gets.
import warnings; warnings.simplefilter("ignore")
from typing import TypedDict
from langgraph.graph import StateGraph, START, END
RUNS = []
class S(TypedDict, total=False):
    words: int
def write(s): RUNS.append("write"); return {}
def check(s): RUNS.append("check"); return {"words": 30}
def route(s): return END if s["words"] <= 15 else "write"
b = StateGraph(S); b.add_node("write", write); b.add_node("check", check)
b.add_edge(START, "write"); b.add_edge("write", "check"); b.add_conditional_edges("check", route, ["write", END])
g = b.compile()
for n in (4, 5, 10, 25):
    RUNS.clear()
    try: g.invoke({}, {"recursion_limit": n}); r = "returned"
    except Exception as e: r = type(e).__name__
    print(f"recursion_limit={n:>2}: node runs {len(RUNS):>2} ({RUNS.count('write')} write, {RUNS.count('check')} check) -> {r}")
```

```text
recursion_limit= 4: node runs  4 (2 write, 2 check) -> GraphRecursionError
recursion_limit= 5: node runs  5 (3 write, 2 check) -> GraphRecursionError
recursion_limit=10: node runs 10 (5 write, 5 check) -> GraphRecursionError
recursion_limit=25: node runs 25 (13 write, 12 check) -> GraphRecursionError
```

**Reading.** The number of node runs is equal to the limit in every row (4, 5, 10, 25): the limit counts node runs, and the loop made exactly that many before the error. With limit 5 the run ended in the middle of a lap (3 `write`, 2 `check`). In all four rows the caller received `GraphRecursionError`. With a `tries` counter in the state, as in Program 1, the loop ends with a result; with the recursion limit alone it ends with an exception, and the work done is in the checkpoint if there is one.

### Step 3: time the framework on your own steps

Take Program 5 and replace the three lambdas with two or three of your real steps (a call to a model, a database query). Look at the share of the total that the graph adds. If it is small, the graph is free for you. If you are measuring a microsecond function, the share is large and you do not need a graph.

### Change one thing and predict

In Program 2's graph, the job has finished and the thread `j` holds its final state. Call `invoke(None, config)` on that finished thread, and then call `invoke({}, config)` on it. **Predict** for each call which nodes run and what comes back.

<details>
<summary>Answer</summary>

The lab code and its output are real:

```python
# Lab, change one thing: call a finished thread again. Program 2's graph, thread already completed.
import os, tempfile, warnings; warnings.simplefilter("ignore")
from typing import TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.sqlite import SqliteSaver
CALLS = []
class S(TypedDict, total=False):
    facts: str; text: str
def research(s): CALLS.append("research"); return {"facts": "3 sources"}
def draft(s): CALLS.append("draft"); return {"text": "draft from " + s["facts"]}
b = StateGraph(S); b.add_node("research", research); b.add_node("draft", draft)
b.add_edge(START, "research"); b.add_edge("research", "draft"); b.add_edge("draft", END)
cfg = {"configurable": {"thread_id": "j"}}
with SqliteSaver.from_conn_string(os.path.join(tempfile.mkdtemp(), "f.db")) as sv:
    g = b.compile(checkpointer=sv)
    print("first run     :", g.invoke({}, cfg), "| calls:", CALLS)
    CALLS.clear(); print("invoke(None)  :", g.invoke(None, cfg), "| calls:", CALLS)
    CALLS.clear(); print("invoke({}) on the same thread:", g.invoke({}, cfg), "| calls:", CALLS)
    print("checkpoints on the thread:", len(list(g.get_state_history(cfg))))
```

```text
first run     : {'facts': '3 sources', 'text': 'draft from 3 sources'} | calls: ['research', 'draft']
invoke(None)  : {'facts': '3 sources', 'text': 'draft from 3 sources'} | calls: []
invoke({}) on the same thread: {'facts': '3 sources', 'text': 'draft from 3 sources'} | calls: ['research', 'draft']
checkpoints on the thread: 8
```

`invoke(None, config)` on a finished thread **ran no node** and returned the final state: there is nothing left to do, so the call is safe to repeat (it is idempotent). `invoke({}, config)` is a **new input** on the same thread: it ran `research` and `draft` again from the start, with the old state as the starting point, and the thread's history grew (eight checkpoints in all). The difference matters when a worker is retried by a queue: resuming with `None` is the safe form for "continue what you were doing"; sending the input again starts a new run on the thread and repeats the paid work.
</details>

### Stretch

Take Program 1's graph and add a node `escalate` that runs when the cap of four tries is reached with a note that still fails the check, and writes a field `needs_human` into the state. Run it with a writer that never gets short enough (reuse the `Writer` class with only the 30-word draft) and read the final state and the checkpoint list. No solution is given.

### What you should have noticed

A graph earns its place through five properties, each of which Program 1 to 4 measured with a run: the lap is visible, a crash costs only the failed step, a wait survives a restart, a parallel write is either an error or a defined merge, and each step is a thing you can look at. It costs about a factor of three in framework time per step with no checkpointer, and more with one, and that is only large when the steps are tiny. A loop needs a cap of its own, because the safety net raises an exception and the cap gives you a result.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A nightly job fails at its last step and the rerun costs as much as the whole job.</b></summary>

**Situation.** A multi-step job (extract, summarise with a model, then write to a downstream system) is built as a chain. When the write fails, the whole job is run again, repeating the model calls.

**Question.** What do you check and what do you change?

**Answer.** Count what is repeated, as Program 2 and lab step 1 did: a failure at position `k` repeats the `k - 1` steps before it. If those steps are paid or slow, give the job a durable thread: compile the same steps as a graph with a checkpointer (a SQLite file for a single machine, a database for several), run it with a stable thread id (the job's id, not a random one) and resume with `invoke(None, config)`. Then check the writes: the failed step will run a second time, so make it safe to repeat. Measure with a scripted failure at each position before you rely on it.
</details>

<details>
<summary><b>Checkpoint 2: An approval step sends the same notification twice.</b></summary>

**Situation.** A node sends a Slack message asking for approval and then calls `interrupt` to wait. After the answer arrives, the team sees two messages for one request.

**Question.** Why, and what is the fix?

**Answer.** On resume the node runs again from its start, and the `interrupt` call returns the stored answer (the log in Program 3 shows the body entered twice). Everything above the `interrupt` call runs on both passes. Move the notification into its own node before the one that waits, or give the message an idempotency key so the second send is ignored. Test it with the two-process pattern of Program 3 and a log, not by reading the code.
</details>

<details>
<summary><b>Checkpoint 3: A revise loop "finished" and the result is wrong.</b></summary>

**Situation.** A write-and-check loop ends, the caller publishes the final note, and the note breaks the rule that the checker enforces.

**Question.** What went wrong, and how do you make it visible?

**Answer.** The loop ended because of its cap (or the recursion limit), not because the check passed: Program 6's 0.5B model ended at 19 words against a limit of 15. A loop's exit has two meanings, success and giving up, and the state must say which. Add a field the final node sets (`passed` true or false, or a separate escalation node) and make the caller read it. Test it with a writer that never passes, as in the stretch exercise, and assert that the result says it failed.
</details>

---

## Key takeaways

- **What does a chain lack?** Somewhere to keep state between steps. Everything else in this lesson follows: a loop that is visible, a resume after a crash, a wait for a person, a defined merge for parallel writes and a per-step view.
- **Is a loop inside a lambda a loop?** It works, and from outside it is one call: `.stream()` gave one chunk for three drafts, while the graph streamed each of its six node runs and saved eight checkpoints.
- **What does a crash cost with and without a checkpointer?** In the lab the graph always paid for the failed step once more (6 calls for a 5-step job), and the chain paid for every step before the crash again (6 to 10 calls).
- **Can a wait survive a restart?** Yes, with a durable checkpointer: the run paused with `interrupt`, a new connection and a new graph answered it, and the run finished. The asking node ran twice, so side effects belong after the interrupt or in an earlier node.
- **What happens when two nodes write the same key in one step?** `InvalidUpdateError` without a reducer, and a merge with one (`operator.add` kept both notes, in the same order over 30 runs). Nodes in one step do not see each other's writes.
- **What does a graph cost?** For three empty steps, about 3 times a chain with no checkpointer, about 9 with an in-memory one and about 37 with a file (0.21, 0.71, 1.96 and 7.74 ms). Real steps take far longer, so the cost matters only for tiny, high-volume functions.
- **Does a revise loop guarantee a result?** No. The real 0.5B model never got below 15 words in four tries. Record in the state whether the check passed, and do not treat the end of a run as success.
- **How should the loop be capped?** With a counter in the state and a route that reads it. The recursion limit is the net below it, and it raises an exception: 25 node runs for a limit of 25 in the lab.

---

## Glossary: terms in one line

- **chain**: a forward pipeline of runnables, here built with the `|` operator, where each step passes its output to the next.
- **graph**: nodes and edges over a shared state, compiled into a runnable that can loop, pause and resume.
- **state**: the typed object that a graph keeps and passes to every node.
- **node**: a function that reads the state and returns the keys it changes.
- **super-step**: one round of the graph engine, in which the active nodes read the same snapshot and their writes are merged.
- **reducer**: the rule that combines two writes to one state key, such as appending to a list.
- **checkpoint**: a saved copy of the state after a step, with the node that runs next.
- **thread id**: the key under which a run's checkpoints are stored and resumed.
- **interrupt**: a pause inside a node that returns a value to the caller and waits for a resume value.
- **recursion limit**: the cap on node runs in one invocation, which raises an error when exceeded.

---

## Further Reading & Sources

Opened for this lesson on 2026-12-28:

- [LangGraph overview](https://docs.langchain.com/oss/python/langgraph/overview) - the framework's purpose, durable execution, streaming, human-in-the-loop, and when to use it rather than LangChain agents.
- [LangGraph graph API](https://docs.langchain.com/oss/python/langgraph/graph-api) - super-steps, message passing in the style of Pregel, reducers, and the recursion limit with its default of 10,007 from 1.1.4.
- [LangGraph persistence](https://docs.langchain.com/oss/python/langgraph/persistence) and [workflows and agents](https://docs.langchain.com/oss/python/langgraph/workflows-agents) - checkpoints, threads and the workflow patterns the next lessons build on.
- [LangChain docs: agents](https://docs.langchain.com/oss/python/langchain/agents) - the 9,999 step limit that `create_agent` sets, for the comparison in the going-deeper section.
- Source of the installed `langgraph` package, read while writing: the default recursion limit and its environment variable in `langgraph/_internal/_config.py`.
- The Pregel paper (Malewicz et al., 2010) is named by the docs and was not opened for this lesson.
- The release-note writer, the publishing job and every number in the programs: this lesson. Nothing in it comes from a real incident or a real company.

## Next

[LangGraph: State and Nodes](../12-langgraph-state-and-nodes/README.md)
