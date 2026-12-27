# Planning: Plan-and-Execute

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Plan-and-Execute:**
> **Plan once, check every step against what the plan said it would produce, and replan only the part that is left.** Writing the plan first saves tokens only when each step is kept small, and it saves them only if a step does not re-send everything the earlier steps said. A plan that is never checked is a guess, and a replanner without a limit is a loop with a bigger prompt. Give every step an expectation the code can test, keep finished work when the plan is repaired, and cap the number of repairs.

---

After this lesson you can build the three designs side by side (ReAct, plan-and-execute, and ReWOO, where the plan names its own tool calls with placeholders for results), count the tokens each one sends with the arithmetic printed, say where plan-and-execute starts to be cheaper than step-by-step and where it is not, write a plan runner that checks every step against an expectation, repairs the plan when a step fails while keeping the steps that already worked, and stops after a fixed number of repairs. The model in the first half is scripted (and labelled), the second half reports a real small model, Qwen2.5-0.5B-Instruct and 1.5B on this machine's CPU, doing the same six questions both ways. No keys and no paid calls.

## 1. The question this lesson answers

Lesson 08 produced a plan as data and a validator to check it. What happens when you run it? Three things need to be decided: how the steps are executed (one model call each, or none), what a step is shown (the whole history, or only what it depends on), and what happens when a step does not give what the plan expected (stop, repeat, or write a new plan for what remains). The claim in front of you in most tutorials is that plan-and-execute is cheaper and more reliable than a ReAct loop. This lesson counts the tokens, runs the failure cases, and reports a real model, so the claim becomes a set of conditions.

---

## 2. Visual Mental Models: Three Shapes of the Same Job

### The three designs

```mermaid
flowchart TD
    A["ReAct: think, act, observe, repeat"] --> A1["One call per step, each call carries the whole history"]
    B["Plan-and-execute: plan, run each step, solve"] --> B1["One planner call, one small call per step, one solver call"]
    C["ReWOO: plan with placeholders, run, solve"] --> C1["Two model calls in total, tools run with no model in between"]
```

All three answer the same question with the same tools. They differ in what the model is shown at each call, and so in how many tokens they send and in how they react to a surprise.

### The plan-and-execute loop

```mermaid
flowchart TD
    P["Planner: goal to steps with expectations"] --> E["Execute the next step"]
    E --> K{"Result matches the expectation?"}
    K -- "yes" --> N{"More steps?"}
    N -- "yes" --> E
    N -- "no" --> S["Solver: answer from the results"]
    K -- "no" --> L{"Replans left?"}
    L -- "yes: replan what remains" --> P2["Replanner: keeps finished steps"]
    P2 --> E
    L -- "no" --> G["Give up with the evidence"]
```

The new parts are the diamond after each step and the replanner. The diamond is code (a regular expression, a type check, a range check), not a model. The replanner sees the goal, what is done, what failed and what the failure returned.

### What a step is shown

```mermaid
flowchart TD
    H["ReAct step n sees: instructions, goal, steps 1 to n-1 in full"] --> H1["Prompt grows with every step"]
    D["Plan-and-execute step sees: instructions, its own goal, results it depends on"] --> D1["Prompt stays small unless the step needs a lot"]
```

This is where the token saving comes from, and it is also the condition for it: if every step call repeats a long fixed prompt, or depends on every earlier result, the saving shrinks. Section 4 counts it.

---

## 3. Worked Example: Counting Calls for "Add the Node Counts of Three Regions"

> [!NOTE]
> **A constructed scenario, not a real incident.** The question, the region names and the numbers are made up for the lesson. The call counts are what the programs below print.

The task: "Add the node counts of regions r1, r2 and r3." The values are 7, 12 and 5, so the answer is 24. Count the model calls each design needs.

**ReAct.** Call 1 sees the question and answers with the action `lookup r1`. Call 2 sees the question and the first observation and asks for `lookup r2`. Call 3 asks for `lookup r3`. Call 4 sees all three observations and asks for `calc 7+12+5`. Call 5 sees everything and writes the answer. That is **5 calls** for n = 3 lookups (n + 2), and each call carries the previous steps in its prompt.

**Plan-and-execute.** Call 1 writes the plan (three lookups, one sum). Calls 2, 3 and 4 each get one step ("look up r1") and no history, and return one tool action. Call 5 gets "add the results" with the three results and returns the `calc` action. Call 6 gets the question and the results and writes the answer. That is **6 calls** (n + 3), one more than ReAct, but the prompts of calls 2 to 4 contain neither the earlier observations nor the earlier reasoning.

**ReWOO.** Call 1 writes the whole plan with placeholders: `#E1 = lookup(r1)`, `#E2 = lookup(r2)`, `#E3 = lookup(r3)`, `#E4 = calc(num(#E1)+num(#E2)+num(#E3))`. Workers run those lines in order, replacing each placeholder with the real result, without calling a model. Call 2 gets the question, the plan and the evidence and writes the answer. That is **2 calls**, whatever n is.

So the number of calls is not the story: plan-and-execute makes *more* calls than ReAct. The story is the size of each prompt. Program 1 counts it. The honest summary after counting is that ReAct is the cheapest design for short tasks, plan-and-execute pays off as the task grows, and ReWOO is the cheapest of all when its one condition holds: the plan can be written before seeing any result.

---

## 4. Runnable Python Example: Count the Prompts, Then Run the Replanner

Both programs use only the standard library, so the Run button works. The model is **scripted**: every model output is a fixed string that the program counts, so what is measured is the prompt arithmetic and the control flow, not any model's behaviour. Section 5 uses a real model.

### Program 1: what each design sends

The token estimate is characters divided by four, rounded up: crude, but the same crude rule for all three designs, so the comparison between them is fair, and Section 5 recounts with a real tokenizer. The task is "add the node counts of regions r1 to r_n" for n from 1 to 12. The system prompt is 34 estimated tokens.

