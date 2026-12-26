# Structured Output Prompting

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Structured Output:**
> **Do not ask a model politely for JSON and hope: make the shape impossible to get wrong where you can (constrained decoding), and check everything else in code (completeness, parse, schema, business rules) with a bounded number of repairs.** A prompt can only lower the chance of a bad format; a grammar applied to the next-token choices can remove it; and a schema can never say that an approval above the limit is wrong, so a few lines of your own code must.

---

After this lesson you can say what constrained decoding does to the model's next-token scores and run it yourself on a real 0.5B model, read a measurement of prompt-only against constrained output on 30 reviews (including a weak prompt, where the difference is 0 of 30 against 30 of 30), explain why a truncated answer defeats both, write the four-layer check (complete, parses, fits the schema, obeys your rules) with a bounded repair loop, and say what the one study of format restrictions I read found about reasoning, plus one measurement here on field order. The OpenAI structured-outputs facts are from its documentation page opened on 2026-12-26; no paid or keyed API was called.

## 1. The question this lesson answers

Software downstream of a model wants a value, not a paragraph: `{"decision": "ESCALATE", "amount": 750}` that it can parse and act on. A model produces text one token at a time, and nothing in a plain prompt stops it from writing a markdown fence, a trailing comma, a friendly sentence first, or stopping halfway. What are the layers of defence, what does each one guarantee, and what does each one cost?

---

## 2. Visual Mental Models

### Four checks between the model and your code

```mermaid
flowchart TD
    A["Model output text"] --> B{"Finished normally?"}
    B -- no --> X["Do not parse: retry with a larger limit, or fail"]
    B -- yes --> C{"Parses as JSON?"}
    C -- no --> R["Repair: send the error back, at most N times"]
    C -- yes --> D{"Fits the schema and your rules?"}
    D -- no --> R
    D -- yes --> E["Use it"]
```

The first check is the one that is forgotten. An answer cut at the token limit is not valid JSON and no grammar can fix it, because the grammar controls which token comes next, not whether the model got to finish. The last check is the one a schema cannot do: "APPROVE is not allowed above 50 dollars" relates two fields.

### What constrained decoding changes in one step

```mermaid
flowchart TD
    L["Model scores every token in the vocabulary"] --> M["Grammar state: which tokens may come next?"]
    M --> N["Add minus infinity to every other token's score"]
    N --> O["Pick the best allowed token, move the grammar state"]
```

At each position the generator asks a small state machine which tokens would keep the text a valid prefix of the target language. Everything else gets a score of minus infinity before the choice is made. Because the model's own probabilities still decide among the allowed tokens, the content still comes from the model; only the form is forced. This is the idea in the Outlines paper (Willard and Louf, 2023): treat generation as movement between states of a finite-state machine and index the vocabulary so the allowed set is cheap to find.

---

## 3. Worked Example: What a Wrong-Token Rate Does to a Pipeline

> [!NOTE]
> **A constructed scenario, not a real incident.** The model below is a toy: it writes the 9 tokens of `{"label": "bug", "score": 4}` one by one, and at each position it has a fixed chance `eps` of emitting a wrong token (a markdown fence, a stray comma, a sentence) instead. The rates are made up; the arithmetic is exact.

**Setup.** Each position is right with probability `1 - eps`, independent of the others, so a whole answer is valid with probability `(1 - eps) ** 9`. With `eps = 0.005` that is 95.6%, with 0.02 it is 83.4%, with 0.05 it is 63.0% and with 0.10 it is 38.7%. A caller that retries until the output is valid makes `1 / p` calls per valid answer: 1.05, 1.20, 1.59 and 2.57 respectively.

**What this means for a service.** At 1 million requests a day, a 5% per-token slip rate means 370,000 invalid answers a day and 590,000 extra model calls (1.59 calls each on average, minus the 1 million you wanted). A retry loop hides the failure rate in your bill and in your tail latency: the 37% that fail once wait for a second call, and 14% (0.37 squared) wait for a third. A mask removes the first cause entirely: the simulation below gives 100.0% valid at every `eps`, because the wrong tokens are no longer allowed, and exactly 1.00 calls per answer.

**What the mask does not fix.** It fixes form, not content (the label can still be wrong), not truncation (the 9 tokens must fit under the limit), and not a rule that couples two fields. Those are the other three checks of Section 2.

---

## 4. Runnable Python Example: A Masked Toy Model and a Four-Layer Checker

Both programs use only the standard library, so the Run button works.

### Program 1: the toy model with and without a mask

The program samples 20,000 answers per row from the toy model of the worked example, with and without the mask, and compares the measured valid share with the closed form.

```python
import random, json

# A TOY next-token model for the string {"label": "bug", "score": 4}. At every position it emits the right token
# with probability 1 - eps and a wrong one (a markdown fence, a trailing comma, prose) otherwise. The numbers are made up.
TARGET = ['{', '"label"', ':', '"bug"', ',', '"score"', ':', '4', '}']
WRONG  = ['```json', ',,', 'Sure!', "'", '<br>']
def sample(rng, eps, mask):
    out = []
    for tok in TARGET:
        if not mask and rng.random() < eps:
            out.append(rng.choice(WRONG))       # unconstrained: a wrong token can be sampled
        else:
            out.append(tok)                     # masked: the grammar allows only the right token here
    return " ".join(out)

