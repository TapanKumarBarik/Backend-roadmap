# Module 12: LoRA: Low-Rank Adaptation

> **Difficulty**: Intermediate | **Estimated Time**: 70m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of LoRA:**
> **Freeze the big matrix and train a small detour beside it.** For a frozen weight `W0` (d_out x d_in), LoRA learns two thin matrices, `B` (d_out x r) and `A` (r x d_in), and computes `W0 x + (alpha / r) B A x`. `B` starts at zero, so training starts from the pretrained model exactly. You keep one copy of the base model and ship a few megabytes per task. Three details decide whether it works in practice: which matrices you adapt, the `alpha / r` scale you train and serve with, and whether you merge the adapter in a precision that can hold it.

**The question this lesson answers:** after pretraining and supervised fine-tuning (Modules 05 to 11), how can you change the behaviour of a model whose full training state does not fit in memory, by training far fewer numbers than the model has? You should leave able to compute the size of a LoRA adapter from a model's config, to say what the rank, `alpha` and `target_modules` do, to explain why `B` starts at zero, to merge an adapter and check the result, and to estimate the training memory of full fine-tuning against LoRA with the assumptions written down.

---

## Workshop · The duplicate charge

Maya paid twice. The classifier sends her to returns. Can we change that behavior while keeping the original six weights untouched?

Treat the adapter like a short correction slip attached to a reference book. One factor detects a pattern, the other says how the output should change. The reference stays intact.

| Exercise | Related chapter | What to test |
| --- | --- | --- |
| Ticket | 00:04:05 | Why add before softmax? |
| Pencil step | 00:22:40 | Why does the input factor initially stay still? |
| Train LoRA | 00:24:52 | Set both arrays to zero. Why is the curve flat? |

**Try it.** Compare step zero with step ten. Now initialize both adapter factors to zero. Explain the flat curve using the first gradient of each factor.

The [illustrated guide](/notes/genai/lora.pdf) includes the calculations, a paper walkthrough and interview questions. Extract the [offline workshop](/downloads/genai/lora-workshop.zip), open `index.html` for the exercises and run `python workshop.py` for the reference example. Run python workshop.py --dead to reproduce the stalled run. The optional GPU recipe has separate dependencies and model requirements. The CPU example uses synthetic features.

## 1. Visual Mental Models: One Frozen Matrix, One Small Detour

**Step 1: the forward pass of one adapted layer**

```mermaid
flowchart TD
    X["Input x"] --> W["Frozen W0<br/>d_out x d_in"]
    X --> A["Trainable A<br/>r x d_in"]
    A --> B["Trainable B<br/>d_out x r, starts at 0"]
    W --> S["Add"]
    B -- scaled by alpha over r --> S
    S --> Y["Output h"]
```

**Step 2: where the adapters sit in one decoder block**

```mermaid
flowchart TD
    I["Block input"] --> AT["Attention<br/>q, k, v, o projections"]
    AT --> M["MLP<br/>gate, up, down projections"]
    M --> O["Block output"]
    AT -. "original paper: q and v only" .-> P1["2 adapters per block"]
    M -. "QLoRA paper: all 7 linear layers" .-> P2["7 adapters per block"]
```

**Step 3: from training to serving**

```mermaid
flowchart TD
    T["Train A and B<br/>base stays frozen"] --> F["Adapter file<br/>megabytes"]
    F --> U{"How will you serve it?"}
    U -- one task --> G["merge_and_unload<br/>W = W0 + scale x B A"]
    U -- many tasks --> H["Keep adapters separate<br/>swap per request"]
```

A linear layer computes `h = W0 x`. Full fine-tuning would change `W0` into `W0 + dW`, where `dW` has as many numbers as `W0`. The LoRA paper (Hu et al., 2021) constrains the change to a product of two thin matrices, `dW = B A`, with `r` much smaller than both dimensions. The forward pass becomes equation 3 of the paper, `h = W0 x + B A x`, and the paper then scales the second term by `alpha / r`, "where alpha is a constant in r". Section 4.1 also gives the starting point: "a random Gaussian initialization for A and zero for B, so the update is zero at the beginning of training". The Hugging Face `peft` library documents that its default differs slightly in the choice of distribution for `A` (Kaiming-uniform) and keeps `B` at zero, so "without further training, the LoRA adapter will be a no-op".

Two consequences follow, and the rest of the lesson measures them. First, only `A` and `B` need gradients and optimizer state, so the memory that scales with the number of trainable parameters shrinks by orders of magnitude. The frozen weights still have to sit in memory, which is why Module 13 goes after them next. Second, after training, `W0 + (alpha / r) B A` is one ordinary matrix, so an adapter can be folded into the base model and served with no extra layers at all. The paper states that this means "no additional inference latency" compared to a fully fine-tuned model, and it names the cost: if you absorb the adapter, you cannot batch requests that use different adapters in one forward pass.

---

## 2. Reference: Sizes, Choices and What the Papers Say

| Choice | What it controls | Value to start from | Source |
| :--- | :--- | :--- | :--- |
| **rank `r`** | Size of the adapter: `r x (d_in + d_out)` numbers per adapted matrix | 8 to 16 | LoRA paper Table 6: results nearly flat from r=1 to r=64 on its tasks |
| **`lora_alpha`** | Scale of the update: `alpha / r` | 2 x r is common; `peft` default `lora_alpha=8` | `peft` docs; paper Section 4.1 |
| **`target_modules`** | Which matrices get an adapter | all linear layers | QLoRA paper: adapting all linear layers was needed to match 16-bit full fine-tuning; paper LoRA used q and v |
| **`lora_dropout`** | Dropout on the adapter input | 0.0 to 0.05 | QLoRA paper Appendix: 0.05 helped 7B and 13B, not 33B and 65B |
| **`fan_in_fan_out`** | Transposed storage of the weight | `True` only for GPT-2's `Conv1D` | `peft` docs |
| **`use_rslora`** | Scale by `alpha / sqrt(r)` instead of `alpha / r` | `False` | `peft` docs |

