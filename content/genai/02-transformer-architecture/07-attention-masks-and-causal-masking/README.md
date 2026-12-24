# Attention Masks and Causal Masking

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

**The question this lesson answers.** How does a Transformer stop a token from reading positions it must not see, whether those are future tokens or padding, and why must the forbidden scores become minus infinity rather than zero? After this lesson you can build causal, padding, window and prefix masks, and test a layer for leaks with a few lines of code.

> [!TIP]
> **The Golden Rule of Attention Masking:**
> **A mask is added to the scores before the softmax, and a forbidden position gets $-\infty$.** Because $\exp(-\infty) = 0$, a forbidden key ends up with a weight of exactly 0. Writing 0 into the score is not the same thing: $\exp(0) = 1$, so the forbidden key competes with the allowed ones and takes a share of the weight.

---

## 1. Visual Mental Models: The Additive Mask

A decoder is trained on whole sequences at once, but token $i$ must not see tokens after it, or next-token prediction would be answered by reading the answer. The fix is a mask $M$ added to the scaled scores (Lesson 06) before the softmax:

$$\text{softmax}\left(\frac{Q K^T}{\sqrt{d_k}} + M\right) V \qquad M_{i,j} = \begin{cases} 0 & \text{if token } i \text{ may read token } j \\ -\infty & \text{otherwise} \end{cases}$$

For the causal mask, $i$ may read $j$ when $j \le i$. The Transformer paper (Section 3.2.3) puts it this way: it implements the mask inside scaled dot-product attention "by masking out (setting to $-\infty$) all values in the input of the softmax which correspond to illegal connections".

```mermaid
flowchart TD
    Scores["Scaled scores for every query and key"] --> Add["Add the mask: 0 where allowed, minus infinity where forbidden"]
    Add --> Soft["Softmax: forbidden keys get weight exactly 0"]
    Soft --> Mix["Weighted sum of the value rows"]
```

The four masks this lesson builds, and the kind of model each belongs to:

```mermaid
flowchart TD
    C["Causal: j at most i. Decoders such as GPT and Llama"] --> P["Padding: no real token reads a pad slot. Any batch of unequal lengths"]
    P --> W["Sliding window: only the nearest W tokens. Mistral 7B"]
    W --> F["Prefix: fully visible prefix, causal after it. One of the masks in the T5 paper"]
```

Which mask a model uses is what separates the three architecture families of Lesson 16: an encoder uses no causal mask, a decoder uses one, and an encoder-decoder uses both.

---

## 2. Zero Is Not Minus Infinity

Take a $4 \times 4$ score matrix and forbid the right of the diagonal in two ways, by writing $-\infty$ and by (wrongly) writing $0$. Row 0 has the scores $[2.4, -1.8, 0.5, -3.1]$ and may read only column 0:

| Mask written | Scores entering the softmax | Weights | Weight on the future |
| :--- | :--- | :--- | :--- |
| $-\infty$ | $[2.4, -\infty, -\infty, -\infty]$ | $[1, 0, 0, 0]$ | 0% |
| $0$ | $[2.4, 0, 0, 0]$ | $[0.786, 0.071, 0.071, 0.071]$ | 21.4% |

With zeros, three forbidden keys each count as a score of 0, which is $e^0 = 1$ against $e^{2.4} = 11.02$ for the real key. The same table for every row is printed by the program in Section 4.

<!-- play: genai-mask-grid -->

---

## 3. Worked Example: A Decoder With a Zero Mask

> [!NOTE]
> **A constructed scenario, not a real incident.** The older version of this lesson told a story of an expensive pre-training run with a dollar figure and a quoted model output; none of it could be checked and it has been removed. The numbers below are computed by the program in Section 4 on a four-token input with hand-written matrices, not on a trained model.

**Setup (assumptions).** A team writes its own decoder layer and builds the causal mask by writing 0 for forbidden scores instead of $-\infty$. Nothing crashes, and every weight row still sums to 1.

**What you can compute.** Edit the last token and measure how much each earlier output row moves:

| Layer | Row 0 | Row 1 | Row 2 |
| :--- | :--- | :--- | :--- |
| No mask | 3.3718 | 3.8675 | 3.6199 |
| Causal mask written as 0 | 0.2008 | 0.2008 | 0.0107 |
| Causal mask written as $-\infty$ | 0.0 | 0.0 | 0.0 |

