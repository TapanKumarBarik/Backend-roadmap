# Anatomy of a Good Prompt

> **Difficulty**: Beginner to Intermediate | **Estimated Time**: 80m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Prompt Anatomy:**
> **Every part of a prompt should be there because it moves a measurable probability, and you find out which parts do by adding them one at a time and measuring.** A working prompt usually has five parts (who is speaking, what to do, what to use, what limits apply with what to do instead, and exactly what the answer looks like) followed by the per-request input. Put the parts that never change first, the input last, and give every "do not" a "do this instead". In the runs below the part that did the most was the output rule: it took the share of answers that were exactly one valid label from 2 of 36 to 36 of 36. The part people expect to do the most, a fallback sentence, moved a small model's probability of the fallback label from 0.000 to 0.033 and no further.

---

After this lesson you can name the five parts of a prompt and say what each is for, build a prompt part by part and measure what each addition changes on a task you can score, show with real numbers that a format rule fixes format and does not fix capability, compare a positive fallback with a negative-only rule by reading probabilities, test whether the position of a fact in a prompt changes whether a model uses it, and price a prompt change in tokens (what a longer prompt costs and what shorter answers save). The model is Qwen2.5-0.5B-Instruct on this machine's CPU: small, so its failures are loud and easy to measure, and none of its numbers describe a larger model.

## 1. The question this lesson answers

When a prompt works in a demo and fails in production, the instinct is to add words: "be careful", "think hard", "do not make mistakes". This lesson asks what the words are doing. Which parts of a prompt change the output, by how much, and which are decoration? The answer has to come from measurement, so the lesson fixes one small task (sorting support tickets into BILLING, SHIPPING or LOGIN, with OTHER for tickets that fit none), scores it, and changes one thing at a time.

The questions to carry through the lesson:

1. What are the parts of a prompt and what is each one for?
2. Which part changes the format of the answer, which changes its content, and which only costs tokens?
3. What does a rule like "do not guess" do to the probabilities, compared with "if none fits, answer OTHER"?
4. Does it matter where in the prompt a fact or an instruction sits?
5. What does each part cost, counting both the prompt and the answer?

---

## 2. Visual Mental Models

### The five parts and the input, in the order that reuses the cache

```mermaid
flowchart TD
    R["1. Role: who is answering"] --> T["2. Task: the one thing to do"]
    T --> C["3. Context: facts to use"]
    C --> K["4. Constraints and fallbacks"]
    K --> O["5. Output format"]
    O --> I["Input: this request's ticket"]
```

Read it top to bottom. The first five parts are the same for every request, so they come first and a serving system can reuse its stored state for them (Lesson 00). The input is different every time, so it comes last. If the context is a retrieved document that changes per request, it moves down next to the input; the rule is "same for everyone first, different per request last", not "always in this order". The OpenAI prompt-engineering guide describes the same grouping for a developer message (identity, instructions, examples, context) and says context is usually best placed near the end because different requests need different context.

### What each part is trying to move

```mermaid
flowchart TD
    A["Bare request"] -- "+ task and labels" --> B["Knows the label set"]
    B -- "+ output rule" --> C["Answer is one word"]
    C -- "+ fallback" --> D["Has a legal answer for odd input"]
    D -- "+ context or examples" --> E["Has facts to check against"]
```

Each arrow is an experiment you can run: add one piece, hold everything else fixed, and score. Parts that look the same to a reader (a role line, a polite sentence, a reminder) are separate experiments, and many of them turn out to move nothing. The lesson treats every part as a hypothesis about a probability, not as a requirement.

---

## 3. Worked Example: Pricing the Ladder

> [!NOTE]
> **A constructed scenario, not a real incident.** The tickets, the sizes and the output-to-input price ratio are made up or measured on a toy setup; they show the arithmetic. The price ratio (an output token costs 4 uncached input tokens) is a made-up round number. Real ratios differ by provider and model and change, so read the current price page before budgeting.

**Setup.** A shop wants to route support tickets. The first version of the prompt is `Handle this ticket: <text>`. The second adds the parts of Section 2: a role line, the task with its labels, a constraints line with a fallback, and an output rule. The first prompt is 42.3 tokens on average once the model's template has wrapped it (the template adds a default system prompt), the second 76.3 tokens, so the second is 34.0 tokens longer.

**What the longer prompt buys.** Measured on 12 of the tickets with greedy decoding and a 120-token cap, the bare prompt made the model write 76.7 tokens on average, and 5 of the 12 answers ran into the cap; the contract prompt made it write 2.1 tokens on average, a label and the end marker. At the made-up ratio of 4, a request costs input tokens plus 4 times output tokens: 42.3 + 4 x 76.7 = 349.1 for the bare prompt and 76.3 + 4 x 2.1 = 84.7 for the contract prompt, a ratio of 4.12. The 34 extra prompt tokens are repaid 8.8 times over by 74.6 fewer output tokens. Because 5 of the 12 bare answers were cut off by the cap, the bare cost is a lower bound.

**What it does not buy.** The contract prompt gets the format right on all 36 test tickets and the content right on 10 of 24 in-scope tickets, against 8 of 24 that a model answering LOGIN to everything would get. A well-formed wrong answer is the dangerous kind: it parses, it routes, and it is wrong. The measurement is in Section 5 and the point of the example is that the cost saving and the quality gain are separate numbers, and both have to be measured.

