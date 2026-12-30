# Swarm and Handoff Patterns

> **Prerequisites:** [Hierarchical Agent Teams](../04-hierarchical-agent-teams/README.md), [The Supervisor Pattern](../03-the-supervisor-pattern/README.md), and [Track 10, Module 07: The Agent Loop: Termination and Limits](../../10-ai-agents/07-the-agent-loop-termination-and-limits/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 90m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Swarm and Handoff Systems:**
> **A handoff is a state change, so treat it like one: record who is active, decide what the next agent may see, and refuse a handoff that goes back to someone who has already passed the conversation on.** A handoff tool that only says "transfer" will, sooner or later, be called by two agents that each think the other owns the problem. Keep a rule that ends such a loop, pass the next agent a note and not the whole history, and test whether the model hands over only when it should.

---

After this lesson you can build a system of peer agents that pass a conversation to each other, say when that design is cheaper or worse than a supervisor, and stop the loop that this design is known for. You will have counted the model calls of a sticky "active agent" against a supervisor for six made-up conversations (a 12-turn conversation with 5 topic switches: 17 calls against 36), run the real `langgraph-swarm` package and a supervisor-with-tools on the same three-turn conversation with scripted stand-in models (4 model calls against 9, and shipping saw the billing agent's marker text in the first and not in the second), reproduced a ping-pong between two peers on the real package that ran until the recursion limit (25 node runs) and ended it in 2 with a guarded handoff tool, measured what a handoff passes along (661 tokens read by the next agent with the stock tool, 23 or 37 with a filtering tool, and the cost of filtering when the note is empty), and measured whether two small real models hand over only when they should (they did not under a plain instruction: one handed over 6 of 6 requests that were the active agent's own). The programs run on **Python 3.12.14, langgraph 1.3.6, langgraph-swarm 0.1.0, langchain 1.7.1, langchain-core 1.9.8, tiktoken 0.14.0, transformers 5.27.1 and torch 2.16.0 (CPU), on 2026-12-29**. No key, no hosted model and no telemetry are used; every model that is not a real local one is a scripted stand-in and is said to be.

## 1. The question this lesson answers

Lessons 03 and 04 put a supervisor in the middle: every decision about who works next goes through one agent. Many conversations do not fit that shape. A user talks to a billing agent, asks something about a parcel, and wants to carry on talking to whoever knows about parcels, not to a manager who relays the answer. In this design the specialists are **peers**: each has a tool that transfers the conversation to another, and the system remembers which one is **active**, so the next message goes straight to it. This is the **swarm** or **handoff** pattern.

The question is: **when is it the right design, and how do you stop it from doing the thing it is most likely to do, which is to pass a conversation back and forth forever?** Three subjects, each measured below.

What it costs: a sticky active agent answers in one call when the topic has not changed, and a supervisor needs a call to choose and a call to finish on every turn. But everything is shared: every agent reads the same message list, so what one wrote is in front of all the others.

What goes wrong: two peers that each believe the other owns the request will hand it back and forth with nothing changing. No single node decides that the work is done, because no node is in charge.

What decides how well it works: the model's judgement, at every turn, of whether to answer or hand over. A handoff on a request that the active agent should have answered is what starts the loop. This is a decision a small model can get wrong in a measurable way.

There is a tooling fact you should know before you write code. The `langgraph-swarm` repository's README (opened 2026-12-29) says it was **archived by its owner on 14 December 2026 and is read-only**. The package installs and runs on the versions used here, and this lesson uses it because its handoff tool and its `active_agent` state are the clearest way to see the mechanism. The LangChain documentation on handoffs (opened the same day) describes the same idea without the package: tools update a state variable such as `active_agent`, and either middleware changes the prompt and tools on each step (its stated default for most cases) or handoff tools route between agent nodes with `Command.PARENT`. So the pattern outlives the package. What you should take from the package is the mechanism, not a dependency.

The examples are **constructed for this lesson**: made-up agents, made-up requests, scripted stand-in models where I need a deterministic run, and two small real local models where the point is what a real model decides. Nothing in them comes from a real system or incident.

---

## 2. Visual Mental Models

### Two ways to route the same conversation

```mermaid
flowchart TD
    U1["User message"] --> S["Supervisor decides"]
    S --> W["Specialist answers"]
    W --> S2["Supervisor finishes"]
    U2["User message"] --> AA["Active agent answers"]
    AA -.->|"hands over when the topic changes"| PP["Peer agent"]
```

Top row: the supervisor design pays a deciding call and a finishing call on every turn. Bottom row: the swarm design pays one call on a turn in which the topic stays, and one extra call on a turn that changes it, because the active agent has to decide to hand over, and then the peer answers.

### What a handoff changes

```mermaid
flowchart TD
    A["Active agent: billing"] --> T["Calls transfer_to_shipping"]
    T --> M["Tool result is added to the shared messages"]
    M --> N["active_agent is set to shipping"]
    N --> B["Next model call is shipping's, with the shared messages"]
```

Two things change: a field in the state (`active_agent`) and the messages. The `langgraph-swarm` source builds the handoff as a `Command` that goes to the peer's node and writes the state's messages plus a tool message into the parent state. The tool message completes the pair for the call that asked for the handoff; without it the receiving agent sees a call with no result, which the LangChain documentation says leaves the conversation history malformed.

### The ping-pong, and the guard

```mermaid
flowchart TD
    R["refunds: this is a fraud question"] --> F["fraud: this is a refund question"]
    F --> R
    F -.->|"guard: refunds has already handed over"| H["fraud answers or escalates to a human"]
```

Neither node is wrong by its own rules, and nothing in the graph ends the cycle. The guard is a rule in the handoff tool: a handoff back to an agent that has already passed the conversation on in this turn is refused, and the refusal is returned to the agent as a tool result so that it has to do something else.

---

## 3. Worked Example: One Conversation, Counted by Hand

Take a 12-turn conversation with three specialists, A, B and C, written as one letter per user turn: `AABBAABBAABB`. A is active at the start. Use these counting rules, which are mine and are stated so that you can change them.

**Swarm.** A turn on the active agent's own topic costs one call (the agent answers). A turn on another topic costs two: the active agent's call that hands over, and the new agent's call that answers. `AABBAABBAABB` has switches at turns 3, 5, 7, 9 and 11. That is 5 switches, so **12 + 5 = 17 calls**. Every agent reads the whole shared history before it answers. If each user message is 100 tokens and each answer 200, the history before turn k is 300 × (k − 1) tokens, so the 12 answering calls read 100 + 400 + 700 + ... = 19,800 + 1,200 = **21,000 tokens** in all.

**Supervisor with specialists as tools.** Each turn costs three calls: the supervisor chooses, the specialist answers, the supervisor finishes. That is 12 × 3 = **36 calls**. The specialist is called with a task string and reads only that: 12 × 100 = **1,200 tokens**. (I leave out what the supervisor itself reads, which grows too, so the 1,200 is what the specialists read, not the total cost of the design.)

So the swarm needs less than half the calls here (17 against 36), and its agents read about 17 times more tokens. The first number gets smaller when the topic changes less, and larger when it changes more. At `ABCABCABCABC`, which switches on 11 of 12 turns, it is 23 against 36. Neither number says which design is better; they say what each design pays for. The swarm saves decision calls and spends context. The supervisor spends calls and saves context. Section 4 runs the same comparison on the real framework.

---

## 4. Runnable Python Example: Five Programs on Handoffs

Everything printed below was run on the versions named at the top. Where a model is a scripted stand-in the program says so.

### Program 1: the arithmetic, for six conversations

Program 1 counts calls and tokens by the rules of the worked example for six made-up conversations of 12 turns each, from no switches to a switch on every turn.

```python
# Program 1: what a conversation costs under a sticky swarm and under a supervisor, counted exactly for a made-up conversation.
# A conversation is a string of topics, one letter per user turn (A, B, C are three specialists). Swarm: the active agent answers; if the turn's
# topic is another specialist's, the active agent first makes one call to hand off, then the new agent answers. Supervisor with sub-agents as tools:
# every turn costs the supervisor's choosing call, the specialist's call, and the supervisor's final call. (Counting rules are mine, stated in the text.)
# Context: in the swarm everyone shares one message list, in the supervisor design a specialist sees only its task. Each turn adds 100 tokens
# of user text and 200 tokens of answer; the supervisor's choice and final-call overhead are ignored.
USER, ANSWER = 100, 200
def swarm(conv, start="A"):
    active, calls, ctx_total, hist, hand = start, 0, 0, 0, 0
    for t in conv:
        if t != active: calls += 1; active = t; hand += 1       # the handoff call
        calls += 1                                               # the answering call
        ctx_total += hist + USER; hist += USER + ANSWER          # the answerer reads the whole shared history plus the new question
    return calls, ctx_total, hand
def supervisor(conv):
    calls, ctx_total, hist = 0, 0, 0
    for t in conv:
        calls += 3                                               # choose, specialist, final
        ctx_total += USER                                        # the specialist reads only its task
        hist += USER + ANSWER
    return calls, ctx_total, 0
print(f"{'conversation':<14} {'turns':>5} {'switches':>8} | {'swarm calls':>11} {'swarm ctx':>9} | {'supervisor calls':>16} {'sup ctx':>8}")
for conv in ("AAAAAAAAAAAA", "AAAAAABBBBBB", "AAAABBBBCCCC", "AABBAABBAABB", "ABCABCABCABC", "ABABABABABAB"):
    sc, sx, hand = swarm(conv); vc, vx, _ = supervisor(conv)
    print(f"{conv:<14} {len(conv):>5} {hand:>8} | {sc:>11} {sx:>9,} | {vc:>16} {vx:>8,}")
```

```text
conversation   turns switches | swarm calls swarm ctx | supervisor calls  sup ctx
AAAAAAAAAAAA      12        0 |          12    21,000 |               36    1,200
AAAAAABBBBBB      12        1 |          13    21,000 |               36    1,200
AAAABBBBCCCC      12        2 |          14    21,000 |               36    1,200
AABBAABBAABB      12        5 |          17    21,000 |               36    1,200
ABCABCABCABC      12       11 |          23    21,000 |               36    1,200
ABABABABABAB      12       11 |          23    21,000 |               36    1,200
```

The swarm's calls grow by one for each switch (12, 13, 14, 17, 23, 23) and stay below the supervisor's 36 even at 11 switches. The swarm's context total is the same 21,000 in every row, because the model reads the whole shared history whichever agent is active. The last two rows are the same count: `ABCABCABCABC` and `ABABABABABAB` both switch 11 times. The rows do not say that a swarm is cheap to run; they say that its cost is in the tokens its agents read, and that this cost does not depend on the topic pattern. The supervisor's cost is the reverse: constant in calls, small in specialist context.

<!-- play: genai-ma-handoff -->

### Program 2: the same three turns on the real swarm and on a supervisor with tools

Program 2 runs a three-turn conversation (billing, then shipping, then shipping again) twice. First on the real `langgraph-swarm` package: two agents, each with a stock handoff tool to the other, `default_active_agent="billing"`, and a checkpointer so that the active agent is kept between turns. Then on a supervisor that has the two specialists as tools, as in lesson 03. Every model is a scripted stand-in (`scripted.py`, no key, no network). The scripted billing reply contains a marker string, and the program checks whether the shipping agent's first model call received it.

```python
# scripted.py: a chat model object that returns scripted replies and remembers what it was shown.
# The framework around it is real; the "model" is a list. `seen` holds the text of every message each call received.
import warnings; warnings.simplefilter("ignore")
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult

class Scripted(BaseChatModel):
    script: list
    pos: int = 0
    calls: int = 0
    seen: list = []
    @property
    def _llm_type(self): return "scripted"
    def bind_tools(self, tools, **kw): return self            # tool definitions are ignored: the script already says which tool to call
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        self.calls += 1
        self.seen = self.seen + [" | ".join(str(m.content) for m in messages)]
        m = self.script[min(self.pos, len(self.script) - 1)]; self.pos += 1
        if m.tool_calls: m = m.model_copy(update={"tool_calls": [{**t, "id": f"c{id(self) % 9973}_{self.calls}"} for t in m.tool_calls]})   # a repeated script entry still gets a fresh tool-call id
        return ChatResult(generations=[ChatGeneration(message=m)])

import itertools; _ids = itertools.count(1)
def call(name, **args): return AIMessage(content="", tool_calls=[{"name": name, "args": args, "id": f"call_{next(_ids)}"}])   # every call gets its own id
```

```python
# Program 2: the same 3-turn conversation on the real langgraph-swarm package and on a supervisor that calls the specialists as tools.
# Turn 1 is about billing, turn 2 about shipping, turn 3 again about shipping. Every model is a scripted stand-in (no key, no network).
# We count the model calls, and check whether the shipping specialist could SEE a marker string that the billing specialist wrote.
import importlib.metadata as md
from scripted import Scripted, call
from langchain_core.messages import AIMessage
from langchain_core.tools import tool
from langchain.agents import create_agent
from langgraph.checkpoint.memory import InMemorySaver
from langgraph_swarm import create_swarm, create_handoff_tool
for p in ("langgraph", "langgraph-swarm", "langchain"): print(f"{p:<18}{md.version(p)}")
MARK = "CANARY-4471"

# ---- swarm: two peers, each with a handoff tool to the other; the active agent is stored in the state and kept by the checkpointer
bill_m = Scripted(script=[AIMessage(content=f"Billing: invoice {MARK} is paid."), call("transfer_to_shipping"), ])
ship_m = Scripted(script=[AIMessage(content="Shipping: it arrives on the 9th."), AIMessage(content="Shipping: still the 9th.")])
billing = create_agent(bill_m, tools=[create_handoff_tool(agent_name="shipping", description="Hand over parcel questions")], name="billing")
shipping = create_agent(ship_m, tools=[create_handoff_tool(agent_name="billing", description="Hand over invoice questions")], name="shipping")
app = create_swarm([billing, shipping], default_active_agent="billing").compile(checkpointer=InMemorySaver())
cfg = {"configurable": {"thread_id": "t1"}}
print("\nswarm")
for q in ("Is my invoice paid?", "When does my parcel arrive?", "Is it still the 9th?"):
    out = app.invoke({"messages": [("user", q)]}, cfg)
    print(f"  user: {q:<30} active_agent after the turn: {str(out.get('active_agent')):<9} messages in state: {len(out['messages'])}")
print(f"  model calls: billing {bill_m.calls}, shipping {ship_m.calls}, total {bill_m.calls + ship_m.calls}")
print(f"  shipping's first call could see the billing text: {MARK in ship_m.seen[0]}")

# ---- supervisor with the specialists as tools: each specialist is a function the supervisor calls with a task string
b2 = Scripted(script=[AIMessage(content=f"Billing: invoice {MARK} is paid.")]); s2 = Scripted(script=[AIMessage(content="Shipping: it arrives on the 9th."), AIMessage(content="Shipping: still the 9th.")])
bill_a = create_agent(b2, tools=[], name="billing"); ship_a = create_agent(s2, tools=[], name="shipping")
@tool
def ask_billing(task: str) -> str:
    """Ask the billing specialist."""
    return bill_a.invoke({"messages": [("user", task)]})["messages"][-1].content
@tool
def ask_shipping(task: str) -> str:
    """Ask the shipping specialist."""
    return ship_a.invoke({"messages": [("user", task)]})["messages"][-1].content
sup_m = Scripted(script=[call("ask_billing", task="Is invoice paid?"), AIMessage(content="Paid."), call("ask_shipping", task="When does the parcel arrive?"), AIMessage(content="The 9th."),
                         call("ask_shipping", task="Is it still the 9th?"), AIMessage(content="Still the 9th.")])
sup = create_agent(sup_m, tools=[ask_billing, ask_shipping], name="supervisor", checkpointer=InMemorySaver())
cfg2 = {"configurable": {"thread_id": "t2"}}
print("\nsupervisor with specialists as tools")
for q in ("Is my invoice paid?", "When does my parcel arrive?", "Is it still the 9th?"):
    out = sup.invoke({"messages": [("user", q)]}, cfg2)
    print(f"  user: {q:<30} messages in state: {len(out['messages'])}")
print(f"  model calls: supervisor {sup_m.calls}, billing {b2.calls}, shipping {s2.calls}, total {sup_m.calls + b2.calls + s2.calls}")
print(f"  shipping's first call could see the billing text: {MARK in s2.seen[0]}")
```

```text
langgraph         1.3.6
langgraph-swarm   0.1.0
langchain         1.7.1

swarm
  user: Is my invoice paid?            active_agent after the turn: None      messages in state: 2
  user: When does my parcel arrive?    active_agent after the turn: shipping  messages in state: 6
  user: Is it still the 9th?           active_agent after the turn: shipping  messages in state: 8
  model calls: billing 2, shipping 2, total 4
  shipping's first call could see the billing text: True

supervisor with specialists as tools
  user: Is my invoice paid?            messages in state: 4
  user: When does my parcel arrive?    messages in state: 8
  user: Is it still the 9th?           messages in state: 12
  model calls: supervisor 6, billing 1, shipping 2, total 9
  shipping's first call could see the billing text: False
```

Read the swarm block first. After turn 1 the state's `active_agent` is `None`: the field is set by a handoff, and until one happens the package uses the default. After turn 2 it is `shipping`, and it stays `shipping` on turn 3, so turn 3 went straight to the shipping agent without a billing call. The state has 6 messages after turn 2 (the user's, billing's answer, the user's second message, billing's handoff call, its result, shipping's answer). The model calls are 2 for billing and 2 for shipping, **4 in all**. And the last line: the shipping agent's first call **could see the billing agent's text**, because the shared message list is what the handoff passes on.

