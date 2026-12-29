# Models and Messages

> **Prerequisites:** [LangChain Architecture Overview](../01-langchain-architecture-overview/README.md) and [Chat Completions Deep Dive](../../06-openai-and-the-model-landscape/01-chat-completions-deep-dive/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Chat Models in LangChain:**
> **A chat model is a function from a list of messages to one `AIMessage`, and the list has rules.** The messages are typed objects (`SystemMessage`, `HumanMessage`, `AIMessage`, `ToolMessage`), the model is a `Runnable` with `invoke`, `stream` and `batch`, and the only rule that bites in practice is this one: a `ToolMessage` must answer a tool call, by id, of an `AIMessage` that stands before it. Any code that cuts, trims or rebuilds a conversation has to keep each tool call together with its result, or the provider refuses the request.

---

After this lesson you can build a conversation out of the four message types and convert it to and from the OpenAI dict format, call a chat model through `invoke`, `stream` and `batch`, read the text, the tool calls, the finish reason and the token usage from the result, add streamed chunks into one message, trim a history without orphaning a tool result, limit concurrency and request rate, and fall back to a second model on a provider error. Every program runs offline. Some use LangChain's own scripted chat models, some use `ChatOpenAI` pointed at a small local `http.server` that follows the documented chat-completions shape. **No provider produced any output in this lesson**, and every output says which of the two stand-ins made it.

**Versions of every run:** Python 3.12.14, `langchain` 1.7.1, `langchain-core` 1.9.7, `langchain-openai` 1.8.11, `langgraph` 1.3.6, run on 2026-12-28 on a Windows laptop (this machine).

## 1. The question this lesson answers

Every later lesson of the track passes messages to a model and reads messages back. So the question is: **what are the exact objects that go in and come out, what does the framework do with them on the way to the provider, and which mistakes in building the list does the provider punish?**

The question has a practical side that this lesson insists on. Conversations get long, so every real program cuts them: it keeps the last few messages, drops the oldest, or summarises. Cutting a list of messages by position is where the sharp edge is, because a tool call and its result are two messages that must stay together. The lesson shows the failure with a program, shows the framework's tool for avoiding it, and gives you the check to put in a test.

---

## 2. Visual Mental Models

### What goes in and what comes out

```mermaid
flowchart TD
    A["A list of messages: system, human, ai, tool"] --> B["Chat model: a Runnable that serialises them for one provider"]
    B --> C["One AIMessage: text, tool calls, usage, finish reason"]
    C --> D["Your code appends it, runs any tool, appends a ToolMessage"]
    D --> A
```

The loop in the diagram is the whole of an agent seen from the message side. The model never remembers anything: each call gets the full list, and the list is the memory. Lesson 07 returns to this. For now the point is that the list is plain data that your code builds, and that three of the four message types are produced by you and one by the model.

### The tool-call rule

```mermaid
flowchart TD
    A["AIMessage with tool_calls: id call_1"] --> B["ToolMessage with tool_call_id call_1"]
    B --> C["AIMessage: the answer that uses the result"]
    X["ToolMessage call_1 with no AIMessage before it"] -- "provider answers 400" --> E["The request is refused"]
```

The rule has two directions. Every tool call should get a result, and every result needs the call before it. The documentation of the messages page puts the second half as: `tool_call_id` "Must match the ID of the tool call" in the `AIMessage`; the OpenAI reference describes the field as the "Tool call that this message is responding to". A history that was cut in the middle of such a pair breaks the second half, and Program 5 reproduces it.

### The four message types

| Type | Written by | Main fields | Role in the OpenAI dict |
| :--- | :--- | :--- | :--- |
| `SystemMessage` | you | `content` | `system` |
| `HumanMessage` | the user, via you | `content` (text or blocks) | `user` |
| `AIMessage` | the model | `content`, `tool_calls`, `usage_metadata`, `response_metadata`, `id` | `assistant` |
| `ToolMessage` | your tool runner | `content` (a string), `tool_call_id`, `name`, `status`, `artifact` | `tool` |

The messages page describes `artifact` as "additional data not sent to the model but can be accessed programmatically": the place to keep a full result (a table, a file path) while the model only sees the text in `content`. Programs 1 and 3 show the other fields in use.

---

## 3. Worked Example: One Tool Turn, Message by Message

> [!NOTE]
> **Constructed, not real.** The question and the tool are made up for the lesson. The messages shown below are the ones that Program 1 builds and prints.

The user asks "What is 2 + 3?". The conversation is a list of five messages by the end of the turn.

1. `SystemMessage("Answer briefly.")`: set by the program, once, at the start.
2. `HumanMessage("What is 2 + 3?")`: the user's question.
3. `AIMessage("", tool_calls=[{"name": "add", "args": {"a": 2, "b": 3}, "id": "call_1"}])`: the model's first reply is not text. It is a request: call `add` with these arguments and label the request `call_1`. The text is empty because the model did not write any.
4. `ToolMessage("5", tool_call_id="call_1", name="add")`: the program ran `add(2, 3)` and puts the result into a message tied to `call_1`. The content is a string, even for a number.
5. `AIMessage("2 + 3 = 5.")`: the second model call, whose input was messages 1 to 4, produces the answer.

Two model calls, one tool call, five messages. If you look at the list after message 4, you see the invariant: message 4 has a tool call id that matches a tool call of message 3, which stands before it.

**How the list gets cut, and what breaks.** Suppose the history is long, and a developer keeps "the system message and the last two messages". The last two messages here are 4 and 5, so the list becomes `[1, 4, 5]`: a result with no call before it. The provider has no way to know what `call_1` refers to, and a request in this shape is refused with a `400`. In the second half of the lesson the same list is cut by position and by `trim_messages`, and the first is invalid while the second is valid.

**What the example does not show.** It does not say anything about whether a real model would answer `2 + 3 = 5.` or would call a tool at all; that is model behaviour. All the messages above are written by the program, which is the point of the example: the list is yours.

**Where it goes wrong, and the fix.** The mistake is to treat the history as a list of equal items, so that any slice is as good as another. The fix is to cut on turn boundaries (a turn begins with a human message and includes everything up to the next human message) and to add a test that runs a checker over the trimmed list, as `orphans` does in Program 5.

---

## 4. Runnable Python Example: Messages, Scripted Models, the Wire, Chunks, Trimming and Limits

Every program is a plain block: they need `langchain-core` and, where named, `langchain-openai`. Outputs are pasted from real runs of exactly the code shown, on the versions above. Where a program uses a local server it says so, and the output is labelled "from a local stand-in that follows the documented shape, not from the provider".

### Program 1: the message types and the dict format

```python
# messages.py - the message types, the OpenAI dict form they convert to and from, and the tool_call_id link. No model, no network.
import json, warnings; warnings.simplefilter("ignore")
from langchain_core.messages import (SystemMessage, HumanMessage, AIMessage, ToolMessage, convert_to_messages, convert_to_openai_messages)

def show(m): return {k: v for k, v in m.model_dump().items() if k not in ("id", "additional_kwargs", "response_metadata") and v not in (None, [])}

history = [SystemMessage("Answer briefly."),
           HumanMessage("What is 2 + 3?"),
           AIMessage("", tool_calls=[{"name": "add", "args": {"a": 2, "b": 3}, "id": "call_1"}]),
           ToolMessage("5", tool_call_id="call_1", name="add"),
           AIMessage("2 + 3 = 5.")]
for m in history: print(f"{type(m).__name__:<13}", show(m))

print("\ncontent_blocks of the tool-calling AIMessage:", history[2].content_blocks)
print("tool call ids line up:", history[2].tool_calls[0]["id"] == history[3].tool_call_id)

wire = convert_to_openai_messages(history)
print("\nOpenAI form of the 3rd message :", json.dumps(wire[2]))
print("OpenAI form of the 4th message :", json.dumps(wire[3]))
back = convert_to_messages(wire)
print("round trip keeps the types      :", [type(m).__name__ for m in back])
print("a bare string and a tuple       :", [type(m).__name__ for m in convert_to_messages(["hi", ("system", "be brief")])])
```

Output:

```text
SystemMessage {'content': 'Answer briefly.', 'type': 'system'}
HumanMessage  {'content': 'What is 2 + 3?', 'type': 'human'}
AIMessage     {'content': '', 'type': 'ai', 'tool_calls': [{'name': 'add', 'args': {'a': 2, 'b': 3}, 'id': 'call_1', 'type': 'tool_call'}]}
ToolMessage   {'content': '5', 'type': 'tool', 'name': 'add', 'tool_call_id': 'call_1', 'status': 'success'}
AIMessage     {'content': '2 + 3 = 5.', 'type': 'ai'}

content_blocks of the tool-calling AIMessage: [{'type': 'tool_call', 'id': 'call_1', 'name': 'add', 'args': {'a': 2, 'b': 3}}]
tool call ids line up: True

OpenAI form of the 3rd message : {"role": "assistant", "tool_calls": [{"type": "function", "id": "call_1", "function": {"name": "add", "arguments": "{\"a\": 2, \"b\": 3}"}}], "content": ""}
OpenAI form of the 4th message : {"role": "tool", "name": "add", "tool_call_id": "call_1", "content": "5"}
round trip keeps the types      : ['SystemMessage', 'HumanMessage', 'AIMessage', 'ToolMessage', 'AIMessage']
a bare string and a tuple       : ['HumanMessage', 'SystemMessage']
```

The `show` helper hides the auto-generated `id`: in these versions every message gets an id such as `lc_` followed by a uuid when it is created, which is useful for edits and traces but different on every run. The `AIMessage` for a tool call has empty `content` and a `tool_calls` list whose entries gained a `type` of `tool_call`. `content_blocks` presents the same message in the standard, provider-independent block format: a block of `type` `tool_call`. The messages page says that `content_blocks` "parses `content` into a standard, type-safe representation" and is "not a replacement" for `content`, so existing code that reads `content` keeps working.

The OpenAI form is what the OpenAI-compatible providers expect: the assistant message carries `tool_calls` whose `arguments` is a **JSON string**, not a dict, and the tool message carries `role` `tool` with the same `tool_call_id`. The conversion goes both ways and keeps the types, and `convert_to_messages` also accepts a bare string (a human message) and a `(role, text)` tuple, which is why `model.invoke("hi")` works: a string is converted for you.

### Program 2: three scripted chat models

Three ways to get a chat model without a provider. They are real framework objects and the answers are scripted, not generated. The third is a small class of your own, and it is the one the later lessons use when they need a model that calls a tool and then answers.

```python
# fakes.py - three scripted stand-ins for a chat model. The framework around them is real; the answers are scripted, not generated.
import warnings; warnings.simplefilter("ignore")
from typing import Any
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.language_models.fake_chat_models import FakeListChatModel, GenericFakeChatModel
from langchain_core.messages import AIMessage, BaseMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult

# 1. FakeListChatModel: returns its responses in order, then starts again
fl = FakeListChatModel(responses=["first", "second"])
print("FakeList :", [fl.invoke("x").content for _ in range(3)])

# 2. GenericFakeChatModel: an iterator of messages; it streams a text answer word by word
gf = GenericFakeChatModel(messages=iter([AIMessage("the quick brown fox"), AIMessage("", tool_calls=[{"name": "add", "args": {"a": 1, "b": 2}, "id": "c1"}])]))
print("Generic  :", [c.content for c in gf.stream("x")], "| next answer's tool_calls:", gf.invoke("x").tool_calls)

# 3. your own BaseChatModel: a tiny scripted policy. It asks for the add tool once, then answers from the tool's result.
import re
class Scripted(BaseChatModel):
    offered: list = []
    @property
    def _llm_type(self): return "scripted"
    def bind_tools(self, tools, **kw):
        return self.model_copy(update={"offered": [t.name for t in tools]})          # remember what the caller offered
    def _generate(self, messages: list[BaseMessage], stop=None, run_manager=None, **kw: Any) -> ChatResult:
        last = messages[-1]
        if isinstance(last, ToolMessage):
            reply = AIMessage(f"The sum is {last.content}.")
        else:
            a, b = map(int, re.findall(r"\d+", str(last.content))[:2])
            reply = AIMessage("", tool_calls=[{"name": "add", "args": {"a": a, "b": b}, "id": "call_1"}])
        n_in = sum(len(str(m.content).split()) for m in messages); n_out = len(str(reply.content).split())
        reply.usage_metadata = {"input_tokens": n_in, "output_tokens": n_out, "total_tokens": n_in + n_out}   # words, not tokens: a stand-in
        return ChatResult(generations=[ChatGeneration(message=reply)])

from langchain_core.tools import tool
@tool
def add(a: int, b: int) -> int:
    """Add two integers."""
    return a + b

m = Scripted().bind_tools([add])
print("Scripted : offered tools =", m.offered)
first = m.invoke("what is 2 + 3")
print("  turn 1 :", first.tool_calls, first.usage_metadata)
result = add.invoke(first.tool_calls[0]["args"])
second = m.invoke(["what is 2 + 3", first, ToolMessage(str(result), tool_call_id="call_1")])
print("  turn 2 :", repr(second.content), second.usage_metadata)
print("  batch  :", [r.tool_calls[0]["args"] for r in m.batch(["add 1 and 2", "add 10 and 20"])])
```

Output (a scripted stand-in for the model; the framework around it is real):

```text
FakeList : ['first', 'second', 'first']
Generic  : ['the', ' ', 'quick', ' ', 'brown', ' ', 'fox'] | next answer's tool_calls: [{'name': 'add', 'args': {'a': 1, 'b': 2}, 'id': 'c1', 'type': 'tool_call'}]
Scripted : offered tools = ['add']
  turn 1 : [{'name': 'add', 'args': {'a': 2, 'b': 3}, 'id': 'call_1', 'type': 'tool_call'}] {'input_tokens': 5, 'output_tokens': 0, 'total_tokens': 5}
  turn 2 : 'The sum is 5.' {'input_tokens': 6, 'output_tokens': 4, 'total_tokens': 10}
  batch  : [{'a': 1, 'b': 2}, {'a': 10, 'b': 20}]
```

`FakeListChatModel` cycles through its responses and is the right tool for a test that only needs some text. `GenericFakeChatModel` takes an iterator of messages and, for a text answer, streams it as separate chunks split on spaces (`'the'`, `' '`, `'quick'`, ...), which makes it useful for testing code that consumes a stream; its second message carries `tool_calls`, so it can script a tool turn too. The `Scripted` class shows how little a `BaseChatModel` needs: a `_llm_type`, a `_generate` that returns a `ChatResult`, and, if the code under test calls `bind_tools`, a `bind_tools` of its own. Because it is a `BaseChatModel`, `invoke`, `batch` and `stream` work on it without any more code. Its usage numbers count **words**, not tokens, and the lesson says so wherever they appear.

### Program 3: what `ChatOpenAI` puts on the wire

`ChatOpenAI` is the real partner class. It talks to a local stand-in that follows the documented chat-completions shape and enforces the tool-call rule the way the OpenAI reference describes the `tool_call_id` field. The stand-in's error text is its own wording: a real provider's text will differ, but the rule and the status code are the point.

```python
# wire.py - what ChatOpenAI puts on the wire and what it makes of the reply, against a local stand-in that follows the documented chat-completions shape.
import json, os, threading, warnings; warnings.simplefilter("ignore")
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
os.environ["OPENAI_API_KEY"] = "sk-placeholder-this-is-not-a-key"
SEEN = []                                                    # request bodies the stand-in received

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        req = json.loads(self.rfile.read(int(self.headers["Content-Length"]))); SEEN.append(req)
        msgs = req["messages"]
        pending = set()                                      # the rule: a tool message must answer a tool call of the assistant message before it
        for m in msgs:
            if m["role"] == "assistant": pending = {c["id"] for c in m.get("tool_calls", [])}
            if m["role"] == "tool":
                if m["tool_call_id"] not in pending:
                    return self.reply(400, {"error": {"message": f"stand-in: tool message {m['tool_call_id']} answers no tool call before it", "type": "invalid_request_error"}})
                pending.discard(m["tool_call_id"])
        if msgs[-1]["role"] == "tool":
            msg, fin = {"role": "assistant", "content": f"The sum is {msgs[-1]['content']}."}, "stop"
        else:
            msg, fin = {"role": "assistant", "content": None, "tool_calls": [{"id": "call_9", "type": "function", "function": {"name": "add", "arguments": "{\"a\": 2, \"b\": 3}"}}]}, "tool_calls"
        self.reply(200, {"id": "cmpl-2", "object": "chat.completion", "model": "stand-in", "choices": [{"index": 0, "message": msg, "finish_reason": fin}],
                         "usage": {"prompt_tokens": 40, "completion_tokens": 11, "total_tokens": 51, "prompt_tokens_details": {"cached_tokens": 0}}})
    def reply(self, code, obj):
        body = json.dumps(obj).encode(); self.send_response(code); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def log_message(self, *a): pass
server = ThreadingHTTPServer(("127.0.0.1", 0), Handler); threading.Thread(target=server.serve_forever, daemon=True).start()

from langchain_openai import ChatOpenAI
from langchain_core.messages import SystemMessage, HumanMessage, ToolMessage
from langchain_core.tools import tool
@tool
def add(a: int, b: int) -> int:
    """Add two integers."""
    return a + b

model = ChatOpenAI(model="m", base_url=f"http://127.0.0.1:{server.server_port}/v1", max_retries=0, temperature=0).bind_tools([add])
ask = [SystemMessage("Use tools for arithmetic."), HumanMessage("What is 2 + 3?")]
ai = model.invoke(ask)
print("request keys      :", sorted(SEEN[0]))
print("tools on the wire :", json.dumps(SEEN[0]["tools"][0]["function"])[:150], "...")
print("AIMessage         : content =", repr(ai.content), "| tool_calls =", ai.tool_calls)
print("response_metadata :", {k: v for k, v in ai.response_metadata.items() if k in ("finish_reason", "model_name")})
print("usage_metadata    :", ai.usage_metadata)

final = model.invoke(ask + [ai, ToolMessage("5", tool_call_id="call_9")])
print("turn 2 messages  :", [(m["role"], m.get("tool_call_id") or [c["id"] for c in m.get("tool_calls", [])] or None) for m in SEEN[1]["messages"]])
print("turn 2 text       :", final.content)

try: model.invoke(ask + [ToolMessage("5", tool_call_id="call_9")])           # the tool message lost its assistant message
except Exception as e: print("orphan tool msg   :", type(e).__name__, "|", str(e).splitlines()[0][:120])
server.shutdown()
```

Output (from a local stand-in that follows the documented shape, not from the provider):

```text
request keys      : ['messages', 'model', 'stream', 'temperature', 'tools']
tools on the wire : {"name": "add", "description": "Add two integers.", "parameters": {"properties": {"a": {"type": "integer"}, "b": {"type": "integer"}}, "required": ["a ...
AIMessage         : content = '' | tool_calls = [{'name': 'add', 'args': {'a': 2, 'b': 3}, 'id': 'call_9', 'type': 'tool_call'}]
response_metadata : {'model_name': 'stand-in', 'finish_reason': 'tool_calls'}
usage_metadata    : {'input_tokens': 40, 'output_tokens': 11, 'total_tokens': 51, 'input_token_details': {'cache_read': 0}, 'output_token_details': {}}
turn 2 messages  : [('system', None), ('user', None), ('assistant', ['call_9']), ('tool', 'call_9')]
turn 2 text       : The sum is 5.
orphan tool msg   : OpenAIInvalidRequestError | Error code: 400 - stand-in: tool message call_9 answers no tool call before it
```

What the serialised request holds: the model name, the messages, `temperature` (set in the program), a `stream` flag and, because of `bind_tools`, a `tools` list in which the Python function `add` has become a JSON-schema description built from its signature and docstring: name, description, and `parameters` with the types of `a` and `b`. That conversion is a main job of the partner class, and it is done the same way for every tool you bind (lesson 08). On the way back, the reply's `message.tool_calls` became `AIMessage.tool_calls` with the arguments **parsed into a dict**; `finish_reason` and the model name went into `response_metadata`; and the `usage` block became `usage_metadata` with provider-neutral key names (the stand-in's `cached_tokens` became `input_token_details.cache_read`). The second turn shows the list the SDK sent: system, user, assistant with the call id, tool with the same id. The last line is the failure: a request whose tool message has lost its assistant message gets a `400`, which `langchain-openai` raises as `OpenAIInvalidRequestError`.

