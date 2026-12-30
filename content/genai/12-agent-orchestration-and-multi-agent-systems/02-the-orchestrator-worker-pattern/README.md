# The Orchestrator-Worker Pattern

> **Prerequisites:** [Multi-Agent Topologies Overview](../01-multi-agent-topologies-overview/README.md), [Planning: Task Decomposition](../../10-ai-agents/08-planning-task-decomposition/README.md), and [Tools: Definition and Schemas](../../10-ai-agents/04-tools-definition-and-schemas/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 90m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Orchestrator-Workers:**
> **The plan is untrusted input, and the fan-out is a resource you have to bound.** A model writes the plan, so check it like any other input: parse it against a schema, clamp the number of workers, and make each brief complete enough that a worker needs nothing else. Then run the workers inside limits you chose (a number in flight, a deadline each, a quorum), and let the final answer say what is missing instead of hiding it. Unbounded fan-out against a rate-limited provider is the cheapest way to turn one request into a pile of errors, and Program 2 reproduces it.

---

After this lesson you can build an orchestrator-worker system in which a planner splits a task into briefs at run time, workers run in parallel without seeing each other's work, and a synthesizer combines the results, and you can say what the code around the model has to guarantee. You will have run the wall-time arithmetic of a fan-out (16 workers, a limit of 4 in flight, and one straggler eight times slower than the rest), reproduced the failure of unbounded fan-out against a provider that allows 4 requests in flight (28 of 32 requests answered 429 with no retry, and the instant retry made 168 refused calls for the same 4 successes), measured what a small real model returns when asked for a plan (does it parse, does it fit the schema, are the briefs independent), run a complete guarded orchestrator in plain Python (schema check, clamp, deadline, quorum, a report that names what is missing), and built the same shape in real LangGraph with the `Send` API. The programs run on **Python 3.12.14, langgraph 1.3.6, pydantic 2.14.4, tiktoken 0.14.0, transformers 5.27.1 and torch 2.16.0 (CPU) with Qwen2.5-1.5B-Instruct, on 2026-12-29**. No key, no hosted model and no telemetry are used; every model that is not a real local one is a scripted stand-in and is said to be.

## 1. The question this lesson answers

The first two lessons of this track asked whether to split an agent and what shape the split should take. This lesson takes the shape that is easiest to defend, the one in which the pieces are **independent**, and asks: **what exactly does the orchestrator do, what does each worker see, and what has to be true of the code around them for the system to be safe to run?**

The shape is simple to state. An **orchestrator** reads the task and writes a plan: a list of subtasks, each with a brief. A set of **workers**, usually many instances of one agent, each take a brief and produce a result. A **synthesizer** (often the orchestrator again) combines the results into one answer. Anthropic's essay on building agents (published 19 December 2024, opened for this lesson) names the pattern and says when it fits: it is "well-suited for complex tasks where you can't predict the subtasks needed". The LangGraph documentation page on workflows (opened 2026-12-29) puts the same point as "Orchestrator-worker workflows provide more flexibility and are often used when subtasks cannot be predefined", with writing code across several files as the example. The test is in that last phrase. If you can write the list of subtasks in advance, you do not need an orchestrator model: you need a loop over a list, or a pipeline, and you save a planning call and a class of errors. The orchestrator earns its place only when the number and the content of the pieces depend on the task.

Why is the pattern the first one to reach for? Because of what it does to the **contexts**. Each worker starts from a short context that holds its brief and its tools, and ends when it returns a result. The orchestrator never holds the workers' tool traffic. In lesson 00's numbers, that is the regime in which a split was cheaper than one agent (0.42 times the tokens for 16 independent records) and also the regime in which the critical path shortens, because workers can run at the same time. Anthropic's write-up of its multi-agent research system (13 June 2025) reports the same effect from its side: starting 3 to 5 subagents in parallel instead of one after another, and letting each use several tools in parallel, "cut research time by up to 90% for complex queries" in their data. That is a statement from the authors about their own system and not something this lesson measured.

Its failure modes are also specific, and every one of them is a place where the code around the model has to do a job the model cannot. The planner can return something that is not a plan (prose, broken JSON, forty subtasks, three that say "as in step 1"). Workers can run all at once and hit a rate limit. One worker can be ten times slower than the rest and hold up the answer. A worker can fail and leave a hole in the report that nobody mentions. The same document says that early versions of the research system gave subagents vague tasks ("research the semiconductor shortage"), one explored the 2021 chip crisis while "2 others duplicated work investigating current 2025 supply chains", so the plan has to hand out **non-overlapping, self-contained** pieces. The programs below build each guard and show what it prevents.

Everything in the examples is **constructed for this lesson**: made-up tasks, made-up latencies in milliseconds, a made-up provider that allows 4 requests in flight. None of it comes from a real service or a real incident, and the numbers about timing are from this laptop on one day.

---

## 2. Visual Mental Models

### The shape: plan, fan out, combine

```mermaid
flowchart TD
    A["Task"] --> B["Orchestrator: writes a plan of briefs"]
    B --> C["Validate: schema, clamp, no overlap"]
    C --> D["Workers: one per brief, in parallel, in limits"]
    D --> E["Synthesizer: combines results, names what is missing"]
```

The third box is the one that is usually missing from tutorials. The orchestrator is a model and its output is text; between the text and the fan-out there must be code that decides whether it is a plan.

### What each agent sees

```mermaid
flowchart TD
    A["Orchestrator context: task, plan, short results"] --> B["Worker 1: brief 1 only"]
    A --> C["Worker 2: brief 2 only"]
    A --> D["Worker 3: brief 3 only"]
    B --> E["Result 1: short"]
    C --> F["Result 2: short"]
    D --> G["Result 3: short"]
```

A worker sees its own brief and nothing else: not the task, not the plan, not the other workers' briefs or results. That is what makes it cheap, and it is also what makes the brief carry the whole load. If the worker needs a fact that the orchestrator knew, the brief has to say it. The returned results are short on purpose: the orchestrator reads them, not the workers' tool traffic.

### Fan-out against a limit: waves and the straggler

```mermaid
flowchart TD
    A["16 briefs, limit 4 in flight"] --> B["Wave 1: 4 workers"]
    B --> C["Wave 2: 4 workers"]
    C --> D["Waves 3 and 4"]
    D --> E["Wall time: waves times the slowest worker in each"]
```

With 16 workers and 4 slots there are 4 waves, so the wall time is about four times a worker's latency, and one slow worker holds a slot for several normal latencies. Program 1 measures both effects, and shows what a quorum buys.

---

## 3. Worked Example: Sixteen Briefs, Four Slots, One Slow Worker

This is a constructed example, and Programs 1 and 2 print its numbers. A task is split into 16 briefs. A normal worker call takes about 50 ms; worker 5 takes 400 ms (eight times longer). The provider allows 4 requests at once.

**By hand.** Sixteen briefs in four slots are four waves. If every worker took 50 ms the wall time would be 4 x 50 = 200 ms. Worker 5 holds one slot for 400 ms, during which the other three slots can still serve briefs, so the three other slots finish the remaining 15 briefs in about five waves of 50 ms (250 ms) while the slow worker is still running, and the whole fan-out ends when the slow worker does, at about 400 ms plus whatever it waited for before it started. Program 1 measured 484 ms for this setup with 4 in flight, and 436 ms with 8 in flight, 434 ms with 16: with enough slots the wall time is the straggler's 400 ms plus the timer's slack, and **no number of extra slots can beat the slowest worker**. A single agent doing the 16 pieces in turn would wait about 1,118 ms (the sum of all the latencies), so the fan-out gave a 2.3 to 2.6 times shorter wait, not 16 times, which is what the arithmetic of "waves and a straggler" predicts.

**With a quorum.** If the synthesizer is willing to proceed when 14 of 16 results are in, the wall time with 16 in flight falls from 434 ms to 81 ms, because the straggler (and one other) are no longer waited for. Waiting for the quorum is a policy about the answer: the report must then say that two sections are missing.

**Without a limit.** Now let the 16 workers start at once against a provider that answers 429 when more than 4 requests are in flight. 4 requests are served and 12 are refused. Program 2 shows what each client policy does next. The ones that retry instantly make it worse (more refused calls: 72 for 16 workers, 168 for 32), the one that waits a random, growing time gets every request through at the cost of refused calls on the way and some extra time, and the one that never has more than 4 in flight never sees a 429.

The lesson of the example: a fan-out has three numbers to choose (how many in flight, how long to wait for each, how many results are enough), and none of them is a property of the model.

---

## 4. Runnable Python Example: Five Programs on the Orchestrator-Worker Pattern

Setup: Programs 1, 2 and 4 need Python 3.12, `asyncio`, `pydantic` and `tiktoken`. Program 3 needs `torch` and `transformers` and the Qwen2.5-1.5B-Instruct model. Program 5 needs `langgraph`.

### Program 1: fan-out, waves and a straggler, measured

Each "model call" is a sleep of a fixed length, a stand-in for latency, and the wall time is **measured on this machine** with `time.perf_counter`. Worker 5 is eight times slower than the rest. The program runs the 16 workers with 1, 2, 4, 8 and 16 in flight, once waiting for all and once stopping at a quorum of 14. The timer on Windows has a resolution of about 15 ms, so small differences are noise; read the shape.

```python
# Program 1: fan-out and wall time. Sixteen workers, each "model call" is a sleep of a fixed length (a stand-in for latency),
# run with at most `limit` in flight at once. The wall time is MEASURED on this machine with time.perf_counter.
# The critical path in "waves" is ceil(16 / limit). One worker is 8 times slower than the others (a straggler).
import asyncio, math, random, time
N = 16; UNIT = 0.05                                        # one normal worker call = 50 ms
random.seed(4)
LAT = [UNIT * random.uniform(0.8, 1.2) for _ in range(N)]
STRAGGLER = 5; LAT[STRAGGLER] = UNIT * 8                   # worker 5 takes about 400 ms

async def worker(i, sem):
    async with sem:
        await asyncio.sleep(LAT[i]); return i

async def run(limit, wait):
    sem = asyncio.Semaphore(limit); t0 = time.perf_counter()
    tasks = [asyncio.create_task(worker(i, sem)) for i in range(N)]
    if wait == "all":
        done = await asyncio.gather(*tasks)
    else:                                                  # quorum: stop waiting when `wait` results are in, cancel the rest
        done = []
        for fut in asyncio.as_completed(tasks):
            done.append(await fut)
            if len(done) >= wait: break
        for t in tasks: t.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
    return time.perf_counter() - t0, len(done)

async def main():
    print(f"{N} workers, normal call about {UNIT * 1000:.0f} ms, worker {STRAGGLER} takes {LAT[STRAGGLER] * 1000:.0f} ms")
    print(f"{'in flight':>9} {'waves':>5} {'wall, wait for all':>19} {'wall, quorum 14 of 16':>22} {'results':>8}")
    for limit in (1, 2, 4, 8, 16):
        t_all, n_all = await run(limit, "all"); t_q, n_q = await run(limit, 14)
        print(f"{limit:>9} {math.ceil(N / limit):>5} {t_all * 1000:>16.0f} ms {t_q * 1000:>19.0f} ms {n_all:>4}/{n_q:<3}")
    print(f"sum of all latencies: {sum(LAT) * 1000:.0f} ms (what one agent doing the parts in turn would wait)")
asyncio.run(main())
```

```text
16 workers, normal call about 50 ms, worker 5 takes 400 ms
in flight waves  wall, wait for all  wall, quorum 14 of 16  results
        1    16             1231 ms                1153 ms   16/14 
        2     8              746 ms                 697 ms   16/14 
        4     4              484 ms                 373 ms   16/14 
        8     2              436 ms                 157 ms   16/14 
       16     1              434 ms                  81 ms   16/14 
sum of all latencies: 1118 ms (what one agent doing the parts in turn would wait)
```

Read down the first timing column: 1,231 ms with one in flight (this is the serial run, and the sum of the latencies is 1,118 ms, the difference being timer slack and scheduling), 746 ms with two, 484 ms with four, 436 ms with eight and 434 ms with sixteen. The curve flattens at about 435 ms because the straggler's 400 ms is the floor. Going from four slots to sixteen bought 50 ms, and going from one slot to four bought 750. The quorum column shows the other lever: with 8 or 16 in flight, waiting for 14 of 16 gives 157 ms or 81 ms against 436 or 434, because the straggler is cut off. With 4 in flight the quorum column is 373 ms, not 81: the straggler had already taken a slot before the others needed it, which is the cost of a small pool that a quorum does not remove.

The results column prints `16/14`: all 16 came back when waiting for all, 14 under the quorum. In a real system the two missing sections are the price of the 350 ms you saved, and the code has to tell the user.

<!-- play: genai-ma-fanout -->

### Program 2: unbounded fan-out against a rate-limited provider

The stand-in provider is an object in this process: it answers a 429 at once when more than 4 requests are in flight, and otherwise answers after 40 ms. It follows the common behaviour of a rate-limited API (a refusal status when you exceed the limit), not the rules of any real provider. Four client policies run the same fan-out of 4, 8, 16 and 32 workers: fire everything with no retry, fire everything and retry every failure at once (up to six times), fire everything and retry after a random wait that doubles each time ("backoff with jitter"), and hold a semaphore of 4 so that no more than 4 are ever in flight.

```python
# Program 2: an unbounded fan-out against a provider that allows at most 4 requests in flight.
# The "provider" is a stand-in object in this process: it answers 429 at once when more than 4 requests are in flight, else after 40 ms.
# It follows the common behaviour of a rate-limited API (a 429 status), not the rules of any real provider.
import asyncio, random, time
LIMIT = 4; LATENCY = 0.04

class Provider:
    def __init__(self): self.inflight = 0; self.max_inflight = 0; self.n429 = 0; self.n200 = 0
    async def call(self):
        if self.inflight >= LIMIT: self.n429 += 1; raise RuntimeError("429")
        self.inflight += 1; self.max_inflight = max(self.max_inflight, self.inflight)
        try: await asyncio.sleep(LATENCY)
        finally: self.inflight -= 1
        self.n200 += 1

async def naive(p, n):                                   # fan out everything at once, no retry
    res = await asyncio.gather(*[p.call() for _ in range(n)], return_exceptions=True)
    return sum(r is None for r in res)

async def retry_all(p, n, tries=6):                      # everything at once, but every failure is retried at once, no waiting
    async def one():
        for _ in range(tries):
            try: return await p.call()
            except RuntimeError: pass
        raise RuntimeError("gave up")
    res = await asyncio.gather(*[one() for _ in range(n)], return_exceptions=True)
    return sum(r is None for r in res)

async def bounded(p, n):                                 # at most LIMIT in flight on our side: never a 429
    sem = asyncio.Semaphore(LIMIT)
    async def one():
        async with sem: return await p.call()
    res = await asyncio.gather(*[one() for _ in range(n)], return_exceptions=True)
    return sum(r is None for r in res)

async def backoff(p, n, tries=8):                        # all at once, but a 429 waits a random, growing time before retrying
    rnd = random.Random(2)
    async def one():
        for k in range(tries):
            try: return await p.call()
            except RuntimeError: await asyncio.sleep(rnd.uniform(0, LATENCY * 2 ** k))
        raise RuntimeError("gave up")
    res = await asyncio.gather(*[one() for _ in range(n)], return_exceptions=True)
    return sum(r is None for r in res)

async def main():
    print(f"provider: at most {LIMIT} in flight, {LATENCY * 1000:.0f} ms per call")
    print(f"{'client':<30} {'workers':>7} {'succeeded':>10} {'429s':>5} {'max in flight':>13} {'wall':>8}")
    for n in (4, 8, 16, 32):
        for name, fn in (("naive fan-out, no retry", naive), ("fan-out + instant retry x6", retry_all),
                         ("fan-out + backoff with jitter", backoff), ("semaphore of 4", bounded)):
            p = Provider(); t0 = time.perf_counter(); ok = await fn(p, n); dt = time.perf_counter() - t0
            print(f"{name:<30} {n:>7} {ok:>6}/{n:<2} {p.n429:>5} {p.max_inflight:>13} {dt * 1000:>6.0f} ms")
asyncio.run(main())
```

```text
provider: at most 4 in flight, 40 ms per call
client                         workers  succeeded  429s max in flight     wall
naive fan-out, no retry              4      4/4      0             4    109 ms
fan-out + instant retry x6           4      4/4      0             4     89 ms
fan-out + backoff with jitter        4      4/4      0             4     79 ms
semaphore of 4                       4      4/4      0             4     85 ms
naive fan-out, no retry              8      4/8      4             4     51 ms
fan-out + instant retry x6           8      4/8     24             4     54 ms
fan-out + backoff with jitter        8      8/8      8             4    204 ms
semaphore of 4                       8      8/8      0             4    112 ms
naive fan-out, no retry             16      4/16    12             4     45 ms
fan-out + instant retry x6          16      4/16    72             4     49 ms
fan-out + backoff with jitter       16     16/16    32             4    232 ms
semaphore of 4                      16     16/16     0             4    278 ms
naive fan-out, no retry             32      4/32    28             4     56 ms
fan-out + instant retry x6          32      4/32   168             4     85 ms
fan-out + backoff with jitter       32     32/32    86             4    968 ms
semaphore of 4                      32     32/32     0             4    529 ms
```

With 4 workers all four policies succeed and nobody is refused: the fan-out fits the limit. At 8 workers the naive client gets 4 of 8 and 4 refusals. At 16 and 32 it gets **4 of 16 and 4 of 32 with 12 and 28 refusals**: only the first four requests to arrive were served and the rest were lost. The "instant retry" policy is worse than doing nothing in cost: it also ends with 4 successes of 16 and of 32, and it made 72 and 168 refused calls on the way, because every retry arrives while the same four slots are still busy. The backoff policy got 8 of 8, 16 of 16 and 32 of 32 through, but it made 8, 32 and 86 refused calls on the way and took 204, 232 and 968 ms. The semaphore policy never saw a refusal (0 for every size), also got everything through, and took 112, 278 and 529 ms. The wall times are noisy (timer resolution, thread scheduling, and the random waits): a first run of the same program gave 278 ms for backoff and 266 ms for the semaphore at 16 workers, and 917 ms and 509 ms at 32, and in the run shown the semaphore was slower than backoff at 16 workers. What did not change between runs is the shape: the semaphore is never refused, and at 32 workers it was about twice as fast as backoff in both runs because its workers waited their turn instead of guessing. The count of refused calls for backoff also changed between runs (94 against 86 at 32 workers), because the order in which tasks wake up changes which retries collide.

The policy that works is the dull one: **decide the concurrency on your side to be at or below the provider's limit.** Backoff is the second line of defence for the occasions on which the limit is shared with something you do not control, and the jitter (the random part of the wait) is what stops 16 workers from retrying at the same instant again. The retry-at-once policy is the one that looks like error handling and is a load generator.

### Program 3: what a small real model returns when asked for a plan

The planner is a model, and its output is text. This program asks **Qwen2.5-1.5B-Instruct** (a real local model, CPU, greedy decoding, one run per task) for a plan in JSON for six made-up tasks and then checks each reply as an orchestrator must: is it JSON, does it fit the schema (an id in snake case, a brief of 10 to 400 characters), are there at most 5 subtasks, are the ids unique, and does a brief lean on another subtask ("as above", "step 2", "the result of")? A small model is not a frontier model and the rates below are of this model on these six tasks, one run each, not a statement about planners in general. It needs `torch`, `transformers` and `pydantic`.

```python
# Program 3: what does a small real model return when asked to write a plan for an orchestrator?
# Model: Qwen2.5-1.5B-Instruct, CPU, no sampling, one run per task, up to 220 new tokens. Six made-up tasks.
# Each reply is checked the way an orchestrator must check it: is it JSON, does it fit the schema, is the number of subtasks within the
# limit, are the ids unique, and does a brief lean on another subtask ("as above", "step 1", ...) so the workers are not independent?
import json, re, sys, time, torch, transformers
from pydantic import BaseModel, Field, ValidationError
from transformers import AutoTokenizer, AutoModelForCausalLM
print("transformers", transformers.__version__, "torch", torch.__version__, "pydantic ok")
MODEL = "Qwen/Qwen2.5-1.5B-Instruct"; MAX_SUBTASKS = 5
tk = AutoTokenizer.from_pretrained(MODEL); model = AutoModelForCausalLM.from_pretrained(MODEL, dtype=torch.float32).eval()

class Subtask(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9_]{1,20}$")
    brief: str = Field(min_length=10, max_length=400)
class Plan(BaseModel):
    subtasks: list[Subtask] = Field(min_length=1)

SYSTEM = ("You are a planner for a team of workers who cannot see each other's work. Split the task into independent subtasks. "
          f"Reply with ONLY JSON of the form {{\"subtasks\": [{{\"id\": \"snake_case_id\", \"brief\": \"what the worker must do\"}}]}} with at most {MAX_SUBTASKS} subtasks.")
TASKS = ["Compare three database engines for a small web shop and recommend one.",
         "Write a short guide to setting up a Python project with tests and a linter.",
         "Summarise the pros and cons of remote work for a ten-person company.",
         "Prepare a checklist for moving a service from one cloud region to another.",
         "Explain how a hash table works and when it degrades, with two examples.",
         "Review a pull request that changes the payment retry logic and list risks."]
DEPENDS = re.compile(r"\b(previous|above|earlier|step \d|part \d|subtask \d|result of|based on the (?:output|result))\b", re.I)
rows = []
for task in TASKS:
    ids = tk.apply_chat_template([{"role": "system", "content": SYSTEM}, {"role": "user", "content": task}], add_generation_prompt=True, return_tensors="pt", return_dict=True)
    t0 = time.time()
    with torch.no_grad(): out = model.generate(**ids, max_new_tokens=220, do_sample=False)
    text = tk.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()
    body = re.sub(r"^```(?:json)?\s*|\s*```$", "", text)          # strip a code fence if the model added one
    verdict = []
    try: plan = Plan.model_validate_json(body)
    except ValidationError as e: plan = None; verdict.append("schema: " + str(e).splitlines()[0] + " " + str(e).splitlines()[1][:50])
    except Exception as e: plan = None; verdict.append("not json")
    if plan:
        n = len(plan.subtasks); names = [s.id for s in plan.subtasks]
        if n > MAX_SUBTASKS: verdict.append(f"{n} subtasks, over the limit of {MAX_SUBTASKS}")
        if len(set(names)) != n: verdict.append("duplicate ids")
        dep = [s.id for s in plan.subtasks if DEPENDS.search(s.brief)]
        if dep: verdict.append("brief leans on another: " + ", ".join(dep))
    rows.append((task, plan is not None, verdict or ["ok"], time.time() - t0, text))
    print(f"\nTASK: {task}\n  schema valid: {plan is not None}; checks: {'; '.join(verdict) or 'ok'}; {time.time() - t0:.0f}s\n  reply: {text[:260]!r}")
print(f"\nschema-valid plans: {sum(r[1] for r in rows)}/{len(rows)}; plans that pass every check: {sum(r[2] == ['ok'] for r in rows)}/{len(rows)}")
```

```text
transformers 5.27.1 torch 2.16.0+cpu pydantic ok

TASK: Compare three database engines for a small web shop and recommend one.
  schema valid: True; checks: ok; 25s
  reply: '{"subtasks": [{"id": "1", "brief": "Research and gather information about different database engines."}, {"id": "2", "brief": "Analyze the performance, scalability, cost, and security features of the selected databases."}, {"id": "3", "brief": "Identify which '

TASK: Write a short guide to setting up a Python project with tests and a linter.
  schema valid: False; checks: schema: 1 validation error for Plan   Invalid JSON: EOF while parsing a string at line; 39s
  reply: '{"subtasks": [{"id": "001", "brief": "Create a new directory for your project."}, {"id": "002", "brief": "Initialize a virtual environment using `python3 -m venv env`."}, {"id": "003", "brief": "Install required packages in your virtual environment using pip, '

TASK: Summarise the pros and cons of remote work for a ten-person company.
  schema valid: True; checks: ok; 22s
  reply: '{"subtasks": [{"id": "1", "brief": "Research and compile information on remote work benefits and drawbacks."}, {"id": "2", "brief": "Identify key stakeholders within the company to gather their perspectives."}, {"id": "3", "brief": "Categorize the gathered dat'

TASK: Prepare a checklist for moving a service from one cloud region to another.
  schema valid: True; checks: ok; 22s
  reply: '{"subtasks": [{"id": "1", "brief": "Identify all services and their dependencies"}, \n               {"id": "2", "brief": "Create a migration plan including timelines and milestones"},\n               {"id": "3", "brief": "Develop a risk assessment and mitigatio'

TASK: Explain how a hash table works and when it degrades, with two examples.
  schema valid: True; checks: 6 subtasks, over the limit of 5; 31s
  reply: '{"subtasks": [{"id": "001", "brief": "Define what a hash table is."}, {"id": "002", "brief": "Describe the process of inserting data into a hash table."}, {"id": "003", "brief": "Outline the steps involved in searching for an item in a hash table."}, {"id": "0'

TASK: Review a pull request that changes the payment retry logic and list risks.
  schema valid: False; checks: schema: 1 validation error for Plan   Invalid JSON: expected `,` or `]` at line 1 colu; 11s
  reply: '{"subtasks":[{"id":"review_payment_retry_logic","brief":"Review the changes made to the payment retry logic in the pull request"},{"id":"list_risks","brief":"Identify any potential risks associated with the updated payment retry logic"}}]'

schema-valid plans: 4/6; plans that pass every check: 3/6
```

