# Module 15: Quantization: INT8, INT4 and GGUF

**Episode 16** · [Quantization explained with FP32, FP16, INT8 and INT4](../../22-model-compression-and-on-device-inference/01-weight-quantisation-in-depth/README.md). Trace one weight, a missed decision and the memory cost of a chat.

> **Difficulty**: Intermediate to Advanced | **Estimated Time**: 75m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Quantization:**
> **A quantized weight is a small integer times a scale that is shared with its neighbours, and everything interesting is in who shares the scale.** One scale for a whole tensor is cheap and fragile, one per row is better, one per block of 32 weights costs half a bit more per weight and holds up at 4 bits. Activations are harder than weights because a few feature dimensions are huge. A GGUF file is the container that stores such blocks with their scales, plus the metadata a runtime needs. Always measure the damage on text you care about, because a format that is fine at 8 bits can collapse at 4.

**The question this lesson answers:** after a model is trained, how do you shrink it to 8 or 4 bits per weight, what exactly is stored in a block format like Q4_0 or in a GGUF file, which choices (scale granularity, outliers, mixed types) decide the quality you keep, and how do you measure the memory saved and the quality lost on a real model? You should leave able to quantize a block by hand, to read a GGUF file's tensor table, to compute bits per weight from a format's structure, and to design a before-and-after test.

---

## 1. Visual Mental Models: A Scale per Group, and a File Around It

**Step 1: quantizing and dequantizing one block**

```mermaid
flowchart TD
    W["32 weights in 16 or 32 bits"] --> S["Pick a scale d<br/>from the block's largest value"]
    S --> Q["Divide and round<br/>to small integers"]
    Q --> P["Store d and the integers<br/>Q4_0: 2 + 16 bytes"]
    P --> D["Dequantize: integer times d<br/>approximate weights"]
```

**Step 2: what one GGUF file holds**

```mermaid
flowchart TD
    H["Header<br/>magic GGUF, version 3, counts"] --> K["Metadata key-value pairs<br/>architecture, sizes, tokenizer"]
    K --> T["Tensor table<br/>name, shape, type, offset"]
    T --> A["Padding to the alignment<br/>default 32 bytes"]
    A --> B["Tensor data<br/>blocks of scales and integers"]
```

**Step 3: the quality ladder you will measure**

```mermaid
flowchart TD
    F["16-bit or 32-bit weights<br/>reference"] --> E["8-bit block formats<br/>near lossless"]
    E --> G["4-bit block formats<br/>small but visible loss"]
    G --> C["4-bit with one scale<br/>per tensor, collapse"]
```

Quantization replaces each weight `w` by `d x q`, where `q` is an integer of a few bits and `d` is a scale shared by a group of weights. The group is the design choice. The QLoRA paper (Module 13) used 64 weights per scale for NF4. GGML's `Q4_0` and `Q8_0` use 32. The `K` formats (`Q4_K`, `Q6_K`) use super-blocks of 256 with their own quantized sub-scales. LLM.int8() (Dettmers et al., 2022) uses a scale per row of the weight and per column of the input, and sets aside a few outlier feature dimensions in 16-bit. GPTQ (Frantar et al., 2022) chooses the rounding by an optimisation that uses approximate second-order information, instead of rounding each weight to the nearest level.

GGUF is not a quantization algorithm. It is the file format that the llama.cpp ecosystem uses, defined in the `ggml` documentation: a header, key-value metadata, a table of tensors with a type for each, and the tensor data. The type is what says "this tensor is stored as `Q4_K` blocks". Because the type is per tensor, one file can mix formats, and the lab shows that the common `Q4_K_M` files do exactly that.

---

## 2. Reference: Block Formats and Their Real Cost

The bits per weight below are computed from the C structure definitions in `ggml-common.h` of the llama.cpp repository (`static_assert(sizeof(...) == ...)` lines I read this session), and checked against real files in Section 5.

| Type | Weights per block | Bytes per block | Layout | Bits per weight |
| :--- | ---: | ---: | :--- | ---: |
| F16 / BF16 | 1 | 2 | the number itself | 16 |
| **Q8_0** | 32 | 34 | fp16 scale + 32 int8 | 8.5 |
| **Q4_0** | 32 | 18 | fp16 scale + 16 bytes of nibbles | 4.5 |
| Q2_K | 256 | 84 | two fp16 super-scales, 16 bytes of 4-bit sub-scales, 64 bytes of 2-bit values | 2.625 |
| Q3_K | 256 | 110 | high bits 32, low bits 64, 12 bytes of scales, one fp16 | 3.4375 |
| **Q4_K** | 256 | 144 | two fp16 super-scales, 12 bytes of 6-bit scales and mins, 128 bytes of nibbles | 4.5 |
| Q5_K | 256 | 176 | as Q4_K plus 32 bytes of high bits | 5.5 |
| **Q6_K** | 256 | 210 | 128 low-nibble bytes, 64 high-bit bytes, 16 int8 scales, one fp16 | 6.5625 |

