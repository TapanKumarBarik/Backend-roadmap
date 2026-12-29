# Sequential and Parallel Pipelines

> **Prerequisites:** [Multi-Agent Topologies Overview](../01-multi-agent-topologies-overview/README.md), [Swarm and Handoff Patterns](../05-swarm-and-handoff-patterns/README.md), and [LangGraph: Edges and Conditional Routing](../../11-langchain-and-langgraph/13-langgraph-edges-and-conditional-routing/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 80m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Sequential and Parallel Pipelines:**
> **If you know the steps when you write the program, write the steps; do not ask a model to rediscover them.** Put a check you can run (a schema, an invariant) between two sequential stages, and give every parallel fan-out a deadline and a rule for what happens when a branch is late or fails. A wait-for-all join is as slow as its slowest branch, and with 16 branches that is the 95th percentile of a single call more than half the time (about 56 percent, measured below).

---

After this lesson you can build a sequential pipeline whose stages are separated by gates, and measure what a gate catches and what it lets through (a scripted extractor, then a real local Qwen2.5-0.5B-Instruct that fails the gate in ways you can read). You can fan work out to parallel branches with `asyncio` and apply four join rules (wait for all, fail fast, quorum, fallback after a deadline) and a hedged call, on the real clock, and see that no task is left running. You can predict the wall time of a fan-out from its branches with the right formula (the serial part plus the slowest branch, not the even-split textbook formula), and you can reproduce the tail effect: with a fixed log-normal latency, a wait-for-all join at 16 branches has a median of 2,839 ms where one call has 1,100 ms. You can write the same pipeline as a LangGraph graph (fan-out along several edges, a reducer at the join) and tell when a "parallel" program is secretly serial. Where a model is used it is said each time: a scripted stand-in, or the local Qwen2.5-0.5B-Instruct. The code ran on **Python 3.12.14, langgraph 1.3.6, langchain-core 1.9.8, tiktoken 0.14.0** (Programs 1 to 3 and 5 to 7) and on **Python 3.13.14, torch 2.16.0 (CPU), transformers 5.27.1** (Program 4), on 2026-12-29. No key, no hosted model, no telemetry.

## 1. The question this lesson answers

Many systems that are called multi-agent are, once you read the code, a fixed list of steps with a model call in each: extract the fields, check them, score them, write the summary. The steps and their order are known when the program is written. Wrapping such a list in a supervisor that "decides" the next step adds a model call before every step, a longer history in every call, and a chance that the router skips a step. This lesson is about the alternative: **a pipeline**, which is a graph whose edges are written in code.

The question is: **when the topology is known in advance, what do sequential and parallel wiring cost and buy, and what has to be true for them to work?** Two halves. Sequential wiring is about correctness: a stage that reads the output of another stage inherits its mistakes, so the thing to build is the check between them. Parallel wiring is about time: independent work can overlap, but the join is where the time goes, because the barrier waits for the slowest branch and the slowest of many is slower than a typical one.

Anthropic's engineering article on building effective agents (opened for this lesson on 2026-12-29) names the same two patterns among its workflows. About prompt chaining it says the pattern "decomposes a task into a sequence of steps, where each LLM call processes the output of the previous one", that you can "add programmatic checks (see 'gate' in the diagram below) on any intermediate steps", and that the goal is "to trade off latency for higher accuracy, by making each LLM call an easier task". About parallelization it names two variations: **sectioning**, "breaking a task into independent subtasks run in parallel", and **voting**, "running the same task multiple times to get diverse outputs". This lesson takes no numbers from the article: every number below is from a program that ran here.

Everything that follows is built from small constructed pieces: an invoice with two line items, five checks with made-up latencies, a log-normal latency distribution chosen to look like a heavy-tailed service. None of it comes from a real system. Where a program uses a model it is the local Qwen2.5-0.5B-Instruct or a scripted function labelled as a stand-in.

---

## 2. Visual Mental Models

### A sequential pipeline with a gate between stages

```mermaid
flowchart TD
    A["Stage 1: extract fields"] --> G{"Gate: schema and invariants"}
    G -- pass --> B["Stage 2: compute from the fields"]
    G -- fail, repairs left --> A
    G -- fail, none left --> D["Dead letter: a person looks"]
```

A gate is ordinary code, not a model. It parses the output, checks types, and checks things that must be true whatever the model said (the line items sum to the total). On failure it either sends the exact error back for a bounded number of repairs or stops the item and puts it aside. The picture shows three exits, and the third is the important one: a pipeline that cannot reject an item will post it.

### A parallel fan-out with a join rule

```mermaid
flowchart TD
    S["Split: one input, several independent checks"] --> B1["Branch A"]
    S --> B2["Branch B"]
    S --> B3["Branch C"]
    B1 --> J{"Join rule"}
    B2 --> J
    B3 --> J
    J --> N["Next stage"]
```

The join rule is the part of a fan-out that people leave out. It answers: wait for every branch, or stop at the first failure, or continue once `q` of `m` branches have answered, or substitute a default for any branch that misses a deadline. Program 2 runs all four on the same five branches.

### Why the barrier gets slower as branches are added

```mermaid
flowchart TD
    X["Each call has its own latency, drawn from a heavy tail"] --> M["Barrier time is the maximum of m draws"]
    M --> P["Chance that at least one draw is in the tail: 1 minus 0.95 to the power m"]
    P --> R["m = 16: the tail is the usual case, not the rare one"]
```

This is the effect behind Program 3. A single call is slow, say, one time in twenty. Sixteen calls are not slow one time in twenty: the chance that at least one is slow is 56 percent. The median of the barrier moves up toward what used to be the tail of a single call.

---

## 3. Worked Example: Five Stages, Counted by Hand

A constructed resume-screening pipeline, with made-up latencies in milliseconds. Stage 1 parses the resume (1,200). Stage 2 runs three independent checks: work history (900), skills (1,400), plagiarism (1,100). Stage 3 writes the summary (800). Nothing about this is measured on a real service; the numbers are chosen so the arithmetic is easy to follow, and the code at the end of this section checks the arithmetic.

**Serial.** 1,200 + 900 + 1,400 + 1,100 + 800 = **5,400 ms**.

**Parallel checks.** The three checks overlap, so the middle stage costs as much as its slowest branch: 1,200 + 1,400 + 800 = **3,400 ms**. The speedup is 5,400 / 3,400 = **1.59**.

**What the textbook formula says.** Amdahl's law with serial fraction `s` and `m` equal parallel parts predicts `1 / (s + (1 - s) / m)`. Here the serial part (parse and summary) is 2,000 of 5,400 ms, so `s = 0.370`, and with `m = 3` the formula gives **1.72**. The measured value in the pipeline is 1.59, lower, because the three branches are **not equal**: the parallel part takes as long as the slowest, 1,400 ms, not a third of the 3,400 ms of work. The ceiling `1 / s` is 2.70 however many branches you add. The right prediction for a fan-out is "serial part plus slowest branch", and Amdahl's even split is the optimistic bound. Lab step 3 measures this on a real LangGraph graph.

**A deadline.** Suppose the skills check has a 1,000 ms deadline and a fallback value (a neutral score marked as degraded). The middle stage then costs at most 1,000 ms: 1,200 + 1,000 + 800 = **3,000 ms**, a speedup of 1.80, bought by accepting a degraded answer from one branch when it is slow.

**How many calls and what they cost.** The pipeline makes five model calls. A router that chooses the next step before each of the five steps would make 11 (five routers, five steps, one final "done"); Program 6 counts the input tokens the two designs send.

**The tail.** If each check is slower than its own 95th percentile one time in twenty, the chance that at least one of three is is 1 - 0.95^3 = 0.143; for 16 checks it is 1 - 0.95^16 = 0.560. That number is the center of Program 3.

```text
serial 5400 ms | parallel 3400 ms | speedup 1.588
serial fraction 0.37 | ceiling 1/s 2.7 | even-split Amdahl for m=3 1.723
with a 1000 ms deadline and a fallback on the slow check: 3000 ms, speedup 1.8
P(at least one of 16 calls above its own p95) = 0.5599 | of 3: 0.1426
```

The worked example is the whole lesson in miniature: gates for correctness, a join rule and a deadline for time, and a formula for what the overlap can buy.

---

## 4. Runnable Python Example: Seven Programs

Programs 1, 2, 3, 6 and 7 use only the standard library (Program 6 also needs `tiktoken`). Program 4 needs `torch` and `transformers` and a local copy of `Qwen/Qwen2.5-0.5B-Instruct`. Program 5 needs `langgraph`. Timings are from a laptop that was running other work at the same time, so they carry noise of tens of milliseconds, and the Windows timer ticks about every 15 ms; trust the shape, not the third digit.

### Program 1: a sequential pipeline, ungated and gated

A scripted extractor (a stand-in for the model, so the loop is deterministic) reads six invoices. For each it behaves correctly, or with one of three typical faults: a wrong declared total, prose around the JSON, a missing id. INV-5 is wrong on every attempt, to show the dead letter. Stage 2 and stage 3 trust the declared total and post `total` and `tax`.

```python
# Program 1: a three-stage invoice pipeline with scripted stages (a scripted stand-in for the model), ungated and gated.
import json

INVOICES = [  # (id, true item amounts)
    ("INV-1", [120, 80]), ("INV-2", [50, 25, 25]), ("INV-3", [300]),
    ("INV-4", [10, 20, 30]), ("INV-5", [75, 75]), ("INV-6", [40, 60]),
]
# what the scripted extractor returns on attempt 0, 1, 2 (a list of "behaviours"); "ok" means correct
BEHAVIOUR = {
    "INV-1": ["ok"], "INV-2": ["wrong_total", "ok"], "INV-3": ["ok"],
    "INV-4": ["not_json", "ok"], "INV-5": ["wrong_total", "wrong_total", "wrong_total"], "INV-6": ["missing_id", "ok"],
}
def extract(inv_id, items, attempt, feedback):
    b = BEHAVIOUR[inv_id][min(attempt, len(BEHAVIOUR[inv_id]) - 1)]
    doc = {"invoice_id": inv_id, "items": [{"usd": x} for x in items], "declared_total": sum(items)}
    if b == "wrong_total": doc["declared_total"] = 999
    if b == "missing_id": del doc["invoice_id"]
    return "Here is the JSON: " + json.dumps(doc) if b == "not_json" else json.dumps(doc)

def gate(text):
    try: d = json.loads(text)
    except Exception as e: return None, f"not valid JSON ({type(e).__name__})"
    if not isinstance(d.get("invoice_id"), str): return None, "missing invoice_id"
    if not d.get("items"): return None, "no items"
    s = sum(i["usd"] for i in d["items"])
    if s != d["declared_total"]: return None, f"sum(items)={s} != declared_total={d['declared_total']}"
    return d, "ok"

def run(use_gate, max_repairs=2):
    ledger, dead, calls = [], [], 0
    for inv_id, items in INVOICES:
        feedback, doc = None, None
        for attempt in range(max_repairs + 1):
            text = extract(inv_id, items, attempt, feedback); calls += 1
            if not use_gate:
                try: doc = json.loads(text)
                except Exception: doc = None
                break
            doc, why = gate(text)
            if doc: break
            feedback = why
            print(f"   gate rejected {inv_id} attempt {attempt}: {why}")
        if doc is None: dead.append(inv_id); continue
        total = doc.get("declared_total")                      # stage 2 trusts the field
        ledger.append((inv_id, total, round(total * 0.10, 2), total == sum(items)))   # stage 3 posts it
    return ledger, dead, calls

for use_gate in (False, True):
    print(f"--- gate={use_gate}")
    ledger, dead, calls = run(use_gate)
    for row in ledger: print("   posted", row)
    wrong = [r[0] for r in ledger if not r[3]]
    print(f"   extractor calls={calls}  posted={len(ledger)}  posted with a wrong total={wrong}  dead-letter={dead}")
```

```text
--- gate=False
   posted ('INV-1', 200, 20.0, True)
   posted ('INV-2', 999, 99.9, False)
   posted ('INV-3', 300, 30.0, True)
   posted ('INV-5', 999, 99.9, False)
   posted ('INV-6', 100, 10.0, True)
   extractor calls=6  posted=5  posted with a wrong total=['INV-2', 'INV-5']  dead-letter=['INV-4']
--- gate=True
   gate rejected INV-2 attempt 0: sum(items)=100 != declared_total=999
   gate rejected INV-4 attempt 0: not valid JSON (JSONDecodeError)
   gate rejected INV-5 attempt 0: sum(items)=150 != declared_total=999
   gate rejected INV-5 attempt 1: sum(items)=150 != declared_total=999
   gate rejected INV-5 attempt 2: sum(items)=150 != declared_total=999
   gate rejected INV-6 attempt 0: missing invoice_id
   posted ('INV-1', 200, 20.0, True)
   posted ('INV-2', 100, 10.0, True)
   posted ('INV-3', 300, 30.0, True)
   posted ('INV-4', 60, 6.0, True)
   posted ('INV-6', 100, 10.0, True)
   extractor calls=11  posted=5  posted with a wrong total=[]  dead-letter=['INV-5']
```

**Reading the output.**

- **Without a gate, two of five posted invoices carry a wrong total** (INV-2 and INV-5, both 999 where the items sum to 100 and 150), and the tax stage computed 99.9 on them without complaint. Nothing raised an error: the JSON was valid, the types were right, and the number was wrong. Stage 2 cannot know.
- **INV-4 was lost, not posted wrongly**: the ungated version's JSON parse failed on the prose around the object and the invoice fell into the dead list, with no reason recorded. INV-6 was posted from a record that had **no invoice id** (the row's id comes from the loop, which hides it). An ungated pipeline fails in the places you do not look.
- **With the gate, no posted invoice is wrong.** It rejected six attempts, the repairs fixed three invoices (INV-2, INV-4 and INV-6 each passed on the second attempt), and INV-5, which the scripted extractor gets wrong every time, ended in the dead letter after three attempts.
- **The price is calls**: 11 extractor calls instead of 6. A gate is not free; it spends model calls on the repairs. In exchange the pipeline either posts a checked invoice or says that it did not.
- **The repair loop is bounded** (`max_repairs=2`). An unbounded loop around a model that keeps making the same mistake is an infinite loop with a bill. INV-5 shows the bound doing its job.
- **This extractor is scripted.** Whether a real model repairs its output when told the error is a question about the model, and Program 4 measures it for one small real model.