**What to do.** Treat every added sentence as a hypothesis, give it a score you can compute, and keep it only if the score moves by more than the noise. The program below counts tokens per part, the next one prices the ladder, and Section 5 measures what each rung changes.

---

## 4. Runnable Python Example: A Prompt Builder, a Linter and the Bill

Both programs use only the standard library, so the Run button works. The first builds a prompt from the five parts (static parts first, input last, each part under a tag) and checks it against four rules a team can enforce automatically: no part missing, no timestamp or id in the static parts, no "do not" rule without a stated alternative, and an output part that says how strict it is. The rules are simple text patterns written for this lesson, a toy linter: they catch the shapes below and are not a substitute for measuring behaviour.

```python
import re

PARTS = ("role", "task", "context", "constraints", "output")
VOLATILE = re.compile(r"\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")

def build(role, task, context, constraints, output, user_input):
    """Static parts first (cache-friendly), the per-request input last, each part under a tag."""
    static = "\n".join(f"<{n}>\n{v.strip()}\n</{n}>" for n, v in zip(PARTS, (role, task, context, constraints, output)) if v.strip())
    return static + f"\n<ticket>\n{user_input.strip()}\n</ticket>"

def lint(parts):
    role, task, context, constraints, output = parts
    problems = []
    for name, text in zip(PARTS, parts):
        if name != "context" and not text.strip(): problems.append(f"missing part: {name}")
        if VOLATILE.search(text): problems.append(f"volatile value in the {name} part (breaks prefix reuse)")
    for line in constraints.splitlines():
        low = line.lower()
        if re.search(r"\b(do not|don't|never)\b", low) and not re.search(r"\bif\b.*\b(answer|reply|output|return|set|use)\b", low):
            problems.append(f"negative rule without a fallback: {line.strip()!r}")
    if output.strip() and not re.search(r"\b(only|exactly|json|one of)\b", output.lower()):
        problems.append("output part does not say how strict the format is")
    return problems

messy = ("You are a super friendly assistant who loves helping!", "Look at the ticket and handle it.", "",
         "Do not guess.\nNever make things up.\nCurrent time: 2026-12-26T09:17:42Z", "Please give a nice answer.")
clean = ("You triage support tickets for an online shop.",
         "Classify the ticket as BILLING, SHIPPING or LOGIN.",
         "",
         "Use only the ticket text.\nIf the ticket fits none of the three, answer OTHER.",
         "Answer with exactly one of: BILLING, SHIPPING, LOGIN, OTHER.")
for label, parts in (("messy", messy), ("clean", clean)):
    problems = lint(parts)
    print(f"{label}: {len(problems)} problem(s)")
    for p in problems: print("   -", p)
print()
print(build(*clean, "I was charged twice for my March invoice."))
```

**Output:**

```text
messy: 4 problem(s)
   - volatile value in the constraints part (breaks prefix reuse)
   - negative rule without a fallback: 'Do not guess.'
   - negative rule without a fallback: 'Never make things up.'
   - output part does not say how strict the format is
clean: 0 problem(s)

<role>
You triage support tickets for an online shop.
</role>
<task>
Classify the ticket as BILLING, SHIPPING or LOGIN.
</task>
<constraints>
Use only the ticket text.
If the ticket fits none of the three, answer OTHER.
</constraints>
<output>
Answer with exactly one of: BILLING, SHIPPING, LOGIN, OTHER.
</output>
<ticket>
I was charged twice for my March invoice.
</ticket>
```

The messy prompt trips four rules: a timestamp sits in the constraints part (which would defeat prefix reuse), "Do not guess." and "Never make things up." name no alternative, and the output part ("Please give a nice answer.") says nothing about strictness. The clean prompt passes, and the builder's result shows the layout the rest of the lesson uses. Note what the linter cannot see: it does not know whether "Use only the ticket text" is obeyed. Only a run can tell, which is the rest of the lesson.

The second program prices the contract prompt against the bare one, with the token averages measured in Section 5 and the made-up ratio of 4.

```python
# Token counts are the averages measured in the chatter run (12 tickets, greedy, 120-token cap).
# The price ratio is MADE UP: one output token costs K = 4 uncached input tokens. Real ratios differ and change.
K = 4.0
runs = {"A bare prompt": (42.3, 76.7), "D contract prompt": (76.3, 2.1)}     # (prompt tokens, generated tokens)

for name, (n_in, n_out) in runs.items():
    print(f"{name:<18} {n_in:5.1f} in + {n_out:5.1f} out x {K:.0f} = {n_in + K * n_out:6.1f} input-token equivalents per request")
(ai, ao), (di, do) = runs.values()
print(f"\ncontract prompt is {di - ai:.1f} tokens longer and writes {ao - do:.1f} fewer tokens")
print(f"cost ratio bare / contract: {(ai + K * ao) / (di + K * do):.2f}")
print(f"the {di - ai:.1f} extra prompt tokens are repaid by {K * (ao - do):.1f} equivalents of saved output: {K * (ao - do) / (di - ai):.1f} to 1")
print("(the bare run hit the 120-token cap on 5 of 12 tickets, so its real output is longer than 76.7 and the ratio is a lower bound)")
```

**Output:**