```python
# Program 1: what each architecture sends to the model, counted. Three strategies answer "add the node counts of n regions":
#   react       one model call per step, each call carries the whole history
#   plan_exec   one planner call, then one small call per step (its goal and the results it depends on), then one solver call
#   rewoo       one planner call that writes the tool calls with #E1, #E2 placeholders, workers run them WITHOUT a model, one solver call
# The model is scripted (every model output is a fixed string we can count), so only the prompt arithmetic is measured.
import json, math
def tok(text): return math.ceil(len(text) / 4)                    # crude characters/4 estimate; Section 5 re-counts with a real tokenizer
SYS = "You are an agent. Tools: lookup(name) returns a fact, calc(expression) returns a number. Reply with one JSON action or the final answer."
VALUES = [7, 12, 5, 9, 14, 3, 8, 11, 6, 10, 4, 13]
def lookup(i): return f"Region r{i} has {VALUES[i-1]} nodes."

def react(n):
    task = f"Add the node counts of regions r1 to r{n}."; calls = []; hist = ""
    for i in range(1, n + 1):
        calls.append((SYS + task + hist, f'{{"action": "lookup", "args": {{"name": "r{i}"}}}}'))
        hist += f'\nAction: lookup r{i}\nObservation: {lookup(i)}'
    expr = "+".join(str(v) for v in VALUES[:n])
    calls.append((SYS + task + hist, f'{{"action": "calc", "args": {{"expression": "{expr}"}}}}')); hist += f"\nAction: calc\nObservation: {sum(VALUES[:n])}"
    calls.append((SYS + task + hist, f"The total is {sum(VALUES[:n])}."))
    return calls

def plan_exec(n):
    task = f"Add the node counts of regions r1 to r{n}."
    plan = json.dumps([{"id": f"t{i}", "goal": f"look up r{i}"} for i in range(1, n + 1)] + [{"id": "tsum", "goal": "add the results", "depends_on": [f"t{i}" for i in range(1, n + 1)]}])
    calls = [(SYS + task, plan)]; results = []
    for i in range(1, n + 1):
        calls.append((SYS + f"Step: look up r{i}", f'{{"action": "lookup", "args": {{"name": "r{i}"}}}}')); results.append(lookup(i))
    expr = "+".join(str(v) for v in VALUES[:n])
    calls.append((SYS + "Step: add the results.\nResults:\n" + "\n".join(results), f'{{"action": "calc", "args": {{"expression": "{expr}"}}}}'))
    calls.append((SYS + task + "\nResults:\n" + "\n".join(results) + f"\nsum = {sum(VALUES[:n])}", f"The total is {sum(VALUES[:n])}."))
    return calls

def rewoo(n):
    task = f"Add the node counts of regions r1 to r{n}."
    plan = "\n".join([f"#E{i} = lookup(r{i})" for i in range(1, n + 1)] + ["#E%d = calc(" % (n + 1) + "+".join(f"num(#E{i})" for i in range(1, n + 1)) + ")"])
    evidence = "\n".join([f"#E{i} = {lookup(i)}" for i in range(1, n + 1)] + [f"#E{n+1} = {sum(VALUES[:n])}"])
    return [(SYS + task, plan), (SYS + task + "\nPlan:\n" + plan + "\nEvidence:\n" + evidence, f"The total is {sum(VALUES[:n])}.")]

if __name__ == "__main__":
    print(f"{'n':>3} | {'react':^26} | {'plan_exec':^26} | {'rewoo':^26}")
    print(f"{'':>3} | {'calls':>6}{'prompt':>10}{'output':>10} | {'calls':>6}{'prompt':>10}{'output':>10} | {'calls':>6}{'prompt':>10}{'output':>10}")
    for n in (1, 2, 4, 8, 12):
        cells = []
        for f in (react, plan_exec, rewoo):
            c = f(n); cells.append(f"{len(c):>6}{sum(tok(p) for p, _ in c):>10,}{sum(tok(o) for _, o in c):>10,}")
        print(f"{n:>3} | " + " | ".join(cells))
```

**Output:**

```text
  n |           react            |         plan_exec          |           rewoo           
    |  calls    prompt    output |  calls    prompt    output |  calls    prompt    output
  1 |      3       167        27 |      4       184        53 |      2       111        14
  2 |      4       253        39 |      5       235        75 |      2       125        20
  4 |      6       464        62 |      7       333       119 |      2       153        33
  8 |     10     1,048       108 |     11       533       207 |      2       208        59
 12 |     14     1,860       159 |     15       737       302 |      2       270        89
```

Read the table row by row. At n = 1, ReAct is the cheapest of the two sequential designs: 3 calls and 167 prompt tokens against 4 calls and 184 for plan-and-execute, because plan-and-execute pays for the planner call and the solver call and saves nothing yet. At n = 2 it is already 253 against 235. By n = 12, ReAct sends 1,860 prompt tokens in 14 calls and plan-and-execute 737 in 15 calls, and ReWOO 270 in 2. The ReAct column grows faster than linearly (167, 253, 464, 1,048, 1,860) because each call re-sends every earlier observation; the plan-and-execute column grows roughly linearly because each step call sees only its own goal. ReWOO's prompt tokens grow only through the plan and the evidence, once.

The output column is the other side: at n = 12 plan-and-execute writes 302 output tokens against 159 for ReAct (the plan is written in full and then each step is written again), and ReWOO writes 89. Output tokens are the slow ones to generate, and calls are not free either: plan-and-execute at n = 12 makes 15 sequential calls, each with its own latency, which is why the prompt column alone does not decide the design.

### Program 2: a plan runner that checks, repairs, keeps what is done, and gives up

The runner takes a planner and a replanner, both **scripted** here so that the control flow is what is tested. Each step has an `expect` regular expression that its result must match. A step's arguments may refer to an earlier result as `$t1`. On a mismatch the runner asks the replanner for a new list for what remains, unless `max_replans` is used up. The tools are real and local: a keyword `search` over three documents and a calculator that walks the syntax tree (no `eval`).

The scenario: the planner's step `t2` searches for "premium tier cost", but the documents hold no price, so the search returns a document that does not contain the expected `6000 requests`. Five variants of what the replanner does:

