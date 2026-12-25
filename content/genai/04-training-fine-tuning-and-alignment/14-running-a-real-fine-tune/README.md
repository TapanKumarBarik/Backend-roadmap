# Module 14: Running a Real Fine-Tune

> **Difficulty**: Intermediate | **Estimated Time**: 80m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Running a Fine-Tune:**
> **The training loss is a log, not a result.** A fine-tune is four pieces: a dataset whose answers are what you want, a mask that puts the loss only on those answers, a loop that updates only the adapter, and a held-out test the model has never seen, run in evaluation mode with greedy decoding. This lesson runs all four on a real model, shows the real loss curve and the real accuracy at each stage, then breaks the recipe on purpose (a learning rate 10 times too high, 20 times too low, a rank of 1, 8 training examples, no masking) so you can recognise each failure in your own logs.

**The question this lesson answers:** what does a complete small fine-tune look like, step by step and number by number, and which numbers should you read to know it worked? You should leave able to build a dataset and a scorer, mask the prompt, train a LoRA adapter with a short loop you wrote, log the loss and a held-out score as it trains, tell a healthy run from a broken one, and check that the base model was not changed.

---

## 1. Visual Mental Models: The Pipeline and the Mask

**Step 1: the pipeline from data to a checked adapter**

```mermaid
flowchart TD
    D["Generate data<br/>train and held-out"] --> T["Tokenize and mask<br/>loss on answers only"]
    T --> L["Train loop<br/>LoRA, 250 steps"]
    L --> E["Evaluate at steps 0, 10, 25 ...<br/>greedy, eval mode"]
    E --> S["Save the adapter<br/>35 MB, base untouched"]
```

**Step 2: what the model sees and what it is graded on**

```mermaid
flowchart TD
    I["20 prompt tokens<br/>Text: ... JSON: "] --> M["Label -100<br/>no loss, no gradient"]
    A["22 answer tokens<br/>JSON and end-of-text"] --> G["Label = token id<br/>cross-entropy"]
    M --> B["One sequence of 42 tokens"]
    G --> B
```

**Step 3: three held-out checks, each asking a different question**

```mermaid
flowchart TD
    H["Train: 460 name-city pairs<br/>3 sentence templates"] --> X1["Test 1: new pairs<br/>same templates"]
    H --> X2["Test 2: new pairs<br/>a template never trained on"]
    H --> X3["Leakage check<br/>shared pairs must be 0"]
```

The task is deliberately narrow so that every claim can be checked. Given a sentence such as `Meet Dara, 55, a welder from Riga.`, the model must continue the prompt `Text: ...\nJSON: ` with exactly `{"name":"Dara","age":55,"city":"Riga","role":"welder"}` and then stop. A prediction scores only if its first line parses as JSON and equals the true record (exact match), which makes the metric strict and easy to compute. The training set has 400 examples built from 3 sentence templates and 460 of the 576 possible (name, city) pairs; the two held-out sets of 100 use the 116 reserved pairs, one with the familiar templates and one with a fourth template that never appears in training.

The base model is `Qwen/Qwen2.5-0.5B`, a pretrained model that was not instruction-tuned, so it will continue any text and does not know that this format is wanted. That is what makes the before and after meaningful: at step 0 the exact match is 0.00 on both sets.

---

## 2. Reference: The Recipe and What Each Choice Does

| Choice | Value in the main run | What it controls |
| :--- | :--- | :--- |
| Base model | `Qwen/Qwen2.5-0.5B`, bfloat16, 494,032,768 parameters | what is frozen |
| Adapter | LoRA r=16, alpha=32, dropout 0, all 7 linear layers: 8,798,208 trainable (1.75% of the 502,830,976 parameters of the wrapped model) | capacity, Module 12 |
| Optimizer | AdamW, lr 2e-4, weight decay 0, gradient clipping at 1.0 | how fast it moves |
| Schedule | 10 steps of linear warmup, then linear decay to 0 over 250 steps | stability, end of training |
| Batch | 8 examples per step, 40 tokens on average (max 42) | gradient noise, memory |
| Steps | 250 = 5 passes over 400 examples | how long |
| Loss mask | label -100 on the 20 prompt tokens, loss on the 22 answer tokens | what is learned |
| Evaluation | greedy decoding, `model.eval()`, 64 new tokens at most, first line parsed as JSON | what is reported |
| Seed | 0 (also 1 and 2); torch 2.11.0+cu128, transformers 5.27.1, peft 0.22.0 | repeatability |

