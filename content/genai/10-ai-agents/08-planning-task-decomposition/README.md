# Planning: Task Decomposition

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Planning:**
> **A plan is data, so write it as data, check it as data, and only then spend model calls running it.** A plan that lives in free text ("first I will look up the limits, then...") cannot be checked, scheduled or resumed. A plan that is a list of tasks with ids, tools and dependencies can be validated in microseconds (valid JSON, known tools, no missing or circular dependencies, a sane size), sorted into waves of tasks that can run together, and measured (the longest chain sets the fastest possible time). The model proposes the plan; the code decides whether it is a plan.

---

After this lesson you can represent an agent's plan as a small graph of tasks, write the validator that rejects the plans a model typically gets wrong (not JSON, missing fields, an unknown tool, a dependency that does not exist, a cycle, a goal that uses a result it does not wait for, too many tasks), schedule a valid plan into waves and find its critical path, reason about how fine a plan should be with a cost model whose assumptions are on its first lines, and say what a real small model (Qwen2.5-0.5B-Instruct and 1.5B on this machine's CPU) does when asked to write such a plan. No keys, no paid calls: the planner in the first half is a set of hand-written plans, the second half reports real model runs as they came out.

## 1. The question this lesson answers

How do you turn a goal such as "compare the Pro and Enterprise limits and write a note" into sub-tasks an agent can run, in what order they may run, how many there should be, and how do you know the plan is sound before the first model call is spent on step 1? The ReAct loop of the earlier lessons decides one step at a time and never writes the whole path down. Planning writes it down first. That buys three things (a plan can be checked before it runs, independent steps can run together, and a person can read it), and costs two: the plan can be wrong in ways only running it will show, and writing it is itself a model call. This lesson is about the first half of that trade, the plan as an object; Lesson 09 runs it and repairs it.

---

## 2. Visual Mental Models: Goal, Graph, Schedule

### From goal to schedule

```mermaid
flowchart TD
    G["Goal in plain words"] -- "model writes" --> P["Plan: tasks with ids, tools, depends_on"]
    P -- "code checks" --> V{"Valid?"}
    V -- "no: error sentences" --> R["Back to the planner once or twice"]
    V -- "yes" --> S["Schedule: waves and critical path"]
    R --> P
```

The model is only in the first box. Everything after is ordinary code, and the arrow back from "not valid" carries the validator's error sentences, which are written to be read by a model (the same idea as the tool errors of Lesson 06).

### A plan is a graph

```mermaid
flowchart TD
    t1["t1 search: Pro limit"] --> t4["t4 calc: compare"]
    t2["t2 search: Enterprise limit"] --> t4
    t3["t3 search: refund window"] --> t6["t6 read_file: refund text"]
    t4 --> t5["t5 write_note: summary"]
    t6 --> t5
    t3 --> t5
```

Tasks t1, t2 and t3 need nothing from each other and can run together. t4 needs t1 and t2, t6 needs t3, and t5 needs t3, t4 and t6. This is the plan that Program 1 accepts. The arrows are the `depends_on` lists; there is no other state.

### How fine should the plan be?

```mermaid
flowchart TD
    C["Too coarse: one task, do everything"] --> C1["No check inside, a failure redoes everything"]
    F["Too fine: one task per tiny action"] --> F1["Every task re-reads its goal and inputs"]
    M["In between"] --> M1["Each task: one tool, one checkable result"]
```

A task is the right size when it uses one tool, produces a result that a few lines of code can check, and costs more to merge with its neighbour than to keep apart. Program 2 turns that sentence into a cost model with assumptions you can change.

---

## 3. Worked Example: Reading a Schedule

> [!NOTE]
> **A constructed scenario, not a real incident.** The tasks, tools and durations below are made up for the lesson. The schedule arithmetic is computed (Program 1 prints it).

The plan of the second diagram has six tasks with these durations: t1 4 s, t2 6 s, t3 3 s, t4 1 s, t5 5 s, t6 7 s. Three numbers describe how fast it can run.

**One at a time:** 4 + 6 + 3 + 1 + 5 + 7 = **26 s**.

**Wave by wave.** Kahn's algorithm sorts the tasks into waves: a task is ready when all its dependencies are done. Wave 1 is t1, t2, t3 (no dependencies). Wave 2 is t4 (needs t1 and t2) and t6 (needs t3). Wave 3 is t5. If every wave waits for its slowest task, the time is max(4, 6, 3) + max(1, 7) + 5 = 6 + 7 + 5 = **18 s**.

**The critical path.** The fastest possible time with unlimited parallelism is the longest chain by duration. t3 then t6 then t5 takes 3 + 7 + 5 = **15 s**, and the chain t2, t4, t5 takes 6 + 1 + 5 = 12 s, so the critical path is t3, t6, t5. It is shorter than the wave-by-wave time because t6 does not have to wait for t2: it can start the moment t3 ends (at second 3), while the wave schedule starts it at second 6. The 3 s difference is the cost of the barrier between waves.

Two practical readings. First, only tasks on the critical path make the plan faster if they are made faster: halving t4 (1 s) changes nothing, and shortening t6 from 7 s to 2 s moves the critical path to t2, t4, t5 and the total to 12 s (the lab shows this). Second, the 26 s versus 15 s gap is the most that parallel execution can buy here, and it is only available because the plan states its dependencies. A plan written as a numbered list has no such information.

