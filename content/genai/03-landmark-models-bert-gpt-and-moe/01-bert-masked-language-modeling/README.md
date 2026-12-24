# Module 01: BERT: Masked Language Modeling

> **Difficulty**: Intermediate | **Estimated Time**: 40m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Masked Language Modeling:**
> **Hide the answer in the input, not behind an attention mask.** A model that sees both sides of every word cannot be trained to predict the next word (it would read it). BERT instead corrupts about 15% of the input words, predicts the originals from the full surrounding context, and so gets a bidirectional encoder without any cheating. The price is that it scores only that 15% per pass and cannot generate text left to right.

**The question this lesson answers:** how can a model use the words on both sides of a blank without cheating, what exactly does BERT do to the input, what does that choice buy, and why can you not simply use it as a text generator? You should leave able to write the 15% and 80/10/10 rule from memory, to run the test that proves a model is bidirectional, and to say what the paper's ablations do and do not show.

---

## 1. Visual Mental Models: Why the Corruption Is in the Input

**Why bidirectional attention plus next-word prediction fails**

```mermaid
flowchart TD
    A["Every position sees every other position"] --> B["Position t can read word t+1"]
    B --> C["The answer is in the input"]
    C --> D["Loss falls without any learning"]
```

**BERT's fix: change the input, predict the original**

```mermaid
flowchart TD
    A["Choose 15% of the word pieces"] --> B{"What does the input get?"}
    B -- 80% --> C["[MASK]"]
    B -- 10% --> D["a random word"]
    B -- 10% --> E["the original word"]
    C --> F["Bidirectional encoder"]
    D --> F
    E --> F
    F --> G["Score the chosen positions only"]
```

In Module 00 the causal objective needed the mask from Track 02 so that position `t` could not see `t+1`. BERT drops that mask: the encoder is "unmasked", every position attends to every position, and the thing hidden is the answer itself. The paper's Appendix A.1 gives the example `my dog is hairy` with the fourth token chosen: 80% of the time it becomes `my dog is [MASK]`, 10% of the time `my dog is apple`, and 10% of the time it stays `my dog is hairy`. In all three cases the model is asked to output `hairy`.

Two details are easy to miss. Only the chosen 15% of positions contribute to the loss; the other 85% are ignored (their label is `-100` in common libraries). And the model is never told which positions were chosen, so it cannot trust any word: the paper says the encoder "is forced to keep a distributional contextual representation of every input token".

The paper counts the damage: random replacement touches only 1.5% of all tokens (10% of 15%), which it reports "does not seem to harm" language understanding.

---

## 2. Reference: Masked Language Modelling at a Glance

| Item | Value in the BERT paper |
| :--- | :--- |
| **Tokens chosen for prediction** | 15% of WordPiece tokens in each sequence, at random |
| **Of the chosen** | 80% `[MASK]`, 10% random token, 10% unchanged; all are predicted |
| **Loss** | Cross-entropy over the vocabulary, at the chosen positions only |
| **Special tokens** | `[CLS]` and `[SEP]` are not chosen in the usual implementations |
| **Attention** | Full, in both directions |
| **Cost to know** | Only 15% of positions score per pass, so it "does converge slightly slower" than left-to-right (Appendix C.1) |

| Setup | Sees | Has a leak to guard against? | Can generate left to right? |
| :--- | :--- | :--- | :--- |
| **Masked LM (BERT)** | Both sides | No, the answer is replaced in the input | Not naturally |
| **Causal LM (GPT)** | Left side only | Yes, needs the causal mask and the label shift | Yes |

---

## 3. Worked Example: Using a Masked Model as a Text Generator

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup is invented. It names no real company or team, and no latency or traffic figure is claimed. The model outputs below are real: they were produced by running `bert-base-uncased` as shown in the lab.

**Setup (assumptions).** A team wants search-box autocomplete and already has a masked language model. They propose to append a few `[MASK]` tokens to the partial query and fill them left to right: one forward pass per new word.

**What happens, measured.** Greedy filling (take the top word at the first remaining `[MASK]`, repeat), with the remaining masks still to the right:

