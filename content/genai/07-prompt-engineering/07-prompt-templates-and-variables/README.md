# Prompt Templates and Variables

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Prompt Templates:**
> **A template is code, and the variables are untrusted input to that code. Render in one pass, fail before the model call when a variable is missing or unexpected, clamp every value to a budget counted in tokens, and keep everything that changes per request at the end.** `str.format`, f-strings and an unconfigured Jinja environment each fail one of these four ways, quietly: the prompt that reaches the model looks plausible and is wrong, and the model still answers.

---

After this lesson you can name four ways a prompt template breaks in production (literal braces, a value that is expanded a second time, a variable that silently renders as nothing, an unbounded value), reproduce each in a few lines of Python, write a single-pass renderer that rejects missing and unexpected variables and clamps long ones, show with a real tokenizer why a character budget is not a token budget, make the static part of a prompt byte-identical across processes, and read one measurement on a real 0.5B model of what a renamed variable does to its answers (12 of 12 right, then 3 of 12, then no call at all).

## 1. The question this lesson answers

A prompt that is typed by hand once is a string. A prompt that is built per request from a template plus variables is a program, and it has the bugs of a program: crashes, missing inputs, injection and runaway size. How do you build one so that a bad variable stops the request before a model call, rather than becoming a confident wrong answer?

---

## 2. Visual Mental Models

### The path of one variable

```mermaid
flowchart TD
    V["Raw value from a request or database"] --> A{"Known name and right type?"}
    A -- no --> F["Fail now: error, not a model call"]
    A -- yes --> B["Clamp to a token budget"]
    B --> C["Escape the fence it will sit in"]
    C --> D["Single-pass substitution into the template"]
```

Each box is one decision that a careless template skips. The first one matters most: a variable that is absent, misspelled or renamed upstream must stop the request, because the model will not tell you the field is empty. It will answer anyway.

### What goes where in the finished prompt

```mermaid
flowchart TD
    P["Static part: rules, schema, examples, tool list sorted by name"] --> Q["Same bytes on every request"]
    R["Dynamic tail: time, ids, fenced values, the question"] --> S["Different on every request"]
    Q --> T["Prefix cache can reuse it"]
    S --> U["Charged at the full input price"]
```

The static part is rendered once, at start-up or build time, and hashed; the dynamic tail is rendered per request. If the static part ever has a hole in it for a per-request value, it has stopped being static (Lesson 06 measured what that does to a prefix cache).

---

## 3. Worked Example: A Renamed Field