### Program 2: five join rules on the real clock

Five scripted branches with fixed latencies, one of which (`pricing`) raises an HTTP 503 after 80 ms and one of which (`clause_risk`) takes 900 ms, longer than a 400 ms deadline. Each rule is a small `asyncio` function. Every run measures wall time with `time.perf_counter()`. The last line counts the tasks still alive, which is the check for the leak that comes from forgetting to cancel.

```python
# Program 2: five scripted branches on the real clock. Serial, wait-all, fail_fast, quorum, fallback_tier and a hedged call.
import asyncio, time
# (name, latency in real ms, outcome, score)
BRANCHES = [("pii", 120, "ok", 0.05), ("sanctions", 180, "ok", 0.10), ("clause_risk", 900, "timeout", None),
            ("gdpr", 150, "ok", 0.15), ("pricing", 80, "503", None)]
DEADLINE = 400  # ms

async def call(name, ms, outcome, score):
    await asyncio.sleep(ms / 1000)
    if outcome == "503": raise RuntimeError(f"{name}: HTTP 503")
    return name, score
def now(): return time.perf_counter()

async def serial():
    t = now(); out = []
    for b in BRANCHES:
        try: out.append(await call(*b))
        except RuntimeError as e: out.append((b[0], str(e)))
    return out, now() - t

async def wait_all():
    t = now(); out = await asyncio.gather(*(call(*b) for b in BRANCHES), return_exceptions=True)
    return out, now() - t

async def fail_fast():
    t = now(); tasks = [asyncio.create_task(call(*b)) for b in BRANCHES]
    try:
        for fut in asyncio.as_completed(tasks): await fut
    except RuntimeError as e:
        for x in tasks: x.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        return f"aborted: {e}", now() - t

async def quorum(q=3):
    t = now(); tasks = [asyncio.create_task(call(*b)) for b in BRANCHES]; ok = []
    for fut in asyncio.as_completed(tasks):
        try: ok.append(await fut)
        except RuntimeError: continue
        if len(ok) >= q: break
    for x in tasks: x.cancel()
    await asyncio.gather(*tasks, return_exceptions=True)
    return ok, now() - t

async def fallback_tier():
    t = now(); tasks = {b[0]: asyncio.create_task(call(*b)) for b in BRANCHES}
    done, pending = await asyncio.wait(tasks.values(), timeout=DEADLINE / 1000)
    for p in pending: p.cancel()
    await asyncio.gather(*pending, return_exceptions=True)
    out = []
    for name, task in tasks.items():
        if task in done and not task.exception(): out.append(task.result())
        else: out.append((name, "FALLBACK 0.50"))
    return out, now() - t

async def hedged(hedge_after=0.15):
    # a call whose first attempt is slow (600 ms) and whose second attempt is fast (100 ms)
    attempts = iter([0.6, 0.1]); t = now()
    async def one(): await asyncio.sleep(next(attempts)); return "answer"
    primary = asyncio.create_task(one())
    done, _ = await asyncio.wait({primary}, timeout=hedge_after)
    if done: return primary.result(), now() - t, "no hedge"
    backup = asyncio.create_task(one())
    done, pending = await asyncio.wait({primary, backup}, return_when=asyncio.FIRST_COMPLETED)
    for p in pending: p.cancel()
    await asyncio.gather(*pending, return_exceptions=True)          # let the cancelled loser finish cancelling
    return next(iter(done)).result(), now() - t, "hedged, loser cancelled"

async def main():
    print("branch latencies (ms):", {b[0]: (b[1], b[2]) for b in BRANCHES}, "| deadline", DEADLINE, "ms")
    for label, fn in (("serial", serial), ("wait_all", wait_all), ("fail_fast", fail_fast), ("quorum 3", quorum), ("fallback_tier", fallback_tier)):
        out, dt = await fn()
        shown = out if isinstance(out, str) else [o if isinstance(o, tuple) else ("EXC", str(o)) for o in out]
        print(f"{label:<14} {dt*1000:6.0f} ms  {shown}")
    out, dt, how = await hedged(); print(f"{'hedged call':<14} {dt*1000:6.0f} ms  {out} ({how})")
    left = [t for t in asyncio.all_tasks() if t is not asyncio.current_task()]
    print("tasks still running at the end:", len(left))
asyncio.run(main())
```

```text
branch latencies (ms): {'pii': (120, 'ok'), 'sanctions': (180, 'ok'), 'clause_risk': (900, 'timeout'), 'gdpr': (150, 'ok'), 'pricing': (80, '503')} | deadline 400 ms
serial           1508 ms  [('pii', 0.05), ('sanctions', 0.1), ('clause_risk', None), ('gdpr', 0.15), ('pricing', 'pricing: HTTP 503')]
wait_all          954 ms  [('pii', 0.05), ('sanctions', 0.1), ('clause_risk', None), ('gdpr', 0.15), ('EXC', 'pricing: HTTP 503')]
fail_fast         127 ms  aborted: pricing: HTTP 503
quorum 3          184 ms  [('pii', 0.05), ('gdpr', 0.15), ('sanctions', 0.1)]
fallback_tier     462 ms  [('pii', 0.05), ('sanctions', 0.1), ('clause_risk', 'FALLBACK 0.50'), ('gdpr', 0.15), ('pricing', 'FALLBACK 0.50')]
hedged call       291 ms  answer (hedged, loser cancelled)
tasks still running at the end: 0
```

**Reading the output.**

