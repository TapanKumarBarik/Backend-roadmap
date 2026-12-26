# Module 11: The Google Gemini API

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of the Google Gemini API:**
> **In `generateContent` the model is part of the URL, a message is a `content` with typed `parts` and the role `user` or `model`, and a successful HTTP response does not promise an answer: the reply can have no candidates at all (a blocked prompt) or a candidate with no text (a flagged reply or a malformed call), so read `promptFeedback` and `finishReason` before you index into anything.** Google now also documents a second API, the Interactions API, as the recommended one for new work; learn both shapes, convert between them with a tested adapter, and read every limit and price from the current pages instead of from memory.

---

After this lesson you can send a `generateContent` request with the official `google-genai` SDK and with plain HTTP, say where the model name, the key, the system instruction and the output limit go, run a complete function-calling loop (including parallel calls and a failed tool) and break its pairing rules on purpose, convert an OpenAI-style conversation into Gemini's `contents` with a tested adapter, triage a response (blocked prompt, flagged reply, cut-off reply, malformed call) instead of crashing on it, read a stream and a mid-stream error, work out what a cache hit saves, and explain what the Interactions API changes (input instead of contents, steps instead of candidates, history kept by the server). No key and no paid call is used: request and response shapes come from Google's documentation (opened on 2026-12-26), and every demo runs against a local stand-in server that follows those shapes.

## 1. The question this lesson answers

Your gateway speaks the OpenAI shape and a second adapter now speaks Claude's. A third team wants Gemini. The URL has no `/chat/completions`, the model name is not in the body, the assistant is called `model`, a message is a list of parts rather than a string, and the replies can arrive with an HTTP 200 and nothing in them. Which differences break a copied client, and which only change names? How do you stop a safety block from taking a worker down? What do the two Gemini APIs share, and which one do you build on? And how do you test it all without a key?

---

## 2. Visual Mental Models

### One request, one response

```mermaid
flowchart TD
    A["POST /models/MODEL:generateContent"] --> B["Header: x-goog-api-key"]
    A --> C["Body: contents, systemInstruction, tools, generationConfig"]
    B --> D["Response: candidates, promptFeedback, usageMetadata"]
    C --> D
```

Three things differ from the other providers at a glance. The model is a path segment (`models/{model}`), not a body field. The conversation is `contents`, a list of `content` objects that each hold a `role` and a list of `parts`; the reference says the role must be `user` or `model`. And the reply is not a single message: it is a list of `candidates`, plus a `promptFeedback` object that explains why there are none, plus `usageMetadata` with token counts. The reference also says the API returns either all requested candidates or none, and none only when something was wrong with the prompt.

### The function-calling loop

```mermaid
flowchart TD
    A["user: question"] --> B["model: functionCall parts"]
    B --> C["your code runs every function"]
    C --> D["user: one functionResponse part per call"]
    D --> E["model: final text, finishReason STOP"]
```

As in Claude's API there is no `tool` role. The model's request is one or more `functionCall` parts (each with a `name`, an `args` object and an optional `id`) in a `model` turn. Your answer is `functionResponse` parts in a `user` turn: the `response` must be a JSON object, and the optional `id` is how the call and its answer are matched. Note that `finishReason` is `STOP` on the turn that asks for a function, so the signal that you must act is the presence of a `functionCall` part, not the finish reason.

### Where the conversation lives

```mermaid
flowchart TD
    A["generateContent: you hold the history"] --> B["every request resends all contents"]
    C["Interactions: the server holds the history"] --> D["each request sends new input and previous_interaction_id"]
```

This is the structural change of the newer API. With `generateContent` the full conversation travels with every request, exactly as with Chat Completions. With Interactions the server stores the state by default, and a follow-up request names the previous interaction. The migration page says `generateContent` remains fully supported and recommends Interactions for all new development, so a backend engineer needs to read both. Program 8 shows the second shape on the wire.

---

## 3. Worked Example: The Same Conversation, A Third Contract

> [!NOTE]
> **A constructed scenario, not a real incident.** The conversation and the city names are made up. The counts and failures below come from the programs in Section 4, which ran against a local stand-in.

**Setup.** The gateway's OpenAI-shape conversation has five messages: a `developer` message, a user question, an assistant message with two `tool_calls`, and two `tool` messages. A developer adds a Gemini route by changing the URL and the key.

**What the contract says about that request.** There is no such route as `/chat/completions` on the model path: the call has to go to `models/{model}:generateContent` (Program 1 shows the stand-in refusing the other path). The roles `developer`, `assistant` and `tool` do not exist: only `user` and `model` do (Program 1 and Program 2 each reject one). The system text has no place in the conversation: it belongs in `systemInstruction`. The tool arguments are JSON strings in the OpenAI shape and objects here, and tool output must be a JSON object, not a bare string (the SDK itself refuses to build a `functionResponse` whose `response` is a string, Program 2).

**The fix.** One adapter, tested. Program 3 turns the five messages into three `contents`: the user question, a `model` turn with two `functionCall` parts, and one `user` turn with two `functionResponse` parts, the second of which wraps the plain text `sunny, 21 C` as `{"result": "sunny, 21 C"}` because a response must be an object. The system text moves into `systemInstruction`, and `max_completion_tokens` becomes `generationConfig.maxOutputTokens`. Six assertions pin the rules, and the stand-in accepts the result.

**The failure that is not a status code.** The part that surprises engineers coming from other providers is what happens at the end of the pipeline. In Program 4, six scripted prompts go through a naive handler written the OpenAI way (`resp.candidates[0].content.parts[0].text`). Three of the six raise `TypeError`: the blocked prompt (no candidates at all), the flagged reply (a candidate with no content parts) and the malformed function call. A triage function that checks `promptFeedback`, then the candidates, then `finishReason` handles all six. The behaviour being modelled is documented in the reference; the crash is real SDK behaviour on those response shapes; the worker pool, the traffic and the company are not part of any record and are not claimed.

---

## 4. Runnable Python Example: A Stand-In, Requests, Tools, Triage, Streams, Cache, Interactions

Everything here uses the standard library plus the `google-genai` SDK, version 3.12.0, installed in a virtual environment. Nothing is sent to any provider: the SDK is pointed at a local server with `base_url`, and the credential is the placeholder string `"not-used"`.

### The stand-in server

> [!IMPORTANT]
> **Every output in this section comes from a local stand-in that follows the documented shape, not from the provider.** The stand-in enforces the rules that Google's pages state (the model in the path, the roles, `contents` required, one safety setting per category, at most five stop sequences, the function-response pairing) and answers from a script. The wording of its error messages is its own (each begins `stand-in:`), its error body uses the usual Google style of a `code`, a `message` and a `status`, its cache is a toy that counts four characters as one token, and it says nothing about how the real service behaves under load, how it counts tokens, or what a real model would answer.

