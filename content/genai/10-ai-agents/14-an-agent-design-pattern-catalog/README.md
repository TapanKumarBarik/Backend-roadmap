# An Agent Design Pattern Catalog

**Prerequisites:** [Agents vs. Chatbots vs. Workflows](../01-agents-vs-chatbots-vs-workflows/README.md), [The ReAct Loop](../02-the-react-loop/README.md), [Planning: Plan-and-Execute](../09-planning-plan-and-execute/README.md) and [Reflection and Self-Correction](../12-reflection-and-self-correction/README.md).

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Agent Patterns:**
> **Start with the simplest pattern that could work, count what it costs, and climb only when a measured failure asks you to.** The patterns form a ladder: one call, a fixed chain, a router, parallel calls, a planner that hires workers, a generate-and-check loop, and finally an agent that decides its own next step. Each rung buys flexibility with calls, tokens and latency, and adds a new way to fail. A pattern is a shape you can count: how many model calls, in what order, who decides what comes next.

---

After this lesson you can name the standard patterns for building with language models, draw the call graph of each, count the model calls, tokens and the critical-path latency each one costs on the same task, choose between them with a short list of questions, and say what each is known to get wrong. You will have run the patterns as code on a constructed support ticket, computed the expected cost of three designs for the same traffic, seen how error compounds with the number of steps, and measured a real 0.5B model as a router and as a voter, where it was worse than a keyword rule.

Nothing here calls a paid API. The "model calls" in Programs 1 and 2 are **scripted stand-ins** (plain rules that return a fixed kind of text), counted with a real tokenizer; the latencies are a **virtual clock** with made-up round numbers. Section 5 uses a real small model on this machine. The company, tickets and traffic mix are constructed.

## 1. The question this lesson answers

Given a task that needs a language model, which structure should wrap the model? One call may be enough. Or the work splits into fixed steps, or inputs fall into classes that deserve different handling, or independent sub-tasks can run at the same time, or the sub-tasks are not known in advance, or the output needs checking and improving, or the path through the task truly depends on what each step finds. These are different shapes with different costs, and the names for them are now standard: the Anthropic essay *Building effective agents* lists prompt chaining, routing, parallelization, orchestrator-workers and evaluator-optimizer as workflows, and agents as the open-ended end of the range (page read 2026-12-27).

The lesson gives you a way to pick without folklore. Section 2 draws the ladder and a choice chart. Section 3 prices each pattern on one ticket. Section 4 runs them. Section 5 asks a real model to do the routing step and counts how often it is right. The pattern names are vocabulary, and the useful skill is the arithmetic behind them: calls, tokens, critical path and the chance that a long chain survives.

---

## 2. Visual Mental Models

### The ladder: who decides the next step

```mermaid
flowchart TD
    A["One call: the model answers in one go"] --> B["Workflow: code fixes the order of the calls"]
    B --> C["Workflow with a decision: code or a classifier picks the branch"]
    C --> D["Agent: the model picks the next step each turn"]
```

The variable that matters is who chooses the next step. In a workflow the order of calls is written in code, so the cost is known before the run and the failures are the ones you can enumerate. In an agent the model chooses, so the cost is a distribution and the failures include loops, wrong tools and early stops. The Anthropic essay draws the same line: workflows follow predefined code paths, agents direct their own process and tool use, and the essay recommends starting with the simplest solution and adding complexity only when it demonstrably helps. The ReAct paper (Yao et al., 2022) is the origin of the agent end: reasoning and actions interleaved, with each observation feeding the next thought.

### Choosing a pattern

```mermaid
flowchart TD
    Q1{"Can one call do it well enough?"} -- "yes" --> S["Single call"]
    Q1 -- "no" --> Q2{"Are the steps known in advance?"}
    Q2 -- "yes" --> Q3{"Are some steps independent?"}
    Q3 -- "yes" --> P["Parallel sections, or voting"]
    Q3 -- "no" --> C["Prompt chain with gates"]
    Q2 -- "no" --> Q4{"Do inputs fall into classes?"}
    Q4 -- "yes" --> R["Route, then a pattern per class"]
    Q4 -- "no" --> A["Orchestrator-workers or an agent loop"]
```

Read the chart top to bottom as a series of cheap tests. The first exit is the most important one: a single call that is good enough beats every other pattern on cost, latency and the number of things that can break. The last box is the most expensive and the least predictable, which is why it is last. Two further patterns attach to any box: **evaluator-optimizer** (generate, check against a criterion, revise) when you have a check you trust, and **human approval** (Lesson 13) when the action cannot be undone.

### Fan-out and fan-in

```mermaid
flowchart TD
    I["Input"] --> O["Orchestrator or splitter"]
    O --> W1["Worker 1"]
    O --> W2["Worker 2"]
    O --> W3["Worker 3"]
    W1 --> S["Synthesiser"]
    W2 --> S
    W3 --> S
```

Parallel sections, voting and orchestrator-workers share this shape, and the difference is who creates the branches. In sectioning and voting the branches are fixed in code (three checks, five samples). In orchestrator-workers a model creates them at run time, so their number is unknown until the first call returns. The shape has one cost rule for latency and another for tokens. Latency is the slowest branch plus the split and the synthesis. Tokens are the sum over all branches, because every branch pays for its own prompt.

