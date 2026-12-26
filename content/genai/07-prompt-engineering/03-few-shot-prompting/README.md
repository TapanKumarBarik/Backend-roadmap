# Few-Shot Prompting

> **Difficulty**: Intermediate | **Estimated Time**: 85m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Few-Shot Prompting:**
> **Demonstrations are part of the input, so everything about them (which ones, how many, in what order, with which labels, in what layout) is a hyperparameter of the prompt, and a single run tells you almost nothing about the technique.** In the runs below, six demonstrations that were the same in every respect except their order scored anywhere from 8 to 21 of 24 on one small model, wrong labels cost 6 to 8 tickets, and the same demonstrations in the wrong layout for the model changed nothing at all. Report the mean over orders, never the best, build demonstration sets from a script, and check the layout against how the model was trained.

---

After this lesson you can say what demonstrations teach and what they cannot, run a few-shot sweep and read it against a zero-shot baseline, measure how much the order and the labels of your demonstrations matter on your own task, show why "I tried three orders and kept the best" inflates a score, pick the right layout for a base model and for a chat model, price static against retrieved demonstrations, and build a demonstration set in code with checks for class balance and trailing-label bias. The models are Qwen2.5-0.5B (base) and Qwen2.5-0.5B-Instruct on this machine's laptop GPU, on the 24 in-scope tickets of Lessons 01 and 02. They are small, so effects are large and easy to see; their numbers do not describe larger models.

## 1. The question this lesson answers

