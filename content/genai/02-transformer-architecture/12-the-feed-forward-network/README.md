# The Feed-Forward Network

> **Difficulty**: Intermediate | **Estimated Time**: 35m | **Hands-On**: Mandatory

> [!TIP]
> **The question this lesson answers:** after attention has mixed information between tokens, what does the rest of the Transformer block do, and why does it hold most of the model's parameters?
> **Answer in one line:** the feed-forward network (FFN) is a small two- or three-matrix network applied to every token on its own, with no communication between tokens. Attention moves information between positions; the FFN transforms what each position now holds. In Llama 3 8B it is 70.2% of all parameters.

After this lesson you can compute an FFN by hand, show that it treats every token independently, count its parameters from a model's config, and say what SwiGLU changed compared with the original ReLU version.

---

## 1. Two jobs per block

A Transformer block alternates two operations. Attention reads across positions. The FFN works inside one position.

```mermaid
flowchart TD
    A["Attention: token i reads tokens 0 to i"] --> B["FFN: token i alone, same weights for every i"]
    B --> C["Next block"]
```

The original paper (Vaswani et al., 2017, Section 3.3) says the FFN "is applied to each position separately and identically" and writes it as two linear maps with a ReLU between them:

$$\text{FFN}(x) = \max(0,\; xW_1 + b_1)\,W_2 + b_2$$

With $d_{model} = 512$ and an inner width $d_{ff} = 2048$, the first matrix expands each token from 512 numbers to 2,048, ReLU zeroes the negative ones, and the second matrix squeezes back to 512. The weights are shared across positions but differ from layer to layer.

Modern open models (Llama and others) use a gated form. SwiGLU (Shazeer, 2020) uses three matrices, `gate`, `up` and `down`, and a SiLU (also called Swish) activation:

$$\text{FFN}_{SwiGLU}(x) = \big(\text{SiLU}(xW_{gate}) \odot xW_{up}\big)\,W_{down}$$

```mermaid
flowchart TD
    X["x: d_model numbers"] --> G["gate: x times W_gate, then SiLU"]
    X --> U["up: x times W_up"]
    G --> M["multiply element by element"]
    U --> M
    M --> D["down: times W_down, back to d_model"]
```

The $\odot$ is an element-wise product: the gate branch decides, number by number, how much of the up branch gets through.

---

## 2. Worked Example: a feed-forward network small enough to do by hand

> [!NOTE]
> **A constructed example, not a real model.** The weights are small whole numbers chosen so you can check every line with a pencil. Every number in the table is printed by the program in Section 3.

Take $d_{model} = 2$ and $d_{ff} = 4$, no biases:

$$W_1 = \begin{pmatrix} 1 & 0 & -1 & 2 \\ 0 & 1 & 1 & -1 \end{pmatrix}, \qquad W_2 = \begin{pmatrix} 1 & 0 \\ 0 & 1 \\ 1 & 1 \\ 2 & -1 \end{pmatrix}$$

Feed in the token $x = (1, -1)$.

1. Expand: $xW_1 = (1\cdot1 + (-1)\cdot0,\; 1\cdot0 + (-1)\cdot1,\; 1\cdot(-1) + (-1)\cdot1,\; 1\cdot2 + (-1)\cdot(-1)) = (1, -1, -2, 3)$.
2. ReLU: negatives become 0, giving $(1, 0, 0, 3)$.
3. Project: $1\cdot(1, 0) + 3\cdot(2, -1) = (7, -3)$.

Two of the four hidden units were switched off by ReLU, so only hidden units 0 and 3 contributed to the answer. That selective switching is the whole point of the non-linearity: which rows of $W_2$ are added depends on the input.

| Token | $x$ | after $W_1$ | after ReLU | output |
| :--- | :--- | :--- | :--- | :--- |
| 0 | (1, -1) | (1, -1, -2, 3) | (1, 0, 0, 3) | (7, -3) |
| 1 | (2, 0) | (2, 0, -2, 4) | (2, 0, 0, 4) | (10, -4) |
| 2 | (0, 3) | (0, 3, 3, -3) | (0, 3, 3, 0) | (3, 6) |

