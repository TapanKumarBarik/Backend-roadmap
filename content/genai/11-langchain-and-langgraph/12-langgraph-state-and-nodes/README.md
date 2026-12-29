# LangGraph: State and Nodes

> **Prerequisites:** [Why LangGraph: The Limits of Chains](../11-why-langgraph-the-limits-of-chains/README.md), [Models and Messages](../02-models-and-messages/README.md), and [Output Parsers](../04-output-parsers/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 80m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of State and Nodes:**
> **A node does not change the state, it proposes a change, and the reducer of each key decides what the change means.** So return only the keys you change, give every key that can be written twice a reducer you have read, put the types where they are checked (the edges of the graph, not the middle), and never mutate the state you were handed. Each of these is a one-line rule and each has a measured failure in this lesson: a list that grows to 1,023 entries in ten hops, a type that is never checked, a key that is silently dropped, and a change that appears in the result and vanishes from the saved state.

---

After this lesson you can write a LangGraph state in three ways (`TypedDict`, dataclass, Pydantic model) and say what each one checks (measured), write and read reducers (overwrite, `operator.add`, your own function, `add_messages`) and say what happens to a key that has none, see why a node that returns the whole state through an appending reducer grows its list as `2^t - 1` (1,023 entries after ten hops, 1,048,575 after twenty) and fix it two ways, use message ids to edit, append and remove messages in the state, give a graph an input schema, an output schema and a private channel between two nodes, and know the one place where the output schema does **not** hide a field (the stream). You can write nodes with `(state)`, `(state, config)` and `(state, runtime)` signatures, an async node and a node that streams progress, and you know the trap of changing the state in place: it showed in the return value and was **missing from the saved state**. A real local model runs inside a node on a `MessagesState`. The code runs on **langgraph 1.3.6, langgraph-prebuilt 1.2.0, langchain-core 1.9.7, pydantic 2.14.4, Python 3.12.14, on 2026-12-28**. There is no key and no hosted model; where a model is used it is a local Qwen2.5 (Program 6) or a scripted stand-in (said each time).

## 1. The question this lesson answers

The last lesson showed what a graph gives you that a chain does not, and used `StateGraph` as plain wiring. This lesson opens it. A graph has two things: the **state**, a set of named keys (channels) with a rule for each about how new values combine with old ones, and the **nodes**, ordinary functions that read the state and return updates. Almost every bug in a first LangGraph program is in one of those two: a node returned something other than a partial update, a key had no reducer when it needed one (or had the wrong one), or a schema was trusted to check something it does not check.

The question is: **what exactly happens between "a node returns a dictionary" and "the next node sees the state", and what can you rely on?** The documentation page on the graph API, opened for this lesson on 2026-12-28, states the contract in short sentences. State is defined "with a TypedDict, a dataclass (for defaults), or a Pydantic BaseModel when you need validation", with the note that "create_agent state schemas must be TypedDict" and that TypedDict or dataclass are preferred for performance. "Each key has its own reducer", and with no reducer an update overwrites the previous value. Nodes "are sync or async functions that implement a step of the graph" and "return partial updates, not the full state". A node may take `state`, `config` and `runtime`. "Input and output schemas constrain what invoke accepts and returns" and "do not hide channels from streaming by default". `add_messages` is "a reducer that appends new messages and updates existing ones by ID", and `MessagesState` is a prebuilt state with a single `messages` key that uses it.

Those sentences are the specification, and this lesson tests each of them on the installed version, because several behaviours that matter in practice are **not** in the page: what a Pydantic state validates (only the input), what happens to a returned key the schema does not know (it is dropped, without an error), and what a reducer starts from (the default value of the type, which makes a `min` reducer give 0). Each of these is a measured result below.

Two things have changed since many tutorials on this topic were written. `MessagesState` and `add_messages` are the standard way to hold a conversation, and the older `ConversationBufferMemory` family is deprecated (memory lesson). And `create_agent` is built on a graph whose state schema must be a `TypedDict`: the graph you write by hand and the one the agent factory builds share these mechanics.

The examples are **constructed by me for this lesson**: small states with a few keys, a scripted chat node, a conversation about a person named Mira, and made-up question and answer text. Nothing in them comes from a real system.

---

## 2. Visual Mental Models

### One step: a node proposes, a reducer decides

```mermaid
flowchart TD
    S["State: the current value of every key"] --> N["Node: reads the state, returns a partial update"]
    N --> R["Reducer per key: old value and new value become one value"]
    R --> S2["New state, saved as a checkpoint"]
```

The node never writes into the state. It returns a dictionary of the keys it wants to change, and for each key the reducer combines the old value and the new one: the default is "the new value replaces the old", `operator.add` on a list appends, and `add_messages` appends or replaces by message id. If you hold this picture, every behaviour in Programs 1 to 3 is a consequence.

### Three schemas around one graph

```mermaid
flowchart TD
    I["Input schema: the keys a caller may send"] --> O["Overall schema: every key the graph keeps"]
    O --> P["Private schema: keys two nodes share"]
    O --> U["Output schema: the keys a caller gets back"]
```

The overall state can hold more than the caller sends and more than the caller gets back. Program 4 shows each edge: an extra key the caller sends is dropped, a node can be given a narrower view of the state, and the result of `invoke` is filtered to the output schema. The fourth box has a caveat that is easy to miss: the stream still shows every update.

### Why returning the whole state doubles the list

```mermaid
flowchart TD
    A["State has a list of length n"] --> B["Node returns the whole state, with one entry added"]
    B --> C["Reducer appends the returned list to the old one"]
    C --> D["New length: n plus n plus 1, about twice as long"]
```

This is the loop behind Program 2's table. The returned list already contains the old entries, and the appending reducer adds it **to** the old entries. Each hop roughly doubles the list: 1, 3, 7, 15 and so on, which is `2^t - 1`.

---

## 3. Worked Example: Three Hops, Counted by Hand

This is a constructed example, and Program 2 prints its numbers. A graph has one key, `log`, with the reducer `operator.add`, and three nodes in a row. Each node wants to add one line.

**If each node returns only what it adds.** Node 1 returns `{"log": ["step 0"]}`. The old value is the empty list, so the new value is `["step 0"]`: one entry. Node 2 returns `["step 1"]`, and the reducer appends: two entries. Node 3: three entries. The list grows by one per hop.

**If each node returns the whole state with its line appended.** Node 1 reads an empty list and returns `["step 0"]`. The reducer appends it to the empty list: one entry. Node 2 reads `["step 0"]`, and returns `["step 0", "step 1"]`. The reducer appends **that** to the existing `["step 0"]`, giving `["step 0", "step 0", "step 1"]`: three entries. Node 3 reads those three and returns four; the reducer appends four to three: seven. The sequence is 1, 3, 7: each hop is the previous length times two, plus one. After ten hops the program prints 1,023 entries, after twenty 1,048,575, and the entries are mostly copies.

The fix is one sentence of the contract: **return partial updates**. The second fix is a reducer that bounds the damage, such as keeping only the last few entries, and the lab measures both. The rest of the lesson is the same idea applied to messages, to schemas and to the shape of a node.

<!-- play: genai-lc-reducer -->

---

## 4. Runnable Python Example: Six Programs on State and Nodes

Setup: a virtual environment with `langgraph`, `langchain-core`, `pydantic`, `tiktoken`, and for Program 6 `transformers` and `torch` (CPU).

### Program 1: what a schema is, and what the graph checks

The program prints the installed versions and the constructor signatures, then builds the same one-node graph with a `TypedDict`, a dataclass and a Pydantic model, and tries eight small things that might or might not be checked.

```python
# Program 1: what a state schema is, three ways to write one, and what the graph checks (and does not check) at the edges of a node.
import importlib.metadata as md, inspect, sys, warnings; warnings.simplefilter("ignore")
from dataclasses import dataclass
from typing import TypedDict
from pydantic import BaseModel
from langgraph.graph import StateGraph, START, END
for p in ["langgraph", "langgraph-prebuilt", "langchain-core", "pydantic"]: print(f"{p:<20}{md.version(p)}")
print("Python", sys.version.split()[0])
print("StateGraph(...)  :", str(inspect.signature(StateGraph.__init__)).replace("'", "").replace("self, ", "")[:200])
print("add_node(...)    :", [p for p in inspect.signature(StateGraph.add_node).parameters if p != "self"])

class T(TypedDict): n: int
@dataclass
class D: n: int = 0
class P(BaseModel): n: int = 0
def one_node(schema, fn):
    g = StateGraph(schema); g.add_node("a", fn); g.add_edge(START, "a"); g.add_edge("a", END); return g.compile()
get = lambda s: s["n"] if isinstance(s, dict) else s.n
print("--- 1. same node, three schemas")
for sch in (T, D, P):
    seen = []
    r = one_node(sch, lambda s: (seen.append(type(s).__name__), {"n": get(s) + 1})[1]).invoke({"n": 1})
    print(f"{sch.__name__:<2} node received a {seen[0]:<4} | invoke returned a {type(r).__name__}: {r}")
print("--- 2. what is checked")
def attempt(label, fn):
    try: print(f"{label:<44}", fn())
    except Exception as e: print(f"{label:<44} RAISED {type(e).__name__}: {str(e).splitlines()[0][:70]}")
attempt("TypedDict, node returns a string for an int", lambda: one_node(T, lambda s: {"n": "text"}).invoke({"n": 1}))
attempt("Pydantic, node returns a string for an int", lambda: one_node(P, lambda s: {"n": "text"}).invoke({"n": 1}))
attempt("Pydantic, the INPUT is a string", lambda: one_node(P, lambda s: {"n": s.n + 1}).invoke({"n": "x"}))
attempt("TypedDict, node returns a key not in the schema", lambda: one_node(T, lambda s: {"n": 5, "zzz": 1}).invoke({"n": 1}))
attempt("node returns None", lambda: one_node(T, lambda s: None).invoke({"n": 1}))
attempt("TypedDict, node reads a key never set", lambda: one_node(T, lambda s: {"n": s["missing"]}).invoke({"n": 1}))
attempt("TypedDict, input without the key n", lambda: one_node(T, lambda s: {"n": s.get("n", -1)}).invoke({}))
attempt("input has a key the schema does not know", lambda: one_node(T, lambda s: {"n": s["n"]}).invoke({"n": 1, "extra": 2}))
```

```text
langgraph           1.3.6
langgraph-prebuilt  1.2.0
langchain-core      1.9.7
pydantic            2.14.4
Python 3.12.14
StateGraph(...)  : (state_schema: type[StateT], context_schema: type[ContextT] | None = None, *, input_schema: type[InputT] | None = None, output_schema: type[OutputT] | None = None, **kwargs: Unpack[DeprecatedKwargs]) 
add_node(...)    : ['node', 'action', 'defer', 'metadata', 'input_schema', 'retry_policy', 'cache_policy', 'error_handler', 'destinations', 'timeout', 'trace_policy', 'kwargs']
--- 1. same node, three schemas
T  node received a dict | invoke returned a dict: {'n': 2}
D  node received a D    | invoke returned a dict: {'n': 2}
P  node received a P    | invoke returned a dict: {'n': 2}
--- 2. what is checked
TypedDict, node returns a string for an int  {'n': 'text'}
Pydantic, node returns a string for an int   {'n': 'text'}
Pydantic, the INPUT is a string              RAISED ValidationError: 1 validation error for P
TypedDict, node returns a key not in the schema {'n': 5}
node returns None                            {'n': 1}
TypedDict, node reads a key never set        RAISED KeyError: 'missing'
TypedDict, input without the key n           {'n': -1}
input has a key the schema does not know     {'n': 1}
```

**Reading the output.**

- **What a node receives depends on the schema.** With a `TypedDict` it gets a plain `dict`; with a dataclass or a Pydantic model it gets an instance of that class (so `s.n`, not `s["n"]`). **`invoke` returns a plain `dict` in all three cases**, not an instance.
- **Types are checked at the edge, not in the middle.** With a Pydantic state, a string for the integer field in the **input** raised `ValidationError`. A node that **returns** a string for the integer field was accepted, and the final state held `'text'`. With a `TypedDict` nothing is checked in either place. So a Pydantic schema protects the graph from a bad caller, and does not protect the state from a bad node. If you need the second, validate in the node or add a validating node.
- **A returned key the schema does not know was dropped**: the node returned `{"n": 5, "zzz": 1}` and the result was `{'n': 5}`, with no error and no warning. A typo in a key name (`"mesages"` for `"messages"`) is therefore **silent**: the update does not happen and nothing tells you. Check your keys in a test that asserts the state after each node.
- **A node that returns `None` changes nothing**: the state was the same afterwards.
- **Reading a key that was never set raised `KeyError`** with a `TypedDict`, so use `s.get("key")` for keys that may be missing, or declare defaults with a dataclass.
- **An input without the key was fine, and an input with an unknown key was accepted and ignored.** The graph does not demand every key at the start.
- **The `add_node` signature shows what else a node can carry**: `defer`, `metadata`, `input_schema`, `retry_policy`, `cache_policy`, `error_handler`, `destinations`, `timeout`, `trace_policy` (the names printed on this install). I use `input_schema` below and did not run the others; they are the hooks for retries and timeouts, which the persistence and human-in-the-loop lessons need.

### Program 2: reducers, and the cost of returning the whole state

Part 1 runs five nodes in a row that each write the value `i` to four keys with four different reducers (none, `operator.add` on a list, a custom function that keeps the last three, `operator.add` on an integer). Part 2 builds a chain of `t` nodes that append one line, in two versions: returning only the update, and returning the whole state with the line appended.

```python
# Program 2: reducers. Overwrite, operator.add, a custom reducer, and the cost of returning the whole state through an appending reducer.
import operator, warnings; warnings.simplefilter("ignore")
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END

def last_three(old, new): return ((old or []) + new)[-3:]          # a custom reducer: append, then keep only the last three
class S(TypedDict, total=False):
    plain: list                                       # no reducer: a write replaces the value
    added: Annotated[list, operator.add]              # reducer: lists are concatenated
    recent: Annotated[list, last_three]               # reducer: our own function of (old, new)
    total: Annotated[int, operator.add]               # reducer on numbers
def node(i): return lambda s: {"plain": [i], "added": [i], "recent": [i], "total": i}
b = StateGraph(S)
for i in range(1, 6): b.add_node(f"n{i}", node(i))
b.add_edge(START, "n1")
for i in range(1, 5): b.add_edge(f"n{i}", f"n{i+1}")
b.add_edge("n5", END)
print("--- 1. five nodes in a row, each writes the value i to all four keys")
print(b.compile().invoke({}))

print("--- 2. the same append, returned as a partial update or as the whole state")
class L(TypedDict, total=False):
    log: Annotated[list, operator.add]
def chain_of(t, whole):
    b = StateGraph(L)
    for i in range(t):
        if whole: b.add_node(f"n{i}", lambda s, i=i: {**s, "log": s.get("log", []) + [f"step {i}"]})      # returns the whole state, appended to
        else:     b.add_node(f"n{i}", lambda s, i=i: {"log": [f"step {i}"]})                                   # returns only what it adds
    b.add_edge(START, "n0")
    for i in range(t - 1): b.add_edge(f"n{i}", f"n{i+1}")
    b.add_edge(f"n{t-1}", END)
    return b.compile().invoke({})
print(f"{'hops':>5} {'partial update: list length':>28} {'whole state returned: list length':>34}")
for t in range(1, 11): print(f"{t:>5} {len(chain_of(t, False)['log']):>28} {len(chain_of(t, True)['log']):>34}")
```

```text
--- 1. five nodes in a row, each writes the value i to all four keys
{'plain': [5], 'added': [1, 2, 3, 4, 5], 'recent': [3, 4, 5], 'total': 15}
--- 2. the same append, returned as a partial update or as the whole state
 hops  partial update: list length  whole state returned: list length
    1                            1                                  1
    2                            2                                  3
    3                            3                                  7
    4                            4                                 15
    5                            5                                 31
    6                            6                                 63
    7                            7                                127
    8                            8                                255
    9                            9                                511
   10                           10                               1023
```

**Reading the output.**

- **No reducer: the last write wins.** `plain` ended as `[5]`. (When two nodes write it in the *same* step the graph raises an error instead, as the last lesson showed.)
- **`operator.add` on lists appends**: `[1, 2, 3, 4, 5]`. **On integers it adds**: 15. **A custom function** gets `(old, new)` and returns the new value: `last_three` kept `[3, 4, 5]`. A reducer is just a function of two arguments.
- **Partial updates grow by one per hop** (1, 2, 3, ... 10), as the worked example said.
- **Returning the whole state through `operator.add` doubles the list each hop**: 1, 3, 7, 15, 31, 63, 127, 255, 511, 1,023. The formula is `2^t - 1`, and the table matches it for every row. At 20 hops the lab prints 1,048,575 entries. This is the most common first bug with reducers, and it is invisible in a short test: three hops give seven entries and look plausible.
- **The cause is in the contract, not in `operator.add`**: a node returns a *proposed change*, and the reducer applies it. The state you were given already contains the old entries; handing them back as a "change" adds them a second time.

### Program 3: the messages reducer

`add_messages` is a function you can call by itself, which makes it easy to learn. Part 1 calls it directly. Part 2 runs a graph on `MessagesState` with a scripted chat node and a checkpointer, for 12 turns, with and without a pruning node that removes all but the last four messages by id.

```python
# Program 3: the messages reducer. Append, coerce, upsert by id, remove by id, and the cost of a history that a graph keeps.
import warnings; warnings.simplefilter("ignore")
import tiktoken
from langchain_core.messages import AIMessage, HumanMessage, RemoveMessage
from langgraph.graph import StateGraph, START, END, MessagesState, add_messages
from langgraph.graph.message import REMOVE_ALL_MESSAGES
from langgraph.checkpoint.memory import InMemorySaver
show = lambda ms: [(m.type, m.id, m.content[:18]) for m in ms]
print("--- 1. add_messages as a plain function")
a = add_messages([], [("user", "hello"), {"role": "assistant", "content": "hi there"}])
print("tuple and dict coerced:", [(type(m).__name__, m.content, bool(m.id)) for m in a])
b = add_messages(a, [HumanMessage("my name is Mira", id="m3")]); print("append with an id    :", [(m.type, m.id if m.id == 'm3' else '...', m.content[:16]) for m in b])
c = add_messages(b, [HumanMessage("my name is Mira Jones", id="m3")]); print("same id again        :", len(b), "->", len(c), "messages |", c[-1].content)
d = add_messages(c, [RemoveMessage(id="m3")]); print("RemoveMessage id m3  :", len(c), "->", len(d), "messages |", [m.content[:12] for m in d])
e = add_messages(d, [RemoveMessage(id=REMOVE_ALL_MESSAGES), HumanMessage("fresh start")]); print("REMOVE_ALL + new msg :", [m.content for m in e])
try: add_messages(d, [RemoveMessage(id="nope")])
except Exception as ex: print("remove an unknown id :", type(ex).__name__, str(ex)[:70])

print("--- 2. a graph on MessagesState: a scripted chat node and a pruning node")
ENC = tiktoken.get_encoding("cl100k_base"); tok = lambda ms: sum(len(ENC.encode(m.content)) for m in ms)
SENT = []
def chat(s):                                   # the stand-in for the model: it records what it was sent and answers with a fixed-length sentence
    SENT.append(tok(s["messages"])); return {"messages": [AIMessage("Noted. " + "Here is a fairly long reply about the topic. " * 2)]}
def prune(s):                                  # keep the last 4 messages, remove the others by id
    return {"messages": [RemoveMessage(id=m.id) for m in s["messages"][:-4]]}
def build(with_prune):
    g = StateGraph(MessagesState); g.add_node("chat", chat); g.add_edge(START, "chat")
    if with_prune: g.add_node("prune", prune); g.add_edge("chat", "prune"); g.add_edge("prune", END)
    else: g.add_edge("chat", END)
    return g.compile(checkpointer=InMemorySaver())
for with_prune in (False, True):
    SENT.clear(); g = build(with_prune); cfg = {"configurable": {"thread_id": "t"}}
    for turn in range(1, 13):                  # each call sends only the NEW message: the thread's state holds the rest
        out = g.invoke({"messages": [HumanMessage(f"Turn {turn}: tell me one more thing about the project.")]}, cfg)
    print(f"prune={with_prune!s:<5} messages kept at the end: {len(out['messages']):>2} | tokens sent at calls 1, 6, 12: {SENT[0]}, {SENT[5]}, {SENT[11]} | all 12 calls: {sum(SENT):,}")
```

```text
--- 1. add_messages as a plain function
tuple and dict coerced: [('HumanMessage', 'hello', True), ('AIMessage', 'hi there', True)]
append with an id    : [('human', '...', 'hello'), ('ai', '...', 'hi there'), ('human', 'm3', 'my name is Mira')]
same id again        : 3 -> 3 messages | my name is Mira Jones
RemoveMessage id m3  : 3 -> 2 messages | ['hello', 'hi there']
REMOVE_ALL + new msg : ['fresh start']
remove an unknown id : ValueError Attempting to delete a message with an ID that doesn't exist ('nope')
--- 2. a graph on MessagesState: a scripted chat node and a pruning node
prune=False messages kept at the end: 24 | tokens sent at calls 1, 6, 12: 13, 198, 420 | all 12 calls: 2,598
prune=True  messages kept at the end:  4 | tokens sent at calls 1, 6, 12: 13, 87, 87 | all 12 calls: 933
```

**Reading the output.**

- **Tuples and dicts are turned into message objects, and every message gets an id** (the program prints `True` for each). The second argument of `add_messages` can therefore be written the short way: `("user", "hello")`.
- **Appending a message with a new id grows the list. A message whose id is already in the list replaces it**: sending `m3` again with different text left the count at 3 and the last message now read "my name is Mira Jones". That is the "updates existing ones by ID" of the docs, and it is how a node edits an earlier message (a human correcting a draft) instead of adding a second copy.
- **`RemoveMessage(id=...)` deletes by id**: 3 messages became 2. **`REMOVE_ALL_MESSAGES` with a new message** replaced the whole list with one message. **Removing an id that does not exist raised `ValueError`**: "Attempting to delete a message with an ID that doesn't exist". A pruning node must work from ids it has just read from the state.
- **A thread keeps growing unless you prune.** After 12 turns the unpruned thread held 24 messages and the model call at turn 12 was sent 420 tokens (13 at turn 1, 198 at turn 6), 2,598 tokens over all 12 calls. With a pruning node that keeps the last four messages the thread held 4 messages, calls 6 and 12 were sent 87 tokens each, and the total was 933. (Tokens are counted with the `cl100k_base` encoding on message text only, a rough meter.) The history grows linearly and the cost of the loop with the square, which the memory lesson measured for chat; `trim_messages` or `RemoveMessage` is how you stop it.
- **What pruning costs**: the model no longer sees the removed messages. A fact stated in turn 1 is gone from the prompt at turn 6. Pruning belongs with a summary or a long-term store (memory lesson) when facts must survive.

### Program 4: three schemas for one graph, and a private channel

The graph accepts `{question}`, keeps `question`, `answer`, a made-up `api_key_hint` and a scratch note, and returns only `answer`. Node `write` reads a private view with only the scratch note. The program then streams the same graph.

```python
# Program 4: three schemas for one graph. What the caller may send, what the graph keeps, what the caller gets back, and a private channel between two nodes.
import warnings; warnings.simplefilter("ignore")
from typing import TypedDict
from langgraph.graph import StateGraph, START, END

class In(TypedDict):          # what the caller may send
    question: str
class Out(TypedDict):         # what the caller gets back
    answer: str
class Overall(TypedDict, total=False):      # everything the graph keeps, including fields the caller never sees
    question: str
    answer: str
    api_key_hint: str
    scratch: str
class Private(TypedDict):     # a channel that only two nodes use
    scratch: str

def lookup(s) -> Private:     return {"scratch": f"notes about: {s['question']}"}
def write(s: Private) -> Overall:
    return {"answer": f"answer built from [{s['scratch']}]", "api_key_hint": "sk-...redacted (kept in state, not returned)"}
g = StateGraph(Overall, input_schema=In, output_schema=Out)
g.add_node("lookup", lookup); g.add_node("write", write, input_schema=Private)
g.add_edge(START, "lookup"); g.add_edge("lookup", "write"); g.add_edge("write", END)
app = g.compile()
print("1. invoke returns only the output schema:", app.invoke({"question": "what is a reducer?"}))
first = []
g1 = StateGraph(Overall, input_schema=In, output_schema=Out)
g1.add_node("lookup", lambda s: (first.append(sorted(s.keys())), lookup(s))[1]); g1.add_node("write", write, input_schema=Private)
g1.add_edge(START, "lookup"); g1.add_edge("lookup", "write"); g1.add_edge("write", END)
g1.compile().invoke({"question": "q", "api_key_hint": "caller-supplied"})
print("2. caller also sends api_key_hint; the first node received keys:", first[0])
seen = []
g2 = StateGraph(Overall, input_schema=In, output_schema=Out)
g2.add_node("lookup", lookup); g2.add_node("write", lambda s: (seen.append(sorted(s.keys())), write(s))[1])
g2.add_edge(START, "lookup"); g2.add_edge("lookup", "write"); g2.add_edge("write", END)
g2.compile().invoke({"question": "q"})
print("3. without input_schema on the node, `write` received these keys:", seen[0])
seen2 = []
g3 = StateGraph(Overall, input_schema=In, output_schema=Out)
g3.add_node("lookup", lookup); g3.add_node("write", lambda s: (seen2.append(sorted(s.keys())), write(s))[1], input_schema=Private)
g3.add_edge(START, "lookup"); g3.add_edge("lookup", "write"); g3.add_edge("write", END)
g3.compile().invoke({"question": "q"})
print("4. with input_schema=Private on the node, `write` received:", seen2[0])
print("5. the compiled graph's own schemas:", {"input": sorted(app.get_input_jsonschema()["properties"]), "output": sorted(app.get_output_jsonschema()["properties"])})
print("6. stream_mode='updates' on the same graph:")
for chunk in app.stream({"question": "q"}, stream_mode="updates"): print("   ", chunk)
```

```text
1. invoke returns only the output schema: {'answer': 'answer built from [notes about: what is a reducer?]'}
2. caller also sends api_key_hint; the first node received keys: ['question']
3. without input_schema on the node, `write` received these keys: ['question', 'scratch']
4. with input_schema=Private on the node, `write` received: ['scratch']
5. the compiled graph's own schemas: {'input': ['question'], 'output': ['answer']}
6. stream_mode='updates' on the same graph:
    {'lookup': {'scratch': 'notes about: q'}}
    {'write': {'answer': 'answer built from [notes about: q]', 'api_key_hint': 'sk-...redacted (kept in state, not returned)'}}
```

**Reading the output.**

1. **`invoke` returned only the output schema**: `{'answer': ...}`. The `api_key_hint` that `write` put in the state is not in the result.
2. **Extra keys from the caller never reached the first node**: the caller sent `api_key_hint` and the first node received only `['question']`. The input schema is a filter for what a caller can write into the graph.
3. **Without a node-level `input_schema`, `write` received every key set so far** (`question` and `scratch`).
4. **With `input_schema=Private` on the node, `write` received only `scratch`.** A node can be given the narrowest view it needs, so it cannot read, by accident, what it should not.
5. **The compiled graph reports its own schemas**: input `question`, output `answer` (`get_input_jsonschema`, `get_output_jsonschema`). That is useful for generating an API contract.
6. **The stream shows the hidden field.** `stream_mode="updates"` printed the update of `write` with `api_key_hint` in it, although `invoke` did not return it. This is what the docs say ("they do not hide channels from streaming by default"), and it is a leak if you think of the output schema as a redaction layer. **The output schema is a view of the final result, not an access control.** The key is also in the state, so it is in every checkpoint that a checkpointer saves. Keep secrets out of the state (take them from the runtime context or the environment inside the node), and filter what you stream.

### Program 5: what a node may be

The program tries the node signatures `(state, config)` and `(state, runtime)`, a node that streams progress through a writer, the way names are chosen, async nodes, and what happens when a node changes the state in place instead of returning an update, first without and then with a checkpointer.

```python
# Program 5: what a node may be. Signatures (state, config, runtime), a streamed side channel, names, async, and in-place mutation of the state.
import asyncio, warnings; warnings.simplefilter("ignore")
from dataclasses import dataclass
from typing import TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.runtime import Runtime
from langgraph.config import get_stream_writer

@dataclass
class Ctx: user: str
class S(TypedDict, total=False):
    items: list
    who: str
    who2: str
def single(schema, name, fn, **kw):
    g = StateGraph(schema, **kw); g.add_node(name, fn); g.add_edge(START, name); g.add_edge(name, END); return g.compile()

print("--- 1. signatures")
print("(state, config)  :", single(S, "a", lambda s, config: {"who": config["configurable"]["user"]}).invoke({}, {"configurable": {"user": "ana"}}))
def with_runtime(s, runtime: Runtime[Ctx]): return {"who": runtime.context.user}
print("(state, runtime) :", single(S, "a", with_runtime, context_schema=Ctx).invoke({}, context=Ctx(user="ben")))
def noisy(s):
    w = get_stream_writer(); w({"progress": "half way"}); w({"progress": "done"}); return {"who": "x"}
print("stream_mode custom:", list(single(S, "a", noisy).stream({}, stream_mode="custom")))

print("--- 2. names and the function name")
def my_node(s): return {"who": "named by the function"}
g = StateGraph(S); g.add_node(my_node); g.add_edge(START, "my_node"); g.add_edge("my_node", END); print("add_node(fn) registered as:", list(g.nodes))
lg = StateGraph(S); lg.add_node(lambda s: {}); print("add_node(lambda) registered as:", list(lg.nodes))

print("--- 3. async")
async def anode(s): await asyncio.sleep(0); return {"who": "async node"}
ag = single(S, "a", anode)
print("ainvoke:", asyncio.run(ag.ainvoke({})))
try: ag.invoke({})
except Exception as e: print("invoke on an async-only node:", type(e).__name__, str(e)[:90])

print("--- 4. a node that changes the state in place instead of returning an update")
def mutate(s): s["items"].append("added in place")           # no return value
out = single(S, "a", mutate).invoke({"items": ["first"]}); print("returned state:", out)
def mutate_then_return(s): s["items"].append("in place"); return {"who": "returned"}
print("mutate and return another key:", single(S, "a", mutate_then_return).invoke({"items": ["first"]}))

from langgraph.checkpoint.memory import InMemorySaver
g = StateGraph(S); g.add_node("a", mutate); g.add_edge(START, "a"); g.add_edge("a", END); cg = g.compile(checkpointer=InMemorySaver()); cfg = {"configurable": {"thread_id": "t"}}
print("with a checkpointer, invoke returns:", cg.invoke({"items": ["first"]}, cfg), "| saved state:", cg.get_state(cfg).values)
```

```text
--- 1. signatures
(state, config)  : {'who': 'ana'}
(state, runtime) : {'who': 'ben'}
stream_mode custom: [{'progress': 'half way'}, {'progress': 'done'}]
--- 2. names and the function name
add_node(fn) registered as: ['my_node']
add_node(lambda) registered as: ['<lambda>']
--- 3. async
ainvoke: {'who': 'async node'}
invoke on an async-only node: TypeError No synchronous function provided to "a".
Either initialize with a synchronous function or 
--- 4. a node that changes the state in place instead of returning an update
returned state: {'items': ['first', 'added in place']}
mutate and return another key: {'items': ['first', 'in place'], 'who': 'returned'}
with a checkpointer, invoke returns: {'items': ['first', 'added in place']} | saved state: {'items': ['first']}
```

**Reading the output.**

- **`config` and `runtime` are injected by name.** A second parameter called `config` received the `RunnableConfig` (`config["configurable"]["user"]` was `ana`), and a second parameter `runtime: Runtime[Ctx]` received the typed run context (`runtime.context.user` was `ben`) when the graph was built with `context_schema=Ctx` and invoked with `context=Ctx(...)`. The runtime is the documented way to pass per-run values (the user, a database handle) that should not live in the state. This is the same mechanism as `ToolRuntime` in the tools lesson.
- **`get_stream_writer()` sends custom events**: with `stream_mode="custom"` the two progress dictionaries came out as they were written, which is how a long node can report progress.
- **A node is registered under its function name** (`my_node`), and a lambda under the name `<lambda>`, so use explicit names for anything you will route to or read in a trace.
- **An async node works with `ainvoke`. `invoke` on an async-only node raised `TypeError`**: "No synchronous function provided". Write a sync twin or call the async API from the start.
- **Mutating the state in place is a trap.** Without a checkpointer, a node that did `s["items"].append(...)` and returned nothing still changed the result: `['first', 'added in place']`. With a checkpointer, `invoke` **returned** the same list, but the **saved state** was `['first']`: the in-place change was not recorded. A resume, a replay or a second reader sees the state without it. The node must **return** `{"items": [...]}` (and with a reducer, only the new items). The rule "never mutate the state you were handed" has a measured reason.

### Program 6: a chat node with a real model on MessagesState

The node turns the messages of the state into the chat format of Qwen2.5-1.5B-Instruct, generates greedily and returns one `AIMessage`. A checkpointer keeps two threads. The program takes the model name as its argument.

```python
# Program 6: a chat node with a real local model (Qwen2.5 Instruct) on MessagesState. The checkpointer keeps the thread; the reducer appends.
# usage: python p6.py MODEL
import sys, time, torch, warnings; warnings.simplefilter("ignore")
from transformers import AutoTokenizer, AutoModelForCausalLM
from langchain_core.messages import AIMessage, HumanMessage
from langgraph.graph import StateGraph, START, END, MessagesState
from langgraph.checkpoint.memory import InMemorySaver
NAME = sys.argv[1]
tok = AutoTokenizer.from_pretrained(NAME); lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
SENT = []
ROLE = {"human": "user", "ai": "assistant", "system": "system"}
def chat(state):
    msgs = [{"role": ROLE[m.type], "content": m.content} for m in state["messages"]]
    ids = tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    SENT.append(ids["input_ids"].shape[1])
    with torch.no_grad(): out = lm.generate(**ids, max_new_tokens=40, do_sample=False)
    return {"messages": [AIMessage(tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip())]}
g = StateGraph(MessagesState); g.add_node("chat", chat); g.add_edge(START, "chat"); g.add_edge("chat", END)
app = g.compile(checkpointer=InMemorySaver())
def turn(thread, text):
    t0 = time.time(); out = app.invoke({"messages": [HumanMessage(text)]}, {"configurable": {"thread_id": thread}})
    print(f"[{thread}] user: {text!r}\n        model: {out['messages'][-1].content[:100]!r} | messages in state {len(out['messages'])} | prompt tokens {SENT[-1]} ({time.time()-t0:.0f}s)")
turn("A", "My name is Mira and I run a bakery.")
turn("A", "What is my name?")
turn("B", "What is my name?")
st = app.get_state({"configurable": {"thread_id": "A"}})
print("thread A state:", [(m.type, m.content[:22], m.id[:8]) for m in st.values["messages"]])
```

```text
[A] user: 'My name is Mira and I run a bakery.'
        model: "Hello Mira! It's great to meet you. Running a bakery can be both rewarding and challenging. What kin" | messages in state 2 | prompt tokens 40 (7s)
[A] user: 'What is my name?'
        model: 'Your name is Mira.' | messages in state 4 | prompt tokens 95 (2s)
[B] user: 'What is my name?'
        model: "I'm sorry, but as an AI language model, I don't have access to your personal information or details " | messages in state 2 | prompt tokens 34 (7s)
thread A state: [('human', 'My name is Mira and I ', 'lc_6c343'), ('ai', "Hello Mira! It's great", 'lc_5e402'), ('human', 'What is my name?', 'lc_0c663'), ('ai', 'Your name is Mira.', 'lc_18a18')]
```

**Reading the output.**

- **Thread A remembers, thread B does not.** In A, the second question "What is my name?" was answered "Your name is Mira." because the state held the first exchange. In B, the same question was answered with an apology that the model has no access to personal information, since B's state held only that one message.
- **Each call carried the whole thread.** The prompt was 40 tokens at turn 1 and 95 at turn 2 in thread A (the template adds a default system message to each prompt), and 34 in thread B. The model has no memory of its own: the state **is** the memory, which is why the reducer and the pruning policy are design decisions and not details.
- **The state held four messages**, human, AI, human, AI, each with an id the reducer assigned (the `lc_` prefix in the printout is from the library). The graph did the bookkeeping, and the node was five lines.
- **The first answer ran on to a question** ("What kin..." was cut by my print limit): `max_new_tokens=40` also bounds the reply, so a real node sets it on purpose.
- **Timing**: 2 to 7 seconds per turn on this CPU. It says nothing about hosted models.

---

## 5. Practical CLI Workflows: Checking State Design Without a Model

### Step 1: assert the state after every node

```text
$ python -c "from myapp import graph; [print(c) for c in graph.stream({'question': 'q'}, stream_mode='updates')]"
```

`myapp` and `graph` are yours. `stream_mode="updates"` prints one dictionary per node: the node's name and exactly the keys it proposed. Program 4's last step is the same call. Read the keys: if a key you expected is missing, the node returned a name the schema does not know (Program 1 showed it is dropped silently). If a key is in the stream that should not be there, the node leaked it.

### Step 2: print the reducer of every key

The compiled graph holds one channel object per state key, and the class of each tells you what rule applies. This program lists them for a state with a messages key, a plain key and two appending keys:

```python
# List the channel class of every key of a compiled graph (the rule that decides how writes combine).
import operator, warnings; warnings.simplefilter("ignore")
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END, MessagesState
class S(MessagesState):
    plain: str
    log: Annotated[list, operator.add]
    total: Annotated[int, operator.add]
g = StateGraph(S); g.add_node("a", lambda s: {}); g.add_edge(START, "a"); g.add_edge("a", END)
app = g.compile()
print({k: type(v).__name__ for k, v in app.channels.items()})
```

```text
{'messages': 'BinaryOperatorAggregate', 'plain': 'LastValue', 'log': 'BinaryOperatorAggregate', 'total': 'BinaryOperatorAggregate', '__start__': 'EphemeralValue', '__pregel_tasks': 'Topic', 'branch:to:a': 'EphemeralValue'}
```

`LastValue` is the overwrite rule and `BinaryOperatorAggregate` is a reducer (here `add_messages` for `messages` and `operator.add` for the other two). The other names are the graph's own bookkeeping channels (the start, a task topic and the branch to node `a`). Use it in a review to list the rule per key. Any key that two nodes can write in one step needs a reducer (the last lesson's Program 4).

