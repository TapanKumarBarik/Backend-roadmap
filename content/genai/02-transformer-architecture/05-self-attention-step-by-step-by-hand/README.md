# Self-Attention Step by Step, By Hand

> **Difficulty**: Intermediate | **Estimated Time**: 40m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Self-Attention Execution:**
> **One attention head is four steps on three small matrices: score, scale, normalise, blend.** Compute the table of scores $Q K^T$, divide it by $\sqrt{d_k}$, apply the softmax along each row so that every row sums to 1, and multiply by $V$. Each row of the result is a weighted average of the value vectors, and there is one row per input position.

---

**The question this lesson answers.** Can you compute one self-attention head from $X$ to the output with a pencil, and what does each step guarantee? After it you can fill in the five tables of a small example, check them against the program, and say what happens when a step is done wrongly.

## 1. Visual Mental Models: The Four Steps

```mermaid
flowchart TD
    X["X: 3 tokens x 3 numbers"] --> P0["Step 0: Q, K, V by three matrix products"]
    P0 --> P1["Step 1: scores S = Q K^T, a 3 x 3 table"]
    P1 --> P2["Step 2: scale, S / sqrt(d_k)"]
    P2 --> P3["Step 3: softmax on each row, P"]
    P3 --> P4["Step 4: blend, Y = P V"]
```

The shapes: $X$ is $n \times d_{model}$; $Q$ and $K$ are $n \times d_k$ and $V$ is $n \times d_v$; $S$ and $P$ are $n \times n$; $Y$ is $n \times d_v$. The paper's formula, in one line, is $\operatorname{softmax}(QK^T / \sqrt{d_k})\,V$.

**Rows and columns of the score table.** The one choice in these four steps that is easy to get wrong is the direction of the softmax. In the $n \times n$ table $S$, row $i$ holds the scores of *query* $i$ against every key, so the weights that decide token $i$'s output must be a distribution along that row. A column holds the scores of every query against *key* $j$, and normalising along it asks a different question ("how is key $j$'s attention shared out between the queries?") that the output of a token does not use. The second diagram marks the axes:

```mermaid
flowchart TD
    S["Score table S: row i = query i, column j = key j"] --> R["Softmax along each row: weights of query i over all keys, sums to 1"]
    S --> C["Softmax down each column: wrong axis, columns sum to 1 and rows do not"]
    R --> Y["Y = P V uses the rows of P"]
    C --> B["Same shapes, finite numbers, wrong outputs"]
```

Everything that follows can be done with a pencil, which is the point of the lesson: no step uses more than a dot product, an exponential or a sum.

---

## 2. Worked Example: Three Tokens, $d_k = 2$

> [!NOTE]
> **A constructed example.** The input and the three matrices are small whole numbers chosen so that the arithmetic can be followed by hand. They are not weights of a trained model and the "tokens" carry no meaning. Every number below is printed by the program in Section 3.

$$X = \begin{bmatrix} 1 & 0 & 1 \\ 0 & 2 & 0 \\ 1 & 1 & 1 \end{bmatrix}, \quad W_Q = \begin{bmatrix} 1 & 0 \\ 0 & 1 \\ 1 & 1 \end{bmatrix}, \quad W_K = \begin{bmatrix} 0 & 1 \\ 1 & 0 \\ 1 & 1 \end{bmatrix}, \quad W_V = \begin{bmatrix} 1 & 1 \\ 0 & 2 \\ 1 & 0 \end{bmatrix}$$

**Step 0: project.** Row 0 of $X$ times $W_Q$ is $[1, 0, 1] \cdot$ columns of $W_Q$: $1 \cdot 1 + 0 \cdot 0 + 1 \cdot 1 = 2$ and $1 \cdot 0 + 0 \cdot 1 + 1 \cdot 1 = 1$, so $q_0 = [2, 1]$. The three products:

$$Q = \begin{bmatrix} 2 & 1 \\ 0 & 2 \\ 2 & 2 \end{bmatrix}, \quad K = \begin{bmatrix} 1 & 2 \\ 2 & 0 \\ 2 & 2 \end{bmatrix}, \quad V = \begin{bmatrix} 2 & 1 \\ 0 & 4 \\ 2 & 3 \end{bmatrix}$$

**Step 1: score.** $S_{ij} = q_i \cdot k_j$. For example $S_{0,2} = [2, 1] \cdot [2, 2] = 6$.

$$S = Q K^T = \begin{bmatrix} 4 & 4 & 6 \\ 4 & 0 & 4 \\ 6 & 4 & 8 \end{bmatrix}$$

This table happens to be symmetric: $W_K$ was chosen so that $K$ is $Q$ with its two columns swapped. With generic matrices it would not be, as Lesson 04 showed.

**Step 2: scale.** $d_k = 2$, so divide every entry by $\sqrt{2} = 1.4142$:

$$S' = \begin{bmatrix} 2.8284 & 2.8284 & 4.2426 \\ 2.8284 & 0 & 2.8284 \\ 4.2426 & 2.8284 & 5.6569 \end{bmatrix}$$

**Step 3: softmax each row.** Row 0 is $[2.8284, 2.8284, 4.2426]$. Subtract the row maximum (4.2426) before exponentiating, which does not change the result and avoids huge numbers: the exponents are $e^{-1.4142} = 0.2431$, $0.2431$ and $e^{0} = 1$. They sum to $1.4862$, so the weights are $0.2431 / 1.4862 = 0.1636$, $0.1636$ and $1 / 1.4862 = 0.6728$.

$$P = \begin{bmatrix} 0.1636 & 0.1636 & 0.6728 \\ 0.4856 & 0.0287 & 0.4856 \\ 0.1867 & 0.0454 & 0.7679 \end{bmatrix}$$

Every row sums to 1. Token 0 puts 67.3% of its weight on token 2, whose key it matches best (score 6), and 16.4% on each of the others.

**Step 4: blend.** The output of token 0 is the weighted sum of the three value rows:

$$y_0 = 0.1636 \cdot [2, 1] + 0.1636 \cdot [0, 4] + 0.6728 \cdot [2, 3] = [1.6728, \; 2.8364]$$

$$Y = P V = \begin{bmatrix} 1.6728 & 2.8364 \\ 1.9426 & 2.0574 \\ 1.9092 & 2.6720 \end{bmatrix}$$

Each output row lies between the value rows it blends: the first slot of $y_0$ is between 0 and 2, the second between 1 and 4.

---

## 3. Runnable Python Example: The Whole Head, and Two Checks

The program uses only the standard library, so the Run button runs it in your browser. It prints every matrix above, then runs two checks. The output was produced by running it.