```python
# Program 2: execute a plan, check every step, replan only what is left, keep what is done, and give up after max_replans.
# Planner and replanner are scripted functions (so the control flow is the thing under test); tools are real and local.
import ast, operator, re
from dataclasses import dataclass

DOCS = {"limits": "The Pro plan allows 600 requests per minute. The Enterprise plans allow 6000 requests per minute.",
        "refunds": "A refund may be requested within 14 days of the first payment.",
        "retention": "Request logs are kept for 90 days. Backups are kept for 35 days."}
def search(query):                                                # returns the best document, or "no results"
    q = set(re.findall(r"[a-z0-9]+", query.lower()))
    best = max(DOCS.items(), key=lambda kv: len(q & set(re.findall(r"[a-z0-9]+", kv[1].lower()))))
    return best[1] if q & set(re.findall(r"[a-z0-9]+", best[1].lower())) else "no results"
OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv}
def calc(expression):                                             # walks the syntax tree: + - * / on numbers only, no eval
    def ev(n):
        if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)): return n.value
        if isinstance(n, ast.BinOp) and type(n.op) in OPS: return OPS[type(n.op)](ev(n.left), ev(n.right))
        raise ValueError("only + - * / on numbers")
    return str(ev(ast.parse(expression, mode="eval").body))
TOOLS = {"search": search, "calc": calc}

@dataclass
class Step: id: str; tool: str; args: dict; expect: str           # expect: a regex the result must match

def run_plan(task, planner, replanner, max_replans=2, keep_done=True):
    log = {"planner_calls": 1, "tool_calls": 0, "replans": 0}; done = {}; original = planner(task); plan = list(original)
    while plan:
        step = plan.pop(0)
        args = {k: (done[v[1:]] if isinstance(v, str) and v.startswith("$") else v) for k, v in step.args.items()}   # "$t1" means: the result of t1
        log["tool_calls"] += 1
        try: result = TOOLS[step.tool](**args)
        except Exception as e: result = f"ERROR {e}"
        if re.search(step.expect, result): done[step.id] = result; continue
        if log["replans"] >= max_replans: return {"status": "gave_up", "failed": step.id, "got": result, "done": list(done), **log}
        log["replans"] += 1; log["planner_calls"] += 1
        plan = replanner(task, done, step, result, [step] + plan, log["replans"])
        if plan is not None and not keep_done:                       # throw the receipts away: run the steps before the fix again
            before = original[:[x.id for x in original].index(plan[0].id)]; done = {}; plan = before + plan
        if plan is None: return {"status": "no_plan", "failed": step.id, "got": result, "done": list(done), **log}
    return {"status": "ok", "answer": done.get("tsum"), "done": list(done), **log}

def planner(task):
    return [Step("t1", "search", {"query": "pro plan requests per minute"}, r"600 requests"),
            Step("t2", "search", {"query": "premium tier cost"}, r"6000 requests"),       # a bad query: the documents hold no price
            Step("tsum", "calc", {"expression": "(600+6000)*60"}, r"\d+")]
def replanner(task, done, failed, got, remaining, n):             # keeps finished steps; rewrites the failed step, keeps the rest
    return [Step("t2", "search", {"query": "enterprise plans requests per minute"}, r"6000 requests"), *remaining[1:]] if failed.id == "t2" else None
def stubborn(task, done, failed, got, remaining, n):              # proposes another bad query every time
    return [Step("t2", "search", {"query": f"premium tier cost v{n}"}, r"6000 requests"), *remaining[1:]]
def giveup(task, done, failed, got, remaining, n): return None

if __name__ == "__main__":
    def show(label, r): print(f"{label:<44} {r['status']:<8} planner_calls={r['planner_calls']} tool_calls={r['tool_calls']} replans={r['replans']} done={r['done']}" + (f" answer={r['answer']}" if r['status'] == 'ok' else f" failed={r['failed']} got={r['got']!r}"))
    show("A. replan, keep finished steps", run_plan("hourly total", planner, replanner))
    show("B. replan, throw finished steps away", run_plan("hourly total", planner, replanner, keep_done=False))
    show("C. replanner repeats a bad query (max 2)", run_plan("hourly total", planner, stubborn, max_replans=2))
    show("D. same replanner, max_replans=0", run_plan("hourly total", planner, stubborn, max_replans=0))
    show("E. replanner has no idea", run_plan("hourly total", planner, giveup))
```

**Output:**

```text
A. replan, keep finished steps               ok       planner_calls=2 tool_calls=4 replans=1 done=['t1', 't2', 'tsum'] answer=396000
B. replan, throw finished steps away         ok       planner_calls=2 tool_calls=5 replans=1 done=['t1', 't2', 'tsum'] answer=396000
C. replanner repeats a bad query (max 2)     gave_up  planner_calls=3 tool_calls=4 replans=2 done=['t1'] failed=t2 got='no results'
D. same replanner, max_replans=0             gave_up  planner_calls=1 tool_calls=2 replans=0 done=['t1'] failed=t2 got='no results'
E. replanner has no idea                     no_plan  planner_calls=2 tool_calls=2 replans=1 done=['t1'] failed=t2 got='no results'
```

A is the design in one line: the replan rewrote only `t2`, kept `t1` (its result is not looked up again) and kept `tsum`, so two planner calls and four tool calls got the answer 396,000 ((600 + 6,000) x 60). B throws the finished steps away: the same answer costs five tool calls, because `t1` ran twice. The difference is one call here and grows with the number of steps before the failure (the lab measures it). C is a replanner that proposes another bad query every time: with `max_replans=2` the runner makes three planner calls and four tool calls and then reports `gave_up` with the step that failed and what it got, rather than looping. D shows the limit at zero: no replanning at all, the failure is reported at once. E is a replanner that returns nothing (`no_plan`): the run ends and says why. The three endings (`ok`, `gave_up`, `no_plan`) are different outcomes and the caller needs to be able to tell them apart.

---

## 5. Practical CLI Workflows: ReAct Against Plan-and-Execute With a Real Model

These ran on this machine on 2026-12-27 with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1. The models are `Qwen/Qwen2.5-0.5B-Instruct` and `Qwen/Qwen2.5-1.5B-Instruct`, greedy decoding. The program answers six questions from a four-document knowledge base (limits, refunds, retention, SLA) with two tools (`search`, `calc`), twice:

- **react**: the Qwen chat template with `tools=`, one model call per step, the whole message list re-sent every call, at most 6 steps.
- **plan_execute**: one planner call (a system prompt that states the JSON shape, two tools and a one-example plan), then one call per task that sees only that task's goal and the results of the tasks it depends on, then one solver call that sees the question and the results. If the planner's reply is not a valid plan the run stops with that written as the answer. There is **no replanner** in this program: a plan that does not validate is a failure, so the numbers below are the floor of what plan-and-execute gives.

