# What Attention Actually Computes

> **Difficulty**: Intermediate | **Estimated Time**: 35m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Self-Attention:**
> **Each position's output is a weighted average of the vectors at all positions, with weights that come from how well they match.** It is a lookup that does not need an exact match: instead of returning one stored value, it returns a blend of all of them, weighted by similarity. And because the blend depends on the contents of the vectors and not on where they sit, bare self-attention cannot tell what order its inputs came in.

---

**The question this lesson answers.** What does one attention layer compute for each token, and what can it not see? After it you can compute a soft lookup and a small self-attention layer by hand, and show with numbers that shuffling the inputs only shuffles the outputs, which is the reason a Transformer needs a separate source of word order.

## 1. Visual Mental Models: A Lookup That Blends

A dictionary lookup takes a key and returns the value stored under exactly that key. **Attention is the same operation with the exactness removed.** The query is compared with every key by a dot product; the scores go through a softmax, which turns them into weights that are positive and sum to 1; and the answer is the weighted sum of the values:

$$\text{output} = \sum_i w_i \, v_i, \qquad w = \operatorname{softmax}(q \cdot k_1, \; q \cdot k_2, \; \dots)$$

```mermaid
flowchart TD
    Q["Query q"] --> S["Score against every key: q . k_i"]
    S --> W["Softmax: weights w_i, all positive, sum to 1"]
    W --> O["Output: sum of w_i times value v_i"]
```

In **self-attention** the queries, keys and values all come from the same sequence, so every position asks the question "which of the positions in this sequence matter for me?" and gets back a blend of them. This lesson uses the simplest version, where the query, key and value of a position are all the position's own vector. Lesson 04 separates the three roles with learned matrices.

**Why "soft" matters.** A hard lookup is not differentiable in the key: either the key matches or it does not, and a small change to the key changes nothing until it suddenly changes everything. A soft lookup returns a smooth function of the query and the keys, so a training signal can say "move this key a little closer to the query" and be heard. That is what lets the keys and queries be learned (Lesson 04) instead of being fixed by hand. The price is that the output is always a blend: even a well-matched query returns a little of every value, a fact the numbers of the next section make concrete.

<!-- play: genai-attention-map -->

A second picture shows the two ways order can get into the computation, which the lab of this lesson measures. Order is not in the dot products, so it has to be added to what goes in, or to which positions are allowed to see which:

```mermaid
flowchart TD
    A["Bare self-attention: contents only"] --> B["Shuffle the rows: outputs shuffle, nothing else"]
    A --> C["Add a position vector to each input row"]
    A --> D["Mask out some positions for each query"]
    C --> E["Outputs now depend on the order"]
    D --> E
```

---

## 2. Worked Example: A Soft Lookup, Then a Small Self-Attention

> [!NOTE]
> **A constructed example.** The vectors are made up so the arithmetic is easy to follow, and no trained model produced them. The numbers shown are printed by the program in Section 3.

**Soft lookup.** Three stored items have keys $[1, 0]$, $[0, 1]$ and $[0.5, 0.5]$ and values $[10, 0]$, $[0, 10]$ and $[5, 5]$. The query is $[4, 0]$, which matches the first key best. The scores are $4$, $0$ and $2$. The softmax of those scores is $[0.8668, 0.0159, 0.1173]$, so the output is $0.8668 \cdot [10, 0] + 0.0159 \cdot [0, 10] + 0.1173 \cdot [5, 5] = [9.255, 0.745]$. It is mostly the first value, with a little of the others mixed in. Multiplying the query by a number changes how sharp that is:

| Query multiplied by | Weight on key 0 |
| ---: | ---: |
| 0.25 | 0.5065 |
| 1 | 0.8668 |
| 4 | 0.9997 |

A small query gives a nearly even blend. A large one gives nearly the hard lookup of a dictionary. The size of the scores controls how sharp the attention is, which Lesson 06 returns to.