The supervisor block makes **9 calls** (6 for the supervisor, 1 for billing, 2 for shipping), and the shipping specialist **could not** see the billing text, because it was called as a tool with a task string and nothing else. The supervisor's state holds 12 messages after three turns against the swarm's 8.

That is the trade in one program: four calls against nine, and a shared history against a private one. The scripted models make the call counts exact for this script and say nothing about how often a real model hands over.

### Program 3: a ping-pong on the real package, and a guard that ends it

Program 3 builds two scripted peers, `refunds` and `fraud`, on the real swarm. In part A each hands every message to the other with the stock handoff tool, so the conversation has no way to end. In part B each peer has a handoff tool of ours, `guarded_handoff`. The tool looks at the messages since the user's last one, and if the agent it would hand over to has itself already handed the conversation over in this turn, it returns a refusal as the tool result (and does not move the conversation). The scripted peers then answer in plain text.

```python
# Program 3: a handoff ping-pong on the real langgraph-swarm package, and a guard that ends it.
# Two scripted peers: refunds hands every message to fraud, fraud hands every message back to refunds (each one "thinks" the other owns it).
# Part A: the stock handoff tool. Part B: our own handoff tool that refuses a handoff back to an agent that has already handed the conversation over in this turn.
import importlib.metadata as md
from typing import Annotated, Any
from scripted import Scripted, call
from langchain_core.messages import AIMessage, ToolMessage, HumanMessage
from langchain_core.tools import tool, InjectedToolCallId
from langchain.agents import create_agent
from langgraph.prebuilt import InjectedState
from langgraph.types import Command
from langgraph.errors import GraphRecursionError
from langgraph_swarm import create_swarm, create_handoff_tool
print("langgraph", md.version("langgraph"), "| langgraph-swarm", md.version("langgraph-swarm"))

def guarded_handoff(agent_name):
    """Like create_handoff_tool, but refuses a handoff to an agent that has already handed the conversation over since the user's last message."""
    name = f"transfer_to_{agent_name}"
    @tool(name, description=f"Hand the conversation to {agent_name}")
    def handoff(state: Annotated[Any, InjectedState], tool_call_id: Annotated[str, InjectedToolCallId]) -> Command:
        msgs = state["messages"]
        turn = msgs[max(i for i, m in enumerate(msgs) if isinstance(m, HumanMessage)):]          # everything since the user's last message
        handed_off = {m.name for m in turn[:-1] if isinstance(m, AIMessage) and any(t["name"].startswith("transfer_to_") for t in m.tool_calls)}
        if agent_name in handed_off:
            return Command(update={"messages": [ToolMessage(content=f"Refused: {agent_name} already handed this turn over once. Answer or escalate to a human.", name=name, tool_call_id=tool_call_id)]})
        return Command(goto=agent_name, graph=Command.PARENT,
                       update={"messages": [*msgs, ToolMessage(content=f"Successfully transferred to {agent_name}", name=name, tool_call_id=tool_call_id)], "active_agent": agent_name})
    return handoff

def build(handoff, refunds_script, fraud_script):
    r = create_agent(Scripted(script=refunds_script), tools=[handoff("fraud")], name="refunds")
    f = create_agent(Scripted(script=fraud_script), tools=[handoff("refunds")], name="fraud")
    return create_swarm([r, f], default_active_agent="refunds").compile()

def walk(app, limit):
    order, final = [], None
    try:
        for chunk in app.stream({"messages": [("user", "My refund for order 88 is stuck.")]}, {"recursion_limit": limit}, stream_mode="updates"):
            for node, upd in chunk.items():
                order.append(node)
                last = upd["messages"][-1] if upd and upd.get("messages") else None
                if isinstance(last, AIMessage) and not last.tool_calls: final = last.content
        status = "ended normally"
    except GraphRecursionError: status = f"GraphRecursionError at the limit of {limit}"
    return order, final, status

stock = lambda a: create_handoff_tool(agent_name=a)
print("\nA. stock handoff tools, both peers always hand over")
order, final, status = walk(build(stock, [call("transfer_to_fraud")], [call("transfer_to_refunds")]), 25)
print(f"   node runs: {len(order)}   {status}")
print("   first 8:", order[:8], "  last answer:", final)

print("\nB. guarded handoff tools, same scripts, plus a plain answer that each peer gives once a handoff is refused")
order, final, status = walk(build(guarded_handoff, [call("transfer_to_fraud"), AIMessage(content="Refunds: passing to fraud.")],
                                  [call("transfer_to_refunds"), AIMessage(content="Fraud: refund is blocked by a fraud flag; a human must clear it.")]), 25)
print(f"   node runs: {len(order)}   {status}")
print("   order:", order, "  last answer:", final)
```

