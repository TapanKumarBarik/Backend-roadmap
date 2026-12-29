# Prompt Chaining

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Prompt Chaining:**
> **Split a task into stages only where a check between stages can catch something, pass each stage a small typed result and not the whole transcript, do in code whatever code can do exactly, and make every stage safe to replay.** A chain multiplies the chance of error by the number of stages, adds the tokens of everything it re-reads, and stacks the latency of every call. Gates, pruned state and checkpoints are what turn that arithmetic around.

---

After this lesson you can compute what a chain of `k` stages does to end-to-end accuracy (`p` to the power `k`) and how gates change it, count the input tokens of a chain that passes the whole transcript against one that passes a small state, write a checkpointed chain whose replay re-runs only what failed, and read one measurement on a real 0.5B model: on 30 refund emails a single prompt got the amount right 28 times and the approve-or-escalate decision right 15 times (chance), while a chain that extracted, checked and then decided in code got 29 and 29 with one model call more than the single prompt, and one wrong extraction stopped at the gate. Chaining facts come from Anthropic's prompting guide, read on 2026-12-26 and cited at the end.

## 1. The question this lesson answers

One big prompt that does everything is simple, and it fails in ways that are hard to see: you cannot tell which part went wrong, and you cannot check anything in the middle. A chain makes each step a call of its own, so you can look at the intermediate result. When is that worth it, what does it cost, and what makes a chain trustworthy?

---

## 2. Visual Mental Models

### A chain with gates

```mermaid
flowchart TD
    A["Input"] --> B["Stage 1: extract, a model call"]
    B --> G1{"Gate: schema and grounding check"}
    G1 -- fail --> R["Retry once, then hand to a human"]
    G1 -- pass --> C["Stage 2: decide, in code when code can"]
    C --> D["Stage 3: draft or act"]
```

A gate is code, not another model: a schema check, a test that the extracted number really appears in the source text, a regular expression, a unit test. It turns "the model was wrong somewhere" into "stage 1 returned an amount that is not in the email", which names the stage and can be retried or escalated.

### Replay without repeating

```mermaid
flowchart TD
    I["Input"] --> K["Key = stage name + hash of the stage's input"]
    K --> Q{"Result stored under this key?"}
    Q -- yes --> U["Reuse it: no call"]
    Q -- no --> X["Run the stage and store the result"]
```

If stage 3 times out, a replay should call stage 3 again and nothing else. Keying each stored result by the stage name and a hash of its input does that, and it also makes the stages idempotent: the same input gives the stored output.

---

## 3. Worked Example: Eight Stages at 90% Each

> [!NOTE]
> **A constructed scenario, not a real incident.** The per-stage accuracy, the gate's detection rate and the stage sizes are made up. The arithmetic is exact and the simulation in Section 4 reproduces it.

**Setup.** A pipeline has 8 stages (extract, normalise, classify, look up, decide, draft, translate, format). Each is right with probability 0.90 on its own, and each is fed the previous stage's output.

**Without gates.** The chance that all 8 are right is `0.9 ** 8 = 0.430`, so 43% end to end. Eight stages that each look good (90%) make a pipeline that fails more often than it works. With `p = 0.95` it is `0.95 ** 8 = 0.663`.

**With gates.** Put a check after each stage that notices 90% of the wrong outputs and retries the stage at most twice. A stage is then right with probability `0.90 * (1 + 0.09 + 0.0081) = 0.988`, and eight of them give `0.988 ** 8 = 0.910`: 91% end to end instead of 43%, at an average of 8.42 calls instead of 8. The gate did not make the model better. It made failures visible early enough to retry them cheaply, and it can only catch what it can check.

**The token bill.** A chain that passes the whole transcript to every stage re-reads all earlier outputs. With 400 tokens of instructions per stage and 300 tokens of output per stage, an 8-stage transcript chain reads 11,600 input tokens against 3,620 when each stage gets a 60-token typed state: 3.2 times more, growing with the square of the number of stages.

---

## 4. Runnable Python Example: Compounding, Token Growth and Replay

