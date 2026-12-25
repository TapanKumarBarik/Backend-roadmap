# Module 13: QLoRA and Quantized Fine-Tuning

> **Difficulty**: Intermediate to Advanced | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of QLoRA:**
> **Store the frozen base in 4 bits, compute in 16, train only the adapter.** The base weights are quantized once to a 4-bit code (NF4) with one scale per block of 64 weights, kept that way in memory, and dequantized to bfloat16 on the fly for every matrix multiplication, forward and backward. Gradients flow through the dequantized weights into the 16-bit LoRA matrices of Module 12, and only those are updated. The saving is on the part of the model that Module 12 left untouched: the frozen weights. It is large for big models and, as the measurements below show, can be small or even negative for a small model with a large vocabulary.

**The question this lesson answers:** if LoRA still needs the whole base model in memory, how does QLoRA fit a model that is 3 to 4 times larger in the same memory, what exactly is NF4, what do the numbers say about what it costs in quality and speed, and how do you check that your own setup quantized what you think it quantized? You should leave able to rebuild the NF4 codebook, to compute bits per weight and base-model memory for a config, to read a quantized model's `quant_state`, and to say when QLoRA is not worth it.

---

## 1. Visual Mental Models: Store Small, Compute Large

**Step 1: what one quantized layer does in a training step**

```mermaid
flowchart TD
    S["Stored: 4-bit codes<br/>plus block scales"] --> D["Dequantize to bfloat16<br/>one layer at a time"]
    D --> M["Matrix multiply<br/>with input x"]
    L["LoRA A and B<br/>bfloat16, trainable"] --> P["Add the adapter output"]
    M --> P
```

**Step 2: how the block scales are stored (double quantization)**

```mermaid
flowchart TD
    W["64 weights in one block"] --> C["64 codes, 4 bits each<br/>= 4 bits per weight"]
    W --> A["1 absmax scale per block"]
    A --> Q["Scales quantized to 8 bits<br/>in groups of 256"]
    Q --> K["1 float32 constant<br/>per 256 scales"]
```

**Step 3: where the memory goes**

```mermaid
flowchart TD
    T["Training memory"] --> B["Base weights<br/>4.127 bits each"]
    T --> E["Embeddings and head<br/>stay 16-bit"]
    T --> AD["Adapter, grads, Adam<br/>small"]
    T --> AC["Activations<br/>grow with batch and vocabulary"]
```

QLoRA (Dettmers et al., 2023) is not a new training algorithm. It is LoRA with three memory tricks around it, which the paper names in its abstract: "(a) 4-bit NormalFloat (NF4), a new data type that is information theoretically optimal for normally distributed weights, (b) Double Quantization to reduce the average memory footprint by quantizing the quantization constants, and (c) Paged Optimizers to manage memory spikes." The paper's definition of a QLoRA layer, its equation 5, is `Y = X doubleDequant(c1, c2, W_NF4) + X L1 L2`: the quantized weight is dequantized to the computation type, bfloat16, and the LoRA product is added. The paper states the split plainly: "QLoRA has one storage data type (usually 4-bit NormalFloat) and a computation data type (16-bit BrainFloat). We dequantize the storage data type to the computation data type to perform the forward and backward pass, but we only compute weight gradients for the LoRA parameters."

Everything that follows asks the same two questions of each trick: what does it save, in bytes, and what does it cost, in accuracy and time.

---

## 2. Reference: The Three Tricks and Their Numbers

| Trick | What it does | Number to remember | Source |
| :--- | :--- | :--- | :--- |
| **NF4** | A 16-level code whose levels are quantiles of a normal distribution, so each level is used about equally often | 16 values from -1.0 to 1.0 with an exact 0.0 | QLoRA paper Appendix E (values), Section 3 (construction) |
| **Block-wise absmax scaling** | One scale per block of 64 weights, so one outlier only hurts its own block | 32 / 64 = 0.5 extra bits per weight with float32 scales | QLoRA paper Section 3 |
| **Double quantization** | Quantizes the scales to 8 bits in blocks of 256 | 8/64 + 32/(64 x 256) = 0.127 bits, so 4.127 bits per weight | QLoRA paper Section 3 |
| **Paged optimizers** | Uses unified memory so optimizer state can spill to CPU RAM during spikes | Same speed as regular optimizers in the paper's 65B test at batch size 16 | QLoRA paper Section 3 and Section 4 |

| Quantity | Value | How it is known |
| :--- | :--- | :--- |
| Bits per weight, NF4 with float32 scales | 4.5 | computed, and measured: 4.5000 with `bitsandbytes` |
| Bits per weight, NF4 with double quantization | 4.127 (paper), 4.1348 (this library version) | computed, and measured in Section 5; the extra 0.0078 is a 256-entry table the library stores |
| 16-bit full fine-tuning of LLaMA 65B | more than 780 GB | paper abstract and introduction: 12 bytes per parameter |
| QLoRA on LLaMA 65B | fits one 48 GB GPU | paper abstract; weights alone are 33.5 GB by the program in Section 4 |
| Perplexity of 4-bit data types (Table 2) | Int4 34.34, Float4 (E2M1) 31.07, Float4 (E3M0) 29.48, NF4 with DQ 27.41 | paper Table 2, mean over several model families |
| Qwen2.5-0.5B base, 16-bit | 942.3 MiB | measured, Section 5 |
| Qwen2.5-0.5B base, NF4 with double quantization | 436.3 MiB allocated | measured, Section 5 |

