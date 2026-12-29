# Human-in-the-Loop With LangGraph

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory
>
> **Prerequisites:** [Checkpointing and Persistence](../15-checkpointing-and-persistence/README.md) and [Human-in-the-Loop Patterns](../../10-ai-agents/13-human-in-the-loop-patterns/README.md) (the from-scratch version of the same idea).

> [!TIP]
> **The Golden Rule of Human-in-the-Loop in LangGraph:**
> **`interrupt()` does not wait: it ends the run, and a later call starts the node again from its first line.** The pause is a saved checkpoint plus a question; the answer arrives in a new call carrying `Command(resume=...)`. So put the expensive or irreversible work in a node *before* the one that asks, or make it safe to repeat; keep `interrupt()` out of a bare `try/except`; ask in the same order every time; and send only values that can be stored. A graph with an approval gate in front of a dangerous tool is the pattern that justifies all of it: the human sees exactly what is about to happen, and can approve it, change it or refuse it.

---

After this lesson you can pause a graph with `interrupt()` and resume it with `Command(resume=...)`, build an approve / edit / reject gate in front of a tool, show what a paused thread looks like from a different process, name the four ways this goes wrong (and see each one fail on the installed version), answer several questions that were raised in parallel, and say when a static breakpoint is still the right tool. Every program below was run on **Python 3.12.14, langgraph 1.3.6, langgraph-checkpoint 4.4.2, langgraph-checkpoint-sqlite 3.2.0, langgraph-prebuilt 1.2.0, langchain-core 1.9.7, on 2026-12-28**. There is no hosted model and no key: where a model would propose a tool call, LangChain's `GenericFakeChatModel` replays a scripted `AIMessage` (a real framework object with a scripted answer), and the dangerous tool is a fake `send_email` that only appends to a list called `OUTBOX`. No email, refund or file was ever touched.

## 1. The question this lesson answers

How does a graph stop and wait for a person, and what must you do so that nothing happens twice, nothing is lost, and the wrong thing is never done while it waits?

A person is slow and a process is not: a human may answer in a minute or in two days, a server may restart in between, and the request that carries the answer is a different request from the one that carried the question. A graph that "waits" inside a function call would hold a process for days. LangGraph's answer is to **not wait**: `interrupt()` saves the state through the checkpointer (Lesson 15) and returns control to the caller with the question; the next `invoke` with the answer continues. The price is a rule about the node that contains the call, and every failure in this lesson is a way of breaking that rule.

---

## 2. Visual Mental Models: Pause, Resume, Gate

### Two calls, one pause

```mermaid
flowchart TD
    C1["Call 1: invoke(input, config)"] --> N["node runs up to interrupt()"]
    N --> P["checkpoint saved, question returned to the caller"]
    P --> C2["Call 2: invoke(Command(resume=answer), config)"]
    C2 --> R["the node starts again from its first line"]
    R --> D["interrupt() returns the answer, the node finishes"]
```

The first call returns a result that contains the question (under the key `__interrupt__`; with `version="v2"` it is an `.interrupts` field of a `GraphOutput`). Nothing runs while the person thinks. The second call carries the same `thread_id`, so the checkpointer finds the paused thread, and the value in `Command(resume=...)` becomes the return value of the `interrupt()` call. The dotted line between the calls can be any length of time and any number of processes.

### The approval gate in front of a tool

```mermaid
flowchart TD
    A["agent: the model proposes a tool call"] --> G["gate: interrupt with the proposed call"]
    G --> T["approve or edit: tools node runs the call"]
    G --> B["reject: a note goes back to the agent"]
    T --> A
    B --> A
```

The gate sits between the model's proposal and the tool. The human sees the call (name and arguments), not a summary of it, and answers with one of three actions. **Approve** goes on to the tool unchanged. **Edit** replaces the arguments first, so the tool runs the human's version. **Reject** never reaches the tool: a tool message with the reason goes back to the agent so the model can answer or try something else. Program 2 runs all three.

### What the gate must never do

```mermaid
flowchart TD
    X1["Work done above interrupt() in the same node"] --> X2["runs again on resume"]
    X3["interrupt() inside a bare except"] --> X4["the pause is swallowed"]
    X5["Questions asked in a different order"] --> X6["answers go to the wrong question"]
```

Each box on the left is a mistake that looks harmless in a test that never resumes. Program 3 runs the second, third and a fourth (a payload that cannot be stored), Program 1 shows the first, and Lab step 1 shows what it costs.

---

## 3. Worked Example: A Refund, a Draft, and Who Saw What

> [!NOTE]
> **A constructed scenario, not a real incident.** The refund amounts, the draft texts and the e-mail addresses are made up, and every effect is a fake that appends to a list. Every output is from a run of the code shown.

A graph writes a draft message, asks a person "Send this?", and sends it. In the first version the draft is written **in the same node, above `interrupt()`**. The person sees "draft number 1" and says yes. The graph resumes: the node starts again from its first line, writes "draft number 2", reaches `interrupt()`, which now returns the saved "yes", and goes on to send **draft 2**, a text that nobody approved. Lab step 1 prints exactly that: two model calls, a question showing draft 1 and a final state holding draft 2. In the second version the draft is its own node: it ran once, its output was saved in the checkpoint, and the node that asks starts again from a state that already holds draft 1: one call, and the approved text is the text that is sent. The same split is the answer to "the person must approve the *same* thing that happens". The gate of Program 2 applies it: the model call lives in the `agent` node, the question in the `gate` node, the effect in the `tools` node.

<!-- play: genai-lc-resume -->

---

## 4. Runnable Python Example: Pause, Gate, Break the Rules

