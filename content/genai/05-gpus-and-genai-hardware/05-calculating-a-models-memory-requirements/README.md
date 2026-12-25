# Calculating a Model's Memory Requirements

> **Difficulty**: Intermediate | **Estimated Time**: 70m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Model Memory Accounting:** Memory is arithmetic on a handful of numbers in `config.json`. **Weights** = parameters x bytes per parameter. **KV cache** = $2 \times L \times g \times d_h \times s \times B \times b$ (layers, key/value heads, head dimension, tokens, sequences, bytes). **Training with Adam** = about 16 bytes per trainable parameter before activations. Use the formulas to find which term dominates, then measure the real peak: in this lesson the formula matched the repository's weight files to the digit for ten real models, and the 20% overhead rule of thumb still overestimated how many sequences fit by a factor of two.

---

## 1. The question this lesson answers

[Lesson 04](../04-vram-the-real-constraint/README.md) measured the six categories of GPU memory. This lesson turns each into a formula you can evaluate from a model's configuration before you download a single weight, and then checks every formula against something real: the repository's file sizes, PyTorch's counters, a measured training step, an out-of-memory boundary. The question is: **given only a model card and a GPU, can I say whether it will fit, how many users it can serve, and what fine-tuning it will cost, and how far should I trust the answer?**

After this lesson you will be able to:

- count a model's parameters from its `config.json` and match the published weight files, including the cases that break the simple formula (tied embeddings, attention biases, mixture-of-experts);
- derive the KV-cache formula, say what grouped-query attention changes, and read the factor off a config;
- derive the 16 bytes per parameter of mixed-precision Adam, say which parameters pay it, and measure it;
- estimate activation memory and say what checkpointing trades for it;
- predict how many concurrent sequences fit on a card, and know why the prediction is an upper bound;
- tell when a ready-made estimator is wrong.

**What was measured.** Specifications and file sizes come from model repositories on the Hugging Face Hub, read on 2026-12-24: `config.json` files, `model.safetensors.index.json` files and, for single-file models, the safetensors header (read with an HTTP range request, so no weights were downloaded). GPU measurements ran on one **shared** laptop (Intel Core Ultra 7 255H, **NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU**, 6 GB, PyTorch 2.14.1 with CUDA 13.0, transformers 5.27.1, peft 0.22.0, Windows), always with this process capped so other jobs on the card were not squeezed. The models are SmolLM2-135M and SmolLM2-360M; the accounting is the same at any size.

---

## 2. Visual Mental Models: From Config Fields to Bytes

Almost every formula below uses the same few fields of `config.json`:

| Symbol | Meaning | Field in `config.json` |
| :--- | :--- | :--- |
| $L$ | transformer layers | `num_hidden_layers` |
| $d$ | hidden size (width of the residual stream) | `hidden_size` |
| $a$ | query heads | `num_attention_heads` |
| $g$ | key/value heads | `num_key_value_heads` (absent means $g = a$) |
| $d_h$ | head dimension, normally $d / a$ | `head_dim` if present, else derived |
| $f$ | inner width of the gated MLP | `intermediate_size` |
| $V$ | vocabulary size | `vocab_size` |
| tied? | output layer shares the embedding matrix | `tie_word_embeddings` |
| experts | mixture-of-experts size | `num_local_experts`, `num_experts_per_tok` (absent for dense models) |

```mermaid
flowchart TD
    C["config.json: L, d, a, g, f, V, tied"] --> P["Parameters P"]
    P --> W["Weights = P x bytes per parameter"]
    C --> K["KV cache = 2 x L x g x d_h x tokens x sequences x bytes"]
    P --> T["Training states = 16 x P bytes with mixed-precision Adam"]
```

**Counting parameters from the config.** For a Llama-style decoder (no biases, a three-matrix gated MLP, RMSNorm), one layer holds attention $W_q$ ($d \times a d_h$), $W_k$ and $W_v$ (each $d \times g d_h$), $W_o$ ($a d_h \times d$); the MLP's gate, up and down matrices ($3 d f$); and two norm vectors ($2d$). Add the embedding ($V d$), the output layer ($V d$ again unless tied) and a final norm ($d$):

$$P = L \cdot \left( 2 d\,a d_h + 2 d\,g d_h + 3 d f + 2 d \right) + 2 V d + d$$

**Weights** are then $P \times$ bytes per parameter: 4 for float32, 2 for float16 and bfloat16, 1 for int8, about 0.5 for 4-bit (real 4-bit formats also store scales, so the file is a little larger).

**The KV cache.** Generation produces one token at a time and every layer's attention needs the keys and values of all earlier tokens. Build the formula from the inside: per token, per layer, per key/value head there is one key and one value vector of $d_h$ numbers, so $2 g d_h$ numbers per layer per token; multiply by $L$ layers, by $b$ bytes per number, by $s$ tokens and by $B$ concurrent sequences:

$$\text{KV bytes} = 2 \times L \times g \times d_h \times s \times B \times b$$

With plain multi-head attention $g d_h = a d_h = d$, so the cost per token is $2 L d b$. **Grouped-query attention** (GQA; Ainslie et al.) uses "an intermediate (more than one, less than number of query heads) number of key-value heads", and **multi-query attention** (MQA; Shazeer) uses one. The cache shrinks by $a / g$.

```text
 8 query heads, three attention designs:

  MHA, g = 8                 GQA, g = 2               MQA, g = 1
  Q1 Q2 Q3 Q4 Q5 Q6 Q7 Q8    Q1 Q2 Q3 Q4 Q5 Q6 Q7 Q8  Q1 Q2 Q3 Q4 Q5 Q6 Q7 Q8
  |  |  |  |  |  |  |  |     \__|__|__/  \__|__|__/   \__|__|__|__|__|__|__/
  K  K  K  K  K  K  K  K         KV1         KV2                 KV
  V  V  V  V  V  V  V  V
  cache: 8 units           cache: 2 units (4x less)   cache: 1 unit (8x less)
```

**Training: where 16 bytes per parameter comes from.** The ZeRO paper (Rajbhandari et al.) writes mixed-precision Adam as $2\Psi + 2\Psi + K\Psi$ bytes with $K = 12$: a 16-bit copy of the parameters (2 bytes) and of the gradients (2), plus 32-bit optimizer state: a master copy of the parameters, the momentum and the variance (4 + 4 + 4 = 12), so $16\Psi$ in all.

```text
 one trainable parameter
 +--------+--------+----------------+----------------+----------------+
 | weight |  grad  | master weight  |    Adam m      |    Adam v      |
 |  2 B   |  2 B   |  4 B (fp32)    |   4 B (fp32)   |   4 B (fp32)   |
 +--------+--------+----------------+----------------+----------------+
 |- 2 + 2 = 4 B --|-------------- K = 12 B (ZeRO) ------------------|      total 16 B
```

Two consequences. **Mixed precision does not shrink model states**: plain float32 Adam is $4 + 4 + 4 + 4 = 16$ bytes too (this lesson measures both). And **only trainable parameters pay**: a frozen parameter costs only its weight bytes, which is why LoRA is cheap.

**Activations.** Korthikanti et al. (2022) count what a standard GPT-style layer stores for backward in 16 bits: attention $11sbh + 5as^2b$ bytes, MLP $19sbh$, two layer norms $4sbh$, in all $sbh(34 + 5as/h)$ per layer for sequence length $s$, micro-batch $b$ and hidden size $h$. The $5as/h$ term comes from the $s \times s$ attention scores per head and is quadratic in $s$; fused attention kernels (Lesson 08) never store it. The output end adds the final norm and projection inputs (2sbh each) and the float32 logits for the loss ($4sbv$). **Checkpointing** (Chen et al., 2016) stores only some layers' inputs and recomputes the rest: the paper gives an algorithm with $O(\sqrt{n})$ memory for the feature maps "with only double the forward pass computational cost".

