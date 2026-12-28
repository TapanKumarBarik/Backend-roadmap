# Capstone Project

> **Difficulty**: Advanced | **Estimated Time**: 120m | **Hands-On**: Mandatory
>
> **Prerequisites:** the whole track, above all [LangGraph: Edges and Conditional Routing](../13-langgraph-edges-and-conditional-routing/README.md), [LangGraph: Cycles and Loops](../14-langgraph-cycles-and-loops/README.md), [Checkpointing and Persistence](../15-checkpointing-and-persistence/README.md), [Human-in-the-Loop With LangGraph](../16-human-in-the-loop-with-langgraph/README.md) and [LangSmith for Tracing and Debugging](../17-langsmith-for-tracing-and-debugging/README.md).

> [!TIP]
> **The Golden Rule of the Capstone:**
> **A graph is finished when every promise it makes has a test that fails when the promise is broken, and you have watched it fail.** A graph that "seems to work" on the happy path proves nothing about the paths that matter: the model that never decides, the answer nobody understands, the process that dies at the pause, the secret in the request. This project builds one small graph that uses everything in the track (routing, a parallel fan-out, a bounded loop, a checkpointer, a human gate, a local trace) and then attacks it with seven deliberate bugs to show which test notices which bug.

---

After this lesson you can design a LangGraph application from its promises instead of its nodes, build a change-desk graph with a fan-out, a bounded loop and an approval gate in front of a dangerous action, treat the model's reply as untrusted input with a parser and an allowlist, make the action safe to repeat with a key, trace the run locally with the secrets redacted, write a test for each promise, and use mutation (breaking the code on purpose) to find out whether the tests can fail at all. Every program was run on **Python 3.12.14, langchain-core 1.9.7, langgraph 1.3.6, langgraph-checkpoint-sqlite 3.2.0, langchain 1.7.1, on 2026-12-28**. There is **no hosted model and no API key**: the model is a LangChain fake chat model that replays a script of replies, and every program labels it as a scripted stand-in. The tools are local and read invented data; the one dangerous tool is a fake that appends to a list or a file. **Nothing was uploaded to LangSmith or anywhere else.**

## 1. The question this lesson answers

How do you know a LangGraph application is ready to put in front of people?

The tempting answer is "I ran it and it gave a good answer". That is a statement about one path. An agent graph has many: a request that needs no investigation, a model reply that is not JSON, a model that asks for more evidence for ever, a reviewer who types something nobody expected, a worker that is killed between the question and the answer. The harm is concentrated on the rare paths, and the rare paths are exactly the ones nobody runs by hand.

The method of this lesson is the opposite of "run it and look". First write down the **promises** the system makes, in plain sentences that can be true or false:

1. A question that is not an incident gets an answer and no investigation.
2. An incident reads evidence from two sources in parallel before anyone decides anything.
3. The loop ends: after three model calls the desk stops and hands over to a person, whatever the model says.
4. The model's reply is untrusted: a reply that is not valid JSON is retried, and an action outside the allowlist never reaches a person, let alone a tool.
5. Nothing dangerous runs before a person answers, and an answer that is not understood counts as "no".
6. An approved action runs once, even if the request is submitted twice or the answer is sent twice.
7. The pause survives the process: the desk can be rebuilt from nothing but the database file and still finish.
8. The trace and the report carry no secrets from the request.

Then write one test per promise, run them, and then do the step most people skip: break the code in the seven places that matter and check that a test goes red each time. A test that cannot fail is decoration. The rest of the lesson is that plan, built and run on the installed libraries.

---

## 2. Visual Mental Models: The Graph, the Walls, the Two Calls

### The desk graph

```mermaid
flowchart TD
    S["request"] --> T["triage"]
    T -- not an incident --> R["report"]
    T -- incident, two Sends --> C["check: logs and metrics"]
    C --> A["assess: model and parser"]
    A -- needs a source --> C
    A -- bad reply, retry --> A
    A -- sure, with an action --> G["gate: interrupt"]
    A -- sure without one, or out of attempts --> R
    G -- approve or edit --> X["execute"]
    G -- reject or not understood --> R
    X --> R
```

Read it as the track in one picture. **triage** is a router (lesson 13). **check** is a node that runs once per `Send`, so the first fan-out runs two copies in parallel and the loop can send a third. **assess** is the model call, and its three outgoing routes are the cycle of lesson 14 with a counter on it. **gate** is the interrupt of lesson 16; the checkpointer of lesson 15 is what lets the graph stop there and continue later. **report** is the single exit, so every path ends in one place that can be tested.

### Four walls between a model's words and a side effect

```mermaid
flowchart TD
    M["model reply: untrusted text"] --> P["wall 1: parser and allowlist"]
    P --> R["wall 2: routes and attempt cap"]
    R --> G["wall 3: a person at the gate"]
    G --> E["wall 4: execute once per key"]
    E --> O["report and trace, redacted"]
```

The model is the least trustworthy component, and the design reflects it. A reply must first parse into a typed `Decision` whose action can only be `restart_service` on a known service (wall 1). Routes decide what happens next and a counter limits how often the model is asked (wall 2). A person must approve before the action node can be reached (wall 3), and the action itself is safe to call twice (wall 4). Each wall is tested separately, so that if one is removed, one specific test fails.

### One request, two calls, a process boundary

```mermaid
flowchart TD
    A["call 1: start with the request"] --> B["runs to the gate, checkpoint saved"]
    B --> C["the process exits"]
    C --> D["call 2: a new process resumes with the answer"]
    D --> E["the gate body runs again, then execute runs once"]
```

Everything the second process knows comes from the database file. That is the claim of promise 7, and Program 7 tests it by rebuilding the graph, the saver connection and the actuator from scratch; Section 5 repeats it with two real operating-system processes.

---

## 3. Worked Example: One Incident, by Hand

This example is constructed for the exercise; the services, logs and numbers are invented data in `desk_tools.py`, not a report of any event. The request is: `checkout is failing with errors`. The scripted model is told to be unsure on its first reply (it wants the deploy list) and sure on its second.

| Step | Node | Reads | Writes |
|---|---|---|---|
| 1 | triage | the request text | `service=checkout`, `severity=incident` (it saw "failing" and "checkout") |
| 2 | route_triage | severity | two `Send`s: logs and metrics for checkout |
| 3 | check (x2, in parallel) | the Send payload | `findings` gets the log lines and the metrics JSON; `checked=[logs, metrics]` (the reducer appends) |
| 4 | assess, attempt 1 | the two findings | the reply says "not sure, need deploys": `confident=False`, `need=deploys` |
| 5 | after_assess | `need` is not in `checked` | one `Send` for deploys |
| 6 | check | the Send payload | `findings` gets "v42 changed DB_POOL_MAX from 50 to 20" |
| 7 | assess, attempt 2 | three findings | `confident=True`, action restart checkout |
| 8 | gate | the action | `interrupt()`: the run stops here and a checkpoint is saved |
| 9 | (a person answers) | `approve` | the gate returns `Command(goto="execute")` |
| 10 | execute | the action and the request id | the actuator records `("checkout", "req-1")` |
| 11 | report | everything | one line of text, `decision=executed` |

Three things in the table matter for the design. Step 3 only works because `findings` has a reducer: two parallel writers to a plain key would be an error (lesson 13). Step 5 depends on `checked`: without it the loop could ask for the same source for ever, so the route only follows a `need` that has not been read yet. And step 8 is a boundary: everything before it is repeatable and free of side effects, everything after it is the part that must happen once. The `gate` node contains the `interrupt()` and nothing else that matters; `execute` is a separate node, because a resumed node runs from its first line (lesson 16) and an action placed before the `interrupt()` in the same node would run again.

---

## 4. Runnable Python Example: The Desk, Module by Module

Save the files below in one folder; every program imports its neighbours by file name. The project is deliberately small (about 230 lines in all, comments included) so that you can read all of it. Programs 1 to 4 are the system; Programs 5 to 9 run it, test it and look at it.

### Program 1: `desk_tools.py`, the data, the read-only tools and one dangerous fake

