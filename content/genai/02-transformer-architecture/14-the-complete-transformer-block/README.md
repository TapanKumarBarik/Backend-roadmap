# The Complete Transformer Block

> **Difficulty**: Intermediate | **Estimated Time**: 40m | **Hands-On**: Mandatory

> [!TIP]
> **The question this lesson answers:** what exactly is inside one Transformer block, in what order do the pieces run, what shape goes in and out, and how many weights does a block hold?
> **Answer in one line:** a block takes a matrix of shape (tokens, `d_model`) and returns a matrix of the same shape. It runs normalization, attention and a residual add, then normalization, a feed-forward network and a second residual add. Stack the same block 12 or 32 times and you have the body of a language model.

After this lesson you can write the block as code, trace its shapes, count its weights, and read the same block out of the weight files of GPT-2 and Llama 3.

---

## 1. The block, in the order it runs

This is the layout used by Llama 3 (Pre-LN with RMSNorm, lesson 13). The residual stream `x` runs down the middle, and each of the two sub-layers reads a normalized copy and adds its result back.

```mermaid
flowchart TD
    X["x: tokens by d_model"] --> A["norm, then causal multi-head attention"]
    A --> M["add: mid = x + attention"]
    M --> F["norm, then feed-forward network"]
    F --> Y["add: y = mid + ffn, same shape as x"]
```

In symbols:

$$\text{mid} = x + \text{Attention}(\text{Norm}_1(x)), \qquad y = \text{mid} + \text{FFN}(\text{Norm}_2(\text{mid}))$$

Why the shape cannot change: both additions need operands of equal shape, so attention must return (tokens, `d_model`) and the FFN must expand inside and project back to `d_model`. The attention heads split `d_model` between them (2 heads of 4 numbers for `d_model` = 8) and concatenate again, so the number of heads does not change the shape or the weight count of attention.

The original 2017 block differs in two places: the norm comes after each addition (Post-LN), and the FFN has two matrices with ReLU. The parallel block used by PaLM computes both sub-layers from the same normalized input:

$$y = x + \text{MLP}(\text{LayerNorm}(x)) + \text{Attention}(\text{LayerNorm}(x))$$

PaLM's paper writes the serial form as $y = x + \text{MLP}(\text{LayerNorm}(x + \text{Attention}(\text{LayerNorm}(x))))$ and says the parallel one gives "roughly 15% faster training speed at large scales, since the MLP and Attention input matrix multiplications can be fused", with "a small quality degradation at 8B scale but no quality degradation at 62B scale" in their ablations.

---

## 2. Worked Example: four tokens through one small block

> [!NOTE]
> **A constructed example, not a real model.** The weights are random numbers from a fixed seed, so the block does nothing useful. What it shows is the shapes and the sizes of the vectors at each stage. The table is printed by the program in Section 3. The numbers are the length of each token's vector, the square root of the sum of its squares.

Setup: 4 tokens, `d_model` = 8, 2 heads of 4, `d_ff` = 16 with a gated FFN, no biases. The program prints the length (norm) of each token's vector after each stage:

| Stage | Shape | Token 0 | Token 1 | Token 2 | Token 3 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| input | [4, 8] | 2.536 | 2.294 | 2.873 | 3.384 |
| after norm 1 | [4, 8] | 2.828 | 2.828 | 2.828 | 2.828 |
| attention output | [4, 8] | 5.006 | 5.004 | 3.628 | 4.016 |
| after residual 1 | [4, 8] | 6.038 | 5.081 | 5.430 | 5.315 |
| after norm 2 | [4, 8] | 2.828 | 2.828 | 2.828 | 2.828 |
| ffn output | [4, 8] | 5.939 | 1.258 | 2.350 | 2.399 |
| output | [4, 8] | 7.881 | 5.488 | 4.919 | 5.023 |

Three things to read from it. Every row has shape [4, 8]. Each norm outputs vectors of length 2.828 = $\sqrt{8}$ (RMSNorm with scale 1 gives mean square 1, so the length is $\sqrt{d}$), whatever came in. And the stream after the block is longer than the input for every token: the sub-layer outputs are added on top of the original `x`, which is never normalized away.

The weight count is $4 \cdot 8^2 = 256$ for the four attention matrices plus $3 \cdot 8 \cdot 16 = 384$ for the three FFN matrices, 640 in all, plus 16 numbers in the two norms.

---

## 3. Runnable Python Example: a whole block in standard-library Python

