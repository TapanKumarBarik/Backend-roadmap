# CrewAI

> **Prerequisites:** [The Orchestrator-Worker Pattern](../02-the-orchestrator-worker-pattern/README.md), [Sequential and Parallel Pipelines](../06-sequential-and-parallel-pipelines/README.md), and [Multi-Agent With LangGraph](../10-multi-agent-with-langgraph/README.md).
> **Difficulty**: Advanced | **Estimated Time**: 90m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of CrewAI:**
> **A crew is a loop that calls a model, so its cost is set by two things you can record: what each call carries and how many calls there are. Record the requests before you decide how to build the crew.** On CrewAI 1.15.56 the measured facts were these. The request for one agent and one task was 65 tokens, and only 22 of them were words I wrote. A 245-token backstory made the same request 304 tokens, and `allow_delegation=True` made it 444 by adding two tools of about 190 tokens each. In a sequential crew of four tasks each later task carried the earlier answers (72, 261, 442 and 623 tokens, 1,398 in all, against 288 with `context=[]`). A hierarchical crew took 6 model calls and 2,039 prompt tokens for work that a sequential crew did in 2 calls and 146 tokens. A guardrail that never passes cost 4 calls, and an agent that never finishes cost 26 calls at the default `max_iter`. And a Flow routed one case with 0 model calls.

---

After this lesson you can build, run and measure the three things CrewAI gives you, without a key: a **Crew** (agents, tasks and a process), a **Flow** (plain Python methods wired by `@start`, `@listen` and `@router` around a typed state) and the two loops the framework runs on your behalf (the task guardrail and the agent loop). You can read the exact request CrewAI sends to the model for one agent and one task (a system message of the form "You are role. backstory. Your personal goal is: goal", and a user message built from the task description and the expected output), and say how much of it is yours: **65 tokens in all, 22 of them mine, 43 the framework's**. You can show that a long backstory is paid on every call (**65 to 304 tokens** for a 245-token backstory), that delegation adds two tools (`delegate_work_to_coworker` and `ask_question_to_coworker`, **191 and 190 tokens**), and that in a sequential crew the default is for each task to receive the output of the tasks before it, so the fourth task's request was **623 tokens, against 72 with `context=[]`**. You can compare the sequential and the hierarchical process on the same two tasks (**2 calls and 146 tokens against 6 calls and 2,039 tokens**, with a scripted manager that takes the shortest path), count the calls a guardrail causes (**1, 3 and 4 calls** for a valid-first, valid-third and never-valid answer, with the default of 3 retries) and the calls an unfinished agent causes (**4 with `max_iter=3`, 26 at the default of 25**). And you can measure what a real small model does as the crew's LLM: **9 of 12** arithmetic tasks right for Qwen2.5-0.5B-Instruct and **10 of 12** for Qwen2.5-1.5B-Instruct, with no leftover "Thought:" text in any output. The code ran on **Python 3.12.14 with crewai 1.15.56 (and crewai-core 1.15.56), openai 2.54.0, pydantic 2.14.4 and tiktoken 0.14.0** for the crews, and on a second environment with torch 2.16.0 (CPU) and transformers 5.27.1 for the model server of Program 6, on 2026-12-29. No key, no hosted model, no paid call. Telemetry and tracing were switched off before the import (`CREWAI_DISABLE_TELEMETRY`, `OTEL_SDK_DISABLED`, `CREWAI_DISABLE_TRACKING` set to true, and `CREWAI_TRACING_ENABLED` set to false), and the crews were built with `tracing=False`.

## 1. The question this lesson answers

The earlier lessons of this track gave multi-agent systems names (orchestrator and workers, supervisor, swarm, pipeline) and Lesson 10 built them on LangGraph, where you write the graph yourself. CrewAI makes the opposite trade. You describe **who** the agents are (a role, a goal and a backstory), **what** the tasks are (a description and an expected output) and **how** they run (a process), and the framework builds the prompts, runs the loop, passes the outputs along and retries when a check fails. That is quick to start and it hides the three things this lesson opens: the text sent to the model, the number of model calls, and the way outputs move between tasks.

The question is: **when you build a system on CrewAI, what exactly goes to the model, how many calls does a run make, and which of its two layers (Crews and Flows) should hold the control flow?** Six things are measured: the request for one agent and one task, and what a backstory and delegation add to it (Program 1); what each task of a sequential crew receives (Program 2); the cost of the hierarchical process against the sequential one (Program 3); a Flow whose branching is plain Python and whose one model step is a crew (Program 4); the guardrail retry loop and the agent iteration loop (Program 5); and a crew whose model is a real small local model (Program 6).

A note on what is current and what I checked. I opened the CrewAI documentation this session (pages listed at the end) and ran version 1.15.56. Three things differ from what an earlier version of this lesson said or from what the documentation says. The earlier version priced a "ReAct scaffold" of about 220 tokens plus a backstory of 240 and 190 tokens for delegation as a fixed 650-token tax; the request I recorded has no such scaffold in its system message (the whole non-delegating request was 65 tokens), and the delegation cost is two tools of about 190 tokens each, about 380 together. The documentation page for agents gives `max_iter` a default of 20, but the installed code gives it a default of **25**, and the runs follow the code. And the documentation says a custom `LLM` takes a model name with a provider prefix and a base URL; with the `openai/` prefix the crews ran against a local server with the package **litellm not installed**, so on this version that path does not need it (the documentation lists LiteLLM as a fallback for providers without a native integration; I did not test that path).

One more note about method. A hosted model would add noise to every number above, so the crews in Programs 1 to 5 talk to a **stand-in server** I wrote: a small HTTP server on 127.0.0.1 that accepts the OpenAI chat-completions request shape, records every request body, and answers with whatever a scripted policy returns. It is not the provider and it does not run a model; it lets me count what CrewAI sends and how often. Program 6 swaps it for a server that puts a real Qwen model behind the same shape. Nothing in this lesson comes from a real company or incident.

---

## 2. Visual Mental Models

### Two layers, and who decides the next step

```mermaid
flowchart TD
    F["Flow: Python methods, typed state"] -- a step may run --> C["Crew: agents, tasks, a process"]
    C -- each task is one or more model calls --> M["Model"]
    F -- start, listen and router decide the branch --> F2["Next method"]
```

In a Flow the next step is chosen by code you wrote (a `@router` method returns a label, a `@listen` method runs when its label or its upstream method fires), and no model is asked. In a Crew the process decides: in `sequential` the tasks run in list order, in `hierarchical` a manager agent decides who does what. A Flow can call a crew from any step, which is the shape Program 4 builds.

### What a sequential crew sends, task by task

```mermaid
flowchart TD
    T1["Task 1 request: its own text"] --> A1["Answer 1"]
    A1 --> T2["Task 2 request: its text plus answer 1"]
    T2 --> A2["Answer 2"]
    A2 --> T3["Task 3 request: its text plus answers 1 and 2"]
```

By default each task receives the outputs of the tasks before it as context, so the request grows with the position in the list. Program 2 measures the growth, and `context=[...]` on a task replaces the default with exactly the tasks you name.

### The retry loop of a guardrail, and the loop of an agent

```mermaid
flowchart TD
    Ask["Agent answers the task"] --> Chk{"Guardrail: valid?"}
    Chk -- yes --> Done["Task output"]
    Chk -- no, retries left --> Fb["Ask again with the error text and the previous result"]
    Fb --> Ask
```

The guardrail loop adds one model call per failed check, up to `guardrail_max_retries` extra calls. Inside each answer the agent has its own loop: it may call tools several times, up to `max_iter` rounds, and then it is asked for a final answer without tools. Program 5 counts both.

---

## 3. Worked Example: Four Counts by Hand

This is a constructed example; the programs run it.

**The request.** One agent (role "Billing analyst", goal "Decide refunds", a six-token backstory) and one task ("Decide the refund for order O-77.", expected output "One sentence."). The system message is the role, the backstory and the goal in one sentence form; the user message is the task text, the expected output and two fixed instruction lines. Count the tokens of the words you supplied (22), count the whole request (65), and the difference (43) is the framework's wording. Make the backstory 245 tokens long and the request should grow by about 239, so about 304. Program 1 prints 65 and 304.

