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

**The lengths matter as well as the directions.** The length (norm) of a vector is $\|\mathbf{a}\| = \sqrt{\mathbf{a} \cdot \mathbf{a}}$. Two vectors of the same direction but different lengths have the same angle to everything else, and different dot products with everything else. When this track says "the score of a pair", it means the dot product, with both effects in it: how well the directions line up, and how big the two vectors are.

A second picture shows what the matrix product does to shapes, because shapes are what go wrong first in real code. In attention, $n$ queries and $n$ keys, each of $d_k$ numbers, become an $n \times n$ table of scores:

```mermaid
flowchart TD
    Q["Q: n rows of d_k numbers"] --> M["Q times K-transposed"]
    K["K: n rows of d_k numbers, transposed to d_k rows of n numbers"] --> M
    M --> S["S: n x n table, one dot product per query-key pair"]
    S --> W["Softmax per row, then times V (n x d_v) gives n x d_v"]
```

Everything that stays in the middle, the $d_k$, is summed away; everything on the outside, the two $n$, is kept. Reading a shape error is mostly a matter of finding which "middle" does not match.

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

**Three ways to see the same product.** The table above was built row by column. There are two other readings, and the second program of Section 3 checks both on this very $A$ and $B$:

- **Rows of the result.** Row $i$ of $C$ is row $i$ of $A$ multiplied by the whole matrix $B$. This is how a projection works: each token's vector (a row of $X$) is multiplied by $W$, and the rows never mix.
- **Sum of outer products.** $C = \sum_k (\text{column } k \text{ of } A)(\text{row } k \text{ of } B)$, a sum of $k$ full-size tables, one per shared index. For the example it is the sum of two $3 \times 3$ tables. The result is identical.
- **Associativity.** $(AB)C = A(BC)$, so $(XW_Q)(XW_K)^T = X \,(W_Q W_K^T)\, X^T$. Lesson 04 uses this to see that the score table is a bilinear form in $X$.

None of these changes a number; each is a different way to organise the same $m \cdot n \cdot k$ multiply-adds.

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