No libraries: matrices are lists of lists. It runs in the browser (Run button). Besides the table above, it makes two checks. Changing the last token must not move any earlier row (the causal mask), while changing the first token must move every row. It also runs the parallel variant on the same weights. Save it as `block.py` to reuse it in lab step 2. The output was pasted from a run.

```python
import math
import random

D_MODEL, HEADS, D_FF, SEQ = 8, 2, 16, 4
D_HEAD = D_MODEL // HEADS
rng = random.Random(0)


def rand_matrix(rows, cols, scale):
    return [[rng.gauss(0, scale) for _ in range(cols)] for _ in range(rows)]


# Weights of one block (no biases, RMSNorm scale fixed at 1, as in Llama)
Wq, Wk, Wv, Wo = (rand_matrix(D_MODEL, D_MODEL, 0.4) for _ in range(4))
Wgate, Wup = rand_matrix(D_MODEL, D_FF, 0.4), rand_matrix(D_MODEL, D_FF, 0.4)
Wdown = rand_matrix(D_FF, D_MODEL, 0.4)


def matmul(A, B):
    return [[sum(a * b for a, b in zip(row, col)) for col in zip(*B)] for row in A]


def add(A, B):
    return [[a + b for a, b in zip(ra, rb)] for ra, rb in zip(A, B)]


def shape(A):
    return f"[{len(A)}, {len(A[0])}]"


def rms_norm(X, eps=1e-5):
    out = []
    for row in X:
        r = math.sqrt(sum(v * v for v in row) / len(row) + eps)
        out.append([v / r for v in row])
    return out


def silu(z):
    return z / (1 + math.exp(-z))


def attention(X):
    """Causal multi-head self-attention: X is [seq, d_model]."""
    Q, K, V = matmul(X, Wq), matmul(X, Wk), matmul(X, Wv)
    heads = []
    for h in range(HEADS):
        cols = slice(h * D_HEAD, (h + 1) * D_HEAD)
        q, k, v = ([r[cols] for r in M] for M in (Q, K, V))
        out = []
        for i in range(len(X)):
            scores = [sum(a * b for a, b in zip(q[i], k[j])) / math.sqrt(D_HEAD) if j <= i else -math.inf
                      for j in range(len(X))]
            m = max(scores)
            e = [math.exp(s - m) for s in scores]
            w = [t / sum(e) for t in e]
            out.append([sum(w[j] * v[j][c] for j in range(len(X))) for c in range(D_HEAD)])
        heads.append(out)
    concat = [sum((heads[h][i] for h in range(HEADS)), []) for i in range(len(X))]
    return matmul(concat, Wo)


def ffn(X):
    gate, up = matmul(X, Wgate), matmul(X, Wup)
    hidden = [[silu(g) * u for g, u in zip(rg, ru)] for rg, ru in zip(gate, up)]
    return matmul(hidden, Wdown)


def block(X, trace=None, parallel=False):
    def note(name, A):
        if trace is not None:
            norms = [math.sqrt(sum(v * v for v in row)) for row in A]
            trace.append((name, shape(A), norms))
    note("input", X)
    if parallel:                                   # y = x + attention(norm(x)) + ffn(norm(x))
        n = rms_norm(X)
        Y = add(add(X, attention(n)), ffn(n))
        note("output (parallel)", Y)
        return Y
    n1 = rms_norm(X); note("after norm 1", n1)
    a = attention(n1); note("attention output", a)
    mid = add(X, a); note("after residual 1", mid)
    n2 = rms_norm(mid); note("after norm 2", n2)
    f = ffn(n2); note("ffn output", f)
    Y = add(mid, f); note("output", Y)
    return Y


def main():
    X = rand_matrix(SEQ, D_MODEL, 1.0)
    trace = []
    Y = block(X, trace)
    print(f"d_model={D_MODEL}, heads={HEADS} of {D_HEAD}, d_ff={D_FF}, {SEQ} tokens")
    print(f"{'stage':<20}{'shape':<9}  norm of each token's vector")
    for name, shp, norms in trace:
        print(f"{name:<20}{shp:<9}  " + "  ".join(f"{v:6.3f}" for v in norms))

    params = 4 * D_MODEL * D_MODEL + 3 * D_MODEL * D_FF
    print(f"\nweights in the block: {params} = 4 * {D_MODEL}^2 (attention) + 3 * {D_MODEL} * {D_FF} (FFN), plus 2 norms of {D_MODEL}")

    # Causal check: change the LAST token, earlier rows must not move (exactly).
    X2 = [row[:] for row in X]
    X2[-1] = [v + 5.0 for v in X2[-1]]
    Y2 = block(X2)
    print("\nrows moved when the last token changed:", [max(abs(a - b) for a, b in zip(r1, r2)) > 0 for r1, r2 in zip(Y, Y2)])
    # ...and change the FIRST token: every later row moves, because they read it.
    X3 = [row[:] for row in X]
    X3[0] = [v + 5.0 for v in X3[0]]
    Y3 = block(X3)
    print("rows moved when the first token changed:", [max(abs(a - b) for a, b in zip(r1, r2)) > 0 for r1, r2 in zip(Y, Y3)])

    # Parallel variant (PaLM, GPT-J style): same shapes and weights, different arithmetic.
    P = block(X, parallel=True)
    gap = max(abs(a - b) for r1, r2 in zip(Y, P) for a, b in zip(r1, r2))
    print(f"\nparallel block: shape {shape(P)}, largest difference from the serial output {gap:.3f}")


if __name__ == "__main__":
    main()
```