---

## 3. Worked Example: What Does 4-Bit Buy a Team With 12 GB?

> [!NOTE]
> **A constructed scenario, not a real incident.** The team and its hardware are invented. All sizes come from the model config of `Meta-Llama-3-8B` (the NousResearch mirror in the local Hugging Face cache) and from the formulas of the QLoRA paper, computed by the programs in this lesson.

**Setup (assumptions).** A team has one GPU with 12 GB. They want to fine-tune an 8-billion-parameter model with LoRA. They need to know whether the frozen base even loads, and what limits them next.

**The base in 16 bits.** From the config, the model has 8,030,261,248 parameters, so its 16-bit weights are 16.06 GB. That does not fit in 12 GB before anything else is allocated. Module 12's LoRA saving cannot help, because it only shrinks the adapter's state.

**The base in NF4 with double quantization.** The seven matrices per block (6,979,321,856 weights over 32 layers) are quantized at 4.127 bits per weight: 6,979,321,856 x 4.127 / 8 = 3.60 GB. The input embedding and the output head, 2 x 128,256 x 4,096 = 1,050,673,152 weights, stay in 16 bits because the loader kept them in 16 bits for Qwen in Section 5 and I assume the same for this model: 2.10 GB. Norms add a few megabytes. The base takes **5.70 GB**, a factor of 2.8 rather than the 3.9 that 16 / 4.127 suggests, because 37% of the 4-bit base is the 16-bit embedding and head.