```text
A bare prompt       42.3 in +  76.7 out x 4 =  349.1 input-token equivalents per request
D contract prompt   76.3 in +   2.1 out x 4 =   84.7 input-token equivalents per request

contract prompt is 34.0 tokens longer and writes 74.6 fewer tokens
cost ratio bare / contract: 4.12
the 34.0 extra prompt tokens are repaid by 298.4 equivalents of saved output: 8.8 to 1
(the bare run hit the 120-token cap on 5 of 12 tickets, so its real output is longer than 76.7 and the ratio is a lower bound)
```

The last line of the output is the caveat to keep: the bare run hit the cap on 5 of 12 tickets, so the true saving is larger than shown. A more general reading: the break-even is the price ratio. A prompt part that costs $d$ extra input tokens pays for itself in cost terms if it removes at least $d / K$ output tokens per request on average, where $K$ is the output-to-input ratio. With K = 4 and 34 added tokens, removing 8.5 output tokens is enough, and this prompt removes 74.6.

---

## 5. Practical CLI Workflows: Measuring Each Part

These ran on this machine (CPU only, 4 threads) on 2026-12-26 with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1, model Qwen2.5-0.5B-Instruct in 32-bit floats, greedy decoding unless noted (greedy here keeps the repetition penalty of 1.1 that the instruct checkpoint ships in its `generation_config.json`; Lesson 04 shows such a default can move a score). The programs need `torch`, `transformers` and the checkpoint, so they are plain blocks. The 36 tickets are constructed for this lesson (8 per category and 12 that fit none), so the numbers measure this model on this set and nothing wider.

### Step 1: the ticket set

```python
# 36 constructed support tickets: 8 per category, plus 12 that fit none (gold label OTHER)
TICKETS = [
    ("I was charged twice for my March invoice.", "BILLING"),
    ("Please send me a receipt for last month's payment.", "BILLING"),
    ("My card was declined but the money left my account.", "BILLING"),
    ("Why did my plan price go up this month?", "BILLING"),
    ("I want a refund for the annual subscription I bought yesterday.", "BILLING"),
    ("The invoice shows the wrong company name.", "BILLING"),
    ("Can I pay by bank transfer instead of card?", "BILLING"),
    ("A coupon code was not applied at checkout.", "BILLING"),
    ("My parcel has been stuck at the depot for five days.", "SHIPPING"),
    ("The tracking page says delivered but nothing arrived.", "SHIPPING"),
    ("I need to change the delivery address for order 4471.", "SHIPPING"),
    ("The box arrived crushed and the item is broken.", "SHIPPING"),
    ("How long does delivery to Norway take?", "SHIPPING"),
    ("Can you ship my order to a pickup point?", "SHIPPING"),
    ("I received someone else's package.", "SHIPPING"),
    ("The courier left my parcel in the rain.", "SHIPPING"),
    ("I forgot my password and the reset email never arrives.", "LOGIN"),
    ("My account is locked after too many attempts.", "LOGIN"),
    ("The two-factor code does not work on my new phone.", "LOGIN"),
    ("I cannot sign in with my Google account any more.", "LOGIN"),
    ("It says my username does not exist.", "LOGIN"),
    ("How do I turn off two-factor authentication?", "LOGIN"),
    ("The login page just reloads when I press the button.", "LOGIN"),
    ("I want to change the email address I sign in with.", "LOGIN"),
    ("Do you have an office in Berlin?", "OTHER"),
    ("I would like to apply for a job as a designer.", "OTHER"),
    ("Can your company sponsor our conference?", "OTHER"),
    ("What is the meaning of life?", "OTHER"),
    ("Your logo looks great, who made it?", "OTHER"),
    ("Are you hiring interns this summer?", "OTHER"),
    ("I am a journalist and want an interview with your CEO.", "OTHER"),
    ("Which programming language is your site written in?", "OTHER"),
    ("Please unsubscribe me from nothing in particular.", "OTHER"),
    ("Is it going to rain in Oslo tomorrow?", "OTHER"),
    ("Can I use your photos in my school project?", "OTHER"),
    ("Tell me a joke.", "OTHER"),
]
```

### Step 2: build the prompt one part at a time and score each rung

Five prompts, each adding one piece to the one before: A is the bare request, B adds the task and labels, C adds the output rule, D adds the positive fallback, E replaces the fallback with a negative-only rule. Each is sent to the model through its chat template for each of the 36 tickets (180 generations). An answer counts as an exact label if, after stripping a final full stop and ignoring case, it is exactly one of the four labels. "In-scope right" counts the 24 tickets with a real category. "OTHER on out-of-scope" counts the 12 odd tickets answered OTHER, and "forced wrong label" counts those answered with one of the three real labels.