| Quantity | Value | How it is known |
| :--- | :--- | :--- |
| Adapter size for one matrix | `r x (d_in + d_out)` | one `A` (r x d_in) plus one `B` (d_out x r) |
| Break-even rank for a square layer | `r = d / 2` | `r x 2d = d x d`; above it an adapter has more numbers than the layer |
| GPT-3 175B, r=4, adapt W_q and W_v | 18,874,368 trainable | computed in Section 4; the paper says "18M" |
| GPT-3 175B adapter file | about 35 MB (paper) | the paper: checkpoint "from 350GB to 35MB" |
| Qwen2.5-0.5B, all linear, r=8 | 4,399,104 trainable | computed in Section 4 and printed by `peft` in Section 5 |
| Training memory, 175B model | 1.2 TB down to 350 GB | paper, Section 4.2 |

---

## 3. Worked Example: How Big Is the Adapter, and What Does It Save?

> [!NOTE]
> **A constructed scenario, not a real incident.** The team, the task and the budget are invented. Every number below comes from a model config or a paper I opened, or from a program in this lesson that I ran.

**Setup (assumptions).** A team wants to adapt an 8-billion-parameter Llama-3-style model to their own data. They own one GPU with 24 GB of memory and want to know three things before writing any training code: how many numbers the adapter has, how much memory training needs with and without LoRA, and how large the file they will store per task is.

**Step 1: the shapes.** The `config.json` of `Meta-Llama-3-8B` (the NousResearch mirror in the local Hugging Face cache) gives `hidden_size` 4096, `intermediate_size` 14336, 32 layers, 32 attention heads, 8 key/value heads and a vocabulary of 128,256. The head size is 4096 / 32 = 128, so the key and value projections map 4096 to 8 x 128 = 1024. One block therefore adapts these matrices:

| Matrix | d_in | d_out | Adapter numbers at r=16 |
| :--- | ---: | ---: | ---: |
| q_proj | 4096 | 4096 | 131,072 |
| k_proj | 4096 | 1024 | 81,920 |
| v_proj | 4096 | 1024 | 81,920 |
| o_proj | 4096 | 4096 | 131,072 |
| gate_proj | 4096 | 14336 | 294,912 |
| up_proj | 4096 | 14336 | 294,912 |
| down_proj | 14336 | 4096 | 294,912 |
| **one block** | | | **1,310,720** |

Times 32 layers that is 41,943,040 numbers, which is 0.52% of the 8,030,261,248 parameters the config implies. Stored as 16-bit numbers the file is about 84 MB. Adapting only `q_proj` and `v_proj` at the same rank would be (131,072 + 81,920) x 32 = 6,815,744 numbers, about 0.08% of the model.

**Step 2: the memory.** With the accounting assumptions in Section 4 (16-bit weights, 16-bit gradients, a 32-bit master copy and two 32-bit Adam moments for full fine-tuning; a frozen 16-bit base and 32-bit adapter state for LoRA), full fine-tuning needs 128.5 GB of weight, gradient and optimizer memory and LoRA needs 16.7 GB, of which 16.1 GB is the frozen base. Neither number includes activations. The team's 24 GB card is far from enough for the first and enough, with room for activations, for the second. The ratio of 7.7 is not a law: it comes from the 16 bytes per parameter assumption, and it moves if you train in a different precision or an 8-bit optimizer.

<!-- play: genai-lora-size -->

**Step 3: what they learn.** The decision is not "LoRA is smaller". It is that the adapter is 0.5% of the model while the frozen base is 96% of the memory they will use, so the next saving has to come from the base weights (Module 13), and that the adapter is a file small enough to keep one per task. The next section reproduces each number with code you can run in the browser.

---

## 4. Runnable Python Example: Counting, a Tiny LoRA, and Memory

Three standard-library programs (Run button). The first computes adapter sizes from shapes and checks the paper's GPT-3 figures. The second trains LoRA on a single 6 x 6 layer in plain Python so every claim about initialization, rank and merging is something you can see. The third does the memory arithmetic with its assumptions as arguments.

### Python (`lora_counts.py`)

```python
# lora_counts.py - how many numbers does a LoRA adapter hold? Pure arithmetic from model shapes.
# Shapes are copied from config.json files (Qwen2.5-0.5B, Meta-Llama-3-8B) and the LoRA paper (GPT-3 175B).

def linears(c):
    """(name, d_in, d_out) of every weight matrix one decoder block adapts, for a Llama/Qwen-style block."""
    d, kv = c["hidden"], c["kv_heads"] * (c["hidden"] // c["heads"])
    f = c["ffn"]
    return {"q_proj": (d, d), "k_proj": (d, kv), "v_proj": (d, kv), "o_proj": (d, d),
            "gate_proj": (d, f), "up_proj": (d, f), "down_proj": (f, d)}

MODELS = {
    "Qwen2.5-0.5B": dict(hidden=896,  heads=14, kv_heads=2, ffn=4864,  layers=24),
    "Llama-3-8B":   dict(hidden=4096, heads=32, kv_heads=8, ffn=14336, layers=32),
}

def adapter_params(cfg, targets, r):
    shapes = linears(cfg)
    return cfg["layers"] * sum(r * (shapes[t][0] + shapes[t][1]) for t in targets)

def base_block_params(cfg):
    return sum(i * o for i, o in linears(cfg).values())      # the seven matrices, no biases, norms or embeddings

SETS = {"q,v": ["q_proj", "v_proj"],
        "attention (q,k,v,o)": ["q_proj", "k_proj", "v_proj", "o_proj"],
        "all linear (7)": list(linears(MODELS["Qwen2.5-0.5B"]))}

for name, cfg in MODELS.items():
    frozen = cfg["layers"] * base_block_params(cfg)
    print(f"{name}: {frozen:,} parameters in the 7 block matrices x {cfg['layers']} layers")
    for label, targets in SETS.items():
        for r in (8, 64):
            n = adapter_params(cfg, targets, r)
            print(f"  {label:<20} r={r:<3} adapter = {n:>12,}  = {100 * n / frozen:5.2f}% of those matrices")

# The LoRA paper's GPT-3 175B numbers: 96 layers, d_model 12,288, adapt W_q and W_v (two d x d matrices per layer)
for r in (1, 4, 8):
    n = 96 * 2 * r * (12288 + 12288)
    print(f"GPT-3 175B, r={r}: {n:,} trainable ({n / 1e6:.1f}M); stored in 16 bits = {2 * n / 1e6:.1f} MB")
```