The zero mask looks almost right, which is the danger. The leak is small, 0.2 where an unmasked layer moves by about 3.4 to 3.9, but it is not zero, so the layer can read information from the future. In training, where the future token is the label, even a small leak is a way for the model to cheat, and at generation time the future does not exist.

**What does and does not catch it.** A falling loss does not: the loss can fall for the wrong reason. A test does: edit a later token, run the layer, and require that every earlier output is identical. With $-\infty$ the three rows above moved by exactly 0.0, which is the pass condition.

---

## 4. Runnable Python Example: The Leak Table, the Leak Test and a Padding Mask

The program uses only the standard library, so the Run button on it runs it in your browser. It prints the future weight of each row under both masks (part 1), runs the leak test on a four-token layer (part 2), and shows a padding mask working (part 3). The output shown was pasted from a run.

### Python (`attention_masks.py`)

```python
import math

NEG = -math.inf


def softmax_row(row):
    top = max(row)
    e = [math.exp(v - top) for v in row]          # exp(-inf) is exactly 0.0
    total = sum(e)
    return [v / total for v in e]


# 1. One 4x4 score matrix. Forbid the future by writing -inf, or (the bug) by writing 0.
SCORES = [[2.4, -1.8, 0.5, -3.1],
          [1.1, 3.2, -0.4, 0.8],
          [-0.5, 0.2, 1.9, -1.2],
          [0.3, -1.1, 2.2, 4.5]]
print("1. weight that each row gives to the FUTURE columns (those right of the diagonal)")
for i, row in enumerate(SCORES):
    right = softmax_row([s if j <= i else NEG for j, s in enumerate(row)])
    wrong = softmax_row([s if j <= i else 0.0 for j, s in enumerate(row)])
    print(f"row {i}: with -inf {sum(right[i + 1:]):6.1%}   with 0 {sum(wrong[i + 1:]):6.1%}   "
          f"row weights with 0: {[round(w, 3) for w in wrong]}")

# 2. The leak test: edit the LAST token, see whether any EARLIER output row moves.
X = [[1.0, 0.0, 1.0], [0.0, 2.0, 0.0], [1.0, 1.0, 1.0], [2.0, 0.0, 1.0]]
W_Q = [[1, 0], [0, 1], [1, 1]]
W_K = [[0, 1], [1, 0], [1, 1]]
W_V = [[1, 1], [0, 2], [1, 0]]


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def attention(x, allowed, fill):
    """allowed[i][j] says whether query i may read key j; fill is what a forbidden score becomes."""
    q, k, v = matmul(x, W_Q), matmul(x, W_K), matmul(x, W_V)
    out = []
    for i, qi in enumerate(q):
        if not any(allowed[i]):                    # a row with nothing to read: output zeros instead of 0/0
            out.append([0.0, 0.0])
            continue
        scores = [sum(a * b for a, b in zip(qi, kj)) / math.sqrt(2) for kj in k]
        w = softmax_row([s if allowed[i][j] else fill for j, s in enumerate(scores)])
        out.append([sum(w[j] * v[j][c] for j in range(len(v))) for c in range(2)])
    return out


causal = [[j <= i for j in range(4)] for i in range(4)]
everything = [[True] * 4 for _ in range(4)]
edited = [row[:] for row in X]
edited[3] = [0.0, 3.0, 5.0]
print("\n2. edit the last token: largest change in each earlier output row")
for label, allowed, fill in (("no mask", everything, NEG), ("causal, forbidden = 0", causal, 0.0), ("causal, forbidden = -inf", causal, NEG)):
    before, after = attention(X, allowed, fill), attention(edited, allowed, fill)
    moved = [max(abs(a - b) for a, b in zip(before[i], after[i])) for i in range(3)]
    print(f"{label:<26} rows 0-2 moved by {[round(m, 4) for m in moved]}")

# 3. A padding mask: batch slot 0 holds a [PAD] token (left padding), so no real token may read it.
pad = [True, False, False, False]
causal_and_pad = [[causal[i][j] and not pad[j] for j in range(4)] for i in range(4)]
changed_pad = [row[:] for row in X]
changed_pad[0] = [9.0, -9.0, 9.0]                    # whatever the pad slot happens to hold
print("\n3. change what the pad slot holds: largest change in each real output row (rows 1-3)")
for label, allowed in (("causal only", causal), ("causal + padding mask", causal_and_pad)):
    before, after = attention(X, allowed, NEG), attention(changed_pad, allowed, NEG)
    moved = [max(abs(a - b) for a, b in zip(before[i], after[i])) for i in range(1, 4)]
    print(f"{label:<22} rows 1-3 moved by {[round(m, 4) for m in moved]}")
print("rows the padding mask leaves with nothing to read:", [i for i in range(4) if not any(causal_and_pad[i])])
```