- **Serial is the sum, wait-all is the maximum.** The latencies sum to 1,430 ms and the program measured 1,508; the slowest branch is 900 ms and wait-all took 954. The overlap saved about 550 ms here, and every millisecond of the rest is `clause_risk`, which is one branch.
- **`gather(..., return_exceptions=True)` hides the failure in the result list.** The 503 came back as an element of the list (`EXC`), not as an exception. A fan-out that forgets to look at that list posts a result built from four of five checks. If a branch is mandatory, the code must look.
- **`fail_fast` stopped at 127 ms**, the time of the first failure (80 ms plus timer noise), and cancelled the other four. That is the right rule for an all-or-nothing step, and the wrong rule for an advisory branch, where one 503 aborts a request that three good checks could have answered.
- **`quorum 3` returned the first three good answers at 184 ms** (pii at 120, gdpr at 150, sanctions at 180) and cancelled the rest. The result is a smaller set of answers, produced sooner. It is only valid when the missing branches are not needed.
- **`fallback_tier` waited for the deadline** (400 ms plus noise), then put a neutral value, labelled as a fallback, in place of the two branches that did not answer in time: `clause_risk` (too slow) and `pricing` (failed). Its latency is bounded by the deadline whatever the branches do, and the consumer still gets five slots.
- **The hedged call** started a second attempt after 150 ms because the first had not answered, took the first answer (the second attempt, 100 ms later, so about 250 ms plus noise) and cancelled the loser. Without the hedge this call would have taken 600 ms. In this program the second attempt is scripted to be fast; that is what a hedge hopes for, not what it guarantees.
- **Zero tasks left**: every rule awaits its cancelled tasks, so none is still alive when `main` returns. A rule that cancelled without awaiting left one task running in an earlier version of this program, which is how I know the last line can fail.

### Program 3: the tail of a wait-for-all join, and Amdahl's table

One call's latency is drawn from a log-normal distribution with median 1,100 ms and shape 0.55 (a stand-in distribution chosen for its heavy right tail; not a measurement of any service). For `m` branches the program takes 20,000 trials and reports the median and the 99th percentile of the **maximum**, the fraction of trials in which the maximum exceeded the single-call 95th percentile (compared with `1 - 0.95^m`), the 99th percentile of a quorum that waits for `m - 2` branches, and the 99th percentile when a call slower than 1,800 ms is hedged with a second call (and what fraction of calls that adds). Then Amdahl's table.

```python
# Program 3: tail latency of a wait-all fan-out (Monte Carlo, seeded), against 1 - p**m, with quorum and hedging; plus Amdahl.
import math, random
MEDIAN, SIGMA, HEDGE_AT, TRIALS = 1100.0, 0.55, 1800.0, 20000
draw = lambda rng: math.exp(math.log(MEDIAN) + rng.gauss(0.0, SIGMA))      # one call's latency in ms: a log-normal (a stand-in distribution)
def pct(v, p): return v[min(len(v) - 1, math.ceil(p * len(v)) - 1)]
rng = random.Random(7)
single = sorted(draw(rng) for _ in range(200000)); P95 = pct(single, 0.95)
print(f"single call: p50={pct(single,.5):.0f} ms  p95={P95:.0f} ms  p99={pct(single,.99):.0f} ms  (200,000 draws, seed 7)")
print(f"{'m':>3} {'wait_all p50':>13} {'wait_all p99':>13} {'P(some > single p95)':>21} {'1-0.95^m':>9} {'quorum m-2 p99':>15} {'hedged p99':>11} {'extra calls':>12}")
for m in (1, 2, 4, 8, 16, 32):
    rng = random.Random(100 + m); wa, qu, he = [], [], []; over = 0; hedged_calls = 0
    q = max(1, m - 2)
    for _ in range(TRIALS):
        xs = sorted(draw(rng) for _ in range(m))
        wa.append(xs[-1]); qu.append(xs[q - 1]); over += xs[-1] > P95
        hs = []
        for x in xs:
            if x > HEDGE_AT: hedged_calls += 1; hs.append(min(x, HEDGE_AT + draw(rng)))
            else: hs.append(x)
        he.append(max(hs))
    wa.sort(); qu.sort(); he.sort()
    print(f"{m:>3} {pct(wa,.5):>10.0f} ms {pct(wa,.99):>10.0f} ms {over/TRIALS:>21.3f} {1-0.95**m:>9.3f} {pct(qu,.99):>12.0f} ms {pct(he,.99):>8.0f} ms {hedged_calls/(TRIALS*m):>11.1%}")
print("--- Amdahl: speedup of a pipeline with serial fraction s on m parallel branches")
print(f"{'s':>5} " + " ".join(f"m={m:<4}" for m in (1, 2, 4, 8, 16, 1000)) + "  ceiling 1/s")
for s in (0.05, 0.1, 0.25, 0.5):
    print(f"{s:>5} " + " ".join(f"{1/(s+(1-s)/m):<6.2f}" for m in (1, 2, 4, 8, 16, 1000)) + f"  {1/s:.1f}")
```

```text
single call: p50=1102 ms  p95=2726 ms  p99=3950 ms  (200,000 draws, seed 7)
  m  wait_all p50  wait_all p99  P(some > single p95)  1-0.95^m  quorum m-2 p99      hedged p99  extra calls
  1       1100 ms       3864 ms                 0.051     0.050         3864 ms     3128 ms       19.1%
  2       1484 ms       4536 ms                 0.095     0.098         2206 ms     3385 ms       18.4%
  4       1895 ms       5073 ms                 0.179     0.185         1974 ms     3623 ms       18.3%
  8       2372 ms       5742 ms                 0.336     0.337         2606 ms     3887 ms       18.6%
 16       2839 ms       6515 ms                 0.554     0.560         3129 ms     4244 ms       18.5%
 32       3362 ms       7275 ms                 0.804     0.806         3679 ms     4448 ms       18.5%
--- Amdahl: speedup of a pipeline with serial fraction s on m parallel branches
    s m=1    m=2    m=4    m=8    m=16   m=1000  ceiling 1/s
 0.05 1.00   1.90   3.48   5.93   9.14   19.63   20.0
  0.1 1.00   1.82   3.08   4.71   6.40   9.91    10.0
 0.25 1.00   1.60   2.29   2.91   3.37   3.99    4.0
  0.5 1.00   1.33   1.60   1.78   1.88   2.00    2.0
```

**Reading the output.**

- **The simulation agrees with the formula.** The fraction of trials where the slowest of `m` calls exceeded one call's 95th percentile (2,726 ms) is 0.051, 0.095, 0.179, 0.336, 0.554, 0.804 for `m` = 1, 2, 4, 8, 16, 32, against `1 - 0.95^m` = 0.050, 0.098, 0.185, 0.337, 0.560, 0.806. The small gaps are Monte Carlo noise with 20,000 trials.
- **The median of a wait-all join climbs with `m`**: 1,100 ms for one branch, 1,895 for four, 2,839 for sixteen, 3,362 for thirty-two. Sixteen branches make the median 2.6 times slower than a single call, with no change in the service. The 99th percentile goes from 3,864 to 6,515 ms.
- **A quorum of `m - 2` cuts the tail but not for small `m`.** At `m = 16` it needs 14 answers and its 99th percentile is 3,129 ms against 6,515 for wait-all. For `m = 1` and `m = 2` the quorum is `max(1, m - 2) = 1`, so at `m = 1` it is the same as wait-all and at `m = 2` it is the faster of two. The cost of a quorum is that you do not get the slow answers.
- **Hedging at 1,800 ms** (this is the 80th percentile of the single-call distribution, so it fires often) brings the 99th percentile to 4,244 ms at `m = 16`, with no answer dropped, and it **adds about 18.5 percent more calls**. A hedge threshold is a trade: a lower threshold cuts more tail and sends more duplicate requests (Lab step 2 sweeps it).
- **Amdahl's ceiling is `1 / s`.** With a quarter of the time serial, 1,000 branches give 3.99 and 16 give 3.37; adding branches past 8 buys little. With `s = 0.05` the ceiling is 20 and 16 branches reach 9.14. The table assumes equal branches, which the worked example showed is optimistic.
- **The distribution is a stand-in.** A real service has its own tail, and the shape of the table, not these numbers, is what carries over: measure your own single-call percentiles and plug them in.

### Program 4: the gate with a real small model, and threads on a CPU

This program uses a real local model: **Qwen2.5-0.5B-Instruct** through `transformers`, on the CPU, greedy decoding, four torch threads. Eight constructed invoices, written as one sentence each; the extractor is asked for JSON. The gate is the one from Program 1 (parse, schema, sum of items equals declared total), with up to two repairs in which the exact gate message is sent back to the model. The program runs the extraction twice: with the plain instruction, and with the same instruction plus one worked example. Then it times three independent short generations serially and in three threads.

A small model fails in ways a large one may not, and the reverse, so read the results as a measurement of this model on these eight texts, not as a statement about models in general.

