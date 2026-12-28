# LangSmith for Tracing and Debugging

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory
>
> **Prerequisites:** [LangGraph: Cycles and Loops](../14-langgraph-cycles-and-loops/README.md) and [Human-in-the-Loop With LangGraph](../16-human-in-the-loop-with-langgraph/README.md).

> [!TIP]
> **The Golden Rule of Tracing:**
> **A trace is a tree of runs, and every run is an ordinary object you can read in your own process before anyone ships it anywhere.** LangChain and LangGraph report each model call, tool call and graph step to callbacks; a tracer keeps them as a tree with inputs, outputs, errors, times, tags and metadata. LangSmith is one destination for that tree. Learn the tree first, locally, with a collector and your own handlers; decide what may leave the process (redact, sample, tag) before you switch a hosted service on; and read a trace as a debugging tool, with the slowest node, the failed tool and the repeated call visible at a glance.

---

After this lesson you can collect the run tree of a chain and of a LangGraph run in your own process, read its names, types, times, errors and metadata, write a callback handler and a small tracer of your own, redact personal data before a run is written anywhere and test that the redaction really covers what you think, stream typed events with `astream_events`, and say precisely what LangSmith adds on top (from its documentation, not from a run). Every program was run on **Python 3.12.14, langchain-core 1.9.7, langgraph 1.3.6, langgraph-prebuilt 1.2.0, langchain 1.7.1, with the `langsmith` client library 0.18.3 installed (it is a dependency, and was never used to connect to anything), on 2026-12-28**. There is no hosted model and no key. **Nothing in this lesson was uploaded to LangSmith or anywhere else**: no tracing variable was set (Program 1 prints the environment and `tracing_is_enabled()` to prove it), and the LangSmith features in Section 6 are described from the documentation pages I opened, with the date, and **not run**.

## 1. The question this lesson answers

When a run goes wrong or goes slow, how do you see what happened inside it?

A chain of three steps is easy to debug with a print. A graph that loops between a model and tools, calls a failing tool, retries and ends after 17 steps is not: you need to know which step ran, in which order, with what input, how long it took and where it failed. LangChain's answer is the **callback system**: every runnable and every graph node reports "I started" and "I ended" (or "I failed") to the handlers you attach, and a tracer turns those reports into a **run tree**. This lesson reads that tree, builds on it, and then places the hosted product, LangSmith, in relation to it: what it stores, what you must decide before turning it on, and what it can do that a local tree cannot.

---

## 2. Visual Mental Models: The Tree, the Flow, the Gate

### The run tree of one agent loop

```mermaid
flowchart TD
    R["LangGraph: the root run"] --> A1["agent: step 1"]
    R --> T["tools: step 2"]
    R --> A2["agent: step 3"]
    A1 --> L1["llm: the model call"]
    T --> TL["tool: lookup"]
    A2 --> L2["llm: the final answer"]
```

Every box is a **run**: a name, a type (`chain`, `llm`, `tool`, `prompt`, `parser`), start and end times, inputs, outputs, an error if it failed, tags and metadata, and a link to its parent. The graph run is the root; each node run is a child of it (its metadata carries `langgraph_node` and `langgraph_step`); the model and tool calls inside a node are children of the node. Program 2 prints exactly this tree from a real run.

### Where the data goes

```mermaid
flowchart TD
    E["A runnable starts or ends"] --> C["callbacks attached to the run"]
    C --> H["your handler: counts, timings, logs"]
    C --> K["a collector or tracer: the run tree"]
    K --> S["local list or file, after redaction"]
    K -.-> X["hosted tracer: network, only if enabled"]
```

The solid lines are what this lesson runs. The dotted line is the hosted tracer, which sends the same tree over the network when tracing is switched on by the environment variables of Section 5. It is the one path that **leaves the process**, and the one this lesson never took.

### Redact before you write

```mermaid
flowchart TD
    A["finished run: inputs and outputs"] --> B["redaction function"]
    B --> C["JSON line in a file"]
    B --> D["test: known secrets must not appear"]
```

The same order applies to a hosted service: whatever is in the tree at the time it is sent is what leaves. Redaction is a step you own, and the test at the bottom is what shows that it works (Lab step 3 finds a phone number that the first redactor let through).

---

## 3. Worked Example: Reading One Trace

> [!NOTE]
> **A constructed scenario, not a real incident.** The topics, the 50 ms sleep inside the tool and the two "bad" requests out of ten are chosen to make behaviour visible. Times in the outputs are from this machine, one run each.

A support graph looks up a topic with a tool, in the agent-and-tools loop of Lesson 14. One request, `alpha`, takes about 55 to 65 ms on this machine. The run tree tells why without a single print statement: the root run has three children, `agent`, `tools` (about 55 ms) and a second `agent` (each a millisecond or less), and inside `tools` the `lookup` tool run accounts for almost all of that time (the tool sleeps for 50 ms). The model calls are a fraction of a millisecond because the model is scripted; the slow part is the tool. The second request, `bad`, never finishes: its tree shows the root run, the `tools` node run and the `lookup` tool run all carrying `ValueError: no such topic` in their `error` field, and the `agent` run before it as healthy. That is the whole value of a trace: **the first run in the tree that carries the error is where to look**, and the runs above it say how the program got there. A handler that counts events across ten requests (Lab step 2) turns the same events into a rate: 2 tool errors in 10 tool calls, 20 percent.

---

## 4. Runnable Python Example: Collectors, Handlers, Events, a Tracer of Your Own

The programs need `langchain-core`, `langgraph` and `langchain` (`uv pip install langchain langchain-core langgraph`); the `langsmith` client library arrives as a dependency and is only read for a version and a flag. They are plain code blocks, not Run-button blocks, except Program 6, which uses only the standard library.

### Program 1: the run tree of a chain, collected locally

