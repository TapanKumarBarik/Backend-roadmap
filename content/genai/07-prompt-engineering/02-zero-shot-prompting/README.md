# Zero-Shot Prompting

> **Difficulty**: Intermediate | **Estimated Time**: 80m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Zero-Shot Prompting:**
> **A zero-shot prompt gives the model an instruction and no examples, and what you get back is a probability for every possible next token, not a decision.** Before the probabilities are turned into a label they carry biases that have nothing to do with the input: the model leans toward the label named last, toward labels whose first token is common, and toward whatever the exact wording suggests. In the runs below, the same 24 tickets and the same model gave 8 to 13 correct answers across five wordings, and the predicted label flipped from LOGIN for 21 of the 24 tickets to BILLING for all 24 when one sentence changed. Read probabilities, not just text; test more than one wording and more than one label order; and calibrate or abstain when the margin is small.

---

After this lesson you can say what zero-shot prompting is and when it is the right first attempt, read the probabilities a model assigns to your label words instead of only its text, show that the label order and the wording of a prompt change the answers for the same inputs, calibrate a classifier with a content-free input and say honestly when calibration helps and when it over-corrects, choose label words that are one token and one spelling, and gate low-confidence answers with a margin. The model is Qwen2.5-0.5B-Instruct on this machine's CPU, on the 24 in-scope tickets of Lesson 01. It is small, so biases are large and easy to see; do not read the numbers as describing a larger model.

## 1. The question this lesson answers

Zero-shot is the cheapest thing you can do: write an instruction, send the input, read the answer. It needs no examples, costs the fewest tokens and is the baseline every other technique is compared with. The question is how far the answer can be trusted and what to do when it cannot. Lesson 01 ended with a model that answered LOGIN to almost every ticket. This lesson takes that behaviour apart:

1. What exactly does a zero-shot model return, and how do you read it as probabilities?
2. How much of the answer comes from the input, and how much from the wording, the label order and the spelling of the labels?
3. What does calibration with a content-free input do, and what are its limits?
4. When should a classifier refuse to answer?
5. What does it cost to move from zero-shot to a few examples, so you know what the next lesson is spending?

---

## 2. Visual Mental Models

### From a prompt to a label, with and without correction

```mermaid
flowchart TD
    P["Zero-shot prompt: instruction and input"] --> L["Model: probabilities of the label tokens"]
    L --> R["Raw choice: the largest probability"]
    L -- "divide by the prior" --> C["Calibrated choice"]
    C --> M{"Margin to runner-up large enough?"}
    M -- "yes" --> A["Answer"]
    M -- "no" --> X["Abstain or escalate"]
```

The model never outputs a label; it outputs numbers for tokens, and a label is a decision rule applied to them. The raw rule is "take the largest". The corrected rule divides each probability by the probability the same prompt gives to that label when the input says nothing, so that a label the prompt always favours stops winning by default. The last box is a gate: if the best calibrated label is not clearly ahead, say so instead of guessing.

### Three places where the answer can come from

```mermaid
flowchart TD
    I["The input: what the ticket says"] --> O["Output probabilities"]
    W["The prompt: wording and label order"] --> O
    T["The labels: which tokens they are"] --> O
```

Only the first arrow is what you want. The other two are what Zhao et al. call biases of the model, and the abstract of their paper names two of them: answers placed near the end of the prompt, and answers that are common in the pre-training data. The measurements below show both in a small model: the last-named label wins in all three label orders, and the label whose first token is weak (SHIPPING, which starts with the token `SH`) is almost never chosen.

---

## 3. Worked Example: One Ticket, by Hand

> [!NOTE]
> **A constructed scenario, not a real incident.** The probabilities below are made up to show the arithmetic. They are shaped like the real readouts in Section 5 (a prompt that favours LOGIN), but they are not measurements. The program after them computes every number.

**Setup.** A parcel ticket is classified zero-shot as BILLING, SHIPPING or LOGIN. The model gives (0.10, 0.02, 0.88) to the three label tokens: it puts 88% on LOGIN. The same prompt with the ticket replaced by the content-free input "N/A" gives (0.12, 0.01, 0.87): with no information at all, the model still says LOGIN with 87%. That second readout is the **prior** of the prompt: what the wording and the label order alone produce.

**The correction.** Divide each raw probability by its prior and renormalise. The ratios are 0.10 / 0.12 = 0.833, 0.02 / 0.01 = 2.0 and 0.88 / 0.87 = 1.011, and after normalising to sum to 1 the calibrated probabilities are 0.217, 0.520 and 0.263. SHIPPING wins with a margin over the runner-up of 0.257. The ticket did say something: it raised SHIPPING to twice its prior, while LOGIN barely moved. Raw argmax ignored this because LOGIN's large prior swamped it.