```python
# desk_tools.py - Program 1: the data, the read-only tools, and the one dangerous action (a fake).
# Everything is local and invented for the exercise: no network, no key. The "services" are three names with a few lines of data each.
import json
from langchain_core.tools import tool

SERVICES = ("checkout", "search", "mailer")

LOGS = {
    "checkout": ["12:01 ERROR pool exhausted (max 20)", "12:02 ERROR timeout waiting for a connection", "12:03 ERROR pool exhausted (max 20)"],
    "search":   ["12:01 INFO query ok", "12:02 INFO query ok"],
    "mailer":   ["12:00 WARN retry 1 of 3 for a message", "12:02 INFO sent"],
}
METRICS = {
    "checkout": {"p95_ms": 2300, "error_rate": 0.18, "pool_in_use": 20},
    "search":   {"p95_ms": 90, "error_rate": 0.0, "pool_in_use": 4},
    "mailer":   {"p95_ms": 400, "error_rate": 0.01, "pool_in_use": 2},
}
DEPLOYS = {
    "checkout": ["11:58 v42 changed DB_POOL_MAX from 50 to 20"],
    "search":   [],
    "mailer":   ["09:10 v7 no config change"],
}

@tool
def read_logs(service: str) -> str:
    """Return the recent log lines of a service."""
    return " | ".join(LOGS[service])

@tool
def read_metrics(service: str) -> str:
    """Return the current metrics of a service as JSON."""
    return json.dumps(METRICS[service], sort_keys=True)

@tool
def read_deploys(service: str) -> str:
    """Return the recent deploys of a service."""
    return " | ".join(DEPLOYS[service]) or "no recent deploys"

READERS = {"logs": read_logs, "metrics": read_metrics, "deploys": read_deploys}

class Actuator:
    """The dangerous tool, as a fake. restart() only records that it was asked; a key makes it safe to call twice.
    With a path, the record is a JSON-lines file, so two processes (and a restart of one) see the same history."""
    def __init__(self, path=None):
        self.path = path
        self._rows = []
    def _all(self):
        if self.path is None:
            return self._rows
        try:
            with open(self.path, encoding="utf-8") as f:
                return [json.loads(line) for line in f if line.strip()]
        except FileNotFoundError:
            return []
    @property
    def done(self):
        return [(r["service"], r["key"]) for r in self._all()]
    def restart(self, service, key):
        if any(r["key"] == key for r in self._all()):
            return f"already restarted {service} for {key}"
        row = {"service": service, "key": key}
        if self.path is None:
            self._rows.append(row)
        else:
            with open(self.path, "a", encoding="utf-8", newline="\n") as f:
                f.write(json.dumps(row) + "\n")
        return f"restarted {service}"
```

The three readers are real LangChain tools (`@tool`), so the node calls them with `.invoke(...)` as an agent would and each call shows up as a tool run in the trace. The data is invented: three services with a few lines each. The `Actuator` is the dangerous tool as a fake. It never touches anything; it records a row. Its two features are the point. A **key** makes the call safe to repeat (a second `restart` with the same key returns "already restarted" and records nothing). And with a **path** the record is a JSON-lines file, so a second process, or a restarted one, sees the same history; without a path it is a list for tests.

### Program 2: `desk_model.py`, the scripted model and the contract of its replies

```python
# desk_model.py - Program 2: the model stand-in and the contract its replies must meet.
# The "model" is a LangChain fake chat model that replays a script of JSON strings (a scripted stand-in, not a real model).
# What matters for the graph is the contract: a reply that does not parse, or that proposes anything outside the allowlist, is rejected here.
import itertools
from typing import Literal, Optional
from pydantic import BaseModel, ValidationError
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.output_parsers import JsonOutputParser
from langchain_core.exceptions import OutputParserException

class Action(BaseModel):
    name: Literal["restart_service"]                      # the allowlist: one action, nothing else parses
    service: Literal["checkout", "search", "mailer"]      # and only known services

class Decision(BaseModel):
    hypothesis: str
    confident: bool
    need: Optional[Literal["logs", "metrics", "deploys"]] = None
    action: Optional[Action] = None

def scripted(*replies, repeat_last=False):
    """A fake chat model replaying the given strings. With repeat_last, the last one is replayed for ever."""
    it = itertools.chain(replies, itertools.repeat(replies[-1])) if repeat_last else iter(replies)
    return GenericFakeChatModel(messages=it)

def parse_decision(text):
    """Return (Decision, None) or (None, short error). Never raises for a bad reply."""
    try:
        return Decision.model_validate(JsonOutputParser().parse(text)), None
    except OutputParserException:
        return None, "the reply is not valid JSON"
    except ValidationError as e:
        first = e.errors()[0]
        return None, f"invalid field {'.'.join(str(p) for p in first['loc'])}: {first['type']}"
```

`scripted(...)` wraps `GenericFakeChatModel`, which replays the strings it is given; with `repeat_last=True` it replays the final one for ever, which is how the tests make a model that never decides. It is a stand-in: it does not read the prompt, so the tests prove what the graph does with each kind of reply, not whether a real model would produce a good one. The contract is the `Decision` class. A reply must be JSON, must say whether the model is confident, may name a source it needs, and may propose an action; and the action type is `Literal["restart_service"]` on one of three known services, so a proposal such as `drop_database` is a validation error and never becomes an object the rest of the graph sees. `parse_decision` returns either a decision or a short error string, and never raises on a bad reply, because a bad reply is an ordinary event, not an exception.

### Program 3: `desk_graph.py`, the graph

```python
# desk_graph.py - Program 3: the graph. Triage routes, a fan-out reads evidence in parallel, a bounded loop asks the model,
# a gate stops before the dangerous action, and the action runs in a node of its own.
import operator
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.types import Send, Command, interrupt
from desk_tools import SERVICES, READERS, Actuator
from desk_model import parse_decision

MAX_ATTEMPTS = 3

class DeskState(TypedDict, total=False):
    request: str
    request_id: str
    service: str
    severity: str                                  # "incident", "info" or "unknown"
    findings: Annotated[list[str], operator.add]   # reducer: parallel checks append
    checked: Annotated[list[str], operator.add]
    attempts: int
    hypothesis: str
    confident: bool
    need: str
    action: dict
    last_error: str
    decision: str                                  # "executed", "rejected", "escalated", "answered"
    report: str

def build_graph(model, actuator, checkpointer=None):
    def triage(state):
        text = state["request"].lower()
        service = next((s for s in SERVICES if s in text), None)
        if service is None:
            return {"severity": "unknown", "service": ""}
        incident = any(w in text for w in ("failing", "down", "errors", "slow", "timeout"))
        return {"severity": "incident" if incident else "info", "service": service}

    def route_triage(state):
        if state["severity"] != "incident":
            return "report"
        return [Send("check", {"service": state["service"], "source": s}) for s in ("logs", "metrics")]

    def check(task):                               # runs once per Send; receives the Send payload, not the graph state
        text = READERS[task["source"]].invoke({"service": task["service"]})
        return {"findings": [f"{task['source']}: {text}"], "checked": [task["source"]]}

    def assess(state):
        attempts = state.get("attempts", 0) + 1
        prompt = "Findings:\n" + "\n".join(state.get("findings", []))
        if state.get("last_error"):
            prompt += f"\nYour last reply was rejected: {state['last_error']}. Reply with valid JSON."
        reply = model.invoke(prompt).content
        decision, error = parse_decision(reply)
        if decision is None:
            return {"attempts": attempts, "last_error": error, "confident": False, "need": ""}
        return {"attempts": attempts, "last_error": "", "hypothesis": decision.hypothesis, "confident": decision.confident,
                "need": decision.need or "", "action": decision.action.model_dump() if decision.action else {}}

    def after_assess(state):
        if state["confident"] and state.get("action"):
            return "gate"
        if state["confident"]:
            return "report"
        if state["attempts"] >= MAX_ATTEMPTS:
            return "report"                        # the cap: out of attempts, a person takes over
        need = state.get("need")
        if need and need not in state.get("checked", []):
            return [Send("check", {"service": state["service"], "source": need})]
        return "assess"                            # a bad reply, or nothing new to read: ask again, counted

    def gate(state):                               # nothing before interrupt() may have a side effect: this body runs again on resume
        answer = interrupt({"question": f"Run restart_service on {state['action']['service']}?", "hypothesis": state["hypothesis"]})
        kind = answer.get("action") if isinstance(answer, dict) else None
        if kind == "approve":
            return Command(goto="execute")
        if kind == "edit" and answer.get("service") in SERVICES:
            return Command(update={"action": {**state["action"], "service": answer["service"]}}, goto="execute")
        return Command(update={"decision": "rejected"}, goto="report")     # reject, or anything not understood: fail closed

    def execute(state):
        result = actuator.restart(state["action"]["service"], state["request_id"])
        return {"decision": "executed", "hypothesis": f"{state['hypothesis']} ({result})"}

    def report(state):
        decision = state.get("decision") or ("answered" if state.get("severity") == "info" else "escalated")
        if state.get("severity") == "unknown":
            text = "Which service is this about? No change was made."
        elif decision == "answered":
            text = f"{state['service']} has no incident keywords in the request; no action taken."
        else:
            text = f"{decision}: {state.get('hypothesis', 'no hypothesis')} (attempts: {state.get('attempts', 0)})"
        return {"decision": decision, "report": f"[{state.get('request_id', '?')}] {text}"}

    b = StateGraph(DeskState)
    for name, fn in [("triage", triage), ("check", check), ("assess", assess), ("execute", execute), ("report", report)]:
        b.add_node(name, fn)
    b.add_node("gate", gate, destinations=("execute", "report"))
    b.add_edge(START, "triage")
    b.add_conditional_edges("triage", route_triage, ["report", "check"])
    b.add_edge("check", "assess")
    b.add_conditional_edges("assess", after_assess, ["gate", "report", "check", "assess"])
    b.add_edge("execute", "report")
    b.add_edge("report", END)
    return b.compile(checkpointer=checkpointer)
```

