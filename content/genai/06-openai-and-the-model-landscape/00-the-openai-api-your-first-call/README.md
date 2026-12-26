# The OpenAI API: Your First Call

> **Difficulty**: Beginner | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of an LLM HTTP API:**
> **A hosted model is a stateless HTTP endpoint.** You send one POST with a JSON body (a model name and the whole message list) and a secret key in the `Authorization` header, and you get one JSON object back (the text, why it stopped, and how many tokens it used). Everything else a client needs is ordinary distributed-systems hygiene: a timeout, a retry rule that knows which errors are worth retrying, a log line with the request id, and a key that never lands in a repository.

---

After this lesson you can write the first call to a chat model with nothing but the standard library, name every part of the request and the response, say which HTTP errors to retry and which to stop on, compute what one call costs from a price table, and point the official `openai` Python SDK at a server of your own to see exactly what it sends. **No key, no paid call and no real provider output appear in this lesson.** Every response below comes from a small local stand-in server that follows the documented request and response shape (the provider's documentation was opened on 2026-12-25 and is listed at the end). The stand-in is written out in full, so you can read what a real server has to honour.

## 1. The question this lesson answers

You have never called a hosted model from code. What is the smallest thing that works, what does the wire carry in each direction, which parts of the answer must you check before you trust it, and what does a client do when the call fails? A reader who finishes this lesson should be able to look at any failed call and say whether to fix the request, fix the key, wait and retry, or stop and tell a person, and should be able to do that without a live account.

---

## 2. Visual Mental Models: One Call, Four Parts, Three Kinds of Failure

### The shape of one call

```mermaid
flowchart TD
    A["Your code builds a JSON body"] -- "POST with a Bearer key" --> B["HTTPS endpoint of the provider"]
    B -- "status 200" --> R["JSON result: choices and usage"]
    B -- "status 4xx or 5xx" --> E["JSON error: error.code and error.param"]
```

Nothing in this picture remembers your last call. If the model should know what was said two turns ago, those two turns are in the body you send now. That is why a chat grows more expensive per call as it grows longer (the worked example puts a number on it), and why Lesson 02 of this track exists: the Responses API can keep that history on the server side so you need not resend it.

### What travels in each direction

```mermaid
flowchart TD
    A["Request headers<br/>Authorization, Content-Type,<br/>X-Client-Request-Id optional"] --> B["Request body<br/>model, messages, limits"]
    B -- "the server works" --> C["Response headers<br/>x-request-id, openai-processing-ms,<br/>rate limit headers"]
    C --> D["Response body<br/>id, choices, usage"]
```

The header names in the picture are the ones the provider's API reference lists on its overview page: `Authorization: Bearer ...`, an optional `OpenAI-Organization` and `OpenAI-Project`, and, in the other direction, `x-request-id`, `openai-processing-ms`, `openai-organization` and `openai-version` (the page says the REST version is currently `2020-10-01`). The request side has one header that the SDK does not add for you: `X-Client-Request-Id`. The page says it must be set explicitly, must be ASCII and at most 512 characters (otherwise the call fails with a 400), and that OpenAI logs it for supported endpoints such as chat completions, embeddings and responses. Its purpose, in the page's words, is the case where a timeout or network failure kept you from receiving `x-request-id`: you can hand your own value to support to check whether and when the request arrived. It is a correlation id. It is not an idempotency key, and sending the same value twice does not make the second call a replay of the first.

### Reading a status code

```mermaid
flowchart TD
    S["Status code of the response"] -- "200" --> OK["Parse it, but check finish_reason<br/>and a null content"]
    S -- "400, 401, 403, 404" --> NR["Do not retry. Fix the request,<br/>the key or the model name"]
    S -- "429, 500, 503" --> RT["Read error.code first"]
    RT -- "balance or spend limit" --> ST["Stop and tell a person"]
    RT -- "rate limit or overloaded" --> BK["Wait, then retry with a limit"]
```

The tree is the whole policy in one picture. The error-codes page of the documentation gives the causes behind each box and the fixes it recommends; the table below is that page, condensed. The one subtlety is the 429 branch: **429 is not one error.** The same status carries "you are sending too fast" (retry after a pause) and several "you are out of something" codes (retrying cannot help). The page lists `credit_balance_exhausted`, `organization_spend_limit_exceeded`, `project_spend_limit_exceeded`, `api_key_spend_limit_exceeded` and `organization_usage_limit_exceeded` as the second kind, and two flavours of the first kind (a plain "rate limit reached" and `slow_down`, which fires when your request rate *grew* too fast even though you were inside your limits). A client that retries on the status alone will hammer a depleted balance several times and learn nothing.

| Status | What the docs say causes it | What you do |
| :--- | :--- | :--- |
| 400 | An invalid request; `error.code` and `error.param` say which part, and either can be null | Fix the request. For a policy or moderation block, stop retrying |
| 401 | A revoked key, a key from another organization or project, a typo or extra space, an IP outside the allowlist, or an account without an organization | Check the key and organization, or create a new key |
| 403 | The API is accessed from an unsupported country, region or territory | The request cannot succeed from there |
| 404 | The resource was not found; `error.code` of `model_not_found` means check model availability | Check the id or the model name |
| 429 | Rate limit, `slow_down`, or one of the balance and spend-limit codes above | Look at `error.code`, then wait or stop |
| 500 | A problem on the provider's side | Retry after a short wait, check the status page |
| 503 | `server_is_overloaded`: the model lacks capacity right now | Wait for `Retry-After-Ms`, else `Retry-After`, else back off with jitter |

---

## 3. Worked Example: What One Call Weighs and What It Costs

> [!NOTE]
> **A constructed scenario, not a real incident.** The messages, the token counts (140 in, 90 out), the daily volume and the price table are made up so the arithmetic is visible. The price table in particular is **not** any provider's price: it is two round numbers chosen to be easy to check. Prices change, so Lesson 16 teaches you to read the real table; here the method is the point.

**Setup.** A support bot sends a two-message body: a system line ("You are a support assistant. Answer in two sentences.") and a user question about an order that has not arrived. The body is written compactly and capped with `max_completion_tokens: 120`. The program below measures it, prices a call at an invented two dollars per million input tokens and eight dollars per million output tokens, and then looks at retry timing.

```python
import json, random, statistics

# ---- Part 1: what one request weighs, and what it costs under a MADE-UP price table ----
messages = [{"role": "system", "content": "You are a support assistant. Answer in two sentences."},
            {"role": "user", "content": "My order has not arrived after ten days. What can I do?"}]
body = {"model": "demo-model", "messages": messages, "max_completion_tokens": 120}
wire = json.dumps(body, separators=(",", ":")).encode()
prompt_words = sum(len(m["content"].split()) for m in messages)
print(f"request body: {len(wire)} bytes, {prompt_words} words in the messages")

PRICE_IN, PRICE_OUT = 2.00, 8.00          # MADE UP: dollars per million input / output tokens
def cost(tin, tout):
    return tin * PRICE_IN / 1e6 + tout * PRICE_OUT / 1e6
tin, tout = 140, 90                        # assumed token counts for one call
print(f"one call, {tin} tokens in and {tout} out: ${cost(tin, tout):.6f}")
print(f"  of which input ${tin * PRICE_IN / 1e6:.6f}, output ${tout * PRICE_OUT / 1e6:.6f}")
print(f"  50,000 calls a day: ${50_000 * cost(tin, tout):,.2f} a day")
print(f"  same day when the history is resent and input is 5x larger: ${50_000 * cost(5 * tin, tout):,.2f}")

# ---- Part 2: retry delays for one client: the SDK's published schedule vs full jitter ----
print("\nSDK-style backoff, 0.5 s doubling, capped at 8 s:", [min(0.5 * 2 ** k, 8.0) for k in range(6)])
rng = random.Random(0)
def full_jitter(attempt):
    return rng.uniform(0, min(8.0, 0.5 * 2 ** attempt))
totals = [sum(full_jitter(a) for a in range(3)) for _ in range(10_000)]
print(f"full jitter, 3 retries: mean total wait {statistics.mean(totals):.2f} s, "
      f"90th percentile {sorted(totals)[9_000]:.2f} s, worst of 10,000 {max(totals):.2f} s")

# ---- Part 3: 48 clients all fail at t = 0. When do their retries land? ----
def peak(delays, bucket=0.1):
    counts = {}
    for d in delays:
        counts[int(d / bucket)] = counts.get(int(d / bucket), 0) + 1
    return max(counts.values())
fixed = [1.0] * 48
rng = random.Random(1)
jittered = [rng.uniform(0, 1.0) for _ in range(48)]
print(f"\n48 clients, first retry: fixed 1 s delay -> at most {peak(fixed)} requests in any 100 ms; "
      f"uniform 0-1 s jitter -> at most {peak(jittered)}")
```

**Output:**

```text
request body: 231 bytes, 21 words in the messages
one call, 140 tokens in and 90 out: $0.001000
  of which input $0.000280, output $0.000720
  50,000 calls a day: $50.00 a day
  same day when the history is resent and input is 5x larger: $106.00

SDK-style backoff, 0.5 s doubling, capped at 8 s: [0.5, 1.0, 2.0, 4.0, 8.0, 8.0]
full jitter, 3 retries: mean total wait 1.76 s, 90th percentile 2.64 s, worst of 10,000 3.45 s

48 clients, first retry: fixed 1 s delay -> at most 48 requests in any 100 ms; uniform 0-1 s jitter -> at most 9
```

**Reading it.** The JSON body is 231 bytes for 21 words of message text. The size on the wire is never what you pay for; the number of *tokens* is, and the output side is priced higher than the input side in this made-up table (four times per token, so 90 output tokens cost $0.000720 against $0.000280 for 140 input tokens). One call costs $0.001000, and at 50,000 calls a day that is $50.00. Now the stateless rule bites. If the bot is a chat that resends its whole history, and by the time the user has typed a few turns the input is five times larger (700 tokens) while the answer stays at 90, the same 50,000 calls cost $106.00 a day. The input grew fivefold and the bill roughly doubled, because the output side did not grow. With a longer history or a pricier input rate it can go the other way: **look at both columns, not at the answer length.**

The second part is about waiting. The SDK's retry schedule starts at 0.5 seconds and doubles up to a cap of 8 seconds (the printed list; the SDK then shortens each wait by a random 0 to 25%, as Section 5 shows from its source). A single client that adds full jitter, a random wait between zero and the current step, spends on average 1.76 seconds waiting over three retries in 10,000 simulated runs, with a 90th percentile of 2.64 s and a worst case of 3.45 s. The third part is the reason for the jitter. If 48 clients all fail at the same instant and all retry after exactly 1 second, then 48 requests arrive inside one 100 ms window, a rerun of the load that made the server fail. With a uniform wait between 0 and 1 second, the busiest 100 ms window held at most 9 of the 48. The numbers come from one seed each, so read them as an illustration of the shape, not as a promise: the busiest bucket for another seed will differ a little, but fixed delays always stack up and jittered delays spread out.

---

## 4. Runnable Python Example: A Stand-In Server and a Defensive Client

The program below is standard-library Python, so the Run button works. It contains two parts. First, `standin`, a pure function from (method, path, headers, body) to (status, headers, body) that behaves like the chat completions endpoint of the documentation: it demands a Bearer header, parses the JSON, requires `model` and `messages`, builds a response with `choices`, `finish_reason` and `usage`, can return the **refusal shape** (a null `content` and a filled `refusal`), can be told to fail on a script, and answers errors in the `{"error": {"message", "type", "param", "code"}}` envelope that the SDK unwraps. Second, `post_chat`, the client: it sends the headers, reads the answer defensively, and retries 429, 500 and 503 unless the code says the balance is gone.

Three honesty notes. The reply text is a rule ("Stand-in reply to: ...") and not a model; the token counts are a toy (one whitespace-separated word is one token); and the `type` strings and some `code` values in the errors are the stand-in's own choice. The codes that drive the retry decision (`credit_balance_exhausted`, `server_is_overloaded`) are names from the error-codes page, but treat the exact `type` strings as illustrative. Waits are recorded, not slept, so the program finishes instantly.

```python
"""A local stand-in for POST /v1/chat/completions. It follows the documented request and
response SHAPE. It is not a model: the reply text is made up by a rule, and token counts are
a toy (one whitespace-separated word = one token)."""
import json

def toy_tokens(text):
    return len(text.split())

def standin(method, path, headers, body, state):
    """Pure function: (method, path, headers, body bytes) -> (status, headers, body bytes)."""
    state["n"] = state.get("n", 0) + 1
    h = {k.lower(): v for k, v in headers.items()}
    rid = f"req_standin_{state['n']:04d}"
    out_headers = {"content-type": "application/json", "x-request-id": rid,
                   "openai-processing-ms": "12", "openai-version": "2020-10-01"}

    def error(status, message, etype, code, param=None, extra=None):
        out_headers.update(extra or {})
        payload = {"error": {"message": message, "type": etype, "param": param, "code": code}}
        return status, out_headers, json.dumps(payload).encode()

    if not h.get("authorization", "").startswith("Bearer ") or h["authorization"] == "Bearer ":
        return error(401, "Missing or malformed Authorization header.", "invalid_request_error", "invalid_api_key")
    if h["authorization"] == "Bearer sk-revoked":
        return error(401, "Incorrect API key provided.", "invalid_request_error", "invalid_api_key")
    if (method, path) != ("POST", "/v1/chat/completions"):
        return error(404, f"Unknown URL ({method} {path}).", "invalid_request_error", None)
    try:
        req = json.loads(body)
    except ValueError:
        return error(400, "We could not parse the JSON body of your request.", "invalid_request_error", None)
    for field in ("model", "messages"):
        if field not in req:
            return error(400, f"Missing required parameter: '{field}'.", "invalid_request_error",
                         "missing_required_parameter", field)
    if state.get("script"):                       # scripted failures, to exercise the client
        status, extra, code = state["script"].pop(0)
        if status != 200:
            return error(status, f"scripted {status}", "server_error" if status >= 500 else "rate_limit_error", code, None, extra)

    msgs = req["messages"]
    last_user = next((m["content"] for m in reversed(msgs) if m["role"] == "user"), "")
    if "forbidden" in last_user:                  # the refusal shape: content is null
        message = {"role": "assistant", "content": None, "refusal": "I can't help with that."}
        finish, completion_tokens = "stop", 5
    else:
        words = f"Stand-in reply to: {last_user}".split()
        limit = req.get("max_completion_tokens")
        finish = "stop"
        if limit is not None and len(words) > limit:
            words, finish = words[:limit], "length"
        message = {"role": "assistant", "content": " ".join(words), "refusal": None}
        completion_tokens = len(words)
    prompt_tokens = sum(toy_tokens(m["content"]) for m in msgs)
    response = {"id": f"chatcmpl-standin-{state['n']:04d}", "object": "chat.completion", "created": 1_700_000_000,
                "model": req["model"] + "-standin",
                "choices": [{"index": 0, "message": message, "logprobs": None, "finish_reason": finish}],
                "usage": {"prompt_tokens": prompt_tokens, "completion_tokens": completion_tokens,
                          "total_tokens": prompt_tokens + completion_tokens,
                          "prompt_tokens_details": {"cached_tokens": 0},
                          "completion_tokens_details": {"reasoning_tokens": 0}}}
    return 200, out_headers, json.dumps(response).encode()

import json, random

def post_chat(api_key, body, state, path="/v1/chat/completions", max_attempts=4, rng=None):
    """A defensive raw client. Returns a summary dict. Time is simulated: waits are recorded, not slept."""
    rng = rng or random.Random(0)
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json",
               "X-Client-Request-Id": "demo-0001"}
    waits = []
    for attempt in range(1, max_attempts + 1):
        status, rh, raw = standin("POST", path, headers, json.dumps(body).encode(), state)
        data = json.loads(raw)
        if status == 200:
            choice = data["choices"][0]
            text = choice["message"]["content"] or ""              # content can be null
            return {"status": 200, "attempts": attempt, "waits": waits, "request_id": rh["x-request-id"],
                    "text": text, "refusal": choice["message"]["refusal"],
                    "finish_reason": choice["finish_reason"], "usage": data["usage"]}
        err = data["error"]
        retryable = status in (429, 500, 503) and err["code"] != "credit_balance_exhausted"
        if not retryable or attempt == max_attempts:
            return {"status": status, "attempts": attempt, "waits": waits, "request_id": rh["x-request-id"],
                    "error": f"{err['type']} / {err['code']} / param={err['param']}: {err['message']}"}
        if "Retry-After" in rh:
            wait = float(rh["Retry-After"])                         # the server's number wins
        else:
            wait = rng.uniform(0, min(8.0, 0.5 * 2 ** (attempt - 1)))    # full jitter, cap 8 s
        waits.append(round(wait, 2))

body = {"model": "demo-model", "messages": [{"role": "system", "content": "Answer in one line."},
                                            {"role": "user", "content": "What is the capital of France ?"}]}
cases = [
    ("1 ok",                     "sk-test", body, {}),
    ("2 length cut",             "sk-test", {**body, "max_completion_tokens": 4}, {}),
    ("3 refusal (content null)", "sk-test", {**body, "messages": [{"role": "user", "content": "forbidden request"}]}, {}),
    ("4 revoked key",            "sk-revoked", body, {}),
    ("5 missing messages",       "sk-test", {"model": "demo-model"}, {}),
    ("6 wrong path",             "sk-test", body, {"path": "/v1/chat/completion"}),
    ("7 429 then ok, Retry-After 2", "sk-test", body, {"script": [(429, {"Retry-After": "2"}, "rate_limit_exceeded")]}),
    ("8 503 twice then ok, no hint", "sk-test", body, {"script": [(503, {}, "server_is_overloaded")] * 2}),
    ("9 429 balance exhausted",  "sk-test", body, {"script": [(429, {}, "credit_balance_exhausted")]}),
]
for name, key, b, opt in cases:
    state = {"script": list(opt.get("script", []))}
    r = post_chat(key, b, state, path=opt.get("path", "/v1/chat/completions"))
    print(f"{name:<30} -> {r['status']} after {r['attempts']} attempt(s), waits {r['waits']}")
    if r["status"] == 200:
        print(f"    text={r['text']!r} refusal={r['refusal']!r} finish={r['finish_reason']} usage={r['usage']['prompt_tokens']}+{r['usage']['completion_tokens']}={r['usage']['total_tokens']} id={r['request_id']}")
    else:
        print(f"    {r['error']}")
```

**Output (from the local stand-in, not from the provider):**

```text
1 ok                           -> 200 after 1 attempt(s), waits []
    text='Stand-in reply to: What is the capital of France ?' refusal=None finish=stop usage=11+10=21 id=req_standin_0001
2 length cut                   -> 200 after 1 attempt(s), waits []
    text='Stand-in reply to: What' refusal=None finish=length usage=11+4=15 id=req_standin_0001
3 refusal (content null)       -> 200 after 1 attempt(s), waits []
    text='' refusal="I can't help with that." finish=stop usage=2+5=7 id=req_standin_0001
4 revoked key                  -> 401 after 1 attempt(s), waits []
    invalid_request_error / invalid_api_key / param=None: Incorrect API key provided.
5 missing messages             -> 400 after 1 attempt(s), waits []
    invalid_request_error / missing_required_parameter / param=messages: Missing required parameter: 'messages'.
6 wrong path                   -> 404 after 1 attempt(s), waits []
    invalid_request_error / None / param=None: Unknown URL (POST /v1/chat/completion).
7 429 then ok, Retry-After 2   -> 200 after 2 attempt(s), waits [2.0]
    text='Stand-in reply to: What is the capital of France ?' refusal=None finish=stop usage=11+10=21 id=req_standin_0002
8 503 twice then ok, no hint   -> 200 after 3 attempt(s), waits [0.42, 0.76]
    text='Stand-in reply to: What is the capital of France ?' refusal=None finish=stop usage=11+10=21 id=req_standin_0003
9 429 balance exhausted        -> 429 after 1 attempt(s), waits []
    rate_limit_error / credit_balance_exhausted / param=None: scripted 429
```

Case 1 is the happy path: status 200, a request id, the text, `finish_reason` of `stop`, and a usage line of 11 prompt tokens plus 10 completion tokens for 21 in total (a toy count). Case 2 caps the answer at 4 tokens and shows the field that matters most after the text itself: `finish_reason` is `length`, and the text ends in mid-sentence ("Stand-in reply to: What"). A client that never reads `finish_reason` will show that fragment to a user as if it were a finished answer. Case 3 shows the null content: the model declined, `content` is `None`, and the text lives in `refusal`. The client's `or ""` is the difference between an empty string and an `AttributeError` on `.strip()`. The reference page for the chat endpoint types `content` and `refusal` as string or null, and lists `stop`, `length`, `tool_calls` and `content_filter` as the `finish_reason` values (plus the deprecated `function_call`).

Cases 4 to 6 are the three caller's-fault errors, and none is retried: a revoked key gives 401, a body without `messages` gives 400 with `param` set to the missing field, and a misspelt path gives 404. Case 7 is the first retry decision: a 429 whose `Retry-After` is 2 gives one recorded wait of 2.0 seconds (the server's number overrides the client's own schedule) and then a success on the second attempt. Case 8 has no hint, so the client falls back to full jitter: two 503s produce waits of 0.42 s and 0.76 s, and the third attempt succeeds. Case 9 is the trap from Section 2: a 429 with `credit_balance_exhausted` is returned after one attempt and zero waits, because no amount of waiting refills a balance.

---

## 5. Practical CLI Workflows: Seeing What an SDK Really Sends

These ran on this machine on 2026-12-25 in a virtual environment with Python 3.12.14, `openai` 3.76.1 and `tiktoken` 0.14.0. The programs of Sections 3 and 4 ran with Python 3.13.14. The server below is the same `standin` function from Section 4, wrapped in the standard library's `http.server` so that a real client can reach it over a real TCP connection on `127.0.0.1`. Nothing leaves the machine and the "key" is a made-up string.

### Step 1: put the stand-in on a port

```python
"""Serve the stand-in over real HTTP on localhost so that a real SDK or curl can talk to it."""
import json, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from standin import standin

STATE = {"script": []}
SEEN = []                                    # what the server received, for printing

class Handler(BaseHTTPRequestHandler):
    def _handle(self):
        n = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(n)
        SEEN.append({"method": self.command, "path": self.path, "headers": dict(self.headers), "body": body})
        status, headers, out = standin(self.command, self.path, dict(self.headers), body, STATE)
        self.send_response(status)
        for k, v in {**headers, "Content-Length": str(len(out))}.items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(out)
    do_POST = do_GET = _handle
    def log_message(self, *a):
        pass

def start(port=8765):
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv
```

The wrapper keeps a list of everything the server received (`SEEN`), so the next program can show the request exactly as it arrived. It is not safe for anything but a lesson: no TLS, no limits, one global state.

### Step 2: point the official SDK at it and read the request

The SDK reads its key from the `OPENAI_API_KEY` environment variable by default, per the quickstart; here the key is passed explicitly and `base_url` points at the local server. `with_raw_response` returns the HTTP response with headers before parsing it.

```python
import json, time, openai, tiktoken
from openai import OpenAI
import server

srv = server.start(8765)
print("openai", openai.__version__, "| tiktoken", tiktoken.__version__)
client = OpenAI(base_url="http://127.0.0.1:8765/v1", api_key="sk-test-not-a-real-key")
msgs = [{"role": "system", "content": "Answer in one line."},
        {"role": "user", "content": "What is the capital of France ?"}]

# 1. the request the SDK serialised, as the server received it
raw = client.chat.completions.with_raw_response.create(model="demo-model", messages=msgs, max_completion_tokens=20)
seen = server.SEEN[-1]
print(f"\n{seen['method']} {seen['path']}")
for k, v in seen["headers"].items():
    if k.lower() in ("content-type", "accept", "user-agent", "content-length", "authorization") or k.lower().startswith("x-stainless-lang") or k.lower() == "x-stainless-package-version":
        print(f"  {k}: {'Bearer sk-te...' if k.lower() == 'authorization' else v}")
print("  body:", seen["body"].decode())

# 2. the response: headers, then the parsed object
print("\nresponse headers:", {k: v for k, v in raw.headers.items() if k.lower() in ("x-request-id", "openai-processing-ms", "openai-version")})
completion = raw.parse()
print("type:", type(completion).__name__, "| request id from the SDK:", completion._request_id)
print("content:", completion.choices[0].message.content, "| finish:", completion.choices[0].finish_reason)
print("usage:", completion.usage.prompt_tokens, completion.usage.completion_tokens, completion.usage.total_tokens)

# 3. errors become typed exceptions
for label, kw in (("revoked key", {"api_key": "sk-revoked"}), ("missing messages", {})):
    c = OpenAI(base_url="http://127.0.0.1:8765/v1", api_key=kw.get("api_key", "sk-test"), max_retries=0)
    try:
        if label == "missing messages":                  # a body the SDK's typed method would not let us send
            c.post("/chat/completions", body={"model": "demo-model"}, cast_to=object)
        else:
            c.chat.completions.create(model="demo-model", messages=msgs)
    except openai.APIStatusError as e:
        print(f"{label}: {type(e).__name__} status={e.status_code} code={e.code} param={e.param} type={e.type} request_id={e.request_id}")

# 4. retries: the SDK retries a 429 by itself (default max_retries=2) and honours Retry-After
server.STATE["script"] = [(429, {"Retry-After": "1"}, "rate_limit_exceeded")]
n0 = len(server.SEEN); t0 = time.time()
client.chat.completions.create(model="demo-model", messages=msgs)
print(f"\nscripted 429 with Retry-After 1, default max_retries: {len(server.SEEN) - n0} requests reached the server, took {time.time() - t0:.1f} s, no exception")
server.STATE["script"] = [(429, {"Retry-After": "1"}, "rate_limit_exceeded")]
n0 = len(server.SEEN)
try:
    client.with_options(max_retries=0).chat.completions.create(model="demo-model", messages=msgs)
except openai.RateLimitError as e:
    print(f"same failure with max_retries=0: {len(server.SEEN) - n0} request, raised {type(e).__name__}(status={e.status_code}, code={e.code})")
print("SDK defaults: max_retries =", client.max_retries, "| timeout =", client.timeout)

# 5. the toy token count against a real tokenizer
enc = tiktoken.get_encoding("o200k_base")
for m in msgs:
    print(f"{m['role']:<7} words={len(m['content'].split()):>2}  o200k_base tokens={len(enc.encode(m['content']))}")
srv.shutdown()
```

**Output (the SDK is real, the server is the local stand-in):**

```text
openai 3.76.1 | tiktoken 0.14.0

POST /v1/chat/completions
  authorization: Bearer sk-te...
  accept: application/json
  content-type: application/json
  user-agent: OpenAI/Python 3.76.1
  x-stainless-lang: python
  x-stainless-package-version: 3.76.1
  Content-Length: 172
  body: {"model":"demo-model","messages":[{"role":"system","content":"Answer in one line."},{"role":"user","content":"What is the capital of France ?"}],"max_completion_tokens":20}

response headers: {'x-request-id': 'req_standin_0001', 'openai-processing-ms': '12', 'openai-version': '2020-10-01'}
type: ChatCompletion | request id from the SDK: req_standin_0001
content: Stand-in reply to: What is the capital of France ? | finish: stop
usage: 11 10 21
revoked key: AuthenticationError status=401 code=invalid_api_key param=None type=invalid_request_error request_id=req_standin_0002
missing messages: BadRequestError status=400 code=missing_required_parameter param=messages type=invalid_request_error request_id=req_standin_0003

scripted 429 with Retry-After 1, default max_retries: 2 requests reached the server, took 1.0 s, no exception
same failure with max_retries=0: 1 request, raised RateLimitError(status=429, code=rate_limit_exceeded)
SDK defaults: max_retries = 2 | timeout = Timeout(connect=5.0, read=600, write=600, pool=600)
system  words= 4  o200k_base tokens=5
user    words= 7  o200k_base tokens=7
```

Read it from the top. The SDK sent `POST /v1/chat/completions` with a JSON body in which your keyword arguments appear as fields: `model`, `messages` and `max_completion_tokens`. The `Authorization` header carries the key (masked in the printout) and the `User-Agent` names the SDK and its version, which is useful when you try to tell which of your services sent a request. The response side shows the three debugging headers; the SDK exposes the request id as `completion._request_id` and, on errors, as `e.request_id`. Log it on every call, success or failure: the provider's overview page recommends exactly that.

The error block shows how the SDK turns status codes into typed exceptions. A 401 is an `AuthenticationError` and a 400 is a `BadRequestError`, and both are subclasses of `APIStatusError`, with `status_code`, `code`, `param`, `type` and `request_id` filled from the `error` object of the body. That mapping is in the SDK's source (`_client.py`, `_make_status_error`), which unwraps `body["error"]` before building the exception. The retry block shows two defaults, also read from the source (`_constants.py`): `DEFAULT_MAX_RETRIES = 2` and a timeout of 600 seconds with a 5-second connect limit (the `Timeout(connect=5.0, read=600, ...)` in the output). With the defaults, the scripted 429 was retried once without any exception, after the 1 second the server asked for, and two requests reached the server. With `max_retries=0` the same failure raises `RateLimitError`. Reading `_base_client.py`, the SDK treats 408, 409, 429 and any status of 500 or more as retryable unless the response carries `x-should-retry: false`, honours a `Retry-After` of up to two minutes, and otherwise sleeps 0.5 seconds doubled per retry (capped at 8 seconds) with a random reduction of up to 25%. Two things follow. A 600-second read timeout is far too long for a request a user is waiting on, so set your own. And since the SDK retries by itself, a retry loop of your own on top would multiply attempts: the 503 section of the error-codes page says to use one retry loop with a deadline and, if your application handles retries, to disable the SDK's.

The last lines compare the toy count with a real tokenizer. The system message has 4 words and 5 `o200k_base` tokens; the user message has 7 words and 7 tokens. Counting words is a rough guide for plain English, and it is a poor one for code, numbers, or other languages. (`o200k_base` is an encoding that `tiktoken` ships. This lesson does not say which model uses which encoding; that belongs to the model's own documentation.) The number that is billed is the `usage` the server returns, never your own estimate.

### Step 3: the same call with curl

With the server running on port 8766 in another terminal:

```bash
curl -s -i http://127.0.0.1:8766/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer sk-test-not-a-real-key" \
  -H "X-Client-Request-Id: lesson-00-demo" \
  -d '{"model":"demo-model","messages":[{"role":"user","content":"ping"}],"max_completion_tokens":5}'
```

**Output:**

```text
HTTP/1.0 200 OK
Server: BaseHTTP/0.6 Python/3.12.14
Date: Fri, 25 Dec 2026 17:16:58 GMT
content-type: application/json
x-request-id: req_standin_0001
openai-processing-ms: 12
openai-version: 2020-10-01
Content-Length: 448

{"id": "chatcmpl-standin-0001", "object": "chat.completion", "created": 1700000000, "model": "demo-model-standin", "choices": [{"index": 0, "message": {"role": "assistant", "content": "Stand-in reply to: ping", "refusal": null}, "logprobs": null, "finish_reason": "stop"}], "usage": {"prompt_tokens": 1, "completion_tokens": 4, "total_tokens": 5, "prompt_tokens_details": {"cached_tokens": 0}, "completion_tokens_details": {"reasoning_tokens": 0}}}
```

This is what the SDK does with the typing and retries stripped away. `curl -i` prints the status line and the headers before the body, and the body is the JSON object. When a call fails in production, `curl -i` against the same URL, key and body is the quickest way to tell a client bug from a server problem. (The `Server:` and `Date:` lines belong to Python's `http.server`; a real provider's headers differ.) A second command shows the status alone, with `-w "%{http_code}"`:

```bash
curl -s -o /dev/null -w "HTTP %{http_code}\n" http://127.0.0.1:8766/v1/chat/completions \
  -H "Authorization: Bearer sk-revoked" -d '{}'
```

```text
HTTP 401
```

The check on the environment is also worth making a habit, and it does not print the secret. This one-liner reports whether the variable is set and how long it is, never the value:

```bash
python -c "import os; k=os.environ.get('OPENAI_API_KEY',''); print('OPENAI_API_KEY set, length', len(k)) if k else print('OPENAI_API_KEY is not set')"
```

On this machine it prints `OPENAI_API_KEY is not set`, which is the reason the lesson uses a stand-in.

---

## 6. Going Deeper: What the Reference Pages Add

**The first example is no longer a chat completion.** The provider's quickstart (read 2026-12-25) installs the SDK with `pip install openai`, reads the key from `OPENAI_API_KEY`, and makes its first request with `client.responses.create(model=..., input="Write a one-sentence bedtime story about a unicorn.")`, then prints `response.output_text`. The Responses API is Lesson 02. The chat completions endpoint of this lesson is still documented, and the shape you learn here is the one the `base_url` option of the SDK lets you aim at any server that speaks it, which is what Step 2 does. A response from the Responses API has an `output` list whose items may be a message, a function call, or other types, rather than `choices`.

**The chat reference is a moving target, so read its deprecations.** On the chat endpoint's reference page (read 2026-12-25): `max_tokens` is deprecated in favour of `max_completion_tokens`, which covers visible output and reasoning tokens, and reasoning models reject `max_tokens`; the `developer` role replaces `system` on current reasoning models; `n` ranges from 1 to 128 but newer models reject an explicit `n`; `seed` is described as best-effort determinism; `stop` takes up to four strings and is to be omitted for some models; and `functions` and `function_call` are deprecated in favour of `tools` and `tool_choice`. Every one of these is a case of the same lesson: **a parameter that worked last year can be rejected by this year's model**, and the error is a 400 whose `error.param` names it. Lesson 01 goes through the parameters, Lesson 05 through the reasoning ones.

**The response carries more than text.** The page lists, at the top level of the response: `id`, `object` (always `chat.completion`), `created` (Unix seconds), `model`, `choices`, `usage`, `service_tier` (the tier actually used), and an optional `system_fingerprint`, which together with `seed` lets you notice that the backend changed. In `usage`, besides `prompt_tokens`, `completion_tokens` and `total_tokens`, there are `prompt_tokens_details` (with `cached_tokens`, and audio and image counts) and `completion_tokens_details` (with `reasoning_tokens` and prediction counters). The stand-in returns only two of these detail fields. A cost model that ignores `cached_tokens` and `reasoning_tokens` cannot reconcile with the bill.

**Pin the model name you test.** The overview page says model behaviour can change between snapshots, so to keep prompts behaving the same you should use a pinned model version and run evals, and it names a deprecations page for shutdown dates. The quickstart's example used a particular model name on the day it was read; this lesson uses the placeholder `demo-model` because a name written into a lesson would go stale. Lesson 04 treats families and generations.

**Keys are credentials.** The overview page says not to expose a key in client-side code such as browsers or apps and to load it from an environment variable or a key management service on the server. It also says key changes can take up to 15 minutes to take effect, although revocations typically take effect within seconds. That sentence is the whole answer to "what do I do when a key leaks": revoke it first, then clean the history. An environment variable is not a vault; it keeps the key out of the repository, not out of a process listing.

**Rate-limit headers exist and are numerous.** The overview page names `x-ratelimit-limit-requests`, `x-ratelimit-limit-tokens`, `x-ratelimit-remaining-requests`, `x-ratelimit-remaining-tokens`, `x-ratelimit-reset-requests` and `x-ratelimit-reset-tokens`, plus project-token variants, and it points to the rate-limit guide for how they are computed. The error-codes page, by contrast, documents only `Retry-After`, `Retry-After-Ms` and `x-should-retry`. Treat the first group as telemetry to log and graph and the second as instructions your retry code must obey. Lesson 16 covers limits and quotas.

**Header size.** The page asks that the total size of all request headers stay under 64 KiB, and custom header values at 60 KiB or less combined. It is unlikely to matter until someone puts a long trace context into a header.

**What a hosted call cannot promise.** The `seed` parameter is best-effort, the provider can change a backend behind a model name, and a 200 does not mean the content is right. The status line tells you the *request* worked. Whether the *answer* is acceptable is a second question, and the evaluation-harness track of this course is about asking it systematically.

---

## 7. Hands-On Lab: Call, Break, Retry, Price

**Goal.** By the end you will have run a stand-in server and a client, seen each class of failure, and changed the retry rule yourself. No account is needed.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Step 3 needs `pip install openai tiktoken` in a virtual environment.

### Step 1: run the nine cases

Run the program of Section 4. For each of the nine cases, write down before reading the explanation whether the client retries and why. The output of case 3 is the one people get wrong.

### Step 2: price your own call

Open the program of Section 3. Replace the two prices with a price table from a provider page you open yourself, and replace the token counts with the `usage` numbers from case 1 of Section 4 (the stand-in's toy counts are fine). Write down the cost of one call and of 1,000 calls.

### Change one thing and predict

In the Section 4 program, change `max_attempts=4` to `max_attempts=2` in `post_chat`. **Predict** the final status, the number of attempts and the recorded waits for case 8 (two 503s and then a success), and for case 7 (one 429 and then a success).

<details>
<summary>Answer</summary>

Case 8 now fails: the client makes attempt 1 (503), records a wait of 0.42 s, makes attempt 2 (503), and since `attempt == max_attempts` it returns the 503 error. The summary line reads `503 after 2 attempt(s), waits [0.42]`, and the error text is `server_error / server_is_overloaded / param=None: scripted 503`. Case 7 is unchanged, because one retry is enough: `200 after 2 attempt(s), waits [2.0]`. The lesson of the experiment is that the retry limit is a policy about the *worst* case. A limit of 2 attempts survives one hiccup and gives up on two in a row, and where to draw that line depends on how long your user can wait.
</details>

### Step 3: read the SDK's request yourself

Create the virtual environment, install the two packages, save `standin.py`, `server.py` and `progC.py` from this lesson (`standin.py` is the first half of the Section 4 program, up to the end of `standin`), and run `progC.py`. Then change `max_completion_tokens=20` to `max_completion_tokens=3` and look at `finish_reason`, and add `extra_headers={"X-Client-Request-Id": "my-first-call"}` to the first call and find the header in the server's printout.

### Step 4: make the client obey the docs

The error-codes page says that `x-should-retry: false` means do not retry, and that for a 503 you look at `Retry-After-Ms` before `Retry-After`. The Section 4 client does neither. Read the page's paragraph on 503 again and write down, in order, the rules it gives.

### Stretch

Add both rules to `post_chat`, add a scripted case for each to the stand-in, and show that your client waits exactly the number of milliseconds the stand-in asked for and stops at once on `x-should-retry: false`. Then add a deadline: a total wait budget after which the client gives up even if attempts remain. No solution is given.

### What you should have noticed

A 200 is not the same as a usable answer: `finish_reason` and a null `content` decide that. Three failures that look alike (401, 429, 503) need three different responses, and the 429 splits again by its `error.code`. The SDK already retries, so your own loop either replaces it or sits on top of it and multiplies attempts. And the token count that costs money is the server's `usage`, not your word count.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, each with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Every retry of a 429 fails at once.</b></summary>

**Situation.** An alert says a service receives HTTP 429. The client retries with backoff, and every retry also gets a 429.

**Question.** What is the first thing to look at?

**Answer.** `error.code` in the body, not the status. If it is a plain rate-limit code, the cause is rate and the fix is pacing, a lower concurrency, or a higher tier. If it is `credit_balance_exhausted` or one of the spend-limit or usage-limit codes listed in Section 2, the retry loop is the bug: stop retrying on those codes, and alert a human. A pass looks like: rate-limit 429s retry with a delay and eventually succeed, balance 429s fail on the first attempt and page someone. A fail looks like five identical failures spaced by backoff.
</details>

<details>
<summary><b>Checkpoint 2: The code works in tests and raises on `None` in production.</b></summary>

**Situation.** A line such as `response.choices[0].message.content.strip()` raises `AttributeError: 'NoneType' object has no attribute 'strip'` on a small share of requests.

**Question.** Why, and what do you check?

**Answer.** The reference page types `content` as a string or null, and `refusal` as a string or null: a refusal fills `refusal` and leaves `content` null. Function and tool calls (Lesson 06) leave it null as well, with the calls in `tool_calls`. Check three fields on every response before touching the text: `message.refusal`, `message.tool_calls` and `finish_reason` (`length` means the text was cut). The stand-in's case 3 reproduces the null content, and case 2 reproduces `length`. A pass is a test with both cases that returns a message to the caller instead of raising.
</details>

<details>
<summary><b>Checkpoint 3: A call timed out and support asks for an identifier.</b></summary>

**Situation.** A user reports a call that hung for 30 seconds and returned nothing. Your logs have no `x-request-id`, because no response arrived.

**Question.** What identifier can still help, and how do you make sure it exists next time?

**Answer.** The one you generated yourself: `X-Client-Request-Id`. The overview page says to set it explicitly (a unique ASCII value of at most 512 characters, such as a UUID or an internal trace id) and that OpenAI logs it for chat completions, embeddings and responses, so support can check whether and when the request was received. Next time: generate the id before the call, send it, and write it to your own log line together with the start time, the model name and the timeout. After the call, add `x-request-id` and `usage` to the same line. A pass is a log line in which every call has a client id and, when a response arrived, a server id. Note that this is a correlation tool and does not deduplicate: a retry that reuses the id is still a second request.
</details>

---

## Key takeaways

- **What is a hosted LLM API call?** One stateless HTTPS POST: a JSON body with `model` and the full `messages` list, a `Bearer` key in `Authorization`, and a JSON object back. Nothing is remembered between calls unless you resend it or use a stateful API (Lesson 02).
- **What must you check besides the status code?** `finish_reason` (a `length` is a cut answer), a null `content` (a refusal or a tool call) and `usage`. In the stand-in, a 4-token cap gave `finish_reason` of `length` and the text "Stand-in reply to: What".
- **Which errors should a client retry?** 429 (only when `error.code` is a rate limit, not a balance or spend limit), 500 and 503, with `Retry-After-Ms` and `Retry-After` first and jittered backoff otherwise. Never retry 400, 401, 403 or 404 unchanged.
- **Why jitter?** Fixed delays make clients that failed together retry together: with 48 clients and a 1 s delay all 48 retries landed in one 100 ms window, against at most 9 with a uniform 0 to 1 s wait.
- **Which header helps when no response arrived?** `X-Client-Request-Id`: client-supplied, ASCII, at most 512 characters, logged by OpenAI for chat completions, embeddings and responses. It is for correlation, not idempotency.
- **What does the official SDK already do?** It retries 408, 409, 429 and 5xx up to `max_retries` (default 2) with a 0.5 s doubling delay capped at 8 s and honours `Retry-After` up to two minutes; its default read timeout is 600 s. Set your own timeout and do not stack a second retry loop on top.
- **Why is the bill not the answer length?** Input and output are priced separately and the history is resent on every call: in the made-up price table, a fivefold larger input took 50,000 daily calls from $50.00 to $106.00.
- **How do you test client code without a key?** Run a local stand-in that follows the documented shape and point the SDK at it with `base_url`. It tests your handling of every field and error, and it tests nothing about the quality of a real model's answers.

## Glossary: terms in one line

- **endpoint**: the URL and method a call goes to, for example `POST /v1/chat/completions`.
- **Bearer token**: a secret sent in `Authorization: Bearer ...` that identifies the caller to the server.
- **stateless**: the server keeps nothing between calls, so each call must carry everything the model needs.
- **finish_reason**: the field that says why generation ended (`stop`, `length`, `tool_calls`, `content_filter`).
- **refusal**: the message field that is filled, with `content` left null, when the model declines.
- **usage**: the token counts the server reports for a call; the basis of the bill.
- **x-request-id**: the id the server returns for each request, to be logged and quoted to support.
- **X-Client-Request-Id**: an optional id the client sends so a request can be found even when no response arrived.
- **backoff with jitter**: waiting longer after each failure by a random amount so that failed clients do not retry in lockstep.
- **stand-in server**: a local program that returns responses in a provider's documented shape, used to test a client without the provider.

---

## Further Reading & Sources

All opened on 2026-12-25 for this lesson.

- [OpenAI API reference: overview](https://developers.openai.com/api/reference/overview) - authentication, `OpenAI-Organization` and `OpenAI-Project`, debugging headers (`x-request-id`, `openai-processing-ms`, `X-Client-Request-Id`), rate-limit header names, header size, backwards compatibility.
- [OpenAI API reference: chat completions](https://developers.openai.com/api/reference/resources/chat) - request parameters, response and `usage` fields, `finish_reason` values, deprecations. Only the first part of this long page was read.
- [OpenAI guide: error codes](https://developers.openai.com/api/docs/guides/error-codes) - the causes and fixes for 400, 401, 403, 404, 429, 500 and 503, `Retry-After`, `Retry-After-Ms` and `x-should-retry`.
- [OpenAI quickstart](https://developers.openai.com/api/docs/quickstart) - installing the SDK, the key in `OPENAI_API_KEY`, the first request with the Responses API.
- The source of the `openai` Python package, version 3.76.1, files `_constants.py`, `_base_client.py` and `_client.py`, read from the installed package for the retry, timeout and exception mapping.

---

## Next

Continue to **[01-chat-completions-deep-dive](../01-chat-completions-deep-dive/README.md)** for the request parameters one at a time: roles, temperature, `top_p`, token limits, stop sequences and what each one changes.
