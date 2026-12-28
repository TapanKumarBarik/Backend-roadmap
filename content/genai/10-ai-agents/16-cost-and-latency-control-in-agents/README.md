# Cost and Latency Control in Agents

**Prerequisites:** [The Agent Loop: Termination and Limits](../07-the-agent-loop-termination-and-limits/README.md), [An Agent Design Pattern Catalog](../14-an-agent-design-pattern-catalog/README.md) and [Agent Failure Modes and Debugging](../15-agent-failure-modes-and-debugging/README.md).

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Agent Economics:**
> **An agent bills for its whole history on every step, so control the size of what is re-sent, keep the front of the prompt byte-identical from call to call, and spend tokens and seconds where a check says they are needed.** The cost of a loop is not steps times a price. It grows with the square of the steps when every step re-reads everything before it. Four levers move that number: shrink what you send, make the prefix cacheable, run independent work in parallel, and send easy work to a cheaper model behind a check. Pull them in that order, and measure each one on your own traces.

---

After this lesson you can compute what a loop of `k` steps really sends to the model, count it with a tokenizer, compare ways to keep the history short, explain what makes a provider's prompt cache hit or miss and reproduce a cache-busting bug on your machine, cut wall-clock time with parallel tool calls and a result cache, stop a run at a deadline, and price a small-model-first cascade with a check. You will have timed a real 0.5B model's prompt processing and seen what reusing a prefix is worth.