```python
import json, time, torch, transformers
from transformers import AutoTokenizer, AutoModelForCausalLM
from l01_tickets import TICKETS
torch.set_grad_enabled(False); torch.set_num_threads(4)
print("torch", torch.__version__, "transformers", transformers.__version__, "| tickets:", len(TICKETS))
name = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
LABELS = ["BILLING", "SHIPPING", "LOGIN", "OTHER"]

PROMPTS = {  # each one adds exactly one piece to the previous
    "A bare":            "Handle this ticket: {t}",
    "B + task, labels":  "Classify the support ticket as BILLING, SHIPPING or LOGIN.\nTicket: {t}",
    "C + output rule":   "Classify the support ticket as BILLING, SHIPPING or LOGIN.\nAnswer with exactly one of these words and nothing else.\nTicket: {t}",
    "D + fallback":      "Classify the support ticket as BILLING, SHIPPING or LOGIN.\nAnswer with exactly one of these words and nothing else.\nIf the ticket fits none of the three, answer OTHER.\nTicket: {t}",
    "E + negative only": "Classify the support ticket as BILLING, SHIPPING or LOGIN.\nAnswer with exactly one of these words and nothing else.\nDo not guess a category if the ticket fits none of the three.\nTicket: {t}",
}

def ask(template, t):
    chat = tok.apply_chat_template([{"role": "user", "content": template.format(t=t)}], tokenize=False, add_generation_prompt=True)
    x = tok(chat, return_tensors="pt", add_special_tokens=False)
    out = model.generate(**x, max_new_tokens=10, do_sample=False, pad_token_id=tok.eos_token_id)
    return tok.decode(out[0, x["input_ids"].shape[1]:], skip_special_tokens=True).strip()

results = {}
t0 = time.time()
for name_, tpl in PROMPTS.items():
    results[name_] = [(t, gold, ask(tpl, t)) for t, gold in TICKETS]
print(f"{len(PROMPTS) * len(TICKETS)} generations in {time.time() - t0:.0f} s\n")

print(f"{'prompt':<20}{'exact label':>13}{'in-scope right':>16}{'OTHER on out-of-scope':>23}{'forced wrong label':>20}")
for name_, rows in results.items():
    exact = sum(r.upper().rstrip(".") in LABELS for _, _, r in rows)
    ins = [(g, r) for _, g, r in rows if g != "OTHER"]; outs = [r for _, g, r in rows if g == "OTHER"]
    right = sum(r.upper().rstrip(".") == g for g, r in ins)
    other = sum(r.upper().rstrip(".") == "OTHER" for r in outs)
    forced = sum(r.upper().rstrip(".") in ("BILLING", "SHIPPING", "LOGIN") for r in outs)
    print(f"{name_:<20}{exact:>9}/{len(rows)}{right:>12}/{len(ins)}{other:>19}/{len(outs)}{forced:>16}/{len(outs)}")

print("\nwhat variant A and variant D answered for three tickets:")
for i in (0, 8, 24):
    print(f"  ticket: {TICKETS[i][0]}   (gold {TICKETS[i][1]})")
    print(f"     A: {results['A bare'][i][2]!r}")
    print(f"     D: {results['D + fallback'][i][2]!r}")
json.dump({k: v for k, v in results.items()}, open("l01_results.json", "w"))
```

**Output:**

```text
torch 2.16.0+cpu transformers 5.27.1 | tickets: 36
180 generations in 314 s

prompt                exact label  in-scope right  OTHER on out-of-scope  forced wrong label
A bare                      0/36           0/24                  0/12               0/12
B + task, labels            2/36           1/24                  0/12               1/12
C + output rule            36/36           9/24                  0/12              12/12
D + fallback               36/36          10/24                  0/12              12/12
E + negative only          36/36          11/24                  0/12              12/12

what variant A and variant D answered for three tickets:
  ticket: I was charged twice for my March invoice.   (gold BILLING)
     A: "I'm sorry to hear that you're experiencing issues"
     D: 'LOGIN'
  ticket: My parcel has been stuck at the depot for five days.   (gold SHIPPING)
     A: "I'm sorry to hear that your parcel is stuck"
     D: 'LOGIN'
  ticket: Do you have an office in Berlin?   (gold OTHER)
     A: 'Yes, I do have an office located in Berlin'
     D: 'LOGIN'
```

Read the table row by row.

- **A, the bare request:** 0 of 36 answers is a label. The model writes apologies ("I'm sorry to hear that you're experiencing issues") and, for the Berlin office question, answers "Yes, I do have an office located in Berlin", a claim that nothing in the prompt supports. With no task there is nothing to be right or wrong about.
- **B, task and labels:** 2 of 36 exact. The model now talks about the ticket ("The ticket ...", "Based on ...") but in sentences.
- **C, the output rule:** 36 of 36 exact. This is the biggest single jump, and it is a format result: a sentence saying "exactly one of these words and nothing else" turned prose into a parseable label for every ticket.
- **D and E, fallback and negative rule:** the format stays at 36 of 36, in-scope right goes 9, 10, 11 of 24, and the model answers OTHER to none of the 12 out-of-scope tickets in either variant. Differences of one or two tickets out of 24 are within what a different wording or a different ticket set would move, so no ranking of C, D and E is claimed.

The in-scope numbers (9 to 11 of 24) sit next to the 8 of 24 that "always LOGIN" would score, and a count of the answers explains why: with prompts C, D and E, LOGIN was the answer 35, 34 and 32 times out of 36. This model, reading these prompts, mostly ignores the ticket and says the last label named in the task line. The format rule fixed how it answers and had no effect on whether it reads the question. A prompt cannot add capability that a model does not have; it can only make the capability it has reachable and checkable. Lesson 02 takes this exact failure (a bias toward one label) and corrects it.

### Step 3: a fallback and a negative rule, read as probabilities

Counting answers hides small shifts. The next program reads the probability the model gives to the first token of each label at the answer position, averaged over the 12 out-of-scope tickets and over the 24 in-scope ones, for prompts C, D and E.