**Output:**

```text
1. weight that each row gives to the FUTURE columns (those right of the diagonal)
row 0: with -inf   0.0%   with 0  21.4%   row weights with 0: [0.786, 0.071, 0.071, 0.071]
row 1: with -inf   0.0%   with 0   6.8%   row weights with 0: [0.102, 0.831, 0.034, 0.034]
row 2: with -inf   0.0%   with 0  10.5%   row weights with 0: [0.064, 0.128, 0.703, 0.105]
row 3: with -inf   0.0%   with 0   0.0%   row weights with 0: [0.013, 0.003, 0.09, 0.894]

2. edit the last token: largest change in each earlier output row
no mask                    rows 0-2 moved by [3.3718, 3.8675, 3.6199]
causal, forbidden = 0      rows 0-2 moved by [0.2008, 0.2008, 0.0107]
causal, forbidden = -inf   rows 0-2 moved by [0.0, 0.0, 0.0]

3. change what the pad slot holds: largest change in each real output row (rows 1-3)
causal only            rows 1-3 moved by [16.1116, 16.0908, 16.131]
causal + padding mask  rows 1-3 moved by [0.0, 0.0, 0.0]
rows the padding mask leaves with nothing to read: [0]
```

Reading it:

- **Part 1.** Row 0 of the zero mask gives 21.4% of its weight to the future, row 1 gives 6.8%, row 2 gives 10.5%. Row 3 has no future, so it gives 0% either way. With $-\infty$ every row gives exactly 0%.
- **Part 2.** The three masks move earlier rows by about 3.4 to 3.9 (no mask), 0.2 (zero mask) and 0.0 ($-\infty$).
- **Part 3.** The pad slot is slot 0, at the left. A causal mask does not hide it from later tokens, because it comes before them, so changing its contents moves the real rows by about 16. Adding the padding mask makes the change 0.0. Row 0, the query in the pad slot itself, ends up with nothing to read, and the program outputs zeros for it. That edge case is lab step 1.

## 5. Practical CLI Workflows: Find the Mask in Real Files, Then Test Real Weights

A mask is not only a diagram. In a real model it is a stored tensor, a configuration value, or a flag, and each can be read from the published files. This section uses the `gpt2_layer0.py` helper saved in Lesson 06, which reads single tensors out of GPT-2's safetensors file by byte range.

**Step A: the mask GPT-2 stores.** The tensor listing of the GPT-2 small file contains, for every layer, a buffer called `attn.bias` of shape `[1, 1, 1024, 1024]`. Its name is misleading, since it is not a bias that is added to anything: it is the causal mask, one 1,024 by 1,024 table per layer, stored as 32-bit floats. The program reads the one of layer 0 (4 MiB) and checks it against the definition of Section 1:

```python
import json
from gpt2_layer0 import header, floats

for name in ("h.0.attn.bias", "h.0.attn.c_attn.weight", "wpe.weight"):
    info = header[name]
    print(f"{name:<24} {info['dtype']} {info['shape']}")

mask = floats("h.0.attn.bias")                                   # the 1 x 1 x 1024 x 1024 buffer of layer 0, 4 MiB
n = 1024
print("distinct values in the stored mask:", sorted(set(mask)))
lower = all((mask[i * n + j] == 1.0) == (j <= i) for i in range(n) for j in range(n))
print("1.0 exactly where j <= i, 0.0 elsewhere:", lower, "| ones:", int(sum(mask)), "| n(n+1)/2 =", n * (n + 1) // 2)
```

**Output:**

```text
h.0.attn.bias            F32 [1, 1, 1024, 1024]
h.0.attn.c_attn.weight   F32 [768, 2304]
wpe.weight               F32 [1024, 768]
distinct values in the stored mask: [0.0, 1.0]
1.0 exactly where j <= i, 0.0 elsewhere: True | ones: 524800 | n(n+1)/2 = 524800
```