```python
# Program 4: the gate with a REAL small local model (Qwen2.5-0.5B-Instruct, CPU, greedy), then 1 vs 3 threads on the same machine.
import json, os, re, sys, time, threading
os.environ["HF_HUB_OFFLINE"] = "1"; os.environ["TOKENIZERS_PARALLELISM"] = "false"
import torch, transformers
from transformers import AutoModelForCausalLM, AutoTokenizer
torch.set_num_threads(4)
print("torch", torch.__version__, "| transformers", transformers.__version__, "| python", sys.version.split()[0], "| threads", torch.get_num_threads())
NAME = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME); model = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
def chat(messages, max_new=140):
    ids = tok.apply_chat_template(messages, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    with torch.no_grad(): out = model.generate(**ids, max_new_tokens=max_new, do_sample=False)
    return tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True)
SYSTEM0 = 'Extract the invoice as JSON only, no other text: {"invoice_id": str, "items": [{"name": str, "usd": number}], "declared_total": number}. "usd" is the line amount (quantity times unit price). "declared_total" is the total due written in the text.'
EXAMPLE = ('\nExample. Text: "Invoice INV-0. Bolt x3 at 2 USD each; Nut x1 at 1 USD. Total due: 7 USD." Answer: '
           '{"invoice_id": "INV-0", "items": [{"name": "Bolt", "usd": 6}, {"name": "Nut", "usd": 1}], "declared_total": 7}')
# constructed invoices: (text, true_line_amounts)
INV = [("Invoice INV-11. Widget x2 at 15 USD each; Cable x1 at 40 USD. Total due: 70 USD.", [30, 40]),
       ("Invoice INV-12. Adapter x3 at 12 USD each; Case x1 at 9 USD; Shipping 5 USD. Total due: 50 USD.", [36, 9, 5]),
       ("Invoice INV-13. Monitor x1 at 210 USD. Total due: 210 USD.", [210]),
       ("Invoice INV-14. Pen x10 at 2 USD each; Notebook x4 at 3 USD each. Total due: 32 USD.", [20, 12]),
       ("Invoice INV-15. Lamp x2 at 25 USD each; Bulb x6 at 4 USD each; Delivery 10 USD. Total due: 84 USD.", [50, 24, 10]),
       ("Invoice INV-16. Chair x4 at 60 USD each. Total due: 240 USD.", [240]),
       ("Invoice INV-17. Mouse x2 at 18 USD each; Pad x2 at 7 USD each; Hub x1 at 30 USD. Total due: 80 USD.", [36, 14, 30]),
       ("Invoice INV-18. Tape x5 at 3 USD each; Glue x2 at 4 USD each. Total due: 23 USD.", [15, 8])]
def gate(text):
    m = re.search(r"\{.*\}", text, re.S)
    if not m: return None, "no JSON object found"
    try: d = json.loads(m.group(0))
    except Exception as e: return None, f"invalid JSON ({type(e).__name__})"
    try:
        s = sum(float(i["usd"]) for i in d["items"]); dt = float(d["declared_total"])
    except Exception as e: return None, f"schema problem ({type(e).__name__}: {e})"
    if abs(s - dt) > 0.005: return None, f"sum(items)={s:g} but declared_total={dt:g}"
    return d, "ok"
def extract_with_gate(text, max_repairs=2, log=None, system=None):
    msgs = [{"role": "system", "content": system}, {"role": "user", "content": text}]
    for attempt in range(max_repairs + 1):
        out = chat(msgs); d, why = gate(out)
        if log is not None: log.append((attempt, why))
        if d: return d, attempt + 1
        msgs += [{"role": "assistant", "content": out}, {"role": "user", "content": f"The check failed: {why}. Return the corrected JSON only."}]
    return None, max_repairs + 1
def part1(label, system):
    rows = []; t0 = time.perf_counter()
    for text, truth in INV:
        log = []; d, n = extract_with_gate(text, log=log, system=system)
        first_ok = log[0][1] == "ok"
        correct = d is not None and [float(i["usd"]) for i in d["items"]] == [float(x) for x in truth]
        rows.append((first_ok, d is not None, correct, n))
        print(f"  {text[8:14]} calls={n} gate log={[w[:34] for _, w in log]} true amounts={correct}", flush=True)
    print(f"{label}: first attempt passed the gate {sum(r[0] for r in rows)}/8 | after repairs {sum(r[1] for r in rows)}/8 | matches the truth {sum(r[2] for r in rows)}/8 | model calls {sum(r[3] for r in rows)} | {time.perf_counter()-t0:.0f} s", flush=True)
print("--- 1a. zero-shot prompt, gate with up to 2 repairs"); part1("zero-shot", SYSTEM0)
print("--- 1b. the same prompt plus one worked example"); part1("one-shot ", SYSTEM0 + EXAMPLE)
print("--- 2. three independent calls: serial vs three threads (this machine, CPU)")
PROMPTS = [[{"role": "user", "content": f"Write one sentence about {w}."}] for w in ("a compiler", "a cache", "a queue")]
t = time.perf_counter(); [chat(p, 40) for p in PROMPTS]; ser = time.perf_counter() - t
res = [None] * 3
def work(i): res[i] = chat(PROMPTS[i], 40)
th = [threading.Thread(target=work, args=(i,)) for i in range(3)]
t = time.perf_counter(); [x.start() for x in th]; [x.join() for x in th]; par = time.perf_counter() - t
print(f"serial {ser:.1f} s | 3 threads {par:.1f} s | ratio {ser/par:.2f}x")
```

```python
# Program 4: the gate with a REAL small local model (Qwen2.5-0.5B-Instruct, CPU, greedy), then 1 vs 3 threads on the same machine.
import json, os, re, sys, time, threading
os.environ["HF_HUB_OFFLINE"] = "1"; os.environ["TOKENIZERS_PARALLELISM"] = "false"
import torch, transformers
from transformers import AutoModelForCausalLM, AutoTokenizer
torch.set_num_threads(4)
print("torch", torch.__version__, "| transformers", transformers.__version__, "| python", sys.version.split()[0], "| threads", torch.get_num_threads())
NAME = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME); model = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
def chat(messages, max_new=140):
    ids = tok.apply_chat_template(messages, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    with torch.no_grad(): out = model.generate(**ids, max_new_tokens=max_new, do_sample=False)
    return tok.decode(out[0][ids["input_ids"].shape[1]:], skip_special_tokens=True)
SYSTEM0 = 'Extract the invoice as JSON only, no other text: {"invoice_id": str, "items": [{"name": str, "usd": number}], "declared_total": number}. "usd" is the line amount (quantity times unit price). "declared_total" is the total due written in the text.'
EXAMPLE = ('\nExample. Text: "Invoice INV-0. Bolt x3 at 2 USD each; Nut x1 at 1 USD. Total due: 7 USD." Answer: '
           '{"invoice_id": "INV-0", "items": [{"name": "Bolt", "usd": 6}, {"name": "Nut", "usd": 1}], "declared_total": 7}')
SYSTEM = SYSTEM0
# constructed invoices: (text, true_line_amounts)
INV = [("Invoice INV-11. Widget x2 at 15 USD each; Cable x1 at 40 USD. Total due: 70 USD.", [30, 40]),
       ("Invoice INV-12. Adapter x3 at 12 USD each; Case x1 at 9 USD; Shipping 5 USD. Total due: 50 USD.", [36, 9, 5]),
       ("Invoice INV-13. Monitor x1 at 210 USD. Total due: 210 USD.", [210]),
       ("Invoice INV-14. Pen x10 at 2 USD each; Notebook x4 at 3 USD each. Total due: 32 USD.", [20, 12]),
       ("Invoice INV-15. Lamp x2 at 25 USD each; Bulb x6 at 4 USD each; Delivery 10 USD. Total due: 84 USD.", [50, 24, 10]),
       ("Invoice INV-16. Chair x4 at 60 USD each. Total due: 240 USD.", [240]),
       ("Invoice INV-17. Mouse x2 at 18 USD each; Pad x2 at 7 USD each; Hub x1 at 30 USD. Total due: 80 USD.", [36, 14, 30]),
       ("Invoice INV-18. Tape x5 at 3 USD each; Glue x2 at 4 USD each. Total due: 23 USD.", [15, 8])]
def gate(text):
    m = re.search(r"\{.*\}", text, re.S)
    if not m: return None, "no JSON object found"
    try: d = json.loads(m.group(0))
    except Exception as e: return None, f"invalid JSON ({type(e).__name__})"
    try:
        s = sum(float(i["usd"]) for i in d["items"]); dt = float(d["declared_total"])
    except Exception as e: return None, f"schema problem ({type(e).__name__}: {e})"
    if abs(s - dt) > 0.005: return None, f"sum(items)={s:g} but declared_total={dt:g}"
    return d, "ok"
def extract_with_gate(text, max_repairs=2, log=None, system=None):
    msgs = [{"role": "system", "content": system or SYSTEM}, {"role": "user", "content": text}]
    for attempt in range(max_repairs + 1):
        out = chat(msgs); d, why = gate(out)
        if log is not None: log.append((attempt, why))
        if d: return d, attempt + 1
        msgs += [{"role": "assistant", "content": out}, {"role": "user", "content": f"The check failed: {why}. Return the corrected JSON only."}]
    return None, max_repairs + 1
def part1(label, system):
    rows = []; t0 = time.perf_counter()
    for text, truth in INV:
        log = []; d, n = extract_with_gate(text, log=log, system=system)
        first_ok = log[0][1] == "ok"
        correct = d is not None and [float(i["usd"]) for i in d["items"]] == [float(x) for x in truth]
        rows.append((first_ok, d is not None, correct, n))
        print(f"  {text[8:14]} calls={n} gate log={[w[:56] for _, w in log]} true amounts={correct}", flush=True)
    print(f"{label}: first attempt passed the gate {sum(r[0] for r in rows)}/8 | after repairs {sum(r[1] for r in rows)}/8 | matches the truth {sum(r[2] for r in rows)}/8 | model calls {sum(r[3] for r in rows)} | {time.perf_counter()-t0:.0f} s", flush=True)
print("--- 1a. zero-shot prompt, gate with up to 2 repairs"); part1("zero-shot", SYSTEM0)
print("--- 1b. the same prompt plus one worked example"); part1("one-shot ", SYSTEM0 + EXAMPLE)
print("--- 2. three independent calls: serial vs three threads (this machine, CPU)")
PROMPTS = [[{"role": "user", "content": f"Write one sentence about {w}."}] for w in ("a compiler", "a cache", "a queue")]
t = time.perf_counter(); [chat(p, 40) for p in PROMPTS]; ser = time.perf_counter() - t
res = [None] * 3
def work(i): res[i] = chat(PROMPTS[i], 40)
th = [threading.Thread(target=work, args=(i,)) for i in range(3)]
t = time.perf_counter(); [x.start() for x in th]; [x.join() for x in th]; par = time.perf_counter() - t
print(f"serial {ser:.1f} s | 3 threads {par:.1f} s | ratio {ser/par:.2f}x")
```