| Quantity | Value | How it is known |
| :--- | :--- | :--- |
| Exact match at step 0 | 0.00 and 0.00 | measured, base model |
| Valid JSON at step 0 | 0.63 and 0.35 | measured |
| Exact match at step 10 | 0.98 and 1.00 (seed 0) | measured |
| Exact match at step 250 | 1.00 and 1.00, three seeds | measured |
| Peak GPU memory | 2,338 MiB (LoRA), 2,235 MiB (QLoRA) | measured, batch 8 x about 40 tokens |
| Adapter file | 35,237,104 bytes | measured: 8,798,208 x 4 bytes plus a header |
| Base weights changed | no: a tensor digest was identical before and after | measured |

---

## 3. Worked Example: Reading One Real Run

> [!NOTE]
> **A constructed scenario, not a real incident.** The people and sentences are generated by the program below and the task is invented. The numbers are from real runs on one laptop GPU (an RTX PRO 500 with 6,113 MiB, shared with other jobs, so wall-clock times are only indicative).

**Setup (assumptions).** A team wants a model that turns short biographical sentences into a fixed JSON record. They have no labelled data, so they generate 400 examples from templates and keep 100 + 100 held-out examples whose (name, city) pairs and, for one set, whose sentence shape never appear in training. They run the main recipe once, logging the loss every step for the first twenty steps and the held-out exact match at steps 0, 10, 25, 50, 100 and 250.

**The loss, step by step.** The first ten steps of the run, with the learning rate warming up from 4e-5:

| Step | Training loss | Held-out exact match (pairs, template) |
| ---: | ---: | :--- |
| 0 | not computed | 0.00, 0.00 |
| 1 | 1.2895 | |
| 2 | 1.1526 | |
| 3 | 1.0188 | |
| 4 | 0.7945 | |
| 5 | 0.4252 | 0.10, 0.05 |
| 6 | 0.2304 | |
| 7 | 0.0499 | |
| 8 | 0.0282 | |
| 9 | 0.0054 | |
| 10 | 0.0038 | 0.98, 1.00 |

The raw lines of that run (seed 0, learning-rate warmup, per-step logging, evaluation at steps 0, 5 and 10):

```text
step   0 | new name+city pairs: exact 0.00 valid-JSON 0.63 | new sentence template: exact 0.00 valid-JSON 0.35
step   1 | train loss (mean of last 1) 1.2895 | lr 3.98e-05
step   2 | train loss (mean of last 1) 1.1526 | lr 5.95e-05
step   5 | train loss (mean of last 1) 0.4252 | lr 1.18e-04
step   5 | new name+city pairs: exact 0.10 valid-JSON 0.79 | new sentence template: exact 0.05 valid-JSON 0.71
step  10 | train loss (mean of last 1) 0.0038 | lr 1.92e-04
step  10 | new name+city pairs: exact 0.98 valid-JSON 1.00 | new sentence template: exact 1.00 valid-JSON 1.00
```

The loss is the mean cross-entropy per answer token. At step 1 it is already low, 1.29 nats, because the model finds the structure of JSON natural; most of the early loss is the field names and the end of the line, which it learns within a few updates. By step 10 the loss is 0.004 and the held-out exact match is 0.98 and 1.00. The loss at step 250 prints as 0.0000. A flat curve at zero is the cue to check three things: that the test is not leaked, that it is hard enough to tell models apart, and that you are not looking at a training-only metric. The program below does the leakage check, and the later sections show a harder test.

**What the team should take away.** For a task of this size the whole fine-tune is over in about 10 steps, with 80 examples seen; the remaining 240 steps changed nothing visible on the held-out sets. A recipe is not a number of steps: it is a curve to watch, and a stopping rule written in advance (here, held-out exact match of at least 0.98 on both sets at two consecutive evaluations).

---

## 4. Runnable Python Example: The Task, the Scorer, the Leakage Check and the Mask

A standard-library program (Run button) that builds exactly the data of the runs, defines the scorer, checks that no (name, city) pair is shared between training and test, and shows with toy numbers what the label mask does to the average loss. The real tokenizer and a real run follow in Section 5.

### Python (`task_and_masking.py`)