The summary line says **4 of 6 replies fit the schema and 3 of 6 passed every check**. The three that failed failed in three different ways, and each way has its own guard.

- **Truncated JSON** (the guide to a Python project): the reply was cut off in the middle of a string, because the program allows 220 new tokens and the model was still writing a long list of steps. Two things follow: the plan needs a token budget that is large enough for the largest plan you allow (or a smaller limit stated in the prompt), and a truncated reply must be detected as such (a finish reason of "length" from the generation call) and not parsed as if it were complete.
- **Malformed JSON** (the pull-request review): the model closed the list with `}}]` instead of `}]}`, an error of one bracket that a human would repair at a glance and a parser rejects. A single retry with the parser's error message appended is the usual cure, and the stretch exercise asks you to measure it.
- **Over the limit** (the hash-table explanation): the instruction said "at most 5 subtasks" and the plan had 6. This is why the clamp is code, not a request. A model that is told a limit will respect it most of the time, and "most of the time" is not a guard.

Look also at the plan that passed. Its second and third briefs read "Analyze the performance, scalability, cost, and security features of the selected databases" and, in another plan, "Categorize the gathered data": each leans on the output of an earlier brief ("the selected databases" and "the gathered data" do not exist in a worker that sees only its own brief). My dependency check is a regular expression for phrases such as "as above" and "step 2", and it did not flag them, so the table's "checks: ok" is weaker than it looks: **the check passed and the briefs are not independent.** A phrase list is a cheap filter and no more. The honest tests for independence are to give a brief to a worker with nothing else and see whether it can do it (a worker that asks "which databases?" has failed the brief), or to have a second model read the plan with the question "does any brief need another brief's result?" and to measure that reader's agreement with you on a sample.