All three programs use only the standard library, so the Run button works.

### Program 1: error compounding and gates

The simulation runs 40,000 chains per cell. It compares the measured end-to-end success to `p ** k` and to the closed form for the gated chain.

```python
import random

# A chain of k stages. Each stage is right with probability p (made-up numbers). A gate after the stage notices a wrong
# output with probability d and then retries that stage, at most R times. A wrong output the gate misses moves on and
# spoils the whole chain, as does a stage whose retries are all noticed-but-wrong (the chain then stops with an error).
def run_chain(rng, k, p, d=0.0, R=0):
    calls = 0
    for _ in range(k):
        stage_ok = False
        for attempt in range(R + 1):
            calls += 1
            if rng.random() < p:                 # a right output passes the gate
                stage_ok = True; break
            if rng.random() >= d:                # wrong, and the gate does not notice: it moves on wrong
                break
            # wrong and noticed: retry (the loop continues)
        if not stage_ok:
            return False, calls
    return True, calls

N = 40000
print("end-to-end success over 40,000 simulated runs per cell; p = chance that one stage is right")
head = f"{'k':<4}{'p=0.95':>9}{'0.95^k':>9}{'p=0.90':>9}{'0.90^k':>9}{'gated':>9}{'formula':>9}{'calls':>7}"
print(head + "     (gated: p=0.90, d=0.9, R=2)")
for k in (1, 2, 4, 6, 8):
    cells = []
    for p in (0.95, 0.90):
        rng = random.Random(0); ok = sum(run_chain(rng, k, p)[0] for _ in range(N))
        cells += [f"{100 * ok / N:>8.1f}%", f"{100 * p ** k:>8.1f}%"]
    rng = random.Random(0); res = [run_chain(rng, k, 0.90, 0.9, 2) for _ in range(N)]
    per_stage = 0.90 * sum((0.10 * 0.9) ** i for i in range(3))          # p * (1 + (1-p)d + ((1-p)d)^2)
    print(f"{k:<4}" + "".join(cells) + f"{100 * sum(r[0] for r in res) / N:>8.1f}%{100 * per_stage ** k:>8.1f}%{sum(r[1] for r in res) / N:>7.2f}")
```

**Output:**

```text
end-to-end success over 40,000 simulated runs per cell; p = chance that one stage is right
k      p=0.95   0.95^k   p=0.90   0.90^k    gated  formula  calls     (gated: p=0.90, d=0.9, R=2)
1       95.1%    95.0%    90.0%    90.0%    98.9%    98.8%   1.10
2       90.3%    90.2%    81.0%    81.0%    97.7%    97.7%   2.18
4       81.4%    81.5%    65.4%    65.6%    95.3%    95.4%   4.32
6       73.5%    73.5%    52.9%    53.1%    93.0%    93.2%   6.40
8       66.4%    66.3%    42.9%    43.0%    90.8%    91.0%   8.42
```

Without a gate the measured value follows `p ** k` to within sampling noise: 66.4% against 66.3% for `p = 0.95` at 8 stages, 42.9% against 43.0% for `p = 0.90`. The gated column (`p = 0.90`, gate detecting 90% of the errors, at most 2 retries) stays above 90% even at 8 stages, matches the closed form `(0.90 * (1 + 0.09 + 0.0081)) ** k` within a fraction of a percent (90.8% against 91.0%), and the average number of calls per run is 8.42 instead of 8. A gate with a lower detection rate helps less: at `d = 0` the retries never trigger and the column falls back to `p ** k`.

### Program 2: input tokens of a transcript chain against a pruned chain

The program sums the input tokens a chain reads when each stage sees all earlier outputs, against when it sees only a small typed state, and then compares sequential latency with a version in which two independent stages run in parallel.