**Output:**

```text
d_model=8, heads=2 of 4, d_ff=16, 4 tokens
stage               shape      norm of each token's vector
input               [4, 8]      2.536   2.294   2.873   3.384
after norm 1        [4, 8]      2.828   2.828   2.828   2.828
attention output    [4, 8]      5.006   5.004   3.628   4.016
after residual 1    [4, 8]      6.038   5.081   5.430   5.315
after norm 2        [4, 8]      2.828   2.828   2.828   2.828
ffn output          [4, 8]      5.939   1.258   2.350   2.399
output              [4, 8]      7.881   5.488   4.919   5.023

weights in the block: 640 = 4 * 8^2 (attention) + 3 * 8 * 16 (FFN), plus 2 norms of 8

rows moved when the last token changed: [False, False, False, True]
rows moved when the first token changed: [True, True, True, True]

parallel block: shape [4, 8], largest difference from the serial output 3.628
```

The two checks print what the architecture promises: with a causal mask, row $i$ depends only on tokens $0$ to $i$, so editing the last token moved only the last row, while editing the first token moved all four. The parallel block has the same shape and the same weights but produces different numbers (largest gap 3.628).

---

## Going deeper: the real blocks

**What a block holds in practice.** Lab step 3 prints the tensors of block 0 of GPT-2 small and of layer 0 of Llama 3 8B straight from the files' headers:

| | GPT-2 small (one block) | Llama 3 8B (one layer) |
| :--- | :--- | :--- |
| norms | `ln_1`, `ln_2`: weight and bias, 768 each | `input_layernorm`, `post_attention_layernorm`: weight only, 4,096 each |
| attention | `c_attn` 768 x 2,304 (queries, keys, values in one matrix) and `c_proj` 768 x 768, with biases | `q_proj` 4,096 x 4,096, `k_proj` and `v_proj` 1,024 x 4,096 each, `o_proj` 4,096 x 4,096, no biases |
| FFN | `c_fc` 768 x 3,072 and `c_proj` 3,072 x 768, with biases (two matrices) | `gate_proj`, `up_proj` 14,336 x 4,096 and `down_proj` 4,096 x 14,336 (three matrices) |
| weights in the block | 7,087,872 | 218,112,000 |
| of which FFN | 66.6% | 80.8% |
| of which attention | 33.3% | 19.2% |
| of which norms | 0.04% | 0.004% |

The block is the same recipe in both. What changed between them: GPT-2 has biases everywhere, a GELU activation and positions learned in a separate `wpe` table of 1,024 x 768 outside the blocks; Llama 3 has no biases, a SwiGLU FFN, 8 shared key/value heads for 32 query heads (the `k_proj` is 1,024 rows instead of 4,096), and applies its positions (RoPE) inside attention, so no position table appears among the tensors. For Llama 3, the paper says it "uses a standard, dense Transformer architecture" that "does not deviate significantly from Llama and Llama 2".

**Serial or parallel.** PaLM chose the parallel block for speed and reported the ablation quoted in Section 1. Most open models you will meet, including Llama 3, use the serial block; this lesson did not check which other models use the parallel one.

**What generation needs from a block.** The block itself is stateless. During generation each layer must keep the keys and values of all earlier tokens (the cache priced in Track 00, Lesson 06); the FFN and the norms need nothing from earlier tokens, because they act on each position alone (Lesson 12).

**With no mask.** Remove the causal mask and the same block reads both directions. That is the encoder block of BERT-style models (Lesson 16).

---

## Hands-on lab: build, check and read a block

