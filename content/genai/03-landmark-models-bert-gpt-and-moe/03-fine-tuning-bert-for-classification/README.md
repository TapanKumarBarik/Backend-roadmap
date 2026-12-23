# Module 03: Fine-Tuning BERT for Classification

> **Difficulty**: Intermediate | **Estimated Time**: 50m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Fine-Tuning:**
> **Fine-tuning adds a small head and nudges a large body.** `BertForSequenceClassification` puts one new linear layer (768 x labels + labels numbers) on top of the pooled `[CLS]` vector and trains everything, body included, with a very small learning rate on a few hundred to a few thousand labelled examples. It works because the body already encodes language (Modules 00 to 02); it fails in four predictable ways: too few examples, a learning rate from the wrong decade, a model left in training mode, and a score computed on the training data.

**The question this lesson answers:** how do you turn a pretrained BERT into a classifier, how much new there really is, how many labelled examples it takes, and what goes wrong? You should leave able to build the model in three lines, to read its parameter list, to run a fine-tuning loop whose every number you can check, and to say why a held-out set and `model.eval()` are not optional.

---

## 1. Visual Mental Models: One Small Head on a Large Body

**Step 1: the forward pass of a classifier**

```mermaid
flowchart TD
    A["Input: [CLS] text [SEP]"] --> B["BERT body: 12 layers<br/>109,482,240 parameters"]
    B --> C["pooler_output<br/>one 768 vector"]
    C --> D["Dropout 0.1"]
    D --> E["Linear 768 to labels<br/>the only new weights"]
    E --> F["Softmax and cross-entropy"]
```

**Step 2: what the optimiser is allowed to change**

```mermaid
flowchart TD
    L["Loss on a labelled batch"] --> R{"Which parameters get gradients?"}
    R -- all of them --> F["Full fine-tuning<br/>109,483,778 trainable"]
    R -- head only --> H["Frozen body, linear probe<br/>1,538 trainable"]
    R -- all, with a huge step --> X["Learning rate 1e-3<br/>the body is overwritten"]
```

**Step 3: the two modes a PyTorch model has**

```mermaid
flowchart TD
    T["model.train()"] --> T1["Dropout active<br/>outputs differ per call"]
    V["model.eval()"] --> V1["Dropout off<br/>same input, same output"]
    T1 --> U["Right for the training loop"]
    V1 --> W["Right for evaluation and serving"]
```

Module 02 ended with two output tensors. Classification uses `pooler_output`: the `[CLS]` vector passed through the pooler that next-sentence prediction trained. The classification head is a single `nn.Linear(768, num_labels)` preceded by dropout, and `BertForSequenceClassification` adds nothing else. For three labels the head holds 768 x 3 + 3 = 2,307 numbers, against 109 million in the body.

The paper's recipe (Appendix A.3) is deliberately plain: a batch size of 16 or 32, an Adam learning rate of 5e-5, 3e-5 or 2e-5, and 2 to 4 epochs, with dropout kept at 0.1. It adds that data sets with more than about 100,000 examples "were far less sensitive to hyperparameter choice than small data sets", and in Section 4 that fine-tuning of the large model "was sometimes unstable on small datasets", so the authors ran several random restarts and kept the best on the development set. Both remarks matter below: a few hundred examples is exactly the regime where results move from run to run.

Fine-tuning is also cheap relative to pretraining. The paper states that all of its results "can be replicated in at most 1 hour on a single Cloud TPU, or a few hours on a GPU, starting from the exact same pre-trained model" (Section 3.2). Module 00 gave the other side of that ratio.

---

## 2. Reference: Adaptation Regimes and What They Cost

| Regime | Trainable parameters (2 labels) | Typical learning rate | Memory for optimiser state | When it is the right choice |
| :--- | :--- | :--- | :--- | :--- |
| **Full fine-tuning** | 109,483,778 (100%) | 2e-5 to 5e-5 | Adam keeps two extra copies of every trainable weight | The default when you have hundreds of labels or more |
| **Frozen body, linear head** | 1,538 (0.0014%) | 1e-3 or higher for the head | Almost none | Features are already good, or you must not change the body |
| **Training from scratch** | 109,483,778 (100%) | 1e-4 or higher plus warmup | As full | Only with very large labelled data; no pretraining benefit |
| **Prompting a decoder** | 0 | none | none | Lesson 08 onwards; no weight updates at all |