```python
# Input tokens of a k-stage chain when each stage sees (a) the whole transcript so far, (b) only a small typed state.
BASE, OUT, STATE = 400, 300, 60            # made-up sizes: instructions+task, one stage's output, the pruned state passed on
def transcript(k): return sum(BASE + OUT * j for j in range(k))      # stage j (0-based) re-reads all j earlier outputs
def pruned(k):     return sum(BASE + (STATE if j else 0) for j in range(k))
PRICE = 1.00                                # made-up dollars per million input tokens
print(f"{'stages':<8}{'transcript':>12}{'pruned':>9}{'ratio':>7}{'transcript $ per 1M runs':>26}{'pruned $ per 1M runs':>22}")
for k in (1, 2, 3, 4, 6, 8):
    t, p = transcript(k), pruned(k)
    print(f"{k:<8}{t:>12,}{p:>9,}{t / p:>7.2f}{t * 1_000_000 * PRICE / 1e6:>26,.0f}{p * 1_000_000 * PRICE / 1e6:>22,.0f}")
# the transcript sum is BASE*k + OUT*k*(k-1)/2: quadratic in k
k = 8; print("\nclosed form for k=8:", BASE * k + OUT * k * (k - 1) // 2, "tokens, equal to the table:", transcript(8))

# latency: sequential stages add up, independent branches take the longest
lat = {"extract": 1.2, "classify": 0.8, "lookup": 0.5, "draft": 2.0}       # made-up seconds
print("\nsequential latency :", round(sum(lat.values()), 1), "s")
print("classify and lookup run in parallel:", round(lat["extract"] + max(lat["classify"], lat["lookup"]) + lat["draft"], 1), "s")
```

**Output:**

```text
stages    transcript   pruned  ratio  transcript $ per 1M runs  pruned $ per 1M runs
1                400      400   1.00                       400                   400
2              1,100      860   1.28                     1,100                   860
3              2,100    1,320   1.59                     2,100                 1,320
4              3,400    1,780   1.91                     3,400                 1,780
6              6,900    2,700   2.56                     6,900                 2,700
8             11,600    3,620   3.20                    11,600                 3,620

closed form for k=8: 11600 tokens, equal to the table: 11600

sequential latency : 4.5 s
classify and lookup run in parallel: 4.0 s
```

The transcript chain's input grows with the square of the number of stages: `BASE * k + OUT * k * (k - 1) / 2`, which gives 11,600 tokens at 8 stages, equal to the table. The pruned chain grows linearly (3,620). The ratio is 1.00 for one stage and 3.20 for eight. The money columns use a made-up price of 1 dollar per million input tokens, and because the unit is a million runs the dollar figure equals the token count: 11,600 against 3,620 dollars per million runs. Latency stacks too: four sequential stages of 1.2, 0.8, 0.5 and 2.0 seconds take 4.5 seconds, and running the two independent middle stages in parallel takes 4.0, because parallel stages cost the longest of them, not the sum.

<!-- play: genai-prompt-chain -->

### Program 3: checkpoints and replay

Three stages, the third of which fails once with a timeout (a toy for any transient failure). Each stage's result is stored under its name and a hash of its input.

```python
import hashlib, json

calls = []                                   # every real stage execution is recorded here
FAIL_ONCE = {"stage3": True}                 # stage 3 fails the first time (a toy: stands for a timeout or a failed gate)

def stage1(x): calls.append("stage1"); return {"order_id": x["email"].split("#")[1].split()[0]}
def stage2(x): calls.append("stage2"); return {"order_id": x["order_id"], "amount": 85}
def stage3(x):
    calls.append("stage3")
    if FAIL_ONCE.pop("stage3", False): raise TimeoutError("stage3 timed out")
    return {"decision": "ESCALATE" if x["amount"] > 50 else "APPROVE", **x}
STAGES = [("stage1", stage1), ("stage2", stage2), ("stage3", stage3)]

def run(chain_input, store):
    state = chain_input
    for name, fn in STAGES:
        key = name + ":" + hashlib.sha256(json.dumps(state, sort_keys=True).encode()).hexdigest()[:10]   # stage + hash of its input
        if key in store: state = store[key]; continue                                                    # done before: reuse, do not re-run
        state = store[key] = fn(state)
    return state

store = {}
inp = {"email": "refund order #4821 please"}
try: run(inp, store)
except TimeoutError as e: print("first run failed:", e, "| stage calls so far:", calls)
print("checkpoints saved:", sorted(k.split(":")[0] for k in store))
print("replay result:", run(inp, store), "| stage calls in total:", calls)
print("a replay of the finished run adds", end=" "); n = len(calls); run(inp, store); print(len(calls) - n, "calls")
```