### Step 3: write the list-growth test

For every key with an appending reducer, a test that runs the graph for `t` hops and asserts `len(state[key]) == t`. It would have caught Program 2's doubling at three hops, with seven entries instead of three. Add a bounded reducer when the key can grow without limit.

### Step 4: print the schemas as JSON

`graph.get_input_jsonschema()` and `graph.get_output_jsonschema()` (Program 4, line 5) print what a caller may send and what comes back. Check them into a test, so a change that widens the output (a key added) is a visible diff in review and not a silent leak.

---

## 6. Going Deeper

**TypedDict, dataclass or Pydantic.** The docs prefer `TypedDict` and dataclass for performance, say that `create_agent` needs a `TypedDict`, and recommend Pydantic "when you need validation". The measurement says what that validation covers: the input of the graph and not the updates that nodes return. If a Pydantic state is chosen for safety, test the second case. A dataclass gives defaults (`n: int = 0`), which a `TypedDict` does not, and nodes then read attributes instead of keys. I did not measure the speed difference the docs mention.

**Reducers must be written with the initial value in mind.** Lab step 3 shows a trap: a `min` reducer over two parallel writes of 3 and 5 gave **0**, not 3, because the integer channel starts at 0 and the reducer is applied to that start too. A `max` reducer happens to work (5) because the start is smaller. Passing the builtin `max` or `min` directly raised `ValueError` (the library reads the reducer's signature, and builtins have none), so wrap them in a lambda. For a list the start is the empty list, and a custom reducer should accept `old` being empty. For a key where "no value yet" matters, use `None` as the default and handle it in the reducer.

**Associative and idempotent reducers.** When two nodes write one key in one step, the framework merges the writes in a stable order (the last lesson's thirty runs), and a reducer that is associative gives the same result for any grouping. An appending reducer is associative and not idempotent: applying the same update twice gives two copies. Programs that resume after a failure can apply an update twice if a node is not careful, so put an identifier in the entries and drop duplicates in a custom reducer when that matters. I did not test a duplicate-dropping reducer here.

**What `add_messages` does not do.** It appends, replaces by id and removes by id. It does not trim by token count, it does not summarise, and it does not stop a tool message from being left without the AI message that asked for it (the memory lesson showed that orphan failing). A pruning node must remove messages in pairs where tool calls are involved.

**State is not a database.** Every step of a checkpointed run writes the state, so large values (documents, images) in the state are written again at each step, as the last lesson's file saver timings suggested. Put references in the state (an id, a path) and keep the bytes elsewhere. The persistence lesson looks at what is stored and what it costs.

**Node granularity.** One node per model call or tool call is the usual unit, because the checkpoint after the node is then the resume point. A node that makes three paid calls in a row repeats all three on a retry (last lesson's Program 2 logic); split it. The opposite mistake is one node per line of Python, which makes the stream and the checkpoints noisy and costs framework time per step (last lesson, Program 5).

**What I did not test.** I did not run `Command` returns (a node that also picks the next node), which belong to the next lesson. I did not run the node `retry_policy`, `cache_policy`, `error_handler` or `timeout` that the `add_node` signature shows. I did not run subgraphs with their own state, nor the `Send` fan-out API. I did not benchmark TypedDict against Pydantic. I tested one Pydantic version (2.14.4) and one LangGraph version, and the checking behaviour in Program 1 is that of this combination.

---

## 7. Hands-On Lab: Bound the List, Edit by Id, Predict the Reducer

**Goal.** Measure two fixes for the doubling list, see message ids edit, append and remove, and predict what four reducers do to two parallel writes. Outputs below are from the lab code, run on this machine.

### Step 1: three reducers for the same buggy node

Every node returns the whole state, as in Program 2's bad case. The program runs 4 to 20 hops with `operator.add`, with a reducer that keeps the last 20 entries, and with one that keeps the last 5.

```python
# Lab step 1: the whole-state return with a bounded reducer, against the unbounded one of Program 2.
import operator, warnings; warnings.simplefilter("ignore")
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
def last_n(n): return lambda old, new: ((old or []) + new)[-n:]
def run(t, reducer):
    class L(TypedDict, total=False):
        log: Annotated[list, reducer]
    b = StateGraph(L)
    for i in range(t): b.add_node(f"n{i}", lambda s, i=i: {**s, "log": s.get("log", []) + [f"step {i}"]})     # the same bug as Program 2: the whole state is returned
    b.add_edge(START, "n0")
    for i in range(t - 1): b.add_edge(f"n{i}", f"n{i+1}")
    b.add_edge(f"n{t-1}", END)
    return len(b.compile().invoke({})["log"])
print(f"{'hops':>5} {'operator.add':>13} {'keep last 20':>13} {'keep last 5':>12}")
for t in (4, 8, 12, 16, 20): print(f"{t:>5} {run(t, operator.add):>13} {run(t, last_n(20)):>13} {run(t, last_n(5)):>12}")
```

```text
 hops  operator.add  keep last 20  keep last 5
    4            15            15            5
    8           255            20            5
   12          4095            20            5
   16         65535            20            5
   20       1048575            20            5
```

**Reading.** With `operator.add` the lengths are 15, 255, 4,095, 65,535 and 1,048,575: `2^t - 1` again, and the last row is a list of a million entries from twenty one-line nodes. A reducer that keeps the last 20 stops the growth at 20, and one that keeps the last 5 holds at 5 from the fourth hop on. **The bounded reducers hide the bug**: the program gives a plausible result, and the node is still wrong. At 4 hops the "keep 20" column shows 15, which is also the unbounded number, so a short test cannot tell the two apart. Use a bounded reducer as a safety net and the partial update as the fix, and test the length after each hop.

### Step 2: edit, append, remove

A first node writes an AI message with the id `a1`. A second node (a) writes a message with the same id, (b) writes a message with no id, or (c) removes the last message by its id.

```python
# Lab step 2: message ids. A node that edits the last AI message, a node that appends a copy, a node that removes it.
import warnings; warnings.simplefilter("ignore")
from langchain_core.messages import AIMessage, HumanMessage, RemoveMessage
from langgraph.graph import StateGraph, START, END, MessagesState
from langgraph.checkpoint.memory import InMemorySaver
def ask(s): return {"messages": [AIMessage("draft answer", id="a1")]}
def edit(s): return {"messages": [AIMessage("final answer", id=s["messages"][-1].id)]}                # same id: replaces
def append_copy(s): return {"messages": [AIMessage("final answer")]}                                  # no id: a new message
def remove(s): return {"messages": [RemoveMessage(id=s["messages"][-1].id)]}
for label, second in (("edit (same id)", edit), ("append (new id)", append_copy), ("remove last", remove)):
    g = StateGraph(MessagesState); g.add_node("ask", ask); g.add_node("second", second)
    g.add_edge(START, "ask"); g.add_edge("ask", "second"); g.add_edge("second", END)
    out = g.compile().invoke({"messages": [HumanMessage("question", id="h1")]})
    print(f"{label:<16} -> {len(out['messages'])} messages: {[(m.type, m.content) for m in out['messages']]}")
```

```text
edit (same id)   -> 2 messages: [('human', 'question'), ('ai', 'final answer')]
append (new id)  -> 3 messages: [('human', 'question'), ('ai', 'draft answer'), ('ai', 'final answer')]
remove last      -> 1 messages: [('human', 'question')]
```

**Reading.** The same id **replaced** the draft (2 messages, the answer now "final answer"), no id **appended** a second AI message (3 messages, and the user would see both), and `RemoveMessage` left only the question (1 message). The choice between editing and appending is the choice of whether you give the new message the old one's id. A node that "revises" an answer but forgets the id leaves the draft in the thread, and the model sees both on the next turn.

### Step 3: your own state

Take a graph you plan to write and list its keys. For each key write down: who writes it, whether two nodes can write it in one step, what the reducer is, what its starting value is, whether it can grow without limit, and whether it holds anything that must not be streamed or saved. A key you cannot answer these for is a bug you have not met yet.

### Change one thing and predict

Two parallel nodes write 3 and 5 to the same integer key. **Predict** the final value for each of these reducers: `operator.add`, the builtin `max`, `lambda old, new: max(old, new)`, `lambda old, new: min(old, new)` and `lambda old, new: new`.

<details>
<summary>Answer</summary>

The lab code and its output are real:

```python
# Lab, change one thing: two parallel nodes write 3 and 5 to the same integer key. Which reducer gives which total?
import operator, warnings; warnings.simplefilter("ignore")
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
for name, red in (("operator.add", operator.add), ("builtin max", max), ("lambda old, new: max(old, new)", lambda old, new: max(old, new)), ("lambda old, new: min(old, new)", lambda old, new: min(old, new)), ("lambda old, new: new", lambda old, new: new)):
    try:
        class S(TypedDict, total=False):
            total: Annotated[int, red]
        b = StateGraph(S); b.add_node("a", lambda s: {"total": 3}); b.add_node("b", lambda s: {"total": 5})
        b.add_edge(START, "a"); b.add_edge(START, "b"); b.add_edge("a", END); b.add_edge("b", END)
        print(f"{name:<32} -> {b.compile().invoke({})}")
    except Exception as e: print(f"{name:<32} -> RAISED {type(e).__name__}: {str(e)[:60]}")
```

```text
operator.add                     -> {'total': 8}
builtin max                      -> RAISED ValueError: no signature found for builtin <built-in function max>
lambda old, new: max(old, new)   -> {'total': 5}
lambda old, new: min(old, new)   -> {'total': 0}
lambda old, new: new             -> {'total': 5}
```

`operator.add` gave 8 (3 + 5, on top of the starting 0). The builtin `max` **raised `ValueError`** when the schema was built: "no signature found for builtin", so a reducer has to be a Python function (wrap it in a lambda). The `max` lambda gave 5. The `min` lambda gave **0**, not 3: the integer channel starts at 0 and the reducer is applied to that start as well as to the two writes, and 0 is the smallest. The "take the new value" lambda gave 5, which is the second node's write (the merge applied `a` then `b`, as the last lesson's thirty runs showed): relying on that order is relying on an implementation detail, so do not write a reducer whose result depends on which node ran last.
</details>

### Stretch

Write a reducer for a `seen` key that appends only entries that are not already in the list, and test it by returning the **whole** state from a node (as in the buggy version). Does the list still double? What does it hide? No solution is given.

### What you should have noticed

The state is a set of channels with rules, and the nodes only propose. The rules decide whether the program is right, and the common failures are all silent: a key name that is dropped, a type that is not checked, a list that doubles, a change that is not saved, a field that streams although the output hides it. The way to catch them is to look at the updates and the state after each node, in a test, with numbers.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A graph's memory use and checkpoint size grow much faster than the conversation.</b></summary>

**Situation.** A graph with a `log` or `messages` key uses an appending reducer. After a few dozen hops, runs get slow and the checkpoint file is far larger than expected.

**Question.** What do you check?

**Answer.** Print the length of each appending key after every node (Step 1 of section 5) and compare it with the number of hops. If it follows `2^t - 1` (1, 3, 7, 15, ...), some node returns the whole state (or the whole list) instead of the new entries (Program 2). Fix the node to return only the new entries, add a test that asserts `len(state[key]) == hops`, and bound the key with a reducer as a safety net. For messages, add a pruning step with `RemoveMessage` (Program 3) so the thread does not grow without limit.
</details>

<details>
<summary><b>Checkpoint 2: A field that the API should not return shows up in a streaming response.</b></summary>

**Situation.** The graph has an output schema that omits an internal field. The JSON from `invoke` is clean, but the server-sent events of the streaming endpoint contain the field.

**Question.** Why, and what is the fix?

**Answer.** The output schema filters the final result and, as the docs say, does not hide channels from streaming by default (Program 4, line 6). The field is also in the state, so it is in every saved checkpoint. Do not keep secrets or internal fields in the state: read them from the runtime context or the environment inside the node, or keep them in a separate private key that you strip. Filter the stream on the server (send only chosen nodes or keys), and test the streaming endpoint with a canary value to confirm that nothing sensitive is emitted.
</details>

<details>
<summary><b>Checkpoint 3: A node's change disappears after a restart.</b></summary>

**Situation.** A node appends to a list in the state and returns nothing. The result looks right in the response. After a crash and a resume from the checkpoint, the item is missing.

**Question.** Why, and how do you check the fix?

**Answer.** The node changed the state in place. The return value of the run showed the change, and the checkpoint did not record it (Program 5, last line: the saved state was `['first']`). The node must return the update (`{"items": ["new"]}`, with a reducer on `items`). To check, write a test that runs the node with a checkpointer and compares `get_state(config).values` with the result of `invoke`, for every node that touches a list or a dict, and fails if they differ.
</details>

---

## Key takeaways

- **What does a node return?** A partial update: only the keys it changes. The reducer of each key combines it with the old value, and a key with no reducer takes the new value (two writes in one step is an error).
- **What happens when a node returns the whole state through `operator.add`?** The list roughly doubles each hop: 1, 3, 7, ... 1,023 after ten hops and 1,048,575 after twenty. Return only the new entries.
- **Does a Pydantic state validate the updates of nodes?** No. It rejected a bad input and accepted a node that returned a string for an integer. Check updates in the node or in a test.
- **What happens to a key the schema does not know?** It is dropped without an error: `{"n": 5, "zzz": 1}` gave `{'n': 5}`. A typo in a key name is silent.
- **How do message ids work?** A message with an existing id replaces it, a message with a new id is appended, and `RemoveMessage` deletes by id (an unknown id raises `ValueError`). A thread grows without limit unless you prune: 24 messages and 2,598 tokens sent over 12 turns against 4 messages and 933.
- **Does the output schema hide a field?** From the result of `invoke`, yes. From `stream_mode="updates"`, no, and the field is still in the state and in every checkpoint. Keep secrets out of the state.
- **Can a node change the state in place?** It looks as if it works, and with a checkpointer the saved state did not contain the change. Always return an update.
- **What does a reducer start from?** The default of the type, so a `min` reducer over writes of 3 and 5 gave 0 on an integer key. Builtins like `max` cannot be used directly and need a lambda.

---

## Glossary: terms in one line

- **state schema**: the type that names the keys of a graph's state, written as a TypedDict, a dataclass or a Pydantic model.
- **channel**: one key of the state together with the rule that combines its writes.
- **reducer**: a function of the old value and the new value that returns the value to keep.
- **partial update**: the dictionary of only the changed keys that a node returns.
- **MessagesState**: a prebuilt state with one key, `messages`, that uses the `add_messages` reducer.
- **message id**: the identifier that lets a new message replace or remove an existing one.
- **input schema and output schema**: the narrower types of what a caller may send to the graph and what `invoke` returns from it.
- **private schema**: the narrower view of the state given to one node through its own `input_schema`.
- **runtime context**: per-run values passed with `context=` and read in a node through a `Runtime` parameter.
- **stream writer**: a function that a node uses to emit custom events in the `custom` stream mode.

---

## Further Reading & Sources

Opened for this lesson on 2026-12-28:

- [LangGraph graph API](https://docs.langchain.com/oss/python/langgraph/graph-api) - state schemas, reducers, messages, input and output schemas, nodes, super-steps and the recursion limit.
- [LangGraph overview](https://docs.langchain.com/oss/python/langgraph/overview) - what the runtime is for and when to use it rather than LangChain agents.
- [LangGraph persistence](https://docs.langchain.com/oss/python/langgraph/persistence) - checkpoints and threads, which the saved-state measurements rely on.
- [LangChain docs: agents](https://docs.langchain.com/oss/python/langchain/agents) - `create_agent` and its graph, whose state must be a TypedDict.
- Source of the installed `langgraph` package, consulted while writing, for the recursion limit default only.
- Every state, node, message and number in the programs: this lesson. Nothing in it comes from a real incident or a real company.

## Next

[LangGraph: Edges and Conditional Routing](../13-langgraph-edges-and-conditional-routing/README.md)