def valid(text):
    try: d = json.loads(text.replace(" : ", ": ").replace(" , ", ", ").replace("{ ", "{").replace(" }", "}")); return d == {"label": "bug", "score": 4}
    except Exception: return False

N = 20000
print(f"toy model, {len(TARGET)} tokens per answer, {N} answers per row")
print(f"{'wrong-token rate per position':<32}{'valid, prompt only':>20}{'valid, masked':>15}{'calls per valid answer':>25}")
for eps in (0.005, 0.02, 0.05, 0.10):
    rng = random.Random(0)
    ok_free = sum(valid(sample(rng, eps, False)) for _ in range(N))
    ok_mask = sum(valid(sample(rng, eps, True)) for _ in range(N))
    p = ok_free / N
    print(f"{eps:<32.3f}{100 * p:>19.1f}%{100 * ok_mask / N:>14.1f}%{1 / p:>25.2f}")
print("\nclosed form: (1 - eps) ** 9 ->", ", ".join(f"{(1 - e) ** 9:.4f}" for e in (0.005, 0.02, 0.05, 0.10)))
```

**Output:**

```text
toy model, 9 tokens per answer, 20000 answers per row
wrong-token rate per position     valid, prompt only  valid, masked   calls per valid answer
0.005                                          95.7%         100.0%                     1.05
0.020                                          83.4%         100.0%                     1.20
0.050                                          63.0%         100.0%                     1.59
0.100                                          39.0%         100.0%                     2.57

closed form: (1 - eps) ** 9 -> 0.9559, 0.8337, 0.6302, 0.3874
```

The measured valid share without a mask follows `(1 - eps) ** 9` to within sampling noise (95.7% against 95.59%, 83.4% against 83.37%, 63.0% against 63.02%, 39.0% against 38.74%), and the masked column is 100.0% in every row. The last column shows the retry cost: 2.57 model calls per valid answer when 1 token in 10 is wrong.

### Program 2: complete, parses, fits, obeys

The checker has the four layers. It takes the text and the `finish_reason` the API returned, refuses to parse an incomplete output, parses, checks a small schema (required keys, no extra keys, allowed values, types) and then a cross-field rule. A bounded repair loop sends the problem list back to a toy model at most twice.

```python
import json

SCHEMA = {"decision": ("APPROVE", "ESCALATE"), "amount": int, "reason": str}      # a tiny schema: allowed values or a type
def check(text, finish_reason="stop"):
    """Return (parsed, problems). Three layers: was the output complete, does it parse, does it fit the schema and the business rules."""
    if finish_reason != "stop":
        return None, [f"output not complete (finish_reason={finish_reason!r}): do not parse"]
    try: d = json.loads(text)
    except json.JSONDecodeError as e: return None, [f"not JSON: {e.msg} at char {e.pos}"]
    if not isinstance(d, dict): return None, ["top level must be an object"]
    problems = [f"missing key {k!r}" for k in SCHEMA if k not in d] + [f"unexpected key {k!r}" for k in d if k not in SCHEMA]
    for k, rule in SCHEMA.items():
        if k in d:
            if isinstance(rule, tuple) and d[k] not in rule: problems.append(f"{k}={d[k]!r} not one of {rule}")
            if isinstance(rule, type) and (not isinstance(d[k], rule) or isinstance(d[k], bool)): problems.append(f"{k} must be {rule.__name__}")
    if not problems and d["decision"] == "APPROVE" and d["amount"] > 50:                # a rule the schema cannot express
        problems.append("cross-field rule: APPROVE is not allowed above 50 dollars")
    return d, problems

cases = [
 ("valid", '{"decision": "ESCALATE", "amount": 120, "reason": "over the limit"}', "stop"),
 ("fenced in markdown", '```json\n{"decision": "ESCALATE", "amount": 120, "reason": "x"}\n```', "stop"),
 ("trailing comma", '{"decision": "ESCALATE", "amount": 120, "reason": "x",}', "stop"),
 ("wrong value", '{"decision": "MAYBE", "amount": 120, "reason": "x"}', "stop"),
 ("extra key", '{"decision": "ESCALATE", "amount": 120, "reason": "x", "confidence": 0.9}', "stop"),
 ("schema-valid, rule broken", '{"decision": "APPROVE", "amount": 750, "reason": "VIP"}', "stop"),
 ("cut at the token limit", '{"decision": "ESCALATE", "amount": 12', "length"),
]
for name, text, fr in cases:
    d, p = check(text, fr)
    print(f"{name:<26}{'PASS' if not p else 'FAIL'}   {'; '.join(p)}")

# Bounded repair: send the problems back at most MAX_REPAIRS times. The 'model' is a TOY that fixes what it is told about.
MAX_REPAIRS = 2
def toy_model(prompt_problems):
    if not prompt_problems: return '{"decision": "APPROVE", "amount": 750, "reason": "VIP"}'
    if any("cross-field" in p for p in prompt_problems): return '{"decision": "ESCALATE", "amount": 750, "reason": "above the limit"}'
    return '{"decision": "ESCALATE", "amount": 750, "reason": "x"}'