```python
# task_and_masking.py - the Module 14 task: data generator, scorer, leakage check, and what label masking does to the loss.
import json, random, re

NAMES  = ["Asha", "Ben", "Chen", "Dara", "Elif", "Farid", "Gita", "Hugo", "Ines", "Jorge", "Kofi", "Lena",
          "Mina", "Noor", "Omar", "Priya", "Quinn", "Rosa", "Sven", "Tara", "Uma", "Vik", "Wen", "Zane"]
CITIES = ["Pune", "Oslo", "Lima", "Kyoto", "Accra", "Perth", "Quito", "Cork", "Tunis", "Hanoi", "Porto", "Delhi",
          "Cairo", "Bern", "Lagos", "Seoul", "Riga", "Malmo", "Dubai", "Turin", "Split", "Basel", "Hue", "Nuuk"]
ROLES  = ["nurse", "welder", "teacher", "pilot", "baker", "chemist", "driver", "editor", "farmer", "tailor", "lawyer", "dentist"]
TEMPLATES = [
    "{name} is a {age}-year-old {role} living in {city}.",
    "Meet {name}, {age}, a {role} from {city}.",
    "{city} resident {name} ({age}) works as a {role}.",
    "At {age}, {name} became a {role} in {city}.",      # template 3: used only in the held-out set
]

def pairs(seed):
    allp = [(n, c) for n in NAMES for c in CITIES]
    random.Random(seed).shuffle(allp)
    cut = int(len(allp) * 0.8)
    return allp[:cut], allp[cut:]                         # train pairs, unseen pairs

def make(n, seed, pool, templates):
    rng = random.Random(seed)
    rows = []
    for _ in range(n):
        name, city = rng.choice(pool)
        rec = {"name": name, "age": rng.randint(19, 64), "city": city, "role": rng.choice(ROLES)}
        text = TEMPLATES[rng.choice(templates)].format(**rec)
        rows.append({"prompt": f"Text: {text}\nJSON: ", "target": json.dumps(rec, separators=(",", ":")), "rec": rec})
    return rows

TRAIN_PAIRS, NEW_PAIRS = pairs(0)
train = make(400, 1, TRAIN_PAIRS, [0, 1, 2])
test_pairs = make(100, 2, NEW_PAIRS, [0, 1, 2])                # new (name, city) combinations, familiar phrasing
test_template = make(100, 3, NEW_PAIRS, [3])                   # new combinations and a phrasing never trained on

def score(generated, rec):
    """exact match: the first line of the output must parse as JSON and equal the record; also report whether it parsed."""
    try:
        return json.loads(generated.split("\n")[0].strip()) == rec, True
    except Exception:
        return False, False

print("a training example:\n" + train[0]["prompt"] + train[0]["target"])
print("a template-3 test example:\n" + test_template[0]["prompt"] + test_template[0]["target"])
print(f"\npairs: {len(TRAIN_PAIRS)} for training, {len(NEW_PAIRS)} reserved; templates used in training: 3 of 4")
shared = {(r['rec']['name'], r['rec']['city']) for r in test_pairs + test_template} & {(r['rec']['name'], r['rec']['city']) for r in train}
print("leakage check: (name, city) pairs shared between training and test:", len(shared))
print("scorer on the true answer:", score(train[0]["target"], train[0]["rec"]), "| on a wrong age:", score(train[0]["target"].replace(str(train[0]['rec']['age']), "1"), train[0]["rec"]),
      "| on prose:", score("The person is a welder.", train[0]["rec"]))

# What label masking does to the loss. Toy per-token losses: the prompt is mostly unpredictable text, the answer is easy once learned.
tok = lambda s: re.findall(r"\w+|[^\w\s]", s)
p, t = tok(train[0]["prompt"]), tok(train[0]["target"])
loss_prompt, loss_answer = 3.0, 0.1                         # assumed mean loss per token, for illustration only
masked = loss_answer                                        # loss counted on answer tokens only
unmasked = (len(p) * loss_prompt + len(t) * loss_answer) / (len(p) + len(t))
print(f"\ntoy tokenizer: {len(p)} prompt tokens + {len(t)} answer tokens | mean loss, answer only: {masked:.2f} | over everything: {unmasked:.2f}")
```

**Output:**

```text
a training example:
Text: Meet Dara, 55, a welder from Riga.
JSON: {"name":"Dara","age":55,"city":"Riga","role":"welder"}
a template-3 test example:
Text: At 56, Rosa became a farmer in Nuuk.
JSON: {"name":"Rosa","age":56,"city":"Nuuk","role":"farmer"}

pairs: 460 for training, 116 reserved; templates used in training: 3 of 4
leakage check: (name, city) pairs shared between training and test: 0
scorer on the true answer: (True, True) | on a wrong age: (False, True) | on prose: (False, False)

toy tokenizer: 14 prompt tokens + 31 answer tokens | mean loss, answer only: 0.10 | over everything: 1.00
```

