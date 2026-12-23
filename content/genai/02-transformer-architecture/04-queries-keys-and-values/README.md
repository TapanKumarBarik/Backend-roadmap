# Queries, Keys, and Values

> **Difficulty**: Intermediate | **Estimated Time**: 35m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Queries, Keys, and Values:**
> **$Q$ is what a position is looking for, $K$ is what it offers to be found by, and $V$ is what it hands over once found, and all three are separate learned projections of the same input.** If $X$ itself served as query and key, the score table $XX^T$ would be symmetric and each token's score against itself would be a squared length. Separate $W_Q$ and $W_K$ remove both limits, and $W_V$ lets what is retrieved differ from what is matched.

---

**The question this lesson answers.** Why does attention use three projections of the input instead of the input itself, and how big are they in real models? After it you can compute $Q$, $K$ and $V$ for a small input, show with numbers what goes wrong when queries and keys are the same, and read the shapes of the three matrices in a real model's files.

## 1. Visual Mental Models: Three Projections of One Input

Each position's vector $x_i$ (a row of $X$, with $d_{model}$ numbers) is multiplied by three learned matrices:

$$Q = X W_Q \in \mathbb{R}^{n \times d_k}, \qquad K = X W_K \in \mathbb{R}^{n \times d_k}, \qquad V = X W_V \in \mathbb{R}^{n \times d_v}$$

The queries and keys must have the same width $d_k$ so that they can be dotted; the values may have a different width $d_v$. (In the Transformer paper, $d_k = d_v = 64$ for each of the 8 heads.) The scores are $Q K^T$, an $n \times n$ table, and the output is the softmax of the scores, times $V$.

```mermaid
flowchart TD
    X["X: one row per position"] --> Q["Q = X W_Q: what each position looks for"]
    X --> K["K = X W_K: what each position offers"]
    X --> V["V = X W_V: what each position hands over"]
    Q --> S["Scores Q K^T, softmax, then weights times V"]
    K --> S
    V --> S
```

The matching (query against key) and the content that is passed on (the value) are separate questions, so they get separate matrices. A position can be easy to find for one reason and contribute something quite different once found.

**Why three and not one.** A single projection could in principle serve all three roles: compute $XW$ once and use it as query, key and value. The score of position $i$ for position $j$ would then be $(x_i W) \cdot (x_j W)$, which is symmetric, and the content passed on would have to be the same vector that was matched on. Using three matrices separates three questions that have no reason to share an answer: *what should I look for* (query), *how should I be findable* (key), and *what should I contribute* (value). A second picture, of how the three are used in sequence, makes the separation visible: the queries and keys meet only inside the score table, and the values meet the weights only afterwards.

```mermaid
flowchart TD
    X["X"] --> WQ["W_Q"]
    X --> WK["W_K"]
    X --> WV["W_V"]
    WQ --> S["Scores: queries meet keys here"]
    WK --> S
    S --> P["Weights P"]
    P --> Y["Output: weights meet values here"]
    WV --> Y
```

Because $W_Q$ and $W_K$ appear only through the score table, and $W_V$ only through the blend, a change to $W_V$ cannot change which positions attend to which. The lab of the next lesson changes only $W_V$ and watches $P$ stay fixed.

---

## 2. Why Not Use $X$ Directly? Queries and Keys That Are the Same

Suppose $Q = K = X$. The score table is $S = XX^T$, and two things follow:

- **It is symmetric**: $S_{ij} = x_i \cdot x_j = x_j \cdot x_i = S_{ji}$. Position $i$ can never score position $j$ differently from how $j$ scores $i$, so a relation that runs one way (a verb looks for its subject, but the subject does not need to look for the verb) cannot be expressed.
- **Its diagonal is a squared length**: $S_{ii} = x_i \cdot x_i = \|x_i\|^2$.

The Cauchy-Schwarz inequality says $|a \cdot b| \le \|a\| \, \|b\|$. Applied to a row of $S$, $S_{ij} \le \|x_i\| \|x_j\|$, which is at most $S_{ii} = \|x_i\|^2$ **only when** $\|x_j\| \le \|x_i\|$. So if all vectors have the same length, each token scores highest against itself (ties are possible). If they do not, there is no such guarantee: for $x_i = (1, 0)$ and $x_j = (5, 0)$ the self-score is 1 and the score against the longer vector is 5.

