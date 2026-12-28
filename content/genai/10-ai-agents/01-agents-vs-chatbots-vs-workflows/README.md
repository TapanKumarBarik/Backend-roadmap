# Agents vs. Chatbots vs. Workflows

> **Prerequisites:** [Lesson 00: What Makes Something an Agent](../00-what-makes-something-an-agent/README.md) and [Track 07, Module 10: Prompt Chaining](../../07-prompt-engineering/10-prompt-chaining/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Choosing an Architecture:**
> **Use the least autonomy that does the job.** If you can draw the steps of a task before it runs, write them as code and let the model fill in the boxes: that is a workflow, and it is cheaper, faster and easier to test. Reach for an agent only when the next step really depends on what the previous step returned, and then give it a short list of tools, a hard limit and a named way to stop. An agent that is chosen because the word sounds modern is the most expensive way to get an answer that a router would have given.

---

After this lesson you can sort a system into chatbot, workflow or agent by asking who chooses the next step, name the five workflow patterns of Anthropic's article and say what each one costs in model calls, count what an agent is able to do compared with a workflow (including which dangerous tools it can reach), compute when an agent is cheaper per resolved request than a workflow and when it is not, and measure a routing node on a set of tickets with a real small model, which turns out to be a more sobering experiment than it sounds. Every ticket, tool, price and success rate in this lesson is **constructed** for illustration; where a number comes from a real run it says so, and where a model is replaced by a toy function it says that as well.

## 1. The question this lesson answers

Lesson 00 defined an agent as a loop in which the model chooses the next step. That leaves a practical question for every system you will be asked to build: **given a task, which of the three shapes (a chatbot, a workflow, an agent) should it have, and what do you give up by choosing the more autonomous one?**

The question matters because the three shapes are not steps of an improvement ladder. They are different trades between flexibility and control. A chatbot has memory but no tools. A workflow has several model calls and tools, but a developer-written path. An agent has a model-chosen path. Moving down that list buys the ability to handle a request nobody predicted and pays for it in cost, delay, testability and risk. The lesson gives a way of choosing that you can run on a task description, the real cost arithmetic behind the choice, and one measured warning: even the humble routing node of a workflow is a model call that has to be tested like any other.

---

## 2. Visual Mental Models

### The decision, as questions

```mermaid
flowchart TD
    A{"Does the task need data or actions from outside the prompt?"} -- "no" --> B["Single call, or a chatbot if it needs the earlier turns"]
    A -- "yes" --> C{"Can you draw the steps before the run?"}
    C -- "yes" --> D["Workflow: chain, router, parallel, or critique loop"]
    C -- "no" --> E["Agent: a loop with tools, limits and an approval step for risky tools"]
```

The first question removes most tasks. Translating, summarizing and rewriting need only the text in the prompt, so they need a single call. The second question is the one that matters: if you can draw the boxes in advance, even if the boxes include a loop with a fixed bound, the design is a workflow. An agent is for the remaining tasks, where the number and kind of steps depend on what the earlier steps found, such as finding out why a job failed or working through a repository.

### Who holds the pen

```mermaid
flowchart TD
    U["Chatbot: the model answers each turn from the history"] --> W["Workflow: the code decides the order, the model fills the boxes"]
    W --> G["Agent: the model decides the order, the code limits and executes"]
```

Reading down the picture, control passes from the program to the model. The same ingredients appear at every level (a model, a prompt, maybe tools). What changes is the author of the control flow. That is why the testing story changes too: you test a chatbot by reading answers, you test a workflow by testing every node and every edge, and you test an agent by running it many times on many tasks and by testing that its limits hold when its choices are bad.

### The five workflow patterns

| Pattern | What the code does | Model calls it costs |
| :--- | :--- | :--- |
| Prompt chaining | runs steps in a fixed order with an optional check between them | one per step |
| Routing | classifies the input, then sends it down one specialised path | one for the router plus one or more on the path |
| Parallelization | runs independent pieces at once (sectioning), or the same piece several times and votes | many calls, but little serial delay |
| Orchestrator-workers | a model splits the task, workers do the pieces, a final call combines them | the number depends on the input |
| Evaluator-optimizer | one call drafts, another critiques, loop up to a bound | two per round |

These are the five patterns in Anthropic's *Building effective agents*. The names and one-line descriptions come from that article, which this lesson opened on 2026-12-27. Note that orchestrator-workers is the closest workflow to an agent, since the count of workers is not known in advance. It is still a workflow because the code path (split, work, combine) is fixed by the developer.

---

## 3. Worked Example: A Support Desk Chooses

> [!NOTE]
> **A constructed scenario, not a real incident.** The company, the queue, the tickets and every price and probability are invented. The prices and rates in Program 3 are made-up round numbers used to show a formula. They are not measurements and they are not typical of anything.

**The desk.** A small software company receives about a hundred support requests a day. Four kinds arrive: how-to questions answered from the documentation, order-status questions answered from an order table, refund requests that need the order looked up and a refund issued, and a long tail of everything else.

**Design 1: a chatbot.** One model call per message, with the conversation so far in the prompt and the documentation retrieved into it. It answers how-to questions and cannot look up an order or issue a refund, because it has no tools. For the other kinds it must refuse or guess. Its strength is that it is the simplest thing to build and has the lowest latency.

**Design 2: a workflow.** A router (one model call that returns a label) sends each ticket to one of three pipelines: documentation search, order lookup, or the refund flow of lookup, refund, close. Program 1 draws exactly this graph. Its properties are all visible in the code: three routes, three possible tool sequences, one route that can call the dangerous tool `issue_refund`, and no route that can call `send_email`. A reviewer can read the graph and sign off on it.

**Design 3: an agent.** One loop with five tools. For a ticket that fits no route (a refund for an order placed under a different email, a duplicate charge that spans two orders) it can try a lookup, read what it finds, try another, and decide. That is its whole advantage. Its cost is on the page of Program 1: with five tools and eight steps there are 390,625 sequences of calls (ignoring arguments), of which 98.3% include a dangerous tool, and the only protection from them is the guards you build plus your trust in the model's choices.

**The money.** Say the workflow handles 90% of tickets inside its graph and succeeds 97% of the time on those, and the agent handles any ticket and succeeds 85% of the time. If a failure or an unhandled ticket costs a person 4.00 to take over, and attempts cost 0.03 for the workflow and 0.12 for the agent (all four made up), then per request the workflow costs 0.538 and the agent 0.720. Move the coverage of the workflow down to 85% and the agent is already slightly cheaper (0.720 against 0.732). Below about 85% the agent wins. The decision flips with the share of requests that the workflow can handle, and the lesson's Program 3 shows the curve.

**Where it goes wrong, and the fix.** The tempting mistake is to compare the *best case* of the agent with the *average case* of the workflow, or the other way round. The honest comparison is cost per resolved request, including the people who take over, on a sample of real requests that includes the strange ones. The worked example also hides a trap in the workflow: its router is a model call, and a router that mislabels a ticket sends it down the wrong pipeline without any error. The CLI section measures this on a real small model, and it is worse than most people expect.

---

## 4. Runnable Python Example: What Each Design Can Do, Costs and Is Chosen For

All four programs use only the standard library, so the Run button works. Two of them use no model at all. Program 2 uses a **toy function** in place of a model, so the calls it counts are real counts of a fixed code path, and the text it produces is not the output of any model.

### Program 1: the set of things each design can do

```python
# What can each design DO? Count the executions a design allows, and how many of them touch a dangerous tool.
# The tool names are constructed. issue_refund stands for any tool with a side effect you would not want by accident.
from itertools import product

TOOLS = ["search_docs", "lookup_order", "issue_refund", "send_email", "close_ticket"]
DANGEROUS = {"issue_refund", "send_email"}

# A workflow is a graph the developer wrote: each node names the ONE tool it may use.
WORKFLOW = {                       # route -> fixed list of tool calls
    "how_to": ["search_docs"],
    "order_status": ["lookup_order"],
    "refund": ["lookup_order", "issue_refund", "close_ticket"],
}
print("workflow:", len(WORKFLOW), "routes; executions =", len(WORKFLOW))
for route, path in WORKFLOW.items():
    print(f"  {route:<13} -> {' > '.join(path)}")
paths_with_danger = [r for r, p in WORKFLOW.items() if DANGEROUS & set(p)]
print("  routes that can call a dangerous tool:", paths_with_danger)

# An agent chooses among ALL tools at every step, up to max_steps (arguments ignored, which only makes the real count larger).
print("\nagent: sequences of tool calls of exactly n steps (a lower bound on what the model may choose)")
print(f"{'steps':>5} {'sequences':>10} {'with a dangerous call':>22} {'share':>7}")
for n in (1, 2, 3, 4, 6, 8):
    total = len(TOOLS) ** n
    safe = (len(TOOLS) - len(DANGEROUS)) ** n
    print(f"{n:>5} {total:>10,} {total - safe:>22,} {1 - safe / total:>7.1%}")

# The check a reviewer can run on each design: which dangerous tools can ever be called?
for t in sorted(DANGEROUS):
    via = [r for r, p in WORKFLOW.items() if t in p]
    print(f"{t:<13} workflow: {'only via route ' + via[0] if via else 'unreachable'}   agent with all five tools: reachable at any step")
```

**Output:**

```text
workflow: 3 routes; executions = 3
  how_to        -> search_docs
  order_status  -> lookup_order
  refund        -> lookup_order > issue_refund > close_ticket
  routes that can call a dangerous tool: ['refund']

agent: sequences of tool calls of exactly n steps (a lower bound on what the model may choose)
steps  sequences  with a dangerous call   share
    1          5                      2   40.0%
    2         25                     16   64.0%
    3        125                     98   78.4%
    4        625                    544   87.0%
    6     15,625                 14,896   95.3%
    8    390,625                384,064   98.3%
issue_refund  workflow: only via route refund   agent with all five tools: reachable at any step
send_email    workflow: unreachable   agent with all five tools: reachable at any step
```

The workflow has three routes, and each route is a fixed list of tools. The check at the bottom is something a reviewer can do by reading the table: `send_email` is unreachable in this workflow, and `issue_refund` is reachable only through the route called `refund`. For the agent, the same questions have the answer "reachable at any step", because the model can choose any of the five tools at any step. The counting in the middle is the lower bound on how much freedom that is. With five tools and one step there are 5 possible calls and 2 of them are dangerous (40%). With three steps there are 125 sequences, of which 98 (78.4%) contain a dangerous call. With eight steps the share is 98.3% of 390,625. The count ignores arguments: the real space is larger because each call also has parameters. It also says nothing about how *likely* the model is to choose a dangerous sequence; a well-behaved model will mostly choose sensible ones. The point is that with the workflow the question "can it do X?" is answered by reading, and with the agent it is answered only by limits (what tools it is given, what the tool code refuses, what a person approves).

### Program 2: the patterns with a toy model, counting calls and serial depth

```python
# The five workflow patterns of Anthropic's article and an agent loop, on one constructed ticket, with a TOY model.
# toy_model is a deterministic function (keyword rules and string edits), NOT a language model. It exists to count calls and
# show who chooses the path. Meter records every call so each pattern's cost in calls and in serial depth is visible.
import re
from collections import Counter

class Meter:
    def __init__(self): self.calls = 0; self.depth = 0
    def call(self, role, text, serial=True):
        self.calls += 1
        if serial: self.depth += 1
        return toy_model(role, text)

def toy_model(role, text):
    t = text.lower()
    if role == "classify": return "refund" if "refund" in t else "order_status" if "where" in t else "how_to"
    if role == "split": return re.split(r"\s+and\s+|\?\s*", text.strip("? "))
    if role == "draft": return "We checked: " + text[:60]
    if role == "judge": return "ok" if len(text) <= 60 else "too long"
    if role == "shorten": return text[:55]
    if role == "outline": return ["greet", "answer"]
    if role == "vote": return "refund" if "refund" in t else "other"
    return text

TICKET = "Where is my order and can I get a refund for the late delivery?"

def chain(m):                                    # prompt chaining: fixed order, code gate between calls
    outline = m.call("outline", TICKET); assert outline
    draft = m.call("draft", TICKET)
    return draft if m.call("judge", draft) == "ok" else m.call("shorten", draft)

def route(m):                                    # routing: one classify call, then one specialised call
    r = m.call("classify", TICKET); return r, m.call("draft", TICKET)

def parallel(m):                                 # sectioning (3 independent checks) then voting (3 samples): serial depth stays small
    for role in ("judge", "judge", "judge"): m.call(role, TICKET, serial=False)
    m.depth += 1
    votes = Counter(m.call("vote", TICKET, serial=False) for _ in range(3)); m.depth += 1
    return votes.most_common(1)[0][0]

def orchestrator(m):                             # orchestrator-workers: the NUMBER of workers depends on the input, the code path does not
    parts = m.call("split", TICKET)
    results = [m.call("draft", p, serial=False) for p in parts]; m.depth += 1
    return m.call("draft", " | ".join(results))

def evaluator(m, max_rounds=3):                  # evaluator-optimizer: bounded critique loop
    draft = m.call("draft", TICKET)
    for _ in range(max_rounds):
        if m.call("judge", draft) == "ok": break
        draft = m.call("shorten", draft)
    return draft

def agent(m, max_steps=6):                       # agent: the policy picks the next step; here a scripted policy
    plan = ["classify", "draft", "judge", "draft", "judge"]       # what a model MIGHT choose; it could be longer or shorter
    for step in plan[:max_steps]: m.call(step, TICKET)
    return "finished"

DESIGNS = [("prompt chaining", chain, "code"), ("routing", route, "code"), ("parallelization", parallel, "code"),
           ("orchestrator-workers", orchestrator, "code (count set by input)"), ("evaluator-optimizer", evaluator, "code (bounded rounds)"),
           ("agent (scripted)", agent, "the policy, up to max_steps")]

if __name__ == "__main__":
    print(f"{'design':<22} {'model calls':>11} {'serial depth':>12}   who picks the path")
    for name, fn, who in DESIGNS:
        m = Meter(); fn(m)
        print(f"{name:<22} {m.calls:>11} {m.depth:>12}   {who}")
```

**Output (a toy function in place of a model; the numbers count calls of a fixed code path):**

```text
design                 model calls serial depth   who picks the path
prompt chaining                  4            4   code
routing                          2            2   code
parallelization                  6            2   code
orchestrator-workers             4            3   code (count set by input)
evaluator-optimizer              4            4   code (bounded rounds)
agent (scripted)                 5            5   the policy, up to max_steps
```

The "serial depth" column is the number of calls that must happen one after another, which is what decides the delay a user sees. Prompt chaining here makes 4 calls in a row, because the judge found the draft too long and the chain shortened it (the toy model's draft is 72 characters and its judge's limit is 60). Routing makes 2. Parallelization makes 6 calls, but only 2 deep, because three checks and three votes can overlap if the code really runs them concurrently (the toy code only counts them that way). Orchestrator-workers makes 4 calls, 3 deep, and the 4 is because this particular ticket has two parts: with three parts it would make 5. The evaluator-optimizer makes 4 calls because the first draft was rejected and one round of shortening was needed, and its bound of 3 rounds caps the worst case at 1 + 3 x 2 = 7 calls. The agent row is the scripted plan of 5 steps, and its worst case is whatever `max_steps` allows. Everything above the agent row has a bound that can be read off the code; the agent's bound is the guard you set.

### Program 3: when does an agent pay for itself?

```python
# Cost per RESOLVED request, for a workflow and an agent. Every input below is a MADE-UP round number chosen to show the formula.
# workflow: handles the share `cover` of requests that fit its graph; the rest are escalated to a person.
# agent: tries every request; a failed attempt also ends with a person.
COST_WORKFLOW = 0.03     # made-up cost per attempt
COST_AGENT = 0.12        # made-up cost per attempt (more calls, longer prompts)
P_WORKFLOW = 0.97        # made-up success rate on requests inside its graph
P_AGENT = 0.85           # made-up success rate of the agent on any request
HUMAN = 4.00             # made-up cost when a person has to take over

def per_request(cover, cost, p, handles_all):
    inside = 1.0 if handles_all else cover
    ok = inside * p                              # share resolved by the machine
    # every request pays the machine attempt; the rest pay a person as well
    return cost + (1 - ok) * HUMAN, ok

print(f"{'cover':>6} | {'workflow cost':>13} {'resolved':>9} | {'agent cost':>10} {'resolved':>9} | cheaper")
cross = None
for cover in (1.0, 0.95, 0.9, 0.85, 0.8, 0.7, 0.6, 0.5):
    cw, rw = per_request(cover, COST_WORKFLOW, P_WORKFLOW, False)
    ca, ra = per_request(cover, COST_AGENT, P_AGENT, True)
    print(f"{cover:>6.0%} | {cw:>13.3f} {rw:>9.1%} | {ca:>10.3f} {ra:>9.1%} | {'workflow' if cw < ca else 'agent'}")

# break-even coverage: workflow cost = agent cost
#   COST_W + (1 - cover*P_W) * HUMAN = COST_A + (1 - P_A) * HUMAN
cover_star = (COST_WORKFLOW - COST_AGENT + P_AGENT * HUMAN) / (P_WORKFLOW * HUMAN)
print(f"\nbreak-even coverage = {cover_star:.3f}: below it the agent is cheaper per request, above it the workflow is")
for h in (0.5, 1.0, 4.0, 20.0):
    c = (COST_WORKFLOW - COST_AGENT + P_AGENT * h) / (P_WORKFLOW * h)
    print(f"  if a person costs {h:>5.2f} to take over: break-even coverage {c:.3f}")
```

**Output (every input is a made-up round number):**

```text
 cover | workflow cost  resolved | agent cost  resolved | cheaper
  100% |         0.150     97.0% |      0.720     85.0% | workflow
   95% |         0.344     92.2% |      0.720     85.0% | workflow
   90% |         0.538     87.3% |      0.720     85.0% | workflow
   85% |         0.732     82.5% |      0.720     85.0% | agent
   80% |         0.926     77.6% |      0.720     85.0% | agent
   70% |         1.314     67.9% |      0.720     85.0% | agent
   60% |         1.702     58.2% |      0.720     85.0% | agent
   50% |         2.090     48.5% |      0.720     85.0% | agent

break-even coverage = 0.853: below it the agent is cheaper per request, above it the workflow is
  if a person costs  0.50 to take over: break-even coverage 0.691
  if a person costs  1.00 to take over: break-even coverage 0.784
  if a person costs  4.00 to take over: break-even coverage 0.853
  if a person costs 20.00 to take over: break-even coverage 0.872
```

The formula is cost per request = cost of the machine attempt + (share not resolved by the machine) x (cost of a person). For the workflow, the share resolved is the coverage times its success rate; for the agent it is its success rate on anything. With these made-up inputs, the workflow is cheaper when it covers 90% or more of requests, the two are equal at a coverage of 0.853, and the agent is cheaper below that. The last four lines show the break-even coverage as a function of what it costs a person to take over: the dearer the person, the higher the coverage the workflow needs to stay ahead (0.691 at 0.50, 0.872 at 20.00). Do not carry any figure from this table to a real decision. What carries over is the structure: the choice depends on the coverage of the graph, the reliability of each design and the cost of failure, and each of the three is measured on your own traffic.

<!-- play: genai-agent-cost -->

### Program 4: the choice as a function

```python
# The questions of the lesson as a function. The thresholds are MY rule of thumb, not figures from any article or paper.
def choose(task):
    why = []
    if not task["needs_external_data_or_tools"]:
        return "single call (a chatbot turn if it needs history)", ["nothing outside the prompt is needed"]
    if task["steps_known_in_advance"]:
        why.append("the steps can be drawn before the run")
        if task["input_kinds"] == 1: design = "augmented call or prompt chain"; why.append("one kind of input, so no router is needed")
        else: design = "workflow with a router"; why.append(f"{task['input_kinds']} kinds of input: classify first, then one pipeline each")
    else:
        why.append("the next step depends on what earlier steps return")
        design = "agent"
        if task["has_irreversible_tool"]: why.append("an irreversible tool is in reach: add an approval step")
        if task["latency_budget_s"] < 5: why.append("a budget under 5 s allows only a few serial model calls: cap max_steps low")
    return design, why

TASKS = {
 "translate a paragraph":                 dict(needs_external_data_or_tools=False, steps_known_in_advance=True, input_kinds=1, has_irreversible_tool=False, latency_budget_s=3),
 "answer from the refund policy":         dict(needs_external_data_or_tools=True, steps_known_in_advance=True, input_kinds=1, has_irreversible_tool=False, latency_budget_s=3),
 "sort tickets into 4 queues, then reply": dict(needs_external_data_or_tools=True, steps_known_in_advance=True, input_kinds=4, has_irreversible_tool=False, latency_budget_s=5),
 "find why a nightly job failed":         dict(needs_external_data_or_tools=True, steps_known_in_advance=False, input_kinds=1, has_irreversible_tool=False, latency_budget_s=120),
 "resolve a refund dispute":              dict(needs_external_data_or_tools=True, steps_known_in_advance=False, input_kinds=1, has_irreversible_tool=True, latency_budget_s=3),
}
for name, task in TASKS.items():
    design, why = choose(task)
    print(f"{name}\n   -> {design}\n      because: {'; '.join(why)}")
```

**Output:**

```text
translate a paragraph
   -> single call (a chatbot turn if it needs history)
      because: nothing outside the prompt is needed
answer from the refund policy
   -> augmented call or prompt chain
      because: the steps can be drawn before the run; one kind of input, so no router is needed
sort tickets into 4 queues, then reply
   -> workflow with a router
      because: the steps can be drawn before the run; 4 kinds of input: classify first, then one pipeline each
find why a nightly job failed
   -> agent
      because: the next step depends on what earlier steps return
resolve a refund dispute
   -> agent
      because: the next step depends on what earlier steps return; an irreversible tool is in reach: add an approval step; a budget under 5 s allows only a few serial model calls: cap max_steps low
```

This is the decision diagram in code, with the thresholds being my own rule of thumb and not from any article. Run it on tasks you know and read the "because" lines: they are the part worth arguing about. In the output, the refund dispute is an agent task with two warnings. An irreversible tool (a refund) calls for an approval step before it runs, and a 3-second budget rules out long chains of serial model calls, so `max_steps` has to be low or the task has to go to a person. Lesson 13 builds the approval step.

---

## 5. Practical CLI Workflows: Measuring the Routing Node

A router is a classification node, and a workflow is only as good as its nodes. This section measures the router with a real small model, on this machine, on 2026-12-27, with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1. The model is `Qwen/Qwen2.5-0.5B-Instruct`, 0.5 billion parameters, far weaker than a hosted model, so read the numbers as what a small model does and not as what routing costs you with a larger one. The programs need `torch` and `transformers`, so they are plain blocks.

### Step 1: 36 tickets, four labels, three classifiers

The program has 24 constructed tickets with gold labels that I wrote (six each for billing, bug, account and other) and a keyword rule that I wrote **after reading those 24 tickets**, so its score on them says nothing about the rule. To get an honest comparison it also has 12 more tickets, written *after the rule was frozen*, which it has never seen. The model is asked few-shot (four examples in the prompt, greedy decoding, 4 new tokens). The program scores it twice: as free text, where any word that is not one of the four labels is wrong, and constrained, where it takes the label whose first token the model finds most likely.

```python
# A router is a classification node, so it can be measured like one. 24 constructed tickets, 4 labels, gold labels written by hand.
# Compare a keyword rule with Qwen2.5-0.5B-Instruct (few-shot, greedy, 4 new tokens) and time every model call on this machine.
import time, statistics, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
LABELS = ["billing", "bug", "account", "other"]
TICKETS = [
 ("I was charged twice for March", "billing"), ("Please send me an invoice for last month", "billing"), ("My card was declined but money left my account", "billing"),
 ("Can I get a refund for the annual plan?", "billing"), ("Why did the price go up this month?", "billing"), ("The invoice shows the wrong company name", "billing"),
 ("The export button does nothing when I click it", "bug"), ("I get an error 500 when I upload a file", "bug"), ("The dashboard shows yesterday's numbers", "bug"),
 ("The app crashes on startup since the update", "bug"), ("Search returns no results for words I know exist", "bug"), ("The CSV download is empty", "bug"),
 ("I forgot my password", "account"), ("Please delete my account and my data", "account"), ("How do I add a colleague to my team?", "account"),
 ("I want to change the email on my profile", "account"), ("My login link has expired", "account"), ("Can I transfer ownership of the workspace?", "account"),
 ("Do you have a student discount programme?", "other"), ("What is your office address?", "other"), ("Are you hiring engineers?", "other"),
 ("Can I use your logo in a blog post?", "other"), ("Is there an API for developers?", "other"), ("Which countries do you ship merchandise to?", "other"),
]
# Written AFTER the keyword rule below was frozen, so the rule has never seen them: a held-out set.
HELD_OUT = [
 ("My receipt has the wrong VAT number", "billing"), ("Why was I billed on the 5th instead of the 1st?", "billing"), ("Cancel my subscription and return the money", "billing"),
 ("Clicking save reloads the page and my text is lost", "bug"), ("Notifications arrive twice for every comment", "bug"), ("The mobile layout overlaps the menu", "bug"),
 ("Can you merge my two logins into one?", "account"), ("I cannot sign in with my work email", "account"), ("How do I turn on two-factor authentication?", "account"),
 ("Do you have a partner programme for agencies?", "other"), ("Where can I read about your security certifications?", "other"), ("Could someone give a talk at our meetup?", "other"),
]
def keyword(t):
    t = t.lower()
    for label, words in [("billing", ["charge", "invoice", "card", "refund", "price", "paid"]), ("bug", ["error", "crash", "nothing", "empty", "no results", "shows"]),
                         ("account", ["password", "account", "login", "profile", "colleague", "workspace"])]:
        if any(w in t for w in words): return label
    return "other"
NAME = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME); lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
SYSTEM = "Classify the support ticket as one of: billing, bug, account, other. Reply with the label only."
SHOTS = [("I was billed after I cancelled", "billing"), ("The page crashes when I press save", "bug"), ("Reset my password please", "account"), ("Do you sponsor events?", "other")]
def model_label(ticket):
    msgs = [{"role": "system", "content": SYSTEM}]
    for q, a in SHOTS: msgs += [{"role": "user", "content": q}, {"role": "assistant", "content": a}]
    msgs.append({"role": "user", "content": ticket})
    ids = tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    t0 = time.time()
    with torch.no_grad(): out = lm.generate(**ids, max_new_tokens=4, do_sample=False)
    dt = time.time() - t0
    word = tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip().lower().split()[0].strip(".,")
    return word, dt, ids["input_ids"].shape[1]
first = [tok.encode(l)[0] for l in LABELS]; assert len(set(first)) == 4          # one distinct first token per label
def build(ticket):
    msgs = [{"role": "system", "content": SYSTEM}]
    for q, a in SHOTS: msgs += [{"role": "user", "content": q}, {"role": "assistant", "content": a}]
    msgs.append({"role": "user", "content": ticket})
    return tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt", return_dict=True)
def constrained(ticket):                              # pick the label whose first token the model finds most likely: it cannot answer "address"
    with torch.no_grad(): logits = lm(**build(ticket)).logits[0, -1]
    return LABELS[int(torch.argmax(logits[first]))]
def evaluate(name, data):
    times, free_ok, con_ok, kw_ok, bad = [], 0, 0, 0, []
    for text, gold in data:
        got, dt, n = model_label(text); times.append(dt)
        con = constrained(text); kw = keyword(text)
        free_ok += got == gold; con_ok += con == gold; kw_ok += kw == gold
        if got not in LABELS: bad.append(got)
    print(f"{name:<9} keyword rule {kw_ok:>2}/{len(data)} | model, free text {free_ok:>2}/{len(data)} | model, constrained to the 4 labels {con_ok:>2}/{len(data)} | not a label: {bad}")
    return times
t1 = evaluate("24 seen", TICKETS); t2 = evaluate("12 held-out", HELD_OUT)
n = build(HELD_OUT[0][0])["input_ids"].shape[1]
for text, gold in HELD_OUT:
    kw, con = keyword(text), constrained(text)
    if kw != gold or con != gold: print(f"held-out miss: gold={gold:<8} keyword={kw:<8} model={con:<8} | {text}")
print(f"prompt of {n} tokens with 4 examples; one free-text call on this machine: median {statistics.median(t1 + t2):.2f} s, max {max(t1 + t2):.2f} s")
```

**Output (a real run of Qwen2.5-0.5B-Instruct; one run, greedy decoding):**

```text
24 seen   keyword rule 24/24 | model, free text 14/24 | model, constrained to the 4 labels 16/24 | not a label: ['billings', 'address', 'yes']
12 held-out keyword rule  4/12 | model, free text  8/12 | model, constrained to the 4 labels  8/12 | not a label: []
held-out miss: gold=billing  keyword=other    model=bug      | My receipt has the wrong VAT number
held-out miss: gold=billing  keyword=other    model=billing  | Why was I billed on the 5th instead of the 1st?
held-out miss: gold=billing  keyword=other    model=billing  | Cancel my subscription and return the money
held-out miss: gold=bug      keyword=other    model=bug      | Clicking save reloads the page and my text is lost
held-out miss: gold=bug      keyword=other    model=bug      | Notifications arrive twice for every comment
held-out miss: gold=bug      keyword=other    model=bug      | The mobile layout overlaps the menu
held-out miss: gold=account  keyword=account  model=other    | Can you merge my two logins into one?
held-out miss: gold=account  keyword=other    model=account  | I cannot sign in with my work email
held-out miss: gold=account  keyword=other    model=account  | How do I turn on two-factor authentication?
held-out miss: gold=other    keyword=other    model=account  | Where can I read about your security certifications?
held-out miss: gold=other    keyword=other    model=account  | Could someone give a talk at our meetup?
prompt of 109 tokens with 4 examples; one free-text call on this machine: median 0.53 s, max 1.01 s
```

Start with the keyword rule. On the 24 tickets it was tuned on it scores 24 of 24. On the 12 it has not seen it scores 4 of 12, and the misses show why: "My receipt has the wrong VAT number", "Cancel my subscription and return the money" and "Notifications arrive twice for every comment" contain none of the words the rule looks for, so the rule falls through to `other`. A rule that looks perfect on the data it was written against is a rule that has memorized that data, which is true of keyword rules and of prompts alike.

The model scores 14 of 24 as free text on the first set, and the three answers that are not labels are visible in the first line: `billings`, `address` and `yes`. A router that returns a word outside its label set breaks the next line of code. Constrained to the four labels it gets 16 of 24, a net gain of two, because choosing among the labels instead of letting the model write anything rescues some of the three non-label answers. On the held-out set both versions score 8 of 12, and 8 of 12 is 67%. The errors are not random: it sent "Where can I read about your security certifications?" and "Could someone give a talk at our meetup?" to `account`, and "My receipt has the wrong VAT number" to `bug`. Note also the size of the sample: 12 tickets is far too few to rank the model against the rule with any confidence, and 36 in total is a size at which one ticket moves a score by 3 to 4 points. The result is a warning, not a ranking.

Two lessons follow for workflow design. First, every node of a workflow that is a model call needs a test set and a score, just like the agent does, and the score has to be on data the node's author has not tuned against. Second, constrain what you can: a router that must return one of four labels should be decoded as a choice among four labels (or use the provider's structured-output feature, Track 06 Lesson 07), so that the failure of returning `address` cannot happen.