```python
import json, re, threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse, parse_qs

LOG = []              # one entry per request the server received
CACHES = {}           # cachedContents/<n> -> toy token count
INTERACTIONS = {}     # interaction id -> number of turns the server "stores"
MIN_CACHE = 4096      # the minimum the caching page gives for Gemini 3 and 4 models (in the stand-in's crude tokens)

def tokens(obj):                                   # crude stand-in tokenizer: 4 characters per token, never the provider's count
    return max(1, len(json.dumps(obj, separators=(",", ":"))) // 4)

def err(code, status, msg, extra=None):
    return code, {"error": {"code": code, "message": "stand-in: " + msg, "status": status}}, dict(extra or {})

def parts_of(content):
    return content.get("parts", [])

def text_of(content):
    return " ".join(p["text"] for p in parts_of(content) if "text" in p)

def check(body, headers, query):
    if not (headers.get("x-goog-api-key") or query.get("key")):
        return err(403, "PERMISSION_DENIED", "no x-goog-api-key header or key parameter")
    if "bad-key" in (headers.get("x-goog-api-key", "") + "".join(query.get("key", []))):
        return err(403, "PERMISSION_DENIED", "invalid credential")
    if not body.get("contents"):
        return err(400, "INVALID_ARGUMENT", "contents is required")
    contents = body["contents"]
    for i, c in enumerate(contents):
        if c.get("role", "user") not in ("user", "model"):
            return err(400, "INVALID_ARGUMENT", f"contents[{i}].role must be user or model, not {c.get('role')!r}")
        if i > 0 and contents[i - 1].get("role") == "model":
            calls = [p["functionCall"] for p in parts_of(contents[i - 1]) if "functionCall" in p]
            if calls:
                got = [p["functionResponse"] for p in parts_of(c) if "functionResponse" in p]
                if any("response" not in g or not isinstance(g["response"], dict) for g in got):
                    return err(400, "INVALID_ARGUMENT", "functionResponse.response must be a JSON object")
                if sorted(g["name"] for g in got) != sorted(x["name"] for x in calls):
                    return err(400, "INVALID_ARGUMENT", f"the model made {len(calls)} function call(s) and the next turn answers {len(got)}")
                ids = [x["id"] for x in calls if "id" in x]
                if ids and any("id" in g for g in got) and sorted(g.get("id", "") for g in got) != sorted(ids):
                    return err(400, "INVALID_ARGUMENT", "functionResponse.id does not match functionCall.id")
    gc = body.get("generationConfig", {})
    if len(gc.get("stopSequences", [])) > 5:
        return err(400, "INVALID_ARGUMENT", "stopSequences allows up to 5 entries")
    cats = [s["category"] for s in body.get("safetySettings", [])]
    if len(cats) != len(set(cats)):
        return err(400, "INVALID_ARGUMENT", "more than one safety setting for a category")
    return None

def plan(body):
    last = body["contents"][-1]
    results = [p["functionResponse"] for p in parts_of(last) if "functionResponse" in p]
    if results:
        said = "; ".join(json.dumps(r["response"], sort_keys=True) for r in results)
        return {"parts": [{"text": f"Done. Tool said: {said}"}]}, "STOP", None
    text = text_of(last)
    if "weather in" in text and body.get("tools"):
        cities = re.findall(r"weather in ([A-Z][a-z]+)", text) + re.findall(r"and ([A-Z][a-z]+)", text)
        name = body["tools"][0]["functionDeclarations"][0]["name"]
        return {"parts": [{"functionCall": {"id": f"call_{i + 1}", "name": name, "args": {"location": c}}} for i, c in enumerate(cities)]}, "STOP", None
    if "blockme" in text:
        return None, None, {"blockReason": "SAFETY"}
    if "unsafe reply" in text:
        return {"role": "model"}, "SAFETY", None
    if "recite" in text:
        return {"role": "model", "parts": [{"text": "Once upon"}]}, "RECITATION", None
    if "malformed" in text:
        return {"role": "model"}, "MALFORMED_FUNCTION_CALL", None
    if "long answer" in text:
        full = "word " * 40
        cut = body.get("generationConfig", {}).get("maxOutputTokens", 1000) * 4
        return {"parts": [{"text": full[:cut]}]}, ("MAX_TOKENS" if cut < len(full) else "STOP"), None
    parts = []
    if body.get("generationConfig", {}).get("thinkingConfig", {}).get("includeThoughts"):
        parts.append({"thought": True, "text": "(stand-in thought summary)"})
    return {"parts": parts + [{"text": "Hello from the stand-in."}]}, "STOP", None

def response_for(body):
    content, finish, feedback = plan(body)
    out_tokens = tokens(content) if content else 0
    usage = {"promptTokenCount": tokens(body["contents"]), "candidatesTokenCount": out_tokens, "totalTokenCount": 0}
    name = body.get("cachedContent")
    if name in CACHES:
        usage["cachedContentTokenCount"] = CACHES[name]
    if body.get("generationConfig", {}).get("thinkingConfig", {}).get("thinkingBudget", 0) != 0 or body.get("generationConfig", {}).get("thinkingConfig", {}).get("includeThoughts"):
        usage["thoughtsTokenCount"] = 20
    usage["totalTokenCount"] = usage["promptTokenCount"] + out_tokens + usage.get("thoughtsTokenCount", 0)
    resp = {"usageMetadata": usage, "modelVersion": "stand-in", "responseId": "resp_standin"}
    if feedback:
        resp["promptFeedback"] = feedback
    else:
        cand = {"index": 0, "finishReason": finish}
        if content:
            cand["content"] = {"role": "model", **content}
        resp["candidates"] = [cand]
    return resp

def sse(obj):
    return f"data: {json.dumps(obj)}\r\n\r\n".encode()

class H(BaseHTTPRequestHandler):
    def do_POST(self):
        raw = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        body = json.loads(raw) if raw else {}
        u = urlparse(self.path); query = parse_qs(u.query)
        hdr = {k.lower(): v for k, v in self.headers.items()}
        LOG.append({"path": u.path, "query": u.query, "headers": hdr, "body": body})
        if u.path.endswith("/cachedContents"):
            return self.make_cache(body)
        if u.path.endswith("/interactions"):
            return self.interaction(body, hdr)
        m = re.search(r"/models/([^/:]+):(generateContent|streamGenerateContent)$", u.path)
        if not m:
            return self.send_json(*err(404, "NOT_FOUND", f"no route for {u.path}"))
        bad = check(body, hdr, query)
        if bad:
            return self.send_json(*bad)
        text = text_of(body["contents"][-1])
        if "overloaded" in text: return self.send_json(*err(503, "UNAVAILABLE", "overloaded"))
        if "ratelimit" in text: return self.send_json(*err(429, "RESOURCE_EXHAUSTED", "quota exceeded"))
        if "broken" in text: return self.send_json(*err(500, "INTERNAL", "internal error"))
        resp = response_for(body)
        if m.group(2) == "streamGenerateContent":
            return self.stream(resp, text)
        self.send_json(200, resp, {})
    def make_cache(self, body):
        n = tokens(body.get("contents", []))
        if n < MIN_CACHE:
            return self.send_json(*err(400, "INVALID_ARGUMENT", f"the content is {n} stand-in tokens, below the minimum of {MIN_CACHE}"))
        name = f"cachedContents/c{len(CACHES) + 1}"; CACHES[name] = n
        self.send_json(200, {"name": name, "model": body.get("model"), "ttl": body.get("ttl")}, {})
    def interaction(self, body, hdr):
        if not hdr.get("x-goog-api-key"):
            return self.send_json(*err(403, "PERMISSION_DENIED", "no x-goog-api-key header"))
        prev = body.get("previous_interaction_id")
        turns = INTERACTIONS.get(prev, 0) + 1 if prev else 1
        inp = body["input"]
        steps_in = inp if isinstance(inp, list) else [{"type": "user_input", "content": inp}]
        if any(s.get("type") == "function_result" for s in steps_in):
            out = [{"type": "model_output", "content": [{"type": "text", "text": "Done. Result received for " + steps_in[0]["call_id"]}]}]; status = "completed"
        elif isinstance(inp, str) and "weather in" in inp:
            city = re.search(r"weather in ([A-Z][a-z]+)", inp).group(1)
            out = [{"type": "function_call", "id": "fc_1", "name": body["tools"][0]["name"], "arguments": {"location": city}}]; status = "requires_action"
        else:
            out = [{"type": "model_output", "content": [{"type": "text", "text": f"Hello. The server holds {turns} turn(s) of this conversation."}]}]; status = "completed"
        iid = f"int_{len(INTERACTIONS) + 1}"; INTERACTIONS[iid] = turns
        self.send_json(200, {"id": iid, "status": status, "steps": out, "usage": {"total_input_tokens": tokens(inp), "total_output_tokens": tokens(out), "total_tokens": tokens(inp) + tokens(out)}}, {})
    def send_json(self, code, obj, extra):
        data = json.dumps(obj).encode()
        self.send_response(code); self.send_header("Content-Type", "application/json")
        for k, v in extra.items(): self.send_header(k, v)
        self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)
    def stream(self, resp, text):
        self.send_response(200); self.send_header("Content-Type", "text/event-stream"); self.end_headers()
        cand = resp["candidates"][0]; words = (cand["content"]["parts"][0].get("text", "") if cand.get("content") and cand["content"].get("parts") else "").split(" ")
        for i, w in enumerate(words):
            chunk = {"candidates": [{"index": 0, "content": {"role": "model", "parts": [{"text": w + ("" if i == len(words) - 1 else " ")}]}}], "modelVersion": "stand-in"}
            if i == len(words) - 1:
                chunk["candidates"][0]["finishReason"] = cand["finishReason"]; chunk["usageMetadata"] = resp["usageMetadata"]
            self.wfile.write(sse(chunk))
            if "midstream" in text and i == 1:
                self.wfile.write(sse({"error": {"code": 503, "message": "stand-in: overloaded", "status": "UNAVAILABLE"}})); return
    def log_message(self, *a): pass

def start():
    srv = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{srv.server_address[1]}"
```

It is about 170 lines. Read it once as a specification: `check` is the contract, `plan` decides the scripted reply (including the blocked prompt and the flagged reply), `response_for` builds a `GenerateContentResponse`, and the last handlers cover a toy cache, a stream and a small Interactions route.

### Program 1: the wire format

```python
import json, urllib.error, urllib.request
from google import genai
from google.genai import types
import standin

base = standin.start()
client = genai.Client(api_key="not-used", http_options=types.HttpOptions(base_url=base))   # a placeholder, never a real key

# 1. What the SDK sends for a request with a system instruction and a limit.
r = client.models.generate_content(model="stand-in-model", contents="Say hello.",
        config=types.GenerateContentConfig(system_instruction="Answer in one line.", max_output_tokens=50, temperature=0.2))
req = standin.LOG[-1]
print("POST", req["path"])
for name in ("x-goog-api-key", "content-type", "authorization"):
    print(f"  {name}: {req['headers'].get(name, '(not sent)')}")
print("  body:", json.dumps(req["body"]))
c = r.candidates[0]
print("reply:", repr(r.text), c.finish_reason.name, "| tokens", r.usage_metadata.prompt_token_count, r.usage_metadata.candidates_token_count, r.usage_metadata.total_token_count)

# 2. The same request by hand: the model is in the URL, the body has no model field.
def raw(path, body, headers):
    q = urllib.request.Request(base + path, data=json.dumps(body).encode(), headers=headers, method="POST")
    try:
        with urllib.request.urlopen(q) as resp:
            return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())

ok = {"contents": [{"role": "user", "parts": [{"text": "hi"}]}]}
h = {"content-type": "application/json"}
cases = [
    ("key in header",             "/v1beta/models/m1:generateContent", ok, {**h, "x-goog-api-key": "not-used"}),
    ("key as ?key= parameter",    "/v1beta/models/m1:generateContent?key=not-used", ok, h),
    ("no key at all",             "/v1beta/models/m1:generateContent", ok, h),
    ("model in body, no path",    "/v1beta/chat/completions", {"model": "m1", **ok}, {**h, "x-goog-api-key": "not-used"}),
    ("role assistant",            "/v1beta/models/m1:generateContent", {"contents": [{"role": "assistant", "parts": [{"text": "hi"}]}]}, {**h, "x-goog-api-key": "not-used"}),
    ("no contents",               "/v1beta/models/m1:generateContent", {"systemInstruction": {"parts": [{"text": "x"}]}}, {**h, "x-goog-api-key": "not-used"}),
]
for label, path, body, headers in cases:
    code, out = raw(path, body, headers)
    shown = out["error"]["message"] if "error" in out else out["candidates"][0]["finishReason"]
    print(f"{label:26} -> {code} {shown}")
```