| Partial query | Masks appended | Result | Forward passes |
| :--- | :--- | :--- | :--- |
| best coffee grinder for | 1 | best coffee grinder for . | 1 |
| best coffee grinder for | 3 | best coffee grinder for kids ! ! | 3 |
| best coffee grinder for | 6 | best coffee grinder for a new york city restaurant . | 6 |
| how to reset a forgotten | 3 | how to reset a forgotten world ? ' | 3 |

The text is not what a search box needs. Two things went wrong, and both follow from how the model was trained:

1. **Training and use do not match.** In pretraining about 15% of positions are corrupted and real words surround them. Here the right-hand side is nothing but `[MASK]`, which the model never saw as context in that quantity. With real words on the right (`best coffee grinder for [MASK] beans`) the top five are `green, coffee, red, fresh, baked`, which is sensible.
2. **Nothing can be reused.** The lab measures what happens to the *earlier* positions when a later word changes: in BERT every earlier position moves (by 0.63 to 1.2 in the final-layer values), while in GPT-2 every earlier position moves by exactly 0.0. A model whose earlier states depend on later words cannot keep a cache of them, so each new word costs a full pass over the whole sequence.

The fix is the one the paradigm suggests: use the masked model where it is strong, filling one blank with real context on both sides, and use a causal decoder for generation.

---

## 4. Runnable Python Example: BERT's Input Corruption, Counted

The program below uses only the standard library (Run button). It implements the 15% selection and the 80/10/10 replacement with `[CLS]` and `[SEP]` never chosen, shows it on one sentence, and counts the three branches over a stream of 100,000 words. The output shown was produced by running it.

### Python (`bert_masking.py`)

```python
import random

MASK = "[MASK]"
SPECIAL = {"[CLS]", "[SEP]"}
VOCAB = ("the capital of france is paris and its largest river seine a cat sat on mat "
         "dog ran in park he she it they bank water fish swim cash teller").split()


def corrupt(tokens, rng, rate=0.15):
    """BERT-style input corruption. Returns (model input, labels); label None means 'not scored'."""
    inputs, labels = list(tokens), [None] * len(tokens)
    for i, tok in enumerate(tokens):
        if tok in SPECIAL or rng.random() >= rate:
            continue
        labels[i] = tok                                  # every chosen position is scored
        draw = rng.random()
        if draw < 0.8:
            inputs[i] = MASK                             # 80%: hide it
        elif draw < 0.9:
            inputs[i] = rng.choice(VOCAB)                # 10%: a random word
        # else 10%: leave the word as it is
    return inputs, labels


sentence = "[CLS] the capital of france is paris and its largest river is the seine [SEP]".split()
rng = random.Random(7)
for attempt in range(1, 4):
    inputs, labels = corrupt(sentence, rng, rate=0.30)    # a high rate so a short sentence shows something
    print(f"input : {' '.join(inputs)}")
    print(f"scored: {[(i, lab) for i, lab in enumerate(labels) if lab]}")

# Count what happens over a long stream of 100,000 ordinary words
rng = random.Random(0)
stream = [rng.choice(VOCAB) for _ in range(100_000)]
inputs, labels = corrupt(stream, rng)
chosen = [i for i, lab in enumerate(labels) if lab]
masked = sum(inputs[i] == MASK for i in chosen)
random_word = sum(inputs[i] != MASK and inputs[i] != stream[i] for i in chosen)
unchanged = sum(inputs[i] == stream[i] for i in chosen)
print(f"\nchosen for scoring: {len(chosen):,} of {len(stream):,} = {100 * len(chosen) / len(stream):.1f}%")
print(f"  replaced by [MASK]:   {masked:6,} = {100 * masked / len(chosen):.1f}% of the chosen")
print(f"  replaced by a random: {random_word:6,} = {100 * random_word / len(chosen):.1f}%")
print(f"  left unchanged:       {unchanged:6,} = {100 * unchanged / len(chosen):.1f}%   (a random draw that equals the word counts here)")
print(f"positions where the model sees a literal {MASK}: {100 * inputs.count(MASK) / len(stream):.1f}% of the text")

# A 512-token sequence at 15%
print(f"\nexpected scored positions in a 512-token sequence: {0.15 * 512:.1f}")
```

**Output:**