"Prompt tokens" are counted with the model's own tokenizer on the exact rendered prompts (tool schemas included), summed over all calls. An answer is "right" if it contains the expected number; that is crude (it can accept a lucky answer), so the answers are printed.

```python
# Real model, two architectures, same tools, same six questions: ReAct (one model call per step, whole history each time) against
# plan-and-execute (one planner call, one small call per step that sees only its dependencies, one solver call).
# Counted from the real rendered prompts with the model's own tokenizer. Answers graded by a crude substring test.
import ast, json, operator, re, sys, time, torch
from transformers import AutoTokenizer, AutoModelForCausalLM

NAME = sys.argv[1] if len(sys.argv) > 1 else "Qwen/Qwen2.5-1.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME); model = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
DOCS = {"limits": "The Pro plan allows 600 requests per minute. The Enterprise plans allow 6000 requests per minute.",
        "refunds": "A refund may be requested within 14 days of the first payment.",
        "retention": "Request logs are kept for 90 days. Backups are kept for 35 days.",
        "sla": "If monthly uptime is below 99.95 percent the service credit is 10 percent of the monthly fee."}
def words(t): return set(re.findall(r"[a-z0-9]+", t.lower()))
def search(query):
    best = max(DOCS.values(), key=lambda d: len(words(query) & words(d)))
    return best if words(query) & words(best) else "no results"
OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv}
def calc(expression):
    def ev(n):
        if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)): return n.value
        if isinstance(n, ast.BinOp) and type(n.op) in OPS: return OPS[type(n.op)](ev(n.left), ev(n.right))
        raise ValueError("only + - * / on numbers")
    try: return str(ev(ast.parse(expression, mode="eval").body))
    except Exception as e: return f"ERROR {e}"
TOOLS = {"search": lambda a: search(a.get("query", "")), "calc": lambda a: calc(a.get("expression", ""))}
SCHEMAS = [{"type": "function", "function": {"name": "search", "description": "Search the support documents. Returns the best matching document.", "parameters": {"type": "object", "properties": {"query": {"type": "string"}}, "required": ["query"]}}},
           {"type": "function", "function": {"name": "calc", "description": "Evaluate arithmetic such as 600*60.", "parameters": {"type": "object", "properties": {"expression": {"type": "string"}}, "required": ["expression"]}}}]
stats = {"calls": 0, "tokens": 0}
def generate(messages, tools=SCHEMAS, max_new=200):
    ids = tok(tok.apply_chat_template(messages, tools=tools, add_generation_prompt=True, tokenize=False), return_tensors="pt")
    stats["calls"] += 1; stats["tokens"] += ids["input_ids"].shape[1]
    with torch.no_grad(): out = model.generate(**ids, max_new_tokens=max_new, do_sample=False)
    return tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()
def parse_call(reply):
    m = re.search(r"<tool_call>\s*(\{.*\})\s*</tool_call>", reply, re.S)
    try: c = json.loads(m.group(1)); return (c["name"], c.get("arguments", {})) if c["name"] in TOOLS else None
    except Exception: return None

def react(question, max_steps=6):
    msgs = [{"role": "system", "content": "Answer the question. Use the tools to look up facts and to calculate. Reply with the final answer in one sentence when you have it."}, {"role": "user", "content": question}]
    for _ in range(max_steps):
        reply = generate(msgs); call = parse_call(reply)
        if call is None: return reply
        msgs += [{"role": "assistant", "content": "", "tool_calls": [{"type": "function", "function": {"name": call[0], "arguments": call[1]}}]}, {"role": "tool", "content": TOOLS[call[0]](call[1])}]
    return "(no answer within the step limit)"

PLAN_SYSTEM = ('You are a planner. Reply with ONLY a JSON object: {"tasks": [{"id": "t1", "goal": "...", "tool": "search", "depends_on": []}]}. Tools: search (look up a fact), calc (arithmetic on numbers already found). '
               'At most 4 tasks. depends_on lists the ids whose results are needed. Example for "How many more requests per minute does plan A allow than plan B?": {"tasks": [{"id": "t1", "goal": "find the limit of plan A", "tool": "search", "depends_on": []}, '
               '{"id": "t2", "goal": "find the limit of plan B", "tool": "search", "depends_on": []}, {"id": "t3", "goal": "subtract B from A", "tool": "calc", "depends_on": ["t1", "t2"]}]}')
def valid_plan(text):
    m = re.search(r"\{.*\}", text, re.S)
    try: plan = json.loads(m.group(0))["tasks"]
    except Exception: return None
    ids = [t.get("id") for t in plan if isinstance(t, dict)]
    ok = plan and len(ids) == len(plan) and len(set(ids)) == len(ids) and all(t.get("tool") in TOOLS and all(d in ids and d != t["id"] for d in t.get("depends_on", [])) for t in plan)
    return plan if ok else None

def plan_execute(question):
    reply = generate([{"role": "system", "content": PLAN_SYSTEM}, {"role": "user", "content": question}], tools=None, max_new=300)
    plan = valid_plan(reply)
    if plan is None: return "(planner reply was not a valid plan)"
    results = {}
    for t in plan:                                                       # list order; this plan format has no cycles to sort
        needed = "\n".join(f"Result of {d}: {results.get(d, '?')}" for d in t.get("depends_on", []))
        out = generate([{"role": "system", "content": "Do this one step by calling the tool. Use only the results given."}, {"role": "user", "content": f"Step: {t['goal']}\n{needed}"}])
        call = parse_call(out)
        results[t["id"]] = TOOLS[call[0]](call[1]) if call else f"(no tool call: {out[:60]})"
    evidence = "\n".join(f"{t['id']} ({t['goal']}): {results[t['id']]}" for t in plan)
    return generate([{"role": "user", "content": f"Question: {question}\nResults of the steps:\n{evidence}\nAnswer the question in one sentence."}], tools=None, max_new=60)

TASKS = [("How many requests per hour does the Pro plan allow?", "36000"), ("How many more requests per minute does Enterprise allow than Pro?", "5400"),
         ("What is the refund window in hours?", "336"), ("How many days longer are request logs kept than backups?", "55"),
         ("How many requests can the Pro plan make in 8 hours?", "288000"), ("Add the log retention days and the backup days.", "125")]
print("model:", NAME)
for label, fn in (("react", react), ("plan_execute", plan_execute)):
    right = calls = tokens = 0; t0 = time.time(); lines = []
    for q, want in TASKS:
        stats.update(calls=0, tokens=0); a = fn(q); ok = want in a.replace(",", "")
        right += ok; calls += stats["calls"]; tokens += stats["tokens"]
        lines.append(f"  {'yes' if ok else 'NO '} {stats['calls']:>2} calls {stats['tokens']:>5} prompt tokens | {q[:52]:<52} | {a[:70]!r}")
    print(f"{label}: right {right}/6, model calls {calls}, prompt tokens {tokens} ({time.time()-t0:.0f} s)"); print("\n".join(lines))
```