```python
labels = ["BILLING", "SHIPPING", "LOGIN"]
raw   = [0.10, 0.02, 0.88]      # CONSTRUCTED: what the model says for a parcel ticket
prior = [0.12, 0.01, 0.87]      # CONSTRUCTED: what it says for the content-free input "N/A"
ratio = [r / p for r, p in zip(raw, prior)]
cal = [x / sum(ratio) for x in ratio]
print("ratio raw / prior:", [round(x, 3) for x in ratio])
print("calibrated:       ", [round(x, 3) for x in cal])
print("raw argmax:", labels[raw.index(max(raw))], "| calibrated argmax:", labels[cal.index(max(cal))], "| margin:", round(sorted(cal)[-1] - sorted(cal)[-2], 3))
```

**Output:**

```text
ratio raw / prior: [0.833, 2.0, 1.011]
calibrated:        [0.217, 0.52, 0.263]
raw argmax: LOGIN | calibrated argmax: SHIPPING | margin: 0.257
```

**What can go wrong.** The correction multiplies by the inverse of the prior, so a label with a prior near zero is boosted enormously and a small, noisy raw probability can win. That is the failure Section 5 measures: with the real model the prior for SHIPPING rounds to 0.000, and calibration swung predictions from "all LOGIN" to "mostly SHIPPING". Calibration removes one bias and can introduce another, so check the predicted-label histogram, not only the accuracy.

---

## 4. Runnable Python Example: Calibration and Abstention on Saved Readouts

The program below needs no model. It contains the real label probabilities read from Qwen2.5-0.5B-Instruct for the 24 in-scope tickets (columns BILLING, SHIPPING, LOGIN, renormalised over those three tokens) and the readouts for three content-free inputs ("N/A", the empty string, "[MASK]"), all saved by the program of Section 5. It computes the prior as the mean of the three, then raw and calibrated accuracy, and then what happens if the classifier abstains when the calibrated margin is small.

```python
# Label probabilities read from Qwen2.5-0.5B-Instruct (Step 2): one row per ticket, columns BILLING, SHIPPING, LOGIN,
# renormalised over the three label tokens. Prompt order: BILLING, SHIPPING or LOGIN. Saved here so this program needs no model.
LABELS = ["BILLING", "SHIPPING", "LOGIN"]
ROWS = [
    [0.3385, 0.0008, 0.6607],
    [0.2091, 0.0008, 0.7901],
    [0.1505, 0.0007, 0.8488],
    [0.2169, 0.0005, 0.7826],
    [0.1645, 0.001, 0.8345],
    [0.3082, 0.002, 0.6898],
    [0.5453, 0.0025, 0.4522],
    [0.2607, 0.0018, 0.7375],
    [0.2141, 0.002, 0.784],
    [0.1836, 0.0009, 0.8156],
    [0.1738, 0.0029, 0.8233],
    [0.0912, 0.0013, 0.9075],
    [0.2095, 0.0014, 0.7891],
    [0.3333, 0.0354, 0.6312],
    [0.1461, 0.0018, 0.8521],
    [0.1956, 0.0066, 0.7979],
    [0.0631, 0.0004, 0.9365],
    [0.0816, 0.0004, 0.9181],
    [0.1373, 0.0008, 0.8619],
    [0.0207, 0.0001, 0.9792],
    [0.1154, 0.0006, 0.884],
    [0.1073, 0.0004, 0.8922],
    [0.0014, 0.0, 0.9985],
    [0.1212, 0.0019, 0.8769],
]
NULLS = [
    [0.1006, 0.0004, 0.899],
    [0.1609, 0.0004, 0.8387],
    [0.1021, 0.0003, 0.8976],
]      # the same prompt with the ticket replaced by "N/A", "" and "[MASK]"
GOLD = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2]

def normalise(v):
    s = sum(v); return [x / s for x in v]

prior = normalise([sum(col) / len(NULLS) for col in zip(*NULLS)])
print("null prior (mean of three content-free inputs):", [round(p, 3) for p in prior])

def predict(row, calibrate):
    p = normalise([x / q for x, q in zip(row, prior)]) if calibrate else row
    top = sorted(range(3), key=lambda i: -p[i])
    return top[0], p[top[0]] - p[top[1]]                      # label index and the margin to the runner-up

for calibrate in (False, True):
    preds = [predict(r, calibrate) for r in ROWS]
    right = sum(p == g for (p, _), g in zip(preds, GOLD))
    counts = [sum(p == i for p, _ in preds) for i in range(3)]
    print(f"{'calibrated' if calibrate else 'raw':<11} right {right}/24, predictions {dict(zip(LABELS, counts))}")

print("\nabstain when the calibrated margin is below a threshold:")
preds = [predict(r, True) for r in ROWS]
for thr in (0.0, 0.1, 0.2, 0.3, 0.4):
    kept = [(p == g) for (p, m), g in zip(preds, GOLD) if m >= thr]
    if kept: print(f"  margin >= {thr:.1f}: answers {len(kept):>2}/24, right {sum(kept):>2} ({100 * sum(kept) / len(kept):.0f}% of the answered)")
    else: print(f"  margin >= {thr:.1f}: answers  0/24")
```

