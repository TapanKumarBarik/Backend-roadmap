# Module 10: The Anthropic Claude API

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of the Anthropic Claude API:**
> **The Messages API is a strict contract, not a variation of Chat Completions: every request carries a version header and a required `max_tokens`, instructions go in a top-level `system` field, tool results come back as blocks inside an ordinary `user` turn (all of them in one message, ahead of any text), and what the model did is told by `stop_reason`, never guessed from the text.** Port a client by mapping those rules, test the mapping against a local stand-in, and read every limit and price from the current documentation instead of from memory.

---

After this lesson you can send a Messages API request with the official `anthropic` SDK and with plain HTTP, name the headers and body fields that are required, run a complete tool-use loop (including parallel calls and a failed tool) and break its pairing rules on purpose to see the errors, convert an OpenAI-style conversation into the Messages shape with a tested adapter, read `stop_reason`, `usage` and the error shapes, work out when prompt caching pays for itself (and when it costs more than not caching), accumulate a streamed response event by event, and explain what changed in the current API version about sampling parameters and extended thinking. No key and no paid call is used: request and response shapes come from Anthropic's documentation (opened on 2026-12-26), and every demo runs against a local stand-in server that follows those shapes.

## 1. The question this lesson answers

Your team has a working OpenAI-style client and is asked to add Claude as a second provider. Changing the base URL and the key is not enough, and the failures are not subtle: the requests are rejected, or worse, accepted and handled differently. What exactly does the Messages API require? How do tools work when there is no `tool` role? How do you know whether a reply is finished, cut off or declined? What do cache hits save, and when does caching make a call dearer? And how do you test all of it without a key, so that the first real request is a formality?

---

## 2. Visual Mental Models

### One request, one response

```mermaid
flowchart TD
    A["Request: POST /v1/messages"] --> B["Headers: credential, anthropic-version, content-type"]
    A --> C["Body: model, max_tokens, messages, optional system and tools"]
    B --> D["Response: id, role, content blocks, stop_reason, usage"]
    C --> D
```

The request has two halves. The headers carry the credential and the API version; the body carries the conversation. The response is a single `message` object whose `content` is a list of typed blocks (`text`, `tool_use`, and possibly `thinking`), together with the `stop_reason` that tells you why generation ended and a `usage` object that tells you what it cost in tokens. Compare that with Chat Completions, where the answer is a string under `choices[0].message.content`: here the answer is a list, and your code must be written for a list.

### The tool loop has no tool role

```mermaid
flowchart TD
    A["user: question"] --> B["assistant: text + tool_use blocks, stop_reason tool_use"]
    B --> C["your code runs every tool"]
    C --> D["user: one tool_result per tool_use, first in the array"]
    D --> E["assistant: final answer, stop_reason end_turn"]
```

The conversation only ever contains `user` and `assistant` turns (the reference also accepts a `system` entry, which Section 6 comes back to). The model's request to call a function is a `tool_use` block inside an assistant turn. Your answer is a `tool_result` block inside the next user turn. If the model asked for two calls at once, both results go in the same user message, and the documentation requires the `tool_result` blocks to come first, with any text after them. The loop repeats while `stop_reason` is `tool_use`.

### What a cache hit saves

```mermaid
flowchart TD
    A["Request with a marked prefix"] --> B{"Prefix seen within its lifetime?"}
    B -- "no" --> C["Write: prefix costs more than normal input"]
    B -- "yes" --> D["Read: prefix costs a small fraction"]
    C --> E["Lifetime starts or restarts"]
    D --> E
```

Caching is a bet on timing. A marked prefix is written to the cache at a premium the first time and read back at a discount while the cache is alive; every hit refreshes the lifetime, and a gap longer than the lifetime means the next request pays the premium again. Program 5 puts numbers on both sides of the bet.

---

## 3. Worked Example: The Same Conversation, Two Contracts

> [!NOTE]
> **A constructed scenario, not a real incident.** The conversation, the city names and the prices are made up. The message counts come from the programs in Section 4, which ran against a local stand-in.

**Setup.** A support gateway keeps conversations in the OpenAI shape: a `developer` message, a user question, an assistant message with two `tool_calls`, and two `tool` messages with the results. Five messages. A developer adds a Claude adapter that changes the URL and the key and forwards the array unchanged, with `temperature` set to `0.2` as everywhere else in the gateway.

**What the contract says about that request.** Four things are wrong, and each one is checked by a program below. There is no `anthropic-version` header unless the SDK or your code adds it (Program 1: the stand-in rejects the call). There is no `max_tokens` (Program 1: the SDK refuses to build the request at all). There is a message with the role `tool`, which the Messages shape has no place for (Program 2). And `temperature` is a parameter the documentation lists as removed in API version `2026-10-21`: a request that sends it returns a 400 on every model (Program 1; Lab step 1 shows that an older version value changes the answer).

**The fix.** Do not patch the call site; write one adapter and test it. The adapter in Program 3 turns the five OpenAI messages into three: the user question, an assistant turn whose content is two `tool_use` blocks (the JSON-string `arguments` parsed into objects), and one user turn holding two `tool_result` blocks. It moves the developer text to the top-level `system` field, supplies a `max_tokens`, renames `parameters` to `input_schema`, and leaves `temperature` out. Five assertions check the shape rules from the documentation, and the real SDK then sends the result to the stand-in, which answers.

**The money side.** Suppose every request in that gateway starts with the same 40,000-token policy document. At a made-up price of 1.00 per million input tokens, ten requests cost 0.4000 for the document alone. With a 5-minute cache and requests a minute or four apart, the same ten cost 0.0860 (Program 5). The same cache with requests six minutes apart costs 0.5000, which is 25 percent more than not caching, because every request arrives after the lifetime ended and pays the write premium. The lesson is not "turn caching on"; it is "measure the gaps between your requests first".

---

## 4. Runnable Python Example: A Stand-In, Requests, Tools, Caching, Streams, Errors

Everything here uses the standard library plus the `anthropic` SDK, version 2.25.0, installed in a virtual environment. Nothing is sent to any provider: the SDK is pointed at a local server with `base_url`, and the credential is the placeholder string `"not-used"`.

### The stand-in server

> [!IMPORTANT]
> **Every output in this section comes from a local stand-in that follows the documented shape, not from the provider.** The stand-in enforces the rules that Anthropic's pages state (the required fields, the tool-result pairing, the error body, the removed sampling parameters, the thinking budget rule) and answers from a script. The wording of its error messages is its own (each begins `stand-in:`), its "cache" is a toy that counts four characters as one token, and it says nothing about how the real service behaves under load, how it counts tokens, or what a real model would answer.