**Output:**

```text
first run failed: stage3 timed out | stage calls so far: ['stage1', 'stage2', 'stage3']
checkpoints saved: ['stage1', 'stage2']
replay result: {'decision': 'ESCALATE', 'order_id': '4821', 'amount': 85} | stage calls in total: ['stage1', 'stage2', 'stage3', 'stage3']
a replay of the finished run adds 0 calls
```

The first run fails in stage 3 after stages 1 and 2 have run and been stored: `['stage1', 'stage2', 'stage3']` were called, and two checkpoints exist. The replay runs stage 3 again and nothing before it: the total is `stage1, stage2, stage3, stage3`, four calls instead of six. A replay of the finished run adds zero calls. The key includes a hash of the input, so a changed input (a different email) misses the cache and runs fresh, which is what you want; a stage whose output you want to refresh must have its key changed (a version string in the stage name is the usual way).

---

## 5. Practical CLI Workflows: A Real Chain on a Small Model

These ran on this machine on 2026-12-26 with Python 3.13, `torch` 2.11.0+cu128 on the laptop's RTX PRO 500 GPU and `transformers` 5.27.1 (one run each, greedy decoding). They need those libraries and the model, so they are plain blocks. The model is Qwen2.5-0.5B-Instruct, 0.5 billion parameters, and a model this small behaves differently from a frontier model: it is a good test of what a chain fixes, because it makes mistakes a stronger model might not.

### Step 1: one prompt against three pipelines

Thirty refund emails written for this lesson (five templates, random order numbers, amounts from 12 to 310 dollars, and distractor numbers such as a quantity and a date). The target is the order number, the amount paid and a decision: APPROVE if the amount is 50 dollars or less, otherwise ESCALATE (15 of the 30 emails are each). Pipeline A is one prompt that returns all three fields. Pipeline B extracts the order id and amount with a model, then asks the model "is this amount at most 50?". Pipeline C extracts with a model, gates the result (the order id must appear in the email and the amount must appear as a whole number in it), retries once with a reminder if the gate fails, and decides in code, escalating to a human if the gate gives up twice.

