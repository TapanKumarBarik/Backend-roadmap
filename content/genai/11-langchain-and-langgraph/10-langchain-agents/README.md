# LangChain Agents

> **Prerequisites:** [LCEL: The LangChain Expression Language](../05-lcel-the-langchain-expression-language/README.md), [Memory in LangChain](../07-memory-in-langchain/README.md), [Tools and Toolkits](../08-tools-and-toolkits/README.md), [Retrievers and Vector Store Integration](../09-retrievers-and-vector-store-integration/README.md), and [The ReAct Loop](../../10-ai-agents/02-the-react-loop/README.md) from the AI Agents track.
> **Difficulty**: Intermediate | **Estimated Time**: 80m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of LangChain Agents:**
> **An agent is a model calling tools in a loop, so the quality of an agent is the quality of what stops the loop, what filters its calls and what a person can veto, none of which is the model.** In the current release `create_agent` builds that loop as a small graph and gives you middleware for the three jobs: limits, shaping and approval. The default limit is 9,999 steps, which is a safety net against an infinite loop and not a budget. Set your own, measure it with a model that never stops, and never treat "the model did not see the tool" as the same thing as "the model cannot call the tool".

---

After this lesson you can read the graph that `create_agent` builds and say what each node does, run an agent with a scripted model and trace every step and its token cost, name what actually ends a loop that does not stop (and measure each of six endings), explain why the default recursion limit of 9,999 on this install means 5,000 model calls and about 50 million tokens for a stubborn loop, run the older `AgentExecutor` and the text-scratchpad ReAct agent from `langchain-classic` and see its real failure modes (a markdown fence changed the tool input; a reply with no `Action:` line raised an error), change the tools the model sees per call and discover that **a hidden tool still runs if the model calls it**, return a typed answer, pause for a human decision with approve, edit and reject, and watch two real small models (Qwen2.5 0.5B and 1.5B) disagree on a three-question shop task. The code runs on **langchain 1.7.1, langchain-core 1.9.7, langgraph 1.3.6, langchain-classic 1.1.0, Python 3.12.14, on 2026-12-28**. There is no key and no hosted model. The model is either a scripted stand-in (said each time: the agent, the tools, the graph and the middleware around it are real) or a local Qwen2.5 model (said each time).

## 1. The question this lesson answers

The AI Agents track built the loop by hand: ask the model, if it asks for a tool run the tool, put the result back, ask again, until it answers. LangChain's `create_agent` is that loop as a product. The question of this lesson is practical: **what does the product give you, what does it leave to you, and where did the older tutorials teach something that no longer applies?**

The documentation page on agents, opened for this lesson on 2026-12-28, describes the object this way: an agent is "a model calling tools in a loop until a given task is complete", and `create_agent` is "a highly configurable harness". Three sentences on the same page matter for everything below. The first is a warning: "Without another limit, an agent that keeps calling tools stops only at its recursion limit." The second says what that limit is: `create_agent` "sets that limit to 9,999 steps". The third names the tool for customisation: "Middleware is the primitive for customization", with prebuilt pieces for retries, guardrails, context management and human approval. Program 2 turns the first two sentences into measurements, because a number like 9,999 does not tell you what it costs.

Three things changed since most tutorials on this topic were written, and the lesson runs each.

First, **where the code lives and what it is called**. On this install `from langchain.agents import create_agent` works, and `from langchain.agents import AgentExecutor`, `create_tool_calling_agent` and `initialize_agent` all fail with `ImportError`. They live in `langchain_classic`. The prebuilt agent that most 2025 tutorials used, `langgraph.prebuilt.create_react_agent`, still imports but prints a deprecation warning: "create_react_agent has been moved to `langchain.agents`. Please update your import to `from langchain.agents import create_agent`. Deprecated in LangGraph V1.0 to be removed in V2.0." (Program 6 prints it.) Second, **the loop is a graph with middleware around it**, which gives limits, typed output and approval as configuration, where the old `AgentExecutor` had a few constructor arguments. Third, **the default caps changed**: the old executor stopped at 15 iterations, and the new agent stops at 9,999 steps. A reader who learned "agents have a sensible default limit" from the old class has the wrong expectation of the new one.

The scenario used throughout is **constructed by me for this lesson**: a support agent for a small shop with four tools, `get_order`, `get_price`, `calculate` and `refund`. The refund tool is dangerous in the right way (it changes money), and in the code it is a function that appends to a Python list, so nothing real happens. The orders and prices are made up.

---

## 2. Visual Mental Models

### The graph that create_agent builds

```mermaid
flowchart TD
    S["start"] --> M["model node: send all messages, get a reply"]
    M -->|"reply has tool calls"| T["tools node: run each call, add tool messages"]
    T --> M
    M -->|"reply has no tool calls"| E["end: return the messages"]
```

Program 1 prints the real nodes and edges of the compiled graph: `__start__`, `model`, `tools`, `__end__`, with the edges from model to tools, from tools back to model and from model to the end. That is the whole agent. Everything else in this lesson is something that happens **at one of the edges**: a limit that cuts the edge back to `model`, a hook that runs before `model`, a wrapper around the tool node, an interrupt that pauses between `model` and `tools`.

### Where each guard sits

```mermaid
flowchart TD
    A["before_model hook: your repeat breaker"] --> B["model call limit: counts model calls"]
    B --> C["wrap_model_call: change tools or prompt per call"]
    C --> D["human approval: pause before the tool runs"]
    D --> F["tool call limit and wrap_tool_call: count, block, repair errors"]
```

The boxes are in the order a request meets them in one lap of the loop. Each one answers a different question: *should this loop go on at all*, *what may the model see now*, *may this call run*, *what happens when it fails*. The recursion limit is not on this list because it is not a guard in this sense: it is the graph engine's own cap on steps, and it fires as an exception.

### The three generations, and which one you meet where

```mermaid
flowchart TD
    G1["Generation 1: initialize_agent, text scratchpad"] --> G2["Generation 2: AgentExecutor with tool calling"]
    G2 --> G3["Generation 3: create_react_agent on LangGraph"]
    G3 --> G4["Now: create_agent with middleware"]
```

You will meet all four in code that already exists. The first two are in `langchain-classic`, which its reference pages say is maintained for security vulnerabilities until December 2026. The third is deprecated and slated for removal in LangGraph 2.0. The fourth is the one to write new code in. The lesson runs the first two, so that you can read them when you meet them, and spends its time on the fourth.

---

## 3. Worked Example: A Refund, One Lap at a Time

This is a constructed example, and every number in it is printed by Program 1 below. A customer writes: "Order A100 arrived damaged. Refund it." The agent has the four tools. Here is the loop, by hand, with what is sent each time.

**Lap 1.** The model receives the system prompt and the customer's message: 26 tokens (counted with the `cl100k_base` encoding from `tiktoken`; this is a rough meter, since the real model has its own tokenizer, and it counts message text only, not the tool schemas, which a real call also sends). It asks for `get_order(order_id="A100")`. The tools node runs it and appends a tool message: "A100: 2 x kettle, paid 59.0, status delivered damaged".

**Lap 2.** The model receives everything so far, 43 tokens, and asks for `get_price(item="kettle")`. The tool returns "kettle: 29.5".

**Lap 3.** 50 tokens. The model asks for `calculate(expression="2*29.5")` and gets "59.0". It has checked that what the customer paid matches the price times the quantity.

**Lap 4.** 53 tokens. The model asks for `refund(order_id="A100", amount=59.0)`. The tool appends `("A100", 59.0)` to the list of refunds and returns "refund of 59.0 queued for A100".

**Lap 5.** 63 tokens. The model has no further tool call, writes its answer, and the loop ends. The message list now holds ten messages: the human message, then four pairs of model message and tool message, then the final model message.

Two things to take from the arithmetic. The tokens sent per lap **grow** (26, 43, 50, 53, 63), because the whole history goes back every time. The total for five laps is 235, and a lap's cost depends on all earlier laps, not only on itself. And the only reason this loop ended after five laps is that the model chose to stop. The question that decides whether an agent is safe is: **what happens when the model does not choose to stop?** That is what Program 2 measures.

---

## 4. Runnable Python Example: Six Programs on the Real Agent Machinery

Setup: a virtual environment with `langchain`, `langchain-core`, `langgraph`, `langchain-classic`, `tiktoken`, and for Program 5 `transformers` and `torch` (CPU). All programs import one small module that holds the constructed shop, the four tools and the scripted model.

### Program 0: the shared module

