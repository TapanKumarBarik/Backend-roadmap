# LangChain Architecture Overview

> **Prerequisites:** [Why Frameworks Exist (and When to Skip Them)](../00-why-frameworks-exist/README.md) and [Provider Abstraction and Model Routing](../../06-openai-and-the-model-landscape/17-provider-abstraction-and-model-routing/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of LangChain Architecture:**
> **Know which package every import comes from, and let the dependencies point in one direction.** `langchain-core` defines the pieces (messages, prompts, tools, the `Runnable` protocol) and imports nothing else of the family. Partner packages such as `langchain-openai` implement those pieces for one provider. `langchain` and `langgraph` build agents and graphs on top of the core. The old chains live in `langchain-classic`. When an import tells you where a class lives, you can read the right documentation, pin the right version and keep the provider code at the edge of your program.

---

After this lesson you can name the packages of the current LangChain family and what each one is for, say for any class in your code which installed package defines it, state the one protocol that every component shares and use all of its entry points on a scripted pipeline, show with a run that configuration set at the top reaches every nested step, check which packages an import loads, and write a small boundary check that tells a domain module apart from an adapter. Everything runs offline on the installed versions: there is no key and no model, and the "model" in the pipelines is a plain function wrapped as a Runnable. The project used for the boundary check is **constructed**.

**Versions of every run in this lesson:** Python 3.12.14, `langchain` 1.7.1, `langchain-core` 1.9.7, `langgraph` 1.3.6, `langchain-openai` 1.8.11, `langchain-classic` 1.1.0, `langsmith` 0.18.3, run on 2026-12-28 on a Windows laptop (this machine).

## 1. The question this lesson answers

Lesson 00 argued that a framework earns its place for plumbing and measured what it costs. The next question is practical: **when you open a LangChain program, how do you know what each line depends on, and how is the family arranged so that you can change one part without changing the rest?**

The question matters more for LangChain than for most libraries, because the family is spread over a dozen packages that were reorganised more than once. A tutorial from 2023 imports `ChatOpenAI` from `langchain.chat_models`; one from 2024 imports it from `langchain_openai`; a current page uses a string such as `openai:model-name` and lets `init_chat_model` find the class. All three have been correct at some time. The map in this lesson is how you tell which one is correct for the version you installed, and it uses only things you can check by running a command.

---

## 2. Visual Mental Models

### The packages and the direction of dependency

```mermaid
flowchart TD
    A["langchain: create_agent, init_chat_model, thin re-exports"] --> B["langchain-core: Runnable, messages, prompts, tools, callbacks"]
    C["langgraph: StateGraph, checkpoints, interrupts"] --> B
    D["partner packages: langchain-openai, langchain-anthropic, ..."] --> B
```

Every arrow points at `langchain-core`, and none points away from it. That one fact explains most of the family. A partner package can be installed on its own and works with any code that uses the core's interfaces. `langgraph` runs Runnables inside its nodes without knowing which provider they call. And the core can be tested with plain functions, as this lesson does. The two other members of the family sit beside this picture: `langsmith`, the client for the hosted tracing product, which the core depends on, and `langchain-classic`, which holds what v1 moved out of `langchain` (lesson 00, section 5).

### One protocol, many components

```mermaid
flowchart TD
    P["Runnable: invoke, batch, stream and the async versions"] --> Q["prompt template, chat model, output parser, retriever, tool"]
    P --> R["a | b gives a RunnableSequence, a dict gives a RunnableParallel"]
    P --> S["with_config, with_retry, with_fallbacks, bind return new objects"]
```

A `Runnable` is "a unit of work that can be invoked, batched, streamed, transformed and composed", in the words of the reference page. Prompts, models, parsers, retrievers and tools implement it, which is why they can be joined with `|`. The three branches of the diagram are the rest of this lesson: the shared entry points (section 4, Program 2), the composition operators (Programs 2 and 4), and wrappers that return a *new* Runnable and leave the original unchanged (Program 4).

### Which layer does a task belong to

| You want to... | Use | Package |
| :--- | :--- | :--- |
| build a message, a prompt, a tool, a pipeline | the core classes | `langchain-core` |
| talk to one provider | a partner class, or `init_chat_model("provider:model")` | `langchain-openai` and others |
| run a model-and-tools agent in one call | `create_agent` | `langchain` |
| write your own loop with state and a checkpoint | `StateGraph` | `langgraph` |
| trace and debug a run | callbacks and a tracer | `langchain-core`, `langsmith` |
| keep an old chain working | `LLMChain`, `RetrievalQA` | `langchain-classic` |

The component page of the documentation lists the same parts in its own words: models, tools, agents, memory, retrievers, document processing and vector stores, arranged in five layers from input processing to orchestration. The table above is the package view of that component view, and the next lessons walk through the components in the order of those layers.

---

## 3. Worked Example: Reading a Constructed Project

> [!NOTE]
> **Constructed, not real.** The project below has three folders and three small files. It is written to be linted in Program 5; its imports are real class locations in the installed versions.

A team keeps a ticket-triage service in three zones. `domain/` holds the rules of triage and no I/O. `adapters/` holds the code that talks to a provider and a vector store. `app/` wires everything and builds the agent. The team's rule is a convention, not a law of LangChain: **the domain imports only `langchain-core`**; adapters may import partner and community packages; the app may import `langchain`, `langgraph` and `langsmith`.

What each file imports, and what a reader should conclude:

- `domain/triage.py` imports `langchain_core.runnables.Runnable` and `langchain_core.messages.HumanMessage`. Both are defined in `langchain-core` (Program 1). The same file also imports `langchain_openai`, which breaks the rule: the domain now needs a provider to be installed, and a unit test of the rules would pull in the OpenAI SDK. The fix is to take the model as a parameter typed as a `Runnable` and to build it in `adapters/`.
- `adapters/models.py` imports `ChatOpenAI` from `langchain_openai` and `FAISS` from `langchain_community.vectorstores`. Both are allowed there. `langchain-community` is a package of integrations that the core does not depend on; the `uv pip install --dry-run` run in section 5 shows that adding it to this environment would install 13 more packages, among them `numpy` and `aiohttp`. Keeping it in adapters means only the adapter has that weight.
- `app/main.py` imports `create_agent` and `StateGraph`, which are in `langchain` and `langgraph`, and `LLMChain` from `langchain_classic`. The first two are the current building blocks. The last is the sign that an old chain survived a migration: it still works and warns (lesson 00), and a lint rule that lists it flags the file for a rewrite.

**What the example does not show.** It does not say that this layout is required, or that every service needs three zones. A small program can have one file. What carries over is the habit of asking, for each import, which layer it belongs to and whether that layer is the right place for it.

**Where it goes wrong, and the fix.** The common mistake is to learn a class from an old page and import it from the module where the old page found it. In the current release the same class may be re-exported from several places (Program 1 shows `HumanMessage` reachable from both `langchain.messages` and `langchain_core.messages`) and only one of them is the definition. Use the re-export that the current documentation uses, and use the definition's location when you read the source or search the reference.

---

## 4. Runnable Python Example: Locating, Composing, Configuring and Linting

All programs ran in the environment of the version line above. Programs 1, 2, 3 and 4 need `langchain-core` (and the others named in their first comment), so they are plain blocks; Program 5 uses the standard library only.

### Program 1: which package defines this name?

The program imports each name you would meet in LangChain code, finds the module that *defines* it (not the module you imported it from) and looks up which installed distribution ships that file.

```python
# where.py - for each name you meet in LangChain code, which module defines it and which installed package ships that file?
import importlib, inspect, warnings
from importlib.metadata import distributions
from pathlib import Path
warnings.simplefilter("ignore")
OWNER = {}                                            # absolute file path -> distribution name
for d in distributions():
    for f in d.files or []:
        if str(f).endswith(".py"): OWNER[Path(d.locate_file(f)).resolve()] = d.metadata["Name"]

def locate(dotted):
    mod_name, attr = dotted.rsplit(".", 1)
    obj = getattr(importlib.import_module(mod_name), attr)
    home = inspect.getmodule(obj)                     # the module where the object is DEFINED
    return home.__name__, OWNER.get(Path(home.__file__).resolve(), "?")

for name in ["langchain_core.messages.HumanMessage", "langchain.messages.HumanMessage", "langchain_core.runnables.RunnableLambda",
             "langchain_core.prompts.ChatPromptTemplate", "langchain_core.tools.tool", "langchain.tools.tool",
             "langchain_openai.ChatOpenAI", "langchain.chat_models.init_chat_model", "langchain.agents.create_agent",
             "langgraph.graph.StateGraph", "langgraph.checkpoint.sqlite.SqliteSaver", "langchain_classic.chains.LLMChain",
             "langsmith.Client"]:
    home, dist = locate(name)
    print(f"{name:<46} {home:<44} {dist}")
```

Output:

```text
langchain_core.messages.HumanMessage           langchain_core.messages.human                langchain-core
langchain.messages.HumanMessage                langchain_core.messages.human                langchain-core
langchain_core.runnables.RunnableLambda        langchain_core.runnables.base                langchain-core
langchain_core.prompts.ChatPromptTemplate      langchain_core.prompts.chat                  langchain-core
langchain_core.tools.tool                      langchain_core.tools.convert                 langchain-core
langchain.tools.tool                           langchain_core.tools.convert                 langchain-core
langchain_openai.ChatOpenAI                    langchain_openai.chat_models.base            langchain-openai
langchain.chat_models.init_chat_model          langchain.chat_models.base                   langchain
langchain.agents.create_agent                  langchain.agents.factory                     langchain
langgraph.graph.StateGraph                     langgraph.graph.state                        langgraph
langgraph.checkpoint.sqlite.SqliteSaver        langgraph.checkpoint.sqlite                  langgraph-checkpoint-sqlite
langchain_classic.chains.LLMChain              langchain_classic.chains.llm                 langchain-classic
langsmith.Client                               langsmith.client                             langsmith
```

Rows 1 and 2 are the same class: `langchain.messages.HumanMessage` is a re-export, defined in `langchain-core`. The same holds for `langchain.tools.tool`. The thin top-level `langchain` package re-exports the pieces you use in agent code and defines only the things that are its own: `init_chat_model` and `create_agent`. A detail in row 11 repays attention: `langgraph.checkpoint.sqlite` is shipped by a separate distribution, `langgraph-checkpoint-sqlite`, although its import path starts with `langgraph`. An import path does not tell you which package to `pip install`; this lookup does.

### Program 2: the Runnable surface

One pipeline of two scripted steps is used with every entry point of the protocol, and then the methods of the class are listed. `with_config(run_name=...)` names the steps; it returns a new object each time, which is why the steps of the sequence show up as `RunnableBinding`.

```python
# protocol.py - one object, the whole Runnable surface. The "model" is a scripted stand-in (a RunnableLambda), so there is no provider at all.
import asyncio, warnings
warnings.simplefilter("ignore")
from langchain_core.runnables import Runnable, RunnableLambda, RunnableParallel

shout = RunnableLambda(lambda s: s.upper()).with_config(run_name="shout")      # with_config returns a NEW runnable
exclaim = RunnableLambda(lambda s: s + "!").with_config(run_name="exclaim")
chain = shout | exclaim
print("type of a | b       :", type(chain).__name__, "| steps:", [type(s).__name__ for s in chain.steps])
print("is a Runnable       :", isinstance(chain, Runnable))
print("invoke              :", chain.invoke("hello"))
print("batch               :", chain.batch(["a", "b", "c"]))
print("stream (one chunk)  :", list(chain.stream("hello")))
print("ainvoke             :", asyncio.run(chain.ainvoke("hello")))
print("parallel (dict)     :", RunnableParallel(up=shout, bang=exclaim).invoke("hi"))

print("methods every Runnable has:")
names = [n for n in dir(Runnable) if not n.startswith("_") and callable(getattr(Runnable, n))]
print(" ", ", ".join(names))

async def events():
    seen = []
    async for e in chain.astream_events("hi", version="v2"):
        seen.append((e["event"], e["name"]))
    return seen
for ev in asyncio.run(events()): print("  event:", ev)
```

Output:

```text
type of a | b       : RunnableSequence | steps: ['RunnableBinding', 'RunnableBinding']
is a Runnable       : True
invoke              : HELLO!
batch               : ['A!', 'B!', 'C!']
stream (one chunk)  : ['HELLO!']
ainvoke             : HELLO!
parallel (dict)     : {'up': 'HI', 'bang': 'hi!'}
methods every Runnable has:
  abatch, abatch_as_completed, ainvoke, as_tool, assign, astream, astream_events, astream_log, atransform, batch, batch_as_completed, bind, config_schema, get_config_jsonschema, get_graph, get_input_jsonschema, get_input_schema, get_name, get_output_jsonschema, get_output_schema, get_prompts, invoke, map, pick, pipe, stream, stream_events, transform, with_alisteners, with_config, with_fallbacks, with_listeners, with_retry, with_types
  event: ('on_chain_start', 'RunnableSequence')
  event: ('on_chain_start', 'shout')
  event: ('on_chain_stream', 'shout')
  event: ('on_chain_start', 'exclaim')
  event: ('on_chain_end', 'shout')
  event: ('on_chain_stream', 'exclaim')
  event: ('on_chain_stream', 'RunnableSequence')
  event: ('on_chain_end', 'exclaim')
  event: ('on_chain_end', 'RunnableSequence')
```

Three observations. `stream` on a pipeline whose steps are plain functions yields one chunk: a function returns its whole result, and streaming only becomes incremental when a step can produce pieces (a chat model; lesson 02). The method list is the protocol: `invoke`, `batch`, `stream` and their async twins, the wrappers (`with_config`, `with_retry`, `with_fallbacks`, `bind`, `map`, `pick`, `assign`), and the introspection methods (`get_graph`, the schemas). And the event log shows how the steps overlap: `exclaim` starts before `shout` has *ended*, because the sequence passes the output on as a stream. The signature of `astream_events` in this release accepts `version` of `'v1'`, `'v2'` or `'v3'`, with `'v2'` as the default; the lesson uses `'v2'` explicitly, which is the version that the program's event names (`on_chain_start`, `on_chain_stream`, `on_chain_end`) come from.

### Program 3: which packages does an import load?

The claim "the core imports nothing else of the family" can be checked by importing and looking at `sys.modules`. Each row is a fresh interpreter.

```python
# direction.py - which top-level packages does each import drag in? One fresh interpreter per row, so nothing is left over.
import subprocess, sys
WATCH = ["openai", "tiktoken", "langchain_core", "langchain_openai", "langchain", "langgraph", "langsmith", "langchain_classic", "pydantic", "httpx", "sqlalchemy", "numpy"]
for stmt in ["import langchain_core.runnables", "import langchain_core.messages", "import langchain_openai", "import langgraph.graph",
             "from langchain.agents import create_agent", "import langchain_classic.chains"]:
    code = f"{stmt}\nimport sys\nprint(' '.join(m for m in {WATCH!r} if m in sys.modules))"
    out = subprocess.run([sys.executable, "-W", "ignore", "-c", code], capture_output=True, text=True).stdout.strip()
    print(f"{stmt:<44} loads: {out}")
```

Output:

```text
import langchain_core.runnables              loads: langchain_core pydantic
import langchain_core.messages               loads: langchain_core pydantic
import langchain_openai                      loads: openai tiktoken langchain_core langchain_openai langsmith pydantic
import langgraph.graph                       loads: langchain_core langgraph langsmith pydantic httpx
from langchain.agents import create_agent    loads: langchain_core langchain langgraph langsmith pydantic httpx
import langchain_classic.chains              loads: langchain_core langchain_classic pydantic
```

Read the table as a dependency graph. The core's runnables and messages load only `pydantic` besides themselves: no `openai`, no `langgraph`, no `langsmith`. The partner package brings in the SDK it wraps (`openai`) and the tokenizer library `tiktoken`. `langgraph.graph` loads the core but no provider. And `create_agent` loads `langgraph`, as the dependency tree in lesson 00 said it would. The row for `langsmith` shows that importing the partner or graph packages loads the tracing client's code, which says nothing about whether anything is sent: that is controlled by configuration (lesson 17). Note also what is *absent*: `import langchain_classic.chains` does not load `sqlalchemy` or `numpy` even though they are installed here.

### Program 4: configuration reaches every nested step

A `RunnableConfig` (callbacks, tags, metadata, a run name) given to the outermost call is passed down by the framework. The pipeline has a cleaning step and a dict of two branches; the dict is turned into a `RunnableParallel` for you. The tap is a callback handler that prints each step as it starts.

```python
# config.py - a RunnableConfig set once at the top reaches every nested step. A scripted pipeline, no model, no network.
import warnings; warnings.simplefilter("ignore")
from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.runnables import RunnableLambda

class Tap(BaseCallbackHandler):
    def __init__(self): self.names = {}
    def on_chain_start(self, serialized, inputs, *, run_id, parent_run_id=None, tags=None, metadata=None, name=None, **kw):
        self.names[run_id] = name
        parent = self.names.get(parent_run_id, "-")
        print(f"start {name:<18} parent={parent:<18} tags={tags} metadata={metadata}")

clean = RunnableLambda(lambda s: s.strip(), name="clean")
upper = RunnableLambda(lambda s: s.upper(), name="upper")
pipeline = clean | {"loud": upper, "plain": RunnableLambda(lambda s: s, name="plain")}   # a dict becomes a RunnableParallel; coerced, not written

result = pipeline.invoke("  hi  ", config={"callbacks": [Tap()], "tags": ["demo"], "metadata": {"user": "u1"}, "run_name": "pipeline"})
print("result:", result)

configured = pipeline.with_config(tags=["bound"])           # returns a new object; the original is untouched
print(type(pipeline).__name__, "->", type(configured).__name__, "| same object:", configured is pipeline)
```

Output:

```text
start pipeline           parent=-                  tags=['demo'] metadata={'user': 'u1'}
start clean              parent=pipeline           tags=['seq:step:1', 'demo'] metadata={'user': 'u1'}
start RunnableParallel<loud,plain> parent=pipeline           tags=['seq:step:2', 'demo'] metadata={'user': 'u1'}
start upper              parent=RunnableParallel<loud,plain> tags=['map:key:loud', 'demo'] metadata={'user': 'u1'}
start plain              parent=RunnableParallel<loud,plain> tags=['map:key:plain', 'demo'] metadata={'user': 'u1'}
result: {'loud': 'HI', 'plain': 'hi'}
RunnableSequence -> RunnableBinding | same object: False
```

The tags `demo` and the metadata `user` were given once and appear on every step, including the two inside the parallel branch. The framework added its own tags: `seq:step:1` and `seq:step:2` for the position in a sequence, and `map:key:loud` and `map:key:plain` for the branch of a dict. The `parent` column is the run tree of lesson 00 in its raw form: each step knows its parent's run id. A tracer, a logger or a metrics hook can be written once, as a callback, and applied to a whole pipeline without editing any step. And `with_config` returned a different type of object (`RunnableBinding`) and left `pipeline` as it was, which is the rule for every `with_*` method: do not expect them to change the object in place.

### Program 5: a boundary check for your own project

The standard library is enough to classify imports. The rules are the constructed team's convention from section 3.

```python
# boundary_lint.py - classify every LangChain-family import of a project by package, and flag the ones that break a layering rule. Standard library only.
import ast, tempfile
from pathlib import Path

LAYER = {"langchain_core": "core", "langchain": "main", "langgraph": "graph", "langsmith": "trace", "langchain_classic": "classic",
         "langchain_community": "community", "langchain_openai": "partner", "langchain_anthropic": "partner", "langchain_text_splitters": "splitters"}
RULES = {"domain": {"core"}, "app": {"core", "main", "graph", "trace", "splitters"}, "adapters": {"core", "partner", "community", "splitters"}}   # who may import what

def imports(path):
    for node in ast.walk(ast.parse(path.read_text())):
        if isinstance(node, ast.Import): yield from (a.name for a in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module: yield node.module

def lint(root):
    for f in sorted(Path(root).rglob("*.py")):
        zone = f.relative_to(root).parts[0]
        for mod in imports(f):
            layer = LAYER.get(mod.split(".")[0])
            if layer is None: continue
            verdict = "ok" if layer in RULES[zone] else "VIOLATION"
            print(f"{f.relative_to(root).as_posix():<26} imports {mod:<32} layer={layer:<9} {verdict}")

with tempfile.TemporaryDirectory() as tmp:                 # a constructed project: three zones, three files
    root = Path(tmp)
    for rel, body in {"domain/triage.py": "from langchain_core.runnables import Runnable\nfrom langchain_core.messages import HumanMessage\nimport langchain_openai\n",
                      "adapters/models.py": "from langchain_openai import ChatOpenAI\nfrom langchain_community.vectorstores import FAISS\n",
                      "app/main.py": "from langchain.agents import create_agent\nfrom langgraph.graph import StateGraph\nfrom langchain_classic.chains import LLMChain\n"}.items():
        (root / rel).parent.mkdir(parents=True, exist_ok=True); (root / rel).write_text(body)
    lint(root)
```

Output:

```text
adapters/models.py         imports langchain_openai                 layer=partner   ok
adapters/models.py         imports langchain_community.vectorstores layer=community ok
app/main.py                imports langchain.agents                 layer=main      ok
app/main.py                imports langgraph.graph                  layer=graph     ok
app/main.py                imports langchain_classic.chains         layer=classic   VIOLATION
domain/triage.py           imports langchain_core.runnables         layer=core      ok
domain/triage.py           imports langchain_core.messages          layer=core      ok
domain/triage.py           imports langchain_openai                 layer=partner   VIOLATION
```

The two violations are the two findings of section 3. The check reads the source and never imports it, so it runs in a pre-commit hook or a CI step without installing the family. Because the table `LAYER` is data, adding a package (a new partner) is one line.

---

## 5. Practical CLI Workflows: Sizes, Dry Runs and Provider Strings

**How big is each package, and how much of the environment is the family?** The program reads each distribution's file list and adds up file sizes on disk.

```python
# size.py - installed size on disk of each distribution in this environment (files listed in its RECORD), largest first.
from importlib.metadata import distributions
from pathlib import Path
rows = []
for d in distributions():
    size = sum(Path(d.locate_file(f)).stat().st_size for f in (d.files or []) if Path(d.locate_file(f)).is_file())
    rows.append((size, d.metadata["Name"], d.version))
rows.sort(reverse=True)
for size, name, ver in rows[:8]: print(f"{name:<28} {ver:<10} {size/1e6:7.1f} MB")
fam = [r for r in rows if r[1].startswith(("langchain", "langgraph", "langsmith"))]
print(f"\nthe LangChain family ({len(fam)} packages): {sum(r[0] for r in fam)/1e6:.1f} MB of {sum(r[0] for r in rows)/1e6:.1f} MB in {len(rows)} distributions")
for size, name, ver in sorted(fam, key=lambda r: r[1]): print(f"  {name:<28} {ver:<8} {size/1e6:6.1f} MB")
```

```text
openai                       3.76.1        11.0 MB
SQLAlchemy                   2.1.10         9.8 MB
pydantic_core                2.50.5         6.2 MB
langsmith                    0.18.3         5.4 MB
langchain-core               1.9.7          2.5 MB
langchain-classic            1.1.0          2.5 MB
tiktoken                     0.14.0         2.5 MB
pydantic                     2.14.4         2.0 MB

the LangChain family (12 packages): 14.5 MB of 57.8 MB in 50 distributions
  langchain                    1.7.1       0.7 MB
  langchain-classic            1.1.0       2.5 MB
  langchain-core               1.9.7       2.5 MB
  langchain-openai             1.8.11      0.7 MB
  langchain-protocol           0.0.22      0.0 MB
  langchain-text-splitters     1.2.0       0.1 MB
  langgraph                    1.3.6       1.2 MB
  langgraph-checkpoint         4.4.2       0.2 MB
  langgraph-checkpoint-sqlite  3.2.0       0.2 MB
  langgraph-prebuilt           1.2.0       0.2 MB
  langgraph-sdk                0.4.17      0.7 MB
  langsmith                    0.18.3      5.4 MB
```

This environment holds 50 distributions in 57.8 MB, of which the family is 14.5 MB, and the largest single item is the `openai` SDK at 11 MB. The largest member of the family is `langsmith`, the tracing client, at 5.4 MB. These are sizes of files on disk, not of a container image, and they do not include the Python interpreter. The previous version of this lesson claimed that the old monolith pushed images "past 1 GB"; this measurement is of the modern install, so it neither confirms nor refutes the old claim, and the lesson does not repeat it.

**What would adding `langchain-community` cost?** Ask the installer without installing:

```bash
uv pip install --dry-run langchain-community
```

```text
Resolved 49 packages in 1.02s
Would install 13 packages
 + aiohappyeyeballs==2.7.1
 + aiohttp==3.14.5
 + aiosignal==1.4.0
 + attrs==26.1.0
 + frozenlist==1.8.0
 + httpx-sse==0.4.3
 + langchain-community==0.4.2
 + multidict==7.3.0
 + numpy==2.5.5
 + propcache==0.5.4
 + pydantic-settings==2.16.4
 + python-dotenv==1.2.5
 + yarl==1.25.1
```

A dry run is the right tool before adding any package: it lists what would arrive (here 13 packages, including `numpy` and an HTTP client stack) and changes nothing. The integrations page of the documentation tells you to look for a dedicated `langchain-<provider>` partner package first; community is for the long tail without one.

**How does a provider string find its class?** `init_chat_model` takes `provider:model`, imports the partner package for that provider and builds its class. No call is made here, so no key is needed (the placeholder only satisfies the OpenAI client's constructor):

```python
# init_model.py - init_chat_model picks the partner package from the provider prefix. No call is made, so no key is needed.
import os, warnings; warnings.simplefilter("ignore")
os.environ["OPENAI_API_KEY"] = "sk-placeholder-this-is-not-a-key"
from langchain.chat_models import init_chat_model

m = init_chat_model("openai:some-model-name", base_url="http://127.0.0.1:9/v1", temperature=0)
print("openai    ->", type(m).__module__ + "." + type(m).__name__)
for spec in ["anthropic:some-model-name", "nonsense:some-model-name"]:
    try: init_chat_model(spec)
    except Exception as e: print(f"{spec.split(':')[0]:<9} -> {type(e).__name__}: {str(e).splitlines()[0][:110]}")
```

```text
openai    -> langchain_openai.chat_models.base.ChatOpenAI
anthropic -> ImportError: Initializing ChatAnthropic requires the langchain-anthropic package. Please install it with `pip install langc
nonsense  -> ValueError: Unable to infer model provider for model='nonsense:some-model-name'. Please specify 'model_provider' directly.
```

Both failures are informative. A missing partner package gives an `ImportError` that names the package to install, which matches the models page of the documentation (it lists `langchain[openai]`, `langchain[anthropic]`, `langchain[google-genai]` and others as the install commands). An unknown prefix gives a `ValueError` that tells you to pass `model_provider` yourself. This also shows why the family is split: `langchain` carries no provider code, and `init_chat_model` loads the one you use.

---

## 6. Going Deeper: Reading the Family Without Getting Lost

**Why the core is small and strict.** The pieces that everyone shares have to change slowly, because every partner package and every user program depends on them. That is the reason `langchain-core` has a version line of its own, with its own minimum Python version in the migration guide. A class in the core is a shared contract, and a change to it affects every package above it.

**Re-exports are a convenience with a cost.** Program 1 shows `langchain.messages.HumanMessage` and `langchain_core.messages.HumanMessage` as one class. Using the short path keeps agent code readable, since one import line covers messages, tools and models. The cost is that a file that imports from `langchain` pulls in the heavier top-level package (lesson 00: `create_agent` is the expensive import, not `import langchain`). In a library that other teams will install, import from `langchain_core` so that your package does not drag in LangGraph.

**Partner packages and the long tail.** The integration page says "Many providers have a dedicated `langchain-<provider>` package that implements one or more of LangChain's standard interfaces." Prefer these over `langchain-community`, which gathers integrations without a dedicated package. The practical difference this lesson measured is weight: the dry run shows that community brings its own dependency set. It did not read community's release policy, so it makes no claim about how it is maintained.

**Events versus callbacks.** The two ways of watching a run, callback handlers (Program 4) and `astream_events` (Program 2), see the same steps. A handler is called as the step runs and has access to the run ids; the event stream is a pull-style view over the same information, convenient inside an `async for`. Lesson 17 uses both. The practical advice is to choose a handler when the observer is a separate concern (logging, metrics) and the event stream when the observer is the caller (a UI that shows tokens as they arrive).

**Where LangGraph and `create_agent` fit.** The overview page says that LangChain's agents are built on LangGraph, and the dependency tree confirms it. In terms of this lesson's map: `create_agent` is a function in `langchain` that returns a compiled LangGraph graph, whose nodes are Runnables from the core calling a partner model. Lessons 10 to 16 take that apart. For now the useful thing is that a graph is "just" Runnables plus state, so everything you learn about Runnables, configs and callbacks carries over to graphs.

**What stays outside the family.** Vector databases, document stores and your own tools are not part of LangChain. The framework defines interfaces for them (retrievers, vector stores, tools) and partner packages implement them; the choice of store is still yours, and so is the correctness of what you put into it. Lesson 09 covers the interface.

---

## 7. Hands-On Lab: Map Your Own Imports

**Goal.** By the end you will have located every LangChain import of a program, shown the dependency direction with a run, and checked that configuration reaches a nested step.

**Setup.** The environment of section 4 (`uv pip install langchain langchain-core langgraph langchain-openai langchain-classic`). No key is needed.

### Step 1: locate your imports

Copy `where.py` and replace the list of names with the imports of a program of yours (or with five names from this lesson's examples). For each, record the package. Find one name whose import path suggests a different package from the one that ships it.

### Step 2: predict, then check, the dependency direction

Before you run `direction.py`, write down which of `openai`, `langgraph` and `langsmith` you expect `import langchain_core.tools` to load. Then run it with that statement.

### Step 3: break the boundary on purpose

Add a fourth file `domain/rules.py` to the constructed project of `boundary_lint.py` that imports `langgraph.graph`, and one more in `adapters/` that imports `langchain.agents`. Run the check and decide whether each finding is a bug in the project or a flaw in the rule.

### Step 4: watch a tag travel

Run `config.py`, then change `upper` to `upper.with_config(tags=["x"])` inside the dict and run it again.

### Change one thing and predict

In Step 4, **predict** the tag list that `upper` shows after the change.

<details>
<summary>Answer</summary>

The run on this machine printed `tags=['map:key:loud', 'demo', 'x']` for `upper`: the framework's `map:key:loud` tag first, then the tag from the config given at the top (`demo`), then the tag attached to the step itself (`x`). Tags from different places merge instead of replacing each other, and a step keeps the identity (`map:key:loud`) that the framework gave it.
</details>

### Stretch

Write a callback handler that records, for every step, its name and how long it took, and use it on `config.py`'s pipeline with a `time.sleep` added to one branch. Which branch is the slow one? Does the parent's time equal the sum of its children? No solution is given.

### What you should have noticed

The family is arranged around one small package that everything else points at, and you can verify that with a few commands instead of trusting a diagram. Import paths mislead about packaging (`langgraph.checkpoint.sqlite` ships separately) and about definitions (`langchain.messages` re-exports the core). The `Runnable` protocol is one set of entry points; the wrappers return new objects; and configuration given at the top reaches every step. A layering rule is easy to enforce when it is a table in a script.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A tutorial's import fails on your install.</b></summary>

**Situation.** You paste `from langchain.chains import LLMChain` from a tutorial and get `ModuleNotFoundError`.

**Question.** Is the install broken, and what do you do?

**Answer.** No. In the installed `langchain` 1.7.1 the legacy chains are not in `langchain`; they moved to `langchain-classic` (lesson 00). Check with `uv pip list`, then decide: either install `langchain-classic` and import from there if you must keep the old code, or replace the chain with `prompt | model` (lesson 05). Do not pin an older `langchain` just to make an old tutorial run unless that is a deliberate, recorded choice. A pass is an import that you can trace to a package listed in your lock file.
</details>

<details>
<summary><b>Checkpoint 2: The unit tests of the domain need a provider key.</b></summary>

**Situation.** A test of a pure triage rule fails in CI with an error about a missing provider package.

**Question.** What is wrong, and what is the check?

**Answer.** The domain module imports a partner class directly, which makes the rule depend on a provider. Run the boundary check of Program 5 (or a similar one in your repo) to find the import, change the function to take a `Runnable` as a parameter, and construct the real model in the adapter or the app. Test the rule with a scripted `RunnableLambda`, as this lesson does. A pass is a domain test that runs with the partner package uninstalled.
</details>

<details>
<summary><b>Checkpoint 3: A new dependency arrives with a package you did not ask for.</b></summary>

**Situation.** A pull request adds one LangChain integration, and the lock file grows by a dozen packages.

**Question.** How do you decide whether that is acceptable?

**Answer.** Reproduce the change with a dry run (`uv pip install --dry-run <package>`) and read the list: which packages are new, are any heavy (a numeric library, an HTTP client stack), do any overlap with what you already have? Then check whether a dedicated partner package exists for the integration, since that is the documented first choice. If the integration is needed only by one adapter, keep it in that adapter's dependency group so the rest of the service does not carry it. A pass is a review comment that names the packages added and the reason for each.
</details>

---

## Key takeaways

- **Which package is at the centre of the family?** `langchain-core`: messages, prompts, tools, callbacks and the `Runnable` protocol, with `pydantic` as the only other package its runnables and messages load.
- **Which direction do the dependencies run?** Towards the core: partner packages, `langgraph` and `langchain` all depend on `langchain-core`, and `langchain` 1.x also depends on `langgraph`.
- **Is `langchain.messages.HumanMessage` a different class from `langchain_core.messages.HumanMessage`?** No, it is a re-export of the core's class; check the defining module with `inspect.getmodule`.
- **What does every Runnable share?** `invoke`, `batch`, `stream` and their async versions, `astream_events`, composition with `|`, and wrappers (`with_config`, `with_retry`, `with_fallbacks`, `bind`) that return new objects.
- **What does a configuration given at the top reach?** Every nested step: tags and metadata appeared on each of five steps, and the framework added `seq:step:N` and `map:key:name` tags itself.
- **How does `init_chat_model` find a class?** From the `provider:model` prefix it imports the partner package; a missing package gives an `ImportError` naming it, an unknown prefix a `ValueError`.
- **Where did the old chains go?** To `langchain-classic`; `import langchain.chains` fails on `langchain` 1.7.1.
- **How do you keep provider code at the edge?** Type the domain against `Runnable` and messages, build partner classes in adapters, and check imports with a small AST script.

## Glossary: terms in one line

- **`langchain-core`**: the package of base interfaces: messages, prompts, tools, callbacks and the Runnable protocol.
- **partner package**: a `langchain-<provider>` package that implements the core's interfaces for one provider.
- **`langchain-community`**: a package of integrations that have no dedicated partner package; not a dependency of the core.
- **`langchain-classic`**: the package holding the legacy chains, retrievers and indexing API that left `langchain` in v1.
- **re-export**: a name importable from a module that does not define it; `langchain.messages.HumanMessage` is one.
- **`RunnableConfig`**: the dict of callbacks, tags, metadata and run name that is passed down through a pipeline.
- **`RunnableBinding`**: the object returned by `with_config`, `bind` and similar wrappers; a Runnable that adds fixed settings to another.
- **`RunnableSequence`**: the object created by `a | b`; it runs its steps in order and streams between them.
- **callback handler**: an object whose methods are called as steps start, stream and end.
- **composition root**: the one place in a program where concrete classes (the partner model) are chosen and passed in.

---

## Further Reading & Sources

All pages were opened for this lesson on 2026-12-28.

- [LangChain component architecture](https://docs.langchain.com/oss/python/langchain/component-architecture) - the components and the five layers, from input processing to orchestration.
- [Models (docs.langchain.com)](https://docs.langchain.com/oss/python/langchain/models) - `init_chat_model`, the `provider:model` string, install commands, invoke, stream (chunks "gathered into a full message via summation") and batch, usage metadata.
- [Integrations: providers overview](https://docs.langchain.com/oss/python/integrations/providers/overview) - "Many providers have a dedicated `langchain-<provider>` package that implements one or more of LangChain's standard interfaces."
- [`Runnable` reference](https://reference.langchain.com/python/langchain-core/runnables/base/Runnable) - "A unit of work that can be invoked, batched, streamed, transformed and composed."
- [LangChain v1 migration guide](https://docs.langchain.com/oss/python/migrate/langchain-v1) - what moved to `langchain-classic`, the Python minimums.
- [LangGraph overview](https://docs.langchain.com/oss/python/langgraph/overview) - the runtime that `langchain` agents are built on.
- Related lessons: [Why Frameworks Exist (and When to Skip Them)](../00-why-frameworks-exist/README.md) and [Building a ReAct Agent From Scratch](../../10-ai-agents/03-building-a-react-agent-from-scratch/README.md).

---

## Next

Continue to **[Models and Messages](../02-models-and-messages/README.md)** to build the messages, call a chat model through the common interface, read its token usage and stream its answer.
