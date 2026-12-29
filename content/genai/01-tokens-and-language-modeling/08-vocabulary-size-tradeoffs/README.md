# Vocabulary Size Trade-offs: Memory vs. Compute

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Vocabulary Dimensioning:**
> **Watch the parameter tax on small models.** The vocabulary costs $|\mathcal{V}| \times d_{\text{model}}$ parameters per matrix however big the rest of the model is, so its *share* grows as the model shrinks. Measured from the configs (Section 5): at a 128,256-entry vocabulary it is 13.1% of Llama 3 8B's weights even though the matrices are separate, and 21.3% of Llama 3.2 1B's even though they are tied (35.1% if they were not).

---

## 1. Visual Mental Models: The Vocabulary Optimization Frontier

Designing a foundation model requires balancing two competing hardware bottlenecks:

```mermaid
flowchart TD
    S["1. Small vocabulary (16k)<br/>Small tables, but longer sequences: more attention work and context used"] <--> O["2. Mid-range (64k to 128k)<br/>Shorter sequences; the table is a modest share of a large model"]
    O <--> M["3. Very large (500k)<br/>Shortest sequences, but the tables dominate small models and many tokens are rarely trained"]
```

---

## 2. Quantitative Trade-off Matrix

| Metric | Tiny ($|\mathcal{V}|=16\text{k}$) | Standard ($64\text{k}$) | Modern frontier ($128\text{k}$) | Extreme ($500\text{k}$) |
| :--- | :--- | :--- | :--- | :--- |
| **Embedding matrix, fp16, $d=4096$** ($|\mathcal{V}| \times d \times 2$ bytes) | $131\text{ MB}$ | $524\text{ MB}$ | $1.05\text{ GB}$ | **$4.10\text{ GB}$** |
| **Output (unembedding) matrix, if separate** | $131\text{ MB}$ | $524\text{ MB}$ | $1.05\text{ GB}$ | **$4.10\text{ GB}$** |
| **Both, fp16** | $262\text{ MB}$ | $1.05\text{ GB}$ | $2.10\text{ GB}$ | **$8.19\text{ GB}$** |
| **Share of the weights** | See the program's table in Section 5: it depends on the model's size and on tying | | | |
| **Sequence length for the same text** | Longest | Shorter | Shorter still | Shortest (diminishing returns) |
| **Rarely-seen tokens** | Few | Some | More | Many: entries seen too rarely to be trained well |