**What is left.** 12 GB minus 5.7 GB leaves about 6.3 GB for the adapter (about 42 million parameters at all-linear r=16, 0.67 GB with gradients and Adam moments by Module 12's accounting) and, mostly, the activations. The activations scale with batch size, sequence length and the vocabulary (the logits tensor has `batch x sequence x 128,256` entries), so the team's next lever is sequence length and batch size, or gradient checkpointing, not more quantization.

**The paper's own headline is the same arithmetic on a larger model.** LLaMA 65B in 16 bits is 130 GB of weights; at 4.127 bits it is 33.5 GB, under the 48 GB card of the abstract, which leaves room for adapters and activations. The paper's ">780 GB" for regular 16-bit fine-tuning equals 12 bytes per parameter (780 / 65): 2 for the weight, 2 for the gradient and 8 for the two Adam moments. Module 12 used 16 bytes because it added a 4-byte master copy; the two numbers are different accountings of the same thing, and both are written down.

**What the team should take away.** QLoRA moved the base from "does not load" to "loads with a few GB to spare", and the part that does not shrink (embeddings, activations) now decides how much they can train per step. The sections below reproduce the arithmetic and then check, on a real 0.5B model, which predictions held.

---

## 4. Runnable Python Example: NF4 From the Paper, and the Memory Formula

Two standard-library programs (Run button). The first rebuilds NF4 and checks it against the paper's table, then measures what block size and a single outlier do to the error. The second is the bits-per-weight and memory arithmetic.

### Python (`nf4_from_scratch.py`)

```python
# nf4_from_scratch.py - rebuild the NF4 codebook from the QLoRA recipe, quantize blocks, compare with uniform 4-bit.
from statistics import NormalDist
import random, bisect

PAPER = [-1.0, -0.6961928009986877, -0.5250730514526367, -0.39491748809814453, -0.28444138169288635,
         -0.18477343022823334, -0.09105003625154495, 0.0, 0.07958029955625534, 0.16093020141124725,
         0.24611230194568634, 0.33791524171829224, 0.44070982933044434, 0.5626170039176941,
         0.7229568362236023, 1.0]                                # Appendix E of the QLoRA paper

def nf4(offset=0.9677083):
    nd = NormalDist()
    lin = lambda a, b, n: [a + (b - a) * i / (n - 1) for i in range(n)]
    pos = [nd.inv_cdf(p) for p in lin(offset, 0.5, 9)[:-1]]       # 8 levels above zero
    neg = [-nd.inv_cdf(p) for p in lin(offset, 0.5, 8)[:-1]]      # 7 levels below zero
    codes = sorted(neg + [0.0] + pos)                            # 16 levels, one of them exactly 0
    top = max(abs(c) for c in codes)
    return [c / top for c in codes]

NF4 = nf4()
UNIFORM = [-1 + 2 * i / 15 for i in range(16)]                   # 16 evenly spaced levels in [-1, 1]
print(f"rebuilt NF4 vs paper Appendix E: largest gap {max(abs(a - b) for a, b in zip(NF4, PAPER)):.1e}; zero is a level: {0.0 in NF4}")

def nearest(levels, v):
    i = bisect.bisect_left(levels, v)
    if i == 0: return 0
    if i == len(levels): return len(levels) - 1
    return i if abs(levels[i] - v) < abs(levels[i - 1] - v) else i - 1

def roundtrip(w, levels, block):
    out = []
    for s in range(0, len(w), block):
        b = w[s:s + block]; scale = max(abs(v) for v in b) or 1.0
        out += [scale * levels[nearest(levels, v / scale)] for v in b]
    return out

def rmse(a, b): return (sum((x - y) ** 2 for x, y in zip(a, b)) / len(a)) ** 0.5

rng = random.Random(0)
W = [rng.gauss(0, 0.02) for _ in range(16384)]                   # a stand-in weight matrix, N(0, 0.02^2)
print("\nGaussian weights, RMS error of a 4-bit round trip (weights have std 0.02):")
for block in (64, 256, 4096, 16384):
    print(f"  block {block:>5}: NF4 {rmse(W, roundtrip(W, NF4, block)):.5f}   uniform {rmse(W, roundtrip(W, UNIFORM, block)):.5f}")

W2 = W[:]; W2[5] = 0.4                                           # one outlier, 20 standard deviations out
print("\nsame weights with ONE outlier at 0.4, RMS error measured on the other 16,383 weights:")
for block in (64, 16384):
    r = roundtrip(W2, NF4, block); keep = [i for i in range(len(W)) if i != 5]
    print(f"  block {block:>5}: NF4 {rmse([W2[i] for i in keep], [r[i] for i in keep]):.5f}")
```

**Output:**

```text
rebuilt NF4 vs paper Appendix E: largest gap 1.1e-07; zero is a level: True

Gaussian weights, RMS error of a 4-bit round trip (weights have std 0.02):
  block    64: NF4 0.00181   uniform 0.00200
  block   256: NF4 0.00196   uniform 0.00234
  block  4096: NF4 0.00212   uniform 0.00277
  block 16384: NF4 0.00224   uniform 0.00303

same weights with ONE outlier at 0.4, RMS error measured on the other 16,383 weights:
  block    64: NF4 0.00191
  block 16384: NF4 0.00986
```

Reading it. The construction follows the paper's recipe: take quantiles of a standard normal, build 8 positive and 7 negative levels plus an exact zero (the paper adds the zero so that padding and zero-valued weights quantize without error), and normalise to [-1, 1]. The paper gives the levels but not the spacing parameter of the quantile grid; I used the spacing constant 0.9677083 that the `bitsandbytes` source uses (from memory, not re-read this session) and verified the result against the paper's table: the largest gap over all 16 levels is 1.1e-07. On Gaussian weights NF4 has a lower error than 16 evenly spaced levels at every block size (0.00181 against 0.00200 at 64), and both get worse as blocks grow: a larger block means a larger absmax and coarser levels for the typical weight. The last two lines are the reason for the block size: with the outlier in a block of 64, the 63 neighbours see an error of 0.00191, close to the clean figure; with one scale for all 16,384 weights the other weights' error is 0.00986, five times worse, because the single scale was set by the outlier. A block size of 64 contains the damage.

<!-- play: genai-nf4-quantizer -->

### Python (`qlora_memory.py`)

```python
# qlora_memory.py - bits per weight and base-model memory for 16-bit, NF4 and NF4 with double quantization.
MIB, GB = 2 ** 20, 1e9

def bits_per_weight(block=64, block2=256, double=False):
    if not double:
        return 4 + 32 / block                           # 4-bit code plus one 32-bit scale per block
    return 4 + 8 / block + 32 / (block * block2)        # scale stored in 8 bits, plus one 32-bit constant per block of scales

print(f"NF4, 32-bit scales : {bits_per_weight():.4f} bits/weight")
print(f"NF4 + double quant : {bits_per_weight(double=True):.4f} bits/weight   (paper: 0.127 bits of overhead -> {4 + 0.127})")

def base_bytes(quantized, other_16bit, double):
    return quantized * bits_per_weight(double=double) / 8 + other_16bit * 2

# Qwen2.5-0.5B: 357,826,560 weights in the 7 block matrices; embedding 151,936 x 896 stays 16-bit; norms and biases 71,552
q, emb, rest = 357_826_560, 151_936 * 896, 494_032_768 - 357_826_560 - 151_936 * 896
for dq in (False, True):
    print(f"Qwen2.5-0.5B predicted, double_quant={dq!s:<5}: {base_bytes(q, emb + rest, dq) / MIB:6.1f} MiB   (16-bit model: {494_032_768 * 2 / MIB:.1f} MiB)")

# Llama-3-8B: 6,979,321,856 block weights quantized; embedding and lm_head (2 x 128,256 x 4,096) and norms stay 16-bit
q8, e8 = 6_979_321_856, 2 * 128_256 * 4096
r8 = 8_030_261_248 - q8 - e8
print(f"Llama-3-8B   16-bit {8_030_261_248 * 2 / GB:5.1f} GB | NF4+DQ base {base_bytes(q8, e8 + r8, True) / GB:5.2f} GB (of which 16-bit embeddings and head {e8 * 2 / GB:.2f} GB)")

# The paper's headline: LLaMA 65B on one 48 GB GPU. Its 16-bit regular fine-tuning figure is "more than 780 GB".
n = 65e9
print(f"65B: 16-bit weights {n * 2 / GB:.0f} GB | NF4+DQ weights {n * bits_per_weight(double=True) / 8 / GB:.1f} GB | 780 GB / 65B = {780e9 / n:.0f} bytes per parameter")
print("   (12 bytes = 2 weight + 2 gradient + 8 Adam moments; the 16-byte convention of Module 12 adds a 4-byte master copy)")
```

**Output:**

```text
NF4, 32-bit scales : 4.5000 bits/weight
NF4 + double quant : 4.1270 bits/weight   (paper: 0.127 bits of overhead -> 4.127)
Qwen2.5-0.5B predicted, double_quant=False:  451.7 MiB   (16-bit model: 942.3 MiB)
Qwen2.5-0.5B predicted, double_quant=True :  435.8 MiB   (16-bit model: 942.3 MiB)
Llama-3-8B   16-bit  16.1 GB | NF4+DQ base  5.70 GB (of which 16-bit embeddings and head 2.10 GB)
65B: 16-bit weights 130 GB | NF4+DQ weights 33.5 GB | 780 GB / 65B = 12 bytes per parameter
   (12 bytes = 2 weight + 2 gradient + 8 Adam moments; the 16-byte convention of Module 12 adds a 4-byte master copy)
```

Reading it. The predictions for Qwen2.5-0.5B, 451.7 and 435.8 MiB, are checked against the real GPU allocation in Section 5 (451.9 and 436.3). The 65B row is the paper's headline restated: 33.5 GB of 4-bit weights fit a 48 GB card, 130 GB of 16-bit weights do not fit any single card. The 65B parameter count is the nominal "65B" of the paper's name; the real LLaMA-65B count is slightly larger, so treat 33.5 GB as the arithmetic for 65 billion weights, not a measured file size.

---

## 5. Practical CLI Workflows: Is My Model Really Quantized?

Library blocks need `bitsandbytes` and, for the GPU ones, a CUDA device. Versions: `bitsandbytes 0.51.0`, `transformers 5.27.1`, `peft 0.22.0`; torch 2.16.0+cpu for the CPU-only blocks and torch 2.11.0+cu128 on the RTX PRO 500 laptop GPU (6,113 MiB) for the others. All numbers are single runs on this machine, 2026-12-24.

**Quantize one matrix with the library and count the bits.**

```python
import torch, bitsandbytes as bnb
from bitsandbytes import functional as F
torch.manual_seed(0)
w = torch.randn(1024, 1024) * 0.02
nbytes = lambda t: t.numel() * t.element_size()
for dq in (False, True):
    q, st = F.quantize_4bit(w, blocksize=64, quant_type="nf4", compress_statistics=dq)
    total = nbytes(q) + nbytes(st.absmax)
    if st.nested:                                     # second-level scales and their 256-entry code table
        total += nbytes(st.state2.absmax) + nbytes(st.state2.code)
    d = F.dequantize_4bit(q, st).float()
    print(f"double_quant={dq!s:<5} packed {tuple(q.shape)} {q.dtype}; block scales {tuple(st.absmax.shape)} {st.absmax.dtype}; "
          f"bits/weight = {8 * total / w.numel():.4f}; RMS error {((d - w) ** 2).mean().sqrt():.5f}")
```

```text
torch 2.16.0+cpu | bitsandbytes 0.51.0
double_quant=False packed (524288, 1) torch.uint8; block scales (16384,) torch.float32; bits/weight = 4.5000; RMS error 0.00184
double_quant=True  packed (524288, 1) torch.uint8; block scales (16384,) torch.uint8; bits/weight = 4.1348; RMS error 0.00184
get_4bit_type('nf4'): [-1.0, -0.6962, -0.5251, -0.3949, -0.2844, -0.1848, -0.0911, 0.0, 0.0796, 0.1609, 0.2461, 0.3379, 0.4407, 0.5626, 0.723, 1.0]
```

Three facts. The library's NF4 table is the paper's. The packed tensor holds two codes per byte (524,288 bytes for 1,048,576 weights). With double quantization the scales are 8-bit, and the cost is 4.1348 bits, not 4.127: this library version quantizes the scales to uint8 through a 256-entry float32 code table (1,024 bytes), which adds 0.0078 bits per weight on this 1M-weight matrix; the paper describes 8-bit floats. And the error is the same to five digits with and without double quantization (0.00184), as the paper claims ("double quantization reduces the memory footprint without degrading performance").

**Load a model in 4-bit and read what was done to it.**

```python
cfg = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16)
q = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B", quantization_config=cfg, device_map={"": 0}, use_kernels=False)
print({k: v for k, v in q.config.quantization_config.to_dict().items() if k.startswith(("bnb", "load_in", "quant"))})
w = q.model.layers[0].self_attn.q_proj.weight
print("q_proj weight:", type(w).__name__, tuple(w.shape), w.dtype, "<- two 4-bit codes per byte: 896*896/2 =", 896*896//2)
st = w.quant_state
print("quant_state:", {"blocksize": st.blocksize, "quant_type": st.quant_type, "nested (double quant)": st.nested, "original shape": tuple(st.shape), "compute dtype": str(st.dtype)})
print("absmax of the block scales:", tuple(st.absmax.shape), st.absmax.dtype, "-> 896*896/64 =", 896*896//64, "blocks; second level:", tuple(st.state2.absmax.shape), st.state2.absmax.dtype)
```

```text
{'quant_method': <QuantizationMethod.BITS_AND_BYTES: 'bitsandbytes'>, 'bnb_4bit_quant_type': 'nf4', 'bnb_4bit_use_double_quant': True, 'bnb_4bit_compute_dtype': 'bfloat16', 'bnb_4bit_quant_storage': 'uint8', 'load_in_4bit': True, 'load_in_8bit': False}
q_proj weight: Params4bit (401408, 1) torch.uint8 <- two 4-bit codes per byte: 896*896/2 = 401408
quant_state: {'blocksize': 64, 'quant_type': 'nf4', 'nested (double quant)': True, 'original shape': (896, 896), 'compute dtype': 'torch.bfloat16'}
absmax of the block scales: (12544,) torch.uint8 -> 896*896/64 = 12544 blocks; second level: (49,) torch.float32
```

The weight is stored as a `Params4bit` of 401,408 bytes (896 x 896 / 2), the block size is 64, and there are 12,544 block scales stored as bytes plus 49 float32 second-level constants (12,544 / 256). This is the paper's construction, readable off the object.

**Count the modules and the footprint, and compare with the prediction.**

```python
nlin = sum(1 for m in q.modules() if isinstance(m, bnb.nn.Linear4bit))
print(f"nf4 footprint {q.get_memory_footprint()/2**20:7.1f} MiB  Linear4bit modules {nlin}")
print("embedding dtype:", q.model.embed_tokens.weight.dtype, "| lm_head is", type(q.lm_head).__name__)
```

```text
bf16     footprint   942.3 MiB  perplexity on 512 tokens 8.624
nf4 dq=False footprint   430.4 MiB  perplexity 9.372  Linear4bit modules 168
nf4 dq=True  footprint   430.4 MiB  perplexity 9.360  Linear4bit modules 168
embedding dtype: torch.bfloat16 | embedding MiB: 259.7
lm_head is Linear | q_proj weight type: Params4bit (401408, 1)
```

168 modules is 24 layers x 7 matrices, so every block matrix was replaced; the embedding (259.7 MiB, tied with the head) stayed bfloat16 and `lm_head` stayed an ordinary `Linear`. `get_memory_footprint` reports 430.4 MiB for both settings, so it does not count the scales; the allocator does:

```text
double_quant=False cuda memory_allocated after load:   451.9 MiB
double_quant=True  cuda memory_allocated after load:   436.3 MiB
```

Predicted 451.7 and 435.8 MiB; measured 451.9 and 436.3. The 15.6 MiB that double quantization saves is the float32 scales (357,826,560 / 64 x 4 bytes = 21.3 MiB) shrunk to bytes. The perplexity row (512 tokens of this repository's `README.md`, one short text, so a rough check only) went from 8.624 in bfloat16 to 9.372 and 9.360 in NF4: quantization costs quality, about 8.7% on perplexity here, which is what the adapter is meant to recover.

**Check the real weights, not the Gaussian assumption.** The paper says pretrained weights are mostly normal (Appendix F). The program of Section 4 used a perfect Gaussian. Qwen's real tensors:

```text
tensor                                       std  max/std kurtosis  NF4 b64 int4 b64 NF4 b4096   (relative RMS error)
model.layers.0.self_attn.q_proj.weight    0.0677     18.5    23.43   0.0966   0.1151    0.1688
model.layers.0.mlp.down_proj.weight       0.0185     16.8     4.58   0.0950   0.1101    0.1393
model.layers.12.mlp.up_proj.weight        0.0195     20.1     4.14   0.0946   0.1091    0.1406
model.layers.23.self_attn.v_proj.weight   0.0259      9.7     5.02   0.0985   0.1213    0.1651
```

They are heavier-tailed than a Gaussian (kurtosis 4 to 23, a Gaussian is 3; the largest weight is 10 to 20 standard deviations out). Block-wise NF4 still beats evenly spaced 4-bit at block 64 (about 0.095 against 0.11 to 0.12 relative RMS error) and block 64 beats block 4096 by a wide margin, consistent with the toy. The error is about 9.5% of the weight's standard deviation, which is not small.

**What `prepare_model_for_kbit_training` does.**

```text
before prepare_model_for_kbit_training: {'Parameter bfloat16': 122, 'Params4bit uint8': 168}
after prepare_model_for_kbit_training:  {'Parameter float32': 122, 'Params4bit uint8': 168}
```

All 122 non-quantized parameters (embeddings, norms, biases) were cast from bfloat16 to float32. That is a memory cost: the weights on the GPU after wrapping were 730 MiB, against 436 MiB right after loading. Skipping the helper keeps them in 16 bits but you then own the numerical stability.

**One training step, 16-bit LoRA against QLoRA** (batch 8 x 128 tokens, r=16 on all linear layers, 8,798,208 trainable parameters in both):

```text
lora16 trainable 8,798,208 | weights on GPU 984 MiB
lora16 peak 5141 MiB | step seconds [18.58, 0.68, 0.59, 0.64, 0.58, 0.45] | median of last 4: 0.58s
qlora trainable 8,798,208 | weights on GPU 730 MiB
qlora peak 5359 MiB | step seconds [5.9, 0.94, 1.19, 0.88, 1.02, 0.83] | median of last 4: 0.88s
```

On this model QLoRA used **more** peak memory than 16-bit LoRA (5,359 against 5,141 MiB) and ran about 1.5 times slower per step (0.88 s against 0.58 s). The base saved only 500 MiB of weights, the float32 casts and dequantization buffers cost some of that back, and activations (about 4 GB of the peak) were identical. This is not a failure of QLoRA, it is the arithmetic of Section 3 on a model whose weights are already small: the technique pays when the frozen weights dominate memory. Do the computation before choosing it.

---

## Going deeper: why NF4, what the paper measured, and what it did not

**Why quantiles.** Evenly spaced levels waste resolution: weights are concentrated near zero and the outer levels are rarely used. A quantile quantizer puts equal probability mass in each bin, which the paper calls "information-theoretically optimal" for the distribution. Quantiles of a real tensor are expensive to estimate and noisy at the tails, so the paper uses the fact that after dividing by a block's absolute maximum the weights are, approximately, one fixed distribution, and computes the quantiles of a standard normal once. The paper's Table 2 compares data types by mean perplexity over OPT, BLOOM, LLaMA and Pythia models of 125M to 13B parameters: Int4 34.34, Float4 (E2M1) 31.07, Float4 (E3M0) 29.48 and NF4 with double quantization 27.41. Lower is better and NF4 is clearly the best of the four at the same 4 bits; the toy run reproduces the direction, not the magnitude.

**Does it match 16-bit fine-tuning?** The paper tests this three ways. Table 3 compares 16-bit full fine-tuning (BF16), 16-bit LoRA, and QLoRA with Int8, FP4 and NF4 with double quantization, on RoBERTa-large (GLUE accuracy) and T5 models from 80M to 11B (Super-NaturalInstructions, RougeL). For T5-3B the scores are 54.3 (BF16 full), 55.4 (LoRA BF16), 56.5 (Int8), 55.6 (FP4) and 55.3 (NF4 with double quantization); for T5-780M they are 48.0, 47.1, 45.4, 47.5 and 47.7. On RoBERTa-large the table gives 88.6 for BF16, 88.8 for LoRA, 88.8 for Int8 and 88.6 for FP4, and has no entry for NF4. Differences of a point or two in either direction, in no consistent order, are what the authors summarise as: "the performance lost due to the imprecise quantization can be fully recovered through adapter finetuning after quantization". Table 4 then repeats the comparison on LLaMA 7B to 65B with MMLU after Alpaca and FLAN v2 and reports that NF4 with double quantization "fully recovers the 16-bit LoRA MMLU performance" while FP4 lags the 16-bit LoRA baseline by about one percentage point. These are the paper's numbers, on its tasks and hyperparameters; I did not reproduce them. Module 14 runs 16-bit LoRA and QLoRA side by side on one small task with the same seed so you can see the size of the gap in your own setting.

**What the adapter has to repair.** The perplexity row above (8.624 to 9.360 for the same weights, one text) and the 9.5% relative weight error say the quantized base is a different, slightly worse model. The adapter trains on top of that base, so the adapter file belongs to the quantized base it was trained against. Merging it into a different version of the base (for example the 16-bit original) gives a model the adapter was never trained against; whether that is acceptable is something to measure on your data before shipping. The same caution applies in the other direction: merging into the 4-bit weights requires re-quantizing the sum, which adds a second rounding on top of the first.

**Memory is dominated by something other than the adapter.** The paper's own breakdown (Section 2 and Appendix G) for a 7B model at batch size 1: the 4-bit base takes 5,048 MB, LoRA input gradients 567 MB (reduced to 18 MB per sequence with gradient checkpointing), and the LoRA parameters 26 MB. That is why the paper says reducing the number of adapter parameters aggressively "yields only minor memory benefits", and why it puts adapters on every linear layer. My step measurement shows the other side of the same fact: at 0.5B parameters with a 152k vocabulary, activations dominate and QLoRA's 500 MiB saving is invisible in the peak.

**Paged optimizers.** The paper's mechanism is NVIDIA unified memory: optimizer state pages are evicted to CPU RAM when the GPU runs out of memory and brought back for the update step. The authors say paging only matters "when processing mini-batches with long sequence lengths, which is rare", did not give hard measurements, and report that for 65B models on 48 GB GPUs at batch size 16 paged optimizers "provide the same training speed as regular optimizers". I did not exercise paging here: this model never ran out of memory in a way I could attribute to optimizer state. Treat it as an insurance mechanism against rare spikes.

**Speed.** Dequantizing weights at every layer in every forward and backward pass is extra work. In my single run the median step was 0.88 s against 0.58 s for 16-bit LoRA, about 1.5 times, on a model small enough that the GPU is not saturated. The ratio will differ on other hardware and sizes. Measure step time on your target, because the memory you save is paid for in throughput.

**What the library checks and what it does not.** The module count of 168 matched 24 x 7. In this version, GPT-2 (whose attention and MLP matrices are `Conv1D` layers) was also converted: 48 modules, and its footprint went from 237.4 to 191.2 MiB, a small reduction because GPT-2's 50,257 x 768 embedding stays in 16 bits. An older write-up that says such layers are skipped describes a different tool or version; the habit that survives is to count the replaced modules and the footprint after loading, since a library that skips a layer type will not necessarily tell you.

---

## Hands-on lab: rebuild NF4, predict the memory, read a quantized model, measure a step

**Goal.** By the end you will have rebuilt the NF4 codebook and matched it to the paper, predicted the memory of a 4-bit model and checked the prediction on a real GPU load, and compared one training step of LoRA and QLoRA on the same data.

**Setup.** Steps 1 and 2 are the standard-library programs of Section 4 (Run button). Steps 3 and 4 need `pip install torch transformers peft bitsandbytes` and a CUDA GPU with about 6 GB (step 3 also works on CPU for the single-matrix part). Versions are in Section 5.

### Step 1: Rebuild NF4

Run `nf4_from_scratch.py`. Find (a) the largest gap between your table and the paper's, (b) the NF4 and uniform errors at block 64, and (c) the error of the 63 neighbours of the outlier at block 64 against block 16,384.

Expected: gap 1.1e-07; 0.00181 and 0.00200; 0.00191 against 0.00986.

### Step 2: Predict the memory

Run `qlora_memory.py`. Write down the predicted Qwen2.5-0.5B size with double quantization before you look at Step 3: 435.8 MiB.

### Change one thing and predict

In `qlora_memory.py`, change the default `block=64` to `block=128` in `bits_per_weight`. **Before you run it**, predict the bits per weight with and without double quantization. Is the saving from double quantization larger or smaller than at block 64?

<details>
<summary>Answer</summary>

Without double quantization: 4 + 32/128 = 4.25. With it: 4 + 8/128 + 32/(128 x 256) = 4.0635. The saving is 0.1865 bits, against 0.373 at block 64: it halves, because the scales are half as many and so there is less to compress. The price of the larger block is a larger error, as the toy showed (block 256 had higher error than block 64). A block size is a trade between bits and accuracy, and 64 is the paper's choice.
</details>

### Step 3: Read a quantized model

Load `Qwen/Qwen2.5-0.5B` in 4-bit with the configuration of Section 5 and check: (a) 168 `Linear4bit` modules, (b) `q_proj.weight` is a `Params4bit` of 401,408 bytes with block size 64, (c) `torch.cuda.memory_allocated` after loading is about 436 MiB with double quantization and about 452 MiB without, and (d) the embedding is still bfloat16.

### Step 4: One step each

Run the 16-bit LoRA step and the QLoRA step of Section 5 on your GPU with the same batch. Record the peak memory and the median step time. Then change the batch size from 8 to 2 and run both again.

### Stretch

Compute, with `qlora_memory.py` extended to `Meta-Llama-3-8B` at all-linear r=16, the QLoRA base-plus-adapter memory and the 16-bit LoRA base-plus-adapter memory, and decide what batch size and sequence length leave room for activations on a 12 GB card. State which of your inputs are measured and which are assumed. No solution is given.

### What you should have noticed

NF4 is a table of 16 numbers plus a scale per block of 64, and everything else (4.127 bits, the two-level scales, the dequantize-to-bfloat16 forward pass) follows from it. On a 0.5B model QLoRA did not reduce peak memory and made steps slower; the saving is real when the weights are the biggest item, which is why the paper's headline is a 65B model on a 48 GB card.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: You switched a fine-tune to 4-bit and the job still runs out of memory at the same batch size. What do you check?</b></summary>

First the arithmetic: how much of the model is the embedding and output head (2.10 GB for Llama-3-8B, 37% of its 4-bit base) and how big are the activations at your batch size, sequence length and vocabulary? In my 0.5B test the 4-bit base saved about 500 MiB while activations were about 4 GB, so the peak went up. Then check that the quantization really happened: count `Linear4bit` modules (168 expected for Qwen2.5-0.5B) and print `torch.cuda.memory_allocated()` right after loading. Then lower batch size or sequence length, or enable gradient checkpointing.
</details>

<details>
<summary><b>Checkpoint 2: After <code>prepare_model_for_kbit_training</code> the model uses more memory than right after loading. Is something wrong?</b></summary>

No, this is what the helper does: it cast all 122 non-quantized parameters from bfloat16 to float32 (the weights on the GPU went from 436 MiB to 730 MiB with the adapter added). Print a census of parameter types before and after, as in Section 5. If you need the memory back, keep the embeddings in 16 bits and manage numerical stability yourself, then check the loss curve for NaN or divergence in the first hundred steps.
</details>

<details>
<summary><b>Checkpoint 3: The QLoRA model you trained scores a little below the 16-bit LoRA model on your held-out set. Is that expected, and how do you tell noise from loss?</b></summary>

A small gap is plausible: the base itself is worse (perplexity 8.624 to 9.360 on my text, weight error near 9.5% of the standard deviation), and the paper reports parity on its tasks, not guaranteed parity on yours. To tell noise from loss, run both with several seeds on the same data and compare the mean and spread on a held-out set, as in Module 14. Do not compare one run of each. If the gap is real and matters, options are a higher adapter capacity (all linear layers, more rank), 8-bit instead of 4-bit, or the 16-bit base if it fits.
</details>

---

## Key takeaways

- **What is QLoRA?** LoRA on a frozen base stored in 4-bit NF4 with double-quantized block scales and dequantized to bfloat16 for each matrix multiply, with gradients computed only for the 16-bit adapter.
- **What is NF4?** A 16-level code whose levels are quantiles of a normal distribution, including an exact zero; I rebuilt it from the recipe and matched the paper's Appendix E to 1.1e-07.
- **How many bits per weight?** 4.5 with float32 block scales (block 64), 4.127 with double quantization by the paper's formula 4 + 8/64 + 32/(64 x 256), and 4.1348 measured on a 1M-weight matrix with this library version.
- **Why a block of 64?** One outlier then only damages its own block: the neighbours' error was 0.00191 at block 64 and 0.00986 when one scale covered 16,384 weights.
- **Where is the saving?** In the frozen weights: Llama-3-8B goes from 16.06 GB to 5.70 GB (2.8x, not 3.9x, because 2.10 GB of embeddings and head are assumed to stay 16-bit, as they did for Qwen), and the paper's 65B base falls from 130 GB to 33.5 GB.
- **What does it cost?** Quality (Qwen2.5-0.5B perplexity 8.624 to 9.360 on one short text) and time (0.88 s against 0.58 s per step on this laptop GPU), and on a 0.5B model no peak-memory saving at all (5,359 against 5,141 MiB).
- **How do you check that it worked?** Count the `Linear4bit` modules (168 for 24 layers x 7 matrices), read `quant_state` (block size 64, nested True), compare `torch.cuda.memory_allocated` with your prediction (436.3 against 435.8 MiB).

## Glossary: terms in one line

- **quantization**: storing numbers with fewer bits, trading precision for memory.
- **NF4 (4-bit NormalFloat)**: a 4-bit data type whose 16 levels are quantiles of a standard normal.
- **absmax scaling**: dividing a block of weights by its largest absolute value so they fit the range [-1, 1].
- **block size**: the number of weights that share one scale; 64 in QLoRA.
- **double quantization**: quantizing the block scales themselves to save 0.373 bits per weight.
- **compute dtype**: the precision (bfloat16) to which weights are dequantized for the matrix multiply.
- **paged optimizer**: an optimizer whose state can spill from GPU to CPU memory through unified memory.
- **Params4bit**: the `bitsandbytes` parameter type that stores packed 4-bit codes and a `quant_state`.
- **frozen base**: the pretrained weights that receive no gradient updates during adapter training.

---

## Further Reading & Sources

- [QLoRA: Efficient Finetuning of Quantized LLMs (Dettmers et al., 2023)](https://arxiv.org/abs/2305.14314) - Section 3 (NF4, double quantization, paged optimizers, equation 5), Section 4 (Tables 2, 3 and 4), Appendix E (the NF4 values), Appendix G (memory footprint).
- [LoRA: Low-Rank Adaptation of Large Language Models (Hu et al., 2021)](https://arxiv.org/abs/2106.09685) - the adapter that QLoRA trains.
- [LLM.int8(): 8-bit Matrix Multiplication for Transformers at Scale (Dettmers et al., 2022)](https://arxiv.org/abs/2208.07339) - the 8-bit method and the outlier analysis that preceded NF4; Module 15 uses it.
- [Hugging Face PEFT documentation](https://huggingface.co/docs/peft/main/en/package_reference/lora) - LoRA options, `all-linear`, merging.
- [Qwen2.5-0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B) - the model loaded and measured above.

---

## Next

[Module 14: Running a Real Fine-Tune](../14-running-a-real-fine-tune/README.md)
