# Scaled Dot-Product Attention

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

**The question this lesson answers.** Attention divides every score by $\sqrt{d_k}$ before the softmax. After this lesson you can say what goes wrong without that division, show it with numbers you ran yourself, and explain why the divisor is $\sqrt{d_k}$ and not $d_k$ or $\sqrt{d_{model}}$.

> [!TIP]
> **The Golden Rule of Scaled Attention:**
> **The scores must have a spread that does not depend on the head width.** If the entries of a query and a key are independent with mean 0 and variance 1, their dot product has variance $d_k$, so its spread grows like $\sqrt{d_k}$. Dividing by $\sqrt{d_k}$ puts the spread back at 1, whatever the head width is, so the softmax stays in the range where it can still pass a gradient. The Transformer paper says the same and adds that it "suspects" this is what hurt unscaled dot-product attention at large $d_k$.

---

## 1. Visual Mental Models: Where the Scale Sits

Lesson 05 computed attention by hand. This lesson zooms in on one step of it, the scale:

```mermaid
flowchart TD
    Score["Scores: q . k for every key"] --> Scale["Divide each score by sqrt(d_k)"]
    Scale --> Soft["Softmax: weights that sum to 1"]
    Soft --> Mix["Weighted sum of the value rows"]
```

And this is the chain of events the scale prevents:

```mermaid
flowchart TD
    Wide["Head width d_k grows"] --> Spread["Spread of q . k grows like sqrt of d_k"]
    Spread --> OneHot["Softmax rows become almost one-hot"]
    OneHot --> Flat["The runner-up weights have almost no slope, so almost no gradient"]
```