**A sequential crew of four tasks.** Each answer is 180 tokens long. Task 1 has no earlier task, so its request is its own text, 72 tokens. Task 2 carries answer 1, so about 72 + 180 plus a little framing, and task 3 carries two answers, task 4 three. By hand: 72, about 260, about 440, about 620, in all about 1,390. If each task only needs its own text, `context=[]` makes each request 72 and the total 288. Program 2 measures 72, 261, 442, 623 and a total of 1,398.

**Hierarchical against sequential.** Two tasks, one per specialist. In a sequential crew that is 2 calls, one per task. In a hierarchical crew the manager must be asked to pick a coworker (call), the coworker works (call), and the manager must be asked again to finish with the coworker's answer (call). That is at least 3 calls per task if the manager never wastes a turn, so at least 6 for two tasks, and each manager call carries the two delegation tools (about 380 tokens). Program 3 measures 6 calls.

**The retry arithmetic.** A guardrail with 3 retries can cause at most 4 calls for one task: the first answer and three retries. If it passes on the third attempt, 3 calls. An agent with `max_iter=3` that never stops calling its tool makes 3 tool rounds and then one more call that offers no tools and asks for a final answer, so 4 calls; with a default of 25, 26. Program 5 prints 1, 3, 4 and 4, 26.

---

## 4. Runnable Python Example: Six Programs

Programs 1 to 5 use the stand-in server and need no model download. Program 6 loads two local models behind the same server shape. Install into a virtual environment, never the system Python. On Windows set `PYTHONUTF8=1`: CrewAI's console output can raise an encoding error on the default Windows code page; I ran everything with it set.

```bash
python -m venv .venv
source .venv/bin/activate            # on Windows: .venv\Scripts\activate
pip install crewai tiktoken
pip install torch transformers       # Program 6 only
```

Two small files are shared by every program. The first is the stand-in server. It records each request body, and it counts `usage` with `tiktoken` (`cl100k_base`), which means the token counts below are counts of the text, not a figure reported by a model.

```python
# standin11.py: a local stand-in for an OpenAI-compatible server (POST /v1/chat/completions) on 127.0.0.1. It records every request body and answers with whatever a policy function returns.
# Not the provider: it follows the documented response shape of a chat completion. usage is counted with tiktoken (cl100k_base), not reported by a model.
import json, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import tiktoken
_enc = tiktoken.get_encoding("cl100k_base")
def count(msgs): return sum(len(_enc.encode(str(m.get("content") or ""))) + 4 for m in msgs)
class StandIn:
    def __init__(self, policy):
        self.policy, self.requests, self.lock = policy, [], threading.Lock(); outer = self
        class H(BaseHTTPRequestHandler):
            def log_message(self, *a): pass
            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"]))); 
                with outer.lock: outer.requests.append(body); n = len(outer.requests)
                msg = outer.policy(body, n)                                              # a dict: {"content": ...} or {"content": None, "tool_calls": [...]}
                prompt = count(body["messages"]); out = len(_enc.encode(str(msg.get("content") or "")))
                reply = {"id": f"stand-in-{n}", "object": "chat.completion", "created": int(time.time()), "model": body.get("model", "stand-in"),
                         "choices": [{"index": 0, "message": {"role": "assistant", **msg}, "finish_reason": "tool_calls" if msg.get("tool_calls") else "stop"}],
                         "usage": {"prompt_tokens": prompt, "completion_tokens": out, "total_tokens": prompt + out}}
                data = json.dumps(reply).encode(); self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), H); self.port = self.server.server_address[1]
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
    def __enter__(self): self.thread.start(); return self
    def __exit__(self, *a): self.server.shutdown(); self.server.server_close()
    @property
    def url(self): return f"http://127.0.0.1:{self.port}/v1"
```

The second is the setup: it switches telemetry and tracing off **before** `crewai` is imported, defines the LLM that points at the stand-in (the key is the placeholder string `not-a-real-key`, which the stand-in ignores), and defines the helper that counts the tokens of a recorded request, messages plus the tool schemas when there are any.

```python
# hdr11.py: shared setup for the CrewAI programs. Telemetry and tracing are switched off BEFORE crewai is imported.
import os
for k in ("CREWAI_DISABLE_TELEMETRY", "OTEL_SDK_DISABLED", "CREWAI_DISABLE_TRACKING"): os.environ[k] = "true"
os.environ["CREWAI_TRACING_ENABLED"] = "false"
import warnings, logging; warnings.simplefilter("ignore"); logging.disable(logging.WARNING)
import importlib.metadata as md, json
import tiktoken
from crewai import Agent, Task, Crew, LLM, Process
from standin11 import StandIn
enc = tiktoken.get_encoding("cl100k_base"); T = lambda s: len(enc.encode(s))
def llm_for(s): return LLM(model="openai/stand-in", base_url=s.url, api_key="not-a-real-key", temperature=0)      # a placeholder string, not a key: the stand-in ignores it
def final(text): return {"content": "Thought: I now can give a great answer\nFinal Answer: " + text}
def req_tokens(r): return sum(T(str(m.get("content") or "")) for m in r["messages"]) + (T(json.dumps(r["tools"])) if r.get("tools") else 0)
```

### Program 1: what CrewAI sends for one agent and one task

The program builds one agent and one task, runs the crew against the stand-in, and prints the two messages that arrived, then the token count of the request split into the words I supplied and the rest. Then it changes one thing at a time: a long backstory (the same sentence seven times), and `allow_delegation=True` with a second agent present as a possible coworker.

```python
# Program 1 (lesson 11): what CrewAI actually sends to the model for one agent and one task. A local stand-in records the request. Token counts: tiktoken cl100k_base.
from hdr11 import *
print("crewai", md.version("crewai"), "| openai SDK", md.version("openai"), "| python", __import__("sys").version.split()[0])
ROLE, GOAL, TASK, EXPECTED = "Billing analyst", "Decide refunds", "Decide the refund for order O-77.", "One sentence."
SHORT = "You know the refund policy."
LONG = " ".join(["You are a careful senior analyst with ten years in billing, and you always check the policy window, the delivery date, the amount and the customer history before you decide anything."] * 7)
def run(backstory, delegation=False, tools=None):
    with StandIn(lambda b, n: final("Deny: delivered 45 days ago.")) as s:
        llm = llm_for(s)
        a = Agent(role=ROLE, goal=GOAL, backstory=backstory, llm=llm, allow_delegation=delegation, tools=tools or [])
        b = Agent(role="Policy analyst", goal="State the policy", backstory="You know the policy.", llm=llm)          # a coworker, so delegation has someone to delegate to
        Crew(agents=[a, b] if delegation else [a], tasks=[Task(description=TASK, expected_output=EXPECTED, agent=a)], verbose=False, tracing=False).kickoff()
        return s.requests[0]
r = run(SHORT)
for m in r["messages"]: print(f"[{m['role']}]\n{m['content']}\n")
mine = ROLE + GOAL + SHORT + TASK + EXPECTED; total = req_tokens(r)
print(f"request keys: {list(r.keys())}")
print(f"tokens: whole request {total} | the words I supplied {T(mine)} | CrewAI's own scaffolding {total - T(mine)}")
print(f"{'case':<46} {'prompt tokens':>14}")
for label, kw in ((f"short backstory ({T(SHORT)} tokens)", dict(backstory=SHORT)), (f"long backstory ({T(LONG)} tokens)", dict(backstory=LONG)), ("short backstory + allow_delegation=True", dict(backstory=SHORT, delegation=True))):
    print(f"{label:<46} {req_tokens(run(**kw)):>14}")
```

```text
crewai 1.15.56 | openai SDK 2.54.0 | python 3.12.14
[system]
You are Billing analyst. You know the refund policy.
Your personal goal is: Decide refunds

[user]

Current Task: Decide the refund for order O-77.

This is the expected criteria for your final answer: One sentence.
you MUST return the actual complete content as the final answer, not a summary.

Provide your complete response:

request keys: ['messages', 'model', 'stop', 'temperature']
tokens: whole request 65 | the words I supplied 22 | CrewAI's own scaffolding 43
case                                            prompt tokens
short backstory (6 tokens)                                 65
long backstory (245 tokens)                               304
short backstory + allow_delegation=True                   444
```