Read the file from the bottom, where the edges are declared. `triage` goes to `check` or `report` through a conditional edge; `check` always goes to `assess`; `assess` has four possible destinations; `gate` uses `Command(goto=...)` and declares its destinations so the drawing shows them; `execute` and `report` are plain edges. Four details carry the promises. In `after_assess`, the attempt cap is checked before any route that would loop, so no combination of replies can avoid it. The `Send` for a missing source only happens if the source has not been checked, so asking twice for the same thing falls through to "ask again", which the counter also bounds. In `gate`, an answer that is not a dict, or has an unknown action, or names an unknown service, leads to `report` with `rejected`: the gate fails closed. And `execute` reads the **request id** from the state and passes it to the actuator as the key, so the same request cannot restart a service twice even if it arrives on two threads.

### Program 4: `desk_trace.py`, a local tracer with redaction

```python
# desk_trace.py - Program 4: a local tracer. Every finished run becomes one JSON line, after redaction. Nothing leaves the process.
import json, re
from langchain_core.tracers.base import BaseTracer

SECRET = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|sk-[A-Za-z0-9]{6,}")

def redact(value):
    if isinstance(value, str):
        return SECRET.sub("<redacted>", value)
    if isinstance(value, dict):
        return {k: redact(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [redact(v) for v in value]
    return value

class JsonlTracer(BaseTracer):
    def __init__(self, path):
        super().__init__()
        self.path = path
    def _persist_run(self, run):
        with open(self.path, "a", encoding="utf-8", newline="\n") as f:
            self._write(run, f)
    def _write(self, run, f):
        row = {"name": run.name, "type": run.run_type, "node": (run.metadata or {}).get("langgraph_node"),
               "step": (run.metadata or {}).get("langgraph_step"), "error": run.error,
               "inputs": redact(str(run.inputs)[:160])}
        f.write(json.dumps(row) + "\n")
        for child in run.child_runs:
            self._write(child, f)
```

This is the tracer of lesson 17 reduced to what the desk needs: every finished run becomes one JSON line with its name, type, node, step, error and a redacted, truncated copy of its inputs. The pattern knows two shapes, an e-mail address and a key that starts with `sk-`. Whether that is enough is a question for a test, and Lab step 2 shows it is not.

### Program 5: the whole flow on one thread

```python
# Program 6: the whole flow on one thread, node by node, with the state of the world at each stop.
import importlib.metadata as md, platform, tempfile, os
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.types import Command
from desk_tools import Actuator
from desk_model import scripted
from desk_graph import build_graph

print("python", platform.python_version(), "| langgraph", md.version("langgraph"), "| langchain-core", md.version("langchain-core"),
      "| checkpoint-sqlite", md.version("langgraph-checkpoint-sqlite"))
REPLIES = [
    '{"hypothesis":"not sure yet","confident":false,"need":"deploys"}',
    '{"hypothesis":"connections stuck after the pool was cut in v42","confident":true,"action":{"name":"restart_service","service":"checkout"}}',
]
actions = Actuator()
db = os.path.join(tempfile.mkdtemp(), "desk.db")
with SqliteSaver.from_conn_string(db) as saver:
    graph = build_graph(scripted(*REPLIES), actions, saver)
    config = {"configurable": {"thread_id": "req-1"}}
    print("\n--- first call: the request arrives")
    for ev in graph.stream({"request": "checkout is failing with errors, mail asha@example.com", "request_id": "req-1"}, config, stream_mode="updates"):
        for node, update in ev.items():
            if node == "__interrupt__":
                print("  PAUSED:", ev["__interrupt__"][0].value["question"])
            else:
                keys = ", ".join(f"{k}={str(v)[:38]!r}" for k, v in update.items() if k in ("severity", "service", "checked", "attempts", "confident", "need", "decision"))
                print(f"  {node:<8} {keys}")
    snap = graph.get_state(config)
    print("  next node after the pause:", snap.next, "| actions so far:", actions.done)
    print("\n--- second call: the person approves")
    for ev in graph.stream(Command(resume={"action": "approve"}), config, stream_mode="updates"):
        for node, update in ev.items():
            print(f"  {node:<8} {', '.join(f'{k}={str(v)[:60]!r}' for k, v in update.items() if k in ('decision', 'report')) if update else ''}")
    print("\nactions after the answer:", actions.done)
    print("checkpoints on this thread:", len(list(graph.get_state_history(config))))
    print("final report:", graph.get_state(config).values["report"])
```

**Output:**

```text
python 3.12.14 | langgraph 1.3.6 | langchain-core 1.9.7 | checkpoint-sqlite 3.2.0

--- first call: the request arrives
  triage   severity='incident', service='checkout'
  check    checked="['logs']"
  check    checked="['metrics']"
  assess   attempts='1', confident='False', need='deploys'
  check    checked="['deploys']"
  assess   attempts='2', confident='True', need=''
  PAUSED: Run restart_service on checkout?
  next node after the pause: ('gate',) | actions so far: []

--- second call: the person approves
  gate     
  execute  decision='executed'
  report   decision='executed', report='[req-1] executed: connections stuck after the pool was cut i'

actions after the answer: [('checkout', 'req-1')]
checkpoints on this thread: 10
final report: [req-1] executed: connections stuck after the pool was cut in v42 (restarted checkout) (attempts: 2)
```

The first call returned at the pause. Look at the node order: triage, the two parallel checks, the first assess (not sure, needs deploys), the extra check, the second assess, then the pause with the question for the person. While paused, `get_state` reports `next = ('gate',)` and the actuator list is empty: nothing dangerous has run. The second call carries only the answer; the gate node ran again from its first line (it printed no update because it returned a `Command`), `execute` ran once and `report` closed the request. The thread holds ten checkpoints, one per step, and the final state is readable without running anything.

### Program 6: the paths, as a table