```python
import math

X = [[1.0, 0.0, 1.0],      # token 0
     [0.0, 2.0, 0.0],      # token 1
     [1.0, 1.0, 1.0]]      # token 2
W_Q = [[1, 0], [0, 1], [1, 1]]
W_K = [[0, 1], [1, 0], [1, 1]]
W_V = [[1, 1], [0, 2], [1, 0]]


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def transpose(a):
    return [list(r) for r in zip(*a)]


def softmax_rows(m):
    out = []
    for row in m:
        top = max(row)
        e = [math.exp(v - top) for v in row]
        s = sum(e)
        out.append([v / s for v in e])
    return out


def show(name, m, digits=4):
    print(name)
    for row in m:
        print("  " + "  ".join(f"{v:{digits + 4}.{digits}f}" for v in row))


d_k = len(W_Q[0])
Q, K, V = matmul(X, W_Q), matmul(X, W_K), matmul(X, W_V)
show("Q = X W_Q", Q, 0)
show("K = X W_K", K, 0)
show("V = X W_V", V, 0)

S = matmul(Q, transpose(K))
show("\nStep 1  S = Q K^T", S, 0)
Ss = [[v / math.sqrt(d_k) for v in row] for row in S]
show(f"Step 2  S / sqrt({d_k}) (sqrt = {math.sqrt(d_k):.4f})", Ss)
P = softmax_rows(Ss)
show("Step 3  P = softmax of each row", P)
print("  row sums:", [round(sum(r), 6) for r in P])
Y = matmul(P, V)
show("Step 4  Y = P V", Y)

# Reorder the tokens: the outputs reorder the same way (nothing here knows the order)
order = [2, 0, 1]
Xr = [X[i] for i in order]
Qr, Kr, Vr = matmul(Xr, W_Q), matmul(Xr, W_K), matmul(Xr, W_V)
Yr = matmul(softmax_rows([[v / math.sqrt(d_k) for v in row] for row in matmul(Qr, transpose(Kr))]), Vr)
print("\nreordered tokens 2,0,1 -> outputs are the old rows 2,0,1:",
      all(abs(Yr[r][c] - Y[order[r]][c]) < 1e-12 for r in range(3) for c in range(2)))

# The classic bug: softmax down the columns instead of along the rows
Pc = transpose(softmax_rows(transpose(Ss)))
show("\nsoftmax over the wrong axis (columns sum to 1):", Pc)
print("  row sums:", [round(sum(r), 4) for r in Pc])
print("  output row 0 with the right axis:", [round(v, 4) for v in Y[0]],
      " with the wrong axis:", [round(v, 4) for v in matmul(Pc, V)[0]])
```

**Output:**

```text
Q = X W_Q
     2     1
     0     2
     2     2
K = X W_K
     1     2
     2     0
     2     2
V = X W_V
     2     1
     0     4
     2     3

Step 1  S = Q K^T
     4     4     6
     4     0     4
     6     4     8
Step 2  S / sqrt(2) (sqrt = 1.4142)
    2.8284    2.8284    4.2426
    2.8284    0.0000    2.8284
    4.2426    2.8284    5.6569
Step 3  P = softmax of each row
    0.1636    0.1636    0.6728
    0.4856    0.0287    0.4856
    0.1867    0.0454    0.7679
  row sums: [1.0, 1.0, 1.0]
Step 4  Y = P V
    1.6728    2.8364
    1.9426    2.0574
    1.9092    2.6720

reordered tokens 2,0,1 -> outputs are the old rows 2,0,1: True

softmax over the wrong axis (columns sum to 1):
    0.1636    0.4856    0.1867
    0.1636    0.0287    0.0454
    0.6728    0.4856    0.7679
  row sums: [0.8359, 0.2377, 1.9264]
  output row 0 with the right axis: [1.6728, 2.8364]  with the wrong axis: [0.7005, 2.6663]
```

**Check 1: reordering the tokens.** Feeding the rows in the order 2, 0, 1 gives the output rows 2, 0, 1 of $Y$, nothing more (the program prints `True`). This is the equivariance of Lesson 03: the layer has no idea which token came first, and that is why positional information is added elsewhere.

**Check 2: the wrong axis.** If the softmax is taken down the columns of $S'$ instead of along the rows, the columns sum to 1 but the rows no longer do: the row sums become 0.8359, 0.2377 and 1.9264. The weights for token 0 are then $[0.1636, 0.4856, 0.1867]$ instead of $[0.1636, 0.1636, 0.6728]$, and its output becomes $[0.7005, 2.6663]$ instead of $[1.6728, 2.8364]$. Nothing crashes: the shapes are the same and the numbers are finite, which is what makes this a bug that has to be caught by checking that rows sum to 1.

**A second program: two heads, an operation count, overflow and a fully masked row.** The first program computed one head. The second joins two heads and projects them back to the model width (so that all of the pieces of Section 1 fit together in one picture), counts the multiply-adds of that layer by instrumenting the matrix product, compares the count with a formula, and runs two failure cases that real code meets: a naive softmax on large scores, and a row in which every position is masked. It uses only the standard library (Run button).