---

## 3. Worked Example: Mistral-7B From Its Config, Then Ten Users

> [!NOTE]
> **A constructed planning exercise, not a real incident.** The ten users, their 8,192-token contexts and the single 80 GiB card are assumptions. The model's numbers are read from its real `config.json` and weight files (Section 5 shows how). Every figure here is printed by the program in Section 4.

**Step 1: read the config.** Mistral-7B-v0.1: $L = 32$, $d = 4096$, $a = 32$, $g = 8$, $d_h = 128$, $f = 14{,}336$, $V = 32{,}000$, untied output layer.

**Step 2: count the parameters by hand.**

- Attention per layer: $W_q$ and $W_o$ are $4096 \times 4096 = 16{,}777{,}216$ each; $W_k$ and $W_v$ are $4096 \times 1024 = 4{,}194{,}304$ each (8 heads of 128); total $41{,}943{,}040$.
- MLP per layer: $3 \times 4096 \times 14{,}336 = 176{,}160{,}768$.
- Norms per layer: $2 \times 4096 = 8{,}192$.
- One layer: $218{,}112{,}000$. Thirty-two layers: $6{,}979{,}584{,}000$.
- Embedding and output layer: $2 \times 32{,}000 \times 4096 = 262{,}144{,}000$; final norm $4{,}096$.
- **Total: 7,241,732,096.** The repository's index says `total_size` is 14,483,464,192 bytes, which is exactly twice that: every parameter is accounted for.

**Step 3: memory.** Weights in 16 bits: $7{,}241{,}732{,}096 \times 2 = 13.49$ GiB. The KV cache per token is $2 \times 32 \times 8 \times 128 \times 2 = 131{,}072$ bytes (128 KiB); if the model had $g = 32$ it would be 512 KiB. Ten users of 8,192 tokens: $131{,}072 \times 8192 \times 10 = 10.00$ GiB. Add 20% of the weights as an allowance for runtime overhead (2.70 GiB): **26.19 GiB**, comfortably inside 80 GiB, and the cache is 4 times smaller than a model without grouped-query attention would need (a 40 GiB cache for the same ten users).

**Step 4: the same model for training.** Full fine-tuning with mixed-precision Adam: $7{,}241{,}732{,}096 \times 16 = 107.9$ GiB for the model states alone, before activations: **it does not fit on one 80 GiB card**, although serving it needs under a third of that. The training row is the one that usually decides the hardware.

The rest of the lesson is checking these steps: that the count matches files for other models, that the bytes match counters on a real GPU, and where the estimate is only an estimate.

<!-- play: genai-config-memory -->

---

## 4. Runnable Python Example: A Config-Driven Memory Calculator

This program uses only the standard library, so the Run button runs it in your browser. The configurations are transcribed from each model's `config.json`, and the stated file sizes are the repository's own: `metadata.total_size` from the safetensors index, or the sum of tensor sizes in the safetensors header for single-file models. It counts parameters (including tied embeddings, Qwen-style attention biases and mixture-of-experts), compares with the files, prints weights at 16, 8 and 4 bits, the KV cache, the training states, the sequences that fit, the Mixtral total against active parameters, the worked example and a LoRA count.

```python
from dataclasses import dataclass

GIB, MIB = 2**30, 2**20

@dataclass(frozen=True)
class Cfg:
    name: str
    layers: int
    hidden: int
    heads: int                 # query heads
    kv_heads: int              # key/value heads (== heads for plain multi-head attention)
    ffn: int                   # intermediate size of the gated MLP
    vocab: int
    tied: bool = False         # input embedding shared with the output layer
    qkv_bias: bool = False     # Qwen-style bias on the q, k and v projections
    experts: int = 1           # >1: mixture of experts
    top_k: int = 1             # experts used per token

    @property
    def head_dim(self): return self.hidden // self.heads

def attention_params(c):
    hd = c.head_dim
    p = c.hidden * c.heads * hd + 2 * c.hidden * c.kv_heads * hd + c.heads * hd * c.hidden     # W_q, W_k and W_v, W_o
    if c.qkv_bias: p += c.heads * hd + 2 * c.kv_heads * hd
    return p

def param_count(c, active=False):
    mlp = 3 * c.hidden * c.ffn * (c.top_k if active else c.experts)                           # gate, up, down for each expert counted
    router = c.hidden * c.experts if c.experts > 1 else 0
    per_layer = attention_params(c) + mlp + router + 2 * c.hidden                             # + two RMSNorm vectors
    embed = c.vocab * c.hidden
    return c.layers * per_layer + embed + (0 if c.tied else embed) + c.hidden                 # + output layer + final norm

def kv_bytes_per_token(c, nbytes=2):
    return 2 * c.layers * c.kv_heads * c.head_dim * nbytes

# configs from each model's config.json; "files" is the weight size stated by the repository: sum of all tensors in 16-bit, bytes
# (metadata.total_size of model.safetensors.index.json, or the tensor sizes in the safetensors header for single-file models).
MODELS = [
    (Cfg("SmolLM2-135M",  30, 576, 9, 3, 1536, 49152, tied=True), 269_030_016),
    (Cfg("SmolLM2-360M",  32, 960, 15, 5, 2560, 49152, tied=True), 723_642_240),
    (Cfg("Qwen2.5-0.5B",  24, 896, 14, 2, 4864, 151936, tied=True, qkv_bias=True), 988_065_536),
    (Cfg("Llama-3.2-1B",  16, 2048, 32, 8, 8192, 128256, tied=True), 2_471_628_800),
    (Cfg("Llama-2-7B",    32, 4096, 32, 32, 11008, 32000), 13_476_839_424),
    (Cfg("Mistral-7B",    32, 4096, 32, 8, 14336, 32000), 14_483_464_192),
    (Cfg("Qwen2.5-7B",    28, 3584, 28, 4, 18944, 152064, qkv_bias=True), 15_231_233_024),
    (Cfg("Llama-3-8B",    32, 4096, 32, 8, 14336, 128256), 16_060_522_496),
    (Cfg("Llama-3-70B",   80, 8192, 64, 8, 28672, 128256), 141_107_412_992),
    (Cfg("Mixtral-8x7B",  32, 4096, 32, 8, 14336, 32000, experts=8, top_k=2), 93_405_585_408),
]

print("A. Parameters from the config against the repository's weight files (bytes / 2 = parameters)")
print(f"{'model':<14}{'formula':>16}{'files':>16}{'difference':>12}")
for c, file_bytes in MODELS:
    p, f = param_count(c), file_bytes // 2
    print(f"{c.name:<14}{p:>16,}{f:>16,}{p - f:>12,}")
q = MODELS[6][0]
print(f"  (Qwen2.5-7B without its bias terms would be {param_count(Cfg(**{**q.__dict__, 'qkv_bias': False})):,}: "
      f"{param_count(Cfg(**{**q.__dict__, 'qkv_bias': False})) - MODELS[6][1] // 2:,} short, "
      f"which is 28 layers x (3,584 + 512 + 512) = {28 * (3584 + 512 + 512):,})")
print(f"  (Llama-2-7B is 4,096 parameters = 8,192 bytes under the files: its index lists 32 'inv_freq' tensors; 32 x 64 values of 4 bytes = 8,192.)")

print("\nB. Memory at 16, 8 and 4 bits, the KV cache, and training states (GiB, 1 GiB = 2^30 bytes)")
print(f"{'model':<14}{'params':>9}{'16-bit':>9}{'8-bit':>8}{'4-bit':>8}{'KV B/tok':>10}{'if MHA':>9}{'4K x 1':>9}{'32K x 8':>10}{'train 16 B/p':>14}")
for c, _ in MODELS:
    p = param_count(c)
    mha = 2 * c.layers * c.heads * c.head_dim * 2
    print(f"{c.name:<14}{p / 1e9:>8.2f}B{p * 2 / GIB:>9.2f}{p / GIB:>8.2f}{p * 0.5 / GIB:>8.2f}{kv_bytes_per_token(c):>10,}{mha // kv_bytes_per_token(c):>8}x"
          f"{kv_bytes_per_token(c) * 4096 / GIB:>9.2f}{kv_bytes_per_token(c) * 32768 * 8 / GIB:>10.1f}{p * 16 / GIB:>14.1f}")

print("\nC. Mixture of experts: memory follows TOTAL parameters, speed follows ACTIVE parameters")
m = MODELS[-1][0]
tot, act = param_count(m), param_count(m, active=True)
print(f"  {m.name}: total {tot / 1e9:.2f}B ({tot * 2 / GIB:.1f} GiB in 16 bits), active per token (top-{m.top_k} of {m.experts}) {act / 1e9:.2f}B ({act * 2 / GIB:.1f} GiB)")

print("\nD. Sequences of 4,096 tokens that fit next to the weights (16-bit weights, 16-bit cache, weights x 1.2 as overhead)")
for label, cap in (("80 GiB card", 80 * GIB), ("6,086 MiB laptop GPU", 6086 * MIB)):
    row = []
    for c, _ in MODELS:
        free = cap - param_count(c) * 2 * 1.2
        row.append(f"{c.name} {max(0, int(free // (kv_bytes_per_token(c) * 4096)))}")
    print(f"  {label}: " + ", ".join(row))

print("\nE. A planning question: Mistral-7B, 10 users of 8,192 tokens each, 16-bit weights and cache, one 80 GiB card")
mi = MODELS[5][0]
w, kv = param_count(mi) * 2, kv_bytes_per_token(mi) * 8192 * 10
print(f"  weights {w / GIB:.2f} GiB + KV cache {kv / GIB:.2f} GiB + 20% of the weights as overhead {0.2 * w / GIB:.2f} GiB = {(1.2 * w + kv) / GIB:.2f} GiB")

print("\nF. LoRA: an adapter on a d_in x d_out matrix adds r x (d_in + d_out) parameters")
def lora_params(c, r, targets=("q", "k", "v", "o")):
    d, kv = c.hidden, c.kv_heads * c.head_dim
    dims = {"q": (d, d), "k": (d, kv), "v": (d, kv), "o": (d, d)}
    return c.layers * sum(r * sum(dims[t]) for t in targets)
s135 = MODELS[0][0]
for r in (8, 16):
    n = lora_params(s135, r)
    print(f"  {s135.name}, rank {r} on q, k, v, o: {n:,} adapter parameters = {100 * n / param_count(s135):.2f}% of the model; their 16 bytes each = {n * 16 / MIB:.1f} MiB")
```

