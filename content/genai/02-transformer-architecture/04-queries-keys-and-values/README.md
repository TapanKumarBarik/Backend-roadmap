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

---

## 5. In Practice: Tying Q and K on Purpose (the Reformer)

Sharing one projection for queries and keys does not break a model, and at least one published architecture does it deliberately. The Reformer (Kitaev, Kaiser and Levskaya, 2020, [arXiv:2001.04451](https://arxiv.org/abs/2001.04451)) uses a "shared-QK Transformer" for its locality-sensitive-hashing attention: one linear layer produces both queries and keys, with a separate one for $V$. The paper reports two things that matter here:

1. **The self-score problem is real, and it is handled with a mask.** The paper says that a query's dot product with itself "will almost always be greater than the dot product of a query vector with a vector at another position", so it forbids a token from attending to itself, "except in situations where a token has no other valid attention targets (e.g. the first token in a sequence)".
2. **Sharing did not cost quality in its experiments.** On enwik8 and imagenet64 (Figure 3, left), "a shared query-key space does not perform worse than regular attention"; on enwik8 it appeared to train slightly faster.

So the honest summary is narrower than "never share $W_Q$ and $W_K$": tying removes the asymmetry and gives the self-score an advantage that has to be dealt with, in exchange for fewer parameters and the possibility of hashing queries and keys together. In the two models whose files were opened for this lesson the query and key weights are not shared: Llama 3 stores `q_proj` and `k_proj` as separate tensors, and GPT-2's stored matrix has room for three different 768-wide projections.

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

**Goal.** By the end you will have reproduced the tied and separate score tables, tied the two projections again and seen the symmetry return, and checked the shapes of a real model's attention matrices.

**Setup.** Python 3, standard library only (Run button) for steps 1 to 3. Step 4 needs a browser or `curl` and network access.

1. **Run the program.** The output should match the one printed above exactly.
2. **Break the symmetry yourself.** Change `W_K` to another $2 \times 2$ matrix and run it. Find one pair $(i, j)$ for which `S2[i][j]` and `S2[j][i]` differ.
3. **Tie them.** Set `W_K = W_Q` and run it.
4. **Read a real file.** Open `https://huggingface.co/NousResearch/Meta-Llama-3-8B/resolve/main/config.json` and find `num_attention_heads`, `num_key_value_heads` and `hidden_size`. The head width is `hidden_size / num_attention_heads`; the query width is `num_attention_heads` times that, and the key and value widths are `num_key_value_heads` times that. The answers should be 4096, 1024 and 1024.

### Change one thing and predict

In step 3, with $W_K = W_Q$, **before you run it**, predict the score table $S_2$ and whether it is symmetric.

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

The three roles are three different matrices applied to the same vectors. With one matrix for queries and keys the score table is forced to be symmetric, which separate matrices avoid. Real models differ in how many numbers they give each role, and the shapes in the files show it.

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