With separate projections, $S = (X W_Q)(X W_K)^T = X \,(W_Q W_K^T)\, X^T$. The matrix $W_Q W_K^T$ is in general not symmetric, so $S$ is not, and $S_{ii}$ is no longer a squared length. (If $W_Q = W_K = W$ then $S = (XW)(XW)^T$ is symmetric again, in the projected space.)

---

## 3. Worked Example: Same Input, Tied and Separate

> [!NOTE]
> **A constructed example.** The three token vectors and the three matrices are made up so the arithmetic is easy to follow. No trained model produced them. Every number below is printed by the program in Section 4.

Take three tokens with $d_{model} = 2$: $x_0 = [1, 0]$, $x_1 = [5, 0]$, $x_2 = [0, 2]$.

**Tied ($Q = K = X$).** The score table is

$$XX^T = \begin{bmatrix} 1 & 5 & 0 \\ 5 & 25 & 0 \\ 0 & 0 & 4 \end{bmatrix}$$

It is symmetric, and its diagonal $1, 25, 4$ is the squared lengths of the three vectors. Token 0 gives a score of 1 to itself and 5 to token 1, which has the same direction but is longer, so token 0's highest-scoring key is not itself. Scaled to length 1 (the same three directions), the self-score is the largest in each row (ties allowed, because tokens 0 and 1 point the same way).

**Separate.** Use $W_Q = \begin{bmatrix} 1 & 2 \\ 0 & 1 \end{bmatrix}$, $W_K = \begin{bmatrix} 1 & 0 \\ 1 & 1 \end{bmatrix}$ and $W_V = \begin{bmatrix} 2 & 0 \\ 0 & 1 \end{bmatrix}$:

$$Q = \begin{bmatrix} 1 & 2 \\ 5 & 10 \\ 0 & 2 \end{bmatrix}, \quad K = \begin{bmatrix} 1 & 0 \\ 5 & 0 \\ 2 & 2 \end{bmatrix}, \quad V = \begin{bmatrix} 2 & 0 \\ 10 & 0 \\ 0 & 2 \end{bmatrix}, \quad QK^T = \begin{bmatrix} 1 & 5 & 6 \\ 5 & 25 & 30 \\ 0 & 0 & 4 \end{bmatrix}$$

The table is no longer symmetric: token 0 scores token 2 at 6, while token 2 scores token 0 at 0. And token 0's score for itself, 1, is below its score for token 2, 6; the diagonal is no longer a squared length. So token 0 can look to token 2 without token 2 looking back, which is what the paper's three roles make possible.

---

## 4. Runnable Python Example: Tied and Separate Scores

The program uses only the standard library, so the Run button runs it in your browser. The output shown was produced by running it; the last two lines are the sizes of real models, taken from their files (see Going deeper).

```python
import math


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def transpose(a):
    return [list(r) for r in zip(*a)]


def show(name, m):
    print(name)
    for row in m:
        print("  " + "  ".join(f"{v:7.2f}" for v in row))


X = [[1.0, 0.0], [5.0, 0.0], [0.0, 2.0]]           # three made-up token vectors

# 1. No projections: Q = K = X
S = matmul(X, transpose(X))
show("scores with Q = K = X:", S)
print("symmetric:", all(S[i][j] == S[j][i] for i in range(3) for j in range(3)))
print("diagonal:", [S[i][i] for i in range(3)], "= squared lengths", [sum(v * v for v in r) for r in X])
print("best key for token 0:", max(range(3), key=lambda j: S[0][j]), "(token 0 itself is index 0)")

# 2. The same vectors scaled to length 1: now the diagonal wins every row
U = [[v / math.sqrt(sum(w * w for w in r)) for v in r] for r in X]
SU = matmul(U, transpose(U))
print("\nunit-length rows, self-score is the largest in its row (ties allowed):",
      all(SU[i][i] >= max(SU[i]) - 1e-12 for i in range(3)))

# 3. Separate projections
W_Q = [[1.0, 2.0], [0.0, 1.0]]
W_K = [[1.0, 0.0], [1.0, 1.0]]
W_V = [[2.0, 0.0], [0.0, 1.0]]
Q, K, V = matmul(X, W_Q), matmul(X, W_K), matmul(X, W_V)
show("\nQ = X W_Q:", Q)
show("K = X W_K:", K)
show("V = X W_V:", V)
S2 = matmul(Q, transpose(K))
show("scores Q K^T:", S2)
print("symmetric:", all(S2[i][j] == S2[j][i] for i in range(3) for j in range(3)))
print("token 0 scores token 2:", S2[0][2], " token 2 scores token 0:", S2[2][0])
print("token 0 scores itself:", S2[0][0], " and token 2:", S2[0][2])

# 4. Sizes of the three projections in two real models
print("\nLlama 3 8B per layer: W_Q 4096 x", 32 * 128, " W_K 4096 x", 8 * 128, " W_V 4096 x", 8 * 128,
      " -> fused output width", 32 * 128 + 8 * 128 + 8 * 128)
print("GPT-2 small per layer: one fused matrix 768 x", 3 * 768)
```