The two matrix rows are arithmetic ($16{,}000 \times 4096 \times 2 = 131\text{ MB}$ and so on). The last two rows are qualitative on purpose: sequence length depends on the text and the tokenizer (Lessons 07 and 14 measure it), and under-trained tokens are a documented effect ([Land and Bartolo, "Fishing for Magikarp"](https://arxiv.org/abs/2405.05417), find "tokens present in the tokenizer vocabulary but that are nearly or entirely absent during model training" across many models), not a number this lesson can give.

---

## 3. The Weight Tying Optimization

To cut the memory cost of a large vocabulary, some architectures employ **Weight Tying**, proposed by [Press and Wolf (2016/2017)](https://arxiv.org/abs/1608.05859): "When training language models, we recommend tying the input embedding and this output embedding." GPT-2 does this, and so does Llama 3.2 1B (its `config.json` sets `tie_word_embeddings` to `true`); Llama 3 8B's config sets it to `false`.

Instead of maintaining two separate weight matrices:
1. $W_{\text{embed}} \in \mathbb{R}^{|\mathcal{V}| \times d_{\text{model}}}$ (Tokens $\to$ Hidden Vectors)
2. $W_{\text{unembed}} \in \mathbb{R}^{d_{\text{model}} \times |\mathcal{V}|}$ (Hidden Vectors $\to$ Logits)

The model **shares the exact same transpose matrix**:

$$W_{\text{unembed}} = W_{\text{embed}}^\top$$

```
Without Weight Tying:   2 * (|V| * d_model) parameters
With Weight Tying:      1 * (|V| * d_model) parameters  <-- half the vocabulary parameters
```

---

## 4. Worked Example: A Big Vocabulary on a Small Model

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumptions).** A team plans an on-device assistant with a 2 GB budget for model weights. They take the Llama 3.2 1B layout (hidden size 2048, 16 layers; the body is what the Section 5 program counts) and, wanting good coverage of many languages, choose a 256,000-entry vocabulary with **separate** input and output matrices.

**The arithmetic (Section 5 program, fp16 = 2 bytes per weight).**

- Body of the model (all layers, norms): $1.24\text{B} - 0.263\text{B} \approx 0.97\text{B}$ parameters, about 1.95 GB.
- Vocabulary, untied, $2 \times 256{,}000 \times 2048 = 1.049\text{B}$ parameters, about 2.10 GB.
- Total about 2.02B parameters, about 4.04 GB. The vocabulary is **51.9%** of all weights, and the model is twice the 2 GB budget.

The same body with the real Llama 3.2 1B choices (128,256 entries, tied) costs $0.263\text{B}$ parameters for the vocabulary, **21.3%** of the 1.24B total, or about 2.47 GB in all: closer, but still over the assumed budget, which would need quantization (a separate topic).

```mermaid
sequenceDiagram
    autonumber
    participant Plan as Design
    participant Calc as Parameter count
    participant Device as 2 GB device budget

    Plan->>Calc: hidden 2048, 16 layers, vocabulary 256,000 untied
    Calc-->>Plan: 2.02B parameters, 51.9% of them vocabulary
    Plan->>Device: about 4.04 GB in fp16
    Device-->>Plan: Does not fit
```

### What Went Wrong, and the Fix

- **The flaw**: sizing the vocabulary for a large server model and copying it to a small one. The vocabulary cost is $|\mathcal{V}| \times d_{\text{model}}$ per matrix, and a small model has a small $d_{\text{model}}$ but the same $|\mathcal{V}|$, so the *share* grows as the model shrinks.
- **The fix**: compute the share before training (the program takes a few lines), and choose among a smaller vocabulary, tied input and output matrices (Section 3), or both. The table in Section 5 shows each choice: at 64,000 entries and tied, the 1B model spends 11.9% on vocabulary.
---

## 5. Runnable Python Example: Vocabulary Parameter Sizer

The program below uses only the standard library, so the Run button on it runs it in your browser. The output shown was produced by running it.

### Python (`vocab_budget_calculator.py`, counts parameters from a config)

```python
from dataclasses import dataclass


@dataclass
class LlamaConfig:
    """The fields of a Llama-style config.json that decide the parameter count."""
    name: str
    hidden: int
    layers: int
    heads: int
    kv_heads: int
    ffn: int
    vocab: int
    tied: bool  # tie_word_embeddings


# Values read from the models' config.json files (Hugging Face mirrors of the Llama 3 and Llama 3.2 configs).
LLAMA3_8B = LlamaConfig("Llama 3 8B", 4096, 32, 32, 8, 14336, 128_256, False)
LLAMA32_1B = LlamaConfig("Llama 3.2 1B", 2048, 16, 32, 8, 8192, 128_256, True)


def vocab_params(cfg: LlamaConfig, vocab: int) -> int:
    """Parameters spent on the vocabulary: the input embedding, plus a separate output matrix unless tied."""
    return vocab * cfg.hidden * (1 if cfg.tied else 2)


def total_params(cfg: LlamaConfig, vocab: int) -> int:
    head_dim = cfg.hidden // cfg.heads
    attn = cfg.hidden * cfg.heads * head_dim * 2 + cfg.hidden * cfg.kv_heads * head_dim * 2  # q,o and k,v
    mlp = 3 * cfg.hidden * cfg.ffn  # gate, up, down
    per_layer = attn + mlp + 2 * cfg.hidden  # plus two RMSNorm weight vectors
    return cfg.layers * per_layer + cfg.hidden + vocab_params(cfg, vocab)  # plus the final norm


if __name__ == "__main__":
    print("=== PARAMETER COUNT FROM THE CONFIG ===")
    for cfg in (LLAMA3_8B, LLAMA32_1B):
        total = total_params(cfg, cfg.vocab)
        share = vocab_params(cfg, cfg.vocab) / total * 100
        print(f"{cfg.name:<13} tied={str(cfg.tied):<5} total {total / 1e9:5.2f}B   vocabulary {vocab_params(cfg, cfg.vocab) / 1e6:7.1f}M = {share:4.1f}% of all weights")

    print("\n=== SHARE OF THE WEIGHTS SPENT ON THE VOCABULARY, BY VOCABULARY SIZE ===")
    print(f"{'vocab size':>12} | {'8B untied':>10} | {'1B tied':>8} | {'1B if untied':>12}")
    untied_1b = LlamaConfig(**{**LLAMA32_1B.__dict__, "tied": False})
    for vocab in (32_000, 64_000, 128_256, 256_000, 500_000):
        a = vocab_params(LLAMA3_8B, vocab) / total_params(LLAMA3_8B, vocab) * 100
        b = vocab_params(LLAMA32_1B, vocab) / total_params(LLAMA32_1B, vocab) * 100
        c = vocab_params(untied_1b, vocab) / total_params(untied_1b, vocab) * 100
        print(f"{vocab:>12,} | {a:9.1f}% | {b:7.1f}% | {c:11.1f}%")
```

**Output:**

```text
=== PARAMETER COUNT FROM THE CONFIG ===
Llama 3 8B    tied=False total  8.03B   vocabulary  1050.7M = 13.1% of all weights
Llama 3.2 1B  tied=True  total  1.24B   vocabulary   262.7M = 21.3% of all weights

=== SHARE OF THE WEIGHTS SPENT ON THE VOCABULARY, BY VOCABULARY SIZE ===
  vocab size |  8B untied |  1B tied | 1B if untied
      32,000 |       3.6% |     6.3% |        11.9%
      64,000 |       7.0% |    11.9% |        21.2%
     128,256 |      13.1% |    21.3% |        35.1%
     256,000 |      23.1% |    35.0% |        51.9%
     500,000 |      37.0% |    51.3% |        67.8%
```

The totals match the published sizes (8.03B and 1.24B parameters), which is the check that the arithmetic and the configs are right.

<!-- play: genai-vocab-budget -->

---

## 6. Practical CLI Workflows

At each generated token the model multiplies the last hidden state by the output matrix, which means reading all $|\mathcal{V}| \times d \times 2$ bytes from GPU memory (when decoding one sequence at a time, this step is limited by memory bandwidth, not arithmetic). Estimate that read time. The bandwidth is an **assumed** round number; use your GPU's spec sheet:

```bash
python -c "
bandwidth_gb_s = 1000  # assumed memory bandwidth, GB/s
d_model = 4096
for vocab in [32000, 128256, 256000, 500000]:
    matrix_bytes = vocab * d_model * 2  # fp16
    ms = matrix_bytes / (bandwidth_gb_s * 1e9) * 1e3
    print(f'Vocab {vocab:7,d} | output matrix {matrix_bytes / 1e9:5.2f} GB | read time per token {ms:5.2f} ms')
"
```

**Expected Output:**
```
Vocab  32,000 | output matrix  0.26 GB | read time per token  0.26 ms
Vocab 128,256 | output matrix  1.05 GB | read time per token  1.05 ms
Vocab 256,000 | output matrix  2.10 GB | read time per token  2.10 ms
Vocab 500,000 | output matrix  4.10 GB | read time per token  4.10 ms
```

The read time grows linearly with the vocabulary. Batching many requests amortizes it, because one read of the matrix serves every sequence in the batch.

---

## Going deeper: turn the share into a limit, and see the diminishing return

The lesson computes the vocabulary's share of the weights for a given vocabulary size. Reversing the formula gives the design rule directly. With body parameters $B$ (everything except the vocabulary), hidden size $d$, and $m$ vocabulary matrices ($m = 1$ tied, $m = 2$ untied), the share is $s = \dfrac{V m d}{B + V m d}$, so the largest vocabulary that keeps the share at or below $s$ is

$$V_{\max} = \frac{s}{1 - s} \cdot \frac{B}{m\,d}.$$

Tying doubles the vocabulary you can afford at the same share, because $m$ halves. The other half of the trade, what a bigger vocabulary buys, has diminishing returns: each extra entry is a merge that serves fewer and fewer places in the text, so the tokens saved per added entry fall as the vocabulary grows. The lab measures both on small, honest examples.

### Two measurements the tables above only assume: the benefit curve on real text, and the cost of reading the matrix

**The benefit side on real text.** Step 2 grows a vocabulary on a 102-word toy corpus. The same experiment on a real text, with a real trainer: SentencePiece BPE (0.2.3) trained at six vocabulary sizes on 292,327 bytes of the Python language reference (`pydoc_data.topics`, alternate documents), then counted on the other half (225,131 bytes). The last column asks how many of the pieces were seen at least five times in the training text, the practical test for whether an embedding row has had enough examples. One run; a corpus this small makes the effect at the top of the range arrive early, which is exactly the point.

```python
import os
import tempfile
from collections import Counter

import sentencepiece as spm
from pydoc_data.topics import topics

names = sorted(topics)
train_text = "\n".join(topics[n] for i, n in enumerate(names) if i % 2 == 0)
test_text = "\n".join(topics[n] for i, n in enumerate(names) if i % 2 == 1)
lines = [ln for ln in test_text.split("\n") if ln.strip()]
test_bytes = len(test_text.encode())
work = tempfile.mkdtemp()
train_path = os.path.join(work, "train.txt")
open(train_path, "w", encoding="utf-8").write(train_text)
train_lines = [ln for ln in train_text.split("\n") if ln.strip()]
print(f"train {len(train_text.encode()):,} bytes, held-out {test_bytes:,} bytes; BPE trained with SentencePiece {spm.__version__}")
print()
print(f"{'vocab V':>7} {'tokens N':>9} {'bytes/token':>11} {'table MiB':>9} {'saved per added entry':>22} {'pieces seen 5+ times in training':>34}")
prev = None
for v in (300, 500, 1000, 2000, 4000, 8000):
    prefix = os.path.join(work, f"bpe{v}")
    spm.SentencePieceTrainer.train(input=train_path, model_prefix=prefix, vocab_size=v, model_type="bpe",
                                   character_coverage=1.0, minloglevel=2, hard_vocab_limit=False)
    sp = spm.SentencePieceProcessor(model_file=prefix + ".model")
    n = sum(len(x) for x in sp.encode(lines))
    train_counts = Counter(i for x in sp.encode(train_lines) for i in x)
    five = sum(1 for i in range(3, sp.get_piece_size()) if train_counts[i] >= 5)
    gain = "" if prev is None else f"{(prev[1] - n) / (v - prev[0]):.2f}"
    print(f"{v:>7} {n:>9,} {test_bytes / n:>11.2f} {v * 4096 * 2 / 2**20:>9.0f} {gain:>22} {five:>12,} of {sp.get_piece_size() - 3:,} ({five / (sp.get_piece_size() - 3):.0%})")
    prev = (v, n)
```

**Output:**

```text
train 292,327 bytes, held-out 225,131 bytes; BPE trained with SentencePiece 0.2.3

vocab V  tokens N bytes/token table MiB  saved per added entry   pieces seen 5+ times in training
    300   105,689        2.13         2                                 291 of 297 (98%)
    500    87,590        2.57         4                  90.50          485 of 497 (98%)
   1000    69,793        3.23         8                  35.59          941 of 997 (94%)
   2000    57,581        3.91        16                  12.21        1,693 of 1,997 (85%)
   4000    51,074        4.41        31                   3.25        1,692 of 3,997 (42%)
   8000    47,545        4.74        62                   0.88        1,328 of 7,997 (17%)
```

The curve has the shape the lesson predicts. Going from 300 to 500 entries removes 90.5 tokens per added entry; from 1,000 to 2,000, 12.2; from 4,000 to 8,000, 0.9. Quadrupling the vocabulary from 2,000 to 8,000 shortens the held-out text by 17.4% (57,581 to 47,545 tokens) while the table grows fourfold, whereas going from 300 to 500 entries cuts it by 17.1% (105,689 to 87,590) for an extra 2 MiB. The table column grows linearly, at the same 8 KiB per entry in every row.

The last column is the part a table of parameter counts cannot show. At 1,000 pieces 94% of the pieces occur at least five times in the training text; at 2,000, 85%; at 4,000 only 42%; at 8,000 only 17%. With 292 KB of training text the vocabulary has run out of text to learn from: at 8,000 entries, 83% of the pieces occur fewer than five times in the very text they were learned from. A production tokenizer is trained on far more text, so the point at which this happens comes much later, but the mechanism is the same one that creates under-trained tokens (Checkpoint 2): a vocabulary size is a promise that the training data can keep. The number to take from this run is not "2,000 is right", it is that the right size depends on how much text you have and how diverse it is.

**The cost side on a real machine.** The reading cost of the output matrix at each generated token was an estimate from an assumed bandwidth in Section 6. Measure it instead. The program multiplies one hidden state of 4,096 numbers by an output matrix with 32,000 to 256,000 rows (one row per vocabulary entry) in `numpy` 2.6.0 on this machine's CPU, in float32 (4 bytes per number, twice the fp16 of the lesson's arithmetic), and takes the best of seven timings.

```python
import time

import numpy as np

d = 4096
rng = np.random.default_rng(0)
h = rng.standard_normal(d, dtype=np.float32)            # one hidden state: batch of 1


def best_of(fn, repeats=7, inner=5):
    best = float("inf")
    for _ in range(repeats):
        t0 = time.perf_counter()
        for _ in range(inner):
            fn()
        best = min(best, (time.perf_counter() - t0) / inner)
    return best


print(f"this machine, CPU, numpy {np.__version__}, float32, one hidden state of {d} numbers; best of 7 timings")
print(f"{'vocab V':>8} {'matrix GB':>9} {'ms per token':>12} {'GB/s read':>9} {'ms / matrix GB':>14}")
for V in (32_000, 64_000, 128_256, 256_000):
    W = rng.standard_normal((V, d), dtype=np.float32)   # output matrix, one row per vocabulary entry
    t = best_of(lambda: W @ h)
    gb = V * d * 4 / 1e9
    print(f"{V:>8,} {gb:>9.2f} {t * 1e3:>12.2f} {gb / t:>9.1f} {t * 1e3 / gb:>14.2f}")
    del W
```

**Output:**

```text
this machine, CPU, numpy 2.6.0, float32, one hidden state of 4096 numbers; best of 7 timings
 vocab V matrix GB ms per token GB/s read ms / matrix GB
  32,000      0.52        12.36      42.4          23.58
  64,000      1.05        24.33      43.1          23.20
 128,256      2.10        48.62      43.2          23.14
 256,000      4.19        97.93      42.8          23.35
```

The time per token is linear in the vocabulary: 12.4 ms for 32,000 entries, 97.9 ms for 256,000, exactly the 8x ratio of the sizes within 1%. The throughput stays at about 43 GB/s whatever the size, and the last column (about 23 ms per gigabyte of matrix) is constant. That is the signature of a memory-bound step: the arithmetic per byte read is two operations (one multiply and one add per element), so the machine spends its time fetching the matrix, and the matrix is read in full for every token a single sequence generates. These are CPU numbers for one laptop; a GPU has a very different bandwidth (check its spec sheet, as in Section 6) and a batch of requests shares one read of the matrix across all sequences. What carries over is the proportionality: a vocabulary twice as large makes this step twice as slow, whatever the hardware.

Put the two measurements next to each other and the design problem is visible. The benefit curve flattens (0.9 tokens saved per entry at the top of the range) while the cost line stays straight (the same milliseconds per gigabyte for every added row), so there is a size beyond which each extra entry costs more than it saves. Where that point lies depends on the training text, the model size and the hardware, and no table in this lesson can give it to you: it has to be measured for your own case.

---

## Hands-on lab: invert the budget, watch the return diminish, count how much of a vocabulary gets used

**Goal.** By the end you will have computed the largest vocabulary a 1B-parameter body can carry for several target shares, measured how many tokens each additional vocabulary entry saves on a toy corpus, and counted how much of the `cl100k_base` and `o200k_base` vocabularies a body of real text uses.

**Setup.** Steps 1 and 2 are standard-library Python (Run button). Step 3 needs `pip install tiktoken` (0.14.0) and prints Python-version-dependent numbers because it reads your own standard library.

### Step 1: The largest vocabulary for a target share

The body is rebuilt from the Llama 3.2 1B config the lesson uses (hidden 2048, 16 layers), so the check line at the bottom must match the lesson's table.

```python
# The lesson's parameter count for Llama 3.2 1B, reduced to: body parameters + vocabulary parameters.
HIDDEN, LAYERS, HEADS, KV_HEADS, FFN = 2048, 16, 32, 8, 8192
head_dim = HIDDEN // HEADS
attention = HIDDEN * HEADS * head_dim * 2 + HIDDEN * KV_HEADS * head_dim * 2     # q, o and k, v
per_layer = attention + 3 * HIDDEN * FFN + 2 * HIDDEN                            # + gate/up/down + two norms
LLAMA32_1B_BODY = LAYERS * per_layer + HIDDEN                                    # + the final norm


def share(vocab, tied, body=LLAMA32_1B_BODY, d=HIDDEN):
    v = vocab * d * (1 if tied else 2)
    return v / (body + v)


def largest_vocab(max_share, tied, body=LLAMA32_1B_BODY, d=HIDDEN):
    """The biggest vocabulary whose matrices stay within max_share of all weights."""
    per_entry = d * (1 if tied else 2)
    # share = v*per / (body + v*per) <= s   ->   v <= s * body / ((1 - s) * per)
    return int(max_share * body / ((1 - max_share) * per_entry))


print(f"body (everything except the vocabulary): {LLAMA32_1B_BODY / 1e9:.3f}B parameters, hidden size {HIDDEN}")
print(f"{'wanted max share':>16} {'tied: largest vocab':>20} {'untied: largest vocab':>22}")
for s in (0.10, 0.15, 0.20, 0.25, 0.35):          # try adding 0.50
    print(f"{s:>16.0%} {largest_vocab(s, True):>20,} {largest_vocab(s, False):>22,}")

print()
print("check against the lesson: 128,256 tied ->", f"{share(128_256, True):.1%}", "| 256,000 untied ->", f"{share(256_000, False):.1%}")
```

**Output:**

```text
body (everything except the vocabulary): 0.973B parameters, hidden size 2048
wanted max share  tied: largest vocab  untied: largest vocab
             10%               52,796                 26,398
             15%               83,853                 41,926
             20%              118,792                 59,396
             25%              158,389                 79,194
             35%              255,860                127,930

check against the lesson: 128,256 tied -> 21.3% | 256,000 untied -> 51.9%
```

The check line reproduces the lesson's 21.3% and 51.9%, so the arithmetic is the same. Read the table by row: to keep the vocabulary at 20% of this model you can afford about 119,000 entries if the matrices are tied and about 59,000 if they are not. Llama 3.2 1B's 128,256 entries (21.3%) sit just above the 20% row. Doubling the share you accept does not double the vocabulary, because the formula is $s/(1-s)$: 10% allows 52,796, 20% allows 118,792.

### Change one thing and predict

Add `0.50` to the list of shares. **Before you run it**, predict the tied vocabulary at a 50% share. (Hint: at 50%, $s/(1-s) = 1$.)

<details>
<summary>Answer</summary>

```text
body (everything except the vocabulary): 0.973B parameters, hidden size 2048
wanted max share  tied: largest vocab  untied: largest vocab
             50%              475,169                237,584

check against the lesson: 128,256 tied -> 21.3% | 256,000 untied -> 51.9%
```

At 50% the vocabulary matrices equal the body, so $V_{\max} = B/(m d)$: 973,146,112 / 2048 = 475,169 tied, half of that untied. A model that spends half its weights on the vocabulary is a table with a small network attached.
</details>

### Step 2: What does each extra entry buy?

On a 102-word toy corpus, grow a BPE vocabulary merge by merge and report the corpus length in tokens, the size of an embedding table at $d = 4096$ in fp16, and the tokens saved per entry added since the previous row.

```python
from collections import Counter

TEXT = """
the tokenizer reads the text and cuts the text into pieces and the pieces are the tokens
a token is a piece of a word or a whole word and the model reads the tokens as numbers
the most common pairs of letters are joined first and the joined pieces are joined again
so the common words become one token and the rare words stay in smaller pieces
a tokenizer that has learned more merges makes shorter sequences but needs a larger table
the training of the tokenizer counts the pairs in the text and the pairs that occur most are merged
"""
D_MODEL, BYTES = 4096, 2


def pair_counts(corpus):
    counts = Counter()
    for symbols, freq in corpus:
        for pair in zip(symbols, symbols[1:]):
            counts[pair] += freq
    return counts


def merge(symbols, pair):
    out, i = [], 0
    while i < len(symbols):
        if i < len(symbols) - 1 and (symbols[i], symbols[i + 1]) == pair:
            out.append(symbols[i] + symbols[i + 1])
            i += 2
        else:
            out.append(symbols[i])
            i += 1
    return out


words = Counter(TEXT.split())
corpus = [(list(w) + ["_"], f) for w, f in words.items()]
base = len({c for s, _ in corpus for c in s})
rows, k = [], 0
while True:
    n_tokens = sum(len(s) * f for s, f in corpus)
    rows.append((base + k, n_tokens))
    counts = pair_counts(corpus)
    if not counts:
        break
    best = max(counts, key=lambda p: (counts[p], p))
    corpus = [(merge(s, best), f) for s, f in corpus]
    k += 1

print(f"{'vocab V':>8} {'tokens N':>9} {'table (KiB)':>12} {'tokens saved per added entry (since last row)':>46}")
prev = None
for v, n in rows:
    if v in (base, base + 5, base + 10, base + 20, base + 40, base + 80, base + 120, rows[-1][0]):
        table = v * D_MODEL * BYTES / 1024
        gain = "" if prev is None else f"{(prev[1] - n) / (v - prev[0]):.2f}"
        print(f"{v:>8} {n:>9} {table:>12,.0f} {gain:>46}")
        prev = (v, n)
```

**Output:**

```text
 vocab V  tokens N  table (KiB)  tokens saved per added entry (since last row)
      26       534          208                                               
      31       436          248                                          19.60
      36       392          288                                           8.80
      46       328          368                                           6.40
      66       253          528                                           3.75
     106       177          848                                           1.90
     146       137        1,168                                           1.00
     181       102        1,448                                           1.00
```

The first five entries saved 19.6 tokens each, the next 8.8 each, and by the last stretch each new entry saves 1.0 token, one less merge in one place. The table grows linearly the whole way (about 8 KiB per entry at $d = 4096$, fp16). That is the shape behind the lesson's "diminishing returns" at the top of the vocabulary range. It is a toy corpus, so the sizes mean nothing; the curve's shape is the point.

### Step 3: How much of a vocabulary is used?

On your machine: tokenize about 540,000 characters of Python standard-library source and count which token IDs appear.

```python
import inspect
import sys
from collections import Counter

import argparse, collections, json, re, textwrap, unittest, logging, random, statistics, datetime, pathlib, shutil, subprocess
import tiktoken

corpus = "\n".join(inspect.getsource(m) for m in (argparse, collections, json, re, textwrap, logging, random,
                                                  statistics, datetime, pathlib, shutil, subprocess))
print(f"Python {sys.version.split()[0]}: {len(corpus):,} characters of standard-library source")

for name in ("cl100k_base", "o200k_base"):
    enc = tiktoken.get_encoding(name)
    counts = Counter(enc.encode(corpus, disallowed_special=()))
    ordinary = len(enc._mergeable_ranks)          # private attribute, as in Lesson 03
    total = sum(counts.values())
    seen = len(counts)
    five = sum(1 for c in counts.values() if c >= 5)
    top100 = sum(c for _, c in counts.most_common(100)) / total
    print(f"{name}: {total:,} tokens; {seen:,} of about {ordinary:,} ordinary tokens appear at all ({seen / ordinary:.1%}), "
          f"{five:,} appear 5+ times ({five / ordinary:.1%}); the 100 most common cover {top100:.0%} of the text")
```

**Output:**

```text
Python 3.13.14: 539,110 characters of standard-library source
cl100k_base: 120,957 tokens; 8,195 of about 100,256 ordinary tokens appear at all (8.2%), 2,812 appear 5+ times (2.8%); the 100 most common cover 50% of the text
o200k_base: 121,897 tokens; 8,160 of about 199,998 ordinary tokens appear at all (4.1%), 2,826 appear 5+ times (1.4%); the 100 most common cover 50% of the text
```

On this text only about 8% of `cl100k_base` and 4% of `o200k_base` ever appear, and the 100 most common tokens cover half of it. The text is all Python source, so most of the vocabulary (other languages, other topics) has no reason to appear; the point is the shape, not the 8%. A token that appears in no training text gets no useful training signal for its embedding row, which is the under-training problem of Checkpoint 2 (Lesson 13 shows what such tokens do). A bigger vocabulary has more rows that a given corpus visits rarely or never.

### Stretch

Change Step 3 so it reads a folder of your own documents (code, prose, or logs in your language) instead of the standard library, and compare the share of each vocabulary used. Which vocabulary uses a larger share of its entries on your text, and why might that be? No solution is given.

### What you should have noticed

The vocabulary decision is arithmetic you can run before training: its share of the weights falls out of the config, tying doubles the vocabulary you can afford, and the return from each added entry shrinks. The benefit side is the least certain: it depends on your text, so measure it on the data you will actually use.

---

## 7. Operational Validation Checkpoints

Confirm your vocabulary engineering judgment with these scenarios.

<details>
<summary><b>Checkpoint 1: Why does a 70B parameter model tolerate a 128k vocabulary better than a 1B model?</b></summary>

**Relative Parameter Proportions (computed from the configs):**
- **Llama 3 8B** (untied, $d=4096$): vocabulary $= 2 \times 128{,}256 \times 4096 = 1.05\text{B}$ parameters, 13.1% of 8.03B.
- **A 70B model** with $d=8192$ and the same vocabulary, untied: $2 \times 128{,}256 \times 8192 \approx 2.10\text{B}$ parameters, about 3.0% of 70B.
- **Llama 3.2 1B** ($d=2048$), even tied: $128{,}256 \times 2048 = 263\text{M}$ parameters, 21.3% of 1.24B.
The vocabulary scales with $d$; the rest of the model scales roughly with $d^2 \times$ layers, so the share falls as models grow. The benefit (shorter sequences) is the same either way.
</details>

<details>
<summary><b>Checkpoint 2: What is the "Tail Token Under-Training" problem in massive vocabularies?</b></summary>

**Rare tokens get few training updates:**
Word and subword frequencies are heavy-tailed (a few tokens are very common and most are rare), so the more entries a vocabulary has, the more of them appear rarely in the training text. An embedding row only learns from the positions where its token occurs, so a rarely seen token's vector can stay close to its random start. The paper "[Fishing for Magikarp](https://arxiv.org/abs/2405.05417)" (Land and Bartolo) defines these as "tokens present in the tokenizer vocabulary but that are nearly or entirely absent during model training", finds them across many models, and links them to unwanted behaviour (the best-known example is the glitch token `SolidGoldMagikarp`; Lesson 13 returns to it). This lesson gives no frequency figures because they depend on the corpus; measure token counts in yours.
</details>

<details>
<summary><b>Checkpoint 3: What is the primary operational tradeoff of Weight Tying?</b></summary>

**Efficiency vs Expressivity:**
- **Advantage:** Saves 50% of the vocabulary parameter budget and VRAM, which is critical for edge and mobile deployments.
- **Drawback:** Forces the **input space** (how a token is represented when read) and the **output space** (how a token is scored when predicted) to share one set of vectors. Keeping them separate gives the output projection freedom to specialize; whether that is worth the extra parameters depends on the model. Press and Wolf report that tying *lowered* perplexity on the language models they tested, so tying is not only a memory trade-off. Llama 3 8B does not tie; Llama 3.2 1B does.
</details>

---

## Key takeaways

- **How big a vocabulary can a 1B body afford?** For a 20% share of the weights, about 118,792 entries if tied and 59,396 if untied; the lesson's 128,256 tied entries are 21.3%.
- **What does weight tying do to that limit?** It doubles the affordable vocabulary at the same share, because one matrix is stored instead of two.
- **Does doubling the accepted share double the vocabulary?** No: the limit follows s/(1-s), so 10% allows 52,796 tied entries and 20% allows 118,792.
- **Do added vocabulary entries pay off evenly?** No: on the toy corpus the first entries saved 19.6 tokens each and the last saved 1.0, while the table grew by the same 8 KiB per entry at d = 4096 in fp16.
- **How much of a vocabulary does a body of text use?** On 540,000 characters of Python source only 8.2% of `cl100k_base` and 4.1% of `o200k_base` appeared, and the 100 most common tokens covered 50% of the text.
- **Does the diminishing return show up with a real trainer?** Yes: SentencePiece BPE on 292 KB of Python documentation saved 90.5 tokens per added entry from 300 to 500 pieces and 0.9 from 4,000 to 8,000, and at 8,000 only 17% of the pieces occurred five times in training.
- **Is reading the output matrix really proportional to the vocabulary?** On this machine's CPU (numpy, float32) one matrix-vector product took 12.4 ms at 32,000 entries and 97.9 ms at 256,000, about 43 GB/s throughout, so a vocabulary twice as big made the step twice as slow.
- **Why does the vocabulary's share fall as models grow?** It scales with the hidden size d while the rest scales roughly with d squared times layers, so it is 13.1% of Llama 3 8B and 21.3% of Llama 3.2 1B even though the 1B is tied.

## Glossary: terms in one line

- **weight tying**: using one matrix for both the input embedding and the output projection, which halves the vocabulary parameters.
- **parameter tax**: the vocabulary's share of the model's weights, which grows as the model shrinks.
- **unembedding matrix**: the matrix that turns the final hidden vector into one score per vocabulary entry.
- **under-trained token**: a vocabulary entry that appears so rarely in training text that its embedding is barely learned.
- **diminishing returns**: each extra vocabulary entry saves fewer tokens than the one before it.

---

## Further Reading & Sources

- [Using the Output Embedding to Improve Language Models (Press and Wolf)](https://arxiv.org/abs/1608.05859) - weight tying: a drop in perplexity and, for translation models, a model under half the original size.
- [Fishing for Magikarp: Automatically Detecting Under-trained Tokens in Large Language Models (Land and Bartolo)](https://arxiv.org/abs/2405.05417) - tokens in the vocabulary that training barely touched.
- [Llama 3.2 1B `config.json`](https://huggingface.co/unsloth/Llama-3.2-1B/raw/main/config.json) (a public mirror of the model's config: hidden 2048, 16 layers, vocabulary 128,256, `tie_word_embeddings` true) and [Llama 3 8B `config.json`](https://huggingface.co/unsloth/llama-3-8b/raw/main/config.json) (hidden 4096, 32 layers, `tie_word_embeddings` false) - the numbers the program uses.

---

## Next

Continue to **[09-special-tokens](../09-special-tokens/README.md)** to master the control tokens that orchestrate conversational turns, tool execution, and document boundaries.
