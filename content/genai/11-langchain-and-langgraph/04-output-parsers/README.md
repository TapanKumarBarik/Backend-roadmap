# Output Parsers

> **Prerequisites:** [Prompt Templates](../03-prompt-templates/README.md), [Structured Outputs and JSON Schema](../../06-openai-and-the-model-landscape/07-structured-outputs-and-json-schema/README.md) and [Structured Output Prompting](../../07-prompt-engineering/08-structured-output-prompting/README.md).
> **Difficulty**: Intermediate | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Output Parsing:**
> **Ask the provider for the structure, parse what comes back, and never trust a parse of a reply you did not check was complete.** In the installed LangChain, `with_structured_output` moves the schema into the API request, and the text parsers (`StrOutputParser`, `JsonOutputParser`, `PydanticOutputParser`) remain for everything else. The dangerous case is quiet: a reply cut off by the token limit still parsed in this lesson's run, into a valid object with the wrong number in it. Check `finish_reason` before you parse, keep the raw message when you can, and bound any repair loop.

---

After this lesson you can pick the right parser or structured-output method for a task, say what each of them does with a fenced, truncated, mistyped or malformed reply (by running them), see what `with_structured_output` puts on the wire for each of its three methods, keep the raw message beside the parsed object, recover from a bad reply with a bounded repair step and count what the repair costs, and read the failure-rate arithmetic of a repair loop from a formula that you checked by simulation. All models in the programs are scripted stand-ins, or a local stand-in server that follows the documented chat-completions shape; **no provider produced any output**. The ticket and invoice schemas are **constructed**.

**Versions of every run:** Python 3.12.14, `langchain` 1.7.1, `langchain-core` 1.9.7, `langchain-openai` 1.8.11, `langchain-classic` 1.1.0, `pydantic` 2.14.4, `tiktoken` 0.14.0, run on 2026-12-28 on a Windows laptop (this machine).

## 1. The question this lesson answers

A model returns text (or a tool call). Your program wants a value: a label, a list, a typed record. The question is: **what turns the reply into that value, what does each option do when the reply is wrong, and what does a failure cost?**

There are two families of answer, and the lesson keeps them apart. The first family asks the model politely in the prompt (format instructions) and parses the text afterwards: that is the job of the parser classes. The second asks the *provider* to enforce the structure (a tool call, or a JSON-schema response format) and gets an already-structured reply that LangChain validates: that is `with_structured_output`. The structured-output documentation page, opened for this lesson, says that when the provider supports native output it "enforces the schema and avoids most parsing failures". "Most" is the right word, and the lesson shows the cases that remain.

---

## 2. Visual Mental Models

### Two ways to get a typed value

```mermaid
flowchart TD
    A["Prompt plus format instructions"] --> B["Model returns text"]
    B --> C["Parser: strip fences, load JSON, validate"]
    D["Schema in the API request: tools or response_format"] --> E["Model returns a tool call or JSON text"]
    E --> F["with_structured_output: parse and validate"]
    C --> G["A dict or a Pydantic object, or an exception"]
    F --> G
```

The left path costs tokens in every prompt (the format instructions) and trusts the model to follow them. The right path puts the schema where the provider can use it. Both paths end in the same place, which is the reason to wrap either in a function that returns one type and raises one kind of error.

### What the parsers do on the way in

```mermaid
flowchart TD
    A["Reply text, or AIMessage"] --> B{"Complete? finish_reason is stop"}
    B -- "no: length" --> X["Do not parse: raise, or retry with more room"]
    B -- "yes" --> C["Parser: fences, JSON, schema"]
    C -- "ok" --> D["Typed value"]
    C -- "OutputParserException" --> E["Bounded repair, or fail the request"]
```

The diamond is the part that the parser classes do not do for you. Program 2 shows what happens without it.

### Which tool for which job

| Need | Use | What you get on failure |
| :--- | :--- | :--- |
| plain text for the user | `StrOutputParser` | nothing to fail; the text blocks of a message are picked out |
| a short list | `CommaSeparatedListOutputParser` | a wrong split if an item contains a comma |
| a JSON object, no schema | `JsonOutputParser` | `OutputParserException`, but lenient with truncated JSON |
| a typed object from text | `PydanticOutputParser` | `OutputParserException` with the offending text |
| a typed object from a tool-calling or schema-aware provider | `with_structured_output(Schema)` | a validation error, or `parsing_error` when `include_raw=True` |
| a typed object and the raw message | `with_structured_output(Schema, include_raw=True)` | a dict with `raw`, `parsed` and `parsing_error` |

The migration guide, opened for this lesson, says that `OutputFixingParser` now lives in `langchain_classic.output_parsers`; Program 5 uses it from there.

---

## 3. Worked Example: One Invoice Reply, Five Ways to Go Wrong

> [!NOTE]
> **Constructed, not real.** The invoice is made up. The failures below are the ones that Programs 1 to 4 reproduce with scripted replies.

A service asks a model for `{"invoice_id": "INV-882", "items": ["bolt", "nut"], "total_cents": 1250}` and needs an `Invoice` object. Here is what can come back, and what the real parser classes did in the runs.