The formula, from Section 3.2.1 of [Attention Is All You Need](https://arxiv.org/abs/1706.03762):

$$\text{Attention}(Q, K, V) = \text{softmax}\left(\frac{Q K^{T}}{\sqrt{d_k}}\right) V$$

The paper compares this with plain dot-product attention (the same formula without the divisor) and with additive attention, and writes that additive attention "outperforms dot product attention without scaling for larger values of $d_k$".

---

## 2. Statistical Derivation: Why the Variance Is $d_k$

Let $\mathbf{q}$ and $\mathbf{k}$ have $d_k$ entries each, all independent, with mean 0 and variance 1. This is the paper's assumption for its footnote; trained queries and keys do not satisfy it exactly, so treat what follows as the picture at the start of training.

The dot product is $S = \sum_{i=1}^{d_k} q_i k_i$.

1. **Mean.** $\mathbb{E}[q_i k_i] = \mathbb{E}[q_i]\,\mathbb{E}[k_i] = 0$, so $\mathbb{E}[S] = 0$.
2. **Variance of one term.** $\text{Var}(q_i k_i) = \mathbb{E}[q_i^2]\,\mathbb{E}[k_i^2] - 0 = 1 \cdot 1 = 1$.
3. **Variance of the sum.** The terms are independent, so the variances add: $\text{Var}(S) = d_k$.

So the standard deviation is $\sqrt{d_k}$, and dividing by $\sqrt{d_k}$ divides the variance by $d_k$:

$$\text{Var}\left(\frac{\mathbf{q} \cdot \mathbf{k}}{\sqrt{d_k}}\right) = \frac{d_k}{d_k} = 1$$

Dividing by $d_k$ instead would give variance $1/d_k$, and dividing by $\sqrt{d_{model}}$ would give $d_k / d_{model}$. Neither is 1.

**Why a wide spread hurts.** The softmax derivative is $\partial p_i / \partial s_j = p_i(\delta_{ij} - p_j)$. When one weight is close to 1 and the others close to 0, every entry of that derivative is close to 0, including the one that would let a runner-up key gain weight. A row that is stuck near one-hot can hardly learn to look somewhere else.

---

## 3. Worked Example: One Query Against Five Keys at $d_k = 1024$

> [!NOTE]
> **A constructed example, not a real incident.** The vectors are random numbers from a seeded generator, with no trained model and no company behind them. The earlier version of this lesson told a story of a lost training run with a dollar figure; it was invented and has been removed. Everything below was computed by the program in Section 4.

Take one random query and five random keys of width 1024. The raw scores and what the softmax makes of them:

| | Scores | Weights | Slope of the runner-up's weight |
| :--- | :--- | :--- | :--- |
| Unscaled | 27.0, -41.2, -0.8, 5.7, -45.8 | 1.0, 0.0, 0.0, 0.0, 0.0 | $5.9 \times 10^{-10}$ |
| Divided by $\sqrt{1024} = 32$ | 0.8, -1.3, -0.0, 0.2, -1.4 | 0.464, 0.055, 0.195, 0.239, 0.048 | $0.18$ |

Without the divisor, the largest score is 21 above the next one, so the largest weight is 1 to nine decimal places and every other weight is a rounding error. The slope that would let the runner-up's weight move is $5.9 \times 10^{-10}$. With the divisor the same five keys share the weight, and the same slope is 0.18, about $3 \times 10^{8}$ times larger. That is one row, picked to illustrate; Section 4 measures how often it happens.

---

## 4. Runnable Python Example: The Spread of $q \cdot k$ and What the Softmax Does With It

The program uses only the standard library, so the Run button on it runs it in your browser. It prints four tables: the spread of $q \cdot k$ against $\sqrt{d_k}$, how peaked the softmax is with and without the scale, the single row of Section 3, and the effect of two wrong divisors. The output shown was pasted from a run.

### Python (`scaled_attention_spread.py`)

```python
import math
import random

random.seed(0)


def softmax(scores):
    top = max(scores)
    e = [math.exp(s - top) for s in scores]
    total = sum(e)
    return [v / total for v in e]


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def randvec(d):
    return [random.gauss(0, 1) for _ in range(d)]


def std(xs):
    m = sum(xs) / len(xs)
    return math.sqrt(sum((x - m) ** 2 for x in xs) / len(xs))


# 1. How wide is the spread of q.k when q and k have independent unit-variance entries?
print("1. spread of q.k over 1000 random pairs")
print(f"{'d_k':>6} {'std(q.k)':>9} {'sqrt(d_k)':>10} {'std(q.k / sqrt(d_k))':>21}")
for d in (4, 16, 64, 256, 1024):
    dots = [dot(randvec(d), randvec(d)) for _ in range(1000)]
    print(f"{d:>6} {std(dots):>9.2f} {math.sqrt(d):>10.2f} {std([x / math.sqrt(d) for x in dots]):>21.2f}")

# 2. One query against 8 random keys, 300 times: what does the softmax look like?
print("\n2. one query, 8 random keys, 300 queries per row of the table")
print(f"{'d_k':>6} | {'mean top weight':^21} | {'queries with a top weight > 0.99':^34}")
print(f"{'':>6} | {'unscaled':>10} {'scaled':>10} | {'unscaled':>16} {'scaled':>16}")
for d in (4, 16, 64, 256, 1024):
    tops = {"u": [], "s": []}
    for _ in range(300):
        q = randvec(d)
        raw = [dot(q, randvec(d)) for _ in range(8)]
        tops["u"].append(max(softmax(raw)))
        tops["s"].append(max(softmax([s / math.sqrt(d) for s in raw])))
    frac = lambda xs: sum(x > 0.99 for x in xs) / len(xs)
    print(f"{d:>6} | {sum(tops['u']) / 300:>10.3f} {sum(tops['s']) / 300:>10.3f} | {frac(tops['u']):>15.0%} {frac(tops['s']):>16.0%}")

# 3. One saturated row, looked at closely (d_k = 1024, 5 keys).
d = 1024
q = randvec(d)
raw = [dot(q, randvec(d)) for _ in range(5)]
print("\n3. one row at d_k = 1024")
for label, scores in (("unscaled", raw), ("scaled", [s / math.sqrt(d) for s in raw])):
    p = softmax(scores)
    runner_up = sorted(range(5), key=lambda i: p[i])[-2]
    slope = p[runner_up] * (1 - p[runner_up])      # d p_i / d s_i for the second-largest weight
    print(f"{label:>8} scores {[round(s, 1) for s in scores]}")
    print(f"{'':>8} weights {[round(w, 4) for w in p]}   slope of the runner-up's weight: {slope:.2e}")

# 4. What if we divide by d_k, or by sqrt(d_model) instead of sqrt(d_k)?
print("\n4. wrong divisors, d_k = 128 and d_model = 4096")
dots = [dot(randvec(128), randvec(128)) for _ in range(1000)]
for label, divisor in (("sqrt(d_k) = 11.31", math.sqrt(128)), ("d_k = 128", 128), ("sqrt(d_model) = 64", 64)):
    print(f"  divide by {label:<19} std of the scores: {std([x / divisor for x in dots]):.3f}")
```

**Output:**

```text
1. spread of q.k over 1000 random pairs
   d_k  std(q.k)  sqrt(d_k)  std(q.k / sqrt(d_k))
     4      2.00       2.00                  1.00
    16      3.83       4.00                  0.96
    64      8.00       8.00                  1.00
   256     16.34      16.00                  1.02
  1024     31.28      32.00                  0.98

2. one query, 8 random keys, 300 queries per row of the table
   d_k |    mean top weight    |  queries with a top weight > 0.99 
       |   unscaled     scaled |         unscaled           scaled
     4 |      0.519      0.338 |              0%               0%
    16 |      0.768      0.380 |             14%               0%
    64 |      0.863      0.365 |             37%               0%
   256 |      0.930      0.350 |             59%               0%
  1024 |      0.969      0.362 |             81%               0%

3. one row at d_k = 1024
unscaled scores [27.0, -41.2, -0.8, 5.7, -45.8]
         weights [1.0, 0.0, 0.0, 0.0, 0.0]   slope of the runner-up's weight: 5.90e-10
  scaled scores [0.8, -1.3, -0.0, 0.2, -1.4]
         weights [0.4639, 0.055, 0.1946, 0.2388, 0.0477]   slope of the runner-up's weight: 1.82e-01

4. wrong divisors, d_k = 128 and d_model = 4096
  divide by sqrt(d_k) = 11.31   std of the scores: 0.999
  divide by d_k = 128           std of the scores: 0.088
  divide by sqrt(d_model) = 64  std of the scores: 0.177
```

Reading the tables:

- **Table 1.** The measured spread tracks $\sqrt{d_k}$ (2.00 against 2.00 at $d_k = 4$, 31.28 against 32 at $d_k = 1024$; 1000 pairs per row, so a few per cent of noise is normal). After dividing, it is about 1 at every width.
- **Table 2.** With 8 keys and no scale, the average top weight climbs from 0.519 at $d_k = 4$ to 0.969 at $d_k = 1024$, and 81% of the queries put more than 0.99 on one key. With the scale the average top weight stays near 0.36 and no query reaches 0.99. This is the state at random initialisation, before any training.
- **Table 3.** The row of Section 3.
- **Table 4.** Dividing by $d_k$ squeezes the scores to a spread of 0.088, which makes the softmax nearly uniform. Dividing by $\sqrt{d_{model}}$ (the wrong width) gives 0.177, also too small.

---

## Going deeper: the cost of the score matrix, and the other trick in the softmax

**The scores are an $n \times n$ matrix per head.** Written out in full, the scores for a head cost $n^2$ numbers and $n^2 d_k$ multiply-adds. For Llama 3 8B sizes (32 heads of width 128):

```python
# memory of the score matrix if it were written out in full (float16 = 2 bytes), Llama 3 8B sizes: 32 heads, head width 128
HEADS, D_K = 32, 128
for n in (1024, 8192, 32768):
    entries = n * n
    per_head = entries * 2
    print(f"n = {n:>6}: {entries:>14,} scores per head = {per_head / 2**20:>9.1f} MiB; "
          f"{HEADS} heads = {HEADS * per_head / 2**30:>6.2f} GiB per layer; multiply-adds for QK^T per head = {entries * D_K:>17,}")
```

**Output:**

```text
n =   1024:      1,048,576 scores per head =       2.0 MiB; 32 heads =   0.06 GiB per layer; multiply-adds for QK^T per head =       134,217,728
n =   8192:     67,108,864 scores per head =     128.0 MiB; 32 heads =   4.00 GiB per layer; multiply-adds for QK^T per head =     8,589,934,592
n =  32768:  1,073,741,824 scores per head =    2048.0 MiB; 32 heads =  64.00 GiB per layer; multiply-adds for QK^T per head =   137,438,953,472
```

At 8,192 tokens a full score matrix is 128 MiB per head, 4 GiB for the 32 heads of one layer and one sequence, and at 32,768 tokens it is 64 GiB. That quadratic growth is why long-context kernels such as [FlashAttention](https://arxiv.org/abs/2205.14135) compute attention in tiles and avoid writing the whole matrix to GPU memory (the paper calls it an exact, "IO-aware" algorithm; the numbers here only show why the full matrix is a problem).

**Scaling is not the same thing as numerical safety.** Even with the divisor, the softmax is computed as $\exp(s_i - \max_j s_j) / \sum_j \exp(s_j - \max_j s_j)$. Subtracting the maximum changes nothing mathematically, since the common factor cancels, but it keeps every exponent at 0 or below. Lab step 3 shows why: a 16-bit float cannot hold $\exp(s)$ for a score above about 11.09.

**One honest limit.** The $\sqrt{d_k}$ argument is about the start of training, with independent entries. Once the model has trained, queries and keys are correlated, and large scores do appear on purpose, when a head must pick out one token. The scale gives learning a healthy starting point; it does not forbid sharp attention later.

---

## Hands-on lab: See the Variance, the Collapse and the Overflow

**Goal.** By the end you will have counted the variance of $q \cdot k$ exactly for tiny vectors, watched unscaled attention turn into a lookup of one value row, and found the score at which a 16-bit exponent overflows.

**Setup.** All programs are standard-library Python (Run button). Outputs below were pasted from a run.

### Step 1: Count the variance exactly

Use entries that are $+1$ or $-1$ with equal chance (mean 0, variance 1). For small $d$ you can list every pair and compute the variance with no sampling noise.

```python
from itertools import product

# Entries are +1 or -1 with equal chance: mean 0, variance 1, independent.
# Enumerate every possible q and k of length d and compute the exact variance of q.k.
for d in (1, 2, 3, 4):
    dots = [sum(a * b for a, b in zip(q, k)) for q in product((-1, 1), repeat=d) for k in product((-1, 1), repeat=d)]
    mean = sum(dots) / len(dots)
    var = sum((x - mean) ** 2 for x in dots) / len(dots)
    print(f"d = {d}: {len(dots):>3} pairs, mean {mean:.1f}, variance {var:.1f}")
```

**Output:**

```text
d = 1:   4 pairs, mean 0.0, variance 1.0
d = 2:  16 pairs, mean 0.0, variance 2.0
d = 3:  64 pairs, mean 0.0, variance 3.0
d = 4: 256 pairs, mean 0.0, variance 4.0
```

The variance is exactly $d$: 1, 2, 3, 4. This is the derivation of Section 2 with no randomness in it.

### Step 2: Attention with and without the scale

Four random query, key and value rows of width 64. For each query it prints the weights and the distance from the attention output to the nearest single value row. A distance near 0 means the "average" has collapsed into a copy of one row.

```python
import math
import random

random.seed(1)
D_K, N = 64, 4
rows = lambda n: [[random.gauss(0, 1) for _ in range(D_K)] for _ in range(n)]
Q, K, V = rows(N), rows(N), rows(N)


def attention(scale):
    out, weights = [], []
    for q in Q:
        s = [sum(a * b for a, b in zip(q, k)) / scale for k in K]
        top = max(s)
        e = [math.exp(x - top) for x in s]
        w = [x / sum(e) for x in e]
        weights.append(w)
        out.append([sum(w[j] * V[j][c] for j in range(N)) for c in range(D_K)])
    return weights, out


for label, scale in (("scaled by sqrt(64) = 8", 8.0), ("not scaled", 1.0)):
    w, out = attention(scale)
    print(label)
    for i, row in enumerate(w):
        # distance from this output row to the nearest single value row
        best = min(math.dist(out[i], v) for v in V)
        print(f"  query {i}: weights {[round(x, 3) for x in row]}   distance to nearest value row {best:.3f}")
```

**Output:**

```text
scaled by sqrt(64) = 8
  query 0: weights [0.268, 0.187, 0.292, 0.253]   distance to nearest value row 6.532
  query 1: weights [0.099, 0.078, 0.584, 0.239]   distance to nearest value row 3.811
  query 2: weights [0.223, 0.216, 0.408, 0.153]   distance to nearest value row 5.600
  query 3: weights [0.527, 0.291, 0.018, 0.165]   distance to nearest value row 4.209
not scaled
  query 0: weights [0.272, 0.015, 0.541, 0.171]   distance to nearest value row 4.329
  query 1: weights [0.0, 0.0, 0.999, 0.001]   distance to nearest value row 0.008
  query 2: weights [0.008, 0.006, 0.986, 0.0]   distance to nearest value row 0.148
  query 3: weights [0.991, 0.008, 0.0, 0.0]   distance to nearest value row 0.085
```

Without the scale, queries 1, 2 and 3 put 0.999, 0.986 and 0.991 of the weight on one key and their outputs are within 0.15 of a value row (0.008 for query 1). With the scale all four rows mix several keys and every output is more than 3.8 away from any single value row.

### Change one thing and predict

Replace the two scales with one: `("divided by 64", 64.0)`, which divides by $d_k$ instead of $\sqrt{d_k}$. **Before you run it**, predict what the weights look like.

<details>
<summary>Answer</summary>

The scores shrink to a spread of about $8/64 = 0.125$, so every weight lands close to 0.25, a plain average of the four value rows:

```text
divided by 64
  query 0: weights [0.253, 0.241, 0.255, 0.251]   distance to nearest value row 6.545
  query 1: weights [0.231, 0.224, 0.288, 0.258]   distance to nearest value row 6.574
  query 2: weights [0.248, 0.247, 0.268, 0.237]   distance to nearest value row 6.572
  query 3: weights [0.29, 0.269, 0.19, 0.251]   distance to nearest value row 6.166
```

Attention has stopped choosing: the output is almost the same for every query. So the divisor is not "bigger is safer"; it has to be the one that leaves the spread at 1.
</details>

### Step 3: The 16-bit overflow

```python
import math
import struct

HALF_MAX = 65504.0                 # the largest finite float16 number
print(f"ln(65504) = {math.log(HALF_MAX):.4f}")
for score in (11.0, 11.08, 11.1, 12.0):
    value = math.exp(score)
    try:
        struct.pack("e", value)
        verdict = "fits in float16"
    except OverflowError:
        verdict = "overflows float16 (inf)"
    print(f"exp({score}) = {value:>10.1f}   {verdict}")
```

**Output:**

```text
ln(65504) = 11.0899
exp(11.0) =    59874.1   fits in float16
exp(11.08) =    64860.9   fits in float16
exp(11.1) =    66171.2   overflows float16 (inf)
exp(12.0) =   162754.8   overflows float16 (inf)
```

A float16 number tops out at 65,504, and $\ln 65504 = 11.0899$. An unscaled score of 12 would already overflow if the exponent were taken without subtracting the maximum. Subtracting the maximum, as the program in Section 4 does, avoids it.

### Stretch

Take the program of Section 4 and measure table 2 at $d_k = 64$ for 2, 8, 32 and 128 keys. Does the share of queries with a top weight above 0.99 grow or shrink with the number of keys, with and without the scale? Predict first and then run it. No solution is given.

### What you should have noticed

The factor $\sqrt{d_k}$ comes straight from the sum of $d_k$ independent terms, and Step 1 counted it exactly. Without it the softmax saturates, in the 1024-wide case 81% of the rows were already above 0.99 at initialisation, and the gradient into the runner-up keys becomes tiny for the rows that saturate; the average does not look dramatic, the individual rows do. With it, the spread is 1 at every width, which is also why one recipe works for heads of width 64 and 128.

---

## 5. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: Why not divide by $d_k$, to be safer?</b></summary>

**Analysis:** Dividing by $d_k$ gives variance $1/d_k$. At $d_k = 128$ the standard deviation of the scores is 0.088 (table 4), so every score is near 0 and the softmax is almost uniform: attention becomes a plain average. Safer against saturation, useless for choosing. The divisor $\sqrt{d_k}$ is the one that gives variance 1.
</details>

<details>
<summary><b>Checkpoint 2: Should the divisor use the head width or the model width?</b></summary>

**Analysis:** With $d_{model} = 4096$ and 32 heads the head width is $d_k = 128$. A dot product is taken inside one head, between vectors of length 128, so its variance is 128 and the divisor is $\sqrt{128} \approx 11.31$. Dividing by $\sqrt{4096} = 64$ leaves a spread of 0.177 (table 4), about 5.7 times too small.
</details>

<details>
<summary><b>Checkpoint 3: If the scale fixes the spread, why does the softmax still subtract the maximum?</b></summary>

**Analysis:** The two solve different problems. The scale keeps the typical spread at 1 at initialisation. Subtracting the maximum is exact arithmetic that keeps the exponent at or below 0 for every score, whatever size the scores reach later in training; without it, a float16 exponent overflows above a score of about 11.09 (lab step 3).
</details>

---

## Key takeaways

- **Why does the dot product need a scale?** For independent entries with mean 0 and variance 1, $q \cdot k$ has variance $d_k$, so its spread grows like $\sqrt{d_k}$; the exact count for $d = 1, 2, 3, 4$ was 1, 2, 3, 4.
- **What does the missing scale do to the softmax?** At $d_k = 1024$ with 8 keys, 81% of the random queries put more than 0.99 of their weight on one key, against 0% with the scale.
- **How big is the damage to the gradient?** In the single row of Section 3 the runner-up's slope was $5.9 \times 10^{-10}$ unscaled and 0.18 scaled. Averages are milder, so the harm is concentrated in the rows that saturate.
- **Why $\sqrt{d_k}$ and not $d_k$?** Dividing by $d_k$ leaves a spread of 0.088 at $d_k = 128$ and makes the weights nearly uniform; only $\sqrt{d_k}$ gives variance 1.
- **Head width or model width?** The head width: the dot product runs over $d_k$ entries, and $\sqrt{d_{model}}$ would leave a spread of 0.177 at $d_k = 128$.
- **What does the full score matrix cost?** $n^2$ numbers per head: 128 MiB per head at 8,192 tokens in float16, 4 GiB for 32 heads.
- **Is the max-subtraction in the softmax redundant?** No: it prevents overflow (float16 overflows above about 11.09 in the exponent) and is separate from the scale.

## Glossary: terms in one line

- **scaled dot-product attention**: softmax of the query-key scores divided by the square root of the head width, then a weighted sum of the values.
- **saturation**: a softmax row so peaked that one weight is about 1 and its slopes are about 0.
- **head width ($d_k$)**: the length of a query or key vector inside one head.
- **softmax derivative**: $p_i(\delta_{ij} - p_j)$, small in every entry when the row is almost one-hot.
- **score matrix**: the $n \times n$ table of query-key dot products for one head.
- **numerical stability**: subtracting the row maximum before the exponential so that no exponent is positive.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - Section 3.2.1 gives the formula, the comparison with additive attention and the variance footnote.
- [FlashAttention: Fast and Memory-Efficient Exact Attention with IO-Awareness (Dao et al., 2022)](https://arxiv.org/abs/2205.14135) - why the full score matrix is avoided at long context.

---

## Next

Continue to **[07-attention-masks-and-causal-masking](../07-attention-masks-and-causal-masking/README.md)** to see how masks decide which scores the softmax is allowed to see.