```text
input : [CLS] the [MASK] [MASK] france [MASK] [MASK] [MASK] its largest [MASK] is the seine [SEP]
scored: [(2, 'capital'), (3, 'of'), (5, 'is'), (6, 'paris'), (7, 'and'), (10, 'river')]
input : [CLS] the capital river france is paris and its [MASK] [MASK] is the seine [SEP]
scored: [(3, 'of'), (9, 'largest'), (10, 'river')]
input : [CLS] the capital of france is paris [MASK] its [MASK] river is the seine [SEP]
scored: [(7, 'and'), (9, 'largest')]

chosen for scoring: 14,997 of 100,000 = 15.0%
  replaced by [MASK]:   11,990 = 79.9% of the chosen
  replaced by a random:  1,436 = 9.6%
  left unchanged:        1,571 = 10.5%   (a random draw that equals the word counts here)
positions where the model sees a literal [MASK]: 12.0% of the text

expected scored positions in a 512-token sequence: 76.8
```

In the second input position 3 shows `river` where the sentence has `of`: a random replacement, and the model is still asked for `of`. The counts match the rule: 15.0% chosen, about 80/10/10 inside them, and a literal `[MASK]` in only 12% of the text, because the other chosen positions carry a random or the original word. A 512-token sequence has about 77 scored positions, which is why a single pass teaches the model less than a causal pass that scores all 511.

<!-- play: genai-mlm-masking -->

---

## 5. Practical CLI Workflows: Read the Vocabulary, Ask the Pipeline, Score the Masked Loss

**The vocabulary file is the tokenizer's ground truth.** `bert-base-uncased` ships a plain text file with one word piece per line, and a piece's id is its line number counting from zero. Reading a few lines answers most "what is token 103" questions without any library:

```bash
curl -sL https://huggingface.co/bert-base-uncased/resolve/main/vocab.txt -o vocab.txt
awk 'NR==1 || NR==2 || NR==101 || NR==102 || NR==103 || NR==104 || NR==105 || NR==1997 {print NR-1, $0}' vocab.txt
wc -l vocab.txt
grep -c '^##' vocab.txt
grep -c '^\[unused' vocab.txt
```

```text
0 [PAD]
1 [unused0]
100 [UNK]
101 [CLS]
102 [SEP]
103 [MASK]
104 [unused99]
1996 the
30522 vocab.txt
5828
994
```

(`awk` counts lines from 1, so the script prints `NR-1`, the id. The `100 [UNK]` line is the 101st line.) The file has 30,522 lines, which matches the config's `vocab_size`. Id 0 is padding, 101 to 103 are `[CLS]`, `[SEP]` and `[MASK]`, 5,828 pieces start with `##` (continuation pieces), and 994 slots are `[unused...]` placeholders reserved so that users can add tokens without resizing the table. `[MASK]` is the token id 103 that the masking code of Section 4 inserts.

**Ask the library's fill-mask pipeline** (a one-line way to test a checkpoint before writing any code):

```python
from transformers import pipeline

p = pipeline("fill-mask", model="bert-base-uncased", top_k=3)
for r in p("The capital of France is [MASK]."):
    print(r["token_str"], round(r["score"], 3), r["token"])
```

```text
paris 0.417 3000
lille 0.071 22479
lyon 0.063 10241
```

The scores are the softmax probabilities of Step 2 (0.417, 0.071, 0.063) and the last column is the vocabulary id of each piece. If a pipeline and your hand-written code disagree, the pipeline is the reference to debug against.

**Measure how well the model recovers each kind of corrupted position.** The 80/10/10 rule creates three situations, and the model's behaviour in each is measurable. The script below corrupts the 872 sentences of the SST-2 validation set (a movie-review sentiment set, used here only as text) with the lesson's rule at 15% and records, for every chosen position, whether the model's top guess is the original word and what its loss is. The random replacement draws from ids 1,000 and up so that it never lands on a special or unused piece.

