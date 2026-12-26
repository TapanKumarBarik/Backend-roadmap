# Module 07: Structured Outputs and JSON Schema

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Structured Outputs:**
> **A prompt that says "reply in JSON" asks; a `json_schema` response format with `strict: true` constrains. With the constraint, the reply has the shape you declared (right keys, right types, only the enum values you allowed), but only when the model finishes normally.** A refusal, a reply cut off at the output limit, and a reply whose *content* is wrong are all still possible, so the host checks the refusal, checks why generation stopped, parses, and validates, in that order.

---

After this lesson you can name the three ways of asking a model for JSON and what each guarantees, write the request for a schema-constrained reply in the Chat Completions and the Responses API, say how a decoder can make an invalid token impossible and run that idea on a real small model, check a schema against the documented limits before you send it, handle the three non-answers (refusal, truncation, content filter) in the right order, and explain what a schema cannot fix. No key and no paid call is used: request shapes come from OpenAI's documentation (opened on 2026-12-26), and the "provider" in every API demo is a local stand-in that follows those shapes.

## 1. The question this lesson answers

Your program needs a `Ticket` with a customer name, a priority that is one of three words, and an order number that may be missing. A model writes text. How do you get text that `json.loads` accepts every time, that has exactly those three keys, and whose priority is never "urgent" or "High"? And once you have it, what is still not guaranteed?

---

## 2. Visual Mental Models

### Three ways of asking for JSON

| | Prompt only | JSON mode (`json_object`) | Structured Outputs (`json_schema`) |
|---|---|---|---|
| What you send | "Reply with JSON" in the prompt | `response_format: {"type": "json_object"}` plus an instruction to produce JSON | `response_format: {"type": "json_schema", "json_schema": {"name", "strict": true, "schema"}}` |
| Valid JSON | not guaranteed | yes, per the guide | yes, per the guide |
| Matches your schema | no | no | yes, per the guide |
| Where the schema lives | in your prose | nowhere | in the request |

The last two columns are the guide's own comparison table ("Outputs valid JSON", "Adheres to schema"), read on 2026-12-26. The guide recommends Structured Outputs over JSON mode "when possible", and the API reference says of `json_object` that "the model will not generate JSON without a system or user message instructing it to do so". JSON mode therefore still needs a sentence in the prompt; a schema does not replace the prompt's description of *what* to extract, only the form of the answer.

### How a schema can make an invalid token impossible

```mermaid
flowchart TD
    A["Text so far"] -- "model" --> B["Scores for every token"]
    A -- "grammar state" --> C["Set of legal next tokens"]
    B --> D["Scores of illegal tokens set to minus infinity"]
    C --> D
    D -- "softmax, then pick" --> E["Next token, always legal"]
    E -- "append" --> A
```

At every step the model still produces its usual scores. A second component, which knows the schema and the text written so far, lists which tokens could still lead to a valid document. Illegal tokens get a score of minus infinity, so after the softmax their probability is exactly 0, and the next token is chosen from the legal ones. This is the technique of the open-source guided-generation libraries; Willard and Louf (2023) describe it as moving between the states of a finite-state machine, with an index built over the model's vocabulary so that each step is cheap. The guide I read does not describe how OpenAI implements its constraint, so everything below about the mechanism is demonstrated on a local model, not claimed for any provider.

### What the host still has to do

```mermaid
flowchart TD
    A["One reply from the API"] --> B{"refusal present"}
    B -- "yes" --> R["Refused: no JSON to parse"]
    B -- "no" --> C{"stopped because of the length limit"}
    C -- "yes" --> T["Truncated: JSON may be cut off"]
    C -- "no" --> D["Parse the text"]
    D --> E["Validate the content you care about"]
```

Order matters. A refusal leaves `content` empty, so parsing first raises a confusing error. A reply cut off at the output limit can parse as nothing or, worse, look complete. The last box is the one a schema cannot do for you: a reply can be perfectly shaped and still wrong (Section 5).

---

## 3. Worked Example: Why the Mask Changes the Answer

> [!NOTE]
> **A constructed scenario, not a real incident.** The scores below are made up to show the arithmetic. Section 5 repeats the idea with a real model's scores.

**Setup.** The model has written `{"priority": "` and must pick the next token. Its raw scores (logits) for eight candidate tokens are: `urgent` 3.3, `high` 2.6, `low` 2.1, `critical` 1.9, `medium` 1.4, `High` 0.7, `the` 0.2 and `"` minus 0.5. The schema allows only `low`, `medium` and `high`.

**Without a constraint.** The softmax turns those scores into probabilities. The most likely token is `urgent` at 0.428, which is not in the enum. Taken together, the tokens the schema forbids carry 0.594 of the probability: sampling at temperature 1 would produce an invalid priority about 59 times in 100, and greedy decoding would produce it every time.

**With the mask.** The five forbidden tokens are set to minus infinity before the softmax, and the three legal ones are renormalised: `high` 0.524, `low` 0.318, `medium` 0.158. The model's own *ranking* among the legal tokens is untouched (the ratio of `high` to `low` is 1.649 before and after), so the answer is the model's best legal choice, not a random one. The program in Section 4 prints the full table.

**What goes wrong, and the fix.** The mask makes `urgent` impossible, but it does not make `high` the *right* answer for the ticket; it makes the model pick the best of the three words it was allowed. If the model's understanding was wrong, a valid word will be wrong. The fix is not in the schema: it is a clearer prompt, a better model, descriptions on the fields, and an evaluation on labelled examples. Section 5 measures exactly this on a real small model: every constrained reply parsed, and some were still wrong.

---

## 4. Runnable Python Example: The Mask, the Host Checks, a Schema Linter

All three programs use only the standard library, so the Run button works.

### Program 1: the mask on constructed scores

