# The Responses API and Statefulness

> **Difficulty**: Intermediate | **Estimated Time**: 70m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of the Responses API:**
> **Server-side state moves the history off the wire, not off the bill.** The Responses API lets you keep a conversation in three ways: hold it yourself, chain responses with `previous_response_id`, or reference a conversation object. All three give the model the same context, and the provider's conversation-state guide says that with chaining "all previous input tokens for responses in the chain are billed as input tokens". What changes is who stores the data, how long it lives, how big each request is, and what can silently be missing on the next turn: `instructions` are not carried over, a stored response is kept for a limited time, and a response saved with `store: false` cannot be a link in a chain.

---

After this lesson you can read a Responses API call and its result, explain the difference between its typed `output` items and the `choices` of Chat Completions, choose between client-held history, `previous_response_id` and a conversation object, say what each one costs in tokens and in bytes, and predict three failures that never raise an error on the first call: instructions that vanish on turn two, a chain that has expired, and an old fact dropped by automatic truncation. As in Lessons 00 and 01 **no key and no paid call are used**. The documentation was opened on 2026-12-26 and is listed at the end; the field and parameter descriptions below also come from the docstrings of the `openai` Python SDK (3.76.1), which are generated from the provider's API description. Every response shown is from a local stand-in that follows the documented shape. Its replies are the text "Echo: ..." and its token counts are a toy (one word is one token).

## 1. The question this lesson answers

Lesson 01 showed that a stateless API makes the client resend the history, so the input bill grows with every turn. The Responses API offers to keep the history for you. What exactly does it keep, for how long, what does it not keep, what does using it change in your requests, in your bill and in your data-protection obligations, and which of the three ways of holding a conversation should a new application use?

---

## 2. Visual Mental Models: Three Places for the History, One List of Typed Items

### Three places to keep a conversation

```mermaid
flowchart TD
    A["Client-held<br/>you store every item and resend all of them"] --> D["The model reads the same context"]
    B["Chained<br/>you send the new input and previous_response_id"] --> D
    C["Conversation object<br/>you send the new input and a conversation id"] --> D
```

The model sees the same list of items in all three cases. The differences are outside the model. With client-held history your database is the source of truth and each request carries everything. With `previous_response_id` the provider loads the earlier response (and whatever it was chained to) from its store. With a conversation object the provider keeps a persistent object with its own identifier, which the guide says "you can reuse across sessions, devices, or jobs", and which stores items such as messages, tool calls and tool outputs.

### A request with and without server-side state

```mermaid
flowchart TD
    N["New user input"] -- "client-held: input = ALL items" --> R["POST /v1/responses"]
    N -- "chained: input = new item, previous_response_id" --> R
    R -- "is the stored response still there?" --> S["Server loads the earlier context"]
    S --> O["Response: id, output items, usage"]
```

The second arrow is where the failures live. For a chain, the earlier response must still be stored. The SDK's description of the `store` parameter says it defaults to true, and that stored response data is kept "for at least 30 days, subject to the data retention exceptions" of the provider's data-controls guide. The conversation-state guide says that response objects are "saved for 30 days by default" and that conversation objects and their items are not subject to that limit.

### Typed items in, typed items out

```mermaid
flowchart TD
    OUT["response.output: a list of items"] --> I0["type reasoning<br/>only for reasoning models"]
    OUT --> I1["type message<br/>content: output_text parts"]
    OUT --> I2["type function_call, web_search_call, ..."]
```

In Chat Completions the result is `choices`, each with one `message`. In the Responses API the result is `output`, a list of distinct items. The migration guide says that items "are distinct from one another and better represent the basic unit of model context", and that "the Responses SDK has an `output_text` helper, which the Chat Completions SDK does not have". The helper is small: in the SDK's source it walks the `output` list, takes the items whose type is `message`, and joins the text of their `output_text` parts, returning an empty string if there are none. A reasoning item in front of the message is therefore not an error, and `output[0]` is not the message.

### What differs from Chat Completions (from the migration guide)

| Topic | Chat Completions | Responses API |
| :--- | :--- | :--- |
| Input and result | an array of messages, `choices` out | an array of items, `output` out |
| Standing instructions | a message in `messages` | a `developer` message for standing rules, top-level `instructions` for guidance specific to one response |
| Conversation state | managed manually | `previous_response_id` or the Conversations API |
| Storage | depends on your project's logging setting (for new organizations `false` when `store` is omitted) | stored by default |
| Several generations (`n`) | supported on some models | the parameter is omitted: one generation |
| Structured outputs | `response_format` | `text.format` |
| Function definitions | externally tagged, non-strict by default | internally tagged, strict mode attempted when `strict` is omitted |
| Streaming | chunks with a `delta` field | typed server-sent events |
| Hosted tools | none | web search, file search, code interpreter, remote MCP and others |

The same page says "while Chat Completions remains supported, Responses is recommended for all new projects." It does not say Chat Completions is deprecated.

---

## 3. Worked Example: The Same Four Turns Three Ways

> [!NOTE]
> **A constructed scenario, not a real incident.** The four user messages are made up, the replies are the stand-in's "Echo: ..." text, and token counts are a toy (one whitespace-separated word is one token). The 30-day window of the stand-in is its implementation of the documented default, and the error codes it returns for a missing response are its own choice; the pages read do not name the code a real service uses.

**Setup.** A support conversation has four user turns. Every turn the model must read all earlier messages and replies again, whichever of the three ways you hold the conversation. The stand-in's reply is "Echo: " followed by the user's message, so the replies can be counted exactly. The ten-line program below counts, for each turn, the text the turn adds, the input tokens the model reads, and the running total billed.

