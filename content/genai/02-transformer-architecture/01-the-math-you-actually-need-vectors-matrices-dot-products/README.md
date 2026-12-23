# The Math You Actually Need: Vectors, Matrices, Dot Products

> **Difficulty**: Beginner | **Estimated Time**: 30m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Transformer Mathematics:**
> **Almost everything in attention is a dot product, and a matrix product is a table of dot products.** A dot product scores how well two vectors line up, a matrix product does many of those at once, and the shapes of the matrices tell you whether the product is allowed. If you can multiply a $3 \times 2$ matrix by a $2 \times 3$ matrix by hand, you have the arithmetic of a Transformer layer; the rest is bookkeeping and scale.

---

**The question this lesson answers.** Which few pieces of linear algebra do the next lessons use, and can you compute them by hand? After it you can compute a dot product and a cosine, multiply two matrices and predict the shape of the result, count the multiply-adds, and explain why the dot product of two long random vectors needs a scaling factor.

## 1. Visual Mental Models: Vector, Dot Product, Matrix Product

A **vector** is a list of numbers; in this track each token position is one vector of $d$ numbers. The **dot product** of two vectors of the same length multiplies them slot by slot and adds:

$$\mathbf{a} \cdot \mathbf{b} = \sum_{i=1}^{d} a_i b_i = \|\mathbf{a}\| \, \|\mathbf{b}\| \cos\theta$$

The second form says it is large and positive when the vectors point the same way, zero when they are perpendicular, and negative when they point apart, with the lengths $\|\mathbf{a}\|$ and $\|\mathbf{b}\|$ scaling the result. The **cosine similarity** divides the lengths out, so it measures the angle alone.

A **matrix product** $C = AB$, with $A$ of shape $m \times k$ and $B$ of shape $k \times n$, is a table of dot products: entry $C_{ij}$ is row $i$ of $A$ dotted with column $j$ of $B$.

```mermaid
flowchart TD
    A["A: m rows of length k"] --> P["C = A times B"]
    B["B: n columns of length k"] --> P
    P --> C["C: m x n dot products, one per row-column pair"]
```

The shared length $k$ must match, and it disappears from the result: $(m \times k)(k \times n) = (m \times n)$. Every attention score in the next lessons is built this way: $n$ queries against $n$ keys, each of length $d_k$, gives an $n \times n$ table of scores, $Q K^T$.

---

## 2. Worked Example: The Dot Product and the Matrix Product by Hand

> [!NOTE]
> **A constructed example.** The vectors and matrices are chosen so the arithmetic is easy to follow. Every number in the tables is printed by the program in Section 3.

**Dot product and angle.** Take the query $q = [0.8, 0.6]$, a vector of length 1, and four keys:

| Key | Dot with $q$ | Cosine |
| :--- | ---: | ---: |
| $[0.8, 0.6]$, the same direction | 1.00 | 1.00 |
| $[-0.6, 0.8]$, perpendicular | 0.00 | 0.00 |
| $[-0.8, -0.6]$, opposite | -1.00 | -1.00 |
| $[1.6, 1.2]$, same direction, twice as long | 2.00 | 1.00 |

The first three rows are one calculation each: $0.8 \cdot 0.8 + 0.6 \cdot 0.6 = 1.00$; $0.8 \cdot (-0.6) + 0.6 \cdot 0.8 = 0$; and so on. The last row is the important one. Doubling the key doubles the dot product, but leaves the cosine at 1.00. Attention scores are scaled dot products (Section 3.2.1 of the Transformer paper: "we compute the dot products of the query with all keys, divide each by $\sqrt{d_k}$"), not cosines, so the length of a key changes the score as well as its direction.

**Matrix product.** Let $A$ be $3 \times 2$ and $B$ be $2 \times 3$:

$$A = \begin{bmatrix} 1 & 2 \\ 3 & 4 \\ 5 & 6 \end{bmatrix}, \quad B = \begin{bmatrix} 7 & 8 & 9 \\ 10 & 11 & 12 \end{bmatrix}$$

The shared length is 2, so $C = AB$ is $3 \times 3$. Entry $C_{2,1}$ (counting from 0) is row 2 of $A$ dotted with column 1 of $B$: $[5, 6] \cdot [8, 11] = 5 \cdot 8 + 6 \cdot 11 = 106$. The whole table:

$$C = \begin{bmatrix} 27 & 30 & 33 \\ 61 & 68 & 75 \\ 95 & 106 & 117 \end{bmatrix}$$

It took $3 \times 3 \times 2 = 18$ multiply-adds: rows of $A$ times columns of $B$ times the shared length. That count, $m \cdot n \cdot k$, is how the cost of every layer in this track is worked out.

---

## 3. Runnable Python Example: Dot, Cosine, Matrix Product, Variance

The program uses only the standard library, so the Run button runs it in your browser. The output was produced by running it. Part 3 uses random numbers with a fixed seed.