| Quantity | Value | How it is known |
| :--- | :--- | :--- |
| Head size, 2 labels | 1,538 | 768 x 2 + 2, checked in the lab |
| Head size, 5 labels | 3,845 | 768 x 5 + 5, checked in the lab |
| Loss of an untrained head, k labels | ln k (0.693 for 2) | uniform guess, checked in Section 4 |
| Default dropout | 0.1 | `hidden_dropout_prob` in the config, checked in the lab |
| Random seed effect on tiny data | large | paper Section 4; the lab uses one seed only |

---

## 3. Worked Example: How Many Labelled Examples Is Enough?

> [!NOTE]
> **A constructed scenario, not a real incident.** The team is invented and no company, date or cost is claimed. The numbers are real: they come from the lab below, which fine-tunes `bert-base-uncased` on slices of SST-2, a public movie-review sentiment set from the GLUE benchmark, and evaluates on its 872-sentence validation split.

**Setup (assumptions).** A team has no labelled data for a two-class text problem and can afford to label either 32, 128 or 256 examples before the first release. They ask what each choice buys. SST-2 stands in for their data: two classes, short texts. Everything is trained for 3 epochs with batch size 16 and learning rate 2e-5, from one random seed.

**Measured held-out accuracy (872 sentences):**

| Labelled training examples | Held-out accuracy | What it means |
| :--- | :--- | :--- |
| 0 (head left random) | 0.491 | a coin: nothing has been learned |
| 32 | 0.503 | still a coin: 6 optimiser steps are not enough |
| 128 | 0.700 | the first real signal: 24 steps |
| 256 | 0.828 | 48 steps |
| 67,349 (the public DistilBERT SST-2 checkpoint, a different, smaller model, for scale only) | 0.9106 | what a full training set reached |

Two reading rules before drawing conclusions. First, a held-out set of 872 sentences cannot resolve small differences: at an accuracy near 0.7 the standard error is about sqrt(0.7 x 0.3 / 872) = 0.016, so the 95% interval is roughly plus or minus 3 points, and a different seed would move each row by more than that for the small training sets (the paper says the same about its large model). The ordering 0.50, 0.70, 0.83 is far beyond that noise, but a gap of one or two points between two settings would not be.

Second, 32 examples gave 0.503, which is not "BERT cannot learn from 32 examples": it is "6 steps at 2e-5 move the head very little". With more epochs or a larger learning rate the picture would change. The table answers a narrow question, how this recipe behaves as data grows, and it is the right shape of evidence for a decision: a number per budget, on data the model never trained on.

**What the team should take away.** A few hundred labels bought a classifier well above chance, 0.83 at 256, and a full training set bought 0.91 with a smaller model. The labels are the scarce input; the compute for the experiment above is a few minutes on a laptop CPU. The next section shows the same procedure in numbers small enough to run in your browser.

---

## 4. Runnable Python Example: The Head, the Loss, Dropout and the Memoriser

The program below uses only the standard library (Run button). It checks four facts that the rest of the lesson relies on: how small the head is, what loss an untrained head must start at, what dropout does to repeated calls, and why training accuracy on a tiny set proves nothing. The output was produced by running it.

### Python (`fine_tuning_facts.py`)

```python
import math
import random

# 1. The classification head is tiny next to the body
BODY = 109_482_240                                   # bert-base-uncased, Module 02
for labels in (2, 3, 5):
    head = 768 * labels + labels                     # one 768 x labels matrix plus labels biases
    print(f"{labels} labels: head {head:>5,} parameters = {100 * head / (BODY + head):.4f}% of the model")

# 2. An untrained head knows nothing, so its loss is ln(number of labels)
for labels in (2, 3, 5):
    print(f"{labels} labels: loss of a uniform guess = ln({labels}) = {math.log(labels):.3f}")

# 3. Dropout: random in training mode, off in evaluation mode
def forward(x, training, rng, p=0.1):
    if not training:
        return sum(x)
    kept = [v / (1 - p) if rng.random() >= p else 0.0 for v in x]     # inverted dropout
    return sum(kept)

x = [1.0] * 100
rng = random.Random(0)
print("\ntrain mode, same input, five calls:", [round(forward(x, True, rng), 1) for _ in range(5)])
print("eval mode,  same input, five calls:", [round(forward(x, False, rng), 1) for _ in range(5)])

# 4. A memoriser: perfect on its 30 training examples, a coin flip on new ones (labels here are pure noise)
rng = random.Random(1)
def sample(n):
    return [((rng.random(), rng.random()), rng.randint(0, 1)) for _ in range(n)]

train, fresh = sample(30), sample(2000)
def nearest_label(point):
    return min(train, key=lambda t: (t[0][0] - point[0]) ** 2 + (t[0][1] - point[1]) ** 2)[1]

for name, data in (("training", train), ("held-out", fresh)):
    acc = sum(nearest_label(pt) == y for pt, y in data) / len(data)
    print(f"{name:<9} accuracy of the memoriser: {acc:.3f}")
```