Zero-shot prompting gives the model an instruction. Few-shot prompting adds worked examples (the GPT-3 paper's term is in-context learning) and leaves the weights alone. Lesson 02 left a question open: when the instruction alone produces a biased or unstable answer, do examples fix it, and at what price? The questions to carry through the lesson:

1. What do demonstrations contribute: knowledge, or a description of the task?
2. How much of a few-shot result comes from which examples, how many, and in what order?
3. Do the labels in the demonstrations have to be right?
4. Which layout of demonstrations works for a base model and which for a chat model?
5. What does a demonstration cost in tokens, and what changes when the examples differ per request?

---

## 2. Visual Mental Models

### What a demonstration set is made of

```mermaid
flowchart TD
    D["Demonstration set"] --> S["Which examples"]
    D --> N["How many"]
    D --> O["Their order"]
    D --> L["Their labels"]
    D --> F["Their layout"]
```

Each box is a choice, and each choice is a source of variation that a single prompt hides. The Min et al. paper separates what demonstrations show a model into four things: the label space, the distribution of the input text, the overall format of the sequence, and the input-label mapping; the abstract states that ground-truth labels "are in fact not required" on the tasks they studied. The Lu et al. paper shows the order can "make the difference between near state-of-the-art and random guess performance". The runs in Section 5 test both claims on a small model rather than assuming them.

### Static demonstrations against demonstrations chosen per request

```mermaid
flowchart TD
    A["Static demonstrations"] --> B["Same prefix every request"]
    B --> C["Stored state reused"]
    D["Retrieved demonstrations"] --> E["Different prefix per request"]
    E --> F["Only the instructions reused"]
```

Choosing the examples most similar to each input (Liu et al. propose retrieving "semantically-similar" examples, and report that this beats random selection on several benchmarks) can raise quality, and it moves the demonstrations from the reusable prefix into the part that changes. Lesson 00's arithmetic prices that trade, and Section 4 computes it for this task.

---

## 3. Worked Example: Reporting the Best of a Few Orders

> [!NOTE]
> **A constructed scenario using measured numbers.** The 12 scores below are the real results of Section 5, Step 4 (12 random orders of the same six demonstrations, 24 test tickets). The scenario around them, a team choosing an order, is made up.

**Setup.** A team has six good demonstrations and must decide their order. Orders are cheap to try, so they try a few and keep the best, then report that score as "the few-shot accuracy". The 12 measured scores, sorted, are 8, 10, 11, 12, 13, 13, 14, 15, 19, 19, 20 and 21 of 24: the mean is 14.58 (61%) and the median 13.5.

**What the best-of-m rule does.** If the team draws m orders at random and keeps the best, the expected score they report is the expected maximum of m draws. With the 12 scores as the distribution, that is exactly computable: 14.58 for m = 1, 16.88 for m = 2, 18.08 for m = 3, 19.32 for m = 5 and 20.10 for m = 8, which is 84% of the tickets against the 61% that a prompt with an order chosen blindly delivers. Reporting the best of three orders overstates the expected accuracy by 3.5 tickets out of 24 even if the test set were infinitely large, because the number is chosen by looking at the test set. The program below reproduces these figures.

```python
import statistics
# The 12 scores (right of 24) measured in Step 2 for 12 random orders of the same six demonstrations.
scores = sorted([8, 10, 11, 12, 13, 13, 14, 15, 19, 19, 20, 21])
n = len(scores)
print(f"mean {statistics.mean(scores):.2f}, median {statistics.median(scores)}, min {scores[0]}, max {scores[-1]}")

def expected_best(m):
    """Exact expected maximum of m draws with replacement from the 12 scores."""
    return sum(v * ((i / n) ** m - ((i - 1) / n) ** m) for i, v in enumerate(scores, 1))

print("\nif you try m random orders and report the best one:")
for m in (1, 2, 3, 5, 8):
    print(f"  m = {m}: expected reported score {expected_best(m):5.2f} of 24 ({100 * expected_best(m) / 24:.0f}%)")
print(f"\nwhat an order picked blindly will score: {statistics.mean(scores):.2f} of 24 ({100 * statistics.mean(scores) / 24:.0f}%)")
```

**Output:**

```text
mean 14.58, median 13.5, min 8, max 21

if you try m random orders and report the best one:
  m = 1: expected reported score 14.58 of 24 (61%)
  m = 2: expected reported score 16.88 of 24 (70%)
  m = 3: expected reported score 18.08 of 24 (75%)
  m = 5: expected reported score 19.32 of 24 (81%)
  m = 8: expected reported score 20.10 of 24 (84%)

what an order picked blindly will score: 14.58 of 24 (61%)
```

**What to do.** Report the mean and the spread over many orders (the lesson's Step 4 does 12). If you need to choose an order, choose it on a development set, then measure on a separate test set that played no part in the choice. A small test set (24 tickets here) leaves individual scores uncertain by a few tickets in either direction, so differences of one or two tickets between two prompts are not evidence of anything.

---

## 4. Runnable Python Example: Building Demonstrations and Pricing Them

Both programs use only the standard library, so the Run button works. The first builds a balanced demonstration set from the pool and runs three checks a team can enforce in code: balanced labels, no duplicate text, and not ending on three identical labels (a pattern Section 5 shows has a large effect). The demonstration pool is the 12 constructed tickets of Section 5, four per label.

```python
from collections import Counter
DEMOS = {
    "BILLING":  ["My invoice lists a product I never ordered.", "Please cancel my subscription and stop charging my card.",
                 "The price at checkout was higher than the price in the ad.", "I need a copy of my tax invoice for last year."],
    "SHIPPING": ["Where is my order? It was due on Monday.", "The parcel went to my old address.",
                 "Half of my items were missing from the box.", "Can I get express delivery for an order I already paid for?"],
    "LOGIN":    ["I get an error when I try to verify my phone number.", "My password reset link has expired.",
                 "I can no longer open the app after the update.", "The site keeps logging me out every minute."],
}
def build(per_label, order):
    """Balanced demonstrations in a fixed, named order. 'rr' interleaves labels, 'grouped' puts each label's demos together."""
    pairs = {l: [(t, l) for t in DEMOS[l][:per_label]] for l in DEMOS}
    if order == "rr": return [pairs[l][i] for i in range(per_label) for l in DEMOS]
    return [p for l in DEMOS for p in pairs[l]]

def report(demos):
    c = Counter(l for _, l in demos); problems = []
    if max(c.values()) - min(c.values()) > 1: problems.append(f"unbalanced labels {dict(c)}")
    if len({t for t, _ in demos}) < len(demos): problems.append("duplicate demonstration text")
    tail = [l for _, l in demos[-3:]]
    if len(set(tail)) == 1: problems.append(f"the last three demonstrations all have the label {tail[0]}")
    return dict(c), problems

for per_label, order in ((2, "rr"), (2, "grouped"), (4, "grouped")):
    demos = build(per_label, order)
    counts, problems = report(demos)
    print(f"{len(demos)} demos, order {order:<8} labels in order: {[l[0] for _, l in demos]}  counts {counts}  problems: {problems or 'none'}")
```

**Output:**

```text
6 demos, order rr       labels in order: ['B', 'S', 'L', 'B', 'S', 'L']  counts {'BILLING': 2, 'SHIPPING': 2, 'LOGIN': 2}  problems: none
6 demos, order grouped  labels in order: ['B', 'B', 'S', 'S', 'L', 'L']  counts {'BILLING': 2, 'SHIPPING': 2, 'LOGIN': 2}  problems: none
12 demos, order grouped  labels in order: ['B', 'B', 'B', 'B', 'S', 'S', 'S', 'S', 'L', 'L', 'L', 'L']  counts {'BILLING': 4, 'SHIPPING': 4, 'LOGIN': 4}  problems: ['the last three demonstrations all have the label LOGIN']
```

The interleaved order (B S L B S L) and the grouped order with two per label pass, while the grouped order with four per label is flagged because its last three demonstrations all have the label LOGIN. The check cannot say whether the flagged order is bad for your model; Section 5 measures the effect of the last demonstrations on the one used here, and it is large.

The second program prices demonstrations. The token sizes are those measured in Lesson 02 (24 tokens of instructions, 11 for the ticket, 17.2 per demonstration); the prices are made up (a reused token costs 0.10 of an uncached one, an output token 4.0, two output tokens per request) and the cache is assumed to find 95% of what could be reused.

```python
# Token sizes measured in Lesson 02: instructions 24 tokens, one ticket 11 tokens, one demonstration 17.2 tokens.
# MADE-UP price: one uncached input token = 1.00 unit, a reused token = 0.10 unit, one output token = 4.00 units (2 generated per request).
HEAD, QUERY, DEMO, OUT = 24, 11, 17.2, 2
REUSED, UNCACHED, OUT_PRICE, H = 0.10, 1.00, 4.00, 0.95        # H: share of the reusable prefix that is really found in the cache

def cost(prefix_tokens, other_tokens):
    return prefix_tokens * ((1 - H) * UNCACHED + H * REUSED) + other_tokens * UNCACHED + OUT * OUT_PRICE

print(f"{'k':>3} {'tokens':>7} {'static demos (prefix reused)':>30} {'retrieved demos (only the head reused)':>40}")
for k in (0, 2, 4, 8, 16):
    n = HEAD + k * DEMO + QUERY
    static = cost(HEAD + k * DEMO, QUERY)
    retrieved = cost(HEAD, k * DEMO + QUERY)
    print(f"{k:>3} {n:>7.0f} {static:>22.1f} units {retrieved:>28.1f} units")
print("\nper request; the output term is the same in both columns (2 tokens x 4 units = 8.0)")
```

**Output:**

```text
  k  tokens   static demos (prefix reused)   retrieved demos (only the head reused)
  0      35                   22.5 units                         22.5 units
  2      69                   27.5 units                         56.9 units
  4     104                   32.5 units                         91.3 units
  8     173                   42.4 units                        160.1 units
 16     310                   62.4 units                        297.7 units

per request; the output term is the same in both columns (2 tokens x 4 units = 8.0)
```

With static demonstrations the prefix (instructions plus demonstrations) is reused, so each extra demonstration adds 17.2 tokens at 0.145 of the full price, about 2.5 units: 22.5 units at k = 0 and 42.4 at k = 8. With retrieved demonstrations only the 24-token head is reused, and each extra demonstration costs its full 17.2: 160.1 units at k = 8, which is 3.8 times the static price. The same eight examples cost four times as much when they differ per request, and that bill buys whatever quality retrieval adds, which has to be measured against a static set of the same size, not assumed.

---

## 5. Practical CLI Workflows: Measuring What Demonstrations Do

These ran on this machine on 2026-12-26 with Python 3.13, `torch` 2.11.0 (CUDA build) on the RTX PRO 500 Blackwell laptop GPU, and `transformers` 5.27.1, in 32-bit floats. Each number comes from one run on one set of 24 test tickets (the in-scope tickets of Lesson 01, 8 per label). The demonstrations come from a separate pool of 12 constructed tickets that are not in the test set. In every program the answer is read from next-token probabilities, restricted to the first token of each label, as in Lesson 02. The programs need `torch`, `transformers` and the checkpoints, so they are plain blocks.

### Step 1: the demonstration pool and the evaluation helpers

```python
# 12 constructed demonstration tickets, 4 per label, none of them in the 24-ticket test set
DEMOS = {
    "BILLING":  ["My invoice lists a product I never ordered.", "Please cancel my subscription and stop charging my card.",
                 "The price at checkout was higher than the price in the ad.", "I need a copy of my tax invoice for last year."],
    "SHIPPING": ["Where is my order? It was due on Monday.", "The parcel went to my old address.",
                 "Half of my items were missing from the box.", "Can I get express delivery for an order I already paid for?"],
    "LOGIN":    ["I get an error when I try to verify my phone number.", "My password reset link has expired.",
                 "I can no longer open the app after the update.", "The site keeps logging me out every minute."],
}
```

The library below loads the instruct model, builds a prompt in two layouts, and scores a demonstration set on the 24 test tickets: the number right and the histogram of predictions. The "block" layout puts the demonstrations in one user message as `Ticket: ... Label: ...` text; the "chat" layout gives each demonstration as a user turn and an assistant turn, which is how chat models were trained to see conversations.

```python
import random, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from l01_tickets import TICKETS
from l03_demos import DEMOS
torch.set_grad_enabled(False)
dev = "cuda" if torch.cuda.is_available() else "cpu"
name = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32, use_kernels=False).to(dev).eval()   # use_kernels=False: this environment skips optional kernel downloads
LABELS = ["BILLING", "SHIPPING", "LOGIN"]
FIRST = [tok(l, add_special_tokens=False)["input_ids"][0] for l in LABELS]
TEST = [(t, g) for t, g in TICKETS if g != "OTHER"]                   # the same 24 tickets as lessons 01 and 02
HEAD = "Classify the support ticket as BILLING, SHIPPING or LOGIN.\nAnswer with exactly one of these words and nothing else.\n"

def demo_list(per_label):
    return [(DEMOS[l][i], l) for i in range(per_label) for l in LABELS]          # B S L B S L ...

def read(prompt_text=None, messages=None):
    msgs = messages or [{"role": "user", "content": prompt_text}]
    chat = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
    x = tok(chat, return_tensors="pt", add_special_tokens=False).to(dev)
    p = torch.softmax(model(**x).logits[0, -1], -1)[FIRST]
    return (p / p.sum()).tolist(), x["input_ids"].shape[1]

def block_prompt(demos, ticket):
    body = "".join(f"Ticket: {t}\nLabel: {g}\n\n" for t, g in demos)
    return HEAD + body + f"Ticket: {ticket}\nLabel:"

def chat_messages(demos, ticket):
    msgs = [{"role": "system", "content": HEAD.strip()}]
    for t, g in demos: msgs += [{"role": "user", "content": f"Ticket: {t}"}, {"role": "assistant", "content": g}]
    return msgs + [{"role": "user", "content": f"Ticket: {ticket}"}]

def evaluate(demos, style="block"):
    right, hist, ntok = 0, [0, 0, 0], 0
    for t, g in TEST:
        p, ntok = read(block_prompt(demos, t)) if style == "block" else read(messages=chat_messages(demos, t))
        k = max(range(3), key=lambda i: p[i]); hist[k] += 1; right += LABELS[k] == g
    return right, hist, ntok
```

### Step 2: does adding demonstrations help the chat model?

```python
from l03_lib import *
print("device:", dev, "| test tickets:", len(TEST), "(8 per label), demonstrations drawn from a separate pool of 12\n")
print(f"{'prompt':<34}{'prompt tokens':>14}{'right of 24':>13}   predictions BILL / SHIP / LOGIN")
for per_label in (0, 1, 2, 4):
    demos = demo_list(per_label)
    right, hist, ntok = evaluate(demos, "block")
    print(f"{f'{3 * per_label} demonstrations, one block':<34}{ntok:>14}{right:>10}/24   {hist[0]:>4} / {hist[1]:>4} / {hist[2]:>5}", flush=True)
demos = demo_list(2)
right, hist, ntok = evaluate(demos, "chat")
print(f"{'6 demonstrations, chat turns':<34}{ntok:>14}{right:>10}/24   {hist[0]:>4} / {hist[1]:>4} / {hist[2]:>5}")
```

**Output:**

```text
device: cuda | test tickets: 24 (8 per label), demonstrations drawn from a separate pool of 12

prompt                             prompt tokens  right of 24   predictions BILL / SHIP / LOGIN
0 demonstrations, one block                   69         8/24      0 /    0 /    24
3 demonstrations, one block                  121         8/24      0 /    0 /    24
6 demonstrations, one block                  165         8/24      0 /    0 /    24
12 demonstrations, one block                 271         8/24      0 /    0 /    24
6 demonstrations, chat turns                 191        14/24     18 /    3 /     3
```

For the chat model, the block layout did nothing: 8 of 24 and 24 LOGIN predictions with 0, 3, 6 and 12 demonstrations, while the prompt grew from 69 to 271 tokens. The model gave the same answer however many examples it was shown, and 8 of 24 is what always answering LOGIN scores. Moving the same six demonstrations into chat turns gave 14 of 24 with predictions spread across all three classes (18 BILLING, 3 SHIPPING, 3 LOGIN). The information was identical; the layout decided whether the model used it. For a chat model the demonstrations should look like earlier turns of a conversation, not like data pasted into the question.

### Step 3: a base model in plain text, the setting few-shot prompting came from

The same task on the base model, with no template and a plain-text layout (`Ticket: ...` / `Label: ...`). The label tokens read here begin with a space (` BILL`, ` SHIPPING`, ` LOGIN`) because the answer follows `Label:`.

```python
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from l01_tickets import TICKETS
from l03_demos import DEMOS
torch.set_grad_enabled(False)
dev = "cuda" if torch.cuda.is_available() else "cpu"
name = "Qwen/Qwen2.5-0.5B"                                            # the BASE model: no chat template, plain text continuation
tok = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32, use_kernels=False).to(dev).eval()
LABELS = ["BILLING", "SHIPPING", "LOGIN"]
FIRST = [tok(" " + l, add_special_tokens=False)["input_ids"][0] for l in LABELS]      # the answer follows "Label:" so it starts with a space
print("first tokens read:", [tok.decode([i]) for i in FIRST])
TEST = [(t, g) for t, g in TICKETS if g != "OTHER"]
HEAD = "Classify each support ticket as BILLING, SHIPPING or LOGIN.\n\n"

def run(per_label):
    demos = [(DEMOS[l][i], l) for i in range(per_label) for l in LABELS]
    body = "".join(f"Ticket: {t}\nLabel: {g}\n\n" for t, g in demos)
    right, hist = 0, [0, 0, 0]
    for t, g in TEST:
        x = tok(HEAD + body + f"Ticket: {t}\nLabel:", return_tensors="pt").to(dev)
        p = torch.softmax(model(**x).logits[0, -1], -1)[FIRST]
        k = int(p.argmax()); hist[k] += 1; right += LABELS[k] == g
    return right, hist, x["input_ids"].shape[1]

print(f"{'base model, plain text':<28}{'prompt tokens':>14}{'right of 24':>13}   predictions BILL / SHIP / LOGIN")
for per_label in (0, 1, 2, 4):
    right, hist, n = run(per_label)
    print(f"{f'{3 * per_label} demonstrations':<28}{n:>14}{right:>10}/24   {hist[0]:>4} / {hist[1]:>4} / {hist[2]:>5}", flush=True)
```

**Output:**

```text
first tokens read: [' BILL', ' SHIPPING', ' LOGIN']
base model, plain text       prompt tokens  right of 24   predictions BILL / SHIP / LOGIN
0 demonstrations                        29        18/24     10 /    5 /     9
3 demonstrations                        81        16/24      4 /    4 /    16
6 demonstrations                       125        17/24      7 /    3 /    14
12 demonstrations                      231        19/24     12 /    3 /     9
```

Three things stand out. First, the base model in plain text scores 18 of 24 with no demonstrations at all, with predictions spread (10, 5, 9), against 8 of 24 for the chat model with no demonstrations in Step 2: the choice of model and layout moved the baseline by ten tickets before a single demonstration was added. Second, the demonstrations did not help: 16, 17 and 19 of 24 with 3, 6 and 12 demonstrations, against 18 with none, and with 24 test tickets, differences of this size are within noise. Third, ` SHIPPING` is one token with a leading space and does get predicted here (3 to 5 times), where the readout of Lesson 02 never chose `SH`; that does not prove the first-token explanation (the model and the layout also differ) but it is consistent with it. The sweep is a reminder that the right comparison for few-shot is a well-chosen zero-shot baseline, not a bad one.

### Step 4: order, labels and the last demonstration

Six demonstrations (two per label, from the pool) on the base model. Test one: 12 random orders of the same six. Test two: the same six tickets with their labels correct, shuffled (6 draws) and each moved to the next class. Test three: where the demonstrations of one label are placed at the end, and a skewed mix.

```python
import random, statistics, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from l01_tickets import TICKETS
from l03_demos import DEMOS
torch.set_grad_enabled(False)
dev = "cuda" if torch.cuda.is_available() else "cpu"
name = "Qwen/Qwen2.5-0.5B"
tok = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32, use_kernels=False).to(dev).eval()
LABELS = ["BILLING", "SHIPPING", "LOGIN"]
FIRST = [tok(" " + l, add_special_tokens=False)["input_ids"][0] for l in LABELS]
TEST = [(t, g) for t, g in TICKETS if g != "OTHER"]
HEAD = "Classify each support ticket as BILLING, SHIPPING or LOGIN.\n\n"

def evaluate(demos):
    body = "".join(f"Ticket: {t}\nLabel: {g}\n\n" for t, g in demos)
    right, hist = 0, [0, 0, 0]
    for t, g in TEST:
        x = tok(HEAD + body + f"Ticket: {t}\nLabel:", return_tensors="pt").to(dev)
        k = int(torch.softmax(model(**x).logits[0, -1], -1)[FIRST].argmax()); hist[k] += 1; right += LABELS[k] == g
    return right, hist

demos = [(DEMOS[l][i], l) for i in range(2) for l in LABELS]           # 6 demonstrations, 2 per label

# 1. the same six demonstrations in 12 random orders
rng = random.Random(0); scores = []
for _ in range(12):
    d = demos[:]; rng.shuffle(d); scores.append(evaluate(d)[0])
print("order test: 12 random orders of the same 6 demonstrations")
print(f"  right of 24: {sorted(scores)}  min {min(scores)}, max {max(scores)}, mean {statistics.mean(scores):.1f}")

# 2. labels in the demonstrations: correct, shuffled, every label moved to the next class
print("\nlabel test: same 6 demonstration tickets, different labels")
print(f"  correct labels: {evaluate(demos)[0]}/24")
rng = random.Random(1); rs = []
for _ in range(6):
    labs = [g for _, g in demos]; rng.shuffle(labs); rs.append(evaluate([(t, l) for (t, _), l in zip(demos, labs)])[0])
print(f"  shuffled labels, 6 draws: {sorted(rs)}, mean {statistics.mean(rs):.1f}")
rot = {"BILLING": "SHIPPING", "SHIPPING": "LOGIN", "LOGIN": "BILLING"}
print(f"  every label moved to the next class: {evaluate([(t, rot[g]) for t, g in demos])[0]}/24")

# 3. what the last demonstrations and the label mix do
print("\nbias test: predictions BILL / SHIP / LOGIN with 6 demonstrations")
for last in LABELS:
    d = [x for x in demos if x[1] != last] + [x for x in demos if x[1] == last]        # both demonstrations of one label at the end
    right, hist = evaluate(d); print(f"  {last:<8} demonstrations last: right {right:>2}/24, predictions {hist[0]:>2} / {hist[1]:>2} / {hist[2]:>2}")
skew = [(DEMOS["BILLING"][i], "BILLING") for i in range(4)] + [(DEMOS["SHIPPING"][0], "SHIPPING"), (DEMOS["LOGIN"][0], "LOGIN")]
right, hist = evaluate(skew); print(f"  4 BILLING, 1 SHIPPING, 1 LOGIN: right {right:>2}/24, predictions {hist[0]:>2} / {hist[1]:>2} / {hist[2]:>2}")
```

**Output:**

```text
order test: 12 random orders of the same 6 demonstrations
  right of 24: [8, 10, 11, 12, 13, 13, 14, 15, 19, 19, 20, 21]  min 8, max 21, mean 14.6

label test: same 6 demonstration tickets, different labels
  correct labels: 17/24
  shuffled labels, 6 draws: [8, 9, 9, 10, 11, 19], mean 11.0
  every label moved to the next class: 9/24

bias test: predictions BILL / SHIP / LOGIN with 6 demonstrations
  BILLING  demonstrations last: right 12/24, predictions  1 /  4 / 19
  SHIPPING demonstrations last: right  8/24, predictions  1 /  0 / 23
  LOGIN    demonstrations last: right 18/24, predictions  8 /  3 / 13
  4 BILLING, 1 SHIPPING, 1 LOGIN: right  8/24, predictions  0 /  0 / 24
```

**Order.** The same six demonstrations scored from 8 to 21 of 24 across 12 orders (mean 14.6). Eight tickets is the score of always answering one label; 21 is 88%. This is the Lu et al. observation (order can mean the difference between near state-of-the-art and a random guess) reproduced at small scale. The default round-robin order of the Step 3 sweep scored 17, in the middle of the spread, so the 6-demonstration result of Step 3 sits in the order lottery and should be read with it.

**Labels.** With correct labels the default order gives 17 of 24. With the labels shuffled among the six demonstrations, six draws gave 8, 9, 9, 10, 11 and 19 (mean 11.0), and moving every label to the next class gave 9. So in this small base model on this task, wrong labels cost about six to eight tickets on average, with one lucky shuffle (19) that probably reflects an order effect, since a shuffle changes the order of labels as well as their correctness. This is the opposite of the headline of Min et al., whose abstract reports that ground-truth demonstrations "are in fact not required" and that random labels barely reduce performance. The two results are not in conflict about the paper, because the paper's setting (which models, which tasks) differs from this one and only its abstract was read for this lesson; what the run shows is that you cannot assume label correctness is irrelevant for your model and your task. Measure it, as above, before you decide how carefully to check your labels.

**The last demonstration.** With both BILLING demonstrations last, 19 of 24 predictions were LOGIN (12 right); with SHIPPING last, 23 LOGIN (8 right); with LOGIN last, 8 BILLING, 3 SHIPPING and 13 LOGIN (18 right). The skewed set (four BILLING demonstrations, then one SHIPPING, then one LOGIN) gave 24 LOGIN predictions: the single last demonstration was LOGIN, and the four BILLING examples before it did not move the answer. The majority label did not dominate here; the last label did. That is the recency pattern of Lesson 02 again, now caused by the demonstrations rather than by the instruction.

---

## 6. Going Deeper

**What the papers say, from their abstracts (all opened 2026-12-25).** Brown et al. (2020) describe GPT-3 as applied "without any gradient updates or fine-tuning". Min et al. (2022) report that ground-truth demonstrations are not required and that demonstrations show the label space, the input text distribution and the format. Lu et al. (2022) report that sample order can decide between near state-of-the-art and random-guess performance. Liu et al. (2021) report that retrieving examples semantically similar to a test sample beats random selection on several benchmarks, most on table-to-text generation and open-domain question answering. Zhao et al. (2021), from Lesson 02, report that results depend on format, examples and their order, and that contextual calibration reduces the variance. These are claims about specific models and tasks; only the order claim is reproduced here, and the label claim is not.

**A mechanism candidate, with its strength stated.** Olsson et al. (2022) call induction heads attention heads that implement a simple algorithm to complete token sequences (see an A followed by B earlier, and when A appears again, predict B). Their abstract presents the link to in-context learning as strong, causal evidence for small attention-only models and correlational evidence for larger models with MLPs, and calls the overall case preliminary and indirect. A few-shot prompt is a sequence full of "ticket, then label" pairs, so a pattern-completing circuit is a natural candidate for what is being used; this lesson did not look inside the model and does not test it.

**Why layout is a model property.** The base model scored 18 of 24 on plain text with no examples while the chat model, given a block of text, ignored every demonstration. Chat models are tuned so that earlier turns carry the conversation, and the template matters (Lesson 00). When in doubt, give a chat model its demonstrations as turns, and a base model as running text.

**Selection and order are hyperparameters.** The practical rules that follow from Step 4: build the set in code, balance labels, fix the order in a named configuration so that it is part of the prompt version, test it on an order other than the one you tuned, and report a mean over orders. When you must choose an order, choose it on development data that is not the test data.

**Demonstrations are not a way to teach facts.** They show a task; they do not install knowledge. A demonstration that states a fact your model does not know teaches the form of the answer and can lead the model to produce plausible wrong facts in that form.

**What the old version of this lesson claimed and this one does not.** The earlier text contained a payroll incident with dollar figures and a simulation with invented accuracies; both are removed. The statement that random labels do not matter is attributed to its paper's abstract, with the caution that this lesson's measurement on a small model went the other way.

---

## 7. Hands-On Lab: Order, Labels and Layout on Your Own Task

**Goal.** By the end you will have measured the spread of your own few-shot prompt over orders, checked whether label correctness matters for your model, and chosen a layout for your model type. Steps 1 and 2 are standard-library Python (Run button); steps 3 and 4 need `torch`, `transformers` and a checkpoint (a CPU is enough, with fewer permutations).

### Step 1: best of m

Run `l03_pick.py`. Replace the scores by your own measured scores from Step 3 and print the expected reported score for m = 1, 3 and 8. How large is the inflation for your task?

### Step 2: balance and trailing labels

Change `l03_build.py` to build 4 demonstrations per label in round-robin order and in a random order of your choice (set the seed). Which pass the checks? Add a fourth check of your own (for example "no two identical labels adjacent") and say whether it helps or only complicates.

### Step 3: your own spread

In `l03_order.py`, change the number of random orders from 12 to 24 and report the new min, max and mean. Does the mean move by more than a ticket? Is the order of 17 from the Step 3 sweep still in the middle?

### Step 4: layout

Run `l03_sweep.py` against the base model (not the chat template) and `l03_base.py` against the instruct model. Does either work as well as the setting it was written for?

### Change one thing and predict

Rerun the order test with 12 demonstrations in place of 6 (4 per label, 12 random orders). **Predict** whether the spread between the best and the worst order will get wider or narrower than 13 tickets (8 to 21), and whether the mean will go above or below the 14.6 of the six-demonstration case.

<details>
<summary>Answer</summary>

Run it, because the lesson did not. The reasoning to test: with more demonstrations the order of any single one matters less, so the spread between orders should narrow, and the Step 3 sweep suggests the mean rises a little (19 of 24 for 12 demonstrations in the default order, against 17 for six). Both are predictions about one small model; the instructive result is how much of the narrowing, if any, you see in 12 orders.
</details>

### Stretch

Find a demonstration set of six or fewer (any tickets you write) for which the mean over 12 random orders is above 20 of 24 on the base model. Report the mean, the min and the max. No solution is given.

### What you should have noticed

The baseline mattered more than the demonstrations: a plain-text base model with no examples beat the chat model with twelve. The order mattered more than the number of examples. The last demonstration pulled the answers toward its label. Wrong labels hurt this model. And the best of a few orders is a flattering number.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: Few-shot looked great in the notebook and is average in production.</b></summary>

**Situation.** A notebook run on 24 examples gave a high score; on live traffic the same prompt is much worse.

**Question.** What do you check?

**Answer.** First, how the order was chosen: if it was selected on the same examples that were scored, the number is the best of several draws (Section 3: 20.10 expected for the best of 8 against a blind mean of 14.58). Rerun with 12 or more random orders on a held-out set and report the mean, min and max. A **pass** is a mean that holds on the held-out set and a spread you can live with; a **fail** is a large gap between the best order and the mean, or between the development score and the held-out score.
</details>

<details>
<summary><b>Checkpoint 2: Adding more demonstrations changes nothing.</b></summary>

**Situation.** A chat model gives the same answer to every ticket regardless of how many demonstrations the prompt carries.

**Question.** What do you check?

**Answer.** Print the exact string the model receives and check the layout against its training format. In the lesson the block layout gave 8 of 24 with 0, 3, 6 and 12 demonstrations (always LOGIN) and the chat-turn layout with six gave 14 of 24 with predictions across all classes. Also check that the baseline is fair: the base model in plain text scored 18 of 24 with none. A **pass** is a score that changes when you add demonstrations and a prediction histogram that spreads; a **fail** is a flat histogram regardless of k, which means the model is not using the demonstrations in that layout.
</details>

<details>
<summary><b>Checkpoint 3: The answers lean toward whichever label came last in the demonstrations.</b></summary>

**Situation.** Predictions follow the label of the final demonstration, and reordering changes the results.

**Question.** What do you check, and how do you fix it?

**Answer.** Run the bias test of Step 4: put each label's demonstrations last in turn and print the histogram, and run the skewed set. In the lesson a single trailing LOGIN demonstration produced 24 LOGIN predictions even after four BILLING demonstrations. Fix it by interleaving labels, choosing the order on development data, or averaging the readout over several orders and using the mean probability (Lesson 02's calibration also applies). A **pass** is a histogram that is stable under reordering; a **fail** is one that follows the last label.
</details>

---

## Key takeaways

- **What do demonstrations teach?** The task, not new facts: the label space, the input distribution and the format, with the mapping a debated fourth; the weights do not change.
- **Does order matter?** Enormously on the small model: the same six demonstrations scored from 8 to 21 of 24 over 12 orders (mean 14.6, median 13.5).
- **Why is "best of a few orders" misleading?** Choosing on the test set inflates the score: with the 12 measured scores, the best of three orders is expected to score 18.08 of 24 against a blind mean of 14.58.
- **Do labels need to be right?** In this small base model, yes: correct labels gave 17 of 24, shuffled labels averaged 11.0 and moved labels gave 9, although the Min et al. abstract reports ground-truth labels are not required in their setting.
- **Which layout works?** It depends on the model: the chat model ignored demonstrations in one text block (8 of 24 at every k) and used them as chat turns (14 of 24), while the base model worked in plain text.
- **Do more demonstrations always help?** No: the base model scored 18 of 24 with none, and 16, 17 and 19 with 3, 6 and 12, differences inside the noise of 24 tickets.
- **What does the last demonstration do?** It pulls the answers toward its label: a single trailing LOGIN demonstration gave 24 LOGIN predictions after four BILLING ones.
- **What do demonstrations cost?** 17.2 tokens each here; retrieved per request they cost about four times the static price (160.1 against 42.4 units at k = 8, with made-up prices).

## Glossary: terms in one line

- **few-shot prompting**: putting worked examples in the prompt and leaving the weights unchanged.
- **in-context learning**: the model doing a task from the prompt alone, with no weight update.
- **demonstration**: one example input with its answer, shown inside the prompt.
- **label space**: the set of allowed answers that the demonstrations reveal.
- **order sensitivity**: change in results caused only by reordering the same demonstrations.
- **recency effect**: answers drawn toward the label of the last demonstration.
- **static demonstrations**: the same examples for every request, so their stored state can be reused.
- **retrieved demonstrations**: examples chosen per request by similarity to the input, which cannot be cached as a prefix.
- **induction head**: an attention head that continues a pattern it has seen earlier in the sequence.

---

## Further Reading & Sources

Opened for this lesson (dates are when they were read; only the abstracts of these papers were read).

- [Language Models are Few-Shot Learners (Brown et al., 2020)](https://arxiv.org/abs/2005.14165) - GPT-3 applied without gradient updates or fine-tuning (2026-12-25).
- [Rethinking the Role of Demonstrations: What Makes In-Context Learning Work? (Min et al., 2022)](https://arxiv.org/abs/2202.12837) - ground-truth labels are not required; demonstrations show label space, input distribution and format (2026-12-25).
- [Fantastically Ordered Prompts and Where to Find Them (Lu et al., 2022)](https://arxiv.org/abs/2104.08786) - order can decide between near state-of-the-art and random guess performance (2026-12-25).
- [What Makes Good In-Context Examples for GPT-3? (Liu et al., 2021)](https://arxiv.org/abs/2101.06804) - retrieving semantically similar examples beats random selection on several benchmarks (2026-12-25).
- [In-context Learning and Induction Heads (Olsson et al., 2022)](https://arxiv.org/abs/2209.11895) - induction heads as a candidate mechanism, with the strength of the evidence stated in the abstract (2026-12-25).
- [Calibrate Before Use (Zhao et al., 2021)](https://arxiv.org/abs/2102.09690) - Lesson 02's source for format, example and order sensitivity.
- Models used: [Qwen/Qwen2.5-0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B) and [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct).

---

## Next

Continue to **[04-chain-of-thought](../04-chain-of-thought/README.md)** to move from examples of answers to examples of reasoning, and to measure what writing the steps out does on problems that need them.