**Output:**

```text
Qwen2.5-0.5B: 357,826,560 parameters in the 7 block matrices x 24 layers
  q,v                  r=8   adapter =      540,672  = 0.15% of those matrices
  q,v                  r=64  adapter =    4,325,376  = 1.21% of those matrices
  attention (q,k,v,o)  r=8   adapter =    1,081,344  = 0.30% of those matrices
  attention (q,k,v,o)  r=64  adapter =    8,650,752  = 2.42% of those matrices
  all linear (7)       r=8   adapter =    4,399,104  = 1.23% of those matrices
  all linear (7)       r=64  adapter =   35,192,832  = 9.84% of those matrices
Llama-3-8B: 6,979,321,856 parameters in the 7 block matrices x 32 layers
  q,v                  r=8   adapter =    3,407,872  = 0.05% of those matrices
  q,v                  r=64  adapter =   27,262,976  = 0.39% of those matrices
  attention (q,k,v,o)  r=8   adapter =    6,815,744  = 0.10% of those matrices
  attention (q,k,v,o)  r=64  adapter =   54,525,952  = 0.78% of those matrices
  all linear (7)       r=8   adapter =   20,971,520  = 0.30% of those matrices
  all linear (7)       r=64  adapter =  167,772,160  = 2.40% of those matrices
GPT-3 175B, r=1: 4,718,592 trainable (4.7M); stored in 16 bits = 9.4 MB
GPT-3 175B, r=4: 18,874,368 trainable (18.9M); stored in 16 bits = 37.7 MB
GPT-3 175B, r=8: 37,748,736 trainable (37.7M); stored in 16 bits = 75.5 MB
```

Reading it. The paper's three trainable-parameter figures for GPT-3 175B are reproduced: 4.7M for rank 1, 18M (the paper's budget in Section 7.1) for rank 4 and 37.7M for rank 8, each on W_q and W_v. The 35 MB checkpoint the paper reports for rank 4 is a 16-bit file of 18 million numbers, 37.7 MB by the program's arithmetic, so the paper's "35MB" is the rounded 18M x 2 bytes. The percentage of a model that an adapter takes falls as the model grows: the same rank-8 q,v adapter is 0.15% of Qwen's block matrices and 0.05% of Llama-3-8B's. Targeting all seven matrices instead of two multiplies the count by about 8 for Qwen and about 6 for Llama, because the MLP matrices are the widest.

### Python (`tiny_lora.py`)

```python
# tiny_lora.py - LoRA on one 6x6 layer in plain Python: zero start, the dead start, rank, merge.
import random

D, SEED = 6, 7
rng = random.Random(SEED)
def mat(r, c, scale=1.0): return [[rng.gauss(0, scale) for _ in range(c)] for _ in range(r)]
def mv(M, x): return [sum(a * b for a, b in zip(row, x)) for row in M]
def mm(A, B): return [[sum(A[i][k] * B[k][j] for k in range(len(B))) for j in range(len(B[0]))] for i in range(len(A))]
def T(M): return [list(c) for c in zip(*M)]

W0 = mat(D, D)                                   # the frozen pretrained weight
U, V = mat(D, 2, 0.8), mat(2, D, 0.8)
DELTA = mm(U, V)                                 # the update the task "wants": exactly rank 2
W_TARGET = [[w + d for w, d in zip(r0, rd)] for r0, rd in zip(W0, DELTA)]
XS = [[rng.gauss(0, 1) for _ in range(D)] for _ in range(200)]
YS = [mv(W_TARGET, x) for x in XS]

class Lora:
    def __init__(self, r, alpha, a_std=0.3, b_zero=True):
        self.r, self.s = r, alpha / r
        self.A = mat(r, D, a_std)                # r x d_in, random
        self.B = [[0.0] * r for _ in range(D)] if b_zero else mat(D, r, a_std)   # d_out x r
    def forward(self, x):
        base, low = mv(W0, x), mv(self.B, mv(self.A, x))
        return [b + self.s * l for b, l in zip(base, low)]
    def step(self, xs, ys, lr):                  # one full-batch gradient step on the mean squared error
        gA = [[0.0] * D for _ in range(self.r)]; gB = [[0.0] * self.r for _ in range(D)]
        for x, y in zip(xs, ys):
            err = [p - t for p, t in zip(self.forward(x), y)]
            z = mv(self.A, x)                                        # r-vector
            Bt_err = [sum(self.B[i][k] * err[i] for i in range(D)) for k in range(self.r)]
            for i in range(D):
                for k in range(self.r): gB[i][k] += 2 * self.s * err[i] * z[k] / len(xs)
            for k in range(self.r):
                for j in range(D): gA[k][j] += 2 * self.s * Bt_err[k] * x[j] / len(xs)
        for k in range(self.r):
            for j in range(D): self.A[k][j] -= lr * gA[k][j]
        for i in range(D):
            for k in range(self.r): self.B[i][k] -= lr * gB[i][k]
        return gA, gB
    def loss(self, xs, ys):
        return sum(sum((p - t) ** 2 for p, t in zip(self.forward(x), y)) for x, y in zip(xs, ys)) / (len(xs) * D)

# 1. At the start B = 0, so the adapted layer IS the pretrained layer
m = Lora(r=2, alpha=2)
gap = max(abs(a - b) for x in XS for a, b in zip(m.forward(x), mv(W0, x)))
print(f"1. largest |adapted - pretrained| at step 0: {gap}")
print(f"   loss before training (what the frozen layer gets wrong): {m.loss(XS, YS):.4f}")

# 2. Both factors zero: the layer starts right too, but no gradient can ever reach A or B
dead = Lora(r=2, alpha=2, a_std=0.0)
gA, gB = dead.step(XS, YS, lr=0.05)
print(f"2. A=0,B=0: largest gradient on A {max(abs(v) for r in gA for v in r)}, on B {max(abs(v) for r in gB for v in r)}")

# 3. Train for 600 steps at three ranks: the target update has rank 2
for r in (1, 2, 4):
    m = Lora(r=r, alpha=r)
    for _ in range(600): m.step(XS, YS, lr=0.05)
    print(f"3. r={r}: trainable numbers {r * 2 * D:>3} (full layer {D * D}), loss after 600 steps {m.loss(XS, YS):.6f}")

# 4. Merge: fold s*B@A into W0 and check the outputs agree
m = Lora(r=2, alpha=2)
for _ in range(600): m.step(XS, YS, lr=0.05)
BA = mm(m.B, m.A)
W_merged = [[w + m.s * d for w, d in zip(rw, rd)] for rw, rd in zip(W0, BA)]
diff = max(abs(a - b) for x in XS for a, b in zip(m.forward(x), mv(W_merged, x)))
err = max(abs(w - t) for rw, rt in zip(W_merged, W_TARGET) for w, t in zip(rw, rt))
print(f"4. merged vs bypass outputs differ by at most {diff:.2e}; merged weight vs target weight by at most {err:.2e}")
```