**Output:**

```text
2 labels: head 1,538 parameters = 0.0014% of the model
3 labels: head 2,307 parameters = 0.0021% of the model
5 labels: head 3,845 parameters = 0.0035% of the model
2 labels: loss of a uniform guess = ln(2) = 0.693
3 labels: loss of a uniform guess = ln(3) = 1.099
5 labels: loss of a uniform guess = ln(5) = 1.609

train mode, same input, five calls: [105.6, 98.9, 97.8, 97.8, 94.4]
eval mode,  same input, five calls: [100.0, 100.0, 100.0, 100.0, 100.0]
training  accuracy of the memoriser: 1.000
held-out  accuracy of the memoriser: 0.494
```

Reading it. The head is about one part in 70,000 of the model, so "fine-tuning" is mostly adjusting what already exists. The loss of an untrained head is the log of the number of classes, a number you can check before training starts (the lab's first row: an accuracy of 0.491 with a random head). In training mode the same input gives five different sums because dropout zeroes a random tenth of the values; in evaluation mode it gives the same number every time. And the memoriser, which stores its 30 points and answers with the nearest one, scores 1.000 on the points it has seen and 0.494 on 2,000 new ones, because the labels were noise and there was nothing to learn: training accuracy is the number that cannot detect this.

---

## 5. Practical CLI Workflows: Reading a Fine-Tuned Checkpoint

A practitioner usually starts from somebody else's classifier. Everything below was run on real artifacts.

**Read the config of a published fine-tuned model** (the `distilbert-base-uncased-finetuned-sst-2-english` repository on the Hugging Face Hub):

```bash
curl -sL https://huggingface.co/distilbert/distilbert-base-uncased-finetuned-sst-2-english/resolve/main/config.json
```

```text
{
  "activation": "gelu",
  "architectures": [
    "DistilBertForSequenceClassification"
  ],
  "attention_dropout": 0.1,
  "dim": 768,
  "dropout": 0.1,
  "finetuning_task": "sst-2",
  "hidden_dim": 3072,
  "id2label": {
    "0": "NEGATIVE",
    "1": "POSITIVE"
  },
  "label2id": {
    "NEGATIVE": 0,
    "POSITIVE": 1
  },
  "max_position_embeddings": 512,
  "model_type": "distilbert",
  "n_heads": 12,
  "n_layers": 6,
  "seq_classif_dropout": 0.2,
  "vocab_size": 30522
}
```

(Lines that carry no information for this lesson are omitted.) Four things to read: the `architectures` entry names the head class, `id2label` is the only place the class names live, `finetuning_task` says what it was trained for, and `seq_classif_dropout` is the dropout applied just before the classifier. Using the wrong label order is silent: if you invert `id2label`, every prediction is wrong and nothing fails.

**Build your own head and read its parameters** (three custom labels, the labels travel with the config):

```python
from transformers import AutoModelForSequenceClassification

m = AutoModelForSequenceClassification.from_pretrained(
    "bert-base-uncased", num_labels=3,
    id2label={0: "bug", 1: "feature", 2: "question"},
    label2id={"bug": 0, "feature": 1, "question": 2})
print(m.config.id2label, m.config.hidden_dropout_prob)
for name, p in list(m.named_parameters())[-4:]:
    print(f"{name:<26}{str(tuple(p.shape)):<12}{p.numel():>9,}")
print(m.classifier, m.dropout)
print("trainable", f"{sum(p.numel() for p in m.parameters() if p.requires_grad):,}")
```

```text
{0: 'bug', 1: 'feature', 2: 'question'} 0.1
bert.pooler.dense.weight  (768, 768)    589,824
bert.pooler.dense.bias    (768,)            768
classifier.weight         (3, 768)        2,304
classifier.bias           (3,)                3
Linear(in_features=768, out_features=3, bias=True) Dropout(p=0.1, inplace=False)
trainable 109,484,547
```

The last two parameters are the new head: 2,304 + 3 = 2,307 numbers. The pooler directly before it is pretrained (it came from Module 02's checkpoint) and is trained further along with the body. The model has 109,484,547 trainable parameters: 109,482,240 + 2,307.

**Check a fine-tuned checkpoint on data you hold out.** The public DistilBERT SST-2 model (66,955,010 parameters, six layers plus a pre-classifier layer and the head) scored 0.9106 on the 872 validation sentences, which is the reference line in Section 3. Evaluating somebody's checkpoint on your own held-out set before relying on it is the cheapest check there is.

---

## Going deeper: what changes, what stays, and why small data is fragile

**What gets updated.** With a learning rate of 2e-5 and 24 steps, no weight of the body moves far: AdamW changes each weight by about the learning rate per step, so after 24 steps by at most about 24 x 2e-5 = 5e-4 per weight, against typical weight scales of order 0.02 (the config's `initializer_range`). The body is nudged, not rewritten. At 1e-3, fifty times larger, the same count of steps can move weights by 0.024, as large as the weights themselves, which is why the lab's 1e-3 run has lost what pretraining gave it. This is an order-of-magnitude argument, not a measurement of the weights; the lab measures its consequence instead.

**Why the head's loss starts near ln k.** With a random head the logits are tiny, the softmax is close to uniform, and the cross-entropy sits near ln k. In the lab the from-scratch run in Step 3 ended at 0.704, essentially ln 2, which is what a model that learnt nothing looks like. A starting loss far above ln k means the head was initialised badly or the labels are mis-aligned; a start near it is the healthy case, and the number is worth printing.

**Why the learning rate is small.** The head starts from random values and needs to move; the body starts from values that took days of TPU time to find. A single rate for both is a compromise. Practitioners therefore often give the head a larger rate than the body (two parameter groups), and warm the rate up from zero over the first few percent of the steps; RoBERTa's paper used a linear warmup over 6% of the steps for its GLUE runs. The lab keeps one constant rate to keep every number checkable.

**Unstable on small data.** The paper's remark that fine-tuning "was sometimes unstable on small datasets" is the practical reason for restarts: the head's random initialisation and the data order change from seed to seed, and with 128 examples the result can differ by several points. Report the mean and spread over several seeds or pick on a validation set that is separate from your test set, as the paper did with its development set.

**Evaluation hygiene.** Three sets are used in practice: the training set that updates weights, a development (validation) set for choosing epochs and learning rates, and a test set that is touched once. The lab's 872 sentences are SST-2's validation split, never used for training; they act as the held-out set for a sweep, and a real project would also keep a test set that the sweep never saw.

**Sequence length and padding.** The lab truncates to 64 word pieces and pads each batch only to its longest sentence, which keeps CPU time down. For tasks with longer texts the 512 limit of Module 02 applies, and the choice between truncating the end, the start or both is a modelling decision, because the pooled `[CLS]` vector summarises whatever fits.

**Multi-label and regression.** The same class handles other targets: `problem_type` in the config switches the loss. With `num_labels=1` it becomes regression (mean squared error), and with multi-label classification it uses a sigmoid per label and binary cross-entropy. The head size stays 768 x labels + labels.

---

## Hands-on lab: the data sweep, the learning-rate trap, the frozen body and the eval switch

**Goal.** By the end you will have fine-tuned `bert-base-uncased` on slices of SST-2 and measured held-out accuracy at four data sizes, compared full fine-tuning with a frozen body and with a learning rate of 1e-3, and with a randomly initialised BERT, and shown that a model left in training mode answers differently on repeated calls.

**Setup.** Step 1 is the standard-library program of Section 4 (Run button). Steps 2 to 4 need `pip install torch transformers datasets` and download `bert-base-uncased`, the SST-2 dataset and (step 4) nothing else. They are plain code blocks. Versions used: transformers 5.27.1, torch 2.16.0 (CPU), datasets from the same environment. Timings in parentheses were measured on a CPU shared with other jobs, so they are only an order of magnitude; your accuracy may differ in the last digit or two because of threading.

### Step 1: The head, the loss and the memoriser

Run the program of Section 4. Find (a) the head size for 5 labels, (b) the loss of a uniform guess for 2 labels, and (c) the gap between the memoriser's training and held-out accuracy.

### Change one thing and predict

In the memoriser, change `sample(30)` for the training set to `sample(2000)` (and keep the 2000 fresh points). **Before you run it**, predict the training and held-out accuracy of the memoriser.

<details>
<summary>Answer</summary>

The training accuracy stays 1.000 (each stored point is its own nearest neighbour), and the held-out accuracy stays near 0.5, because the labels are random and a bigger memory does not make them predictable. With real structure in the labels the held-out accuracy would rise with more data; with noise it does not. This is the same reason the lab reports held-out numbers only.
</details>

### Step 2: The data sweep

```python
import time, random
import torch
from datasets import load_dataset
from transformers import AutoTokenizer, AutoConfig, AutoModelForSequenceClassification

tok = AutoTokenizer.from_pretrained("bert-base-uncased")
data = load_dataset("nyu-mll/glue", "sst2")
dev = data["validation"]                                    # 872 sentences, never trained on

def batches(texts, labels, size, shuffle_seed=None):
    idx = list(range(len(texts)))
    if shuffle_seed is not None:
        random.Random(shuffle_seed).shuffle(idx)
    for i in range(0, len(idx), size):
        sel = idx[i:i + size]
        enc = tok([texts[j] for j in sel], padding=True, truncation=True, max_length=64, return_tensors="pt")
        yield enc, torch.tensor([labels[j] for j in sel])

def accuracy(model):
    model.eval()                                            # dropout off for evaluation
    right = 0
    with torch.no_grad():
        for enc, y in batches(dev["sentence"], dev["label"], 128):
            right += (model(**enc).logits.argmax(-1) == y).sum().item()
    return right / len(dev)

def run(n, lr=2e-5, epochs=3, freeze=False, scratch=False, seed=0, bs=16):
    torch.manual_seed(seed)
    train = data["train"].shuffle(seed=seed).select(range(n)) if n else None
    if scratch:                                             # same architecture, random weights
        model = AutoModelForSequenceClassification.from_config(AutoConfig.from_pretrained("bert-base-uncased", num_labels=2))
    else:
        model = AutoModelForSequenceClassification.from_pretrained("bert-base-uncased", num_labels=2)
    if freeze:
        for p in model.bert.parameters():
            p.requires_grad = False
    trainable = sum(p.numel() for p in model.parameters() if p.requires_grad)
    t0, last = time.time(), float("nan")
    if n:
        opt = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=lr)
        model.train()                                       # dropout on for training
        for ep in range(epochs):
            losses = []
            for enc, y in batches(train["sentence"], train["label"], bs, shuffle_seed=ep):
                loss = model(**enc, labels=y).loss
                opt.zero_grad(); loss.backward(); opt.step(); losses.append(loss.item())
            last = sum(losses) / len(losses)
    acc = accuracy(model)
    print(f"n={n:<4} lr={lr:<7} freeze={freeze!s:<5} scratch={scratch!s:<5} trainable={trainable:>11,} last-epoch loss={last:.3f} dev accuracy={acc:.3f}  ({time.time()-t0:.0f}s)", flush=True)

for n in (0, 32, 128, 256):
    run(n)
```

**Output:**

```text
n=0    lr=2e-05   freeze=False scratch=False trainable=109,483,778 last-epoch loss=nan dev accuracy=0.491  (55s)
n=32   lr=2e-05   freeze=False scratch=False trainable=109,483,778 last-epoch loss=0.587 dev accuracy=0.503  (93s)
n=128  lr=2e-05   freeze=False scratch=False trainable=109,483,778 last-epoch loss=0.532 dev accuracy=0.700  (289s)
n=256  lr=2e-05   freeze=False scratch=False trainable=109,483,778 last-epoch loss=0.330 dev accuracy=0.828  (210s)
```

This is the table of Section 3. The first row has no training at all, so its 0.491 is the accuracy of a random head on a split that is 50.9% positive. The last-epoch loss is the mean training loss of the third epoch, which is a training number: it falls from 0.587 to 0.330 as data grows, and the accuracy on unseen sentences rises with it, but neither says the other is trustworthy until the held-out column agrees.

### Step 3: Break the recipe three ways

```python
run(128, freeze=True, lr=1e-3)          # only the 1,538 head parameters, with a larger head rate
run(128, lr=1e-3)                       # full fine-tuning with a learning rate 50 times too large
run(256, scratch=True, lr=5e-5)         # the same architecture without pretraining
```

**Output:**

```text
n=128  lr=0.001   freeze=True  scratch=False trainable=      1,538 last-epoch loss=0.743 dev accuracy=0.539  (73s)
n=128  lr=0.001   freeze=False scratch=False trainable=109,483,778 last-epoch loss=0.732 dev accuracy=0.509  (228s)
n=256  lr=5e-05   freeze=False scratch=True  trainable=109,483,778 last-epoch loss=0.704 dev accuracy=0.509  (135s)
```

Compare each line with its healthy counterpart (n=128, lr 2e-5: 0.700 and loss 0.532; n=256, lr 2e-5: 0.828 and loss 0.330). The frozen body with only the head trained reached 0.539 on the held-out set, barely above chance: with 128 examples and 24 steps the pooled `[CLS]` vector from a body pretrained for masked words and next-sentence prediction did not make a good sentiment feature on its own in 24 steps, and the likely reason is that nothing in the body could move to help. The 1e-3 run has a final loss of 0.732, above ln 2 = 0.693, and 0.509 held-out accuracy: the large steps destroyed what the body knew and the model is no better than a coin. The scratch run with the same architecture and 256 examples ended at loss 0.704 (about ln 2) and 0.509 accuracy: without pretraining nothing is learnt from so little data, which is the point of Module 00 in one line.

### Step 4: Training mode and the eval switch

```python
import torch
from transformers import AutoTokenizer, AutoModelForSequenceClassification

torch.manual_seed(0)
tok = AutoTokenizer.from_pretrained("bert-base-uncased")
model = AutoModelForSequenceClassification.from_pretrained("bert-base-uncased", num_labels=2)
enc = tok("a quiet, moving film", return_tensors="pt")
print("model.training right after from_pretrained:", model.training)

def three_calls():
    with torch.no_grad():                                   # no_grad switches off gradients, not dropout
        return [[round(v, 4) for v in model(**enc).logits[0].tolist()] for _ in range(3)]

model.train()                                               # what a fine-tuning loop does
print("after model.train(), under no_grad:", three_calls())
model.eval()
print("after model.eval():                ", three_calls())
```

**Output:**

```text
model.training right after from_pretrained: False
after model.train(), under no_grad: [[-0.3045, -0.1109], [0.1434, -0.2118], [0.0362, -0.5568]]
after model.eval():                 [[-0.0855, -0.3016], [-0.0855, -0.3016], [-0.0855, -0.3016]]
```

Three facts. `from_pretrained` returns the model already in evaluation mode, so a service that only loads and serves is fine. A fine-tuning loop calls `model.train()`; if the same process then serves or evaluates without calling `model.eval()`, dropout stays on and identical requests get different answers (the second line: the first logit ranges from -0.30 to 0.14 for one input). And `torch.no_grad()` is not a substitute for `eval()`: it was active on that line and the outputs still varied.

### Stretch

Repeat the n=128 and n=256 runs for seeds 1 and 2 (`run(128, seed=1)` and so on) and report the mean and range of the held-out accuracy at each size. Decide whether the 128 versus 256 difference survives the seed-to-seed spread. No solution is given.

### What you should have noticed

Three numbers, 0.50, 0.70 and 0.83, say more about fine-tuning than any description: it needs enough steps and examples to move the head, and then it climbs quickly. The three broken runs all ended near 0.5, and each had a different cause (a body that could not adapt, a step size that wiped the body, no pretraining), which is why the recipe's constants are not decoration. The training loss did not say any of this; the held-out column did.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: A classifier fine-tuned for 50 epochs on 30 tickets has 0.002 training loss and scores 51% on 100 held-out tickets. What happened and what do you change?</b></summary>

It memorised the training set, as the nearest-neighbour memoriser of Section 4 did: 109 million parameters can store 30 examples exactly while learning nothing that transfers. Check: print training and held-out accuracy side by side after every epoch; when the training number keeps rising while the held-out one is flat or falling, stop. Change: 2 to 4 epochs as in the paper, more labels, a held-out set used for choosing the epoch, and several seeds.
</details>

<details>
<summary><b>Checkpoint 2: The same text sent twice to your service returns different labels. What do you check first?</b></summary>

Whether the model is in training mode. Print `model.training` at startup and after any code path that may call `model.train()`; assert it is `False` in the serving process, and add a test that sends one input twice and requires identical logits. In Step 4 `no_grad` alone did not prevent the variation.
</details>

<details>
<summary><b>Checkpoint 3: After a retraining with a template that sets <code>lr=1e-3</code>, the new model predicts one class for every input. Is the data to blame?</b></summary>

Suspect the learning rate first: the lab's 1e-3 run ended with a loss above ln 2 and 0.509 held-out accuracy, a model that had lost its pretraining. Check: the training loss in the first epoch (it should fall from near ln k, not stay flat or rise), the share of predictions per class on the held-out set, and rerun with 2e-5. Only then look at the data.
</details>

---

## Key takeaways

- **What does fine-tuning add to BERT?** One linear layer of 768 x labels + labels numbers (1,538 for two labels, 2,307 for three) on the pooled `[CLS]` vector, while all 109 million body parameters keep training.
- **What loss should a new head start at?** About ln k for k labels, 0.693 for two, so a first-epoch loss far from that points to bad labels or bad initialisation.
- **How many labels does it take?** On SST-2 with this recipe, 0.503 held-out accuracy at 32 examples, 0.700 at 128 and 0.828 at 256, against 0.9106 for a public model trained on 67,349; single-seed numbers on 872 sentences carry about plus or minus 3 points.
- **What breaks it?** A frozen body gave 0.539 at 128 examples, a learning rate of 1e-3 gave 0.509 with a loss above ln 2, and the same architecture without pretraining gave 0.509 at 256 examples.
- **Why do you need `model.eval()` and a held-out set?** In training mode the same input gave logits from -0.30 to 0.14 across three calls (and `no_grad` did not help), and a memoriser scored 1.000 on its training data and 0.494 on new data.
- **What is the paper's recipe?** Batch size 16 or 32, learning rate 5e-5, 3e-5 or 2e-5, 2 to 4 epochs, dropout 0.1, with several restarts on small data sets because fine-tuning was sometimes unstable there.

## Glossary: terms in one line

- **fine-tuning**: continuing to train a pretrained model on a small labelled set for one task.
- **classification head**: the new linear layer that maps the pooled vector to class scores.
- **linear probe (frozen body)**: training only the head while the pretrained body stays fixed.
- **learning rate**: the step size of the optimiser, 2e-5 to 5e-5 for BERT fine-tuning.
- **epoch**: one pass through the training set.
- **held-out (validation) set**: labelled data the model never trains on, used to measure generalisation.
- **dropout / `model.eval()`**: random zeroing of activations during training, switched off by `eval()`.
- **id2label**: the config's map from class number to class name.

---

## Further Reading & Sources

- [BERT (Devlin et al., 2018)](https://arxiv.org/abs/1810.04805) - Section 3.2 (fine-tuning and its cost), Section 4 (instability on small data sets), Appendix A.3 (the hyperparameter range).
- [GLUE: A Multi-Task Benchmark and Analysis Platform for Natural Language Understanding (Wang et al., 2018)](https://arxiv.org/abs/1804.07461) - the benchmark SST-2 belongs to.
- [Recursive Deep Models for Semantic Compositionality Over a Sentiment Treebank (Socher et al., 2013)](https://aclanthology.org/D13-1170/) - the origin of the sentiment treebank behind SST-2.
- [RoBERTa (Liu et al., 2019)](https://arxiv.org/abs/1907.11692) - the GLUE fine-tuning setup with a linear warmup over 6% of the steps.
- [distilbert-base-uncased-finetuned-sst-2-english](https://huggingface.co/distilbert/distilbert-base-uncased-finetuned-sst-2-english) - the public checkpoint whose config and accuracy are read above.
- [Hugging Face documentation: BertForSequenceClassification](https://huggingface.co/docs/transformers/en/model_doc/bert#transformers.BertForSequenceClassification) - the class and its `num_labels` and `problem_type` options.

---

## Next

[Module 04: BERT Variants: RoBERTa, DistilBERT, DeBERTa](../04-bert-variants-roberta-distilbert-deberta/README.md)
