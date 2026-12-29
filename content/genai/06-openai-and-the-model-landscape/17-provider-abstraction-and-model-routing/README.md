# Provider Abstraction and Model Routing

> **Difficulty**: Advanced | **Estimated Time**: 90m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Provider Abstraction:**
> **Keep one canonical form inside your application, translate at the edge with an adapter per provider, and test each adapter against the shapes in the provider's own reference.** The three big APIs differ in where the system prompt goes, whether `max_tokens` is required, how a tool call is paired with its result and what a "stop" is called, so a gateway that forwards one provider's shape to another fails on the first request, and one that translates carelessly fails on the first tool loop. Routing is the second half: apply the hard constraints (context, tools, privacy) first, then choose among what is left by cost, and measure whether the feature you route on actually predicts where the cheaper model fails.

---

After this lesson you can describe the differences between the OpenAI Chat Completions, Anthropic Messages and Gemini `generateContent` wire formats that matter to a gateway (system prompt, required fields, roles, tool-call pairing, stop reasons, usage); build a canonical request and response with an encoder and a decoder per provider; run a tool loop that survives a provider switch in the middle; keep a circuit breaker so that a dead provider is not asked on every call; compare timeout, fallback and hedged requests on latency and request count; write a router that applies constraints before cost and refuses instead of silently breaking a privacy rule; and measure a router against the oracle on a labelled set. Every provider shape was read from the provider's reference page on 2026-12-26 and is cited. All outputs come from a local stand-in server that follows those shapes, and the stand-in is not a provider: no key and no paid call was used.

## 1. The question this lesson answers

Most applications start with one provider's client library and one model name, and sooner or later they need a second: an outage, a rate limit (Lesson 16), a price, a context window that is too small, a privacy rule, or a model that is better at one task. What does an abstraction have to hide, and what must it not hide? What do the three major APIs disagree on, concretely, and which of those differences break a conversation that is half done? How should a gateway decide between failing over, retrying and giving up? What does a circuit breaker buy, and what does hedging cost? And how do you route requests between a cheap and an expensive model so that the saving is real and measured, not assumed?

---

## 2. Visual Mental Models

### Canonical form inside, wire formats at the edge

```mermaid
flowchart TD
    A["Application: canonical request"] --> G["Gateway: router, breaker, retries"]
    G --> P1["OpenAI adapter"]
    G --> P2["Anthropic adapter"]
    G --> P3["Gemini adapter"]
    P1 --> R["Canonical response"]
    P2 --> R
    P3 --> R
```

The application never builds a provider's JSON. Each adapter has two functions, an encoder from the canonical request and a decoder to the canonical response, so a provider's quirks live in one place and can be tested there. The gateway adds the behaviour that belongs to no single provider: which one to call, what to do when it fails, and how to account for tokens.

### Constraints first, cost second

```mermaid
flowchart TD
    R["Request: size, tools, quality tier, privacy"] --> C["Remove models that cannot serve it"]
    C -- "none left" --> X["Refuse, and say why"]
    C -- "some left" --> P["Pick the cheapest of the rest"]
    P --> F["Call it, with fallbacks from the same list"]
```

A model that cannot hold the prompt, cannot call tools, is below the quality tier the task needs, or would send private text off the device is not a candidate at any price. Only after that filter does cost decide. The empty set is a legal outcome, and the correct response to it is a refusal, not a silent choice of the cheapest model.

---

## 3. Worked Example: A Router That Applies Constraints Before Cost

> [!NOTE]
> **A constructed scenario, not a real incident.** The catalogue of four models, their context sizes and prices, and the six requests are made up. The point is the order of the rules.

**Setup.** A catalogue has a local model (8,000-token context, no tools, free), a hosted small model (128,000 tokens, tools, $0.10 and $0.40 per million tokens), a hosted medium model (200,000 tokens, tools, $1 and $4) and a hosted large model (200,000 tokens, tools, $5 and $25), with made-up quality tiers 1, 2 and 3. Each request states its input and output tokens, whether it needs tools, the lowest acceptable tier, and whether it is private (it may only go to the local model). The router removes every model that fails any hard constraint and takes the cheapest of the rest by the cost of that request.

```python
from dataclasses import dataclass

@dataclass(frozen=True)
class Model:
    name: str; context: int; tools: bool; price_in: float; price_out: float; tier: int; local: bool   # prices: made-up USD per million tokens; tier: 1 = basic, 3 = strongest (made-up labels)

CATALOG = [
    Model("local-small", 8_000, False, 0.00, 0.00, 1, True),
    Model("hosted-small", 128_000, True, 0.10, 0.40, 1, False),
    Model("hosted-medium", 200_000, True, 1.00, 4.00, 2, False),
    Model("hosted-large", 200_000, True, 5.00, 25.00, 3, False),
]

def route(tokens_in, tokens_out, needs_tools, min_tier, private):
    """Hard constraints first (they remove models), then the cheapest model that is left."""
    ok = [m for m in CATALOG if m.context >= tokens_in + tokens_out and (m.tools or not needs_tools) and m.tier >= min_tier and (m.local or not private)]
    if not ok: return None, "no model satisfies the constraints"
    best = min(ok, key=lambda m: tokens_in * m.price_in + tokens_out * m.price_out)
    return best, f"{len(ok)} of {len(CATALOG)} models eligible"

cases = [
    ("short classification", 300, 5, False, 1, False),
    ("long document summary", 60_000, 800, False, 1, False),
    ("tool-using agent step", 3_000, 200, True, 2, False),
    ("hard reasoning task", 4_000, 1_500, False, 3, False),
    ("private note, short", 500, 100, False, 1, True),
    ("private note, long", 30_000, 500, False, 1, True),
]
print(f"{'request':<24}{'in':>8}{'out':>7}{'tools':>7}{'tier>=':>7}{'private':>9}  ->  chosen")
for name, tin, tout, tools, tier, private in cases:
    m, why = route(tin, tout, tools, tier, private)
    print(f"{name:<24}{tin:>8,}{tout:>7,}{str(tools):>7}{tier:>7}{str(private):>9}  ->  {m.name if m else 'REFUSE':<14} ({why})")
```

**Output:**

```text
request                       in    out  tools tier>=  private  ->  chosen
short classification         300      5  False      1    False  ->  local-small    (4 of 4 models eligible)
long document summary     60,000    800  False      1    False  ->  hosted-small   (3 of 4 models eligible)
tool-using agent step      3,000    200   True      2    False  ->  hosted-medium  (2 of 4 models eligible)
hard reasoning task        4,000  1,500  False      3    False  ->  hosted-large   (1 of 4 models eligible)
private note, short          500    100  False      1     True  ->  local-small    (1 of 4 models eligible)
private note, long        30,000    500  False      1     True  ->  REFUSE         (no model satisfies the constraints)
```