A last caution about what these numbers are. Six tasks, one run each, one small model, greedy decoding and a cap of 220 tokens: 4 of 6 could be 2 of 6 or 6 of 6 with a different prompt or a larger cap. They illustrate the kinds of failure to expect from a planner, and the rates you need are the ones from your own planner on your own 30 tasks (Step 3 of the CLI section).

### Program 4: a complete guarded orchestrator in plain Python

The planner and the workers are **scripted stand-ins**: the planner returns a fixed JSON text, a worker sleeps and returns one line. The code around them is the lesson. It validates the plan against a schema, clamps the fan-out to 5 workers and **says so**, runs the workers with 3 in flight and a deadline of 250 ms each, requires a quorum of 80% before it calls the run ok, and writes a report that lists what was not covered and what was not planned. The same program is then run with a planner that returns prose instead of JSON.

```python
# Program 4: a complete orchestrator-worker run in plain Python, with the guards that keep it bounded.
# Scripted stand-ins play the model (a planner function and a worker function). The code around them is the point:
#   plan validation (a schema) and a clamp on fan-out, a bounded number of workers in flight, a deadline per worker,
#   a quorum rule, and a synthesis step that says what is missing instead of hiding it. Real tokenizer for the briefs.
import asyncio, json, time
import tiktoken
from pydantic import BaseModel, Field, ValidationError
enc = tiktoken.get_encoding("cl100k_base"); tok = lambda x: len(enc.encode(x if isinstance(x, str) else json.dumps(x)))

class Subtask(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9_]{1,20}$")
    brief: str = Field(min_length=10, max_length=400)       # the ONLY thing a worker is told
class Plan(BaseModel):
    subtasks: list[Subtask] = Field(min_length=1)

MAX_WORKERS, IN_FLIGHT, DEADLINE, QUORUM = 5, 3, 0.25, 0.8   # clamp, concurrency, seconds per worker, fraction needed

def scripted_planner(task):                                   # stand-in for the planner model: returns text that SHOULD be JSON
    return json.dumps({"subtasks": [{"id": f"part_{i}", "brief": f"Summarise section {i} of the report in two sentences."} for i in range(8)]})

async def scripted_worker(sub, slow=()):                      # stand-in for a worker model call
    await asyncio.sleep(0.6 if sub.id in slow else 0.05)
    return f"[{sub.id}] two-sentence summary."

async def orchestrate(task, slow=()):
    raw = scripted_planner(task)
    try: plan = Plan.model_validate_json(raw)
    except ValidationError as e: return {"status": "bad plan", "error": str(e).splitlines()[0]}
    subs = plan.subtasks
    clamped = len(subs) > MAX_WORKERS
    subs = subs[:MAX_WORKERS]                                  # fan-out clamp: drop the extras and SAY so
    sem = asyncio.Semaphore(IN_FLIGHT); results, missing = {}, []
    async def run(s):
        async with sem:
            try: results[s.id] = await asyncio.wait_for(scripted_worker(s, slow), DEADLINE)
            except asyncio.TimeoutError: missing.append(s.id)
    t0 = time.perf_counter(); await asyncio.gather(*[run(s) for s in subs]); wall = time.perf_counter() - t0
    ok = len(results) / len(subs) >= QUORUM
    report = " ".join(results[s.id] for s in subs if s.id in results)
    if missing: report += f" NOT COVERED: {', '.join(sorted(missing))}."
    if clamped: report += f" NOT PLANNED (clamped): {len(plan.subtasks) - MAX_WORKERS} more subtasks."
    briefs = sum(tok(s.brief) for s in subs)
    return {"status": "ok" if ok else "below quorum", "workers": len(subs), "answered": len(results), "missing": sorted(missing),
            "wall_ms": round(wall * 1000), "brief_tokens_total": briefs, "report": report}

async def main():
    for label, slow in (("all workers healthy", ()), ("one slow worker", ("part_1",)), ("two slow workers", ("part_1", "part_3"))):
        out = await orchestrate("Summarise the report.", slow)
        print(f"--- {label}"); print(json.dumps(out, indent=1))
    print("--- a planner that returns prose instead of JSON")
    global scripted_planner
    scripted_planner = lambda task: "Sure! Here is a plan: first read part 1, then part 2."
    print(json.dumps(await orchestrate("Summarise the report."), indent=1))
asyncio.run(main())
```