The table holds only 0.0 and 1.0, with 1.0 exactly where $j \le i$, and its 524,800 ones are $1024 \cdot 1025 / 2$, the triangle plus its diagonal. Two things follow. The mask is the same lower triangle as the one built in Section 4, so nothing about causal masking is specific to a toy. And the tensor is $1024^2$ numbers per layer, which is the size problem of the Going deeper section: this file stores 12 of them, and the table's side, 1,024, equals the model's `n_positions`, so a longer context would not fit it. This describes this file; I did not check how other versions of the library handle the mask.

**Step B: what the configs say about masks and context.** Four configuration files give the context limit and, for one of them, the window:

```python
import json
import urllib.request

REPOS = ["NousResearch/Meta-Llama-3-8B", "mistralai/Mistral-7B-v0.1", "openai-community/gpt2", "google-bert/bert-base-uncased"]
KEYS = ["sliding_window", "max_position_embeddings", "n_positions", "n_ctx", "rope_theta", "position_embedding_type"]
for repo in REPOS:
    url = f"https://huggingface.co/{repo}/resolve/main/config.json"
    cfg = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "lesson-check"}), timeout=60))
    found = {k: cfg[k] for k in KEYS if k in cfg}
    print(f"{repo:<30} {found}")
```

**Output:**

```text
NousResearch/Meta-Llama-3-8B   {'max_position_embeddings': 8192, 'rope_theta': 500000.0}
mistralai/Mistral-7B-v0.1      {'sliding_window': 4096, 'max_position_embeddings': 32768, 'rope_theta': 10000.0}
openai-community/gpt2          {'n_positions': 1024, 'n_ctx': 1024}
google-bert/bert-base-uncased  {'max_position_embeddings': 512, 'position_embedding_type': 'absolute'}
```

Mistral 7B's file has `sliding_window: 4096` next to `max_position_embeddings: 32768`, so a layer there reads at most the nearest 4,096 positions while the position limit is eight times larger. The Llama 3 8B file has no `sliding_window` key, so its attention is the plain causal mask over its 8,192 positions; GPT-2 states 1,024 twice (`n_positions` and `n_ctx`); BERT base has 512 positions and declares its position scheme `absolute`. A missing key is information: a library that finds no `sliding_window` builds the full causal mask.

**Step C: the leak test on real weights.** The table of Section 3 came from a four-token toy. This program runs the same test on layer 0 of the real GPT-2, all 12 heads, with the sentence "The cat sat on the mat because it was tired" and a copy in which only the last word is changed to "happy". It first prints the attention matrix of head 0 under the causal mask, then the leak test under the three masks:

```python
from gpt2_layer0 import IDS, WORDS, H, qkv, attend

HAPPY = 3772                                             # the id of " happy" in GPT-2's vocab.json
edited = IDS[:-1] + [HAPPY]                              # "... because it was happy": only the last token differs
q1, k1, v1 = qkv(IDS)
q2, k2, v2 = qkv(edited)

weights, _ = attend(q1, k1, v1, mask="causal")
print("layer 0, head 0, causal mask: weight each token (row) gives to the tokens before it (columns)")
print(" " * 9 + "".join(f"{w[:5]:>6}" for w in WORDS))
for i, row in enumerate(weights[0]):
    print(f"{WORDS[i]:<9}" + "".join(f"{x:6.2f}" for x in row))

print("\nedit the LAST token (tired -> happy): largest change in each earlier output row, over all 12 heads")
for mask in ("none", "zero", "causal"):
    _, o1 = attend(q1, k1, v1, mask=mask)
    _, o2 = attend(q2, k2, v2, mask=mask)
    moved = [max(abs(a - b) for a, b in zip(o1[i], o2[i])) for i in range(len(IDS) - 1)]
    print(f"{mask:<7} rows 0-8 moved by {[round(m, 3) for m in moved]}")
```

**Output:**