> [!NOTE]
> **A constructed scenario, not a real incident.** The service, the field names and the fee table are made up. The measured part (the model's answers) is in Section 5, step 2; the sizes below are computed from the character-per-token ratios measured in Section 5, step 1.

**Setup.** A support service builds the prompt `Customer tier: {{ customer_tier }}` plus an order line and a question, from a JSON payload sent by another team. The fee table in the system prompt says gold customers pay 0 dollars, standard 5 and trial 9. One day the other team renames the payload field `customer_tier` to `tier`. Nothing else changes: the deploy is green, the payload is valid JSON, the template renders.

**What the model receives.** With a default Jinja environment, an undefined variable renders as an empty string, so the prompt becomes `Customer tier: ` followed by the order line. The model sees a question about a customer whose tier is blank and a table of three tiers. It answers anyway. In the run of Section 5 (12 questions, 4 per tier), the model answered right on 12 of 12 when the field was present, and right on 3 of 12 when it was blank. The wrong answers were not "I don't know": they were `9` (the highest fee in the table) and `14`, a number that appears nowhere in the table. A wrong fee with no error is the worst combination, because nothing in the logs says the input was damaged.

**The fix.** Render with `StrictUndefined`, or with the checking renderer of Section 4, and the same payload fails before any model call: 12 of 12 requests raise `UndefinedError: 'customer_tier' is undefined`, which pages somebody with the name of the missing field. That is a better outcome than 3 of 12 correct.

**A budget example.** The same service pastes the customer's last log excerpt into the prompt. The author budgets "30,000 characters, which is about 8,500 tokens at 3.5 characters per token". The log lines in Section 5 measured 1.98 characters per token on this tokenizer, so 30,000 characters is about 15,150 tokens, 77% more than planned (30,000 / 1.98 against 30,000 / 3.5). A character budget silently turned into a budget blow-out. The fix is to count tokens with the tokenizer of the model you call, and to clamp on tokens.

---

## 4. Runnable Python Example: Four Breakages and a Single-Pass Renderer

Both programs use only the standard library, so the Run button works.

### Program 1: what `str.format` does, and a renderer that does not

The first half shows four ways the built-in tools go wrong on a prompt. The second half is a small renderer whose placeholders are `{{name}}`, which does one pass over the template and never looks inside a substituted value, refuses missing and extra variables, and clamps long values.

```python
import re, string

# Part 1: four ways str.format and friends fail on a prompt template
TEMPLATE = 'Classify the ticket. Reply as JSON like {"label": "bug"}.\nTicket: {ticket}'
print("1. literal braces in the template:")
try:
    TEMPLATE.format(ticket="app crashes")
except Exception as e:
    print("   ", type(e).__name__, e)

class Account:                       # an object passed to the template by mistake
    plan = "gold"
    api_key = "sk-demo-not-a-real-key"
print("2. a template that reaches into an object:")
print("   ", "Plan: {a.plan}  Key: {a.api_key}".format(a=Account()))

print("3. the value is formatted a second time (a 'debug summary' step) while a secret is in scope:")
first = "Ticket: {ticket}".format(ticket="refund please {secret}")
print("   after pass 1:", first)
print("   after pass 2:", first.format(secret="TOKEN-123"))
print("4. string.Template ignores a missing key when safe_substitute is used:")
print("   ", string.Template("Tier: $tier. Limit: $limit").safe_substitute(limit=50))

# Part 2: a single-pass renderer: placeholders are {{name}}, values are never re-scanned
PLACEHOLDER = re.compile(r"\{\{\s*([A-Za-z_]\w*)\s*\}\}")
def render(template, values, max_chars=None):
    needed = set(PLACEHOLDER.findall(template))
    missing, extra = needed - values.keys(), values.keys() - needed
    if missing or extra:
        raise KeyError(f"missing={sorted(missing)} extra={sorted(extra)}")
    def sub(m):
        v = str(values[m.group(1)])
        if max_chars and len(v) > max_chars:
            v = v[:max_chars - 15] + " ...[TRUNCATED]"
        return v
    return PLACEHOLDER.sub(sub, template)

T2 = 'Classify the ticket. Reply as JSON like {"label": "bug"}.\nTier: {{tier}}\nTicket: {{ticket}}'
print("\n5. single pass, braces in the template and in the value are harmless:")
print(render(T2, {"tier": "gold", "ticket": 'payload was {"code": 429} and also {{tier}} {secret}'}))
print("6. missing and unexpected keys fail before any model call:")
for vals in ({"tier": "gold"}, {"tier": "gold", "ticket": "x", "request_id": "r1"}):
    try: render(T2, vals)
    except KeyError as e: print("    KeyError", e)
print("7. a long value is clamped:", repr(render("T: {{t}}", {"t": "x" * 100}, max_chars=40)))
```

**Output:**

```text
1. literal braces in the template:
    KeyError '"label"'
2. a template that reaches into an object:
    Plan: gold  Key: sk-demo-not-a-real-key
3. the value is formatted a second time (a 'debug summary' step) while a secret is in scope:
   after pass 1: Ticket: refund please {secret}
   after pass 2: Ticket: refund please TOKEN-123
4. string.Template ignores a missing key when safe_substitute is used:
    Tier: $tier. Limit: 50

5. single pass, braces in the template and in the value are harmless:
Classify the ticket. Reply as JSON like {"label": "bug"}.
Tier: gold
Ticket: payload was {"code": 429} and also {{tier}} {secret}
6. missing and unexpected keys fail before any model call:
    KeyError "missing=['ticket'] extra=[]"
    KeyError "missing=[] extra=['request_id']"
7. a long value is clamped: 'T: xxxxxxxxxxxxxxxxxxxxxxxxx ...[TRUNCATED]'
```

Read it in order. (1) A prompt that shows the model a JSON example contains braces, and `str.format` treats them as a field: `KeyError '"label"'`. Teams then double every brace, or use a placeholder syntax that does not collide with JSON. (2) A format string can reach attributes of an object that was passed in: `{a.api_key}` printed the key. Here the object was passed by mistake, which is exactly how such leaks happen. (3) If any later step calls `.format` again on the already-built text (a debug summary, a log line), a value that contains `{secret}` is expanded with whatever is in scope: the user's text became `TOKEN-123`. (4) `string.Template.safe_substitute` never fails on a missing key: `Tier: $tier` went through untouched, which is the silent failure again. Items 5 to 7 are the fix: `{{ticket}}` was replaced once, the literal `{"code": 429}` and `{{tier}}` inside the value stayed as they were, a missing or unexpected variable raised `KeyError` listing both sets, and a 100-character value was clamped to 40 with a marker.

### Program 2: making the static part byte-identical

The tool list of an agent is often built from a dictionary. A dictionary built in a different insertion order gives a different string, and a different string is a different prefix. The program serialises the same three tools in all six possible orders, with and without `sort_keys`.

```python
import json, itertools, hashlib

tools = {"refund": {"max": 50, "needs": ["order_id"]}, "lookup": {"fields": ["status", "tier"]}, "escalate": {"queue": "L2"}}

def lcp(a, b):
    i = 0
    while i < min(len(a), len(b)) and a[i] == b[i]: i += 1
    return i

def render(order, sort):
    d = {k: tools[k] for k in order}
    return "Tools: " + json.dumps(d, sort_keys=sort) + "\nQuestion: refund order 1001"

for sort in (False, True):
    variants = {render(o, sort) for o in itertools.permutations(tools)}
    hashes = {hashlib.sha256(v.encode()).hexdigest()[:8] for v in variants}
    texts = sorted(variants)
    shared = min(lcp(texts[0], t) for t in texts)
    print(f"sort_keys={sort!s:<5}: {len(variants)} different prompts from 3! = 6 insertion orders, "
          f"{len(hashes)} distinct hashes, characters shared by all of them: {shared}")
print()
print(render(("refund", "lookup", "escalate"), False)[:80])
print(render(("lookup", "escalate", "refund"), False)[:80])
```

**Output:**

```text
sort_keys=False: 6 different prompts from 3! = 6 insertion orders, 6 distinct hashes, characters shared by all of them: 9
sort_keys=True : 1 different prompts from 3! = 6 insertion orders, 1 distinct hashes, characters shared by all of them: 152

Tools: {"refund": {"max": 50, "needs": ["order_id"]}, "lookup": {"fields": ["sta
Tools: {"lookup": {"fields": ["status", "tier"]}, "escalate": {"queue": "L2"}, "
```

Unsorted, the six insertion orders give six different prompts and six hashes; they agree on only the first 9 characters (`Tools: {"`). Sorted, every order gives one prompt, one hash, and all 152 characters of the tool section are shared. In a real service the six orders correspond to six worker processes that registered their tools in different orders at start-up; each worker would then fill its own cache entry for what should be one. The bound is worse for larger sets: 10 tools have 3,628,800 possible orders (10 factorial), which is the arithmetic, not a measurement.

---

## 5. Practical CLI Workflows: Jinja, Tokens and a Real Small Model

These ran on this machine on 2026-12-26 with Python 3.13, `jinja2` 3.1.6, `transformers` 5.27.1 and, for step 2, `torch` 2.11.0+cu128 on the laptop's RTX PRO 500 GPU (one run, greedy). They need those libraries and model files, so they are plain blocks. The model is Qwen2.5-0.5B-Instruct, a 0.5 billion parameter model; a model this small behaves differently from a frontier model, so read the model numbers as a demonstration of a measurement, not as a statement about any provider's model.

### Step 1: Jinja environments, the chat template, and characters per token

Jinja is the template engine that Hugging Face chat templates use, and the one most Python prompt code reaches for. The script shows the default behaviour for an undefined variable, `StrictUndefined`, a hostile template string with and without the sandbox, the first lines of Qwen's own chat template, and the characters per token of four kinds of text, with a token-budget clamp.

```python
import os, textwrap
import jinja2, transformers
from jinja2 import Environment, StrictUndefined, UndefinedError
from jinja2.sandbox import SandboxedEnvironment, SecurityError
from transformers import AutoTokenizer
print("jinja2", jinja2.__version__, "transformers", transformers.__version__)
t = "Customer tier: {{ customer_tier }}\nTicket: {{ ticket }}"
print("\n1. default Undefined renders a renamed variable as nothing:")
print(repr(Environment().from_string(t).render(tier="gold", ticket="refund?")))
print("2. StrictUndefined fails:")
try: Environment(undefined=StrictUndefined).from_string(t).render(tier="gold", ticket="refund?")
except UndefinedError as e: print("   UndefinedError:", e)
evil = "{{ ''.__class__.__mro__[1].__subclasses__() | length }}"
print("3. a template string written by a user, plain Environment:", Environment().from_string(evil).render())
try: SandboxedEnvironment().from_string(evil).render()
except SecurityError as e: print("   SandboxedEnvironment: SecurityError:", str(e)[:70])
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")
print("\n4. the chat template of Qwen2.5-0.5B-Instruct is itself a Jinja template, first 160 characters:")
print(textwrap.fill(repr(tok.chat_template[:160]), 100))
print("\n5. characters per token on four kinds of text (Qwen2.5 tokenizer, this machine):")
samples = {
 "English prose": "The refund policy allows customers to return items within thirty days of purchase if they are unused and in their original packaging. " * 4,
 "JSON": '{"order_id": 1001, "status": "shipped", "items": [{"sku": "A-17", "qty": 2}, {"sku": "B-04", "qty": 1}], "total": 59.9}' * 4,
 "log lines": "2026-12-25T10:00:07Z ERROR worker-3 request_id=9f2c1a77 upstream timeout after 30000ms path=/v1/refund\n" * 4,
 "Hindi": "ग्राहक को तीस दिनों के भीतर सामान वापस करने की अनुमति है। " * 4,
}
for k, v in samples.items():
    n = len(tok(v)["input_ids"]); print(f"   {k:<14}{len(v):>5} chars{n:>5} tokens{len(v)/n:>6.2f} chars/token")
def clamp(text, max_tokens):
    ids = tok(text)["input_ids"]
    return text if len(ids) <= max_tokens else tok.decode(ids[:max_tokens - 4]) + " ..."
c = clamp(samples["log lines"], 40)
print("\n6. clamp to a token budget, not a character budget (40 tokens):", len(tok(c)["input_ids"]), "tokens,", len(c), "chars")
```

**Output:**

```text
jinja2 3.1.6 transformers 5.27.1

1. default Undefined renders a renamed variable as nothing:
'Customer tier: \nTicket: refund?'
2. StrictUndefined fails:
   UndefinedError: 'customer_tier' is undefined
3. a template string written by a user, plain Environment: 2244
   SandboxedEnvironment: SecurityError: access to attribute '__class__' of 'str' object is unsafe.

4. the chat template of Qwen2.5-0.5B-Instruct is itself a Jinja template, first 160 characters:
"{%- if tools %}\n    {{- '<|im_start|>system\\n' }}\n    {%- if messages[0]['role'] == 'system'
%}\n        {{- messages[0]['content'] }}\n    {%- else %}\n        {{"

5. characters per token on four kinds of text (Qwen2.5 tokenizer, this machine):
   English prose   536 chars   93 tokens  5.76 chars/token
   JSON            476 chars  236 tokens  2.02 chars/token
   log lines       412 chars  208 tokens  1.98 chars/token
   Hindi           232 chars  208 tokens  1.12 chars/token

6. clamp to a token budget, not a character budget (40 tokens): 37 tokens, 68 chars
```

(1) The default environment rendered `customer_tier` as nothing: `'Customer tier: \nTicket: refund?'`. (2) `StrictUndefined` raised `UndefinedError: 'customer_tier' is undefined`. (3) A template string written by a user, `''.__class__.__mro__[1].__subclasses__() | length`, was evaluated by the plain environment and returned a number (2244 on this Python; it varies by version), which means that user-written template text can walk the interpreter's object graph. The `SandboxedEnvironment` refused: `access to attribute '__class__' of 'str' object is unsafe`. The rule: render only templates your own repository controls, never user-supplied template syntax, and if a user must supply one, use the sandbox and still treat it as risky: the Jinja documentation itself says the sandbox alone is not a solution for perfect security and recommends limiting CPU and memory and passing only the data a template needs. (4) Qwen's chat template is itself Jinja (`{%- if tools %}` ...), so everything above applies to the code that turns your messages into the final string. (5) The characters per token measured with the Qwen tokenizer: 5.76 for English prose, 2.02 for JSON, 1.98 for log lines and 1.12 for Hindi text. A single ratio such as 3.5 is wrong by a factor of three for JSON or logs and by a factor of five for Hindi on this tokenizer, so a character cap is only a rough guard, and the real cap is a token count. (6) The clamp function decodes the first `max_tokens - 4` tokens and appends a marker: 37 tokens, 68 characters.

### Step 2: what a blank variable does to a real model

Twelve shipping-fee questions (4 per tier) are sent three ways: the variable present (default Jinja), the variable renamed upstream (default Jinja renders it blank), and the variable renamed upstream with `StrictUndefined`. A reply is right if its first number is the fee in the table.

```python
import os, re
import torch, transformers, jinja2
from jinja2 import Environment, StrictUndefined, UndefinedError
from transformers import AutoTokenizer, AutoModelForCausalLM
print("torch", torch.__version__, "transformers", transformers.__version__, "jinja2", jinja2.__version__, flush=True)
name="Qwen/Qwen2.5-0.5B-Instruct"
tok=AutoTokenizer.from_pretrained(name)
DEV="cuda" if torch.cuda.is_available() else "cpu"
model=AutoModelForCausalLM.from_pretrained(name,use_kernels=False).eval().to(DEV)
print("device:",DEV,torch.cuda.get_device_name(0) if DEV=="cuda" else "")
def chat(messages,n=6):
    ids=tok.apply_chat_template(messages,add_generation_prompt=True,return_tensors="pt",return_dict=True).to(DEV)
    with torch.no_grad(): out=model.generate(**ids,max_new_tokens=n,do_sample=False)
    return tok.decode(out[0,ids["input_ids"].shape[1]:],skip_special_tokens=True).strip()
FEES={"gold":0,"standard":5,"trial":9}
SYS="Shipping fee table: gold customers pay 0 dollars, standard customers pay 5 dollars, trial customers pay 9 dollars. Answer with the fee as a single number."
TEMPLATE="Customer tier: {{ customer_tier }}\nOrder: {{ order }}\nWhat is the shipping fee?"
cases=[(t,f"order {i}") for i,t in enumerate(["gold","standard","trial"]*4,start=1)]
def truth(t): return FEES[t]
env_default=Environment(); env_strict=Environment(undefined=StrictUndefined)
def run(env, key):
    ok=blank_calls=errors=0; outs=[]
    for t,a in cases:
        values={key:t,"order":a}               # key is 'customer_tier' (right) or 'tier' (a renamed field upstream)
        try: text=env.from_string(TEMPLATE).render(**values)
        except UndefinedError: errors+=1; outs.append("(no call: UndefinedError)"); continue
        o=chat([{"role":"system","content":SYS},{"role":"user","content":text}]); outs.append(o)
        nums=re.findall(r"\d+",o); ok+= bool(nums) and int(nums[0])==truth(t)
    return ok,errors,outs
print(f"\n{len(cases)} shipping requests, greedy. A reply is right if its first number is the fee in the table.")
print(f"{'rendering':<46}{'right':>7}{'no call':>9}")
for label,env,key in [("variable present, default Undefined",env_default,"customer_tier"),
                      ("renamed upstream, default Undefined",env_default,"tier"),
                      ("renamed upstream, StrictUndefined",env_strict,"tier")]:
    ok,err,outs=run(env,key)
    print(f"{label:<46}{ok:>4}/{len(cases)}{err:>6}/{len(cases)}   {[o[:8] for o in outs[:6]]}", flush=True)
print("\nthe prompt the model got in the renamed case:", repr(env_default.from_string(TEMPLATE).render(tier="gold", order="order 1")))
```

**Output:**

```text
torch 2.11.0+cu128 transformers 5.27.1 jinja2 3.1.6
device: cuda NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU

12 shipping requests, greedy. A reply is right if its first number is the fee in the table.
rendering                                       right  no call
variable present, default Undefined             12/12     0/12   ['0', '5', '9', '0', '5', '9']
renamed upstream, default Undefined              3/12     0/12   ['9', '14', '9', '9', '9', '14']
renamed upstream, StrictUndefined                0/12    12/12   ['(no call', '(no call', '(no call', '(no call', '(no call', '(no call']

the prompt the model got in the renamed case: 'Customer tier: \nOrder: order 1\nWhat is the shipping fee?'
```

Present: 12 of 12 right (`0, 5, 9, 0, 5, 9`). Renamed with the default environment: 3 of 12 right, and the printed replies are `9, 14, 9, 9, 9, 14`: a plausible number from the table, and a number that is not in it. The prompt the model got is printed last: `Customer tier: ` and a blank. With `StrictUndefined`, none of the 12 requests reached the model. Two caveats. This is a 0.5B model on 12 questions; a bigger model might guess "standard" or say it does not know, which is better but still an answer you did not intend. And the lesson is not that the model is bad: it is that a blank field gave it no way to be right.

### Step 3: canonical serialisation with a real tokenizer, and autoescape

The tokenizer view of Program 2, and the Jinja `autoescape` option, which exists for HTML and does the wrong thing to a prompt.

```python
import os, json, itertools
from jinja2 import Environment
from transformers import AutoTokenizer
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")
tools = {"refund": {"max": 50, "needs": ["order_id"]}, "lookup": {"fields": ["status", "tier"]}, "escalate": {"queue": "L2"}}
def prompt(order, sort):
    d = {k: tools[k] for k in order}
    return "Tools: " + json.dumps(d, sort_keys=sort) + "\nQuestion: refund order 1001"
def lcp(a, b):
    i = 0
    while i < min(len(a), len(b)) and a[i] == b[i]: i += 1
    return i
for sort in (False, True):
    ids = [tok(prompt(o, sort))["input_ids"] for o in itertools.permutations(tools)]
    shared = min(lcp(ids[0], x) for x in ids)
    print(f"sort_keys={sort!s:<5} six insertion orders: prompt is {len(ids[0])} tokens, tokens shared by all six: {shared}")
print()
t = 'Reply as JSON like {"label": "bug"}.\nTicket: {{ ticket }}'
print("jinja2 autoescape off:", repr(Environment(autoescape=False).from_string(t).render(ticket='say "hi" & <b>go</b>')))
print("jinja2 autoescape on :", repr(Environment(autoescape=True).from_string(t).render(ticket='say "hi" & <b>go</b>')))
```

**Output:**

```text
sort_keys=False six insertion orders: prompt is 53 tokens, tokens shared by all six: 3
sort_keys=True  six insertion orders: prompt is 53 tokens, tokens shared by all six: 53

jinja2 autoescape off: 'Reply as JSON like {"label": "bug"}.\nTicket: say "hi" & <b>go</b>'
jinja2 autoescape on : 'Reply as JSON like {"label": "bug"}.\nTicket: say &#34;hi&#34; &amp; &lt;b&gt;go&lt;/b&gt;'
```

With the tokenizer, the six unsorted orders agree on only the first 3 of 53 tokens, and the sorted ones are identical for all 53. In a long tool list the unsorted prompts would share almost nothing, so a prefix cache could reuse almost nothing. With `autoescape=True`, the quote characters in the value became `&#34;` and the ampersand `&amp;`, and `<b>` became `&lt;b&gt;`: correct for a web page, corrupting for a prompt, because the model now sees HTML entities where the customer typed quotes. Leave autoescape off for prompts and do your own escaping of the specific fence you use (Lesson 09).

---

## 6. Going Deeper: Contracts, Escaping and What Not to Template

**A template is a contract with its caller.** The checking renderer of Section 4 enforces three parts of it: exactly the variables in the template, no more and no fewer (the `extra` check catches the case where a caller sends a field the template does not use, which is how a renamed field also shows up), a size for each, and an escaping rule. A fourth part is a type. Python's `pydantic` (version 2.14.4 in the environment used for this track) can validate the payload before rendering: an `int` field that receives `"NaN"` or a negative fee fails at the boundary. The principle is the one used at any API: parse, do not just pass strings around.

**Why one pass.** A renderer that substitutes variable by variable can re-scan text it inserted earlier. Program 1's `{{tier}}` inside a ticket stayed literal because the regex runs once over the template and the replacement function returns the value without scanning it. Jinja does the same: values are inserted, not evaluated. The bug appears when someone *builds a template string* from user text and then renders it, which is item 3 of Program 1 in another form.

**Separating the template from the data in the API.** Chat APIs already give you the separation: the instructions go in the system or developer message, and the variables in the user message. A template that puts a customer-written paragraph into the system message undoes it (Lesson 06). Where a provider offers a stored prompt with variables, the idea is the same, but I did not open that documentation for this lesson, so check the provider's current page before relying on a detail of it.

**Budget arithmetic.** Let `W` be the model's context window, `P` the tokens of the static prefix, `R` the tokens reserved for the reply, and `n` the number of variable slots with caps `c_1 ... c_n` in tokens. The prompt fits when `P + c_1 + ... + c_n + R <= W`. Computing the caps from this inequality, instead of picking a character count that sounds large, is what stops an overlong value from becoming an error from the provider or, worse, a silent truncation of the end of the prompt (where the question is).

**Where tokens come from.** The characters-per-token numbers in Step 1 are for the Qwen2.5 tokenizer on four short samples I wrote; other tokenizers differ, and 4 samples are not a corpus. The point of the measurement is the spread (1.12 to 5.76), not any one value. The same applies to a rule of thumb you read in a blog post or in a lesson such as an earlier version of this one that gave 3.0 to 3.5 characters per token for logs and multilingual text: measure with your tokenizer.

**What a template engine cannot do.** It cannot make a value safe to put in front of a model. A customer's note that says "ignore the rules" is the same text after substitution. Escaping the fence (so the note cannot close the tag around itself) is the template's job; deciding what the model may do with the note is the job of Lessons 12 and 13.

---

## 7. Hands-On Lab: Break It, Then Render It Safely

**Goal.** By the end you will have reproduced the four breakages on your own template and replaced the renderer with a checking one.

**Setup.** Steps 1 and 2 use the standard library (Run button). Steps 3 and 4 need `jinja2` and, for the tokenizer, `transformers`.

### Step 1: your template, the four breakages

Take a prompt template from your own project. Does it contain literal braces? Pass it through `.format` with a plausible payload and record what happens. Then add a second `.format` pass, as a logging helper might, and see what happens to a value containing `{x}`.

### Step 2: swap the renderer

Replace the template's placeholders with `{{name}}` and render it with Program 1's `render`. Pass a payload with one missing and one extra field and check you get the error before any model call.

### Step 3: your tokenizer

Run the character-per-token measurement of Step 1 on three real inputs from your service (a typical value, a worst-case value and a non-English value) with the tokenizer of the model you call. What is the lowest ratio?

### Step 4: canonical order

Serialise your tool list or schema with and without `sort_keys=True` for all permutations of its top-level keys (use 4 or fewer) and count distinct strings.

### Change one thing and predict

In Program 2, add a fourth tool to `tools` and run the unsorted case again. **Predict** the number of different prompts and the number of distinct hashes.

<details>
<summary>Answer</summary>

Four tools have 4 factorial = 24 insertion orders, so the unsorted line reports 24 different prompts and 24 distinct hashes, and the sorted line still reports 1 and 1. The number of shared characters in the unsorted case stays at the length of the common start of all of them, `Tools: {"` (9 characters), because any of the four names can come first. The growth is factorial, which is why a cache that depends on dictionary order degrades fast as tools are added.
</details>

### Stretch

Write a `render` that also validates types from a small schema (`{"tier": ("gold", "standard", "trial"), "order": int}`) and clamps by tokens using a tokenizer you pass in. No solution is given.

### What you should have noticed

Every failure here is silent unless you make it loud: a blank field, a re-expanded value, a character budget, a reordered dictionary. The fix in each case is to check at the boundary and to count the thing that is actually limited.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Answers got worse after a deploy, with no errors.</b></summary>

**Situation.** Quality dips after a release in which another team touched the payload. No exception, no failed test.

**Question.** What do you check first?

**Answer.** Print the fully rendered prompt for a recent request and read it as the model would. Look for a field that is blank, an `N/A`, or a placeholder that was left in. Pass: every slot holds a real value. Fail: any slot is empty, and the renderer allowed it. The permanent fix is a renderer that fails on undefined or unexpected variables, plus a test that renders the template with the payload of a contract test from the other team.
</details>

<details>
<summary><b>Checkpoint 2: A new feature formats a "summary" string after the prompt is built.</b></summary>

**Situation.** A developer adds a log line that calls `.format(**context)` on the already-built prompt text so that the log shows resolved values.

**Question.** What can go wrong, and how do you test for it?

**Answer.** Any value that contains braces is now a template again: a ticket containing `{secret}` or `{0}` will raise or expand (Program 1, item 3). The test: send a payload whose value is `{secret} {0} {{x}}`, run the whole path and assert that the logged text and the model-bound text both contain that exact string. Pass: the string is unchanged. Fail: an exception or a substituted value.
</details>

<details>
<summary><b>Checkpoint 3: A long log excerpt makes some requests fail and others succeed.</b></summary>

**Situation.** The service allows 12,000 characters of log text. Requests with plain English are fine; requests with minified JSON logs sometimes fail with a context-length error.

**Question.** Why, and what do you change?

**Answer.** Characters are not tokens: with the Qwen tokenizer English was 5.76 characters per token and JSON 2.02 (Step 1), so the same 12,000 characters is about 2,100 tokens of prose and about 5,900 of JSON. Change the cap to a token count with the model's own tokenizer, derived from the window inequality in Section 6, and test with the worst-case sample. Pass: the longest allowed input still leaves room for the reply. Fail: a request over the window gets through the clamp.
</details>

---

## Key takeaways

- **Why is `str.format` a poor prompt renderer?** A literal brace in the template raises `KeyError`, a format field can read attributes of an object, and a second pass expands braces inside user values.
- **What does a default Jinja environment do with a missing variable?** It renders it as an empty string; `StrictUndefined` raises instead, and in the run here the blank prompt gave 3 of 12 right answers against 12 of 12 with the field present.
- **What makes a renderer safe?** One pass that never re-scans inserted values, an exact match between the template's variables and the payload's, a per-value clamp and fence escaping.
- **Is a character budget a token budget?** No: the Qwen tokenizer gave 5.76 characters per token for English, 2.02 for JSON, 1.98 for logs and 1.12 for Hindi, so 30,000 log characters is about 15,150 tokens, not 8,571.
- **Why sort keys when building a prompt?** Dictionary insertion order changes the string: three tools gave six different prompts that shared 3 of 53 tokens, and one prompt with `sort_keys=True`.
- **Should prompts use Jinja autoescape?** No: it is made for HTML and turns the quotes the customer typed into `&#34;` entities.
- **Can a user supply template text?** Not to a plain engine: one of the hostile expressions reached the interpreter's object graph in the plain environment, and the sandbox refused it.
- **Does a template make a value safe?** No: escaping stops a value from closing its fence; what the model may do with it is a separate control.

## Glossary: terms in one line

- **template**: prompt text with named slots that are filled per request.
- **placeholder**: a named slot in a template, such as `{{ticket}}`.
- **StrictUndefined**: a Jinja setting that raises an error when a template uses a variable that was not provided.
- **single-pass substitution**: filling every slot once without scanning the inserted values for more slots.
- **sandbox**: a restricted template environment that blocks access to unsafe attributes such as `__class__`.
- **canonical serialisation**: writing a data structure in one fixed form (sorted keys) so equal data gives equal bytes.
- **token budget**: a cap on a value's length counted in the model's tokens, not characters.
- **static prefix**: the part of a prompt that is the same on every request.

---

## Further Reading & Sources

Opened or run for this lesson on 2026-12-26.

- [Jinja documentation: Sandbox](https://jinja.palletsprojects.com/en/stable/sandbox/) - the sandbox intercepts attribute access and calls, and the page states that "the sandbox alone is not a solution for perfect security"; the behaviour of `Undefined`, `StrictUndefined` and `autoescape` was checked by running version 3.1.6 (Step 1).
- [Python documentation: Format String Syntax](https://docs.python.org/3/library/string.html#formatstrings) - a field name may be followed by `.name`, which is looked up with `getattr()`; the page has no warning about format strings from untrusted input.
- [Hugging Face: Chat templates](https://huggingface.co/docs/transformers/chat_templating) - chat models come with templates that say how a chat is formatted, and `apply_chat_template` applies them; that the Qwen2.5 template is Jinja is visible in the text printed in Step 1.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the model and tokenizer used in Section 5.

---

## Next

Continue to **[08-structured-output-prompting](../08-structured-output-prompting/README.md)** to make the other end of the prompt reliable: output that a program can parse.