<!-- play: genai-agent-plan -->

---

## 4. Runnable Python Example: Validate a Plan, Then Schedule It

Both programs use only the standard library, so the Run button works. There is no model in this section: the plans are **written by hand** to trigger each check, which is the point, because a validator has to be tested on the plans a model might write before a model writes them.

### Program 1: `validate`, `topo_levels` and `critical_path`

The checks are listed in the order the code runs them. Errors are collected, not raised one at a time, so a model that gets two things wrong is told about both in one message.

```python
# Program 1: a plan is data, so check it like data. Validate a plan (JSON, fields, ids, dependencies, cycles, tools, size),
# then schedule it: waves of tasks that can run together, and the critical path. The plans are written by hand to hit each check.
import json, re
from collections import deque

TOOLS = {"search", "calc", "read_file", "write_note"}
MAX_TASKS = 8

def validate(text):
    """Return (plan, errors). Errors are short sentences a planner (or a model) can act on."""
    try: plan = json.loads(text)
    except json.JSONDecodeError as e: return None, [f"not valid JSON ({e.msg} at position {e.pos})"]
    tasks = plan.get("tasks") if isinstance(plan, dict) else None
    if not isinstance(tasks, list) or not tasks: return None, ['top level must be {"tasks": [ ... ]} with at least one task']
    errors, ids = [], []
    for i, t in enumerate(tasks):
        if not isinstance(t, dict): errors.append(f"task {i} is not an object"); continue
        for k in ("id", "goal", "tool", "depends_on"):
            if k not in t: errors.append(f"task {i} is missing '{k}'")
        if "id" in t: ids.append(t["id"])
        if t.get("tool") not in TOOLS and "tool" in t: errors.append(f"task {t.get('id', i)} uses unknown tool {t['tool']!r} (allowed: {sorted(TOOLS)})")
        if not isinstance(t.get("depends_on", []), list): errors.append(f"task {t.get('id', i)}: depends_on must be a list")
    if len(set(ids)) != len(ids): errors.append(f"duplicate ids: {sorted({i for i in ids if ids.count(i) > 1})}")
    if len(tasks) > MAX_TASKS: errors.append(f"{len(tasks)} tasks is more than the limit of {MAX_TASKS}")
    known = set(ids)
    for t in tasks:
        if isinstance(t, dict) and isinstance(t.get("depends_on"), list):
            for d in t["depends_on"]:
                if d not in known: errors.append(f"task {t.get('id')} depends on {d!r}, which does not exist")
                if d == t.get("id"): errors.append(f"task {d} depends on itself")
    for t in tasks:                                               # a goal that uses another task's result must wait for it
        if isinstance(t, dict) and isinstance(t.get("goal"), str) and isinstance(t.get("depends_on"), list):
            for m in sorted(set(re.findall(r"\bt\d+\b", t["goal"])) - {t.get("id")} - set(t["depends_on"])):
                if m in known: errors.append(f"task {t['id']} mentions {m} in its goal but does not list it in depends_on")
    if not errors:
        order = topo_levels(tasks)
        if order is None: errors.append("the dependencies contain a cycle, so no task order exists")
    return (plan if not errors else None), errors

def topo_levels(tasks):
    """Kahn's algorithm. Returns a list of waves (lists of ids), or None if there is a cycle."""
    deps = {t["id"]: set(t["depends_on"]) for t in tasks}
    waves, done = [], set()
    while deps:
        ready = sorted(i for i, d in deps.items() if d <= done)
        if not ready: return None
        waves.append(ready); done |= set(ready)
        for i in ready: del deps[i]
    return waves

def critical_path(tasks, seconds):
    """Longest chain by duration: the fastest the plan can finish with unlimited parallelism."""
    by_id = {t["id"]: t for t in tasks}; finish = {}
    for wave in topo_levels(tasks):
        for i in wave: finish[i] = seconds[i] + max((finish[d] for d in by_id[i]["depends_on"]), default=0)
    end = max(finish, key=finish.get); path = [end]
    while by_id[path[-1]]["depends_on"]: path.append(max(by_id[path[-1]]["depends_on"], key=lambda d: finish[d]))
    return finish[end], path[::-1]

def T(id, goal, tool, deps): return {"id": id, "goal": goal, "tool": tool, "depends_on": deps}
good = {"tasks": [T("t1", "find the Pro plan limit", "search", []), T("t2", "find the Enterprise plan limit", "search", []),
                  T("t3", "find the refund window", "search", []), T("t4", "compare the two limits", "calc", ["t1", "t2"]),
                  T("t5", "write the summary", "write_note", ["t3", "t4", "t6"]),
                  T("t6", "read the refund policy text", "read_file", ["t3"])]}
PLANS = {
 "valid plan": json.dumps(good),
 "prose, not JSON": "First search for the limits, then compare them.",
 "trailing comma": '{"tasks": [{"id": "t1", "goal": "x", "tool": "search", "depends_on": [],}]}',
 "missing fields": json.dumps({"tasks": [{"id": "t1", "goal": "find the limit"}]}),
 "unknown tool": json.dumps({"tasks": [T("t1", "email the customer", "send_email", [])]}),
 "dangling dependency": json.dumps({"tasks": [T("t1", "find a", "search", []), T("t2", "use a", "calc", ["t9"])]}),
 "duplicate ids": json.dumps({"tasks": [T("t1", "a", "search", []), T("t1", "b", "search", [])]}),
 "uses a result without waiting": json.dumps({"tasks": [T("t1", "find the Pro limit", "search", []), T("t2", "multiply the number from t1 by 60", "calc", [])]}),
 "cycle": json.dumps({"tasks": [T("t1", "a", "search", ["t3"]), T("t2", "b", "calc", ["t1"]), T("t3", "c", "calc", ["t2"])]}),
 "too many tasks": json.dumps({"tasks": [T(f"t{i}", "step", "search", []) for i in range(10)]}),
}
if __name__ == "__main__":
    for name, text in PLANS.items():
        plan, errors = validate(text)
        print(f"{name:<30} {'ACCEPTED' if plan else 'REJECTED'}  {'; '.join(errors)}")

    plan, _ = validate(PLANS["valid plan"]); tasks = plan["tasks"]
    seconds = {"t1": 4.0, "t2": 6.0, "t3": 3.0, "t4": 1.0, "t5": 5.0, "t6": 7.0}
    waves = topo_levels(tasks)
    print("\nwaves (each wave can run together):", waves)
    length, path = critical_path(tasks, seconds)
    print(f"one at a time: {sum(seconds.values()):.0f} s; wave by wave: {sum(max(seconds[i] for i in w) for w in waves):.0f} s; critical path: {length:.0f} s via {' -> '.join(path)}")
    print("wave by wave waits for the slowest task of each wave; the critical path lets t6 start as soon as t3 is done")
```