**Goal.** By the end you will have run a whole block, shown that the mask isolates the future, checked your block against PyTorch's attention to 15 digits, and counted the weights of two real blocks from their files.

**Setup.** Step 1 is standard-library Python (Run button). Step 2 needs PyTorch (`pip install torch`; version 2.16.0 produced the output) and `block.py` from Section 3. Step 3 needs network access (it reads only the headers of two public files).

### Step 1: Run Section 3 and read the table

Check that every row is [4, 8], that both norms give 2.828, and that the causal check prints `[False, False, False, True]`.

### Change one thing and predict

On the line `D_MODEL, HEADS, D_FF, SEQ = 8, 2, 16, 4`, change `HEADS` to 4. **Before you run it**, predict: does the number of weights change? Which tokens' attention outputs change?

<details>
<summary>Answer</summary>

The weight count stays 640 because the heads split the 8 numbers between them instead of adding weights (the four attention matrices are still 8 x 8). The attention output of token 0 is unchanged (5.006): token 0 can only attend to itself, so how its vector is cut into heads does not matter. The other tokens change (token 1's attention output norm goes from 5.004 to 3.759). The causal check still prints `[False, False, False, True]`: the mask does not depend on the head count.

</details>

### Step 2: Check the block against PyTorch

The program imports the weights from `block.py` and builds the same block with `F.scaled_dot_product_attention(..., is_causal=True)`, PyTorch's attention function with the causal mask built in. It compares the two answers.

```python
# Save the program of Section 3 as block.py, then run this file next to it. Needs: pip install torch
import torch
import torch.nn.functional as F

import block as B

torch.set_default_dtype(torch.float64)
X = B.rand_matrix(B.SEQ, B.D_MODEL, 1.0)            # same weights as block.py, a fresh input
T = torch.tensor
x = T(X)


def rms(t):
    return t / torch.sqrt((t ** 2).mean(-1, keepdim=True) + 1e-5)


def attention(t):
    n = t.shape[0]
    q, k, v = (t @ T(W) for W in (B.Wq, B.Wk, B.Wv))
    q, k, v = (m.view(n, B.HEADS, B.D_HEAD).transpose(0, 1) for m in (q, k, v))     # [heads, seq, d_head]
    out = F.scaled_dot_product_attention(q, k, v, is_causal=True)
    return out.transpose(0, 1).reshape(n, B.D_MODEL) @ T(B.Wo)


def torch_block(t, parallel=False):
    if parallel:
        n = rms(t)
        return t + attention(n) + (F.silu(n @ T(B.Wgate)) * (n @ T(B.Wup))) @ T(B.Wdown)
    mid = t + attention(rms(t))
    n = rms(mid)
    return mid + (F.silu(n @ T(B.Wgate)) * (n @ T(B.Wup))) @ T(B.Wdown)


for parallel in (False, True):
    mine = T(B.block(X, parallel=parallel))
    theirs = torch_block(x, parallel)
    print(f"parallel={parallel!s:5}  largest difference, pure Python vs torch: {(mine - theirs).abs().max().item():.2e}")
```

**Output:**

```text
parallel=False  largest difference, pure Python vs torch: 1.78e-15
parallel=True   largest difference, pure Python vs torch: 1.11e-15
```

The pure-Python block and the PyTorch one agree to about $10^{-15}$, for both layouts. The two were written independently (a loop over heads and tokens against one fused call), so the agreement checks the code in Section 3, not just its shapes.

### Step 3: Count the weights of two real blocks

```python
import json
import math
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

for name, url, prefix in (("GPT-2 small, block 0", GPT2, "h.0."), ("Llama 3 8B, layer 0", LLAMA, "model.layers.0.")):
    total = 0
    print(name)
    for tensor, info in sorted(header(url).items()):
        if tensor.startswith(prefix) and not tensor.endswith(".attn.bias"):    # attn.bias is a fixed mask buffer
            count = math.prod(info["shape"])
            total += count
            print(f"  {tensor[len(prefix):]:34} {str(info['shape']):14} {count:>12,}")
    print(f"  {'total':34} {'':14} {total:>12,}")
```

**Output:**

```text
GPT-2 small, block 0
  attn.c_attn.bias                   [2304]                2,304
  attn.c_attn.weight                 [768, 2304]       1,769,472
  attn.c_proj.bias                   [768]                   768
  attn.c_proj.weight                 [768, 768]          589,824
  ln_1.bias                          [768]                   768
  ln_1.weight                        [768]                   768
  ln_2.bias                          [768]                   768
  ln_2.weight                        [768]                   768
  mlp.c_fc.bias                      [3072]                3,072
  mlp.c_fc.weight                    [768, 3072]       2,359,296
  mlp.c_proj.bias                    [768]                   768
  mlp.c_proj.weight                  [3072, 768]       2,359,296
  total                                                7,087,872
Llama 3 8B, layer 0
  input_layernorm.weight             [4096]                4,096
  mlp.down_proj.weight               [4096, 14336]    58,720,256
  mlp.gate_proj.weight               [14336, 4096]    58,720,256
  mlp.up_proj.weight                 [14336, 4096]    58,720,256
  post_attention_layernorm.weight    [4096]                4,096
  self_attn.k_proj.weight            [1024, 4096]      4,194,304
  self_attn.o_proj.weight            [4096, 4096]     16,777,216
  self_attn.q_proj.weight            [4096, 4096]     16,777,216
  self_attn.v_proj.weight            [1024, 4096]      4,194,304
  total                                              218,112,000
```

Multiply Llama's layer by 32 and you get 6,979,584,000 of the 8,030,261,248 weights; the rest is the two vocabulary matrices (input embedding and output head, 525,336,576 each) and the final norm. For GPT-2 small, 12 blocks give 85,054,464 of 124,439,808.

### Stretch

Remove the causal mask from `attention` in `block.py` (set every score to its plain value) and rerun the two checks. Predict first which rows will move when the last token changes. No solution is given.

### What you should have noticed

A block is a short recipe, four steps with two additions, and almost all of its weight is in two places: the FFN matrices and the attention projections. The same recipe holds for the 2017 model, GPT-2 and Llama 3, with different norms, activations, biases and head sharing. Because input and output have the same shape, stacking is just repetition, which is the next lesson.

---

## Key takeaways

- **What goes into and comes out of a block?** A matrix of shape (tokens, `d_model`) in and the same shape out, which is what lets the residual additions work and lets blocks be stacked.
- **In what order does a Pre-LN block run?** Norm, attention, add; then norm, feed-forward network, add, with the sum of each addition (not a normalized copy) carried forward.
- **How do you check that a causal block cannot see the future?** Change the last token and require every earlier output row to be unchanged: the lab printed `[False, False, False, True]`, and with the first token changed it printed `[True, True, True, True]`.
- **Where are a block's weights?** In Llama 3 8B one layer has 218,112,000 weights, 80.8% in the FFN and 19.2% in attention; in GPT-2 small one block has 7,087,872, of which 66.6% are FFN.
- **What is the parallel block?** PaLM computes attention and the MLP from the same normalized input and adds both to `x`, reported as roughly 15% faster training at large scale with a small quality loss at 8B parameters.
- **How was the lesson's block verified?** Against PyTorch's fused causal attention, with a largest difference of 1.78e-15 for the serial block and 1.11e-15 for the parallel one.

## Glossary: terms in one line

- **Transformer block**: one attention sub-layer and one FFN sub-layer, each with a norm and a residual addition.
- **residual stream**: the (tokens, `d_model`) matrix that every sub-layer reads from and adds to.
- **serial block**: the FFN reads the output of attention, $y = \text{mid} + \text{FFN}(\text{Norm}(\text{mid}))$.
- **parallel block**: attention and the FFN read the same normalized input and their outputs are added together.
- **`d_model`**: the width of the residual stream, 768 in GPT-2 small and 4,096 in Llama 3 8B.
- **causal mask**: the rule that token $i$ may attend only to tokens $0$ to $i$.
- **safetensors header**: the JSON at the start of a `.safetensors` file listing every tensor's name and shape.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - the original block: attention, FFN, residual add and LayerNorm (Section 3).
- [PaLM: Scaling Language Modeling with Pathways (Chowdhery et al., 2022)](https://arxiv.org/abs/2204.02311) - the parallel formulation and its ablation.
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - a standard dense Transformer with GQA, SwiGLU and RoPE.
- [Language Models are Unsupervised Multitask Learners (GPT-2)](https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf) - the Pre-LN layout and the final extra normalization.
- [GPT-2 on the Hugging Face Hub](https://huggingface.co/openai-community/gpt2) and [a mirror of Meta-Llama-3-8B](https://huggingface.co/NousResearch/Meta-Llama-3-8B) - the files whose headers the lab reads.

---

## Next

Continue to **[15-stacking-blocks-into-a-model](../15-stacking-blocks-into-a-model/README.md)**.