The programs need `langgraph`, `langchain-core` and (Program 4) `langgraph-checkpoint-sqlite`: `uv pip install langchain langchain-core langgraph langgraph-checkpoint-sqlite`. They are plain code blocks, not Run-button blocks.

### Program 1: pause, inspect, resume

```python
# Program 1: pause with interrupt(), look at the paused thread, resume with Command(resume=...).
# No model: the first half of the node is a counter that stands for "work done before the question" (a model call, say).
import importlib.metadata as md, platform
from typing import Annotated, TypedDict
import operator
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import interrupt, Command

print("python", platform.python_version(), "| langgraph", md.version("langgraph"), "| langgraph-prebuilt", md.version("langgraph-prebuilt"))

class State(TypedDict):
    request: str
    decision: str
    log: Annotated[list, operator.add]

work_before_question = 0
def review(state):
    global work_before_question
    work_before_question += 1                                      # runs every time the node starts, including after a resume
    decision = interrupt({"question": "Approve this refund?", "request": state["request"]})
    return {"decision": decision, "log": [f"human said {decision!r}"]}

b = StateGraph(State)
b.add_node("review", review)
b.add_edge(START, "review"); b.add_edge("review", END)
graph = b.compile(checkpointer=InMemorySaver())
config = {"configurable": {"thread_id": "refund-17"}}

first = graph.invoke({"request": "refund 40 EUR", "log": []}, config)
print("1. first call returned keys:", list(first))
print("   __interrupt__ payload   :", first["__interrupt__"][0].value)
snap = graph.get_state(config)
print("2. paused thread: next =", snap.next, "| interrupts =", len(snap.interrupts), "| decision in state =", snap.values.get("decision"))

done = graph.invoke(Command(resume="approved"), config)
print("3. after Command(resume='approved'):", {k: done[k] for k in ("decision", "log")})
print("4. times the node body started:", work_before_question, "(once for the pause, once for the resume)")

config2 = {"configurable": {"thread_id": "refund-18"}}
out = graph.invoke({"request": "refund 90 EUR", "log": []}, config2, version="v2")
print("\nwith version='v2' the result is a", type(out).__name__, "| .interrupts:", [i.value["request"] for i in out.interrupts], "| .value keys:", list(out.value))
```

**Output:**

```text
python 3.12.14 | langgraph 1.3.6 | langgraph-prebuilt 1.2.0
1. first call returned keys: ['request', 'log', '__interrupt__']
   __interrupt__ payload   : {'question': 'Approve this refund?', 'request': 'refund 40 EUR'}
2. paused thread: next = ('review',) | interrupts = 1 | decision in state = None
3. after Command(resume='approved'): {'decision': 'approved', 'log': ["human said 'approved'"]}
4. times the node body started: 2 (once for the pause, once for the resume)

with version='v2' the result is a GraphOutput | .interrupts: ['refund 90 EUR'] | .value keys: ['request', 'log']
```

Step 1: the first call did not fail and did not finish. It returned the state with an extra key, `__interrupt__`, holding an `Interrupt` object whose `value` is the payload given to `interrupt()` (a dictionary with the question and the request, so the caller can show it). Step 2: the saved thread has `next = ('review',)`: the node has not completed, and `get_state(...).interrupts` holds the question; the key `decision` is not in the state yet. Step 3: `Command(resume='approved')` made `interrupt()` return `'approved'`, and the node wrote it to the state. Step 4 is the sentence to remember: **the node body started twice**, once for the pause and once for the resume. Everything above the `interrupt()` line ran twice. The last line shows the other result shape: with `version="v2"`, `invoke` returns a `GraphOutput` whose `.value` is the state and whose `.interrupts` is the tuple of pending questions, which is easier to handle than a special key in a dictionary.

### Program 2: an approve / edit / reject gate in front of a fake tool

```python
# Program 2: an approval gate in front of a dangerous tool. The model is a scripted stand-in (GenericFakeChatModel replaying
# one proposed tool call, then a final answer). The tool is a fake: send_email only appends to OUTBOX. The human answers
# {"action": "approve"} | {"action": "edit", "args": {...}} | {"action": "reject", "reason": "..."}.
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langgraph.graph import StateGraph, START, END, MessagesState
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import interrupt, Command

OUTBOX = []
def send_email(to, body):                                           # a fake: it only records what it was asked to send
    OUTBOX.append((to, body)); return f"queued for {to}"

PROPOSAL = {"name": "send_email", "args": {"to": "all-customers@example.com", "body": "Our service is down."}, "id": "call_1"}

def build(final_text):
    model = GenericFakeChatModel(messages=iter([AIMessage(content="", tool_calls=[PROPOSAL]), AIMessage(content=final_text)]))
    def agent(state):
        return {"messages": [model.invoke(state["messages"])]}
    def route(state):
        return "gate" if state["messages"][-1].tool_calls else END
    def gate(state):
        call = state["messages"][-1].tool_calls[0]
        answer = interrupt({"proposed_call": {"name": call["name"], "args": call["args"]}})
        if answer["action"] == "reject":
            note = ToolMessage(content=f"Rejected by a human: {answer['reason']}", tool_call_id=call["id"])
            return Command(update={"messages": [note]}, goto="agent")
        if answer["action"] == "edit":                              # replace the proposal (same message id) with the edited one
            edited = AIMessage(content="", tool_calls=[{**call, "args": answer["args"]}], id=state["messages"][-1].id)
            return Command(update={"messages": [edited]}, goto="tools")
        return Command(goto="tools")
    def tools(state):
        call = state["messages"][-1].tool_calls[0]
        return {"messages": [ToolMessage(content=send_email(**call["args"]), tool_call_id=call["id"])]}
    b = StateGraph(MessagesState)
    b.add_node("agent", agent); b.add_node("gate", gate, destinations=("tools", "agent")); b.add_node("tools", tools)
    b.add_edge(START, "agent"); b.add_conditional_edges("agent", route, ["gate", END])
    b.add_edge("tools", "agent")
    return b.compile(checkpointer=InMemorySaver())

CASES = {
    "approve": ({"action": "approve"}, "I sent the notice."),
    "edit":    ({"action": "edit", "args": {"to": "ops-team@example.com", "body": "Our service is down."}}, "I sent it to the ops team only."),
    "reject":  ({"action": "reject", "reason": "wrong audience, ask ops first"}, "I did not send it, as asked."),
}
for name, (answer, final_text) in CASES.items():
    OUTBOX.clear()
    graph = build(final_text); config = {"configurable": {"thread_id": name}}
    paused = graph.invoke({"messages": [HumanMessage("Tell people about the outage.")]}, config, version="v2")
    shown = paused.interrupts[0].value["proposed_call"]
    outbox_while_paused = list(OUTBOX)
    out = graph.invoke(Command(resume=answer), config, version="v2")
    print(f"[{name}] shown to the human: {shown['name']} to {shown['args']['to']}")
    print(f"        outbox while paused: {outbox_while_paused} | after the answer: {OUTBOX}")
    print(f"        message trail: {[m.type for m in out.value['messages']]} | last: {out.value['messages'][-1].content!r}")
```