problems, calls = [], 0
for attempt in range(1 + MAX_REPAIRS):
    calls += 1; d, problems = check(toy_model(problems))
    print(f"attempt {attempt + 1}: {'PASS' if not problems else 'FAIL ' + '; '.join(problems)}")
    if not problems: break
print("model calls used:", calls, "(bounded by", 1 + MAX_REPAIRS, ")")
```

**Output:**

```text
valid                     PASS
fenced in markdown        FAIL   not JSON: Expecting value at char 0
trailing comma            FAIL   not JSON: Illegal trailing comma before end of object at char 53
wrong value               FAIL   decision='MAYBE' not one of ('APPROVE', 'ESCALATE')
extra key                 FAIL   unexpected key 'confidence'
schema-valid, rule broken FAIL   cross-field rule: APPROVE is not allowed above 50 dollars
cut at the token limit    FAIL   output not complete (finish_reason='length'): do not parse
attempt 1: FAIL cross-field rule: APPROVE is not allowed above 50 dollars
attempt 2: PASS
model calls used: 2 (bounded by 3 )
```

The seven cases show which layer catches what. A markdown fence and a trailing comma fail at parsing, with the character position in the message. A value outside the allowed list and an extra key fail at the schema. `APPROVE` with an amount of 750 passes the schema (both fields are valid) and fails only the cross-field rule, which is the check no schema language is expected to hold. The truncated answer is rejected before parsing because `finish_reason` was `length`. The repair loop used 2 of a maximum of 3 calls: the toy model approved 750, the feedback named the broken rule, and the second attempt was valid. The loop is bounded on purpose: an unbounded loop turns a systematic failure into an unbounded bill.

---

## 5. Practical CLI Workflows: Real Constrained Decoding on a Small Model

These ran on this machine on 2026-12-26 with Python 3.13, `torch` 2.11.0+cu128 on the laptop's RTX PRO 500 GPU and `transformers` 5.27.1 (one run each, greedy decoding). They need those libraries and the model, so they are plain blocks. The model is Qwen2.5-0.5B-Instruct, 0.5 billion parameters; a model this small behaves differently from a frontier model. The task is sentiment of a one-line product review (30 reviews written for this lesson, 10 positive, 10 negative, 10 neutral), with a schema of two keys: `sentiment` (positive, negative or neutral) and `score` (an integer 1 to 5).

### Step 1: prompt only against constrained decoding

"Valid" means: it parses, has exactly the two keys, and the values are allowed. The constrained runs use a `LogitsProcessor` that allows only tokens that keep the generated text a prefix of one of the 15 valid strings (3 sentiments times 5 scores); that is a finite language, so the state machine is just "which of the 15 strings still match", and a real grammar library does the same job for any JSON schema. Six rows are compared, each with and without the mask: a clear prompt with a 40-token limit, a weak prompt (`Classify the sentiment of the review. Return JSON.`) with a 40-token limit, and the clear prompt with a 12-token limit.

```python
import os, re, json, random, time, itertools
import torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM, LogitsProcessor, LogitsProcessorList
torch.set_num_threads(2)
print("torch", torch.__version__, "transformers", transformers.__version__, flush=True)
name="Qwen/Qwen2.5-0.5B-Instruct"
tok=AutoTokenizer.from_pretrained(name); DEV="cuda" if torch.cuda.is_available() else "cpu"
model=AutoModelForCausalLM.from_pretrained(name,use_kernels=False).eval().to(DEV)
print("device:",DEV,torch.cuda.get_device_name(0) if DEV=="cuda" else "")
EOS=tok.convert_tokens_to_ids("<|im_end|>")

reviews=[("Absolutely love it, works perfectly and arrived early.","positive"),("The battery died after two days. Waste of money.","negative"),
("It is a phone case. It fits the phone.","neutral"),("Fantastic sound, I use them every day.","positive"),("Broke on the first use and support never replied.","negative"),
("Does what it says, nothing more, nothing less.","neutral"),("Best purchase I made this year.","positive"),("Terrible quality, the zip came off in a week.","negative"),
("Average product. Not bad, not great.","neutral"),("Great value and very comfortable to wear.","positive"),("Screen cracked within a month, very disappointed.","negative"),
("Arrived on Tuesday in a brown box.","neutral"),("So happy with this, my kids adore it.","positive"),("Awful smell and the colour faded at once.","negative"),
("It works. I have no strong feelings about it.","neutral"),("Superb build quality, highly recommended.","positive"),("Do not buy, it stopped charging immediately.","negative"),
("Standard size, standard price, standard performance.","neutral"),("Delighted! Exactly as described and so easy to set up.","positive"),("Rude packaging, missing parts, and a refund took weeks.","negative"),
("The box contains the unit and a manual.","neutral"),("Five stars, I would buy it again tomorrow.","positive"),("Cheap plastic that snapped in my hand.","negative"),
("It is okay for the price.","neutral"),("Brilliant little gadget, it makes mornings easier.","positive"),("Slow, noisy and unreliable.","negative"),
("I bought it for my office desk.","neutral"),("Excellent customer service and a lovely product.","positive"),("Useless. It never connected once.","negative"),("Neither good nor bad, it is just there.","neutral")]
SYS='Classify the sentiment of the review. Reply with JSON only, with the keys "sentiment" (positive, negative or neutral) and "score" (an integer from 1 to 5).'
SYS_WEAK="Classify the sentiment of the review. Return JSON."
def msgs(r, weak=False): return [{"role":"system","content":SYS_WEAK if weak else SYS},{"role":"user","content":"Review: "+r}]
VALID=[f'{{"sentiment": "{s}", "score": {n}}}' for s in ("positive","negative","neutral") for n in range(1,6)]
strs=[tok.decode([i]) for i in range(len(tok))]
by_char={}
for i,s in enumerate(strs):
    if s and i!=EOS and not s.startswith("<|"): by_char.setdefault(s[0],[]).append(i)