The 0.5B model:

```text
model: Qwen/Qwen2.5-0.5B-Instruct
react: right 0/6, model calls 6, prompt tokens 1499 (108 s)
  NO   1 calls   250 prompt tokens | How many requests per hour does the Pro plan allow?  | "To find out how many requests per hour the Pro plan allows, I'll use t"
  NO   1 calls   251 prompt tokens | How many more requests per minute does Enterprise al | 'To determine how many more requests per minute Enterprise allows compa'
  NO   1 calls   247 prompt tokens | What is the refund window in hours?                  | 'To find out what the refund window is in hours, I would use the search'
  NO   1 calls   250 prompt tokens | How many days longer are request logs kept than back | 'To determine how many days longer request logs are kept compared to ba'
  NO   1 calls   252 prompt tokens | How many requests can the Pro plan make in 8 hours?  | 'To determine how many requests the Pro plan can handle in 8 hours, we '
  NO   1 calls   249 prompt tokens | Add the log retention days and the backup days.      | 'To add the log retention days and the backup days, we need to perform '
plan_execute: right 2/6, model calls 23, prompt tokens 4604 (184 s)
  yes  4 calls   832 prompt tokens | How many requests per hour does the Pro plan allow?  | 'The Pro plan allows up to 36,000 requests per hour.'
  yes  5 calls  1113 prompt tokens | How many more requests per minute does Enterprise al | "Enterprise offers 6000 requests per minute compared to Pro's 600 reque"
  NO   3 calls   522 prompt tokens | What is the refund window in hours?                  | 'The refund window typically allows for requests to be made within 14 d'
  NO   3 calls   530 prompt tokens | How many days longer are request logs kept than back | 'Request logs are typically kept for 30 days longer than backups to ens'
  NO   4 calls   822 prompt tokens | How many requests can the Pro plan make in 8 hours?  | 'The Pro plan allows up to 48,000 requests per hour due to its higher r'
  NO   4 calls   785 prompt tokens | Add the log retention days and the backup days.      | 'To add both log retention days and backup days for your support docume'
```

The 1.5B model:

```text
model: Qwen/Qwen2.5-1.5B-Instruct
react: right 0/6, model calls 7, prompt tokens 1795 (213 s)
  NO   1 calls   250 prompt tokens | How many requests per hour does the Pro plan allow?  | 'To determine how many requests per hour the Pro plan allows, I would n'
  NO   1 calls   251 prompt tokens | How many more requests per minute does Enterprise al | 'To determine how many more requests per minute Enterprise allows compa'
  NO   1 calls   247 prompt tokens | What is the refund window in hours?                  | 'The refund window is typically 24 hours.'
  NO   2 calls   546 prompt tokens | How many days longer are request logs kept than back | 'Request logs are kept for 275 days longer than backups.'
  NO   1 calls   252 prompt tokens | How many requests can the Pro plan make in 8 hours?  | 'To determine how many requests the Pro plan can make in 8 hours, we ne'
  NO   1 calls   249 prompt tokens | Add the log retention days and the backup days.      | 'To add the log retention days and the backup days, we need to know the'
plan_execute: right 2/6, model calls 22, prompt tokens 4533 (342 s)
  NO   3 calls   550 prompt tokens | How many requests per hour does the Pro plan allow?  | 'The Pro plan allows 10,000 requests per hour.'
  yes  5 calls  1120 prompt tokens | How many more requests per minute does Enterprise al | 'Enterprise allows 5400 more requests per minute than Pro.'
  NO   4 calls   780 prompt tokens | What is the refund window in hours?                  | 'The refund window lasts for 120 hours.'
  yes  5 calls  1077 prompt tokens | How many days longer are request logs kept than back | 'Request logs are kept for 90 days, which is 55 days longer than backup'
  NO   1 calls   216 prompt tokens | How many requests can the Pro plan make in 8 hours?  | '(planner reply was not a valid plan)'
  NO   4 calls   790 prompt tokens | Add the log retention days and the backup days.      | 'The total number of days for both log retention and backup is 14 days '
```

**Reading the results.** The table does **not** show what the lesson's first half might lead you to expect, and the reason is the finding.

*ReAct scored 0 of 6 for both models, and its token total is not a cost.* With the free first turn, neither model made a tool call for 5 of the 6 questions (the 0.5B model for all 6): the replies were sentences such as "To determine how many requests per hour the Pro plan allows, I would need to..." (a narrated call that was never made), or an answer from the weights ("The refund window is typically 24 hours", "Request logs are kept for 275 days longer than backups"; the documents say 336 hours and 55 days). The 1.5B model made one tool call, for the logs question, and did not use it correctly. So the 1,499 and 1,795 prompt tokens of the ReAct rows are the sum of six or seven single calls of about 250 tokens: **they measure a loop that did not run**. Compare Lesson 07, where the same behaviour was found with a different question set and the first call had to be forced to get any tool use.

*Plan-and-execute got 2 of 6 for both models, with 22 to 23 model calls and about 4,500 prompt tokens.* It is the design that did the work, because each step call is a narrow instruction ("Step: find the limit of plan A") and the model answers it with a tool call. That is a result about decomposition and small models, not about token efficiency: here plan-and-execute spent two and a half to three times the prompt tokens of the ReAct rows and was the only one that retrieved anything. The right answers were "up to 36,000 requests per hour" and the Enterprise-minus-Pro question (an answer that contained 5400) for the 0.5B model, and "5400 more" and "90 days, which is 55 days longer" for the 1.5B model. The wrong ones show the other limits: the 0.5B model searched correctly for the refund window ("within 14 days") and did not convert to hours (336), then answered "30 days longer" for the logs question although the documents say 90 and 35; the 1.5B model answered "10,000 requests per hour" and "120 hours", and for "8 hours" its planner reply was not a valid plan, so the run stopped at once with that message, which is the case the validator and a repair round of Lesson 08 are for (there is no replanner in this program). Six questions and a substring test are a small sample: do not read 2 of 6 against 0 of 6 as a rate, read it as "the narrow step prompt made the tool get used".

