# Stacking Blocks Into a Model

> **Difficulty**: Intermediate | **Estimated Time**: 40m | **Hands-On**: Mandatory

> [!TIP]
> **The question this lesson answers:** how do identical blocks become a language model, what sits before the first block and after the last, how do you count the parameters of the whole thing, and what number should the loss show before any training?
> **Answer in one line:** token ids are looked up in an embedding table, passed through $L$ blocks (each with its own weights), normalized once more, and multiplied by an output matrix to give one score per vocabulary entry. Before training, with sensible initialization, the loss should be close to $\ln(V)$, the loss of guessing uniformly.

After this lesson you can write the whole model as a function, count its parameters from six numbers, and run the step-zero loss check that catches a broken initialization.

---

## 1. From token ids to next-token scores

```mermaid
flowchart TD
    I["token ids: seq numbers"] --> E["embedding lookup: seq by d_model"]
    E --> B["block 0, block 1, ... block L-1"]
    B --> N["final norm"]
    N --> H["output matrix: d_model to vocabulary"]
    H --> S["logits: seq by V, then softmax"]
```

Three parts sit outside the repeated blocks:

- **The embedding table** (lesson 02): $V \times d_{model}$ numbers, one row per vocabulary entry. GPT-2 also has a learned position table of 1,024 rows; Llama-style models apply RoPE inside attention instead.
- **A final norm**, because in a Pre-LN stack the residual stream has never been normalized in place (lesson 13).
- **The output matrix**, $d_{model} \times V$, which turns the last vector of each position into one score (logit) per vocabulary entry. It is either a separate matrix (Llama 3) or the transpose of the embedding table (GPT-2), which is called weight tying.

Every position produces its own row of $V$ scores; training compares row $i$ with token $i+1$.

---

## 2. Worked Example: the loss before any training

If a model knows nothing, its best honest answer is "all $V$ tokens equally likely", and the cross-entropy of that answer is

$$-\ln\frac{1}{V} = \ln V$$

For a vocabulary of 32 that is $\ln 32 = 3.4657$; for GPT-2's 50,257 entries it is 10.8250; for Llama 3's 128,256 it is 11.7618. A freshly initialized model with small weights produces logits close to zero, so its softmax is close to uniform and its first loss is close to $\ln V$. If the first loss is far above that, the logits are large and wrong; if it is far below, something is leaking the answer (for example the causal mask of lesson 07 is missing, or the targets are misaligned).

> [!NOTE]
> **A constructed experiment, not a real training run.** The toy model below has 32 tokens, `d_model` 16, 2 heads, `d_ff` 32 and random weights. The targets are random token ids, so no model could do better than $\ln V$. The numbers are printed by the program in Section 3.

Why small weights give logits near zero: the final norm makes each vector have length $\sqrt{d_{model}}$ = 4. With a tied output matrix whose entries have standard deviation $s$, each logit is a sum of 16 products and has standard deviation about $4s$. For $s = 0.02$ that is 0.08, and the expected loss exceeds $\ln V$ by about half the logit variance, $0.08^2/2 = 0.003$. For $s = 1$ the logits have standard deviation about 4 and the loss is far above $\ln V$.

---

## 3. Runnable Python Example: a whole model, with the step-zero check

Standard library only (Run button, under a second). It builds the stack of lesson 14 with $L$ layers, a position table, a final RMSNorm and a tied output head, and computes the cross-entropy of random targets for several initializations. It also checks the parameter formula against the weights it created. The output was pasted from a run.

