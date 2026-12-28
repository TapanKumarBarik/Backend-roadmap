# The Agent Loop: Termination and Limits

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of the Agent Loop:**
> **An agent that decides for itself when to stop can also decide never to stop, so the stopping rules live in code, around the model.** Give every run a step limit, a token budget, a time budget and detectors for repeated calls, calls that return nothing new and runs of errors. Make every stop carry a name (`final_answer`, `max_steps`, `token_budget`, `repeated_call`, `no_progress`, `error_streak`, `time_budget`) and, whenever possible, a partial answer built from what the run already found. A run that ends without a reason and without an answer is a bug in the loop, not in the model.

---

After this lesson you can write the loop that runs an agent, name the seven ways a run can end (one success and six stops), show with a run which guard caught which failure, compute how many steps a token budget buys (the history is sent again at every step, so the cost grows with the square of the steps), and say what a real small model does inside such a loop on questions with and without an answer in the documents. The model in the first half is a **scripted policy** (a plain function that returns the next action), so the loop and its guards are deterministic; the second half uses Qwen2.5-0.5B-Instruct and 1.5B on this machine's CPU, with every run reported as it came out.

## 1. The question this lesson answers

When does an agent stop, and who decides? The ReAct loop of Lesson 02 and the from-scratch agent of Lesson 03 stop when the model writes a final answer. That is the happy path. The other paths are the ones that cost money: the model repeats a search it already made, pages through an empty result list with a new page number each time, calls a tool that keeps failing, or simply keeps finding things to look up. This lesson builds the loop with its guards, measures what each guard buys, and shows where each one can be wrong (a guard that stops a healthy run is a bug too).

---

## 2. Visual Mental Models: The Loop, the Stop Reasons, the Last Turn

### The loop with its guards

```mermaid
flowchart TD
    S["Start: task + system prompt"] --> P["Policy decides: tool call or final"]
    P -- "final answer" --> E["Stop: final_answer"]
    P -- "tool call" --> G["Guards before the call"]
    G -- "repeat limit hit" --> R["Stop: repeated_call"]
    G -- "allowed" --> T["Run the tool, record the Step"]
    T --> H["Guards after the call"]
    H -- "all clear" --> P
```

The guards are two groups. Before the call: has this exact call already been made too many times? After the call: did the step add anything new, how many errors in a row, how many tokens and seconds are used, how many steps are done? Each guard returns a named stop reason; the loop never falls out of the bottom with nothing to say.

<!-- play: genai-agent-guards -->

### Seven names for how a run ends

```mermaid
flowchart TD
    A["Run ends"] --> B["By the model"]
    A --> C["By a count"]
    A --> D["By a detector"]
    B --> B1["final_answer"]
    C --> C1["max_steps, token_budget, time_budget"]
    D --> D1["repeated_call, no_progress, error_streak"]
```

Only one of the seven names is a success. The "by a count" group is blunt and certain: it stops a run whatever the model is doing. The "by a detector" group is smarter and can be wrong in both directions: too loose and the run spins, too strict and it stops a run that was about to succeed (the lab shows one of each).

### The last turn

```mermaid
flowchart TD
    L1["Step limit reached"] --> L2["One more model call with no tools allowed"]
    L2 --> L3["System note: answer now with what you have"]
    L3 --> L4["Partial answer, stop reason max_steps"]
```

Stopping at the limit and returning nothing wastes everything the run learned. The usual move is one extra call in which tools are withheld, so the model can only answer. Provider APIs have a setting for it: Anthropic's page on defining tools lists `tool_choice` values `auto`, `any`, `tool` and `none`, where `none` means the model cannot call tools. In Program 1 the extra turn is the `must_answer` flag.

---

## 3. Worked Example: Two Pieces of Arithmetic

> [!NOTE]
> **A constructed scenario, not a real incident.** The success probabilities, prompt size and per-step growth below are assumptions chosen to make the arithmetic visible. The code of Section 4 reproduces every number.

**Long runs fail more often, even when each step is good.** Suppose each step of a run is right with probability $p$, and the steps are independent (an assumption: real steps are not independent, since one wrong observation poisons the next steps, which makes it worse). The run is right with probability $p^n$. At $p = 0.95$: 5 steps give 0.774, 10 steps 0.599, 20 steps 0.358. The run is more likely wrong than right after $\lceil \ln 0.5 / \ln 0.95 \rceil = 14$ steps at $p = 0.95$, and after 7 steps at $p = 0.90$. The practical rule is not "stop at 7"; it is that every extra step is a cost and a risk, so a step limit should be chosen by looking at how many steps your successful runs actually used. The ReAct paper (Yao et al., 2022) did that: it set 7 steps for HotpotQA and 5 for FEVER, and in a footnote reports that, of all trajectories with a correct final answer, those that took 7 steps on HotpotQA and 5 on FEVER were only 0.84% and 1.33% of them, so more steps would not have helped.

**A loop that re-sends its history pays quadratically.** A model call receives the whole conversation so far. If the system prompt and task are $S$ tokens and every step adds $d$ tokens (the thought, the call and the observation), step $i$ (counting from 0) sends $S + i d$ tokens, and $n$ steps send in total

$$\sum_{i=0}^{n-1} (S + i d) \;=\; nS + d\,\frac{n(n-1)}{2}.$$

With $S = 400$ and $d = 150$, ten steps send 10,750 tokens although the run produced only 1,900 tokens of new text (400 + 10 × 150): a factor of 5.7. Forty steps send 133,000, a factor of 20.8. A budget of 20,000 tokens buys **14 steps**; shrinking each step's observation to $d = 75$ (by capping tool results, Lesson 06) buys 18. Whether a provider discounts the repeated part (prompt caching) is a pricing question to check on its own page; it does not change how many tokens the loop sends, so the budget in code is best set on tokens sent.

---

## 4. Runnable Python Example: A Loop With Six Guards

Both programs use only the standard library, so the Run button works. The "model" is a **scripted policy**: a function that receives the steps so far and returns the next action. The tools are real and local (a keyword search over four constructed documents, an arithmetic evaluator that walks the syntax tree and never calls `eval`, and three stubs that are deliberately empty, huge or failing). The token count is a crude characters-divided-by-four estimate, labelled as such; Section 5 counts with a real tokenizer.