class Grammar(LogitsProcessor):
    def __init__(self, plen): self.plen=plen
    def __call__(self, input_ids, scores):
        s=tok.decode(input_ids[0,self.plen:],skip_special_tokens=True)
        allowed=set()
        if s in VALID: allowed.add(EOS)
        for v in VALID:
            if v.startswith(s) and len(v)>len(s):
                for i in by_char.get(v[len(s)],[]):
                    if v.startswith(s+strs[i]): allowed.add(i)
        mask=torch.full_like(scores,float("-inf")); mask[0,list(allowed)]=0
        return scores+mask

def gen(r, constrained, n=40, weak=False):
    ids=tok.apply_chat_template(msgs(r,weak),add_generation_prompt=True,return_tensors="pt",return_dict=True).to(DEV)
    plen=ids["input_ids"].shape[1]
    kw=dict(max_new_tokens=n,do_sample=False)
    if constrained: kw["logits_processor"]=LogitsProcessorList([Grammar(plen)])
    with torch.no_grad(): out=model.generate(**ids,**kw)
    return tok.decode(out[0,plen:],skip_special_tokens=True).strip()

def check(o):
    try: d=json.loads(o)
    except Exception: return "not JSON", None
    if not isinstance(d,dict) or set(d)!={"sentiment","score"}: return "wrong keys", d
    if d["sentiment"] not in ("positive","negative","neutral") or not isinstance(d["score"],int) or not 1<=d["score"]<=5: return "wrong value", d
    return "valid", d
print(f"\nD1: {len(reviews)} reviews, greedy. 'valid' = parses, exactly the two keys, allowed values")
print(f"{'mode':<34}{'valid':>7}{'label right':>13}{'time':>7}", flush=True)
shown={}
for label,cons,n,weak in [("prompt only, 40 tokens",False,40,False),("constrained decoding, 40 tokens",True,40,False),("weak prompt, prompt only",False,40,True),("weak prompt, constrained",True,40,True),("prompt only, 12 tokens",False,12,False),("constrained decoding, 12 tokens",True,12,False)]:
    t=time.time(); cnt={}; right=0; ex=[]
    for r,gold in reviews:
        o=gen(r,cons,n,weak); st,d=check(o); cnt[st]=cnt.get(st,0)+1
        if st=="valid": right+= d["sentiment"]==gold
        if st!="valid" and len(ex)<2: ex.append(o)
    v=cnt.get("valid",0)
    print(f"{label:<34}{v:>4}/{len(reviews)}{right:>10}/{v if v else 0:<2}{time.time()-t:>6.0f}s  {dict(cnt)}", flush=True)
    for o in ex: print("     failing output:", repr(o[:90]), flush=True)
    shown[label]=o
print("last output of the constrained 40-token run:", repr(gen(reviews[0][0],True,40)))

# D2: does the order of the fields matter? free generation, answer read from the JSON text
rng=random.Random(3); probs=[(rng.randint(12,49),rng.randint(12,49)) for _ in range(30)]
def d2(order):
    keys='{"steps": "<short working>", "answer": <integer>}' if order=="steps first" else '{"answer": <integer>, "steps": "<short working>"}'
    sysm=f"Multiply the two numbers. Reply with JSON only, in exactly this shape: {keys}"
    ok=valid=0
    for a,b in probs:
        ids=tok.apply_chat_template([{"role":"system","content":sysm},{"role":"user","content":f"{a} times {b}"}],add_generation_prompt=True,return_tensors="pt",return_dict=True).to(DEV)
        with torch.no_grad(): out=model.generate(**ids,max_new_tokens=120,do_sample=False)
        o=tok.decode(out[0,ids["input_ids"].shape[1]:],skip_special_tokens=True)
        m=re.search(r'"answer":\s*(-?\d+)',o)
        if m: valid+=1; ok+= int(m.group(1))==a*b
    print(f"{order:<12} answer field found {valid}/{len(probs)}, correct {ok}/{len(probs)}",flush=True)
print("\nD2: 30 two-digit products, JSON with a working field and an answer field, greedy, up to 120 tokens")
d2("steps first"); d2("answer first")
```

**Output:**

```text
torch 2.11.0+cu128 transformers 5.27.1