What carries over to your own agent: **measure the ReAct baseline with the first call forced** (as in Lesson 07) before comparing token costs, because a baseline that does not call tools is cheap and useless; count only runs in which the tool calls happened; and expect a plan-and-execute loop to cost more calls than the loop it replaces, with the saving, if any, coming from the arithmetic of Program 1 and not from the small model.

---

## 6. Going Deeper: What the Papers Claim, and What Each Claim Needs

All pages in this section were opened on 2026-12-27.

**ReWOO.** Xu et al. (2023), *ReWOO: Decoupling Reasoning from Observations for Efficient Augmented Language Models*, argue that the interleaved ReAct pattern sends "redundant prompts": a stateless API must be given the context, the exemplars and all earlier thoughts, actions and observations again at each step. Their equation for ReAct input tokens has a term that sums over steps of (k minus j) times the size of each earlier thought, action and observation, and the authors conclude that input tokens "quadratically grow" with the number of steps; for ReWOO the same term is a plain sum over the plan and evidence of each step, so the difference is linear in the question, context and exemplars and quadratic in the step terms. That matches the shape of Program 1. Their abstract reports "5x token efficiency and 4% accuracy improvement on HotpotQA", and Table 3 gives the numbers behind it for one setup: ReAct 40.8 accuracy at 9,795 tokens on average against ReWOO 42.4 at 1,986 (the 4% is relative: 1.6 points). The same table forces every tool to answer "No evidence found": accuracy falls from 40.8 to 0 for ReAct and drops by 29.2 points for ReWOO, which the authors describe as ReWOO being "less compromised". Treat these as one paper's numbers on one benchmark with GPT-3.5 models in 2023, not as a property of the designs; this lesson's Program 1 reproduces the *shape* (quadratic against linear), not their figures.

**What ReWOO gives up.** A plan written before any observation cannot react to one. If lookup 1 shows that the question was about a different region, the remaining placeholders still run. ReWOO is the right design when the sequence of tool calls can be foreseen from the question (a fixed set of lookups followed by a calculation) and a poor one when the next action depends on the last result, which is most open-ended search. A hybrid is ordinary: plan-and-execute with a replanner (Program 2) is ReWOO's structure plus a way to recover.

**Plan-and-Solve prompting.** Wang et al. (2023), *Plan-and-Solve Prompting*, is a prompting technique and not an agent architecture: first devise a plan that divides the task into subtasks, then carry out the subtasks, all inside one generation. Its stated motivation is the three pitfalls of zero-shot chain of thought (calculation errors, missing-step errors and semantic misunderstanding errors), and the plan is aimed at the missing-step errors; a longer instruction set ("PS+") targets the calculation errors. They evaluate on ten datasets with GPT-3. It is the cousin of this lesson's pattern, not the same pattern, and it is a reminder that "plan first" helps even without tools, by making the model list what it needs before computing.

**Orchestrator-workers.** Anthropic's *Building effective agents* describes the orchestrator-workers workflow as a central model that breaks a task down dynamically, delegates the pieces to workers and combines the results, suited to tasks where the sub-tasks cannot be predicted in advance. Plan-and-execute with a replanner is a single-threaded form of it. The same article advises finding the simplest solution that works and adding complexity only when it helps. Program 1 is the arithmetic behind "only when it helps": for a two-lookup task the plain loop is cheaper.

**Where the saving is not.** Three conditions erase it. *A long system prompt repeated in every step call*: the lab shows that with a 600-token system prompt plan-and-execute becomes cheaper than ReAct only from nine lookups, and at twelve it sends 9,227 tokens against 9,784. *Steps that depend on all earlier results*: then each step call re-reads what ReAct would have shown it. *Provider-side prompt caching*, where the repeated prefix of a ReAct history is billed at a reduced rate: that changes the cost arithmetic and I have not measured it here, so check your provider's pricing page for the current rules before choosing a design on token counts alone.

**Replanning is a decision.** Program 2 replans on a mismatch, and whether it should depends on the failure. A wrong tool or a bad argument can be replanned. A missing fact (the documents do not hold a price) can be replanned only into a different question or into a "cannot be answered" outcome; a replanner that keeps asking for the same missing fact is the loop of Lesson 07 with a bigger prompt, and `max_replans` is its guard. When a replan keeps the same failed step, count it as no progress and stop earlier.

**Checking against expectations.** The `expect` field is the cheapest useful verifier: a regular expression, a type, a number range. It cannot judge whether a summary is good (Lesson 12 on reflection covers model-based checks), but it catches the common failures at the price of a line each: an empty result, an error string, a result for the wrong entity, a number outside a plausible range.

---

## 7. Hands-On Lab: Find the Crossover, Cap the Repairs, Keep the Work

**Goal.** Find the number of steps at which plan-and-execute becomes cheaper than ReAct as the system prompt grows, see that `max_replans` bounds the damage of a replanner that never learns, and measure what keeping finished steps saves as the failing step moves later.

**Setup.** The standard library, Program 1 saved as `arch.py` and Program 2 saved as `replan.py`.