**Self-attention on three tokens.** Take three made-up token vectors, $x_0 = [1, 0]$, $x_1 = [0, 1]$, $x_2 = [1, 1]$, and let each play query, key and value. The score of position $i$ for position $j$ is $x_i \cdot x_j / \sqrt{2}$, with the $\sqrt{d}$ from Lesson 01. For position 0 the dot products are $1$, $0$ and $1$, the scores $0.7071$, $0$ and $0.7071$, and the weights $[0.4011, 0.1978, 0.4011]$. The output is $0.4011 \cdot x_0 + 0.1978 \cdot x_1 + 0.4011 \cdot x_2 = [0.8022, 0.5989]$. All three rows:

| Token asking | Weights on $x_0$, $x_1$, $x_2$ | Output |
| :--- | :--- | :--- |
| $x_0 = [1, 0]$ | 0.4011, 0.1978, 0.4011 | [0.8022, 0.5989] |
| $x_1 = [0, 1]$ | 0.1978, 0.4011, 0.4011 | [0.5989, 0.8022] |
| $x_2 = [1, 1]$ | 0.2483, 0.2483, 0.5035 | [0.7517, 0.7517] |

Each output is a blend of the three inputs, with more weight on the positions that line up with it, including itself.

**Shuffle the inputs.** Now feed the same three vectors in the order $x_2, x_0, x_1$. The program finds that the three output rows are the same three vectors as before, in the same shuffled order: the output for the token $[1, 0]$ is $[0.8022, 0.5989]$ wherever that token sits. The layer cannot see the order. In the notation of the next section, $\text{Attention}(PX) = P \, \text{Attention}(X)$ for a permutation matrix $P$, which is called **permutation equivariance**.

**Break the symmetry.** Two changes make the outputs depend on the order. Adding a made-up position vector to each row (0, then 0.5, then 1.0 in the first slot) before attention makes the shuffled run differ from the shuffled outputs by up to 0.6283. A causal mask alone, with no positions at all, differs by 0.5. The first is what the original Transformer does with positional encodings (Lessons 09 to 11); the second is a different route to the same effect, and Lesson 07 covers masks. Whether a trained network without positions actually exploits that route is a question about trained models, which this lesson does not answer.

---

## 3. Runnable Python Example: Soft Lookup and the Shuffle Test

The program uses only the standard library, so the Run button runs it in your browser. Output pasted from a run.