**Output:**

```text
[approve] shown to the human: send_email to all-customers@example.com
        outbox while paused: [] | after the answer: [('all-customers@example.com', 'Our service is down.')]
        message trail: ['human', 'ai', 'tool', 'ai'] | last: 'I sent the notice.'
[edit] shown to the human: send_email to all-customers@example.com
        outbox while paused: [] | after the answer: [('ops-team@example.com', 'Our service is down.')]
        message trail: ['human', 'ai', 'tool', 'ai'] | last: 'I sent it to the ops team only.'
[reject] shown to the human: send_email to all-customers@example.com
        outbox while paused: [] | after the answer: []
        message trail: ['human', 'ai', 'tool', 'ai'] | last: 'I did not send it, as asked.'
```

In all three cases the scripted model proposed the same call: `send_email` to all customers. The gate paused the run with the proposed name and arguments as its payload, and `OUTBOX` was **empty while the run was paused**: nothing happens before the answer. **Approve:** the tool ran with the arguments as proposed. **Edit:** the human's arguments replaced the proposal (the gate returns an `AIMessage` with the same message id, so the message list replaces the old one instead of adding a second), and the tool sent to `ops-team@example.com`. **Reject:** the outbox stayed empty; the gate returned `Command(update=..., goto="agent")` with a tool message that carries the reason, and the scripted model's second reply (a final answer) ended the run. The message trail `['human', 'ai', 'tool', 'ai']` has the same shape in all three, which is the point of answering a rejected call with a tool message: the conversation stays valid for a model that expects every tool call to be followed by a result. The gate uses `Command` for routing (Lesson 13) and declares its possible destinations with `destinations=("tools", "agent")` so that the drawing is right.

### Program 3: four ways to get it wrong

```python
# Program 3: four ways to get interrupt() wrong, each run on the installed version.
import operator
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import interrupt, Command

class State(TypedDict):
    answer: str

def one_node_graph(fn, saver=None):
    b = StateGraph(State)
    b.add_node("n", fn); b.add_edge(START, "n"); b.add_edge("n", END)
    return b.compile(checkpointer=saver)

# 1. no checkpointer: the first call "works", the resume cannot
g = one_node_graph(lambda s: {"answer": interrupt("Approve?")})
first = g.invoke({"answer": ""}, {"configurable": {"thread_id": "1"}})
print("1. no checkpointer, first call returned keys", list(first))
try:
    g.invoke(Command(resume="yes"), {"configurable": {"thread_id": "1"}})
except Exception as e:
    print("   resume ->", type(e).__name__ + ":", e)

# 2. a bare except swallows the pause
def swallow(s):
    try:
        return {"answer": interrupt("Approve?")}
    except Exception as e:
        return {"answer": f"error handler caught {type(e).__name__}"}
out = one_node_graph(swallow, InMemorySaver()).invoke({"answer": ""}, {"configurable": {"thread_id": "1"}})
print("2. bare except: the run did not pause, answer =", out["answer"])

# 3. the order of interrupts changes between the first run and the resume
flag = {"ask_name": True}
def two_questions(s):
    got = []
    if flag["ask_name"]:
        got.append(("name", interrupt("What is your name?")))
    got.append(("city", interrupt("What is your city?")))
    return {"answer": str(got)}
g = one_node_graph(two_questions, InMemorySaver()); cfg = {"configurable": {"thread_id": "1"}}
first = g.invoke({"answer": ""}, cfg)
print("3. first question shown:", first["__interrupt__"][0].value)
flag["ask_name"] = False                                            # the condition changed before the resume
out = g.invoke(Command(resume="Asha"), cfg)
print("   resumed with 'Asha', answer =", out["answer"], "(the name went to the city question)")

# 4. a payload the checkpointer cannot store
try:
    one_node_graph(lambda s: {"answer": interrupt({"callback": lambda x: x})}, InMemorySaver()).invoke({"answer": ""}, {"configurable": {"thread_id": "1"}})
except Exception as e:
    print("4. payload with a function:", type(e).__name__ + ":", e)
```

**Output:**

```text
1. no checkpointer, first call returned keys ['answer', '__interrupt__']
   resume -> RuntimeError: Cannot use Command(resume=...) without checkpointer
2. bare except: the run did not pause, answer = error handler caught GraphInterrupt
3. first question shown: What is your name?
   resumed with 'Asha', answer = [('city', 'Asha')] (the name went to the city question)
4. payload with a function: TypeError: Type is not msgpack serializable: Interrupt
```