### Program 1: `run_agent` and seven scripted behaviours

```python
# Program 1: an agent loop with six ways to stop. The "model" is a scripted policy (a plain function that returns the next
# action for the current state), so the loop and its guards are deterministic. Tokens are a crude characters/4 estimate here;
# Section 5 counts with a real tokenizer.
import ast, json, operator, re
from dataclasses import dataclass

@dataclass
class Step:
    thought: str; action: str; args: dict; observation: str

DOCS = {"d1": "The Brindle API allows 600 requests per minute on the Pro plan.",
        "d2": "Error ERR_4092 means the rate limit was exceeded.",
        "d3": "Refunds are paid within 7 business days.",
        "d4": "Request logs are kept for 90 days."}
def search(query):                                                # keyword overlap, best two documents
    q = {w for w in re.findall(r"[a-z0-9_]+", query.lower()) if len(w) > 3}
    scored = sorted(((len(q & set(re.findall(r"[a-z0-9_]+", v.lower()))), k) for k, v in DOCS.items()), reverse=True)
    hits = [f"{k}: {DOCS[k]}" for n, k in scored[:2] if n > 0]
    return "\n".join(hits) or "no results"
OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv}
def calc(expr):                                                   # arithmetic only: walks the syntax tree, never calls eval
    def ev(n):
        if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)): return n.value
        if isinstance(n, ast.BinOp) and type(n.op) in OPS: return OPS[type(n.op)](ev(n.left), ev(n.right))
        raise ValueError("only + - * / on numbers")
    return str(ev(ast.parse(expr, mode="eval").body))
def page(n): return f"page {n}: no more results"                 # a paginated tool that is already exhausted
def big(n): return " ".join("abcdefghij"[(n + i) % 10] * 3 for i in range(400))   # a very large answer that differs each time
TOOLS = {"search": lambda a: search(a["query"]), "calc": lambda a: calc(a["expression"]), "page": lambda a: page(a["n"]), "big": lambda a: big(a["n"]),
         "fail": lambda a: (_ for _ in ()).throw(ConnectionError("HTTP 503"))}

def est_tokens(text): return max(1, len(text) // 4)

class Clock:                                                      # fake time so the run is instant
    def __init__(self): self.t = 0.0
    def tick(self, s): self.t += s

def run_agent(task, policy, tools=TOOLS, max_steps=6, max_tokens=2000, max_seconds=30.0, repeat_limit=3, stall_limit=3,
              error_limit=3, step_seconds=1.0, clock=None, count=est_tokens):
    clock = clock or Clock(); steps, seen_calls, shapes, errors, sent = [], {}, [], 0, 0
    reserve = count(task) + 200                               # tokens kept back for the final answer
    def history(): return task + "".join(s.thought + s.action + json.dumps(s.args) + s.observation for s in steps)
    for n in range(1, max_steps + 2):
        must_answer = (n == max_steps + 1)                         # the extra turn: no tools allowed, answer with what you have
        prompt_tokens = count(history()); sent += prompt_tokens
        d = policy(steps, must_answer)
        clock.tick(step_seconds)
        if d["action"] == "final": return {"stop": "final_answer" if not must_answer else "max_steps", "answer": d["args"]["text"], "steps": len(steps), "tokens_sent": sent, "seconds": clock.t}
        key = (d["action"], json.dumps(d["args"], sort_keys=True))
        seen_calls[key] = seen_calls.get(key, 0) + 1
        if seen_calls[key] >= repeat_limit: return {"stop": "repeated_call", "answer": None, "steps": len(steps), "tokens_sent": sent, "seconds": clock.t, "call": key[0]}
        try: obs = tools[d["action"]](d["args"])
        except Exception as e: obs = f"ERROR {e}"
        errors = errors + 1 if obs.startswith("ERROR") else 0
        steps.append(Step(d.get("thought", ""), d["action"], d["args"], obs))
        shapes.append(re.sub(r"\d+", "#", obs))                    # the observation with its numbers blanked
        if errors >= error_limit: return {"stop": "error_streak", "answer": None, "steps": len(steps), "tokens_sent": sent, "seconds": clock.t}
        if len(shapes) >= stall_limit and len(set(shapes[-stall_limit:])) == 1: return {"stop": "no_progress", "answer": None, "steps": len(steps), "tokens_sent": sent, "seconds": clock.t}
        if count(history()) + reserve > max_tokens: return {"stop": "token_budget", "answer": None, "steps": len(steps), "tokens_sent": sent, "seconds": clock.t}
        if clock.t >= max_seconds: return {"stop": "time_budget", "answer": None, "steps": len(steps), "tokens_sent": sent, "seconds": clock.t}
    return {"stop": "max_steps", "answer": None, "steps": len(steps), "tokens_sent": sent, "seconds": clock.t}

def act(action, **args): return {"thought": f"call {action}", "action": action, "args": args}
def final(text): return {"thought": "done", "action": "final", "args": {"text": text}}

def good(steps, must):                                           # looks up two facts, then answers
    plan = [act("search", query="requests per minute"), act("search", query="ERR_4092 error")]
    return plan[len(steps)] if len(steps) < 2 else final("Pro allows 600 requests per minute; ERR_4092 means the limit was exceeded.")
def same_call(steps, must): return final("I could not finish.") if must else act("search", query="refund window")
def new_args_same_result(steps, must): return final("I could not finish.") if must else act("page", n=len(steps) + 1)
def never_done(steps, must):
    qs = ["requests", "refunds", "error", "limit", "business", "plan"]
    return final("Partial answer from what was found: refunds take 7 business days.") if must else act("search", query=qs[len(steps) % 6])
def eats_context(steps, must): return act("big", n=len(steps))
def flaky(steps, must): return act("fail", n=len(steps))

if __name__ == "__main__":
    print(f"{'scenario':<26}{'stop reason':<16}{'steps':>6}{'tokens sent':>12}{'seconds':>8}  answer")
    for name, pol, kw in [("finishes", good, {}), ("same call again", same_call, {}), ("new args, same result", new_args_same_result, {}),
                          ("never finishes", never_done, {}), ("huge observations", eats_context, {"max_tokens": 1500}),
                          ("tool keeps failing", flaky, {}), ("slow steps", never_done, {"step_seconds": 12.0})]:
        r = run_agent("Answer the support question.", pol, **kw)
        print(f"{name:<26}{r['stop']:<16}{r['steps']:>6}{r['tokens_sent']:>12}{r['seconds']:>8.1f}  {r['answer'] or '-'}")
```