| Quantity | Value | How it is known |
| :--- | :--- | :--- |
| GGUF magic and version | `GGUF`, version 3 | ggml `docs/gguf.md` |
| Default tensor alignment | 32 bytes (`general.alignment`, a multiple of 8) | ggml `docs/gguf.md`; every offset in two real files was a multiple of 32 |
| File-type codes | MOSTLY_Q4_0 = 2, MOSTLY_Q8_0 = 7, MOSTLY_Q4_K_M = 15, MOSTLY_Q6_K = 18 | ggml `docs/gguf.md` |
| GPTQ on 175B models | about four GPU hours to 3 or 4 bits | GPTQ abstract |
| LLM.int8() outlier threshold | magnitude 6.0 | LLM.int8() Section 3.2 |

---

## 3. Worked Example: Will a 12-Billion-Parameter Model Fit?

> [!NOTE]
> **A constructed scenario, not a real incident.** The team and card are invented. The file sizes come from reading the header of an actual 12-billion-parameter instruction-tuned model in `Q4_K_M` format that is on this machine, with the program of Section 5. Only weights are counted.

**Setup (assumptions).** A team wants to serve a 12B-class model on one 12 GB GPU and asks what the weights alone need at each precision. The KV cache and activations come on top and are not computed here.

**Step 1: count the weights.** The GGUF tensor table of the file lists 667 tensors with 11,907,350,576 weights in total. In 16 bits that is 23.8 GB: it cannot fit.

**Step 2: read the real file.** The same table says how the weights are stored: 284 tensors are `Q4_K` (9,327,083,520 weights), 45 are `Q6_K` (2,579,496,960 weights), and 338 small tensors (770,096 weights, the norms) stay in float32. The data size of the table is 7,365,558,464 bytes, which is **4.9486 bits per weight on average**, not 4.5, because 22% of the weights sit in the 6.5625-bit `Q6_K`. The 7,381,384,864-byte file is that table plus the metadata (a large tokenizer vocabulary) and padding.

**Step 3: decide.** 7.37 GB of weights leaves 4.6 GB of a 12 GB card for the KV cache, activations and the runtime. A pure `Q4_0` of the same weights would be 11.9e9 x 4.5 / 8 = 6.70 GB: smaller by 0.67 GB and, as the perplexity table below suggests for a different model, a little worse. An 8-bit `Q8_0` would be 11.9e9 x 8.5 / 8 = 12.65 GB and would not fit. The mixture is a deliberate trade: spend extra bits on the tensors where errors hurt most and take 4.5 bits elsewhere.

**What the team should take away.** The decision is arithmetic on the tensor table, done before downloading anything: bits per weight is a property of the mixture, not of the name `Q4`, and the 4.95 bits of this file is the number to use. The quality side needs a measurement, and the next section builds one.

---

## 4. Runnable Python Example: The Formats Byte for Byte, and Where the Error Comes From

Two standard-library programs (Run button). The first implements GGML's `Q8_0` and `Q4_0` exactly as the reference code in `ggml-quants.c` does, packs real bytes, and measures size and error. The second compares scale granularities and shows what one outlier feature does to an 8-bit activation.

### Python (`ggml_blocks.py`)