```python
import os, re, json, random
import torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM
print("torch", torch.__version__, "transformers", transformers.__version__, flush=True)
name="Qwen/Qwen2.5-0.5B-Instruct"
tok=AutoTokenizer.from_pretrained(name)
DEV="cuda" if torch.cuda.is_available() else "cpu"
model=AutoModelForCausalLM.from_pretrained(name,use_kernels=False).eval().to(DEV)
print("device:",DEV,torch.cuda.get_device_name(0) if DEV=="cuda" else "")
calls=0
def chat(system,user,n=60):
    global calls; calls+=1
    ids=tok.apply_chat_template([{"role":"system","content":system},{"role":"user","content":user}],add_generation_prompt=True,return_tensors="pt",return_dict=True).to(DEV)
    with torch.no_grad(): out=model.generate(**ids,max_new_tokens=n,do_sample=False)
    return tok.decode(out[0,ids["input_ids"].shape[1]:],skip_special_tokens=True).strip()
rng=random.Random(7)
T=["Hi, I bought {q} items last month and order #{o} arrived broken. I paid ${a} on the {d}th. Please refund me.",
   "Order {o}: the box was empty. Total charged was {a} dollars. I have been a customer for {q} years and want my money back.",
   "Hello team, my parcel (ref {o}) never came. I was billed ${a} for {q} units on the {d}th of the month, please refund.",
   "Refund request. Order number {o}. Amount: {a} dollars. Called {q} times already, nobody answered since the {d}th.",
   "The {q} shirts in order {o} are the wrong size, and the ${a} I paid should come back to me, I wrote on the {d}th too."]
emails=[]
for i in range(30):
    a=rng.choice([12,18,25,35,48,50,55,64,79,120,250,310]); o=rng.randint(1000,9999)
    emails.append((T[i%5].format(q=rng.randint(2,5),o=o,a=a,d=rng.randint(2,28)),o,a))
def decide(a): return "APPROVE" if a<=50 else "ESCALATE"
J=lambda o: json.loads(re.search(r"\{.*\}",o,re.S).group(0))
S1='Read the customer email. Reply with JSON only: {"order_id": <integer>, "amount": <integer dollars paid>}.'
S0='Read the customer email. Reply with JSON only: {"order_id": <integer>, "amount": <integer dollars paid>, "decision": "APPROVE" or "ESCALATE"}. Reply APPROVE only if the amount paid is 50 dollars or less.'
def single(e):
    try: d=J(chat(S0,e)); return d["order_id"],d["amount"],d["decision"]
    except Exception: return None,None,None
events=[]
def extract(e,gate):
    for attempt in range(2 if gate else 1):
        try:
            raw=chat(S1 if attempt==0 else S1+" Use only numbers that appear in the email.",e); d=J(raw); o,a=int(d["order_id"]),int(d["amount"])
            if not gate or (str(o) in e and re.search(rf"(?<!\d){a}(?!\d)",e)): return o,a,attempt
            events.append((attempt,"gate rejected (a number is not in the email)",e[:70],raw[:60]))
        except Exception as ex:
            events.append((attempt,"gate rejected (not parseable)",e[:70],str(ex)[:40]))
    return (None,None,2) if gate else (None,None,0)
def model_decide(a):
    return "APPROVE" if "YES" in chat("Reply with one word, YES or NO.",f"Is {a} dollars at most 50 dollars?",4).upper() else "ESCALATE"
def score(rows):
    ex=sum(1 for (o,a,_),(e,go,ga) in zip(rows,emails) if (o,a)==(go,ga)); de=sum(1 for (_,_,d),(e,go,ga) in zip(rows,emails) if d==decide(ga))
    return ex,de
print(f"\nG1: {len(emails)} refund emails with distractor numbers (quantities, dates), greedy; gold decision: APPROVE if amount <= 50")
print(f"{'pipeline':<44}{'order+amount right':>19}{'decision right':>16}{'model calls':>13}", flush=True)
calls=0; rows=[single(e) for e,_,_ in emails]; ex,de=score(rows); print(f"{'A  one prompt does everything':<44}{ex:>14}/30{de:>11}/30{calls:>13}", flush=True)
calls=0; rows=[]
for e,_,_ in emails:
    o,a,_=extract(e,False); rows.append((o,a,model_decide(a) if a is not None else None))
ex,de=score(rows); print(f"{'B  extract, then the model decides':<44}{ex:>14}/30{de:>11}/30{calls:>13}", flush=True)
calls=0; rows=[]; retried=blocked=0
for e,_,_ in emails:
    o,a,att=extract(e,True); retried+=att>=1; blocked+=(o is None)
    rows.append((o,a,decide(a) if a is not None else "ESCALATE"))
ex,de=score(rows); print(f"{'C  extract + gate + retry, code decides':<44}{ex:>14}/30{de:>11}/30{calls:>13}   (retried {retried}, gate gave up on {blocked}; give-ups escalate to a human)", flush=True)

print("\nwhat the gate saw:")
for ev in events: print("  attempt", ev[0], "|", ev[1], "|", repr(ev[2]), "->", repr(ev[3]))
```

**Output:**