```python
import math


def softmax(row):
    top = max(row)
    e = [math.exp(v - top) for v in row]
    s = sum(e)
    return [v / s for v in e]


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


# 1. A hard lookup and a soft one
table = {"cat": [10.0, 0.0], "dog": [0.0, 10.0]}
print("hard lookup of 'cat':", table["cat"])

keys = [[1.0, 0.0], [0.0, 1.0], [0.5, 0.5]]
values = [[10.0, 0.0], [0.0, 10.0], [5.0, 5.0]]
query = [4.0, 0.0]
weights = softmax([dot(query, k) for k in keys])
soft = [sum(w * v[j] for w, v in zip(weights, values)) for j in range(2)]
print("soft lookup weights:", [round(w, 4) for w in weights], "-> output", [round(x, 3) for x in soft])
for scale in (0.25, 1, 4):
    w = softmax([dot([scale * c for c in query], k) for k in keys])
    print(f"  query times {scale:<4} weight on key 0: {w[0]:.4f}")


# 2. Self-attention with Q = K = V = X (no learned matrices yet), scores divided by sqrt(d)
def self_attention(x, causal=False):
    d = len(x[0])
    out, all_weights = [], []
    for i, qi in enumerate(x):
        scores = [dot(qi, kj) / math.sqrt(d) for kj in x]
        if causal:
            scores = [s if j <= i else -math.inf for j, s in enumerate(scores)]
        w = softmax(scores)
        all_weights.append(w)
        out.append([sum(w[j] * x[j][c] for j in range(len(x))) for c in range(d)])
    return all_weights, out


X = [[1.0, 0.0], [0.0, 1.0], [1.0, 1.0]]        # three made-up token vectors
W, Y = self_attention(X)
print("\nattention weights (row = the token asking):")
for row in W:
    print("  ", [round(w, 4) for w in row])
print("outputs:", [[round(v, 4) for v in row] for row in Y])

# 3. Shuffle the input rows: the outputs come out shuffled the same way
perm = [2, 0, 1]                                 # new row r is old row perm[r]
Xp = [X[p] for p in perm]
_, Yp = self_attention(Xp)
same = all(abs(Yp[r][c] - Y[perm[r]][c]) < 1e-12 for r in range(3) for c in range(2))
print("\nshuffled input gives the shuffled outputs:", same)

# 4. Add a position vector to each row and the symmetry is gone
pos = [[0.0, 0.0], [0.5, 0.0], [1.0, 0.0]]
add = lambda rows: [[a + b for a, b in zip(r, p)] for r, p in zip(rows, pos)]
_, Ya = self_attention(add(X))
_, Yb = self_attention(add(Xp))
gap = max(abs(Yb[r][c] - Ya[perm[r]][c]) for r in range(3) for c in range(2))
print("with positions added, largest gap after shuffling:", round(gap, 4))

# 5. A causal mask also breaks it, with no positions at all
_, Yc = self_attention(X, causal=True)
_, Ycp = self_attention(Xp, causal=True)
gap = max(abs(Ycp[r][c] - Yc[perm[r]][c]) for r in range(3) for c in range(2))
print("causal mask, no positions, largest gap after shuffling:", round(gap, 4))
```

**Output:**

```text
hard lookup of 'cat': [10.0, 0.0]
soft lookup weights: [0.8668, 0.0159, 0.1173] -> output [9.255, 0.745]
  query times 0.25 weight on key 0: 0.5065
  query times 1    weight on key 0: 0.8668
  query times 4    weight on key 0: 0.9997

attention weights (row = the token asking):
   [0.4011, 0.1978, 0.4011]
   [0.1978, 0.4011, 0.4011]
   [0.2483, 0.2483, 0.5035]
outputs: [[0.8022, 0.5989], [0.5989, 0.8022], [0.7517, 0.7517]]

shuffled input gives the shuffled outputs: True
with positions added, largest gap after shuffling: 0.6283
causal mask, no positions, largest gap after shuffling: 0.5
```

**A second program: random weights, words, and sharpness.** The first program used a hand-made table and identity projections. The second repeats the checks the way a practitioner would test a real layer, with random learned-size matrices ($d_{model} = 8$, $d_k = 4$, 6 tokens), and adds three things: a property test of the "weighted average" claim over 200 random layers, the "Alice paid Bob" example with named words, and the entropy of a row of weights as the scores are scaled. Standard library only (Run button).