### Step 2: from calls to seconds

The same run timed every free-text call: the median was 0.53 s and the maximum 1.01 s on this machine, which was shared with other work, so the figures are noisy. Program 2 gave the serial depth of each design. Multiplying the two gives a first estimate of the delay a user waits, which is where "agents are slow" comes from.

```python
# Serial depth x the measured time of one call. 0.53 s is the median of one Qwen2.5-0.5B call in the router run above (this machine, shared with other work).
from p2 import DESIGNS, Meter
PER_CALL = 0.53
print(f"{'design':<22} {'serial depth':>12} {'seconds if every call takes 0.53 s':>36}")
for name, fn, _ in DESIGNS:
    m = Meter(); fn(m)
    print(f"{name:<22} {m.depth:>12} {m.depth * PER_CALL:>36.2f}")
print("\nparallel calls are counted once in the depth: they overlap if your code really runs them concurrently")
```

**Output (depth from the toy run times the measured median; an estimate, not a measurement of any design):**

```text
design                 serial depth   seconds if every call takes 0.53 s
prompt chaining                   4                                 2.12
routing                           2                                 1.06
parallelization                   2                                 1.06
orchestrator-workers              3                                 1.59
evaluator-optimizer               4                                 2.12
agent (scripted)                  5                                 2.65

parallel calls are counted once in the depth: they overlap if your code really runs them concurrently
```