```text
layer 0, head 0, causal mask: weight each token (row) gives to the tokens before it (columns)
            The   cat   sat    on   the   mat becau    it   was tired
The        1.00  0.00  0.00  0.00  0.00  0.00  0.00  0.00  0.00  0.00
cat        0.70  0.30  0.00  0.00  0.00  0.00  0.00  0.00  0.00  0.00
sat        0.60  0.11  0.29  0.00  0.00  0.00  0.00  0.00  0.00  0.00
on         0.45  0.18  0.33  0.04  0.00  0.00  0.00  0.00  0.00  0.00
the        0.46  0.18  0.28  0.03  0.04  0.00  0.00  0.00  0.00  0.00
mat        0.32  0.10  0.04  0.10  0.13  0.30  0.00  0.00  0.00  0.00
because    0.27  0.10  0.15  0.04  0.09  0.15  0.20  0.00  0.00  0.00
it         0.25  0.15  0.15  0.03  0.03  0.28  0.07  0.04  0.00  0.00
was        0.20  0.04  0.27  0.02  0.02  0.06  0.07  0.05  0.28  0.00
tired      0.22  0.08  0.17  0.06  0.07  0.05  0.07  0.06  0.06  0.16

edit the LAST token (tired -> happy): largest change in each earlier output row, over all 12 heads
none    rows 0-8 moved by [0.049, 0.097, 0.284, 0.346, 0.167, 0.125, 0.248, 0.156, 0.211]
zero    rows 0-8 moved by [0.059, 0.066, 0.076, 0.088, 0.106, 0.116, 0.176, 0.26, 0.502]
causal  rows 0-8 moved by [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]
```

The matrix is lower-triangular, every row sums to 1, and the first row is $[1, 0, \dots]$ because "The" can read only itself. With the mask written as $-\infty$, none of the nine earlier output rows changed, to the last digit shown. With the mask written as 0, which is the bug of Section 2, all nine moved, by 0.059 for the first row up to 0.502 for the row of "was", the word just before the edit. With no mask at all the rows moved by 0.049 to 0.346. A zero mask on real weights is therefore not a rounding error: its leak is of the same size as having no mask for the rows nearest to the edit.

---

## Going deeper: window and prefix masks, and what a mask costs

**A mask is just a boolean matrix.** Every mask in this lesson is an $n \times n$ table of "may $i$ read $j$". Masks combine by "and": causal and padding together allow a cell only if both do (part 3). That is why one softmax routine serves a decoder, an encoder and a padded batch.

**The T5 paper draws three patterns.** In its Figure 3 the masks are fully visible, causal, and "causal with a prefix", and it describes the prefix form as allowing fully-visible masking on a portion of the input. BERT-style encoders use fully visible masks; a model such as the original Transformer's decoder uses a causal one. Lab step 2 prints all three kinds of grid.

**Sliding windows trade reach for cost.** Mistral 7B uses sliding window attention with $W = 4096$: each token reads only a window of recent tokens in each layer, and information still travels further through the stack. The paper says that after $k$ layers information can move forward by up to $k \times W$ tokens, which for $W = 4096$ gives a theoretical attention span of about 131K tokens, and that tokens outside the window still influence the next-word prediction. Lab step 3 checks the idea on a toy stack.

**Why causal masking makes caching possible.** With a causal mask, row $i$ of the output depends only on tokens $0$ to $i$. So when a new token arrives, the earlier rows do not change and need not be recomputed; only the keys and values of the earlier tokens are kept. Lab step 3 checks that rows computed from a 3-token prefix equal the same rows computed from 4 tokens.

**A mask tensor can be large.** Written out for a 128,000-token sequence, an $n \times n$ table has 16,384,000,000 cells: 16.38 GB at one byte per cell and 32.77 GB at two (a program in the lab prints both). Implementations that know the mask is causal can test $j > i$ while they compute instead of storing it; this lesson did not read a kernel to confirm how any particular library does it, so treat that as the idea, not a claim about a product.

**One honest limit.** A mask forbids reading, not influence in every sense. A decoder that never sees the future still sees everything before it, including padding if the padding mask is missing and whatever came earlier in a packed batch if no document boundary mask separates the documents.

---

## Hands-on lab: Break and Repair a Mask

**Goal.** By the end you will have produced the NaN that an all-masked row causes, printed the shapes of causal, sliding-window and prefix masks, checked that a prefix recomputes identically, and measured how far information reaches through a stack of window layers.

**Setup.** All programs are standard-library Python (Run button). Outputs were pasted from runs.

### Step 1: The row with nothing to read

A fully masked row happens in practice: with left padding, the query in a pad slot may read only itself, and the padding mask forbids that.