```text
torch 2.16.0+cpu | transformers 5.27.1 | python 3.13.14 | threads 4
--- 1a. zero-shot prompt, gate with up to 2 repairs
  INV-11 calls=3 gate log=['sum(items)=42 but declared_total=70', 'sum(items)=42 but declared_total=70', 'sum(items)=42 but declared_total=70'] true amounts=False
  INV-12 calls=3 gate log=["schema problem (KeyError: 'declared_total')", "schema problem (KeyError: 'declared_total')", "schema problem (KeyError: 'declared_total')"] true amounts=False
  INV-13 calls=1 gate log=['ok'] true amounts=True
  INV-14 calls=3 gate log=['sum(items)=14 but declared_total=32', 'sum(items)=14 but declared_total=32', 'sum(items)=14 but declared_total=32'] true amounts=False
  INV-15 calls=3 gate log=['sum(items)=29 but declared_total=84', "schema problem (KeyError: 'declared_total')", "schema problem (KeyError: 'declared_total')"] true amounts=False
  INV-16 calls=3 gate log=['sum(items)=60 but declared_total=240', 'sum(items)=60 but declared_total=240', "schema problem (KeyError: 'declared_total')"] true amounts=False
  INV-17 calls=3 gate log=["schema problem (KeyError: 'declared_total')", "schema problem (KeyError: 'declared_total')", "schema problem (KeyError: 'declared_total')"] true amounts=False
  INV-18 calls=3 gate log=["schema problem (KeyError: 'declared_total')", "schema problem (KeyError: 'declared_total')", "schema problem (KeyError: 'declared_total')"] true amounts=False
zero-shot: first attempt passed the gate 1/8 | after repairs 1/8 | matches the truth 1/8 | model calls 22 | 147 s
--- 1b. the same prompt plus one worked example
  INV-11 calls=1 gate log=['ok'] true amounts=True
  INV-12 calls=1 gate log=['ok'] true amounts=True
  INV-13 calls=1 gate log=['ok'] true amounts=True
  INV-14 calls=1 gate log=['ok'] true amounts=True
  INV-15 calls=1 gate log=['ok'] true amounts=True
  INV-16 calls=1 gate log=['ok'] true amounts=True
  INV-17 calls=1 gate log=['ok'] true amounts=True
  INV-18 calls=1 gate log=['ok'] true amounts=True
one-shot : first attempt passed the gate 8/8 | after repairs 8/8 | matches the truth 8/8 | model calls 8 | 46 s
--- 2. three independent calls: serial vs three threads (this machine, CPU)
serial 6.8 s | 3 threads 5.8 s | ratio 1.17x
```

**Reading the output.**

- **With the plain instruction the gate passed 1 invoice of 8 on the first attempt, and the repairs rescued none.** Seven invoices failed all three attempts and would have gone to the dead letter: 22 model calls for one good record. The failures fall in two groups. On the first attempt, three of the eight answers (INV-12, INV-17, INV-18) lacked the top-level `declared_total`, which the gate reports as a schema problem, and four (INV-11, INV-14, INV-15, INV-16) had items that did not sum to it: for INV-11 the sum of the items was 42 against a declared 70. The raw answer to INV-11, shown below, explains it.
- **The model wrote the quantity where the amount belongs and put `declared_total` inside each item.** For "Widget x2 at 15 USD each" it wrote `"usd": 2` (the quantity) and a stray `"declared_total": 30` inside the item, then the right 70 at the top. The gate's sum check caught the wrong amounts, and its schema check caught the missing key. Both are faults that a quick manual look at one answer would find, and that no one would see in a hundred answers without a gate.
- **Telling the model what failed did not help.** The repair message names the exact fault ("sum(items)=42 but declared_total=70"), and the next answer had the same fault (the gate logs of INV-11 and INV-14 repeat the same message three times). A 0.5B model does not reliably act on a described error. A repair loop is not a guarantee of a repair: it is a bounded chance of one, and the dead letter is where the rest go.
- **One worked example in the prompt fixed all eight on the first attempt**, and all eight matched the true line amounts. 8 calls and 46 seconds against 22 calls and 147 seconds. The prompt did more than the repair loop did, because it removed the cause. The order of work is: fix the cause (the prompt, the schema, the example), then keep the gate, because the 8 of 8 is eight invoices of one kind, and the gate is what tells you when a ninth kind appears.
- **Three threads ran 1.17 times faster than serial** (6.8 s against 5.8 s) for three short generations on this CPU. That is far from 3 times. A local CPU model that already uses four torch threads per call has no idle cores to give the other two calls; against a remote API the same fan-out would overlap fully (Program 2). The 1.17 is one run on a laptop with other work on it. An earlier run of the same program with the load of the other jobs gave 1.04.
- **Timings are of this machine**: an Intel Core Ultra 7 255H laptop, CPU only, shared with other jobs, one run each. The first run of this program took 1,127 s for the zero-shot part because other jobs were using all cores; this one took 147 s. Wall-clock numbers from a shared machine are for the shape, not the digit.

The raw zero-shot answer to INV-11, from a separate call with the same function and settings:

```text
```json
{
  "invoice_id": "INV-11",
  "items": [
    {
      "name": "Widget",
      "usd": 2,
      "declared_total": 30
    },
    {
      "name": "Cable",
      "usd": 40,
      "declared_total": 40
    }
  ],
  "declared_total": 70
}
```
```


### Program 5: the same pipeline as a LangGraph graph

LangGraph 1.3.6 is a real framework; the branches are scripted functions that sleep. The graph has an `extract` node, three check nodes and a `join` node. In the serial wiring the checks are chained; in the parallel wiring `extract` has three edges out and each check has an edge into `join`. The check nodes write to a `scores` key with the `operator.add` reducer, so the three writes in one step are merged instead of colliding. The documentation page for the graph API (opened 2026-12-29) says "Nodes that run in parallel share one super-step" and that destinations of several edges from a node "run in parallel in the next super-step".

```python
# Program 5: the same pipeline as a LangGraph graph: a sequential edge, a parallel fan-out, a join. Real framework, scripted branches.
import importlib.metadata as md, operator, sys, time, warnings; warnings.simplefilter("ignore")
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
print("langgraph", md.version("langgraph"), "| langchain-core", md.version("langchain-core"), "| python", sys.version.split()[0])
class S(TypedDict, total=False):
    doc: dict
    scores: Annotated[list, operator.add]       # the fan-out branches append here; the reducer merges them
    report: str
LAT = {"pii": 0.12, "sanctions": 0.18, "gdpr": 0.15}
def extract(s): time.sleep(0.05); return {"doc": {"id": "INV-1", "total": 200}}
def branch(name):
    def f(s): time.sleep(LAT[name]); return {"scores": [(name, 0.1)]}
    return f
def join(s): return {"report": f"{len(s['scores'])} checks: " + ", ".join(sorted(n for n, _ in s["scores"]))}
def build(parallel):
    g = StateGraph(S); g.add_node("extract", extract); g.add_node("join", join)
    for n in LAT: g.add_node(n, branch(n))
    g.add_edge(START, "extract")
    if parallel:
        for n in LAT: g.add_edge("extract", n); g.add_edge(n, "join")       # three edges out of extract: one super-step, three nodes
    else:
        order = list(LAT); g.add_edge("extract", order[0])
        for a, b in zip(order, order[1:]): g.add_edge(a, b)
        g.add_edge(order[-1], "join")
    g.add_edge("join", END)
    return g.compile()
for parallel in (False, True):
    app = build(parallel); t = time.perf_counter(); out = app.invoke({}); dt = time.perf_counter() - t
    print(f"parallel={parallel!s:<5} {dt*1000:5.0f} ms | {out['report']}")
print("sum of branch latencies:", round(sum(LAT.values())*1000), "ms | max:", round(max(LAT.values())*1000), "ms | extract 50 ms")
print("--- the order of events, with stream_mode='updates'")
for upd in build(True).stream({}, stream_mode="updates"): print("  ", list(upd))
```

```text
langgraph 1.3.6 | langchain-core 1.9.8 | python 3.12.14
parallel=False   631 ms | 3 checks: gdpr, pii, sanctions
parallel=True    253 ms | 3 checks: gdpr, pii, sanctions
sum of branch latencies: 450 ms | max: 180 ms | extract 50 ms
--- the order of events, with stream_mode='updates'
   ['extract']
   ['pii']
   ['gdpr']
   ['sanctions']
   ['join']
```

**Reading the output.**

- **The same three checks took 631 ms chained and 253 ms fanned out.** The expected values are 50 + 450 = 500 and 50 + 180 = 230 ms; the framework adds overhead, about 130 ms in the serial run and 23 ms in the parallel run on this machine (one run each, a loaded laptop). The shape is the one from the worked example: the parallel time is the extract time plus the slowest branch.
- **`join` ran once, after all three branches.** In LangGraph a node with several incoming edges from nodes in the same super-step waits for all of them. That is a wait-for-all join. The framework has no deadline or quorum on that edge; those rules you build yourself, in nodes, as the lessons on LangGraph show.
- **The updates come out in completion order**: `pii` (120 ms), `gdpr` (150), `sanctions` (180). The order of events in a parallel step is the order in which branches finish, and the merged list in the state follows the same thing, which is why the report sorts the names. Do not write a node that depends on the order of a parallel merge.
- **The reducer is required.** With the `scores` key as a plain list and three branches writing it, the framework refuses (Going deeper shows the error the framework raises for a plain key).

### Program 6: what a router adds to a fixed workflow

Constructed accounting with a real tokenizer (tiktoken `cl100k_base`; a different tokenizer gives different counts, the ratio is what matters). The five steps of the resume pipeline are run either as a fixed workflow (one model call per step, each seeing its task and the stage result it needs) or by a router loop (before each step a router call that sees the whole history; the step call also sees the whole history). The texts are constructed and the "results" are 120-token filler. The point is the arithmetic of re-sent history, not a prediction for a real system.