```python
import math
import random


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def norm(a):
    return math.sqrt(dot(a, a))


def cosine(a, b):
    return dot(a, b) / (norm(a) * norm(b))


# 1. The dot product and the angle: one query against four keys
q = [0.8, 0.6]
keys = {"same direction": [0.8, 0.6],
        "perpendicular": [-0.6, 0.8],
        "opposite": [-0.8, -0.6],
        "same direction, twice as long": [1.6, 1.2]}
print(f"{'key':<30}{'dot':>8}{'cosine':>9}")
for name, k in keys.items():
    print(f"{name:<30}{dot(q, k):8.2f}{cosine(q, k):9.2f}")

# 2. A matrix product is a table of dot products: C[i][j] = row i of A . column j of B
A = [[1, 2], [3, 4], [5, 6]]          # 3 x 2
B = [[7, 8, 9], [10, 11, 12]]         # 2 x 3


def matmul(a, b):
    cols = list(zip(*b))
    return [[dot(row, col) for col in cols] for row in a]


C = matmul(A, B)                      # 3 x 3
print("\nA (3x2) times B (2x3) =", C)
print("C[2][1] = row 2 of A . column 1 of B =", A[2], ".", [row[1] for row in B], "=", dot(A[2], [row[1] for row in B]))
print("multiply-adds:", 3 * 3 * 2, "= rows of A x columns of B x shared length")

# 3. How big does a dot product get? Random vectors with mean 0 and variance 1 in each slot.
rng = random.Random(0)
print(f"\n{'d':>6}{'variance of q.k':>18}{'variance of q.k/sqrt(d)':>26}")
for d in (4, 16, 64, 256, 1024):
    samples = []
    for _ in range(400):
        a = [rng.gauss(0, 1) for _ in range(d)]
        b = [rng.gauss(0, 1) for _ in range(d)]
        samples.append(dot(a, b))
    mean = sum(samples) / len(samples)
    var = sum((s - mean) ** 2 for s in samples) / len(samples)
    print(f"{d:>6}{var:18.2f}{var / d:26.2f}")

# 4. Adding the same numbers in a different order can change the last digits
print("\n(0.1 + 0.2) + 0.3 =", (0.1 + 0.2) + 0.3)
print("0.1 + (0.2 + 0.3) =", 0.1 + (0.2 + 0.3))
```

**Output:**

```text
key                                dot   cosine
same direction                    1.00     1.00
perpendicular                     0.00     0.00
opposite                         -1.00    -1.00
same direction, twice as long     2.00     1.00

A (3x2) times B (2x3) = [[27, 30, 33], [61, 68, 75], [95, 106, 117]]
C[2][1] = row 2 of A . column 1 of B = [5, 6] . [8, 11] = 106
multiply-adds: 18 = rows of A x columns of B x shared length

     d   variance of q.k   variance of q.k/sqrt(d)
     4              3.23                      0.81
    16             15.90                      0.99
    64             65.04                      1.02
   256            289.98                      1.13
  1024           1013.77                      0.99

(0.1 + 0.2) + 0.3 = 0.6000000000000001
0.1 + (0.2 + 0.3) = 0.6
```

**Part 3 in words.** Fill two vectors of length $d$ with independent random numbers of mean 0 and variance 1 and take their dot product. The sum has $d$ terms, so its variance is $d$: the printed variances are 3.23, 15.90, 65.04, 289.98 and 1013.77 for $d$ = 4, 16, 64, 256 and 1,024, each close to $d$ (400 samples per row, so a few per cent of noise). Dividing the dot product by $\sqrt{d}$ brings the variance back to about 1, whatever $d$ is: the last column. This is exactly the paper's footnote 4, and it is the reason for the $\sqrt{d_k}$ in scaled dot-product attention. The paper's explanation of why it matters is that large dot products would push "the softmax function into regions where it has extremely small gradients" (Lesson 06 works through that).

---

## Going deeper: shapes and costs in a real layer

**A projection is a matrix product.** In Llama 3 8B (the numbers come from the `config.json` of the public mirror `NousResearch/Meta-Llama-3-8B`) each position is a vector of $d_{model} = 4{,}096$ numbers and the query projection $W_Q$ is a $4{,}096 \times 4{,}096$ matrix. For $n$ positions:

| Step | Shapes | Multiply-adds |
| :--- | :--- | ---: |
| Queries $X W_Q$ | $(n \times 4096)(4096 \times 4096)$ | $n \times 16{,}777{,}216$ |
| One position's query | $(1 \times 4096)(4096 \times 4096)$ | $16{,}777{,}216$ |

Each of the 4,096 output numbers is one dot product of length 4,096, so $4{,}096 \times 4{,}096 = 16{,}777{,}216$ multiply-adds per position for that one matrix. A prompt of 1,000 tokens needs 16,777,216,000 for $W_Q$ alone.

**Why shapes are the first thing to check.** One easy slip in attention code is a key matrix that is not transposed: $Q$ is $n \times d_k$, and $K$ must be turned into $d_k \times n$ for $Q K^T$ to give $n \times n$. If the program fails with "shapes cannot be multiplied", write the shapes as $(m \times k)(k \times n)$ and see which inner pair does not match.