```text
torch 2.11.0+cu128 transformers 5.27.1









device: cuda NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU

G1: 30 refund emails with distractor numbers (quantities, dates), greedy; gold decision: APPROVE if amount <= 50
pipeline                                     order+amount right  decision right  model calls
A  one prompt does everything                           28/30         15/30           30
B  extract, then the model decides                      29/30         15/30           60
C  extract + gate + retry, code decides                 29/30         29/30           31   (retried 1, gate gave up on 1; give-ups escalate to a human)

what the gate saw:
  attempt 0 | gate rejected (a number is not in the email) | 'The 3 shirts in order 5070 are the wrong size, and the $48 I paid shou' -> '{"order_id": 1, "amount": 48}'
  attempt 1 | gate rejected (not parseable) | 'The 3 shirts in order 5070 are the wrong size, and the $48 I paid shou' -> "'NoneType' object has no attribute 'grou"
```

The extraction is not the problem: the model found the order id and amount in 28 of 30 emails in one prompt and 29 of 30 as a separate stage. The decision is. A single prompt got the decision right on 15 of 30, exactly what a constant answer scores on a 15 and 15 split, and asking the model a yes-or-no question about the number in a second call got 15 of 30 again, for twice the model calls (60 against 30). Pipeline C did the comparison in code and got 29 of 30 decisions right with 31 model calls. The gate fired once, and the lines under "what the gate saw" show how. On the email about three shirts in order 5070, the first extraction returned `{"order_id": 1, "amount": 48}`: the amount 48 is in the email but the order id 1 is not, so the grounding check rejected it. The retry, with the added instruction to use only numbers that appear in the email, returned a reply with no JSON in it, which the parser rejected, and the gate gave up: that email went to the human queue instead of being acted on with a wrong order id. So here the gate did not repair anything; it stopped one wrong extraction from going downstream, and the extra call (31 against 30) is that retry. The other 29 emails passed the check on the first try. Two lessons: do in code what code can do exactly (a comparison is not a task for a 0.5B model, and the chain makes it easy to put a function in the middle), and check an extraction against its source, which a gate can do with a substring test.

### Step 2: what the chain does to the token count

The tokenizer view of the same prompts.

```python
import os, re, random, json
from transformers import AutoTokenizer
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")
n = lambda s: len(tok(s)["input_ids"])
S0 = 'Read the customer email. Reply with JSON only: {"order_id": <integer>, "amount": <integer dollars paid>, "decision": "APPROVE" or "ESCALATE"}. Reply APPROVE only if the amount paid is 50 dollars or less.'
S1 = 'Read the customer email. Reply with JSON only: {"order_id": <integer>, "amount": <integer dollars paid>}.'
email = "Hi, I bought 3 items last month and order #4821 arrived broken. I paid $85 on the 12th. Please refund me."
state = '{"order_id": 4821, "amount": 85}'
rows = [("A  one prompt", n(S0) + n(email)), ("B/C stage 1: extract", n(S1) + n(email)), ("B  stage 2: ask the model", n("Reply with one word, YES or NO.") + n("Is 85 dollars at most 50 dollars?")), ("C  stage 2: code", 0)]
for k, v in rows: print(f"{k:<28}{v:>5} input tokens (message text only, no chat-template markers)")
print("totals: A", rows[0][1], "| B", rows[1][1] + rows[2][1], "| C", rows[1][1], "(+ one more", rows[1][1], "for each retry)")
```

**Output:**

```text
A  one prompt                  91 input tokens (message text only, no chat-template markers)
B/C stage 1: extract           61 input tokens (message text only, no chat-template markers)
B  stage 2: ask the model      21 input tokens (message text only, no chat-template markers)
C  stage 2: code                0 input tokens (message text only, no chat-template markers)
totals: A 91 | B 82 | C 61 (+ one more 61 for each retry)
```

The single prompt is 91 input tokens (instructions plus one email). The two-call chain is 61 for the extraction and 21 for the yes-or-no question: 82 in all. The chain with a code decision is 61, plus 61 more for each retry. The chain here is cheaper in input tokens than the single prompt because each stage's instruction is shorter, which is the opposite of the transcript chain of Section 4. The output side of the bill is not measured here. Whether a chain costs more or less than one prompt depends on how much each stage reads.

---

## 6. Going Deeper: When to Chain and When Not To