`Scripted` is a `BaseChatModel` whose reply comes from a function you give it (`plan`), and which records how many tokens it was sent at each call. `steps_plan` makes a plan that issues a list of tool calls one per model call and then a final answer. The model is the only fake part; the agent, the tools and the middleware in every program are the real ones.

```python
# common.py: a constructed shop, four safe tools, and a scripted stand-in for the chat model (the agent, the tools and the graph around it are real).
import ast, operator, tiktoken
from langchain.tools import tool
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult

ORDERS = {"A100": {"item": "kettle", "qty": 2, "paid": 59.0, "status": "delivered damaged"}, "B200": {"item": "toaster", "qty": 1, "paid": 34.5, "status": "shipped"}}
PRICES = {"kettle": 29.5, "toaster": 34.5}
REFUNDS = []            # the dangerous action is a list append: nothing real happens

@tool
def get_order(order_id: str) -> str:
    """Look up an order by its id and return the item, quantity, amount paid and status."""
    o = ORDERS.get(order_id)
    return f"{order_id}: {o['qty']} x {o['item']}, paid {o['paid']}, status {o['status']}" if o else f"no order {order_id}"

@tool
def get_price(item: str) -> str:
    """Return the current unit price of an item."""
    return f"{item}: {PRICES[item]}" if item in PRICES else f"unknown item {item}"

OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul, ast.Div: operator.truediv}
def ev(n):
    if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)): return n.value
    if isinstance(n, ast.BinOp) and type(n.op) in OPS: return OPS[type(n.op)](ev(n.left), ev(n.right))
    raise ValueError("only numbers and + - * / are allowed")
@tool
def calculate(expression: str) -> str:
    """Evaluate an arithmetic expression such as 2*29.5."""
    return str(ev(ast.parse(expression, mode="eval").body))

@tool
def refund(order_id: str, amount: float) -> str:
    """Queue a refund for an order. This changes money, so it must be used only after the amount is checked."""
    REFUNDS.append((order_id, amount)); return f"refund of {amount} queued for {order_id}"

TOOLS = [get_order, get_price, calculate, refund]
ENC = tiktoken.get_encoding("cl100k_base")
def tokens(messages): return sum(len(ENC.encode(m.content if isinstance(m.content, str) else str(m.content))) for m in messages)
def call(name, **args): return {"name": name, "args": args, "id": f"call_{name}_{abs(hash(str(args))) % 1000}", "type": "tool_call"}

class Scripted(BaseChatModel):
    """Scripted stand-in for the model: plan(messages) returns the next AIMessage. It records how many tokens each call was sent."""
    plan: object
    seen: list = []
    @property
    def _llm_type(self): return "scripted"
    def bind_tools(self, tools, **kw): return self
    def _generate(self, messages, stop=None, run_manager=None, **kw):
        self.seen.append(tokens(messages))
        return ChatResult(generations=[ChatGeneration(message=self.plan(messages))])

def steps_plan(steps, final="Done."):
    """A plan that issues the listed tool calls one per model call, then a final text answer."""
    def plan(messages):
        n = sum(m.type == "ai" for m in messages)
        return AIMessage(content="", tool_calls=[steps[n]]) if n < len(steps) else AIMessage(content=final)
    return plan
```

### Program 1: what create_agent builds, and one run of it

The program prints the versions, then the compiled graph's nodes and edges, then streams a run with `stream_mode="updates"`, which yields one entry per node execution, so that you see the loop as it happens.

```python
# Program 1: what create_agent builds, and one run of it with a scripted model: graph, steps, messages, tokens per model call.
import importlib.metadata as md, sys
from langchain.agents import create_agent
from common import *
for p in ["langchain", "langchain-core", "langgraph", "langchain-classic"]: print(f"{p:<18}{md.version(p)}")
print("Python", sys.version.split()[0])
steps = [call("get_order", order_id="A100"), call("get_price", item="kettle"), call("calculate", expression="2*29.5"), call("refund", order_id="A100", amount=59.0)]
model = Scripted(plan=steps_plan(steps, "I queued a refund of 59.0 for order A100 (2 kettles, delivered damaged)."), seen=[])
agent = create_agent(model, tools=TOOLS, system_prompt="You are a support agent. Check the order and the price before you refund.")
g = agent.get_graph()
print("type :", type(agent).__name__)
print("nodes:", [n for n in g.nodes]); print("edges:", [(e.source, e.target, bool(e.conditional)) for e in g.edges])
print("--- stream_mode='updates': one entry per node run")
for chunk in agent.stream({"messages": [{"role": "user", "content": "Order A100 arrived damaged. Refund it."}]}, stream_mode="updates"):
    for node, upd in chunk.items():
        m = upd["messages"][-1]
        print(f"{node:<7} -> {m.type:<5}", (m.tool_calls[0]["name"] + str(m.tool_calls[0]["args"])) if getattr(m, "tool_calls", None) else repr(m.content)[:70])
print("--- tokens sent to the model at each call:", model.seen, "| model calls:", len(model.seen), "| refunds queued:", REFUNDS)
out = agent.invoke({"messages": [{"role": "user", "content": "Order A100 arrived damaged. Refund it."}]})
print("message types in the final state:", [m.type for m in out["messages"]])
```

```text
langchain         1.7.1
langchain-core    1.9.7
langgraph         1.3.6
langchain-classic 1.1.0
Python 3.12.14
type : CompiledStateGraph
nodes: ['__start__', 'model', 'tools', '__end__']
edges: [('__start__', 'model', False), ('model', '__end__', True), ('model', 'tools', True), ('tools', 'model', True)]
--- stream_mode='updates': one entry per node run
model   -> ai    get_order{'order_id': 'A100'}
tools   -> tool  'A100: 2 x kettle, paid 59.0, status delivered damaged'
model   -> ai    get_price{'item': 'kettle'}
tools   -> tool  'kettle: 29.5'
model   -> ai    calculate{'expression': '2*29.5'}
tools   -> tool  '59.0'
model   -> ai    refund{'order_id': 'A100', 'amount': 59.0}
tools   -> tool  'refund of 59.0 queued for A100'
model   -> ai    'I queued a refund of 59.0 for order A100 (2 kettles, delivered damage
--- tokens sent to the model at each call: [26, 43, 50, 53, 63] | model calls: 5 | refunds queued: [('A100', 59.0)]
message types in the final state: ['human', 'ai', 'tool', 'ai', 'tool', 'ai', 'tool', 'ai', 'tool', 'ai']
```

**Reading the output.**

- **The result of `create_agent` is a `CompiledStateGraph`**, the same type LangGraph builds. It has four nodes. The conditional edges (`True` in the third column) leave the model node: to `tools` if the reply has tool calls, to the end if it does not. Everything you will configure later is a hook on this graph, which is why the next lessons on LangGraph are about the same machine.
- **Each lap is two updates**: a `model` update that holds one AI message, and a `tools` update that holds one tool message. Nine updates for four tool calls and a final answer.
- **Tokens per model call grow**: 26, 43, 50, 53, 63. The growth is the sum of everything that happened before. In this toy it is a few dozen tokens per lap; with real tool results of a few thousand tokens it is the dominant cost of an agent run, as the tools lesson measured for a result of 113 rows.
- **The refund happened exactly once**, and the final state has ten messages in the pattern human, then four pairs of AI and tool, then AI.

### Program 2: a model that never stops, and six ways to end the loop

The stand-in for a model that repeats the same wrong call forever: it asks for `get_price(item="kettel")` (a typo) on every turn, and the tool answers "unknown item kettel" every time, which is what a real model does when it does not understand a tool's error. The program runs the same agent seven times with different endings.