---

## 3. Worked Example: One Ticket, Seven Shapes

> [!NOTE]
> **A constructed scenario, not a real incident.** The ticket text, the scripted skills and the virtual clock (0.8 s per call plus 0.02 s per output token) are made up. They make the counting honest; they are not a benchmark of any model or provider.

**The task.** A customer writes: "Hi, I was charged twice for order 1042, 120 USD each time. Please refund one of them. Thanks, Ana". The system should produce a reply that names the order and the refund.

**What each shape does with it.** A *single call* writes the reply directly: 1 call. A *prompt chain* extracts the order and amount, checks that extraction found them (a gate in code stops the chain if not), classifies the ticket and writes the reply: 3 calls in sequence. *Routing* classifies first and then runs the handler for that class: 2 calls. *Parallel sections* run three independent checks at once (personal data, tone, policy) and then write the reply: 4 calls, but the three checks overlap in time. An *orchestrator* splits the job into three sub-tasks, three workers run, and a synthesiser merges: 5 calls. An *evaluator-optimizer* writes, checks the length, and rewrites until the check passes or three tries are used: 3 calls on the example. An *agent loop* takes turns until the model decides to stop: 4 turns here.

**The counts.** Program 1 counts each shape with a real tokenizer (tiktoken, `cl100k_base`, a stand-in; other models count differently). The single call is the cheapest at 1 call, 27 input and 30 output tokens, 1.40 virtual seconds. The chain costs 3.16 s, more than twice as long, because its calls are sequential. Parallel sections cost 2.22 s even though they make 4 calls, because three of them overlap, and they use 108 input tokens, four times the single call, because every branch re-reads the ticket. The orchestrator spends the most output tokens (138) because each worker writes. These are different prices for different jobs, not a ranking.

**Where it goes wrong, and the fix.** The first failure is choosing a pattern by its name instead of its cost: a team that reaches for an agent loop on a task that a three-step chain solves pays for a context that grows every turn (Section 4, Program 2: 3.14 calls and 2,675 input tokens per ticket against 3.00 and 2,100 for the chain, on the constructed traffic). The second is assuming voting gives independent errors. Program 1's simulation shows a majority of nine voters lifting accuracy from 0.805 to 0.994, but it assumed a fresh independent 20% coin flip for each vote. Section 5 measures a real model that is wrong in the same direction every time, and voting did almost nothing. The fix for both is the same habit: measure the pattern on your own cases before it is the default.

---

## 4. Runnable Python Example: Count the Patterns

Both programs use the standard library (Program 1 also uses `tiktoken`, which is not available to the Run button, so run it locally: `pip install tiktoken`). Neither calls a model. Every "call" is a scripted rule.

### Program 1: seven patterns on one ticket, and voting

```python
# Program 1: seven workflow and agent patterns on one constructed task, with calls, tokens and latency counted. tiktoken + stdlib.
# Every "model call" is a SCRIPTED STAND-IN: a plain function (regex rules) that returns a fixed kind of text. Nothing here is a model's answer.
# Latency is a VIRTUAL CLOCK with made-up round numbers: a call costs 0.8 s + 0.02 s per output token. Parallel calls cost the slowest one.
import re, random, tiktoken
enc = tiktoken.get_encoding("cl100k_base")
def ntok(s): return len(enc.encode(s))

class Meter:
    def __init__(self): self.calls = 0; self.tin = 0; self.tout = 0
    def call(self, fn, prompt):
        out = fn(prompt); self.calls += 1; self.tin += ntok(prompt); self.tout += ntok(out)
        return out, 0.8 + 0.02 * ntok(out)                       # (text, seconds of this call)

# ---- scripted "skills": what a model call would do, as rules ----
def extract(p):  m = re.search(r"order (\d+).*?(\d+(?:\.\d+)?) (?:USD|dollars)", p, re.S); return f"order={m.group(1)} amount={m.group(2)}" if m else "order=? amount=?"
def classify(p): return "billing" if re.search(r"refund|charge|invoice", p, re.I) else "tech" if re.search(r"error|crash|login", p, re.I) else "other"
def draft(p):    return "Hello, we are sorry about this. We looked at your order and will refund it within 7 business days. Please reply if anything is missing."
def check(p):    return "ok" if len(p.split()) < 60 else "too long"
def split(p):    return "1. find the order 2. check the refund policy 3. write the reply"

TICKET = "Hi, I was charged twice for order 1042, 120 USD each time. Please refund one of them. Thanks, Ana"
results = {}

def single():
    m = Meter(); t = 0; out, s = m.call(draft, TICKET); t += s; return m, t
def chain():
    m = Meter(); t = 0
    ex, s = m.call(extract, TICKET); t += s
    if "?" in ex: return m, t                                    # the gate between steps
    cl, s = m.call(classify, TICKET + " " + ex); t += s
    dr, s = m.call(draft, f"{cl}: {ex}"); t += s
    return m, t
def routing():
    m = Meter(); cl, s = m.call(classify, TICKET); dr, s2 = m.call(draft, TICKET); return m, s + s2
def sectioning():
    m = Meter(); ss = [m.call(f, TICKET)[1] for f in (check, check, check)]; dr, s = m.call(draft, TICKET); return m, max(ss) + s
def orchestrator():
    m = Meter(); plan, t = m.call(split, TICKET); steps = re.findall(r"\d\. ([^1-9]+)", plan)
    ws = [m.call(draft, st)[1] for st in steps]; syn, s = m.call(draft, " ".join(steps)); return m, t + max(ws) + s
def evaluator_optimizer():
    m = Meter(); t = 0; text = "x " * 80                           # a first draft that is too long
    for i in range(3):
        v, s = m.call(check, text); t += s
        if v == "ok": break
        text, s = m.call(draft, text); t += s
    return m, t
def react_agent():
    m = Meter(); t = 0
    for step in range(4):                                         # a loop whose length the model decides; here it takes 4 turns
        out, s = m.call(classify if step % 2 else extract, TICKET + " " * step); t += s
    return m, t

print(f"{'pattern':<22}{'calls':>6}{'tokens in':>11}{'tokens out':>11}{'seconds (virtual)':>19}")
for name, fn in [("single call", single), ("prompt chain", chain), ("routing", routing), ("parallel sections", sectioning),
                 ("orchestrator-workers", orchestrator), ("evaluator-optimizer", evaluator_optimizer), ("agent loop (4 turns)", react_agent)]:
    m, t = fn(); print(f"{name:<22}{m.calls:>6}{m.tin:>11}{m.tout:>11}{t:>19.2f}")

# ---- voting: n noisy classifiers, majority wins. The 20% error is a MADE-UP independent coin flip. ----
rng = random.Random(3); LABELS = ["billing", "tech", "other"]; truth = [rng.choice(LABELS) for _ in range(5000)]
def noisy(t): return t if rng.random() > 0.20 else rng.choice([l for l in LABELS if l != t])
print("\nvoting with independent 20% errors, 5000 tickets (a simulation, not a model)")
for n in (1, 3, 5, 9):
    right = 0
    for t in truth:
        votes = [noisy(t) for _ in range(n)]; right += max(votes, key=votes.count) == t   # a tie goes to the vote cast first, so the run is the same every time
    print(f"  {n} vote(s): {right / len(truth):.3f} accuracy, {n} call(s) per ticket")
```