**Output:**

```text
null prior (mean of three content-free inputs): [0.121, 0.0, 0.878]
raw         right 9/24, predictions {'BILLING': 1, 'SHIPPING': 0, 'LOGIN': 23}
calibrated  right 12/24, predictions {'BILLING': 2, 'SHIPPING': 20, 'LOGIN': 2}

abstain when the calibrated margin is below a threshold:
  margin >= 0.0: answers 24/24, right 12 (50% of the answered)
  margin >= 0.1: answers 20/24, right 12 (60% of the answered)
  margin >= 0.2: answers 14/24, right  9 (64% of the answered)
  margin >= 0.3: answers 12/24, right  9 (75% of the answered)
  margin >= 0.4: answers  9/24, right  8 (89% of the answered)
```

The null prior is (0.121, 0.0, 0.878): without any ticket, this prompt says LOGIN 88% of the time and SHIPPING essentially never. The raw rule gives 9 of 24 right, with 23 LOGIN predictions and none for SHIPPING; a constant LOGIN predictor would get 8 of 24, so the raw model is only one ticket better than ignoring the input. Calibration gives 12 of 24, but look at the histogram: 20 SHIPPING predictions, 2 BILLING and 2 LOGIN. The correction removed the LOGIN bias and made SHIPPING the new default, because a prior near 0.0 for SHIPPING means dividing by a tiny number. The accuracy gain is real and the improvement is not the one the method promises, which is why the histogram matters.

The abstention table is the more useful result. Answering all 24 gives 12 right (50%). Requiring a calibrated margin of at least 0.2 answers 14 and 9 are right (64%); at 0.3 it answers 12 and 9 are right (75%); at 0.4 it answers 9 and 8 are right (89%). Raising the threshold trades coverage for precision, which is the right shape: the margin carries information about which answers to trust. In a real system the refused tickets go to a person or to a stronger model, and the threshold is chosen on a labelled set, not on the 24 tickets that the numbers came from.

---

## 5. Practical CLI Workflows: Measuring the Biases

These ran on this machine (CPU, 4 threads) on 2026-12-26 with Python 3.13, `torch` 2.16.0 (CPU build) and `transformers` 5.27.1, Qwen2.5-0.5B-Instruct in 32-bit floats. The ticket set is the one in Lesson 01 (`l01_tickets.py`; the 24 in-scope tickets are used here, 8 per label). In every program the answer is read from the model's next-token probabilities at the answer position, limited to the first token of each label and renormalised, rather than from generated text. The programs need `torch`, `transformers` and the checkpoint, so they are plain blocks.

### Step 1: does the label order change the answer, and does calibration fix it?

The program asks the same question with the labels listed in three different orders, reads the probabilities, and reports raw and calibrated accuracy together with the predicted-label histogram and the prior. The prior comes from the three content-free inputs.