```python
def words(text):
    return len(text.split())

user = ["My order number is 4492 and it has not arrived yet.", "Where is the parcel right now?",
        "Can I change the delivery address?", "Where is the depot?"]
reply = lambda u: "Echo: " + u            # the stand-in's reply rule

context, billed = [], 0
print(f"{'turn':>4} {'new text':>9} {'input tokens':>13} {'billed so far':>14}")
for k, u in enumerate(user, 1):
    sent = sum(words(x) for x in context) + words(u)       # every earlier item plus the new input is read again
    new = words(u) + words(reply(u))                       # what this turn adds to the conversation
    billed += sent
    print(f"{k:>4} {new:>9} {sent:>13} {billed:>14}")
    context += [u, reply(u)]
print("words in the whole conversation:", sum(words(x) for x in context))
print("input tokens billed over the four turns:", billed)
```

**Output:**

```text
turn  new text  input tokens  billed so far
   1        23            11             11
   2        13            29             40
   3        13            42             82
   4         9            53            135
words in the whole conversation: 58
input tokens billed over the four turns: 135
```

**Reading it.** The conversation holds 58 words in all, and the four calls read 11, 29, 42 and 53 of them: 135 input tokens billed for 58 tokens of text, 2.3 times as many, and the ratio keeps growing with every turn. Turn 4 adds only 9 new words and still reads 53. This is the quadratic cost of Lesson 01, and the point of this lesson is that **the three ways of keeping a conversation do not change those numbers**: they change where the 58 words are stored and what travels in each request. Section 4 runs the same four turns through a stand-in that implements the Responses API's state rules, to check that claim and to find what does change.

---

## 4. Runnable Python Example: The Responses State Rules in One Program

The program below is standard-library Python, so the Run button works. It contains two parts. First, `rstandin`, a pure function from a request to a response that implements the **documented state rules** of `/v1/responses` (and `/v1/conversations`, and a GET of a stored response): `store` defaults to true, a stored response is kept for 30 days in the stand-in, `previous_response_id` cannot be combined with `conversation`, `instructions` apply to one request only, `truncation` is `auto` or `disabled`, and the output is a list of typed items. Second, a client that runs five experiments against it. The reply is "Echo: ...", the token counts are a toy, the error codes and the reasoning token count are the stand-in's own choices, and the 30-day window is the stand-in's reading of "at least 30 days".