### Program 4: adding chunks

The `+` of the previous lesson in detail. The three chunks are **constructed** to look like a streamed tool call, with the JSON arguments split in the middle; no provider produced them.

```python
# chunks.py - AIMessageChunk addition. The three chunks are CONSTRUCTED to look like a streamed tool call (partial JSON arguments); no provider produced them.
import warnings; warnings.simplefilter("ignore")
from langchain_core.messages import AIMessageChunk

pieces = [AIMessageChunk(content="", tool_call_chunks=[{"name": "add", "args": "", "id": "call_1", "index": 0}]),
          AIMessageChunk(content="", tool_call_chunks=[{"name": None, "args": '{"a": 2, ', "id": None, "index": 0}]),
          AIMessageChunk(content="", tool_call_chunks=[{"name": None, "args": '"b": 3}', "id": None, "index": 0}],
                         usage_metadata={"input_tokens": 40, "output_tokens": 11, "total_tokens": 51})]
running = None
for i, p in enumerate(pieces, 1):
    running = p if running is None else running + p
    print(f"after chunk {i}: tool_calls={running.tool_calls} invalid={running.invalid_tool_calls}")
print("args seen as one string :", running.tool_call_chunks[0]["args"])
print("usage kept on the sum   :", running.usage_metadata)
text = AIMessageChunk(content="Hel") + AIMessageChunk(content="lo")
print("text chunks             :", repr(text.content), "| type", type(text).__name__)
```