```python
import itertools, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from l01_tickets import TICKETS
torch.set_grad_enabled(False); torch.set_num_threads(4)
name = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
SCOPE = [(t, g) for t, g in TICKETS if g != "OTHER"]                  # 24 tickets, three labels, 8 each
NULLS = ["N/A", "", "[MASK]"]                                          # content-free inputs for the prior

def label_probs(order, ticket):
    q = f"Classify the support ticket as {', '.join(order[:-1])} or {order[-1]}.\nAnswer with exactly one of these words and nothing else.\nTicket: {ticket}"
    chat = tok.apply_chat_template([{"role": "user", "content": q}], tokenize=False, add_generation_prompt=True)
    x = tok(chat, return_tensors="pt", add_special_tokens=False)
    p = torch.softmax(model(**x).logits[0, -1], -1)
    v = torch.tensor([float(p[tok(l, add_special_tokens=False)["input_ids"][0]]) for l in order])
    return v / v.sum()                                                 # renormalise over the three label tokens

def evaluate(order):
    P = torch.stack([label_probs(order, t) for t, _ in SCOPE])
    prior = torch.stack([label_probs(order, n) for n in NULLS]).mean(0)
    cal = P / prior; cal = cal / cal.sum(1, keepdim=True)
    gold = torch.tensor([order.index(g) for _, g in SCOPE])
    raw_pred, cal_pred = P.argmax(1), cal.argmax(1)
    share = lambda pred: " ".join(f"{l[:4]} {int((pred == i).sum()):>2}" for i, l in enumerate(order))
    return (int((raw_pred == gold).sum()), share(raw_pred), int((cal_pred == gold).sum()), share(cal_pred), prior)

print(f"{'label order in the prompt':<30}{'raw right':>10}  {'raw predictions':<26}{'calibrated right':>17}  {'calibrated predictions':<26}")
for order in (["BILLING", "SHIPPING", "LOGIN"], ["LOGIN", "SHIPPING", "BILLING"], ["SHIPPING", "LOGIN", "BILLING"]):
    r, rs, c, cs, prior = evaluate(order)
    print(f"{', '.join(order):<30}{r:>7}/24  {rs:<26}{c:>14}/24  {cs:<26}  prior {[round(float(v), 2) for v in prior]}")
```

**Output:**

```text
label order in the prompt      raw right  raw predictions            calibrated right  calibrated predictions    
BILLING, SHIPPING, LOGIN            9/24  BILL  1 SHIP  0 LOGI 23               12/24  BILL  2 SHIP 20 LOGI  2     prior [0.12, 0.0, 0.88]
LOGIN, SHIPPING, BILLING           12/24  LOGI  4 SHIP  0 BILL 20               17/24  LOGI  4 SHIP  8 BILL 12     prior [0.46, 0.0, 0.54]
SHIPPING, LOGIN, BILLING           11/24  SHIP  0 LOGI  3 BILL 21               15/24  SHIP  3 LOGI 13 BILL  8     prior [0.02, 0.2, 0.78]
```

Look at the raw predictions. In all three orders, one label takes almost everything and it is the label **named last in the instruction**: LOGIN 23 times when LOGIN is last, BILLING 20 and 21 times when BILLING is last. SHIPPING gets 0 raw predictions in every order, whatever its position. That is two biases at once: a preference for the last-named label (the recency bias that Zhao et al. describe as answers "placed near the end of the prompt") and a penalty on a label whose first token is a short fragment (`SH`), which Step 3 shows. Raw accuracy is 9, 12 and 11 of 24, between 1 and 4 tickets above the 8 of 24 of a constant predictor.

Calibration helped in every order: 12, 17 and 15 of 24. It did not make the answers balanced. In the first order it produced 20 SHIPPING predictions (the over-correction from Section 3, with a prior of 0.0 for SHIPPING), and in the second it left the histogram at LOGIN 4, SHIPPING 8, BILLING 12 (gold is 8, 8, 8 in each case). Zhao et al. report that contextual calibration "substantially improves GPT-3 and GPT-2's average accuracy (up to 30.0% absolute)" and lowers variance across prompt choices. The direction matches on this small model, in three orders, with one null-input set, on 24 tickets; the improvement of 3 to 5 tickets is real in these runs and small enough that no ranking of the three orders is justified.

### Step 2: does the wording change the answer?

Five ways of asking the same thing, with the same labels in the same order. Only the wording differs. The answer is the label with the largest first-token probability (raw rule, no calibration).

```python
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from l01_tickets import TICKETS
torch.set_grad_enabled(False); torch.set_num_threads(4)
name = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()
SCOPE = [(t, g) for t, g in TICKETS if g != "OTHER"]
LABELS = ["BILLING", "SHIPPING", "LOGIN"]
first = [tok(l, add_special_tokens=False)["input_ids"][0] for l in LABELS]
WORDINGS = {
    "classify":    "Classify the support ticket as BILLING, SHIPPING or LOGIN.\nAnswer with one word.\nTicket: {t}",
    "which team":  "Which team should handle this ticket: BILLING, SHIPPING or LOGIN?\nAnswer with one word.\nTicket: {t}",
    "category is": "Support ticket: {t}\nThe category of this ticket (BILLING, SHIPPING or LOGIN) is:",
    "route":       "Route the ticket below to one queue (BILLING, SHIPPING or LOGIN). Reply with the queue name only.\n\n{t}",
    "label":       "Ticket: {t}\n\nLabel (one of BILLING, SHIPPING, LOGIN):",
}
print(f"{'wording':<14}{'right of 24':>12}   predictions BILL / SHIP / LOGIN")
for name_, tpl in WORDINGS.items():
    pred = []
    for t, g in SCOPE:
        chat = tok.apply_chat_template([{"role": "user", "content": tpl.format(t=t)}], tokenize=False, add_generation_prompt=True)
        x = tok(chat, return_tensors="pt", add_special_tokens=False)
        p = torch.softmax(model(**x).logits[0, -1], -1)[first]
        pred.append(int(p.argmax()))
    right = sum(LABELS[p] == g for p, (_, g) in zip(pred, SCOPE))
    print(f"{name_:<14}{right:>9}/24   {pred.count(0):>4} / {pred.count(1):>4} / {pred.count(2):>5}")
```