```python
import math
import random

rng = random.Random(5)


def softmax(row):
    top = max(row)
    e = [math.exp(v - top) for v in row]
    s = sum(e)
    return [v / s for v in e]


def matmul(a, b):
    return [[sum(x * y for x, y in zip(row, col)) for col in zip(*b)] for row in a]


def attention(X, Wq, Wk, Wv, mask=False):
    Q, K, V = matmul(X, Wq), matmul(X, Wk), matmul(X, Wv)
    d = len(Q[0])
    out = []
    for i, q in enumerate(Q):
        s = [sum(a * b for a, b in zip(q, k)) / math.sqrt(d) for k in K]
        if mask:
            s = [v if j <= i else -math.inf for j, v in enumerate(s)]
        w = softmax(s)
        out.append([sum(w[j] * V[j][c] for j in range(len(V))) for c in range(len(V[0]))])
    return out


rand = lambda r, c: [[rng.gauss(0, 1) for _ in range(c)] for _ in range(r)]
n, dm, dk = 6, 8, 4
X, Wq, Wk, Wv = rand(n, dm), rand(dm, dk), rand(dm, dk), rand(dm, dk)

# 1. The shuffle test with random learned-size matrices, not hand-made ones
perm = [3, 0, 5, 1, 4, 2]
Y = attention(X, Wq, Wk, Wv)
Yp = attention([X[p] for p in perm], Wq, Wk, Wv)
gap = max(abs(Yp[r][c] - Y[perm[r]][c]) for r in range(n) for c in range(dk))
print("random weights, shuffled input gives shuffled output (gap below 1e-12):", gap < 1e-12)
Ym = attention(X, Wq, Wk, Wv, mask=True)
Ymp = attention([X[p] for p in perm], Wq, Wk, Wv, mask=True)
print(f"random weights, causal mask, shuffle gap: {max(abs(Ymp[r][c] - Ym[perm[r]][c]) for r in range(n) for c in range(dk)):.3f}")

# 2. Averaging the outputs over positions is invariant: the order of the rows disappears
mean = lambda Y: [sum(row[c] for row in Y) / len(Y) for c in range(len(Y[0]))]
print("mean of outputs, original vs shuffled:", max(abs(a - b) for a, b in zip(mean(Y), mean(Yp))) < 1e-12)

# 3. Every output is a weighted average, so each coordinate stays between the smallest and largest value
inside = True
for _ in range(200):
    Xr, a, b, c = rand(5, dm), rand(dm, dk), rand(dm, dk), rand(dm, dk)
    V = matmul(Xr, c)
    for row in attention(Xr, a, b, c):
        for col in range(dk):
            lo, hi = min(v[col] for v in V), max(v[col] for v in V)
            inside &= lo - 1e-9 <= row[col] <= hi + 1e-9
print("200 random layers: every output coordinate lies between the smallest and largest value:", inside)

# 4. Alice paid Bob / Bob paid Alice, with made-up 3-number word vectors and the identity as W
vec = {"alice": [1.0, 0.0, 0.5], "paid": [0.0, 1.0, 0.5], "bob": [0.2, 0.3, 1.0]}
I3 = [[1.0, 0, 0], [0, 1.0, 0], [0, 0, 1.0]]
s1, s2 = ["alice", "paid", "bob"], ["bob", "paid", "alice"]
o1 = dict(zip(s1, attention([vec[w] for w in s1], I3, I3, I3)))
o2 = dict(zip(s2, attention([vec[w] for w in s2], I3, I3, I3)))
print("\nper-word outputs identical in the two sentences:", all(max(abs(a - b) for a, b in zip(o1[w], o2[w])) < 1e-12 for w in vec))
pos = [[0.0, 0.0, 0.0], [0.5, 0.0, 0.0], [1.0, 0.0, 0.0]]
add = lambda ws: [[a + b for a, b in zip(vec[w], p)] for w, p in zip(ws, pos)]
p1 = dict(zip(s1, attention(add(s1), I3, I3, I3)))
p2 = dict(zip(s2, attention(add(s2), I3, I3, I3)))
print("alice, positions added, sentence 1:", [round(v, 3) for v in p1["alice"]])
print("alice, positions added, sentence 2:", [round(v, 3) for v in p2["alice"]])

# 5. Sharpness: entropy of the weights of one row as the scores are scaled (3 keys; the maximum is ln 3)
scores = [4.0, 0.0, 2.0]
print(f"\n{'scale':>6} {'weights':>26} {'entropy':>9}   (uniform = {math.log(3):.4f})")
for scale in (0.0, 0.25, 1, 4):
    w = softmax([scale * v for v in scores])
    ent = -sum(v * math.log(v) for v in w if v > 0)
    print(f"{scale:>6} {str([round(v, 3) for v in w]):>26} {ent:9.4f}")
```

**Output:**