Output:

```text
after chunk 1: tool_calls=[{'name': 'add', 'args': {}, 'id': 'call_1', 'type': 'tool_call'}] invalid=[]
after chunk 2: tool_calls=[{'name': 'add', 'args': {'a': 2}, 'id': 'call_1', 'type': 'tool_call'}] invalid=[]
after chunk 3: tool_calls=[{'name': 'add', 'args': {'a': 2, 'b': 3}, 'id': 'call_1', 'type': 'tool_call'}] invalid=[]
args seen as one string : {"a": 2, "b": 3}
usage kept on the sum   : {'input_tokens': 40, 'output_tokens': 11, 'total_tokens': 51}
text chunks             : 'Hello' | type AIMessageChunk
```

The partial string `{"a": 2, ` after chunk 2 is not valid JSON, and the framework still produces a parsed `tool_calls` entry with the part that is complete (`'args': {'a': 2}`): the sum parses what it can at each step. After the last chunk the arguments are complete and `usage_metadata` from the final chunk is kept on the sum. This is the behaviour behind the models page's statement that "each chunk in a stream is designed to be gathered into a full message via summation". It also means that a UI can show a tool call as it forms, and that code which needs only the finished call can wait and add all the chunks first.

### Program 5: trimming a history without orphaning a result

`orphans` is the checker; it is the test to keep. The history has two turns, and each has a tool call.