1. **A fenced reply.** The model wraps the JSON in a Markdown fence. `JsonOutputParser` strips it and returns the dict (Program 1).
2. **Wrong type.** The model gives `score: 7` where the schema says at most 1. `PydanticOutputParser` raises an `OutputParserException` that names the schema; `JsonOutputParser` accepts anything (Program 1).
3. **Not JSON at all.** `label: billing` raises `OutputParserException` with "Invalid json output" and keeps the text on the exception (`llm_output`), which a repair step can use.
4. **A reply cut off by the token limit.** The text ends mid-number: `"total_cents": 12`. Both `JsonOutputParser` and `PydanticOutputParser` accepted it, and the result was a valid `Invoice` with a total of **12** instead of **1250** (Program 2). No exception, no warning. Only the `finish_reason` of `length` on the message knew.
5. **Streaming.** While the stream runs, `JsonOutputParser` yields a growing dict (`{}`, then `{'invoice_id': ...}`, then the items one by one). A UI may show those; code that acts on them must wait for the last one.

**What the example does not show.** It does not say how often any of these happen with a real model: the replies are scripted. It shows what the framework does with each, which is the part you can test.

**Where it goes wrong, and the fix.** The tempting mistake is to treat "parsed without an error" as "complete and right". Case 4 parsed. The fix has two parts that are cheap: read `response_metadata["finish_reason"]` before parsing (Program 2 guards with a `RunnableLambda`), and validate the *meaning* of the fields as well as their types (a total that does not equal the sum of its lines is a domain check, and Pydantic validators can hold it).

---

## 4. Runnable Python Example: Parsers, Streams, Structured Output, Repair and Cascade Maths

Programs 1 to 5 use `langchain-core` (Programs 3 and 5 also `langchain-openai`, `langchain-classic`, `tiktoken`), so they are plain blocks. Program 6 is standard library only. Outputs are pasted from real runs of exactly the code shown.

### Program 1: the text parsers, fed with plausible replies

```python
# parsers.py - the text parsers of langchain-core, fed with AIMessages and strings that a model could plausibly return. No model, no network.
import warnings; warnings.simplefilter("ignore")
from langchain_core.messages import AIMessage
from langchain_core.output_parsers import StrOutputParser, CommaSeparatedListOutputParser, JsonOutputParser, PydanticOutputParser
from langchain_core.exceptions import OutputParserException
from pydantic import BaseModel, Field

# 1. StrOutputParser: AIMessage -> str, including a message whose content is a list of blocks
print("str, plain content   :", repr(StrOutputParser().invoke(AIMessage("hello"))))
blocks = AIMessage(content=[{"type": "thinking", "thinking": "private notes"}, {"type": "text", "text": "visible answer"}])
print("str, blocks          :", repr(StrOutputParser().invoke(blocks)))

# 2. CommaSeparatedListOutputParser: splits on commas, so a comma inside an item splits the item
lp = CommaSeparatedListOutputParser()
print("list, clean          :", lp.parse("red, green, blue"))
print("list, comma in item  :", lp.parse("Acme, Inc., Globex, Initech"))
print("format instructions  :", lp.get_format_instructions())

# 3. JsonOutputParser: strips a markdown fence, returns a dict, does not check any schema
jp = JsonOutputParser()
print("json, fenced         :", jp.parse('```json\n{"label": "billing", "score": 0.9}\n```'))
print("json, no schema check:", jp.parse('{"label": 42, "extra": true}'))
print("json, truncated      :", jp.parse('{"label": "billing", "items": [1, 2'))          # no error: the parser closes open brackets for you
try: jp.parse("no json at all")
except OutputParserException as e: print("json, no json at all :", type(e).__name__, "|", str(e).splitlines()[0][:60])

# 4. PydanticOutputParser: validates, so a wrong type or a missing field is an error you can catch
class Ticket(BaseModel):
    label: str = Field(description="one of billing, shipping, other")
    score: float = Field(ge=0, le=1)
pp = PydanticOutputParser(pydantic_object=Ticket)
print("pydantic, valid      :", pp.parse('{"label": "billing", "score": 0.9}'))
for bad in ['{"label": "billing", "score": 7}', '{"label": "billing"}', 'label: billing']:
    try: pp.parse(bad)
    except OutputParserException as e: print(f"pydantic, {bad[:22]:<22}:", type(e).__name__, "|", str(e).splitlines()[0][:62]); err = e
print("the error keeps the text it could not parse:", repr(err.llm_output))
```

Output:

```text
str, plain content   : 'hello'
str, blocks          : 'visible answer'
list, clean          : ['red', 'green', 'blue']
list, comma in item  : ['Acme', 'Inc.', 'Globex', 'Initech']
format instructions  : Your response should be a list of comma separated values, eg: `foo, bar, baz` or `foo,bar,baz`
json, fenced         : {'label': 'billing', 'score': 0.9}
json, no schema check: {'label': 42, 'extra': True}
json, truncated      : {'label': 'billing', 'items': [1, 2]}
json, no json at all : OutputParserException | Invalid json output: no json at all
pydantic, valid      : label='billing' score=0.9
pydantic, {"label": "billing", ": OutputParserException | Failed to parse Ticket from completion {"label": "billing", "s
pydantic, {"label": "billing"}  : OutputParserException | Failed to parse Ticket from completion {"label": "billing"}. G
pydantic, label: billing        : OutputParserException | Invalid json output: label: billing
the error keeps the text it could not parse: 'label: billing'
```

