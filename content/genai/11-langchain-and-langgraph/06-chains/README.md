# Chains

> **Prerequisites:** [Output Parsers](../04-output-parsers/README.md), [LCEL: The LangChain Expression Language](../05-lcel-the-langchain-expression-language/README.md), and [Prompt Chaining](../../07-prompt-engineering/10-prompt-chaining/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Chains:**
> **A chain is a fixed pipeline whose shape you can read before it runs, so spend your effort on the numbers it will produce: how many model calls, how many tokens in the largest prompt, how many calls must wait for the one before.** Compose chains from the small pieces that exist today (`prompt | model | parser`, `RunnableParallel`, `RunnableBranch`, `.batch`, `.with_retry`, `.with_fallbacks`) and stop using the old chain classes, which now live in a separate legacy package. The moment the workflow needs to loop back, remember a decision or wait for a person, it is no longer a chain: use LangGraph (lessons 11 to 16).

---

After this lesson you can say which of LangChain's old chain classes still exist and where they live in the current release, replace each with a few lines of composable code, choose between the four ways of combining many documents (stuff, map-reduce, refine, map-rerank) by counting calls and tokens, bound the cost and failure of a chain with concurrency limits, retries and fallbacks, and tell when a pipeline has outgrown the word "chain". Everything is run on the installed versions, printed in the first output: **langchain 1.7.1, langchain-core 1.9.7, langchain-classic 1.1.0, langgraph 1.3.6, Python 3.12.14, on 2026-12-28**. There is no key and no network call to a model. The framework objects are real; the models are either a scripted stand-in (said each time) or a small local model (Qwen2.5 Instruct, said each time).

## 1. The question this lesson answers

Earlier lessons built the pieces: a model that takes messages, a prompt template, an output parser, and the `|` operator that joins them. A chain is what you get when you join those pieces into a fixed pipeline, and the question is: **what should you build a multi-step LLM pipeline out of today, what does it cost in calls and tokens, and where does it stop being the right tool?**

Two things make the question harder than it was when most tutorials were written. The first is that LangChain changed under the tutorials. In the 1.x release the `langchain` package no longer contains `langchain.chains` at all: the classes `LLMChain`, `SequentialChain`, `RetrievalQA`, `MapReduceDocumentsChain` and their relatives moved to a package called `langchain-classic`, where they still run and print a deprecation warning. A lesson, a blog post or a model's memory that says `from langchain.chains import LLMChain` fails on a fresh install with `ModuleNotFoundError`, and you will see this lesson run exactly that. The second is that a chain looks harmless on the page. A four-step chain is four lines, but each step is a model call with its own latency, its own failure rate and its own prompt size, and the lines do not show how these combine. The lesson counts them.

The plan: Section 2 draws the chain shapes, Section 3 works one document-combination problem by hand, Section 4 runs three programs on the real framework with a scripted model and one program with a real local model, Section 5 shows what a practitioner types to inspect a chain, and Sections 6 to 8 go deeper, practise and test your judgement.

---

## 2. Visual Mental Models

### A chain is a straight line of Runnables

```mermaid
flowchart TD
    A["Input dict: topic"] --> B["ChatPromptTemplate: dict to messages"]
    B --> C["Chat model: messages to one AIMessage"]
    C --> D["StrOutputParser: AIMessage to str"]
    D --> E["Output: str"]
```

Each box is a `Runnable`: an object with `invoke`, `batch` and `stream`. The `|` operator builds a `RunnableSequence` that feeds the output of one box to the next. Because every box has the same three methods, a sequence has them too, and so does a sequence of sequences. That is the whole trick, and Program 1 prints the real step list to prove it. A chain has no memory of its own, no loop and no branch you cannot see: its shape is fixed by the code that wrote it.

### The four shapes you will actually build

```mermaid
flowchart TD
    S["Sequence: A then B then C"] --> P["Parallel: A and B at once, merge into a dict"]
    P --> R["Branch: test the input, run one of several paths"]
    R --> M["Map: the same chain over a list with batch"]
```

A **sequence** is the default. A **parallel** step (`RunnableParallel`, or a plain dict inside a chain) runs several runnables on the same input and returns a dict of their results. A **branch** (`RunnableBranch`, or a Python function that returns a runnable) picks one path by testing the input. A **map** is `.batch` over a list of inputs, with a concurrency limit. The four combine: the document strategies of the next picture are all built from them.

### Four ways to combine N documents

```mermaid
flowchart TD
    D["12 document chunks"] --> ST["Stuff: one call, all chunks in one prompt"]
    D --> MR["Map-reduce: one call per chunk in parallel, then one call to merge"]
    D --> RF["Refine: one call per chunk in order, carrying a running summary"]
    D --> RK["Map-rerank: one scoring call per chunk, answer from the best"]
```

The four differ in three numbers: the size of the largest prompt (stuff has one huge prompt, the others many small ones), the number of calls (1, N+1, N and N), and the **critical path**, the number of calls that must wait for the one before (1, about N divided by the concurrency plus 1, N, and about N divided by the concurrency). Section 4 measures all three.

### Payload between stages

```mermaid
flowchart TD
    I["Stage 1 returns dict with raw text"] --> J["Stage 2 adds clean text, keeps raw"]
    J --> K["Stage 3 adds summary, keeps both"]
    K --> L["Project: return only the summary"]
```

`RunnablePassthrough.assign` keeps every key it received and adds one. That is convenient and also how a payload grows: by stage 3 the dict carries the raw text twice over. The last box is the fix, and Program 3 shows the sizes.

---

## 3. Worked Example: Twelve Sections and a Window That Is Too Small

> [!NOTE]
> **A constructed problem, not a real incident.** The service, its twelve sections and the 1,500-token window are made up for the exercise. The token counts are real: they are measured with the `cl100k_base` encoding of the `tiktoken` library, used only as a ruler (the model in Program 2 is a stand-in and has no tokenizer of its own).

**The task.** A made-up service called Orion has a manual of twelve sections (login, billing, search, uploads, exports, alerts, backups, quotas, webhooks, audit, sharing, mobile). Each section is a chunk of 139 or 146 tokens, 1,675 tokens in all. You want one summary of the manual. The model you may call has a window of 1,500 tokens, a number chosen for the exercise.

**Stuff.** Put all twelve chunks in one prompt. With the instruction and the separators the prompt comes to **1,682 tokens**, which is over the window by 182 tokens. One call, the best possible latency, and it cannot run. With six chunks it is 843 tokens and runs. The lesson is not "stuff is bad": stuff is the simplest and cheapest pattern when the documents fit, and the first thing to check is whether they do. Real windows are larger than this made-up one, and the question to ask of a larger window is the one from the paper in the sources: a long window does not mean the model uses every part of it equally well. Liu et al. (2023) found that models do best when the relevant information is at the start or end of a long input and noticeably worse when it is in the middle, so a prompt that fits can still be the wrong prompt.

**Map-reduce.** Summarise each chunk on its own (twelve small prompts, none needing more than about 150 tokens of text), then summarise the twelve summaries in one more call. Thirteen calls. The largest prompt is **201 tokens** instead of 1,682: a factor of 8.4 smaller. The twelve map calls do not depend on each other, so with four allowed at once they take three waves, and the whole run has a critical path of 3 + 1 = 4 calls. The cost is that every chunk is summarised without seeing the others, so a fact that spans two chunks can be lost, and the merge call sees only summaries.

**Refine.** Start with an empty summary, and for each chunk ask the model to improve the running summary using the new chunk. Twelve calls in a strict order: the critical path is 12. Each call sees the previous summary and one chunk, so it can connect facts across chunks, and the order of the chunks changes the result. The total tokens sent are higher than map-reduce because the running summary is re-sent at every step.

**Map-rerank.** For a question rather than a summary: score each chunk by how well it answers, then answer from the best one. Twelve scoring calls in parallel, and the answer comes from one chunk, which is right when the answer lives in one place and wrong when it needs two.

**Where it goes wrong, and the fix.** The common mistake is to pick the pattern by its name and not by its numbers. "Map-reduce scales" is true for the largest prompt and false for the total: it sent 1,984 tokens against stuff's 1,682 (the 1,675 tokens of text plus the twelve extra instructions and the merge call), about 18 percent more, to buy a smaller maximum prompt and a shorter critical path. The fix is a table of calls, total tokens, largest prompt and critical path for your own N, which Program 2 prints. Reliability is the second number: if each model call is correct with probability p, a chain of n dependent calls is correct with probability about p to the power n (the failures are not independent in real systems, so treat this as a rough guide). For p = 0.95: 0.90 after 2 calls, 0.81 after 4, 0.66 after 8. Refine's 12 dependent calls are worse than map-reduce's 4 on this arithmetic, which is one more reason the shape matters.

---

## 4. Runnable Python Example: The Chains Section, Run on the Real Packages

All four programs below were run on the versions printed by Program 1. The programs of 1 to 3 and 5 use a **scripted stand-in for the model**: a small `BaseChatModel` subclass whose reply is a plain Python function of the prompt text. The framework around it (prompts, `|`, parsers, `RunnableBranch`, `.batch`, `.with_retry`, `.with_fallbacks`, `create_stuff_documents_chain`, `create_retrieval_chain`) is the real code. What these programs measure is the chain, not any model's judgement. Program 4 uses a real small model and says so.

### Program 1: versions, the legacy class and its replacement, and the four building blocks

```python
# Program 1: versions, the legacy LLMChain next to its LCEL replacement, and the four building blocks of a chain.
# The model is a scripted stand-in (a BaseChatModel subclass that calls a plain Python function); the framework around it is real.
import sys, platform, warnings, importlib.metadata as md
from typing import Any
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.runnables import RunnableLambda, RunnableParallel, RunnableBranch, RunnablePassthrough

for p in ["langchain", "langchain-core", "langchain-classic", "langgraph"]: print(f"{p:<18}{md.version(p)}")
print("python", platform.python_version())

class Scripted(BaseChatModel):
    """A chat model whose answer is fn(prompt text). Counts its calls."""
    fn: Any
    calls: list = []
    @property
    def _llm_type(self): return "scripted"
    def _generate(self, messages: list[BaseMessage], stop=None, run_manager=None, **kw):
        text = messages[-1].content
        self.calls.append(text)
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=self.fn(text)))])

def shout(text): return text.split("TEXT:")[-1].strip().upper()
model = Scripted(fn=shout)

# 1. the deprecated class and what replaces it
from langchain_classic.chains import LLMChain
prompt = ChatPromptTemplate.from_template("TEXT: {topic} is useful")
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    legacy = LLMChain(llm=model, prompt=prompt)
    print("warning:", str(w[0].message)[:110])
print("legacy  :", legacy.invoke({"topic": "caching"}))
lcel = prompt | model | StrOutputParser()
print("lcel    :", repr(lcel.invoke({"topic": "caching"})))
print("type    :", type(lcel).__name__, "| steps:", [type(s).__name__ for s in lcel.steps])

# 2. the four building blocks
parallel = RunnableParallel(upper=lcel, length=RunnableLambda(lambda d: len(d["topic"])))
print("parallel:", parallel.invoke({"topic": "caching"}))
assign = RunnablePassthrough.assign(answer=lcel)
print("assign  :", assign.invoke({"topic": "caching"}))
branch = RunnableBranch((lambda d: len(d["topic"]) > 6, lcel.with_config(run_name="long_path")), RunnableLambda(lambda d: "short topic: skipped"))
print("branch  :", branch.invoke({"topic": "caching"}), "|", branch.invoke({"topic": "tcp"}))
print("model calls so far:", len(model.calls))
print(lcel.batch([{"topic": t} for t in ["a", "b", "c"]]))
print("graph nodes:", [n.name for n in lcel.get_graph().nodes.values()])
```

**Output (a scripted stand-in for the model; the framework is real):**

```text
langchain         1.7.1
langchain-core    1.9.7
langchain-classic 1.1.0
langgraph         1.3.6
python 3.12.14
warning: The class `LLMChain` was deprecated in LangChain 0.1.17 and will be removed in 2.0.0. Use `RunnableSequence, e
legacy  : {'topic': 'caching', 'text': 'CACHING IS USEFUL'}
lcel    : 'CACHING IS USEFUL'
type    : RunnableSequence | steps: ['ChatPromptTemplate', 'Scripted', 'StrOutputParser']
parallel: {'upper': 'CACHING IS USEFUL', 'length': 7}
assign  : {'topic': 'caching', 'answer': 'CACHING IS USEFUL'}
branch  : CACHING IS USEFUL | short topic: skipped
model calls so far: 5
['A IS USEFUL', 'B IS USEFUL', 'C IS USEFUL']
graph nodes: ['PromptInput', 'ChatPromptTemplate', 'Scripted', 'StrOutputParser', 'StrOutputParserOutput']
```

Read it from the top. The first five lines are the versions this lesson was run on. The `Scripted` class is the whole of what a framework needs from a model: a `_llm_type` name and a `_generate` method from messages to a `ChatResult`. Everything else in LangChain (`invoke`, `batch`, `stream`, retries, callbacks) comes from the base class, which is why a twelve-line class can stand in for a model in tests. The deprecation warning is the framework's own text: `LLMChain` has been deprecated "in LangChain 0.1.17" and will be removed in 2.0.0, and the suggested replacement is `RunnableSequence`, that is `prompt | llm`. The old class still works in `langchain-classic` and returns a **dict** (`{'topic': 'caching', 'text': ...}`: the input echoed back plus the answer under the key `text`), where the LCEL chain returns the **string**. That one difference is where most migrations break: code that read `result["text"]` must change, and code that fed the dict onward must now pass the string or build a dict on purpose.

The second half runs the four blocks. `RunnableParallel` returned a dict with one key per branch. `RunnablePassthrough.assign` returned the input dict **plus** a new key, which is the idiom for keeping earlier values alive through a pipeline. `RunnableBranch` took the first condition that was true (`"caching"` has more than 6 characters, `"tcp"` does not) and fell through to the default otherwise. The counter says the model was called **5 times** in total: once by the legacy chain, once by `lcel`, once inside `parallel`, once inside `assign`, once by the long branch, and zero times by the short one, which never reached the model. `batch` returned one answer per input in the input order. The graph printout names five nodes: the chain's input and output schemas wrap the three real steps, which is the structure that tracing tools show you.

### Program 2: four ways to combine twelve chunks, with the counts

```python
# Program 2: four ways to combine N chunks, built from real LCEL pieces, with a scripted model that records every prompt it receives.
# The "model" is a stand-in: it keeps the first words of what it is shown (so the numbers below measure the CHAIN, not any model).
import time, tiktoken
from functools import reduce
from typing import Any
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.documents import Document
from langchain_classic.chains.combine_documents import create_stuff_documents_chain

enc = tiktoken.get_encoding("cl100k_base")                       # a measuring stick, not the tokenizer of any model used here
ntok = lambda s: len(enc.encode(s))
CONTEXT = 1500                                                    # a constructed context window for the stand-in, in tokens

class Scripted(BaseChatModel):
    fn: Any
    log: list = []
    @property
    def _llm_type(self): return "scripted"
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        text = "\n".join(m.content for m in messages)
        n = ntok(text)
        if n > CONTEXT: raise ValueError(f"prompt of {n} tokens exceeds the {CONTEXT}-token window")
        time.sleep(0.02 + 0.0002 * n)                             # constructed latency: 20 ms + 0.2 ms per prompt token
        self.log.append(n)
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=self.fn(text)))])

