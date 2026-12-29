# Multi-Agent Topologies Overview

> **Prerequisites:** [When One Agent Isn't Enough](../00-when-one-agent-isnt-enough/README.md), [LangGraph: State and Nodes](../../11-langchain-and-langgraph/12-langgraph-state-and-nodes/README.md), and [LangGraph: Edges and Conditional Routing](../../11-langchain-and-langgraph/13-langgraph-edges-and-conditional-routing/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 90m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Topology Choice:**
> **Give the system the least routing freedom the job needs, and keep the decision about who runs next separate from the data the agents produce.** Every edge you allow between agents is a path a run can take, and every path has to be tested and guarded. A fixed order has one path. A free-for-all among four agents has 3^L paths of length L. When a decision must be made by a model, count it as a model call that can be wrong, and measure how often.

---

After this lesson you can name the seven shapes that multi-agent systems take (pipeline, router, orchestrator-worker, supervisor, hierarchical team, swarm of handoffs, blackboard) as directed graphs, and say for each one **who decides the next step**, how many routing decisions a job costs, and what its failure surface is. You will have counted the paths each shape allows (a swarm of four agents has 2,187 walks of length 8, a pipeline has one path), measured how often two small real models route 24 customer messages correctly, run the same four-part job through four topologies with a simulator and read how their success rate, calls and tail latency change as the routing error rises, and measured the difference between letting artifacts flow through a supervisor and holding them in a store (a supervisor that read 63,902 tokens by value read 1,686 by reference for the same six artifacts). The programs run on **Python 3.12.14, tiktoken 0.14.0, transformers 5.27.1 and torch 2.16.0 (CPU), with Qwen2.5-0.5B-Instruct and Qwen2.5-1.5B-Instruct, on 2026-12-29**. No key, no hosted model, no framework and no telemetry are used: the topologies are plain Python so you can see what a framework would have to do for you.

## 1. The question this lesson answers

Lesson 00 asked whether to split an agent. This lesson assumes you have decided to, and asks **what shape the split should take**. The vocabulary is crowded: orchestrator, supervisor, manager, router, crew, swarm, team, hierarchy, graph, mesh. Frameworks use the same word for different things. The way through is to stop reading names and read the **wiring**: which agent may send control or a message to which other agent, and who chooses.

Three facts about any wiring are enough to compare designs.

**Who decides the next step.** In a pipeline nobody does: the order is in the code. In a router, one classifier decides once. In an orchestrator-worker design a planner decides up front which pieces to hand out. In a supervisor a model decides again after every result. In a swarm each agent decides, at the end of its own turn, whom to hand off to. In a blackboard no agent decides: a scheduler chooses who gets to read and write the shared store. A decision made by a model is a model call, it costs tokens and time, and it can be wrong.

**How many paths the wiring allows.** A pipeline of four stages has exactly one path. A swarm in which each of four agents may hand off to each of the other three has three choices at every step. The number of ways a run can go is the number of walks in the graph, and a behaviour you never tested is a behaviour you may meet in production. Program 1 counts them.

**What flows on each edge.** The messages that say who runs next (the **control plane**) are small. The artifacts that agents produce (a document, a table, a diff) are large. Designs that pass artifacts through the agent that does the routing pay for them again at every decision. Designs that keep artifacts in a store and pass references do not, and Program 4 measures the difference.

The examples are **constructed for this lesson**: made-up customer messages, made-up error rates where a rate is needed (each time it says so), and a job of four generic parts (research, analyse, write, review). Nothing in them comes from a real system. Names of frameworks appear only where a later lesson of this track teaches them.

---

## 2. Visual Mental Models

### Seven shapes, by who decides

```mermaid
flowchart TD
    A["Nobody decides: order is code"] --> A1["Pipeline"]
    B["One model decides once"] --> B1["Router, orchestrator-worker"]
    C["A model decides after every result"] --> C1["Supervisor, hierarchical team"]
    D["Each agent decides who is next"] --> D1["Swarm of handoffs"]
    E["A scheduler decides, agents share a store"] --> E1["Blackboard"]
```

The vertical order is roughly the order of freedom. The further down, the more decisions are made by a model at run time, the more paths exist, and the more of the behaviour has to be observed rather than read from the code. A pipeline can be reasoned about by reading it. A swarm has to be tested by running it many times.

### The same four agents, wired three ways

```mermaid
flowchart TD
    subgraph P["Pipeline"]
        P1["research"] --> P2["analyse"] --> P3["write"]
    end
    subgraph S["Supervisor"]
        S0["supervisor"] --> S1["research"]
        S0 --> S2["analyse"]
        S1 --> S0
        S2 --> S0
    end
    subgraph W["Swarm"]
        W1["research"] --> W2["analyse"]
        W2 --> W1
    end
```

The pipeline has one direction and no loop. The supervisor has a hub: every worker reports back to it and it decides again. The swarm has direct edges between the specialists and, with them, cycles that no one controls from above: the two agents in the picture can hand off to each other forever unless something stops them (lesson 05).

### Control plane and data plane

```mermaid
flowchart TD
    A["Control plane: who runs next and why"] --> B["Small messages: a name, a reason, an id"]
    C["Data plane: what agents produce"] --> D["Large artifacts: documents, tables, diffs"]
    B --> E["Supervisor reads this"]
    D --> F["The next worker reads only what it needs"]
```

If both planes go through one context window, the router pays for the data every time it decides. If they are separated, the router reads names and ids, and the worker reads the artifact once. Program 4 puts numbers on this.

---

## 3. Worked Example: Counting Paths and Decisions by Hand

This example is constructed, and Programs 1 and 3 compute the numbers. The job has four parts in a fixed order: research, analyse, write, review. Four agents, each good at one part.

**Pipeline.** The code calls the four agents in order. Routing decisions by a model: zero. Model calls: four. Paths from the entry point: one. If a worker fails, the run fails, and nothing in the wiring can recover.

**Supervisor.** Before each worker a supervisor model must name the next agent, and at the end it must decide to stop: five decisions plus four worker calls, nine calls in all (Program 3 measures a mean of 8.22 and a 95th percentile of 9 calls when the supervisor never errs). The supervisor can recover from a wrong choice, because it decides again after each result: if it picks the wrong worker, one wasted worker call and one new decision follow. With a routing error of 15% the mean rises to 9.83 calls and the 95th percentile to 15 calls. The paths from the entry point are many (Program 1 counts 20 walks of four edges and 320 of eight), and each one is a behaviour you have to be able to explain.

**Swarm.** The first specialist starts, does its part, and hands off to the next in the same call, so there are four calls and no separate decision calls (3.70 on average with no error). A wrong handoff costs one wasted call that goes to the wrong agent, which then hands off again. With a routing error of 15% the mean is 4.19 calls. The price is not in the calls. It is that the system is a graph with cycles and no hub: no agent sees the whole job, and the number of walks of length 8 is 2,187.

**Hierarchical.** A top supervisor picks a lead for research and analysis, then a lead for writing and review; each lead picks two workers and decides when it is done. Count: three decisions at the top, three for each lead, four worker calls, which is 13 calls at the minimum (Program 3 measures 11.84 on average, lower than 13 because runs in which a worker fails stop early). Each of the decisions can be wrong. That is why the hierarchy is the first design to blow a call budget: at a 15% routing error 38% of runs are over a budget of 16 calls.

**The lesson in the numbers.** Success when workers fail 5% of the time and routing never errs is the same for all four (0.81, which is 0.95^4). The topologies differ in what they cost to run and in what a routing error does to them. That is the real content of the choice.

---

## 4. Runnable Python Example: Four Programs on Topologies

Setup: Programs 1 and 3 and 4 need only Python and, for Program 4, `tiktoken`. Program 2 needs `torch` and `transformers` and the two Qwen2.5 Instruct models (0.5B and 1.5B).

### Program 1: the seven shapes as graphs, and how many paths each allows

The program writes each topology as a set of directed edges between named agents, then counts, for each, the nodes, edges, the largest number of outgoing edges and the number of walks from the entry point of exactly 4 and exactly 8 edges. A walk of exactly L edges ends where it ends: for a graph without cycles it stops existing at its depth, which is why a pipeline shows zero walks of length 8. For a graph with cycles the count grows with every step, and that growth is what the column measures.

```python
# Program 1: seven topologies as directed graphs. What each one allows, counted, not described.
# Agents: U = the user entry point, plus named agents. An edge A -> B means "A may hand control or a message to B".
# "Who decides" is the node that chooses the next agent at run time (None = the wiring is fixed in code).
from itertools import product

def graph(edges):
    nodes = sorted({x for e in edges for x in e}); return nodes, set(edges)

N = ["research", "analyse", "write", "review"]                     # four worker roles used in every topology

TOPOS = {}
# 1. pipeline: fixed order
TOPOS["pipeline"] = (graph([("U", "research"), ("research", "analyse"), ("analyse", "write"), ("write", "review")]), None)
# 2. router: one classifier sends the request to exactly one worker, which answers
TOPOS["router"] = (graph([("U", "router")] + [("router", w) for w in N]), "router")
# 3. orchestrator-worker: the orchestrator plans, workers return results to it, it combines
TOPOS["orchestrator-worker"] = (graph([("U", "orch")] + [("orch", w) for w in N] + [(w, "orch") for w in N]), "orch")
# 4. supervisor: like the orchestrator but it loops: after every worker result it decides again (workers may be re-called)
TOPOS["supervisor"] = (graph([("U", "sup")] + [("sup", w) for w in N] + [(w, "sup") for w in N] + [("sup", "END")]), "sup")
# 5. hierarchical: a top supervisor over two team leads, each lead over two workers
TOPOS["hierarchical"] = (graph([("U", "top"), ("top", "lead1"), ("top", "lead2"), ("lead1", "top"), ("lead2", "top"),
                                 ("lead1", "research"), ("lead1", "analyse"), ("research", "lead1"), ("analyse", "lead1"),
                                 ("lead2", "write"), ("lead2", "review"), ("write", "lead2"), ("review", "lead2")]), "top and leads")
# 6. swarm / handoff: any agent may hand off to any other; the active agent decides
TOPOS["swarm"] = (graph([("U", "research")] + [(a, b) for a in N for b in N if a != b]), "each active agent")
# 7. blackboard: agents do not call each other; each reads and writes one shared store, a scheduler picks who runs
TOPOS["blackboard"] = (graph([("U", "board")] + [("board", w) for w in N] + [(w, "board") for w in N]), "scheduler")

def walks(edges, nodes, start, length):                          # number of distinct paths of exactly `length` edges from start
    cur = {start: 1}
    for _ in range(length):
        nxt = {}
        for a, c in cur.items():
            for (x, y) in edges:
                if x == a: nxt[y] = nxt.get(y, 0) + c
        cur = nxt
    return sum(cur.values())

print(f"{'topology':<20} {'nodes':>5} {'edges':>5} {'max out':>7} {'paths of 4':>10} {'paths of 8':>10}  who decides the next step")
for name, ((nodes, edges), who) in TOPOS.items():
    out = {n: sum(1 for (a, b) in edges if a == n) for n in nodes}
    print(f"{name:<20} {len(nodes):>5} {len(edges):>5} {max(out.values()):>7} {walks(edges, nodes, 'U', 4):>10,} {walks(edges, nodes, 'U', 8):>10,}  {who or 'nobody: fixed in code'}")
print()
# the number of ways a run could go grows with the wiring: this is the "routing freedom" that has to be tested and guarded
nodes, edges = TOPOS["swarm"][0]
print("swarm, paths of length L from the entry point:", {L: walks(edges, nodes, "U", L) for L in (1, 2, 4, 8, 12)})
nodes, edges = TOPOS["pipeline"][0]
print("pipeline, paths of length L from the entry point:", {L: walks(edges, nodes, "U", L) for L in (1, 2, 4, 8, 12)})
```

```text
topology             nodes edges max out paths of 4 paths of 8  who decides the next step
pipeline                 5     4       1          1          0  nobody: fixed in code
router                   6     5       4          0          0  router
orchestrator-worker      6     9       4         16        256  orch
supervisor               7    10       5         20        320  sup
hierarchical             8    13       3          8        128  top and leads
swarm                    5    13       3         27      2,187  each active agent
blackboard               6     9       4         16        256  scheduler

swarm, paths of length L from the entry point: {1: 1, 2: 3, 4: 27, 8: 2187, 12: 177147}
pipeline, paths of length L from the entry point: {1: 1, 2: 1, 4: 1, 8: 0, 12: 0}
```

The pipeline has 4 edges and exactly one path. The router has 5 edges and no walk of 4: it is a tree of depth 2, one decision and an answer. The orchestrator-worker, supervisor and blackboard have a hub with edges out to every worker and back, and so 16 to 20 walks of length 4 and 256 to 320 of length 8. The hierarchical team has 13 edges and fewer walks (8 and 128) because each node has a smaller choice (at most 3 outgoing edges against 4 or 5): a hierarchy trades breadth for depth, and the cost shows up as more decisions, not more choices per decision. The swarm has 13 edges but each agent can hand off to any of three others, so its walks grow as 3 to the power L: 27 at length 4, 2,187 at length 8 and 177,147 at length 12. That is a number to keep in mind when someone says "the agents will just figure out who should go next". The pipeline's last line shows the other end: one path, then zero.

### Program 2: how well do two small real models route a message?

Every topology in the middle of the list contains a routing decision, and that decision is made by a model that can be wrong. How wrong is a measurable thing. The program routes 24 made-up customer messages to one of four teams (billing, shipping, account, returns) with two **real local models**, Qwen2.5-0.5B-Instruct and Qwen2.5-1.5B-Instruct, on the CPU, without sampling: for each message it takes the probability the model gives to the first token of each of the four labels (in three spellings, such as billing, Billing and BILLING) as the model's next word, and picks the highest. It does this under three versions of the instruction: the four team names as a list, the same list reversed, and each name followed by one line saying what that team handles. Sixteen messages are clear (one team is right) and eight are mixed (for example a refund for a parcel that was sent back, where billing and returns are both reasonable; one is marked primary). These are small models and a tiny test, so read the result as an example of **how to measure** the routing error that Program 3 needs, not as the error of your router.

```python
# Program 2: how often does a small real model route a message to the right worker? (the "router" topology's one decision)
# Models: Qwen2.5-0.5B-Instruct and Qwen2.5-1.5B-Instruct, CPU, no sampling. For each message the program takes the next-token
# probability of the first token of each of the four labels (in three spellings: billing, Billing, BILLING), and picks the highest.
# One forward pass per message, no generation. Three versions of the instruction: the four names as a list, the same list reversed
# (a small model can lean on the position of a label), and each name with a one-line description of what that team handles.
# 24 made-up messages: 16 clear (one right label), 8 mixed (two labels are reasonable; one is marked primary).
import sys, torch, transformers
from collections import Counter
from transformers import AutoTokenizer, AutoModelForCausalLM
print("transformers", transformers.__version__, "torch", torch.__version__)
LABELS = ["billing", "shipping", "account", "returns"]
CLEAR = [("I was charged twice for the same invoice.", "billing"), ("Why did my card get billed 40 dollars more than the quote?", "billing"),
 ("Please send me last month's receipt.", "billing"), ("Where is my parcel? It has been 9 days.", "shipping"),
 ("The courier says delivered but nothing arrived.", "shipping"), ("Can I change the delivery address for tomorrow's package?", "shipping"),
 ("I forgot my password and the reset email never comes.", "account"), ("Change the email address on my profile.", "account"),
 ("Delete my account and my data.", "account"), ("I want to send back the shoes, they are too small.", "returns"),
 ("How do I get a return label for a broken lamp?", "returns"), ("What is your policy for returning opened items?", "returns"),
 ("There is a charge on my statement I do not recognise.", "billing"), ("My package is stuck at a depot.", "shipping"),
 ("Two people use one login, can I add a second user?", "account"), ("The jacket does not fit, can I exchange it?", "returns")]
MIXED = [("I returned the parcel, where is my refund?", "returns"), ("My refund for the cancelled order has not reached my card.", "billing"),
 ("The package arrived damaged, I want my money back.", "returns"), ("Update my address for future deliveries and for invoices.", "account"),
 ("Was I charged for shipping on the item I am returning?", "billing"), ("The tracking page asks me to log in but I cannot.", "account"),
 ("The return label shows the wrong address.", "returns"), ("I got billed after I closed my account.", "billing")]

DESC = {"billing": "charges, invoices, receipts and money questions", "shipping": "parcels, couriers, delivery dates and addresses for delivery",
        "account": "login, password, profile and account closing", "returns": "sending items back, exchanges and return labels"}
def instruction(variant):
    if variant == "names":
        return "You route customer messages. Reply with exactly one word, the best team: " + ", ".join(LABELS[:-1]) + " or " + LABELS[-1] + "."
    if variant == "names reversed":
        o = LABELS[::-1]; return "You route customer messages. Reply with exactly one word, the best team: " + ", ".join(o[:-1]) + " or " + o[-1] + "."
    return "You route customer messages. Reply with exactly one word, the best team. " + " ".join(f"{l} handles {DESC[l]}." for l in LABELS)
VARIANTS = ["names", "names reversed", "names + descriptions"]

def probs(model, tk, first, variant, text):
    msgs = [{"role": "system", "content": instruction(variant)}, {"role": "user", "content": text}]
    prompt = tk.apply_chat_template(msgs, add_generation_prompt=True, tokenize=False)
    ids = tk(prompt, return_tensors="pt", add_special_tokens=False)["input_ids"]
    with torch.no_grad(): p = model(ids).logits[0, -1].float().softmax(-1)
    return {lab: sum(p[t].item() for t in first[lab]) for lab in LABELS}

for name in ("Qwen/Qwen2.5-0.5B-Instruct", "Qwen/Qwen2.5-1.5B-Instruct"):
    tk = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
    first = {l: sorted({tk(v, add_special_tokens=False)["input_ids"][0] for v in (l, l.capitalize(), l.upper())}) for l in LABELS}
    assert len({t for v in first.values() for t in v}) == sum(len(v) for v in first.values())
    print(f"\n{name}")
    for group, data in (("clear", CLEAR), ("mixed", MIXED)):
        for variant in VARIANTS:
            picks = []
            for text, want in data:
                s_ = probs(model, tk, first, variant, text); picks.append(max(s_, key=s_.get))
            right = sum(p == w for p, (_, w) in zip(picks, data))
            print(f"  {group:<5} {variant:<22} right {right:>2}/{len(data)}   choices {dict(Counter(picks))}")
```

```text
transformers 5.27.1 torch 2.16.0+cpu

Qwen/Qwen2.5-0.5B-Instruct
  clear names                  right  8/16   choices {'account': 8, 'returns': 8}
  clear names reversed         right  6/16   choices {'returns': 14, 'billing': 1, 'account': 1}
  clear names + descriptions   right 12/16   choices {'billing': 7, 'account': 5, 'returns': 4}
  mixed names                  right  5/8   choices {'returns': 6, 'account': 2}
  mixed names reversed         right  4/8   choices {'returns': 7, 'billing': 1}
  mixed names + descriptions   right  4/8   choices {'billing': 6, 'account': 2}

Qwen/Qwen2.5-1.5B-Instruct
  clear names                  right  6/16   choices {'returns': 13, 'billing': 2, 'shipping': 1}
  clear names reversed         right  7/16   choices {'returns': 13, 'billing': 3}
  clear names + descriptions   right 15/16   choices {'billing': 5, 'shipping': 4, 'account': 3, 'returns': 4}
  mixed names                  right  4/8   choices {'returns': 6, 'shipping': 1, 'billing': 1}
  mixed names reversed         right  5/8   choices {'returns': 5, 'billing': 2, 'account': 1}
  mixed names + descriptions   right  4/8   choices {'shipping': 4, 'billing': 2, 'returns': 1, 'account': 1}
```

The result is a better lesson than a good score would have been. With **names only**, both models were poor: Qwen2.5-0.5B-Instruct was right on 8 of 16 clear messages and Qwen2.5-1.5B-Instruct on 6 of 16, and the choices were lopsided. The 1.5B model answered "returns" for 13 of the 16 clear messages, including "I was charged twice for the same invoice." Reversing the list did not cure it (7 of 16, still 13 answers of "returns"), so this is not just a lean towards the last name in the list. It is that a team name on its own is not a specification: the model has to guess what "returns" or "account" covers, and it guessed badly. With **one line per team** the picture changed: the 0.5B model rose to 12 of 16 and the 1.5B model to 15 of 16 on the clear messages, with choices spread over all four teams. That is the first thing to take from the program: **the description of each route is part of the router, and it can matter more than the size of the model.**

The second thing is the mixed group. Those eight messages sit between two teams ("I returned the parcel, where is my refund?"), and the marked primary answer is my judgement, not a fact. With descriptions both models got 4 of 8, and the 1.5B model sent four of them to shipping. Whether that counts as an error depends on what a wrong team costs you. What the table does show is that a router that must choose exactly one team will choose one, with the same confidence, for a message that belongs to two. If such messages are common in your traffic, the router needs a way to say "both" or "none" and the worker behind it needs a way to hand the message on (lesson 05).

For Program 3 this gives a measured starting point, with the limits stated: on 16 clear messages and the described routes, the 1.5B model's routing error was 1 in 16, about 0.06. That is **one model, one prompt, 16 made-up messages**, so it carries wide uncertainty (one more miss would make it 0.12), and a message set from your own traffic would give a different number. Use it as the order of magnitude to put into the simulator, and the 0.15 and 0.30 rows as what happens if your traffic is harder than the sample.

### Program 3: one job, four topologies, a routing error that you can turn up

The program runs the four-part job through a pipeline, a supervisor, a swarm and a hierarchical team as small state machines, 100,000 runs for each, at four settings of the routing error q while the worker error stays at 5% (so that a run succeeds only if all four workers do their part). A scripted stand-in plays the model. The rules of the accounting are in the comments of the program: a supervisor's decision is one call, a wrong decision wastes one worker call and requires a new decision, and a swarm agent's handoff decision is part of its own call. The error rates are **made-up numbers** that you replace with the rates you measured (Program 2 shows how). The program's output is not a claim about any real system. It shows how the shapes respond to the same two kinds of error.

```python
# Program 3: the same four-part job (research, analyse, write, review, in that order) run through four topologies as state machines.
# A scripted stand-in plays the model. Two kinds of mistake, with made-up rates that you can change:
#   q = a ROUTING decision is wrong: the wrong agent runs (one wasted call) and the decision has to be made again
#   p = a WORKER's own result is wrong: nothing in this program detects that, so the whole job fails
# We count model calls and success within a budget of 16 calls. The topologies differ in WHO decides and HOW MANY decisions are made:
#   pipeline: no decisions (the order is code). supervisor: one decision call before every worker, plus one to finish.
#   swarm: the decision is made inside the worker's own call (no extra call). hierarchical: a top supervisor and two lead supervisors.
import random, statistics
BUDGET = 16

class Run:
    def __init__(self, q, p, rnd): self.q, self.p, self.rnd, self.calls, self.failed = q, p, rnd, 0, False
    def decision_call(self):                      # a supervisor decides: 1 call; if wrong, a wrong agent runs (1 call), decide again
        self.calls += 1
        while self.rnd.random() < self.q: self.calls += 2
    def folded_decision(self):                    # a swarm agent decides inside its own call; if wrong, the wrong agent runs one wasted call
        while self.rnd.random() < self.q: self.calls += 1
    def worker(self):                             # the right worker runs
        self.calls += 1
        if self.rnd.random() > self.p: self.failed = True

def pipeline(r):
    for _ in range(4):
        r.worker()
        if r.failed: return
def supervisor(r):
    for _ in range(4):
        r.decision_call(); r.worker()
        if r.failed: return
    r.decision_call()                             # the decision to stop
def swarm(r):
    for i in range(4):
        r.worker()
        if r.failed: return
        if i < 3: r.folded_decision()             # hand off to the next specialist
def hierarchical(r):
    for lead in range(2):
        r.decision_call()                         # top picks the lead
        for _ in range(2):
            r.decision_call(); r.worker()         # the lead picks a worker, the worker runs
            if r.failed: return
        r.decision_call()                         # the lead decides it is done
    r.decision_call()                             # top decides it is done

TOPS = [("pipeline", pipeline), ("supervisor", supervisor), ("swarm", swarm), ("hierarchical", hierarchical)]
RUNS = 100_000
for q, p in [(0.00, 0.95), (0.05, 0.95), (0.15, 0.95), (0.30, 0.95)]:
    print(f"routing error q = {q:.2f}, worker error 1 - p = {1 - p:.2f}   ({RUNS:,} runs each, seed fixed, budget {BUDGET} calls)")
    print(f"  {'topology':<14} {'success':>8} {'mean calls':>11} {'p95 calls':>10} {'over budget':>12}")
    for name, fn in TOPS:
        rnd = random.Random(5); ok = 0; cs = []; over = 0
        for _ in range(RUNS):
            r = Run(q, p, rnd); fn(r); cs.append(r.calls)
            if r.calls > BUDGET: over += 1
            elif not r.failed: ok += 1
        cs.sort()
        print(f"  {name:<14} {ok / RUNS:>8.3f} {statistics.mean(cs):>11.2f} {cs[int(0.95 * RUNS)]:>10} {over / RUNS:>12.3f}")
```

```text
routing error q = 0.00, worker error 1 - p = 0.05   (100,000 runs each, seed fixed, budget 16 calls)
  topology        success  mean calls  p95 calls  over budget
  pipeline          0.812        3.70          4        0.000
  supervisor        0.813        8.22          9        0.000
  swarm             0.812        3.70          4        0.000
  hierarchical      0.813       11.84         13        0.000
routing error q = 0.05, worker error 1 - p = 0.05   (100,000 runs each, seed fixed, budget 16 calls)
  topology        success  mean calls  p95 calls  over budget
  pipeline          0.812        3.70          4        0.000
  supervisor        0.813        8.71         11        0.000
  swarm             0.813        3.85          5        0.000
  hierarchical      0.743       12.69         17        0.070
routing error q = 0.15, worker error 1 - p = 0.05   (100,000 runs each, seed fixed, budget 16 calls)
  topology        success  mean calls  p95 calls  over budget
  pipeline          0.812        3.70          4        0.000
  supervisor        0.795        9.83         15        0.018
  swarm             0.813        4.19          6        0.000
  hierarchical      0.443       14.73         21        0.379
routing error q = 0.30, worker error 1 - p = 0.05   (100,000 runs each, seed fixed, budget 16 calls)
  topology        success  mean calls  p95 calls  over budget
  pipeline          0.812        3.70          4        0.000
  supervisor        0.655       12.11         19        0.161
  swarm             0.814        4.86          8        0.000
  hierarchical      0.122       18.85         29        0.730
```

With no routing error, all four topologies succeed 81% of the time (the pipeline's 0.812 is 0.95^4 = 0.8145 with sampling noise), and the cost differs by a factor of 3 in mean calls: 3.70 for the pipeline and swarm, 8.22 for the supervisor and 11.84 for the hierarchy. With a routing error of 15%, the supervisor still succeeds 79.5% of the time but its 95th percentile is 15 calls, near the budget, and 1.8% of runs exceed it; the hierarchical team succeeds 44% of the time and goes over budget on 37.9% of runs. At 30% the supervisor falls to 65.5% and the hierarchy to 12.2%. The swarm and the pipeline are flat in this program, and the next paragraph says why that is not the whole picture.

Two things to read from this. First, **a supervisor buys recovery with calls**: a wrong decision is repaired by the next one, so the supervisor's success holds up until the budget runs out, and what you pay is the tail (p95 calls 9, 11, 15, 19 as q goes 0, 0.05, 0.15, 0.30). Second, **the model leaves things out on purpose**. In this simulation a wrong handoff in a swarm costs a single wasted call and always recovers, because there is no loop in which two agents keep passing the task to each other and no information lost at a handoff. Those are the real failure modes of a swarm, and a program that does not model them cannot show them: lesson 05 builds them and runs them. A simulation shows the effect of the effects you put in.

### Program 4: artifacts through the supervisor, or by reference

The program runs a supervisor over workers whose artifacts are 800 or 3,000 tokens, with a scripted stand-in model and a real tokenizer (tiktoken, cl100k_base). In the **by value** design each artifact is appended to the supervisor's context, so the supervisor re-reads all of them on every later decision, and the writer is handed the whole context. In the **by reference** design the supervisor sees only an id, the first 120 characters and a token count, and the writer fetches the artifacts from the store by id. The summary here is just a text prefix: a real system would use a model-written summary or a typed field. The counts are tokens of the JSON-serialised messages, not a provider's bill.

```python
# Program 4: control plane against data plane. What does the supervisor have to read to do its job?
# Control plane = who runs next and why (small). Data plane = the artifacts that agents produce (large).
# Two designs for the same run: artifacts pass THROUGH the supervisor's context (by value), or the supervisor holds only a short
# summary and an id while the artifact sits in a store the next worker reads from (by reference). Scripted stand-in model, real tokenizer.
import json, random, tiktoken
enc = tiktoken.get_encoding("cl100k_base"); tok = lambda x: len(enc.encode(x if isinstance(x, str) else json.dumps(x)))
random.seed(3)
WORDS = "region quarter revenue cost churn margin forecast driver segment delta variance outlier cohort baseline trend".split()
def blob(n):
    out = []
    while tok(" ".join(out)) < n: out.append(random.choice(WORDS))
    return " ".join(out)

STORE = {}                                    # the data plane: id -> artifact
def run(by_reference, n_workers, artifact_tokens):
    sup = [{"role": "system", "content": "You are the supervisor. After each result, name the next worker or say FINISH."},
           {"role": "user", "content": "Produce the quarterly review."}]
    sent = 0; calls = 0
    for i in range(n_workers):
        sent += tok(sup); calls += 1                                   # supervisor decision call
        sup.append({"role": "assistant", "content": f"next: worker_{i}"})
        art = blob(artifact_tokens); aid = f"art-{i}"; STORE[aid] = art
        if by_reference:
            sup.append({"role": "user", "content": json.dumps({"id": aid, "summary": art[:120], "tokens": tok(art)})})
        else:
            sup.append({"role": "user", "content": art})
    sent += tok(sup); calls += 1                                       # the FINISH decision
    # the writer needs the artifacts to write the report: by value it is handed the supervisor's context, by reference it fetches the three ids
    writer = tok(sup) if not by_reference else tok([STORE[f"art-{i}"] for i in range(n_workers)])
    return sent, calls, writer, tok(sup)

print("scripted stand-in model, tiktoken cl100k_base; 'supervisor reads' is the sum of tokens sent to the supervisor over its calls")
print(f"{'workers':>7} {'artifact':>8} | {'design':<13} {'supervisor reads':>17} {'its last context':>17} {'writer reads':>13}")
for n_workers, a in [(3, 800), (6, 800), (6, 3000), (12, 800)]:
    for ref in (False, True):
        s, c, w, last = run(ref, n_workers, a)
        print(f"{n_workers:>7} {a:>8} | {'by reference' if ref else 'by value':<13} {s:>17,} {last:>17,} {w:>13,}")
```

```text
scripted stand-in model, tiktoken cl100k_base; 'supervisor reads' is the sum of tokens sent to the supervisor over its calls
workers artifact | design         supervisor reads  its last context  writer reads
      3      800 | by value                  5,153             2,529         2,529
      3      800 | by reference                564               234         2,406
      6      800 | by value                 17,702             5,010         5,010
      6      800 | by reference              1,647               424         4,812
      6     3000 | by value                 63,902            18,210        18,210
      6     3000 | by reference              1,686               434        18,012
     12      800 | by value                 65,129             9,972         9,972
     12      800 | by reference              5,497               800         9,624
```

For three artifacts of 800 tokens the supervisor read 5,153 tokens by value and 564 by reference. For six artifacts it read 17,702 against 1,647, for six artifacts of 3,000 tokens 63,902 against 1,686, and for twelve of 800 tokens 65,129 against 5,497. The by-value total grows with the square of the artifact count (each decision re-reads all the earlier ones), and the by-reference total grows linearly. The writer reads the same data in both designs (2,529 against 2,406 for the first case, the difference being the supervisor's own chatter), which is the point: the data is read **once, by the agent that needs it**. The price of by reference is real and it is not in the table: a supervisor that sees a 120-character prefix cannot judge the quality of an artifact, so a design that needs the supervisor to evaluate content needs a checker agent or a typed summary that carries the facts it must judge.

---

## 5. Practical CLI Workflows: Reading a Topology Off the Code and the Trace

### Step 1: draw the graph you actually built

Write the edges of your system as a list of pairs, as Program 1 does, and run the walk counter on it. Do this in review, before running anything. If the framework you use can print its graph (most can print a mermaid or ASCII picture of the compiled graph), diff that picture against the one in your design document. The common finding is an edge nobody meant: a worker that can call the supervisor back, or a second route to the final node.

```text
$ python p1_graphs.py | head -3
topology             nodes edges max out paths of 4 paths of 8  who decides the next step
pipeline                 5     4       1          1          0  nobody: fixed in code
router                   6     5       4          0          0  router
```

Read the "max out" column first. It is the largest number of choices any one agent has, which is also the largest decision you have to test.

### Step 2: count decisions in a trace

For a run that wrote a JSONL trace, with one line per model call and a field that says whether the call was a routing decision or worker work, a one-liner tells you the ratio. This is a template for your own trace file, not a run:

```text
$ python -c "import json,collections; c=collections.Counter(json.loads(l)['kind'] for l in open('trace.jsonl')); print(c)"
```

The output is a counter such as `Counter({'worker': 4, 'decision': 5})`. Compare the ratio with the one your topology predicts (Program 3: five decisions to four workers for a supervisor, none for a pipeline). A supervisor system that makes 30 decisions for four workers is looping.

### Step 3: re-run the router's accuracy test whenever you touch the prompt

Program 2 is a template for a regression test: a fixed list of messages with the right team, a model, a score. Keep the 20 to 50 messages that your router got wrong in production in that list. When you change the model, the prompt or the label names, run it again and read the clear and mixed groups separately: a change that raises the clear score and lowers the mixed one is trading one failure for another.

### Step 4: price the planes

Run Program 4 with your own artifact sizes and your own count of workers. If "supervisor reads" is more than a few times "writer reads", artifacts are flowing through the router.

---

## 6. Going Deeper

**The seven shapes, and what a framework calls them.** Pipeline, router, orchestrator-worker, supervisor, hierarchical team, swarm and blackboard are the names used in this lesson. The documentation of the LangChain project (page on multi-agent systems, opened 2026-12-29) lists five patterns of its own: subagents, handoffs, skills, router and custom workflow. They map onto these shapes as follows: "subagents" is the supervisor and orchestrator-worker shape, where a central agent calls others as tools; "handoffs" is the swarm shape, where the active agent changes with the conversation; "router" is the router shape; "skills" is a single agent that loads specialised prompts and knowledge when needed, which is the "keep one agent" end of the list; and "custom workflow" is anything wired by hand, including a pipeline. Anthropic's 2024 essay on building agents lists prompt chaining, routing, parallelisation, orchestrator-workers and evaluator-optimizer as workflow patterns and calls them workflows, not agents, because the control flow is in code. Naming differs and the wiring is the same.

**Why a fixed order is a design choice, not a limitation.** When the steps are known in advance, a pipeline whose order is code has no routing error, one path, and a cost you can compute before you run it. Its weakness is that it cannot adapt: a result that shows a step is unnecessary or a step is missing is not noticed. Putting a model in charge of the order buys adaptation and costs the decisions Program 3 counted.

**The router is the smallest multi-agent system.** One decision, one worker, and the worker does the work in its own context. It needs a way to say "none of these": a router that must pick one of four teams will pick one for a message that belongs to none, and the fifth label "ask a human" is cheap to add and measurable (Program 2's mixed group is the test).

**Orchestrator-worker against supervisor.** The two differ in when the plan is made. An orchestrator plans once from the task and the workers' outputs are combined at the end. A supervisor decides again after every result, so it can change the plan. The first has fewer decisions (Program 3's supervisor made five for four workers), the second recovers from surprises. The next two lessons build each.

**Hierarchies are about the context budget, not about management.** A tree of supervisors is justified when one supervisor cannot hold all the workers' interfaces in one context (lesson 00's tool-overload reason, one level up). Program 3 shows what it costs: at least 13 calls for four workers, and a call budget that a few routing errors exceed. A two-level tree for four workers is almost never right; for forty it can be.

**Blackboard and the scheduler.** In a blackboard design agents read and write one shared store and a scheduler (code or a model) chooses who runs. Its strength is that agents do not need to know about each other. Its weakness is that the store is shared mutable state: two agents that write the same key in the same step, or one agent reading a half-written result, are the standard bugs, and lesson 08 builds the store and breaks it.

**The cost of "free" choice.** The number of walks in a swarm grows as 3^L in Program 1. A real swarm does not take all of them: the agents' prompts make most handoffs unlikely. But a path that is unlikely is not a path that is tested, and a system with 177,147 paths of length 12 cannot be checked by listing them. Its safety has to come from invariants (a hop limit, a rule that a handoff must change the state, a detector for A to B to A) and not from enumeration. Lesson 05 builds those.

---

## 7. Hands-On Lab: Compare Topologies on Your Own Numbers

**Goal.** Choose a topology for a four-step job from numbers, not from a diagram.

### Step 1: add an eighth shape to Program 1

Add a "debate" topology: two agents that may each send to the other, plus a judge that both send to, plus the entry point connected to both debaters. Run the program. Read its walks of 4 and 8 and compare them with the supervisor's.

### Step 2: use the error you measured

Take the clear-group accuracy that Program 2 printed for the 1.5B model with descriptions (15 of 16) and compute q = 1 minus that accuracy, about 0.06. Put it in `p3_sim.py` as one of the settings (the closest of the four is fine to start) and read the supervisor row. Then take the mixed-group accuracy and do the same. The mixed group is 4 of 8, so q is 0.5 there and the supervisor row for 0.30 is an optimistic picture of it. If the two answers lead to different choices of topology, your router needs a "none of these" label before it needs a better model.

### Step 3: change the budget

Set `BUDGET = 12` in Program 3 and re-run it. Which topology goes over budget first, and at which q? Then set the budget to 30 and note that nothing is over: the choice of topology under a budget is a choice about the tail of calls, and the budget should come from the latency you can afford, not from what the program accepts.

### Step 4: a worker-error sweep

Change `p` from 0.95 to 0.99 and to 0.85, with q = 0.15. The success columns move in the same way for all four, because worker errors are not recoverable here. Write down in one line why a supervisor's recovery is no help against them.

### Change one thing and predict

In Program 4, make the by-reference summary the first 600 characters instead of 120. Predict the effect on the "supervisor reads" column for six artifacts of 800 tokens.

<details>
<summary>Answer</summary>

It rises, but stays far below the by-value design. The longer summary was run: the supervisor's reading for six artifacts of 800 tokens went from 1,647 to 3,012 tokens (about 1.8 times), and for twelve artifacts from 5,497 to 10,605, against 17,702 and 65,129 by value. The total is still linear in the number of artifacts, because the supervisor re-reads every earlier summary at each later decision and the summaries are short. What the longer summary buys is a supervisor that can judge more of the content; what it costs is read directly in the column.
</details>

### Stretch

Add a "blackboard with a model scheduler" to Program 3: each step a scheduler call picks which agent runs next, but all agents write to one store and each worker reads the whole store as its context. Count the calls and the tokens that the store adds to each worker call (use Program 4's tokenizer). No solution is given.

### What you should have noticed

A topology is a statement about who decides and how many ways a run can go. Decisions are model calls that can be wrong, and the shapes that decide most (supervisor, hierarchy) pay in calls and in the tail of the distribution, while the shapes that decide least (pipeline) cannot recover. The swarm looks cheap in a model that omits its failure modes. And separating the plane that routes from the plane that carries data changed the supervisor's reading by more than an order of magnitude in one of the cases tested.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The p95 latency of a supervisor system is several times its median, and the median is fine.</b></summary>

**Situation.** Most runs finish in about nine calls. A tenth take much longer.

**Question.** What do you check?

**Answer.** Count decisions per run from the trace (Step 2 of section 5) and read the distribution, not the mean. Program 3 shows the pattern: as the routing error rises the mean moves a little and the 95th percentile moves a lot, because wrong choices add calls in a geometric tail. Find the runs with the most decision calls and read their decisions: if the same wrong choice repeats, the supervisor's prompt does not give it what it needs to tell two workers apart, and the fix is in the descriptions of the workers, not in the model. Add a hop budget so that the tail is bounded, and a rule that two identical decisions in a row stop the run.
</details>

<details>
<summary><b>Checkpoint 2: The supervisor's context grows with every worker result and its decisions get worse.</b></summary>

**Situation.** With more workers, the supervisor's token use per decision keeps growing and it starts to pick the wrong worker or to repeat itself.

**Question.** What do you check and change?

**Answer.** Measure what the supervisor is sent per decision (Program 4's "its last context" column). If the artifacts are in its context, move them to a store and give it references with a summary the supervisor can judge (Program 4's by-reference design). Then re-run the routing test: the supervisor should do no worse, and the decision calls should be a fraction of the tokens they were. If it does worse, the summaries lack something it needs, and the fix is a typed summary, not a return to by value.
</details>

<details>
<summary><b>Checkpoint 3: The team's design document shows a clean hierarchy, and the running system does not behave like it.</b></summary>

**Situation.** The design is a tree. In production, runs are seen in which a worker calls an agent in another branch.

**Question.** How do you find and fix it?

**Answer.** Export the compiled graph or list the actual edges the code allows and diff it against the design (Step 1 of section 5). A framework that lets any node name any other node as the next one, or a tool that calls another agent directly, adds edges the tree does not have. Fix by removing the edge or by routing it through the parent, and add a test that fails when the set of edges differs from the approved list. Count walks of length 8 before and after as a one-number summary of how much freedom was removed.
</details>

---

## Key takeaways

- **How do you compare multi-agent designs?** By their wiring: who decides the next step, how many paths the edges allow, and what flows on each edge. The names (supervisor, crew, swarm) are less reliable than the edges.
- **Who decides in each shape?** Nobody in a pipeline (the order is code), one model once in a router or an orchestrator, a model after every result in a supervisor or hierarchy, each active agent in a swarm, and a scheduler in a blackboard.
- **How fast does freedom grow?** Program 1 counted 1 path for a four-stage pipeline, 20 walks of length 4 and 320 of length 8 for a supervisor, and 27, 2,187 and 177,147 walks of length 4, 8 and 12 for a swarm of four agents.
- **What does a routing decision cost?** A model call, and it can be wrong. In Program 3 a supervisor made 5 decisions for 4 workers (8.22 calls on average, 9 at the 95th percentile), and with a 15% routing error its 95th percentile rose to 15 calls.
- **Does a supervisor recover from a wrong choice?** Yes, by deciding again, and it pays in calls: success stayed at 79.5% with a 15% error while the tail grew. A hierarchy over four workers needs at least 13 calls and, at the same error, went over a budget of 16 calls on 37.9% of runs.
- **How good is a small model as a router?** It depends on the description of the routes more than on its size: with team names only, Qwen2.5-1.5B-Instruct got 6 of 16 clear messages right (13 answers of "returns"), and with one line per team it got 15 of 16. On 8 mixed messages it got 4 of 8. One model, one prompt, 24 made-up messages.
- **Why separate control from data?** A supervisor that read 63,902 tokens when artifacts passed through it read 1,686 when it held references, for six artifacts of 3,000 tokens. Data should be read once, by the agent that needs it.
- **What does a simulation not tell you?** Whatever you left out. Program 3's swarm looks cheap because it has no ping-pong and no information lost at a handoff, and those are the failures that matter in a swarm.

---

## Glossary: terms in one line

- **topology**: the set of allowed connections between agents, written as a directed graph.
- **routing decision**: the choice of which agent runs next, made by code or by a model.
- **walk**: a path through the topology that may revisit an agent, counted by its number of edges.
- **pipeline**: agents in a fixed order, with no decisions made at run time.
- **router**: one classifier that sends a request to one of several workers.
- **orchestrator-worker**: a planner that splits a task, hands the parts to workers and combines their results.
- **supervisor**: an agent that decides after every worker result who runs next or whether to stop.
- **swarm**: agents that hand off to each other directly, with the active agent deciding.
- **blackboard**: agents that read and write one shared store, with a scheduler choosing who runs.
- **control plane and data plane**: the small messages that say who runs next, and the large artifacts that agents produce.

---

## Further Reading & Sources

Opened for this lesson on 2026-12-29:

- [LangChain documentation: multi-agent](https://docs.langchain.com/oss/python/langchain/multi-agent) - the five patterns (subagents, handoffs, skills, router, custom workflow) and the idea that context engineering is at the centre of multi-agent design.
- [Building effective agents (Anthropic, 19 December 2024)](https://www.anthropic.com/engineering/building-effective-agents) - workflow patterns (prompt chaining, routing, parallelisation, orchestrator-workers, evaluator-optimizer) against agents.
- [Why Do Multi-Agent LLM Systems Fail? (Cemri et al., arXiv 2503.13657)](https://arxiv.org/abs/2503.13657) - failure modes by category, including step repetition, wrong assumptions and weak verification, which the topologies here can make more or less likely.
- Models used in Program 2: Qwen2.5-0.5B-Instruct and Qwen2.5-1.5B-Instruct from the Hugging Face hub, run locally.
- Every edge list, error rate, message and number in the programs: this lesson. The error rates in Program 3 are made-up. Nothing in it comes from a real incident or a real company.

## Next

[The Orchestrator-Worker Pattern](../02-the-orchestrator-worker-pattern/README.md)