**Output:**

```text
1. largest |adapted - pretrained| at step 0: 0.0
   loss before training (what the frozen layer gets wrong): 4.0572
2. A=0,B=0: largest gradient on A 0.0, on B 0.0
3. r=1: trainable numbers  12 (full layer 36), loss after 600 steps 0.962026
3. r=2: trainable numbers  24 (full layer 36), loss after 600 steps 0.000000
3. r=4: trainable numbers  48 (full layer 36), loss after 600 steps 0.000000
4. merged vs bypass outputs differ by at most 1.78e-15; merged weight vs target weight by at most 6.66e-16
```

Reading it. Item 1: the adapted layer matches the pretrained one exactly at step 0, which is what makes LoRA a safe starting point. Item 2 is the reason `B` is the zero one and `A` is random: if both are zero, the gradient on `A` is proportional to `B` and the gradient on `B` is proportional to `A`, so both are exactly zero and nothing can ever move. With `B = 0` and a random `A`, the first gradient reaches `B` and the second step reaches `A`. Item 3 is the rank story in miniature. The wanted update has rank 2, so rank 1 cannot reach it (loss 0.96 after 600 steps, not zero) and rank 2 reaches it exactly. Rank 4 uses 48 numbers to describe a layer of 36, a reminder that the saving disappears at `r = d/2`. Item 4: folding `(alpha / r) B A` into the weight gives the same outputs to 1.8e-15, and in this toy the merged weight lands on the target weight to 6.7e-16 because the problem was constructed to be exactly rank 2.

### Python (`lora_memory.py`)

```python
# lora_memory.py - static training memory (weights + gradients + optimizer state); activations are NOT included.
GB = 1e9

def total_params(h, heads, kv_heads, ffn, layers, vocab, qkv_bias, tied):
    kv = kv_heads * (h // heads)
    block = 2 * h * h + 2 * h * kv + 3 * h * ffn + 2 * h            # q,o + k,v + gate,up,down + two norms
    block += (h + 2 * kv) if qkv_bias else 0
    return vocab * h * (1 if tied else 2) + layers * block + h      # embeddings (+ lm_head) + blocks + final norm

def adapter_params(h, heads, kv_heads, ffn, layers, r):
    kv = kv_heads * (h // heads)
    shapes = [(h, h), (h, kv), (h, kv), (h, h), (h, ffn), (h, ffn), (ffn, h)]
    return layers * sum(r * (i + o) for i, o in shapes)

def full_finetune_bytes(n, weight=2, grad=2, master=4, adam=8):
    return n * (weight + grad + master + adam)                       # bf16 w + bf16 g + fp32 master + two fp32 moments

def lora_bytes(n_base, n_adapter, base=2, adapter=4, grad=4, adam=8):
    return n_base * base + n_adapter * (adapter + grad + adam)       # frozen bf16 base; fp32 adapter, grad, moments

MODELS = {
    "Qwen2.5-0.5B": dict(h=896,  heads=14, kv_heads=2, ffn=4864,  layers=24, vocab=151936, qkv_bias=True,  tied=True),
    "Llama-3-8B":   dict(h=4096, heads=32, kv_heads=8, ffn=14336, layers=32, vocab=128256, qkv_bias=False, tied=False),
}
for name, c in MODELS.items():
    n = total_params(**c)
    a = adapter_params(**{k: c[k] for k in ("h", "heads", "kv_heads", "ffn", "layers")}, r=16)
    f, l = full_finetune_bytes(n), lora_bytes(n, a)
    print(f"{name}: {n:,} parameters, all-linear r=16 adapter {a:,}")
    print(f"   full fine-tune {f / GB:6.1f} GB | LoRA {l / GB:5.1f} GB = base {2 * n / GB:5.1f} + adapter state {a * 16 / GB:4.2f} | {f / l:.1f}x less")
print("GPT-3 175B frozen 16-bit weights alone:", 175e9 * 2 / GB, "GB (the paper's LoRA training figure is 350GB)")
```

**Output:**