Reading it line by line. `StrOutputParser` turned a message whose content is a list of blocks (a `thinking` block and a `text` block) into the text of the visible block only: it picks out text and leaves the private notes behind. The comma-separated list parser split `Acme, Inc.` into two items, which is the standard way a list parser corrupts data; use it only where items cannot contain a comma, and prefer a JSON list otherwise. `JsonOutputParser` removed the Markdown fence, accepted `{"label": 42, "extra": true}` because it has no schema, and, more surprisingly, **accepted a truncated object**, closing the open bracket for you (`'items': [1, 2]`). Section 6 explains why: the same function powers streaming. Only text with no JSON in it raised an exception. `PydanticOutputParser` is the strict one: a score of 7 (the schema has a maximum of 1), a missing field and a non-JSON text each raised an `OutputParserException`, and the last exception kept the text it could not parse.

### Program 2: streaming, truncation and a guard on finish_reason

```python
# stream.py - partial JSON while streaming, silent truncation, and a guard on finish_reason. The model is a scripted stand-in; the parsers are real.
import warnings; warnings.simplefilter("ignore")
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage
from langchain_core.output_parsers import JsonOutputParser, PydanticOutputParser
from langchain_core.runnables import RunnableLambda
from pydantic import BaseModel

FULL = '{"invoice_id": "INV-882", "items": ["bolt", "nut"], "total_cents": 1250}'

# 1. streaming through JsonOutputParser yields a growing dict, before the object is complete
model = GenericFakeChatModel(messages=iter([AIMessage(FULL)]))
seen = []
for part in (model | JsonOutputParser()).stream("go"):
    if not seen or part != seen[-1]: seen.append(part)
for p in seen: print("partial:", p)

# 2. a reply cut off by max_tokens: the parsers do not know it was cut
CUT = '{"invoice_id": "INV-882", "items": ["bolt", "nut"], "total_cents": 12'
cut_msg = AIMessage(CUT, response_metadata={"finish_reason": "length"})
print("\ntruncated reply, JsonOutputParser     ->", JsonOutputParser().invoke(cut_msg))
class Invoice(BaseModel):
    invoice_id: str; items: list[str]; total_cents: int
try: print("truncated reply, PydanticOutputParser ->", PydanticOutputParser(pydantic_object=Invoice).invoke(cut_msg))
except Exception as e: print("truncated reply, PydanticOutputParser ->", type(e).__name__)

# 3. a guard between model and parser: refuse a reply that the provider says was cut off
def refuse_truncated(msg):
    if msg.response_metadata.get("finish_reason") == "length": raise ValueError("reply was cut off (finish_reason=length): do not parse")
    return msg
guarded = RunnableLambda(refuse_truncated) | JsonOutputParser()
for label, msg in [("complete", AIMessage(FULL, response_metadata={"finish_reason": "stop"})), ("cut off ", cut_msg)]:
    try: print(f"guarded, {label} ->", guarded.invoke(msg))
    except ValueError as e: print(f"guarded, {label} -> ValueError:", e)
```

Output (a scripted stand-in for the model; the parsers are real):

```text
partial: {}
partial: {'invoice_id': 'INV-882'}
partial: {'invoice_id': 'INV-882', 'items': ['bolt']}
partial: {'invoice_id': 'INV-882', 'items': ['bolt', 'nut']}
partial: {'invoice_id': 'INV-882', 'items': ['bolt', 'nut'], 'total_cents': 1250}

truncated reply, JsonOutputParser     -> {'invoice_id': 'INV-882', 'items': ['bolt', 'nut'], 'total_cents': 12}
truncated reply, PydanticOutputParser -> invoice_id='INV-882' items=['bolt', 'nut'] total_cents=12
guarded, complete -> {'invoice_id': 'INV-882', 'items': ['bolt', 'nut'], 'total_cents': 1250}
guarded, cut off  -> ValueError: reply was cut off (finish_reason=length): do not parse
```

The first block shows streaming through `JsonOutputParser`: five snapshots of a growing dict. The reference page describes this behaviour: "when used in streaming mode, it will yield partial JSON objects containing all the keys that have been returned so far." Treat each snapshot as a view and not as a result; the first is an empty dict.

The second block is the case that matters. The reply text ends in `"total_cents": 12`, and the message says `finish_reason` is `length`. `JsonOutputParser` returned the dict; `PydanticOutputParser` returned a valid `Invoice` whose total is 12. Both are successes as far as the parser can tell, because `12` is a valid integer and the object is closed. The third block is the guard: a one-function `RunnableLambda` that looks at `response_metadata` and refuses a reply cut off by the limit. It sits between the model and the parser, which is possible because both are Runnables (lesson 05). A refused reply can then be retried with a larger limit, or handled as a failure.

### Program 3: what `with_structured_output` sends, and what it returns