**Output:**

```text
valid plan                     ACCEPTED  
prose, not JSON                REJECTED  not valid JSON (Expecting value at position 0)
trailing comma                 REJECTED  not valid JSON (Illegal trailing comma before end of object at position 71)
missing fields                 REJECTED  task 0 is missing 'tool'; task 0 is missing 'depends_on'
unknown tool                   REJECTED  task t1 uses unknown tool 'send_email' (allowed: ['calc', 'read_file', 'search', 'write_note'])
dangling dependency            REJECTED  task t2 depends on 't9', which does not exist
duplicate ids                  REJECTED  duplicate ids: ['t1']
uses a result without waiting  REJECTED  task t2 mentions t1 in its goal but does not list it in depends_on
cycle                          REJECTED  the dependencies contain a cycle, so no task order exists
too many tasks                 REJECTED  10 tasks is more than the limit of 8

waves (each wave can run together): [['t1', 't2', 't3'], ['t4', 't6'], ['t5']]
one at a time: 26 s; wave by wave: 18 s; critical path: 15 s via t3 -> t6 -> t5
wave by wave waits for the slowest task of each wave; the critical path lets t6 start as soon as t3 is done
```

Read the first block as a table of what the validator catches. A reply in prose and a reply with a trailing comma fail at the JSON parser, and the messages name the position. A task with no `tool` and no `depends_on` is reported once per missing field. An unknown tool lists the allowed ones, because the next sentence a model needs is the list. A dangling dependency and a duplicate id name the offender. The new check, **uses a result without waiting**, catches a plan that says "multiply the number from t1 by 60" but does not list `t1` in `depends_on`: run in parallel, `t2` would multiply a number that does not exist yet, and nothing else in the plan would look wrong. The cycle check is last because it only makes sense on a well-formed graph; `topo_levels` is Kahn's algorithm, and a cycle is exactly the case in which no task is ready while some remain. The size limit (8) is a policy, not a law, and Section 6 says how to choose it.

The second block is the schedule of Section 3: the waves, the three timings (26 s, 18 s, 15 s) and the critical path `t3 -> t6 -> t5`.

### Program 2: how many pieces? A cost model with its assumptions on top

The program is a **constructed model**, not a measurement. Its assumptions are on its first lines: 24 units of work; each sub-task re-reads its goal and inputs (a handoff of 150 tokens) and then does 40 tokens of work per unit; a sub-task of $u$ units fails with probability $0.01 + 0.0008 u^2$, so big pieces fail faster than linearly; a failed sub-task is run once more.

```python
# Program 2: how fine should a plan be? A constructed cost model with every assumption on the first lines.
# W = 24 units of work. Each sub-task re-reads its goal and its inputs (H = 150 tokens of handoff) and then does its share of the work (40 tokens per unit).
# A sub-task of u units fails with probability q(u) = 0.01 + 0.0008 * u**2 (bigger pieces go wrong more often, and faster than linearly: an assumption, not a measurement)
# and a failed sub-task is run once more. We compare plans with k equal pieces.
W, H, PER_UNIT = 24, 150, 40
def q(u): return 0.01 + 0.0008 * u ** 2

print(f"{'pieces k':>8}{'units each':>11}{'fail prob':>10}{'tokens, no failures':>20}{'expected tokens':>16}{'P(no retry)':>12}{'work redone per failure':>25}")
rows = []
for k in (1, 2, 3, 4, 6, 8, 12, 24):
    u = W / k
    base = k * (H + PER_UNIT * u)
    expected = k * (H + PER_UNIT * u) * (1 + q(u))
    p_clean = (1 - q(u)) ** k
    rows.append((expected, k))
    print(f"{k:>8}{u:>11.1f}{q(u):>10.3f}{base:>20,.0f}{expected:>16,.0f}{p_clean:>12.3f}{PER_UNIT * u + H:>25,.0f}")
print("\ncheapest in expectation: k =", min(rows)[1], "with", f"{min(rows)[0]:,.0f}", "tokens")
```