```text
Qwen2.5-0.5B: 494,032,768 parameters, all-linear r=16 adapter 8,798,208
   full fine-tune    7.9 GB | LoRA   1.1 GB = base   1.0 + adapter state 0.14 | 7.0x less
Llama-3-8B: 8,030,261,248 parameters, all-linear r=16 adapter 41,943,040
   full fine-tune  128.5 GB | LoRA  16.7 GB = base  16.1 + adapter state 0.67 | 7.7x less
GPT-3 175B frozen 16-bit weights alone: 350.0 GB (the paper's LoRA training figure is 350GB)
```

Reading it. The parameter total the program derives from the config for Qwen2.5-0.5B, 494,032,768, equals the count of the model loaded in Section 5, so the formula is right for that family; for Llama-3-8B I derived 8,030,261,248 from the config and did not load the weights, so that one is arithmetic only. The paper's 350 GB figure for training GPT-3 175B with LoRA is exactly the frozen 16-bit weights: the optimizer state of the adapter is negligible beside them. That is the argument for Module 13 in one line.

---

## 5. Practical CLI Workflows: Reading and Checking an Adapter

Everything below ran in a scratch environment with `torch 2.16.0+cpu`, `transformers 5.27.1`, `peft 0.22.0` and the base model `Qwen/Qwen2.5-0.5B` (494,032,768 parameters, 24 layers). Library blocks are plain code blocks because they need those packages and a download.

**Count what `peft` will train, for several target sets.**

```python
from transformers import AutoModelForCausalLM
from peft import LoraConfig, get_peft_model

NAME = "Qwen/Qwen2.5-0.5B"
def fresh(): return AutoModelForCausalLM.from_pretrained(NAME, dtype=torch.float32)

for label, targets, r in [("q,v", ["q_proj", "v_proj"], 8), ("q,k,v,o", ["q_proj","k_proj","v_proj","o_proj"], 8),
                          ("all-linear", "all-linear", 8), ("all-linear", "all-linear", 64)]:
    m = get_peft_model(fresh(), LoraConfig(r=r, lora_alpha=2 * r, target_modules=targets, task_type="CAUSAL_LM"))
    tr = sum(p.numel() for p in m.parameters() if p.requires_grad)
    print(f"{label:<11} r={r:<3} trainable={tr:>11,}  of {sum(p.numel() for p in m.parameters()):,}")
```

```text
q,v         r=8   trainable=    540,672  of 494,573,440 (0.109%)
q,k,v,o     r=8   trainable=  1,081,344  of 495,114,112 (0.218%)
all-linear  r=8   trainable=  4,399,104  of 498,431,872 (0.883%)
all-linear  r=64  trainable= 35,192,832  of 529,225,600 (6.650%)
```

All four counts equal the numbers `lora_counts.py` predicted from shapes alone (540,672 / 1,081,344 / 4,399,104 / 35,192,832). A count that disagrees with the formula is the signal that `target_modules` matched something other than you meant.

**See which modules `all-linear` chose, and what it left alone.**

```python
m = get_peft_model(fresh(), LoraConfig(r=8, lora_alpha=16, target_modules="all-linear", task_type="CAUSAL_LM"))
print("target_modules chosen by 'all-linear':", sorted(m.peft_config["default"].target_modules))
print("lm_head trainable?", any("lm_head" in n for n, p in m.named_parameters() if p.requires_grad))
```

```text
target_modules chosen by 'all-linear': ['down_proj', 'gate_proj', 'k_proj', 'o_proj', 'q_proj', 'up_proj', 'v_proj']
lm_head trainable? False
```

This matches the `peft` documentation: `all-linear` picks every linear module and excludes the output layer. The embedding table and the output head are not adapted, which is why the adapter has no `vocab_size` anywhere in its count.

**Start-of-training check: the adapter must be a no-op.**

```python
ids = tok("The quick brown fox", return_tensors="pt")
with torch.no_grad(): ref = fresh().eval()(**ids).logits
m = get_peft_model(fresh(), LoraConfig(r=8, lora_alpha=16, target_modules="all-linear", task_type="CAUSAL_LM")).eval()
with torch.no_grad(): out0 = m(**ids).logits
print("max |logit diff| adapter at init vs base:", (ref - out0).abs().max().item())
```

```text
max |logit diff| adapter at init vs base: 0.0
```

**Merge and compare.** To stand in for training, every `lora_B` was nudged by Gaussian noise of 0.02 so the adapter does something, then the model was merged with `merge_and_unload()`.

```text
max |logit diff| after nudging B (adapter is doing something): 10.932048797607422
max |logit diff| bypass vs merged: 0.00013208389282226562
merged model is a plain Qwen2ForCausalLM with 494,032,768 parameters
```

The merged model has the original parameter count and class, and agrees with the bypass model to 1.3e-4 on logits whose largest value is about 19 (fp32 round-off). The same check in bfloat16, rerun with the same seed and nudge:

```text
torch.float32  logit scale 18.76 max |bypass - merged| 0.00013 argmax agree True
torch.bfloat16 logit scale 19.38 max |bypass - merged| 1.12500 argmax agree True
```

Merging in bfloat16 changed some logits by 1.125. The adapter's contribution is small next to the weight it is added to, and bfloat16 keeps only about three significant digits, so part of the update is rounded away when `W0 + scale x B A` is stored as one 16-bit matrix. The argmax of every position still agreed in this single test, but a logit change of that size is not something to discover in production. Merge in 32-bit, then convert, and compare outputs on real prompts.

**Save the adapter and read it back.**

```python
m2 = get_peft_model(fresh(), LoraConfig(r=8, lora_alpha=16, target_modules="all-linear", task_type="CAUSAL_LM"))
m2.save_pretrained("adapter_demo")
print(sorted(os.listdir("adapter_demo")), os.path.getsize("adapter_demo/adapter_model.safetensors"), "bytes")
cfg = json.load(open("adapter_demo/adapter_config.json"))
print({k: cfg[k] for k in ("peft_type", "r", "lora_alpha", "lora_dropout", "target_modules", "base_model_name_or_path", "bias", "use_rslora", "fan_in_fan_out")})
```