**What the documentation says.** Anthropic's prompting guide (read 2026-12-26) says that with adaptive thinking and subagent orchestration, Claude handles most multistep reasoning internally, and that explicit prompt chaining (breaking a task into sequential API calls) is still useful when you need to inspect intermediate outputs or enforce a specific pipeline structure. It names self-correction as the most common pattern: generate a draft, have the model review it against criteria, have it refine on the review, each as a separate call so that you can log, evaluate or branch at any point. That sentence is a good test for your own design: chain where you will inspect or branch, and not just to make a prompt shorter.

**What to chain.** Chain when stages need different things: a different model or size, a different tool, different permissions, or a check that only makes sense between stages. Do not chain a task the model does well in one prompt and where no intermediate check is possible; you pay the compounding and the tokens for nothing.

**What a stage passes on.** A typed object: a schema-checked JSON of a few fields (Lesson 08), not the stage's whole reply. Extra text between stages is where instructions leak from one stage into the next: a customer's sentence that survives into a later prompt is still data to be fenced (Lesson 09). Stage outputs that go into the next prompt are inputs like any other.

**What a gate checks.** The cheapest gates are deterministic: parse and schema, a range, "the extracted value appears in the source", a unit test on generated code, a lookup in a table. A model-based gate (another call that grades the output) adds its own error rate and cost, so use it only where no deterministic check exists, and measure it (Lesson 11 measures one kind).

**Budgets.** Give the chain a deadline and a token ceiling for the whole run, not only for each call, and stop with a clear error when either is exceeded. A retry loop inside a retry loop is how a chain's cost becomes unbounded.

**Idempotency and side effects.** A checkpointed replay is safe for pure stages. A stage that sends an email or moves money must not run twice: give it an idempotency key (for example the hash of its input) that the receiving system checks, and place it last.

**Parallel and routed stages.** Independent stages can run at the same time, costing the longest rather than the sum (Program 2). Routing a stage to a smaller model is a cost lever, but whether the smaller model is good enough for that stage is exactly what you must measure with your own data. I did not measure it here.

---

## 7. Hands-On Lab: Gate It, Prune It, Replay It

**Goal.** By the end you will have simulated a chain of your own length, written a deterministic gate for one stage of a real pipeline, and made a stage replayable.

**Setup.** Steps 1 to 3 are standard-library Python (Run button). Step 4 needs a small instruct model.

### Step 1: your chain length

In Program 1, set the stage accuracy to the one you believe for your slowest stage and `k` to your pipeline length. Compare with and without a gate of detection 0.8.

### Step 2: the token bill

In Program 2, put in your own `BASE`, `OUT` and `STATE` sizes. At what number of stages does a transcript chain cost twice as much as a pruned one?

### Step 3: replay

Add a fourth stage to Program 3 that has a side effect (append to a list called `sent`). Make the first run fail after stage 4 and see whether the replay sends twice. Fix it with an idempotency key.

### Step 4: a real gate

Take 20 inputs from your domain, write a deterministic grounding check for one extracted field, and measure how many wrong extractions it catches and how many right ones it rejects.

### Change one thing and predict

In Program 2, set `STATE = 600` (a state as large as 2 of the stage outputs). **Predict** the ratio of transcript to pruned tokens at 8 stages.

<details>
<summary>Answer</summary>

The pruned chain then reads `400 * 8 + 600 * 7 = 7,400` tokens (the first stage has no state), against 11,600 for the transcript chain: a ratio of 1.57, down from 3.20. A fat state gives back most of the saving, which is why the state should be typed and small, with only the fields the next stage needs. The transcript chain's cost does not depend on `STATE`.
</details>

### Stretch

Add a deadline to Program 3: each stage has a time budget in a toy clock, the run has a total budget, and the run stops with a named error if the budget is exceeded. What should the replay do with the stages that did finish? No solution is given.

### What you should have noticed

The accuracy of a chain is dominated by the weakest stage and by the number of stages, and a check that names the stage turns a mystery into a retry. The decision step of the real run was the weak one, and the fix was a function, not a better prompt.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: End-to-end accuracy is far below any stage's accuracy.</b></summary>

