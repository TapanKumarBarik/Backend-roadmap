# The Feed-Forward Network

> **Difficulty**: Intermediate | **Estimated Time**: 55m | **Hands-On**: Mandatory

> [!TIP]
> **The question this lesson answers:** after attention has mixed information between tokens, what does the rest of the Transformer block do, and why does it hold most of the model's parameters?
> **Answer in one line:** the feed-forward network (FFN) is a small two- or three-matrix network applied to every token on its own, with no communication between tokens. Attention moves information between positions; the FFN transforms what each position now holds. In Llama 3 8B it is 70.2% of all parameters.

After this lesson you can compute an FFN by hand, show that it treats every token independently, count its parameters from a model's config, read its tensors out of a real weight file, and say what SwiGLU changed compared with the original ReLU version.

---

## 1. The question this lesson answers

A reader who has just finished the attention lessons (06 to 08) can easily come away thinking the Transformer *is* attention. The weight files say otherwise. Open the tensors of one Llama 3 layer and the three feed-forward matrices are 58,720,256 numbers each, while the four attention matrices together hold 41,943,040. This lesson asks what those large matrices do, why they are position-wise, and what changed between the 2017 version (two matrices and a ReLU) and the three-matrix gated version of today.

---

## 2. Visual Mental Models

### Two jobs per block

A Transformer block alternates two operations. Attention reads across positions. The FFN works inside one position.

```mermaid
flowchart TD
    A["Attention: token i reads tokens 0 to i"] --> B["FFN: token i alone, same weights for every i"]
    B --> C["Next block"]
```

The original paper (Vaswani et al., 2017, Section 3.3) says the FFN "is applied to each position separately and identically" and writes it as two linear maps with a ReLU between them:

$$\text{FFN}(x) = \max(0,\; xW_1 + b_1)\,W_2 + b_2$$

With $d_{model} = 512$ and an inner width $d_{ff} = 2048$, the first matrix expands each token from 512 numbers to 2,048, ReLU zeroes the negative ones, and the second matrix squeezes back to 512. The weights are shared across positions but differ from layer to layer. The paper adds that this is "another way of describing" two convolutions with kernel size 1: the same small network slid along the sequence without ever looking at a neighbour.

### Expand, select, contract

```mermaid
flowchart TD
    X["x: d_model numbers"] --> U["W1: expand to d_ff numbers"]
    U --> R["activation: switch some of them off or down"]
    R --> D["W2: contract back to d_model"]
```

Read the middle as a bank of detectors. Each of the $d_{ff}$ hidden units has an input weight vector (a column of $W_1$) that measures how strongly the token matches some pattern, and an output vector (a row of $W_2$) that is added to the result when it fires. The activation decides how much of each unit's output is added. Geva et al. (2021) use exactly this reading, calling the columns keys and the rows values.

### The gated version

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

The $\odot$ is an element-wise product: the gate branch decides, number by number, how much of the up branch gets through. Instead of a hard on/off like ReLU, each hidden unit gets a smooth, signed multiplier that depends on the input. That costs one extra matrix, which is why the hidden width is cut to two thirds (Section 8).

---

## 3. Worked Example: a feed-forward network small enough to do by hand

> [!NOTE]
> **Constructed examples, not real models.** The weights are small whole numbers chosen so you can check every line with a pencil. Every number is printed by the programs in Sections 4 and 5.

### The ReLU network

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

### The SwiGLU network on the same token

Now $d_{model} = 2$ and $d_{ff} = 3$ with three matrices:

$$W_{gate} = \begin{pmatrix} 1 & 0 & -1 \\ 0 & 1 & 1 \end{pmatrix}, \quad W_{up} = \begin{pmatrix} 2 & 1 & 0 \\ 1 & 0 & 1 \end{pmatrix}, \quad W_{down} = \begin{pmatrix} 1 & 0 \\ 0 & 1 \\ 1 & 1 \end{pmatrix}$$

For $x = (1, -1)$:

1. Gate: $xW_{gate} = (1, -1, -2)$. SiLU of each: $\text{SiLU}(1) = 1/(1 + e^{-1}) = 0.7311$, $\text{SiLU}(-1) = -1/(1 + e) = -0.2689$, $\text{SiLU}(-2) = -2/(1 + e^{2}) = -0.2384$.
2. Up: $xW_{up} = (2 - 1,\; 1 + 0,\; 0 - 1) = (1, 1, -1)$.
3. Multiply entry by entry: $(0.7311 \cdot 1,\; -0.2689 \cdot 1,\; -0.2384 \cdot (-1)) = (0.7311, -0.2689, 0.2384)$.
4. Down: $0.7311\,(1, 0) - 0.2689\,(0, 1) + 0.2384\,(1, 1) = (0.9695, -0.0305)$.

Unlike ReLU, no hidden unit was cut to exactly zero. The negative gate value $-1$ still let a small negative amount ($-0.2689$) through, and a negative up value flipped the sign of the third unit's contribution. And the roles of the two matrices matter: if a loader swaps `gate` and `up`, the output becomes $(1.2689, -0.1932)$, which is wrong without any error message (Section 4 prints this).

---

## 4. Runnable Python Example: position-wise independence

The first program uses only the standard library, so the Run button runs it in your browser. It repeats the ReLU table above, replaces token 1, and shuffles the token order. The output was pasted from a run.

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

### The second program: SwiGLU by hand, a loader mix-up, chunking and memory

The second program (also standard library only) computes the SwiGLU example of Section 3, shows what swapping the two input matrices does, checks that processing tokens in chunks gives exactly the same result as processing them together, and prints the memory of the hidden tensors for a batch of 16 sequences of 4,096 positions.

```python
import math


def silu(z):
    return z / (1 + math.exp(-z))


def matvec(x, W):
    return [sum(x[i] * W[i][j] for i in range(len(x))) for j in range(len(W[0]))]


# d_model = 2, d_ff = 3, no biases. The same x = (1, -1) as the ReLU example of Section 2.
W_gate = [[1.0, 0.0, -1.0],
          [0.0, 1.0, 1.0]]
W_up = [[2.0, 1.0, 0.0],
        [1.0, 0.0, 1.0]]
W_down = [[1.0, 0.0],
          [0.0, 1.0],
          [1.0, 1.0]]
x = [1.0, -1.0]


def swiglu(x, W_gate, W_up, W_down):
    gate, up = matvec(x, W_gate), matvec(x, W_up)
    hidden = [silu(g) * u for g, u in zip(gate, up)]
    return gate, up, hidden, matvec(hidden, W_down)


gate, up, hidden, out = swiglu(x, W_gate, W_up, W_down)
print("x          ", x)
print("gate  xWg  ", [round(v, 4) for v in gate])
print("silu(gate) ", [round(silu(v), 4) for v in gate])
print("up    xWu  ", [round(v, 4) for v in up])
print("hidden     ", [round(v, 4) for v in hidden], "  = silu(gate) * up, entry by entry")
print("output     ", [round(v, 4) for v in out])

# What a loader mix-up does: swap the gate and up matrices.
print("\nswap gate and up:", [round(v, 4) for v in swiglu(x, W_up, W_gate, W_down)[3]], " instead of", [round(v, 4) for v in out])

# Chunking is exact for a position-wise layer: running two halves equals running everything.
tokens = [[1.0, -1.0], [2.0, 0.5], [-0.5, 3.0], [0.0, 1.0]]
full = [swiglu(t, W_gate, W_up, W_down)[3] for t in tokens]
chunks = [swiglu(t, W_gate, W_up, W_down)[3] for t in tokens[:2]] + [swiglu(t, W_gate, W_up, W_down)[3] for t in tokens[2:]]
print("\nfour tokens at once equal the same tokens in two chunks of two:", full == chunks)

# Activation memory of the hidden layer for a batch (arithmetic only, 16-bit numbers = 2 bytes).
def gib(n_bytes):
    return n_bytes / 2 ** 30


for name, d_ff in (("Llama 3 8B", 14336), ("Llama 3 70B", 28672)):
    batch, seq = 16, 4096
    one = batch * seq * d_ff * 2
    print(f"{name}: one ({batch} x {seq} x {d_ff}) tensor in 16-bit = {one:,} bytes = {gib(one):.2f} GiB; "
          f"gate and up together {gib(2 * one):.2f} GiB; chunks of 512 positions {gib(2 * one * 512 / seq):.2f} GiB")
```