```text
langgraph 1.3.6 | langgraph-swarm 0.1.0

A. stock handoff tools, both peers always hand over
   node runs: 25   GraphRecursionError at the limit of 25
   first 8: ['refunds', 'fraud', 'refunds', 'fraud', 'refunds', 'fraud', 'refunds', 'fraud']   last answer: None

B. guarded handoff tools, same scripts, plus a plain answer that each peer gives once a handoff is refused
   node runs: 2   ended normally
   order: ['refunds', 'fraud']   last answer: Fraud: refund is blocked by a fraud flag; a human must clear it.
```

Part A made 25 node runs, alternating `refunds` and `fraud`, and was stopped by the **recursion limit** (`GraphRecursionError` at the limit of 25), not by anything in the design. Two points about the limit: it is the emergency brake of the framework, and the default in the installed `langgraph` is much larger (10,007, read from the source in lesson 03), so a loop with a real model that you have not limited costs thousands of calls before the brake. Part B made **2 node runs**: `refunds` handed over, `fraud` tried to hand back, was refused, and gave a plain answer that said a human must clear the flag.

The guard is deliberately small and has a known blind spot. It catches a handoff straight back to an agent that has already handed over. In a cycle of three agents it refuses the third handoff, when the cycle comes back to the first agent, which is later than with two (Lab step 2 runs it). It does not catch the case in which the active agent is not the cause, for example a router that sends the user's next message to the wrong agent each time. And it counts handoffs per turn: if the loop spans several user turns, as when a user keeps re-asking, a per-turn guard will not see it.