```python
import math
import random

V, D, HEADS, D_FF, SEQ = 32, 16, 2, 32, 8
D_HEAD = D // HEADS


def matmul(A, B):
    return [[sum(a * b for a, b in zip(row, col)) for col in zip(*B)] for row in A]


def add(A, B):
    return [[a + b for a, b in zip(ra, rb)] for ra, rb in zip(A, B)]


def rms_norm(X, eps=1e-5):
    return [[v / math.sqrt(sum(t * t for t in row) / len(row) + eps) for v in row] for row in X]


def silu(z):
    return z / (1 + math.exp(-z))


def init_model(layers, std_emb, std_lin, seed):
    rng = random.Random(seed)
    mat = lambda r, c, s: [[rng.gauss(0, s) for _ in range(c)] for _ in range(r)]
    blocks = [dict(q=mat(D, D, std_lin), k=mat(D, D, std_lin), v=mat(D, D, std_lin), o=mat(D, D, std_lin),
                   gate=mat(D, D_FF, std_lin), up=mat(D, D_FF, std_lin), down=mat(D_FF, D, std_lin))
              for _ in range(layers)]
    return dict(emb=mat(V, D, std_emb), pos=mat(SEQ, D, std_emb), blocks=blocks)


def attention(X, b):
    Q, K, Vv = matmul(X, b["q"]), matmul(X, b["k"]), matmul(X, b["v"])
    rows = []
    for i in range(len(X)):
        row = []
        for h in range(HEADS):
            c = slice(h * D_HEAD, (h + 1) * D_HEAD)
            s = [sum(x * y for x, y in zip(Q[i][c], K[j][c])) / math.sqrt(D_HEAD) for j in range(i + 1)]
            m = max(s)
            e = [math.exp(t - m) for t in s]
            w = [t / sum(e) for t in e]
            row += [sum(w[j] * Vv[j][c][k] for j in range(i + 1)) for k in range(D_HEAD)]
        rows.append(row)
    return matmul(rows, b["o"])


def block(X, b):
    X = add(X, attention(rms_norm(X), b))
    n = rms_norm(X)
    hidden = [[silu(g) * u for g, u in zip(rg, ru)] for rg, ru in zip(matmul(n, b["gate"]), matmul(n, b["up"]))]
    return add(X, matmul(hidden, b["down"]))


def loss_and_norms(model, ids, targets):
    X = [[e + p for e, p in zip(model["emb"][t], model["pos"][i])] for i, t in enumerate(ids)]
    norms = [sum(sum(v * v for v in r) ** 0.5 for r in X) / len(X)]
    for b in model["blocks"]:
        X = block(X, b)
        norms.append(sum(sum(v * v for v in r) ** 0.5 for r in X) / len(X))
    H = rms_norm(X)                                        # final norm
    logits = matmul(H, [list(c) for c in zip(*model["emb"])])      # tied output head: H times E transposed
    total = 0.0
    for row, t in zip(logits, targets):
        m = max(row)
        total += math.log(sum(math.exp(v - m) for v in row)) + m - row[t]
    return total / len(ids), norms


rng = random.Random(5)
ids = [rng.randrange(V) for _ in range(SEQ)]
targets = [rng.randrange(V) for _ in range(SEQ)]
print(f"vocabulary {V}: ln(V) = {math.log(V):.4f}   (tied embedding and output head, {SEQ} tokens, random targets)")
print("layers  embedding std  other std   initial loss   mean vector length after embed ... last block")
for layers, se, sl in ((1, 0.02, 0.02), (4, 0.02, 0.02), (8, 0.02, 0.02), (4, 1.0, 0.02), (4, 1.0, 1.0)):
    model = init_model(layers, se, sl, seed=1)
    loss, norms = loss_and_norms(model, ids, targets)
    print(f"{layers:6}  {se:13}  {sl:9}   {loss:11.4f}   {norms[0]:6.2f} ... {norms[-1]:6.2f}")

# Parameter count: formula against the weights actually created.
model = init_model(4, 0.02, 0.02, seed=1)
matrices = [model["emb"], model["pos"]] + [m for b in model["blocks"] for m in b.values()]
counted = sum(len(m) * len(m[0]) for m in matrices)
formula = V * D + SEQ * D + 4 * (4 * D * D + 3 * D * D_FF)
print(f"\nweights in the 4-layer toy: counted {counted}, formula V*d + positions*d + L*(4d^2 + 3*d*d_ff) = {formula}")
```

**Output:**

```text
vocabulary 32: ln(V) = 3.4657   (tied embedding and output head, 8 tokens, random targets)
layers  embedding std  other std   initial loss   mean vector length after embed ... last block
     1           0.02       0.02        3.4881     0.11 ...   0.11
     4           0.02       0.02        3.4813     0.10 ...   0.10
     8           0.02       0.02        3.4587     0.11 ...   0.12
     4            1.0       0.02       10.6210     4.92 ...   4.92
     4            1.0        1.0        9.4161     4.92 ... 430.67

weights in the 4-layer toy: counted 10880, formula V*d + positions*d + L*(4d^2 + 3*d*d_ff) = 10880
```