def words(s, k): return " ".join(s.split()[:k])
def summarise(text):                                              # first 12 words of each document found after the marker
    body = text.split("DOCS:")[-1]
    return " | ".join(words(p, 12) for p in body.strip().split("\n\n") if p.strip())[:600]
topics = ["login", "billing", "search", "uploads", "exports", "alerts", "backups", "quotas", "webhooks", "audit", "sharing", "mobile"]
docs = [Document(page_content=f"Section {i+1}: {t}. " + f"The {t} feature of the constructed Orion service handles request number {i*7+3} and keeps its records for {30+i} days. " * 6, metadata={"id": i+1}) for i, t in enumerate(topics)]
print("chunks:", len(docs), "| tokens per chunk:", sorted({ntok(d.page_content) for d in docs}), "| total:", sum(ntok(d.page_content) for d in docs))

def fresh(): m = Scripted(fn=summarise); m.log = []; return m
def report(name, m, t0, out, depth):
    print(f"{name:<11} calls={len(m.log):<3} prompt_tokens={sum(m.log):<5} largest_prompt={max(m.log):<5} critical_path={depth:<3} wall={time.time()-t0:5.2f}s  out={len(out)} chars")

# 1. stuff: the library helper (langchain-classic) and the same thing written with LCEL
m = fresh(); t0 = time.time()
out = create_stuff_documents_chain(m, ChatPromptTemplate.from_messages([("system", "Summarise the documents.\nDOCS:\n{context}")])).invoke({"context": docs[:6]})
report("stuff x6", m, t0, out, 1)
m = fresh()
try: create_stuff_documents_chain(m, ChatPromptTemplate.from_messages([("system", "Summarise.\nDOCS:\n{context}")])).invoke({"context": docs})
except ValueError as e: print("stuff x12  ->", e)

