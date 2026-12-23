# The Attention Breakthrough

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Attention Mechanisms:**
> **Do not make a decoder read the whole source through one fixed-size vector.** The basic encoder-decoder squeezed a source sentence into a single vector; Bahdanau, Cho and Bengio conjectured this was a bottleneck and let the decoder look back at **all** encoder states instead. At every output step it computes a weighted sum of them ($c_t = \sum_i \alpha_{t,i} h_i$), a direct, learned shortcut between source and target positions.

---

## 1. Visual Mental Models: Smashing the Seq2Seq Bottleneck

In the sequence-to-sequence models of 2014, an **Encoder** RNN read the input token by token and handed only its **final state** to a **Decoder** RNN. Sutskever, Vinyals and Le's model used a 4-layer LSTM with 1,000 cells per layer, which they describe as using "8000 real numbers to represent a sentence" ([arXiv:1409.3215](https://arxiv.org/abs/1409.3215)). Cho et al. studied the basic encoder-decoder the same month and found that its performance "degrades rapidly" as sentences get longer ([arXiv:1409.1259](https://arxiv.org/abs/1409.1259)).

This is the **fixed-vector bottleneck**: whatever the input length, the decoder gets the same amount of state. It is a hypothesis with evidence, not a law. Sutskever et al. reported that their LSTM did *not* fall apart on long sentences once they **reversed the order of the source words** (in the paper's words, doing so introduces many short-term dependencies between source and target), so how much a good encoder can pack into one vector depends on tricks as well as size.

**Step 1: Classical Seq2Seq (The Information Bottleneck)**

```mermaid
flowchart TD
    E["x_1..x_4 ('The patient has diabetes')"] --> H["Encoder: h_1 -> h_2 -> h_3 -> h_4"]
    H -->|"Single Compressed Vector (Lossy)"| Dec["Decoder: Step 1 -> Step 2"]
```

**Step 2: Bahdanau Attention (Direct Cross-Attention)**

```mermaid
flowchart TD
    AE["Hidden States: h_1..h_4"] --> SoftmaxScore{"Attention Weights α_1..α_4 -> c_t = Σ (α_i * h_i)"}
    SoftmaxScore --> ADec["Decoder (Attends directly to all source tokens)"]
```

**What Bahdanau et al. measured.** In their translation experiments (English to French, [arXiv:1409.0473](https://arxiv.org/abs/1409.0473), submitted 1 September 2014, published at ICLR 2015), the models with attention (`RNNsearch`) beat the basic encoder-decoder (`RNNencdec`) at both training-length limits, on the test set including sentences with unknown words (Table 1 of the paper):

| Model | Trained on sentences up to | BLEU, all test sentences |
| :--- | :--- | :--- |
| RNNencdec | 30 words | 13.93 |
| RNNsearch | 30 words | 21.50 |
| RNNencdec | 50 words | 17.82 |
| RNNsearch | 50 words | 26.75 |
| Moses (phrase-based system, for reference) | n/a | 33.30 |

Their Figure 2 shows the basic model's BLEU dropping as the source sentence gets longer, while `RNNsearch-50` "shows no performance deterioration even with sentences of length 50 or more".

---

## 2. The Database Analogy: Query, Key, and Value ($Q, K, V$)

The mathematical core of modern attention is best understood through the lens of a **differentiable, fuzzy database lookup**. (The names query, key and value come from the Transformer paper, [Vaswani et al., 2017](https://arxiv.org/abs/1706.03762); Bahdanau et al. had the same pieces without those names: the decoder's previous state plays the query, and the encoder states serve as both keys and values.)

```
                       The Database Lookup Analogy
                       
   Database Query          Database Key                Database Value
   (What you want)         (Attribute label)           (Data content)
         |                        |                          |
         ▼                        ▼                          ▼
       Query (Q)       ·       Key (K)         ───►       Value (V)
         |                        |                          |
         └────── Dot Product ─────┘                          |
                     |                                       |
                     ▼                                       |
             Attention Weight (α)              ──────────────┘
                     |                                       |
                     └────────────── Weighted Sum ───────────┘
                                         |
                                         ▼
                                   Output Context
```

| Term | Symbol | Intuition in NLP | Database Analogy |
| :--- | :--- | :--- | :--- |
| **Query** | $Q$ | The token or decoding step looking for relevant information (*"What subject am I translating?"*) | The SQL `WHERE` search criterion |
| **Key** | $K$ | The descriptor of an available token (*"I am a singular noun"* or *"I am an adjective"*) | The indexed column in the table |
| **Value** | $V$ | The actual semantic content passed to the downstream layer if selected | The table row data returned by `SELECT` |

The analogy has one difference from a database: a database returns the one row that matches, and attention returns a **blend of every row**, weighted by how well each key matches.

---

## 3. Mathematical Formulation of Attention

```mermaid
flowchart TD
    Step1["1. Alignment Score: e_i = Q · K_i^T / sqrt(d_k)"] --> Step2["2. Softmax Normalization: α_i = exp(e_i) / Σ exp(e_j)"]
    Step2 --> Step3["3. Weighted Sum: Context = Σ (α_i · V_i)"]
```

### The Three Steps:
1. **Calculate Similarity (Alignment Scores)**:
   Measure how well the Query matches each Key. Bahdanau et al. scored with a small feed-forward network ("additive" attention). Luong, Pham and Manning ([arXiv:1508.04025](https://arxiv.org/abs/1508.04025)) compared three scoring functions: `dot`, `general` and `concat`. The dot product is the one the Transformer kept, with a scale factor:
   $$e_{t, i} = \frac{\mathbf{q}_t \cdot \mathbf{k}_i}{\sqrt{d_k}}$$
2. **Normalize with Softmax**:
   Convert raw alignment scores into a probability distribution $\alpha \in [0, 1]$ where all weights sum to $1.0$:
   $$\alpha_{t, i} = \frac{\exp(e_{t, i})}{\sum_{j=1}^{T_x} \exp(e_{t, j})}$$
3. **Compute the Context Vector**:
   Multiply each Value vector by its corresponding attention weight and sum them:
   $$\mathbf{c}_t = \sum_{i=1}^{T_x} \alpha_{t, i} \mathbf{v}_i$$

---

<!-- play: genai-attention-map -->

## 4. Worked Example: Finding One Key Phrase Among 48 Positions

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show the mechanism. It names no real company or system, and no business figure is claimed. Every number is computed from the stated assumptions by the program in Section 5.

**Setup (assumptions).** A model reads a 48-token note and needs one phrase, at the last position, to decide the output. Without attention the decoder gets one summary vector, which must carry the phrase *and* the other 47 tokens. With attention the decoder's query can match the key of position 48. To keep the arithmetic exact, assume the query scores 0 against 47 positions and $s$ against position 48.

The weight on position 48 is $\dfrac{e^{s}}{e^{s} + 47}$:

| Score $s$ for the matching position | Weight on it | Uniform average would give |
| :--- | :--- | :--- |
| 0 | 0.021 | 0.021 |
| 2 | 0.136 | 0.021 |
| 4 | 0.537 | 0.021 |
| 6 | 0.896 | 0.021 |
| 8 | 0.984 | 0.021 |

At $s = 0$ attention is just an average; at $s = 4$ the one matching position already carries more than half the weight, and at $s = 6$ nearly 90%. Whether the *trained* model learns scores like these is an empirical question the table cannot answer; what it shows is that the mechanism is *able* to put almost all of the weight on one position, wherever it is.

### What Goes Wrong, and the Fix

- **The flaw (basic encoder-decoder)**: the decoder has no direct route to position 48; whatever the encoder kept of it must survive in a fixed-size state after 47 more updates.
- **A check that does NOT show it**: accuracy on short inputs. Both models do well when the input is 10 tokens.
- **Checks that do**: evaluate by input length, as Bahdanau et al. did in their Figure 2, and build test inputs where the decisive phrase is at the start, middle and end.
- **The fix**: attention. It costs one score per source position for every output step, and self-attention in the Transformer pays $n^2$ of them (Section 7, Checkpoint 2).

---

## 5. Runnable Python Example: Scaled Dot-Product Attention for One Query

The program below uses only the standard library, so the Run button on it runs it in your browser. Part 1 attends over three words with a hand-checkable query; Part 2 produces the table of Section 4. The output shown was produced by running it.

### Python (`scaled_dot_product_attention.py`)

```python
import math


def softmax(scores):
    top = max(scores)                       # subtract the max so exp() cannot overflow
    exps = [math.exp(s - top) for s in scores]
    total = sum(exps)
    return [e / total for e in exps]


def attention(query, keys, values):
    """Scaled dot-product attention for ONE query: returns (weights, context vector)."""
    d_k = len(query)
    scores = [sum(q * k for q, k in zip(query, key)) / math.sqrt(d_k) for key in keys]
    weights = softmax(scores)
    context = [sum(w * v[j] for w, v in zip(weights, values)) for j in range(len(values[0]))]
    return weights, context


if __name__ == "__main__":
    # Part 1: three source words, one query (what the decoder is looking for right now).
    words = ["The", "server", "crashed"]
    keys = [[0.0, 1.0], [1.0, 0.0], [1.0, 1.0]]      # what each word advertises
    values = [[1.0, 0.0], [0.0, 8.0], [5.0, 5.0]]    # what each word hands over if chosen
    query = [1.0, 0.0]
    weights, context = attention(query, keys, values)
    print("Part 1: query", query)
    for w_, word, v in zip(weights, words, values):
        print(f"  {word:<8} weight {w_:.4f}  value {v}")
    print(f"  weights sum to {sum(weights):.4f}; context vector = {[round(c, 4) for c in context]}")

    # Part 2: one matching key among n positions, all other scores 0.
    print()
    print("Part 2: one position scores s, the other 47 score 0 (48 positions)")
    for s in (0, 2, 4, 6, 8):
        weight_on_it = math.exp(s) / (math.exp(s) + 47)
        print(f"  s = {s}: weight on the matching position {weight_on_it:.3f}   (uniform averaging would give {1 / 48:.3f})")
```

**Output:**

```text
Part 1: query [1.0, 0.0]
  The      weight 0.1978  value [1.0, 0.0]
  server   weight 0.4011  value [0.0, 8.0]
  crashed  weight 0.4011  value [5.0, 5.0]
  weights sum to 1.0000; context vector = [2.2033, 5.2145]

Part 2: one position scores s, the other 47 score 0 (48 positions)
  s = 0: weight on the matching position 0.021   (uniform averaging would give 0.021)
  s = 2: weight on the matching position 0.136   (uniform averaging would give 0.021)
  s = 4: weight on the matching position 0.537   (uniform averaging would give 0.021)
  s = 6: weight on the matching position 0.896   (uniform averaging would give 0.021)
  s = 8: weight on the matching position 0.984   (uniform averaging would give 0.021)
```

Check Part 1 by hand: the query $[1, 0]$ has dot products 0, 1 and 1 with the three keys; dividing by $\sqrt{2}$ gives 0, 0.7071, 0.7071; $e^{0.7071} = 2.028$, so the weights are $1/5.056 = 0.198$ and $2.028/5.056 = 0.401$ twice. The context is $0.198 \cdot [1, 0] + 0.401 \cdot [0, 8] + 0.401 \cdot [5, 5] = [2.20, 5.21]$.

---

## 6. Practical CLI Workflows

The scale factor $\sqrt{d_k}$ exists because dot products grow with the dimension. The program below draws random vectors with independent components of mean 0 and variance 1, the assumption the Transformer paper uses (its footnote 4), and measures the variance of $q \cdot k$ and how peaked the softmax is over eight random keys, with and without the scale. It is standard-library Python and takes about a second.

```python
import math
import random

rng = random.Random(0)

print(f"{'d_k':>5} {'variance of q.k':>16} {'mean largest weight, unscaled':>31} {'scaled by sqrt(d_k)':>21}")
for d_k in (4, 64, 1024):
    dots = []
    top_plain, top_scaled = 0.0, 0.0
    trials = 100
    for _ in range(trials):
        q = [rng.gauss(0, 1) for _ in range(d_k)]
        scores = []
        for _ in range(8):                   # eight keys to choose between
            k = [rng.gauss(0, 1) for _ in range(d_k)]
            scores.append(sum(a * b for a, b in zip(q, k)))
        dots.extend(scores)

        def largest_weight(sc):
            top = max(sc)
            e = [math.exp(s - top) for s in sc]
            return max(e) / sum(e)

        top_plain += largest_weight(scores) / trials
        top_scaled += largest_weight([s / math.sqrt(d_k) for s in scores]) / trials
    mean = sum(dots) / len(dots)
    var = sum((x - mean) ** 2 for x in dots) / len(dots)
    print(f"{d_k:>5} {var:>16.1f} {top_plain:>31.3f} {top_scaled:>21.3f}")
```

**Output:**

```text
  d_k   variance of q.k   mean largest weight, unscaled   scaled by sqrt(d_k)
    4              3.9                           0.546                 0.357
   64             64.9                           0.851                 0.359
 1024           1030.4                           0.982                 0.373
```

The variance tracks $d_k$ (3.9, 64.9 and 1,030 for 4, 64 and 1,024). Without scaling, at $d_k = 1024$ the largest of eight weights is on average 0.98: the softmax is nearly one-hot, which is the region the paper says has "extremely small gradients". With scaling the largest weight stays near 0.36 at every width, so the sharpness no longer depends on $d_k$.

---

## Going deeper: from one query to every word asking at once

Section 5 attended for one query. **Self-attention** does it for every word at the same time, and the only new ingredient is where the queries, keys and values come from: three learned matrices applied to the same input $X$ (one row per word):

$$Q = X W_Q, \quad K = X W_K, \quad V = X W_V, \qquad \text{Attention}(X) = \text{softmax}\!\left(\frac{Q K^\top}{\sqrt{d_k}}\right) V$$

The product $Q K^\top$ is an $n \times n$ table: row $i$ holds the score between word $i$'s query and every word's key. The softmax runs along each **row**, so every row of weights sums to 1 and every word gets its own blend of the values.

**A worked trace, one row.** The lab's matrices give the word "server" the query $[0, 2]$ and the three keys $[1, 2]$, $[2, 0]$, $[2, 2]$. The dot products are $4$, $0$ and $4$; divided by $\sqrt{2} = 1.4142$ they are $2.828$, $0$ and $2.828$. The exponentials are $16.92$, $1$ and $16.92$ (sum $34.84$), so the weights are $0.4856$, $0.0287$ and $0.4856$, matching the lab's printout. "The" and "crashed" tie because their keys give the same score, and the output for "server" is an equal blend of their values plus 3% of its own.

**A harder case: ties and self-attention to itself.** Nothing in the formula stops a word from attending mostly to *itself*. In the lab "crashed" puts 77% of its weight on its own key, because its query and key are both $[2, 2]$ and the dot product of a vector with itself is its largest. Self-attention is a *learned* mixing, and whether a trained model makes word $i$ look at word $j$ depends on $W_Q$ and $W_K$, which this lab sets by hand.

**One honest limit.** The weights are visible and tempting to read as "what the model looked at". Jain and Wallace found in the models they tested that attention weights often did not agree with gradient-based importance, and that different weights could give the same prediction (Checkpoint 4 in Section 7). A weight is how much of a value was mixed in, not a proof that the value caused the answer. The second limit is cost: the table is $n \times n$, which is the subject of lab step 4.

---

## Hands-on lab: self-attention for three words, by hand and in code

**Goal.** By the end you will have computed the full scaled dot-product self-attention of a three-word sentence from $X$, $W_Q$, $W_K$ and $W_V$, checked a row by hand, shown that reordering the words only reorders the output rows, seen why large scores stall learning, and counted the memory of the score matrix.

**Setup.** All four steps are standard-library Python (Run button). Step 2 prints a cross-check against NumPy only if NumPy is installed (`pip install numpy`; NumPy 2.5.5 produced the number shown).

### Step 1: The whole computation, printed

```python
import math

WORDS = ["The", "server", "crashed"]
X = [[1.0, 0.0, 1.0],      # one row per word, three numbers each
     [0.0, 2.0, 0.0],
     [1.0, 1.0, 1.0]]
W_Q = [[1, 0], [0, 1], [1, 1]]     # 3 x 2: each maps a word to a 2-number query
W_K = [[0, 1], [1, 0], [1, 1]]
W_V = [[1, 1], [0, 2], [1, 0]]


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def transpose(m):
    return [list(r) for r in zip(*m)]


def softmax_row(row):
    top = max(row)
    e = [math.exp(v - top) for v in row]
    s = sum(e)
    return [v / s for v in e]


def show(name, m):
    print(name)
    for word, row in zip(WORDS, m):
        print("  " + f"{word:<8}" + "  ".join(f"{v:7.4f}" for v in row))


def self_attention(x):
    q, k, v = matmul(x, W_Q), matmul(x, W_K), matmul(x, W_V)
    d_k = len(q[0])
    scores = [[v_ / math.sqrt(d_k) for v_ in row] for row in matmul(q, transpose(k))]
    weights = [softmax_row(row) for row in scores]
    return q, k, v, scores, weights, matmul(weights, v)


if __name__ == "__main__":
    q, k, v, scores, weights, out = self_attention(X)
    show("Q = X W_Q", q)
    show("K = X W_K", k)
    show("V = X W_V", v)
    show("scores = Q K^T / sqrt(d_k)   (row = who is asking, column = who is asked)", scores)
    show("weights = softmax of each row", weights)
    print("each row of the weights sums to", [round(sum(r), 4) for r in weights])
    show("output = weights V", out)
```

**Output:**

```text
Q = X W_Q
  The      2.0000   1.0000
  server   0.0000   2.0000
  crashed  2.0000   2.0000
K = X W_K
  The      1.0000   2.0000
  server   2.0000   0.0000
  crashed  2.0000   2.0000
V = X W_V
  The      2.0000   1.0000
  server   0.0000   4.0000
  crashed  2.0000   3.0000
scores = Q K^T / sqrt(d_k)   (row = who is asking, column = who is asked)
  The      2.8284   2.8284   4.2426
  server   2.8284   0.0000   2.8284
  crashed  4.2426   2.8284   5.6569
weights = softmax of each row
  The      0.1636   0.1636   0.6728
  server   0.4856   0.0287   0.4856
  crashed  0.1867   0.0454   0.7679
each row of the weights sums to [1.0, 1.0, 1.0]
output = weights V
  The      1.6728   2.8364
  server   1.9426   2.0574
  crashed  1.9092   2.6720
```

Read the score table row by row: "The" scores 2.83 against itself and against "server" and 4.24 against "crashed", so its softmax puts 0.67 on "crashed". The "server" row is the one traced above. Each row of the weights sums to 1.

### Step 2: Reorder the words

```python
import math

WORDS = ["The", "server", "crashed"]
X = [[1.0, 0.0, 1.0], [0.0, 2.0, 0.0], [1.0, 1.0, 1.0]]
W_Q = [[1, 0], [0, 1], [1, 1]]
W_K = [[0, 1], [1, 0], [1, 1]]
W_V = [[1, 1], [0, 2], [1, 0]]


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def self_attention(x):
    q, k, v = matmul(x, W_Q), matmul(x, W_K), matmul(x, W_V)
    d_k = len(q[0])
    out = []
    for qi in q:
        scores = [sum(a * b for a, b in zip(qi, kj)) / math.sqrt(d_k) for kj in k]
        top = max(scores)
        e = [math.exp(s - top) for s in scores]
        w = [v_ / sum(e) for v_ in e]
        out.append([sum(wj * vj[c] for wj, vj in zip(w, v)) for c in range(len(v[0]))])
    return out


base = self_attention(X)

# 1. Reorder the words: "crashed server The"
order = [2, 1, 0]
shuffled = self_attention([X[i] for i in order])
print("output rows for the original order:")
for word, row in zip(WORDS, base):
    print(f"  {word:<8}", [round(v, 4) for v in row])
print("output rows when the input order is", [WORDS[i] for i in order], ":")
for i, row in zip(order, shuffled):
    print(f"  {WORDS[i]:<8}", [round(v, 4) for v in row])
same = all(abs(a - b) < 1e-12 for i, row in zip(order, shuffled) for a, b in zip(base[i], row))
print("every word got the same vector, only the row position moved:", same)

# 2. Optional cross-check against NumPy
try:
    import numpy as np
except ImportError:
    print("(NumPy not installed: skipping the cross-check)")
else:
    x = np.array(X)
    q, k, v = x @ np.array(W_Q), x @ np.array(W_K), x @ np.array(W_V)
    s = q @ k.T / np.sqrt(q.shape[1])
    w = np.exp(s - s.max(axis=1, keepdims=True))
    w /= w.sum(axis=1, keepdims=True)
    print("largest difference from NumPy:", float(np.abs(w @ v - np.array(base)).max()))
```

### Change one thing and predict

The program above feeds the words in the order `crashed server The`. **Before you run it**, predict the output vector for "server" in that order: the same as before, or different?

<details>
<summary>Answer</summary>

**Output:**

```text
output rows for the original order:
  The      [1.6728, 2.8364]
  server   [1.9426, 2.0574]
  crashed  [1.9092, 2.672]
output rows when the input order is ['crashed', 'server', 'The'] :
  crashed  [1.9092, 2.672]
  server   [1.9426, 2.0574]
  The      [1.6728, 2.8364]
every word got the same vector, only the row position moved: True
largest difference from NumPy: 4.440892098500626e-16
```

The same: `[1.9426, 2.0574]` in both orders. Each word's output depends on its own query and on the *set* of keys and values, and the weighted sum does not care about the order of its terms. Self-attention treats the sentence as a bag of words; this is why Lesson 06 has to add positional information.
</details>

### Step 3: Why large scores stall learning

```python
import math

# A. How much does the weight on the best key react to its score?  d p / d s = p * (1 - p)
print("eight keys; the best one scores s, the other seven score 0")
print(f"{'s':>4} {'weight p':>10} {'d p / d s':>12}")
for s in (0, 2, 5, 10, 20):
    p = math.exp(s) / (math.exp(s) + 7)
    print(f"{s:>4} {p:>10.5f} {p * (1 - p):>12.2e}")

# B. Why the unscaled scores of a wide head sit in the flat region
print()
for d_k in (64, 1024):
    print(f"d_k = {d_k:>4}: standard deviation of q.k = sqrt(d_k) = {math.sqrt(d_k):.0f}; after scaling = 1")

# C. The n x n score matrix of one head in one layer
print()
print(f"{'n (tokens)':>11} {'scores':>16} {'16-bit bytes if stored':>24}")
for n in (1_000, 8_000, 32_000, 128_000):
    scores = n * n
    print(f"{n:>11,} {scores:>16,} {scores * 2 / 1e9:>21.2f} GB")
```

**Output:**

```text
eight keys; the best one scores s, the other seven score 0
   s   weight p    d p / d s
   0    0.12500     1.09e-01
   2    0.51352     2.50e-01
   5    0.95496     4.30e-02
  10    0.99968     3.18e-04
  20    1.00000     1.44e-08

d_k =   64: standard deviation of q.k = sqrt(d_k) = 8; after scaling = 1
d_k = 1024: standard deviation of q.k = sqrt(d_k) = 32; after scaling = 1

 n (tokens)           scores   16-bit bytes if stored
      1,000        1,000,000                  0.00 GB
      8,000       64,000,000                  0.13 GB
     32,000    1,024,000,000                  2.05 GB
    128,000   16,384,000,000                 32.77 GB
```

Part A is the slope of the softmax output with respect to its own score, $p(1 - p)$. It peaks at 0.25 when the weight is about one half and falls to $3 \times 10^{-4}$ when the score is 10: the more peaked the softmax, the less a change in the score moves it, and training cannot fix a wrong choice it cannot feel. Part B says why that matters: at $d_k = 1024$ unscaled scores have a standard deviation of 32, which is firmly in the flat region, and dividing by $\sqrt{d_k}$ puts them back near 1.

### Step 4: The cost of the table

Part C of the same program. One head in one layer would need 1,024,000,000 scores for 32,000 tokens, about 2.05 GB at two bytes each if stored in full, and 32.77 GB at 128,000 tokens. Real models have many heads and layers; implementations such as FlashAttention avoid storing the matrix (Checkpoint 2), but the *number* of scores still grows as $n^2$.

### Stretch

Split the two-dimensional queries, keys and values of step 1 into two one-dimensional "heads", run attention in each, and concatenate the results. Does the output equal the single-head output? Explain why or why not. No solution is given.

### What you should have noticed

Attention is three matrix products and a softmax: nothing in it is recurrent, and every row can be computed independently. It has no notion of order (step 2), a scale factor that keeps its softmax in the sensitive region (step 3), and a cost quadratic in the length (step 4). Those three facts are the agenda of Lesson 06.

---

## 7. Operational Validation Checkpoints

Confirm your grasp of the attention mechanism with these scenarios.

<details>
<summary><b>Checkpoint 1: Why do we divide the dot product by $\sqrt{d_k}$ in Scaled Dot-Product Attention?</b></summary>

**Mathematical Analysis:**
- If the components of $q$ and $k$ are independent with mean 0 and variance 1, then $q \cdot k$ has mean 0 and variance $d_k$ (footnote 4 of the Transformer paper), as Section 6 measured.
- Large scores push the softmax towards one-hot, where its gradients are extremely small. Vaswani et al. say they "suspect" this is why additive attention beat unscaled dot-product attention at large $d_k$.
- Dividing by $\sqrt{d_k}$ brings the variance back to 1.
</details>

<details>
<summary><b>Checkpoint 2: What is the computational complexity of self-attention with respect to sequence length $n$?</b></summary>

**Complexity:**
$$O(n^2 \cdot d)$$
(Table 1 of the Transformer paper, with $d$ the representation dimension.) Every token's query is compared with every token's key: an $n \times n$ matrix of scores.
- For $n = 1{,}000$ that is $10^6$ scores per head per layer.
- For $n = 32{,}000$ it is about $10^9$; held in 16-bit numbers that matrix alone would be about 2 GB per head per layer, if it were stored in full.
- [FlashAttention](https://arxiv.org/abs/2205.14135) computes the same *exact* result without storing the full matrix, by tiling the computation to cut reads and writes between GPU memory levels. It changes the memory traffic, not the quadratic number of scores.
</details>

<details>
<summary><b>Checkpoint 3: Explain the difference between Cross-Attention and Self-Attention.</b></summary>

**Distinction:**
- **Cross-Attention:** The Query ($Q$) comes from one sequence (e.g., the decoder generating French), while the Keys ($K$) and Values ($V$) come from a *different* sequence (the encoder's reading of the English). Bahdanau's attention is of this kind.
- **Self-Attention:** Queries, Keys, and Values all come from the **same sequence** ($Q = X W_Q, K = X W_K, V = X W_V$), so each token can gather information from the other tokens of its own sentence.
</details>

<details>
<summary><b>Checkpoint 4: Can you read an attention-weight picture as an explanation of why the model answered as it did?</b></summary>

**Caution:** Not safely. Jain and Wallace ([Attention is not Explanation](https://arxiv.org/abs/1902.10186), 2019) found that in the NLP models they tested attention weights often did not correlate with gradient-based measures of feature importance, and that very different attention distributions could give the same prediction. A weight says how much a value was *mixed in*; it does not say how much that value *mattered* to the output. Treat attention maps as a lead to investigate, not as proof.
</details>

---

## Key takeaways

- **What does self-attention compute?** `softmax(Q K^T / sqrt(d_k)) V` with $Q$, $K$, $V$ all projected from the same input; for the lab's three words every row of weights sums to 1 and "The" put 0.6728 of its weight on "crashed".
- **Does attention care about word order?** No: feeding `crashed server The` gave "server" the same output vector `[1.9426, 2.0574]` as before, only the row moved.
- **Why divide by the square root of d_k?** The variance of a dot product equals $d_k$ (measured: 1,030 at width 1,024), and a one-hot softmax has a slope near zero: $3 \times 10^{-4}$ at a score of 10.
- **How much weight can one matching position get among 48?** 0.537 at a score of 4 and 0.896 at 6, against 0.021 for a plain average.
- **What does the score matrix cost?** $n^2$ entries per head per layer: 1,024,000,000 for 32,000 tokens, about 2.05 GB at two bytes each if stored.
- **Is an attention map an explanation?** Not on its own: Jain and Wallace found weights that disagreed with gradient importance and different weights with the same prediction.

## Glossary: terms in one line

- **attention weights**: the softmax of the scores for one query, non-negative and summing to 1.
- **query, key, value**: three projections of the input; a query is scored against every key and the weights blend the values.
- **self-attention**: attention where queries, keys and values all come from the same sequence.
- **cross-attention**: attention where the queries come from one sequence (the decoder) and the keys and values from another (the encoder).
- **scaled dot-product attention**: attention with scores divided by the square root of the key dimension.
- **additive attention**: the score is a small feed-forward network of query and key, as in Bahdanau et al.

---

## Further Reading & Sources

- [Neural Machine Translation by Jointly Learning to Align and Translate (Bahdanau, Cho, Bengio)](https://arxiv.org/abs/1409.0473) - the first attention mechanism for translation, with Table 1 and Figure 2 used above.
- [Sequence to Sequence Learning with Neural Networks (Sutskever, Vinyals, Le)](https://arxiv.org/abs/1409.3215) - the encoder-decoder LSTM, 8,000 numbers per sentence, and the source-reversal trick.
- [On the Properties of Neural Machine Translation: Encoder-Decoder Approaches (Cho et al.)](https://arxiv.org/abs/1409.1259) - the degradation with sentence length.
- [Effective Approaches to Attention-based Neural Machine Translation (Luong, Pham, Manning)](https://arxiv.org/abs/1508.04025) - dot, general and concat scoring; global and local attention.
- [Attention Is All You Need (Vaswani et al.)](https://arxiv.org/abs/1706.03762) - scaled dot-product attention, the variance footnote, Table 1.
- [FlashAttention (Dao et al., 2022)](https://arxiv.org/abs/2205.14135) - exact attention with less memory traffic.
- [Attention is not Explanation (Jain, Wallace, 2019)](https://arxiv.org/abs/1902.10186) - why attention weights are not an explanation.

---

## Next

Continue to **[06-the-transformer-moment](../06-the-transformer-moment/README.md)** to see how Vaswani et al. eliminated recurrence entirely and unlocked the modern Foundation Model era with "Attention Is All You Need".