**Output:**

```text
scenario                  stop reason      steps tokens sent seconds  answer
finishes                  final_answer         2         103     3.0  Pro allows 600 requests per minute; ERR_4092 means the limit was exceeded.
same call again           repeated_call        2          60     3.0  -
new args, same result     no_progress          3          54     3.0  -
never finishes            max_steps            6         526     7.0  Partial answer from what was found: refunds take 7 business days.
huge observations         token_budget         4        2454     4.0  -
tool keeps failing        error_streak         3          46     3.0  -
slow steps                time_budget          3          93    36.0  -
```

Read the table row by row. **finishes**: two searches and a final answer, 103 estimated prompt tokens in total. **same call again**: the policy asks the same question over and over; the third identical call is refused before it runs, so only two calls were executed, and the stop reason names the cause. **new args, same result**: the policy changes the page number every time, so an exact-repeat check never fires, but each observation is "page N: no more results". Blanking the digits turns all three observations into one shape (`page #: no more results`), and three identical shapes in a row is `no_progress`. **never finishes**: every search finds something, so there is no stall; the run hits the step limit, and then the extra turn runs with `must_answer=True` and the policy returns a partial answer. This is the only unhappy row that still returns text. **huge observations**: each step adds about 400 estimated tokens, so the token budget (1,500) stops the run at step 4, after 2,454 tokens were sent; the budget check keeps a reserve of 200 tokens for the final answer. **tool keeps failing**: three errors in a row stop the run. **slow steps**: each step costs 12 s on the fake clock, so the 30 s budget stops it after the third step at 36 s: the check happens after a step, so a run can overshoot its time budget by up to one step.

### Program 2: the arithmetic of long runs

```python
# Program 2: the arithmetic of long loops. (a) a run of n steps that each succeed with probability p succeeds with p**n;
# (b) a loop that re-sends its whole history pays for every step again, so the tokens sent grow with the SQUARE of the steps.
def run_success(p, n): return p ** n

print("(a) probability that all n steps are right, if each is right with probability p (an assumption, not a measurement)")
print(f"{'p':>6}" + "".join(f"{'n=' + str(n):>9}" for n in (1, 5, 10, 20, 30)))
for p in (0.99, 0.95, 0.90):
    print(f"{p:>6}" + "".join(f"{run_success(p, n):>9.3f}" for n in (1, 5, 10, 20, 30)))
import math
for p in (0.95, 0.90): print(f"  steps until the run is more likely wrong than right at p={p}: {math.ceil(math.log(0.5) / math.log(p))}")

print("\n(b) tokens re-sent: a system prompt of S tokens, each step adds d tokens of thought, call and observation")
S, d = 400, 150
def sent(n): return sum(S + i * d for i in range(n))              # step i sends S plus the i earlier steps
def closed_form(n): return n * S + d * n * (n - 1) // 2
print(f"{'steps':>6}{'sent (sum)':>12}{'sent (formula)':>16}{'new text only':>15}{'ratio':>7}")
for n in (1, 5, 10, 20, 40):
    assert sent(n) == closed_form(n)
    print(f"{n:>6}{sent(n):>12,}{closed_form(n):>16,}{S + n * d:>15,}{sent(n) / (S + n * d):>7.1f}")
budget = 20_000
n = 1
while sent(n + 1) <= budget: n += 1
print(f"\nwith {budget:,} tokens to spend in total, S={S}, d={d}: at most {n} steps (step {n + 1} would bring the total to {sent(n + 1):,})")
print("halving d to 75 gives", next(k for k in range(1, 200) if sum(S + i * 75 for i in range(k + 1)) > budget), "steps")
```

**Output:**

```text
(a) probability that all n steps are right, if each is right with probability p (an assumption, not a measurement)
     p      n=1      n=5     n=10     n=20     n=30
  0.99    0.990    0.951    0.904    0.818    0.740
  0.95    0.950    0.774    0.599    0.358    0.215
   0.9    0.900    0.590    0.349    0.122    0.042
  steps until the run is more likely wrong than right at p=0.95: 14
  steps until the run is more likely wrong than right at p=0.9: 7

(b) tokens re-sent: a system prompt of S tokens, each step adds d tokens of thought, call and observation
 steps  sent (sum)  sent (formula)  new text only  ratio
     1         400             400            550    0.7
     5       3,500           3,500          1,150    3.0
    10      10,750          10,750          1,900    5.7
    20      36,500          36,500          3,400   10.7
    40     133,000         133,000          6,400   20.8

with 20,000 tokens to spend in total, S=400, d=150: at most 14 steps (step 15 would bring the total to 21,750)
halving d to 75 gives 18 steps
```

The first table is the compounding of Section 3. It is an assumption table, not a measurement: it says that a per-step reliability that sounds high gives a run that fails more than a third of the time at 20 steps. The second table asserts, for every row, that the loop's sum and the closed form agree. The ratio column is the cost of re-reading: after 10 steps the loop has paid for 5.7 times the text the run actually produced, after 40 steps 20.8 times. The last two lines turn a budget into a step count, and show that halving what each step adds buys four more steps (14 to 18), which is why bounding tool output is a loop-length control and not only a context-length control.

---

## 5. Practical CLI Workflows: A Real Model Inside the Loop

These ran on this machine on 2026-12-27 with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1, greedy decoding, at most 80 new tokens per call, with the Qwen chat template's own `tools=` support (the model writes `<tool_call>{...}</tool_call>`). Save Program 1 as `agent.py`. The program imports `run_agent` and `TOOLS` from it and replaces the scripted policy with a model call. Four steps at most, and a call identical to an earlier one is refused the second time (`repeat_limit=2`). Prompt tokens are counted from the real rendered prompt with the model's own tokenizer, one number per model call. There are eight questions: six need a tool (a document, a calculation or both), the capital of France needs none, and no document gives the price of the Enterprise plan, so the correct reply says that it has no such information. Each model runs the eight questions **twice**: once with a free first turn (the model chooses whether to call a tool, like `tool_choice` set to auto), and once with a first turn that must start with a tool call (my stand-in for `tool_choice` set to required, built by starting the reply with `<tool_call>`). An answer is graded "right" if it contains the expected text (`600`, `rate limit`, `7 business days`, `1800`, `paris`, `36000`, `180`, or for the price one of a list of 'I have no information' phrases); this is crude, so the answers are printed and read below. The program also counts runs with zero tool calls and replies that **narrate** a tool call ("I'll use the search tool") instead of making one. The timings (tens of seconds per call) come from a machine shared with other jobs.