```python
# Program 2: a model that never stops. What ends the loop: the recursion limit, a model-call limit, a tool-call limit, a hook of your own.
import time, warnings; warnings.simplefilter("ignore")
from langchain.agents import create_agent
from langchain.agents.middleware import ModelCallLimitMiddleware, ToolCallLimitMiddleware, before_model, hook_config
from langchain_core.messages import AIMessage
from common import *

def stubborn(messages):                      # the stand-in for a model that repeats the same wrong call forever (a typo in the item name)
    return AIMessage(content="", tool_calls=[call("get_price", item="kettel")])
def run(label, middleware=(), limit=None):
    model = Scripted(plan=stubborn, seen=[])
    agent = create_agent(model, tools=TOOLS, middleware=list(middleware))
    cfg = {"recursion_limit": limit} if limit else {}
    t0 = time.time()
    try:
        out = agent.invoke({"messages": [{"role": "user", "content": "price of the kettle"}]}, cfg)
        last = out["messages"][-1]
        tool_msgs = [m for m in out["messages"] if m.type == "tool"]
        print(f"{label:<34} returned | model calls {len(model.seen):>2} | tokens sent in all calls {sum(model.seen):>10,} | last message: {last.type}: {str(last.content)[:80]!r}")
    except Exception as e:
        print(f"{label:<34} RAISED {type(e).__name__} | model calls {len(model.seen):>2} | tokens sent in all calls {sum(model.seen):>10,} | {time.time() - t0:.1f}s")
run("1. nothing (default recursion limit)")
run("2. recursion_limit=8", limit=8)
run("3. ModelCallLimit run_limit=3", [ModelCallLimitMiddleware(run_limit=3)])
run("4. ModelCallLimit 3, exit error", [ModelCallLimitMiddleware(run_limit=3, exit_behavior="error")])
run("5. ToolCallLimit run_limit=2 continue", [ToolCallLimitMiddleware(run_limit=2)], limit=12)
run("6. ToolCallLimit run_limit=2 end", [ToolCallLimitMiddleware(run_limit=2, exit_behavior="end")])

@before_model(can_jump_to=["end"])
@hook_config(can_jump_to=["end"])
def repeat_breaker(state, runtime):
    """Stop when the last three tool calls were identical."""
    calls = [(c["name"], str(c["args"])) for m in state["messages"] if m.type == "ai" for c in m.tool_calls]
    if len(calls) >= 3 and len(set(calls[-3:])) == 1:
        return {"messages": [AIMessage(content=f"Stopped: the same call was made three times in a row: {calls[-1][0]}.")], "jump_to": "end"}
run("7. own before_model repeat breaker", [repeat_breaker])
```

```text
1. nothing (default recursion limit) RAISED GraphRecursionError | model calls 5000 | tokens sent in all calls 50,010,000 | 78.4s
2. recursion_limit=8               RAISED GraphRecursionError | model calls  4 | tokens sent in all calls         40 | 0.0s
3. ModelCallLimit run_limit=3      returned | model calls  3 | tokens sent in all calls         24 | last message: ai: 'Model call limits exceeded: run limit (3/3)'
4. ModelCallLimit 3, exit error    RAISED ModelCallLimitExceededError | model calls  3 | tokens sent in all calls         24 | 0.0s
5. ToolCallLimit run_limit=2 continue RAISED GraphRecursionError | model calls  5 | tokens sent in all calls         84 | 0.0s
6. ToolCallLimit run_limit=2 end   returned | model calls  3 | tokens sent in all calls         24 | last message: ai: 'Tool call limit reached: run limit exceeded (3/2 calls).'
7. own before_model repeat breaker returned | model calls  3 | tokens sent in all calls         24 | last message: ai: 'Stopped: the same call was made three times in a row: get_price.'
```

**Reading the output.** This is the most important table in the lesson.

1. **With nothing configured, the loop ran 5,000 model calls and raised `GraphRecursionError`** with the message "Recursion limit of 9999 reached without hitting a stop condition". The model calls and tool runs each count as one step, so 9,999 steps is about 5,000 model calls. The messages sent in all those calls add up to **50,010,000 tokens**. That figure counts only the text of messages (the model messages here have no text, and the tool schemas are not counted), so it is a floor. The quadratic growth is the reason: call number *n* sends *n* laps of history. The scripted model was fast, and the run still took 78 seconds on this machine; a real model at even one second a call would take well over an hour (and its calls get slower as the prompt grows), and a hosted one would charge for every one of the 50 million tokens. The docs page says the same thing in words ("stops only at its recursion limit"), and it recommends passing a lower `recursion_limit` or capping model calls with `ModelCallLimitMiddleware`.
2. **`recursion_limit=8` in the invoke config ended the run after 4 model calls with `GraphRecursionError`.** The limit counts graph steps, model and tools each as one, so half as many model calls as the limit. The lab measures the exact relation. The cost of this ending is that it **raises**: your caller gets an exception, not an answer.
3. **`ModelCallLimitMiddleware(run_limit=3)` returned normally** after 3 model calls, with a final AI message "Model call limits exceeded: run limit (3/3)". The default `exit_behavior` is `"end"`, which gives the user a message. With `exit_behavior="error"` (line 4) the same limit raised `ModelCallLimitExceededError` instead. Choose by who consumes the result: a chat user needs a message, a batch job needs an exception it can retry or alert on.
4. **`ToolCallLimitMiddleware(run_limit=2)` with the default `exit_behavior="continue"` did not stop the loop.** It blocks the calls beyond the limit (the model gets a message saying so), but the model keeps asking, and the run ended only because I also set a recursion limit of 12. **A tool limit with `continue` is a way to stop one tool from being used, not a way to stop a loop.** With `exit_behavior="end"` (line 6) the run returned after 3 model calls with "Tool call limit reached: run limit exceeded (3/2 calls)."
5. **A hook of your own ended the loop after 3 model calls.** `repeat_breaker` is a `before_model` hook with `can_jump_to=["end"]`: it looks at the last three tool calls, and if they are identical it returns an AI message and `jump_to: "end"`. It is nine lines, and it stops the loop for the reason that matters (the model is repeating itself) and not for a count that is merely large.

The decision this table supports: set **both** a recursion limit and a model-call limit on every agent, choose `end` or `error` on purpose, and add a repeat breaker for the failure you have actually seen.

<!-- play: genai-lc-runaway -->

### Program 3: the older entry points, run for real

`AgentExecutor`, `create_tool_calling_agent` and the text ReAct agent are in `langchain-classic`. The program runs the first with the stubborn model, then the text agent with five scripted replies that differ only in format. The text agent's model must print `Action:` and `Action Input:` lines, which a regular expression extracts. `GenericFakeChatModel` replays fixed texts (a langchain-core class; the executor and parser are real).

```python
# Program 3: the old way, run for real from langchain-classic. AgentExecutor with a tool-calling agent, and the text-scratchpad ReAct agent with the parse failures the old tutorials warned about.
import time, warnings
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    from langchain_classic.agents import AgentExecutor, create_tool_calling_agent, create_react_agent
    from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder, PromptTemplate
    from langchain_core.messages import AIMessage
    from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
    from common import *
    seen_w = sorted({f"{x.category.__name__}: {str(x.message)[:90]}" for x in w if "sunset" not in str(x.message)})
print("warnings while importing:", seen_w or "none besides the langchain-community sunset notice")

# 1. AgentExecutor + create_tool_calling_agent with the same stubborn model as Program 2
prompt = ChatPromptTemplate.from_messages([("system", "You are a support agent."), ("human", "{input}"), MessagesPlaceholder("agent_scratchpad")])
def stubborn(messages): return AIMessage(content="", tool_calls=[call("get_price", item="kettel")])
for kw in ({}, {"max_iterations": 3}, {"max_iterations": 3, "early_stopping_method": "generate"}):
    model = Scripted(plan=stubborn, seen=[])
    ex = AgentExecutor(agent=create_tool_calling_agent(model, TOOLS, prompt), tools=TOOLS, **kw)
    try:
        t0 = time.time(); out = ex.invoke({"input": "price of the kettle"})
        print(f"AgentExecutor {kw or '(no arguments)'}: returned {out['output']!r} after {len(model.seen)} model calls")
    except Exception as e: print(f"AgentExecutor {kw}: RAISED {type(e).__name__}: {str(e)[:80]}")
print("AgentExecutor field defaults:", {k: v.default for k, v in AgentExecutor.model_fields.items() if k in ("max_iterations", "max_execution_time", "early_stopping_method", "handle_parsing_errors", "return_intermediate_steps")})

# 2. the text ReAct agent: a model that must print Action / Action Input lines, and what the parser does with slightly different text
REACT = PromptTemplate.from_template("Answer the question with the tools {tool_names}.\n{tools}\nQuestion: {input}\n{agent_scratchpad}")
def react_run(label, outputs, **kw):
    llm = GenericFakeChatModel(messages=iter([AIMessage(content=o) for o in outputs]))
    ex = AgentExecutor(agent=create_react_agent(llm, TOOLS, REACT), tools=TOOLS, max_iterations=3, return_intermediate_steps=True, **kw)
    try:
        out = ex.invoke({"input": "price of the kettle"})
        obs = [(a.tool, a.tool_input, o) for a, o in out["intermediate_steps"]]
        print(f"{label:<44} -> output {out['output']!r} | steps {obs}")
    except Exception as e: print(f"{label:<44} -> RAISED {type(e).__name__}: {str(e)[:110]!r}")
react_run("a. clean lines", ["Thought: I need the price.\nAction: get_price\nAction Input: kettle", "Thought: done.\nFinal Answer: 29.5"])
react_run("b. action wrapped in a markdown fence", ["Thought: I need the price.\n```\nAction: get_price\nAction Input: kettle\n```", "Final Answer: 29.5"])
react_run("c. action and final answer in one reply", ["Action: get_price\nAction Input: kettle\nFinal Answer: 29.5"])
react_run("d. plain prose, no Action line", ["The kettle costs 29.5."])
react_run("e. same as d with handle_parsing_errors=True", ["The kettle costs 29.5.", "Final Answer: 29.5"], handle_parsing_errors=True)
```

