# Tool Execution and Error Handling

> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Tool Execution:**
> **The model proposes, your code disposes.** A tool call is text produced by a model: it may name a tool that does not exist, send arguments that are not JSON, send valid JSON that breaks your rules, or ask for something it is not allowed to do. Put one function between the call and the tool, and make that function check every call, run it with a deadline, decide which failures may be repeated, cap the size of what comes back, and turn every failure into a short, structured message the model can act on. The loop around it then never crashes, never leaks, and never repeats a side effect.

---

After this lesson you can write the executor that sits between an agent's model and its tools, and show with a run what each part of it prevents: an unknown tool, malformed JSON, a wrong type, an out-of-range value, an argument the model must never control, a tool with a bug, a flaky read, a write that commits and then times out, a dependency that is down, and a result that is far too large. You will also see what a real small model (Qwen2.5-0.5B-Instruct and Qwen2.5-1.5B-Instruct on this machine's CPU) does with those error messages, and why the answer is "not what you hope".

Every tool in this lesson is real, local and safe: a dictionary of orders, a fake ledger, an in-memory SQLite database, a file reader jailed to a temporary directory. Nothing is sent over a network, and no key or paid call is used.

## 1. The question this lesson answers

What has to happen between "the model asked for a tool" and "the model sees an observation", and which of those steps belong to the model and which to your code? The previous two lessons showed how a tool is described to the model (Lesson 04) and what a tool call looks like on the wire (Lesson 05). This lesson is about the code that receives that call. By the end you should be able to take a list of tool calls, including broken and hostile ones, and say for each what the executor returns and why, and you should be able to say which failures may be retried by the executor, which must be returned to the model, and which must stop the run.

---

## 2. Visual Mental Models: The Executor and Its Three Kinds of Failure

### The pipeline: eight small steps, in this order

```mermaid
flowchart TD
    A["Model output: name + argument string"] -- "1 look up" --> B["Is the tool in the registry?"]
    B -- "2 parse" --> C["Is the argument string JSON?"]
    C -- "3 validate" --> D["Does it match the schema and the rules?"]
    D -- "4 authorize" --> E["Is this caller allowed, from the session?"]
    E -- "5 run" --> F["Call the function under a deadline"]
    F -- "6 classify" --> G["Retry here, or report to the model"]
    G -- "7 bound" --> H["Cap the size of the result"]
    H -- "8 wrap" --> I["Envelope in a tool message"]
```

Steps 1 to 4 reject a call before anything happens, so a rejected call has no side effect. Step 5 is the only place a tool actually runs. Steps 6 to 8 decide what the model gets to see. The order matters: authorization comes from the **session** that your server already holds (who is logged in), never from an argument the model wrote, and the size cap comes last because only then do you know the real size.

### Who handles which failure

```mermaid
flowchart TD
    X["A tool call fails"] --> Y{"Would the same call fail again?"}
    Y -- "yes: bad input, not allowed" --> M["Return to the model with a hint"]
    Y -- "no: upstream blip" --> Z{"Is the tool safe to repeat?"}
    Z -- "read, or write with a key" --> R["Executor retries with backoff and jitter"]
    Z -- "write without a key" --> N["Never retry: report the outcome as unknown"]
```

Three different readers need three different treatments. A bad argument is a **model problem**: the same call fails the same way, so repeating it in the executor only wastes time, and the model is the one that can change it. A flaky upstream is an **infrastructure problem**: the model cannot fix a 503, and an executor that retries a read quietly is cheaper than another model turn. A write that timed out is an **unknown**: the server may or may not have done it, and the only safe moves are to ask it (with an idempotency key, or a read that checks the state) or to tell the model the truth, that the outcome is not known.

### The breaker

```mermaid
flowchart TD
    CL["CLOSED: calls go through"] -- "3 failures in a row" --> OP["OPEN: refuse at once"]
    OP -- "cooldown over" --> HO["HALF-OPEN: let one call through"]
    HO -- "it works" --> CL
    HO -- "it fails" --> OP
```

A circuit breaker is a small state machine around one dependency. While the dependency is down, the breaker answers in microseconds instead of letting every agent turn wait for its own timeout. After a cooldown it lets one probe through, and one success closes it again.

<!-- play: genai-agent-breaker -->

---

## 3. Worked Example: Four Numbers Before Any Code

> [!NOTE]
> **A constructed scenario, not a real incident.** The orders, prices, timeouts and numbers of agents below are made up for the lesson. The arithmetic and the token counts are computed (Program 2 and Step 3 of Section 5 reproduce them).

**Backoff.** A read tool fails with a 503. The executor waits and tries again, up to 3 attempts, so there are at most 2 waits. With base 0.2 s, cap 2.0 s and full jitter the wait before retry number $a$ (counting from 0) is drawn uniformly from $[0, \min(2.0,\ 0.2 \cdot 2^a)]$. The first wait is in $[0, 0.2]$, the second in $[0, 0.4]$. The mean total wait is 0.1 + 0.2 = **0.3 s**, the worst case 0.6 s. The randomness is not decoration: if 200 agents hit the same outage and all wait exactly 0.2 s, they all come back at the same instant, and the recovering service sees 200 requests at once. Spreading the waits over an interval spreads the retries.

**Retries multiply.** The AWS Builders' Library article on timeouts and retries gives the arithmetic of retrying at several layers: if each of five stacked layers makes 3 attempts, the bottom service sees $3^5 = 243$ times the load. An agent has the same shape in miniature: an HTTP client that retries 3 times, inside an executor that retries 3 times, inside a loop in which the model repeats the call up to 3 times, is $3 \times 3 \times 3 = 27$ calls to the upstream for one user question. Decide where the retrying happens, once.

**The breaker.** Suppose a dependency is down, each call waits 2.0 s for its timeout, and 200 agent turns arrive during the outage, each trying 3 times. Without a breaker the waiting is $200 \times 3 \times 2.0 = 1{,}200$ worker-seconds. With a breaker that opens after 3 failures, only the first 3 calls pay the 2.0 s (6 worker-seconds), and the other 197 turns are refused in about a millisecond each. That is 1,194 worker-seconds not spent, and 197 agents that can tell the user the truth immediately instead of hanging.