**Output:**

```text
scores with Q = K = X:
     1.00     5.00     0.00
     5.00    25.00     0.00
     0.00     0.00     4.00
symmetric: True
diagonal: [1.0, 25.0, 4.0] = squared lengths [1.0, 25.0, 4.0]
best key for token 0: 1 (token 0 itself is index 0)

unit-length rows, self-score is the largest in its row (ties allowed): True

Q = X W_Q:
     1.00     2.00
     5.00    10.00
     0.00     2.00
K = X W_K:
     1.00     0.00
     5.00     0.00
     2.00     2.00
V = X W_V:
     2.00     0.00
    10.00     0.00
     0.00     2.00
scores Q K^T:
     1.00     5.00     6.00
     5.00    25.00    30.00
     0.00     0.00     4.00
symmetric: False
token 0 scores token 2: 6.0  token 2 scores token 0: 0.0
token 0 scores itself: 1.0  and token 2: 6.0

Llama 3 8B per layer: W_Q 4096 x 4096  W_K 4096 x 1024  W_V 4096 x 1024  -> fused output width 6144
GPT-2 small per layer: one fused matrix 768 x 2304
```

**A second program: what the pair $W_Q, W_K$ really is, and how tying behaves.** The second program checks four statements of this lesson on random matrices, in standard-library Python (Run button): that the score table depends only on the product $M = W_Q W_K^T$ and that this product has rank at most $d_k$; how asymmetric $M$ is with separate matrices and with tied ones; the Reformer's observation about self-scores when queries are tied to unit-length keys; and the parameter and cache arithmetic of the original model and of key/value-head choices in Llama 3 8B.