```python
import hashlib, json, re, threading
from http.server import BaseHTTPRequestHandler, HTTPServer

LOG = []            # one entry per request the server received
CACHE = set()       # prefixes the pretend cache has seen
HITS = {"n": 0}     # counts attempts per scenario, so a retry can succeed or keep failing
MIN_CACHEABLE = 512 # the stand-in's own pretend minimum, in its crude "tokens" (the docs give a different number per model)

def tokens(obj):                                   # crude stand-in tokenizer: 4 characters per token, never the provider's count
    return max(1, len(json.dumps(obj, separators=(",", ":"))) // 4)

def err(code, kind, msg, extra=None):
    h = dict(extra or {})
    return code, {"type": "error", "error": {"type": kind, "message": "stand-in: " + msg}, "request_id": "req_standin"}, h

def blocks(content):
    return [{"type": "text", "text": content}] if isinstance(content, str) else content

def check(body, headers):
    if not (headers.get("authorization", "").startswith("Bearer ") or headers.get("x-api-key")):
        return err(401, "authentication_error", "no Authorization or x-api-key header")
    if "bad-key" in (headers.get("authorization", "") + headers.get("x-api-key", "")):
        return err(401, "authentication_error", "invalid credential")
    if not headers.get("anthropic-version"):
        return err(400, "invalid_request_error", "the anthropic-version header is required")
    for need in ("model", "max_tokens", "messages"):
        if need not in body:
            return err(400, "invalid_request_error", f"{need} is required")
    for gone in ("temperature", "top_p", "top_k"):
        if gone in body and headers["anthropic-version"] >= "2026-10-21":
            return err(400, "invalid_request_error", f"{gone} is removed in API version 2026-10-21")
    th = body.get("thinking")
    if th and th.get("type") == "enabled":
        b = th.get("budget_tokens", 0)
        if b < 1024 or b >= body["max_tokens"]:
            return err(400, "invalid_request_error", "budget_tokens must be at least 1024 and less than max_tokens")
    msgs = body["messages"]
    for i, m in enumerate(msgs):
        if m["role"] not in ("user", "assistant", "system"):
            return err(400, "invalid_request_error", f"messages.{i}.role: unknown role {m['role']!r}")
        if i > 0 and msgs[i - 1]["role"] == "assistant":
            ids = [b["id"] for b in blocks(msgs[i - 1]["content"]) if b.get("type") == "tool_use"]
            if ids:
                if m["role"] != "user":
                    return err(400, "invalid_request_error", "tool_use ids were found without tool_result blocks immediately after")
                got = [b for b in blocks(m["content"]) if b.get("type") == "tool_result"]
                first = [b.get("type") for b in blocks(m["content"])][: len(got)]
                if sorted(b["tool_use_id"] for b in got) != sorted(ids):
                    return err(400, "invalid_request_error", f"tool_use ids were found without tool_result blocks immediately after: {sorted(set(ids) - {b['tool_use_id'] for b in got})}")
                if any(t != "tool_result" for t in first):
                    return err(400, "invalid_request_error", "tool_result blocks must come first in the user message, text after them")
    return None

def usage_for(body, out_tokens):
    u = {"input_tokens": tokens(body["messages"]), "output_tokens": out_tokens}
    prefix = {"tools": body.get("tools"), "system": body.get("system")}
    marked = body.get("cache_control") or (isinstance(body.get("system"), list) and any("cache_control" in b for b in body["system"]))
    if marked:
        n = tokens(prefix)
        key = hashlib.sha256(json.dumps(prefix, sort_keys=True).encode()).hexdigest()
        if n >= MIN_CACHEABLE:
            if key in CACHE:
                u.update(cache_creation_input_tokens=0, cache_read_input_tokens=n)
            else:
                CACHE.add(key); u.update(cache_creation_input_tokens=n, cache_read_input_tokens=0)
        else:
            u.update(cache_creation_input_tokens=0, cache_read_input_tokens=0)
    return u

def last_text(body):
    m = body["messages"][-1]
    texts = [b.get("text", "") for b in blocks(m["content"]) if b.get("type") == "text"]
    return " ".join(texts)

def plan(body):
    """Decide the scripted reply: a list of content blocks and a stop_reason."""
    m = body["messages"][-1]
    results = [b for b in blocks(m["content"]) if b.get("type") == "tool_result"]
    if results:
        said = "; ".join(str(r.get("content")) + (" (error)" if r.get("is_error") else "") for r in results)
        return [{"type": "text", "text": f"Done. Tool said: {said}"}], "end_turn"
    text = last_text(body)
    if "weather in" in text and body.get("tools"):
        cities = re.findall(r"weather in ([A-Z][a-z]+)", text) + re.findall(r"and ([A-Z][a-z]+)", text)
        calls = [{"type": "tool_use", "id": f"toolu_standin_{i + 1}", "name": body["tools"][0]["name"], "input": {"location": c}} for i, c in enumerate(cities)]
        return [{"type": "text", "text": "I will look that up."}] + calls, "tool_use"
    if "refuse" in text:
        return [], "refusal"
    if "long answer" in text:
        full = "word " * 40
        cut = body["max_tokens"] * 4
        return [{"type": "text", "text": full[:cut]}], ("max_tokens" if cut < len(full) else "end_turn")
    think = [{"type": "thinking", "thinking": "(stand-in thinking text)", "signature": "stand-in-signature"}] if (body.get("thinking") or {}).get("type") == "enabled" else []
    return think + [{"type": "text", "text": "Hello from the stand-in."}], "end_turn"

def sse(name, data):
    return f"event: {name}\ndata: {json.dumps(data)}\n\n".encode()

class H(BaseHTTPRequestHandler):
    def do_POST(self):
        raw = self.rfile.read(int(self.headers["Content-Length"]))
        body = json.loads(raw)
        hdr = {k.lower(): v for k, v in self.headers.items()}   # header names are case-insensitive
        LOG.append({"path": self.path, "headers": hdr, "body": body})
        bad = check(body, hdr)
        if bad:
            return self.send_json(*bad)
        text = last_text(body)
        if "overloaded" in text:
            return self.send_json(*err(529, "overloaded_error", "Overloaded"))
        if "ratelimit" in text:
            return self.send_json(*err(429, "rate_limit_error", "rate limit"))
        if "broken" in text:
            return self.send_json(*err(500, "api_error", "internal error", {"x-should-retry": "false"}))
        content, stop = plan(body)
        out = tokens(content)
        if body.get("stream"):
            return self.stream(body, content, stop, out, text)
        msg = {"id": "msg_standin", "type": "message", "role": "assistant", "model": body["model"], "content": content,
               "stop_reason": stop, "stop_sequence": None, "usage": usage_for(body, out)}
        self.send_json(200, msg, {})
    def send_json(self, code, obj, extra):
        data = json.dumps(obj).encode()
        self.send_response(code); self.send_header("Content-Type", "application/json"); self.send_header("request-id", "req_standin")
        for k, v in extra.items(): self.send_header(k, v)
        self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)
    def stream(self, body, content, stop, out, text):
        self.send_response(200); self.send_header("Content-Type", "text/event-stream"); self.end_headers()
        w = self.wfile.write
        w(sse("message_start", {"type": "message_start", "message": {"id": "msg_standin", "type": "message", "role": "assistant", "content": [], "model": body["model"], "stop_reason": None, "stop_sequence": None, "usage": {"input_tokens": tokens(body["messages"]), "output_tokens": 1}}}))
        w(sse("ping", {"type": "ping"}))
        for i, b in enumerate(content):
            if b["type"] == "text":
                w(sse("content_block_start", {"type": "content_block_start", "index": i, "content_block": {"type": "text", "text": ""}}))
                parts = b["text"].split(" ")
                for j, p in enumerate(parts):
                    w(sse("content_block_delta", {"type": "content_block_delta", "index": i, "delta": {"type": "text_delta", "text": p + ("" if j == len(parts) - 1 else " ")}}))
                    if "midstream" in text and j == 1:
                        return w(sse("error", {"type": "error", "error": {"type": "overloaded_error", "message": "Overloaded"}}))
            else:
                w(sse("content_block_start", {"type": "content_block_start", "index": i, "content_block": {"type": "tool_use", "id": b["id"], "name": b["name"], "input": {}}}))
                js = json.dumps(b["input"])
                for k in range(0, len(js), 6):
                    w(sse("content_block_delta", {"type": "content_block_delta", "index": i, "delta": {"type": "input_json_delta", "partial_json": js[k:k + 6]}}))
            w(sse("content_block_stop", {"type": "content_block_stop", "index": i}))
        w(sse("message_delta", {"type": "message_delta", "delta": {"stop_reason": stop, "stop_sequence": None}, "usage": {"output_tokens": out}}))
        w(sse("message_stop", {"type": "message_stop"}))
    def log_message(self, *a): pass

def start():
    srv = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{srv.server_address[1]}"
```

It is about 150 lines. Read it once as a specification: `check` is the contract (credential, version header, required fields, removed parameters, thinking budget, tool-result pairing), `plan` decides the scripted reply, `usage_for` is the toy cache, and `stream` writes the documented event sequence.

### Program 1: the wire format, and what the SDK refuses to send

```python
import inspect, json, urllib.error, urllib.request
import anthropic, standin

base = standin.start()
client = anthropic.Anthropic(api_key="not-used", base_url=base)   # a placeholder, never a real key

# 1. What the SDK sends for the smallest possible call.
msg = client.messages.create(model="stand-in-model", max_tokens=100, system="Answer in one line.",
                             messages=[{"role": "user", "content": "Say hello."}])
req = standin.LOG[-1]
print("POST", req["path"])
for name in ("authorization", "anthropic-version", "content-type", "x-api-key"):
    print(f"  {name}: {req['headers'].get(name, '(not sent)')}")
print("  body:", json.dumps(req["body"]))
print("reply:", msg.stop_reason, [b.type for b in msg.content], msg.usage.input_tokens, msg.usage.output_tokens)

# 2. What the SDK refuses to send at all.
params = list(inspect.signature(client.messages.create).parameters)
print("\ncreate() has temperature / top_p / top_k:", [p for p in ("temperature", "top_p", "top_k") if p in params])
try:
    client.messages.create(model="stand-in-model", messages=[{"role": "user", "content": "hi"}])
except TypeError as e:
    print("no max_tokens ->", type(e).__name__, "(raised before any request)")
print("requests the server has seen so far:", len(standin.LOG))

# 3. The same request by hand, with and without the version header, with the legacy key header.
def raw(headers, body):
    r = urllib.request.Request(base + "/v1/messages", data=json.dumps(body).encode(), headers=headers, method="POST")
    try:
        with urllib.request.urlopen(r) as resp:
            return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())

body = {"model": "stand-in-model", "max_tokens": 100, "messages": [{"role": "user", "content": "hi"}]}
base_h = {"content-type": "application/json", "x-api-key": "not-used"}
for label, h, b in [("legacy x-api-key + version", {**base_h, "anthropic-version": "2026-10-21"}, body),
                    ("no anthropic-version", base_h, body),
                    ("no max_tokens", {**base_h, "anthropic-version": "2026-10-21"}, {k: v for k, v in body.items() if k != "max_tokens"}),
                    ("with temperature", {**base_h, "anthropic-version": "2026-10-21"}, {**body, "temperature": 0.2})]:
    code, out = raw(h, b)
    print(f"{label:28} -> {code} {out.get('error', {}).get('message', out.get('stop_reason'))}")
```

