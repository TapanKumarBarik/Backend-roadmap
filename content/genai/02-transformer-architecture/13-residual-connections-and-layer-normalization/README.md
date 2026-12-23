# Residual Connections and Layer Normalization

> **Difficulty**: Intermediate | **Estimated Time**: 40m | **Hands-On**: Mandatory

> [!TIP]
> **The question this lesson answers:** why does every sub-layer of a Transformer add its output back onto its input, what does normalization do to the numbers, and why did the position of the normalization move between the 2017 paper and the models of today?
> **Answer in one line:** the residual connection `x + f(x)` gives every layer a direct path for the signal and the gradient; normalization keeps each token's numbers at a fixed scale; and putting the normalization inside the branch (Pre-LN, as in GPT-2 and Llama) instead of after the addition (Post-LN, as in 2017) leaves that direct path untouched.

After this lesson you can compute LayerNorm and RMSNorm by hand, write both block layouts, and read a model's weight file to see which one it uses.

---

## 1. Two layouts of the same ingredients

Each block has two sub-layers (attention, FFN). Each sub-layer is wrapped in a residual connection and a normalization. The order is what differs.

**Post-LN, the original 2017 design.** Section 3.1 of the paper writes the output of each sub-layer as `LayerNorm(x + Sublayer(x))`: add first, then normalize the sum.

```mermaid
flowchart TD
    A["x"] --> B["Sublayer"]
    A --> C["add"]
    B --> C
    C --> D["LayerNorm"]
    D --> E["output"]
```

**Pre-LN, used by GPT-2 and Llama.** The GPT-2 paper says layer normalization "was moved to the input of each sub-block", with one more normalization after the final block. The Llama paper says it normalizes "the input of each transformer sub-layer, instead of normalizing the output". The sum is not normalized, so the path from input to output never passes through a normalization.

```mermaid
flowchart TD
    A["x"] --> N["Norm"]
    N --> B["Sublayer"]
    A --> C["add"]
    B --> C
    C --> E["output"]
```

The two normalizations compute different things:

$$\text{LayerNorm}(x) = \frac{x - \mu}{\sqrt{\sigma^2 + \epsilon}} \odot \gamma + \beta, \qquad \text{RMSNorm}(x) = \frac{x}{\sqrt{\frac{1}{d}\sum_i x_i^2 + \epsilon}} \odot \gamma$$

$\mu$ and $\sigma^2$ are the mean and variance of the $d$ numbers of one token (not across tokens and not across a batch). $\gamma$ and $\beta$ are learned vectors of length $d$. RMSNorm (Zhang and Sennrich, 2019) drops the mean subtraction and the $\beta$.

---

## 2. Worked Example: normalize four numbers by hand

> [!NOTE]
> **A constructed example.** The four numbers are chosen for easy arithmetic. Every value below is printed by the program in Section 3. $\gamma = 1$, $\beta = 0$ and $\epsilon = 10^{-5}$ (the value in the GPT-2 and Llama 3 configs).

Take one token with $x = (2, -1, 3, -2)$.

**LayerNorm.** The mean is $(2 - 1 + 3 - 2)/4 = 0.5$. The deviations are $(1.5, -1.5, 2.5, -2.5)$. The variance is $(2.25 + 2.25 + 6.25 + 6.25)/4 = 4.25$ and its square root is $2.0616$. Dividing: $1.5/2.0616 = 0.7276$ and $2.5/2.0616 = 1.2127$, so LayerNorm gives $(0.7276, -0.7276, 1.2127, -1.2127)$: zero mean and variance 1.

**RMSNorm.** The mean of the squares is $(4 + 1 + 9 + 4)/4 = 4.5$ and its square root is $2.1213$. Dividing: $(0.9428, -0.4714, 1.4142, -0.9428)$. The mean of the squares is now 1, but the mean is $0.2357$, not 0: RMSNorm does not re-centre.

Both rescale the token so its size no longer depends on how large the incoming numbers were. That matters because the residual stream is a running sum, and its numbers grow as blocks add to it.

---

## 3. Runnable Python Example: LayerNorm and RMSNorm side by side

Standard library only, so the Run button runs it. After the two tables, it multiplies $x$ by 10 and adds 100 to see what each normalization ignores. The output was pasted from a run.

```python
import math

EPS = 1e-5


def layer_norm(x):
    n = len(x)
    mean = sum(x) / n
    var = sum((v - mean) ** 2 for v in x) / n
    return [(v - mean) / math.sqrt(var + EPS) for v in x], mean, var


def rms_norm(x):
    n = len(x)
    ms = sum(v * v for v in x) / n
    return [v / math.sqrt(ms + EPS) for v in x], ms


def show(name, v):
    print(f"{name:<22}" + "  ".join(f"{t:8.4f}" for t in v))


x = [2.0, -1.0, 3.0, -2.0]
ln, mean, var = layer_norm(x)
rn, ms = rms_norm(x)
print(f"x = {x}   mean = {mean}   variance = {var}   mean square = {ms}")
show("LayerNorm(x)", ln)
show("RMSNorm(x)", rn)

print()
print("After LayerNorm: mean = %.6f, variance = %.6f" % (sum(ln) / 4, sum(v * v for v in ln) / 4))
print("After RMSNorm:   mean = %.6f, mean square = %.6f" % (sum(rn) / 4, sum(v * v for v in rn) / 4))

print()
show("LayerNorm(10 * x)", layer_norm([10 * v for v in x])[0])
show("RMSNorm(10 * x)", rms_norm([10 * v for v in x])[0])
show("LayerNorm(x + 100)", layer_norm([v + 100 for v in x])[0])
show("RMSNorm(x + 100)", rms_norm([v + 100 for v in x])[0])
```