**Output:**

```text
A. Parameters from the config against the repository's weight files (bytes / 2 = parameters)
model                  formula           files  difference
SmolLM2-135M       134,515,008     134,515,008           0
SmolLM2-360M       361,821,120     361,821,120           0
Qwen2.5-0.5B       494,032,768     494,032,768           0
Llama-3.2-1B     1,235,814,400   1,235,814,400           0
Llama-2-7B       6,738,415,616   6,738,419,712      -4,096
Mistral-7B       7,241,732,096   7,241,732,096           0
Qwen2.5-7B       7,615,616,512   7,615,616,512           0
Llama-3-8B       8,030,261,248   8,030,261,248           0
Llama-3-70B     70,553,706,496  70,553,706,496           0
Mixtral-8x7B    46,702,792,704  46,702,792,704           0
  (Qwen2.5-7B without its bias terms would be 7,615,487,488: -129,024 short, which is 28 layers x (3,584 + 512 + 512) = 129,024)
  (Llama-2-7B is 4,096 parameters = 8,192 bytes under the files: its index lists 32 'inv_freq' tensors; 32 x 64 values of 4 bytes = 8,192.)

B. Memory at 16, 8 and 4 bits, the KV cache, and training states (GiB, 1 GiB = 2^30 bytes)
model            params   16-bit   8-bit   4-bit  KV B/tok   if MHA   4K x 1   32K x 8  train 16 B/p
SmolLM2-135M      0.13B     0.25    0.13    0.06    23,040       3x     0.09       5.6           2.0
SmolLM2-360M      0.36B     0.67    0.34    0.17    40,960       3x     0.16      10.0           5.4
Qwen2.5-0.5B      0.49B     0.92    0.46    0.23    12,288       7x     0.05       3.0           7.4
Llama-3.2-1B      1.24B     2.30    1.15    0.58    32,768       4x     0.12       8.0          18.4
Llama-2-7B        6.74B    12.55    6.28    3.14   524,288       1x     2.00     128.0         100.4
Mistral-7B        7.24B    13.49    6.74    3.37   131,072       4x     0.50      32.0         107.9
Qwen2.5-7B        7.62B    14.19    7.09    3.55    57,344       7x     0.22      14.0         113.5
Llama-3-8B        8.03B    14.96    7.48    3.74   131,072       4x     0.50      32.0         119.7
Llama-3-70B      70.55B   131.42   65.71   32.85   327,680       8x     1.25      80.0        1051.3
Mixtral-8x7B     46.70B    86.99   43.50   21.75   131,072       4x     0.50      32.0         695.9

C. Mixture of experts: memory follows TOTAL parameters, speed follows ACTIVE parameters
  Mixtral-8x7B: total 46.70B (87.0 GiB in 16 bits), active per token (top-2 of 8) 12.88B (24.0 GiB)

D. Sequences of 4,096 tokens that fit next to the weights (16-bit weights, 16-bit cache, weights x 1.2 as overhead)
  80 GiB card: SmolLM2-135M 906, SmolLM2-360M 506, Qwen2.5-0.5B 1683, Llama-3.2-1B 617, Llama-2-7B 32, Mistral-7B 127, Qwen2.5-7B 287, Llama-3-8B 124, Llama-3-70B 0, Mixtral-8x7B 0
  6,086 MiB laptop GPU: SmolLM2-135M 64, SmolLM2-360M 32, Qwen2.5-0.5B 103, Llama-3.2-1B 25, Llama-2-7B 0, Mistral-7B 0, Qwen2.5-7B 0, Llama-3-8B 0, Llama-3-70B 0, Mixtral-8x7B 0

E. A planning question: Mistral-7B, 10 users of 8,192 tokens each, 16-bit weights and cache, one 80 GiB card
  weights 13.49 GiB + KV cache 10.00 GiB + 20% of the weights as overhead 2.70 GiB = 26.19 GiB

F. LoRA: an adapter on a d_in x d_out matrix adds r x (d_in + d_out) parameters
  SmolLM2-135M, rank 8 on q, k, v, o: 921,600 adapter parameters = 0.69% of the model; their 16 bytes each = 14.1 MiB
  SmolLM2-135M, rank 16 on q, k, v, o: 1,843,200 adapter parameters = 1.37% of the model; their 16 bytes each = 28.1 MiB
```

Read the sections in turn:

- **A: the formula matches every repository to the digit except one, and that one is explained.** Nine of ten models differ by 0. **Llama-2-7B is 4,096 parameters (8,192 bytes) smaller than its files**: the repository's index lists 32 `inv_freq` tensors, one per layer, which are rotary-position constants stored with the weights (32 tensors of 64 values at 4 bytes each is exactly 8,192 bytes, consistent with that), not parameters. **Qwen2.5-7B needs its attention biases**: without them the count is 129,024 short, which is 28 layers x (3,584 + 512 + 512), and with them it is exact. **Mixtral-8x7B** matches only when the MLP is counted once per expert (8) and a router matrix is added. **Tied embeddings** (the four small models) must not be counted twice.
- **B: the KV column is where the config pays off.** Llama-2-7B, with $g = 32$, needs 512 KiB per token: 128 GiB for eight 32K-token sequences. Mistral-7B and Llama-3-8B ($g = 8$) need 128 KiB (32 GiB for the same load), and Llama-3-70B, with 8 key/value heads against 64 query heads, needs 320 KiB where plain multi-head attention would need eight times as much. The "if MHA" column is that factor, $a / g$, read straight from the config.
- **C: Mixtral's memory follows its total parameters** (46.70B, 87.0 GiB in 16 bits) and its speed follows its active parameters (12.88B: two of eight experts per token). Every expert must be resident because routing picks different experts per token.
- **D: concurrency.** On an 80 GiB card Mistral-7B has room for 127 sequences of 4,096 tokens and Llama-2-7B only 32, because its cache is four times larger per token; the 70B model, at 131.4 GiB of 16-bit weights, has room for none. On this laptop's 6,086 MiB, only the four small models fit at all. Section 5 tests one of these predictions against a real out-of-memory boundary.
- **F: LoRA adds $r (d_{in} + d_{out})$ parameters per adapted matrix.** For rank 8 on the four attention projections of SmolLM2-135M that is 921,600 parameters (0.69% of the model), and rank 16 doubles it. Because the keys and values have only 192 output columns here (3 heads x 64), the adapters on $W_k$ and $W_v$ are smaller than on $W_q$.

---

## 5. Practical CLI Workflows: Check Every Formula Against Something Real

### Read a model's numbers without downloading it

Two small files tell you everything the formulas need: `config.json`, and either `model.safetensors.index.json` (sharded models) or the header of `model.safetensors` (single file, readable with two HTTP range requests). This command reads Mistral-7B's, with the standard library only:

```bash
python - <<'EOF'
import json, urllib.request

def get(repo, name):
    return json.load(urllib.request.urlopen(f"https://huggingface.co/{repo}/resolve/main/{name}"))

repo = "mistralai/Mistral-7B-v0.1"
cfg, index = get(repo, "config.json"), get(repo, "model.safetensors.index.json")
L, d, a = cfg["num_hidden_layers"], cfg["hidden_size"], cfg["num_attention_heads"]
g = cfg.get("num_key_value_heads", a)                 # absent means plain multi-head attention
dh = cfg.get("head_dim", d // a)                      # some models state it, some imply it
print(f"L={L} d={d} a={a} g={g} head_dim={dh} ffn={cfg['intermediate_size']} vocab={cfg['vocab_size']} tied={cfg.get('tie_word_embeddings')} window={cfg.get('sliding_window')}")
print(f"KV cache per token in 16 bits: 2 x {L} x {g} x {dh} x 2 = {2 * L * g * dh * 2:,} bytes ({2 * L * g * dh * 2 // 1024} KiB); if g were {a}: {2 * L * a * dh * 2 // 1024} KiB")
print(f"weight files: {index['metadata']['total_size']:,} bytes = {index['metadata']['total_size'] / 2**30:.2f} GiB = {index['metadata']['total_size'] // 2:,} bf16 parameters")
EOF
```

```text
L=32 d=4096 a=32 g=8 head_dim=128 ffn=14336 vocab=32000 tied=False window=4096
KV cache per token in 16 bits: 2 x 32 x 8 x 128 x 2 = 131,072 bytes (128 KiB); if g were 32: 512 KiB
weight files: 14,483,464,192 bytes = 13.49 GiB = 7,241,732,096 bf16 parameters
```

The same three lines of arithmetic as Section 3: $2 \times 32 \times 8 \times 128 \times 2 = 131{,}072$ bytes per token (and 512 KiB if $g$ were 32), and the weight files hold exactly twice 7,241,732,096 bytes. For models that ship as one file, the header gives exact parameter counts, which is where the small-model numbers in Section 4 came from:

```bash
python - <<'EOF'
import json, struct, urllib.request

def header(repo):
    url = f"https://huggingface.co/{repo}/resolve/main/model.safetensors"
    n = struct.unpack("<Q", urllib.request.urlopen(urllib.request.Request(url, headers={"Range": "bytes=0-7"})).read())[0]
    raw = urllib.request.urlopen(urllib.request.Request(url, headers={"Range": f"bytes=8-{7 + n}"})).read()
    h = json.loads(raw)
    h.pop("__metadata__", None)
    total = file_bytes = 0
    for name, t in h.items():
        count = 1
        for s in t["shape"]: count *= s
        total += count
        file_bytes += t["data_offsets"][1] - t["data_offsets"][0]
    dtypes = sorted({t["dtype"] for t in h.values()})
    return len(h), total, file_bytes, dtypes

for repo in ("HuggingFaceTB/SmolLM2-135M", "HuggingFaceTB/SmolLM2-360M", "Qwen/Qwen2.5-0.5B", "unsloth/Llama-3.2-1B", "TinyLlama/TinyLlama-1.1B-Chat-v1.0"):
    tensors, total, fb, dt = header(repo)
    print(f"{repo:<38} {tensors:>4} tensors, {total:>14,} parameters, {fb:>14,} bytes of tensor data, dtypes {dt}")
EOF
```

```text
HuggingFaceTB/SmolLM2-135M              272 tensors,    134,515,008 parameters,    269,030,016 bytes of tensor data, dtypes ['BF16']
HuggingFaceTB/SmolLM2-360M              290 tensors,    361,821,120 parameters,    723,642,240 bytes of tensor data, dtypes ['BF16']
Qwen/Qwen2.5-0.5B                       290 tensors,    494,032,768 parameters,    988,065,536 bytes of tensor data, dtypes ['BF16']
unsloth/Llama-3.2-1B                    146 tensors,  1,235,814,400 parameters,  2,471,628,800 bytes of tensor data, dtypes ['BF16']
TinyLlama/TinyLlama-1.1B-Chat-v1.0      201 tensors,  1,100,048,384 parameters,  2,200,096,768 bytes of tensor data, dtypes ['BF16']
```

Qwen2.5-0.5B's 494,032,768 parameters include attention biases and its tied embedding; the program in Section 4 reproduces both facts.

### Does the weight formula survive a real load?

SmolLM2-360M was loaded onto the GPU in three precisions and the memory held by tensors compared with parameters x bytes (it needs `torch` and `transformers`):

```python
import gc, torch, transformers
from transformers import AutoModelForCausalLM

MIB = 2**20
name = "HuggingFaceTB/SmolLM2-360M"
print(f"transformers {transformers.__version__}, torch {torch.__version__}, model {name}")
print(f"formula: 361,821,120 parameters (lesson table A); the repository's tensors total 723,642,240 bytes in bf16\n")
print(f"{'dtype':<10}{'parameters x bytes':>20}{'GPU memory after load':>24}{'difference':>12}   what the model holds besides parameters")
for label, dt, nbytes in (("bfloat16", torch.bfloat16, 2), ("float32", torch.float32, 4), ("float16", torch.float16, 2)):
    torch.cuda.empty_cache(); base = torch.cuda.memory_allocated()
    model = AutoModelForCausalLM.from_pretrained(name, dtype=dt).cuda()
    held = torch.cuda.memory_allocated() - base
    params = sum(p.numel() for p in model.parameters())
    buffers = sum(b.numel() * b.element_size() for b in model.buffers())
    print(f"{label:<10}{params * nbytes / MIB:>17,.1f} MiB{held / MIB:>21,.1f} MiB{(held - params * nbytes) / MIB:>9.1f} MiB   {buffers:,} bytes of buffers")
    del model; gc.collect(); torch.cuda.empty_cache()
```