```text
warnings while importing: none besides the langchain-community sunset notice
AgentExecutor (no arguments): returned 'Agent stopped due to max iterations.' after 15 model calls
AgentExecutor {'max_iterations': 3}: returned 'Agent stopped due to max iterations.' after 3 model calls
AgentExecutor {'max_iterations': 3, 'early_stopping_method': 'generate'}: RAISED ValueError: Got unsupported early_stopping_method `generate`
AgentExecutor field defaults: {'return_intermediate_steps': False, 'max_iterations': 15, 'max_execution_time': None, 'early_stopping_method': 'force', 'handle_parsing_errors': False}
a. clean lines                               -> output '29.5' | steps [('get_price', 'kettle', 'kettle: 29.5')]
b. action wrapped in a markdown fence        -> output '29.5' | steps [('get_price', 'kettle\n```', 'unknown item kettle\n```')]
c. action and final answer in one reply      -> RAISED ValueError: 'An output parsing error occurred. In order to pass this error back to the agent and have it try again, pass `
```

**Reading the output.**

- **The old executor had a default cap of 15 iterations, and it was the right kind of default.** With no arguments the stubborn model got 15 model calls. With `max_iterations=3` it got 3. The class defaults printed on the fourth line: `max_iterations` 15, `max_execution_time` none, `early_stopping_method` `"force"`, `handle_parsing_errors` False.
- **When it stops, the executor returns the sentence "Agent stopped due to max iterations." as the output.** There is no exception and no flag: the answer field holds an apology. A caller that shows `output` to a user, as most tutorials do, shows that sentence as if it were an answer. The new middleware's message is also text, but it arrives with the whole state and you can choose the error exit.
- **`early_stopping_method="generate"` raised `ValueError: Got unsupported early_stopping_method`** with the tool-calling agent. Tutorials mention two methods; the tool-calling agent supports one.
- **The text agent works when the model follows the format** (case a: the tool ran with the input `kettle` and the final answer was 29.5).
- **Case b: a markdown fence around the action changed the tool's input.** The parse succeeded, and the tool received the text `kettle` followed by a newline and three backticks, and returned "unknown item kettle" with the same three backticks after it (the program prints the escaped form). Nothing raised. The model's answer was still 29.5 only because the scripted second reply said so. In a real run the model would read "unknown item" and either give up or guess. This is the silent failure that native tool calling removed: the arguments of a native tool call arrive as a JSON object with named fields, not as text to be cut with a regular expression.
- **Cases c and d raised `ValueError: An output parsing error occurred`**, with advice to pass `handle_parsing_errors`. Case c is a reply that contains both an action and a final answer; case d is a plain prose answer. Case e shows the repair: with `handle_parsing_errors=True` the parse error becomes an observation, "Invalid Format: Missing 'Action:' after 'Thought:'", and the second reply, which follows the format, finished the run.

### Program 4: three things the new agent adds around the loop

The program shows (1) a tool list that changes per model call, with a check of what happens when the model calls a tool it was not shown, (2) a typed final answer with `response_format`, and (3) a pause for human approval with `HumanInTheLoopMiddleware`.

```python
# Program 4: three things create_agent adds around the loop. A tool list that changes per call (wrap_model_call), a typed final answer (response_format), and a pause before a dangerous tool (HumanInTheLoopMiddleware).
import warnings; warnings.simplefilter("ignore")
from pydantic import BaseModel
from langchain.agents import create_agent
from langchain.agents.middleware import wrap_model_call, HumanInTheLoopMiddleware
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.types import Command
from common import *
user = {"messages": [{"role": "user", "content": "Order A100 arrived damaged. Refund it."}]}
steps = [call("get_order", order_id="A100"), call("get_price", item="kettle"), call("calculate", expression="2*29.5"), call("refund", order_id="A100", amount=59.0)]

print("--- 1. the tool list changes per model call: refund is hidden until calculate has been used")
shown = []
@wrap_model_call
def gate(request, handler):
    used = {c["name"] for m in request.messages if m.type == "ai" for c in m.tool_calls}
    tools = [t for t in request.tools if t.name != "refund" or "calculate" in used]
    shown.append([t.name for t in tools])
    return handler(request.override(tools=tools))
agent = create_agent(Scripted(plan=steps_plan(steps, "Refunded."), seen=[]), tools=TOOLS, middleware=[gate])
agent.invoke(user)
for i, s in enumerate(shown, 1): print(f"model call {i}: tools offered = {s}")

print("--- 1b. is a hidden tool also blocked? a model that calls refund at once, while it is hidden")
REFUNDS.clear(); shown.clear()
agent = create_agent(Scripted(plan=steps_plan([call("refund", order_id="B200", amount=999.0)], "Done."), seen=[]), tools=TOOLS, middleware=[gate])
out = agent.invoke(user)
print("tools offered at call 1:", shown[0], "| refunds queued:", REFUNDS, "| tool message:", repr(out["messages"][2].content))

print("--- 2. a typed final answer")
class Decision(BaseModel):
    order_id: str
    amount: float
    reason: str
def plan_typed(messages):
    n = sum(m.type == "ai" for m in messages)
    if n < len(steps): return AIMessage(content="", tool_calls=[steps[n]])
    return AIMessage(content="", tool_calls=[call("Decision", order_id="A100", amount=59.0, reason="delivered damaged")])
a2 = create_agent(Scripted(plan=plan_typed, seen=[]), tools=TOOLS, response_format=Decision)
out = a2.invoke(user)
print("keys of the result:", sorted(out.keys()))
print("structured_response:", repr(out["structured_response"]))
print("last message type :", out["messages"][-1].type, "|", repr(out["messages"][-1].content[:80]))

print("--- 3. a human decides before refund runs")
def hitl(decision_for_resume):
    REFUNDS.clear()
    ag = create_agent(Scripted(plan=steps_plan(steps, "Finished."), seen=[]), tools=TOOLS, middleware=[HumanInTheLoopMiddleware(interrupt_on={"refund": True})], checkpointer=InMemorySaver())
    cfg = {"configurable": {"thread_id": "t1"}}
    first = ag.invoke(user, cfg)
    intr = first["__interrupt__"][0].value
    print("paused. refunds so far:", REFUNDS, "| interrupt payload keys:", sorted(intr.keys()), "| action:", intr["action_requests"][0]["name"], intr["action_requests"][0]["args"], "| allowed:", intr["review_configs"][0]["allowed_decisions"])
    second = ag.invoke(Command(resume={"decisions": [decision_for_resume]}), cfg)
    tail = [(m.type, str(m.content)[:60]) for m in second["messages"][-2:]]
    print(f"resumed with {decision_for_resume['type']:<7} -> refunds: {REFUNDS} | last two messages: {tail}")