**Output:**

```text
pieces k units each fail prob tokens, no failures expected tokens P(no retry)  work redone per failure
       1       24.0     0.471               1,110           1,633       0.529                    1,110
       2       12.0     0.125               1,260           1,418       0.765                      630
       3        8.0     0.061               1,410           1,496       0.827                      470
       4        6.0     0.039               1,560           1,621       0.854                      390
       6        4.0     0.023               1,860           1,902       0.871                      310
       8        3.0     0.017               2,160           2,197       0.870                      270
      12        2.0     0.013               2,760           2,796       0.853                      230
      24        1.0     0.011               4,560           4,609       0.771                      190

cheapest in expectation: k = 2 with 1,418 tokens
```

The table has two forces in it. The handoff cost is paid once per piece, so more pieces cost more tokens even when nothing fails (1,110 for one piece, 4,560 for 24). The failure term grows with the square of the piece size, so one big piece fails 47% of the time and costs 1,633 tokens in expectation, while two pieces of 12 units fail 12.5% of the time each and cost 1,418. The cheapest plan is two pieces; the probability that **no** retry is needed peaks at 6 pieces (0.871), and the work redone per failure keeps falling as pieces shrink (1,110 tokens redone with one piece, 190 with 24). Which of those three columns you minimise depends on the job: tokens, the chance of a clean run, or the damage of a failure. The model is a way to ask the question; the lab changes its handoff cost to show how the answer moves.

---

## 5. Practical CLI Workflows: What a Real Small Model Does With a Planning Prompt

These ran on this machine on 2026-12-27 with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1. The models are `Qwen/Qwen2.5-0.5B-Instruct` and `Qwen/Qwen2.5-1.5B-Instruct`. Save Program 1 as `plan.py`. The program gives the model a system prompt that states the JSON shape, the four tools and a three-task example, asks for a plan for each of 8 requests, and feeds the reply to `validate()`. Two settings: **greedy** (one plan per request) and **sampled** (temperature 0.8, top-p 0.95, two seeds, so 16 plans). For every plan that is rejected, the model is shown the validator's error sentences once ("That plan was rejected: ...") and asked for a corrected plan. Three numbers per setting: the raw reply parses as JSON; the plan passes `validate()` as first written (a code fence or a sentence around the JSON is tolerated by `extract`, which is why the first number can be lower than the second); and the plan passes after one repair round.

```python
# A real small model writes plans; Program 1's validate() checks them. Save Program 1 as plan.py.
# Counted: (1) the raw reply parses as JSON, (2) the plan passes every check of validate(), (3) it passes after ONE repair round
# in which the model is shown the validator's error sentences. "Valid" says nothing about whether the plan is a good one.
import json, re, sys, time, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from plan import validate

NAME = sys.argv[1] if len(sys.argv) > 1 else "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME); model = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
SYSTEM = ('You are a planner. Reply with ONLY a JSON object, no other text: {"tasks": [{"id": "t1", "goal": "...", "tool": "...", "depends_on": []}]}. '
          'Tools: search, calc, read_file, write_note. At most 6 tasks. depends_on lists the ids of tasks whose results are needed. '
          'Example for "Compare two limits": {"tasks": [{"id": "t1", "goal": "find limit A", "tool": "search", "depends_on": []}, '
          '{"id": "t2", "goal": "find limit B", "tool": "search", "depends_on": []}, {"id": "t3", "goal": "compare A and B", "tool": "calc", "depends_on": ["t1", "t2"]}]}')
TASKS = ["Compare the Pro and Enterprise rate limits and tell me which refund policy is longer.",
         "Find out how many requests per hour the Pro plan allows.",
         "Summarize the SLA credit rules and the refund window in a note.",
         "Read the changelog file, find the latest version, and write a note about it.",
         "Check whether 600 requests per minute for 8 hours is more than 250000 requests.",
         "Plan a customer reply about a failed webhook and a late invoice.",
         "Find the data retention period and the backup period, then add them.",
         "Look up the support hours and the severity 1 response time."]

def generate(messages, sample, seed):
    ids = tok(tok.apply_chat_template(messages, add_generation_prompt=True, tokenize=False), return_tensors="pt")
    torch.manual_seed(seed)
    with torch.no_grad(): out = model.generate(**ids, max_new_tokens=260, do_sample=sample, temperature=0.8 if sample else None, top_p=0.95 if sample else None, top_k=None)
    return tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()

def extract(reply):                       # tolerate a code fence or a sentence around the JSON, and say so in the count
    m = re.search(r"\{.*\}", reply, re.S)
    return m.group(0) if m else reply

def attempt(task, sample, seed):
    messages = [{"role": "system", "content": SYSTEM}, {"role": "user", "content": task}]
    reply = generate(messages, sample, seed)
    try: json.loads(reply); raw = True
    except Exception: raw = False
    plan, errors = validate(extract(reply))
    repaired, shown = bool(plan), None
    if errors:
        messages += [{"role": "assistant", "content": reply}, {"role": "user", "content": "That plan was rejected: " + "; ".join(errors) + ". Reply with the corrected JSON only."}]
        plan2, errors2 = validate(extract(generate(messages, sample, seed)))
        repaired = bool(plan2); shown = errors
    return raw, bool(plan), repaired, shown, reply

print("model:", NAME)
for label, sample, seeds in (("greedy", False, [0]), ("sampled, temperature 0.8", True, [1, 2])):
    n = raw = ok = fixed = 0; t0 = time.time(); kinds = {}; sizes = []
    for seed in seeds:
        for task in TASKS:
            r, v, f, errs, reply = attempt(task, sample, seed); n += 1; raw += r; ok += v; fixed += f; sizes.append(len(tok(reply)['input_ids']))
            if errs: kinds[re.sub(r"'[^']*'|\d+", "_", errs[0])[:60]] = kinds.get(re.sub(r"'[^']*'|\d+", "_", errs[0])[:60], 0) + 1
            if label == "greedy" and task == TASKS[0]: print("  plan for task 1 (greedy):", extract(reply)[:420])
    print(f"{label}: {n} plans | raw reply is JSON: {raw} | passes validate(): {ok} | passes after one repair round: {fixed} | reply length mean {sum(sizes)/len(sizes):.0f}, max {max(sizes)} tokens ({time.time()-t0:.0f} s)")
    for k, v in sorted(kinds.items(), key=lambda kv: -kv[1]): print(f"    first error, {v}x: {k}")
```