**Output** (from the stand-in, not from the provider):

```text
POST /v1/messages
  authorization: Bearer not-used
  anthropic-version: 2026-10-21
  content-type: application/json
  x-api-key: (not sent)
  body: {"max_tokens": 100, "messages": [{"role": "user", "content": "Say hello."}], "model": "stand-in-model", "system": "Answer in one line."}
reply: end_turn ['text'] 10 12

create() has temperature / top_p / top_k: []
no max_tokens -> TypeError (raised before any request)
requests the server has seen so far: 1
legacy x-api-key + version   -> 200 end_turn
no anthropic-version         -> 400 stand-in: the anthropic-version header is required
no max_tokens                -> 400 stand-in: max_tokens is required
with temperature             -> 400 stand-in: temperature is removed in API version 2026-10-21
```

Read the first block as the SDK's contract. The version of the SDK used here sent `Authorization: Bearer ...` and `anthropic-version: 2026-10-21`, and no `x-api-key`; the body is exactly the arguments you passed. The `create()` method has no `temperature`, `top_p` or `top_k` parameter at all, and leaving out `max_tokens` fails inside the SDK with a `TypeError` before any request exists (the stand-in's request count stays at 1). The last four lines are the same call made by hand: the legacy `x-api-key` header is accepted next to a version header, and each of the three omissions is rejected. The stand-in treats a missing version header as an error because the API overview lists the header as required; the field reference page lists it as optional, so do not rely on omitting it.

### Program 2: the tool loop, parallel calls and the three pairing mistakes

```python
import json
import anthropic, standin

client = anthropic.Anthropic(api_key="not-used", base_url=standin.start())
TOOLS = [{"name": "get_weather", "description": "Get the current weather for a city.",
          "input_schema": {"type": "object", "properties": {"location": {"type": "string"}}, "required": ["location"]}}]
WEATHER = {"Paris": "15 C, cloudy", "Rome": "21 C, sunny"}

def run_tool(block):
    city = block.input.get("location")
    if city not in WEATHER:                                   # a failed call is still answered, with is_error
        return {"type": "tool_result", "tool_use_id": block.id, "content": f"unknown city {city!r}", "is_error": True}
    return {"type": "tool_result", "tool_use_id": block.id, "content": WEATHER[city]}

def ask(question, max_rounds=4):
    messages = [{"role": "user", "content": question}]
    for round_no in range(1, max_rounds + 1):
        r = client.messages.create(model="stand-in-model", max_tokens=300, tools=TOOLS, messages=messages)
        print(f"round {round_no}: stop_reason={r.stop_reason!r} blocks={[b.type for b in r.content]}")
        if r.stop_reason != "tool_use":
            return "".join(b.text for b in r.content if b.type == "text"), messages
        messages.append({"role": "assistant", "content": r.content})            # the content, unchanged
        calls = [b for b in r.content if b.type == "tool_use"]
        messages.append({"role": "user", "content": [run_tool(b) for b in calls]})   # ONE user message, one result per call
    raise RuntimeError("round limit reached")

answer, messages = ask("What is the weather in Paris and Rome?")
print("answer:", answer)
print("roles on the wire:", [m["role"] for m in messages])
last_request = standin.LOG[-1]["body"]["messages"]
print("last request, user turn:", json.dumps(last_request[-1]["content"]))
print()
answer, _ = ask("What is the weather in Atlantis?")
print("answer:", answer)

print("\nthree ways to get the pairing wrong (each answered by the stand-in):")
def attempt(label, content, role="user"):
    r1 = client.messages.create(model="stand-in-model", max_tokens=300, tools=TOOLS, messages=[{"role": "user", "content": "What is the weather in Paris and Rome?"}])
    history = [{"role": "user", "content": "What is the weather in Paris and Rome?"}, {"role": "assistant", "content": r1.content}]
    try:
        client.messages.create(model="stand-in-model", max_tokens=300, tools=TOOLS, messages=history + [{"role": role, "content": content}])
        print(f"  {label}: accepted")
    except anthropic.BadRequestError as e:
        print(f"  {label}: {e.status_code} {e.body['error']['message']}")
a = {"type": "tool_result", "tool_use_id": "toolu_standin_1", "content": "15 C"}
b = {"type": "tool_result", "tool_use_id": "toolu_standin_2", "content": "21 C"}
attempt("one result for two calls", [a])
attempt("text before the results", [{"type": "text", "text": "Here you go:"}, a, b])
attempt("OpenAI-style 'tool' role", "15 C", role="tool")
attempt("both results, then text", [a, b, {"type": "text", "text": "Compare them."}])
```

**Output** (from the stand-in, not from the provider):

```text
round 1: stop_reason='tool_use' blocks=['text', 'tool_use', 'tool_use']
round 2: stop_reason='end_turn' blocks=['text']
answer: Done. Tool said: 15 C, cloudy; 21 C, sunny
roles on the wire: ['user', 'assistant', 'user']
last request, user turn: [{"type": "tool_result", "tool_use_id": "toolu_standin_1", "content": "15 C, cloudy"}, {"type": "tool_result", "tool_use_id": "toolu_standin_2", "content": "21 C, sunny"}]

round 1: stop_reason='tool_use' blocks=['text', 'tool_use']
round 2: stop_reason='end_turn' blocks=['text']
answer: Done. Tool said: unknown city 'Atlantis' (error)

three ways to get the pairing wrong (each answered by the stand-in):
  one result for two calls: 400 stand-in: tool_use ids were found without tool_result blocks immediately after: ['toolu_standin_2']
  text before the results: 400 stand-in: tool_result blocks must come first in the user message, text after them
  OpenAI-style 'tool' role: 400 stand-in: messages.2.role: unknown role 'tool'
  both results, then text: accepted
```

The loop is short. It appends the assistant `content` unchanged, runs every `tool_use` block, and sends one user message with one `tool_result` per call; the printed last request shows both results in a single turn, with the ids that the model's blocks carried. The second question shows the failure path: the tool could not find the city, so the result carries `is_error: true` and the model's next turn is still a normal `end_turn`. The last four lines break the pairing on purpose. One result for two calls, text in front of the results and a `tool` role are each rejected by the stand-in, whose messages echo the documented rules; the same results followed by text are accepted. The wording is the stand-in's, but the rules come from the "Handle tool calls" page: results must come immediately after the tool use, as one `tool_result` block for each `tool_use` block, and ahead of any text.

### Program 3: an OpenAI-to-Messages adapter, tested

The adapter is a separate module so that the lab can import it.

```python
import json

def to_anthropic(openai_req):
    """Map an OpenAI-style chat request to the Messages shape. Only what this lesson covers."""
    system, out = [], []
    for m in openai_req["messages"]:
        role = m["role"]
        if role in ("system", "developer"):
            system.append(m["content"])                              # instructions leave the array
        elif role == "tool":                                         # a tool result becomes a block in a USER turn
            block = {"type": "tool_result", "tool_use_id": m["tool_call_id"], "content": m["content"]}
            if out and out[-1]["role"] == "user" and isinstance(out[-1]["content"], list) and out[-1]["content"][-1]["type"] == "tool_result":
                out[-1]["content"].append(block)                     # consecutive results share one user message
            else:
                out.append({"role": "user", "content": [block]})
        elif role == "assistant" and m.get("tool_calls"):
            blocks = [{"type": "text", "text": m["content"]}] if m.get("content") else []
            for c in m["tool_calls"]:                                # arguments: JSON string -> object
                blocks.append({"type": "tool_use", "id": c["id"], "name": c["function"]["name"], "input": json.loads(c["function"]["arguments"])})
            out.append({"role": "assistant", "content": blocks})
        else:
            out.append({"role": role, "content": m["content"]})
    req = {"model": openai_req["model"], "messages": out,
           "max_tokens": openai_req.get("max_completion_tokens") or openai_req.get("max_tokens") or 1024}   # required here, optional there
    if system:
        req["system"] = "\n\n".join(system)
    if openai_req.get("tools"):
        req["tools"] = [{"name": t["function"]["name"], "description": t["function"].get("description", ""), "input_schema": t["function"]["parameters"]} for t in openai_req["tools"]]
    return req
```