```python
"""A local stand-in for the Responses API (POST /v1/responses, GET /v1/responses/{id}, POST /v1/conversations).
It follows the documented SHAPE and the documented state rules (stored for 30 days, previous_response_id
cannot be combined with conversation, instructions are not carried over, truncation auto or disabled).
It is not a model: the reply is 'Echo: <last user text>'. Token counts are a toy (one word = one token).
The error codes and the reasoning token count are the stand-in's own choices."""
import json

STORE_DAYS = 30
def toy(text):
    return len(text.split())

def item_text(item):
    return item["content"] if isinstance(item["content"], str) else " ".join(c["text"] for c in item["content"])

def rstandin(method, path, headers, body, st):
    """Pure function (method, path, headers, body bytes, state) -> (status, headers, body bytes)."""
    st.setdefault("responses", {}); st.setdefault("conversations", {}); st.setdefault("n", 0); st.setdefault("day", 0)
    st["n"] += 1
    n = st["n"]
    out = {"content-type": "application/json", "x-request-id": f"req_standin_{n:04d}"}
    def error(status, message, param=None, code=None):
        return status, out, json.dumps({"error": {"message": message, "type": "invalid_request_error", "param": param, "code": code}}).encode()
    if method == "POST" and path == "/v1/conversations":
        cid = f"conv_standin_{len(st['conversations']) + 1:03d}"
        st["conversations"][cid] = []
        return 200, out, json.dumps({"id": cid, "object": "conversation", "created_at": 1_700_000_000, "metadata": {}}).encode()
    if method == "GET" and path.startswith("/v1/responses/"):
        rid = path.rsplit("/", 1)[1]
        rec = st["responses"].get(rid)
        if rec is None or st["day"] - rec["day"] > STORE_DAYS:
            return error(404, f"Response with id '{rid}' not found.", "response_id", "response_not_found")
        return 200, out, json.dumps(rec["response"]).encode()
    if (method, path) != ("POST", "/v1/responses"):
        return error(404, f"Unknown URL ({method} {path}).")
    req = json.loads(body)
    prev, conv = req.get("previous_response_id"), req.get("conversation")
    if prev and conv:
        return error(400, "previous_response_id cannot be used in conjunction with conversation.", "previous_response_id", "invalid_request")
    # 1. the context the model will read: earlier items (from the chain or the conversation), then this request's input
    earlier = []
    if prev:
        rec = st["responses"].get(prev)
        if rec is None or st["day"] - rec["day"] > STORE_DAYS:
            return error(404, f"Previous response with id '{prev}' not found.", "previous_response_id", "previous_response_not_found")
        earlier = list(rec["context"])
    if conv:
        if conv not in st["conversations"]:
            return error(404, f"Conversation '{conv}' not found.", "conversation", "conversation_not_found")
        earlier = list(st["conversations"][conv])
    new_input = req["input"]
    new_items = [{"role": "user", "content": new_input}] if isinstance(new_input, str) else list(new_input)
    context = earlier + new_items
    instructions = req.get("instructions")                      # applies to THIS request only
    # 2. the context window (the stand-in's own tiny limit for models named small-*) and the truncation setting
    limit = 40 if req["model"].startswith("small-") else None
    def size(items): return sum(toy(item_text(i)) for i in items) + (toy(instructions) if instructions else 0)
    if limit and size(context) > limit:
        if req.get("truncation", "disabled") == "disabled":
            return error(400, "Input exceeds the context window of this model.", "input", "context_length_exceeded")
        while len(context) > 1 and size(context) > limit:
            context.pop(0)                                      # auto: drop items from the beginning of the conversation
    # 3. the toy model
    last_user = next(item_text(i) for i in reversed(context) if i["role"] == "user")
    text = f"Echo: {last_user}"
    if instructions and "capitals" in instructions:
        text = text.upper()
    words, status, incomplete = text.split(), "completed", None
    cap = req.get("max_output_tokens")
    if cap is not None and len(words) > cap:
        words, status, incomplete = words[:cap], "incomplete", {"reason": "max_output_tokens"}
    reply = " ".join(words)
    output = []
    reasoning_tokens = 0
    if req["model"].startswith("reasoning-"):
        output.append({"type": "reasoning", "id": f"rs_standin_{n:04d}", "summary": []})
        reasoning_tokens = 25                                   # the stand-in's invented number
    output.append({"type": "message", "id": f"msg_standin_{n:04d}", "status": "completed", "role": "assistant",
                   "content": [{"type": "output_text", "text": reply, "annotations": []}]})
    usage = {"input_tokens": size(context), "input_tokens_details": {"cached_tokens": 0},
             "output_tokens": len(words) + reasoning_tokens, "output_tokens_details": {"reasoning_tokens": reasoning_tokens},
             "total_tokens": size(context) + len(words) + reasoning_tokens}
    rid = f"resp_standin_{n:04d}"
    response = {"id": rid, "object": "response", "created_at": 1_700_000_000 + st["day"] * 86400, "status": status,
                "model": req["model"] + "-standin", "output": output, "usage": usage, "instructions": instructions,
                "previous_response_id": prev, "store": req.get("store", True), "truncation": req.get("truncation", "disabled"),
                "incomplete_details": incomplete, "error": None, "parallel_tool_calls": True, "tool_choice": "auto",
                "tools": [], "metadata": {}, "temperature": 1.0, "top_p": 1.0}
    new_context = context + [{"role": "assistant", "content": reply}]
    if req.get("store", True):
        st["responses"][rid] = {"response": response, "context": new_context, "day": st["day"]}
    if conv:
        st["conversations"][conv] = new_context
    return 200, out, json.dumps(response).encode()

import json

def call(st, body, method="POST", path="/v1/responses"):
    raw = json.dumps(body, separators=(",", ":")).encode()
    status, _, out = rstandin(method, path, {"Authorization": "Bearer sk-test"}, raw, st)
    return status, json.loads(out), len(raw)

def text_of(resp):                                   # what the SDK's output_text does: join the text of message items
    return "".join(c["text"] for item in resp["output"] if item["type"] == "message" for c in item["content"])

USER = ["My order number is 4492 and it has not arrived yet.", "Where is the parcel right now?", "Can I change the delivery address?", "Where is the depot?"]

# --- 1. Three ways to keep a conversation, same three user turns -------------------------------------
print("1. input tokens billed per turn, and bytes sent")
st = {}
history = []                                                     # (a) client-held: resend every item
manual = []
for u in USER:
    history.append({"role": "user", "content": u})
    s, r, nbytes = call(st, {"model": "demo-model", "input": history, "store": False})
    history.append({"role": "assistant", "content": text_of(r)})
    manual.append((r["usage"]["input_tokens"], nbytes))
st, prev, chained = {}, None, []                                 # (b) chained with previous_response_id
for u in USER:
    body = {"model": "demo-model", "input": u}
    if prev: body["previous_response_id"] = prev
    s, r, nbytes = call(st, body)
    prev = r["id"]; chained.append((r["usage"]["input_tokens"], nbytes))
st = {}
s, c, _ = call(st, {}, path="/v1/conversations")                # (c) a conversation object
convo = []
for u in USER:
    s, r, nbytes = call(st, {"model": "demo-model", "input": u, "conversation": c["id"]})
    convo.append((r["usage"]["input_tokens"], nbytes))
print(f"   {'turn':<5}{'manual':>16}{'previous_response_id':>24}{'conversation':>16}   (input tokens / request bytes)")
for k in range(4):
    print(f"   {k + 1:<5}{manual[k][0]:>8} /{manual[k][1]:>5}{chained[k][0]:>14} /{chained[k][1]:>5}{convo[k][0]:>10} /{convo[k][1]:>5}")

# --- 2. instructions are not carried over by previous_response_id ------------------------------------
print("\n2. instructions and chaining")
st = {}
s, r1, _ = call(st, {"model": "demo-model", "instructions": "Reply in capitals.", "input": "Where is it?"})
s, r2, _ = call(st, {"model": "demo-model", "input": "And now?", "previous_response_id": r1["id"]})
s, r3, _ = call(st, {"model": "demo-model", "instructions": "Reply in capitals.", "input": "And now?", "previous_response_id": r1["id"]})
print("   turn 1 with instructions     :", text_of(r1))
print("   turn 2 chained, no instructions:", text_of(r2), "| instructions field:", r2["instructions"])
print("   turn 2 chained, instructions again:", text_of(r3))

# --- 3. Retention: store=false and the 30 day window -------------------------------------------------
print("\n3. retention")
st = {}
s, kept, _ = call(st, {"model": "demo-model", "input": "Hello"})
s, lost, _ = call(st, {"model": "demo-model", "input": "Hello", "store": False})
for label, rid in (("stored", kept["id"]), ("store=false", lost["id"])):
    s, r, _ = call(st, {"model": "demo-model", "input": "Next", "previous_response_id": rid})
    print(f"   chain from the {label} response: status {s}" + ("" if s == 200 else f" {r['error']['code']}"))
for day in (10, 29, 45):
    st["day"] = day
    s, r, _ = call(st, {"model": "demo-model", "input": "Next", "previous_response_id": kept["id"]})
    print(f"   chain from a response that is {day} days old: status {s}" + ("" if s == 200 else f" {r['error']['code']}"))
s, r, _ = call(st, {"model": "demo-model", "input": "Hello", "previous_response_id": kept["id"], "conversation": "conv_x"})
print(f"   previous_response_id together with conversation: status {s} {r['error']['code']}")

# --- 4. Truncation on a small context window (the stand-in's limit is 40 toy tokens) -----------------
print("\n4. truncation")
for mode in ("disabled", "auto"):
    st, prev, line = {}, None, []
    for u in USER:
        body = {"model": "small-model", "input": u, "truncation": mode}
        if prev: body["previous_response_id"] = prev
        s, r, _ = call(st, body)
        if s != 200:
            line.append(f"400 {r['error']['code']}"); break
        prev = r["id"]; line.append(f"{r['usage']['input_tokens']} tokens")
    print(f"   truncation={mode:<9}: " + ", ".join(line))

# --- 5. Output items are typed; a reasoning model adds an item before the message -------------------
print("\n5. output items")
st = {}
for model in ("demo-model", "reasoning-demo"):
    s, r, _ = call(st, {"model": model, "input": "Hi", "max_output_tokens": 1})
    print(f"   {model:<15} output types {[i['type'] for i in r['output']]}, status {r['status']}, "
          f"incomplete_details {r['incomplete_details']}, output_tokens {r['usage']['output_tokens']} "
          f"(of which reasoning {r['usage']['output_tokens_details']['reasoning_tokens']}), text {text_of(r)!r}")
```