The 0.5B model:

```text
model: Qwen/Qwen2.5-0.5B-Instruct
  plan for task 1 (greedy): {"tasks": [{"id": "t1", "goal": "Compare Pro and Enterprise rate limits", "tool": "read_file", "depends_on": []}, {"id": "t2", "goal": "Find which refund policy is longer", "tool": "calc", "depends_on": ["t1"]}]}
greedy: 8 plans | raw reply is JSON: 7 | passes validate(): 5 | passes after one repair round: 5 | reply length mean 74, max 119 tokens (177 s)
    first error, 3x: top level must be {"tasks": [ ... ]} with at least one task
sampled, temperature 0.8: 16 plans | raw reply is JSON: 12 | passes validate(): 9 | passes after one repair round: 11 | reply length mean 78, max 186 tokens (333 s)
    first error, 3x: top level must be {"tasks": [ ... ]} with at least one task
    first error, 2x: task _ is missing _
    first error, 1x: not valid JSON (Invalid control character at at position _)
    first error, 1x: not valid JSON (Expecting value at position _)
```

The 1.5B model:

```text
model: Qwen/Qwen2.5-1.5B-Instruct
  plan for task 1 (greedy): {"tasks":[{"id":"t1","goal":"Find the Pro rate limit","tool":"search"},{"id":"t2","goal":"Find the Enterprise rate limit","tool":"search"},{"id":"t3","goal":"Compare the length of the Pro and Enterprise rate limits","tool":"calc","depends_on":["t1","t2"]}]}
greedy: 8 plans | raw reply is JSON: 5 | passes validate(): 5 | passes after one repair round: 5 | reply length mean 70, max 131 tokens (266 s)
    first error, 3x: task _ is missing _
sampled, temperature 0.8: 16 plans | raw reply is JSON: 15 | passes validate(): 12 | passes after one repair round: 13 | reply length mean 65, max 126 tokens (484 s)
    first error, 2x: task _ is missing _
    first error, 1x: top level must be {"tasks": [ ... ]} with at least one task
    first error, 1x: task t_ depends on _, which does not exist
```

**Reading the numbers.** The counts are small (8 greedy plans, 16 sampled plans per model, one machine, one prompt), so read them as an order of magnitude, not as a score. Seconds are wall-clock on a machine shared with other jobs.

- **0.5B, greedy:** 7 of 8 replies were JSON, 5 of 8 plans passed `validate()`, and one repair round changed nothing (still 5). The three rejected plans failed the same check: the top level was not `{"tasks": [...]}`. **Sampled:** 12 of 16 replies were JSON, 9 passed, and one repair round brought it to 11. The first errors were the top-level shape (3), a task with a missing field (2), an invalid control character in the text (1) and an unparseable reply (1).
- **1.5B, greedy:** 5 of 8 replies were JSON, 5 passed, and the repair round changed nothing. All three rejections were the same sentence, a task missing a field. **Sampled:** 15 of 16 replies were JSON, 12 passed, 13 after repair. The first errors were a missing field (2), the top-level shape (1) and a dependency on a task that does not exist (1).
- **Length:** replies were short, 65 to 78 tokens on average and at most 186, so the planner call itself is cheap; a plan costs a model call, not a long generation.