```python
# ggml_blocks.py - GGML's Q8_0 and Q4_0 block formats, byte for byte, from the reference code in llama.cpp (ggml-quants.c).
import struct, random, math

QK = 32                                               # weights per block, for both formats
def roundf(v): return math.floor(v + 0.5) if v >= 0 else -math.floor(-v + 0.5)   # C roundf: half away from zero

def q8_0_quantize(x):                                 # returns one block: 2-byte fp16 scale + 32 int8 = 34 bytes
    amax = max(abs(v) for v in x)
    d = amax / 127
    inv = 1 / d if d else 0.0
    qs = [roundf(v * inv) for v in x]
    return struct.pack("<e", d) + struct.pack("<32b", *qs)

def q8_0_dequantize(block):
    d = struct.unpack("<e", block[:2])[0]
    return [d * q for q in struct.unpack("<32b", block[2:])]

def q4_0_quantize(x):                                 # 2-byte fp16 scale + 16 bytes of nibbles = 18 bytes
    amax, signed = 0.0, 0.0
    for v in x:
        if amax < abs(v): amax, signed = abs(v), v    # the value with the largest magnitude, sign kept
    d = signed / -8
    inv = 1 / d if d else 0.0
    nib = lambda v: min(15, int(v * inv + 8.5))
    packed = bytes(nib(x[j]) | (nib(x[j + 16]) << 4) for j in range(16))   # low nibble: weight j, high nibble: weight j+16
    return struct.pack("<e", d) + packed

def q4_0_dequantize(block):
    d = struct.unpack("<e", block[:2])[0]
    lo = [(b & 15) - 8 for b in block[2:]]; hi = [(b >> 4) - 8 for b in block[2:]]
    return [d * q for q in lo + hi]

rng = random.Random(0)
W = [rng.gauss(0, 0.02) for _ in range(32 * 512)]     # 16,384 weights, N(0, 0.02^2)
def run(quant, dequant, name):
    blocks = [quant(W[i:i + QK]) for i in range(0, len(W), QK)]
    back = [v for b in blocks for v in dequant(b)]
    rmse = (sum((a - b) ** 2 for a, b in zip(W, back)) / len(W)) ** 0.5
    nbytes = sum(len(b) for b in blocks)
    print(f"{name}: {len(blocks)} blocks x {len(blocks[0])} bytes = {nbytes:,} bytes -> {8 * nbytes / len(W):.2f} bits/weight, RMS error {rmse:.5f}, relative {rmse / 0.02:.4f}")
run(q8_0_quantize, q8_0_dequantize, "Q8_0")
run(q4_0_quantize, q4_0_dequantize, "Q4_0")
print(f"fp16 for comparison: {2 * len(W):,} bytes, 16.00 bits/weight")

x = W[:32]; b = q4_0_quantize(x)
print("\nfirst Q4_0 block:", b[:6].hex(), "... scale d =", struct.unpack('<e', b[:2])[0], "| weight 0:", f"{x[0]:+.5f}", "->", f"{q4_0_dequantize(b)[0]:+.5f}")
print("the block's largest-magnitude weight maps to nibble 0 (value -8):", max(x, key=abs), "->", (b[2 + x.index(max(x, key=abs)) % 16] >> (4 * (x.index(max(x, key=abs)) // 16))) & 15)
```

**Output:**

```text
Q8_0: 512 blocks x 34 bytes = 17,408 bytes -> 8.50 bits/weight, RMS error 0.00011, relative 0.0054
Q4_0: 512 blocks x 18 bytes = 9,216 bytes -> 4.50 bits/weight, RMS error 0.00172, relative 0.0858
fp16 for comparison: 32,768 bytes, 16.00 bits/weight

first Q4_0 block: 289e05dd5af7 ... scale d = -0.006011962890625 | weight 0: +0.01883 -> +0.01804
the block's largest-magnitude weight maps to nibble 0 (value -8): 0.04808238664597139 -> 0
```

Reading it. `Q8_0` costs 34 bytes per 32 weights, which is 8.5 bits, and loses 0.5% of the weights' standard deviation; `Q4_0` costs 18 bytes, 4.5 bits, and loses 8.6%: about sixteen times the error for about half the bytes. The scale of a `Q4_0` block is `max / -8` where `max` is the signed value of largest magnitude, so that value lands exactly on the lowest level, nibble 0, and the scale is negative when that value is positive (the printed `d` is negative, and the largest weight, +0.048, maps to nibble 0). The 4.5 comes from the structure: 16 bytes of nibbles plus a 2-byte scale per 32 weights. In the lesson's Python the packing order is the one in the reference code: the low nibble of byte `j` holds weight `j` and the high nibble holds weight `j + 16`.

<!-- play: genai-quant-block -->

### Python (`int8_schemes.py`)