**1. No checkpointer.** The first call returned an interrupt, as if all were well, but the resume raised `RuntimeError: Cannot use Command(resume=...) without checkpointer`. A graph that pauses without a checkpointer cannot be continued: compile with one. **2. A bare `except`.** The `try/except Exception` around `interrupt()` caught the pause itself (`GraphInterrupt` is an `Exception` subclass), so the run did not stop and the handler's text became the answer. The docs say not to wrap `interrupt()` in a bare try/except; catch the specific errors you expect. **3. Order.** The node has two questions, the first only `if ask_name`. After the first pause the condition changed to false; the resume value `'Asha'`, meant for the name, went to the *city* question. Resume values are matched to `interrupt()` calls by their order inside the node, so the sequence of calls must not depend on anything that can change between runs. **4. A payload that cannot be stored.** A function in the payload failed with the serializer's `TypeError`, because the interrupt is part of what the checkpointer writes (Lesson 15); send strings, numbers and dictionaries of them.

### Program 4: the pause survives the process

`gate.py` is a graph with one node that asks "Approve a refund of 40 EUR?", on a SQLite file. It is run as three separate commands: `start`, `resume yes`, and then, for contrast, `resume no`.

```python
# Program 4 (save as gate.py): the pause survives the process. A refund waits for a person; the person answers from another process.
# usage: python gate.py DB THREAD start            -> runs until the question, then the process exits
#        python gate.py DB THREAD resume ANSWER    -> a new process continues the same thread
import sys
from typing import TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.types import interrupt, Command

class State(TypedDict):
    amount: int
    result: str

def decide(state):
    ok = interrupt({"question": f"Approve a refund of {state['amount']} EUR?"})
    return {"result": f"refund of {state['amount']} EUR {'paid' if ok == 'yes' else 'refused'}"}

b = StateGraph(State)
b.add_node("decide", decide)
b.add_edge(START, "decide"); b.add_edge("decide", END)

db, thread, mode = sys.argv[1:4]
with SqliteSaver.from_conn_string(db) as saver:
    graph = b.compile(checkpointer=saver)
    config = {"configurable": {"thread_id": thread}}
    if mode == "start":
        out = graph.invoke({"amount": 40, "result": ""}, config)
        print("paused with:", out["__interrupt__"][0].value)
    elif mode == "resume":
        before = graph.get_state(config)
        print("this process sees next =", before.next, "| interrupts =", [i.value for i in before.interrupts])
        out = graph.invoke(Command(resume=sys.argv[4]), config)
        print("result:", out["result"])
```

```text
$ python gate.py gate.db refund-7 start
paused with: {'question': 'Approve a refund of 40 EUR?'}
$ python gate.py gate.db refund-7 resume yes
this process sees next = ('decide',) | interrupts = [{'question': 'Approve a refund of 40 EUR?'}]
result: refund of 40 EUR paid
$ python gate.py gate.db refund-7 resume no   # a second answer to the same thread
this process sees next = () | interrupts = []
result: refund of 40 EUR paid
```

The `start` process printed the question and exited: the run ended without an answer, and the question was stored in the file. A **different process** opened the same file and thread and saw `next = ('decide',)` and the stored question; `resume yes` finished the run and returned "refund of 40 EUR paid". The third command is a mistake worth seeing: a second answer to a finished thread. The process saw `next = ()` and no pending questions, and returned the saved result unchanged: the answer `no` was **ignored without an error**. A service that accepts answers from a web form should therefore check that the thread is actually waiting (`get_state(config).next` and `.interrupts`) before it accepts an answer, and tell the person if it is not; otherwise a late or double click looks like it worked.

### Program 5: several questions at once

```python
# Program 5: two parallel branches interrupt in the same super-step. Each question has an id; resume them together or one at a time.
import operator
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import interrupt, Command

class State(TypedDict):
    vals: Annotated[list, operator.add]

def ask(name):
    return lambda s: {"vals": [f"{name}={interrupt(f'value for {name}?')}"]}

b = StateGraph(State)
b.add_node("a", ask("a")); b.add_node("b", ask("b")); b.add_node("c", lambda s: {"vals": ["done"]})
b.add_edge(START, "a"); b.add_edge(START, "b"); b.add_edge(["a", "b"], "c"); b.add_edge("c", END)
graph = b.compile(checkpointer=InMemorySaver())

cfg = {"configurable": {"thread_id": "together"}}
out = graph.invoke({"vals": []}, cfg, version="v2")
print("together: questions:", [(i.id[:6] + "...", i.value) for i in out.interrupts])
out = graph.invoke(Command(resume={i.id: f"answer to {i.value!r}" for i in out.interrupts}), cfg, version="v2")
print("          result:", out.value["vals"], "| still waiting:", len(out.interrupts))

cfg = {"configurable": {"thread_id": "one-by-one"}}
out = graph.invoke({"vals": []}, cfg, version="v2")
ids = [i.id for i in out.interrupts]
out = graph.invoke(Command(resume={ids[0]: "one"}), cfg, version="v2")
print("one by one: after the first answer, state", out.value["vals"], "| waiting for", [i.value for i in out.interrupts])
out = graph.invoke(Command(resume={ids[1]: "two"}), cfg, version="v2")
print("            after the second answer, state", out.value["vals"], "| waiting:", len(out.interrupts))
```

**Output:**

```text
together: questions: [('dc042e...', 'value for a?'), ('569af9...', 'value for b?')]
          result: ["a=answer to 'value for a?'", "b=answer to 'value for b?'", 'done'] | still waiting: 0
one by one: after the first answer, state ['a=one'] | waiting for ['value for b?']
            after the second answer, state ['a=one', 'b=two', 'done'] | waiting: 0
```