The system message is exactly the role, the backstory and the goal in one fixed form. The user message is the task description, the expected output and two lines of instruction (the one about returning "the actual complete content as the final answer, not a summary" is the framework's). The request body has four keys: `messages`, `model`, `stop` and `temperature`; no tools, because the agent has none. Of 65 tokens, 22 were words I supplied and **43 were the framework's**, which is small. The two changes are where the cost is. A backstory of 245 tokens made the request **304**, and since the backstory sits in the system message it is sent again on every call the agent makes, so a long persona is a per-call price and not a one-time one. With delegation switched on the request became **444 tokens**, with no change to any text I wrote: the difference is the two coworker tools that CrewAI adds to the request (Lab step 1 prints them). The earlier version of this lesson charged a fixed 220 tokens of "ReAct scaffold" on top; this request has none in the system message. That is the result for this version, with a stand-in that accepts tool calls natively; I did not test a model that has no tool-calling support, where CrewAI may use a different prompt, and I did not read the library source for it.

### Program 2: what a later task in a sequential crew receives

Four agents, four tasks in a `Process.sequential` crew, each scripted answer about 180 tokens (18 sentences of 10 tokens). The program records the request of every task and prints its token count, once with the default context and once with `context=[]` on every task. It also prints the start and the end of the last user message of task 3.

```python
# Program 2 (lesson 11): a sequential crew of four tasks. What does each later task's request contain, and what does it cost? Each scripted answer is about 180 tokens.
from hdr11 import *
print("crewai", md.version("crewai"))
ANSWER = " ".join(f"finding{i} about the order and the policy window." for i in range(18))                       # about 180 tokens
def crew_run(isolated):
    with StandIn(lambda b, n: final(ANSWER)) as s:
        llm = llm_for(s); agents = [Agent(role=f"Specialist {i}", goal="Do one step", backstory="You do one step well.", llm=llm) for i in range(4)]
        tasks = []
        for i, a in enumerate(agents):
            tasks.append(Task(description=f"Step {i + 1} of the refund review for order O-77.", expected_output="A short report.", agent=a, **({"context": []} if isolated else {})))
        Crew(agents=agents, tasks=tasks, process=Process.sequential, verbose=False, tracing=False).kickoff()
        return [req_tokens(r) for r in s.requests], s.requests
print(f"answer length: {T(ANSWER)} tokens")
default, reqs = crew_run(False); iso, _ = crew_run(True)
print(f"{'task':<6} {'default context':>16} {'context=[]':>12}")
for i, (d, k) in enumerate(zip(default, iso), 1): print(f"{i:<6} {d:>16} {k:>12}")
print(f"{'total':<6} {sum(default):>16} {sum(iso):>12}")
print("--- the last user message of task 3, with the middle cut out:")
u = reqs[2]["messages"][-1]["content"]; print(u[:210].replace("\n", " | ") + " ... " + u[-120:].replace("\n", " | "))
```

```text
crewai 1.15.56
answer length: 180 tokens
task    default context   context=[]
1                    72           72
2                   261           72
3                   442           72
4                   623           72
total              1398          288
--- the last user message of task 3, with the middle cut out:
 | Current Task: Step 3 of the refund review for order O-77. |  | This is the expected criteria for your final answer: A short report. | you MUST return the actual complete content as the final answer, not a summary. |  |  ... about the order and the policy window. finding17 about the order and the policy window. |  | Provide your complete response:
```

With the default each request carried **everything the earlier tasks had produced**: 72, 261, 442 and 623 tokens, 1,398 in all. With `context=[]` every request was 72 and the total 288, a factor of 4.9 for this crew. The printed end of the user message shows the earlier answers (the text `finding17 about the order and the policy window.`) placed before the closing line "Provide your complete response:". The growth is linear in the position of the task and in the length of the answers, so a crew of ten tasks with long answers pays quadratically in total: the total over n tasks of answers of length L is about n(n-1)/2 times L, plus n times the base. The point is not that the default is wrong, since a report-writing task needs the research before it. The point is that it is a default, that it is on for every task, and that `context=[...]` is the control.

### Program 3: the same two tasks, sequential and hierarchical

Two specialists, "Policy analyst" and "Orders analyst", and two tasks. The sequential crew assigns each task to its specialist. The hierarchical crew passes the tasks with no agent and a `manager_agent` (a "Team lead" with `allow_delegation=True`), which CrewAI uses to decide who works on what. The scripted policy plays the manager in the shortest possible way: it delegates to the right coworker, and when the coworker's answer returns it finishes with that answer. A real manager model could do worse (ask a question first, delegate twice, rewrite the answer), so the numbers below are a **floor** for this process, not an average.

```python
# Program 3 (lesson 11): the same two tasks run as a sequential crew and as a hierarchical crew with a manager agent that delegates. Calls and prompt tokens. All answers scripted; the manager follows a fixed rule.
from hdr11 import *
print("crewai", md.version("crewai"))
def policy(body, n):
    names = [x["function"]["name"] for x in body.get("tools", [])]; last = body["messages"][-1]
    if "delegate_work_to_coworker" not in names: return final("OK: " + ("30 day window." if "policy" in body["messages"][-1]["content"].lower() else "delivered 45 days ago."))      # a worker
    if last["role"] == "tool": return {"content": "Final Answer: " + str(last["content"])}                                                                                        # the manager, after a delegation came back
    who = "Policy analyst" if "policy" in last["content"].lower() else "Orders analyst"                                                                                         # the manager delegates
    return {"content": None, "tool_calls": [{"id": f"call_{n}", "type": "function", "function": {"name": "delegate_work_to_coworker", "arguments": json.dumps({"task": last["content"].split("Current Task:")[1].split("\n")[0].strip(), "context": "order O-77", "coworker": who})}}]}
def run(mode):
    with StandIn(policy) as s:
        llm = llm_for(s)
        pol = Agent(role="Policy analyst", goal="State the policy", backstory="You know the policy.", llm=llm); orders = Agent(role="Orders analyst", goal="Report order facts", backstory="You know the orders.", llm=llm)
        if mode == "sequential":
            tasks = [Task(description="Look up the refund policy window.", expected_output="One sentence.", agent=pol), Task(description="Look up the delivery date of order O-77.", expected_output="One sentence.", agent=orders)]
            crew = Crew(agents=[pol, orders], tasks=tasks, process=Process.sequential, verbose=False, tracing=False)
        else:
            tasks = [Task(description="Look up the refund policy window.", expected_output="One sentence."), Task(description="Look up the delivery date of order O-77.", expected_output="One sentence.")]
            mgr = Agent(role="Team lead", goal="Get both facts", backstory="You lead the team.", llm=llm, allow_delegation=True)
            crew = Crew(agents=[pol, orders], tasks=tasks, process=Process.hierarchical, manager_agent=mgr, verbose=False, tracing=False)
        out = crew.kickoff(); roles = [r["messages"][0]["content"].split(".")[0].replace("You are ", "") for r in s.requests]
        return len(s.requests), sum(req_tokens(r) for r in s.requests), roles, out.raw
print(f"{'process':<14} {'model calls':>12} {'prompt tokens':>14}  who was called, in order")
for mode in ("sequential", "hierarchical"):
    calls, toks, roles, raw = run(mode); print(f"{mode:<14} {calls:>12} {toks:>14}  {' > '.join(roles)}")
```

```text
crewai 1.15.56
process         model calls  prompt tokens  who was called, in order
sequential                2            146  Policy analyst > Orders analyst
hierarchical              6           2039  Team lead > Policy analyst > Team lead > Team lead > Orders analyst > Team lead
```

The sequential crew made **2 calls** and sent **146 prompt tokens**. The hierarchical crew made **6 calls** and sent **2,039**: Team lead, Policy analyst, Team lead, Team lead, Orders analyst, Team lead. That is three calls per task (the manager picks, the worker works, the manager closes), and the manager's calls are the large ones because they carry the two delegation tools. The ratio of prompt tokens (about 14 to 1) is larger than the ratio of calls (3 to 1) for that reason. The documentation says the hierarchical process needs a `manager_llm` or a `manager_agent`; what it buys is that the choice of who does what is made at run time. What it costs is visible here, and it rises with every extra turn a real manager takes. When the order of the work is known in advance, as it is here, the sequential process makes the same calls with none of that.

### Program 4: a Flow with one model step

A Flow is a class with methods. `@start()` marks where it begins, `@router(upstream)` returns a label (here a `Literal` of two strings), `@listen("label")` runs when that label is returned, and the state is a Pydantic model shared by the steps. The flow below loads an order, **decides the branch in plain Python** (within 30 days of delivery or not), approves within the window with no model, and outside the window runs a one-agent crew that writes the customer message. It runs twice, with 45 and with 10 days, and the stand-in counts the model calls.

```python
# Program 4 (lesson 11): a Flow. Plain Python methods wired with @start, @listen and @router, a typed Pydantic state, and ONE step that runs a crew. The deterministic steps make no model call.
from hdr11 import *
from typing import Literal
from pydantic import BaseModel
from crewai.flow.flow import Flow, listen, router, start
print("crewai", md.version("crewai"))
class RefundState(BaseModel):
    order_id: str = ""
    days_since_delivery: int = 0
    route: str = ""
    decision: str = ""
    trace: list[str] = []
def make_flow(llm):
    class RefundFlow(Flow[RefundState]):
        @start()
        def load_order(self):                                              # plain code: no model call
            self.state.order_id = "O-77"; self.state.trace.append("load_order")      # days_since_delivery comes in through kickoff(inputs=...)
        @router(load_order)
        def classify(self) -> Literal["within_window", "outside_window"]:  # plain code decides the branch
            self.state.trace.append("classify"); return "within_window" if self.state.days_since_delivery <= 30 else "outside_window"
        @listen("within_window")
        def approve(self): self.state.decision = "approved"; self.state.trace.append("approve")
        @listen("outside_window")
        def explain(self):                                                 # only this step uses a model: a one-agent crew writes the customer message
            a = Agent(role="Support writer", goal="Write a short customer message", backstory="You write polite notes.", llm=llm)
            t = Task(description=f"Tell the customer that order {self.state.order_id} is outside the refund window ({self.state.days_since_delivery} days).", expected_output="Two sentences.", agent=a)
            self.state.decision = Crew(agents=[a], tasks=[t], verbose=False, tracing=False).kickoff().raw; self.state.trace.append("explain (crew)")
    return RefundFlow()
for days in (45, 10):
    with StandIn(lambda b, n: final("Sorry, order O-77 is past the 30 day refund window. A person can review it if you reply.")) as s:
        flow = make_flow(llm_for(s)); flow.suppress_flow_events = True
        flow.kickoff(inputs={"days_since_delivery": days})
        print(f"days={days:<3} trace={flow.state.trace} | model calls={len(s.requests)} | decision={flow.state.decision!r}")
```

```text
crewai 1.15.56
days=45  trace=['load_order', 'classify', 'explain (crew)'] | model calls=1 | decision='Sorry, order O-77 is past the 30 day refund window. A person can review it if you reply.'
days=10  trace=['load_order', 'classify', 'approve'] | model calls=0 | decision='approved'
```

For 45 days the trace is `load_order`, `classify`, `explain (crew)` and the stand-in saw **1 model call**. For 10 days the trace is `load_order`, `classify`, `approve` and the stand-in saw **0 calls**: the branch and the decision were ordinary code. The input `days_since_delivery` entered through `kickoff(inputs=...)` and was a field of the typed state. This is the property the Flow layer is for: control flow that is **decidable without asking a model is code, and runs the same every time**, and the model is used in the one step that needs prose. The documentation also describes `and_` and `or_` joins and state persistence; I did not run them. I did not time the router, so the older claim that branching takes under a millisecond is not repeated here (what is measured is that it makes no model call).

### Program 5: the two loops the framework runs for you

Part (a): a task with a **guardrail**, a function that takes the task output and returns `(True, output)` or `(False, "error text")`. The guardrail below requires a digit in the answer. The scripted model gives a valid answer on the first call, on the third call, or never. Part (b): an agent with one tool whose scripted model **always** calls the tool again with a new argument (so it is never a repeat) and answers in text only when no tools are offered. This is an agent that never finishes. It is run with `max_iter=3` and with the default. The first line prints the two defaults as installed.

```python
# Program 5 (lesson 11): the two loops CrewAI runs for you. (a) A task guardrail: a function checks the output and the agent is asked again, up to guardrail_max_retries times.
# (b) The agent loop: an agent that keeps calling a tool and never gives a final answer runs until max_iter. A scripted stand-in plays the model. Calls are counted at the stand-in.
from hdr11 import *
from crewai.tools import tool
print("crewai", md.version("crewai"), "| Agent.max_iter default:", Agent.model_fields["max_iter"].default, "| Task.guardrail_max_retries default:", Task.model_fields["guardrail_max_retries"].default)
def has_amount(result):                                                    # the guardrail: the answer must contain a refund amount in digits
    ok = any(ch.isdigit() for ch in result.raw); return (True, result) if ok else (False, "The answer must state the refund amount in digits.")
def guard_run(good_on_call):
    def policy(body, n): return final("The refund is 450." if n >= good_on_call else "The refund is approved.")
    with StandIn(policy) as s:
        llm = llm_for(s); a = Agent(role="Billing analyst", goal="Decide refunds", backstory="You know the policy.", llm=llm)
        t = Task(description="State the refund for order O-77.", expected_output="One sentence.", agent=a, guardrail=has_amount, guardrail_max_retries=3)
        try: out = Crew(agents=[a], tasks=[t], verbose=False, tracing=False).kickoff(); res = repr(out.raw)
        except Exception as e: res = f"{type(e).__name__}: {str(e)[:90]}"
        return len(s.requests), res, s.requests
print("--- (a) guardrail")
for label, good in (("valid on the 1st call", 1), ("valid on the 3rd call", 3), ("never valid", 99)):
    n, res, reqs = guard_run(good); print(f"{label:<24} model calls: {n} | result: {res}")
print("the feedback the agent received on retry (last user message of the 2nd request, cut):")
print("   ", guard_run(3)[2][1]["messages"][-1]["content"][-160:].replace("\n", " | "))
print("--- (b) an agent that never finishes")
@tool("lookup_order")
def lookup_order(order_id: str) -> str:
    """Look up an order in a tiny local table."""
    return "status: unknown, try again"
def loop_run(max_iter):
    def policy(b, n):                                                      # always call the tool, with a different argument each time (so it is not a repeat); answer in text only if no tools are offered
        if not b.get("tools"): return {"content": "Best effort: the status could not be found."}
        return {"content": None, "tool_calls": [{"id": f"call_{n}", "type": "function", "function": {"name": "lookup_order", "arguments": json.dumps({"order_id": f"O-{n}"})}}]}
    with StandIn(policy) as s:
        llm = llm_for(s); a = Agent(role="Billing analyst", goal="Decide refunds", backstory="You know the policy.", llm=llm, tools=[lookup_order], **({"max_iter": max_iter} if max_iter else {}))
        t = Task(description="Find the status of order O-77.", expected_output="One sentence.", agent=a)
        try: out = Crew(agents=[a], tasks=[t], verbose=False, tracing=False).kickoff(); res = repr(out.raw)[:70]
        except Exception as e: res = f"{type(e).__name__}: {str(e)[:70]}"
        return len(s.requests), res, [bool(r.get('tools')) for r in s.requests]
for label, mi in (("max_iter=3", 3), ("max_iter=default", None)):
    n, res, with_tools = loop_run(mi); print(f"{label:<18} model calls: {n:>3} | calls that offered tools: {sum(with_tools)} | result: {res}")
```

```text
crewai 1.15.56 | Agent.max_iter default: 25 | Task.guardrail_max_retries default: 3
--- (a) guardrail
valid on the 1st call    model calls: 1 | result: 'The refund is 450.'
valid on the 3rd call    model calls: 3 | result: 'The refund is 450.'
never valid              model calls: 4 | result: Exception: Task failed guardrail validation after 3 retries. Last error: The answer must state the re
the feedback the agent received on retry (last user message of the 2nd request, cut):
    fund amount in digits. |  |  | ### Previous result: | The refund is approved. |  |  | Try again, making sure to address the validation error. |  | Provide your complete response:
--- (b) an agent that never finishes
max_iter=3         model calls:   4 | calls that offered tools: 3 | result: 'Best effort: the status could not be found.'
max_iter=default   model calls:  26 | calls that offered tools: 25 | result: 'Best effort: the status could not be found.'
```

The defaults as installed: `Agent.max_iter` is **25** and `Task.guardrail_max_retries` is **3**. Part (a): valid on the first call cost 1 model call, valid on the third cost 3, and never valid cost **4** (the first try plus three retries) and ended with an exception whose text starts "Task failed guardrail validation after 3 retries". The retry request shows how the feedback arrives: the last user message ends with the error text, a heading "Previous result" with the rejected answer, and a line asking to try again while addressing the validation error. So a retry is a full new call whose input contains the previous output, and its price grows with the answer. Part (b): with `max_iter=3` the agent made **4 calls**, three that offered the tool and a last one with no tools, which is where the scripted model gave its best-effort text; with the default it made **26**. That last call without tools is the framework's way of forcing an answer when the budget is spent. With a real model a loop like this ends differently (a model usually stops calling the tool after a repeated result), so 26 is the ceiling that the default allows, and not a prediction. The ceiling is the thing to know, because every one of those calls carries the system message of Program 1.

### Program 6: a real small model as the crew's LLM

To see a crew with a model that really answers, a second server (below) loads a local Qwen model with `transformers` on the CPU, decodes greedily, and speaks the same chat-completions shape; the crew's `LLM` points at it. There are 12 constructed arithmetic tasks (four additions, four subtractions, four multiplications), each run as its own one-agent crew with `max_iter=3`, and a task counts as right when the true number appears in the crew's final output. It also counts outputs that still contain `Thought:` or `Final Answer` text, which would mean the parsing layer leaked its format. The questions were fixed before running and not changed afterwards.

```python
# realserver11.py: serve a REAL local model (transformers, CPU, greedy) over the OpenAI chat-completions shape on 127.0.0.1, so that CrewAI can use it as its LLM. usage: python realserver11.py MODEL PORT
# Not the provider's API: the same request and response shape, a Qwen model behind it. Stop sequences from the request are applied by cutting the text. Runs until killed.
import json, os, sys, time
os.environ["HF_HUB_OFFLINE"] = "1"
import torch
from http.server import BaseHTTPRequestHandler, HTTPServer
from transformers import AutoModelForCausalLM, AutoTokenizer
torch.set_num_threads(4)
name, port = sys.argv[1], int(sys.argv[2])
tok = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        ids = tok.apply_chat_template([{"role": m["role"], "content": str(m.get("content") or "")} for m in body["messages"]], add_generation_prompt=True, return_tensors="pt", return_dict=True)
        with torch.no_grad(): out = model.generate(**ids, max_new_tokens=int(body.get("max_tokens") or 200), do_sample=False)
        text = tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True)
        for st in body.get("stop") or []: text = text.split(st)[0]
        n_in, n_out = ids["input_ids"].shape[1], out.shape[1] - ids["input_ids"].shape[1]
        reply = {"id": "real-1", "object": "chat.completion", "created": int(time.time()), "model": name, "choices": [{"index": 0, "message": {"role": "assistant", "content": text}, "finish_reason": "stop"}], "usage": {"prompt_tokens": n_in, "completion_tokens": n_out, "total_tokens": n_in + n_out}}
        data = json.dumps(reply).encode(); self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)
print("serving", name, "on", port, flush=True); HTTPServer(("127.0.0.1", port), H).serve_forever()
```

```python
# Program 6 (lesson 11): a CrewAI crew whose LLM is a REAL small model, served locally over the chat-completions shape (realserver11.py). 12 constructed arithmetic tasks, one crew each, greedy decoding.
# Success = the right number appears in the crew's final output. usage: python p11_6.py PORT MODEL_LABEL
import sys, time, random
from hdr11 import *
port, label = int(sys.argv[1]), sys.argv[2]
rng = random.Random(3); ITEMS = []
for kind in ("add", "sub", "mul"):
    for _ in range(4):
        a, b = (rng.randint(100, 999), rng.randint(100, 999)) if kind == "add" else (rng.randint(500, 999), rng.randint(100, 499)) if kind == "sub" else (rng.randint(12, 49), rng.randint(3, 9))
        ITEMS.append((f"What is {a} {'+' if kind == 'add' else '-' if kind == 'sub' else '*'} {b}?", a + b if kind == "add" else a - b if kind == "sub" else a * b))
llm = LLM(model="openai/local-model", base_url=f"http://127.0.0.1:{port}/v1", api_key="not-a-real-key", temperature=0, max_tokens=120)
print("crewai", md.version("crewai"), "| model behind the local server:", label)
ok = artefacts = 0; t0 = time.perf_counter(); rows = []
for q, truth in ITEMS:
    a = Agent(role="Calculator", goal="Answer arithmetic questions exactly", backstory="You compute carefully.", llm=llm, max_iter=3)
    t = Task(description=q, expected_output="Only the number.", agent=a)
    try: raw = Crew(agents=[a], tasks=[t], verbose=False, tracing=False).kickoff().raw
    except Exception as e: raw = f"<{type(e).__name__}>"
    good = str(truth) in raw.replace(",", ""); ok += good; artefacts += ("Thought:" in raw or "Final Answer" in raw); rows.append((q, truth, raw.replace("\n", " ")[:60], good))
print(f"right {ok}/{len(ITEMS)} | outputs that still contain 'Thought:' or 'Final Answer' text: {artefacts} | {time.perf_counter()-t0:.0f} s for {len(ITEMS)} crews")
for q, truth, raw, good in rows[:12]: print(f"   {'ok ' if good else 'BAD'} {q:<20} truth={truth:<6} output={raw!r}")
```

```text
crewai 1.15.56 | model behind the local server: Qwen/Qwen2.5-0.5B-Instruct
right 9/12 | outputs that still contain 'Thought:' or 'Final Answer' text: 0 | 13 s for 12 crews
   ok  What is 343 + 706?   truth=1049   output='343 + 706 = 1049'
   ok  What is 657 + 233?   truth=890    output='657 + 233 = 890'
   BAD What is 478 + 718?   truth=1196   output='478 + 718 = 1206'
   ok  What is 585 + 740?   truth=1325   output='585 + 740 = 1325'
   ok  What is 797 - 133?   truth=664    output='797 - 133 = 664'
   BAD What is 810 - 106?   truth=704    output='804'
   ok  What is 965 - 340?   truth=625    output='965 - 340 = 625'
   ok  What is 632 - 382?   truth=250    output='632 - 382 = 250'
   BAD What is 26 * 4?      truth=104    output='84'
   ok  What is 42 * 7?      truth=294    output='42 * 7 = 294'
   ok  What is 47 * 6?      truth=282    output='282'
   ok  What is 37 * 8?      truth=296    output='37 * 8 = 296'

crewai 1.15.56 | model behind the local server: Qwen/Qwen2.5-1.5B-Instruct
right 10/12 | outputs that still contain 'Thought:' or 'Final Answer' text: 0 | 18 s for 12 crews
   ok  What is 343 + 706?   truth=1049   output='1049'
   ok  What is 657 + 233?   truth=890    output='890'
   BAD What is 478 + 718?   truth=1196   output='1206'
   ok  What is 585 + 740?   truth=1325   output='1325'
   ok  What is 797 - 133?   truth=664    output='664'
   ok  What is 810 - 106?   truth=704    output='704'
   ok  What is 965 - 340?   truth=625    output='625'
   ok  What is 632 - 382?   truth=250    output='250'
   ok  What is 26 * 4?      truth=104    output='104'
   ok  What is 42 * 7?      truth=294    output='294'
   ok  What is 47 * 6?      truth=282    output='282'
   BAD What is 37 * 8?      truth=296    output='304'
```

Qwen2.5-0.5B-Instruct got **9 of 12** right in 13 seconds for the 12 crews, and Qwen2.5-1.5B-Instruct got **10 of 12** in 18 seconds, and in neither run did any output contain `Thought:` or `Final Answer`. The crew machinery worked with a real model: a role, a goal and a task description went in, and an answer came out that the framework returned as the result. The wrong answers are the model's arithmetic (both got 478 + 718 wrong, as 1206; the 0.5B model also gave 804 for 810 - 106 and 84 for 26 * 4; the 1.5B gave 304 for 37 * 8), and a crew does not repair them. This matters for what a crew is: it **organises** calls to a model, and it does not make the model better at the task. Another thing to notice is the format of the answers: the 0.5B model sometimes echoes the question (`343 + 706 = 1049`) and the 1.5B model returned only the number, though the task's expected output said "Only the number."; a downstream step that expects a number needs a parser, a guardrail like the one in Program 5, or a typed output. These are 12 questions and two models of one family; the figures are not a ranking of anything.

---

## 5. Practical CLI Workflows: Inspecting a CrewAI Setup from a Terminal

### Step 1: print the versions you are running

```bash
crewai version
python -c "import importlib.metadata as md; [print(p, md.version(p)) for p in ('crewai','crewai-core','openai','pydantic','tiktoken')]
try: md.version('litellm')
except Exception as e: print('litellm:', type(e).__name__)"
```

```text
crewai version: 1.15.56
crewai 1.15.56
crewai-core 1.15.56
openai 2.54.0
pydantic 2.14.4
tiktoken 0.14.0
litellm: PackageNotFoundError
```

The prompts CrewAI builds change between releases, so the version belongs in every bug report and every cost figure. The last line records that `litellm` was absent from this environment while the crews ran.

### Step 2: read the defaults from the installed code, not from a page

```bash
python - <<'EOF'
import warnings; warnings.simplefilter("ignore")
from crewai import Agent, Task, Crew
for cls, keys in ((Agent, ("allow_delegation", "max_iter", "max_retry_limit", "respect_context_window", "verbose")), (Task, ("async_execution", "guardrail_max_retries", "human_input")), (Crew, ("process", "verbose", "memory", "cache", "tracing"))):
    print(cls.__name__, {k: getattr(cls.model_fields[k].default, "value", cls.model_fields[k].default) for k in keys})
EOF
```

```text
Agent {'allow_delegation': False, 'max_iter': 25, 'max_retry_limit': 2, 'respect_context_window': True, 'verbose': False}
Task {'async_execution': False, 'guardrail_max_retries': 3, 'human_input': False}
Crew {'process': 'sequential', 'verbose': False, 'memory': False, 'cache': False, 'tracing': None}
```

The three classes are Pydantic models, so their field defaults can be read without running anything. This is how the 25 against 20 disagreement was found. The cost-relevant defaults are `allow_delegation` False (safe), `max_iter` 25 and `max_retry_limit` 2.

### Step 3: check that telemetry is off before a run

```python
import os, sys, warnings; warnings.simplefilter("ignore")
from crewai.telemetry import Telemetry
print({k: os.environ.get(k) for k in ("CREWAI_DISABLE_TELEMETRY", "OTEL_SDK_DISABLED", "CREWAI_DISABLE_TRACKING", "CREWAI_TRACING_ENABLED")}, "-> telemetry disabled:", Telemetry._is_telemetry_disabled())
```

```bash
python check_tele.py
CREWAI_DISABLE_TELEMETRY=true python check_tele.py
OTEL_SDK_DISABLED=true python check_tele.py
```

```text
{'CREWAI_DISABLE_TELEMETRY': None, 'OTEL_SDK_DISABLED': None, 'CREWAI_DISABLE_TRACKING': None, 'CREWAI_TRACING_ENABLED': None} -> telemetry disabled: False
{'CREWAI_DISABLE_TELEMETRY': 'true', 'OTEL_SDK_DISABLED': None, 'CREWAI_DISABLE_TRACKING': None, 'CREWAI_TRACING_ENABLED': None} -> telemetry disabled: True
{'CREWAI_DISABLE_TELEMETRY': None, 'OTEL_SDK_DISABLED': 'true', 'CREWAI_DISABLE_TRACKING': None, 'CREWAI_TRACING_ENABLED': None} -> telemetry disabled: True
```

With no switch set the check says telemetry is **not** disabled, which is the default; either variable turns it off. This calls a private method of the package (the leading underscore), so treat it as a diagnostic that may change between versions. The documentation page on telemetry names `CREWAI_DISABLE_TELEMETRY` and `OTEL_SDK_DISABLED`, says that tracing for its hosted platform is a separate switch (`CREWAI_TRACING_ENABLED=false`, or `tracing=False` on the crew), and says sharing crew data (`share_crew`) is opt in and off by default; I set all of them, and I did not run a network monitor, so what I can say is that the stand-in recorded no request except the ones the crews made to it.

---

## 6. Going Deeper

**Crew or Flow.** A crew is the right tool when the steps are open-ended: write, review, revise, where the content of each step is the model's to decide. A Flow is the right tool when the **order** of steps and the **branching** are known and checkable: look up an order, compare a number with a threshold, route. Program 4 shows the combination that fits many applications: a Flow whose steps are ordinary methods, with a crew only in the step that writes prose. What the measurements add is the price of the other choice: a task of the form "decide whether the order is inside the window" put to an agent costs a model call and can be wrong, and the same decision as a comparison in a `@router` costs nothing and cannot be.

**What a backstory is.** It is a paragraph in the system message of every call the agent makes (Program 1: 245 tokens became a 304-token request). A backstory earns its place if it changes the answers you want. Keep what the agent must know or do and drop the colour; the cheapest way to check is to run a labelled set with and without it, as Program 6 does with a task set, and compare the right-answer counts. I did not run that comparison, so I make no claim about whether the colourful backstory helps or hurts answer quality.

**Delegation.** `allow_delegation=True` gives the agent two tools to hand work to coworkers (Lab step 1). Each tool is about 190 tokens, in every request of that agent, whether or not it delegates. It is off by default. In the hierarchical process the manager has it by construction, which is why the manager's calls in Program 3 were the large ones.

**Context.** The default of passing earlier outputs to later tasks makes a sequential crew quadratic in total tokens (Program 2). Name the context a task needs. Lab step 2 gives task 4 only task 1 and its request drops from 623 to 261 tokens.

**Guardrails and retries.** The guardrail is the framework's version of "validate the output, and ask again": the cost is one call per failure (Program 5) and the retry carries the rejected answer. Two design points follow. A guardrail needs a **check that can be computed** (a digit is present, the JSON parses, the number is within bounds); it is not a place to ask a model whether the answer is good, since that is another call that can be wrong. And the number of retries is a cost cap you set per task: Lab step 3 sets it to 1.

**The agent loop.** `max_iter` is the limit on tool rounds, and 25 is a large budget for most tasks. Each round re-sends the whole history, so the cost of a stuck agent rises with each call. Set it to the largest number of tool calls a legitimate run of that agent needs (look at your traces) and leave a margin, rather than keeping the default. The documentation page for agents lists a default of 20 while the installed package uses 25, and I did not look for the reason; read the number from the code of the version you run (CLI Step 2).

**Structured output.** The earlier version of this lesson recommended typed outputs (`output_pydantic` on a task) as the contract between steps. I did not run that feature, so I do not report measurements for it. The mechanism I did run for validating output is the guardrail of Program 5, and the typed state of the Flow in Program 4.

**What the earlier version of this lesson got wrong or could not support.** It charged a fixed per-turn overhead of 650 tokens (a 240-token backstory, 190 tokens for delegation and 220 for a ReAct scaffold) and computed 13,000 tokens and a dollar figure per request from it; the request I recorded has a 43-token scaffold, the delegation cost is two tools of about 190 tokens each, and the prices were never from an opened price page, so the dollar figures are gone. It quoted latency percentiles for a hierarchical crew (P95 and P99 in seconds) and a "7 to 11 round trips" range with no source; none of it was a documented measurement and it is removed. It said that branching in a Flow takes under a millisecond and holds the P99 under a stated figure; I measured only that the router makes no model call. It claimed that moving to a Flow cut the scaffold cost by 91.8 percent, which came from the constructed 650-token figure. It carried a post-mortem about a manager timeout with token and dollar figures and a share of timed-out requests; none of it was a documented event, and it is removed. It had Go, TypeScript and C# versions of the code, removed because only Python ran. It also gave the agent loop limit as a design number of its own without checking the default, which the installed code puts at 25.

**What these programs cannot say.** The stand-in is a script: it does not know whether an answer is good, and a real manager or worker would take more or fewer turns than the scripted one. The counts of Programs 1 to 5 are properties of CrewAI 1.15.56's request building and loops, which is what they measure, and are not predictions of a hosted model's bill. Program 6 is 12 questions and two small models of one family. The timings come from a laptop shared with other jobs. Package versions move quickly in this ecosystem, so the first thing to do with any number here is to rerun the program on your version.

---

## 7. Hands-On Lab: Delegation Tools, Selective Context, and a Tighter Retry Cap

### Step 1: what does `allow_delegation=True` put in the request?

Program 1 said delegation added about 380 tokens. This prints what was added: the tools CrewAI offered with the request, the token count of each tool's JSON schema, and the description of the first one.

```python
# Lab step 1 (lesson 11): what does allow_delegation=True add to the request? Print the tools CrewAI offers and the tokens each costs.
from hdr11 import *
print("crewai", md.version("crewai"))
with StandIn(lambda b, n: final("Deny: delivered 45 days ago.")) as s:
    llm = llm_for(s)
    a = Agent(role="Billing analyst", goal="Decide refunds", backstory="You know the refund policy.", llm=llm, allow_delegation=True)
    b = Agent(role="Policy analyst", goal="State the policy", backstory="You know the policy.", llm=llm)
    Crew(agents=[a, b], tasks=[Task(description="Decide the refund for order O-77.", expected_output="One sentence.", agent=a)], verbose=False, tracing=False).kickoff()
    r = s.requests[0]
print(f"{'tool offered':<30} {'tokens of its JSON schema':>26}")
for t in r["tools"]: print(f"{t['function']['name']:<30} {T(json.dumps(t)):>26}")
print(f"{'all tools together':<30} {T(json.dumps(r['tools'])):>26}")
print("system message mentions the tools:", "delegate" in r["messages"][0]["content"].lower())
print("--- description of the first tool:"); print(r["tools"][0]["function"]["description"])
```

```text
crewai 1.15.56
tool offered                    tokens of its JSON schema
delegate_work_to_coworker                             191
ask_question_to_coworker                              190
all tools together                                    384
system message mentions the tools: False
--- description of the first tool:
Delegate a specific task to one of the following coworkers: Policy analyst
The input to this tool should be the coworker, the task you want them to do, and ALL necessary context to execute the task, they know nothing about the task, so share absolutely everything you know, don't reference things but instead explain them.
```

Two tools were offered, `delegate_work_to_coworker` (191 tokens) and `ask_question_to_coworker` (190), 384 tokens when the list is counted as one JSON text (Program 1 saw 379 more than the non-delegating request; the two counts differ by a few tokens and I did not chase the exact reason). The system message did not mention them, so the delegation cost lives in the `tools` part of the request, which is easy to miss when you only read the prompt. The description of the first tool lists the coworkers by role, and tells the delegating agent to share "absolutely everything" it knows, because the coworker knows nothing about the task: a delegation is a fresh call with a hand-written brief, which is why it is expensive in both calls and tokens.

### Step 2: give task 4 only the context it needs

Program 2 with one change: the first three tasks keep the default, and task 4 gets `context=[tasks[0]]`, because the last step only needs the first.

```python
# Lab step 2 (lesson 11): four sequential tasks where task 4 only needs task 1. Default context against context=[task1]. Each scripted answer is about 180 tokens.
from hdr11 import *
print("crewai", md.version("crewai"))
ANSWER = " ".join(f"finding{i} about the order and the policy window." for i in range(18))
def run(selective):
    with StandIn(lambda b, n: final(ANSWER)) as s:
        llm = llm_for(s); agents = [Agent(role=f"Specialist {i}", goal="Do one step", backstory="You do one step well.", llm=llm) for i in range(4)]
        tasks = [Task(description=f"Step {i + 1} of the refund review for order O-77.", expected_output="A short report.", agent=a) for i, a in enumerate(agents[:3])]
        tasks.append(Task(description="Step 4 of the refund review for order O-77.", expected_output="A short report.", agent=agents[3], **({"context": [tasks[0]]} if selective else {})))
        Crew(agents=agents, tasks=tasks, process=Process.sequential, verbose=False, tracing=False).kickoff()
        return [req_tokens(r) for r in s.requests]
d, k = run(False), run(True)
print(f"{'task':<6} {'default':>9} {'context=[task 1]':>18}")
for i, (x, y) in enumerate(zip(d, k), 1): print(f"{i:<6} {x:>9} {y:>18}")
print(f"{'total':<6} {sum(d):>9} {sum(k):>18}")
```

```text
crewai 1.15.56
task     default   context=[task 1]
1             72                 72
2            261                261
3            442                442
4            623                261
total       1398               1036
```

Task 4's request dropped from **623 to 261 tokens**, the same as task 2's (one earlier answer in the context), and the total fell from 1,398 to 1,036. Tasks 1 to 3 are unchanged because their context was already the default. The change is one argument, and the saving is the size of the answers you stopped sending. The risk is the mirror image: a task that is denied context it needs will invent the missing part, and a count of tokens cannot tell you that. After any change to `context`, compare the outputs, not just the cost.

### Step 3: a tighter retry cap

Program 5 part (a) with `guardrail_max_retries=1` instead of 3. **Predict** the number of model calls when the answer is valid on the 1st call, valid on the 2nd call, and never valid, before running it.

<details>
<summary>Answer</summary>

```python
# Lab step 3 (lesson 11): Program 5 (a) with guardrail_max_retries=1. How many model calls when the answer is never valid, and when it is valid on the 2nd call?
from hdr11 import *
def has_amount(result):
    ok = any(ch.isdigit() for ch in result.raw); return (True, result) if ok else (False, "The answer must state the refund amount in digits.")
def guard_run(good_on_call, retries):
    with StandIn(lambda b, n: final("The refund is 450." if n >= good_on_call else "The refund is approved.")) as s:
        llm = llm_for(s); a = Agent(role="Billing analyst", goal="Decide refunds", backstory="You know the policy.", llm=llm)
        t = Task(description="State the refund for order O-77.", expected_output="One sentence.", agent=a, guardrail=has_amount, guardrail_max_retries=retries)
        try: res = repr(Crew(agents=[a], tasks=[t], verbose=False, tracing=False).kickoff().raw)
        except Exception as e: res = f"{type(e).__name__}: {str(e)[:70]}"
        return len(s.requests), res
print("crewai", md.version("crewai"), "| guardrail_max_retries=1")
for label, good in (("valid on the 1st call", 1), ("valid on the 2nd call", 2), ("never valid", 99)):
    n, res = guard_run(good, 1); print(f"{label:<24} model calls: {n} | result: {res}")
```

```text
crewai 1.15.56 | guardrail_max_retries=1
valid on the 1st call    model calls: 1 | result: 'The refund is 450.'
valid on the 2nd call    model calls: 2 | result: 'The refund is 450.'
never valid              model calls: 2 | result: Exception: Task failed guardrail validation after 1 retries. Last error: The answ
```

1 call, 2 calls, and **2 calls** (the first try plus one retry) for the never-valid answer, which then raised the exception "Task failed guardrail validation after 1 retries". The number of retries is a hard cap on the extra calls and so on the cost of a failing task. Choose it from data: how often does the first answer fail, and how often does a retry fix it? If one retry fixes almost every failure, a cap of 3 only adds cost to the cases that will not be fixed; if retries rarely help, a cap of 1 bounds the damage. Whatever the number, decide what happens after the exception (a person, a fallback answer, a queue) before it happens in production.
</details>

### Stretch

Extend Program 3 so that the scripted manager makes one **extra** turn per task (it asks the coworker a question before delegating the work), and count calls and prompt tokens again. Then decide from the numbers at what extra-turn rate the hierarchical process costs ten times the sequential one for this pair of tasks. No solution is given.

### What you should have noticed

The framework adds less than you fear and more than you see. The plain request added 43 tokens of its own, and the large costs came from choices: a backstory (paid per call), delegation (two tools in every request), default context (the whole history of earlier tasks), the hierarchical process (at least 3 calls per task, the largest requests being the manager's), and the loops with limits that are generous by default (3 retries, 25 iterations). A Flow moved a decision out of the model entirely and made 0 calls for it. And the part the framework cannot supply is whether the model in the seat can do the task: 9 and 10 of 12 on two small models, measured in 15 seconds.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Adding a manager made the crew several times more expensive.</b></summary>

**Situation.** A team switched a two-step crew from the sequential to the hierarchical process "so the manager can decide who does what". Latency and the model bill went up by a large factor, and the output did not change.

**Question.** What do you check, and what do you change?

**Answer.** Record the requests (a local stand-in or the framework's own usage metrics) and count calls and tokens per run for both versions, as Program 3 does. With a manager that takes the shortest path the floor is 3 calls per task and every manager call carries the delegation tools; a real manager takes more turns, so read the traces for repeated delegations. If the order of the work is fixed, go back to `Process.sequential` and give each task its agent. If the choice of worker really depends on the input, consider a Flow with a `@router` that makes the choice in code, or one cheap classification call, and run each branch as a small crew. Keep the hierarchical process for cases where the plan cannot be written down in advance, and cap it with `max_iter` on the manager.
</details>

<details>
<summary><b>Checkpoint 2: A task fails with "failed guardrail validation" and the logs show four calls for it.</b></summary>

**Situation.** An endpoint that extracts a refund amount sometimes returns an error. The log shows four model calls for each failing request, and the same answer text each time.

**Question.** Why four, and what do you do about it?

**Answer.** The default `guardrail_max_retries` is 3, so a task that never passes costs 1 + 3 calls and then raises (Program 5). If the retries repeat the same answer, the feedback is not changing the model's behaviour; read the retry request (the error text and the previous result are in the last user message) and make the error text say what to produce, not only what went wrong. Lower the cap if retries rarely fix a failure (Lab step 3), and handle the exception: fall back to a deterministic extraction, a person or a clear error for the caller. Count how often each attempt number passes, so the cap comes from data.
</details>

<details>
<summary><b>Checkpoint 3: A stuck agent keeps calling a tool, and nobody knows what the limit is.</b></summary>

**Situation.** Some requests take far longer than the rest and the model bill for them is many times the average. The agent's trace shows the same lookup tool being called again and again with slightly different arguments.

**Question.** What is the limit, how do you find it, and what do you set?

**Answer.** Read the installed default rather than a documentation page: it was 25 on 1.15.56 (CLI Step 2), while the agents page I read said 20, so a run can cost one call more than 25 (the forced final call: 26 in Program 5). Set `max_iter` per agent to the most tool rounds a legitimate run needs plus a margin, and count how many requests reach it (a rising count means a prompt, a tool or a model has changed). Make the tool return something the agent can act on ("no such order, stop") and not only "unknown, try again", which is what the scripted tool returned in Program 5. Remember that every call carries the full system message, so the cost of a stuck agent is the calls times the backstory.
</details>

---

## Key takeaways

- **What does CrewAI send to the model for one agent and one task?** A system message of role, backstory and goal, and a user message of the task, the expected output and two fixed lines: 65 tokens in the measured case, 22 of them mine and 43 the framework's.
- **What does a backstory cost?** It is in the system message of every call: a 245-token backstory turned a 65-token request into a 304-token one, on each call the agent makes.
- **What does `allow_delegation=True` cost?** Two tools of about 190 tokens each (191 and 190) in every request of that agent, which took the request from 65 to 444 tokens before the agent delegated anything.
- **What does a task receive in a sequential crew?** By default the outputs of all earlier tasks: 72, 261, 442 and 623 tokens for four tasks (1,398 in all), against 288 with `context=[]`. Name the context a task needs.
- **What does the hierarchical process cost?** At least 3 calls per task with a scripted manager that takes the shortest path: 6 calls and 2,039 tokens against 2 calls and 146 for the sequential crew. A real manager takes more turns.
- **Where should branching live?** In a Flow router when plain code can decide: the within-window case made 0 model calls and the outside-window case made 1, in the step that writes the message.
- **How many calls can the two loops cause?** A guardrail that never passes made 4 calls (1 plus 3 retries); an agent that never finishes made 4 calls at `max_iter=3` and 26 at the installed default of 25.
- **Does a crew make the model better?** No: it organises the calls. Qwen2.5-0.5B-Instruct got 9 of 12 arithmetic tasks right and Qwen2.5-1.5B-Instruct 10 of 12 inside crews, and the wrong answers stayed wrong.

---

## Glossary: terms in one line

- **crew**: a set of agents and tasks run by a process; `kickoff()` runs it and returns the result.
- **agent**: a role, a goal and a backstory bound to a model, optionally with tools, that works on tasks.
- **task**: a description and an expected output, assigned to an agent, with optional context, guardrail and retry cap.
- **process**: how a crew runs its tasks: `sequential` in list order, `hierarchical` under a manager that delegates.
- **context**: the earlier task outputs a task receives; by default all of them in a sequential crew, and `context=[...]` replaces it.
- **guardrail**: a function that checks a task's output and returns valid or an error text, with the agent asked again up to the retry cap.
- **max_iter**: the limit on an agent's tool rounds before it is asked for a final answer; 25 in the installed version.
- **Flow**: a class of methods wired with `@start`, `@listen` and `@router` around a typed state, where the branching is ordinary code.
- **router**: a Flow method that returns a label, which the `@listen` methods subscribed to that label then run on.
- **stand-in server**: a local server that accepts the chat-completions request shape, records what arrives and answers from a script.

---

## Further Reading & Sources

Opened for this lesson on 2026-12-29 (the pages were read through a fetch tool that summarises them, so the wording above is mine and the numbers come from the programs):

- [CrewAI: telemetry](https://docs.crewai.com/en/telemetry) - `CREWAI_DISABLE_TELEMETRY`, `OTEL_SDK_DISABLED`, the separate switch for platform tracing, and that `share_crew` is opt in.
- [CrewAI: crews](https://docs.crewai.com/en/concepts/crews) - `Process.sequential` as the default, the hierarchical process needing a `manager_llm` or `manager_agent`, `kickoff` and usage metrics.
- [CrewAI: agents](https://docs.crewai.com/en/concepts/agents) - role, goal and backstory, `allow_delegation` (default False), `max_iter` (the page gives 20; the installed code gives 25), `max_retry_limit` and context-window handling.
- [CrewAI: tasks](https://docs.crewai.com/en/concepts/tasks) - `context`, `guardrail` and `guardrail_max_retries` (default 3), and asynchronous execution.
- [CrewAI: flows](https://docs.crewai.com/en/concepts/flows) - `@start`, `@listen`, `@router` with literal labels, `and_` and `or_`, and Pydantic state.
- [CrewAI: LLM connections](https://docs.crewai.com/en/learn/llm-connections) - the `LLM` class with a provider-prefixed model name, `base_url` and `api_key`, native provider integrations, and LiteLLM as a fallback.
- [Multi-Agent With LangGraph](../10-multi-agent-with-langgraph/README.md) - the same ideas written as an explicit graph, for comparison.
- Every request, count, trace and model output in the programs: this lesson. The crews in Programs 1 to 5 ran against a scripted stand-in and Program 6 against two local models; nothing in it comes from a real incident or company. I did not run `output_pydantic`, state persistence, memory, knowledge, or any tool from CrewAI's tools package.

## Next

[AutoGen and Semantic Kernel](../12-autogen-and-semantic-kernel/README.md)
