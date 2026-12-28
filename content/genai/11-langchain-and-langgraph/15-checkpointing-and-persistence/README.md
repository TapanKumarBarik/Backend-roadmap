# Checkpointing and Persistence

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory
>
> **Prerequisites:** [LangGraph: State and Nodes](../12-langgraph-state-and-nodes/README.md), [LangGraph: Edges and Conditional Routing](../13-langgraph-edges-and-conditional-routing/README.md) and [LangGraph: Cycles and Loops](../14-langgraph-cycles-and-loops/README.md).

> [!TIP]
> **The Golden Rule of Checkpointing:**
> **A checkpoint is the whole state, saved at every super-step, under a thread id you choose.** Everything else follows: the same thread id continues a conversation, a new one starts clean; a failed run can resume from the last saved step, with the nodes that already finished not run again; any saved step can be replayed or forked; and the storage grows with the square of the steps, because each checkpoint carries everything. So pick the backend for the failure you must survive (a RAM saver does not survive a restart), pick the durability mode for the crash you must survive (the default does not survive a kill), keep what is large or secret out of the state or encrypt it, and delete threads you no longer need.

---

After this lesson you can compile a graph with a checkpointer, keep one conversation per `thread_id`, read the saved state and its history, resume a failed run without repeating the nodes that finished, replay and fork from an earlier checkpoint, say what each of the three durability modes loses when a process is killed, measure what a thread costs on disk, and tell apart what a checkpointer remembers (one thread) from what a store remembers (across threads). Every program was run on **Python 3.12.14, langgraph 1.3.6, langgraph-checkpoint 4.4.2, langgraph-checkpoint-sqlite 3.2.0, langchain-core 1.9.7, on 2026-12-28**. There is no model and no key: the "model" of the chat examples is a plain function that counts the messages it has seen, so the output is deterministic and the graph and the checkpointers around it are the real ones. PostgreSQL is described from the documentation only: nothing here ran against it.

## 1. The question this lesson answers

What happens to the state of a graph between two calls, and between a crash and a restart?

Without a checkpointer a compiled graph is a function: you pass state in, you get state out, and nothing is kept. That is enough for a one-shot script and not enough for a chat that spans requests, a job that takes minutes and may fail halfway, or a person who must approve something tomorrow (Lesson 16). The checkpointer is the part that turns the graph into something with a memory of its own runs. The questions of this lesson are practical: what exactly is saved, when, where, how large, what survives which failure, and how you read it back.

---

## 2. Visual Mental Models: Threads, Checkpoints, Recovery

### A thread is a chain of checkpoints

```mermaid
flowchart TD
    I["step -1: input, next = START"] --> C0["step 0: next = reply"]
    C0 --> C1["step 1: reply done, next = none"]
    C1 --> I2["step 2: second input"]
    I2 --> C2["step 3: next = reply"]
```

Each box is a **checkpoint**: a snapshot of every state key at the end of a super-step, with the names of the nodes that would run next. The checkpointer saves one at each step and groups them under the `thread_id` you pass in the config. The second call on the same thread starts from the last checkpoint of the first and adds its own input on top (Program 1 shows the merged state). A different thread id starts a new chain from nothing.

### Recovery after a failure inside a super-step

```mermaid
flowchart TD
    A["a: finished, saved"] --> B1["b1: finished, its write is saved"]
    A --> B2["b2: raised an error"]
    B2 --> R["resume: invoke with None"]
    R --> B2b["only b2 runs again, then c"]
```

When one of two parallel nodes fails, the other one's result is kept as a *pending write* on the checkpoint. A resume runs only what did not finish. Program 3 shows the call log: `a` and `b1` are not called again.

### Replay and fork

```mermaid
flowchart TD
    H["checkpoint before the joke node"] --> P["replay: run forward again, same state"]
    H --> F["fork: update_state, then run forward"]
    F --> N["a new branch, the old history stays"]
```

Time travel starts from a saved checkpoint. A **replay** runs the nodes after it again with the state it had; a **fork** first writes changed values with `update_state`, which creates a new checkpoint, and runs forward from that. Neither deletes the old history (Program 6 counts 8 checkpoints after one replay and one fork of a 4-checkpoint thread).

---

## 3. Worked Example: What Two Turns and a Crash Leave Behind

> [!NOTE]
> **A constructed scenario, not a real incident.** The conversation turns, the 500-character strings and the traffic numbers are chosen to make the arithmetic visible. Every output in this lesson comes from a run; the traffic figure in Lab step 4 is explicitly made up.

A chat graph has one node, `reply`. A user sends "hello" on thread `alice`; then, in a *separate process*, "do you remember me?" on the same thread. With a SQLite file as checkpointer, the second process answers "I have seen 3 messages so far": the first process's two messages (the question and the reply) were read from disk, the new question was appended, and the node counted three. A user on thread `bob` is told "1 message": a thread is a separate chain. In the file, `alice` has 6 checkpoints (three per turn: the input, the start of the node, the end of the node) and `bob` has 3. The **crash** half of the example is a three-node graph `a -> b -> c` whose last node kills the process. With the default settings the file holds a single early checkpoint and nothing of `a` and `b`; with the most durable setting it holds four checkpoints and `next = ('c',)`, so a restart can continue from `c`. Section 4 prints each of those numbers.

---

## 4. Runnable Python Example: Threads, Resume, Durability, Time Travel

The programs need `langgraph` and `langgraph-checkpoint-sqlite` (`uv pip install langchain langchain-core langgraph langgraph-checkpoint-sqlite`; Program 7 also needs `pycryptodome`). They are plain code blocks, not Run-button blocks.

### Program 1: a thread, its checkpoints and its history