**Output** (scripted stand-ins and a virtual clock, not a model):

```text
pattern                calls  tokens in tokens out  seconds (virtual)
single call                1         27         30               1.40
prompt chain               3         70         38               3.16
routing                    2         54         31               2.22
parallel sections          4        108         33               2.22
orchestrator-workers       5         51        138               3.96
evaluator-optimizer        3        192         33               3.06
agent loop (4 turns)       4        111         16               3.52

voting with independent 20% errors, 5000 tickets (a simulation, not a model)
  1 vote(s): 0.805 accuracy, 1 call(s) per ticket
  3 vote(s): 0.917 accuracy, 3 call(s) per ticket
  5 vote(s): 0.959 accuracy, 5 call(s) per ticket
  9 vote(s): 0.994 accuracy, 9 call(s) per ticket
```

The first table is the argument of Section 3 in numbers. The single call has the fewest calls and the shortest time. The chain's 3 calls add up to 3.16 s because they cannot overlap, while parallel sections make more calls (4) yet finish in 2.22 s because the three checks run together. The evaluator-optimizer's input tokens are the largest (192) because each retry re-sends the growing draft. The agent loop's 4 turns look cheap here only because every turn is a short scripted rule; Program 2 shows what a growing context does to a real loop.

<!-- play: genai-agent-patterns -->

The second table is a simulation, and it deserves a careful reading. With an independent 20% error per vote, 3 votes give 0.917, 5 give 0.959 and 9 give 0.994, a little above the binomial formula, which the lab computes. The assumption that carries the result is **independence**. Real samples from one model on one input are not independent, and Section 5 measures what happens then.

### Program 2: the expected cost of three designs, and how errors compound

```python
# Program 2: expected cost of three designs for the same traffic, and how errors compound with the number of steps. Standard library only.
# Everything is CONSTRUCTED: the traffic mix, the tokens per call and the price are round numbers chosen to show the shape.
import random
random.seed(21)
MIX = {"simple": 0.70, "medium": 0.25, "hard": 0.05}          # share of tickets by difficulty (assumed)
PRICE_IN, PRICE_OUT = 1.00e-6, 3.00e-6                        # per token, made up
def call_cost(tin, tout): return tin * PRICE_IN + tout * PRICE_OUT

def agent_loop(difficulty):
    """An agent run: the model decides how many turns it takes. Context grows each turn (every observation is appended)."""
    turns = {"simple": random.choice([2, 3]), "medium": random.choice([3, 4, 5]), "hard": random.choice([6, 8, 10])}[difficulty]
    tin = sum(500 + 250 * k for k in range(turns))             # prompt of turn k = 500 fixed + 250 per earlier turn
    return turns, tin, 60 * turns
def chain():                                                   # three fixed steps: extract, classify, draft
    return 3, 3 * 700, 3 * 80
def single():
    return 1, 600, 120
def routed(difficulty):
    c, tin, tout = 1, 300, 5                                   # a short router call
    k = {"simple": single, "medium": chain}.get(difficulty)
    if k: calls, i, o = k()
    else: calls, i, o = agent_loop("hard")
    return c + calls, tin + i, tout + o

N = 10_000
tickets = random.choices(list(MIX), weights=list(MIX.values()), k=N)
designs = {"agent for everything": lambda d: agent_loop(d), "chain for everything": lambda d: chain(), "router + single/chain/agent": routed}
print(f"{'design':<30}{'calls/ticket':>13}{'tokens in':>11}{'tokens out':>11}{'cost per 1000 tickets':>23}")
for name, f in designs.items():
    calls = tin = tout = 0
    for d in tickets:
        c, i, o = f(d); calls += c; tin += i; tout += o
    cost = call_cost(tin, tout) / N * 1000
    print(f"{name:<30}{calls / N:>13.2f}{tin / N:>11.0f}{tout / N:>11.0f}{cost:>23.3f}")

print("\nsuccess of a pipeline of n steps when each step is right with probability r (independent steps, an assumption)")
print(f"{'r':>6}" + "".join(f"{'n=' + str(n):>9}" for n in (1, 3, 6, 10, 20)))
for r in (0.99, 0.95, 0.90):
    print(f"{r:>6}" + "".join(f"{r ** n:>9.3f}" for n in (1, 3, 6, 10, 20)))
```