```python
# structured.py - with_structured_output: what each method puts on the wire and what comes back, valid and invalid. Local stand-in, no provider.
import json, os, threading, warnings; warnings.simplefilter("ignore")
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
os.environ["OPENAI_API_KEY"] = "sk-placeholder-this-is-not-a-key"
SEEN, MODE = [], {"bad": False}

class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        req = json.loads(self.rfile.read(int(self.headers["Content-Length"]))); SEEN.append(req)
        payload = {"label": "billing", "score": 7 if MODE["bad"] else 0.9}          # the stand-in's scripted "answer"; 7 breaks the schema (max 1)
        if "tools" in req:
            name = req["tools"][0]["function"]["name"]
            msg = {"role": "assistant", "content": None, "tool_calls": [{"id": "call_1", "type": "function", "function": {"name": name, "arguments": json.dumps(payload)}}]}; fin = "tool_calls"
        else: msg, fin = {"role": "assistant", "content": json.dumps(payload)}, "stop"
        body = json.dumps({"id": "c", "object": "chat.completion", "model": "stand-in", "choices": [{"index": 0, "message": msg, "finish_reason": fin}], "usage": {"prompt_tokens": 30, "completion_tokens": 9, "total_tokens": 39}}).encode()
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
    def log_message(self, *a): pass
server = ThreadingHTTPServer(("127.0.0.1", 0), Handler); threading.Thread(target=server.serve_forever, daemon=True).start()

from langchain_openai import ChatOpenAI
from pydantic import BaseModel, Field
class Ticket(BaseModel):
    """A triaged support ticket."""
    label: str = Field(description="one of billing, shipping, other")
    score: float = Field(ge=0, le=1, description="confidence between 0 and 1")

model = ChatOpenAI(model="m", base_url=f"http://127.0.0.1:{server.server_port}/v1", max_retries=0)
for method in ["json_schema", "function_calling", "json_mode"]:
    SEEN.clear()
    out = model.with_structured_output(Ticket, method=method).invoke("Card charged twice")
    req = SEEN[0]; keys = [k for k in ("tools", "tool_choice", "response_format") if k in req]
    print(f"{method:<17} wire keys: {keys}", "| response_format.type:", req.get("response_format", {}).get("type"), "| result:", repr(out))

SEEN.clear(); model.with_structured_output(Ticket).invoke("x")
fmt = SEEN[0]["response_format"]["json_schema"]
print("\ndefault method json_schema, strict =", fmt.get("strict"), "| schema name =", fmt["name"], "| required =", fmt["schema"]["required"])

MODE["bad"] = True                                                           # now the "model" returns score 7
try: model.with_structured_output(Ticket, method="function_calling").invoke("x")
except Exception as e: print("\nbad output, include_raw=False  ->", type(e).__name__, "| raised to the caller")
r = model.with_structured_output(Ticket, method="function_calling", include_raw=True).invoke("x")
print("bad output, include_raw=True   -> keys", sorted(r), "| parsed =", r["parsed"], "| parsing_error =", type(r["parsing_error"]).__name__)
print("                                  raw usage_metadata kept:", r["raw"].usage_metadata["total_tokens"], "tokens | raw tool_calls args:", r["raw"].tool_calls[0]["args"])
server.shutdown()
```

Output (from a local stand-in that follows the documented shape, not from the provider):

```text
json_schema       wire keys: ['response_format'] | response_format.type: json_schema | result: Ticket(label='billing', score=0.9)
function_calling  wire keys: ['tools', 'tool_choice'] | response_format.type: None | result: Ticket(label='billing', score=0.9)
json_mode         wire keys: ['response_format'] | response_format.type: json_object | result: Ticket(label='billing', score=0.9)

default method json_schema, strict = True | schema name = Ticket | required = ['label', 'score']

bad output, include_raw=False  -> ValidationError | raised to the caller
bad output, include_raw=True   -> keys ['parsed', 'parsing_error', 'raw'] | parsed = None | parsing_error = ValidationError
                                  raw usage_metadata kept: 39 tokens | raw tool_calls args: {'label': 'billing', 'score': 7}
```

The three methods differ on the wire. `json_schema` (the default in the installed `langchain-openai`) sends a `response_format` of type `json_schema`; `function_calling` sends a `tools` list and a `tool_choice` that forces the schema's tool; `json_mode` sends `response_format` of type `json_object`, which, as the OpenAI structured-outputs page says, guarantees valid JSON but not adherence to a schema, so the instructions must be in the prompt. The default request carried `strict` set to `True`, the schema name `Ticket` and both fields as required. In every case the result was the same `Ticket` object, because the stand-in answered with the same payload each time.

The last block is the failure path. The stand-in then answered with `score: 7`, which breaks the `le=1` constraint of the Pydantic class. Without `include_raw` the call **raised** a Pydantic `ValidationError` to the caller. With `include_raw=True` the call returned a dict with `raw`, `parsed` (`None`) and `parsing_error`, and the raw message still carried its `usage_metadata` (39 tokens, which were spent and billed even though the parse failed) and its tool-call arguments. That is the reason to keep `include_raw=True` in services that record cost or want to log the offending text: with `False` the raw message is gone the moment the parse fails. The `include_raw` docstring also says that a refusal raises `ModelRefusalError`, or is returned as `parsing_error` when `include_raw` is `True`; the stand-in did not refuse, so that path is **not tested** here.

### Program 4: what the format instructions cost

```python
# inspect_parsers.py - list the parsers, print the instructions a parser adds to a prompt, and count what they cost in tokens (cl100k_base).
import warnings; warnings.simplefilter("ignore")
import tiktoken
import langchain_core.output_parsers as op
from langchain_core.output_parsers import PydanticOutputParser, JsonOutputParser
from pydantic import BaseModel, Field

print("parsers in langchain_core.output_parsers:", ", ".join(sorted(n for n in dir(op) if n.endswith("Parser"))))

class Ticket(BaseModel):
    """A triaged support ticket."""
    label: str = Field(description="one of billing, shipping, other")
    score: float = Field(ge=0, le=1, description="confidence between 0 and 1")

enc = tiktoken.get_encoding("cl100k_base")
for parser in (PydanticOutputParser(pydantic_object=Ticket), JsonOutputParser(pydantic_object=Ticket)):
    text = parser.get_format_instructions()
    print(f"\n{type(parser).__name__}: format instructions = {len(text)} characters, {len(enc.encode(text))} tokens")
print("\n" + PydanticOutputParser(pydantic_object=Ticket).get_format_instructions())
```

Output:

```text
parsers in langchain_core.output_parsers: BaseCumulativeTransformOutputParser, BaseGenerationOutputParser, BaseLLMOutputParser, BaseOutputParser, BaseTransformOutputParser, CommaSeparatedListOutputParser, JsonOutputKeyToolsParser, JsonOutputParser, JsonOutputToolsParser, ListOutputParser, MarkdownListOutputParser, NumberedListOutputParser, PydanticOutputParser, PydanticToolsParser, SimpleJsonOutputParser, StrOutputParser, XMLOutputParser

PydanticOutputParser: format instructions = 764 characters, 207 tokens

JsonOutputParser: format instructions = 1317 characters, 328 tokens

The output should be formatted as a JSON instance that conforms to the JSON schema below.

As an example, for the schema {"properties": {"foo": {"title": "Foo", "description": "a list of strings", "type": "array", "items": {"type": "string"}}}, "required": ["foo"]}
the object {"foo": ["bar", "baz"]} is a well-formatted instance of the schema. The object {"properties": {"foo": ["bar", "baz"]}} is not well-formatted.

Here is the output schema:
```
{"description": "A triaged support ticket.", "properties": {"label": {"description": "one of billing, shipping, other", "title": "Label", "type": "string"}, "score": {"description": "confidence between 0 and 1", "maximum": 1, "minimum": 0, "title": "Score", "type": "number"}}, "required": ["label", "score"]}
```
```

The list shows what the installed `langchain-core` provides for text parsing: the string, list, JSON, Pydantic, XML and tool-call parsers, and the base classes to write your own. `get_format_instructions()` is the text you add to a prompt when the provider does not enforce the schema. For the two-field `Ticket` it is 207 tokens with `PydanticOutputParser` and 328 with `JsonOutputParser(pydantic_object=...)` in `cl100k_base` (the count of that tokenizer, not of a provider), and it grows with the schema. The previous version of this lesson gave a range of 180 to 900 tokens without a source; the measured value for a small schema is inside it, and a larger schema needs its own measurement. That text is paid on every request on the left-hand path of section 2, and it is not paid on the right-hand path, where the schema travels in a parameter of the API (billed too, in the providers that count it as input, which this lesson did not measure).

### Program 5: two ways to recover, with the calls counted

```python
# repair.py - two ways to recover from a reply that does not parse, with the calls counted. Every model here is a scripted stand-in; the parsers and wrappers are real.
import warnings; warnings.simplefilter("ignore")
import tiktoken
from typing import Any
from langchain_classic.output_parsers import OutputFixingParser
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.output_parsers import PydanticOutputParser
from langchain_core.outputs import ChatGeneration, ChatResult
from pydantic import BaseModel, Field

class Ticket(BaseModel):
    label: str
    score: float = Field(ge=0, le=1)
parser = PydanticOutputParser(pydantic_object=Ticket)
enc = tiktoken.get_encoding("cl100k_base")

class Scripted(BaseChatModel):                       # replies come from a list, in order; the last reply repeats; every call is recorded
    replies: list
    log: list = []
    @property
    def _llm_type(self): return "scripted"
    def _generate(self, messages, stop=None, run_manager=None, **kw: Any) -> ChatResult:
        self.log.append("\n".join(str(m.content) for m in messages))
        return ChatResult(generations=[ChatGeneration(message=AIMessage(self.replies[min(len(self.log) - 1, len(self.replies) - 1)]))])

BAD, GOOD = '{"label": "billing", "score": 7}', '{"label": "billing", "score": 0.7}'

# 1. OutputFixingParser: a SECOND model call whose prompt carries the instructions, the bad text and the error
fixer = Scripted(replies=[GOOD], log=[])
fixing = OutputFixingParser.from_llm(llm=fixer, parser=parser)
print("fixing parser result :", fixing.parse(BAD), "| repair calls:", len(fixer.log))
print("repair prompt tokens :", len(enc.encode(fixer.log[0])), "| original reply tokens:", len(enc.encode(BAD)))
print("repair prompt starts :", repr(fixer.log[0][:60]), "... and contains the error:", "less than or equal to 1" in fixer.log[0])

# 2. a fixer that never fixes: max_retries bounds the spend, then the error is raised
for r in (1, 3):
    never = Scripted(replies=[BAD], log=[])
    try: OutputFixingParser.from_llm(llm=never, parser=parser, max_retries=r).parse(BAD)
    except Exception as e: print(f"max_retries={r}: repair calls = {len(never.log)}, then {type(e).__name__}")

# 3. the alternative: retry the whole step, model included, so the parser's failure triggers a fresh answer
model = Scripted(replies=[BAD, GOOD], log=[])
chain = (model | parser).with_retry(stop_after_attempt=2, wait_exponential_jitter=False)
print("with_retry on model|parser:", chain.invoke("Card charged twice"), "| model calls:", len(model.log))
```

Output (scripted stand-ins for the models; the wrapper and the parser are real):

```text
fixing parser result : label='billing' score=0.7 | repair calls: 1
repair prompt tokens : 341 | original reply tokens: 12
repair prompt starts : 'Instructions:\n--------------\nThe output should be formatted ' ... and contains the error: True
max_retries=1: repair calls = 1, then OutputParserException
max_retries=3: repair calls = 3, then OutputParserException
with_retry on model|parser: label='billing' score=0.7 | model calls: 2
```