**Situation.** Every stage scores around 90% in isolation, but the pipeline is right on about half of the inputs.

**Question.** What do you check?

**Answer.** Multiply: eight stages at 90% give 43%, so the result is expected. The check is to log each stage's output and score each stage on real traffic, then put a deterministic gate after the stages that can be checked. Pass: the end-to-end rate rises toward the gated figure and the logs name the failing stage. Fail: the gate checks nothing the model could not already get right; find a check against the source text or a rule.
</details>

<details>
<summary><b>Checkpoint 2: A replay sends the customer two emails.</b></summary>

**Situation.** A run failed at the last stage, was replayed from the start, and the customer got the same email twice.

**Question.** What do you check and change?

**Answer.** Whether the stage with the side effect has an idempotency key that the sending system enforces, and whether the checkpoint store covers the earlier stages. Pass: replaying a finished run adds zero side effects (Program 3 shows zero calls). Fail: any stage with a side effect runs again; add a key, store the result, and keep it last.
</details>

<details>
<summary><b>Checkpoint 3: Costs rose when a stage was added.</b></summary>

**Situation.** Adding a sixth stage doubled the input tokens of the pipeline.

**Question.** Why, and what is the check?

**Answer.** Each stage re-reads everything before it, so the cost is quadratic in the number of stages (Program 2: 3.2 times at eight stages). Print the input token count of each stage and look for growth. Pass: it is flat or grows only by the state size. Fail: it grows by the previous output each time; prune the state to typed fields and drop the transcript.
</details>

---

## Key takeaways

- **What does a chain do to accuracy?** It multiplies it: eight stages at 0.90 each give 0.43 end to end, and the simulation measured 42.9%.
- **What does a gate do?** It detects wrong output early and retries: a gate noticing 90% of errors with two retries lifted the 8-stage chain to 90.8% at 8.42 calls per run.
- **Why prune the state?** A transcript chain's input grows with the square of the stages (11,600 tokens at 8 stages against 3,620 for a 60-token state).
- **What should a stage pass on?** A small typed object checked against a schema, never the stage's whole reply.
- **What should be done in code?** Whatever code does exactly: in the real run a model asked whether the extracted amount is at most 50 scored 15 of 30, the same as a constant answer, and a one-line function scored 29 of 30.
- **What is a good gate?** A deterministic check against the source, such as "the extracted amount appears in the email".
- **How do you make replay safe?** Key each stage's stored result by stage name and input hash, and give any stage with a side effect an idempotency key.
- **When should you not chain?** When there is nothing to inspect or branch on between the stages: Anthropic's guide says explicit chaining is useful for inspecting intermediate outputs or enforcing a pipeline structure.

## Glossary: terms in one line

- **prompt chain**: a task split into several model calls, each using the previous result.
- **gate**: a check, usually code, between two stages that passes, retries or rejects a result.
- **grounding check**: a test that an extracted value really appears in the source text.
- **typed state**: the small schema-checked object a stage passes to the next.
- **checkpoint**: a stored stage result that lets a replay skip finished work.
- **idempotent**: safe to run twice with the same input, giving the same result and no repeated side effect.
- **error compounding**: the product of per-stage success probabilities over a chain.
- **fan-out**: running independent stages in parallel and combining their results.

---

## Further Reading & Sources

Opened or run for this lesson on 2026-12-26.

- [Anthropic: Prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices) - the "Chain complex prompts" section: when explicit chaining is still useful and the self-correction pattern.
- [Reflexion: Language Agents with Verbal Reinforcement Learning (Shinn et al., 2023)](https://arxiv.org/abs/2303.11366) - abstract page; agents that reflect on feedback and keep the reflection in memory (the pattern Lesson 11 measures).
- [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the model and tokenizer used in Section 5.

---

## Next

Continue to **[11-reflection-and-self-critique](../11-reflection-and-self-critique/README.md)** to see what happens when the checking stage is the model itself.