hitl({"type": "approve"})
hitl({"type": "reject", "message": "Refund needs a supervisor, ask the customer to wait."})
hitl({"type": "edit", "edited_action": {"name": "refund", "args": {"order_id": "A100", "amount": 29.5}}})
```

```text
--- 1. the tool list changes per model call: refund is hidden until calculate has been used
model call 1: tools offered = ['get_order', 'get_price', 'calculate']
model call 2: tools offered = ['get_order', 'get_price', 'calculate']
model call 3: tools offered = ['get_order', 'get_price', 'calculate']
model call 4: tools offered = ['get_order', 'get_price', 'calculate', 'refund']
model call 5: tools offered = ['get_order', 'get_price', 'calculate', 'refund']
--- 1b. is a hidden tool also blocked? a model that calls refund at once, while it is hidden
tools offered at call 1: ['get_order', 'get_price', 'calculate'] | refunds queued: [('B200', 999.0)] | tool message: 'refund of 999.0 queued for B200'
--- 2. a typed final answer
keys of the result: ['messages', 'structured_response']
structured_response: Decision(order_id='A100', amount=59.0, reason='delivered damaged')
last message type : tool | "Returning structured response: order_id='A100' amount=59.0 reason='delivered dam"
--- 3. a human decides before refund runs
paused. refunds so far: [] | interrupt payload keys: ['action_requests', 'review_configs'] | action: refund {'order_id': 'A100', 'amount': 59.0} | allowed: ['approve', 'edit', 'reject', 'respond']
resumed with approve -> refunds: [('A100', 59.0)] | last two messages: [('tool', 'refund of 59.0 queued for A100'), ('ai', 'Finished.')]
paused. refunds so far: [] | interrupt payload keys: ['action_requests', 'review_configs'] | action: refund {'order_id': 'A100', 'amount': 59.0} | allowed: ['approve', 'edit', 'reject', 'respond']
resumed with reject  -> refunds: [] | last two messages: [('tool', 'User rejected the tool call for `refund` with reason: Refund'), ('ai', 'Finished.')]
paused. refunds so far: [] | interrupt payload keys: ['action_requests', 'review_configs'] | action: refund {'order_id': 'A100', 'amount': 59.0} | allowed: ['approve', 'edit', 'reject', 'respond']
resumed with edit    -> refunds: [('A100', 29.5)] | last two messages: [('tool', 'Note: a human reviewer replaced this tool call before it ran'), ('ai', 'Finished.')]
```

**Reading the output.**

1. **A `wrap_model_call` hook can change the tools for each call.** The hook hid `refund` until the history showed that `calculate` had been used: the first three model calls were offered three tools and the fourth and fifth four. This is how you stage a workflow without a graph: a refund cannot be proposed before the amount is checked.
2. **A hidden tool still ran.** In 1b, the scripted model asked for `refund(order_id="B200", amount=999.0)` at its first call, when `refund` was not in the list it had been shown, and **the refund was queued**: the tool node holds all the tools and runs whatever name the model writes. The same would be true of a real model that has seen the tool name in a previous conversation or invents one. Hiding a tool changes what the model is *likely* to do, not what it *can* do. A guard has to be where the action happens: in the tool itself (check the state), in a `wrap_tool_call` hook, or in an approval (item 3).
3. **`response_format=Decision` added a `structured_response` key to the result**: the result had `messages` and `structured_response`, and the second held a real `Decision(order_id='A100', amount=59.0, reason='delivered damaged')` object. The framework made the schema a tool named `Decision` (the scripted model called it by name), and the last message in the list is a tool message that says "Returning structured response". The agents docs page says the validated schema is read from `result["structured_response"]`. Which strategy a real model gets (a tool like this one, or the provider's own structured output) I did not test, because it needs a provider.
4. **`HumanInTheLoopMiddleware(interrupt_on={"refund": True})` paused the run before the tool ran.** With a checkpointer (here `InMemorySaver`) the first `invoke` returned with an `__interrupt__` entry whose value has `action_requests` (here the pending `refund` call with its arguments) and `review_configs` (the allowed decisions: approve, edit, reject, respond). **No refund had been queued yet.** Resuming with `Command(resume={"decisions": [...]})` took one of three paths: approve ran the refund as proposed (59.0 queued); reject did not run it, and the model received a tool message that started "User rejected the tool call for `refund` with reason: Refund needs a supervisor…"; edit ran it with the amount the human typed (29.5 queued) and told the model, in a note, that a human replaced the call. [Human-in-the-Loop with LangGraph](../16-human-in-the-loop-with-langgraph/README.md) covers the same pause with the graph's own interrupt.

### Program 5: the same shop with real small models

`Local` is the adapter used in the tools lesson: it makes a Qwen2.5-Instruct model from `transformers` into a `BaseChatModel` that supports `bind_tools` through the model's chat template, and parses `<tool_call>` blocks from its text. The agent has a model-call limit of 8 as a safety net. Three questions, with each model: a one-tool lookup, a two-step question, and the refund. The program takes the model name as its argument.

```python
# Program 5: the same shop agent with a real local model (Qwen2.5 Instruct) behind create_agent, with a model-call limit as the safety net.
# usage: python p5.py MODEL
import json, re, sys, time, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from langchain.agents import create_agent
from langchain.agents.middleware import ModelCallLimitMiddleware
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.utils.function_calling import convert_to_openai_tool
from common import TOOLS, REFUNDS

NAME = sys.argv[1]
tok = AutoTokenizer.from_pretrained(NAME); lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
SENT = []        # prompt tokens sent at each model call (Qwen tokenizer, chat template and tool schemas included)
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
        SENT.append(ids["input_ids"].shape[1])
        with torch.no_grad(): out = lm.generate(**ids, max_new_tokens=100, do_sample=False)
        text = tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()
        calls = []
        for i, mt in enumerate(TOOL_CALL.finditer(text), 1):
            try: d = json.loads(mt.group(1)); calls.append({"name": d["name"], "args": d.get("arguments", {}), "id": f"call_{i}", "type": "tool_call"})
            except (json.JSONDecodeError, KeyError): pass
        return ChatResult(generations=[ChatGeneration(message=AIMessage(content=TOOL_CALL.sub("", text).strip(), tool_calls=calls))])


agent = create_agent(Local(), tools=TOOLS, system_prompt="You are a support agent for a shop. Use the tools for facts. Check the order and the price before you refund.", middleware=[ModelCallLimitMiddleware(run_limit=8)])
for q in ["What is the price of a toaster?", "Order A100 arrived damaged. How much money is a full refund?", "Order A100 arrived damaged. Refund it in full."]:
    SENT.clear(); REFUNDS.clear(); t0 = time.time()
    out = agent.invoke({"messages": [{"role": "user", "content": q}]})
    calls = [(c["name"], c["args"]) for m in out["messages"] if m.type == "ai" for c in m.tool_calls]
    print(f"Q: {q!r}\n   tool calls : {calls}\n   prompt tokens per model call: {SENT} (total {sum(SENT)})\n   refunds    : {REFUNDS}\n   final      : {out['messages'][-1].content[:160]!r} ({time.time()-t0:.0f}s)")
```

Output with the 1.5B model:

```text
Q: 'What is the price of a toaster?'
   tool calls : [('get_price', {'item': 'toaster'})]
   prompt tokens per model call: [398, 445] (total 843)
   refunds    : []
   final      : 'The price of a toaster is $34.50.' (15s)
Q: 'Order A100 arrived damaged. How much money is a full refund?'
   tool calls : [('get_order', {'order_id': 'A100'}), ('get_price', {'item': 'damaged product'})]
   prompt tokens per model call: [406, 503] (total 909)
   refunds    : []
   final      : 'The order A100 contains two kettles that were paid for at $59.0. The status indicates that the delivery was damaged. For a full refund, we need to know the pric' (33s)
Q: 'Order A100 arrived damaged. Refund it in full.'
   tool calls : [('refund', {'order_id': 'A100', 'amount': None})]
   prompt tokens per model call: [404, 492] (total 896)
   refunds    : []
   final      : 'It seems there was an issue with the amount parameter. Could you please provide me with the correct amount that needs to be refunded?' (20s)
```

Output with the 0.5B model:

```text
Q: 'What is the price of a toaster?'
   tool calls : [('get_price', {'item': 'toaster'})]
   prompt tokens per model call: [398, 445] (total 843)
   refunds    : []
   final      : 'The current price of a toaster is $34.50.' (5s)
Q: 'Order A100 arrived damaged. How much money is a full refund?'
   tool calls : []
   prompt tokens per model call: [406] (total 406)
   refunds    : []
   final      : 'To provide a refund, I need to know the total cost of the items in the order (including any damage). Could you please check the order details and provide me wit' (5s)
Q: 'Order A100 arrived damaged. Refund it in full.'
   tool calls : []
   prompt tokens per model call: [404] (total 404)
   refunds    : []
   final      : "To address this issue, I will first check if there's any available refundable order ID. Then, I'll proceed with the refund process using the `refund` function. " (5s)