**A second program: lookups by dot or cosine, the other views of a product, and the order of addition.** The first program covered the basics. The second checks the three readings of the matrix product, compares the attention weights that dot products and cosines would give for the same vectors, and shows the order-of-addition effect in 32-bit numbers (Python's own floats are 64-bit, so the program rounds to 32 bits by hand with `struct`). It is standard-library Python and runs in the Run button.

```python
import math
import random
import struct


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def softmax(row):
    top = max(row)
    e = [math.exp(v - top) for v in row]
    s = sum(e)
    return [v / s for v in e]


def matmul(a, b):
    return [[dot(row, col) for col in zip(*b)] for row in a]


def transpose(a):
    return [list(r) for r in zip(*a)]


# 1. Scores from raw dot products and from cosines: the same vectors, a different lookup
q = [0.8, 0.6]
keys = {"A": [0.8, 0.6], "B": [1.6, 1.2], "C": [-0.6, 0.8]}
norm = lambda v: math.sqrt(dot(v, v))
dots = [dot(q, k) for k in keys.values()]
cosines = [dot(q, k) / (norm(q) * norm(k)) for k in keys.values()]
print("keys A (length 1), B (same direction, length 2), C (perpendicular)")
print("softmax of dots   :", [round(w, 4) for w in softmax(dots)])
print("softmax of cosines:", [round(w, 4) for w in softmax(cosines)])

# 2. A matrix product as a sum of outer products: C = sum over k of (column k of A) x (row k of B)
A = [[1, 2], [3, 4], [5, 6]]
B = [[7, 8, 9], [10, 11, 12]]
C = matmul(A, B)
outer = [[0] * 3 for _ in range(3)]
for k in range(2):
    for i in range(3):
        for j in range(3):
            outer[i][j] += A[i][k] * B[k][j]
print("\nsum of outer products equals the row-by-column table:", outer == C)

# 3. (X Wq)(X Wk)^T = X (Wq Wk^T) X^T
X = [[1.0, 0.0], [5.0, 0.0], [0.0, 2.0]]
Wq = [[1.0, 2.0], [0.0, 1.0]]
Wk = [[1.0, 0.0], [1.0, 1.0]]
left = matmul(matmul(X, Wq), transpose(matmul(X, Wk)))
right = matmul(matmul(X, matmul(Wq, transpose(Wk))), transpose(X))
print("(X Wq)(X Wk)^T equals X (Wq Wk^T) X^T:", left == right)
print("  scores:", left)

# 4. The order of additions, in 32-bit numbers (Python floats are 64-bit, so round to 32 bits by hand)
f32 = lambda x: struct.unpack("f", struct.pack("f", x))[0]
rng = random.Random(1)
terms = [f32(rng.uniform(-1, 1)) for _ in range(100000)]
acc = 0.0
for t in terms:                       # one long running sum, rounded to 32 bits at every step
    acc = f32(acc + t)
chunks = []                           # the same terms, added in 100 blocks of 1,000, then the blocks added
for i in range(0, len(terms), 1000):
    part = 0.0
    for t in terms[i:i + 1000]:
        part = f32(part + t)
    chunks.append(part)
acc2 = 0.0
for c in chunks:
    acc2 = f32(acc2 + c)
exact = math.fsum(terms)
print(f"\nexact sum        : {exact:.6f}")
print(f"one running sum  : {acc:.6f}  (error {abs(acc - exact):.2e})")
print(f"blocks of 1,000  : {acc2:.6f}  (error {abs(acc2 - exact):.2e})")
```

**Output:**

```text
keys A (length 1), B (same direction, length 2), C (perpendicular)
softmax of dots   : [0.2447, 0.6652, 0.09]
softmax of cosines: [0.4223, 0.4223, 0.1554]

sum of outer products equals the row-by-column table: True
(X Wq)(X Wk)^T equals X (Wq Wk^T) X^T: True
  scores: [[1.0, 5.0, 6.0], [5.0, 25.0, 30.0], [0.0, 0.0, 4.0]]

exact sum        : 36.724452
one running sum  : 36.725010  (error 5.58e-04)
blocks of 1,000  : 36.724316  (error 1.36e-04)
```

Three things to read off. First, key $B$ is key $A$ doubled: the cosine softmax gives them equal weight (0.4223 each), while the dot-product softmax gives $B$ 0.6652 against $A$'s 0.2447, so with dot products a longer key attracts more attention. Which of the two a model should use is a modelling choice; the paper uses dot products. Second, both rewritings of the product print `True`. Third, the 32-bit sums of the same 100,000 numbers differ: one long running sum ends at 36.725010, adding 100 blocks of 1,000 first ends at 36.724316, and the exact sum is 36.724452. Both orders are "correct"; they are different roundings. An implementation that splits a long sum into blocks, as parallel hardware does, will in general not return the digits of one that adds in order.

---

## 4. Practical CLI Workflows

The cost of the matrix products in a real model can be read straight off its `config.json`: each weight matrix is used once per token, so the multiply-adds of a projection per token equal the number of entries of the matrix. The script below does that bookkeeping for a Llama-style config (it needs network access, so it is a plain code block):

```python
import json
import sys
import urllib.request

# usage: python matmul_cost.py REPO   (a Llama-style config.json from a public Hugging Face repo)
repo = sys.argv[1]
c = json.load(urllib.request.urlopen(f"https://huggingface.co/{repo}/resolve/main/config.json"))
d, ff, layers = c["hidden_size"], c["intermediate_size"], c["num_hidden_layers"]
head = d // c["num_attention_heads"]
kv = c["num_key_value_heads"] * head
shapes = {"W_Q": (d, d), "W_K": (d, kv), "W_V": (d, kv), "W_O": (d, d),
          "gate": (d, ff), "up": (d, ff), "down": (ff, d)}
print(repo)
total = 0
for name, (m, n) in shapes.items():
    print(f"  {name:<5} {m:>6} x {n:<6} = {m * n:>12,} multiply-adds per token")
    total += m * n
print(f"  one layer: {total:,}   {layers} layers: {layers * total:,}")
head_cost = c["vocab_size"] * d
print(f"  output head: {head_cost:,}   per generated token, matrices only: {layers * total + head_cost:,}")
```

```bash
python matmul_cost.py NousResearch/Llama-2-7b-hf
python matmul_cost.py NousResearch/Meta-Llama-3-8B
```

```text
NousResearch/Llama-2-7b-hf
  W_Q     4096 x 4096   =   16,777,216 multiply-adds per token
  W_K     4096 x 4096   =   16,777,216 multiply-adds per token
  W_V     4096 x 4096   =   16,777,216 multiply-adds per token
  W_O     4096 x 4096   =   16,777,216 multiply-adds per token
  gate    4096 x 11008  =   45,088,768 multiply-adds per token
  up      4096 x 11008  =   45,088,768 multiply-adds per token
  down   11008 x 4096   =   45,088,768 multiply-adds per token
  one layer: 202,375,168   32 layers: 6,476,005,376
  output head: 131,072,000   per generated token, matrices only: 6,607,077,376
NousResearch/Meta-Llama-3-8B
  W_Q     4096 x 4096   =   16,777,216 multiply-adds per token
  W_K     4096 x 1024   =    4,194,304 multiply-adds per token
  W_V     4096 x 1024   =    4,194,304 multiply-adds per token
  W_O     4096 x 4096   =   16,777,216 multiply-adds per token
  gate    4096 x 14336  =   58,720,256 multiply-adds per token
  up      4096 x 14336  =   58,720,256 multiply-adds per token
  down   14336 x 4096   =   58,720,256 multiply-adds per token
  one layer: 218,103,808   32 layers: 6,979,321,856
  output head: 525,336,576   per generated token, matrices only: 7,504,658,432
```

The Llama 3 8B layer total, 218,103,808, plus the 8,192 numbers of its two norm vectors, is the 218,112,000 per block of foundations lesson 06, which is also the number of parameters in the block. That is not a coincidence: a weight used once per token costs one multiply-add per token. It gives a rule of thumb that is worth checking against any model you meet: the matrix products of one generated token cost about as many multiply-adds as the model has parameters outside the input embedding (here about 7.5 billion for 8 billion parameters), before the score tables, which depend on the context length and are priced in Going deeper.

To see the shapes themselves, read the header of the weights file. A `.safetensors` file starts with 8 bytes giving the length of a JSON header that lists every tensor's name, shape and type, so two range requests are enough, with no weights downloaded. This one prints layer 0 of GPT-2 small, and then adds everything up:

```python
import json, math, struct, urllib.request

url = "https://huggingface.co/openai-community/gpt2/resolve/main/model.safetensors"
def get(a, b):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"Range": f"bytes={a}-{b}"})).read()

n = struct.unpack("<Q", get(0, 7))[0]
header = json.loads(get(8, 7 + n))
size = lambda name: math.prod(header[name]["shape"])
layer0 = sorted(k for k in header if k.startswith("h.0.") and k != "h.0.attn.bias")   # skip the mask buffer
for name in layer0:
    print(f"{name:<24}{str(header[name]['shape']):<14}{size(name):>10,}")
per_layer = sum(size(k) for k in layer0)
print(f"{'one layer':<38}{per_layer:>10,}")
rest = size("wte.weight") + size("wpe.weight") + size("ln_f.weight") + size("ln_f.bias")
print(f"12 layers + embeddings + final norm  {12 * per_layer + rest:>12,}")
```

```text
h.0.attn.c_attn.bias    [2304]             2,304
h.0.attn.c_attn.weight  [768, 2304]    1,769,472
h.0.attn.c_proj.bias    [768]                768
h.0.attn.c_proj.weight  [768, 768]       589,824
h.0.ln_1.bias           [768]                768
h.0.ln_1.weight         [768]                768
h.0.ln_2.bias           [768]                768
h.0.ln_2.weight         [768]                768
h.0.mlp.c_fc.bias       [3072]             3,072
h.0.mlp.c_fc.weight     [768, 3072]    2,359,296
h.0.mlp.c_proj.bias     [768]                768
h.0.mlp.c_proj.weight   [3072, 768]    2,359,296
one layer                              7,087,872
12 layers + embeddings + final norm   124,439,808
```

The last line, 124,439,808, is the standard parameter count of GPT-2 small, rebuilt from tensor shapes alone: the 12 layers, the token and position embeddings and the final norm. The mask buffer `h.0.attn.bias` (a 1,024 x 1,024 table per layer, not a trained weight) was left out. Every large entry in the list is a matrix whose shape is $(\text{inner}) \times (\text{outer})$ in the sense of Section 1: `c_attn` is $768 \times 2304$, three projections side by side; `c_fc` and `c_proj` of the MLP are $768 \times 3072$ and $3072 \times 768$.


---

## Going deeper: shapes and costs in a real layer

**A projection is a matrix product.** In Llama 3 8B (the numbers come from the `config.json` of the public mirror `NousResearch/Meta-Llama-3-8B`) each position is a vector of $d_{model} = 4{,}096$ numbers and the query projection $W_Q$ is a $4{,}096 \times 4{,}096$ matrix. For $n$ positions:

| Step | Shapes | Multiply-adds |
| :--- | :--- | ---: |
| Queries $X W_Q$ | $(n \times 4096)(4096 \times 4096)$ | $n \times 16{,}777{,}216$ |
| One position's query | $(1 \times 4096)(4096 \times 4096)$ | $16{,}777{,}216$ |

Each of the 4,096 output numbers is one dot product of length 4,096, so $4{,}096 \times 4{,}096 = 16{,}777{,}216$ multiply-adds per position for that one matrix. A prompt of 1,000 tokens needs 16,777,216,000 for $W_Q$ alone.

**Why shapes are the first thing to check.** One easy slip in attention code is a key matrix that is not transposed: $Q$ is $n \times d_k$, and $K$ must be turned into $d_k \times n$ for $Q K^T$ to give $n \times n$. If the program fails with "shapes cannot be multiplied", write the shapes as $(m \times k)(k \times n)$ and see which inner pair does not match.

**What the score tables add per token.** The projections above are fixed per token. The score tables grow with the context: for one new token attending to $n$ earlier ones, the scores cost $n \times 4096$ multiply-adds across the 32 heads of 128, and the weighted sum of values the same again, so $2 \times 4096 \times n = 8192 \, n$ per layer. At $n = 1{,}000$ that is 8,192,000 (against 41,943,040 for the layer's four attention matrices); at the full context of 8,192 it is 67,108,864, more than the attention matrices themselves. The matrix products with weights dominate for short contexts and the attention over the context catches up as it grows.

**Order of addition.** Real numbers add in any order; computer numbers do not. The last two lines of the program print 0.6000000000000001 for $(0.1 + 0.2) + 0.3$ and 0.6 for $0.1 + (0.2 + 0.3)$. A matrix product sums $k$ products per entry, and a library may add them in a different order depending on how it splits the work. Results can then differ in the last digits between two correct runs. This lesson shows that the effect exists; whether it explains a given difference in a particular serving system is something to measure there.

**Dot product or cosine?** Cosine similarity is the usual choice for comparing embeddings in search, because it ignores length. Attention uses the dot product (scaled), which keeps the length. The paper does not give a reason for preferring one to the other beyond saying dot-product attention "is much faster and more space-efficient in practice, since it can be implemented using highly optimized matrix multiplication code".

---

## Hands-on lab: compute it by hand, then check

**Goal.** By the end you will have computed a dot product, a cosine and a matrix product by hand and matched them to the program, seen the $\sqrt{d}$ rule in your own run, rewritten the product two other ways, and rebuilt a real model's parameter count from tensor shapes.

**Setup.** Python 3, standard library only for steps 1 to 3 (Run button); step 4 needs network access. Programs: the two of Section 3 and the two scripts of Section 4.

### Step 1: By hand, then the program

Compute $C_{0,2}$ of the product in Section 2 (row 0 of $A$, column 2 of $B$): $[1, 2] \cdot [9, 12] = 9 + 24 = 33$. Run the first program and check it against the table. Then add the key $[3, 4]$ to the keys dictionary; before running, predict its dot product and cosine with $q = [0.8, 0.6]$ (answer: $0.8 \cdot 3 + 0.6 \cdot 4 = 4.8$, and $4.8 / (1 \cdot 5) = 0.96$).

```python
q = [0.8, 0.6]
k = [3.0, 4.0]
dot = sum(a * b for a, b in zip(q, k))
print(round(dot, 2), round(dot / (1.0 * 5.0), 2))
```

```text
4.8 0.96
```

### Step 2: Shapes

Add a third row to `B`, for example `[1, 1, 1]`, and run the first program. Nothing fails and the table is unchanged, because `zip` stops at the shorter list and silently ignores the extra row. Now add `assert len(a) == len(b)` as the first line of `dot` and run again; the assertion names the pair of lengths that did not match. Section 5 shows the same idea as a function that reports both shapes.

### Step 3: The $\sqrt{d}$ rule with another seed

Change the seed in `random.Random(0)` to 7 and run Part 3 of the first program. Compare the variance column with $d$.

```python
import random
rng = random.Random(7)
for d in (16, 256):
    samples = []
    for _ in range(400):
        a = [rng.gauss(0, 1) for _ in range(d)]
        b = [rng.gauss(0, 1) for _ in range(d)]
        samples.append(sum(x * y for x, y in zip(a, b)))
    mean = sum(samples) / len(samples)
    var = sum((v - mean) ** 2 for v in samples) / len(samples)
    print(d, round(var, 2), round(var / d, 2))
```

```text
16 15.38 0.96
256 266.14 1.04
```

The variances change a little with the seed (15.38 and 266.14 here, against 15.90 and 289.98 with seed 0) and stay near $d$ (16 and 256), and divided by $d$ they stay near 1 (0.96 and 1.04).

### Step 4: Rebuild a parameter count

Run `gpt2_layer0.py` of Section 4 and check that its last line is 124,439,808. Then change `h.0.` to `h.1.` and confirm that layer 1 has the same 7,087,872 numbers: every layer has the same shapes, which is why a model's size can be computed from its config.

### Change one thing and predict

Change the number of samples in Part 3 from 400 to 40. **Before you run it**, predict whether the variances will still be close to $d$ and whether the last column will still be close to 1.

<details>
<summary>Answer</summary>

The averages are still about $d$ and 1, but the spread of the estimate is about 3 times larger, because the noise of a variance estimate shrinks with the square root of the number of samples (10 times fewer samples is about 3.2 times more noise). With 40 samples a last-column value anywhere from about 0.7 to 1.3 would not be surprising. The $\sqrt{d}$ rule is a property of the distribution, and the run only estimates it.
</details>

### Stretch

Show by hand that $\|\mathbf{a}\|^2 = \mathbf{a} \cdot \mathbf{a}$, and use it to prove that the cosine of a vector with itself is 1. Then show that the cosine of a vector with the same vector doubled is also 1. No solution is given.

### What you should have noticed

The dot product is the only new operation; the matrix product repeats it. A dot product that does not check its lengths can hide a shape bug (step 2). Doubling a vector changes the dot product but not the cosine. The variance of a dot product grows with the length of the vectors, which is a fact about the numbers and not about any model. And a model's size is arithmetic on the shapes of its matrices: the numbers in a safetensors header add up to the published count.

---

## 5. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run for each. None is an incident report.

<details>
<summary><b>Checkpoint 1: "The code raises a shape error on the score step, and adding a transpose somewhere makes it go away."</b></summary>

**What to check.** Write down the two shapes as $(m \times k)(k \times n)$ before changing anything. A forgotten transpose of the keys gives $(n \times d_k)(n \times d_k)$, whose inner lengths $d_k$ and $n$ differ, unless $n$ happens to equal $d_k$, in which case it runs and computes the wrong thing. The program below reports both shapes, and then shows the product with the keys transposed:

```python
import math
import random


def checked_matmul(a, b):
    if len(a[0]) != len(b):
        raise ValueError(f"cannot multiply ({len(a)} x {len(a[0])}) by ({len(b)} x {len(b[0])}): inner lengths {len(a[0])} and {len(b)} differ")
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


Q = [[1.0] * 4 for _ in range(5)]          # 5 queries of width 4
K = [[1.0] * 4 for _ in range(5)]          # 5 keys of width 4
try:
    checked_matmul(Q, K)                    # forgot the transpose: (5 x 4)(5 x 4)
except ValueError as err:
    print("without the transpose:", err)
print("with the transpose, shape:", len(checked_matmul(Q, [list(r) for r in zip(*K)])), "x", len(checked_matmul(Q, [list(r) for r in zip(*K)])[0]))
```

```text
without the transpose: cannot multiply (5 x 4) by (5 x 4): inner lengths 4 and 5 differ
with the transpose, shape: 5 x 5
```

**The check:** test at least one case where $n \neq d_k$, so that a missing transpose cannot be hidden by a square shape, and assert the output shape $n \times n$.
</details>

<details>
<summary><b>Checkpoint 2: "After raising the head width from 64 to 512 the attention became almost one-hot and training stalled."</b></summary>

**What to check.** The size of the scores. For random vectors with unit variance the dot product has variance $d$, so a wider head has larger scores and a more peaked softmax. The program below measures the weight of the best key among 16 random keys, with and without dividing by $\sqrt{d}$:

```python
import math
import random

rng = random.Random(0)
print(f"\n{'d':>6} {'mean top weight, raw dots':>27} {'mean top weight, divided by sqrt(d)':>38}")
for d in (4, 64, 512):
    raw, scaled = [], []
    for _ in range(100):
        q = [rng.gauss(0, 1) for _ in range(d)]
        scores = [sum(a * b for a, b in zip(q, [rng.gauss(0, 1) for _ in range(d)])) for _ in range(16)]
        for out, div in ((raw, 1.0), (scaled, math.sqrt(d))):
            s = [v / div for v in scores]
            top = max(s)
            e = [math.exp(v - top) for v in s]
            out.append(1.0 / sum(e))        # the weight of the best key is exp(0) / sum
    print(f"{d:>6} {sum(raw) / 100:27.3f} {sum(scaled) / 100:38.3f}")
```

```text
     d   mean top weight, raw dots    mean top weight, divided by sqrt(d)
     4                       0.393                                  0.217
    64                       0.863                                  0.246
   512                       0.931                                  0.232
```

At $d = 512$ the best key takes 0.931 of the weight on average without scaling, and 0.232 with it; with 16 keys a uniform softmax would give each 0.0625. **The check:** print the mean top attention weight of your layers at initialisation. If it is near 1, the scores are too large for the softmax to have useful gradients, which is the reason the paper divides by $\sqrt{d_k}$ (Lesson 06).
</details>

<details>
<summary><b>Checkpoint 3: "The same prompt gives slightly different logits when the batch size changes."</b></summary>

**What to check.** Whether the difference is of the size that the order of additions alone can produce. In Section 3 the same 100,000 numbers summed in two orders in 32-bit arithmetic differed by about $7 \times 10^{-4}$ in a total of 36.7, a relative difference of about $2 \times 10^{-5}$. Different batch sizes can make a library split a long sum differently, so differences of that kind are expected and are not by themselves a bug. This lesson shows that the effect exists; it does not show that it is the cause in a given serving system. **The check:** run the same input twice at the same batch size and see whether the output is bit-identical; then compare across batch sizes and see whether the difference stays at the level of rounding (relative $10^{-5}$ to $10^{-7}$ for 32-bit numbers) or is larger. A larger difference points to something else, such as a different kernel or a different precision.
</details>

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