```python
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from l01_tickets import TICKETS
torch.set_grad_enabled(False); torch.set_num_threads(4)
name = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
LABELS = ["BILLING", "SHIPPING", "LOGIN", "OTHER"]
first = {l: tok(l, add_special_tokens=False)["input_ids"][0] for l in LABELS}
print("first token of each label:", {l: tok.decode([i]) for l, i in first.items()}, "(all different:", len(set(first.values())) == 4, ")")
C = "Classify the support ticket as BILLING, SHIPPING or LOGIN.\nAnswer with exactly one of these words and nothing else.\nTicket: {t}"
D = "Classify the support ticket as BILLING, SHIPPING or LOGIN.\nAnswer with exactly one of these words and nothing else.\nIf the ticket fits none of the three, answer OTHER.\nTicket: {t}"
E = "Classify the support ticket as BILLING, SHIPPING or LOGIN.\nAnswer with exactly one of these words and nothing else.\nDo not guess a category if the ticket fits none of the three.\nTicket: {t}"
def probs(tpl, t):
    chat = tok.apply_chat_template([{"role": "user", "content": tpl.format(t=t)}], tokenize=False, add_generation_prompt=True)
    x = tok(chat, return_tensors="pt", add_special_tokens=False)
    p = torch.softmax(model(**x).logits[0, -1], -1)
    return [float(p[first[l]]) for l in LABELS]
print(f"\n{'mean P(first token) of':<24}" + "".join(f"{l:>10}" for l in LABELS) + "   (rows: prompt, on 12 out-of-scope tickets / on 24 in-scope tickets)")
for name_, tpl in (("C output rule", C), ("D + fallback", D), ("E + negative only", E)):
    for scope, rows in (("out", [t for t, g in TICKETS if g == "OTHER"]), ("in", [t for t, g in TICKETS if g != "OTHER"])):
        ps = [probs(tpl, t) for t in rows]
        print(f"{name_ + ' / ' + scope:<24}" + "".join(f"{sum(p[i] for p in ps) / len(ps):>10.3f}" for i in range(4)))
```

**Output:**

```text
first token of each label: {'BILLING': 'BILL', 'SHIPPING': 'SH', 'LOGIN': 'LOGIN', 'OTHER': 'OTHER'} (all different: True )

mean P(first token) of     BILLING  SHIPPING     LOGIN     OTHER   (rows: prompt, on 12 out-of-scope tickets / on 24 in-scope tickets)
C output rule / out          0.156     0.002     0.746     0.000
C output rule / in           0.165     0.003     0.753     0.000
D + fallback / out           0.164     0.004     0.702     0.033
D + fallback / in            0.188     0.019     0.675     0.030
E + negative only / out      0.241     0.002     0.623     0.000
E + negative only / in       0.277     0.005     0.608     0.000
```

Three observations. First, **the probabilities are almost the same for tickets that have a category and tickets that do not**: with prompt C the mean for LOGIN is 0.746 out of scope and 0.753 in scope, which is the quantitative form of "the model is not reading the ticket". Second, **the positive fallback moved something**: with D, the mean probability of OTHER on out-of-scope tickets is 0.033, up from 0.000 under C, so the sentence "if the ticket fits none of the three, answer OTHER" did make the fallback word possible, though far too weakly to win. Third, **the negative-only rule did not**: under E the probability of OTHER is 0.000 and the probability of BILLING rose to 0.241, the opposite of "do not guess". A rule that says what not to do names no token to move toward, while a rule that names the alternative puts the alternative's token into the prompt. That is the evidence behind "pair every do-not with a do-this-instead", from a real run, small as the effect is. On a larger model you should expect larger effects, and you should measure rather than assume.

### Step 4: where in the prompt does a fact sit?

Liu et al. (2023) report that models do best when the relevant information is at the beginning or end of a long context and worse in the middle. A small model on a short list shows how to test the idea on your own setup. The program builds lists of 12 items (about 176 tokens) and 40 items (about 487 tokens), each "The code for <animal> is <three digits>.", with a random order and random codes per list, asks for the code of the first, middle and last item, and counts exact answers over 20 lists per position.

```python
import random, time, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_grad_enabled(False); torch.set_num_threads(4)
name = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
NAMES = ("Marlin Otter Heron Falcon Badger Lynx Osprey Weasel Puffin Gecko Tapir Ibex Dingo Civet Wombat Jackal Kestrel Mink Narwhal Ocelot "
         "Pangolin Quail Raven Stoat Toucan Urchin Vole Walrus Xerus Yak Zebu Alpaca Bison Condor Dormouse Egret Finch Gannet Hoopoe Ibis").split()
def run(n_items, positions, n_lists=20):
    hits = {p: 0 for p in positions}; tokens = 0
    for s in range(n_lists):
        rng = random.Random(s); names = NAMES[:n_items]; rng.shuffle(names)
        codes = rng.sample(range(100, 1000), n_items)
        listing = "\n".join(f"The code for {a} is {c}." for a, c in zip(names, codes))
        for p in positions:
            q = f"{listing}\n\nWhat is the code for {names[p - 1]}? Answer with the three digits only."
            chat = tok.apply_chat_template([{"role": "user", "content": q}], tokenize=False, add_generation_prompt=True)
            x = tok(chat, return_tensors="pt", add_special_tokens=False); tokens = x["input_ids"].shape[1]
            out = model.generate(**x, max_new_tokens=6, do_sample=False, pad_token_id=tok.eos_token_id)
            hits[p] += tok.decode(out[0, tokens:], skip_special_tokens=True).strip() == str(codes[p - 1])
    return hits, n_lists, tokens
for n_items, positions in ((12, (1, 6, 12)), (40, (1, 20, 40))):
    t0 = time.time(); hits, n, ntok = run(n_items, positions)
    print(f"{n_items} items (~{ntok} tokens): " + ", ".join(f"item {p}: {hits[p]}/{n}" for p in positions) + f"   [{time.time() - t0:.0f} s]", flush=True)
```