**Output:**

```text
x = [2.0, -1.0, 3.0, -2.0]   mean = 0.5   variance = 4.25   mean square = 4.5
LayerNorm(x)            0.7276   -0.7276    1.2127   -1.2127
RMSNorm(x)              0.9428   -0.4714    1.4142   -0.9428

After LayerNorm: mean = 0.000000, variance = 0.999998
After RMSNorm:   mean = 0.235702, mean square = 0.999998

LayerNorm(10 * x)       0.7276   -0.7276    1.2127   -1.2127
RMSNorm(10 * x)         0.9428   -0.4714    1.4142   -0.9428
LayerNorm(x + 100)      0.7276   -0.7276    1.2127   -1.2127
RMSNorm(x + 100)        1.0147    0.9849    1.0247    0.9749
```

The variance prints 0.999998, not 1, because of the $\epsilon$ in the denominator. Both normalizations ignore a scale change (multiplying by 10). Only LayerNorm also ignores a shift (adding 100): that is the "re-centring" that RMSNorm gives up.

---

## 3b. Runnable Python Example, continued: gamma and beta, constant inputs, and where scale invariance ends

Section 3's normalizations had $\gamma = 1$ and $\beta = 0$. In a trained model they are learned vectors, and the $\epsilon$ in the denominator, which looks like a technicality, decides what happens at the edges. This second standard-library program shows the three edge cases a practitioner meets: the learned scale and shift, an input with no variation, and an input so small that $\epsilon$ is no longer negligible. The output was pasted from a run.

```python
import math

EPS = 1e-5


def layer_norm(x, gamma=1.0, beta=0.0):
    n = len(x)
    mean = sum(x) / n
    var = sum((v - mean) ** 2 for v in x) / n
    return [gamma * (v - mean) / math.sqrt(var + EPS) + beta for v in x]


def rms_norm(x, gamma=1.0):
    ms = sum(v * v for v in x) / len(x)
    return [gamma * v / math.sqrt(ms + EPS) for v in x]


def length(v):
    return math.sqrt(sum(t * t for t in v))


x = [2.0, -1.0, 3.0, -2.0]
print("learned scale and shift: gamma = 2, beta = 1 on LayerNorm(x):", [round(v, 4) for v in layer_norm(x, 2.0, 1.0)])

print("\nall four numbers equal [5, 5, 5, 5]:")
print("   LayerNorm:", layer_norm([5.0] * 4), "  (no variation left to normalize)")
print("   RMSNorm:  ", [round(v, 4) for v in rms_norm([5.0] * 4)])

print("\nscale invariance, and where it ends (length of the normalized vector, ideal = 2.0 for 4 numbers):")
print("   scale of x   LayerNorm length   RMSNorm length")
for scale in (100.0, 1.0, 0.01, 0.003, 0.001, 0.0001):
    xs = [scale * v for v in x]
    print(f"   {scale:10}   {length(layer_norm(xs)):14.4f}   {length(rms_norm(xs)):14.4f}")
```

**Output:**

```text
learned scale and shift: gamma = 2, beta = 1 on LayerNorm(x): [2.4552, -0.4552, 3.4254, -1.4254]

all four numbers equal [5, 5, 5, 5]:
   LayerNorm: [0.0, 0.0, 0.0, 0.0]   (no variation left to normalize)
   RMSNorm:   [1.0, 1.0, 1.0, 1.0]

scale invariance, and where it ends (length of the normalized vector, ideal = 2.0 for 4 numbers):
   scale of x   LayerNorm length   RMSNorm length
        100.0           2.0000           2.0000
          1.0           2.0000           2.0000
         0.01           1.9769           1.9781
        0.003           1.7807           1.7911
        0.001           1.0922           1.1142
       0.0001           0.1301           0.1339
```

- **Learned scale and shift.** With $\gamma = 2$ and $\beta = 1$, the normalized $(0.7276, -0.7276, 1.2127, -1.2127)$ becomes $(2.4552, -0.4552, 3.4254, -1.4254)$: each number is $2 \times$ the normalized value plus 1. The model can therefore *undo* the normalization if it wants to, which is why normalizing does not reduce what a layer can represent.
- **A constant input.** LayerNorm of $(5, 5, 5, 5)$ is exactly $(0, 0, 0, 0)$: after subtracting the mean there is nothing left. RMSNorm gives $(1, 1, 1, 1)$, because it never subtracts the mean. The two norms disagree completely on this input; it is the clearest demonstration of what "re-centring" means.
- **Where scale invariance ends.** For inputs between 100 and 1 times the original, both norms output a vector of the same length, 2.0 (the square root of 4 numbers). Shrink the input and the length starts falling: 1.9769 at scale 0.01, 1.0922 at 0.001 and 0.1301 at 0.0001. The reason is $\epsilon = 10^{-5}$: when the variance of the input is no larger than $\epsilon$, the denominator stops following the input's size. "Normalization makes the scale irrelevant" is true only while the input is large against $\sqrt{\epsilon}$.

<!-- play: genai-norm -->

## Practical CLI Workflows: four norm layouts in four weight files

Which normalization a model uses, and whether it has a shift, is written in its files. The program below reads the header of four public weight files (BERT base, GPT-2 small, T5 base, the first shard of Llama 3 8B) and their `config.json`, selects the normalization tensors by name, and prints how many there are, how much of the model they are, whether a shift (`bias` or `beta`) exists and what $\epsilon$ the config sets. It needs network access.