```text
--- all workers healthy
{
 "status": "ok",
 "workers": 5,
 "answered": 5,
 "missing": [],
 "wall_ms": 127,
 "brief_tokens_total": 65,
 "report": "[part_0] two-sentence summary. [part_1] two-sentence summary. [part_2] two-sentence summary. [part_3] two-sentence summary. [part_4] two-sentence summary. NOT PLANNED (clamped): 3 more subtasks."
}
--- one slow worker
{
 "status": "ok",
 "workers": 5,
 "answered": 4,
 "missing": [
  "part_1"
 ],
 "wall_ms": 248,
 "brief_tokens_total": 65,
 "report": "[part_0] two-sentence summary. [part_2] two-sentence summary. [part_3] two-sentence summary. [part_4] two-sentence summary. NOT COVERED: part_1. NOT PLANNED (clamped): 3 more subtasks."
}
--- two slow workers
{
 "status": "below quorum",
 "workers": 5,
 "answered": 3,
 "missing": [
  "part_1",
  "part_3"
 ],
 "wall_ms": 323,
 "brief_tokens_total": 65,
 "report": "[part_0] two-sentence summary. [part_2] two-sentence summary. [part_4] two-sentence summary. NOT COVERED: part_1, part_3. NOT PLANNED (clamped): 3 more subtasks."
}
--- a planner that returns prose instead of JSON
{
 "status": "bad plan",
 "error": "1 validation error for Plan"
}
```