```python
# Program 1: a run tree collected locally. Nothing leaves this process: no tracing variable is set (the program checks), and the
# collector is a plain callback that keeps the finished runs in a list. The model is a scripted GenericFakeChatModel.
import importlib.metadata as md, os, platform
import langsmith
from langsmith.utils import tracing_is_enabled
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.tracers.run_collector import RunCollectorCallbackHandler

print("python", platform.python_version(), "| langchain-core", md.version("langchain-core"), "| langsmith (client library)", langsmith.__version__)
print("tracing variables in the environment:", {k: "set" for k in os.environ if k.startswith(("LANGSMITH", "LANGCHAIN"))} or "none",
      "| tracing_is_enabled():", tracing_is_enabled())

model = GenericFakeChatModel(messages=iter(["Hello, Asha"]))
chain = ChatPromptTemplate.from_messages([("human", "Say hi to {name}")]) | model | StrOutputParser()

collector = RunCollectorCallbackHandler()
answer = chain.invoke({"name": "Asha"}, {"callbacks": [collector], "run_name": "greet", "tags": ["demo"], "metadata": {"user": "u1"}})
print("answer:", answer, "| root runs collected:", len(collector.traced_runs))

def show(run, depth=0):
    ms = (run.end_time - run.start_time).total_seconds() * 1000
    print(f"{'  ' * depth}{run.run_type:<7} {run.name:<22} {ms:6.2f} ms  tags={run.tags}")
    for child in run.child_runs:
        show(child, depth + 1)
show(collector.traced_runs[0])

root = collector.traced_runs[0]
print("\nwhat one run object holds:")
print("  inputs  :", root.inputs)
print("  outputs :", root.outputs)
print("  metadata:", root.metadata)
llm = root.child_runs[1]
print("  llm run inputs :", llm.inputs)
print("  llm run extra  :", {k: v for k, v in (llm.extra or {}).items() if k in ("invocation_params", "metadata")}.get("metadata"))
print("  ids            :", "trace_id == root id:", str(root.trace_id) == str(root.id), "| child.parent_run_id == root id:", str(llm.parent_run_id) == str(root.id))
```

**Output:**

```text
python 3.12.14 | langchain-core 1.9.7 | langsmith (client library) 0.18.3
tracing variables in the environment: none | tracing_is_enabled(): False
answer: Hello, Asha | root runs collected: 1
chain   greet                    4.91 ms  tags=['demo']
  prompt  ChatPromptTemplate       0.00 ms  tags=['seq:step:1', 'demo']
  llm     GenericFakeChatModel     0.00 ms  tags=['seq:step:2', 'demo']
  parser  StrOutputParser          0.00 ms  tags=['seq:step:3', 'demo']

what one run object holds:
  inputs  : {'name': 'Asha'}
  outputs : {'output': 'Hello, Asha'}
  metadata: {'user': 'u1'}
  llm run inputs : {'prompts': ['Human: Say hi to Asha']}
  llm run extra  : {'user': 'u1', 'ls_provider': 'genericfakechatmodel', 'ls_model_type': 'chat', 'ls_integration': 'langchain_chat_model', 'lc_versions': {'langchain-core': '1.9.7', 'langchain': '1.7.1'}}
  ids            : trace_id == root id: True | child.parent_run_id == root id: True
```