```python
import json
from adapter import to_anthropic

openai_req = {
    "model": "stand-in-model",
    "messages": [
        {"role": "developer", "content": "Be brief."},
        {"role": "user", "content": "What is the weather in Paris and Rome?"},
        {"role": "assistant", "content": None, "tool_calls": [
            {"id": "call_1", "type": "function", "function": {"name": "get_weather", "arguments": "{\"location\": \"Paris\"}"}},
            {"id": "call_2", "type": "function", "function": {"name": "get_weather", "arguments": "{\"location\": \"Rome\"}"}}]},
        {"role": "tool", "tool_call_id": "call_1", "content": "15 C"},
        {"role": "tool", "tool_call_id": "call_2", "content": "21 C"},
    ],
    "tools": [{"type": "function", "function": {"name": "get_weather", "description": "Weather for a city.",
               "parameters": {"type": "object", "properties": {"location": {"type": "string"}}, "required": ["location"]}}}],
}
a = to_anthropic(openai_req)
for key, value in a.items():                                  # one line per top-level field
    print(f"{key}: {json.dumps(value)}")

# Checks: the shape rules from the documentation, asserted on the adapter's output.
assert "system" in a and all(m["role"] in ("user", "assistant") for m in a["messages"])
assert a["max_tokens"] > 0
assert [m["role"] for m in a["messages"]] == ["user", "assistant", "user"]
assert [b["type"] for b in a["messages"][2]["content"]] == ["tool_result", "tool_result"]
assert a["messages"][1]["content"][0]["input"] == {"location": "Paris"}
print("\nall adapter checks passed")

# And the stand-in accepts the result, through the real SDK.
import anthropic, standin
client = anthropic.Anthropic(api_key="not-used", base_url=standin.start())
r = client.messages.create(**a)
print("stand-in answered:", r.stop_reason, r.content[0].text)
```

**Output** (the last line from the stand-in, not from the provider):

```text
model: "stand-in-model"
messages: [{"role": "user", "content": "What is the weather in Paris and Rome?"}, {"role": "assistant", "content": [{"type": "tool_use", "id": "call_1", "name": "get_weather", "input": {"location": "Paris"}}, {"type": "tool_use", "id": "call_2", "name": "get_weather", "input": {"location": "Rome"}}]}, {"role": "user", "content": [{"type": "tool_result", "tool_use_id": "call_1", "content": "15 C"}, {"type": "tool_result", "tool_use_id": "call_2", "content": "21 C"}]}]
max_tokens: 1024
system: "Be brief."
tools: [{"name": "get_weather", "description": "Weather for a city.", "input_schema": {"type": "object", "properties": {"location": {"type": "string"}}, "required": ["location"]}}]

all adapter checks passed
stand-in answered: end_turn Done. Tool said: 15 C; 21 C
```

The five-message conversation became three messages, and the two tool results share one user turn. The checks encode the rules of the contract: only `user` and `assistant` roles, a positive `max_tokens`, the system text in its own field, results as blocks, arguments as objects. Two limits of the adapter are worth saying aloud. It carries the ids over unchanged (`call_1`, `call_2`); the stand-in accepts them, but this lesson did not check how the real service treats an id that it did not generate, so test that against the real API before you depend on it. And it covers only text and function tools; images, audio, `tool_choice` and streaming each need their own mapping.

### Program 4: stop reasons

```python
import anthropic, standin

client = anthropic.Anthropic(api_key="not-used", base_url=standin.start())

ACTIONS = {                                   # one row per documented stop_reason this lesson handles
    "end_turn": "use the text",
    "max_tokens": "cut by your limit: raise max_tokens or continue, and mark the output incomplete",
    "tool_use": "run the tools, send tool_result blocks, call again",
    "refusal": "a normal HTTP 200: show the user a refusal message, do not treat it as an error",
    "stop_sequence": "your own marker was emitted: use the text before it",
    "pause_turn": "a server-tool loop hit its iteration limit: read the docs before continuing",
    "model_context_window_exceeded": "the response filled the context window: treat as truncated",
    "schema_enforcement_failed": "discard the output and do not run its calls",
}

def handle(message):
    reason = message.stop_reason
    text = "".join(b.text for b in message.content if b.type == "text")
    return reason, len(text), ACTIONS.get(reason, "unknown value: log it and fail safe")

for label, question, limit in [("normal", "hi", 100), ("cut off", "long answer please", 20), ("full room", "long answer please", 200), ("declined", "refuse this", 100)]:
    m = client.messages.create(model="stand-in-model", max_tokens=limit, messages=[{"role": "user", "content": question}])
    reason, n, action = handle(m)
    print(f"{label:10} max_tokens={limit:3} stop_reason={reason:10} text chars={n:3} -> {action}")
print("an unlisted value ->", handle(type("M", (), {"stop_reason": "something_new", "content": []}))[2])
```

**Output** (from the stand-in, not from the provider):

```text
normal     max_tokens=100 stop_reason=end_turn   text chars= 24 -> use the text
cut off    max_tokens= 20 stop_reason=max_tokens text chars= 80 -> cut by your limit: raise max_tokens or continue, and mark the output incomplete
full room  max_tokens=200 stop_reason=end_turn   text chars=200 -> use the text
declined   max_tokens=100 stop_reason=refusal    text chars=  0 -> a normal HTTP 200: show the user a refusal message, do not treat it as an error
an unlisted value -> unknown value: log it and fail safe
```

The table in the code is the set of values on the stop-reasons page (read 2026-12-26), each with the action that page implies. The scripted "cut off" row is the one to remember: the text was 80 characters of a 200-character answer, and nothing in the text says so. Only `stop_reason` does. The last line is a rule for your own code: the page says new values can appear, so an unknown one must be logged and handled safely, not fall through to "success".

### Program 5: prompt caching, in the toy and in arithmetic

```python
import anthropic, standin

client = anthropic.Anthropic(api_key="not-used", base_url=standin.start())
POLICY = "Refund policy clause. " * 150            # a long, stable prefix (about 750 stand-in tokens)

def call(system_text, question, mark=True):
    block = {"type": "text", "text": system_text}
    if mark:
        block["cache_control"] = {"type": "ephemeral"}
    r = client.messages.create(model="stand-in-model", max_tokens=50, system=[block],
                               messages=[{"role": "user", "content": question}])
    u = r.usage
    return f"input={u.input_tokens:4} cache_write={u.cache_creation_input_tokens} cache_read={u.cache_read_input_tokens}"

print("from the stand-in, whose cache is a toy (not the provider's):")
print("1st call, marked prefix  ", call(POLICY, "Question one?"))
print("2nd call, same prefix    ", call(POLICY, "Question two?"))
print("3rd call, prefix edited  ", call(POLICY + "!", "Question three?"))
print("short prefix, marked     ", call("Be brief.", "Question four?"))
print("long prefix, not marked  ", call(POLICY, "Question five?", mark=False))

# The cost model uses the documented multipliers and a MADE-UP price.
PRICE = 1.00 / 1_000_000          # made up: 1.00 per million input tokens, in any currency
WRITE_5M, WRITE_1H, READ = 1.25, 2.0, 0.10        # multipliers from the prompt-caching page (reads are 0.05 on some models)

def cost(times_min, prefix_tokens, ttl_min, write_mult):
    """Total input cost of the prefix for requests at the given minutes. A hit refreshes the lifetime."""
    total, expires = 0.0, -1
    for t in times_min:
        if t <= expires:
            total += prefix_tokens * READ * PRICE
        else:
            total += prefix_tokens * write_mult * PRICE
        expires = t + ttl_min
    return total

P = 40_000
print(f"\nprefix {P:,} tokens, made-up price {PRICE * 1_000_000:.2f} per million")
print(f"{'requests':>9} {'no cache':>9} {'5m cache':>9} {'1h cache':>9}   (requests one minute apart)")
for n in (1, 2, 3, 10, 100):
    ts = list(range(n))
    print(f"{n:>9} {n * P * PRICE:>9.4f} {cost(ts, P, 5, WRITE_5M):>9.4f} {cost(ts, P, 60, WRITE_1H):>9.4f}")

print("\nsame 10 requests, spaced by the gap (minutes):")
print(f"{'gap':>4} {'no cache':>9} {'5m cache':>9} {'1h cache':>9}")
for gap in (1, 4, 6, 30):
    ts = [i * gap for i in range(10)]
    print(f"{gap:>4} {10 * P * PRICE:>9.4f} {cost(ts, P, 5, WRITE_5M):>9.4f} {cost(ts, P, 60, WRITE_1H):>9.4f}")
```

