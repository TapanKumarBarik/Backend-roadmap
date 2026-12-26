# Capstone Project: A Multi-Provider AI Gateway

> **Difficulty**: Advanced | **Estimated Time**: 120m reading and running, plus 4 to 8 hours to build | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of a Gateway Capstone:**
> **Write the specification as tests before you write the gateway, make the tests fail on an empty starter, and let an acceptance script with an exit code decide whether you are done.** A gateway is a set of promises (never spend past the cap, never retry a spend limit, never send private text to a hosted model, never lose a tool call across a switch of provider), and a promise nobody tests is a hope. This capstone gives you a local stand-in for three provider shapes with scripted failures, a starter that fails every test, thirteen tests that each name the requirement they enforce, a reference implementation, a mutation check that shows the tests catch real bugs, and an acceptance gate that runs a simulated day with an outage and a spend event.

---

This capstone puts Lessons 12 to 17 together. Lesson 14 gave you the cascade and the small model, Lesson 15 the idea of a budget in bytes, Lesson 16 the retry policy and the budget guard, and Lesson 17 the adapters and the router; here you build the gateway that applies them, in the same standard-library Python, against the same kind of local stand-in. Nothing here calls a provider or needs a key, and the stand-in's token counts and prices are made up. What the capstone **cannot** tell you is how the real providers behave: it checks that your gateway keeps its promises against the documented shapes, and the last section says what to run before it meets production traffic.

## 1. The question this capstone answers

You have read how three provider APIs differ, how a 429 must be classified, how a budget can be reserved and how a circuit breaker saves calls. Can you assemble these into one component whose behaviour you can state precisely, test mechanically and defend in review? Which of its promises are about money, which about privacy, which about availability, and which tests would catch you if you broke each? What should the gateway do when two promises conflict (the cheapest provider is also the one that is down), and how do you show a reviewer that your tests would notice if you broke a rule?

---

## 2. Visual Mental Models

### The path of one call through the gateway

```mermaid
flowchart TD
    R["Request, with a privacy flag and a minimum tier"] --> F["Filter: private means local only, tier at least the minimum"]
    F --> B["Budget: reserve the worst case, degrade past the soft limit, refuse past the cap"]
    B --> T["Try the entries in order, skipping any whose breaker is open"]
    T --> S["Settle the real cost, write one ledger row, release the reservation"]
```

The order is the specification. Filtering comes before the budget because a request that may not go to a provider must not reserve money on it, and the budget comes before any network call because a refusal after the call has already been paid for is not a refusal. Settling comes last and runs even when the call fails, so a failed call never leaves a reservation behind.

### The evidence chain: from a rule to an exit code

```mermaid
flowchart TD
    S["Specification: rules R1 to R8"] --> U["Unit tests, one per rule"]
    U --> M["Mutants: do the tests catch eight broken variants?"]
    M --> A["Acceptance: a simulated day and invariants"]
    A --> X["Exit code and report.json"]
```

Each step checks the one before it. The unit tests check the gateway against the rules, the mutants check the unit tests against bugs, and the acceptance run checks the whole against a day that no single test describes. If you change a rule, you change a test first; if a mutant survives, the suite has a hole.

---

## 3. Worked Example: What the Specification Says, and How to Grade It

> [!NOTE]
> **A constructed scenario, not a real incident.** The entries, prices, failures and the day of traffic are made up so that every number in this lesson can be reproduced from the files below.

**The gateway has three entries**, in order of preference: `a` (OpenAI shape, tier 2), `b` (Anthropic shape, tier 2) and `c` (Gemini shape, tier 1, a tenth of the price), plus, in some tests, a local entry that is free and private. Prices are made up. The stand-in answers on one path prefix per entry, counts the requests it receives and plays a script of failures per prefix: `503`, a rate limit with `retry-after-ms`, a spend-limit 429 with no wait header, and a 400.

**The rules.** Each is one test or more in `test_gateway.py`:

| Rule | Statement | Where it comes from |
|---|---|---|
| R1 | A private request may only go to a local entry; if there is none, refuse before any call (`PrivacyRefused`). | Lesson 17, constraints before cost |
| R2 | Before a call, reserve its worst case (estimated input at the entry's price plus `max_tokens` at its output price). Past the soft limit use the cheapest entry; past the cap refuse with `BudgetExceeded` and make no call. | Lesson 16, the budget guard |
| R3 | On a rate limit or a 5xx, retry the same entry up to `max_attempts` requests in total, waiting the server's `retry-after-ms` when given and a short jitter otherwise. | Lesson 16, the policy |
| R4 | On a spend or credit code, make no retry: open the entry's breaker at once and go to the next entry. | Lesson 16, Steps 2 and 3 |
| R5 | On a 400, raise `BadRequest` and do not fail over. | Lesson 17, Demo C |
| R6 | A conversation with a tool call made on one entry must continue on another: history is canonical and re-encoded. | Lesson 17 |
| R7 | After `trip_after` consecutive failed calls an entry is skipped for the next `cool_calls` calls and then tried again. | Lesson 17, Demo D |
| R8 | Every served call writes one ledger row (entry, requests, tokens, USD, degraded), the rows sum to the spend, and when every entry fails the call raises `AllProvidersFailed`. | Lesson 16 |

**The acceptance gate** adds six checks on a simulated day of 300 requests in which entry `a` returns 503 for requests 100 to 199 and hits a spend limit at request 250: the tests pass (A1), spend stays under the cap (A2), the ledger adds up (A3), no call makes more than `entries x max_attempts` HTTP requests (A4), the breaker reduces the requests that reach the failing entry (A5), and every request is either served or accounted for as an error (A6).

**A grading rubric** for a submission, 100 points. Tests: 40 (3 for each of the 13 tests, 1 spare). Acceptance run exits 0 and `report.json` is attached: 15. Mutation check: your own tests catch at least 7 of the 8 mutants, with the surviving one explained: 15. A one-page note stating which rules you chose to interpret in a way the specification leaves open, what you did not test, and what you would run against the real providers before launch: 20. Code that a reviewer can read in one sitting: 10. A submission that passes all tests but whose note claims behaviour that no test checks loses points in the note, not in the tests.

---

## 4. Runnable Python Example: The Kit, the Starter, the Tests, the Reference, the Mutants, the Gate

Six files, standard library only. Save them in one folder; the tests and the gate import `kit.py`, so the Run button works for `kit.py` alone and the rest run from a shell (Section 5).

### File 1: `kit.py`, the canonical types, three adapters and the stand-in

It contains what Lesson 17 built, with two changes: each encoder takes a path prefix, so that one stand-in server can play several providers, and the stand-in can **play a script** (`SCRIPT["pa"] = ["503", "rate"]` means the first request to `pa` fails with 503, the second with a rate limit, and later ones succeed). Run directly, it self-tests.

```python
"""kit.py: canonical types, three adapters and a local stand-in with scripted failures. Standard library only. Run it to self-test."""
import json, threading, urllib.request, urllib.error
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# ---------- canonical form ----------
@dataclass
class Call: id: str; name: str; args: dict
@dataclass
class Msg:
    role: str; text: str = ""; calls: list = field(default_factory=list); call_id: str = ""; name: str = ""
@dataclass
class Req: system: str; msgs: list; tools: list; max_tokens: int
@dataclass
class Resp: text: str; calls: list; stop: str; tokens_in: int; tokens_out: int

@dataclass(frozen=True)
class Entry:
    """One place a request can go: a provider shape, a path prefix on the stand-in, made-up prices (USD per million tokens), a quality tier."""
    name: str; kind: str; prefix: str; price_in: float; price_out: float; tier: int = 1; local: bool = False

# ---------- the errors a gateway raises ----------
class GatewayError(Exception): pass
class PrivacyRefused(GatewayError): pass          # a private request and no local entry is eligible
class BudgetExceeded(GatewayError): pass          # no entry fits under the monthly cap
class BadRequest(GatewayError): pass              # the provider said 400: a bug in the request, so no failover
class AllProvidersFailed(GatewayError): pass      # every eligible entry failed or was skipped

# ---------- adapters (the shapes of Lesson 17); each encoder returns (path, body) ----------
def enc(kind, prefix, r):
    if kind == "openai":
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
        return f"/{prefix}/v1/chat/completions", body
    if kind == "anthropic":
        msgs = []
        for m in r.msgs:
            if m.role == "assistant":
                msgs.append({"role": "assistant", "content": ([{"type": "text", "text": m.text}] if m.text else []) + [{"type": "tool_use", "id": c.id, "name": c.name, "input": c.args} for c in m.calls]})
            elif m.role == "tool":
                block = {"type": "tool_result", "tool_use_id": m.call_id, "content": m.text}
                if msgs and msgs[-1]["role"] == "user" and isinstance(msgs[-1]["content"], list): msgs[-1]["content"].append(block)
                else: msgs.append({"role": "user", "content": [block]})
            else: msgs.append({"role": "user", "content": m.text})
        body = {"model": "stand-in", "max_tokens": r.max_tokens, "system": r.system, "messages": msgs}
        if r.tools: body["tools"] = [{"name": t["name"], "description": t["description"], "input_schema": t["schema"]} for t in r.tools]
        return f"/{prefix}/v1/messages", body
    contents = []
    for m in r.msgs:
        if m.role == "assistant": contents.append({"role": "model", "parts": ([{"text": m.text}] if m.text else []) + [{"functionCall": {"id": c.id, "name": c.name, "args": c.args}} for c in m.calls]})
        elif m.role == "tool": contents.append({"role": "user", "parts": [{"functionResponse": {"id": m.call_id, "name": m.name, "response": {"result": m.text}}}]})
        else: contents.append({"role": "user", "parts": [{"text": m.text}]})
    body = {"contents": contents, "systemInstruction": {"parts": [{"text": r.system}]}, "generationConfig": {"maxOutputTokens": r.max_tokens}}
    if r.tools: body["tools"] = [{"functionDeclarations": [{"name": t["name"], "description": t["description"], "parameters": t["schema"]} for t in r.tools]}]
    return f"/{prefix}/v1beta/models/stand-in:generateContent", body

def dec(kind, j):
    if kind == "openai":
        ch, msg = j["choices"][0], j["choices"][0]["message"]
        calls = [Call(c["id"], c["function"]["name"], json.loads(c["function"]["arguments"])) for c in msg.get("tool_calls") or []]
        stop = {"stop": "end", "length": "length", "tool_calls": "tool_calls", "content_filter": "filtered"}.get(ch["finish_reason"], "other")
        return Resp(msg.get("content") or "", calls, stop, j["usage"]["prompt_tokens"], j["usage"]["completion_tokens"])
    if kind == "anthropic":
        calls = [Call(b["id"], b["name"], b["input"]) for b in j["content"] if b["type"] == "tool_use"]
        stop = {"end_turn": "end", "stop_sequence": "end", "max_tokens": "length", "tool_use": "tool_calls", "refusal": "filtered"}.get(j["stop_reason"], "other")
        return Resp("".join(b["text"] for b in j["content"] if b["type"] == "text"), calls, stop, j["usage"]["input_tokens"], j["usage"]["output_tokens"])
    cand = j["candidates"][0]; parts = cand["content"]["parts"]
    calls = [Call(p["functionCall"].get("id") or f"g-{i}", p["functionCall"]["name"], p["functionCall"].get("args", {})) for i, p in enumerate(parts) if "functionCall" in p]
    stop = "tool_calls" if calls else {"STOP": "end", "MAX_TOKENS": "length", "SAFETY": "filtered"}.get(cand["finishReason"], "other")
    return Resp("".join(p.get("text", "") for p in parts), calls, stop, j["usageMetadata"]["promptTokenCount"], j["usageMetadata"]["candidatesTokenCount"])

# ---------- the stand-in: it enforces tool pairing, counts hits and plays a script of failures ----------
HITS = {}        # prefix -> requests received
SCRIPT = {}      # prefix -> list of events consumed one per request: "ok", "503", "rate", "spend", "400"

def pairing_problem(kind, b):
    ids = set()
    if kind == "openai":
        for m in b["messages"]:
            if m["role"] == "assistant": ids = {c["id"] for c in m.get("tool_calls", [])}
            if m["role"] == "tool" and m["tool_call_id"] not in ids: return "tool message answers a call that the previous assistant message did not make"
    elif kind == "anthropic":
        if "max_tokens" not in b: return "max_tokens: field required"
        for m in b["messages"]:
            if m["role"] == "assistant" and isinstance(m["content"], list): ids = {x["id"] for x in m["content"] if x["type"] == "tool_use"}
            if m["role"] == "user" and isinstance(m["content"], list):
                for x in m["content"]:
                    if x["type"] == "tool_result" and x["tool_use_id"] not in ids: return "tool_result must reference a tool_use block in the previous assistant message"
    else:
        names = set()
        for c in b["contents"]:
            for p in c["parts"]:
                if "functionCall" in p: names.add(p["functionCall"]["name"])
                if "functionResponse" in p and p["functionResponse"]["name"] not in names: return "functionResponse has no matching functionCall"

class StandIn(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        b = json.loads(self.rfile.read(int(self.headers["content-length"])))
        prefix = self.path.split("/")[1]; HITS[prefix] = HITS.get(prefix, 0) + 1
        kind = "anthropic" if self.path.endswith("/messages") else "gemini" if ":generateContent" in self.path else "openai"
        def reply(status, body, headers=()):
            data = json.dumps(body).encode(); self.send_response(status); self.send_header("content-length", str(len(data)))
            for k, v in headers: self.send_header(k, v)
            self.end_headers(); self.wfile.write(data)
        event = (SCRIPT.get(prefix) or ["ok"]).pop(0) if SCRIPT.get(prefix) else "ok"
        if event == "503": return reply(503, {"error": {"message": "stand-in: overloaded", "code": "server_is_overloaded"}})
        if event == "rate": return reply(429, {"error": {"message": "stand-in: rate limit", "code": "rate_limit_exceeded"}}, [("retry-after-ms", "20")])
        if event == "spend": return reply(429, {"error": {"message": "stand-in: spend cap", "code": "credit_balance_exhausted"}})
        problem = "stand-in: scripted bad request" if event == "400" else pairing_problem(kind, b)
        if problem: return reply(400, {"error": {"message": problem, "code": "invalid_request"}})
        text_in = json.dumps(b); wants_tool = "weather" in text_in and "tool_call_id" not in text_in and "tool_result" not in text_in and "functionResponse" not in text_in
        tin, tout = len(text_in) // 4 + 1, 12 if wants_tool else 9                                  # token counts are made up from the request size
        if kind == "openai":
            msg = {"role": "assistant", "content": None if wants_tool else "It is 21 C in Pune."}
            if wants_tool: msg["tool_calls"] = [{"id": f"call_{prefix}", "type": "function", "function": {"name": "get_weather", "arguments": "{\"city\": \"Pune\"}"}}]
            return reply(200, {"choices": [{"index": 0, "message": msg, "finish_reason": "tool_calls" if wants_tool else "stop"}], "usage": {"prompt_tokens": tin, "completion_tokens": tout, "total_tokens": tin + tout}})
        if kind == "anthropic":
            content = [{"type": "tool_use", "id": f"toolu_{prefix}", "name": "get_weather", "input": {"city": "Pune"}}] if wants_tool else [{"type": "text", "text": "It is 21 C in Pune."}]
            return reply(200, {"type": "message", "role": "assistant", "content": content, "stop_reason": "tool_use" if wants_tool else "end_turn", "usage": {"input_tokens": tin, "output_tokens": tout}})
        parts = [{"functionCall": {"name": "get_weather", "args": {"city": "Pune"}}}] if wants_tool else [{"text": "It is 21 C in Pune."}]
        return reply(200, {"candidates": [{"content": {"role": "model", "parts": parts}, "finishReason": "STOP"}], "usageMetadata": {"promptTokenCount": tin, "candidatesTokenCount": tout, "totalTokenCount": tin + tout}})

def start():
    """Start the stand-in on a free local port and return its base URL."""
    server = ThreadingHTTPServer(("127.0.0.1", 0), StandIn); threading.Thread(target=server.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{server.server_address[1]}"

def reset(**scripts):
    HITS.clear(); SCRIPT.clear(); SCRIPT.update({k: list(v) for k, v in scripts.items()})

def post(base, entry, req):
    """One HTTP call for one entry: returns (status, headers, decoded Resp or error body)."""
    path, body = enc(entry.kind, entry.prefix, req); data = json.dumps(body).encode()
    r = urllib.request.Request(base + path, data=data, headers={"content-length": str(len(data))})
    try:
        with urllib.request.urlopen(r) as resp: return resp.status, resp.headers, dec(entry.kind, json.load(resp))
    except urllib.error.HTTPError as e: return e.code, e.headers, json.load(e)

if __name__ == "__main__":
    base = start(); ask = Msg("user", "What is the weather in Pune?"); tools = [{"name": "get_weather", "description": "w", "schema": {"type": "object"}}]
    for kind in ("openai", "anthropic", "gemini"):
        status, _, resp = post(base, Entry(kind, kind, kind, 1, 4), Req("Be brief.", [ask], tools, 100))
        print(f"{kind:<10}{status}  stop={resp.stop:<11}calls={[c.name for c in resp.calls]}  tokens in/out={resp.tokens_in}/{resp.tokens_out}")
    reset(openai=["503", "rate", "spend", "400"])
    print("scripted events on openai:", [post(base, Entry("o", "openai", "openai", 1, 4), Req("x", [ask], [], 10))[0] for _ in range(5)], "(the fifth is ok)")
```

**Output:**

```text
openai    200  stop=tool_calls calls=['get_weather']  tokens in/out=74/12
anthropic 200  stop=tool_calls calls=['get_weather']  tokens in/out=58/12
gemini    200  stop=tool_calls calls=['get_weather']  tokens in/out=77/12
scripted events on openai: [503, 429, 429, 400, 200] (the fifth is ok)
```

The three shapes answer the same question with the same canonical result, and the script on the last line plays four failures and then a success. Token counts here come from the size of the request (made up): the stand-in is not a tokenizer.

### File 2: `starter.py`, the part you write

```python
"""starter.py: the part you write. Every test in test_gateway.py fails until complete() is implemented."""
import random, time
from kit import Entry, Req, Resp, post, PrivacyRefused, BudgetExceeded, BadRequest, AllProvidersFailed

NO_RETRY_CODES = {"credit_balance_exhausted", "billing_not_active", "enforced_spend_limit_reached", "api_key_spend_limit_exceeded"}

class Gateway:
    def __init__(self, base, entries, cap_usd=1.0, soft=0.8, max_attempts=3, trip_after=2, cool_calls=4, sleep=time.sleep, rng=None):
        self.base, self.entries, self.cap, self.soft = base, list(entries), cap_usd, soft
        self.max_attempts, self.trip_after, self.cool_calls, self.sleep, self.rng = max_attempts, trip_after, cool_calls, sleep, rng or random.Random(0)
        self.spent = 0.0            # USD settled so far
        self.ledger = []            # one dict per successful call
        self.calls = 0              # calls made to complete()

    def estimate_tokens(self, req):
        """A rough input-token estimate: characters over four (an assumption, not a tokenizer)."""
        return (len(req.system) + sum(len(m.text) + 40 * len(m.calls) for m in req.msgs)) // 4 + 1

    def complete(self, req, private=False, min_tier=1):
        """Return a Resp. Rules R1 to R8 are in the specification; the tests check each one."""
        raise NotImplementedError("write complete(): filter, budget, try entries with a retry policy, breaker, ledger")
```

The constructor and the token estimate are given. `complete` raises `NotImplementedError`, so every test fails: that is the starting position, and it proves that the tests do not pass by accident.

### File 3: `test_gateway.py`, one test per rule

```python
"""test_gateway.py: one test per requirement of the specification. Run with GATEWAY_MODULE=starter (default) or =reference."""
import importlib, os, unittest
import kit
from kit import Entry, Msg, Req, Call, PrivacyRefused, BudgetExceeded, BadRequest, AllProvidersFailed

G = importlib.import_module(os.environ.get("GATEWAY_MODULE", "starter")).Gateway
BASE = kit.start()
TOOLS = [{"name": "get_weather", "description": "w", "schema": {"type": "object"}}]
ASK = Msg("user", "What is the weather in Pune?")
# prices are made up and large so that a few calls spend visible dollars (USD per million tokens)
A = Entry("a", "openai", "pa", 1000, 4000, tier=2)
B = Entry("b", "anthropic", "pb", 1000, 4000, tier=2)
C = Entry("c", "gemini", "pc", 100, 400, tier=1)
LOCAL = Entry("local", "openai", "pl", 0, 0, tier=1, local=True)
def req(max_tokens=100, msgs=None): return Req("Be brief.", msgs or [ASK], TOOLS, max_tokens)

class Spec(unittest.TestCase):
    def gw(self, entries, **kw):
        self.slept = []; kit.reset(**kw.pop("script", {}))
        return G(BASE, entries, sleep=self.slept.append, **kw)

    def test_R1_private_goes_only_to_local_entries(self):
        gw = self.gw([A, LOCAL]); gw.complete(req(), private=True)
        self.assertEqual(kit.HITS, {"pl": 1})

    def test_R1_private_with_no_local_entry_is_refused_before_any_call(self):
        gw = self.gw([A, B])
        with self.assertRaises(PrivacyRefused): gw.complete(req(), private=True)
        self.assertEqual(kit.HITS, {})

    def test_R2_over_the_cap_is_refused_before_any_call(self):
        gw = self.gw([A], cap_usd=0.0001)                       # the worst case of one call is above the cap
        with self.assertRaises(BudgetExceeded): gw.complete(req())
        self.assertEqual(kit.HITS, {})

    def test_R2_past_the_soft_limit_the_cheapest_entry_is_used(self):
        gw = self.gw([A, C], cap_usd=1.0, soft=0.5); gw.spent = 0.6
        gw.complete(req()); self.assertEqual(kit.HITS, {"pc": 1}); self.assertTrue(gw.ledger[-1]["degraded"])

    def test_R2_under_the_soft_limit_the_first_entry_is_used(self):
        gw = self.gw([A, C], cap_usd=1.0, soft=0.5); gw.complete(req()); self.assertEqual(kit.HITS, {"pa": 1})

    def test_R3_rate_limit_is_retried_on_the_same_entry_after_the_servers_wait(self):
        gw = self.gw([A, B], script={"pa": ["rate", "rate"]}); gw.complete(req())
        self.assertEqual(kit.HITS, {"pa": 3}); self.assertTrue(all(s >= 0.02 for s in self.slept[:2]))

    def test_R3_attempts_per_entry_never_exceed_the_cap(self):
        gw = self.gw([A, B], script={"pa": ["503"] * 9}, max_attempts=3); gw.complete(req())
        self.assertEqual(kit.HITS, {"pa": 3, "pb": 1})

    def test_R4_spend_limit_is_not_retried_and_opens_the_breaker(self):
        gw = self.gw([A, B], script={"pa": ["spend"]}, cool_calls=4); gw.complete(req()); gw.complete(req())
        self.assertEqual(kit.HITS, {"pa": 1, "pb": 2})            # one request to a, then it is skipped

    def test_R5_bad_request_raises_and_does_not_fail_over(self):
        gw = self.gw([A, B], script={"pa": ["400"]})
        with self.assertRaises(BadRequest): gw.complete(req())
        self.assertEqual(kit.HITS, {"pa": 1})

    def test_R6_tool_loop_survives_a_switch_of_provider(self):
        gw = self.gw([A, B]); first = gw.complete(req()); self.assertEqual(first.stop, "tool_calls")
        history = [ASK, Msg("assistant", calls=first.calls), Msg("tool", "21 C", call_id=first.calls[0].id, name="get_weather")]
        kit.SCRIPT["pa"] = ["503"] * 9                            # a goes down between the turns
        second = gw.complete(req(msgs=history)); self.assertEqual(second.text, "It is 21 C in Pune.")

    def test_R7_breaker_skips_an_entry_after_repeated_failed_calls_and_probes_later(self):
        gw = self.gw([A, B], script={"pa": ["503"] * 99}, max_attempts=1, trip_after=2, cool_calls=3, cap_usd=100)
        for _ in range(8): gw.complete(req())
        self.assertEqual(kit.HITS["pa"], 4)                       # calls 1 and 2 fail and trip it, 3 to 5 skip it, 6 and 7 try it again (and trip it again), 8 skips it

    def test_R8_ledger_has_one_record_per_call_and_sums_to_spent(self):
        gw = self.gw([A, B]); [gw.complete(req()) for _ in range(3)]
        self.assertEqual(len(gw.ledger), 3); self.assertAlmostEqual(sum(r["usd"] for r in gw.ledger), gw.spent)
        self.assertTrue(all({"entry", "requests", "tokens_in", "tokens_out", "usd", "degraded"} <= set(r) for r in gw.ledger))

    def test_R8_all_entries_failing_raises(self):
        gw = self.gw([A, B], script={"pa": ["503"] * 9, "pb": ["503"] * 9})
        with self.assertRaises(AllProvidersFailed): gw.complete(req())

if __name__ == "__main__": unittest.main(verbosity=2)
```

The tests read like the rules. Two details matter. Each test builds a fresh gateway and a fresh script, and passes `sleep=self.slept.append`, so the gateway never really sleeps and the test can still check that it **asked** to wait for the server's 20 ms. And the tests assert on `kit.HITS`, the count of requests the stand-in received, not on what the gateway says it did: a gateway that claims to have skipped an entry but sent a request anyway is caught.

### File 4: `reference.py`, one gateway that passes

```python
"""reference.py: one way to satisfy the specification. Standard library only."""
import random, threading, time
from kit import Entry, Req, Resp, post, PrivacyRefused, BudgetExceeded, BadRequest, AllProvidersFailed

NO_RETRY_CODES = {"credit_balance_exhausted", "billing_not_active", "enforced_spend_limit_reached", "api_key_spend_limit_exceeded"}

class Gateway:
    def __init__(self, base, entries, cap_usd=1.0, soft=0.8, max_attempts=3, trip_after=2, cool_calls=4, sleep=time.sleep, rng=None):
        self.base, self.entries, self.cap, self.soft = base, list(entries), cap_usd, soft
        self.max_attempts, self.trip_after, self.cool_calls, self.sleep, self.rng = max_attempts, trip_after, cool_calls, sleep, rng or random.Random(0)
        self.spent, self.reserved, self.ledger, self.calls = 0.0, 0.0, [], 0
        self.fails = {e.name: 0 for e in self.entries}; self.open_until = {e.name: 0 for e in self.entries}
        self.lock = threading.Lock()

    def estimate_tokens(self, req):
        return (len(req.system) + sum(len(m.text) + 40 * len(m.calls) for m in req.msgs)) // 4 + 1

    def worst_case(self, entry, req):
        return (self.estimate_tokens(req) * entry.price_in + req.max_tokens * entry.price_out) / 1e6

    def plan(self, req, private, min_tier):
        """R1 and R2: constraints first, then the budget. Returns the ordered candidates, whether we degraded, and the reserved amount."""
        with self.lock:
            cands = [e for e in self.entries if (e.local or not private) and e.tier >= min_tier]
            if not cands:
                raise PrivacyRefused("no local entry is eligible for a private request") if private else AllProvidersFailed("no entry meets the tier")
            committed = self.spent + self.reserved
            degraded = committed + self.worst_case(cands[0], req) > self.soft * self.cap
            if degraded: cands = sorted(cands, key=lambda e: self.worst_case(e, req))      # past the soft limit: cheapest first
            cands = [e for e in cands if committed + self.worst_case(e, req) <= self.cap]
            if not cands: raise BudgetExceeded(f"no entry fits under the cap of {self.cap} USD")
            hold = self.worst_case(cands[0], req); self.reserved += hold                     # reserve before the network call
            return cands, degraded, hold

    def complete(self, req, private=False, min_tier=1):
        self.calls += 1; n = self.calls
        cands, degraded, hold = self.plan(req, private, min_tier)
        requests, path = 0, []
        try:
            for e in cands:
                if self.open_until[e.name] >= n: path.append(f"{e.name}:skipped"); continue          # breaker open (R7)
                for attempt in range(1, self.max_attempts + 1):
                    status, headers, out = post(self.base, e, req); requests += 1
                    if status == 200:
                        self.fails[e.name] = 0; usd = (out.tokens_in * e.price_in + out.tokens_out * e.price_out) / 1e6
                        with self.lock: self.spent += usd
                        self.ledger.append({"call": n, "entry": e.name, "requests": requests, "tokens_in": out.tokens_in, "tokens_out": out.tokens_out, "usd": usd, "degraded": degraded, "path": path + [f"{e.name}:ok"]})
                        return out
                    code = (out.get("error") or {}).get("code") if isinstance(out, dict) else None
                    if status == 400: raise BadRequest(f"{e.name}: {out['error']['message']}")                  # R5: do not fail over
                    if status == 429 and code in NO_RETRY_CODES:                                               # R4: money, not time
                        self.open_until[e.name] = n + self.cool_calls; path.append(f"{e.name}:spend"); break
                    if status in (429, 500, 502, 503, 529):                                                   # R3: transient
                        if attempt == self.max_attempts:
                            path.append(f"{e.name}:failed"); self.fails[e.name] += 1
                            if self.fails[e.name] >= self.trip_after: self.open_until[e.name] = n + self.cool_calls; self.fails[e.name] = 0
                            break
                        wait = int(headers["retry-after-ms"]) / 1000 if headers.get("retry-after-ms") else self.rng.uniform(0, min(0.05 * 2 ** attempt, 1.0))
                        self.sleep(wait); continue
                    raise BadRequest(f"{e.name}: unexpected status {status}")
            raise AllProvidersFailed(", ".join(path) or "no entry was tried")
        finally:
            with self.lock: self.reserved -= hold
```

**The same tests against both modules:**

```text
=== starter
test_R1_private_goes_only_to_local_entries ... ERROR
test_R1_private_with_no_local_entry_is_refused_before_any_call ... ERROR
test_R2_over_the_cap_is_refused_before_any_call ... ERROR
test_R2_past_the_soft_limit_the_cheapest_entry_is_used ... ERROR
test_R2_under_the_soft_limit_the_first_entry_is_used ... ERROR
test_R3_attempts_per_entry_never_exceed_the_cap ... ERROR
test_R3_rate_limit_is_retried_on_the_same_entry_after_the_servers_wait ... ERROR
test_R4_spend_limit_is_not_retried_and_opens_the_breaker ... ERROR
test_R5_bad_request_raises_and_does_not_fail_over ... ERROR
test_R6_tool_loop_survives_a_switch_of_provider ... ERROR
test_R7_breaker_skips_an_entry_after_repeated_failed_calls_and_probes_later ... ERROR
test_R8_all_entries_failing_raises ... ERROR
test_R8_ledger_has_one_record_per_call_and_sums_to_spent ... ERROR
Ran 13 tests in 0.013s
FAILED (errors=13)
=== reference
test_R1_private_goes_only_to_local_entries ... ok
test_R1_private_with_no_local_entry_is_refused_before_any_call ... ok
test_R2_over_the_cap_is_refused_before_any_call ... ok
test_R2_past_the_soft_limit_the_cheapest_entry_is_used ... ok
test_R2_under_the_soft_limit_the_first_entry_is_used ... ok
test_R3_attempts_per_entry_never_exceed_the_cap ... ok
test_R3_rate_limit_is_retried_on_the_same_entry_after_the_servers_wait ... ok
test_R4_spend_limit_is_not_retried_and_opens_the_breaker ... ok
test_R5_bad_request_raises_and_does_not_fail_over ... ok
test_R6_tool_loop_survives_a_switch_of_provider ... ok
test_R7_breaker_skips_an_entry_after_repeated_failed_calls_and_probes_later ... ok
test_R8_all_entries_failing_raises ... ok
test_R8_ledger_has_one_record_per_call_and_sums_to_spent ... ok
Ran 13 tests in 0.665s
OK
```

### File 5: `mutants.py`, do the tests notice a broken gateway?

The script writes eight variants of the reference, each with one rule broken (retrying spend limits, failing over on a 400, never opening the breaker, ignoring the privacy filter, ignoring the cap, no limit on attempts, ignoring the server's wait, never degrading), and runs the suite against each.

```python
"""mutants.py: break the reference in eight small ways and check that the test suite notices each one."""
import os, subprocess, sys

SRC = open("reference.py", encoding="utf8").read()
MUTANTS = {
    "retry spend limits like rate limits": ('if status == 429 and code in NO_RETRY_CODES:', 'if False:'),
    "fail over on a 400": ('if status == 400: raise BadRequest(f"{e.name}: {out[\'error\'][\'message\']}")', 'if status == 400: break'),
    "never open the breaker": ('self.open_until[e.name] = n + self.cool_calls; self.fails[e.name] = 0', 'self.fails[e.name] = 0'),
    "ignore the privacy filter": ('(e.local or not private) and ', ''),
    "ignore the cap": ('cands = [e for e in cands if committed + self.worst_case(e, req) <= self.cap]', 'pass'),
    "no cap on attempts per entry": [('range(1, self.max_attempts + 1)', 'range(1, 6)'), ('if attempt == self.max_attempts:', 'if attempt == 5:')],
    "ignore retry-after-ms": ('int(headers["retry-after-ms"]) / 1000 if headers.get("retry-after-ms") else ', '0.0 if headers.get("retry-after-ms") else '),
    "never degrade at the soft limit": ('degraded = committed + self.worst_case(cands[0], req) > self.soft * self.cap', 'degraded = False'),
}
caught = 0
for name, edits in MUTANTS.items():
    text = SRC
    for old, new in ([edits] if isinstance(edits, tuple) else edits):
        assert old in text, f"pattern not found for: {name}"
        text = text.replace(old, new, 1)
    open("mutant_tmp.py", "w", encoding="utf8", newline="\n").write(text)
    r = subprocess.run([sys.executable, "-m", "unittest", "test_gateway"], env={**os.environ, "GATEWAY_MODULE": "mutant_tmp"}, capture_output=True, text=True)
    failed = [l.split()[1] for l in r.stderr.splitlines() if l.startswith(("FAIL:", "ERROR:"))]
    caught += bool(failed)
    print(f"{'caught' if failed else 'MISSED':<7}{name:<40}{', '.join(failed)[:60]}")
os.remove("mutant_tmp.py")
print(f"{caught} of {len(MUTANTS)} mutants caught")
```

**Output:**

```text
caught retry spend limits like rate limits     test_R4_spend_limit_is_not_retried_and_opens_the_breaker
caught fail over on a 400                      test_R5_bad_request_raises_and_does_not_fail_over
caught never open the breaker                  test_R7_breaker_skips_an_entry_after_repeated_failed_calls_a
caught ignore the privacy filter               test_R1_private_goes_only_to_local_entries, test_R1_private_
caught ignore the cap                          test_R2_over_the_cap_is_refused_before_any_call
caught no cap on attempts per entry            test_R3_attempts_per_entry_never_exceed_the_cap, test_R7_bre
caught ignore retry-after-ms                   test_R3_rate_limit_is_retried_on_the_same_entry_after_the_se
caught never degrade at the soft limit         test_R2_past_the_soft_limit_the_cheapest_entry_is_used
8 of 8 mutants caught
```

All eight are caught. My first version of the attempts mutant ("one attempt too many") **survived**: changing the loop bound alone did nothing, because the check `attempt == max_attempts` ended the loop at the same place, so that variant was behaviourally identical to the original (an *equivalent mutant*), not a hole in the tests. The version above changes the bound and the check together and is caught by the attempts test. When a mutant survives, first ask whether it really behaves differently.

### File 6: `acceptance.py`, the gate

```python
"""acceptance.py: the gate. Runs the unit tests, then a simulated day with an outage and a spend event, then checks the invariants.
Usage: GATEWAY_MODULE=reference python acceptance.py   (exit code 0 only if every check passes; the report goes to report.json)"""
import importlib, io, json, os, sys, unittest
import kit
from kit import Entry, Msg, Req, GatewayError

MODULE = os.environ.get("GATEWAY_MODULE", "starter")
checks = []
def check(name, ok, detail): checks.append({"check": name, "ok": bool(ok), "detail": detail}); print(f"{'PASS' if ok else 'FAIL'}  {name}: {detail}")

# 1. the unit tests
import test_gateway
res = unittest.TextTestRunner(stream=io.StringIO(), verbosity=0).run(unittest.defaultTestLoader.loadTestsFromModule(test_gateway))
check("A1 unit tests", res.wasSuccessful(), f"{res.testsRun - len(res.failures) - len(res.errors)} of {res.testsRun} pass")
if not res.wasSuccessful():
    json.dump({"module": MODULE, "checks": checks}, open("report.json", "w"), indent=2); sys.exit(1)

# 2. a simulated day: 300 requests; entry a is down for requests 100 to 199 and hits a spend limit at request 250
G = importlib.import_module(MODULE).Gateway
A = Entry("a", "openai", "pa", 1000, 4000, tier=2); B = Entry("b", "anthropic", "pb", 1000, 4000, tier=2); C = Entry("c", "gemini", "pc", 100, 400, tier=1)
ASK = Msg("user", "What is the weather in Pune?"); REQ = Req("Be brief.", [ASK], [{"name": "get_weather", "description": "w", "schema": {"type": "object"}}], 100)

def day(trip_after):
    kit.reset(); gw = G(BASE, [A, B, C], cap_usd=30.0, soft=0.8, trip_after=trip_after, sleep=lambda s: None)
    served = failed = 0
    for i in range(300):
        kit.SCRIPT["pa"] = ["503"] * 9 if 100 <= i < 200 else ["spend"] if i == 250 else []
        try: gw.complete(REQ); served += 1
        except GatewayError: failed += 1
    return gw, served, failed, dict(kit.HITS)

BASE = kit.start()
gw, served, failed, hits = day(trip_after=2)
_, _, _, hits_nobreaker = day(trip_after=10**9)
spent = gw.spent
check("A2 spend stays under the cap", spent <= gw.cap, f"spent {spent:.2f} of {gw.cap:.2f} USD")
check("A3 ledger adds up", abs(sum(r['usd'] for r in gw.ledger) - spent) < 1e-9 and len(gw.ledger) == served, f"{len(gw.ledger)} rows for {served} served calls")
check("A4 requests per call are bounded", max(r['requests'] for r in gw.ledger) <= 3 * gw.max_attempts, f"at most {max(r['requests'] for r in gw.ledger)} HTTP requests for one call")
check("A5 the breaker saves calls to the failing entry", hits.get("pa", 0) < hits_nobreaker.get("pa", 0), f"entry a received {hits.get('pa', 0)} requests with the breaker and {hits_nobreaker.get('pa', 0)} without")
check("A6 no request is lost without an error", served + failed == 300, f"served {served}, refused or failed {failed}")
degraded = sum(r["degraded"] for r in gw.ledger); used = {k: sum(r["entry"] == k for r in gw.ledger) for k in "abc"}
print(f"\nthe day: served {served} of 300, refused {failed}, spent {spent:.2f} USD, degraded to the cheapest entry on {degraded} calls, calls served by entry {used}")
json.dump({"module": MODULE, "served": served, "refused": failed, "spent_usd": round(spent, 4), "degraded_calls": degraded, "served_by_entry": used, "requests_by_prefix": hits, "requests_by_prefix_without_breaker": hits_nobreaker, "checks": checks}, open("report.json", "w"), indent=2)
sys.exit(0 if all(c["ok"] for c in checks) else 1)
```

**Output, once against the starter and once against the reference:**

```text
=== starter
FAIL  A1 unit tests: 0 of 13 pass
exit code 1
=== reference
PASS  A1 unit tests: 13 of 13 pass
PASS  A2 spend stays under the cap: spent 24.78 of 30.00 USD
PASS  A3 ledger adds up: 300 rows for 300 served calls
PASS  A4 requests per call are bounded: at most 4 HTTP requests for one call
PASS  A5 the breaker saves calls to the failing entry: entry a received 207 requests with the breaker and 407 without
PASS  A6 no request is lost without an error: served 300, refused or failed 0

the day: served 300 of 300, refused 0, spent 24.78 USD, degraded to the cheapest entry on 93 calls, calls served by entry {'a': 105, 'b': 102, 'c': 93}
exit code 0
```

Against the starter the gate stops at A1 and exits 1. Against the reference all six checks pass and it exits 0. In the simulated day the gateway served all 300 requests and spent 24.78 of the 30.00 USD cap; 93 calls (the last ones, after the spend passed the soft limit of 24.00) went to the cheapest entry; entry `a` received 207 requests with the breaker and 407 without it; and test R4 shows that a spend event costs entry `a` one request, not three.

---

## 5. Practical CLI Workflows: Run the Gate, Read the Report

These ran on 2026-12-26 with Python 3.12 on Windows (Git Bash), in the folder that holds the six files. Nothing needs a network beyond `127.0.0.1`.

### Step 1: the commands

```bash
python kit.py                                  # self-test of the adapters and the stand-in
GATEWAY_MODULE=starter python -m unittest -v test_gateway     # red until you write complete()
GATEWAY_MODULE=reference python -m unittest -v test_gateway   # green with the reference
python mutants.py                                                     # does the suite notice eight broken variants?
GATEWAY_MODULE=reference python acceptance.py; echo "exit code $?"
python -c "import json; r = json.load(open('report.json')); print(r['served_by_entry'], r['requests_by_prefix'])"
```

### Step 2: query the report like a log

`report.json` holds the totals and the six check results. One line pulls the two numbers that matter for the breaker and the budget:

```text
{'a': 105, 'b': 102, 'c': 93} {'pa': 207, 'pb': 102, 'pc': 93}
```

The report is the artifact to attach to a pull request: it says which module ran, what the day cost and where the requests went, and a reviewer can rerun the gate and compare. Keep it out of version control if it contains anything private; this one contains none, since the stand-in's data is made up.

### Step 3: read a failure

When a test fails, read the assertion before the code. The gateway under test wrote "attempts per entry never exceed the cap" as `HITS == {"pa": 3, "pb": 1}`; a gateway that retries four times fails with the counts printed, which tells you the bug (`pa: 4`) without opening the gateway. This is why the tests assert on what the stand-in saw.

---

## 6. Going Deeper: What the Gate Does Not Prove

**Concurrency.** The reference reserves the worst case under a lock, so two simultaneous calls cannot both spend the last of the budget on paper. I did **not** test it under threads, and no test in the kit does; a gateway that serves concurrent requests needs a test that starts many calls at once against a small cap and checks that spend never passes it.

**Real providers.** Every response in this capstone came from a stand-in that follows the shapes of Lesson 17. A provider may differ from its own documentation: a header may be absent, a code may change. Before launch, write an acceptance run that calls each real provider with a **separate key that has a hard spend limit** and checks the same rules R3 to R6 against live errors where you can provoke them (a bad request is easy, a rate limit is possible with a tight loop, a spend limit is something you should not provoke in production). Never put such a key in the repository.

**Streaming.** The gateway returns whole responses. A streaming gateway cannot fail over after the first token has reached the user, so the rules for it differ (Lesson 17, Section 6).

**Token estimates.** The reservation uses characters over four, which is an assumption and not a tokenizer. A reservation that is too small lets spend pass the cap by the difference; one that is too large refuses early. Measure the estimate against the usage the provider returns, and keep the margin as a parameter.

**Quality.** Nothing here measures whether the answer from entry `c` is as good as from entry `a`. The router of Lesson 17, Step 5 and the cascade of Lesson 14 are the tools; a gateway that degrades to the cheapest entry without measuring that entry on your task is saving money by an unknown trade.

**Observability.** The ledger has one row per served call. A production gateway also needs rows for refusals and failures (who, why, how many requests), counts of 429 by code and a view of the breaker states; the Lesson 16 Step 4 point about counting by `error.code` applies.

**What a reviewer should ask.** Which rule is the riskiest to your business (usually spend and privacy), which test would fail first if it broke, which mutant would survive if it were removed, and what happens on the day the provider's error format changes. Those four questions are worth more than the line count.

---

## 7. Hands-On Lab: Build It in Five Milestones

**Goal.** By the end you will have a gateway of your own that passes the thirteen tests and the acceptance gate, a mutation run, and a note that a reviewer can check.

**Setup.** Python 3.10 or newer, the six files from Section 4 in one folder, no keys and no network.

### Milestone 1: read the kit

Run `python kit.py` and compare with the output above. Open `StandIn.do_POST` and find where it checks tool pairing, where it applies the script, and where it counts hits.

### Milestone 2: see the starter fail

Run the tests against `starter` and confirm that 13 of 13 fail. Pick the rule you think is easiest, and read its test.

### Milestone 3: filter and budget (R1, R2)

Implement the filter, the worst-case estimate, the soft limit and the cap in `starter.py` (write your own, and open `reference.py` only to compare afterwards). The four tests for R1 and R2 should pass and the others still fail.

### Milestone 4: attempts, spend limits and bad requests (R3 to R5)

Add the loop over entries and the policy of Lesson 16: transient errors are retried with the server's wait, spend codes open the breaker and move on, a 400 raises. Run the tests for R3, R4 and R5.

### Milestone 5: breaker, tool loop, ledger, gate (R6 to R8)

Finish the breaker, check that the tool loop test passes without extra code (it depends on keeping the history canonical), write the ledger, and run `acceptance.py` with `GATEWAY_MODULE=starter` (it should now be your module). Then run `mutants.py` against your own code by pointing its `SRC` at your file.

### Change one thing and predict

In `acceptance.py` the gateway is built with the default `cool_calls=4`. Change the call so that it passes `cool_calls=20` and keep `trip_after=2`. **Predict** the number of requests that reach entry `a` and the number of calls that entry `a` serves.

<details>
<summary>Answer</summary>

A longer cool-off keeps the breaker open longer, so fewer requests reach `a` during the outage and also after it has recovered. In the run I made with `cool_calls=20` and `trip_after=2`, entry `a` received **130 requests** (against 207 with 4) and served **100 calls** (against 105): the five calls it served in the default run right after the outage were routed to `b` instead, which served 108 calls (against 102). With `trip_after=1` and `cool_calls=4` the figures were 167 requests and 107 calls served by `a`. The trade-off is that a longer cool-off wastes fewer requests and delays the return to the preferred entry, which matters if `a` is cheaper or better.
</details>

### Stretch

Add a test for concurrent calls: start 10 threads that each call the gateway against a cap that fits only three worst cases, and check that spend never passes the cap. Decide what the gateway should do with the calls it cannot reserve for. No solution is given.

### What you should have noticed

A starter that fails everything proves that the tests need the code. Tests that assert on what the stand-in received catch bugs that assertions on the gateway's own return values would miss. A mutant that survives may be equivalent to the original, so read it before blaming the tests. The acceptance run is what turns a set of passing tests into a statement about a whole day, and its exit code is what a pipeline can use.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: All tests pass and a reviewer still finds a way to overspend.</b></summary>

**Situation.** The gateway passes its suite, yet a load test with many parallel calls ends above the cap.

**Question.** What do you check?

**Answer.** The suite tests one call at a time. Overspend under concurrency comes from calls that each see enough budget before any of them has settled, so check that the reservation is taken under a lock before the network call and released after settling (the reference does this and the kit does not test it), then add the threaded test of the stretch task. Also compare the worst-case estimate with the usage the provider returns: an estimate that is too low lets spend pass the cap by the difference even with a perfect lock.
</details>

<details>
<summary><b>Checkpoint 2: A mutant survives.</b></summary>

**Situation.** You break a rule on purpose and the suite stays green.

**Question.** What do you do?

**Answer.** Decide first whether the mutant changes behaviour. If it does not (as with the first "one attempt too many" variant, where the loop bound and the exit check were redundant), it is equivalent and you can drop it or change it. If it does, write the test that fails on it before you touch the code, run it against the mutant to see it fail, and against the reference to see it pass. Do not "fix" the mutant by editing the suite until it goes red; change the suite to express a rule that was missing.
</details>

<details>
<summary><b>Checkpoint 3: The gateway is correct against the stand-in and wrong against a real provider.</b></summary>

**Situation.** In a staging run with a real key, the gateway retries an error that your tests treat as a spend limit.

**Question.** What do you check?

**Answer.** The provider's actual error body and headers for that case: the stand-in follows the documented shapes, and a provider can send a different code, or the same code in a different field. Capture the real response (with the key removed), add it as a fixture to the stand-in and a test for it, and extend the list of no-retry codes. Keep the staging key on a separate project with a hard spend limit, and never commit it or the captured responses if they contain account identifiers.
</details>

---

## Key takeaways

- **What makes a gateway testable?** Rules stated as promises (R1 to R8), a stand-in that counts the requests it receives and plays scripted failures, and tests that assert on those counts and not on what the gateway reports about itself.
- **Why start from a starter that fails?** It proves the tests do not pass by accident: 13 of 13 failed on the empty starter and 13 of 13 passed on the reference.
- **How do you know the tests are any good?** Break the reference on purpose: 8 of 8 mutants were caught, and the one variant that first survived was equivalent to the original, which is why a survivor must be read before it is blamed on the tests.
- **What order must a call follow?** Filter, then budget (reserve the worst case), then try the entries with the retry policy and breaker, then settle and write the ledger row, and release the reservation even when the call fails.
- **What does a breaker cost and save?** In the simulated day entry `a` received 207 requests with the breaker and 407 without; a longer cool-off cut it to 130 and moved five calls to the fallback after recovery.
- **Which failures should end a retry loop at once?** A spend or credit 429 (one request, not three) and a 400 (no failover): the first needs a human and the second is a bug.
- **What does the acceptance gate add to the unit tests?** A whole day with an outage and a spend event, invariants over the ledger and the cap (24.78 of 30.00 USD spent, 300 of 300 served) and an exit code that a pipeline can act on.
- **What does this capstone not prove?** Behaviour under concurrency, against real providers, with streaming, or in answer quality; each needs its own test before launch, and the real-provider run needs a separate key with a hard spend limit.

## Glossary: terms in one line

- **stand-in**: a local server that follows a provider's documented request and response shapes and can play scripted failures.
- **specification as tests**: rules written as tests that fail until the implementation exists.
- **starter**: the skeleton you complete, with every test red.
- **mutant**: a copy of the code with one deliberate bug, used to check that the tests notice it.
- **equivalent mutant**: a mutant that behaves like the original, so no test can fail on it.
- **reservation**: the worst-case cost set aside before a call and released after it settles.
- **soft limit**: the spend level past which the gateway switches to the cheapest entry.
- **breaker**: a switch that skips an entry for a number of calls after repeated failures.
- **ledger**: one record per served call with the entry, requests, tokens and cost.
- **acceptance gate**: a script whose exit code says whether the system meets its specification.

---

## Further Reading & Sources

This capstone builds on the lessons of the track. The external pages below were opened on 2026-12-26 for Lessons 16 and 17, and the stand-in's shapes and error codes follow them; no further page was opened for the capstone.

- [OpenAI: Rate limits](https://developers.openai.com/api/docs/guides/rate-limits) - the `retry-after-ms` header, the 429 error codes (including the credit and spend codes of the no-retry list) and the SDK retry sentences.
- [Anthropic: Rate limits](https://platform.claude.com/docs/en/api/rate-limits) - the spend-cap 429 with `enforced_spend_limit_reached` and no `retry-after`, and the token bucket statement.
- [Anthropic: Messages API reference](https://platform.claude.com/docs/en/api/messages) and [OpenAI: Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) and [Gemini: generateContent](https://aistudio.google.com/api-reference/generate-content) - the three wire shapes behind the adapters in `kit.py`.

- [Lesson 17: Provider Abstraction and Model Routing](../17-provider-abstraction-and-model-routing/README.md) - the adapters, the pairing rules and the breaker, with the reference pages for the three wire formats.
- [Lesson 16: Pricing, Rate Limits and Quotas](../16-pricing-rate-limits-and-quotas/README.md) - the error classification, the SDK retry behaviour, the budget guard and the provider pages on limits.
- [Lesson 14: Small Language Models](../14-small-language-models/README.md) - the cascade and the held-out check that a cheaper entry needs.
- [Lesson 15: On-Device and Edge Inference](../15-on-device-and-edge-inference/README.md) - the local entry and the paired comparison used to judge a cheaper model.

---

## Next

Continue to the [Track 06 overview](../README.md) to review the track, or go on to the next track listed there.