No paid API is used and no key exists. The prices in the code are **made-up round numbers** (1.00 per million input tokens, 3.00 per million output tokens), chosen so the arithmetic is easy to follow. Real prices change; Section 6 says where to read them. Token counts come from a real tokenizer (`tiktoken`, `cl100k_base`, a stand-in: another model's tokenizer counts differently). The latency programs use a real clock on this machine, and Section 5 uses a real small model on this machine's CPU.

## 1. The question this lesson answers

An agent that works in a demo can be too slow and too expensive in use, and the reason is rarely the model's price. It is the loop: each step sends the system prompt, the tool descriptions and every earlier thought and observation again. So the question is: **what does a loop actually cost in tokens and seconds, which parts of that cost can be removed without changing the answer, and how do you keep it bounded when a run goes wrong?**

The lesson answers in four steps. First the growth law of a loop and how to measure it. Then the three ways to reduce what is re-sent (keep less, cache the part that never changes, route the easy part elsewhere). Then the latency levers that do not touch tokens at all (parallel calls, result caches, deadlines). Last, the controls that keep a runaway run from becoming a surprise bill: a budget checked before every call, in the same way as the stopping rules of Lesson 7 and Lesson 12.

---

## 2. Visual Mental Models

### What one step sends

```mermaid
flowchart TD
    A["Stable prefix: system prompt and tool schemas"] --> D["One model call"]
    B["Goal and history: every earlier step"] --> D
    C["New observation"] --> D
    D --> E["Output tokens: thought and action"]
```

Three kinds of text go into every call. The stable prefix is identical every time. The history grows by one action and one observation per step. The observation is new at this step and becomes history at the next. Cost has two parts: the input (everything above the call box, billed every time) and the output (small, but slow, because it is produced one token at a time). Almost every saving in this lesson is a way to make the top two boxes cheaper without changing what the model sees as meaning.

### Where the tokens go over a run

```mermaid
flowchart TD
    S1["Step 1: prefix and goal"] --> S2["Step 2: plus 1 observation"]
    S2 --> S3["Step 3: plus 2 observations"]
    S3 --> S4["Step k: plus k minus 1 observations"]
    S4 --> T["Total input: the sum of all of these"]
```

Each box is one call, and each is larger than the one before. If every observation had the same size `d`, the call at step `s` would send `P + (s - 1) * d` tokens, where `P` is the prefix and goal. The total over `k` steps is `k * P + d * k * (k - 1) / 2`. The second term is the quadratic one. Doubling the steps more than doubles the bill, and one huge early observation is re-sent in every later call.

### The four levers, in the order to pull them

```mermaid
flowchart TD
    L1["1. Send less: truncate or summarise old observations"] --> L2["2. Cache the prefix: keep the front identical"]
    L2 --> L3["3. Do work at the same time: parallel tools and result caches"]
    L3 --> L4["4. Route: a cheap model first, a check, then escalate"]
```

The order is by risk. Sending less changes what the model sees and can hurt accuracy, so it needs an evaluation, but it is also the first thing to do because a short history makes everything after it cheaper. Caching changes nothing the model sees and is nearly free to adopt. Parallel work changes only the clock. Routing is the lever that can lower the price the most and the one that most needs a check on its own quality.

---

## 3. Worked Example: Twelve Steps Reading Logs

> [!NOTE]
> **A constructed scenario, not a real incident.** The transcript is generated by the program below: twelve steps of an agent reading log excerpts, with observations from 173 to 1,391 tokens. The agent, the logs and the prices are made up.

**The task.** "Find why latency rose." The agent reads a log part per step, 12 steps, and writes about 40 output tokens per step. The static prefix (system prompt plus six tool schemas) is 549 tokens.

**What the first call and the last call send.** Counted with the tokenizer: the first call sends 555 tokens. The twelfth sends 10,074. The sum over the run is 61,338 input tokens, against 12 times 555 = 6,660 if the history were not re-sent. The history is where 89% of the input goes. The output is 12 x 40 = 480 tokens.

**What the price is.** At the made-up prices the run costs 0.06278 units (input plus output). Three changes follow, none of which touches the model: truncating each old observation to its first 40 tokens after two steps brings the sum to 27,519 and the cost to 0.02896; replacing old steps with one 60-token running summary brings it to 24,819 and 0.02626; and letting the provider's cache serve the unchanged beginning of each prompt brings the cost of the full history to 0.01916, while sending the same 61,338 tokens. These are the outputs of Program 1, with a made-up summary size and made-up prices, and they show a direction and an order of magnitude, not a promise.

**The catch.** The first two reductions removed information the agent might have needed in step 9 from step 2. Whether it matters is a question about the task, answered by running the task set both ways, not by the token count. The cache changed no information and cost nothing in accuracy, and for that reason it comes before any pruning that is not clearly safe.

---

## 4. Runnable Python Example: Count, Cache, Parallelise, Route

Programs 2 and 4 are standard library only. Programs 1 and 3 also need `pip install tiktoken`. Save each program in its own folder and run `python pN.py`.

### Program 1: what a twelve-step loop sends, and three ways to shrink it

```python
# Program 1: what does a 12-step agent loop really send? Counted with a real tokenizer (tiktoken cl100k_base, a stand-in:
# other models count differently). The transcript is CONSTRUCTED; the prices are MADE-UP round numbers (1.00 per million
# input tokens, 3.00 per million output tokens, cache read 0.1 x input, cache write 1.25 x input).
import json, tiktoken
enc = tiktoken.get_encoding("cl100k_base")
def n(s): return len(enc.encode(s))

SYSTEM = "You are a support agent for a cloud company. Use the tools. Think briefly, then act. Never guess a number. " * 12
TOOL_SCHEMAS = json.dumps([{"name": f"tool_{i}", "description": "Look something up and return text.", "parameters": {"type": "object", "properties": {"q": {"type": "string"}}}} for i in range(6)])
STATIC = n(SYSTEM) + n(TOOL_SCHEMAS)
def observation(step):                       # constructed tool output: a log excerpt whose size varies per step
    lines = 6 + 14 * (step % 4)
    return "\n".join(f"2026-03-0{1 + step % 9} 12:{i:02d}:07 INFO worker-{i % 3} handled request id={1000 + step * 50 + i} status=200 ms={20 + i * 3}" for i in range(lines))
ACTION = lambda s: json.dumps({"thought": f"check part {s} of the logs", "action": "read_logs", "args": {"part": s}})
STEPS, OUT_PER_STEP = 12, 40

def episode(strategy):
    """Return (list of input tokens per call, total output tokens). The model is called once per step."""
    hist = []                                                   # list of (action_text, observation_text)
    per_call = []
    for s in range(1, STEPS + 1):
        body = 0
        for j, (a, o) in enumerate(hist):
            age = len(hist) - j
            if strategy == "truncate old" and age > 2: o = enc.decode(enc.encode(o)[:40]) + " ...[cut]"
            if strategy == "summarize old" and age > 2: a, o = "", ""                # replaced by one summary line below
            body += n(a) + n(o)
        if strategy == "summarize old" and len(hist) > 2: body += 60                  # a 60-token running summary (assumed size)
        per_call.append(STATIC + n("Goal: find why latency rose") + body)
        hist.append((ACTION(s), observation(s)))
    return per_call, STEPS * OUT_PER_STEP

P_IN, P_OUT, R, W = 1.00e-6, 3.00e-6, 0.1, 1.25
print(f"static prefix (system + 6 tool schemas): {STATIC} tokens; one observation: {min(n(observation(k)) for k in range(1, 13))} to {max(n(observation(k)) for k in range(1, 13))} tokens")
print(f"{'strategy':<26}{'last call':>10}{'sum of inputs':>15}{'cost (made-up price)':>22}")
for strat in ("keep everything", "truncate old", "summarize old"):
    calls, out = episode(strat); tot = sum(calls)
    print(f"{strat:<26}{calls[-1]:>10}{tot:>15}{tot * P_IN + out * P_OUT:>22.5f}")
calls, out = episode("keep everything")
cost = P_IN * W * calls[0]                                      # first call writes the whole prompt to the cache
for i in range(1, len(calls)): cost += P_IN * (R * calls[i - 1] + W * (calls[i] - calls[i - 1]))   # read the old prompt, write the new part
print(f"{'keep everything + cache':<26}{calls[-1]:>10}{sum(calls):>15}{cost + out * P_OUT:>22.5f}   (each call reads the previous prompt from cache)")
print("tokens per call:", calls)
```

**Output** (a real run; the transcript is constructed, the tokenizer is real):

```text
static prefix (system + 6 tool schemas): 549 tokens; one observation: 173 to 1391 tokens
strategy                   last call  sum of inputs  cost (made-up price)
keep everything                10074          61338               0.06278
truncate old                    3635          27519               0.02896
summarize old                   3047          24819               0.02626
keep everything + cache        10074          61338               0.01916   (each call reads the previous prompt from cache)
tokens per call: [555, 1162, 2175, 3594, 3795, 4402, 5415, 6834, 7035, 7642, 8655, 10074]
```

Read the "tokens per call" row: 555, 1,162, 2,175, 3,594 and so on, rising at every step, by between 201 and 1,419 tokens, because the observations vary in size. Read the table: keeping everything sends 61,338 tokens in total. Truncating old observations to 40 tokens sends 27,519, and summarising sends 24,819. In the last row, the cache does not reduce the tokens sent. It reduces what they cost, because each call re-reads the previous prompt at one tenth of the price, and the new tokens are charged a premium of 1.25 times to be written. The assumption inside the last row is the one that matters: it holds only if each prompt starts with exactly the previous prompt. Program 3 shows how easily that breaks.

### Program 2: latency levers, with a real clock

```python
# Program 2: three latency levers with a real clock: parallel tool calls, a result cache, and a wall-clock deadline.
# The tools are local functions that sleep to stand in for a slow service. The times are from THIS machine, one run each.
import time, functools
from concurrent.futures import ThreadPoolExecutor

def slow_lookup(key):                       # stands in for a 300 ms network call
    time.sleep(0.3); return f"value-of-{key}"

keys = ["plan", "limits", "refunds", "sla"]
t = time.perf_counter(); seq = [slow_lookup(k) for k in keys]; t_seq = time.perf_counter() - t
t = time.perf_counter()
with ThreadPoolExecutor(max_workers=4) as pool: par = list(pool.map(slow_lookup, keys))
t_par = time.perf_counter() - t
print(f"4 independent lookups: sequential {t_seq:.2f} s, in parallel {t_par:.2f} s, same results: {seq == par}")

# a dependent chain cannot be parallel: the second call needs the first call's answer
t = time.perf_counter(); a = slow_lookup("plan"); b = slow_lookup(a); t_dep = time.perf_counter() - t
print(f"2 dependent lookups: {t_dep:.2f} s (no gain from threads)")

# a cache on a pure, read-only tool: a CONSTRUCTED stream of 40 calls where agents ask for the same few keys
import random
rng = random.Random(5); stream = [rng.choice(["plan", "limits", "plan", "refunds", "plan", "limits", "sla"]) for _ in range(40)]
@functools.lru_cache(maxsize=128)
def cached_lookup(key): return slow_lookup(key)
t = time.perf_counter(); [cached_lookup(k) for k in stream]; t_c = time.perf_counter() - t
info = cached_lookup.cache_info()
print(f"40 calls over {len(set(stream))} distinct keys: {t_c:.2f} s with the cache vs about {40 * 0.3:.1f} s without; hits {info.hits}, misses {info.misses}")

# a deadline: stop starting new steps once the wall-clock budget is gone, and say so
def run_with_deadline(steps, seconds):
    start = time.perf_counter(); done = 0
    for _ in range(steps):
        if time.perf_counter() - start + 0.3 > seconds: return done, "STOPPED: deadline"
        slow_lookup("x"); done += 1
    return done, "finished"
print("deadline 1.0 s, 6 steps of 0.3 s:", run_with_deadline(6, 1.0))
```

**Output** (one run on this machine, a stand-in service that sleeps for 300 ms):

```text
4 independent lookups: sequential 1.21 s, in parallel 0.30 s, same results: True
2 dependent lookups: 0.60 s (no gain from threads)
40 calls over 4 distinct keys: 1.20 s with the cache vs about 12.0 s without; hits 36, misses 4
deadline 1.0 s, 6 steps of 0.3 s: (3, 'STOPPED: deadline')
```

Four independent lookups took 1.21 s one after another and 0.30 s together: the time of the slowest one, not the sum. Two dependent lookups take the sum, because the second needs the first one's answer, so the model's plan decides how much can be parallel; a plan that issues independent calls in one turn is faster than one that issues them across turns. The cache turns 40 calls over four distinct keys into 4 slow calls (the misses) and 36 hits, 1.20 s in place of about 12 s, which is why a cache is a good fit for a pure, read-only tool and a bad one for a tool whose answer changes. Last, the deadline stops before starting a step that cannot finish inside the budget, and says that it stopped: three steps ran in a 1.0 s budget, and the result is labelled `STOPPED`, not silently cut.

### Program 3: what breaks a prompt cache

This program is a stand-in for a provider's cache. It does what the documentation describes in outline: a call can reuse the part of the previous prompt that is identical from the first token, and only if that shared part is long enough. It then runs the same twelve-step run in four variants of how the prompt is assembled.

```python
# Program 3: what breaks a prompt-prefix cache? A STAND-IN provider cache that does exactly what the docs describe in outline:
# a call can reuse the cached part of the PREVIOUS prompt only as far as the two prompts are identical from the first token,
# and only if that shared prefix is at least MIN_PREFIX tokens. Tokens are counted with tiktoken cl100k_base (a stand-in tokenizer).
# Prices are MADE UP: input 1.00 per million, cache read 0.1 x, cache write 1.25 x. Writes usage.jsonl for the CLI report.
import json, random, tiktoken
enc = tiktoken.get_encoding("cl100k_base")
MIN_PREFIX, P_IN, READ, WRITE = 1024, 1.00e-6, 0.1, 1.25

SYSTEM = "You are a support agent for a cloud company. Use the tools. Think briefly, then act. Never guess a number. " * 14
TOOLS = [{"name": f"tool_{i}", "description": "Look something up and return text.", "parameters": {"type": "object", "properties": {"q": {"type": "string"}}}} for i in range(6)]
def observation(step): return "\n".join(f"worker-{i % 3} handled request id={1000 + step * 50 + i} status=200" for i in range(12 + 6 * (step % 3)))

def build_prompt(variant, step, rng):
    hist = "".join(f"\n[step {s}] action=read_logs part={s}\n{observation(s)}" for s in range(1, step))
    tools = list(TOOLS)
    stamp = f"Current time: 2026-03-02T12:{step:02d}:{rng.randrange(60):02d}Z request {rng.randrange(10**6)}\n"
    if variant == "stable prefix": return SYSTEM + json.dumps(tools) + "\nGoal: find why latency rose" + hist
    if variant == "timestamp first": return stamp + SYSTEM + json.dumps(tools) + "\nGoal: find why latency rose" + hist
    if variant == "tools reshuffled": rng.shuffle(tools); return SYSTEM + json.dumps(tools) + "\nGoal: find why latency rose" + hist
    if variant == "timestamp last": return SYSTEM + json.dumps(tools) + "\nGoal: find why latency rose" + hist + "\n" + stamp

def run(variant, steps=12):
    rng = random.Random(11); prev = []; rows = []
    for step in range(1, steps + 1):
        ids = enc.encode(build_prompt(variant, step, rng)); shared = 0
        for a, b in zip(prev, ids):
            if a != b: break
            shared += 1
        cached = shared if shared >= MIN_PREFIX else 0
        written = len(ids) - cached
        cost = P_IN * (READ * cached + WRITE * written)
        rows.append({"variant": variant, "step": step, "input_tokens": len(ids), "cached_tokens": cached, "cost": round(cost, 7)})
        prev = ids
    return rows

if __name__ == "__main__":
    allrows = []
    print(f"{'variant':<18}{'tokens sent':>12}{'tokens read from cache':>24}{'hit share':>11}{'cost (made-up)':>16}")
    for v in ("stable prefix", "timestamp first", "tools reshuffled", "timestamp last"):
        rows = run(v); allrows += rows
        sent = sum(r["input_tokens"] for r in rows); hit = sum(r["cached_tokens"] for r in rows); cost = sum(r["cost"] for r in rows)
        print(f"{v:<18}{sent:>12}{hit:>24}{hit / sent:>11.1%}{cost:>16.5f}")
    uncached = sum(r["input_tokens"] for r in run("stable prefix")) * P_IN
    print(f"no cache at all, same prompts:{uncached:>41.5f}")
    with open("usage.jsonl", "w", newline="\n") as f:
        for r in allrows: f.write(json.dumps(r) + "\n")
```

**Output** (counted with `tiktoken`; the cache is a stand-in, the prices are made up):

```text
variant            tokens sent  tokens read from cache  hit share  cost (made-up)
stable prefix            23784                   18945      79.7%         0.00794
timestamp first          24048                       0       0.0%         0.03006
tools reshuffled         23784                       0       0.0%         0.02973
timestamp last           24060                   18954      78.8%         0.00828
no cache at all, same prompts:                                  0.02378
```

The stable prefix reads 79.7% of its input tokens from the cache. The first three calls are too short to cache: the shared part is under the 1,024-token minimum, so they pay the writing premium and read nothing. Then two cheap-looking conveniences cost everything. Putting a timestamp and a request id on the first line of the system prompt (`timestamp first`) makes every prompt differ from its predecessor at token 0, so nothing is ever shared: zero hits, and the cost is 0.03006, which is more than the 0.02378 of not having a cache at all, because the new tokens are charged the writing premium and never read back. Shuffling the order of the tool list (`tools reshuffled`) is the same bug in a quieter form: the shared part shrinks to the system prompt alone, shorter than the minimum, so the cache never applies. Moving the stamp to the end of the prompt (`timestamp last`) restores the hits, at 78.8%. The rule is simple and absolute: **everything that changes goes after everything that does not.**

Two caveats. The numbers 1,024, 0.1 and 1.25 are parameters in this stand-in. Section 6 gives what the two provider pages said when they were opened, and those pages change. And this program measures the bookkeeping, not a provider's behaviour: the only way to know your hit rate is to read the usage fields your provider returns, which is what the CLI step below does with a file in the same shape.

<!-- play: genai-agent-cache -->

### Program 4: a cascade with a check

A cascade sends every task to a cheap model first, runs a cheap check on the answer and escalates to the large model only if the check rejects. The formulas are short, and the program runs both the formulas and a simulation of the same rule.

```python
# Program 4: a two-model cascade, priced with MADE-UP round numbers. A cheap model answers first; a cheap check decides whether
# to accept it; rejected tasks go to the large model. Formula and a Monte Carlo of the same rule, so the algebra is checked.
import random
C_SMALL, C_CHECK, C_LARGE = 0.2, 0.05, 3.0          # cost units per task (made up)
A_SMALL, A_LARGE = 0.70, 0.92                        # accuracy of each model on this task mix (made up)
def formula(tpr, fpr):
    q = A_SMALL * tpr + (1 - A_SMALL) * fpr          # share of tasks the check accepts
    acc = A_SMALL * tpr + (1 - q) * A_LARGE          # accepted-and-right, plus everything escalated
    cost = C_SMALL + C_CHECK + (1 - q) * C_LARGE
    return q, acc, cost
def simulate(tpr, fpr, n=200000, seed=2):
    rng = random.Random(seed); right = 0; cost = 0.0; acc_n = 0
    for _ in range(n):
        ok = rng.random() < A_SMALL; cost += C_SMALL + C_CHECK
        accept = rng.random() < (tpr if ok else fpr)
        if accept: acc_n += 1; right += ok
        else: cost += C_LARGE; right += rng.random() < A_LARGE
    return acc_n / n, right / n, cost / n
print(f"all large : accuracy {A_LARGE:.3f}  cost {C_LARGE:.3f}     all small: accuracy {A_SMALL:.3f}  cost {C_SMALL:.3f}")
print(f"{'check quality':<26}{'accepted':>9}{'accuracy':>10}{'cost':>8}   {'simulated: accepted, accuracy, cost'}")
for name, tpr, fpr in (("sharp (tpr .95, fpr .10)", 0.95, 0.10), ("loose (tpr .95, fpr .40)", 0.95, 0.40), ("blind (accepts all)", 1.0, 1.0), ("timid (tpr .50, fpr .05)", 0.50, 0.05)):
    q, a, c = formula(tpr, fpr); sq, sa, sc = simulate(tpr, fpr)
    print(f"{name:<26}{q:>9.3f}{a:>10.3f}{c:>8.3f}   {sq:.3f}, {sa:.3f}, {sc:.3f}")
print("cascade beats all-large on cost when C_SMALL + C_CHECK < q * C_LARGE, i.e. q >", round((C_SMALL + C_CHECK) / C_LARGE, 3))
```

**Output** (a formula and a Monte Carlo of the same made-up numbers):

```text
all large : accuracy 0.920  cost 3.000     all small: accuracy 0.700  cost 0.200
check quality              accepted  accuracy    cost   simulated: accepted, accuracy, cost
sharp (tpr .95, fpr .10)      0.695     0.946   1.165   0.696, 0.946, 1.163
loose (tpr .95, fpr .40)      0.785     0.863   0.895   0.786, 0.863, 0.893
blind (accepts all)           1.000     0.700   0.250   1.000, 0.701, 0.250
timid (tpr .50, fpr .05)      0.365     0.934   2.155   0.366, 0.935, 2.153
cascade beats all-large on cost when C_SMALL + C_CHECK < q * C_LARGE, i.e. q > 0.083
```

Read the four rows against the two baselines. A check that accepts 95% of the right answers and 10% of the wrong ones ("sharp") gets 0.946 accuracy, above the large model's 0.920, at cost 1.165 against 3.000. That looks too good and is: the check looked at the answer, and a check that is better at spotting wrong answers than the large model is at writing right ones is a strong assumption to meet. The accuracy comes out above 0.920 because rejected tasks get a second try from the large model, and the large model is correct on 0.92 of those. A "loose" check (accepts 40% of wrong answers) is cheaper (0.895) and loses 6 points of accuracy. A "blind" check that accepts everything is the all-small system with an extra bill, 0.250. A "timid" check rejects so much that the cascade costs 2.155, most of the way back to the large model, with 0.934 accuracy. The point is that the cascade's quality is the check's quality, and the check has to be measured with labelled examples before the cascade is switched on.

---

## 5. Practical CLI Workflows: Usage Files and a Real Model's Clock

### Step 1: read a usage export

Program 3 wrote `usage.jsonl`, one JSON record per call with the same two fields a provider returns (input tokens and cached input tokens). Here is a small report over it.

```python
# CLI: read a JSONL file of per-call usage records and print a table per variant, the way you would read a provider's usage export.
# usage:  python cost_report.py usage.jsonl [--variant "timestamp first"]
import json, sys, collections
args = sys.argv[1:]; path = args[0]; only = args[args.index("--variant") + 1] if "--variant" in args else None
rows = [json.loads(l) for l in open(path, encoding="utf-8") if l.strip()]
by = collections.OrderedDict()
for r in rows:
    if only and r["variant"] != only: continue
    by.setdefault(r["variant"], []).append(r)
for v, rs in by.items():
    print(f"== {v}")
    print(f"{'step':>5}{'input':>8}{'cached':>8}{'hit':>7}")
    for r in rs: print(f"{r['step']:>5}{r['input_tokens']:>8}{r['cached_tokens']:>8}{r['cached_tokens'] / r['input_tokens']:>7.0%}")
    zero = [r["step"] for r in rs if r["cached_tokens"] == 0]
    print(f"   steps with no cache hit: {zero}")
```

```text
== timestamp first
 step   input  cached    hit
    1     625       0     0%
    2     871       0     0%
    3    1195       0     0%
    4    1363       0     0%
== stable prefix
 step   input  cached    hit
    1     603       0     0%
    2     849       0     0%
    3    1173       0     0%
    4    1341    1173    87%
    5    1587    1341    84%
    6    1911    1587    83%
    7    2079    1911    92%
    8    2325    2079    89%
    9    2649    2325    88%
   10    2817    2649    94%
   11    3063    2817    92%
   12    3387    3063    90%
   steps with no cache hit: [1, 2, 3]
```

The report makes the pattern visible: the stable run has hits from step 4 at 83% to 94%, and the "timestamp first" run shows 0% on every row. The column to alert on is the hit share over time: if it was 85% last week and is 0% today, someone changed the front of the prompt. A one-line check does the same for a variant:

```text
stable prefix      calls=12 hit-share=79.7%
timestamp first    calls=12 hit-share=0.0%
timestamp last     calls=12 hit-share=78.8%
tools reshuffled   calls=12 hit-share=0.0%
```

### Step 2: time a real model on this machine

A small model on a CPU shows the two phases of every call in an exaggerated form: processing the prompt (called prefill, which is parallel over the prompt's tokens) and producing the answer (decode, one token at a time). The program also reuses a stored prefix and compares. It uses Qwen2.5-0.5B-Instruct in 32-bit floats on the CPU, with `transformers`; it is a real model on a shared machine, so read the times as shapes and not as benchmarks.

```python
# Real latency of a small model on this machine's CPU: prefill vs decode, and what reusing a cached prefix saves.
# Qwen2.5-0.5B-Instruct, float32, greedy. transformers + torch CPU build. Times are one run each, so read them as shapes.
import copy, time, warnings, torch
warnings.filterwarnings("ignore")
from transformers import AutoTokenizer, AutoModelForCausalLM, DynamicCache
NAME = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME); lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
print("threads used by torch:", torch.get_num_threads())
LOG = "\n".join(f"2026-03-02 12:{i % 60:02d}:07 INFO worker-{i % 3} handled request id={1000 + i} status=200 ms={20 + i % 17}" for i in range(400))
def ids_of(n_tokens):
    ids = tok(LOG, return_tensors="pt").input_ids[:, :n_tokens]; return ids
def timed(fn):
    t = time.perf_counter(); r = fn(); return r, time.perf_counter() - t
with torch.no_grad():
    lm(ids_of(32))                                                       # warm-up
    print(f"{'prompt tokens':>14}{'prefill s':>11}{'ms per prompt token':>21}")
    for n in (128, 512, 1024, 2048):
        ids = ids_of(n); _, s = timed(lambda: lm(ids, use_cache=True)); print(f"{ids.shape[1]:>14}{s:>11.2f}{1000 * s / ids.shape[1]:>21.2f}")
    ids = ids_of(512); mask = torch.ones_like(ids)
    _, t1 = timed(lambda: lm.generate(ids, attention_mask=mask, max_new_tokens=1, do_sample=False))
    _, t65 = timed(lambda: lm.generate(ids, attention_mask=mask, max_new_tokens=65, min_new_tokens=65, do_sample=False))
    print(f"decode: 64 extra tokens after a 512-token prompt took {t65 - t1:.2f} s, {64 / (t65 - t1):.1f} tokens per second ({1000 * (t65 - t1) / 64:.0f} ms per token)")

    # prefix reuse: a 1500-token stable prefix (instructions + logs) and three different 20-token questions
    prefix = ids_of(1500); qs = ["Which worker handled id=1010?", "What was the status of id=1100?", "How many requests did worker-1 see?"]
    q_ids = [tok(q, return_tensors="pt", add_special_tokens=False).input_ids for q in qs]
    cache = DynamicCache(); _, s_build = timed(lambda: lm(prefix, past_key_values=cache, use_cache=True)); print(f"building the 1500-token prefix cache once: {s_build:.2f} s")
    cold_t, warm_t, same = [], [], []
    for q in q_ids:
        full = torch.cat([prefix, q], dim=1); mask = torch.ones_like(full)
        a, t1 = timed(lambda: lm.generate(full, attention_mask=mask, max_new_tokens=12, do_sample=False))
        b, t2 = timed(lambda: lm.generate(full, attention_mask=mask, past_key_values=copy.deepcopy(cache), max_new_tokens=12, do_sample=False))
        cold_t.append(t1); warm_t.append(t2); same.append(bool((a == b).all()))
    print("cold (no cache):", [round(x, 2) for x in cold_t], "s | with cached prefix:", [round(x, 2) for x in warm_t], "s | identical output:", same)
```

**Output** (one real run; the machine was also running other work):

```text
threads used by torch: 16
 prompt tokens  prefill s  ms per prompt token
           128       0.85                 6.60
           512       2.41                 4.71
          1024       3.39                 3.31
          2048       6.51                 3.18
decode: 64 extra tokens after a 512-token prompt took 27.50 s, 2.3 tokens per second (430 ms per token)
building the 1500-token prefix cache once: 5.41 s
cold (no cache): [18.33, 9.66, 9.05] s | with cached prefix: [4.69, 4.24, 4.31] s | identical output: [True, True, True]
```

Read the three results in turn.

**Prefill is per prompt token, and cheap compared with decode.** Processing a prompt took 0.85 s for 128 tokens, 2.41 s for 512, 3.39 s for 1,024 and 6.51 s for 2,048: from 1,000 tokens up, about 3.2 ms for each prompt token, and a fixed start-up cost that makes the short prompts look dearer per token. Producing output was slower by a factor of about a hundred: 64 extra tokens took 27.50 s, 430 ms each, or 2.3 tokens per second. That figure is noisy: this machine was running other jobs, and an earlier version of the same script, run a few minutes before, measured 3.7 tokens per second. The shape is stable and the digits are not. On a CPU one output token costs as much time as a hundred or more prompt tokens, and a large GPU narrows the ratio without removing it. That is why a verbose "thought" costs more latency than a long observation costs, and why a terse output format is a latency lever.

**Reusing a stored prefix removed the prefill.** The 1,500-token prefix took 5.41 s to process once. A call that starts from the stored state and adds a 20-token question took 4.69, 4.24 and 4.31 s, against 18.33, 9.66 and 9.05 s for the same three calls without it, and the output was identical each time (`True, True, True`). The first cold figure includes start-up noise. The difference between the cold and warm medians, about 4.7 s, is what the prefill of 1,500 tokens costs at 3.2 ms each, and what is left in the warm time is mostly the 12 generated tokens. This is the mechanism behind a provider's prompt cache: the saved work is the processing of the unchanged prefix, so the saving is large when the prefix is long and the answer short, and small when the answer is long.

**What this does not show.** It is one run, on one machine, with a 0.5B model in 32-bit floats. It says nothing about the speed of any hosted model, and the numbers should not be used for capacity planning. The point is the shape: prefill is parallel and cheaper per token, decode is serial and slow, and a reusable prefix removes the first from the second call on.

---

## 6. Going Deeper: Caches, Budgets and Where Prices Come From

**Why the history is billed again.** A chat-completions style API is stateless: the model sees only what is in the request, so the loop must send the whole conversation each time. Provider-side prompt caching does not change that contract. It lets the provider reuse the work it did on a prefix it has seen recently, and bills that part at a lower rate. Two documentation pages were opened for this lesson (2026-12-27); treat what follows as the state on that date.

- *OpenAI* ([prompt caching guide](https://developers.openai.com/api/docs/guides/prompt-caching)): caching applies to a prefix match, so static content must come first and variable content last; the page gives 1,024 visible tokens as the minimum on the models it names, a default cache lifetime of about 30 minutes, cached input discounted by "up to 95%", and a `cached_tokens` count in the usage details of the response. It also gives separate rates for cache reads and writes on newer models; read the current table before computing anything.
- *Anthropic* ([prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)): caching is switched on with `cache_control` markers, the prefix is built in the order tools, then system, then messages, the default lifetime is 5 minutes with a 1-hour option, writes cost 1.25 times (5 minutes) or 2 times (1 hour) the base input price, and reads cost 0.1 times; the usage fields are `cache_creation_input_tokens` and `cache_read_input_tokens`.

Two consequences for the design of a prompt. A tool list is part of the prefix, so adding or reordering a tool invalidates everything after it. And the time-to-live means a quiet agent loses its cache between calls: a loop that waits for a human (Lesson 13) for longer than the lifetime pays the full price on resume.

**Why not just cache everything.** Writing to a cache costs more than not caching, per Program 3's "timestamp first" row. Caching pays when a prefix is reused soon and often. For a prompt called once an hour it is a loss under write pricing.

**Compression, truncation and summaries.** These lower both cost and latency and can silently lower quality. Truncate observations at the source when you can (a SQL tool that returns 20 rows and the count, not 20,000), because the model needs the shape of a large result, not its bytes. Keep the last few steps in full, as Program 1 does, since the model most often needs the latest. Summaries add a model call, lose detail and can carry an earlier mistake forward as fact; use them when the run is long and re-checkable, and measure the task-success rate with and without. A "memory" that is searched on demand (Lesson 11) trades the same detail for a lookup.

**Latency is mostly output and sequence.** Input tokens are processed in parallel, so a long prompt costs less time per token than a long answer, as Section 5 shows on a CPU. For an interactive agent, three things matter more than a faster model: fewer sequential steps (batch independent tool calls in one turn), shorter outputs (a terse thought format), and showing progress while it works (streaming the first tokens makes a slow run feel faster, but changes no total). A pure-read tool called with identical arguments should be cached in the harness for the length of a run, and only for such tools.

**Budgets are part of the loop.** A run should carry limits on steps (Lesson 7), tokens, money and wall-clock, checked **before** each model call and each tool call, never after, because a call that is already running cannot be refunded. When a limit is hit, end the run with a named status and the partial result (`STOPPED: token budget`) so a person can see why; do not let the model decide whether to continue past a budget. A per-user or per-tenant limit is the same check against a different counter.

**Routing and the cheap model.** A cheap-first cascade works when the check is cheaper and more reliable than the model it protects. Good checks are structural: the answer parses against a schema, the SQL runs, the cited line exists, the unit tests pass. A model grading a model is a weaker check, and Program 4 shows how fast the benefit vanishes as the check gets looser. Another routing form needs no check: a rule picks the model by task type (classification to the small model, planning to the large one), which is what the routing pattern of Lesson 14 does.

**What not to optimise first.** A cheaper model on the planning step, a more aggressive summary, or a shorter system prompt each risk quality for savings you may not need. Measure first: log input tokens, cached tokens, output tokens, latency and status per call; look at the distribution (the worst 1% of runs is usually the whole story); then pull the lever that targets the largest slice.

---

## 7. Hands-On Lab: Find the Slice, Break the Cache

**Goal.** Compute the growth law by hand, check it by running code, break a cache on purpose and set a budget that fires.

**Setup.** Programs 1 to 4 and the CLI report. Programs 1 and 3 need `tiktoken`.

### Step 1: the growth formula

For constant-size observations, the total input over `k` steps is `k * P + d * k * (k - 1) / 2`. With `P = 555` and `d = 800` (a constructed round number), compute it for `k` = 6, 12 and 24 by hand, then check.

```text
k= 6: formula    15330  summed    15330  share that is re-sent history 78%
k=12: formula    59460  summed    59460  share that is re-sent history 89%
k=24: formula   234120  summed   234120  share that is re-sent history 94%
```

Doubling the steps from 12 to 24 multiplies the input by about 3.9, not 2, and the history is the overwhelming majority of what is billed.

### Step 2: break the cache yourself

In Program 3 add a fifth variant, `tool order by name`, which sorts the tools by name in reverse before building the prompt (so the order is different from the original but the same on every call). **Predict** its hit share before you run it, then run it. You can add the branch by hand, or let this helper write `p3_sorted.py` for you. A correct prediction needs one fact from Section 4: only the shared prefix matters, not the content.

```python
# Lab helper: make p3_sorted.py = p3.py plus a fifth variant whose tool order is sorted by name (reversed), the same on every call.
src = open("p3.py", encoding="utf-8").read()
new_branch = '    if variant == "tool order by name":\n        tools.sort(key=lambda t: t["name"], reverse=True)\n        return SYSTEM + json.dumps(tools) + "\\nGoal: find why latency rose" + hist\n'
src = src.replace('    if variant == "stable prefix":', new_branch + '    if variant == "stable prefix":', 1)
src = src.replace('("stable prefix", "timestamp first"', '("stable prefix", "tool order by name", "timestamp first"', 1)
open("p3_sorted.py", "w", encoding="utf-8", newline="\n").write(src)
```

```text
variant            tokens sent  tokens read from cache  hit share  cost (made-up)
stable prefix            23784                   18945      79.7%         0.00794
tool order by name       23784                   18945      79.7%         0.00794
timestamp first          24048                       0       0.0%         0.03006
```

The new order is the same on every call, so the prompts still share a prefix and the hit share is identical to the stable prefix's, 79.7%. Any order works if it is the same every time. The bug in "reshuffled" was the change between calls, not the order.

### Step 3: a budget that fires

Add a token-budget check to Program 1's episode so that a run stops, with a named status, before the call that would exceed 40,000 input tokens in total.

```text
STOPPED: input budget 40000 before step 10 | steps run: 9 | input tokens used: 34967
```

The check runs before each call, using the size the next call would have, which is known because the prompt is built before it is sent. A check after the call would spend the money first.

### Change one thing and predict

In Program 4 change `C_CHECK` from 0.05 to 1.50, a check that is itself a call to a model half as dear as the large one. **Predict** which of the four checks still beat the large model on cost.

<details>
<summary>Answer</summary>

The cascade needs `C_SMALL + C_CHECK + (1 - q) * C_LARGE < C_LARGE`, which at `C_CHECK = 1.50` is `1.7 < q * 3.0`, so the check must accept more than 0.567 of tasks. The "sharp" check (q = 0.695), "loose" (0.785) and "blind" (1.0) still do, and "timid" (q = 0.365) no longer does: its cost becomes 0.2 + 1.5 + 0.635 * 3.0 = 3.605 against 3.0 for the large model alone. Run it to confirm.

```text
all large : accuracy 0.920  cost 3.000     all small: accuracy 0.700  cost 0.200
check quality              accepted  accuracy    cost   simulated: accepted, accuracy, cost
sharp (tpr .95, fpr .10)      0.695     0.946   2.615   0.696, 0.946, 2.613
loose (tpr .95, fpr .40)      0.785     0.863   2.345   0.786, 0.863, 2.343
blind (accepts all)           1.000     0.700   1.700   1.000, 0.701, 1.700
timid (tpr .50, fpr .05)      0.365     0.934   3.605   0.366, 0.935, 3.603
cascade beats all-large on cost when C_SMALL + C_CHECK < q * C_LARGE, i.e. q > 0.567
```

A cheap-first design is a bet that the first answer is accepted often enough to pay for the check. Raise the check's price or lower its acceptance and the bet turns over.
</details>

### Stretch

Make Program 2's `cached_lookup` safe for a tool whose answer changes: add a time-to-live of 5 seconds (store the time with each value and refetch when older). Test it with a stand-in tool that returns a counter. No solution is given.

### What you should have noticed

The history, not the model's price, is most of the input bill, and it grows with the square of the steps. The cache is the lever with no cost to quality, and a timestamp at the front throws it away entirely. Parallel calls help only where the plan is independent. A cascade is exactly as good as its check. And every control, whether a budget, a deadline or a step limit, is cheapest to enforce before the call.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The cache hit rate was high last week and is near zero today.</b></summary>

**Situation.** Usage exports show the cached share of input tokens dropped from about 85% to about 0% after a release. Output quality is unchanged.

**Question.** What do you check, in what order?

**Answer.** Diff the first 1,500 tokens of a prompt from before the release against one after it. Anything that varies between calls and sits in the front is the cause: a timestamp or request id in the system prompt, a tool list in a different order (a dictionary built from a set), a feature flag, a user name before the instructions. Move variable content after the stable part, sort anything that must be listed, and re-run the CLI report on a day of traffic. A check in CI that builds two prompts for two requests and asserts that their first N tokens are equal is a cheap regression guard.
</details>

<details>
<summary><b>Checkpoint 2: One run in a hundred costs thirty times the median.</b></summary>

**Situation.** The average cost per run looks fine. The 99th percentile is far above it.

**Question.** What do you look at, and what guards do you add?

**Answer.** Look at the traces of those runs with the detectors of Lesson 15: the usual causes are a repeated call, a loop to the step limit, or one enormous observation that is re-sent every step. Add a per-run token and money budget checked before each call, an observation size cap at the tool, and a repeat-call stop. Alert on the tail (p99 input tokens per run), not the mean. A budget that stops a run with a named status is better than a cap that is only noticed on the invoice.
</details>

<details>
<summary><b>Checkpoint 3: The agent is slow and the model is not the reason.</b></summary>

**Situation.** Each run takes 14 seconds. Model time is about 4 seconds. The remaining 10 come from a sequence of tool calls.

**Question.** What can you change without touching the model?

**Answer.** Check whether the calls are independent: if the model asked for three lookups across three turns, let it request them in one turn and run them in parallel (the time becomes that of the slowest). Cache pure read-only tools within a run. Put a deadline on each tool call, so a slow service cannot take the whole budget. Then check the dependent calls: if the first always determines the second, a single combined tool may replace two. Re-measure with the same traces and compare the median and the 95th percentile.
</details>

---

## Key takeaways

- **Why does an agent get expensive faster than its step count?** Each step re-sends everything before it, so total input grows with the square of the steps: in the example, 12 calls sent 61,338 tokens, not the 6,660 that the prefix alone would suggest.
- **Which lever has no cost in accuracy?** Prompt caching, because it changes only how the unchanged prefix is billed, which is why it comes before any pruning that might remove something the model needs.
- **What makes a cache miss?** Anything that differs from the previous prompt before the end of the shared prefix: a timestamp first gave 0% hits and a cost above not caching at all, and a reshuffled tool list gave 0% because the shared part fell under the minimum.
- **Where do variable parts of a prompt go?** After everything that is stable: tools and system text first, then history, then the new observation, then anything that changes on every call.
- **When does a parallel tool call help?** When the calls are independent: four 300 ms lookups took 1.21 s in sequence and 0.30 s together, and two dependent ones took 0.60 s either way.
- **When is a result cache safe?** For a pure, read-only tool, for the length of a run or with a time-to-live; for a tool whose answer changes it returns wrong data quickly.
- **What decides whether a cheap-first cascade pays?** The check: with the same models, a sharp check gave 0.946 accuracy at 1.165 cost, a loose one 0.863 at 0.895 and a blind one 0.700 at 0.250, so measure the check before routing.
- **When is a budget checked?** Before each call, with the size of the call that is about to be made, and a run that hits it ends with a named status, not silently.

## Glossary: terms in one line

- **prefix**: the beginning of a prompt that is byte-identical from one call to the next, the only part a prompt cache can reuse.
- **prompt cache**: a provider feature that reuses work done on a recently seen prefix and bills it at a lower rate.
- **cache hit**: a call whose prefix was found in the cache, reported by the provider as cached input tokens.
- **time-to-live (TTL)**: how long a cached prefix is kept without being used again.
- **prefill**: the processing of the prompt before the first output token, parallel over the prompt.
- **decode**: producing output tokens one at a time, the slow part of a long answer.
- **observation cap**: a limit on the size of a tool's result before it enters the history.
- **cascade**: a cheap model answers first and a check decides whether a larger model is needed.
- **budget**: a limit on steps, tokens, money or time, checked before each call.
- **tail latency**: the time that the slowest few percent of runs take, often what users remember.

---

## Further Reading & Sources

Opened for this lesson (read on 2026-12-27). Prices and limits on these pages change, so read the current page before you rely on a number.

- [OpenAI: Prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching) - prefix matching, the minimum length, the default lifetime and the `cached_tokens` usage field.
- [Anthropic: Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) - `cache_control`, the order of tools, system and messages in the prefix, the two lifetimes and the usage fields.
- [Anthropic: Building effective agents](https://www.anthropic.com/engineering/building-effective-agents) - start simple, add steps only where they pay, and put stopping conditions on loops.
- Related lessons: [The Agent Loop: Termination and Limits](../07-the-agent-loop-termination-and-limits/README.md), [An Agent Design Pattern Catalog](../14-an-agent-design-pattern-catalog/README.md) and [Agent Failure Modes and Debugging](../15-agent-failure-modes-and-debugging/README.md).

---

## Next

Continue to **[Capstone Project](../17-capstone-project/README.md)** to put the loop, the tools, the approval gate, the failure detectors and the budgets together in one small agent with an evaluation.