Reading it. The split is by (name, city) pair, not by example, so a model that memorised "Dara lives in Riga" has nothing to gain on the test. The scorer separates two failures that a single accuracy hides: `(False, True)` means valid JSON with a wrong value, `(False, False)` means the output did not parse, and both are logged as separate numbers in the runs. The last line is arithmetic on assumed numbers (a prompt of unpredictable text at 3.0 nats per token, an answer at 0.1) and uses a crude word-and-punctuation tokenizer, so its token counts differ from the real tokenizer's 20 and 22; it shows only the mechanism: without the mask the number you watch is dominated by tokens you do not care about, and the optimizer spends capacity on predicting the prompt.

---

## 5. Practical CLI Workflows: The Real Tokens, the Real Loop, the Real Logs

Versions for every run in this lesson: `torch 2.11.0+cu128`, `transformers 5.27.1`, `peft 0.22.0`, `bitsandbytes 0.51.0`, Python 3.13, base model `Qwen/Qwen2.5-0.5B`, one RTX PRO 500 laptop GPU shared with other jobs, 2026-12-24. The dataset code of Section 4 is imported as `task`.

**Look at one training example as the model sees it.**

```python
tok = AutoTokenizer.from_pretrained("Qwen/Qwen2.5-0.5B")
r = task.train_set(400)[0]
p, t = tok(r["prompt"]).input_ids, tok(r["target"]).input_ids + [tok.eos_token_id]
ids, labels = p + t, [-100] * len(p) + t
print(len(p), "prompt tokens (label -100) +", len(t), "answer tokens (incl. end-of-text) =", len(ids))
print(" ".join(f"{tok.decode([i])!r}:{'-' if l == -100 else 'L'}" for i, l in zip(ids, labels)))
```

```text
20 prompt tokens (label -100) + 22 answer tokens (incl. end-of-text) = 42
'Text':- ':':- ' Meet':- ' D':- 'ara':- ',':- ' ':- '5':- '5':- ',':- ' a':- ' weld':- 'er':- ' from':- ' R':- 'iga':- '.\n':- 'JSON':- ':':- ' ':- '{"':L 'name':L '":"':L 'D':L 'ara':L '","':L 'age':L '":':L '5':L '5':L ',"':L 'city':L '":"':L 'R':L 'iga':L '","':L 'role':L '":"':L 'w':L 'elder':L '"}':L '<|endoftext|>':L
training set: 400 examples, mean 39.85 tokens, max 42
eos_token: '<|endoftext|>' 151643 | pad_token: '<|endoftext|>' 151643
```

The mask starts after the space that ends `JSON: `, so the model is graded from the first character of the answer, and the answer ends with the end-of-text token, which is what teaches it to stop. Numbers are tokenised digit by digit (`'5':L '5':L`), so an age is two separate predictions. The pad token and the end-of-text token are the same id, which matters when you build attention masks: the padded positions must be marked in `attention_mask` and labelled -100, as the loop below does.

**The loop (the parts that matter).**

```python
def encode(r):
    p, t = tok(r["prompt"]).input_ids, tok(r["target"]).input_ids + [EOS]
    return p + t, [-100] * len(p) + t                                  # loss only on the answer tokens

def batch(ix):                                                          # right-pad, mark padding in attention_mask and labels
    L = max(len(enc[i][0]) for i in ix)
    ids = torch.full((len(ix), L), EOS); lab = torch.full((len(ix), L), -100); att = torch.zeros((len(ix), L), dtype=torch.long)
    for k, i in enumerate(ix):
        x, y = enc[i]; ids[k, :len(x)] = torch.tensor(x); lab[k, :len(y)] = torch.tensor(y); att[k, :len(x)] = 1
    return ids.cuda(), lab.cuda(), att.cuda()

model = get_peft_model(model, LoraConfig(r=16, lora_alpha=32, lora_dropout=0.0, target_modules="all-linear", task_type="CAUSAL_LM"))
opt = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=2e-4, weight_decay=0.0)
sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1.0, (s + 1) / 10) * max(0.0, 1 - s / 250))
for step in range(250):
    ids, lab, att = batch(next_batch_indices())                        # 8 examples, reshuffled every pass over the 400
    loss = model(input_ids=ids, attention_mask=att, labels=lab).loss   # the model shifts labels internally and ignores -100
    loss.backward(); torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    opt.step(); sched.step(); opt.zero_grad(set_to_none=True)
```

The evaluation function, called at steps 0, 10, 25, 50, 100 and 250, switches to `model.eval()`, left-pads the prompts, generates greedily (`do_sample=False`, at most 64 new tokens, stopping at the end-of-text token), cuts at the first newline and scores with the scorer of Section 4. Then it returns to `model.train()`. Everything else is the Module 12 adapter.