```python
# int8_schemes.py - where 8-bit and 4-bit quantization loses accuracy: scale granularity, outliers, mixed precision.
import random, math

def quant_group(vals, bits, symmetric=True):
    """Quantize a group of values with one scale (and one zero point if asymmetric); return the dequantized values."""
    if symmetric:
        qmax = 2 ** (bits - 1) - 1
        s = max(abs(v) for v in vals) / qmax or 1.0
        return [max(-qmax, min(qmax, round(v / s))) * s for v in vals]
    lo, hi = min(vals), max(vals); levels = 2 ** bits - 1
    s = (hi - lo) / levels or 1.0
    return [round((v - lo) / s) * s + lo for v in vals]

def quant_matrix(W, bits, group, symmetric=True):
    """group = 'tensor', 'row', or an int block size along each row."""
    if group == "tensor":
        flat = quant_group([v for r in W for v in r], bits, symmetric); n = len(W[0])
        return [flat[i * n:(i + 1) * n] for i in range(len(W))]
    size = len(W[0]) if group == "row" else group
    return [sum((quant_group(r[i:i + size], bits, symmetric) for i in range(0, len(r), size)), []) for r in W]

def matvec(W, x): return [sum(a * b for a, b in zip(r, x)) for r in W]
def rel_err(a, b): return math.sqrt(sum((p - q) ** 2 for p, q in zip(a, b)) / sum(p * p for p in a))

rng = random.Random(3)
ROWS, COLS = 64, 256
W = [[rng.gauss(0, 0.02 * (1 + 4 * (i % 8 == 0))) for _ in range(COLS)] for i in range(ROWS)]   # every 8th row has 5x the scale
x = [rng.gauss(0, 1) for _ in range(COLS)]
y = matvec(W, x)

print("weights quantized, activations exact; relative error of y = W x (rows have different scales):")
print(f"{'scheme':<26}{'int8':>10}{'int4':>10}")
for label, group, sym in [("per tensor, symmetric", "tensor", True), ("per tensor, asymmetric", "tensor", False),
                          ("per row, symmetric", "row", True), ("block of 32, symmetric", 32, True)]:
    print(f"{label:<26}{rel_err(y, matvec(quant_matrix(W, 8, group, sym), x)):>10.5f}{rel_err(y, matvec(quant_matrix(W, 4, group, sym), x)):>10.4f}")

# Activation outliers (the LLM.int8() finding): one feature dimension is far larger than the rest
xo = x[:]; xo[17] = 25.0
yo = matvec(W, xo)
xq = quant_group(xo, 8)                                     # int8 for the activation vector, one scale for the whole vector
print("\nactivations quantized to int8, weights exact, one outlier feature (25.0 among values of size about 1):")
print(f"  one scale for the vector   : relative error {rel_err(yo, matvec(W, xq)):.5f}")
keep = {i for i, v in enumerate(xo) if abs(v) >= 6.0}       # the paper's outlier threshold, 6.0
rest = [0.0 if i in keep else v for i, v in enumerate(xo)]
xq2 = quant_group(rest, 8)
mixed = [xo[i] if i in keep else xq2[i] for i in range(COLS)]
print(f"  outliers kept in 16-bit    : relative error {rel_err(yo, matvec(W, mixed)):.5f}   ({len(keep)} of {COLS} features kept, |value| >= 6.0)")
```

**Output:**

```text
weights quantized, activations exact; relative error of y = W x (rows have different scales):
scheme                          int8      int4
per tensor, symmetric        0.02231    0.4074
per tensor, asymmetric       0.01771    0.3066
per row, symmetric           0.00645    0.1285
block of 32, symmetric       0.00537    0.1034

activations quantized to int8, weights exact, one outlier feature (25.0 among values of size about 1):
  one scale for the vector   : relative error 0.03643
  outliers kept in 16-bit    : relative error 0.00364   (1 of 256 features kept, |value| >= 6.0)
```

Reading it. The matrix is constructed so that every eighth row has five times the scale, the situation where one scale per tensor wastes levels on the small rows. Per-tensor int8 has a relative error of 2.2% in the output, per-row 0.65%, blocks of 32 0.54%. At 4 bits the same ordering holds at a much larger scale: 41% for a single scale, 12.9% per row and 10.3% per block of 32, so at 4 bits a single scale for the tensor is not usable. An asymmetric scheme (a zero point) helps a little for a single scale (1.8% against 2.2%) because it uses the range better, at the cost of storing a zero point. The last two lines are the LLM.int8() idea in miniature: one huge feature in the activation sets the int8 scale for the whole vector and the ordinary features lose resolution (error 3.6%); keeping the one feature whose magnitude is at least 6.0 in full precision and quantizing the rest cuts the error tenfold (0.36%). The matrix is a construction, so the numbers say how the mechanisms behave, not how big the effect is in a real model.

---

## 5. Practical CLI Workflows: Reading a GGUF File and Measuring the Damage

**Read a GGUF file's header and tensor table with the standard library.** The program (about 60 lines, `gguf_read.py`) follows the layout in the ggml documentation: magic, version, tensor and key counts, key-value pairs with the value-type codes 0 to 12, then for each tensor a name, dimensions, a type and an offset. It converts types to bytes with the block table of Section 2. Plain block because it needs a file:

```python
def read_gguf(path):
    with open(path, "rb") as f:
        magic, version, n_tensors, n_kv = struct.unpack("<4sIQQ", f.read(24))
        assert magic == b"GGUF", magic
        kv = {}
        for _ in range(n_kv):
            klen = struct.unpack("<Q", f.read(8))[0]; key = f.read(klen).decode()
            t = struct.unpack("<I", f.read(4))[0]; kv[key] = read_value(f, t)
        tensors = []
        for _ in range(n_tensors):
            nlen = struct.unpack("<Q", f.read(8))[0]; name = f.read(nlen).decode()
            nd = struct.unpack("<I", f.read(4))[0]; dims = struct.unpack(f"<{nd}Q", f.read(8 * nd))
            gt, off = struct.unpack("<IQ", f.read(12)); tensors.append((name, dims, gt, off))
        return version, kv, tensors
```

Run on the `nomic-embed-text-v1.5.Q4_K_M.gguf` file of an embedding model (137 million weights; the public repository is `nomic-ai/nomic-embed-text-v1.5-GGUF`), with `python -I gguf_read.py <file>`:

```text
nomic-embed-text-v1.5.Q4_K_M.gguf: GGUF v3, 112 tensors, 23 metadata keys, file 80.2 MiB
architecture: nomic-bert | file_type: 15 MOSTLY_Q4_K_M | quantization_version: 2
  nomic-bert.block_count = 12
  nomic-bert.embedding_length = 768
  nomic-bert.feed_forward_length = 3072
  nomic-bert.attention.head_count = 12
  nomic-bert.context_length = 2048
type   tensors         weights         bytes  bits/weight
Q4_K        43     101,297,664    56,979,936       4.5000
Q5_K        12      21,233,664    14,598,144       5.5000
Q6_K         6      14,155,776    11,612,160       6.5625
F32         51          39,936       159,744      32.0000
total      112     136,727,040    83,349,984       4.8769
tensor data offsets are multiples of 32: True
```

Every number of Section 2 shows up: the measured bits per weight of each type (4.5, 5.5, 6.5625) equal the structure sizes; the file type code 15 is `MOSTLY_Q4_K_M` as the spec lists; the 51 float32 tensors are biases and norms (39,936 weights, 0.03% of the model). The model is called "Q4_K_M" but its average is 4.877 bits per weight, because 12 of its tensors are `Q5_K` and 6 are `Q6_K`. The tensor names show which: all 12 `attn_qkv` tensors are `Q5_K` and `ffn_down` is `Q6_K` in 6 of 12 blocks. In the 12-billion-parameter file of Section 3 the same pattern appears: `attn_q`, `attn_k`, `attn_output`, `ffn_gate` and `ffn_up` are `Q4_K` in all 48 blocks, `ffn_down` is `Q6_K` in 24 blocks and `Q4_K` in the other 24, `attn_v` is `Q6_K` in 20 and `Q4_K` in 20, and the token embedding is `Q6_K`. I did not read the llama.cpp source that decides which tensors get which type, so this is what the files show, not a rule I can state.

**Measure the damage on a real model.** Weight quantization simulated on `Qwen/Qwen2.5-0.5B` (float32, CPU, torch 2.16.0+cpu, transformers 5.27.1): quantize and immediately dequantize every weight of the 168 block matrices, keep embeddings and norms exact, and compute the perplexity of the first 1,024 tokens of a technical Markdown document from this repository (`docs/ARCHITECTURE.md`). A pure-Python reference block of Section 4 matched the vectorised `Q8_0` and `Q4_0` code to a maximum difference of 0.00e+00.

```python
def q8_0(w):                                   # block of 32 along each row, ggml Q8_0 (fp16 scale)
    x = w.reshape(-1, 32); d = (x.abs().amax(1, keepdim=True) / 127).half().float()
    q = torch.where(d > 0, torch.round(x / d.clamp_min(1e-30)), torch.zeros_like(x)).clamp(-127, 127)
    return (q * d).reshape(w.shape)
def q4_0(w):                                   # block of 32, ggml Q4_0: scale = (value of largest magnitude) / -8
    x = w.reshape(-1, 32); idx = x.abs().argmax(1, keepdim=True); mx = x.gather(1, idx)
    d = (mx / -8).half().float(); inv = torch.where(d != 0, 1 / d, torch.zeros_like(d))
    q = torch.clamp(torch.floor(x * inv + 8.5), 0, 15) - 8
    return (q * d).reshape(w.shape)

for label, fn in [("Q8_0 (block 32)", q8_0), ("Q4_0 (block 32)", q4_0)]:
    m = copy.deepcopy(base)
    with torch.no_grad():
        for mod in m.model.layers.modules():
            if isinstance(mod, torch.nn.Linear): mod.weight.copy_(fn(mod.weight))     # 168 matrices, embeddings untouched
    print(f"{label:<28}{ppl(m):>12.3f}")
```

```text
weights                      bits/weight  perplexity
fp32 original                         32      45.820
per-tensor int8                        8      48.191
per-row int8                           8      45.999
Q8_0 (block 32)                      8.5      45.808
Q4_0 (block 32)                      4.5      51.437
NF4 (block 64)                       4.5      50.996
per-row int4                           4     101.987
per-tensor int4                        4     4121623616.914
```

Reading it. Per-tensor int8 costs 5% in perplexity, per-row int8 0.4%, block-32 `Q8_0` is indistinguishable from the original (45.808 against 45.820: the difference is below what one text can resolve, so read it as a tie). At 4 bits the block formats lose 12% (`Q4_0`) and 11% (NF4) while per-row int4 doubles the perplexity and per-tensor int4 destroys the model (perplexity 4.1e9, a model that has become noise). This is one model on one text, with the model's embeddings kept in float32: use it as an order of magnitude and re-run it on your data.

**Real 8-bit and 4-bit loads on the GPU** (torch 2.11.0+cu128, bitsandbytes 0.51.0, RTX PRO 500 laptop GPU, same text, bfloat16 compute):