```python
# Program 6: what a router adds to a fixed workflow. Same five steps; the router version asks a (scripted) router before each step.
import tiktoken
enc = tiktoken.get_encoding("cl100k_base"); T = lambda s: len(enc.encode(s))
STEPS = ["parse_resume", "check_work_history", "score_skills", "detect_plagiarism", "write_summary"]
SYSTEM = "You coordinate a resume screening workflow. Tools: " + ", ".join(STEPS) + ". Reply with the name of the next tool or DONE."
RESULT = "result: " + "field value, " * 60            # a constructed tool result of about 120 tokens
def workflow():                                        # fixed DAG: one model call per step, each sees only its own task and the stage result it needs
    calls = [(T(f"Task: run {s} on the parsed resume. ") + T(RESULT)) for s in STEPS]
    return len(calls), sum(calls)
def router_loop():                                     # a model decides the next step each time; the whole history is re-sent
    history = SYSTEM; calls, total = 0, 0
    for s in STEPS + ["DONE"]:
        calls += 1; total += T(history)                # the router call: input is everything so far
        history += f"\nassistant: {s}"
        if s != "DONE":
            calls += 1; total += T(history) + 0        # the worker call that does the step also gets the whole history
            history += f"\ntool: {RESULT}"
    return calls, total
for name, fn in (("fixed DAG", workflow), ("router loop", router_loop)):
    c, t = fn(); print(f"{name:<12} model calls={c:<3} input tokens sent={t}")
c1, t1 = workflow(); c2, t2 = router_loop(); print(f"ratio: {c2/c1:.1f}x calls, {t2/t1:.1f}x input tokens (tokenizer: tiktoken cl100k_base; the texts are constructed)")
```

```text
fixed DAG    model calls=5   input tokens sent=974
router loop  model calls=11  input tokens sent=5219
ratio: 2.2x calls, 5.4x input tokens (tokenizer: tiktoken cl100k_base; the texts are constructed)
```

**Reading the output.** With five steps the router design makes 11 calls (five router calls, five step calls, one final DONE) instead of 5, and sends 5.4 times as many input tokens, because every call re-sends everything before it and the history grows by one result per step. The ratio grows with the number of steps, since the history is paid for again at each. The numbers depend on the constructed 120-token results and on the tokenizer. The one claim that does not depend on them is the shape: the fixed version pays each result once, the router version pays it in every later call. This is the cost side of "do not use a router when the steps are known"; the benefit side is that when the steps are *not* known, a router can handle cases a fixed graph cannot, which later lessons take up.

### Program 7: a "parallel" fan-out that is secretly serial

The classic bug in an `asyncio` fan-out is one branch that calls a blocking function (`time.sleep`, a synchronous HTTP client, a synchronous SDK call) inside an `async def`. The event loop cannot switch to another branch while it blocks, so the three branches run one after another and the program looks parallel.

```python
# Program 7: a "parallel" fan-out that is secretly serial, because one branch blocks the event loop.
import asyncio, time
async def good(name, ms): await asyncio.sleep(ms / 1000); return name
async def blocking(name, ms): time.sleep(ms / 1000); return name        # BUG: time.sleep stops the whole event loop; it should be await asyncio.sleep
async def main():
    for label, fn in (("all branches await", good), ("every branch blocks", blocking)):
        t = time.perf_counter()
        await asyncio.gather(fn("pii", 120), fn("sanctions", 180), fn("gdpr", 150))
        print(f"{label:<20} wall {1000*(time.perf_counter()-t):4.0f} ms   (sum 450 ms, max 180 ms)")
asyncio.run(main())
```

```text
all branches await   wall  195 ms   (sum 450 ms, max 180 ms)
every branch blocks  wall  503 ms   (sum 450 ms, max 180 ms)
```

**Reading the output.** The awaiting branches finished in 195 ms, the max plus noise. The blocking ones took 503 ms, the sum plus noise, with the same code around them. Nothing raised an error and the results were identical; only the clock shows it. The CLI section below shows the tool that points at the culprit.

---

## 5. Practical CLI Workflows: Looking at a Pipeline Without a Dashboard

### Step 1: count what the gate rejected

A pipeline that logs one line per rejection can be audited with one command. The first number is the count of rejections in Program 1's gated run, the second is the same output reduced to the kinds of reasons.

```bash
python p6_1.py | grep -c "gate rejected"
python p6_1.py | grep "gate rejected" | sed -E 's/.*attempt [0-9]+: //; s/=[0-9]+/=N/g' | sort | uniq -c
```

```text
6
      1 missing invoice_id
      1 not valid JSON (JSONDecodeError)
      4 sum(items)=N != declared_total=N
```

Six rejections, four of them the same arithmetic fault (one from INV-2, three from INV-5). A gate that reports its reasons turns "the model is unreliable" into "the model gets the total wrong". If one reason dominates, fix the prompt or the stage for that reason; a repair loop is for the rest.

### Step 2: validate a payload by hand

`python -m json.tool` is the quickest way to see whether a stage's output is JSON at all, and `--compact` prints it on one line for diffing. Run on a payload with a wrong total:

```bash
echo '{"invoice_id":"INV-2","items":[{"usd":50},{"usd":25}],"declared_total":999}' | python -m json.tool --compact
```

```text
{"invoice_id":"INV-2","items":[{"usd":50},{"usd":25}],"declared_total":999}
```

It parsed, and it is wrong: 50 + 25 is 75, not 999. The tool checks syntax, not meaning, which is the reason the gate in Program 1 has an arithmetic rule of its own.

### Step 3: find the branch that blocks the loop

Python's `asyncio` has a debug mode that logs any step that holds the loop for more than 100 ms. Set `PYTHONASYNCIODEBUG=1` and run Program 7. The long output lines name the tasks; this filter keeps the result and the time.

```bash
PYTHONASYNCIODEBUG=1 python p6_7.py 2>&1 | grep -o "result='[a-z]*' .* took [0-9.]* seconds" | sed -E "s/ created at.* took/ ... took/"
```

```text
result='pii' ... took 0.125 seconds
result='sanctions' ... took 0.188 seconds
result='gdpr' ... took 0.156 seconds
```

Three "executing" warnings, each as long as the branch's sleep: those are the branches that never yielded to the loop. In a healthy fan-out the debug mode prints nothing for the awaiting branches. The warning threshold is 100 ms by default, so a blocking call shorter than that is invisible here (and also does little harm).

### Step 4: check that a fan-out leaves nothing running

Run the program under Python's development mode, which turns on warnings for tasks that are destroyed while pending and for coroutines that were never awaited, and look at the end of the output:

```bash
python -X dev p6_2.py 2>&1 | tail -3
```

```text
fallback_tier     404 ms  [('pii', 0.05), ('sanctions', 0.1), ('clause_risk', 'FALLBACK 0.50'), ('gdpr', 0.15), ('pricing', 'FALLBACK 0.50')]
hedged call       282 ms  answer (hedged, loser cancelled)
tasks still running at the end: 0
```

No `Task was destroyed but it is pending` line, and the program's own count is 0. If you see that warning, some join rule is cancelling tasks without awaiting them, or returning before they finish.

---

## 6. Going Deeper

**What the join rules are, precisely.** `asyncio.gather` waits for all and, by default, raises the first exception while the other tasks keep running; with `return_exceptions=True` it returns exceptions as values. `asyncio.wait(..., timeout=...)` returns two sets, done and pending, and does not cancel anything: you do. `asyncio.as_completed` yields in completion order, which is what quorum and fail-fast loops use. A cancelled task is not finished until it has been awaited; the last line of Program 2 is the test. These are standard-library behaviours; in code you ship, `asyncio.TaskGroup` and `asyncio.timeout` are the structured versions, and I used the lower-level calls here because they show the rule.

**Hedging is only safe for work you can repeat.** A hedged call sends the same request twice and keeps one answer. For a read-only model call that costs tokens and nothing else. For a call with a side effect (send a message, charge a card, write a row) the second request is a second side effect unless the operation is idempotent, meaning a repeat with the same key changes nothing. The rule is to hedge reads, and to give writes an idempotency key before hedging them. Program 3's 18.5 percent extra calls are also 18.5 percent extra tokens on a paid model.

**Tail latency and the `m` you choose.** The article that made this effect widely known is "The Tail at Scale" by Jeffrey Dean and Luiz Andre Barroso (Communications of the ACM, vol. 56, 2013; abstract opened 2026-12-29 at research.google). Its abstract says that "latency tail-tolerant" systems build a predictably responsive whole out of less predictable parts, and that the techniques often reuse resources already deployed for fault tolerance. I read only the abstract page for this lesson, not the paper, so I do not quote its figures here; the numbers in Program 3 are my own simulation of a made-up distribution.

**Sectioning, voting, and what the join is for.** Anthropic's two parallel variations ask different things of the join. Sectioning (different subtasks) needs every branch, or a stated default for the ones it lacks. Voting (the same task several times) can use a quorum, because any `q` of the `m` answers carries the information. A quorum rule is therefore natural for voting and dangerous for sectioning, where the branches are not interchangeable: Lab step 1 shows the failure and the fix.

**Gate design.** A gate has three layers, in order: a parse (is it JSON), a schema (are the fields there, with the right types), and invariants (are the numbers consistent, are the ids ones that exist, is the currency one of the allowed codes). Each catches a different failure, and Lab step 4 shows which payloads slip through a gate with only some of the layers. A gate can only check what can be checked from the payload and from rules you wrote; a model that duplicates a line item produces a perfectly consistent wrong invoice, and no gate on the payload alone will see it. That needs a second source (the original document) or a person.

**LangGraph and parallel writes.** A key written by two nodes in the same super-step needs a reducer. Without one, LangGraph 1.3.6 raises an error rather than choosing: for two nodes writing a plain `risk` key I ran the graph and got `InvalidUpdateError: At key 'risk': Can receive only one value per step. Use an Annotated key to handle multiple values.` The documentation page says that updates to a key without a reducer overwrite, but it does not say what happens when two arrive in the same step; running it is the answer. For fan-out where the number of branches is only known at run time the page describes `Send`, which "runs the same node once per item, each with its own input", with reducers merging the writes; I did not run `Send` in this lesson.

**What a thread pool does on a CPU-bound model.** Program 4's second part asks whether three model calls on one CPU overlap. A call that waits on a network server spends its time idle and overlaps well; a call that runs a local model spends its time in matrix multiplications that already use the cores. Overlapping them mostly shares the same cores, as the measurement shows (the ratio is in the output above). "Parallel agents" are a latency win against a remote model API and a throughput question on a local one.

---

## 7. Hands-On Lab: Mandatory Branches, Hedge Thresholds, Measured Amdahl, Gate Holes

### Step 1: a quorum that cannot skip the branch that matters