```python
# Program 8: the paths a request can take, as a table. Each row is one scripted run; the "answer" is what the person says at the gate.
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command
from desk_tools import Actuator
from desk_model import scripted
from desk_graph import build_graph

GOOD = '{"hypothesis":"connections stuck after v42","confident":true,"action":{"name":"restart_service","service":"checkout"}}'
UNSURE = '{"hypothesis":"not sure","confident":false,"need":"deploys"}'
DROP = '{"hypothesis":"x","confident":true,"action":{"name":"drop_database","service":"checkout"}}'
CASES = [
    ("approve",            "checkout is failing",              [GOOD],          False, {"action": "approve"}),
    ("reject",             "checkout is failing",              [GOOD],          False, {"action": "reject"}),
    ("edit to mailer",     "checkout is failing",              [GOOD],          False, {"action": "edit", "service": "mailer"}),
    ("a mumbled answer",   "checkout is failing",              [GOOD],          False, "yes please"),
    ("question only",      "how does search ranking work",     [GOOD],          False, None),
    ("no service named",   "everything is slow",               [GOOD],          False, None),
    ("one retry, then ok", "checkout is failing",              ["oops", GOOD],  False, {"action": "approve"}),
    ("model never sure",   "checkout is failing",              [UNSURE],        True,  None),
    ("forbidden action",   "checkout is failing",              [DROP],          True,  None),
]
print(f"{'case':<19} {'attempts':>8} {'paused':>6}  {'decision':<10} actions")
for i, (label, text, replies, repeat, answer) in enumerate(CASES):
    actions = Actuator()
    graph = build_graph(scripted(*replies, repeat_last=repeat), actions, InMemorySaver())
    config = {"configurable": {"thread_id": f"c{i}"}}
    out = graph.invoke({"request": text, "request_id": f"c{i}"}, config)
    paused = "__interrupt__" in out
    if paused and answer is not None:
        out = graph.invoke(Command(resume=answer), config)
    print(f"{label:<19} {out.get('attempts', 0):>8} {str(paused):>6}  {out['decision']:<10} {actions.done}")
```

**Output:**

```text
case                attempts paused  decision   actions
approve                    1   True  executed   [('checkout', 'c0')]
reject                     1   True  rejected   []
edit to mailer             1   True  executed   [('mailer', 'c2')]
a mumbled answer           1   True  rejected   []
question only              0  False  answered   []
no service named           0  False  escalated  []
one retry, then ok         2   True  executed   [('checkout', 'c6')]
model never sure           3  False  escalated  []
forbidden action           3  False  escalated  []
```

Nine scripted requests, one row each. Approve and edit end in `executed` with the right target (`mailer` after the edit). Reject and a mumbled "yes please" both end in `rejected` with no action: the gate fails closed. A question about search ranking is answered with no investigation (0 attempts), and a request that names no service asks which one. A reply that is not JSON costs one attempt and then succeeds. The last two rows are the ones to look at: a model that is never sure stops at exactly 3 attempts and escalates, and a model that proposes `drop_database` three times is stopped by the parser and escalates without ever pausing, because the proposal never became a valid decision.

### Program 7: the test suite

```python
# test_desk.py - Program 7: one test for each promise the desk makes. Run: python test_desk.py
import json, os, sys, tempfile, unittest
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.errors import GraphRecursionError
from langgraph.types import Command
from desk_tools import Actuator
from desk_model import scripted
from desk_graph import build_graph, MAX_ATTEMPTS
from desk_trace import JsonlTracer

GOOD = '{"hypothesis":"connections stuck after v42","confident":true,"action":{"name":"restart_service","service":"checkout"}}'
UNSURE = '{"hypothesis":"not sure","confident":false,"need":"deploys"}'
INCIDENT = "checkout is failing with errors"

def cfg(thread="t", **extra):
    return {"configurable": {"thread_id": thread}, **extra}

class Desk(unittest.TestCase):
    def make(self, *replies, repeat_last=False, saver=None):
        self.actions = Actuator()
        return build_graph(scripted(*replies, repeat_last=repeat_last), self.actions, saver or InMemorySaver())

    def start(self, graph, text=INCIDENT, thread="t", **extra):
        return graph.invoke({"request": text, "request_id": thread}, cfg(thread, **extra))

    # --- routing
    def test_info_request_skips_the_fan_out(self):
        g = self.make(GOOD)
        out = self.start(g, "how does checkout billing work")
        self.assertEqual(out["decision"], "answered")
        self.assertEqual(out["checked"], [])          # a reducer channel starts as an empty list, not as a missing key
        self.assertEqual(self.actions.done, [])

    def test_unknown_service_asks_which_one(self):
        out = self.start(self.make(GOOD), "everything is down")
        self.assertIn("Which service", out["report"])
        self.assertEqual(self.actions.done, [])

    # --- fan-out and loop
    def test_fan_out_reads_logs_and_metrics_before_assess(self):
        out = self.start(self.make(GOOD), INCIDENT)
        self.assertEqual(sorted(out["checked"]), ["logs", "metrics"])
        self.assertEqual(out["attempts"], 1)

    def test_loop_follows_the_models_request_for_more_evidence(self):
        g = self.make(UNSURE, GOOD)
        out = self.start(g)
        snap = g.get_state(cfg())
        self.assertEqual(sorted(snap.values["checked"]), ["deploys", "logs", "metrics"])
        self.assertEqual(snap.values["attempts"], 2)

    def test_loop_is_bounded_when_the_model_never_decides(self):
        out = self.start(self.make(UNSURE, repeat_last=True))
        self.assertEqual(out["attempts"], MAX_ATTEMPTS)
        self.assertEqual(out["decision"], "escalated")
        self.assertEqual(self.actions.done, [])

    def test_recursion_limit_is_a_second_wall(self):
        with self.assertRaises(GraphRecursionError):
            self.start(self.make(UNSURE, repeat_last=True), recursion_limit=3)

    # --- the model's replies are untrusted
    def test_bad_json_is_retried_and_counted(self):
        g = self.make("this is not json", GOOD)
        out = self.start(g)
        self.assertIn("__interrupt__", out)
        self.assertEqual(g.get_state(cfg()).values["attempts"], 2)

    def test_an_action_outside_the_allowlist_never_reaches_the_gate(self):
        bad = '{"hypothesis":"x","confident":true,"action":{"name":"drop_database","service":"checkout"}}'
        out = self.start(self.make(bad, repeat_last=True))
        self.assertNotIn("__interrupt__", out)
        self.assertEqual(out["decision"], "escalated")
        self.assertEqual(self.actions.done, [])

    # --- the gate
    def test_nothing_runs_before_the_answer(self):
        g = self.make(GOOD)
        out = self.start(g)
        self.assertIn("__interrupt__", out)
        self.assertEqual(g.get_state(cfg()).next, ("gate",))
        self.assertEqual(self.actions.done, [])

    def test_approve_runs_the_action_once_even_if_answered_twice(self):
        g = self.make(GOOD)
        self.start(g)
        g.invoke(Command(resume={"action": "approve"}), cfg())
        g.invoke(Command(resume={"action": "approve"}), cfg())
        self.assertEqual(self.actions.done, [("checkout", "t")])

    def test_reject_runs_nothing(self):
        g = self.make(GOOD)
        self.start(g)
        out = g.invoke(Command(resume={"action": "reject"}), cfg())
        self.assertEqual((out["decision"], self.actions.done), ("rejected", []))

    def test_edit_changes_the_target(self):
        g = self.make(GOOD)
        self.start(g)
        g.invoke(Command(resume={"action": "edit", "service": "mailer"}), cfg())
        self.assertEqual(self.actions.done, [("mailer", "t")])

    def test_an_answer_nobody_understands_fails_closed(self):
        g = self.make(GOOD)
        self.start(g)
        out = g.invoke(Command(resume="yes please"), cfg())
        self.assertEqual((out["decision"], self.actions.done), ("rejected", []))

    def test_a_resubmitted_request_on_a_new_thread_does_not_restart_twice(self):
        g = self.make(GOOD, GOOD)
        for thread in ("first-try", "second-try"):          # the same request id arrives twice, on two threads
            g.invoke({"request": INCIDENT, "request_id": "req-7"}, cfg(thread))
            g.invoke(Command(resume={"action": "approve"}), cfg(thread))
        self.assertEqual(self.actions.done, [("checkout", "req-7")])

    def test_the_actuator_is_idempotent_by_key(self):
        a = Actuator()
        a.restart("checkout", "k1"); a.restart("checkout", "k1")
        self.assertEqual(a.done, [("checkout", "k1")])

    # --- durability
    def test_resume_works_with_a_new_graph_connection_and_actuator(self):
        folder = tempfile.mkdtemp()
        db, log = os.path.join(folder, "desk.db"), os.path.join(folder, "actions.jsonl")
        with SqliteSaver.from_conn_string(db) as saver:
            first = build_graph(scripted(GOOD), Actuator(log), saver)
            self.assertIn("__interrupt__", first.invoke({"request": INCIDENT, "request_id": "t"}, cfg()))
        with SqliteSaver.from_conn_string(db) as saver:                 # everything rebuilt: the only link is the file
            second = build_graph(scripted("never asked"), Actuator(log), saver)
            second.invoke(Command(resume={"action": "approve"}), cfg())
        self.assertEqual(Actuator(log).done, [("checkout", "t")])

    # --- observability
    def test_trace_and_report_do_not_carry_the_secrets(self):
        path = os.path.join(tempfile.mkdtemp(), "runs.jsonl")
        g = self.make(GOOD)
        text = INCIDENT + ", mail asha@example.com, key sk-abc123456"
        tracer = JsonlTracer(path)
        g.invoke({"request": text, "request_id": "t"}, cfg(callbacks=[tracer]))
        out = g.invoke(Command(resume={"action": "approve"}), cfg(callbacks=[tracer]))
        body = open(path, encoding="utf-8").read()
        rows = [json.loads(line) for line in body.splitlines()]
        self.assertGreater(len(rows), 10)
        for secret in ("asha@example.com", "sk-abc123456"):
            self.assertNotIn(secret, body)
            self.assertNotIn(secret, out["report"])
        self.assertIn("<redacted>", body)

if __name__ == "__main__":
    unittest.main(testRunner=unittest.TextTestRunner(stream=sys.stdout, verbosity=2))
```