**The log of the main run (seed 0).**

```text
trainable 8,798,208 of 502,830,976
example: 'Text: Meet Dara, 55, a welder from Riga.\nJSON: {"name":"Dara","age":55,"city":"Riga","role":"welder"}' | tokens: 42 | prompt tokens masked: 20
step   0 | new name+city pairs: exact 0.00 valid-JSON 0.63 | new sentence template: exact 0.00 valid-JSON 0.35
step   5 | train loss (mean of last 5) 0.9361 | lr 1.18e-04
step  10 | train loss (mean of last 5) 0.0635 | lr 1.92e-04
step  10 | new name+city pairs: exact 0.98 valid-JSON 1.00 | new sentence template: exact 1.00 valid-JSON 1.00
step  25 | train loss (mean of last 5) 0.0016 | lr 1.80e-04
step  25 | new name+city pairs: exact 1.00 valid-JSON 1.00 | new sentence template: exact 1.00 valid-JSON 1.00
step  50 | train loss (mean of last 5) 0.0001 | lr 1.60e-04
step 100 | new name+city pairs: exact 1.00 valid-JSON 1.00 | new sentence template: exact 1.00 valid-JSON 1.00
step 250 | train loss (mean of last 5) 0.0000 | lr 0.00e+00
step 250 | new name+city pairs: exact 1.00 valid-JSON 1.00 | new sentence template: exact 1.00 valid-JSON 1.00
time 325s | peak GPU 2338 MiB | base probe tensor digest before aed26a3ce52f / after aed26a3ce52f
```

(Lines of the log between the shown steps are omitted. The 325 s is wall-clock on a GPU shared with other jobs: the same recipe took 94 s and 128 s for seeds 1 and 2 and 98 s for a rerun of seed 0 with per-step logging, so do not read the speed.) The last line is the integrity check: a SHA-256 digest of one base-model weight (the output projection of layer 0) computed before and after training is identical, `aed26a3ce52f`, so the base was not modified, only the adapter was.

**Three seeds, LoRA against QLoRA** (the QLoRA runs load the base in NF4 with double quantization and train the same adapter, Module 13):

```text
run        exact(pairs,template) at step 10 | at 25 | at 250     valid JSON at step 0      peak GPU
lora_s0    (0.98, 1.00)                      (1.00, 1.00)  (1.00, 1.00)   (0.63, 0.35)   2338 MiB
lora_s1    (1.00, 1.00)                      (1.00, 1.00)  (1.00, 1.00)   (0.63, 0.35)   2337 MiB
lora_s2    (1.00, 1.00)                      (1.00, 1.00)  (1.00, 1.00)   (0.63, 0.35)   2337 MiB
qlora_s0   (1.00, 1.00)                      (1.00, 1.00)  (1.00, 1.00)   (0.11, 0.00)   2235 MiB
qlora_s1   (0.99, 1.00)                      (1.00, 1.00)  (1.00, 1.00)   (0.11, 0.00)   2234 MiB
qlora_s2   (0.91, 1.00)                      (1.00, 1.00)  (1.00, 1.00)   (0.11, 0.00)   2234 MiB
```

All six runs reach 1.00 on both sets by step 25 and stay there. The 4-bit base is a worse starting point before training (valid JSON 0.11 and 0.00 against 0.63 and 0.35) and one seed (0.91) is slower at step 10, but the final scores are identical, which is the paper's claim in miniature (Module 13); this task is too easy to see a difference at the end. The QLoRA run saved about 100 MiB of peak memory out of 2.3 GB: the weights are about 500 MiB smaller at load, but activations and the fp32 casts dominate at this size.

**Save, reload, check.** The adapter saved by `model.save_pretrained("adapter_main_s0")`:

```text
README.md  5,188 bytes
adapter_config.json  1,247 bytes
adapter_model.safetensors  35,237,104 bytes
{'r': 16, 'lora_alpha': 32, 'lora_dropout': 0.0, 'target_modules': ['v_proj', 'down_proj', 'o_proj', 'q_proj', 'up_proj', 'k_proj', 'gate_proj'], 'base_model_name_or_path': 'Qwen/Qwen2.5-0.5B', 'task_type': 'CAUSAL_LM'}
```

The file is 8,798,208 float32 numbers (35,192,832 bytes) plus a header. Reloaded with `PeftModel.from_pretrained` on a fresh copy of the base, it scored 100/100 on both held-out sets (Module 17 runs this check), which confirms that the saved file, not the process memory, holds what was learned.