```python
import math

# CONSTRUCTED logits for the next token after   {"priority": "   (the model's raw scores, made up for the demo)
logits = {"low": 2.1, "medium": 1.4, "high": 2.6, "urgent": 3.3, "critical": 1.9, "High": 0.7, "the": 0.2, '"': -0.5}
allowed = {"low", "medium", "high"}                 # what the schema's enum permits here

def softmax(d):
    m = max(v for v in d.values() if v != -math.inf)
    e = {k: (math.exp(v - m) if v != -math.inf else 0.0) for k, v in d.items()}
    z = sum(e.values()); return {k: v / z for k, v in e.items()}

before = softmax(logits)
masked = {k: (v if k in allowed else -math.inf) for k, v in logits.items()}
after = softmax(masked)
print(f"{'token':<10}{'logit':>7}{'p before':>10}{'p after':>9}")
for k in logits:
    print(f"{k!r:<10}{logits[k]:>7.1f}{before[k]:>10.3f}{after[k]:>9.3f}")
print(f"\nmost likely before: {max(before, key=before.get)!r} ({max(before.values()):.3f}); after: {max(after, key=after.get)!r} ({max(after.values()):.3f})")
print(f"probability mass the model put on forbidden tokens: {sum(p for k, p in before.items() if k not in allowed):.3f}")
ratio = after['high'] / after['low']; print(f"high : low ratio is {before['high'] / before['low']:.3f} before and {ratio:.3f} after (a mask keeps the model's own ranking among the legal tokens)")
```

**Output:**

```text
token       logit  p before  p after
'low'         2.1     0.129    0.318
'medium'      1.4     0.064    0.158
'high'        2.6     0.213    0.524
'urgent'      3.3     0.428    0.000
'critical'    1.9     0.106    0.000
'High'        0.7     0.032    0.000
'the'         0.2     0.019    0.000
'"'          -0.5     0.010    0.000

most likely before: 'urgent' (0.428); after: 'high' (0.524)
probability mass the model put on forbidden tokens: 0.594
high : low ratio is 1.649 before and 1.649 after (a mask keeps the model's own ranking among the legal tokens)
```

The table is the worked example. Note the two ways the mask differs from "pick the best legal token afterwards": the probabilities are renormalised (`high` goes from 0.213 to 0.524, not just "is chosen"), and the whole thing is applied at every position of the output, not once at the end. In a real decoder the "allowed" set at the next position depends on what was already written, which is what the grammar state is for.

### Program 2: what to do with one reply, in order

```python
import json

ALLOWED = {"low", "medium", "high"}
def valid(d):
    return (isinstance(d, dict) and set(d) == {"customer", "priority", "order_id"} and isinstance(d["customer"], str)
            and d["priority"] in ALLOWED and (d["order_id"] is None or (isinstance(d["order_id"], int) and not isinstance(d["order_id"], bool))))

def handle(choice):
    """What a host does with ONE chat completion choice, in the order that matters."""
    msg = choice["message"]
    if msg.get("refusal"): return "refused", msg["refusal"]                       # 1. the model declined: content is empty
    if choice["finish_reason"] == "length": return "truncated", "output budget reached"   # 2. the JSON may be cut off
    if choice["finish_reason"] != "stop": return "other", choice["finish_reason"]        # e.g. content_filter
    try: data = json.loads(msg["content"])                                         # 3. parse
    except (TypeError, ValueError) as e: return "bad json", str(e)
    return ("ok", data) if valid(data) else ("schema violation", data)               # 4. validate, even if strict was requested

cases = {  # CONSTRUCTED choices, one per outcome
 "normal": {"finish_reason": "stop", "message": {"content": '{"customer": "Alice", "priority": "high", "order_id": 8821}', "refusal": None}},
 "refusal": {"finish_reason": "stop", "message": {"content": None, "refusal": "I can't help with that."}},
 "cut off": {"finish_reason": "length", "message": {"content": '{"customer": "Alice", "prio', "refusal": None}},
 "filtered": {"finish_reason": "content_filter", "message": {"content": None, "refusal": None}},
 "fenced": {"finish_reason": "stop", "message": {"content": '```json\n{"customer": "Alice"}\n```', "refusal": None}},
 "wrong enum": {"finish_reason": "stop", "message": {"content": '{"customer": "Alice", "priority": "urgent", "order_id": null}', "refusal": None}},
}
for name, c in cases.items():
    kind, detail = handle(c); print(f"{name:<11} -> {kind:<16} {str(detail)[:60]}")
```

**Output:**

```text
normal      -> ok               {'customer': 'Alice', 'priority': 'high', 'order_id': 8821}
refusal     -> refused          I can't help with that.
cut off     -> truncated        output budget reached
filtered    -> other            content_filter
fenced      -> bad json         Expecting value: line 1 column 1 (char 0)
wrong enum  -> schema violation {'customer': 'Alice', 'priority': 'urgent', 'order_id': None
```

The six constructed choices cover the outcomes a host meets. `refusal` has a `null` content and a text in `refusal` (the field is a string or null in the API reference); `cut off` has `finish_reason` `length`; `filtered` is the `content_filter` finish reason that the reference lists; `fenced` is the failure that prompt-only JSON produces and strict mode removes (Section 5 measures it); and `wrong enum` is a reply that a non-strict request could return. The last case is why the validation step stays even when you asked for `strict`: it costs a few lines and it turns a silent bad record into an error you can count.

### Program 3: lint a schema against the documented limits

The guide lists what the strict subset supports and what it does not. This program checks a schema against those rules before you spend a request on it: the root must be an object and not an `anyOf`; every object needs `additionalProperties: false` and every property in `required`; `allOf`, `not`, `dependentRequired`, `dependentSchemas`, `if`, `then` and `else` are unsupported; the guide gives limits of 5,000 object properties, 10 levels of nesting and 1,000 enum values per schema. The counting of "levels" below is my own reading (each object or array level adds one), not a definition from the guide.