**Output (from the local stand-in, not from the provider):**

```text
1. input tokens billed per turn, and bytes sent
   turn           manual    previous_response_id    conversation   (input tokens / request bytes)
   1          11 /  126            11 /   84        11 /  118
   2          29 /  276            29 /  106        29 /   97
   3          42 /  409            42 /  110        42 /  101
   4          53 /  531            53 /   95        53 /   86

2. instructions and chaining
   turn 1 with instructions     : ECHO: WHERE IS IT?
   turn 2 chained, no instructions: Echo: And now? | instructions field: None
   turn 2 chained, instructions again: ECHO: AND NOW?

3. retention
   chain from the stored response: status 200
   chain from the store=false response: status 404 previous_response_not_found
   chain from a response that is 10 days old: status 200
   chain from a response that is 29 days old: status 200
   chain from a response that is 45 days old: status 404 previous_response_not_found
   previous_response_id together with conversation: status 400 invalid_request

4. truncation
   truncation=disabled : 11 tokens, 29 tokens, 400 context_length_exceeded
   truncation=auto     : 11 tokens, 29 tokens, 31 tokens, 30 tokens

5. output items
   demo-model      output types ['message'], status incomplete, incomplete_details {'reason': 'max_output_tokens'}, output_tokens 1 (of which reasoning 0), text 'Echo:'
   reasoning-demo  output types ['reasoning', 'message'], status incomplete, incomplete_details {'reason': 'max_output_tokens'}, output_tokens 26 (of which reasoning 25), text 'Echo:'
```

**Block 1: the cost is the same, the request is not.** In all three modes turn 4 reports 53 input tokens, and the whole run bills the same 11, 29, 42 and 53. That is the conversation-state guide's statement about billing, reproduced: chaining and conversation objects do not shorten the input the model reads. What changes is the request. The client-held body grows from 126 to 531 bytes over four turns, because it carries every item, while the chained body stays near 90 to 110 bytes (it has the new text and an id) and the conversation body near 100 bytes. For a long chat with large attachments, moving the history to the server can matter for latency and bandwidth. For your bill it does not matter at all.

**Block 2: instructions do not travel.** The first call used the instruction "Reply in capitals", and the reply is `ECHO: WHERE IS IT?`. The chained second call, with no instructions, answers `Echo: And now?` in normal case and its `instructions` field is `None`; the third call repeats the instruction and gets capitals again. The SDK's description of the parameter says it directly: "When using along with `previous_response_id`, the instructions from a previous response will not be carried over to the next response. This makes it simple to swap out system (or developer) messages in new responses." The conversation-state guide adds that a `developer` message in the first `input` *does* remain in the chained history. So the choice between a `developer` message and `instructions` is also a choice of whether the rule persists. An application that puts a safety rule in `instructions` on turn one and forgets to resend it will behave differently from turn two on, without any error.

**Block 3: retention.** A chain from a stored response works at 10 and 29 days in the stand-in, fails at 45 days with a not-found error, and a chain from a response created with `store: false` fails at once, since nothing was saved to load. The stand-in's 404 and its code names are its own, but the logic is documented: a response is saved for a limited time and `store: false` disables saving. A real application therefore needs a fallback that rebuilds the context from its own transcript when the earlier response cannot be loaded, and has to decide how long its own conversations can sleep. The last line shows that `previous_response_id` and `conversation` cannot be sent together, which is also in the SDK's description of the parameter ("Cannot be used in conjunction with `conversation`").

**Block 4: truncation.** The stand-in has a tiny window of 40 toy tokens for the model named `small-model`. With `truncation` set to `disabled`, which is the documented default, turn 3 fails with a 400 for exceeding the context window: the SDK's description says that "the request will fail with a 400 error". With `auto` the same turn succeeds with 31 input tokens instead of 42. The 11 missing tokens are exactly the first user message, the one with the order number: the SDK describes `auto` as dropping "items from the beginning of the conversation", and it warns that on some models trimming can begin earlier than you expect because the API subtracts the model's maximum output allowance from its input limit. A run that never fails is not a run that never lost anything.

**Block 5: items and incomplete responses.** Both models were called with `max_output_tokens` of 1. The ordinary model returns one `message` item. The model whose name starts with `reasoning-` returns a `reasoning` item first and then the message, and reports 26 output tokens: the one visible token and 25 reasoning tokens (the 25 is the stand-in's invented number, not any model's, and the stand-in applies the cap to the visible words only, whereas the SDK says the real bound includes reasoning tokens). In both cases the status is `incomplete`, `incomplete_details` says `max_output_tokens`, and the text is cut to "Echo:". The SDK lists the reasons an incomplete response can give: `max_output_tokens`, `max_messages`, `content_filter`, `steered` and `reasoning_deadline_exceeded`, and the status values `completed`, `failed`, `in_progress`, `cancelled`, `queued` and `incomplete`. The Responses equivalent of a `finish_reason` of `length` is therefore a **status** of `incomplete` with a reason, and a client that reads only the text will show half an answer.

### Choosing between the three

The five blocks give the numbers for a decision table.