Read the loss column. With every standard deviation at 0.02, the loss is within 0.03 of $\ln 32 = 3.4657$, for 1, 4 and 8 layers: depth alone did not move it. With the embedding at standard deviation 1 (the PyTorch default for `nn.Embedding`) the loss is 10.6210, three times too high, even though the other weights are small. In that row, the stream's length stays at 4.92 from the embedding to the last block, because the blocks add little; the damage comes through the tied output head, whose logits now have standard deviation near 4. With every weight at standard deviation 1, the stream's length grows to 430.67 across four blocks: the residual stream is a running sum, so large sub-layer outputs pile up.

---

## Going deeper: counting a full model

**The formula.** For a decoder-only model without biases and with a gated FFN:

$$\text{parameters} = L\,(2d^2 + 2\,d\,d_{kv} + 3\,d\,d_{ff} + 2d) + V d\,(1 \text{ if tied, else } 2) + d$$

where $d_{kv}$ is the width of the key and value projections (number of key/value heads times head width) and the last $d$ is the final norm. Lab step 2 evaluates it for three real configurations.

**What it says about depth and width.** The per-layer cost grows with the square of the width, and the models of one family do not simply scale both together. From Table 3 of the Llama 3 paper: 8B has 32 layers of width 4,096, 70B has 80 layers of width 8,192, 405B has 126 layers of width 16,384. Doubling the width (4 times the weights per layer) is accompanied by a smaller growth in layers (2.5x, then 1.6x). The per-layer weights divided by $d^2$ drop from 13.0 to 12.75 to 11.875 because the FFN is $3.5\,d$ wide in the 8B model, $3.5\,d$ in 70B and $3.25\,d$ in 405B (53,248 / 16,384) while the shared key/value heads cost relatively less at larger $d$. This lesson does not explain why the designers chose those depths; it only shows the numbers.

**Tied versus separate.** GPT-2's file has no `lm_head` tensor: the output matrix is the embedding table `wte` (50,257 x 768) read the other way. Llama 3 8B's file lists `model.embed_tokens.weight` and `lm_head.weight` separately and its config says `tie_word_embeddings` is false, so its 128,256 x 4,096 table (525,336,576 numbers) is stored twice. In the 8B model that is 1,050,673,152 of 8,030,261,248 parameters, 13.1%.

**Where the parameters are.** In Llama 3 8B, 32 layers hold 6,979,584,000 parameters (86.9%) and the two vocabulary matrices 1,050,673,152 (13.1%). In GPT-2 small, the 12 blocks hold 85,054,464 (68.3%) and the embeddings and position table 39,383,808 (31.6%): a small model with a large vocabulary spends a third of its weights on lookup.

**Initialization in the real models.** The configs of both GPT-2 and Llama 3 list `initializer_range` 0.02, the standard deviation used in the toy's good rows. The GPT-2 paper adds that it scales the weights of residual layers at initialization by $1/\sqrt{N}$, $N$ being the number of residual layers, so that the running sum does not grow with depth.

**What the check does not prove.** A loss near $\ln V$ at step 0 says the logits are small. It does not say the data is right or the model will train. A loss far below $\ln V$ at step 0 is a different alarm: the model is seeing the answer or the targets are degenerate. Both directions need an explanation before training starts.

---

## Hands-on lab: step-zero loss and a parameter count

**Goal.** By the end you will have run the step-zero loss check on a stack, broken it on purpose with a bad initialization and seen the size of the damage, and counted the parameters of three real configurations to the last digit where a file allows it.

**Setup.** Step 1 and 2 are standard-library Python (Run button). Step 3 needs network access (it reads two small JSON headers).

### Step 1: Run Section 3

Check that the 1, 4 and 8 layer rows are within 0.03 of 3.4657 and that the formula equals the counted weights (10,880).

### Change one thing and predict

Replace the list of settings in the `for layers, se, sl in (...)` line by `((4, 0.2, 0.02), (4, 0.1, 0.02), (4, 0.05, 0.02))`. A common rule is to refuse to start training if $|\text{loss} - \ln V| > 0.15$. **Before you run it**, predict which of the three embedding scales pass that rule.

<details>
<summary>Answer</summary>

The output is:

```text
layers  embedding std  other std   initial loss   mean vector length after embed ... last block
     4            0.2       0.02        3.8908     0.98 ...   0.99
     4            0.1       0.02        3.5908     0.49 ...   0.50
     4           0.05       0.02        3.5100     0.25 ...   0.25
```