```python
import random, torch
from datasets import load_dataset
from transformers import AutoTokenizer, AutoModelForMaskedLM
tok = AutoTokenizer.from_pretrained("bert-base-uncased")
model = AutoModelForMaskedLM.from_pretrained("bert-base-uncased").eval()
dev = load_dataset("nyu-mll/glue", "sst2")["validation"]["sentence"]
rng = random.Random(0)
special = set(tok.all_special_ids)
stats = {"mask": [0, 0], "random": [0, 0], "unchanged": [0, 0]}
nll = {"mask": 0.0, "random": 0.0, "unchanged": 0.0}
chosen_total = tokens_total = 0
for i in range(0, len(dev), 32):
    enc = tok(dev[i:i + 32], padding=True, truncation=True, max_length=64, return_tensors="pt")
    ids = enc["input_ids"].clone(); orig = ids.clone(); kind = {}
    for b in range(ids.shape[0]):
        for j in range(ids.shape[1]):
            if enc["attention_mask"][b, j] == 0 or orig[b, j].item() in special:
                continue
            tokens_total += 1
            if rng.random() < 0.15:
                chosen_total += 1
                d = rng.random()
                if d < 0.8: ids[b, j] = tok.mask_token_id; kind[(b, j)] = "mask"
                elif d < 0.9: ids[b, j] = rng.randrange(1000, tok.vocab_size); kind[(b, j)] = "random"
                else: kind[(b, j)] = "unchanged"
    with torch.no_grad():
        logits = model(input_ids=ids, attention_mask=enc["attention_mask"]).logits
    lp = torch.log_softmax(logits, -1)
    for (b, j), k in kind.items():
        stats[k][1] += 1
        stats[k][0] += int(lp[b, j].argmax().item() == orig[b, j].item())
        nll[k] += -lp[b, j, orig[b, j]].item()
print("sentences", len(dev), "tokens", tokens_total, "chosen", chosen_total, f"= {100*chosen_total/tokens_total:.1f}%")
for k, (r, n) in stats.items():
    print(f"{k:<10} n={n:<5} top-1 accuracy {r/n:.3f}   mean loss {nll[k]/n:.3f}")
```

```text
sentences 872 tokens 20199 chosen 2990 = 14.8%
mask       n=2401  top-1 accuracy 0.520   mean loss 2.885
random     n=290   top-1 accuracy 0.400   mean loss 4.172
unchanged  n=299   top-1 accuracy 0.967   mean loss 0.184
```

Read the three rows against the rule. About 14.8% of the 20,199 real tokens were chosen (the target is 15%) and the split of the 2,990 chosen is 2,401 `[MASK]`, 290 random and 299 unchanged, close to 80/10/10. At `[MASK]` positions the pretrained model recovers the exact word 52.0% of the time with a mean loss of 2.885 (a perplexity of about 18, over a 30,522-piece vocabulary). At positions where a *random* word was substituted it still recovers the original 40.0% of the time, which means the model can notice a word that does not fit and replace it; its loss there is 4.172. At *unchanged* positions it returns the visible word 96.7% of the time, with a loss of 0.184: it has learnt that a plausible visible word is usually right, and not to rewrite it. That is the purpose of the 10% branches: the model cannot tell in advance which of the three it faces, so it must treat every position as possibly corrupted (the paper's "distributional contextual representation of every input token"). The numbers are for this text and this sample (one seed, a movie-review set that is not in BERT's pretraining corpus); a different sample would shift them by a few points.

---

## Going deeper: the head, the ablations, and one-piece blanks

**The output head, shape by shape.** For the nine tokens of `The capital of France is [MASK].` (`[CLS]`, seven words and punctuation pieces, `[SEP]`), `BertForMaskedLM` returns logits of shape (1, 9, 30522): a score for every vocabulary entry at every position, and the loss reads only the chosen ones. The head is a 768 x 768 dense layer with GELU and LayerNorm, followed by a projection to the vocabulary that is **tied** to the input embedding matrix (the lab checks it: the two tensors are the same object) plus a bias of 30,522 numbers. The head adds 622,650 parameters that are not in the body: 589,824 + 768 for the dense layer, 1,536 for LayerNorm and 30,522 for the bias. A model with a masked-LM head and no pooler has 109,514,298 parameters, against 109,482,240 for the plain encoder with its pooler (Module 02).

**What the paper's ablations show.** Table 5 compares BERT-base without the next-sentence task against a left-to-right model with the same data and fine-tuning recipe: on MRPC 86.5 against 77.5 and on SQuAD F1 87.9 against 77.8, with SST-2 nearly equal (92.6 against 92.1). Reading both sides matters most where the task needs the word in context. Adding a BiLSTM to the left-to-right model recovered SQuAD to 84.9 but hurt the GLUE tasks.