**Output** (a seeded simulation of constructed traffic: 70% simple, 25% medium, 5% hard tickets):

```text
design                         calls/ticket  tokens in tokens out  cost per 1000 tickets
agent for everything                   3.14       2675        188                  3.240
chain for everything                   3.00       2100        240                  2.820
router + single/chain/agent            2.85       1817        173                  2.336

success of a pipeline of n steps when each step is right with probability r (independent steps, an assumption)
     r      n=1      n=3      n=6     n=10     n=20
  0.99    0.990    0.970    0.941    0.904    0.818
  0.95    0.950    0.857    0.735    0.599    0.358
   0.9    0.900    0.729    0.531    0.349    0.122
```

Read the first table with its assumptions in view. The agent-for-everything design costs 3.14 calls and 2,675 input tokens per ticket because even a simple ticket pays for a context that grows by an observation every turn. The chain-for-everything design is cheaper, 3.00 calls and 2,100 tokens, but it is only valid if a fixed chain can handle the hard 5%, which this constructed table does not check. The routed design spends one short call to classify and then gives each ticket the lightest structure that fits: 2.85 calls, 1,817 input tokens, 2.336 per 1,000 tickets against 3.240 for the agent. The saving, 28%, exists only if the router is accurate enough and the cheap branches are good enough, and the next section measures a router that is not.

The second table is the reason for short pipelines. If each of n independent steps is right with probability r, the pipeline is right with probability r to the power n. At r = 0.95, ten steps succeed 59.9% of the time and twenty steps 35.8%; at r = 0.99 the same twenty steps give 81.8%. Independence is an assumption, and a real step usually depends on the previous one, which can make the picture better (a later step corrects an earlier one) or worse (an early error is inherited). The direction of the advice survives: every step you can remove, or protect with a check, raises the chance of a good result. This is the arithmetic behind the gates of the prompt-chaining pattern and the verification step of Lesson 12.

---

## 5. Practical CLI Workflows: A Real Model as Router and as Voter

These ran on this machine on 2026-12-27 with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1. The model is `Qwen/Qwen2.5-0.5B-Instruct` on the CPU. Eighteen constructed customer messages (six each of billing, tech and other) are classified by (a) the model with greedy decoding, (b) five samples at temperature 0.8 and a majority vote, and (c) a keyword rule. The rule was written by the author while composing the messages, so its 18 of 18 is an optimistic figure for rules; on messages written by someone else it would be lower. No API was called. The blocks need those libraries and are plain blocks.

### Step 1: the helper

```python
import torch, time
from transformers import AutoTokenizer, AutoModelForCausalLM
NAME = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME)
lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
def chat(messages, max_new_tokens=220, temperature=None, n=1, seed=0):
    ids = tok.apply_chat_template(messages, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    torch.manual_seed(seed); t = time.time()
    kw = dict(do_sample=True, temperature=temperature, top_p=1.0, top_k=0, num_return_sequences=n) if temperature else dict(do_sample=False)
    with torch.no_grad(): out = lm.generate(**ids, max_new_tokens=max_new_tokens, **kw)
    L = ids["input_ids"].shape[1]
    return [tok.decode(o[L:], skip_special_tokens=True) for o in out], L, time.time() - t
```

### Step 2: route 18 messages three ways