```python
import json
import math
import re
import struct
import urllib.request


def get(url, a, b):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"Range": f"bytes={a}-{b}"})).read()


def header(url):
    n = struct.unpack("<Q", get(url, 0, 7))[0]
    h = json.loads(get(url, 8, 7 + n))
    h.pop("__metadata__", None)
    return h


HUB = "https://huggingface.co/%s/resolve/main/%s"
MODELS = [   # name, repo, weight file, regex of norm tensors, config key of the epsilon
    ("BERT base", "google-bert/bert-base-uncased", "model.safetensors", r"bert\.(embeddings|encoder\.layer\.\d+\.(attention\.output|output))\.LayerNorm\.(gamma|beta)", "layer_norm_eps"),
    ("GPT-2 small", "openai-community/gpt2", "model.safetensors", r"(h\.\d+\.ln_[12]|ln_f)\.(weight|bias)", "layer_norm_epsilon"),
    ("T5 base", "google-t5/t5-base", "model.safetensors", r".*layer_norm\.weight", "layer_norm_epsilon"),
    ("Llama 3 8B", "NousResearch/Meta-Llama-3-8B", "model-00001-of-00004.safetensors", r"model\.layers\.\d+\.(input|post_attention)_layernorm\.weight", "rms_norm_eps"),
]
for name, repo, filename, pattern, eps_key in MODELS:
    h = header(HUB % (repo, filename))
    norms = {k: v["shape"] for k, v in h.items() if re.fullmatch(pattern, k)}
    n_norm = sum(math.prod(s) for s in norms.values())
    n_all = sum(math.prod(v["shape"]) for k, v in h.items() if not k.endswith(".attn.bias"))
    has_bias = any(k.endswith(("bias", "beta")) for k in norms)
    eps = json.loads(get(HUB % (repo, "config.json"), 0, 10 ** 6)).get(eps_key)
    print(f"{name:12} {len(norms):3} norm tensors in this file, {n_norm:>7,} weights ({n_norm / n_all:.4%}), bias/shift present: {has_bias!s:5}, epsilon {eps}")
```

**Output:**

```text
BERT base     50 norm tensors in this file,  38,400 weights (0.0349%), bias/shift present: True , epsilon 1e-12
GPT-2 small   50 norm tensors in this file,  38,400 weights (0.0309%), bias/shift present: True , epsilon 1e-05
T5 base       62 norm tensors in this file,  47,616 weights (0.0214%), bias/shift present: False, epsilon 1e-06
Llama 3 8B    18 norm tensors in this file,  73,728 weights (0.0030%), bias/shift present: False, epsilon 1e-05
```

How to read the table:

- **BERT base** has 50 norm tensors: a norm after the embeddings plus two per layer, each with `gamma` (scale) and `beta` (shift): 12 layers x 2 norms x 2 tensors, plus 2. It uses LayerNorm, placed after the sub-layers as in the 2017 design (the tensor names `attention.output.LayerNorm` and `output.LayerNorm` are consistent with a norm after each sub-layer, but names alone do not prove placement; Section 3.1 of the 2017 paper states it), and its $\epsilon$ is $10^{-12}$, much smaller than the $10^{-5}$ and $10^{-6}$ of the others.
- **GPT-2 small** has 50 tensors as well (12 blocks x 2 norms x weight and bias, plus `ln_f`), $\epsilon = 10^{-5}$.
- **T5 base** has 62 tensors, only weights, and $\epsilon = 10^{-6}$. Its paper explains why: "We use a simplified version of layer normalization where the activations are only rescaled and no additive bias is applied", applied "to the input of each subcomponent". It is Pre-LN and it is, in effect, an RMS-style norm, years before the name RMSNorm was common. The count 62 is 12 encoder blocks x 2 + 12 decoder blocks x 3 + 2 final norms.
- **Llama 3 8B** (first shard, 9 layers of the 32) has 18 tensors, one `input_layernorm` and one `post_attention_layernorm` per layer, weights only, $\epsilon = 10^{-5}$.
- **Every model spends well under 0.1% of its parameters on norms.** The file tells you the *structure*; the papers tell you where each norm sits.

Two habits from this table. When you port a model, copy $\epsilon$ from its config: using $10^{-5}$ where the model was trained with $10^{-12}$ or $10^{-6}$ changes outputs slightly, and the edge case of the previous section is where it matters. And when you read a model's names, "post" in `post_attention_layernorm` is about *position in the block* (after attention, before the feed-forward network), not about Post-LN.

---

## Going deeper: why the order matters, and what the real models do

**The residual connection.** If a block computes $y = x + f(x)$, then $\partial y / \partial x = I + \partial f / \partial x$: the identity is always part of the derivative, so the gradient reaching an early layer contains a term that did not pass through any later $f$. He et al. (2015) introduced the idea for image networks: they "explicitly reformulate the layers as learning residual functions with reference to the layer inputs", and trained networks of up to 152 layers on ImageNet. In a Transformer the vector that flows down the stack is often called the **residual stream**: every attention head and FFN reads from it and adds to it.

**Post-LN versus Pre-LN.** In Post-LN the normalization sits on the stream itself, so every layer rescales the sum. Xiong et al. (2020) prove with mean-field theory that at initialization, in a Post-LN Transformer, "the expected gradients of the parameters near the output layer are large", which makes a large learning rate unstable and is why the warm-up stage is needed. For Pre-LN they find gradients well-behaved at initialization and report that warm-up can be removed. Lab step 3 gives a small look at this, with the caveats stated there.