# 2. map-reduce: map in parallel (4 at a time), then reduce the partial summaries in one call
def step(system, fields): return ChatPromptTemplate.from_messages([("system", system + " DOCS:"), ("human", fields)])
m = fresh(); t0 = time.time()
mapped = (step("Summarise one section.", "{c}") | m | StrOutputParser()).batch([{"c": d.page_content} for d in docs], config={"max_concurrency": 4})
out = (step("Combine the partial summaries.", "{c}") | m | StrOutputParser()).invoke({"c": "\n\n".join(mapped)})
report("map-reduce", m, t0, out, 12 // 4 + 1)              # three waves of four, then one reduce call

# 3. refine: carry one running summary through the chunks, one call at a time
m = fresh(); ref = step("Refine the running summary with the new section.", "{running}\n\n{new}") | m | StrOutputParser()
t0 = time.time()
out = reduce(lambda acc, d: ref.invoke({"running": acc, "new": d.page_content}), docs, "")
report("refine", m, t0, out, 12)

# 4. map-rerank: score every chunk against the question, answer from the best one
q = "how long are billing records kept"
score = lambda text: str(len(set(q.split()) & set(text.lower().replace(".", "").split())))
m = Scripted(fn=lambda t: score(t.split("DOCS:")[-1])); m.log = []
sc = step("Score 0-9 how well the section answers the question.", "{c}") | m | StrOutputParser()
t0 = time.time()
scores = sc.batch([{"c": d.page_content} for d in docs], config={"max_concurrency": 4})
best = max(range(12), key=lambda i: int(scores[i]))
report("map-rerank", m, t0, docs[best].page_content, 12 // 4)
print("scores:", scores, "-> best chunk:", docs[best].metadata["id"], docs[best].page_content.split(".")[1].strip())
```

**Output (a scripted stand-in for the model; the token counts use tiktoken cl100k_base as a ruler; the latency is constructed):**

```text
chunks: 12 | tokens per chunk: [139, 146] | total: 1675
stuff x6    calls=1   prompt_tokens=843   largest_prompt=843   critical_path=1   wall= 0.21s  out=487 chars
stuff x12  -> prompt of 1682 tokens exceeds the 1500-token window
map-reduce  calls=13  prompt_tokens=1984  largest_prompt=201   critical_path=4   wall= 0.22s  out=600 chars
refine      calls=12  prompt_tokens=2169  largest_prompt=191   critical_path=12  wall= 0.69s  out=158 chars
map-rerank  calls=12  prompt_tokens=1867  largest_prompt=162   critical_path=3   wall= 0.16s  out=704 chars
scores: ['1', '2', '1', '1', '1', '1', '1', '1', '1', '1', '1', '1'] -> best chunk: 2 The billing feature of the constructed Orion service handles request number 10 and keeps its records for 31 days
```

This table is the section's evidence. **Stuff** with six chunks made one call of 843 tokens. With twelve, the stand-in refused the 1,682-token prompt with an error: what a real provider does with an over-long prompt is in its own documentation, and an error you hear about is better than a silent cut. `create_stuff_documents_chain` is a real function from `langchain-classic`: it takes a model and a prompt with a `{context}` variable and returns a runnable that joins the documents into that variable. **Map-reduce** made 13 calls, its largest prompt was 201 tokens, and the total of 1,984 prompt tokens is 18 percent above the 1,675 tokens of text because every call repeats its instruction and the final call re-reads the summaries. `.batch(..., config={"max_concurrency": 4})` is the knob that sets how many of the twelve run at once. **Refine** made 12 calls with the longest critical path and the highest total, 2,169 tokens (29 percent above the text), because the running summary travels with every step; its wall time (0.69 s against 0.22 s) is what the critical path costs, since the stand-in's constructed latency is the same for every call. **Map-rerank** made 12 scoring calls and the scores list shows the point of the pattern and its weakness: only chunk 2 (billing) scored above 1, the question's words "how", "long" and "are" matched everywhere with a score of 1, and the answer was taken from a single chunk. The `critical_path` column is typed from the formulas in the comments, not measured, so read it as the design, and read the `wall` column as the measurement.

The helper `fresh()` builds a new stand-in with an empty `log` for each strategy, so each strategy's counts start at zero. Count the calls of your own chains the same way: a counter inside the model, not a guess from the code.

### Program 3: the retrieval-chain helper, payload growth, retry and fallback

```python
# Program 3: the retrieval chain helper, payload growth between stages, and retry / fallback. Scripted stand-in model, real LCEL.
import json
from operator import itemgetter
from typing import Any
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.documents import Document
from langchain_core.retrievers import BaseRetriever
from langchain_core.runnables import RunnablePassthrough, RunnableLambda
from langchain_classic.chains.combine_documents import create_stuff_documents_chain
from langchain_classic.chains.retrieval import create_retrieval_chain

class Scripted(BaseChatModel):
    fn: Any
    @property
    def _llm_type(self): return "scripted"
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=self.fn("\n".join(m.content for m in messages))))])

