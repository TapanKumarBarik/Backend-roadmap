# LCEL: The LangChain Expression Language

> **Prerequisites:** [Models and Messages](../02-models-and-messages/README.md), [Prompt Templates](../03-prompt-templates/README.md) and [Output Parsers](../04-output-parsers/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 80m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of LCEL:**
> **A pipe chain is a list of steps that all speak one protocol, so use it for short, mostly linear flows, and know the three places where the protocol quietly changes what you wrote.** Streaming stops at the first step that needs the whole input. In an `async` call, a function declared `async def` runs on the event loop, so blocking work inside it freezes every request on that worker. And `max_concurrency` is honoured by `batch` and by the threaded `invoke`, but this lesson measured that it is not applied to the branches of an `ainvoke` of a `RunnableParallel`. All three are shown below by running them.

---

After this lesson you can say what the `|` operator builds and what it turns into a `Runnable` on the way (a dict and a function), predict where a stream stops being a stream and fix it with a generator step, measure what a blocking call does inside an async chain, reason about the wall time of a parallel fan-out with and without a cap, order `with_retry` and `with_fallbacks` and count the calls that each order makes, filter `astream_events` so that an internal model never reaches the user, keep nested calls inside the trace tree, and read what a static type checker makes of a chain. Every program uses scripted stand-ins for the model (the classes `FakeListChatModel` and a small `BaseChatModel` subclass); **no provider produced any output**, and the failures are **constructed**.

**Versions of every run:** Python 3.12.14, `langchain-core` 1.9.7, `langchain` 1.7.1, `tenacity` 9.2.1, `mypy` 2.5.0 (Program 8 only), run on 2026-12-28 on a Windows laptop with 16 logical CPUs (this machine). Timings are wall-clock on that machine and will differ on yours; the shapes (what scales with what) are the point.

## 1. The question this lesson answers

You have a prompt, a model and a parser. You can call them by hand, one after the other. **What does writing `prompt | model | parser` buy you, what does it cost, and what do the other pieces of the expression language (parallel, branch, assign, retry, fallbacks, events) do when something goes wrong?**

The honest answer has two halves. The protocol is genuinely useful: the `Runnable` reference page, opened for this lesson, says that "any chain constructed this way will automatically have sync, async, batch, and streaming support", which is four kinds of call (each with a sync and an async form) on one object without writing separate functions. But the protocol has rules about concurrency, streaming and configuration that are easy to break without noticing, and the previous version of this lesson stated several numbers and behaviours about them without a source. This version runs them, and where a run contradicted the old text, the text changed.

---

## 2. Visual Mental Models

### What the pipe operator builds

```mermaid
flowchart TD
    A["prompt, model, parser joined with the pipe"] -- "builds" --> B["RunnableSequence with a steps list"]
    B -- "dict next to a Runnable" --> C["RunnableParallel"]
    B -- "function next to a Runnable" --> D["RunnableLambda"]
    C -- "all of them" --> E["one object with invoke, batch, stream and the async forms"]
    D -- "all of them" --> E
```

The `|` operator needs at least one side to be a `Runnable`; the other side may be a dict or a callable, which LangChain wraps. Program 1 shows both wrappings and the one case that does not work: two bare lambdas joined with `|` raise `TypeError` because Python itself has no `|` for functions.

### Where a stream stops

```mermaid
flowchart TD
    A["model yields 10 chunks, 50 ms apart"] --> B["StrOutputParser passes each chunk on"]
    B --> C{"next step has its own transform?"}
    C -- "generator step" --> D["chunks keep flowing: first at about 50 ms"]
    C -- "RunnableLambda func" --> E["buffers all input, then runs once: first at about 500 ms"]
```

A step that is a plain function receives one complete input, so it has to wait for the whole upstream stream. The `RunnableSequence` reference page says the same: a component without `transform` blocks streaming, and "if there are multiple blocking components, streaming begins after the last one".

### Retry and fallbacks are layers, and the order is yours

```mermaid
flowchart TD
    A["call"] --> B["with_fallbacks wrapper"]
    B -- "first" --> C["primary with_retry: 3 attempts"]
    B -- "if it raised" --> D["backup route"]
```

Swap the two wrappers (retry on the outside) and the whole pair is repeated. Program 5 counts the calls of both arrangements.

### Which piece for which job

| Need | Piece | Watch for |
| :--- | :--- | :--- |
| a linear flow of two to four steps | `a \| b \| c` | none; this is the case it was made for |
| run branches on the same input | `RunnableParallel` (or a dict next to a Runnable) | the output is a dict; `max_concurrency` and async (Program 4) |
| keep the input and add keys | `RunnablePassthrough.assign(...)` | every key stays in the payload until you `pick` |
| keep only some keys | `RunnablePassthrough().pick([...])` | missing keys fail late |
| a first-match router | `RunnableBranch` | the last argument is the default |
| custom code as a step | `RunnableLambda` (or a function) | buffers the whole input (Program 2); `async def` runs on the loop (Program 3) |
| a step that streams custom output | `RunnableGenerator` | the function takes an iterator and yields |
| transient errors | `with_retry` | retries every exception unless you narrow it (Program 5) |
| a backup route | `with_fallbacks` | only before the first streamed chunk (Program 5) |
| user-facing tokens only | `astream_events` with tags | include filters combine with OR (Program 6) |

---

## 3. Worked Example: One Chain, Seven Questions

> [!NOTE]
> **Constructed, not real.** The question, the replies and the failures are made up. What is real is what the classes did when run.

A support service has a chain: a router model decides which queue a message belongs to, a second model writes the reply, and a parser turns each message into a string. A developer wrote it as one pipe expression and now has seven questions, each of which a program below answers with a measurement.

1. **What object is this?** A `RunnableSequence` whose `steps` list holds the prompt, the model and the parser. A function added to the end becomes one more `RunnableLambda` step in the same flat list (Program 1).
2. **Does the user see tokens as they arrive?** Only if no step in the middle needs the whole text. A `RunnableLambda` that upper-cases the reply moved the first chunk from 66 ms to 506 ms (Program 2).
3. **Why does the server stall for everyone when one step is slow?** If the step is an `async def` that calls a blocking function, it runs on the event loop. Ten concurrent calls took 1.01 s instead of about 0.1 s, and the loop was blocked for nearly the whole second (Program 3).
4. **How long does a fan-out take?** The slowest branch, if all branches may run; `ceil(branches / cap)` waves of the slowest branch if you cap them; and the cap is not applied in the async path of `RunnableParallel` (Program 4).
5. **What happens when the model fails?** `with_retry` repeats the same call on every exception unless you narrow it; `with_fallbacks` tries a different route; the order of the two decides how many calls you pay for (Program 5).
6. **Why do the router's tokens appear in the user's chat?** The event filter matched on model type as well as on tag, and include filters are OR-ed (Program 6).
7. **Can the type checker still help?** Yes for annotated functions and typed parts; it falls back to `Any` after a dict and after an unannotated lambda (Program 8).

**What the example does not show.** It does not say how a provider behaves; every model here is scripted. It also does not say that an LCEL chain is the right design for the service: section 6 covers when plain code is simpler.

**Where it goes wrong, and the fix.** The tempting mistake is to read the chain as ordinary code that runs top to bottom, and to assume its performance and failure behaviour are what the expression looks like. The expression looks linear and synchronous; the runtime is a set of threads or coroutines with its own buffering rules. The fix is to measure the three behaviours above on your own chain before the first release, with the programs of this lesson as templates.

---

## 4. Runnable Python Example: Composition, Streaming, Async, Parallel, Resilience, Events, Nesting and Types

Programs 1 to 7 use `langchain-core` only, so they are plain blocks. Program 8 is run through `mypy`, not through Python. Outputs are pasted from real runs of exactly the code shown. The models are stand-ins; the Runnable machinery is the real one.

### Program 1: what the pipe builds

```python
# compose.py - what the | operator builds, what it coerces, and the five standard calls on one chain. Scripted model, no network.
import warnings; warnings.simplefilter("ignore")
from operator import itemgetter
from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.runnables import (RunnableLambda, RunnableParallel, RunnablePassthrough, RunnableSequence, RunnableBranch)

prompt = ChatPromptTemplate.from_messages([("system", "Answer briefly."), ("human", "{question}")])
model = FakeListChatModel(responses=["Paris is the capital of France."])
chain = prompt | model | StrOutputParser()

print("type of chain          :", type(chain).__name__)
print("steps                  :", [type(s).__name__ for s in chain.steps])
print("invoke                 :", chain.invoke({"question": "Capital of France?"}))

# coercion: a plain function and a dict become Runnables when they sit next to a Runnable
def shout(text: str) -> str: return text.upper()
c2 = chain | shout
print("function after |       :", [type(s).__name__ for s in c2.steps])
c3 = {"answer": chain, "echo": itemgetter("question")} | RunnableLambda(lambda d: f"{d['echo']} -> {d['answer']}")
print("dict before |          :", [type(s).__name__ for s in c3.steps])
print("dict branches          :", list(c3.steps[0].steps__.keys()))
print("c3.invoke              :", c3.invoke({"question": "Capital of France?"}))

# two plain callables never become a chain by themselves
try: (lambda x: x) | (lambda x: x)
except TypeError as e: print("two bare lambdas       :", type(e).__name__)

# assign keeps the input keys and adds new ones; pick keeps only the named ones
a = RunnablePassthrough.assign(upper=lambda d: d["question"].upper(), n=lambda d: len(d["question"]))
print("assign                 :", a.invoke({"question": "hi", "tenant": "t1"}))
print("assign | pick          :", (a | RunnablePassthrough().pick(["n", "tenant"])).invoke({"question": "hi", "tenant": "t1"}))

# the standard calls on one chain
print("batch                  :", chain.batch([{"question": "a"}, {"question": "b"}]))
print("stream pieces          :", list(chain.stream({"question": "x"}))[:3], "...")
print("transform exists on    :", {type(s).__name__: hasattr(s, "transform") for s in chain.steps})

# a branch: first condition that is true wins, the last argument is the default
br = RunnableBranch((lambda d: d["n"] > 10, RunnableLambda(lambda d: "long")), (lambda d: d["n"] > 3, RunnableLambda(lambda d: "medium")), RunnableLambda(lambda d: "short"))
print("branch                 :", [br.invoke({"n": n}) for n in (1, 5, 50)])

# the graph of the chain
g = chain.get_graph()
print("graph nodes            :", [n.name for n in g.nodes.values()])
```

Output:

```text
type of chain          : RunnableSequence
steps                  : ['ChatPromptTemplate', 'FakeListChatModel', 'StrOutputParser']
invoke                 : Paris is the capital of France.
function after |       : ['ChatPromptTemplate', 'FakeListChatModel', 'StrOutputParser', 'RunnableLambda']
dict before |          : ['RunnableParallel', 'RunnableLambda']
dict branches          : ['answer', 'echo']
c3.invoke              : Capital of France? -> Paris is the capital of France.
two bare lambdas       : TypeError
assign                 : {'question': 'hi', 'tenant': 't1', 'upper': 'HI', 'n': 2}
assign | pick          : {'n': 2, 'tenant': 't1'}
batch                  : ['Paris is the capital of France.', 'Paris is the capital of France.']
stream pieces          : ['P', 'a', 'r'] ...
transform exists on    : {'ChatPromptTemplate': True, 'FakeListChatModel': True, 'StrOutputParser': True}
branch                 : ['short', 'medium', 'long']
graph nodes            : ['PromptInput', 'ChatPromptTemplate', 'FakeListChatModel', 'StrOutputParser', 'StrOutputParserOutput']
```

Reading it. The chain is a `RunnableSequence`, and adding a function with `|` appended a fourth step to the **same flat list** rather than nesting a second sequence. A dict placed before a `RunnableLambda` became a `RunnableParallel` whose branches are the dict keys, in order; each branch got the whole input, which is why `itemgetter("question")` works as a branch. Two bare lambdas joined with `|` raised `TypeError`: the coercion happens only when one side is already a `Runnable`. `RunnablePassthrough.assign` returned the input dict **plus** the new keys (`tenant` survived), and `pick` kept only the keys named. `batch` returned one result per input in order. The `stream` call yielded one **character** per chunk because the scripted `FakeListChatModel` streams characters; a real model streams tokens. `RunnableBranch` returned the result of the first condition that was true and used its last argument as the default. The graph has the prompt's input node and the parser's output node in addition to the three steps, which is useful when you draw a chain.

### Program 2: where a stream stops

```python
# stream.py - where streaming stops: a RunnableLambda in the middle buffers, a generator function does not. Timings are wall-clock on this machine.
import warnings; warnings.simplefilter("ignore")
import time
from typing import Iterator
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, AIMessageChunk
from langchain_core.outputs import ChatGeneration, ChatGenerationChunk, ChatResult
from langchain_core.output_parsers import StrOutputParser
from langchain_core.runnables import RunnableLambda, RunnableGenerator

class Slow(BaseChatModel):
    """A scripted model that emits 10 words, one every 50 ms."""
    @property
    def _llm_type(self): return "slow"
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        text = "".join(c.message.content for c in self._stream(messages))
        return ChatResult(generations=[ChatGeneration(message=AIMessage(text))])
    def _stream(self, messages, stop=None, run_manager=None, **kw):
        for i in range(10):
            time.sleep(0.05)
            yield ChatGenerationChunk(message=AIMessageChunk(content=f"w{i} "))

def timed(chain, label):
    t0 = time.perf_counter(); first = None; n = 0
    for _ in chain.stream("go"):
        n += 1
        if first is None: first = time.perf_counter() - t0
    print(f"{label:34s} chunks={n:2d}  first chunk at {first*1000:4.0f} ms  total {1000*(time.perf_counter()-t0):4.0f} ms")

base = Slow() | StrOutputParser()
timed(base, "model | parser")
timed(base | RunnableLambda(lambda s: s.upper()), "... | RunnableLambda(func)")

def upper_stream(chunks: Iterator[str]) -> Iterator[str]:
    for c in chunks: yield c.upper()
timed(base | RunnableGenerator(upper_stream), "... | RunnableGenerator(generator)")

# a plain generator function inside RunnableLambda is also streamed, but only if it takes ONE input and yields
def gen_lambda(s: str):
    for w in s.split(): yield w.upper() + " "
timed(base | RunnableLambda(gen_lambda), "... | RunnableLambda(gen function)")

# a RunnableParallel streams dict chunks, one key at a time, as each branch produces output
from langchain_core.runnables import RunnableParallel
fan = RunnableParallel(a=Slow() | StrOutputParser(), b=RunnableLambda(lambda x: "done"))
chunks = list(fan.stream("go"))
print("parallel stream: chunks", len(chunks), "| first three", chunks[:3], "| keys seen", sorted({k for c in chunks for k in c}))
```

Output (timings vary by a few milliseconds from run to run):

```text
model | parser                     chunks=11  first chunk at   66 ms  total  521 ms
... | RunnableLambda(func)         chunks= 1  first chunk at  506 ms  total  507 ms
... | RunnableGenerator(generator) chunks=11  first chunk at   51 ms  total  506 ms
... | RunnableLambda(gen function) chunks=10  first chunk at  507 ms  total  507 ms
parallel stream: chunks 12 | first three [{'b': 'done'}, {'a': 'w0 '}, {'a': 'w1 '}] | keys seen ['a', 'b']
```

The model emits ten chunks 50 ms apart, so the whole reply takes about 0.5 s. With the parser alone, the first chunk reached the caller after 66 ms. With a `RunnableLambda(func)` after the parser, there was **one** chunk, and it arrived after 506 ms: the lambda collected the entire upstream stream, ran once, and emitted once. A `RunnableGenerator` restored the stream: eleven chunks (ten words and an empty closing chunk), the first after 51 ms. The fourth line is the subtle one: a `RunnableLambda` whose function is a *generator function* did produce several chunks, but **only after the whole input had arrived** (the first one at 507 ms). The generator form lets a lambda return many outputs; it does not make the lambda read its input incrementally. For that, the step needs to take an iterator, which is what `RunnableGenerator` does.

The last line shows a `RunnableParallel` streaming: it yielded dicts with **one key each** as each branch produced output (the fast branch `b` first, then the pieces of `a`). A UI that wants the final dict must merge them.

<!-- play: genai-lc-stream -->

### Program 3: blocking work inside an async chain

```python
# async.py - blocking work in sync func vs in async def, measured as concurrent ainvoke calls. Pool size, wall time, event-loop lag.
import warnings; warnings.simplefilter("ignore")
import asyncio, os, time, math, threading
from langchain_core.runnables import RunnableLambda

IO = 0.1   # seconds of blocking work per call

def blocking_sync(x):                 # sync func: LangChain runs it in the event loop's default thread pool on ainvoke
    time.sleep(IO); return x
async def blocking_async(x):          # async def that blocks: runs ON the event loop
    time.sleep(IO); return x
async def nonblocking_async(x):
    await asyncio.sleep(IO); return x

async def lag_probe(stop, out):
    worst = 0.0
    while not stop.is_set():
        t = time.perf_counter(); await asyncio.sleep(0.01)
        worst = max(worst, time.perf_counter() - t - 0.01)
    out.append(worst)

async def run(name, runnable, n):
    stop, out = asyncio.Event(), []
    probe = asyncio.create_task(lag_probe(stop, out)); await asyncio.sleep(0.05)
    t0 = time.perf_counter()
    await asyncio.gather(*(runnable.ainvoke(i) for i in range(n)))
    wall = time.perf_counter() - t0
    stop.set(); await probe
    print(f"{name:34s} n={n:3d}  wall {wall:5.2f} s  worst loop lag {out[0]*1000:6.0f} ms")

async def main():
    pool = min(32, (os.cpu_count() or 1) + 4)
    print("cpu_count", os.cpu_count(), "| asyncio default pool max_workers", pool)
    for n in (10, 100):
        await run("RunnableLambda(sync func)", RunnableLambda(blocking_sync), n)
        await run("RunnableLambda(async, blocking)", RunnableLambda(blocking_async), n)
        await run("RunnableLambda(async, awaits)", RunnableLambda(nonblocking_async), n)
    print("model of the first line  : ceil(100/%d) * %.1f = %.1f s" % (pool, IO, math.ceil(100 / pool) * IO))
    print("model of the second line :     100 * %.1f = %.1f s" % (IO, 100 * IO))
    # which thread ran the sync func under ainvoke?
    seen = {}
    def who(x): seen[threading.current_thread().name] = 1; return x
    await asyncio.gather(*(RunnableLambda(who).ainvoke(i) for i in range(5)))
    print("sync func thread names   :", sorted(seen)[:3], "... main thread is", threading.main_thread().name)
asyncio.run(main())
```

Output:

```text
cpu_count 16 | asyncio default pool max_workers 20
RunnableLambda(sync func)          n= 10  wall  0.15 s  worst loop lag     34 ms
RunnableLambda(async, blocking)    n= 10  wall  1.01 s  worst loop lag    998 ms
RunnableLambda(async, awaits)      n= 10  wall  0.09 s  worst loop lag     16 ms
RunnableLambda(sync func)          n=100  wall  0.54 s  worst loop lag     18 ms
RunnableLambda(async, blocking)    n=100  wall 10.11 s  worst loop lag  10103 ms
RunnableLambda(async, awaits)      n=100  wall  0.11 s  worst loop lag     16 ms
model of the first line  : ceil(100/20) * 0.1 = 0.5 s
model of the second line :     100 * 0.1 = 10.0 s
sync func thread names   : ['asyncio_6', 'asyncio_7', 'asyncio_8'] ... main thread is MainThread
```

Three functions do the same thing for 0.1 s: sleep with `time.sleep` in a plain `def`, sleep with `time.sleep` inside an `async def`, and wait with `await asyncio.sleep` inside an `async def`. Ten concurrent `ainvoke` calls took 0.15 s for the plain function (it ran on worker threads, and the worst loop lag was 34 ms), **1.01 s** for the blocking `async def` (ten calls in a row, with the loop frozen for 0.998 s at a stretch), and 0.09 s for the `async def` that awaits. At a hundred concurrent calls the blocking `async def` took **10.11 s** and the loop did not answer for 10.10 s, which is about `100 * 0.1`. The plain function took 0.54 s, which matches the pool model on the last two lines: the sync function ran on the event loop's default thread pool, which here has `min(32, cpu_count + 4) = 20` workers, so a hundred calls make `ceil(100 / 20) = 5` waves of 0.1 s. The worker thread names (`asyncio_6`, `asyncio_7`, and so on) show that it is the default executor of asyncio, not a LangChain-specific pool.

That corrects the previous version of this lesson, which said the pool was AnyIO's with 40 threads. On the installed version the pool is asyncio's default executor, and its size depends on the machine, so any capacity calculation must use the `max_workers` your own process has (`min(32, cpu_count + 4)` on Python 3.12) or an executor you set yourself. The `Runnable` reference page says that async methods "execute the sync counterpart using asyncio's thread pool" by default, which matches.

### Program 4: parallel branches and the cap

```python
# parallel.py - RunnableParallel timing (sync threads, async gather) and what max_concurrency does to it, and to batch. Peaks are counted, not assumed.
import warnings; warnings.simplefilter("ignore")
import asyncio, math, threading, time
from langchain_core.runnables import RunnableLambda, RunnableParallel

L = 0.2
active = 0; peak = 0; lock = threading.Lock()
def enter():
    global active, peak
    with lock: active += 1; peak = max(peak, active)
def leave():
    global active
    with lock: active -= 1
def reset():
    global active, peak
    active = peak = 0

def mk(name):
    def f(x):
        enter(); time.sleep(L); leave(); return f"{name}:{x}"
    return f
branches = {k: RunnableLambda(mk(k)) for k in "abcd"}
par = RunnableParallel(**branches)

def timed(label, fn):
    reset(); t0 = time.perf_counter(); out = fn(); dt = time.perf_counter() - t0
    print(f"{label:40s} wall {dt:4.2f} s  peak {peak}")
    return out

print("4 branches of %.1f s each; sequential would take %.1f s" % (L, 4 * L))
timed("invoke (sync, threads)", lambda: par.invoke("x"))
timed("invoke, max_concurrency=2", lambda: par.invoke("x", {"max_concurrency": 2}))
timed("invoke, max_concurrency=1", lambda: par.invoke("x", {"max_concurrency": 1}))
print("model for max_concurrency=2 : ceil(4/2) * %.1f = %.1f s" % (L, math.ceil(4 / 2) * L))

async def abranch(x):
    enter(); await asyncio.sleep(L); leave(); return x
apar = RunnableParallel(**{k: RunnableLambda(abranch) for k in "abcd"})
timed("ainvoke (async def, awaits)", lambda: asyncio.run(apar.ainvoke("x")))
timed("ainvoke, max_concurrency=2", lambda: asyncio.run(apar.ainvoke("x", {"max_concurrency": 2})))

# batch: 12 inputs through one lambda, with and without a cap
one = RunnableLambda(mk("i"))
timed("batch of 12, no cap", lambda: one.batch(list(range(12))))
timed("batch of 12, max_concurrency=3", lambda: one.batch(list(range(12)), {"max_concurrency": 3}))
print("model for the capped batch : ceil(12/3) * %.1f = %.1f s" % (L, math.ceil(12 / 3) * L))

aone = RunnableLambda(abranch)
timed("abatch of 12, max_concurrency=3", lambda: asyncio.run(aone.abatch(list(range(12)), {"max_concurrency": 3})))

# a chain: parallel inside a sequence; the cap in the config reaches the parallel step
chain = RunnableLambda(lambda x: x) | par | RunnableLambda(lambda d: sorted(d))
print("chain result :", timed("chain.invoke, max_concurrency=2", lambda: chain.invoke("x", {"max_concurrency": 2})))
```

Output:

```text
4 branches of 0.2 s each; sequential would take 0.8 s
invoke (sync, threads)                   wall 0.23 s  peak 4
invoke, max_concurrency=2                wall 0.40 s  peak 2
invoke, max_concurrency=1                wall 0.82 s  peak 1
model for max_concurrency=2 : ceil(4/2) * 0.2 = 0.4 s
ainvoke (async def, awaits)              wall 0.22 s  peak 4
ainvoke, max_concurrency=2               wall 0.21 s  peak 4
batch of 12, no cap                      wall 0.24 s  peak 12
batch of 12, max_concurrency=3           wall 0.81 s  peak 3
model for the capped batch : ceil(12/3) * 0.2 = 0.8 s
abatch of 12, max_concurrency=3          wall 0.82 s  peak 3
chain.invoke, max_concurrency=2          wall 0.40 s  peak 2
chain result : ['a', 'b', 'c', 'd']
```

Four branches of 0.2 s each ran in 0.23 s when uncapped (peak concurrency 4) and in **0.40 s** with `max_concurrency=2` (peak 2, which is `ceil(4/2) * 0.2`), and in 0.82 s with a cap of 1. A batch of twelve took 0.24 s uncapped with twelve calls at once, and 0.81 s with a cap of three (`ceil(12/3) * 0.2`, peak 3), and `abatch` took 0.82 s with the same peak. So far the cap behaves as the arithmetic says.

Then the surprise. `ainvoke` of a `RunnableParallel` with `max_concurrency=2` finished in 0.21 s with a **peak of 4**: the cap was not applied. The installed source of `RunnableParallel.ainvoke` explains it: it starts every branch as a task and waits for them with `asyncio.gather`, with no limiter, while the sync `invoke` uses an executor that takes the cap from the config. The last line shows the cap *is* applied when the parallel step sits in a sequence and is called with `invoke`. The practical rule: for a cap on concurrent *requests*, cap at the `batch` or `abatch` level, and for a cap on the branches of one request in async code, use a semaphore inside the branches (or a rate limiter on the model, lesson 02), not `max_concurrency` on the `RunnableParallel`.

### Program 5: retry, fallbacks and their order

```python
# resilience.py - with_retry and with_fallbacks on scripted failures: what is retried, what is not, in which order, and what happens during a stream.
import warnings; warnings.simplefilter("ignore")
import time
from langchain_core.runnables import RunnableLambda, RunnableGenerator

class Transient(Exception): pass
class Deterministic(Exception): pass   # stands for a 400-style error: the same input fails the same way every time

def flaky(fail_times, exc):
    calls = {"n": 0}
    def f(x):
        calls["n"] += 1
        if calls["n"] <= fail_times: raise exc(f"fail {calls['n']}")
        return f"ok after {calls['n']} calls"
    return RunnableLambda(f), calls

# 1. default with_retry retries EVERY exception type
r, c = flaky(2, Deterministic)
print("1 default retry, 2 failures  :", r.with_retry(stop_after_attempt=4, wait_exponential_jitter=False).invoke("x"), "| calls", c["n"])

# 2. restrict it to the transient type: the deterministic error stops at once
r, c = flaky(99, Deterministic)
try: r.with_retry(retry_if_exception_type=(Transient,), stop_after_attempt=4, wait_exponential_jitter=False).invoke("x")
except Deterministic as e: print("2 typed retry, deterministic :", type(e).__name__, "| calls", c["n"])
r, c = flaky(2, Transient)
print("2 typed retry, transient     :", r.with_retry(retry_if_exception_type=(Transient,), stop_after_attempt=4, wait_exponential_jitter=False).invoke("x"), "| calls", c["n"])

# 3. exhausted retries re-raise the last exception
r, c = flaky(99, Transient)
try: r.with_retry(retry_if_exception_type=(Transient,), stop_after_attempt=3, wait_exponential_jitter=False).invoke("x")
except Transient as e: print("3 exhausted                  :", e, "| calls", c["n"])

# 4. the backoff: two retries, measured. jitter off means NO wait at all; jitter on means exponential backoff with tenacity defaults
import inspect, tenacity
print("4 tenacity defaults          :", {k: v.default for k, v in inspect.signature(tenacity.wait_exponential_jitter.__init__).parameters.items() if k != "self"})
for label, kw in (("jitter off", dict(wait_exponential_jitter=False)), ("jitter on, defaults", dict()), ("jitter on, initial 0.05", dict(exponential_jitter_params={"initial": 0.05, "jitter": 0.05}))):
    r, c = flaky(2, Transient)
    t0 = time.perf_counter(); r.with_retry(retry_if_exception_type=(Transient,), stop_after_attempt=4, **kw).invoke("x")
    w = time.perf_counter() - t0
    print(f"4 two retries, {label:23s}: waited", f"{w:4.2f} s (random; expected 0.15 to 0.25 s)" if "0.05" in label else (f"{w:4.2f} s" if w < 1 else f"{'in 3 to 5 s' if 3 <= w <= 5 else round(w, 2)} (random: 1+u1 then 2+u2, each u under 1)"))

# 5. fallback: a different runnable takes over; with_fallbacks catches Exception by default
primary, pc = flaky(99, Deterministic)
backup = RunnableLambda(lambda x: "backup answer")
print("5 fallback                   :", primary.with_fallbacks([backup]).invoke("x"), "| primary calls", pc["n"])

# 6. the order matters: retry INSIDE the fallback wrapper (primary retried, then backup) vs retry OUTSIDE (the whole pair retried)
p, pc = flaky(99, Transient); b, bc = flaky(99, Transient)
inside = p.with_retry(retry_if_exception_type=(Transient,), stop_after_attempt=3, wait_exponential_jitter=False).with_fallbacks([b])
try: inside.invoke("x")
except Transient: print("6 retry inside fallbacks     : primary calls", pc["n"], "backup calls", bc["n"])
p, pc = flaky(99, Transient); b, bc = flaky(99, Transient)
outside = p.with_fallbacks([b]).with_retry(retry_if_exception_type=(Transient,), stop_after_attempt=3, wait_exponential_jitter=False)
try: outside.invoke("x")
except Transient: print("6 retry outside fallbacks    : primary calls", pc["n"], "backup calls", bc["n"])

# 7. restrict which exceptions trigger the fallback
p, pc = flaky(99, Deterministic)
only = p.with_fallbacks([backup], exceptions_to_handle=(Transient,))
try: only.invoke("x")
except Deterministic: print("7 exceptions_to_handle       : Deterministic was NOT handled, backup not used")

# 8. streams: a failure before the first chunk falls back, a failure after it does not
def before(chunks):
    raise Transient("before first chunk"); yield
def after(chunks):
    yield "one "; yield "two "; raise Transient("after two chunks")
def backup_gen(chunks):
    yield "backup "; yield "stream"
good = RunnableGenerator(backup_gen)
for label, bad in (("before first chunk", before), ("after two chunks ", after)):
    chain = RunnableGenerator(bad).with_fallbacks([good])
    got = []
    try:
        for ch in chain.stream("x"): got.append(ch)
        print(f"8 stream, fails {label}: chunks {got}")
    except Transient as e:
        print(f"8 stream, fails {label}: raised {e} after chunks {got}")
```

Output:

```text
1 default retry, 2 failures  : ok after 3 calls | calls 3
2 typed retry, deterministic : Deterministic | calls 1
2 typed retry, transient     : ok after 3 calls | calls 3
3 exhausted                  : fail 3 | calls 3
4 tenacity defaults          : {'initial': 1, 'max': 4.611686018427388e+18, 'exp_base': 2, 'jitter': 1, 'min': 0, 'multiplier': 1}
4 two retries, jitter off             : waited 0.00 s
4 two retries, jitter on, defaults    : waited in 3 to 5 s (random: 1+u1 then 2+u2, each u under 1)
4 two retries, jitter on, initial 0.05: waited 0.17 s (random; expected 0.15 to 0.25 s)
5 fallback                   : backup answer | primary calls 1
6 retry inside fallbacks     : primary calls 3 backup calls 1
6 retry outside fallbacks    : primary calls 3 backup calls 3
7 exceptions_to_handle       : Deterministic was NOT handled, backup not used
8 stream, fails before first chunk: chunks ['backup ', 'stream']
8 stream, fails after two chunks : raised after two chunks after chunks ['one ', 'two ']
```

Line 1: the default `with_retry` retried an exception of the class `Deterministic` (standing for an error that will happen again with the same input) and succeeded on the third call, because the default `retry_if_exception_type` is `(Exception,)`, as the reference page says. Line 2: narrowing the retry to the transient class stopped the deterministic error at **one** call. Line 3: when attempts ran out, the last exception was re-raised, after exactly `stop_after_attempt` calls.

Line 4 corrects another claim of the old text. With `wait_exponential_jitter=False` the two retries waited **0.00 s**: the installed code only builds a wait strategy when the flag is true, so turning jitter off turns the backoff off too, and failed calls are repeated immediately. With the flag on and the defaults (tenacity's `initial` of 1 s and `jitter` of 1 s, shown in the first line) the same two retries waited between 3 and 5 s (the sum of 1 + u1 and 2 + u2 for two random numbers below 1). With `exponential_jitter_params={"initial": 0.05, "jitter": 0.05}` they waited 0.17 s. The reference page lists the four parameter names but not their values, which is why the program prints them. Choose the numbers on purpose; a default of one second per first retry is a decision to wait.

Line 5: `with_fallbacks` called the backup after one primary call. Line 6 is the ordering result. With the retry **inside** the fallback wrapper, the primary was called 3 times and the backup once; with the retry **outside**, the pair was repeated: **3 primary calls and 3 backup calls**. Neither is wrong, but they cost differently, and lesson 00 showed how stacked retries multiply. Line 7: `exceptions_to_handle` limits the fallback to the listed classes; the deterministic error propagated and the backup was not used. Line 8: for streams, a failure **before** the first chunk fell back to the backup stream, and a failure **after** two chunks raised to the caller, who had already received `one` and `two`. A fallback cannot take back chunks that were already sent.

### Program 6: events, tags and the filter that leaks

```python
# events.py - astream_events (version v2) on a two-model chain: what the events are called, and how tags keep an internal model out of the user's stream.
import warnings; warnings.simplefilter("ignore")
import asyncio, collections
from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser

router = FakeListChatModel(responses=['{"route": "billing"}']).with_config({"tags": ["internal"], "run_name": "router_model"})
writer = FakeListChatModel(responses=["Your invoice is paid."]).with_config({"tags": ["user_sse"], "run_name": "final_synthesizer"})
chain = (ChatPromptTemplate.from_template("{q}") | router | StrOutputParser()
         | (lambda route: {"q": f"route={route}"})
         | ChatPromptTemplate.from_template("{q}") | writer | StrOutputParser())

async def main():
    events = [e async for e in chain.astream_events({"q": "hi"}, version="v2")]
    print("event kinds        :", dict(collections.Counter(e["event"] for e in events)))
    print("first and last     :", events[0]["event"], "|", events[-1]["event"])
    toks = [e for e in events if e["event"] == "on_chat_model_stream"]
    print("model stream events:", len(toks), "from", sorted({e["name"] for e in toks}))
    print("tags on those      :", sorted({t for e in toks for t in e["tags"]}))
    print("all tokens (leak)  :", "".join(e["data"]["chunk"].content for e in toks))
    def text(evs): return "".join(e["data"]["chunk"].content for e in evs if e["event"] == "on_chat_model_stream")
    only = [e async for e in chain.astream_events({"q": "hi"}, version="v2", include_tags=["user_sse"])]
    print("include_tags only  :", text(only), "| events", len(only))
    both = [e async for e in chain.astream_events({"q": "hi"}, version="v2", include_tags=["user_sse"], include_types=["chat_model"])]
    print("tags + types (OR)  :", text(both))
    excl = [e async for e in chain.astream_events({"q": "hi"}, version="v2", exclude_tags=["internal"], include_types=["chat_model"])]
    print("exclude_tags + type:", text(excl))
    named = [e async for e in chain.astream_events({"q": "hi"}, version="v2", include_names=["final_synthesizer"])]
    print("include_names      :", sorted({e["event"] for e in named}))
    ex = next(e for e in events if e["event"] == "on_chat_model_stream")
    print("event keys         :", sorted(ex))
asyncio.run(main())
```

Output:

```text
event kinds        : {'on_chain_start': 2, 'on_prompt_start': 2, 'on_prompt_end': 2, 'on_chat_model_start': 2, 'on_chat_model_stream': 41, 'on_parser_start': 2, 'on_parser_stream': 41, 'on_chat_model_end': 2, 'on_parser_end': 2, 'on_chain_stream': 22, 'on_chain_end': 2}
first and last     : on_chain_start | on_chain_end
model stream events: 41 from ['final_synthesizer', 'router_model']
tags on those      : ['internal', 'seq:step:2', 'seq:step:6', 'user_sse']
all tokens (leak)  : {"route": "billing"}Your invoice is paid.
include_tags only  : Your invoice is paid. | events 23
tags + types (OR)  : {"route": "billing"}Your invoice is paid.
exclude_tags + type: Your invoice is paid.
include_names      : ['on_chat_model_end', 'on_chat_model_start', 'on_chat_model_stream']
event keys         : ['data', 'event', 'metadata', 'name', 'parent_ids', 'run_id', 'tags']
```

`astream_events` with `version="v2"` (the default, according to the reference page) emits events whose names are `on_`, a type such as `chat_model`, and `start`, `stream` or `end` (for example `on_chat_model_stream`). The chain has two models, and each streamed the characters of its scripted reply, so there were 41 `on_chat_model_stream` events (20 + 21) and the same number of parser stream events. Without a filter the concatenated tokens are the router's JSON followed by the user's answer: the **leak** that the section 3 question 6 describes. `include_tags=["user_sse"]` alone kept only the answer. Adding `include_types=["chat_model"]` to it brought the router's tokens back, because **include filters are combined with OR**: an event is kept if it matches any of them, and the router *is* a chat model. The reference page does not say how the filters combine; the run does. For "everything of that type except the internal ones", use `exclude_tags=["internal"]` with the type (the `exclude_tags` line). Every event carries `event`, `name`, `data`, `tags`, `metadata`, `run_id` and `parent_ids`; tags are inherited from `with_config` and the pipeline adds `seq:step:N` tags.

### Program 7: a chain called inside a chain

```python
# nested.py - a RunnableLambda that calls another chain inside its body: does the inner run appear in the trace tree, and do tags and callbacks reach it?
import warnings; warnings.simplefilter("ignore")
import asyncio
from langchain_core.runnables import RunnableLambda, RunnableConfig
from langchain_core.tracers.run_collector import RunCollectorCallbackHandler

inner = RunnableLambda(lambda x: x + 1).with_config({"run_name": "inner_step"})

def show(label, handler):
    root = handler.traced_runs[-1] if handler.traced_runs else None
    def walk(r, d=0):
        return [("  " * d) + f"{r.name} tags={sorted(t for t in r.tags if not t.startswith('seq:'))}"] + [l for c in r.child_runs for l in walk(c, d + 1)]
    print(f"--- {label} (top-level traced runs: {len(handler.traced_runs)})")
    for run in handler.traced_runs:
        print("\n".join(walk(run)))

def implicit(x): return inner.invoke(x)                                     # no config passed
def explicit(x, config: RunnableConfig): return inner.invoke(x, config)    # config passed on
from concurrent.futures import ThreadPoolExecutor
def in_pool(x):                                                             # inner call made from your own thread pool, no config
    with ThreadPoolExecutor(1) as ex: return ex.submit(inner.invoke, x).result()
def in_pool_cfg(x, config: RunnableConfig):                                 # same, config passed explicitly
    with ThreadPoolExecutor(1) as ex: return ex.submit(inner.invoke, x, config).result()
async def aimplicit(x): return await inner.ainvoke(x)
async def aexplicit(x, config: RunnableConfig): return await inner.ainvoke(x, config)

for name, fn in (("sync, no config passed", implicit), ("sync, config passed", explicit), ("own thread pool, no config", in_pool), ("own thread pool, config passed", in_pool_cfg)):
    h = RunCollectorCallbackHandler()
    RunnableLambda(fn).with_config({"run_name": "outer"}).invoke(1, {"callbacks": [h], "tags": ["req-1"]})
    show(name, h)

async def amain():
    for name, fn in (("async, no config passed", aimplicit), ("async, config passed", aexplicit)):
        h = RunCollectorCallbackHandler()
        await RunnableLambda(fn).with_config({"run_name": "outer"}).ainvoke(1, {"callbacks": [h], "tags": ["req-1"]})
        show(name, h)
asyncio.run(amain())
```

Output:

```text
--- sync, no config passed (top-level traced runs: 1)
outer tags=['req-1']
  inner_step tags=['req-1']
--- sync, config passed (top-level traced runs: 1)
outer tags=['req-1']
  inner_step tags=['req-1']
--- own thread pool, no config (top-level traced runs: 1)
outer tags=['req-1']
--- own thread pool, config passed (top-level traced runs: 1)
outer tags=['req-1']
  inner_step tags=['req-1']
--- async, no config passed (top-level traced runs: 1)
outer tags=['req-1']
  inner_step tags=['req-1']
--- async, config passed (top-level traced runs: 1)
outer tags=['req-1']
  inner_step tags=['req-1']
```

A `RunnableLambda` often calls another Runnable in its body. In all four ordinary cases, sync and async, with the `config` argument passed on or not, the inner run (`inner_step`) appeared under the outer run in the trace tree and inherited the tag `req-1`: on Python 3.12 with this version of `langchain-core`, the current config travels in a context variable. The exception is the case that the program adds on purpose: when the inner call is made **from a thread that you started** (here a `ThreadPoolExecutor`), the context variable is not copied to the thread, so with no config passed the inner run was missing from the tree entirely. Passing `config` on explicitly fixed it. The lambda receives the config when its function has a parameter named `config`. This lesson ran only Python 3.12, so the behaviour on older Python versions, where asyncio tasks did not copy the context in every case, is **not tested** here.

### Program 8: what a type checker makes of a chain

```python
# types.py - what a static type checker sees in a pipe chain. Run through mypy, not through Python.
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langchain_core.output_parsers import StrOutputParser
from langchain_core.runnables import RunnableLambda, RunnableSequence, RunnableParallel

prompt = ChatPromptTemplate.from_template("{q}")
model = FakeListChatModel(responses=["x"])
parser = StrOutputParser()

reveal_type(prompt)
reveal_type(prompt | model)
reveal_type(prompt | model | parser)
reveal_type((prompt | model | parser).invoke({"q": "hi"}))
reveal_type(RunnableLambda(lambda s: len(s)))

def count(s: str) -> int: return len(s)
reveal_type(RunnableLambda(count))
reveal_type(parser | RunnableLambda(count))
reveal_type((parser | RunnableLambda(count)).invoke("abc"))
reveal_type(RunnableParallel(a=parser, b=RunnableLambda(count)))
reveal_type(RunnableSequence(prompt, model, parser))
reveal_type({"a": parser, "n": RunnableLambda(count)} | RunnableLambda(lambda d: d))
reveal_type(prompt | model | parser | count)
reveal_type(prompt | model | parser | (lambda s: s.upper()))
```

The command and its output:

```text
mypy 2.5.0 (compiled: yes)
05_types.py:11: note: Revealed type is "ChatPromptTemplate"
05_types.py:12: note: Revealed type is "RunnableSerializable[dict[str, Any], AIMessage]"
05_types.py:13: note: Revealed type is "RunnableSerializable[dict[str, Any], str]"
05_types.py:14: note: Revealed type is "str"
05_types.py:15: note: Revealed type is "RunnableLambda[Never, int]"
05_types.py:18: note: Revealed type is "RunnableLambda[str, int]"
05_types.py:19: note: Revealed type is "RunnableSerializable[BaseMessage | str, int]"
05_types.py:20: note: Revealed type is "int"
05_types.py:21: note: Revealed type is "RunnableParallel[str]"
05_types.py:22: note: Revealed type is "RunnableSequence[Never, Never]"
05_types.py:23: note: Revealed type is "RunnableSerializable[Any, Any]"
05_types.py:24: note: Revealed type is "RunnableSerializable[dict[str, Any], int]"
05_types.py:25: note: Revealed type is "RunnableSerializable[dict[str, Any], Any]"
```

The previous version of this lesson said that a pipe chain "collapses" to `Runnable[Any, Any]`. With `mypy` 2.5.0 and the installed `langchain-core`, that is only partly true. A prompt piped to a model and a parser is typed as `RunnableSerializable[dict[str, Any], str]`, and `invoke` on it is a plain `str`. A function with annotations keeps its types (`RunnableLambda[str, int]`), and `parser | RunnableLambda(count)` has the type `RunnableSerializable[BaseMessage | str, int]`. The checker loses the types in three places: an **unannotated lambda** (`RunnableLambda[Never, int]`, and a following `| (lambda s: ...)` gives an `Any` output), a **dict coerced into a parallel** (`RunnableSerializable[Any, Any]`), and the direct constructor `RunnableSequence(prompt, model, parser)` (`Never, Never`). The practical reading: annotate the functions you put in a chain, do not use lambdas in a chain that you want checked, and prefer `|` over the constructor for typing purposes. This tests `mypy` only; `pyright` has its own inference and was **not** run.

---

## 5. Practical CLI Workflows: Look at a Chain Without a Model

A chain can be inspected before any model is attached, and that is the cheapest debugging there is. Program 9 prints the versions, the runnable classes the installed package exports, the graph of a chain and a run tree for one call, all with scripted parts.

### Program 9: the commands

```python
# cli.py - look at a chain without a model: the runnable classes shipped, the steps and graph of a chain, and one cheap dry run through a trace printer.
import warnings; warnings.simplefilter("ignore")
import sys, langchain_core, langchain_core.runnables as R
from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.tracers.run_collector import RunCollectorCallbackHandler
print("python", sys.version.split()[0], "| langchain-core", langchain_core.__version__)
print("runnable classes :", sorted(n for n in R.__all__ if n.startswith("Runnable")))
print("helpers          :", sorted(n for n in R.__all__ if not n.startswith("Runnable")))
chain = ChatPromptTemplate.from_template("{q}") | FakeListChatModel(responses=["pong"]) | StrOutputParser()
g = chain.get_graph()
print("graph edges      :", sorted((g.nodes[e.source].name, g.nodes[e.target].name) for e in g.edges))
try: g.draw_ascii()
except ImportError as e: print("draw_ascii       :", str(e).split(":")[0] + " (an optional package)")
print("mermaid graph    :"); print("\n".join(l for l in g.draw_mermaid().splitlines() if "-->" in l).replace("\t", "  ").replace(";", ""))
h = RunCollectorCallbackHandler()
chain.invoke({"q": "ping"}, {"callbacks": [h]})
def walk(r, d=0):
    print("  " * d + f"{r.name} ({r.run_type})  inputs={list(r.inputs)[:2]}")
    for c in r.child_runs: walk(c, d + 1)
print("run tree of one invoke:")
walk(h.traced_runs[0])
```

Output:

```text
python 3.12.14 | langchain-core 1.9.7
runnable classes : ['Runnable', 'RunnableAssign', 'RunnableBinding', 'RunnableBranch', 'RunnableConfig', 'RunnableGenerator', 'RunnableLambda', 'RunnableMap', 'RunnableParallel', 'RunnablePassthrough', 'RunnablePick', 'RunnableSequence', 'RunnableSerializable', 'RunnableWithFallbacks', 'RunnableWithMessageHistory']
helpers          : ['AddableDict', 'ConfigurableField', 'ConfigurableFieldMultiOption', 'ConfigurableFieldSingleOption', 'ConfigurableFieldSpec', 'RouterInput', 'RouterRunnable', 'aadd', 'add', 'chain', 'ensure_config', 'get_config_list', 'patch_config', 'run_in_executor']
graph edges      : [('ChatPromptTemplate', 'FakeListChatModel'), ('FakeListChatModel', 'StrOutputParser'), ('PromptInput', 'ChatPromptTemplate'), ('StrOutputParser', 'StrOutputParserOutput')]
draw_ascii       : Install grandalf to draw graphs (an optional package)
mermaid graph    :
  PromptInput --> ChatPromptTemplate
  ChatPromptTemplate --> FakeListChatModel
  StrOutputParser --> StrOutputParserOutput
  FakeListChatModel --> StrOutputParser
run tree of one invoke:
RunnableSequence (chain)  inputs=['q']
  ChatPromptTemplate (prompt)  inputs=['q']
  FakeListChatModel (llm)  inputs=['prompts']
  StrOutputParser (parser)  inputs=['input']
```

Three habits follow. First, print `langchain-core.__version__` at the start of any bug report, because the behaviour in this lesson (the executor, the retry wait, the filter) is version-specific. Second, draw the graph: `get_graph().draw_mermaid()` works with no extra package, while `draw_ascii()` needs the optional `grandalf` package and raised `ImportError` here. Third, collect the run tree with a `RunCollectorCallbackHandler` and print it as above; in a test that is a cheap assertion that every step you expect is present and that no step ran twice.

### Program 10: how deep is the traceback?

```python
# trace.py - how deep is the traceback when a step inside a chain fails? Count frames, and count how many are inside langchain_core.
import warnings; warnings.simplefilter("ignore")
import asyncio, traceback
from langchain_core.runnables import RunnableLambda, RunnablePassthrough

def boom(x): raise ValueError("bad input")
ident = lambda x: x

def frames(exc):
    tb = traceback.extract_tb(exc.__traceback__)
    return len(tb), sum("langchain_core" in f.filename for f in tb)

def measure(label, chain, a=False):
    try:
        asyncio.run(chain.ainvoke(1)) if a else chain.invoke(1)
    except ValueError as e:
        total, lc = frames(e)
        print(f"{label:46s} frames {total:3d}  inside langchain_core {lc:3d}")

def plain(x): return boom(ident(ident(x)))
try: plain(1)
except ValueError as e: print(f"{'plain python function calls':46s} frames {frames(e)[0]:3d}  inside langchain_core {frames(e)[1]:3d}")
measure("the same function inside one RunnableLambda", RunnableLambda(plain))
for n in (1, 3, 6):
    steps = [RunnableLambda(ident)] * (n - 1) + [RunnableLambda(boom)]
    chain = steps[0]
    for s in steps[1:]: chain = chain | s
    measure(f"sequence of {n} lambdas, last fails (sync)", chain)
for n in (1, 3, 6):
    chain = RunnableLambda(ident)
    for _ in range(n - 1): chain = chain | RunnableLambda(ident)
    chain = chain | RunnablePassthrough.assign(x=RunnableLambda(boom))
    measure(f"{n} lambdas then assign(x=failing)", chain)
steps = [RunnableLambda(ident)] * 5 + [RunnableLambda(boom)]
c = steps[0]
for s in steps[1:]: c = c | s
measure("sequence of 6 lambdas, last fails (async)", c, a=True)
```

Output:

```text
plain python function calls                    frames   3  inside langchain_core   0
the same function inside one RunnableLambda    frames   8  inside langchain_core   5
sequence of 1 lambdas, last fails (sync)       frames   7  inside langchain_core   5
sequence of 3 lambdas, last fails (sync)       frames   8  inside langchain_core   6
sequence of 6 lambdas, last fails (sync)       frames   8  inside langchain_core   6
1 lambdas then assign(x=failing)               frames   6  inside langchain_core   5
3 lambdas then assign(x=failing)               frames   6  inside langchain_core   5
6 lambdas then assign(x=failing)               frames   6  inside langchain_core   5
sequence of 6 lambdas, last fails (async)      frames  15  inside langchain_core   9
```

The old text said that a nest of combinators wraps errors in "35+" or "48" internal frames. The measurement does not support a growth like that. A failing function called directly had 3 frames; inside one `RunnableLambda` it had 8, 5 of them in `langchain_core`; a sequence of one, three or six lambdas where the last fails had 7 or 8 frames, because the sequence is flat and the traceback only holds the path to the failing step. A failing step inside `RunnablePassthrough.assign` had 6. The async version of the six-step sequence had 15 frames, 9 of them in `langchain_core`. So the library adds a **constant** layer of frames, larger in async, and it does not grow with the number of steps in a flat chain. The honest cost is about five to ten frames of noise per traceback, which the `Runnable` name in each step can offset: give steps a `run_name` and read the run tree rather than the traceback.

Reading the documentation belongs to the workflow too. The pages used in this lesson were the `Runnable`, `RunnableSequence`, `astream_events`, `with_retry` and `RunnableWithFallbacks` references. Where a page did not say a thing (the combination of event filters, the retry wait values, the effect of `max_concurrency` in async), the answer in this lesson comes from a run, and it is labelled that way.

---

## 6. Going Deeper: When LCEL Helps, When Plain Code Is Simpler

**What the expression language is for.** It gives every step the same five calls, a shared config (tags, callbacks, `max_concurrency`) that flows to every child, and a run tree. If your steps are a prompt, a model and a parser, or a short fan-out and merge, the pipe is the shortest correct description, and it streams for free as long as every step can.

**Where it stops paying.** There are three signals that a section of code wants to be an ordinary function instead, and each one is something you can check in your own repository, not a threshold from this lesson. First, **branching that you have to read twice**: nested `RunnableBranch` and `assign` calls where a reader must track which keys exist at which step. A `def` with `if` statements and a few local variables is clearer, and it can still be wrapped in one `RunnableLambda` (or decorated with `@chain`) to keep the run tree. Second, **types you want checked**: Program 8 showed that annotated functions keep their types and lambdas and dicts lose them, so a typed function that returns a `list[BaseMessage]` is easier for the checker than a chain of coercions. Third, **loops and state**: a flow that goes back to an earlier step, calls tools until done or must pause and resume is a graph, and the next tracks of this module move to LangGraph for that (see [Why LangGraph: The Limits of Chains](../11-why-langgraph-the-limits-of-chains/README.md)); pipes describe a flow that goes forward.

**Streaming is a property of the weakest step.** Section 4 showed it with a lambda; the same holds for `RunnablePassthrough.assign` (which waits for the keys it computes) and any step that needs the whole text to decide, such as a validator. Design the chain so that the steps after the model are generators or parsers with a streaming `transform`, and put whole-text checks in a place where waiting is acceptable, or run them after the stream ends.

**Async is not free parallelism.** The event loop runs one thing at a time; it is fast because awaiting yields control. Anything blocking in an `async def` (a `requests` call, a synchronous database driver, a long CPU loop, `time.sleep`) takes the loop hostage for its duration, and Program 3 measured it linearly: `N` calls of `L` seconds take `N * L` seconds for every request on the worker. The fix is to use a non-blocking client in the `async def`, or to write the step as a plain `def` so that it runs on the thread pool, whose size you then own: `ceil(N / W) * L` is the time for `N` calls over `W` workers.

**Concurrency caps live in several places.** The `max_concurrency` config key is honoured by `batch`, `abatch` and the threaded `invoke` of `RunnableParallel` in the measurements above, not by the async `RunnableParallel.ainvoke`. A cap on requests per second to a provider is a different thing (a rate limiter on the model, lesson 02), and a cap on in-flight requests per process is a third (a semaphore around the whole chain call). Write down which of the three each setting is.

**Retries and fallbacks are policies, so give them a budget.** The default `with_retry` retries everything three times, which includes errors that cannot succeed. Narrow it to the classes that mean "try again" (the exception types of your client library for rate limits and timeouts), choose the wait numbers, and decide whether the fallback wraps the retry or the other way round with the call counts of Program 5 in mind. Remember that SDKs retry too: lesson 00 measured nine requests from three layers of three.

**Events are for UIs, tracing is for engineers.** `astream_events` is a convenient way to send tokens and status to a browser. It produces a lot of events (Program 6: 118 for one short two-model chain with a character-level fake model), so filter on the server, by tags set with `with_config`, and use `exclude_tags` for the internal ones rather than OR-ing includes.

---

## 7. Hands-On Lab: Break the Chain on Purpose

**Goal.** By the end you will have seen a stream stop, a loop freeze, a cap ignored and a retry multiply, each on your own machine, and know the number for each.

**Setup.** `uv pip install langchain-core` (or `langchain`). No key, no model, no network.

### Step 1: stop a stream

Run Program 2. Add a `RunnableGenerator` that puts a marker in front of every chunk, and check that the first chunk still arrives at about 50 ms. Then write the same change as a `RunnableLambda` that returns the marked string, and watch the first chunk move to about 0.5 s. Say in one sentence why.

### Step 2: freeze the loop

Run Program 3 with `IO = 0.05` and `n = 40`. Write down the wall time you expect for the three kinds of function before you run it, using `N * L` and `ceil(N / W) * L` with the `max_workers` that the first line prints for your machine.

### Step 3: find the cap that does not cap

In Program 4, add an `abatch` of the `RunnableParallel` (not of the lambda) with `max_concurrency=2` over three inputs and print the peak. Then add an `asyncio.Semaphore(2)` inside the branches and print the peak again.

### Step 4: count the calls of a policy

In Program 5, build a primary that always fails with a transient error and a backup that always succeeds. Count the calls for both orders of retry and fallback, with `stop_after_attempt=4`, and then add an SDK-like layer of three retries inside the primary. Predict the total before you run it.

### Change one thing and predict

In Program 4, set `max_concurrency=3` for the sync `invoke` of the four-branch `RunnableParallel`. **Predict** the wall time and the peak.

<details>
<summary>Answer</summary>

Four branches with a cap of three run in `ceil(4/3) = 2` waves of 0.2 s, so about **0.4 s**, with a peak of **3**. A run of that change printed 0.42 s and a peak of 3. Note that a cap of three does not give 0.3 s: the fourth branch cannot start until one of the first three has finished, and the waves are as long as the slowest branch.
</details>

### Stretch

Write a function `run_branches(branches, limit)` for async code that runs the branches of a fan-out with at most `limit` in flight, using one semaphore, and returns the dict in the order of the keys. Test it with a counter for the peak, as Program 4 does. No solution is given.

### What you should have noticed

The chain reads like straight-line code, and the runtime is not. A step that needs its whole input ends a stream. An `async def` is only as asynchronous as its body. A cap is a property of a specific call path, not of the word `max_concurrency`. Retry and fallback are two layers whose order multiplies or does not multiply the calls. Each of these has a number you can read off a run in a minute.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Internal model output appears in the chat window.</b></summary>

**Situation.** A chain with a router model and a writer model is streamed to a browser with `astream_events`, and users see fragments of the router's JSON before the answer.

**Question.** What do you check first, and what is the fix?

**Answer.** Print the `tags` and `name` of every `on_chat_model_stream` event, as Program 6 does, and look at the filter arguments: an `include_types` or `include_names` next to `include_tags` is an OR and lets the router through. Tag the router (`with_config(tags=["internal"])`) and use `exclude_tags`, or use only `include_tags` with the writer's tag. A pass is a test that streams the chain with scripted models and asserts that the concatenated tokens equal the writer's text exactly.
</details>

<details>
<summary><b>Checkpoint 2: Latency rises for all users when one step is slow, and CPU is idle.</b></summary>

**Situation.** Under load, every request on a worker gets slower together, although CPU use is low and the provider's latency is normal.

**Question.** What is the suspect, and how do you confirm it?

**Answer.** A blocking call inside an `async def` step, which stalls the event loop. Confirm with a loop-lag probe like the one in Program 3 (a task that sleeps 10 ms and records how late it wakes): lag that grows with concurrency is the sign, and `N * L` is the size of it. Fix by using a non-blocking client or by making the step a plain `def` so that it runs on the thread pool, and then size the pool (`ceil(N / W) * L`). A pass is a probe whose worst lag stays near the scheduler's own, as in the first and third lines of the output.
</details>

<details>
<summary><b>Checkpoint 3: The number of provider calls is three times what the traffic explains.</b></summary>

**Situation.** Dashboards show a transient-error rate of a few percent and provider call counts that are a multiple of request counts, with a retry wrapper and a backup route in the code.

**Question.** What do you compute, and what changes?

**Answer.** Count the layers: the order of `with_retry` and `with_fallbacks` (Program 5: 3 and 1 calls with the retry inside, 3 and 3 with it outside) times the retries of the SDK underneath (lesson 00). Put the counts in a test with a scripted failing primary and assert the totals. Narrow `retry_if_exception_type` to the transient classes so that deterministic errors cost one call. A pass is a test whose call counts equal the budget you wrote down.
</details>

---

## Key takeaways

- **What does the pipe operator build?** A flat `RunnableSequence`; a dict next to a Runnable becomes a `RunnableParallel` and a function becomes a `RunnableLambda`, and two bare functions cannot be piped.
- **Where does a stream stop?** At the first step that needs the whole input: a `RunnableLambda` moved the first chunk from 66 ms to 506 ms; a `RunnableGenerator` kept it at 51 ms.
- **What does a blocking call in an `async def` cost?** `N * L` seconds of event-loop time for everyone: 10.11 s for a hundred 0.1 s calls, against 0.54 s for the same work as a plain `def` on a 20-worker default pool.
- **Does `max_concurrency` always cap parallel branches?** No: it capped `invoke`, `batch` and `abatch` (peaks of 2 and 3), and was not applied to the branches of `ainvoke` of a `RunnableParallel` (peak 4).
- **Does `wait_exponential_jitter=False` mean fixed backoff?** No: it meant no wait at all (0.00 s for two retries); with it on and the defaults the same two retries waited 3 to 5 s.
- **How do retry and fallback order change the bill?** Retry inside fallbacks made 3 primary and 1 backup calls; retry outside made 3 and 3.
- **Why did the router's tokens still appear after filtering by tag?** Include filters are OR-ed, so adding a type filter matched the router; use `exclude_tags` with the type.
- **Do pipe chains lose their types?** Only in places: an unannotated lambda, a coerced dict and the sequence constructor gave `Any` or `Never` in `mypy` 2.5.0, while annotated functions and typed parts kept `dict[str, Any]` to `str`.

## Glossary: terms in one line

- **Runnable**: the protocol that gives a step `invoke`, `batch`, `stream`, their async forms and `astream_events`.
- **LCEL**: the pipe and composition syntax built on that protocol.
- **RunnableSequence**: the flat list of steps that `|` builds.
- **RunnableParallel**: a step that runs named branches on the same input and returns a dict.
- **transform**: the method that maps a stream of inputs to a stream of outputs; a step without it blocks streaming.
- **RunnableGenerator**: a step built from a generator function that takes an iterator of inputs.
- **max_concurrency**: a config key that limits how many calls run at once in `batch` and the threaded parallel path.
- **fallback**: a second Runnable that is called when the first raises.
- **event loop lag**: how late a task wakes up on the asyncio loop; it grows when something blocks the loop.
- **run tree**: the nested record of runs (steps and children) that callbacks and tracers receive.

---

## Further Reading & Sources

All pages were opened for this lesson on 2026-12-28; the source of `langchain-core` was read in the installed package.

- [`Runnable` reference](https://reference.langchain.com/python/langchain-core/runnables/base/Runnable) - the composition section ("any chain constructed this way will automatically have sync, async, batch, and streaming support"), and the note that async methods run the sync counterpart on the asyncio thread pool.
- [`RunnableSequence` reference](https://reference.langchain.com/python/langchain-core/runnables/base/RunnableSequence) - streaming only when every component implements `transform`, and "if there are multiple blocking components, streaming begins after the last one".
- [`astream_events` reference](https://reference.langchain.com/python/langchain-core/runnables/base/Runnable/astream_events) - version `v2` as the default, event names, and the include and exclude filters (how they combine is not stated there; Program 6 measures it).
- [`with_retry` reference](https://reference.langchain.com/python/langchain-core/runnables/base/Runnable/with_retry) - the parameters and defaults (`(Exception,)`, jitter on, three attempts).
- [`RunnableWithFallbacks` reference](https://reference.langchain.com/python/langchain-core/runnables/fallbacks/RunnableWithFallbacks) - fallbacks "tried in order until one succeeds or all fail".
- Related lessons: [Output Parsers](../04-output-parsers/README.md) and [Why LangGraph: The Limits of Chains](../11-why-langgraph-the-limits-of-chains/README.md).

---

## Next

Continue to **[Chains](../06-chains/README.md)** to see which of the older chain classes were kept and which moved, and how the pieces of this lesson replace them.