```python
import math

row = [-math.inf] * 4                      # a query that is forbidden to read every key
top = max(row)
print("max of the row:", top)
print("exp(score - max):", [math.exp(v - top) for v in row])          # -inf - (-inf) is nan

try:
    total = sum(math.exp(v) for v in row)      # no max subtraction: 0.0 + 0.0 + ...
    print([math.exp(v) / total for v in row])
except ZeroDivisionError as err:
    print("without the max subtraction:", type(err).__name__, "-", err)

# A big negative FINITE number instead of -inf does not give nan, but the row then reads every forbidden key equally.
row = [-1e9] * 4
top = max(row)
e = [math.exp(v - top) for v in row]
print("finite fill value -1e9:", [v / sum(e) for v in e])
```

**Output:**

```text
max of the row: -inf
exp(score - max): [nan, nan, nan, nan]
without the max subtraction: ZeroDivisionError - float division by zero
finite fill value -1e9: [0.25, 0.25, 0.25, 0.25]
```

Subtracting the row maximum turns $-\infty - (-\infty)$ into NaN, and without the subtraction the sum is 0.0 and the division fails. A very negative finite fill value avoids the NaN but then the row reads all the forbidden keys equally (0.25 each here). The program in Section 4 handles the row by giving it a zero output, and the loss for that slot should be ignored too.

### Step 2: The shape of each mask

```python
N = 8


def show(name, allowed):
    print(f"{name}  (allowed cells: {sum(map(sum, allowed))} of {N * N})")
    for i in range(N):
        print("   " + " ".join("#" if allowed[i][j] else "." for j in range(N)))


show("causal", [[j <= i for j in range(N)] for i in range(N)])
W = 3
show(f"sliding window, W = {W} (the token itself plus the {W - 1} before it)",
     [[i - W < j <= i for j in range(N)] for i in range(N)])
P = 3
show(f"prefix: first {P} tokens fully visible to each other, causal after that",
     [[j <= i or j < P for j in range(N)] for i in range(N)])
```

**Output:**

```text
causal  (allowed cells: 36 of 64)
   # . . . . . . .
   # # . . . . . .
   # # # . . . . .
   # # # # . . . .
   # # # # # . . .
   # # # # # # . .
   # # # # # # # .
   # # # # # # # #
sliding window, W = 3 (the token itself plus the 2 before it)  (allowed cells: 21 of 64)
   # . . . . . . .
   # # . . . . . .
   # # # . . . . .
   . # # # . . . .
   . . # # # . . .
   . . . # # # . .
   . . . . # # # .
   . . . . . # # #
prefix: first 3 tokens fully visible to each other, causal after that  (allowed cells: 39 of 64)
   # # # . . . . .
   # # # . . . . .
   # # # . . . . .
   # # # # . . . .
   # # # # # . . .
   # # # # # # . .
   # # # # # # # .
   # # # # # # # #
```

The causal mask allows 36 of 64 cells (the lower triangle and the diagonal), the window allows 21 and the prefix mask 39.

### Change one thing and predict

Set the prefix length to `P = 8`, the whole sequence. **Before you run it**, predict how many cells are allowed and what kind of model that mask belongs to.

<details>
<summary>Answer</summary>

```text
prefix: first 8 tokens fully visible to each other, causal after that  (allowed cells: 64 of 64)
   # # # # # # # #
   # # # # # # # #
   # # # # # # # #
   # # # # # # # #
   # # # # # # # #
   # # # # # # # #
   # # # # # # # #
   # # # # # # # #
```

Every cell is allowed: 64 of 64. A prefix as long as the whole input is a fully visible mask, the same pattern as an encoder, and a prefix of length 0 is the plain causal mask. The prefix mask sits between the two.
</details>

### Step 3: Prefix invariance and the reach of a window