```text
['README.md', 'adapter_config.json', 'adapter_model.safetensors'] 17640136 bytes
{'peft_type': 'LORA', 'r': 8, 'lora_alpha': 16, 'lora_dropout': 0.0, 'target_modules': ['gate_proj', 'up_proj', 'q_proj', 'v_proj', 'k_proj', 'o_proj', 'down_proj'], 'base_model_name_or_path': 'Qwen/Qwen2.5-0.5B', 'bias': 'none', 'use_rslora': False, 'fan_in_fan_out': False}
336 tensors
  base_model.model.model.layers.0.mlp.down_proj.lora_A.weight (8, 4864) F32
  base_model.model.model.layers.0.mlp.down_proj.lora_B.weight (896, 8) F32
  base_model.model.model.layers.0.mlp.gate_proj.lora_A.weight (8, 896) F32
  base_model.model.model.layers.0.mlp.gate_proj.lora_B.weight (4864, 8) F32
```

The file holds 336 tensors: 24 layers x 7 modules x 2 matrices. Its size, 17,640,136 bytes, is 4,399,104 float32 numbers x 4 bytes = 17,596,416 bytes plus a 43,720-byte header. One adapter is 17.6 MB while the base model in 16-bit is about 988 MB. The config records `lora_alpha` and `r`, which is what a serving system needs to rebuild the scale `alpha / r = 2.0`.

---

## Going deeper: why it works, what it costs, and where it breaks

**The low-rank hypothesis and what the paper measured.** Section 4.1 of the paper cites earlier work showing that pretrained models have a low "intrinsic dimension" and hypothesizes that "the updates to the weights also have a low intrinsic rank during adaptation". Table 6 tests it on GPT-3 175B with WikiSQL and MultiNLI. Adapting W_q and W_v, validation accuracy on WikiSQL is 73.4, 73.3, 73.7, 73.8 and 73.5 for r = 1, 2, 4, 8 and 64, and on MultiNLI 91.3, 91.4, 91.3, 91.6 and 91.4. The differences are inside the stated noise (about 0.5 points on WikiSQL, 0.1 on MultiNLI), so on those tasks rank 1 was already enough when both W_q and W_v were adapted. Adapting W_q alone needed a larger rank (68.8 at r=1 against 70.5 at r=4). The paper's own footnote limits the claim: a task in a language the base model barely saw would plausibly need a much higher rank, "similar to LoRA with r = d_model". Do not read the table as "r=1 is enough"; read it as "on tasks close to what the model already does, the rank you need is surprisingly small", and measure for your task.

**Which matrices matter more than the rank.** Table 5 fixes the budget at 18M parameters on GPT-3 and spreads it differently. One matrix at rank 8 (W_q: 70.4 on WikiSQL; W_k: 70.0; W_v: 73.0; W_o: 73.2) loses to two matrices at rank 4 (W_q and W_v: 73.7). The QLoRA paper's experiments on LLaMA 7B and Alpaca go further: "LoRA on all linear transformer block layers" was needed to match full fine-tuning, and "other LoRA hyperparameters, such as the projection dimension r, do not affect performance". Its Appendix reports the search it ran over r in {8, 16, 32, 64, 128, 256} and over which layers carry adapters, and concludes that r is unrelated to final performance when all layers are adapted. Both papers say the same thing at different scales: spread a small budget over more matrices instead of buying a larger rank on few.

**The scale `alpha / r`.** The paper sets `alpha` to the first `r` it tries and never tunes it, noting that with Adam, "tuning alpha is roughly the same as tuning the learning rate if we scale the initialization appropriately". The practical rule is that the scale is part of the model you trained. In `tiny_lora.py` with r=2 and `alpha=4`, the scale is 2.0; evaluating the same trained factors with scale 1.0 raises the mean squared error from 0.000000 to 1.0143. Whatever loads your adapter, whether `peft`, a serving engine or code you wrote, must apply the same scale. `peft` can also use `alpha / sqrt(r)` (`use_rslora=True`), which changes the scale at high rank; the config file records it, and a loader that ignores the flag silently changes the model.

**Memory: what is saved and what is not.** The paper says LoRA reduces training VRAM "by up to 2/3" for a large model "as we do not need to store the optimizer states for the frozen parameters" and measures 1.2 TB down to 350 GB on GPT-3 175B. The program in Section 4 gives the same shape of answer for any model: the frozen 16-bit weights are the floor, the adapter's state is a small addition on top. The 16 bytes per parameter used for full fine-tuning is a convention (16-bit weights and gradients, a 32-bit master copy, two 32-bit moments); an 8-bit optimizer, a 32-bit model or no master copy changes it. What neither calculation includes is activations. On this machine, one training step of `Qwen2.5-0.5B` with a batch of 8 sequences of 128 tokens (RTX PRO 500 laptop GPU, 6,113 MiB, torch 2.11.0+cu128, one run):

```text
lora trainable: 8,798,208 dtype of first trainable: torch.float32
step 0: loss 14.039  peak allocated so far     5066 MiB
step 1: loss 14.030  peak allocated so far     5141 MiB
lora: weights on GPU before step 984 MiB, peak 5141 MiB

full trainable: 494,032,768 dtype of first trainable: torch.bfloat16
step 0: loss 14.039  peak allocated so far     4772 MiB
step 1: loss 13.516  peak allocated so far     6397 MiB
full: weights on GPU before step 950 MiB, peak 6397 MiB
```