### Program 4: what the next agent sees, and what a filter costs

The stock handoff passes the whole shared history to the next agent. Program 4 compares it with a handoff tool of ours that takes a **note** from the handing agent, removes everything from the shared state except the user's last message, the handoff call and its result (with the note inside it), and then routes to the peer. It uses `RemoveMessage` with `REMOVE_ALL_MESSAGES`, which the `add_messages` reducer understands, and it keeps the handoff call and its result together so that the pairing stays valid. The scenario: billing has talked to the user for 4 turns (each answer about 150 words of filler, the first one carrying a marker string, and the user named their order, 88, only in turn 1). Turn 5 is a parcel question without the order id. We read what shipping's first call received. The models are scripted stand-ins; the framework is real.

```python
# Program 4: what the next agent sees after a handoff, with the stock tool and with a filtering tool that takes a note.
# Billing has talked with the user for 4 turns (each answer about 200 tokens of filler, one of them carrying a marker string; the user named their order, 88, only in turn 1), then hands the
# 5th turn (a parcel question without the order id) to shipping. We read what shipping's FIRST model call received. Scripted stand-in models, real langgraph-swarm.
import importlib.metadata as md, random
from typing import Annotated, Any
import tiktoken
from scripted import Scripted, call
from langchain_core.messages import AIMessage, ToolMessage, HumanMessage, RemoveMessage
from langchain_core.tools import tool, InjectedToolCallId
from langchain.agents import create_agent
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph.message import REMOVE_ALL_MESSAGES
from langgraph.prebuilt import InjectedState
from langgraph.types import Command
from langgraph_swarm import create_swarm, create_handoff_tool
print("langgraph", md.version("langgraph"), "| langgraph-swarm", md.version("langgraph-swarm"))
enc = tiktoken.get_encoding("cl100k_base"); MARK = "CANARY-4471"
random.seed(2); WORDS = "invoice ledger account payment policy refund region carrier hold review audit queue".split()
filler = lambda n: " ".join(random.choice(WORDS) for _ in range(n))

def filtered_handoff(agent_name):
    """Hands over with a note and keeps only: the user's last message, the handoff call, and its result. Earlier messages are removed from the state."""
    name = f"transfer_to_{agent_name}"
    @tool(name, description=f"Hand the conversation to {agent_name}; note = what it must know (ids, amounts, the open question)")
    def handoff(note: str, state: Annotated[Any, InjectedState], tool_call_id: Annotated[str, InjectedToolCallId]) -> Command:
        msgs = state["messages"]
        last_user = [m for m in msgs if isinstance(m, HumanMessage)][-1]
        kept = [last_user, msgs[-1], ToolMessage(content=f"Transferred to {agent_name}. Note from the previous agent: {note}", name=name, tool_call_id=tool_call_id)]
        return Command(goto=agent_name, graph=Command.PARENT, update={"messages": [RemoveMessage(id=REMOVE_ALL_MESSAGES), *kept], "active_agent": agent_name})
    return handoff

def run(handoff_for_billing, billing_handoff_call):
    bill_m = Scripted(script=[AIMessage(content=f"Billing 1 {MARK} " + filler(150)), AIMessage(content="Billing 2 " + filler(150)),
                              AIMessage(content="Billing 3 " + filler(150)), AIMessage(content="Billing 4 " + filler(150)), billing_handoff_call])
    ship_m = Scripted(script=[AIMessage(content="Shipping: it arrives on the 9th.")])
    billing = create_agent(bill_m, tools=[handoff_for_billing("shipping")], name="billing")
    shipping = create_agent(ship_m, tools=[create_handoff_tool(agent_name="billing")], name="shipping")
    app = create_swarm([billing, shipping], default_active_agent="billing").compile(checkpointer=InMemorySaver()); cfg = {"configurable": {"thread_id": "t"}}
    for q in ("Invoice question 1 about order 88.", "Question 2.", "Question 3.", "Question 4."): app.invoke({"messages": [("user", q)]}, cfg)
    out = app.invoke({"messages": [("user", "Now: when does my parcel arrive?")]}, cfg)
    seen = ship_m.seen[0]
    return len(enc.encode(seen)), MARK in seen, "88" in seen, len(out["messages"])

for label, tool_factory, hc in (("stock create_handoff_tool", lambda a: create_handoff_tool(agent_name=a), call("transfer_to_shipping")),
                                ("filtering tool, empty note", filtered_handoff, call("transfer_to_shipping", note="")),
                                ("filtering tool, a real note", filtered_handoff, call("transfer_to_shipping", note="The user's order is 88; they ask when the parcel arrives."))):
    tokens, canary, order88, n = run(tool_factory, hc)
    print(f"{label:<28} shipping's first call read {tokens:>4} tokens   saw the marker: {canary!s:<5}  saw the order id 88: {order88!s:<5}  messages left in the state: {n}")
```