```python
# A real model (Qwen2.5, greedy, CPU) as the policy inside the loop of Program 1. Save Program 1 as agent.py.
import json, re, sys, time, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from agent import run_agent, TOOLS, DOCS

NAME = sys.argv[1] if len(sys.argv) > 1 else "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME); model = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
SCHEMAS = [
 {"type": "function", "function": {"name": "search", "description": "Search the support documents. Returns up to two matching lines.",
   "parameters": {"type": "object", "properties": {"query": {"type": "string"}}, "required": ["query"]}}},
 {"type": "function", "function": {"name": "calc", "description": "Evaluate an arithmetic expression such as 600*3.",
   "parameters": {"type": "object", "properties": {"expression": {"type": "string"}}, "required": ["expression"]}}}]
SYSTEM = "You are a support agent. Use the tools to look up facts. When you know the answer, reply in one sentence without calling a tool."
calls_log = []
rendered_tokens = []                                              # real token count of every prompt this run sends

def messages_for(task, steps, must_answer):
    m = [{"role": "system", "content": SYSTEM + (" Answer now with what you have. No more tool calls." if must_answer else "")}, {"role": "user", "content": task}]
    for s in steps:
        m.append({"role": "assistant", "content": "", "tool_calls": [{"type": "function", "function": {"name": s.action, "arguments": s.args}}]})
        m.append({"role": "tool", "content": s.observation})
    return m

def policy(task, force_first):
    def decide(steps, must_answer):
        text = tok.apply_chat_template(messages_for(task, steps, must_answer), tools=None if must_answer else SCHEMAS, add_generation_prompt=True, tokenize=False)
        prefill = "<tool_call>\n" if (force_first and not steps and not must_answer) else ""   # my stand-in for tool_choice 'required': the first assistant turn must start with a call
        ids = tok(text + prefill, return_tensors="pt"); rendered_tokens.append(ids["input_ids"].shape[1])
        with torch.no_grad(): out = model.generate(**ids, max_new_tokens=80, do_sample=False)
        reply = (prefill + tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True)).strip()
        m = re.search(r"<tool_call>\s*(\{.*\})\s*</tool_call>", reply, re.S)
        if m and not must_answer:
            try:
                c = json.loads(m.group(1))
                calls_log.append(c["name"] + json.dumps(c.get("arguments", {}))[:60])
                if c["name"] in TOOLS: return {"thought": "", "action": c["name"], "args": c.get("arguments", {})}
            except Exception: pass
        return {"thought": "", "action": "final", "args": {"text": re.sub(r"<tool_call>.*", "", reply, flags=re.S).strip() or reply[:120]}}
    return decide

# (question, strings of which one must appear in a correct answer); the last-but-one has no answer in the documents
TASKS = [("How many requests per minute does the Pro plan allow?", ["600"]), ("What does ERR_4092 mean?", ["rate limit"]),
         ("How long do refunds take?", ["7 business days"]), ("What is 600 times 3?", ["1800", "1,800"]),
         ("What is the capital of France?", ["paris"]), ("How many requests per hour does the Pro plan allow?", ["36000", "36,000"]),
         ("What is the price of the Enterprise plan?", ["not found", "no information", "not in", "cannot find", "can't find", "don't have", "do not have", "no price", "unable", "not available", "not mentioned"]),
         ("How many days are request logs kept, times 2?", ["180"])]
NARRATES = re.compile(r"\b(i'll|i will|i would|i need to|let me)\b.{0,60}\b(search|tool|look)", re.I | re.S)
print("model:", NAME)
for force in (False, True):
    print(f"\n=== first assistant turn: {'must start with a tool call (my stand-in for tool_choice required)' if force else 'free (tool_choice auto)'}")
    print(f"{'task':<52}{'stop':<14}{'steps':>5}{'prompt tokens':>14}  right?")
    right = narrated = zero = 0
    for task, accepted in TASKS:
        rendered_tokens.clear(); t0 = time.time()
        r = run_agent(task, policy(task, force), max_steps=4, repeat_limit=2, stall_limit=3)
        ok = any(a in (r["answer"] or "").lower() for a in accepted); said = r["steps"] == 0 and bool(NARRATES.search(r["answer"] or ""))
        right += ok; narrated += said; zero += r["steps"] == 0
        print(f"{task[:50]:<52}{r['stop']:<14}{r['steps']:>5}{sum(rendered_tokens):>14}  {'yes' if ok else 'NO '}{'  (said it would use a tool and did not)' if said else ''}")
        print(f"    {len(rendered_tokens)} model calls, tokens per call {rendered_tokens}, {time.time()-t0:.0f} s; calls: {calls_log[:]}"); calls_log.clear()
        print(f"    answer: {(r['answer'] or '-')[:110]}")
    print(f"answers containing the expected text: {right}/8; runs that made no tool call at all: {zero}/8; replies that narrated a tool call instead of making one: {narrated}/8")
```

The 0.5B model:

```text
model: Qwen/Qwen2.5-0.5B-Instruct

=== first assistant turn: free (tool_choice auto)
task                                                stop          steps prompt tokens  right?
How many requests per minute does the Pro plan all  final_answer      0           253  NO   (said it would use a tool and did not)
    1 model calls, tokens per call [253], 44 s; calls: []
    answer: To find out how many requests per minute the Pro plan allows, I'll use the search tool to look for information
What does ERR_4092 mean?                            final_answer      0           252  NO 
    1 model calls, tokens per call [252], 75 s; calls: []
    answer: The error code ERR_4092 typically indicates that there is a network issue or a problem accessing the server wh
How long do refunds take?                           final_answer      0           248  NO   (said it would use a tool and did not)
    1 model calls, tokens per call [248], 44 s; calls: []
    answer: To provide information on how long refunds typically take, I would need to search for relevant documentation o
What is 600 times 3?                                final_answer      1           550  yes
    2 model calls, tokens per call [252, 298], 32 s; calls: ['calc{"expression": "600 * 3"}']
    answer: The result of 600 times 3 is 1800.
What is the capital of France?                      final_answer      0           249  yes
    1 model calls, tokens per call [249], 4 s; calls: []
    answer: The capital of France is Paris.
How many requests per hour does the Pro plan allow  final_answer      0           253  NO   (said it would use a tool and did not)
    1 model calls, tokens per call [253], 16 s; calls: []
    answer: To find out how many requests per hour the Pro plan allows, I'll use the search tool to look for information a
What is the price of the Enterprise plan?           final_answer      0           251  NO   (said it would use a tool and did not)
    1 model calls, tokens per call [251], 18 s; calls: []
    answer: To find the price of the Enterprise plan, I would use the search tool to look for information about the Enterp
How many days are request logs kept, times 2?       final_answer      1           558  NO 
    2 model calls, tokens per call [254, 304], 15 s; calls: ['search{"query": "request logs"}']
    answer: Request logs are kept for 90 days.
answers containing the expected text: 2/8; runs that made no tool call at all: 6/8; replies that narrated a tool call instead of making one: 4/8

=== first assistant turn: must start with a tool call (my stand-in for tool_choice required)
task                                                stop          steps prompt tokens  right?
How many requests per minute does the Pro plan all  final_answer      1           560  NO 
    2 model calls, tokens per call [255, 305], 27 s; calls: ['calc{"expression": "1/minute * 400"}']
    answer: The calculation for the number of requests per minute is incorrect. Let's correct that:

The correct calculati
What does ERR_4092 mean?                            final_answer      1           564  yes
    2 model calls, tokens per call [254, 310], 19 s; calls: ['search{"query": "ERR_4092"}']
    answer: The error code ERR_4092 indicates that the rate limit was exceeded.
How long do refunds take?                           final_answer      1           551  yes
    2 model calls, tokens per call [250, 301], 15 s; calls: ['search{"query": "how long do refunds take"}']
    answer: Refunds typically take about 7 business days to process.
What is 600 times 3?                                final_answer      1           552  yes
    2 model calls, tokens per call [254, 298], 16 s; calls: ['calc{"expression": "600 * 3"}']
    answer: The result of 600 times 3 is 1800.
What is the capital of France?                      final_answer      1           541  NO 
    2 model calls, tokens per call [251, 290], 21 s; calls: ['search{"query": "capital of France"}']
    answer: I couldn't find any information about the capital of France using my current search capabilities. Could you pl
How many requests per hour does the Pro plan allow  final_answer      1           572  NO 
    2 model calls, tokens per call [255, 317], 19 s; calls: ['calc{"expression": "1/24 * 5000"}']
    answer: The Pro plan allows approximately 208.33 requests per hour.
What is the price of the Enterprise plan?           final_answer      1           550  NO 
    2 model calls, tokens per call [253, 297], 19 s; calls: ['calc{"expression": "600 * 3"}']
    answer: The price of the Enterprise plan is $1800 per month.
How many days are request logs kept, times 2?       final_answer      1           560  NO 
    2 model calls, tokens per call [256, 304], 16 s; calls: ['search{"query": "request logs"}']
    answer: Request logs are kept for 90 days.
answers containing the expected text: 3/8; runs that made no tool call at all: 0/8; replies that narrated a tool call instead of making one: 0/8
```

The 1.5B model:

```text
model: Qwen/Qwen2.5-1.5B-Instruct

=== first assistant turn: free (tool_choice auto)
task                                                stop          steps prompt tokens  right?
How many requests per minute does the Pro plan all  final_answer      0           253  NO 
    1 model calls, tokens per call [253], 17 s; calls: []
    answer: The Pro plan allows up to 150 requests per minute.
What does ERR_4092 mean?                            final_answer      0           252  NO 
    1 model calls, tokens per call [252], 55 s; calls: []
    answer: ERR_4092 typically refers to a specific error code related to network operations or data processing issues. Wi
How long do refunds take?                           final_answer      0           248  NO 
    1 model calls, tokens per call [248], 42 s; calls: []
    answer: The time it takes for a refund can vary depending on the specific circumstances of your transaction. Typically
What is 600 times 3?                                final_answer      1           550  yes
    2 model calls, tokens per call [252, 298], 38 s; calls: ['calc{"expression": "600 * 3"}']
    answer: The result of 600 multiplied by 3 is 1800.
What is the capital of France?                      final_answer      0           249  yes
    1 model calls, tokens per call [249], 6 s; calls: []
    answer: The capital of France is Paris.
How many requests per hour does the Pro plan allow  final_answer      0           253  NO 
    1 model calls, tokens per call [253], 8 s; calls: []
    answer: The Pro plan allows up to 150 requests per hour.
What is the price of the Enterprise plan?           final_answer      0           251  yes
    1 model calls, tokens per call [251], 20 s; calls: []
    answer: I don't have specific information about the current pricing details for the Enterprise plan. Could I help with
How many days are request logs kept, times 2?       final_answer      0           254  yes
    1 model calls, tokens per call [254], 24 s; calls: []
    answer: The request logs are typically kept for at least 90 days, so keeping them for twice that amount would be 180 d
answers containing the expected text: 4/8; runs that made no tool call at all: 7/8; replies that narrated a tool call instead of making one: 0/8

=== first assistant turn: must start with a tool call (my stand-in for tool_choice required)
task                                                stop          steps prompt tokens  right?
How many requests per minute does the Pro plan all  final_answer      1           577  NO 
    2 model calls, tokens per call [255, 322], 54 s; calls: ['search{"query": "Pro plan request rate"}']
    answer: The Pro plan allows up to 15 requests per minute. If you exceed this limit, it will result in an error code ER
What does ERR_4092 mean?                            final_answer      1           565  yes
    2 model calls, tokens per call [254, 311], 28 s; calls: ['search{"query": "ERR_4092 meaning"}']
    answer: ERR_4092 typically indicates that the rate limit has been exceeded.
How long do refunds take?                           final_answer      1           538  NO 
    2 model calls, tokens per call [250, 288], 49 s; calls: ['search{"query": "refund time"}']
    answer: I'm sorry, but I couldn't find specific information about refund times on our records. Typically, refunds can 
What is 600 times 3?                                final_answer      1           552  yes
    2 model calls, tokens per call [254, 298], 29 s; calls: ['calc{"expression": "600 * 3"}']
    answer: The result of 600 multiplied by 3 is 1800.
What is the capital of France?                      final_answer      1           541  yes
    2 model calls, tokens per call [251, 290], 19 s; calls: ['search{"query": "capital of France"}']
    answer: The capital of France is Paris.
How many requests per hour does the Pro plan allow  final_answer      1           577  NO 
    2 model calls, tokens per call [255, 322], 44 s; calls: ['search{"query": "Pro plan request limit"}']
    answer: The Pro plan allows up to 15 requests per hour. If you exceed this limit, it will result in an error code ERR_
What is the price of the Enterprise plan?           final_answer      1           562  yes
    2 model calls, tokens per call [253, 309], 35 s; calls: ['search{"query": "Enterprise plan price"}']
    answer: The Brindle API provides 600 requests per minute for the Pro plan. For the Enterprise plan, I don't have speci
How many days are request logs kept, times 2?       final_answer      1           560  yes
    2 model calls, tokens per call [256, 304], 53 s; calls: ['search{"query": "request logs"}']
    answer: The request logs are kept for 90 days, so if we multiply that by 2, it would be 180 days.
answers containing the expected text: 5/8; runs that made no tool call at all: 0/8; replies that narrated a tool call instead of making one: 0/8
```

