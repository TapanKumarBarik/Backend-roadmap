# Sinusoidal Positional Encoding

> **Difficulty**: Advanced | **Estimated Time**: 40m | **Hands-On**: Mandatory

**The question this lesson answers.** How does the original Transformer turn a position number into a vector, why sines and cosines at geometrically spaced frequencies, and what property does that buy? After this lesson you can compute the table by hand, verify the rotation property, and say exactly where the property holds and where it does not.

> [!TIP]
> **The Golden Rule of Sinusoidal Positional Encoding:**
> **Each pair of dimensions is a clock hand, and the pairs turn at geometrically spaced speeds.** For a fixed offset $k$, the pair for position $pos + k$ is the pair for $pos$ rotated by an angle that depends only on $k$. That is why the paper chose it: it hypothesised that the model could learn to attend by relative position because $PE_{pos+k}$ is a linear function of $PE_{pos}$. It is a hypothesis about what is easy to learn, not a guarantee of what is learned.

---

## 1. Visual Mental Models: Clock Hands at Many Speeds

The formula, from Section 3.5 of [Attention Is All You Need](https://arxiv.org/abs/1706.03762), for position $pos$ and pair index $i$:

$$PE_{(pos,\,2i)} = \sin\left(\frac{pos}{10000^{2i/d_{model}}}\right) \qquad PE_{(pos,\,2i+1)} = \cos\left(\frac{pos}{10000^{2i/d_{model}}}\right)$$

Pair 0 turns fastest (one full turn every $2\pi \approx 6.28$ positions); later pairs turn more slowly. The paper says the wavelengths "form a geometric progression from $2\pi$ to $10000 \cdot 2\pi$".

```mermaid
flowchart TD
    Pos["Position number pos"] --> Angles["One angle per pair: pos divided by 10000 to the power 2i over d_model"]
    Angles --> Pairs["Each pair holds sin and cos of its angle"]
    Pairs --> Vec["Position vector of width d_model, values between -1 and 1"]
```

The vector is added to the token embedding at the bottom of the encoder and decoder stacks (the paper gives the two the same width so they can be summed):

```mermaid
flowchart TD
    Tok["Token embedding, scaled by sqrt of d_model"] --> Sum["Add"]
    PE["Position vector from the formula"] --> Sum
    Sum --> In["Input to the first layer"]
```

**The rotation property.** For one pair with angular speed $\omega_i = 10000^{-2i/d_{model}}$:

$$\begin{bmatrix} PE(pos+k, 2i) \\ PE(pos+k, 2i+1) \end{bmatrix} = \begin{bmatrix} \cos(k\omega_i) & \sin(k\omega_i) \\ -\sin(k\omega_i) & \cos(k\omega_i) \end{bmatrix} \begin{bmatrix} PE(pos, 2i) \\ PE(pos, 2i+1) \end{bmatrix}$$

This is the angle-addition formula for sine and cosine. The matrix depends on $k$ and $\omega_i$, not on $pos$.

---

## 2. A Table You Can Check by Hand

For $d_{model} = 8$ the vector has four pairs. The program in Section 4 prints positions 0 to 7:

| pos | pair 0 (sin, cos) | pair 1 | pair 2 | pair 3 |
| :--- | :--- | :--- | :--- | :--- |
| 0 | 0.000, 1.000 | 0.000, 1.000 | 0.000, 1.000 | 0.000, 1.000 |
| 1 | 0.841, 0.540 | 0.100, 0.995 | 0.010, 1.000 | 0.001, 1.000 |
| 2 | 0.909, -0.416 | 0.199, 0.980 | 0.020, 1.000 | 0.002, 1.000 |
| 3 | 0.141, -0.990 | 0.296, 0.955 | 0.030, 1.000 | 0.003, 1.000 |

Check the first row of pair 0 by hand: $\sin(1) = 0.841$, $\cos(1) = 0.540$. Pair 1 has angle $pos / 10000^{2/8} = pos / 10$, so position 1 gives $\sin(0.1) = 0.100$. The wavelengths of the four pairs are 6.3, 62.8, 628.3 and 6,283.2, each ten times the one before.

---

## 3. Worked Example: Two Pairs of Positions the Same Distance Apart

> [!NOTE]
> **A constructed example, not a real incident.** The older version of this lesson told of a translation service degraded by an inverted exponent, with hours-to-detect and a quoted output; none of it could be checked and it has been removed. The numbers below come from the program and the lab, using the formula and random word vectors.

**What the rotation property gives.** Take two pairs of positions 5 apart: (3, 8) and (500, 505), with $d_{model} = 64$. The dot product of the two *position vectors* is the same for both:

$$PE(3) \cdot PE(8) = PE(500) \cdot PE(505) = 23.503971$$

because the dot product of two rotated pairs depends only on the angle between them, which is $k\omega_i$ for each pair, so $PE(p) \cdot PE(q) = \sum_i \cos((q-p)\omega_i)$.

<!-- play: genai-sinusoid -->

**What it does not give.** Attention does not see the position vectors alone; it sees the sum with a token embedding. Lab step 2 adds the same word vector $x$ to both positions of each pair:

| positions | $(x + PE_p) \cdot (x + PE_q)$ | $x \cdot x$ | cross terms | $PE_p \cdot PE_q$ |
| :--- | :--- | :--- | :--- | :--- |
| (3, 8) | 74.9510 | 50.8979 | 0.5492 | 23.5040 |
| (40, 45) | 76.4498 | 50.8979 | 2.0479 | 23.5040 |
| (500, 505) | 79.5230 | 50.8979 | 5.1211 | 23.5040 |

The position-position term is identical, but the cross terms ($x \cdot PE$) change with the absolute position, so the whole score is not a function of the offset alone, in this simplified case with no projections. The paper's claim is that a learned $W_Q$ and $W_K$ *can* make use of the relative structure; the example shows why that takes learning rather than being automatic. Rotary embeddings (Lesson 11) rotate the queries and keys themselves, so that the score depends on the offset by construction.

---

## 4. Runnable Python Example: The Table, the Wavelengths and the Rotation

The program uses only the standard library, so the Run button on it runs it in your browser. It prints the table of Section 2, the wavelengths at $d_{model} = 512$, checks the rotation property on 2,000 combinations, shows that the dot product of two position vectors depends on the offset, and measures how close two position vectors can get. The output shown was pasted from a run.

### Python (`sinusoidal_encoding.py`)

```python
import math


def pe_row(pos, d_model):
    """The paper's formula: PE(pos, 2i) = sin(pos / 10000^(2i/d_model)), PE(pos, 2i+1) = cos(same angle)."""
    row = []
    for i in range(d_model // 2):
        angle = pos / 10000 ** (2 * i / d_model)
        row += [math.sin(angle), math.cos(angle)]
    return row


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


# 1. The table itself: 8 positions, d_model = 8 (four sine-cosine pairs).
print("1. PE for positions 0-7, d_model = 8   (columns: sin, cos of pair 0, then pair 1, 2, 3)")
for pos in range(8):
    print(f"   pos {pos}: " + " ".join(f"{v:7.3f}" for v in pe_row(pos, 8)))
print("   wavelength of each pair (2 pi x 10000^(2i/d)):", [round(2 * math.pi * 10000 ** (2 * i / 8), 1) for i in range(4)])

# 2. Wavelengths at a real width.
d = 512
waves = [2 * math.pi * 10000 ** (2 * i / d) for i in range(d // 2)]
print(f"\n2. d_model = {d}: {len(waves)} pairs, wavelength of pair 0 = {waves[0]:.2f}, pair 128 = {waves[128]:.1f}, pair 255 = {waves[255]:.0f}")

# 3. The paper's reason: PE(pos + k) is a rotation of PE(pos), pair by pair, with an angle that depends only on k.
d = 64
worst = 0.0
for pos in range(100):
    for k in range(1, 21):
        a, b = pe_row(pos, d), pe_row(pos + k, d)
        for i in range(d // 2):
            w = 1 / 10000 ** (2 * i / d)
            s, c = a[2 * i], a[2 * i + 1]
            rot_s = s * math.cos(k * w) + c * math.sin(k * w)
            rot_c = c * math.cos(k * w) - s * math.sin(k * w)
            worst = max(worst, abs(rot_s - b[2 * i]), abs(rot_c - b[2 * i + 1]))
print(f"\n3. rotation check, d_model = 64, 100 positions x 20 offsets: largest gap {worst:.1e}")

# 4. A consequence: the dot product of two position vectors depends only on how far apart they are.
print("\n4. dot(PE(p), PE(q)) for pairs with the same offset q - p = 5 (d_model = 64)")
for p in (0, 3, 40, 500):
    print(f"   PE({p}) . PE({p + 5}) = {dot(pe_row(p, 64), pe_row(p + 5, 64)):.6f}")
print("   dot(PE(0), PE(k)) / (d_model / 2) for growing offsets k (d_model = 128):")
base = pe_row(0, 128)
print("   " + "  ".join(f"k={k}: {dot(base, pe_row(k, 128)) / 64:6.3f}" for k in (0, 1, 2, 4, 8, 16, 32, 64, 128, 256)))

# 5. Are the rows distinct? Closest pair of position vectors among positions 0..999.
print("\n5. smallest distance between two of the first 1000 position vectors")
for d in (4, 8, 16, 64):
    rows = [pe_row(p, d) for p in range(1000)]
    best = min(math.dist(rows[p], rows[q]) for p in range(1000) for q in range(p + 1, 1000))
    print(f"   d_model = {d:>2}: {best:.4f}")
```

**Output:**

```text
1. PE for positions 0-7, d_model = 8   (columns: sin, cos of pair 0, then pair 1, 2, 3)
   pos 0:   0.000   1.000   0.000   1.000   0.000   1.000   0.000   1.000
   pos 1:   0.841   0.540   0.100   0.995   0.010   1.000   0.001   1.000
   pos 2:   0.909  -0.416   0.199   0.980   0.020   1.000   0.002   1.000
   pos 3:   0.141  -0.990   0.296   0.955   0.030   1.000   0.003   1.000
   pos 4:  -0.757  -0.654   0.389   0.921   0.040   0.999   0.004   1.000
   pos 5:  -0.959   0.284   0.479   0.878   0.050   0.999   0.005   1.000
   pos 6:  -0.279   0.960   0.565   0.825   0.060   0.998   0.006   1.000
   pos 7:   0.657   0.754   0.644   0.765   0.070   0.998   0.007   1.000
   wavelength of each pair (2 pi x 10000^(2i/d)): [6.3, 62.8, 628.3, 6283.2]

2. d_model = 512: 256 pairs, wavelength of pair 0 = 6.28, pair 128 = 628.3, pair 255 = 60611

3. rotation check, d_model = 64, 100 positions x 20 offsets: largest gap 1.2e-14

4. dot(PE(p), PE(q)) for pairs with the same offset q - p = 5 (d_model = 64)
   PE(0) . PE(5) = 23.503971
   PE(3) . PE(8) = 23.503971
   PE(40) . PE(45) = 23.503971
   PE(500) . PE(505) = 23.503971
   dot(PE(0), PE(k)) / (d_model / 2) for growing offsets k (d_model = 128):
   k=0:  1.000  k=1:  0.970  k=2:  0.897  k=4:  0.759  k=8:  0.714  k=16:  0.620  k=32:  0.557  k=64:  0.477  k=128:  0.333  k=256:  0.321

5. smallest distance between two of the first 1000 position vectors
   d_model =  4: 0.0724
   d_model =  8: 0.6453
   d_model = 16: 1.0147
   d_model = 64: 1.4718
```

Reading it:

- **Part 2.** At $d_{model} = 512$ there are 256 pairs, with wavelengths from 6.28 through 628.3 (pair 128) to 60,611 (pair 255). The last pair does not quite reach the $2\pi \cdot 10000 = 62{,}832$ limit.
- **Part 3.** The rotation check agrees to $10^{-14}$ over 100 positions and 20 offsets, so the property holds to rounding error.
- **Part 4.** The dot product is 23.503971 for all four pairs of positions 5 apart. Normalised by $d_{model}/2$ it falls from 1.000 at offset 0 to 0.970 at 1, 0.714 at 8 and 0.321 at 256, so near positions look more alike than far ones (0.557 at 32 and 0.477 at 64 on the way).
- **Part 5.** In the first 1000 positions, the closest pair of vectors is 0.0724 apart at $d_{model} = 4$ and 1.4718 at 64. A narrow width leaves some positions nearly indistinguishable.

## 5. Practical CLI Workflows: A Real Sinusoidal Model and the Library's Own Table

The original design is not only history. A public translation model with exactly the original Transformer's shape still uses fixed sinusoids, and the library that serves it contains the code that builds the table, which can be run and compared with the formula of this lesson. The check below needs `transformers` and `torch` (install them with pip); it reads the model's configuration from the Hub and builds the library's own table:

```python
# Needs transformers and torch (pip install transformers torch). Reads a real config, then the library's own sinusoidal table.
import json
import math
import urllib.request

from transformers.models.marian.modeling_marian import MarianSinusoidalPositionalEmbedding

url = "https://huggingface.co/Helsinki-NLP/opus-mt-en-de/resolve/main/config.json"
cfg = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "lesson-check"}), timeout=60))
for key in ("d_model", "encoder_layers", "decoder_layers", "encoder_attention_heads", "encoder_ffn_dim", "max_position_embeddings",
            "static_position_embeddings", "scale_embedding"):
    print(f"{key:<26} {cfg[key]}")

d = 16
layer = MarianSinusoidalPositionalEmbedding(64, d)
print(" ".join(layer.create_weight.__doc__.split()))                      # what the library says about its own layout
table = layer.create_weight()                                                    # the library's table: 64 positions, width 16


def paper_row(pos, d):
    """The formula of Section 1: pair i holds (sin, cos) of the angle, interleaved."""
    row = []
    for i in range(d // 2):
        angle = pos / 10000 ** (2 * i / d)
        row += [math.sin(angle), math.cos(angle)]
    return row


as_published = max(abs(table[p, j].item() - paper_row(p, d)[j]) for p in range(64) for j in range(d))
regrouped = max(abs(table[p, i].item() - paper_row(p, d)[2 * i]) for p in range(64) for i in range(d // 2))
regrouped = max(regrouped, max(abs(table[p, d // 2 + i].item() - paper_row(p, d)[2 * i + 1]) for p in range(64) for i in range(d // 2)))
print(f"library table versus the paper's interleaved layout, entry by entry: largest gap {as_published:.2f}")
print(f"library table with its two halves read as (sin block, cos block):  largest gap {regrouped:.1e}")
```

**Output:**

```text
d_model                    512
encoder_layers             6
decoder_layers             6
encoder_attention_heads    8
encoder_ffn_dim            2048
max_position_embeddings    512
static_position_embeddings True
scale_embedding            True
Identical to the XLM create_sinusoidal_embeddings except features are not interleaved. The cos features are in the 2nd half of the vector. [dim // 2:]
library table versus the paper's interleaved layout, entry by entry: largest gap 2.00
library table with its two halves read as (sin block, cos block):  largest gap 3.0e-08
```

**What the configuration shows.** The model is `Helsinki-NLP/opus-mt-en-de`, an English-to-German translator in the Marian family. Its numbers are those of the paper's base model: $d_{model} = 512$, 6 encoder and 6 decoder layers, 8 attention heads and a feed-forward width of 2,048. `static_position_embeddings: true` says the position table is a fixed function, not a trained matrix, and `scale_embedding: true` says the token embeddings are multiplied by $\sqrt{d_{model}}$, which is the paper's own rule for its embedding layers. `max_position_embeddings: 512` is the length of the table the library builds.

**What the library code shows.** The second half of the output is the point of the check. The library's source says that its table is "identical to the XLM create_sinusoidal_embeddings except features are not interleaved", and that the cosine features are in the second half of the vector. Compared entry by entry with the paper's interleaved layout, the two tables differ by as much as 2.00, which is the whole range of a sine. Read as a block of 8 sines followed by a block of 8 cosines, the same table matches the formula to $3 \times 10^{-8}$, which is the rounding of 32-bit numbers. So the library uses the paper's values in a different order. The ordering does not matter to attention as long as every other part of the model agrees with it, since a fixed reordering of the width changes neither dot products nor lengths, but it matters to you in two cases: when you compare a table you computed with the one in a checkpoint, and when you port the weights to code that assumes the interleaved order. The same warning applies to the two pair layouts of RoPE in Lesson 11.

---

## Going deeper: why these frequencies, and what the paper does not claim

**Geometric spacing.** The angular speeds form a geometric sequence, so neighbouring pairs differ by a constant factor (1.0366 between wavelengths at $d_{model} = 512$, lab step 1). Fast pairs separate neighbouring positions; slow pairs separate positions hundreds or thousands apart, a bit like the digits of a counter that change at different rates. The bounded values (every entry between $-1$ and 1) mean position vectors never grow with the position.

**No parameters.** The encoding is a formula: no table is stored, and a vector can be computed for any position number. A learned table of 512 positions and 512 dimensions would hold 262,144 numbers, and a token past its last row has no vector (Lesson 09).

**What the paper says about extrapolation.** The authors "chose the sinusoidal version because it may allow the model to extrapolate to sequence lengths longer than the ones encountered during training", and found that learned embeddings gave "nearly identical results" on their development set (Table 3, row E: 25.7 against 25.8 BLEU). The word is "may". The ALiBi paper tested the question: it reports that "extrapolation can be enabled by simply changing the position representation method, though we find that current methods do not allow for efficient extrapolation", and uses a sinusoidal model trained on 2048 tokens as its baseline for a 1.3 billion parameter comparison. So evaluating at a longer length is possible with the formula, but whether the model behaves well there is an empirical matter and the evidence is mixed.

**Sum, not concatenation.** The paper does not argue the choice. The arithmetic: concatenating 64 position dimensions to a 512-wide embedding would make the input 576 wide and the first projection matrices 12.5% larger, so every later layer would pay for it; adding keeps the width at $d_{model}$. Whether the token and position signals interfere inside the sum is a separate question this lesson did not measure.

**One honest limit.** The property in Section 3 holds for the position vectors alone. In the real sum, cross terms with the token embedding depend on the absolute position, and what the trained projections make of it is learned.

---

## Hands-on lab: Wavelengths, Cross Terms and a Changed Base

**Goal.** By the end you will have checked that the wavelengths are a geometric progression, seen the cross terms that break the relative property in a raw dot product, and changed the base 10000 to see what it controls.

**Setup.** All programs are standard-library Python (Run button). Outputs were pasted from runs.

### Step 1: The geometric progression

```python
import math

D = 512
base = 10000
waves = [2 * math.pi * base ** (2 * i / D) for i in range(D // 2)]
print(f"first wavelength {waves[0]:.4f} (2 pi = {2 * math.pi:.4f}), last {waves[-1]:,.1f}, limit 2 pi x 10000 = {2 * math.pi * 10000:,.1f}")
ratios = {round(waves[i + 1] / waves[i], 9) for i in range(len(waves) - 1)}
print("ratio between neighbouring wavelengths takes", len(ratios), "value(s):", sorted(ratios))
```

**Output:**

```text
first wavelength 6.2832 (2 pi = 6.2832), last 60,611.5, limit 2 pi x 10000 = 62,831.9
ratio between neighbouring wavelengths takes 1 value(s): [1.036632928]
```

The first wavelength is exactly $2\pi$, the last is 60,611.5 and the ratio between neighbours takes one value, 1.0366, so the progression is geometric as the paper says. The upper limit is approached but not reached.

### Step 2: The cross terms

```python
import math
import random

random.seed(1)
D = 64


def pe_row(pos):
    row = []
    for i in range(D // 2):
        angle = pos / 10000 ** (2 * i / D)
        row += [math.sin(angle), math.cos(angle)]
    return row


def dot(a, b):
    return sum(x * y for x, y in zip(a, b))


# The same word (a random vector) at three pairs of positions, each pair 5 apart.
x = [random.gauss(0, 1) for _ in range(D)]
print(f"{'positions':>10} {'(x+PE_p).(x+PE_q)':>19} {'x.x':>8} {'x.PE_q + x.PE_p':>16} {'PE_p.PE_q':>10}")
for p, q in ((3, 8), (40, 45), (500, 505)):
    a = [u + v for u, v in zip(x, pe_row(p))]
    b = [u + v for u, v in zip(x, pe_row(q))]
    cross = dot(x, pe_row(q)) + dot(x, pe_row(p))
    print(f"{str((p, q)):>10} {dot(a, b):>19.4f} {dot(x, x):>8.4f} {cross:>16.4f} {dot(pe_row(p), pe_row(q)):>10.4f}")
```

**Output:**

```text
 positions   (x+PE_p).(x+PE_q)      x.x  x.PE_q + x.PE_p  PE_p.PE_q
    (3, 8)             74.9510  50.8979           0.5492    23.5040
  (40, 45)             76.4498  50.8979           2.0479    23.5040
(500, 505)             79.5230  50.8979           5.1211    23.5040
```

The last column is the same for every pair 5 apart (23.5040), while the whole score drifts from 74.95 to 79.52 because the cross terms $x \cdot PE_p + x \cdot PE_q$ grow from 0.55 to 5.12.

### Change one thing and predict

In step 1, change `base = 10000` to `base = 100`. **Before you run it**, predict the last wavelength and whether the progression is still geometric.

<details>
<summary>Answer</summary>

```text
first wavelength 6.2832 (2 pi = 6.2832), last 617.1, limit 2 pi x 100 = 628.3
ratio between neighbouring wavelengths takes 1 value(s): [1.018151722]
```

The last wavelength drops from 60,611.5 to 617.1 (limit $2\pi \cdot 100 = 628.3$) and the progression is still geometric, with a ratio of 1.0182 instead of 1.0366. The base sets how far apart the slowest clock hand is from the fastest, that is, over how many positions the pairs together can tell positions apart. A base of 100 spans about 100 times less range than 10000.
</details>

### Step 3: Which pairs tell which positions apart

Why many frequencies? The program compares the vector of position 700 with those of the first 2,000 positions, using only some of the 32 pairs of a 64-wide encoding, and prints the six closest positions each time:

```python
import math


def pe_row(pos, d=64):
    row = []
    for i in range(d // 2):
        angle = pos / 10000 ** (2 * i / d)
        row += [math.sin(angle), math.cos(angle)]
    return row


N, TARGET, d = 2000, 700, 64
rows = [pe_row(p, d) for p in range(N)]


def nearest(pairs, k=6):
    """Positions whose vector restricted to the chosen pairs is closest to the vector of TARGET."""
    keep = [c for i in pairs for c in (2 * i, 2 * i + 1)]
    dist = lambda p: math.sqrt(sum((rows[p][c] - rows[TARGET][c]) ** 2 for c in keep))
    return sorted(range(N), key=dist)[1:k + 1]


print(f"positions closest to {TARGET} when only some of the {d // 2} pairs are compared (first 2000 positions)")
for label, pairs in (("fastest pair only (wavelength 6.3)", [0]), ("pairs 0-3", range(4)), ("slowest 4 pairs", range(28, 32)), ("all 32 pairs", range(32))):
    print(f"   {label:<36} {sorted(nearest(pairs))}")
```

**Output:**

```text
positions closest to 700 when only some of the 32 pairs are compared (first 2000 positions)
   fastest pair only (wavelength 6.3)   [323, 367, 1033, 1077, 1410, 1743]
   pairs 0-3                            [298, 1102, 1504, 1505, 1906, 1907]
   slowest 4 pairs                      [697, 698, 699, 701, 702, 703]
   all 32 pairs                         [697, 698, 699, 701, 702, 703]
```

The fastest pair alone has a wavelength of 6.3, so it matches positions that sit a whole number of turns away: its closest positions are 323, 367, 1033, 1077, 1410 and 1743, none within 300 of 700, even though they have nearly the same angle. The four slowest pairs behave the other way: their closest positions are 697, 698, 699, 701, 702 and 703, all near 700, because these pairs barely move between neighbouring positions and so cannot tell 699 from 701. Pairs 0 to 3 are still ambiguous across the 2,000 positions. Only with all the pairs together is the closest set both near and ordered, which is what the geometric progression of wavelengths is for: the fast pairs resolve small differences, the slow ones remove the ambiguity of distant matches.

### Step 4: Precision failures

The formula is exact mathematics, and a real implementation runs it in finite precision. Two failure modes can be shown with the standard library alone: the position number itself stored in 16 bits, and the angle rounded to 32 bits before the sine is taken:

```python
import math
import struct


def to_float32(x):
    return struct.unpack("f", struct.pack("f", x))[0]


def to_float16(x):
    return struct.unpack("e", struct.pack("e", x))[0]


print("1. whole numbers in float16: which positions survive being stored as a 16-bit float?")
for pos in (1000, 2048, 2049, 2051, 4097, 10000, 30001):
    print(f"   position {pos:>6} stored as float16 -> {to_float16(pos):>8.0f}")

print("\n2. pair 1 of a 64-wide encoding (angle = pos / 10000^(2/64)), with the angle rounded to 32-bit before the sine")
print(f"   {'pos':>9} {'sin, 64-bit':>12} {'sin, 32-bit angle':>18} {'difference':>11}")
for pos in (100, 10_000, 1_000_000, 100_000_000):
    angle = pos / 10000 ** (2 / 64)
    a64 = math.sin(angle)
    a32 = math.sin(to_float32(angle))
    print(f"   {pos:>9} {a64:>12.6f} {a32:>18.6f} {abs(a64 - a32):>11.1e}")
```

**Output:**

```text
1. whole numbers in float16: which positions survive being stored as a 16-bit float?
   position   1000 stored as float16 ->     1000
   position   2048 stored as float16 ->     2048
   position   2049 stored as float16 ->     2048
   position   2051 stored as float16 ->     2052
   position   4097 stored as float16 ->     4096
   position  10000 stored as float16 ->    10000
   position  30001 stored as float16 ->    30000

2. pair 1 of a 64-wide encoding (angle = pos / 10000^(2/64)), with the angle rounded to 32-bit before the sine
         pos  sin, 64-bit  sin, 32-bit angle  difference
         100    -0.397511          -0.397514     2.7e-06
       10000     0.039560           0.039759     2.0e-04
     1000000     0.728059           0.742851     1.5e-02
   100000000     0.132342          -0.057861     1.9e-01
```

A 16-bit float has 11 significant bits, so whole numbers are exact only up to 2,048: position 2,049 is stored as 2,048, 2,051 as 2,052 and 4,097 as 4,096, so two different positions would receive the same vector. In the second table, rounding the angle to 32 bits changes the sine by $2.7 \times 10^{-6}$ at position 100, by $2.0 \times 10^{-4}$ at 10,000 and by 0.015 at a million, because the error of the angle grows with the angle itself. The usual protection is to compute the table in 64-bit (or at least 32-bit with care) and cast the result, and to keep position ids as integers until the formula has been evaluated; the lesson did not check what any particular library does, so the point is to test your own.

### Stretch

Compute the position vector for position 100,000 at $d_{model} = 64$ and check that every entry is still between $-1$ and 1. Then find the offset $k \le 1000$ at which $\text{dot}(PE(0), PE(k)) / (d_{model}/2)$ first drops below 0.5 for $d_{model} = 128$ (part 4 gives a hint). No solution is given.

### What you should have noticed

The encoding is a short formula with a clean property for the position vectors alone, checked here to $10^{-14}$. The property is a reason the choice is natural, and the paper presents it as a hypothesis; in the summed input the cross terms depend on absolute position. Everything about extrapolation is beyond what the formula proves.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: A model trained with sinusoidal encodings at 2,048 tokens is run at 8,192. Why is the result uncertain?</b></summary>

**Analysis:** The formula gives a valid vector for position 8,192, with no index error, unlike a learned table. But the model's weights have only been fitted to angles and offsets seen up to 2,048, and the ALiBi paper reports that current position methods, including its sinusoidal baseline, do not extrapolate efficiently. The lesson does not claim a specific failure position or mechanism, because that depends on the model.


**Check to run:** build the table for the target length and confirm that the positions stay distinct in the numeric type you serve in (lab step 4: float16 collapses 2,049 onto 2,048), then evaluate the model's loss on long documents of the target length before trusting it.
</details>

<details>
<summary><b>Checkpoint 2: Does sinusoidal encoding reduce model size compared with a learned table?</b></summary>

**Analysis:** Yes, by the table's size. For $N = 1024$ and $d = 256$ a learned table holds $1024 \times 256 = 262{,}144$ numbers; the formula stores none. In 32-bit floats that is 1,048,576 bytes, about 1 MiB, which is small next to the rest of the model, so the saving is real but modest.


**Check to run:** sum the sizes of the position tensors in the safetensors header (Lesson 09, Step A); for a model with `static_position_embeddings` or RoPE the sum is zero.
</details>

<details>
<summary><b>Checkpoint 3: Why are the cross terms a problem for the relative-position claim?</b></summary>

**Analysis:** The dot product of the two position vectors depends only on the offset, but attention scores the sum $x + PE$. Expanding $(x + PE_p) \cdot (x + PE_q)$ gives four terms, and the two cross terms change with the absolute positions (0.55, 2.05 and 5.12 in lab step 2). Learned projections can in principle pick out the useful part, but nothing forces them to; RoPE rotates the queries and keys so that the relative form is built in.


**Check to run:** recompute the cross terms of lab step 2 with your own embedding vectors and positions, and check that the score at equal offsets is not constant.
</details>

---

## Key takeaways

- **What is a sinusoidal position vector?** Pairs of sine and cosine of $pos / 10000^{2i/d_{model}}$, with wavelengths in a geometric progression from $2\pi$ to $10000 \cdot 2\pi$ (6.28 to 60,611 at $d_{model} = 512$).
- **What property did the paper choose it for?** For a fixed offset $k$, $PE_{pos+k}$ is a linear function of $PE_{pos}$, a rotation per pair; the check agreed to $10^{-14}$.
- **Does the dot product of two position vectors depend only on the offset?** Yes: 23.503971 for all four pairs 5 apart at $d_{model} = 64$.
- **Does attention see only that?** No: it sees the token plus the position, and the cross terms moved the score from 74.95 to 79.52 for pairs at the same offset.
- **Does it extrapolate to longer inputs?** The formula can be evaluated anywhere, but the paper says only that it "may" allow extrapolation, and the ALiBi paper reports that current methods do not extrapolate efficiently.
- **Are the position vectors distinct?** Mostly: among the first 1000 positions the closest pair was 0.0724 apart at $d_{model} = 4$ and 1.4718 at 64, so a narrow width crowds positions together.
- **What does the base 10000 control?** The range of wavelengths: changing it to 100 shrank the longest from 60,611.5 to 617.1.
- **Is the design still used, and what can go wrong in practice?** The Marian model `opus-mt-en-de` has the paper's base shape and `static_position_embeddings: true`, with sines in the first half and cosines in the second (a match to 3e-8 only in that order); whole numbers are exact in float16 only up to 2,048, and a 32-bit angle at a million positions changes the sine by 0.015.

## Glossary: terms in one line

- **sinusoidal positional encoding**: a fixed vector per position built from sines and cosines of geometrically spaced frequencies.
- **wavelength**: how many positions one pair needs to complete a full turn, $2\pi \cdot 10000^{2i/d_{model}}$.
- **rotation property**: $PE_{pos+k}$ equals $PE_{pos}$ rotated pair by pair by an angle that depends only on $k$.
- **cross term**: the product of a token embedding with a position vector in the expansion of a dot product of sums.
- **extrapolation**: using a model on sequences longer than any it was trained on.
- **learned absolute embedding**: a trained table with one row per position.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - Section 3.5 (the formula, the wavelength range, the relative-offset hypothesis and the extrapolation remark) and Table 3 row E.
- [Train Short, Test Long: Attention with Linear Biases Enables Input Length Extrapolation (Press et al., 2021)](https://arxiv.org/abs/2108.12409) - tests extrapolation of several position methods.

---

## Next

Continue to **[11-rotary-position-embeddings](../11-rotary-position-embeddings/README.md)** to see how rotating the queries and keys builds the relative form into the score itself.