```python
for label, cfg in [("int8 (LLM.int8, threshold 6.0)", BitsAndBytesConfig(load_in_8bit=True, llm_int8_threshold=6.0)),
                   ("nf4 + double quant", BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                                                             bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16))]:
    b0 = torch.cuda.memory_allocated()
    m = AutoModelForCausalLM.from_pretrained("Qwen/Qwen2.5-0.5B", quantization_config=cfg, device_map={"": 0}, use_kernels=False)
    print(f"{label:<31} allocated {(torch.cuda.memory_allocated()-b0)/2**20:7.1f} MiB  perplexity {ppl(m):.3f}")
```

```text
bf16        allocated   950.2 MiB  perplexity 45.822
int8 (LLM.int8, threshold 6.0)  allocated   602.2 MiB  perplexity 45.939  Linear8bitLt 168 Linear4bit 0
nf4 + double quant              allocated   436.3 MiB  perplexity 51.054  Linear8bitLt 0 Linear4bit 168
```

The library agrees with the simulation: 8-bit `LLM.int8()` loses 0.3% perplexity (45.939 against 45.822) and 4-bit NF4 loses 11% (51.054), against the simulated 50.996. The memory is 950 MiB, 602 MiB and 436 MiB, and 260 MiB of each quantized figure is the 16-bit embedding that was not quantized: this is why a small model saves less than the bits-per-weight ratio suggests.

---

## Going deeper: outliers, rounding, and what the formats hide

**Why 8 bits is easy for weights and hard for activations.** The simulation shows that per-row or block 8-bit weights are nearly lossless. Activations are the problem: the LLM.int8() paper reports that once a transformer reaches 6.7 billion parameters, large feature outliers "with magnitudes up to 20x larger than in other dimensions" appear in all layers, concentrated in a few hidden dimensions (150,000 outliers per sequence in only 6 feature dimensions at 6.7B). Zeroing those dimensions raised validation perplexity by 600 to 1,000%, although they are about 0.1% of the features. Its fix, mixed-precision decomposition, multiplies the outlier columns in 16-bit and the rest in int8, so that "more than 99.9% of values are multiplied in 8-bit", with a threshold of 6.0. My miniature reproduces the mechanism and the tenfold gain but not the scale of the phenomenon; the `bitsandbytes` int8 load above uses this scheme with `llm_int8_threshold=6.0` and loses 0.3% on a 0.5B model that is below the size where the paper's outliers emerge.

**Rounding to nearest versus choosing the rounding.** `Q4_0`, NF4 and the per-row schemes above all round each weight to the nearest level (RTN). GPTQ instead quantizes a layer's weights one after another and adjusts the not-yet-quantized weights to compensate for the error already made, using an approximation to second-order information from a small calibration set. Its abstract states that it can quantize models with 175 billion parameters in approximately four GPU hours, down to 3 or 4 bits per weight "with negligible accuracy degradation", and its language-generation experiments report for OPT-175B at 4 bits a loss of only 0.03 perplexity for GPTQ against 2.2 for RTN, and a collapse of RTN at 3 bits. I did not run GPTQ; the numbers are the paper's, on OPT and BLOOM. The relevance here is that RTN formats are what GGUF's `Q4_0` and `Q8_0` are, and that there is headroom from better rounding at 3 and 4 bits.

**Why the K formats exist.** `Q4_K` is a 256-weight super-block with eight sub-blocks, each with its own 6-bit scale and minimum (the header says "scales and mins, quantized with 6 bits"), and two fp16 super-scales: 144 bytes per 256 weights, the same 4.5 bits as `Q4_0`, with finer-grained scales. I derived the bit counts from the structure, not from a benchmark; I did not measure `Q4_K` accuracy against `Q4_0` here, so I make no claim about it beyond the layout. The same structure explains `Q6_K` at 6.5625 bits: 6-bit values plus 8-bit scales per 16 weights.

**Why the average is not the name.** A "Q4" file that stores the embedding and half of the `ffn_down` tensors at 6.5625 bits averages 4.95 bits. If you size memory from the nominal 4.5 bits of the K format you under-estimate by about 10%, and from the "4" in the name by about 19%. Compute from the tensor table, as the program does.

**Weights-only versus weights-and-activations, and speed.** Everything above quantizes weights and dequantizes them for the multiplication (a weight-only scheme). That saves memory and memory traffic. Decoding one token reads every weight once, so a rough upper bound on single-stream decode speed is memory bandwidth divided by the weight bytes: for the 7.37 GB file that is `B / 7.37` tokens per second for a bandwidth of `B` GB/s. As a pure illustration of the formula (not a measurement of any device), `B = 100, 500, 1000` gives about 13.6, 67.8 and 135.7 tokens per second as a ceiling. A 16-bit version of the same model moves 23.8 GB per token, so the ceiling is 3.2 times lower. Real speed depends on the kernels and on the KV cache; I did not benchmark generation speed here.