```python
import math

X = [[1.0, 0.0, 1.0], [0.0, 2.0, 0.0], [1.0, 1.0, 1.0], [2.0, 0.0, 1.0]]
W_Q = [[1, 0], [0, 1], [1, 1]]
W_K = [[0, 1], [1, 0], [1, 1]]
W_V = [[1, 1], [0, 2], [1, 0]]


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def causal_attention(x):
    q, k, v = matmul(x, W_Q), matmul(x, W_K), matmul(x, W_V)
    out = []
    for i, qi in enumerate(q):
        scores = [sum(a * b for a, b in zip(qi, k[j])) / math.sqrt(2) for j in range(i + 1)]   # only j <= i exists
        top = max(scores)
        e = [math.exp(s - top) for s in scores]
        w = [t / sum(e) for t in e]
        out.append([sum(w[j] * v[j][c] for j in range(i + 1)) for c in range(2)])
    return out


full = causal_attention(X)                 # all four tokens at once
prefix = causal_attention(X[:3])           # only the first three tokens
gap = max(abs(a - b) for i in range(3) for a, b in zip(full[i], prefix[i]))
print("rows 0-2 computed from 4 tokens: ", [[round(v, 4) for v in row] for row in full[:3]])
print("rows 0-2 computed from 3 tokens: ", [[round(v, 4) for v in row] for row in prefix])
print("largest difference:", gap)
```

**Output:**

```text
rows 0-2 computed from 4 tokens:  [[2.0, 1.0], [1.8884, 1.1674], [1.9092, 2.672]]
rows 0-2 computed from 3 tokens:  [[2.0, 1.0], [1.8884, 1.1674], [1.9092, 2.672]]
largest difference: 0.0
```

The first three output rows are identical whether or not a fourth token exists. That is exactly the property a cache of earlier keys and values relies on. Now the reach of a window stack: 16 tokens, a window of 3 (the token and the two before it), and how far back the last token is influenced after $k$ layers.

```python
N, W = 16, 3                                  # 16 tokens, window of 3 (the token and the 2 before it)
reach = [[i - W < j <= i for j in range(N)] for i in range(N)]   # one layer: who can token i read?
now = [row[:] for row in reach]
for layers in range(1, 6):
    if layers > 1:
        # two layers deep: token i reads token m, which in turn read token j in the layer below
        now = [[any(now[i][m] and reach[m][j] for m in range(N)) for j in range(N)] for i in range(N)]
    farthest = N - 1 - min(j for j in range(N) if now[N - 1][j])
    print(f"after {layers} layer(s) the last token is influenced by tokens up to {farthest} positions back")
```

**Output:**

```text
after 1 layer(s) the last token is influenced by tokens up to 2 positions back
after 2 layer(s) the last token is influenced by tokens up to 4 positions back
after 3 layer(s) the last token is influenced by tokens up to 6 positions back
after 4 layer(s) the last token is influenced by tokens up to 8 positions back
after 5 layer(s) the last token is influenced by tokens up to 10 positions back
```

With this definition of the window each layer adds $W - 1 = 2$ positions of reach, so the reach grows by a fixed amount per layer. The Mistral paper states the general idea as growth of about $W$ per layer (a window that counts the token itself or not shifts the constant by one).

### Step 4: Price a mask tensor

```python
n = 128_000
cells = n * n
print(f"{cells:,} cells in an {n:,} x {n:,} mask")
for name, size in (("1 byte", 1), ("2 bytes (float16)", 2)):
    print(f"  at {name}: {cells * size / 1e9:.2f} GB  ({cells * size / 2**30:.2f} GiB)")
```

**Output:**

```text
16,384,000,000 cells in an 128,000 x 128,000 mask
  at 1 byte: 16.38 GB  (15.26 GiB)
  at 2 bytes (float16): 32.77 GB  (30.52 GiB)
```

### Stretch

Combine a sliding window of 3 and a padding mask for a sequence with two pad slots on the left, and print the mask. Which rows are left with nothing to read? Then change the program of Section 4 so that a fully masked row is detected instead of silently zeroed, and decide what the caller should do. No solution is given.

### What you should have noticed

Forbidden has to mean "weight exactly 0", and only $-\infty$ gives that. A zero mask is the sort of bug that leaves the weights summing to 1 and the loss falling, yet the leak test moves an earlier row by 0.2 instead of 0.0. The masks differ only in which cells of an $n \times n$ table are allowed, and they combine by "and"; the edge case to remember is the row with nothing left to read.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: Why can a decoder not simply use unmasked attention?</b></summary>

**Analysis:** Training feeds the whole sequence at once and asks every position to predict the next token. If position $i$ can read position $i + 1$, the answer is in the input; the no-mask row of the leak test moved by 3.4 to 3.9 when only the last token was edited. At generation time later tokens do not exist, so whatever was learned from them is unavailable.