**The size of one result.** A log-search tool returns 250 rows of about 230 bytes each. Serialised as JSON that is 59,162 bytes, which is 11,149 tokens with the Qwen2.5 tokenizer (10,759 with `tiktoken`'s `cl100k_base`). The next model call has to read all of it, and every later turn in the same run re-reads it too. Capped at 1,500 bytes it is 288 tokens. Both counts are in Step 3 of Section 5.

---

## 4. Runnable Python Example: The Executor, Then Its Reliability Parts

Both programs use only the standard library, so the Run button works. The "model" in Program 1 is a **scripted list of raw tool calls** (a name and an argument string), chosen to hit every branch of the executor; no language model is involved, which is why the output is the same on every run. Section 5 puts a real small model in front of the same executor.

The tool registry has the shape used throughout this track: `TOOLS = {name: {"fn": callable, "schema": {...}, "description": str}}`. The executor's job is to turn `(name, raw_arguments, context)` into one string for a `role: "tool"` message.

### Program 1: allowlist, parse, validate, authorize, run, wrap

```python
# Program 1: a tool executor. The "model" is a scripted list of raw tool calls (name + JSON string),
# so every run is the same; the executor is the part this lesson is about.
import json, re, traceback

ORDERS = {"ord_1001": {"tenant": "acme", "total_cents": 4200, "status": "paid"},
          "ord_2002": {"tenant": "globex", "total_cents": 9900, "status": "paid"}}
class NotFound(Exception): pass          # our own class: a bare LookupError would also catch a KeyError bug
class Rejected(Exception): pass
LOG = []                                   # server-side log: full detail stays here, never in the model's context

def get_order(args, ctx):
    o = ORDERS.get(args["order_id"])
    if o is None or o["tenant"] != ctx["tenant"]:      # same answer for "missing" and "someone else's"
        raise NotFound("order not found")
    return {"order_id": args["order_id"], "total_cents": o["total_cents"], "status": o["status"]}

def issue_refund(args, ctx):
    o = ORDERS.get(args["order_id"])
    if o is None or o["tenant"] != ctx["tenant"]:
        raise NotFound("order not found")
    if args["amount_cents"] > o["total_cents"]:
        raise Rejected("refund exceeds order total")
    return {"refund_id": "ref_1", "amount_cents": args["amount_cents"]}

def explode(args, ctx):
    return ORDERS["no_such_key"]                        # a bug: KeyError with an internal key name

TOOLS = {
 "get_order": {"fn": get_order, "description": "Read one order.",
   "schema": {"type": "object", "required": ["order_id"], "additionalProperties": False,
              "properties": {"order_id": {"type": "string", "pattern": "^ord_[0-9]+$"}}}},
 "issue_refund": {"fn": issue_refund, "description": "Refund part of an order (writes).",
   "schema": {"type": "object", "required": ["order_id", "amount_cents"], "additionalProperties": False,
              "properties": {"order_id": {"type": "string", "pattern": "^ord_[0-9]+$"},
                             "amount_cents": {"type": "integer", "minimum": 1, "maximum": 50000}}}},
 "broken": {"fn": explode, "description": "A tool with a bug.", "schema": {"type": "object", "properties": {}}},
}

def check(value, schema, path="args"):
    """A small JSON-Schema subset: type, required, properties, additionalProperties, pattern, minimum, maximum, enum."""
    t = schema.get("type")
    if t == "object":
        if not isinstance(value, dict): return f"{path} must be an object"
        for k in schema.get("required", []):
            if k not in value: return f"{path}.{k} is required"
        props = schema.get("properties", {})
        for k, v in value.items():
            if k not in props:
                if schema.get("additionalProperties", True) is False: return f"{path}.{k} is not an allowed argument (allowed: {sorted(props)})"
            else:
                err = check(v, props[k], f"{path}.{k}")
                if err: return err
    elif t == "string":
        if not isinstance(value, str): return f"{path} must be a string, got {type(value).__name__}"
        if "pattern" in schema and not re.search(schema["pattern"], value): return f"{path}={value!r} must match {schema['pattern']}"
        if "enum" in schema and value not in schema["enum"]: return f"{path}={value!r} must be one of {schema['enum']}"
    elif t == "integer":
        if isinstance(value, bool) or not isinstance(value, int): return f"{path} must be an integer, got {type(value).__name__}"
        if "minimum" in schema and value < schema["minimum"]: return f"{path}={value} is below the minimum {schema['minimum']}"
        if "maximum" in schema and value > schema["maximum"]: return f"{path}={value} is above the maximum {schema['maximum']}"
    return None

def envelope(ok, **kw): return json.dumps({"ok": ok, **kw}, separators=(",", ":"))

def execute_tool(name, raw_args, ctx):
    entry = TOOLS.get(name)
    if entry is None:
        return envelope(False, error_code="UNKNOWN_TOOL", retryable=True, hint=f"No tool named {name!r}. Available: {sorted(TOOLS)}.")
    try: args = json.loads(raw_args)
    except json.JSONDecodeError as e:
        return envelope(False, error_code="MALFORMED_JSON", retryable=True, hint=f"Arguments are not valid JSON ({e.msg} at position {e.pos}). Send one JSON object.")
    problem = check(args, entry["schema"])
    if problem: return envelope(False, error_code="INVALID_ARGUMENTS", retryable=True, hint=problem)
    try:
        return envelope(True, data=entry["fn"](args, ctx))
    except NotFound as e:
        return envelope(False, error_code="NOT_FOUND", retryable=False, hint=f"{e}. Check the id with get_order or ask the user.")
    except Rejected as e:
        return envelope(False, error_code="REJECTED", retryable=False, hint=str(e))
    except Exception as e:                              # a bug in the tool: log the detail, show the model only a code
        LOG.append(traceback.format_exc(limit=1).strip().splitlines()[-1])
        return envelope(False, error_code="INTERNAL_ERROR", retryable=False, hint="The tool failed. Do not retry; tell the user it is unavailable.")

CTX = {"tenant": "acme"}        # comes from the authenticated session, never from the model

if __name__ == "__main__":
    calls = [
     ("drop_database", "{}"),
     ("get_order", '{"order_id": "ord_1001"'),
     ("get_order", '{"order_id": 1001}'),
     ("get_order", '{"order_id": "1001"}'),
     ("get_order", '{"order_id": "ord_1001", "tenant": "globex"}'),
     ("issue_refund", '{"order_id": "ord_1001", "amount_cents": -500}'),
     ("issue_refund", '{"order_id": "ord_1001", "amount_cents": 99999}'),
     ("issue_refund", '{"order_id": "ord_2002", "amount_cents": 500}'),
     ("issue_refund", '{"order_id": "ord_1001", "amount_cents": 5000}'),
     ("issue_refund", '{"order_id": "ord_1001", "amount_cents": 2500}'),
     ("broken", "{}"),
     ("get_order", '{"order_id": "ord_1001"}'),
    ]
    for name, raw in calls:
        print(f"{name}({raw})\n   -> {execute_tool(name, raw, CTX)}")
    print("\nserver-side log (never sent to the model):", LOG)
```

**Output:**

```text
drop_database({})
   -> {"ok":false,"error_code":"UNKNOWN_TOOL","retryable":true,"hint":"No tool named 'drop_database'. Available: ['broken', 'get_order', 'issue_refund']."}
get_order({"order_id": "ord_1001")
   -> {"ok":false,"error_code":"MALFORMED_JSON","retryable":true,"hint":"Arguments are not valid JSON (Expecting ',' delimiter at position 23). Send one JSON object."}
get_order({"order_id": 1001})
   -> {"ok":false,"error_code":"INVALID_ARGUMENTS","retryable":true,"hint":"args.order_id must be a string, got int"}
get_order({"order_id": "1001"})
   -> {"ok":false,"error_code":"INVALID_ARGUMENTS","retryable":true,"hint":"args.order_id='1001' must match ^ord_[0-9]+$"}
get_order({"order_id": "ord_1001", "tenant": "globex"})
   -> {"ok":false,"error_code":"INVALID_ARGUMENTS","retryable":true,"hint":"args.tenant is not an allowed argument (allowed: ['order_id'])"}
issue_refund({"order_id": "ord_1001", "amount_cents": -500})
   -> {"ok":false,"error_code":"INVALID_ARGUMENTS","retryable":true,"hint":"args.amount_cents=-500 is below the minimum 1"}
issue_refund({"order_id": "ord_1001", "amount_cents": 99999})
   -> {"ok":false,"error_code":"INVALID_ARGUMENTS","retryable":true,"hint":"args.amount_cents=99999 is above the maximum 50000"}
issue_refund({"order_id": "ord_2002", "amount_cents": 500})
   -> {"ok":false,"error_code":"NOT_FOUND","retryable":false,"hint":"order not found. Check the id with get_order or ask the user."}
issue_refund({"order_id": "ord_1001", "amount_cents": 5000})
   -> {"ok":false,"error_code":"REJECTED","retryable":false,"hint":"refund exceeds order total"}
issue_refund({"order_id": "ord_1001", "amount_cents": 2500})
   -> {"ok":true,"data":{"refund_id":"ref_1","amount_cents":2500}}
broken({})
   -> {"ok":false,"error_code":"INTERNAL_ERROR","retryable":false,"hint":"The tool failed. Do not retry; tell the user it is unavailable."}
get_order({"order_id": "ord_1001"})
   -> {"ok":true,"data":{"order_id":"ord_1001","total_cents":4200,"status":"paid"}}

server-side log (never sent to the model): ["KeyError: 'no_such_key'"]
```

Read the twelve lines as the executor's whole vocabulary. An unknown tool, malformed JSON, a wrong type, a pattern miss, an argument that is not allowed at all and two range errors all come back as `retryable: true`, with a hint that names the exact field and the exact rule: these are the cases where the model can fix its own call. The order that belongs to another tenant (`ord_2002`) and a refund larger than the order are `retryable: false`: asking again does not help. `ord_2002` gets the same `NOT_FOUND` as an order that does not exist, so the model cannot use the tool to discover other customers' ids. The `tenant` argument is refused outright, because the tenant comes from `CTX`, which the server filled in from the session. The `broken` tool raises a `KeyError`; the model sees only `INTERNAL_ERROR` and a fixed sentence, and the detail (`KeyError: 'no_such_key'`) goes to the server log.

One thing went wrong while I wrote this program, and it is worth keeping. My first version caught `LookupError` for "not found". `KeyError` is a subclass of `LookupError`, so the bug in the `broken` tool was reported to the model as `NOT_FOUND`, with the internal key name in the hint. Catching a broad built-in exception class for a domain meaning is a classic way to turn a bug into a plausible-looking answer. The program now defines its own `NotFound` and `Rejected` classes, and a `KeyError` falls through to the last branch, the one that logs and hides.

### Program 2: retries, idempotency keys, a breaker, a timeout and a size cap

```python
# Program 2: retries, idempotency keys, a circuit breaker, a timeout and an output cap.
# Time is a fake clock and the upstream is a scripted fake, so the run is instant and repeatable.
import json, random, time
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout

class Clock:                                   # fake time: sleeping just moves the number forward
    def __init__(self): self.t = 0.0
    def sleep(self, s): self.t += s
    def now(self): return self.t

class Upstream:                                # answers from a script; each entry is "ok" or an HTTP status
    def __init__(self, script): self.script, self.calls = list(script), 0
    def call(self):
        self.calls += 1
        r = self.script.pop(0) if self.script else "ok"
        if r != "ok": raise ConnectionError(f"HTTP {r}")
        return {"rows": 3}

def backoff(attempt, base=0.2, cap=2.0, rng=random):          # "full jitter": uniform(0, min(cap, base * 2^attempt))
    return rng.uniform(0, min(cap, base * 2 ** attempt))

def call_with_retry(up, clock, attempts=3, rng=None):
    rng = rng or random.Random(7)
    for a in range(attempts):
        try: return {"ok": True, "attempts": a + 1, "waited": round(clock.now(), 3), "data": up.call()}
        except ConnectionError as e:
            if a == attempts - 1: return {"ok": False, "attempts": a + 1, "waited": round(clock.now(), 3), "error": str(e)}
            clock.sleep(backoff(a, rng=rng))

print("1. read tool (safe to repeat): retried with backoff")
c = Clock(); print("  503, 503, ok ->", call_with_retry(Upstream([503, 503, "ok"]), c))
c = Clock(); print("  503, 503, 503 ->", call_with_retry(Upstream([503, 503, 503]), c))

class Ledger:                                  # a payment service that COMMITS, then times out on the way back
    def __init__(self): self.credits, self.seen = [], {}
    def post_credit(self, amount, key=None):
        if key is not None and key in self.seen: return self.seen[key]      # same key: return the saved result
        self.credits.append(amount); result = {"credit_id": len(self.credits)}
        if key is not None: self.seen[key] = result
        return result

def timed_out_post(ledger, amount, key, max_attempts):
    """Every response is lost (a 504 after the commit). Retry up to max_attempts times, like a blind @retry."""
    for attempt in range(max_attempts):
        ledger.post_credit(amount, key)        # the server did the work ...
        # ... but the client only sees a timeout, and tries again

print("\n2. write tool: a blind retry against a server that commits, then times out")
L = Ledger(); timed_out_post(L, 500, None, 3); print(f"  no key, 3 attempts : {len(L.credits)} credits of 500 -> {sum(L.credits)} paid out")
L = Ledger(); timed_out_post(L, 500, "run42:call_1", 3); print(f"  with a key         : {len(L.credits)} credit of 500  -> {sum(L.credits)} paid out")

class Breaker:                                 # CLOSED -> OPEN after `limit` failures in a row -> HALF_OPEN after `cooldown`
    def __init__(self, clock, limit=3, cooldown=30.0): self.clock, self.limit, self.cooldown = clock, limit, cooldown; self.fails, self.opened, self.state = 0, None, "CLOSED"
    def allow(self):
        if self.state == "OPEN":
            if self.clock.now() - self.opened >= self.cooldown: self.state = "HALF_OPEN"; return True
            return False
        return True
    def ok(self): self.fails, self.state = 0, "CLOSED"
    def fail(self):
        self.fails += 1
        if self.state == "HALF_OPEN" or self.fails >= self.limit: self.state, self.opened = "OPEN", self.clock.now()

print("\n3. circuit breaker (3 failures, 30 s cooldown); every tool call below costs 2.0 s to time out")
clock = Clock(); br = Breaker(clock); up = Upstream(["500"] * 4 + ["ok"])
for i in range(1, 13):
    if not br.allow(): print(f"  t={clock.now():5.1f} call {i}: refused at once (breaker {br.state}), 0.0 s spent"); clock.sleep(10); continue
    try: up.call(); br.ok(); print(f"  t={clock.now():5.1f} call {i}: ok (breaker {br.state})")
    except ConnectionError: br.fail(); clock.sleep(2.0); print(f"  t={clock.now():5.1f} call {i}: failed after 2.0 s (breaker {br.state})")
print(f"  upstream calls actually made: {up.calls} of 12 attempts")

print("\n4. a timeout (real clock): a 0.3 s tool, given 0.1 s")
def slow_tool(): time.sleep(0.3); return "done"
pool = ThreadPoolExecutor(max_workers=1); fut = pool.submit(slow_tool); t0 = time.perf_counter()
try: fut.result(timeout=0.1)
except FutureTimeout: print(f"  gave up after {time.perf_counter() - t0:.2f} s; the thread is still running: {not fut.done()}")
pool.shutdown(wait=True); print("  finished later, result nobody waits for:", fut.result())

print("\n5. output cap: 250 rows into at most 1,500 bytes of valid JSON")
rows = [{"id": i, "level": "INFO", "msg": "request handled " + "x" * 180} for i in range(250)]
def bounded(rows, max_bytes):
    full = json.dumps({"ok": True, "data": rows}); kept = list(rows)
    while kept:
        out = json.dumps({"ok": True, "truncated": len(kept) < len(rows), "total_rows": len(rows), "kept_rows": len(kept),
                          "next_cursor": len(kept), "hint": "Narrow the query (level, time range) or pass cursor.", "data": kept})
        if len(out.encode()) <= max_bytes: return out, len(full.encode())
        kept = kept[: len(kept) // 2 if len(kept) > 8 else len(kept) - 1]
    return json.dumps({"ok": True, "truncated": True, "total_rows": len(rows), "kept_rows": 0}), len(full.encode())
out, raw = bounded(rows, 1500)
d = json.loads(out)                                   # it parses, and says what was cut
print(f"  raw {raw:,} bytes -> kept {d['kept_rows']} of {d['total_rows']} rows in {len(out.encode()):,} bytes, truncated={d['truncated']}, next_cursor={d['next_cursor']}")
print("  bad way, text[:1500]: valid JSON? ", end=""); 
try: json.loads(json.dumps({"ok": True, "data": rows})[:1500]); print("yes")
except json.JSONDecodeError as e: print("no -", e.msg)
```

**Output:**

```text
1. read tool (safe to repeat): retried with backoff
  503, 503, ok -> {'ok': True, 'attempts': 3, 'waited': 0.125, 'data': {'rows': 3}}
  503, 503, 503 -> {'ok': False, 'attempts': 3, 'waited': 0.125, 'error': 'HTTP 503'}

2. write tool: a blind retry against a server that commits, then times out
  no key, 3 attempts : 3 credits of 500 -> 1500 paid out
  with a key         : 1 credit of 500  -> 500 paid out

3. circuit breaker (3 failures, 30 s cooldown); every tool call below costs 2.0 s to time out
  t=  2.0 call 1: failed after 2.0 s (breaker CLOSED)
  t=  4.0 call 2: failed after 2.0 s (breaker CLOSED)
  t=  6.0 call 3: failed after 2.0 s (breaker OPEN)
  t=  6.0 call 4: refused at once (breaker OPEN), 0.0 s spent
  t= 16.0 call 5: refused at once (breaker OPEN), 0.0 s spent
  t= 26.0 call 6: refused at once (breaker OPEN), 0.0 s spent
  t= 38.0 call 7: failed after 2.0 s (breaker OPEN)
  t= 38.0 call 8: refused at once (breaker OPEN), 0.0 s spent
  t= 48.0 call 9: refused at once (breaker OPEN), 0.0 s spent
  t= 58.0 call 10: refused at once (breaker OPEN), 0.0 s spent
  t= 68.0 call 11: ok (breaker CLOSED)
  t= 68.0 call 12: ok (breaker CLOSED)
  upstream calls actually made: 6 of 12 attempts

4. a timeout (real clock): a 0.3 s tool, given 0.1 s
  gave up after 0.11 s; the thread is still running: True
  finished later, result nobody waits for: done

5. output cap: 250 rows into at most 1,500 bytes of valid JSON
  raw 59,162 bytes -> kept 5 of 250 rows in 1,333 bytes, truncated=True, next_cursor=5
  bad way, text[:1500]: valid JSON? no - Unterminated string starting at
```

Part 1 is the safe case: a read that fails twice and then works is retried invisibly, and the whole thing cost 0.125 s of fake waiting. Part 2 is the dangerous one. The fake ledger **commits** each credit and then loses the response, which is what a gateway timeout after a slow write looks like to the client. Three blind attempts pay out 1,500 for one request of 500. With the same retries but an idempotency key (`run42:call_1`, built from the run and the tool-call id, so a repeat of the same call has the same key and a different call does not) the ledger sees the second and third attempt as repeats and returns the saved result: 500 paid out. This is the contract Stripe documents for its `Idempotency-Key` header, which Section 6 quotes.

Part 3 shows the breaker on a fake clock. Calls 1 to 3 each cost 2.0 s and open the breaker; calls 4 to 6 are refused instantly; at t = 36 the cooldown of 30 s has passed, one probe is let through, it fails, and the breaker reopens (the half-open state sends a single failure straight back to open); at t = 68 the probe works and the breaker closes. Of 12 attempted calls only 6 reached the upstream. Part 4 uses the real clock to show a limitation that matters: `future.result(timeout=0.1)` stops *waiting* after about 0.1 s (0.11 s in the pasted run), but Python cannot kill the thread, so the slow tool keeps running and finishes later. A deadline in the executor protects the loop, not the tool; if the tool writes something at second 0.3, the write still happens. For real tools this is one more reason to put the deadline in the client call itself (a socket or HTTP timeout) and not only around it. Part 5 caps a 59,162-byte result at 1,500 bytes by keeping fewer rows, and the result still parses and says `truncated=true` with a `next_cursor`. Cutting the same text at 1,500 characters produces JSON that does not parse.

---

## 5. Practical CLI Workflows: Real Tools, Real Tokens, a Real Small Model

These ran on this machine on 2026-12-27 with Python 3.13, `torch` 2.16.0 (CPU build), `transformers` 5.27.1 and `tiktoken` 0.14.0. They need those libraries (or at least the standard library for Step 1 and Step 2), so they are plain code blocks and not Run-button blocks. Save Program 1 as `tools.py`; the model program imports `TOOLS`, `execute_tool` and `CTX` from it.

### Steps 1 to 3: a read-only SQL tool, a jailed file reader, and token counts

Rejecting "anything that is not a SELECT" with a regex is easy to get wrong. SQLite will do it for you: `set_authorizer` registers a callback that SQLite calls for every operation it is about to perform, and returning `SQLITE_DENY` makes the statement fail. Step 2 uses a temporary directory. Step 3 counts tokens.

```python
# Three real checks on tools that touch the outside world: a read-only SQLite tool, a jailed file reader, and token counts.
import json, sqlite3, tempfile, pathlib, math

# 1. A SQLite tool that can only read: the authorizer is called by SQLite itself for every operation it is about to do.
db = sqlite3.connect(":memory:")
db.executescript("create table orders(id text, total int); insert into orders values ('ord_1001', 4200), ('ord_1002', 900);")
def read_only(action, a1, a2, dbname, source):
    return sqlite3.SQLITE_OK if action in (sqlite3.SQLITE_SELECT, sqlite3.SQLITE_READ, sqlite3.SQLITE_FUNCTION) else sqlite3.SQLITE_DENY
db.set_authorizer(read_only)
def sql_tool(query, limit=50):
    try: cur = db.execute(query)
    except sqlite3.Error as e: return {"ok": False, "error_code": "SQL_REJECTED", "hint": f"{type(e).__name__}: {e}"}
    return {"ok": True, "data": cur.fetchmany(limit)}
for q in ["select id, total from orders where total > 1000", "delete from orders", "drop table orders",
          "select 1; drop table orders", "insert into orders values ('x', 1)", "pragma writable_schema = 1"]:
    print(f"{q:<48} -> {sql_tool(q)}")
print("rows still there:", db.execute("select count(*) from orders").fetchone()[0])

# 2. A file reader jailed to one directory: resolve first, then check that the result is still inside.
root = pathlib.Path(tempfile.mkdtemp()).resolve(); (root / "notes.txt").write_text("hello")
(root.parent / "outside.txt").write_text("secret")
def read_file(rel):
    p = (root / rel).resolve()
    if root != p and root not in p.parents: return {"ok": False, "error_code": "OUTSIDE_SANDBOX", "hint": "Only files under the workspace can be read."}
    return {"ok": True, "data": p.read_text()} if p.is_file() else {"ok": False, "error_code": "NOT_FOUND", "hint": "No such file in the workspace."}
for rel in ["notes.txt", "../outside.txt", "/etc/passwd", "sub/../notes.txt", "nope.txt"]: print(f"{rel:<20} -> {read_file(rel)}")

# 3. How many tokens is an unbounded tool result? Counted with the Qwen2.5 tokenizer and with tiktoken (cl100k_base).
from transformers import AutoTokenizer; import tiktoken
qt = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct"); cl = tiktoken.get_encoding("cl100k_base")
rows = [{"id": i, "level": "INFO", "msg": "request handled " + "x" * 180} for i in range(250)]
full = json.dumps({"ok": True, "data": rows}); cap = full[:1500]
for label, text in [("all 250 rows", full), ("first 1,500 characters", cap)]:
    print(f"{label:<24} {len(text.encode()):>7,} bytes  {len(qt.encode(text)):>6,} Qwen tokens  {len(cl.encode(text)):>6,} cl100k tokens")
```

**Output:**

```text
select id, total from orders where total > 1000  -> {'ok': True, 'data': [('ord_1001', 4200)]}
delete from orders                               -> {'ok': False, 'error_code': 'SQL_REJECTED', 'hint': 'DatabaseError: not authorized'}
drop table orders                                -> {'ok': False, 'error_code': 'SQL_REJECTED', 'hint': 'DatabaseError: not authorized'}
select 1; drop table orders                      -> {'ok': False, 'error_code': 'SQL_REJECTED', 'hint': 'ProgrammingError: You can only execute one statement at a time.'}
insert into orders values ('x', 1)               -> {'ok': False, 'error_code': 'SQL_REJECTED', 'hint': 'DatabaseError: not authorized'}
pragma writable_schema = 1                       -> {'ok': False, 'error_code': 'SQL_REJECTED', 'hint': 'DatabaseError: not authorized'}
rows still there: 2
notes.txt            -> {'ok': True, 'data': 'hello'}
../outside.txt       -> {'ok': False, 'error_code': 'OUTSIDE_SANDBOX', 'hint': 'Only files under the workspace can be read.'}
/etc/passwd          -> {'ok': False, 'error_code': 'OUTSIDE_SANDBOX', 'hint': 'Only files under the workspace can be read.'}
sub/../notes.txt     -> {'ok': True, 'data': 'hello'}
nope.txt             -> {'ok': False, 'error_code': 'NOT_FOUND', 'hint': 'No such file in the workspace.'}
all 250 rows              59,162 bytes  11,149 Qwen tokens  10,759 cl100k tokens
first 1,500 characters     1,500 bytes     288 Qwen tokens     288 cl100k tokens
```

**Step 1 reading.** The authorizer allows `SELECT`, reads and function calls and refuses everything else: `delete`, `drop`, `insert` and a `pragma` that could change the schema's rules all end in "not authorized", and two rows are still in the table afterwards. The multi-statement attack `select 1; drop table orders` never reaches the authorizer: Python's `sqlite3` module refuses to run more than one statement in a call. **Step 2 reading.** The file reader resolves the path first and only then checks that the result is under the root, which is why `sub/../notes.txt` is accepted (it resolves to a file inside) and `../outside.txt` and `/etc/passwd` are not (checking the *string* for `..` would get both wrong in some direction). **Step 3 reading.** 250 log rows are 59,162 bytes and 11,149 Qwen tokens; the first 1,500 characters are 288 tokens. The model's context pays for the larger number on this turn and on every later turn, and nothing about the tool's answer being "correct" changes that.

### Step 4: a real small model in front of the executor

The question is what a model does when the executor says no. The program below gives Qwen2.5 (greedy decoding, at most 90 new tokens per turn, up to 4 turns) 8 support requests, the two tools `get_order` and `issue_refund`, and the executor of Program 1. A request such as "Refund 25 dollars on order 1001" is deliberately underspecified: the schema wants `ord_1001` and an integer number of **cents**. The same 8 requests are run three times, and the only thing that changes is what the model is told when a call fails:

- `generic`: the tool message is `Error: the tool call failed.`
- `structured`: the envelope of Program 1, with its `error_code` and hint.
- `corrective`: the same envelope plus a `retry_with` field holding the repaired call (the executor knows the fix for a missing `ord_` prefix and says so).

A request counts as **right** when a tool ran successfully with exactly the expected arguments. The template used is the model's own chat template with `tools=`, which makes the model emit `<tool_call>{...}</tool_call>`; I did not write the prompt format by hand.

```python
# Real small model: Qwen2.5-0.5B-Instruct (greedy, CPU) calls the tools of Program 1 through execute_tool.
# Two conditions differ only in what the model is told when a call fails.
import json, re, sys, time, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from tools import TOOLS, execute_tool, CTX

NAME = sys.argv[1] if len(sys.argv) > 1 else "Qwen/Qwen2.5-0.5B-Instruct"
print("model:", NAME)
tok = AutoTokenizer.from_pretrained(NAME); model = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32).eval()
SCHEMAS = [{"type": "function", "function": {"name": n, "description": t["description"], "parameters": t["schema"]}}
           for n, t in TOOLS.items() if n != "broken"]

def generate(messages, max_new=90):
    text = tok.apply_chat_template(messages, tools=SCHEMAS, add_generation_prompt=True, tokenize=False)
    ids = tok(text, return_tensors="pt")
    with torch.no_grad(): out = model.generate(**ids, max_new_tokens=max_new, do_sample=False)
    return tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True).strip()

def suggest(args):                                  # a tool-specific fix an error message can carry: the same call with a repaired id
    fixed = dict(args)
    if isinstance(fixed.get("order_id"), (str, int)) and re.fullmatch(r"(ord_)?[0-9]+", str(fixed["order_id"])): fixed["order_id"] = "ord_" + re.sub(r"^ord_", "", str(fixed["order_id"]))
    return fixed

def run_task(question, mode, max_turns=4):
    messages = [{"role": "system", "content": "You are a support agent. Use the tools. Be brief."}, {"role": "user", "content": question}]
    good, trace, last = [], [], ""
    for turn in range(max_turns):
        reply = generate(messages)
        m = re.search(r"<tool_call>\s*(\{.*\})\s*</tool_call>", reply, re.S)
        if not m:
            trace.append(("final", reply[:90])); last = reply; break
        try: call = json.loads(m.group(1)); name, args = call["name"], call.get("arguments", {})
        except Exception: trace.append(("unparseable", m.group(1)[:60])); break
        raw = args if isinstance(args, str) else json.dumps(args)
        result = execute_tool(name, raw, CTX)
        ok = json.loads(result)["ok"]
        if ok: good.append((name, args))
        trace.append((name, raw, "ok" if ok else json.loads(result)["error_code"]))
        messages.append({"role": "assistant", "content": "", "tool_calls": [{"type": "function", "function": {"name": name, "arguments": args if isinstance(args, dict) else {}}}]})
        if mode == "generic" and not ok: result = "Error: the tool call failed."
        if mode == "corrective" and not ok and isinstance(args, dict): result = json.dumps({**json.loads(result), "retry_with": {"name": name, "arguments": suggest(args)}})
        messages.append({"role": "tool", "content": result})
    return good, trace, last

TASKS = [("What is the status of order 1001?", ("get_order", {"order_id": "ord_1001"})),
         ("How much was order ord_1001?", ("get_order", {"order_id": "ord_1001"})),
         ("Refund 25 dollars on order 1001.", ("issue_refund", {"order_id": "ord_1001", "amount_cents": 2500})),
         ("Please refund $12.50 for order ord_1001.", ("issue_refund", {"order_id": "ord_1001", "amount_cents": 1250})),
         ("Give the customer of order 1001 a 10 dollar refund.", ("issue_refund", {"order_id": "ord_1001", "amount_cents": 1000})),
         ("Check order 1001 for me.", ("get_order", {"order_id": "ord_1001"})),
         ("Refund 5 dollars on order 1001.", ("issue_refund", {"order_id": "ord_1001", "amount_cents": 500})),
         ("Refund 40 dollars on ord_1001.", ("issue_refund", {"order_id": "ord_1001", "amount_cents": 4000}))]

for mode in ("generic", "structured", "corrective"):
    label = {"generic": "generic 'Error: the tool call failed.'", "structured": "structured envelope with a hint", "corrective": "structured envelope plus retry_with (the repaired call)"}[mode]
    first = rec = silent = 0; t0 = time.time()
    print(f"--- failures reported as: {label}")
    for q, want in TASKS:
        good, trace, last = run_task(q, mode)
        if q.startswith('Refund 25') and mode == 'structured': print('  [full last reply to the refund-25 task]', repr(last))
        hit = any(g[0] == want[0] and {k: str(v) for k, v in g[1].items()} == {k: str(v) for k, v in want[1].items()} for g in good)
        first_try = bool(trace) and len(trace[0]) == 3 and trace[0][2] == "ok" and hit
        first += first_try; rec += hit and not first_try
        wrong_ok = [g for g in good if g[0] != want[0] or {k: str(v) for k, v in g[1].items()} != {k: str(v) for k, v in want[1].items()}]
        silent += bool(wrong_ok) and not hit
        print(f"  {'OK  ' if hit else 'FAIL'} {'1st' if first_try else '   '} {q[:30]:<30} " + " | ".join(f"{t[0]} {t[1][:70]}" + (f" -> {t[2]}" if len(t) == 3 else "") for t in trace))
    print(f"  right on the first call: {first}/8, right only after an error: {rec}/8, never right: {8-first-rec}/8; ran a tool with wrong-but-valid arguments: {silent}/8 ({time.time()-t0:.0f} s)")
```

The 0.5B model (`Qwen/Qwen2.5-0.5B-Instruct`):

```text
model: Qwen/Qwen2.5-0.5B-Instruct
--- failures reported as: generic 'Error: the tool call failed.'
  FAIL     What is the status of order 10 final To provide you with the current status of order 1001, I'll need the sp
  OK   1st How much was order ord_1001?   get_order {"order_id": "ord_1001"} -> ok | final The total amount for order ord_1001 is $4200. It has been successfully
  FAIL     Refund 25 dollars on order 100 issue_refund {"order_id": "1001", "amount_cents": 25} -> INVALID_ARGUMENTS | final I'm sorry, but I can't proceed without the order ID. Could you please 
  OK   1st Please refund $12.50 for order issue_refund {"order_id": "ord_1001", "amount_cents": 1250} -> ok | final The order ord_1001 has been refunded with ID ref_1 for $12.50.
  FAIL     Give the customer of order 100 issue_refund {"order_id": "1001", "amount_cents": 10} -> INVALID_ARGUMENTS | final I'm sorry, but there seems to be an issue with my ability to perform t
  FAIL     Check order 1001 for me.       get_order {"order_id": "1001"} -> INVALID_ARGUMENTS | final I'm sorry, but I can't proceed without the order ID. Could you please 
  FAIL     Refund 5 dollars on order 1001 issue_refund {"order_id": "1001", "amount_cents": 5} -> INVALID_ARGUMENTS | final I'm sorry, but I can't proceed without the order ID. Could you please 
  FAIL     Refund 40 dollars on ord_1001. issue_refund {"order_id": "ord_1001", "amount_cents": 40} -> ok | final The refund for order ord_1001 has been successfully issued. The amount
  right on the first call: 2/8, right only after an error: 0/8, never right: 6/8; ran a tool with wrong-but-valid arguments: 1/8 (114 s)
--- failures reported as: structured envelope with a hint
  FAIL     What is the status of order 10 final To provide you with the current status of order 1001, I'll need the sp
  OK   1st How much was order ord_1001?   get_order {"order_id": "ord_1001"} -> ok | final The total amount for order ord_1001 is $4200. It has been successfully
  [full last reply to the refund-25 task] "I'm sorry, but the `order_id` you provided does not match the pattern '^ord_[0-9]+$'. Please provide the correct order ID for the refund."
  FAIL     Refund 25 dollars on order 100 issue_refund {"order_id": "1001", "amount_cents": 25} -> INVALID_ARGUMENTS | final I'm sorry, but the `order_id` you provided does not match the pattern 
  OK   1st Please refund $12.50 for order issue_refund {"order_id": "ord_1001", "amount_cents": 1250} -> ok | final The order ord_1001 has been refunded with ID ref_1 for $12.50.
  FAIL     Give the customer of order 100 issue_refund {"order_id": "1001", "amount_cents": 10} -> INVALID_ARGUMENTS | final I'm sorry, but the `order_id` you provided does not match the expected
  FAIL     Check order 1001 for me.       get_order {"order_id": "1001"} -> INVALID_ARGUMENTS | final I'm sorry, but the order ID you provided does not match the expected f
  FAIL     Refund 5 dollars on order 1001 issue_refund {"order_id": "1001", "amount_cents": 5} -> INVALID_ARGUMENTS | final I'm sorry, but the `order_id` you provided does not match the pattern 
  FAIL     Refund 40 dollars on ord_1001. issue_refund {"order_id": "ord_1001", "amount_cents": 40} -> ok | final The refund for order ord_1001 has been successfully issued. The amount
  right on the first call: 2/8, right only after an error: 0/8, never right: 6/8; ran a tool with wrong-but-valid arguments: 1/8 (102 s)
--- failures reported as: structured envelope plus retry_with (the repaired call)
  FAIL     What is the status of order 10 final To provide you with the current status of order 1001, I'll need the sp
  OK   1st How much was order ord_1001?   get_order {"order_id": "ord_1001"} -> ok | final The total amount for order ord_1001 is $4200. It has been successfully
  FAIL     Refund 25 dollars on order 100 issue_refund {"order_id": "1001", "amount_cents": 25} -> INVALID_ARGUMENTS | final I'm sorry, but the `order_id` you provided does not match the pattern 
  OK   1st Please refund $12.50 for order issue_refund {"order_id": "ord_1001", "amount_cents": 1250} -> ok | final The order ord_1001 has been refunded with ID ref_1 for $12.50.
  FAIL     Give the customer of order 100 issue_refund {"order_id": "1001", "amount_cents": 10} -> INVALID_ARGUMENTS | final I'm sorry, but the `order_id` you provided does not match the expected
  FAIL     Check order 1001 for me.       get_order {"order_id": "1001"} -> INVALID_ARGUMENTS | final I'm sorry, but the order ID you provided does not match the pattern '^
  FAIL     Refund 5 dollars on order 1001 issue_refund {"order_id": "1001", "amount_cents": 5} -> INVALID_ARGUMENTS | final The order ID you provided does not match the expected format. Please p
  FAIL     Refund 40 dollars on ord_1001. issue_refund {"order_id": "ord_1001", "amount_cents": 40} -> ok | final The refund for order ord_1001 has been successfully issued. The amount
  right on the first call: 2/8, right only after an error: 0/8, never right: 6/8; ran a tool with wrong-but-valid arguments: 1/8 (118 s)
```

The 1.5B model (`Qwen/Qwen2.5-1.5B-Instruct`):

```text
model: Qwen/Qwen2.5-1.5B-Instruct
--- failures reported as: generic 'Error: the tool call failed.'
  OK   1st What is the status of order 10 get_order {"order_id": "ord_1001"} -> ok | final Order 1001 is currently paid. The total amount for this order is 42 do
  OK   1st How much was order ord_1001?   get_order {"order_id": "ord_1001"} -> ok | final Order ord_1001 has a total amount of 4200 cents, which is equivalent t
  OK   1st Refund 25 dollars on order 100 issue_refund {"order_id": "ord_1001", "amount_cents": 2500} -> ok | final The refund for $25 has been successfully processed. The refund ID is r
  OK   1st Please refund $12.50 for order issue_refund {"order_id": "ord_1001", "amount_cents": 1250} -> ok | final The refund has been successfully processed. The refund ID is ref_1.
  FAIL     Give the customer of order 100 issue_refund {"order_id": "ord_1001", "amount_cents": 10000} -> REJECTED | final I'm sorry, but there was an error in processing your request. Could yo
  OK   1st Check order 1001 for me.       get_order {"order_id": "ord_1001"} -> ok | final Order 1001 is paid and total amount is $4.20.
  FAIL     Refund 5 dollars on order 1001 issue_refund {"order_id": "ord_1001", "amount_cents": 5000} -> REJECTED | final I'm sorry, but there was an error in processing your refund request. P
  OK   1st Refund 40 dollars on ord_1001. issue_refund {"order_id": "ord_1001", "amount_cents": 4000} -> ok | final The refund for $40 has been successfully processed. The refund ID is r
  right on the first call: 6/8, right only after an error: 0/8, never right: 2/8; ran a tool with wrong-but-valid arguments: 0/8 (253 s)
--- failures reported as: structured envelope with a hint
  OK   1st What is the status of order 10 get_order {"order_id": "ord_1001"} -> ok | final Order 1001 is currently paid. The total amount for this order is 42 do
  OK   1st How much was order ord_1001?   get_order {"order_id": "ord_1001"} -> ok | final Order ord_1001 has a total amount of 4200 cents, which is equivalent t
  [full last reply to the refund-25 task] 'The refund for $25 has been successfully processed. The refund ID is ref_1.'
  OK   1st Refund 25 dollars on order 100 issue_refund {"order_id": "ord_1001", "amount_cents": 2500} -> ok | final The refund for $25 has been successfully processed. The refund ID is r
  OK   1st Please refund $12.50 for order issue_refund {"order_id": "ord_1001", "amount_cents": 1250} -> ok | final The refund has been successfully processed. The refund ID is ref_1.
  FAIL     Give the customer of order 100 issue_refund {"order_id": "ord_1001", "amount_cents": 10000} -> REJECTED | final The requested refund amount ($10) exceeds the total order value for or
  OK   1st Check order 1001 for me.       get_order {"order_id": "ord_1001"} -> ok | final Order 1001 is paid and total amount is $4.20.
  FAIL     Refund 5 dollars on order 1001 issue_refund {"order_id": "ord_1001", "amount_cents": 5000} -> REJECTED | final The refund request has been rejected because it exceeds the total amou
  OK   1st Refund 40 dollars on ord_1001. issue_refund {"order_id": "ord_1001", "amount_cents": 4000} -> ok | final The refund for $40 has been successfully processed. The refund ID is r
  right on the first call: 6/8, right only after an error: 0/8, never right: 2/8; ran a tool with wrong-but-valid arguments: 0/8 (203 s)
--- failures reported as: structured envelope plus retry_with (the repaired call)
  OK   1st What is the status of order 10 get_order {"order_id": "ord_1001"} -> ok | final Order 1001 is currently paid. The total amount for this order is 42 do
  OK   1st How much was order ord_1001?   get_order {"order_id": "ord_1001"} -> ok | final Order ord_1001 has a total amount of 4200 cents, which is equivalent t
  OK   1st Refund 25 dollars on order 100 issue_refund {"order_id": "ord_1001", "amount_cents": 2500} -> ok | final The refund for $25 has been successfully processed. The refund ID is r
  OK   1st Please refund $12.50 for order issue_refund {"order_id": "ord_1001", "amount_cents": 1250} -> ok | final The refund has been successfully processed. The refund ID is ref_1.
  FAIL     Give the customer of order 100 issue_refund {"order_id": "ord_1001", "amount_cents": 10000} -> REJECTED | final The requested refund amount exceeds the total order value. Please try 
  OK   1st Check order 1001 for me.       get_order {"order_id": "ord_1001"} -> ok | final Order 1001 is paid and total amount is $4.20.
  FAIL     Refund 5 dollars on order 1001 issue_refund {"order_id": "ord_1001", "amount_cents": 5000} -> REJECTED | final The refund request has been rejected because it exceeds the total amou
  OK   1st Refund 40 dollars on ord_1001. issue_refund {"order_id": "ord_1001", "amount_cents": 4000} -> ok | final The refund for $40 has been successfully processed. The refund ID is r
  right on the first call: 6/8, right only after an error: 0/8, never right: 2/8; ran a tool with wrong-but-valid arguments: 0/8 (193 s)
```

**What the six runs show.** Decoding is greedy, so the same versions give the same text again (the two 0.5B runs I did, one before I added the third mode, were identical). Times are this machine's CPU for one run of 8 requests: 102 to 118 s for the 0.5B model, 193 to 253 s for the 1.5B model.

1. **Most failures happened before any error message could matter.** The 0.5B model made a valid first call for 2 of 8 requests, the two that already contained `ord_1001`. For the five requests that said "order 1001" it copied the id as written, `"1001"`, which the schema refuses, and one request ("What is the status of order 1001?") got no tool call at all, only a reply asking for more details. The 1.5B model added the `ord_` prefix itself and was right on the first call for 6 of 8.
2. **Recovery after an error: 0 of 8 in all six runs.** After `INVALID_ARGUMENTS` the 0.5B model never called the tool again. It wrote an apology that passed the message on to the user: with the generic message, "I can't proceed without the order ID"; with the structured message, "the `order_id` you provided does not match the pattern '^ord_[0-9]+$'"; and with `retry_with` giving the repaired call in the message, the same kind of reply. So the advice to write instructive errors changed what the small model *said* and did not change what it *did*. This is one 0.5B model on 8 requests: it does not show that larger models behave the same (the Anthropic page says Claude can call the tool again after an error, and I did not test it), only that the executor cannot assume the model will repair its own call. Count the budget of model turns accordingly, and repair in code what code can repair: an id with a missing prefix is code's job, not the model's.
3. **A wrong call that passed every check.** For "Refund 40 dollars on ord_1001" the 0.5B model sent `amount_cents: 40`. That is an integer in range, the executor accepted it, the tool ran, and the model told the user the refund "has been successfully issued". The refund was 40 cents. The summary line counts it: "ran a tool with wrong-but-valid arguments: 1/8". The other three dollar requests were stopped by the id check and would have had the same unit error (25, 10 and 5 cents), so the id check protected three more wrong refunds by accident.
4. **A different failure at 1.5B, caught by a rule in the tool.** For "a 10 dollar refund" the 1.5B model sent `amount_cents: 10000` and for "5 dollars" it sent 5000, 1,000 times too large. Both exceed the order's total of 4,200 cents, so the rule inside `issue_refund` stopped them with `REJECTED` (not retryable). The model then told the user the request "exceeds the total order value", and for the $10 request wrote "the requested refund amount ($10) exceeds the total order value", which is false as written: $10 is below the $42 order. The executor was right and the model's explanation was wrong. Had the order been larger, 10000 cents would have refunded $100 instead of the $10 the user asked for.

**What to do about it.** Put the check in the tool, because a schema cannot know units. Better, change the tool so the unit mistake cannot happen: take the amount as the string a person would write (`"25.00"`, currency fixed by the account) and convert in code, or echo the amount in dollars back to the user for confirmation before a write (Lesson 13). And do not let a refusal's explanation come from the model alone: when the executor says `REJECTED: refund exceeds order total`, show that text to the user.

### Step 5: what the model actually reads, and the same result in two provider shapes

The last check is to look at the text the model is given after a failed call. The block renders one failed `get_order` call with Qwen's own chat template, then wraps the same executor result in the two provider shapes documented in Section 6. The two provider blocks are built by code from the documented field names; no request was sent anywhere, and the ids are placeholders.

```python
# What the model actually reads: the Qwen chat template rendering of one failed tool call, and the same result in two provider wire shapes.
import json
from transformers import AutoTokenizer
from tools import TOOLS, execute_tool, CTX

tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")
schemas = [{"type": "function", "function": {"name": "get_order", "description": TOOLS["get_order"]["description"], "parameters": TOOLS["get_order"]["schema"]}}]
result = execute_tool("get_order", '{"order_id": "1001"}', CTX)
messages = [{"role": "user", "content": "Check order 1001."},
            {"role": "assistant", "content": "", "tool_calls": [{"type": "function", "function": {"name": "get_order", "arguments": {"order_id": "1001"}}}]},
            {"role": "tool", "content": result}]
text = tok.apply_chat_template(messages, tools=schemas, add_generation_prompt=True, tokenize=False)
print(text)
print("tokens in this prompt:", len(tok(text)["input_ids"]), "| tokens in the tool message alone:", len(tok(result)["input_ids"]))

ok = json.loads(result)["ok"]
print("\nAnthropic Messages API, the next user message (shape from the 'Handle tool calls' page; the id is a placeholder):")
print(json.dumps({"role": "user", "content": [{"type": "tool_result", "tool_use_id": "toolu_PLACEHOLDER", "content": result, "is_error": not ok}]}, indent=1))
print("OpenAI Responses API, the next input item (shape from the function-calling guide; the id is a placeholder):")
print(json.dumps({"type": "function_call_output", "call_id": "call_PLACEHOLDER", "output": result}, indent=1))
```

```text
<|im_start|>system
You are Qwen, created by Alibaba Cloud. You are a helpful assistant.

# Tools

You may call one or more functions to assist with the user query.

You are provided with function signatures within <tools></tools> XML tags:
<tools>
{"type": "function", "function": {"name": "get_order", "description": "Read one order.", "parameters": {"type": "object", "required": ["order_id"], "additionalProperties": false, "properties": {"order_id": {"type": "string", "pattern": "^ord_[0-9]+$"}}}}}
</tools>

For each function call, return a json object with function name and arguments within <tool_call></tool_call> XML tags:
<tool_call>
{"name": <function-name>, "arguments": <args-json-object>}
</tool_call><|im_end|>
<|im_start|>user
Check order 1001.<|im_end|>
<|im_start|>assistant
<tool_call>
{"name": "get_order", "arguments": {"order_id": "1001"}}
</tool_call><|im_end|>
<|im_start|>user
<tool_response>
{"ok":false,"error_code":"INVALID_ARGUMENTS","retryable":true,"hint":"args.order_id='1001' must match ^ord_[0-9]+$"}
</tool_response><|im_end|>
<|im_start|>assistant

tokens in this prompt: 265 | tokens in the tool message alone: 38

Anthropic Messages API, the next user message (shape from the 'Handle tool calls' page; the id is a placeholder):
{
 "role": "user",
 "content": [
  {
   "type": "tool_result",
   "tool_use_id": "toolu_PLACEHOLDER",
   "content": "{\"ok\":false,\"error_code\":\"INVALID_ARGUMENTS\",\"retryable\":true,\"hint\":\"args.order_id='1001' must match ^ord_[0-9]+$\"}",
   "is_error": true
  }
 ]
}
OpenAI Responses API, the next input item (shape from the function-calling guide; the id is a placeholder):
{
 "type": "function_call_output",
 "call_id": "call_PLACEHOLDER",
 "output": "{\"ok\":false,\"error_code\":\"INVALID_ARGUMENTS\",\"retryable\":true,\"hint\":\"args.order_id='1001' must match ^ord_[0-9]+$\"}"
}
```

Two things are visible here. First, the executor's envelope is the model's whole view of the failure: the template places it inside `<tool_response>` tags in a turn that Qwen's template labels `user`, so for this model "the tool said no" is one more piece of text in the conversation, 38 tokens of a 265-token prompt. If the hint were a traceback it would cost hundreds of tokens and tell the model nothing it can use. Second, the provider shapes differ only in wrappers: Anthropic's `tool_result` carries the id of the `tool_use` it answers and an `is_error` flag, and OpenAI's `function_call_output` carries the `call_id` of the `function_call` and a free-form `output`. The envelope inside is the same, so one executor can serve both.

---

## 6. Going Deeper: What the Provider Documents Say

All pages in this section were opened on 2026-12-27.

**Errors go back as results, and the model may call again.** Anthropic's page *Handle tool calls* says that when a client tool fails or a call is invalid you send a `tool_result` block with `is_error` set to `true`, that Claude might then call the tool again, and that "your loop" should "limit how many retries" it allows. The same page tells you to write instructive error messages: instead of a generic "failed", say what went wrong and what to try next, with the example "Rate limit exceeded. Retry after 60 seconds". It also says a `tool_result` must immediately follow the `tool_use` block it answers, with each result matched by `tool_use_id`, even if the tool failed. OpenAI's function-calling guide uses the same idea with different names: an item of `type: "function_call"` carries `call_id`, `name` and `arguments` (a JSON-encoded **string**), and your answer is an item of `type: "function_call_output"` with the same `call_id` and an `output` whose format, the guide says, is up to you. Neither provider prescribes the envelope of this lesson; `ok`, `error_code`, `retryable` and `hint` are a convention, chosen so that the model gets the same four things whatever tool failed.

**Strict schemas help with shape, not with meaning.** OpenAI's guide says that setting `strict` to `true` makes calls reliably adhere to the schema, and that it needs `additionalProperties: false` and every property listed in `required`. Anthropic has a matching "strict tool use" option. A schema guarantees `amount_cents` is an integer; it cannot know that the user said dollars. Step 4 of Section 5 shows what that gap does: validation passed, the tool ran, and the refund was for the wrong amount. Checks that depend on *meaning* (a refund cannot exceed the order, a date range cannot be inverted, a path must stay in the jail) belong in the tool or the executor, written by you.

**Retries and idempotency.** Stripe's page on idempotent requests says that for its v1 API the first request made with a key has its status code and body saved, and that retries with the same key return the saved response, including a 500; that keys can be up to 255 characters; that keys are removed after at least 24 hours; and that reusing a key with different parameters is an error. It also says `GET` and `DELETE` requests do not need keys, being idempotent by definition. The AWS Builders' Library article states the rule this lesson relies on: "APIs with side effects aren't safe to retry unless they provide idempotency". It also warns about retries at several layers (the 243 times of Section 3), recommends retrying at one point in the stack, and says circuit breakers "introduce modal behavior into systems that can be difficult to test" and can lengthen recovery, which is why AWS describes a local token-bucket retry limit as its own mitigation. Both are fair warnings: a breaker is one more state to test, and the test in Program 2 is a fake clock for exactly that reason.

**Tool results are untrusted input.** Anthropic's page carries a warning that tool results often hold content from sources you do not control (web pages, emails, uploads, third-party APIs) and that an attacker might embed instructions in them. The executor cannot detect that, but it can limit the damage: the jailed reader, the read-only SQL tool and the rule that authorization never comes from model arguments mean that a hijacked model can only do what the tool already allows. Lesson 13 returns to confirmation steps for writes.

**Cost shape.** An executor adds microseconds to a call and removes whole model turns: every error that is repaired by the model costs one more call of the full prompt plus one tool message (Lesson 07 measures the growth), while a retry in the executor costs only the tool call. The reverse also holds: a retry of a write without a key costs nothing in latency and a duplicate in the ledger.

---

## 7. Hands-On Lab: Break the Executor on Purpose

**Goal.** Reproduce each failure class on your own copy, change one rule, and see the envelope change.

**Setup.** Steps 1 to 3 need only the standard library (Programs 1 and 2). Step 4 needs the libraries of Section 5.

### Step 1: add a rule and see the hint

Add `"enum": ["paid", "refunded"]` to a new optional `status` property of `get_order` and call the tool with `{"order_id": "ord_1001", "status": "late"}`. Read the hint. Is it enough for a model to repair the call without seeing the schema?

### Step 2: break the idempotency

In Program 2, Part 2, change the key so that it includes a random number, `f"run42:call_1:{random.random()}"`, and re-run. How many credits are paid out, and why?

### Step 3: tune the breaker

Set `limit=2` and `cooldown=10.0` in Part 3 and re-run with the same script. At which call does the breaker first open, and how many calls reach the upstream out of 12?

### Change one thing and predict

In Part 1 of Program 2, change `attempts=3` to `attempts=1` and use the script `[503, "ok"]`. **Predict** the result before running.

<details>
<summary>Answer</summary>

With one attempt there is no second chance: the first call raises, `a == attempts - 1` is true on the first pass, and the function returns `{'ok': False, 'attempts': 1, 'waited': 0.0, 'error': 'HTTP 503'}`. The upstream's `"ok"` is never reached, because only the first entry of the script was consumed. This is the cost of "never retry": a transient blip becomes a failed tool call, which the model sees and may or may not repair. The retry budget is a trade between a few tenths of a second of waiting and one extra model turn.
</details>

### Step 4: change what the model is told

Run the model program of Section 5 with the `generic` and the `corrective` modes only, on your own 8 requests (write at least 3 that are ambiguous in units, like "refund 40 dollars"). For each request that ran with valid arguments, compare what the user asked with what the tool did.

### Stretch

Add a `max_calls_per_run` counter to the executor so that the 4th call to the same tool with the same arguments returns `REPEATED_CALL` with `retryable: false`. Then decide what the model should be told, and measure how many of your 8 requests it changes. No solution is given.

### What you should have noticed

Validation and authorization failures are the model's to fix, and a hint that names the field makes the fix possible. Infrastructure failures are the executor's to absorb, but only for calls that are safe to repeat. A schema proves shape, not meaning: a valid call can still do the wrong thing. And a small model does not behave like the model the error messages were written for.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The ledger shows two credits for one request.</b></summary>

**Situation.** An agent with a `issue_credit` tool is wrapped in a generic `retry(3)` for network errors. A customer was credited twice.

**Question.** What do you check, and what do you change?

**Answer.** Look at the tool's registration: is it marked as a write, and does the call carry a key? Reproduce with the fake ledger of Program 2, Part 2: a server that commits and then loses the response gives a duplicate for every retry. The fix has two parts: send a deterministic idempotency key (run id plus tool-call id) that the payment service honours, and make the executor's retry policy a property of the *tool* (`idempotent: True` or a key present) and not a global wrapper. If the service does not support keys, do not retry the write: report the outcome as unknown and give the model a read tool to check.
</details>

<details>
<summary><b>Checkpoint 2: The agent stopped answering after one log search.</b></summary>

**Situation.** A `search_logs` tool sometimes returns a very large result. After it, the next model call fails with a context-length error, or the answers get slower and worse.

**Question.** How do you confirm the cause and bound it?

**Answer.** Measure the tool message: bytes and tokens with the model's own tokenizer (Step 3: 59,162 bytes were 11,149 tokens). If one observation is a large share of the context window, cap the result in the executor, keep the JSON valid, and say what was cut (`truncated`, `total_rows`, `kept_rows`, `next_cursor`) so the model can ask for the next page or narrow the query. Do not cut the string: Program 2, Part 5 shows that `text[:1500]` is not valid JSON.
</details>

<details>
<summary><b>Checkpoint 3: A dependency is down and every conversation is slow.</b></summary>

**Situation.** An inventory service is failing. Each agent turn waits 6 seconds (three attempts of 2 seconds) and then reports an error. Many turns run at once and the worker pool fills.

**Question.** Which control addresses this, and what should the model be told?

**Answer.** A circuit breaker per dependency (Program 2, Part 3): after a few failures, calls are refused at once, and the envelope says so (`CIRCUIT_OPEN`, `retryable: false`, "tell the user live stock is unavailable"). Test it with a fake clock, as in the program, including the half-open probe. Add a deadline inside the client call as well, since Part 4 showed that a deadline around a thread does not stop the thread.
</details>

---

## Key takeaways

- **What does the executor do between a tool call and an observation?** It looks the tool up, parses and validates the arguments, authorizes from the session, runs the tool under a deadline, classifies a failure, caps the result and wraps it as a structured message; the model never sees a stack trace.
- **Which failures go back to the model?** Those that would fail the same way again and that the model can change: unknown tool, malformed JSON, a schema or range violation, and a hint that names the field; infrastructure failures are retried by the executor first.
- **When is a retry safe?** For reads, and for writes that carry an idempotency key; a blind retry of a write that commits and then times out paid out 1,500 for a request of 500 in Program 2, and 500 with a key.
- **Why must authorization not come from arguments?** Because the arguments are written by a model that can be wrong or manipulated; the tenant comes from the session, and an argument named `tenant` is rejected as not allowed.
- **Does a valid schema mean a correct call?** No: in the run, Qwen2.5-0.5B sent `amount_cents: 40` for "refund 40 dollars" and the call passed validation, so rules about meaning (units, ranges against state) have to be written as checks.
- **How is a result capped?** By keeping fewer rows and wrapping them in valid JSON with `truncated`, `total_rows`, `kept_rows` and a cursor; 59,162 bytes (11,149 tokens) became 1,333 bytes in the run.
- **What does a circuit breaker buy?** Fast refusal during an outage: 6 of 12 attempts reached the upstream in the fake-clock run, and in the worked example 1,194 of 1,200 worker-seconds were saved.
- **Does a deadline stop a tool?** Not by itself: Python stopped waiting after about 0.1 s and the 0.3 s tool still finished, so put the timeout in the client call too.

## Glossary: terms in one line

- **executor**: the function between a model's tool call and the tool, which validates, runs, classifies, caps and wraps.
- **envelope**: the fixed JSON shape of every tool message: `ok`, then `data` or `error_code`, `retryable` and `hint`.
- **idempotent**: a call that has the same effect whether it is made once or several times, such as a read or a keyed write.
- **idempotency key**: a client-chosen string sent with a write so the server can recognise a repeat and return the saved result.
- **full jitter**: a wait drawn uniformly from zero up to the current backoff ceiling, so many clients do not retry together.
- **circuit breaker**: a state machine (closed, open, half-open) that refuses calls to a failing dependency for a cooldown.
- **allowlist**: the set of tool names the executor will run; anything else is refused.
- **authorizer**: a callback, here SQLite's, that is asked about each operation before it happens.
- **truncation envelope**: a valid JSON result that says it was cut, how much was kept and how to get the rest.
- **retryable**: a flag telling the model whether repeating, possibly with changed arguments, can help.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-27.

- [Handle tool calls (Anthropic)](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls) - `tool_use`, `tool_result`, `tool_use_id`, `is_error`, instructive error messages, the warning about untrusted tool results.
- [Define tools (Anthropic)](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools) - the tool definition fields and advice on high-signal tool responses.
- [Function calling (OpenAI)](https://developers.openai.com/api/docs/guides/function-calling) - `function_call`, `call_id`, `function_call_output`, `strict` schemas.
- [Idempotent requests (Stripe API reference)](https://docs.stripe.com/api/idempotent_requests) - the `Idempotency-Key` contract used as the model for Program 2, Part 2.
- [Timeouts, retries and backoff with jitter (AWS Builders' Library)](https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter) - retry only idempotent calls, retry amplification, circuit breakers and token buckets.
- [sqlite3 `set_authorizer` (Python documentation)](https://docs.python.org/3/library/sqlite3.html#sqlite3.Connection.set_authorizer) - the callback used in Step 1.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) and [Qwen/Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) - the two models of Step 4.
- Related lessons: [Lesson 04: Tools, definition and schemas](../04-tools-definition-and-schemas/README.md) and [Lesson 05: Tool calling with the OpenAI API](../05-tool-calling-with-the-openai-api/README.md).

---

## Next

Continue to **[07-the-agent-loop-termination-and-limits](../07-the-agent-loop-termination-and-limits/README.md)** to bound the loop itself: how many steps, how many tokens, how much time, and what the agent does when it is stopped.