**What the masking ablation does and does not show.** Table 8 varies the 80/10/10 split. Fine-tuning on MNLI is flat across the options: 84.2 for BERT's rule against 84.3 for 100% `[MASK]`. The paper calls fine-tuning "surprisingly robust to different masking strategies". The mismatch shows up where the model is *not* adjusted: with the feature-based approach on NER, 100% `[MASK]` gave 94.0 against 94.9 for 80/10/10. So the rule is cheap insurance, but a claim that dropping it "degrades" fine-tuning is not what the table says.

**One blank is one piece.** The vocabulary is WordPiece, so a `[MASK]` replaces one word piece, not necessarily one word. `unaffordable` is split into `una`, `##ff`, `##ord`, `##able`, and a single `[MASK]` cannot stand for all of it. Whole-word masking, which masks all pieces of a chosen word together, is a later variant and not part of the original recipe.

**What 15% costs.** A causal model scores about 511 of 512 positions per sequence, BERT about 77. The paper (Appendix C.1) reports that the masked model "does converge slightly slower" in steps, and that in absolute accuracy it "begins to outperform the LTR model almost immediately". The trade is slower use of each batch for a bidirectional representation.

---

## Hands-on lab: prove bidirectionality, then try to break the generator

**Goal.** By the end you will have run `bert-base-uncased` on a masked sentence, shown that changing words after a blank changes its fill, shown that BERT's earlier positions depend on later words while GPT-2's do not, and seen why greedy `[MASK]` generation fails.

**Setup.** Step 1 is the standard-library program of Section 4 (Run button). Steps 2 and 3 need `pip install torch transformers` and download `bert-base-uncased` (about 110M parameters) and `gpt2`; they are plain code blocks. Versions used: transformers 5.27.1, torch 2.16.0 (CPU).

### Step 1: The corruption, counted

Run the program of Section 4. Find the line that says how much of the text shows a literal `[MASK]`. It is 12.0%, less than the 15% chosen, because a fifth of the chosen positions show a random or the original word.

### Change one thing and predict

In the program, change `0.8` to `1.0` in `if draw < 0.8:` and delete the `elif` branch, so that every chosen word becomes `[MASK]`. **Before you run it**, predict the share of text showing a literal `[MASK]` and what the labels now tell the model about *which* positions to trust.

<details>
<summary>Answer</summary>

The literal `[MASK]` share rises from 12.0% to 15.1% (the full chosen share; the program printed `15.1%`). More importantly the model can now read the pattern: every `[MASK]` is a scored position and every ordinary word is not. In BERT's version a visible word may still be scored (the 10% unchanged and 10% random branches), so the model cannot lean on "this word is fine". The paper's Table 8 shows that for fine-tuning on MNLI the difference is small (84.3 against 84.2), and that the damage, if any, shows when the representations are used without fine-tuning (NER, feature-based: 94.0 against 94.9).
</details>

### Step 2: Fill a blank, and change only the words after it

```python
import torch
from transformers import AutoTokenizer, AutoModelForMaskedLM

tok = AutoTokenizer.from_pretrained("bert-base-uncased")
model = AutoModelForMaskedLM.from_pretrained("bert-base-uncased").eval()

def top(text, k=5):
    enc = tok(text, return_tensors="pt")
    i = (enc["input_ids"][0] == tok.mask_token_id).nonzero(as_tuple=True)[0].item()
    with torch.no_grad():
        logits = model(**enc).logits[0, i]
    p = torch.softmax(logits, -1)
    v, ix = torch.topk(logits, k)
    return [(tok.decode([j]), round(a.item(), 2), round(p[j].item(), 3)) for a, j in zip(v, ix)]

for t in ["The capital of France is [MASK].",
          "He walked into the [MASK].",
          "He walked into the [MASK] and withdrew some cash from the teller.",
          "He sat by the [MASK] and watched the fish swim in the water."]:
    print(t); print("  ", top(t))
```

**Output:**