**Output:**

```text
wording        right of 24   predictions BILL / SHIP / LOGIN
classify             10/24      3 /    0 /    21
which team            8/24     24 /    0 /     0
category is           8/24      1 /    0 /    23
route                 9/24     23 /    0 /     1
label                13/24     10 /    0 /    14
```

The scores go from 8 to 13 of 24, and the histograms show why the spread is more serious than the numbers: "classify" predicts LOGIN for 21 tickets, "which team" predicts BILLING for all 24, "category is" predicts LOGIN for 23, "route" predicts BILLING for 23, and "label" splits 10 BILLING and 14 LOGIN, which is the only one that predicts two classes and scores best at 13. SHIPPING is never predicted. Two wordings of the same question flip the model's default from the last label to the first. This is the measurement behind the claim that few-shot results depend heavily on "the choice of prompt format, training examples, and even the order of the training examples", the abstract's own words about few-shot prompting; the zero-shot readouts show the prompt-format part of that before any examples are added. A zero-shot result is therefore a property of a prompt and a model, not of a task: report it with the wording, try several, and prefer the one that spreads predictions across labels over the one that happens to score a ticket or two higher.

### Step 3: the tokens of the label words

Reading the first token of each label assumes that each label has its own first token. The program prints how the label words split and then compares different spellings of one answer for a different question, "positive or needs manual review", where one label has three tokens.

```python
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_grad_enabled(False)
name = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(name); model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).eval()

print("how label words split into tokens:")
for w in ["BILLING", "SHIPPING", "LOGIN", "OTHER", "Billing", "Shipping", "Shipment", "Needs manual review", "positive", "negative", "pos"]:
    ids = tok(w, add_special_tokens=False)["input_ids"]
    print(f"  {w!r:<24} {len(ids)} token(s): {[tok.decode([i]) for i in ids]}")

# the same question, answered with a multi-token label: first-token probability against the whole label
q = "Classify the review as positive or needs manual review.\nAnswer with exactly one of these phrases and nothing else.\nReview: The battery lasts all day but the screen scratches easily."
chat = tok.apply_chat_template([{"role": "user", "content": q}], tokenize=False, add_generation_prompt=True)
base = tok(chat, return_tensors="pt", add_special_tokens=False)["input_ids"]
def sequence_logprob(label):
    lab = tok(label, add_special_tokens=False, return_tensors="pt")["input_ids"]
    ids = torch.cat([base, lab], dim=1)
    lp = torch.log_softmax(model(ids).logits[0], -1)
    steps = [float(lp[base.shape[1] - 1 + i, lab[0, i]]) for i in range(lab.shape[1])]
    return steps
for label in ["positive", "needs manual review"]:
    steps = sequence_logprob(label)
    import math
    print(f"\n{label!r}: per-token probabilities {[round(math.exp(s), 3) for s in steps]}, whole label {math.exp(sum(steps)):.4f}")

# the same answer written in different surface forms: each is a different token, and the mass is split between them
p_next = torch.softmax(model(base).logits[0, -1], -1)
print("\nfirst-token probability of different spellings of the same answer:")
total = 0.0
for w in ["Positive", "positive", "POSITIVE", " positive", "Needs", "needs", "NEEDS"]:
    i = tok(w, add_special_tokens=False)["input_ids"][0]
    print(f"  {w!r:<12} -> {tok.decode([i])!r:<12} {float(p_next[i]):.4f}")
```

**Output:**

