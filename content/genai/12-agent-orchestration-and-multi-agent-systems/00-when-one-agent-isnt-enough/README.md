# When One Agent Isn't Enough

> **Prerequisites:** [Building a ReAct Agent From Scratch](../../10-ai-agents/03-building-a-react-agent-from-scratch/README.md), [Agent Failure Modes and Debugging](../../10-ai-agents/15-agent-failure-modes-and-debugging/README.md), and [Cost and Latency Control in Agents](../../10-ai-agents/16-cost-and-latency-control-in-agents/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 90m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Splitting an Agent:**
> **Split because you measured a reason, not because a diagram with five boxes looks like a system.** A second agent is a second context window, a second prompt to keep correct, and a handoff that can lose information. It pays when a single loop is dragging a large context it does not need, or holds more tools than it can choose between, or must not hold two sets of permissions at once, or has independent work that can run side by side. The rest of the time it adds calls, delay and failure points. This lesson measures both sides, with numbers you can re-run.

---

After this lesson you can say what a "multi-agent system" is in terms you can count (separate model contexts that pass messages), list the four reasons that justify splitting an agent and the evidence that would show each one, and compute three costs of a split before you build it: the extra model calls and the tokens sent, the chance that a chain of agents works end to end, and the number of calls on the critical path. You will see that the token bill goes **down** in some layouts and **up** in others, and which question decides it. You will also measure a real small model choosing a tool from 4, 12 and 40 definitions. The programs run on **Python 3.12.14, tiktoken 0.14.0 (cl100k_base), transformers 5.27.1 and torch 2.16.0 (CPU) with Qwen2.5-1.5B-Instruct, on 2026-12-29**. No key, no hosted model and no telemetry are used. Where a model is involved, each output says whether it is a scripted stand-in or a real local model.

## 1. The question this lesson answers

You have an agent that works some of the time. Somebody on the team says it should be "a team of agents": a planner, a researcher, a writer, a reviewer. The question is: **what exactly would you gain, what would it cost, and how would you know before building it?**

Start with what the words mean, because the field uses them loosely. In this track an **agent** is a loop in which a model reads a context, chooses an action (usually a tool call), receives the observation and repeats (the loop of the [ReAct lesson](../../10-ai-agents/03-building-a-react-agent-from-scratch/README.md)). A **multi-agent system** is two or more such loops, each with its **own context window**, which pass messages to each other. Everything else (roles, personas, a "manager", a "crew") is a name on top of that. What differs between a single agent and several is therefore not intelligence. It is three things you can count: how many separate contexts there are and what each one contains, how many model calls happen and in what order, and how many hand-offs between contexts can lose information.

There are two honest reasons to split, and one popular dishonest one. The honest reasons are about **context** and **control**. Context: one loop that carries everything it has ever read (every tool result, every file) pays for all of it on every later call, and a model reads a long context less well than a short one (Liu et al., "Lost in the Middle", accuracy often highest when the relevant text is at the beginning or end of the input and degrading when it is in the middle). Control: you may want a part of the work to run with different instructions, different tools, or different permissions than another part. The dishonest reason is the metaphor: "a real team has specialists, so ours should". A language model does not get faster or wiser by being called "the reviewer". If a reviewer prompt helps, the same prompt as a final step of one loop often helps as much, and costs one fewer hand-off.

Two voices from the field give the shape of the argument, and both were opened for this lesson on 2026-12-29. Anthropic's essay on building agents (published 19 December 2024) says to "find the simplest solution possible, and only increasing complexity when needed", and lists orchestrator-workers as the pattern "well-suited for complex tasks where you can't predict the subtasks needed". Six months later the same company's engineering write-up of its research system (13 June 2025) says that, in its internal data, "agents typically use about 4x more tokens than chat interactions" and "multi-agent systems use about 15x more tokens than chats", and that domains where agents "share the same context" or have many dependencies are a poor fit. Cognition's essay "Don't Build Multi-Agents" (12 June 2025) argues the opposite emphasis with two principles: "Share context, and share full agent traces, not just individual messages" and "Actions carry implicit decisions, and conflicting decisions carry bad results". These are not contradictory. The first two describe a case where the work splits into independent pieces. The third describes a case where it does not. **Which case you are in is the question.** The programs below let you test your own numbers.

Everything in the examples is **constructed by me for this lesson**: made-up records, made-up probabilities where a probability is needed (each time it says so), made-up tool names. No incident, company or measurement from a real system appears in it.

---

## 2. Visual Mental Models

### The order of questions before a second agent

```mermaid
flowchart TD
    A["The single agent fails or costs too much"] --> B["Fix the interface first: fewer, clearer tools, shorter results, a fixed workflow"]
    B --> C{"Still failing?"}
    C -- no --> D["Keep one agent"]
    C -- yes --> E["Name the cause: context, tools, permissions, or parallel work"]
    E --> F["Split along that cause, then measure again"]
```

The point of the first box after the failure is that most apparent "reasoning failures" of a single agent turn out to be a messy interface: forty tools with overlapping descriptions, tool results that dump whole files into the context, a loop with no stop rule. The SWE-agent paper (Yang et al., 2024) makes the general case that the interface between a model and the computer matters a great deal ("agent-computer interface"), and the lesson on tool design in the previous track is the place to fix it. Only when a named cause remains is there a reason to cut the loop in two.

### What a model call is sent, and why a split changes the bill

```mermaid
flowchart TD
    A["System prompt and tool definitions: sent on every call"] --> D["One model call"]
    B["Messages so far: every earlier tool result"] --> D
    C["The new user or tool message"] --> D
```

Every call re-sends the first two boxes. In a single loop the second box grows with each tool result, so the bill is a sum over calls of a growing number, which is why a long run costs far more than its output suggests. In a lead-and-workers layout each worker starts with a short second box, but there are more calls and the first box is sent again for each of them. Program 1 counts both effects.

### A chain of agents is a chain of chances

```mermaid
flowchart TD
    A["Agent 1 works: p"] --> B["Handoff keeps the information: c"]
    B --> C["Agent 2 works: p"]
    C --> D["Handoff keeps the information: c"]
    D --> E["Agent 3 works: p"]
```

For three agents the chance that the whole chain works is p x c x p x c x p. Nothing in it is specific to language models. It is the arithmetic of any pipeline in which each stage must work, and Program 2 uses it to ask how good each specialist must be for the split to be worth it.

---

## 3. Worked Example: Four Records, by Hand

This example is constructed, and Program 1 prints the same kind of numbers from a real run. A job: check four customer records. Each check is one tool call and the tool returns about 400 tokens of text (with its message wrapper 420), and the model's own tool call costs about 54. The system prompt, the task and nine tool definitions together cost 766 tokens (Program 1 counts them).

**One agent.** The loop makes four model calls that ask for a tool and one final call that writes the answer. Call 1 sends 766 tokens. Call 2 sends the same plus the first call and result, 474 more: about 1,240. Call 3: about 1,710. Call 4: about 2,190. The final call: about 2,660. The sum is about 8,570 tokens sent (Program 1 measures 8,574 for exactly this setup). The cost is quadratic in the number of records, because every later call re-reads every earlier result.

**A lead and four workers, each told only its own record.** The lead sends a short task (about 40 tokens). Each worker makes two calls: one that asks for the tool (766 tokens) and one that reads the result (766 + 474 = 1,240), so about 2,000 per worker and 8,000 for four. Add the lead reading four short findings. The total is about the same as the single agent: Program 1 measures 8,212, a ratio of 0.96. With four records the two layouts cost the same. The calls differ: 5 for the single agent, 10 for the team.

**What changes the answer.** With 16 records instead of 4 the single agent's quadratic growth takes over (77,502 tokens against 32,596). But if every worker must also be given a 3,000-token document that the single agent read once, each of the four workers re-reads it on both of its calls, and the team now sends 32,204 tokens against 23,569, a ratio of 1.37. **The question that decides the bill is "what must each worker be told", and the question that decides whether the split is correct is "can it do its part with only that".** Tokens are the cheap half of the cost. The expensive half is a worker that lacks something it needed and produces a confident wrong answer, and no token count shows that.

The chain has a second arithmetic. Suppose (made-up numbers) each of five specialists does its part correctly 92 times in 100 and each handoff passes the needed information 95 times in 100. The chance that all five stages and all four handoffs work is 0.92^5 x 0.95^4 = 0.537, about half. One agent that does the whole job correctly 80 times in 100 is better than that chain. The split would have to raise each stage's success well above what the single agent achieves to break even, and Program 2 prints how much.

---

## 4. Runnable Python Example: Three Programs on the Cost of a Split

Setup: Programs 1 and 2 need only `tiktoken` (Python 3.12). Program 3 needs `torch` and `transformers` and downloads Qwen2.5-1.5B-Instruct (about 3 GB) on first use. Program 4, in the next section, reuses Program 3's tool list.

### Program 1: tokens, calls and critical path for one agent against a lead and workers

The program builds the same job two ways and counts what each model call is sent with a real tokenizer. The model is a **scripted stand-in**: it returns fixed short messages, because the point is the size of what is sent, not what is answered. The token count is of the JSON-serialised messages and tool definitions, which is a close estimate of what a provider receives, not its bill (providers add template tokens, and may cache a repeated prefix at a different price, which this program does not model).

```python
# Program 1: what does the same job cost, in tokens sent to the model, with one agent or with a lead and workers?
# The model is a scripted stand-in (it returns fixed short messages). The token counts are real (tiktoken cl100k_base).
# Counts are tokens of the JSON-serialised request (messages + tool schemas). They are NOT a provider's bill.
import json, random
import tiktoken
enc = tiktoken.get_encoding("cl100k_base")
tok = lambda x: len(enc.encode(x if isinstance(x, str) else json.dumps(x)))

random.seed(7)
WORDS = ("order invoice refund shipment account balance customer ledger carrier warehouse delay credit "
         "policy ticket reply status record batch audit region quarter limit rate review").split()
def text(n_tokens):                           # made-up text of about n_tokens tokens
    out = []
    while tok(" ".join(out)) < n_tokens: out.append(random.choice(WORDS))
    return " ".join(out)

def tool_schemas(n):                          # n made-up tool definitions in the OpenAI function-calling shape
    return [{"type": "function", "function": {"name": f"tool_{i}",
             "description": f"Look up record kind {i} for a customer and return the fields listed in the schema.",
             "parameters": {"type": "object", "properties": {"customer_id": {"type": "string"}, "kind": {"type": "integer"}},
                            "required": ["customer_id"]}}} for i in range(n)]

SYSTEM = "You are a careful analyst. Use the tools. Answer in one sentence per item."
CALL = {"role": "assistant", "content": None, "tool_calls": [{"id": "c1", "type": "function", "function": {"name": "tool_0", "arguments": "{\"customer_id\": \"C-1\"}"}}]}
FINDING = "Finding: the record is consistent with the policy and needs no action."   # scripted output of a worker

def single_agent(items, doc, tools_n, steps, shared_text):
    """One loop. Every tool result stays in the context for the rest of the run."""
    msgs = [{"role": "system", "content": SYSTEM + shared_text}, {"role": "user", "content": f"Check {items} records."}]
    tools = tool_schemas(tools_n); sent = out = calls = 0
    for i in range(items * steps):
        sent += tok(msgs) + tok(tools); out += tok(CALL); calls += 1
        msgs += [CALL, {"role": "tool", "tool_call_id": "c1", "content": text(doc)}]
    sent += tok(msgs) + tok(tools); out += tok(FINDING) * items; calls += 1
    return calls, sent, out, calls

def lead_and_workers(items, doc, tools_n, steps, shared_text, give_shared, parallel):
    """A lead plus one worker per item. A worker sees its brief and its tools, and the shared text only if give_shared."""
    lead = [{"role": "system", "content": "You are the lead. Split the job, then combine the findings."}, {"role": "user", "content": f"Check {items} records."}]
    sent = tok(lead); out = tok("plan: " + ", ".join(f"item {i}" for i in range(items))); calls = 1
    tools = tool_schemas(tools_n)
    for i in range(items):
        w = [{"role": "system", "content": SYSTEM + (shared_text if give_shared else "")}, {"role": "user", "content": f"Check record {i}."}]
        for s in range(steps):
            sent += tok(w) + tok(tools); out += tok(CALL); calls += 1
            w += [CALL, {"role": "tool", "tool_call_id": "c1", "content": text(doc)}]
        sent += tok(w) + tok(tools); out += tok(FINDING); calls += 1
    lead += [{"role": "user", "content": FINDING}] * items
    sent += tok(lead); out += tok(FINDING) * items; calls += 1
    depth = 1 + ((steps + 1) if parallel else (steps + 1) * items) + 1
    return calls, sent, out, depth

print("tokenizer: tiktoken cl100k_base; scripted stand-in model; counts are tokens sent, not dollars")
print(f"{'items':>5} {'doc':>5} {'tools':>5} {'steps':>5} {'shared':>6} | {'layout':<28} {'calls':>5} {'sent':>8} {'out':>5} {'path':>4} {'vs one':>7}")
CASES = [  # items, doc tokens, tools, steps per item, shared tokens that every worker would need
    (4, 400, 9, 1, 0), (16, 400, 9, 1, 0), (4, 1500, 9, 1, 0),
    (4, 400, 9, 1, 3000), (4, 400, 9, 3, 3000), (4, 400, 9, 3, 12000)]
for items, doc, tools_n, steps, shared in CASES:
    st = text(shared) if shared else ""
    one = single_agent(items, doc, tools_n, steps, st)
    rows = [("one agent", one),
            ("lead + workers, brief only", lead_and_workers(items, doc, tools_n, steps, st, False, True)),
            ("lead + workers, full context", lead_and_workers(items, doc, tools_n, steps, st, True, True)),
            ("same, run one after another", lead_and_workers(items, doc, tools_n, steps, st, True, False))]
    for name, (calls, sent, out, depth) in rows:
        print(f"{items:>5} {doc:>5} {tools_n:>5} {steps:>5} {shared:>6} | {name:<28} {calls:>5} {sent:>8,} {out:>5,} {depth:>4} {sent / one[1]:>6.2f}x")
    print("-" * 100)
```

```text
tokenizer: tiktoken cl100k_base; scripted stand-in model; counts are tokens sent, not dollars
items   doc tools steps shared | layout                       calls     sent   out path  vs one
    4   400     9     1      0 | one agent                        5    8,574   272    5   1.00x
    4   400     9     1      0 | lead + workers, brief only      10    8,212   345    4   0.96x
    4   400     9     1      0 | lead + workers, full context    10    8,212   345    4   0.96x
    4   400     9     1      0 | same, run one after another     10    8,212   345   10   0.96x
----------------------------------------------------------------------------------------------------
   16   400     9     1      0 | one agent                       17   77,502 1,088   17   1.00x
   16   400     9     1      0 | lead + workers, brief only      34   32,596 1,377    4   0.42x
   16   400     9     1      0 | lead + workers, full context    34   32,596 1,377    4   0.42x
   16   400     9     1      0 | same, run one after another     34   32,596 1,377   34   0.42x
----------------------------------------------------------------------------------------------------
    4  1500     9     1      0 | one agent                        5   19,574   272    5   1.00x
    4  1500     9     1      0 | lead + workers, brief only      10   12,612   345    4   0.64x
    4  1500     9     1      0 | lead + workers, full context    10   12,612   345    4   0.64x
    4  1500     9     1      0 | same, run one after another     10   12,612   345   10   0.64x
----------------------------------------------------------------------------------------------------
    4   400     9     1   3000 | one agent                        5   23,569   272    5   1.00x
    4   400     9     1   3000 | lead + workers, brief only      10    8,212   345    4   0.35x
    4   400     9     1   3000 | lead + workers, full context    10   32,204   345    4   1.37x
    4   400     9     1   3000 | same, run one after another     10   32,204   345   10   1.37x
----------------------------------------------------------------------------------------------------
    4   400     9     3   3000 | one agent                       13   85,942   704   13   1.00x
    4   400     9     3   3000 | lead + workers, brief only      18   23,828   777    6   0.28x
    4   400     9     3   3000 | lead + workers, full context    18   71,828   777    6   0.84x
    4   400     9     3   3000 | same, run one after another     18   71,828   777   18   0.84x
----------------------------------------------------------------------------------------------------
    4   400     9     3  12000 | one agent                       13  202,929   704   13   1.00x
    4   400     9     3  12000 | lead + workers, brief only      18   23,828   777    6   0.12x
    4   400     9     3  12000 | lead + workers, full context    18  215,812   777    6   1.06x
    4   400     9     3  12000 | same, run one after another     18  215,812   777   18   1.06x
----------------------------------------------------------------------------------------------------
```

Read the table in groups of four rows. The columns are: the layout, the number of model calls, the tokens sent, the tokens the models wrote, the calls on the **critical path** (the longest chain of calls that must happen one after another, which is what sets the waiting time), and the tokens sent relative to the single agent.

Rows 1 to 4 (4 records, 400 tokens each, no shared text): the team sends 8,212 tokens against 8,574, so 0.96x, with twice the calls (10 against 5). With 16 records the single agent sends 77,502 tokens and the team 32,596, so 0.42x. The same job gets cheaper in tokens as it gets longer, because the single agent's context grows with every result and the workers' do not. The critical path says the other side: if the workers run in parallel it is 4 calls, and if they run one after another (the last row of each group) it is 10 for four records and 34 for sixteen, twice the single agent's 17 because each worker needs two calls. Parallel workers cut the waiting time. A serial team makes it worse.

Rows 5 to 8 raise each record to 1,500 tokens: 0.64x. Larger tool results favour the split, which is the "context pollution" reason in numbers.

The last twelve rows add a shared text that every worker would need (3,000 and then 12,000 tokens). The "brief only" row is the case in which the workers can do their part **without** that text and it costs 0.35x and 0.12x of the single agent. The "full context" row is the case in which each worker must be given it: 1.37x at 3,000 tokens with one step per worker, 0.84x with three steps, and 1.06x at 12,000 with three steps. In the full-context rows the team loses its advantage because the shared text is paid for once per worker call instead of once per run. If you use a provider that caches a repeated prefix, the part of this cost that comes from re-sent text may fall; I did not measure that.

So a team **can** be cheaper than one agent, in the regime of many independent items with large tool results, and **can** cost more, in the regime where the pieces all need the same large context. Anthropic's 15x figure for multi-agent against chat is a different regime again: many parallel sub-agents each running its own multi-step searches. The lesson is not a multiplier. It is to count your own layout.

### Program 2: the arithmetic of a chain, and a simulation to check it

The program computes the success probability of a chain in closed form and checks it by drawing random numbers 200,000 times. The probabilities are **made-up round numbers** chosen to show the arithmetic. They are not measurements of any model.

```python
# Program 2: a chain of N stages succeeds only if every stage works AND every handoff keeps the information.
# The probabilities below are made-up round numbers to show the arithmetic. They are not measurements of any model.
import random
random.seed(11)

def chain_success(p, c, n):                       # closed form: p^n * c^(n-1)
    return p ** n * c ** (n - 1)

def simulate(p, c, n, runs=200_000):              # the same thing by drawing random numbers
    ok = 0
    for _ in range(runs):
        good = all(random.random() < p for _ in range(n)) and all(random.random() < c for _ in range(n - 1))
        ok += good
    return ok / runs

print("stage p = 0.92, handoff c = 0.95")
print(f"{'stages':>6} {'closed form':>12} {'simulated':>10}")
for n in (1, 2, 3, 5, 8):
    print(f"{n:>6} {chain_success(0.92, 0.95, n):>12.4f} {simulate(0.92, 0.95, n):>10.4f}")

print("\nHow good must each of N specialists be to match one agent that succeeds 0.80 of the time?")
print(f"{'stages':>6} {'c = 1.00':>9} {'c = 0.98':>9} {'c = 0.95':>9} {'c = 0.90':>9}")
single = 0.80
for n in (2, 3, 5, 8):
    cells = []
    for c in (1.00, 0.98, 0.95, 0.90):
        need = (single / c ** (n - 1)) ** (1 / n)           # solve p^n c^(n-1) = single
        cells.append(f"{need:>9.4f}" if need <= 1 else f"{'impossible':>9}")
    print(f"{n:>6} " + " ".join(cells))

print("\nWhat a retry or a verifier buys: stage succeeds on first try with p, a check catches a failure with prob v, one retry allowed")
for v in (0.0, 0.5, 0.9):
    p = 0.92
    stage = p + (1 - p) * v * p                           # first try, or caught and the retry works
    print(f"  v = {v:.1f}: stage success {stage:.4f}; five stages, c = 0.95 -> {stage ** 5 * 0.95 ** 4:.4f}")
```

```text
stage p = 0.92, handoff c = 0.95
stages  closed form  simulated
     1       0.9200     0.9195
     2       0.8041     0.8038
     3       0.7028     0.7034
     5       0.5368     0.5376
     8       0.3584     0.3576

How good must each of N specialists be to match one agent that succeeds 0.80 of the time?
stages  c = 1.00  c = 0.98  c = 0.95  c = 0.90
     2    0.8944    0.9035    0.9177    0.9428
     3    0.9283    0.9409    0.9606    0.9959
     5    0.9564    0.9719    0.9964 impossible
     8    0.9725    0.9898 impossible impossible

What a retry or a verifier buys: stage succeeds on first try with p, a check catches a failure with prob v, one retry allowed
  v = 0.0: stage success 0.9200; five stages, c = 0.95 -> 0.5368
  v = 0.5: stage success 0.9568; five stages, c = 0.95 -> 0.6531
  v = 0.9: stage success 0.9862; five stages, c = 0.95 -> 0.7600
```

The first table: the closed form and the simulation agree to about 0.001, which is the sampling noise of 200,000 draws. With a stage success of 0.92 and a handoff success of 0.95, one stage is 0.92, three stages 0.703, five stages 0.537 and eight 0.358. The second table asks the useful question: **if one agent succeeds 80% of the time, how good must each specialist be for a chain of N to match it?** With perfect handoffs (c = 1.00), two stages need 0.894 each, five need 0.956 and eight need 0.973. With handoffs that keep the information 95% of the time, five stages need 0.9964 and eight are impossible: even perfect specialists cannot reach 0.80 because 0.95^7 is already 0.698. The cells marked impossible are the most important output of the program: a decomposition into many stages has to buy a very large gain per stage, and handoff quality is as important as stage quality.

The third table is the escape hatch, and it is also an assumption. A check that catches a failed stage with probability v and allows one retry lifts a stage from 0.92 to 0.9568 (v = 0.5) or 0.9862 (v = 0.9), and the five-stage chain from 0.537 to 0.653 and 0.760. That is exactly why verification is a design element, but the model in the table assumes the check is **independent** of the error it is checking. The MAST study discussed in section 6 found that many verifiers in real systems do shallow checks (code that compiles, a TODO scan), so a v of 0.9 has to be earned by a check that runs the work, not assumed.

<!-- play: genai-ma-chain -->

### Program 3: does a small real model choose worse with more tools in the prompt?

One of the four reasons to split is that a single agent holding many tools chooses worse. The claim is checkable, and it is checkable on a model you can run. The program defines 40 made-up support tools (several overlapping on purpose: an invoice and a billing statement, a refund and a credit memo, a return label and a return status), 12 requests with a known right tool, and for each request offers the model 4, 12 or 40 tools (the right one is always among them, in a shuffled position). The model is **a real local model, Qwen2.5-1.5B-Instruct, on the CPU of this machine, greedy decoding, one run per cell**. A 1.5-billion-parameter model fails in ways a frontier model does not and the reverse, so this is a measurement of this model on this small test, not a law about agents. It needs `torch` and `transformers`, so it is a plain block, not one for the Run button.

```python
# Program 3: does a SMALL real model pick the right tool less often when it is shown more tools?
# Model: Qwen2.5-1.5B-Instruct on this machine's CPU, greedy decoding (no sampling), one run per cell, transformers' chat template with tools.
# A small model is not a frontier model: read the table as "what this model did", not as a law.
import json, random, re, sys, time
import torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM
MODEL = sys.argv[1] if len(sys.argv) > 1 else "Qwen/Qwen2.5-1.5B-Instruct"
print("transformers", transformers.__version__, "torch", torch.__version__, "model", MODEL)
tk = AutoTokenizer.from_pretrained(MODEL); model = AutoModelForCausalLM.from_pretrained(MODEL, dtype=torch.float32).eval()

def T(name, desc, args):   # one tool definition in the OpenAI function-calling shape
    return {"type": "function", "function": {"name": name, "description": desc,
            "parameters": {"type": "object", "properties": {a: {"type": "string"} for a in args}, "required": args}}}
TOOLS = [  # 40 made-up tools; several pairs overlap on purpose (invoice vs billing statement, refund vs credit memo, ...)
 T("get_invoice", "Fetch one invoice by its id.", ["invoice_id"]),
 T("get_billing_statement", "Fetch the monthly billing statement of an account.", ["account_id", "month"]),
 T("issue_refund", "Refund a payment back to the customer's card.", ["payment_id"]),
 T("issue_credit_memo", "Create a credit memo that reduces what the customer owes.", ["invoice_id"]),
 T("list_payments", "List the payments made by an account.", ["account_id"]),
 T("get_payment_status", "Return the status of one payment.", ["payment_id"]),
 T("track_shipment", "Return the current location of a shipment.", ["tracking_number"]),
 T("get_delivery_estimate", "Estimate the delivery date of an order.", ["order_id"]),
 T("cancel_order", "Cancel an order that has not shipped.", ["order_id"]),
 T("get_order", "Fetch one order with its line items.", ["order_id"]),
 T("list_orders", "List recent orders of an account.", ["account_id"]),
 T("update_shipping_address", "Change the shipping address of an order.", ["order_id", "address"]),
 T("get_account", "Fetch the profile of an account.", ["account_id"]),
 T("update_email", "Change the email address of an account.", ["account_id", "email"]),
 T("reset_password", "Send a password reset link to the account owner.", ["account_id"]),
 T("close_account", "Close an account permanently.", ["account_id"]),
 T("list_login_events", "List recent sign-in events of an account.", ["account_id"]),
 T("lock_account", "Temporarily lock an account.", ["account_id"]),
 T("search_kb", "Search the help-centre articles.", ["query"]),
 T("get_kb_article", "Fetch one help-centre article by id.", ["article_id"]),
 T("create_ticket", "Open a support ticket.", ["subject", "body"]),
 T("get_ticket", "Fetch one support ticket.", ["ticket_id"]),
 T("close_ticket", "Close a support ticket.", ["ticket_id"]),
 T("add_ticket_note", "Add an internal note to a ticket.", ["ticket_id", "note"]),
 T("escalate_ticket", "Escalate a ticket to a human agent.", ["ticket_id"]),
 T("get_product", "Fetch one product from the catalogue.", ["sku"]),
 T("check_stock", "Return how many units of a product are in stock.", ["sku"]),
 T("list_price_history", "List the past prices of a product.", ["sku"]),
 T("get_warranty", "Return the warranty terms of a product.", ["sku"]),
 T("start_return", "Start a return for an order line.", ["order_id", "sku"]),
 T("get_return_label", "Create a prepaid return label.", ["return_id"]),
 T("get_return_status", "Return the status of a return.", ["return_id"]),
 T("get_loyalty_points", "Return the loyalty points balance of an account.", ["account_id"]),
 T("redeem_points", "Spend loyalty points on a reward.", ["account_id", "points"]),
 T("get_coupon", "Look up a coupon code.", ["code"]),
 T("apply_coupon", "Apply a coupon code to an order.", ["order_id", "code"]),
 T("get_tax_rate", "Return the sales tax rate for a postal code.", ["postal_code"]),
 T("convert_currency", "Convert an amount between two currencies.", ["amount", "from", "to"]),
 T("get_store_hours", "Return the opening hours of a store.", ["store_id"]),
 T("find_store", "Find the nearest store to a postal code.", ["postal_code"]),
]
REQUESTS = [  # (user text, the tool that is right)
 ("Show me invoice INV-2041.", "get_invoice"), ("Where is the parcel with tracking number TRK-889?", "track_shipment"),
 ("Please cancel order ORD-77, I changed my mind.", "cancel_order"), ("Send a password reset to account ACC-5.", "reset_password"),
 ("How many units of SKU-310 do we have?", "check_stock"), ("Give the customer back the money for payment PAY-12.", "issue_refund"),
 ("What is the sales tax at postal code 90210?", "get_tax_rate"), ("Escalate ticket TCK-9 to a human.", "escalate_ticket"),
 ("How many loyalty points does account ACC-8 have?", "get_loyalty_points"), ("Where is the closest store to postal code 10001?", "find_store"),
 ("What is the warranty on SKU-55?", "get_warranty"), ("What happened to return RET-3? Is it done?", "get_return_status"),
]
def pick(sizes_seed, n):
    rnd = random.Random(sizes_seed); return rnd.sample(range(len(TOOLS)), n)
def run(user, right, n):
    names = [t["function"]["name"] for t in TOOLS]; idx = pick(len(user) * 31, n)
    if names.index(right) not in idx: idx[0] = names.index(right)          # the right tool is always on offer
    random.Random(len(user)).shuffle(idx)
    tools = [TOOLS[i] for i in idx]
    msgs = [{"role": "system", "content": "You are a support agent. Call exactly one tool."}, {"role": "user", "content": user}]
    ids = tk.apply_chat_template(msgs, tools=tools, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    t0 = time.time()
    with torch.no_grad(): out = model.generate(**ids, max_new_tokens=40, do_sample=False)
    text = tk.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=False)
    m = re.search(r'"name"\s*:\s*"([^"]+)"', text)
    return (m.group(1) if m else None), ids["input_ids"].shape[1], time.time() - t0, text
print(f"{'tools shown':>11} {'right':>6} {'wrong name':>10} {'no call':>8} {'prompt tokens (mean)':>21} {'seconds/call':>13}")
detail = {}
for n in (4, 12, 40):
    right = wrong = none = 0; toks = []; secs = []
    for user, want in REQUESTS:
        got, ntok, sec, text = run(user, want, n); toks.append(ntok); secs.append(sec)
        if got == want: right += 1
        elif got is None: none += 1
        else: wrong += 1; detail.setdefault(n, []).append((user, want, got))
    print(f"{n:>11} {right:>3}/12 {wrong:>10} {none:>8} {sum(toks) / len(toks):>21,.0f} {sum(secs) / len(secs):>13.1f}")
for n, rows in detail.items():
    for user, want, got in rows: print(f"  with {n} tools: asked {user!r} wanted {want} got {got}")
```

```text
transformers 5.27.1 torch 2.16.0+cpu model Qwen/Qwen2.5-1.5B-Instruct
tools shown  right wrong name  no call  prompt tokens (mean)  seconds/call
          4  12/12          0        0                   364          17.1
         12  12/12          0        0                   872          29.6
         40  12/12          0        0                 2,634          71.1
```

The model chose the right tool on all 12 requests at 4 tools, at 12 tools and at 40 tools: no wrong names and no replies without a tool call. **On this test the extra tools did not make this model choose worse.** What they changed is the size of the prompt and the time: the mean prompt grew from 364 to 872 to 2,634 tokens (7.2 times), and the mean time per call from 17.1 to 29.6 to 71.1 seconds (4.2 times). The seconds are from one run on a laptop CPU while other work was running on it, so read the ratio and not the figures; a GPU or a hosted model would be much faster in absolute terms, and the prefill cost still grows with the prompt.

Two cautions keep this from being over-read. The 12 requests are easy: each one has a single tool whose description matches it, and most of the distractors are about something else. The overlapping pairs I put in the list on purpose (refund and credit memo, return label and return status) were rarely the tools that a request was close to, so the test hardly probed them. And the model is small and was run greedily, once per cell. A null result on an easy test is not evidence that tool overload is harmless. It is evidence that **the effect has to be measured on your own tools and your own requests**, and the lab asks you to write the hard requests, the ones that sit between two overlapping tools, which is where a selection test earns its keep. The token and time cost, on the other hand, showed up at once and does not depend on the model getting anything wrong: it is paid on every call of every turn.

---

## 5. Practical CLI Workflows: Measuring the Cost Before You Split

### Step 1: price the tool block in tokens, with the real template

Before arguing about splitting for "too many tools", measure what the tool block costs in the prompt. The chat template of the model you use turns tool definitions into text, and that text is what is paid for on every call. Put Program 3's `T()` helper, `TOOLS` list and `REQUESTS` list into a file called `tools_def.py` (the lines are unchanged), then run this:

```python
# Program 4 (a command-line check, no generation): how many prompt tokens does the tool block cost, rendered by the real chat template?
# Run it as: python p4_tokens_cli.py
from tools_def import TOOLS   # the T() helper, TOOLS and REQUESTS lines copied unchanged from Program 3
from transformers import AutoTokenizer
tk = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-1.5B-Instruct")
msgs = [{"role": "system", "content": "You are a support agent. Call exactly one tool."}, {"role": "user", "content": "Show me invoice INV-2041."}]
none = len(tk.apply_chat_template(msgs, add_generation_prompt=True, tokenize=True, return_dict=True)["input_ids"])
print(f"no tools: {none} prompt tokens")
for n in (1, 4, 12, 24, 40):
    ids = tk.apply_chat_template(msgs, tools=TOOLS[:n], add_generation_prompt=True, tokenize=True, return_dict=True)["input_ids"]
    print(f"{n:>2} tools: {len(ids):>5} prompt tokens  (+{len(ids) - none:>5}, about {(len(ids) - none) / n:.0f} per tool)")
```

```text
no tools: 34 prompt tokens
 1 tools:   170 prompt tokens  (+  136, about 136 per tool)
 4 tools:   373 prompt tokens  (+  339, about 85 per tool)
12 tools:   868 prompt tokens  (+  834, about 70 per tool)
24 tools:  1611 prompt tokens  (+ 1577, about 66 per tool)
40 tools:  2632 prompt tokens  (+ 2598, about 65 per tool)
```

The template of this model adds 34 tokens for a system message and one short user message when no tools are given. One tool definition added 136 tokens (it includes the fixed wrapper text that the template prints once), and after that each definition cost about 65 to 85 tokens, so forty definitions are 2,598 tokens re-sent on every call. These tools are short. A real tool with a long description and a detailed JSON schema can be several hundred tokens, which is the sort of number that makes a tool-heavy single agent expensive before it has done anything.

### Step 2: count tokens per call from a trace, not from a guess

If your agent writes one JSON line per model call (the request messages, the tool list, the response), you can total what was sent with a few lines. This sketch uses the same tokenizer as Program 1 and assumes a file `trace.jsonl` with one object per call that has `agent`, `messages` and `tools` keys:

```text
$ python -c "import json,sys,collections,tiktoken; e=tiktoken.get_encoding('cl100k_base'); c=collections.Counter(); n=collections.Counter()
for l in open('trace.jsonl'):
    r=json.loads(l); c[r['agent']]+=len(e.encode(json.dumps(r['messages'])+json.dumps(r.get('tools',[])))); n[r['agent']]+=1
for a in c: print(a, n[a], 'calls', c[a], 'tokens sent')"
```

`trace.jsonl` is a file of yours, so this is a template and not a run. What to read in its output: a worker that makes many calls with a large token count per call is the one that carries a context it should not, and a lead that sends many tokens is probably re-reading raw worker output instead of short findings. Compare the per-agent totals with the single-agent baseline of the same task before you decide the split paid.

### Step 3: check the critical path, not the call count

The waiting time of a team is the longest dependent chain, not the sum. For each run, print the calls in the order they started with their start and end times, and read off the longest chain in which each call began after the previous one ended. If it equals the total number of calls the "team" is running serially, and Program 1's serial rows show what that costs: twice the waiting time of one agent for the same work.

### Step 4: write a decision note with numbers

Before a split, write four lines in the pull request: the failure of the single agent that you reproduced (which test, how often), which of the four reasons it matches, the measured tokens and calls of the single agent on the same test, and the same numbers for the split. A split without the first line is a guess. A split without the last line cannot be reviewed.

---

## 6. Going Deeper

**What the failures of real multi-agent systems look like.** Cemri et al., "Why Do Multi-Agent LLM Systems Fail?" (arXiv 2503.13657, first posted 17 March 2025, third version 26 October 2025; opened for this lesson on 2026-12-29), annotated 1,642 execution traces from seven multi-agent frameworks and proposed a taxonomy, MAST, of 14 failure modes in three categories: system design issues, inter-agent misalignment and task verification. The per-mode shares printed in the text of the paper add up to about 44% for system design (for example 15.7% step repetition, 12.4% not recognising that the task is complete, 11.8% disobeying the task specification), about 32% for inter-agent misalignment (13.2% a mismatch between what an agent reasons and what it does, 7.4% task derailment, 6.8% proceeding on a wrong assumption instead of asking) and about 24% for task verification (9.1% incorrect verification, 8.2% no or incomplete verification, 6.2% premature termination). Those are shares of the failures the authors found in their traces, from their frameworks and tasks, and not the failure rate of multi-agent systems in general; I summed the per-mode figures myself, and the paper's own figure may group them slightly differently. Two of its statements are worth carrying into design: that a well-designed system can do better with the same model, and that "sole reliance on final-stage, low-level checks is inadequate". In its intervention study, improving role specifications alone gave +9.4% task success for one system, and adding a high-level objective check gave +15.6% for it.

**What the documentation of a framework says about the cost of its own patterns.** The LangChain documentation page on multi-agent systems (opened 2026-12-29) says that "Not every complex task requires this approach", that a single agent with the right tools and prompt can often do the work, and that "At the center of multi-agent design is context engineering". It lists five patterns (subagents, handoffs, skills, router and custom workflow) and gives a comparison of model calls for three scenarios: for a one-shot request the subagents pattern takes 4 calls where handoffs, skills and router each take 3, and for a request that repeats the subagents pattern takes 8 against 5 for handoffs and skills. I did not run those examples, and the numbers belong to the page. The useful thing to take from it is the form of the comparison: calls and tokens per scenario for each pattern, which is what Program 1 does for yours.

**The case against.** Cognition's 12 June 2025 essay argues that parallel agents make "implicit decisions" that conflict, because each acts without seeing the other's choices. The remedy it proposes is to give each step the **full trace** of what came before, which is the "full context" row of Program 1 and its cost. Anthropic's research-system write-up answers that for research (many independent searches whose results are condensed) the parallel split is worth its cost, and that coding "involves fewer truly parallelizable tasks". The two positions agree on the variable: how much of what one worker decides another must know.

**The four reasons, and the evidence for each.** (1) Tool overload: the tool block is large and the model picks wrongly. Evidence: Program 4's token cost and a selection test like Program 3 on your own tools. Fix first: merge and rename tools. (2) Conflicting roles or policies in one prompt: a generous customer-service stance and a strict compliance stance in the same instructions. Evidence: the same input gives different outcomes depending on the order of two instructions. (3) Context pollution: large tool results that the later steps do not need. Evidence: Program 1's growth, and a test where the answer to a late question changes when you remove an early, irrelevant result. (4) Permissions: a step that reads untrusted text (a web page, an email) must not share a context with a tool that spends money or deletes data. Evidence: a prompt-injection test that makes the reader agent ask for a tool it should not have. Reason four is a security argument and does not depend on token counts at all: it is the same as separating a process that parses untrusted input from one that holds credentials. It is the clearest case in which a split is worth its price even when everything else says no.

**Parallelism has its own cost.** A team of parallel workers lowers the waiting time and raises the number of simultaneous requests. A rate limit or a fixed pool of model slots turns a fan-out of 16 into a queue. The orchestrator-worker lesson in this track measures that.

---

## 7. Hands-On Lab: Find Your Own Break-Even

**Goal.** Use the programs to answer, for a job of your choice, "would a split pay?" with numbers.

### Step 1: find the record count at which the team starts to win on tokens

Change `CASES` in Program 1 to `[(2, 400, 9, 1, 0), (3, 400, 9, 1, 0), (4, 400, 9, 1, 0), (6, 400, 9, 1, 0), (8, 400, 9, 1, 0)]` and run it. Look at the "brief only" rows. In the run of the lesson the team was at 0.96x for four records and 0.42x for sixteen. Find the smallest record count at which the ratio drops below 0.8. It depends on the prompt size, so change `tools_n` from 9 to 30 and repeat: the tool block is paid once per call by both layouts, so more tools lower the ratio less than you would think, and you will see by how much.

### Step 2: make the workers need the shared text

Set `shared` to 3,000 in one case and compare the "brief only" and "full context" rows at 8 records and 1 step. Then change `steps` to 3. The team's disadvantage shrinks as `steps` grows, and the reason is in the formula: the single agent re-reads the shared text on every call too, and with more steps it makes more calls.

### Step 3: set your own success numbers

Change the 0.92 and 0.95 in Program 2 to values you believe for a job of yours (measure them first: run the stage alone on 30 inputs and count). Read the second table for your N. If it says "impossible" for your handoff quality, the decomposition cannot beat your single agent at any specialist quality, and the work is to improve the handoff (a typed result, a schema) before adding stages.

### Step 4: try a smaller model

Run Program 3 with `Qwen/Qwen2.5-0.5B-Instruct` as the first argument. The smaller model has less room, so it is the more likely of the two to start choosing worse with 40 tools. Before you run it, write down the number of requests out of 12 that you expect it to get right at 40 tools, and compare. Then add six requests of your own that sit between two overlapping tools (for example \"The customer wants a reduction on invoice INV-9\", which fits both the credit memo and, arguably, the refund) and run the 1.5B model on those too.

### Change one thing and predict

In Program 1, set `give_shared` to True for the "brief only" layout in the case with 12,000 shared tokens and three steps. Predict whether the team would then cost more or less than the single agent.

<details>
<summary>Answer</summary>

It would cost about the same as the "full context" row: 215,812 tokens against the single agent's 202,929, so about 1.06x. The "brief only" row is cheap (23,828) because the workers are never sent the 12,000 tokens. Once they are sent it, the lead and four workers send it on every worker call (4 workers x 4 calls = 16 sends) against the single agent's 13 calls, and the savings from short per-worker contexts are small beside it.
</details>

### Stretch

Add a fourth layout to Program 1, "a two-level team": a lead that delegates to two sub-leads who each delegate to two workers. Count the calls, the critical path and the tokens, and say whether the extra level ever paid in your numbers. No solution is given.

### What you should have noticed

The cost of a split is not a single multiplier. It is a function of three things you can set: how much each worker is told, how many calls each makes, and whether they run at the same time. Splitting reduced tokens in the regime of many independent items, raised them when every worker needed the same large text, and never reduced the number of calls. The chance that a chain works falls quickly with its length, and the handoff matters as much as the stage.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A team of agents costs several times what the single-agent version cost, and nobody can say why.</b></summary>

**Situation.** A four-agent version of a workflow was shipped. The token use per request is much higher than the earlier single-agent version, and the quality gain is not obvious.

**Question.** What do you check first?

**Answer.** Log every model call with the agent name and the tokens sent, and total them per agent (Step 2 of section 5). Compare each agent's input per call with what it needs. The usual finding is one of two things: a worker is handed the whole shared history (the "full context" rows of Program 1) when a short brief would do, or a lead agent re-reads the raw output of its workers instead of a short finding. Fix by passing a brief down and a finding up, and re-measure. If the calls themselves are the cost, and the work is not independent, the correct fix may be to go back to one agent.
</details>

<details>
<summary><b>Checkpoint 2: A pipeline of specialists passes its unit tests stage by stage and fails end to end.</b></summary>

**Situation.** Each of five specialist agents scores well when tested alone, and the full run produces a wrong answer often.

**Question.** What do you check?

**Answer.** Compute the end-to-end chance from the stage numbers and handoff numbers (Program 2): five stages at 0.92 with handoffs at 0.95 predict 0.537. Then measure the handoffs: take 30 runs, compare what stage N produced with what stage N+1 received and used, and count the cases in which a needed fact was missing or changed. If the handoff loss explains the gap, make the handoff a typed, schema-checked record that carries the facts later stages need, add an end-to-end check that runs the output (a test, a query, a parse) and not just a read of it, and re-test. Stage unit tests do not test handoffs.
</details>

<details>
<summary><b>Checkpoint 3: A single agent with many tools picks the wrong one, and the proposal is to split it into domain agents.</b></summary>

**Situation.** An agent with 38 tools calls a "credit memo" tool when the user asked for a refund. The proposal is a billing agent and a shipping agent.

**Question.** What do you check before agreeing?

**Answer.** Build a small selection test from real requests with a known right tool (Program 3's shape, 30 or more requests), and run it with the current prompt. Then try the cheap fixes and re-run: rename the two tools so that their names differ in intent, rewrite their descriptions to say when **not** to use them, and drop tools the agent never needs. Measure the token cost of the tool block (Step 1 of section 5). If selection is still poor after the interface fix, a router that exposes only the tools of the right domain is justified, and you have the before and after numbers to show it.
</details>

---

## Key takeaways

- **What is a multi-agent system?** Two or more model loops, each with its own context window, passing messages. Roles and names are labels on top of that.
- **Does splitting an agent always cost more tokens?** No. In Program 1 a lead and workers sent 0.96x the tokens of one agent for 4 records and 0.42x for 16, because the single agent re-reads every earlier result on every call. But when every worker had to be given the same 3,000-token text it sent 1.37x. The calls roughly doubled in every layout.
- **What decides the token bill of a team?** What each worker must be told. A brief that is enough for its part is cheap, and a copy of the shared history is paid for once per worker call.
- **Does a team of parallel workers always finish sooner?** Only if they really run at the same time. Run one after another, the team's critical path was 10 calls against 5 for four records.
- **How likely is a chain of agents to work end to end?** The product of its stages and its handoffs: five stages at 0.92 with handoffs at 0.95 give 0.537 (made-up numbers; the arithmetic is real). With 0.95 handoffs, eight stages cannot reach the 0.80 of a single agent at any stage quality.
- **Did forty tools make a small model choose worse?** Not in Program 3: Qwen2.5-1.5B-Instruct was right on 12 of 12 requests at 4, 12 and 40 tools, on an easy test. It did cost 7.2 times the prompt tokens and 4.2 times the time per call. The accuracy effect has to be measured on your own hard requests.
- **What are the four reasons that justify a split?** Too many tools to choose from, conflicting roles or policies, a context polluted by results later steps do not need, and a permission boundary (untrusted reader versus privileged actor). Each has a test you can run before building.
- **What did the MAST study find about multi-agent failures?** In 1,642 annotated traces from seven frameworks, the failures grouped into system design, inter-agent misalignment and task verification, with step repetition and not recognising completion among the largest single modes, and verification often shallow.
- **What do you try before a second agent?** Fewer, clearer tools; shorter tool results; a fixed workflow where the steps are known; a final check step in the same loop. Then measure again.

---

## Glossary: terms in one line

- **agent**: a loop in which a model reads a context, chooses an action, receives its result and repeats until a stop rule ends it.
- **multi-agent system**: two or more agent loops with separate contexts that exchange messages.
- **context window**: the text a model is given on one call: instructions, tool definitions, earlier messages and tool results.
- **handoff**: the passing of a task, and the information needed for it, from one agent to another.
- **critical path**: the longest chain of model calls that must happen one after another, which sets the waiting time.
- **fan-out**: starting several workers on parts of one job at the same time.
- **tool block**: the tool definitions sent with every call, which cost tokens each time.
- **context pollution**: material in a context that later steps do not need and that costs tokens or distracts the model.
- **stand-in model**: a scripted function that plays the part of a model so that the loop, the counts and the guards can be tested.
- **break-even**: the point at which a split costs the same as the single agent, on the measure you chose.

---

## Further Reading & Sources

Opened for this lesson on 2026-12-29:

- [Why Do Multi-Agent LLM Systems Fail? (Cemri et al., arXiv 2503.13657)](https://arxiv.org/abs/2503.13657) - the MAST taxonomy, 1,642 traces, seven frameworks, the per-mode shares and the two intervention results quoted above.
- [Building effective agents (Anthropic, 19 December 2024)](https://www.anthropic.com/engineering/building-effective-agents) - workflows against agents, the five workflow patterns, "find the simplest solution possible".
- [How we built our multi-agent research system (Anthropic, 13 June 2025)](https://www.anthropic.com/engineering/multi-agent-research-system) - the orchestrator-worker design, the 4x and 15x token figures from its internal data, and where it says multi-agent fits poorly.
- [Don't Build Multi-Agents (Cognition, 12 June 2025)](https://cognition.com/blog/dont-build-multi-agents) - the two principles about shared context and conflicting decisions.
- [LangChain documentation: multi-agent](https://docs.langchain.com/oss/python/langchain/multi-agent) - the five patterns and the call-count comparison (not run for this lesson).
- [Lost in the Middle (Liu et al., arXiv 2307.03172)](https://arxiv.org/abs/2307.03172) - accuracy depends on where in a long context the relevant text sits.
- [SWE-agent: Agent-Computer Interfaces Enable Automated Software Engineering (Yang et al., arXiv 2405.15793)](https://arxiv.org/abs/2405.15793) - the case that the interface between a model and a computer matters.
- Every token count, probability table and tool-selection result in the programs: this lesson, run on the versions named above. Nothing in it comes from a real incident or a real company.

## Next

[Multi-Agent Topologies Overview](../01-multi-agent-topologies-overview/README.md)