**What to measure.** Perplexity on a small text is a sensitive, cheap screen and it is what the papers use, but it is not your task. Quantize, then run the task test of Module 14 on the quantized model and compare exact match or whatever your acceptance metric is, on the same held-out set, with its sampling uncertainty (Module 17). If perplexity moves 11% and your task does not move, the 4-bit model is fine for that task, and if it does move, try a higher-bit mixture before giving up on quantization.

---

## Hands-on lab: quantize a block by hand, read a GGUF table, measure the damage

**Goal.** By the end you will have quantized and dequantized blocks in the GGML formats and checked their size, compared scale granularities at 8 and 4 bits, read the tensor table of a real GGUF file and computed its true bits per weight, and measured the perplexity cost of 8-bit and 4-bit weights on a real model.

**Setup.** Steps 1 and 2 are the standard-library programs of Section 4 (Run button). Step 3 needs any `.gguf` file (for example the public `nomic-embed-text-v1.5.Q4_K_M.gguf` from the Hugging Face Hub; use `python -I` on an untrusted file). Step 4 needs `torch`, `transformers` and `bitsandbytes` and a download of `Qwen/Qwen2.5-0.5B`; its 8-bit and 4-bit loads need a CUDA GPU.

### Step 1: Block formats

Run `ggml_blocks.py`. Find (a) the bytes per block of each format, (b) the relative error of each, and (c) which nibble the largest-magnitude weight of a `Q4_0` block gets.

Expected: 34 and 18 bytes; 0.0054 and 0.0858; nibble 0.

### Step 2: Scale granularity

Run `int8_schemes.py`. Find the int4 error with one scale for the tensor, one per row and one per block of 32, and the effect of keeping the outlier feature in 16 bits.

Expected: 0.4074, 0.1285, 0.1034; 0.03643 falling to 0.00364.

### Change one thing and predict

In `int8_schemes.py`, change `xo[17] = 25.0` to `xo[17] = 5.0`. **Before you run it**, predict whether the mixed-precision line will still improve on the plain int8 line, and by how much.

<details>
<summary>Answer</summary>

It will not improve at all. The outlier of 5.0 is below the 6.0 threshold, so `keep` is empty (the program prints 0 of 256 features kept) and both lines have the same error, 0.01150, which is smaller than the 0.0364 of the 25.0 case because the value that sets the scale is smaller. The decomposition only pays when a feature is far outside the rest, which is why the paper chose a threshold of 6.0 from the data rather than quantizing everything one way.
</details>

### Step 3: Read a real GGUF

Run the reader on a GGUF file. Check that (a) the file type code matches the name, (b) the bits per weight of each type equal the table in Section 2, (c) the total bits per weight is above the nominal 4.5 for a `Q4_K_M` file, and (d) all tensor offsets are multiples of 32.

### Step 4: Measure the damage

Quantize and dequantize the 168 block matrices of `Qwen/Qwen2.5-0.5B` with per-tensor int8, per-row int8, `Q8_0` and `Q4_0`, and measure the perplexity of 1,024 tokens of a text of your choice. Then load the model with `bitsandbytes` in 8-bit and in NF4 and compare the memory allocated and the perplexity with the simulation.

### Stretch

Pick a task of Module 14's kind and a held-out set of 100 examples. Decide which of `Q8_0`, `Q4_0` and NF4 you would accept for it and what exact-match drop you would tolerate, then write down how many examples you would need to tell a 3-point drop from noise. No solution is given.

### What you should have noticed

Eight bits are almost free when the scale is per row or per block, and four bits are not free at all but are usable only when the scale is per block. The number in the format's name is not what the file costs, and the perplexity table is an order of magnitude for one model and one text, not a law.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: A 4-bit file is much smaller than you computed from "4 bits per weight". What did you forget?</b></summary>

The scales and the mixture. `Q4_0` costs 4.5 bits because of its fp16 scale per 32 weights, and a `Q4_K_M` file in my test averaged 4.877 bits (a 137M-parameter model) and 4.949 bits (a 12B model) because some tensors are stored as `Q5_K` and `Q6_K` and the norms stay float32. Read the tensor table of the actual file and sum `weights / block x bytes per block` per type, as `gguf_read.py` does, instead of multiplying the parameter count by the number in the name.
</details>

<details>
<summary><b>Checkpoint 2: After quantizing to 4 bits, perplexity is acceptable but your task accuracy dropped several points. Which number do you trust?</b></summary>

The task number, measured on a held-out set with an uncertainty estimate. Perplexity averages over every token of a general text and your task depends on a few specific tokens, so the two can move differently. Re-run the same acceptance test you used for the 16-bit model on the quantized one, with the same examples, and look at the failures; then try a higher-bit mixture (`Q5_K` or `Q6_K`), a smaller block, or 8-bit for the layers that matter before dropping quantization.
</details>