CORPUS = [Document(page_content=t, metadata={"id": i}) for i, t in enumerate([
    "Billing records are kept for 31 days after the invoice is paid.",
    "Uploads larger than 50 MB are split into 8 MB parts.",
    "Search results are cached for 5 minutes per user.",
    "Backups run nightly and are kept for 14 days."])]
class WordOverlap(BaseRetriever):
    k: int = 2
    def _get_relevant_documents(self, query, *, run_manager=None):
        q = set(query.lower().split())
        return sorted(CORPUS, key=lambda d: -len(q & set(d.page_content.lower().rstrip('.').split())))[: self.k]

# a stand-in that quotes the first retrieved line, so we can see which documents reached the prompt
model = Scripted(fn=lambda t: "According to the context: " + t.split("CONTEXT:\n")[-1].split("\n")[0])
qa = ChatPromptTemplate.from_messages([("system", "Answer from the context only.\nCONTEXT:\n{context}"), ("human", "{input}")])
rag = create_retrieval_chain(WordOverlap(), create_stuff_documents_chain(model, qa))
out = rag.invoke({"input": "how long are billing records kept"})
print("keys   :", list(out))
print("answer :", out["answer"])
print("context:", [d.metadata["id"] for d in out["context"]])

# payload growth: every assign() keeps everything that came before
def size(x): return len(json.dumps(x, default=lambda o: o.page_content))
docs_text = "\n".join(d.page_content for d in CORPUS) * 20
sizes = []
spy = lambda tag: RunnableLambda(lambda d: (sizes.append((tag, size(d))), d)[1])
chain = RunnablePassthrough.assign(raw=lambda d: docs_text) | spy("after raw") | RunnablePassthrough.assign(clean=lambda d: d["raw"].lower()) | spy("after clean") | RunnablePassthrough.assign(summary=lambda d: d["clean"][:80]) | spy("after summary")
res = chain.invoke({"q": "x"}); print("grow   :", sizes)
slim = chain | itemgetter("summary")
print("slim   :", size(slim.invoke({"q": "x"})), "characters leave the chain")

# retry and fallback on a model that fails twice and then works
class Flaky(BaseChatModel):
    fails: int
    seen: list = []
    @property
    def _llm_type(self): return "flaky"
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        self.seen.append(1)
        if len(self.seen) <= self.fails: raise TimeoutError(f"upstream timeout (attempt {len(self.seen)})")
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content="ok after %d attempts" % len(self.seen)))])
p = ChatPromptTemplate.from_template("{x}")
f = Flaky(fails=2); c = p | f.with_retry(stop_after_attempt=3, wait_exponential_jitter=False, retry_if_exception_type=(TimeoutError,)) | StrOutputParser()
print("retry  :", c.invoke({"x": "hi"}))
f = Flaky(fails=5); c = p | f.with_retry(stop_after_attempt=3, wait_exponential_jitter=False, retry_if_exception_type=(TimeoutError,)) | StrOutputParser()
try: c.invoke({"x": "hi"})
except TimeoutError as e: print("giveup :", e, "| attempts:", len(f.seen))
backup = Scripted(fn=lambda t: "answer from the backup model")
c = p | Flaky(fails=9).with_fallbacks([backup]) | StrOutputParser()
print("fallbk :", c.invoke({"x": "hi"}))
```

**Output (scripted stand-ins; the retry, fallback and retrieval-chain code is the framework's):**

```text
keys   : ['input', 'context', 'answer']
answer : According to the context: Billing records are kept for 31 days after the invoice is paid.
context: [0, 3]
grow   : [('after raw', 4321), ('after clean', 8634), ('after summary', 8730)]
slim   : 83 characters leave the chain
retry  : ok after 3 attempts
giveup : upstream timeout (attempt 3) | attempts: 3
fallbk : answer from the backup model
```

`create_retrieval_chain(retriever, combine_docs_chain)` is the modern replacement for `RetrievalQA`: it returns a dict with **three keys**, `input`, `context` (the retrieved `Document` objects, so you can show sources) and `answer`. The retriever returned documents 0 and 3: document 0 is the billing sentence that shares the words "billing", "records" and "kept" with the question, and document 3 (backups) came second because it shares "kept". A keyword retriever is a crude stand-in for the embedding retriever of lesson 09, but the chain around it is the same.

The payload lines show the state-dict problem in numbers. After the first `assign` the dict is 4,321 characters (the raw text). After the second it is 8,634, because the cleaned copy sits next to the raw one. After the third it is 8,730. A chain that runs through a hundred stages carrying documents will serialise, copy and trace all of that at every hop, and a tracing system will store it. Appending `itemgetter("summary")` to the end, so that the chain returns one key, brought the result down to **83 characters**. Do this projection at the stage where the bulk stops being needed, not only at the end.

The last three lines are the framework's resilience tools. `with_retry(stop_after_attempt=3, ...)` retried a model that failed twice with `TimeoutError` and succeeded on the third attempt ("ok after 3 attempts"). Against a model that fails five times it gave up after exactly 3 attempts and re-raised the last error, so retry is a bound and not a promise. `with_fallbacks([backup])` moved to the backup model when the first one raised. Two cautions go with these lines. Retrying a call that is not idempotent can repeat a side effect, and a fallback to a different model can change the style or the quality of the answer without any error, so log which branch answered.

### Program 4: a real local model in a chain

The three programs above prove the chain machinery with a stand-in. This one puts a real model in the slot to show what the chain does with an imperfect model. It wraps Qwen2.5 Instruct from `transformers` as a LangChain chat model in about fifteen lines and builds two chains: a **router** (a classifier prompt, then a `RunnableBranch`) and a **map-reduce summary** of four paragraphs. It needs `transformers` and `torch` (a plain block, not the Run button).

```python
# Program 4: a real local model (Qwen2.5 Instruct through transformers) as a LangChain chat model, then a router chain and a map-reduce chain around it.
# usage: python p4.py MODEL DEVICE      e.g. python p4.py Qwen/Qwen2.5-0.5B-Instruct cpu
import sys, time, torch
from typing import Any
from transformers import AutoTokenizer, AutoModelForCausalLM
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.runnables import RunnableBranch, RunnableLambda

NAME, DEVICE = sys.argv[1], sys.argv[2]
tok = AutoTokenizer.from_pretrained(NAME)
lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float16 if DEVICE == "cuda" else torch.float32).to(DEVICE).eval()
ROLE = {"system": "system", "human": "user", "ai": "assistant"}
stats = {"calls": 0, "prompt_tokens": 0, "new_tokens": 0}

class Local(BaseChatModel):
    max_new: int = 60
    @property
    def _llm_type(self): return "local-qwen"
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        ids = tok.apply_chat_template([{"role": ROLE[m.type], "content": m.content} for m in messages], add_generation_prompt=True, return_tensors="pt", return_dict=True).to(DEVICE)
        with torch.no_grad(): out = lm.generate(**ids, max_new_tokens=self.max_new, do_sample=False)
        new = out[0, ids["input_ids"].shape[1]:]
        stats["calls"] += 1; stats["prompt_tokens"] += ids["input_ids"].shape[1]; stats["new_tokens"] += len(new)
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=tok.decode(new, skip_special_tokens=True).strip()))])
llm = Local()