Three things follow. First, **the validator is doing real work even at these sizes**: between a quarter and a half of the plans from both models were rejected (3 of 8 greedy for each, 7 of 16 and 4 of 16 sampled), for reasons (a missing field, a wrong top level) that would have crashed an executor, and a repair round recovered only 0 of 3 greedy rejections for each model and 2 of 7 and 1 of 4 sampled ones. A repair round is worth having and is not a guarantee, which is why the plan fallback of Checkpoint 1 exists. Second, **valid is not good**. The first task asked to "compare the Pro and Enterprise rate limits and tell me which refund policy is longer". The 0.5B model's plan for it, which passed the validator, was two tasks: `t1` with the tool `read_file` to "compare Pro and Enterprise rate limits" and `t2` with the tool `calc` to "find which refund policy is longer", depending on `t1`. Both tools are wrong for their goals, the plan never searches for a limit and the dependency has no reason. The 1.5B model's plan (rejected, because `t1` and `t2` lacked `depends_on`) had sensible `search` tasks for the two limits and then a `calc` task to "compare the length of the Pro and Enterprise rate limits", and it dropped the refund half of the request altogether. Both are the failure the "What the validator cannot see" section describes, and no number in the table above measures it. Third, **the validator's messages are the repair prompt**: the model was shown exactly the sentences Program 1 prints, and where it recovered, it recovered from them.

---

## 6. Going Deeper: Decomposition in the Literature, and What the Validator Cannot See

All pages in this section were opened on 2026-12-27.

**Least-to-most prompting.** Zhou et al. (2022), *Least-to-Most Prompting Enables Complex Reasoning in Large Language Models*, describe two stages: break a problem into simpler subproblems, then solve them in order, each aided by the answers to the ones already solved. The abstract reports that on the SCAN benchmark, with the code-davinci-002 model, the method reaches at least 99% accuracy on all splits, including the length split, with 14 exemplars, where chain-of-thought prompting reaches 16%. That is a result about prompting a language model to *reason* through a decomposition inside one conversation, on one benchmark and one model; it does not say that an external plan with tools will beat a step-by-step agent, and it should not be read as a number for your task. What carries over is the structure: a decomposition is useful when each subproblem is simpler than the whole and later ones use earlier answers, which is the `depends_on` edge.

**Chains, orchestrators and transparency.** Anthropic's article *Building effective agents* distinguishes workflows, where "LLMs and tools are orchestrated through predefined code paths", from agents, where LLMs "dynamically direct their own processes and tool usage". Within workflows it lists prompt chaining, which decomposes a task into fixed steps where each call processes the previous output (with programmatic checks between steps if you want them), and orchestrator-workers, where a central model breaks the task down at run time and delegates the pieces, which suits cases where the subtasks cannot be predicted in advance. Its advice is to find the simplest solution that works and add complexity only when needed, and one of its three principles is to show the agent's planning steps explicitly. A plan that is data satisfies that principle for free: you can print it, log it and show it to the user.

**What the validator cannot see.** Program 1 checks that a plan is well formed. It does not check that the plan is a *good* one: that every sub-task is needed, that no sub-task is missing, that the tool chosen for a task is the right one, or that a task's goal is answerable. Those need either a second model as a reviewer (with all the cost and fallibility of a model) or a test set: write 20 goals with the plans you would accept, and measure how many of the model's plans cover the same sub-tasks. The numbers in Section 5 say how often the model produced a *valid* plan, which is the floor, not how often it produced a useful one.

**Choosing the size limit.** The limit of 8 in `MAX_TASKS` is not derived from anything. Two things should set it for a real system: the distribution of plan sizes for the goals you actually see (log it from day one), and the overhead per task from Program 2 (the handoff). A plan of 15 tasks for a goal that people solve in three is a symptom, usually a model that is splitting a single action into steps because the prompt's example did.

**Dependencies as the unit of reuse.** Because a task lists what it depends on, a failed task can be rerun with its results cached and its dependants invalidated, and a finished task is never run twice. A numbered list gives you only "start again from step $n$". Lesson 09 uses this when a step fails and the plan is repaired.

**Cost shape.** A plan costs one model call to write (the replies of Section 5 are a few hundred tokens each) and nothing to validate. Its benefit is not fewer tokens in general (Lesson 09 measures when it is cheaper than step-by-step), but control: you know the number of steps before running, and you can refuse an oversized or cyclic plan for free.

---

## 7. Hands-On Lab: Break the Validator, Move the Critical Path

**Goal.** Make the validator report two mistakes at once, move the critical path by changing one duration, and see how the best plan size moves with the handoff cost.

**Setup.** The standard library, Program 1 saved as `plan.py` and Program 2's cost model. The program below runs the three experiments; Step 4 uses the model program of Section 5.