```text
transformers 5.27.1, torch 2.14.1+cu130, model HuggingFaceTB/SmolLM2-360M
formula: 361,821,120 parameters (lesson table A); the repository's tensors total 723,642,240 bytes in bf16

dtype       parameters x bytes   GPU memory after load  difference   what the model holds besides parameters
bfloat16              690.1 MiB                704.1 MiB     14.0 MiB   256 bytes of buffers
float32             1,380.2 MiB              1,384.8 MiB      4.5 MiB   256 bytes of buffers
float16               690.1 MiB                704.1 MiB     14.0 MiB   256 bytes of buffers
```

The formula is within 14.0 MiB (2%) at 16 bits and 4.5 MiB at 32 bits. The model's buffers are only 256 bytes, and a scan of live GPU tensors found nothing beyond the parameters, so the small excess is not a missing term in the formula; I did not trace it.

### Does 16 bytes per parameter survive a real training step?

The next program runs one AdamW step of SmolLM2-135M in four setups and reports the memory held after the step, with the gradients not yet freed (weights + gradients + optimizer states):

```python
import gc, torch, transformers, peft
from transformers import AutoModelForCausalLM

MIB = 2**20
name = "HuggingFaceTB/SmolLM2-135M"
ids = torch.randint(0, 49152, (4, 256), device="cuda")
print(f"transformers {transformers.__version__}, peft {peft.__version__}, torch {torch.__version__}; {name}, one step of 4 x 256 tokens")

def run(label, dtype, autocast, lora=False):
    torch.cuda.empty_cache()
    model = AutoModelForCausalLM.from_pretrained(name, dtype=dtype).cuda()
    torch.nn.Module.train(model, True)
    if lora:
        model = peft.get_peft_model(model, peft.LoraConfig(r=8, lora_alpha=16, target_modules=["q_proj", "k_proj", "v_proj", "o_proj"]))
    total = sum(p.numel() for p in model.parameters())
    trainable = sum(p.numel() for p in model.parameters() if p.requires_grad)
    opt = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=1e-4)
    torch.cuda.synchronize(); torch.cuda.reset_peak_memory_stats()
    with torch.autocast("cuda", dtype=torch.bfloat16, enabled=autocast):
        loss = model(input_ids=ids, labels=ids).loss
    loss.backward(); del loss
    opt.step()
    held = torch.cuda.memory_allocated()                         # weights + gradients + optimizer states, activations already freed
    peak = torch.cuda.max_memory_allocated()
    print(f"{label:<36}{total:>14,}{trainable:>13,}{held / MIB:>14,.0f} MiB{held / total:>13.2f}{peak / MIB:>8,.0f} MiB")
    del model, opt; gc.collect(); torch.cuda.empty_cache()

print(f"{'setup':<36}{'parameters':>14}{'trainable':>13}{'held after step':>18}{'bytes/param':>13}{'peak':>12}")
run("float32 weights, AdamW", torch.float32, False)
run("float32 weights + bf16 autocast", torch.float32, True)
run("bfloat16 weights, AdamW", torch.bfloat16, False)
run("float32 + LoRA r=8 (q,k,v,o), AdamW", torch.float32, False, lora=True)
```

```text
transformers 5.27.1, peft 0.22.0, torch 2.14.1+cu130; HuggingFaceTB/SmolLM2-135M, one step of 4 x 256 tokens
setup                                   parameters    trainable   held after step  bytes/param        peak
float32 weights, AdamW                 134,515,008  134,515,008         2,195 MiB        17.11   2,712 MiB
float32 weights + bf16 autocast        134,515,008  134,515,008         2,169 MiB        16.91   2,684 MiB
bfloat16 weights, AdamW                134,515,008  134,515,008         1,130 MiB         8.81   1,639 MiB
float32 + LoRA r=8 (q,k,v,o), AdamW    135,436,608      921,600           598 MiB         4.63   2,099 MiB
```

- **Float32 weights with AdamW held 17.11 bytes per parameter**: 16 from the formula (weights 4, gradients 4, two moments 8), and about 1.1 more, 143 MiB of memory that I did not trace (the size of the shared 108 MiB embedding gradient is part of it).
- **bf16 autocast did not change it** (16.91): autocast keeps the float32 weights and the float32 optimizer states and only casts inside the forward pass. This is the reason the 16-byte rule holds for "mixed precision" in PyTorch's usual sense; the saving is in activations and time, not model states.
- **A model held in bf16 with AdamW held 8.81 bytes per parameter**: weights 2, gradients 2, moments 2 + 2 = 8. This is half, and it is a different recipe (pure bf16 training, no float32 master copy), with consequences for numerical stability that Lesson 07 covers.
- **LoRA at rank 8 trained 921,600 of 135,436,608 parameters** (the base is frozen) and held **598 MiB** after the step, against 2,195 MiB for the full fine-tune: about 4 times less, from the same float32 model. The peak (2,099 MiB) is dominated by the frozen model's activations, which backward still needs.

### Does the KV-cache formula survive a real out-of-memory boundary?

This test caps the process at 25% of the card (1,521 MiB, like a smaller GPU), loads SmolLM2-360M, predicts how many 2,048-token sequences can be prefilled at once in three ways, and then tries it. It needs `torch` and `transformers`.

```python
import gc, torch, transformers
from transformers import AutoModelForCausalLM

MIB = 2**20
FRACTION = 0.25
torch.cuda.set_per_process_memory_fraction(FRACTION)                       # this process may use 25% of the card, like a smaller GPU
cap = FRACTION * torch.cuda.get_device_properties(0).total_memory
name = "HuggingFaceTB/SmolLM2-360M"
model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.bfloat16).cuda().eval()
c = model.config
weights = torch.cuda.memory_allocated()
per_token = 2 * c.num_hidden_layers * c.num_key_value_heads * (c.hidden_size // c.num_attention_heads) * 2
S = 2048
per_seq = per_token * S
print(f"transformers {transformers.__version__}; memory cap {cap / MIB:,.0f} MiB; {name} weights {weights / MIB:,.0f} MiB; KV cache {per_seq / MIB:.0f} MiB per sequence of {S} tokens")
pred_plain = int((cap - weights) // per_seq)
pred_20 = int((cap - 1.2 * weights) // per_seq)
print(f"prediction, weights + cache only             : {pred_plain} sequences")
print(f"prediction, weights x 1.2 + cache (20% rule) : {pred_20} sequences")

def peak_one_sequence():
    gc.collect(); torch.cuda.empty_cache(); torch.cuda.reset_peak_memory_stats()
    ids = torch.randint(0, c.vocab_size, (1, S), device="cuda")
    with torch.no_grad():
        model(input_ids=ids, use_cache=True, logits_to_keep=1)
    torch.cuda.synchronize()
    return torch.cuda.max_memory_allocated() - weights

one = peak_one_sequence()
pred_measured = int((cap - weights) // one)
print(f"prediction, using the MEASURED peak of one sequence ({one / MIB:.1f} MiB, cache plus prefill buffers): {pred_measured} sequences")

def try_batch(B):
    gc.collect(); torch.cuda.empty_cache()
    ids = torch.randint(0, c.vocab_size, (B, S), device="cuda")
    try:
        with torch.no_grad():
            out = model(input_ids=ids, use_cache=True, logits_to_keep=1)
        ok = True
    except torch.OutOfMemoryError:
        ok = False
    torch.cuda.synchronize()
    return ok

results = {}
for B in range(1, 14):
    results[B] = try_batch(B)
    if not results[B]: break
best = max(b for b, ok in results.items() if ok)
print(f"measured: prefill of {best} x {S} tokens succeeded; {best + 1} x {S} raised OutOfMemoryError")
```