The first run: the planner proposed 8 subtasks, the clamp kept 5, all 5 answered, and the report ends "NOT PLANNED (clamped): 3 more subtasks". Without that clause a reader of the report would believe the task had been covered. The second run has one slow worker (600 ms against a 250 ms deadline): the worker was cancelled, 4 of 5 answered, 4 of 5 is 0.8 so the quorum was met and the status is `ok`, **and the report says "NOT COVERED: part_1"**. The third has two slow workers, 3 of 5 is 0.6, so the status is `below quorum` and the caller can decide to retry or to refuse. The fourth: a planner that answers "Sure! Here is a plan..." produces a validation error, the status is `bad plan`, and no worker is started. In a real system this is the branch where you retry the planner once with the validation error appended, and give up after that.

The briefs cost 65 tokens in total for the 5 workers (counted with tiktoken): the cost of a brief is small, and what it carries is the part that has to be right.

### Program 5: the same shape in real LangGraph, with `Send`

The LangGraph page on workflows builds this pattern with a conditional edge that returns one `Send` per brief, so that the number of worker nodes is decided at run time. The program does the same with a scripted planner (the number of subtasks depends on the task text), a clamp at 4, a reducer (`operator.add`) on the key the workers write to, and a synthesizer that notices when the plan was longer than the results.