The losses are 0.425, 0.125 and 0.044 above 3.4657, so 0.1 and 0.05 pass and 0.2 fails. The estimate in Section 2 (logit standard deviation $4s$, excess $\approx (4s)^2/2$) gives 0.32, 0.08 and 0.02: the right order of magnitude for a sample of only 8 positions. The threshold 0.15 is a convention, not a law; the point is that the check catches an embedding that is far too large.

</details>

### Step 2: Count real models from their configuration

```python
# Parameter count of a decoder-only model from its configuration (no biases, gated FFN, untied head)
def llama_params(layers, d, d_ff, kv_heads, vocab, head_dim=128, tied=False):
    attention = 2 * d * d + 2 * d * kv_heads * head_dim        # q and o are d x d; k and v are d x (kv_heads * head_dim)
    ffn = 3 * d * d_ff                                          # gate, up, down
    per_layer = attention + ffn + 2 * d                         # plus two RMSNorm weights
    embeddings = vocab * d * (1 if tied else 2)
    return layers * per_layer + embeddings + d, per_layer      # plus the final norm


# Hyperparameters from Table 3 of the Llama 3 paper; vocabulary 128,256 from the model's config.json
CONFIGS = {"8B": (32, 4096, 14336, 8), "70B": (80, 8192, 28672, 8), "405B": (126, 16384, 53248, 8)}
print("model   layers  d_model   d_ff    per layer        total parameters   per layer / d_model^2")
for name, (layers, d, d_ff, kv) in CONFIGS.items():
    total, per_layer = llama_params(layers, d, d_ff, kv, 128256)
    print(f"{name:5}  {layers:6}  {d:7}  {d_ff:6}  {per_layer:13,}  {total:17,}   {per_layer / d ** 2:8.3f}")

# GPT-2 small: biases, two-matrix FFN, tied head, learned positions
d, layers, d_ff = 768, 12, 3072
per_layer = (d * 3 * d + 3 * d) + (d * d + d) + (d * d_ff + d_ff) + (d_ff * d + d) + 4 * d
total = layers * per_layer + 50257 * d + 1024 * d + 2 * d
print(f"\nGPT-2 small: per layer {per_layer:,}, total {total:,}   (12 d^2 per layer would be {12 * d * d:,})")
```

**Output:**

```text
model   layers  d_model   d_ff    per layer        total parameters   per layer / d_model^2
8B         32     4096   14336    218,112,000      8,030,261,248     13.000
70B        80     8192   28672    855,654,400     70,553,706,496     12.750
405B      126    16384   53248  3,187,703,808    405,853,388,800     11.875

GPT-2 small: per layer 7,087,872, total 124,439,808   (12 d^2 per layer would be 7,077,888)
```

The 8B total, 8,030,261,248, matches the weight files: the `model.safetensors.index.json` of the 8B mirror reports `total_size` 16,060,522,496 bytes, which is 2 bytes (bfloat16) per parameter. The same index for the 70B mirror reports 141,107,412,992 bytes, exactly twice 70,553,706,496. For 405B the count comes from the hyperparameters of Table 3 of the paper; this lesson did not find a public weight file to check it against.

### Step 3: Read the outside-the-blocks tensors from the files

```python
import json
import math
import struct
import urllib.request


def get(url, start, end):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"Range": f"bytes={start}-{end}"})).read()


def header(url):
    n = struct.unpack("<Q", get(url, 0, 7))[0]
    return json.loads(get(url, 8, 7 + n))


gpt2 = header("https://huggingface.co/openai-community/gpt2/resolve/main/model.safetensors")
blocks = {k.split(".")[1] for k in gpt2 if k.startswith("h.")}
print(f"GPT-2 small: {len(blocks)} blocks (h.0 to h.{max(map(int, blocks))})")
for name in sorted(k for k in gpt2 if not k.startswith("h.") and k != "__metadata__"):
    print(f"  outside the blocks: {name:12} {gpt2[name]['shape']}")
print(f"  has an lm_head tensor: {'lm_head.weight' in gpt2}")

index = json.loads(get("https://huggingface.co/NousResearch/Meta-Llama-3-8B/resolve/main/model.safetensors.index.json", 0, 10 ** 7))
names = index["weight_map"]
layer_ids = {int(k.split(".")[2]) for k in names if k.startswith("model.layers.")}
print(f"\nLlama 3 8B: {len(layer_ids)} layers (0 to {max(layer_ids)}), total_size {index['metadata']['total_size']:,} bytes")
for name in sorted(k for k in names if not k.startswith("model.layers.")):
    print(f"  outside the layers: {name}")
```

**Output:**