**Which models use which.** The 2017 model is Post-LN with LayerNorm. GPT-2 moved to Pre-LN and, per its paper, also "scale[d] the weights of residual layers at initialization by a factor of $1/\sqrt{N}$ where $N$ is the number of residual layers" because the residual path accumulates with depth. Llama (Touvron et al., 2023) takes pre-normalization from GPT-3 and swaps LayerNorm for RMSNorm. Lab step 4 reads the weight files: GPT-2 has `ln_1`, `ln_2` (each with weight and bias) in every block plus `ln_f` at the end, and Llama 3 8B has two weight-only norms per layer plus one final `model.norm`.

**Why RMSNorm.** The RMSNorm paper hypothesises that the re-centring invariance of LayerNorm "is dispensable" and reports comparable performance with the running time reduced by 7% to 64% on the models and tasks it tried. Those are their measurements on the models they tried (the paper includes recurrent models and a Transformer), not a number to expect on a modern GPU stack. What you can verify from the lab: dropping $\beta$ and the mean makes a norm hold $d$ numbers instead of $2d$, and in Llama 3 8B all norms together are 266,240 parameters, 0.003% of 8,030,261,248. In GPT-2 small they are 38,400, 0.03% of 124,439,808. Norms are tiny in parameters; the case for RMSNorm is the work done per token, not the storage.

**One more detail from the paper.** In the 2017 model, dropout is applied "to the output of each sub-layer, before it is added to the sub-layer input and normalized".

**The same weights in the other layout.** Because the two layouts are only a re-ordering of the same ingredients, it is tempting to think a checkpoint trained in one will work in the other. It does not. `l13f.py` (in the checkpoints below) builds blocks with the same random weights in both layouts and compares outputs: the largest difference is 1.296 after one block, 1.013 after 4 and 2.898 after 24, on vectors of length 4. Nothing crashes; the numbers are simply different. Layout is part of the model, not a detail of the code.

**Why T5 and BERT look different.** The files show BERT (shift present, $\epsilon = 10^{-12}$, norm after the sub-layers), T5 (no shift, $\epsilon = 10^{-6}$, norm at the input) and GPT-2 (shift present, $\epsilon = 10^{-5}$, norm at the input). The three families of the previous lesson are not defined by their norm placement; the placement is a design choice that varies with the era and the paper.

**Honest limit.** The statement "Pre-LN is simply better" is not what the sources say. Xiong et al. show Pre-LN is easier to train; they do not say it reaches a better final model in every setting. The layout a model uses is a design choice made together with its initialization and learning-rate schedule.

---

## Hands-on lab: depth, normalization and where the gradient goes

**Goal.** By the end you will have computed both norms and seen what each ignores, measured how a gradient behaves through a stack with and without residuals, compared Post-LN and Pre-LN in a small stack with a hand-written backward pass that you check against finite differences, and read the normalization layout out of two real weight files.

**Setup.** Steps 1 to 3 are standard-library Python (Run button; step 3 takes a few seconds). Step 4 needs network access (it reads only the header of two public files).

### Step 1: The two norms

Run the program of Section 3.

### Change one thing and predict

Change `x + 100` to `x + 100000`. **Before you run it**, predict the RMSNorm line. Then say which of the two normalizations you would trust more if some activation had a huge constant offset.

<details>
<summary>Answer</summary>

The RMSNorm line becomes about `1.0000  1.0000  1.0000  1.0000` (each value is within 0.00003 of 1): with a huge offset, every entry is dominated by the offset, so each entry divided by the RMS is close to 1 and the information in $x$ is almost gone. LayerNorm subtracts the mean first and keeps `0.7276 -0.7276 1.2127 -1.2127` (to floating-point precision). With a large shared offset, LayerNorm preserves the pattern and RMSNorm does not. That is the real difference. Whether trained models have such offsets is an empirical question the lesson does not settle.

</details>

### Step 2: A deep stack with and without the skip connection

The program builds layers $h \to \tanh(Wh)$ (plain) or $h \to h + \tanh(Wh)$ (residual), runs the backward pass by hand, and first checks one gradient entry against a finite difference so you know the backward pass is right.

```python
import math
import random

D = 16


def make_layers(depth, seed):
    rng = random.Random(seed)
    return [[[rng.gauss(0, 1 / math.sqrt(D)) for _ in range(D)] for _ in range(D)] for _ in range(depth)]


def matvec(W, h):
    return [sum(W[i][j] * h[j] for j in range(D)) for i in range(D)]


def forward_sum(layers, residual, x):
    h = x
    for W in layers:
        t = [math.tanh(v) for v in matvec(W, h)]
        h = [a + b for a, b in zip(h, t)] if residual else t
    return sum(h)


def input_gradient(layers, residual, x):
    """Gradient of sum(output) with respect to the input, by hand backprop through h -> [h +] tanh(W h)."""
    h, acts = x, []
    for W in layers:
        t = [math.tanh(v) for v in matvec(W, h)]
        acts.append(t)
        h = [a + b for a, b in zip(h, t)] if residual else t
    g = [1.0] * D                                              # d sum(output) / d output
    for W, t in zip(reversed(layers), reversed(acts)):
        dz = [gi * (1 - ti * ti) for gi, ti in zip(g, t)]      # through tanh
        back = [sum(W[i][j] * dz[i] for i in range(D)) for j in range(D)]   # W transposed times dz
        g = [a + b for a, b in zip(g, back)] if residual else back
    return g


def norm(g):
    return math.sqrt(sum(v * v for v in g))


rng = random.Random(1)
x = [rng.gauss(0, 1) for _ in range(D)]

# Check the hand-written backprop against a finite difference on input entry 0.
layers = make_layers(10, seed=7)
for residual in (False, True):
    x2 = list(x)
    x2[0] += 1e-6
    numeric = (forward_sum(layers, residual, x2) - forward_sum(layers, residual, x)) / 1e-6
    analytic = input_gradient(layers, residual, x)[0]
    print(f"residual={residual!s:5}  d/dx0: backprop {analytic:.6f}  finite difference {numeric:.6f}")
print()

print(f"width {D}, weights N(0, 1/{D}), gradient norm of sum(output) at the input")
print("depth   plain stack     residual stack")
for depth in (1, 5, 10, 20, 30, 50):
    layers = make_layers(depth, seed=7)
    plain = norm(input_gradient(layers, False, x))
    res = norm(input_gradient(layers, True, x))
    print(f"{depth:5}   {plain:12.3e}   {res:12.3e}")
```