```python
# Program 5: the orchestrator-worker shape in real LangGraph, with the Send API. The number of workers is decided at run time.
# The planner and the workers are scripted stand-ins (plain functions), so no model and no key are involved; the graph is real.
import warnings; warnings.simplefilter("ignore")
import importlib.metadata as md, operator, threading, time
from typing import Annotated, TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.types import Send
print("langgraph", md.version("langgraph"))

class State(TypedDict):
    task: str
    plan: list                                          # what the orchestrator decided: a list of briefs
    completed: Annotated[list, operator.add]            # workers append here; the reducer makes parallel writes safe
    final: str
class WorkerState(TypedDict):
    brief: str                                          # a worker is sent ONLY this, not the task and not its siblings' results

MAX_WORKERS = 4
def orchestrator(s):                                    # scripted planner: the number of subtasks depends on the task text
    n = 3 if "short" in s["task"] else 7
    return {"plan": [f"section {i + 1} of: {s['task']}" for i in range(n)]}
def assign_workers(s):                                  # a conditional edge that returns one Send per brief (clamped)
    return [Send("worker", {"brief": b}) for b in s["plan"][:MAX_WORKERS]]
seen_threads = set()
def worker(w):
    seen_threads.add(threading.current_thread().name); time.sleep(0.05)
    return {"completed": [f"done: {w['brief']}"]}
def synthesizer(s):
    dropped = len(s["plan"]) - len(s["completed"])
    return {"final": f"{len(s['completed'])} sections" + (f" ({dropped} planned sections dropped by the clamp)" if dropped else "")}

g = StateGraph(State)
g.add_node("orchestrator", orchestrator); g.add_node("worker", worker); g.add_node("synthesizer", synthesizer)
g.add_edge(START, "orchestrator"); g.add_conditional_edges("orchestrator", assign_workers, ["worker"]); g.add_edge("worker", "synthesizer"); g.add_edge("synthesizer", END)
app = g.compile()
for task in ("a short note on caching", "a long report on the whole system"):
    seen_threads.clear(); t0 = time.perf_counter()
    out = app.invoke({"task": task, "plan": [], "completed": [], "final": ""})
    print(f"task {task!r}: planned {len(out['plan'])}, ran {len(out['completed'])} workers, {len(seen_threads)} threads, {time.perf_counter() - t0:.2f}s -> {out['final']}")
print("a worker saw only its brief; the first completed entry is:", out["completed"][0])
print("order of results matches the plan order:", [c.split('of:')[0] for c in out["completed"]] == [f"done: section {i + 1} " for i in range(len(out['completed']))])
```

```text
langgraph 1.3.6
task 'a short note on caching': planned 3, ran 3 workers, 3 threads, 0.06s -> 3 sections
task 'a long report on the whole system': planned 7, ran 4 workers, 4 threads, 0.06s -> 4 sections (3 planned sections dropped by the clamp)
a worker saw only its brief; the first completed entry is: done: section 1 of: a long report on the whole system
order of results matches the plan order: True
```

For the short task the planner proposed 3 subtasks and 3 workers ran, on 3 threads; for the long one it proposed 7, the clamp kept 4 and the synthesizer reported "3 planned sections dropped by the clamp". Each worker received a state with only the `brief` key: it could not read the task or the other briefs, which is the isolation of the second diagram. The reducer on `completed` is why four workers could write to one key in the same step; without it LangGraph would raise an error for two writes to a key with no reducer (the state lesson of the LangGraph track measured that). The results came back in the order of the plan in this run, which I checked, but treat the order as an implementation detail and carry a brief id in each result if the order matters to you.

---

## 5. Practical CLI Workflows: Inspecting a Fan-Out

### Step 1: print the graph, and remember it is static

The compiled graph can print itself as a mermaid diagram, and a stream of updates shows what actually ran. This command imports Program 5's graph (put Program 5's lines up to the construction of `app` into a file called `p5_send_graph.py`):

```python
# Practical CLI check: print the compiled graph of Program 5 as a mermaid diagram, and the per-node updates of one run.
# Usage: save Program 5 as p5_send.py (without its last six lines), then run this file.
import warnings; warnings.simplefilter("ignore")
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()):
    import p5_send_graph as m
print(m.app.get_graph().draw_mermaid())
print("--- stream_mode='updates': one line per node run")
for update in m.app.stream({"task": "a short note on caching", "plan": [], "completed": [], "final": ""}, stream_mode="updates"):
    for node, delta in update.items(): print(f"{node:<13} -> keys {sorted(delta)}")
```