```python
# Routing and voting with a real small model. Qwen2.5-0.5B-Instruct on this machine's CPU.
import json, re, collections
from qwen import chat
LABELS = ["billing", "tech", "other"]
SYS = "Classify the customer message into exactly one category: billing, tech, or other. billing = money, charges, refunds, invoices. tech = errors, crashes, login, API problems. other = anything else. Reply with the single category word only."
DATA = [
 ("I was charged twice this month", "billing"), ("Please send me last month's invoice", "billing"), ("How do I get a refund for the annual plan?", "billing"),
 ("My card was declined at renewal", "billing"), ("Why did the price on my bill go up?", "billing"), ("Can I get a receipt for tax purposes?", "billing"),
 ("The API returns error 4092 on every call", "tech"), ("I cannot log in since this morning", "tech"), ("The dashboard crashes when I open reports", "tech"),
 ("Webhooks stopped arriving yesterday", "tech"), ("My export job fails with a timeout", "tech"), ("The SDK throws an import error on Python 3.13", "tech"),
 ("Do you have an office in Berlin?", "other"), ("I would like to speak to a sales person", "other"), ("Is there a student discount?", "other"),
 ("Can you add a dark mode?", "other"), ("Who are your investors?", "other"), ("What are your support hours?", "other"),
]
def keyword(msg):
    if re.search(r"charge|invoice|refund|bill|price|card|receipt", msg, re.I): return "billing"
    if re.search(r"error|crash|log in|login|api|webhook|timeout|sdk|fail", msg, re.I): return "tech"
    return "other"
def norm(t):
    t = t.strip().lower()
    for l in LABELS:
        if l in t: return l
    return "invalid"
single = 0; kw = 0; vote5 = 0; votes_agree_all = 0; secs = []; bad = 0
for msg, gold in DATA:
    m = [{"role":"system","content":SYS},{"role":"user","content":msg}]
    out, L, s = chat(m, max_new_tokens=6); secs.append(s); p = norm(out[0]); single += p == gold; bad += p == "invalid"
    kw += keyword(msg) == gold
    outs, _, s5 = chat(m, max_new_tokens=6, temperature=0.8, n=5, seed=1); vs = [norm(o) for o in outs]
    top, cnt = collections.Counter(vs).most_common(1)[0]; vote5 += top == gold; votes_agree_all += cnt == 5
    print(f"{msg[:44]:<44} gold={gold:<8} greedy={p:<8} keyword={keyword(msg):<8} votes={vs}", flush=True)
n = len(DATA)
print(f"greedy single call: {single}/{n} (invalid outputs {bad}); keyword rules: {kw}/{n}; 5 sampled votes at T=0.8: {vote5}/{n}; unanimous votes: {votes_agree_all}/{n}")
print(f"mean seconds per greedy call on this machine: {sum(secs)/len(secs):.2f}")
```

**Output** (a real run of the model above, one run on this machine):

```text
I was charged twice this month               gold=billing  greedy=billing  keyword=billing  votes=['billing', 'billing', 'billing', 'billing', 'billing']
Please send me last month's invoice          gold=billing  greedy=invalid  keyword=billing  votes=['invalid', 'invalid', 'invalid', 'invalid', 'invalid']
How do I get a refund for the annual plan?   gold=billing  greedy=billing  keyword=billing  votes=['billing', 'billing', 'billing', 'billing', 'billing']
My card was declined at renewal              gold=billing  greedy=billing  keyword=billing  votes=['billing', 'billing', 'billing', 'billing', 'billing']
Why did the price on my bill go up?          gold=billing  greedy=billing  keyword=billing  votes=['billing', 'billing', 'billing', 'billing', 'billing']
Can I get a receipt for tax purposes?        gold=billing  greedy=billing  keyword=billing  votes=['other', 'other', 'billing', 'billing', 'billing']
The API returns error 4092 on every call     gold=tech     greedy=billing  keyword=tech     votes=['other', 'other', 'billing', 'billing', 'billing']
I cannot log in since this morning           gold=tech     greedy=other    keyword=tech     votes=['other', 'other', 'other', 'other', 'tech']
The dashboard crashes when I open reports    gold=tech     greedy=billing  keyword=tech     votes=['other', 'other', 'billing', 'tech', 'tech']
Webhooks stopped arriving yesterday          gold=tech     greedy=billing  keyword=tech     votes=['other', 'other', 'billing', 'billing', 'billing']
My export job fails with a timeout           gold=tech     greedy=billing  keyword=tech     votes=['billing', 'billing', 'billing', 'billing', 'billing']
The SDK throws an import error on Python 3.1 gold=tech     greedy=billing  keyword=tech     votes=['other', 'other', 'billing', 'billing', 'billing']
Do you have an office in Berlin?             gold=other    greedy=other    keyword=other    votes=['other', 'other', 'billing', 'other', 'billing']
I would like to speak to a sales person      gold=other    greedy=other    keyword=other    votes=['other', 'other', 'billing', 'other', 'billing']
Is there a student discount?                 gold=other    greedy=billing  keyword=other    votes=['other', 'other', 'billing', 'other', 'billing']
Can you add a dark mode?                     gold=other    greedy=other    keyword=other    votes=['other', 'other', 'billing', 'other', 'billing']
Who are your investors?                      gold=other    greedy=other    keyword=other    votes=['other', 'other', 'other', 'other', 'other']
What are your support hours?                 gold=other    greedy=billing  keyword=other    votes=['other', 'other', 'billing', 'billing', 'billing']
greedy single call: 9/18 (invalid outputs 1); keyword rules: 18/18; 5 sampled votes at T=0.8: 10/18; unanimous votes: 7/18
mean seconds per greedy call on this machine: 1.00
```

The headline is plain: the model chose the right route for 9 of 18 messages with a greedy call, the five-sample vote got 10 of 18, and the keyword rule got 18 of 18 on messages it was written for. A 0.5B model is a weak classifier for this task and a frontier model would differ; what carries over is the way of finding out.