**Output:**

```text
residual=False  d/dx0: backprop 0.089078  finite difference 0.089078
residual=True   d/dx0: backprop -2.429680  finite difference -2.429677

width 16, weights N(0, 1/16), gradient norm of sum(output) at the input
depth   plain stack     residual stack
    1      2.639e+00      5.154e+00
    5      6.333e-01      9.134e+00
   10      4.210e-01      1.301e+01
   20      7.316e-01      4.066e+01
   30      1.576e-01      3.886e+01
   50      1.531e-02      3.147e+01
```

Read this honestly. The plain stack's gradient does not fall in a straight line: 0.42 at depth 10, 0.73 at depth 20, 0.016 at depth 50, with this seed and these weights. With a different weight scale it can fall faster or grow. The residual stack's gradient stays large, 31 at depth 50. It is also about six times what it was at depth 1 (5.2), so skip connections remove the shrinking but not the growth, which is one reason a Transformer also needs normalization and careful initialization.

### Step 3: Post-LN against Pre-LN

The same layers (24 blocks, width 16, a $\tanh(Wh)$ sub-layer) are wrapped in the two layouts. The program tracks the size of the residual stream and, using a hand-written backward pass through LayerNorm, the gradient of the loss $c \cdot \text{output}$ at each block input and with respect to each block's weights. It ends by checking block 22's weight gradient against finite differences.

```python
import math
import random

D, EPS = 16, 1e-5


def matvec(W, h):
    return [sum(W[i][j] * h[j] for j in range(D)) for i in range(D)]


def matTvec(W, g):
    return [sum(W[i][j] * g[i] for i in range(D)) for j in range(D)]


def ln_forward(x):
    mean = sum(x) / D
    s = math.sqrt(sum((v - mean) ** 2 for v in x) / D + EPS)
    return [(v - mean) / s for v in x], s


def ln_backward(g, y, s):
    mg = sum(g) / D
    mgy = sum(a * b for a, b in zip(g, y)) / D
    return [(a - mg - b * mgy) / s for a, b in zip(g, y)]


def sub_forward(W, h):                           # sub-layer: tanh(W h)
    return [math.tanh(v) for v in matvec(W, h)]


def sub_backward(W, t, g):
    return matTvec(W, [a * (1 - b * b) for a, b in zip(g, t)])


def run(layers, post, x, c):
    """Return (stream norms after each block, gradient norms of loss = c . output at each block input,
    weight-gradient norms of each block)."""
    h, cache, norms = x, [], [math.sqrt(sum(v * v for v in x))]
    for W in layers:
        if post:                                  # h <- LN(h + f(h))
            t = sub_forward(W, h)
            y, s = ln_forward([a + b for a, b in zip(h, t)])
            cache.append((t, y, s, h)); h = y
        else:                                     # h <- h + f(LN(h))
            u, s = ln_forward(h)
            t = sub_forward(W, u)
            cache.append((t, u, s, u)); h = [a + b for a, b in zip(h, t)]
        norms.append(math.sqrt(sum(v * v for v in h)))
    if post:
        g = list(c)
    else:                                         # final LN before the output, as GPT-2 does
        y, s = ln_forward(h)
        g = ln_backward(c, y, s)
    grads = [math.sqrt(sum(v * v for v in g))]
    wg = []
    for W, (t, y, s, inp) in zip(reversed(layers), reversed(cache)):
        gz = ln_backward(g, y, s) if post else g          # gradient arriving at the sub-layer output
        dz = [a * (1 - b * b) for a, b in zip(gz, t)]
        wg.append(math.sqrt(sum(a * a for a in dz) * sum(b * b for b in inp)))   # |dz| * |input| = norm of dW
        if post:
            g = [a + b for a, b in zip(gz, sub_backward(W, t, gz))]
        else:
            g = [a + b for a, b in zip(g, ln_backward(sub_backward(W, t, g), y, s))]
        grads.append(math.sqrt(sum(v * v for v in g)))
    return norms, grads[::-1], wg[::-1]


rng = random.Random(3)
depth = 24
layers = [[[rng.gauss(0, 1 / math.sqrt(D)) for _ in range(D)] for _ in range(D)] for _ in range(depth)]
x = [rng.gauss(0, 1) for _ in range(D)]
c = [rng.gauss(0, 1) for _ in range(D)]
print(f"{depth} blocks, width {D}, sub-layer tanh(W h); norm of the stream h and gradient norm at each block input")
print("block input   Post-LN stream  Post-LN grad   Pre-LN stream  Pre-LN grad")
post_n, post_g, post_w = run(layers, True, x, c)
pre_n, pre_g, pre_w = run(layers, False, x, c)
for l in (0, 1, 6, 12, 18, 23, 24):
    print(f"{l:6}        {post_n[l]:10.3f}   {post_g[l]:10.3f}   {pre_n[l]:10.3f}   {pre_g[l]:10.3f}")

print()
print("norm of the weight gradient of block l (layer 0 is next to the input, layer 23 next to the output)")
print("block   Post-LN   Pre-LN")
for l in (0, 1, 6, 12, 18, 22, 23):
    print(f"{l:5}   {post_w[l]:7.3f}   {pre_w[l]:7.3f}")


def loss(layers, post, x, c):
    h = x
    for W in layers:
        if post:
            t = sub_forward(W, h)
            h, _ = ln_forward([a + b for a, b in zip(h, t)])
        else:
            u, _ = ln_forward(h)
            h = [a + b for a, b in zip(h, sub_forward(W, u))]
    if not post:
        h, _ = ln_forward(h)
    return sum(a * b for a, b in zip(h, c))


# Check the hand-written backward pass: finite differences over every weight of block 22.
print()
for post, name, backprop in ((True, "Post-LN", post_w), (False, "Pre-LN", pre_w)):
    base = loss(layers, post, x, c)
    total = 0.0
    for i in range(D):
        for j in range(D):
            layers[22][i][j] += 1e-6
            total += ((loss(layers, post, x, c) - base) / 1e-6) ** 2
            layers[22][i][j] -= 1e-6
    print(f"{name}: block 22 weight gradient norm  backprop {backprop[22]:.3f}  finite difference {math.sqrt(total):.3f}")
```