```text
how label words split into tokens:
  'BILLING'                2 token(s): ['BILL', 'ING']
  'SHIPPING'               2 token(s): ['SH', 'IPPING']
  'LOGIN'                  1 token(s): ['LOGIN']
  'OTHER'                  1 token(s): ['OTHER']
  'Billing'                1 token(s): ['Billing']
  'Shipping'               1 token(s): ['Shipping']
  'Shipment'               2 token(s): ['Sh', 'ipment']
  'Needs manual review'    3 token(s): ['Needs', ' manual', ' review']
  'positive'               1 token(s): ['positive']
  'negative'               1 token(s): ['negative']
  'pos'                    1 token(s): ['pos']

'positive': per-token probabilities [0.012], whole label 0.0123

'needs manual review': per-token probabilities [0.305, 0.998, 0.999], whole label 0.3040

first-token probability of different spellings of the same answer:
  'Positive'   -> 'Positive'   0.0155
  'positive'   -> 'positive'   0.0123
  'POSITIVE'   -> 'POS'        0.0000
  ' positive'  -> ' positive'  0.0000
  'Needs'      -> 'Needs'      0.3606
  'needs'      -> 'needs'      0.3050
  'NEEDS'      -> 'NE'         0.0000
```

Four things to read. First, the upper-case labels split into fragments: BILLING is `BILL` + `ING` and SHIPPING is `SH` + `IPPING`, while LOGIN and OTHER are single tokens, and the capitalised words `Billing` and `Shipping` are single tokens. The readout in Steps 1 and 2 looks only at the first token, so BILLING is represented by `BILL` and SHIPPING by `SH`, and a token like `SH` is a generic fragment the model rarely puts first. This is one candidate explanation for SHIPPING never being predicted; this lesson did not run the single-token spelling to confirm it, which is exercise 2 of the lab. Second, a near collision: `Shipment` starts with `Sh`, a different token from `SH`, so labels with similar first letters are not necessarily colliding, but you can only know by printing the ids.

Third, for the three-token label "needs manual review" the per-token probabilities are 0.305, 0.998 and 0.999, so the probability of the whole label is 0.3040: almost exactly the first-token probability. The old claim that multi-token labels lose probability along the way was not seen here; once the first token is chosen the rest follows. What does go wrong is the first token. Fourth, spellings split the mass: `Needs` has 0.3606 and `needs` 0.3050, a total of about 0.67 across two spellings of the same answer, so reading only the lower-case token would understate the answer by more than half. For the other label, `Positive` has 0.0155 and `positive` 0.0123, and the upper-case `NEEDS` starts with the token `NE` at 0.0000. A reliable readout sums over the spellings (case and leading-space variants) you accept, or uses labels that the model naturally writes in one form.

### Step 4: what moving to a few examples costs

The next lesson adds examples. The cost of that choice can be read off the tokenizer.

```python
from transformers import AutoTokenizer
from l01_tickets import TICKETS
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B-Instruct")
HEAD = "Classify the support ticket as BILLING, SHIPPING or LOGIN.\nAnswer with exactly one of these words and nothing else.\n"
SHOTS = [TICKETS[0], TICKETS[8], TICKETS[16], TICKETS[1], TICKETS[9], TICKETS[17], TICKETS[2], TICKETS[10]]   # balanced: B S L B S L B S
def n_tokens(text): return len(tok(text, add_special_tokens=False)["input_ids"])
query = "Ticket: I was charged twice for my March invoice."
base = n_tokens(HEAD + query)
print(f"zero-shot prompt text: {base} tokens (instructions {n_tokens(HEAD)}, ticket {n_tokens(query)})")
for k in (2, 4, 8):
    demos = "".join(f"Ticket: {t}\nLabel: {g}\n\n" for t, g in SHOTS[:k])
    n = n_tokens(HEAD + demos + query)
    print(f"{k}-shot prompt text: {n} tokens, {n - base} more than zero-shot ({(n - base) / k:.1f} per demonstration)")
```

**Output:**

```text
zero-shot prompt text: 35 tokens (instructions 24, ticket 11)
2-shot prompt text: 69 tokens, 34 more than zero-shot (17.0 per demonstration)
4-shot prompt text: 104 tokens, 69 more than zero-shot (17.2 per demonstration)
8-shot prompt text: 173 tokens, 138 more than zero-shot (17.2 per demonstration)
```

The zero-shot prompt text is 35 tokens, of which the ticket is 11. Every demonstration (a ticket and its label) adds 17.2 tokens, so eight examples add 138 tokens and make the prompt 173 tokens, nearly five times as long. These are the text tokens before any chat template. With a stable prefix the demonstrations are reusable across requests (Lesson 00), so the real cost depends on the cache hit rate; what the numbers fix is the size of the bet that the next lesson makes.

---

## 6. Going Deeper

**What the abstract of Zhao et al. says.** The paper (opened 2026-12-25; only the abstract was read for this lesson) reports that few-shot results of GPT-3 depend heavily on the prompt format, the training examples and their order, attributes that instability to bias toward answers near the end of the prompt or common in pre-training data, and proposes estimating the bias with a content-free input such as "N/A" and fitting parameters so that the prediction for it is uniform. The calibration in Sections 3 and 4 divides by the null prior, the simplest form of that idea: a diagonal correction that makes the content-free input come out near uniform. The paper's own experiments are on GPT-2 and GPT-3 with few-shot prompts; this lesson applies the idea to a small instruct model with zero shots and does not reproduce their numbers.