Each row is computed from its own $x$ only. Replace token 1 with anything and rows 0 and 2 do not change.

---

## 3. Runnable Python Example: position-wise independence

The program uses only the standard library, so the Run button runs it in your browser. It repeats the table above, replaces token 1, and shuffles the token order. The output was pasted from a run.

```python
# A two-matrix feed-forward network applied to every token separately (standard library only)
W1 = [[1, 0, -1, 2],     # d_model = 2 rows, d_ff = 4 columns
      [0, 1, 1, -1]]
b1 = [0, 0, 0, 0]
W2 = [[1, 0],            # d_ff = 4 rows, d_model = 2 columns
      [0, 1],
      [1, 1],
      [2, -1]]
b2 = [0, 0]


def matvec(x, W, b):
    """x (length m) times W (m rows, n columns), plus b."""
    return [sum(x[i] * W[i][j] for i in range(len(x))) + b[j] for j in range(len(W[0]))]


def ffn(x):
    hidden = [max(0, v) for v in matvec(x, W1, b1)]      # expand to d_ff, ReLU
    return matvec(hidden, W2, b2), hidden                # project back to d_model


tokens = [[1, -1], [2, 0], [0, 3]]                       # three tokens, d_model = 2
print("token   x        after W1        hidden (ReLU)    output")
for i, x in enumerate(tokens):
    pre = matvec(x, W1, b1)
    out, hidden = ffn(x)
    print(f"{i}       {x!s:8} {pre!s:15} {hidden!s:16} {out}")

# Position-wise: change token 1 and token 0's output must not move.
changed = [tokens[0], [-5, 4], tokens[2]]
same = ffn(tokens[0])[0] == ffn(changed[0])[0]
print("\nToken 1 replaced by [-5, 4]; token 0 output unchanged:", same)

# Order does not matter either: shuffle the tokens, the outputs shuffle the same way.
order = [2, 0, 1]
shuffled = [ffn(tokens[k])[0] for k in order]
print("Shuffled order", order, "gives", shuffled)
```

**Output:**

```text
token   x        after W1        hidden (ReLU)    output
0       [1, -1]  [1, -1, -2, 3]  [1, 0, 0, 3]     [7, -3]
1       [2, 0]   [2, 0, -2, 4]   [2, 0, 0, 4]     [10, -4]
2       [0, 3]   [0, 3, 3, -3]   [0, 3, 3, 0]     [3, 6]

Token 1 replaced by [-5, 4]; token 0 output unchanged: True
Shuffled order [2, 0, 1] gives [[3, 6], [7, -3], [10, -4]]
```

The shuffled outputs are the same three rows, moved. Contrast this with attention, where each output row depends on every other row. That is why position information has to be added elsewhere (Lessons 09 to 11): the FFN cannot tell where a token sits.

---

## Going deeper: why it holds the parameters, and what SwiGLU changed

**The parameter count.** A two-matrix FFN has $2\,d_{model}\,d_{ff}$ weights (plus biases). With the usual $d_{ff} = 4\,d_{model}$ that is $8\,d_{model}^2$, twice the $4\,d_{model}^2$ of the four attention projections $W_Q, W_K, W_V, W_O$ in plain multi-head attention. Real models vary: lab step 2 counts GPT-2 small (FFN is 45.5% of its parameters, because its large vocabulary matrix takes a big share) and Llama 3 8B (70.2%: its FFN is wide, 3.5 times the model width, and its attention is lighter because 8 key/value heads are shared by 32 query heads). Geva et al. (2021) state in their abstract that feed-forward layers constitute two-thirds of a Transformer model's parameters; that is a round figure for the models they studied, not a law.

**The 2/3 rule.** A gated FFN has three matrices instead of two. To keep parameters and compute unchanged, Shazeer shrank the hidden width by a factor of $2/3$ when comparing: in his T5-style experiments $d_{ff}$ went from 3,072 to 2,048. Three matrices of width 2,048 and two of width 3,072 have the same number of weights, which the lab checks. The Llama paper says it "uses a dimension of $\frac{2}{3}4d$ instead of $4d$". The published Llama 3 8B config has $d_{ff} = 14{,}336 = 3.5\,d_{model}$, which is wider than that rule gives ($10{,}922.7$), so the rule is a starting point, not what every model ships. This lesson did not check how that width was chosen.