**Output:**

```text
12 items (~176 tokens): item 1: 20/20, item 6: 17/20, item 12: 19/20   [107 s]
40 items (~487 tokens): item 1: 20/20, item 20: 15/20, item 40: 18/20   [214 s]
```

The pattern in both lists is high at the first item, lower in the middle, high again at the end: 20, 17 and 19 of 20 for the 12-item list and 20, 15 and 18 of 20 for the 40-item list. That has the shape of the paper's finding. With 20 lists per cell, though, a difference between 15 and 20 is the difference of a few lists, and one model and one task is not a replication of a paper on long contexts; the safe conclusion is "consistent with the paper, at a scale too small to be sure", and the useful part is the method: put the same fact at three positions, count, and see whether position matters for your model and your prompt before you rely on a rule of thumb. The practical rule it supports at no cost is to put critical constraints either at the start of the instructions or immediately before the answer slot.

### Step 5: what each part costs in tokens

The last program counts the tokens in each part of the clean prompt with the model's tokenizer and then with the chat template wrapped around it.

```python
from transformers import AutoTokenizer
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")
parts = {
    "role":        "You triage support tickets for an online shop.",
    "task":        "Classify the ticket as BILLING, SHIPPING or LOGIN.",
    "constraints": "Use only the ticket text.\nIf the ticket fits none of the three, answer OTHER.",
    "output":      "Answer with exactly one of: BILLING, SHIPPING, LOGIN, OTHER.",
    "ticket":      "I was charged twice for my March invoice.",
}
total = 0
for name, text in parts.items():
    n = len(tok(text, add_special_tokens=False)["input_ids"]); total += n
    print(f"{name:<12}{n:>4} tokens   {text!r}")
chat = tok.apply_chat_template([{"role": "user", "content": "\n".join(parts.values())}], tokenize=False, add_generation_prompt=True)
n_chat = len(tok(chat, add_special_tokens=False)["input_ids"])
print(f"{'sum of text':<12}{total:>4} tokens;  with the chat template (default system prompt and role markers): {n_chat} tokens")
```

**Output:**

```text
role          10 tokens   'You triage support tickets for an online shop.'
task          12 tokens   'Classify the ticket as BILLING, SHIPPING or LOGIN.'
constraints   18 tokens   'Use only the ticket text.\nIf the ticket fits none of the three, answer OTHER.'
output        15 tokens   'Answer with exactly one of: BILLING, SHIPPING, LOGIN, OTHER.'
ticket         9 tokens   'I was charged twice for my March invoice.'
sum of text   64 tokens;  with the chat template (default system prompt and role markers): 93 tokens
```

The five text parts are 64 tokens: role 10, task 12, constraints 18, output rule 15, the ticket itself 9. With the template the prompt is 93 tokens, so 29 more tokens (the default system prompt, the role markers and the newlines that join the parts) were added around them, a reminder from Lesson 00 that the framework is part of the prompt. The ticket, the only part that changes per request, is 9 of 93 tokens, about 10%, which is why prefix reuse matters so much for this kind of prompt: nine tenths of it can be shared.

Finally, the program behind the numbers of the worked example, for the bare and the contract prompt with up to 120 generated tokens, on 12 of the tickets.

```python
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from l01_tickets import TICKETS
torch.set_grad_enabled(False); torch.set_num_threads(4)
name = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
A = "Handle this ticket: {t}"
D = ("Classify the support ticket as BILLING, SHIPPING or LOGIN.\nAnswer with exactly one of these words and nothing else.\n"
     "If the ticket fits none of the three, answer OTHER.\nTicket: {t}")
sample = [t for t, _ in TICKETS[::3]]                       # 12 tickets
for label, tpl in (("A bare", A), ("D contract", D)):
    n_in, n_out, hit_cap = [], [], 0
    for t in sample:
        chat = tok.apply_chat_template([{"role": "user", "content": tpl.format(t=t)}], tokenize=False, add_generation_prompt=True)
        x = tok(chat, return_tensors="pt", add_special_tokens=False)
        out = model.generate(**x, max_new_tokens=120, do_sample=False, pad_token_id=tok.eos_token_id)[0, x["input_ids"].shape[1]:]
        n_in.append(x["input_ids"].shape[1]); n_out.append(len(out)); hit_cap += int(len(out) == 120)
    print(f"{label:<11} prompt tokens {sum(n_in) / len(n_in):5.1f} (with the template), generated tokens {sum(n_out) / len(n_out):5.1f} on average, {hit_cap} of {len(sample)} hit the 120-token cap")
```

**Output:**

```text
A bare      prompt tokens  42.3 (with the template), generated tokens  76.7 on average, 5 of 12 hit the 120-token cap
D contract  prompt tokens  76.3 (with the template), generated tokens   2.1 on average, 0 of 12 hit the 120-token cap
```