**Reading it.** The short classification goes to the free local model, the 60,000-token summary to the hosted small model (the local one cannot hold it, and the small one is the cheapest of the three that can), the tool-using step to the medium model (the small one is tier 1, so only the medium and large models are eligible, and the medium one is cheaper) and the hard reasoning task to the large model, the only one left. The last two requests are the point. A private note that fits the local model goes there; **a private note of 30,000 tokens has no eligible model, and the router refuses.** A router that treated privacy as one more cost term (a penalty added to the price of hosted models) would send that note to the cheapest hosted model whenever the penalty was smaller than the saving. Constraints are filters, and costs are tie-breakers.

<!-- play: genai-api-route -->

**What the example does not say.** The tiers are labels I made up; real quality is a measurement on your own task, and the cheapest model that satisfies the constraints may not be good enough. Section 5, Step 6 measures one router against a labelled set to show how much of the possible gain a simple signal captures.

---

## 4. Runnable Python Example: A Gateway With Three Adapters, a Stand-in and a Breaker

The program below is one standard-library file, so the Run button works. It has four parts. **The canonical form** is a few dataclasses: a message is a user, assistant or tool turn; an assistant turn can carry tool calls with an id, a name and arguments; a tool turn names the call it answers. **Three encoders and three decoders** translate to and from the wire formats; their field names and values come from the reference pages in Step 1 of the next section. **A local stand-in** answers on three paths and enforces the pairing rules each API enforces (a tool result must refer to a call in the previous assistant turn, Anthropic's `max_tokens` is required, the system prompt is not a message there, Gemini roles are `user` and `model`). It can be told to fail with a given status, and its token counts are made up. **The gateway** tries an ordered list of providers, fails over on 429 and 5xx, does not fail over on a 400 (that is a bug in the request, and another provider would only hide it), and keeps a breaker per provider that opens after two failures in a row and stays open for four calls.

```python
import json, threading, urllib.request, urllib.error
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# ============ 1. the canonical form: what the application sees, whatever the provider ============
@dataclass
class Call: id: str; name: str; args: dict
@dataclass
class Msg:
    role: str                                   # "user", "assistant" or "tool"
    text: str = ""
    calls: list = field(default_factory=list)   # tool calls made by an assistant message
    call_id: str = ""                           # for role "tool": the call this answers
    name: str = ""                              # ... and the tool's name (Gemini matches results by name)
@dataclass
class Req: system: str; msgs: list; tools: list; max_tokens: int
@dataclass
class Resp: text: str; calls: list; stop: str; tokens_in: int; tokens_out: int; provider: str = ""

# ============ 2. one encoder and one decoder per provider, following the shapes on the providers' reference pages (2026-12-26) ============
def enc_openai(r):
    msgs = [{"role": "system", "content": r.system}]
    for m in r.msgs:
        if m.role == "assistant":
            d = {"role": "assistant", "content": m.text or None}
            if m.calls: d["tool_calls"] = [{"id": c.id, "type": "function", "function": {"name": c.name, "arguments": json.dumps(c.args)}} for c in m.calls]
            msgs.append(d)
        elif m.role == "tool": msgs.append({"role": "tool", "tool_call_id": m.call_id, "content": m.text})
        else: msgs.append({"role": "user", "content": m.text})
    body = {"model": "stand-in", "messages": msgs, "max_completion_tokens": r.max_tokens}
    if r.tools: body["tools"] = [{"type": "function", "function": {"name": t["name"], "description": t["description"], "parameters": t["schema"]}} for t in r.tools]
    return "/openai/v1/chat/completions", body

def dec_openai(j):
    ch, msg = j["choices"][0], j["choices"][0]["message"]
    calls = [Call(c["id"], c["function"]["name"], json.loads(c["function"]["arguments"])) for c in msg.get("tool_calls") or []]
    stop = {"stop": "end", "length": "length", "tool_calls": "tool_calls", "content_filter": "filtered"}.get(ch["finish_reason"], "other")
    return Resp(msg.get("content") or "", calls, stop, j["usage"]["prompt_tokens"], j["usage"]["completion_tokens"], "openai")

def enc_anthropic(r):
    msgs = []
    for m in r.msgs:
        if m.role == "assistant":
            blocks = ([{"type": "text", "text": m.text}] if m.text else []) + [{"type": "tool_use", "id": c.id, "name": c.name, "input": c.args} for c in m.calls]
            msgs.append({"role": "assistant", "content": blocks})
        elif m.role == "tool":
            block = {"type": "tool_result", "tool_use_id": m.call_id, "content": m.text}
            if msgs and msgs[-1]["role"] == "user" and isinstance(msgs[-1]["content"], list): msgs[-1]["content"].append(block)   # results of parallel calls share one user turn
            else: msgs.append({"role": "user", "content": [block]})
        else: msgs.append({"role": "user", "content": m.text})
    body = {"model": "stand-in", "max_tokens": r.max_tokens, "system": r.system, "messages": msgs}      # max_tokens is required, the system prompt is top level
    if r.tools: body["tools"] = [{"name": t["name"], "description": t["description"], "input_schema": t["schema"]} for t in r.tools]
    return "/anthropic/v1/messages", body

def dec_anthropic(j):
    text = "".join(b["text"] for b in j["content"] if b["type"] == "text")
    calls = [Call(b["id"], b["name"], b["input"]) for b in j["content"] if b["type"] == "tool_use"]
    stop = {"end_turn": "end", "stop_sequence": "end", "max_tokens": "length", "tool_use": "tool_calls", "refusal": "filtered"}.get(j["stop_reason"], "other")
    return Resp(text, calls, stop, j["usage"]["input_tokens"], j["usage"]["output_tokens"], "anthropic")

def enc_gemini(r):
    contents = []
    for m in r.msgs:
        if m.role == "assistant":
            parts = ([{"text": m.text}] if m.text else []) + [{"functionCall": {"id": c.id, "name": c.name, "args": c.args}} for c in m.calls]
            contents.append({"role": "model", "parts": parts})
        elif m.role == "tool": contents.append({"role": "user", "parts": [{"functionResponse": {"id": m.call_id, "name": m.name, "response": {"result": m.text}}}]})
        else: contents.append({"role": "user", "parts": [{"text": m.text}]})
    body = {"contents": contents, "systemInstruction": {"parts": [{"text": r.system}]}, "generationConfig": {"maxOutputTokens": r.max_tokens}}
    if r.tools: body["tools"] = [{"functionDeclarations": [{"name": t["name"], "description": t["description"], "parameters": t["schema"]} for t in r.tools]}]
    return "/gemini/v1beta/models/stand-in:generateContent", body

def dec_gemini(j):
    cand = j["candidates"][0]; parts = cand["content"]["parts"]
    calls = [Call(p["functionCall"].get("id") or f"g-{i}", p["functionCall"]["name"], p["functionCall"].get("args", {})) for i, p in enumerate(parts) if "functionCall" in p]
    stop = "tool_calls" if calls else {"STOP": "end", "MAX_TOKENS": "length", "SAFETY": "filtered", "PROHIBITED_CONTENT": "filtered"}.get(cand["finishReason"], "other")
    u = j["usageMetadata"]
    return Resp("".join(p.get("text", "") for p in parts), calls, stop, u["promptTokenCount"], u["candidatesTokenCount"], "gemini")

ADAPTERS = {"openai": (enc_openai, dec_openai), "anthropic": (enc_anthropic, dec_anthropic), "gemini": (enc_gemini, dec_gemini)}

# ============ 3. a local stand-in that checks the rules each provider's API enforces on tool pairing ============
FAIL = {}                                       # provider -> HTTP status to inject, set by the demos below
HITS = {"openai": 0, "anthropic": 0, "gemini": 0}

def check(provider, b):
    if provider == "openai":
        seen = set()
        for m in b["messages"]:
            if m["role"] == "assistant": seen = {c["id"] for c in m.get("tool_calls", [])}
            if m["role"] == "tool" and m["tool_call_id"] not in seen: return "tool message answers a call that the previous assistant message did not make"
    if provider == "anthropic":
        if "max_tokens" not in b: return "max_tokens: field required"
        ids = set()
        for m in b["messages"]:
            if m["role"] == "system": return "use the top-level system parameter"
            if m["role"] == "assistant" and isinstance(m["content"], list): ids = {x["id"] for x in m["content"] if x["type"] == "tool_use"}
            if m["role"] == "user" and isinstance(m["content"], list):
                for x in m["content"]:
                    if x["type"] == "tool_result" and x["tool_use_id"] not in ids: return "tool_result must reference a tool_use block in the previous assistant message"
    if provider == "gemini":
        names = set()
        for c in b["contents"]:
            if c["role"] not in ("user", "model"): return "role must be user or model"
            for p in c["parts"]:
                if "functionCall" in p: names.add(p["functionCall"]["name"])
                if "functionResponse" in p and p["functionResponse"]["name"] not in names: return "functionResponse has no matching functionCall"
    return None

def last_is_tool_result(provider, b):
    if provider == "openai": return b["messages"][-1]["role"] == "tool"
    if provider == "anthropic": m = b["messages"][-1]; return isinstance(m["content"], list) and m["content"][0]["type"] == "tool_result"
    return "functionResponse" in b["contents"][-1]["parts"][0]

def first_text(provider, b):
    if provider == "openai": return next(m["content"] for m in b["messages"] if m["role"] == "user")
    if provider == "anthropic": m = next(m for m in b["messages"] if m["role"] == "user"); return m["content"] if isinstance(m["content"], str) else ""
    return b["contents"][0]["parts"][0].get("text", "")

class StandIn(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        b = json.loads(self.rfile.read(int(self.headers["content-length"])))
        provider = self.path.split("/")[1]; HITS[provider] += 1
        def reply(status, body):
            data = json.dumps(body).encode(); self.send_response(status); self.send_header("content-length", str(len(data))); self.end_headers(); self.wfile.write(data)
        if FAIL.get(provider): return reply(FAIL[provider], {"error": "stand-in: injected failure"})
        problem = check(provider, b)
        if problem: return reply(400, {"error": problem})
        want_tool = (not last_is_tool_result(provider, b)) and "weather" in first_text(provider, b)
        text, tin, tout = ("", 40, 12) if want_tool else ("It is 21 C in Pune.", 60, 9)           # token counts are made up
        if provider == "openai":
            msg = {"role": "assistant", "content": None if want_tool else text}
            if want_tool: msg["tool_calls"] = [{"id": "call_a1", "type": "function", "function": {"name": "get_weather", "arguments": json.dumps({"city": "Pune"})}}]
            return reply(200, {"object": "chat.completion", "choices": [{"index": 0, "message": msg, "finish_reason": "tool_calls" if want_tool else "stop"}], "usage": {"prompt_tokens": tin, "completion_tokens": tout, "total_tokens": tin + tout}})
        if provider == "anthropic":
            content = [{"type": "tool_use", "id": "toolu_b1", "name": "get_weather", "input": {"city": "Pune"}}] if want_tool else [{"type": "text", "text": text}]
            return reply(200, {"id": "msg_1", "type": "message", "role": "assistant", "content": content, "stop_reason": "tool_use" if want_tool else "end_turn", "usage": {"input_tokens": tin, "output_tokens": tout}})
        parts = [{"functionCall": {"name": "get_weather", "args": {"city": "Pune"}}}] if want_tool else [{"text": text}]
        return reply(200, {"candidates": [{"index": 0, "content": {"role": "model", "parts": parts}, "finishReason": "STOP"}], "usageMetadata": {"promptTokenCount": tin, "candidatesTokenCount": tout, "totalTokenCount": tin + tout}})

server = ThreadingHTTPServer(("127.0.0.1", 0), StandIn); threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{server.server_address[1]}"

# ============ 4. the gateway: one call, an ordered list of providers, a breaker per provider ============
class ProviderError(Exception): pass
class Gateway:
    def __init__(self, order, trip_after=2, cool_calls=4):
        self.order, self.fails, self.open_until, self.calls, self.trip_after, self.cool = order, {p: 0 for p in order}, {p: 0 for p in order}, 0, trip_after, cool_calls
    def post(self, provider, req):
        path, body = ADAPTERS[provider][0](req)
        r = urllib.request.Request(BASE + path, data=json.dumps(body).encode(), headers={"content-length": str(len(json.dumps(body)))})
        try:
            with urllib.request.urlopen(r) as resp: return ADAPTERS[provider][1](json.load(resp))
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 529): raise ProviderError(f"{provider} {e.code}")
            raise RuntimeError(f"{provider} rejected the request ({e.code}): {json.load(e)['error']}")      # a 400 is a bug in the request: do not fail over
    def complete(self, req):
        self.calls += 1; tried = []
        for p in self.order:
            if self.open_until[p] > self.calls: tried.append(f"{p}:skipped"); continue          # breaker open
            try:
                resp = self.post(p, req); self.fails[p] = 0; return resp, tried
            except ProviderError:
                self.fails[p] += 1; tried.append(f"{p}:fail")
                if self.fails[p] >= self.trip_after: self.open_until[p] = self.calls + self.cool; self.fails[p] = 0
        raise ProviderError("all providers failed: " + ", ".join(tried))

TOOLS = [{"name": "get_weather", "description": "Weather for a city", "schema": {"type": "object", "properties": {"city": {"type": "string"}}, "required": ["city"]}}]
ask = Msg("user", "What is the weather in Pune?")

# ---- demo A: the same conversation, three wire formats ----
history = [ask, Msg("assistant", calls=[Call("c1", "get_weather", {"city": "Pune"})]), Msg("tool", "21 C", call_id="c1", name="get_weather")]
req = Req("Be brief.", history, TOOLS, 200)
print("A. one canonical conversation (user, assistant tool call, tool result), as each provider wants it:")
for p in ADAPTERS:
    path, body = ADAPTERS[p][0](req)
    key = {"openai": "messages", "anthropic": "messages", "gemini": "contents"}[p]
    print(f"  {p:<10}{json.dumps(body[key][1:] if p == 'openai' else body[key], separators=(',', ':'))}")
print("  system prompt goes in:", {"openai": "messages[0], role system", "anthropic": "top-level system", "gemini": "systemInstruction"})

# ---- demo B: every provider answers the same first turn; the decoders agree ----
print("\nB. the same question to each provider, decoded to one shape:")
for p in ADAPTERS:
    resp = Gateway([p]).complete(Req("Be brief.", [ask], TOOLS, 200))[0]
    print(f"  {p:<10}stop={resp.stop:<11}calls={[(c.id, c.name, c.args) for c in resp.calls]} tokens in/out={resp.tokens_in}/{resp.tokens_out}")

# ---- demo C: failover in the middle of a tool loop ----
gw = Gateway(["openai", "anthropic", "gemini"])
first, tried = gw.complete(Req("Be brief.", [ask], TOOLS, 200))
history = [ask, Msg("assistant", calls=first.calls), Msg("tool", "21 C", call_id=first.calls[0].id, name=first.calls[0].name)]
FAIL["openai"] = 503
second, tried = gw.complete(Req("Be brief.", history, TOOLS, 200))
print(f"\nC. turn 1 answered by {first.provider} (call id {first.calls[0].id}); OpenAI then returns 503; turn 2 -> {second.provider}: {second.text!r}  path: {tried}")
naive_path, naive_body = enc_openai(Req("Be brief.", history, TOOLS, 200))                   # what a gateway that forwards the OpenAI-shaped history unchanged would send
naive = urllib.request.Request(BASE + "/anthropic/v1/messages", data=json.dumps(naive_body).encode(), headers={"content-length": str(len(json.dumps(naive_body)))})
try: urllib.request.urlopen(naive)
except urllib.error.HTTPError as e: print(f"   forwarding the OpenAI-shaped history unchanged to Anthropic: HTTP {e.code} {json.load(e)['error']}")
FAIL.clear()

# ---- demo D: a circuit breaker against a provider that is down for the first fourteen of twenty calls ----
for use_breaker in (False, True):
    gw = Gateway(["openai", "anthropic"], trip_after=2 if use_breaker else 10**9)
    for k in HITS: HITS[k] = 0
    FAIL["openai"] = 503; log = []
    for i in range(1, 21):
        if i == 15: FAIL.clear()                                                 # OpenAI recovers after call 14
        resp, tried = gw.complete(Req("Be brief.", [ask], TOOLS, 200)); log.append(resp.provider[0])
    print(f"D. {'with' if use_breaker else 'without'} breaker: served by {''.join(log)}  (o = openai, a = anthropic); requests that reached OpenAI: {HITS['openai']}, Anthropic: {HITS['anthropic']}")
    FAIL.clear()

# ---- demo E (only with --sdk): the real client libraries talk to the same stand-in, to show that the stand-in's replies parse as documented ----
import sys
if "--sdk" in sys.argv:
    import openai, anthropic
    from google import genai
    from google.genai import types
    o = openai.OpenAI(base_url=BASE + "/openai/v1", api_key="stand-in-not-a-key", max_retries=0)
    a = anthropic.Anthropic(base_url=BASE + "/anthropic", api_key="stand-in-not-a-key", max_retries=0)
    g = genai.Client(api_key="stand-in-not-a-key", http_options=types.HttpOptions(base_url=BASE + "/gemini"))
    print(f"\nE. real SDKs (openai {openai.__version__}, anthropic {anthropic.__version__}, google-genai {__import__('importlib.metadata').metadata.version('google-genai')}) against the stand-in")
    r = o.chat.completions.create(model="stand-in", messages=[{"role": "system", "content": "Be brief."}, {"role": "user", "content": "Hello"}], max_completion_tokens=50)
    print("  openai    ", repr(r.choices[0].message.content), r.choices[0].finish_reason, r.usage.prompt_tokens, r.usage.completion_tokens)
    r = a.messages.create(model="stand-in", max_tokens=50, system="Be brief.", messages=[{"role": "user", "content": "Hello"}])
    print("  anthropic ", repr(r.content[0].text), r.stop_reason, r.usage.input_tokens, r.usage.output_tokens)
    r = g.models.generate_content(model="stand-in", contents="Hello", config=types.GenerateContentConfig(system_instruction="Be brief.", max_output_tokens=50))
    print("  gemini    ", repr(r.text), r.candidates[0].finish_reason.name, r.usage_metadata.prompt_token_count, r.usage_metadata.candidates_token_count)
    r = o.chat.completions.create(model="stand-in", messages=[{"role": "user", "content": "What is the weather in Pune?"}], tools=[{"type": "function", "function": {"name": "get_weather", "description": "w", "parameters": TOOLS[0]["schema"]}}])
    c = r.choices[0].message.tool_calls[0]; print("  openai tool call   ", c.id, c.function.name, c.function.arguments, r.choices[0].finish_reason)
    r = a.messages.create(model="stand-in", max_tokens=50, messages=[{"role": "user", "content": "What is the weather in Pune?"}], tools=[{"name": "get_weather", "description": "w", "input_schema": TOOLS[0]["schema"]}])
    b = [x for x in r.content if x.type == "tool_use"][0]; print("  anthropic tool call", b.id, b.name, b.input, r.stop_reason)
```

**Output:**

```text
A. one canonical conversation (user, assistant tool call, tool result), as each provider wants it:
  openai    [{"role":"user","content":"What is the weather in Pune?"},{"role":"assistant","content":null,"tool_calls":[{"id":"c1","type":"function","function":{"name":"get_weather","arguments":"{\"city\": \"Pune\"}"}}]},{"role":"tool","tool_call_id":"c1","content":"21 C"}]
  anthropic [{"role":"user","content":"What is the weather in Pune?"},{"role":"assistant","content":[{"type":"tool_use","id":"c1","name":"get_weather","input":{"city":"Pune"}}]},{"role":"user","content":[{"type":"tool_result","tool_use_id":"c1","content":"21 C"}]}]
  gemini    [{"role":"user","parts":[{"text":"What is the weather in Pune?"}]},{"role":"model","parts":[{"functionCall":{"id":"c1","name":"get_weather","args":{"city":"Pune"}}}]},{"role":"user","parts":[{"functionResponse":{"id":"c1","name":"get_weather","response":{"result":"21 C"}}}]}]
  system prompt goes in: {'openai': 'messages[0], role system', 'anthropic': 'top-level system', 'gemini': 'systemInstruction'}

B. the same question to each provider, decoded to one shape:
  openai    stop=tool_calls calls=[('call_a1', 'get_weather', {'city': 'Pune'})] tokens in/out=40/12
  anthropic stop=tool_calls calls=[('toolu_b1', 'get_weather', {'city': 'Pune'})] tokens in/out=40/12
  gemini    stop=tool_calls calls=[('g-0', 'get_weather', {'city': 'Pune'})] tokens in/out=40/12

C. turn 1 answered by openai (call id call_a1); OpenAI then returns 503; turn 2 -> anthropic: 'It is 21 C in Pune.'  path: ['openai:fail']
   forwarding the OpenAI-shaped history unchanged to Anthropic: HTTP 400 max_tokens: field required
D. without breaker: served by aaaaaaaaaaaaaaoooooo  (o = openai, a = anthropic); requests that reached OpenAI: 20, Anthropic: 14
D. with breaker: served by aaaaaaaaaaaaaaaooooo  (o = openai, a = anthropic); requests that reached OpenAI: 11, Anthropic: 15
```

Reading the four demos. **A** prints the same three-turn conversation (a question, an assistant tool call, the tool's answer) in each wire format, and the differences are the lesson of Step 1. **B** sends the same question to each provider's path and decodes the replies to one shape: the stop reason becomes `tool_calls`, the call has an id, a name and arguments, and the token counts are the same field names. For Gemini, the call has no id in the reply, so the decoder invents one (`g-0`); the page says the id is optional on both `functionCall` and `functionResponse`, which is why the encoder sends the canonical id and the tool name together. **C** is the failover in the middle of a tool loop: turn 1 was answered by OpenAI with the call id `call_a1`; OpenAI then returns 503; turn 2 carries the history in canonical form, the Anthropic adapter writes the earlier call as a `tool_use` block with that id and the result as a `tool_result` that refers to it, and the stand-in accepts it. The last line of C is a gateway that forwards the OpenAI-shaped history unchanged to Anthropic: HTTP 400. That one is the simplest wrong gateway, and it fails on the first request, not only in tool loops. **D** is the breaker: with the primary down for the first 14 of 20 calls, **without a breaker all 20 calls reached the dead provider** (each one a wasted round trip before the fallback), and **with one only 11 did**, at the price of one extra call to the fallback after the primary had recovered (15 against 14). The cool-off is a trade-off: longer saves more wasted calls and slows the return to the cheaper or preferred provider.

---

## 5. Practical CLI Workflows: Wire Shapes, Real SDKs, Latency and a Router Measurement

These ran on 2026-12-26 with Python 3.12 (standard library for the gateway; `openai` 3.76.1, `anthropic` 2.25.0 and `google-genai` 3.12.0 for Step 5). The stand-in is local; the SDKs are pointed at it with `base_url`, and the key string is a dummy that no server checks.

### Step 1: what the three reference pages say

| | OpenAI Chat Completions | Anthropic Messages | Gemini `generateContent` |
|---|---|---|---|
| Required request fields | `model`, `messages` | `model`, `max_tokens`, `messages` | `contents` (the page's request-body section was not in what I read; see the note below) |
| System prompt | a message with role `developer` (current reasoning models) or `system` (older models) | top-level `system` string or text blocks; a `system` role in `messages` exists in the schema but the page says to use the parameter | `systemInstruction`, a content object (text only) |
| Roles | `developer`, `system`, `user`, `assistant`, `tool` | `user`, `assistant`, alternating; consecutive turns of the same role are merged | `user`, `model` |
| Output cap | `max_completion_tokens` (includes reasoning tokens); `max_tokens` deprecated | `max_tokens`, required | `generationConfig.maxOutputTokens` |
| Tool call | assistant `tool_calls[]`: `id`, `type: function`, `function.name`, `function.arguments` as a **JSON string** | assistant content block `tool_use`: `id`, `name`, `input` as an **object** | part `functionCall`: `name`, `args` as an object, `id` optional |
| Tool result | message role `tool` with `tool_call_id` | content block `tool_result` with `tool_use_id`, inside a **user** message | part `functionResponse`: `name`, `response` object, `id` optional |
| Stop reason field and values | `finish_reason`: `stop`, `length`, `tool_calls`, `content_filter` (`function_call` deprecated) | `stop_reason`: `end_turn`, `max_tokens`, `stop_sequence`, `tool_use`, `pause_turn`, `refusal`, `model_context_window_exceeded`, and others | `finishReason`: `STOP`, `MAX_TOKENS`, `SAFETY`, `RECITATION`, `OTHER`, `MALFORMED_FUNCTION_CALL`, and many more |
| Usage | `usage.prompt_tokens`, `completion_tokens`, `total_tokens` | `usage.input_tokens`, `output_tokens` | `usageMetadata.promptTokenCount`, `candidatesTokenCount`, `totalTokenCount` |

Five of these decide whether a conversation survives a switch. **System prompt placement** and **the required `max_tokens`** break the first request. **Arguments as a JSON string against an object** breaks decoding: the OpenAI page warns that the model "does not always generate valid JSON", so the decoder must parse defensively (the program's decoder would raise on invalid arguments, which a production gateway should turn into a retry or an error). **Where the tool result lives** (its own `tool` message, a block inside a user turn, or a part with a name) is the pairing problem that Demo C exercises. **Stop reasons** differ in vocabulary and in size: Gemini lists more than 20 finish reasons and Anthropic has a `refusal` value whose page suggests retrying "on a fallback model", so a canonical `stop` must be small (`end`, `length`, `tool_calls`, `filtered`, `other`) and the original value kept for logging. Usage fields have different names but the same meaning; Gemini's `usageMetadata` also reports separate counts for cached content and for "thoughts", which is where a cost model has to look (Lesson 16).

One caveat on the table: the Gemini reference page I fetched described the response in full and the request body only through field descriptions (its own request-body section was not included in the text I read), so the Gemini request column is the least verified. The stand-in's check for Gemini is correspondingly weak, and the real `google-genai` client's request was accepted by it in Step 5, which is evidence that the field names are right and not a guarantee about every parameter.

### Step 2: the three wire formats for one conversation

The canonical history of Demo A (user question, assistant tool call with id `c1`, tool result `21 C`) as the adapters encode it. Tool declarations are left out to keep them short.

```json
{
  "model": "stand-in",
  "messages": [
    {
      "role": "system",
      "content": "Be brief."
    },
    {
      "role": "user",
      "content": "What is the weather in Pune?"
    },
    {
      "role": "assistant",
      "content": null,
      "tool_calls": [
        {
          "id": "c1",
          "type": "function",
          "function": {
            "name": "get_weather",
            "arguments": "{\"city\": \"Pune\"}"
          }
        }
      ]
    },
    {
      "role": "tool",
      "tool_call_id": "c1",
      "content": "21 C"
    }
  ],
  "max_completion_tokens": 200
}
```

The OpenAI form (sent to `/openai/v1/chat/completions` on the stand-in; real path `/v1/chat/completions`): the system prompt is the first message, the arguments are a string, and the result is its own `tool` message.

```json
{
  "model": "stand-in",
  "max_tokens": 200,
  "system": "Be brief.",
  "messages": [
    {
      "role": "user",
      "content": "What is the weather in Pune?"
    },
    {
      "role": "assistant",
      "content": [
        {
          "type": "tool_use",
          "id": "c1",
          "name": "get_weather",
          "input": {
            "city": "Pune"
          }
        }
      ]
    },
    {
      "role": "user",
      "content": [
        {
          "type": "tool_result",
          "tool_use_id": "c1",
          "content": "21 C"
        }
      ]
    }
  ]
}
```

The Anthropic form: `max_tokens` and `system` at the top level, the call as a block with an object `input`, and the result as a block in a **user** turn.

```json
{
  "contents": [
    {
      "role": "user",
      "parts": [
        {
          "text": "What is the weather in Pune?"
        }
      ]
    },
    {
      "role": "model",
      "parts": [
        {
          "functionCall": {
            "id": "c1",
            "name": "get_weather",
            "args": {
              "city": "Pune"
            }
          }
        }
      ]
    },
    {
      "role": "user",
      "parts": [
        {
          "functionResponse": {
            "id": "c1",
            "name": "get_weather",
            "response": {
              "result": "21 C"
            }
          }
        }
      ]
    }
  ],
  "systemInstruction": {
    "parts": [
      {
        "text": "Be brief."
      }
    ]
  },
  "generationConfig": {
    "maxOutputTokens": 200
  }
}
```

The Gemini form: roles `user` and `model`, the call and its result as parts, and the system prompt and the cap in their own keys.

### Step 3: the same conversation from a shell

The gateway file runs from the command line, with the real client libraries added by a flag:

```bash
python gateway.py          # demos A to D, standard library only (what the Run button does)
python gateway.py --sdk    # adds demo E, with the real client libraries pointed at the stand-in
```

**Output of demo E (the part that `--sdk` adds):**

```text
E. real SDKs (openai 3.76.1, anthropic 2.25.0, google-genai 3.12.0) against the stand-in
  openai     'It is 21 C in Pune.' stop 60 9
  anthropic  'It is 21 C in Pune.' end_turn 60 9
  gemini     'It is 21 C in Pune.' STOP 60 9
  openai tool call    call_a1 get_weather {"city": "Pune"} tool_calls
  anthropic tool call toolu_b1 get_weather {'city': 'Pune'} tool_use
```

With the flag the program also calls the stand-in through the real `openai`, `anthropic` and `google-genai` clients, which parse the stand-in's replies into their own response objects: the text, the stop reason (`stop`, `end_turn`, `STOP`) and the usage counts (60 and 9, made up by the stand-in) come out as the pages describe, and the tool call arrives as `get_weather` with an id and arguments (a JSON string on the OpenAI client, a dict on the Anthropic one; I did not send a tool call through the Gemini client). This validates **the stand-in's shapes against the SDKs' parsers**. It does not validate the provider: where a provider differs from its documentation, only a call to the provider shows it, and Lesson 18's acceptance tests are the place for that.

### Step 4: timeouts, fallback and hedging

Failover has a latency cost that the breaker of Demo D does not touch: if the primary *hangs*, the user waits for the whole timeout before the fallback is tried. The program simulates 100,000 requests with a made-up latency model (median 1.2 s, 3% of primary calls never return) under three policies.

```python
import random, math

# A made-up latency model: seconds to answer ~ lognormal with median 1.2 s; 3% of calls to the primary hang (no answer before any timeout).
rng = random.Random(5)
def latency(hang): return math.inf if hang else rng.lognormvariate(math.log(1.2), 0.5)
N, HANG = 100_000, 0.03

def simulate(policy):
    times, sent = [], 0
    for _ in range(N):
        a = latency(rng.random() < HANG)               # the primary's answer time
        b = latency(False)                             # the secondary, assumed healthy
        if policy == "primary only, 30 s timeout":
            sent += 1; t = a if a <= 30 else None            # a hang is an error after 30 s
        elif policy == "fall back after 5 s":
            sent += 1
            if a <= 5: t = a
            else: sent += 1; t = 5 + b
        elif policy == "hedge after 2 s":
            sent += 1
            if a <= 2: t = a
            else: sent += 1; t = min(a, 2 + b)         # the secondary is asked at 2 s; whichever answers first wins
        times.append(t)
    ok = sum(t is not None for t in times) / N
    done = sorted(30.0 if t is None else t for t in times)         # the user waited 30 s before the error, so count that wait
    return ok, done[N // 2], done[int(N * 0.99)], sent / N

print(f"{N:,} requests, {HANG:.0%} of primary calls hang. Latencies are made up (median 1.2 s).")
print(f"{'policy':<28}{'answered':>10}{'median':>9}{'p99 (waits, errors included)':>31}{'requests sent per request':>27}")
for policy in ("primary only, 30 s timeout", "fall back after 5 s", "hedge after 2 s"):
    ok, p50, p99, sent = simulate(policy)
    print(f"{policy:<28}{ok:>10.1%}{p50:>8.2f}s{p99:>30.2f}s{sent:>27.3f}")
```

**Output:**

```text
100,000 requests, 3% of primary calls hang. Latencies are made up (median 1.2 s).
policy                        answered   median   p99 (waits, errors included)  requests sent per request
primary only, 30 s timeout       96.9%    1.23s                         30.00s                      1.000
fall back after 5 s             100.0%    1.22s                          6.52s                      1.032
hedge after 2 s                 100.0%    1.22s                          3.69s                      1.179
```

With only the primary and a 30-second timeout, 3.1% of requests fail, and since those users waited 30 seconds for the error, the 99th percentile is 30.00 s. **Falling back after 5 seconds** answers everything, and the 99th percentile becomes 6.52 s: the 3% that hang pay 5 s plus the fallback's time. **Hedging after 2 seconds**, which asks the fallback while the primary is still pending and takes whichever returns first, answers everything and brings the 99th percentile to 3.69 s, at the price of **1.179 requests per request** (17.9% extra, because about 18% of primary calls take longer than 2 s in this model). The choice is a cost against a tail: hedging is the right tool when the tail matters and the extra calls are cheap, and an expensive model makes the 17.9% a real number on the bill. The latency distribution is invented; measure yours before choosing the delay.

### Step 5: how much of the possible gain does a simple router capture?

The question for any router is whether the signal it routes on predicts where the cheaper model fails. This program uses the 872 labelled reviews and the two models of Lesson 14: a 67M DistilBERT (the cheap model, 0.911) and Qwen2.5-0.5B-Instruct zero-shot (the expensive one, 0.920). It computes the **oracle** (always the model that is right; no router can beat it), accuracy by review length, and the accuracy of four ways of sending 25% and 50% of the reviews to the large model.

```python
import json, random

rows = {r["idx"]: r for r in map(json.loads, open("sst2_val.jsonl", encoding="utf8"))}
small = {r["idx"]: r for r in json.load(open("sst2_distilbert.json"))}      # DistilBERT fine-tuned on SST-2 (Lesson 14)
large = {r["idx"]: r for r in json.load(open("sst2_qwen05.json"))}          # Qwen2.5-0.5B-Instruct zero-shot (Lesson 14)
ids = sorted(rows)
ok = lambda m, i: (m[i]["p_pos"] > 0.5) == bool(m[i]["label"])
words = {i: len(rows[i]["sentence"].split()) for i in ids}
conf = {i: max(small[i]["p_pos"], 1 - small[i]["p_pos"]) for i in ids}      # the small model's confidence in its own answer

n = len(ids)
print(f"{n} reviews. small alone {sum(ok(small, i) for i in ids) / n:.3f}, large alone {sum(ok(large, i) for i in ids) / n:.3f}")
both_wrong = sum(not ok(small, i) and not ok(large, i) for i in ids)
print(f"oracle (always pick whichever model is right): {1 - both_wrong / n:.3f}   <- no router can beat this; {both_wrong} reviews are wrong for both")

# does the small model fail more on long reviews?
by_len = sorted(ids, key=lambda i: words[i])
print("\naccuracy by length quartile of the review (words):")
for q in range(4):
    chunk = by_len[q * n // 4:(q + 1) * n // 4]
    print(f"  words {words[chunk[0]]:>2}-{words[chunk[-1]]:>2}: small {sum(ok(small, i) for i in chunk) / len(chunk):.3f}  large {sum(ok(large, i) for i in chunk) / len(chunk):.3f}")

def accuracy(escalate):                        # escalate: the set of reviews sent to the large model
    return sum(ok(large, i) if i in escalate else ok(small, i) for i in ids) / n

print(f"\n{'send to the large model':<28}{'share':>7}{'accuracy':>10}")
for share in (0.25, 0.5):
    k = int(share * n)
    routers = {
        "the longest reviews": set(by_len[-k:]),
        "the shortest reviews": set(by_len[:k]),
        "least confident small answers": set(sorted(ids, key=lambda i: conf[i])[:k]),
        "random (mean of 200 draws)": None,
    }
    for name, esc in routers.items():
        if esc is None:
            acc = sum(accuracy(set(random.Random(s).sample(ids, k))) for s in range(200)) / 200
        else: acc = accuracy(esc)
        print(f"{name:<28}{share:>7.0%}{acc:>10.3f}")
```

**Output:**

```text
872 reviews. small alone 0.911, large alone 0.920
oracle (always pick whichever model is right): 0.964   <- no router can beat this; 31 reviews are wrong for both

accuracy by length quartile of the review (words):
  words  2-13: small 0.931  large 0.908
  words 13-19: small 0.894  large 0.904
  words 19-26: small 0.913  large 0.927
  words 26-47: small 0.904  large 0.940

send to the large model       share  accuracy
the longest reviews             25%     0.920
the shortest reviews            25%     0.905
least confident small answers    25%     0.932
random (mean of 200 draws)      25%     0.913
the longest reviews             50%     0.923
the shortest reviews            50%     0.907
least confident small answers    50%     0.930
random (mean of 200 draws)      50%     0.916
```

**The headroom is real:** the oracle reaches 0.964 against 0.920 for the better model alone, and 31 reviews are wrong for both, so even a perfect router is capped. **Length is a weak signal:** the small model does better on the shortest quartile (0.931 against 0.908) and the large one better on the longest (0.940 against 0.904), but sending the longest 25% to the large model gives 0.920, about what the large model alone scores, and sending the shortest gives 0.905, below random (0.913). **The small model's own confidence is the best signal here:** sending the 25% least confident answers to the large model scores **0.932**, above either model alone, and 50% gives 0.930. Two cautions. The differences between routers are one to two points on 872 reviews, and the standard error of one accuracy is about 0.9 points, so the ordering confidence, length, random is suggestive and not established; a paired test (Lesson 15, Step 5) would say more. And the share sent upward was chosen after looking at the data, so the 0.932 is optimistic: set it on one half and report it on the other, as Lesson 14 did.

---

## 6. Going Deeper: What an Abstraction Hides and What It Must Not

**Lowest common denominator or pass-through.** A canonical form that contains only what every provider supports loses features (caching controls, reasoning settings, built-in tools, structured-output modes); one that exposes everything is no abstraction. The practical shape is a small canonical core plus an `extra` field per provider that is passed to that adapter only, with a clear rule that code using `extra` is not portable. The gateway should log which fields were dropped when it translated.

**Streaming and errors.** This lesson's gateway is not streaming. A streamed answer that fails half way cannot be switched to another provider without restarting, because the client has already shown text. Decide per feature: stream and accept that failover happens before the first token, or buffer and gain failover. Errors have the same problem as stop reasons: map each provider's errors to a small set (retry later, stop for money, fix the request, provider fault), as Lesson 16 does, and keep the original body in the log.

**Counting tokens.** Providers count differently (Lesson 16 quotes a tokenizer that produces about 30 percent more tokens for the same text than an older one), so a gateway that budgets in tokens should use the usage the provider returns and not its own estimate, and should keep the model name beside every count.

**Consistency of behaviour.** Two models given the same prompt do not behave the same: instruction following, formatting and refusals differ. A fallback is therefore a different product for that request, and you should test the fallback path with the same evaluations as the primary (the evaluation lessons of this course cover harnesses), including the tool loop of Demo C. A router that sends easy traffic to a cheaper model needs the measurement of Step 5 on your own data, with a held-out half.

**Where gateways exist as products and libraries.** Open-source libraries and hosted services offer this layer. I did not open their documentation for this lesson and make no claim about any of them; the programs above are small enough to read in one sitting, which is a good reason to understand them before adopting one.

**Data policy belongs in the router.** A privacy or residency rule is a filter (Section 3), applied before cost, with a refusal as the fallback. Keep the rule in one place, test it with a request that has no eligible model, and log the decision with the reason.

---

## 7. Hands-On Lab: Adapt, Fail Over, Route

**Goal.** By the end you will have added a provider shape to the gateway and tested it, switched providers in the middle of a tool loop, chosen a timeout policy from a simulation, and measured a router against an oracle.

**Setup.** Python 3.10 or newer; `pip install openai anthropic google-genai` only for the `--sdk` step. The programs of Sections 3 to 5 are the lab. No key and no network are needed.

### Step 1: run the gateway

Run `gateway.py` and read demos A to D. Which provider requires `max_tokens`, and where in the output do you see the system prompt move?

### Step 2: break an adapter on purpose

In `enc_anthropic`, change `"tool_use_id": m.call_id` to `"tool_use_id": "x"`. **Predict** which demo fails, with what status, and who detects it.

<details>
<summary>Answer</summary>

Demo C (and any call whose history has a tool result) fails at the Anthropic leg: the stand-in checks that each `tool_result` refers to a `tool_use` in the previous assistant turn and answers HTTP 400 with "tool_result must reference a tool_use block in the previous assistant message". The gateway does not fail over on a 400, so the exception is raised to the caller, which is what you want: a malformed request should be fixed, not hidden by switching provider. Demos A, B and D do not include a tool result sent to Anthropic, so they still pass, which shows why the adapter needs its own test with a tool loop and not only a single-turn call.
</details>

### Step 3: add a provider

Add a fourth adapter for a provider shape you use (for example a local server that speaks the OpenAI Chat Completions format at another URL: only the path and the model name change). Add it to `ADAPTERS`, and write down which of the Step 1 table's rows it shares with an existing one.

### Step 4: choose a timeout

In `hedge.py`, change `HANG` to 0.10 and the hedge delay from 2 to 3 seconds. Which policy has the best 99th percentile now, and what does it cost in extra requests?

### Step 5: your router

Replace the two result files of `router_eval.py` with a labelled set from your own task (a cheap model and an expensive model, each run once) and report the oracle, each model alone and the best signal you can find. Use half the data to choose the share and report on the other half.

### Stretch

Make the gateway keep a breaker that half-opens: after the cool-off, send one probe request and close the breaker only if it succeeds. Measure how many calls the dead provider sees in Demo D. No solution is given.

### What you should have noticed

The three APIs differ in ways that break requests and in ways that break conversations, and the second kind only shows in a tool loop. A 400 should not fail over. A breaker saves wasted calls and delays recovery. Latency tails come from hangs, and hedging buys them down for a price per request. A router is only as good as the signal it routes on, which has to be measured against the oracle.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Failover works in tests and breaks in production on conversations that use tools.</b></summary>

**Situation.** Single-turn requests fail over cleanly, but conversations that were using tools return 400 errors from the second provider.

**Question.** What do you check?

**Answer.** The pairing of tool calls and results after translation (Demo C). Store the history in canonical form, with the call ids and the tool names, and encode it afresh for whichever provider is called; never store a provider's raw messages as the history. Then write a test that runs a tool loop, kills the first provider after the call is made, and requires the second to accept the continuation, for every ordered pair of providers you support. Also check what the id looks like where the provider invents none (Gemini's is optional) and that the decoder generates a stable one.
</details>

<details>
<summary><b>Checkpoint 2: Every request is slow while the primary provider is down, even though the fallback works.</b></summary>

**Situation.** During a primary outage the service stays up, but each request takes several seconds longer than usual.

**Question.** What do you check?

**Answer.** Whether each request still tries the dead provider first and waits for its timeout (Demo D, Step 4). Add a circuit breaker so that after a few failures the gateway skips the primary for a while, shorten the primary's timeout to a multiple of its normal tail latency, and consider hedging for the requests that need a bounded tail. Check the breaker's recovery: a cool-off that is too long keeps traffic on the fallback after the primary is healthy, and one that is too short asks the dead provider again too soon.
</details>

<details>
<summary><b>Checkpoint 3: The cheaper-model route saved money, and users report worse answers on some requests.</b></summary>

**Situation.** A router sends a third of the traffic to a cheap model, the bill falls, and a support queue fills with complaints about a certain kind of request.

**Question.** What do you check?

**Answer.** Whether the signal predicts failures of the cheap model (Step 5): compute the oracle and each model's accuracy on a labelled sample, by the feature you route on, and compare the router with a random split of the same size. Slice by request type, since an average hides a category on which the cheap model is poor. If the signal is weak, change it (the cheap model's own confidence worked best in Step 5) or route fewer requests, and keep a held-out set to report the effect, since the share was chosen on the data you looked at.
</details>

---

## Key takeaways

- **What must an adapter hide?** Where the system prompt goes, whether `max_tokens` is required, how roles alternate, the form of tool arguments (a JSON string at OpenAI, an object at Anthropic and Gemini), where the tool result lives and the names of stop reasons and usage fields.
- **What breaks a conversation and not a request?** Tool-call pairing: a result must refer to a call in the previous assistant turn, so store the history in canonical form with call ids and re-encode it for each provider; in Demo C the switch from OpenAI to Anthropic mid-loop worked and the unchanged OpenAI-shaped history returned HTTP 400.
- **Should a 400 fail over?** No: it means the request is wrong, and another provider would hide a bug; fail over on 429 and 5xx only, and stop on spend limits as in Lesson 16.
- **What does a circuit breaker buy?** Fewer wasted calls: with the primary down for 14 of 20 calls, 11 requests reached it with a breaker against 20 without, at the cost of one extra fallback call after it recovered.
- **What does hedging cost?** Requests: asking the fallback after 2 s cut the 99th percentile from 6.52 s (fallback after 5 s) to 3.69 s at 1.179 requests per request, and a single provider with a 30 s timeout failed 3.1% and had a 30 s tail.
- **What comes before cost in a router?** Hard constraints (context, tools, tier, privacy), applied as filters; the private 30,000-token note had no eligible model and the router refused.
- **How do you know a router works?** Compare it with the oracle and a random split on labelled data: the oracle was 0.964, the better model alone 0.920, and sending the 25% least confident answers upward gave 0.932 against 0.913 for a random 25%.
- **What does a stand-in prove?** That your adapters match the shapes you read and that the SDK parsers accept them, not that the provider behaves as documented; test the real provider in an acceptance run with your own key and a spend cap.

## Glossary: terms in one line

- **canonical form**: the provider-independent request and response types an application uses.
- **adapter**: an encoder and a decoder that translate between the canonical form and one provider's wire format.
- **gateway**: the layer that picks a provider, retries, fails over and accounts for tokens.
- **failover**: sending a request to another provider because the first failed with a transient error.
- **circuit breaker**: a switch that stops calling a failing provider for a cool-off period.
- **hedged request**: a second request sent while the first is still pending, taking whichever answers first.
- **tool-call pairing**: the rule that a tool result must refer to a tool call in the preceding assistant turn.
- **constraint filter**: a rule that removes models from consideration before cost is compared.
- **oracle router**: the hypothetical router that always picks the model that is right, an upper bound.
- **stop reason**: the field that says why generation ended, with a different vocabulary per provider.

---

## Further Reading & Sources

Pages opened through WebFetch for this lesson (2026-12-26). The Messages API page was cut off before its response schema, so the Anthropic response fields come from the stop-reasons page.

- [Anthropic: Messages API reference](https://platform.claude.com/docs/en/api/messages) - required fields, the top-level `system`, content blocks, `tool_use` and `tool_result`.
- [Anthropic: Handling stop reasons](https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons) - the `stop_reason` values and the response JSON shape.
- [OpenAI: Chat Completions, create](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) - roles, `tool_calls`, `tool_call_id`, `finish_reason`, `usage`, `max_completion_tokens`.
- [Gemini API: generateContent reference](https://aistudio.google.com/api-reference/generate-content) - `contents`, `systemInstruction`, `finishReason` values, `usageMetadata`, `functionCall` and `functionResponse`.
- [Lesson 14: Small Language Models](../14-small-language-models/README.md) - the two result files used in Step 5.
- [Lesson 16: Pricing, Rate Limits and Quotas](../16-pricing-rate-limits-and-quotas/README.md) - the error classification and retry policy that the gateway builds on.

---

## Next

Continue to **[18-capstone-project](../18-capstone-project/README.md)** to build a multi-provider gateway of your own with a specification, tests and an acceptance script.