The routing workflow needs about 1.1 s of model time on this small model, the chain and the critique loop need 2.1 s, and the 5-step scripted agent needs 2.65 s. These estimates ignore tool time and assume every call takes the median, and a model that writes a long answer takes longer than one that writes a label of four tokens. What the table gives you is the shape: delay is serial depth times per-call time, parallel calls cost no extra depth, and the depth of an agent is whatever its policy chooses, up to the limit. If your latency budget is 3 seconds, the table says the budget buys about 5 calls of this size if they are serial and as many as you like if they overlap.

---

## 6. Going Deeper: What the Article Says, and What Others Mean by "Agent"

**The source.** Anthropic's *Building effective agents* (19 December 2024; opened for this lesson on 2026-12-27) makes the split used throughout this track. Workflows are "systems where LLMs and tools are orchestrated through predefined code paths", agents are systems where "LLMs dynamically direct their own processes and tool usage". Its advice is conservative on purpose: find "the simplest solution possible, and only increasing complexity when needed", and note that "optimizing single LLM calls with retrieval and in-context examples is usually enough" for many applications. It lists the cost of autonomy as "higher costs, and the potential for compounding errors", and says agents suit "open-ended problems where it's difficult or impossible to predict the required number of steps". That is the decision diagram of Section 2 in the authors' words.