**Did gating help?** In Shazeer's table, held-out log-perplexity after 65,536 training steps was 1.997 for the ReLU baseline, 1.983 for GELU, 1.944 for SwiGLU and 1.942 for GEGLU, with run-to-run spread of 0.003 to 0.010 shown in brackets. So the gated variants were better by more than the noise, on that one task and model size. The paper offers no explanation: its conclusion says it attributes the success "to divine benevolence".

**What the FFN stores.** Geva et al. show that the first matrix acts like a set of keys that fire on textual patterns in the training data and the second like values that push probability toward tokens likely to come next. Lower layers tended to capture shallow patterns and upper layers more semantic ones. That is a description of what they measured in the models they studied, not a proof that facts live "in" the FFN and nowhere else.

**Cost.** Both FFN matrices are large dense matrix multiplications over all tokens in a batch, which is why they are friendly to GPUs. For Llama 3 8B one FFN is 176,160,768 weights per layer, 32 layers, so each generated token passes through about 5.6 billion FFN weights. Later lessons (and Track 03 on Mixture-of-Experts) replace this one FFN by several, only some of which run for each token.

---

## Hands-on lab: count where the parameters are

**Goal.** By the end you will have checked an FFN by hand against code, counted the FFN and attention parameters of GPT-2 small and Llama 3 8B from their real tensor shapes, and looked at the three activation functions.

**Setup.** Standard-library Python only (Run button). GPT-2 shapes come from the header of `model.safetensors` in `openai-community/gpt2` on the Hugging Face Hub (for example `h.0.mlp.c_fc.weight` is 768 x 3072, `h.0.attn.c_attn.weight` is 768 x 2304). Llama 3 8B shapes come from the safetensors header of a public mirror (`NousResearch/Meta-Llama-3-8B`), where `mlp.gate_proj.weight` is 14336 x 4096 and `self_attn.k_proj.weight` is 1024 x 4096.

### Step 1: Run the program of Section 3 and check row 0 by hand

You did the arithmetic in Section 2; the program must agree.

### Step 2: Count the parameters

```python
# Where do a Transformer's parameters sit? Counted from the shapes of real weight files.
def ffn_two_matrix(d, d_ff, bias=True):
    return d * d_ff + d_ff * d + ((d_ff + d) if bias else 0)


def ffn_gated(d, d_ff):                       # gate, up, down; no biases
    return 3 * d * d_ff


print("The 2/3 rule: three matrices of width f cost the same as two of width 3072")
d, f2 = 768, 3072
f3 = 2 * f2 // 3
print(f"  two matrices : 2 * {d} * {f2} = {2 * d * f2:,}")
print(f"  three matrices: 3 * {d} * {f3} = {3 * d * f3:,}   (width {f3} = 2/3 of {f2})")

print()
print("GPT-2 small: d=768, d_ff=3072, 12 layers, c_attn 768x2304 + c_proj 768x768, all with biases")
d, d_ff, layers = 768, 3072, 12
ffn = ffn_two_matrix(d, d_ff)
attn = d * 3 * d + 3 * d + d * d + d
norms = 2 * 2 * d                              # ln_1 and ln_2, weight and bias
embed = 50257 * 768 + 1024 * 768 + 2 * d       # wte, wpe, ln_f (output head is tied to wte)
total = layers * (ffn + attn + norms) + embed
print(f"  FFN per layer {ffn:,}   attention per layer {attn:,}")
print(f"  total {total:,}   FFN share {layers * ffn / total:.1%}   attention share {layers * attn / total:.1%}")

print()
print("Llama 3 8B: d=4096, d_ff=14336, 32 layers, 32 query heads, 8 key/value heads of 128")
d, d_ff, layers = 4096, 14336, 32
ffn = ffn_gated(d, d_ff)
attn = d * d + 2 * d * (8 * 128) + d * d
norms = 2 * d
embed = 2 * 128256 * d + d                     # input embedding, separate output head, final norm
total = layers * (ffn + attn + norms) + embed
print(f"  FFN per layer {ffn:,}   attention per layer {attn:,}")
print(f"  total {total:,}   FFN share {layers * ffn / total:.1%}   attention share {layers * attn / total:.1%}")
print(f"  d_ff / d = {d_ff / d}   (2/3 of 4d would be {2 * 4 * d / 3:.1f})")
```

