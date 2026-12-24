# Rotary Position Embeddings (RoPE)

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

**The question this lesson answers.** How can the score between a query and a key depend on how far apart the two tokens are, without adding position vectors to the embeddings? After this lesson you can apply a rotary embedding by hand, show that the score depends only on the offset, and say what happens to the angles when the context is extended.

> [!TIP]
> **The Golden Rule of Rotary Position Embeddings:**
> **Rotate the query and the key, each by its own position, and the score sees only the difference.** Treat each pair of coordinates of a query or key as a point in a plane and rotate it by an angle proportional to the token's position. A dot product of two rotated vectors depends on the difference of the two angles, so $\langle R_m q, R_n k \rangle = q^\top R_{n-m} k$: only the offset $n - m$ enters.

---

## 1. Visual Mental Models: Rotate, Then Dot

The method comes from [RoFormer](https://arxiv.org/abs/2104.09864) (Su et al.). In the authors' words (introduction), RoPE "encodes the absolute position with a rotation matrix and meanwhile incorporates the explicit relative position dependency in self-attention formulation". Two points to keep apart. The rotation is *multiplicative* (the vector is turned, not shifted by an added vector), and it is applied to the queries and keys, not to the token embeddings or the values.

```mermaid
flowchart TD
    Q["Query q of the token at position m"] --> RQ["Rotate each coordinate pair of q by m times its own speed"]
    K["Key k of the token at position n"] --> RK["Rotate each coordinate pair of k by n times its own speed"]
    RQ --> Dot["Dot product"]
    RK --> Dot
    Dot --> Score["Score depends on n minus m only"]
```

Where it sits in a layer: after the projections, before the scores, and only on two of the three:

```mermaid
flowchart TD
    X["Hidden vector of the token"] --> Proj["Project to query, key and value"]
    Proj --> Rot["Rotate the query and the key by the token's position"]
    Proj --> Val["Value passes through unchanged"]
    Rot --> Score["Scores, softmax, weighted sum of the values"]
    Val --> Score
```

For a head of width $d$ the coordinates are grouped in $d/2$ pairs. Pair $i$ is rotated by the angle $pos \cdot \theta_i$, and the paper sets $\theta_i = 10000^{-2(i-1)/d}$ for $i = 1, \dots, d/2$ (counting pairs from 1; counted from 0 this is $10000^{-2i/d}$, the same frequencies as in the sinusoidal encoding of Lesson 10):

$$\begin{bmatrix} q'_{2i} \\ q'_{2i+1} \end{bmatrix} = \begin{bmatrix} \cos(m\theta_i) & -\sin(m\theta_i) \\ \sin(m\theta_i) & \cos(m\theta_i) \end{bmatrix} \begin{bmatrix} q_{2i} \\ q_{2i+1} \end{bmatrix}$$

Since rotation matrices satisfy $R_m^\top R_n = R_{n-m}$:

$$\langle R_m q,\, R_n k \rangle = q^\top R_m^\top R_n k = q^\top R_{n-m}\, k$$

A rotation does not change a vector's length, so RoPE changes the direction of $q$ and $k$ and leaves their norms alone. The matrix is sparse (block diagonal), so it is applied pair by pair instead of by a full matrix product.

---

## 2. Worked Example: One Pair, by Hand

> [!NOTE]
> **A constructed example, not a real incident.** The older version of this lesson told of a serving outage with perplexity figures, and a context-scaling formula that did not match the methods it named; none of it could be checked and it has been removed. Everything below comes from the programs in this lesson.

Take one pair with $\theta = 0.3$, a query $q = (1.0, 0.5)$ and a key $k = (0.3, -0.8)$. Put them 3 positions apart. The score is $q^\top R_{3\theta} k$ with $3\theta = 0.9$, and $\cos 0.9 = 0.6216$, $\sin 0.9 = 0.7833$:

$$R_{0.9}\, k = (0.3 \cdot 0.6216 + 0.8 \cdot 0.7833,\; 0.3 \cdot 0.7833 - 0.8 \cdot 0.6216) = (0.8131,\; -0.2623) \qquad q \cdot R_{0.9}\, k = 0.8131 - 0.1312 = 0.6820$$

Doing it the long way, rotating $q$ by $m\theta$ and $k$ by $n\theta$ for $(m, n) = (0, 3)$, $(10, 13)$ and $(100, 103)$ gives 0.682000 each time. The rotated query also has the same length as the original, 1.118034, at every position.

For a whole head the contrast with added positions is clear. With one random query and key of width 8, three positions apart:

| $(m, n)$ | RoPE score | Score after adding sinusoidal vectors |
| :--- | :--- | :--- |
| (0, 3) | 3.397155 | -3.744333 |
| (10, 13) | 3.397155 | -2.357111 |
| (100, 103) | 3.397155 | -1.604994 |
| (1000, 1003) | 3.397155 | -3.657666 |

The added-vector version is the cross-term effect of Lesson 10, without projections, on raw $q$ and $k$. RoPE's score is the same to every printed digit at every position. This shows the property of the formula, not that RoPE gives a better model; the evidence for that is in the papers.

<!-- play: genai-rope -->

---

## 3. Runnable Python Example: Rotation, Offsets, Layouts and Angles

The program uses only the standard library, so the Run button on it runs it in your browser. Part 1 is the hand example, part 2 the table above, part 3 the score as the offset grows, part 4 two ways of arranging the pairs in memory, parts 5 and 6 what longer contexts do to the angles. The output shown was pasted from a run.

### Python (`rotary_embeddings.py`)

```python
import math
import random

random.seed(2)


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def rope(vec, pos, base=10000.0):
    """Rotate each pair (vec[2i], vec[2i+1]) by the angle pos * base^(-2i/d)."""
    d = len(vec)
    out = []
    for i in range(d // 2):
        angle = pos * base ** (-2 * i / d)
        x, y = vec[2 * i], vec[2 * i + 1]
        out += [x * math.cos(angle) - y * math.sin(angle), x * math.sin(angle) + y * math.cos(angle)]
    return out


def sinusoidal(pos, d):
    row = []
    for i in range(d // 2):
        angle = pos / 10000 ** (2 * i / d)
        row += [math.sin(angle), math.cos(angle)]
    return row


# 1. One pair, one angle. Rotating the query by m*theta and the key by n*theta.
def rotate(v, angle):
    return [v[0] * math.cos(angle) - v[1] * math.sin(angle), v[0] * math.sin(angle) + v[1] * math.cos(angle)]


q2, k2, theta = (1.0, 0.5), (0.3, -0.8), 0.3
print("1. a single 2D pair, theta = 0.3: (R_m q) . (R_n k) for pairs with n - m = 3")
for m, n in ((0, 3), (10, 13), (100, 103)):
    a, b = rotate(q2, m * theta), rotate(k2, n * theta)
    print(f"   m = {m:>3}, n = {n:>3}: {dot(a, b):.6f}   (length of rotated q: {math.hypot(*a):.6f}, original {math.hypot(*q2):.6f})")

# 2. A full head (d = 8): rotation against adding a sinusoidal vector, for pairs of positions 3 apart.
d = 8
q = [random.gauss(0, 1) for _ in range(d)]
k = [random.gauss(0, 1) for _ in range(d)]
print("\n2. head width 8, one q and one k, positions 3 apart")
print(f"   {'(m, n)':>11} {'RoPE score':>11} {'added-PE score':>15}")
for m, n in ((0, 3), (10, 13), (100, 103), (1000, 1003)):
    rope_score = dot(rope(q, m), rope(k, n))
    add_score = dot([a + b for a, b in zip(q, sinusoidal(m, d))], [a + b for a, b in zip(k, sinusoidal(n, d))])
    print(f"   {str((m, n)):>11} {rope_score:>11.6f} {add_score:>15.6f}")

# 3. The score as the offset grows, for one fixed pair of vectors at head width 64.
d = 64
q = [random.gauss(0, 1) for _ in range(d)]
print("\n3. head width 64, k = q: score(offset) / score(0), position of q fixed at 0")
base = dot(rope(q, 0), rope(q, 0))
print("   " + "  ".join(f"{off}: {dot(rope(q, 0), rope(q, off)) / base:5.2f}" for off in (0, 1, 2, 4, 8, 16, 32, 64, 128, 512)))

# 4. Two layouts of the same maths: pairs (2i, 2i+1), or pairs (i, i + d/2).
def rope_halves(vec, pos, base=10000.0):
    d = len(vec)
    out = [0.0] * d
    for i in range(d // 2):
        angle = pos * base ** (-2 * i / d)
        x, y = vec[i], vec[i + d // 2]
        out[i], out[i + d // 2] = x * math.cos(angle) - y * math.sin(angle), x * math.sin(angle) + y * math.cos(angle)
    return out


def to_halves(vec):
    return vec[0::2] + vec[1::2]


d = 16
q = [random.gauss(0, 1) for _ in range(d)]
k = [random.gauss(0, 1) for _ in range(d)]
a = dot(rope(q, 7), rope(k, 19))
b = dot(rope_halves(to_halves(q), 7), rope_halves(to_halves(k), 19))
print(f"\n4. interleaved pairs: {a:.9f}   half-split pairs on the regrouped vectors: {b:.9f}   difference {abs(a - b):.1e}")
c = dot(rope_halves(q, 7), rope_halves(k, 19))
print(f"   half-split code applied to the interleaved vectors by mistake: {c:.9f}")

# 5. Which pairs have completed a full turn within the training length?
print("\n5. head width 128: pairs whose angle reaches 2 pi within the first 4096 positions")
for base in (10000, 500000):
    done = sum(1 for i in range(64) if 4096 * base ** (-2 * i / 128) >= 2 * math.pi)
    longest = 2 * math.pi * base ** (126 / 128)
    print(f"   base {base:>6}: {done} of 64 pairs, longest wavelength {longest:,.0f}")

# 6. Running a model trained on 4096 positions at 8192: the angle each pair has to take.
print("\n6. head width 128, base 10000: largest angle (radians) a pair reaches")
print(f"   {'pair':>5} {'seen in training':>17} {'at 8192, as is':>15} {'at 8192, positions halved':>26}")
for i in (0, 16, 32, 48, 63):
    omega = 10000 ** (-2 * i / 128)
    print(f"   {i:>5} {4095 * omega:>17.4f} {8191 * omega:>15.4f} {8191 / 2 * omega:>26.4f}")
```

**Output:**

```text
1. a single 2D pair, theta = 0.3: (R_m q) . (R_n k) for pairs with n - m = 3
   m =   0, n =   3: 0.682000   (length of rotated q: 1.118034, original 1.118034)
   m =  10, n =  13: 0.682000   (length of rotated q: 1.118034, original 1.118034)
   m = 100, n = 103: 0.682000   (length of rotated q: 1.118034, original 1.118034)

2. head width 8, one q and one k, positions 3 apart
        (m, n)  RoPE score  added-PE score
        (0, 3)    3.397155       -3.744333
      (10, 13)    3.397155       -2.357111
    (100, 103)    3.397155       -1.604994
   (1000, 1003)    3.397155       -3.657666

3. head width 64, k = q: score(offset) / score(0), position of q fixed at 0
   0:  1.00  1:  0.98  2:  0.94  4:  0.88  8:  0.77  16:  0.67  32:  0.39  64:  0.51  128:  0.40  512:  0.16

4. interleaved pairs: -0.428344553   half-split pairs on the regrouped vectors: -0.428344553   difference 0.0e+00
   half-split code applied to the interleaved vectors by mistake: 0.346617874

5. head width 128: pairs whose angle reaches 2 pi within the first 4096 positions
   base  10000: 46 of 64 pairs, longest wavelength 54,410
   base 500000: 32 of 64 pairs, longest wavelength 2,559,196

6. head width 128, base 10000: largest angle (radians) a pair reaches
    pair  seen in training  at 8192, as is  at 8192, positions halved
       0         4095.0000       8191.0000                  4095.5000
      16          409.5000        819.1000                   409.5500
      32           40.9500         81.9100                    40.9550
      48            4.0950          8.1910                     4.0955
      63            0.4729          0.9459                     0.4729
```

Reading it:

- **Part 3.** For a query paired with itself the score, divided by its value at offset 0, falls from 1.00 to 0.98, 0.88, 0.77 and 0.67 at offsets 1, 4, 8 and 16, and is 0.16 at offset 512. It does not fall monotonically (0.39 at 32, 0.51 at 64), and this is one random vector. The paper proves a decay property for an upper bound, which is not the same as every score decaying; do not read part 3 as a guarantee.
- **Part 4.** Two ways of laying out the pairs, neighbours (0, 1), (2, 3), ... or halves (0, $d/2$), (1, $d/2 + 1$), ..., give the same score (difference 0.0) if the vector is regrouped to match. Using the half-split code on a vector in the neighbour layout gives 0.346618 instead of -0.428345. The two layouts are the same mathematics, but a checkpoint's weights and the code that rotates them must agree on the layout.
- **Part 5.** At head width 128 and base 10,000, 46 of the 64 pairs complete a full turn within the first 4,096 positions, so 18 do not; with base 500,000, which the Llama 3 paper reports, 32 do. The longest wavelength grows from 54,410 to 2,559,196 positions.
- **Part 6.** The slow pairs are where an extension runs into angles never seen in training. Pair 63 reached at most 0.4729 radians in training; at position 8191 it needs 0.9459. Halving the positions brings it back to 0.4729.

## 4. Practical CLI Workflows: RoPE in a Real Model's Config and in the Library's Code

**Step A: what the config fixes.** In a RoPE model the position scheme is two numbers in `config.json`: the base frequency `rope_theta` and the context length `max_position_embeddings`. With the head width they decide every wavelength. The program reads two public configs and counts how many of the pairs turn fully within the stated context:

```python
import json
import math
import urllib.request

print(f"{'model':<30} {'head':>5} {'theta':>9} {'context':>8} {'pairs that turn fully within it':>32} {'longest wavelength':>19}")
for repo in ("NousResearch/Meta-Llama-3-8B", "mistralai/Mistral-7B-v0.1"):
    url = f"https://huggingface.co/{repo}/resolve/main/config.json"
    cfg = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "lesson-check"}), timeout=60))
    head = cfg["hidden_size"] // cfg["num_attention_heads"]
    theta, context = cfg["rope_theta"], cfg["max_position_embeddings"]
    wavelengths = [2 * math.pi * theta ** (2 * i / head) for i in range(head // 2)]
    full = sum(1 for w in wavelengths if w <= context)
    print(f"{repo:<30} {head:>5} {theta:>9,.0f} {context:>8,} {full:>20} of {head // 2:<3} pairs {wavelengths[-1]:>19,.0f}")
```

**Output:**

```text
model                           head     theta  context  pairs that turn fully within it  longest wavelength
NousResearch/Meta-Llama-3-8B     128   500,000    8,192                   35 of 64  pairs           2,559,196
mistralai/Mistral-7B-v0.1        128    10,000   32,768                   60 of 64  pairs              54,410
```

Mistral 7B (base 10,000, 32,768 positions) has 60 of its 64 pairs completing at least one full turn inside its context, so only the four slowest pairs ever see a partial turn. Llama 3 8B (base 500,000, 8,192 positions) has 35 of 64: roughly half of its pairs rotate through less than a full turn over the whole context, and its slowest wavelength is 2,559,196 positions. This is the lesson of Part 5 in practice: a large base turns the slow pairs into something close to a coarse distance ruler instead of a clock. Which design is better is not something these counts can tell; they only show that the two models made different choices.

**Step B: run the library's own code.** The check below needs `torch` and `transformers`. It builds the rotary module of the Llama implementation from the real Llama 3 8B configuration, applies it to one random query and key of the real head width (128), and tests the three properties of this lesson on the library's output:

```python
# Needs torch and transformers (pip install torch transformers). Runs the library's own Llama rotary code with the real Llama 3 8B config.
import math

import torch
from transformers import LlamaConfig
from transformers.models.llama.modeling_llama import LlamaRotaryEmbedding, apply_rotary_pos_emb

cfg = LlamaConfig.from_pretrained("NousResearch/Meta-Llama-3-8B")
rope = LlamaRotaryEmbedding(cfg)
head = cfg.hidden_size // cfg.num_attention_heads
print(f"head width {head}, rope_theta {cfg.rope_parameters['rope_theta']:,.0f}, pairs {len(rope.inv_freq)}, "
      f"fastest speed {rope.inv_freq[0].item():.4f}, slowest speed {rope.inv_freq[-1].item():.3e}")

torch.manual_seed(0)
q = torch.randn(1, 1, 1, head)                       # one query and one key vector of the real head width
k = torch.randn(1, 1, 1, head)


def rotated(vec, pos):
    ids = torch.tensor([[pos]])
    cos, sin = rope(vec, ids)
    return apply_rotary_pos_emb(vec, vec, cos, sin)[0].flatten().double()


print("score of (R_m q) . (R_n k) for pairs 7 apart, from the library code:")
for m, n in ((0, 7), (10, 17), (1000, 1007), (8000, 8007)):
    print(f"   m = {m:>5}, n = {n:>5}: {torch.dot(rotated(q, m), rotated(k, n)).item():.5f}")
print(f"length of q before {q.double().norm().item():.5f}, after rotation to position 8000 {rotated(q, 8000).norm().item():.5f}")


def mine(vec, pos, base):
    """The interleaved formula of this lesson: pair (2i, 2i+1) turned by pos * base^(-2i/d)."""
    out = []
    for i in range(len(vec) // 2):
        a = pos * base ** (-2 * i / len(vec))
        x, y = vec[2 * i], vec[2 * i + 1]
        out += [x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a)]
    return out


base = cfg.rope_parameters["rope_theta"]
qa, ka = q.flatten().double().tolist(), k.flatten().double().tolist()
library = torch.dot(rotated(q, 100), rotated(k, 107)).item()
as_is = sum(a * b for a, b in zip(mine(qa, 100, base), mine(ka, 107, base)))
pair_up = lambda v: [x for i in range(len(v) // 2) for x in (v[i], v[i + len(v) // 2])]     # put coordinates (i, i + d/2) next to each other
paired = sum(a * b for a, b in zip(mine(pair_up(qa), 100, base), mine(pair_up(ka), 107, base)))
print(f"positions (100, 107), the same q and k:")
print(f"   library (pairs i and i + d/2):                      {library:.5f}")
print(f"   interleaved formula on the vectors as they are:      {as_is:.5f}")
print(f"   interleaved formula after pairing i with i + d/2:    {paired:.5f}")
```

**Output:**

```text
head width 128, rope_theta 500,000, pairs 64, fastest speed 1.0000, slowest speed 2.455e-06
score of (R_m q) . (R_n k) for pairs 7 apart, from the library code:
   m =     0, n =     7: 4.43793
   m =    10, n =    17: 4.43792
   m =  1000, n =  1007: 4.43795
   m =  8000, n =  8007: 4.43793
length of q before 11.76874, after rotation to position 8000 11.76874
positions (100, 107), the same q and k:
   library (pairs i and i + d/2):                      4.43793
   interleaved formula on the vectors as they are:      11.95757
   interleaved formula after pairing i with i + d/2:    4.43793
```

The configuration gives 64 pairs with speeds from 1.0000 down to $2.455 \times 10^{-6}$ and `rope_theta` of 500,000. The score of the rotated query and key is 4.43793 for four pairs of positions seven apart, from positions 0 and 7 to 8,000 and 8,007: the four numbers agree to the fifth decimal (the last digit moves because the library works in 32-bit numbers), so the offset-only property holds in the real code. The length of the query is 11.76874 before and after rotation to position 8,000.

The last three lines settle a question the lesson left open. The library's rotation pairs coordinate $i$ with coordinate $i + d/2$ (its `rotate_half` helper splits the vector into two halves), not neighbouring coordinates. Applying the interleaved formula of this lesson to the vectors as they are gives 11.95757 and the library gives 4.43793, which is the layout mismatch of Part 4 happening on real code and real width. After the interleaved formula is applied to the vectors paired the library's way, the two agree to the printed digits (4.43793 against 4.43793). The consequence for a practitioner: weights trained with one pairing must be used with the same pairing, and a converted checkpoint that mixes the two produces wrong scores with no error message. The statement is about the installed library version; other implementations may pair differently, and the check above is the way to find out.

---

## Going deeper: extending the context, and what is and is not established

**Why the pairs differ.** The fast pairs complete many turns within the training length, so they have seen every phase; the slow pairs may cover only part of a turn (part 5: 18 of 64 at base 10,000 and a 4,096 context). Run at a longer length, the slow pairs reach angles never seen. [Position Interpolation](https://arxiv.org/abs/2306.15595) (Chen et al., 2023) says that extrapolating beyond the trained length "may lead to catastrophically high attention scores", and so linearly scales the position indices down to the original range instead (part 6, last column) with a short fine-tune. Lab step 2 shows why that works mathematically for non-integer positions: the score is a function of the offset, which can be any real number. [YaRN](https://arxiv.org/abs/2309.00071) (Peng et al., 2023) is a different method of extending RoPE models; its abstract reports needing 10 times fewer tokens and 2.5 times fewer training steps than earlier methods. This lesson does not reproduce either method and does not state their exact formulas.

**Changing the base.** The Llama 3 paper reports raising the RoPE base frequency to 500,000 to better support longer contexts. Part 5 shows what that does to the wavelengths: the slowest pair's wavelength grows about 47 times, from 54,410 to 2,559,196.

**Keys and caching.** A key is rotated at its own position and that position never changes, so a rotated key can be stored in the key-value cache once and used for every later query. This follows from the formula; it is not a statement about any particular library's code.

**The rotation is a choice, not the only way.** Lesson 09 listed learned tables, added sinusoids and distance biases beside RoPE. RoPE puts the relative form into the score by construction (part 2), while an added vector leaves the model to learn it. The papers compare these on specific tasks, and the Kazemnejad et al. study (Lesson 09) found that on its length-generalization tasks RoPE was among the encodings that did not do well; so "RoPE is used by Llama 3" is a fact, and "RoPE is best" is not one.

**One honest limit.** Everything in the parts above is a statement about the formula. How well a trained model uses distant tokens is an empirical question that these programs do not measure.

---

## Hands-on lab: Verify, Interpolate, Mix Up the Layout

**Goal.** By the end you will have checked the hand example in code, shown that fractional positions work, and seen what happens if only the query is rotated.

**Setup.** All programs are standard-library Python (Run button). Outputs were pasted from runs.

### Step 1: Check the hand example

```python
import math

q, k, theta = (1.0, 0.5), (0.3, -0.8), 0.3
angle = 3 * theta                                   # n - m = 3, so only 3 * theta matters
c, s = math.cos(angle), math.sin(angle)
print(f"cos(0.9) = {c:.4f}, sin(0.9) = {s:.4f}")
rk = (k[0] * c - k[1] * s, k[0] * s + k[1] * c)    # k rotated by +0.9: q^T R_(n-m) k
print(f"k rotated by 0.9: ({rk[0]:.4f}, {rk[1]:.4f})")
print(f"q . that = {q[0] * rk[0] + q[1] * rk[1]:.4f}   (the 0.682000 of the program)")
```

**Output:**

```text
cos(0.9) = 0.6216, sin(0.9) = 0.7833
k rotated by 0.9: (0.8131, -0.2623)
q . that = 0.6820   (the 0.682000 of the program)
```

This reproduces the 0.682 of Section 2 by the formula $q^\top R_{n-m} k$.

### Step 2: Fractional positions

```python
import math
import random

random.seed(4)


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


def rope(vec, pos, base=10000.0):
    d = len(vec)
    out = []
    for i in range(d // 2):
        angle = pos * base ** (-2 * i / d)
        x, y = vec[2 * i], vec[2 * i + 1]
        out += [x * math.cos(angle) - y * math.sin(angle), x * math.sin(angle) + y * math.cos(angle)]
    return out


d = 16
q = [random.gauss(0, 1) for _ in range(d)]
k = [random.gauss(0, 1) for _ in range(d)]
print("positions need not be whole numbers: score depends on n - m = 1.5 only")
for m, n in ((0, 1.5), (10, 11.5), (4000, 4001.5)):
    print(f"   m = {m:>6}, n = {n:>6}: {dot(rope(q, m), rope(k, n)):.9f}")
print("position interpolation halves the positions: 3 apart becomes 1.5 apart")
print(f"   offset 3 : {dot(rope(q, 0), rope(k, 3)):.9f}")
print(f"   offset 1.5: {dot(rope(q, 0), rope(k, 1.5)):.9f}")
```

**Output:**

```text
positions need not be whole numbers: score depends on n - m = 1.5 only
   m =      0, n =    1.5: 2.519540625
   m =     10, n =   11.5: 2.519540625
   m =   4000, n = 4001.5: 2.519540625
position interpolation halves the positions: 3 apart becomes 1.5 apart
   offset 3 : 2.821830374
   offset 1.5: 2.519540625
```

The score depends only on $n - m$, even when the positions are not whole numbers (2.519540625 at all three positions). That is what lets Position Interpolation feed positions such as 1.5 to the model: after halving, an offset of 3 looks like an offset of 1.5, and the model has to be fine-tuned to use it (2.821830 against 2.519541 for the same vectors).

### Change one thing and predict

In part 2 of the main program, rotate only the query: change `dot(rope(q, m), rope(k, n))` to `dot(rope(q, m), k)`. **Before you run it**, predict whether the score still depends only on the offset $n - m$.

<details>
<summary>Answer</summary>

```text
2. head width 8, one q and one k, positions 3 apart
        (m, n)  RoPE score  added-PE score
        (0, 3)   -0.916525       -3.744333
      (10, 13)    4.140930       -2.357111
    (100, 103)    1.107462       -1.604994
   (1000, 1003)    0.312327       -3.657666
```

No. The first column now changes with $m$ alone (-0.916525, 4.140930, 1.107462, 0.312327 at $m = 0, 10, 100, 1000$ although the offset is always 3); the right-hand column is untouched. The offset-only property needs *both* the query and the key rotated, each by its own position.
</details>

### Step 3: Does the score decay with distance?

Part 3 of the main program showed one vector. The paper claims a long-term decay property, and what it needs is an average. The program averages over 400 random vectors the score between a query at position 0 and a key at position `offset`, in two cases: the key equal to the query (the best match) and an unrelated random key:

```python
import math
import random

random.seed(5)
D = 64


def rope(vec, pos, base=10000.0):
    out = []
    for i in range(len(vec) // 2):
        a = pos * base ** (-2 * i / len(vec))
        x, y = vec[2 * i], vec[2 * i + 1]
        out += [x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a)]
    return out


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


TRIALS = 400
OFFSETS = (0, 1, 4, 16, 64, 256, 1024)
aligned = {o: 0.0 for o in OFFSETS}
unrelated = {o: 0.0 for o in OFFSETS}
for _ in range(TRIALS):
    q = [random.gauss(0, 1) for _ in range(D)]
    other = [random.gauss(0, 1) for _ in range(D)]
    for o in OFFSETS:
        aligned[o] += dot(rope(q, 0), rope(q, o)) / TRIALS              # key equal to the query: the best case for a match
        unrelated[o] += dot(rope(q, 0), rope(other, o)) / TRIALS        # key unrelated to the query
print(f"average score over {TRIALS} random vectors, head width {D}, query at position 0, key at position `offset`")
print(f"{'offset':>8} {'key = query':>12} {'unrelated key':>14}")
for o in OFFSETS:
    print(f"{o:>8} {aligned[o]:>12.2f} {unrelated[o]:>14.2f}")
```

**Output:**

```text
average score over 400 random vectors, head width 64, query at position 0, key at position `offset`
  offset  key = query  unrelated key
       0        64.20          -0.11
       1        62.01          -0.03
       4        47.71           0.16
      16        38.73           0.09
      64        27.62          -0.21
     256        22.69          -1.12
    1024        17.04           0.29
```

For a key equal to the query the average score falls from 64.20 at offset 0 to 62.01, 47.71, 38.73, 27.62, 22.69 and 17.04 at offsets 1, 4, 16, 64, 256 and 1,024: a matching key is worth less the farther away it is, but it does not vanish. For an unrelated key the average stays between -1.12 and 0.29 at every offset, so RoPE does not add a distance penalty to unrelated tokens; it only shapes how well a match survives distance. Decay is therefore a statement about matching content, which is how it matters in attention.

### Step 4: Three ways to reach a longer context, compared by the angles

Part 6 of the main program compared running as is with halving the positions. This table adds a third option, changing the base from 10,000 to 20,000, and shows what each does to the largest angle of five pairs when the model trained on 4,096 positions is run at 8,192:

```python
D, TRAIN, LONG = 128, 4096, 8192
print(f"head width {D}: largest angle (radians) each pair reaches. Trained to {TRAIN} positions, run at {LONG}.")
print(f"{'pair':>5} {'trained':>10} {'as is':>10} {'positions halved':>17} {'base 10000 -> 20000':>20}")
for i in (0, 16, 32, 48, 63):
    speed = 10000 ** (-2 * i / D)
    speed_new = 20000 ** (-2 * i / D)
    print(f"{i:>5} {(TRAIN - 1) * speed:>10.4f} {(LONG - 1) * speed:>10.4f} {(LONG - 1) / 2 * speed:>17.4f} {(LONG - 1) * speed_new:>20.4f}")
```

**Output:**

```text
head width 128: largest angle (radians) each pair reaches. Trained to 4096 positions, run at 8192.
 pair    trained      as is  positions halved  base 10000 -> 20000
    0  4095.0000  8191.0000         4095.5000            8191.0000
   16   409.5000   819.1000          409.5500             688.7783
   32    40.9500    81.9100           40.9550              57.9191
   48     4.0950     8.1910            4.0955               4.8704
   63     0.4729     0.9459            0.4729               0.4781
```

Halving the positions puts every pair back to its trained maximum (4095.5 against 4095 for pair 0, 0.4729 against 0.4729 for pair 63). Raising the base leaves the fastest pair unchanged at 8,191 and brings the slowest to 0.4781, close to its trained 0.4729, with the middle pairs in between (688.8 for pair 16 against a trained 409.5). So the two operations trade differently: positions scaling treats every pair alike but squeezes the offsets the fast pairs resolve (a distance of 3 looks like 1.5), while a larger base leaves the fine resolution alone and mainly slows the slow pairs. Which of these helps a given model, and how the named methods combine them, is an empirical matter for the papers cited in this lesson; the table is arithmetic about angles and not a quality measurement.

### Stretch

Find the smallest base $b$ such that, at head width 128, all 64 pairs complete less than one full turn within 4,096 positions, and explain what that would mean for the model. No solution is given.

### What you should have noticed

RoPE costs one small rotation per coordinate pair for each query and key, adds no parameters, and gives a score that depends on the offset to the printed precision. Several practical points are not in the formula: the layout of the pairs must match the weights, the slow pairs are where longer contexts leave the trained range, and fractional positions work because the score is a smooth function of the offset.

---

## 5. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: Why is RoPE applied to queries and keys but not to values?</b></summary>

**Analysis:** Position needs to affect *which* tokens get weight, and that is decided by the scores, $q \cdot k$. The values are what is mixed with those weights, and the RoFormer formulation (its equation 16) rotates the projected $q$ and $k$ and does not mention rotating the values. Rotating the queries and keys leaves the lengths of the vectors unchanged and puts the offset into the score alone.

**Check to run:** rotate a query and a key by $m$ and $n$, then by $m + 100$ and $n + 100$ with your code: the score must not change (Step B printed 4.43793 four times).
</details>

<details>
<summary><b>Checkpoint 2: A model trained with a 4,096-token context is run at 8,192 with no change. What does the lesson let you say?</b></summary>

**Analysis:** The formula runs, since positions are just numbers. For the slow pairs the angles go beyond the trained range (pair 63: 0.9459 against 0.4729), which is the situation the Position Interpolation paper warns about. The lesson cannot say how a given model behaves; it says where to look, and that scaling the positions back into the trained range is one remedy, with a short fine-tune.

**Check to run:** compute the largest angle of each pair at the new length against the trained length (lab step 4) and list the pairs that leave the trained range.
</details>

<details>
<summary><b>Checkpoint 3: A converted checkpoint gives nonsense, although the shapes all match. What do you check?</b></summary>

**Analysis:** The pair layout. Neighbour pairs and half-split pairs are the same mathematics on regrouped vectors (difference 0.0), but applying one layout's code to the other layout's vectors gave 0.346618 instead of -0.428345. A shape check cannot see this; a test that compares scores from a reference implementation can.

**Check to run:** the Step B comparison: your rotation against the library's on one random query and key, at two position pairs; the scores must agree to float precision.
</details>

---

## Key takeaways

- **What does RoPE do?** It rotates each coordinate pair of the query and of the key by an angle proportional to the token's position, so $\langle R_m q, R_n k \rangle = q^\top R_{n-m} k$.
- **What did the numbers show?** The score was 0.682000 at $(0, 3)$, $(10, 13)$ and $(100, 103)$, and 3.397155 at all four position pairs of the width-8 head, while added sinusoids gave four different scores.
- **Is anything changed besides direction?** No: the rotated query kept its length, 1.118034.
- **Do all the scores decay with distance?** No: for one random vector the score fell from 1.00 to 0.16 over 512 positions but not monotonically (0.39 at 32, 0.51 at 64).
- **Why must the pair layout match?** The half-split code on neighbour-layout vectors gave 0.346618 instead of -0.428345, with no shape error.
- **What does a longer context do to the angles?** Slow pairs reach angles not seen in training (pair 63: 0.9459 against 0.4729 at 8,192 positions), and Position Interpolation scales the positions back into range.
- **What did Llama 3 change?** Its paper reports a RoPE base of 500,000, which moved the longest wavelength at head width 128 from 54,410 to 2,559,196.
- **What did the library's code show?** Run on the real Llama 3 8B config (head width 128, `rope_theta` 500,000), the score of a rotated query and key seven apart was 4.43793 at positions 0, 10, 1,000 and 8,000, and its `rotate_half` pairs coordinate $i$ with $i + d/2$, so the interleaved formula gave 11.95757 until the vectors were paired the same way.

## Glossary: terms in one line

- **RoPE**: rotary position embedding, a rotation of each query and key coordinate pair by an angle proportional to the position.
- **rotation matrix**: a matrix that turns a 2D vector by an angle without changing its length.
- **relative offset**: the difference $n - m$ between the key position and the query position.
- **base frequency**: the constant (10,000, or 500,000 in Llama 3) that sets the range of rotation speeds.
- **position interpolation**: running a longer input by scaling its positions back into the trained range.
- **pair layout**: which two coordinates of a head are rotated together, neighbours or halves.

---

## Further Reading & Sources

- [RoFormer: Enhanced Transformer with Rotary Position Embedding (Su et al.)](https://arxiv.org/abs/2104.09864) - the method, $\theta_i = 10000^{-2(i-1)/d}$ and the long-term decay property.
- [Extending Context Window of Large Language Models via Positional Interpolation (Chen et al., 2023)](https://arxiv.org/abs/2306.15595) - scaling positions down instead of extrapolating.
- [YaRN: Efficient Context Window Extension of Large Language Models (Peng et al., 2023)](https://arxiv.org/abs/2309.00071) - another extension method for RoPE models.
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - RoPE base frequency of 500,000.

---

## Next

Continue to **[12-the-feed-forward-network](../12-the-feed-forward-network/README.md)** to see what each block does with the vectors that attention has mixed.