**Check to run:** Step C on your own layer, with the mask built exactly as the training code builds it: edit the last token and require rows 0 to $n - 2$ to be identical.
</details>

<details>
<summary><b>Checkpoint 2: A padded batch gives NaN loss. What do you check first?</b></summary>

**Analysis:** Look for a row in which every key is masked. Softmax over a row of $-\infty$ produces NaN (lab step 1), and one NaN spreads through the value mix and every layer after it. Left padding makes the pad queries' rows fully masked when both a causal and a padding mask apply. The usual repairs are to give such rows a defined output (zeros, as in Section 4) and to leave padded positions out of the loss.

**Check to run:** feed a batch whose first sequence is all padding, apply the real mask and padding code, and assert that no weight or loss value is NaN before training starts.
</details>

<details>
<summary><b>Checkpoint 3: What does a sliding window give up, and what does it keep?</b></summary>

**Analysis:** In one layer a token reads only the nearest $W$ positions (21 of 64 cells in the toy grid against 36 for the causal mask), so cost grows with $n \cdot W$ rather than $n^2$. It keeps long-range flow through depth: the toy stack reached 2 positions further per extra layer, and the Mistral paper reports a theoretical span of about 131K tokens at $W = 4096$. Theoretical span is not the same as how well the model uses distant tokens, which this lesson did not measure.

**Check to run:** read `sliding_window` and `max_position_embeddings` from the model's `config.json` (Step B) and confirm that your serving code builds the mask with the same window; a missing key means the full causal mask.
</details>

---

## Key takeaways

- **Why does a decoder need a causal mask?** Without it, editing only the last token moved earlier output rows by 3.4 to 3.9; with it they moved by exactly 0.0, so the mask is what stops a layer reading the answer.
- **Why $-\infty$ and not 0?** $\exp(-\infty) = 0$ gives a forbidden key weight exactly 0, while $\exp(0) = 1$ gave the future 21.4%, 6.8% and 10.5% of rows 0, 1 and 2 in the example.
- **How do you know a mask has no leak?** Edit a later token and require every earlier output to be identical; the zero mask failed it with a change of 0.2008.
- **How are masks combined?** By "and" on the allowed cells: a causal mask and a padding mask together forbid a cell if either does, and changing a pad slot moved real rows by about 16 until the padding mask was added.
- **What goes wrong with a fully masked row?** Softmax over only $-\infty$ gives NaN (and without the max subtraction, a division by zero); give such rows a defined output and ignore them in the loss.
- **Why does causality make caching possible?** The first three output rows were identical (difference 0.0) with or without the fourth token, so earlier rows never need recomputing.
- **What does a sliding window change?** Each token reads only the nearest $W$ tokens (21 of 64 cells at $W = 3$, and `sliding_window: 4096` in Mistral 7B's config), and reach through depth still grows layer by layer.
- **What does a real model's mask look like?** GPT-2 small stores it: a `[1, 1, 1024, 1024]` buffer per layer with exactly 524,800 ones in the lower triangle, and on its real layer 0 a zero-written mask moved earlier rows by 0.059 to 0.502 while the minus-infinity mask moved them by 0.0.

## Glossary: terms in one line

- **causal mask**: a mask that forbids token $i$ from reading any token $j$ after it.
- **additive mask**: a matrix of 0 and $-\infty$ added to the scores before the softmax.
- **padding mask**: a mask that stops real tokens from reading the filler tokens that equalise sequence lengths in a batch.
- **sliding window attention**: attention limited to the nearest $W$ tokens of each query.
- **prefix mask**: a mask that is fully visible inside a prefix and causal after it.
- **leak test**: edit a later token and check that no earlier output changes.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - Section 3.2.3 describes the decoder's masking and why the outputs are offset by one position.
- [Exploring the Limits of Transfer Learning with a Unified Text-to-Text Transformer (Raffel et al., 2019)](https://arxiv.org/abs/1910.10683) - Figure 3: fully visible, causal and prefix masks.
- [Mistral 7B (Jiang et al., 2023)](https://arxiv.org/abs/2310.06825) - sliding window attention, Figure 1 and the 131K theoretical span.

---

## Next

Continue to **[08-multi-head-attention](../08-multi-head-attention/README.md)** to see why one attention computation is split into several heads that each use their own projections.