| Question | Client-held history | `previous_response_id` | Conversation object |
| :--- | :--- | :--- | :--- |
| Who holds the source of truth? | your database | the provider, for at least 30 days | the provider, with no 30-day limit per the guide |
| What does a request carry? | all items (531 bytes at turn 4) | new input plus an id (95 bytes) | new input plus an id (86 bytes) |
| Input tokens billed | 53 at turn 4 | 53 | 53 |
| Can you edit or trim the history? | yes, freely | no: you can only branch from an earlier id | partly: the SDK can add and delete items of a conversation |
| What if the provider forgets? | nothing to forget | you must rebuild from your own copy | the limit does not apply, but you still own the data question |

The fourth row rests on the SDK, not on a reference page: the `openai` package has calls to create, retrieve, update and delete conversations and to create, retrieve, list and delete the items of a conversation, with paths under `/conversations`. What those calls allow in detail (for example, whether deleting an item changes what the next response reads) is outside what this lesson opened, so test it before you design around it.

A practical rule follows from the table. Keep your own transcript in every design, because it is the only copy that survives a model change, a provider change and a retention window. Use `previous_response_id` when you want a short request and your conversations are short-lived, use a conversation object when a conversation must outlive 30 days or be shared across devices, and keep everything client-held when you need to edit, summarise or audit the history, when you must not store content with the provider, or when you may switch providers (Lesson 17 builds that abstraction).

Last, the Responses SDK shows what the API leaves out. In Section 5 the output prints that `Responses.create` takes 35 parameters, that `n` and `messages` are not among them, and which state parameters exist. The absence of `n` is the migration guide's point: one generation per call.

---

## 5. Practical CLI Workflows: The Official SDK Against the Stand-In

These ran on this machine on 2026-12-26 in a virtual environment with Python 3.12.14, `openai` 3.76.1 and `tiktoken` 0.14.0. The server is the stand-in of Section 4 behind the standard library's `http.server`, exactly as in Lesson 00 (its `server.py` with the import changed to the Responses stand-in), on `127.0.0.1`. The program below creates a response, chains a second one, uses a conversation object, triggers two errors, calls the reasoning model, and reads facts out of the SDK itself.

```python
import inspect, json, openai, tiktoken
from openai import OpenAI
from openai.resources.responses import Responses
from openai.types.responses.response_status import ResponseStatus
import server

srv = server.start(8781)
client = OpenAI(base_url="http://127.0.0.1:8781/v1", api_key="sk-test-not-a-real-key", max_retries=0)
print("openai", openai.__version__, "| tiktoken", tiktoken.__version__)

# 1. one call: what the SDK sends and what it gives back
r1 = client.responses.create(model="demo-model", instructions="Answer in one line.",
                             input="My order number is 4492 and it has not arrived yet.")
print("sent:", server.SEEN[-1]["method"], server.SEEN[-1]["path"], server.SEEN[-1]["body"].decode())
print("id:", r1.id, "| status:", r1.status, "| output_text:", repr(r1.output_text))
print("output items:", [(i.type, getattr(i, "role", None)) for i in r1.output])
print("usage:", r1.usage.input_tokens, r1.usage.output_tokens, r1.usage.total_tokens,
      "| cached:", r1.usage.input_tokens_details.cached_tokens, "| reasoning:", r1.usage.output_tokens_details.reasoning_tokens)

# 2. chaining sends only the new input and the id
r2 = client.responses.create(model="demo-model", input="Where is the parcel right now?", previous_response_id=r1.id)
print("\nchained request body:", server.SEEN[-1]["body"].decode())
print("chained usage.input_tokens:", r2.usage.input_tokens, "(the whole chain is counted as input)")
print("retrieve:", client.responses.retrieve(r2.id).output_text)

# 3. a conversation object
conv = client.conversations.create()
c1 = client.responses.create(model="demo-model", input="Hello", conversation=conv.id)
c2 = client.responses.create(model="demo-model", input="Hello again", conversation=conv.id)
print("\nconversation:", conv.id, "| object:", conv.object, "| second call input_tokens:", c2.usage.input_tokens)

# 4. errors are typed exceptions, with the code the stand-in chose
lost = client.responses.create(model="demo-model", input="Hi", store=False)
for label, kw in (("chain from a store=False response", {"previous_response_id": lost.id}),
                  ("previous_response_id and conversation together", {"previous_response_id": r1.id, "conversation": conv.id})):
    try:
        client.responses.create(model="demo-model", input="Next", **kw)
    except openai.APIStatusError as e:
        print(f"{label}: {type(e).__name__} {e.status_code} param={e.param} code={e.code}")

# 5. the reasoning model: typed items and the token breakdown
r5 = client.responses.create(model="reasoning-demo", input="Hi")
print("\nreasoning-demo items:", [i.type for i in r5.output], "| output_text:", repr(r5.output_text),
      "| output_tokens", r5.usage.output_tokens, "reasoning_tokens", r5.usage.output_tokens_details.reasoning_tokens)

# 6. what the SDK knows about this API
params = [p for p in inspect.signature(Responses.create).parameters if p not in ("self", "extra_headers", "extra_query", "extra_body", "timeout")]
print("\nstatus values:", ResponseStatus.__args__)
print("Responses.create takes", len(params), "parameters; 'n' in them:", "n" in params, "| 'messages' in them:", "messages" in params)
print("state parameters:", [p for p in ("previous_response_id", "conversation", "store", "truncation", "instructions", "max_output_tokens") if p in params])

# 7. the same three-turn chain counted with a real tokenizer (content only, replies as the stand-in wrote them)
enc = tiktoken.get_encoding("o200k_base")
turns = ["My order number is 4492 and it has not arrived yet.", "Where is the parcel right now?", "Can I change the delivery address?"]
ctx, rows = [], []
for t in turns:
    ctx.append(t); rows.append(sum(len(enc.encode(x)) for x in ctx)); ctx.append("Echo: " + t)
print("real tokens in the chain at each turn (content only):", rows)
srv.shutdown()
```