```python
# trim.py - keep a conversation inside a budget without cutting a tool call away from its result. Counting is by messages here (token_counter=len).
import warnings; warnings.simplefilter("ignore")
from langchain_core.messages import SystemMessage, HumanMessage, AIMessage, ToolMessage, trim_messages

def orphans(msgs):                                           # tool messages whose tool call is not in the assistant message before them
    pending, bad = set(), []
    for m in msgs:
        if isinstance(m, AIMessage): pending = {c["id"] for c in m.tool_calls}
        if isinstance(m, ToolMessage):
            if m.tool_call_id not in pending: bad.append(m.tool_call_id)
            pending.discard(m.tool_call_id)
    return bad

def label(m): return type(m).__name__[:-7] + (f"[{m.tool_calls[0]['id']}]" if isinstance(m, AIMessage) and m.tool_calls else f"[{m.tool_call_id}]" if isinstance(m, ToolMessage) else "")
history = [SystemMessage("Be brief."),
           HumanMessage("add 1 and 2"), AIMessage("", tool_calls=[{"name": "add", "args": {"a": 1, "b": 2}, "id": "c1"}]), ToolMessage("3", tool_call_id="c1"), AIMessage("It is 3."),
           HumanMessage("add 3 and 4"), AIMessage("", tool_calls=[{"name": "add", "args": {"a": 3, "b": 4}, "id": "c2"}]), ToolMessage("7", tool_call_id="c2"), AIMessage("It is 7.")]
print("history :", [label(m) for m in history])

for k in (2, 3):
    naive = [history[0]] + history[-k:]                      # "keep the system message and the last k"
    print(f"naive -{k}:", [label(m) for m in naive], "| orphans:", orphans(naive))

for n in (4, 5, 6):
    kept = trim_messages(history, max_tokens=n, token_counter=len, strategy="last", include_system=True, start_on="human")
    print(f"trim {n}  :", [label(m) for m in kept], "| orphans:", orphans(kept))
```