**Output** (from the stand-in, not from the provider):

```text
POST /v1/models/stand-in-model:generateContent
  x-goog-api-key: not-used
  content-type: application/json
  authorization: (not sent)
  body: {"contents": [{"parts": [{"text": "Say hello."}], "role": "user"}], "systemInstruction": {"parts": [{"text": "Answer in one line."}], "role": "user"}, "generationConfig": {"temperature": 0.2, "maxOutputTokens": 50}}
reply: 'Hello from the stand-in.' STOP | tokens 12 11 23
key in header              -> 200 STOP
key as ?key= parameter     -> 200 STOP
no key at all              -> 403 stand-in: no x-goog-api-key header or key parameter
model in body, no path     -> 404 stand-in: no route for /v1beta/chat/completions
role assistant             -> 400 stand-in: contents[0].role must be user or model, not 'assistant'
no contents                -> 400 stand-in: contents is required
```

The SDK version used here put the model in the path (`/v1/models/stand-in-model:generateContent`), sent the key in `x-goog-api-key`, and serialised the body in camel case: `systemInstruction` with `parts`, and `generationConfig` with `maxOutputTokens`. Its default API version in the path was `v1`, while the reference's examples use `v1beta`; both appear in Google's documentation, so keep the version segment in configuration. The key can also travel as a `?key=` query parameter: the reference's curl examples do it, while the API-key page shows the header. The stand-in accepts both, and a real deployment should prefer the header, because a query string ends up in access logs and proxies. The last four lines are the contract: a missing credential, the wrong route, the role `assistant` and a missing `contents` are each refused. The stand-in's wording is its own, but the rules come from the reference (`contents` is required, a role must be `user` or `model`).

### Program 2: the function-calling loop, parallel calls and the pairing mistakes

```python
import json
from google import genai
from google.genai import errors, types
import standin

client = genai.Client(api_key="not-used", http_options=types.HttpOptions(base_url=standin.start()))
DECL = types.FunctionDeclaration(name="get_weather", description="Get the current weather for a city.",
    parameters={"type": "OBJECT", "properties": {"location": {"type": "STRING"}}, "required": ["location"]})
CONFIG = types.GenerateContentConfig(tools=[types.Tool(function_declarations=[DECL])])
WEATHER = {"Paris": "15 C, cloudy", "Rome": "21 C, sunny"}

def run_tool(call):
    city = call.args.get("location")
    if city not in WEATHER:                                   # a failed call is still answered; the reference says an "error" key can carry details
        result = {"error": f"unknown city {city!r}"}
    else:
        result = {"weather": WEATHER[city]}
    return types.Part(function_response=types.FunctionResponse(id=call.id, name=call.name, response=result))   # id echoed back

def ask(question, max_rounds=4):
    contents = [types.Content(role="user", parts=[types.Part.from_text(text=question)])]
    for round_no in range(1, max_rounds + 1):
        r = client.models.generate_content(model="stand-in-model", contents=contents, config=CONFIG)
        cand = r.candidates[0]
        calls = r.function_calls or []
        print(f"round {round_no}: finish_reason={cand.finish_reason.name} parts={['functionCall' if p.function_call else 'text' for p in cand.content.parts]}")
        if not calls:
            return r.text
        contents.append(cand.content)                                            # the model turn, unchanged
        contents.append(types.Content(role="user", parts=[run_tool(c) for c in calls]))   # ONE user turn, one functionResponse per call
    raise RuntimeError("round limit reached")

print("answer:", ask("What is the weather in Paris and Rome?"))
print("last request, user turn:", json.dumps(standin.LOG[-1]["body"]["contents"][-1]))
print()
print("answer:", ask("What is the weather in Atlantis?"))

print("\nways to get the pairing wrong (each answered by the stand-in):")
def attempt(label, parts, role="user"):
    q = types.Content(role="user", parts=[types.Part.from_text(text="What is the weather in Paris and Rome?")])
    r1 = client.models.generate_content(model="stand-in-model", contents=[q], config=CONFIG)
    try:
        client.models.generate_content(model="stand-in-model", contents=[q, r1.candidates[0].content, types.Content(role=role, parts=parts)], config=CONFIG)
        print(f"  {label}: accepted")
    except errors.ClientError as e:
        print(f"  {label}: {e.code} {e.message}")
fr = lambda i, name, resp: types.Part(function_response=types.FunctionResponse(id=f"call_{i}", name=name, response=resp))
attempt("one response for two calls", [fr(1, "get_weather", {"weather": "15 C"})])
try:
    fr(1, "get_weather", "15 C")
except Exception as e:                                        # the SDK's own model validation, before any request exists
    print(f"  a string instead of an object: {type(e).__name__} from the SDK, no request sent")
attempt("OpenAI-style 'tool' role", [fr(1, "get_weather", {"weather": "15 C"}), fr(2, "get_weather", {"weather": "21 C"})], role="tool")
attempt("both responses, one turn", [fr(1, "get_weather", {"weather": "15 C"}), fr(2, "get_weather", {"weather": "21 C"})])
```

**Output** (from the stand-in, not from the provider):

```text
round 1: finish_reason=STOP parts=['functionCall', 'functionCall']
round 2: finish_reason=STOP parts=['text']
answer: Done. Tool said: {"weather": "15 C, cloudy"}; {"weather": "21 C, sunny"}
last request, user turn: {"parts": [{"functionResponse": {"id": "call_1", "name": "get_weather", "response": {"weather": "15 C, cloudy"}}}, {"functionResponse": {"id": "call_2", "name": "get_weather", "response": {"weather": "21 C, sunny"}}}], "role": "user"}

round 1: finish_reason=STOP parts=['functionCall']
round 2: finish_reason=STOP parts=['text']
answer: Done. Tool said: {"error": "unknown city 'Atlantis'"}

ways to get the pairing wrong (each answered by the stand-in):
  one response for two calls: 400 stand-in: the model made 2 function call(s) and the next turn answers 1
  a string instead of an object: ValidationError from the SDK, no request sent
  OpenAI-style 'tool' role: 400 stand-in: contents[2].role must be user or model, not 'tool'
  both responses, one turn: accepted
```

The loop is short: it appends the model's `content` unchanged, runs every `functionCall`, and sends one `user` turn with one `functionResponse` per call, echoing each `id`. The printed last request shows both responses in a single turn. The failed tool is answered in the `response` object, under an `error` key, which is what the reference suggests: the caller chooses the keys of the `response` object, and an `error` key can return error details to the model; the next turn is a normal `STOP`. The last lines break the pairing on purpose. One response for two calls and the role `tool` are rejected by the stand-in; a string instead of an object never reaches the network, because the SDK's own model validation refuses it; both responses in one turn are accepted. The stand-in's wording is its own, but the rules (a `response` that is a JSON object, an `id` that matches the call, roles `user` and `model` only) come from the reference.

### Program 3: an OpenAI-to-Gemini adapter, tested

The adapter is a separate module so that the lab can import it.

```python
import json

def to_gemini(openai_req):
    """Map an OpenAI-style chat request to a generateContent body. Only what this lesson covers."""
    system, contents, names = [], [], {}                       # names: tool_call_id -> function name
    for m in openai_req["messages"]:
        role = m["role"]
        if role in ("system", "developer"):
            system.append(m["content"])                        # instructions leave the conversation
        elif role == "tool":                                   # a tool result becomes a functionResponse part in a USER turn
            try:
                result = json.loads(m["content"])
            except ValueError:
                result = {"result": m["content"]}              # the response must be a JSON object, so wrap plain text
            if not isinstance(result, dict):
                result = {"result": result}
            part = {"functionResponse": {"id": m["tool_call_id"], "name": names[m["tool_call_id"]], "response": result}}
            if contents and contents[-1]["role"] == "user" and "functionResponse" in contents[-1]["parts"][-1]:
                contents[-1]["parts"].append(part)             # consecutive results share one user turn
            else:
                contents.append({"role": "user", "parts": [part]})
        elif role == "assistant":
            parts = [{"text": m["content"]}] if m.get("content") else []
            for c in m.get("tool_calls", []):                  # arguments: JSON string -> object
                names[c["id"]] = c["function"]["name"]
                parts.append({"functionCall": {"id": c["id"], "name": c["function"]["name"], "args": json.loads(c["function"]["arguments"])}})
            contents.append({"role": "model", "parts": parts})   # the assistant is called model
        else:
            contents.append({"role": "user", "parts": [{"text": m["content"]}]})
    body = {"contents": contents}
    limit = openai_req.get("max_completion_tokens") or openai_req.get("max_tokens")
    if limit:
        body["generationConfig"] = {"maxOutputTokens": limit}  # optional here, required for Anthropic
    if system:
        body["systemInstruction"] = {"parts": [{"text": "\n\n".join(system)}]}
    if openai_req.get("tools"):
        body["tools"] = [{"functionDeclarations": [{"name": t["function"]["name"], "description": t["function"].get("description", ""), "parametersJsonSchema": t["function"]["parameters"]} for t in openai_req["tools"]]}]
    return body
```

