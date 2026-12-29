# AutoGen and Semantic Kernel

> **Prerequisites:** [Inter-Agent Communication](../07-inter-agent-communication/README.md), [Conflict Resolution and Consensus](../09-conflict-resolution-and-consensus/README.md), and [CrewAI](../11-crewai/README.md).
> **Difficulty**: Advanced | **Estimated Time**: 90m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Group-Chat Frameworks:**
> **A team of agents stops when a condition says so and speaks in the order a selector says so, and both are code you must read, scope and cap.** Match the stop signal on an exact sentinel from one named source (a negation such as "do NOT APPROVE" contains the word), make sure every member can be chosen to speak, put a hard cap on messages next to every softer stop, and count the model calls a turn really costs (a model-based selector doubled them in the run below). And before you start: AutoGen is archived, and Microsoft names Microsoft Agent Framework as the place to start.

---

After this lesson you can say what the status of AutoGen, Semantic Kernel and Microsoft Agent Framework is today (read from their own pages and repositories on 2026-12-29, not from memory), run a real AutoGen team (`RoundRobinGroupChat`, `SelectorGroupChat`, `Swarm`) on a scripted stand-in model, and see six things happen that the usual tutorials do not show: a word-match stop condition that fires on "Do NOT APPROVE" at message 3, a scoped one that still fires on "I will not APPROVE" at message 4, a stop condition that fires on the **task text** at message 1, a selector that gave one member **0 of 12** turns, a selector that failed to name a speaker and cost **9 model calls for 3 turns**, and a handoff to a tool name in the wrong case that looped without ever handing off. You can do the same checks on Semantic Kernel's `AgentGroupChat` and its newer orchestration classes, and on Microsoft Agent Framework's `GroupChatBuilder`. You can measure what a selector costs (**1,678 prompt tokens against 532**, and twice the model calls on the critical path, for the same six turns), predict the prompt tokens of a longer run from the first six calls (within 0.1 percent at 24 turns), and write the guards: an exact sentinel, a message cap, a token cap, a fairness window.

The code runs on **autogen-agentchat 0.7.5 (with autogen-core and autogen-ext 0.7.5), semantic-kernel 1.48.0, agent-framework 1.29.0 with agent-framework-orchestrations 1.4.2, Python 3.12.14, on 2026-12-29**. There is no key and no hosted model. Every model reply in this lesson comes from a **scripted stand-in** that is a real object of each framework's own client type: the framework around it is real, the words it "says" are scripted by me, and nothing here measures how a real model behaves. Telemetry and tracing were switched off before the first import, and a guard refused every connection to a non-local address (section 4 shows how, and every program prints `blocked connection attempts: 0`).

## 1. The question this lesson answers

The earlier lessons of this track built the patterns in plain Python (orchestrator and worker, supervisor, swarm, shared state, consensus) and used LangGraph and CrewAI as frameworks. Two more families are named in almost every list of "multi-agent frameworks": **AutoGen** from Microsoft Research, and **Semantic Kernel** from Microsoft's product teams. Both are built around the idea of a **group chat**: several agents share one conversation, a **selector** picks who speaks next, and a **termination condition** decides when the conversation is over. Those two pieces, the selector and the stop rule, are where group chats go wrong and where they cost money, so this lesson is about them.

The question is: **what do these frameworks actually give you, what is their status now, and how do you make a group chat stop at the right time, give every member a turn, and cost what you expect?** The status part matters more than it did when the old version of this lesson was written. The AutoGen documentation page I opened for this lesson on 2026-12-29 says, in its own words, "This project has been archived and is no longer actively maintained by Microsoft", "Microsoft is not providing bug fixes, security fixes, new features, or support for this project", and "New users should start with Microsoft Agent Framework". The repository's `archived` flag is `true` (section 5 reads it with a three-line script). The Semantic Kernel README says "Semantic Kernel is now Microsoft Agent Framework" and calls the new framework "the enterprise-ready successor", and the Microsoft Learn overview of Agent Framework says it "combines AutoGen's simple agent abstractions with Semantic Kernel's enterprise features" and "is the direct successor, created by the same teams". So a lesson on these frameworks has two jobs: teach the mechanics, which are the same ideas in all three, and tell you which of the three to put in a new project.

I teach the mechanics on all three because the ideas are the same and the old code is still everywhere. Code written for `autogen-agentchat` (newest release on PyPI: 0.7.5, uploaded 2025-09-30) and for Semantic Kernel (1.48.0, uploaded 2026-12-08) is still installable and runnable, and you may be asked to read, fix or migrate it. The migration guide from AutoGen to Agent Framework, which I also opened, maps `RoundRobinGroupChat` to a sequential workflow and `MagenticOneGroupChat` to a Magentic builder, so knowing the old shape tells you what the new one replaced.

All scenarios here are **constructed by me**: three reviewers called `Coder`, `Linter` and `SecurityAuditor` look at a patch, and their words are short scripted lines. There is no company, no incident and no real review in this lesson. The old version of the lesson told a story of an auto-approved pull request with a severity level and a detection time: it was invented, and it is gone. What replaces it is the same two bugs (a stop word inside a negation, a member who never speaks), reproduced on the real classes, with the numbers that came out.

---

## 2. Visual Mental Models

### Three teams: who decides the next speaker

```mermaid
flowchart TD
    A["RoundRobinGroupChat: fixed order, no model call to choose"] --> B["SelectorGroupChat: a model call (or your function) picks each speaker"]
    B --> C["Swarm: the current agent hands off by a tool call"]
```

All three share one thread of messages and one termination condition. They differ in **where the decision about the next speaker lives**. In `RoundRobinGroupChat` it lives in a rule (A, B, C, A, B, C). In `SelectorGroupChat` it lives in a call to a model, which reads the whole conversation and answers with a name, unless your `selector_func` answers first. In `Swarm` it lives in the speaking agent, which decides by calling a tool named `transfer_to_<name>`. Each choice moves cost and failure to a different place: a selector adds a model call before every turn, a swarm adds a way for the model to pick a tool that does not exist, and the rule-based team adds nothing and decides nothing.

### One turn, and where the stop rule looks

```mermaid
flowchart TD
    S["Selector or rule picks the speaker"] --> M["Speaker's model call: prompt is the whole thread so far"]
    M --> D["New messages, the delta"]
    D --> T["Termination condition looks at the delta only"]
    T --> S
```

The stop rule is evaluated **once per speaker turn, on the new messages only** (the AutoGen documentation calls them the "delta sequence"). So a condition sees each message once, and a condition that is true on one turn has already fired. Two consequences are measured below: a word match fires on whichever message contains the word first, including the task message the caller sent, and an `AND` of two conditions has to **remember** that one side was already true when the other comes later (it does).

### How the three frameworks relate

```mermaid
flowchart TD
    AG["AutoGen: archived, last release 0.7.5"] --> MAF["Microsoft Agent Framework 1.x: the successor"]
    SK["Semantic Kernel: still released, README points to MAF"] --> MAF
    MAF --> W["Agents plus workflows: sequential, concurrent, group chat, handoff, Magentic"]
```

The picture is the one in the Learn overview: two projects whose ideas were merged. AutoGen contributed the group-chat and agent-runtime ideas, Semantic Kernel contributed sessions, filters, telemetry and model connectors, and the new framework adds explicit graph-based **workflows**. Nothing in the picture says the older packages stopped working: they install and run (this lesson runs them), they just no longer get fixes from Microsoft in the AutoGen case, and are now described by their own maintainers as superseded in the Semantic Kernel case.

---

## 3. Worked Example: Six Turns, Counted by Hand