**What a CPU costs.** A four-step timing trial of a close variant of the recipe (LoRA r=8 on all linear layers, batch 8) on this laptop's CPU (the shared 16-core processor, `torch 2.16.0+cpu`) took 10.2, 8.8, 8.1 and 30.1 seconds per step (the last one under load from other jobs), so 250 steps would take more than half an hour and the first 10 steps about 90 seconds. The recipe runs on CPU, but for experimentation a GPU turns a coffee break into seconds.

---

## Going deeper: breaking the recipe on purpose

Each run below uses seed 0, 100 steps with the same warmup and linear decay, and the same evaluation sets. Exact match is shown as (new pairs, new template).

| Change | Step 10 | Step 25 | Step 50 | Step 100 | What it shows |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Main recipe (lr 2e-4, r=16, 400 examples), for comparison | (0.98, 1.00) | (1.00, 1.00) | (1.00, 1.00) | (1.00, 1.00) | the baseline |
| Learning rate 1e-5 (20 times lower) | (0.00, 0.00) | (0.01, 0.00) | (0.99, 0.81) | (1.00, 0.98) | learns, five times later, template set last |
| Learning rate 2e-3 (10 times higher) | (0.96, 1.00) | (0.00, 0.00) | (0.99, 0.93) | (1.00, 0.84) | instability: it collapsed at step 25 and ended worse on the template set |
| Rank 1 (alpha 2) | (0.00, 0.00) | (0.99, 0.94) | (1.00, 1.00) | (1.00, 1.00) | a rank-1 adapter needs more steps, then matches |
| 32 training examples | (1.00, 1.00) | (1.00, 1.00) | (1.00, 1.00) | (1.00, 1.00) | 32 examples are enough here |
| 8 training examples | (0.89, 0.99) | (0.95, 1.00) | (0.96, 1.00) | (0.96, 1.00) | plateaus at 0.96 on new pairs |
| No label mask (loss on the prompt too) | (1.00, 1.00) | (1.00, 1.00) | (1.00, 1.00) | (1.00, 1.00) | still works here, but the loss is not comparable |

**Too high a learning rate.** At 2e-3 the training loss was 0.47 at step 5, rose to 1.45 at step 10, fell, then rose again to 0.45 at step 25 (the logged mean of steps 21 to 25) while held-out exact match fell to 0.00 with valid JSON at 0.02 and 0.00: the model had stopped producing the format. It recovered by step 50 and finished at 1.00 on new pairs but 0.84 on the new template, meaning the run found a worse solution than the tame learning rate did. A loss that goes up after having gone down, and a held-out score that collapses between two evaluations, are the signatures to look for; the loss at the end (0.0001) looks fine, and only the held-out column shows the damage.

The held-out evaluations of the 2e-3 run, next to the training loss at the same steps:

```text
step   5 | train loss (mean of last 5) 0.4681 | lr 1.14e-03
step  10 | train loss (mean of last 5) 1.4487 | lr 1.80e-03
step  10 | new name+city pairs: exact 0.96 valid-JSON 0.97 | new sentence template: exact 1.00 valid-JSON 1.00
step  25 | train loss (mean of last 5) 0.4510 | lr 1.50e-03
step  25 | new name+city pairs: exact 0.00 valid-JSON 0.02 | new sentence template: exact 0.00 valid-JSON 0.00
step  50 | train loss (mean of last 5) 0.0037 | lr 1.00e-03
step  50 | new name+city pairs: exact 0.99 valid-JSON 1.00 | new sentence template: exact 0.93 valid-JSON 1.00
step 100 | train loss (mean of last 5) 0.0001 | lr 0.00e+00
step 100 | new name+city pairs: exact 1.00 valid-JSON 1.00 | new sentence template: exact 0.84 valid-JSON 1.00
```

**Too low a learning rate.** At 1e-5 the loss had barely moved by step 10 (1.18) and the held-out exact match was 0.00 until after step 25. Stopping at step 25 on the 'it is not learning' impression would have been wrong: it reached 0.99 and 0.81 at step 50 and 1.00 and 0.98 at step 100. Before declaring a recipe broken, check the learning rate against the number of steps.

**Capacity and data.** A rank-1 adapter (8,798,208 / 16 = 549,888 trainable numbers) learned the task, later than rank 16 (exact 0.00 at step 10, 0.99 at step 25), in line with Module 12's finding that low ranks work. With 8 training examples the held-out score on new (name, city) pairs plateaued at 0.96, while 32 examples gave 1.00 from step 10: here the dataset size at which the curve stops improving is between 8 and 32, which depends on the task and says nothing about yours. The right way to find it is the one used here: train on slices and read the held-out column.