# 1. a router: classify, then branch
classify = ChatPromptTemplate.from_messages([("system", "Classify the question as exactly one word: billing, search or other."), ("human", "{question}")]) | llm.bind() | StrOutputParser() | RunnableLambda(lambda s: s.strip().lower().strip(".")) 
answer = lambda area: ChatPromptTemplate.from_messages([("system", f"You are the {area} support desk. Answer in one short sentence."), ("human", "{question}")]) | llm | StrOutputParser()
route = {"label": classify, "question": lambda d: d["question"]} | RunnableBranch(
    (lambda d: d["label"] == "billing", answer("billing")), (lambda d: d["label"] == "search", answer("search")), answer("general"))
for q in ["Why was my card charged twice this month?", "How do I find a file by its name?", "What is the capital of France?"]:
    t0 = time.time(); lab = classify.invoke({"question": q})
    print(f"{q!r:<48} label={lab!r:<10} -> {route.invoke({'question': q})!r}  ({time.time()-t0:.1f}s)")

# 2. map-reduce over four short paragraphs
paras = ["The upload service splits files larger than 50 MB into parts of 8 MB each and uploads the parts in parallel.",
         "Search results are cached for five minutes for every user, and the cache is cleared when the index is rebuilt.",
         "Nightly backups start at 02:00, are kept for 14 days and are copied to a second region once a week.",
         "Billing records are kept for 31 days after an invoice is paid and are then moved to cold storage."]
mapc = ChatPromptTemplate.from_messages([("system", "Summarise the paragraph in at most 12 words."), ("human", "{p}")]) | llm | StrOutputParser()
redc = ChatPromptTemplate.from_messages([("system", "Combine these notes into one sentence of at most 30 words."), ("human", "{notes}")]) | llm | StrOutputParser()
stats.update(calls=0, prompt_tokens=0, new_tokens=0); t0 = time.time()
partial = mapc.batch([{"p": p} for p in paras])
for p in partial: print("  map   :", p)
print("  reduce:", redc.invoke({"notes": "\n".join(partial)}))
print(f"calls={stats['calls']} prompt_tokens={stats['prompt_tokens']} new_tokens={stats['new_tokens']} wall={time.time()-t0:.1f}s on {DEVICE}")
```

**Output 1: `Qwen/Qwen2.5-0.5B-Instruct`, float32, this machine's CPU, greedy decoding, `transformers` 5.27.1, `torch` 2.16.0, 2026-12-28:**

```text
'Why was my card charged twice this month?'      label='billing'  -> 'The charge was likely due to a duplicate account number or transaction on your credit card statement.'  (3.0s)
'How do I find a file by its name?'              label='search'   -> "To locate a specific file, use your operating system's built-in file explorer or command-line tools like `find` for Unix-like systems or `locate` for Linux and macOS."  (4.5s)
'What is the capital of France?'                 label='other'    -> 'The capital of France is Paris.'  (1.7s)
  map   : Uploads large files into parts of 8 MB, uploaded in parallel.
  map   : The search engine caches results for users for five minutes before clearing them.
  map   : Nightly backups are taken every night at 02:00, stored for 14 days, and copied weekly to another region.
  map   : Billing records are stored for 31 days, then moved to cold storage.
  reduce: Users can upload up to 8MB files in parallel, nightly backups are made every night, and billing records are stored for 31 days.
calls=5 prompt_tokens=304 new_tokens=109 wall=9.9s on cpu
```

**Output 2: the same program with `Qwen/Qwen2.5-1.5B-Instruct`, float32, CPU:**

```text
'Why was my card charged twice this month?'      label='billing'  -> "It's possible that there was a transaction error or fraud, which could have caused your card to be charged twice. Please contact your bank for further assistance."  (12.5s)
'How do I find a file by its name?'              label='search'   -> "Use your operating system's search function to locate a file by its name."  (5.5s)
'What is the capital of France?'                 label='other'    -> 'The capital of France is Paris.'  (3.3s)
  map   : Uploads large files by splitting them into smaller parts.
  map   : Google caches search results for five minutes; cleared after rebuild.
  map   : Nightly backups; 14-day retention; weekly copy to secondary region.
  map   : Billing records stored for 31 days before being archived.
  reduce: Large files are uploaded in chunks, Google caches searches for a short period, and data is backed up nightly with additional copies retained for a week. Billing records are kept for 31 days before archiving.
calls=5 prompt_tokens=281 new_tokens=98 wall=22.3s on cpu
```

**What the real models show, and what they do not.** The router worked on all three questions with both models: one-word labels `billing`, `search` and `other`, correctly spelled, so the `RunnableBranch` sent each question to the intended desk. A router like this is the part of a chain that small models do well, because the output space is three words. The answers behind the router are not reliable, and this is the lesson of the right half of the output: the 0.5B model answered a billing question by inventing a cause ("a duplicate account number") and in the search answer gave a long sentence naming `find` and `locate` although the system prompt asked for one short sentence; the 1.5B answers were shorter and more sensible but still guessed a cause (a transaction error or fraud) for a charge it knows nothing about. In the map-reduce half, failures appear in both runs that no framework feature can catch. With the 0.5B model the four map summaries kept the facts (8 MB parts, five minutes, 02:00 and 14 days, 31 days), but the **reduce step lost and distorted** them: it wrote "upload up to 8MB files" (the paragraph says files over 50 MB are split into 8 MB parts) and dropped the search cache altogether. With the 1.5B model the distortion started earlier: the map summary of the search paragraph says "Google caches search results", a word that appears nowhere in the input, and the map summaries of the upload and backup paragraphs dropped the numbers 50 MB, 8 MB and 02:00; the reduce step then carried "Google" forward, dropped the 14 days and attached "a week" to the copies. A merge call sees only the summaries, so anything a map call dropped is gone, and anything either step invents has no check against the source. Both runs were greedy, one run each, on four paragraphs. They show kinds of failure, not rates, and a larger model behaves differently.

### Program 5: the legacy summarise chains still run, with the same call counts

```python
# Program 5: the legacy map-reduce summarise chain from langchain-classic, on the same 12 chunks, to compare calls with Program 2.
import warnings
from typing import Any
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.documents import Document
from langchain_classic.chains.summarize import load_summarize_chain

class Scripted(BaseChatModel):
    log: list = []
    @property
    def _llm_type(self): return "scripted"
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        text = "\n".join(m.content for m in messages); self.log.append(len(text.split()))
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=" ".join(text.split()[-12:])))])
docs = [Document(page_content=f"Section {i}. " + "The feature handles requests and keeps records. " * 8) for i in range(12)]
for kind in ["stuff", "map_reduce", "refine"]:
    m = Scripted(); m.log = []
    with warnings.catch_warnings(record=True) as w:
        warnings.simplefilter("always")
        chain = load_summarize_chain(m, chain_type=kind)
        out = chain.invoke({"input_documents": docs})
    print(f"{kind:<11} calls={len(m.log):<3} output keys={list(out)}  warnings={[str(x.message)[:70] for x in w]}")