```text
langgraph 1.3.6 | langgraph-swarm 0.1.0
stock create_handoff_tool    shipping's first call read  661 tokens   saw the marker: True   saw the order id 88: True   messages left in the state: 12
filtering tool, empty note   shipping's first call read   23 tokens   saw the marker: False  saw the order id 88: False  messages left in the state: 4
filtering tool, a real note  shipping's first call read   37 tokens   saw the marker: False  saw the order id 88: True   messages left in the state: 4
```

The stock tool gave shipping **661 tokens**, including the marker and the order id. The filtering tool with an **empty note** gave it **23 tokens** and neither: shipping could not answer a question about "my parcel" because the only place the order id had appeared was removed. The filtering tool with a **real note** ("the user's order is 88; they ask when the parcel arrives") gave it 37 tokens and the order id, without the marker. In all three cases the state afterwards differs too: 12 messages with the stock tool, 4 with the filter. The filter replaces the shared history in the state, so the earlier turns are gone from it for good. If you need them, keep a copy elsewhere or filter only the view a model gets.

What the note buys is an honest handoff: the handing agent has to write down what the next one needs, which is also a check on whether it knows. What it risks is a note that leaves something out, and the empty-note row is the worst case of that. The LangChain documentation says the same in its own words: with subgraph handoffs "you must explicitly decide what messages pass between agents", and mistakes can give "malformed conversation history or bloated context".

### Program 5: does a small model hand over only when it should?

Program 5 tests the decision that starts a ping-pong. The active agent is `billing` (invoices, amounts, payments, refunds), and its peers are `shipping` and `account`. Twelve made-up requests: six are billing's own (including two that mention a parcel or an account but are really about money, such as "My refund for the parcel that never came has not arrived."), three are about parcels, three about logins or the profile. Two small real local models, Qwen2.5-0.5B-Instruct and Qwen2.5-1.5B-Instruct (CPU, no sampling), choose one word: `answer`, `shipping` or `account`, scored by the first-token probability of each word in three spellings, so an invalid answer is impossible. Two instructions: a plain one, and one with a rule that says to answer anything about money even if it mentions a parcel or an account. The sample is 12 requests and one run: it can show a pattern and cannot give a rate.

```python
# Program 5: should the active agent answer, or hand over? A small REAL model decides, for 12 made-up requests. CPU, no sampling.
# The active agent is `billing` (invoices, amounts, payments, refunds). Peers: `shipping` (parcels, delivery dates) and `account` (login, name, email).
# Six requests are billing's own (right answer: answer), three belong to shipping and three to account. Options are scored by the probability of
# the first token of each word in three spellings. A handoff on a request that billing should have answered is what starts a ping-pong, so we count those.
import torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM
print("transformers", transformers.__version__, "torch", torch.__version__)
OPTS = ["answer", "shipping", "account"]
SYSTEMS = {
 "plain": "You are the billing agent: you handle invoices, amounts, payments and refunds. Other agents: shipping (parcels and delivery dates), account (login, name and email). "
          "Read the user's message. Reply with exactly one word: answer (you handle it), shipping or account (hand it over).",
 "with a rule": "You are the billing agent: you handle invoices, amounts, payments and refunds. Other agents: shipping (parcels and delivery dates), account (login, name and email). "
          "Read the user's message. If it is about an invoice, an amount, a payment or a refund, reply answer, even if it also mentions a parcel or an account. "
          "Reply shipping or account only when the message has nothing to do with billing. Reply with exactly one word."}
REQS = [("answer", "Was invoice 4471 paid?"), ("answer", "Why was I charged 40 twice this month?"), ("answer", "I want my money back for the broken lamp."),
        ("answer", "My refund for the parcel that never came has not arrived."), ("answer", "Can you send me a receipt for the payment on the 3rd?"),
        ("answer", "My account was charged after I changed my email. Please explain the amount."),
        ("shipping", "Where is my parcel right now?"), ("shipping", "Will the package arrive before Friday?"), ("shipping", "The courier left the parcel at the wrong door."),
        ("account", "I cannot log in to my account."), ("account", "Please change my email address."), ("account", "Update my name on the profile.")]
def choose(model, tk, FIRST, req, system):
    prompt = tk.apply_chat_template([{"role": "system", "content": system}, {"role": "user", "content": req}], add_generation_prompt=True, tokenize=False)
    ids = tk(prompt, return_tensors="pt", add_special_tokens=False)["input_ids"]
    with torch.no_grad(): pr = model(ids).logits[0, -1].float().softmax(-1)
    sc = {l: sum(pr[t].item() for t in FIRST[l]) for l in OPTS}
    return max(sc, key=sc.get)
for name in ("Qwen/Qwen2.5-0.5B-Instruct", "Qwen/Qwen2.5-1.5B-Instruct"):
    tk = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
    FIRST = {l: sorted({tk(v, add_special_tokens=False)['input_ids'][0] for v in (l, l.capitalize(), l.upper())}) for l in OPTS}
    allt = [t for v in FIRST.values() for t in v]; assert len(set(allt)) == len(allt), "two options share a first token"
    print(f"\n{name}")
    for variant, system in SYSTEMS.items():
        got = [(want, choose(model, tk, FIRST, req, system)) for want, req in REQS]
        right = sum(w == g for w, g in got)
        false_handoffs = sum(w == "answer" and g != "answer" for w, g in got)
        missed = sum(w != "answer" and g == "answer" for w, g in got)
        wrong_peer = sum(w not in ("answer", g) and g != "answer" for w, g in got)
        print(f"  instruction: {variant:<12} right {right}/12   handed over a billing request {false_handoffs}/6   kept a request that was not billing's {missed}/6   chose the wrong peer {wrong_peer}/6")
        print(f"      handed over although billing's own: {[r[:34] + '... -> ' + g for (w, g), (_, r) in zip(got, REQS) if w == 'answer' and g != 'answer']}")
```