```python
import math

ops = {"mult-adds": 0}


def matmul(a, b):
    ops["mult-adds"] += len(a) * len(b[0]) * len(b)          # rows of a, columns of b, shared length
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def transpose(a):
    return [list(r) for r in zip(*a)]


def softmax_rows(m, stable=True):
    out = []
    for row in m:
        top = max(row) if stable else 0.0
        e = [math.exp(v - top) for v in row]
        s = sum(e)
        out.append([v / s for v in e])
    return out


def head(X, Wq, Wk, Wv):
    Q, K, V = matmul(X, Wq), matmul(X, Wk), matmul(X, Wv)
    d = len(Q[0])
    S = [[v / math.sqrt(d) for v in row] for row in matmul(Q, transpose(K))]
    return matmul(softmax_rows(S), V)


# 1. Two heads of width 2 on a 3-token input of width 4, joined and projected back to width 4
X = [[1, 0, 1, 0], [0, 2, 0, 1], [1, 1, 1, 1]]
heads = [
    ([[1, 0], [0, 1], [1, 0], [0, 1]], [[0, 1], [1, 0], [0, 1], [1, 0]], [[1, 0], [0, 1], [0, 1], [1, 0]]),
    ([[1, 1], [0, 1], [1, 0], [0, 0]], [[1, 0], [0, 0], [1, 1], [0, 1]], [[0, 1], [1, 0], [1, 1], [0, 0]]),
]
Wo = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]
ops["mult-adds"] = 0
outs = [head(X, *h) for h in heads]
print("shape of each head's output:", len(outs[0]), "x", len(outs[0][0]))
joined = [a + b for a, b in zip(*outs)]
print("joined heads:", len(joined), "x", len(joined[0]))
Y = matmul(joined, Wo)
print("after W_O:   ", len(Y), "x", len(Y[0]), "(the width of X, so it can be added to X)")
for row in Y:
    print("  ", [round(v, 4) for v in row])
print("multiply-adds counted:", ops["mult-adds"])

# 2. The same count from a formula: projections 3 n d_model d_k, scores n^2 d_k, blend n^2 d_v, per head
n, dm, dk, dv, h = 3, 4, 2, 2, 2
per_head = 3 * n * dm * dk + n * n * dk + n * n * dv
print("formula per head:", per_head, " two heads:", h * per_head, " plus W_O:", n * h * dv * dm, " total:", h * per_head + n * h * dv * dm)

# 3. Overflow: raw scores of 1000 and the two ways to compute the softmax
row = [[1000.0, 999.0, 0.0]]
try:
    softmax_rows(row, stable=False)
except OverflowError as err:
    print("\nnaive softmax of [1000, 999, 0]: OverflowError:", err)
print("stable softmax of [1000, 999, 0]:", [round(v, 4) for v in softmax_rows(row)[0]])

# 4. A row where every position is masked
masked = [[-math.inf, -math.inf, -math.inf]]
print("softmax of a fully masked row:", softmax_rows(masked)[0])
```

**Output:**

```text
shape of each head's output: 3 x 2
joined heads: 3 x 4
after W_O:    3 x 4 (the width of X, so it can be added to X)
   [1.1933, 1.9886, 1.6761, 1.9617]
   [1.4964, 1.5036, 1.8364, 1.6728]
   [1.7679, 1.9546, 1.8067, 1.9771]
multiply-adds counted: 264
formula per head: 108  two heads: 216  plus W_O: 48  total: 264

naive softmax of [1000, 999, 0]: OverflowError: math range error
stable softmax of [1000, 999, 0]: [0.7311, 0.2689, 0.0]
softmax of a fully masked row: [nan, nan, nan]
```