Two parallel branches (`a` and `b`) each called `interrupt()` in the same super-step, so the first call returned **two** questions, each with its own `id`. They can be answered together, with `Command(resume={id: value, ...})`, as in the first block, or one at a time: after only the first answer the state held `['a=one']` and the run was still waiting for `b`; after the second the join node `c` ran. This is the shape of "ask three reviewers": raise all questions together, and let the answers come in any order.

### Program 6: a static breakpoint next to `interrupt()`

```python
# Program 6: the older way, a static breakpoint (interrupt_before), next to interrupt(). Same two-node graph, same question.
import operator
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import interrupt, Command

class State(TypedDict):
    log: Annotated[list, operator.add]
step = lambda name: (lambda s: {"log": [name]})

b = StateGraph(State)
b.add_node("draft", step("draft")); b.add_node("send", step("send"))
b.add_edge(START, "draft"); b.add_edge("draft", "send"); b.add_edge("send", END)
static = b.compile(checkpointer=InMemorySaver(), interrupt_before=["send"])
cfg = {"configurable": {"thread_id": "s"}}
print("static : first call ->", static.invoke({"log": []}, cfg), "| next =", static.get_state(cfg).next)
print("         invoke(None) ->", static.invoke(None, cfg), "(no payload went out, no value came in)")

def send_with_question(s):
    ok = interrupt("Send it?")
    return {"log": ["send" if ok else "skipped"]}
b = StateGraph(State)
b.add_node("draft", step("draft")); b.add_node("send", send_with_question)
b.add_edge(START, "draft"); b.add_edge("draft", "send"); b.add_edge("send", END)
dyn = b.compile(checkpointer=InMemorySaver())
cfg = {"configurable": {"thread_id": "d"}}
first = dyn.invoke({"log": []}, cfg)
print("dynamic: first call ->", first["log"], "| question:", first["__interrupt__"][0].value)
print("         resume False ->", dyn.invoke(Command(resume=False), cfg))
```

**Output:**

```text
static : first call -> {'log': ['draft']} | next = ('send',)
         invoke(None) -> {'log': ['draft', 'send']} (no payload went out, no value came in)
dynamic: first call -> ['draft'] | question: Send it?
         resume False -> {'log': ['draft', 'skipped']}
```

`interrupt_before=["send"]` at compile time pauses the graph before `send` with no payload and no answer: the caller reads the state, and `invoke(None, config)` continues. The docs (opened 2026-12-28) call these static interrupts a debugging tool for stepping through a graph, and **not recommended for human-in-the-loop** workflows, where `interrupt()` should be used: the dynamic call carries a question out and an answer in (`Command(resume=False)` made the node write `skipped`), and it can be raised inside a node, after a condition, and inside a tool. A static breakpoint also has to be passed again on every run if set at run time, or it is dropped.

---

## 5. Practical CLI Workflows: Inspecting a Paused Thread

These ran in the same environment on 2026-12-28.

**The installed versions**: the shape of the interrupt result changed in recent releases (the `version="v2"` result type), so print them first:

```text
langchain                   1.7.1
langchain-core              1.9.7
langgraph                   1.3.6
langgraph-checkpoint        4.4.2
langgraph-checkpoint-sqlite 3.2.0
langgraph-prebuilt          1.2.0
```

**See a pause and a resume in the event stream.** `stream_mode="updates"` reports the pause as an update with the key `__interrupt__`, and the resume as the update of the node that was waiting. A front end that streams a run needs to treat that first key as "ask the user", not as an error:

```python
# the pause and the resume seen in the event stream: stream_mode="updates" reports __interrupt__ as an update of its own
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p1_pause as p
from langgraph.types import Command
cfg = {"configurable": {"thread_id": "stream-1"}}
print("first call:")
for ev in p.graph.stream({"request": "refund 5 EUR", "log": []}, cfg, stream_mode="updates"):
    print("  ", ev)
print("resume:")
for ev in p.graph.stream(Command(resume="approved"), cfg, stream_mode="updates"):
    print("  ", ev)
```

**Output:**

```text
first call:
   {'__interrupt__': (Interrupt(value={'question': 'Approve this refund?', 'request': 'refund 5 EUR'}, id='d31ea5661518ea5551474fc2d53f09d3', response_schema=None),)}
resume:
   {'review': {'decision': 'approved', 'log': ["human said 'approved'"]}}
```