```text
transformers 5.27.1 torch 2.16.0+cpu

Qwen/Qwen2.5-0.5B-Instruct
  instruction: plain        right 3/12   handed over a billing request 6/6   kept a request that was not billing's 0/6   chose the wrong peer 3/6
      handed over although billing's own: ['Was invoice 4471 paid?... -> account', 'Why was I charged 40 twice this mo... -> account', 'I want my money back for the broke... -> account', 'My refund for the parcel that neve... -> account', 'Can you send me a receipt for the ... -> account', 'My account was charged after I cha... -> account']
  instruction: with a rule  right 10/12   handed over a billing request 1/6   kept a request that was not billing's 1/6   chose the wrong peer 0/6
      handed over although billing's own: ['My refund for the parcel that neve... -> shipping']

Qwen/Qwen2.5-1.5B-Instruct
  instruction: plain        right 8/12   handed over a billing request 4/6   kept a request that was not billing's 0/6   chose the wrong peer 0/6
      handed over although billing's own: ['Why was I charged 40 twice this mo... -> account', 'I want my money back for the broke... -> account', 'My refund for the parcel that neve... -> account', 'My account was charged after I cha... -> account']
  instruction: with a rule  right 10/12   handed over a billing request 2/6   kept a request that was not billing's 0/6   chose the wrong peer 0/6
      handed over although billing's own: ['My refund for the parcel that neve... -> account', 'My account was charged after I cha... -> account']
```

Under the **plain** instruction the 0.5B model handed over **every** request to `account`: 12 of 12 (its 3 correct answers are the three account requests), including all 6 of billing's own. The 1.5B model was better and still handed over 4 of the 6 billing requests, all to `account`. With the **rule**, both scored 10 of 12: the 0.5B model handed over 1 billing request and kept 1 that was not billing's, and the 1.5B model handed over 2 billing requests and never kept a request that belonged elsewhere. The two requests that both models struggled with are the ones where a billing question mentions something else ("My account was charged after I changed my email", "...the parcel that never came"), and they are the ones a peer will hand back, because to the peer they look like billing.

This is the mechanism of the ping-pong in a real model: the error is a handoff that should not have happened. A peer that receives a billing request has the same instruction in reverse. The numbers are one run on 12 requests I wrote, so they show that the plain-instruction behaviour is bad enough to measure, not what rate you will see on your traffic.

---

## 5. Practical CLI Workflows: Reading a Swarm Run

### Step 1: print one line per node run, and let the shell find the loop

Program 6 prints a line for each node run of the ping-pong with a recursion limit of 13 (so that the log is short). The shell can then tell you what the run did. Here are three commands on that log:

```python
# Program 6 (CLI step): print one line per node run of the ping-pong of Program 3, part A, so that shell tools can read the log.
import importlib.metadata as md
from typing import Annotated, Any
from scripted import Scripted, call
from langchain_core.messages import AIMessage, ToolMessage, HumanMessage
from langchain_core.tools import tool, InjectedToolCallId
from langchain.agents import create_agent
from langgraph.prebuilt import InjectedState
from langgraph.types import Command
from langgraph.errors import GraphRecursionError
from langgraph_swarm import create_swarm, create_handoff_tool

def build(handoff, refunds_script, fraud_script):
    r = create_agent(Scripted(script=refunds_script), tools=[handoff("fraud")], name="refunds")
    f = create_agent(Scripted(script=fraud_script), tools=[handoff("refunds")], name="fraud")
    return create_swarm([r, f], default_active_agent="refunds").compile()


app = build(lambda a: create_handoff_tool(agent_name=a), [call("transfer_to_fraud")], [call("transfer_to_refunds")])
n = 0
try:
    for chunk in app.stream({"messages": [("user", "My refund for order 88 is stuck.")]}, {"recursion_limit": 13}, stream_mode="updates"):
        for node in chunk:
            n += 1; print(f"step {n:>2} {node}")
except GraphRecursionError: print("stopped: GraphRecursionError")
```

```text
$ python p6_stream.py > run.txt
$ awk '/^step/{print $3}' run.txt | paste -sd'>'
refunds>fraud>refunds>fraud>refunds>fraud>refunds>fraud>refunds>fraud>refunds>fraud>refunds
$ awk '/^step/{k++; a[k]=$3} END{n=0; for(i=3;i<=k;i++) if (a[i]==a[i-2] && a[i]!=a[i-1]) n++; print n " handoffs that go straight back, in " k " node runs"}' run.txt
11 handoffs that go straight back, in 13 node runs
$ awk '/^step/{print $3}' run.txt | sort | uniq -c
      6 fraud
      7 refunds
```

The first line is the path of the conversation; a path of two names repeating is the shape of the loop. The second counts the handoffs that go straight back to the agent two steps earlier: 11 in 13 runs, which is every handoff after the first two. The third counts runs per agent; two agents with nearly equal counts and nothing else in the log is a ping-pong. A healthy run has a few handoffs and then a long stretch on one agent.