### Step 3: read where the router was wrong

```python
# confusion.py: read the saved routing run (real.out) and count what the greedy router answered for each true label. Standard library only.
import re, collections
rows = [re.search(r"gold=(\w+)\s+greedy=(\w+)\s+keyword=(\w+)\s+votes=(\[.*\])", l) for l in open("real.out", encoding="utf8", errors="replace") if "gold=" in l]
c = collections.Counter((m.group(1), m.group(2)) for m in rows)
labels = ["billing", "tech", "other"]
print(f"{'true label':<12}" + "".join(f"{'said ' + l:>14}" for l in labels + ['invalid']))
for g in labels: print(f"{g:<12}" + "".join(f"{c[(g, p)]:>14}" for p in labels + ["invalid"]))
said = collections.Counter(m.group(2) for m in rows)
print("greedy answers overall:", dict(said))
```

**Output:**

```text
true label    said billing     said tech    said other  said invalid
billing                  5             0             0             1
tech                     5             0             1             0
other                    2             0             4             0
greedy answers overall: {'billing': 12, 'invalid': 1, 'other': 5}
```

The model never said "tech": 0 of 6 tech messages were routed correctly, and 5 of them were sent to billing. Overall it answered "billing" 12 times out of 18. That is a systematic bias, not noise, and it explains the voting result. The votes for the tech messages were mostly "other" and "billing" (look at the `votes=` lists above), so sampling five times did not recover "tech"; it just repeated the same wrong preference with some variation. The simulation of Program 1 predicted that five votes raise 0.805 to 0.959 under independent errors. The real model went from 9 of 18 to 10 of 18, and only 7 of the 18 vote sets were unanimous. Voting reduces random error, not a consistent mistake.

The cost side is real too. A greedy call took 1.00 s on average on this machine, so a router that uses this model adds about a second per ticket before any handler runs, and five votes multiply the calls by five. With the router wrong half the time, the routed design of Program 2 would have sent most tech tickets down the cheap single-call path. The saving of Program 2 vanishes if the router is no better than the pipeline it replaces; Lesson 01 measured the same thing with a different task.

---

## 6. Going Deeper: The Patterns, Their Names and Their Failure Modes

**The five workflows.** The essay *Building effective agents* describes each with the situation it fits (page read 2026-12-27):

- **Prompt chaining** splits a task into fixed subtasks, with programmatic gates between steps. It trades latency for accuracy by making each call easier. Fit: the task splits cleanly. Failure: an early error is inherited, and a long chain multiplies unreliability, as the table of Program 2 shows.
- **Routing** classifies the input and sends it to a specialised path, which can also send easy queries to cheaper models and hard ones to stronger ones. Fit: distinct categories and a classifier that is accurate. Failure: a wrong route sends the input to a handler that cannot succeed, as Section 5 measured.
- **Parallelization** has two forms: sectioning (independent subtasks at once) and voting (the same task several times for confidence). Fit: speed, or the need for several perspectives. Failure: voting over correlated errors, and a bill that scales with the number of branches.
- **Orchestrator-workers** has a central model that breaks a task into subtasks it could not predict and delegates them. Fit: the subtasks cannot be listed in advance, such as editing a number of files whose identity depends on the request. Failure: a poor split, duplicated work, and a synthesis step that has to reconcile outputs.
- **Evaluator-optimizer** has one call generate and another evaluate, in a loop. Fit: there are clear evaluation criteria and iteration measurably helps. Failure: Lesson 12's: an evaluator without a real oracle flips right answers to wrong ones.

**Agents.** An agent is the model choosing the next action from the observations so far, in a loop with tools. The ReAct paper (Yao et al., 2022) showed the interleaving of reasoning traces and actions on question answering and decision-making benchmarks, reporting absolute success-rate gains of 34 and 10 points over imitation and reinforcement-learning baselines on ALFWorld and WebShop with one or two in-context examples. The same flexibility is the cost: the number of turns is not known in advance, the context grows each turn, and the loop needs the stopping rules and guards of Lessons 07, 13 and 15.

**Two patterns that wrap the others.** *Reflection* (Lesson 12) is evaluator-optimizer with an external check; Shinn et al. (2023) write verbal lessons from failed trials into an episodic memory for the next trial, and the useful condition there is an oracle such as unit tests. *Human approval* (Lesson 13) is a gate in the loop for calls that cannot be undone. Neither is a workflow of its own; they attach to any box of the choice chart.

**Multi-agent systems.** Several model-driven roles that talk to each other are an extension of orchestrator-workers or of an agent loop, and they add failure modes of their own. The MAST study (Cemri et al., 2025) analysed more than 1,600 annotated traces from 7 multi-agent frameworks and derived a taxonomy of 14 failure modes in three categories: system design issues, inter-agent misalignment, and task verification. It reports that failures of system design were the largest category in its annotated set (41.8% of failures in the first 30 traces per system, with inter-agent misalignment 36.9% and task verification 21.3%). Take two points from it for the choice chart: more agents means more messages that can be ignored or misread, and "no or incomplete verification" is a named failure mode, which is Lesson 12's point seen from the other side.