This is a constructed example, and Programs 1 to 3 print its numbers. Three agents review a patch. The task text plus a one-line system prompt come to **9 tokens** (counted with `tiktoken`'s `cl100k_base` encoding, which is the counting tool I used throughout; another tokenizer gives other counts). Each agent answers with one line of about 30 tokens, which the framework stores as a message of about **32 tokens** with the speaker's name.

**Round robin.** Turn 0 (the Coder) sends 9 tokens. Turn 1 (the Linter) sends the 9 plus the Coder's message: 9 + 32 = 41. Turn 2 sends 9 + 64 = 73, and so on: turn *k* sends `9 + 32k`. Over six turns the prompts total `6 x 9 + 32 x (0+1+2+3+4+5) = 54 + 480 = 534` tokens. The run printed **532** (the real messages are 31 to 33 tokens, not exactly 32). For *n* turns the total is `9n + 32 n(n-1)/2`, a quadratic in *n*: every agent re-reads the whole conversation on every turn, so the cost grows with the **square** of the number of turns, while the number of calls grows with *n*. Lab step 2 checks the formula at 12 and 24 turns.

**Selector.** Before each of those six turns a second model call picks the speaker. Its prompt holds the role list, the instruction to "select the next role", and the whole history, so it is bigger than the speaker's own prompt: the run printed 110, 138, 171, 206, 244 and 277 tokens, **1,146** in all. Six agent calls plus six selector calls is **12 model calls, all in sequence** (the selector must answer before the speaker can be called), and 532 + 1,146 = **1,678 prompt tokens**, 3.15 times the round-robin run for the same six turns.

**What the example does not show.** A real selector may earn its cost by choosing well, and a scripted one cannot show that. The example shows only the price. It also cannot say how long a real call takes, so "twice the calls on the critical path" is the honest statement of the latency difference, not a number of seconds.

---

## 4. Runnable Python Example: Six Programs on Group Chats

All programs are plain Python and run on the installed versions. They need three setup files, each short.

**Setup: switch telemetry off and block the network.** The first file sets the variables that the packages document or read, and replaces `socket.connect` so that any attempt to reach a non-loopback address raises an error and is recorded. Import it before anything else.

```python
"""nonet.py: switch telemetry off and refuse every non-loopback network connection (import this first)."""
import os
for k, v in {"OTEL_SDK_DISABLED": "true", "ANONYMIZED_TELEMETRY": "false",
             "OPENAI_AGENTS_DISABLE_TRACING": "1", "ENABLE_INSTRUMENTATION": "false", "AGENT_FRAMEWORK_USER_AGENT_DISABLED": "true",
             "SEMANTICKERNEL_EXPERIMENTAL_GENAI_ENABLE_OTEL_DIAGNOSTICS": "false"}.items():
    os.environ[k] = v
import socket
_real_connect = socket.socket.connect
attempts = []
def _guarded(self, address, *a, **k):
    host = address[0] if isinstance(address, tuple) else address
    if host not in ("127.0.0.1", "::1", "localhost"):
        attempts.append(str(address))
        raise OSError(f"nonet: blocked connection to {address}")
    return _real_connect(self, address, *a, **k)
socket.socket.connect = _guarded
```

Which variables apply to which package: `OTEL_SDK_DISABLED` is the OpenTelemetry SDK's own switch. In `agent-framework`'s source, `observability.py` reads `ENABLE_INSTRUMENTATION` (the comment says it is on by default) and `_telemetry.py` reads `AGENT_FRAMEWORK_USER_AGENT_DISABLED`, which controls a version string added to the `User-Agent` of calls to model providers. Semantic Kernel's model diagnostics read `SEMANTICKERNEL_EXPERIMENTAL_GENAI_ENABLE_OTEL_DIAGNOSTICS`. `ANONYMIZED_TELEMETRY` (Chroma's switch) and `OPENAI_AGENTS_DISABLE_TRACING` (the OpenAI Agents SDK's switch, used in the next lesson) are set as a precaution: neither package is imported by these programs. I did not audit every line of three large packages; the socket guard is the evidence that none of the programs below tried to reach a non-local address.

**Setup: a scripted model that is a real AutoGen client.** `ChatCompletionClient` is AutoGen's model interface. This class implements it, takes a `policy(messages)` function that returns the reply (or a tool call), and records the size of every prompt it receives.

```python
"""ag_scripted.py: a scripted stand-in for the model, as a real AutoGen ChatCompletionClient.
Every call is recorded with its prompt size in tokens (tiktoken cl100k_base)."""
import nonet  # noqa: F401  (telemetry off, no network)
import tiktoken
from autogen_core.models import (ChatCompletionClient, CreateResult, ModelFamily,
                                 ModelInfo, RequestUsage)
from autogen_core import FunctionCall

ENC = tiktoken.get_encoding("cl100k_base")
SEQ = [0]   # global call counter, so calls of different clients can be put in time order

def tokens_of(messages):
    n = 0
    for m in messages:
        c = m.content
        n += len(ENC.encode(c if isinstance(c, str) else str(c)))
    return n

class ScriptedClient(ChatCompletionClient):
    """policy(messages) -> str (a text reply) or ("handoff", name) (a tool call)."""
    def __init__(self, label, policy, function_calling=False):
        self.label, self.policy, self.calls = label, policy, []
        self._info = ModelInfo(vision=False, function_calling=function_calling, json_output=False,
                               family=ModelFamily.UNKNOWN, structured_output=False)
        self._usage = RequestUsage(prompt_tokens=0, completion_tokens=0)
    async def create(self, messages, *, tools=(), tool_choice="auto", json_output=None,
                     extra_create_args={}, cancellation_token=None):
        p = tokens_of(messages)
        out = self.policy(messages)
        if isinstance(out, tuple):
            content, text = [FunctionCall(id=f"call_{len(self.calls)}", name=out[1], arguments="{}")], out[1]
            reason = "function_calls"
        else:
            content, text, reason = out, out, "stop"
        c = len(ENC.encode(text))
        SEQ[0] += 1
        self.calls.append((self.label, len(messages), p, c, SEQ[0]))
        self._usage = RequestUsage(prompt_tokens=self._usage.prompt_tokens + p,
                                   completion_tokens=self._usage.completion_tokens + c)
        return CreateResult(finish_reason=reason, content=content,
                            usage=RequestUsage(prompt_tokens=p, completion_tokens=c), cached=False)
    async def create_stream(self, *a, **k):
        yield await self.create(*a, **k)
    async def close(self): pass
    def actual_usage(self): return self._usage
    def total_usage(self): return self._usage
    def count_tokens(self, messages, *, tools=()): return tokens_of(messages)
    def remaining_tokens(self, messages, *, tools=()): return 100000
    @property
    def capabilities(self): return self._info
    @property
    def model_info(self): return self._info
```

### Program 1: termination conditions on a real team

This program runs the same scripted review (a `Coder`, a `Linter` and a `SecurityAuditor` in a `RoundRobinGroupChat`) under six stop conditions. The words in the script are chosen so that the Linter says "Do NOT APPROVE yet", the auditor says "I will not APPROVE without a test" and only later "Test present. <<DONE>>".

```python
# Program 1: termination conditions on a real AutoGen team. The model is a scripted stand-in; the team, the messages and the conditions are real.
import asyncio, sys
from importlib.metadata import version
import ag_scripted as S, nonet
from autogen_agentchat.agents import AssistantAgent
from autogen_agentchat.teams import RoundRobinGroupChat
from autogen_agentchat.conditions import (MaxMessageTermination, TextMentionTermination,
                                          FunctionalTermination, TokenUsageTermination)

SCRIPT = {  # what each agent says on its 1st, 2nd, 3rd turn (constructed for this lesson)
    "Coder": ["Patch ready: the query is built with an f-string.", "Switched to parameter binding.",
              "Added a test for the quote character."],
    "Linter": ["Do NOT APPROVE yet: use parameter binding.", "Style is fine now.", "Still fine."],
    "SecurityAuditor": ["I will not APPROVE until a test exists.", "Test present, binding used. <<DONE>>",
                        "(unused)"],
}
def make_agent(name):
    turn = {"n": 0}
    def policy(messages):
        k = turn["n"]; turn["n"] += 1
        return SCRIPT[name][k]
    return AssistantAgent(name, S.ScriptedClient(name, policy), system_message=f"You are {name}.")

def exact_sentinel(source, marker="<<DONE>>"):
    def check(msgs):
        return any(m.source == source and m.to_text().rstrip().endswith(marker) for m in msgs)
    return FunctionalTermination(check)

async def run(label, term, task="Review this patch for the login query."):
    team = RoundRobinGroupChat([make_agent(n) for n in SCRIPT], termination_condition=term)
    res = await team.run(task=task)
    last = res.messages[-1]
    print(f"{label:<44} messages={len(res.messages)} last={last.source:<16} stop_reason={res.stop_reason!r}")

async def main():
    await run("A  Text('APPROVE')", TextMentionTermination("APPROVE"))
    await run("B  Text('APPROVE', sources=[SecurityAuditor])", TextMentionTermination("APPROVE", sources=["SecurityAuditor"]))
    await run("C  exact sentinel from SecurityAuditor", exact_sentinel("SecurityAuditor"))
    await run("D  C | MaxMessage(5)", exact_sentinel("SecurityAuditor") | MaxMessageTermination(5))
    await run("E  C | MaxMessage(12) | Tokens(40)", exact_sentinel("SecurityAuditor") | MaxMessageTermination(12) | TokenUsageTermination(max_total_token=40))
    await run("F  Text('APPROVE') with APPROVE in the task", TextMentionTermination("APPROVE"), task="Review the patch. Say APPROVE only when it is safe.")
print("python", sys.version.split()[0], "| autogen-agentchat", version("autogen-agentchat"))
asyncio.run(main())
print("blocked connection attempts:", len(nonet.attempts))
```

```text
python 3.12.14 | autogen-agentchat 0.7.5
A  Text('APPROVE')                           messages=3 last=Linter           stop_reason="Text 'APPROVE' mentioned"
B  Text('APPROVE', sources=[SecurityAuditor]) messages=4 last=SecurityAuditor  stop_reason="Text 'APPROVE' mentioned"
C  exact sentinel from SecurityAuditor       messages=7 last=SecurityAuditor  stop_reason='Functional termination condition met'
D  C | MaxMessage(5)                         messages=5 last=Coder            stop_reason='Maximum number of messages 5 reached, current message count: 5'
E  C | MaxMessage(12) | Tokens(40)           messages=3 last=Linter           stop_reason='Token usage limit reached, total token count: 60, prompt token count: 38, completion token count: 22.'
F  Text('APPROVE') with APPROVE in the task  messages=1 last=user             stop_reason="Text 'APPROVE' mentioned"
blocked connection attempts: 0
```

**Reading.** Line A is the textbook mistake: `TextMentionTermination("APPROVE")` stopped at **message 3**, on the Linter's "Do NOT APPROVE yet", because the condition is a substring test (`self._termination_text in content`, which I read in the source). The old version of this lesson described the class as scanning every participant's output and built a custom class to replace it; the real class can restrict the source: line B passes `sources=["SecurityAuditor"]` and the Linter no longer fires it. But B stopped at **message 4**, on the auditor's own "I will **not** APPROVE", so scoping the source does not fix a negation. Line C uses an exact sentinel (the message must **end** with `<<DONE>>` and come from the auditor) written with `FunctionalTermination`, and the team ran to message 7, the auditor's second turn. Line D shows the cap doing its job when the sentinel never comes: five messages, then stop. Line E is the token cap, and it shows a detail: the limit was 40 tokens and the reported total was **60**, because the condition is checked **after** each turn, so a turn can overshoot a token cap by one turn's worth. Line F is the one to remember: the word was in the **task** ("Say APPROVE only when it is safe"), the task is the first message of the delta, and the team stopped at **message 1**, before any agent spoke.

Two API facts from this program. `TokenUsageTermination` takes `max_total_token`, singular. The old lesson wrote `max_total_tokens=16000`, which raises `TypeError` on the installed version (section 5 prints the signature). And `MaxMessageTermination(5)` counted the task message: five messages are the task and four agent turns, so a cap of *n* gives *n - 1* agent turns.

### Program 2: a selector that fixates, and a function that overrides it

`SelectorGroupChat` asks a model for the next speaker. Here the "model" is a scripted selector that **only ever answers Coder or Linter, alternately**. That is a stand-in for a failure, not an observation: I did not measure whether any real model behaves like this, and a real selector's behaviour depends on its prompt and its model. The point is to show what the framework does with such a selector and how to guard against one. The guard is `selector_func`, which runs before the model and, when it returns a name, skips the model call entirely.

```python
# Program 2: SelectorGroupChat, a selector that ping-pongs, and a selector_func that guarantees every member a turn. Scripted stand-in model, real team.
import asyncio
from collections import Counter
import ag_scripted as S, nonet
from autogen_agentchat.agents import AssistantAgent
from autogen_agentchat.teams import SelectorGroupChat
from autogen_agentchat.conditions import MaxMessageTermination

NAMES = ["Coder", "Linter", "SecurityAuditor"]
LINE = "I looked at the diff again and the change still needs one more small edit to the function body."

def member(name, clients):
    c = S.ScriptedClient(name, lambda m: f"{name}: {LINE}")
    clients.append(c)
    return AssistantAgent(name, c, system_message=f"You are {name}. Reply in one short line.",
                          description=f"{name} of the review team")

def pingpong_selector(clients):
    """A scripted selector: it always answers Coder or Linter, alternately. (A stand-in for a model that fixates on two speakers.)"""
    n = {"i": 0}
    def policy(messages):
        pick = ["Linter", "Coder"][n["i"] % 2]; n["i"] += 1
        return pick
    c = S.ScriptedClient("selector", policy); clients.append(c); return c

def fair_selector_func(window):
    def f(messages):
        turn = len(messages)
        last_seen = {n: -1 for n in NAMES}
        for i, m in enumerate(messages):
            if m.source in last_seen: last_seen[m.source] = i
        starved = [n for n in NAMES if n != messages[-1].source and turn - last_seen[n] >= window]
        return min(starved, key=lambda n: last_seen[n]) if starved else None   # None = ask the model
    return f

async def run(label, **kw):
    clients = []
    sel = pingpong_selector(clients)
    team = SelectorGroupChat([member(n, clients) for n in NAMES], model_client=sel,
                             termination_condition=MaxMessageTermination(13), **kw)
    res = await team.run(task="Review the patch.")
    turns = Counter(m.source for m in res.messages if m.source in NAMES)
    sel_calls = [c for c in sel.calls]
    print(f"{label:<28} turns={dict(turns)}  selector_model_calls={len(sel_calls)}")
    return clients

asyncio.run(run("A  model only"))
asyncio.run(run("B  selector_func window=4", selector_func=fair_selector_func(4)))
asyncio.run(run("C  selector_func window=3", selector_func=fair_selector_func(3)))
print("blocked connection attempts:", len(nonet.attempts))
```

```text
A  model only                turns={'Linter': 6, 'Coder': 6}  selector_model_calls=12
B  selector_func window=4    turns={'Linter': 5, 'Coder': 4, 'SecurityAuditor': 3}  selector_model_calls=9
C  selector_func window=3    turns={'Linter': 4, 'Coder': 4, 'SecurityAuditor': 4}  selector_model_calls=1
blocked connection attempts: 0
```

**Reading.** With the model alone (A), twelve turns went six to the Linter and six to the Coder, and the `SecurityAuditor` got **zero**. With a fairness function (B), which forces the longest-idle member to speak once it has been silent for four messages, the auditor spoke **three** times, and the model was asked only **9 times** for 12 turns, because on three turns the function answered itself. With a window of three (C) the function decided almost every turn and the model was asked **once**: a very tight fairness window turns a selector team into a round robin with an extra step. That is a design decision, not a bug, but it should be a decision. Note what `selector_func` returning `None` means: "ask the model". The documentation says the same ("Returning `None` from the custom selector function will use the default model-based selection").

### Program 3: what the same six turns cost under three teams

This program runs six agent turns under `RoundRobinGroupChat`, `SelectorGroupChat` and `Swarm`, and counts model calls and prompt tokens from the client. It then runs the swarm again with a stand-in that names the handoff tool in the wrong case.

```python
# Program 3: what the same six agent turns cost under RoundRobinGroupChat, SelectorGroupChat and Swarm. Calls and prompt tokens are counted from the model client (tiktoken cl100k_base).
import asyncio
import ag_scripted as S, nonet
from autogen_agentchat.agents import AssistantAgent
from autogen_agentchat.teams import RoundRobinGroupChat, SelectorGroupChat, Swarm
from autogen_agentchat.conditions import MaxMessageTermination, HandoffTermination

NAMES = ["Coder", "Linter", "SecurityAuditor"]
TEXT = ("I checked the part of the diff that is mine, found nothing new to report, and "
        "kept my answer short so that the history stays small.")   # ~30 tokens

def agents(clients, handoffs=False):
    out = []
    for i, n in enumerate(NAMES):
        if handoffs:
            nxt = NAMES[(i + 1) % 3]
            c = S.ScriptedClient(n, lambda m, nxt=nxt: ("handoff", f"transfer_to_{nxt}".lower()), function_calling=True)
            out.append(AssistantAgent(n, c, system_message=f"You are {n}.", handoffs=[nxt]))
        else:
            c = S.ScriptedClient(n, lambda m, n=n: f"{n}: {TEXT}")
            out.append(AssistantAgent(n, c, system_message=f"You are {n}.", description=f"{n} reviews the patch"))
        clients.append(c)
    return out

def cyc_selector(clients):
    k = {"i": -1}
    def pol(m):
        k["i"] += 1
        return NAMES[(k["i"]) % 3]
    c = S.ScriptedClient("selector", pol); clients.append(c); return c

def report(label, clients, res):
    agent_calls = sorted((c for cl in clients if cl.label != "selector" for c in cl.calls), key=lambda c: c[4])
    sel_calls = [c for cl in clients if cl.label == "selector" for c in cl.calls]
    ap, sp = sum(c[2] for c in agent_calls), sum(c[2] for c in sel_calls)
    print(f"{label:<14} messages={len(res.messages):>2}  agent_calls={len(agent_calls)} agent_prompt_tokens={ap:>4}  "
          f"selector_calls={len(sel_calls)} selector_prompt_tokens={sp:>4}  total_prompt_tokens={ap+sp:>4}")
    print("               prompt tokens per agent call:", [c[2] for c in agent_calls])
    if sel_calls: print("               prompt tokens per selector call:", [c[2] for c in sorted(sel_calls, key=lambda c: c[4])])

async def main():
    cl = []; team = RoundRobinGroupChat(agents(cl), termination_condition=MaxMessageTermination(7))
    report("RoundRobin", cl, await team.run(task="Review the patch."))
    cl = []; sel = cyc_selector(cl)
    team = SelectorGroupChat(agents(cl), model_client=sel, termination_condition=MaxMessageTermination(7))
    report("Selector", cl, await team.run(task="Review the patch."))
    cl = []; team = Swarm(agents(cl, handoffs=True), termination_condition=MaxMessageTermination(7))
    res = await team.run(task="Review the patch.")
    report("Swarm", cl, res)
    print("               swarm message types:", [type(m).__name__ for m in res.messages][:4], "...")
    print("               a handoff message says:", repr(res.messages[3].to_text()))
    # the same swarm, but the stand-in names the tool with the wrong case: the tool does not exist
    cl = []
    ags = agents(cl, handoffs=True)
    ags[0]._model_client.policy = lambda m: ("handoff", "transfer_to_Linter")
    res = await Swarm(ags, termination_condition=MaxMessageTermination(5)).run(task="Review the patch.")
    print("wrong tool name:", [ (type(m).__name__, m.source) for m in res.messages][:4], "...")
    print("               calls by Coder:", len(ags[0]._model_client.calls), " by Linter:", len(cl[1].calls), " stop:", res.stop_reason)
    print("               tool result the agent got:", repr(res.messages[2].content[0].content))
if __name__ == "__main__":
    asyncio.run(main())
    print("blocked connection attempts:", len(nonet.attempts))
```

```text
RoundRobin     messages= 7  agent_calls=6 agent_prompt_tokens= 532  selector_calls=0 selector_prompt_tokens=   0  total_prompt_tokens= 532
               prompt tokens per agent call: [9, 40, 73, 105, 136, 169]
Selector       messages= 7  agent_calls=6 agent_prompt_tokens= 532  selector_calls=6 selector_prompt_tokens=1146  total_prompt_tokens=1678
               prompt tokens per agent call: [9, 40, 73, 105, 136, 169]
               prompt tokens per selector call: [110, 138, 171, 206, 244, 277]
Swarm          messages=19  agent_calls=6 agent_prompt_tokens= 410  selector_calls=0 selector_prompt_tokens=   0  total_prompt_tokens= 410
               prompt tokens per agent call: [9, 23, 40, 97, 113, 128]
               swarm message types: ['TextMessage', 'ToolCallRequestEvent', 'ToolCallExecutionEvent', 'HandoffMessage'] ...
               a handoff message says: 'Transferred to Linter, adopting the role of Linter immediately.'
wrong tool name: [('TextMessage', 'user'), ('ToolCallRequestEvent', 'Coder'), ('ToolCallExecutionEvent', 'Coder'), ('ToolCallSummaryMessage', 'Coder')] ...
               calls by Coder: 4  by Linter: 0  stop: Maximum number of messages 5 reached, current message count: 5
               tool result the agent got: "Error: tool 'transfer_to_Linter' not found in any workbench"
blocked connection attempts: 0
```

**Reading.** The round-robin and selector rows have the same six agent prompts (the speaker sees the same thread either way) and the selector adds six calls and 1,146 tokens, as the worked example computed. The swarm has no selector calls: its six turns are six model calls, and each turn ends in a `HandoffMessage` whose text is the framework's own sentence ("Transferred to Linter, adopting the role of Linter immediately."). Do not read the swarm's 410 as "cheaper per turn": its messages are those short framework sentences and not 30-token reviews, so the totals are not comparable. What **is** structural is the count of selector calls (zero) and the shape of the growth (the same quadratic, with a smaller slope here).

The last two lines are a failure that costs nothing to reproduce and a lot to meet. The tool the framework registers is `transfer_to_linter`, in **lower case** (the source builds the name with `.lower()`). A model that writes `transfer_to_Linter` gets back "Error: tool 'transfer_to_Linter' not found in any workbench", the **Coder keeps the turn**, and it called the model four times in a row without a handoff, until the message cap ended the run. A swarm without a cap would not have stopped. A real model may or may not make this mistake; the stand-in makes it on purpose to show what the framework does with it.

### Programs 4 and 5: Semantic Kernel

Semantic Kernel has two group-chat APIs in the same package. `AgentGroupChat` with a `SelectionStrategy` and a `TerminationStrategy` is the older one, and the orchestration classes (`SequentialOrchestration`, `ConcurrentOrchestration`, `GroupChatOrchestration`, `HandoffOrchestration`, `MagenticOrchestration`) run on an in-process runtime. The installed 1.48.0 code marks all of them `@experimental`, and the Learn page on agent orchestration says the same ("Agent Orchestration features in the Agent Framework are in the experimental stage"; that page's date stamp is 2025-07-21). Here is a scripted service that is a real `ChatCompletionClientBase`.

```python
"""sk_scripted.py: a scripted stand-in for the model, as a real Semantic Kernel chat completion service."""
import nonet  # noqa: F401
import tiktoken
from semantic_kernel.connectors.ai.chat_completion_client_base import ChatCompletionClientBase
from semantic_kernel.contents import ChatMessageContent, StreamingChatMessageContent, AuthorRole

ENC = tiktoken.get_encoding("cl100k_base")
CALLS = []   # (service label, messages in the request, prompt tokens)

class ScriptedService(ChatCompletionClientBase):
    label: str = "svc"
    script: list = []
    n: int = 0
    def _reply(self, chat_history):
        text_in = "\n".join(str(m.content) for m in chat_history.messages)
        CALLS.append((self.label, len(chat_history.messages), len(ENC.encode(text_in)), text_in))
        reply = self.script[min(self.n, len(self.script) - 1)]
        self.n += 1
        return reply
    async def _inner_get_chat_message_contents(self, chat_history, settings):
        return [ChatMessageContent(role=AuthorRole.ASSISTANT, content=self._reply(chat_history))]
    async def _inner_get_streaming_chat_message_contents(self, chat_history, settings, function_invoke_attempt=0):
        yield [StreamingChatMessageContent(role=AuthorRole.ASSISTANT, choice_index=0,
                                           content=self._reply(chat_history))]
```

Program 4 runs three orchestrations on three scripted agents.

```python
# Program 4: Semantic Kernel agent orchestration with a scripted stand-in service. Real: ChatCompletionAgent, InProcessRuntime, SequentialOrchestration, GroupChatOrchestration.
import asyncio
import sk_scripted as K, nonet
from importlib.metadata import version
from semantic_kernel.agents import (ChatCompletionAgent, SequentialOrchestration, GroupChatOrchestration,
                                    RoundRobinGroupChatManager, ConcurrentOrchestration)
from semantic_kernel.agents.runtime import InProcessRuntime
print("semantic-kernel", version("semantic-kernel"))

def agent(name, *lines):
    return ChatCompletionAgent(name=name, instructions=f"You are {name}.", description=f"{name} reviews the patch",
        service=K.ScriptedService(ai_model_id="scripted", label=name, script=list(lines)))

async def run(orch, task):
    rt = InProcessRuntime(); rt.start()
    res = await orch.invoke(task=task, runtime=rt)
    out = await res.get(timeout=20)
    await rt.stop_when_idle()
    return out

async def main():
    coder, linter, sec = agent("Coder", "Patch: binding used."), agent("Linter", "Style ok."), agent("Sec", "Safe. <<DONE>>")
    out = await run(SequentialOrchestration(members=[coder, linter, sec]), "Review the patch.")
    print("sequential ->", repr(out.content), "| model calls:", [(c[0], c[2]) for c in K.CALLS])
    K.CALLS.clear()
    coder, linter, sec = agent("Coder", "Patch: binding used."), agent("Linter", "Style ok."), agent("Sec", "Safe. <<DONE>>")
    out = await run(ConcurrentOrchestration(members=[coder, linter, sec]), "Review the patch.")
    print("concurrent ->", [m.content for m in out], "| model calls:", sorted((c[0], c[2]) for c in K.CALLS))
    K.CALLS.clear()
    coder, linter, sec = agent("Coder", *["Coder line."]*5), agent("Linter", *["Linter line."]*5), agent("Sec", *["Sec line."]*5)
    mgr = RoundRobinGroupChatManager(max_rounds=5)
    out = await run(GroupChatOrchestration(members=[coder, linter, sec], manager=mgr), "Review the patch.")
    print("group chat (max_rounds=5) ->", repr(out.content), "| model calls:", [(c[0], c[1], c[2]) for c in K.CALLS])
asyncio.run(main())
print("blocked connection attempts:", len(nonet.attempts))
```

```text
semantic-kernel 1.48.0
sequential -> 'Safe. <<DONE>>' | model calls: [('Coder', 9), ('Linter', 10), ('Sec', 7)]
concurrent -> ['Patch: binding used.', 'Style ok.', 'Safe. <<DONE>>'] | model calls: [('Coder', 9), ('Linter', 9), ('Sec', 8)]
group chat (max_rounds=5) -> 'Linter line.' | model calls: [('Coder', 2, 9), ('Linter', 3, 12), ('Sec', 4, 15), ('Coder', 5, 19), ('Linter', 6, 22)]
blocked connection attempts: 0
```

**Reading.** `SequentialOrchestration` passed the **previous agent's output only**: the `Linter` saw "Patch: binding used." and not the task, and the auditor saw "Style ok." alone. This differs from an AutoGen round robin, where everyone sees the whole thread, and it is cheap (the three prompts are 9, 10 and 7 tokens) and lossy at the same time. `ConcurrentOrchestration` gave each agent the task and returned all three answers as a list. `GroupChatOrchestration` with the built-in `RoundRobinGroupChatManager(max_rounds=5)` made five model calls and, as the thread grew, the prompt sizes went 2, 3, 4, 5, 6 messages (9, 12, 15, 19 and 22 tokens). The manager's `should_terminate` and `select_next_agent` are plain methods you can override, which is where a sentinel stop and a fairness rule go.

Program 5 repeats the stop-word and starvation experiments on `AgentGroupChat`, whose `TerminationStrategy` has an `agents` list that scopes it and a `maximum_iterations` cap (default 99).

```python
# Program 5: Semantic Kernel AgentGroupChat (experimental) with a selection strategy and a termination strategy. Scripted stand-in service, real strategies.
import asyncio
import sk_scripted as K, nonet
from semantic_kernel.agents import ChatCompletionAgent, AgentGroupChat
from semantic_kernel.agents.strategies import SequentialSelectionStrategy, TerminationStrategy, SelectionStrategy

def agent(name, *lines):
    return ChatCompletionAgent(name=name, instructions=f"You are {name}.", description=f"{name} reviews",
        service=K.ScriptedService(ai_model_id="scripted", label=name, script=list(lines)))

SAY = {"Coder": ["Patch ready.", "Binding used.", "Test added.", "Done on my side.", "x", "x"],
       "Linter": ["Do NOT APPROVE yet.", "Style ok.", "Still ok.", "Fine.", "x", "x"],
       "Sec": ["I will not APPROVE without a test.", "Test present. <<DONE>>", "x", "x", "x", "x"]}
def team(): return [agent(n, *SAY[n]) for n in SAY]

class Substring(TerminationStrategy):
    async def should_agent_terminate(self, agent, history): return "APPROVE" in history[-1].content
class ExactBySec(TerminationStrategy):
    async def should_agent_terminate(self, agent, history): return history[-1].content.rstrip().endswith("<<DONE>>")

class PingPong(SelectionStrategy):
    """A scripted selector that only ever alternates Coder and Linter (a stand-in for a selector that fixates on two speakers)."""
    async def select_agent(self, agents, history):
        last = history[-1].name if history and history[-1].name in ("Coder", "Linter") else "Linter"
        return agents[1] if last == "Coder" else agents[0]

class FairWindow(PingPong):
    """Ping-pong, unless some agent has not spoken for `window` messages: then the longest-idle agent goes."""
    window: int = 4
    async def select_agent(self, agents, history):
        seen = {a.name: -1 for a in agents}
        for i, m in enumerate(history):
            if m.name in seen: seen[m.name] = i
        idle = [a for a in agents if len(history) - seen[a.name] >= self.window]
        return min(idle, key=lambda a: seen[a.name]) if idle else await super().select_agent(agents, history)

async def run(label, sel, term, scoped=False):
    K.CALLS.clear()
    members = team()
    if scoped: term.agents = [members[2]]      # scope by the agent object (its id), not by its name
    chat = AgentGroupChat(agents=members, selection_strategy=sel, termination_strategy=term)
    await chat.add_chat_message("Review the patch.")
    out = [(m.name, m.content) async for m in chat.invoke()]
    print(f"{label:<36} turns={len(out)} order={''.join(n[0] for n,_ in out)} last={out[-1][0]:<6} model_calls={len(K.CALLS)} prompt_tokens={sum(c[2] for c in K.CALLS)}")

async def main():
    await run("A substring APPROVE, all agents", SequentialSelectionStrategy(), Substring(maximum_iterations=12))
    await run("B exact sentinel, scoped to Sec", SequentialSelectionStrategy(), ExactBySec(maximum_iterations=12), scoped=True)
    await run("C same as B, maximum_iterations=4", SequentialSelectionStrategy(), ExactBySec(maximum_iterations=4), scoped=True)
    await run("D PingPong selection, scoped to Sec", PingPong(), ExactBySec(maximum_iterations=12), scoped=True)
    await run("E FairWindow(4) selection", FairWindow(window=4), ExactBySec(maximum_iterations=12), scoped=True)
    await run("F scoped to a different Sec object", SequentialSelectionStrategy(), ExactBySec(agents=[agent("Sec", "x")], maximum_iterations=7))
asyncio.run(main())
print("blocked connection attempts:", len(nonet.attempts))
```

```text
A substring APPROVE, all agents      turns=2 order=CL last=Linter model_calls=2 prompt_tokens=24
B exact sentinel, scoped to Sec      turns=6 order=CLSCLS last=Sec    model_calls=6 prompt_tokens=202
C same as B, maximum_iterations=4    turns=4 order=CLSC last=Coder  model_calls=4 prompt_tokens=95
D PingPong selection, scoped to Sec  turns=12 order=CLCLCLCLCLCL last=Linter model_calls=12 prompt_tokens=561
E FairWindow(4) selection            turns=7 order=CLSCLCS last=Sec    model_calls=7 prompt_tokens=265
F scoped to a different Sec object   turns=7 order=CLSCLSC last=Coder  model_calls=7 prompt_tokens=271
blocked connection attempts: 0
```

**Reading.** A is the same substring bug on a second framework: two turns, stopped on the Linter's "Do NOT APPROVE". B, with an exact sentinel scoped to the auditor, ended at turn 6 on the auditor's second line. C shows the cap (`maximum_iterations=4`) ending a chat that had not finished. D is the ping-pong selection, twelve turns and no auditor, and E, the same selection with a four-message fairness window, got the auditor in at turn 3 and ended the chat at turn 7. Row F is a trap that costs an afternoon: the termination strategy was scoped to **a different `Sec` object** with the same name, so its scope never matched, it never fired, and the chat ran to the cap of seven. The scope compares agent **ids**, not names (the base class tests `a.id == agent.id`), so build the agent first and pass that object.

### Program 6: Microsoft Agent Framework

Agent Framework replaces both. A group chat is a **workflow** built from a builder, with a `selection_func` that gets a `GroupChatState` and returns a name, a `termination_condition` that gets the conversation and returns a bool, and a `max_rounds`. Here is a scripted client that is a real `BaseChatClient`, and then the same review.

```python
"""maf_scripted.py: a scripted stand-in for the model, as a real Agent Framework chat client."""
import nonet  # noqa: F401
import tiktoken
from agent_framework import BaseChatClient, ChatResponse, ChatResponseUpdate, Message, ResponseStream

ENC = tiktoken.get_encoding("cl100k_base")
CALLS = []   # (label, messages in the request, prompt tokens)

class ScriptedChatClient(BaseChatClient):
    def __init__(self, label, script):
        super().__init__()
        self.label, self.script, self.n = label, list(script), 0
    def _next(self, messages):
        text_in = "\n".join(m.text or "" for m in messages)
        CALLS.append((self.label, len(messages), len(ENC.encode(text_in))))
        r = self.script[min(self.n, len(self.script) - 1)]
        self.n += 1
        return r
    def _inner_get_response(self, *, messages, stream, options, **kwargs):
        reply = self._next(messages)
        if stream:
            async def gen():
                yield ChatResponseUpdate(role="assistant", contents=[{"type": "text", "text": reply}])
            return ResponseStream(gen())
        async def once():
            return ChatResponse(messages=[Message(role="assistant", contents=[reply])])
        return once()
```

```python
# Program 6: Microsoft Agent Framework (the successor to AutoGen and Semantic Kernel). Scripted stand-in client, real Agent and orchestrations.
import asyncio, logging
logging.getLogger("agent_framework").setLevel(logging.ERROR)   # the stand-in client does no function calling: silence that notice
import maf_scripted as M, nonet
from importlib.metadata import version
from agent_framework import Agent
from agent_framework.orchestrations import SequentialBuilder, GroupChatBuilder, GroupChatState
print("agent-framework", version("agent-framework"), "| agent-framework-orchestrations", version("agent-framework-orchestrations"))

def agent(name, *lines):
    return Agent(client=M.ScriptedChatClient(name, lines), name=name, description=f"{name} reviews the patch", instructions=f"You are {name}.")

SAY = {"Coder": ["Patch ready."] * 6, "Linter": ["Do NOT APPROVE yet."] + ["Style ok."] * 5,
       "Sec": ["I will not APPROVE without a test.", "Test present. <<DONE>>"] + ["x"] * 4}

async def show(label, workflow, task="Review the patch."):
    M.CALLS.clear()
    result = await workflow.run(task)
    final = result.get_outputs()[-1]
    print(f"{label:<34} model_calls={len(M.CALLS)} prompt_tokens={sum(c[2] for c in M.CALLS):>3} order={''.join(c[0][0] for c in M.CALLS)} final={final.text!r}")

def round_robin(state: GroupChatState) -> str:
    names = list(state.participants.keys())
    return names[state.current_round % len(names)]

def exact_stop(conversation):
    return bool(conversation) and (conversation[-1].author_name == "Sec") and conversation[-1].text.rstrip().endswith("<<DONE>>")

async def main():
    mk = lambda: [agent(n, *SAY[n]) for n in SAY]
    await show("sequential", SequentialBuilder(participants=mk()).build())
    await show("group chat, exact stop", GroupChatBuilder(participants=mk(), selection_func=round_robin, termination_condition=exact_stop).build())
    await show("group chat, substring APPROVE", GroupChatBuilder(participants=mk(), selection_func=round_robin,
        termination_condition=lambda c: any("APPROVE" in (m.text or "") for m in c)).build())
    await show("group chat, max_rounds=4 only", GroupChatBuilder(participants=mk(), selection_func=round_robin, max_rounds=4).build())
asyncio.run(main())
print("blocked connection attempts:", len(nonet.attempts))
```

```text
GroupChatOrchestrator reached max_rounds=4; forcing completion.
agent-framework 1.29.0 | agent-framework-orchestrations 1.4.2
sequential                         model_calls=3 prompt_tokens= 24 order=CLS final='I will not APPROVE without a test.'
group chat, exact stop             model_calls=6 prompt_tokens= 99 order=CLSCLS final='The group chat has reached its termination condition.'
group chat, substring APPROVE      model_calls=2 prompt_tokens= 11 order=CL final='The group chat has reached its termination condition.'
group chat, max_rounds=4 only      model_calls=4 prompt_tokens= 46 order=CLSC final='The group chat has reached the maximum number of rounds.'
blocked connection attempts: 0
```

**Reading.** The sequential workflow made three calls (the final answer is the last agent's line). The group chat with an exact-stop function ran six turns, `CLSCLS`, and ended when the auditor wrote the sentinel. The substring version stopped after two turns, at the Linter's negation: the same bug, third framework. The `max_rounds=4` run ended with the framework's own message "The group chat has reached the maximum number of rounds", and logged "GroupChatOrchestrator reached max_rounds=4; forcing completion" (the line at the top of the output is the library's log). So in all three frameworks the stop rule is **yours**: nothing in them knows that "APPROVE" inside "not APPROVE" is not an approval.

---

## 5. Practical CLI Workflows: Checking a Framework Before You Depend on It

Four checks, all read-only, that take under a minute. They are what I ran to write this lesson.

### Step 1: what is installed

```text
$ uv pip list | grep -E "autogen|semantic-kernel|agent-framework|tiktoken"
agent-framework                                1.29.0
agent-framework-core                           1.29.0
agent-framework-orchestrations                 1.4.2
autogen-agentchat                              0.7.5
autogen-core                                   0.7.5
autogen-ext                                    0.7.5
semantic-kernel                                1.48.0
tiktoken                                       0.14.0
```

The `agent-framework` package is a meta-package: `agent-framework-core` is the library, and `agent-framework-orchestrations` holds the builders used in Program 6.

### Step 2: is the project maintained

```text
$ python status.py
```

The script asks the GitHub API for each repository's `archived` flag and last push, and PyPI's JSON endpoint for the newest release (public, read-only GET requests, no key):

```python
# status.py: read the public status of three repositories and the newest PyPI release of four packages (no key, read-only GET requests).
import json, urllib.request
def get(url):
    with urllib.request.urlopen(url, timeout=20) as r:
        return json.load(r)
for repo in ["autogen", "semantic-kernel", "agent-framework"]:
    d = get(f"https://api.github.com/repos/microsoft/{repo}")
    print(f"{repo:<16} archived={d['archived']!s:<5} last push={d['pushed_at']}")
for pkg in ["autogen-agentchat", "semantic-kernel", "agent-framework", "openai-agents"]:
    d = get(f"https://pypi.org/pypi/{pkg}/json")
    v = d["info"]["version"]
    print(f"{pkg:<18} newest on PyPI {v:<8} uploaded {d['releases'][v][0]['upload_time'][:10]}")
```

```text
autogen          archived=True  last push=2026-11-12T10:19:36Z
semantic-kernel  archived=False last push=2026-12-25T14:45:01Z
agent-framework  archived=False last push=2026-12-29T10:12:57Z
autogen-agentchat  newest on PyPI 0.7.5    uploaded 2025-09-30
semantic-kernel    newest on PyPI 1.48.0   uploaded 2026-12-08
agent-framework    newest on PyPI 1.29.0   uploaded 2026-12-18
openai-agents      newest on PyPI 0.30.0   uploaded 2026-12-24
```

Read it carefully: **a recent push does not mean "maintained"**. The AutoGen repository shows a push on 2026-11-12 and is archived, and its newest PyPI release dates from 2025-09-30 (I did not look at what the last push changed). The signal is the `archived` flag plus the project's own statement, not the push date.

### Step 3: read a signature before you trust a tutorial

```text
$ python -c "import inspect; from autogen_agentchat.conditions import TokenUsageTermination, TextMentionTermination; print(inspect.signature(TokenUsageTermination.__init__)); print(inspect.signature(TextMentionTermination.__init__))"
```

```text
(self, max_total_token: int | None = None, max_prompt_token: int | None = None, max_completion_token: int | None = None) -> None
(self, text: str, sources: Optional[Sequence[str]] = None) -> None
```

Two keyword names that a tutorial can get wrong, settled by one command. The same habit catches a `max_total_tokens` that does not exist.

### Step 4: prove the network guard works

```text
$ python -c "import nonet, urllib.request; urllib.request.urlopen('https://example.com', timeout=5)"
```

```text
URLError <urlopen error nonet: blocked connection to ('172.66.147.243', 443)>
attempts recorded: ["('2606:4700:9a95:72db:f2a9:57d:ef6b:ff98', 443, 0, 0)", "('104.20.23.154', 443)", "('172.66.147.243', 443)"]
```

The attempt raised and was recorded. Every program above ends by printing `len(nonet.attempts)`, and it was 0 each time.

---

## 6. Going Deeper

**Which one for a new project.** The documents I opened say: new users start with Microsoft Agent Framework, and existing AutoGen users migrate. For Semantic Kernel the README says it "is now Microsoft Agent Framework" and links a migration guide; the repository is not archived and still released 1.48.0 on 2026-12-08. For a new Python project the decision these pages support is Agent Framework; for an existing one it is "migrate when the cost of staying on an experimental or archived API exceeds the cost of moving". I did not build a migration. I ran Agent Framework's group chat, sequential workflow and scripted client (Program 6), and I did not run its handoff, Magentic, checkpointing or human-approval features; what I say about them comes from the documentation pages and is **from the documentation, not run**. Those pages describe handoff as a mesh with no central orchestrator, group chat as a star with an orchestrator in the middle, a default of 50 autonomous turns per agent in handoff autonomous mode (with a per-agent limit you can set, `turn_limits`), and tool approval through `@tool(approval_mode="always_require")`. Group-chat agents do not share one session object; the orchestrator synchronises each agent's session with the conversation before each turn, and in Python it keeps user content and the **text** of other messages while filtering function calls and tool results from the broadcast. That filtering is also a safety property: an agent's tool output is not copied to every other agent.

**What AutoGen's lower layer is.** `autogen-core` is an event-driven actor runtime, and `autogen-agentchat` is the team layer built on it; a group chat is a manager actor plus participant actors exchanging messages by topic, which is why `SelectorGroupChat` names its manager `SelectorGroupChatManager`. I did not use `autogen-core` directly, and I did not run `MagenticOneGroupChat` (a planning-ledger team that the migration guide maps to Agent Framework's Magentic builder) or AutoGen Studio.

**The selector's own failure handling.** The installed source gives `SelectorGroupChat` a retry loop (`max_selector_attempts`, default 3): if the model's answer names no participant, or names two, or names the previous speaker when repeats are not allowed, it appends a corrective message and asks again; after the last attempt it falls back to the previous speaker, or to the first participant on the first turn. The lab runs this: a selector that cannot produce a valid name costs three calls per turn **and then repeats the previous speaker**, even though `allow_repeated_speaker` is false by default. So a flaky selector shows up in the bill (three calls a turn) and in the transcript (one member speaking over and over) before it shows up as an error. Watch `selector_calls / turns` as a metric.

**Quadratic cost is the default, not a bug.** Because each agent re-reads the thread, the prompt tokens of a *n*-turn chat grow as `n^2`, and the lab confirms the formula at 24 turns (predicted 9,048, measured 9,040). Anything that trims the thread helps: a smaller `model_context` per agent, summarising older turns, or splitting the chat into stages with their own threads. Semantic Kernel's `AgentGroupChat` has `reduce_history` for the same reason (I saw it in the class; I did not run it).

**Stop rules compose, and order matters.** `|` and `&` on AutoGen conditions build a tree, and every leaf is checked on every delta. The lab shows `&` remembering that one side was true on an earlier turn. A condition that has fired must be reset before reuse: the documentation says "Conditions are stateful but reset automatically when a `run()` or `run_stream()` call finishes". Two runs on one team with a cap of four both ended on the cap.

**What I did not test.** I did not test any real model as a selector or a speaker, so I cannot say how often a real selector fixates, repeats a name, or names a non-member. I did not run these frameworks against a hosted provider, a local OpenAI-compatible server, or any tool that has side effects. I did not time anything: the scripted clients answer instantly, so every latency statement here is a count of sequential model calls. I did not test the .NET or Go versions of Agent Framework or Semantic Kernel, and every C# snippet in the old version of this lesson is deleted, not replaced. I did not verify any claim about how many companies use any of these frameworks, and the lesson makes none.

---

## 7. Hands-On Lab: Combine, Predict the Cost, Break the Selector

**Goal.** Combine stop conditions with `&`, predict a long run's cost from a short one, and watch a selector fail. Outputs are from the lab code, run on this machine.

### Step 1: AND, and reusing a team

Two sign-offs are required (`SecurityAuditor` ends with `<<DONE>>` **and** `Linter` ends with `<<LINT_OK>>`), the second case has a sign-off that never comes, and the last case runs one team twice.

```python
# Lab 1: AND, and reuse of one condition object across two runs.
import asyncio
import ag_scripted as S, nonet
from autogen_agentchat.agents import AssistantAgent
from autogen_agentchat.teams import RoundRobinGroupChat
from autogen_agentchat.conditions import MaxMessageTermination, FunctionalTermination

SCRIPT = {"Coder": ["Patch ready.", "Binding used.", "Test added.", "x"],
          "Linter": ["Looking.", "All clean. <<LINT_OK>>", "x", "x"],
          "SecurityAuditor": ["Looking.", "Test present. <<DONE>>", "x", "x"]}
def make(name):
    turn = {"n": 0}
    def policy(messages):
        k = turn["n"]; turn["n"] += 1
        return SCRIPT[name][k]
    return AssistantAgent(name, S.ScriptedClient(name, policy), system_message=f"You are {name}.")
def says(source, marker):
    return FunctionalTermination(lambda msgs: any(m.source == source and m.to_text().rstrip().endswith(marker) for m in msgs))

async def main():
    both = says("SecurityAuditor", "<<DONE>>") & says("Linter", "<<LINT_OK>>")
    team = RoundRobinGroupChat([make(n) for n in SCRIPT], termination_condition=both | MaxMessageTermination(20))
    res = await team.run(task="Review the patch.")
    print("AND of two signs-offs:", len(res.messages), "messages;", res.stop_reason)
    only_sec = says("SecurityAuditor", "<<DONE>>") & says("Linter", "<<NEVER>>")
    team = RoundRobinGroupChat([make(n) for n in SCRIPT], termination_condition=only_sec | MaxMessageTermination(10))
    res = await team.run(task="Review the patch.")
    print("AND where one side never comes:", len(res.messages), "messages;", res.stop_reason)
    cond = MaxMessageTermination(4)
    t1 = RoundRobinGroupChat([make(n) for n in SCRIPT], termination_condition=cond)
    r1 = await t1.run(task="Review the patch.")
    r2 = await t1.run(task="Continue.")
    print("same team, run twice, cap 4:", len(r1.messages), "then", len(r2.messages), "new messages;", r2.stop_reason)
asyncio.run(main())
print("blocked connection attempts:", len(nonet.attempts))
```

```text
AND of two signs-offs: 7 messages; Functional termination condition met, Functional termination condition met
AND where one side never comes: 10 messages; Maximum number of messages 10 reached, current message count: 10
same team, run twice, cap 4: 4 then 4 new messages; Maximum number of messages 4 reached, current message count: 4
blocked connection attempts: 0
```

**Reading.** The `AND` stopped at message 7, the auditor's sign-off, although the Linter's came earlier at message 5: the condition **remembers** a side that was true. The second case never got the second sign-off and stopped on the cap at message 10, so an `AND` needs a cap next to it as much as any other condition. The third case shows a second `run` on the same team starting fresh: both runs ended on the cap, 4 messages each.

### Step 2: predict the cost of a longer chat

From the first six prompts the program fits the slope, predicts the total for 6, 12 and 24 turns with `n x first + slope x n(n-1)/2`, then runs them.

```python
# Lab 2: predict the prompt tokens of a longer round-robin run from the first six calls, then measure it.
import asyncio
import ag_scripted as S, nonet
import p3_cost as P
from autogen_agentchat.teams import RoundRobinGroupChat
from autogen_agentchat.conditions import MaxMessageTermination

async def run(turns):
    cl = []
    team = RoundRobinGroupChat(P.agents(cl), termination_condition=MaxMessageTermination(turns + 1))
    await team.run(task="Review the patch.")
    calls = sorted((c for cc in cl for c in cc.calls), key=lambda c: c[4])
    return [c[2] for c in calls]

first = asyncio.run(run(6))
slope = (first[-1] - first[0]) / 5
print("first six calls:", first, "-> slope per call", slope)
for n in (6, 12, 24):
    pred = n * first[0] + slope * n * (n - 1) / 2
    meas = sum(asyncio.run(run(n)))
    print(f"turns={n:>2}  predicted={pred:>8.0f}  measured={meas:>6}")
```

```text
first six calls: [9, 40, 73, 105, 136, 169] -> slope per call 32.0
turns= 6  predicted=     534  measured=   532
turns=12  predicted=    2220  measured=  2216
turns=24  predicted=    9048  measured=  9040
```

**Reading.** The slope is exactly 32 tokens per message, and the prediction is within 0.4 percent of the measurement at 6 turns and 0.09 percent at 24. At 24 turns the chat costs 9,040 prompt tokens, **17 times** the six-turn run for four times the turns. This is the number to put next to a "just add another round" decision.

### Step 3: a selector that cannot name a member

The scripted selector always answers with something that is not a single valid name (`banana`, then two names), and then with a valid name every time (`SecurityAuditor`). Finally `selector_func` returns a name that is not in the team.

```python
# Lab 3: what SelectorGroupChat does when the selector's answer is not a valid name, and when selector_func returns a bad name.
import asyncio, logging
logging.disable(logging.WARNING)   # the library logs one warning per failed selection; keep the output readable
import ag_scripted as S, nonet
from autogen_agentchat.agents import AssistantAgent
from autogen_agentchat.teams import SelectorGroupChat
from autogen_agentchat.conditions import MaxMessageTermination

def members():
    return [AssistantAgent(n, S.ScriptedClient(n, lambda m, n=n: f"{n} here."), system_message=f"You are {n}.",
                           description=f"{n} reviews") for n in ["Coder", "Linter", "SecurityAuditor"]]

async def main():
    for answer in ["banana", "Coder and Linter", "SecurityAuditor"]:
        sel = S.ScriptedClient("selector", lambda m, a=answer: a)
        team = SelectorGroupChat(members(), model_client=sel, termination_condition=MaxMessageTermination(4))
        res = await team.run(task="Review the patch.")
        print(f"selector always answers {answer!r:<20} speakers={[m.source for m in res.messages[1:]]} selector_calls={len(sel.calls)}")
    sel = S.ScriptedClient("selector", lambda m: "Linter")
    team = SelectorGroupChat(members(), model_client=sel, termination_condition=MaxMessageTermination(4),
                             selector_func=lambda msgs: "Nobody")
    try:
        await team.run(task="Review the patch.")
    except Exception as e:
        print("selector_func returns 'Nobody' ->", type(e).__name__, str(e)[:150])
asyncio.run(main())
print("blocked connection attempts:", len(nonet.attempts))
```

```text
selector always answers 'banana'             speakers=['Coder', 'Coder', 'Coder'] selector_calls=9
selector always answers 'Coder and Linter'   speakers=['Coder', 'Coder', 'Coder'] selector_calls=9
selector always answers 'SecurityAuditor'    speakers=['SecurityAuditor', 'SecurityAuditor', 'SecurityAuditor'] selector_calls=7
selector_func returns 'Nobody' -> ValueError Selector function returned an invalid speaker name: Nobody. Expected one of: ['Coder', 'Linter', 'SecurityAuditor'].
blocked connection attempts: 0
```

**Reading.** With `banana` the team asked the selector **9 times for 3 turns** (3 attempts per turn) and gave all three turns to the Coder: the first turn has no previous speaker, so the framework takes the first participant, and each later turn falls back to the previous speaker. Two names in one answer fail the same way. A selector that always answers `SecurityAuditor` is valid on turn 1 (1 call) and then tries to repeat, which is not allowed, so it is retried three times per turn and **falls back to the repeat anyway**: 1 + 3 + 3 = 7 calls, one member talking. A bad name from your own `selector_func` is different: it raises `ValueError` at once and names the valid choices, which is the better failure. The library also logs a warning for each failed selection; the lab turns warnings off to keep the output short.

### Change one thing and predict

In Program 1 the task text contains the sentinel: "Write <<DONE>> when it is safe." You compare `TextMentionTermination("<<DONE>>")` with and without `sources=["SecurityAuditor"]`. **Predict** how many messages each run has before it stops.

<details>
<summary>Answer</summary>

Without `sources`, the first message in the delta is the task itself, so the run stops with **1 message**. With `sources=["SecurityAuditor"]`, the task (source `user`) is skipped, the Linter and Coder are skipped, and the run stops at **message 7**, the auditor's second turn. The lab code and output are real:

```python
# Lab 4 (change one thing): the marker is also in the task text. Which of the two conditions stops at once?
import asyncio
import ag_scripted as S, nonet
from autogen_agentchat.agents import AssistantAgent
from autogen_agentchat.teams import RoundRobinGroupChat
from autogen_agentchat.conditions import TextMentionTermination, MaxMessageTermination

LINES = {"Coder": ["Patch ready.", "Binding used."], "Linter": ["Looking.", "Clean."], "SecurityAuditor": ["Looking.", "Test present. <<DONE>>"]}
def make(name):
    it = iter(LINES[name])
    return AssistantAgent(name, S.ScriptedClient(name, lambda m: next(it)), system_message=f"You are {name}.")

async def run(label, cond):
    team = RoundRobinGroupChat([make(n) for n in LINES], termination_condition=cond | MaxMessageTermination(12))
    res = await team.run(task="Review the patch. Write <<DONE>> when it is safe.")
    print(f"{label:<28} messages={len(res.messages)} last={res.messages[-1].source}")

asyncio.run(run("no sources", TextMentionTermination("<<DONE>>")))
asyncio.run(run("sources=['SecurityAuditor']", TextMentionTermination("<<DONE>>", sources=["SecurityAuditor"])))
print("blocked connection attempts:", len(nonet.attempts))
```

```text
no sources                   messages=1 last=user
sources=['SecurityAuditor']  messages=7 last=SecurityAuditor
blocked connection attempts: 0
```

The practical rule is the one the golden rule gives: scope a text stop to the source that is allowed to end the chat, and never put the marker in the task or in any prompt, because the prompt is also in the thread the condition reads.
</details>

### Stretch

Write a `TerminationCondition` subclass (not `FunctionalTermination`) that stops when the **same** speaker has spoken three times in a row, which is the symptom of the fallback in Step 3, and test it against the `banana` selector. Then give the `SecurityAuditor` in Program 5 a fairness window and measure how many turns it gets over twelve. No solution is given.

### What you should have noticed

All three frameworks make the same two things yours: **when to stop** and **who speaks**. Both defaults fail quietly: a substring stop fires on a negation (or on the task), a selector that fixates gives one member no turns, and a selector that errs costs three calls a turn and repeats a speaker. And the cost is not the number of agents: it is the number of turns squared, plus one more call per turn if a model picks the speaker.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A review team reports "approved" after two turns, but nobody approved.</b></summary>

**Situation.** A team ends early and the final message is a reviewer asking for changes. The stop condition is a text match on the word "APPROVE" (or "FINISHED", "DONE").

**Question.** What do you check, and what is the fix?

**Answer.** Print the `stop_reason` and the last message (Program 1 does both). If the reason is "Text ... mentioned" and the message is a negation or a request, the condition is a substring test. Fix it in three parts, each measured above: use an exact sentinel that the message must **end** with, scope it to the one source allowed to end the chat, and keep the sentinel out of the task and prompts (Program 1 line F, Lab step 4). Keep a message cap and a token cap beside it. Add a regression test with the negations you have seen ("do not", "not yet", "will not") and assert that the run does not stop on them.
</details>

<details>
<summary><b>Checkpoint 2: One reviewer never contributes, and the bill is higher than the number of agents suggests.</b></summary>

**Situation.** A four-member team with a model-based selector shows one member with zero turns in the transcript, and the model-call count is more than twice the number of turns.

**Question.** What do you check?

**Answer.** Count turns per source and selector calls per turn from the run (Program 2 and Lab step 3 show how). Zero turns for a member means the selector never names it: add a fairness function that forces the longest-idle member after a window, and test it with a scripted selector that always names two others. More than one selector call per turn means the selector's answers are being rejected and retried (up to three attempts, then a repeat of the previous speaker): fix the selector prompt or replace the model call by a rule where the order is predictable. Alert on `selector_calls / turns` above 1 and on any member's share of turns below a floor.
</details>

<details>
<summary><b>Checkpoint 3: A handoff team keeps "working" without any member changing.</b></summary>

**Situation.** A `Swarm` run goes on and on, the same agent is active, and every step is a tool call that returns an error.

**Question.** Why, and how do you make it stop and stay stopped?

**Answer.** Look at the tool result in the transcript: Program 3's last line shows "Error: tool 'transfer_to_Linter' not found", because the registered name is lower case and the model wrote it differently. The framework returns the error to the agent and lets it try again, so only a termination condition ends the run. Put a message cap (and a handoff-count cap) on every swarm, log the tool name that failed, and test the handoff targets with the exact registered names (`transfer_to_<name>` in lower case in AutoGen 0.7.5). With a real model, run the team on a few tasks before shipping and count handoff errors per run.
</details>

---

## Key takeaways

- **What is the status of AutoGen?** Archived: its documentation and README say Microsoft is not providing bug fixes, security fixes, new features or support, and new users should start with Microsoft Agent Framework (checked on 2026-12-29; the newest `autogen-agentchat` on PyPI is 0.7.5 from 2025-09-30).
- **What is the relation of Semantic Kernel and Agent Framework?** The Semantic Kernel README calls Agent Framework its successor. Semantic Kernel is still released (1.48.0), and its agent orchestration classes are marked experimental in the installed code.
- **Why not stop a group chat on the word "APPROVE"?** Because the test is a substring match: it fired on "Do NOT APPROVE yet" at message 3, on "I will not APPROVE" even when scoped to the auditor, and on the task text at message 1. Use an exact sentinel the message ends with, scoped to one source.
- **What does a model-based selector cost?** One more model call before every turn, with the whole thread plus the role list in its prompt: 12 calls instead of 6 and 1,678 prompt tokens instead of 532 for six turns in this run.
- **How fast does a group chat's cost grow?** With the square of the turns: each agent re-reads the thread. Prompt tokens `9n + 32 n(n-1)/2` predicted 9,048 at 24 turns and 9,040 were measured.
- **What happens when a selector cannot name a valid speaker?** `SelectorGroupChat` retries up to three times (three calls per turn), then falls back to the previous speaker, even though repeated speakers are off by default.
- **How do you make sure every member speaks?** Add a `selector_func` that returns the longest-idle member after a window and `None` otherwise; a window of 4 gave the auditor 3 of 12 turns, and a window that is too tight turns the team into a round robin.
- **What must sit next to every stop rule?** A hard cap on messages (and a token cap): an `AND` of sign-offs that never arrive, a sentinel the model forgets, and a swarm stuck on a bad tool name all end only on the cap.

---

## Glossary: terms in one line

- **group chat**: several agents sharing one message thread, with a rule for who speaks next and a rule for when to stop.
- **selector**: the part of a group chat that chooses the next speaker, as a model call, a function or a fixed order.
- **termination condition**: an object that looks at the new messages after each turn and decides whether the run ends.
- **delta**: the messages added since the termination condition was last called.
- **sentinel**: an exact marker string, such as `<<DONE>>`, that only the allowed source may end its message with.
- **fairness window**: a rule that forces the longest-idle member to speak after a set number of messages.
- **handoff**: a transfer of control to another agent, done in AutoGen's `Swarm` by a tool call named `transfer_to_<name>`.
- **orchestration**: Semantic Kernel's name for a ready-made multi-agent pattern (sequential, concurrent, group chat, handoff, Magentic).
- **workflow**: Agent Framework's graph of agents and functions, from which its group chat, sequential and handoff patterns are built.
- **scripted stand-in**: a model client that returns prepared replies, so the framework around it can be tested without a model.

---

## Further Reading & Sources

Opened for this lesson on 2026-12-29:

- [AutoGen documentation home](https://microsoft.github.io/autogen/stable/) - the archived notice, the package list and the advice to use Microsoft Agent Framework.
- [AutoGen termination conditions](https://microsoft.github.io/autogen/stable/user-guide/agentchat-user-guide/tutorial/termination.html) - the built-in conditions, `|` and `&`, reset, and the delta sequence.
- [AutoGen SelectorGroupChat](https://microsoft.github.io/autogen/stable/user-guide/agentchat-user-guide/selector-group-chat.html) - `selector_prompt`, `selector_func`, `candidate_func`, `allow_repeated_speaker`.
- [AutoGen repository README](https://github.com/microsoft/autogen) (read as raw text) - the archived notice and the migration pointer; the repository's `archived` flag was read from the GitHub API.
- [Microsoft Agent Framework overview](https://learn.microsoft.com/en-us/agent-framework/overview/) - what it is, install command, and its relation to AutoGen and Semantic Kernel.
- [AutoGen to Agent Framework migration guide](https://learn.microsoft.com/en-us/agent-framework/migration-guide/from-autogen/) - how round-robin and Magentic teams map to builders.
- [Agent Framework group chat orchestration](https://learn.microsoft.com/en-us/agent-framework/workflows/orchestrations/group-chat) and [handoff orchestration](https://learn.microsoft.com/en-us/agent-framework/workflows/orchestrations/handoff) - `GroupChatBuilder`, `selection_func`, `HandoffBuilder`, context synchronisation, autonomous mode (handoff parts not run here).
- [Semantic Kernel agent orchestration](https://learn.microsoft.com/en-us/semantic-kernel/frameworks/agent/agent-orchestration/) and [Semantic Kernel agent framework](https://learn.microsoft.com/en-us/semantic-kernel/frameworks/agent/) - the orchestration patterns and the experimental notice.
- [Semantic Kernel README](https://github.com/microsoft/semantic-kernel) (read as raw text) - the statement that it is now Microsoft Agent Framework.
- The installed source of `autogen_agentchat` (termination conditions, `SelectorGroupChat`), `semantic_kernel.agents` and `agent_framework`, read while writing, for the behaviours that the programs then confirmed by running.
- Every scenario, line of dialogue and number in the programs: this lesson. Nothing in it comes from a real incident or a real company.

## Next

[The OpenAI Agents SDK](../13-the-openai-agents-sdk/README.md)