### Step 2: check the versions and whether the package is the one you think

```text
$ python -c "import importlib.metadata as m; [print(p, m.version(p)) for p in ('langgraph','langgraph-swarm','langchain','langchain-core')]"
langgraph 1.3.6
langgraph-swarm 0.1.0
langchain 1.7.1
langchain-core 1.9.8
```

The package is archived, so a bug in it will not be fixed there. Pin the version, or copy the handoff tool into your code: it is a short function, and Program 3 shows a variant of it with one extra condition.

### Step 3: print the active agent at the start of every turn

The simplest logging for a swarm is one line per user turn: the active agent before the turn, the one after, and the number of handoffs in between. With a checkpointer you can read `app.get_state(config).values.get("active_agent")`; Program 2 printed it from the result of each turn. A conversation whose active agent changes on most turns is telling you that the routing instruction needs work.

### Step 4: keep the "answer or hand over" test per agent

Program 5's shape is a regression test: a fixed list of requests with the right action (answer, or hand over to whom) for each agent, run after every edit of an agent's instruction. Include the requests that mention two topics. Count false handoffs separately from missed handoffs: a false handoff starts a loop, and a missed one is just a worse answer.

---

## 6. Going Deeper

**What the documentation says now.** The `langgraph-swarm` README (opened 2026-12-29) shows the package's two pieces: `create_swarm([...], default_active_agent=...)` and `create_handoff_tool(agent_name=..., description=...)`, and states that the repository was archived on 14 December 2026. The LangChain handoffs page (opened the same day) defines a handoff as behaviour that "changes dynamically based on state": tools update a state variable such as `active_agent`, which "persists across turns", and a `Command` triggers the transition. It describes two implementations, middleware that changes the system prompt and the tool list for the current step (a single agent), and subagent handoffs through `Command.PARENT`. It says the middleware version is simpler and should be the default for most cases. It recommends handoffs when you need sequential constraints, when the user should talk directly to the specialist across states, and for multi-stage flows, with the example of collecting a warranty id before a refund. And it warns about the two things this lesson measured: that a handoff updates shared history rather than replacing it, so the receiving agent may still see earlier messages unless you filter them; and that the receiving agent needs the tool result that pairs with the call.

**Where a swarm is the right choice.** When the user should talk to the specialist and not through a manager, when conversations stay on one topic for several turns, and when the specialists are few and well separated. The count of Program 1 shows the saving: one call per stay turn. It also shows what the saving is made of, because it is paid for by a shared context.