**The patterns, in more detail.** The article describes prompt chaining as splitting a task into sequential steps with optional programmatic checks between them, which trades latency for accuracy. Routing classifies an input and directs it to a specialised follow-up task or model. Parallelization has two variants: sectioning (independent subtasks run at once) and voting (the same task run several times for diverse outputs), with results aggregated in code. Orchestrator-workers has a central model break a task down dynamically and delegate to worker models whose results it combines, which is the pattern closest to an agent, since the subtasks are not fixed in advance. Evaluator-optimizer pairs one model that generates with another that evaluates and gives feedback, in a loop. Program 2 is a skeleton of each, with toy functions in place of the models.

**Chatbot is a different axis.** The word "chatbot" describes the interface (a turn-taking conversation with memory), while workflow and agent describe the control flow. A support chatbot can be a single call, a workflow with a router behind it, or an agent with tools, and users cannot tell from the chat window. The distinction that matters to an engineer is what happens between the user's message and the reply: how many model calls, who chose them, what they can touch.

**Other uses of the word.** Product pages use "agent" for anything from a chat window with one tool to a long-running process that operates a computer. Providers' own guides describe the tool-calling loop in similar terms to Lesson 00: OpenAI's function calling guide (opened 2026-12-27) tells you to send tool definitions, receive tool calls, run your code, send the results back and repeat, and it advises setting "a deadline and a maximum number of calls for the whole task". Whether a given product is an agent in this track's sense is answered by Checkpoint 1 of Lesson 00: is there a loop whose exit depends on what the model returned?