Output:

```text
history : ['System', 'Human', 'AI[c1]', 'Tool[c1]', 'AI', 'Human', 'AI[c2]', 'Tool[c2]', 'AI']
naive -2: ['System', 'Tool[c2]', 'AI'] | orphans: ['c2']
naive -3: ['System', 'AI[c2]', 'Tool[c2]', 'AI'] | orphans: []
trim 4  : ['System'] | orphans: []
trim 5  : ['System', 'Human', 'AI[c2]', 'Tool[c2]', 'AI'] | orphans: []
trim 6  : ['System', 'Human', 'AI[c2]', 'Tool[c2]', 'AI'] | orphans: []
```

Read the rows. `naive -2` ("the system message and the last two") leaves `Tool[c2]` with no call before it: `orphans: ['c2']`, which is the request that the provider refuses in Program 3. `naive -3` happens to be valid here because the cut falls on the call, but it is valid by luck: it starts with an `AI` message and not with a human question, and a slightly different history would cut in the middle. `trim_messages` with `start_on="human"` always starts the kept part on a human message, so a turn is kept whole or dropped whole, and `include_system=True` keeps the system message at index 0. With `max_tokens=4` (counted in messages because `token_counter=len`) only the system message fits, because the last turn needs four messages: the function never returns half a turn, and that is a result you need to expect and to handle (a single turn longer than the budget). With 5 or 6 the last turn fits. For real budgets use `token_counter="approximate"` (a fast estimate the reference recommends for the hot path) or a model's own counter.

<!-- play: genai-lc-trim -->

### Program 6: concurrency, usage and fallbacks against a stand-in

A stand-in that takes 150 ms per request and records how many requests are in flight at once. The program runs `batch` with different `max_concurrency` values, sums usage with `UsageMetadataCallbackHandler`, and tests `with_fallbacks` against a server that answers 500.

```python
# batch.py - max_concurrency measured at the server, usage summed by a callback, and a fallback that fires on a provider error. A local stand-in, no provider.
import json, os, threading, time, warnings; warnings.simplefilter("ignore")
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
os.environ["OPENAI_API_KEY"] = "sk-placeholder-this-is-not-a-key"
STATE = {"now": 0, "peak": 0, "mode": "ok"}; LOCK = threading.Lock()

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        self.rfile.read(int(self.headers["Content-Length"]))
        with LOCK: STATE["now"] += 1; STATE["peak"] = max(STATE["peak"], STATE["now"])
        time.sleep(0.15)                                      # a request takes 150 ms at this stand-in
        with LOCK: STATE["now"] -= 1
        if STATE["mode"] == "fail": code, obj = 500, {"error": {"message": "stand-in outage", "type": "server_error"}}
        else: code, obj = 200, {"id": "c", "object": "chat.completion", "model": "stand-in", "choices": [{"index": 0, "message": {"role": "assistant", "content": "ok"}, "finish_reason": "stop"}], "usage": {"prompt_tokens": 10, "completion_tokens": 2, "total_tokens": 12}}
        body = json.dumps(obj).encode(); self.send_response(code); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def log_message(self, *a): pass
server = ThreadingHTTPServer(("127.0.0.1", 0), Handler); threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{server.server_port}/v1"

from langchain_openai import ChatOpenAI
from langchain_core.callbacks import UsageMetadataCallbackHandler
from langchain_core.language_models.fake_chat_models import FakeListChatModel
model = ChatOpenAI(model="m", base_url=BASE, max_retries=0)

model.invoke("warm up")                                        # first call builds the HTTP client; keep it out of the timings
for limit in (None, 1, 2, 8):
    STATE.update(now=0, peak=0); t0 = time.perf_counter()
    model.batch(["q"] * 8, config={"max_concurrency": limit} if limit else {})
    print(f"batch of 8, max_concurrency={limit}: peak in flight at the server = {STATE['peak']}, wall time {time.perf_counter()-t0:.2f}s")

usage = UsageMetadataCallbackHandler()
model.batch(["q"] * 3, config={"callbacks": [usage]})
print("usage summed by the callback:", json.dumps(usage.usage_metadata, sort_keys=True))

STATE["mode"] = "fail"
backup = FakeListChatModel(responses=["answer from the backup (scripted)"])
safe = model.with_fallbacks([backup], exceptions_to_handle=(Exception,))
print("fallback after a 500:", safe.invoke("q").content)
try: model.with_fallbacks([backup], exceptions_to_handle=(KeyError,)).invoke("q")
except Exception as e: print("fallback limited to KeyError:", type(e).__name__, "is raised, the backup is not used")
server.shutdown()
```

Output (from a local stand-in, wall times on this machine, one run):

```text
batch of 8, max_concurrency=None: peak in flight at the server = 8, wall time 0.17s
batch of 8, max_concurrency=1: peak in flight at the server = 1, wall time 1.24s
batch of 8, max_concurrency=2: peak in flight at the server = 2, wall time 0.62s
batch of 8, max_concurrency=8: peak in flight at the server = 8, wall time 0.17s
usage summed by the callback: {"stand-in": {"input_token_details": {}, "input_tokens": 30, "output_token_details": {}, "output_tokens": 6, "total_tokens": 36}}
fallback after a 500: answer from the backup (scripted)
fallback limited to KeyError: OpenAIAPIError is raised, the backup is not used
```