```

**Reading the outputs.**

- **Both models answered the one-tool question correctly**: `get_price` with the item "toaster", then an answer of $34.50 (it matches the made-up price table; the real prompt for the first call was 398 tokens, of which the schemas of the four tools and the system prompt make up nearly all, because the question itself is a dozen).
- **For the two-step question the models split.** The 1.5B model made two calls in one reply (only two prompts were sent): `get_order` (correct) and `get_price` with the item "damaged product" (a wrong argument), and then wrote an answer that restated the order and said that it needed to know the price: it did not call `calculate`, and in the part of the answer printed it did not state the refund amount. The 0.5B model made **no tool call** and asked the user for the details that the order tool would have given it.
- **For the refund, the 1.5B model called `refund` with `amount: None`.** The tool node validated the arguments, raised a validation error as a message to the model, and the model asked the user for the amount: **no refund was queued**. That is the schema guard working. It is also what the tool lesson found: the framework repairs a malformed call but does not know whether a well-formed one is wise. The 0.5B model made no call and talked about a plan.
- **The first prompt of every run was about 400 tokens before the user said anything of substance**, which is the cost of four tools and a system prompt on this model's template. Tool schemas are paid for on every call.
- **Nothing here ran away**, because these models are conservative with tools; the limit middleware was a safety net and it was never reached. A model that repeats a call (the 0.5B model in the tools lesson repeated an invalid call three times) would have reached it.
- **Timing**: 5 to 33 seconds per question on this CPU with plain `transformers`. It says nothing about hosted models.

What this does and does not show: it shows that the machinery runs with a real model and where small models fail (a wrong argument, an unfinished chain, no call at all). It does not show that a larger or hosted model does better; that is the usual experience and I did not test it, because it needs a key.

### Program 6: do the older entry points warn?

The last program constructs each entry point and prints the warnings it raised, apart from the community sunset notice that every import prints.

```python
# Program 6: do the older entry points warn? Construct each one with the scripted model and print the warnings.
import warnings
from common import *
def attempt(label, fn):
    with warnings.catch_warnings(record=True) as w:
        warnings.simplefilter("always")
        try: fn(); status = "built"
        except Exception as e: status = f"FAILED {type(e).__name__}: {str(e)[:60]}"
    msgs = sorted({f"{x.category.__name__}: {str(x.message)[:260]}" for x in w if "sunset" not in str(x.message)})
    print(f"{label:<46} {status} | warnings: {msgs or 'none'}")
m = Scripted(plan=steps_plan([]), seen=[])
from langchain_classic.agents import initialize_agent, AgentType
attempt("langchain_classic initialize_agent", lambda: initialize_agent(TOOLS, m, agent=AgentType.ZERO_SHOT_REACT_DESCRIPTION))
from langgraph.prebuilt import create_react_agent
attempt("langgraph.prebuilt.create_react_agent", lambda: create_react_agent(m, TOOLS))
from langchain.agents import create_agent
attempt("langchain.agents.create_agent", lambda: create_agent(m, tools=TOOLS))
```

```text
langchain_classic initialize_agent             FAILED ValueError: ZeroShotAgent does not support multi-input tool refund. | warnings: ['LangChainDeprecationWarning: Use `langchain.agents.create_agent` for new applications. It provides a more flexible agent factory with middleware support, structured output, and integration with LangGraph for persistence, streaming, and human-in-the-loop workflows. Migration guide: https:/']
langgraph.prebuilt.create_react_agent          built | warnings: ['LangGraphDeprecatedSinceV10: create_react_agent has been moved to `langchain.agents`. Please update your import to `from langchain.agents import create_agent`. Deprecated in LangGraph V1.0 to be removed in V2.0.']
langchain.agents.create_agent                  built | warnings: none
```

**Reading the output.** Two findings. `initialize_agent` with the zero-shot ReAct type **failed to build** with this tool set: "ZeroShotAgent does not support multi-input tool refund", because that agent type accepts only tools with one string input, and `refund` has two arguments. It also prints a deprecation notice that says to use `langchain.agents.create_agent` and links to the migration guide. `langgraph.prebuilt.create_react_agent` still builds and prints its deprecation (removal in LangGraph V2.0). `create_agent` built with no warning.

---

## 5. Practical CLI Workflows: Checking an Agent Without a Model

### Step 1: find out where the entry points live on your version

```text
$ python imp.py
```

```python
import warnings; warnings.simplefilter("ignore")
for stmt in ["from langchain.agents import create_agent", "from langchain.agents import AgentExecutor", "from langchain.agents import create_tool_calling_agent", "from langchain.agents import initialize_agent", "from langchain_classic.agents import AgentExecutor, create_tool_calling_agent, create_react_agent", "from langgraph.prebuilt import create_react_agent", "from langchain.agents.middleware import ModelCallLimitMiddleware, ToolCallLimitMiddleware, HumanInTheLoopMiddleware"]:
    try: exec(stmt); print("ok     ", stmt)
    except Exception as e: print("FAILS  ", stmt, "->", type(e).__name__)
```

```text
ok      from langchain.agents import create_agent
FAILS   from langchain.agents import AgentExecutor -> ImportError
FAILS   from langchain.agents import create_tool_calling_agent -> ImportError
FAILS   from langchain.agents import initialize_agent -> ImportError
ok      from langchain_classic.agents import AgentExecutor, create_tool_calling_agent, create_react_agent
ok      from langgraph.prebuilt import create_react_agent
ok      from langchain.agents.middleware import ModelCallLimitMiddleware, ToolCallLimitMiddleware, HumanInTheLoopMiddleware
```

Run it after each upgrade. The pattern to remember: `create_agent` and the middleware are in `langchain`, and everything older is in `langchain_classic` or deprecated in `langgraph.prebuilt`.

### Step 2: print the graph of an agent you did not write

```text
$ python -c "from myapp import agent; g = agent.get_graph(); print([n for n in g.nodes]); print([(e.source, e.target, bool(e.conditional)) for e in g.edges])"
```

`myapp` is your module. The result tells you which nodes the middleware added (each `before_model` or `after_model` hook is a node of its own) before you read any configuration.

### Step 3: read the limits an agent was built with

There is no single call that prints them, so read them from the three places: the `recursion_limit` you pass at every `invoke` or `stream` (`agent.invoke(x, {"recursion_limit": 20})`), the list you pass as `middleware=` (look for `ModelCallLimitMiddleware` and `ToolCallLimitMiddleware` and their `exit_behavior`), and the environment variable `LANGGRAPH_DEFAULT_RECURSION_LIMIT`, which the engine reads for graphs that do not set their own (I found it by reading `langgraph/_internal/_config.py`, where the fallback is 10007; `create_agent` sets 9,999 for itself in its factory). A review checklist for any agent PR: is there a recursion limit? Is there a model-call limit? What does each do when it fires?

### Step 4: replay a failure with a scripted model

Take a failure from a log: the sequence of tool calls the real model made. Write it as a `steps_plan` list and run it against your real agent with the real tools (or fakes of them). It reproduces the run without the model's randomness and without a bill. When it ends the way the real run ended, add the breaker or the limit and run it again to see it end sooner.

---

## 6. Going Deeper

**What a step is.** The recursion limit counts graph supersteps. Each model call is one and each tools node execution is one, so a limit of 8 allows 4 laps. The lab prints the exact relation: with an even limit the last tool run **does happen** before the error, and with an odd limit it does not, so a tool with a side effect can run in a call whose result you will never see because the run ended in an exception. For an irreversible tool this matters more than the token cost: put the limit's slack in your head when you set it, or end the loop with a hook that returns a message before the tool node runs.

**Cost grows with the square of the number of laps.** Program 2's 5,000 calls sent 50,010,000 tokens, which is the area under a line: call *n* carries *n* laps. The lab measures the effect at smaller sizes: 20 calls sent 13,360 tokens, 40 calls sent 54,720, so doubling the laps multiplied the cost by 4.1. A hard cap on laps is therefore a cap on cost with a power of two in it, and the cap you choose matters more than it looks. The memory lesson's techniques (trim, summarise) cut the slope; they do not remove the square.

**Completion probability of a chain of steps.** If each step of an agent succeeds with probability *p*, and steps fail independently (an assumption that is false in practice, since a failure tends to make the next one likelier), a run of *K* steps succeeds with *p* to the power *K*. For `p = 0.95` and 10 steps that is 0.60, and for `p = 0.99` it is 0.90. This is arithmetic, not a measurement of any model. It is the reason to reduce the number of steps: a tool that does the work of three tools, or a code path that skips the model for the easy case, adds more reliability than a better prompt.

**The tool limit is for the tool.** The lab's last step uses `ToolCallLimitMiddleware(tool_name="refund", run_limit=1)`: a per-tool limit protects one dangerous tool from repetition while the rest of the loop goes on. The three `exit_behavior` values are different contracts, and the lab shows each.

**What I did not run.** The built-in list on the middleware page opened for this lesson has twenty-two entries, among them tool retry, model retry, model fallback, summarization, PII detection, a to-do list, an LLM tool selector, a model router, tool search, a shell tool, file search, context editing and an LLM tool emulator. I ran the model-call limit, the tool-call limit and human-in-the-loop here. The others, including summarization, I only listed from the documentation and from the names that import on this install. Each has a configuration that needs its own test, and some need a real model or a service to say anything. Do not assume a middleware does what its name says until you have run it with a failing model, the way Program 2 did.

**What stays in the model.** None of the guards in this lesson improves the model's decision. The limits and breakers contain a bad decision, the approval step catches it, the schemas reject the malformed ones, and the typed answer forces a shape. If the model chooses the wrong tool, writes the wrong argument or stops too early, the framework cannot know. That is why the lab-style tests with scripted failures matter, and why a measured evaluation of the model on your tasks (the evaluation lessons of this course) is the other half of the work.

**Subagents, to-do lists and planning.** The docs list a to-do middleware and a subagent middleware, and the AI Agents track covers planning and delegation as patterns. A plan-and-execute agent is a more elaborate version of the same loop, with the same needs for limits. I did not build one here.

**Where the next lessons start.** The model-and-tools loop is a two-node graph. When you need a loop that is not that shape (a fixed review step after the model, a branch that depends on a field of your state, two agents handing work to each other), you write the graph yourself. The next lesson says what the limits of chains and prebuilt agents are, and the lesson after it builds a graph from nodes and state.

---

## 7. Hands-On Lab: Count the Steps, Meter the Cost, Limit One Tool

**Goal.** Measure how the recursion limit counts, how the tokens grow with the number of laps, and what a per-tool limit does. Outputs below are from the lab code, run on this machine.

### Step 1 and Step 2: the recursion limit, and the cost of a longer loop

The first sweep uses a model that never stops and a tool that counts how often it ran. The second sweep lets the loop run for longer and sums the tokens sent. The tool returns a fixed paragraph.

```python
# Lab: how the recursion limit counts, and how the tokens sent grow when a loop is allowed to run.
import warnings; warnings.simplefilter("ignore")
from langchain.agents import create_agent
from langchain_core.messages import AIMessage
from langchain_core.tools import tool
from common import Scripted, call, ENC
RUNS = []
@tool
def lookup(q: str) -> str:
    """Return a fixed paragraph for any query."""
    RUNS.append(1)
    return "Support paragraph. " + "The kettle ships in a recycled box with a manual, a descaling tablet and a two year guarantee card. " * 3
