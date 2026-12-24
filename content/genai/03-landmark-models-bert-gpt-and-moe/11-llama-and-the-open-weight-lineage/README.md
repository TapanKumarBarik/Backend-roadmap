# Llama and the Open-Weight Lineage

> **Difficulty**: Intermediate | **Estimated Time**: 50m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Open-Weight Models:**
> **Open weights let you check the numbers, and the licence tells you what you may do with them.** A Llama checkpoint can be downloaded, its config read, its tensors counted and its parameter total reproduced from a formula, which a closed model never allows. But the licence is a separate document with its own conditions (a threshold of 700 million monthly active users, a ban on using the output to improve another large language model, an acceptable use policy), and it changed between generations. Read both: the config for what the model is, the licence text for what you can do.

---

After this lesson you can list what the Llama architecture changed relative to GPT-2 and GPT-3 (pre-norm RMSNorm, SwiGLU, rotary positions, grouped-query attention, no biases), rebuild the parameter counts of five Llama checkpoints from their configs to the last number, work out what grouped-query attention saves in cache, compare the training-token budgets of GPT-3 and the three Llama generations, and read the licence texts instead of a summary of them.

## 1. Visual Mental Models: The Same Decoder, Rebuilt Part by Part

Llama is not a new idea. It is a decoder-only Transformer (Lessons 06 and 10) with several components swapped for ones that had been proposed since the original block, and a different bet on how long to train. The first Llama paper ([Touvron et al., 2023](https://arxiv.org/abs/2302.13971), arXiv 27 February 2023) says that it follows "recent work" and credits each change: pre-normalisation to GPT-3, the SwiGLU activation to PaLM, rotary embeddings to GPT-Neo.

```mermaid
flowchart TD
    G["GPT-2 block"] --> G1["LayerNorm, scale and shift"]
    G --> G2["GELU MLP with 2 matrices, biases"]
    G --> G3["Learned position table added to the input"]
    G --> G4["Full multi-head attention, every head has its own keys and values"]
    L["Llama block"] --> L1["RMSNorm before each sub-block, scale only"]
    L --> L2["SwiGLU MLP with 3 matrices, no biases"]
    L --> L3["Rotary rotation of queries and keys at every layer"]
    L --> L4["Grouped-query attention in the larger models"]
```

The two later generations changed the recipe more than the block. Llama 2 doubled the context and added grouped-query attention to its largest models; Llama 3 kept "a standard, dense Transformer architecture" and, in the words of its paper, its "performance gains are primarily driven by improvements in data quality and diversity as well as by increased training scale".

```mermaid
flowchart TD
    A["Llama 1: arXiv 27 Feb 2023"] --> B["7B, 13B, 33B, 65B parameters, 1.0T to 1.4T tokens, public data only"]
    B --> C["Llama 2: 18 Jul 2023"]
    C --> D["7B, 13B, 70B released, 2.0T tokens, 4,096 context, chat models"]
    D --> E["Llama 3: paper 31 Jul 2024"]
    E --> F["8B, 70B, 405B, about 15T tokens, 128K vocabulary, up to 128K context"]
```

Two facts that the first diagram does not say. First, the stated differences are *measurable on the files*: the lab reads each of them from a config or counts them from a weight file. Second, the three papers do not describe their data to the same depth. Llama 1 lists its sources and sampling shares in a table (CommonCrawl 67%, C4 15%, GitHub 4.5%, Wikipedia 4.5%, books 4.5%, ArXiv 2.5%, StackExchange 2%) and says it uses "publicly available data exclusively". Llama 3 gives only broad shares of its data mix (about 50% general knowledge, 25% mathematical and reasoning tokens, 17% code, 8% multilingual).

---

## 2. Worked Example: Three Components, Checked by Arithmetic

> [!NOTE]
> **A computation on a made-up vector, not a measurement of a trained model.** The vector and the queries below are invented. The point is to verify three properties that the papers state or imply: RMSNorm does not centre its output, rotary scores depend only on distance, and a larger rotary base slows the slowest rotation.

**RMSNorm against LayerNorm.** LayerNorm subtracts the mean and divides by the standard deviation, so its output has mean 0. RMSNorm divides only by the root mean square, which saves the subtraction and one of the two learned vectors (Zhang and Sennrich introduced it; the Llama papers use it before each sub-layer). Its output is not centred.

**Rotary embeddings.** Each pair of numbers in a query or key is rotated by an angle proportional to the token's position, with a different rate for each pair. The dot product of a rotated query and a rotated key then depends on the positions only through their difference, which is what makes it a *relative* position method. The program checks that on a made-up query and key at positions 2 and 0, 10 and 8, 1,002 and 1,000, and 100,002 and 100,000.

### Python (`rmsnorm_and_rope.py`)

```python
import math

# ---- RMSNorm against LayerNorm on one vector --------------------------------------------------------------------
x = [2.0, -1.0, 0.5, 3.5]
eps = 1e-5
mean = sum(x) / len(x)
var = sum((v - mean) ** 2 for v in x) / len(x)
layer_norm = [(v - mean) / math.sqrt(var + eps) for v in x]                  # subtract the mean, divide by the standard deviation
rms = math.sqrt(sum(v * v for v in x) / len(x) + eps)
rms_norm = [v / rms for v in x]                                              # divide by the root mean square only
print("input     ", x, f" mean {mean:.3f}")
print("LayerNorm ", [round(v, 4) for v in layer_norm], f" mean {sum(layer_norm) / 4:+.1e}")
print("RMSNorm   ", [round(v, 4) for v in rms_norm], f" mean {sum(rms_norm) / 4:+.4f}")
print("learned numbers per norm layer at width d: LayerNorm 2d (scale and shift), RMSNorm d (scale only)\n")


# ---- Rotary position embedding: the score depends on the distance only -----------------------------------------
def rotate(vec, pos, base):
    """Rotate each (even, odd) pair of numbers by an angle that grows with the position."""
    out = []
    for i in range(0, len(vec), 2):
        angle = pos * base ** (-i / len(vec))
        c, s = math.cos(angle), math.sin(angle)
        out += [vec[i] * c - vec[i + 1] * s, vec[i] * s + vec[i + 1] * c]
    return out


q = [0.3, -1.2, 0.8, 0.5, -0.7, 1.1, 0.2, -0.4]
k = [1.0, 0.4, -0.6, 0.9, 0.3, -0.2, 0.7, 0.1]
dot = lambda a, b: sum(u * v for u, v in zip(a, b))
print(f"no rotation: q . k = {dot(q, k):.6f}")
for base in (10_000, 500_000):
    print(f"rotary, base {base:,}")
    for m, n in [(2, 0), (10, 8), (1002, 1000), (100_002, 100_000), (7, 0), (1007, 1000)]:
        print(f"   query at {m:>7,}, key at {n:>7,}, distance {m - n}: score {dot(rotate(q, m, base), rotate(k, n, base)):+.6f}")

# ---- How slowly does the slowest pair turn? head width 128 as in Llama 2 70B and Llama 3 -----------------------------
d_head = 128
for base in (10_000, 500_000):
    slowest = 2 * math.pi * base ** ((d_head - 2) / d_head)
    print(f"\nbase {base:,}, head width {d_head}: the slowest pair needs {slowest:,.0f} positions for one full turn")
```

**Output:**

```text
input      [2.0, -1.0, 0.5, 3.5]  mean 1.250
LayerNorm  [0.4472, -1.3416, -0.4472, 1.3416]  mean +0.0e+00
RMSNorm    [0.9562, -0.4781, 0.239, 1.6733]  mean +0.5976
learned numbers per norm layer at width d: LayerNorm 2d (scale and shift), RMSNorm d (scale only)

no rotation: q . k = -0.540000
rotary, base 10,000
   query at       2, key at       0, distance 2: score +1.115306
   query at      10, key at       8, distance 2: score +1.115306
   query at   1,002, key at   1,000, distance 2: score +1.115306
   query at 100,002, key at 100,000, distance 2: score +1.115306
   query at       7, key at       0, distance 7: score +1.025538
   query at   1,007, key at   1,000, distance 7: score +1.025538
rotary, base 500,000
   query at       2, key at       0, distance 2: score +0.991404
   query at      10, key at       8, distance 2: score +0.991404
   query at   1,002, key at   1,000, distance 2: score +0.991404
   query at 100,002, key at 100,000, distance 2: score +0.991404
   query at       7, key at       0, distance 7: score +0.636222
   query at   1,007, key at   1,000, distance 7: score +0.636222

base 10,000, head width 128: the slowest pair needs 54,410 positions for one full turn

base 500,000, head width 128: the slowest pair needs 2,559,196 positions for one full turn
```

What the output shows:

- **RMSNorm does not centre.** For the input with mean 1.25, LayerNorm's output has mean 0 (to rounding), while RMSNorm's has mean +0.5976. A kernel that quietly centres the activations is therefore a different function from RMSNorm. Pretrained weights expect the original one.
- **The score depends on the distance only.** At distance 2 the score is +1.115306 whether the pair sits at positions 2 and 0 or 100,002 and 100,000, and at distance 7 it is +1.025538 in both places. Without rotation the score would be the constant -0.540000 at every position. The program does this for two bases, 10,000 and 500,000: the values differ by base (+1.115306 against +0.991404 at distance 2), but each is constant along its own line.
- **A larger base slows the slowest rotation.** With a head width of 128 (Llama 2 70B and every Llama 3 size), the slowest-turning pair needs 54,410 positions for a full turn at base 10,000 and 2,559,196 at base 500,000. The Llama 3 paper raises the base to 500,000, which it says lets it "better support longer contexts", citing work that showed the value to be effective up to 32,768 tokens; its Table 3 lists RoPE with θ = 500,000. The program does not show that a larger base *works*, only what it changes in the geometry. The Llama 2 configs on the Hub do not list a base at all (the `rope_theta` field is empty in the file), so the library default applies and this lesson does not state a number for Llama 2.

---

## 3. Runnable Python Example: Counting Five Llama Checkpoints to the Last Parameter

The parameter formula for a Llama-style model with no biases, SwiGLU, grouped-query attention, RMSNorm and untied embeddings is:

$$N = L\,(2d^2 + 2\,d\,d_{kv} + 3\,d\,d_{ff} + 2d) + 2Vd + d, \qquad d_{kv} = n_{kv}\cdot\frac{d}{n_{heads}}$$

per layer, the query and output matrices ($2d^2$), the key and value matrices ($2\,d\,d_{kv}$), the three MLP matrices ($3\,d\,d_{ff}$) and two RMSNorm vectors; then the token embedding and the separate output matrix ($2Vd$) and the final norm ($d$). The program applies it to five public mirrors' configs and compares it with the byte totals in their `model.safetensors.index.json` files (bytes divided by 2, since the files are 16-bit). It then checks the width of the SwiGLU layer and prices the key-value cache.

### Python (`llama_parameter_counts.py`)

```python
import math


def llama_params(d, ffn, layers, heads, kv_heads, vocab):
    """Parameters of a Llama-style model: no biases, SwiGLU (3 matrices), grouped-query attention, RMSNorm, untied embeddings."""
    head = d // heads
    attention = 2 * d * d + 2 * d * kv_heads * head            # q and o are d x d, k and v are d x (kv heads x head width)
    mlp = 3 * d * ffn                                          # gate, up and down
    norms = 2 * d                                              # two RMSNorm scale vectors per block
    return layers * (attention + mlp + norms) + 2 * vocab * d + d     # embedding + output matrix + final norm


# name, d, ffn, layers, heads, kv heads, vocab, bytes in the published weight files / 2 bytes per number (config.json and index files, public mirrors)
MODELS = [
    ("Llama 2 7B", 4096, 11008, 32, 32, 32, 32000, 6_738_419_712),
    ("Llama 2 13B", 5120, 13824, 40, 40, 40, 32000, 13_015_869_440),
    ("Llama 2 70B", 8192, 28672, 80, 64, 8, 32000, 68_976_658_432),
    ("Llama 3 8B", 4096, 14336, 32, 32, 8, 128256, 8_030_261_248),
    ("Llama 3 70B", 8192, 28672, 80, 64, 8, 128256, 70_553_706_496),
]
print(f"{'model':<13}{'formula':>16}{'files / 2':>16}{'diff':>14}{'diff per layer':>16}")
for name, d, ffn, layers, heads, kv, vocab, files in MODELS:
    n = llama_params(d, ffn, layers, heads, kv, vocab)
    print(f"{name:<13}{n:>16,}{files:>16,}{files - n:>14,}{(files - n) / layers:>16.0f}")

# the SwiGLU width: the Llama 1 paper uses 2/3 of 4d instead of 4d, so three matrices cost about what two did
for d, ffn_file in [(4096, 11008), (5120, 13824)]:
    target = 2 * 4 * d / 3
    print(f"\nd = {d}: 2/3 x 4d = {target:,.2f}; the file has {ffn_file:,} = {ffn_file // 256} x 256 (next multiple of 256 above: {math.ceil(target / 256) * 256:,})")
    print(f"   parameters in the MLP: three matrices of {d} x {ffn_file} = {3 * d * ffn_file:,}; the classic two of {d} x {4 * d} = {2 * d * 4 * d:,}")

# the key-value cache per token, 16-bit numbers: 2 (key and value) x layers x kv heads x head width x 2 bytes
print(f"\n{'model':<13}{'kv heads':>9}{'bytes/token':>13}{'8K tokens (GiB)':>17}{'if every head had its own':>27}")
for name, d, ffn, layers, heads, kv, vocab, files in MODELS:
    head = d // heads
    cache = 2 * layers * kv * head * 2
    full = 2 * layers * heads * head * 2
    print(f"{name:<13}{kv:>9}{cache:>13,}{cache * 8192 / 2**30:>17.2f}{full * 8192 / 2**30:>20.2f} GiB ({full // cache}x)")
```

**Output:**

```text
model                 formula       files / 2          diff  diff per layer
Llama 2 7B      6,738,415,616   6,738,419,712         4,096             128
Llama 2 13B    13,015,864,320  13,015,869,440         5,120             128
Llama 2 70B    68,976,648,192  68,976,658,432        10,240             128
Llama 3 8B      8,030,261,248   8,030,261,248             0               0
Llama 3 70B    70,553,706,496  70,553,706,496             0               0

d = 4096: 2/3 x 4d = 10,922.67; the file has 11,008 = 43 x 256 (next multiple of 256 above: 11,008)
   parameters in the MLP: three matrices of 4096 x 11008 = 135,266,304; the classic two of 4096 x 16384 = 134,217,728

d = 5120: 2/3 x 4d = 13,653.33; the file has 13,824 = 54 x 256 (next multiple of 256 above: 13,824)
   parameters in the MLP: three matrices of 5120 x 13824 = 212,336,640; the classic two of 5120 x 20480 = 209,715,200

model         kv heads  bytes/token  8K tokens (GiB)  if every head had its own
Llama 2 7B          32      524,288             4.00                4.00 GiB (1x)
Llama 2 13B         40      819,200             6.25                6.25 GiB (1x)
Llama 2 70B          8      327,680             2.50               20.00 GiB (8x)
Llama 3 8B           8      131,072             1.00                4.00 GiB (4x)
Llama 3 70B          8      327,680             2.50               20.00 GiB (8x)
```

Reading it:

- **Llama 3 matches exactly.** For 8B (8,030,261,248) and 70B (70,553,706,496) the formula and the files agree to the last number. This is the same 8,030,261,248 the foundations track counted for Llama 3 8B.
- **Llama 2 is off by 128 per layer.** The weight index of the Llama 2 files lists one `rotary_emb.inv_freq` entry per layer (32 for the 7B, which the CLI workflow below shows) and the Llama 3 files list none. 128 sixteen-bit slots are 256 bytes, which is 64 float32 numbers, and 64 is half of the head width of 128, the number of rotation frequencies in a head. That is consistent with the extra entries being the stored rotary frequencies, but the lesson did not read those tensors' dtype, so it is an explanation that fits and not one that was checked.
- **The SwiGLU width is a rounded number.** The Llama 1 paper uses a dimension of "2/3 4d instead of 4d" so that three matrices cost about as much as the usual two. For $d = 4096$ that is 10,922.67, and the file's 11,008 is the next multiple of 256 (43 x 256). The MLP then has 135,266,304 parameters against 134,217,728 for the classic two matrices of width 4d.
- **Grouped-query attention is why the 70B cache is smaller than the 7B's.** Llama 2 70B has 64 query heads and 8 key-value heads, so its cache is 327,680 bytes per token (2.5 GiB for 8,192 tokens), while the 7B, which has 32 key-value heads, needs 524,288 bytes per token (4 GiB). If the 70B had a key-value head for every query head it would need 20 GiB, 8 times as much. Llama 3 8B's cache of 131,072 bytes per token is a quarter of what full multi-head attention at its size would cost. These are 16-bit numbers; they are what the architecture needs, not a statement about any serving system.

---

## 4. The Lineage in Numbers: Models, Tokens, Compute

The three papers and the GPT-3 paper give enough to compare the training budgets. The program lists parameters, training tokens and their ratio, then checks two consistency points in the papers.

### Python (`llama_training_budgets.py`)

```python
# Numbers from the three Llama papers and the GPT-3 paper (parameters in billions, tokens in trillions).
FAMILY = [
    # model, parameters (B), training tokens (T), context at release, where the numbers come from
    ("GPT-3 175B", 175.0, 0.300, "2,048", "Brown et al., Table 2.1"),
    ("Llama 1 7B", 6.7, 1.0, "2,048", "Touvron et al., Table 2 and Llama 2 paper Table 1"),
    ("Llama 1 13B", 13.0, 1.0, "2,048", "same"),
    ("Llama 1 33B", 32.5, 1.4, "2,048", "same"),
    ("Llama 1 65B", 65.2, 1.4, "2,048", "same"),
    ("Llama 2 7B", 7.0, 2.0, "4,096", "Llama 2 paper, Table 1"),
    ("Llama 2 70B", 70.0, 2.0, "4,096", "same"),
    ("Llama 3 8B", 8.0, 15.0, "8,192 (3.1: up to 128K)", "Llama 3 paper: about 15T tokens; 8,192 from the mirror's config"),
    ("Llama 3 405B", 405.0, 15.6, "up to 128K", "Llama 3 paper, Section 1"),
]
print(f"{'model':<14}{'params (B)':>11}{'tokens (T)':>11}{'tokens / param':>16}  context")
for name, p, t, ctx, _ in FAMILY:
    print(f"{name:<14}{p:>11.1f}{t:>11.3f}{t * 1000 / p:>16.1f}  {ctx}")
print("\nthe Llama 1 paper's quote of the earlier rule: a 10B model on 200B tokens =", 200 / 10, "tokens per parameter")

# Llama 1, Table 1: the pre-training data, a share of the sampling and the epochs over 1.4T tokens
DATA = [("CommonCrawl", 67.0, 1.10), ("C4", 15.0, 1.06), ("Github", 4.5, 0.64), ("Wikipedia", 4.5, 2.45), ("Books", 4.5, 2.23), ("ArXiv", 2.5, 1.06), ("StackExchange", 2.0, 1.03)]
print(f"\nLlama 1 sampling shares add up to {sum(s for _, s, _ in DATA):.1f}%")
print("tokens drawn per source for a 1.4T run (share x 1.4T), with the epochs the paper lists:")
for name, share, epochs in DATA:
    print(f"   {name:<14}{share:>5.1f}%  {share / 100 * 1.4:>6.3f}T tokens drawn, {epochs:.2f} epochs")

# Llama 1, Section 2.4: 380 tokens per second per GPU on 2,048 A100 GPUs for the 65B model
days = 1.4e12 / (380 * 2048) / 86400
print(f"\nLlama 1 65B: 1.4T tokens at 380 tokens/s/GPU on 2,048 GPUs = {days:.1f} days   (the paper says approximately 21)")

# Llama 3, Section 1: compute 3.8e25 flops; the same 6 x parameters x tokens rule as for GPT-3
for name, p, t in [("Llama 3 405B", 405e9, 15.6e12)]:
    print(f"{name}: 6 x {p:.3g} x {t:.3g} = {6 * p * t:.2e} flops   (the paper says 3.8e25)")
```

**Output:**

```text
model          params (B) tokens (T)  tokens / param  context
GPT-3 175B          175.0      0.300             1.7  2,048
Llama 1 7B            6.7      1.000           149.3  2,048
Llama 1 13B          13.0      1.000            76.9  2,048
Llama 1 33B          32.5      1.400            43.1  2,048
Llama 1 65B          65.2      1.400            21.5  2,048
Llama 2 7B            7.0      2.000           285.7  4,096
Llama 2 70B          70.0      2.000            28.6  4,096
Llama 3 8B            8.0     15.000          1875.0  8,192 (3.1: up to 128K)
Llama 3 405B        405.0     15.600            38.5  up to 128K

the Llama 1 paper's quote of the earlier rule: a 10B model on 200B tokens = 20.0 tokens per parameter

Llama 1 sampling shares add up to 100.0%
tokens drawn per source for a 1.4T run (share x 1.4T), with the epochs the paper lists:
   CommonCrawl    67.0%   0.938T tokens drawn, 1.10 epochs
   C4             15.0%   0.210T tokens drawn, 1.06 epochs
   Github          4.5%   0.063T tokens drawn, 0.64 epochs
   Wikipedia       4.5%   0.063T tokens drawn, 2.45 epochs
   Books           4.5%   0.063T tokens drawn, 2.23 epochs
   ArXiv           2.5%   0.035T tokens drawn, 1.06 epochs
   StackExchange   2.0%   0.028T tokens drawn, 1.03 epochs

Llama 1 65B: 1.4T tokens at 380 tokens/s/GPU on 2,048 GPUs = 20.8 days   (the paper says approximately 21)
Llama 3 405B: 6 x 4.05e+11 x 1.56e+13 = 3.79e+25 flops   (the paper says 3.8e25)
```

The pattern is the point of the Llama project, and its papers say so:

- **Many more tokens per parameter than GPT-3.** GPT-3 175B saw about 1.7 tokens per parameter. Llama 1 7B saw about 149, and 65B about 21.5. The Llama 1 paper's reasoning: Hoffmann et al. recommend training a 10B model on 200B tokens (20 tokens per parameter), "we find that the performance of a 7B model continues to improve even after 1T tokens", and because "a smaller one trained longer will ultimately be cheaper at inference", the goal was the best performance at a given inference budget. It claims that LLaMA-13B outperforms GPT-3 (175B) on most benchmarks, "despite being 10x smaller".
- **Llama 3 pushes it further for the small models.** Its paper says that while its scaling laws suggest the flagship is "an approximately compute-optimal size for our training budget", "we also train our smaller models for much longer than is compute-optimal", and that those models "perform better than compute-optimal models at the same inference budget". About 15 trillion tokens on an 8-billion-parameter model is a ratio near 1,875.
- **The compute arithmetic closes.** 1.4 trillion tokens at 380 tokens per second per GPU on 2,048 A100s is 20.8 days, which the Llama 1 paper gives as "approximately 21 days". Six times parameters times tokens for the 405B model is $3.79 \times 10^{25}$, matching the paper's $3.8 \times 10^{25}$ floating-point operations.
- **The papers disagree about each other.** The Llama 2 paper says it trained on 2 trillion tokens; the Llama 3 paper says its predecessor used 1.8T. Both are primary documents, and the lesson uses the Llama 2 paper's own figure for Llama 2. Likewise the Llama 3 paper's Table 3 lists a vocabulary of 128,000, while the config on the Hub has 128,256 rows in its embedding. Both numbers are right about different things (the paper rounds, and the paper's text does not explain the extra 256).
- **What was not released.** The Llama 2 paper says that it also trained 34B models but is "delaying the release of the 34B model due to a lack of time to sufficiently red team", so the Llama 2 row for 34B in its Table 1 describes a model that was not published then.

---

## 5. Practical CLI Workflows

Three inspections that settle most questions about a Llama-family checkpoint before anyone downloads 16 GB.

### Workflow 1: the architecture fields in the config

```bash
set -e
# the architecture fields that separate a Llama-style config from a GPT-2 one (public mirrors of the gated originals)
python - <<'PY'
import json, urllib.request
FIELDS = ["hidden_size", "intermediate_size", "num_hidden_layers", "num_attention_heads", "num_key_value_heads",
          "vocab_size", "max_position_embeddings", "rope_theta", "rms_norm_eps", "hidden_act", "tie_word_embeddings", "torch_dtype"]
repos = ["NousResearch/Llama-2-7b-hf", "NousResearch/Llama-2-70b-hf", "NousResearch/Meta-Llama-3-8B"]
cfgs = []
for repo in repos:
    with urllib.request.urlopen(f"https://huggingface.co/{repo}/resolve/main/config.json") as r:
        cfgs.append(json.load(r))
print(f"{'field':<26}" + "".join(f"{r.split('/')[1]:>22}" for r in repos))
for f in FIELDS:
    print(f"{f:<26}" + "".join(f"{str(c.get(f)):>22}" for c in cfgs))
PY
```

**Output:**

```text
field                              Llama-2-7b-hf        Llama-2-70b-hf       Meta-Llama-3-8B
hidden_size                                 4096                  8192                  4096
intermediate_size                          11008                 28672                 14336
num_hidden_layers                             32                    80                    32
num_attention_heads                           32                    64                    32
num_key_value_heads                           32                     8                     8
vocab_size                                 32000                 32000                128256
max_position_embeddings                     4096                  4096                  8192
rope_theta                                  None                  None              500000.0
rms_norm_eps                               1e-05                 1e-05                 1e-05
hidden_act                                  silu                  silu                  silu
tie_word_embeddings                        False                 False                 False
torch_dtype                              float16               float16              bfloat16
```

Every difference in the first diagram is a field here. `hidden_act` is `silu` (the gate of SwiGLU), `rms_norm_eps` names the RMS normalisation, `num_key_value_heads` is smaller than `num_attention_heads` where grouped-query attention is used (8 against 64 for Llama 2 70B and 8 against 32 for Llama 3 8B, but 32 against 32 for the Llama 2 7B), and `rope_theta` is 500,000 for Llama 3 and absent for Llama 2. `tie_word_embeddings` is false everywhere: the output matrix is separate, unlike GPT-2's. The `max_position_embeddings` of 4,096 and 8,192 are the context sizes of the April-2024 Llama 3 and the Llama 2 files; the 128K context belongs to Llama 3.1 and its paper.

### Workflow 2: the weight index

```bash
set -e
# what does the index of the weight files list? count the tensors, and the rotary frequency buffers
python - <<'PY'
import json, urllib.request
for repo in ["NousResearch/Llama-2-7b-hf", "NousResearch/Meta-Llama-3-8B"]:
    with urllib.request.urlopen(f"https://huggingface.co/{repo}/resolve/main/model.safetensors.index.json") as r:
        index = json.load(r)
    names = list(index["weight_map"])
    inv = [n for n in names if "inv_freq" in n]
    print(f"{repo.split('/')[1]:<18}{len(names):>5} tensors, total_size {index['metadata']['total_size']:,} bytes, {len(inv)} rotary 'inv_freq' entries, shards: {len(set(index['weight_map'].values()))}")
    print("   outside the blocks:", sorted(n for n in names if not n.startswith("model.layers.")))
PY
```

**Output:**

```text
Llama-2-7b-hf       323 tensors, total_size 13,476,839,424 bytes, 32 rotary 'inv_freq' entries, shards: 2
   outside the blocks: ['lm_head.weight', 'model.embed_tokens.weight', 'model.norm.weight']
Meta-Llama-3-8B     291 tensors, total_size 16,060,522,496 bytes, 0 rotary 'inv_freq' entries, shards: 4
   outside the blocks: ['lm_head.weight', 'model.embed_tokens.weight', 'model.norm.weight']
```

The index of the Llama 2 7B files lists 323 tensors, of which 32 are the rotary buffers noted above, in 2 shards; Llama 3 8B has 291 tensors in 4 shards and no such buffers. Both list `lm_head.weight` (the separate output matrix), `model.embed_tokens.weight` and `model.norm.weight` outside the layers. The totals in bytes are the numbers the program of Section 3 divided by two. Reading the index is the fast way to find out how many bytes a download is, which dtype it is in and whether the head is tied.

### Workflow 3: the licence texts, read from the source

```bash
set -e
# read the licence texts instead of a summary of them
for v in "llama:Llama 2" "llama3:Llama 3"; do
  repo=${v%%:*}; name=${v#*:}
  echo "== $name licence file (meta-llama/$repo, main branch)"
  curl -sL "https://raw.githubusercontent.com/meta-llama/$repo/main/LICENSE" | python -c "
import re, sys
text = ' '.join(sys.stdin.read().split())              # join the hard-wrapped lines
head = re.search(r'(Meta )?Llama \d Version Release Date: [A-Za-z]+ \d+, \d{4}', text)
print(head.group(0))
for sentence in re.split(r'(?<=[.])\s+(?=[A-Z0-9(])', text):
    low = sentence.lower()
    if '700 million' in low or 'improve any other large language model' in low or low.startswith(('i. if you distribute', 'i. if you')):
        print('  -', sentence[:300])
"
done
echo "== Llama 1 model card (facebookresearch/llama, llama_v1 branch)"
curl -sL https://raw.githubusercontent.com/facebookresearch/llama/refs/heads/llama_v1/MODEL_CARD.md | grep -A1 -i '^\*\*License'
```

**Output:**

```text
== Llama 2 licence file (meta-llama/llama, main branch)
Llama 2 Version Release Date: July 18, 2023
  - You will not use the Llama Materials or any output or results of the Llama Materials to improve any other large language model (excluding Llama 2 or derivative works thereof).
  - If, on the Llama 2 version release date, the monthly active users of the products or services made available by or for Licensee, or Licensee's affiliates, is greater than 700 million monthly active users in the preceding calendar month, you must request a license from Meta, which Meta may grant to y
== Llama 3 licence file (meta-llama/llama3, main branch)
Meta Llama 3 Version Release Date: April 18, 2024
  - You will not use the Llama Materials or any output or results of the Llama Materials to improve any other large language model (excluding Meta Llama 3 or derivative works thereof).
  - If, on the Meta Llama 3 version release date, the monthly active users of the products or services made available by or for Licensee, or Licensee’s affiliates, is greater than 700 million monthly active users in the preceding calendar month, you must request a license from Meta, which Meta may grant
== Llama 1 model card (facebookresearch/llama, llama_v1 branch)
**License**
Non-commercial bespoke license
```

The two licences read very alike. Each carries the 700-million threshold, evaluated on the monthly active users "on the version's release date", with Meta free to grant or refuse a licence "in its sole discretion" above it; and each forbids using the materials or "any output or results" to improve another large language model, with an exception for Llama derivatives. The Llama 3 licence file also requires the words "Built with Meta Llama 3" to be displayed on a related website or product documentation when you distribute the materials. Llama 1's model card names "Non-commercial bespoke license". The files read are those at the head of each repository's main branch when this lesson was written, and the Llama 3 paper says the later models are released "under an updated version of the Llama 3 Community License", so the lesson makes no claim about the text that applies to Llama 3.1.

---

## Going deeper: what "open-weight" does and does not give you

**What it gives.** Everything in Sections 2 to 5 came from public files: the config, the weight index, the tokenizer and the licence. With them you can verify the architecture claims, estimate memory and cache (Lesson 08's arithmetic with Llama's numbers), compare models by their documented training budgets, run the model on your own hardware, fine-tune it, and measure it. None of this is possible for a model that only answers through an API (Lesson 09).

**What it does not give.** Several things stay outside the files. The training data are described, to different depths, in papers, not released with the weights. The training code and the exact recipe are not in a checkpoint. And the licence is a contract with conditions, which is why "open-weight" is used for these models instead of "open source": the terms above restrict at scale and restrict a use of the outputs. Whether a licence counts as open source under a particular definition is a question about that definition's text, which this lesson did not open. State what the licence says and leave the label to the reader. This is also not legal advice: if a product depends on the licence, read the current text for the exact version you ship.

**Why the lineage matters to an engineer.** Open weights turned several claims into checkable ones: LLaMA-13B against GPT-3's benchmarks, the 70B model's cache size, the parameter total of every size. They also created a family of derivative checkpoints (fine-tunes, quantised copies, re-uploads) whose configs may differ from the original's, so a checkpoint's name is not evidence of its architecture. The mirrors used in this lesson, for example, are public re-uploads of the gated originals, and the lesson read their configs and indexes, not Meta's own files.

**What would change the numbers.** Quantisation changes bytes per parameter, a different serving stack changes the cache layout, and longer contexts (Llama 3.1's 128K) change the cache by the factor of 16 that the context length implies at 8,192. The formulas of Section 3 are the starting point, not the final budget.

---

## Hands-on lab: rebuild, price and read

**Goal.** By the end you will have checked three components by arithmetic, rebuilt five parameter counts from public configs, priced the cache under grouped-query attention, compared training budgets with the papers' own numbers, and read the licence clauses from the source.

**Setup.** Steps 1 to 3 are standard-library Python (Run button). Step 4 needs `torch` and `transformers` (nothing is downloaded: the model is built from a tiny config with random weights). Step 5 needs `curl` and network access.

### Step 1: RMSNorm and rotary positions

Run the program of Section 2. Add a pair at distance 2 with the query at position 5,000,002 and the key at 5,000,000 and predict the score before you run it.

### Change one thing and predict

In the parameter program, change the Llama 3 8B row's `kv_heads` from 8 to 32 (as if every query head had its own key and value). **Before you run it**, predict the new parameter count and the new cache per token.

<details>
<summary>Answer</summary>

Only the key and value matrices change: each grows from 4,096 x 1,024 to 4,096 x 4,096, so 25,165,824 more parameters per layer, and over 32 layers the total grows by 805,306,368, from 8,030,261,248 to 8,835,567,616. The cache per token grows fourfold, from 131,072 to 524,288 bytes (4 GiB for 8,192 tokens instead of 1 GiB). This is the same change as the "kv_heads=32" experiment in the foundations track, now seen from the cache side:

```text
model                 formula       files / 2    diff  diff per layer
Llama 2 7B      6,738,415,616   6,738,419,712   4,096             128
Llama 2 13B    13,015,864,320  13,015,869,440   5,120             128
Llama 2 70B    68,976,648,192  68,976,658,432  10,240             128
Llama 3 8B      8,835,567,616   8,030,261,248-805,306,368       -25165824
Llama 3 70B    70,553,706,496  70,553,706,496       0               0

d = 4096: 2/3 x 4d = 10,922.67; the file has 11,008 = 43 x 256 (next multiple of 256 above: 11,008)
   parameters in the MLP: three matrices of 4096 x 11008 = 135,266,304; the classic two of 4096 x 16384 = 134,217,728

d = 5120: 2/3 x 4d = 13,653.33; the file has 13,824 = 54 x 256 (next multiple of 256 above: 13,824)
   parameters in the MLP: three matrices of 5120 x 13824 = 212,336,640; the classic two of 5120 x 20480 = 209,715,200

model         kv heads  bytes/token  8K tokens (GiB)  if every head had its own
Llama 2 7B          32      524,288             4.00                4.00 GiB (1x)
Llama 2 13B         40      819,200             6.25                6.25 GiB (1x)
Llama 2 70B          8      327,680             2.50               20.00 GiB (8x)
Llama 3 8B          32      524,288             4.00                4.00 GiB (1x)
Llama 3 70B          8      327,680             2.50               20.00 GiB (8x)
```
</details>

### Step 2: Rebuild the counts

Run the program of Section 3 and confirm the diff column: zero for Llama 3 and 128 per layer for Llama 2. Then make up a config of your own (say 24 layers, width 2,048, 16 heads, 4 key-value heads, MLP width 5,632, vocabulary 32,000), count it, and say what the cache is per token.

### Step 3: Compare the budgets

Run the program of Section 4. Which model has the highest tokens per parameter, and which has the lowest among the Llama models? Use the 6 x parameters x tokens rule to compute the training compute of Llama 3 8B on 15T tokens and write down how it compares with GPT-3's 3.14e23.

### Step 4: Check the formula in the library

Run the real program below: it builds a tiny Llama with `transformers`, counts its parameters, looks for biases, lists the MLP matrices and compares the library's RMSNorm with the lesson's by-hand version.

```python
import math
import torch
from transformers import LlamaConfig, LlamaForCausalLM
from transformers.models.llama.modeling_llama import LlamaRMSNorm

# 1. A tiny Llama built from scratch (random weights, nothing downloaded): does the parameter formula hold in the library?
d, ffn, layers, heads, kv, vocab = 64, 176, 3, 8, 2, 1000
cfg = LlamaConfig(hidden_size=d, intermediate_size=ffn, num_hidden_layers=layers, num_attention_heads=heads,
                  num_key_value_heads=kv, vocab_size=vocab, tie_word_embeddings=False, max_position_embeddings=256)
model = LlamaForCausalLM(cfg)
head = d // heads
formula = layers * (2 * d * d + 2 * d * kv * head + 3 * d * ffn + 2 * d) + 2 * vocab * d + d
counted = sum(p.numel() for p in model.parameters())
print(f"tiny Llama: formula {formula:,}  counted by PyTorch {counted:,}  equal: {formula == counted}")
print("biases anywhere:", any(name.endswith(".bias") for name, _ in model.named_parameters()))
print("norm layer type:", type(model.model.norm).__name__, " MLP matrices per block:", sorted(n for n, _ in model.model.layers[0].mlp.named_children()))
print("key projection shape:", tuple(model.model.layers[0].self_attn.k_proj.weight.shape), "= (kv heads x head width, d) =", (kv * head, d))

# 2. The library's RMSNorm against the formula of the previous section
x = torch.tensor([[2.0, -1.0, 0.5, 3.5]])
norm = LlamaRMSNorm(4, eps=1e-5)
by_hand = x / math.sqrt((x ** 2).mean().item() + 1e-5)
print("\nLlamaRMSNorm output:", [round(v, 4) for v in norm(x)[0].tolist()], " by hand:", [round(v, 4) for v in by_hand[0].tolist()])
```

**Output:**

```text
tiny Llama: formula 260,544  counted by PyTorch 260,544  equal: True
biases anywhere: False
norm layer type: LlamaRMSNorm  MLP matrices per block: ['act_fn', 'down_proj', 'gate_proj', 'up_proj']
key projection shape: (16, 64) = (kv heads x head width, d) = (16, 64)

LlamaRMSNorm output: [0.9562, -0.4781, 0.239, 1.6733]  by hand: [0.9562, -0.4781, 0.239, 1.6733]
```

The formula matches the library's count (260,544 both ways), there are no bias parameters anywhere, the MLP has `gate_proj`, `up_proj` and `down_proj`, the key projection has 16 rows (2 key-value heads of 8 numbers) instead of 64, and `LlamaRMSNorm` gives the same numbers as the hand computation.

### Step 5: Licences and indexes

Run the three CLI workflows. Find the sentence in each licence that limits what you may do with the model's *outputs*, and write down in your own words one condition of the Llama 3 licence that a product team would need to track.

### Stretch

Pick any model on the Hub with a Llama-style config and write its row for the table of Section 3: compute its parameters and compare with its index total, then say whether the difference is zero, a per-layer constant, or something else. No solution is given.

### What you should have noticed

The Llama papers describe a small number of component swaps and a long training budget, and each claim can be checked against a file. The counts match to the last number where the files hold only parameters and differ by a constant where the files also store buffers, so a mismatch is information, not noise. The licences are as much part of the model as the config: they are documents with dates, version-specific wording and conditions that need tracking.

---

## Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: A teammate's fused kernel for normalisation "subtracts the mean first, to be safe". The model's JSON outputs get worse. What do you check?</b></summary>

**Whether it is RMSNorm or LayerNorm that the weights expect.** Llama-family checkpoints use RMSNorm, whose output is not centred (mean +0.5976 on the lab's vector against 0 for LayerNorm). A kernel that centres first computes a different function from the one the weights were trained with. Compare the kernel's output with the library's `LlamaRMSNorm` on a random tensor, as in Step 4, before testing on the task.
</details>

<details>
<summary><b>Checkpoint 2: A planning document sizes GPUs for a Llama 2 70B deployment using 64 key-value heads. What is wrong and what changes?</b></summary>

**The config says 8.** `num_key_value_heads` is 8 for the 70B, so the cache is 327,680 bytes per token (2.5 GiB for 8,192 tokens), not the 20 GiB that 64 key-value heads would need. Read the field from the config, not from the model's name or a blog post, and recompute memory with it. For Llama 2 7B the same field is 32, so the same formula gives a larger cache per token for the smaller model.
</details>

<details>
<summary><b>Checkpoint 3: Legal asks whether the product can use the model's answers to train a smaller model. What do you do?</b></summary>

**Read the licence version you ship.** The Llama 2 and Llama 3 licence files both contain the sentence that bars using the materials or any output or results of them to improve any other large language model, with an exception for the Llama family itself. Quote the sentence from the licence of the exact version, record its release date, and let counsel decide. The lesson reads the text; it does not interpret it, and it makes no claim about licences it did not open (Llama 3.1, or any fine-tune with its own licence).
</details>

---

## Key takeaways

- **What did the Llama architecture change relative to GPT-2?** Pre-norm RMSNorm (one learned vector, no centring), a SwiGLU MLP with three matrices and no biases, rotary positions instead of a learned table, and grouped-query attention in the larger models.
- **Can you rebuild a Llama parameter count?** Yes: $N = L(2d^2 + 2dd_{kv} + 3dd_{ff} + 2d) + 2Vd + d$ reproduces Llama 3 8B (8,030,261,248) and 70B (70,553,706,496) exactly, and the Llama 2 files by 128 per layer, the size of the stored rotary buffers.
- **What does grouped-query attention save?** Llama 2 70B's 8 key-value heads give 327,680 bytes of cache per token, 8 times less than 64 heads, and less than the 524,288 of the 7B model.
- **Why does the rotary base matter?** Scores depend only on distance (+1.115306 at distance 2 at any position), and raising the base from 10,000 to 500,000 stretches the slowest rotation from 54,410 to 2,559,196 positions.
- **How do the Llama training budgets differ from GPT-3's?** GPT-3 saw about 1.7 tokens per parameter, Llama 1 7B about 149, Llama 3 8B about 1,875, because the goal was the best model at a given inference cost.
- **What do the licences say?** Llama 2 and Llama 3 both require a licence from Meta above 700 million monthly active users on the release date and bar using the outputs to improve another large language model; the Llama 1 model card names a non-commercial bespoke licence.
- **What does open-weight not give you?** The training data, the training code and a licence without conditions; the config and the weights are checkable, the rest is described in papers or governed by a contract.

## Glossary: terms in one line

- **RMSNorm**: normalisation that divides by the root mean square without subtracting the mean, with one learned scale vector.
- **SwiGLU**: an MLP whose hidden layer is a gate (SiLU of one projection) times another projection, with three matrices in all.
- **rotary position embedding (RoPE)**: rotating pairs of query and key numbers by position-dependent angles so that scores depend on distance.
- **grouped-query attention (GQA)**: several query heads sharing one key-value head, which shrinks the key-value cache.
- **tokens per parameter**: training tokens divided by parameters, a measure of how long a model was trained for its size.
- **open-weight**: a model whose weights can be downloaded under a licence, as distinct from one whose data, code and terms are all unrestricted.
- **monthly active users clause**: the licence term that requires a separate licence from Meta above 700 million monthly active users.
- **weight index**: the JSON file listing every tensor of a sharded checkpoint and the total size in bytes.

---

## Further Reading & Sources

- [LLaMA: Open and Efficient Foundation Language Models (Touvron et al., 2023)](https://arxiv.org/abs/2302.13971) - Sections 1 and 2 (data, architecture, Table 1 and Table 2), Section 2.4 (training speed).
- [Llama 2: Open Foundation and Fine-Tuned Chat Models (Touvron et al., 2023)](https://arxiv.org/abs/2307.09288) - Section 1 (what was released, the unreleased 34B), Section 2 and Table 1.
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - Section 1 (tokens, compute), Section 3.2 (architecture, Table 3), Section 3.4 (training recipe).
- [Llama 2 licence file](https://github.com/meta-llama/llama/blob/main/LICENSE) and [Llama 3 licence file](https://github.com/meta-llama/llama3/blob/main/LICENSE) - the texts read in the lab.
- [Llama 1 model card](https://github.com/facebookresearch/llama/blob/llama_v1/MODEL_CARD.md) - the licence line.
- Configs and weight indexes of the public mirrors [`NousResearch/Llama-2-7b-hf`](https://huggingface.co/NousResearch/Llama-2-7b-hf), [`NousResearch/Llama-2-70b-hf`](https://huggingface.co/NousResearch/Llama-2-70b-hf) and [`NousResearch/Meta-Llama-3-8B`](https://huggingface.co/NousResearch/Meta-Llama-3-8B).

---

## Next

Continue to **[12-mixture-of-experts-the-core-idea](../12-mixture-of-experts-the-core-idea/README.md)** to see how a model can hold many more parameters than it uses for any one token.