**Output:**

```text
The 2/3 rule: three matrices of width f cost the same as two of width 3072
  two matrices : 2 * 768 * 3072 = 4,718,592
  three matrices: 3 * 768 * 2048 = 4,718,592   (width 2048 = 2/3 of 3072)

GPT-2 small: d=768, d_ff=3072, 12 layers, c_attn 768x2304 + c_proj 768x768, all with biases
  FFN per layer 4,722,432   attention per layer 2,362,368
  total 124,439,808   FFN share 45.5%   attention share 22.8%

Llama 3 8B: d=4096, d_ff=14336, 32 layers, 32 query heads, 8 key/value heads of 128
  FFN per layer 176,160,768   attention per layer 41,943,040
  total 8,030,261,248   FFN share 70.2%   attention share 16.7%
  d_ff / d = 3.5   (2/3 of 4d would be 10922.7)
```

The totals match the real files: 124,439,808 is the sum of every tensor in the GPT-2 file (excluding the fixed attention-mask buffers), and 8,030,261,248 is the Llama 3 8B count from the lab of Track 00, Lesson 06. The counts agree to the last digit, so the shapes above are the whole story for these two models.

### Change one thing and predict

In Section 3, remove the ReLU: change `max(0, v)` to `v`. **Before you run it**, predict the output for token 0, and say whether the network could still do more than one matrix multiplication can.

<details>
<summary>Answer</summary>

Token 0 becomes `[5, -6]` (hidden `[1, -1, -2, 3]` times $W_2$: $1\cdot(1,0) - 1\cdot(0,1) - 2\cdot(1,1) + 3\cdot(2,-1) = (5, -6)$). Tokens 1 and 2 become `[8, -6]` and `[-3, 9]`. Without the ReLU the two matrices collapse into one: $W_1 W_2 = \begin{pmatrix} 4 & -3 \\ -1 & 3 \end{pmatrix}$, and $(1, -1)$ times it is $(5, -6)$ as well. The non-linearity is what makes the FFN more than one matrix.

</details>

### Step 3: Look at the three activation functions

```python
import math
import random


def relu(z):
    return max(0.0, z)


def gelu(z):                                   # exact form, with the error function
    return 0.5 * z * (1 + math.erf(z / math.sqrt(2)))


def silu(z):                                   # also called Swish with beta = 1
    return z / (1 + math.exp(-z))


print("   z     relu    gelu    silu")
for z in (-3, -1, -0.5, 0, 0.5, 1, 3):
    print(f"{z:5}  {relu(z):6.3f}  {gelu(z):6.3f}  {silu(z):6.3f}")

# A random layer: how many hidden units does ReLU switch off for one token?
random.seed(0)
d, d_ff = 64, 256
W1 = [[random.gauss(0, 1 / math.sqrt(d)) for _ in range(d_ff)] for _ in range(d)]
x = [random.gauss(0, 1) for _ in range(d)]
pre = [sum(x[i] * W1[i][j] for i in range(d)) for j in range(d_ff)]
print()
print(f"random layer, d={d}, d_ff={d_ff}")
print(f"  hidden units exactly 0 after ReLU: {sum(v <= 0 for v in pre)} of {d_ff}")
print(f"  hidden units exactly 0 after SiLU: {sum(silu(v) == 0 for v in pre)} of {d_ff}")
print(f"  smallest SiLU value seen: {min(silu(v) for v in pre):.4f}  (the curve dips to about -0.278)")
```

**Output:**