**Output:**

```text
x           [1.0, -1.0]
gate  xWg   [1.0, -1.0, -2.0]
silu(gate)  [0.7311, -0.2689, -0.2384]
up    xWu   [1.0, 1.0, -1.0]
hidden      [0.7311, -0.2689, 0.2384]   = silu(gate) * up, entry by entry
output      [0.9695, -0.0305]

swap gate and up: [1.2689, -0.1932]  instead of [0.9695, -0.0305]

four tokens at once equal the same tokens in two chunks of two: True
Llama 3 8B: one (16 x 4096 x 14336) tensor in 16-bit = 1,879,048,192 bytes = 1.75 GiB; gate and up together 3.50 GiB; chunks of 512 positions 0.44 GiB
Llama 3 70B: one (16 x 4096 x 28672) tensor in 16-bit = 3,758,096,384 bytes = 3.50 GiB; gate and up together 7.00 GiB; chunks of 512 positions 0.88 GiB
```

Two things follow from this output. The hand arithmetic of Section 3 is confirmed to four decimals. And the last lines are arithmetic you can use: a 16 x 4,096 batch of 70B-sized hidden vectors in 16-bit numbers is 3.50 GiB for *one* tensor, and the gate and the up branch each make one, so 7.00 GiB for one layer's hidden state before they are multiplied (a framework may fuse some of these steps and hold less). Because the FFN is position-wise, the work can be split along the sequence: chunks of 512 positions bring that figure to 0.88 GiB, and the program verified that chunking changes no output value.

<!-- play: genai-swiglu -->

---

## 5. Practical CLI Workflows: finding the FFN in real weight files

The best way to believe "the FFN is the biggest part of the block" is to read it off a file. A `.safetensors` file begins with a JSON header giving every tensor's name and shape, so one HTTP range request per file is enough. The program below reads the header of four public models (BERT base, GPT-2 small, T5 base and the first shard of Llama 3 8B), picks out the feed-forward tensors with a regular expression and prints their shapes and total share. It needs network access and does not run in the browser.

```python
import json
import math
import re
import struct
import urllib.request


def get(url, a, b):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"Range": f"bytes={a}-{b}"})).read()


def header(url):
    """Names and shapes of every tensor in a .safetensors file (only the header is downloaded)."""
    n = struct.unpack("<Q", get(url, 0, 7))[0]
    h = json.loads(get(url, 8, 7 + n))
    h.pop("__metadata__", None)
    return h


HUB = "https://huggingface.co/%s/resolve/main/%s"
MODELS = [   # name, repo, file, regex that matches the tensors of the feed-forward network
    ("BERT base", "google-bert/bert-base-uncased", "model.safetensors", r"bert\.encoder\.layer\.\d+\.(intermediate\.dense|output\.dense)\.weight"),
    ("GPT-2 small", "openai-community/gpt2", "model.safetensors", r"h\.\d+\.mlp\.c_(fc|proj)\.weight"),
    ("T5 base", "google-t5/t5-base", "model.safetensors", r"(encoder|decoder)\.block\.\d+\.layer\.\d+\.DenseReluDense\.w[io]\.weight"),
    ("Llama 3 8B", "NousResearch/Meta-Llama-3-8B", "model-00001-of-00004.safetensors", r"model\.layers\.\d+\.mlp\.\w+\.weight"),
]
for name, repo, filename, pattern in MODELS:
    h = header(HUB % (repo, filename))
    ffn = {k: v["shape"] for k, v in h.items() if re.fullmatch(pattern, k)}
    first = sorted(k for k in ffn if re.search(r"(layer|h|block|layers)\.0\.", k))
    n_ffn = sum(math.prod(s) for s in ffn.values())
    n_all = sum(math.prod(v["shape"]) for k, v in h.items() if not k.endswith(".attn.bias"))
    print(f"{name}: {len(ffn)} FFN matrices in this file, {n_ffn:,} of {n_all:,} weights ({n_ffn / n_all:.1%})")
    for k in first:
        print(f"    {k:55} {ffn[k]}")
cfg = json.loads(get(HUB % ("NousResearch/Meta-Llama-3-8B", "config.json"), 0, 10 ** 6))
print("\nLlama 3 8B config.json:", {k: cfg[k] for k in ("hidden_size", "intermediate_size", "hidden_act")})
```