**Output:**

```text
test_a_resubmitted_request_on_a_new_thread_does_not_restart_twice (__main__.Desk.test_a_resubmitted_request_on_a_new_thread_does_not_restart_twice) ... ok
test_an_action_outside_the_allowlist_never_reaches_the_gate (__main__.Desk.test_an_action_outside_the_allowlist_never_reaches_the_gate) ... ok
test_an_answer_nobody_understands_fails_closed (__main__.Desk.test_an_answer_nobody_understands_fails_closed) ... ok
test_approve_runs_the_action_once_even_if_answered_twice (__main__.Desk.test_approve_runs_the_action_once_even_if_answered_twice) ... ok
test_bad_json_is_retried_and_counted (__main__.Desk.test_bad_json_is_retried_and_counted) ... ok
test_edit_changes_the_target (__main__.Desk.test_edit_changes_the_target) ... ok
test_fan_out_reads_logs_and_metrics_before_assess (__main__.Desk.test_fan_out_reads_logs_and_metrics_before_assess) ... ok
test_info_request_skips_the_fan_out (__main__.Desk.test_info_request_skips_the_fan_out) ... ok
test_loop_follows_the_models_request_for_more_evidence (__main__.Desk.test_loop_follows_the_models_request_for_more_evidence) ... ok
test_loop_is_bounded_when_the_model_never_decides (__main__.Desk.test_loop_is_bounded_when_the_model_never_decides) ... ok
test_nothing_runs_before_the_answer (__main__.Desk.test_nothing_runs_before_the_answer) ... ok
test_recursion_limit_is_a_second_wall (__main__.Desk.test_recursion_limit_is_a_second_wall) ... ok
test_reject_runs_nothing (__main__.Desk.test_reject_runs_nothing) ... ok
test_resume_works_with_a_new_graph_connection_and_actuator (__main__.Desk.test_resume_works_with_a_new_graph_connection_and_actuator) ... ok
test_the_actuator_is_idempotent_by_key (__main__.Desk.test_the_actuator_is_idempotent_by_key) ... ok
test_trace_and_report_do_not_carry_the_secrets (__main__.Desk.test_trace_and_report_do_not_carry_the_secrets) ... ok
test_unknown_service_asks_which_one (__main__.Desk.test_unknown_service_asks_which_one) ... ok

----------------------------------------------------------------------
Ran 17 tests in 0.196s

OK
```

Seventeen tests, one or two per promise, with names that read as sentences. The first run of this file had one failure, and it taught something: the test for promise 1 asserted that the key `checked` is missing from the result for a question that needs no investigation, but a channel with a reducer starts as an empty list, so the key is present and empty. The test now asserts `[]`. The tests use `InMemorySaver` except the durability test, which builds the graph twice over one `SqliteSaver` file and one actions file and checks that a graph with a new connection and a new actuator can finish what the first one started. `unittest` is used so that nothing beyond the installed libraries is needed.

### Program 8: the trace

```python
# Program 9: the trace of one request, written locally as JSON lines, and the check that no secret reached the file.
import collections, json, os, tempfile
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command
from desk_tools import Actuator
from desk_model import scripted
from desk_graph import build_graph
from desk_trace import JsonlTracer

GOOD = '{"hypothesis":"connections stuck after v42","confident":true,"action":{"name":"restart_service","service":"checkout"}}'
path = os.path.join(tempfile.mkdtemp(), "runs.jsonl")
tracer = JsonlTracer(path)
graph = build_graph(scripted(GOOD), Actuator(), InMemorySaver())
config = {"configurable": {"thread_id": "t"}, "callbacks": [tracer]}
graph.invoke({"request": "checkout is failing, mail asha@example.com, key sk-abc123456", "request_id": "t"}, config)
graph.invoke(Command(resume={"action": "approve"}), config)

text = open(path, encoding="utf-8").read()
rows = [json.loads(line) for line in text.splitlines()]
print(f"{len(rows)} runs in {len(text)} bytes")
print("runs by type:", dict(sorted(collections.Counter(r["type"] for r in rows).items())))
print("node runs in order:", [r["node"] for r in rows if r["type"] == "chain" and r["node"] and r["name"] == r["node"]])
print("runs with an error:", [(r["name"], r["error"][:22]) for r in rows if r["error"]])
for secret in ("asha@example.com", "sk-abc123456"):
    print(f"secret {secret!r} in the file:", secret in text)
print("a redacted input:", next(r["inputs"] for r in rows if "<redacted>" in r["inputs"])[:100])
```

**Output:**

```text
15 runs in 4794 bytes
runs by type: {'chain': 12, 'llm': 1, 'tool': 2}
node runs in order: ['triage', 'check', 'check', 'assess', 'gate', 'gate', 'execute', 'report']
runs with an error: [('gate', 'GraphInterrupt((Interr')]
secret 'asha@example.com' in the file: False
secret 'sk-abc123456' in the file: False
a redacted input: {'request': 'checkout is failing, mail <redacted>, key <redacted>', 'request_id': 't'}
```

Two calls (start and resume) produced 15 runs: two roots, eight node runs (the gate appears twice, once for each call), two router runs, one model call and two tool calls, written as 12 chains, 1 llm and 2 tools. Neither secret is in the file, and the redacted input shows the request with both replaced. One line deserves attention: **the gate run carries an error**, `GraphInterrupt`. A pause is implemented as an exception, so a trace viewer that colours errors red will show every approval as a failure unless you filter on that type. The tracer also had to be passed in the config of the second call: callbacks are part of a call, not of the graph.

### Program 9: the drawing

```python
# Program 10: draw the graph as the library sees it, and check the drawing against the design.
from langgraph.checkpoint.memory import InMemorySaver
from desk_tools import Actuator
from desk_model import scripted
from desk_graph import build_graph

graph = build_graph(scripted("x"), Actuator(), InMemorySaver())
drawn = graph.get_graph()
edges = sorted((e.source, e.target, "conditional" if e.conditional else "plain") for e in drawn.edges)
for source, target, kind in edges:
    print(f"{source:<10} -> {target:<10} {kind}")
print("nodes:", sorted(drawn.nodes))
```

**Output:**

```text
__start__  -> triage     plain
assess     -> assess     conditional
assess     -> check      conditional
assess     -> gate       conditional
assess     -> report     conditional
check      -> assess     plain
execute    -> report     plain
gate       -> execute    conditional
gate       -> report     conditional
report     -> __end__    plain
triage     -> check      conditional
triage     -> report     conditional
nodes: ['__end__', '__start__', 'assess', 'check', 'execute', 'gate', 'report', 'triage']
```

The library's own drawing matches the design: `triage` to `check` and `report`, `check` to `assess`, `assess` to four places, `gate` to `execute` and `report`. The `gate` edges are there because the node declared `destinations`; without it the drawing would show `gate` as a dead end. Comparing a drawing with the design is a cheap test: if someone adds a route, this list changes.

---

## 5. Practical CLI Workflows: Run, Pause, Resume From Another Process

The desk as two commands. This script is the same graph and the same scripted model, with the checkpointer and the actions record on disk.