```text
transformers 5.27.1; memory cap 1,521 MiB; HuggingFaceTB/SmolLM2-360M weights 704 MiB; KV cache 80 MiB per sequence of 2048 tokens
prediction, weights + cache only             : 10 sequences
prediction, weights x 1.2 + cache (20% rule) : 8 sequences
prediction, using the MEASURED peak of one sequence (158.6 MiB, cache plus prefill buffers): 5 sequences
measured: prefill of 5 x 2048 tokens succeeded; 6 x 2048 raised OutOfMemoryError
```

The two textbook predictions (10 sequences from weights plus cache, 8 from the 20% rule of thumb) were **too high**: the real limit was 5. The reason is a term the formulas leave out: during the prefill the model also holds working buffers. One sequence's measured peak above the weights was 158.6 MiB, about twice its 80 MiB of cache, and using that figure the prediction is 5, exactly the measured limit. This is the lesson of the whole section in one number: the formulas tell you which terms exist and which dominate, but only a measured peak of one unit of work turns them into a capacity. (A server that prefills in chunks or admits fewer sequences at once would do better; a plain `generate` call does not.) Hugging Face's Accelerate documentation says to expect "up to an additional 20%" for inference beyond the loading memory; here the weights' overhead was 2% and the prefill transient was 100% of the cache. The rule depends on the workload.

### Does the activation formula survive a real forward pass?

The program measures the memory a forward pass leaves held for backward on SmolLM2-135M in bf16 (batch 2) with two attention implementations, and compares with the Korthikanti formula, the "fused attention" variant that drops the quadratic term, and the output end:

```python
import gc, torch, transformers
from transformers import AutoModelForCausalLM

MIB = 2**20
name = "HuggingFaceTB/SmolLM2-135M"
print(f"transformers {transformers.__version__}, torch {torch.__version__}; {name} in bfloat16, forward pass with the loss, batch 2")
print("measured = GPU memory held after the forward pass minus before it (what backward will consume)")
print("formula  = Korthikanti et al. (2022): per layer s*b*h*(34 + 5*a*s/h) bytes in 16 bits; 'flash' drops the 5*a*s/h term;")
print("           plus the output end: 2sbh (final norm input) + 2sbh (output projection input) + 4sbv (float32 logits for the loss)\n")
print(f"{'attention':<8}{'s':>6}{'measured':>12}{'formula':>12}{'ratio':>7}{'formula flash':>15}{'ratio':>7}")
for impl in ("eager", "sdpa"):
    model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.bfloat16, attn_implementation=impl).cuda()
    torch.nn.Module.train(model, True)
    c = model.config
    L, h, a, v, b = c.num_hidden_layers, c.hidden_size, c.num_attention_heads, c.vocab_size, 2
    for s in (256, 512):
        ids = torch.randint(0, v, (b, s), device="cuda")
        torch.cuda.synchronize(); before = torch.cuda.memory_allocated()
        loss = model(input_ids=ids, labels=ids).loss
        torch.cuda.synchronize(); measured = torch.cuda.memory_allocated() - before
        out_end = 4 * s * b * h + 4 * s * b * v
        full = L * s * b * h * (34 + 5 * a * s / h) + out_end
        flash = L * s * b * h * 34 + out_end
        print(f"{impl:<8}{s:>6}{measured / MIB:>9,.0f} MiB{full / MIB:>9,.0f} MiB{measured / full:>7.2f}{flash / MIB:>12,.0f} MiB{measured / flash:>7.2f}")
        del loss, ids; model.zero_grad(set_to_none=True); gc.collect(); torch.cuda.empty_cache()
    del model; gc.collect(); torch.cuda.empty_cache()
```

```text
transformers 5.27.1, torch 2.14.1+cu130; HuggingFaceTB/SmolLM2-135M in bfloat16, forward pass with the loss, batch 2
measured = GPU memory held after the forward pass minus before it (what backward will consume)
formula  = Korthikanti et al. (2022): per layer s*b*h*(34 + 5*a*s/h) bytes in 16 bits; 'flash' drops the 5*a*s/h term;
           plus the output end: 2sbh (final norm input) + 2sbh (output projection input) + 4sbv (float32 logits for the loss)

attention     s    measured     formula  ratio  formula flash  ratio
eager      256      748 MiB      553 MiB   1.35         384 MiB   1.95
eager      512    1,801 MiB    1,443 MiB   1.25         768 MiB   2.35
sdpa       256      469 MiB      553 MiB   0.85         384 MiB   1.22
sdpa       512      935 MiB    1,443 MiB   0.65         768 MiB   1.22
```

With plain ("eager") attention the measurement was 1.35 and 1.25 times the full formula, and it grew faster than linearly with $s$ (748 to 1,801 MiB when $s$ doubled, 2.4x), the quadratic score term at work. With the fused PyTorch kernel ("sdpa") it grew exactly in proportion to $s$ (469 to 935 MiB, 2.0x) and sat at **1.22 times the formula's linear part at both lengths**. So the formula's *shape* is right (quadratic or linear in $s$ depending on the kernel) and its constant is 20 to 35% off for this model, which is a Llama-style block (gated MLP, no dropout, grouped-query attention) rather than the GPT-style block the formula was derived for. The paper's own scope is GPT-style models in 16 bits: use it for the scaling and the order of magnitude, then measure.

### A ready-made estimator against the files

Hugging Face's Accelerate ships `accelerate estimate-memory`. It reads only the config, builds the model on the `meta` device (no weights), and prints sizes. For Llama 3 8B it printed:

```bash
accelerate estimate-memory NousResearch/Meta-Llama-3-8B --dtypes float32 float16 int8 int4
```

```text
[transformers] `torch_dtype` is deprecated! Use `dtype` instead!
Loading pretrained config for `NousResearch/Meta-Llama-3-8B` from `transformers`...
┌──────────────────────────────────────────────────────┐
│Memory Usage for loading `NousResearch/Meta-Llama-3-8B`│
├───────┬─────────────┬──────────┬─────────────────────┤
│ dtype │Largest Layer│Total Size│ Training using Adam │
├───────┼─────────────┼──────────┼─────────────────────┤
│float32│   1.96 GB   │ 27.96 GB │      111.83 GB      │
│float16│  1002.0 MB  │ 13.98 GB │       55.92 GB      │
│  int8 │   501.0 MB  │ 6.99 GB  │         N/A         │
│  int4 │   250.5 MB  │ 3.49 GB  │         N/A         │
└───────┴─────────────┴──────────┴─────────────────────┘
```

Its float16 total, 13.98 GB, is about 1 GiB below the files' 14.96 GiB, and its float32 total of 27.96 GB (twice the float16 figure) works out to 7.5 billion parameters, not 8.03 billion. The "Training using Adam" column is four times the float32 total, 111.83, matching the 16-byte rule. The shortfall is traced here:

```python
from accelerate.commands.estimate import create_empty_model
from transformers import AutoConfig, AutoModelForCausalLM
from accelerate import init_empty_weights

repo = "NousResearch/Meta-Llama-3-8B"
bare = create_empty_model(repo, library_name="transformers")          # what `accelerate estimate-memory` measures
with init_empty_weights():
    full = AutoModelForCausalLM.from_config(AutoConfig.from_pretrained(repo))
n_bare, n_full = (sum(p.numel() for p in m.parameters()) for m in (bare, full))
print(f"estimator builds a {type(bare).__name__}: {n_bare:,} parameters; the real model is a {type(full).__name__}: {n_full:,}")
print(f"missing from the estimate: {n_full - n_bare:,} = vocab x hidden = {full.config.vocab_size:,} x {full.config.hidden_size:,} = {full.config.vocab_size * full.config.hidden_size:,}")
print(f"in 16 bits that is {(n_full - n_bare) * 2 / 2**30:.2f} GiB; the estimator printed 13.98 GB for float16, the files hold {16_060_522_496 / 2**30:.2f} GiB")
```

```text
estimator builds a LlamaModel: 7,504,924,672 parameters; the real model is a LlamaForCausalLM: 8,030,261,248
missing from the estimate: 525,336,576 = vocab x hidden = 128,256 x 4,096 = 525,336,576
in 16 bits that is 0.98 GiB; the estimator printed 13.98 GB for float16, the files hold 14.96 GiB
```

**The estimator measured a `LlamaModel`, the transformer body, which has no output layer.** The 525,336,576 missing parameters are exactly the untied output matrix of $128{,}256 \times 4{,}096$. The tool's documentation says its estimate "is accurate within a few %" and that it covers loading, not inference; here it is 6.5% low for an untied-head model. For a model with tied embeddings the omission would not matter. Check an estimator on one model whose files you can read before you trust it on one whose files you cannot.

---

## Going deeper: where the estimate is wrong

**What the calculator does not model.** The CUDA context and kernel workspaces (folded into a flat allowance), allocator fragmentation, the peak prefill buffers on long prompts (the 158.6 MiB against 80 MiB above), speculative-decoding draft models, serving engines that pre-allocate a fixed pool, and **sliding-window attention**: Mistral-7B-v0.1's config has `sliding_window: 4096`, and an implementation with a rolling-buffer cache holds at most that many tokens per sequence, so the 32K rows of the table are upper bounds for it. Mixture-of-experts models need memory for the *total* parameters (Section 4, C).

**Why GQA matters for serving, from the numbers.** The 8-to-1 ratio of query to key/value heads in Llama-3-70B takes the per-token cache from 2,560 KiB (as it would be with $g = 64$) to 320 KiB, so one 80 GiB-class cache holds eight times as many tokens. That is also less data to read per generated token (Lesson 03), which is why MQA and GQA were proposed for decoder inference at all: the GQA paper's introduction names "the memory bandwidth overhead from loading decoder weights and all attention keys and values at every decoding step".

**Quantised weights are not exactly $P/2$ bytes.** A real 4-bit format stores scales (and sometimes zero points) per group, so the file is larger than $P \times 0.5$; take the actual file size when you can. The calculator's 4-bit column is a lower bound.

**The 16 bytes assume Adam and a float32 master copy.** Section 5 measured 8.81 bytes per parameter for pure bf16 training and plain SGD without momentum would need only the weights and gradients, 4 + 4 = 8 bytes in float32; an optimizer with factored statistics (Lesson 04 measured Adafactor adding almost nothing) is smaller still. The ZeRO paper's example is the 1.5B-parameter GPT-2: 3 GB of 16-bit weights but at least 24 GB of model states, which is the same 8x as the Mistral example above.

**Checkpointing's cost.** Recomputing the forward pass during backward is the "double the forward pass computational cost" of the Chen et al. algorithm; Lesson 04 measured about 58% more time for 32% less peak at batch 4 on the 135M model.

**What this lesson did not measure.** Models above 1.5B parameters were not run (the 6 GB card cannot hold them), the `inv_freq` and the 14 MiB load excess were not traced, quantised formats were not loaded, and the sliding-window cache was not tested. Everything about the large models rests on formulas that matched their published file sizes exactly, which is strong evidence for the weights and none for the activations.

---

## Hands-on lab: Size Any Model From Its Model Card

**Goal.** By the end you will have counted a model's parameters from its config and matched its files, computed its KV cache and a concurrency limit, and checked at least one prediction against a counter.

**Setup.** Step 1 and 2 need only the standard library and network access. Steps 3 and 4 need `torch` (CUDA), `transformers` and the small model files. This lesson used `torch 2.14.1+cu130`, `transformers 5.27.1`, `peft 0.22.0`.

### Step 1: A config to a parameter count

Pick a model on the Hub that ships `model.safetensors.index.json` (or a single `model.safetensors`). Fetch its `config.json`, evaluate the formula in Section 2 (decide for yourself about tied embeddings, biases and experts from the config) and compare with the repository's files, using Section 5's commands. Explain any difference.

### Step 2: KV cache and concurrency

For the same model compute the KV bytes per token and the number of 4,096-token sequences that fit next to the 16-bit weights on a 24 GiB card, with the 20% rule and without it.

### Step 3: Measure one unit of work

Using `l05_fit.py` as a template, measure the peak memory of one sequence of your model (or of SmolLM2-360M) and predict, from it, how many sequences fit under a cap; then find the real limit by trying batch sizes.

### Step 4: Training states

Run `l05_bytes.py` and compare each row's bytes per parameter with the formula for that setup.

### Change one thing and predict

In Section 4, F, change the LoRA rank from 8 to 16 and also add the MLP projections `gate`, `up` and `down` to the target list for SmolLM2-135M ($d = 576$, $f = 1{,}536$, 30 layers). **Before you run it**, predict the adapter parameter count.

<details>
<summary>Answer</summary>

Attention at rank 16 is 1,843,200 parameters (peft printed 921,600 trainable parameters for rank 8 and 1,843,200 for rank 16, matching the formula). Each MLP projection is a $576 \times 1536$ or $1536 \times 576$ matrix, adding $16 \times (576 + 1536) = 33{,}792$ parameters per projection per layer, so the three projections add $3 \times 33{,}792 \times 30 = 3{,}041{,}280$. The total is $1{,}843{,}200 + 3{,}041{,}280 = 4{,}884{,}480$ parameters, 3.63% of the model. I did not run peft with the MLP targets; the attention half of the number was checked against peft and the MLP half is the same formula applied to the shapes in the model's `config.json`.
</details>

### Stretch

Take a mixture-of-experts model you can read the config of. Compute its total and active parameters, the 16-bit weight memory, and the smallest number of 80 GiB cards that hold the weights alone. Then say which of those three numbers a latency estimate should use, and which a purchase should use. No solution is given.

### What you should have noticed

The weight formula was exact (ten models, nine differences of 0, one explained down to the byte) and the KV formula was exact against the real cache. The two numbers that were *not* simply formulas were the ones that depend on the work: activations (right in shape, 20 to 35% off in size for a different block design) and prefill buffers (which made the real capacity half of the "obvious" one). And a published tool printed a number 6.5% low because of what it chose to build.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: Can one 80 GiB GPU serve a 70B model to ten users with 8K contexts?</b></summary>

**Scenario.** Llama-3-70B: $L = 80$, $g = 8$, $d_h = 128$, 70,553,706,496 parameters.

**Answer.** Not in 16 bits: the weights are 131.42 GiB. In 4 bits they are about 32.9 GiB. The cache is $2 \times 80 \times 8 \times 128 \times 2 = 327{,}680$ bytes (320 KiB) per token, so $10 \times 8192$ tokens need 25.0 GiB. The total is about 58 GiB before overhead and before prefill buffers, which Section 5 showed can double the per-sequence cost; it is plausible but tight, and one that forgets $g = 8$ and uses 64 would compute an 8x larger cache and wrongly reject it. **Check to run:** the calculator with `weights x 0.5`, then a measured peak of one 8K sequence.
</details>

