# Tool Calling With the OpenAI API

> **Prerequisites:** [Lesson 03: Building a ReAct Agent From Scratch](../03-building-a-react-agent-from-scratch/README.md), [Lesson 04: Tools: Definition and Schemas](../04-tools-definition-and-schemas/README.md), [Track 06, Module 02: The Responses API and Statefulness](../../06-openai-and-the-model-landscape/02-the-responses-api-and-statefulness/README.md) and [Track 06, Module 07: Structured Outputs and JSON Schema](../../06-openai-and-the-model-landscape/07-structured-outputs-and-json-schema/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Tool Calling on the Wire:**
> **The model proposes calls; the host keeps the ledger.** Every tool call the model makes has an id, and every id has to be answered exactly once, in the message right after the one that made it. The model's arguments arrive as text that may not be valid JSON. If the host answers every call, parses defensively, and turns every failure into a message the model can read, the wire format is simple. Most of the trouble comes from the host losing track of an id.

---

In Lesson 03 the model was a Python function and the messages were dictionaries. In this lesson the messages go over HTTP, as the `openai` SDK builds them for the Chat Completions endpoint, and the thing that answers is a server running on your own machine. After it you can read a request and a response for a tool call field by field, write the loop that handles several calls in one turn, say what `tool_choice`, `parallel_tool_calls` and `strict` put on the wire, reproduce the failure where a trimmed history leaves a tool message without its call, prevent it with a check before sending, and see a real small model go through the same loop and fail in a way that the wire format cannot prevent.

**What is real and what is not in this lesson.** The SDK is the real `openai` package, and the requests it sends are real HTTP requests, but they go to a server of mine on `127.0.0.1`. No key is used (the `api_key` is a dummy string that nothing checks), and nothing is sent to OpenAI. The server is a **stand-in that follows the documented shape, not the provider**: it was written from the Chat Completions reference (read on 2026-12-27) and its answers come either from a few scripted rules or, in Section 5, from a real small local model (Qwen2.5-0.5B-Instruct). Every output below says which. What the stand-in cannot tell you is how the real service behaves, in particular its exact error wording and limits; those I did not test and the lesson says so where it matters. The shop and its orders are constructed.

## 1. The question this lesson answers

A tool call is a conversation between two programs over a fixed message format. The question is: **what exactly is on the wire in a tool-calling turn, what has to be true of the message list at every request, and which failures belong to the host and which to the model?**

The answer has four parts, and the lesson takes them in turn. The first is the shape: what the request carries (`messages`, `tools`, and the optional `tool_choice` and `parallel_tool_calls`) and what the response carries (`finish_reason`, and `tool_calls` whose `arguments` field is a string). The second is the ledger: the rule that ties a `tool` message to the call it answers. The third is control: the settings with which the host decides whether the model may, must or must not call a tool. The fourth is what the format does not give you: the arguments may be broken, the model may read the results wrongly, and the schema's `strict` flag changes none of that for the second.

---

## 2. Visual Mental Models

### One turn is two requests

```mermaid
flowchart TD
    R["Host sends messages and tools"] --> M["Model replies with a finish_reason"]
    M -- "stop" --> A["Answer in words: the run is done"]
    M -- "tool_calls" --> H["Host runs every call and appends the results"]
    H --> R
```

The host does not wait inside one request. The model's reply ends with `finish_reason` `tool_calls`, the host runs the tools, appends the results to the list, and sends the **whole list again** as a new request. In the form used here the host sends the whole list with every request (the Responses API has a stateful option, covered in Track 06, Module 02), so the message list is the entire state of the conversation, and the host is the one who keeps it.

### The ledger of one parallel turn

```mermaid
flowchart TD
    U["user message"] --> A["assistant message: tool_calls call_a and call_b, content null"]
    A --> T1["tool message: tool_call_id call_a"]
    A --> T2["tool message: tool_call_id call_b"]
    T1 --> F["assistant message in words"]
    T2 --> F
```

The assistant message that asks for the tools must be kept exactly, including its `tool_calls`, and each call needs its own `tool` message with the matching `tool_call_id`. If either is missing or has been cut away by a window, the list is broken. The check that finds this is a short function (Section 4), and running it before every request is cheaper than finding out from an error.

### What the request and response carry

| Field | Direction | What it does |
| :--- | :--- | :--- |
| `messages` | request | the whole conversation so far, as role/content dictionaries |
| `tools` | request | the definitions: `{"type": "function", "function": {name, description, parameters, strict}}` |
| `tool_choice` | request | `none`, `auto` or `required`, or a named function, or an allowed-tools object |
| `parallel_tool_calls` | request | whether the model may emit several calls in one message (default true) |
| `choices[0].message.tool_calls` | response | a list of `{id, type: "function", function: {name, arguments}}`; `arguments` is a string |
| `choices[0].finish_reason` | response | `stop`, `length`, `tool_calls`, `content_filter` or `function_call` |
| `role: "tool"`, `tool_call_id` | request, next turn | the host's answer to one call |

---

## 3. Worked Example: A Turn With Two Calls

> [!NOTE]
> **A constructed scenario, not a real incident.** The shop, the orders and the ids are made up, and the numbers in this example come from the programs below.

**The setup.** A customer writes: "Compare orders B77 and C9001." The host sends the system message, the user message and the two tool definitions. The model replies with an assistant message whose `content` is `null` and whose `tool_calls` has two entries, `call_004` for B77 and `call_005` for C9001, each with a JSON string of arguments. `finish_reason` is `tool_calls`.

**What the host does.** It appends that assistant message **unchanged** to the list. It runs both tools, one after the other, and appends two `tool` messages, one with `tool_call_id` `call_004` and the text "being packed", one with `call_005` and the text "delivered on 28 February". Then it sends the list again. The reply has `finish_reason` `stop` and a text answer. That is two requests for the whole question, which Program 2 confirms.

**Where it goes wrong.** Three small mistakes break this turn, and none of them is in the model. A host that handles only `tool_calls[0]` leaves `call_005` unanswered. A host that stores the assistant message's text but not its `tool_calls` (the `content` is null, so it looks empty) leaves two tool messages with no call above them. A host that trims the history to the last few messages and cuts between the assistant message and its tool messages leaves tool messages at the start of the list. Program 3 reproduces the first and third against the stand-in, and prints what a check in the host says about each before anything is sent.

**What the model contributes.** In the real-model run of Section 5 the model produced both calls correctly in one reply, and then wrote a final answer that said both orders were being packed, although one result said "delivered on 28 February". The wire format was right and the answer was wrong, and no schema or flag would have prevented that. Reading the results is the model's job, and checking its answer against the results is yours.

---

## 4. Runnable Python Example: A Stand-In, the SDK and the Ledger

The files below form one small project. Everything except `qwen_server.py` (Section 5) needs only the standard library and the `openai` package. I ran them with `openai` 3.76.1 (the version the package reports) on Python 3.12. All outputs in this section come from the **scripted stand-in**: its decisions are rules, not a model.

### `shop.py`: two safe tools, in the registry shape of this track

```python
# shop.py - two safe local tools in the registry shape used in this track, and the nested schemas the Chat Completions API takes.
import json
ORDERS = {"A1234": "shipped on 2 March, arriving 5 March", "B77": "being packed", "C9001": "delivered on 28 February"}
REFUNDS = []                               # the "refund" only appends here: nothing real is touched

def get_order_status(order_id: str) -> str:
    return ORDERS.get(order_id, f"no order {order_id}")

def refund_order(order_id: str, reason: str) -> str:
    if order_id not in ORDERS: return f"no order {order_id}"
    REFUNDS.append((order_id, reason)); return f"refund recorded for {order_id}"

TOOLS = {
    "get_order_status": {"fn": get_order_status, "description": "Look up the shipping status of ONE order by its id, for example A1234. It does not change anything.",
                         "schema": {"type": "object", "properties": {"order_id": {"type": "string", "description": "The order id, for example A1234."}}, "required": ["order_id"], "additionalProperties": False}},
    "refund_order": {"fn": refund_order, "description": "Record a full refund for ONE order. Use it only when the customer asks for money back.",
                     "schema": {"type": "object", "properties": {"order_id": {"type": "string", "description": "The order id."}, "reason": {"type": "string", "description": "A short reason."}}, "required": ["order_id", "reason"], "additionalProperties": False}},
}

def api_tools(tools=TOOLS, strict=False):
    out = []
    for name, t in tools.items():
        f = {"name": name, "description": t["description"], "parameters": t["schema"]}
        if strict: f["strict"] = True
        out.append({"type": "function", "function": f})
    return out
```

The registry is the `TOOLS = {name: {"fn", "schema", "description"}}` shape of Lessons 03 and 04. `api_tools` turns it into the nested form that Chat Completions takes, with an optional `strict` flag. The "refund" only appends to a list.

### `ledger.py`: the pairing rule as a function

```python
# ledger.py - the pairing rule for tool calls, as a function. The stand-in uses it to refuse a request; your host should use it BEFORE sending one.
def ledger_problems(messages):
    """The pairing rule: every tool_call id of an assistant message is answered by a tool message right after it, and a tool message answers one of them."""
    problems, i = [], 0
    while i < len(messages):
        m = messages[i]
        if m["role"] == "tool":
            problems.append(f"messages[{i}]: tool message {m.get('tool_call_id')!r} does not follow an assistant message with that tool call")
            i += 1; continue
        if m["role"] == "assistant" and m.get("tool_calls"):
            wanted = [c["id"] for c in m["tool_calls"]]; j = i + 1; got = []
            while j < len(messages) and messages[j]["role"] == "tool": got.append(messages[j].get("tool_call_id")); j += 1
            for c in wanted:
                if c not in got: problems.append(f"messages[{i}]: tool call {c!r} has no tool message after it")
            for c in got:
                if c not in wanted: problems.append(f"messages[{i}]: tool message {c!r} answers a call that this assistant message did not make")
            i = j; continue
        i += 1
    return problems
```

The rule has two sides: each `tool_calls` id of an assistant message must be answered by a `tool` message directly after it, and each `tool` message must answer a call from the assistant message above it. It reports every violation with the index of the message, so that a log line can say where the list broke. It does not judge anything else about the list. A list of one assistant message passes, for instance.

### `standin.py`: a local server that speaks the Chat Completions shape

```python
# standin.py - a local stand-in for POST /v1/chat/completions, standard library only.
# It follows the SHAPES in OpenAI's Chat Completions reference (tools, tool_choice, parallel_tool_calls, choices[].message.tool_calls,
# finish_reason, role "tool" + tool_call_id). Its decisions come from a few scripted rules, NOT from a model, and its error body is its own wording.
import json, re, threading
from ledger import ledger_problems
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SEEN = []                      # every request the server received: path, headers, body
FAULTS = {"bad_json_once": False}
_counter = [0]

def _call(name, args):
    _counter[0] += 1
    text = json.dumps(args)
    if FAULTS["bad_json_once"]:
        FAULTS["bad_json_once"] = False; text = text[:-1]          # a truncated string, as a model can produce
    return {"id": f"call_{_counter[0]:03d}", "type": "function", "function": {"name": name, "arguments": text}}

def respond(body):
    msgs, tools = body["messages"], body.get("tools") or []
    problems = ledger_problems(msgs)
    if problems:
        return 400, {"error": {"message": "Invalid parameter 'messages': " + problems[0], "type": "invalid_request_error", "param": "messages", "code": None}}
    choice = body.get("tool_choice", "auto" if tools else "none")
    last = msgs[-1]
    names = [t["function"]["name"] for t in tools]
    errors = sum(m["role"] == "tool" and m["content"].startswith("ERROR") for m in msgs)
    if last["role"] == "tool" and last["content"].startswith("ERROR") and errors < 2 and choice != "none":      # scripted: retry the call once after an error
        user = [m for m in msgs if m["role"] == "user"][-1]["content"]; ids = re.findall(r"\b[A-Z]\d{2,}\b", user)
        return 200, _completion(body, {"role": "assistant", "content": None, "tool_calls": [_call("get_order_status", {"order_id": ids[0]})]}, "tool_calls")
    if last["role"] == "tool" or choice == "none":
        got = [m["content"] for m in msgs if m["role"] == "tool" and not m["content"].startswith("ERROR")][-2:]
        text = ("From the tool results: " + " | ".join(got)) if got else "I will answer from what I know: no tool was used."
        return 200, _completion(body, {"role": "assistant", "content": text}, "stop")
    user = last["content"]
    ids = re.findall(r"\b[A-Z]\d{2,}\b", user)
    calls = []
    if "refund" in user.lower() and "refund_order" in names and ids: calls = [_call("refund_order", {"order_id": ids[0], "reason": "requested by the customer"})]
    elif ids and "get_order_status" in names: calls = [_call("get_order_status", {"order_id": i}) for i in ids]
    elif isinstance(choice, dict): calls = [_call(choice["function"]["name"], {"order_id": ids[0] if ids else "A0000"})]
    elif choice == "required" and names: calls = [_call(names[0], {"order_id": ids[0] if ids else "A0000"})]
    if body.get("parallel_tool_calls") is False: calls = calls[:1]
    if isinstance(choice, dict): calls = [c for c in calls if c["function"]["name"] == choice["function"]["name"]] or [_call(choice["function"]["name"], {"order_id": ids[0] if ids else "A0000"})]
    if not calls: return 200, _completion(body, {"role": "assistant", "content": "Which order do you mean? I need an order id such as A1234."}, "stop")
    return 200, _completion(body, {"role": "assistant", "content": None, "tool_calls": calls}, "tool_calls")

def _completion(body, message, finish):
    _counter[0] += 1
    return {"id": f"chatcmpl-standin-{_counter[0]:03d}", "object": "chat.completion", "created": 1700000000, "model": body.get("model", "standin"),
            "choices": [{"index": 0, "message": message, "finish_reason": finish}]}

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        SEEN.append({"path": self.path, "headers": {k.lower(): v for k, v in self.headers.items() if k.lower() != "authorization"}, "body": body})
        status, payload = respond(body) if self.path == "/v1/chat/completions" else (404, {"error": {"message": "unknown path"}})
        data = json.dumps(payload).encode()
        self.send_response(status); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)
    def log_message(self, *a): pass

def start():
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)      # port 0: the system picks a free port
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, f"http://127.0.0.1:{server.server_address[1]}/v1"
```

This server is about sixty lines of `http.server`. It records every request (`SEEN`), refuses a request whose ledger is broken with a 400 and an error body in the `{"error": {...}}` form, and otherwise chooses its answer with a few rules: it calls `get_order_status` for every order id in the question, `refund_order` when the word refund appears, answers in words when the last message is a tool result, honours `tool_choice` and `parallel_tool_calls` the way the reference describes them, and can send one truncated argument string on request. **The 400 and its wording are my stand-in's own.** The reference page I read does not state the pairing rule, and I did not send a broken list to the real service, so I cannot tell you what it answers.

### Program 1: one request, field by field

```python
# One request with the real openai SDK, sent to the local stand-in. Prints what the SDK put on the wire and what came back.
import json
from openai import OpenAI
import standin
from shop import api_tools

server, base_url = standin.start()
client = OpenAI(base_url=base_url, api_key="local-dummy-key", max_retries=0)        # a dummy string: nothing here checks it, and no real key is ever used
resp = client.chat.completions.create(model="stand-in", messages=[{"role": "system", "content": "You are a shop assistant."}, {"role": "user", "content": "Where is order A1234?"}],
                                      tools=api_tools())
seen = standin.SEEN[0]
print("POST", seen["path"])
print("content-type:", seen["headers"]["content-type"])
body = seen["body"]
print("body keys:", list(body))
print("messages:", json.dumps(body["messages"]))
print("tools[0]:", json.dumps(body["tools"][0]))
print("tools:", [t["function"]["name"] for t in body["tools"]])
print()
choice = resp.choices[0]
print("finish_reason:", choice.finish_reason)
print("content:", choice.message.content)
call = choice.message.tool_calls[0]
print("tool call:", call.id, call.type, call.function.name)
print("arguments is a", type(call.function.arguments).__name__, "->", repr(call.function.arguments))
print("parsed:", json.loads(call.function.arguments))
server.shutdown()
```

**Output (from the scripted stand-in):**

```text
POST /v1/chat/completions
content-type: application/json
body keys: ['model', 'messages', 'tools']
messages: [{"role": "system", "content": "You are a shop assistant."}, {"role": "user", "content": "Where is order A1234?"}]
tools[0]: {"type": "function", "function": {"name": "get_order_status", "description": "Look up the shipping status of ONE order by its id, for example A1234. It does not change anything.", "parameters": {"type": "object", "properties": {"order_id": {"type": "string", "description": "The order id, for example A1234."}}, "required": ["order_id"], "additionalProperties": false}}}
tools: ['get_order_status', 'refund_order']

finish_reason: tool_calls
content: None
tool call: call_001 function get_order_status
arguments is a str -> '{"order_id": "A1234"}'
parsed: {'order_id': 'A1234'}
```

The request is a `POST` to `/v1/chat/completions` with a JSON body. The SDK put in only what I passed: `model`, `messages` and `tools`; nothing was sent for `tool_choice`, so the stand-in saw the default. In the response `finish_reason` is `tool_calls`, `content` is `None`, and the call has an id, a type and a function with a name and **a string** of arguments, which `json.loads` has to turn into a dictionary. That string is the part the reference warns about: it says the model does not always generate valid JSON and that you should validate the arguments before calling your function.

### `agent_oa.py`: the loop of Lesson 03 over the SDK

```python
# agent_oa.py - the loop of Lesson 03, now speaking the Chat Completions wire format through the openai SDK.
# run_agent(goal, client, tools) -> (status, answer, messages). Every tool call of a turn is answered, errors become tool messages.
import json
from shop import api_tools

def run_tool(tools, name, raw_arguments):
    """Return the text for the tool message. Never raises: every failure is an observation the model can read."""
    if name not in tools: return f"ERROR unknown tool {name!r}; the tools are {sorted(tools)}"
    try: args = json.loads(raw_arguments)
    except json.JSONDecodeError as e: return f"ERROR the arguments are not valid JSON ({e.msg} at position {e.pos}); send a complete JSON object"
    missing = [k for k in tools[name]["schema"].get("required", []) if k not in args]
    if missing: return f"ERROR missing required argument(s): {missing}"
    try: return str(tools[name]["fn"](**args))
    except Exception as e: return f"ERROR {type(e).__name__}: {e}"

def run_agent(goal, client, tools, model="stand-in", max_steps=6, system="You are a shop assistant."):
    messages = [{"role": "system", "content": system}, {"role": "user", "content": goal}]
    for step in range(1, max_steps + 1):
        resp = client.chat.completions.create(model=model, messages=messages, tools=api_tools(tools))
        msg = resp.choices[0].message
        if not msg.tool_calls:                                                   # finish_reason "stop": the model answered in words
            messages.append({"role": "assistant", "content": msg.content})
            return "COMPLETED", msg.content, messages
        messages.append({"role": "assistant", "content": msg.content, "tool_calls": [c.model_dump(include={"id", "type", "function"}) for c in msg.tool_calls]})
        for call in msg.tool_calls:                                              # ALL of them, not only the first
            messages.append({"role": "tool", "tool_call_id": call.id, "content": run_tool(tools, call.function.name, call.function.arguments)})
    # step limit: one more request with tool_choice "none" so the model has to answer in words
    resp = client.chat.completions.create(model=model, messages=messages, tools=api_tools(tools), tool_choice="none")
    messages.append({"role": "assistant", "content": resp.choices[0].message.content})
    return "FORCED_ANSWER", resp.choices[0].message.content, messages
```

Compare it with `run_agent` in Lesson 03. The same pieces are there: the registry, the step limit, errors turned into observations, and a forced final answer. What changed is the wire: the assistant message is stored with its `tool_calls` (`model_dump(include=...)` turns the SDK's objects back into plain dictionaries), the loop answers **every** call of the turn, and the forced answer is a request with `tool_choice="none"`, which keeps the `tools` in the request and forbids calling them. `run_tool` never raises: an unknown name, text that is not JSON, a missing argument and an exception in the tool all become the text of the `tool` message.

### Program 2: three questions through the loop

```python
# The loop through the SDK against the stand-in: one tool call, two parallel calls, and a refund. Prints the message list that grows.
import json
from openai import OpenAI
import standin, shop
from agent_oa import run_agent

server, base_url = standin.start()
client = OpenAI(base_url=base_url, api_key="local-dummy-key", max_retries=0)
for goal in ("Where is order A1234?", "Compare orders B77 and C9001 for me.", "Please refund order B77."):
    n0 = len(standin.SEEN)
    status, answer, messages = run_agent(goal, client, shop.TOOLS)
    print(f"--- {goal!r}: {status}, {len(standin.SEEN) - n0} request(s)")
    for m in messages[1:]:
        extra = ""
        if m.get("tool_calls"): extra = "  tool_calls=" + json.dumps([(c["id"], c["function"]["name"], c["function"]["arguments"]) for c in m["tool_calls"]])
        if m["role"] == "tool": extra = f"  tool_call_id={m['tool_call_id']}"
        print(f"  {m['role']:<9} {str(m['content'])[:60]!r}{extra}")
print("REFUNDS list:", shop.REFUNDS)
server.shutdown()
```

**Output (from the scripted stand-in):**

```text
--- 'Where is order A1234?': COMPLETED, 2 request(s)
  user      'Where is order A1234?'
  assistant 'None'  tool_calls=[["call_001", "get_order_status", "{\"order_id\": \"A1234\"}"]]
  tool      'shipped on 2 March, arriving 5 March'  tool_call_id=call_001
  assistant 'From the tool results: shipped on 2 March, arriving 5 March'
--- 'Compare orders B77 and C9001 for me.': COMPLETED, 2 request(s)
  user      'Compare orders B77 and C9001 for me.'
  assistant 'None'  tool_calls=[["call_004", "get_order_status", "{\"order_id\": \"B77\"}"], ["call_005", "get_order_status", "{\"order_id\": \"C9001\"}"]]
  tool      'being packed'  tool_call_id=call_004
  tool      'delivered on 28 February'  tool_call_id=call_005
  assistant 'From the tool results: being packed | delivered on 28 Februa'
--- 'Please refund order B77.': COMPLETED, 2 request(s)
  user      'Please refund order B77.'
  assistant 'None'  tool_calls=[["call_008", "refund_order", "{\"order_id\": \"B77\", \"reason\": \"requested by the customer\"}"]]
  tool      'refund recorded for B77'  tool_call_id=call_008
  assistant 'From the tool results: refund recorded for B77'
REFUNDS list: [('B77', 'requested by the customer')]
```

Each question took two requests. In the second the model asked for two tools in one message (`call_004` and `call_005`), and the list holds one `tool` message for each, with the matching id. In the third, the refund went to the `REFUNDS` list and nowhere else. The final texts begin "From the tool results:" because the stand-in writes them from a template; a real model writes its own, as Section 5 shows.

### Program 3: breaking the ledger on purpose

```python
# Three ways a history breaks the pairing rule, and the two fixes: answer every call, and trim by whole turns.
import json
from openai import OpenAI, BadRequestError
import standin
from ledger import ledger_problems

server, base_url = standin.start()
client = OpenAI(base_url=base_url, api_key="local-dummy-key", max_retries=0)

def two_calls(i):                      # one assistant message with two parallel calls, then their two tool messages
    a, b = f"call_{i}a", f"call_{i}b"
    return [{"role": "user", "content": f"Compare orders B77 and C9001 (turn {i})."},
            {"role": "assistant", "content": None, "tool_calls": [{"id": a, "type": "function", "function": {"name": "get_order_status", "arguments": '{"order_id": "B77"}'}},
                                                                    {"id": b, "type": "function", "function": {"name": "get_order_status", "arguments": '{"order_id": "C9001"}'}}]},
            {"role": "tool", "tool_call_id": a, "content": "being packed"}, {"role": "tool", "tool_call_id": b, "content": "delivered on 28 February"},
            {"role": "assistant", "content": "B77 is being packed and C9001 was delivered."}]

def send(label, messages):
    problems = ledger_problems(messages)
    try:
        client.chat.completions.create(model="stand-in", messages=messages + [{"role": "user", "content": "Thanks. And order A1234?"}])
        outcome = "accepted"
    except BadRequestError as e:
        outcome = f"HTTP 400: {e.body['message']}" if isinstance(e.body, dict) else f"HTTP 400: {e}"
    print(f"{label:<34} own check: {problems or 'ok'}\n{'':<34} stand-in: {outcome}")

history = [{"role": "system", "content": "You are a shop assistant."}] + two_calls(1) + two_calls(2)
send("1. complete history", history)

answered_one = [m for m in history if m.get("tool_call_id") != "call_2b"]
send("2. second call left unanswered", answered_one)

windowed = history[-3:]                # a naive "keep the last 3 messages" window
send("3. history[-3:] cuts a turn", windowed)

def turns(messages):                   # split into whole turns: each starts at a user message
    out = []
    for m in messages:
        if m["role"] == "user" or not out: out.append([])
        out[-1].append(m)
    return out

def trim_by_turns(messages, keep_messages):
    system, rest = [m for m in messages if m["role"] == "system"], [m for m in messages if m["role"] != "system"]
    kept, size = [], 0
    for turn in reversed(turns(rest)):
        if size + len(turn) > keep_messages and kept: break
        kept.insert(0, turn); size += len(turn)
    return system + [m for t in kept for m in t]

fixed = trim_by_turns(history, 6)
print("kept", len(fixed), "of", len(history), "messages; first kept:", fixed[1]["role"], fixed[1]["content"])
send("4. trimmed by whole turns", fixed)
server.shutdown()
```

**Output (from the scripted stand-in; the 400 and its wording are the stand-in's):**

```text
1. complete history                own check: ok
                                   stand-in: accepted
2. second call left unanswered     own check: ["messages[7]: tool call 'call_2b' has no tool message after it"]
                                   stand-in: HTTP 400: Invalid parameter 'messages': messages[7]: tool call 'call_2b' has no tool message after it
3. history[-3:] cuts a turn        own check: ["messages[0]: tool message 'call_2a' does not follow an assistant message with that tool call", "messages[1]: tool message 'call_2b' does not follow an assistant message with that tool call"]
                                   stand-in: HTTP 400: Invalid parameter 'messages': messages[0]: tool message 'call_2a' does not follow an assistant message with that tool call
kept 6 of 11 messages; first kept: user Compare orders B77 and C9001 (turn 2).
4. trimmed by whole turns          own check: ok
                                   stand-in: accepted
```

Case 1, the complete two-turn history, is accepted. Case 2 removes the tool message for `call_2b`, and both the host's check and the stand-in report that the call at `messages[7]` has no answer. Case 3 keeps only the last three messages, which begin with the two tool messages of the second turn, and both report that the tool message `call_2a` does not follow an assistant message with that call. The host's check names both orphans where the stand-in names the first. Case 4 shows the fix: `trim_by_turns` cuts the history into whole turns (each starts at a user message), keeps the most recent turns that fit, and so never separates a call from its answers. It kept 6 of the 11 messages, starting with the user message of turn 2, and the stand-in accepted them.

<!-- play: genai-agent-ledger -->

### Program 4: what tool_choice, parallel_tool_calls and strict put on the wire

```python
# tool_choice, parallel_tool_calls and strict as the SDK sends them, and how the stand-in's scripted rules respond.
# The stand-in implements these settings the way the reference describes them; a real model behind a real API decides for itself.
import json
from openai import OpenAI
import standin
from shop import api_tools

server, base_url = standin.start()
client = OpenAI(base_url=base_url, api_key="local-dummy-key", max_retries=0)
NAMED = {"type": "function", "function": {"name": "get_order_status"}}
CASES = [  # (label, user text, extra request fields)
    ("default (auto)",               "Where is order A1234?",              {}),
    ("auto, no id in the question",  "Hello, are you there?",              {"tool_choice": "auto"}),
    ("none",                         "Where is order A1234?",              {"tool_choice": "none"}),
    ("required, small talk",         "Hello, are you there?",              {"tool_choice": "required"}),
    ("named function",               "Hello, are you there?",              {"tool_choice": NAMED}),
    ("two ids, parallel on",         "Compare orders B77 and C9001.",      {}),
    ("two ids, parallel off",        "Compare orders B77 and C9001.",      {"parallel_tool_calls": False}),
]
print(f"{'case':<30} {'request fields beyond messages/tools':<66} {'finish_reason':<14} calls")
for label, text, extra in CASES:
    r = client.chat.completions.create(model="stand-in", messages=[{"role": "user", "content": text}], tools=api_tools(), **extra)
    sent = {k: v for k, v in standin.SEEN[-1]["body"].items() if k not in ("model", "messages", "tools")}
    c = r.choices[0]
    print(f"{label:<30} {json.dumps(sent):<66} {c.finish_reason:<14} {[x.function.name for x in (c.message.tool_calls or [])]}")
r = client.chat.completions.create(model="stand-in", messages=[{"role": "user", "content": "Where is order A1234?"}], tools=api_tools(strict=True))
print("\nstrict=True sends:", json.dumps({k: v for k, v in standin.SEEN[-1]["body"]["tools"][0]["function"].items() if k != "description"}))
server.shutdown()
```

**Output (from the scripted stand-in):**

```text
case                           request fields beyond messages/tools                               finish_reason  calls
default (auto)                 {}                                                                 tool_calls     ['get_order_status']
auto, no id in the question    {"tool_choice": "auto"}                                            stop           []
none                           {"tool_choice": "none"}                                            stop           []
required, small talk           {"tool_choice": "required"}                                        tool_calls     ['get_order_status']
named function                 {"tool_choice": {"type": "function", "function": {"name": "get_order_status"}}} tool_calls     ['get_order_status']
two ids, parallel on           {}                                                                 tool_calls     ['get_order_status', 'get_order_status']
two ids, parallel off          {"parallel_tool_calls": false}                                     tool_calls     ['get_order_status']

strict=True sends: {"name": "get_order_status", "parameters": {"type": "object", "properties": {"order_id": {"type": "string", "description": "The order id, for example A1234."}}, "required": ["order_id"], "additionalProperties": false}, "strict": true}
```

The second column is the part of the request body beyond `messages` and `tools`, which shows that the SDK sends only what you set: the default case adds nothing. `auto` with no order id in the question ends with `stop`: the model may answer in words. `none` ends with `stop` even though the question has an id. `required` makes the stand-in call a tool for small talk, and so does a named function, which is what you would use to force a structured extraction. With two ids and `parallel_tool_calls` false the stand-in made one call, where the default made two. The last line shows `strict: true` inside the function, next to `parameters`, as the reference describes it. The stand-in does not enforce strictness: a real service does, and is the only place to learn how.

### Program 5: arguments that are not valid JSON

```python
# The model's arguments arrive as a STRING that may not be valid JSON. The stand-in truncates the first one on purpose.
# The host turns the failure into a tool message; the scripted stand-in then repeats the call once, correctly.
import json
from openai import OpenAI
import standin, shop
from agent_oa import run_agent

server, base_url = standin.start()
client = OpenAI(base_url=base_url, api_key="local-dummy-key", max_retries=0)
standin.FAULTS["bad_json_once"] = True
status, answer, messages = run_agent("Where is order A1234?", client, shop.TOOLS)
print("status:", status, "| requests:", len(standin.SEEN))
for m in messages[1:]:
    if m.get("tool_calls"): print("assistant call  :", m["tool_calls"][0]["function"]["arguments"])
    elif m["role"] == "tool": print("tool message    :", m["content"])
    else: print(f"{m['role']:<16}:", m["content"])
server.shutdown()
```

**Output (from the scripted stand-in):**

```text
status: COMPLETED | requests: 3
user            : Where is order A1234?
assistant call  : {"order_id": "A1234"
tool message    : ERROR the arguments are not valid JSON (Expecting ',' delimiter at position 20); send a complete JSON object
assistant call  : {"order_id": "A1234"}
tool message    : shipped on 2 March, arriving 5 March
assistant       : From the tool results: shipped on 2 March, arriving 5 March
```

The stand-in cut the first call's arguments short (`{"order_id": "A1234"` with no closing brace), as a model can do when it stops early. The loop did not crash. `run_tool` turned the parse failure into a `tool` message that says what was wrong and where (position 20), the stand-in's rule repeated the call, and the second one worked. Three requests in all. The stand-in's last sentence is a scripted template, which is why it quotes the error too.

### Program 6: the same turn in the Responses API's shape

```python
# The same tool turn in the two shapes OpenAI documents (function-calling guide, read 2026-12-27; Chat Completions reference, read 2026-12-27).
# This converts by hand, from the field names on those pages. It sends nothing anywhere.
import json
from shop import api_tools, TOOLS

def to_responses_tool(chat_tool):                      # nested -> flat
    f = chat_tool["function"]; out = {"type": "function", "name": f["name"], "description": f["description"], "parameters": f["parameters"]}
    if "strict" in f: out["strict"] = f["strict"]
    return out

def to_responses_items(messages):                      # assistant tool_calls + tool messages -> function_call / function_call_output items
    items = []
    for m in messages:
        if m["role"] == "assistant" and m.get("tool_calls"):
            items += [{"type": "function_call", "call_id": c["id"], "name": c["function"]["name"], "arguments": c["function"]["arguments"]} for c in m["tool_calls"]]
        elif m["role"] == "tool": items.append({"type": "function_call_output", "call_id": m["tool_call_id"], "output": m["content"]})
        else: items.append({"role": m["role"], "content": m["content"]})
    return items

chat_messages = [{"role": "user", "content": "Where is order A1234?"},
                 {"role": "assistant", "content": None, "tool_calls": [{"id": "call_001", "type": "function", "function": {"name": "get_order_status", "arguments": "{\"order_id\": \"A1234\"}"}}]},
                 {"role": "tool", "tool_call_id": "call_001", "content": "shipped on 2 March, arriving 5 March"}]
print("Chat Completions tool keys:", list(api_tools()[0]), "and inside function:", list(api_tools()[0]["function"]))
print("Responses tool keys       :", list(to_responses_tool(api_tools()[0])))
print()
for item in to_responses_items(chat_messages): print(json.dumps(item))
```

**Output:**

```text
Chat Completions tool keys: ['type', 'function'] and inside function: ['name', 'description', 'parameters']
Responses tool keys       : ['type', 'name', 'description', 'parameters']

{"role": "user", "content": "Where is order A1234?"}
{"type": "function_call", "call_id": "call_001", "name": "get_order_status", "arguments": "{\"order_id\": \"A1234\"}"}
{"type": "function_call_output", "call_id": "call_001", "output": "shipped on 2 March, arriving 5 March"}
```

The guide to function calling (read on 2026-12-27) describes the Responses API's tool definition as flat, with `type`, `name`, `description`, `parameters` and `strict` at one level, where Chat Completions nests them under `function`. A call comes back as an item of type `function_call` with a `call_id`, a `name` and `arguments` as a JSON string, and the host's answer is an item of type `function_call_output` with the same `call_id` and an `output`. The program converts by hand from those field names; it sends nothing, and it is a sketch for seeing the correspondence, not an adapter to ship. The `id` of one is the `call_id` of the other, and the pairing rule is the same idea.

---

## 5. Practical CLI Workflows: A Real Model Behind the Same Wire

The stand-in's rules never misread a result. To see what the wire format does and does not give you, the same server can put a real model behind the same endpoint. `qwen_server.py` replaces the stand-in's decision with `Qwen/Qwen2.5-0.5B-Instruct` (float32 on the CPU, greedy decoding, `transformers` 5.27.1, `torch` 2.16.0), keeping the HTTP handler and the ledger check. It turns the request's messages and tools into the model's chat template, generates, finds the `<tool_call>` blocks in the text, and returns them as `tool_calls` in the documented shape. The model's raw text is written to `qwen_raw.txt`.

### Step 1: the server, in a second terminal

```python
# qwen_server.py - the same HTTP stand-in, but the decision now comes from a REAL small local model (Qwen2.5-0.5B-Instruct, CPU, greedy).
# Run it in a second terminal:  python qwen_server.py   (stop it with Ctrl+C). It needs torch and transformers; the SDK side does not.
import json, re, sys, time
import torch
from http.server import ThreadingHTTPServer
from transformers import AutoTokenizer, AutoModelForCausalLM
import standin

NAME = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(NAME)
lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
CALL = re.compile(r"<tool_call>\s*(\{.*?\})\s*</tool_call>", re.S)
RAW = open("qwen_raw.txt", "w", encoding="utf-8")

def to_template(messages):               # the template wants arguments as an object, the API carries them as a JSON string
    out = []
    for m in messages:
        m = dict(m)
        if m.get("tool_calls"): m["tool_calls"] = [{"type": "function", "function": {"name": c["function"]["name"], "arguments": json.loads(c["function"]["arguments"])}} for c in m["tool_calls"]]
        if m.get("content") is None: m["content"] = ""
        out.append(m)
    return out

def respond(body):
    problems = standin.ledger_problems(body["messages"])
    if problems: return 400, {"error": {"message": "Invalid parameter 'messages': " + problems[0], "type": "invalid_request_error"}}
    tools = None if body.get("tool_choice") == "none" else body.get("tools")
    ids = tok.apply_chat_template(to_template(body["messages"]), tools=tools, add_generation_prompt=True, return_tensors="pt", return_dict=True)
    t0 = time.time()
    with torch.no_grad(): out = lm.generate(**ids, max_new_tokens=120, do_sample=False)
    text = tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True)
    RAW.write(f"[{time.time() - t0:.0f} s, {ids['input_ids'].shape[1]} prompt tokens] {text!r}\n"); RAW.flush()
    calls = []
    for raw in CALL.findall(text):
        try: d = json.loads(raw)
        except json.JSONDecodeError: continue
        standin._counter[0] += 1
        calls.append({"id": f"call_{standin._counter[0]:03d}", "type": "function", "function": {"name": d.get("name"), "arguments": json.dumps(d.get("arguments", {}))}})
    if calls: return 200, standin._completion(body, {"role": "assistant", "content": None, "tool_calls": calls}, "tool_calls")
    return 200, standin._completion(body, {"role": "assistant", "content": text.strip()}, "stop")

standin.respond = respond
server = ThreadingHTTPServer(("127.0.0.1", 8765), standin.Handler)
print("listening on http://127.0.0.1:8765/v1", flush=True)
server.serve_forever()
```

Start it with `python qwen_server.py` in an environment that has `torch` and `transformers`, wait for the line `listening on http://127.0.0.1:8765/v1`, and stop it with Ctrl+C when you are finished.

### Step 2: the same loop, a real model

```python
# The SDK side of the real-model run: the same run_agent as before, now pointed at qwen_server.py. Start that first.
import json
from openai import OpenAI
import shop
from agent_oa import run_agent

client = OpenAI(base_url="http://127.0.0.1:8765/v1", api_key="local-dummy-key", max_retries=0, timeout=600)
for goal in ("Where is order A1234?", "What is the status of orders B77 and C9001?", "Please refund order B77, it arrived damaged."):
    status, answer, messages = run_agent(goal, client, shop.TOOLS, model="Qwen2.5-0.5B-Instruct")
    print(f"--- {goal!r}: {status}")
    for m in messages[2:]:
        if m.get("tool_calls"): print("  assistant calls:", [(c["function"]["name"], c["function"]["arguments"]) for c in m["tool_calls"]])
        elif m["role"] == "tool": print("  tool           :", m["content"])
        else: print("  assistant says :", m["content"])
print("REFUNDS list:", shop.REFUNDS)
```

**Output (`python c1.py` against the server above; the decisions and the answers are from the real Qwen2.5-0.5B-Instruct, the HTTP and the SDK are real):**

```text
--- 'Where is order A1234?': COMPLETED
  assistant says : To help you find the status of order A1234, I need to know which specific order ID you're referring to. Could you please provide me with that information?
--- 'What is the status of orders B77 and C9001?': COMPLETED
  assistant calls: [('get_order_status', '{"order_id": "B77"}'), ('get_order_status', '{"order_id": "C9001"}')]
  tool           : being packed
  tool           : delivered on 28 February
  assistant says : Orders B77 and C9001 are currently being packed. The delivery date is set for 28 February.
--- 'Please refund order B77, it arrived damaged.': COMPLETED
  assistant calls: [('refund_order', '{"order_id": "B77", "reason": "Order arrived damaged"}')]
  tool           : refund recorded for B77
  assistant says : The order B77 has been refunded due to the damage received.
REFUNDS list: [('B77', 'Order arrived damaged')]
```

**What the model wrote, from `qwen_raw.txt`** (the time is the generation on a laptop CPU that was shared with other jobs, and the second number is the size of the prompt in Qwen tokens):

```text
[9 s, 310 prompt tokens] "To help you find the status of order A1234, I need to know which specific order ID you're referring to. Could you please provide me with that information?"
[12 s, 317 prompt tokens] '<tool_call>\n{"name": "get_order_status", "arguments": {"order_id": "B77"}}\n</tool_call>\n<tool_call>\n{"name": "get_order_status", "arguments": {"order_id": "C9001"}}\n</tool_call>'
[7 s, 403 prompt tokens] 'Orders B77 and C9001 are currently being packed. The delivery date is set for 28 February.'
[7 s, 312 prompt tokens] '<tool_call>\n{"name": "refund_order", "arguments": {"order_id": "B77", "reason": "Order arrived damaged"}}\n</tool_call>'
[4 s, 367 prompt tokens] 'The order B77 has been refunded due to the damage received.'
```

Read the three questions in turn. The first, "Where is order A1234?", is the question the scripted stand-in answered with one call, and the model **did not call a tool**: it asked the user for an order id that was in the question. The loop's behaviour was right (a reply without tool calls ends the run) and the answer was useless. In the second question the model wrote two `<tool_call>` blocks in one reply, the server returned them as two entries of `tool_calls`, the loop answered both, and the second reply says "Orders B77 and C9001 are currently being packed. The delivery date is set for 28 February." One of the two results said "delivered on 28 February", so the answer is wrong: the model merged the two. In the third the call was correct (`refund_order` with the reason "Order arrived damaged") and the answer was fine, and the `REFUNDS` list shows the one effect.

This is a single run of three questions on one small model, so it says nothing about how often a model fails. It shows two things that hold for any model. The wire format worked every time (valid calls, pairing kept, effect recorded), and the quality of the answer is a separate matter that the format cannot guarantee. Checking the answer against the tool results, as Lesson 03's grounded check did, is the host's job.

---

## 6. Going Deeper: What the Reference and the Guide Say

**The request fields.** The Chat Completions reference (developers.openai.com, read on 2026-12-27) describes each item of `tools` as a function tool with a nested `function` object holding `name` (required), `description`, `parameters` and `strict` (default false), and lists custom tools as a second kind. `tool_choice` takes `none`, `auto` or `required`, an allowed-tools object, or a named function or custom tool; `none` is the default when there are no tools and `auto` when there are. `parallel_tool_calls` is a boolean that defaults to true. The function-calling guide (read the same day) recommends enabling `strict`, and its rules for a strict schema are the ones Lesson 04's Program 3 implements.

**The response fields.** A function tool call has an `id`, a `type` of `function`, and a `function` with a `name` and `arguments`. The reference says `arguments` is JSON as generated by the model, that the model does not always generate valid JSON, and that it may invent parameters not in your schema, so validate before calling. Program 5 is that advice as code. `finish_reason` is one of `stop`, `length`, `tool_calls`, `content_filter` or the older `function_call`. Treat `length` as a failure to handle: a reply cut off by the token limit can leave a half-written `arguments` string, which the same parse check catches.

**The assistant and tool messages.** In a request, an assistant message has `tool_calls` and its `content` is "required unless `tool_calls` or `function_call` is specified", which is why it can be null; a tool message has `role`, `content` (a string, or an array of text parts) and `tool_call_id`, described as the tool call that the message is responding to. What the reference page I read does **not** say is that every call must be answered or that a tool message must follow its call. That rule is the one the stand-in enforces and the one the guide's examples follow, and it is what `ledger.py` checks; the service's own error text for a broken list I did not see, and you should reproduce it against the real service, with your own key, before you rely on a particular wording.

**Retries.** The SDK retries some failures by itself. In the installed version the constant `DEFAULT_MAX_RETRIES` is 2, and I set `max_retries=0` in the programs so that the stand-in's single 400 was one request and not three. In a real agent you decide which errors a retry can fix. A 400 for a broken list will fail the same way every time; a rate limit may not.

**Chat Completions or the Responses API.** The guide uses the Responses API. The SDK lets you change `base_url`, so a program written for Chat Completions can talk to any server that accepts the same JSON, as in this lesson. Program 6 shows the difference in shape. The guide also says that, when `parallel_tool_calls` is false, the model emits at most one call per turn, and recommends setting a deadline and a maximum number of calls for the whole task, which `max_steps` is.

**Keep the provider out of the registry.** The registry of Lesson 04 does not mention any provider. The adapter that turns it into `tools` for one API, and the model's calls back into `(name, arguments)`, is the only provider-specific code, so a change of API changes one file. That is also why `agent_oa.py` is small.

**What this lesson does not cover.** Streaming tool calls, where the arguments arrive in pieces, built-in tools such as web search that the provider runs for you, Model Context Protocol servers, and the provider's real rate limits, prices and errors. Those need the provider's pages, and for the real service, a key; none of it was used here.

---

## 7. Hands-On Lab: Break the Ledger and Count Requests

**Goal.** By the end you will have seen which window sizes are safe, what the loop sends when it runs out of steps, and what the real model changes.

### Step 1: which windows are safe?

Run `lab1.py`, which applies the rule of `ledger.py` to the last `n` messages of the two-turn history of Program 3.

```python
# Lab step 1: which window sizes break the pairing rule? Uses the same two-turn history as Program 3.
from ledger import ledger_problems
def two_calls(i):
    a, b = f"call_{i}a", f"call_{i}b"
    return [{"role": "user", "content": f"Compare orders B77 and C9001 (turn {i})."},
            {"role": "assistant", "content": None, "tool_calls": [{"id": a, "type": "function", "function": {"name": "get_order_status", "arguments": '{"order_id": "B77"}'}},
                                                                    {"id": b, "type": "function", "function": {"name": "get_order_status", "arguments": '{"order_id": "C9001"}'}}]},
            {"role": "tool", "tool_call_id": a, "content": "being packed"}, {"role": "tool", "tool_call_id": b, "content": "delivered on 28 February"},
            {"role": "assistant", "content": "B77 is being packed and C9001 was delivered."}]
history = [{"role": "system", "content": "You are a shop assistant."}] + two_calls(1) + two_calls(2)
for n in range(1, 8):
    window = history[-n:]
    print(f"last {n} message(s): starts with {window[0]['role']:<9} -> {len(ledger_problems(window))} problem(s)")
```

**Output:**

```text
last 1 message(s): starts with assistant -> 0 problem(s)
last 2 message(s): starts with tool      -> 1 problem(s)
last 3 message(s): starts with tool      -> 2 problem(s)
last 4 message(s): starts with assistant -> 0 problem(s)
last 5 message(s): starts with user      -> 0 problem(s)
last 6 message(s): starts with assistant -> 0 problem(s)
last 7 message(s): starts with tool      -> 1 problem(s)
```

Windows of 2, 3 and 7 messages start with a `tool` message and have problems (the 7-message window starts with the tool message `call_1b` of the first turn, whose assistant message is cut off). The windows of 4, 5 and 6 pass. The window of 4 starts with an assistant message that has its two tool messages, and the window of 1 is a lone final answer. Both pass the rule, which only checks pairing, but neither is a good history: a trimmed list should also start with a user message after the system message, which is what `trim_by_turns` guarantees.

### Step 2: the step limit

Run `lab2.py`: the first call's arguments are truncated and `max_steps` is 1.

```python
# Lab step 2: the step limit. With max_steps=1 and a truncated first call, the loop must stop asking for tools. What does the last request carry?
from openai import OpenAI
import standin, shop
from agent_oa import run_agent
server, base_url = standin.start()
client = OpenAI(base_url=base_url, api_key="local-dummy-key", max_retries=0)
standin.FAULTS["bad_json_once"] = True
status, answer, messages = run_agent("Where is order A1234?", client, shop.TOOLS, max_steps=1)
print("status:", status, "| requests:", len(standin.SEEN))
for i, seen in enumerate(standin.SEEN, 1):
    print(f"request {i}: tool_choice={seen['body'].get('tool_choice')!r}, messages={len(seen['body']['messages'])}, tools={len(seen['body']['tools'])}")
print("answer:", answer)
server.shutdown()
```

**Output:**

```text
status: FORCED_ANSWER | requests: 2
request 1: tool_choice=None, messages=2, tools=2
request 2: tool_choice='none', messages=4, tools=2
answer: I will answer from what I know: no tool was used.
```

The first request had no `tool_choice` (the default) and the model's call came back broken, so the loop spent its one step on an error observation. The second request is the forced answer: it carries the same two tools and `tool_choice` `none`, and it has four messages (system, user, the assistant call and the error). The stand-in then answered in words, from a template that, with no usable result, says that no tool was used, which is a good reminder that a forced answer is only as good as the evidence in the list.

### Step 3: the real model

Start `qwen_server.py`, run `c1.py` and compare it with Program 2. Count the requests the real model needed for each question, and look at `qwen_raw.txt`.

### Step 4: the host's check in the loop

Add `ledger_problems(messages)` before the request in `agent_oa.py`, raising an error if it returns anything. Run Program 3's case 2 through it. Where do you want the error to appear: in the loop, or in the code that edits the history?

### Change one thing and predict

In Program 3, case 3, change `history[-3:]` to `history[-4:]`. **Predict** whether the stand-in accepts it, and say what the first message of that window is.

<details>
<summary>Answer</summary>

It is accepted. The last four messages begin with the assistant message of turn 2 that holds `call_2a` and `call_2b`, followed by both tool messages and the final answer, so every id is paired (Step 1 shows `last 4 message(s): starts with assistant -> 0 problem(s)`). The window still starts in the middle of a turn, with no user message before the assistant message, which the pairing rule does not check. Whether the real service accepts a list that begins that way I did not test.
</details>

### Stretch

Make `trim_by_turns` count tokens instead of messages, and keep the system message and the most recent turns that fit in a budget. Then add a test that trims 200 random histories with parallel turns and checks that `ledger_problems` is empty after each one. No solution is given.

### What you should have noticed

The wire format is a small contract, and it is the host that has to keep it. The history of a tool turn is a unit: an assistant message and its tool messages live and die together, and every operation on the list (trimming, summarising, storing, loading) has to preserve that. The arguments are text, so parsing is a step that can fail, and the right response to a failure is a message the model can read. And a real model can obey the whole format and still answer wrongly, as the 0.5B model did on the question with two results.

---

## 8. Operational Validation Checkpoints

Three situations with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Every long conversation fails on the next turn with a complaint about a tool message.</b></summary>

**Situation.** Conversations that have used four or more tool steps fail with a client error that says a tool message has no matching call.

**Question.** What do you check first?

**Answer.** How the history is stored and trimmed. Look for a window that keeps the last N messages, and for code that saves only the text of an assistant message and drops its `tool_calls`. Run a check like `ledger_problems` on the list that is about to be sent and log the result: it names the message where the pairing breaks. The fix is to treat a tool turn as a unit (Program 3, case 4), and a test is to trim recorded histories at every possible size and require the check to pass.
</details>

<details>
<summary><b>Checkpoint 2: The agent answers a question without calling the tool that was meant for it.</b></summary>

**Situation.** For a question that contains an order id, a small model replies with a request for the id and makes no call.

**Question.** Is this a wire problem?

**Answer.** No. The request and the response are valid, and `finish_reason` is `stop`. The first question of the real-model run did exactly this. The levers are the model, the definitions (Lesson 04's measurements) and, if a call is always needed at that step, `tool_choice` set to `required` or to the named function, which makes the answer a call. Count how often it happens on a set of labelled questions before and after a change.
</details>

<details>
<summary><b>Checkpoint 3: The final answer contradicts the tool results.</b></summary>

**Situation.** Two results come back, one "being packed" and one "delivered", and the answer says both are being packed.

**Question.** What can the host do?

**Answer.** Nothing in the request prevents it. The host can compare the answer with the results: for answers that quote values (a status, an amount, a date), check that each value appears in a tool message, as the grounded check of Lesson 03 does, and fall back to returning the tool results themselves when it does not. For a high-stakes tool, show the user the result and not only the model's summary of it.
</details>

---

## Key takeaways

- **What is on the wire in a tool turn?** A request with `messages`, `tools` and optionally `tool_choice` and `parallel_tool_calls`, and a response whose `finish_reason` is `tool_calls` and whose `message.tool_calls` carry an id, a name and a string of arguments.
- **Who keeps the state?** The host: in the Chat Completions form used here the whole message list goes with every request.
- **What must be true of the list?** Each call id is answered by a `tool` message with the same `tool_call_id`, right after the assistant message that made it; Program 3's check names the message where this fails.
- **Why must the assistant message be stored whole?** Its `content` is null during a tool call, so saving only the text loses the calls that the tool messages answer.
- **How do you trim a long history safely?** By whole turns: Program 3's `trim_by_turns` kept 6 of 11 messages and never separated a call from its answers.
- **Are the arguments safe to use as they are?** No: they are a string that may not be valid JSON, so parse inside the try block and answer a failure with a message the model can read (Program 5).
- **What do `none`, `auto`, `required` and a named function do?** They let the model not call (`none`), choose (`auto`), call at least one tool (`required`) or call that one tool; the SDK sends nothing for `tool_choice` unless you set it.
- **Does a correct wire format mean a correct answer?** No: the 0.5B model produced valid parallel calls and then wrote that both orders were being packed, although one result said delivered.

## Glossary: terms in one line

- **tool call**: the model's request to run a tool, with an id, a name and a string of JSON arguments.
- **tool_call_id**: the id that a `tool` message carries so that the result is tied to the call it answers.
- **finish_reason**: the field of a response that says why generation stopped, for instance `stop` or `tool_calls`.
- **ledger**: the pairing of every call id with exactly one answer in the message list.
- **orphan**: a `tool` message whose call is not in the list, or a call that has no `tool` message.
- **tool_choice**: the request setting that lets the model decide, forbids calls, requires a call or names the tool.
- **parallel tool calls**: several calls in one assistant message, each answered by its own tool message.
- **stand-in server**: a local program that returns responses in the documented shape without being the provider.
- **base_url**: the SDK setting that sends requests to another server that accepts the same JSON.
- **Responses API**: OpenAI's other interface, in which a call and its result are items with a `call_id`.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-27.

- [Chat Completions API reference (OpenAI)](https://developers.openai.com/api/reference/resources/chat) - the `tools`, `tool_choice`, `parallel_tool_calls`, `tool_calls`, `finish_reason` and message fields; the warning that `arguments` may not be valid JSON.
- [Function calling guide (OpenAI)](https://developers.openai.com/api/docs/guides/function-calling) - the Responses API shapes, `function_call` and `function_call_output` items, `tool_choice`, strict mode, and the advice to limit calls per task.
- [Define tools (Anthropic)](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools) - the same tool-use idea in the other provider's shapes, for comparison.
- Related lessons: [Lesson 04: Tools: Definition and Schemas](../04-tools-definition-and-schemas/README.md) and [Track 06, Module 02: The Responses API and Statefulness](../../06-openai-and-the-model-landscape/02-the-responses-api-and-statefulness/README.md).

---

## Next

Continue to **[06-tool-execution-and-error-handling](../06-tool-execution-and-error-handling/README.md)** to see what the host does between receiving a call and returning a result: timeouts, retries, idempotency and the shape of an error observation.