**Output** (the first five lines from the stand-in's toy cache; everything after them is arithmetic on made-up numbers):

```text
from the stand-in, whose cache is a toy (not the provider's):
1st call, marked prefix   input=  10 cache_write=847 cache_read=0
2nd call, same prefix     input=  10 cache_write=0 cache_read=847
3rd call, prefix edited   input=  11 cache_write=847 cache_read=0
short prefix, marked      input=  11 cache_write=0 cache_read=0
long prefix, not marked   input=  11 cache_write=None cache_read=None

prefix 40,000 tokens, made-up price 1.00 per million
 requests  no cache  5m cache  1h cache   (requests one minute apart)
        1    0.0400    0.0500    0.0800
        2    0.0800    0.0540    0.0840
        3    0.1200    0.0580    0.0880
       10    0.4000    0.0860    0.1160
      100    4.0000    0.4460    0.4760

same 10 requests, spaced by the gap (minutes):
 gap  no cache  5m cache  1h cache
   1    0.4000    0.0860    0.1160
   4    0.4000    0.0860    0.1160
   6    0.4000    0.5000    0.1160
  30    0.4000    0.5000    0.1160
```

The first block shows the shape of the `usage` fields as the prompt-caching page describes them: `cache_creation_input_tokens` for what was written, `cache_read_input_tokens` for what was read, and `input_tokens` for what came after the last breakpoint. Editing one character of the prefix is a miss (the third line writes again). A prefix below the minimum is processed without caching and without an error (the fourth line: both counters are zero), and an unmarked prefix reports no cache fields at all. The multipliers are the documented ones, 1.25 for a 5-minute write, 2 for a 1-hour write and 0.1 for a read (the page lists 0.05 for some newer models, so read the line for your model). With them, the first table shows the break-even: two requests are enough for the 5-minute cache and three for the 1-hour cache. The second table is the trap. With a 6-minute gap the 5-minute cache costs 0.5000 against 0.4000 uncached, while the 1-hour cache still costs 0.1160.

### Program 6: streaming events, accumulated by hand

```python
import json
import anthropic, standin

client = anthropic.Anthropic(api_key="not-used", base_url=standin.start(), max_retries=0)
TOOLS = [{"name": "get_weather", "description": "Weather for a city.",
          "input_schema": {"type": "object", "properties": {"location": {"type": "string"}}, "required": ["location"]}}]

def events(question):
    return client.messages.create(model="stand-in-model", max_tokens=100, tools=TOOLS, stream=True,
                                  messages=[{"role": "user", "content": question}])

# 1. The raw event sequence, assembled by hand: text deltas and partial JSON.
print("event order for a tool call:")
names, text, partial = [], "", {}
for ev in events("What is the weather in Paris?"):
    names.append(ev.type if ev.type != "content_block_delta" else f"delta:{ev.delta.type}")
    if ev.type == "content_block_delta":
        if ev.delta.type == "text_delta":
            text += ev.delta.text
        elif ev.delta.type == "input_json_delta":
            partial[ev.index] = partial.get(ev.index, "") + ev.delta.partial_json
    if ev.type == "message_delta":
        stop = ev.delta.stop_reason
compact = []
for n in names:                                       # collapse runs of the same event name
    if compact and compact[-1][0] == n: compact[-1][1] += 1
    else: compact.append([n, 1])
print("  " + " > ".join(f"{n} x{c}" if c > 1 else n for n, c in compact))
print("text so far   :", repr(text))
print("partial JSON  :", {k: v for k, v in partial.items()})
print("parsed at stop:", {k: json.loads(v) for k, v in partial.items()}, "stop_reason:", stop)

# 2. A cut stream parses to nothing useful until the block is complete.
cut = partial[1][:10]
try:
    json.loads(cut)
except json.JSONDecodeError as e:
    print(f"first 10 characters {cut!r} -> {type(e).__name__}")

# 3. The SDK helper does the accumulation for you.
with client.messages.stream(model="stand-in-model", max_tokens=100, tools=TOOLS,
                            messages=[{"role": "user", "content": "What is the weather in Rome?"}]) as s:
    final = s.get_final_message()
print("helper result :", final.stop_reason, [(b.type, getattr(b, "input", None) or b.text) for b in final.content])

# 4. An error event in the middle of a stream.
got = ""
try:
    for ev in events("midstream please"):
        if ev.type == "content_block_delta":
            got += ev.delta.text
except Exception as e:
    print(f"mid-stream error: {type(e).__name__}, kept so far {got!r}")
```

**Output** (from the stand-in, not from the provider):

```text
event order for a tool call:
  message_start > content_block_start > delta:text_delta x5 > content_block_stop > content_block_start > delta:input_json_delta x4 > content_block_stop > message_delta > message_stop
text so far   : 'I will look that up.'
partial JSON  : {1: '{"location": "Paris"}'}
parsed at stop: {1: {'location': 'Paris'}} stop_reason: tool_use
first 10 characters '{"location' -> JSONDecodeError
helper result : tool_use [('text', 'I will look that up.'), ('tool_use', {'location': 'Rome'})]
mid-stream error: APIStatusError, kept so far 'Hello from '
```

The event order matches the streaming page: `message_start`, then for each content block a start, some deltas and a stop, then `message_delta` (which carries the `stop_reason`) and `message_stop`. The text block arrives as five `text_delta` events; the tool block arrives as four `input_json_delta` events whose `partial_json` strings only form a document once all of them are joined. The ten-character prefix fails to parse, which is why the page says to accumulate the strings and parse at `content_block_stop`. The SDK's `stream()` helper returns the finished message with the parsed `input`. The `ping` events the page mentions were not surfaced by the SDK in this run. In the last block, an `error` event in the middle of a 200 response ended the iteration with an exception after `'Hello from '` had been received; the errors page says an error can come after a 200 and that the SDK does not retry inside a stream.

### Program 7: errors and retries

```python
import time
import anthropic, standin

base = standin.start()

def probe(label, question, key="not-used", extra=None, **client_kw):
    client = anthropic.Anthropic(api_key=key, base_url=base, **client_kw)
    before, t0 = len(standin.LOG), time.time()
    try:
        client.messages.create(model="stand-in-model", max_tokens=50, messages=[{"role": "user", "content": question}], extra_body=extra)
        outcome = "ok"
    except anthropic.APIStatusError as e:
        outcome = f"{type(e).__name__} status={e.status_code} type={e.body['error']['type']} request_id={e.request_id}"
    print(f"{label:27} attempts={len(standin.LOG) - before}  {outcome}  ({time.time() - t0:.1f}s)")

probe("bad request", "hi", extra={"temperature": 0.2})
probe("bad key", "hi", key="bad-key")
probe("rate limit, default", "ratelimit")
probe("rate limit, no retries", "ratelimit", max_retries=0)
probe("overloaded, default", "overloaded")
probe("broken, should-retry false", "broken")
print("\nclass chain of the 529 error:", " > ".join(c.__name__ for c in anthropic.OverloadedError.__mro__[:4]))
```

**Output** (from the stand-in, not from the provider):

```text
bad request                 attempts=1  BadRequestError status=400 type=invalid_request_error request_id=req_standin  (0.1s)
bad key                     attempts=1  AuthenticationError status=401 type=authentication_error request_id=req_standin  (0.0s)
rate limit, default         attempts=3  RateLimitError status=429 type=rate_limit_error request_id=req_standin  (1.3s)
rate limit, no retries      attempts=1  RateLimitError status=429 type=rate_limit_error request_id=req_standin  (0.0s)
overloaded, default         attempts=3  OverloadedError status=529 type=overloaded_error request_id=req_standin  (1.4s)
broken, should-retry false  attempts=1  InternalServerError status=500 type=api_error request_id=req_standin  (0.0s)

class chain of the 529 error: OverloadedError > InternalServerError > APIStatusError > APIError
```

The statuses and error `type` values are the ones on the errors page: 400 `invalid_request_error`, 401 `authentication_error`, 429 `rate_limit_error`, 529 `overloaded_error`, 500 `api_error`. The body shape (`type: "error"`, an `error` object with `type` and `message`, and a `request_id`) is the documented one, and the SDK exposes the id as `request_id` for your logs. The retry behaviour is the SDK's own, observed: with the defaults, a 429 and a 529 each caused three attempts (the original and two retries) and took about a second and a half of backoff; `max_retries=0` made one attempt; a 500 with `x-should-retry: false` was not retried. Every attempt costs a request, so a retry policy and a rate limit interact. The SDK's class chain for the 529 error is `OverloadedError > InternalServerError > APIStatusError`, which means an `except InternalServerError` also catches overload.

### Program 8: thinking requests

```python
import anthropic, standin

client = anthropic.Anthropic(api_key="not-used", base_url=standin.start(), max_retries=0)

def text_of(message):
    """Join the text blocks and ignore every other kind. Safe whether or not thinking blocks are present."""
    return "".join(b.text for b in message.content if b.type == "text")

def try_request(label, max_tokens, thinking):
    try:
        m = client.messages.create(model="stand-in-model", max_tokens=max_tokens, thinking=thinking,
                                   messages=[{"role": "user", "content": "Plan the trip."}])
        print(f"{label:34} ok  blocks={[b.type for b in m.content]}  text={text_of(m)!r}")
    except anthropic.BadRequestError as e:
        print(f"{label:34} 400 {e.body['error']['message']}")

try_request("enabled, budget 512", 2000, {"type": "enabled", "budget_tokens": 512})
try_request("enabled, budget 2000, max 1000", 1000, {"type": "enabled", "budget_tokens": 2000})
try_request("enabled, budget 2000, max 4000", 4000, {"type": "enabled", "budget_tokens": 2000})
try_request("adaptive (no budget)", 4000, {"type": "adaptive"})
```

**Output** (from the stand-in, not from the provider):

```text
enabled, budget 512                400 stand-in: budget_tokens must be at least 1024 and less than max_tokens
enabled, budget 2000, max 1000     400 stand-in: budget_tokens must be at least 1024 and less than max_tokens
enabled, budget 2000, max 4000     ok  blocks=['thinking', 'text']  text='Hello from the stand-in.'
adaptive (no budget)               ok  blocks=['text']  text='Hello from the stand-in.'
```

The budget rule is the one on the extended-thinking page: at least 1,024 tokens and less than `max_tokens`. The stand-in then returns a thinking block for the enabled form and none for the adaptive form, because the adaptive-thinking page says no level guarantees a thinking block. The helper `text_of` is what makes the difference: it keeps only `text` blocks, so it works whether or not a thinking block is present. Section 6 explains why the enabled form with a budget is now the legacy one.

---

## 5. Practical CLI Workflows: Install, Inspect, Curl

> [!IMPORTANT]
> **The outputs here come from the same local stand-in, not from the provider.** Nothing needs a key. Everything ran on 2026-12-26 on Windows 11.

### Step 1: a virtual environment and the SDK

```bash
python -m venv .venv
. .venv/Scripts/activate        # on Linux or macOS: . .venv/bin/activate
pip install anthropic
python -c "import importlib.metadata as m; print(m.version('anthropic'))"
```

The environment used for this lesson reports:

```text
python 3.13.14
anthropic 2.25.0
curl 8.18.0
```

Pin the version in your requirements file. The headers and parameters this lesson describes are those of the SDK version printed above, and an SDK from a different era will send a different version header and accept different arguments.

### Step 2: point the SDK at a server you control

```python
import anthropic
client = anthropic.Anthropic(api_key="not-used", base_url="http://127.0.0.1:8000")
```

Two lines are all the stand-in pattern needs. The same pattern works for a corporate gateway or a recorded-response server in your test suite, and it is the reason this course never needs a key: the contract is the thing under test.

### Step 3: the request as plain HTTP

```python
import subprocess, standin
base = standin.start()
body = '{"model": "stand-in-model", "max_tokens": 60, "system": "Be brief.", "messages": [{"role": "user", "content": "Say hello."}]}'
cmd = ["curl", "-s", "-i", base + "/v1/messages",
       "-H", "x-api-key: not-used",
       "-H", "anthropic-version: 2026-10-21",
       "-H", "content-type: application/json",
       "-d", body]
print("$ curl -s -i", "<stand-in>/v1/messages -H 'x-api-key: not-used' -H 'anthropic-version: 2026-10-21' -H 'content-type: application/json' -d '<body>'")
out = subprocess.run(cmd, capture_output=True, text=True).stdout
for line in out.splitlines():
    if line.lower().startswith(("date:", "server:")):
        continue                                    # drop the lines that change on every run
    print(line)
```

**Output** (from the stand-in, not from the provider):

```text
$ curl -s -i <stand-in>/v1/messages -H 'x-api-key: not-used' -H 'anthropic-version: 2026-10-21' -H 'content-type: application/json' -d '<body>'
HTTP/1.0 200 OK
Content-Type: application/json
request-id: req_standin
Content-Length: 257

{"id": "msg_standin", "type": "message", "role": "assistant", "model": "stand-in-model", "content": [{"type": "text", "text": "Hello from the stand-in."}], "stop_reason": "end_turn", "stop_sequence": null, "usage": {"input_tokens": 10, "output_tokens": 12}}
```

Plain `curl` shows the whole exchange: the status line, the `request-id` header the documentation tells you to keep for support, and the JSON body with `stop_reason` and `usage`. The real service's headers will differ in number and content; the three request headers (`x-api-key` or `Authorization`, `anthropic-version`, `content-type`) are the documented ones, and the SDK sends the equivalents for you.

---

## 6. Going Deeper

**The version header and what it pins.** The versioning page (read 2026-12-26) says to send `anthropic-version` on every request and recommends the latest value, `2026-10-21`; the earlier values on its history list are `2023-06-01` (which changed the streaming event format) and `2023-01-01`. Within a version the provider promises to keep existing input and output parameters, while adding optional inputs, new output values and new enum values; your parser must therefore ignore keys it does not know and treat unknown `stop_reason` or event types as "handle safely". The `2026-10-21` entry lists, among other changes, that `temperature`, `top_p` and `top_k` are removed and that a request sending any of them returns a 400 on every model. The SDK in this lesson already omits them from `create()`. If your product needs sampling control, check what the current version offers instead of carrying the old parameters over from another provider.

**Credentials.** The API overview says to send `Authorization: Bearer <token>` with either an access token or a developer key, and lists `x-api-key` as a legacy fallback for a developer key. The SDK used here sends the bearer form. For a server you control, a developer key from the console in an environment variable is the usual choice; the authentication page lists other methods, such as workload identity federation for CI. This course never uses a key, and neither should a lesson, a fixture or a screenshot: a placeholder string is enough for every demo.

**`system` and the `system` role.** The Messages reference calls the top-level `system` parameter the way to include a system prompt, and also lists `role: "system"` as a message form the SDK types accept. An older version of this lesson said the role was never allowed. What the pages support is narrower: use the top-level field, and treat the role form as something to test on the model you call before depending on it. The same page says consecutive `user` or `assistant` turns in a request are combined into one turn, and that a final `assistant` message makes the reply continue from its content (a technique called prefill). The streaming page's recovery section gives different advice for the 4.6 and later models, so check the page for your model before using prefill.

**Content blocks you will meet.** Requests and responses are lists of typed blocks: `text`, `image` and `document` for input; `tool_use` and `tool_result` for tools; `thinking` and `redacted_thinking` for reasoning; and server-tool blocks when Anthropic runs a tool such as web search for you. A `tool_result` can hold a string or a list of `text`, `image`, `document` or `search_result` blocks, and may carry `is_error: true`. Write your response handling as a loop over `content` with a branch per `type`, never as `content[0].text`.

**Tools that Anthropic runs and tools you run.** The tool-use overview separates client tools (you run them; `stop_reason` is `tool_use`) from server tools (Anthropic runs them and the result arrives in the same response). A response can contain both. The documented reply is then a user message containing only the `tool_result` blocks for your client tools. The handle-tool-calls page also states the safety rule that matters most in production: tool results can carry content from outside your control (web pages, email, uploads, third-party APIs), so treat them as untrusted, keep them inside `tool_result` blocks, and read the page's link on mitigating prompt injection. An agent that can act on what it reads needs a gate in front of its writes; Module 06 builds one.

**Strict tool use.** Setting `strict: true` on a tool definition makes the input follow your JSON Schema when the stop reason is `tool_use`, according to the strict-tool-use page, which lists the feature as stable. Two caveats from the same page. In rare cases the response stops with `schema_enforcement_failed`, and the page's instruction is to discard such a response and not run its calls. And on models later than Claude 5.5 a strict call that does not match can come back as fewer tool calls than you expect, with no error. A schema that validates is still not a call that is right: validate the values in your own code.

**Thinking.** The extended-thinking page (read 2026-12-26) marks `thinking: {"type": "enabled", "budget_tokens": N}` as legacy and deprecated, and says Claude 4.7 and later models reject it with a 400. The recommended form is `thinking: {"type": "adaptive"}` plus an effort level (`low`, `medium`, `high`, `xhigh`, `max` on the adaptive page), where the model decides per request whether and how much to think and the usage object reports `output_tokens_details.thinking_tokens`. Two consequences for code. Your parser must handle responses with and without thinking blocks (Program 8). And `max_tokens` is the hard limit that covers thinking and answer together, so leave room: the adaptive page says that at `high` effort and above the model is more likely to use all of it. The streaming page adds that the thinking display setting defaults to `omitted` on 4.7 and later, which means the thinking deltas can be empty strings followed by a signature.

**Prompt caching in detail.** The caching page (read 2026-12-26) describes two ways to mark a prefix: a top-level `cache_control` field that places the breakpoint automatically on the last cacheable block, and explicit `cache_control` on individual blocks, with up to four breakpoints. The prefix order is tools, then system, then messages. The default lifetime is 5 minutes, refreshed free on each use, with a 1-hour option. Minimum cacheable lengths depend on the model and range from 512 to 4,096 tokens in the table I read. Prompts under the minimum are processed without caching and return no error, which is exactly what the fourth line of Program 5 mimics. Its worked example uses a base input price of 4 per million tokens for one model, so a 5-minute write is 5, a 1-hour write is 8 and a hit is 0.20; prices change, so re-read the page and the models table before you budget. An older version of this lesson also promised a two to five times faster first token. The page I read states no such figure, so measure latency yourself.

**Streaming and errors.** The streaming page lists the events and the delta types `text_delta`, `input_json_delta`, `thinking_delta` and `signature_delta`. Run tools only when the stop reason is `tool_use`, because a strict tool's block can stay open and its input can arrive all at once at the end. The errors page lists 400, 401, 402 (`billing_error`), 403, 404, 409, 413 (`request_too_large`, with a 128 MB limit for the Messages API), 429, 500, 504 (`timeout_error`) and 529, an `x-should-retry` header, a `retry-after` header and a request id to quote to support. For long requests, the page points to streaming.

**Other endpoints and platforms.** The overview lists, besides `POST /v1/messages`, a batches endpoint described as processing large volumes asynchronously at a 50 percent cost reduction, a token-counting endpoint, a models endpoint and a files endpoint. It also says Claude is available through cloud platforms (Amazon Bedrock, Google Cloud, Microsoft Foundry and AWS and Google offerings run by Anthropic), each with its own credentials, request-size limits and feature availability. If your organization buys through one of them, read that platform's page before assuming a feature of the first-party API exists there.

**Empty replies.** The stop-reasons page describes an empty response (2 to 3 tokens, `end_turn`) and lists two usual causes: adding text blocks right after tool results and sending the model's finished answer back with nothing added. Its advice is to avoid both, not to retry the identical request, and to use a continuation prompt in a new user message as a last resort. Program 2's last line shows the safe layout: results first, text after.

---

## 7. Hands-On Lab: Break the Contract on Purpose

**Goal.** By the end you will have seen the version header change an outcome, the tool-result pairing fail and pass, a conversation converted by the adapter, and the break-even point of a cache computed.

**Setup.** Put `standin.py` and `adapter.py` from Section 4 in a folder with each lab file. Every step uses only the standard library and the `anthropic` SDK, against the stand-in. Outputs are from the stand-in, not from the provider.

### Step 1: the version header decides what is accepted

```python
import anthropic, standin

client = anthropic.Anthropic(api_key="not-used", base_url=standin.start(), max_retries=0)
for version in ("2026-10-21", "2023-06-01"):
    try:
        r = client.messages.create(model="stand-in-model", max_tokens=50, extra_headers={"anthropic-version": version},
                                   extra_body={"temperature": 0.2}, messages=[{"role": "user", "content": "hi"}])
        print(f"anthropic-version {version}, temperature sent: accepted ({r.stop_reason})")
    except anthropic.BadRequestError as e:
        print(f"anthropic-version {version}, temperature sent: 400 {e.body['error']['message']}")
print("header the server saw last:", standin.LOG[-1]["headers"]["anthropic-version"])
```

```text
anthropic-version 2026-10-21, temperature sent: 400 stand-in: temperature is removed in API version 2026-10-21
anthropic-version 2023-06-01, temperature sent: accepted (end_turn)
header the server saw last: 2023-06-01
```

The same body, with `temperature`, was rejected under `2026-10-21` and accepted under `2023-06-01`. That mirrors the documentation (the parameters are removed in the newer version), and the stand-in implements exactly that one rule. The real service may differ in other ways between versions; the versioning page's list is the reference.

### Step 2: one user message or two

```python
import anthropic, standin

client = anthropic.Anthropic(api_key="not-used", base_url=standin.start(), max_retries=0)
TOOLS = [{"name": "get_weather", "description": "Weather for a city.",
          "input_schema": {"type": "object", "properties": {"location": {"type": "string"}}, "required": ["location"]}}]
q = {"role": "user", "content": "What is the weather in Paris and Rome?"}
r = client.messages.create(model="stand-in-model", max_tokens=100, tools=TOOLS, messages=[q])
a = {"role": "assistant", "content": r.content}
res = lambda i, c: {"type": "tool_result", "tool_use_id": f"toolu_standin_{i}", "content": c}
for label, tail in [("one user message, two results", [{"role": "user", "content": [res(1, "15 C"), res(2, "21 C")]}]),
                    ("two user messages, one result each", [{"role": "user", "content": [res(1, "15 C")]}, {"role": "user", "content": [res(2, "21 C")]}])]:
    try:
        client.messages.create(model="stand-in-model", max_tokens=100, tools=TOOLS, messages=[q, a] + tail)
        print(f"{label:36} accepted")
    except anthropic.BadRequestError as e:
        print(f"{label:36} 400 {e.body['error']['message']}")
```

```text
one user message, two results        accepted
two user messages, one result each   400 stand-in: tool_use ids were found without tool_result blocks immediately after: ['toolu_standin_2']
```

With two parallel calls, the results must arrive together. The stand-in rejects the split form because its second tool call has no result in the message that follows the tool use. The documented rule is that the next user message holds one `tool_result` for each `tool_use`; what the real service does with the split form was not tested in this lesson, so keep the single-message layout anyway.

### Step 3: convert your own conversation

```python
import json
from adapter import to_anthropic

conversation = {"model": "stand-in-model", "max_completion_tokens": 300, "messages": [
    {"role": "system", "content": "You are a booking assistant."},
    {"role": "user", "content": "Is room 12 free tonight?"},
    {"role": "assistant", "content": "Let me check.", "tool_calls": [{"id": "call_9", "type": "function", "function": {"name": "check_room", "arguments": "{\"room\": 12}"}}]},
    {"role": "tool", "tool_call_id": "call_9", "content": "free"},
    {"role": "assistant", "content": "Yes, room 12 is free."},
    {"role": "user", "content": "Book it."},
]}
out = to_anthropic(conversation)
print("openai messages   :", len(conversation["messages"]), [m["role"] for m in conversation["messages"]])
print("anthropic messages:", len(out["messages"]), [m["role"] for m in out["messages"]])
print("assistant turn 1  :", json.dumps(out["messages"][1]["content"]))
print("max_tokens, system:", out["max_tokens"], repr(out["system"]))
```

```text
openai messages   : 6 ['system', 'user', 'assistant', 'tool', 'assistant', 'user']
anthropic messages: 5 ['user', 'assistant', 'user', 'assistant', 'user']
assistant turn 1  : [{"type": "text", "text": "Let me check."}, {"type": "tool_use", "id": "call_9", "name": "check_room", "input": {"room": 12}}]
max_tokens, system: 300 'You are a booking assistant.'
```

Six OpenAI messages became five. The `system` message left the array, the assistant turn that called a tool became a text block plus a `tool_use` block with the arguments as an object, and `max_completion_tokens` supplied the required `max_tokens`. Add a second `tool_calls` entry and a second `tool` message of your own and run it again: the two results should end up in one user turn.

### Step 4: when does the cache win

```python
READ = 0.10
for name, write in (("5-minute write (1.25x)", 1.25), ("1-hour write (2x)", 2.0)):
    n = 1
    while write + READ * (n - 1) >= n:          # cached cost in prefix-units against n uncached requests
        n += 1
    print(f"{name}: the cache wins from request {n} on  ({write + READ * (n - 1):.2f} against {n} units)")
```

```text
5-minute write (1.25x): the cache wins from request 2 on  (1.35 against 2 units)
1-hour write (2x): the cache wins from request 3 on  (2.20 against 3 units)
```

Two requests are enough for a 5-minute write and three for a 1-hour write, as long as every request after the first arrives inside the lifetime. That condition is the whole decision.

### Change one thing and predict

In Program 5, change the lifetime in the second table's 5-minute column from 5 to 10 minutes (`cost(ts, P, 10, WRITE_5M)`), and predict the cost of the row with a gap of 6 minutes, which showed 0.5000 before.

<details>
<summary>Answer</summary>

With a 10-minute lifetime, each request arrives 6 minutes after the previous one, inside the lifetime that the previous hit refreshed. The first is a write and the other nine are reads: 40,000 x 1.25 + 9 x 40,000 x 0.10 = 86,000 token-equivalents, which is 0.0860 at the made-up price, the same as the rows with short gaps. Nothing about the traffic changed, only the lifetime, which is why the 1-hour option exists for traffic that is steady but not frequent (at the documented 2x write price).
</details>

### Stretch

Turn every rule in this lesson into a contract test: a function that takes a request body and returns the list of rules it breaks (version, `max_tokens`, roles, removed parameters, thinking budget, pairing), and run it over the adapter's output for ten conversations of your own. No solution is given.

### What you should have noticed

Every failure in this lesson is a failure of structure, not of intelligence: a missing header, a missing field, a result in the wrong place, a parameter that no longer exists, a cache that expired. None of them needs a model to find, and all of them can be found by a stand-in and a few assertions before any real request is made.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The new Claude route returns 400 for every request.</b></summary>

**Situation.** A provider adapter was added by changing the URL and the key. Every request to the new route fails with a 400, while the OpenAI route works.

**Question.** What do you check?

**Answer.** Run the outgoing request body and headers against the four rules of Program 1 and Program 2: is a version header sent (the SDK does it, hand-written clients often do not), is `max_tokens` present, are there only `user` and `assistant` roles (a `tool` role is the usual leftover), and does the body still carry `temperature`, `top_p` or `top_k`, which the current version rejects. Read the error body, which names the field, and keep the `request_id` for support. A pass is a request that the stand-in accepts and a contract test that fails when any of the four returns.
</details>

<details>
<summary><b>Checkpoint 2: Caching was switched on and the bill did not move.</b></summary>

**Situation.** A prompt prefix was marked with `cache_control`, yet the input cost per request is the same as before.

**Question.** What do you check?

**Answer.** The `usage` object of real responses, not the code: if `cache_read_input_tokens` is zero on repeat requests, the cache is not being hit. The causes shown in Program 5 are a prefix under the model's minimum length (no error is raised), a prefix that changes between requests (even one character, or content that is not stable such as a timestamp placed before the cached block), and gaps longer than the lifetime. A fourth cause follows from the prefix order the caching page gives (tools, then system, then messages): a change to the tools or the system text changes everything built after it. A pass is a cache-read share you can predict from the gaps between requests; a fail is a write on every request, which costs more than no cache.
</details>

<details>
<summary><b>Checkpoint 3: Streaming tool calls fail in production, never in tests.</b></summary>

**Situation.** A streaming chat feature sometimes throws a JSON error while parsing a tool call, and sometimes shows half an answer with no error at all.

**Question.** What do you check and change?

**Answer.** Two behaviours that Program 6 reproduces. First, `input_json_delta` events carry fragments of a JSON document; parse only after the block's stop event, or use the SDK helper. Second, an `error` event can arrive after a 200 response and the SDK does not retry a stream: catch the exception, mark what was shown as incomplete, and decide whether to restart the request from the beginning. Do not run a tool unless the final `stop_reason` is `tool_use`. A pass is a test that replays a stand-in stream cut in the middle of a tool block and in the middle of text, and asserts that no tool runs and the user sees an incomplete marker.
</details>

---

## Key takeaways

- **What does every Messages request need?** A credential, the `anthropic-version` header (the SDK sets it), a model, a `max_tokens` value and a list of messages; the SDK refuses to build a request without `max_tokens`.
- **Where do instructions go?** In the top-level `system` field, not in the messages array, which in practice holds only `user` and `assistant` turns.
- **How do tools return results?** As `tool_result` blocks in a `user` turn, one for each `tool_use`, all in the same message and ahead of any text, with `is_error: true` for a failed tool.
- **How do you know a reply is finished?** From `stop_reason`: `end_turn` is complete, `max_tokens` is cut, `tool_use` means run tools, `refusal` is a normal 200 response, and an unknown value must be handled safely.
- **What happened to `temperature`?** The documentation lists `temperature`, `top_p` and `top_k` as removed in API version `2026-10-21`, and a request that sends them returns a 400; older version values behave differently.
- **How should thinking be requested now?** With `thinking: {"type": "adaptive"}` and an effort level; the budget form is deprecated and rejected by Claude 4.7 and later, and your code must work with or without thinking blocks.
- **When does prompt caching pay?** When requests reuse a stable prefix inside its lifetime: writes cost 1.25x (5 minutes) or 2x (1 hour) and reads 0.1x on most models, so the 5-minute cache wins from the second request and loses if every gap exceeds 5 minutes.
- **How do you test without a key?** Point the SDK at a stand-in with `base_url`, label its outputs as simulated, and turn the documented rules into assertions.

## Glossary: terms in one line

- **Messages API**: Anthropic's chat endpoint, `POST /v1/messages`.
- **content block**: one typed piece of a message, such as `text`, `tool_use`, `tool_result` or `thinking`.
- **`anthropic-version`**: the request header that pins the API version, for example `2026-10-21`.
- **`max_tokens`**: the required limit on generated tokens, which also bounds thinking.
- **`stop_reason`**: the field that says why generation ended, such as `end_turn`, `max_tokens` or `tool_use`.
- **`tool_use`**: a block in an assistant turn that asks your code to run a function with an `input` object.
- **`tool_result`**: a block in a user turn that answers one `tool_use` by its id.
- **prompt caching**: reusing a marked prompt prefix at a read price while its lifetime lasts.
- **adaptive thinking**: a mode where the model decides per request whether and how much to think.
- **stand-in**: a local program that answers in a provider's documented shape, used to run client code without a key.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-26.

- [Messages API reference](https://platform.claude.com/docs/en/api/messages) - endpoint, headers, body fields, roles, content block types, the alternation rule and prefill (the page is long; only its first part was read).
- [API overview](https://platform.claude.com/docs/en/api/overview) - the required headers table, endpoints, request size limits, cloud platforms.
- [API versions](https://platform.claude.com/docs/en/api/versioning) - the version history and the `2026-10-21` changes.
- [Tool use with Claude](https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview) - client versus server tools and the round trip.
- [Handle tool calls](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls) - the `tool_result` rules, `is_error`, the untrusted-content warning.
- [Strict tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use) - `strict: true`, its guarantee and `schema_enforcement_failed`.
- [Handling stop reasons](https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons) - the stop reason values, the response shape and empty responses.
- [Streaming messages](https://platform.claude.com/docs/en/build-with-claude/streaming) - the event sequence, delta types and error events.
- [Errors](https://platform.claude.com/docs/en/api/errors) - status codes, the error body, retries and request size limits.
- [Prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) - breakpoints, lifetimes, minimums, multipliers and usage fields.
- [Extended thinking](https://platform.claude.com/docs/en/build-with-claude/extended-thinking) and [adaptive thinking](https://platform.claude.com/docs/en/build-with-claude/thinking/adaptive) - the deprecated budget form and the current form.
- Software: `anthropic` 2.25.0 (its `create()` signature and default headers were read from the installed package), Python 3.13.14, curl 8.18.0.

---

## Next

[Module 11: The Google Gemini API](../11-the-google-gemini-api/README.md)