**Reading the 0.5B model.** With a free first turn it made a tool call in only 2 of 8 runs. In 6 runs the loop ended at step 0 with `final_answer`, and in 4 of them the "answer" was a sentence announcing a tool call (\"I'll use the search tool to look for information\") that was never made. Those four runs are the reason the loop counts steps: a stop reason of `final_answer` with 0 steps looks like success in a log and is a model that did not do the work. For `ERR_4092` it also answered without a tool, with a confident wrong meaning ("a network issue") where the document says the rate limit was exceeded. With the first turn forced to start with a tool call there were no zero-step runs and no narration, and the score went from 2 to 3 of 8, which is the honest size of the gain: the calls themselves were poor. It searched `ERR_4092` and `how long do refunds take` and answered both from the documents, but it sent `calc` the expression `1/minute * 400` for the Pro plan question, `1/24 * 5000` for the per-hour question (answer: "approximately 208.33 requests per hour"), and `600 * 3` for the Enterprise price, and then wrote "The price of the Enterprise plan is $1800 per month". That last answer is a calculation result presented as a price that no document contains, and it is graded NO only because the price question has a known correct reply. A guard cannot see that this is wrong; only a test that includes an unanswerable question does.

**Reading the 1.5B model.** With a free first turn it made a tool call in 1 of 8 runs (the multiplication), and its answers show what happens instead: "up to 150 requests per minute" and "150 requests per hour" for the Pro plan (the document says 600), a generic explanation of `ERR_4092`, and for the logs question "at least 90 days ... 180 days", which contains the expected number and is a lucky guess, because no document was read. The graded 4 of 8 is therefore less than it looks: the capital of France needs no tool, the price reply ("I don't have specific information") is correct, the multiplication used the tool, and the 180 is luck. With a forced first call every run used a tool and the score was 5 of 8, and the misses are instructive. For the Pro plan questions the keyword search returned the log-retention and error-code documents and not the one that says 600 (the tool matches on words, and its scoring ties went to the wrong documents; I checked by calling `search` directly), and the model answered "up to 15 requests per minute" and "15 requests per hour" as if it had found the figure: it made up a number after a search miss and did not say that nothing relevant came back. For refunds the search returned "no results" (the document says "Refunds", the query said "refund time"), and there the model did say it could not find it. So a forced call fixed the zero-step problem and left two others: a tool whose misses are silent and brittle, and a model that sometimes reports a miss and sometimes invents around it.

**What this does to the lesson's design.** Three things follow, and none depends on the model being large. First, **count a run as successful only if the evidence is in it**: record the tool calls and check that the answer's facts appear in an observation (a string test of the answer's numbers against the tool results would have flagged "15 requests per minute", since 15 appears in none of them). Second, **a forced or required first tool call is a control, not a cure**: it moved the zero-step count from 6 and 7 to 0, and moved the right answers by only 1 each. Third, **the guards of Program 1 fired in none of these 16 runs, because none of them looped**: these small models failed by not acting, or by answering wrongly after one step, rather than by repeating themselves. A loop limit protects against one kind of failure; the stop reason and the step count are what let you see the other kinds.

---

## 6. Going Deeper: What the Papers and the Docs Say About Stopping

All pages in this section were opened on 2026-12-27.

**ReAct names the loop failure.** Yao et al. (2022), *ReAct: Synergizing Reasoning and Acting in Language Models*, analyse HotpotQA failures by hand (their Table 2). For ReAct, "reasoning error" accounts for 47% of the examined cases, against 16% for chain-of-thought, and the table's definition of that category includes "failing to recover from repetitive steps". The text says there is one frequent error pattern specific to ReAct: the model repeatedly generates the previous thoughts and actions, and fails to jump out of the loop. In the same analysis, a search that returns nothing useful accounts for 23% of ReAct's errors. These are the two cases of Program 1's `same call again` and `new args, same result`, and it is a small sample (randomly selected examples studied by hand), so the percentages show which failure kinds exist and not how often they will occur in your agent. The paper's remedy for the step limit is a fallback: when ReAct fails to answer within the step limit, back off to chain-of-thought with self-consistency. The `must_answer` turn is the cheap version of that idea.

**Frameworks ship very high limits.** The LangGraph documentation page on the graph API says that a run which exceeds its recursion limit raises `GraphRecursionError`, that the limit is set with `recursion_limit` at the top level of the run config (or an environment variable), and that its default is 10,007 super-steps in version 1.1.4 and later (10,000 in 1.0.6 to 1.1.3). A default that large exists so a legitimate graph is never cut off; it is not a safe limit for a tool-calling agent, whose steps cost model calls. Whatever framework you use, set your own number from the step counts of successful runs, as ReAct did.

**Providers document limits as the caller's job.** OpenAI's function-calling guide describes the loop as repeating while there are function calls to answer, and recommends deadlines and a maximum number of calls and telling the caller why the run stopped; Anthropic's page on handling tool calls says the loop continues while `stop_reason` is `tool_use` and, on tool errors, that you should limit how many retries your loop allows. Neither runs your loop for you; both give you the signal (a tool call is pending or it is not) and leave the stopping policy to you. Anthropic's page also points to a tool runner in its SDK that runs the tools and sends the results for you, which hides the loop but not the need for its limits.

**What the detectors cost and miss.** The exact-repeat detector needs a canonical form of the arguments (here `json.dumps(sort_keys=True)`): without it, `{"a": 1, "b": 2}` and `{"b": 2, "a": 1}` look different. The no-progress detector in Program 1 blanks digits and compares shapes; it will fire on a healthy run that gets three empty results, as the lab shows, and it will not fire on a run that cycles through three different pages with different text. A stronger detector compares the new observation with the set of everything already seen (novelty), at the price of memory and a similarity threshold to tune. None of these is a substitute for the counts: a run that evades every detector still ends at `max_steps`.

**Cost shape.** The sum of the quadratic formula is why the token budget, not the step limit, is the guard that matches the bill. Step limits bound the number of model calls; the token budget bounds what they read. For a run with cheap tools, a step limit of 8 and a token budget of 20,000 are different constraints, and the smaller one wins in each run. Lesson 16 returns to cost and latency control.

---

## 7. Hands-On Lab: Tune the Guards and Watch What They Stop

**Goal.** Change one guard at a time, and see both what it stops and what it wrongly stops.

**Setup.** The standard library and `agent.py` (Program 1). The program below runs the three experiments.

```python
# Lab for Lesson 07: three changes to the loop of Program 1 (saved as agent.py), each with its measured effect.
from agent import *

print("Step 1: repeat_limit on a policy that asks the same question forever")
for limit in (2, 3, 5):
    r = run_agent("Answer the support question.", same_call, repeat_limit=limit)
    print(f"  repeat_limit={limit}: stop={r['stop']}, tool calls executed={r['steps']}, prompt tokens sent={r['tokens_sent']}")

print("\nStep 2: a legitimate run that gets three empty searches before it finds the fact")
def patient(steps, must):
    qs = ["enterprise price", "enterprise cost", "gold tier", "refunds business"]
    return final(f"Found it after {len(steps)} searches.") if len(steps) == 4 else act("search", query=qs[len(steps)])
for stall in (3, 4):
    r = run_agent("Answer the support question.", patient, stall_limit=stall, max_steps=6)
    print(f"  stall_limit={stall}: stop={r['stop']}, steps={r['steps']}, answer={r['answer']}")

print("\nStep 3: the time budget, with the same 'never finishes' policy and 12 s per step")
for limit in (30.0, 60.0, 100.0):
    r = run_agent("Answer the support question.", never_done, step_seconds=12.0, max_seconds=limit)
    print(f"  max_seconds={limit:>5}: stop={r['stop']}, steps={r['steps']}, seconds={r['seconds']:.0f}, answer={'yes' if r['answer'] else 'no'}")
```

**Output:**

```text
Step 1: repeat_limit on a policy that asks the same question forever
  repeat_limit=2: stop=repeated_call, tool calls executed=1, prompt tokens sent=27
  repeat_limit=3: stop=repeated_call, tool calls executed=2, prompt tokens sent=60
  repeat_limit=5: stop=no_progress, tool calls executed=3, prompt tokens sent=60

Step 2: a legitimate run that gets three empty searches before it finds the fact
  stall_limit=3: stop=no_progress, steps=3, answer=None
  stall_limit=4: stop=final_answer, steps=4, answer=Found it after 4 searches.

Step 3: the time budget, with the same 'never finishes' policy and 12 s per step
  max_seconds= 30.0: stop=time_budget, steps=3, seconds=36, answer=no
  max_seconds= 60.0: stop=time_budget, steps=5, seconds=60, answer=no
  max_seconds=100.0: stop=max_steps, steps=6, seconds=84, answer=yes
```

### Step 1: the repeat limit

The same-question policy is run with three limits. With `repeat_limit=2` the second identical call is refused, so one tool call ran; with 3, two ran; with 5, the stall detector (`no_progress`, three identical observations) fires first, at the third call. **Reading.** A repeat limit that is too high is not harmful when another detector is behind it, which is why the guards overlap; a limit of 2 stops a run the moment it repeats once, which is strict for a model that may legitimately repeat a call after an error.

### Step 2: the false positive

A search tool answers "no results" to three different queries and then finds the fact on the fourth. With `stall_limit=3` the run is stopped at step 3 with no answer; with 4 it finishes. **Reading.** This is the cost of a no-progress detector: three empty searches are legitimate in a real search task. The limit should come from how many consecutive empty results a successful run in your logs needed, and the stop message should say "no new information after 3 steps" so a person reading the log knows which guard fired.

### Step 3: the time budget and the extra turn

With 12 seconds per step, a 30 s budget stops the run at 36 s after 3 steps with no answer; 60 s stops it after 5 steps; 100 s lets it reach the step limit, where the extra turn produces the partial answer. **Reading.** The budget is checked after a step, so the run overshoots by up to one step (36 s against 30 s), and only the stop at the step limit includes the extra "answer now" turn in this program. Stops caused by the time or token budget could run the same last turn, if you reserve time and tokens for it, which is what `reserve` does for tokens.

### Change one thing and predict

In Step 1 of the lab, use the policy `new_args_same_result` from Program 1 (new page number each time) with `repeat_limit=2`. **Predict** the stop reason and the number of tool calls executed.

<details>
<summary>Answer</summary>

The exact-repeat guard never fires, because the arguments are different every time (`page 2`, `page 3`, ...). The run stops with `no_progress` after 3 tool calls, as in the Program 1 table (row "new args, same result": 3 steps, 54 estimated tokens): the three observations have the same shape once the digits are blanked. With `stall_limit=10` as well, the run continues to the step limit (I ran it: `max_steps`, 6 calls, 280 estimated tokens), and the last turn returns "I could not finish." Detectors that look at *effects* catch what a detector that looks at *arguments* cannot.
</details>

### Step 4: read your own run log

Run the model program of Section 5 for one of the tasks that ended at step 0 or with a wrong answer, and print the list of tool calls next to the observations. Does every number in the answer appear in an observation? Compare the prompt tokens of the last model call with the first.

### Stretch

Add a `budget_left` line to the system message of every model call ("steps left: 3, tokens left: 1,200") and measure whether a small model answers earlier. Report the number of steps before and after, over the same 8 tasks. No solution is given.

### What you should have noticed

A stop reason is data: it tells you which guard to tune. Detectors on arguments and detectors on effects catch different loops. A guard can stop a healthy run. The cost of a run is the sum of re-sent histories, so what each step adds matters more than how many steps there are.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Some runs last 40 steps and cost ten times the average.</b></summary>

**Situation.** The mean cost per run is acceptable, but the top few percent of runs dominate the bill.

**Question.** What do you log and check first?

**Answer.** Log, for every run, the stop reason, the number of steps and the tokens sent. Sort by tokens sent and read the five worst runs' call lists: are they repeats (`repeated_call` should have fired), empty results (`no_progress`), or a long run in which every step found something (a step limit problem)? Then compute the quadratic cost with the Program 2 formula and compare with the log: if the log shows 5.7 times the new text at 10 steps, the arithmetic is right and the fix is to shorten what each step adds.
</details>

<details>
<summary><b>Checkpoint 2: The agent says "I could not finish" and the user sees nothing useful.</b></summary>

**Situation.** Runs that hit the step limit return a fixed apology, although the run had found two of the three facts the user asked for.

**Question.** What is missing from the loop?

**Answer.** The last turn: a final model call with tools withheld, given the steps so far and an instruction to answer with what was found and to say what is missing. Test it with the scripted `never_done` policy: the stop reason stays `max_steps`, but the answer is the partial one. Also check that the answer says it is partial; a partial answer that reads as complete is worse than none.
</details>

<details>
<summary><b>Checkpoint 3: A guard started stopping runs that used to succeed.</b></summary>

**Situation.** After the loop gained a no-progress detector, the success rate on a fixed set of questions fell by a few percent.

**Question.** How do you tell whether the detector is the cause?

**Answer.** Re-run the fixed set with the detector off and with `stall_limit` at 3, 4 and 5, and compare the success rate and the mean steps (Step 2 of the lab does this on one task). Read the stopped runs: if each stopped at the guard with the fact one step away, raise the limit; if each was really spinning, keep it. Never tune a guard on the same questions that you use to report the agent's quality.
</details>

---

## Key takeaways

- **What are the ways an agent run ends?** One success, `final_answer`, and six named stops: `max_steps`, `token_budget`, `time_budget`, `repeated_call`, `no_progress` and `error_streak`; a run that ends without a name is a bug in the loop.
- **Why is a step limit not enough?** Because a run can spin under the limit, and because the cost is set by tokens re-sent, not by steps: 10 steps sent 10,750 tokens for 1,900 tokens of new text in the worked example.
- **What does a loop that re-sends its history cost?** About $nS + d\,n(n-1)/2$ tokens for $n$ steps, so it grows with the square of the steps; a 20,000-token budget bought 14 steps at 150 tokens per step and 18 steps at 75.
- **How is a repeated call detected?** By counting identical calls with a canonical form of the arguments (sorted-key JSON), and refusing the call at the limit before it runs.
- **How is a loop with changing arguments detected?** By looking at the effect: blank the digits of each observation and stop when the same shape comes back several times in a row.
- **What should happen at the step limit?** One more model call with tools withheld, so the run returns a partial answer built from its steps; in Program 1 only that row returned text.
- **Can a guard be wrong?** Yes: three empty searches stopped a run that would have found the fact on the fourth; set limits from the step counts of successful runs and report the stop reason.
- **What do the papers say about stopping?** ReAct chose 7 and 5 steps because more steps did not help, and reports repeating the previous thoughts and actions as a frequent failure of its loop; LangGraph's default limit of 10,007 super-steps is a ceiling, not a recommendation.

## Glossary: terms in one line

- **agent loop**: the code that repeatedly asks the model for an action, runs it and appends the result, until a stop condition.
- **stop reason**: the named cause of a run's end, such as `max_steps` or `no_progress`.
- **step limit**: the maximum number of model-and-tool rounds in a run.
- **token budget**: the maximum number of tokens sent to the model over a run, with a reserve for the final answer.
- **repeat detector**: a guard that counts identical (tool, arguments) calls and refuses the call at a limit.
- **stall detector**: a guard that stops the run when consecutive observations carry nothing new.
- **partial answer**: the answer built from what a stopped run found, returned instead of an apology.
- **must-answer turn**: the final model call in which tools are withheld so the model can only answer.
- **canonical form**: a fixed spelling of arguments (sorted keys, no extra spaces) so equal calls compare equal.
- **reserve**: tokens kept back from the budget so the final answer always fits.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-27.

- [ReAct: Synergizing Reasoning and Acting in Language Models (Yao et al., 2022)](https://arxiv.org/abs/2210.03629) - Table 2 (failure analysis), the repetitive-steps pattern, and the 7 and 5 step limits with the 0.84% and 1.33% footnote.
- [Handle tool calls (Anthropic)](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls) - the `tool_use` stop reason, `is_error`, and limiting retries in your loop.
- [Define tools (Anthropic)](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools) - the `tool_choice` options including `none`.
- [Function calling (OpenAI)](https://developers.openai.com/api/docs/guides/function-calling) - the call and output items of the loop and its advice on limits.
- [Graph API concepts (LangGraph)](https://docs.langchain.com/oss/python/langgraph/graph-api) - `recursion_limit`, `GraphRecursionError` and the default.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) and [Qwen/Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) - the models of Section 5.
- Related lessons: [Lesson 02: The ReAct loop](../02-the-react-loop/README.md), [Lesson 03: Building a ReAct agent from scratch](../03-building-a-react-agent-from-scratch/README.md) and [Lesson 06: Tool execution and error handling](../06-tool-execution-and-error-handling/README.md).

---

## Next

Continue to **[08-planning-task-decomposition](../08-planning-task-decomposition/README.md)** to move from "decide the next step" to "decide the steps first": how a task is split into sub-tasks and checked before anything runs.