`OutputFixingParser` makes a **second model call** whose prompt holds the format instructions, the bad completion and the error text (the third line confirms that the validation message is inside it). That prompt was 341 tokens against a 12-token bad reply, so a repair call is not cheap even for a tiny schema. `max_retries` bounds the number of repair calls (its default in this version is 1): with 1 the scripted fixer that never fixes was called once, with 3 it was called three times, and then the parse error was raised. The last line is the alternative: `(model | parser).with_retry(...)` re-runs the *whole step*, so a bad parse triggers a fresh answer from the model with the original prompt. It used 2 model calls here and no repair prompt, but it repeats the whole original prompt each time, which is large when the prompt is large. Which is cheaper depends on the ratio of the original prompt to the repair prompt, which you can compute with the tokenizer as above. In both cases, retries multiply with every other retry layer (lesson 00): set `max_retries=0` on the model first.

### Program 6: the arithmetic of a repair loop, checked by simulation

```python
# cascade.py - expected model calls and failure rate of a repair loop, from a formula and from a simulation. Standard library only.
import random

def formula(p, r):
    """p = chance that any one reply parses; r = maximum number of repair attempts."""
    calls = 1 + sum((1 - p) ** k for k in range(1, r + 1))          # first call, plus a repair call only if every earlier try failed
    return calls, (1 - p) ** (r + 1)                                # probability that all r + 1 tries fail

def simulate(p, r, n=200_000, seed=0):
    rng = random.Random(seed); calls = fails = 0
    for _ in range(n):
        for attempt in range(r + 1):
            calls += 1
            if rng.random() < p: break
        else: fails += 1
    return calls / n, fails / n

print(f"{'p(valid)':>8} {'max repairs':>11} | {'calls: formula':>14} {'simulated':>9} | {'fail: formula':>13} {'simulated':>9}")
for p in (0.95, 0.60, 0.35):
    for r in (0, 1, 2, 5):
        (fc, ff), (sc, sf) = formula(p, r), simulate(p, r)
        print(f"{p:>8.2f} {r:>11} | {fc:>14.3f} {sc:>9.3f} | {ff:>13.4f} {sf:>9.4f}")
```

Output:

```text
p(valid) max repairs | calls: formula simulated | fail: formula simulated
    0.95           0 |          1.000     1.000 |        0.0500    0.0501
    0.95           1 |          1.050     1.050 |        0.0025    0.0024
    0.95           2 |          1.052     1.052 |        0.0001    0.0001
    0.95           5 |          1.053     1.053 |        0.0000    0.0000
    0.60           0 |          1.000     1.000 |        0.4000    0.3994
    0.60           1 |          1.400     1.399 |        0.1600    0.1598
    0.60           2 |          1.560     1.559 |        0.0640    0.0640
    0.60           5 |          1.660     1.659 |        0.0041    0.0042
    0.35           0 |          1.000     1.000 |        0.6500    0.6488
    0.35           1 |          1.650     1.649 |        0.4225    0.4216
    0.35           2 |          2.072     2.072 |        0.2746    0.2736
    0.35           5 |          2.642     2.639 |        0.0754    0.0746
```

The formula is `calls = 1 + sum from k=1 to R of (1 - p)^k` and `P(fail) = (1 - p)^(R + 1)`, where `p` is the chance that one reply parses and `R` is the number of repairs allowed. The simulation agrees with it to the third decimal. Read the table in two directions. At a healthy `p` of 0.95, repairs cost almost nothing (1.05 calls on average) and one repair cuts failures from 5% to 0.25%: **one repair is worth having**, and more are pointless. At `p` of 0.35, which is what a prompt change that breaks the format might do, five repairs average 2.64 calls per request (if every call costs the same) and **still fail 7.5% of the time**. The old lesson said that a drop from 0.95 to 0.35 with five repairs "spikes cost by 4x+"; with equal call costs the measured factor is 2.64, and a repair call has to cost about 1.8 times a first call (its prompt is bigger, as Program 5 showed) for the total to reach 4. The failure rate of 7.5% matches. The conclusion that stands: a repair loop hides a broken prompt as extra cost; **count the repairs as a metric** and alarm on a rise.

<!-- play: genai-lc-repair -->

---

## 5. Practical CLI Workflows: Test a Parser Against the Replies You Fear

Parsers are pure functions of text, so the cheapest test is a table. Keep the replies that have hurt you (or that you can imagine) as strings in a test file, and run the parser against all of them in one command. A starting set, from the runs above:

```text
fenced JSON                     ```json ... ```
plain JSON                      {"label": "billing", "score": 0.9}
wrong type                      {"label": "billing", "score": 7}
missing field                   {"label": "billing"}
not JSON                        label: billing
truncated by max_tokens         {"invoice_id": "INV-882", "items": ["bolt", "nut"], "total_cents": 12
JSON with trailing prose        {"label": "billing", "score": 0.9} Hope that helps!
empty string                    (nothing)
```

For each row the test records the result type (value, exception class) and compares it with the reviewed table; a parser change in an upgrade then shows up as a diff. The two rows that the lesson did not run are the trailing prose and the empty string: add them to your own table and look at what your installed version does, because that is the version you ship.

When a structured call fails in production, the commands are the ones of lesson 02: print the installed versions, serialise the request (Program 3 shows the wire keys of each method), and look at the raw message (`include_raw=True` returns it). A failure that happens only on long replies is a candidate for the `finish_reason` check of Program 2.