**Output:**

```text
24 blocks, width 16, sub-layer tanh(W h); norm of the stream h and gradient norm at each block input
block input   Post-LN stream  Post-LN grad   Pre-LN stream  Pre-LN grad
     0             3.535        2.029        3.535       14.168
     1             4.000        1.526        4.259        9.934
     6             4.000        1.294        5.967        4.839
    12             4.000        1.106        8.230        2.801
    18             4.000        1.389        8.653        1.427
    23             4.000        3.504       10.090        1.548
    24             4.000        3.419        9.289        1.522

norm of the weight gradient of block l (layer 0 is next to the input, layer 23 next to the output)
block   Post-LN   Pre-LN
    0     4.985    34.670
    1     3.134    23.747
    6     2.854    15.520
   12     2.342     5.996
   18     3.925     3.328
   22     8.438     5.323
   23     6.051     4.393

Post-LN: block 22 weight gradient norm  backprop 8.438  finite difference 8.438
Pre-LN: block 22 weight gradient norm  backprop 5.323  finite difference 5.323
```

What the numbers show, and what they do not. In Post-LN the stream has norm exactly 4.000 ($\sqrt{16}$, because every block ends in a LayerNorm), while in Pre-LN it grows from 3.5 to about 10 because each block adds to it. In Post-LN the weight gradient is smallest in the middle (2.3 at block 12) and rises towards the output (8.4 at block 22), the direction of Xiong et al.'s claim. In Pre-LN it is largest at the input end (34.7) and smaller near the output (4.4 at block 23), so the layers near the output are not the ones with the large gradients. This is one toy network with one random draw and a final-layer loss that is not a language-model loss, so it illustrates the direction of the theory; it does not reproduce a training run, and nothing here blows up.

### Step 4: Read the layout from the weight files

This reads only the JSON header of each `.safetensors` file (the names and shapes), so it downloads a few kilobytes. It needs network access and does not run in the browser.

```python
import json
import struct
import urllib.request


def header(url):
    """Read only the JSON header of a .safetensors file (names and shapes), not the weights."""
    first = urllib.request.Request(url, headers={"Range": "bytes=0-7"})
    n = struct.unpack("<Q", urllib.request.urlopen(first).read())[0]
    rest = urllib.request.Request(url, headers={"Range": f"bytes=8-{7 + n}"})
    return json.loads(urllib.request.urlopen(rest).read())


GPT2 = "https://huggingface.co/openai-community/gpt2/resolve/main/model.safetensors"
LLAMA = "https://huggingface.co/NousResearch/Meta-Llama-3-8B/resolve/main/model-00001-of-00004.safetensors"

for name, url, keys in (("GPT-2 small", GPT2, ("h.0.ln_", "ln_f")),
                        ("Llama 3 8B", LLAMA, ("layers.0.input_layernorm", "layers.0.post_attention_layernorm"))):
    print(name)
    for tensor, info in sorted(header(url).items()):
        if tensor != "__metadata__" and any(k in tensor for k in keys):
            print(f"  {tensor:55} {info['shape']}")
```

**Output:**

```text
GPT-2 small
  h.0.ln_1.bias                                           [768]
  h.0.ln_1.weight                                         [768]
  h.0.ln_2.bias                                           [768]
  h.0.ln_2.weight                                         [768]
  ln_f.bias                                               [768]
  ln_f.weight                                             [768]
Llama 3 8B
  model.layers.0.input_layernorm.weight                   [4096]
  model.layers.0.post_attention_layernorm.weight          [4096]
```