The loss of 14 is the loss on random token ids, which the model finds very surprising; this run measures memory, not learning. The LoRA run holds 984 MiB of weights and peaks at 5,141 MiB: about 4,000 MiB of the peak is activations and temporary tensors, not weights or optimizer state. A likely large part is the logits, 8 x 128 x 151,936 = 155.6 million values, which is 297 MiB in 16-bit and 593 MiB when upcast to 32-bit for the loss; I did not profile the split, so treat that as the first suspect rather than a measurement. The QLoRA paper makes the same point for a 7B model at batch size 1: LoRA input gradients take 567 MB while the LoRA parameters take 26 MB. The full fine-tuning run peaked at 6,397 MiB, above the card's 6,113 MiB of dedicated memory: the Windows driver let the process spill into shared system memory, so the number says the step needed that much, not that it fitted. Here its weights, gradients and 16-bit Adam moments (950 + 950 + 1,900 MiB) are 3,800 MiB before any activation; the 32-bit master copy of the 16-byte convention was not used in this run.

**Merging versus serving adapters separately.** Merging gives one ordinary model and no extra latency. Not merging lets one copy of the base serve many adapters and swap them, which is the use the paper describes ("switch between tasks while deployed at a much lower cost by only swapping the LoRA weights"). The price is the extra small matrix multiplications per layer on every token and a more complex server. If you merge, merge in 32-bit and re-check outputs, as the bfloat16 run above shows.

**Where LoRA breaks.** It trains few numbers, so it has limited capacity to add new knowledge or a new language; the paper's footnote already says so. It adapts what you point it at, so a wrong `target_modules` string fails loudly (see Checkpoint 2) but a wrong *choice* of modules fails quietly as a weaker model. And it depends on the base: an adapter trained against one base checkpoint is not valid on another.

---

## Hands-on lab: count it, watch it train, merge it, measure it

**Goal.** By the end you will have computed adapter sizes from configs, watched a LoRA adapter recover a rank-2 update on a toy layer, loaded a real model with `peft`, checked the zero start, merged and compared, and measured peak GPU memory for LoRA against full fine-tuning if you have a GPU.

**Setup.** Steps 1 and 2 use the standard library (Run button). Steps 3 and 4 need `pip install torch transformers peft` and a download of `Qwen/Qwen2.5-0.5B`; step 4 needs a CUDA GPU with about 6 GB. My versions: Python 3.13, transformers 5.27.1, peft 0.22.0, torch 2.16.0+cpu for step 3 and torch 2.11.0+cu128 for step 4.

### Step 1: Sizes from shapes

Run `lora_counts.py`. Find (a) the all-linear r=8 adapter size for Qwen2.5-0.5B, (b) the same for Llama-3-8B and its percentage of the block matrices, and (c) the rank-4 GPT-3 count next to the paper's 18M.

Expected: 4,399,104; 20,971,520 (0.30%); 18,874,368.

### Step 2: Watch a tiny adapter train

Run `tiny_lora.py` and confirm the four printed claims: zero gap at step 0, zero gradients when both factors are zero, rank 1 stuck at loss 0.96 while ranks 2 and 4 reach zero, and merged against bypass to about 1e-15.

### Change one thing and predict

In `tiny_lora.py`, add `r=3` to the rank loop (`for r in (1, 2, 3, 4)`). **Before you run it**, predict how many trainable numbers rank 3 uses and whether its loss after 600 steps is better, equal or worse than rank 2.

<details>
<summary>Answer</summary>

Rank 3 uses 3 x 2 x 6 = 36 numbers, exactly the 36 of the full 6 x 6 layer, so it saves nothing: `r = d / 2` is the break-even. I ran it as a separate check and got `r=3: trainable 36 vs full layer 36 loss 0.000000`. The loss equals rank 2's because the target update has rank 2 and any rank of 2 or more can represent it. Extra rank buys capacity you do not need and costs numbers.
</details>

### Step 3: A real adapter

Run the `peft` blocks of Section 5 on `Qwen/Qwen2.5-0.5B`. Check that (a) the four trainable counts equal Step 1's formula, (b) the initial logit difference is exactly 0.0, (c) `merge_and_unload()` returns a model with 494,032,768 parameters, and (d) the saved adapter has 336 tensors and about 17.6 MB.

### Step 4: Measure the memory

Run the memory script on a GPU, once with the LoRA wrapper and once without:

```python
# l12_mem.py - peak GPU memory of one training step, LoRA against full fine-tuning (bf16 weights, AdamW)
import sys, torch
from transformers import AutoModelForCausalLM
from peft import LoraConfig, get_peft_model
mode = sys.argv[1]                                   # "lora" or "full"
torch.manual_seed(0)
m = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B", dtype=torch.bfloat16).cuda()
if mode == "lora":
    m = get_peft_model(m, LoraConfig(r=16, lora_alpha=32, target_modules="all-linear", task_type="CAUSAL_LM"))
params = [p for p in m.parameters() if p.requires_grad]
opt = torch.optim.AdamW(params, lr=1e-5)
x = torch.randint(0, 150000, (8, 128), device="cuda")
torch.cuda.reset_peak_memory_stats()
for step in range(2):
    loss = m(input_ids=x, labels=x).loss; loss.backward(); opt.step(); opt.zero_grad(set_to_none=True)
print(mode, f"peak {torch.cuda.max_memory_allocated()/2**20:.0f} MiB")
```

You should see the numbers in "Going deeper" (5,141 MiB and 6,397 MiB on my machine; yours will differ with the GPU and library versions). Then halve the sequence length to 64 and re-run. Note how much of the LoRA peak moves.

### Stretch

Using the paper's Table 6 and the QLoRA paper's finding about layers, decide a `(r, target_modules)` for a 7B model whose adapter must stay under 30 MB in 16-bit, and compute its size with `adapter_params`. No solution is given.

### What you should have noticed

The adapter is tiny, and that is not where the memory goes. The frozen weights and the activations are. Zero initialization is what lets training start at the pretrained model, and the scale `alpha / r` and the merge precision are part of the artifact, not details.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: You trained an adapter, loaded it in another service, and the outputs look just like the base model. What do you check?</b></summary>