Reading the documentation is part of the workflow. The structured-output page says that for agents, `response_format` takes a `ToolStrategy` or a `ProviderStrategy`; that `ProviderStrategy` is "the most reliable method when available"; that for plain chains "there is no built-in retry" and it suggests `OutputFixingParser` from `langchain-classic`; and that a JSON Schema passed as the schema "must include top-level `title` and `description` keys". The agent lessons that follow come back to `response_format`; this lesson stays at the model and chain level.

---

## 6. Going Deeper: Leniency, Strictness and What Structure Costs

**Why `JsonOutputParser` accepts a truncated object.** In streaming it must return a dict after every chunk, long before the JSON is complete, so it uses a partial-JSON parser that closes open strings, arrays and objects. The installed source shows that `parse_json_markdown`, which `JsonOutputParser` uses on a whole reply, takes `parse_partial_json` as its default parser, so the same leniency applies to a finished reply. That is what Program 1 and Program 2 showed. The effect is that it cannot distinguish "the model stopped" from "the model was stopped". Only the message metadata can.

**Types are not meaning.** A schema checks that `total_cents` is an integer, not that it equals 125 times 10. If a field's value can be checked against another field (a sum, a date range, an enum drawn from your database), put the check in a Pydantic validator and let it raise; the parser or `with_structured_output` will report it as a parse error that you can retry or log.

**Strict decoding guarantees syntax, not truth.** The OpenAI structured-outputs page says that Structured Outputs "constrains completed, non-refusal model output" to the schema and that the API response "will include a new field called `refusal`" when the model declines, and that an application "still needs to handle refusals, incomplete responses, and API errors". So both of this lesson's guards (the `finish_reason` check and `include_raw`) stay in force with the strictest setting. This lesson did not run a refusal.

**Constrained output and reasoning.** The paper "Let Me Speak Freely?" (Tam et al., 2024) reports in its abstract "a significant decline in LLMs reasoning abilities under format restrictions", with stricter constraints degrading reasoning tasks more. This lesson did not reproduce the study (it needs real models), and the paper's results are for the models and tasks it tested. The practical reading is a design question to test on your own task: if the answer requires reasoning, consider letting the model write its reasoning in a free text field before the field that holds the verdict, or in a first call, and compare accuracy on your own examples.

**Which method when.** Prefer the provider's native structured output when the model supports it, because the schema is enforced there. Use `function_calling` when the provider or model offers tools but not schema responses. Use the parser classes with format instructions for models that offer neither. In every case keep the schema small: every field is a chance for a validation error and, on the left path, tokens in every request.

**Where repair belongs.** A repair step is a patch on the symptom. If the failure rate is high, the causes are usually in the prompt, the schema or the model choice, which an offline evaluation (Track 07, lesson 15) finds more cheaply than a production repair loop does. Keep one repair at most, make it observable, and treat each use as a defect count.

---

## 7. Hands-On Lab: Truncate, Guard and Repair

**Goal.** By the end you will have fooled a parser with a truncated reply, guarded against it, and measured what a repair costs.

**Setup.** `uv pip install langchain langchain-core langchain-openai langchain-classic tiktoken`. No key, no model.

### Step 1: run the replies you fear

Run Program 1 and add three rows to it: JSON followed by the sentence `Hope that helps!`, an empty string and a reply with single quotes instead of double quotes. For each, write down what you expect from `JsonOutputParser` and from `PydanticOutputParser`, then compare.

### Step 2: cut a reply at every length

Take the `FULL` invoice text of Program 2 and parse every prefix of it (`FULL[:n]` for `n` from 1 to its length) with `PydanticOutputParser`. Count how many prefixes parse into an `Invoice`, and how many of them have a wrong `total_cents`.

### Step 3: add the guard and the domain check

Add a Pydantic validator that requires `total_cents` to be a multiple of 25 (a constructed rule), run Step 2 again, and count again.

### Step 4: price a repair

In Program 5 replace the schema with a larger one (ten fields) and print the repair prompt's token count. How does it change, and what is the ratio to the original bad reply?

### Change one thing and predict

In Program 6, change `p` to 0.80 and `R` to 2. **Predict** the expected number of calls and the failure rate from the formula before you run it.

<details>
<summary>Answer</summary>

`calls = 1 + 0.2 + 0.2^2 = 1.24` and `P(fail) = 0.2^3 = 0.008`, which is 0.8%. A run of the program with `p=0.80, r=2` printed values within the third decimal of these (the simulation uses 200,000 trials and a fixed seed). The lesson: with a healthy parse rate, a bound of two repairs already makes failures rare and costs 24% more calls on average.
</details>

### Stretch

Write a `safe_parse(message, parser)` function that checks `finish_reason`, tries the parser, and on failure returns a structured error (a dataclass with the exception type, the first 200 characters of the text and the finish reason) instead of raising. Use it on the table of Step 1. No solution is given.

### What you should have noticed

A parser that never raises on a truncated reply is not a safe parser. Streaming parsers have to be lenient, so completeness must be checked outside them. The strictest option (a validated schema from the provider) still returns a failure object that you have to handle, and `include_raw=True` is what makes it observable. Repairs cost a second prompt and the loop hides a broken prompt as spend.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Totals are occasionally wrong and nothing fails.</b></summary>

**Situation.** An extraction service sometimes stores totals that are too small, with no errors in the logs.

**Question.** What do you suspect, and what do you check?

**Answer.** Replies cut off by the token limit that were parsed successfully, as in Program 2. Check the `finish_reason` of the stored messages (it needs `include_raw=True` or a callback that records it), count how many were `length`, and raise `max_tokens` or shorten the output schema. Add the guard to the chain and a domain validator on the field. A pass is a run in which every stored record has `finish_reason` of `stop` and the validator rejects a total that does not match the lines.
</details>