```text
random weights, shuffled input gives shuffled output (gap below 1e-12): True
random weights, causal mask, shuffle gap: 6.957
mean of outputs, original vs shuffled: True
200 random layers: every output coordinate lies between the smallest and largest value: True

per-word outputs identical in the two sentences: True
alice, positions added, sentence 1: [0.962, 0.374, 0.713]
alice, positions added, sentence 2: [1.602, 0.167, 0.555]

 scale                    weights   entropy   (uniform = 1.0986)
   0.0      [0.333, 0.333, 0.333]    1.0986
  0.25      [0.506, 0.186, 0.307]    1.0202
     1      [0.867, 0.016, 0.117]    0.4411
     4            [1.0, 0.0, 0.0]    0.0030
```

Four things to read off. With random weights the shuffle test still holds (the gap is below $10^{-12}$), so the equivariance is not an accident of the hand-made matrices, and a causal mask alone gives a gap of 6.957 for these random weights. Averaging the output rows is invariant to the shuffle (`True`), which is the difference between equivariant and invariant. In 200 random layers every output coordinate stayed between the smallest and largest value being blended, which is what "weighted average" means. And in the word example each word's output is the same vector in "alice paid bob" and "bob paid alice" (`True`), while adding position vectors makes the output for "alice" differ: $[0.962, 0.374, 0.713]$ in the first sentence and $[1.602, 0.167, 0.555]$ in the second. The entropy rows say the same thing as the weights: scale 0 gives the uniform 1.0986 (the natural log of 3), scale 1 gives 0.4411, and scale 4 gives 0.0030, nearly a hard lookup.

---

## 5. Practical CLI Workflows

Both ways of putting order back, position vectors and masks, can be seen in the files of a real model. GPT-2 small stores a position table (`wpe.weight`, 1,024 rows of 768 numbers) and a causal mask for every layer (`h.0.attn.bias`, a $1024 \times 1024$ table). A `.safetensors` file starts with 8 bytes giving the length of a JSON header that says where each tensor starts, so one range request per tensor is enough to read just those two (about 4 MB and 3 MB), without downloading the model. It needs network access, so it is a plain code block.

```python
import json
import math
import struct
import urllib.request

url = "https://huggingface.co/openai-community/gpt2/resolve/main/model.safetensors"
def get(a, b):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"Range": f"bytes={a}-{b}"})).read()

n = struct.unpack("<Q", get(0, 7))[0]
header = json.loads(get(8, 7 + n))
base = 8 + n                                              # tensor offsets are counted from the end of the header

def tensor(name):
    info = header[name]
    lo, hi = info["data_offsets"]
    return struct.unpack(f"<{(hi - lo) // 4}f", get(base + lo, base + hi - 1))   # all F32

mask = tensor("h.0.attn.bias")                             # shape [1, 1, 1024, 1024]
size = 1024
lower = all(mask[i * size + j] == (1.0 if j <= i else 0.0) for i in range(size) for j in range(size))
print("h.0.attn.bias is exactly the lower-triangular 1/0 table:", lower)

wpe = tensor("wpe.weight")                                 # shape [1024, 768]
row = lambda i: wpe[i * 768:(i + 1) * 768]
cos = lambda a, b: sum(x * y for x, y in zip(a, b)) / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)))
print("position vectors: cosine of position 0 with")
for j in (1, 2, 10, 100, 1000):
    print(f"  position {j:>4}: {cos(row(0), row(j)):7.3f}")
print("every row is different from every other row at positions 0..4:",
      len({tuple(row(i)) for i in range(5)}) == 5)
```

```text
h.0.attn.bias is exactly the lower-triangular 1/0 table: True
position vectors: cosine of position 0 with
  position    1:   0.524
  position    2:   0.502
  position   10:   0.444
  position  100:   0.299
  position 1000:  -0.218
every row is different from every other row at positions 0..4: True
```

