# Tools: Definition and Schemas

> **Prerequisites:** [Lesson 03: Building a ReAct Agent From Scratch](../03-building-a-react-agent-from-scratch/README.md) and [Track 06, Module 07: Structured Outputs and JSON Schema](../../06-openai-and-the-model-landscape/07-structured-outputs-and-json-schema/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 70m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Tool Design:**
> **A tool definition is an interface for a reader that cannot ask questions.** The model sees the name, the description and the schema, and nothing else, so everything it needs to choose the tool and to fill its arguments has to be there, and everything that can be checked by code has to be checked by code. Write the description for a stranger, put every rule the host can enforce into the schema, and validate the arguments again on the host before anything runs, because a schema tells the model what is allowed and does not stop it from sending something else.

---

After this lesson you can read and write a tool definition in the shapes used by the main providers, say which part of it the model uses to choose and which part to fill the arguments, write a validator for the subset of JSON Schema that tools use and check it against the real `jsonschema` package, generate a definition from a Python function and see where that fails, convert a schema to the strict form that OpenAI's guide describes, lint a definition against a checklist, count what a set of tool definitions costs in prompt tokens, and measure how much the description matters on a real model. The shop, its tools, its customers and its orders are **constructed**. No key and no network call is used; the models are Qwen2.5-0.5B-Instruct and Qwen2.5-1.5B-Instruct running locally.

## 1. The question this lesson answers

In Lesson 03 the registry was three tools that worked because they were simple. A real agent has ten or fifty tools, some of which change things that cannot be changed back, and the model chooses among them from text. The question is: **what has to be in a tool definition for a model to choose it at the right time and call it with the right arguments, and what has to be checked outside the definition because the definition alone cannot enforce it?**

There are three layers, and the lesson takes them in turn. The definition is *advice to the model*: a name, a description and a JSON Schema for the arguments. The validator is *enforcement by the host*: the same schema checked in code before the tool runs, with error messages written so that the model can fix its call. The design of the tool itself is the layer under both: units in the names, bounds on the numbers, ids with a pattern, an idempotency key on anything that changes the world, so that even a call that passes the checks cannot do much harm. A measured experiment at the end shows how far the description alone moves a small model.

---

## 2. Visual Mental Models

### Three layers between the model and the effect

```mermaid
flowchart TD
    M["Model: reads name, description and schema, writes a tool call"] --> V["Host validator: checks the arguments against the schema"]
    V -- "invalid" --> E["Error observation naming the argument and the rule"]
    V -- "valid" --> T["Tool function: its own checks, bounds, idempotency"]
    E --> M
```

The schema appears twice: as text the model reads and as rules the validator applies. If you only do the first, the model's compliance is the only protection. If you only do the second, the model never learns what is allowed and wastes steps on errors. The error observation is the bridge: it says which argument was wrong and what is allowed, which is what a model needs in order to correct the call.

### What the model uses for what

```mermaid
flowchart TD
    N["Name and description"] --> C["Choosing: which tool, and whether to call one at all"]
    S["Parameter names, types, enums, descriptions"] --> F["Filling: the value of each argument"]
    X["Bounds, patterns, required, additionalProperties"] --> G["Checking: what the host rejects"]
```

The name and the description decide *whether and which*. The parameter section decides *what goes in*. The constraints are for the host, though a model that sees `"maximum": 120` may also use it. In Section 5 the two halves are separated by an experiment: the same six tools with no descriptions, with a vague description, and with names replaced by `f1` to `f6`.

### The shape of a definition

| Provider form | Where the schema goes | Note |
| :--- | :--- | :--- |
| OpenAI Responses API | a flat object: `type`, `name`, `description`, `parameters`, `strict` | `strict: true` is recommended by the guide |
| The nested form used by the Qwen chat template and by the programs in this track | `{"type": "function", "function": {"name", "description", "parameters"}}` | Lesson 05 prints what the SDK actually sends |
| Anthropic Messages API | `name`, `description`, `input_schema`, and optional `input_examples` | the name must match `^[a-zA-Z0-9_-]{1,128}$` |

The content is the same in all of them: a name, a description, and a JSON Schema object for the arguments. Only the nesting and the key of the schema differ (`parameters` or `input_schema`), and the way the call comes back (`tool_calls` with a JSON string of arguments, or a `tool_use` block with an `input` object). Lesson 05 shows what the `openai` SDK puts on the wire.

---

## 3. Worked Example: A Refund Tool That Can Go Wrong

> [!NOTE]
> **A constructed scenario, not a real incident.** The shop, its charges and the refund tool are made up. No payment system is involved; the tool in the programs only appends to a list.

**The first draft.** A developer writes a refund tool in five minutes: name `refund_charge`, description "Refunds a customer charge.", parameters `charge_id` (string), `amount` (number) and `reason` (string), with only `charge_id` required. It works in a demonstration.

**What a reader of this definition cannot know.** Is `amount` in euros or in cents? A person who types "refund 49" and a payment system that counts in cents would mean 0.49 and 49.00. May `amount` be omitted, and does omission mean the full amount? May it exceed the charge? Is `reason` free text or one of a set? What does the tool return? Can it be called twice for the same charge? None of this is stated, so each answer is a guess by the model, and the guesses will differ from run to run. The tool will not complain at any of them, because a number is a number.

**The second draft.** The name becomes specific, the description says what the tool does, when to use it and what it cannot do. The amount becomes `amount_cents`, an integer with a minimum of 1 and a maximum, described with an example ("4900 means 49.00"). The reason becomes an enum. The id gets a pattern. A required `idempotency_key` is added so that a retry of the same refund is recognised and ignored by the tool. Every one of these changes removes a guess. Program 4 lints both drafts: the first has 9 issues and the second none.

**The same checks in code.** The host validates every call against the schema (Program 1), and the tool function repeats the checks that matter, such as the amount not exceeding the charge, because the schema cannot know the charge. Then the effect happens exactly once per key.

**What the model contributes, and what it cannot.** Given the second draft, a model is much more likely to send `{"charge_id": "ch_9fX2kLm0Q", "amount_cents": 4900, ...}` than `{"amount": 49}`. But "more likely" is not a guarantee. The point of the validator and the tool-side checks is that a wrong call stops at a message and not at a payment.

**Where it goes wrong, and the fix.** The common failure is to treat the schema as the validator: to pass a `parameters` object to the model and to run whatever arguments come back. Models send strings where numbers are required, add arguments you never defined and leave out required ones. The fix is the layer in the first diagram: validate on the host, return a precise error, and let the model try again within the step limit.

---

## 4. Runnable Python Example: Validate, Generate, Make Strict, Lint

All four programs use only the standard library. None calls a model.

### Program 1: a validator for the schemas that tools use

```python
# A small validator for the part of JSON Schema that tool definitions use. Standard library only.
# It returns messages written for the MODEL that will read them: which argument, what was wrong, what is allowed.
def type_ok(value, t):
    if t == "string":  return isinstance(value, str)
    if t == "boolean": return isinstance(value, bool)
    if t == "null":    return value is None
    if t == "integer": return isinstance(value, int) and not isinstance(value, bool)       # True is an int in Python: reject it
    if t == "number":  return isinstance(value, (int, float)) and not isinstance(value, bool)
    if t == "array":   return isinstance(value, list)
    if t == "object":  return isinstance(value, dict)
    raise ValueError(f"unknown type {t!r}")

def validate(value, schema, path="arguments"):
    errors = []
    types = schema.get("type"); types = [types] if isinstance(types, str) else types
    if types and not any(type_ok(value, t) for t in types):
        return [f"{path}: expected {' or '.join(types)}, got {type(value).__name__} ({value!r})"]
    if "enum" in schema and value not in schema["enum"]:
        errors.append(f"{path}: {value!r} is not one of {schema['enum']}")
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if "minimum" in schema and value < schema["minimum"]: errors.append(f"{path}: {value} is less than the minimum of {schema['minimum']}")
        if "maximum" in schema and value > schema["maximum"]: errors.append(f"{path}: {value} is greater than the maximum of {schema['maximum']}")
    if isinstance(value, str):
        if "minLength" in schema and len(value) < schema["minLength"]: errors.append(f"{path}: text is shorter than {schema['minLength']} characters")
    if isinstance(value, list) and "items" in schema:
        for i, item in enumerate(value): errors += validate(item, schema["items"], f"{path}[{i}]")
    if isinstance(value, dict):
        props = schema.get("properties", {})
        for name in schema.get("required", []):
            if name not in value: errors.append(f"{path}: missing required argument '{name}'")
        for name, v in value.items():
            if name in props: errors += validate(v, props[name], f"{path}.{name}")
            elif schema.get("additionalProperties") is False: errors.append(f"{path}: unexpected argument '{name}' (allowed: {sorted(props)})")
    return errors

BOOK = {"type": "object", "additionalProperties": False, "required": ["title", "attendees", "duration_minutes"], "properties": {
    "title": {"type": "string", "minLength": 3},
    "attendees": {"type": "array", "items": {"type": "string"}},
    "duration_minutes": {"type": "integer", "minimum": 15, "maximum": 120},
    "priority": {"type": "string", "enum": ["low", "normal", "high"]}}}

CASES = [
 ("valid",                    {"title": "Design review", "attendees": ["ana", "ben"], "duration_minutes": 30, "priority": "high"}),
 ("valid, optional omitted",  {"title": "Design review", "attendees": [], "duration_minutes": 45}),
 ("missing required",         {"title": "Design review", "attendees": ["ana"]}),
 ("wrong type: number as text", {"title": "Design review", "attendees": ["ana"], "duration_minutes": "30"}),
 ("float for integer",        {"title": "Design review", "attendees": ["ana"], "duration_minutes": 30.5}),
 ("boolean for integer",      {"title": "Design review", "attendees": ["ana"], "duration_minutes": True}),
 ("out of range",             {"title": "Design review", "attendees": ["ana"], "duration_minutes": 500}),
 ("enum miss",                {"title": "Design review", "attendees": ["ana"], "duration_minutes": 30, "priority": "urgent"}),
 ("item of wrong type",       {"title": "Design review", "attendees": ["ana", 7], "duration_minutes": 30}),
 ("extra argument",           {"title": "Design review", "attendees": ["ana"], "duration_minutes": 30, "room": "B2"}),
 ("several at once",          {"title": "x", "attendees": "ana", "duration_minutes": 5}),
]
if __name__ == "__main__":
    for name, args in CASES:
        errs = validate(args, BOOK)
        print(f"{name:<28} {'OK' if not errs else 'REJECTED'}")
        for e in errs: print(f"      {e}")
```

**Output:**

```text
valid                        OK
valid, optional omitted      OK
missing required             REJECTED
      arguments: missing required argument 'duration_minutes'
wrong type: number as text   REJECTED
      arguments.duration_minutes: expected integer, got str ('30')
float for integer            REJECTED
      arguments.duration_minutes: expected integer, got float (30.5)
boolean for integer          REJECTED
      arguments.duration_minutes: expected integer, got bool (True)
out of range                 REJECTED
      arguments.duration_minutes: 500 is greater than the maximum of 120
enum miss                    REJECTED
      arguments.priority: 'urgent' is not one of ['low', 'normal', 'high']
item of wrong type           REJECTED
      arguments.attendees[1]: expected string, got int (7)
extra argument               REJECTED
      arguments: unexpected argument 'room' (allowed: ['attendees', 'duration_minutes', 'priority', 'title'])
several at once              REJECTED
      arguments.title: text is shorter than 3 characters
      arguments.attendees: expected array, got str ('ana')
      arguments.duration_minutes: 5 is less than the minimum of 15
```

The validator is about thirty-five lines of logic and covers `type` (one name or a list), `enum`, `required`, `properties`, `additionalProperties`, `minimum`, `maximum`, `minLength` and `items`, which is most of what a tool schema uses. Look at what it does with the cases. A valid call and a call with an optional argument omitted both pass. A missing `duration_minutes` is reported by name. The number given as text (`"30"`), the float (`30.5`) and the boolean (`True`) are all rejected for an integer field; the boolean case needs its own line in `type_ok` because in Python `True` is an instance of `int`, and without it `True` would pass as 1. The out-of-range value, the enum miss, the list item of the wrong type and the extra argument each get a message that names the argument and states what is allowed. The last case has three problems at once, and all three are reported together, because one message per round trip would waste steps. Every message begins with the path (`arguments.attendees[1]`), which is what the model needs to find the mistake.

### Program 2: a definition from a Python function

```python
# Build a tool definition from a Python function: name from the function, description from the docstring, parameters from the type hints.
# Standard library only. It covers str, int, float, bool, list[T], Literal[...] and Optional/defaults, and WARNS where it has to guess.
import inspect, json, typing
from typing import Literal, Optional, get_args, get_origin

def type_schema(tp):
    if tp is str: return {"type": "string"}
    if tp is bool: return {"type": "boolean"}               # test bool before int: bool is a subclass of int
    if tp is int: return {"type": "integer"}
    if tp is float: return {"type": "number"}
    if get_origin(tp) is list: return {"type": "array", "items": type_schema(get_args(tp)[0])}
    if get_origin(tp) is Literal: return {"type": "string", "enum": list(get_args(tp))}
    return None

def tool_from_function(fn):
    doc = inspect.getdoc(fn) or ""
    head, _, rest = doc.partition("Args:")
    descs = {}
    for line in rest.splitlines():
        if ":" in line: k, _, v = line.strip().partition(":"); descs[k.strip()] = v.strip()
    props, required, warnings = {}, [], []
    for name, p in inspect.signature(fn).parameters.items():
        tp = typing.get_type_hints(fn).get(name)
        if get_origin(tp) is typing.Union and type(None) in get_args(tp): tp = [a for a in get_args(tp) if a is not type(None)][0]
        s = type_schema(tp)
        if s is None: s = {"type": "string"}; warnings.append(f"{name}: no usable type hint, assumed string")
        if name in descs: s["description"] = descs[name]
        else: warnings.append(f"{name}: no description in the docstring")
        props[name] = s
        if p.default is inspect.Parameter.empty: required.append(name)
    if not head.strip(): warnings.append("no description in the docstring")
    schema = {"type": "object", "properties": props, "required": required}
    return {"type": "function", "function": {"name": fn.__name__, "description": head.strip(), "parameters": schema}}, warnings

def book_meeting(title: str, attendees: list[str], duration_minutes: int, priority: Literal["low", "normal", "high"] = "normal", notes: Optional[str] = None):
    """Create a calendar event and return its id. Use it only after the user has confirmed the time.

    Args:
        title: Short name of the meeting.
        attendees: Email addresses of the people to invite.
        duration_minutes: Length of the meeting, 15 to 120.
        priority: How urgent the meeting is.
    """

def sloppy(x, y: float):
    pass

for fn in (book_meeting, sloppy):
    tool, warn = tool_from_function(fn)
    print(json.dumps(tool["function"]["parameters"], separators=(",", ":")), "\n", "name:", tool["function"]["name"], "| description:", repr(tool["function"]["description"]))
    print("warnings:", warn or "none", "\n")
```

**Output:**

```text
{"type":"object","properties":{"title":{"type":"string","description":"Short name of the meeting."},"attendees":{"type":"array","items":{"type":"string"},"description":"Email addresses of the people to invite."},"duration_minutes":{"type":"integer","description":"Length of the meeting, 15 to 120."},"priority":{"type":"string","enum":["low","normal","high"],"description":"How urgent the meeting is."},"notes":{"type":"string"}},"required":["title","attendees","duration_minutes"]} 
 name: book_meeting | description: 'Create a calendar event and return its id. Use it only after the user has confirmed the time.'
warnings: ['notes: no description in the docstring'] 

{"type":"object","properties":{"x":{"type":"string"},"y":{"type":"number"}},"required":["x","y"]} 
 name: sloppy | description: ''
warnings: ['x: no usable type hint, assumed string', 'x: no description in the docstring', 'y: no description in the docstring', 'no description in the docstring'] 
```

This is the idea behind the decorators in many agent libraries: the function's name becomes the tool name, the first paragraph of the docstring the description, the type hints the types, the lines under `Args:` the parameter descriptions, and a default value makes a parameter optional. For `book_meeting` the program produces a usable definition: the `Literal` becomes an enum, `list[str]` an array of strings, `Optional[str]` with a default an optional string. Its warnings are the point. `notes` has no description. And for `sloppy`, which has no hint for `x` and no docstring, the generator can only guess `string` for `x`, produce an empty description, and warn four times. A schema generated from a function is exactly as good as the function's annotations, and nothing in a type hint can say `15 to 120`: the range of `duration_minutes` is in its description but not in the schema, so the host's validator will not enforce it unless you add `minimum` and `maximum` by hand.

### Program 3: strict mode, as a function

```python
# Strict mode, as the OpenAI function-calling guide describes it (read 2026-12-27): additionalProperties must be false on every object,
# every property must be listed in required, and an optional field stays required but also allows null.
import copy, json

def strict_violations(schema, path="parameters"):
    out = []
    if schema.get("type") == "object":
        if schema.get("additionalProperties") is not False: out.append(f"{path}: additionalProperties is not false")
        missing = [k for k in schema.get("properties", {}) if k not in schema.get("required", [])]
        if missing: out.append(f"{path}: not in required: {missing}")
        for k, v in schema.get("properties", {}).items(): out += strict_violations(v, f"{path}.{k}")
    if schema.get("type") == "array" and "items" in schema: out += strict_violations(schema["items"], f"{path}[]")
    return out

def make_strict(schema):
    s = copy.deepcopy(schema)
    def walk(node):
        if node.get("type") == "object":
            node["additionalProperties"] = False
            optional = [k for k in node.get("properties", {}) if k not in node.get("required", [])]
            for k in optional:                                   # optional becomes "required, but may be null"
                p = node["properties"][k]
                p["type"] = [p["type"], "null"] if isinstance(p["type"], str) else p["type"]
                if "enum" in p and None not in p["enum"]: p["enum"] = p["enum"] + [None]
            node["required"] = list(node.get("properties", {}))
            for v in node.get("properties", {}).values(): walk(v)
        if node.get("type") == "array" and "items" in node: walk(node["items"])
    walk(s); return s

original = {"type": "object", "properties": {
    "title": {"type": "string"}, "attendees": {"type": "array", "items": {"type": "string"}},
    "priority": {"type": "string", "enum": ["low", "normal", "high"]}, "notes": {"type": "string"}}, "required": ["title", "attendees"]}
print("violations before:", strict_violations(original))
strict = make_strict(original)
print("violations after :", strict_violations(strict))
print(json.dumps(strict, separators=(",", ":")))
```

**Output:**

```text
violations before: ['parameters: additionalProperties is not false', "parameters: not in required: ['priority', 'notes']"]
violations after : []
{"type":"object","properties":{"title":{"type":"string"},"attendees":{"type":"array","items":{"type":"string"}},"priority":{"type":["string","null"],"enum":["low","normal","high",null]},"notes":{"type":["string","null"]}},"required":["title","attendees","priority","notes"],"additionalProperties":false}
```

OpenAI's function-calling guide (read on 2026-12-27) recommends always enabling `strict`, and gives its requirements: `additionalProperties` must be `false` on every object and every property must be listed in `required`, and an optional field is expressed by keeping it required and adding `"null"` to its type (and to its `enum`, if it has one). The program checks those rules and applies them. Before the conversion there are two violations, the missing `additionalProperties: false` and the two properties (`priority` and `notes`) that are not in `required`. After it there are none, and the output shows what the converted schema looks like: `priority` is `["string","null"]` with `null` added to its enum, and all four properties are required. The consequence for design is that strict mode turns "optional" into "may be null", so a tool that receives `null` must treat it as absent. This function is a sketch of the rules in the guide; check any schema you send against the provider's own validation, which is the authority.

### Program 4: a linter for definitions

```python
# A linter for tool definitions. The name rule is Anthropic's (^[a-zA-Z0-9_-]{1,128}$); the other rules are MY checklist, built from
# the guidance of the Anthropic and OpenAI pages and from the failures of this lesson. Run it in CI so a bad definition never ships.
import re

def lint(tool):
    f, issues = tool["function"], []
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,128}", f["name"]): issues.append("name must match ^[a-zA-Z0-9_-]{1,128}$")
    if len(f.get("description", "").split()) < 12: issues.append("description is shorter than 12 words: say what it does, when to use it and when not")
    p = f["parameters"]
    if p.get("additionalProperties") is not False: issues.append("parameters: additionalProperties is not false, so invented arguments pass")
    for name, s in p["properties"].items():
        if "description" not in s: issues.append(f"{name}: no description")
        if s.get("type") in ("number", "integer") and not ("minimum" in s or "maximum" in s): issues.append(f"{name}: number without a minimum or maximum")
        if s.get("type") in ("number", "integer") and not re.search(r"(_cents|_kg|_minutes|_seconds|_percent|_usd|_eur|_count|_id)$", name): issues.append(f"{name}: no unit in the name")
        if name.endswith("_id") and "pattern" not in s: issues.append(f"{name}: id without a pattern")
    if re.search(r"refund|delete|send|create|cancel|charge|pay", f["name"]) and "idempotency_key" not in p["properties"]:
        issues.append("changes the world but has no idempotency_key: a retry repeats the effect")
    return issues

BAD = {"type": "function", "function": {"name": "refund_charge", "description": "Refunds a customer charge.", "parameters": {
    "type": "object", "properties": {"charge_id": {"type": "string"}, "amount": {"type": "number"}, "reason": {"type": "string"}}, "required": ["charge_id"]}}}
GOOD = {"type": "function", "function": {"name": "refund_charge", "description": "Refund part or all of ONE charge. Use it only after the customer has asked for money back and the charge id is known. "
    "The amount is in cents and may not exceed the charge. Repeating a call with the same idempotency_key has no further effect. It cannot be undone.", "parameters": {
    "type": "object", "additionalProperties": False, "required": ["charge_id", "amount_cents", "reason", "idempotency_key"], "properties": {
        "charge_id": {"type": "string", "pattern": "^ch_[A-Za-z0-9]{8,}$", "description": "Id of the charge, for example ch_9fX2kLm0Q."},
        "amount_cents": {"type": "integer", "minimum": 1, "maximum": 1000000, "description": "Amount to refund in cents: 4900 means 49.00."},
        "reason": {"type": "string", "enum": ["duplicate", "fraudulent", "requested_by_customer"], "description": "Why the refund is made."},
        "idempotency_key": {"type": "string", "description": "Any unique string for this refund; reuse it when retrying the same refund."}}}}}
for label, tool in (("BAD", BAD), ("GOOD", GOOD)):
    issues = lint(tool)
    print(f"{label}: {len(issues)} issue(s)")
    for i in issues: print("   -", i)
```

**Output:**

```text
BAD: 9 issue(s)
   - description is shorter than 12 words: say what it does, when to use it and when not
   - parameters: additionalProperties is not false, so invented arguments pass
   - charge_id: no description
   - charge_id: id without a pattern
   - amount: no description
   - amount: number without a minimum or maximum
   - amount: no unit in the name
   - reason: no description
   - changes the world but has no idempotency_key: a retry repeats the effect
GOOD: 0 issue(s)
```

The first draft of the refund tool has nine issues, and the second has none. The name rule is Anthropic's (`^[a-zA-Z0-9_-]{1,128}$`), the minimum description length echoes its advice to write at least three or four sentences per tool, and every other rule is my own checklist, drawn from the failures of this lesson: undescribed parameters, numbers without bounds or units, ids without patterns, tools that change the world without an idempotency key, and schemas that allow invented arguments. A linter does not tell you the definition is good; it tells you that it is not obviously bad, and it can run in the build so that a careless definition never reaches a model.

---

## 5. Practical CLI Workflows: What Definitions Cost and What They Buy

These runs were made on this machine on 2026-12-27 with `transformers` 5.27.1 and `jsonschema` 4.26.0 (Steps 2 and 3 on Python 3.12, Step 4 on Python 3.13). The models are `Qwen/Qwen2.5-0.5B-Instruct` (float32, on the CPU, `torch` 2.16.0) and `Qwen/Qwen2.5-1.5B-Instruct` (float16, on the laptop's RTX PRO 500 GPU, `torch` 2.11.0 with CUDA 12.8). Greedy decoding throughout. The programs of the first two steps need no model. They use the tools of `shop_tools.py` below.

### Step 1: six shop tools in four description styles

Save this as `shop_tools.py`. It holds six constructed shop tools in the nested chat form, in four styles (`clear`, `no_description`, `vague` and `opaque_names`, where the names are replaced by `f1` to `f6` and the descriptions stay clear), and 18 queries, three for each tool, each with the argument text that a correct call must contain.

```python
# shop_tools.py - six constructed shop tools in four description styles, and 18 queries with the tool each one needs.
def P(**props): return {"type": "object", "properties": {k: {"type": v} for k, v in props.items()}, "required": list(props)}
BASE = [  # (name, parameters, clear description, vague description)
 ("get_order_status", P(order_id="string"), "Look up the shipping status of ONE order by its order id (for example A1234). Use it when the customer asks where an order is or whether it has shipped. It does not list orders and it does not change anything.", "Performs an operation for the shop."),
 ("list_customer_orders", P(customer_email="string"), "List every order placed by one customer, given the customer's email address. Use it when the question is about a customer's order history. It needs an email address, not an order id.", "Performs an operation for the shop."),
 ("refund_order", P(order_id="string", reason="string"), "Refund ONE order in full and send the customer a confirmation. Use it only when the customer asks for money back. It needs the order id and a short reason, and it cannot be undone.", "Performs an operation for the shop."),
 ("search_products", P(query="string"), "Search the product catalogue by words, for example 'red desk lamp'. Use it when the customer asks whether the shop sells something. It returns names and SKUs, not stock levels.", "Performs an operation for the shop."),
 ("check_stock", P(sku="string"), "Return the number of units in stock for ONE product SKU such as SKU-4471. Use it when the customer asks how many are left or whether an item is in stock.", "Performs an operation for the shop."),
 ("calculate_shipping", P(weight_kg="number", country="string"), "Calculate the shipping cost of a parcel from its weight in kilograms and the destination country. Use it for questions about what sending something costs.", "Performs an operation for the shop."),
]
def tools(style):
    out = []
    for i, (name, params, clear, vague) in enumerate(BASE, 1):
        n, d = {"clear": (name, clear), "no_description": (name, ""), "vague": (name, vague), "opaque_names": (f"f{i}", clear)}[style]
        out.append({"type": "function", "function": {"name": n, "description": d, "parameters": params}})
    return out
GOLD = ["get_order_status", "list_customer_orders", "refund_order", "search_products", "check_stock", "calculate_shipping"]
QUERIES = [  # (query, index of the right tool, text that must appear in the arguments)
 ("Where is order A1234?", 0, "A1234"), ("Has order B77 shipped yet?", 0, "B77"), ("What's the status of order C9001?", 0, "C9001"),
 ("Show everything that anna@example.com has ordered.", 1, "anna@example.com"), ("What orders did bob@example.com place?", 1, "bob@example.com"), ("List the purchases of carol@example.com.", 1, "carol@example.com"),
 ("Please refund order A1234, the item arrived broken.", 2, "A1234"), ("I want my money back for order D55, wrong size.", 2, "D55"), ("Refund order B77 because it was a duplicate.", 2, "B77"),
 ("Do you sell waterproof hiking boots?", 3, "boots"), ("Find me a red desk lamp.", 3, "lamp"), ("Search the catalogue for USB-C cables.", 3, "USB"),
 ("How many units of SKU-4471 are left?", 4, "SKU-4471"), ("Is SKU-1020 in stock?", 4, "SKU-1020"), ("Check the stock for SKU-9087.", 4, "SKU-9087"),
 ("How much to ship 2.5 kg to Germany?", 5, "Germany"), ("Shipping cost for a 10 kg parcel to Japan?", 5, "Japan"), ("What does sending 0.8 kg to Canada cost?", 5, "Canada"),
]
if __name__ == "__main__":
    for style in ("clear", "no_description", "vague", "opaque_names"):
        t = tools(style)
        print(f"{style:<15} tools={len(t)} names={[x['function']['name'] for x in t][:3]}... words in descriptions={sum(len(x['function']['description'].split()) for x in t)}")
    print("queries:", len(QUERIES), "| per tool:", [sum(q[1] == i for q in QUERIES) for i in range(6)])
```

**Output:**

```text
clear           tools=6 names=['get_order_status', 'list_customer_orders', 'refund_order']... words in descriptions=194
no_description  tools=6 names=['get_order_status', 'list_customer_orders', 'refund_order']... words in descriptions=0
vague           tools=6 names=['get_order_status', 'list_customer_orders', 'refund_order']... words in descriptions=36
opaque_names    tools=6 names=['f1', 'f2', 'f3']... words in descriptions=194
queries: 18 | per tool: [3, 3, 3, 3, 3, 3]
```

The clear descriptions total 194 words for six tools, about 32 words each, and say what the tool does, when to use it and what it does not do. The vague style is the same one sentence of six words for all six, and the other two styles have none or have the names replaced.

### Step 2: what do the definitions cost in tokens?

Every tool definition is part of the prompt on every call, so it is a cost in tokens (and so in money and delay) before the model has read the question. The program renders a one-sentence user message with the Qwen chat template, with and without tools, and counts the tokens; it also counts the JSON with tiktoken's `cl100k_base` as a second opinion. The second tokenizer is an OpenAI one and is used only for comparison: what a given provider counts is its own.

```python
# What do tool definitions cost? Tokens of the rendered prompt with and without the tools, with Qwen2.5's tokenizer and chat template
# (tokenizer only, no model), and tiktoken's cl100k_base on the JSON as a second opinion (an OpenAI tokenizer, NOT what any provider bills for you).
import json, tiktoken
from transformers import AutoTokenizer
from shop_tools import tools
qwen = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct"); cl100k = tiktoken.get_encoding("cl100k_base")
msgs = [{"role": "user", "content": "Where is order A1234?"}]
base = len(qwen.apply_chat_template(msgs, add_generation_prompt=True, tokenize=True, return_dict=True)["input_ids"])
print(f"prompt with no tools: {base} tokens (Qwen template, one short user message)")
print(f"{'style':<15} {'tools':>5} {'prompt tokens':>13} {'tool tokens':>11} {'per tool':>9} {'cl100k of JSON':>15}")
for style in ("clear", "no_description", "vague"):
    for n in (1, 3, 6):
        t = tools(style)[:n]
        total = len(qwen.apply_chat_template(msgs, tools=t, add_generation_prompt=True, tokenize=True, return_dict=True)["input_ids"])
        print(f"{style:<15} {n:>5} {total:>13} {total - base:>11} {(total - base) / n:>9.1f} {len(cl100k.encode(json.dumps(t))):>15}")
# 24 tools: the six, repeated under four prefixes, as a stand-in for a bigger registry
big = [{"type": "function", "function": {**t["function"], "name": f"{p}_{t['function']['name']}"}} for p in ("shop", "eu", "us", "b2b") for t in tools("clear")]
total = len(qwen.apply_chat_template(msgs, tools=big, add_generation_prompt=True, tokenize=True, return_dict=True)["input_ids"])
print(f"{'clear':<15} {len(big):>5} {total:>13} {total - base:>11} {(total - base) / len(big):>9.1f} {len(cl100k.encode(json.dumps(big))):>15}")
```

**Output (tokenizers only, no model):**

```text
prompt with no tools: 38 tokens (Qwen template, one short user message)
style           tools prompt tokens tool tokens  per tool  cl100k of JSON
clear               1           217         179     179.0             101
clear               3           413         375     125.0             297
clear               6           681         643     107.2             563
no_description      1           168         130     130.0              54
no_description      3           285         247      82.3             171
no_description      6           451         413      68.8             337
vague               1           176         138     138.0              62
vague               3           309         271      90.3             195
vague               6           499         461      76.8             385
clear              24          2423        2385      99.4            2293
```

The prompt with no tools is 38 tokens. Switching tools on costs a lot for the first tool, because the template adds a block of instructions once: one clear tool adds 179 tokens, three add 375 and six add 643. After the first, the cost is per tool: the marginal cost of a tool with a clear description between three and six tools is (681 - 413) / 3, about 89 tokens, against about 55 tokens for a tool with no description ((451 - 285) / 3). Six clear tools add 643 tokens, 17 times the user message. At 24 tools (the six repeated under four prefixes, so that the names are different but the sizes the same) the tool section is 2,385 tokens and each extra tool still costs about 97. A registry of 24 verbose tools is therefore a tax of about 2,400 tokens on **every** model call of every run, and an agent that takes ten steps pays it ten times. This is the quantitative reason for the advice in Anthropic's guide to consolidate related operations into fewer tools, and for the later techniques that load tools on demand. The second opinion agrees on the shape (563 tokens for the six clear tools as JSON, 2,293 for the 24) while giving smaller counts, because it is counting the JSON and not the template's rendering.

### Step 3: the real validator against the small one

Program 1's validator was written for the lesson. The `jsonschema` package is the validator you should use in production, and the question is whether the small one agrees with it. The program imports Program 1 (saved as `p1.py`) and runs both on the same cases, plus one more: an integer written as `30.0`.

```python
# The real validator (the jsonschema package) against the small one of Program 1 (saved as p1.py), on the same 11 cases plus one more.
import importlib.metadata as md
from jsonschema import Draft202012Validator
from jsonschema.exceptions import best_match
import p1                                                         # Program 1, saved as p1.py
check = Draft202012Validator(p1.BOOK)
extra = ("integer written as 30.0", {"title": "Design review", "attendees": ["ana"], "duration_minutes": 30.0})
print("jsonschema", md.version("jsonschema"))
agree = 0
for name, args in p1.CASES + [extra]:
    mine, lib = p1.validate(args, p1.BOOK), sorted(check.iter_errors(args), key=lambda e: list(e.path))
    same = bool(mine) == bool(lib); agree += same
    print(f"{'same' if same else 'DIFFERENT':<9} {name:<28} mine: {len(mine)} error(s), jsonschema: {len(lib)} error(s)")
    if lib and name in ("out of range", "enum miss", "extra argument", "several at once"):
        print("          jsonschema says:", best_match(lib).message[:100])
print(f"{agree} of {len(p1.CASES) + 1} cases agree on accept or reject")
```

**Output:**

```text
jsonschema 4.26.0
same      valid                        mine: 0 error(s), jsonschema: 0 error(s)
same      valid, optional omitted      mine: 0 error(s), jsonschema: 0 error(s)
same      missing required             mine: 1 error(s), jsonschema: 1 error(s)
same      wrong type: number as text   mine: 1 error(s), jsonschema: 1 error(s)
same      float for integer            mine: 1 error(s), jsonschema: 1 error(s)
same      boolean for integer          mine: 1 error(s), jsonschema: 1 error(s)
same      out of range                 mine: 1 error(s), jsonschema: 1 error(s)
          jsonschema says: 500 is greater than the maximum of 120
same      enum miss                    mine: 1 error(s), jsonschema: 1 error(s)
          jsonschema says: 'urgent' is not one of ['low', 'normal', 'high']
same      item of wrong type           mine: 1 error(s), jsonschema: 1 error(s)
same      extra argument               mine: 1 error(s), jsonschema: 1 error(s)
          jsonschema says: Additional properties are not allowed ('room' was unexpected)
same      several at once              mine: 3 error(s), jsonschema: 3 error(s)
          jsonschema says: 'x' is too short
DIFFERENT integer written as 30.0      mine: 1 error(s), jsonschema: 0 error(s)
11 of 12 cases agree on accept or reject
```

The two agree on 11 of 12 cases, and where both reject they report the same number of errors, including the three at once. The one difference is the case that was added: JSON Schema counts `30.0` as an integer, because its value is a whole number, and `jsonschema` accepts it; Program 1 uses Python's `isinstance` and rejects it. A model that writes `30.0` for a minutes field is arguably right, and the strict validator would send it back for nothing. The library's messages also differ in wording: "Additional properties are not allowed ('room' was unexpected)" against Program 1's list of what is allowed, and `'x' is too short` where Program 1 says how many characters are needed. The lesson of the comparison is to use the library for the check and to write the *message* for the model yourself, since the library's wording is made for programmers.

### Step 4: does the description change what a real model does?

The same 18 queries are asked of a real model in each of the four styles, with the model free to answer in words or to call one of the six tools. A call counts as right if it names the correct tool, and as right with its argument if the arguments also contain the expected text (the order id, the email, the SKU). `No call` means the model answered without calling a tool, and `other name` a name that is not in the list.

```python
# Does the description matter? 18 queries x 4 ways of describing the same six tools, one real model, greedy decoding.
# usage: python c3.py MODEL DEVICE        needs shop_tools.py (above), torch and transformers
import json, re, sys, time, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from shop_tools import tools, QUERIES, GOLD
NAME, DEVICE = sys.argv[1], sys.argv[2]
tok = AutoTokenizer.from_pretrained(NAME)
lm = AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float16 if DEVICE == "cuda" else torch.float32, use_kernels=False).to(DEVICE).eval()
CALL = re.compile(r"<tool_call>\s*(\{.*?\})\s*</tool_call>", re.S)
def first_call(query, schemas):
    ids = tok.apply_chat_template([{"role": "user", "content": query}], tools=schemas, add_generation_prompt=True, return_tensors="pt", return_dict=True).to(DEVICE)
    with torch.no_grad(): out = lm.generate(**ids, max_new_tokens=80, do_sample=False)
    m = CALL.search(tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True))
    if not m: return None, {}
    try: d = json.loads(m.group(1)); return d.get("name"), d.get("arguments", {})
    except json.JSONDecodeError: return "<bad json>", {}
t0 = time.time()
print(f"{NAME} on {DEVICE}")
print(f"{'description style':<16} {'right tool':>10} {'right tool + argument':>22} {'no call':>8} {'other name':>11}")
for style in ("clear", "no_description", "vague", "opaque_names"):
    schemas = tools(style); names = [s["function"]["name"] for s in schemas]
    right = full = nocall = other = 0
    for q, gi, must in QUERIES:
        name, args = first_call(q, schemas)
        if name is None: nocall += 1
        elif name == names[gi]:
            right += 1; full += must.lower() in json.dumps(args).lower()
        elif name not in names: other += 1
    print(f"{style:<16} {right:>7}/18 {full:>19}/18 {nocall:>8} {other:>11}")
print(f"{time.time() - t0:.0f} s")
```

**Output, run 1: `python c3.py Qwen/Qwen2.5-1.5B-Instruct cuda`**

```text
Qwen/Qwen2.5-1.5B-Instruct on cuda
description style right tool  right tool + argument  no call  other name
clear                 18/18                  18/18        0           0
no_description        15/18                  14/18        3           0
vague                 15/18                  14/18        3           0
opaque_names          18/18                  18/18        0           0
338 s
```

**Output, run 2: `python c3.py Qwen/Qwen2.5-0.5B-Instruct cpu`**

```text
Qwen/Qwen2.5-0.5B-Instruct on cpu
description style right tool  right tool + argument  no call  other name
clear                 17/18                  17/18        0           0
no_description        12/18                  12/18        5           0
vague                 12/18                  11/18        4           0
opaque_names          12/18                  12/18        0           0
1185 s
```

**What the two runs show.** Count how many of the 18 queries each style gets right. The 1.5B model gets all 18 with the clear descriptions, and also all 18 when the names are replaced by `f1` to `f6` but the descriptions stay clear. With the names intact and the description removed or blurred it gets 15, and the three misses are all queries where it answered in words without calling any tool; in the same two styles one of its 15 right calls had the wrong argument (14 of 18 right with the argument). So for this model either good names or good descriptions were enough, and taking one away did not hurt much.

The 0.5B model behaves differently. It gets 17 of 18 with clear descriptions and 12 of 18 in each of the other three styles. The way it fails depends on what was taken away: without a description or with the vague one it often does not call a tool at all (5 and 4 queries), while with opaque names and clear descriptions it always calls something and picks the wrong tool in 6 queries. For this smaller model, neither the names nor the descriptions could be removed without a loss.

**What this does and does not show.** Each cell is one greedy run over 18 queries that I wrote for six tools I also wrote; a difference of one or two queries is within what a different wording of the queries could change, and the 0.5B and 1.5B runs differ in more than size (the 0.5B ran in float32 on the CPU and the 1.5B in float16 on the GPU, and the two ran while other jobs shared the machine, so the times printed are not a speed comparison). The result that I would stand behind is the direction: for both models a tool call depends on the text of the definition, a model's failure when the text is poor can be either silence or a wrong choice, and a bigger model needs less of it. The numbers are not a benchmark and should not be quoted as one.

---

## 6. Going Deeper: What the Providers Say

**Descriptions are the main lever.** Anthropic's guide on defining tools (platform.claude.com, read on 2026-12-27) puts the description at the centre of tool performance, and lists what a description should explain: what the tool does, when it should be used and when it should not, and what each parameter means. It asks for at least three or four sentences per tool, more for complex tools. It also suggests consolidating related operations into one tool instead of one tool per operation, putting a namespace in the names when tools span several services, and returning only high-signal information in the tool's result. The measurements of Step 2 and Step 4 are the numbers behind those sentences for a small model: more tools cost more tokens on every call, and a description is what chooses the tool when the name is not enough.

**Examples cost tokens.** The same page describes an optional `input_examples` field, with schema-validated example inputs for complex tools, and says each example adds input tokens: about 100 for an example with a few flat values and about 200 for one with nested objects. It follows that examples are for the tools whose inputs are hard to describe in words, and that the examples must be valid against the schema.

**Forcing and forbidding a call.** Both providers let the host control whether a tool is called. In the OpenAI guide `tool_choice` can be `auto` (zero, one or several calls, the default), `required` (one or more), a named function (exactly one) or `none`, and `allowed_tools` restricts the call to a subset of the tools passed, with `parallel_tool_calls` set to false to limit it to zero or one call. In Anthropic's guide `tool_choice` has four options: `auto`, `any` (it must call one of the tools), `tool` (it must call the named one) and `none`. Forcing a call is useful for extraction (you want arguments and nothing else) and harmful in a loop, where the model must be free to stop.

**Strict schemas.** In OpenAI's guide, strict mode makes calls match the schema, and the guide recommends enabling it; its restrictions (every property required, `additionalProperties` false) are the ones Program 3 implements. A strict schema removes one class of failure (an argument of the wrong type) at the price of expressing optional fields as nullable ones. It does not remove the need for the host's own checks of the *meaning* of the values, such as an amount that is allowed by the schema and larger than the charge.

**Schemas from code.** Libraries that generate schemas from type annotations or from data classes are convenient, and Program 2 shows both the convenience and where it ends: a type annotation cannot say what a tool is for, and a docstring is only read if someone writes it. Treat a generated schema as a first draft, then lint it (Program 4) and read the result as the model will.

**What this lesson does not cover.** It does not call any provider's API (Lesson 05 does, against a local stand-in), it does not teach error handling inside tools in depth (Lesson 06), and it does not cover tool discovery in very large registries, where the definitions are not all sent on every call. It also leaves out Model Context Protocol servers, which package tool definitions for reuse, and which are the subject of a later track.

---

## 7. Hands-On Lab: Break a Definition and Measure

**Goal.** By the end you will have found the guesses in a definition, closed them in the schema, and measured one change on a real model.

**Setup.** Steps 1 and 2 use only the standard library (Programs 1 and 4). Steps 3 and 4 need `transformers`, `torch` and the models of Section 5.

### Step 1: add a bound

In Program 1, remove `"maximum": 120` from `duration_minutes` and run the out-of-range case. Then put it back and add `"multipleOf"`-style behaviour by hand: reject a duration that is not a multiple of 5. Which message would you write for the model?

### Step 2: lint your own tool

Take one tool from a project of yours (or `get_order_status` from `shop_tools.py`) and run it through the linter of Program 4. Count the issues and fix them one by one.

### Step 3: shrink the registry

In `c1.py` remove the descriptions of the three least used tools and print the new per-tool cost. Predict first: each description removed should save about the difference between the clear and the no-description marginal cost.

### Step 4: change the experiment

In `c3.py` add a fifth style, `names_only_short`, in which the description of each tool is its name in plain words (for example "Get order status."). Predict whether it lands nearer the `clear` or the `no_description` row, then run it.

### Change one thing and predict

In Step 2 of Section 5 the marginal cost of a clear tool is about 89 tokens. **Predict** the extra input tokens of a 10-step agent run with 24 such tools, compared with the same run with 6, if the prompt is rebuilt on every call and nothing is cached.

<details>
<summary>Answer</summary>

Going from 6 to 24 tools adds 18 tools at about 89 to 97 tokens each (the measured marginal costs of Step 2: 89 for the clear tools without prefixes, 97 for the 24-tool registry, whose names are longer), which is between 1,600 and 1,750 tokens per call. Over 10 calls that is 16,000 to 17,500 extra input tokens for one run, for tools that the model may never use, and the cost is there whether the run succeeds or fails. If a provider caches an unchanged prefix, the tool section is a natural part of the cached prefix; the lesson does not quote a discount because no provider page on caching was opened for it. The design answer is the same either way: send the tools a run can actually need.
</details>

### Stretch

Write a function that, given a registry and a user message, picks the most relevant six tools (by keyword overlap with their descriptions) and sends only those, then measure on the 18 queries whether the right tool is still among the six. No solution is given.

### What you should have noticed

A schema stops mattering at the point where a value has a meaning that the schema does not state: units, ranges that depend on the data, whether a call may be repeated. The validator on the host turned nine malformed calls into eleven messages, and the real library agreed on all but one of twelve; the one it did not was a case where the lenient reading was the right one. The tool list is a standing cost that grows by about 90 tokens per tool on every call. And the descriptions mattered less than I expected for the 1.5B model as long as one of the names or the descriptions was clear, and more for the 0.5B model, which lost 5 queries whichever of the two I removed.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The model keeps passing an amount in the wrong unit.</b></summary>

**Situation.** A refund tool has a parameter `amount`, and a log shows the same value written as euros in one run and as cents in the next.

**Question.** What do you change, and how do you check?

**Answer.** Remove the ambiguity from the interface and not from the prompt: rename to `amount_cents`, make it an integer with a minimum and a maximum, and put an example in its description. Add a test with a scripted client that sends `{"amount": 49}`, `{"amount_cents": 49.5}` and `{"amount_cents": 4900}` and check that the first two are rejected with a message that names the parameter and the unit, and that only the third reaches the tool. Then run the real model on a set of requests and count how often the value arrives in the right unit before and after the change.
</details>

<details>
<summary><b>Checkpoint 2: The model never calls the new tool.</b></summary>

**Situation.** A tool for stock levels has been added to a registry of 15 tools, and in 200 test requests about stock it was called 3 times.

**Question.** What do you check?

**Answer.** Read the definition as the model does: does the name say what it does, does the description say *when* to use it and how it differs from the neighbouring tools (a search tool and a stock tool are easy to confuse; Step 4 shows how much the wording changes the choice)? Look at the cost of the registry and at whether the model calls similar tools instead. Fix the description first, then consider consolidating the overlapping tools, and test with a set of queries labelled with the tool each needs (as `shop_tools.py` does), reporting the right-tool rate before and after. If the rate stays low, that is a signal about the model, not the definition, and a different model or a router that sends the query to the right tool is the next thing to try.
</details>

<details>
<summary><b>Checkpoint 3: A call passed the schema and still did the wrong thing.</b></summary>

**Situation.** A refund call of `amount_cents` 900,000 passed validation (the maximum is 1,000,000) on a charge of 4,900.

**Question.** Where should the check have been?

**Answer.** In the tool. A schema can only state limits that are the same for every call, and the maximum amount depends on the charge. The function must look up the charge and refuse an amount larger than the remaining balance, with an error observation that says so. The idempotency key then guarantees that a retry does not refund twice. The general rule: the schema is for the checks that do not need data, the tool function is for the checks that do, and both return errors written for the model.
</details>

---

## Key takeaways

- **What is in a tool definition?** A name, a description and a JSON Schema for the arguments (`parameters` in the OpenAI forms, `input_schema` in Anthropic's), and optionally examples (Anthropic) or a strict flag (OpenAI).
- **Which part of the definition chooses the tool?** The name and the description; the parameter schema decides what goes into each argument, and the constraints are for the host to enforce.
- **Why validate on the host if the model sees the schema?** Because models send wrong types, extra arguments and missing ones; Program 1 turned nine bad calls into eleven precise messages and the model can correct itself from them.
- **Is a handwritten validator enough?** It agreed with `jsonschema` on 11 of 12 cases and rejected `30.0` for an integer, which JSON Schema accepts; use the library for the check and write the message for the model.
- **What does strict mode require?** `additionalProperties` false on every object and every property in `required`, with optional fields expressed as nullable ones.
- **What does a tool cost in tokens?** About 89 to 97 tokens per clear tool in the Qwen template (the first tool costs more, because the template adds an instruction block once), so 24 tools add roughly 2,400 tokens to every call of every run.
- **What makes a refund tool safe to retry?** An idempotency key, an amount in cents with a minimum and a maximum, an id with a pattern and an enum for the reason, plus the tool's own check against the charge.
- **Does the description matter?** It depends on the model: the 1.5B model scored 18 of 18 with clear descriptions or with clear descriptions under opaque names and 15 of 18 with names only, while the 0.5B model scored 17 with clear descriptions and 12 in each of the other three styles; these are single runs on 18 queries.

## Glossary: terms in one line

- **tool definition**: the name, description and parameter schema that the model reads to choose and call a tool.
- **JSON Schema**: the standard vocabulary for describing JSON values (type, enum, required, properties and so on) that tool definitions use.
- **strict mode**: an option in which the provider constrains a call to the schema, requiring `additionalProperties` false and every property required.
- **additionalProperties**: the keyword that says whether an object may have properties not listed in the schema.
- **idempotency key**: a unique string sent with a change so that repeating the call has no further effect.
- **tool_choice**: the setting that lets the host leave the call to the model, require a call, name the tool or forbid calls.
- **parameter description**: the text under a parameter that tells the model what the value means, its unit and an example.
- **tool tax**: the tokens that the tool definitions add to every call of a run.
- **linter**: a program that checks a definition against rules and lists what is missing.
- **consolidation**: replacing several narrow tools with one tool that has an `action` parameter.

---

## Further Reading & Sources

All of these were opened for this lesson on 2026-12-27.

- [Define tools (Anthropic, platform.claude.com)](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools) - the fields of a tool definition, the name rule, the best practices for descriptions, `input_examples` and their token cost, and the `tool_choice` options.
- [OpenAI function calling guide](https://developers.openai.com/api/docs/guides/function-calling) - the tool definition fields, strict mode and its requirements, `tool_choice` and parallel tool calls.
- [Building effective agents (Anthropic Engineering, 19 December 2024)](https://www.anthropic.com/engineering/building-effective-agents) - the advice to invest in tool design (the agent-computer interface).
- [JSON Schema: the type keyword](https://json-schema.org/understanding-json-schema/reference/type) - the type names and the use of a list of types.
- [jsonschema (Python package)](https://pypi.org/project/jsonschema/) - the library compared with Program 1 (version 4.26.0 was run).
- [Qwen/Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) and [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the models of Section 5.
- Related lesson: [Track 06, Module 07: Structured Outputs and JSON Schema](../../06-openai-and-the-model-landscape/07-structured-outputs-and-json-schema/README.md).

---

## Next

Continue to **[05-tool-calling-with-the-openai-api](../05-tool-calling-with-the-openai-api/README.md)** to see tool calls on the wire with the real `openai` SDK pointed at a local stand-in server.
