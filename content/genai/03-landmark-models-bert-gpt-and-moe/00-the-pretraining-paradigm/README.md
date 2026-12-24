# Module 00: The Pretraining Paradigm

> **Difficulty**: Intermediate | **Estimated Time**: 35m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Self-Supervised Pretraining:**
> **The text is its own answer key.** Hide or shift part of a sentence and the part you hid is the label, so every token in a corpus yields a free training example with no human annotation. That makes training on billions of words possible. It does not make a label for every task appear: whether a ticket is urgent or a review is sarcastic is not written anywhere in the raw text, so a second phase (fine-tuning or prompting) is still needed for those.

**The question this lesson answers:** if nobody labels the data, where do the training labels come from, how much of that free signal is there, and which tasks still need labels afterwards? You should leave able to build both kinds of free training pair by hand, to say why a suspiciously low loss is a bug and not a success, and to explain why one pretrained model is reused for many tasks.

---

## 1. Visual Mental Models: Where the Labels Come From

**Supervised learning: one person-made label per example**

```mermaid
flowchart TD
    A["Raw text: I loved this movie"] --> B["A person reads it and writes POSITIVE"]
    B --> C["One labelled example"]
```

**Self-supervised pretraining: the label is already in the text**

```mermaid
flowchart TD
    A["Raw text: the cat sat on the mat"] --> B["Hide or shift part of it"]
    B --> C["Many free pairs from one sentence"]
    C --> D["Phase 1: pretrained weights"]
```

**The two phases, and the two ways to build the free pairs**

```mermaid
flowchart TD
    Corpus["Unlabelled corpus"] --> Obj{"Which objective?"}
    Obj -- hide a word, predict it --> MLM["Masked LM (BERT)<br/>sees both sides"]
    Obj -- predict the next word --> CLM["Causal LM (GPT)<br/>sees the left side only"]
    MLM --> P1["Phase 1: pretrain once"]
    CLM --> P1
    P1 --> P2["Phase 2: fine-tune on a few labels<br/>or prompt with no weight updates"]
```

Both objectives are self-supervised, and they differ only in which part of the text is hidden. Masked language modelling (Lessons 01 to 05) lets the model look left and right of the hidden word, so it needs an encoder with bidirectional attention. Causal language modelling (Lesson 06 onwards) predicts word `t+1` from words up to `t`, so it needs the causal mask from Track 02 to stop the model reading the answer.