Four things to read off. The shapes: each head returns $3 \times 2$, joining the two gives $3 \times 4$, and $W_O$ (here the identity, so the numbers are easy to read) gives $3 \times 4$ again, the width of $X$, so the result can be added to $X$ (Lesson 13). The count: the layer did 264 multiply-adds, and the formula matches. Per head it is $3 n d_{model} d_k$ for the three projections, $n^2 d_k$ for the scores and $n^2 d_v$ for the blend, here $72 + 18 + 18 = 108$; two heads give 216, plus $n \cdot h d_v \cdot d_{model} = 48$ for $W_O$, total 264. The overflow: `exp(1000)` does not fit a 64-bit float, so the naive softmax of $[1000, 999, 0]$ raises `OverflowError`; subtracting the row maximum gives $[0.7311, 0.2689, 0.0]$ with no change to the answer. And a row of all $-\infty$ gives `nan`: the maximum is $-\infty$, $-\infty - (-\infty)$ is not a number, and the whole row of weights is `nan` instead of an error.

---

## 5. Practical CLI Workflows

Two kinds of check are worth having in a notebook of one-liners: an independent implementation to compare against, and the shapes a real model's layer will have. First, the same example in NumPy. It needs the `numpy` package, so it is a plain code block, not for the Run button:

```python
import math

import numpy as np

X = np.array([[1.0, 0.0, 1.0], [0.0, 2.0, 0.0], [1.0, 1.0, 1.0]])
Wq = np.array([[1, 0], [0, 1], [1, 1]], dtype=float)
Wk = np.array([[0, 1], [1, 0], [1, 1]], dtype=float)
Wv = np.array([[1, 1], [0, 2], [1, 0]], dtype=float)

Q, K, V = X @ Wq, X @ Wk, X @ Wv
S = Q @ K.T / math.sqrt(Q.shape[1])
P = np.exp(S - S.max(axis=1, keepdims=True))
P /= P.sum(axis=1, keepdims=True)
Y = P @ V
print("numpy", np.__version__)
print("P rows sum to 1:", np.allclose(P.sum(axis=1), 1.0))
print(np.round(Y, 4))

# the wrong axis
Pw = np.exp(S - S.max(axis=0, keepdims=True))
Pw /= Pw.sum(axis=0, keepdims=True)
print("wrong axis, row sums:", np.round(Pw.sum(axis=1), 4))
```

```text
numpy 2.4.6
P rows sum to 1: True
[[1.6728 2.8364]
 [1.9426 2.0574]
 [1.9092 2.672 ]]
wrong axis, row sums: [0.8359 0.2377 1.9264]
```

The NumPy result agrees with the program's $Y$ (rows $[1.6728, 2.8364]$, $[1.9426, 2.0574]$, $[1.9092, 2.672]$), and the wrong axis gives the row sums 0.8359, 0.2377 and 1.9264 again. Reproducing a result in a second implementation, written differently, is the cheapest test there is that the first is right.

Second, a small script that reads a public `config.json` and prints the shapes of every step for a chosen number of tokens, so that a shape in your own code can be compared with what the model expects (network access needed, so also a plain block):

```python
import json
import sys
import urllib.request

# usage: python attn_shapes.py REPO N   (shapes of one attention layer for N tokens, from a public config.json)
repo, n = sys.argv[1], int(sys.argv[2])
c = json.load(urllib.request.urlopen(f"https://huggingface.co/{repo}/resolve/main/config.json"))
d = c.get("hidden_size") or c["n_embd"]
heads = c.get("num_attention_heads") or c["n_head"]
kv = c.get("num_key_value_heads", heads)
w = d // heads
print(f"{repo}, {n} tokens: d_model {d}, {heads} query heads of width {w}, {kv} key/value heads")
print(f"  Q per head {n} x {w}   K, V per key/value head {n} x {w}")
print(f"  scores per head {n} x {n}, weights P the same, head output {n} x {w}")
print(f"  joined heads {n} x {heads * w}, then W_O {heads * w} x {d} gives {n} x {d}")
```