```python
import math
import random

rng = random.Random(11)
rand = lambda r, c: [[rng.gauss(0, 1) for _ in range(c)] for _ in range(r)]
matmul = lambda a, b: [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]
transpose = lambda a: [list(r) for r in zip(*a)]
fro = lambda m: math.sqrt(sum(v * v for row in m for v in row))


def rank(m, tol=1e-9):
    m = [row[:] for row in m]
    r = 0
    for c in range(len(m[0])):
        piv = max(range(r, len(m)), key=lambda i: abs(m[i][c]), default=None)
        if piv is None or abs(m[piv][c]) < tol:
            continue
        m[r], m[piv] = m[piv], m[r]
        for i in range(r + 1, len(m)):
            f = m[i][c] / m[r][c]
            m[i] = [a - f * b for a, b in zip(m[i], m[r])]
        r += 1
        if r == len(m):
            break
    return r


# 1. Only the product M = W_Q W_K^T matters for the scores, and it has rank at most d_k
d_model, d_k = 8, 3
Wq, Wk = rand(d_model, d_k), rand(d_model, d_k)
M = matmul(Wq, transpose(Wk))
X = rand(5, d_model)
S1 = matmul(matmul(X, Wq), transpose(matmul(X, Wk)))
S2 = matmul(matmul(X, M), transpose(X))
print("X M X^T equals (X Wq)(X Wk)^T:", max(abs(a - b) for r1, r2 in zip(S1, S2) for a, b in zip(r1, r2)) < 1e-9)
print(f"M is {d_model} x {d_model} but its rank is {rank(M)} (d_k = {d_k})")

# 2. How asymmetric is M? Compare the symmetric and antisymmetric parts
sym = [[(M[i][j] + M[j][i]) / 2 for j in range(d_model)] for i in range(d_model)]
anti = [[(M[i][j] - M[j][i]) / 2 for j in range(d_model)] for i in range(d_model)]
print(f"separate Wq, Wk: antisymmetric part / symmetric part = {fro(anti) / fro(sym):.2f}")
Mt = matmul(Wq, transpose(Wq))                         # tied: W_Q = W_K
symT = [[(Mt[i][j] + Mt[j][i]) / 2 for j in range(d_model)] for i in range(d_model)]
antiT = [[(Mt[i][j] - Mt[j][i]) / 2 for j in range(d_model)] for i in range(d_model)]
print(f"tied Wq = Wk   : antisymmetric part / symmetric part = {fro(antiT) / fro(symT):.2f}")

# 3. Reformer-style tying: keys scaled to unit length, so a token's self-score is the largest in its row
trials, plain, unit = 2000, 0, 0
for _ in range(trials):
    q = rand(6, 8)
    k_unit = [[v / math.sqrt(sum(w * w for w in row)) for v in row] for row in q]
    sp = matmul(q, transpose(q))
    su = matmul(q, transpose(k_unit))
    plain += all(max(range(6), key=lambda j: sp[i][j]) == i for i in range(6))
    unit += all(su[i][i] >= max(su[i]) - 1e-12 for i in range(6))
print(f"\nK = Q: all 6 self-scores are their row's maximum in {plain / trials:.1%} of random cases")
print(f"K = Q / |Q|: the same in {unit / trials:.1%} of random cases")

# 4. Parameters of the attention matrices per layer in the original base model (8 heads, d_model 512, no biases)
h, dm, dk = 8, 512, 64
print(f"\nbase model: {h} heads x 3 x ({dm} x {dk}) = {h * 3 * dm * dk:,}; one head at full width: 3 x ({dm} x {dm}) = {3 * dm * dm:,}")
print(f"with the output matrix ({h * dk} x {dm} = {h * dk * dm:,}): {h * 3 * dm * dk + h * dk * dm:,} per layer")

# 5. Llama 3 8B variants: key/value heads and the cache per token (16-bit numbers, 32 layers, head width 128)
print(f"\n{'kv heads':>9} {'W_K + W_V numbers':>19} {'cache bytes per token':>23} {'GiB for 8,192 tokens':>22}")
for kv in (32, 8, 1):
    wkv = 2 * 4096 * kv * 128
    per_token = 2 * 32 * kv * 128 * 2
    print(f"{kv:>9} {wkv:>19,} {per_token:>23,} {per_token * 8192 / 2**30:>22.2f}")
```

**Output:**

```text
X M X^T equals (X Wq)(X Wk)^T: True
M is 8 x 8 but its rank is 3 (d_k = 3)
separate Wq, Wk: antisymmetric part / symmetric part = 0.90
tied Wq = Wk   : antisymmetric part / symmetric part = 0.00

K = Q: all 6 self-scores are their row's maximum in 73.2% of random cases
K = Q / |Q|: the same in 100.0% of random cases

base model: 8 heads x 3 x (512 x 64) = 786,432; one head at full width: 3 x (512 x 512) = 786,432
with the output matrix (512 x 512 = 262,144): 1,048,576 per layer

 kv heads   W_K + W_V numbers   cache bytes per token   GiB for 8,192 tokens
       32          33,554,432                 524,288                   4.00
        8           8,388,608                 131,072                   1.00
        1           1,048,576                  16,384                   0.12
```

Four things to read off. The score table is $X M X^T$ with $M = W_Q W_K^T$ ($8 \times 8$ here), and since $M$ is a product through $d_k = 3$ numbers its rank is 3: a head can only compare positions along $d_k$ directions, however wide $d_{model}$ is. Splitting $M$ into a symmetric and an antisymmetric part, separate matrices give an antisymmetric part 0.90 times the size of the symmetric one, while tied matrices give 0.00, exactly symmetric. With $K = Q$ unscaled, a token's self-score was the row maximum for all 6 tokens in only 73.2% of random cases; with the Reformer's $K = Q / \|Q\|$ it is 100.0%, because $q_i \cdot k_j = \|q_i\| \cos\theta \le \|q_i\| = q_i \cdot k_i$. That is the Reformer's reason for masking the diagonal, made exact. And the original base model spends $8 \times 3 \times 512 \times 64 = 786{,}432$ numbers on its projections, the same as one head of full width, which is the paper's remark that "the total computational cost is similar to that of single-head attention with full dimensionality"; with the output matrix the attention layer holds 1,048,576. In the last table, 32, 8 and 1 key/value heads give 33,554,432, 8,388,608 and 1,048,576 numbers in $W_K$ and $W_V$ and 524,288, 131,072 and 16,384 bytes of cache per token, which for 8,192 tokens is 4.00, 1.00 and 0.12 GiB per sequence.