```python
import json, urllib.request
from adapter import to_gemini
import standin

openai_req = {
    "model": "stand-in-model",
    "messages": [
        {"role": "developer", "content": "Be brief."},
        {"role": "user", "content": "What is the weather in Paris and Rome?"},
        {"role": "assistant", "content": None, "tool_calls": [
            {"id": "call_1", "type": "function", "function": {"name": "get_weather", "arguments": "{\"location\": \"Paris\"}"}},
            {"id": "call_2", "type": "function", "function": {"name": "get_weather", "arguments": "{\"location\": \"Rome\"}"}}]},
        {"role": "tool", "tool_call_id": "call_1", "content": "{\"temp_c\": 15}"},
        {"role": "tool", "tool_call_id": "call_2", "content": "sunny, 21 C"},
    ],
    "tools": [{"type": "function", "function": {"name": "get_weather", "description": "Weather for a city.",
               "parameters": {"type": "object", "properties": {"location": {"type": "string"}}, "required": ["location"]}}}],
}
g = to_gemini(openai_req)
for key, value in g.items():                                  # one line per top-level field
    print(f"{key}: {json.dumps(value)}")

# Checks: the shape rules from the reference, asserted on the adapter's output.
assert "model" not in g and all(c["role"] in ("user", "model") for c in g["contents"])
assert [c["role"] for c in g["contents"]] == ["user", "model", "user"]
assert [list(p)[0] for p in g["contents"][2]["parts"]] == ["functionResponse", "functionResponse"]
assert g["contents"][1]["parts"][0]["functionCall"]["args"] == {"location": "Paris"}
assert all(isinstance(p["functionResponse"]["response"], dict) for p in g["contents"][2]["parts"])
assert g["contents"][2]["parts"][1]["functionResponse"]["name"] == "get_weather"
print("\nall adapter checks passed")

# And the stand-in accepts the result, over plain HTTP: the model name goes in the path, not the body.
base = standin.start()
req = urllib.request.Request(base + "/v1beta/models/stand-in-model:generateContent", data=json.dumps(g).encode(), method="POST",
                             headers={"content-type": "application/json", "x-goog-api-key": "not-used"})
resp = json.loads(urllib.request.urlopen(req).read())
print("stand-in answered:", resp["candidates"][0]["finishReason"], resp["candidates"][0]["content"]["parts"][0]["text"])
```

**Output** (the last line from the stand-in, not from the provider):

```text
contents: [{"role": "user", "parts": [{"text": "What is the weather in Paris and Rome?"}]}, {"role": "model", "parts": [{"functionCall": {"id": "call_1", "name": "get_weather", "args": {"location": "Paris"}}}, {"functionCall": {"id": "call_2", "name": "get_weather", "args": {"location": "Rome"}}}]}, {"role": "user", "parts": [{"functionResponse": {"id": "call_1", "name": "get_weather", "response": {"temp_c": 15}}}, {"functionResponse": {"id": "call_2", "name": "get_weather", "response": {"result": "sunny, 21 C"}}}]}]
systemInstruction: {"parts": [{"text": "Be brief."}]}
tools: [{"functionDeclarations": [{"name": "get_weather", "description": "Weather for a city.", "parametersJsonSchema": {"type": "object", "properties": {"location": {"type": "string"}}, "required": ["location"]}}]}]

all adapter checks passed
stand-in answered: STOP Done. Tool said: {"temp_c": 15}; {"result": "sunny, 21 C"}
```