```text
---
config:
  flowchart:
    curve: linear
---
graph TD;
	__start__([<p>__start__</p>]):::first
	orchestrator(orchestrator)
	worker(worker)
	synthesizer(synthesizer)
	__end__([<p>__end__</p>]):::last
	__start__ --> orchestrator;
	orchestrator -.-> worker;
	worker --> synthesizer;
	synthesizer --> __end__;
	classDef default fill:#f2f0ff,line-height:1.2
	classDef first fill-opacity:0
	classDef last fill:#bfb6fc

--- stream_mode='updates': one line per node run
orchestrator  -> keys ['plan']
worker        -> keys ['completed']
worker        -> keys ['completed']
worker        -> keys ['completed']
synthesizer   -> keys ['final']
```

Notice that the diagram shows **one** worker node and a dotted edge, while the stream shows three runs of it. The graph is drawn from the wiring and the number of workers is a run-time fact. That is why a diagram in the design document cannot tell you how many workers a run used, and why the update stream (or the trace) is the thing to read in an investigation. The dotted line is how the drawing marks a conditional edge.

### Step 2: count workers and tokens per run from a trace

If your system writes one JSON line per model call with the agent's role and brief, a few lines of Python give you the fan-out per run and the briefs' size. This is a template for your trace file and not a run:

```text
$ python -c "import json,collections; c=collections.Counter(); [c.update([json.loads(l)['role']]) for l in open('trace.jsonl')]; print(c)"
```

A counter such as `Counter({'worker': 5, 'planner': 1, 'synth': 1})` is what a clamp of 5 should give. A worker count above your clamp means the clamp is not applied on every path.

### Step 3: replay the planner against a fixed task set

The reliable test of an orchestrator is not "does it work on my example" but "what share of plans pass the checks on 30 tasks". Program 3 is the shape of that test. Keep the tasks that produced bad plans, and run the set when you change the planner prompt or the model. Report the rates separately: valid JSON, valid schema, within the limit, independent briefs.

### Step 4: check the limit you actually have

Before choosing the number in flight, read the provider's limit from its documentation or its response headers, and put the number you chose in the configuration with a comment that says where it came from. Program 2's lesson is that the number belongs on your side.

---

## 6. Going Deeper

**What a good brief contains.** Anthropic's research-system write-up (13 June 2025) says each subagent needs "an objective, an output format, guidance on the tools and sources to use, and clear task boundaries". The semiconductor example above is the failure when the boundary is missing: three workers, three overlapping scopes. In the programs, the brief is 10 to 400 characters and the check on briefs is a stand-in for the harder check, which is that two briefs do not overlap. A cheap overlap check is to embed the briefs and compare them pairwise, which the embeddings track covers; a cruder one asks the planner to state, for each brief, what the other briefs do not cover.

**How many workers.** The same write-up gives its own scaling rules, which it embedded in the prompts: simple fact-finding "just 1 agent with 3-10 tool calls", direct comparisons "2-4 subagents with 10-15 calls each", and "more than 10 subagents" for complex research. They are a starting point for one system and not a law. The point for your own: put an explicit rule in the planner's prompt and enforce its upper end in code, as Program 4 does with `MAX_WORKERS`, because a model told "use as many as needed" will sometimes need forty.

**Synchronous waiting.** The same article says its lead agents "execute subagents synchronously, waiting for each set of subagents to complete", which blocks the lead from steering and lets one slow search stall the run, and that asynchronous execution would add parallelism and coordination problems. Program 1 is the quantitative version of the first half: the floor of a synchronous fan-out is its slowest worker, and a quorum or a deadline is how you move the floor.

**The reducer is not optional.** Whenever workers write to shared state in the same step, the key needs a rule for combining writes (an appending reducer for a list of results). The LangGraph page uses `Annotated[list, operator.add]` for this, and the state lesson of the LangGraph track measured what happens without it. The result of a worker should also carry which brief it answers, so that a missing or reordered result is visible.

**Cost.** The orchestrator pays for the plan and the synthesis, and the workers pay for the briefs and their own tool traffic. The count in lesson 00's Program 1 holds: for independent items with large tool results, the split is cheaper in tokens; the number of calls is higher; and the critical path is as short as the slowest wave. If your workers are not independent (they need the same large context), use the "full context" rows of that program to price it, and reconsider.

**When not to use it.** If the subtasks depend on each other's results, the pattern degrades to a pipeline with extra steps. Cognition's essay (12 June 2025) argues that parallel workers make "implicit decisions" that conflict, which is a risk exactly when the pieces share assumptions (the same code base, the same document). The mitigation is to make the shared assumptions part of every brief, or not to fan out.

---

## 7. Hands-On Lab: Bound It, Break It, Measure It

**Goal.** Take the orchestrator of Program 4 and make each guard fail on purpose, so that you know what it is for.

### Step 1: remove the clamp

In Program 4 set `MAX_WORKERS = 8`, run it, and read the report and `wall_ms`. The report no longer has the "NOT PLANNED" clause, and `workers` is 8. With `IN_FLIGHT = 3`, the 8 workers take three waves. Then set `IN_FLIGHT = 8` and compare `wall_ms`. This is Program 1's curve on your own program.

### Step 2: move the deadline

Set `DEADLINE = 0.7`. The slow worker (600 ms) now finishes, `missing` is empty, and `wall_ms` rises to about 600. Put the deadline back to 0.25 and set `QUORUM = 1.0`. The "one slow worker" run is now `below quorum`. Decide which of the two settings your use case wants, and write down why.

### Step 3: break the plan

Change the planner stand-in to return a valid JSON plan with two briefs that say "as described in the previous subtask" and add the dependency regular expression of Program 3 to the validator. Make the plan fail validation when a brief matches it, and run.

### Step 4: use your own provider limit

In Program 2 change `LIMIT` from 4 to 2 and `LATENCY` from 0.04 to 0.1. Predict the wall time of the semaphore client for 8 workers before you run it, then check the prediction.

### Change one thing and predict

In Program 1, set the straggler's latency to `UNIT * 2` instead of `UNIT * 8` and run it. Predict the wall time with 16 in flight, and say whether the quorum column still helps.

<details>
<summary>Answer</summary>

The floor falls from about 400 ms to about 100 ms plus slack, so the wall time with 16 in flight falls to about 100 to 130 ms. The quorum of 14 of 16 then saves almost nothing, because the slowest two workers (the straggler and the next slowest, at about 60 ms) are not much slower than the rest. A quorum pays when there is a **long tail**, not when the latencies are close together. The way to decide is to print the distribution of worker latencies from a trace before you set a quorum.
</details>