```python
# Lab for Lesson 09: three experiments on Program 1 (saved as arch.py) and Program 2 (saved as replan.py).
import arch, replan
from replan import Step, run_plan, planner, replanner, stubborn

print("Step 1: where plan_exec becomes cheaper than react, for system prompts of different sizes (n = number of lookups)")
for sys_tokens in (30, 150, 600):
    arch.SYS = "x" * (sys_tokens * 4)                                   # the fixed instructions every call carries, in estimated tokens
    first = next((n for n in range(1, 13) if sum(arch.tok(p) for p, _ in arch.plan_exec(n)) < sum(arch.tok(p) for p, _ in arch.react(n))), None)
    r12, p12, w12 = (sum(arch.tok(p) for p, _ in f(12)) for f in (arch.react, arch.plan_exec, arch.rewoo))
    print(f"  system prompt {sys_tokens:>3} tokens: plan_exec cheaper from n={first}; at n=12 prompt tokens react {r12:,}, plan_exec {p12:,}, rewoo {w12:,}")

print("\nStep 2: max_replans against a replanner that keeps failing")
for m in (0, 1, 2, 5):
    r = run_plan("hourly total", planner, stubborn, max_replans=m)
    print(f"  max_replans={m}: status={r['status']}, planner_calls={r['planner_calls']}, tool_calls={r['tool_calls']}")

print("\nStep 3: keep finished steps or start over, as the failing step moves later in a 6-step plan")
def six(fail_at):
    def plan(task): return [Step(f"t{i}", "search", {"query": "pro plan requests per minute" if i != fail_at else "premium tier cost"}, r"600 requests") for i in range(1, 7)]
    def fix(task, done, failed, got, remaining, n): return [Step(failed.id, "search", {"query": "pro plan requests per minute"}, r"600 requests"), *remaining[1:]]
    return plan, fix
for fail_at in (1, 3, 6):
    plan, fix = six(fail_at)
    keep = run_plan("x", plan, fix, keep_done=True); redo = run_plan("x", plan, fix, keep_done=False)
    print(f"  step {fail_at} fails: keep finished steps -> {keep['tool_calls']} tool calls; throw them away -> {redo['tool_calls']} tool calls")

print("\nPredict check: every lookup result gets 70 more characters (n = number of lookups)")
arch.SYS = "You are an agent. Tools: lookup(name) returns a fact, calc(expression) returns a number. Reply with one JSON action or the final answer."
base = arch.lookup
for label, f in (("normal results", base), ("longer results", lambda i: base(i) + " Details: " + "word " * 12)):
    arch.lookup = f
    for n in (4, 12):
        r, p, w = (sum(arch.tok(x) for x, _ in g(n)) for g in (arch.react, arch.plan_exec, arch.rewoo))
        print(f"  {label:<15} n={n:>2}: react {r:>5,}  plan_exec {p:>5,}  rewoo {w:>5,}  react/plan_exec = {r / p:.2f}")
```

**Output:**

```text
Step 1: where plan_exec becomes cheaper than react, for system prompts of different sizes (n = number of lookups)
  system prompt  30 tokens: plan_exec cheaper from n=2; at n=12 prompt tokens react 1,804, plan_exec 677, rewoo 262
  system prompt 150 tokens: plan_exec cheaper from n=4; at n=12 prompt tokens react 3,484, plan_exec 2,477, rewoo 502
  system prompt 600 tokens: plan_exec cheaper from n=9; at n=12 prompt tokens react 9,784, plan_exec 9,227, rewoo 1,402

Step 2: max_replans against a replanner that keeps failing
  max_replans=0: status=gave_up, planner_calls=1, tool_calls=2
  max_replans=1: status=gave_up, planner_calls=2, tool_calls=3
  max_replans=2: status=gave_up, planner_calls=3, tool_calls=4
  max_replans=5: status=gave_up, planner_calls=6, tool_calls=7

Step 3: keep finished steps or start over, as the failing step moves later in a 6-step plan
  step 1 fails: keep finished steps -> 7 tool calls; throw them away -> 7 tool calls
  step 3 fails: keep finished steps -> 7 tool calls; throw them away -> 9 tool calls
  step 6 fails: keep finished steps -> 7 tool calls; throw them away -> 12 tool calls

Predict check: every lookup result gets 70 more characters (n = number of lookups)
  normal results  n= 4: react   464  plan_exec   333  rewoo   153  react/plan_exec = 1.39
  normal results  n=12: react 1,860  plan_exec   737  rewoo   270  react/plan_exec = 2.52
  longer results  n= 4: react   709  plan_exec   473  rewoo   223  react/plan_exec = 1.50
  longer results  n=12: react 3,435  plan_exec 1,157  rewoo   480  react/plan_exec = 2.97
```

### Step 1: where plan-and-execute starts to pay

With a 30-token system prompt plan-and-execute is cheaper from 2 lookups, with 150 tokens from 4, and with 600 tokens from 9. **Reading.** Every step call of plan-and-execute carries the full system prompt, so a long fixed prompt is paid once per step instead of once per ReAct call. The design only wins if step calls are given a shorter prompt than the planner (a role line and the step, not the whole instruction set), and ReWOO, with two calls, is insensitive to it (262, 502 and 1,402 tokens at n = 12).

### Step 2: the cap on repairs

With a replanner that keeps proposing a bad query, `max_replans` of 0, 1, 2 and 5 gives 2, 3, 4 and 7 tool calls and 1, 2, 3 and 6 planner calls, and every run ends in `gave_up`. **Reading.** The damage of a replanner that never learns is exactly proportional to the cap, which is the point of having one. Pick the cap from how often a second plan succeeds when the first fails, which you can measure; if the third replan almost never works, set it to two.

### Step 3: what keeping finished steps saves

In a six-step plan where the failing step is the first, third or sixth: keeping the finished steps costs 7 tool calls each time (the six steps plus the failed attempt), and throwing them away costs 7, 9 and 12. **Reading.** The later the failure, the more work is repeated by a replanner that starts over: 5 repeated calls when step 6 fails. In real runs a repeated step also repeats its side effects (a write, a message), which is a correctness problem as well as a cost, and the reason a replanner should receive the list of finished steps rather than be asked to plan from the goal again.

### Change one thing and predict

In Program 1, make every lookup result 70 characters longer (about 18 more estimated tokens each). **Predict** whether the ratio of ReAct to plan-and-execute prompt tokens at n = 12 gets larger, smaller or stays the same.

<details>
<summary>Answer</summary>

It gets larger: 2.52 before and 2.97 after (the last lines of the lab output). ReAct sends each observation again in every later call, about n times in total for n lookups, while plan-and-execute sends each result about twice (to the `calc` step and to the solver). Longer observations therefore cost ReAct more than plan-and-execute, and the gap widens as results get larger. At n = 4 the ratio moves from 1.39 to 1.50. The saving is real when the results are big; for tiny results most of the prompt is the fixed system prompt, which both designs repeat.
</details>

### Step 4: read your own model's plans

Run the comparison of Section 5 on a question of your own, print the plan the model wrote, and read the answer next to the results of each step. Is the plan one you would have written? If the answer is wrong, which step produced the wrong result, and would an `expect` regex on that step have caught it?