**Output:**

```text
BERT base: 24 FFN matrices in this file, 56,623,104 of 110,106,428 weights (51.4%)
    bert.encoder.layer.0.intermediate.dense.weight          [3072, 768]
    bert.encoder.layer.0.output.dense.weight                [768, 3072]
GPT-2 small: 24 FFN matrices in this file, 56,623,104 of 124,439,808 weights (45.5%)
    h.0.mlp.c_fc.weight                                     [768, 3072]
    h.0.mlp.c_proj.weight                                   [3072, 768]
T5 base: 48 FFN matrices in this file, 113,246,208 of 222,903,936 weights (50.8%)
    decoder.block.0.layer.2.DenseReluDense.wi.weight        [3072, 768]
    decoder.block.0.layer.2.DenseReluDense.wo.weight        [768, 3072]
    encoder.block.0.layer.1.DenseReluDense.wi.weight        [3072, 768]
    encoder.block.0.layer.1.DenseReluDense.wo.weight        [768, 3072]
Llama 3 8B: 27 FFN matrices in this file, 1,585,446,912 of 2,488,344,576 weights (63.7%)
    model.layers.0.mlp.down_proj.weight                     [4096, 14336]
    model.layers.0.mlp.gate_proj.weight                     [14336, 4096]
    model.layers.0.mlp.up_proj.weight                       [14336, 4096]

Llama 3 8B config.json: {'hidden_size': 4096, 'intermediate_size': 14336, 'hidden_act': 'silu'}
```

How to read it:

- **BERT base and GPT-2 small both have a $768 \to 3072 \to 768$ network**, so $d_{ff} = 4\,d_{model}$, as in the 2017 recipe; they store it as two matrices per layer (BERT's `intermediate.dense` and `output.dense`, GPT-2's `c_fc` and `c_proj`; GPT-2 stores its matrices transposed relative to PyTorch's `Linear`, so shapes read $[768, 3072]$ where BERT shows $[3072, 768]$). Both have 24 matrices, one pair per layer, and 56,623,104 weights in all, which is the same number for both models.
- **T5 base** has 48 matrices: 12 encoder layers and 12 decoder layers, one FFN pair (`wi`, `wo`) each, with the same 3,072-wide inner layer, and its name for the FFN, `DenseReluDense`, states its activation.
- **Llama 3 8B** has three tensors per layer (`gate_proj`, `up_proj`, `down_proj`) and an inner width of 14,336 (the config prints `intermediate_size` 14336 and `hidden_act` `silu`). The figure of 63.7% is for the first shard only, which holds only some of the layers; the whole-model share is the 70.2% of the lab below.
- **The share of the FFN differs by model**: 51.4% of BERT base, 45.5% of GPT-2 small (where embeddings take a third), 50.8% of T5 base. "Two thirds" is not a constant of nature.

A second command-line habit: when a model "does not load", print the set of tensor names and compare it with what your code expects. A three-matrix FFN loaded by code that expects two fails loudly; a gate and an up matrix swapped fails silently (Section 4), and only a check of the output against a reference catches it.

---

## 6. Going deeper: why it holds the parameters, and what SwiGLU changed

**The parameter count.** A two-matrix FFN has $2\,d_{model}\,d_{ff}$ weights (plus biases). With the usual $d_{ff} = 4\,d_{model}$ that is $8\,d_{model}^2$, twice the $4\,d_{model}^2$ of the four attention projections $W_Q, W_K, W_V, W_O$ in plain multi-head attention. Real models vary: lab step 2 counts GPT-2 small (FFN is 45.5% of its parameters, because its large vocabulary matrix takes a big share) and Llama 3 8B (70.2%: its FFN is wide, 3.5 times the model width, and its attention is lighter because 8 key/value heads are shared by 32 query heads). Geva et al. (2021) state in their abstract that feed-forward layers constitute two-thirds of a Transformer model's parameters; that is a round figure for the models they studied, not a law.

**The compute.** Each weight takes part in one multiply and one add per token, so a layer's FFN costs about two floating-point operations per weight per token. For one Llama 3 8B layer that is $2 \times 176{,}160{,}768 = 352{,}321{,}536$ operations for each token, against $2 \times 41{,}943{,}040 = 83{,}886{,}080$ for the attention projections (the attention scores themselves, which grow with context length, come on top). During generation, where one token at a time passes through, memory traffic (reading these matrices) matters at least as much as the arithmetic; that is a separate topic (Track 14) and is not measured here.

**The 2/3 rule.** A gated FFN has three matrices instead of two. To keep parameters and compute unchanged, Shazeer shrank the hidden width by a factor of $2/3$ when comparing: in his T5-style experiments $d_{ff}$ went from 3,072 to 2,048. Three matrices of width 2,048 and two of width 3,072 have the same number of weights, which the lab checks. The Llama paper says it "uses a dimension of $\frac{2}{3}4d$ instead of $4d$". The published Llama 3 8B config has $d_{ff} = 14{,}336 = 3.5\,d_{model}$, which is wider than that rule gives ($10{,}922.7$), so the rule is a starting point, not what every model ships. This lesson did not check how that width was chosen.

**Did gating help?** In Shazeer's table, held-out log-perplexity after 65,536 training steps was 1.997 for the ReLU baseline, 1.983 for GELU, 1.944 for SwiGLU and 1.942 for GEGLU, with run-to-run spread of 0.003 to 0.010 shown in brackets. So the gated variants were better by more than the noise, on that one task and model size. The paper offers no explanation: its conclusion says it attributes the success "to divine benevolence". PaLM (Chowdhery et al., 2022) and Llama (Touvron et al., 2023) both cite it as the reason for choosing SwiGLU.

**What the FFN stores.** Geva et al. show that the first matrix acts like a set of keys that fire on textual patterns in the training data and the second like values that push probability toward tokens likely to come next. Lower layers tended to capture shallow patterns and upper layers more semantic ones. That is a description of what they measured in the models they studied, not a proof that facts live "in" the FFN and nowhere else.

**Cost in the serving path.** Both FFN matrices are large dense matrix multiplications over all tokens in a batch, which is why they are friendly to GPUs. For Llama 3 8B one FFN is 176,160,768 weights per layer, 32 layers, so each generated token passes through about 5.6 billion FFN weights. Later lessons (and Track 03 on Mixture-of-Experts) replace this one FFN by several, only some of which run for each token.

---

## 7. Hands-on lab: count where the parameters are

**Goal.** By the end you will have checked an FFN by hand against code, counted the FFN and attention parameters of GPT-2 small and Llama 3 8B from their real tensor shapes, looked at the three activation functions, and run the SwiGLU, loader and memory checks.

**Setup.** Standard-library Python only (Run button), except step 4's CLI program, which needs network access. GPT-2 shapes come from the header of `model.safetensors` in `openai-community/gpt2` on the Hugging Face Hub (for example `h.0.mlp.c_fc.weight` is 768 x 3072, `h.0.attn.c_attn.weight` is 768 x 2304). Llama 3 8B shapes come from the safetensors header of a public mirror (`NousResearch/Meta-Llama-3-8B`), where `mlp.gate_proj.weight` is 14336 x 4096 and `self_attn.k_proj.weight` is 1024 x 4096.

### Step 1: Run the program of Section 4 and check row 0 by hand

You did the arithmetic in Section 3; the program must agree.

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

In Section 4, remove the ReLU: change `max(0, v)` to `v`. **Before you run it**, predict the output for token 0, and say whether the network could still do more than one matrix multiplication can.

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

### Step 4: Read the FFN out of real files, and run the SwiGLU checks

Run the programs of Section 5 (needs network) and Section 4's second program. Then answer from the printed values only: (a) how many weights does the FFN of one Llama 3 8B layer have, and how many does one GPT-2 FFN have? (b) How large is the gate-plus-up hidden state for the 70B model at batch 16 and 4,096 positions?

<details>
<summary>Answer</summary>

(a) $3 \times 4096 \times 14336 = 176{,}160{,}768$ for Llama 3 8B (the shapes `[14336, 4096]` twice and `[4096, 14336]` once), against $2 \times 768 \times 3072 = 4{,}718{,}592$ weights (plus 3,840 biases) for one GPT-2 FFN. (b) 7.00 GiB, from two tensors of 3.50 GiB.

</details>

### Stretch

Count the FFN and attention parameters of Llama 3 70B using Table 3 of the Llama 3 paper (80 layers, model dimension 8,192, feed-forward 28,672, 64 heads, 8 key/value heads) and compare the FFN share with the 70.2% of the 8B model. No solution is given.

### What you should have noticed

The FFN is the part of the block with no memory of its neighbours: the same function, applied row by row. Its non-linearity is what lets it do more than a single matrix, and its width is what makes it large. Whether it is two thirds of the model or less depends on the config, so count from the config instead of quoting a ratio. And the three-matrix version has a failure mode the two-matrix one lacks: two matrices of the same shape that can be swapped without any error.

---

## 8. Operational Validation Checkpoints

### Scenario 1: The hidden activations do not fit in memory

An inference service runs a 70B model with $d_{model} = 8192$ and $d_{ff} = 28672$. At a batch of 16 requests of 4,096 prompt positions it runs out of GPU memory, although the weights fit. A colleague suspects the attention scores. What do you check first?

<details>
<summary>Diagnostic</summary>

Do the arithmetic for the FFN before blaming attention. One hidden tensor is $16 \times 4096 \times 28672 \times 2$ bytes in 16-bit = 3,758,096,384 bytes = 3.50 GiB, and a SwiGLU layer makes a gate tensor and an up tensor, 7.00 GiB for one layer's hidden state. Whether a framework holds all of it at once depends on its kernels (some fuse the gate, the SiLU and the product), so measure peak memory with and without the FFN. Because the layer is position-wise, a straightforward mitigation is to run it on chunks of the sequence: Section 4's program confirmed that chunking changes no output value, and chunks of 512 positions bring the figure to 0.88 GiB. This is an arithmetic scenario, not a report of an incident: no real service is described.

</details>

### Scenario 2: A ported model gives fluent-looking garbage

You port the weights of a three-matrix model into code written for a two-matrix FFN: you load `gate_proj` as `W1` and `down_proj` as `W2` and ignore `up_proj`. The code runs without errors. What goes wrong, and what check finds it?

<details>
<summary>Diagnostic</summary>

The output is not an error but a different function: the missing multiplication by the up branch changes every layer. The cheapest checks are (1) count the FFN tensors per layer in the weight index and compare with what the code consumes, three against two (Section 5's listing shows `gate_proj`, `up_proj` and `down_proj`); (2) compare the model's logits on a fixed prompt with those of a reference implementation: any silent difference of this kind shows up there; (3) check the parameter count of the loaded model against the file. Even when the right three matrices are loaded, swapping `gate` and `up` produced `[1.2689, -0.1932]` instead of `[0.9695, -0.0305]` in the lesson's example, so the check must compare numbers, not names alone.

</details>

### Scenario 3: Your parameter count is off by a few thousand per layer

You compute GPT-2's FFN as $2 \times 768 \times 3072 = 4{,}718{,}592$ weights per layer and 12 layers, and your total misses the file's by 46,080. What did you leave out?

<details>
<summary>Diagnostic</summary>

The biases. Each GPT-2 FFN has a $3072$-long bias for the first matrix and a $768$-long bias for the second: $3072 + 768 = 3{,}840$ per layer, and $12 \times 3840 = 46{,}080$. That is the gap exactly. The lesson's count with biases is 4,722,432 per layer. Llama 3 has no biases in its FFN, so the same shortcut works there. The general rule: read the tensor list (Section 5) before trusting a formula, because the list shows which biases exist.

</details>

---

## 9. Key takeaways

- **What does the FFN do that attention does not?** It transforms each token's vector on its own, with the same weights at every position and no communication between tokens, while attention only mixes information between positions.
- **How do you write the original FFN?** $\max(0, xW_1 + b_1)W_2 + b_2$, with $d_{model} = 512$ expanding to $d_{ff} = 2048$ and back in the 2017 paper.
- **What did SwiGLU change?** It uses three matrices, a SiLU-activated gate multiplied element by element with an up projection, then a down projection; at matched parameters it reached log-perplexity 1.944 against 1.997 for ReLU on Shazeer's task.
- **Why is the hidden width cut to two thirds?** Three matrices of width 2,048 cost the same 4,718,592 weights as two of width 3,072, so the gated version is compared at equal cost.
- **Where are the parameters?** In Llama 3 8B the FFN has 176,160,768 weights per layer and 70.2% of the 8,030,261,248 total; in GPT-2 small it is 45.5% of 124,439,808.
- **Why does the FFN need a non-linearity?** Without ReLU the two matrices multiply into one: the lab's $W_1W_2$ gave the same (5, -6) as the network without ReLU.
- **What can you do because the FFN is position-wise?** Run it on chunks of the sequence with identical results, which cuts the hidden-state memory (7.00 GiB to 0.88 GiB for the 70B example).
- **What can silently go wrong when loading a gated FFN?** Swapping the gate and up matrices: no error, a different output (`[1.2689, -0.1932]` instead of `[0.9695, -0.0305]`).

## Glossary: terms in one line

- **feed-forward network (FFN)**: the per-token MLP in each Transformer block, also called the MLP or position-wise network.
- **$d_{ff}$**: the inner width of the FFN, 2,048 in the original paper and 14,336 in Llama 3 8B.
- **ReLU**: the activation $\max(0, z)$, which outputs exactly 0 for negative inputs.
- **SiLU / Swish**: the smooth activation $z/(1+e^{-z})$ with a small negative dip, used in the SwiGLU gate.
- **GELU**: a smooth activation $z\,\Phi(z)$, where $\Phi$ is the normal cumulative distribution, used in BERT; GPT-2 uses a tanh approximation of it.
- **SwiGLU**: a gated FFN with three matrices, $(\text{SiLU}(xW_{gate}) \odot xW_{up})W_{down}$.
- **position-wise**: applied to each token separately with the same weights.
- **safetensors header**: the JSON at the start of a `.safetensors` file listing every tensor's name and shape.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - Section 3.3 defines the position-wise feed-forward network.
- [GLU Variants Improve Transformer (Shazeer, 2020)](https://arxiv.org/abs/2002.05202) - the gated variants, the 2/3 width rule and the perplexity table quoted above.
- [Transformer Feed-Forward Layers Are Key-Value Memories (Geva et al., 2021)](https://arxiv.org/abs/2012.14913) - the key-value memory view and the two-thirds figure.
- [LLaMA: Open and Efficient Foundation Language Models (Touvron et al., 2023)](https://arxiv.org/abs/2302.13971) - SwiGLU with width $\frac{2}{3}4d$.
- [PaLM: Scaling Language Modeling with Pathways (Chowdhery et al., 2022)](https://arxiv.org/abs/2204.02311) - uses SwiGLU for the MLP and cites Shazeer (2020).
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - Table 3 lists the feed-forward dimensions 14,336, 28,672 and 53,248.
- [GPT-2](https://huggingface.co/openai-community/gpt2), [BERT base](https://huggingface.co/google-bert/bert-base-uncased), [T5 base](https://huggingface.co/google-t5/t5-base) and a [Llama 3 8B mirror](https://huggingface.co/NousResearch/Meta-Llama-3-8B) - the files whose headers were read.

---

## Next

Continue to **[13-residual-connections-and-layer-normalization](../13-residual-connections-and-layer-normalization/README.md)**.