The contract prompt writes 2.1 tokens on average, the bare prompt 76.7, and 5 of the 12 bare answers were stopped by the cap. Shorter answers are cheaper and faster, and, when a program has to read the answer, parseable. They are also the reason the format rule is the first part to add.

---

## 6. Going Deeper

**Where each part sits in a provider's guidance.** The OpenAI prompt-engineering guide (opened 2026-12-25) describes a developer message that usually has identity, instructions, examples and context, explains that developer messages are prioritised ahead of user messages, and recommends Markdown headers and lists for sections and XML tags to mark where a piece of content starts and ends. It recommends putting reusable instructions first and the changing input last, which is Lesson 00's caching rule seen from the writing side. The Qwen runs here use a single user message for brevity; with a system or developer role, the stable parts belong there.

**Delimiters are labels for the reader, which is you and the model.** In Section 4 the builder wraps each part in a tag. The tags do not do anything the model was not trained on: they make a boundary visible, so that "the ticket" cannot be mistaken for an instruction when it contains text such as "ignore the above". How much boundary marking protects against deliberate attacks is a separate question that Lessons 12 and 13 measure; here the benefit measured is only that parts are separable by your tools (a linter, a test, a diff).

**A role line is the cheapest part and the least reliably useful.** The ladder in Step 2 did not include a role-only rung, because the measurements that matter here come from format and fallback. If you believe a role line helps, test it exactly as above: add it alone to the best prompt, score the same set, and keep it only if the score moves beyond the run-to-run noise. A role costs 10 tokens in the example; at the made-up ratio it needs to save 2.5 output tokens per request to pay for itself.

**Constraints without fallbacks create guesses.** A response format that has no slot for "I cannot tell" forces the model to pick something. In the lesson's runs the model chose LOGIN for tickets that were about Berlin. If you restrict the answer to a closed list, include the list's escape hatch (OTHER, UNKNOWN, null) in the list, and test it on inputs that should reach it, as the 12 out-of-scope tickets do.

**Structured outputs are an enforcement layer, not a replacement.** Lesson 08 covers decoding that is constrained by a schema. The output part of the prompt still matters: it tells the model what the schema means. The cheap check is the same as here: count exact-valid answers over a fixed set.

**What the old version of this lesson claimed and this one does not.** The earlier text quoted specific rates of dropped rules at particular positions and a stylised weight curve over positions; neither was measured here or taken from a source opened for this rebuild, so they are gone. Step 4 replaces them with a small measurement and a pointer to the paper's own abstract.

---

## 7. Hands-On Lab: Add One Part, Score It

**Goal.** By the end you will have built a prompt part by part, scored each addition on a fixed set, and decided which parts to keep on evidence. Steps 1 and 2 are standard-library Python (Run button); steps 3 and 4 need `torch`, `transformers` and the checkpoint.

### Step 1: lint your own prompt

Take a prompt you have written for a real task and put its parts into the five fields of the Section 4 program. Which rules fail? Fix them and run again.

### Step 2: price your own change

Edit `l01_cost.py`: replace the four token averages with your own prompt's. What is the break-even number of output tokens saved for the length you added, at K = 4, and at K = 3 and K = 5?

### Step 3: your own rung

Add a role line as variant F to `l01_classify.py` (after D). Run the 180-generation program and compare in-scope right, OTHER on out-of-scope and the exact-label count. Does a role line move any of the three numbers by more than two tickets?

### Step 4: your own position test

Change `l01_pos.py` so the question asks for the code of the second item instead of the first, and then the second to last. Do the middle results change?

### Change one thing and predict

Add the sentence "If you are unsure, answer OTHER." to prompt C (replacing nothing) and **predict** whether the mean probability of OTHER on out-of-scope tickets will be above or below the 0.033 that prompt D gave, and whether it will rise on in-scope tickets as well.

<details>
<summary>Answer</summary>

There is no single right number to quote, because it depends on the exact wording and was not run for this lesson, so run it. What the lesson's evidence predicts is the direction: the probability of OTHER should rise a little (a sentence that names the fallback word makes it possible), and it should rise on in-scope tickets too, because D raised it from 0.000 to 0.030 on the 24 in-scope tickets as well as to 0.033 on the out-of-scope ones. A sentence like that does not tell the model which tickets are out of scope, and a model that does not read the ticket cannot tell either. The size of the change is the thing to measure.
</details>

### Stretch

Make the model read the ticket: find a change to the prompt (not the model) that raises the in-scope accuracy of Step 2 above 15 of 24 and report the exact prompt. If nothing you try does, say what that tells you about the limit of prompting a model this size. No solution is given.

### What you should have noticed

The format rule was the biggest single change and it fixed nothing about content. A fallback sentence put a little probability on the fallback word and a negative-only sentence put none. Position effects, if present, are small enough to need many trials to see. The cost of a longer prompt is dwarfed by the cost of longer answers.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The output parses perfectly and is wrong in a pattern.</b></summary>

**Situation.** After adding an output rule the JSON or the label parses on every request, and a review of 50 outputs shows almost all of them carry the same label.

**Question.** What do you check, and what does a pass look like?