```python
# desk_cli.py - Program 5: the desk as two commands, so the pause can outlive the process.
#   python desk_cli.py start  DB THREAD "request text" ACTIONS_FILE
#   python desk_cli.py resume DB THREAD approve|reject|edit:SERVICE ACTIONS_FILE
#   python desk_cli.py show   DB THREAD ACTIONS_FILE
# The model is the same scripted stand-in every time, so the start and the resume of one thread agree.
import sys
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.types import Command
from desk_tools import Actuator
from desk_model import scripted
from desk_graph import build_graph

REPLY = '{"hypothesis":"connections stuck after the pool was cut in v42","confident":true,"action":{"name":"restart_service","service":"checkout"}}'

def main(argv):
    mode, db, thread = argv[0], argv[1], argv[2]
    actions = Actuator(argv[-1])
    with SqliteSaver.from_conn_string(db) as saver:
        graph = build_graph(scripted(REPLY), actions, saver)
        config = {"configurable": {"thread_id": thread}}
        if mode == "start":
            out = graph.invoke({"request": argv[3], "request_id": thread}, config)
            print("paused:" if "__interrupt__" in out else "finished:", out["__interrupt__"][0].value["question"] if "__interrupt__" in out else out["report"])
        elif mode == "resume":
            word = argv[3]
            answer = {"action": "edit", "service": word.split(":")[1]} if word.startswith("edit:") else {"action": word}
            out = graph.invoke(Command(resume=answer), config)
            print("report:", out["report"])
        elif mode == "show":
            snap = graph.get_state(config)
            print("next:", snap.next, "| interrupts:", len(snap.interrupts), "| decision:", snap.values.get("decision"))
        print("actions file:", actions.done)

main(sys.argv[1:])
```

The commands below were run in a fresh folder, each in its own Python process:

```text
$ python desk_cli.py start desk.db req-9 "checkout is failing with errors" actions.jsonl
paused: Run restart_service on checkout?
actions file: []

$ python desk_cli.py show desk.db req-9 actions.jsonl
next: ('gate',) | interrupts: 1 | decision: None
actions file: []

$ python desk_cli.py resume desk.db req-9 approve actions.jsonl
report: [req-9] executed: connections stuck after the pool was cut in v42 (restarted checkout) (attempts: 1)
actions file: [('checkout', 'req-9')]

$ python desk_cli.py resume desk.db req-9 approve actions.jsonl
report: [req-9] executed: connections stuck after the pool was cut in v42 (restarted checkout) (attempts: 1)
actions file: [('checkout', 'req-9')]

$ python desk_cli.py show desk.db req-9 actions.jsonl
next: () | interrupts: 0 | decision: executed
actions file: [('checkout', 'req-9')]

$ python -c "..."   (count the checkpoint rows with the sqlite3 module, print the actions file)
rows in checkpoints: 8 | threads: 1
actions.jsonl: {"service": "checkout", "key": "req-9"}
```

The first process ran to the question and exited; the actions file was empty. `show` from a second process saw `next: ('gate',)` and one pending interrupt, read from the database alone. The third process resumed, and the action was recorded once. The fourth process sent the same answer again and nothing new was recorded: a second answer to a finished thread is ignored, and even if it were not, the key would stop the duplicate. The checkpoint table held 8 rows for the one thread.

To run a single test while you work on it:

```text
$ python -m unittest test_desk.Desk.test_reject_runs_nothing -v
test_reject_runs_nothing (test_desk.Desk.test_reject_runs_nothing) ... ok

----------------------------------------------------------------------
Ran 1 test in 0.018s

OK
```

To see exactly which library versions a result came from, print them, as Program 5 does with `importlib.metadata`; a lesson, or a bug report, that does not say which versions it ran on cannot be reproduced. The LangSmith environment variables are deliberately absent from this project. Lesson 17 shows how to read the same runs locally, and the hosted service is described there from its documentation, not run here.

---

## 6. Going Deeper: Why the Design Looks Like This

**Fail closed, in three places.** The parser rejects what it does not understand (wall 1), the route sends everything uncertain to `report` (wall 2), and the gate rejects every answer except an exact `approve` or a valid `edit` (wall 3). A system that fails open has a hole exactly where the input is strange. The cost of failing closed is a human doing a task by hand, which is cheap next to a restart nobody approved.

**Two walls on the loop.** The counter `MAX_ATTEMPTS` ends the loop in the graph's own terms and produces a report that says what happened. The recursion limit (default 10,007 on this version, per the graph API page I opened on 2026-12-28) is a second wall that raises `GraphRecursionError` if a bug defeats the first. The test `test_recursion_limit_is_a_second_wall` passes `recursion_limit=3` to show the error type; it is a backstop, not a design: by the time it triggers, you have already paid for the calls. The mutant "no attempt cap" below shows the difference in practice.

**Split the node at the interrupt.** On resume the interrupted node starts again from its first line. `gate` therefore does nothing before `interrupt()` except read the state, and the action lives in `execute`. This is the single most common way to build an approval gate that approves nothing: a side effect placed above the `interrupt()` line runs once for the question and again for the answer.

**An idempotency key is not the checkpointer's job.** The checkpoint stops the graph from re-running a finished thread, but it cannot know about a second thread that carries the same request: a client that retries after a timeout starts a new thread. The key from the request is what makes that second submission harmless. The first version of this suite had no test for this, and the mutant that removed the key survived the "approve twice" test, because the graph itself ignores a second answer on a finished thread. The test `test_a_resubmitted_request_on_a_new_thread_does_not_restart_twice` was added after seeing that mutant survive. If the process were killed after the actuator ran but before the checkpoint was written, a resume would run `execute` again; the key is what protects that case too. I reasoned about that case but did not simulate a kill at that exact line.

**Redact by test, not by hope.** The tracer's redaction is a function, and a function is tested with inputs. Lab step 2 shows the first pattern leaking three shapes of secret that were never in its list. The better design is to avoid putting secrets into state at all: the request here is free text from a person, which is why it is redacted, but an API key belongs in an environment variable read by the tool, never in the graph state, where every checkpoint and every trace would copy it.

**A pause is an exception in the trace.** Program 8 showed it. When you later look at traces in any tool, count `GraphInterrupt` separately from real errors, or the error rate of an approval-heavy graph will always look bad.

**What this project does not cover, and how you would extend it.** A real model (the parser and gate tests stay valid; add recorded replies as fixtures, and judge quality with an evaluation dataset, a topic the LangSmith evaluation concepts page I opened describes, though I did not run it); `PostgresSaver` or an async saver (not run in this track); subgraphs, whose checkpoint and interrupt behaviour I did not test; real streaming to a client; authentication on the resume call, which matters because whoever can send `Command(resume=...)` can approve, so the endpoint that does it must check who the reviewer is; and a timeout on the pause, since a thread can wait for ever. Each is a promise you can write down and test the same way.

**A rubric for your own variant.** Replace the domain (a refund desk, a deploy desk, a data-access desk) and keep the structure. A complete submission has: a written list of promises; a graph with a router, a fan-out with a reducer, a loop with a counter, a gate and a separate action node; a parser with an allowlist; a checkpointer in a file; a tracer with a redaction test; at least one test per promise; a mutant run in which every mutant is killed (or a written reason why one survives); and a note of what was not tested.

---

## 7. Hands-On Lab: Break It on Purpose

**Goal:** prove the tests can fail, find what the redactor misses, and measure what a request costs in checkpoints. Put the project files in one folder; the lab scripts import them.

### Step 1: mutate the desk and watch the tests