Two papers made this recipe famous in 2018. Radford et al. ([GPT-1](https://cdn.openai.com/research-covers/language-unsupervised/language_understanding_paper.pdf)) pretrained a 12-layer decoder with a language-modelling objective on BooksCorpus, "over 7,000 unique unpublished books", then fine-tuned it on each task. Devlin et al. ([BERT](https://arxiv.org/abs/1810.04805)) pretrained an encoder with masked words on BooksCorpus (800M words) plus English Wikipedia (2,500M words), then fine-tuned it the same way.

---

## 2. Reference: Supervised Versus Self-Supervised

| Property | Supervised learning | Self-supervised pretraining |
| :--- | :--- | :--- |
| **Where the label comes from** | A person or a labelling pipeline | The raw text itself |
| **Examples per document of n tokens** | 1 (one label per document) | about n - 1 (causal), about 0.15 n (BERT's masked targets) |
| **Cost** | Annotation time and money | GPU time, run once per base model |
| **What you get** | A model for one task | General-purpose weights to adapt |
| **Can it learn any target?** | Any target a person can label | Only targets the text already contains |

| Phase | Signal | Labels needed | Typical role |
| :--- | :--- | :--- | :--- |
| **Causal LM pretraining** | Predict token t+1 from tokens up to t | None | Generation, prompting |
| **Masked LM pretraining** | Predict the hidden words from both sides | None | Encoding, classification, search |
| **Fine-tuning** | Add a small head, train on `(text, label)` pairs | Hundreds to thousands | A specific task with a fixed label set |
| **Prompting** | Put instructions or examples in the input | None | Quick start, no weight updates |

---

## 3. Worked Example: A Ticket Classifier With Few Labels

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup is invented to show the arithmetic. It names no real company or team, and the counts are assumptions chosen for round numbers. The loss numbers further down come from the program in Section 4.

**Setup (assumptions).** A team has 50,000 unlabelled support tickets averaging 120 tokens each, and has had 400 of them labelled "urgent" or "not urgent". Someone argues: "pretraining needs no labels, so we do not need those 400."

**What the arithmetic says.**

- Free next-token pairs in the tickets: 50,000 x (120 - 1) = 5,950,000.
- Free masked targets at BERT's 15% rate, per pass over the data: 50,000 x 120 x 0.15 = 900,000.
- Labels for the thing the team cares about: 400.

Continuing to pretrain on the tickets is cheap in labels and can teach the model the team's vocabulary and phrasing. But "urgent" is a decision somebody made about each ticket. The text of a ticket does not contain it, so none of the 5,950,000 pairs can teach it, and the 400 labels are the only supervision for the target the team wants. The fix is the two-phase recipe: pretrain (or start from a public checkpoint), then fine-tune on the 400 labels (Lesson 03) and measure on tickets that were not used for training.

**The second trap in the same project.** A team writing its own causal training loop passes `labels = input_ids` and forgets to shift them by one position. Token `t` is then asked to predict token `t`, which it can read directly. The loss collapses toward zero, and the table in Section 4 shows what that looks like. A falling training loss is not evidence of learning when the labels leak.

---

## 4. Runnable Python Example: Free Pairs, and the Loss That Lies

The program below uses only the standard library, so the Run button on it works in your browser. Part 1 builds the two kinds of free pair from one sentence. Part 2 counts them for a corpus. Part 3 trains a tiny word-pair counting model twice on the same text, once with correctly shifted labels and once with the unshifted bug, and compares the losses. Every output line shown was produced by running it.

### Python (`free_labels.py`)

```python
import math
import random

# 1. One sentence, two kinds of free labels
sentence = "the cat sat on the mat".split()

print("Causal pairs (predict the next word from the words before it):")
for i in range(len(sentence) - 1):
    print(f"  {' '.join(sentence[:i + 1]):<22} -> {sentence[i + 1]}")

rng = random.Random(3)
position = rng.randrange(len(sentence))
masked = sentence[:position] + ["[MASK]"] + sentence[position + 1:]
print("\nOne masked pair (hide a word, predict it from both sides):")
print(f"  {' '.join(masked)} -> {sentence[position]}")

# 2. Counting the free labels in a corpus
documents, tokens_per_document = 1000, 200
causal_pairs = documents * (tokens_per_document - 1)
masked_targets = round(documents * tokens_per_document * 0.15)
print(f"\n{documents} documents of {tokens_per_document} tokens:")
print(f"  human labels (one per document): {documents:,}")
print(f"  causal pairs:                    {causal_pairs:,}")
print(f"  masked targets at 15%:           {masked_targets:,}")

# 3. A loss that looks wonderful and means nothing: a bigram model with and without the shift
train = ("the cat sat on the mat . the dog sat on the rug . a cat saw the dog . "
         "the dog saw a cat on the mat . a dog sat on a mat .").split()
held_out = "the cat saw a dog on the rug .".split()
vocab = sorted(set(train) | set(held_out))
V = len(vocab)
ALPHA = 0.01


def fit(pairs):
    counts = {}
    for given, target in pairs:
        counts.setdefault(given, {}).setdefault(target, 0)
        counts[given][target] += 1
    return counts


def loss(counts, pairs):
    total = 0.0
    for given, target in pairs:
        row = counts.get(given, {})
        p = (row.get(target, 0) + ALPHA) / (sum(row.values()) + ALPHA * V)    # a little smoothing
        total += -math.log(p)
    return total / len(pairs)


shifted = lambda seq: list(zip(seq[:-1], seq[1:]))      # token t predicts token t+1
unshifted = lambda seq: list(zip(seq, seq))             # token t predicts token t (the bug)

print(f"\nvocabulary {V} words, a blind guess costs ln({V}) = {math.log(V):.3f}")
for name, make in [("shifted labels", shifted), ("unshifted labels", unshifted)]:
    model = fit(make(train))
    print(f"{name:<17} train loss {loss(model, make(train)):.3f}   held-out loss {loss(model, make(held_out)):.3f}")
```

**Output:**

```text
Causal pairs (predict the next word from the words before it):
  the                    -> cat
  the cat                -> sat
  the cat sat            -> on
  the cat sat on         -> the
  the cat sat on the     -> mat

One masked pair (hide a word, predict it from both sides):
  the [MASK] sat on the mat -> cat

1000 documents of 200 tokens:
  human labels (one per document): 1,000
  causal pairs:                    199,000
  masked targets at 15%:           30,000

vocabulary 10 words, a blind guess costs ln(10) = 2.303
shifted labels    train loss 0.792   held-out loss 1.696
unshifted labels  train loss 0.025   held-out loss 0.030
```

Six words gave five causal pairs; the masked pair hides `cat` and asks for it back from both sides. For a 1,000-document corpus with 200 tokens each, the free causal pairs outnumber document labels 199 to 1.

The last two lines are the warning. The honest model (shifted labels) scores 0.792 on its own training text and 1.696 on a sentence it has not seen, well under the blind-guess cost of 2.303 but nowhere near zero. The leaky model (token `t` predicts token `t`) scores 0.025 and 0.030: it looks far better and has learned nothing, because the answer is the input. Its held-out loss is as low as its training loss because the leak works on any text.

<!-- play: genai-training-pairs -->

---

## 5. Practical CLI Workflows: Read a Pretrained Model Before You Train on It

Everything here was run against the public `gpt2` checkpoint (124M parameters, a decoder pretrained with the causal objective).

**Read its config.** The file is small and says what the objective needs:

```bash
curl -sL https://huggingface.co/openai-community/gpt2/resolve/main/config.json
```

```text
{
  "activation_function": "gelu_new",
  "architectures": ["GPT2LMHeadModel"],
  "bos_token_id": 50256,
  "eos_token_id": 50256,
  "model_type": "gpt2",
  "n_embd": 768,
  "n_head": 12,
  "n_layer": 12,
  "n_positions": 1024,
  "vocab_size": 50257
}
```

(Dropout, initialiser and summary-head lines are omitted, and arrays are compacted.) `GPT2LMHeadModel` is the class with the language-modelling head, the one that accepts `labels` and shifts them internally. `n_positions` is 1,024: the longest context the model can score, and so the longest span over which one pair's prefix can run. `vocab_size` 50,257 is the number that sets the blind-guess loss, ln 50,257 = 10.825. The beginning-of-sequence and end-of-sequence ids are the same token, 50256.

**Count what is inside and how many pairs a paragraph gives.**

```python
import math, torch
from transformers import GPT2LMHeadModel, GPT2TokenizerFast

tok = GPT2TokenizerFast.from_pretrained("gpt2")
model = GPT2LMHeadModel.from_pretrained("gpt2").eval()
c = model.config
tot = sum(p.numel() for p in model.parameters())
emb = model.transformer.wte.weight.numel(); pos = model.transformer.wpe.weight.numel()
blocks = sum(p.numel() for p in model.transformer.h.parameters())
print(f"total {tot:,} | token table {emb:,} ({100*emb/tot:.1f}%) | position table {pos:,} | 12 blocks {blocks:,} | head tied to token table: {model.lm_head.weight.data_ptr() == model.transformer.wte.weight.data_ptr()}")
para = "Self-supervised pretraining turns raw text into training data. Each token of a document becomes the answer to the question asked by the tokens before it, so a single paragraph yields as many training examples as it has tokens."
ids = tok(para)["input_ids"]
print("words", len(para.split()), "gpt-2 tokens", len(ids), "-> next-token pairs", len(ids) - 1)
```

```text
total 124,439,808 | token table 38,597,376 (31.0%) | position table 786,432 | 12 blocks 85,054,464 | head tied to token table: True
words 38 gpt-2 tokens 45 -> next-token pairs 44
```

The 124,439,808 parameters are 38.6 million in the token table (31%), 0.8 million in the learned position table and 85.1 million in twelve blocks. The output head is the token table used again (tied), so it adds nothing. Counting pairs: the 38-word paragraph is 45 GPT-2 tokens, so it yields 44 next-token pairs, not 37. Pairs are counted in tokens, which is why the lesson's word-level counts (Section 4) are a lower bound for a real tokenizer.

**Read the loss one token at a time.** A single number hides which predictions were cheap. This prints the loss of each token of the pangram given the tokens before it:

```python
text = "The quick brown fox jumps over the lazy dog."
enc = tok(text, return_tensors="pt")
with torch.no_grad():
    logits = model(**enc).logits[0]
lp = torch.log_softmax(logits, -1)
t = enc["input_ids"][0]
print(f"{'token':<8}{'predicted from':<34}{'loss':>7}{'top guess':>12}")
for i in range(1, len(t)):
    print(f"{tok.decode(t[i]):<8}{tok.decode(t[:i])[-30:]!r:<34}{-lp[i-1, t[i]].item():7.2f}{tok.decode(lp[i-1].argmax()):>12}")
```

```text
token   predicted from                       loss   top guess
 quick  'The'                                8.71           
 brown  'The quick'                          8.90           -
 fox    'The quick brown'                    6.26          ie
 jumps  'The quick brown fox'                4.86          es
 over   'The quick brown fox jumps'          2.75          up
 the    'The quick brown fox jumps over'     0.86         the
 lazy   'quick brown fox jumps over the'     7.25       fence
 dog    ' brown fox jumps over the lazy'     3.82           ,
.       'wn fox jumps over the lazy dog'     2.41         and
```

The nine losses average to 5.09, the library's number for this sentence, so the table is the loss decomposed. The first words cost 8.7 and 8.9 because nothing yet says which sentence this is; `over` costs 2.75 and `the` after `over` only 0.86 (it was the model's top guess); `lazy` costs 7.25 because the model expected `fence`. One sentence of pretraining is 9 of these small questions, and a real pretraining run is billions of them. (Some of the top guesses start with a space, so their column looks empty; the model predicts tokens that carry their leading space.)

---

## Going deeper: the first recipes, in numbers

**GPT-1 (Radford et al., 2018).** The paper defines the two-stage recipe and its numbers: pretraining on BooksCorpus, "over 7,000 unique unpublished books", with a 12-layer decoder with 768-dimensional states, 12 attention heads and 3,072-dimensional feed-forward layers, a byte-pair vocabulary with 40,000 merges, learned position embeddings, and training for 100 epochs on minibatches of 64 contiguous sequences of 512 tokens at a peak learning rate of 2.5e-4. It reports a token-level perplexity of 18.4 on that corpus. Fine-tuning reuses most of the settings: for most tasks a learning rate of 6.25e-5, batch size 32 and 3 epochs, with a linear decay after a warm-up of 0.2% of training. Two details matter for this lesson. During fine-tuning the paper keeps the language-modelling loss as an auxiliary term with weight 0.5, which it found improved generalisation and sped up convergence: the free signal of Phase 1 is not thrown away in Phase 2. And the only parameters added for fine-tuning are the output matrix and embeddings for a few delimiter tokens, the same "small head" idea that Module 03 measures for BERT.

**BERT's pretraining table.** BERT trained on BooksCorpus (800M words) and English Wikipedia (2,500M words), 3.3 billion words in total, for 1,000,000 steps of 256 sequences of up to 512 tokens, with the first 90% of steps at length 128. The paper trains with two tasks (masked words and next sentence), takes 4 days on 16 TPU chips for BERT-base and the same 4 days on 64 chips for BERT-large. Both papers have the shape the lesson describes: the cost sits in Phase 1.

**Why token counts and not document counts are the right unit.** A supervised label is per example; a self-supervised target is per token. A corpus of 3.3 billion words is billions of targets, and the paper's 131 billion token positions read over 40 epochs are the scale at which the loss starts to say something. Labels do not scale that way: the lab's 400-label ticket set is a thousand times smaller than the 5.95 million free pairs in the same project.

**What the free signal cannot do.** It teaches whatever helps predict text, which includes grammar, facts that are frequently stated, style, and also errors, bias and noise that the corpus contains. Pretraining on a corpus does not tell the model which statements are true, which are wanted, or which format to answer in. Those come from Phase 2 (fine-tuning on chosen examples, or later instruction tuning and preference training, which come later in the course) and from the prompt.

**Why a small loss on one text proves nothing.** Memorising a few sentences is easy for a 124-million-parameter model, so a training loss near zero is also what an honest model reaches when it simply memorises (the lab's step 3 shows this). The leak is detected by the held-out loss, and by a sanity check on the first steps (loss near ln V at the start, falling slowly).

**Where the objective comes from.** Predicting the next word from the words before it is the objective of classical statistical language models, which the lab's counting model imitates with one word of context. What GPT changed was the model that does the predicting (a deep Transformer reading up to 512 or 1,024 tokens), and what BERT changed was the question (fill in a blank using both sides). The training signal is the same free signal.

---

**How big is Phase 1, and how small is Phase 2?**

**BERT's pretraining, from the paper's own numbers.** BERT trained with batches of 256 sequences of 512 tokens for 1,000,000 steps, which the paper calls "approximately 40 epochs over the 3.3 billion word corpus". That is 256 x 512 = 131,072 token positions per step (the paper rounds to 128,000), and 131,072 x 1,000,000 = about 131 billion positions read. Only 15% of positions are predicted, so about 19.7 billion masked targets were scored in total. The paper reports that the masked model "does converge slightly slower" than a left-to-right one because of this, and Appendix C.1 shows how accuracy grows with the number of steps.

**The cost split.** BERT-base was pretrained on 4 Cloud TPUs in Pod configuration (16 TPU chips) for 4 days: 16 x 96 = 1,536 chip-hours. The paper says that all of its results "can be replicated in at most 1 hour on a single Cloud TPU, or a few hours on a GPU", starting from the same pretrained model (Section 3.2). A Cloud TPU in that setup is 4 chips, so that is at most about 4 chip-hours, roughly 380 times less. This is the economic point of the paradigm: the expensive step is done once and shared, and each task pays only for its own small step.

**Causal and masked pairs use the text differently.** A causal model scores every position, because every token except the first has a left context and a next word. A masked model scores about 15% of positions per pass, but each target is predicted from both sides. Neither is "more self-supervised"; they are two ways to cut the same text into question and answer.

**Why the 15% is not 100% `[MASK]`.** The `[MASK]` symbol never appears when the model is used on real tasks. BERT therefore replaces a chosen word with `[MASK]` 80% of the time, with a random word 10% of the time and leaves it unchanged 10% of the time, and predicts the original in all three cases. Lesson 01 shows how much that choice matters (less than the folklore says).

**What a loss value is worth.** For a uniform guess over a vocabulary of V tokens, cross-entropy is ln V; for GPT-2's 50,257 tokens that is 10.825. A freshly initialised model should start near it, and a loss far below any plausible floor in the first steps is a leak, not progress.

---

## Hands-on lab: build the free pairs, break the shift, and meet a real model

**Goal.** By the end you will have built causal and masked training pairs by hand, seen a leaky loss beat an honest one, measured the loss of a real GPT-2 on three sentences with a manual shift that matches the library, and trained GPT-2 for a few steps with and without the shift to see which number gives the bug away.

**Setup.** Step 1 is the standard-library program of Section 4 (Run button). Steps 2 and 3 need `pip install torch transformers` and download GPT-2 (124M parameters); they are plain code blocks, not Run blocks. Step 3 takes a few minutes on a CPU.

### Step 1: Run the program of Section 4

Read the output against the code. The two numbers to find are the train and held-out loss of the shifted model (0.792 and 1.696) and of the unshifted one (0.025 and 0.030).

### Change one thing and predict

Change `ALPHA = 0.01` to `ALPHA = 0.0001` (less smoothing). **Before you run it**, predict what happens to the held-out loss of each model: which goes down, which goes up?

<details>
<summary>Answer</summary>

Less smoothing gives the model less probability to spare for word pairs it never saw:

```text
shifted labels    train loss 0.771   held-out loss 2.245
unshifted labels  train loss 0.000   held-out loss 0.000
```

The honest model's held-out loss gets worse (1.696 to 2.245), because the held-out sentence contains a word pair, `dog on`, that never occurs in the training text, and with little smoothing that one pair costs a lot. The leaky model's loss falls to 0.000 on both, because "predict myself" is always right. The model with the better number is the broken one, which is why the loss alone cannot validate a training loop.
</details>

### Step 2: A real model, and a manual shift that matches it

```python
import math, torch
import torch.nn.functional as F
from transformers import GPT2LMHeadModel, GPT2TokenizerFast

tok = GPT2TokenizerFast.from_pretrained("gpt2")
model = GPT2LMHeadModel.from_pretrained("gpt2")
model.eval()
print("vocab", len(tok), "ln(V) =", round(math.log(model.config.vocab_size), 3))

for text in ["The quick brown fox jumps over the lazy dog.",
             "To be or not to be, that is the question.",
             "Purple calculus sandwiches orbit silently beneath neon glaciers."]:
    enc = tok(text, return_tensors="pt")
    ids = enc["input_ids"]
    with torch.no_grad():
        out = model(**enc, labels=ids)                       # the same ids are input and label
        manual = F.cross_entropy(out.logits[0, :-1], ids[0, 1:])   # logits at t score token t+1
        unshifted = F.cross_entropy(out.logits[0], ids[0])        # the bug, for comparison
    print(f"{ids.shape[1]} tokens | library loss {out.loss.item():.4f} | manual shift {manual.item():.4f} | unshifted {unshifted.item():.4f}")
```

**Output** (transformers 5.27.1, torch 2.16.0 CPU):

```text
vocab 50257 ln(V) = 10.825
10 tokens | library loss 5.0905 | manual shift 5.0905 | unshifted 7.9784
12 tokens | library loss 2.5704 | manual shift 2.5704 | unshifted 8.1865
10 tokens | library loss 9.8726 | manual shift 9.8726 | unshifted 9.1833
```

The library loss equals the manual shift to four decimals: `GPT2LMHeadModel` shifts the labels internally, so you pass the raw ids once. A familiar quotation is cheap for the model (2.57, about 13 equally likely choices per token), the pangram costs more (5.09), and a nonsense sentence costs almost as much as a blind guess (9.87 against 10.825). The unshifted numbers are not meaningful for a trained model, because a pretrained GPT-2 does not copy its input; a freshly trained model with the bug can, and a freshly initialised GPT-2 starts at about 10.99 on the pangram (seed 0), close to ln V.

### Step 3: Train a real model with and without the shift

```python
import copy, torch
import torch.nn.functional as F
from transformers import GPT2LMHeadModel, GPT2TokenizerFast

tok = GPT2TokenizerFast.from_pretrained("gpt2")
base = GPT2LMHeadModel.from_pretrained("gpt2")
train_text = ("Self-supervised pretraining turns raw text into training data. "
              "Every token is the answer to the question asked by the tokens before it. "
              "A loss that falls to zero is a warning, not a success.")
held_out = ["The committee postponed the vote until the following Tuesday.",
            "Bread is made from flour, water, salt and yeast.",
            "She carried the lantern down the narrow stairs."]
ids = tok(train_text, return_tensors="pt")["input_ids"]

def held_out_loss(model):
    model.eval(); total = 0.0
    with torch.no_grad():
        for s in held_out:
            e = tok(s, return_tensors="pt")
            total += model(**e, labels=e["input_ids"]).loss.item()      # the honest, shifted loss
    return total / len(held_out)

def train(shift, steps=30, lr=1e-4):
    torch.manual_seed(0)
    model = copy.deepcopy(base); model.train()
    opt = torch.optim.AdamW(model.parameters(), lr=lr)
    rows = []
    for step in range(1, steps + 1):
        logits = model(input_ids=ids).logits[0]
        if shift:
            loss = F.cross_entropy(logits[:-1], ids[0, 1:])            # token t scored against token t+1
        else:
            loss = F.cross_entropy(logits, ids[0])                     # the bug: token t scored against token t
        opt.zero_grad(); loss.backward(); opt.step()
        if step in (1, 5, 10, 20, 30):
            rows.append((step, loss.item()))
    return model, rows

print(f"before training: held-out loss {held_out_loss(base):.3f}")
for shift in (True, False):
    model, rows = train(shift)
    print(("shifted labels  " if shift else "unshifted labels"), "training loss at steps", [f"{s}:{l:.3f}" for s, l in rows], f"| held-out loss afterwards {held_out_loss(model):.3f}")
```

**Output:**

```text
before training: held-out loss 3.660
shifted labels   training loss at steps ['1:4.377', '5:1.158', '10:0.047', '20:0.004', '30:0.083'] | held-out loss afterwards 5.425
unshifted labels training loss at steps ['1:9.067', '5:1.700', '10:0.258', '20:0.087', '30:0.241'] | held-out loss afterwards 15.072
```

Both runs drive the training loss to nearly zero within 10 to 20 steps on a text of three sentences, so the training loss cannot tell them apart. The held-out loss can. The honest run memorised its text (a 124-million-parameter model does that in a few steps at this learning rate) and its held-out loss rose from 3.660 to 5.425: overfitting, as expected from 30 steps on one paragraph. The leaky run scored 15.072 on held-out text, worse than the 10.825 of a blind guess, because the labels asked it to reproduce the current token and it unlearned how to predict the next one. Its first-step loss is 9.067 against 4.377 for the shifted run, which is the other warning sign: scoring token t against itself starts from a state in which a trained model is confidently wrong. Neither run is a recipe for training a model (one paragraph, 30 steps at 1e-4 is deliberately harsh); the point is that only the held-out column separates sound from broken.

### Stretch

BERT masks 15% of tokens. Work out how many masked targets one pass over the 50,000-ticket corpus of Section 3 gives at a 15% rate versus a 40% rate, and how many full passes at 15% you would need to see as many targets as one causal pass. No solution is given.

### What you should have noticed

A sentence of n tokens gives about n - 1 causal pairs or about 0.15 n masked pairs, with no person involved. The same data cut two ways gives two different models. A loss that is too good is a symptom, but not proof: in the counting model the honest loss sat in a plausible range and the leaky one was near zero, while in the real model both runs reached near zero on a three-sentence text and only the held-out loss (5.425 against 15.072) showed which one was broken. And the free pairs only teach what the text contains; the "urgent" label of Section 3 still had to come from people.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: 50 million unlabelled contracts, and a need to flag clauses with uncapped liability. Is continued pretraining enough?</b></summary>

No. Continued pretraining on the contracts can teach the model legal vocabulary and structure without any annotation, but whether a clause creates uncapped liability is a judgement attached by a person. A labelled set (often far smaller than the unlabelled one) is needed to fine-tune a head for that decision, and a held-out part of it is needed to measure it.
</details>

<details>
<summary><b>Checkpoint 2: A new causal training script reports loss 10.8 at step 0 and 0.02 after 15 steps on varied web text. What do you check first?</b></summary>

The label shift (and the causal mask). Step 0 at about ln V is right for a random start, but real English from many documents does not become that predictable in 15 steps (a tiny repeated text can be memorised that fast, as lab step 3 shows, which is why the held-out loss is the check). The model is almost certainly reading the token it should predict, as the unshifted model did in the lab.
</details>

<details>
<summary><b>Checkpoint 3: A pretrained GPT-2 scores a loss of 9.9 on your company's log lines and 2.6 on famous quotations. Is the checkpoint broken?</b></summary>

Not necessarily. The loss measures how predictable the text is to a model that read other text: the lab's nonsense sentence scored 9.87 and a famous quotation 2.57 with the same weights, so a corpus of unusual strings (identifiers, abbreviations) scoring near the blind-guess 10.825 is expected. The checks to run: print the per-token losses as in Section 5 to see which tokens are expensive, compare against a model you trust on the same lines, and measure whether continued pretraining on your logs lowers a held-out loss. Whether the cost of Phase 1 for your domain is worth it is then a measurement, with the paper-level fact in hand that Phase 2 (fine-tuning) is far cheaper than Phase 1.
</details>

---

## Key takeaways

- **Where does the label come from in pretraining?** From the text itself: the next word (causal) or the hidden word (masked) is the answer, so no person labels anything.
- **How many free examples does text give?** About n - 1 causal pairs for n tokens (5 from the six-word sentence, 199,000 from 1,000 documents of 200 tokens) or about 0.15 n masked targets per pass at BERT's rate.
- **Why can a very low loss be a bug?** Because shifted labels give an honest 0.792 train loss in the lab while unshifted labels give 0.025, and the model with the better number has only learned to copy.
- **Does a near-zero training loss prove a leak?** No: GPT-2 trained for 30 steps on a three-sentence text reached 0.083 with correct shifting and 0.241 without, and only the held-out loss told them apart (5.425 against 15.072, from a starting 3.660).
- **How many pairs does real text give?** A 38-word paragraph was 45 GPT-2 tokens, so 44 next-token pairs: counts are in tokens, not words.
- **What does GPT-2's own loss look like?** 5.09 on the pangram, 2.57 on a famous quotation and 9.87 on a nonsense sentence, against ln V = 10.825 for a blind guess, and the library's internal shift matched a manual one to four decimals.
- **What does the second phase still have to supply?** Any target the raw text does not contain, such as urgent versus not urgent, which needs a few hundred or thousand labelled examples (or a prompt).
- **Why is the paradigm economical?** One expensive pretraining run (BERT-base: 16 TPU chips for 4 days) is shared by every task, and each fine-tuning costs at most about an hour on one Cloud TPU according to the BERT paper.

## Glossary: terms in one line

- **self-supervised learning**: training on labels that are cut out of the input itself, such as the next or hidden word.
- **causal language modelling**: predicting token t+1 from tokens up to t, the GPT objective.
- **masked language modelling**: hiding some tokens and predicting them from both sides, the BERT objective.
- **pretraining**: the first, expensive phase that learns general language representations from unlabelled text.
- **fine-tuning**: the second phase that continues training on a small labelled set for one task.
- **label shift**: moving the target one position left so that the output at t is scored against token t+1.
- **cross-entropy loss**: the average of minus log of the probability the model gave the correct token; ln V for a blind guess over V tokens.

---

## Further Reading & Sources

- [Improving Language Understanding by Generative Pre-Training (Radford et al., 2018)](https://cdn.openai.com/research-covers/language-unsupervised/language_understanding_paper.pdf) - GPT-1: BooksCorpus (over 7,000 unique unpublished books), a 12-layer decoder, generative pretraining then discriminative fine-tuning.
- [BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding (Devlin et al., 2018)](https://arxiv.org/abs/1810.04805) - masked language modelling and the 15% and 80/10/10 rule (Section 3.1), the pretraining setup and its 4-day cost (Appendix A.2), the fine-tuning cost remark (Section 3.2), the masking ablation (Appendix C.2).
- [Hugging Face documentation: GPT-2](https://huggingface.co/docs/transformers/en/model_doc/gpt2) - the `GPT2LMHeadModel` class and its `labels` argument.

---

## Next

[Module 01: BERT: Masked Language Modeling](../01-bert-masked-language-modeling/README.md)