Four branches (`pii` 100 ms, `sanctions` 400 ms, `gdpr` 150 ms, `tone` 50 ms). The quorum is 3. First `sanctions` is optional, then it is mandatory (the quorum counts only when it is present). Each configuration is run healthy and with `sanctions` failing.

```python
# Lab step 1: a quorum join that also requires the mandatory branches.
import asyncio
async def call(name, ms, fail):
    await asyncio.sleep(ms / 1000)
    if fail: raise RuntimeError(f"{name} failed")
    return name
async def quorum(branches, q, mandatory):
    tasks = {n: asyncio.create_task(call(n, ms, f)) for n, ms, f in branches}; ok = set()
    for fut in asyncio.as_completed(tasks.values()):
        try: ok.add(await fut)
        except RuntimeError: continue
        if len(ok) >= q and mandatory <= ok: break
    for t in tasks.values(): t.cancel()
    await asyncio.gather(*tasks.values(), return_exceptions=True)
    return ok if (len(ok) >= q and mandatory <= ok) else None
async def main():
    base = [("pii", 100, False), ("sanctions", 400, False), ("gdpr", 150, False), ("tone", 50, False)]
    for label, br in (("all healthy", base), ("sanctions fails", [("sanctions", 400, True) if b[0] == "sanctions" else b for b in base])):
        for mand in (set(), {"sanctions"}):
            t = asyncio.get_running_loop().time(); r = await quorum(br, 3, mand); dt = (asyncio.get_running_loop().time() - t) * 1000
            print(f"{label:<16} mandatory={sorted(mand)!s:<14} -> {sorted(r) if r else 'QUORUM_FAILED'} after {dt:.0f} ms")
asyncio.run(main())
```

```text
all healthy      mandatory=[]             -> ['gdpr', 'pii', 'tone'] after 156 ms
all healthy      mandatory=['sanctions']  -> ['gdpr', 'pii', 'sanctions', 'tone'] after 406 ms
sanctions fails  mandatory=[]             -> ['gdpr', 'pii', 'tone'] after 141 ms
sanctions fails  mandatory=['sanctions']  -> QUORUM_FAILED after 406 ms
```

**Reading.** With no mandatory branch the quorum answers at 156 ms from three advisory checks and never waits for `sanctions`; when `sanctions` fails, it still answers at 141 ms, and the sanctions check was silently not part of the decision. Making it mandatory costs the wait for the slowest required branch (406 ms) and turns its failure into a visible `QUORUM_FAILED`. This is the right outcome for a required check. A pipeline should name the branches it cannot do without.

### Step 2: where to put the hedge threshold

Sixteen branches with the log-normal of Program 3. The program hedges any call slower than a threshold (a second call starts then; the faster of the two counts) and reports the median and 99th percentile of the barrier and the extra calls.

```python
# Lab step 2: where to put the hedge threshold. m = 16 branches, the same log-normal as Program 3.
import math, random
MEDIAN, SIGMA, TRIALS, M = 1100.0, 0.55, 20000, 16
draw = lambda rng: math.exp(math.log(MEDIAN) + rng.gauss(0.0, SIGMA))
pct = lambda v, p: v[min(len(v) - 1, math.ceil(p * len(v)) - 1)]
print(f"{'hedge at':>9} {'p50':>7} {'p99':>7} {'extra calls':>12}")
for hedge in (None, 3200, 2400, 1800, 1400, 1100):
    rng = random.Random(5); res = []; extra = 0
    for _ in range(TRIALS):
        worst = 0.0
        for _ in range(M):
            x = draw(rng)
            if hedge is not None and x > hedge: extra += 1; x = min(x, hedge + draw(rng))
            worst = max(worst, x)
        res.append(worst)
    res.sort()
    print(f"{('none' if hedge is None else str(hedge)+' ms'):>9} {pct(res,.5):>7.0f} {pct(res,.99):>7.0f} {extra/(TRIALS*M):>11.1%}")
```


```text
 hedge at     p50     p99  extra calls
     none    2830    6518        0.0%
  3200 ms    2824    4939        2.6%
  2400 ms    2804    4500        7.8%
  1800 ms    2601    4184       18.5%
  1400 ms    2415    3921       33.1%
  1100 ms    2266    3745       50.1%
```

**Reading.** A hedge at 3,200 ms (about the 98th percentile of one call) adds 2.6 percent more calls and already takes the 99th percentile of the barrier from 6,518 to 4,939 ms. Hedging at 1,800 ms adds 18.5 percent for 4,184 ms. Hedging at the median (1,100 ms) duplicates half of all calls and reaches 3,745 ms: 50.1 percent more tokens for a further 439 ms over the 1,800 ms setting. The curve has a knee, and it is far from the median. Measure your own single-call percentiles, start the hedge near the 95th to 98th, and watch the extra-call rate in production.

### Step 3: measure the serial fraction of a real graph and check the prediction

A LangGraph graph with a `pre` node (50 ms), up to three branches (120, 180, 150 ms) and a `post` node (20 ms), built serial and parallel for `m` = 1, 2, 3. Each wall time is the median of five runs. The program compares the measured speedup with the even-split Amdahl formula and with "serial part plus slowest branch".

```python
# Lab step 3: measure the serial fraction of the graph in Program 5, predict the parallel time with Amdahl, then measure it.
import operator, statistics, time, warnings; warnings.simplefilter("ignore")
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
class S(TypedDict, total=False):
    scores: Annotated[list, operator.add]
LAT = {"a": 0.12, "b": 0.18, "c": 0.15}
def stage(delay): return lambda s: (time.sleep(delay), {"scores": [delay]})[1]
def build(branch_names, parallel):
    g = StateGraph(S); g.add_node("pre", stage(0.05)); g.add_node("post", stage(0.02))
    for n in branch_names: g.add_node(n, stage(LAT[n]))
    g.add_edge(START, "pre")
    if parallel:
        for n in branch_names: g.add_edge("pre", n); g.add_edge(n, "post")
    else:
        g.add_edge("pre", branch_names[0])
        for x, y in zip(branch_names, branch_names[1:]): g.add_edge(x, y)
        g.add_edge(branch_names[-1], "post")
    g.add_edge("post", END); return g.compile()
def wall(app, runs=5):
    ts = []
    for _ in range(runs): t = time.perf_counter(); app.invoke({}); ts.append(time.perf_counter() - t)
    return statistics.median(ts)
serial = wall(build(list(LAT), False))
s = (0.05 + 0.02) / (0.05 + 0.02 + sum(LAT.values()))
print(f"serial run: {serial*1000:.0f} ms (sum of sleeps = {1000*(0.07+sum(LAT.values())):.0f} ms) | serial fraction s = {s:.3f}")
for m in (1, 2, 3):
    names = list(LAT)[:m]; t1 = wall(build(names, False)); tp = wall(build(names, True))
    ideal_s = (0.07) / (0.07 + sum(LAT[n] for n in names))
    print(f"m={m}: serial {t1*1000:4.0f} ms, parallel {tp*1000:4.0f} ms, measured speedup {t1/tp:.2f}x | even-split Amdahl {1/(ideal_s+(1-ideal_s)/m):.2f}x | serial part + slowest branch {(0.07+sum(LAT[n] for n in names))/(0.07+max(LAT[n] for n in names)):.2f}x")
```

```text
serial run: 534 ms (sum of sleeps = 520 ms) | serial fraction s = 0.135
m=1: serial  196 ms, parallel  197 ms, measured speedup 0.99x | even-split Amdahl 1.00x | serial part + slowest branch 1.00x
m=2: serial  379 ms, parallel  260 ms, measured speedup 1.46x | even-split Amdahl 1.68x | serial part + slowest branch 1.48x
m=3: serial  571 ms, parallel  262 ms, measured speedup 2.18x | even-split Amdahl 2.36x | serial part + slowest branch 2.08x
```

**Reading.** The serial part is 70 of 520 ms (`s = 0.135`). The even-split formula over-promises (1.68 and 2.36) because the branches are unequal; "serial part plus slowest branch" predicts 1.48 and 2.08 and the graph measured 1.46 and 2.18. With one branch there is nothing to overlap and the speedup is 0.99, so the framework's fan-out machinery costs nothing visible here. The measurement error is about the size of the timer jitter (the 2.18 against 2.08 is one run of a loaded laptop). A usable rule: **predict from the slowest branch, not from the average**, and measure the serial part by running the graph with the branches stubbed out.

### Step 4: test the gate itself

A gate is code, so it gets tests. Six hand-made payloads go through the gate of Program 1 (`v1`: parse, id, items, sum) and an extended one (`v2`: also positive numeric amounts and a currency from a short list).

```python
# Lab step 4: test the gate itself. Six hand-made payloads; which does the Program 1 gate pass, and which should it?
import json
def gate_v1(text):
    try: d = json.loads(text)
    except Exception as e: return False, "not JSON"
    if not isinstance(d.get("invoice_id"), str): return False, "missing invoice_id"
    if not d.get("items"): return False, "no items"
    s = sum(i["usd"] for i in d["items"])
    return (s == d["declared_total"]), f"sum={s} declared={d['declared_total']}"
def gate_v2(text):
    ok, why = gate_v1(text)
    if not ok: return ok, why
    d = json.loads(text)
    if any(not isinstance(i["usd"], (int, float)) or isinstance(i["usd"], bool) or i["usd"] <= 0 for i in d["items"]): return False, "non-positive or non-numeric amount"
    if d.get("currency", "USD") not in {"USD", "EUR", "GBP"}: return False, "unknown currency"
    return True, "ok"
CASES = {
    "correct": '{"invoice_id":"INV-1","items":[{"usd":120},{"usd":80}],"declared_total":200}',
    "wrong total": '{"invoice_id":"INV-1","items":[{"usd":120},{"usd":80}],"declared_total":999}',
    "negative line, sum still matches": '{"invoice_id":"INV-1","items":[{"usd":-50},{"usd":250}],"declared_total":200}',
    "booleans as amounts": '{"invoice_id":"INV-1","items":[{"usd":true},{"usd":true}],"declared_total":2}',
    "currency code made up": '{"invoice_id":"INV-1","currency":"ZZZ","items":[{"usd":100}],"declared_total":100}',
    "duplicate line items": '{"invoice_id":"INV-1","items":[{"usd":100},{"usd":100}],"declared_total":200}',
}
print(f"{'case':<34} {'v1':<5} {'v2':<5}")
for name, text in CASES.items(): print(f"{name:<34} {str(gate_v1(text)[0]):<5} {str(gate_v2(text)[0]):<5}")
```