```text
The capital of France is [MASK].
   [('paris', 12.35, 0.417), ('lille', 10.58, 0.071), ('lyon', 10.46, 0.063), ('marseille', 10.11, 0.044), ('tours', 9.72, 0.03)]
He walked into the [MASK].
   [('room', 11.13, 0.242), ('kitchen', 10.89, 0.191), ('house', 9.95, 0.074), ('bathroom', 9.43, 0.044), ('office', 9.4, 0.043)]
He walked into the [MASK] and withdrew some cash from the teller.
   [('bank', 11.72, 0.33), ('lobby', 10.48, 0.095), ('office', 10.35, 0.084), ('room', 10.26, 0.076), ('store', 9.91, 0.054)]
He sat by the [MASK] and watched the fish swim in the water.
   [('pool', 10.57, 0.155), ('water', 9.69, 0.065), ('lake', 9.65, 0.062), ('river', 9.36, 0.047), ('stream', 9.23, 0.041)]
```

`paris` gets 41.7% of the probability and the runners-up are all French cities. For the blank in `He walked into the [MASK]`, adding words after it moves the top choice from `room` to `bank`: the text before the blank is identical, so the change can only come from the right side. A left-to-right model could not do that, as the next step shows.

### Step 3: The leak test, in both directions

```python
from transformers import GPT2LMHeadModel, GPT2TokenizerFast

def hidden(enc):
    with torch.no_grad():
        return model(**enc, output_hidden_states=True).hidden_states[-1][0]

a = tok("He walked into the [MASK] and withdrew some cash from the teller.", return_tensors="pt")
b = tok("He walked into the [MASK] and watched the fish swim in the water.", return_tensors="pt")
ha, hb = hidden(a), hidden(b)
print("BERT, positions 0..6 have the same input words in both sentences:")
print("  change in final hidden state:", [round((ha[j] - hb[j]).abs().max().item(), 4) for j in range(7)])

gt = GPT2TokenizerFast.from_pretrained("gpt2")
gm = GPT2LMHeadModel.from_pretrained("gpt2").eval()
ga = gt("He walked into the bank and withdrew some cash from the teller.", return_tensors="pt")
gb = gt("He walked into the bank and watched the fish swim in the water.", return_tensors="pt")
with torch.no_grad():
    la, lb = gm(**ga).logits[0], gm(**gb).logits[0]
print("GPT-2, positions 0..5 have the same input words in both sentences:")
print("  change in logits:", [round((la[j] - lb[j]).abs().max().item(), 6) for j in range(6)])
print("  change at positions 7..9, where the words differ:", [round((la[j] - lb[j]).abs().max().item(), 3) for j in range(7, 10)])
```

**Output:**

```text
BERT, positions 0..6 have the same input words in both sentences:
  change in final hidden state: [0.6953, 0.6285, 1.188, 1.0215, 1.2, 1.0201, 0.9436]
GPT-2, positions 0..5 have the same input words in both sentences:
  change in logits: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0]
  change at positions 7..9, where the words differ: [28.08, 34.811, 51.546]
```

This is the model-level version of the leak test from Track 02. With the same left context, GPT-2's earlier outputs are identical to the last digit (0.0), because its attention is causal. BERT's earlier positions all change, by 0.63 to 1.2, because it reads the words that follow. The same sentence also tells you why generation is awkward: every earlier state must be recomputed when a later word changes.

### Step 4: Greedy fill with masks on the right

```python
def fill_left_to_right(prefix, n):
    words = prefix.split()
    for step in range(n):
        remaining = n - step
        enc = tok(" ".join(words + ["[MASK]"] * remaining), return_tensors="pt")
        idx = (enc["input_ids"][0] == tok.mask_token_id).nonzero(as_tuple=True)[0][0].item()
        with torch.no_grad():
            logits = model(**enc).logits[0, idx]
        words.append(tok.decode([logits.argmax().item()]))
    return " ".join(words)

for prefix, n in [("best coffee grinder for", 3), ("best coffee grinder for", 6)]:
    print(n, "->", fill_left_to_right(prefix, n))
```

**Output:**

```text
3 -> best coffee grinder for kids ! !
6 -> best coffee grinder for a new york city restaurant .
```

### Stretch

Write a function that, given a sentence of 20 word pieces, returns the exact positions BERT would score if its random generator had seed 0, then count the scored positions over 1,000 such sentences and compare with 0.15 x 20 x 1,000. No solution is given.

### What you should have noticed

The masked model fills one blank very well and fills a run of blanks badly. A fill with real right-hand words changes when only those words change (`room` to `bank`), and the model-level test shows why: every earlier position depends on every later one. The same property that gives BERT its power is what makes cached, left-to-right generation impossible for it.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: A refactor changed an encoder's attention to causal by accident. Write a fast test that would catch it.</b></summary>

