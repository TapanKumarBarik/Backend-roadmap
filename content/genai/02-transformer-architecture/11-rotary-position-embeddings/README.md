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

### Stretch

Find the smallest base $b$ such that, at head width 128, all 64 pairs complete less than one full turn within 4,096 positions, and explain what that would mean for the model. No solution is given.

### What you should have noticed

RoPE costs one small rotation per coordinate pair for each query and key, adds no parameters, and gives a score that depends on the offset to the printed precision. Several practical points are not in the formula: the layout of the pairs must match the weights, the slow pairs are where longer contexts leave the trained range, and fractional positions work because the score is a smooth function of the offset.

---

## 4. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: Why is RoPE applied to queries and keys but not to values?</b></summary>

**Analysis:** Position needs to affect *which* tokens get weight, and that is decided by the scores, $q \cdot k$. The values are what is mixed with those weights, and the RoFormer formulation (its equation 16) rotates the projected $q$ and $k$ and does not mention rotating the values. Rotating the queries and keys leaves the lengths of the vectors unchanged and puts the offset into the score alone.
</details>

<details>
<summary><b>Checkpoint 2: A model trained with a 4,096-token context is run at 8,192 with no change. What does the lesson let you say?</b></summary>

**Analysis:** The formula runs, since positions are just numbers. For the slow pairs the angles go beyond the trained range (pair 63: 0.9459 against 0.4729), which is the situation the Position Interpolation paper warns about. The lesson cannot say how a given model behaves; it says where to look, and that scaling the positions back into the trained range is one remedy, with a short fine-tune.
</details>

<details>
<summary><b>Checkpoint 3: A converted checkpoint gives nonsense, although the shapes all match. What do you check?</b></summary>

**Analysis:** The pair layout. Neighbour pairs and half-split pairs are the same mathematics on regrouped vectors (difference 0.0), but applying one layout's code to the other layout's vectors gave 0.346618 instead of -0.428345. A shape check cannot see this; a test that compares scores from a reference implementation can.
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