```bash
python attn_shapes.py openai-community/gpt2 1024
python attn_shapes.py NousResearch/Meta-Llama-3-8B 8192
```

```text
openai-community/gpt2, 1024 tokens: d_model 768, 12 query heads of width 64, 12 key/value heads
  Q per head 1024 x 64   K, V per key/value head 1024 x 64
  scores per head 1024 x 1024, weights P the same, head output 1024 x 64
  joined heads 1024 x 768, then W_O 768 x 768 gives 1024 x 768
NousResearch/Meta-Llama-3-8B, 8192 tokens: d_model 4096, 32 query heads of width 128, 8 key/value heads
  Q per head 8192 x 128   K, V per key/value head 8192 x 128
  scores per head 8192 x 8192, weights P the same, head output 8192 x 128
  joined heads 8192 x 4096, then W_O 4096 x 4096 gives 8192 x 4096
```

For GPT-2 small one head at the full context builds a $1024 \times 1024$ table and 12 of them per layer; for Llama 3 8B it is $8192 \times 8192$ and 32 of them. In the second model four query heads share each of the 8 key/value heads, so the "K, V per key/value head" line has 8 of them against 32 query heads.

---

---

## Going deeper: shapes, heads and what is not in this lesson

**Output width.** Here $Y$ is $n \times d_v$, with $d_v = 2$ and $d_{model} = 3$. A full layer has several heads; each produces its own $n \times d_v$ table, the tables are joined side by side, and one more matrix $W^O$ ($h d_v \times d_{model}$ in the paper's notation) brings the width back to $d_{model}$ so that the output can be added to the input (Lesson 08 and Lesson 13).

<!-- play: genai-block-steps -->

**In a real model.** For Llama 3 8B (configuration of the public mirror `NousResearch/Meta-Llama-3-8B`) the head width is $4096 / 32 = 128$, so for $n$ tokens each head does a $n \times 128$ times $128 \times n$ product for the scores and an $n \times n$ times $n \times 128$ product for the blend, and there are 32 query heads per layer. For $n = 3$ the score table of one head holds 9 numbers; at $n = 4{,}096$ it holds 16,777,216, which is the $n^2$ of Lesson 00.

**What the softmax does when scores are all equal.** If every score in a row is the same, every weight is $1/n$ and the output is the plain average of the value rows. For this example's $V$ that average is $[1.3333, 2.6667]$. A row of weights close to $1/n$ is a token that has not found anything to attend to; the output then carries little about that token's context.

**What is not here.** No causal mask (Lesson 07), no multiple heads (Lesson 08), no position information (Lessons 09 to 11), and the weights are made up. Those are the next layers of the same computation.

---

## Hands-on lab: do it with a pencil, then check

**Goal.** By the end you will have computed one row of every table by hand and matched it to the program, reordered the tokens, seen which matrices decide the attention weights, and run the two failure cases of a softmax.

**Setup.** Python 3, standard library only for steps 1 to 3 (Run button); step 4 can use NumPy. Programs: the two of Section 3 and `np_check.py` of Section 5.

### Step 1: By hand, token 1

Compute $q_1$, then $S_{1,0}$, $S_{1,1}$, $S_{1,2}$ (answer: 4, 0, 4), then the scaled scores, the softmax weights and $y_1$. Compare with row 1 of the printed tables (weights 0.4856, 0.0287, 0.4856; output $[1.9426, 2.0574]$). A quick check of the arithmetic:

```python
import math
s = [4 / math.sqrt(2), 0.0, 4 / math.sqrt(2)]
e = [math.exp(v - max(s)) for v in s]
w = [v / sum(e) for v in e]
V = [[2, 1], [0, 4], [2, 3]]
print([round(v, 4) for v in w])
print([round(sum(w[j] * V[j][c] for j in range(3)), 4) for c in range(2)])
```

```text
[0.4856, 0.0287, 0.4856]
[1.9426, 2.0574]
```

### Step 2: Reorder and remove a token

Change `order = [2, 0, 1]` to `[1, 2, 0]` and run the first program. The check should still print `True`. Then change the second row of `X` to `[0.0, 0.0, 0.0]` and run it: its row of $S$ becomes all zeros, and its row of $P$ becomes uniform, 0.3333 each (every score equal gives equal weights), so token 1's output is the plain average of the three value rows.

### Step 3: Take away the scaling

Remove the `/ math.sqrt(d_k)` and look at how $P$ changes. Which rows move most?

```python
import math
S = [[4, 4, 6], [4, 0, 4], [6, 4, 8]]
def soft(r):
    e = [math.exp(v - max(r)) for v in r]
    return [round(v / sum(e), 4) for v in e]
for row in S:
    print(soft(row), soft([v / math.sqrt(2) for v in row]))
```

```text
[0.1065, 0.1065, 0.787] [0.1636, 0.1636, 0.6728]
[0.4955, 0.0091, 0.4955] [0.4856, 0.0287, 0.4856]
[0.1173, 0.0159, 0.8668] [0.1867, 0.0454, 0.7679]
```

Without scaling every row is sharper (the first number of each pair has the larger top weight): by 0.114 in row 0, 0.099 in row 2 and only 0.01 in row 1, whose scores are closest to ties. The scaling matters more the larger the scores are (Lesson 06).

### Step 4: Two ways to get it wrong

Run `np_check.py` and confirm that the wrong axis gives row sums that are not 1. Then, in the second program, change the fully masked row to `[[-math.inf, -math.inf, 0.0]]` and see that one visible position is enough to restore a valid row ($[0, 0, 1]$). Finally, replace the large scores by `[[5.0, 4.0, 0.0]]` and note that the naive softmax no longer overflows: it is the size of the scores that triggers it.

### Change one thing and predict

Change `W_V` to `[[1, 0], [0, 1], [0, 0]]`, leaving $W_Q$ and $W_K$ alone. **Before you run it**, predict which of $S$, $P$ and $Y$ change.

<details>
<summary>Answer</summary>

Only $V$ and $Y$ change. The scores and the weights $P$ depend on $Q$ and $K$ alone, so $S$ and $P$ are exactly as printed above. With the new $W_V$, $V = [[1, 0], [0, 2], [1, 1]]$ and $Y = [[0.8364, 1.0000], [0.9713, 0.5431], [0.9546, 0.8587]]$. The matching (which tokens attend to which) and the content that is passed on are decided by different matrices, which is the point of Lesson 04.
</details>

### Stretch

Make tokens 0 and 2 identical (set row 2 of `X` to `[1.0, 0.0, 1.0]`). What do rows 0 and 2 of $P$ and $Y$ look like, and why? Then check that rows still sum to 1. No solution is given.

### What you should have noticed

Every number in an attention head is a dot product, an exponential, or a weighted sum, and the result for each token is a blend whose weights add up to 1. The weights are decided by queries and keys alone, the content that gets blended by the values. A wrong axis in the softmax produces plausible-looking numbers, so the row sums are worth checking, and two ways of computing the softmax (subtracting the maximum, masking all but one position) matter at the edges: an overflow, and a row that is `nan`.

---

## 6. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run for each. None is an incident report.

<details>
<summary><b>Checkpoint 1: "Training loss became NaN after we started feeding longer sequences."</b></summary>

**What to check.** Two things in the softmax. Whether the scores can reach a size at which `exp` overflows (in the second program a score of 1,000 overflowed a 64-bit float; 16-bit formats overflow much sooner, near 11 for `exp`, since their largest value is 65,504, a limit of the format, not of this lesson's program), and whether any row has every position masked, which gives `nan` for the whole row in the second program. **The check:** subtract the row maximum before exponentiating (it changes no result), and assert that every row has at least one visible position before the softmax, for example that `mask.any(dim=-1).all()` holds, since a padding token that is allowed to see nothing is the usual way to get an all-masked row.
</details>

<details>
<summary><b>Checkpoint 2: "The output has the right shape and finite values, but the model is much worse than the reference implementation."</b></summary>

**What to check.** The row sums of the weights. The wrong axis (normalising down the columns) gives the same shapes and finite numbers, and in the example the row sums were 0.8359, 0.2377 and 1.9264 and token 0's output moved from $[1.6728, 2.8364]$ to $[0.7005, 2.6663]$. **The check:** assert `abs(P.sum(axis=-1) - 1).max() < 1e-6` in a test, and run the reference example of this lesson through your implementation: three tokens, the printed $Y$. Matching a small hand-checked case is a stronger test than a loss curve.
</details>

<details>
<summary><b>Checkpoint 3: "The attention output cannot be added back to the input: shape mismatch in the residual."</b></summary>

**What to check.** Which width the head output has. One head returns $n \times d_v$ (here $3 \times 2$), the joined heads $n \times h d_v$, and only after $W_O$ does it have the width $d_{model}$ of $X$ (here $3 \times 4$). In the original model $h d_v = d_{model}$ because $d_v = d_{model}/h = 64$ with 8 heads, which hides the need for the projection. **The check:** print the shape after each of the three steps (head, join, $W_O$) with `attn_shapes.py` of Section 5 as the reference: for GPT-2 small at 1,024 tokens, heads join to $1024 \times 768$ and $W_O$ is $768 \times 768$; for Llama 3 8B, $8192 \times 4096$ and $4096 \times 4096$.
</details>

---

## Key takeaways

- **What are the four steps of one attention head?** Score $S = QK^T$, scale by $1/\sqrt{d_k}$, softmax along each row to get $P$, and blend $Y = PV$.
- **What do the weights depend on?** Only on $Q$ and $K$: changing $W_V$ changed $Y$ in the lab and left $S$ and $P$ untouched.
- **What must be true of every row of $P$?** It sums to 1, so each output row is a weighted average of the value rows (the first row of the example sums to 1.0 and puts 0.6728 on token 2).
- **What happens if the softmax runs down the columns?** The rows stop summing to 1 (0.8359, 0.2377, 1.9264 in the example) and token 0's output changes from $[1.6728, 2.8364]$ to $[0.7005, 2.6663]$, with no error raised.
- **Does a head's output have the model width?** Not by itself: it is $n \times d_v$; the heads are joined and projected by $W^O$ to get back to $d_{model}$.
- **Does attention know the token order?** No: reordering the input rows 2, 0, 1 just reordered the output rows 2, 0, 1.

## Glossary: terms in one line

- **score table**: the $n \times n$ matrix $QK^T$ of query-key dot products.
- **scaling**: dividing the scores by $\sqrt{d_k}$ before the softmax.
- **attention weights**: the softmax of the scaled scores, with one row per query position and each row summing to 1.
- **blend**: the weighted sum of the value rows that gives each position's output.
- **head**: one run of the four steps with its own $W_Q$, $W_K$ and $W_V$.
- **output projection**: the matrix $W^O$ that maps the joined heads back to $d_{model}$.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - Section 3.2: scaled dot-product attention, the formula $\operatorname{softmax}(QK^T/\sqrt{d_k})V$, and multi-head attention with the output projection $W^O$.
- [NousResearch/Meta-Llama-3-8B](https://huggingface.co/NousResearch/Meta-Llama-3-8B) - the public mirror whose `config.json` gives the head counts and widths used in Going deeper.

---

## Next

Continue to **[06-scaled-dot-product-attention](../06-scaled-dot-product-attention/README.md)** to see why the scores are divided by $\sqrt{d_k}$ and what happens to the softmax if they are not.