**Counting is the method.** Whatever the pattern, the count of calls, the tokens in and out, and the critical path are computable before shipping. Latency follows the critical path (the longest sequence of dependent calls). Tokens follow the sum over branches, plus a re-read of the growing context for each turn of a loop. Reliability follows the product of step reliabilities, adjusted by what the checks catch. If you can state those three numbers for a design on your own traffic, you can compare it with a simpler design on evidence.

---

## 7. Hands-On Lab: Price a Design

**Goal.** Change a pattern, predict its cost, and check.

**Setup.** Program 1 needs `pip install tiktoken`; Program 2 and `confusion.py` are standard-library Python (Run button).

### Step 1: give the chain a ticket it cannot parse

In Program 1 replace the ticket with `"Hi, my login fails with an error since this morning. Thanks, Bo"` (no order number). **Predict** how many calls the prompt chain makes, because its gate stops the chain when the extraction returns a question mark, and what that does to its cost. Then run it.

```text
pattern                calls  tokens in tokens out  seconds (virtual)
single call                1         15         30               1.40
prompt chain               1         15          4               0.88
routing                    2         30         31               2.22
parallel sections          4         60         33               2.22
```

The chain stops after 1 call instead of 3: the gate converts an input it cannot handle into a cheap, explicit stop. A single call would have drafted a reply to a ticket with no order in it. Whether stopping is better than drafting is a product decision, and the gate is what makes it a decision instead of an accident.

### Step 2: check the voting formula

For n = 3 voters with independent error p = 0.20 a majority is wrong when two or three voters are wrong, so the error is 3 × p² × (1 − p) + p³. Compute it by hand, then compare with the simulated `0.917` of Program 1.

```text
formula error 0.104 accuracy 0.896
5 voters: error 0.0579 accuracy 0.9421
```

The formula gives 0.896 for three voters, below the simulated 0.917. The simulation is not the binomial: with three labels the wrong votes can disagree with each other, so a wrong majority is less likely than the formula, which treats every wrong vote as the same wrong answer. That makes the formula a worst case for this setup.

### Step 3: shift the traffic

In Program 2 change the mix to `{"simple": 0.30, "medium": 0.40, "hard": 0.30}` and run it. **Predict** which design wins and whether the routed design still beats the agent.

```text
design                         calls/ticket  tokens in tokens out  cost per 1000 tickets
agent for everything                   4.75       5361        285                  6.216
chain for everything                   3.00       2100        240                  2.820
router + single/chain/agent            4.88       4689        280                  5.529
```

The routed design still beats the agent, but by 11% (5.529 against 6.216) instead of 28%, because 30% of the tickets now take the agent path anyway and every ticket pays for the router call. The chain is the cheapest on paper, and its row is the trap of this table: nothing in the constructed model checks that a fixed three-step chain can handle the hard tickets, so its low cost is not a result.

### Step 4: a better router

Use the keyword rule from Section 5 as the router in a reproduction of Program 2 and give it an assumed accuracy of 0.5 (half of the tickets are sent down the wrong path, where a wrong cheap path means a retry through the agent). Add the retry cost to the routed design and find the accuracy at which the routed design stops beating the agent. No solution is given for the last part.

### Change one thing and predict

In Program 2, change the agent's per-turn context growth from 250 to 0 tokens (`500 + 250 * k` becomes `500`), which is what a loop would cost if it never kept the history. **Predict** the new input tokens per ticket for the agent design.

<details>
<summary>Answer</summary>

Without growth each turn costs 500 input tokens, so a run of t turns costs 500 × t. The mean number of turns on this traffic is the agent's calls per ticket, 3.14, so the expected input is about 500 × 3.14 = 1,570 tokens, down from 2,675, and the agent becomes cheaper than the chain's 2,100. The history is where an agent's cost grows; Lesson 16 turns that into trimming, summarising and caching. The model needs the history to act, so the number is the price of working memory, not waste to be deleted.

On this machine the changed program reports:

```text
design                         calls/ticket  tokens in tokens out  cost per 1000 tickets
agent for everything                   3.14       1570        188                  2.135
chain for everything                   3.00       2100        240                  2.820
router + single/chain/agent            2.85       1444        173                  1.963
```
</details>

### Stretch

Implement evaluator-optimizer for the ticket with a real check (the reply must contain the order number and the word "refund" and be under 40 words) and a scripted generator that fixes one defect per revision. Report how many revisions each of five seeded bad drafts needs. No solution is given.

### What you should have noticed

The patterns differ in a number you can compute, and the cheap ones are cheap because they take decisions out of the model. A router is a classifier and has to be measured as one. Voting needs independent errors, and a model's mistakes on one kind of input are rarely independent. The cost of an agent is dominated by the context it carries, not by its number of turns.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The team wants an agent for a task that has the same four steps every time.</b></summary>

**Situation.** A proposal to build a tool-using agent for invoice processing, where every invoice needs extract, validate, look up the vendor, and file.

**Question.** What do you check before agreeing?

**Answer.** Write down the steps and ask the choice chart's second question: are they known in advance? Here they are, so a chain with a gate after each step is the first design to try. Count it (3 or 4 calls, a known cost) and measure its accuracy on a set of real invoices. Build the agent only if there are cases the chain fails because the path really depends on what a step finds, and then use the agent only for that branch, behind a router. An agent here would add cost variance and loop failures without adding a capability the task needs.
</details>