**The mask.** Without masking, the loss at step 100 is 0.378 against 0.0001 with masking: not because the model is worse but because the unmasked average includes the 20 prompt tokens whose text (names, ages) is unpredictable. The held-out score was the same, 1.00. So on this task masking did not change the outcome, and the mask matters for the reading of the loss, for not training on prompt text you may not want to imitate, and for tasks where the answer is a small fraction of the sequence. It is still the right default; the experiment does not show it is necessary.

**QLoRA against LoRA, and seeds.** Section 5's table is the answer to "does 4-bit lose accuracy" for this task: no, within the test's resolution. A test where every system scores 100/100, however, cannot show a difference. Module 17 builds a harder held-out set on which the same adapter scores 100/100 unmerged, and the same weights quantized to NF4 score 76/100.

**Evaluation traps.** Three details matter and each was part of the recipe. Generation is greedy so the result is repeatable; the model is in `eval()` mode, which switches off dropout (the adapter's dropout was 0 here, but the base has none either, so the mode matters mostly for habit and for other recipes); and prompts are left-padded for batched generation while training batches are right-padded. The usual advice for decoder-only models is to left-pad prompts for batched generation so that every sequence ends at the same position; I followed it and did not test the wrong side, so I make no measurement-based claim about it. Last, the stop condition is the end-of-text id of the tokenizer the adapter was trained with: using another tokenizer's end-of-text id makes the model run on, and Module 17 shows that this alone produced an exact match of 0 out of 100.

---

## Hands-on lab: generate, mask, train, break it, check it

**Goal.** By the end you will have generated the task data and checked it for leakage, looked at the real tokens and mask of one example, trained the adapter with a loop you can read, evaluated it at several steps, reproduced one broken run, and verified that the base is unchanged.

**Setup.** Step 1 is the standard-library program of Section 4 (Run button). Steps 2 to 4 need `pip install torch transformers peft` and a download of `Qwen/Qwen2.5-0.5B`; a CUDA GPU with 3 GB free makes them take minutes (on CPU allow about 90 seconds per 10 steps).

### Step 1: Data, scorer, leakage

Run `task_and_masking.py`. Confirm (a) 460 training pairs and 116 reserved, (b) 0 shared pairs, (c) the scorer returns `(False, True)` for a wrong age and `(False, False)` for prose.

### Step 2: Look at the mask

Tokenize one example with the real tokenizer as in Section 5. Confirm that 20 tokens are masked, 22 are in the loss, and the last label is the end-of-text id 151643.

### Change one thing and predict

In your training loop change the learning rate from 2e-4 to 2e-3 and the number of steps to 100 (keeping warmup and decay). **Before you run it**, predict (a) whether the final held-out score on the familiar-template set will be high, and (b) whether the run is safe to trust at step 100.

<details>
<summary>Answer</summary>

(a) Yes: in my run the final score on new pairs was 1.00. (b) No: the template set ended at 0.84, and in between (step 25) both sets were at 0.00 with valid JSON at 0.02 and 0.00, so a check at that step would have shown a collapsed model. The final training loss was 0.0001, indistinguishable from a healthy run's, so the only evidence is the held-out evaluation at several steps. Evaluate during the run, not only at the end.
</details>

### Step 3: Train and read the curve

Train the main recipe with `--log_every 1`. Copy the loss of steps 1 to 10 into a table and mark the step at which the held-out exact match first exceeds 0.95. Then repeat with `--lr 1e-5` and see how much later it learns.

### Step 4: Check the base and the file

Compute a digest of one base weight before and after training and confirm it is identical. Save the adapter, list its files and check that the size is 4 x 8,798,208 bytes plus a small header. Reload it on a fresh base and re-run the evaluation.

### Stretch

Make the task harder (for example, sentences with a distracting clause, or names and cities not in your lists) and find the training-set size at which the held-out exact match stops improving. State what you would do if exact match is high but the model adds extra JSON keys. No solution is given.

### What you should have noticed

The loss told you the run was healthy long before the held-out score could be read, and told you nothing about the 2e-3 run's collapse. The whole fine-tune was 10 steps. The recipe's other 240 steps were spent on a curve that had already flattened, which is a stopping rule you must write down yourself.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: Training loss is 0.0000 and held-out exact match is 1.00 on both sets. Is the model good?</b></summary>

Possibly, but a result that perfect is a reason to check the test, not to ship. Check leakage first: in the run, the program counted 0 shared (name, city) pairs and 0 shared prompts between training and test. Then ask whether the test can fail: Module 17 builds a harder set (new names, cities and roles, and sentence shapes with extra clauses) on which the same adapter scores 100/100 but the same weights quantized to NF4 score 76/100 and a two-example prompt scores 48/100. A test that every candidate passes cannot rank them.
</details>

<details>
<summary><b>Checkpoint 2: Valid JSON is high but exact match is zero after training. What do you check?</b></summary>

Look at what is wrong inside the parsed outputs: which fields differ, whether extra keys appear, whether the output ends at the first newline. In my runs the base model with a two-example prompt on the harder set failed by adding extra keys (52 of 100 failures were an extra key, none a wrong value), while the adapter never did. Also check the stop token: scoring takes the first line, and a model that does not emit its trained end-of-text id (because the evaluation used another tokenizer's id) keeps writing on the same line, which fails to parse.
</details>

<details>
<summary><b>Checkpoint 3: The loss curve looks fine but the held-out score is erratic between evaluations. What is the first suspect?</b></summary>

The learning rate. In the 2e-3 run the loss at every logged step looked like a normal curve with bumps, while the held-out score went 0.96, 0.00, 0.99, 1.00. Lower the learning rate by a factor of 5 to 10 and re-run, evaluate more often, and keep the best checkpoint by held-out score rather than the last one. If the score is stable but low, then look at the data, the mask and the capacity, in that order.
</details>

---

## Key takeaways

- **What is the shape of a small fine-tune?** Data and a scorer, a mask that puts loss only on the answer, a loop that updates only the adapter, and an evaluation in eval mode with greedy decoding on held-out data at several steps.
- **What does the real curve look like?** Loss 1.29 at step 1, 0.43 at step 5, 0.004 at step 10, held-out exact match 0.00 at step 0, 0.10 and 0.05 at step 5 and 0.98 and 1.00 at step 10, then flat to step 250.
- **What was the cost?** 8,798,208 trainable parameters (1.75%), a 35,237,104-byte adapter, a peak of 2,338 MiB at batch 8, and a base model whose weight digest was identical before and after.
- **Does QLoRA end up worse?** Not here: three seeds each of LoRA and QLoRA all scored 1.00 and 1.00 by step 25, though the 4-bit base started worse (valid JSON 0.11 against 0.63).
- **What does a learning rate that is too high look like?** At 2e-3 the held-out score fell to 0.00 at step 25 and ended at 0.84 on the new template while the final training loss, 0.0001, looked normal.
- **What does one that is too low look like?** At 1e-5 exact match was 0.00 until after step 25 and reached 0.99 and 0.81 at step 50: slow, not broken.
- **How much data and rank?** On this task 32 examples gave 1.00 from step 10, 8 examples plateaued at 0.96 on new pairs, and rank 1 matched rank 16 after 50 steps; these are facts about this task, found by training on slices and reading the held-out column.
- **Why is a perfect score not the end?** Because a test every candidate passes cannot rank them: check leakage, then make the test harder (Module 17).

## Glossary: terms in one line

- **label masking (-100)**: giving prompt tokens the label that the loss ignores, so only the answer is learned.
- **exact match**: the share of examples whose parsed output equals the reference record.
- **held-out set**: examples, here with unseen (name, city) pairs, that the model never trains on.
- **leakage**: test information present in the training data, which inflates scores.
- **warmup**: a short ramp of the learning rate from near zero at the start of training.
- **greedy decoding**: always choosing the most probable next token, so a test is repeatable.
- **padding side**: left for batched generation and right in this lesson's training batches.
- **adapter**: the saved low-rank matrices, here 35.2 MB; the base is loaded separately.
- **digest**: a hash of a weight tensor, used to prove that the base did not change.

---

## Further Reading & Sources

- [LoRA: Low-Rank Adaptation of Large Language Models (Hu et al., 2021)](https://arxiv.org/abs/2106.09685) - the adapter trained here (Module 12).
- [QLoRA: Efficient Finetuning of Quantized LLMs (Dettmers et al., 2023)](https://arxiv.org/abs/2305.14314) - the 4-bit variant compared here (Module 13).
- [Hugging Face PEFT documentation](https://huggingface.co/docs/peft/main/en/package_reference/lora) - `LoraConfig`, `get_peft_model`, saving and loading adapters.
- [Qwen2.5-0.5B model card](https://huggingface.co/Qwen/Qwen2.5-0.5B) - the base model; its tokenizer defines the end-of-text id 151643 used above.

---

## Next

[Module 15: Quantization: INT8, INT4 and GGUF](../15-quantization-int8-int4-gguf/README.md)