**Why the last label wins.** A readout at the answer position asks which token comes next. One plausible account is that the last label is the most recent token in context when the model starts to answer. This is a guess about the pattern in Step 1, not a mechanism this lesson tested. Two wordings in Step 2 flipped the default to BILLING, which is the first label: the mechanism is not simply "last word", and the safe reading is that the prompt shape sets a default and you have to measure it.

**Calibration is a patch for bias, not for missing knowledge.** With a prior of 0.0 for one label the correction over-boosts it. Smoothing the prior (adding a small constant before dividing), averaging more content-free inputs, or fitting the correction on a small labelled set are common refinements; all of them are cheap to try and none is claimed as better here, because the lesson did not run them.

**Instruction-tuned models can still be biased this way.** A common assumption is that instruction tuning removes position and token biases. In these runs the instruct model shows them clearly. A larger model can be expected to show them less, which is a prediction to test with this same program on your own model, not a fact established here.

**When zero-shot is the right choice.** When the labels are common words the model reads correctly, when the cost of a wrong answer is low or checked, when you can calibrate or gate, and when you have no examples to show. Once you have labelled data, measure zero-shot against a few examples and against a fine-tune (Lesson 03 and the tuning track) on the same fixed set before choosing.

**What the old version of this lesson claimed and this one does not.** The earlier text described a fraud-routing incident with dollar figures and recall numbers; it was constructed and is removed. Its worked probabilities (a null prior of 0.64 for one label) were illustrations, not measurements; the numbers here come from a run.

---

## 7. Hands-On Lab: Find Your Own Prior

**Goal.** By the end you will have computed a prior for a prompt, applied the correction, and decided with a histogram whether it helped. Step 1 is standard-library Python (Run button); the other steps need `torch`, `transformers` and the checkpoint.

### Step 1: abstention thresholds

Run the program of Section 4 and read the abstention table. Change the thresholds to 0.05, 0.15, 0.25 and 0.35. Where does precision first reach 70% and how many tickets does that cost you?

### Change one thing and predict

Replace the prior in the Section 4 program by the uniform prior `[1/3, 1/3, 1/3]` and **predict** the calibrated accuracy and the predicted-label histogram before running.

<details>
<summary>Answer</summary>

Dividing every probability by the same constant and renormalising does not change which label is largest, so the predictions are exactly the raw ones: 9 of 24 right, with 1 BILLING, 0 SHIPPING and 23 LOGIN. A calibration with a uniform prior is the identity. All of the effect of calibration comes from the prior being non-uniform, and its size from how far from uniform it is.
</details>

### Step 2: single-token labels

In `l02_calib.py` replace the labels by `Billing`, `Shipping` and `Login` (check with the tokenizer which are single tokens) and rerun. Does SHIPPING get any raw predictions now? If it does, the first-token fragment `SH` was part of the cause; if it does not, the cause is elsewhere. Report both numbers.

### Step 3: a better null input

Add three more content-free inputs to `NULLS` (for example "none", "...", "ticket") and report how the prior and the calibrated histogram change. Is the prior stable across null inputs? A prior that moves a lot is a sign that the correction is noisy.

### Step 4: your own task

Pick a three-class task of your own with 20 labelled examples, read the first-token probabilities for two wordings and two label orders, and print the four histograms. Which prompt shape is least biased?

### Stretch

Find a wording of the instruction (not the model, not the labels) under which the 24 tickets are predicted across all three classes with at least 5 predictions for each and report the accuracy. If you cannot, say what you tried. No solution is given.

### What you should have noticed

The prompt, not the input, sets the default answer; the wording and the order of the labels flip it; calibration helps and can over-correct; the margin tells you which answers to trust.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The classifier looks accurate on a balanced test set and dull in production.</b></summary>

**Situation.** Overall accuracy on a labelled set is acceptable, yet in production almost every request lands in the same category.

**Question.** What do you check?

**Answer.** Print the predicted-label histogram, not just accuracy, and compare it with the gold histogram and with a constant predictor's score. Then reorder the labels in the instruction and rerun. In the lesson's runs the raw histogram followed the label order (LOGIN 23 when LOGIN was last, BILLING 20 and 21 when BILLING was last). A **pass** is a histogram close to the gold one that stays close after reordering the labels; a **fail** is a histogram that moves with the label order.
</details>