Either the adapter was not applied or it was applied with a different scale. Check, in this order: print the norm of every `lora_B` tensor after loading (zero everywhere means you loaded an untrained or wrong file, since `B` starts at zero); confirm the loader read `r` and `lora_alpha` from `adapter_config.json` and applies `alpha / r` (and honours `use_rslora`); then compare logits on a fixed prompt against the training process. `tiny_lora.py` shows the failure mode of a wrong scale: trained at scale 2.0, a loss of 0.000000 became 1.0143 when served at 1.0.
</details>

<details>
<summary><b>Checkpoint 2: <code>get_peft_model</code> raises an error naming your <code>target_modules</code>. What happened, and what is the quieter version of the same mistake?</b></summary>

The names did not match the model. In my run, `target_modules=["c_attn"]` on `Qwen/Qwen2.5-0.5B` raised `NoMatchingPeftModuleError : Target modules {'c_attn'} not found in the base model. Please check the target modules and try again.` because `c_attn` is GPT-2's name for its fused attention projection; Qwen's are `q_proj`, `k_proj`, `v_proj` and `o_proj`. List the real names with `[n for n, _ in model.named_modules()]`, or use `"all-linear"`. The quiet version is matching only some of the intended modules (for example a name present in attention but not in the MLP): the run works and the model is weaker. Defend against it by comparing the trainable count with the formula from `lora_counts.py` before you start.
</details>

<details>
<summary><b>Checkpoint 3: After merging for deployment, accuracy drops a little on your evaluation set. Is the merge broken?</b></summary>

Probably not broken, but check the precision. Folding `(alpha / r) B A` into a bfloat16 weight rounds the sum to about three significant digits; my test moved logits by up to 1.125 in bfloat16 and by 0.00013 in float32 on the same adapter. Merge in float32 and then cast, compare the merged model's outputs with the unmerged adapter on a few hundred real prompts, and only then ship. If the base is quantized, merge into an unquantized copy of the base rather than into the quantized weights (Module 13).
</details>

---

## Key takeaways

- **What does LoRA train?** Two thin matrices per adapted layer, `B` (d_out x r) and `A` (r x d_in), added to the frozen layer as `W0 x + (alpha / r) B A x`: `r x (d_in + d_out)` numbers per matrix, 4,399,104 in total for Qwen2.5-0.5B with all linear layers at r=8.
- **Why does `B` start at zero?** So the adapted model equals the pretrained model at step 0 (measured logit difference 0.0), while a random `A` keeps the gradient on `B` non-zero; with both at zero every gradient is exactly zero and nothing trains.
- **How much rank do you need?** Often little: on GPT-3 with W_q and W_v adapted, rank 1 to 64 scored within noise on WikiSQL and MultiNLI (Table 6), and the QLoRA paper found r unrelated to quality when all layers are adapted. The adapter below `r = d / 2` is smaller than the layer, above it is not.
- **Which matrices should you adapt?** Spread the budget: at an equal 18M parameters, W_q and W_v together at rank 4 beat any single matrix at rank 8 (Table 5), and QLoRA needed all linear layers to match full fine-tuning.
- **Where does the memory go?** The frozen weights (350 GB of 16-bit weights in the paper's GPT-3 line; 16.1 of 16.7 GB for Llama-3-8B in my accounting) and the activations, not the adapter: on my GPU the LoRA step peaked at 5,141 MiB with 984 MiB of weights.
- **Why does the scale matter at serving time?** The effective update is `(alpha / r) B A`; applying a different scale to the same factors changed the toy loss from 0.0 to 1.01, and `use_rslora` changes the scale to `alpha / sqrt(r)`.
- **How do you ship an adapter?** Either keep it separate (17.6 MB for Qwen at r=8) and swap per task, or `merge_and_unload()` into one model; merge in float32, because a bfloat16 merge moved logits by up to 1.125 in my test.

## Glossary: terms in one line

- **LoRA (low-rank adaptation)**: freezing a weight matrix and learning a low-rank additive update to it.
- **rank (r)**: the inner dimension of the product `B A`; it sets the adapter's size.
- **alpha (`lora_alpha`)**: a constant that, divided by `r`, scales the adapter's contribution.
- **adapter**: the trained `A` and `B` matrices of all adapted layers, saved as a small file.
- **target modules**: the names of the layers that receive an adapter.
- **merge**: adding `(alpha / r) B A` into the base weight so the adapter disappears into one matrix.
- **trainable parameters**: the numbers that receive gradients and optimizer state, here only `A` and `B`.
- **fan_in_fan_out**: a `peft` flag for layers (GPT-2's `Conv1D`) that store the weight transposed.
- **rsLoRA**: a variant that scales by `alpha / sqrt(r)` instead of `alpha / r`.

---

## Further Reading & Sources

- [LoRA: Low-Rank Adaptation of Large Language Models (Hu et al., 2021)](https://arxiv.org/abs/2106.09685) - Section 4.1 (equation 3, initialization, scale), Section 4.2 (350 GB to 35 MB, 25% speedup, the batching limitation), Table 4 (trainable parameters on GPT-3), Tables 5 and 6 (which weights, which rank).
- [QLoRA: Efficient Finetuning of Quantized LLMs (Dettmers et al., 2023)](https://arxiv.org/abs/2305.14314) - Section 2 (LoRA memory: 26 MB of parameters against 567 MB of input gradients for LLaMA 7B), Section 4 (LoRA on all linear layers), Appendix A (the search over r and layers).
- [Hugging Face PEFT: LoRA model reference](https://huggingface.co/docs/peft/main/en/package_reference/lora) - `r`, `lora_alpha`, `target_modules="all-linear"`, `use_rslora`, `fan_in_fan_out`, `init_lora_weights`, `merge_and_unload`.
- [Qwen2.5-0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B) - the base model whose `config.json` and weights are used above.

---

## Next

[Module 13: QLoRA and Quantized Fine-Tuning](../13-qlora-and-quantized-fine-tuning/README.md)