**Find out whether a thread is waiting** (what a web handler should do before it accepts an answer; the check is two calls on the snapshot, the same ones as Program 4's `resume` branch prints):

```python
# is this thread waiting for an answer? the check a web handler makes before it accepts one (Program 1 saved as p1_pause.py)
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p1_pause as p
from langgraph.types import Command

def waiting(graph, thread_id):
    snapshot = graph.get_state({"configurable": {"thread_id": thread_id}})
    return bool(snapshot.next) and bool(snapshot.interrupts), [i.value for i in snapshot.interrupts]

cfg = {"configurable": {"thread_id": "h-1"}}
print("unknown thread     :", waiting(p.graph, "h-1"))
p.graph.invoke({"request": "refund 7 EUR", "log": []}, cfg)
print("after the pause    :", waiting(p.graph, "h-1"))
p.graph.invoke(Command(resume="approved"), cfg)
print("after the answer   :", waiting(p.graph, "h-1"))
```

**Output:**

```text
unknown thread     : (False, [])
after the pause    : (True, [{'question': 'Approve this refund?', 'request': 'refund 7 EUR'}])
after the answer   : (False, [])
```

A thread that was never started and a thread that has finished both read as "not waiting", and only the paused one reads as waiting with its question. That is the test to put in front of the endpoint that accepts answers.

---

## 6. Going Deeper: What the Docs Say and Where the Edges Are

**What the docs require.** The interrupts page (opened 2026-12-28) lists three things: a checkpointer, a `thread_id` in the config, and a JSON-serializable payload. It says the node restarts from its first line on resume, so code before `interrupt()` runs again and side effects before it should be idempotent or moved after it. It says the rules of `interrupt()`: no bare `try/except`; do not reorder, conditionally skip or loop over calls with non-deterministic logic; pass simple values. Programs 1 and 3 ran each of these rules and show the failure.

**`Command(resume=...)` is an input, the rest of `Command` is for returning.** The page says `Command(resume=...)` is the only `Command` pattern meant as input to `invoke` or `stream`; `update`, `goto` and `graph` are for returning from nodes. The gate of Program 2 uses the other fields in the node (`goto`, `update`), and the caller uses `resume`.

**The old name.** Older tutorials and the earlier version of this lesson describe human-in-the-loop with static breakpoints and with exceptions raised from a node; Program 6 shows the static form still works and why it is not the recommended one.

**An answer has no built-in schema or expiry.** In Program 4 the second answer was ignored without error and the first accepted whatever it was given. Validating the answer (Lab step 2 runs a gate that asks again instead of failing), recording who gave it (Lab step 3), and deciding what happens when nobody answers for two days (a timeout job that resumes with a default, or deletes the thread) are your code. I found nothing about expiry on the pages I opened.

**Idempotency again.** The resume re-runs the node, and a replay or fork from an older checkpoint (Lesson 15) re-triggers interrupts too: the time-travel page says interrupts are always re-triggered, and the node containing `interrupt()` pauses again for a new `Command(resume=...)`. A gate in front of a payment is therefore also a gate in front of every replay.

**Where the person lives.** I did not build a user interface, a queue or a notification: the lesson is the graph's side. A reviewer needs the payload, the thread id and a way to send the answer to a handler that calls `invoke(Command(resume=...))` with the same id; the payload should hold everything the person needs to decide (Program 2 shows the call's name and arguments), because the person will not see the graph.

**What I did not verify.** Subgraph interrupts, interrupts inside tools that run in parallel with a model call, and the behaviour of `AsyncSqliteSaver` or PostgreSQL under concurrent answers to one thread.

---

## 7. Hands-On Lab: Cost, Validation, Audit

**Goal:** show what work above `interrupt()` costs, make a gate that asks again, keep an audit trail, and predict how often a node body starts. Save Program 2 as `p2_gate.py` in a folder; Lab step 2 imports it.

### Step 1: work above the question runs twice

```python
# Lab step 1: work before the question runs again on resume. A fake "model call" counter, in one node and then in two nodes.
from typing import TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import interrupt, Command

class State(TypedDict):
    draft: str
    ok: str
model_calls = 0
def write_draft(state):
    global model_calls
    model_calls += 1                                                # stands for an expensive, paid model call
    return {"draft": f"draft number {model_calls}"}
def ask(state):
    return {"ok": interrupt(f"Send this? {state['draft']}")}

def run(split):
    global model_calls
    model_calls = 0
    b = StateGraph(State)
    if split:                                                       # two nodes: the call is checkpointed before the pause
        b.add_node("write", write_draft); b.add_node("ask", ask)
        b.add_edge(START, "write"); b.add_edge("write", "ask"); b.add_edge("ask", END)
    else:                                                           # one node: the call sits before interrupt() in the same body
        def both(state):
            draft = write_draft(state)
            return ask({**state, **draft}) | draft
        b.add_node("both", both); b.add_edge(START, "both"); b.add_edge("both", END)
    g = b.compile(checkpointer=InMemorySaver()); cfg = {"configurable": {"thread_id": "t"}}
    first = g.invoke({"draft": "", "ok": ""}, cfg)
    question = first["__interrupt__"][0].value
    final = g.invoke(Command(resume="yes"), cfg)
    return question, model_calls, final["draft"]
for split in (False, True):
    question, calls, final = run(split)
    print(f"{'two nodes' if split else 'one node '}: model calls = {calls} | the human saw {question!r} | the state ends with {final!r}")
```

**Output:**

```text
one node : model calls = 2 | the human saw 'Send this? draft number 1' | the state ends with 'draft number 2'
two nodes: model calls = 1 | the human saw 'Send this? draft number 1' | the state ends with 'draft number 1'
```

With one node, the "model call" ran twice (once before the pause, once after the resume), and the question showed draft 1 while the state ended with **draft 2**: what the person approved is not what was sent. With two nodes the call ran once and the state ends with the draft the person saw. The fix costs one more node and one more key in the state.

### Step 2: an answer in the wrong shape

```python
# Lab step 2: a human answer in the wrong shape. Save Program 2 as p2_gate.py (its output is hidden here).
# First the gate of Program 2 as it is, then a version that asks again instead of crashing.
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p2_gate as p
from langchain_core.messages import HumanMessage
from langgraph.types import Command

graph = p.build("I sent the notice.")
cfg = {"configurable": {"thread_id": "bad-1"}}
graph.invoke({"messages": [HumanMessage("Tell people about the outage.")]}, cfg)
try:
    graph.invoke(Command(resume="yes"), cfg)                        # a bare string, where the gate expects a dict
except Exception as e:
    print("string answer ->", type(e).__name__ + ":", e)
print("outbox:", p.OUTBOX, "| thread still waiting at:", graph.get_state(cfg).next)

# a gate that asks again, with a conditional edge instead of a while-True loop around interrupt()
from typing import TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import interrupt

class State(TypedDict):
    answer: str
    error: str
def ask(state):
    answer = interrupt({"question": "Send it? (yes or no)", "error": state["error"]})
    return {"answer": answer, "error": "" if answer in ("yes", "no") else f"{answer!r} is not yes or no"}
b = StateGraph(State)
b.add_node("ask", ask); b.add_edge(START, "ask"); b.add_conditional_edges("ask", lambda s: "ask" if s["error"] else END, ["ask", END])
g = b.compile(checkpointer=InMemorySaver()); cfg = {"configurable": {"thread_id": "v"}}
r = g.invoke({"answer": "", "error": ""}, cfg)
print("\nvalidating gate, shown:", r["__interrupt__"][0].value)
for reply in ("maybe", "yes"):
    r = g.invoke(Command(resume=reply), cfg)
    print(f"  resumed with {reply!r} ->", r["__interrupt__"][0].value if "__interrupt__" in r else {"answer": r["answer"]})
```