The first two lines are the guarantee: no `LANGSMITH*` or `LANGCHAIN*` variable existed in the process and `tracing_is_enabled()` returned `False`, so the callbacks below could not have sent anything. The **collector** (`RunCollectorCallbackHandler`, from `langchain_core.tracers.run_collector`) is passed in the config's `callbacks` and keeps each finished root run in `traced_runs`. The tree shows what the chain `prompt | model | parser` really is: a root `chain` run named by the `run_name` I gave (`greet`) with three children, a `prompt` run, an `llm` run and a `parser` run, tagged `seq:step:1` to `seq:step:3` by the sequence plus my own tag `demo`, which every child inherited. The inputs and outputs are plain dictionaries; the `llm` run's input is the rendered prompt as text (`Human: Say hi to Asha`); the metadata of the model run adds `ls_provider` and `ls_model_type` (keys the framework fills for the hosted product's model view) and the versions of `langchain-core` and `langchain` that produced it. The last line checks the links: the `trace_id` of the root equals its own id, and every child's `parent_run_id` is the root's id.

### Program 2: the run tree of a LangGraph run, with a failing tool

```python
# Program 2: the run tree of a LangGraph run, with a tool that works and then a tool that fails. The graph is the agent-and-tools
# loop (ToolNode, tools_condition); the model is a scripted stand-in that proposes one tool call and then answers.
import time
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.tools import tool
from langchain_core.tracers.run_collector import RunCollectorCallbackHandler
from langgraph.graph import StateGraph, START, MessagesState
from langgraph.prebuilt import ToolNode, tools_condition

@tool
def lookup(topic: str) -> str:
    """Look a topic up in a tiny local table."""
    time.sleep(0.05)                                                # a slow tool, so the tree shows where the time went
    if topic == "bad":
        raise ValueError("no such topic")
    return f"{topic}: 3 items"

def build(topic):
    script = [AIMessage(content="", tool_calls=[{"name": "lookup", "args": {"topic": topic}, "id": "c1"}]), AIMessage(content=f"{topic} has 3 items")]
    model = GenericFakeChatModel(messages=iter(script))
    b = StateGraph(MessagesState)
    b.add_node("agent", lambda s: {"messages": [model.invoke(s["messages"])]})
    b.add_node("tools", ToolNode([lookup]))
    b.add_edge(START, "agent"); b.add_conditional_edges("agent", tools_condition); b.add_edge("tools", "agent")
    return b.compile()

def show(run, depth=0):
    ms = (run.end_time - run.start_time).total_seconds() * 1000
    meta = run.metadata or {}
    err = f"  ERROR: {run.error.splitlines()[-1]}" if run.error else ""
    print(f"{'  ' * depth}{run.run_type:<6} {run.name:<20} {ms:7.1f} ms  node={meta.get('langgraph_node')} step={meta.get('langgraph_step')}{err}")
    for child in run.child_runs:
        show(child, depth + 1)

for topic in ("alpha", "bad"):
    collector = RunCollectorCallbackHandler()
    print(f"--- topic {topic!r}")
    try:
        build(topic).invoke({"messages": [HumanMessage(f"What is {topic}?")]}, {"callbacks": [collector], "run_name": "support-run"})
    except ValueError as e:
        print("the call raised:", e)
    show(collector.traced_runs[0])
```

**Output:**

```text
--- topic 'alpha'
chain  support-run             56.1 ms  node=None step=None
  chain  agent                    0.0 ms  node=agent step=1
    llm    GenericFakeChatModel     0.0 ms  node=agent step=1
    chain  tools_condition          0.0 ms  node=agent step=1
  chain  tools                   55.0 ms  node=tools step=2
    tool   lookup                  55.0 ms  node=tools step=2
  chain  agent                    0.0 ms  node=agent step=3
    llm    GenericFakeChatModel     0.0 ms  node=agent step=3
    chain  tools_condition          0.0 ms  node=agent step=3
--- topic 'bad'
the call raised: no such topic
chain  support-run             61.9 ms  node=None step=None  ERROR: During task with name 'tools' and id '652231d4-e87b-8c7b-29cf-78589d75e77d'
  chain  agent                    1.0 ms  node=agent step=1
    llm    GenericFakeChatModel     1.0 ms  node=agent step=1
    chain  tools_condition          0.0 ms  node=agent step=1
  chain  tools                   56.5 ms  node=tools step=2  ERROR: ValueError: no such topic
    tool   lookup                  53.9 ms  node=tools step=2  ERROR: ValueError: no such topic
```

The graph is the agent-and-tools loop of the previous lessons, with a scripted model and a real `@tool`. For `alpha` the tree has the nine runs the shape predicts: the root, three runs for the first `agent` node (the node, its model call and the `tools_condition` router), two for `tools` (the node and the `lookup` tool run), and three for the second `agent`. The metadata of each node run names its node and its super-step (`step=1`, `2`, `3`: the same counter that the recursion limit of Lesson 14 counts). The `tools` node took nearly the whole run (about 55 ms in the output above), and almost all of that was inside `lookup`, whose tool body sleeps for 50 ms. For `bad`, the tool raised `ValueError`, and **the default of `ToolNode` in langgraph-prebuilt 1.2.0 is to let it propagate**: the `handle_tool_errors` default (`_default_handle_tool_errors`) turns only a tool-invocation error (a call whose arguments do not fit the schema) into a message for the model, and re-raises anything else (I read its source). So the call raised, and the tree shows the error on the `lookup` run, on the `tools` node run and on the root run (whose text says which task failed), while the earlier `agent` run is clean. If you want the model to see a tool's failure and try again, pass `handle_tool_errors` explicitly.

### Program 3: a callback handler of your own

```python
# Program 3: your own callback handler. It counts events and records the order; nothing is stored or sent anywhere.
# Same graph as Program 2 (save it as p2_graph_tree.py; its printed output is hidden here).
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p2_graph_tree as p
from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.messages import HumanMessage

class Recorder(BaseCallbackHandler):
    def __init__(self):
        self.events = []
    def on_chat_model_start(self, serialized, messages, **kwargs): self.events.append("model call")
    def on_tool_start(self, serialized, input_str, **kwargs):      self.events.append(f"tool {serialized.get('name')} {input_str}")
    def on_tool_end(self, output, **kwargs):                       self.events.append("tool ok")
    def on_tool_error(self, error, **kwargs):                      self.events.append(f"tool FAILED {type(error).__name__}: {error}")

for topic in ("alpha", "bad"):
    rec = Recorder()
    try:
        out = p.build(topic).invoke({"messages": [HumanMessage("q")]}, {"callbacks": [rec]})
        status = f"finished with {len(out['messages'])} messages"
    except ValueError as e:
        status = f"raised {type(e).__name__}"
    print(f"{topic:<6} -> {status}")
    for e in rec.events:
        print("         ", e)
```

**Output:**

```text
alpha  -> finished with 4 messages
          model call
          tool lookup {'topic': 'alpha'}
          tool ok
          model call
bad    -> raised ValueError
          model call
          tool lookup {'topic': 'bad'}
          tool FAILED ValueError: no such topic
```

A handler is a class with `on_...` methods; it needs no tracer and keeps no tree. This one records four events. For `alpha`: a model call, the tool call with its arguments, the tool's success and the second model call. For `bad`: the tool starts and `on_tool_error` fires with the exception, after which the run raised and the second model call never happened. The order is the order of the program, which makes a handler the right tool for counters (model calls per request, tool errors per tool) and for a log line per event, and the wrong tool for anything that needs the parent-child structure, which a tracer provides.

### Program 4: typed events with `astream_events`

```python
# Program 4: astream_events (version "v2"): a stream of typed events, here for a chain whose scripted model streams its words.
import asyncio
from collections import Counter
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate

model = GenericFakeChatModel(messages=iter(["The refund is paid within seven days"]))
chain = ChatPromptTemplate.from_messages([("human", "{q}")]) | model | StrOutputParser()

async def main():
    kinds, tokens, order = Counter(), [], []
    async for event in chain.astream_events({"q": "When is a refund paid?"}, version="v2"):
        kinds[event["event"]] += 1
        if event["event"] == "on_chat_model_stream":
            tokens.append(event["data"]["chunk"].content)
        if event["event"] in ("on_chain_start", "on_chain_end", "on_chat_model_start", "on_chat_model_end", "on_prompt_start", "on_parser_start"):
            order.append(f"{event['event']}:{event['name']}")
    print("event counts:", dict(kinds))
    print("streamed chunks of the model:", tokens)
    print("start/end events in order:", order)
asyncio.run(main())
```

**Output:**

```text
event counts: {'on_chain_start': 1, 'on_prompt_start': 1, 'on_prompt_end': 1, 'on_chat_model_start': 1, 'on_chat_model_stream': 13, 'on_parser_start': 1, 'on_parser_stream': 13, 'on_chain_stream': 13, 'on_chat_model_end': 1, 'on_parser_end': 1, 'on_chain_end': 1}
streamed chunks of the model: ['The', ' ', 'refund', ' ', 'is', ' ', 'paid', ' ', 'within', ' ', 'seven', ' ', 'days']
start/end events in order: ['on_chain_start:RunnableSequence', 'on_prompt_start:ChatPromptTemplate', 'on_chat_model_start:GenericFakeChatModel', 'on_parser_start:StrOutputParser', 'on_chat_model_end:GenericFakeChatModel', 'on_chain_end:RunnableSequence']
```

`astream_events(..., version="v2")` is an async iterator of event dictionaries with a name, an event type and (for streams) the data. The scripted model streams its reply as 13 chunks, words and spaces; the event counts show 13 `on_chat_model_stream`, 13 `on_parser_stream` and 13 `on_chain_stream` events, one start and one end for the chain, the prompt, the model and the parser. This is the interface for a user interface that shows tokens as they arrive and the name of the step that is running. One quirk I hit and worked around: with a graph whose scripted model replies with a tool call and **no text**, `astream_events` made the fake model stream, and the fake model found no chunks (`ValueError: No generations found in stream`); setting `disable_streaming=True` on the fake model fixed it. That is a limitation of the scripted stand-in, not of a real model.

### Program 5: a tracer of your own that writes redacted JSON lines

```python
# Program 5: a tracer of your own: every finished run is written as one JSON line to a local file, after a redaction step.
# It is the local counterpart of what a hosted tracing service receives, with nothing leaving the process. The file is read back and analysed.
import io, contextlib, json, os, re, tempfile
from langchain_core.tracers.base import BaseTracer
from langchain_core.messages import HumanMessage
with contextlib.redirect_stdout(io.StringIO()):
    import p2_graph_tree as p                                       # Program 2 saved as p2_graph_tree.py

EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
def redact(value):                                                  # walk any JSON-like value, replace e-mail addresses
    if isinstance(value, str):  return EMAIL.sub("<email>", value)
    if isinstance(value, dict): return {k: redact(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)): return [redact(v) for v in value]
    return value

class JsonlTracer(BaseTracer):
    def __init__(self, path):
        super().__init__()
        self.path = path
    def _persist_run(self, run):                                    # the hook BaseTracer calls once for each finished ROOT run
        with open(self.path, "a", encoding="utf-8") as f:
            self._write(run, f)
    def _write(self, run, f):                                       # one JSON line per run, children after their parent
        row = {"name": run.name, "type": run.run_type, "ms": round((run.end_time - run.start_time).total_seconds() * 1000, 1),
               "parent": str(run.parent_run_id) if run.parent_run_id else None, "error": run.error,
               "node": (run.metadata or {}).get("langgraph_node"), "inputs": redact(str(run.inputs)[:200]), "outputs": redact(str(run.outputs)[:200])}
        f.write(json.dumps(row) + "\n")
        for child in run.child_runs:
            self._write(child, f)

path = os.path.join(tempfile.mkdtemp(), "runs.jsonl")
tracer = JsonlTracer(path)
for topic in ("alpha", "a refund for asha@example.com"):
    p.build(topic).invoke({"messages": [HumanMessage(f"What is {topic}?")]}, {"callbacks": [tracer]})

rows = [json.loads(line) for line in open(path, encoding="utf-8")]
print(f"{len(rows)} runs written to {os.path.basename(path)}; the plain e-mail address appears in the file: {'asha@example.com' in open(path, encoding='utf-8').read()}")
print("\nslowest runs:")
for r in sorted(rows, key=lambda r: -r["ms"])[:4]:
    print(f"  {r['ms']:7.1f} ms  {r['type']:<6} {r['name']:<14} node={r['node']}")
print("\nan input after redaction:", next(r["inputs"] for r in rows if "<email>" in r["inputs"])[:110])
print("runs by type:", {t: sum(r['type'] == t for r in rows) for t in sorted({r['type'] for r in rows})})
os.remove(path)
```

**Output:**

```text
18 runs written to runs.jsonl; the plain e-mail address appears in the file: False

slowest runs:
     54.7 ms  chain  LangGraph      node=None
     54.1 ms  chain  LangGraph      node=None
     54.1 ms  chain  tools          node=tools
     54.1 ms  tool   lookup         node=tools

an input after redaction: {'messages': [HumanMessage(content='What is a refund for <email>?', additional_kwargs={}, response_metadata={}
runs by type: {'chain': 12, 'llm': 4, 'tool': 2}
```

`BaseTracer` is the base class of every tracer; its one required method, `_persist_run`, is called with each finished root run, and the program walks the tree under it and writes one JSON line per run, after passing the inputs and outputs through a `redact` function that replaces e-mail addresses. Two requests ran, one of them mentioning `asha@example.com`. The file holds 18 runs (two trees of nine), the address does not appear in it, and the redacted input reads `What is a refund for <email>?`. The analysis half is plain Python over the file: the slowest runs are the two root runs, the `tools` node and the tool, and the runs by type are 12 `chain`, 4 `llm` and 2 `tool`. This is a local copy of what a hosted tracer would receive, with the redaction in your hands.

### Program 6: sampling, simulated

```python
# Program 6 (standard library only): sampling. A SIMULATION with a fixed seed and made-up traffic: 20,000 traces, 2 percent of
# which are errors. Keep a random fraction of all traces, or keep a fraction of the good ones and every error?
import random
random.seed(7)
N, ERROR_RATE = 20_000, 0.02
traces = [{"id": i, "error": random.random() < ERROR_RATE} for i in range(N)]
errors = sum(t["error"] for t in traces)
print(f"{N:,} traces, {errors} of them errors ({errors / N:.1%})")
print(f"{'policy':<34} {'kept':>7} {'errors kept':>12} {'share of traces stored':>23}")
for rate in (1.0, 0.1, 0.01):
    kept = [t for t in traces if random.random() < rate]
    e = sum(t["error"] for t in kept)
    print(f"{'random ' + format(rate, '.0%') + ' of everything':<34} {len(kept):>7} {e:>7}/{errors:<4} {len(kept) / N:>22.1%}")
for rate in (0.1, 0.01):
    kept = [t for t in traces if t["error"] or random.random() < rate]
    e = sum(t["error"] for t in kept)
    print(f"{'every error + ' + format(rate, '.0%') + ' of the rest':<34} {len(kept):>7} {e:>7}/{errors:<4} {len(kept) / N:>22.1%}")
```

**Output:**

```text
20,000 traces, 413 of them errors (2.1%)
policy                                kept  errors kept  share of traces stored
random 100% of everything            20000     413/413                  100.0%
random 10% of everything              1961      45/413                    9.8%
random 1% of everything                196       3/413                    1.0%
every error + 10% of the rest         2408     413/413                   12.0%
every error + 1% of the rest           615     413/413                    3.1%
```

A **simulation** with a fixed seed and made-up traffic: 20,000 traces, about 2 percent of them errors. Keeping a random 10 percent of everything stores 1,961 traces but only 45 of the 413 errors; keeping 1 percent stores 196 traces and 3 errors. Keeping **every error plus 10 percent of the rest** stores 2,408 traces (12 percent) and all 413 errors; with 1 percent of the rest it stores 3.1 percent of the traffic and still every error. A uniform sample loses most of the failures you care about, and a rule that keeps every failure costs little more. The hosted service documents a uniform rate (Section 6); keeping every error is a rule you would build yourself, and this simulation is the argument for it, not a measurement of any service.

---

## 5. Practical CLI Workflows: Reading Traces From the Shell

These ran in the same environment on 2026-12-28.

**Which libraries are present.** `langsmith` is installed as a dependency of `langchain-core`, whether or not you use the service:

```text
langchain                   1.7.1
langchain-core              1.9.7
langgraph                   1.3.6
langgraph-prebuilt          1.2.0
langsmith                   0.18.3
```

**The built-in console tracer.** `ConsoleCallbackHandler` prints every start and end with the path of run names; its raw output carries colour codes and full payloads, so this program strips the colours and keeps one line per event:

```python
# the built-in console tracer, compacted: ConsoleCallbackHandler prints every start and end with a path of run names.
# Its output has colour codes and full payloads; this keeps one line per event and removes the colours.
import contextlib, io, re
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.tracers.stdout import ConsoleCallbackHandler

chain = ChatPromptTemplate.from_messages([("human", "Say hi to {name}")]) | GenericFakeChatModel(messages=iter(["Hello, Cy"])) | StrOutputParser()
buffer = io.StringIO()
with contextlib.redirect_stdout(buffer):
    chain.invoke({"name": "Cy"}, {"callbacks": [ConsoleCallbackHandler()]})
text = re.sub(r"\x1b\[[0-9;]*m", "", buffer.getvalue())
for line in text.splitlines():
    if line.startswith("[") and "] " in line:
        print(line.split(" Entering")[0].split(" Exiting")[0][:100])
```

**Output:**

```text
[chain/start] [chain:RunnableSequence]
[chain/start] [chain:RunnableSequence > prompt:ChatPromptTemplate]
[chain/end] [chain:RunnableSequence > prompt:ChatPromptTemplate] [0ms]
[llm/start] [chain:RunnableSequence > llm:GenericFakeChatModel]
[llm/end] [chain:RunnableSequence > llm:GenericFakeChatModel] [0ms]
[chain/start] [chain:RunnableSequence > parser:StrOutputParser]
[chain/end] [chain:RunnableSequence > parser:StrOutputParser] [0ms]
[chain/end] [chain:RunnableSequence] [0ms]
```

Read the path in square brackets: `chain:RunnableSequence > llm:GenericFakeChatModel` is the run tree written as a path. A start line with no matching end line is a run that never finished, which is the first thing to look for in a hang.

**The tree as data.** Every run has an id, a `parent_run_id` and a `dotted_order`, a string that sorts the runs into tree order, which is how hosted stores rebuild a tree from a flat list of runs:

```python
# the same run tree as data: every run has an id, a parent id and a dotted_order that sorts runs into their tree order
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.tracers.run_collector import RunCollectorCallbackHandler

chain = ChatPromptTemplate.from_messages([("human", "Say hi to {name}")]) | GenericFakeChatModel(messages=iter(["Hello, Cy"])) | StrOutputParser()
c = RunCollectorCallbackHandler()
chain.invoke({"name": "Cy"}, {"callbacks": [c]})
root = c.traced_runs[0]
flat = [root] + root.child_runs
by_id = {r.id: r.name for r in flat}
print(f"{'name':<22} {'run_type':<8} {'parent':<18} depth in dotted_order")
for r in flat:
    print(f"{r.name:<22} {r.run_type:<8} {by_id.get(r.parent_run_id, '-'):<18} {len(r.dotted_order.split('.'))}")
print("sorting by dotted_order gives the tree order:", [r.name for r in sorted(flat, key=lambda r: r.dotted_order)] == [r.name for r in flat])
```

**Output:**

```text
name                   run_type parent             depth in dotted_order
RunnableSequence       chain    -                  1
ChatPromptTemplate     prompt   RunnableSequence   2
GenericFakeChatModel   llm      RunnableSequence   2
StrOutputParser        parser   RunnableSequence   2
sorting by dotted_order gives the tree order: True
```

**How the hosted tracer is switched on (text only, not run).** The LangSmith page *Trace with LangChain* (opened 2026-12-28) gives the environment variables below. They are shown as text for you to know what to look for in a deployment's configuration; **I did not export them here, and no program in this lesson sets them**:

```bash
# from the LangSmith docs, trace-with-langchain (not run in this lesson)
export LANGSMITH_TRACING=true
export LANGSMITH_API_KEY=<your-api-key>          # a secret: keep it in a secret store, never in code or a lesson
export LANGSMITH_ENDPOINT="https://eu.api.smith.langchain.com"   # only for non-US regions
```

The same page says that LangSmith sends traces in a background thread, so a short-lived process may exit before they are posted, and gives `LANGCHAIN_CALLBACKS_BACKGROUND="false"` or `wait_for_all_tracers()` as the remedies. It also says the page does not document a `LANGSMITH_PROJECT` variable (it describes an agent and an environment instead), so check the current page for how traces are grouped before you rely on a project name from an older tutorial.

---

## 6. Going Deeper: What LangSmith Adds, From Its Documentation

Everything in this section comes from pages I opened on 2026-12-28 and **was not run**: no account, no key, no upload.

**Concepts.** The observability concepts page defines a **run** as "a single unit of work executed by an agent" (comparable to an OpenTelemetry span), a **trace** as the runs of one operation linked by a trace id (capped at 25,000 runs per trace), a **thread** as a sequence of traces that form one multi-turn session grouped by a `thread_id` metadata key, **feedback** as a score attached to a run, and **tags** and **metadata** as the fields used to filter and group. Programs 1 and 5 produced the same objects locally: runs with ids, parents, tags and metadata.

**What the hosted UI offers.** The page lists trace inspection (the run tree with inputs and outputs per step), thread and trajectory views, filtering by tags, metadata or user, and a monitoring view of users. What it adds over Program 5 is storage, search across many traces, a shared view for a team, and the thread grouping across requests. What it does not change is the content of a trace: it is the tree you printed.

**Selective tracing.** The page documents `langsmith.tracing_context(enabled=True/False)` as a way to trace or not trace a block of code regardless of the environment variable, and tags and metadata on the config, inherited by children (Lab step 4 runs the local equivalent: every child carried the tenant tag). Run names come from `run_name` in the config, as in Programs 1 and 2.

**Masking.** The masking page documents `LANGSMITH_HIDE_INPUTS=true` and `LANGSMITH_HIDE_OUTPUTS=true`, a `Client` with `hide_inputs`/`hide_outputs` functions, an anonymizer built with `create_anonymizer` from regex patterns (which takes precedence over the hide functions), and per-function `process_inputs` and `process_outputs` for `@traceable`. It says that metadata is still sent when inputs and outputs are hidden, and that none of its recipes is exhaustive: test them. Program 5 and Lab step 3 are the same discipline on a local file: a redactor is a hypothesis about what the data contains, and a test with known secrets is what checks it.

**Sampling.** The sampling page documents `LANGSMITH_TRACING_SAMPLING_RATE` as a float from 0 to 1 (all traces are logged by default), a per-client `tracing_sampling_rate`, and conditional tracing (deterministic, by data sensitivity or tenant) as the alternative to probabilistic sampling. It describes sampling as random, which is the policy that lost most errors in Program 6.

**Evaluation.** The evaluation concepts page defines a **dataset** as a collection of **examples**, an **experiment** as the results of one application version on a dataset, and **evaluators** of three kinds: code (deterministic rules), LLM-as-judge and human. It describes **offline** evaluation (before deployment, on datasets with reference outputs, for regression testing) and **online** evaluation (on live traces, without references), and says that production traces, such as runs with negative feedback, high latency or errors, can be turned into dataset examples. The tracks on evaluation harnesses in this course cover how to build such tests without a hosted service.

**Cost.** I did not open a pricing page and I state no price. The earlier version of this lesson quoted a per-trace price and a monthly bill; neither could be verified and both are removed. Trace volume is a real cost driver (every run is stored, and Program 2's loop of one tool call is already nine runs), which is what sampling and masking are for; the price is the vendor's to state.

**What I did not verify.** Everything on the hosted service; `@traceable` and `RunTree` from the `langsmith` library (I did not call them); OpenTelemetry export; and how a LangSmith trace differs in detail from the local tree (it is built from the same runs, which is the documented design, but I did not compare).

---

## 7. Hands-On Lab: Time, Counts, a Leak, Tags

**Goal:** answer four questions about a run from its tree and handlers, and break a redactor on purpose. Save Programs 2 and 5 as `p2_graph_tree.py` and `p5_jsonl.py` in one folder; the scripts import them.

### Step 1: where did the time go?

```python
# Lab step 1: where did the time go? Program 2 saved as p2_graph_tree.py. Time per node, from the collected run tree.
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p2_graph_tree as p
from langchain_core.messages import HumanMessage
from langchain_core.tracers.run_collector import RunCollectorCallbackHandler

c = RunCollectorCallbackHandler()
p.build("alpha").invoke({"messages": [HumanMessage("What is alpha?")]}, {"callbacks": [c]})
root = c.traced_runs[0]
total = (root.end_time - root.start_time).total_seconds() * 1000
per_node = {}
for run in root.child_runs:                                         # the node runs are the direct children of the graph run
    node = run.metadata.get("langgraph_node")
    per_node[node] = per_node.get(node, 0) + (run.end_time - run.start_time).total_seconds() * 1000
print(f"whole run: {total:.1f} ms")
for node, ms in sorted(per_node.items(), key=lambda kv: -kv[1]):
    print(f"  node {node:<6} {ms:6.1f} ms  {ms / total:5.1%} of the run")
tool_runs = [r for r in root.child_runs[1].child_runs if r.run_type == "tool"]
print(f"inside the tools node: the tool run {tool_runs[0].name!r} took {(tool_runs[0].end_time - tool_runs[0].start_time).total_seconds() * 1000:.1f} ms")
```

**Output:**

```text
whole run: 59.3 ms
  node tools    53.1 ms  89.6% of the run
  node agent     0.0 ms   0.0% of the run
inside the tools node: the tool run 'lookup' took 53.1 ms
```

The `tools` node took about 90 percent of the run in the output above, and the `lookup` tool run inside it nearly all of that; the two `agent` runs together took a millisecond or two at most. The optimisation target is the tool, not the model call (here a scripted stand-in with no latency; with a real model the proportions would differ, and the tree would show it).

### Step 2: counts across many runs

```python
# Lab step 2: a handler that keeps counts across many runs. Program 2 saved as p2_graph_tree.py. Ten scripted topics, two of them "bad".
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p2_graph_tree as p
from collections import Counter
from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.messages import HumanMessage

class Counts(BaseCallbackHandler):
    def __init__(self): self.c = Counter()
    def on_chat_model_start(self, serialized, messages, **kw): self.c["model calls"] += 1
    def on_tool_start(self, serialized, input_str, **kw):      self.c["tool calls"] += 1
    def on_tool_error(self, error, **kw):                      self.c["tool errors"] += 1

counts = Counts()
topics = ["alpha", "beta", "bad", "gamma", "delta", "bad", "eps", "zeta", "eta", "theta"]
finished = 0
for t in topics:
    try:
        p.build(t).invoke({"messages": [HumanMessage("q")]}, {"callbacks": [counts]})
        finished += 1
    except ValueError:
        pass
print(dict(counts.c), "| runs finished:", finished, "of", len(topics))
print(f"tool error rate: {counts.c['tool errors'] / counts.c['tool calls']:.0%}")
```

**Output:**

```text
{'model calls': 18, 'tool calls': 10, 'tool errors': 2} | runs finished: 8 of 10
tool error rate: 20%
```

A handler kept across ten requests counted 18 model calls (the 8 requests that finished made two each, the 2 that failed one each), 10 tool calls and 2 tool errors: a tool error rate of 20 percent, and 8 runs finished out of 10. A per-tool error rate is the number to alert on; a trace shows one failure, a counter shows how often.

### Step 3: break the redactor

```python
# Lab step 3: does the redaction cover what you think it covers? Program 5 saved as p5_jsonl.py (its output is hidden here).
import io, contextlib, re
with contextlib.redirect_stdout(io.StringIO()):
    import p5_jsonl as p
PHONE = "+49 170 1234567"
def leaks(redactor):
    p.redact = redactor
    path = p.os.path.join(p.tempfile.mkdtemp(), "r.jsonl")
    t = p.JsonlTracer(path)
    p.p.build(f"call {PHONE}").invoke({"messages": [p.HumanMessage(f"call {PHONE}")]}, {"callbacks": [t]})
    text = open(path, encoding="utf-8").read(); p.os.remove(path)
    return PHONE in text
print("phone number in the file with the e-mail-only redactor:", leaks(p.redact))
EMAIL_OR_PHONE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|\+\d[\d ]{8,}\d")
def wider(value):
    if isinstance(value, str):  return EMAIL_OR_PHONE.sub("<redacted>", value)
    if isinstance(value, dict): return {k: wider(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)): return [wider(v) for v in value]
    return value
print("phone number in the file with the wider redactor     :", leaks(wider))
```

**Output:**

```text
phone number in the file with the e-mail-only redactor: True
phone number in the file with the wider redactor     : False
```

The redactor of Program 5 replaced e-mail addresses and nothing else, so a phone number in the request went into the file in the clear (`True`). A wider pattern (an e-mail address or a `+` followed by digits and spaces) removed it (`False`). The lesson is the test, not the pattern: write down the kinds of secret your data can contain, put an example of each into a run, and assert that none appears in what is written. A regex list is never complete (the LangSmith masking page says the same of its own recipes).

### Step 4: tags and metadata

```python
# Lab step 4: tags and metadata on the config are inherited by every child run. Count runs and time per tenant tag.
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p2_graph_tree as p
from langchain_core.messages import HumanMessage
from langchain_core.tracers.run_collector import RunCollectorCallbackHandler

c = RunCollectorCallbackHandler()
for tenant, topic in [("a", "alpha"), ("b", "beta"), ("a", "gamma")]:
    p.build(topic).invoke({"messages": [HumanMessage("q")]}, {"callbacks": [c], "tags": [f"tenant:{tenant}"], "metadata": {"tenant": tenant}})
print(f"{'tenant':<7} {'runs':>5} {'root ms':>8}  every child carries the tag")
for tenant in ("a", "b"):
    roots = [r for r in c.traced_runs if f"tenant:{tenant}" in r.tags]
    def walk(r):
        yield r
        for x in r.child_runs:
            yield from walk(x)
    every = all(f"tenant:{tenant}" in x.tags and x.metadata.get("tenant") == tenant for r in roots for x in walk(r))
    print(f"{tenant:<7} {len(roots):>5} {sum((r.end_time - r.start_time).total_seconds() * 1000 for r in roots):>8.0f}  {every}")
```

**Output:**

```text
tenant   runs  root ms  every child carries the tag
a           2      114  True
b           1       54  True
```

Tags and metadata on the config were inherited by every child run, so a filter on `tenant:a` finds the two runs of tenant a, with the time they took, and every run below the roots carries the tag. Put the tenant, the user and the application version in the metadata of each request: it is free and it is the field you will filter on.

### Change one thing and predict

For the agent-and-tools loop, the tree has 9 runs when the model makes one tool call. **How many runs does the tree have when the model makes three tool calls?** Count: the root, three runs per `agent` node run, two per `tools` node run.

<details>
<summary>Answer</summary>

19. The formula is $1 + 3(k+1) + 2k = 5k + 4$ for $k$ tool calls: the root, $k+1$ runs of `agent` with three runs each (the node, the model call and the router), and $k$ runs of `tools` with two each (the node and the tool).

```python
# Change-one-thing: a loop with k tool calls. Predicted number of runs in the tree: 1 + 3*(k+1) + 2*k = 5k + 4. Check k = 3 (19 runs).
import time
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.tools import tool
from langchain_core.tracers.run_collector import RunCollectorCallbackHandler
from langgraph.graph import StateGraph, START, MessagesState
from langgraph.prebuilt import ToolNode, tools_condition

@tool
def step(i: int) -> str:
    """Return a string."""
    return f"done {i}"
def count(run): return 1 + sum(count(c) for c in run.child_runs)
for k in (0, 1, 3):
    script = [AIMessage(content="", tool_calls=[{"name": "step", "args": {"i": i}, "id": f"c{i}"}]) for i in range(k)] + [AIMessage(content="finished")]
    model = GenericFakeChatModel(messages=iter(script))
    b = StateGraph(MessagesState)
    b.add_node("agent", lambda s: {"messages": [model.invoke(s["messages"])]}); b.add_node("tools", ToolNode([step]))
    b.add_edge(START, "agent"); b.add_conditional_edges("agent", tools_condition); b.add_edge("tools", "agent")
    c = RunCollectorCallbackHandler()
    b.compile().invoke({"messages": [HumanMessage("go")]}, {"callbacks": [c], "recursion_limit": 40})
    print(f"k = {k}: runs in the tree = {count(c.traced_runs[0])}  (5k + 4 = {5 * k + 4})")
```

**Output:**

```text
k = 0: runs in the tree = 4  (5k + 4 = 4)
k = 1: runs in the tree = 9  (5k + 4 = 9)
k = 3: runs in the tree = 19  (5k + 4 = 19)
```

Trace size grows linearly with the number of steps, five runs per tool call: that is the number to multiply by your traffic when you ask what tracing everything would store.
</details>

### Stretch

Extend the tracer of Program 5 so that it writes a line only for runs that carry an error and for 10 percent of the others (choose the 10 percent by a hash of the trace id, so that all runs of one trace are kept or dropped together). Show on 200 scripted runs that every error is kept and that no trace is half written. No solution is given.

### What you should have noticed

- A trace is a tree of ordinary objects you can read in your process: names, types, times, errors, tags, metadata and parent links, collected with no network and no key.
- The first run in the tree that carries the error is where to look, and in this version a tool that raises ends the run unless you set `handle_tool_errors`.
- A handler gives counts across requests; a tracer gives the tree of one request; a log of both is what you need to answer "how often" and "why this time".
- A redactor covers only the patterns you wrote, so it needs a test with known secrets: the first one let a phone number through.
- Five runs per tool call, plus four: the size of a trace is predictable, and sampling by rule (keep every error) loses less than sampling at random.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A request is slow and nobody knows which step.</b></summary>

**Situation.** The p95 latency of an agent doubled after a change.

**Question.** What do you check first?

**Answer.** Collect the run tree for a slow request and a normal one (Program 2) and compare the time per node and per run type (Lab step 1): the difference is in one node or one tool, or in the *number* of runs (a loop that now takes 7 tool calls has 5 x 7 + 4 = 39 runs instead of 9). A pass is a diff that names a node or a count; a fail is a total time with no breakdown. If you cannot attach a collector in production, log the same fields from a handler (Program 3).
</details>

<details>
<summary><b>Checkpoint 2: Before turning on a hosted tracing service.</b></summary>

**Situation.** A team wants to switch tracing on for a service that handles customer messages.

**Question.** What do you decide and test first?

**Answer.** What leaves the process: the tree contains the inputs and outputs of every run, including the full prompt text, retrieved documents and tool arguments, and the docs say metadata is sent even when inputs and outputs are hidden. Decide the masking (hide inputs and outputs, or an anonymizer) and the sampling, then test the masking with known secrets in a *local* run first, as in Lab step 3, and read the vendor's documentation for retention and region. A pass is a test file that proves the secrets do not appear in what would be sent; a fail is "we will check the dashboard afterwards". I did not run the hosted service, so any other claim about it comes from the vendor's pages.
</details>

<details>
<summary><b>Checkpoint 3: A trace says the run failed but the error is far from the cause.</b></summary>

**Situation.** The root run carries an error text that says only which task failed.

**Question.** How do you find the cause?

**Answer.** Walk down the tree to the deepest run that carries an error: in Program 2 it is the `lookup` tool run with `ValueError: no such topic`; the root and the `tools` node carry the same failure upward. Then read that run's inputs (the arguments the model proposed) and the run before it (what the model was shown). A pass is a cause that names a run and an input; a fail is a cause that names only the graph. If the tool's error should have been shown to the model, set `handle_tool_errors` so the run does not stop.
</details>

---

## Key takeaways

- **What is a trace?** A tree of runs, each with a name, type, times, inputs, outputs, error, tags, metadata and a parent link, reported by callbacks as each runnable and graph node starts and ends.
- **How do you collect one without LangSmith?** Pass a `RunCollectorCallbackHandler` (or your own `BaseTracer`) in the config's `callbacks`; Program 1 printed the tree with no tracing variable set and `tracing_is_enabled()` false.
- **What does a LangGraph run tree look like?** The graph run at the root, a child per node run with `langgraph_node` and `langgraph_step` in its metadata, and the model and tool calls below it: 9 runs for one tool call and 5k + 4 for k.
- **How do you find the cause of a failure?** Go to the deepest run that carries the error (here the tool run) and read its inputs; in langgraph-prebuilt 1.2.0 a tool that raises propagates unless `handle_tool_errors` is set.
- **When do you write a handler instead of a tracer?** For counts and event logs across requests (2 tool errors in 10 calls); a tracer is for the parent-child structure of one request.
- **How do you protect data before it is stored or sent?** Redact in a step you own and test it with known secrets: the e-mail-only redactor let a phone number through until the pattern was widened.
- **How should traces be sampled?** By rule where you can: in the simulation a random 10 percent kept 45 of 413 errors, while every error plus 10 percent of the rest kept all 413 for 12 percent of the traffic.
- **What does LangSmith add, according to its docs?** Storage and search over many traces, thread grouping, feedback, monitoring, datasets and evaluation, plus hide, anonymizer and sampling settings; none of it was run here.

## Glossary: terms in one line

- **run**: one unit of work in a trace, such as a model call, a tool call or a graph node, with times, inputs, outputs and an optional error.
- **trace**: the tree of runs of one operation, linked by a trace id.
- **callback handler**: an object with `on_...` methods that receives start, end and error events from runnables.
- **tracer**: a handler that assembles the events into a run tree (`BaseTracer` is the base class).
- **collector**: `RunCollectorCallbackHandler`, which keeps the finished root runs in a list.
- **run_name, tags, metadata**: config fields that name a run and label it; children inherit the tags and metadata.
- **astream_events**: an async stream of typed events (start, stream chunk, end) for a runnable or a graph.
- **redaction**: replacing sensitive values in inputs and outputs before they are written or sent.
- **sampling**: keeping only a fraction of traces, at random or by a rule.
- **tracing_context**: a LangSmith client context manager that turns tracing on or off for a block of code (documented, not run here).

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-28. The LangSmith pages describe a hosted product that I did not use.

- [Trace with LangChain (LangSmith docs)](https://docs.langchain.com/langsmith/trace-with-langchain) - the environment variables, selective tracing with `tracing_context`, tags, metadata, `run_name`, and the background upload thread.
- [Mask inputs and outputs (LangSmith docs)](https://docs.langchain.com/langsmith/mask-inputs-outputs) - `LANGSMITH_HIDE_INPUTS`, `LANGSMITH_HIDE_OUTPUTS`, hide functions, the anonymizer and `process_inputs`.
- [Sample traces (LangSmith docs)](https://docs.langchain.com/langsmith/sample-traces) - `LANGSMITH_TRACING_SAMPLING_RATE`, per-client sampling and conditional tracing.
- [Observability concepts (LangSmith docs)](https://docs.langchain.com/langsmith/observability-concepts) - runs, traces, threads, feedback, tags, metadata and the hosted views.
- [Evaluation concepts (LangSmith docs)](https://docs.langchain.com/langsmith/evaluation-concepts) - datasets, examples, experiments, evaluators, offline and online evaluation.
- [Graph API overview (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/graph-api) - the recursion limit and super-steps that the `langgraph_step` metadata counts.
- Related lessons: [LangGraph: Cycles and Loops](../14-langgraph-cycles-and-loops/README.md), [Human-in-the-Loop With LangGraph](../16-human-in-the-loop-with-langgraph/README.md) and, for the from-scratch version of tracing an agent, the AI Agents track.

---

## Next

Continue to **[18-capstone-project](../18-capstone-project/README.md)**: the project that puts the track together, a graph with tools, state, loops, checkpoints, a human gate and a local trace, with a test for each.