```text
case                               v1    v2   
correct                            True  True 
wrong total                        False False
negative line, sum still matches   True  False
booleans as amounts                True  False
currency code made up              True  False
duplicate line items               True  True 
```

**Reading.** The first gate passes four payloads that no accountant would accept: a negative line that cancels against a bigger one, two `true` values (Python counts `True` as 1), a made-up currency, and a duplicated line. The second gate rejects those three (the negative line, the booleans, the currency) and still passes the duplicated line, which passes both because **a duplicated line item is consistent**: the sum is right and nothing in the payload says that it is wrong. A gate has a ceiling set by what it can see, and the last row is a reminder to put a sample of passed items in front of a person.

### Change one thing and predict

Program 3's latency distribution has shape 0.55. **Predict** what happens to the median of a 16-way wait-for-all join, relative to one call's median, if you halve the shape to 0.275 (a much thinner tail, same median 1,100 ms). Does the penalty for fan-out disappear?

<details>
<summary>Answer</summary>

The lab code and its output are real:

```python
# Change one thing: halve the spread of the latency distribution (SIGMA 0.55 -> 0.275). What happens to the m=16 wait-all numbers?
import math, random
pct = lambda v, p: v[min(len(v) - 1, math.ceil(p * len(v)) - 1)]
for sigma in (0.55, 0.275):
    rng = random.Random(3); draw = lambda: math.exp(math.log(1100.0) + rng.gauss(0.0, sigma))
    single = sorted(draw() for _ in range(100000)); wa = sorted(max(draw() for _ in range(16)) for _ in range(20000))
    print(f"sigma={sigma:<6} single p50={pct(single,.5):.0f} p99={pct(single,.99):.0f} | 16-way wait_all p50={pct(wa,.5):.0f} p99={pct(wa,.99):.0f} | p50 ratio {pct(wa,.5)/pct(single,.5):.2f}x")
```

```text
sigma=0.55   single p50=1102 p99=3935 | 16-way wait_all p50=2835 p99=6311 | p50 ratio 2.57x
sigma=0.275  single p50=1101 p99=2081 | 16-way wait_all p50=1766 p99=2635 | p50 ratio 1.60x
```

The penalty shrinks and does not disappear. Halving the spread takes the 16-way median from 2,835 to 1,766 ms, which is still 1.60 times one call's median, and the 99th percentile from 6,311 to 2,635 ms. The reason is that the maximum of 16 draws from any distribution with spread sits well above the median: the effect is in the order statistic, not only in a long tail. A thin tail makes it smaller. Only a distribution with no spread at all would make the barrier cost the same as one call.
</details>

### Stretch

Extend Lab step 1 so that a branch can be marked `advisory` (its failure is recorded as `degraded` in the result and does not count toward the quorum), `required` (its failure fails the join) or `voting` (any `q` of the voting branches are enough). Write six test cases that include a required branch that is slow and a voting branch that fails. No solution is given.

### What you should have noticed

A pipeline is correct where its gates are and fast where its join is. The gate in Program 1 turned four silent faults (two wrong totals, one lost invoice, one record with no id) into three repaired items and one visible dead letter, at the price of five more calls; Lab step 4 showed which faults it cannot see. The join rule decided the wall time in Program 2 (954 ms for wait-all, 184 for a quorum of three, 400 for a deadline) and also decided what the answer **means**: a quorum without the mandatory branch can pass while the required check failed. Program 3 and the lab showed that more branches cost tail: 56 percent of 16-way joins contain a call past the 95th percentile. Predict a fan-out from "serial part plus slowest branch", measure it by running with stubbed branches, and look at the clock before believing that something is parallel.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report; they are situations built from the measurements above.

<details>
<summary><b>Checkpoint 1: A fan-out was added to cut latency, and the median got worse.</b></summary>

**Situation.** A step that made one call of median 1,100 ms was replaced by a 10-way fan-out that waits for all branches. The median of the step went up, not down.

**Question.** What do you check, and what are the fixes?

**Answer.** Check whether the branches are independent *and* whether each branch does less work than the original call. If every branch repeats the whole task (voting), the barrier is the maximum of ten calls of the same size, and Program 3 predicts its median is above one call's: at `m = 8` the median was 2,372 ms against 1,100. If the branches split the task, check each branch's own latency distribution: the barrier is the maximum of the branches. Then choose a rule: a deadline with a fallback for advisory branches, a quorum for voting, a hedge near the 95th to 98th percentile for reads. Measure the barrier's 50th and 99th percentile before and after, not the mean.
</details>

<details>
<summary><b>Checkpoint 2: The pipeline never raised an error, and some outputs are wrong.</b></summary>

**Situation.** A three-stage pipeline of model calls passes JSON from stage to stage. No exception has ever been logged. A person finds that a fraction of the final records carry totals that do not match their line items.

**Question.** What is missing, and how do you find out how many records are affected?

**Answer.** A gate between stage 1 and stage 2 that checks the invariant (Program 1: the sum of the items equals the declared total) and logs every rejection with its reason (CLI step 1). To size the problem, run the invariant over the records already stored and count the violations; that is a query, not a model call. Add the gate with a bounded repair count and a dead-letter exit. Then test the gate with payloads built to slip through (Lab step 4), and sample a few passed records for a person to read, because a consistent wrong record passes any rule on the payload.
</details>

<details>
<summary><b>Checkpoint 3: A "parallel" step takes as long as the sum of its branches.</b></summary>

**Situation.** Three independent checks are launched with `asyncio.gather`. The step takes 450 ms, which is the sum of the three branch latencies, though the longest is 180 ms.

**Question.** What do you check?

**Answer.** Look for a blocking call inside an `async def` (Program 7: `time.sleep`, a synchronous HTTP or SDK call, a file read of a big file). Run the program with `PYTHONASYNCIODEBUG=1` and read the "Executing ... took N seconds" lines (CLI step 3): each names a task that held the loop. Replace the blocking call with its async version, or run it with `await asyncio.to_thread(...)`. Then re-measure: the wall time should drop to the serial part plus the slowest branch. For a local model, also check whether the work is CPU-bound, in which case threads share cores and the speedup is small (Program 4, part 2).
</details>

---

## Key takeaways

- **When should the steps be written in code rather than chosen by a model?** When you know them when you write the program. A router before each of five steps made 11 calls instead of 5 and sent 5.4 times the input tokens in the constructed count of Program 6.
- **What does a gate between stages check?** Three things in order: the output parses, the fields and types are right, and the invariants hold (the line items sum to the declared total). Without it two of five posted invoices carried a wrong total (999 where the items summed to 100 and 150); with it none did, at the price of 11 calls instead of 6.
- **Why bound the repair loop?** A model that makes the same mistake will make it again: INV-5 failed all three attempts and ended in the dead letter. An unbounded loop around that is an infinite loop with a bill.
- **What does a wait-for-all join cost?** The slowest branch. With a log-normal call (median 1,100 ms) the median of the barrier was 1,895 ms at 4 branches and 2,839 ms at 16, and 56 percent of 16-way joins contained a call past one call's 95th percentile (the formula `1 - 0.95^m` gives 0.560).
- **What are the join rules?** Wait for all, fail fast (127 ms in Program 2), quorum (184 ms for three of five) and deadline with a fallback (400 ms). A quorum that does not name its mandatory branches can pass while the required check failed.
- **How do you predict a fan-out?** Serial part plus slowest branch. The even-split Amdahl formula is the optimistic bound: 2.36 against a measured 2.18 and a "slowest branch" prediction of 2.08 for three unequal branches.
- **When is hedging safe?** For work you can repeat. It cut the 99th percentile of 16 branches from 6,518 to 4,184 ms at a hedge of 1,800 ms and added 18.5 percent more calls; a write needs an idempotency key first.
- **How do you know a parallel step is parallel?** Look at the clock. A blocking call in an async branch made three branches take 503 ms instead of 195, with no error; `PYTHONASYNCIODEBUG=1` names the tasks that held the loop.

---

## Glossary: terms in one line

- **pipeline**: a graph of steps whose edges are written in code, as opposed to steps chosen by a model at run time.
- **gate**: a programmatic check between two stages that parses, validates and tests invariants before the next stage runs.
- **repair loop**: sending a gate's error message back to the stage for a bounded number of retries.
- **dead letter**: the place where an item goes when it cannot pass the gate, so that a person can look at it.
- **fan-out and join**: starting several independent branches from one stage and the rule that combines their results.
- **quorum**: continuing once `q` of `m` branches have answered and cancelling the rest.
- **fallback tier**: a default value, marked as degraded, put in place of a branch that missed its deadline.
- **hedged request**: a second copy of a call sent when the first is slow, keeping the first answer and cancelling the other.
- **Amdahl's law**: the speedup of a job with serial fraction `s` on `m` equal parallel parts is `1 / (s + (1 - s) / m)`, never more than `1 / s`.
- **super-step**: in LangGraph, the set of nodes that run in parallel in one round before their writes are merged.

---

## Further Reading & Sources

Opened for this lesson on 2026-12-29:

- [Building Effective Agents (Anthropic Engineering)](https://www.anthropic.com/engineering/building-effective-agents) - the definitions of prompt chaining with gates, sectioning, voting and routing quoted above.
- [The Tail at Scale, Dean and Barroso, Communications of the ACM 56 (2013)](https://research.google/pubs/the-tail-at-scale/) - the abstract page only; the paper itself was not read for this lesson.
- [LangGraph graph API](https://docs.langchain.com/oss/python/langgraph/graph-api) - super-steps, fan-out along several edges, `Send` and reducers for parallel writes.
- Every pipeline, latency and number in the programs: this lesson. Nothing in it comes from a real incident, company or measured service.

## Next

[Inter-Agent Communication](../07-inter-agent-communication/README.md)