Five messages became three contents, and two tool results share one user turn. The adapter uses `parametersJsonSchema`, the reference's field for a function's parameters in plain JSON Schema (it is mutually exclusive with `parameters`, which takes the OpenAPI-style schema the SDK's own types use), so an OpenAI `parameters` object passes through unchanged. It also carries the call ids over (`call_1`, `call_2`) and looks up each tool message's function name from the id, because a `functionResponse` needs a `name`. Its limits: text and function tools only; `tool_choice`, images, audio and streaming need their own mapping, and nobody checked here how the real service treats an id it did not generate.

### Program 4: triage a response before you index into it

```python
from google import genai
from google.genai import types
import standin

client = genai.Client(api_key="not-used", http_options=types.HttpOptions(base_url=standin.start()))

ACTIONS = {                                    # finishReason values the reference describes, with the action each implies
    "STOP": "use the text (or run the function calls)",
    "MAX_TOKENS": "cut by your limit: raise maxOutputTokens or continue, and mark the output incomplete",
    "SAFETY": "the candidate was flagged: show a refusal message, there may be no text",
    "RECITATION": "flagged for recitation reasons: decide your own policy before showing it",
    "PROHIBITED_CONTENT": "generation stopped for prohibited content: show a refusal message",
    "MALFORMED_FUNCTION_CALL": "the function call is invalid: do not run it",
    "OTHER": "unknown reason: log it and fail safe",
}

def triage(resp):
    """Return (kind, detail). Never indexes candidates before checking they exist."""
    fb = resp.prompt_feedback
    if not resp.candidates:
        if fb and fb.block_reason:
            return "prompt blocked", f"blockReason={fb.block_reason.name}: rephrase, do not retry the same prompt"
        return "no candidates", "empty reply with no block reason: log it and fail safe"
    cand = resp.candidates[0]
    reason = cand.finish_reason.name if cand.finish_reason else "(none)"
    has_text = bool(cand.content and cand.content.parts)
    return f"finish {reason}" + ("" if has_text else ", no content parts"), ACTIONS.get(reason, "unlisted value: log it and fail safe")

def naive(resp):
    return resp.candidates[0].content.parts[0].text            # what a copied OpenAI-style client does

for label, prompt, limit in [("normal", "hi", 100), ("cut off", "long answer please", 20), ("blocked prompt", "blockme", 100),
                             ("flagged reply", "unsafe reply", 100), ("recitation", "recite", 100), ("bad call", "malformed", 100)]:
    r = client.models.generate_content(model="stand-in-model", contents=prompt, config=types.GenerateContentConfig(max_output_tokens=limit))
    try:
        got = f"naive -> {naive(r)[:18]!r}"
    except Exception as e:
        got = f"naive -> {type(e).__name__}"
    kind, action = triage(r)
    print(f"{label:15} {got:34} | triage: {kind}: {action}")
```

**Output** (from the stand-in, not from the provider):

```text
normal          naive -> 'Hello from the sta'      | triage: finish STOP: use the text (or run the function calls)
cut off         naive -> 'word word word wor'      | triage: finish MAX_TOKENS: cut by your limit: raise maxOutputTokens or continue, and mark the output incomplete
blocked prompt  naive -> TypeError                 | triage: prompt blocked: blockReason=SAFETY: rephrase, do not retry the same prompt
flagged reply   naive -> TypeError                 | triage: finish SAFETY, no content parts: the candidate was flagged: show a refusal message, there may be no text
recitation      naive -> 'Once upon'               | triage: finish RECITATION: flagged for recitation reasons: decide your own policy before showing it
bad call        naive -> TypeError                 | triage: finish MALFORMED_FUNCTION_CALL, no content parts: the function call is invalid: do not run it
```

The first column after the label is the naive handler and the part after the bar is the triage. For the blocked prompt the response had no `candidates` and a `promptFeedback` with `blockReason: SAFETY`, so `candidates[0]` fails with `TypeError`; the reference says that when `blockReason` is set the prompt was blocked and no candidates are returned, and advises rephrasing. For the flagged reply there is a candidate with `finishReason: SAFETY` and no `content.parts`. The recitation row still has text, and the malformed call has none. The action table in the code is built from the descriptions of `finishReason` values in the reference (the page lists many more than these, including `LANGUAGE`, `BLOCKLIST`, `SPII`, `UNEXPECTED_TOOL_CALL` and `TOO_MANY_TOOL_CALLS`), and its `OTHER` row is the rule for any value you do not know: log it and fail safe. The decision between "show a refusal" and "retry" is a product decision, not an API one.

### Program 5: a stream, and an error after it started

```python
from google import genai
from google.genai import errors, types
import standin

client = genai.Client(api_key="not-used", http_options=types.HttpOptions(base_url=standin.start()))

# 1. A normal stream: each chunk is a partial GenerateContentResponse.
text, chunks = "", []
for chunk in client.models.generate_content_stream(model="stand-in-model", contents="Say hello."):
    cand = chunk.candidates[0]
    chunks.append((chunk.text, cand.finish_reason.name if cand.finish_reason else None, chunk.usage_metadata is not None))
    text += chunk.text
print("path asked for:", standin.LOG[-1]["path"], "| query:", standin.LOG[-1]["query"])
for i, (t, fin, usage) in enumerate(chunks, 1):
    print(f"chunk {i}: text={t!r:14} finishReason={fin} usageMetadata={'yes' if usage else 'no'}")
print("joined:", repr(text))

# 2. An error that arrives after the stream has started.
got = ""
try:
    for chunk in client.models.generate_content_stream(model="stand-in-model", contents="midstream please"):
        got += chunk.text
except errors.APIError as e:
    print(f"mid-stream error: {type(e).__name__} code={e.code} status={e.status}; kept so far {got!r}")
```

**Output** (from the stand-in, not from the provider):

```text
path asked for: /v1/models/stand-in-model:streamGenerateContent | query: alt=sse
chunk 1: text='Hello '       finishReason=None usageMetadata=no
chunk 2: text='from '        finishReason=None usageMetadata=no
chunk 3: text='the '         finishReason=None usageMetadata=no
chunk 4: text='stand-in.'    finishReason=STOP usageMetadata=yes
joined: 'Hello from the stand-in.'
mid-stream error: ServerError code=503 status=UNAVAILABLE; kept so far 'Hello from '
```

The SDK called `:streamGenerateContent` with `alt=sse` and handed back one partial `GenerateContentResponse` per chunk. In this stand-in, `finishReason` and `usageMetadata` arrive on the last chunk only; that is the stand-in's script, and the pages I read do not say which chunk of a real stream carries them, so read a real stream before you depend on it. An error event inside a 200 stream ended the loop with `ServerError` carrying code 503 and status `UNAVAILABLE`, after `'Hello from '` had been received. Whatever you showed the user is incomplete, and a retry means starting again.

### Program 6: errors and retries

```python
import time
from google import genai
from google.genai import errors, types
import standin

base = standin.start()

def probe(label, prompt, key="not-used", retry=None, contents=None):
    opts = types.HttpOptions(base_url=base, retry_options=retry)
    client = genai.Client(api_key=key, http_options=opts)
    before, t0 = len(standin.LOG), time.time()
    try:
        client.models.generate_content(model="stand-in-model", contents=contents or prompt)
        outcome = "ok"
    except errors.APIError as e:
        outcome = f"{type(e).__name__} code={e.code} status={e.status}"
    print(f"{label:28} attempts={len(standin.LOG) - before}  {outcome}  ({time.time() - t0:.1f}s)")

probe("bad request (no contents)", None, contents=[])
probe("bad key", "hi", key="bad-key")
probe("rate limit, SDK default", "ratelimit")
probe("overloaded, SDK default", "overloaded")
probe("broken, SDK default", "broken")
two = types.HttpRetryOptions(attempts=3, initial_delay=0.2, max_delay=1.0)
probe("rate limit, attempts=3", "ratelimit", retry=two)
probe("overloaded, attempts=3", "overloaded", retry=two)
probe("bad key, attempts=3", "hi", key="bad-key", retry=two)
print("\nclass chain of a 503:", " > ".join(c.__name__ for c in errors.ServerError.__mro__[:3]), "| 429 is", errors.ClientError.__name__)
```

**Output** (from the stand-in, not from the provider):

```text
bad request (no contents)    attempts=1  ClientError code=400 status=INVALID_ARGUMENT  (0.0s)
bad key                      attempts=1  ClientError code=403 status=PERMISSION_DENIED  (0.0s)
rate limit, SDK default      attempts=1  ClientError code=429 status=RESOURCE_EXHAUSTED  (0.0s)
overloaded, SDK default      attempts=1  ServerError code=503 status=UNAVAILABLE  (0.0s)
broken, SDK default          attempts=1  ServerError code=500 status=INTERNAL  (0.0s)
rate limit, attempts=3       attempts=3  ClientError code=429 status=RESOURCE_EXHAUSTED  (1.5s)
overloaded, attempts=3       attempts=3  ServerError code=503 status=UNAVAILABLE  (2.0s)
bad key, attempts=3          attempts=1  ClientError code=403 status=PERMISSION_DENIED  (0.0s)

class chain of a 503: ServerError > APIError > Exception | 429 is ClientError
```

The SDK maps 4xx statuses to `ClientError` and 5xx statuses to `ServerError`, both subclasses of `APIError`, each with `code`, `status` and `message`. With no retry options, every failure was a single attempt, including the 429 and the 503. With `HttpRetryOptions(attempts=3, ...)` the 429 and the 503 made three attempts and the 403 only one, which matches the SDK's own field description (a list of retryable statuses that includes 408, 429, 500, 502, 503, 504 and 529, and `attempts` counting the original request). The seconds are the SDK's backoff with jitter and vary between runs. Every attempt is a request, so a retry policy and a rate limit interact. The generateContent error body is not documented on the pages I read (the API-errors page describes, for the Interactions API, an `error` object with a snake_case `code` and a `message`), so the body of the stand-in is the usual Google style and must be confirmed against a real one.

### Program 7: explicit context cache, and what a hit saves

```python
from google import genai
from google.genai import errors, types
import standin

client = genai.Client(api_key="not-used", http_options=types.HttpOptions(base_url=standin.start()))
POLICY = "Refund policy clause. " * 900            # a long, stable document (about 5,000 stand-in tokens)

print("from the stand-in, whose cache is a toy (not the provider's):")
try:
    client.caches.create(model="stand-in-model", config=types.CreateCachedContentConfig(contents=["Too short."], ttl="300s"))
except errors.ClientError as e:
    print("short content  ->", e.code, e.message)
cache = client.caches.create(model="stand-in-model", config=types.CreateCachedContentConfig(contents=[POLICY], ttl="300s"))
print("long content   ->", cache.name, "| body sent:", {k: (v if k != "contents" else "[...]") for k, v in standin.LOG[-1]["body"].items()})
for q in ("Question one?", "Question two?"):
    r = client.models.generate_content(model="stand-in-model", contents=q, config=types.GenerateContentConfig(cached_content=cache.name))
    u = r.usage_metadata
    print(f"{q:14} prompt={u.prompt_token_count} cached={u.cached_content_token_count} candidates={u.candidates_token_count}")
r = client.models.generate_content(model="stand-in-model", contents="No cache here.")
print("without cache  -> cached =", r.usage_metadata.cached_content_token_count)

# The cost model: documented read discounts, a MADE-UP price, and the write premium the page announces for later.
PRICE = 1.00 / 1_000_000                           # made up: 1.00 per million input tokens, in any currency
def total(n, prefix, read_mult, write_mult):
    return prefix * PRICE * (write_mult + read_mult * (n - 1))

P = 40_000
print(f"\nprefix {P:,} tokens, made-up price {PRICE * 1_000_000:.2f} per million; requests inside the cache lifetime")
print(f"{'requests':>9} {'no cache':>9} {'read 0.10':>10} {'read 0.05':>10} {'0.05, write 1.25':>17}")
for n in (1, 2, 3, 10, 100):
    print(f"{n:>9} {n * P * PRICE:>9.4f} {total(n, P, 0.10, 1.0):>10.4f} {total(n, P, 0.05, 1.0):>10.4f} {total(n, P, 0.05, 1.25):>17.4f}")
```

**Output** (the first part from the stand-in's toy cache; the table is arithmetic on made-up numbers):

```text
from the stand-in, whose cache is a toy (not the provider's):
short content  -> 400 stand-in: the content is 12 stand-in tokens, below the minimum of 4096
long content   -> cachedContents/c1 | body sent: {'model': 'models/stand-in-model', 'ttl': '300s', 'contents': '[...]'}
Question one?  prompt=13 cached=4959 candidates=11
Question two?  prompt=13 cached=4959 candidates=11
without cache  -> cached = None

prefix 40,000 tokens, made-up price 1.00 per million; requests inside the cache lifetime
 requests  no cache  read 0.10  read 0.05  0.05, write 1.25
        1    0.0400     0.0400     0.0400            0.0500
        2    0.0800     0.0440     0.0420            0.0520
        3    0.1200     0.0480     0.0440            0.0540
       10    0.4000     0.0760     0.0580            0.0680
      100    4.0000     0.4360     0.2380            0.2480
```

The SDK's `caches.create` sent the model as `models/...`, the contents and a `ttl` of `300s` (the page's own TTL example), and the generate call referenced the result with `cachedContent`; the reply's `usageMetadata.cachedContentTokenCount` then reported how much of the prompt came from the cache, as the reference lists. The stand-in's minimum is 4,096 of its crude tokens because the caching page gives 4,096 input tokens for Gemini 3 and 4 models and 2,048 for 2.5 models; whether `promptTokenCount` includes the cached tokens is not stated on the pages I read, so check a real response. The table uses the page's read discounts (95 percent, a 0.05 multiplier, for Gemini 4 models; 90 percent for the 3.8 and 3.6 Flash models), with a write multiplier of 1.0 because the page says cache writes currently have no surcharge, and a last column for the 1.25 write multiplier the page announces for Gemini 4 from 2027-01-12. The price is made up. In all four columns two requests are enough.

### Program 8: the Interactions API on the wire

```python
import json
from google import genai
from google.genai import types
import standin

client = genai.Client(api_key="not-used", http_options=types.HttpOptions(base_url=standin.start()))

# 1. The same "say hello" in the newer shape: input instead of contents, system_instruction as plain text.
i1 = client.interactions.create(model="stand-in-model", input="Say hello.", system_instruction="Answer in one line.",
                                generation_config={"max_output_tokens": 50, "thinking_level": "low"})
req = standin.LOG[-1]
print("POST", req["path"], "| key header:", req["headers"].get("x-goog-api-key"))
print("body:", json.dumps(req["body"]))
print("reply:", i1.status, repr(i1.output_text), "| steps:", [s.type for s in i1.steps], "| total_tokens:", i1.usage.total_tokens)

# 2. Server-side history: the second call sends only the new message and the previous interaction's id.
i2 = client.interactions.create(model="stand-in-model", input="And again.", previous_interaction_id=i1.id)
print("\nsecond call body:", json.dumps(standin.LOG[-1]["body"]))
print("reply:", repr(i2.output_text))

# 3. A function call is a step, and its result is an input step with the call id.
TOOLS = [{"type": "function", "name": "get_weather", "description": "Weather for a city.",
          "parameters": {"type": "object", "properties": {"location": {"type": "string"}}, "required": ["location"]}}]
i3 = client.interactions.create(model="stand-in-model", input="What is the weather in Paris?", tools=TOOLS)
call = next(s for s in i3.steps if s.type == "function_call")
print(f"\nthird call: status={i3.status!r} step={call.type} name={call.name} arguments={call.arguments} id={call.id}")
i4 = client.interactions.create(model="stand-in-model", tools=TOOLS, previous_interaction_id=i3.id,
        input=[{"type": "function_result", "name": call.name, "call_id": call.id, "result": [{"type": "text", "text": json.dumps({"weather": "15 C"})}]}])
print("fourth call body:", json.dumps(standin.LOG[-1]["body"])[:150], "...")
print("reply:", i4.status, repr(i4.output_text))
```

**Output** (from the stand-in, not from the provider):

```text
POST /v1/interactions | key header: not-used
body: {"model": "stand-in-model", "generation_config": {"max_output_tokens": 50, "thinking_level": "low"}, "input": "Say hello.", "system_instruction": "Answer in one line."}
reply: completed 'Hello. The server holds 1 turn(s) of this conversation.' | steps: ['model_output'] | total_tokens: 32

second call body: {"model": "stand-in-model", "input": "And again.", "previous_interaction_id": "int_1"}
reply: 'Hello. The server holds 2 turn(s) of this conversation.'

third call: status='requires_action' step=function_call name=get_weather arguments={'location': 'Paris'} id=fc_1
fourth call body: {"model": "stand-in-model", "input": [{"call_id": "fc_1", "result": [{"text": "{\"weather\": \"15 C\"}", "type": "text"}], "name": "get_weather", "typ ...
reply: completed 'Done. Result received for fc_1'
```

> [!WARNING]
> **The shape of the stand-in's Interactions replies is reconstructed.** The request side (`/interactions`, `input`, `system_instruction`, `generation_config`, `previous_interaction_id`, `tools`, the `function_call` step with `id`, `name` and `arguments`, and the `function_result` input with `call_id`, `name` and `result`) comes from the pages I read and from what the SDK sent. The reply side (the `status` values `completed` and `requires_action`, the `model_output` step and the `usage` totals) comes from fragments of the migration page and from the SDK's own response types; the full response schema was not on the pages I read.

The request is smaller: `input` is a string, `system_instruction` is plain text, and the second call carries only the new message and `previous_interaction_id`, because the server keeps the history by default. The function call is a step, not a part; its result goes back as an input item with the call's id; and the reply's `status` (`requires_action` here) takes the place of reading a finish reason. The SDK in this lesson put `x-goog-api-key` on the request and the path `/v1/interactions`.

### Program 9: the request as plain HTTP

```python
import subprocess, standin
base = standin.start()
body = '{"contents": [{"role": "user", "parts": [{"text": "Say hello."}]}], "systemInstruction": {"parts": [{"text": "Be brief."}]}, "generationConfig": {"maxOutputTokens": 60}}'
cmd = ["curl", "-s", "-i", base + "/v1beta/models/stand-in-model:generateContent",
       "-H", "x-goog-api-key: not-used",
       "-H", "content-type: application/json",
       "-d", body]
print("$ curl -s -i <stand-in>/v1beta/models/stand-in-model:generateContent -H 'x-goog-api-key: not-used' -H 'content-type: application/json' -d '<body>'")
out = subprocess.run(cmd, capture_output=True, text=True).stdout
for line in out.splitlines():
    if line.lower().startswith(("date:", "server:")):
        continue                                    # drop the lines that change on every run
    print(line)
```

**Output** (from the stand-in, not from the provider):

```text
$ curl -s -i <stand-in>/v1beta/models/stand-in-model:generateContent -H 'x-goog-api-key: not-used' -H 'content-type: application/json' -d '<body>'
HTTP/1.0 200 OK
Content-Type: application/json
Content-Length: 285

{"usageMetadata": {"promptTokenCount": 12, "candidatesTokenCount": 11, "totalTokenCount": 23}, "modelVersion": "stand-in", "responseId": "resp_standin", "candidates": [{"index": 0, "finishReason": "STOP", "content": {"role": "model", "parts": [{"text": "Hello from the stand-in."}]}}]}
```

Plain `curl` shows the whole exchange. The real service's headers will differ in number and content; the request headers are the two this lesson used (`x-goog-api-key` and `content-type`).

---

## 5. Practical CLI Workflows: Install, Inspect, Point at a Stand-In

> [!IMPORTANT]
> **The outputs here come from the same local stand-in, not from the provider.** Nothing needs a key. Everything ran on 2026-12-26 on Windows 11.

### Step 1: a virtual environment and the SDK

```bash
python -m venv .venv
. .venv/Scripts/activate        # on Linux or macOS: . .venv/bin/activate
pip install google-genai
python -c "import importlib.metadata as m; print(m.version('google-genai'))"
```

The environment used for this lesson reports:

```text
python 3.13.14
google-genai 3.12.0
curl 8.18.0
```

Pin the version in your requirements file. The default API version in the request path, the argument names and the response types are those of the SDK printed above, and a different release can differ.

### Step 2: point the SDK at a server you control

```python
from google import genai
from google.genai import types
client = genai.Client(api_key="not-used", http_options=types.HttpOptions(base_url="http://127.0.0.1:8000"))
```

That is all the stand-in pattern needs. The same line works for a corporate gateway or a recorded-response server in your test suite. The API-key page says to read a real key from the environment (`GEMINI_API_KEY` or `GOOGLE_API_KEY`), never to commit it, never to hardcode it in a web or mobile app, and to put a backend proxy in front of the API for client-side applications. This course never needs a key, and a lesson, a fixture or a screenshot should never contain one.

### Step 3: read the SDK's own types

The SDK's type definitions are a precise list of what a request can carry, and they change with the release. Listing the fields of the generation config is a quick check of what your installed version accepts:

```python
from google.genai import types
print(sorted(types.GenerateContentConfig.model_fields)[:12])
```

```text
['audio_timestamp', 'audio_transcription_config', 'automatic_continuation', 'automatic_function_calling', 'cache_control', 'cached_content', 'candidate_count', 'continuation_token', 'enable_enhanced_civic_answers', 'frequency_penalty', 'generation_output_config', 'http_options']
```

The list is longer than the reference's `generationConfig` because some of these are SDK options, not wire fields.

---

## 6. Going Deeper

**Two APIs, one product.** The reference lists `POST /v1beta/models/{model}:generateContent`, `:streamGenerateContent` and, in the text-generation page, `POST /v1beta/interactions`. The migration page (read 2026-12-26) says the Interactions API is recommended for all new development, for four reasons it names: server-side history, typed steps that are easier to debug, native multi-step tool use, and background execution for long tasks. It also says `generateContent` "remains fully supported". The mapping it gives is `contents` to `input`, candidates to `steps` of type `model_output`, `functionCall` to a `function_call` step, `functionResponse` to a `function_result` input item, chat history in `contents` to `previous_interaction_id`, and `usageMetadata` to a `usage` object on the completed interaction (the page names fields such as `total_input_tokens` and `total_output_tokens`). The text-generation page says state is stored by default, and that for stateless use you set `store=false` and resend the history as steps, passing model steps back exactly as received when thinking or tools are used. The model names in these pages (`gemini-helium` as a placeholder, `gemini-4-hydrogen`, `gemini-3.8-flash`, `gemini-2.5-flash`) are examples and will change; the code in this lesson uses `stand-in-model`.

**Sampling parameters.** The `generateContent` reference says `temperature`, `topP` and `topK` are silently ignored on Gemini 3.6 Flash and newer models, and the text-generation page says newer models deprecate them in the Interactions API and tells you to remove them. "Silently" is the word to remember: no error warns you, so a tuned value in your configuration can do nothing for months. Check which parameters your model honours, and test that a change in a parameter changes the output before you depend on it.

**Thinking.** The thinking page (read 2026-12-26) documents the Interactions API: `generation_config.thinking_level` with the values `minimal`, `low`, `medium`, `high` and `xhigh` (support varies by model), `thinking_summaries` set to `auto` to receive summaries, and `total_thought_tokens` in the usage object. It states that response pricing is the sum of output tokens and thinking tokens, that thinking tokens count toward `max_output_tokens`, and that if the limit is reached during reasoning the status is `incomplete` and the thinking tokens are still billed. For `generateContent`, the reference lists `thinkingConfig` (with `includeThoughts`, `thinkingBudget` and `thinkingLevel`), a `thought` boolean on a part, a `thoughtSignature` on a part ("an opaque signature for the thought so it can be reused in subsequent requests") and `thoughtsTokenCount` in `usageMetadata`. The practical consequence is the same as for every thinking model: leave room in the output limit, count thinking tokens in your cost estimate, and pass back what the model sent.

**Safety settings.** The safety page (read 2026-12-26) describes the Interactions API: five categories (`harassment`, `hate_speech`, `sexually_explicit`, `dangerous_content`, `jailbreak`), thresholds `off`, `block_only_high`, `block_medium_and_above` and `block_low_and_above`, and the sentence "Categories you don't set use the default threshold, which is Off for Gemini 2.5 and later models". It also says some protections are built in and cannot be adjusted, and that in that API a blocked input or response fails with an HTTP 400 error whose error code is `safety` or a more specific one. The `generateContent` reference describes the older shape: a `safetySettings` list (not more than one setting per category) and, in the response, `promptFeedback.blockReason` and a candidate-level `finishReason`. An older version of this lesson told you to relax thresholds with `BLOCK_ONLY_HIGH` for enterprise documents. Given the stated default of Off on current models, check what your model does by default before changing anything, and treat any relaxation as a decision that needs a reviewer.

**Function calling details.** The reference's `toolConfig.functionCallingConfig` has a `mode` of `AUTO`, `ANY`, `NONE` or `VALIDATED` and an `allowedFunctionNames` list. A `functionCall` has an optional `id`, a `name` (letters, digits, underscores and dashes, up to 128 characters) and optional `args`; a `functionResponse` has an optional `id`, a `name`, a required `response` object and optional `parts`, and for non-blocking calls `willContinue` and `scheduling`. In the Interactions API, the function-calling page uses a `tools` array of `{"type": "function", ...}` items, a `tool_choice` inside `generation_config` (`auto`, `any`, `none`, `validated`) with `allowed_tools`, and says that the SDKs handle thought signatures automatically and that tool declarations are not stored with the interaction, so resend the same `tools` on every request. Changing the tools list between turns invalidates the prompt cache, according to that page.

**Caching.** The caching page (read 2026-12-26) says implicit caching is on by default for Gemini 2.5 and newer models, with a best-effort lifetime of up to 24 hours in memory, and that all Gemini 4 models support implicit caching only; explicit cache objects with custom TTLs go through `generateContent` on Gemini 3 or 2.5 models. Read discounts it lists are 95 percent for Gemini 4 models and 90 percent for 3.8 Flash and 3.6 Flash. It says implicit caching carries no storage fee, that cache writes currently have no surcharge, and that from January 12, 2027 Gemini 4 caching gets a default minimum five-minute lifetime for the 95 percent discount and cache writes cost 1.25 times the base input rate. It does not give a price for explicit-cache storage, so a budget for explicit caching needs the pricing page.

**Context windows and long inputs.** An older version of this lesson put a 2,097,152-token window, a "near-100 percent" retrieval claim and a recommendation to skip retrieval for a 1.5-million-token repository into a lesson about one old model. None of those figures is on the pages I read this session, so none is repeated. The method that survives is to read the window and the price for your model from the models page, count tokens with the SDK's `count_tokens` against a real key before you budget, and test retrieval quality on your own data before choosing between a long prompt and a retrieval pipeline.

**Errors.** The pages I read document two error styles. The API-errors page says errors from the Interactions API are a JSON object with a top-level `error` that holds a snake_case `code` and a `message`, and that a streaming request sends the same structure as an `error` event. A table on the same page maps statuses to causes for the Live API (400 `INVALID_ARGUMENT` and `FAILED_PRECONDITION`, 403 `PERMISSION_DENIED`, 404, 429 `RESOURCE_EXHAUSTED`, 500, 503 `UNAVAILABLE`, 504 `DEADLINE_EXCEEDED`) with the advice not to retry an invalid request and to back off exponentially after a 429. The `generateContent` error body is not on those pages. Write your handler on the SDK's `code` and `status` and keep the raw body in your logs.

**Models and platforms.** The reference's `modelStatus` field carries a `modelStage` (`EXPERIMENTAL`, `PREVIEW`, `STABLE`, `LEGACY`, `RETIRED`), a `retirementTime` and a message. Log it: a model that is about to be retired is an operational fact your code can see in the response.

---

## 7. Hands-On Lab: Break the Contract on Purpose

**Goal.** By the end you will have seen the safety-setting rule, the function id rule, a converted conversation and the break-even of a cache computed.

**Setup.** Put `standin.py` and `adapter.py` from Section 4 in a folder with each lab file. Every step uses only the standard library and the `google-genai` SDK, against the stand-in. Outputs are from the stand-in, not from the provider.

### Step 1: one safety setting per category

```python
from google import genai
from google.genai import errors, types
import standin

client = genai.Client(api_key="not-used", http_options=types.HttpOptions(base_url=standin.start()))
S = lambda cat, thr: types.SafetySetting(category=cat, threshold=thr)
for label, settings in [("one setting per category", [S("HARM_CATEGORY_DANGEROUS_CONTENT", "BLOCK_ONLY_HIGH"), S("HARM_CATEGORY_HARASSMENT", "BLOCK_MEDIUM_AND_ABOVE")]),
                        ("two for the same category", [S("HARM_CATEGORY_DANGEROUS_CONTENT", "BLOCK_ONLY_HIGH"), S("HARM_CATEGORY_DANGEROUS_CONTENT", "BLOCK_NONE")])]:
    try:
        r = client.models.generate_content(model="stand-in-model", contents="hi", config=types.GenerateContentConfig(safety_settings=settings))
        print(f"{label:26} accepted ({r.candidates[0].finish_reason.name}); sent: {standin.LOG[-1]['body']['safetySettings']}")
    except errors.ClientError as e:
        print(f"{label:26} {e.code} {e.message}")
```

```text
one setting per category   accepted (STOP); sent: [{'category': 'HARM_CATEGORY_DANGEROUS_CONTENT', 'threshold': 'BLOCK_ONLY_HIGH'}, {'category': 'HARM_CATEGORY_HARASSMENT', 'threshold': 'BLOCK_MEDIUM_AND_ABOVE'}]
two for the same category  400 stand-in: more than one safety setting for a category
```

The reference says not to set more than one setting per category, and the stand-in refuses a request that does. The first line also shows the camel-case wire form the SDK produced from the Python arguments.

### Step 2: the call id

```python
from google import genai
from google.genai import errors, types
import standin

client = genai.Client(api_key="not-used", http_options=types.HttpOptions(base_url=standin.start()))
DECL = types.FunctionDeclaration(name="get_weather", description="Weather for a city.",
    parameters={"type": "OBJECT", "properties": {"location": {"type": "STRING"}}, "required": ["location"]})
CONFIG = types.GenerateContentConfig(tools=[types.Tool(function_declarations=[DECL])])
q = types.Content(role="user", parts=[types.Part.from_text(text="What is the weather in Paris?")])
model_turn = client.models.generate_content(model="stand-in-model", contents=[q], config=CONFIG).candidates[0].content
print("the model's call carries id:", model_turn.parts[0].function_call.id)
for label, fid in [("id echoed back", "call_1"), ("id left out", None), ("wrong id", "call_9")]:
    fr = types.Part(function_response=types.FunctionResponse(id=fid, name="get_weather", response={"weather": "15 C"}))
    try:
        r = client.models.generate_content(model="stand-in-model", contents=[q, model_turn, types.Content(role="user", parts=[fr])], config=CONFIG)
        print(f"{label:16} accepted: {r.text}")
    except errors.ClientError as e:
        print(f"{label:16} {e.code} {e.message}")
```

```text
the model's call carries id: call_1
id echoed back   accepted: Done. Tool said: {"weather": "15 C"}
id left out      accepted: Done. Tool said: {"weather": "15 C"}
wrong id         400 stand-in: functionResponse.id does not match functionCall.id
```

The `id` is optional in the reference, and the stand-in accepts a response without one; a wrong one is refused. The safe habit is to echo the id when the model sent one, and Program 2 does.

### Step 3: convert your own conversation

```python
import json
from adapter import to_gemini

conversation = {"model": "stand-in-model", "max_completion_tokens": 300, "messages": [
    {"role": "system", "content": "You are a booking assistant."},
    {"role": "user", "content": "Is room 12 free tonight?"},
    {"role": "assistant", "content": "Let me check.", "tool_calls": [{"id": "call_9", "type": "function", "function": {"name": "check_room", "arguments": "{\"room\": 12}"}}]},
    {"role": "tool", "tool_call_id": "call_9", "content": "free"},
    {"role": "assistant", "content": "Yes, room 12 is free."},
    {"role": "user", "content": "Book it."},
]}
out = to_gemini(conversation)
print("openai messages  :", len(conversation["messages"]), [m["role"] for m in conversation["messages"]])
print("gemini contents  :", len(out["contents"]), [c["role"] for c in out["contents"]])
print("model turn 1     :", json.dumps(out["contents"][1]["parts"]))
print("user turn 2      :", json.dumps(out["contents"][2]["parts"]))
print("limit, system    :", out["generationConfig"], json.dumps(out["systemInstruction"]))
```

```text
openai messages  : 6 ['system', 'user', 'assistant', 'tool', 'assistant', 'user']
gemini contents  : 5 ['user', 'model', 'user', 'model', 'user']
model turn 1     : [{"text": "Let me check."}, {"functionCall": {"id": "call_9", "name": "check_room", "args": {"room": 12}}}]
user turn 2      : [{"functionResponse": {"id": "call_9", "name": "check_room", "response": {"result": "free"}}}]
limit, system    : {'maxOutputTokens': 300} {"parts": [{"text": "You are a booking assistant."}]}
```

Six OpenAI messages became five contents. The `system` message left the conversation, the assistant turn that called a tool became a text part plus a `functionCall` part with the arguments as an object, the plain-text tool output `free` was wrapped as an object, and `max_completion_tokens` became `generationConfig.maxOutputTokens`. Add a second `tool_calls` entry and a second `tool` message of your own and run it again: the two results should share one user turn.

### Step 4: when does the cache stop winning

```python
READ = 0.05                                    # a 95 percent read discount, as the caching page gives for Gemini 4 models
print("the highest write multiplier at which the cache still wins after n requests (read 0.05):")
for n in (2, 3, 10, 100):
    print(f"  n={n:>3}: cache wins while write < {n - READ * (n - 1):.2f}   (announced write multiplier: 1.25)")
```

```text
the highest write multiplier at which the cache still wins after n requests (read 0.05):
  n=  2: cache wins while write < 1.95   (announced write multiplier: 1.25)
  n=  3: cache wins while write < 2.90   (announced write multiplier: 1.25)
  n= 10: cache wins while write < 9.55   (announced write multiplier: 1.25)
  n=100: cache wins while write < 95.05   (announced write multiplier: 1.25)
```

With a 95 percent read discount, even a write at nearly twice the base price pays off by the second request. The risk is not the write multiplier; it is requests that never come, or a cache that is not hit because the prefix changed or sits below the minimum.

### Change one thing and predict

In Program 7, change the read multiplier of the third column from `0.05` to `0.5` (a 50 percent discount) and predict the cost of ten requests of the 40,000-token prefix with a write multiplier of 1.0, at the made-up price of 1.00 per million.

<details>
<summary>Answer</summary>

One write at 1.0 plus nine reads at 0.5: 40,000 x (1.0 + 9 x 0.5) = 40,000 x 5.5 = 220,000 token-equivalents, which is 0.2200 at the made-up price, against 0.4000 without a cache and 0.0580 at a 0.05 read multiplier. The size of the discount, not the existence of a cache, decides the saving, which is why you read the discount for your model from the caching page.
</details>

### Stretch

Turn every rule in this lesson into a contract test: a function that takes a request body and returns the list of rules it breaks (route, roles, `contents`, safety settings, pairing), and run it over the adapter's output for ten conversations of your own. No solution is given.

### What you should have noticed

Two kinds of failure appeared in this lesson. Request failures were structural and cheap to find: a wrong route, a wrong role, a response that is not an object. Response failures were quiet: a successful call with no candidates, a candidate with no text. The second kind needs defensive code in every handler, because nothing in the status line warns you.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The new Gemini route fails for every request.</b></summary>

**Situation.** A provider adapter was added by changing the URL and the key. Every request fails, while the OpenAI route works.

**Question.** What do you check?

**Answer.** Run the outgoing request against the rules of Program 1 and Program 2: is the model in the path (`models/{model}:generateContent`) and not in the body, are there only `user` and `model` roles (a leftover `assistant`, `developer` or `tool` is the usual cause), is `contents` present, is the system text in `systemInstruction`, is each tool output a JSON object, and is the key in the header (or the parameter) the route expects. Read the error body, which names the field, and keep it in the log. A pass is a request the stand-in accepts and a contract test that fails when any of these returns.
</details>

<details>
<summary><b>Checkpoint 2: A worker crashes on certain inputs, and only on the Gemini route.</b></summary>

**Situation.** Some inputs make the worker raise `TypeError` or `IndexError` after a successful call; the same inputs are fine on the other providers.

**Question.** What do you check and change?

**Answer.** Look at the raw response for those inputs. If there are no `candidates` and `promptFeedback.blockReason` is set, the prompt was blocked (Program 4's blocked row); if there is a candidate whose `finishReason` is `SAFETY` or `MALFORMED_FUNCTION_CALL` and which has no `content.parts`, the reply was flagged (the next two rows). Replace every direct index with the triage of Program 4, decide per reason whether the user sees a refusal or a rephrase request, and make unknown values fail safe. A pass is a test that feeds the six scripted shapes to the handler and asserts that none raises; a fail is any code path that reads `candidates[0]` without checking.
</details>

<details>
<summary><b>Checkpoint 3: A tuned setting seems to have no effect.</b></summary>

**Situation.** A team changed `temperature` for a new model and sees no difference in the outputs, or changed a safety setting and sees the same blocks.

**Question.** What do you check?

**Answer.** First, whether the model honours the setting at all: the reference says `temperature`, `topP` and `topK` are silently ignored on Gemini 3.6 Flash and newer models, so no error will tell you. Second, the default: the safety page says unset categories use the default threshold, which is Off for Gemini 2.5 and later models. Third, which API you are on, since the Interactions page puts thinking and sampling controls in `generation_config` with different names. A pass is an A/B run on the real model, with a fixed seed where the API offers one, that shows the output changing when the setting changes; a fail is a setting nobody has shown to matter.
</details>

---

## Key takeaways

- **Where does the model name go?** In the URL path (`models/{model}:generateContent`), not in the request body, and the key travels in the `x-goog-api-key` header (the reference's examples also show a `key` query parameter).
- **What are the roles?** `user` and `model` only; the system text goes in `systemInstruction`, and a message is a `content` holding a list of typed `parts`.
- **How do function results go back?** As `functionResponse` parts in a `user` turn, one for each `functionCall`, with a `response` that is a JSON object and the call's `id` echoed back.
- **Does a 200 mean there is an answer?** No: a blocked prompt returns no candidates and a `promptFeedback.blockReason`, and a flagged or malformed reply is a candidate with no content parts, so triage before indexing.
- **How do you know a reply was cut off?** From `finishReason`: `MAX_TOKENS` means your limit was reached, `STOP` is a natural stop (also on a turn that asks for a function), and a value you do not know must fail safe.
- **Which sampling settings can you rely on?** Not `temperature`, `topP` or `topK` on the newest models: the reference says they are silently ignored on Gemini 3.6 Flash and newer, so test that a setting changes the output.
- **What does the Interactions API change?** Input instead of contents, steps instead of candidates, a `status` instead of a finish reason, and a server that keeps the history behind a `previous_interaction_id`; `generateContent` remains supported.
- **How do you test without a key?** Point the SDK at a stand-in with `base_url`, label its outputs as simulated, and turn the documented rules into assertions.

## Glossary: terms in one line

- **generateContent**: Gemini's request-and-response method, `POST models/{model}:generateContent`.
- **content**: one turn: a `role` of `user` or `model` and a list of parts.
- **part**: one typed piece of a content, such as `text`, `inlineData`, `functionCall` or `functionResponse`.
- **systemInstruction**: the top-level field that holds the system text as a content with parts.
- **candidate**: one proposed reply, with its `content` and `finishReason`.
- **promptFeedback**: the response object that explains why a prompt was blocked, through `blockReason`.
- **finishReason**: the candidate field that says why generation ended, such as `STOP`, `MAX_TOKENS` or `SAFETY`.
- **Interactions API**: the newer endpoint with `input`, `steps` and server-side history.
- **cachedContent**: the name of a cache object that a request can reference.
- **stand-in**: a local program that answers in a provider's documented shape, used to run client code without a key.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-26. The older `ai.google.dev` addresses redirect to `aistudio.google.com`.

- [GenerateContent reference overview](https://aistudio.google.com/api-reference/generate-content) - methods, content and part types, function call and response fields, finish reasons, block reasons, usage fields.
- [generateContent method](https://aistudio.google.com/api-reference/generate-content/generate-content.md) - the endpoint, request body fields, response fields and the curl example.
- [Interactions API: create](https://aistudio.google.com/api-reference/interactions-api/create-interaction.md) - the endpoint, request fields and curl example (the response schema was not in the part read).
- [Migration to the Interactions API](https://aistudio.google.com/docs/migrate-to-interactions.md) - the recommendation, the support statement and the concept mapping.
- [Text generation](https://aistudio.google.com/docs/text-generation.md) - the Interactions request shape, system instruction, generation config, server-side history and stateless use.
- [Function calling](https://aistudio.google.com/docs/function-calling.md) - function tools, steps, results, parallel calls, tool choice and thought signatures in the Interactions API.
- [Safety settings](https://aistudio.google.com/docs/safety-settings.md) - categories, thresholds, defaults and the HTTP 400 behaviour in the Interactions API.
- [Thinking](https://aistudio.google.com/docs/thinking.md) - thinking levels, summaries, usage fields and billing.
- [Context caching](https://aistudio.google.com/docs/caching.md) - implicit and explicit caching, minimum sizes, discounts and the announced write multiplier.
- [API errors](https://aistudio.google.com/docs/api-errors.md) - the Interactions error body and the Live API status table.
- [API keys](https://aistudio.google.com/docs/api-key.md) - the header, environment variables and the key-handling rules.
- [Documentation index](https://aistudio.google.com/llms.txt) - used to find the pages above.
- Software: `google-genai` 3.12.0 (its request paths, headers and types were read from the installed package and from what it sent), Python 3.13.14, curl 8.18.0.

---

## Next

[Module 12: Open-Weight Models: LLaMA, Mistral, Qwen](../12-open-weight-models-llama-mistral-qwen/README.md)