**Order of addition.** Real numbers add in any order; computer numbers do not. The last two lines of the program print 0.6000000000000001 for $(0.1 + 0.2) + 0.3$ and 0.6 for $0.1 + (0.2 + 0.3)$. A matrix product sums $k$ products per entry, and a library may add them in a different order depending on how it splits the work. Results can then differ in the last digits between two correct runs. This lesson shows that the effect exists; whether it explains a given difference in a particular serving system is something to measure there.

**Dot product or cosine?** Cosine similarity is the usual choice for comparing embeddings in search, because it ignores length. Attention uses the dot product (scaled), which keeps the length. The paper does not give a reason for preferring one to the other beyond saying dot-product attention "is much faster and more space-efficient in practice, since it can be implemented using highly optimized matrix multiplication code".

---

## Hands-on lab: compute it by hand, then check

**Goal.** By the end you will have computed a dot product, a cosine and a matrix product by hand, then matched them to the program, and seen the $\sqrt{d}$ rule in your own run.

**Setup.** Python 3, standard library only (Run button). The program of Section 3 is the starting point.

1. **By hand first.** Compute $C_{0,2}$ of the product in Section 2 (row 0 of $A$, column 2 of $B$). Then run the program and check your answer against the table (it should be 33).
2. **Dot and cosine.** Add the key $[3, 4]$ to the keys dictionary. Before running, predict its dot product and cosine with $q = [0.8, 0.6]$. Then run it.
3. **Shapes.** Add a third row to `B`, for example `[1, 1, 1]`, and run it. Nothing fails and the table is unchanged, because `zip` stops at the shorter list and silently ignores the extra row. Now add `assert len(a) == len(b)` as the first line of `dot` and run again; the assertion names the pair of lengths that did not match.
4. **The variance.** Change the seed in `random.Random(0)` and run Part 3 again. The variances change a little and stay near $d$.

### Change one thing and predict

Change the number of samples in Part 3 from 400 to 40. **Before you run it**, predict whether the variances will still be close to $d$ and whether the last column will still be close to 1.

<details>
<summary>Answer</summary>

The averages are still about $d$ and 1, but the spread of the estimate is about 3 times larger, because the noise of a variance estimate shrinks with the square root of the number of samples (10 times fewer samples is about 3.2 times more noise). With 40 samples a last-column value anywhere from about 0.7 to 1.3 would not be surprising. The $\sqrt{d}$ rule is a property of the distribution, and the run only estimates it.
</details>

### Stretch

Show by hand that $\|\mathbf{a}\|^2 = \mathbf{a} \cdot \mathbf{a}$, and use it to prove that the cosine of a vector with itself is 1. Then show that the cosine of a vector with the same vector doubled is also 1. No solution is given.

### What you should have noticed

The dot product is the only new operation; the matrix product repeats it. A dot product that does not check its lengths can hide a shape bug (step 3). Doubling a vector changes the dot product but not the cosine. The variance of a dot product grows with the length of the vectors, which is a fact about the numbers and not about any model.

---

## Key takeaways

- **What is a dot product?** The sum of slot-by-slot products, equal to the two lengths times the cosine of the angle between them: 1.00 for the same direction, 0.00 for perpendicular, -1.00 for opposite (for unit length).
- **How does cosine differ from the dot product?** Cosine divides out the lengths: a key twice as long gives a dot product of 2.00 with the query and still a cosine of 1.00.
- **What is a matrix product?** A table of dot products: entry $(i, j)$ is row $i$ of the left matrix with column $j$ of the right one, and $(m \times k)(k \times n)$ gives $m \times n$ for $m \cdot n \cdot k$ multiply-adds.
- **What are the shapes of the attention scores?** Queries $n \times d_k$ times keys transposed $d_k \times n$ give an $n \times n$ table, one score per pair of positions.
- **Why divide scores by the square root of $d_k$?** For random vectors with unit variance, the dot product has variance $d$ (1013.77 at $d$ = 1,024 in the lab run), so dividing by $\sqrt{d}$ brings it back to about 1.
- **Is adding numbers order-independent on a computer?** No: $(0.1 + 0.2) + 0.3$ prints 0.6000000000000001 and $0.1 + (0.2 + 0.3)$ prints 0.6.

## Glossary: terms in one line

- **vector**: an ordered list of numbers, here the representation of one token position.
- **dot product**: the sum of the slot-by-slot products of two equal-length vectors.
- **cosine similarity**: the dot product divided by both lengths, the cosine of the angle between the vectors.
- **norm**: the length of a vector, the square root of its dot product with itself.
- **matrix product**: the table of dot products between the rows of one matrix and the columns of another.
- **transpose**: a matrix with its rows and columns swapped, written with a superscript T.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - Section 3.2.1: scaled dot-product attention and footnote 4 on the variance of the dot product.
- [NousResearch/Meta-Llama-3-8B](https://huggingface.co/NousResearch/Meta-Llama-3-8B) - the public mirror whose `config.json` gives the 4,096 width used in the cost table.

---

## Next

Continue to **[02-embeddings-as-lookup-tables](../02-embeddings-as-lookup-tables/README.md)** to see where the vectors that these operations work on come from.