```python
import json

UNSUPPORTED = {"allOf", "not", "dependentRequired", "dependentSchemas", "if", "then", "else"}   # listed as unsupported in the guide
def lint(schema):
    problems, stats = [], {"properties": 0, "enum_values": 0, "depth": 0}
    if schema.get("type") != "object" or "anyOf" in schema: problems.append("root must be an object and not an anyOf")
    def walk(s, path, depth):
        stats["depth"] = max(stats["depth"], depth)
        for k in s:
            if k in UNSUPPORTED: problems.append(f"{path}: keyword {k!r} is not supported")
        stats["enum_values"] += len(s.get("enum", []))
        if s.get("type") == "object":
            props = s.get("properties", {}); stats["properties"] += len(props)
            if s.get("additionalProperties") is not False: problems.append(f"{path}: additionalProperties must be false")
            for k in props:
                if k not in s.get("required", []): problems.append(f"{path}.{k}: not in required")
            for k, v in props.items(): walk(v, f"{path}.{k}", depth + 1)
        if s.get("type") == "array": walk(s["items"], path + "[]", depth + 1)
        for alt in s.get("anyOf", []): walk(alt, path + "|anyOf", depth)
    walk(schema, "$", 1)
    if stats["depth"] > 10: problems.append(f"nesting depth {stats['depth']} is over 10")
    if stats["properties"] > 5000: problems.append("more than 5,000 object properties")
    if stats["enum_values"] > 1000: problems.append("more than 1,000 enum values")
    return problems, stats

ticket = {"type": "object", "additionalProperties": False, "required": ["customer", "priority", "order_id"], "properties": {
    "customer": {"type": "string"}, "priority": {"type": "string", "enum": ["low", "medium", "high"]},
    "order_id": {"anyOf": [{"type": "integer"}, {"type": "null"}]}}}
cases = {
    "ticket (strict)": ticket,
    "root is a list": {"type": "array", "items": ticket},
    "union at the root": {"anyOf": [ticket, {"type": "object", "properties": {}, "required": [], "additionalProperties": False}]},
    "uses allOf and if": {"type": "object", "additionalProperties": False, "required": ["a"], "properties": {"a": {"allOf": [{"type": "string"}]}}, "if": {"properties": {"a": {"const": "x"}}}},
    "open object": {"type": "object", "required": [], "properties": {"note": {"type": "object", "properties": {"k": {"type": "string"}}}}},
}
for name, s in cases.items():
    problems, stats = lint(s)
    print(f"{name:<20} depth={stats['depth']} properties={stats['properties']} enum_values={stats['enum_values']}  ->", "ok" if not problems else "")
    for p in problems: print("      -", p)
```

**Output:**

```text
ticket (strict)      depth=2 properties=3 enum_values=3  -> ok
root is a list       depth=3 properties=3 enum_values=3  -> 
      - root must be an object and not an anyOf
union at the root    depth=2 properties=3 enum_values=3  -> 
      - root must be an object and not an anyOf
uses allOf and if    depth=2 properties=1 enum_values=0  -> 
      - $: keyword 'if' is not supported
      - $.a: keyword 'allOf' is not supported
open object          depth=3 properties=2 enum_values=0  -> 
      - $: additionalProperties must be false
      - $.note: not in required
      - $.note: additionalProperties must be false
      - $.note.k: not in required
```

The first schema passes, and it shows the documented way to say "an integer or nothing": `order_id` is an `anyOf` of `integer` and `null`, while staying in `required`. The next two fail the root rule, the fourth uses `allOf` and `if`, and the last is the usual loose draft with open objects. A linter like this is not a replacement for the API's own validation (the guide says a non-compliant schema is rejected), but it runs offline, in a unit test, in milliseconds.

---

## 5. Practical CLI Workflows: The SDK, a Stand-In, and a Real Model

> [!IMPORTANT]
> **Steps 1 to 3 come from a local stand-in that follows the documented shape, not from the provider.** Its "model" is a few regular expressions and it can be told to refuse, to be cut off, or to ignore the schema by a keyword in the user text. Its replies prove nothing about what a real model writes. No key is used (a placeholder string is passed because the SDK requires one). Step 4 is different: it runs a real open-weight model on this machine. Everything ran on 2026-12-26 with Python 3.13.14 on Windows, `openai` 3.76.1 and `pydantic` 2.14.4.

### Step 1: the stand-in and the SDK's `parse` helper

The stand-in is the one of Module 06 with `response_format` handling added: it returns the JSON for a ticket, or a refusal, or a reply cut at 30 characters with `finish_reason` `length`, or a reply with an illegal enum value (what an unconstrained server could return).

```python
import json, re, threading
from http.server import BaseHTTPRequestHandler, HTTPServer

LOG = []                                      # every request the server received

def make_content(text):
    """The stand-in's 'model': pull fields out of the user text with regular expressions."""
    who = re.search(r"from (\w+)", text)
    order = re.search(r"#(\d+)", text)
    prio = "high" if "urgent" in text else "low"
    return {"customer": who.group(1) if who else "unknown", "priority": prio, "order_id": int(order.group(1)) if order else None}

def reply_chat(body):
    text = body["messages"][-1]["content"]
    rf = body.get("response_format", {"type": "text"})
    msg = {"role": "assistant", "content": None, "refusal": None}
    finish = "stop"
    if "REFUSE" in text:                                    # scenario 1: the model declines
        msg["refusal"] = "stand-in: I can't help with that."
    elif rf["type"] == "text":
        msg["content"] = "Here is the JSON you asked for: " + json.dumps(make_content(text))
    else:
        data = make_content(text)
        if "LOOSE" in text:                                 # scenario 2: a server that does not enforce the schema
            data["priority"] = "urgent"
        raw = json.dumps(data)
        if "TRUNCATE" in text:                              # scenario 3: output budget reached mid-object
            raw, finish = raw[:30], "length"
        msg["content"] = raw
    return 200, {"id": "chatcmpl-standin", "object": "chat.completion", "created": 0, "model": body["model"],
                 "choices": [{"index": 0, "message": msg, "finish_reason": finish}],
                 "usage": {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}}

def reply_responses(body):
    text = body["input"] if isinstance(body["input"], str) else body["input"][-1]["content"]
    data = json.dumps(make_content(text)); status, details = "completed", None
    if "TRUNCATE" in text: data, status, details = data[:30], "incomplete", {"reason": "max_output_tokens"}
    out = [{"id": "msg_1", "type": "message", "role": "assistant", "status": "completed",
            "content": [{"type": "output_text", "text": data, "annotations": []}]}]
    return 200, {"id": "resp_standin", "object": "response", "created_at": 0, "model": body["model"], "status": status,
                 "incomplete_details": details, "output": out, "parallel_tool_calls": True, "tool_choice": "auto", "tools": [], "error": None}

class H(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        LOG.append({"path": self.path, "body": body})
        routes = {"/v1/chat/completions": reply_chat, "/v1/responses": reply_responses}
        code, out = routes[self.path](body) if self.path in routes else (404, {"error": {"message": "unknown path"}})
        data = json.dumps(out).encode()
        self.send_response(code); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data))); self.end_headers(); self.wfile.write(data)
    def log_message(self, *a): pass

def start():
    srv = HTTPServer(("127.0.0.1", 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f"http://127.0.0.1:{srv.server_port}/v1"
```