The first line shows that the mask stored in GPT-2's first layer is exactly the lower-triangular table of ones and zeros: position $i$ may look at position $j$ only when $j \le i$ (Lesson 07 is about masks). The rest shows learned position vectors: nothing in the table is hand-made, and the vector of position 0 has a cosine of 0.524 with position 1, falling to 0.299 at position 100 and -0.218 at position 1,000. Nearby positions are more alike than distant ones, and every row is different, which is exactly the symmetry-breaking the lesson argues a Transformer needs. (A cosine is only a summary of two vectors; this does not show how attention uses them.)

---

---

## 4. Why Shuffling Only Shuffles: the Proof

Let $X$ have $n$ rows and let $P$ be a permutation matrix (one 1 in each row and column, $P^T P = I$). Bare self-attention is

$$\text{Attention}(X) = \operatorname{softmax}\!\left(\frac{(X W_Q)(X W_K)^T}{\sqrt{d_k}}\right)(X W_V)$$

Feed $PX$ instead:

1. **Projections.** $(PX) W_Q = P (X W_Q) = PQ$, and likewise $PK$ and $PV$. A row-wise projection just moves with the rows.
2. **Scores.** $(PQ)(PK)^T = P \, Q K^T P^T = P S P^T$: the score table has its rows and its columns shuffled in the same way.
3. **Softmax.** The softmax acts on each row separately, so it commutes with both shuffles: $\operatorname{softmax}(P S P^T) = P \operatorname{softmax}(S) P^T$.
4. **Output.** $\left(P \operatorname{softmax}(S) P^T\right)(P V) = P \operatorname{softmax}(S) (P^T P) V = P \operatorname{softmax}(S) V$.

So $\text{Attention}(PX) = P \, \text{Attention}(X)$: the shuffled input gives the shuffled output. Two things the proof needs: every position uses the same $W_Q$, $W_K$, $W_V$, and nothing in the scores depends on a position's index.

What it means for text: with embeddings alone, "Alice paid Bob" and "Bob paid Alice" contain the same three vectors, so each token's output vector is the same in both sentences. The two sentences differ only in the order of the rows, and a layer that is equivariant never looks at that order. Anything that makes the model care about order has to be added.

---

## Going deeper: costs, and what the exact claim is

**Costs.** For $n$ positions of width $d$ the score table has $n^2$ entries (each a dot product of length $d$) and the weighted sum is a second $n \times n$ by $n \times d$ product, so one head spends about $2 n^2 d$ multiply-adds on these two steps, on top of the projections. For the 3-token example that is $2 \cdot 9 \cdot 2 = 36$.

**Equivariant is not invariant.** Equivariance says the output moves with the input. Invariance would say the output does not change at all. A layer that is equivariant keeps one output per position, so a model that wants a single answer (a class label, say) must combine positions at the end, for instance by averaging, which would then be invariant. That is a design choice outside the layer.