The first four rows are the lever. With no `max_concurrency` the batch of 8 put all 8 requests in flight at once on this 16-core machine (the program does not test what caps it on other machines), and `max_concurrency=1` made them sequential: 8 requests of about 150 ms took 1.24 seconds. 2 gave a peak of 2 and 0.62 seconds, and the peak always equalled the setting. A batch with no limit is a burst of requests at the provider, which is how a rate limit gets hit; the setting is a safety control, not a speed knob. The callback summed three calls into `input_tokens` 30 and `output_tokens` 6 under the model name, which is how you get a cost total across a pipeline without touching any step.

The last two rows are the fallback rules. A `500` from the primary was answered by the scripted backup. When `exceptions_to_handle` lists only `KeyError`, the same error is **not** handled: the `OpenAIAPIError` is raised and the backup is never tried. Pass the narrowest list that covers the transient errors you mean to survive. A malformed history (the orphan of Program 3) fails the same way on any provider, so a fallback that catches a `400` only doubles the cost of the failure. Note too that the primary was built with `max_retries=0`: with the default of two retries, the primary would have received three requests before the fallback began (lesson 00).

### Program 7: a request-rate limit and streaming usage

```python
# limits.py - a client-side rate limiter measured at the server, and streaming usage that only arrives when you ask for it. Local stand-in, no provider.
import json, os, threading, time, warnings; warnings.simplefilter("ignore")
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
os.environ["OPENAI_API_KEY"] = "sk-placeholder-this-is-not-a-key"
ARRIVALS, BODIES = [], []

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        req = json.loads(self.rfile.read(int(self.headers["Content-Length"]))); BODIES.append(req); ARRIVALS.append(time.perf_counter())
        usage = {"prompt_tokens": 5, "completion_tokens": 1, "total_tokens": 6}
        if req.get("stream"):
            self.send_response(200); self.send_header("Content-Type", "text/event-stream"); self.end_headers()
            def chunk(choices, **extra): return {"id": "c", "object": "chat.completion.chunk", "model": "stand-in", "choices": choices, **extra}
            parts = [chunk([{"index": 0, "delta": {"role": "assistant", "content": "hi"}, "finish_reason": None}]), chunk([{"index": 0, "delta": {}, "finish_reason": "stop"}])]
            if (req.get("stream_options") or {}).get("include_usage"): parts.append(chunk([], usage=usage))      # as documented: one extra chunk, empty choices
            for p in parts: self.wfile.write(f"data: {json.dumps(p)}\n\n".encode())
            self.wfile.write(b"data: [DONE]\n\n"); return
        body = json.dumps({"id": "c", "object": "chat.completion", "model": "stand-in", "choices": [{"index": 0, "message": {"role": "assistant", "content": "ok"}, "finish_reason": "stop"}], "usage": usage}).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def log_message(self, *a): pass
server = ThreadingHTTPServer(("127.0.0.1", 0), Handler); threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{server.server_port}/v1"

from langchain_openai import ChatOpenAI
from langchain_core.rate_limiters import InMemoryRateLimiter

limiter = InMemoryRateLimiter(requests_per_second=5, check_every_n_seconds=0.01, max_bucket_size=1)
model = ChatOpenAI(model="m", base_url=BASE, max_retries=0, rate_limiter=limiter)
t0 = time.perf_counter(); model.batch(["q"] * 6)
print(f"6 calls through a 5 requests/second limiter: {time.perf_counter()-t0:.2f}s; gaps between arrivals at the server: {[round(b-a, 2) for a, b in zip(ARRIVALS, ARRIVALS[1:])]}")

for flag in (None, True):
    BODIES.clear()
    m = ChatOpenAI(model="m", base_url=BASE, max_retries=0, stream_usage=flag)
    total = None
    for c in m.stream("q"): total = c if total is None else total + c
    print(f"stream_usage={flag!s:<5}: stream_options sent = {BODIES[0].get('stream_options')} | usage on the merged message = {total.usage_metadata}")
server.shutdown()
```

Output (from a local stand-in that follows the documented shape, not from the provider):

```text
6 calls through a 5 requests/second limiter: 1.24s; gaps between arrivals at the server: [0.17, 0.2, 0.21, 0.2, 0.21]
stream_usage=None : stream_options sent = None | usage on the merged message = None
stream_usage=True : stream_options sent = {'include_usage': True} | usage on the merged message = {'input_tokens': 5, 'output_tokens': 1, 'total_tokens': 6, 'input_token_details': {}, 'output_token_details': {}}
```

`InMemoryRateLimiter(requests_per_second=5)` spaced the six requests about 0.2 seconds apart (arrivals at the server), so six calls took 1.2 seconds even though `batch` would otherwise start them together. It is a limit on requests per second in one process. It does not share a budget between processes, so a fleet of workers needs a limit at a shared layer as well.

The second half is a documented trap. With `stream_usage` left at its default and a custom `base_url`, the client did not send `stream_options`, and the merged streamed message had **no usage**. With `stream_usage=True` it sent `stream_options: {"include_usage": true}`, and a final chunk with empty `choices` and the usage arrived (the OpenAI reference describes it as "an additional chunk" streamed "before the `data: [DONE]` message"). The source of `langchain-openai` explains the default: its docstring says that when `OPENAI_BASE_URL` is set the default is left off "because many non-OpenAI endpoints do not support streaming token usage"; the run above shows the same default when the URL is passed in code as `base_url`. If you stream and log cost, set the flag explicitly and check that the endpoint honours it.

---

## 5. Practical CLI Workflows: Read the Defaults Before You Rely on Them

Tutorials copy snippets and leave the defaults out. Reading the defaults of the class you are about to call takes a few lines.

```python
# inspect.py - read the defaults and signatures of what you are about to call, instead of trusting a tutorial.
import inspect, warnings; warnings.simplefilter("ignore")
from langchain_openai import ChatOpenAI
from langchain_core.messages import trim_messages

fields = ChatOpenAI.model_fields
for name in ["model_name", "temperature", "max_retries", "request_timeout", "streaming", "stream_usage", "max_tokens", "rate_limiter"]:
    f = fields[name]; print(f"{name:<16} default={f.default!r:<16} alias={f.alias}")
print()
print("bind_tools   :", ", ".join(inspect.signature(ChatOpenAI.bind_tools).parameters))
print("trim_messages:", ", ".join(inspect.signature(trim_messages).parameters))
```