**Output (the SDK is real, the server is the local stand-in):**

```text
openai 3.76.1 | tiktoken 0.14.0
sent: POST /v1/responses {"model":"demo-model","input":"My order number is 4492 and it has not arrived yet.","instructions":"Answer in one line."}
id: resp_standin_0001 | status: completed | output_text: 'Echo: My order number is 4492 and it has not arrived yet.'
output items: [('message', 'assistant')]
usage: 15 12 27 | cached: 0 | reasoning: 0

chained request body: {"model":"demo-model","input":"Where is the parcel right now?","previous_response_id":"resp_standin_0001"}
chained usage.input_tokens: 29 (the whole chain is counted as input)
retrieve: Echo: Where is the parcel right now?

conversation: conv_standin_001 | object: conversation | second call input_tokens: 5
chain from a store=False response: NotFoundError 404 param=previous_response_id code=previous_response_not_found
previous_response_id and conversation together: BadRequestError 400 param=previous_response_id code=invalid_request

reasoning-demo items: ['reasoning', 'message'] | output_text: 'Echo: Hi' | output_tokens 27 reasoning_tokens 25

status values: ('completed', 'failed', 'in_progress', 'cancelled', 'queued', 'incomplete')
Responses.create takes 35 parameters; 'n' in them: False | 'messages' in them: False
state parameters: ['previous_response_id', 'conversation', 'store', 'truncation', 'instructions', 'max_output_tokens']
real tokens in the chain at each turn (content only): [14, 37, 53]
```

**What the first block shows.** The SDK sent `POST /v1/responses` with a body of three fields: `model`, `input` (a plain string is accepted) and `instructions`. The response object has `status` `completed`, an `id`, a list of output items (one `message` from the `assistant`), and `output_text` which returns the joined text. The usage fields are the Responses names: `input_tokens`, `output_tokens`, `total_tokens`, `input_tokens_details.cached_tokens` and `output_tokens_details.reasoning_tokens`, where Chat Completions used `prompt_tokens` and `completion_tokens`. A cost dashboard written for one API needs a mapping for the other.

**The second block** is the chain. The request body is just the new input and the id (`{"model":"demo-model","input":"Where is the parcel right now?","previous_response_id":"resp_standin_0001"}`) and the stand-in reports 29 input tokens for it: the chain is counted as input. `client.responses.retrieve(id)` fetches a stored response by its id with a GET, which is also what lets you recover the text after a crash if the response is still stored.

**The third block** creates a conversation and sends two responses to it; the second reports 5 input tokens, which are the first input ("Hello"), the first reply ("Echo: Hello") and the new input ("Hello again"). The conversation object has `object` equal to `conversation` and its id came from the stand-in; the pages opened for this lesson do not say what an identifier looks like, so do not parse one.

**The error block** shows the two failures as typed exceptions with the `param` that caused them. The error codes are the stand-in's. What you can rely on is the structure, which is the same as in Lesson 00: an `error` object with `message`, `type`, `param` and `code`, and an SDK exception per status.

**The reasoning model** gives `['reasoning', 'message']` and `output_text` still returns just the message text. Of the 27 output tokens the stand-in reports 25 as reasoning tokens. The SDK's description of `max_output_tokens` says it is "an upper bound for the number of tokens that can be generated for a response, including visible output tokens and reasoning tokens", which is why a small cap on a reasoning model can produce an `incomplete` response with little or no visible text (Lesson 05 comes back to this).

**What the SDK itself knows.** The status values printed are the six listed in Section 4, `Responses.create` has 35 parameters, and neither `n` nor `messages` is one of them; the state-related parameters are `previous_response_id`, `conversation`, `store`, `truncation`, `instructions` and `max_output_tokens`. That is a check you can run on any SDK version before you rely on a parameter.

**The real tokenizer.** The last line counts the content of the first three turns with `tiktoken`'s `o200k_base` encoding: 14, 37 and 53 tokens, against the toy 11, 29 and 42. The real counts are 20 to 30% higher, and they leave out the provider's own per-item formatting, so `usage.input_tokens` from the server can be higher again. This lesson did not open a page that specifies that formatting.

### The same stand-in over curl

A create call and a GET of an id the server does not know:

```bash
curl -s http://127.0.0.1:8782/v1/responses -H "Content-Type: application/json" \
  -H "Authorization: Bearer sk-test-not-a-real-key" \
  -d '{"model":"demo-model","input":"ping","max_output_tokens":50}'
```

```text
{"id": "resp_standin_0001", "object": "response", "created_at": 1700000000, "status": "completed", "model": "demo-model-standin", "output": [{"type": "message", "id": "msg_standin_0001", "status": "completed", "role": "assistant", "content": [{"type": "output_text", "text": "Echo: ping", "annotations": []}]}], "usage": {"input_tokens": 1, "input_tokens_details": {"cached_tokens": 0}, "output_tokens": 2, "output_tokens_details": {"reasoning_tokens": 0}, "total_tokens": 3}, "instructions": null, "previous_response_id": null, "store": true, "truncation": "disabled", "incomplete_details": null, "error": null, "parallel_tool_calls": true, "tool_choice": "auto", "tools": [], "metadata": {}, "temperature": 1.0, "top_p": 1.0}
```

```bash
curl -s -o /dev/null -w "HTTP %{http_code}\n" http://127.0.0.1:8782/v1/responses/resp_standin_9999 \
  -H "Authorization: Bearer sk-test-not-a-real-key"
```

```text
HTTP 404
```

The object printed above is the stand-in's version of a response and shows the fields the SDK expects: `object` of `response`, `status`, `output` (typed items), `usage`, `previous_response_id`, `store` and `truncation`. When something fails in a chain, `curl` against `GET /v1/responses/{id}` is the quickest way to ask whether the earlier response still exists.

---

## 6. Going Deeper: Compaction, Replaying Reasoning, and What "Stored" Means