```python
# Lab for Lesson 08: three experiments on Program 1 (saved as plan.py) and the cost model of Program 2.
import json
from plan import validate, topo_levels, critical_path, T

print("Step 1: two mistakes in one plan, are both reported?")
bad = json.dumps({"tasks": [T("t1", "a", "search", ["t1"]), T("t2", "b", "send_email", ["t7"])]})
print(" ", validate(bad)[1])

print("\nStep 2: the same plan, a different duration for t6")
plan, _ = validate(json.dumps({"tasks": [T("t1", "a", "search", []), T("t2", "b", "search", []), T("t3", "c", "search", []), T("t4", "d", "calc", ["t1", "t2"]),
                                         T("t5", "e", "write_note", ["t3", "t4", "t6"]), T("t6", "f", "read_file", ["t3"])]}))
for t6 in (7.0, 2.0):
    sec = {"t1": 4.0, "t2": 6.0, "t3": 3.0, "t4": 1.0, "t5": 5.0, "t6": t6}
    length, path = critical_path(plan["tasks"], sec)
    print(f"  t6 takes {t6:.0f} s: critical path {length:.0f} s via {' -> '.join(path)}")

print("\nStep 3: the cheapest number of pieces for different handoff costs H (model of Program 2)")
W, PER_UNIT = 24, 40
def best(H):
    q = lambda u: 0.01 + 0.0008 * u ** 2
    return min(((k * (H + PER_UNIT * W / k) * (1 + q(W / k)), k) for k in (1, 2, 3, 4, 6, 8, 12, 24)))
for H in (0, 50, 150, 300, 600, 1200):
    e, k = best(H); print(f"  H={H:>5}: cheapest k={k:>2} ({e:,.0f} expected tokens)")

print("\nPredict check: the same model with a LINEAR failure rate q(u) = 0.01 + 0.0008 * u and H = 150")
for k in (1, 2, 3, 4, 6, 8, 12, 24):
    u = W / k; q = 0.01 + 0.0008 * u
    print(f"  k={k:>2}: expected tokens {k * (150 + PER_UNIT * u) * (1 + q):>7,.0f}")
```

**Output:**

```text
Step 1: two mistakes in one plan, are both reported?
  ["task t2 uses unknown tool 'send_email' (allowed: ['calc', 'read_file', 'search', 'write_note'])", 'task t1 depends on itself', "task t2 depends on 't7', which does not exist"]

Step 2: the same plan, a different duration for t6
  t6 takes 7 s: critical path 15 s via t3 -> t6 -> t5
  t6 takes 2 s: critical path 12 s via t2 -> t4 -> t5

Step 3: the cheapest number of pieces for different handoff costs H (model of Program 2)
  H=    0: cheapest k=24 (970 expected tokens)
  H=   50: cheapest k= 3 (1,178 expected tokens)
  H=  150: cheapest k= 2 (1,418 expected tokens)
  H=  300: cheapest k= 2 (1,755 expected tokens)
  H=  600: cheapest k= 1 (2,294 expected tokens)
  H= 1200: cheapest k= 1 (3,177 expected tokens)

Predict check: the same model with a LINEAR failure rate q(u) = 0.01 + 0.0008 * u and H = 150
  k= 1: expected tokens   1,142
  k= 2: expected tokens   1,285
  k= 3: expected tokens   1,433
  k= 4: expected tokens   1,583
  k= 6: expected tokens   1,885
  k= 8: expected tokens   2,187
  k=12: expected tokens   2,792
  k=24: expected tokens   4,609
```

### Step 1: report every mistake, not the first

A plan with an unknown tool, a task that depends on itself and a dependency on `t7` gets three sentences back in one message. **Reading.** A model that is told one error per round needs three rounds; told all three, it can fix them together. Collecting errors is the cheapest way to shorten the repair loop of Section 5.

### Step 2: the critical path moves

With `t6` at 7 s the critical path is `t3 -> t6 -> t5` (15 s). Shorten `t6` to 2 s and it becomes `t2 -> t4 -> t5` (12 s). **Reading.** Speeding up a task that is off the critical path does nothing, and speeding up one that is on it helps only until another chain takes over.

### Step 3: the handoff cost decides the plan size

With no handoff cost the cheapest plan has 24 pieces, with 50 tokens it has 3, with 150 or 300 it has 2, and from 600 up it is a single piece. **Reading.** This is the whole argument against micro-steps: if every task has to re-read its goal and inputs, the overhead beats the benefit of smaller pieces, unless a failure is expensive.

### Change one thing and predict

In Program 2, change the failure model to `q(u) = 0.01 + 0.0008 * u` (linear in the piece size instead of quadratic) and keep `H = 150`. **Predict** which number of pieces is cheapest in expectation.

<details>
<summary>Answer</summary>

With the linear failure model the failure probability of one piece of 24 units is 0.01 + 0.0008 × 24 = 0.029, so the single big piece costs 1,110 × 1.029 = 1,142 tokens in expectation, which is cheaper than every other row, because each extra piece adds 150 tokens of handoff and removes almost no failure. The cheapest plan is **one piece** (the last lines of the lab output print the whole table: 1,142 tokens for one piece, 1,285 for two, 4,609 for 24). The interesting number in the quadratic model was never the handoff; it was how fast failures grow with size. If the model's failure rate grows slowly with the size of a task, splitting is a mistake in token terms (it can still be right for latency, through parallelism, or for checkability).
</details>

### Step 4: read your own model's plans

Run the model program of Section 5 and print the plan for a goal of your own. Draw its graph on paper. Does every dependency you can see in the goal's wording appear in `depends_on`? Does `validate()` accept a plan you consider wrong?

### Stretch

Add one more check to `validate()`: reject a plan in which the final task is not reachable from every other task (a "dangling" branch whose result is never used). Run it on the model plans from Step 4 and count how many have one. No solution is given.

### What you should have noticed