### Stretch

Add a retry of the planner to Program 4: when the plan fails validation, call the planner a second time with the validation error appended to its input, and give up after one retry. Measure how many of Program 3's six tasks end with a valid plan after one retry on the real model. No solution is given.

### What you should have noticed

The model's part of an orchestrator-worker system is small and the rest is ordinary engineering: a schema, a clamp, a limit on concurrency, a deadline, a quorum and an honest report. Each of those has a number in it that you choose. The wall time of a fan-out is set by its slowest worker unless you decide not to wait for it, and every decision not to wait must show up in the answer.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Throughput is fine at low volume and the error rate jumps when traffic doubles.</b></summary>

**Situation.** A research system fans out to 8 workers per request. At twice the traffic, requests start failing with rate-limit errors, and a retry setting that was added to "fix" it makes the dashboards worse.

**Question.** What do you check?

**Answer.** Compute the peak number of requests in flight: requests per second times the fan-out times the latency of a call. If it is above the provider's limit, the failure is a concurrency problem and not a model problem. Reproduce it with a stand-in provider with the same limit (Program 2). Fix it on your side with a global semaphore shared by all requests in the process (a per-request semaphore does not help when many requests run at once), keep a backoff with jitter as a second line, and count 429s in the trace so that you see them before users do.
</details>

<details>
<summary><b>Checkpoint 2: The final answers sometimes miss a whole section, and no error is logged.</b></summary>

**Situation.** Users report reports with a section missing. The logs show no exceptions.

**Question.** What do you check?

**Answer.** Compare, for each run, the number of briefs the planner produced, the number after the clamp, and the number of results the synthesizer received (Program 5 does this in its synthesizer). A silent clamp, a worker that timed out under a deadline and returned nothing, or a result that overwrote another because the key had no reducer all produce a short report without an exception. Fix by making each of those a visible clause in the report and a counter in the trace, and by carrying a brief id in every result.
</details>

<details>
<summary><b>Checkpoint 3: The planner works on the demo task and returns unusable plans on real tasks.</b></summary>

**Situation.** The orchestrator was developed on three tasks. In production a share of plans fail validation or contain subtasks that depend on one another.

**Question.** What do you check and change?

**Answer.** Build a set of 30 or more real tasks, run the planner on each, and report the rates for valid JSON, valid schema, within the clamp and independent briefs (Program 3's shape). Read the failures. If the model returns prose, add the schema to the prompt and use the provider's structured-output mode if there is one; if briefs depend on each other, either state the independence requirement more sharply in the prompt, or accept that the task is a pipeline and route it there. Add one retry with the validation error appended, and measure how many failures it recovers before deciding it is enough.
</details>

---

## Key takeaways

- **What does an orchestrator-worker system consist of?** A planner that writes briefs, a validation step, workers that each see only their brief, and a synthesizer that combines the results and reports what is missing.
- **When is it the right shape?** When the subtasks cannot be listed in advance and are independent. If you can write the list in advance, use a loop or a pipeline.
- **What sets the wall time of a fan-out?** The number of waves and the slowest worker. In Program 1 the curve went 1,231, 746, 484, 436 and 434 ms for 1, 2, 4, 8 and 16 in flight, and flattened at the 400 ms straggler.
- **What does a quorum do?** It stops waiting for the long tail: with 16 in flight, waiting for 14 of 16 took 81 ms instead of 434 ms, at the price of two missing results that the report must name.
- **What happens when a fan-out exceeds a provider's limit?** In Program 2, only the first 4 requests of 32 were served with no retry (28 refused). Instant retries made 168 refused calls for the same 4 successes. A semaphore of 4 on the client side never saw a refusal, and at 32 workers it finished in about half the time of backoff.
- **Can you trust the planner's output?** No. Parse it against a schema, clamp the fan-out, and check the briefs for dependencies. Program 3 measured a small real model: 4 of 6 plans fitted the schema and 3 of 6 passed every check, with truncated JSON, a misplaced bracket and 6 subtasks against a limit of 5 as the failures.
- **What must the final report contain?** The results, and a clear statement of what was not covered (timeouts) and what was not planned (clamp). Program 4 appends both.
- **What does a worker need in its brief?** An objective, an output format, the tools and sources to use, and clear boundaries, because it sees nothing else. Vague briefs gave duplicated work in the research system the lesson cites.

---

## Glossary: terms in one line

- **orchestrator**: the agent that splits a task into briefs and combines the results.
- **worker**: an agent instance that handles one brief in its own context and returns a short result.
- **brief**: the self-contained instruction a worker is given: objective, output format, tools and boundaries.
- **fan-out**: starting many workers on parts of one task at the same time.
- **clamp**: a hard upper limit on the number of workers that code enforces whatever the plan says.
- **semaphore**: a counter that lets at most N tasks hold a slot at once, used to limit concurrency.
- **backoff with jitter**: waiting a random time that grows with each retry, so that clients do not retry at the same instant.
- **straggler**: a worker much slower than the rest, which sets the wall time of a fan-out that waits for all.
- **quorum**: the number of results that is enough to proceed without waiting for the rest.
- **reducer**: the rule that combines several writes to one state key, needed when parallel workers write the same key.

---

## Further Reading & Sources

Opened for this lesson on 2026-12-29:

- [Building effective agents (Anthropic, 19 December 2024)](https://www.anthropic.com/engineering/building-effective-agents) - the orchestrator-workers workflow and when it fits.
- [How we built our multi-agent research system (Anthropic, 13 June 2025)](https://www.anthropic.com/engineering/multi-agent-research-system) - what a subagent's task description needs, the vague-task failure, the scaling rules in the prompts, parallelism and its synchronous bottleneck.
- [LangGraph: workflows and agents](https://docs.langchain.com/oss/python/langgraph/workflows-agents) - the orchestrator-worker example with `Send`, a worker state, and a reducer on the results key.
- [Don't Build Multi-Agents (Cognition, 12 June 2025)](https://cognition.com/blog/dont-build-multi-agents) - the argument about implicit decisions made by parallel workers.
- Model used in Program 3: Qwen2.5-1.5B-Instruct from the Hugging Face hub, run locally.
- Every latency, limit, task and number in the programs: this lesson, run on the versions named above. The provider in Program 2 is a stand-in in the same process. Nothing in it comes from a real incident or a real company.

## Next

[The Supervisor Pattern](../03-the-supervisor-pattern/README.md)