```python
# Program 1: a checkpointer, a thread_id, and what one checkpoint holds.
# The "model" is a plain scripted function (it counts what it has seen), so the output is deterministic; the graph and the
# checkpointer are the real langgraph ones.
import importlib.metadata as md, platform
from langgraph.graph import StateGraph, START, END, MessagesState
from langgraph.checkpoint.memory import InMemorySaver
from langchain_core.messages import AIMessage

print("python", platform.python_version(), "| langgraph", md.version("langgraph"), "| langgraph-checkpoint", md.version("langgraph-checkpoint"))

def reply(state):
    return {"messages": [AIMessage(content=f"I have seen {len(state['messages'])} messages so far")]}

b = StateGraph(MessagesState)
b.add_node("reply", reply)
b.add_edge(START, "reply"); b.add_edge("reply", END)
graph = b.compile(checkpointer=InMemorySaver())

def ask(thread, text):
    out = graph.invoke({"messages": [("user", text)]}, {"configurable": {"thread_id": thread}})
    return out["messages"][-1].content

print("thread alice, turn 1:", ask("alice", "hello"))
print("thread alice, turn 2:", ask("alice", "and again"))
print("thread bob,   turn 1:", ask("bob", "hello"))
print("thread alice, turn 3:", ask("alice", "still here?"))

snap = graph.get_state({"configurable": {"thread_id": "alice"}})
print("\nthe latest checkpoint of thread alice:")
print("  values   :", [m.content for m in snap.values["messages"]])
print("  next     :", snap.next)
print("  metadata :", snap.metadata)
print("  created  :", snap.created_at)
print("  config   :", {k: (v[:13] + "...") if k == "checkpoint_id" else v for k, v in snap.config["configurable"].items()})

print("\nthe history of thread alice, newest first:")
print(f"{'step':>5} {'source':<7} {'next':<14} messages")
for s in graph.get_state_history({"configurable": {"thread_id": "alice"}}):
    print(f"{s.metadata['step']:>5} {s.metadata['source']:<7} {str(s.next):<14} {len(s.values.get('messages', []))}")
```

**Output:**

```text
python 3.12.14 | langgraph 1.3.6 | langgraph-checkpoint 4.4.2
thread alice, turn 1: I have seen 1 messages so far
thread alice, turn 2: I have seen 3 messages so far
thread bob,   turn 1: I have seen 1 messages so far
thread alice, turn 3: I have seen 5 messages so far

the latest checkpoint of thread alice:
  values   : ['hello', 'I have seen 1 messages so far', 'and again', 'I have seen 3 messages so far', 'still here?', 'I have seen 5 messages so far']
  next     : ()
  metadata : {'source': 'loop', 'step': 7, 'parents': {}}
  created  : 2026-12-28T11:21:39.868189+00:00
  config   : {'thread_id': 'alice', 'checkpoint_ns': '', 'checkpoint_id': '1f202b0d-a1c1...'}

the history of thread alice, newest first:
 step source  next           messages
    7 loop    ()             6
    6 loop    ('reply',)     5
    5 input   ('__start__',) 4
    4 loop    ()             4
    3 loop    ('reply',)     3
    2 input   ('__start__',) 2
    1 loop    ()             2
    0 loop    ('reply',)     1
   -1 input   ('__start__',) 0
```

Read three things. **The turns:** on thread `alice` the node saw 1, then 3, then 5 messages, because each call added the user's message to the saved list (the messages key has a reducer, Lesson 12) and the saved reply stayed; `bob` saw 1 message, a fresh chain. **The snapshot:** `get_state` returns a `StateSnapshot`: `values` (the state), `next` (the nodes still to run, empty here because the run finished), `metadata` (the `source` is `loop` for a step of the graph, `input` for the write of a new input, and the step number), `created_at`, a `config` that carries the `checkpoint_id` of this snapshot, and a `parent_config` that points to the previous one. **The history:** three calls made nine checkpoints, numbered from -1 (the first input) to 7, newest first. Each call adds three: an `input` checkpoint with `next = ('__start__',)`, one with `next = ('reply',)`, and one with `next = ()`. That is the unit to count when you size storage.

### Program 2: the same graph on a SQLite file, across processes

`chat.py` (below) is the graph of Program 1 with `SqliteSaver.from_conn_string(db)` instead of `InMemorySaver`. The scripted reply counts the saved messages; no model is called.

```python
# Program 2 (save as chat.py): the same graph on a SQLite file, so the conversation survives the process.
# usage: python chat.py DB THREAD "message"      (a scripted reply; no model is called)
import sys
from langgraph.graph import StateGraph, START, END, MessagesState
from langgraph.checkpoint.sqlite import SqliteSaver
from langchain_core.messages import AIMessage

def reply(state):
    return {"messages": [AIMessage(content=f"I have seen {len(state['messages'])} messages so far")]}

b = StateGraph(MessagesState)
b.add_node("reply", reply)
b.add_edge(START, "reply"); b.add_edge("reply", END)

db, thread, text = sys.argv[1:4]
with SqliteSaver.from_conn_string(db) as saver:
    graph = b.compile(checkpointer=saver)
    out = graph.invoke({"messages": [("user", text)]}, {"configurable": {"thread_id": thread}})
    print(f"[{thread}] {out['messages'][-1].content}")
```

Run it three times from a shell. Each run is a separate Python process, so anything the second one knows came from the file:

```text
$ python chat.py chat.db alice "hello"
[alice] I have seen 1 messages so far
$ python chat.py chat.db alice "do you remember me?"   # a new process
[alice] I have seen 3 messages so far
$ python chat.py chat.db bob "hello"
[bob] I have seen 1 messages so far
$ python -c "..."   # runs: select thread_id, count(*), max(length(checkpoint)) from checkpoints group by thread_id
alice|6|1382
bob|3|948
```

The second process answered "3 messages" and the file holds 6 checkpoints for `alice` (largest 1,382 bytes) and 3 for `bob`. `SqliteSaver.from_conn_string` is a context manager, so the connection is closed when the block ends; constructing `SqliteSaver(connection)` directly also works but is not a context manager (I tried it with `with` and got a `TypeError`).

### Program 3: a failure inside a super-step, and the resume

```python
# Program 3: a node fails in the middle of a super-step. What was saved, and what runs again on resume?
# Graph: a -> (b1 and b2 in parallel) -> c. b2 fails the first time. The call log shows which nodes ran in each attempt.
import operator
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.sqlite import SqliteSaver

class State(TypedDict):
    log: Annotated[list, operator.add]

calls = []
fail = {"b2": True}
def ok(name):
    def node(state):
        calls.append(name); return {"log": [name]}
    return node
def b2(state):
    calls.append("b2")
    if fail["b2"]:
        raise RuntimeError("tool timeout")
    return {"log": ["b2"]}

b = StateGraph(State)
b.add_node("a", ok("a")); b.add_node("b1", ok("b1")); b.add_node("b2", b2); b.add_node("c", ok("c"))
b.add_edge(START, "a"); b.add_edge("a", "b1"); b.add_edge("a", "b2"); b.add_edge(["b1", "b2"], "c"); b.add_edge("c", END)

with SqliteSaver.from_conn_string(":memory:") as saver:
    graph = b.compile(checkpointer=saver)
    config = {"configurable": {"thread_id": "job-1"}}
    try:
        graph.invoke({"log": []}, config)
    except RuntimeError as e:
        print("attempt 1 raised:", e, "| nodes called:", calls)
    snap = graph.get_state(config)
    print("saved state:", snap.values, "| next:", snap.next)
    print("tasks:", [(t.name, t.error) for t in snap.tasks])
    fail["b2"] = False; calls.clear()
    print("attempt 2 (invoke with None):", graph.invoke(None, config), "| nodes called:", calls)
```