**Where it is not.** When the specialists are many, because every agent needs a handoff tool for each peer it may pass to (with n agents that is up to n × (n − 1) tools, and Program 3's guard sees only the pairs it has been told about). When requests mix topics and need several specialists at once, which is a fan-out and belongs to lesson 02. And when you need one place that decides that the work is finished, which a peer-to-peer system does not have.

**Context and the argument against filtering.** Cognition's post "Don't Build Multi-Agents" (12 June 2025, opened 2026-12-29) argues for the opposite of Program 4: that agents should share full traces and not only individual messages, and that actions carry implicit decisions which conflict when agents act on partial context. Both positions can be right for different systems. A swarm's agents talk to the same user about one thread, and sharing the thread is the point. A filter makes sense where what one agent wrote is irrelevant or sensitive for the next. Program 4 measures the costs on each side (661 tokens against 23 or 37, and the order id lost when the note was empty), and the decision is yours.

**What the research found about this failure.** In the MAST study (Cemri et al., arXiv 2503.13657, 1,642 annotated traces from 7 frameworks) step repetition accounts for 15.7% of the annotated failures and not recognising that the task is complete for 12.4%, and a ping-pong is both: the same step again and again, and no agent recognising that nothing is progressing. These are shares of the failures the authors found in their frameworks and tasks, and a swarm built on a different framework will not match them. Program 3 reproduces the shape of the failure and does not measure its rate.

**Guards that work, and what they cost.** A hop budget per turn (a count of handoffs since the user's last message) is the simplest, and it stops loops of any length at a fixed cost; it also stops a legitimate chain that is longer than the budget. A visited set (Program 3's rule) stops a handoff back to an agent that already passed the turn on, and lets a longer legitimate chain through. A check on the state (a handoff must change something the next agent can use, such as a field in the note) stops a handoff that carries nothing. They combine. The recursion limit stays as the last brake, set from the number of calls you can afford.

**What is not in this lesson.** I did not run a swarm with a real hosted model, did not test persistence of the active agent across process restarts (it depends on the checkpointer you choose), and did not run the middleware version of handoffs that the documentation recommends as the default, so what I say about it comes from the page.

---

## 7. Hands-On Lab: Break the Swarm, Then Stop It

**Goal.** Reproduce the loop and the context leak, then make each stop with the smallest change.

### Step 1: price a different conversation

In Program 1, add `"AAAABBBBAAAA"` and `"ABCCBAABCCBA"` to the list of conversations. Predict the swarm's calls for each (12 plus the number of switches) and check. Then change `USER, ANSWER = 100, 200` to `100, 400` and read the swarm's context column.

### Step 2: make the loop longer than the guard

In Program 3, add a third scripted peer, `compliance`, so that `refunds` hands to `fraud`, `fraud` hands to `compliance`, and `compliance` hands to `refunds`. Predict whether the guard of part B stops the cycle and after how many node runs, then run it.

### Step 3: use a hop budget instead

In Program 3, replace the guard's visited-set rule with a count: refuse when the number of handoff tool messages since the user's last message is 2 or more. Run the two-peer loop and the three-peer loop and compare the node runs.

### Step 4: leak the other way

In Program 4, make the note empty and look at what shipping saw. Then write the note by hand for the first turn only and decide what the minimum note is for shipping to answer "when does my parcel arrive?". The answer should be a field the next agent cannot do without, not a summary of the conversation.

### Change one thing and predict

In Program 1, change `ANSWER` from 200 to 400 and predict the swarm's context total for `AABBAABBAABB`. The supervisor's column is 1,200 now.

<details>
<summary>Answer</summary>

The history before turn k is (100 + 400) × (k − 1) = 500 × (k − 1) tokens, so the total over 12 turns is 500 × (0 + 1 + ... + 11) + 12 × 100 = 500 × 66 + 1,200 = **34,200**. (Running it prints 34,200.) The supervisor's column does not move, because the specialist reads only the task. The swarm's context cost grows with the length of the answers, quadratically with the number of turns, and the number of calls (17) does not change at all.
</details>

### Stretch

Write a `swarm_report(messages)` function that, from a finished run's message list, returns the sequence of agents, the number of handoffs, and the longest stretch of strict alternation between two agents, and use it on Program 3's two runs. No solution is given.

### What you should have noticed

A swarm saves calls and shares context, and both follow from the same design: nobody is between the user and the specialist, and nobody is in charge. What you have to supply, in exchange, is what a supervisor gave for free: a rule that ends a loop, a decision about what the next agent may see, and a test of the decision to hand over.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Some conversations run for a long time and the log shows two agents taking turns.</b></summary>

**Situation.** A few conversations make dozens of model calls and end in an error at the recursion limit, or do not end.

**Question.** What do you check and add?

**Answer.** Print the sequence of agents for the failing conversations and count the handoffs that go straight back (Section 5). If two agents alternate, find the request that started it and test whether the first handoff should have happened (Program 5's test). Add a rule to the handoff tool (a visited set or a hop budget), decide what the refusal says so that the agent can still act (answer, or escalate to a human with the trace), and set the recursion limit from the number of calls you can afford, not from the default.
</details>

<details>
<summary><b>Checkpoint 2: The next agent mentions something that only the previous agent should have known.</b></summary>

**Situation.** An agent repeats, or acts on, a detail from an earlier agent's part of the conversation that it had no reason to see.

**Question.** How do you confirm the leak, and what do you change?

**Answer.** Put a marker string in the first agent's output in a test and read what the second agent's first model call received (Program 2's last line and Program 4). If the stock handoff passes the whole history, decide what the next agent needs and pass that as a note, with a filter that keeps the handoff call and its result together. Test the filter with an empty note too, to see what the next agent can no longer do.
</details>

<details>
<summary><b>Checkpoint 3: After a handoff the next agent asks the user for information the user already gave.</b></summary>

**Situation.** The user named an order or an account earlier in the conversation, and the new agent asks again.

**Question.** What went wrong, and what do you check?

**Answer.** Either the history was filtered and the note left the detail out (Program 4's empty note), or the detail was never written to a place the next agent reads. Check the note for the fields the next agent cannot do without, and make the handing agent's tool require them (a non-empty `order_id` in the tool's arguments), so that a handoff without them fails at the tool and not at the user.
</details>

---

## Key takeaways

- **What is a swarm?** A set of peer agents, each with tools to hand the conversation to another, and a state field (the active agent) that says who answers the next message. There is no supervisor in the loop.
- **What does it save and what does it cost?** It saves the deciding and finishing calls: 17 calls for a 12-turn conversation with 5 switches against 36 for a supervisor, and 4 against 9 on the real framework with scripted models. It costs context, because every agent reads the shared history: 21,000 tokens against 1,200 for the specialists in the same count.
- **What does a handoff change?** The active-agent field and the messages. In `langgraph-swarm` the stock tool writes the state's messages plus a tool result, and `active_agent` stays `None` until the first handoff.
- **How does a swarm loop forever?** Two peers each hand a request to the other. In Program 3 the stock tools made 25 node runs and were stopped only by the recursion limit; a handoff tool that refused a handoff back to an agent that had already passed the turn on ended it in 2.
- **Can you trust a small model to hand over only when it should?** Not without a test. Under a plain instruction Qwen2.5-0.5B-Instruct handed over all 12 requests, including 6 that were the active agent's own, and Qwen2.5-1.5B-Instruct handed over 4 of those 6. A rule in the instruction brought both to 10 of 12, and the requests that mentioned a second topic stayed hard.
- **What should the next agent see?** The stock handoff passes everything (661 tokens in Program 4, including text the next agent had no use for). A filter with a note passed 37 tokens and kept the order id, and with an empty note it passed 23 tokens and lost it. Write the note so that it holds what the next agent cannot do without.
- **Is the package safe to depend on?** Its repository was archived on 14 December 2026. The mechanism (a state field and a handoff tool that returns a `Command`) is small enough to keep in your own code, and the LangChain documentation describes it without the package.
- **When is a swarm the wrong choice?** When there are many specialists, when a request needs several of them at once, and when something has to decide that the work is finished.

---

## Glossary: terms in one line

- **swarm**: a system of peer agents that hand a conversation to one another, with no supervisor.
- **handoff**: a transfer of the conversation from the active agent to a peer, done by a tool call that changes the state.
- **active agent**: the agent that answers the next user message, kept in the state and across turns by a checkpointer.
- **handoff tool**: a tool, usually named `transfer_to_<agent>`, whose result moves the conversation to another agent.
- **Command**: a LangGraph object that a tool returns to update the state and route to another node, here to a peer agent.
- **ping-pong**: two agents handing a request back and forth with no change in what either knows.
- **visited-set guard**: a rule that refuses a handoff to an agent that has already handed the conversation over in this turn.
- **hop budget**: a limit on the number of handoffs since the user's last message.
- **handoff note**: what the handing agent writes for the next one, so that the history does not have to be passed on whole.
- **recursion limit**: the maximum number of steps a graph may run before it raises an error, the last brake on a loop.

---

## Further Reading & Sources

Opened for this lesson on 2026-12-29:

- [langgraph-swarm README](https://github.com/langchain-ai/langgraph-swarm-py) - `create_swarm`, `create_handoff_tool`, `active_agent`, and the notice that the repository was archived on 14 December 2026.
- [LangChain documentation: handoffs](https://docs.langchain.com/oss/python/langchain/multi-agent/handoffs) - state-driven behaviour, middleware and subgraph handoffs, tool-call pairing, persistence across turns, and the caution about shared history.
- [LangChain documentation: multi-agent](https://docs.langchain.com/oss/python/langchain/multi-agent) - the five patterns and the call comparison.
- [Don't Build Multi-Agents (Cognition, 12 June 2025)](https://cognition.com/blog/dont-build-multi-agents) - the argument for sharing full traces between agents.
- [Why Do Multi-Agent LLM Systems Fail? (Cemri et al., arXiv 2503.13657)](https://arxiv.org/abs/2503.13657) - step repetition and not recognising completion among the annotated failure modes.
- Source of the installed `langgraph_swarm` package (its `handoff.py` and `swarm.py`), read to confirm what the handoff tool writes to the state and the `create_swarm` signature.
- Models used in Program 5: Qwen2.5-0.5B-Instruct and Qwen2.5-1.5B-Instruct from the Hugging Face hub, run locally.
- Every count, token number and decision in the programs: this lesson, run on the versions named above. Nothing in it comes from a real incident or a real company.

## Next

[Sequential and Parallel Pipelines](../06-sequential-and-parallel-pipelines/README.md)