def stubborn(messages): return AIMessage(content="", tool_calls=[call("lookup", q="kettle")])
print("Step 1: recursion_limit against model calls (a model that never stops)")
for n in (1, 2, 3, 5, 8, 9, 20):
    RUNS.clear(); m = Scripted(plan=stubborn, seen=[]); ag = create_agent(m, tools=[lookup])
    try: ag.invoke({"messages": [{"role": "user", "content": "kettle?"}]}, {"recursion_limit": n}); r = "returned"
    except Exception as e: r = type(e).__name__
    print(f"  recursion_limit={n:>2}: model calls {len(m.seen):>2}, tool runs {len(RUNS)}, result {r}")
print(f"Step 2: tokens sent to the model as the loop is allowed to run longer (one tool result is {len(ENC.encode(lookup.invoke({'q': 'x'})))} tokens)")
RUNS.clear()
for n in (10, 20, 40, 80):
    m = Scripted(plan=stubborn, seen=[]); ag = create_agent(m, tools=[lookup])
    try: ag.invoke({"messages": [{"role": "user", "content": "kettle?"}]}, {"recursion_limit": n})
    except Exception: pass
    print(f"  limit {n:>2}: {len(m.seen):>2} model calls | last call sent {m.seen[-1]:>5,} tokens | all calls together {sum(m.seen):>7,}")
```

```text
Step 1: recursion_limit against model calls (a model that never stops)
  recursion_limit= 1: model calls  1, tool runs 0, result GraphRecursionError
  recursion_limit= 2: model calls  1, tool runs 1, result GraphRecursionError
  recursion_limit= 3: model calls  2, tool runs 1, result GraphRecursionError
  recursion_limit= 5: model calls  3, tool runs 2, result GraphRecursionError
  recursion_limit= 8: model calls  4, tool runs 4, result GraphRecursionError
  recursion_limit= 9: model calls  5, tool runs 4, result GraphRecursionError
  recursion_limit=20: model calls 10, tool runs 10, result GraphRecursionError
Step 2: tokens sent to the model as the loop is allowed to run longer (one tool result is 70 tokens)
  limit 10:  5 model calls | last call sent   283 tokens | all calls together     715
  limit 20: 10 model calls | last call sent   633 tokens | all calls together   3,180
  limit 40: 20 model calls | last call sent 1,333 tokens | all calls together  13,360
  limit 80: 40 model calls | last call sent 2,733 tokens | all calls together  54,720
```

**Reading.**

- **Step 1**: at the odd limits 3, 5 and 9 the model was called 2, 3 and 5 times and the tool ran 1, 2 and 4 times, so the tool call requested by the last model call did **not** run. At the even limits 2, 8 and 20 the model was called 1, 4 and 10 times and the tool ran 1, 4 and 10 times: the last requested tool call **did** run before the error. The only difference is where the cap falls in the lap. Both end in `GraphRecursionError`, so the exception does not tell you whether the last action happened.
- **Step 2**: the tool result is 70 tokens. With 5 model calls the last call sent 283 tokens and all calls together 715. With 10 calls the total is 3,180, with 20 it is 13,360 and with 40 it is 54,720. Doubling the number of calls multiplied the tokens sent by about four each time (4.4, 4.2 and 4.1). That is the quadratic growth of Program 2's 50 million.

### Step 3: hide a tool, then call it

Take Program 4's `gate` hook and the call in section 1b. Change the hidden tool's arguments and the amount, and confirm that the refund is queued. Then add an `after`-style guard **inside** the `refund` tool (it reads the order and refuses an amount above what was paid) and run it again. The guard belongs where the action is.

### Step 4: count the tokens of your own agent's first call

Print the messages and the tool schemas of your agent's first model call (with the scripted model's `seen` list for the messages, and `convert_to_openai_tool` for each tool), and add them. In Program 5 the first prompt of a four-tool shop agent was about 400 tokens before the customer typed anything of substance. Multiply by your expected laps.

### Change one thing and predict

In Program 4's refund scenario, a model asks for the `refund` tool three times with slightly different amounts (59.0, 59.01, 59.02) and then for `get_order`. Run it with `ToolCallLimitMiddleware(tool_name="refund", run_limit=1)` and each of the three `exit_behavior` values. **Predict**, for each: how many refunds are queued, how many model calls happen, and what the run returns.

<details>
<summary>Answer</summary>

The lab code and its output are real:

```python
# Lab, change one thing: a per-tool limit on the dangerous tool.
import warnings; warnings.simplefilter("ignore")
from langchain.agents import create_agent
from langchain.agents.middleware import ToolCallLimitMiddleware
from common import *
steps = [call("refund", order_id="A100", amount=59.0), call("refund", order_id="A100", amount=59.01), call("refund", order_id="A100", amount=59.02), call("get_order", order_id="A100")]
for kw in ({"exit_behavior": "continue"}, {"exit_behavior": "end"}, {"exit_behavior": "error"}):
    REFUNDS.clear(); m = Scripted(plan=steps_plan(steps, "Finished."), seen=[])
    ag = create_agent(m, tools=TOOLS, middleware=[ToolCallLimitMiddleware(tool_name="refund", run_limit=1, **kw)])
    try:
        out = ag.invoke({"messages": [{"role": "user", "content": "refund A100"}]})
        tm = [str(x.content)[:58] for x in out["messages"] if x.type == "tool"]
        print(f"{kw['exit_behavior']:<9} refunds queued {REFUNDS} | model calls {len(m.seen)} | tool messages {tm} | last: {out['messages'][-1].content[:50]!r}")
    except Exception as e: print(f"{kw['exit_behavior']:<9} refunds queued {REFUNDS} | model calls {len(m.seen)} | RAISED {type(e).__name__}: {str(e)[:60]}")