**Order matters in practice.** The proof is about a bare layer. Complete language models have positions and causal masks, and their behaviour does depend on order, sometimes strongly. Lu et al. ([arXiv:2104.08786](https://arxiv.org/abs/2104.08786)) showed that the order of the few-shot examples in a prompt "can make the difference between near state-of-the-art and random guess performance", that this appears across model sizes, and that a good order for one model does not transfer to another. An engineer who assumes that example order does not matter because attention reaches every token is wrong.

---

## Hands-on lab: shuffle, shift, and mask

**Goal.** By the end you will have confirmed the shuffle test on vectors of your own, measured how much a position vector and a causal mask each break it, found what makes the soft lookup sharp, and read a real model's mask and position vectors from its file.

**Setup.** Python 3, standard library only for steps 1 to 3 (Run button); step 4 needs network access. Programs: the two of Section 3 and `gpt2_tensors.py` of Section 5.

### Step 1: Run it, then use your own vectors

Run the first program: the output should match the one printed above exactly. Then replace `X` with four vectors of your own (three numbers each; change the position list to four rows of three numbers), pick a permutation of four rows and check that the shuffle test still prints `True`. Here is a quick way to check one made-up case (a different 3-token input, not the lesson's):

```python
import math
def attend(x):
    d = len(x[0])
    out = []
    for q in x:
        s = [sum(a * b for a, b in zip(q, k)) / math.sqrt(d) for k in x]
        m = max(s); e = [math.exp(v - m) for v in s]; t = sum(e)
        out.append([round(sum(e[j] / t * x[j][c] for j in range(len(x))), 4) for c in range(d)])
    return out
print(attend([[2.0, 0.0], [0.0, 1.0], [1.0, 1.0]]))
print(attend([[1.0, 1.0], [2.0, 0.0], [0.0, 1.0]]))
```

```text
[[1.7225, 0.2321], [0.7967, 0.8022], [1.2033, 0.5989]]
[[1.2033, 0.5989], [1.7225, 0.2321], [0.7967, 0.8022]]
```

The second call has the same three tokens in a different order, and its three output rows are the same three vectors as the first call's, in the same new order.

### Step 2: Remove the scaling

Delete the division by `math.sqrt(d)` in `self_attention` and compare the attention weights with the table of Section 2. The test still prints `True`: scaling is a property of the scores, not of the order. The weights become sharper, because the scores are larger.

### Step 3: Sharpen

Scale all three vectors of `X` by 3 and look at the weights. They move towards a hard lookup: in the second program the entropy at scale 4 was 0.0030 against 1.0986 for uniform weights. Find, by trying scales between 1 and 4, the one at which the weight on the best key first exceeds 0.95 (for the scores $[4, 0, 2]$ of the soft-lookup example).

```python
import math
scores = [4.0, 0.0, 2.0]
for scale in (1.0, 1.5, 2.0, 2.5):
    e = [math.exp(scale * v) for v in scores]
    print(scale, round(e[0] / sum(e), 4))
```

```text
1.0 0.8668
1.5 0.9503
2.0 0.9817
2.5 0.9933
```

The weight on the best key passes 0.95 between 1.0 and 1.5: at scale 1.5 it is 0.9503, just above.

### Step 4: Read a real model

Run `gpt2_tensors.py` of Section 5 and check that the mask is lower-triangular and that the cosines of position 0 with positions 1, 2, 10, 100 and 1,000 fall from 0.524 to -0.218. Change the `0` in `row(0)` to `5` and predict whether the cosine with position 6 is larger or smaller than the cosine with position 105. (Larger: 0.996 for position 6 against 0.315 for position 105. Position 0 itself is less like its neighbour, at 0.524, than position 5 is like position 6.)

### Change one thing and predict

Replace the position vectors with all zeros. **Before you run it**, predict the "largest gap" printed after shuffling in step 4 of the first program.

<details>
<summary>Answer</summary>

It becomes 0 (up to rounding, so printed as 0.0). Adding zeros changes nothing, so the layer is bare self-attention again and the shuffle test passes. The 0.6283 in the lesson comes entirely from the position vectors: attention gave the same token different outputs only because the vectors fed in already differed by position.
</details>

### Stretch

Take the sequence $[1, 0]$, $[0, 1]$, $[1, 0]$, in which the first and last tokens are identical. Without positions and without a mask, can attention give those two tokens different outputs? Test it, then add a causal mask and test again. No solution is given.

### What you should have noticed

The output of attention is a blend, and the blend depends on contents only. Anything that is sensitive to order has to be put into the inputs (position vectors) or into the structure of the layer (a mask), and a real model's file shows both: a learned table of position vectors and a lower-triangular mask. Neither of these changes the fact that the layer reaches every allowed position in one hop.

---

## 6. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run for each. None is an incident report.

<details>
<summary><b>Checkpoint 1: "We changed the order of the five few-shot examples in the prompt and accuracy moved. Attention sees every token, so why does order matter?"</b></summary>

**What to check.** That the model is not bare attention. A complete language model has position information and, for decoders, a causal mask, so its output depends on order, as the lab's position and mask runs show. Lu et al. ([arXiv:2104.08786](https://arxiv.org/abs/2104.08786)) report that example order can separate near state-of-the-art from random-guess performance, that this persists across model sizes, and that a good order for one model does not transfer to another. **The check:** with 5 examples there are $5! = 120$ orderings; evaluate a sample of them (say 20) on a validation set, report the spread of accuracy, and do not pick an order on the test set. If the spread is small for your task and model, order is not your problem; if it is large, choose and evaluate the order like any other hyperparameter.
</details>

<details>
<summary><b>Checkpoint 2: "Our custom attention layer gives the same answer for a sentence and its reversal. Is that a bug?"</b></summary>

**What to check.** Whether the layer is meant to be bare. If it is the only order-aware thing in the model, yes; the second program shows that a random bare layer passes the shuffle test with a gap below $10^{-12}$, so a layer without positions or a mask will behave this way. If it is inside a model that adds positions before it, the layer is fine and the question is whether the positions reach it. **The check:** write the shuffle test as a unit test on the whole model: feed a sentence and a permutation of it, and assert that the outputs are *not* a permutation of each other (the program's `gap < 1e-12` flipped). A model that fails this test has lost its position information somewhere, for instance a position addition that was removed in a refactor.
</details>

<details>
<summary><b>Checkpoint 3: "An attention head looks almost uniform on our data. Is it doing anything?"</b></summary>

**What to check.** The entropy of its weights against the uniform value $\ln n$. In the second program, scale 0 gives the uniform 1.0986 for 3 keys, and an entropy near that means the output is close to the plain average of the values. Entropy near 0 means a near-hard lookup. Neither is wrong by itself: a head that averages is a legitimate operation, and a head that points at one position is another. **The check:** compute the mean entropy per head on a batch of your real inputs and compare it to $\ln n$; a head whose weights stay at $\ln n$ for every input, and whose output barely changes when its input changes, is a candidate for removal or for a closer look at its scores. This lesson does not claim that heads of trained models fall into these classes, only that the two quantities are cheap to measure.
</details>

---

## Key takeaways

- **What does an attention layer compute for one position?** A weighted average of the value vectors of all positions, with weights from a softmax over the dot products of its query with every key.
- **How is attention like a dictionary lookup?** It returns stored values for a query, but blends them by similarity instead of requiring an exact key: with scores 4, 0 and 2 the weights were 0.8668, 0.0159 and 0.1173.
- **What controls how sharp the lookup is?** The size of the scores: multiplying the query by 0.25, 1 and 4 moved the weight on the best key from 0.5065 to 0.8668 to 0.9997.
- **What is permutation equivariance?** Shuffling the input rows shuffles the output rows in the same way and changes nothing else; the lab shows the shuffle test printing True.
- **Why does a Transformer need positional information?** Because bare attention gives each token the same output wherever it sits, so "Alice paid Bob" and "Bob paid Alice" would be indistinguishable to it; position vectors broke the symmetry by up to 0.6283 in the lab.
- **Does the order of few-shot examples matter?** Yes in complete models: Lu et al. found that example order can separate near state-of-the-art from random-guess performance.

## Glossary: terms in one line

- **soft lookup**: returning a similarity-weighted blend of stored values instead of one exact match.
- **softmax**: turns a list of scores into positive weights that sum to 1.
- **self-attention**: attention whose queries, keys and values all come from the same sequence.
- **permutation equivariance**: shuffling the input rows shuffles the output rows the same way.
- **permutation matrix**: a square matrix with one 1 in each row and column that reorders the rows of whatever it multiplies.
- **causal mask**: a mask that stops each position from attending to later positions.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - Section 3.2: attention as a mapping from a query and key-value pairs to a weighted sum of values.
- [Fantastically Ordered Prompts and Where to Find Them (Lu et al., 2021)](https://arxiv.org/abs/2104.08786) - how few-shot performance depends on the order of the examples.

---

## Next

Continue to **[04-queries-keys-and-values](../04-queries-keys-and-values/README.md)** to see how three learned matrices give each position separate query, key and value roles.