**Manual state is still a first-class option.** The conversation-state guide begins with it: "each text generation request is independent and stateless", so you can alternate `user` and `assistant` items in `input`, or append the model's previous output to your next request. For reasoning models it adds a rule that is easy to miss: "preserve every item in the response's `output` array", so that reasoning items and their `phase` values stay intact. A client that keeps only the text of the message and drops the reasoning items has not replayed the output.

**Statelessness and privacy meet in `store` and `include`.** If you set `store: false`, or your organization uses the provider's zero-data-retention program, the server does not keep the response. The SDK describes the `include` value `reasoning.encrypted_content` as including "an encrypted version of reasoning tokens in reasoning item outputs", which "enables reasoning items to be used in multi-turn conversations when using the Responses API statelessly (like when the `store` parameter is set to `false`, or when an organization is enrolled in the zero data retention program)". The pattern is: ask for the encrypted reasoning, keep it with your items, and send it back next turn. The page on data retention exceptions was not opened for this lesson, so what is retained for abuse monitoring or by an enterprise agreement is outside what this lesson claims. If you handle regulated data, read that page yourself and keep `store` as an explicit choice rather than a default.

**Compaction.** The context window "covers input, output, and reasoning tokens", and the guide warns that tokens beyond the limit may be truncated. It points to a separate page for compaction and mentions two mechanisms: server-side compaction through a `context_management` entry with a `compact_threshold` on `/responses` (the SDK says the threshold is an integer, minimum 1000), and a standalone `/responses/compact` endpoint for explicit control. Compaction is the managed version of what you wrote by hand in Lesson 01's ledger: when the history gets large, replace the old part with something smaller. The compaction page itself was not opened here, so the details (what is kept, what it costs) are not claimed.

**Truncation is a policy choice, not a safety net.** `disabled` fails loudly with a 400, `auto` succeeds and drops items from the beginning. In a support setting, where the first message often holds the fact that matters (an order number, a policy), failing loudly can be the better default, because it forces you to decide what to summarise or pin. If you choose `auto`, put the facts that must never be lost into the system-level instruction or a pinned first item and test with a conversation long enough to reach the window.

**Background mode and `incomplete` reasons.** The create parameters include `background` (default false), which the SDK describes as running the model response in the background, and `background_options` with completion windows of `soonest`, `2h` or `8h` (the longer ones require `background: true`). A response has a status that can be `queued` or `in_progress` when it is not finished, and the cancel endpoint works only for responses created with `background` true. Streaming (Lesson 03) and long reasoning runs (Lesson 05) are the cases that need this.

**What stays the same.** The sampling advice of Lesson 01 holds: the `temperature` description says 0 to 2 and "We generally recommend altering this or `top_p` but not both", and `top_p` carries the mirror sentence. The key handling, error structure, retry guidance and request-id headers of Lesson 00 apply to `/v1/responses` as well.

**Migration without a rewrite.** The migration guide lists three places where code changes: the input and output shapes (`messages` and `choices` to items and `output`), the location of structured-output settings (`response_format` to `text.format`) and function tagging. A staged migration keeps a thin adapter that converts a Chat Completions style history into items and a Responses result into a message string, so that the rest of the application sees one shape. Lesson 17 generalises that adapter across providers.

---

## 7. Hands-On Lab: Move a Conversation, Lose Nothing

**Goal.** By the end you will have run the same conversation three ways, confirmed that the bill is identical, and written the fallback that a chained design needs.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Step 3 needs `pip install openai tiktoken` and the stand-in server of Section 5.

### Step 1: three ways, four turns

Run the program of Section 4 and copy the first table. For each turn, compute `manual bytes / chained bytes`. At which turn is the saving largest, and why does it keep growing?

### Change one thing and predict

In the program, add a fifth user message, `"Can you send me the receipt?"` (6 words), to `USER` and change the range in the first block to 5. **Predict** the input tokens for turn 5 in all three modes. The stand-in's reply to turn 4 is "Echo: " followed by the user message of turn 4.

<details>
<summary>Answer</summary>

Turn 4 reported 53 input tokens. The reply to turn 4 ("Echo: Where is the depot?") adds 5 tokens and the new message adds 6, so turn 5 reports 53 + 5 + 6 = 64 input tokens in all three modes. The request bytes differ: the client-held body gets longer again (it now carries ten items), while the chained and conversation bodies stay near 100 bytes. The lesson of the experiment is the golden rule: server-side state changes the shape of the request and not the number of tokens billed.
</details>

### Step 2: write the fallback

Write `call_with_fallback(st, user_text, prev_id, transcript)`: if the stand-in answers 404 for `previous_response_id`, rebuild the context from `transcript` (a list of items you saved yourself), send it as client-held history with `store` true, and return the new id. Test it with `st["day"] = 45`. Check that the reply and the input tokens of the fallback equal what the chained call would have reported if the response had still been stored.

### Step 3: read the SDK

Run Section 5. Then change `previous_response_id=r1.id` to a made-up id and read the exception. Add `truncation="auto"` to a call on `small-model` and print `usage.input_tokens` for a chain of five turns.

### Step 4: pin what must survive truncation

Make the first message of the conversation an `instructions` string instead of a user item and repeat the `auto` truncation run of Section 4, block 4. Which of the facts survives to turn 4, and what must you now do on every turn so that it keeps applying?

### Stretch

Add a `GET /v1/responses/{id}/input_items`-style method to the stand-in that returns the items of a stored chain, and use it to print which items an `auto` truncation dropped. No solution is given.

### What you should have noticed

Input tokens are the same however you hold the conversation. `instructions` apply to one request only. A chain is as old as its oldest link, and a `store: false` response is not a link. A truncation that does not fail is the dangerous one. And `output_text` hides the item structure until the day a reasoning item or a tool call shows up in front of the message.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, each with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: A returning customer's chat fails with a not-found error.</b></summary>

**Situation.** A customer reopens a conversation after several weeks. The application sends the id of the last response as `previous_response_id`, and the call fails with a 404-type error that names the previous response.