<details>
<summary><b>Checkpoint 2: A router sends a third of the tickets to the wrong handler.</b></summary>

**Situation.** After adding a model-based router, resolution quality on one class dropped.

**Question.** What do you run to find out why?

**Answer.** Treat the router as a classifier. Label 50 to 100 real tickets, run the router on them and print the confusion table (as `confusion.py` did): rows are the true class, columns the answer. A column that is empty means the model never answers that class; a row that is spread out means the class is confused with others. Check the base rate of the class too, since a router that always says the most common label looks fine on average. Compare with a rule or a small supervised classifier on the same labels before keeping a model call in the path, and measure the cost of a wrong route, not only its frequency.
</details>

<details>
<summary><b>Checkpoint 3: The bill grows faster than the traffic.</b></summary>

**Situation.** Requests rose 20% last month and model spend rose 60%.

**Question.** Which pattern-level causes do you check?

**Answer.** First the mix: are more requests taking the agent branch, or are more agent runs taking more turns? Log the number of turns per run and look at the tail. Then the context: input tokens per turn grow with each observation, so a longer run costs more than proportionally (Program 2's first table and Lesson 16). Then retries: an evaluator-optimizer or a repair loop with no cap multiplies calls on the hardest inputs. A histogram of calls per request by pattern shows which of these moved. Fix the pattern that grew, with a cap or a cheaper structure for the common case, and re-count.
</details>

---

## Key takeaways

- **What decides how much a pattern costs?** Who chooses the next step: in a workflow, code does and the cost is known in advance, in an agent the model does and cost is a distribution.
- **Which pattern first?** The single call, then a fixed chain with gates, climbing only when a measured failure demands it; the same ticket cost 1 call and 1.40 virtual seconds as a single call and 3 calls and 3.16 s as a chain.
- **Why is parallel faster but not cheaper?** Latency is the slowest branch, but tokens are the sum: parallel sections made 4 calls and took 2.22 s, the same as the 2-call router, at 108 input tokens against 27 for the single call.
- **When does voting work?** Only when errors are independent: a simulation lifted 0.805 to 0.959 with five votes, while a real 0.5B router went from 9 to 10 of 18 because it never said "tech".
- **How does error compound in a pipeline?** As r to the power n: at r = 0.95, ten steps succeed 59.9% of the time and twenty 35.8%.
- **What do the five workflows and the agent each fit?** Chaining fits fixed steps, routing fits distinct classes, parallelization fits independent or repeated work, orchestrator-workers fits unpredictable subtasks, evaluator-optimizer fits a trusted check, and an agent fits a path that depends on what each step finds.
- **What is a router?** A classifier: measure it with a confusion table on labelled cases, since a model that answers "billing" 12 times out of 18 looks plausible until you read the columns.
- **What dominates an agent's bill?** The growing context: removing the 250-token growth per turn from the constructed loop cut its input from 2,675 to about 1,570 tokens per ticket.

## Glossary: terms in one line

- **workflow**: a design in which code fixes the order of the model calls.
- **agent**: a design in which the model chooses the next action from the observations so far, in a loop.
- **prompt chain**: a fixed sequence of calls, each using the previous output, usually with a check between steps.
- **router**: a step that classifies the input and picks the path or handler for it.
- **sectioning**: running independent sub-tasks of one job at the same time.
- **voting**: running the same task several times and taking the majority answer.
- **orchestrator-workers**: a central model splits the task at run time and delegates the parts to worker calls.
- **evaluator-optimizer**: one call generates, another checks against a criterion, and the loop revises.
- **critical path**: the longest chain of dependent calls, which sets the latency of a design.
- **correlated errors**: mistakes that share a cause, so that repeating the call repeats the mistake.

---

## Further Reading & Sources

All were opened for this lesson (read on 2026-12-27).

- [Building effective agents (Anthropic)](https://www.anthropic.com/engineering/building-effective-agents) - the five workflow patterns, agents versus workflows, and the advice to start simple.
- [ReAct: Synergizing Reasoning and Acting in Language Models (Yao et al., 2022)](https://arxiv.org/abs/2210.03629) - interleaved reasoning and actions; the ALFWorld and WebShop gains of 34 and 10 points absolute.
- [Reflexion: Language Agents with Verbal Reinforcement Learning (Shinn et al., 2023)](https://arxiv.org/abs/2303.11366) - verbal reflection stored in an episodic memory.
- [Why Do Multi-Agent LLM Systems Fail? (Cemri et al., 2025)](https://arxiv.org/abs/2503.13657) - MAST: 14 failure modes in 3 categories from more than 1,600 annotated traces over 7 frameworks.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the model used in Section 5.
- Related lessons: [Agents vs. Chatbots vs. Workflows](../01-agents-vs-chatbots-vs-workflows/README.md), [Planning: Plan-and-Execute](../09-planning-plan-and-execute/README.md) and [Cost and Latency Control in Agents](../16-cost-and-latency-control-in-agents/README.md).

---

## Next

Continue to **[Agent Failure Modes and Debugging](../15-agent-failure-modes-and-debugging/README.md)** to see how each of these patterns fails and how to detect it in a trace.