### Stretch

Add an `expect` to Program 2 for the final step that rejects an answer outside a plausible range (for example, requests per hour between 1,000 and 10,000,000), and make the replanner receive the rejected number. Then write the test that fails if a finished step is ever run twice with `keep_done=True`. No solution is given.

### What you should have noticed

Plan-and-execute makes more calls than ReAct and wins only through smaller prompts. The saving needs short step prompts and results that are bigger than the system prompt. A check per step and a cap on repairs are what turn a plan into something that can fail safely, and finished steps must be kept when a plan is repaired.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The planner is fine but the replanner keeps producing the same plan.</b></summary>

**Situation.** A step fails, the run replans, the new plan has the same failing step with the same arguments, and the run repeats until the cap.

**Question.** What do you add to the replanner's contract, and what do you measure?

**Answer.** Give the replanner the failed step, what it returned and the list of arguments already tried, and say in the prompt that a repeated call is not allowed. In code, compare the new plan's first step with the failed one and count an identical step as no progress: stop at once instead of spending the remaining repairs. Measure, per failure type, the share of replans that fixed the run. If it is near zero for one type (a missing fact, say), end those runs with an explicit "cannot be answered from the sources" instead of replanning.
</details>

<details>
<summary><b>Checkpoint 2: Plan-and-execute costs more than the ReAct agent it replaced.</b></summary>

**Situation.** After the change the average prompt tokens per request went up, not down.

**Question.** What do you check first?

**Answer.** The prompt of one step call: if it still carries the full planner instructions and every earlier result, the design saves nothing (Step 1 of the lab). Then compare the distribution of the number of steps: for tasks of one or two lookups ReAct is cheaper (the first rows of Program 1), so route short tasks to the loop and long ones to the planner. Count the planner and solver calls too, since they are overhead that every request pays.
</details>

<details>
<summary><b>Checkpoint 3: A replan reruns a step that sent a message.</b></summary>

**Situation.** A step late in the plan failed; the replan ran, and a step that had already sent a notification ran again.

**Question.** Which two properties of the runner would have prevented it?

**Answer.** The runner must keep finished steps and pass them to the replanner as done (Program 2's `keep_done=True`; variant B of Program 2 shows what happens without it), and steps with side effects must carry an idempotency key as in Lesson 06, so that a repeated step is a no-op rather than a second message. Add a test that fails if a finished step id appears twice in the execution log of a replanned run.
</details>

---

## Key takeaways

- **Why does plan-and-execute make more calls than ReAct?** It adds a planner call and a solver call: n + 3 calls for n lookups against n + 2 for ReAct in Program 1; the saving is in the size of each prompt, not the number of calls.
- **When is plan-and-execute cheaper than ReAct?** When tasks have enough steps that ReAct's repeated history outweighs the extra calls and the step prompts are short: with a 34-token system prompt it was cheaper from 2 lookups and sent 737 tokens against 1,860 at 12 lookups, and with a 600-token system prompt only from 9.
- **What does ReWOO change?** The plan names its tool calls with placeholders for results, tools run without a model, and a solver reads the evidence, so two model calls cover any n, but it cannot react to a result and so needs a foreseeable sequence of calls.
- **What did the ReWOO paper measure?** On HotpotQA in one setup, ReAct 40.8 accuracy at 9,795 tokens against ReWOO 42.4 at 1,986, and under forced tool failure ReAct fell to 0 while ReWOO fell by 29.2 points; these are one paper's numbers, not constants of the designs.
- **What makes a plan checkable at run time?** A per-step expectation that code can test (a regex, a type, a range), run after every step, so a bad result is caught at the step that produced it.
- **What must a replanner keep?** The finished steps: starting over in a six-step plan cost 5 repeated tool calls when step 6 failed, and repeats any side effects.
- **Why cap the number of replans?** Because a replanner that does not learn costs in proportion to the cap, and a run must end in a state the caller can tell apart (`ok`, `gave_up`, `no_plan`).
- **Does a real small model plan well?** The numbers of Section 5 are the answer for this machine and these six questions; read them before choosing a design for a model of that size.

## Glossary: terms in one line

- **plan-and-execute**: a design with a planner call that writes the steps, an executor that runs them, and a solver that writes the answer.
- **ReWOO**: reasoning without observation: a plan that names its tool calls with evidence placeholders, run without a model in between.
- **replanner**: the model call that writes a new list of steps for what remains after a step has failed.
- **expectation**: a test on a step's result (regular expression, type or range) that decides whether the step succeeded.
- **evidence variable**: a placeholder such as `#E2` that stands for the result of an earlier tool call in a ReWOO plan.
- **solver**: the final call that reads the question and the results and writes the answer.
- **prompt redundancy**: the repeated sending of earlier steps in every later call of a loop.
- **max_replans**: the cap on how many times a run may repair its plan before giving up.
- **keep_done**: the runner option that preserves the results of finished steps across a replan.
- **gave_up**: the outcome of a run that ran out of repairs; it names the failed step and what it returned.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-27.

- [ReWOO: Decoupling Reasoning from Observations for Efficient Augmented Language Models (Xu et al., 2023)](https://arxiv.org/abs/2305.18323) - the token equations, the HotpotQA numbers and the tool-failure table quoted in Section 6.
- [Plan-and-Solve Prompting: Improving Zero-Shot Chain-of-Thought Reasoning by Large Language Models (Wang et al., 2023)](https://arxiv.org/abs/2305.04091) - plan then carry out the subtasks, ten datasets, GPT-3.
- [Building effective agents (Anthropic)](https://www.anthropic.com/engineering/building-effective-agents) - orchestrator-workers and the advice to add complexity only when it helps.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) and [Qwen/Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) - the models of Section 5.
- Related lessons: [Lesson 08: Planning, task decomposition](../08-planning-task-decomposition/README.md), [Lesson 07: The agent loop, termination and limits](../07-the-agent-loop-termination-and-limits/README.md) and [Lesson 06: Tool execution and error handling](../06-tool-execution-and-error-handling/README.md).

---

## Next

Continue to **[10-memory-short-term-and-scratchpad](../10-memory-short-term-and-scratchpad/README.md)**: once an agent runs for many steps, what stays in the message list, what is dropped, and what is written down outside it.