```text
   z     relu    gelu    silu
   -3   0.000  -0.004  -0.142
   -1   0.000  -0.159  -0.269
 -0.5   0.000  -0.154  -0.189
    0   0.000   0.000   0.000
  0.5   0.500   0.346   0.311
    1   1.000   0.841   0.731
    3   3.000   2.996   2.858

random layer, d=64, d_ff=256
  hidden units exactly 0 after ReLU: 148 of 256
  hidden units exactly 0 after SiLU: 0 of 256
  smallest SiLU value seen: -0.2785  (the curve dips to about -0.278)
```

ReLU makes a hard cut at zero (148 of 256 random hidden units are exactly zero). GELU and SiLU are smooth, let small negative values through, and never output exactly zero for a non-zero input. The weights here are random, so the 148 is a property of this seed, not of trained models.

### Stretch

Count the FFN and attention parameters of Llama 3 70B using Table 3 of the Llama 3 paper (80 layers, model dimension 8,192, feed-forward 28,672, 64 heads, 8 key/value heads) and compare the FFN share with the 70.2% of the 8B model. No solution is given.

### What you should have noticed

The FFN is the part of the block with no memory of its neighbours: the same function, applied row by row. Its non-linearity is what lets it do more than a single matrix, and its width is what makes it large. Whether it is two thirds of the model or less depends on the config, so count from the config instead of quoting a ratio.

---

## Key takeaways

- **What does the FFN do that attention does not?** It transforms each token's vector on its own, with the same weights at every position and no communication between tokens, while attention only mixes information between positions.
- **How do you write the original FFN?** $\max(0, xW_1 + b_1)W_2 + b_2$, with $d_{model} = 512$ expanding to $d_{ff} = 2048$ and back in the 2017 paper.
- **What did SwiGLU change?** It uses three matrices, a SiLU-activated gate multiplied element by element with an up projection, then a down projection; at matched parameters it reached log-perplexity 1.944 against 1.997 for ReLU on Shazeer's task.
- **Why is the hidden width cut to two thirds?** Three matrices of width 2,048 cost the same 4,718,592 weights as two of width 3,072, so the gated version is compared at equal cost.
- **Where are the parameters?** In Llama 3 8B the FFN has 176,160,768 weights per layer and 70.2% of the 8,030,261,248 total; in GPT-2 small it is 45.5% of 124,439,808.
- **Why does the FFN need a non-linearity?** Without ReLU the two matrices multiply into one: the lab's $W_1W_2$ gave the same (5, -6) as the network without ReLU.

## Glossary: terms in one line

- **feed-forward network (FFN)**: the per-token MLP in each Transformer block, also called the MLP or position-wise network.
- **$d_{ff}$**: the inner width of the FFN, 2,048 in the original paper and 14,336 in Llama 3 8B.
- **ReLU**: the activation $\max(0, z)$, which outputs exactly 0 for negative inputs.
- **SiLU / Swish**: the smooth activation $z/(1+e^{-z})$ with a small negative dip, used in the SwiGLU gate.
- **GELU**: a smooth activation $z\,\Phi(z)$, where $\Phi$ is the normal cumulative distribution, used in BERT; GPT-2 uses a tanh approximation of it.
- **SwiGLU**: a gated FFN with three matrices, $(\text{SiLU}(xW_{gate}) \odot xW_{up})W_{down}$.
- **position-wise**: applied to each token separately with the same weights.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - Section 3.3 defines the position-wise feed-forward network.
- [GLU Variants Improve Transformer (Shazeer, 2020)](https://arxiv.org/abs/2002.05202) - the gated variants, the 2/3 width rule and the perplexity table quoted above.
- [Transformer Feed-Forward Layers Are Key-Value Memories (Geva et al., 2021)](https://arxiv.org/abs/2012.14913) - the key-value memory view and the two-thirds figure.
- [LLaMA: Open and Efficient Foundation Language Models (Touvron et al., 2023)](https://arxiv.org/abs/2302.13971) - SwiGLU with width $\frac{2}{3}4d$.
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - Table 3 lists the feed-forward dimensions 14,336, 28,672 and 53,248.
- [GPT-2 weights on the Hugging Face Hub](https://huggingface.co/openai-community/gpt2) - the safetensors header read for the shapes.

---

## Next

Continue to **[13-residual-connections-and-layer-normalization](../13-residual-connections-and-layer-normalization/README.md)**.