**What the evidence says about tools versus no tools.** The ReAct paper (arXiv 2210.03629) is the evidence that giving a model actions and observations helps on some tasks and not on others. With PaLM-540B on HotpotQA, ReAct scored 27.4 exact match against 29.4 for chain-of-thought and 28.7 for standard prompting, so acting did not beat reasoning alone; on FEVER it scored 60.9 against 56.3 for chain-of-thought. The paper's best result on HotpotQA came from combining the two (ReAct then chain-of-thought with self-consistency, 35.1). These are one model and one set of prompts from 2022, and they cannot tell you how a model of today does on your task. What they support is the habit of the lesson: choose by measurement on your own task, since "the agent is better" is true for some tasks and false for others.

**The hybrid is the common case.** A real system is often a workflow whose one hard node is an agent, such as a router that sends 90% of tickets down fixed pipelines and the other 10% to a bounded agent with human approval, which is the design that the break-even curve of Program 3 favours when coverage is high. The reverse also happens: an agent that calls a workflow as one of its tools, for example a refund flow with fixed checks. Neither is a compromise. They are the design the arithmetic points to.

**What this lesson does not cover.** It does not teach the loop itself (Lessons 02 and 03), schemas (04) or the termination rules (07). It does not show any measurement of a real agent on a real task, which needs a model strong enough to be a policy. Lesson 03 runs the 0.5B model as a policy and reports what happens.