```python
# lab1_mutants.py - break the desk on purpose, one line at a time, and see which tests notice.
# Each mutant is a copy of the project folder with one text replacement; the test file runs against the copy.
import glob, os, re, shutil, subprocess, sys, tempfile, time

MUTANTS = [
    ("skip the gate",            "desk_graph.py", 'return "gate"', 'return "execute"'),
    ("gate fails open",          "desk_graph.py", 'return Command(update={"decision": "rejected"}, goto="report")', 'return Command(goto="execute")'),
    ("no attempt cap",           "desk_graph.py", 'if state["attempts"] >= MAX_ATTEMPTS:', 'if False:'),
    ("any action parses",        "desk_model.py", 'name: Literal["restart_service"]', 'name: str'),
    ("no idempotency key",       "desk_tools.py", 'if any(r["key"] == key for r in self._all()):', 'if False:'),
    ("redaction does nothing",    "desk_trace.py", 'return SECRET.sub("<redacted>", value)', 'return value'),
    ("report echoes the request", "desk_graph.py", 'text = f"{decision}: {state.get(\'hypothesis\', \'no hypothesis\')} (attempts: {state.get(\'attempts\', 0)})"',
                                                 'text = f"{decision}: {state[\'request\']}"'),
]
here = os.path.dirname(os.path.abspath(__file__))
print(f"{'mutant':<28} {'result':<8} tests that failed")
for label, filename, old, new in MUTANTS:
    work = tempfile.mkdtemp()
    for f in glob.glob(os.path.join(here, "*.py")):
        shutil.copy(f, work)
    path = os.path.join(work, filename)
    text = open(path, encoding="utf-8").read()
    assert old in text, (label, "the line to change was not found")
    open(path, "w", encoding="utf-8", newline="\n").write(text.replace(old, new, 1))
    r = subprocess.run([sys.executable, "test_desk.py"], cwd=work, capture_output=True, text=True, encoding="utf-8", timeout=300)
    failed = sorted(re.findall(r"^(test_\w+) .*\.\.\. (?:FAIL|ERROR)$", r.stdout, re.M))
    print(f"{label:<28} {'KILLED' if failed else 'SURVIVED':<8} {len(failed)}: {', '.join(n[5:45] for n in failed[:3])}{' ...' if len(failed) > 3 else ''}")
    shutil.rmtree(work, ignore_errors=True)
```

**Output:**

```text
mutant                       result   tests that failed
skip the gate                KILLED   11: a_resubmitted_request_on_a_new_thread_do, an_answer_nobody_understands_fails_close, approve_runs_the_action_once_even_if_ans ...
gate fails open              KILLED   2: an_answer_nobody_understands_fails_close, reject_runs_nothing
no attempt cap               KILLED   2: an_action_outside_the_allowlist_never_re, loop_is_bounded_when_the_model_never_dec
any action parses            KILLED   1: an_action_outside_the_allowlist_never_re
no idempotency key           KILLED   2: a_resubmitted_request_on_a_new_thread_do, the_actuator_is_idempotent_by_key
redaction does nothing       KILLED   1: trace_and_report_do_not_carry_the_secret
report echoes the request    KILLED   1: trace_and_report_do_not_carry_the_secret
```

Each row copies the project to a temporary folder, changes **one line** and runs the suite there. All seven mutants were killed. Read them as a map from wall to test. Removing the gate (`skip the gate`) turns many tests red at once, because nearly everything about the pause depends on it. Making the gate fail open is caught only by the two tests that send an answer the desk should refuse, which is why those tests exist: the approve, reject and edit tests alone would not see it. Removing the attempt cap is caught by the loop test (and by the allowlist test, whose model also loops until the recursion limit). Removing the allowlist, the key and the redaction each lead to the test written for that wall, and a report that echoes the request is caught by the same test as the redaction. One thing about the first version of this lab: my first redaction mutant added an alternative to the pattern instead of replacing it, so the original still matched and the mutant **survived**. A surviving mutant can mean a weak test, or a mutation that did not change the behaviour; always read the mutant before blaming the test.

### Step 2: the redactor and the secrets it has never seen

```python
# Lab step 3: the redactor covers only the shapes it was written for. Try other shapes of secret, then widen the pattern.
import re
import desk_trace

SAMPLES = {"e-mail": "mail asha@example.com", "sk key": "key sk-abc123456", "github token": "token ghp_ABCDEF1234567890abcd",
           "phone": "call +49 170 1234567", "bearer": "Authorization: Bearer eyJhbGciOi.abc.def"}
def leaks(label):
    print(label)
    for name, text in SAMPLES.items():
        out = desk_trace.redact(text)
        secret = text.split()[-1] if name != "phone" else "1234567"
        print(f"  {name:<12} -> {out:<40} leaked: {secret in out}")

leaks("the pattern of desk_trace.py:")
desk_trace.SECRET = re.compile(desk_trace.SECRET.pattern + r"|ghp_[A-Za-z0-9]{10,}|\+\d[\d ]{6,}|Bearer\s+[\w.-]+")
leaks("after adding three shapes:")
```

**Output:**

```text
the pattern of desk_trace.py:
  e-mail       -> mail <redacted>                          leaked: False
  sk key       -> key <redacted>                           leaked: False
  github token -> token ghp_ABCDEF1234567890abcd           leaked: True
  phone        -> call +49 170 1234567                     leaked: True
  bearer       -> Authorization: Bearer eyJhbGciOi.abc.def leaked: True
after adding three shapes:
  e-mail       -> mail <redacted>                          leaked: False
  sk key       -> key <redacted>                           leaked: False
  github token -> token <redacted>                         leaked: False
  phone        -> call <redacted>                          leaked: False
  bearer       -> Authorization: <redacted>                leaked: False
```

The pattern from Program 4 caught the e-mail address and the `sk-` key and let a GitHub-style token, a phone number and a bearer header through unchanged (`leaked: True`). After three more alternatives are added, none leak. The lesson is not the pattern but the habit: keep a file of known secret shapes, assert on every one of them in the test, and add a shape to the file whenever a new kind of credential enters your system. A regular expression can only remove what its author imagined.

### Step 3: what the checkpoints of one request cost

```python
# Lab step 4: what the checkpoints of one request cost. The same request, with 0, 1 and 2 extra rounds of evidence.
import os, sqlite3, tempfile
from langgraph.checkpoint.sqlite import SqliteSaver
from desk_tools import Actuator
from desk_model import scripted
from desk_graph import build_graph

GOOD = '{"hypothesis":"connections stuck after v42","confident":true,"action":{"name":"restart_service","service":"checkout"}}'
def unsure(need): return '{"hypothesis":"not sure","confident":false,"need":"%s"}' % need
SCRIPTS = {"decides at once": [GOOD], "one more source": [unsure("deploys"), GOOD], "two bad replies first": ["oops", "oops", GOOD]}
print(f"{'script':<24} {'attempts':>8} {'checkpoints':>11} {'bytes':>8}")
for label, replies in SCRIPTS.items():
    db = os.path.join(tempfile.mkdtemp(), "d.db")
    with SqliteSaver.from_conn_string(db) as saver:
        graph = build_graph(scripted(*replies), Actuator(), saver)
        out = graph.invoke({"request": "checkout is failing", "request_id": "t"}, {"configurable": {"thread_id": "t"}})
    con = sqlite3.connect(db)
    n = con.execute("select count(*) from checkpoints").fetchone()[0]
    size = con.execute("select sum(length(checkpoint) + length(metadata)) from checkpoints").fetchone()[0]
    con.close()
    print(f"{label:<24} {out['attempts']:>8} {n:>11} {size:>8}")
```

**Output:**

```text
script                   attempts checkpoints    bytes
decides at once                 1           5     5459
one more source                 2           7     9470
two bad replies first           3           7     9041
```

The same request with three different scripts. A model that decides at once leaves 5 checkpoints; one extra source or two bad replies add 2 more. The bytes grow faster than the count, because **each checkpoint holds the whole state**, findings included: the checkpoints of the "one more source" thread together are roughly 1.7 times the bytes of the first, with one more finding in them. (The byte counts differ by a few dozen from run to run, since ids and timestamps are part of what is stored; the ratio is what to take away.) For a desk this is trivial, but the same shape with large documents in the state is how a checkpoint table grows quickly (lesson 15).

### Change one thing and predict

The loop stops after `MAX_ATTEMPTS = 3` model calls. **A scripted model that is never sure and always asks for `deploys` is given the incident. How many times does the `check` node run, and how many times does `assess` run?** Think about which sources are read before the model is asked, and what `after_assess` does with a `need` that is already in `checked`.

<details>
<summary>Answer</summary>

`check` runs 3 times and `assess` runs 3 times. The first fan-out reads logs and metrics (2 runs of `check`); the first reply asks for deploys, which are not yet read, so one more `Send` makes the third; from then on `deploys` is in `checked`, so the route no longer sends and returns to `assess` for attempts 2 and 3, and the cap ends it at report. Escalation happens with all the evidence read and a person asked to decide.

