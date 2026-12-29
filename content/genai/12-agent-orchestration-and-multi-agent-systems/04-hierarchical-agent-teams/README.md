# Hierarchical Agent Teams

> **Prerequisites:** [The Supervisor Pattern](../03-the-supervisor-pattern/README.md), [The Orchestrator-Worker Pattern](../02-the-orchestrator-worker-pattern/README.md), and [Track 11, Module 12: LangGraph State and Nodes](../../11-langchain-and-langgraph/12-langgraph-state-and-nodes/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 90m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Hierarchical Agent Teams:**
> **A team is a function with a private state: send it a task, get back a short report, and let nothing else cross the boundary.** Every level you add costs calls, latency and reliability, so add a level only for something it buys (a private context, a budget slice, an owner), never to make routing "cleaner". Give each team a slice of the budget that the parent subtracts before it delegates, keep the tree two levels deep unless you can name what a third level buys, and make every team show up as one named node in your trace.

---

After this lesson you can decide whether a job needs a tree of supervisors instead of one supervisor with many workers, build one on the real frameworks, and say what it costs with numbers you counted. You will have built trees of supervisors in code and counted their model calls, critical paths and made-up success rates (16 workers: 33 calls under one supervisor, 41 under four team supervisors), connected a team to its parent in two ways on real LangGraph and counted what the parent holds (1,023 tokens when the team shares the parent's message key, 24 when a wrapper brings back only the report), run a three-level hierarchy of the real `langgraph-supervisor` package with scripted stand-in models and read the exact messages the top supervisor sees (40 or 12 depending on the output mode, and none of the workers' own), rebuilt the call tree of that run from callbacks (17 model calls against 13 for one flat supervisor over the same four workers), and measured whether two small real models route better with two levels of choice than with one (they did not, at 8 or at 16 workers). The programs run on **Python 3.12.14, langgraph 1.3.6, langgraph-supervisor 0.0.31, langchain 1.7.1, langchain-core 1.9.8, tiktoken 0.14.0, transformers 5.27.1 and torch 2.16.0 (CPU), on 2026-12-29**. No key, no hosted model and no telemetry are used; every model that is not a real local one is a scripted stand-in and is said to be.

## 1. The question this lesson answers

Lesson 03 ended with a supervisor that is cheap, that stops, and that passes a worker's words on without changing them. Now add workers. Eight is manageable. At twenty the supervisor's instruction is a page of descriptions, three workers overlap in what they do, one team's tools and another's keep ending up in the same context, and nobody can say who owns the "billing" half of the system. The natural move is to group the workers into teams, give each team its own supervisor, and put one supervisor on top. The result is a **hierarchy**: a tree whose inner nodes are supervisors and whose leaves are workers.

The question is: **what does a tree buy, what does it cost, and how do you build one so that you keep the first and limit the second?** The honest answer has three parts, and each is measured below.

A tree costs model calls. Every inner node makes a decision call for each child and one to finish, so the same sixteen workers need more calls under four team supervisors than under one supervisor. It costs reliability, because every handoff is a place where information can be lost, and the number of handoffs grows with the number of inner nodes. And it costs latency when teams run one after another.

What a tree can buy is not what many diagrams promise. The common claim is that a supervisor with too many workers routes badly and a tree fixes it. In the measurement below, two small real models routed no better through two levels of choice than through one, at 8 workers and at 16, and the two-level version used more prompt tokens. What a tree reliably buys is **isolation and control**: a team's messy internal conversation stays in the team's own state, a team can be handed a slice of the budget that it cannot exceed, and a team can be built, tested and owned as one unit. If you do not need those, you want one supervisor.

The examples are **constructed for this lesson**: made-up workers and teams, made-up success rates where I name them, scripted stand-in models where I need a deterministic run, and two small real local models where the point is what a real model chooses. Nothing in them comes from a real system or incident.

---

## 2. Visual Mental Models

### A tree of supervisors

```mermaid
flowchart TD
    T["Top supervisor"] --> A["Team A supervisor"]
    T --> B["Team B supervisor"]
    A --> A1["Researcher"]
    A --> A2["Analyst"]
    B --> B1["Writer"]
    B --> B2["Reviewer"]
```

Only the top supervisor sees the user. Each team supervisor sees a task from above and reports back up; the workers see only what their team supervisor hands them. This is the shape built with the real package in Program 3: three supervisors, four workers, 17 model calls for one pass.

### Where the boundary sits

```mermaid
flowchart TD
    P["Parent state: task and short reports"] --> W["Wrapper node: maps in, maps out"]
    W --> T["Team graph with its own private state"]
    T --> W
    W --> P
```

Everything the team does (searches, tool results, drafts, its own supervisor's decisions) lives in the box labelled team. The wrapper chooses what crosses the boundary on the way out. If you add the compiled team directly as a node and the parent and team share a `messages` key, the box has no wall: Program 2 counts the difference.

### Budget slices

```mermaid
flowchart TD
    R["Parent: 100,000 tokens"] --> K["Keeps a reserve for its final answer"]
    R --> S["Hands each of 3 children a slice"]
    S --> G["A child that is itself a parent slices again"]
```

A budget that is only told to each agent ("you may use 100,000 tokens") is not a budget. Slicing makes the sum of what children may spend plus the parent's reserve no larger than what the parent was given, at every level. Program 1 prints the numbers.

---

## 3. Worked Example: Sixteen Workers, One Supervisor or Five, by Hand

Take sixteen workers. Use lesson 03's accounting: a supervisor makes one decision call per child it delegates to, plus one to finish, and each worker makes one call. The numbers in the first part are counts. The success numbers use two **made-up** rates, which I set: a worker is right 95% of the time, and a handoff (one trip down and up through a supervisor) keeps the information with probability 0.97.

**One supervisor over sixteen workers.** The supervisor makes 16 + 1 = 17 decision calls. The workers make 16. Total: **33 calls**. There is one supervisor, so two handoffs (in and out). Chance that all sixteen workers are right and both handoffs are clean: 0.95^16 × 0.97^2 = 0.440 × 0.941 = **0.414**.

**Four team supervisors under one top supervisor, four workers each.** The top supervisor makes 4 + 1 = 5 decision calls. Each team supervisor makes 4 + 1 = 5, so 4 × 5 = 20. The workers make 16. Total: 5 + 20 + 16 = **41 calls**, eight more than flat (24% more). There are five supervisors, so ten handoffs. Chance of all clean: 0.95^16 × 0.97^10 = 0.440 × 0.737 = **0.325**.

So the tree costs 8 calls and 9 points of made-up success rate before it has bought anything. If all the workers can run in parallel inside a team, the critical path (the calls that must wait for each other) is 5 for the tree and 3 for the flat supervisor under the same counting, and if the teams run one after another it is 41 against 33.

What would have to be true for the tree to pay? One of three things: the flat supervisor cannot hold sixteen worker descriptions without getting worse (Program 5 asks that of two small models), the teams' internals are large enough that keeping them out of one context saves more tokens than the extra calls cost (Program 2), or you need a team to be a unit with its own budget, owner and tests. The arithmetic gives the price. It does not say whether the thing it buys is worth that price in your system. Section 4 measures each piece.

---

## 4. Runnable Python Example: Five Programs on Hierarchies

Everything printed below was run on the versions named at the top. Where a model is a scripted stand-in the program says so.

### Program 1: what a tree costs, counted by building the tree

`Node` builds a tree of a given depth and fan-out and counts leaves, supervisors, model calls and the two critical paths. The success rate is the product of the made-up worker and handoff rates above. The second half shows budget slicing with and without a reserve.

```python
# Program 1: what a tree of supervisors costs, counted by building the tree.
# A tree has `depth` levels of supervisors above the leaf workers; every supervisor has `fan` children.
# Each supervisor makes one decision call per child plus one to finish (the accounting of lesson 03); each leaf makes one worker call.
# The worker success rate and handoff rate are MADE-UP round numbers; the counts and the arithmetic are exact.
from math import ceil
class Node:
    def __init__(self, depth, fan):
        self.kids = [Node(depth - 1, fan) for _ in range(fan)] if depth > 0 else []
    def calls(self): return 1 if not self.kids else (len(self.kids) + 1) + sum(k.calls() for k in self.kids)
    def leaves(self): return 1 if not self.kids else sum(k.leaves() for k in self.kids)
    def supervisors(self): return 0 if not self.kids else 1 + sum(k.supervisors() for k in self.kids)
    def critical_path(self):                       # calls that must happen one after another if the children run one after another
        return 1 if not self.kids else (len(self.kids) + 1) + sum(k.critical_path() for k in self.kids)
    def critical_path_parallel(self):              # if all children of a supervisor run at the same time: its decisions, then the slowest child
        return 1 if not self.kids else 2 + max(k.critical_path_parallel() for k in self.kids)

P_WORKER, C_HAND = 0.95, 0.97                      # made-up: a leaf is right 95% of the time, a handoff keeps the information 97% of the time
print(f"{'fan':>3} {'depth':>5} {'leaves':>6} {'supervisors':>11} {'calls':>6} {'calls/leaf':>10} {'path serial':>11} {'path parallel':>13} {'P(success)':>10}")
for fan, depth in [(4, 0), (2, 2), (4, 1), (3, 2), (16, 1), (4, 2), (2, 4), (4, 3)]:
    t = Node(depth, fan)
    hand = t.supervisors() * 2                     # each supervisor receives one handoff and returns one result
    ps = P_WORKER ** t.leaves() * C_HAND ** hand
    print(f"{fan:>3} {depth:>5} {t.leaves():>6} {t.supervisors():>11} {t.calls():>6} {t.calls() / t.leaves():>10.2f} {t.critical_path():>11} {t.critical_path_parallel():>13} {ps:>10.3f}")

print("\nbudget slicing: a parent with 100,000 tokens hands each of 3 children a slice and keeps a reserve for the final answer")
def slice_budget(total, children, reserve_frac):
    reserve = int(total * reserve_frac); each = (total - reserve) // children
    return reserve, each
total = 100_000
for label, frac in (("no reserve", 0.0), ("10% reserve", 0.10), ("25% reserve", 0.25)):
    res, each = slice_budget(total, 3, frac)
    print(f"  {label:<12} reserve {res:>6,}, each child {each:>7,}; a child that is itself a parent with 3 children: reserve {int(each * frac):>6,}, each grandchild {(each - int(each * frac)) // 3:>6,}")
print("\nwithout slicing: every agent is told 'you may use 100,000 tokens': 1 parent + 3 children + 9 grandchildren = 13 agents")
print(f"  worst case spend: {13 * 100_000:,} tokens against a budget of {total:,} ({13}x)")
```

```text
fan depth leaves supervisors  calls calls/leaf path serial path parallel P(success)
  4     0      1           0      1       1.00           1             1      0.950
  2     2      4           3     13       3.25          13             5      0.678
  4     1      4           1      9       2.25           9             3      0.766
  3     2      9           4     25       2.78          25             5      0.494
 16     1     16           1     33       2.06          33             3      0.414
  4     2     16           5     41       2.56          41             5      0.325
  2     4     16          15     61       3.81          61             9      0.176
  4     3     64          21    169       2.64         169             7      0.010

budget slicing: a parent with 100,000 tokens hands each of 3 children a slice and keeps a reserve for the final answer
  no reserve   reserve      0, each child  33,333; a child that is itself a parent with 3 children: reserve      0, each grandchild 11,111
  10% reserve  reserve 10,000, each child  30,000; a child that is itself a parent with 3 children: reserve  3,000, each grandchild  9,000
  25% reserve  reserve 25,000, each child  25,000; a child that is itself a parent with 3 children: reserve  6,250, each grandchild  6,250

without slicing: every agent is told 'you may use 100,000 tokens': 1 parent + 3 children + 9 grandchildren = 13 agents
  worst case spend: 1,300,000 tokens against a budget of 100,000 (13x)
```

Read the table row by row. Fan 4, depth 1 is a flat supervisor over four workers: 9 calls. Fan 16, depth 1 is the flat supervisor of the worked example: 33 calls, 0.414. Fan 4, depth 2 is the tree of the worked example: 41 calls, 0.325. The column to look at is **calls per leaf**: it rises from 2.06 (flat 16) to 2.56 (4 by 4) and 3.81 (binary tree of 16 leaves, 4 deep, 15 supervisors), because the supervisors in a thin tree decide for only two children each and pay the finishing call every time. Thin and deep trees are the expensive ones. The last row, 64 leaves, has 169 calls and a made-up success rate of 0.010: with these rates a tree that big would need retries and checks at the team boundaries to work at all.

The budget half has the line that matters most in practice. With a 25% reserve, each of 3 children gets 25,000 tokens of 100,000, and a child that is itself a parent keeps 6,250 for its own final answer and gives each grandchild 6,250. Without slicing, thirteen agents (1 parent, 3 children, 9 grandchildren) that are each told "you may use 100,000 tokens" can spend 1,300,000 between them, thirteen times what the request was given. That is a bound, not a measured spend: it is what the system is allowed to do, which is what a budget is for.

### Program 2: a team as a subgraph, with and without a wall

Program 2 uses real LangGraph with no model at all: the team's nodes are plain functions, so what is measured is only the state plumbing. The team does three tool calls with about 300 tokens of results each and then writes a one-line report. The parent is wired two ways: (a) the compiled team is added as a node, and parent and team share a `messages` key; (b) a wrapper node calls the team with the task text only and writes back a short report. Tokens are counted with tiktoken (`cl100k_base`).

```python
# Program 2: a team as a subgraph. Two ways to connect it to its parent, measured on real LangGraph (no model at all: the nodes are plain functions).
#   (a) shared key  : parent and team both have a `messages` key, the compiled team is added as a node, so everything the team writes goes up
#   (b) wrapper     : a parent node calls the team with ITS OWN state and writes back only a short report
# The team's inner work is 3 tool calls with large results, then a final message. Tokens counted with tiktoken (cl100k_base).
import warnings; warnings.simplefilter("ignore")
import importlib.metadata as md, json, random
from typing import Annotated, TypedDict
import tiktoken
from langchain_core.messages import AIMessage, ToolMessage, HumanMessage, AnyMessage
from langgraph.graph import StateGraph, START, END
from langgraph.graph.message import add_messages
print("langgraph", md.version("langgraph"), "| langchain-core", md.version("langchain-core"))
enc = tiktoken.get_encoding("cl100k_base"); tok = lambda ms: sum(len(enc.encode(str(m.content) + json.dumps(getattr(m, "tool_calls", []) or []))) for m in ms)
random.seed(1); WORDS = "invoice ledger account payment policy refund region carrier hold review audit queue".split()
def noise(n): return " ".join(random.choice(WORDS) for _ in range(n))     # about n tokens (one short word is about one token)

class TeamState(TypedDict):
    messages: Annotated[list[AnyMessage], add_messages]
def team_work(s):                                                         # the team's inner work: 3 tool calls and results, then a report
    out = []
    for k in range(3):
        out += [AIMessage(content="", tool_calls=[{"name": "search", "args": {"q": f"q{k}"}, "id": f"t{k}"}]), ToolMessage(content=noise(300), tool_call_id=f"t{k}")]
    return {"messages": out + [AIMessage(content="Team report: the figure is 120, source ledger page 4.")]}
tg = StateGraph(TeamState); tg.add_node("work", team_work); tg.add_edge(START, "work"); tg.add_edge("work", END); team = tg.compile()

# (a) shared key: the compiled team is a node of the parent
pa = StateGraph(TeamState); pa.add_node("team", team); pa.add_edge(START, "team"); pa.add_edge("team", END); parent_a = pa.compile()

# (b) wrapper: the parent has a different state and the wrapper chooses what to bring back
class ParentState(TypedDict):
    messages: Annotated[list[AnyMessage], add_messages]
    team_report: str
def wrapper(s):
    inner = team.invoke({"messages": [HumanMessage(content=s["messages"][-1].content)]})     # the team sees ONLY the task text
    return {"team_report": inner["messages"][-1].content, "messages": [AIMessage(content=inner["messages"][-1].content, name="team")]}
pb = StateGraph(ParentState); pb.add_node("team", wrapper); pb.add_edge(START, "team"); pb.add_edge("team", END); parent_b = pb.compile()

task = {"messages": [HumanMessage(content="Find the figure for Q3.")]}
for label, app in (("(a) shared key", parent_a), ("(b) wrapper, own state", parent_b)):
    out = app.invoke(task)
    print(f"{label:<24} parent messages: {len(out['messages']):>2}   parent tokens: {tok(out['messages']):>5,}")
print("a second delegation to the same team, in the same parent run:")
for label, app in (("(a) shared key", parent_a), ("(b) wrapper, own state", parent_b)):
    g = StateGraph(ParentState if "wrapper" in label else TeamState)
    g.add_node("team1", wrapper if "wrapper" in label else team); g.add_node("team2", wrapper if "wrapper" in label else team)
    g.add_edge(START, "team1"); g.add_edge("team1", "team2"); g.add_edge("team2", END)
    out = g.compile().invoke(task)
    print(f"{label:<24} parent messages: {len(out['messages']):>2}   parent tokens: {tok(out['messages']):>5,}")
```

```text
langgraph 1.3.6 | langchain-core 1.9.8
(a) shared key           parent messages:  8   parent tokens: 1,023
(b) wrapper, own state   parent messages:  2   parent tokens:    24
a second delegation to the same team, in the same parent run:
(a) shared key           parent messages: 15   parent tokens: 2,038
(b) wrapper, own state   parent messages:  3   parent tokens:    40
```

With the shared key, the parent ends up holding all 8 of the team's messages, 1,023 tokens, to learn one sentence. With the wrapper it holds 2 messages and 24 tokens. The second pair of lines is the point of the lesson: call the same team twice in the same run and the shared-key parent holds 15 messages and 2,038 tokens while the wrapper parent holds 3 and 40. The cost of the shared key is not a one-off. Every later decision by the parent re-reads all of it, which is the quadratic growth Program 1 of lesson 03 measured, now happening because of how a graph was wired rather than because of a supervisor setting.

The LangGraph documentation (opened 2026-12-29) describes the same two options: "When the parent graph and subgraph **share state keys**, you can pass a compiled subgraph directly to `add_node`", and "When the parent graph and subgraph have **different state schemas** (no shared keys), invoke the subgraph inside a node function". It describes the second as mapping parent state to the subgraph's input, invoking the subgraph and mapping the output back. The documentation does not say which to prefer for context size. Program 2 is a measurement that you can use to choose.

### Program 3: three levels in the real package

Program 3 builds the tree of the first diagram with the real `langgraph-supervisor` package: two team supervisors, each over two workers, compiled with names and used as the "agents" of a top supervisor. The package was used here because lesson 03 covered it and because it builds nested supervisors in a few lines; its README now recommends the tools pattern for most uses, and a hierarchy can be built that way too (a team wrapped as a tool of the supervisor above it). Every model is a scripted stand-in (`scripted.py`, no key, no network), so what you see is the real framework's wiring.

```python
# Program 3: a hierarchy in the real langgraph-supervisor package: a top supervisor over two team supervisors, each over two workers.
# Every model is a scripted stand-in (scripted.py, no key, no network). The framework wiring is real.
import importlib.metadata as md
from scripted import Scripted, call
from langchain_core.messages import AIMessage
from langchain_core.tools import tool
from langchain.agents import create_agent
from langgraph_supervisor import create_supervisor
for p in ("langgraph", "langgraph-supervisor", "langchain"): print(f"{p:<22}{md.version(p)}")

@tool
def search(q: str) -> str:
    """Search the knowledge base."""
    return "result for " + q
def worker(name, text):
    return create_agent(Scripted(script=[call("search", q=name), AIMessage(content=text)]), tools=[search], name=name)

def build(output_mode):
    team_a = create_supervisor([worker("researcher", "Research: figure is 7."), worker("analyst", "Analysis: trend is up.")],
        model=Scripted(script=[call("transfer_to_researcher"), call("transfer_to_analyst"), AIMessage(content="Team A report: figure 7, trend up.")]),
        output_mode=output_mode, supervisor_name="team_a").compile(name="team_a")
    team_b = create_supervisor([worker("writer", "Draft: two paragraphs."), worker("reviewer", "Review: approved.")],
        model=Scripted(script=[call("transfer_to_writer"), call("transfer_to_reviewer"), AIMessage(content="Team B report: drafted and approved.")]),
        output_mode=output_mode, supervisor_name="team_b").compile(name="team_b")
    top = create_supervisor([team_a, team_b],
        model=Scripted(script=[call("transfer_to_team_a"), call("transfer_to_team_b"), AIMessage(content="Done: figure 7, trend up, draft approved.")]),
        output_mode=output_mode, supervisor_name="top").compile(name="top")
    return top

for mode in ("full_history", "last_message"):
    out = build(mode).invoke({"messages": [("user", "Find the figure, then write it up.")]})
    msgs = out["messages"]
    print(f"\noutput_mode={mode!r}: {len(msgs)} messages in the top supervisor's final state; authors in order:")
    print("  ", [str(getattr(m, 'name', None)) for m in msgs])
    if mode == "last_message":
        print("  tool calls made by the top supervisor:", [t["name"] for m in msgs if getattr(m, "name", None) == "top" for t in getattr(m, "tool_calls", [])])
        print("  messages written by workers (searches and drafts) that the top supervisor can see:", [m.content[:28] for m in msgs if getattr(m, "name", None) in ("researcher", "analyst", "writer", "reviewer")])
```

```text
langgraph             1.3.6
langgraph-supervisor  0.0.31
langchain             1.7.1

output_mode='full_history': 40 messages in the top supervisor's final state; authors in order:
   ['None', 'top', 'transfer_to_team_a', 'team_a', 'transfer_to_researcher', 'researcher', 'search', 'researcher', 'researcher', 'transfer_back_to_team_a', 'team_a', 'transfer_to_analyst', 'analyst', 'search', 'analyst', 'analyst', 'transfer_back_to_team_a', 'team_a', 'team_a', 'transfer_back_to_top', 'top', 'transfer_to_team_b', 'team_b', 'transfer_to_writer', 'writer', 'search', 'writer', 'writer', 'transfer_back_to_team_b', 'team_b', 'transfer_to_reviewer', 'reviewer', 'search', 'reviewer', 'reviewer', 'transfer_back_to_team_b', 'team_b', 'team_b', 'transfer_back_to_top', 'top']

output_mode='last_message': 12 messages in the top supervisor's final state; authors in order:
   ['None', 'top', 'transfer_to_team_a', 'team_a', 'team_a', 'transfer_back_to_top', 'top', 'transfer_to_team_b', 'team_b', 'team_b', 'transfer_back_to_top', 'top']
  tool calls made by the top supervisor: ['transfer_to_team_a', 'transfer_to_team_b']
  messages written by workers (searches and drafts) that the top supervisor can see: []
```

Two things to read in the output. First, with `output_mode='full_history'` the top supervisor's final state has 40 messages, and the authors in order show the whole tree's traffic: the top supervisor's transfer to team A, team A's transfer to the researcher, the researcher's search, and so on down and back up. With `output_mode='last_message'` the state has 12 messages and the top supervisor made exactly two tool calls (`transfer_to_team_a` and `transfer_to_team_b`). Second, the last line: the messages written by the workers that the top supervisor can see are an empty list. In this mode the top supervisor sees its own decisions, the transfers, and each team's last message. It does not see a single search or draft.

That is the property you want from a hierarchy, and it is a setting, not a given: with the other mode the top supervisor holds everything its subordinates wrote.

### Program 4: rebuilding the call tree from a callback

A hierarchy that you cannot see in a trace is a maze. Program 4 attaches a `BaseCallbackHandler` (a LangChain Core class) that records every run with its parent run id, then prints each model call with the chain of agent names above it. It also runs a flat supervisor over the same four workers and counts the same way. It reuses Program 3's wiring, so the model is the same scripted stand-in.

```python
# Program 4 (reuses Program 3's wiring): a hierarchy in the real langgraph-supervisor package: a top supervisor over two team supervisors, each over two workers.
# Every model is a scripted stand-in (scripted.py, no key, no network). The framework wiring is real.
import importlib.metadata as md, collections
from scripted import Scripted, call
from langchain_core.messages import AIMessage
from langchain_core.tools import tool
from langchain.agents import create_agent
from langgraph_supervisor import create_supervisor
for p in ("langgraph", "langgraph-supervisor", "langchain"): print(f"{p:<22}{md.version(p)}")

@tool
def search(q: str) -> str:
    """Search the knowledge base."""
    return "result for " + q
def worker(name, text):
    return create_agent(Scripted(script=[call("search", q=name), AIMessage(content=text)]), tools=[search], name=name)

def build(output_mode):
    team_a = create_supervisor([worker("researcher", "Research: figure is 7."), worker("analyst", "Analysis: trend is up.")],
        model=Scripted(script=[call("transfer_to_researcher"), call("transfer_to_analyst"), AIMessage(content="Team A report: figure 7, trend up.")]),
        output_mode=output_mode, supervisor_name="team_a").compile(name="team_a")
    team_b = create_supervisor([worker("writer", "Draft: two paragraphs."), worker("reviewer", "Review: approved.")],
        model=Scripted(script=[call("transfer_to_writer"), call("transfer_to_reviewer"), AIMessage(content="Team B report: drafted and approved.")]),
        output_mode=output_mode, supervisor_name="team_b").compile(name="team_b")
    top = create_supervisor([team_a, team_b],
        model=Scripted(script=[call("transfer_to_team_a"), call("transfer_to_team_b"), AIMessage(content="Done: figure 7, trend up, draft approved.")]),
        output_mode=output_mode, supervisor_name="top").compile(name="top")
    return top


# A callback handler that records every run with its parent, so the tree can be rebuilt after the fact
from langchain_core.callbacks import BaseCallbackHandler
class Recorder(BaseCallbackHandler):
    def __init__(self): self.runs = {}                       # run_id -> (parent_id, kind, name)
    def _add(self, kind, run_id, parent_run_id, name): self.runs[run_id] = (parent_run_id, kind, name or "?")
    def on_chain_start(self, serialized, inputs, *, run_id, parent_run_id=None, name=None, **kw): self._add("chain", run_id, parent_run_id, name)
    def on_chat_model_start(self, serialized, messages, *, run_id, parent_run_id=None, name=None, **kw): self._add("model", run_id, parent_run_id, name or "chat model")
    def on_tool_start(self, serialized, input_str, *, run_id, parent_run_id=None, name=None, **kw): self._add("tool", run_id, parent_run_id, name)

rec = Recorder()
build("last_message").invoke({"messages": [("user", "Find the figure, then write it up.")]}, config={"callbacks": [rec]})
def depth(rid):
    d = 0
    while rec.runs[rid][0] in rec.runs: rid = rec.runs[rid][0]; d += 1
    return d
print(f"recorded {len(rec.runs)} runs: {dict(collections.Counter(k for _, k, _ in rec.runs.values()))}; deepest nesting {max(depth(r) for r in rec.runs)} levels")
named = ("top", "team_a", "team_b", "researcher", "analyst", "writer", "reviewer")
def path(rid):                                              # the chain of agent names above a run, outermost first, repeats removed
    names = []
    while rid in rec.runs:
        n = rec.runs[rid][2]
        if rec.runs[rid][1] == "chain" and n in named and (not names or names[-1] != n): names.append(n)
        rid = rec.runs[rid][0]
    return " > ".join(reversed(names))
print("every model call, in start order, with the agents above it:")
calls = [rid for rid, (_, kind, _) in rec.runs.items() if kind == "model"]
for i, rid in enumerate(calls, 1): print(f"  call {i:>2}: {path(rid)}")
print("model calls per innermost agent:", dict(collections.Counter(path(r).split(" > ")[-1] for r in calls)))

# the same four workers under ONE supervisor, counted the same way
flat = create_supervisor([worker("researcher", "Research: figure is 7."), worker("analyst", "Analysis: trend is up."), worker("writer", "Draft: two paragraphs."), worker("reviewer", "Review: approved.")],
    model=Scripted(script=[call("transfer_to_researcher"), call("transfer_to_analyst"), call("transfer_to_writer"), call("transfer_to_reviewer"), AIMessage(content="Done.")]),
    output_mode="last_message", supervisor_name="top").compile(name="top")
rec2 = Recorder(); out = flat.invoke({"messages": [("user", "Find the figure, then write it up.")]}, config={"callbacks": [rec2]})
n_flat = sum(1 for _, k, _ in rec2.runs.values() if k == "model")
print(f"flat supervisor over the same four workers: {n_flat} model calls and {len(out['messages'])} messages; the two-level hierarchy: {len(calls)} model calls")
```

```text
langgraph             1.3.6
langgraph-supervisor  0.0.31
langchain             1.7.1
recorded 127 runs: {'chain': 100, 'model': 17, 'tool': 10}; deepest nesting 8 levels
every model call, in start order, with the agents above it:
  call  1: top
  call  2: top > team_a
  call  3: top > team_a > researcher
  call  4: top > team_a > researcher
  call  5: top > team_a
  call  6: top > team_a > analyst
  call  7: top > team_a > analyst
  call  8: top > team_a
  call  9: top
  call 10: top > team_b
  call 11: top > team_b > writer
  call 12: top > team_b > writer
  call 13: top > team_b
  call 14: top > team_b > reviewer
  call 15: top > team_b > reviewer
  call 16: top > team_b
  call 17: top
model calls per innermost agent: {'top': 3, 'team_a': 3, 'researcher': 2, 'analyst': 2, 'team_b': 3, 'writer': 2, 'reviewer': 2}
flat supervisor over the same four workers: 13 model calls and 22 messages; the two-level hierarchy: 17 model calls
```

The run recorded 127 runs in all (100 chains, 17 model calls, 10 tool calls) nested up to 8 levels deep, which is why the program filters to model calls and to the agent names. The listing is the whole hierarchy in 17 lines: the top supervisor decides three times (once to delegate to each team, once to finish), each team supervisor decides three times, and each worker makes two calls (a tool call, then its answer). Add them up: 3 + 3 + 3 + 8 = 17. The flat supervisor over the same four workers makes 5 decisions and the same 8 worker calls, 13 in all. The 4 extra calls are exactly the two team supervisors' decisions beyond what the single supervisor needed: the tree's cost for this job, in a line you can point at.

### Program 5: does a second level of choice route better? Two small real models

Program 5 tests the claim that a tree is justified by routing accuracy. Two small real local models, Qwen2.5-0.5B-Instruct and Qwen2.5-1.5B-Instruct (CPU, no sampling), choose a worker for 16 made-up customer requests, two for each of eight made-up workers in four made-up teams. The **flat** prompt lists the workers with a one-line description each and asks for one name. The **two-level** version first shows a list of teams (each described by its members' descriptions put together), then, inside the chosen team, a list of its two workers. A second round adds eight more made-up workers in four more teams as distractors (for example `fraud`, `audit`, `bugs`, `quotes`) while the 16 requests stay the same. A choice is made by the probability of the **first token** of each name in three spellings, as in lesson 03, so an invalid answer is impossible. The sample is 16 requests per cell and one run each: it can show a pattern and cannot give a rate.

```python
# Program 5: does a two-level choice route better than one flat choice? Small REAL local models, CPU, no sampling.
# Eight made-up workers in four made-up teams (then eight more in four more teams, as distractors); 16 made-up requests (two per
# first-eight worker, worded differently). The right worker is fixed by me.
#   flat       : one prompt lists all the workers with a one-line description; the model picks one
#   two-level  : the top prompt lists the teams (with the descriptions of their members merged); then the team prompt lists its 2 workers
# A choice is scored by the probability of the FIRST token of each name (in three spellings), the highest wins: an invalid answer is impossible.
import torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM
print("transformers", transformers.__version__, "torch", torch.__version__)
TEAMS = {
 "billing":   {"invoices": "looks up an invoice, its amount and whether it was paid",
               "refunds":  "decides whether money goes back to the customer and starts the payment reversal"},
 "logistics": {"shipping": "tracks a parcel and gives the delivery date",
               "returns":  "creates the return label and books the parcel pickup"},
 "account":   {"passwords": "resets a login and handles locked accounts",
               "profile":   "changes the name, address or email on the account"},
 "legal":     {"privacy":   "handles requests to see, export or delete personal data",
               "contracts": "answers questions about terms, notice periods and renewals"}}
EXTRA = {
 "sales":    {"quotes": "prepares a price offer and discounts for a new customer", "demos": "books a product demonstration with a person"},
 "support":  {"bugs": "collects error messages and bug reports about the product", "howto": "explains how to use a feature step by step"},
 "security": {"fraud": "flags suspicious charges and attempts to take over an account", "audit": "exports the log of who did what and when"},
 "partners": {"resellers": "handles requests from companies that sell the product on", "affiliates": "handles referral links and the commission paid for them"}}
REQS = [("invoices", "Was invoice 4471 paid, and for how much?"), ("invoices", "I need the amount on last month's bill."),
        ("refunds", "Please put the money for my cancelled order back on my card."), ("refunds", "Am I entitled to my money back for the broken lamp?"),
        ("shipping", "Where is my parcel and when does it arrive?"), ("shipping", "Has the package left the warehouse yet?"),
        ("returns", "I want to send the shoes back, how do I get a label?"), ("returns", "Can someone collect the box from my door on Friday?"),
        ("passwords", "I cannot log in and the page says my account is locked."), ("passwords", "I forgot my password."),
        ("profile", "Please change my email address on the account."), ("profile", "My street name is spelled wrong in my details."),
        ("privacy", "Delete all the personal data you hold about me."), ("privacy", "Send me a copy of everything you store on me."),
        ("contracts", "How many days of notice do I need to cancel the plan?"), ("contracts", "Does my subscription renew automatically?")]
BASE = dict(TEAMS)
def system(options):                                   # options: {name: description}
    lines = "\n".join(f"- {n}: {d}" for n, d in options.items())
    return f"You route customer requests. Choose the one best option for the request.\n{lines}\nAnswer with exactly one word: the option's name."

def choose(model, tk, req, options):
    first = {l: sorted({tk(v, add_special_tokens=False)['input_ids'][0] for v in (l, l.capitalize(), l.upper())}) for l in options}
    allt = [t for v in first.values() for t in v]; assert len(set(allt)) == len(allt), "two options share a first token"
    prompt = tk.apply_chat_template([{"role": "system", "content": system(options)}, {"role": "user", "content": req}], add_generation_prompt=True, tokenize=False)
    ids = tk(prompt, return_tensors="pt", add_special_tokens=False)["input_ids"]
    with torch.no_grad(): pr = model(ids).logits[0, -1].float().softmax(-1)
    sc = {l: sum(pr[t].item() for t in v) for l, v in first.items()}
    return max(sc, key=sc.get), ids.shape[1]

for name in ("Qwen/Qwen2.5-0.5B-Instruct", "Qwen/Qwen2.5-1.5B-Instruct"):
    tk = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
    print(f"\n{name}")
    for label, TEAMS in (("8 workers in 4 teams", BASE), ("16 workers in 8 teams", {**BASE, **EXTRA})):
        WORKER_TEAM = {w: t for t, ws in TEAMS.items() for w in ws}
        FLAT = {w: d for ws in TEAMS.values() for w, d in ws.items()}
        TOP = {t: "; ".join(ws.values()) for t, ws in TEAMS.items()}
        flat_ok = team_ok = both_ok = within_ok = 0; flat_tok = two_tok = 0; flat_wrong = []; two_wrong = []
        for want, req in REQS:
            got, n = choose(model, tk, req, FLAT); flat_ok += got == want; flat_tok += n
            if got != want: flat_wrong.append(f"{want}->{got}")
            t, n1 = choose(model, tk, req, TOP); team_ok += t == WORKER_TEAM[want]
            w, n2 = choose(model, tk, req, TEAMS[t]); two_tok += n1 + n2; both_ok += w == want
            if w != want: two_wrong.append(f"{want}->{w}" if t == WORKER_TEAM[want] else f"{want}->[{t}]{w}")
            if t == WORKER_TEAM[want]: within_ok += w == want
        k = len(REQS)
        print(f"  {label}")
        print(f"    flat       right {flat_ok}/{k}   prompt tokens per request {flat_tok / k:.0f}   wrong: {flat_wrong}")
        print(f"    two-level  right {both_ok}/{k}   prompt tokens per request {two_tok / k:.0f} (two calls)   team right {team_ok}/{k}, worker right given team right {within_ok}/{team_ok}")
        print(f"               wrong: {two_wrong}")
```

```text
transformers 5.27.1 torch 2.16.0+cpu

Qwen/Qwen2.5-0.5B-Instruct
  8 workers in 4 teams
    flat       right 10/16   prompt tokens per request 160   wrong: ['invoices->refunds', 'shipping->returns', 'shipping->returns', 'passwords->returns', 'profile->returns', 'privacy->contracts']
    two-level  right 6/16   prompt tokens per request 224 (two calls)   team right 9/16, worker right given team right 6/9
               wrong: ['invoices->refunds', 'shipping->[account]passwords', 'returns->[billing]refunds', 'returns->[account]passwords', 'passwords->profile', 'passwords->profile', 'privacy->[account]profile', 'privacy->[account]profile', 'contracts->[billing]refunds', 'contracts->[account]passwords']
  16 workers in 8 teams
    flat       right 7/16   prompt tokens per request 266   wrong: ['invoices->refunds', 'shipping->returns', 'shipping->quotes', 'returns->demos', 'profile->returns', 'privacy->passwords', 'privacy->quotes', 'contracts->howto', 'contracts->audit']
    two-level  right 7/16   prompt tokens per request 318 (two calls)   team right 10/16, worker right given team right 7/10
               wrong: ['invoices->refunds', 'shipping->[billing]refunds', 'returns->[sales]demos', 'passwords->profile', 'passwords->profile', 'profile->[billing]refunds', 'privacy->[billing]invoices', 'contracts->[billing]refunds', 'contracts->[billing]refunds']

Qwen/Qwen2.5-1.5B-Instruct
  8 workers in 4 teams
    flat       right 15/16   prompt tokens per request 160   wrong: ['returns->shipping']
    two-level  right 15/16   prompt tokens per request 224 (two calls)   team right 15/16, worker right given team right 15/15
               wrong: ['passwords->[legal]privacy']
  16 workers in 8 teams
    flat       right 15/16   prompt tokens per request 266   wrong: ['returns->shipping']
    two-level  right 14/16   prompt tokens per request 317 (two calls)   team right 14/16, worker right given team right 14/14
               wrong: ['passwords->[security]fraud', 'profile->[billing]invoices']
```

The 1.5B model routes 15 of 16 requests correctly with one flat list of 8, and 15 of 16 with two levels. With 16 workers it is 15 flat and 14 with two levels. The misses are different ones: flat missed `returns` (sent to `shipping`) in both rounds, while the two-level version at 8 workers missed `passwords` (sent to the legal team) and at 16 missed `passwords` and `profile` (sent to the security and billing teams), all three at the team step, which the lower level cannot undo. The 0.5B model is worse in every cell. At 8 workers it scored 10 of 16 flat and 6 of 16 with two levels (9 of 16 teams right, and 6 of those 9 then chose the right worker), and at 16 workers 7 of 16 both ways (10 of 16 teams right, 7 of those 10 right below). In every case the two-level version used more prompt tokens per request (224 against 160 at 8 workers; 317 and 318 against 266 at 16) and two model calls instead of one.

What this does not show is that a flat router never degrades. It was tested at 8 and 16 workers, with two small models, on requests I wrote. It does show that the claim "a flat supervisor of this size routes badly, so build a tree" is not true by itself and has to be tested on your workers and your model. A wrong team choice is an error that the lower level cannot fix, so the first-level accuracy bounds everything below it.

---

## 5. Practical CLI Workflows: Reading a Hierarchical Run

### Step 1: count model calls per agent from the run's trace

Program 4 prints one line per model call with the agents above it. A one-liner turns that into a per-agent count, which is what you read to see where calls go. Here it is on that output:

```text
$ python p4_trace.py > run.txt
$ grep '^  call' run.txt | sed 's/^  call *[0-9]*: //' | sort | uniq -c | sort -rn
      3 top > team_b
      3 top > team_a
      3 top
      2 top > team_b > writer
      2 top > team_b > reviewer
      2 top > team_a > researcher
      2 top > team_a > analyst
```

Each line is a count and the agent path. The top supervisor (`top`, 3 calls) is the same size as each team supervisor (`top > team_a`, `top > team_b`, 3 each). If a team supervisor's count is far above its workers' counts, the team is spending its calls on deciding, and a flat supervisor for that team would do. If one team's count is far above the others', look at that team first.

### Step 2: check which versions you are on

```text
$ python -c "import importlib.metadata as m; [print(p, m.version(p)) for p in ('langgraph','langgraph-supervisor','langchain','langchain-core')]"
langgraph 1.3.6
langgraph-supervisor 0.0.31
langchain 1.7.1
langchain-core 1.9.8
```

Nested supervisors, `output_mode` and the way a compiled team is named depend on the version, and the package's README recommends building supervisors from tools for most uses. Before you read old hierarchy code, check which one it uses.

### Step 3: ask the framework to show the graph

Every compiled graph can print itself as Mermaid text. Program 6 builds Program 3's hierarchy and prints the top graph, then tries the `xray=True` option that is meant to expand subgraphs.

```python
# Program 6 (CLI step): the same hierarchy as Program 3, printed as Mermaid text with get_graph(), collapsed and then with xray=True.
# Every model is a scripted stand-in (scripted.py, no key, no network).
import importlib.metadata as md
from scripted import Scripted, call
from langchain_core.messages import AIMessage
from langchain_core.tools import tool
from langchain.agents import create_agent
from langgraph_supervisor import create_supervisor

@tool
def search(q: str) -> str:
    """Search the knowledge base."""
    return "result for " + q
def worker(name, text):
    return create_agent(Scripted(script=[call("search", q=name), AIMessage(content=text)]), tools=[search], name=name)

def build(output_mode):
    team_a = create_supervisor([worker("researcher", "Research: figure is 7."), worker("analyst", "Analysis: trend is up.")],
        model=Scripted(script=[call("transfer_to_researcher"), call("transfer_to_analyst"), AIMessage(content="Team A report: figure 7, trend up.")]),
        output_mode=output_mode, supervisor_name="team_a").compile(name="team_a")
    team_b = create_supervisor([worker("writer", "Draft: two paragraphs."), worker("reviewer", "Review: approved.")],
        model=Scripted(script=[call("transfer_to_writer"), call("transfer_to_reviewer"), AIMessage(content="Team B report: drafted and approved.")]),
        output_mode=output_mode, supervisor_name="team_b").compile(name="team_b")
    top = create_supervisor([team_a, team_b],
        model=Scripted(script=[call("transfer_to_team_a"), call("transfer_to_team_b"), AIMessage(content="Done: figure 7, trend up, draft approved.")]),
        output_mode=output_mode, supervisor_name="top").compile(name="top")
    return top


app = build("last_message")
print(app.get_graph().draw_mermaid())
try:
    app.get_graph(xray=True).draw_mermaid()
except ValueError as e:
    print("xray=True ->", type(e).__name__ + ":", str(e)[:70])
```

```text
---
config:
  flowchart:
    curve: linear
---
graph TD;
	__start__([<p>__start__</p>]):::first
	top(top)
	team_a(team_a)
	team_b(team_b)
	__end__([<p>__end__</p>]):::last
	__start__ --> top;
	team_a --> top;
	team_b --> top;
	top -.-> __end__;
	top -.-> team_a;
	top -.-> team_b;
	classDef default fill:#f2f0ff,line-height:1.2
	classDef first fill-opacity:0
	classDef last fill:#bfb6fc

xray=True -> ValueError: Found duplicate subgraph 'team_a' -- this likely means that you're reu
```

The collapsed picture is the useful one for a hierarchy: the top supervisor and its two teams as three nodes, with the teams' insides hidden, which is the black-box view a parent has. On this wiring and these versions the `xray=True` expansion raised an error (the last line of the output): a team's graph and the node that holds it carry the same name, and the renderer refuses duplicate subgraph names. I did not dig further, so treat it as a limit of this wiring that I observed, not as a documented rule. If you want an expanded drawing, either give the team graph and its node different names or draw each team's graph on its own.

### Step 4: print the size of each level's context before each decision

The debugging tool for a hierarchy is the one from lesson 03 repeated per level: before each decision call, print the number of messages and tokens the supervisor holds, with its name. A top supervisor whose count grows by a team's whole transcript per delegation is the shared-key wiring of Program 2(a), or `output_mode='full_history'` from Program 3.

### Step 5: keep a routing test per level

Program 5's shape is a regression test: a fixed list of requests with the right worker, run through the top level (is the team right?) and then the team level (given the right team, is the worker right?). Keep the two scores separate. The top-level score bounds the whole system.

---

## 6. Going Deeper

**What the documentation says now.** The LangChain page on multi-agent systems (opened 2026-12-29) names five patterns: subagents, handoffs, skills, router and custom workflow. In its subagents pattern a main agent calls subagents as tools, and the page lists call counts for a one-shot request (4 for subagents against 3 for the others) and for a repeat request (8 for subagents, 5 for handoffs and for skills, 6 for the router). I did not run those comparisons, and they depend on the example. A hierarchy is the subagents pattern applied twice, and its extra calls are the ones Program 4 counted. The LangGraph subgraph page (opened the same day) says a compiled subgraph can be added directly as a node when the parent and the subgraph share state keys, and has to be called inside a node function when the schemas differ; it also lists three checkpointing modes for a subgraph (the default inherits the parent's checkpointer, one accumulates state across calls on the same thread, and one runs without checkpointing) and says to set the `subgraphs` option of `stream` to see a subgraph's output.

**Why the boundary needs a contract.** The report that crosses the boundary is the only thing the parent has, so what it contains decides what the parent can check. A free-text paragraph can be wrong in ways the parent cannot see. A report with fixed fields (a status, the answer, the evidence it rests on, the tokens and steps used) lets the parent check the cheap things: is the status "done", is a required field missing, did the team stay in budget. Anthropic's write-up of its multi-agent research system (13 June 2025, opened 2026-12-29) says each subagent needs "an objective, an output format, guidance on the tools and sources to use, and clear task boundaries", and describes vague tasks leading subagents to duplicate each other's work. At each level of a hierarchy the same holds: the parent's instruction to a team is a task description, and the team's report is its output format.

**How big a tree should be.** The same write-up gives rules of thumb for how much effort a task deserves: one agent with 3 to 10 tool calls for a simple fact-finding task, 2 to 4 subagents with 10 to 15 calls for comparisons, and more than 10 subagents for complex research. It also says its lead agents run subagents synchronously, waiting for a set of them to finish before going on. Both points fit this lesson's arithmetic: effort should follow the task, and a tree whose teams run one after another pays the full critical path. The numbers belong to that system and are not a rule for yours.

**Checks at the boundary, not only at the end.** The MAST study (Cemri et al., arXiv 2503.13657, which annotated 1,642 traces from 7 multi-agent frameworks) reports that in its experiments adding role specifications improved one system by 9.4% and adding high-level objective verification improved another by 15.6%, and concludes that relying only on final-stage, low-level checks is inadequate. A hierarchy has natural places for a check that is not final: the report that crosses a boundary can be validated against its schema and against the task before the parent continues. Those figures come from the study's own systems and tasks. They are not a promise for yours, and this lesson does not reproduce them.

**Where a tree makes a failure harder to find.** A wrong fact produced at the leaves is summarised by a team supervisor, summarised again by the top supervisor, and delivered in the confident voice of the top. Lesson 03's Program 5 measured what one level of re-wording does to exact details (10 of 27 kept). Two levels re-word twice. Where exact values matter, pass the leaf's text up unchanged (the forwarding of lesson 03) or carry the values as typed fields in the report.

**Cost control.** The reasons to cap depth are in Program 1: calls per leaf rise with depth, and the handoff term in the success estimate is paid at each inner node. A third level is justified when a team is itself big enough to be a flat supervisor's worth of workers, not because a diagram looks neater. A tree that is two levels deep at a fan-out of about four (16 leaves) already has 41 calls in this lesson's accounting.

**What is not in this lesson.** Retry and checkpoint behaviour inside a team, human approval at a team boundary and persistence across calls are covered in the LangGraph track; this lesson only used the subgraph checkpoint modes as described in the documentation, without running them.

---

## 7. Hands-On Lab: Draw the Boundary and Price the Tree

**Goal.** Move the wall between a team and its parent, change the shape of the tree, and read the effects in numbers.

### Step 1: price a different shape

In Program 1, add `(8, 2)` and `(2, 3)` to the list of `(fan, depth)` pairs and run it. Before you run it, write down which has more calls per leaf and which has the longer parallel critical path. Then check.

### Step 2: put the wall in a different place

In Program 2, change `wrapper` so that it also writes the team's last four messages, which include tool results, into the parent's `messages` (for example by returning `"messages": inner["messages"][-4:] + [AIMessage(...)]`). Predict the parent's message count and whether the token count is nearer to the shared-key row or the wrapper row, then run it.

### Step 3: break the report contract

In Program 2, make the wrapper return the team's whole message list rendered as one string in a single `AIMessage`. Count the parent's messages and tokens. The message count will look like the wrapper's. The token count will not. Write down why the count of messages is the wrong measure.

### Step 4: re-group the workers

In Program 5, move `returns` from the `logistics` team to `billing` (`logistics` is left with one worker, which the program accepts), and re-run the 1.5B model only by deleting the 0.5B name from the loop. Read the team-level and worker-level scores separately. The grouping of workers into teams is a design decision that changes which requests are hard at the top level, and you can see that it does.

### Change one thing and predict

In Program 1, change `P_WORKER` from 0.95 to 0.99, keep the handoff rate at 0.97, and compare the flat 16-worker supervisor with the 4 by 4 tree. Predict both success rates and say whether the tree's disadvantage grows or shrinks.

<details>
<summary>Answer</summary>

Flat: 0.99^16 × 0.97^2 = 0.801. Tree: 0.99^16 × 0.97^10 = 0.628. The tree's disadvantage in points grows, from 0.414 against 0.325 (9 points) to 0.801 against 0.628 (17 points). When the workers are more reliable, the handoffs become the main source of loss, and the tree has five times as many of them. This is a calculation on made-up rates, not a claim about any real system, but the direction (handoffs dominate as workers improve) is the reason to reduce the number of inner nodes.
</details>

### Stretch

Add a reserve and a per-team deadline to the budget slicing of Program 1, and write a function `check_report(report, slice)` that rejects a team report whose `tokens_spent` is above its slice. Decide what the parent does on a rejection (retry the team once, then report the open question). No solution is given.

### What you should have noticed

A hierarchy is a bargain with a known price: extra calls, extra handoffs, more depth to trace. What it buys is a wall around each team and a budget slice for each team, and both have to be built (a wrapper, an output mode, a slice), because the default wiring has neither. It did not buy better routing in this lesson's test, so that reason has to be shown on your own workers before it is allowed to justify a tree.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The top supervisor's cost per request is growing with the number of teams, much faster than the number of teams.</b></summary>

**Situation.** Each team added makes every top-level decision more expensive, and the answers do not get better.

**Question.** What do you check?

**Answer.** Print the messages and tokens the top supervisor holds before each decision. If each delegation adds a team's whole transcript, look at two things: whether teams were added as nodes that share the parent's `messages` key (Program 2(a)), and whether the output mode is `full_history` (Program 3). Switch to a wrapper with its own state or to `last_message`, and check that the worker messages visible to the top supervisor are an empty list, as in Program 3's last line.
</details>

<details>
<summary><b>Checkpoint 2: A request that should take a few calls takes dozens, and the traces show teams delegating to teams.</b></summary>

**Situation.** Calls per request are far above what the shape of the tree predicts.

**Question.** What do you compute and compare?

**Answer.** Compute the calls the shape predicts with Program 1's accounting (a supervisor makes one decision per child plus one to finish, a worker makes one call or two). Then count the calls per agent from the trace (the one-liner in section 5). Any agent with far more calls than the shape predicts is looping or re-delegating. Add a per-team budget slice and a step limit, and make the team return a report with a status when it runs out, so that the parent can decide what to do and not wait for a recursion limit.
</details>

<details>
<summary><b>Checkpoint 3: Answers are confidently wrong about one detail that a leaf worker got right.</b></summary>

**Situation.** The leaf's output was correct. The answer the user saw has a different figure.

**Question.** How do you find where it changed?

**Answer.** Compare, for a sample of runs, the leaf's final message, the team supervisor's report and the top supervisor's final text, and count exact-string losses for the ids, amounts and dates in them at each step. The level at which a value changes is the level that re-worded it. Carry the values as typed fields in the team report and have the top supervisor copy them (or forward the leaf's message), then add the exact-string check as a test on a fixed set of runs.
</details>

---

## Key takeaways

- **What is a hierarchical agent team?** A tree whose inner nodes are supervisors and whose leaves are workers, where a team is something a parent sends a task to and gets a short report from. Only the top sees the user.
- **What does a tree cost?** Calls and handoffs. For 16 workers it was 33 calls under one supervisor and 41 under four team supervisors, and with the made-up rates in this lesson the chance of a clean run fell from 0.414 to 0.325. Thin, deep trees are the worst: 3.81 calls per leaf for a binary tree of 16 leaves against 2.06 for the flat supervisor.
- **What does a tree reliably buy?** A wall around each team and a budget slice for each team. It did not buy better routing in this lesson's test: two small real models routed no better through two levels than through one, at 8 or at 16 workers, and used more prompt tokens.
- **Where does the wall come from?** From how you wire it. A compiled team added as a node with a shared `messages` key left the parent holding 8 messages and 1,023 tokens (15 and 2,038 after two delegations), and a wrapper with its own state left it 2 and 24 (3 and 40). With `langgraph-supervisor`, `output_mode='last_message'` gave the top supervisor 12 messages and none of the workers' own.
- **How do you slice a budget?** The parent keeps a reserve for its own final answer and divides the rest among its children, at every level. Without it, thirteen agents each told they may use 100,000 tokens can spend 1,300,000 on a 100,000 budget.
- **How do you see a hierarchy?** Record the parent of every run with a callback and print each model call with the agents above it. In Program 4 that was 17 model calls for the tree against 13 for a flat supervisor over the same four workers, and the four extra were the team supervisors' decisions.
- **When do you add a level?** When a team has a reason to be a unit (a private context, a budget slice, an owner) or a flat supervisor of it would be too big, and when you have tested that the flat version really fails on your workers and your model.
- **What crosses the boundary?** A report with fixed fields that the parent can check. Free text can be wrong in ways the parent cannot see, and each level that re-words a value is another chance to change it.

---

## Glossary: terms in one line

- **hierarchy**: a tree of supervisors over workers, in which each inner node delegates to its children and reports to its parent.
- **team**: a supervisor and its workers, packaged as one unit that takes a task and returns a report.
- **boundary wrapper**: a node that maps the parent's state into a team's private state, runs the team and writes back only a short report.
- **shared key**: a state field with the same name in parent and subgraph, through which everything the subgraph writes lands in the parent.
- **subgraph**: a compiled graph used as a node of another graph.
- **budget slice**: the part of a parent's token or step allowance that it hands to one child, with a reserve kept for its own answer.
- **critical path**: the calls that must wait for each other, which sets the time a request takes.
- **handoff**: the passing of a task down to a team or a result up to its parent, where information can be lost.
- **fan-out**: the number of children a supervisor delegates to.
- **callback handler**: an object that is told when each run starts and ends, used here to rebuild the call tree.

---

## Further Reading & Sources

Opened for this lesson on 2026-12-29:

- [LangGraph documentation: use subgraphs](https://docs.langchain.com/oss/python/langgraph/use-subgraphs) - adding a compiled subgraph as a node versus calling it inside a node function, checkpointing modes and streaming a subgraph.
- [LangChain documentation: multi-agent](https://docs.langchain.com/oss/python/langchain/multi-agent) - the five patterns and the call comparison.
- [LangChain documentation: supervisor pattern tutorial](https://docs.langchain.com/oss/python/langchain/supervisor) - sub-agents wrapped as tools.
- [langgraph-supervisor README](https://github.com/langchain-ai/langgraph-supervisor-py) - `create_supervisor`, output modes, and the recommendation to use the tools pattern for most uses.
- [How we built our multi-agent research system (Anthropic, 13 June 2025)](https://www.anthropic.com/engineering/multi-agent-research-system) - what a subagent's task description needs, effort scaling rules and the serial subagent limitation.
- [Why Do Multi-Agent LLM Systems Fail? (Cemri et al., arXiv 2503.13657)](https://arxiv.org/abs/2503.13657) - the failure taxonomy, and the finding that final-stage checks alone are inadequate.
- Source of the installed `langgraph_supervisor` package, read to confirm the `output_mode` parameter and the generated `transfer_to_*` and `transfer_back_to_*` tools.
- Models used in Program 5: Qwen2.5-0.5B-Instruct and Qwen2.5-1.5B-Instruct from the Hugging Face hub, run locally.
- Every count, token number, message list and routing result in the programs: this lesson, run on the versions named above. Nothing in it comes from a real incident or a real company.

## Next

[Swarm and Handoff Patterns](../05-swarm-and-handoff-patterns/README.md)