<details>
<summary><b>Checkpoint 2: A team plans to serve Mixtral-8x7B on one 48 GB card because only 12.9B parameters are active per token. Will it load?</b></summary>

**Scenario.** They sized the memory from the active parameters.

**Answer.** No. Every expert must be resident because routing chooses different experts for different tokens and batch members: the weights are 46.70B parameters, 87.0 GiB in 16 bits, so it needs 4-bit weights (about 21.8 GiB) or at least two 80 GiB cards. Active parameters (12.88B in the program's count) set the *arithmetic per token*, total parameters set the *memory*. **Check to run:** the calculator's section C with the model's config.
</details>

<details>
<summary><b>Checkpoint 3: Your count for a 1B-class model is 1.50B parameters but the file header says 1.24B. What explains it?</b></summary>

**Scenario.** A colleague counts Llama-3.2-1B ($d = 2048$, $V = 128{,}256$) and gets 1.50B parameters, while the safetensors header says 1,235,814,400.

**Answer.** `tie_word_embeddings` is true, so the output layer reuses the embedding matrix: $128{,}256 \times 2048 = 262{,}668{,}288$ parameters are counted once, not twice. The program's count with the tie is 1,235,814,400 (matching the file header), and without it 1,498,482,688. The files hold 2,471,628,800 bytes, which is twice 1,235,814,400. A second trap when comparing tools is units: GB against GiB differ by 7.4%. **Check to run:** `config.json`'s `tie_word_embeddings`, then the safetensors header (Section 5).
</details>

---

## Key takeaways

- **How do you count parameters from a config?** $P = L(2 d a d_h + 2 d g d_h + 3 d f + 2d) + 2Vd + d$, adjusted for tied embeddings, biases and experts; it matched the repository files exactly for nine of ten models and to within 4,096 parameters (the stored `inv_freq` constants) for the tenth.
- **What is the KV-cache formula?** $2 L g d_h$ bytes-times-width per token, times tokens and sequences; Mistral-7B's is 131,072 bytes per token and the formula matched the real cache of a small model digit for digit.
- **What does grouped-query attention change?** It divides the cache by $a/g$: 4x for Mistral-7B and Llama-3-8B, 8x for Llama-3-70B; it does not change the query heads or the arithmetic.
- **Where does 16 bytes per parameter come from?** 2 (weights) + 2 (gradients) + 4 (master copy) + 4 + 4 (Adam moments); a real step held 17.11 bytes per parameter in float32 and 16.91 with bf16 autocast, 8.81 in pure bf16.
- **Why is LoRA cheap?** Only the adapter pays 16 bytes: 921,600 trainable parameters held 598 MiB after a step against 2,195 MiB for full fine-tuning.
- **Why is the memory of a mixture-of-experts model its total parameters?** All experts must be resident: Mixtral-8x7B is 46.70B parameters (87.0 GiB in 16 bits) with 12.88B active.
- **Why was the capacity prediction wrong?** Weights plus cache predicted 10 sequences and the 20% rule 8, but the prefill buffers doubled the cost per sequence, and the measured peak of one sequence predicted the real limit, 5.
- **Can you trust a ready-made estimator?** Check one: `accelerate estimate-memory` printed 13.98 GB for Llama 3 8B in float16 against 14.96 GiB in the files, because it measured the body without the 525,336,576-parameter output layer.

## Glossary: terms in one line

- **config.json**: the file that lists a model's layers, widths, heads, vocabulary and tying.
- **safetensors header**: the JSON at the start of a weights file that lists every tensor's shape and size.
- **GQA / MQA**: grouped-query and multi-query attention: fewer key/value heads than query heads, shrinking the KV cache by $a/g$.
- **tied embeddings**: the output layer reusing the input embedding matrix, so it is counted once.
- **16 bytes per parameter**: 2 + 2 + 4 + 4 + 4 for mixed-precision Adam model states.
- **LoRA**: training small low-rank adapters on a frozen model; each adapted matrix adds $r(d_{in} + d_{out})$ parameters.
- **active vs total parameters**: parameters used per token versus parameters stored, which differ in mixture-of-experts models.
- **meta device**: a PyTorch device that builds a model's structure with no data, used by estimators.

---

## Further Reading & Sources

- [ZeRO: Memory Optimizations Toward Training Trillion Parameter Models (Rajbhandari et al., 2019)](https://arxiv.org/abs/1910.02054) (read 2026-12-24) - the $2\Psi + 2\Psi + K\Psi$ accounting with $K = 12$ and the 1.5B GPT-2 example (3 GB against at least 24 GB).
- [Reducing Activation Recomputation in Large Transformer Models (Korthikanti et al., 2022)](https://arxiv.org/abs/2205.05198) (read 2026-12-24) - $sbh(34 + 5as/h)$ per layer and the output-layer terms.
- [Training Deep Nets with Sublinear Memory Cost (Chen et al., 2016)](https://arxiv.org/abs/1604.06174) (read 2026-12-24) - activation checkpointing: $O(\sqrt{n})$ memory for "only double the forward pass computational cost".
- [GQA: Training Generalized Multi-Query Transformer Models from Multi-Head Checkpoints (Ainslie et al., 2023)](https://arxiv.org/abs/2305.13245) (read 2026-12-24) - grouped-query attention and its quality and speed trade-off.
- [Fast Transformer Decoding: One Write-Head is All You Need (Shazeer, 2019)](https://arxiv.org/abs/1911.02150) (read 2026-12-24) - multi-query attention and why incremental decoding is limited by loading keys and values.
- [Efficient Memory Management for Large Language Model Serving with PagedAttention (Kwon et al., 2023)](https://arxiv.org/abs/2309.06180) (read 2026-12-24) - the weights and KV-cache split of serving memory.
- [Hugging Face Accelerate: Model memory estimator](https://huggingface.co/docs/accelerate/usage_guides/model_size_estimator) (read 2026-12-24) - the estimator tested above and its "up to 20%" inference note.
- Model repositories read on 2026-12-24 for `config.json`, `model.safetensors.index.json` or safetensors headers: [NousResearch/Meta-Llama-3-8B](https://huggingface.co/NousResearch/Meta-Llama-3-8B), [NousResearch/Meta-Llama-3-70B](https://huggingface.co/NousResearch/Meta-Llama-3-70B), [NousResearch/Llama-2-7b-hf](https://huggingface.co/NousResearch/Llama-2-7b-hf), [mistralai/Mistral-7B-v0.1](https://huggingface.co/mistralai/Mistral-7B-v0.1), [mistralai/Mixtral-8x7B-v0.1](https://huggingface.co/mistralai/Mixtral-8x7B-v0.1), [Qwen/Qwen2.5-7B](https://huggingface.co/Qwen/Qwen2.5-7B), [Qwen/Qwen2.5-0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B), [unsloth/Llama-3.2-1B](https://huggingface.co/unsloth/Llama-3.2-1B), [HuggingFaceTB/SmolLM2-135M](https://huggingface.co/HuggingFaceTB/SmolLM2-135M), [HuggingFaceTB/SmolLM2-360M](https://huggingface.co/HuggingFaceTB/SmolLM2-360M).

---

## Next

Continue to **[06-numeric-formats-fp32-fp16-bf16](../06-numeric-formats-fp32-fp16-bf16/README.md)** to open up "bytes per parameter": what the bits of FP32, FP16 and BF16 mean, and what each format can and cannot represent.