```text
model_name       default='gpt-3.5-turbo'  alias=model
temperature      default=None             alias=None
max_retries      default=None             alias=None
request_timeout  default=None             alias=timeout
streaming        default=False            alias=None
stream_usage     default=None             alias=None
max_tokens       default=None             alias=max_completion_tokens
rate_limiter     default=None             alias=None

bind_tools   : self, tools, tool_choice, strict, parallel_tool_calls, response_format, kwargs
trim_messages: messages, max_tokens, token_counter, strategy, allow_partial, end_on, start_on, include_system, text_splitter
```

Four facts in this output matter. `max_retries` and `request_timeout` are `None`: the SDK's defaults apply (two retries; see lesson 00), so write both explicitly in any service. `model_name` has a default in the installed version, which is a reminder to pass `model=` yourself; the lesson makes no claim about how current that default is. `stream_usage` is `None`, which is the trap of Program 7. And the field `max_tokens` is accepted under the alias `max_completion_tokens`: one setting has two names in Python, so check the serialised request (Program 3) to see which key is sent when a limit seems ignored.

The signatures answer questions without a web search: `bind_tools` takes `tool_choice`, `strict` and `parallel_tool_calls` (the knobs for forcing a tool and for limiting simultaneous calls), and `trim_messages` takes `strategy` (`'last'` by default), `start_on`, `end_on` and `include_system`. The reference page for `trim_messages` says that for `start_on`, "every message before the first occurrence of this type is ignored", and that it does not apply to a system message at index 0 when `include_system=True`.

When a call fails in production, the first commands are to print the installed versions (lesson 00), to dump the serialised request body from a stand-in or from the client's debug logging, and to run the `orphans` check on the message list the call received.

---

## 6. Going Deeper: Content, Ids and What the Provider Never Sees

**`content` is loosely typed on purpose.** The messages page says that `content` can be a string or a list of untyped objects, so that provider-native structures pass through, and that `content_blocks` is the standard view. In v1 the standard block types include text, reasoning, refusal, image, audio, video, file, `tool_call`, `server_tool_call` and `non_standard` for provider-specific content. The practical advice: read `.text` or `content_blocks` in provider-neutral code, and keep `.content` for code that is meant to be provider-specific. Programs 1 and 2 use plain strings and tool calls, which are the same in every provider.

**Ids are automatic.** Each message gets an `lc_`-prefixed id on creation (the helpers `ensure_id` and the constant `LC_AUTO_PREFIX` are in `langchain_core.messages`). Ids make it possible to *replace* or *remove* a message by id, which LangGraph state uses (lesson 12), and `RemoveMessage` is the class for that. They also make equality checks noisy: two messages with the same text have different ids, so compare with `messages_equal_ignoring_ids` in tests. The lesson did not test either helper beyond seeing the names.

**Trimming, summarising and windowing are different.** `trim_messages` drops old messages. A summary replaces them with a shorter message that a model wrote, which costs a model call and can lose detail. A window is a fixed number of recent turns. All three have to respect the tool-call rule, and only the first is a framework function in this lesson; lesson 07 builds the others on top of the messages.

**`ToolMessage` content is text.** A number goes in as `"5"`. A large result (a table, a document) should go in `artifact` and a short description or the part the model needs in `content`, because everything in `content` is sent and billed on every following call. This is the same reason that Track 10 truncated observations.

**One format, many providers.** `langchain-openai` converts to the OpenAI format. The partner packages for other providers convert the same `AIMessage` and `ToolMessage` objects to theirs. The lesson ran only the OpenAI-shaped path, against a stand-in, and so makes no claim about the details of other providers, including how each of them treats ids. If you switch provider in the middle of a conversation, test the history on the new one: the messages page's promise is a standard *format* on your side, not identical behaviour on theirs.

**Where structured output and tools live.** `bind_tools` appeared here because it changes the request. How to define tools well is lesson 08, how to get typed outputs is lesson 04 (parsers and `with_structured_output`), and how an agent loops over tool calls is lessons 10 and 14.

---

## 7. Hands-On Lab: Break a History and Fix It

**Goal.** By the end you will have broken a conversation on purpose, seen the refusal, fixed it with `trim_messages`, and measured the effect of `max_concurrency`.

**Setup.** The environment of the lesson (`langchain`, `langchain-core`, `langchain-openai`). No key. Save Programs 3, 5 and 6 as `wire.py`, `trim.py` and `batch.py`.

### Step 1: reproduce the refusal

Run `wire.py` and find the line that starts `orphan tool msg`. Change the id in the orphan `ToolMessage` to `call_wrong` and run again. Does the stand-in still refuse, and why?

### Step 2: cut by position, then by turn

In `trim.py`, add `naive -1` (the system message and the last message only) and a row for `naive -5`. For each, write down whether `orphans` is empty before you run it.

### Step 3: set the limit

In `batch.py` change the tested limits to `(3,)` and run it. Predict the peak at the server and the wall time first.

### Step 4: turn on streaming usage

In Program 7 set `stream_usage=False` explicitly and read what is sent. Then write the one-line comment you would leave in your service next to the flag.

### Change one thing and predict

In Step 3, for a batch of 8 requests of 150 ms with `max_concurrency=3`, **predict** the peak in flight at the server and the wall time.

<details>
<summary>Answer</summary>

The peak equals the setting: 3. Eight requests in groups of at most three take about three rounds of 150 ms, so about 0.45 seconds plus overhead. The run on this machine printed `peak in flight at the server = 3, wall time 0.47s`. The earlier rows give the same arithmetic: 8 sequential requests took 1.24 seconds and two at a time took 0.62.
</details>

### Stretch

Write a function `trim_by_turns(messages, max_messages)` that never returns a partial turn and never drops the system message, without calling `trim_messages`, and test it with `orphans` on a hundred random histories. When does it return only the system message? No solution is given.

### What you should have noticed