---

## 7. Hands-On Lab: Draw the Graph, Count the Paths

**Goal.** By the end you will have changed the workflow graph and watched what that does to what it can reach, moved the break-even point, and measured a node of your own.

**Setup.** Steps 1 to 3 use only the standard library. Step 4 reuses `c1.py` and needs `torch` and `transformers`.

### Step 1: add a route, change the reachable set

In Program 1 add a route `"cancel": ["lookup_order", "send_email", "close_ticket"]` to `WORKFLOW`. Predict the last two lines of output before you run it, and then say which one a reviewer would now need to look at.

### Step 2: move the break-even

In Program 3 set `P_AGENT = 0.95` and keep everything else. Predict whether the break-even coverage rises or falls and whether the workflow still wins at 90% coverage. Then set `COST_AGENT = 0.40` as well.

### Step 3: price a failure that is not a person

In Program 3 replace `HUMAN = 4.00` with `HUMAN = 40.00` to model a failure that is expensive (a wrong refund). What happens to the coverage at which the two designs are equal, and what does that say about the value of a better router?

### Step 4: measure your own router

Replace the 12 held-out tickets in `c1.py` with 12 of your own (real or realistic), freeze your keyword rule first, and run it. Record the two scores and read each wrong answer.

### Change one thing and predict