The SDK's `chat.completions.parse` takes a Pydantic class as `response_format`, converts it to a strict schema, sends it, and parses the reply back into an object.

```python
import json, openai
from typing import Optional, Literal
from pydantic import BaseModel
from standin import start, LOG

class Ticket(BaseModel):
    customer: str
    priority: Literal["low", "medium", "high"]
    order_id: Optional[int]

srv, base = start()
client = openai.OpenAI(base_url=base, api_key="not-used")
print("openai", openai.__version__)

def ask(text):
    return client.chat.completions.parse(model="any-model", messages=[{"role": "user", "content": text}], response_format=Ticket)

r = ask("Ticket from Alice about order #8821, urgent")
rf = LOG[-1]["body"]["response_format"]
print("response_format sent:", json.dumps(rf, indent=1))
print("schema keys:", rf["json_schema"]["schema"]["required"], "additionalProperties:", rf["json_schema"]["schema"]["additionalProperties"])
m = r.choices[0].message
print("\nok       ->", m.parsed, "| refusal:", m.refusal, "| finish_reason:", r.choices[0].finish_reason)

m = ask("REFUSE this please").choices[0].message
print("refusal  -> parsed:", m.parsed, "| content:", m.content, "| refusal:", m.refusal)

for label, text in (("loose", "Ticket from Bo LOOSE"), ("length", "Ticket from Cy about #12 TRUNCATE")):
    try:
        ask(text)
    except Exception as e:
        print(f"{label:<8} -> {type(e).__name__}: {str(e).splitlines()[0][:110]}")
srv.shutdown()
```

**Output** (from the stand-in, not from the provider):

```text
openai 3.76.1
response_format sent: {
 "type": "json_schema",
 "json_schema": {
  "schema": {
   "properties": {
    "customer": {
     "title": "Customer",
     "type": "string"
    },
    "priority": {
     "enum": [
      "low",
      "medium",
      "high"
     ],
     "title": "Priority",
     "type": "string"
    },
    "order_id": {
     "anyOf": [
      {
       "type": "integer"
      },
      {
       "type": "null"
      }
     ],
     "title": "Order Id"
    }
   },
   "required": [
    "customer",
    "priority",
    "order_id"
   ],
   "title": "Ticket",
   "type": "object",
   "additionalProperties": false
  },
  "name": "Ticket",
  "strict": true
 }
}
schema keys: ['customer', 'priority', 'order_id'] additionalProperties: False

ok       -> customer='Alice' priority='high' order_id=8821 | refusal: None | finish_reason: stop
refusal  -> parsed: None | content: None | refusal: stand-in: I can't help with that.
loose    -> ValidationError: 1 validation error for Ticket
length   -> LengthFinishReasonError: Could not parse response content as the length limit was reached - CompletionUsage(completion_tokens=0, prompt
```

Read the request first: `type` is `json_schema`, and under it sit `name` (the class name), `strict: true` and the schema, with `additionalProperties: false` and all three keys in `required` added by the SDK. `order_id` is an `anyOf` of integer and null, the way an optional value is written in strict mode. Then the four outcomes. The normal reply arrives as a typed object (`m.parsed`), not a string. The refusal arrives with `parsed` and `content` both `None` and the text in `refusal`; a host that reads `content` first gets `None`. The enum violation raises Pydantic's `ValidationError` inside `parse`, so even with a helper the schema is checked a second time on your side. And a reply cut off by the output budget raises `LengthFinishReasonError` (the message printed here is the SDK's own).

### Step 2: the same request in the Responses API, and JSON mode

```python
import json, openai
from typing import Optional, Literal
from pydantic import BaseModel
from standin import start, LOG

class Ticket(BaseModel):
    customer: str
    priority: Literal["low", "medium", "high"]
    order_id: Optional[int]

srv, base = start()
client = openai.OpenAI(base_url=base, api_key="not-used")

# 1. JSON mode: only the type is sent, no schema
r = client.chat.completions.create(model="m", messages=[{"role": "user", "content": "Reply in JSON. Ticket from Dan #5"}], response_format={"type": "json_object"})
print("json_object request sent:", LOG[-1]["body"]["response_format"], "-> content:", r.choices[0].message.content)

# 2. Responses API: the schema lives under text.format, flat (name, schema, strict beside type)
r = client.responses.parse(model="m", input="Ticket from Alice about order #8821, urgent", text_format=Ticket)
fmt = LOG[-1]["body"]["text"]["format"]
print("\ntext.format sent:", {k: (v if k != "schema" else "{...}") for k, v in fmt.items()})
print("parsed:", r.output_parsed, "| status:", r.status)

# 3. Responses API: running out of output budget is reported in status, not in finish_reason
r = client.responses.create(model="m", input="Ticket from Cy about #12 TRUNCATE", text={"format": {"type": "json_schema", "name": "Ticket", "strict": True, "schema": fmt["schema"]}})
print("\nstatus:", r.status, "| incomplete_details.reason:", r.incomplete_details.reason, "| text so far:", r.output[0].content[0].text)
srv.shutdown()
```

**Output** (from the stand-in):

```text
json_object request sent: {'type': 'json_object'} -> content: {"customer": "Dan", "priority": "low", "order_id": 5}

text.format sent: {'type': 'json_schema', 'strict': True, 'name': 'Ticket', 'schema': '{...}'}
parsed: customer='Alice' priority='high' order_id=8821 | status: completed

status: incomplete | incomplete_details.reason: max_output_tokens | text so far: {"customer": "Cy", "priority":
```