The history is data that you build, and the provider punishes one specific shape of mistake in it. The framework converts your tools to schemas and the provider's reply to a standard message with usage and a finish reason, and it does most of this work silently, so the way to keep control is to look at the serialised request and at the defaults. `batch` without a limit is a burst. Streaming usage is off by default for custom endpoints. A fallback is only as good as the exceptions you list.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Long conversations start failing with a 400.</b></summary>

**Situation.** A chat feature works for short conversations. After a certain length, requests fail with an invalid-request error, and only for conversations in which a tool was used.

**Question.** What is the likely cause, and what check do you add?

**Answer.** The history is cut by position, and the cut falls between a tool call and its result, leaving a `ToolMessage` without its `AIMessage`. Reproduce it on a stand-in with the same list, run an `orphans`-style check on the list that the failing call received, and replace the slice with `trim_messages(..., start_on="human", include_system=True)`. A pass is a test that trims a history of many tool turns at every possible budget and asserts that `orphans` is always empty. A fail is a budget at which the result is only the system message and nobody handles it: decide what the product does when one turn does not fit.
</details>

<details>
<summary><b>Checkpoint 2: Token costs from streaming calls are missing.</b></summary>

**Situation.** A dashboard of token usage per request shows complete numbers for `invoke` and nothing for streamed calls.

**Question.** What do you check?

**Answer.** Check whether usage is requested on the streamed call: with a custom `base_url` the default of `stream_usage` is off (Program 7). Set it to `True`, confirm that the serialised request contains `stream_options` with `include_usage`, and confirm against the endpoint you use that the final chunk with usage arrives; add the chunks and read `usage_metadata` from the sum. A pass is a streamed call whose merged message has the three token counts. If the endpoint does not support the option, the fallback is to count tokens yourself with a tokenizer and to label the number as an estimate.
</details>

<details>
<summary><b>Checkpoint 3: A fallback doubles the failures.</b></summary>

**Situation.** After adding `with_fallbacks`, the error budget shows twice as many failing calls and a longer latency on them.

**Question.** What is happening, and what changes?

**Answer.** The fallback is catching errors that are not transient. A malformed history fails the same way on the backup, so each call fails twice. List only the exceptions that mean "try elsewhere" (timeouts, rate limits, server errors) in `exceptions_to_handle`, make sure the primary has one retry owner (lesson 00), and add the failing history as a test with the `orphans` check. A pass is a run in which a `400` raised by the primary surfaces once and a `500` is answered by the backup.
</details>

---

## Key takeaways

- **What is a chat model in LangChain?** A `Runnable` that takes a list of messages (or a string or dicts, which are converted) and returns one `AIMessage`; `invoke`, `stream` and `batch` all work on it.
- **What are the four message types?** `SystemMessage`, `HumanMessage`, `AIMessage` and `ToolMessage`, which map to the roles system, user, assistant and tool of the OpenAI format.
- **What is the one rule of the list?** A `ToolMessage`'s `tool_call_id` must match a tool call of an `AIMessage` before it; a result without its call is refused with a 400.
- **How do you trim a history safely?** With `trim_messages(..., start_on="human", include_system=True)`, which keeps whole turns, plus a test that checks for orphaned tool messages.
- **What do you read from the reply?** `content` or `.text` for the answer, `tool_calls` with parsed arguments, `response_metadata` for the finish reason, and `usage_metadata` for token counts in provider-neutral names.
- **How do streamed chunks become one message?** By adding `AIMessageChunk` objects with `+`; partial tool-call JSON is parsed as far as it is complete, and usage is kept.
- **What does `max_concurrency` control?** How many requests of a batch are in flight at once: the peak at the server equalled the setting, and no setting meant all 8 at once.
- **Why does streamed usage go missing?** Because `stream_usage` is off by default with a custom base URL; set it explicitly and check that the endpoint sends the final usage chunk.

## Glossary: terms in one line

- **message**: a typed object (system, human, ai, tool) that carries content and metadata in a conversation.
- **`AIMessage`**: the model's reply, with text, `tool_calls`, `usage_metadata` and `response_metadata`.
- **`ToolMessage`**: the result of a tool call, tied to the call by `tool_call_id`.
- **tool call**: a request from the model to run a named tool with arguments, labelled with an id.
- **`content_blocks`**: the standard, provider-neutral view of a message's content.
- **`AIMessageChunk`**: a streamed piece of an `AIMessage`; chunks are added with `+`.
- **`usage_metadata`**: input, output and total token counts in the same keys for every provider.
- **`trim_messages`**: the helper that cuts a history to a budget; `start_on` and `include_system` keep it valid.
- **`max_concurrency`**: the config key that caps the number of simultaneous calls in a batch.
- **fallback**: a second runnable that is tried when the first raises one of the listed exceptions.

---

## Further Reading & Sources

All pages were opened for this lesson on 2026-12-28.

- [LangChain messages (docs.langchain.com)](https://docs.langchain.com/oss/python/langchain/messages) - the four message types, `content` versus `content_blocks`, `AIMessage` attributes, `ToolMessage` fields and the standard content block types.
- [LangChain models (docs.langchain.com)](https://docs.langchain.com/oss/python/langchain/models) - `invoke`, `stream`, `batch`, chunks "gathered into a full message via summation", usage metadata.
- [`trim_messages` reference](https://reference.langchain.com/python/langchain-core/messages/utils/trim_messages) - `strategy`, `start_on`, `end_on`, `include_system`, `token_counter='approximate'`.
- [OpenAI chat API reference](https://developers.openai.com/api/reference/resources/chat) - `tool_calls` on an assistant message, `tool_call_id` on a tool message, and `stream_options.include_usage` (read up to the first 100,000 characters of the page).
- [LangChain v1 migration guide](https://docs.langchain.com/oss/python/migrate/langchain-v1) - the v1 message content format and what moved.
- Related lessons: [Building a ReAct Agent From Scratch](../../10-ai-agents/03-building-a-react-agent-from-scratch/README.md) and [Tool Calling With the OpenAI API](../../10-ai-agents/05-tool-calling-with-the-openai-api/README.md).

---

## Next

Continue to **[Prompt Templates](../03-prompt-templates/README.md)** to build the message list from a template with variables, instead of by hand.