**Output:**

```text
string answer -> TypeError: string indices must be integers, not 'str'
outbox: [] | thread still waiting at: ('gate',)

validating gate, shown: {'question': 'Send it? (yes or no)', 'error': ''}
  resumed with 'maybe' -> {'question': 'Send it? (yes or no)', 'error': "'maybe' is not yes or no"}
  resumed with 'yes' -> {'answer': 'yes'}
```

The first part sends a bare `"yes"` to the gate of Program 2, which expects a dictionary: the resume raised `TypeError: string indices must be integers`, the outbox is still empty, and the thread is **still waiting at `gate`**, so a corrected answer can still be sent. The second part is a gate that validates: the node writes an `error` key when the answer is not `yes` or `no`, and a **conditional edge** sends the run back to the same node, which asks again with the error in the new question. The docs recommend this form (a conditional edge) over a `while True` loop around `interrupt()`, because each question then is a node run and a checkpoint of its own.

### Step 3: an audit trail

```python
# Lab step 3: an audit trail. The answer carries who gave it; the state keeps it; get_state_history shows it afterwards.
import operator
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import interrupt, Command

class State(TypedDict):
    amount: int
    audit: Annotated[list, operator.add]
def decide(state):
    answer = interrupt({"question": f"Refund {state['amount']} EUR?"})
    return {"audit": [{"decision": answer["decision"], "by": answer["by"]}]}
b = StateGraph(State); b.add_node("decide", decide); b.add_edge(START, "decide"); b.add_edge("decide", END)
g = b.compile(checkpointer=InMemorySaver()); cfg = {"configurable": {"thread_id": "r-1"}}
g.invoke({"amount": 40, "audit": []}, cfg)
g.invoke(Command(resume={"decision": "approved", "by": "asha"}), cfg)
print(f"{'step':>5} {'source':<7} {'next':<10} audit")
for s in g.get_state_history(cfg):
    print(f"{s.metadata['step']:>5} {s.metadata['source']:<7} {str(s.next):<10} {s.values.get('audit')}")
```

**Output:**

```text
 step source  next       audit
    1 loop    ()         [{'decision': 'approved', 'by': 'asha'}]
    0 loop    ('decide',) []
   -1 input   ('__start__',) []
```

The answer is a dictionary that names the person (`"by": "asha"`) and the decision; the node appends it to an `audit` key with a reducer. After the run, `get_state_history` shows the checkpoint before the answer (`next = ('decide',)`, empty audit) and the one after (the entry). A thread's history is the record of what was asked and answered, but only what you put in the state is in it: the identity of the person comes from your authentication layer, not from LangGraph, so pass it in.

### Change one thing and predict

A node asks two questions, the first with `interrupt("first question?")` and the second with `interrupt("second question?")`, and starts with a counter increment. The graph is started and then resumed **twice** (answers `A` and `B`). **How many times has the counter been incremented by the end?**

<details>
<summary>Answer</summary>

Three times: once at the start, once at the resume that answers the first question, once at the resume that answers the second. Each call re-enters the node from its first line, and the earlier `interrupt()` calls return their saved answers instead of asking again.

```python
# Change-one-thing: a node with TWO interrupts and a counter at the top. It is started, then resumed twice. How many times does the counter run?
from typing import TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import interrupt, Command

class State(TypedDict):
    out: str
starts = 0
def node(state):
    global starts
    starts += 1
    a = interrupt("first question?")
    b = interrupt("second question?")
    return {"out": f"{a} and {b}"}
b = StateGraph(State); b.add_node("n", node); b.add_edge(START, "n"); b.add_edge("n", END)
g = b.compile(checkpointer=InMemorySaver()); cfg = {"configurable": {"thread_id": "t"}}
r = g.invoke({"out": ""}, cfg);                      print("call 1:", r["__interrupt__"][0].value, "| starts =", starts)
r = g.invoke(Command(resume="A"), cfg);              print("call 2:", r["__interrupt__"][0].value, "| starts =", starts)
r = g.invoke(Command(resume="B"), cfg);              print("call 3:", r["out"], "| starts =", starts)
```

**Output:**

```text
call 1: first question? | starts = 1
call 2: second question? | starts = 2
call 3: A and B | starts = 3
```

A node with N questions starts N + 1 times. Put expensive work in its own earlier node.
</details>

### Stretch

Extend the gate of Program 2 so that a rejected call can be proposed again at most twice: the third proposal must stop the run with a named reason in the state, and the final message must say the action was refused three times. No solution is given.

### What you should have noticed