<details>
<summary><b>Checkpoint 3: One quantization run produced a model that outputs garbage, and another run with the same bit width is fine. What differs?</b></summary>

Almost certainly the granularity of the scale. In the perplexity table, 4-bit with one scale per tensor gave a perplexity of 4.1e9 (noise) while 4-bit with one scale per 32 or 64 weights gave 51, and per-row sat between at 102. Check how many weights share a scale, whether any tensor has a few huge values (the real Qwen tensors had maximum values 10 to 20 standard deviations out), and whether the library kept sensitive tensors (embeddings, output head) in a higher precision. A quick screen is to compute the relative error of each tensor's round trip and look at the worst ones.
</details>

---

## Key takeaways

- **What is quantization?** Replacing each weight by a small integer times a scale shared by a group, so that the group's weights cost a few bits each plus a share of the scale.
- **What does a `Q4_0` block contain?** One fp16 scale and 16 bytes of nibbles for 32 weights: 18 bytes, 4.5 bits per weight, with the scale chosen as the largest-magnitude value divided by -8.
- **Why does the size of the scale group matter?** At 4 bits with one scale for a constructed tensor the output error was 41%, per row 12.9%, per block of 32 10.3%; on Qwen2.5-0.5B per-tensor int4 gave a perplexity of 4.1e9 against 45.8 for the original.
- **How much do 8 and 4 bits cost on a real model?** On Qwen2.5-0.5B and one 1,024-token text: `Q8_0` 45.808 (a tie with 45.820), per-row int8 45.999, LLM.int8() 45.939, `Q4_0` 51.437, NF4 51.054 to 50.996; a single text, a single model, an order of magnitude only.
- **What is a GGUF file?** A header (magic, version 3, counts), key-value metadata, a tensor table with a type and offset per tensor, padding to a 32-byte alignment, and the tensor data; the type is per tensor so files mix formats.
- **Why is a "Q4_K_M" file not 4 bits per weight?** In the files I read it averaged 4.877 bits (nomic-embed, 136.7M weights) and 4.949 bits (a 12B model, 11.9B weights) because `Q5_K` and `Q6_K` tensors are mixed in.
- **What is the outlier problem?** A few activation features are far larger than the rest; keeping features of magnitude at least 6.0 in 16-bit and quantizing the rest cut the miniature's error from 3.6% to 0.36% and is the LLM.int8() method.

## Glossary: terms in one line

- **scale**: the number that multiplies the integers of a group to approximate the original weights.
- **block**: the group of weights that share one scale, 32 in `Q4_0` and `Q8_0`.
- **super-block**: a group of 256 weights in the K formats, holding sub-blocks with quantized scales.
- **RTN (round to nearest)**: quantizing each weight to its nearest representable level.
- **GPTQ**: a one-shot weight quantization method that adjusts remaining weights to compensate for earlier rounding.
- **outlier feature**: an activation dimension whose values are far larger than the others.
- **GGUF**: the file format with header, metadata, tensor table and tensor data used by llama.cpp.
- **file type**: the GGUF key `general.file_type` that names the overall scheme, such as `MOSTLY_Q4_K_M` (15).
- **weight-only quantization**: storing weights in low precision and dequantizing them for the multiplication.

---

## Further Reading & Sources

- [GGUF format specification (ggml, docs/gguf.md)](https://github.com/ggml-org/ggml/blob/master/docs/gguf.md) - header, key-value value types, tensor info, alignment, `general.file_type` codes, `ggml_type` numbers.
- [ggml-common.h and ggml-quants.c (llama.cpp)](https://github.com/ggml-org/llama.cpp/tree/master/ggml/src) - the `block_q4_0`, `block_q8_0`, `block_q4_K`, `block_q6_K` structures and the reference quantize and dequantize functions (read 2026-12-24).
- [LLM.int8(): 8-bit Matrix Multiplication for Transformers at Scale (Dettmers et al., 2022)](https://arxiv.org/abs/2208.07339) - outlier features, the 6.0 threshold, mixed-precision decomposition.
- [GPTQ: Accurate Post-Training Quantization for Generative Pre-trained Transformers (Frantar et al., 2022)](https://arxiv.org/abs/2210.17323) - one-shot second-order weight quantization, OPT-175B results against RTN.
- [QLoRA (Dettmers et al., 2023)](https://arxiv.org/abs/2305.14314) - NF4 and double quantization, Module 13.
- [nomic-ai/nomic-embed-text-v1.5-GGUF](https://huggingface.co/nomic-ai/nomic-embed-text-v1.5-GGUF) - the public repository of the small GGUF file read above.

---

## Next

[Module 16: When to Fine-Tune vs. Prompt vs. RAG](../16-when-to-fine-tune-vs-prompt-vs-rag/README.md)