device: cuda NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU

D1: 30 reviews, greedy. 'valid' = parses, exactly the two keys, allowed values
mode                                valid  label right   time
prompt only, 40 tokens              30/30        30/30    25s  {'valid': 30}
constrained decoding, 40 tokens     30/30        30/30    25s  {'valid': 30}
weak prompt, prompt only             0/30         0/0     10s  {'wrong keys': 30}
     failing output: '{"sentiment": "positive"}'
     failing output: '{"sentiment": "negative"}'
weak prompt, constrained            30/30        28/30    19s  {'valid': 30}
prompt only, 12 tokens               0/30         0/0     13s  {'not JSON': 30}
     failing output: '{"sentiment": "positive", "score": 4'
     failing output: '{"sentiment": "negative", "score": 3'
constrained decoding, 12 tokens      0/30         0/0     19s  {'not JSON': 30}
     failing output: '{"sentiment": "positive", "score": 4'
     failing output: '{"sentiment": "negative", "score": 3'
last output of the constrained 40-token run: '{"sentiment": "positive", "score": 4}'

D2: 30 two-digit products, JSON with a working field and an answer field, greedy, up to 120 tokens
steps first  answer field found 30/30, correct 28/30
answer first answer field found 30/30, correct 24/30
```

Read the rows in order. With a clear prompt the 0.5B model needed no help: 30 of 30 valid and 30 of 30 labels right, with or without the mask (25 seconds each on this GPU; the constrained run is not slower by a visible amount here, but it calls a Python function at each step that looks candidate tokens up by their first character, and a real library does that more cleverly). That is a legitimate result and a reason not to oversell grammars: for an easy task and a model that follows instructions, a good prompt may already be enough. The weak prompt is where the difference shows: with `Return JSON` and no key names the model wrote `{"sentiment": "positive"}`, valid JSON that lacks the `score` key, and 0 of 30 passed the schema. The same weak prompt under the mask gave 30 of 30 valid and 28 of 30 labels right: the form was forced, the model chose the values. And the 12-token limit rows show the third lesson: `{"sentiment": "positive", "score": 4` is cut before the closing brace, so 0 of 30 parse, with or without the mask. The grammar allowed only legal tokens; it could not make the model finish. Check the finish reason before you parse.

### Step 2: watching the mask work, token by token

The next script runs the weak prompt on one review and prints, at each step, the text so far, the token the model would have picked with no mask, how many tokens the grammar allows, and the token chosen.

```python
import os
import torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM
name="Qwen/Qwen2.5-0.5B-Instruct"
tok=AutoTokenizer.from_pretrained(name)
DEV="cuda" if torch.cuda.is_available() else "cpu"
model=AutoModelForCausalLM.from_pretrained(name,use_kernels=False).eval().to(DEV)
EOS=tok.convert_tokens_to_ids("<|im_end|>")
VALID=[f'{{"sentiment": "{s}", "score": {n}}}' for s in ("positive","negative","neutral") for n in range(1,6)]
print(len(VALID), "valid outputs, for example:", VALID[0], "|", VALID[-1])
strs=[tok.decode([i]) for i in range(len(tok))]
SYS='Classify the sentiment of the review. Return JSON.'          # the weak prompt of the previous script
ids=tok.apply_chat_template([{"role":"system","content":SYS},{"role":"user","content":"Review: Terrible quality, the zip came off in a week."}],add_generation_prompt=True,return_tensors="pt",return_dict=True).to(DEV)["input_ids"]
plen=ids.shape[1]; text=""
print(f"{'step':<5}{'text so far':<40}{'model prefers':<22}{'allowed':>8}  chosen")
for step in range(16):
    with torch.no_grad(): logits=model(ids).logits[0,-1]
    pref=tok.decode([int(logits.argmax())])
    allowed=[i for i,s in enumerate(strs) if s and not s.startswith("<|") and any(v.startswith(text+s) and len(v)>len(text) for v in VALID)]
    if text in VALID: allowed.append(EOS)
    best=max(allowed,key=lambda i: float(logits[i]))
    print(f"{step:<5}{text!r:<40}{pref!r:<22}{len(allowed):>8}  {strs[best]!r}")
    if best==EOS: break
    text+=strs[best]; ids=torch.cat([ids,torch.tensor([[best]],device=DEV)],dim=1)
print("final:", text, "| valid:", text in VALID)
```

**Output:**

```text
15 valid outputs, for example: {"sentiment": "positive", "score": 1} | {"sentiment": "neutral", "score": 5}
step text so far                             model prefers          allowed  chosen
0    ''                                      '{"'                         2  '{"'
1    '{"'                                    'sent'                       4  'sent'
2    '{"sent'                                'iment'                      5  'iment'
3    '{"sentiment'                           '":'                         2  '":'
4    '{"sentiment":'                         ' "'                         2  ' "'
5    '{"sentiment": "'                       'negative'                  10  'negative'
6    '{"sentiment": "negative'               '"}'                         2  '",'
7    '{"sentiment": "negative",'             ' "'                         2  ' "'
8    '{"sentiment": "negative", "'           'reason'                     3  'score'
9    '{"sentiment": "negative", "score'      '":'                         2  '":'
10   '{"sentiment": "negative", "score":'    ' '                          1  ' '
11   '{"sentiment": "negative", "score": '   '1'                          5  '1'
12   '{"sentiment": "negative", "score": 1'  '}'                          1  '}'
13   '{"sentiment": "negative", "score": 1}' '<|im_end|>'                 1  '<|im_end|>'
final: {"sentiment": "negative", "score": 1} | valid: True
```

At step 0 only 2 tokens are allowed out of a vocabulary of about 151,000 (the one that opens the object, with and without the quote), at step 10 exactly one. The two interesting rows are 6 and 8. At step 6 the model's own preference was `"}`, closing the object right after the sentiment, which is the `{"sentiment": "positive"}` output the unconstrained weak-prompt run produced 30 times. The grammar knows that a valid output needs a score, so that token is not allowed, and the best allowed token is `",`. At step 8 the model preferred a key called `reason`; the allowed set had 3 tokens and the best of them was `score`. The model's probabilities still chose the sentiment (`negative`, step 5, from 10 allowed tokens) and the score (`1`, step 11, from 5); the mask took away its freedom over the form. Note too that `score: 1` for a review that says terrible quality is the model's choice, not the grammar's.

### Step 3: does the order of the fields matter?

A model writes left to right, so a field written first cannot depend on a field written after it. If the answer comes before the working, the answer is a guess that the working then explains. The script asks the same 30 two-digit multiplications in two JSON shapes, `{"steps": ..., "answer": ...}` and `{"answer": ..., "steps": ...}`, free generation, up to 120 tokens, and reads the `answer` field.

The numbers printed by the last two lines of the Step 1 output are this experiment (the script is the last block of the Step 1 program). With the working first the model got 28 of 30 right, with the answer first 24 of 30; the answer field was found in 30 of 30 outputs in both. That is 4 questions of 30 on one small model: suggestive, in the direction the left-to-right argument predicts, and not proof. It is cheap to test on your own task, and it costs nothing to put the reasoning field first in the schema.

### Step 4: what a provider's structured-output feature promises

I opened OpenAI's structured outputs guide on 2026-12-26 and did not call the API. The page says the feature "constrains completed, non-refusal model output to your supplied JSON Schema". The setup it describes sets `strict` to `true` inside `text.format`, alongside a `name` and the `schema` (plus a type field; see the page for the exact request). Every example lists all fields in `required` and sets `additionalProperties` to `false` on each object. It also says three things that match this lesson's layers: the first request with any new schema has extra latency and later ones that reuse the schema do not; a refusal is flagged separately and may not follow your schema, so check for it before parsing; and a response can be incomplete, for example when a maximum token limit is reached, which the page's TypeScript example detects by checking the response `status` for `incomplete` and `incomplete_details` for the reason `max_output_tokens`. The page lists supported-schema limits in a section I did not read in full, so I do not state them here. Other providers and open-source servers offer similar features under their own names and limits; read the current page of the one you use.

### Step 5: one definition for the schema and the checker

Writing the schema twice (once for the provider, once for your validator) invites drift. In Python, `pydantic` can produce the JSON Schema from the same class that validates the answer, and a validator on the class holds the rule that a schema cannot.

```python
import json, pydantic
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator
print("pydantic", pydantic.__version__)

class Review(BaseModel):
    model_config = ConfigDict(extra="forbid")                  # extra keys are an error, like additionalProperties: false
    sentiment: Literal["positive", "negative", "neutral"]
    score: int = Field(ge=1, le=5, strict=True)
    @model_validator(mode="after")
    def agree(self):                                           # a rule that couples two fields: the schema cannot say it
        if self.sentiment == "negative" and self.score > 3: raise ValueError("a negative review cannot score above 3")
        return self

print(json.dumps(Review.model_json_schema(), indent=1))
for text in ('{"sentiment": "positive", "score": 4}', '{"sentiment": "positive"}', '{"sentiment": "mixed", "score": 4}',
             '{"sentiment": "positive", "score": "4"}', '{"sentiment": "positive", "score": 4, "why": "x"}', '{"sentiment": "negative", "score": 5}'):
    try: Review.model_validate_json(text); print("PASS ", text)
    except ValidationError as e: print("FAIL ", text, "->", "; ".join(f"{'.'.join(map(str, x['loc'])) or 'value'}: {x['msg']}" for x in e.errors()))
```

**Output:**

```text
pydantic 2.14.4
{
 "additionalProperties": false,
 "properties": {
  "sentiment": {
   "enum": [
    "positive",
    "negative",
    "neutral"
   ],
   "title": "Sentiment",
   "type": "string"
  },
  "score": {
   "maximum": 5,
   "minimum": 1,
   "title": "Score",
   "type": "integer"
  }
 },
 "required": [
  "sentiment",
  "score"
 ],
 "title": "Review",
 "type": "object"
}
PASS  {"sentiment": "positive", "score": 4}
FAIL  {"sentiment": "positive"} -> score: Field required
FAIL  {"sentiment": "mixed", "score": 4} -> sentiment: Input should be 'positive', 'negative' or 'neutral'
FAIL  {"sentiment": "positive", "score": "4"} -> score: Input should be a valid integer
FAIL  {"sentiment": "positive", "score": 4, "why": "x"} -> why: Extra inputs are not permitted
FAIL  {"sentiment": "negative", "score": 5} -> value: Value error, a negative review cannot score above 3
```

The generated schema is what you would hand to a provider's strict mode or to a grammar library: both keys required, `additionalProperties` false, an enum for the sentiment and a minimum and maximum for the score. The cross-field rule (`negative` with a score above 3) is not in the schema at all: it exists only in the validator, and the last line shows it firing on an output that is valid against the schema. `strict=True` on the score made the string `"4"` fail, where pydantic's default would have accepted it; whether you want that depends on what the model tends to emit, and it is better to decide than to inherit a default.

---

## 6. Going Deeper: Cost, Reasoning and the Limits of Schemas

**What guaranteed structure means.** The Outlines paper's abstract states that the method "adds little overhead to the token sequence generation process" and can enforce regular expressions and context-free grammars; it reports no benchmark numbers on the abstract page I read. What constrained decoding guarantees is that every emitted token is allowed by the grammar. It guarantees nothing about the truth of a value, the completeness of the output, or any rule that needs two fields. Our weak-prompt run shows the shape: 30 of 30 valid, 28 of 30 right.

**A study of format restrictions.** Tam et al., "Let Me Speak Freely? A Study on the Impact of Format Restrictions on Performance of Large Language Models" (2024), report in the abstract a significant decline in LLM reasoning abilities under format restrictions, with stricter constraints generally giving greater degradation on reasoning tasks. The abstract page I opened gave no per-task numbers, so I do not quote any. The practical reading is cautious: if a task needs reasoning, give the model a place to think (a `steps` or `reasoning` field first, or a free-text answer followed by a formatting pass) and measure with and without the restriction on your task. Step 2's field-order result is a small example of the same concern.

**Retries and tail latency.** Section 3's table shows the arithmetic of the retry loop: the average number of calls is `1 / p`, but the latency of the unlucky requests is two or three calls. A bounded repair loop with the problem list in the message (Program 2) usually succeeds at the second try, because the model sees what was wrong; an unbounded loop can burn a large number of calls on an input the model cannot fix. Count repairs as a metric, and alarm on a rise: it is an early sign that a prompt or model change has broken the format.

**What belongs in the schema, what in the code.** Put in the schema what a schema can say: required keys, no extra keys, enums, types, ranges. Put in code what it cannot: relations between fields, relations to the database (the order id exists), money limits and permissions. Some providers restrict which schema features strict mode accepts; test your schema against the real service and keep a fallback validator, because a feature that is not supported may fail or be ignored depending on the service.

**Nulls and refusals.** A model that cannot answer still has to output something that fits. Give the schema a way to say so (a nullable field, an `unknown` enum value), or it will invent a value in a legal form. A refusal is a different case: some APIs return it as a separate field instead of text, so check for it first.

---

## 7. Hands-On Lab: Format, Mask, Check

**Goal.** By the end you will have measured the valid rate of your own format prompt, forced the form with a mask, and written the four checks for your own schema.

**Setup.** Step 1 is standard-library Python (Run button). Steps 2 to 4 need `torch`, `transformers` and a small instruct model.

### Step 1: closed form against simulation

Run Program 1 with `eps` values of your own (for example 0.001 and 0.3). Predict the valid share for a 15-token answer before running with `len(TARGET)` changed (add 6 more tokens to `TARGET`).

### Step 2: break your checker

Add two cases to Program 2: a JSON object with the right keys but `amount` given as the string `"120"`, and `true` for `amount`. Which layer catches each? (Python's `bool` is a subclass of `int`; look at how the checker handles it.)

### Step 3: your own mask

In the script of Section 5, replace the 15 valid strings with the valid outputs of a schema of your own with a few dozen outputs (for example a ticket category and a priority). Run the prompt-only and the masked variants on 20 inputs you write with a labelled answer. Count valid, and right.

### Step 4: truncation

Set the token limit of your masked run to the length of the shortest valid output minus one and check what you get. Then add the `finish_reason` check from Program 2 so the failure is reported as a limit problem, not a parse problem.

### Change one thing and predict

In Program 1, add 6 more tokens to `TARGET` so that the answer has 15 tokens. **Predict** the valid share for `eps = 0.05` without the mask, and the calls per valid answer.

<details>
<summary>Answer</summary>

The valid share is `0.95 ** 15`, which is 0.4633, so about 46.3%, and the calls per valid answer are `1 / 0.4633`, which is about 2.16. The longer the answer, the more positions where a slip can occur, so a format that fails 1 time in 20 per token becomes close to a coin flip at 15 tokens. The masked column stays at 100.0%. This is why long structured outputs (many fields, long strings) gain the most from a grammar.
</details>

### Stretch

Make the mask handle a schema with a free-text field: allow any characters inside a string but forbid an unescaped quote, and cap the string length. What does the allowed-token set look like at each step? No solution is given.

### What you should have noticed

A clear prompt may be enough for an easy task and a good model, and a grammar costs nothing when it is. A mask turns a probability of failure into a guarantee of form, and leaves content, completeness and rules to you. Field order is a free lever, and a small one measured here.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: JSON parse errors appear only on long answers.</b></summary>

**Situation.** A service parses model JSON. Short requests are fine; requests that produce long answers fail, with errors like "Expecting ',' delimiter" near the end of the text.

**Question.** What do you check first?

**Answer.** The reason the generation stopped. An answer cut at the token limit ends mid-structure and fails at the end of the text, which is the pattern here (the 12-token runs of Step 1 ended with `"score": 4`). Pass: the stop reason is a normal stop for every failing request. Fail: it is the length limit, so the limit is too small for the longest legal output. Raise it, or shorten the output (shorter keys, no long free-text fields), and keep the check from Program 2 before any parse.
</details>

<details>
<summary><b>Checkpoint 2: The schema validates but the business is wrong.</b></summary>

**Situation.** Every output is valid against the schema, yet some refunds above the limit were approved.

**Question.** Where does the fix go?

**Answer.** Into code that runs after the schema check: the cross-field rule of Program 2 (`APPROVE` and an amount above 50 is an error). A schema cannot compare two fields, and the model may well produce a legal pair that violates your policy (the toy repair loop did, first). Test it with a case that is valid in form and wrong in content, as the table in Section 4 does, and alarm on how often the rule fires.
</details>

<details>
<summary><b>Checkpoint 3: Answers got worse after adding a strict format.</b></summary>

**Situation.** After moving from free text to a strict JSON schema, task accuracy dropped by a few points on a reasoning-heavy task.

**Question.** What do you change, and how do you confirm it?

**Answer.** Give the model room to reason inside the format: put a `reasoning` field before the answer field, or use two steps (free reasoning, then a formatting call). Then compare accuracy of the old, the strict and the reasoning-first versions on the same fixed set of inputs. In the field-order run here, the working-first shape scored 28 of 30 against 24 of 30 for answer-first; the study cited above reports a general decline in reasoning under format restrictions. Pass: reasoning-first recovers the lost accuracy on your set. Fail: split into two calls and measure again.
</details>

---

## Key takeaways

- **Can a prompt guarantee valid JSON?** No: with a per-token slip of 5% a 9-token answer is valid only 63% of the time, and a retry loop costs 1.59 calls per valid answer.
- **What does constrained decoding do?** It sets the score of every token the grammar forbids to minus infinity before the choice, so the form is forced and the content still comes from the model.
- **Is a grammar always needed?** No: a clear prompt gave 30 of 30 valid on a 0.5B model; with a weak prompt it was 0 of 30 without the mask and 30 of 30 with it.
- **What does a grammar not fix?** Truncation (0 of 30 parsed at a 12-token limit, masked or not), wrong content (28 of 30 labels right), and rules between fields.
- **What are the four checks?** Finished normally, parses, fits the schema, obeys your own rules, with a repair loop bounded at a small number of calls.
- **Why put reasoning before the answer?** A model writes left to right: working first scored 28 of 30 on products, answer first 24 of 30 in this small run.
- **What does a provider's strict mode promise?** Per OpenAI's guide, completed non-refusal output that fits your schema; refusals and incomplete responses are reported separately and must be checked.
- **Do format restrictions cost reasoning?** One study reports a significant decline under strict formats, so measure your task with and without.

## Glossary: terms in one line

- **structured output**: model output meant to be parsed by a program, usually JSON.
- **constrained decoding**: generation in which a grammar allows only tokens that keep the output valid.
- **logit mask**: adding minus infinity to the scores of disallowed tokens before choosing the next token.
- **finite-state machine**: a small automaton whose state says which next tokens are legal.
- **JSON Schema**: a language for describing the allowed shape of a JSON value.
- **strict mode**: a provider setting that applies schema-constrained generation.
- **finish reason**: the API's report of why generation stopped (normal stop, length limit, and so on).
- **bounded repair**: sending validation errors back to the model a fixed small number of times.

---

## Further Reading & Sources

Opened or run for this lesson on 2026-12-26 (the arXiv items by their abstract pages).

- [OpenAI: Structured Outputs guide](https://developers.openai.com/api/docs/guides/structured-outputs) - strict mode, required fields and `additionalProperties`, first-request latency, refusals, incomplete responses. I read the first 100,000 characters of the page.
- [Efficient Guided Generation for Large Language Models (Willard and Louf, 2023)](https://arxiv.org/abs/2307.09702) - generation as a finite-state machine over the vocabulary; the Outlines library.
- [Let Me Speak Freely? A Study on the Impact of Format Restrictions on Performance of Large Language Models (Tam et al., 2024)](https://arxiv.org/abs/2408.02442) - a significant decline in reasoning under format restrictions.
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the model used in Section 5.

---

## Next

Continue to **[09-delimiters-and-context-organization](../09-delimiters-and-context-organization/README.md)** to see how to lay out the input side of a long prompt: fences, order and position.