```

**Output (scripted stand-in; the legacy chain code is langchain-classic 1.1.0):**

```text
stuff       calls=1   output keys=['input_documents', 'output_text']  warnings=[]
map_reduce  calls=13  output keys=['input_documents', 'output_text']  warnings=['Using fallback GPT-2 tokenizer for token counting. Token counts may be']
refine      calls=12  output keys=['input_documents', 'output_text']  warnings=[]
```

The old `load_summarize_chain` still works in `langchain-classic` 1.1.0 and gives the same call counts as the hand-built chains of Program 2: 1, 13 and 12. So the migration is not about getting different behaviour: it is about getting **visible** behaviour. The legacy chain returns a dict with `input_documents` and `output_text`, hides its prompts inside the class, and for map-reduce counted tokens with a **fallback GPT-2 tokenizer** (the warning), meaning its internal budget arithmetic does not use the tokenizer of the model you gave it. A hand-built chain makes every prompt, every key and every limit a line you can read and test. Note also what is missing from the legacy summarise run: no deprecation warning was printed by these three calls, so the absence of a warning does not mean a class is current. The package itself carries the notice: the reference page for `langchain-classic` opened for this lesson says it will be maintained for security vulnerabilities until December 2026.

---

## 5. Practical CLI Workflows: Inspecting What You Have Installed

A practitioner meets chains in two situations: code that was written for another release, and a pipeline that is slow, expensive or wrong. These are the commands for both, run on the environment of this lesson.

### Step 1: which packages, which versions

```text
$ uv pip list | grep -i -E "^langchain|^langgraph"
langchain                   1.7.1
langchain-classic           1.1.0
langchain-community         0.4.2
langchain-core              1.9.7
langchain-protocol          0.0.22
langchain-text-splitters    1.2.0
langgraph                   1.3.6
langgraph-checkpoint        4.4.2
langgraph-checkpoint-sqlite 3.2.0
langgraph-prebuilt          1.2.0
langgraph-sdk               0.4.17
```

Read the list before reading any code. `langchain-classic` is present because it was installed on purpose for this lesson; a fresh `pip install langchain` does not bring it. If a tutorial imports a class and the import fails, the first question is which package that class belongs to in the version you installed.

### Step 2: does the old import work

```text
$ python -c "import langchain.chains"
ModuleNotFoundError: No module named 'langchain.chains'
$ python -c "from langchain_classic.chains import RetrievalQA, SequentialChain, LLMChain, ConversationChain; print('classic ok')"
classic ok
```

The first line is the failure that a lot of copied code produces on a new install. The second shows the class living in the legacy package. The official v1 migration page, opened for this lesson on 2026-12-28, lists "legacy chains" among what moved to `langchain-classic`, together with retrievers such as `MultiQueryRetriever`, the indexing API, the hub module and `langchain-community` re-exports.

### Step 3: where does each legacy name live now

```text
$ cat cli3.py
from langchain_classic import chains
for n in ["LLMChain","SequentialChain","RetrievalQA","MapReduceDocumentsChain","RefineDocumentsChain","MapRerankDocumentsChain","StuffDocumentsChain","MultiPromptChain","LLMRouterChain","create_retrieval_chain","create_history_aware_retriever","load_summarize_chain","ConversationChain"]:
    print("ok  ", n, "->", getattr(chains, n).__module__)
$ python cli3.py
ok   LLMChain -> langchain_classic.chains.llm
ok   SequentialChain -> langchain_classic.chains.sequential
ok   RetrievalQA -> langchain_classic.chains.retrieval_qa.base
ok   MapReduceDocumentsChain -> langchain_classic.chains.combine_documents.map_reduce
ok   RefineDocumentsChain -> langchain_classic.chains.combine_documents.refine
ok   MapRerankDocumentsChain -> langchain_classic.chains.combine_documents.map_rerank
ok   StuffDocumentsChain -> langchain_classic.chains.combine_documents.stuff
ok   MultiPromptChain -> langchain_classic.chains.router.multi_prompt
ok   LLMRouterChain -> langchain_classic.chains.router.llm_router
ok   create_retrieval_chain -> langchain_classic.chains.retrieval
ok   create_history_aware_retriever -> langchain_classic.chains.history_aware_retriever
ok   load_summarize_chain -> langchain_classic.chains.summarize.chain
ok   ConversationChain -> langchain_classic.chains.conversation.base
```

Every old name resolves, and the module path shows which family it belongs to: `combine_documents` for the four document strategies, `router` for the routing chains. Note two names in this list that are *not* deprecated classes but helpers you will still meet in current tutorials: `create_retrieval_chain` and `create_stuff_documents_chain` are functions that return ordinary runnables, and they live in `langchain-classic` too, so even "the modern chain helper" needs that package installed. For retrieval the current direction is different: the RAG tutorial on docs.langchain.com, opened for this lesson, builds retrieval as a search tool (written with `@tool`) that an agent decides when to call, and does not use `create_retrieval_chain`.

### Step 4: read a chain you did not write

```python
# lab2.py: what a wrong key looks like, and how to see which stage failed.
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langchain_core.runnables import RunnableLambda
chain = ChatPromptTemplate.from_template("Summarise {topic}") | FakeListChatModel(responses=["ok"]) | StrOutputParser()
for bad in [{"topc": "caching"}, {"topic": "caching"}]:
    try: print("ok :", chain.invoke(bad))
    except Exception as e: print(type(e).__name__, "->", str(e).splitlines()[0][:120])
print("input schema :", chain.input_schema.model_json_schema()["properties"] if chain.input_schema.model_json_schema().get("properties") else chain.input_schema.model_json_schema())
print("steps        :", [type(s).__name__ for s in chain.steps])
inspect = RunnableLambda(lambda x: (print("   between prompt and model:", type(x).__name__, "with", len(x.messages), "message(s)"), x)[1])
(chain.steps[0] | inspect | chain.steps[1] | chain.steps[2]).invoke({"topic": "caching"})
```

**Output (FakeListChatModel is a real langchain-core class that returns the strings you give it):**

```text
KeyError -> "Input to ChatPromptTemplate is missing variables {'topic'}.  Expected: ['topic'] Received: ['topc']\nNote: if you inten
ok : ok
input schema : {'topic': {'title': 'Topic', 'type': 'string'}}
steps        : ['ChatPromptTemplate', 'FakeListChatModel', 'StrOutputParser']
   between prompt and model: ChatPromptValue with 1 message(s)