In Program 3 the break-even coverage was 0.853. **Predict** what happens to the break-even coverage if the workflow's success rate on tickets inside its graph drops from 0.97 to 0.90.

<details>
<summary>Answer</summary>

The formula is cover = (COST_W - COST_A + P_A x HUMAN) / (P_W x HUMAN). With P_W = 0.90 it is (0.03 - 0.12 + 3.40) / 3.60 = 3.31 / 3.60 = 0.919. The workflow now needs to cover 92% of requests to stay ahead, against 85%, because every ticket that it handles but fails is paid for with a person. So an unreliable node in a workflow moves the break-even toward the agent, which is the arithmetic reason to measure each node (Section 5) before deciding that a fixed graph is the cheaper design.
</details>

### Stretch

Extend `choose` in Program 4 with a fourth question, "is a wrong answer expensive?", and decide where it changes the recommendation (hint: it does not change workflow versus agent, it changes whether a person approves). Then run it on five tasks from your own work. No solution is given.

### What you should have noticed

A workflow can be reviewed by reading it, and an agent has to be limited by construction: that was visible as three routes against hundreds of thousands of call sequences. The cheaper design depends on how much of the traffic the graph covers, how reliable each design is and what a failure costs, and none of the three can be known without measuring. And the router, the smallest model call in the whole design, scored 8 of 12 on tickets nobody had tuned for. A workflow is only as good as its worst model node.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The team wants to replace a pipeline with an agent.</b></summary>