```text
GPT-2 small: 12 blocks (h.0 to h.11)
  outside the blocks: ln_f.bias    [768]
  outside the blocks: ln_f.weight  [768]
  outside the blocks: wpe.weight   [1024, 768]
  outside the blocks: wte.weight   [50257, 768]
  has an lm_head tensor: False

Llama 3 8B: 32 layers (0 to 31), total_size 16,060,522,496 bytes
  outside the layers: lm_head.weight
  outside the layers: model.embed_tokens.weight
  outside the layers: model.norm.weight
```

GPT-2 has no `lm_head`: tied. Llama 3 8B has `lm_head.weight` next to `model.embed_tokens.weight`: untied. Both have a final norm (`ln_f`, `model.norm`), and only GPT-2 has a position table (`wpe`).

### Stretch

Make the toy's output head separate from the embedding (a second random matrix of 16 by 32 with standard deviation 0.02) and rerun the row with embedding standard deviation 1.0. Predict whether the step-zero loss returns to $\ln V$, and why. No solution is given.

### What you should have noticed

The step-zero loss is a cheap test that needs no data: it depends on the initialization, and it moved when the embedding scale did, not when depth did. The parameter count is arithmetic on a handful of numbers, and it matched real files exactly. And almost every parameter of a big model is in two places, the repeated layers and the vocabulary matrices.

---

## Key takeaways

- **What sits around the stack of blocks?** An embedding table in front (plus a position table in GPT-2), a final norm after the last block, and an output matrix of shape `d_model` by $V$ producing one logit per vocabulary entry.
- **What loss should a fresh model show?** About $\ln V$: 3.4657 for the toy's 32 tokens, 10.8250 for GPT-2's vocabulary and 11.7618 for Llama 3's.
- **What broke the step-zero loss in the lab?** An embedding with standard deviation 1 and a tied head raised it to 10.6210; with 0.02 it stayed within 0.03 of $\ln 32$ at 1, 4 and 8 layers.
- **How do you count the parameters of a decoder-only model?** $L$ times (attention + FFN + norms) plus the embedding (once if tied, twice if not) plus the final norm; the formula gave 8,030,261,248 for Llama 3 8B and 70,553,706,496 for 70B, matching the file sizes.
- **Is the output matrix always separate from the embedding?** No: GPT-2 ties them (its file has no `lm_head`), Llama 3 8B keeps two 128,256 x 4,096 tables, 13.1% of its parameters.
- **Does depth grow as fast as width across Llama 3 sizes?** No: width doubles from 4,096 to 8,192 to 16,384 while layers go 32, 80, 126.

## Glossary: terms in one line

- **logits**: the raw scores, one per vocabulary entry, before the softmax.
- **cross-entropy loss**: the negative log of the probability the model gave to the correct next token, averaged over positions.
- **$\ln V$**: the cross-entropy of guessing uniformly over $V$ tokens, the expected loss of an untrained model.
- **weight tying**: using the embedding table, transposed, as the output matrix.
- **final norm**: the last normalization before the output matrix.
- **`initializer_range`**: the standard deviation (0.02 for GPT-2 and Llama 3) of the normal distribution used to initialize weights.
- **layer count $L$**: the number of repeated blocks: 12 for GPT-2 small, 32, 80 and 126 for Llama 3 8B, 70B and 405B.

---

## Further Reading & Sources

- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - the stacked encoder and decoder, and shared embedding and output weights (Section 3.4).
- [The Llama 3 Herd of Models (Meta, 2024)](https://arxiv.org/abs/2407.21783) - Table 3: layers, widths, heads for 8B, 70B and 405B.
- [Language Models are Unsupervised Multitask Learners (GPT-2)](https://cdn.openai.com/better-language-models/language_models_are_unsupervised_multitask_learners.pdf) - initialization scaled by $1/\sqrt{N}$ and the final normalization.
- [Meta-Llama-3-8B mirror](https://huggingface.co/NousResearch/Meta-Llama-3-8B) and [Meta-Llama-3-70B mirror](https://huggingface.co/NousResearch/Meta-Llama-3-70B) - config files and weight index used for the totals.
- [GPT-2 on the Hugging Face Hub](https://huggingface.co/openai-community/gpt2) - the safetensors header read in step 3.

---

## Next

Continue to **[16-encoder-only-vs-decoder-only-vs-encoder-decoder](../16-encoder-only-vs-decoder-only-vs-encoder-decoder/README.md)**.