A validator is a list of cheap tests that each answer one question about the graph. Errors should be collected and written for the planner to read. The critical path, not the task count, sets the fastest time. And plan size is a trade between per-task overhead and the cost of failure, not a number to copy from a tutorial.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The planner sometimes returns a plan that cannot be run.</b></summary>

**Situation.** About one plan in ten arrives as text, with a cycle, or with a dependency on an id that does not exist.

**Question.** What do you put between the planner and the executor?

**Answer.** `validate()`, run on every plan, with its error sentences fed back to the planner for one or two repair rounds, and a fallback when they run out (a step-by-step loop, or a message to the user). Measure three numbers on a fixed set of goals, as Section 5 does: the raw reply parses, the plan validates, the plan validates after repair. If the repaired rate is still low, fix the prompt (the example plan in it matters) before adding rounds.
</details>

<details>
<summary><b>Checkpoint 2: Plans for simple goals have twelve steps.</b></summary>

**Situation.** A question that people answer with one lookup gets a twelve-task plan, and the run is slow and expensive.

**Question.** How do you find out whether the plan is too fine, and what do you change?

**Answer.** Log the number of tasks per plan and compare it with the number of tool calls a successful step-by-step run needed for the same goal. If plans are consistently several times longer, look at the planner's example (models copy the size of the example) and at the size limit. Use the cost model of Program 2 with your measured handoff cost to see where the optimum is, and merge adjacent tasks that use the same tool and cannot fail separately.
</details>

<details>
<summary><b>Checkpoint 3: Two tasks run together and one reads a file the other writes.</b></summary>

**Situation.** A plan runs in waves. One run in twenty gives a wrong answer, and only when two tasks happened to overlap in time.

**Question.** Which check would have caught it before the run?

**Answer.** The "uses a result without waiting" check of Program 1, extended to everything a task reads or writes: a task that mentions another task's id, or that reads a resource another task writes, must list it in `depends_on`. In the plan the validator accepts, any two tasks in the same wave must be independent. A race that depends on timing cannot be found by running the plan a few times, which is the argument for catching it in the validator.
</details>

---

## Key takeaways

- **Why write a plan as data?** Because a list of tasks with ids, tools and `depends_on` can be validated, scheduled, logged and resumed, which free text cannot.
- **What does a plan validator check?** Valid JSON, required fields, known tools, unique ids, existing dependencies, no goal that uses a result it does not wait for, a size limit, and no cycle; it collects all errors so the planner can fix them in one round.
- **How are waves and the critical path different?** Waves wait for the slowest task of each level (18 s in the example), while the critical path is the longest chain by duration (15 s), the fastest possible time with unlimited parallelism.
- **Which tasks are worth speeding up?** Only those on the critical path: shortening t6 from 7 s to 2 s moved the critical path and cut the total from 15 s to 12 s, while shortening a task off the path changed nothing.
- **How fine should a plan be?** It depends on the handoff cost per task and on how fast failures grow with task size: in the constructed model the cheapest plan was 2 pieces at a 150-token handoff and a single piece from 600 tokens.
- **Does a valid plan mean a good plan?** No: the validator checks form, not whether every needed sub-task is present, so measure plan quality against plans you would accept.
- **What did least-to-most prompting show?** On SCAN with code-davinci-002, at least 99% accuracy with 14 exemplars against 16% for chain-of-thought, a result about prompting a model to reason through a decomposition, not about tool-using agents.
- **When should the planner be asked again?** When validation fails, with the error sentences in the prompt, for one or two rounds, then fall back to something that does not need a plan.

## Glossary: terms in one line

- **plan**: the list of tasks, each with an id, a goal, a tool and the ids it depends on.
- **decomposition**: splitting a goal into sub-tasks that are simpler than the whole.
- **DAG**: a directed graph with no cycle, the shape a valid plan must have.
- **dependency**: a task that must finish before another may start, written in `depends_on`.
- **Kahn's algorithm**: repeatedly take the tasks whose dependencies are done; if none is ready while some remain, there is a cycle.
- **wave**: a set of tasks that are all ready together and can run in parallel.
- **critical path**: the longest chain of dependent tasks by duration, which fixes the fastest finish time.
- **handoff cost**: the tokens a task spends re-reading its goal and inputs before doing its work.
- **granularity**: how big each task of a plan is.
- **repair round**: sending the planner the validator's error sentences and asking for a corrected plan.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-27.

- [Least-to-Most Prompting Enables Complex Reasoning in Large Language Models (Zhou et al., 2022)](https://arxiv.org/abs/2205.10625) - the two-stage decomposition and the SCAN result in the abstract.
- [Building effective agents (Anthropic)](https://www.anthropic.com/engineering/building-effective-agents) - workflows and agents, prompt chaining, orchestrator-workers and the transparency principle.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) and [Qwen/Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) - the models of Section 5.
- Related lessons: [Lesson 04: Tools, definition and schemas](../04-tools-definition-and-schemas/README.md), [Lesson 07: The agent loop, termination and limits](../07-the-agent-loop-termination-and-limits/README.md) and [Lesson 06: Tool execution and error handling](../06-tool-execution-and-error-handling/README.md).

---

## Next

Continue to **[09-planning-plan-and-execute](../09-planning-plan-and-execute/README.md)** to run a plan: an executor for each step, a check on every result, and a replanner for the steps that fail.