**Question.** What do you check and what should the design have?

**Answer.** Check the age of the stored id against your retention assumption: the guide says responses are saved for 30 days by default, and the SDK says at least 30 days, subject to exceptions, and that `store: false` disables saving. The design needs two things: your own transcript, so that you can rebuild the history and continue as client-held, and a decision on how long a conversation may sleep (a conversation object, which the guide says is not subject to the 30-day limit, or a rebuild from the transcript). The exact error code is not in the pages read for this lesson, so catch the status and the `param` rather than a code string. A pass is a test that sets the clock past the window and shows that the next turn still works with the same answer quality.
</details>

<details>
<summary><b>Checkpoint 2: Behaviour changed from the second turn on.</b></summary>

**Situation.** The first answer follows the house rules (tone, format, a refusal policy). From the second turn the answers ignore them.

**Question.** What is the first thing to look at?

**Answer.** Whether the rules were sent as top-level `instructions` on turn one only. The description of `instructions` says they are not carried over with `previous_response_id`. Either repeat the instructions on every call or put the standing rules in a `developer` message in the first input, which the guide says stays in the chained history. Check by reading the `instructions` field of the response of turn 2 (it was `None` in Section 4) and by a test that runs three chained turns and asserts the rule still applies. A pass is a test that fails on the buggy version.
</details>

<details>
<summary><b>Checkpoint 3: A reasoning model forgets its earlier work when you store nothing.</b></summary>

**Situation.** Data policy requires `store: false`. A multi-turn task with a reasoning model works for a turn or two and then degrades, and the logs show the client keeps only the message text of each answer.

**Question.** What do you check?

**Answer.** Whether the client replays the full `output` array and requests the encrypted reasoning. The conversation-state guide says to preserve every item of the response's `output` array for reasoning models, and the SDK's description of the `include` value `reasoning.encrypted_content` says it exists so reasoning items can be used when the API is used statelessly. Check that your history contains the `reasoning` items, that you pass `include` with that value on each call, and that you resend them as they came. A pass is a transcript in which every response with a `reasoning` item has that item in the next request. What the provider retains despite `store: false` is a question for its data-retention page, which this lesson did not read.
</details>

---

## Key takeaways

- **What does server-side state save you?** Request size, not tokens: in the stand-in all three ways reported 11, 29, 42 and 53 input tokens over four turns, while the client-held body grew from 126 to 531 bytes and the chained one stayed near 100. The guide says all previous input tokens in a chain are billed as input.
- **Which instruction rule catches people?** `instructions` are not carried over with `previous_response_id`, while a `developer` message in the first input stays in the chain. In the run, turn 2 answered in normal case until the instruction was sent again.
- **How long does a chain live?** Responses are saved for 30 days by default (at least 30 days per the SDK, subject to retention exceptions), `store: false` disables saving, and conversation objects are not subject to the 30-day limit. Keep your own transcript to rebuild from.
- **Can you mix them?** No: `previous_response_id` cannot be used with `conversation`.
- **What is the result of a Responses call?** A list of typed items in `output`, not `choices`: a reasoning model can put a `reasoning` item before the `message`, and `output_text` joins the text of the message items.
- **How do you detect a cut answer?** The status is `incomplete` with an `incomplete_details` reason such as `max_output_tokens`; `max_output_tokens` counts reasoning tokens too.
- **What does truncation do?** `disabled` (the default) fails with a 400 when the input exceeds the window, `auto` drops items from the beginning: in the run, the first message with the order number was the one lost.
- **What does the migration guide recommend?** Responses for all new projects, with Chat Completions still supported, and `n`, `response_format` and function tagging being the places where code differs.

## Glossary: terms in one line

- **item**: one typed element of the input or output of a Responses call, such as a message, a reasoning item or a function call.
- **output_text**: the SDK helper that joins the text of all `output_text` parts of the message items.
- **instructions**: a top-level parameter holding guidance for one response only, not carried over with `previous_response_id`.
- **previous_response_id**: the id of an earlier response, used to chain a new call to its context.
- **conversation object**: a persistent server-side object with an id that stores items and can be reused across sessions.
- **store**: the parameter that controls whether the response is saved for later retrieval, true by default.
- **truncation**: `auto` drops items from the start of the conversation when the input is too long, `disabled` fails with a 400.
- **incomplete_details**: the reason a response has the status `incomplete`, for example `max_output_tokens`.
- **reasoning tokens**: tokens a reasoning model spends thinking, counted inside `output_tokens` and reported in `output_tokens_details`.
- **compaction**: replacing the old part of a long context with something smaller, offered as `context_management` and `/responses/compact`.

---

## Further Reading & Sources

Opened on 2026-12-26 for this lesson.

- [OpenAI guide: conversation state](https://developers.openai.com/api/docs/guides/conversation-state) - manual state, `previous_response_id`, the Conversations API, 30-day retention, billing of chained input, compaction pointers.
- [OpenAI guide: migrate to the Responses API](https://developers.openai.com/api/docs/guides/migrate-to-responses) - items against messages, `output_text`, `instructions`, `n`, `store` defaults, `text.format`, function tagging, streaming events, hosted tools, the recommendation.
- [OpenAI guide: text generation](https://developers.openai.com/api/docs/guides/text) - the `developer` role, top-level `instructions`, the recommendation to use the Responses API.
- [OpenAI API reference: create a response](https://developers.openai.com/api/reference/resources/responses/methods/create) - only the beginning of this very long page was readable (background, conversation, input, include, context management).
- The `openai` 3.76.1 Python package: `types/responses/response_create_params.py` (descriptions of `instructions`, `previous_response_id`, `store`, `truncation`, `max_output_tokens`, `include`), `response_status.py`, `response_usage.py` and `response.py` (the `output_text` property), read from the installed package.

---

## Next

Continue to **[03-streaming-responses](../03-streaming-responses/README.md)** to see how a response arrives piece by piece as server-sent events, and what a client must do when the stream breaks.