**Output:**

```text
attempt 1 raised: tool timeout | nodes called: ['a', 'b1', 'b2']
saved state: {'log': ['a', 'b1']} | next: ('b2',)
tasks: [('b1', None), ('b2', "RuntimeError('tool timeout')")]
attempt 2 (invoke with None): {'log': ['a', 'b1', 'b2', 'c']} | nodes called: ['b2', 'c']
```

The graph is `a`, then `b1` and `b2` in parallel, then `c`. The first attempt raised in `b2`, after `a` and `b1` had run. The saved state holds `['a', 'b1']` (so the successful sibling's write was kept), `next` is `('b2',)`, and the task list says which task failed and why. The second attempt, `invoke(None, config)`, called only `b2` and `c`: **`a` and `b1` did not run again**. The input `None` means "continue this thread from where it stopped", the same idiom the interrupt lesson uses. This is the property that makes a long graph safe to retry: work that finished is not repeated, and so a finished side effect (a sent email, a charged card) is not repeated either. What does run again is the node that failed, from its first line; if it had done half of a side effect before raising, that half runs again, so side effects inside a node must be safe to repeat.

### Program 4: what each durability mode keeps when the process is killed

```python
# Program 4: durability modes under a hard process death. A child process runs a -> b -> c on a SQLite file; node c kills the
# process with os._exit (no exception, no cleanup, like a pod being killed). A second child then reads what is in the file.
import os, subprocess, sys, tempfile, textwrap
CHILD = textwrap.dedent('''
    import operator, os, sys
    from typing import Annotated, TypedDict
    from langgraph.graph import StateGraph, START, END
    from langgraph.checkpoint.sqlite import SqliteSaver
    mode, role, db = sys.argv[1:4]
    class State(TypedDict):
        log: Annotated[list, operator.add]
    def step(name): return lambda s: {"log": [name]}
    def c(s):
        if role == "crash": os._exit(1)
        return {"log": ["c"]}
    b = StateGraph(State)
    b.add_node("a", step("a")); b.add_node("b", step("b")); b.add_node("c", c)
    b.add_edge(START, "a"); b.add_edge("a", "b"); b.add_edge("b", "c"); b.add_edge("c", END)
    with SqliteSaver.from_conn_string(db) as saver:
        g = b.compile(checkpointer=saver); cfg = {"configurable": {"thread_id": "job"}}
        if role == "crash":
            g.invoke({"log": []}, cfg, durability=mode)
        else:
            snap = g.get_state(cfg)
            print(f"{mode:<6} saved values={snap.values} next={snap.next} checkpoints={len(list(g.get_state_history(cfg)))}")
''')
with tempfile.TemporaryDirectory() as d:
    script = os.path.join(d, "child.py"); open(script, "w").write(CHILD)
    for mode in ("sync", "async", "exit"):
        db = os.path.join(d, f"{mode}.db")
        crash = subprocess.run([sys.executable, script, mode, "crash", db], capture_output=True, text=True)
        read = subprocess.run([sys.executable, script, mode, "read", db], capture_output=True, text=True)
        print(f"{read.stdout.strip()}   (writer exit code {crash.returncode})")
```

**Output:**

```text
sync   saved values={'log': ['a', 'b']} next=('c',) checkpoints=4   (writer exit code 1)
async  saved values={'log': []} next=() checkpoints=1   (writer exit code 1)
exit   saved values={} next=() checkpoints=0   (writer exit code 1)
```

A child process runs `a -> b -> c` on a SQLite file and node `c` calls `os._exit(1)`: no exception, no cleanup, like a process killed from outside. A second child reads the file. The `durability` argument of `invoke` is documented on the checkpointers page (opened 2026-12-28): `"exit"` persists only when the run exits, `"async"` persists while the next step runs, `"sync"` persists before the next step starts. The results are what those words predict, and they are the lesson: with `"sync"` the file holds 4 checkpoints, the state `['a', 'b']` and `next = ('c',)`, so a restart can resume at `c`. With `"async"` the writes of the early steps had not reached the file when the process died: one checkpoint, and the state is empty. With `"exit"` nothing was written: **the thread looks as if it had never been invoked**, which the docs warn about (`invoke(None, config)` on such a thread raises `EmptyInputError`). The default mode is not stated on the pages I opened; if your job must survive a kill, set `durability="sync"` explicitly and pay for the writes.

### Program 5: what a thread costs on disk

```python
# Program 5: what a thread costs on disk. One node appends a 500-character string 20 times; every super-step is a checkpoint
# that holds the WHOLE state. The sizes are read straight from the SQLite file, then the file is pruned and the thread deleted.
import operator, os, tempfile
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.sqlite import SqliteSaver

class State(TypedDict):
    log: Annotated[list, operator.add]
b = StateGraph(State)
b.add_node("grow", lambda s: {"log": ["x" * 500]})
b.add_edge(START, "grow"); b.add_conditional_edges("grow", lambda s: END if len(s["log"]) >= 20 else "grow", ["grow", END])

with tempfile.TemporaryDirectory() as d, SqliteSaver.from_conn_string(os.path.join(d, "cp.db")) as saver:
    graph = b.compile(checkpointer=saver)
    config = {"configurable": {"thread_id": "t"}}
    graph.invoke({"log": []}, config)
    db = saver.conn
    print("tables:", [r[0] for r in db.execute("select name from sqlite_master where type='table'")])
    print("checkpoints columns:", [r[1] for r in db.execute("pragma table_info(checkpoints)")])
    sizes = [r[0] for r in db.execute("select length(checkpoint) from checkpoints order by checkpoint_id")]
    print(f"\n{len(sizes)} checkpoints for 20 graph steps; first sizes {sizes[:4]} ... last {sizes[-2:]} bytes")
    step = (sizes[-2] - sizes[1]) / (len(sizes) - 3)
    print(f"each step adds about {step:.0f} bytes to the checkpoint (the state grew by 500 characters)")
    print(f"total checkpoint bytes: {sum(sizes):,}  | what 22 equal checkpoints of the final size would be: {22 * sizes[-1]:,}")
    n = len(sizes)
    print(f"fit  n*c0 + step*n*(n-1)/2 with c0 = {sizes[0]}: {n * sizes[0] + step * n * (n - 1) / 2:,.0f}")

    try:
        saver.prune(["t"], strategy="keep_latest")                 # the base class offers pruning; does SqliteSaver implement it?
    except NotImplementedError:
        print("\nsaver.prune(['t'], strategy='keep_latest') raised NotImplementedError on SqliteSaver (langgraph-checkpoint-sqlite 3.2.0)")
    saver.delete_thread("t")
    print("after delete_thread: checkpoints =", db.execute("select count(*) from checkpoints").fetchone()[0], "| writes =", db.execute("select count(*) from writes").fetchone()[0])
```

**Output:**

```text
tables: ['checkpoints', 'writes']
checkpoints columns: ['thread_id', 'checkpoint_ns', 'checkpoint_id', 'parent_checkpoint_id', 'type', 'checkpoint', 'metadata']

22 checkpoints for 20 graph steps; first sizes [249, 459, 1037, 1541] ... last [10095, 10564] bytes
each step adds about 507 bytes to the checkpoint (the state grew by 500 characters)
total checkpoint bytes: 117,038  | what 22 equal checkpoints of the final size would be: 232,408
fit  n*c0 + step*n*(n-1)/2 with c0 = 249: 122,631

saver.prune(['t'], strategy='keep_latest') raised NotImplementedError on SqliteSaver (langgraph-checkpoint-sqlite 3.2.0)
after delete_thread: checkpoints = 0 | writes = 0
```

The file has two tables, `checkpoints` and `writes`. A graph that appends 500 characters per step to one list made 22 checkpoints for 20 steps, and the size of each checkpoint grew by about 507 bytes per step, because **every checkpoint holds the whole state, not the change**. The total (117,038 bytes in the run above) is about half of what 22 checkpoints of the final size would be, and it grows with the *square* of the number of steps: the fit $n c_0 + s\,n(n-1)/2$, with $c_0$ the first checkpoint and $s$ the growth per step, comes within 5 percent of the measured total. Two practical findings from the last lines. `SqliteSaver.delete_thread` removed every checkpoint and write of the thread. The pruning method that the base class offers (`prune(thread_ids, strategy="keep_latest")`, described in its docstring as keeping the most recent checkpoint) raised `NotImplementedError` on `SqliteSaver` in langgraph-checkpoint-sqlite 3.2.0, so with SQLite you delete whole threads or write your own cleanup; I did not test other backends.

### Program 6: replay and fork

```python
# Program 6: replay and fork. A two-node graph (topic -> joke) with a call log, so you can see what re-executes.
import operator
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver

calls = []
class State(TypedDict):
    topic: str
    joke: str
    log: Annotated[list, operator.add]
def topic(s): calls.append("topic"); return {"topic": "cats", "log": ["topic"]}
def joke(s): calls.append("joke"); return {"joke": f"a joke about {s['topic']}", "log": ["joke"]}

b = StateGraph(State)
b.add_node("topic", topic); b.add_node("joke", joke)
b.add_edge(START, "topic"); b.add_edge("topic", "joke"); b.add_edge("joke", END)
graph = b.compile(checkpointer=InMemorySaver())
config = {"configurable": {"thread_id": "1"}}

print("first run :", graph.invoke({"log": []}, config)["joke"], "| called", calls)
history = list(graph.get_state_history(config))
before_joke = next(s for s in history if s.next == ("joke",))
print("checkpoints:", len(history), "| picked the one with next =", before_joke.next, "at step", before_joke.metadata["step"])

calls.clear()
print("replay    :", graph.invoke(None, before_joke.config)["joke"], "| called", calls)

calls.clear()
fork_config = graph.update_state(before_joke.config, {"topic": "chickens"})
print("fork      :", graph.invoke(None, fork_config)["joke"], "| called", calls)

print("\nthread now holds", len(list(graph.get_state_history(config))), "checkpoints; its latest state is the fork:", graph.get_state(config).values["joke"])
print(f"{'step':>5} {'source':<7} next")
for s in graph.get_state_history(config):
    print(f"{s.metadata['step']:>5} {s.metadata['source']:<7} {s.next}")
```

**Output:**

```text
first run : a joke about cats | called ['topic', 'joke']
checkpoints: 4 | picked the one with next = ('joke',) at step 1
replay    : a joke about cats | called ['joke']
fork      : a joke about chickens | called ['joke']

thread now holds 8 checkpoints; its latest state is the fork: a joke about chickens
 step source  next
    3 loop    ()
    2 update  ('joke',)
    3 loop    ()
    2 fork    ('joke',)
    2 loop    ()
    1 loop    ('joke',)
    0 loop    ('topic',)
   -1 input   ('__start__',)
```

The first run made 4 checkpoints. The one with `next = ('joke',)` is the state just before the second node. A **replay** from it (`invoke(None, before_joke.config)`) called only `joke` and produced the same result. A **fork** wrote `topic: chickens` into a new checkpoint (`update_state` returns the config of the new checkpoint) and ran forward from it: `joke` was called again with the new topic. The nodes **before** the chosen checkpoint (`topic`) were not called either time. After both, the thread holds 8 checkpoints: nothing was deleted, and the *latest* state of the thread is now the fork's. That last point matters in production: if you fork a live thread, its next normal call continues from the fork, so fork a copy of a thread (the saver has `copy_thread`) when the original must stay as it is. The sources `update` and `fork` in the metadata mark the two kinds of new checkpoint.

### Program 7: what is stored, and encryption

```python
# Program 7: what the checkpointer writes, and encryption. The AES key is generated for this run only; it is a demo key.
import dataclasses, datetime, os, secrets
from langgraph.checkpoint.serde.jsonplus import JsonPlusSerializer
from langgraph.checkpoint.serde.encrypted import EncryptedSerializer

serde = JsonPlusSerializer()
@dataclasses.dataclass
class Point:
    x: int
for label, value in [("dict", {"a": 1, "b": [1, 2]}), ("dataclass", Point(1)), ("date", datetime.date(2026, 12, 28))]:
    kind, blob = serde.dumps_typed(value)
    print(f"{label:<10} -> {kind}, {len(blob):>2} bytes: {blob!r}")
try:
    serde.dumps_typed(lambda: 1)
except Exception as e:
    print(f"{'lambda':<10} -> {type(e).__name__}: {e}")

os.environ["LANGGRAPH_AES_KEY"] = secrets.token_hex(8)            # 16 characters, generated now, never stored
enc = EncryptedSerializer.from_pycryptodome_aes()
kind, blob = enc.dumps_typed({"note": "card 4242"})
print(f"\nencrypted  -> {kind}, {len(blob)} bytes, plaintext visible in the blob: {b'card' in blob}")
print("decrypted  ->", enc.loads_typed((kind, blob)))
```

**Output:**

```text
dict       -> msgpack,  9 bytes: b'\x82\xa1a\x01\xa1b\x92\x01\x02'
dataclass  -> msgpack, 23 bytes: b'\xc7\x14\x02\x93\xa8__main__\xa5Point\x81\xa1x\x01'
date       -> msgpack, 24 bytes: b'\xc7\x15\x01\x93\xa8datetime\xa4date\x93\xcd\x07\xea\x0c\x1c'
lambda     -> TypeError: Type is not msgpack serializable: function

encrypted  -> msgpack+aes, 48 bytes, plaintext visible in the blob: False
decrypted  -> {'note': 'card 4242'}
```

The default serializer writes MessagePack. Plain Python types and dataclasses survive; a dataclass is stored with its module and class name (`__main__`, `Point`), which is why **state classes must be importable by the process that reads the checkpoint**. A lambda cannot be stored at all: the error is raised when the checkpoint is written. The checkpointers page documents a `pickle_fallback` option for types MessagePack cannot handle, and I did not run it; pickle has the security cost it always has, and I would keep non-trivial objects out of the state instead. The second half runs the page's `EncryptedSerializer.from_pycryptodome_aes()`, which reads its key from the environment variable `LANGGRAPH_AES_KEY` (here a random 16-character demo key made for this run and never stored): the type tag becomes `msgpack+aes`, the plaintext (`card`) is not visible in the blob, and `loads_typed` returns the original dictionary. Passed as `serde=` to `SqliteSaver`, it encrypts the checkpoints at rest. It does not protect the state while the graph is running, and the key belongs in your secret store, not in the code.

### Program 8: a checkpointer remembers a thread, a store remembers a user

```python
# Program 8: a checkpointer remembers one thread; a store remembers across threads. Same graph, two threads.
from langgraph.graph import StateGraph, START, END, MessagesState
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.store.memory import InMemoryStore
from langgraph.store.base import BaseStore
from langchain_core.messages import AIMessage
from langchain_core.runnables import RunnableConfig

def remember(state, config: RunnableConfig, *, store: BaseStore):
    user = config["configurable"]["user_id"]
    text = state["messages"][-1].content
    if text.startswith("my name is "):
        store.put(("users", user), "profile", {"name": text.removeprefix("my name is ")})
    item = store.get(("users", user), "profile")
    return {"messages": [AIMessage(content=f"I know your name as: {item.value['name'] if item else 'nobody yet'}")]}

b = StateGraph(MessagesState)
b.add_node("remember", remember)
b.add_edge(START, "remember"); b.add_edge("remember", END)
store = InMemoryStore()
graph = b.compile(checkpointer=InMemorySaver(), store=store)

def say(thread, user, text):
    out = graph.invoke({"messages": [("user", text)]}, {"configurable": {"thread_id": thread, "user_id": user}})
    print(f"thread {thread:<4} user {user:<3} | {text!r:<22} -> {out['messages'][-1].content}  (messages in thread: {len(out['messages'])})")

say("t1", "u1", "my name is Asha")
say("t1", "u1", "who am I?")
say("t2", "u1", "who am I?")           # a new thread, same user: the store answers, the checkpointer has nothing
say("t3", "u2", "who am I?")           # a different user
```

**Output:**

```text
thread t1   user u1  | 'my name is Asha'      -> I know your name as: Asha  (messages in thread: 2)
thread t1   user u1  | 'who am I?'            -> I know your name as: Asha  (messages in thread: 4)
thread t2   user u1  | 'who am I?'            -> I know your name as: Asha  (messages in thread: 2)
thread t3   user u2  | 'who am I?'            -> I know your name as: nobody yet  (messages in thread: 2)
```

The node takes the store as a keyword argument and writes under the namespace `("users", user_id)`. Thread `t1` learned the name; the new thread `t2`, with the same user, was answered from the store although its own message list had only the new question; user `u2` got "nobody yet". This is the split the docs draw: a checkpointer saves a thread's state for short-term memory, a store holds application data across threads for long-term memory, and many applications use both. `InMemoryStore` is lost on restart like `InMemorySaver`; lesson 09 of this track and the AI Agents memory lesson cover what to put in long-term memory.

---

## 5. Practical CLI Workflows: Reading a Checkpoint File

These ran in the same environment on 2026-12-28.

**Which checkpointer packages are installed.** The checkpointer ships in separate packages. The checkpointers page lists `langgraph-checkpoint` (the interface and `InMemorySaver`, included with LangGraph), `langgraph-checkpoint-sqlite` (`SqliteSaver`, for local work) and `langgraph-checkpoint-postgres` (`PostgresSaver`, meant for production; not installed or run here):

```text
langchain                   1.7.1
langchain-core              1.9.7
langgraph                   1.3.6
langgraph-checkpoint        4.4.2
langgraph-checkpoint-sqlite 3.2.0
langgraph-prebuilt          1.2.0
pycryptodome                4.8.1
```

**Open the file with any SQLite client.** The file Program 2 wrote is an ordinary SQLite database. The query shown in Program 2's output counts checkpoints per thread; to see the structure, list the columns of the two tables. This program prints them for a fresh file:

```python
# the checkpoint file is an ordinary SQLite database: its two tables, read with the standard sqlite3 module
import os, sqlite3, tempfile
from langgraph.checkpoint.sqlite import SqliteSaver
with tempfile.TemporaryDirectory() as d, SqliteSaver.from_conn_string(os.path.join(d, "cp.db")) as saver:
    saver.setup()
    for table in ("checkpoints", "writes"):
        cols = [(r[1], r[2]) for r in saver.conn.execute(f"pragma table_info({table})")]
        print(f"{table}: " + ", ".join(f"{n} {t}" for n, t in cols))
```

**Output:**

```text
checkpoints: thread_id TEXT, checkpoint_ns TEXT, checkpoint_id TEXT, parent_checkpoint_id TEXT, type TEXT, checkpoint BLOB, metadata BLOB
writes: thread_id TEXT, checkpoint_ns TEXT, checkpoint_id TEXT, task_id TEXT, task_path TEXT, idx INTEGER, channel TEXT, type TEXT, value BLOB
```

The `checkpoints` table has one row per checkpoint, keyed by `thread_id`, `checkpoint_ns` and `checkpoint_id`, with a `parent_checkpoint_id` that makes the chain, and the serialized state in `checkpoint` (type `msgpack`). The `writes` table holds the writes that each task made, keyed by `task_id` (the `channel` column is a state key such as `log`, or a routing channel such as `branch:to:b2`); that is the record a resume reads to know which tasks of a step are done. `checkpoint_ns` is empty for the main graph and names the subgraph for a subgraph's checkpoints.

**Walk a thread's history from the command line.** The same data through the API, for a thread in a file, is what you reach for when a user says "it forgot what I said":

```python
# walk a thread's checkpoints straight from the file with the saver's list() method, newest first (Program 2's chat.py must be saved next to this file)
import os, subprocess, sys, tempfile
from langgraph.checkpoint.sqlite import SqliteSaver
with tempfile.TemporaryDirectory() as d:
    db = os.path.join(d, "chat.db")
    for text in ("hello", "do you remember me?"):
        subprocess.run([sys.executable, "chat.py", db, "alice", text], capture_output=True, check=True)
    with SqliteSaver.from_conn_string(db) as saver:
        print(f"{'step':>5} {'source':<7} messages")
        for tup in saver.list({"configurable": {"thread_id": "alice"}}):
            msgs = tup.checkpoint["channel_values"].get("messages", [])
            print(f"{tup.metadata['step']:>5} {tup.metadata['source']:<7} {[m.content for m in msgs]}")
```

**Output:**

```text
 step source  messages
    4 loop    ['hello', 'I have seen 1 messages so far', 'do you remember me?', 'I have seen 3 messages so far']
    3 loop    ['hello', 'I have seen 1 messages so far', 'do you remember me?']
    2 input   ['hello', 'I have seen 1 messages so far']
    1 loop    ['hello', 'I have seen 1 messages so far']
    0 loop    ['hello']
   -1 input   []
```

---

## 6. Going Deeper: Backends, Growth and What the Docs Warn About

**Which backend.** The checkpointers page (opened 2026-12-28) names `InMemorySaver` for experimentation, `SqliteSaver` and `AsyncSqliteSaver` for local work, `PostgresSaver` and `AsyncPostgresSaver` for production, and also lists MongoDB and Azure Cosmos DB checkpointers. The persistence overview adds the failure that follows from RAM: `InMemorySaver` loses everything on a restart. The reasons to leave SQLite for Postgres are about deployment, not about the API: a SQLite file belongs to one machine, so several worker processes on several machines cannot share it. I did not run PostgreSQL; the documentation's setup is `PostgresSaver.from_conn_string(DB_URI)` followed by a one-time `checkpointer.setup()` that creates the tables, and its `thread_id` column is length-limited (the docs say to keep it under 255 characters).

**Growth is the operating cost.** Program 5 measured it: every checkpoint holds the full state, so a long thread costs the square of its length. The documentation names the consequence ("checkpoints accumulate over long conversations") and suggests pruning on a schedule. Your levers are the state's size (keep large documents outside the state and keep a reference in it), the number of steps per thread (a chat that lives for months is a long thread), and deletion (`delete_thread` for finished threads).

**Subgraphs.** The persistence page says each subgraph has its own checkpoint namespace, and the time-travel page says that with the inherited checkpointer a subgraph is one super-step of the parent, so time travel starts at the parent and the whole subgraph runs again; a subgraph compiled with `checkpointer=True` keeps its own history. I did not run subgraphs here.

**Idempotency is your job.** A resume re-runs the node that did not finish, from its first line. The time-travel page says the same about replays: nodes after the checkpoint run again, including model calls, API calls and interrupts, and may give different results. Keep a node's side effect at its end, make it safe to repeat (an idempotency key, a "already sent" check), or move it into its own node so the checkpoint falls between the decision and the effect.

**`update_state` goes through reducers.** The docs say values written with `update_state` pass through the reducers; Lab step 3 shows it with a list key: the edit was appended, not substituted. To change a value that has a reducer you write what the reducer needs, or use a key without one.

**What I did not verify.** The documentation's statement of the default durability mode (I did not find one on the pages opened); `pickle_fallback`; any behaviour of `AsyncSqliteSaver`; PostgreSQL; and how checkpoints behave under concurrent writers on one thread.

---

## 7. Hands-On Lab: Break the Memory, Then Fix It

**Goal:** see what the checkpointer requires, what a plain exception does under each durability mode, how `update_state` meets a reducer, and what a thread's size is for a traffic you choose. Save Programs 1 and 6 as `p1_threads.py` and `p6_timetravel.py` in one folder; the scripts import them.

### Step 1: no thread id, two thread ids

```python
# Lab step 1: what the checkpointer needs. Save Program 1 as p1_threads.py (its output is hidden here).
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p1_threads as p
try:
    p.graph.invoke({"messages": [("user", "hello")]})                # no thread_id
except Exception as e:
    print(type(e).__name__ + ":", str(e).splitlines()[0][:150])
a = p.graph.invoke({"messages": [("user", "hi")]}, {"configurable": {"thread_id": "lab-a"}})
b = p.graph.invoke({"messages": [("user", "hi")]}, {"configurable": {"thread_id": "lab-b"}})
a2 = p.graph.invoke({"messages": [("user", "again")]}, {"configurable": {"thread_id": "lab-a"}})
print("lab-a turn 1:", len(a["messages"]), "messages | lab-b turn 1:", len(b["messages"]), "| lab-a turn 2:", len(a2["messages"]))
```

**Output:**

```text
ValueError: Checkpointer requires one or more of the following 'configurable' keys: thread_id, checkpoint_ns, checkpoint_id
lab-a turn 1: 2 messages | lab-b turn 1: 2 | lab-a turn 2: 4
```

Without a `thread_id` the graph does not run at all: the framework raises a `ValueError` naming the config keys it needs. With two ids the threads are independent (`lab-a` and `lab-b` both start at 2 messages), and the second call on `lab-a` sees 4. The memory of a chat is nothing but a stable id: if your service makes a new id on every request, nothing is remembered and nothing errors.

### Step 2: an exception, not a kill

```python
# Lab step 2: does a normal Python exception still leave a checkpoint under each durability mode? (Program 4 used a hard kill.)
import operator
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.sqlite import SqliteSaver
class State(TypedDict):
    log: Annotated[list, operator.add]
def step(name): return lambda s: {"log": [name]}
def boom(s): raise RuntimeError("tool timeout")
b = StateGraph(State)
b.add_node("a", step("a")); b.add_node("b", step("b")); b.add_node("c", boom)
b.add_edge(START, "a"); b.add_edge("a", "b"); b.add_edge("b", "c"); b.add_edge("c", END)
for mode in ("sync", "async", "exit"):
    with SqliteSaver.from_conn_string(":memory:") as saver:
        g = b.compile(checkpointer=saver); cfg = {"configurable": {"thread_id": "j"}}
        try:
            g.invoke({"log": []}, cfg, durability=mode)
        except RuntimeError:
            pass
        snap = g.get_state(cfg)
        print(f"{mode:<6} values={snap.values} next={snap.next} checkpoints={len(list(g.get_state_history(cfg)))}")
```

**Output:**

```text
sync   values={'log': ['a', 'b']} next=('c',) checkpoints=4
async  values={'log': ['a', 'b']} next=('c',) checkpoints=4
exit   values={'log': ['a', 'b']} next=('c',) checkpoints=1
```

Program 4 used a hard kill. Here node `c` raises an ordinary exception, which the framework can catch. Under `"sync"` and `"async"` four checkpoints exist and the thread is resumable at `c`. Under `"exit"` the state was still saved (`['a', 'b']`, `next = ('c',)`), but as **one** checkpoint, written when the run exited by the exception. So `"exit"` is safe against exceptions and unsafe against a kill, and the difference between the two failures is exactly what the durability mode is about.

### Step 3: `update_state` meets a reducer

```python
# Lab step 3: edit the state of a paused or finished thread. Save Program 6 as p6_timetravel.py (its output is hidden here).
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p6_timetravel as p
before = [s for s in p.graph.get_state_history(p.config) if s.next == ("joke",)][-1]     # the oldest one: the original run
for label, values in (("topic", {"topic": "owls"}), ("log (has a reducer)", {"log": ["edited by hand"]})):
    p.calls.clear()
    cfg = p.graph.update_state(before.config, values)
    out = p.graph.invoke(None, cfg)
    print(f"update_state({values}) -> joke: {out['joke']!r} | log: {out['log']} | called {p.calls}")
```

**Output:**

```text
update_state({'topic': 'owls'}) -> joke: 'a joke about owls' | log: ['topic', 'joke'] | called ['joke']
update_state({'log': ['edited by hand']}) -> joke: 'a joke about cats' | log: ['topic', 'edited by hand', 'joke'] | called ['joke']
```

Editing `topic` replaced it (no reducer), so the joke is about owls. Editing `log` appended to the list (`operator.add`), so the log reads `['topic', 'edited by hand', 'joke']`: the "edit" cannot remove `topic`. If you need to correct a list, give the key a reducer that understands a replacement, or fork and write the whole list as the reducer expects.

### Step 4: size a deployment from measurements

```python
# Lab step 4: size a deployment from measurements. Constants come from Program 5 (c0 = first checkpoint, step = growth per
# graph step); the traffic numbers are MADE UP and labelled as such. The formula is the one Program 5 fitted within 5 percent.
c0, step = 249, 507                          # bytes: measured by Program 5 on this machine
def thread_bytes(n_steps): n = n_steps + 2; return n * c0 + step * n * (n - 1) / 2
print(f"{'graph steps':>12} {'checkpoints':>12} {'bytes per thread':>17}")
for n in (5, 10, 20, 40, 80):
    print(f"{n:>12} {n + 2:>12} {thread_bytes(n):>17,.0f}")
threads_per_day, steps = 10_000, 20            # made-up traffic
per_day = threads_per_day * thread_bytes(steps)
print(f"\nmade-up traffic: {threads_per_day:,} threads a day of {steps} steps -> {per_day / 1e6:,.0f} MB a day, {per_day * 30 / 1e9:.1f} GB in 30 days if nothing is deleted")
print("doubling the steps per thread multiplies the bytes per thread by", round(thread_bytes(40) / thread_bytes(20), 2))
```

**Output:**

```text
 graph steps  checkpoints  bytes per thread
           5            7            12,390
          10           12            36,450
          20           22           122,595
          40           42           446,985
          80           82         1,704,165

made-up traffic: 10,000 threads a day of 20 steps -> 1,226 MB a day, 36.8 GB in 30 days if nothing is deleted
doubling the steps per thread multiplies the bytes per thread by 3.65
```

The constants come from Program 5. The table is arithmetic on measured numbers: a thread of 20 steps costs about 123 KB, one of 80 steps about 1.7 MB, and doubling the steps from 20 to 40 multiplies the bytes by 3.65. The traffic line uses a **made-up** 10,000 threads a day; replace it with yours. The formula was fitted to a state that grows by a fixed amount per step, so a real graph needs its own measurement.

### Change one thing and predict

In Program 6, instead of changing `topic`, fork with `update_state(before_joke.config, {"log": ["edited"]})`. **After the `joke` node has run, what is the log?** Is it only `["edited"]`, or the old log with `"edited"` added?

<details>
<summary>Answer</summary>

The edit is appended, because `log` has a reducer (`operator.add`): `update_state` writes through the reducers.

```python
# Change-one-thing: in Program 6, fork with update_state(before.config, {"log": ["edited"]}) instead of changing the topic.
# What is the log after the joke node runs: the old log with "edited" appended, or only ["edited"]?
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p6_timetravel as p
before = [s for s in p.graph.get_state_history(p.config) if s.next == ("joke",)][-1]     # the oldest one: the original run
print("log at the checkpoint before the joke node:", before.values["log"])
cfg = p.graph.update_state(before.config, {"log": ["edited"]})
print("log after the fork has run:", p.graph.invoke(None, cfg)["log"])
```

**Output:**

```text
log at the checkpoint before the joke node: ['topic']
log after the fork has run: ['topic', 'edited', 'joke']
```

The log at the chosen checkpoint was `['topic']`, the edit made it `['topic', 'edited']` and the `joke` node appended its own entry.
</details>

### Stretch

Write a graph with a node that has a side effect (append to a list that stands for "emails sent") and a later node that fails once. Resume it with `invoke(None, config)` and show that the side effect happened once. Then move the side effect into the node that fails and show that it happens twice. No solution is given.

### What you should have noticed

- Memory is a `thread_id` plus a checkpointer; with no id the graph refuses to run, with a new id every time it forgets silently.
- A resume re-runs only what did not finish (`a` and `b1` were not called again), and the node that failed runs from its first line.
- The durability mode decides what a *kill* leaves behind: `"sync"` kept 4 checkpoints, `"async"` 1, `"exit"` none, while a plain exception under `"exit"` still saved one.
- Every checkpoint is the whole state, so storage grows with the square of the steps (3.65 times the bytes for twice the steps).
- Replay and fork add checkpoints and delete none; a fork becomes the thread's latest state.
- `update_state` goes through reducers, and `SqliteSaver.prune` is not implemented in the version I ran.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: After a deploy, users say the assistant forgot the conversation.</b></summary>

**Situation.** Conversations continued fine, then each user's history disappeared after the service restarted.

**Question.** What do you check?

**Answer.** First, which checkpointer the deployed graph was compiled with: an `InMemorySaver` keeps its checkpoints in RAM and loses them on a restart, and several worker processes each hold their own. Then the thread id: if the id is built per request or per process, it will not match the saved thread. The test is Program 2: run the graph in one process, start another, ask for the thread's state; a pass is the same messages, a fail is an empty thread. For more than one worker, the store must be shared (a database, not a local file).
</details>

<details>
<summary><b>Checkpoint 2: A job that was killed halfway starts again from the beginning.</b></summary>

**Situation.** A worker was killed during a long graph; on restart the job ran every node again.

**Question.** What do you check, and what do you change?

**Answer.** Read the thread with `get_state` and `get_state_history` after the kill: no checkpoints, or only the first, means the durability mode (Program 4: `"exit"` writes nothing until the run ends, `"async"` can lose the latest steps) or a missing thread id. Set `durability="sync"` for the jobs that must resume, and resume with `invoke(None, config)` rather than a new input. A pass is a restart that calls only the nodes after the last saved step, as Program 3's call log shows; a fail is a restart whose call log starts at the first node.
</details>

<details>
<summary><b>Checkpoint 3: The checkpoint database keeps growing.</b></summary>

**Situation.** Disk use grows faster than the number of users.

**Question.** How do you confirm the cause and bound it?

**Answer.** Query the size per thread (the query of Program 2's output, with `sum(length(checkpoint))`) and compare it with the formula of Program 5: if one long thread dominates, it is the square-law growth of a large state. Shrink the state (a reference to a document instead of its text), cap the number of steps per thread, and schedule deletion of finished threads (`delete_thread` on SQLite; on other backends check the documented retention options). A pass is a bytes-per-thread figure you can predict from the number of steps and a deletion job whose effect you can see in the counts.
</details>

---

## Key takeaways

- **What does a checkpointer give a graph?** A saved copy of the whole state at every super-step, grouped by `thread_id`, which enables conversation memory, resuming after a failure, inspection, replay and forking.
- **What does the `thread_id` do?** It selects the chain of checkpoints: the same id continues the thread (Program 1: 1, 3, 5 messages), a new id starts empty, and with no id the graph raises a `ValueError`.
- **What happens on resume after a failure?** `invoke(None, config)` runs only the nodes that had not finished: `a` and `b1` were not called again, and the failed `b2` ran from its first line, so side effects must be safe to repeat.
- **What does each durability mode keep when the process is killed?** `"sync"` kept 4 checkpoints and `next = ('c',)`, `"async"` kept 1 with empty state, `"exit"` kept nothing; a plain exception under `"exit"` still saved one checkpoint.
- **How does storage grow?** With the square of the steps, because each checkpoint holds the whole state: 507 bytes more per checkpoint per step in Program 5, and 3.65 times the bytes for twice the steps in Lab step 4.
- **What do replay and fork do?** Both run forward from a saved checkpoint; a fork first writes changed values with `update_state` (through the reducers); neither deletes history, and the fork becomes the thread's latest state.
- **How do you protect what is saved?** Pass an `EncryptedSerializer` as `serde` (the plaintext was not visible in the blob), keep the key in a secret store, and keep large or sensitive data out of the state.
- **What is the difference between a checkpointer and a store?** A checkpointer remembers one thread's state; a store keeps application data across threads, as Program 8's `t2` shows, where a new thread knew the user's name.

## Glossary: terms in one line

- **checkpoint**: a snapshot of every state key, plus the nodes to run next, saved at the end of a super-step.
- **thread**: the chain of checkpoints that share a `thread_id`; the unit of conversation memory.
- **checkpointer**: the object passed to `compile(checkpointer=...)` that saves and loads checkpoints, such as `InMemorySaver` or `SqliteSaver`.
- **StateSnapshot**: what `get_state` returns: `values`, `next`, `config`, `metadata`, `created_at`, `parent_config` and `tasks`.
- **pending write**: the result of a node that finished in a super-step where a sibling failed, kept so that it is not run again.
- **durability mode**: `"exit"`, `"async"` or `"sync"`, which sets when checkpoints are written relative to the steps.
- **replay**: running forward again from a saved checkpoint with the state it had.
- **fork**: writing changed values at a saved checkpoint with `update_state` and running forward from the new checkpoint.
- **serde**: the serializer a checkpointer uses; the default writes MessagePack, and `EncryptedSerializer` wraps it with AES.
- **store**: a key-value store for application data across threads, separate from the checkpointer.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-28.

- [Checkpointers (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/checkpointers) - checkpoints, the `StateSnapshot` fields, the checkpointer packages, durability modes, serialization, encryption, `get_state`, `get_state_history` and `update_state`.
- [Persistence overview (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/persistence) - checkpointers versus stores, `InMemorySaver`, the troubleshooting notes on growth, `thread_id` length and subgraph namespaces.
- [Durable execution (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/durable-execution) - the same persistence overview with the requirement to compile with a checkpointer or a store; it does not describe durability modes.
- [Add memory (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/add-memory) - short-term memory with a checkpointer and the PostgreSQL setup that this lesson did not run.
- [Use time travel (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/use-time-travel) - `get_state_history`, replay, fork with `update_state` and `as_node`, what re-executes, and subgraphs.
- Related lessons: [LangGraph: Cycles and Loops](../14-langgraph-cycles-and-loops/README.md) and [Human-in-the-Loop With LangGraph](../16-human-in-the-loop-with-langgraph/README.md) (which needs a checkpointer to pause).

---

## Next

Continue to **[16-human-in-the-loop-with-langgraph](../16-human-in-the-loop-with-langgraph/README.md)**: how a graph pauses at a decision, saves itself, and waits for a person to approve, edit or reject before it goes on.