- `interrupt()` returns control to the caller and saves the thread; the answer comes in a later call with the same `thread_id`.
- The node starts again from its first line on resume: with one expensive call above the question, the human approved draft 1 and the state held draft 2.
- A gate in front of a tool keeps the effect out of the run until the answer: the outbox was empty while paused, and approve, edit and reject gave three different outboxes.
- The four rule breaks fail in four different ways: a `RuntimeError` on resume, a pause that never happened, an answer to the wrong question, and a `TypeError` for a payload.
- A second answer to a finished thread was ignored without an error, so a handler must check that the thread is waiting.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The approved action is not the action that happened.</b></summary>

**Situation.** A reviewer approved a draft or a set of arguments, and the thing that was sent differs from what they saw.

**Question.** What do you check?

**Answer.** Look for work above `interrupt()` in the same node: a model call, a lookup, anything that can return a different value on its second run. Count how often the node body starts for one pause and one resume (the counter of Program 1: it is 2). Test with a scripted model whose output changes with each call, as in Lab step 1: a pass is a final state that holds the text shown in the question; a fail is a later version. The fix is a separate node for the work and a gate that reads its output from the state.
</details>

<details>
<summary><b>Checkpoint 2: Some resumed runs end in the wrong place, or never pause.</b></summary>

**Situation.** An approval step is sometimes skipped, or an answer ends up in a different field than the one the reviewer filled in.

**Question.** What do you look for?

**Answer.** Search the node for a `try/except` that can catch `GraphInterrupt` (Program 3, case 2: the run did not pause and the handler's text was used) and for any condition around an `interrupt()` call that can change between the first run and the resume (case 3: the answer for the name went to the city). Write the test that Program 3 is: pause, change the environment, resume, compare. A pass is the same sequence of questions on every run.
</details>

<details>
<summary><b>Checkpoint 3: A user clicks Approve twice, or after the request has timed out.</b></summary>

**Situation.** The approval endpoint receives answers for threads that already finished, or for threads that never paused.

**Question.** What should the handler do?

**Answer.** Read the thread first: `get_state(config)` with a non-empty `next` and non-empty `interrupts` means it is waiting; otherwise answer the person "this request is already decided" and do not call `invoke`. Program 4 showed the second answer being ignored with no error, so the framework will not tell you. Then log the person and the decision in the state (Lab step 3). A pass is a handler that returns a clear message for a finished thread; a fail is one that reports success for an ignored answer.
</details>

---

## Key takeaways

- **What does `interrupt()` do?** It saves the thread through the checkpointer and returns the question to the caller; a later `invoke(Command(resume=answer), config)` on the same thread makes the call return the answer and the node continue.
- **What does it need?** A checkpointer, a `thread_id` and a payload the checkpointer can store; without a checkpointer the first call returned an interrupt and the resume raised `RuntimeError`.
- **What is the main rule?** The node restarts from its first line on resume, so work above `interrupt()` runs twice: in Lab step 1 the human approved draft 1 and the state ended with draft 2, and a node with N questions starts N + 1 times.
- **How does an approval gate work?** The model proposes a tool call, a gate node interrupts with the call, and the answer approves it, edits its arguments or rejects it with a reason; the outbox was empty while the run was paused.
- **Which mistakes break the pause?** A bare `try/except` that swallows `GraphInterrupt`, a changed order of `interrupt()` calls (the answer went to the wrong question), and a payload that cannot be stored (`TypeError`).
- **What if several branches ask at once?** The first call returns several questions with ids, and they can be answered together with a dictionary of id to value, or one at a time.
- **What is the second answer to a finished thread?** Ignored without an error in Program 4, so check `next` and `interrupts` before accepting an answer.
- **Are static breakpoints the same thing?** No: `interrupt_before` pauses without payload or answer and the docs call it a debugging tool, not the way to build human-in-the-loop.

## Glossary: terms in one line

- **interrupt()**: a call inside a node that pauses the graph, saves the thread and surfaces a payload to the caller.
- **resume**: the `Command(resume=value)` input of a later call whose value becomes the return value of `interrupt()`.
- **GraphInterrupt**: the exception that implements the pause; it is an `Exception` subclass, which is why a bare `except` catches it.
- **approval gate**: a node that pauses with a proposed action and routes on the human's answer: approve, edit or reject.
- **payload**: the value passed to `interrupt()`, which must be serializable and should hold what the person needs to decide.
- **pending interrupt**: a question that was raised and not yet answered, listed in `get_state(...).interrupts`.
- **static interrupt**: a breakpoint set with `interrupt_before` or `interrupt_after`, meant for debugging.
- **GraphOutput**: the result type with `version="v2"`, whose `.value` is the state and `.interrupts` the pending questions.
- **idempotent**: safe to run twice with the same effect as once; required of anything before an `interrupt()` in the same node.
- **audit trail**: the record of who answered what, which you must put in the state yourself.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-28.

- [Interrupts (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/interrupts) - `interrupt()` and `Command(resume=...)`, the requirements, the rerun of the node, multiple interrupts, the rules of interrupts, the approve/reject pattern, the `__interrupt__` key and `version="v2"`, and static interrupts.
- [Use time travel (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/use-time-travel) - replays and forks re-trigger interrupts.
- [Graph API overview (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/graph-api) - `Command` and its fields, including `resume`.
- [Checkpointers (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/checkpointers) - what the pause is stored in.
- Related lessons: [Checkpointing and Persistence](../15-checkpointing-and-persistence/README.md), [LangGraph: Edges and Conditional Routing](../13-langgraph-edges-and-conditional-routing/README.md) (`Command(goto=...)`) and [Human-in-the-Loop Patterns](../../10-ai-agents/13-human-in-the-loop-patterns/README.md) (the same ideas built from scratch).

---

## Next

Continue to **[17-langsmith-for-tracing-and-debugging](../17-langsmith-for-tracing-and-debugging/README.md)**: how to see what happened inside a run, with local callbacks and run trees, and what a hosted tracing service adds.