Take two inputs that share the first k tokens and differ afterwards, run the model, and require the final hidden states of the first k positions to differ between the two inputs. In Step 3 BERT's changed by 0.63 to 1.2 at every shared position; a causal model would give 0.0 there, as GPT-2 did.
</details>

<details>
<summary><b>Checkpoint 2: Your custom masking collator sometimes selects <code>[CLS]</code> or <code>[SEP]</code>. How do you stop it?</b></summary>

Build a special-token mask from the tokenizer (for Hugging Face tokenizers, `get_special_tokens_mask(..., already_has_special_tokens=True)`), set the selection probability at those positions to 0 before sampling the 15%, and keep their label at `-100`. The lab's `corrupt` does the same with a `SPECIAL` set.
</details>

<details>
<summary><b>Checkpoint 3: Someone says "BERT can generate text if you mask one word at a time." What do you answer?</b></summary>

It can fill one blank given real words on both sides, but a run of blanks has no real right-hand context, which pretraining almost never showed, and the output in Step 4 (`kids ! !`) shows the result. Each new word also needs a full pass, because earlier positions depend on later ones (Step 3).
</details>

---

## Key takeaways

- **What does BERT do to its input?** It chooses 15% of the word pieces at random; of those 80% become `[MASK]`, 10% a random word and 10% stay unchanged, and all of them are predicted from the full context.
- **Why is the corruption in the input and not in an attention mask?** Because the encoder attends in both directions, so any answer left visible would be read directly; replacing the word in the input removes it.
- **How can you prove a model is bidirectional?** Change only the words after a blank: BERT's top fill moved from `room` to `bank`, and its earlier hidden states changed by 0.63 to 1.2, while GPT-2's earlier logits changed by exactly 0.0.
- **How much does the 80/10/10 rule matter?** Less than often said: in the paper's Table 8, fine-tuning on MNLI scored 84.3 with 100% `[MASK]` against 84.2 for 80/10/10, and the gap appeared in the feature-based NER setting (94.0 against 94.9).
- **What does masking cost?** About 77 scored positions per 512-token sequence against about 511 for a causal model, so the masked model converges slightly slower, but its accuracy was higher almost from the start in the paper's comparison.
- **How does the model behave at the three kinds of chosen position?** On 872 corrupted sentences it recovered the original word 52.0% of the time at `[MASK]`, 40.0% where a random word had been put in, and 96.7% where the word was left unchanged, so it must treat every visible word as possibly corrupted.
- **Why is greedy `[MASK]` generation poor?** The right-hand side is all `[MASK]`, unlike pretraining, so the fills were `kids ! !` and `a new york city restaurant .`, and every new word needs a full pass.

## Glossary: terms in one line

- **masked language modelling (MLM)**: predicting words that were corrupted in the input from the full surrounding context.
- **`[MASK]`**: the special token that replaces a chosen word in the input.
- **80/10/10 rule**: of the chosen positions, 80% become `[MASK]`, 10% a random token and 10% stay as they are.
- **WordPiece**: BERT's subword vocabulary of 30,522 entries, so one `[MASK]` stands for one piece.
- **bidirectional encoder**: a transformer without a causal mask, in which every position attends to all others.
- **ignore index (-100)**: the label value that tells the loss to skip a position that was not chosen.
- **tied embeddings**: the output projection reusing the input embedding matrix, as `bert-base-uncased`'s masked-LM head does.

---

## Further Reading & Sources

- [BERT: Pre-training of Deep Bidirectional Transformers for Language Understanding (Devlin et al., 2018)](https://arxiv.org/abs/1810.04805) - Section 3.1 (masking), Table 5 (pretraining-task ablation), Appendix A.1 (the `my dog is hairy` example), Appendix C.1 and C.2 (steps and masking ablations, Table 8).
- [Hugging Face documentation: BertForMaskedLM](https://huggingface.co/docs/transformers/en/model_doc/bert#transformers.BertForMaskedLM) - the model class used in the lab.
- [bert-base-uncased model card](https://huggingface.co/bert-base-uncased) - the checkpoint and its tokenizer.

---

## Next

[Module 02: BERT Architecture Deep Dive](../02-bert-architecture-deep-dive/README.md)