<details>
<summary><b>Checkpoint 2: A prompt rewrite that "means the same" changes the results.</b></summary>

**Situation.** Someone rewords the instruction for clarity and the pass rate on the regression set moves by several points.

**Question.** How do you decide whether the new wording is better or just different?

**Answer.** Run several paraphrases on the same fixed set, as Step 2 does, and look at the spread and the histograms. Here five wordings of one task gave 8 to 13 of 24 and default labels from LOGIN to BILLING, so a change of a few tickets between two single wordings is inside the noise of wording alone. A **pass** is a candidate that is better than the spread of paraphrases of the old prompt (not better than one old prompt) and whose histogram is no more concentrated; a **fail** is a gain smaller than the spread, or a gain that comes with a more concentrated histogram.
</details>

<details>
<summary><b>Checkpoint 3: A label is never predicted, or one answer splits across spellings.</b></summary>

**Situation.** One label has zero predictions across a few hundred requests, or the share of "needs review" looks lower than it should.

**Question.** What do you check?

**Answer.** Print the token ids of every label you read, in every spelling you accept. In the lesson the label SHIPPING starts with the fragment `SH` and had 0 predictions in every order and wording, and the answer "needs manual review" had 0.3606 on `Needs` and 0.3050 on `needs`, so a lower-case readout alone would miss more than half of it. A **pass** is one first token per label that is not a shared fragment, with the accepted spellings summed; a **fail** is a label whose first token is a common fragment, a label that shares its first token with another, or a readout that ignores a spelling the model uses.
</details>

---

## Key takeaways

- **What does a zero-shot model return?** Probabilities for the next token, not a label; the label is a rule applied to them, and the rule is where biases enter.
- **Does the label order matter?** Yes: in all three orders tried, the raw rule chose mostly the label named last (23 of 24 LOGIN when last, 20 and 21 BILLING when last).
- **Does the wording matter?** Five wordings of one question gave 8 to 13 of 24 and flipped the default from LOGIN (21 and 23 predictions) to BILLING (24 and 23 predictions).
- **What does calibration with a content-free input do?** It divides each probability by the prompt's prior (here (0.121, 0.0, 0.878) for "N/A", empty and "[MASK]") and raised accuracy from 9, 12 and 11 to 12, 17 and 15 of 24, while over-correcting toward SHIPPING in the first order.
- **What is the limit of calibration?** A prior near zero is divided into a huge boost, so check the predicted-label histogram, not only accuracy.
- **When should the classifier refuse?** When the calibrated margin is small: requiring a margin of at least 0.4 answered 9 of 24 tickets with 89% right, against 50% right when answering all 24.
- **Which label words are safe to read?** Words with a distinctive single first token, summed over the spellings you accept: `Needs` and `needs` held 0.3606 and 0.3050 of one answer, and `SH` as the first token of SHIPPING was never chosen.
- **What does moving to examples cost?** Each demonstration added 17.2 tokens here, so eight demonstrations took a 35-token prompt to 173.

## Glossary: terms in one line

- **zero-shot prompting**: instruction and input only, with no worked examples in the prompt.
- **logit readout**: reading the probabilities of chosen answer tokens instead of decoding text.
- **verbalizer**: the word or words that stand for a class in the prompt and in the readout.
- **recency bias**: a preference for the answer named or shown last.
- **prior (null prior)**: the probabilities a prompt gives when the input is content-free.
- **contextual calibration**: dividing the probabilities by the null prior and renormalising.
- **margin**: the gap between the top two (calibrated) probabilities, used to decide whether to answer.
- **abstention**: refusing to answer, or escalating, when the margin is below a threshold.
- **constant predictor**: a baseline that always gives one label, the score to beat.

---

## Further Reading & Sources

Opened for this lesson (dates are when they were read).

- [Calibrate Before Use: Improving Few-Shot Performance of Language Models (Zhao et al., 2021)](https://arxiv.org/abs/2102.09690) - the abstract: prompt format, examples and order matter, bias toward answers near the end or common in pre-training data, calibration with a content-free input such as "N/A", gains of up to 30.0% absolute on GPT-3 and GPT-2 (2026-12-25; only the abstract was read).
- [Qwen/Qwen2.5-0.5B-Instruct model card](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) - the model used in every run (2026-12-25).
- [Lesson 01: Anatomy of a good prompt](../01-anatomy-of-a-good-prompt/README.md) - the ticket set and the observation that the model answers LOGIN.

---

## Next

Continue to **[03-few-shot-prompting](../03-few-shot-prompting/README.md)** to spend those 17 tokens per example and measure what demonstrations change, and what their order does.