JSON mode sends only `{'type': 'json_object'}`: there is nowhere to put a schema, so keys and values are whatever the model decides, and the prompt had to say "JSON" (the stand-in's reply looked right only because its rules write that shape). In the Responses API the same schema sits under `text.format`, flat, with `type`, `name`, `strict` and `schema` side by side, matching the guide's example. The truncation signal also differs: there is no `finish_reason`; the response has `status: "incomplete"` and `incomplete_details.reason` of `max_output_tokens`, which is what the guide checks. A host that supports both APIs needs both checks.

### Step 3: validating a saved reply on the command line

A `.json` reply saved from a log can be checked against the schema the SDK sent. The `jsonschema` package (4.26.0 here) does it; its command-line tool prints a deprecation warning, so a short script is used.

```bash
python - <<'PY'
import json, jsonschema, openai
from typing import Optional, Literal
from pydantic import BaseModel
class Ticket(BaseModel):
    customer: str
    priority: Literal["low", "medium", "high"]
    order_id: Optional[int]

plain = Ticket.model_json_schema()                                        # what Pydantic writes by itself
strict = openai.pydantic_function_tool(Ticket)["function"]["parameters"]  # what the SDK sends (see Lesson 06, Step 4)
print("additionalProperties: plain =", plain.get("additionalProperties", "(absent)"), "| SDK =", strict["additionalProperties"])
docs = {"good": {"customer": "Alice", "priority": "high", "order_id": None},
        "bad": {"customer": "Alice", "priority": "urgent", "order_id": "8821"},
        "extra key": {"customer": "Alice", "priority": "low", "order_id": 5, "note": "x"}}
for label, schema in (("plain", plain), ("strict", strict)):
    v = jsonschema.Draft202012Validator(schema)
    for name, doc in docs.items():
        errs = sorted(v.iter_errors(doc), key=lambda e: list(e.path))
        print(f"{label:<6} {name:<10} ->", "valid" if not errs else "; ".join(f"{'/'.join(map(str, e.path)) or '(root)'}: {e.validator} failed" for e in errs))
PY
```

**Output:**

```text
additionalProperties: plain = (absent) | SDK = False
plain  good       -> valid
plain  bad        -> order_id: anyOf failed; priority: enum failed
plain  extra key  -> valid
strict good       -> valid
strict bad        -> order_id: anyOf failed; priority: enum failed
strict extra key  -> (root): additionalProperties failed
```

The two schemas differ in one line, and it matters. The schema Pydantic writes by itself has no `additionalProperties` at all, so an `extra key` reply passes; the strict schema the SDK sends rejects it. This is the reason to send the SDK's version (or add `additionalProperties: false` yourself) rather than a schema exported straight from a model class, and the reason to validate saved replies against the *strict* schema in your tests.

### Step 4: constrained decoding on a real small model

Here nothing is simulated. The program loads Qwen2.5-0.5B-Instruct (a small model: expect it to behave differently from a frontier model), asks it to extract the same three fields from 12 constructed tickets, and runs the 12 tickets twice with greedy decoding: once with only a prompt that asks for JSON, once with a logits processor that allows only tokens that keep the text a prefix of a regular expression for the ticket object. The regular expression is a fixed-order stand-in for the schema (`customer` as letters, `priority` as one of three words, `order_id` as `null` or up to six digits), and a library like Outlines builds such automata from a schema; this is the 40-line hand-made version. It needs `torch`, `transformers` and `regex`, so it is a plain block (torch 2.16.0 CPU build, transformers 5.27.1; this machine's CPU, one run; the printed seconds depend on what else the machine was doing).

```python
import json, re, time, collections, torch, transformers, regex
from transformers import AutoTokenizer, AutoModelForCausalLM, LogitsProcessor, LogitsProcessorList
torch.manual_seed(0); torch.set_num_threads(4)
print("torch", torch.__version__, "transformers", transformers.__version__)
name = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name).eval()

SYSTEM = 'Extract the support ticket as JSON with the keys customer (string), priority ("low", "medium" or "high") and order_id (integer or null). Reply with the JSON only.'
TEXTS = [  # constructed tickets
 "Ticket from Alice about order #8821, urgent, the parcel never came.", "Bob here, no rush, a question about the invoice.",
 "From Carla: order #9914 arrived damaged, high priority.", "Dev wants to change his address, low priority. No order yet.",
 "Ticket from Elena about order #1203, medium importance, wrong colour.", "Frank: site is down for all our users, high priority!",
 "Ticket from Gita about order #77, can wait until next week.", "Hana asks where order #4410 is, medium importance.",
 "Ivan, order #5, refund requested, high priority.", "Jo from accounting: no order number, low priority, checking the VAT line.",
 "Ticket from Kim about order #3021, very urgent, wedding on Saturday.", "Lena asks about shipping to Norway, low priority."]

GOLD = [("Alice","high",8821),("Bob","low",None),("Carla","high",9914),("Dev","low",None),("Elena","medium",1203),("Frank","high",None),
        ("Gita","low",77),("Hana","medium",4410),("Ivan","high",5),("Jo","low",None),("Kim","high",3021),("Lena","low",None)]
FENCE = "`" * 3                                                    # the markdown code fence
strip = lambda o: re.sub("^" + FENCE + r"(?:json)?\s*|\s*" + FENCE + "$", "", o.strip())
show = lambda o: repr(o).replace(FENCE, "[fence]")[:120]
PATTERN = regex.compile(r'\{"customer": "[A-Za-z]+", "priority": "(low|medium|high)", "order_id": (null|[0-9]{1,6})\}')
vocab = [tok.decode([i]) for i in range(len(tok))]                  # text of every token id
by_first = {}
for i, t in enumerate(vocab):
    if t and i not in tok.all_special_ids: by_first.setdefault(t[0], []).append(i)
EOS = tok.convert_tokens_to_ids("<|im_end|>")

class SchemaMask(LogitsProcessor):
    def __init__(self, start): self.start, self.overrides, self.steps, self.log = start, 0, 0, []
    def __call__(self, input_ids, scores):
        prefix = tok.decode(input_ids[0, self.start:])
        allowed = []
        if PATTERN.fullmatch(prefix): allowed = [EOS]               # the object is complete: only the end token is legal
        else:
            for ch in {c for c in map(chr, range(32, 127)) if PATTERN.fullmatch(prefix + c, partial=True)}:
                allowed += [i for i in by_first.get(ch, []) if PATTERN.fullmatch(prefix + vocab[i], partial=True)]
        mask = torch.full_like(scores, float("-inf")); mask[0, allowed] = 0
        top = scores[0].argmax().item(); self.steps += 1
        if top not in set(allowed): self.overrides += 1; self.log.append(vocab[top])
        return scores + mask

def run(text, constrained):
    prompt = tok.apply_chat_template([{"role": "system", "content": SYSTEM}, {"role": "user", "content": text}], tokenize=False, add_generation_prompt=True)
    ids = tok(prompt, return_tensors="pt"); n = ids["input_ids"].shape[1]; proc = SchemaMask(n)
    out = model.generate(**ids, max_new_tokens=60, do_sample=False, logits_processor=LogitsProcessorList([proc]) if constrained else None, pad_token_id=EOS)
    return tok.decode(out[0, n:], skip_special_tokens=True), proc

def parses(s):
    try: json.loads(s); return True
    except ValueError: return False
def exact(s, gold):
    try: d = json.loads(s)
    except ValueError: return False
    return (d.get('customer'), d.get('priority'), d.get('order_id')) == gold
def schema_ok(s):
    try: d = json.loads(s)
    except ValueError: return False
    return (isinstance(d, dict) and set(d) == {"customer", "priority", "order_id"} and isinstance(d["customer"], str)
            and d["priority"] in ("low", "medium", "high") and (d["order_id"] is None or (isinstance(d["order_id"], int) and not isinstance(d["order_id"], bool))))

for constrained in (False, True):
    t0 = time.time(); outs = []; ov = st = 0; wanted = collections.Counter()
    for t in TEXTS:
        o, p = run(t, constrained); outs.append(o); ov += p.overrides; st += p.steps; wanted.update(p.log)
    label = "constrained to the schema" if constrained else "prompt only, no constraint"
    print(f"\n{label}: {sum(map(parses, outs))}/12 parse as JSON, {sum(map(schema_ok, outs))}/12 match the schema   ({time.time() - t0:.0f} s)"
          + (f"; the mask overrode the model's first choice at {ov} of {st} steps" if constrained else ""))
    print(f"   all three fields equal to the label (after stripping a fence, if any): {sum(exact(strip(o), g) for o, g in zip(outs, GOLD))}/12")
    if constrained: print("   tokens the model preferred but the grammar forbade:", {k.replace(FENCE, "[fence]"): n for k, n in wanted.most_common(4)})
    else:
        print(f"   after stripping the markdown fence by hand: {sum(schema_ok(strip(o)) for o in outs)}/12 match the schema")
    for t, o in list(zip(TEXTS, outs))[:4]: print("  ", show(o))
wrong = [(t, o) for t, o in zip(TEXTS, outs) if not exact(o, GOLD[TEXTS.index(t)])]
print("\nschema-valid but not equal to the label (constrained run):")
for t, o in wrong[:3]: print("  ", t[:55], "->", o)
```

**Output** (real run of a real model):

```text
torch 2.16.0+cpu transformers 5.27.1
prompt only, no constraint: 0/12 parse as JSON, 0/12 match the schema   (81 s)
   all three fields equal to the label (after stripping a fence, if any): 10/12
   after stripping the markdown fence by hand: 12/12 match the schema
   '[fence]json\n{\n  "customer": "Alice",\n  "priority": "high",\n  "order_id": 8821\n}\n[fence]'
   '[fence]json\n{\n  "customer": "Bob",\n  "priority": "low",\n  "order_id": null\n}\n[fence]'
   '[fence]json\n{\n  "customer": "Carla",\n  "priority": "high",\n  "order_id": 9914\n}\n[fence]'
   '[fence]json\n{\n  "customer": "dev",\n  "priority": "low",\n  "order_id": null\n}\n[fence]'
constrained to the schema: 12/12 parse as JSON, 12/12 match the schema   (94 s); the mask overrode the model's first choice at 14 of 258 steps
   all three fields equal to the label (after stripping a fence, if any): 10/12
   tokens the model preferred but the grammar forbade: {'[fence]': 12, '":"': 1, ' our': 1}
   '{"customer": "Alice", "priority": "high", "order_id": 8821}'
   '{"customer": "Bob", "priority": "low", "order_id": null}'
   '{"customer": "Carla", "priority": "high", "order_id": 9914}'
   '{"customer": "dev", "priority": "low", "order_id": null}'
schema-valid but not equal to the label (constrained run):
   Dev wants to change his address, low priority. No order -> {"customer": "dev", "priority": "low", "order_id": null}
   Frank: site is down for all our users, high priority! -> {"customer": "all", "priority": "high", "order_id": 0}
```

In the printed replies `[fence]` stands for the three backtick characters of a markdown code fence; the program swaps them in before printing so the output can sit inside this page's own code block.

Read the two blocks against each other. **Prompt only:** 0 of 12 replies parse. Every one of the 12 opens with three backticks and `json`, the markdown fence a chat model writes by habit, so `json.loads` rejects all of them even though the JSON inside is correct: after stripping the fence by hand, 12 of 12 match the schema and 10 of 12 equal the labelled values. The "failure rate" of prompted JSON in this run is entirely a formatting habit. **Constrained:** 12 of 12 parse and match the schema with no stripping. The mask overrode the model's own first choice at 14 of 258 generation steps; the counter shows what it preferred at those steps: the fence token 12 times (once per ticket, at the very first position), and once each `":"` and ` our`, two tokens the grammar did not allow at those positions (I did not trace where). So the constraint did two things: it removed the fence, and it blocked two other tokens that would have broken the structure. It did not make the answers better: **10 of 12 are equal to the label in both runs**, and the two wrong ones are valid-looking and wrong. "Dev" came back as `"dev"` (a lowercase name where the label has a capital) and the ticket "site is down for all our users" gave `"customer": "all"` and `"order_id": 0`, a customer name the model picked out of the sentence and an order number it made up because the grammar demanded a digit string and the model preferred a number over `null`. Both would pass a schema validator. That is the limit of the guarantee, measured: the shape is enforced, the content is the model's. Caveats: one small model, greedy decoding, 12 constructed tickets, one run on this machine's CPU, and a hand-written regular expression standing in for a real schema compiler.

---

## 6. Going Deeper

**What the strict subset supports.** From the guide's "Supported schemas" section (read 2026-12-26): the types are string, number, boolean, integer, object, array, enum and `anyOf`. Strings accept `minLength`, `maxLength`, `pattern` and `format` (with date-time, time, date, duration, email, hostname, ipv4, ipv6 and uuid as the listed formats); numbers accept `multipleOf`, `maximum`, `exclusiveMaximum`, `minimum` and `exclusiveMinimum`; arrays accept `minItems` and `maxItems`. Unsupported: `allOf`, `not`, `dependentRequired`, `dependentSchemas`, `if`, `then`, `else`. The limits are 5,000 object properties for the root schema and for each definition, 10 levels of nesting, 120,000 Unicode code points of total string size, and 1,000 enum values per schema (an enum of more than 250 values has a further limit of 15,000 code points on its strings). Definitions with `$defs` and `$ref` are supported, recursion is supported (`"$ref": "#"`), and each definition counts once toward the object limit however often it is referenced. For **fine-tuned models** the guide lists extra restrictions: the string and number constraints, `patternProperties` and `minItems` and `maxItems` are not supported there. Read the live page before relying on any of this; it is exactly the kind of list that changes.

**The cost side.** The guide says that "the first request you make with any schema will have additional latency as our API processes the schema, but subsequent requests with the same schema will not have additional latency." That is all it says in the text I read: no figure is given and neither is the mechanism. If your service uses many different schemas (one per customer, say) expect that first-use cost to repeat per schema; if it uses a few, it is a warm-up cost you can pay at start-up. The schema is also sent with every request, so it adds input tokens like the tool declarations of Module 06; measure its size with `json.dumps` and trim descriptions that the field names already carry.

**Names, descriptions and order.** The Chat Completions reference gives `name` as required, drawn from a-z, A-Z, 0-9, underscores and dashes with a maximum length of 64, and `description` as an optional text that the model uses "to determine how to respond in the format". Field descriptions in the schema are the cheapest place to say what a field means ("priority: high only if the customer reports an outage or a deadline"), and in Step 4 the missing definition of "high" is exactly where a small model went wrong. Whether a provider emits keys in the schema's order or any order is not something the documentation I read says; do not depend on it.

**Refusals.** The guide says a structured response can carry a `refusal` and that "a refusal does not necessarily follow the schema you have supplied". The Chat Completions reference types `message.refusal` as a string or null. So the shape guarantee is conditional: with a refusal there is no object to parse, which is why the host in Program 2 checks it first.

**Why constrained decoding can still be wrong, and sometimes worse.** The mask removes invalid continuations; it does not tell the model what is true. It can also push the model onto a path it would not have chosen: in Step 4 the mask overrode the model's first choice at only 14 of 258 steps, and 12 of those 14 were the opening of a markdown fence; but at one step it forced a digit string where the model would have said `null`, and the invented `order_id` of 0 is the result. In general a very restrictive grammar can force a low-probability token when the model "wanted" something the grammar forbids, so a tight enum on a hard classification can produce confident-looking wrong labels. Measure on labelled examples (Step 4's last lines) rather than trusting the shape.

**Which API.** Structured Outputs exists for the reply (`response_format` in Chat Completions, `text.format` in Responses) and for tool arguments (`strict: true`, Module 06). Use the reply form when the *answer* is the structured thing (extraction, classification); use tools when the model should *act*. They can be combined in one conversation.

**Other providers.** Anthropic's and Google's APIs have their own ways to request structured replies; Modules 10 and 11 read them from their documentation with the same stand-in method. The schema subset differs between providers, so a schema that passes one provider's strict mode may be rejected by another's.

---

## 7. Hands-On Lab: Constrain, Break, Measure

**Goal.** By the end you will have run the mask by hand, linted a schema, caused each of the three non-answers, and seen what the mask does and does not fix on a real model.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Step 3 needs `openai` and `pydantic` in a virtual environment and the stand-in of Section 5. Step 4 needs `torch`, `transformers` and `regex` and about two minutes of CPU.

### Step 1: change the scores

Run Program 1. Change the score of `urgent` from 3.3 to 1.0 and predict (a) the probability of `urgent` and the total mass on forbidden tokens before masking, (b) the most likely token after masking.

<details>
<summary>Answer</summary>

(a) `urgent` falls from 0.428 to 0.070 and the mass on forbidden tokens from 0.594 to 0.340; `high` (2.6) is now the largest score and the most likely token even before masking, at 0.346. (b) After masking the most likely token is `high` at 0.524, and the whole renormalised table (`low` 0.318, `medium` 0.158, `high` 0.524) is identical to the first run: it does not depend on the forbidden scores at all, since they are removed from the sum. This is the useful property of a mask: the result among legal tokens is the same whatever the model thought about illegal ones.
</details>

### Step 2: lint your own schema

Run Program 3 and add a schema of your own with a nested list of objects. Which of the three rules does it break first, and which error is *not* caught by this linter but is by the API?

### Step 3: provoke the non-answers

Run the SDK program of Step 1. Add a fifth request whose text contains `REFUSE` and use `client.chat.completions.create` instead of `parse`, with the same `response_format`. What is `content`, what is `refusal`, and what does `json.loads(content)` do?

### Step 4: measure the shape against the content

Run the real-model program. Change one ticket text so that the priority is genuinely unclear ("whenever, but also it blocks our launch") and look at what the constrained run writes. Then find the ticket whose `order_id` came out as 0 and check whether the label said `null`.

### Change one thing and predict

In the real-model program, replace the regular expression's priority group `(low|medium|high)` with `(low|high)`. Before running, predict what happens to the ticket labelled `medium`.

<details>
<summary>Answer</summary>

The grammar no longer contains `medium`, so the model cannot write it; it must write `low` or `high`, whichever it scores higher at that position. Every reply still parses and matches the (new, smaller) schema, but the `medium` tickets can no longer be right, so the count of replies equal to the label drops by at least the number of `medium` tickets in the set (two of the twelve). A schema that is narrower than the real data is a silent accuracy loss, and no validity check will show it.
</details>

### Stretch

Extend the regular expression to allow the keys in any order, or build the automaton from the lint program's schema. How much of the work is the grammar and how much is the model? No solution is given.

### What you should have noticed

Shape and truth are different guarantees. The mask took the parse rate from almost nothing to everything without making the model smarter, and the remaining errors were content errors that only a labelled check can see. The host code (refusal, truncation, parse, validate) is small, ordinary and testable offline.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The parser fails on a fraction of replies.</b></summary>

**Situation.** A pipeline that asks for JSON in the prompt fails to parse a share of replies; the failing ones start with three backticks.

**Question.** What do you check and change?

**Answer.** Check how the replies differ: in Step 4 all 12 unconstrained replies were wrapped in a markdown fence, so `json.loads` failed on every one even though 12 of 12 matched the schema once the fence was stripped. The remedy is to ask for the shape through `response_format` instead of prose (and keep a fence-stripping fallback only for providers or modes without it). A pass is a parse rate of 100% on a fixed set of test prompts, measured before and after the change; a fail is any reply the parser rejects.
</details>

<details>
<summary><b>Checkpoint 2: Records are well-formed and wrong.</b></summary>

**Situation.** After switching to strict mode no reply fails validation, yet reviewers say the priorities are often wrong.

**Question.** Is strict mode failing?

**Answer.** No: it guarantees the shape, and the shape is right. Check accuracy separately: take a labelled sample (the lesson used 12 constructed tickets; use real, reviewed ones), compare the three fields with the labels and report the exact-match rate. If it is low, change the prompt, add field descriptions that define each value, add few-shot examples, or move to a stronger model. Check that the enum is not narrower than your data (the predict exercise above).
</details>

<details>
<summary><b>Checkpoint 3: A request is rejected, or a reply is cut off.</b></summary>

**Situation.** A schema that worked in testing is rejected after someone adds a union at the top level, and another endpoint returns objects cut off in the middle.

**Question.** What do you check?

**Answer.** For the rejection, lint the schema offline against the documented rules (Program 3: object root, no `anyOf` at the root, `additionalProperties: false`, all keys required, no unsupported keywords, depth and size limits) and read the API's error. For the cut-off objects, check the stopping signal before parsing: `finish_reason` of `length` in Chat Completions, `status` of `incomplete` with `max_output_tokens` in Responses, and raise the output budget or shorten the schema. A pass is a test that feeds Program 2's six constructed choices through your handler and gets six distinct outcomes.
</details>

---

## Key takeaways

- **What are the three ways to ask for JSON?** A prompt (no guarantee), JSON mode (valid JSON, no schema) and Structured Outputs with `strict: true` (valid JSON that adheres to your schema, per the guide).
- **How can a decoder make an invalid token impossible?** It sets the score of every token that cannot continue a valid document to minus infinity before the softmax; in the constructed example the forbidden tokens held 0.594 of the probability and now hold 0.
- **What did the constraint change on a real model?** With a prompt alone 0 of 12 replies parsed because every one was wrapped in a markdown fence; with the constraint 12 of 12 parsed and matched the schema, and exact-match on the labels was 10 of 12 either way.
- **Does a valid shape mean a right answer?** No: constrained replies can still carry the wrong customer name or priority, so measure exact-match on labelled examples.
- **What must a host check, and in what order?** Refusal, then the stopping reason (`length`, or `incomplete` in Responses), then parse, then validate.
- **What does strict mode require of the schema?** An object at the root (not an `anyOf`), `additionalProperties: false`, every property in `required`, optional values as nullable types, no `allOf` or `if`, within the documented size limits.
- **Where does the Responses API put the schema?** Under `text.format`, flat; Chat Completions puts it under `response_format.json_schema`.
- **Why export a schema through the SDK and not straight from Pydantic?** Pydantic's own schema has no `additionalProperties: false`, so extra keys pass it; the SDK's version rejects them.

## Glossary: terms in one line

- **structured outputs**: a request setting under which the reply must match a JSON Schema you supply.
- **JSON mode**: a setting that makes the reply valid JSON but without any schema.
- **response_format**: the Chat Completions parameter that selects `text`, `json_object` or `json_schema`.
- **text.format**: where the Responses API carries the same choice.
- **constrained decoding**: choosing each next token only from those that keep the output valid under a grammar.
- **logit mask**: a vector of 0 and minus infinity added to the scores so illegal tokens get probability 0.
- **refusal**: a reply in which the model declines, with the text in a `refusal` field and no schema-shaped content.
- **incomplete response**: a reply stopped by the output limit (`length`, or `max_output_tokens` in Responses).
- **nullable type**: a type that also allows `null`, used to make a required key optional.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-26.

- [OpenAI Structured Outputs guide](https://developers.openai.com/api/docs/guides/structured-outputs) - the comparison with JSON mode, `text.format`, supported schemas and limits, refusals, incomplete responses, first-request latency.
- [OpenAI API reference: Chat Completions, create](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) - `response_format` types, `json_schema` fields (`name`, `description`, `schema`, `strict`), `message.refusal`, `finish_reason` values.
- [Efficient Guided Generation for Large Language Models (Willard and Louf, 2023)](https://arxiv.org/abs/2307.09702) - generation as transitions of a finite-state machine with an index over the vocabulary.
- [JSON Schema: Understanding JSON Schema](https://json-schema.org/understanding-json-schema/) - the vocabulary used in the lint program.
- Model and software used for Step 4: [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct), `torch` 2.16.0, `transformers` 5.27.1, `regex`; Steps 1 to 3: `openai` 3.76.1, `pydantic` 2.14.4, `jsonschema` 4.26.0.

---

## Next

Continue to **[Module 08: The Embeddings API](../08-the-embeddings-api/README.md)**, which moves from generated text to vectors.