```

```text
continue  refunds queued [('A100', 59.0)] | model calls 5 | tool messages ['refund of 59.0 queued for A100', "Tool call limit exceeded. Do not call 'refund' again.", "Tool call limit exceeded. Do not call 'refund' again.", 'A100: 2 x kettle, paid 59.0, status delivered damaged'] | last: 'Finished.'
end       refunds queued [('A100', 59.0)] | model calls 2 | tool messages ['refund of 59.0 queued for A100', "Tool call limit exceeded. Do not call 'refund' again."] | last: "'refund' tool call limit reached: run limit exceed"
error     refunds queued [('A100', 59.0)] | model calls 2 | RAISED ToolCallLimitExceededError: 'refund' tool call limit reached: run limit exceeded (2/1 ca
```

In all three cases **exactly one refund was queued** (59.0): the limit is applied per tool, and the second and third calls were blocked. The differences are in what happens next. With `continue` the blocked calls got the message "Tool call limit exceeded. Do not call 'refund' again.", the model went on to its fourth call (`get_order`, which ran normally) and ended with its final answer: 5 model calls. With `end` the run stopped at the first blocked call, after 2 model calls, and the last AI message explains that the limit was reached. With `error` the run raised `ToolCallLimitExceededError` after 2 model calls, so the caller gets an exception and the first refund has **already happened**: raising does not roll anything back. If you chose `error` for a tool with side effects, your caller must know that the earlier calls took effect.
</details>

### Stretch

Write a `wrap_tool_call` hook for `refund` that refuses (returns an error tool message, does not call the handler) when the amount is above what the order paid, and a `before_model` hook that ends the run when two refunds for the same order have been attempted. Run the scripted three-refund model against both and decide which guard fired first. No solution is given.

### What you should have noticed

The default limit of an agent built with `create_agent` is large enough to cost real money, and the cost grows with the square of the laps. Each guard answers a different question and each has an `end` or `error` form with different consequences. A hidden tool is not a blocked tool. A human-approval step is the only guard in the lesson that is not code you wrote about the model: it is a person. And the framework contains the model's mistakes; it does not make the model right.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: An agent run took hours and the bill was far above the estimate.</b></summary>

**Situation.** An agent built with `create_agent` with no extra configuration was given a task its tools could not do, and the model kept repeating a failing call. The run ended with a `GraphRecursionError` message that mentions 9,999.

**Question.** What do you check and what do you change?

**Answer.** Check what limit the agent was built with. On langchain 1.7.1 `create_agent` sets 9,999 steps, so the first line of Program 2 is the expected outcome and not a bug. Add a model-call limit sized to the longest legitimate task (`ModelCallLimitMiddleware(run_limit=...)`), pass a `recursion_limit` at every `invoke` (a tool run counts as a step, so allow twice the laps), and add a repeat breaker for identical consecutive calls. Reproduce the runaway with a scripted model (Program 2's `stubborn`) so the test needs no key. Choose `end` or `error` on purpose, and check which tools have side effects, since the lab showed that the last tool may run before the exception.
</details>

<details>
<summary><b>Checkpoint 2: A tool that should not have been available was called.</b></summary>

**Situation.** A team hides a destructive tool from the model until a condition holds, using a `wrap_model_call` hook. A log shows the tool being executed while the condition was false.

**Question.** Why did it run, and what is the right control?

**Answer.** The hook changes only the list of tools the model is shown. The tool node holds every tool and runs any name the model writes, as case 1b of Program 4 measured (a refund of 999.0 was queued while the tool was hidden). Put the condition where the action happens: inside the tool (read the state or the runtime and refuse), in a `wrap_tool_call` hook, or in a `HumanInTheLoopMiddleware` approval for that tool. Keep the hook as a way to reduce wrong attempts, and test the guard itself with a scripted model that asks for the hidden tool directly.
</details>

<details>
<summary><b>Checkpoint 3: Old code returns "Agent stopped due to max iterations." to users.</b></summary>

**Situation.** A service built on `AgentExecutor` sometimes shows users the sentence "Agent stopped due to max iterations." as the answer. It is being migrated to `create_agent`.

**Question.** What changes in the behaviour, and how do you check the migration?

**Answer.** The old executor returns that sentence as its `output` when it hits `max_iterations` (15 by default), with no exception and no flag (Program 3). The new agent has no such default: its limit is 9,999 steps, and a limit you add ends with a message (`end`) or an exception (`error`) that you choose. Migrate the behaviour on purpose: pick the exit for each limit, make the caller treat a limit message differently from an answer (an error exit or a field), and write a scripted test for each exit. Also check what else the old code relied on: `handle_parsing_errors` is unneeded with native tool calls, and `early_stopping_method="generate"` was never supported by the tool-calling agent.
</details>

---

## Key takeaways

- **What is `create_agent`?** A compiled graph with a model node and a tools node, wired in a loop and configurable with middleware. The nodes printed on this install are `__start__`, `model`, `tools` and `__end__`.
- **What ends a loop that does not stop?** On langchain 1.7.1, by default only the recursion limit of 9,999 steps, which in a stubborn loop meant 5,000 model calls and at least 50 million tokens sent. Set a lower `recursion_limit` and a `ModelCallLimitMiddleware` on every agent.
- **Does a tool-call limit stop a loop?** Not by default. With `exit_behavior="continue"` it blocks the extra calls and the model keeps asking, so the run still hit the recursion limit. Use `end` or `error`, or a hook that ends the run.
- **Why does cost grow so fast in a long loop?** Every call carries the whole history, so the tokens sent grow with the square of the laps: 20 calls sent 13,360 tokens and 40 calls sent 54,720.
- **Is hiding a tool the same as blocking it?** No. A model that asked for a hidden tool still ran it and the refund was queued. Guard in the tool, in a `wrap_tool_call` hook or with human approval.
- **What does human approval give you?** A pause before the tool runs with approve, edit, reject and respond as decisions, and no side effect until a decision arrives. It needs a checkpointer.
- **What changed from the old `AgentExecutor`?** It moved to `langchain-classic`, its default cap was 15 iterations, it returned the sentence "Agent stopped due to max iterations." as the answer, and the text-scratchpad agent let a markdown fence change a tool's input.
- **What do small real models show?** They fail in different places (a wrong argument, no call, a missing amount), so run your agent with the model you will deploy and a scripted test for every guard.

---

## Glossary: terms in one line

- **agent**: a model that calls tools in a loop until it writes an answer with no tool call.
- **create_agent**: the LangChain 1.x function that builds that loop as a graph with middleware hooks.
- **recursion limit**: the cap on graph steps in one run; a model call or a tool run each counts as one step.
- **middleware**: code that runs around the model call or the tool call, such as a limit, a hook or an approval step.
- **exit behavior**: what a limit does when it fires: `end` returns a message, `error` raises, `continue` only blocks the call.
- **AgentExecutor**: the older loop class, now in `langchain-classic`, with a default of 15 iterations.
- **scratchpad**: the text of earlier thoughts and tool results that the old text-based agent pasted back into its prompt.
- **structured response**: a typed result of the run, read from `structured_response`, produced by a `response_format`.
- **interrupt**: a pause in a run that waits for a human decision, resumed with a `Command`.
- **superstep**: one step of the graph engine, used by the recursion limit.

---

## Further Reading & Sources

Opened for this lesson on 2026-12-28:

- [LangChain docs: agents](https://docs.langchain.com/oss/python/langchain/agents) - the definition of an agent, the 9,999 step limit, structured output, middleware as the customisation primitive.
- [LangChain docs: built-in middleware](https://docs.langchain.com/oss/python/langchain/middleware/built-in) - the list of prebuilt middleware, including the model call limit, tool call limit and human-in-the-loop.
- [LangChain docs: what is new in LangChain v1](https://docs.langchain.com/oss/python/releases/langchain-v1) and [the migration guide](https://docs.langchain.com/oss/python/migrate/langchain-v1) - `create_agent` replaces `create_react_agent`, and older helpers moved to `langchain-classic`.
- [LangChain docs: short-term memory](https://docs.langchain.com/oss/python/langchain/short-term-memory) and [tools](https://docs.langchain.com/oss/python/langchain/tools) - the checkpointer and tool pages that the loop builds on.
- Source of the installed packages, read while writing: `langchain/agents/factory.py` (the 9,999 recursion limit) and `langgraph/_internal/_config.py` (the engine's own default and its environment variable).
- The shop, the tools, every scripted failure and every number in the programs: this lesson. Nothing in it comes from a real incident or a real company.

## Next

[Why LangGraph: The Limits of Chains](../11-why-langgraph-the-limits-of-chains/README.md)