**Situation.** An invoice-processing pipeline of five fixed steps works, but a product manager would like it to be "agentic".

**Question.** What do you ask and what do you run?

**Answer.** Ask what the agent would do that the pipeline cannot: a list of real cases that the pipeline mishandles. Run both on a sample of last month's invoices, including the odd ones, and compare cost per correctly processed invoice, with the cost of the person who handles failures included (Program 3), the delay (Program 2 and Step 2) and the set of tools the agent would hold (Program 1). If the pipeline's coverage is high and its nodes are reliable, the numbers will say keep it. If the agent wins, it may still be best as a fallback for the pipeline's rejects only.
</details>

<details>
<summary><b>Checkpoint 2: The router sends a ticket to the wrong pipeline and nothing fails.</b></summary>

**Situation.** Customers report receiving documentation answers to refund requests. No error appears in the logs.

**Question.** What do you check?

**Answer.** Log the label returned by the router with every request, and take a sample of tickets with their labels and read them against what a person would label them (Step 1). Then compute the router's score on a labelled set that you keep fixed, and run that set whenever the prompt, the model or the label list changes. Check that the output is one of the allowed labels and fall back to a person or a safe default route when it is not. The failure was silent because a wrong label is still a valid value: only a test set measures it.
</details>

<details>
<summary><b>Checkpoint 3: What can this agent actually do?</b></summary>

**Situation.** A review asks which actions a proposed agent can perform, and the answer given is "it will only do sensible things".

**Question.** How do you answer the review?

**Answer.** Replace the sentence with a list. Write the registry of tools, mark each with whether it changes anything and whether it can be undone, and state for each dangerous one what stops a bad call: the tool refuses invalid arguments, a person approves it, or it is not in the registry at all. Program 1's last lines are the form of the answer: for each dangerous tool, "unreachable" or "reachable, with this control". Then test the controls with a scripted policy that tries each dangerous call, and check that the tool code or the approval step refuses it.
</details>

---

## Key takeaways

- **How do you tell a workflow from an agent?** By who chooses the next step: in a workflow the developer's code fixes the paths, in an agent the model chooses them at run time, up to a limit.
- **Is a chatbot a third kind?** No: chatbot names a conversational interface, and behind it can be a single call, a workflow or an agent.
- **What are the five workflow patterns?** Prompt chaining, routing, parallelization (sectioning and voting), orchestrator-workers and evaluator-optimizer, from Anthropic's article.
- **What can an agent reach that a workflow cannot?** Any tool at any step: in Program 1 a workflow had 3 routes and made `send_email` unreachable, while an agent with five tools had 390,625 call sequences at eight steps, 98.3% of them with a dangerous call.
- **When is the agent cheaper per resolved request?** When the workflow's graph covers too little of the traffic: with the lesson's made-up inputs, below a coverage of 0.853, and the point moves with the success rates and the cost of a failure.
- **Why is a workflow's router a risk?** It is a model call whose wrong label is still a valid value; on 12 unseen tickets Qwen2.5-0.5B scored 8 of 12 and a keyword rule scored 4 of 12, and the rule scored 24 of 24 on the tickets it was written from.
- **How do you make a classification node safer?** Constrain the output to the label set, test it on data it was not tuned on, and log the label with every request.
- **What does serial depth tell you?** The delay: depth times the time of one call, so parallel calls add no depth, a bounded loop has a bounded worst case, and an agent's worst case is its step limit.

## Glossary: terms in one line

- **chatbot**: an interface in which a model answers each turn from the conversation so far; it says nothing about the control flow behind it.
- **workflow**: a system in which code fixes the order of model calls and tool calls.
- **prompt chaining**: a workflow of fixed sequential calls, optionally with a code check between them.
- **routing**: a workflow node that classifies an input and sends it down one of several paths.
- **parallelization**: running independent calls at once (sectioning) or the same call repeatedly and voting.
- **orchestrator-workers**: a model splits a task, workers handle the pieces and the results are combined; the number of workers depends on the input.
- **evaluator-optimizer**: one call drafts and another critiques, in a loop with a bounded number of rounds.
- **serial depth**: the number of model calls that must run one after another, which sets the delay.
- **coverage**: the share of requests that fit the paths a workflow was written for.
- **held-out set**: examples written or collected after a rule or prompt was frozen, used to measure it honestly.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-27.

- [Building effective agents (Anthropic Engineering, 19 December 2024)](https://www.anthropic.com/engineering/building-effective-agents) - the definitions of workflow and agent, the five workflow patterns, the advice to start simple and the notes on cost, compounding errors and stopping conditions.
- [ReAct: Synergizing Reasoning and Acting in Language Models (Yao et al., 2022)](https://arxiv.org/abs/2210.03629) - Table 1 (HotpotQA and FEVER results for PaLM-540B).
- [OpenAI function calling guide](https://developers.openai.com/api/docs/guides/function-calling) - the tool-calling flow and the advice to limit the number of calls per task.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the model of the routing experiment.
- Related lesson: [Track 07, Module 10: Prompt Chaining](../../07-prompt-engineering/10-prompt-chaining/README.md).

---

## Next

Continue to **[02-the-react-loop](../02-the-react-loop/README.md)** to read the paper that most agent loops come from and to run its thought, action and observation cycle step by step.