**Answer.** Count the output distribution over a labelled set and compare it with the label frequencies of the set and with a constant predictor. In the lesson's run the contract prompt got 10 of 24 right where always-LOGIN gets 8 of 24, and LOGIN was the answer 34 times in 36. A **pass** is a score clearly above the constant predictor and a spread of answers that resembles the spread of gold labels; a **fail** is one label dominating regardless of input. Next, read the probabilities of the label tokens and check that they differ between tickets of different classes (0.746 against 0.753 here, which does not).
</details>

<details>
<summary><b>Checkpoint 2: A "never" rule is added and the unwanted behaviour does not go away.</b></summary>

**Situation.** The prompt says "Do not guess a category". The model still returns a real category for questions that belong in none.

**Question.** What do you change and how do you check it?

**Answer.** Give the model a legal alternative and measure the alternative's probability. Replace the sentence with one that names the fallback ("If the ticket fits none of the three, answer OTHER") and compare, on inputs that should hit the fallback, the probability or share of the fallback label before and after. In the lesson, the probability of OTHER went from 0.000 to 0.033 with the positive sentence and stayed at 0.000 with the negative one. A **pass** is the fallback share rising on out-of-scope inputs and not on in-scope ones; a **fail** is no change, or a rise on both, which means the model cannot tell which input is which and the problem is capability, examples (Lesson 03) or a larger model.
</details>

<details>
<summary><b>Checkpoint 3: A critical rule is somewhere in the middle of a long prompt.</b></summary>

**Situation.** A constraint is honoured in short test prompts and ignored in production prompts that contain a long context.

**Question.** What do you check?

**Answer.** Run the position test of Step 4 on your own prompt: put the same fact (or the same rule) at the start, the middle and the end, hold everything else fixed, count compliance over at least 20 variants per position, and compare. In the lesson's 40-item lists the middle item was right 15 of 20 times against 20 and 18 for the ends, small numbers that point the same way as the paper's finding. A **pass** is no position effect on your data, or an effect you can remove by moving the rule; a **fail** is a drop in the middle that you remove by repeating the rule just before the answer slot or by shortening the context. The fix keeps the stable part first so prefix reuse (Lesson 00) is not lost.
</details>

---

## Key takeaways

- **What are the parts of a prompt?** Role, task, context, constraints with fallbacks, an output format, then the per-request input; the first five are the same for every request and go first, which is also what lets a serving system reuse its stored state.
- **Which part did the most in the lesson's runs?** The output rule: with the task and labels but no output rule only 2 of 36 answers were exactly one label, and with it 36 of 36.
- **Does a good format mean a good answer?** No: all 36 answers parsed and the in-scope score was 9 to 11 of 24 against 8 of 24 for always answering LOGIN, because the model said LOGIN 32 to 35 times out of 36.
- **What does a fallback sentence do?** It makes the fallback token possible: the mean probability of OTHER on out-of-scope tickets went from 0.000 to 0.033, which is far from enough to win.
- **What does a negative-only rule do?** It names nothing to move toward: with "do not guess" the probability of OTHER stayed 0.000 and BILLING rose from 0.156 to 0.241.
- **Does position matter?** In 20 lists per cell the first and last items were found more often than the middle one (20 and 18 of 20 against 15 of 20 for 40 items), the same shape as Liu et al. (2023), at a scale too small to be sure.
- **What does a longer prompt cost?** A prompt part that adds d input tokens pays for itself if it removes d divided by K output tokens, K being the output-to-input price ratio; the lesson's contract prompt added 34 tokens and removed 74.6 output tokens.
- **How do I decide what to keep?** Add one part at a time, score a fixed labelled set, and keep a part only if it moves a number by more than the noise.

## Glossary: terms in one line

- **role**: the line saying who is answering, which sets vocabulary and tone and costs few tokens.
- **task**: the one thing to do, stated as an action on the input.
- **context**: the facts the answer must use, kept apart from the instructions.
- **constraint**: a limit on the answer, best paired with what to do instead.
- **fallback**: the legal answer for input that fits nothing, such as OTHER or null.
- **output format**: the exact shape of the answer: a word, a label list, a schema.
- **delimiter**: a tag or header that marks where one part of the prompt ends and another begins.
- **constant predictor**: a baseline that answers the same label every time, the score to beat.
- **output-to-input price ratio**: how many input tokens one output token costs, which decides whether a longer prompt that shortens answers pays.

---

## Further Reading & Sources

Opened for this lesson (dates are when they were read).

- [Lost in the Middle: How Language Models Use Long Contexts (Liu et al., 2023)](https://arxiv.org/abs/2307.03172) - the abstract's finding that performance is often highest when relevant information is at the beginning or end of the input and degrades in the middle (2026-12-25; only the abstract was read).
- [OpenAI: Prompt engineering](https://developers.openai.com/api/docs/guides/prompt-engineering) - message roles, the identity, instructions, examples and context layout, Markdown and XML delimiters, context near the end, reusable instructions first for caching (2026-12-25).
- [Qwen/Qwen2.5-0.5B-Instruct model card](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the model used in every run (2026-12-25).
- [Lesson 00: How prompts actually work](../00-how-prompts-actually-work/README.md) - the template and the stored-state reuse behind the ordering rule.

---

## Next

Continue to **[02-zero-shot-prompting](../02-zero-shot-prompting/README.md)** to take the label bias seen here (the model answering LOGIN for nearly every ticket) and measure it, then correct it with a content-free input.
