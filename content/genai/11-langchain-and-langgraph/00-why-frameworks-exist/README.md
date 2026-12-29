# Why Frameworks Exist (and When to Skip Them)

> **Prerequisites:** [Building a ReAct Agent From Scratch](../../10-ai-agents/03-building-a-react-agent-from-scratch/README.md), [Provider Abstraction and Model Routing](../../06-openai-and-the-model-landscape/17-provider-abstraction-and-model-routing/README.md) and [Naive RAG End to End](../../09-retrieval-augmented-generation/01-naive-rag-end-to-end/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of LLM Frameworks:**
> **Adopt a framework for the plumbing you would otherwise rebuild, and measure what it costs before you decide.** The plumbing is a shared call protocol, streaming, tracing that follows a call through nested steps, one message format across providers, and (in LangGraph) saved state that survives a crash or a pause. The costs are real and can be measured on your own machine: import time, depth of the stack, a second place where retries can happen, and prompts that live in somebody else's code. This lesson measures each of them on the installed versions and ends with a rule you can apply without a slogan.

---

After this lesson you can say what a framework gives a model-calling program that a provider SDK does not, name the four costs of using one and measure each, show by counting HTTP requests that two retry layers multiply and do not add, say which of the old LangChain classes still exist in the current release and where they went, and decide for a given service whether to call the SDK directly, to build on `langchain-core`, or to build on LangGraph. Everything runs offline: the "provider" is a local stand-in server, there is no key, and no model answers anything. The services in the worked example are **constructed**.

**Versions used in every run of this track:** Python 3.12.14, `langchain` 1.7.1, `langchain-core` 1.9.7, `langgraph` 1.3.6, `langchain-openai` 1.8.11, `langchain-classic` 1.1.0, `openai` 3.76.1, run on 2026-12-28 on a Windows laptop (this machine). The package names and the current API are checked against the official documentation pages listed at the end, opened the same day.

## 1. The question this lesson answers

In Track 10 you built an agent in about a hundred lines of standard-library Python, and it worked. So the question is fair: **what does a framework add that you cannot write yourself in an afternoon, what does it cost, and where is the line between "use it" and "skip it"?**

A good answer has two halves, and each half fails if it is told without the other. A team that adopts a framework out of habit pays the costs and gets none of the benefit for a service with one prompt. A team that rejects frameworks on principle ends up writing the same streaming merger, the same trace propagation and the same crash-recovery code, usually worse. The lesson therefore does not argue for either side. It measures the benefit (what you get from one successful call and from a pipeline of three steps), measures the cost (imports, hops, retries, hidden prompts), and then states the decision as questions about your own service.

One more thing needs saying before any code. LangChain changed a great deal between 2023 and today. Much of what is written about it (blog posts, old tutorials, and the previous version of this lesson) describes classes that have since moved or been deprecated. The lesson checks each name it uses by importing it, and section 5 shows what happens when you import the old ones.

---

## 2. Visual Mental Models

### The layers between your code and the provider

```mermaid
flowchart TD
    A["Your code: the prompt, the data, the decisions"] --> B["Framework: one call protocol, messages, streaming, callbacks, graphs"]
    B --> C["Provider SDK: HTTP, timeouts, retries, error types"]
    C --> D["Provider API"]
```

Each arrow is a place where something can be added, and a place where something can go wrong. The framework sits above the SDK and does not replace it: `langchain-openai` imports the `openai` package and calls it. This is why the retry behaviour of the SDK is still there when you use the framework, and why a framework retry placed on top of it multiplies instead of replacing.

### How retries stack

```mermaid
flowchart TD
    W["Worker: redelivers a failed job, 3 deliveries"] --> F["Framework: with_retry, 3 attempts"]
    F --> S["SDK: max_retries 2, 3 attempts"]
    S --> H["Provider answers 429"]
```

If every layer retries on every failure, one logical call can become `3 x 3 x 3 = 27` HTTP requests. The number is not a guess: Program 1 below counts the requests that arrive at a local server, and 27 is what it counts.

### The decision as a path

```mermaid
flowchart TD
    Q["A workload: what does it need?"] --> A{"Loops, saved state, or a pause for a person?"}
    A -- "yes" --> G["LangGraph: a graph with state and checkpoints"]
    A -- "no" --> B{"Several steps, or more than one provider, or tracing?"}
    B -- "yes" --> C["langchain-core: Runnables and messages"]
    B -- "no" --> D["Provider SDK: call it directly"]
```

The path has no numbers on it on purpose. The previous version of this lesson attached thresholds such as "two hops" and "a 1,000 ms p99" to the boxes. Those were rules of thumb with no source behind them, and they would have been wrong for a service with one hop that needs a pause for human approval. Section 6 explains the questions behind each branch.

### What the framework gives you, in four rows

| Capability | Without a framework | With `langchain-core` / LangGraph |
| :--- | :--- | :--- |
| One call protocol | each SDK has its own method names and result types | `invoke`, `stream`, `batch` and the async twins on every component |
| One message and result type | `ChatCompletion`, `Message`, Gemini `Content` ... | `AIMessage` with `usage_metadata`, the same for all providers |
| Tracing across steps | pass a trace id through every function | callbacks follow the call into nested steps by themselves |
| Saved state and pauses | write it, test it, migrate it | LangGraph checkpointers and `interrupt` (lessons 15 and 16) |

The first three rows are shown by running code in section 4. The fourth is the reason LangGraph exists and is the subject of the second half of the track.

---

## 3. Worked Example: Two Constructed Services

> [!NOTE]
> **Constructed, not real.** Neither service exists. The numbers for retries and import time come from the programs in section 4, run on this machine.

**Service A: a ticket classifier.** One prompt goes in with a ticket's text, one short label comes out. One provider. It is called from a request handler that already has a timeout, and nobody needs to pause it. What does a framework add here? The call protocol is one method call. The message type is one string. Tracing a single call is a log line. There is no state. The framework does add something you have to pay for: a heavier import, and a second retry owner. The honest answer is that the provider SDK called directly is the better fit, and what you should still copy from the framework world is the habit of keeping the prompt as one named, reviewed piece of text (section 4, Program 4, shows a test that locks it).

**Service B: an approval agent.** A user asks for a refund. The service retrieves the policy text, drafts a decision, calls a tool that looks up the order, loops if the draft cites a rule it cannot find, and at the end waits for a person to approve, which may take hours. Count what you would have to write by hand: a loop with a stop rule (Track 10, lesson 07), saved state so that a restart does not lose the run, a way to stop in the middle and to continue with the human's answer, one message format if you later add a second provider, and traces that show which step of which loop did what. Every item is a known problem with a known solution in LangGraph, and none is a feature of your product. This is a workload for LangGraph, with `langchain-core` components inside its nodes.

**What happens to retries in B.** Suppose the worker that runs B redelivers a failed job up to three times, the model wrapper uses its default (the SDK's two retries), and someone adds `.with_retry()` with its default of three attempts "to be safe". The measured result in section 4 is that one failed call becomes `3 x 3 x 3 = 27` requests, and the wait is not small: the framework's own backoff slept for about 4 seconds in the nine-request case and about 11 seconds in the 27-request case, with a stand-in that answers instantly. Against a real provider that is rate limiting you, you would be sending 27 requests into the limit that caused the failure. The fix is one owner: set `max_retries=0` on the model and let exactly one layer retry.

**Where it goes wrong, and the fix.** The tempting mistake is to put the decision on the technology ("we are a LangChain shop") instead of on the workload. A shop that is right to use LangGraph for B can be wrong to use it for A, and the reverse is just as true. Decide per service, write the reason in the design note, and revisit it when the workload changes.

---

## 4. Runnable Python Example: Measuring the Costs and the Benefits

The first program and the third need libraries (`openai`, `langchain-openai`, `langchain-core`), so they are plain blocks, not Run-button blocks. The outputs are pasted from real runs on the versions above. The model is not a model: it is a small `http.server` stand-in that returns an error or the documented chat-completions shape. Every output below labelled "stand-in" comes from that server and says nothing about any provider.

### Program 1: count the requests behind one failed call

The stand-in answers every request with HTTP 429 and a `retry-after-ms: 5` header (the SDK honours that header, so the SDK's own waits stay short). The program records every request that reaches the server, so the count is a fact and not a calculation.

```python
# retries.py - count the HTTP requests that one failed call really causes, at each layer. Needs: openai, langchain-openai, langchain-core.
import json, os, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
os.environ["OPENAI_API_KEY"] = "sk-placeholder-this-is-not-a-key"     # the SDK insists on a value; the stand-in ignores it

HITS = []                                              # one entry per HTTP request that reaches the server
class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        self.rfile.read(int(self.headers.get("Content-Length", 0)))
        HITS.append(self.path)
        body = json.dumps({"error": {"message": "rate limit (stand-in)", "type": "rate_limit_error"}}).encode()
        self.send_response(429)                        # always fail, so every retry layer gets to act
        self.send_header("Content-Type", "application/json")
        self.send_header("retry-after-ms", "5")        # the SDK honours this, so the demo does not sleep for seconds
        self.send_header("Content-Length", str(len(body)))
        self.end_headers(); self.wfile.write(body)
    def log_message(self, *a): pass

server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{server.server_port}/v1"

import openai
from langchain_openai import ChatOpenAI

def attempts(label, fn, deliveries=1):
    HITS.clear(); t0 = time.perf_counter()
    for _ in range(deliveries):                        # a queue worker that redelivers a failed job
        try: fn()
        except Exception as e: err = type(e).__name__
    print(f"{label:<58} requests={len(HITS):>2}  last error={err}  {time.perf_counter()-t0:.2f}s")

sdk = openai.OpenAI(base_url=BASE)
sdk0 = openai.OpenAI(base_url=BASE, max_retries=0)
call_sdk  = lambda c: c.chat.completions.create(model="m", messages=[{"role": "user", "content": "hi"}])
lc  = ChatOpenAI(model="m", base_url=BASE)
lc0 = ChatOpenAI(model="m", base_url=BASE, max_retries=0)

attempts("openai SDK, defaults", lambda: call_sdk(sdk))
attempts("openai SDK, max_retries=0", lambda: call_sdk(sdk0))
attempts("ChatOpenAI, defaults", lambda: lc.invoke("hi"))
attempts("ChatOpenAI, max_retries=0", lambda: lc0.invoke("hi"))
attempts("ChatOpenAI defaults + .with_retry(stop_after_attempt=3)", lambda: lc.with_retry(stop_after_attempt=3).invoke("hi"))
attempts("ChatOpenAI max_retries=0 + .with_retry(stop_after_attempt=3)", lambda: lc0.with_retry(stop_after_attempt=3).invoke("hi"))
attempts("defaults + .with_retry(3) + worker redelivers 3 times", lambda: lc.with_retry(stop_after_attempt=3).invoke("hi"), deliveries=3)
attempts("one owner: max_retries=0, worker redelivers 3 times", lambda: lc0.invoke("hi"), deliveries=3)
server.shutdown()
```

Output (from a local stand-in, run on 2026-12-28):

```text
openai SDK, defaults                                       requests= 3  last error=RateLimitError  0.08s
openai SDK, max_retries=0                                  requests= 1  last error=RateLimitError  0.02s
ChatOpenAI, defaults                                       requests= 3  last error=OpenAIRateLimitError  0.02s
ChatOpenAI, max_retries=0                                  requests= 1  last error=OpenAIRateLimitError  0.00s
ChatOpenAI defaults + .with_retry(stop_after_attempt=3)    requests= 9  last error=OpenAIRateLimitError  3.55s
ChatOpenAI max_retries=0 + .with_retry(stop_after_attempt=3) requests= 3  last error=OpenAIRateLimitError  3.87s
defaults + .with_retry(3) + worker redelivers 3 times      requests=27  last error=OpenAIRateLimitError  11.32s
one owner: max_retries=0, worker redelivers 3 times        requests= 3  last error=OpenAIRateLimitError  0.01s
```

Read it from the top. The SDK with defaults sends 3 requests: one try and two retries. `ChatOpenAI` has the same behaviour because it hands the work to the SDK: its `max_retries` field is `None` by default, which means "use the SDK's default of 2". Adding `.with_retry(stop_after_attempt=3)` on top gives `3 x 3 = 9`. Redelivery by a worker gives `9 x 3 = 27`. The two "one owner" rows send 3 requests in total, and the second of them (the framework retry) took 3.87 seconds, because `with_retry` uses its own exponential backoff with jitter (its documented default, `wait_exponential_jitter=True`); two waits of seconds in front of a server hint of 5 ms show that it does not use the header. Two details are worth keeping. The error type that comes out of `ChatOpenAI` is `OpenAIRateLimitError`, a name of `langchain-openai` that wraps the SDK's `RateLimitError`; code that catches `openai.RateLimitError` has to be checked against it. And the default retry of the SDK is not specific to this stand-in: the SDK's README says it retries "connection errors and HTTP 408, 409, 429, and 5xx responses" up to twice by default.

### Program 2: the arithmetic behind the counts

The standard library is enough for the formula, and this block runs in the browser.

```python
# amplification.py - worst-case requests and worst-case wait when retry layers stack. Standard library only.
def worst_case(layers, timeout_s=10.0, base_s=0.5, cap_s=8.0):
    """layers: retries added by each layer, outermost last. Returns (max requests per logical call, rough worst-case seconds)."""
    attempts = 1
    for r in layers: attempts *= 1 + r
    wait = sum(min(cap_s, base_s * 2 ** min(i, 6)) for i in range(attempts - 1))   # one shared backoff curve: a simplification
    return attempts, attempts * timeout_s + wait

for label, layers in [("SDK default only",                    [2]),
                      ("SDK default + with_retry(3 attempts)", [2, 2]),
                      ("... + worker redelivers 3 times",      [2, 2, 2]),
                      ("one owner: SDK 0, worker 2",           [0, 2])]:
    n, t = worst_case(layers)
    print(f"{label:<40} layers={str(layers):<10} max requests={n:>2}   worst wall time ~ {t:6.1f} s")
```

Output:

```text
SDK default only                         layers=[2]        max requests= 3   worst wall time ~   31.5 s
SDK default + with_retry(3 attempts)     layers=[2, 2]     max requests= 9   worst wall time ~  129.5 s
... + worker redelivers 3 times          layers=[2, 2, 2]  max requests=27   worst wall time ~  453.5 s
one owner: SDK 0, worker 2               layers=[0, 2]     max requests= 3   worst wall time ~   31.5 s
```

The request counts match what Program 1 measured: `3`, `9`, `27`, `3`. The wall times are **not** measurements. They assume that every attempt runs into a 10-second timeout, which is a made-up round figure, and a single backoff curve; they are there to show the order of magnitude: a call that fails slowly can occupy a worker for minutes, not seconds, once layers stack. The general formula is `attempts = (1 + R_sdk) x (1 + R_fw) x (1 + R_app)`.

<!-- play: genai-lc-retry -->

### Program 3: what the framework gives you on a successful call

This stand-in returns success, in the documented chat-completions shape, once as a normal response and once as a stream of chunks. The same two calls then go through the SDK and through LangChain.

```python
# buys.py - what the framework gives you on a successful call. The "provider" is a local stand-in that returns the documented chat-completions shape.
import json, os, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
os.environ["OPENAI_API_KEY"] = "sk-placeholder-this-is-not-a-key"
ANSWER = "Retries belong to one layer."

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        req = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if req.get("stream"):
            self.send_response(200); self.send_header("Content-Type", "text/event-stream"); self.end_headers()
            words = ANSWER.split(" ")
            for i, w in enumerate(words):
                delta = {"role": "assistant", "content": w + ("" if i == len(words) - 1 else " ")}
                chunk = {"id": "cmpl-1", "object": "chat.completion.chunk", "model": "stand-in", "choices": [{"index": 0, "delta": delta, "finish_reason": None}]}
                self.wfile.write(f"data: {json.dumps(chunk)}\n\n".encode())
            last = {"id": "cmpl-1", "object": "chat.completion.chunk", "model": "stand-in", "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}]}
            self.wfile.write(f"data: {json.dumps(last)}\n\ndata: [DONE]\n\n".encode())
        else:
            body = json.dumps({"id": "cmpl-1", "object": "chat.completion", "model": "stand-in",
                "choices": [{"index": 0, "message": {"role": "assistant", "content": ANSWER}, "finish_reason": "stop"}],
                "usage": {"prompt_tokens": 12, "completion_tokens": 6, "total_tokens": 18}}).encode()
            self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(body)))
            self.end_headers(); self.wfile.write(body)
    def log_message(self, *a): pass
server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{server.server_port}/v1"

import openai
from langchain_openai import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.tracers.run_collector import RunCollectorCallbackHandler

# 1. the raw SDK
r = openai.OpenAI(base_url=BASE).chat.completions.create(model="m", messages=[{"role": "user", "content": "One rule about retries?"}])
print("SDK  :", type(r).__name__, "|", r.choices[0].message.content, "|", r.usage.total_tokens, "tokens")

# 2. the same call through LangChain: one pipeline, and a result type that is the same for every provider
model = ChatOpenAI(model="m", base_url=BASE)
chain = ChatPromptTemplate.from_messages([("system", "Answer in one sentence."), ("human", "{q}")]) | model | StrOutputParser()
collector = RunCollectorCallbackHandler()
print("chain:", repr(chain.invoke({"q": "One rule about retries?"}, config={"callbacks": [collector]})))
msg = model.invoke("One rule about retries?")
print("model:", type(msg).__name__, "| usage_metadata =", msg.usage_metadata)

# 3. streaming: the framework merges the chunks for you
total = None
for chunk in model.stream("One rule about retries?"):
    total = chunk if total is None else total + chunk
print("stream:", type(total).__name__, "| merged content =", repr(total.content))

# 4. the trace tree came for free: nobody passed a trace context into the pipeline
def show(run, depth=0):
    print("  " * depth + f"{run.name} ({run.run_type})")
    for child in run.child_runs: show(child, depth + 1)
show(collector.traced_runs[0])
server.shutdown()
```

Output (from a local stand-in that follows the documented shape, not from the provider):

```text
SDK  : ChatCompletion | Retries belong to one layer. | 18 tokens
chain: 'Retries belong to one layer.'
model: AIMessage | usage_metadata = {'input_tokens': 12, 'output_tokens': 6, 'total_tokens': 18, 'input_token_details': {}, 'output_token_details': {}}
stream: AIMessageChunk | merged content = 'Retries belong to one layer.'
RunnableSequence (chain)
  ChatPromptTemplate (prompt)
  ChatOpenAI (llm)
  StrOutputParser (parser)
```

Four things happened that the SDK alone would not do. The result of the model call is an `AIMessage` whose token counts are in `usage_metadata` under the same names whatever the provider calls them (the stand-in's `prompt_tokens` became `input_tokens`). The stream of pieces was added together with `+`, because `AIMessageChunk` defines addition (the framework's merge of content, tool-call pieces and metadata is what you would otherwise write by hand). The pipeline `prompt | model | parser` ran as one object with one `invoke`. And a callback attached once at the top produced a run tree with each step as a child, with no trace id passed through any function. Lesson 17 uses the same mechanism for tracing and debugging.

### Program 4: a golden test for a prompt that you own

The fourth cost of a framework is a prompt that lives in somebody else's code. The program hashes the rendered messages of a prompt you wrote, compares the hash to the one recorded when the prompt was reviewed, shows that a one-word edit changes it, and prints the first line of the text that the old `RetrievalQA` chain carries inside the library.

```python
# prompt_hash.py - a golden-hash test for the prompt you own, and the same hash for a prompt that lives inside a library.
import hashlib
from langchain_core.prompts import ChatPromptTemplate
from langchain_classic.chains.retrieval_qa.prompt import PROMPT as RETRIEVAL_QA_PROMPT

def digest(prompt):
    rendered = "".join(f"{m.type}:{m.content}\n" for m in prompt.format_messages(ticket="Card charged twice"))
    return hashlib.sha256(rendered.encode()).hexdigest()[:12]

def build(system): return ChatPromptTemplate.from_messages([("system", system), ("human", "{ticket}")])

GOLDEN = "b4f929eb3abd"                      # pasted from the first run, when the prompt was reviewed
for label, system in [("reviewed prompt ", "You are a strict billing classifier. Return JSON only."),
                      ("one word changed", "You are a strict billing classifier. Return json only.")]:
    d = digest(build(system)); print(label, ":", d, "matches golden:", d == GOLDEN)

print("RetrievalQA's own prompt text lives in library code:", hashlib.sha256(RETRIEVAL_QA_PROMPT.template.encode()).hexdigest()[:12])
print(RETRIEVAL_QA_PROMPT.template.splitlines()[0])
```

Output:

```text
reviewed prompt  : b4f929eb3abd matches golden: True
one word changed : 0342b3e3b9e4 matches golden: False
RetrievalQA's own prompt text lives in library code: c73001dcf3dc
Use the following pieces of context to answer the question at the end. If you don't know the answer, just say that you don't know, don't try to make up an answer.
```

A hash like this is cheap and catches the failure that matters: a prompt that changes without anyone deciding to change it. The last two lines show what "a prompt in library code" means in practice: if you used `RetrievalQA`, this sentence was part of every request, and the only way you would know is to read the library. The previous version of this lesson claimed that such a prefix changed between minor releases and broke prompt caching; this lesson did not compare two releases, so it makes no claim about whether it did. The point that stands without that claim is that you cannot review a prompt you cannot see.

### Program 5: the cost of a hop, and the cost of an import

Two small programs measure the first and second cost. The first times a three-step `RunnableSequence` against the same three plain functions.

```python
# overhead.py - what does one Runnable hop cost on this machine? Plain functions vs the same functions as a RunnableSequence.
import statistics, time
from langchain_core.runnables import RunnableLambda

f1, f2, f3 = (lambda x: x + 1), (lambda x: x * 2), (lambda x: x - 3)
plain = lambda x: f3(f2(f1(x)))
chain = RunnableLambda(f1) | RunnableLambda(f2) | RunnableLambda(f3)
assert plain(5) == chain.invoke(5) == 9

def per_call_us(fn, n=2000, repeats=5):
    runs = []
    for _ in range(repeats):
        t0 = time.perf_counter()
        for i in range(n): fn(i)
        runs.append((time.perf_counter() - t0) / n * 1e6)
    return statistics.median(runs)

p, c = per_call_us(plain), per_call_us(chain.invoke)
print(f"plain functions : {p:8.2f} us per call")
print(f"3-step sequence : {c:8.0f} us per call  ({c/3:.0f} us per hop)")
print(f"for scale, one model call of 400 ms is {400_000/c:,.0f} sequences of this size")
```

Output of two runs (this machine, one process each):

```text
plain functions :     0.08 us per call
3-step sequence :      293 us per call  (98 us per hop)
for scale, one model call of 400 ms is 1,366 sequences of this size

plain functions :     0.09 us per call
3-step sequence :      429 us per call  (143 us per hop)
for scale, one model call of 400 ms is 932 sequences of this size
```

A hop costs about 0.1 to 0.15 milliseconds on this machine, and the two runs differ by a factor of 1.5, so the honest statement is "roughly a tenth of a millisecond". The 400 ms is a made-up round figure for a model call, not a measurement. Against a model call, one hop is negligible; against a function that costs a microsecond, it is a factor of thousands. That is a reason to keep a `RunnableLambda` chain out of an inner loop over 100,000 rows and to leave it around the model calls. The previous version of the lesson gave "0.5 to 4 ms per hop" with no source; the measured value here is smaller.

The second program times a fresh interpreter importing each package.

```python
# weight.py - what each import costs on this machine: wall time of a fresh interpreter, best of 5, and how many modules end up loaded.
import subprocess, sys, time
SNIPPETS = ["pass", "import httpx", "import openai", "import langchain_core", "from langchain_core.runnables import RunnableLambda",
            "import langchain_openai", "import langgraph.graph", "import langchain", "from langchain.agents import create_agent"]
for s in SNIPPETS:
    best = 9e9
    for _ in range(5):
        t0 = time.perf_counter(); subprocess.run([sys.executable, "-W", "ignore", "-c", s], check=True); best = min(best, time.perf_counter() - t0)
    n = subprocess.run([sys.executable, "-W", "ignore", "-c", s + "\nimport sys; print(len(sys.modules))"], capture_output=True, text=True).stdout.strip()
    print(f"{s:<52} {best*1000:6.0f} ms   {n:>5} modules")
```

Output (this machine, 2026-12-28, best of 5):

```text
pass                                                     63 ms      49 modules
import httpx                                            200 ms     187 modules
import openai                                          1020 ms     954 modules
import langchain_core                                   170 ms     168 modules
from langchain_core.runnables import RunnableLambda     849 ms     852 modules
import langchain_openai                                1893 ms    1579 modules
import langgraph.graph                                 1231 ms    1057 modules
import langchain                                         46 ms      50 modules
from langchain.agents import create_agent              1365 ms    1132 modules
```

Three readings. The `openai` SDK alone is already about one second on this laptop, so a framework does not start from zero. `import langchain_core` by itself takes 170 ms, but using the Runnable classes loads the rest and costs about 850 ms, which is the figure that matters. `import langchain` takes 46 ms and loads almost nothing (50 modules against 49 for an empty interpreter); the cost arrives with `create_agent`, which brings in 1,132 modules and 1.4 seconds. For a long-running server this is paid once at start. For a function that starts cold on every request, it is paid every time, and that is the case where the choice of a thin SDK client matters.

---

## 5. Practical CLI Workflows: Inspecting the Install and the Old Names

Frameworks are software you install, so the first practical skill is reading what you installed. All of these run in the same virtual environment as the programs above.

**Which packages did I get, and which pulls which?**

```bash
uv pip tree --package langchain --depth 2
```

```text
langchain v1.7.1
├── langchain-core v1.9.7
│   ├── certifi v2026.11.20
│   ├── httpx v0.29.0
│   ├── jsonpatch v1.49
│   ├── jsonpointer v3.13
│   ├── langchain-protocol v0.0.22
│   ├── langsmith v0.18.3
│   ├── packaging v26.4
│   ├── pydantic v2.14.4
│   ├── pyyaml v6.0.5
│   ├── tenacity v9.2.1
│   ├── typing-extensions v4.16.0
│   └── uuid-utils v1.3.0
├── langgraph v1.3.6
│   ├── langchain-core v1.9.7 (*)
│   ├── langgraph-checkpoint v4.4.2
│   ├── langgraph-prebuilt v1.2.0
│   ├── langgraph-sdk v0.4.17
│   ├── pydantic v2.14.4 (*)
│   └── xxhash v4.1.0
└── pydantic v2.14.4 (*)
(*) Package tree already displayed
```

Two facts from this tree shape the rest of the track. `langchain` 1.x depends on `langgraph`: the agents of the current release are LangGraph graphs underneath, which the overview page also states (it says the agents are built on LangGraph). And `langchain-core` depends on `langsmith`, the client of the hosted tracing product. Tracing is switched on by environment variables, which lesson 17 explains from the documentation and which no run in this track sets. With the model integration, the OpenAI SDK and a SQLite checkpointer added, this environment holds 50 packages (`uv pip freeze | wc -l`).

**Which release is it? Which Python does it need?**

```bash
python -c "from importlib.metadata import version; [print(p, version(p)) for p in ['langchain','langchain-core','langgraph','langchain-openai','langchain-classic','openai']]"
```

```text
langchain 1.7.1
langchain-core 1.9.7
langgraph 1.3.6
langchain-openai 1.8.11
langchain-classic 1.1.0
openai 3.76.1
```

Print this at the top of every report and every bug ticket. The migration guide states that `langchain` 1.0 and `langchain-core` 1.0 require Python 3.10 or later and that the minimum rises to 3.11 in `langchain` 1.5 and `langchain-core` 1.8, so a lock file with an older Python fails to resolve for the current release.

**What happened to the old classes?** Try to import the names the old tutorials use.

```bash
python -c "import langchain.chains"
```

```text
ModuleNotFoundError: No module named 'langchain.chains'
```

The classes did not vanish. The v1 migration guide says that legacy chains such as `LLMChain`, retrievers, the indexing API and the hub moved to a separate package, `langchain-classic`, which you install and import from explicitly. Importing from there works, and warns:

```bash
python -W error -c "from langchain_classic.chains import LLMChain; from langchain_core.prompts import PromptTemplate; from langchain_core.language_models.fake_chat_models import FakeListChatModel; LLMChain(llm=FakeListChatModel(responses=['x']), prompt=PromptTemplate.from_template('q {a}'))"
```

```text
<string>:5: LangChainDeprecationWarning: The class `LLMChain` was deprecated in LangChain 0.1.17 and will be removed in 2.0.0. Use `RunnableSequence, e.g., `prompt | llm`` instead.
```

The message is the framework telling you what to use instead: the pipe composition of the next lessons. Running the tests with `-W error` (as the command above does) turns the warning into a failure at the moment a deprecated class is first used, which is cheaper than finding it during an upgrade.

**What does the top-level package contain now?**

```bash
ls <your venv>/Lib/site-packages/langchain/
```

```text
__init__.py  __pycache__  agents  chat_models  embeddings  mcp  messages  py.typed  rate_limiters  tools
```

That is the whole namespace: agents, chat models, embeddings, messages, tools, rate limiters and an MCP adapter. The overview page describes `create_agent` as "a minimal, highly configurable harness" and describes an agent as "Model + Harness". This matches the track's order: the building blocks first (lessons 01 to 09), `create_agent` and LangGraph after (lessons 10 to 16).

---

## 6. Going Deeper: The Four Costs, Read Carefully

**Stack depth.** A failure inside `prompt | model | parser` surfaces from inside the framework's dispatch code, so a traceback is longer than one from a direct SDK call. Programs 1 and 3 show the two sides: the exception type that arrived (`OpenAIRateLimitError`) is a `langchain-openai` wrapper, and the run tree of Program 3 is the tool you use to find which step failed. The practical rule is to read the *last* frame (the actual error) first, and to attach a callback handler that logs the run tree when a step fails (lesson 17).

**Retry ownership.** The measured result is that retries multiply across layers, and that `with_retry` has its own backoff that ignores the server's retry hint. A rule that follows from the numbers: choose one layer, set the others to zero, and write down which. The SDK is a good owner when the only failures are transient provider errors, because it honours `retry-after`. A framework wrapper is a better owner when the thing to retry is a *step* (a model call plus a parser that sometimes fails on malformed output), because the SDK cannot see the parser. A queue is the right owner when a failure should survive a process restart.

**Prompts and defaults in somebody else's code.** The old `RetrievalQA` chain prepends the sentence printed by Program 4. The current guidance in the migration guide is that such chains live in `langchain-classic` and that you build the same behaviour from `prompt | model | parser` and a retriever (lessons 06 and 09), where every sentence of the prompt is in your file. The golden hash test is the check that keeps it that way.

**Dependencies.** The tree in section 5 is the install, and `import langchain_openai` plus a first Runnable cost close to two seconds of start-up on this laptop. Pin the versions in a lock file, since the same classes are moving between packages every few months; the 1.x line of `langchain` has already raised its minimum Python version once per the migration guide, which is a normal event in a young framework and a reason to read release notes before bumping.

**What LangGraph adds, and what it declines to do.** The overview describes LangGraph as "a low-level orchestration framework and runtime for long-running, stateful agents" and says it "does not abstract prompts or force a fixed agent architecture". The benefits it lists are durable execution, persistence, human-in-the-loop, memory and streaming. Everything on that list is a property of the *runtime around* your steps (what is saved, when it can stop, how it resumes), not a property of the prompts inside them. That is why a LangGraph workload can still contain a hand-written model call: the framework owns the loop and the state, and you own the content.

**When the hand-built version wins.** Track 10 built the agent loop in a hundred lines you can read from top to bottom. A hand-built loop wins when the team must audit every line (a safety review, a regulated environment), when the loop is simple enough that the framework's features would go unused, or when the cost of a second dependency (its security updates, its renames) is higher than the cost of the hundred lines. Frameworks win when the list of things to build includes streaming merges, provider adapters, trace propagation and a checkpoint store, because the hundred lines have by then grown into a framework of your own.

---

## 7. Hands-On Lab: Measure Your Own Decision

**Goal.** By the end you will have counted retries on your machine, changed the owner of the retry, measured an import, and written a golden test for a prompt.

**Setup.** `uv venv`, then `uv pip install langchain langchain-core langgraph langchain-openai langchain-classic`. No key is needed: Program 1 sets a placeholder and talks only to `127.0.0.1`.

### Step 1: reproduce the counts

Save Program 1 as `retries.py` and run it with `python -W ignore retries.py`. Confirm that the counts are `3, 1, 3, 1, 9, 3, 27, 3` in order. If you get a different SDK default, read the version of `openai` you installed: the count comes from `max_retries`, and a changed default would show first as a different number in row 1.

### Step 2: change the owner

Add a row that puts the retry in the one place where it can see a parser: wrap the model and a `StrOutputParser` into one chain with `chain.with_retry(stop_after_attempt=2)` over a model with `max_retries=0`. Predict the number of requests before you run it, then run it. (The stand-in fails every call, so the parser never gets to run, and the run on this machine printed `requests= 2`; lesson 04 puts a parser that fails into the retry.)

### Step 3: measure the import you actually use

Take the snippet that matches your service (`import openai`, or `from langchain_openai import ChatOpenAI`, or `from langgraph.graph import StateGraph`) and time it with the loop of `weight.py`. Write the number next to the one in this lesson and say which is larger and by how much.

### Step 4: lock a prompt

Take one real prompt from your own project, render it with sample values the way `digest` does, record the hash as `GOLDEN`, and put the check in a test. Change one character and watch it fail.

### Change one thing and predict

In Program 1 add this row: `attempts("max_retries=1 + .with_retry(stop_after_attempt=2)", lambda: ChatOpenAI(model="m", base_url=BASE, max_retries=1).with_retry(stop_after_attempt=2).invoke("hi"))`. **Predict** the number of requests.

<details>
<summary>Answer</summary>

The framework retry makes 2 attempts, and each attempt is a call to the model that makes up to `1 + max_retries = 2` requests. Layers multiply, so `2 x 2 = 4` requests. The run on this machine printed `requests= 4`, taking 1.64 seconds (the framework's own backoff slept once between its two attempts).
</details>

### Stretch

Write a 25-line `call_with_budget(fn, retries, deadline_s)` for the provider SDK that retries only on 429 and 5xx, honours `retry-after`, and refuses to start a new attempt after a deadline. Compare it with `max_retries` and `with_retry` on the stand-in. No solution is given.

### What you should have noticed

The framework did not hide the SDK: its retries were still there, and they stacked. The benefits (a result type, a merged stream, a run tree) came from the first three rows of the capability table, and the costs from the measurable ones: about a second of import, about a tenth of a millisecond per hop, a second retry layer and a prompt you did not write. None of them is a reason on its own to adopt or to reject. The reason comes from the workload.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None of them is an incident report.

<details>
<summary><b>Checkpoint 1: A rate-limit spike and a worker that stays busy for minutes.</b></summary>

**Situation.** A background worker calls a model through `ChatOpenAI`, the code has `.with_retry(stop_after_attempt=4)` and the queue redelivers failed jobs up to twice. During a short rate-limit period, jobs hold workers for much longer than the provider's timeout.

**Question.** How many requests can one job send, and what do you change?

**Answer.** Count the layers: the SDK default gives 3 attempts per model call, `with_retry(stop_after_attempt=4)` gives 4 calls, and two redeliveries give 3 deliveries, so `3 x 4 x 3 = 36` requests in the worst case. Verify on a stand-in with the counting server of Program 1 instead of trusting the arithmetic. The fix is one owner: `ChatOpenAI(max_retries=0)`, drop the `with_retry` or keep it and drop the queue's redelivery, and give the whole job a deadline. A pass is a counting-server test that shows the number of requests equals the owner's attempt limit.
</details>

<details>
<summary><b>Checkpoint 2: A review asks whether a service needs LangGraph.</b></summary>

**Situation.** Two design notes are in front of you. One is a service that classifies a ticket with one prompt. The other has a draft step, a check step that can send the draft back, and an approval that may arrive the next day.

**Question.** Which questions do you ask, and what is the answer for each?

**Answer.** Ask three questions of each design: does it loop, does it need to survive a restart or a pause, does it use more than one step or one provider. The first service answers no to all three except possibly the provider, so the SDK called directly (or `langchain-core` for the message type) is enough. The second answers yes to loops and to a pause, which are exactly what LangGraph's state, checkpoints and interrupts exist for. A pass is a design note that names the reason in terms of the workload, and a fail is one that names a technology preference.
</details>

<details>
<summary><b>Checkpoint 3: An upgrade changes behaviour and the tests are green.</b></summary>

**Situation.** After a dependency bump, an old chain class still works but answers differently, and no test failed.

**Question.** What checks would have caught it, and how do you prevent a repeat?

**Answer.** Three checks. A warnings filter (`-W error`) fails the test run when a deprecated class is used, as in section 5. A golden hash of every prompt you own fails when its text changes. And a lock file pins the exact versions so that a bump is a reviewed change with a diff of `langchain-classic`'s prompts instead of a side effect. If the text that changed lives inside a library chain, the fix is to move the prompt into your own `ChatPromptTemplate`, which is the migration the framework itself recommends.
</details>

---

## Key takeaways

- **What does a framework add to a call to a model?** One call protocol (`invoke`, `stream`, `batch`), one message and result type with `usage_metadata`, a stream that merges with `+`, and callbacks that build a run tree across nested steps; LangGraph adds saved state, pauses and loops.
- **Do retry layers add or multiply?** They multiply: SDK default 3 attempts, times `with_retry` with 3, times 3 deliveries gave 27 requests in the measured run, and one owner gave 3.
- **What is the retry default of `ChatOpenAI`?** `max_retries` is `None`, which uses the SDK's default of 2 retries (3 attempts), so the framework wrapper is not a retry-free layer unless you set 0.
- **Does `with_retry` honour the server's retry hint?** No: it has its own exponential backoff with jitter (about 4 seconds across two gaps in the run), so a server header only helps the SDK layer.
- **What does a hop cost?** About 0.1 to 0.15 ms per `RunnableLambda` step on this machine, negligible next to a model call and not negligible in a tight inner loop.
- **Where did `LLMChain` and `RetrievalQA` go?** To the `langchain-classic` package; `import langchain.chains` fails in `langchain` 1.7.1, and `LLMChain` warns that it is deprecated in favour of `prompt | llm`.
- **How do you guard a prompt?** Keep it in your own `ChatPromptTemplate`, hash the rendered messages and compare to a hash recorded at review, as in Program 4.
- **How do you decide?** Ask whether the workload loops, saves state or pauses, then whether it has several steps, providers or needs tracing; the answers choose LangGraph, `langchain-core` or the SDK.

## Glossary: terms in one line

- **framework**: a library that owns the shape of your program (the call protocol, the loop, the state), not only a set of helpers.
- **Runnable**: LangChain's unit of composition, with `invoke`, `stream`, `batch` and async versions.
- **`langchain-core`**: the package of base abstractions: messages, prompts, parsers, Runnables, callbacks.
- **`langchain-classic`**: the package that holds the legacy chains, retrievers and indexing API moved out of `langchain` in v1.
- **LangGraph**: a low-level runtime for stateful, long-running graphs with persistence, interrupts and streaming.
- **retry owner**: the one layer allowed to retry; every other layer is set to zero retries.
- **retry amplification**: the multiplication of attempts when several layers retry; `(1 + R1)(1 + R2)(1 + R3)`.
- **stand-in server**: a local program that returns a documented response shape so that client code can run without a provider.
- **golden hash**: a hash of a rendered prompt recorded at review time and checked in a test.
- **run tree**: the nested record of steps that callbacks collect for one call.

---

## Further Reading & Sources

All pages were opened for this lesson on 2026-12-28.

- [LangChain overview (docs.langchain.com)](https://docs.langchain.com/oss/python/langchain/overview) - `create_agent`, "Agent = Model + Harness", agents "built on LangGraph".
- [LangChain philosophy](https://docs.langchain.com/oss/python/langchain/philosophy) - "Standardizing these model inputs and outputs is a core focus" and the standard message content format of v1.
- [LangChain v1 migration guide](https://docs.langchain.com/oss/python/migrate/langchain-v1) - what stayed in `langchain`, what moved to `langchain-classic`, `create_react_agent` to `create_agent`, the Python 3.10 and 3.11 minimums.
- [LangGraph overview](https://docs.langchain.com/oss/python/langgraph/overview) - "a low-level orchestration framework and runtime for long-running, stateful agents", the list of benefits, and what it does not abstract.
- [`Runnable.with_retry` reference](https://reference.langchain.com/python/langchain-core/runnables/base/Runnable/with_retry) - the defaults used in Program 1 (`retry_if_exception_type=(Exception,)`, `wait_exponential_jitter=True`, `stop_after_attempt=3`).
- [openai-python README, Retries section](https://github.com/openai/openai-python) - which responses are retried and the default of 2.
- Related lessons: [Building a ReAct Agent From Scratch](../../10-ai-agents/03-building-a-react-agent-from-scratch/README.md) and [The Agent Loop: Termination and Limits](../../10-ai-agents/07-the-agent-loop-termination-and-limits/README.md).

---

## Next

Continue to **[LangChain Architecture Overview](../01-langchain-architecture-overview/README.md)** to see how the packages fit together: core, the main package, partner integrations, LangGraph and LangSmith, and which one each import in your code belongs to.