```

Four things you can ask any chain without running a model: `chain.steps` lists its stages in order; `chain.input_schema.model_json_schema()` says which keys it expects (here only `topic`); `chain.get_graph()` gives the structure for display (Program 1); and a `RunnableLambda` inserted between two stages can print what passes through. The first line is the commonest chain error, a misspelled key, and it names the missing variable and the one received, which is why chains built from named variables fail early and clearly. Swapping in `FakeListChatModel` (a real class of `langchain_core` that returns the strings you give it) is the quickest way to test a chain's wiring without a model.

---

## 6. Going Deeper

**The two meanings of "chain".** In the old API a chain was a class with `input_keys`, `output_keys` and a `.run`/`__call__` method, and the keys were the wiring: `SequentialChain` matched the `output_key` of one stage to the input name of the next by string. In the current API a chain is any runnable built with `|`, and the wiring is a Python value flowing through: a string, a message list or a dict. The change moves errors from run time inside the framework to the point where you wrote the pipe, and the examples above show the new errors: a missing variable is a `KeyError` that names it.

**Critical path and cost are different quantities.** Program 2 separates them. Calls and tokens set the **bill**; the critical path sets the **latency**; the largest prompt sets whether the call **can run** and, per the position effect in Liu et al. (2023), how well the model uses what it is given. A strategy can improve one while worsening another: map-reduce raised the total tokens by 18 percent over stuff and cut the largest prompt by a factor of 8.4; refine raised the total tokens by 29 percent and made latency worse, with the only benefit that each step sees what came before. Choose by which constraint binds. If the documents fit and quality is fine, stuff wins on every number. If they do not fit, map-reduce is the default. Refine is for tasks where the order and the accumulated context matter. Map-rerank is for question answering where the answer sits in one chunk.

**Concurrency limits are part of the design.** `.batch` accepts `config={"max_concurrency": N}`. Without a limit a hundred-chunk map step sends a hundred requests at once, and a hosted provider answers some of them with a rate-limit error; with a limit of 4 the same step takes 25 waves. The lab measures the two ends on a stand-in whose latency is constructed: 0.68 s at 1, 0.22 s at 4 and 0.12 s at 12 for the map-reduce chain. A real provider's limits are in its own documentation and change, so read them on the day, and treat the number you set as a setting to tune against measured latency and error rate.

**Retry and fallback are bounded tools.** `with_retry` takes `stop_after_attempt`, a wait policy and the exception types to retry. Program 3 retried only `TimeoutError`; a retry on every exception would also retry a `ValueError` from a bad prompt, which can never succeed. `with_fallbacks` takes a list of runnables to try in order. Both wrap one runnable, so you can put them around a single flaky step (the model, a tool call, a retriever) and leave the rest of the chain alone, which is the right granularity. Neither makes a non-idempotent step safe to repeat.

**Routing: three ways, from cheapest to most flexible.** (1) A plain function that tests the input and returns a runnable: `RunnableLambda(lambda d: chain_a if cond(d) else chain_b)`. (2) `RunnableBranch((condition, runnable), ..., default)`, as in Programs 1 and 4. (3) A classifier call, as in Program 4, whose label feeds the branch. The third costs a model call per request, so use it when the categories are fuzzy, and use the first two when a rule is enough: a length check, a regular expression, a language detector. The old `MultiPromptChain` and `LLMRouterChain` parsed the router's text with a prompt of their own; the current form makes the label an ordinary string you can log and test.

**Why not keep using the legacy classes.** Three reasons are measurable here. They live in a package whose reference page announces security-only maintenance until December 2026. They return dicts with fixed keys and hide their prompts, as Program 5 showed. And a fallback to the GPT-2 tokenizer in the map-reduce chain means a hidden budget calculation made with the wrong tokenizer for most models. None of this means old code must be rewritten tomorrow: it means new code should not start there, and the test for migrating old code is a fixed set of inputs whose outputs you compare before and after.

**What is not a chain.** The LangGraph documentation's own description of the workflow patterns (prompt chaining, routing, parallelisation) is the vocabulary of this lesson: a workflow follows a predetermined code path, an agent defines its own. A chain that needs a loop ("retry until the output validates"), a memory of earlier turns, a pause for human approval, or a checkpoint that survives a crash is a **graph with state**, and forcing it into a chain produces nested `while` loops around `invoke` calls that nobody can trace. That is the subject of lessons 11 to 16, and the signal to switch is simple: when you reach for a loop around a chain, stop and draw a graph.

---

## 7. Hands-On Lab: Measure, Break and Bound a Chain

**Goal.** Change one number at a time in Program 2 and Program 3 and explain each change from the structure of the chain. Every output below was produced by running Program 2 again with the one constant changed (a scripted stand-in model and a constructed latency).

### Step 1: raise the window and watch stuff succeed

Set `CONTEXT = 3000` in Program 2 and run it again.

```text
--- bigger window: CONTEXT=3000
stuff x6    calls=1   prompt_tokens=843   largest_prompt=843   critical_path=1   wall= 0.22s  out=487 chars
map-reduce  calls=13  prompt_tokens=1984  largest_prompt=201   critical_path=4   wall= 0.22s  out=600 chars
refine      calls=12  prompt_tokens=2169  largest_prompt=191   critical_path=12  wall= 0.69s  out=158 chars
map-rerank  calls=12  prompt_tokens=1867  largest_prompt=162   critical_path=3   wall= 0.16s  out=704 chars
```

The line "stuff x12" disappears: the program only prints something for that case when it fails, so a silent line means the twelve-chunk stuff chain ran. **Reading.** Nothing else changed, because the other three strategies never needed the larger window. The window decides whether the simplest pattern is available, and it does not change the others.

### Step 2: run the map phase one at a time

Change `"max_concurrency": 4` to `"max_concurrency": 1`.

```text
--- map phases one at a time: max_concurrency=1
map-reduce  calls=13  prompt_tokens=1984  largest_prompt=201   critical_path=4   wall= 0.68s  out=600 chars
map-rerank  calls=12  prompt_tokens=1867  largest_prompt=162   critical_path=3   wall= 0.63s  out=704 chars
```

**Reading.** Calls and tokens are identical (13 and 1,984), and only the wall time changed: 0.68 s against 0.22 s. The typed `critical_path` column still says 4 and 3, which is now wrong for this setting: it is a formula for concurrency 4. This is the reason to measure the wall time and not to trust a formula you typed.

### Step 3: run all twelve at once

Change it to 12.

```text
--- all 12 map calls at once: max_concurrency=12
map-reduce  calls=13  prompt_tokens=1984  largest_prompt=201   critical_path=4   wall= 0.12s  out=600 chars
map-rerank  calls=12  prompt_tokens=1867  largest_prompt=162   critical_path=3   wall= 0.06s  out=704 chars
```

**Reading.** The map-reduce chain finished in 0.12 s: one wave of twelve plus the reduce call. Against a real provider this is the setting that produces rate-limit errors, and the stand-in cannot show that.

### Step 4: break a key and inspect

Run `lab2.py` of Section 5 (Step 4), which printed this: the misspelled key `topc` raises a `KeyError` that names `topic` as missing and `topc` as received, and the corrected key returns `ok`. Insert a `RunnableLambda` that prints the type between the prompt and the model: it prints `ChatPromptValue with 1 message(s)`. Then add a second `RunnableLambda` after the model and print the type of what comes out. Write down the type at each of the three boundaries.

### Change one thing and predict

In Program 2, make the `refine` chain process the chunks in **reverse order** (`reduce(..., reversed(docs), "")`). **Predict** the number of calls, the total prompt tokens, and whether the output string changes.

<details>
<summary>Answer</summary>

The calls stay at 12 and the prompt tokens stay at **2,169**, exactly as before: I ran it, and the total is identical because the same chunks and the same running-summary cap are sent, only in another order. The output **does** change. Forward order printed `Section 1: login. The login feature of the constructed Orion service handles | Section 12: mobile. ...`, and reversed order printed `Section 12: mobile. The mobile feature of the constructed Orion service handles | Section 1: login. ...`. The stand-in only keeps the first words of what it sees, so this shows the mechanism and nothing about any model: in refine the result depends on the order of the chunks, because each step starts from the previous step's text, while in map-reduce each map call sees one chunk and does not depend on the others. A real model's refined summary would differ in content as well, and how much is something to measure on your own documents, not to assume.
</details>

### Stretch

Add `with_retry` and `with_fallbacks` around the model in Program 2's map phase, make the stand-in fail on every fifth call, and measure the extra calls and the wall time at concurrency 4. Decide which exception types should be retried. No solution is given.

### What you should have noticed

Calls and tokens belong to the chain's structure and wall time to its concurrency, so they are separate dials. A formula typed into a report goes stale the moment a setting changes; a counter inside the model does not. A window decides which strategies are available, not which is best. And the failures that cost the most (a merge step that invents or drops a fact, a prompt that never fits) are not errors the framework reports.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A tutorial's code fails on a fresh install with ModuleNotFoundError.</b></summary>

**Situation.** Code copied from an older tutorial starts with `from langchain.chains import LLMChain` and fails with `No module named 'langchain.chains'`. Someone suggests pinning an old version of `langchain`.

**Question.** What do you check, and what do you do?

**Answer.** Check `uv pip list` for `langchain-classic` and run `python -c "from langchain_classic.chains import LLMChain"`. If it imports, the quick fix is to change the import and accept the deprecation warning, with a note that the package is in security-only maintenance. The better fix is to rewrite the chain as `prompt | model | parser`, keeping a fixed set of test inputs and comparing the old and new outputs: the dict-versus-string difference of Program 1 is the first thing that will differ. Pinning an old `langchain` drags old versions of its dependencies along and is the more expensive choice.
</details>

<details>
<summary><b>Checkpoint 2: A summary of a long document drops a number that was in the source.</b></summary>

**Situation.** A map-reduce summary of a long contract says "retained for a week" where the source says "14 days". The map outputs contain the right number.

**Question.** Where do you look first, and what guard can you add?

**Answer.** The merge call is the usual place for the loss (in Program 4's 1.5B run the reduce step dropped the "14 days" and attached "a week" to the copies). Print the inputs and outputs of the reduce call and compare. Guards that work: ask the map step for structured output with named fields so numbers are copied, not paraphrased; check that every number in the final text appears in some map output (a regular expression and a set comparison; this catches additions and is a cheap test); and for facts that must be exact, have the final text cite the chunk id so a person can check it. If the document fits the window, use stuff, since there is no merge step to lose anything.
</details>

<details>
<summary><b>Checkpoint 3: A batch job of 200 chunks is rate-limited by the provider.</b></summary>

**Situation.** `.batch` over 200 chunks with no config fails part-way with rate-limit errors, and a rerun repeats work that had succeeded.

**Question.** What do you change?

**Answer.** Set `max_concurrency` to a number below the provider's documented limit (read the provider's page that day), wrap the model in `with_retry` for the rate-limit exception type only, and make the map step idempotent and resumable: key results by chunk id, store each as it arrives, and skip the ids already stored when rerunning. Use `batch` with `return_exceptions=True` if you want the successes of a partially failed batch returned with the exceptions in place. Then test with the stand-in: raise an error on every tenth call and check that the rerun does only the failed chunks. If the job needs this much state, a graph with a checkpoint (lessons 11 and 15) is the better tool.
</details>

---

## Key takeaways

- **What happened to the old chain classes?** In the langchain 1.x release `langchain.chains` no longer exists; `LLMChain`, `SequentialChain`, `RetrievalQA` and the document chains moved to `langchain-classic` 1.1.0, where they still run and warn that they will be removed in 2.0.0.
- **What replaces `LLMChain`?** `prompt | model | parser`, which returns the parsed value (a string) where the old class returned a dict with the input and a `text` key, so every caller of the old result must change.
- **How do you choose between stuff, map-reduce, refine and map-rerank?** By counting for your N: on twelve 140-token chunks they made 1, 13, 12 and 12 calls, with largest prompts of 1,682, 201, 191 and 162 tokens and critical paths of 1, 4, 12 and 3.
- **When is stuff the right choice?** Whenever the documents fit the window and quality is acceptable, because it has one call, the lowest total tokens and no merge step to lose facts in; a prompt that fits can still be used badly, since models do worse on information in the middle of a long input.
- **What does `max_concurrency` change?** Only the wall time of a `.batch`, not the calls or tokens: 0.68 s at 1, 0.22 s at 4 and 0.12 s at 12 in the lab, which is why a rate limit is handled with a bound and a retry, not by guessing.
- **What do `with_retry` and `with_fallbacks` do?** The first repeats one runnable up to a bound for chosen exception types (three attempts, then it re-raises), the second tries other runnables in order; neither makes a non-idempotent step safe, and a silent fallback to a different model should be logged.
- **How do you stop a chain's payload growing?** End a stage with a projection such as `itemgetter("summary")`: an `assign` pipeline grew from 4,321 to 8,730 characters and the projected result was 83.
- **When does a chain stop being enough?** When you need a loop, a memory across turns, a human approval or a resumable checkpoint, because those are state and cycles, which are the subject of LangGraph.

## Glossary: terms in one line

- **chain**: a fixed pipeline of runnables joined with `|` whose shape is known before it runs.
- **Runnable**: any LangChain object with `invoke`, `batch` and `stream`, which is what lets pipelines nest.
- **RunnableSequence**: the object `a | b | c` builds, running each step on the output of the previous one.
- **RunnableParallel**: a step that runs several runnables on one input and returns a dict of their results.
- **RunnableBranch**: a step that tests the input against conditions in order and runs the first runnable whose condition is true, or a default.
- **stuff**: combine documents by putting all of them in one prompt.
- **map-reduce**: combine documents by processing each separately (map) and merging the results in a final call (reduce).
- **refine**: combine documents one at a time, improving a running answer with each.
- **map-rerank**: score each document's answer, then use the best-scored one.
- **langchain-classic**: the package that holds the legacy chains, memory classes and old agents moved out of `langchain` in version 1.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-28.

- [LangChain v1 migration guide](https://docs.langchain.com/oss/python/migrate/langchain-v1) - what moved to `langchain-classic` (legacy chains, retrievers such as `MultiQueryRetriever`, the indexing API, the hub module, `langchain-community` re-exports) and that `create_agent` replaces `create_react_agent`.
- [LangChain v1 release notes](https://docs.langchain.com/oss/python/releases/langchain-v1) - "Legacy functionality has moved to `langchain-classic`" and the slimmed `langchain` namespace (`langchain.agents`, `.messages`, `.tools`, `.chat_models`, `.embeddings`).
- [langchain-classic memory reference](https://reference.langchain.com/python/langchain_classic/memory/) - the package banner: maintained for security vulnerabilities until December 2026, and the list of memory classes it still holds.
- [LangGraph workflows and agents](https://docs.langchain.com/oss/python/langgraph/workflows-agents) - the vocabulary used here: prompt chaining, routing, parallelisation, and the difference between a workflow and an agent.
- [Build a RAG agent (LangChain docs)](https://docs.langchain.com/oss/python/langchain/rag) - the current tutorial, which builds retrieval as a tool used by an agent.
- [Lost in the Middle: How Language Models Use Long Contexts (Liu et al., 2023)](https://arxiv.org/abs/2307.03172) - models do best when relevant information is at the start or end of the input and worse in the middle.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) and [Qwen/Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) - the models of Program 4.
- Related lessons: [Output Parsers](../04-output-parsers/README.md), [LCEL](../05-lcel-the-langchain-expression-language/README.md), [Retrievers and Vector Store Integration](../09-retrievers-and-vector-store-integration/README.md) and [Why LangGraph: The Limits of Chains](../11-why-langgraph-the-limits-of-chains/README.md).

---

## Next

Continue to **[Memory in LangChain](../07-memory-in-langchain/README.md)** to see what happened to the memory classes that used to ride along inside these chains, and how a conversation's state is kept today.