<details>
<summary><b>Checkpoint 2: The repair bill grows after a prompt change.</b></summary>

**Situation.** After a change to the system prompt, the cost per request rises by a third and latency grows, with no rise in visible errors.

**Question.** How do you tell whether a repair loop is hiding a format regression?

**Answer.** Count repair calls per request (each `OutputFixingParser` use is a second model call) and compare with the run before the change. With the formula of Program 6, an average of 1.4 calls with one repair allowed means about a 60% first-reply parse rate, which is far from healthy. A pass is a metric of repairs per request that stays near zero; a fail is a rising metric that someone alarms on before the invoice does. Fix the prompt or the schema and keep at most one repair.
</details>

<details>
<summary><b>Checkpoint 3: A strict schema call raises an error that nobody catches.</b></summary>

**Situation.** In production `with_structured_output(Ticket).invoke(...)` raises a validation error for a small share of requests, and the request fails.

**Question.** How should the call have been written?

**Answer.** With `include_raw=True`, so that the call returns `raw`, `parsed` and `parsing_error` instead of raising, and the code branches on `parsing_error`: log the raw text and token usage, retry once if the policy allows, or return a defined fallback. Add the case to a test using a scripted stand-in that returns an invalid payload, as Program 3 does. A pass is a test that shows the failure path returning a value and recording the raw message's usage.
</details>

---

## Key takeaways

- **Which two families produce typed values?** Parser classes parse text after the model has answered, usually with format instructions in the prompt; `with_structured_output` puts the schema into the API request and validates the reply.
- **What does `with_structured_output` send for each method?** `json_schema` sends a `response_format` with the schema (strict set in the default request), `function_calling` sends `tools` and a forced `tool_choice`, and `json_mode` sends `response_format` of type `json_object`, which does not enforce a schema.
- **Does a successful parse mean a complete reply?** No: a reply cut off by the token limit parsed into a valid `Invoice` with a total of 12 instead of 1250; check `finish_reason` before parsing.
- **Why is `JsonOutputParser` lenient?** It must yield partial objects while streaming, so it closes open brackets, and the same parser then accepts a truncated reply.
- **How do you keep the raw message?** `with_structured_output(..., include_raw=True)` returns `raw`, `parsed` and `parsing_error`, so usage and the offending text survive a failed parse.
- **What does `OutputFixingParser` cost?** A second model call whose prompt carries instructions, the bad text and the error (341 tokens for a 12-token reply here), bounded by `max_retries`, default 1; it lives in `langchain_classic`.
- **How many repairs are worth having?** One: at a 95% parse rate it cut failures from 5% to 0.25% for 5% more calls; at 35% five repairs still failed 7.5% of requests at 2.64 calls each.
- **What do format instructions cost?** About 207 tokens for a two-field schema with `PydanticOutputParser` (`cl100k_base`), paid on every request on the prompt-and-parse path.

## Glossary: terms in one line

- **output parser**: a Runnable that turns a model's reply (text or message) into a Python value.
- **format instructions**: the text a parser adds to a prompt that tells the model what shape to answer in.
- **`with_structured_output`**: a model wrapper that sends the schema through the API and returns validated objects.
- **`include_raw`**: the flag that returns the raw message and the parsing error beside the parsed value.
- **`finish_reason`**: the provider's statement why generation stopped; `length` means the limit cut it off.
- **partial JSON**: a JSON text that is closed by the parser although the model has not finished writing it.
- **`OutputParserException`**: the error of the parser classes; it keeps the text it could not parse in `llm_output`.
- **repair loop**: a second model call that is given the bad reply and the error and asked to fix it.
- **strict decoding**: a provider mode in which output tokens are constrained to match the schema.
- **domain validator**: a check on the meaning of the fields that goes beyond their types.

---

## Further Reading & Sources

All pages were opened for this lesson on 2026-12-28; docstrings were read in the installed packages.

- [Structured output (docs.langchain.com)](https://docs.langchain.com/oss/python/langchain/structured-output) - `with_structured_output`, `response_format`, `ProviderStrategy` and `ToolStrategy`, error handling, schema types, the note about `OutputFixingParser`.
- [`JsonOutputParser` reference](https://reference.langchain.com/python/langchain-core/output_parsers/json/JsonOutputParser) - the streaming behaviour: "yield partial JSON objects containing all the keys that have been returned so far".
- [OpenAI Structured Outputs guide](https://developers.openai.com/api/docs/guides/structured-outputs) - Structured Outputs versus JSON mode and function calling, `strict`, refusals (read up to the first 100,000 characters).
- [LangChain v1 migration guide](https://docs.langchain.com/oss/python/migrate/langchain-v1) - `OutputFixingParser` from `langchain_classic.output_parsers`.
- [Let Me Speak Freely? (Tam et al., 2024), arXiv 2408.02442](https://arxiv.org/abs/2408.02442) - format restrictions and reasoning; abstract read, results not reproduced.
- Related lessons: [Prompt Templates](../03-prompt-templates/README.md) and [The Agent Loop: Termination and Limits](../../10-ai-agents/07-the-agent-loop-termination-and-limits/README.md).

---

## Next

Continue to **[LCEL: The LangChain Expression Language](../05-lcel-the-langchain-expression-language/README.md)** to compose prompts, models and parsers into pipelines with the `|` operator, run branches in parallel and add fallbacks and retries.