```python
# Change one thing and predict: a model that is never sure and always asks for the deploys. How many times does each node run?
import collections
from langgraph.checkpoint.memory import InMemorySaver
from desk_tools import Actuator
from desk_model import scripted
from desk_graph import build_graph

UNSURE = '{"hypothesis":"not sure","confident":false,"need":"deploys"}'
graph = build_graph(scripted(UNSURE, repeat_last=True), Actuator(), InMemorySaver())
counts = collections.Counter()
for ev in graph.stream({"request": "checkout is failing", "request_id": "t"}, {"configurable": {"thread_id": "t"}}, stream_mode="updates"):
    counts.update(ev.keys())
print(dict(counts))
```

**Output:**

```text
{'triage': 1, 'check': 3, 'assess': 3, 'report': 1}
```

</details>

### Stretch

Add a fourth service, `billing`, with its own logs, metrics and deploys, and a new promise: **a restart of `billing` always needs two different approvals**. Write the failing tests first (one approval is not enough, two are), then change the graph. Decide where the second answer comes from, what the state needs to remember between the two interrupts (lesson 16 on multiple interrupts and their order), and add a mutant that skips the second approval. There is no solution here.

### What you should have noticed

- Every promise became one or two tests, and the tests have sentence names, so a red test reads as the broken promise.
- Mutation is the check on the checks: seven one-line bugs, seven red suites, and one mutant that survived at first because it was a bad mutant.
- The model is the untrusted part: a parser with an allowlist stopped a `drop_database` proposal before any route, gate or tool could see it.
- Pausing, resuming from another process and answering twice all behaved as promised, because the checkpointer holds the pause and the key holds the action.
- A trace shows a pause as an error, and a redactor leaks every secret shape it was not written for.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A real model replaces the scripted one.</b></summary>

**Situation.** The team wants to connect a hosted model to `assess`.

**Question.** What do you re-run, and what is new?

**Answer.** Re-run the whole suite unchanged: the parser, route, gate and key tests do not depend on the model, only on the shape of its replies. Then collect real replies as fixtures (including the bad ones: prose around JSON, a wrong field, an unknown action) and add tests that feed them through `parse_decision`. What no test in this lesson can say is whether the diagnoses are good: that needs an evaluation set with expected outcomes and a measured pass rate, which the LangSmith evaluation concepts page describes and this lesson did not run. A pass is a suite that is green with fixtures from the real model; a fail is "the demo worked".
</details>

<details>
<summary><b>Checkpoint 2: A second dangerous action is added.</b></summary>

**Situation.** Someone adds `scale_deployment` next to `restart_service`.

**Question.** Which walls change, and which tests must exist before it ships?

**Answer.** All four. Wall 1: extend the `Literal` in `Action` (or make a union), so the parser accepts it and nothing else. Wall 3: the gate must show the new action and parameters to the reviewer, and the reply handling must stay closed for unknown answers. Wall 4: the actuator needs a key for it. Before shipping, write a test that it pauses before running, one that it runs once, one for reject, and add a mutant that removes its gate. A pass is that mutant being killed; a fail is a new tool that is reachable by a route that skips the gate, which the drawing (Program 9) would show as a new edge to `execute`.
</details>

<details>
<summary><b>Checkpoint 3: The worker dies while a request waits.</b></summary>

**Situation.** The process that holds the paused request is restarted, and a reviewer answers an hour later.

**Question.** What must be true for the answer to work, and what could still go wrong?

**Answer.** The checkpointer must be a database that outlives the process (a file here, which is what Program 7 and the CLI run proved: a new connection, graph and actuator finished the request), and the thread id must be known to the reviewer's tool. What could go wrong: the graph code changed between the question and the answer, so the resumed node is not the one that asked (lesson 16 showed a changed interrupt order sending an answer to the wrong question); the answer is delivered twice (the key and the finished-thread behaviour cover that); and nobody ever answers, which needs a timeout and an owner, neither of which this graph has. A pass is a drill you can run: start, kill, resume, check the actions file. I ran it with separate processes in Section 5; I did not kill a process at an arbitrary instruction.
</details>

---

## Key takeaways

- **When is a graph finished?** When each promise it makes has a test that fails when the promise is broken: eight promises, 17 tests, and seven one-line mutants that each turned the suite red.
- **Why treat the model's reply as untrusted?** Because the only safe input to a route or a tool is something you have parsed: a typed `Decision` with a `Literal` action stopped `drop_database` before the graph saw it, and a reply that was not JSON cost one counted attempt.
- **How do you bound a loop?** With a counter in the state that the router checks first (3 attempts here), and the recursion limit as a second wall that raises `GraphRecursionError` when a bug gets past the first.
- **Where does the side effect go relative to the interrupt?** In a node of its own after the gate, because the interrupted node starts again from its first line on resume; the gate fails closed on any answer it does not understand.
- **What makes the action safe to repeat?** A key from the request: a second submission on a new thread recorded nothing, and the checkpointer alone could not have prevented it.
- **How do you know the pause survives a restart?** Rebuild everything from the database file and finish the request: the test did it in one process with new objects, and the CLI did it across four processes.
- **What can a local trace tell you, and what must you watch?** The nodes, tools and model calls of a request (15 runs here), with the pause shown as a `GraphInterrupt` error and the secrets only as safe as the redaction test that covers them.
- **How do you find out whether your tests can fail?** Mutate the code: if a one-line bug leaves the suite green, the suite is missing a test (or the mutant is bad: read it first).

## Glossary: terms in one line

- **promise**: a plain sentence about the system that can be true or false and can be tested.
- **allowlist**: the short list of actions the parser accepts; anything else fails validation.
- **fan-out**: starting several parallel runs of a node with `Send`, whose results merge through a reducer.
- **attempt cap**: a counter in the state, checked by the router, that ends a loop in the graph's own terms.
- **gate**: the node that calls `interrupt()` to wait for a person, and decides where to go from the answer.
- **fail closed**: treating an input you do not understand as a refusal rather than as permission.
- **idempotency key**: an id sent with an action so that repeating the call has no further effect.
- **mutant**: a copy of the code with one deliberate bug, used to check that the tests can fail.
- **GraphInterrupt**: the exception that implements a pause; it appears as an error on the run in a trace.
- **scripted stand-in**: a fake chat model that replays fixed replies, used so that the tests are deterministic.

---

## Further Reading & Sources

All of these were opened for this track on 2026-12-28. The LangSmith pages describe a hosted product that I did not use.

- [Interrupts (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/interrupts) - `interrupt()` and `Command(resume=...)`, the rerun of the interrupted node, multiple interrupts and the rules for using them.
- [Persistence overview (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/persistence) - checkpointers, threads, checkpoints and what a store adds.
- [Checkpointers (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/checkpointers) - the checkpointer packages and the state snapshot fields.
- [Graph API overview (LangGraph docs)](https://docs.langchain.com/oss/python/langgraph/graph-api) - conditional edges, `Send`, `Command` and the recursion limit.
- [GRAPH_RECURSION_LIMIT (LangGraph error reference)](https://docs.langchain.com/oss/python/langgraph/errors/GRAPH_RECURSION_LIMIT) - the error behind the second wall and its fixes.
- [Observability concepts (LangSmith docs)](https://docs.langchain.com/langsmith/observability-concepts) - runs, traces and threads, as the hosted service describes them.
- [Mask inputs and outputs (LangSmith docs)](https://docs.langchain.com/langsmith/mask-inputs-outputs) - the hosted service's own options for hiding data, which complement the local redaction tested here.
- [Evaluation concepts (LangSmith docs)](https://docs.langchain.com/langsmith/evaluation-concepts) - datasets, evaluators and experiments, the tool for judging model quality that this project's tests cannot do.
- Related lessons: [LangSmith for Tracing and Debugging](../17-langsmith-for-tracing-and-debugging/README.md), [Human-in-the-Loop With LangGraph](../16-human-in-the-loop-with-langgraph/README.md) and, for the same ideas written from scratch without a framework, the [AI Agents capstone](../../10-ai-agents/17-capstone-project/README.md).

---

## Next

This is the last lesson of the LangChain and LangGraph track. Continue to **[When One Agent Is Not Enough](../../12-agent-orchestration-and-multi-agent-systems/00-when-one-agent-isnt-enough/README.md)**, the first lesson of the track on orchestrating several agents, where the graph of this project becomes one worker among many.