---

---

## 5. In Practice: Tying Q and K on Purpose (the Reformer)

Sharing one projection for queries and keys does not break a model, and at least one published architecture does it deliberately. The Reformer (Kitaev, Kaiser and Levskaya, 2020, [arXiv:2001.04451](https://arxiv.org/abs/2001.04451)) uses a "shared-QK Transformer" for its locality-sensitive-hashing attention: one linear layer produces both queries and keys, with a separate one for $V$. The paper reports two things that matter here:

1. **The self-score problem is real, and it is handled with a mask.** The paper says that a query's dot product with itself "will almost always be greater than the dot product of a query vector with a vector at another position", so it forbids a token from attending to itself, "except in situations where a token has no other valid attention targets (e.g. the first token in a sequence)".
2. **Sharing did not cost quality in its experiments.** On enwik8 and imagenet64 (Figure 3, left), "a shared query-key space does not perform worse than regular attention"; on enwik8 it appeared to train slightly faster.

So the honest summary is narrower than "never share $W_Q$ and $W_K$": tying removes the asymmetry and gives the self-score an advantage that has to be dealt with, in exchange for fewer parameters and the possibility of hashing queries and keys together. In the two models whose files were opened for this lesson the query and key weights are not shared: Llama 3 stores `q_proj` and `k_proj` as separate tensors, and GPT-2's stored matrix has room for three different 768-wide projections.

## 6. Practical CLI Workflows

The claims about asymmetry can be checked on a real trained model, because GPT-2's attention weights are in a public file. The script below reads the first layer's attention input matrix `h.0.attn.c_attn.weight` (shape $768 \times 2304$, about 7 MB, fetched with one range request) and treats its first two 768-wide blocks as the query and key projections, and head 0 as the first 64 columns of each. This follows the usual layout of GPT-2's code (query, key and value blocks side by side), which this lesson did not open; the measurement itself is about the first two blocks whatever they are called. For 20,000 random pairs of rows it computes entries of $M = W_a W_b^T$ and of its transpose and compares the antisymmetric and symmetric parts. It needs network access, so it is a plain code block.

```python
import json
import math
import random
import struct
import urllib.request

url = "https://huggingface.co/openai-community/gpt2/resolve/main/model.safetensors"
def get(a, b):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"Range": f"bytes={a}-{b}"})).read()

n = struct.unpack("<Q", get(0, 7))[0]
header = json.loads(get(8, 7 + n))
lo, hi = header["h.0.attn.c_attn.weight"]["data_offsets"]
w = struct.unpack(f"<{(hi - lo) // 4}f", get(8 + n + lo, 8 + n + hi - 1))      # shape [768, 2304], row-major
cols = 2304
head = lambda block, h, i: w[i * cols + block * 768 + h * 64: i * cols + block * 768 + h * 64 + 64]   # 64 numbers

dot = lambda a, b: sum(x * y for x, y in zip(a, b))
rng = random.Random(0)
pairs = [(rng.randrange(768), rng.randrange(768)) for _ in range(20000)]
for label, other in (("first block against the second block (head 0)", 1), ("first block against itself", 0)):
    sym2 = anti2 = 0.0
    for i, j in pairs:
        a = dot(head(0, 0, i), head(other, 0, j))                # M[i][j] = row i of the first block . row j of the other block
        b = dot(head(0, 0, j), head(other, 0, i))                # M[j][i]
        sym2 += ((a + b) / 2) ** 2
        anti2 += ((a - b) / 2) ** 2
    print(f"{label}: antisymmetric / symmetric part = {math.sqrt(anti2 / sym2):.2f}")
norm = lambda block: math.sqrt(sum(w[i * cols + block * 768 + c] ** 2 for i in range(0, 768, 8) for c in range(768)))
print("size of each 768-wide block (every 8th row):", [round(norm(b), 1) for b in range(3)])
```

```text
first block against the second block (head 0): antisymmetric / symmetric part = 0.98
first block against itself: antisymmetric / symmetric part = 0.00
size of each 768-wide block (every 8th row): [64.3, 65.9, 16.0]
```

The first line says that for trained GPT-2 weights the product of the first two blocks is far from symmetric: its antisymmetric part is 0.98 times the size of its symmetric part, so the score "token $i$ looks at token $j$" and the score "token $j$ looks at token $i$" really are different learned quantities. The second line is the control: a block against itself is exactly symmetric (0.00), which is what tying would give. The third line shows that the first two blocks have about the same size (64.3 and 65.9) while the third is smaller (16.0), consistent with a third matrix having a different role, though three sizes alone do not prove it.

The same file-reading habit tells you the head layout of a model from its config:

```bash
python -c "
import json, urllib.request
c = json.load(urllib.request.urlopen('https://huggingface.co/NousResearch/Meta-Llama-3-8B/resolve/main/config.json'))
head = c['hidden_size'] // c['num_attention_heads']
print('head width', head, '| query width', c['num_attention_heads'] * head, '| key/value width', c['num_key_value_heads'] * head)
"
```

```text
head width 128 | query width 4096 | key/value width 1024
```

---

---

## Going deeper: the three matrices in real models

The shapes below are from the models' own files and configs.

| Model | Query | Key | Value | Source |
| :--- | :--- | :--- | :--- | :--- |
| Llama 3 8B | $4096 \times 4096$ (32 heads of 128) | $4096 \times 1024$ (8 heads of 128) | $4096 \times 1024$ | `config.json` of `NousResearch/Meta-Llama-3-8B`; the weight index lists `q_proj`, `k_proj`, `v_proj` as separate tensors |
| GPT-2 small | one stored matrix of $768 \times 2304$ for all three, which is $3 \times 768$ | | | the tensor `h.0.attn.c_attn.weight` in the file of `openai-community/gpt2` |

- **Not every model keeps $K$ and $V$ as wide as $Q$.** Llama 3 8B has 32 query heads and 8 key/value heads, so $W_K$ and $W_V$ each hold a quarter as many numbers as $W_Q$: 4,194,304 against 16,777,216. Several query heads share one key/value head (grouped-query attention). Foundations lesson 06 prices the effect on the key-value cache.
- **One matrix or three.** GPT-2 stores its three projections as one $768 \times 2304$ matrix and cuts the result into three; Llama 3 stores them separately. They compute the same thing: stacking the three matrices side by side and multiplying once gives the three products side by side. For Llama 3 8B the stacked width is $4096 + 1024 + 1024 = 6144$. This lesson does not claim a speed difference, because none was measured.
- **Check your own model.** If you modify attention, measure rather than assume: for each layer, compute the average attention weight that each token puts on itself, $\frac{1}{n}\sum_i P_{ii}$, and compare it with a baseline trained the same way. There is no universal threshold, since some heads of healthy models do put most of their weight on the current token.

---

## Hands-on lab: tie, untie, and read the shapes

**Goal.** By the end you will have reproduced the tied and separate score tables, tied the two projections again and seen the symmetry return, checked the rank of $W_Q W_K^T$, and read the shapes of a real model's attention matrices.

**Setup.** Python 3, standard library only for steps 1 to 3 (Run button); step 4 needs network access. Programs: the two of Section 4 and `gpt2_qk.py` of Section 6.

### Step 1: Run the program and break the symmetry yourself

Run the first program: the output should match the one printed above exactly. Then change `W_K` to another $2 \times 2$ matrix and find one pair $(i, j)$ for which `S2[i][j]` and `S2[j][i]` differ. For example, with $W_K = [[1, 1], [0, 1]]$ and the other matrices unchanged:

```python
X = [[1.0, 0.0], [5.0, 0.0], [0.0, 2.0]]
Wq, Wk = [[1.0, 2.0], [0.0, 1.0]], [[1.0, 1.0], [0.0, 1.0]]
mm = lambda a, b: [[sum(x * y for x, y in zip(r, c)) for c in zip(*b)] for r in a]
S = mm(mm(X, Wq), [list(r) for r in zip(*mm(X, Wk))])
print(S)
print("S[0][2] =", S[0][2], " S[2][0] =", S[2][0])
```

```text
[[3.0, 15.0, 4.0], [15.0, 75.0, 20.0], [2.0, 10.0, 4.0]]
S[0][2] = 4.0  S[2][0] = 2.0
```

### Step 2: Tie them

Set `W_K = W_Q` in the lesson's program and run it. The table becomes symmetric again, with the squared lengths of the rows of $Q$ on the diagonal (see the answer to the prediction below).

### Step 3: Rank

In the second program change `d_k = 3` to 5 and run it. The rank of $M$ follows $d_k$ (it prints 5), still below $d_{model} = 8$. Then set `d_k = 8`: $M$ can have full rank 8.

```python
import random
rng = random.Random(0)
# rank of a product W_Q W_K^T with d_model = 8: bounded by d_k
def rank(m, tol=1e-9):
    m = [r[:] for r in m]; rk = 0
    for c in range(len(m[0])):
        piv = max(range(rk, len(m)), key=lambda i: abs(m[i][c]))
        if abs(m[piv][c]) < tol: continue
        m[rk], m[piv] = m[piv], m[rk]
        for i in range(rk + 1, len(m)):
            f = m[i][c] / m[rk][c]; m[i] = [a - f * b for a, b in zip(m[i], m[rk])]
        rk += 1
        if rk == len(m): break
    return rk
for dk in (2, 5, 8):
    Wq = [[rng.gauss(0, 1) for _ in range(dk)] for _ in range(8)]
    Wk = [[rng.gauss(0, 1) for _ in range(dk)] for _ in range(8)]
    M = [[sum(a * b for a, b in zip(Wq[i], Wk[j])) for j in range(8)] for i in range(8)]
    print(dk, rank(M))
```

```text
2 2
5 5
8 8
```

### Step 4: Read a real file

Run `gpt2_qk.py` of Section 6 and check that the first line is near 1 and the control near 0. Then change `h.0.` in the tensor name to `h.5.` and see whether the asymmetry of layer 5 is smaller or larger than that of layer 0. (It is 0.84 for layer 5, against 0.98 for layer 0: smaller, and still far from symmetric.) Run the `python -c` one-liner of Section 6 on another Llama-style repository and work out its head, query and key/value widths.

### Change one thing and predict

In step 2, with $W_K = W_Q$, **before you run it**, predict the score table $S_2$ and whether it is symmetric.

<details>
<summary>Answer</summary>

$Q = K = X W_Q$ = rows $[1, 2]$, $[5, 10]$, $[0, 2]$, and the table is

```text
[[  5,  25,   4],
 [ 25, 125,  20],
 [  4,  20,   4]]
```

It is symmetric again (token 0 scores token 1 at 25 and token 1 scores token 0 at 25), and its diagonal $5, 125, 4$ is the squared lengths of the rows of $Q$. Tying the two projections gives back the symmetry, in the projected space.
</details>

### Stretch

Find $W_Q$ and $W_K$ (both $2 \times 2$) such that, for the same $X$, token 0's highest-scoring key is itself and token 1's highest-scoring key is token 0. Is it possible when the matrices are tied? No solution is given.

### What you should have noticed

The three roles are three different matrices applied to the same vectors. With one matrix for queries and keys the score table is forced to be symmetric, which separate matrices avoid, and a trained model's file shows the separation is used (0.98 asymmetry in GPT-2's first layer). The pair $(W_Q, W_K)$ acts only through the product $W_Q W_K^T$, whose rank is at most $d_k$. Real models differ in how many numbers they give each role, and the shapes in the files show it.

---

## 7. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run for each. None is an incident report.

<details>
<summary><b>Checkpoint 1: "Loading a Llama-style checkpoint fails with a shape mismatch on k_proj and v_proj."</b></summary>

**What to check.** Whether the code assumes that keys and values are as wide as queries. In a model with grouped-query attention they are not: Llama 3 8B has `num_attention_heads` 32 and `num_key_value_heads` 8 with head width 128, so $W_Q$ is $4096 \times 4096$ and $W_K$, $W_V$ are $4096 \times 1024$. Code written for 32 key/value heads would expect $4096 \times 4096$ for all three and fail on the first `k_proj`. **The check:** print the widths from the config as in Section 6 (query = heads x head width, key/value = key/value heads x head width), compare them with the tensor shapes in the weight index or header, and make the loader read the key/value head count rather than assuming it equals the head count.
</details>

<details>
<summary><b>Checkpoint 2: "After we tied the query and key projection to save parameters, tokens attend mostly to themselves."</b></summary>

**What to check.** The self-weight against a baseline. With tied, unnormalised projections a token's self-score is a squared length, and in the second program it was the largest in all 6 rows only 73.2% of the time for random vectors, but with unit-length keys exactly 100.0%. The Reformer's answer is to mask the diagonal, except for a token with no other target. **The check:** compute the mean of $P_{ii}$ per layer and per head on real inputs for the tied model and for an untied baseline trained the same way; if the tied model's diagonal weight is much higher, mask the diagonal or untie. There is no universal threshold, since some heads of healthy models attend mostly to the current token.
</details>

<details>
<summary><b>Checkpoint 3: "We moved from 32 to 8 key/value heads. What do we save, and what could break?"</b></summary>

**What to check.** The arithmetic and the quality. By the table of the second program, $W_K$ and $W_V$ shrink from 33,554,432 to 8,388,608 numbers per layer, and the cache per token from 524,288 to 131,072 bytes (4.00 to 1.00 GiB for 8,192 tokens, per sequence, in 16-bit numbers). What the arithmetic cannot say is whether quality survives; that is an experiment on your data. **The check:** train or convert, then compare perplexity or the task metric against the 32-head model on a held-out set, and measure cache memory at your real context length. The Ainslie et al. paper on grouped-query attention is the place to read how that comparison was made for converted checkpoints; this lesson did not open it, so it makes no claim about their result.
</details>

---

## Key takeaways

- **What are Q, K and V?** Three learned projections of the same input: $Q = XW_Q$ is what each position looks for, $K = XW_K$ what it offers to be found by, and $V = XW_V$ what it hands over.
- **Which widths must match?** Queries and keys share $d_k$ so they can be dotted; the values may have a different $d_v$ (both are 64 per head in the original paper).
- **What goes wrong if queries and keys are both X?** The score table $XX^T$ is symmetric and its diagonal is the squared lengths (1, 25, 4 in the lab), so token 0 scored itself 1 and a longer parallel token 5.
- **What do separate matrices change?** The table is no longer symmetric: in the lab token 0 scored token 2 at 6 while token 2 scored token 0 at 0.
- **Is sharing Q and K always wrong?** No: the Reformer shares them, masks a token's attention to itself, and reports no loss in quality on enwik8 and imagenet64.
- **Are the three matrices the same size in real models?** Not always: Llama 3 8B has $W_Q$ of 4096 by 4096 and $W_K$, $W_V$ of 4096 by 1024 each.

## Glossary: terms in one line

- **query**: the vector a position uses to look for relevant positions.
- **key**: the vector a position offers to be matched against queries.
- **value**: the vector a position contributes to the output when attended to.
- **head width**: $d_k$, the length of a query or key vector in one head.
- **shared-QK attention**: using one projection for both queries and keys, as the Reformer does.
- **grouped-query attention**: several query heads sharing one key/value head, so $W_K$ and $W_V$ are narrower than $W_Q$.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - Section 3.2: queries, keys and values, the projections $W^Q$, $W^K$, $W^V$ and $d_k = d_v = 64$.
- [Reformer: The Efficient Transformer (Kitaev, Kaiser and Levskaya, 2020)](https://arxiv.org/abs/2001.04451) - shared-QK attention, the masking of self-attention, and the experiment on its effect (Section 5, Figure 3).
- [NousResearch/Meta-Llama-3-8B](https://huggingface.co/NousResearch/Meta-Llama-3-8B) - a public mirror of the Llama 3 8B config and weight index.
- [openai-community/gpt2](https://huggingface.co/openai-community/gpt2) - the GPT-2 small weights file, with the shapes of its attention tensors.

---

## Next

Continue to **[05-self-attention-step-by-step-by-hand](../05-self-attention-step-by-step-by-hand/README.md)** to compute a complete self-attention layer, from $X$ to the output, with every number written out.
