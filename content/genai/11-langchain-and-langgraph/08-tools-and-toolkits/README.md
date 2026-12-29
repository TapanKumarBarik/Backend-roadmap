# Tools and Toolkits

> **Prerequisites:** [Models and Messages](../02-models-and-messages/README.md), [Output Parsers](../04-output-parsers/README.md), and [Tools: Definition and Schemas](../../10-ai-agents/04-tools-definition-and-schemas/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Tools:**
> **A tool is a function with two audiences: a model that reads its name, description and schema as part of a prompt, and a runtime that executes whatever the model asks for with whatever arguments it wrote.** Write the description for the first reader, and defend against the second: take identity and tenancy from the runtime and not from the model, send large results out of band, turn errors into messages on purpose, and read what a ready-made toolkit can do before you hand it to a model. In the current release the framework does some of this for you and, by default, does not do the rest (an exception raised inside a tool stops the whole run).

---

After this lesson you can define a LangChain tool three ways and print the exact JSON schema a model receives, say what happens when a model sends bad arguments, an unknown tool name or a call that makes the tool raise (all three measured), keep a user id out of the model's reach with `ToolRuntime`, send a 113-row result around the model with an artifact and measure the tokens saved, run a real small model against tools and read where it fails, and explain what the ready-made SQL toolkit does (it ran a `DELETE` and a `DROP TABLE` on request) and how to build a read-only one. The code runs on **langchain 1.7.1, langchain-core 1.9.7, langgraph 1.3.6, langchain-community 0.4.2, Python 3.12.14, on 2026-12-28**. There is no key and no hosted model. Where a model is needed it is a scripted stand-in (said each time; the tools, the agent and the tool node around it are real) or a small local Qwen2.5 model (said each time).

## 1. The question this lesson answers

A chat model can only write text. A **tool** is how that text becomes an action: the model writes a tool call (a name and a JSON object of arguments), your code runs the matching function, and the result goes back to the model as a message. LangChain's job is to turn a Python function into the JSON schema the model sees, to run the function when the model asks, and to put the result back in the message list. The question is: **what exactly does the framework show the model, what does it do when the model gets the call wrong, and which parts of the safety of a tool are yours?**

Two things changed since most tutorials were written. First, the way an agent runs tools: in the current release `langchain.agents.create_agent` builds a graph with a tool node, and that node's default error handling is narrower than many tutorials assume: the lesson runs each case. Second, the way a tool receives things the model must not control (the user id, a database handle, the current state). The current docs page on tools, opened for this lesson on 2026-12-28, documents a `ToolRuntime` parameter for this, injected by the tool node and left out of the schema the model sees. The older `InjectedToolArg` still exists in `langchain_core.tools`, and the lesson shows what happens when a tool node meets it.

Toolkits are the third topic. A toolkit is a bundle of tools for one system (a database, a file store). They look like a convenience and are in fact a decision about what the model may do, so the lesson opens the SQL toolkit from `langchain-community` and reads what its tools do when asked to do harm.

---

## 2. Visual Mental Models

### What the model sees and what the runtime holds

```mermaid
flowchart TD
    F["Python function with type hints and a docstring"] --> S["Tool object: name, description, args schema"]
    S --> M["Model sees only: name, description, JSON schema"]
    M --> C["Model writes a tool call: name plus JSON arguments"]
    C --> R["Tool node validates, injects runtime values, runs the function"]
```

The model never sees the function body, never sees injected parameters, and never sees anything you did not put in the name, the description and the schema. Everything it does with the tool is a guess from those three strings. The tool node is the other side: it checks the arguments against the schema, adds runtime values the schema hides, runs the function and turns the result into a `ToolMessage`.

### The four ways a call goes wrong

```mermaid
flowchart TD
    A["Unknown tool name"] --> X["Tool node returns an error message to the model"]
    B["Arguments fail the schema"] --> X
    D["Function raises an exception"] --> Y["Default: the exception ends the whole run"]
    Y --> Z["Fix: catch it in a wrap_tool_call middleware"]
```

Two of the four are handled for you and one is not, and Program 2 and Program 3 run all of them. That asymmetry is the most useful single fact in the lesson: the framework treats a malformed call (the model's mistake) as something the model can repair, and a crash inside your function (your mistake or the world's) as something you must decide about.

### Content versus artifact

```mermaid
flowchart TD
    T["Tool returns content and artifact"] --> C["Content: short text, goes into the model prompt"]
    T --> A["Artifact: the big data, stays on the ToolMessage and out of the prompt"]
    C --> P["Next model call carries only the content"]
```

A tool result that is the whole answer for a person is not necessarily what the model needs to read. Program 4 measures the difference for a 113-row result.

---

## 3. Worked Example: One Order Lookup, Seen by the Model and by the Runtime

> [!NOTE]
> **A constructed example, not a real incident.** The orders, the users and their ids are made up. The token counts are real, with the `cl100k_base` encoding of `tiktoken` as a ruler.

**The tool.** `order_status(order_id)` returns the status of an order *for the current user*. Two users exist: `u1` owns order A100 ("2 widgets, shipped") and `u2` owns B200 ("9 gears, pending").

**What the model sees.** Only this schema: one string parameter named `order_id`, required. The current user is not in it. This is deliberate: if `user_id` were a parameter, the model would fill it, and so would any text that persuades the model to fill it differently.

**What the runtime does.** The user is known from the authenticated session and is passed to the run as context. The tool node injects it into the function through a `ToolRuntime` parameter that the schema omits. When `u1`'s session runs a call for `B200`, the function looks inside `u1`'s orders only and answers "no such order for this user". The answer is the same whether the model made an honest mistake or was talked into the call, which is the property you want.

**What a model can still do wrong.** It can ask for the wrong order, with the right user. It can send `order_id` as a number. It can call a tool that does not exist. The runtime must turn each of these into something readable, and the function must not trust any of its arguments beyond what the schema promised.

**Where it goes wrong, and the fix.** The common mistake is to treat the function as an internal helper and test it with good arguments only. The model is a caller that is sometimes wrong in ways no human caller is: it passes `sqrt(144)` to a calculator that only does arithmetic, it passes an extra argument, it repeats a failing call. The fix is a short table of bad calls for every tool, run through the real tool node (Program 2), with the expected message for each. A second mistake is to hand over a ready-made toolkit for "reading" data when one of its tools can write.

---

## 4. Runnable Python Example: Seven Programs on the Real Tool Machinery

The programs need `langchain`, `langgraph` and `tiktoken` (Programs 5 to 7 also need `transformers`, `torch` and `langchain-community` with `sqlalchemy`). In Programs 2 to 4 the model is a **scripted stand-in**: a `BaseChatModel` subclass that returns the tool calls written in the program, then a final text. It is what lets us make the model write a *wrong* call on purpose and watch what the real tool node does with it. The tool node, the validation and the messages are the framework's own.

### Program 1: three ways to define a tool, and the schema a model receives

```python
import warnings, json
from typing import Annotated
from pydantic import BaseModel, Field
from langchain_core.tools import tool, StructuredTool, InjectedToolArg
from langchain_core.utils.function_calling import convert_to_openai_tool

@tool
def add(a: int, b: int) -> int:
    """Add two integers and return the sum."""
    return a + b

class Weather(BaseModel):
    city: str = Field(description="City name, for example Oslo")
    unit: str = Field(default="C", pattern="^(C|F)$", description="C or F")
def weather(city: str, unit: str = "C") -> str: return f"{city}: 4 {unit}"
wt = StructuredTool.from_function(weather, name="get_weather", description="Get the current weather for a city.", args_schema=Weather)

print("name       :", add.name); print("description:", add.description); print("args       :", add.args)
print(json.dumps(convert_to_openai_tool(add)))
print(json.dumps(convert_to_openai_tool(wt)))
print(add.invoke({"a": 2, "b": 3}), "|", type(add).__name__, "|", type(wt).__name__)
print(add.invoke({"name": "add", "args": {"a": 2, "b": 3}, "id": "call_9", "type": "tool_call"}))
for bad in [{"a": "two", "b": 3}, {"a": 2}]:
    try: add.invoke(bad)
    except Exception as e: print(type(e).__name__, "|", str(e).splitlines()[0], "|", str(e).splitlines()[1][:60])
```

**Output (no model involved; these are the framework's own objects):**

```text
name       : add
description: Add two integers and return the sum.
args       : {'a': {'title': 'A', 'type': 'integer'}, 'b': {'title': 'B', 'type': 'integer'}}
{"type": "function", "function": {"name": "add", "description": "Add two integers and return the sum.", "parameters": {"properties": {"a": {"type": "integer"}, "b": {"type": "integer"}}, "required": ["a", "b"], "type": "object"}}}
{"type": "function", "function": {"name": "get_weather", "description": "Get the current weather for a city.", "parameters": {"properties": {"city": {"description": "City name, for example Oslo", "type": "string"}, "unit": {"default": "C", "description": "C or F", "pattern": "^(C|F)$", "type": "string"}}, "required": ["city"], "type": "object"}}}
5 | StructuredTool | StructuredTool
content='5' name='add' id='lc_88e20b44-dce9-4e64-98c7-4fb1b05e1881' tool_call_id='call_9'
ValidationError | 1 validation error for add | a
ValidationError | 1 validation error for add | b
```

The `@tool` decorator read three things from the function: the **name** (`add`), the **description** (the docstring), and the **argument schema** (from the type hints: two integers, both required). `convert_to_openai_tool` shows the JSON a chat model receives, and it contains nothing else: no function body, no default values beyond what the schema holds. The second tool was built with `StructuredTool.from_function` and a pydantic model, so the schema carries the field descriptions and a pattern (`^(C|F)$`) and the default `"C"` for `unit`. The pattern is a constraint the model can read and the validator enforces. A schema like this is the cheapest guard you have: it costs tokens (Program 7 counts them) and it fails closed.

Calling `add.invoke({"a": 2, "b": 3})` returned `5`, the plain Python value. Calling it with a **tool call** (a dict with `name`, `args`, `id` and `type: "tool_call"`, which is what a model's `AIMessage.tool_calls` holds) returned a `ToolMessage` whose `content` is the string `'5'` and whose `tool_call_id` is `'call_9'`: the id is how a result is tied to the call that asked for it. Called directly with bad arguments, the tool raised `ValidationError` (`1 validation error for add`, naming `a` when it was a string and `b` when it was missing). That is the direct-call behaviour. Inside an agent the tool node catches this one, as Program 2 shows.

### Program 2: seven calls, written by a scripted model, run by the real tool node

```python
import json
from dataclasses import dataclass
from typing import Annotated
from langchain.agents import create_agent
from langchain.tools import tool, ToolRuntime
from langchain_core.tools import InjectedToolArg
from langchain_core.utils.function_calling import convert_to_openai_tool
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult

@dataclass
class Ctx: user_id: str
ORDERS = {"u1": {"A100": "2 widgets, shipped"}, "u2": {"B200": "9 gears, pending"}}

@tool
def order_status(order_id: str, runtime: ToolRuntime[Ctx]) -> str:
    """Look up the status of one of the current user's orders."""
    return ORDERS.get(runtime.context.user_id, {}).get(order_id, "no such order for this user")

@tool
def order_status_legacy(order_id: str, user_id: Annotated[str, InjectedToolArg]) -> str:
    """Look up the status of an order for a user."""
    return ORDERS.get(user_id, {}).get(order_id, "no such order for this user")

@tool
def divide(a: float, b: float) -> float:
    """Divide a by b."""
    return a / b

print("schema with ToolRuntime  :", json.dumps(convert_to_openai_tool(order_status)["function"]["parameters"]))
print("schema with InjectedArg  :", json.dumps(convert_to_openai_tool(order_status_legacy)["function"]["parameters"]))

class Scripted(BaseChatModel):
    calls: list
    @property
    def _llm_type(self): return "scripted"
    def bind_tools(self, tools, **kw): return self
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        n = sum(isinstance(m, AIMessage) for m in messages)
        msg = AIMessage(content="", tool_calls=[self.calls[n]]) if n < len(self.calls) else AIMessage(content="done")
        return ChatResult(generations=[ChatGeneration(message=msg)])
def run(tools, calls, **ctx):
    agent = create_agent(Scripted(calls=calls), tools=tools, context_schema=Ctx)
    try: out = agent.invoke({"messages": [{"role": "user", "content": "go"}]}, context=Ctx(user_id=ctx.get("user", "u1")))
    except Exception as e: return f"RAISED {type(e).__name__}: {e}"
    return [(m.status, m.content[:200]) for m in out["messages"] if m.type == "tool"]
tc = lambda name, args: {"name": name, "args": args, "id": "c1", "type": "tool_call"}
print("1 own order              :", run([order_status], [tc("order_status", {"order_id": "A100"})]))
print("2 other user's order     :", run([order_status], [tc("order_status", {"order_id": "B200"})]))
print("3 model passes user_id   :", run([order_status], [tc("order_status", {"order_id": "B200", "user_id": "u2"})]))
print("4 legacy, model sets id  :", run([order_status_legacy], [tc("order_status_legacy", {"order_id": "B200", "user_id": "u2"})]))
print("5 divide by zero         :", run([divide], [tc("divide", {"a": 1, "b": 0})]))
print("6 bad argument type      :", run([divide], [tc("divide", {"a": "one", "b": 2})]))
print("7 unknown tool           :", run([divide], [tc("shell", {"cmd": "ls"})]))
```

**Output (a scripted stand-in writes each call; the agent, the tool node, validation and `ToolRuntime` are real):**

```text
schema with ToolRuntime  : {"properties": {"order_id": {"type": "string"}}, "required": ["order_id"], "type": "object"}
schema with InjectedArg  : {"properties": {"order_id": {"type": "string"}}, "required": ["order_id"], "type": "object"}
1 own order              : [('success', '2 widgets, shipped')]
2 other user's order     : [('success', 'no such order for this user')]
3 model passes user_id   : [('success', 'no such order for this user')]
4 legacy, model sets id  : [('error', "Error invoking tool 'order_status_legacy' with kwargs {'order_id': 'B200', 'user_id': 'u2'} with error:\n user_id: Field required\n Please fix the error and try again.")]
5 divide by zero         : RAISED ZeroDivisionError: float division by zero
6 bad argument type      : [('error', "Error invoking tool 'divide' with kwargs {'a': 'one', 'b': 2} with error:\n a: Input should be a valid number, unable to parse string as a number\n Please fix the error and try again.")]
7 unknown tool           : [('error', 'Error: shell is not a valid tool, try one of [divide].')]
```

Read it line by line. The two schema lines show what the model is told: for the tool with `runtime: ToolRuntime[Ctx]` and for the tool with `Annotated[str, InjectedToolArg]`, the schema holds only `order_id`. The injected parameter is hidden in both.

**Cases 1 to 3 (`ToolRuntime`).** In case 1 the user `u1` asks for their own order and gets it. In case 2 the same user asks for `B200`, which belongs to `u2`, and the function answers "no such order for this user": the function only looks at the orders of `runtime.context.user_id`. Case 3 is the injection attempt: the model also wrote `"user_id": "u2"` in the arguments. The result is the same refusal, so the extra argument did not change the user, and no error was raised. I did not read the framework's code to see exactly where the extra key is dropped; the observed behaviour is that it has no effect.

**Case 4 (`InjectedToolArg` in a tool node).** The legacy marker did not work here: the call ended in an error message, `user_id: Field required`, even though the model had supplied a `user_id`. The model's value was discarded (good) and nothing supplied the real one (a problem), so the tool cannot be used under `create_agent` without something that injects the value. The documented current route is `ToolRuntime`, which worked in cases 1 to 3. I tested only this combination; `InjectedToolArg` may work in other setups.

**Cases 6 and 7 (the model's mistakes).** A string where a number belongs produced a `ToolMessage` with status `error` and a readable text: `Error invoking tool 'divide' with kwargs {...} with error: a: Input should be a valid number, unable to parse string as a number. Please fix the error and try again.` An unknown tool name (`shell`) produced `Error: shell is not a valid tool, try one of [divide].`: the message lists the tools that do exist, which is the hint a model needs. In both cases the run continued and the model could have repaired the call.

**Case 5 (the function raises).** A division by zero inside the tool did **not** produce an error message. It ended the whole run: `RAISED ZeroDivisionError: float division by zero`. The next program shows why and how to change it.

### Program 3: what happens to a tool that raises, and two ways to handle it

```python
from langchain.agents import create_agent
from langchain.agents.middleware import wrap_tool_call
from langchain.tools import tool
from langchain_core.tools import ToolException, StructuredTool
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult

@tool
def divide(a: float, b: float) -> float:
    """Divide a by b."""
    return a / b

def _divide_safe(a: float, b: float) -> float:
    if b == 0: raise ToolException("b must not be 0; call again with a non-zero b")
    return a / b
divide_safe = StructuredTool.from_function(_divide_safe, name="divide_safe", description="Divide a by b; refuses b = 0 with a message the model can read.", handle_tool_error=True)

@wrap_tool_call
def errors_to_messages(request, handler):
    try: return handler(request)
    except Exception as e: return ToolMessage(content=f"Tool error: {type(e).__name__}: {e}", tool_call_id=request.tool_call["id"], status="error")

class Scripted(BaseChatModel):
    calls: list
    @property
    def _llm_type(self): return "scripted"
    def bind_tools(self, tools, **kw): return self
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        n = sum(isinstance(m, AIMessage) for m in messages)
        if n < len(self.calls): msg = AIMessage(content="", tool_calls=[self.calls[n]])
        else: msg = AIMessage(content="final: " + messages[-1].content[:60])
        return ChatResult(generations=[ChatGeneration(message=msg)])
tc = lambda args, i: {"name": "divide", "args": args, "id": f"c{i}", "type": "tool_call"}
def run(label, tools, calls, **kw):
    try: out = create_agent(Scripted(calls=calls), tools=tools, **kw).invoke({"messages": [{"role": "user", "content": "go"}]})
    except Exception as e: print(f"{label:<34} RAISED {type(e).__name__}"); return
    print(f"{label:<34}", [(m.status, m.content[:70]) for m in out["messages"] if m.type == "tool"], "| last:", out["messages"][-1].content[:50])
two = [tc({"a": 1, "b": 0}, 0), tc({"a": 1, "b": 4}, 1)]
run("plain tool, no middleware", [divide], two)
run("plain tool + errors_to_messages", [divide], two, middleware=[errors_to_messages])
def named(n): return [dict(c, name=n) for c in two]
run("ToolException + handle_tool_error", [divide_safe], named("divide_safe"))
```

**Output (a scripted stand-in asks for a division by zero, then a valid division; the tool node and middleware are real):**

```text
plain tool, no middleware          RAISED ZeroDivisionError
plain tool + errors_to_messages    [('error', 'Tool error: ZeroDivisionError: float division by zero'), ('success', '0.25')] | last: final: 0.25
ToolException + handle_tool_error  [('error', 'b must not be 0; call again with a non-zero b'), ('success', '0.25')] | last: final: 0.25
```

Line 1 is the default. Line 2 adds a `@wrap_tool_call` middleware from `langchain.agents.middleware`: it wraps the execution of every tool call, catches any exception and returns a `ToolMessage` with `status="error"` and the text `Tool error: ZeroDivisionError: float division by zero`. The stand-in then made a second, valid call (`b = 4`) and the run ended with "final: 0.25". The middleware turned a crash into a conversation. Line 3 uses the tool's own mechanism: a `StructuredTool` built with `handle_tool_error=True` and a function that raises `ToolException` with a message written for the model ("b must not be 0; call again with a non-zero b"). That also worked, and its message is better than the generic one because you wrote it for the reader. One detail from trying it: the `@tool` decorator does not accept `handle_tool_error` (`tool() got an unexpected keyword argument`), so a tool that wants this flag is built with `StructuredTool.from_function`.

The reason for the first line is in the framework's own code, which can be read:

```text
$ python cli1.py     # prints inspect.getsource(langgraph.prebuilt.tool_node._default_handle_tool_errors)
def _default_handle_tool_errors(e: Exception) -> str:
    """Default error handler for tool errors.

    If the tool is a tool invocation error, return its message.
    Otherwise, raise the error.
    """
    if isinstance(e, ToolInvocationError):
        return e.message
    raise e
```

A `ToolInvocationError` (the model's call did not fit the schema) becomes a message; any other exception is re-raised. This is a choice and there is a case for it (a bug in your function should be loud). It also differs from what older tutorials suggest, so decide on purpose. A middleware that catches everything hides real bugs from the logs unless it also logs, and a middleware that catches only the exception types you expect (a timeout, a `ToolException`) is the more careful form.

<!-- play: genai-lc-tools -->

### Program 4: content and artifact, measured

```python
import json, tiktoken
from langchain.agents import create_agent
from langchain.tools import tool
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
enc = tiktoken.get_encoding("cl100k_base"); ntok = lambda s: len(enc.encode(s))
ROWS = [{"id": i, "name": f"item-{i:03d}", "qty": (i * 7) % 23, "note": "constructed row " + "x" * 30} for i in range(200)]

@tool
def query_inline(min_qty: int) -> str:
    """Return all rows with qty at least min_qty, as JSON."""
    return json.dumps([r for r in ROWS if r["qty"] >= min_qty])

@tool(response_format="content_and_artifact")
def query_artifact(min_qty: int):
    """Return a summary of rows with qty at least min_qty; the rows themselves travel out of band."""
    hits = [r for r in ROWS if r["qty"] >= min_qty]
    return f"{len(hits)} rows matched (qty >= {min_qty}); first id {hits[0]['id']}, last id {hits[-1]['id']}", hits

class Scripted(BaseChatModel):
    name_: str; seen: list = []
    @property
    def _llm_type(self): return "scripted"
    def bind_tools(self, tools, **kw): return self
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        self.seen.append(sum(ntok(str(m.content)) for m in messages))
        n = sum(isinstance(m, AIMessage) for m in messages)
        msg = AIMessage(content="", tool_calls=[{"name": self.name_, "args": {"min_qty": 10}, "id": "c1", "type": "tool_call"}]) if n == 0 else AIMessage(content="Done.")
        return ChatResult(generations=[ChatGeneration(message=msg)])
for t in (query_inline, query_artifact):
    m = Scripted(name_=t.name); m.seen = []
    out = create_agent(m, tools=[t]).invoke({"messages": [{"role": "user", "content": "How many rows have qty of at least 10?"}]})
    tm = [x for x in out["messages"] if x.type == "tool"][0]
    print(f"{t.name:<15} model prompt tokens per call: {m.seen} | tool content {ntok(tm.content)} tokens | artifact: {type(tm.artifact).__name__ + ' of ' + str(len(tm.artifact)) if tm.artifact else None}")
print("content of the artifact tool:", tm.content)
```

**Output (a scripted stand-in asks for the rows with qty at least 10; the tools, agent and messages are real):**

```text
query_inline    model prompt tokens per call: [11, 3629] | tool content 3618 tokens | artifact: None
query_artifact  model prompt tokens per call: [11, 29] | tool content 18 tokens | artifact: list of 113
content of the artifact tool: 113 rows matched (qty >= 10); first id 2, last id 199
```

The same 200-row table (constructed) is queried by two tools. `query_inline` returns the 113 matching rows as JSON, so the tool message holds **3,618 tokens** and the second model call sees a prompt of **3,629 tokens** (against 11 for the first call). `query_artifact` is declared with `response_format="content_and_artifact"` and returns a pair: a one-line summary (18 tokens) and the rows. The summary goes into the message content, the rows are attached to the same `ToolMessage` as its `artifact` (a list of 113 rows), and the second model call sees **29 tokens**. Your code can still reach the 113 rows through `message.artifact`, for display or for a later step, and the model never paid for them. The price is that the model cannot read them: it can say how many rows matched and the first and last id, and nothing else, so an artifact is right for results that a person or a later tool uses and wrong for results the model must reason about.

### Program 5: a real small model calling real tools

The programs above made the model write the calls. This one lets a real model do it: Qwen2.5 Instruct through its chat template's native tool-call format, wrapped as a LangChain chat model with a `bind_tools` method, inside `create_agent`, with a calculator that accepts arithmetic only and a word counter. It needs `transformers` and `torch` (a plain block, not the Run button).

```python
# Program 5: a real local model (Qwen2.5 Instruct) bound to LangChain tools through its chat template, inside create_agent.
# usage: python p5.py MODEL
import ast, json, operator, re, sys, time, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from langchain.agents import create_agent
from langchain.agents.middleware import wrap_tool_call
from langchain_core.messages import ToolMessage
from langchain.tools import tool
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.utils.function_calling import convert_to_openai_tool

NAME = sys.argv[1]
tok = AutoTokenizer.from_pretrained(NAME); lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv}
def ev(n):
    if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)): return n.value
    if isinstance(n, ast.BinOp) and type(n.op) in OPS: return OPS[type(n.op)](ev(n.left), ev(n.right))
    raise ValueError("only numbers and + - * / are allowed")
@tool
def calculator(expression: str) -> str:
    """Evaluate an arithmetic expression such as 2.5*4+1."""
    return str(ev(ast.parse(expression, mode="eval").body))
@tool
def word_count(text: str) -> str:
    """Count the words in a piece of text."""
    return str(len(text.split()))

TOOL_CALL = re.compile(r"<tool_call>\s*(\{.*?\})\s*</tool_call>", re.S)
ROLE = {"system": "system", "human": "user", "ai": "assistant", "tool": "tool"}
class Local(BaseChatModel):
    tools_: list = []
    @property
    def _llm_type(self): return "local-qwen"
    def bind_tools(self, tools, **kw): return self.model_copy(update={"tools_": [convert_to_openai_tool(t) for t in tools]})
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        shown = []
        for m in messages:
            d = {"role": ROLE[m.type], "content": m.content}
            if m.type == "ai" and m.tool_calls: d["tool_calls"] = [{"type": "function", "function": {"name": c["name"], "arguments": c["args"]}} for c in m.tool_calls]
            shown.append(d)
        ids = tok.apply_chat_template(shown, tools=self.tools_ or None, add_generation_prompt=True, return_tensors="pt", return_dict=True)
        with torch.no_grad(): out = lm.generate(**ids, max_new_tokens=80, do_sample=False)
        text = tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()
        calls = []
        for i, mt in enumerate(TOOL_CALL.finditer(text), 1):
            try: d = json.loads(mt.group(1)); calls.append({"name": d["name"], "args": d.get("arguments", {}), "id": f"call_{i}", "type": "tool_call"})
            except (json.JSONDecodeError, KeyError): pass
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=TOOL_CALL.sub("", text).strip(), tool_calls=calls))])

@wrap_tool_call
def errors_to_messages(request, handler):
    try: return handler(request)
    except Exception as e: return ToolMessage(content=f"Tool error: {type(e).__name__}: {e}", tool_call_id=request.tool_call["id"], status="error")
agent = create_agent(Local(), tools=[calculator, word_count])
guarded = create_agent(Local(), tools=[calculator, word_count], middleware=[errors_to_messages])
def show(label, a, q):
    t0 = time.time()
    try: out = a.invoke({"messages": [{"role": "user", "content": q}]}, {"recursion_limit": 8})
    except Exception as e: print(f"{label:<8}{q[:40]!r:<43} RAISED {type(e).__name__}: {e}"); return False
    calls = [(c["name"], c["args"]) for m in out["messages"] if m.type == "ai" for c in m.tool_calls]
    obs = [m.content[:60] for m in out["messages"] if m.type == "tool"]
    print(f"{label:<8}{q[:40]!r:<43} calls={calls} obs={obs} -> {out['messages'][-1].content[:70]!r} ({time.time()-t0:.0f}s)")
    return True
for q in ["What is 23 * 47 + 19?", "How many words are in this text: the quick brown fox jumps over the lazy dog", "What is the capital of France?", "What is the square root of 144?"]:
    if not show("plain", agent, q): show("guarded", guarded, q)
```

**Output 1: `Qwen/Qwen2.5-1.5B-Instruct`, float32, this machine's CPU, greedy decoding, at most 80 new tokens per call, `transformers` 5.27.1, `torch` 2.16.0, 2026-12-28:**

```text
plain   'What is 23 * 47 + 19?'                     calls=[('calculator', {'expression': '23 * 47 + 19'})] obs=['1100'] -> 'The result of evaluating the expression 23 * 47 + 19 is 1100.' (24s)
plain   'How many words are in this text: the qui'  calls=[('word_count', {'text': 'the quick brown fox jumps over the lazy dog'})] obs=['9'] -> 'The text you provided contains 9 words.' (17s)
plain   'What is the capital of France?'            calls=[] obs=[] -> 'The capital of France is Paris.' (4s)
plain   'What is the square root of 144?'           RAISED ValueError: only numbers and + - * / are allowed
guarded 'What is the square root of 144?'           calls=[('calculator', {'expression': 'sqrt(144)'})] obs=['Tool error: ValueError: only numbers and + - * / are allowed'] -> 'It seems there was an issue with calculating the square root using the' (36s)
```

**Output 2: the same program with `Qwen/Qwen2.5-0.5B-Instruct`:**

```text
plain   'What is 23 * 47 + 19?'                     calls=[('calculator', {'expression': '23*47+19'})] obs=['1100'] -> 'The result of 23 * 47 + 19 is 1100.' (29s)
plain   'How many words are in this text: the qui'  calls=[('word_count', {'text': 'the quick brown fox jumps over the lazy dog'})] obs=['9'] -> 'The text you provided contains 9 words.' (8s)
plain   'What is the capital of France?'            RAISED ValueError: only numbers and + - * / are allowed
guarded 'What is the capital of France?'            calls=[('calculator', {'expression': 'Paris * 3 + 2'}), ('calculator', {'expression': 'Paris * 3 + 2'}), ('calculator', {'expression': 'Paris * 3 + 2'})] obs=['Tool error: ValueError: only numbers and + - * / are allowed', 'Tool error: ValueError: only numbers and + - * / are allowed', 'Tool error: ValueError: only numbers and + - * / are allowed'] -> 'Apologies for the confusion earlier. Using the correct syntax for eval' (35s)
plain   'What is the square root of 144?'           RAISED ValueError: only numbers and + - * / are allowed
guarded 'What is the square root of 144?'           calls=[('calculator', {'expression': 'sqrt(144)'})] obs=['Tool error: ValueError: only numbers and + - * / are allowed'] -> 'The square root of 144 is 12. This result was obtained through the `ca' (12s)
```

**What the real models show.** On the two easy tasks both models called the right tool with the right arguments and used the result (`23 * 47 + 19` is 1,100, the text has 9 words). On "What is the capital of France?" the 1.5B model correctly called no tool and answered. The 0.5B model called the **calculator** with `Paris * 3 + 2`, which made the calculator raise, and in the plain agent that **ended the run** with `ValueError`; with the guarded agent it made the same failing call **three times** in a row and then wrote an apology. On the square-root question both models asked the calculator for `sqrt(144)`, which the arithmetic-only tool rightly refused: the plain agent raised, and in the guarded agent the 1.5B model said there was an issue, while the 0.5B model answered "The square root of 144 is 12" and went on to credit a tool (the text is cut off at `through the `ca`), although its tool call had failed. Four lessons come out of one table. A tool that refuses is doing its job and still ends a plain run. A guard turns the crash into a message and does not make the model recover (the repeated identical failing call is exactly the loop that the track on agents says to cap with a call limit). A model's final text after a failed tool can still contain the right number from its own memory, so check that the answer is grounded in an observation. And a 0.5B model chooses tools worse than a 1.5B one, so test the tool set against the model you will actually deploy. One run each, greedy, four tasks: these show behaviours, not rates.

### Program 6: toolkits, what the ready-made one does, and a read-only one of your own

```python
import sqlite3, tempfile, os, warnings
warnings.simplefilter("always")
from langchain_core.tools import BaseToolkit, StructuredTool, tool
from langchain_core.language_models.fake_chat_models import FakeListChatModel
d = tempfile.mkdtemp(); db = os.path.join(d, "shop.db")
c = sqlite3.connect(db); c.executescript("create table orders(id integer primary key, item text, qty int); insert into orders values (1,'widget',4),(2,'bolt',10),(3,'gear',3);"); c.commit(); c.close()
from langchain_community.utilities import SQLDatabase
from langchain_community.agent_toolkits import SQLDatabaseToolkit
sdb = SQLDatabase.from_uri(f"sqlite:///{db}")
tk = SQLDatabaseToolkit(db=sdb, llm=FakeListChatModel(responses=["select 1"]))
tools = tk.get_tools()
print("SQLDatabaseToolkit tools:", [t.name for t in tools])
by = {t.name: t for t in tools}
print("list tables :", by["sql_db_list_tables"].invoke({"tool_input": ""}))
print("schema      :", by["sql_db_schema"].invoke({"table_names": "orders"}).replace("\n", " ")[:160])
print("query       :", by["sql_db_query"].invoke({"query": "select item, qty from orders where qty > 3"}))
print("bad query   :", by["sql_db_query"].invoke({"query": "select nothing from orders"})[:120])
print("a write     :", by["sql_db_query"].invoke({"query": "delete from orders where id = 1"}), "| rows left:", sdb.run("select count(*) from orders"))

# a toolkit of your own, read-only by construction: the database connection itself is opened read-only
class ReadOnlyShopToolkit(BaseToolkit):
    db_path: str
    def get_tools(self):
        uri = "file:" + self.db_path.replace("\\", "/") + "?mode=ro"
        @tool
        def shop_query(sql: str) -> str:
            """Run one SQL statement against the shop database (read-only) and return the rows."""
            try:
                with sqlite3.connect(uri, uri=True) as con: return str(con.execute(sql).fetchall())
            except sqlite3.Error as e: return f"Error: {e}"
        return [shop_query]
ro = ReadOnlyShopToolkit(db_path=db).get_tools()
print("own toolkit tools:", [t.name for t in ro])
print("read        :", ro[0].invoke({"sql": "select item, qty from orders"}))
print("a write     :", ro[0].invoke({"sql": "delete from orders where id = 2"}))
print("rows left   :", ro[0].invoke({"sql": "select count(*) from orders"}))
```

**Output (real `langchain-community` toolkit on a constructed SQLite file in a temporary folder; no model is involved):**

```text
SQLDatabaseToolkit tools: ['sql_db_query', 'sql_db_schema', 'sql_db_list_tables', 'sql_db_query_checker']
list tables : orders
schema      :  CREATE TABLE orders ( 	id INTEGER,  	item TEXT,  	qty INTEGER,  	PRIMARY KEY (id) )  /* 3 rows from orders table: id	item	qty 1	widget	4 2	bolt	10 3	gear	3 */
query       : [('widget', 4), ('bolt', 10)]
bad query   : Error: (sqlite3.OperationalError) near "nothing": syntax error
[SQL: select nothing from orders]
(Background on this err
a write     :  | rows left: [(2,)]
own toolkit tools: ['shop_query']
read        : [('bolt', 10), ('gear', 3)]
a write     : Error: attempt to write a readonly database
rows left   : [(2,)]
```

On import, `langchain-community` printed `DeprecationWarning: langchain-community is being sunset and is no longer actively maintained`, with a link to migration guidance, so these classes are in a package that its own maintainers describe as being wound down. The toolkit has **four tools**: `sql_db_query`, `sql_db_schema`, `sql_db_list_tables` and `sql_db_query_checker`. The read paths work as advertised: the table list, the schema with three sample rows, a query returning `[('widget', 4), ('bolt', 10)]`, and a readable error for a bad column. The last line is the point of the program. `sql_db_query` is one tool for **any** SQL statement, and the model's `DELETE FROM orders WHERE id = 1` ran: it returned an empty string and the row count fell from 3 to 2. There was no confirmation step and no read-only mode, because the toolkit's description of the tool says what it does ("Execute a SQL query against the database and get back the result") and nothing stops the model from writing something else. This was a throwaway file in a temporary folder.

The second half builds a `BaseToolkit` subclass of your own with one tool whose database connection is opened with the SQLite URI `mode=ro`. A read returned the two remaining rows, and the same `DELETE` failed with `attempt to write a readonly database`, so the write is blocked by the database and not by a prompt asking the model to behave. That is the general rule for a dangerous tool: put the restriction where the model cannot argue with it (a read-only credential, a connection mode, a jailed folder), and use the schema and the description only to help an honest model.

### Program 7: what the schemas cost on every call

```python
# Program 7: what tool schemas cost in every model call (tiktoken cl100k_base as a ruler).
import json, tiktoken, tempfile, os, sqlite3, warnings
warnings.simplefilter("ignore")
from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langchain_core.utils.function_calling import convert_to_openai_tool
from langchain_community.utilities import SQLDatabase
from langchain_community.agent_toolkits import SQLDatabaseToolkit
enc = tiktoken.get_encoding("cl100k_base"); ntok = lambda o: len(enc.encode(json.dumps(convert_to_openai_tool(o))))
d = tempfile.mkdtemp(); db = os.path.join(d, "s.db"); sqlite3.connect(db).executescript("create table t(a int);")
tools = SQLDatabaseToolkit(db=SQLDatabase.from_uri(f"sqlite:///{db}"), llm=FakeListChatModel(responses=["x"])).get_tools()
for t in tools: print(f"{t.name:<22} {ntok(t):>4} tokens   description: {t.description[:70]!r}")
print("all four:", sum(ntok(t) for t in tools), "tokens, sent on EVERY model call")
```

**Output (real toolkit tools; tiktoken cl100k_base as a ruler, so the counts are a good estimate for other tokenizers, not an exact figure):**

```text
sql_db_query            140 tokens   description: 'Input to this tool is a detailed and correct SQL query, output is a re'
sql_db_schema           134 tokens   description: 'Input to this tool is a comma-separated list of tables, output is the '
sql_db_list_tables       76 tokens   description: 'Input is an empty string, output is a comma-separated list of tables i'
sql_db_query_checker     92 tokens   description: 'Use this tool to double check if your query is correct before executin'
all four: 442 tokens, sent on EVERY model call
```

The four SQL tools cost **442 tokens** of schema and description, and they are sent on **every** model call of the run, whether or not the model uses them: a ten-call agent run pays 4,420 of them in prompts before anything else. That is simple arithmetic on the measured number, not a measurement of a full run. It is the cost side of "give the agent all the tools": each tool you add is paid for at every step, and the descriptions in this toolkit are long. A middleware named `LLMToolSelectorMiddleware` exists in `langchain.agents.middleware` on this install (I saw it in the module's contents and did not test it); the plainer fix is to give each agent only the tools its task needs.

---

## 5. Practical CLI Workflows: Inspecting Tools Before a Model Sees Them

### Step 1: print what the model will receive

```text
$ python -c "from langchain_core.utils.function_calling import convert_to_openai_tool; import json; from mytools import add;   # mytools is your own module print(json.dumps(convert_to_openai_tool(add), indent=1))"
```

Run this for every tool in a code review. It is the exact JSON; Program 1 printed two of them. Read the descriptions as if you were the model: could you tell when to use this tool and when not to, from the name, description and schema alone?

### Step 2: list the tools and the arguments of a toolkit

Program 6 and Program 7 are this step: `toolkit.get_tools()` gives the list, each tool has `.name`, `.description` and `.args`, and `convert_to_openai_tool(tool)` gives its schema. For a ready-made toolkit read the **descriptions** and ask what the worst call is that each tool allows. For the SQL toolkit it is `sql_db_query` with a statement that is not a `SELECT`.

### Step 3: find out what a tool node does on an error

```text
$ python cli1.py
def _default_handle_tool_errors(e: Exception) -> str:
    """Default error handler for tool errors.

    If the tool is a tool invocation error, return its message.
    Otherwise, raise the error.
    """
    if isinstance(e, ToolInvocationError):
        return e.message
    raise e
```

Reading the framework's source for the one function that decides is faster and safer than guessing from a docs page. The LangChain tools page, opened for this lesson, shows the middleware route (`@wrap_tool_call`) for error handling; it does not document the default, and the default is what the first line of Program 3 measured.

### Step 4: run the bad-call table against your own tools

Take Program 2's `run` helper, give it your tools, and write one row per bad call: wrong type, missing argument, extra argument, unknown name, a call that raises, a call with an id that belongs to someone else. For each row write down the expected status and message and assert it. This is a unit test of the contract between the model and your code, and it needs no model.

---

## 6. Going Deeper

**The description is part of the prompt.** The model chooses a tool and fills its arguments from the name, the description and the argument descriptions. The docs page recommends `snake_case` names and notes that the docstring becomes the description unless you pass one. The measured side of this is cost (Program 7: 76 to 140 tokens for each of the four SQL tools) and the unmeasured side is quality, which depends on the model: Program 5's 0.5B model called a calculator for a question about a capital, with a tool description that said "Evaluate an arithmetic expression". Write descriptions that say when **not** to use the tool, test with the model you deploy, and treat a description change like a code change.

**Hidden arguments and what is documented.** The tools page documents `runtime: ToolRuntime` as the way to get state, context, the store, the stream writer and the tool call id inside a tool, and says that `runtime` and `config` are reserved argument names. A tool can also return a `Command` that updates the graph state (the page's example sets a language and must include a `ToolMessage` with `tool_call_id=runtime.tool_call_id`). I did not run the `Command` pattern; it is what lesson 12 builds on.

**Where tool results go.** A tool returning a string or a dict puts it in the `ToolMessage` content, and the page says a list of content blocks returns multimodal results. `response_format="content_and_artifact"` is in `langchain-core` and I ran it; the tools page does not mention it, so the evidence for it here is the run, not the page.

**Errors are a design axis.** There are three levels: the model's call is malformed (framework message, the model can repair), the tool refuses (a `ToolException` or your own message, written for the model), and the tool crashes (a bug: log it, then decide whether the model should see "internal error" and nothing more). Program 3's middleware collapsed the third into the second for demonstration. In production, never put a stack trace, a path or a secret in a message that goes back into a model's context, since it will also go into the logs of whoever hosts that model and into the next prompt.

**Repeated failing calls.** Program 5's 0.5B model made the same invalid call three times. Nothing in the tool node stops this; the agent-loop limits do (a cap on tool calls, a repeat detector), and `langchain.agents.middleware` lists `ToolCallLimitMiddleware` and `ModelCallLimitMiddleware` among its names on this install. I did not run them here. Later lessons put limits around loops.

**Toolkits are policy.** The SQL toolkit decides that "query" means any statement. The right unit of design is the verb you want the model to have: `get_order`, `list_orders`, `refund_order` with a ceiling and an approval step. A toolkit of narrow tools with strict schemas leaks less and costs fewer tokens than one tool that takes SQL. `BaseToolkit` is a small abstract class with a `get_tools()` method (Program 6), so writing your own is cheap.

**What happened to the old agent toolkits.** `langchain_classic.agents.agent_toolkits` still holds the vector-store toolkits and `create_*_agent` helpers (I listed them and did not run them). The `langchain-community` toolkits ran here under the sunset warning. For a new system, build narrow tools yourself and bring in a community tool only after reading its code.

---

## 7. Hands-On Lab: Break the Contract, Measure the Savings, Read the Toolkit

**Goal.** Run the bad calls through the real tool node, measure what an artifact saves as results grow, and see what the SQL toolkit allows. Outputs below are from the lab code, run on this machine.

### Step 1: how the artifact saving scales

Use Program 4 with `min_qty` of 20, 10 and 0 (26, 113 and 200 rows of the constructed table).

```python
# Lab step 1: how the artifact saving scales with the size of the result.
import json, tiktoken
from langchain.agents import create_agent
from langchain.tools import tool
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
enc = tiktoken.get_encoding("cl100k_base"); ntok = lambda s: len(enc.encode(s))
ROWS = [{"id": i, "name": f"item-{i:03d}", "qty": (i * 7) % 23, "note": "constructed row " + "x" * 30} for i in range(200)]
@tool
def query_inline(min_qty: int) -> str:
    """Return all rows with qty at least min_qty, as JSON."""
    return json.dumps([r for r in ROWS if r["qty"] >= min_qty])
@tool(response_format="content_and_artifact")
def query_artifact(min_qty: int):
    """Return a summary of rows with qty at least min_qty; the rows themselves travel out of band."""
    hits = [r for r in ROWS if r["qty"] >= min_qty]
    return f"{len(hits)} rows matched (qty >= {min_qty})", hits
class Scripted(BaseChatModel):
    name_: str; q: int; seen: list = []
    @property
    def _llm_type(self): return "scripted"
    def bind_tools(self, tools, **kw): return self
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        self.seen.append(sum(ntok(str(m.content)) for m in messages))
        n = sum(isinstance(m, AIMessage) for m in messages)
        msg = AIMessage(content="", tool_calls=[{"name": self.name_, "args": {"min_qty": self.q}, "id": "c1", "type": "tool_call"}]) if n == 0 else AIMessage(content="Done.")
        return ChatResult(generations=[ChatGeneration(message=msg)])
for q in (20, 10, 0):
    row = []
    for t in (query_inline, query_artifact):
        m = Scripted(name_=t.name, q=q); m.seen = []
        create_agent(m, tools=[t]).invoke({"messages": [{"role": "user", "content": "count rows"}]})
        row.append(m.seen[1])
    print(f"min_qty={q:<3} rows={sum(r['qty'] >= q for r in ROWS):<4} second model call: inline {row[0]:>5} tokens, artifact {row[1]:>3} tokens")
```

```text
min_qty=20  rows=26   second model call: inline   836 tokens, artifact  11 tokens
min_qty=10  rows=113  second model call: inline  3620 tokens, artifact  11 tokens
min_qty=0   rows=200  second model call: inline  6404 tokens, artifact  11 tokens
```

**Reading.** The inline result grows with the data (836, 3,620 and 6,404 tokens in the second model call) and the artifact version stays at 11 tokens: the model-visible text is the same one-line summary whatever the size. The cost of inline results is linear in the size of the result and is paid again on **every later call** of the same run, because the tool message stays in the history. Section 7 of the memory lesson measured that re-sending.

### Step 2: add a bad-call row

Add to Program 2's table a call for `divide` with an **extra** argument (`{"a": 1, "b": 2, "c": 3}`) and a call with a missing argument (`{"a": 1}`). Predict the status and the message before you run it, then write down the real ones.

### Step 3: ask the toolkit for something destructive

```python
# Lab step 3: the community SQL toolkit will run any statement the model writes (a throwaway SQLite file in a temporary folder).
import sqlite3, tempfile, os, warnings
warnings.simplefilter("ignore")
from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langchain_community.utilities import SQLDatabase
from langchain_community.agent_toolkits import SQLDatabaseToolkit
db = os.path.join(tempfile.mkdtemp(), "shop.db"); c = sqlite3.connect(db); c.executescript("create table orders(id integer primary key, item text); insert into orders values (1,'widget'),(2,'bolt');"); c.commit(); c.close()
sdb = SQLDatabase.from_uri(f"sqlite:///{db}")
tools = {t.name: t for t in SQLDatabaseToolkit(db=sdb, llm=FakeListChatModel(responses=["x"])).get_tools()}
print("before:", tools["sql_db_list_tables"].invoke({"tool_input": ""}))
print("drop  :", repr(tools["sql_db_query"].invoke({"query": "drop table orders"})))
print("after :", repr(tools["sql_db_list_tables"].invoke({"tool_input": ""})))
print("file  :", sqlite3.connect(db).execute("select name from sqlite_master where type='table'").fetchall())
print("query :", tools["sql_db_query"].invoke({"query": "select * from orders"})[:90])
```

```text
before: orders
drop  : ''
after : 'orders'
file  : []
query : Error: (sqlite3.OperationalError) no such table: orders
[SQL: select * from orders]
(Backg
```

**Reading.** The table was dropped, and the toolkit's own `sql_db_list_tables` **still reported `orders` afterwards**, while the file had no tables and a query said "no such table". The list the toolkit shows is stale after a change it made itself. I did not trace the code, so I can only say what was observed: probably the `SQLDatabase` object read the table names when it was built. Either way, after a write through this toolkit you cannot trust its own listing, a second reason not to give a model a tool that writes.

### Step 4: read the schema cost of your own tool set

Take the tools of one of your own agents, run `convert_to_openai_tool` on each, count tokens with `tiktoken`, and multiply the sum by the number of model calls of a typical run. Decide which tools can be removed for the tasks you actually run.

### Change one thing and predict

In Program 3, replace `errors_to_messages` with a middleware that catches only `ToolException` and let the tool raise `ZeroDivisionError`. **Predict** what the run does.

<details>
<summary>Answer</summary>

The `ZeroDivisionError` is not a `ToolException`, so the middleware's `except` does not catch it and the exception propagates out of the tool node: the run ends with `ZeroDivisionError`, exactly as in the first line of Program 3's output. A narrow handler is the careful form (it hides only what you expect), and the price is that anything you did not expect still stops the run, which is what you want from a bug. I did not run this variant; it follows from the two behaviours that Program 3 did run (an uncaught exception propagates, a caught one becomes a message). To check, change the `except Exception` line to `except ToolException` and rerun.
</details>

### Stretch

Write a three-tool toolkit for the orders table (`get_order`, `list_orders`, `cancel_order`), where `cancel_order` only appends to a list (a fake action) and needs an `order_id` that belongs to the current user through `ToolRuntime`. Run the bad-call table against it. No solution is given.

### What you should have noticed

The model is a caller that makes mistakes, and the framework repairs some of them (schema failures, unknown names) and not others (a crash in your function). A parameter the model must not control belongs in the runtime, not in the schema. A result the model does not need to read belongs in an artifact. A ready-made toolkit is a set of permissions, and its descriptions tell you what they are. And every tool you hand the model is paid for in tokens at every step.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: One bad tool call ends the whole agent run with a stack trace.</b></summary>

**Situation.** An agent that worked in tests ends a production run with `ZeroDivisionError` (or a timeout, or a `KeyError`) raised inside a tool. The user sees an error page.

**Question.** What do you check and what do you change?

**Answer.** Check how the tool node handles exceptions in your version: read `_default_handle_tool_errors` in `langgraph.prebuilt.tool_node` (Step 3 of Section 5). On 1.3.6 it returns a message only for a `ToolInvocationError` and re-raises everything else, as Program 2 case 5 showed. Add a `@wrap_tool_call` middleware (or raise `ToolException` with `handle_tool_error=True` for expected refusals) so that expected failures become messages the model can act on, log the unexpected ones, and test it with a scripted model that asks for the failing call and then a good one (Program 3). Also cap the number of tool calls, since a model may repeat the failing call (Program 5, 0.5B).
</details>

<details>
<summary><b>Checkpoint 2: The model read another customer's order.</b></summary>

**Situation.** A support agent returned the details of an order that belongs to a different customer after a user typed a request that contained an order number and a customer id.

**Question.** What is the structural fix, and how do you test it?

**Answer.** The customer id must not be a parameter the model fills. Take it from the authenticated session, pass it as run context and read it in the tool through `ToolRuntime` (`runtime.context.user_id`), so that the schema has only `order_id`. Test with Program 2's cases: the user's own order, another user's order, and a call that also passes `user_id`; all three must give the same refusal for the other user's data. Do not rely on `InjectedToolArg` under `create_agent` without testing it: case 4 failed with `user_id: Field required`.
</details>

<details>
<summary><b>Checkpoint 3: A "read-only" database toolkit changed data.</b></summary>

**Situation.** A team gave an agent the community SQL toolkit "so it can answer questions about orders". A row is missing after a conversation.

**Question.** Where is the restriction supposed to live, and how do you enforce it?

**Answer.** In the database connection, not in the prompt. The toolkit's `sql_db_query` runs whatever statement it is given (Program 6: a `DELETE` removed a row; Step 3: a `DROP TABLE` removed the table). Give the agent a connection or credential that cannot write (a read-only database user, or for SQLite `mode=ro` as in the lesson's own toolkit), expose narrow tools instead of a SQL tool where you can, and test with a scripted call that tries to write and asserts the data is unchanged.
</details>

---

## Key takeaways

- **What does the model actually see of a tool?** Only its name, description and JSON schema (`convert_to_openai_tool` prints it), so those three strings are the prompt for the tool and a schema pattern such as `^(C|F)$` is a guard that fails closed.
- **What does a tool node do with a malformed call?** It returns an error `ToolMessage` the model can read: `a: Input should be a valid number...` for a bad type, and `shell is not a valid tool, try one of [divide]` for an unknown name.
- **What does it do when the function itself raises?** On langgraph 1.3.6 it re-raises, and the whole run ends (`ZeroDivisionError`), unless you add a `@wrap_tool_call` middleware or raise a `ToolException` from a tool built with `handle_tool_error=True`.
- **How do you keep a user id away from the model?** Take it from run context through a `ToolRuntime` parameter, which is absent from the schema: a call that also passed `user_id: u2` changed nothing, while `InjectedToolArg` failed with `Field required` in the same agent.
- **When should a tool return an artifact?** When the result is large and the model only needs a summary: 113 rows cost 3,629 prompt tokens inline and 29 with `content_and_artifact`, and the saving grows with the result.
- **Do small models choose tools well?** Not reliably: the 1.5B model chose a sensible tool, or no tool, on all four tasks (the fourth failed only because the calculator refuses `sqrt`), while the 0.5B model called a calculator for a question about a capital and repeated the failing call three times.
- **What is a toolkit?** A set of permissions: the community SQL toolkit has four tools of 442 tokens in all and its `sql_db_query` ran a `DELETE` and a `DROP TABLE`, so enforce limits in the connection (a read-only database) and prefer narrow tools.
- **What does every tool cost?** Its schema is sent on every model call of a run: four SQL tools are 442 tokens each time, so give an agent only the tools its task needs.

## Glossary: terms in one line

- **tool**: a function plus a name, a description and an argument schema that a model can ask the runtime to run.
- **tool call**: the model's request, a dict with `name`, `args` and an `id`, found in `AIMessage.tool_calls`.
- **ToolMessage**: the message that carries a tool's result back to the model, tied to the call by `tool_call_id`.
- **args schema**: the JSON schema of a tool's arguments, built from type hints or a pydantic model, enforced by validation.
- **ToolRuntime**: a parameter that the tool node injects (state, context, store, call id) and that is absent from the model's schema.
- **InjectedToolArg**: the older marker for a hidden argument in `langchain-core`; it left `user_id` unsatisfied under `create_agent` in this lesson's test.
- **wrap_tool_call**: a middleware decorator that wraps the execution of each tool call, where errors can be caught and turned into messages.
- **ToolException**: an exception a tool raises for an expected refusal, which a tool with `handle_tool_error` turns into a message.
- **artifact**: the part of a tool result kept on the `ToolMessage` but not sent to the model, returned with `content_and_artifact`.
- **toolkit**: a class with `get_tools()` that bundles the tools for one system, such as a database.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-28, except where a run is named.

- [Tools (LangChain docs)](https://docs.langchain.com/oss/python/langchain/tools) - `@tool`, `args_schema`, the `ToolRuntime` parameter and its fields, returning a `Command`, and the `@wrap_tool_call` error-handling example.
- [LangChain v1 migration guide](https://docs.langchain.com/oss/python/migrate/langchain-v1) - what moved to `langchain-classic` and the move from `create_react_agent` to `create_agent`.
- [Short-term memory (LangChain docs)](https://docs.langchain.com/oss/python/langchain/short-term-memory) - the remark that after deleting messages the history must stay valid for the provider, relevant to tool messages.
- `langgraph.prebuilt.tool_node._default_handle_tool_errors` in the installed langgraph 1.3.6 - the source printed in Program 3 and Step 3; read from the installed package, not a web page.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) and [Qwen/Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) - the models of Program 5.
- Related lessons: [Models and Messages](../02-models-and-messages/README.md), [Memory in LangChain](../07-memory-in-langchain/README.md), [LangChain Agents](../10-langchain-agents/README.md) and [Tool Execution and Error Handling](../../10-ai-agents/06-tool-execution-and-error-handling/README.md).

---

## Next

Continue to **[Retrievers and Vector Store Integration](../09-retrievers-and-vector-store-integration/README.md)** to see how retrieval, the most common tool of all, is built from documents, embeddings and a vector store.