Two norms per block in both models: one before attention, one before the FFN (Llama's `post_attention_layernorm` is the norm that follows the attention block, that is, the one in front of the FFN). GPT-2's norms have a weight and a bias (LayerNorm); Llama's have only a weight (RMSNorm). GPT-2 also has `ln_f`; the Llama 3 8B file set has a final `model.norm.weight` of shape `[4096]` in its last shard. The lab does not confirm from the files alone that the norm sits before the sub-layer: that comes from the papers and the model code; the files show how many norms there are and what parameters they hold.

### Stretch

Change the weight scale in Step 2 from `1 / math.sqrt(D)` to `2 / math.sqrt(D)` and to `0.5 / math.sqrt(D)`, and rerun the table. Predict, before running, which stack (plain or residual) changes by more orders of magnitude at depth 50. No solution is given.

### What you should have noticed

The residual connection did not create a gradient that is always fine. It guaranteed that the identity was part of every layer's derivative, so the gradient did not shrink with depth the way the plain stack's did. Normalization then controls the size of the stream, and the layout decides whether the stream itself gets normalized (Post-LN) or only the branch input does (Pre-LN). Models that look similar from outside, GPT-2 and Llama 3, have the same two-norms-per-block shape and differ in the type of norm.

---

## Operational Validation Checkpoints

### Scenario 1: A converted checkpoint "loads fine" and gives different answers

You convert a Pre-LN checkpoint into code that implements Post-LN (the same tensor names exist in both layouts, so loading succeeds). Quality collapses, but there is no error. What do you check?

<details>
<summary>Diagnostic</summary>

Compare against a reference. With a fixed prompt, compare the logits of your implementation with those of the original: here the same weights in the two layouts gave outputs that differ by up to 1.296 after a single block and 2.898 after 24 (the program below), so a numerical comparison on the first block already shows it. Then read the layout from the source: which tensors are called what is not enough. Check where the normalization is applied (input of each sub-layer, or the sum), whether a final norm exists (`ln_f`, `model.norm`), and the epsilon.

```python
import math
import random

D, EPS = 16, 1e-5


def matvec(W, h):
    return [sum(W[i][j] * h[j] for j in range(D)) for i in range(D)]


def ln(x):
    mean = sum(x) / D
    s = math.sqrt(sum((v - mean) ** 2 for v in x) / D + EPS)
    return [(v - mean) / s for v in x]


def block(W, h, post):
    f = lambda v: [math.tanh(t) for t in matvec(W, v)]           # the sub-layer
    return ln([a + b for a, b in zip(h, f(h))]) if post else [a + b for a, b in zip(h, f(ln(h)))]


rng = random.Random(3)
layers = [[[rng.gauss(0, 1 / math.sqrt(D)) for _ in range(D)] for _ in range(D)] for _ in range(24)]
x = [rng.gauss(0, 1) for _ in range(D)]
for depth in (1, 4, 24):
    outs = {}
    for post in (True, False):
        h = x
        for W in layers[:depth]:
            h = block(W, h, post)
        outs[post] = ln(h) if not post else h              # Pre-LN stacks end with a final norm
    gap = max(abs(a - b) for a, b in zip(outs[True], outs[False]))
    print(f"{depth:2} block(s): largest difference between the Post-LN and Pre-LN outputs of the SAME weights: {gap:.3f}")
```

```text
 1 block(s): largest difference between the Post-LN and Pre-LN outputs of the SAME weights: 1.296
 4 block(s): largest difference between the Post-LN and Pre-LN outputs of the SAME weights: 1.013
24 block(s): largest difference between the Post-LN and Pre-LN outputs of the SAME weights: 2.898
```

</details>

### Scenario 2: Half-precision norms overflow

A model runs in 16-bit floating point. A hidden state with entries around 300 (the norm of a stream that has grown over many layers) is passed to the normalization, and the output is full of `inf` or `NaN`. Why, and what is the fix?

<details>
<summary>Diagnostic</summary>

The squares overflow. The largest 16-bit float (`float16`) is 65,504, and $300^2 = 90{,}000$ already exceeds it, before any summing. Reproduce it with NumPy (needs `pip install numpy`; version 2.4.6 produced this):

```python
import numpy as np
x = np.full(4096, 300.0, dtype=np.float16)
print("float16 sum of squares of 4096 numbers of 300:", (x * x).sum(dtype=np.float16), " in float32:", (x.astype(np.float32) ** 2).sum())
print("float16 x*x element:", x[0]*x[0], "max float16:", np.finfo(np.float16).max)
print("eps 1e-5 in float16:", np.float16(1e-5), " smallest normal:", np.finfo(np.float16).tiny, " eps 1e-8:", np.float16(1e-8))
```

```text
float16 sum of squares of 4096 numbers of 300: inf  in float32: 3.6864e+08
float16 x*x element: inf max float16: 6.55e+04
eps 1e-5 in float16: 1e-05  smallest normal: 6.104e-05  eps 1e-8: 0.0
```

(NumPy also prints two `RuntimeWarning: overflow` lines.) Even one square is `inf`. One approach is to do the reduction in 32-bit and cast back; the 3.6864e+08 in the float32 column shows that the value is representable there. The last line is a second trap: an $\epsilon$ of $10^{-8}$ becomes exactly 0 in float16, so a constant input would divide by zero, while $10^{-5}$ survives as a subnormal number. Whether a particular library already does these steps in 32-bit is something to check in its source; this lesson did not.

</details>

### Scenario 3: The normalized activations are nearly zero

Late in a training run a layer's input is tiny (entries around $10^{-4}$) and its normalized output has length 0.13 instead of 2. A teammate says the layer is "broken". Is it?

<details>
<summary>Diagnostic</summary>

Not broken: it is the $\epsilon$ regime of Section 3b. The program printed length 0.1301 for LayerNorm and 0.1339 for RMSNorm of a 4-number input at scale $10^{-4}$, against 2.0 for scales 1 to 100. When the input's variance is comparable to $\epsilon = 10^{-5}$, the denominator is dominated by $\epsilon$ and the output shrinks with the input instead of staying at a fixed size. Check the distribution of the input's variance in that layer. If it really is that small, the layer is receiving almost no signal (an upstream problem such as the vanishing gradient case of step 2), and lowering $\epsilon$ is a patch; if the small values are an artefact of the data, a smaller $\epsilon$ (BERT uses $10^{-12}$) changes what the layer outputs. Either way the fix is a measurement, not a guess.

</details>

---

## Key takeaways

- **Why does each sub-layer add its output to its input?** The derivative of $x + f(x)$ always contains the identity, so the gradient reaching early layers has a path that skips every later $f$; the lab's residual stack kept a gradient norm of 31 at depth 50 where the plain stack had 0.015.
- **What does LayerNorm do?** It subtracts the token's mean and divides by its standard deviation over the $d$ features: (2, -1, 3, -2) became (0.7276, -0.7276, 1.2127, -1.2127), with mean 0 and variance 1 up to $\epsilon$.
- **What does RMSNorm drop?** The mean subtraction and the bias: the same input gave (0.9428, -0.4714, 1.4142, -0.9428), with mean square 1 but mean 0.2357.
- **What is the difference between Post-LN and Pre-LN?** Post-LN computes LayerNorm(x + f(x)), as in the 2017 paper; Pre-LN computes x + f(Norm(x)), as in GPT-2 and Llama, so the stream is never normalized in place.
- **Why did models move to Pre-LN?** Xiong et al. prove that at initialization Post-LN has large expected gradients near the output (hence the warm-up) and that Pre-LN gradients are well-behaved; they report that warm-up can be dropped.
- **When does the scale invariance of a norm end?** When the input's variance approaches $\epsilon$: the lab's normalized length fell from 2.0 to 0.1301 at input scale 0.0001, for LayerNorm with $\epsilon = 10^{-5}$.
- **What can go wrong in half precision?** Squares overflow: $300^2 = 90{,}000$ is above the float16 maximum of 65,504, and an $\epsilon$ of $10^{-8}$ becomes exactly 0.
- **How can you tell which norm a model uses?** Count its norm tensors: GPT-2 has weight and bias for `ln_1`, `ln_2` and `ln_f`, Llama 3 8B has weight-only norms (RMSNorm), and in both the norms are a tiny share (0.03% and 0.003%) of the parameters.

## Glossary: terms in one line

- **residual connection**: adding a sub-layer's output to its own input, $y = x + f(x)$.
- **residual stream**: the vector that flows down the stack, which every attention head and FFN reads from and adds to.
- **LayerNorm**: subtract the mean and divide by the standard deviation of one token's features, then scale by $\gamma$ and shift by $\beta$.
- **RMSNorm**: divide by the root mean square of one token's features and scale by $\gamma$, with no mean subtraction and no $\beta$.
- **Post-LN**: normalization after the residual addition, $\text{LayerNorm}(x + f(x))$, the 2017 layout.
- **Pre-LN**: normalization at the input of the sub-layer, $x + f(\text{Norm}(x))$, the GPT-2 and Llama layout.
- **simplified LayerNorm (T5)**: rescaling only, with no mean subtraction and no additive bias, applied at the input of each sub-component.
- **overflow**: a result too large for the number format (float16 stops at 65,504), becoming `inf`.
- **warm-up**: starting the learning rate near zero and raising it over the first steps of training.
- **$\epsilon$**: a tiny constant added under the square root so the division is never by zero.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - Section 3.1 gives LayerNorm(x + Sublayer(x)); Section 5.4 the residual dropout.
- [Deep Residual Learning for Image Recognition (He et al., 2015)](https://arxiv.org/abs/1512.03385) - residual learning, networks up to 152 layers.
- [Layer Normalization (Ba, Kiros and Hinton, 2016)](https://arxiv.org/abs/1607.06450) - statistics over the neurons of one layer on a single training case, so no dependence on batch size.
- [Root Mean Square Layer Normalization (Zhang and Sennrich, 2019)](https://arxiv.org/abs/1910.07467) - RMSNorm and the 7% to 64% running-time claim.
- [On Layer Normalization in the Transformer Architecture (Xiong et al., 2020)](https://arxiv.org/abs/2002.04745) - why Post-LN needs warm-up and Pre-LN may not.
- [Language Models are Unsupervised Multitask Learners (GPT-2 paper)](https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf) - the Pre-LN move and the $1/\sqrt{N}$ residual initialization.
- [Exploring the Limits of Transfer Learning with a Unified Text-to-Text Transformer (T5)](https://arxiv.org/abs/1910.10683) - the simplified layer normalization with no bias, applied at the input of each sub-component.
- [BERT base](https://huggingface.co/google-bert/bert-base-uncased) and [T5 base](https://huggingface.co/google-t5/t5-base) on the Hugging Face Hub - the files whose headers and configs were read.
- [LLaMA: Open and Efficient Foundation Language Models (Touvron et al., 2023)](https://arxiv.org/abs/2302.13971) - pre-normalization with RMSNorm.

---

## Next

Continue to **[14-the-complete-transformer-block](../14-the-complete-transformer-block/README.md)**.
