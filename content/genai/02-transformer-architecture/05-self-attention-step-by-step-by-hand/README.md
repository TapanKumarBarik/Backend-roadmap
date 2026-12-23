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

---

## Going deeper: shapes, heads and what is not in this lesson

**Output width.** Here $Y$ is $n \times d_v$, with $d_v = 2$ and $d_{model} = 3$. A full layer has several heads; each produces its own $n \times d_v$ table, the tables are joined side by side, and one more matrix $W^O$ ($h d_v \times d_{model}$ in the paper's notation) brings the width back to $d_{model}$ so that the output can be added to the input (Lesson 08 and Lesson 13).

**In a real model.** For Llama 3 8B (configuration of the public mirror `NousResearch/Meta-Llama-3-8B`) the head width is $4096 / 32 = 128$, so for $n$ tokens each head does a $n \times 128$ times $128 \times n$ product for the scores and an $n \times n$ times $n \times 128$ product for the blend, and there are 32 query heads per layer. For $n = 3$ the score table of one head holds 9 numbers; at $n = 4{,}096$ it holds 16,777,216, which is the $n^2$ of Lesson 00.

**What the softmax does when scores are all equal.** If every score in a row is the same, every weight is $1/n$ and the output is the plain average of the value rows. For this example's $V$ that average is $[1.3333, 2.6667]$. A row of weights close to $1/n$ is a token that has not found anything to attend to; the output then carries little about that token's context.

**What is not here.** No causal mask (Lesson 07), no multiple heads (Lesson 08), no position information (Lessons 09 to 11), and the weights are made up. Those are the next layers of the same computation.

---

## Hands-on lab: do it with a pencil, then check

**Goal.** By the end you will have computed one row of every table by hand and matched it to the program, reordered the tokens, and seen which matrices decide the attention weights.

**Setup.** Python 3, standard library only (Run button). The program of Section 3 is the starting point.

1. **By hand, token 1.** Compute $q_1$, then $S_{1,0}$, $S_{1,1}$, $S_{1,2}$ (answer: 4, 0, 4), then the scaled scores, the softmax weights and $y_1$. Compare with row 1 of the printed tables (weights 0.4856, 0.0287, 0.4856; output $[1.9426, 2.0574]$).
2. **Reorder.** Change `order = [2, 0, 1]` to `[1, 2, 0]` and run it. The check should still print `True`.
3. **Change one token.** Replace the second row of `X` with `[0.0, 0.0, 0.0]` and run it. Look at the second row of $S$ and of $P$: what do they become?
4. **Break it on purpose.** Remove the `/ math.sqrt(d_k)` and look at how $P$ changes. Which rows move most?

### Change one thing and predict

Change `W_V` to `[[1, 0], [0, 1], [0, 0]]`, leaving $W_Q$ and $W_K$ alone. **Before you run it**, predict which of $S$, $P$ and $Y$ change.

<details>
<summary>Answer</summary>

Only $V$ and $Y$ change. The scores and the weights $P$ depend on $Q$ and $K$ alone, so $S$ and $P$ are exactly as printed above. With the new $W_V$, $V = [[1, 0], [0, 2], [1, 1]]$ and $Y = [[0.8364, 1.0000], [0.9713, 0.5431], [0.9546, 0.8587]]$. The matching (which tokens attend to which) and the content that is passed on are decided by different matrices, which is the point of Lesson 04.
</details>

### Stretch

Make tokens 0 and 2 identical (set row 2 of `X` to `[1.0, 0.0, 1.0]`). What do rows 0 and 2 of $P$ and $Y$ look like, and why? Then check that rows still sum to 1. No solution is given.

### What you should have noticed

Every number in an attention head is a dot product, an exponential, or a weighted sum, and the result for each token is a blend whose weights add up to 1. The weights are decided by queries and keys alone, the content that gets blended by the values. A wrong axis in the softmax produces plausible-looking numbers, so the row sums are worth checking.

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
