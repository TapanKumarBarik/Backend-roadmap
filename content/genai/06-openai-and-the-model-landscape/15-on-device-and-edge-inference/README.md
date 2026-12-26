# On-Device and Edge Inference

> **Difficulty**: Intermediate | **Estimated Time**: 80m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of On-Device Inference:**
> **On a device a model is a file, and three numbers decide whether it works: the file's bytes plus the KV cache (does it fit), the bytes read per token against the memory bandwidth (how fast), and the accuracy that the compression left on your task (how good).** Everything else, the runtime, the format and the chip, is a way to move those three numbers. This lesson reads a real quantised model file byte by byte, runs it on a CPU, and measures what each level of compression costs on a labelled task, so that you choose a format by measurement and not by the name on the file.

---

After this lesson you can read a GGUF file's header and tensor table with the standard library and say what each quantisation type costs in bits per weight; explain why a file called "4-bit" holds more than four bits per parameter; budget memory for weights and KV cache on a device before you download anything; run a quantised model on a CPU and compare its speed with the bandwidth ceiling of Lesson 14; measure how much accuracy 8-bit, 4-bit and 2-bit files lose on a labelled set of 872 reviews, and tell a real loss from noise; and say when a hybrid design (the device first, a hosted model as the fallback) is the better answer. All measurements are from this machine on 2026-12-26 (a laptop CPU with 16 threads and other work running at the same time, so the numbers show the shape and are not benchmarks). I did not run anything on a phone, a browser or a battery-powered device, and the lesson says where that limit matters. All documentation pages cited were opened the same day.

## 1. The question this lesson answers

Lesson 14 explained why a small model can be the right model. A model still has to get onto the machine that will run it, and that machine is not a data-centre GPU: a laptop with a few gigabytes free, a phone with a per-app memory limit, a browser tab, a device with no network. What exactly is on disk when you "download a quantised model"? What does the number in a name like Q4_K_M mean, and why is a 4-bit file bigger than four bits per parameter? How much memory does a given model need once its cache is counted, and how do you find out before you download it? How fast will it run, and what limits that speed? And what do you give up, measured on a task and not read from a model card, when you go from 8 bits to 4 to 2?

---

## 2. Visual Mental Models

### From a published checkpoint to tokens on a device

```mermaid
flowchart TD
    A["Checkpoint on the Hub: 16-bit weights"] --> B["Convert and quantise: one GGUF file"]
    B --> C["Memory-map the file on the device"]
    C --> D["Runtime reads weights block by block"]
    D --> E["Tokens at about bandwidth divided by bytes"]
```

Each arrow is a place where a number changes. The conversion (A to B) decides bits per weight, and so the bytes in the file and the accuracy that is left. Mapping the file (B to C) means the weights are not copied into a separate buffer: the operating system pages them in from the file as the runtime touches them. The runtime (C to D) decides which instructions do the arithmetic on the packed blocks. The last arrow is the memory-bound law of Lesson 14: each new token reads (nearly) all the weights once, so speed is the machine's memory bandwidth divided by the bytes read.

### Where a request runs: the device first, the hosted model as the fallback

```mermaid
flowchart TD
    R["Request"] --> F["Does it fit the local model and its memory budget?"]
    F -- "no" --> H["Hosted model"]
    F -- "yes" --> L["Local model answers with a confidence"]
    L -- "confident" --> K["Keep the local answer"]
    L -- "not confident" --> H
```

This is Lesson 14's cascade with a second reason to escalate: a request that cannot run locally at all (a prompt longer than the cache you can afford, a task the small model was never good at). What stays on the device is cheap, private and works offline; what leaves it is paid for in money and latency. Lesson 17 builds the router that makes this choice in code.

---

## 3. Worked Example: Which Model Fits a 2 GiB Budget?

> [!NOTE]
> **A constructed scenario, not a real incident.** The application, the memory budget and the context length are made up. The model sizes come from the Hub configurations read in Lesson 14, and the bits per weight come from the llama.cpp quantisation page (opened 2026-12-26) as described below.

**Setup.** A note-taking application wants to summarise a note on the device. It may use at most 2 GiB (2,048 MiB) of memory for the model, and a note plus its summary fits in 4,096 tokens. Four candidates are on the table: Qwen2.5-0.5B, Qwen2.5-1.5B, Qwen2.5-3B and SmolLM2-1.7B, each as 16-bit weights, as 8-bit (Q8_0) and as 4-bit (Q4_K_M).

**The formula.** Memory is weights plus KV cache. Weights are `parameters x bits per weight / 8`. The cache is `bytes per token x context`, where the bytes per token come from the model's configuration (layers, KV heads, head size), which Lesson 14 tabulated: 12,288 for Qwen2.5-0.5B, 28,672 for Qwen2.5-1.5B, 36,864 for Qwen2.5-3B and 196,608 for SmolLM2-1.7B. For the bits per weight I use the figures on the llama.cpp quantisation page: 16 for f16, 8.5008 for Q8_0 and 4.8944 for Q4_K_M. They are averages measured on Llama-3.1-8B, and I check them against that page's own size column in the first line of the output.

```python
MiB = 2**20
BUDGET = 2048 * MiB                  # a made-up memory budget for the model, in bytes
CONTEXT = 4096                       # tokens of context to leave room for

# parameters and KV-cache bytes per token (f16 cache), from the Hub configs read in Lesson 14
MODELS = {"Qwen2.5-0.5B": (494_032_768, 12_288), "Qwen2.5-1.5B": (1_543_714_304, 28_672), "Qwen2.5-3B": (3_085_938_688, 36_864), "SmolLM2-1.7B": (1_711_376_384, 196_608)}
# bits per weight of each format, as measured on Llama-3.1-8B by the llama.cpp quantize README (an average over all its tensors)
BPW = {"f16": 16.0, "Q8_0": 8.5008, "Q4_K_M": 4.8944}

# Sanity check on that README row: Llama-3.1-8B has 8,030,261,248 parameters (Lesson 12), and the README lists 4.58 GiB for Q4_K_M.
print(f"check: 8,030,261,248 x 4.8944 / 8 = {8_030_261_248 * 4.8944 / 8 / 2**30:.2f} GiB (README: 4.58 GiB)")
print()
print(f"{'model':<14}{'format':<8}{'weights':>9}{'KV @' + str(CONTEXT):>10}{'total':>9}  fits in {BUDGET // MiB} MiB?")
for name, (params, kv_per_token) in MODELS.items():
    for fmt, bpw in BPW.items():
        weights = params * bpw / 8
        kv = kv_per_token * CONTEXT
        total = weights + kv
        print(f"{name:<14}{fmt:<8}{weights / MiB:>7.0f}Mi{kv / MiB:>8.0f}Mi{total / MiB:>7.0f}Mi  {'yes' if total <= BUDGET else 'NO'}")
print()
# The formula assumes every weight is stored once at the average bits per weight. Compare it with two real files of the 0.5B model.
for fmt, real in (("Q4_K_M", 491_400_032), ("Q8_0", 675_710_816)):
    guess = MODELS["Qwen2.5-0.5B"][0] * BPW[fmt] / 8
    print(f"Qwen2.5-0.5B {fmt}: formula {guess:,.0f} bytes, real file {real:,} bytes, the file is {real / guess:.2f} times the formula")
```

**Output:**

```text
check: 8,030,261,248 x 4.8944 / 8 = 4.58 GiB (README: 4.58 GiB)

model         format    weights  KV @4096    total  fits in 2048 MiB?
Qwen2.5-0.5B  f16         942Mi      48Mi    990Mi  yes
Qwen2.5-0.5B  Q8_0        501Mi      48Mi    549Mi  yes
Qwen2.5-0.5B  Q4_K_M      288Mi      48Mi    336Mi  yes
Qwen2.5-1.5B  f16        2944Mi     112Mi   3056Mi  NO
Qwen2.5-1.5B  Q8_0       1564Mi     112Mi   1676Mi  yes
Qwen2.5-1.5B  Q4_K_M      901Mi     112Mi   1013Mi  yes
Qwen2.5-3B    f16        5886Mi     144Mi   6030Mi  NO
Qwen2.5-3B    Q8_0       3127Mi     144Mi   3271Mi  NO
Qwen2.5-3B    Q4_K_M     1801Mi     144Mi   1945Mi  yes
SmolLM2-1.7B  f16        3264Mi     768Mi   4032Mi  NO
SmolLM2-1.7B  Q8_0       1734Mi     768Mi   2502Mi  NO
SmolLM2-1.7B  Q4_K_M      999Mi     768Mi   1767Mi  yes

Qwen2.5-0.5B Q4_K_M: formula 302,249,247 bytes, real file 491,400,032 bytes, the file is 1.63 times the formula
Qwen2.5-0.5B Q8_0: formula 524,959,219 bytes, real file 675,710,816 bytes, the file is 1.29 times the formula
```

**Reading it.** The first line checks the source: 8,030,261,248 parameters at 4.8944 bits per weight is 4.58 GiB, the size the page lists, so the two numbers agree. In the table, the budget removes a different set of candidates in each format. At f16 only the 0.5B model fits. At Q8_0 the 1.5B model fits (1,676 MiB) and the 3B model does not (3,271 MiB). At Q4_K_M everything fits, but look at SmolLM2-1.7B: its weights are 999 MiB and its cache at 4,096 tokens is 768 MiB, so 43% of its memory is cache, against 11% for Qwen2.5-1.5B (112 of 1,013 MiB). The cache term is why the model with fewer parameters is not always the cheaper one to run, the point of Lesson 14's Step 2.

**What the formula gets wrong.** The last two lines compare it with real files of the 0.5B model. The Q4_K_M file is 1.63 times what the formula predicts (491,400,032 bytes against 302,249,247) and the Q8_0 file 1.29 times (675,710,816 against 524,959,219). The formula treats every weight as stored once at the average rate of an 8-billion-parameter model. A small model has a large embedding table (27.6% of Qwen2.5-0.5B, Lesson 14), and the file stores that table twice; Step 2 below shows where. So for a model under about a billion parameters, trust the file size on the Hub and not the formula. The scenario's answer, then, is a measurement: before choosing, read the sizes of the real files (Step 1), add the cache, and leave room for the runtime's own buffers, which I measured only for the 0.5B model (Step 4).

---

## 4. Runnable Python Example: Building and Reading a GGUF File

Two programs, both using only the standard library, so the Run button works. The first builds a tiny GGUF version 3 file in memory and parses it back, following the layout of the GGUF specification page I opened on 2026-12-26: the four bytes `GGUF`, a version, a tensor count and a metadata count, then the metadata, then a table with one entry per tensor (name, dimensions, type, offset), then padding up to the alignment (32 bytes unless the metadata says otherwise) and the tensor data. The block sizes in the program, bytes per block of weights for each type, are the ones the `gguf` Python package reports; Step 1 of the next section prints them. The weights are fake (a counter), because the point is the layout: the tensor table lets a reader find one tensor without reading the others.

```python
import struct

# Block sizes (weights per block, bytes per block), copied from the gguf package's GGML_QUANT_SIZES (printed in Section 5, step 1)
QUANT = {0: ("F32", 1, 4), 1: ("F16", 1, 2), 2: ("Q4_0", 32, 18), 8: ("Q8_0", 32, 34), 12: ("Q4_K", 256, 144), 14: ("Q6_K", 256, 210)}
ALIGN = 32

def gstr(s): b = s.encode(); return struct.pack("<Q", len(b)) + b
def kv(key, vtype, packed): return gstr(key) + struct.pack("<I", vtype) + packed

def tensor_bytes(dims, ttype):
    name, block, size = QUANT[ttype]
    n = 1
    for d in dims: n *= d
    assert n % block == 0
    return n // block * size

def build(tensors):
    """A tiny GGUF v3 file: header, three metadata entries, tensor infos, padding, tensor data."""
    meta = [kv("general.architecture", 8, gstr("toy")), kv("general.alignment", 4, struct.pack("<I", ALIGN)), kv("toy.context_length", 4, struct.pack("<I", 2048))]
    infos, offset, data = b"", 0, b""
    for name, dims, ttype in tensors:
        infos += gstr(name) + struct.pack("<I", len(dims)) + b"".join(struct.pack("<Q", d) for d in dims) + struct.pack("<I", ttype) + struct.pack("<Q", offset)
        nbytes = tensor_bytes(dims, ttype)
        padded = nbytes + (-nbytes) % ALIGN
        data += bytes([len(data) // 7 % 251] * nbytes) + b"\0" * (padded - nbytes); offset += padded
    head = b"GGUF" + struct.pack("<IQQ", 3, len(tensors), len(meta)) + b"".join(meta) + infos
    return head + b"\0" * ((-len(head)) % ALIGN) + data

def parse(buf):
    pos = 0
    def take(fmt):
        nonlocal pos; v = struct.unpack_from(fmt, buf, pos); pos += struct.calcsize(fmt); return v
    def string():
        nonlocal pos; (n,) = take("<Q"); s = buf[pos:pos + n].decode(); pos += n; return s
    assert buf[:4] == b"GGUF"; pos = 4
    version, n_tensors, n_kv = take("<IQQ")
    meta = {}
    for _ in range(n_kv):
        key = string(); (vt,) = take("<I")
        meta[key] = string() if vt == 8 else take("<I")[0]          # this toy writes only strings and uint32
    tensors = []
    for _ in range(n_tensors):
        name = string(); (nd,) = take("<I"); dims = take("<" + "Q" * nd); ttype, off = take("<IQ")
        tensors.append((name, dims, ttype, off))
    align = meta.get("general.alignment", 32)
    data_start = pos + (-pos) % align                                 # tensor data begins at the next aligned offset
    return version, meta, tensors, data_start

blob = build([("token_embd.weight", (64, 256), 1), ("blk.0.attn_q.weight", (256, 256), 8), ("blk.0.ffn_up.weight", (256, 512), 12), ("output_norm.weight", (256, 1), 0)])
version, meta, tensors, data_start = parse(blob)
print(f"file {len(blob):,} bytes, GGUF version {version}, metadata {meta}")
print(f"tensor data starts at byte {data_start} (an aligned offset: {data_start % ALIGN == 0})")
print(f"{'tensor':<22}{'shape':>12}{'type':>6}{'bytes':>9}{'bits/weight':>13}  first byte read by slicing the file")
total_w = total_b = 0
for name, dims, ttype, off in tensors:
    n = 1
    for d in dims: n *= d
    nb = tensor_bytes(dims, ttype)
    first = memoryview(blob)[data_start + off:data_start + off + nb][0]        # reading one tensor does not touch the others
    print(f"{name:<22}{str(dims):>12}{QUANT[ttype][0]:>6}{nb:>9,}{8 * nb / n:>13.3f}  {first}")
    total_w += n; total_b += nb
print(f"total {total_w:,} weights in {total_b:,} bytes = {8 * total_b / total_w:.3f} bits per weight on average")
assert data_start + sum(tensor_bytes(d, t) + (-tensor_bytes(d, t)) % ALIGN for _, d, t, _ in tensors) == len(blob)
```

**Output:**

```text
file 177,536 bytes, GGUF version 3, metadata {'general.architecture': 'toy', 'general.alignment': 32, 'toy.context_length': 2048}
tensor data starts at byte 384 (an aligned offset: True)
tensor                       shape  type    bytes  bits/weight  first byte read by slicing the file
token_embd.weight        (64, 256)   F16   32,768       16.000  0
blk.0.attn_q.weight     (256, 256)  Q8_0   69,632        8.500  163
blk.0.ffn_up.weight     (256, 512)  Q4_K   73,728        4.500  70
output_norm.weight        (256, 1)   F32    1,024       32.000  61
total 213,248 weights in 177,152 bytes = 6.646 bits per weight on average
```

Reading it. The file is 177,536 bytes, and the tensor data starts at byte 384, a multiple of 32. The four tensors cost 16, 8.5, 4.5 and 32 bits per weight, so the **average is 6.646**, not the 4.5 of the cheapest type: a file's bits per weight is an average over its tensors, and anything left at a high precision pulls it up. The 8.5 and 4.5 are not 8 and 4 because each block of weights also carries a scale: Q8_0 stores 32 weights in 34 bytes and Q4_K stores 256 in 144.

The second program shows why those scales exist. It quantises 4,096 made-up weights (mostly small, six large outliers whose sizes I chose) with symmetric absmax rounding, once with a single scale for the whole list and once with one scale per block of 32, and reports the error relative to the size of the weights. This is my own simplified scheme, not the exact algorithm of any GGML type.

```python
import random, math

random.seed(7)
# 4,096 made-up weights: mostly small, a few large "outliers" (the sizes are invented for the demo)
w = [random.gauss(0, 0.02) for _ in range(4096)]
for i in random.sample(range(4096), 6): w[i] = random.choice([-1, 1]) * random.uniform(0.3, 0.5)

def quantise(values, bits):
    """Symmetric absmax quantisation: one scale for the whole list, integers in -(2^(b-1)-1) .. 2^(b-1)-1."""
    top = 2 ** (bits - 1) - 1
    scale = max(abs(v) for v in values) / top
    return [round(v / scale) * scale for v in values]       # what you get back after storing the integers and the scale

def rms(xs): return math.sqrt(sum(x * x for x in xs) / len(xs))
def error(orig, back): return rms([a - b for a, b in zip(orig, back)]) / rms(orig)       # relative to the size of the weights

print(f"{'bits':>4}  {'one scale for all 4096':>23}  {'one scale per 32-block':>23}   (relative RMS error)")
for bits in (8, 4):
    whole = quantise(w, bits)
    blocks = [x for i in range(0, len(w), 32) for x in quantise(w[i:i + 32], bits)]
    print(f"{bits:>4}  {error(w, whole):>23.3f}  {error(w, blocks):>23.3f}")
bits_per_weight = lambda bits: bits + 16 / 32            # a 16-bit scale shared by 32 weights costs half a bit each
print(f"storage with a 16-bit scale per 32 weights: 8-bit -> {bits_per_weight(8)} bits/weight, 4-bit -> {bits_per_weight(4)} bits/weight")
```

**Output:**

```text
bits   one scale for all 4096   one scale per 32-block   (relative RMS error)
   8                    0.044                    0.008
   4                    0.699                    0.154
storage with a 16-bit scale per 32 weights: 8-bit -> 8.5 bits/weight, 4-bit -> 4.5 bits/weight
```

With one scale for everything, the six outliers set the scale, so the many small weights are rounded to a handful of levels: 4.4% error at 8 bits and **69.9% at 4 bits**, nearly as large as the weights themselves. With a scale per block of 32, an outlier only damages its own block: 0.8% and 15.4%. Paying half a bit per weight for the scales (a 16-bit scale per 32 weights) buys a factor of 5.5 in error at 8 bits and 4.5 at 4 bits. That is the trade behind every "block" quantisation format, and Step 3 of the next section uses real weights instead of made-up ones.

---

## 5. Practical CLI Workflows: Read, Run and Measure a Quantised Model

These ran on 2026-12-26 on a Windows laptop with an Intel Core Ultra 7 255H (16 threads), Python 3.12 in a virtual environment with `huggingface_hub` 2.8.0, `gguf` 0.19.0, `numpy` and `llama-cpp-python` 0.3.2. The model is the official `Qwen/Qwen2.5-0.5B-Instruct-GGUF` repository (Apache-2.0, not gated), which publishes the same model in nine GGUF files. The programs need those files and libraries, so they are plain blocks. Nothing here calls a paid or keyed service.

### Step 1: what the formats are, and what the files cost

First the block layouts as the `gguf` package reports them: how many weights share a block and how many bytes the block takes.

```python
from gguf import GGMLQuantizationType as T, GGML_QUANT_SIZES as SIZES
from importlib.metadata import version
print("gguf package", version("gguf"))
print(f"{'type':<7}{'weights per block':>18}{'bytes per block':>17}{'bits per weight':>17}")
for t in (T.F32, T.F16, T.Q8_0, T.Q6_K, T.Q5_K, T.Q5_0, T.Q4_K, T.Q4_0, T.Q3_K, T.Q2_K):
    n, b = SIZES[t]
    print(f"{t.name:<7}{n:>18}{b:>17}{8 * b / n:>17.4f}")
```

**Output:**

```text
gguf package 0.19.0
type    weights per block  bytes per block  bits per weight
F32                     1                4          32.0000
F16                     1                2          16.0000
Q8_0                   32               34           8.5000
Q6_K                  256              210           6.5625
Q5_K                  256              176           5.5000
Q5_0                   32               22           5.5000
Q4_K                  256              144           4.5000
Q4_0                   32               18           4.5000
Q3_K                  256              110           3.4375
Q2_K                  256               84           2.6250
```

The names split into two families. The older ones (`Q8_0`, `Q5_0`, `Q4_0`) use blocks of 32 weights. The newer "K" formats (`Q6_K`, `Q5_K`, `Q4_K`, `Q3_K`, `Q2_K`) use blocks of 256 weights, grouped internally into smaller pieces with their own scales; the bit counts here include all of that, which is why `Q4_K` is exactly 4.5 and not 4. `Q4_K_M` is not in the table because it is not a type: it names a *recipe* that assigns a type to each tensor, as the next step shows. The page of the llama.cpp quantisation tool says so in its own terms: without the `--pure` option the tool "can keep some tensors, such as embeddings or output tensors, at higher precision".

Now the sizes the Hub reports for the nine files of the repository.

```python
from huggingface_hub import HfApi

PARAMS = 494_032_768            # parameters of Qwen2.5-0.5B-Instruct, from the safetensors header (Lesson 12/14)
STORED = 630_167_424            # weights stored in the Q4_K_M file: its tensor table (Step 2) counts the tied embedding twice
info = HfApi().model_info("Qwen/Qwen2.5-0.5B-Instruct-GGUF", files_metadata=True)
print(f"{info.id}, licence {info.card_data.license}, gated: {info.gated}")
print(f"{'file':<34}{'bytes':>14}{'MiB':>9}{'bits / parameter':>18}{'bits / stored weight':>22}{'vs fp16':>9}")
files = sorted((s for s in info.siblings if s.rfilename.endswith(".gguf")), key=lambda s: s.size)
fp16 = next(s.size for s in files if "fp16" in s.rfilename)
for s in files:
    print(f"{s.rfilename:<34}{s.size:>14,}{s.size / 2**20:>9.0f}{8 * s.size / PARAMS:>18.2f}{8 * s.size / STORED:>22.2f}{s.size / fp16:>9.2f}")
```

**Output:**

```text
Qwen/Qwen2.5-0.5B-Instruct-GGUF, licence apache-2.0, gated: False
file                                       bytes      MiB  bits / parameter  bits / stored weight  vs fp16
qwen2.5-0.5b-instruct-q2_k.gguf      415,182,688      396              6.72                  5.27     0.33
qwen2.5-0.5b-instruct-q4_0.gguf      428,730,208      409              6.94                  5.44     0.34
qwen2.5-0.5b-instruct-q3_k_m.gguf    432,041,824      412              7.00                  5.48     0.34
qwen2.5-0.5b-instruct-q5_0.gguf      490,475,360      468              7.94                  6.23     0.39
qwen2.5-0.5b-instruct-q4_k_m.gguf    491,400,032      469              7.96                  6.24     0.39
qwen2.5-0.5b-instruct-q5_k_m.gguf    522,186,592      498              8.46                  6.63     0.41
qwen2.5-0.5b-instruct-q6_k.gguf      650,379,104      620             10.53                  8.26     0.51
qwen2.5-0.5b-instruct-q8_0.gguf      675,710,816      644             10.94                  8.58     0.53
qwen2.5-0.5b-instruct-fp16.gguf    1,266,425,696     1208             20.51                 16.08     1.00
```

Divided by the 494,032,768 parameters of the model, even the smallest file is 6.72 bits per parameter and `Q4_K_M` is **7.96**. Nothing is wrong with the file: the divisor is. The `fp16` file is 1,266,425,696 bytes, which at 2 bytes per weight is about 633 million weights and not 494 million, and the `Q4_K_M` header in Step 2 lists 630,167,424 stored weights. Dividing the file size by that count gives 16.08, 6.24 and 5.27 bits for `fp16`, `Q4_K_M` and `Q2_K`, close to what the types say. The gap between 494 million and 630 million is the embedding table (151,936 x 896 = 136,134,656 weights), which this model shares between input and output in PyTorch (Lesson 14, "tied") and which the GGUF stores twice. Two practical consequences: a "4-bit" file of a small model is much more than half a byte per parameter, and the sizes in a model card's table are the right thing to budget with, not a formula.

### Step 2: read a real GGUF header without downloading the model

A GGUF file starts with everything a reader needs, so the first 12 MiB of the 491 MB file are enough. The program asks the server for that byte range (an HTTP `Range` request), parses the metadata and the tensor table with the same code as Section 4 (extended with arrays, which the tokenizer needs), and totals the weights per type. It printed the 151,936-token list through `ascii()` because the Windows console cannot show every token.

```python
import struct, urllib.request, collections, sys
from gguf import GGMLQuantizationType as T, GGML_QUANT_SIZES as SIZES

FMT = {0: "<B", 1: "<b", 2: "<H", 3: "<h", 4: "<I", 5: "<i", 6: "<f", 7: "<?", 10: "<Q", 11: "<q", 12: "<d"}   # fixed-size metadata value types

def read_prefix(url, n):
    req = urllib.request.Request(url, headers={"Range": f"bytes=0-{n - 1}"})
    with urllib.request.urlopen(req) as r:
        return r.read(), int(r.headers["Content-Range"].split("/")[1])

def parse(buf):
    pos = 0
    def take(fmt):
        nonlocal pos; v = struct.unpack_from(fmt, buf, pos); pos += struct.calcsize(fmt); return v
    def string():
        nonlocal pos; (n,) = take("<Q"); s = bytes(buf[pos:pos + n]).decode("utf8", "replace"); pos += n; return s
    def value(vt):
        if vt == 8: return string()
        if vt == 9:
            (et,) = take("<I"); (n,) = take("<Q"); return [value(et) for _ in range(n)]
        return take(FMT[vt])[0]
    assert buf[:4] == b"GGUF"; pos = 4
    version, n_tensors, n_kv = take("<IQQ")
    meta = {}
    for _ in range(n_kv):
        key = string(); (vt,) = take("<I"); meta[key] = value(vt)
    tensors = []
    for _ in range(n_tensors):
        name = string(); (nd,) = take("<I"); dims = take("<" + "Q" * nd); ttype, off = take("<IQ"); tensors.append((name, dims, ttype, off))
    return version, meta, tensors, pos

url = sys.argv[1]
buf, total = read_prefix(url, 12 * 1024 * 1024)
version, meta, tensors, end = parse(buf)
print(f"{url.rsplit('/', 1)[-1]}: {total:,} bytes in the file; I read the first {len(buf):,}; GGUF version {version}; the header and tensor table end at byte {end:,}")
for k, v in meta.items():
    if isinstance(v, list): print(f"  {k}: list of {len(v):,} items, first {ascii(v[:3])}")
    else: print(f"  {k}: {v!r}"[:130])
kinds = collections.defaultdict(lambda: [0, 0, 0])
for name, dims, ttype, off in tensors:
    n = 1
    for d in dims: n *= d
    bs, ts = SIZES[T(ttype)]
    k = kinds[T(ttype).name]; k[0] += 1; k[1] += n; k[2] += n // bs * ts
print(f"\n{len(tensors)} tensors")
for name, (count, n, nbytes) in sorted(kinds.items(), key=lambda kv: -kv[1][2]):
    print(f"  {name:<5}{count:>4} tensors{n:>14,} weights{nbytes:>14,} bytes  {8 * nbytes / n:6.3f} bits per weight")
tot_n = sum(k[1] for k in kinds.values()); tot_b = sum(k[2] for k in kinds.values())
print(f"  all  {len(tensors):>4} tensors{tot_n:>14,} weights{tot_b:>14,} bytes  {8 * tot_b / tot_n:6.3f} bits per weight")
for name, dims, ttype, off in tensors:
    if name in ("token_embd.weight", "output.weight", "blk.0.attn_q.weight", "blk.0.attn_v.weight", "blk.0.ffn_down.weight", "blk.0.attn_norm.weight"):
        print(f"  {name:<24}{str(dims):>16}  {T(ttype).name}")
print("\nrow length (first dimension) against the quantisation type, matrices only:")
by = collections.defaultdict(collections.Counter)
for name, dims, ttype, off in tensors:
    if len(dims) == 2: by[dims[0] % 256 == 0][T(ttype).name] += 1
for ok in (True, False):
    print(f"  row length a multiple of 256: {ok!s:<5} -> {dict(by[ok])}")
```

**Output:**

```text
qwen2.5-0.5b-instruct-q4_k_m.gguf: 491,400,032 bytes in the file; I read the first 12,582,912; GGUF version 3; the header and tensor table end at byte 5,947,741
  general.architecture: 'qwen2'
  general.type: 'model'
  general.name: 'qwen2.5-0.5b-instruct'
  general.version: 'v0.1'
  general.finetune: 'qwen2.5-0.5b-instruct'
  general.size_label: '630M'
  qwen2.block_count: 24
  qwen2.context_length: 32768
  qwen2.embedding_length: 896
  qwen2.feed_forward_length: 4864
  qwen2.attention.head_count: 14
  qwen2.attention.head_count_kv: 2
  qwen2.rope.freq_base: 1000000.0
  qwen2.attention.layer_norm_rms_epsilon: 9.999999974752427e-07
  general.file_type: 15
  tokenizer.ggml.model: 'gpt2'
  tokenizer.ggml.pre: 'qwen2'
  tokenizer.ggml.tokens: list of 151,936 items, first ['!', '"', '#']
  tokenizer.ggml.token_type: list of 151,936 items, first [1, 1, 1]
  tokenizer.ggml.merges: list of 151,387 items, first ['\u0120 \u0120', '\u0120\u0120 \u0120\u0120', 'i n']
  tokenizer.ggml.eos_token_id: 151645
  tokenizer.ggml.padding_token_id: 151643
  tokenizer.ggml.bos_token_id: 151643
  tokenizer.ggml.add_bos_token: False
  tokenizer.chat_template: '{%- if tools %}\n    {{- \'<|im_start|>system\\n\' }}\n    {%- if messages[0][\'role\'] == \'system\' 
  general.quantization_version: 2

291 tensors
  Q5_0  133 tensors   387,989,504 weights   266,742,784 bytes   5.500 bits per weight
  Q8_0   13 tensors   137,510,912 weights   146,105,344 bytes   8.500 bits per weight
  Q6_K   12 tensors    52,297,728 weights    42,900,480 bytes   6.562 bits per weight
  Q4_K   12 tensors    52,297,728 weights    29,417,472 bytes   4.500 bits per weight
  F32   121 tensors        71,552 weights       286,208 bytes  32.000 bits per weight
  all   291 tensors   630,167,424 weights   485,452,288 bytes   6.163 bits per weight
  output.weight              (896, 151936)  Q8_0
  token_embd.weight          (896, 151936)  Q5_0
  blk.0.attn_norm.weight            (896,)  F32
  blk.0.ffn_down.weight        (4864, 896)  Q6_K
  blk.0.attn_q.weight           (896, 896)  Q5_0
  blk.0.attn_v.weight           (896, 128)  Q8_0

row length (first dimension) against the quantisation type, matrices only:
  row length a multiple of 256: True  -> {'Q6_K': 12, 'Q4_K': 12}
  row length a multiple of 256: False -> {'Q8_0': 13, 'Q5_0': 133}
```

Four things to read in it. **The file is self-contained.** The architecture, the layer count (24), the embedding size (896), the 14 attention heads, the 2 KV heads, the context length (32,768), the rotary base and the whole tokenizer, merges included, are inside the file, so a runtime needs nothing else; that is how one binary runs many model families. **The header is small.** The metadata and tensor table end at byte 5,947,741, 1.2% of the file, and most of that is the tokenizer. **A "Q4_K_M" file has five tensor types.** Of 291 tensors, 133 are `Q5_0`, 13 are `Q8_0`, 12 are `Q6_K`, 12 are `Q4_K` and 121 (the small normalisation vectors) are `F32`; only 24 tensors are in the 4-bit K type or its 6-bit sibling. The overall rate is **6.163 bits per weight**. **The mix follows the shape of the matrix.** Every matrix whose row length is a multiple of 256 (the K-type block size) got a K type, 24 of them; the other 146, whose rows have 896 values (3.5 blocks), got one of the older 32-weight types, `Q5_0` or `Q8_0`. I did not read the quantiser's source, so I report the correlation and not the rule: it is consistent with a fallback to blocks of 32 when 256 does not divide the row. The output projection (`output.weight`) is kept at `Q8_0`, 146 MB of the file, while the input embedding is `Q5_0`.

### Step 3: what the compression does to real weights

The toy of Section 4 used made-up weights. The next program reads four real tensors of Qwen2.5-0.5B-Instruct from its `model.safetensors` (bfloat16, read with a few lines of `struct` and `numpy`), quantises each with my simplified absmax scheme at 8 and 4 bits, with one scale per tensor and with one per 32 weights, and prints the relative RMS error. `max/rms` says how large the largest weight is compared with a typical one.

```python
import os, json, struct, numpy as np
os.environ["HF_HUB_OFFLINE"] = "1"
from huggingface_hub import hf_hub_download

path = hf_hub_download("Qwen/Qwen2.5-0.5B-Instruct", "model.safetensors")
def tensor(path, name):
    """Read one bfloat16 tensor straight from a .safetensors file: 8-byte header length, JSON header, raw bytes."""
    with open(path, "rb") as fh:
        (n,) = struct.unpack("<Q", fh.read(8)); head = json.loads(fh.read(n)); a, b = head[name]["data_offsets"]
        fh.seek(8 + n + a); raw = np.frombuffer(fh.read(b - a), dtype=np.uint16)
    assert head[name]["dtype"] == "BF16"
    return (raw.astype(np.uint32) << 16).view(np.float32).reshape(head[name]["shape"])    # bfloat16 is the top 16 bits of a float32

def relerr(w, back): return float(np.sqrt(np.mean((w - back) ** 2)) / np.sqrt(np.mean(w ** 2)))
def quant(w, bits, block):
    """Symmetric absmax quantisation with one scale per `block` consecutive weights (block=None: one for the whole tensor)."""
    top = 2 ** (bits - 1) - 1
    flat = w.reshape(-1, block) if block else w.reshape(1, -1)
    scale = np.abs(flat).max(axis=1, keepdims=True) / top
    return (np.round(flat / scale) * scale).reshape(w.shape)

print(f"{'tensor':<42}{'shape':>14}{'max/rms':>9}  {'8-bit whole':>11}{'8-bit/32':>10}{'4-bit whole':>13}{'4-bit/32':>10}")
for name in ("model.layers.0.self_attn.q_proj.weight", "model.layers.0.mlp.down_proj.weight", "model.layers.12.mlp.down_proj.weight", "model.embed_tokens.weight"):
    w = tensor(path, name)
    peak = float(np.abs(w).max() / np.sqrt(np.mean(w ** 2)))
    e = [relerr(w, quant(w, b, blk)) for b in (8, 4) for blk in (None, 32)]
    print(f"{name:<42}{str(tuple(w.shape)):>14}{peak:>9.1f}  {e[0]:>11.4f}{e[1]:>10.4f}{e[2]:>13.4f}{e[3]:>10.4f}")
```

**Output:**

```text
tensor                                             shape  max/rms  8-bit whole  8-bit/32  4-bit whole  4-bit/32
model.layers.0.self_attn.q_proj.weight        (896, 896)     18.4       0.0418    0.0059       0.5856    0.1080
model.layers.0.mlp.down_proj.weight          (896, 4864)     16.8       0.0381    0.0057       0.6631    0.1039
model.layers.12.mlp.down_proj.weight         (896, 4864)     24.1       0.0548    0.0058       0.8226    0.1044
model.embed_tokens.weight                  (151936, 896)     13.2       0.0300    0.0055       0.5395    0.1001
```

The outliers are real: the largest weight is 13 to 24 times the RMS weight. One scale per tensor gives 3% to 5.5% error at 8 bits and **54% to 82% at 4 bits**, so a per-tensor 4-bit format would destroy this model. One scale per 32 weights gives 0.55% to 0.59% at 8 bits and 10.0% to 10.8% at 4 bits, the same on all four tensors, which tells you the block size and not the tensor is what sets the error. A 10% relative error in every weight does not mean a 10% worse model, since errors partly cancel across a matrix product; whether it matters is a measurement, which Step 5 makes. The real formats also use smarter scale choices than absmax (for example a minimum value in the K types, and an optional importance matrix that the quantisation page mentions), so these numbers are an upper bound for this simple scheme, not a prediction for a GGML type.

### Step 4: run it on a CPU and compare with the ceiling

The program loads the `Q4_K_M` file with `llama-cpp-python`, feeds a 44-token chat prompt in one batch, decodes 64 tokens greedily three times for each of four thread counts, and reports the median.

```python
import sys, time, os, platform, statistics
import psutil, llama_cpp
from llama_cpp import Llama

path = sys.argv[1]; size = os.path.getsize(path)
print(f"llama-cpp-python {llama_cpp.__version__} | file {os.path.basename(path)} | {size:,} bytes | Python {platform.python_version()}")
PROMPT = "<|im_start|>system\nYou are Qwen, created by Alibaba Cloud. You are a helpful assistant.<|im_end|>\n<|im_start|>user\nExplain in plain words why a phone can run a small language model.<|im_end|>\n<|im_start|>assistant\n"
me = psutil.Process()
for threads in [int(a) for a in sys.argv[2:]] or (1, 4, 8, 16):
    rss0 = me.memory_info().rss
    t0 = time.perf_counter()
    llm = Llama(model_path=path, n_ctx=1024, n_threads=threads, verbose=False)
    load = time.perf_counter() - t0
    toks = llm.tokenize(PROMPT.encode(), add_bos=False, special=True)
    rates = []
    for rep in range(3):
        llm.reset()
        t0 = time.perf_counter(); llm.eval(toks); t_prompt = time.perf_counter() - t0   # the whole prompt in one batch
        t0 = time.perf_counter(); n = 0
        for t in llm.generate(toks, temp=0.0, reset=False):                              # greedy, one token per step
            n += 1
            if n == 64 or t == llm.token_eos(): break
        rates.append(n / (time.perf_counter() - t0))
    rate = statistics.median(rates)
    print(f"threads {threads:>2}: load {load:4.2f} s | resident +{(me.memory_info().rss - rss0) / 1e6:5.0f} MB | prompt {len(toks)} tokens {t_prompt:4.2f} s | decode {rate:5.1f} tokens/s (runs {min(rates):.1f}..{max(rates):.1f}) | {rate * size / 1e9:4.1f} GB/s of weights read")
    del llm
```

**Output:**

```text
llama-cpp-python 0.3.2 | file qwen2.5-0.5b-instruct-q4_k_m.gguf | 491,400,032 bytes | Python 3.12.14
threads  1: load 0.57 s | resident +  468 MB | prompt 44 tokens 0.36 s | decode  12.0 tokens/s (runs 11.9..13.0) |  5.9 GB/s of weights read
threads  4: load 0.61 s | resident +  464 MB | prompt 44 tokens 0.33 s | decode  16.8 tokens/s (runs 14.7..18.5) |  8.3 GB/s of weights read
threads  8: load 0.61 s | resident +  466 MB | prompt 44 tokens 0.42 s | decode  13.8 tokens/s (runs 13.2..15.2) |  6.8 GB/s of weights read
threads 16: load 0.64 s | resident +  465 MB | prompt 44 tokens 0.33 s | decode  12.8 tokens/s (runs 12.3..13.1) |  6.3 GB/s of weights read
```

The file loads in about 0.6 s and the process gains about 466 MB of resident memory, close to the size of the file (the wrapper maps the file by default; this measurement alone cannot tell a mapped file from a copy). Decode speed is **12 to 17 tokens per second**, against 9.4 for the same model in float32 under PyTorch in Lesson 14, for a quarter of the bytes. That is only 1.8 times faster, and the reason shows in the ceiling. The matrix-vector test of Lesson 14 gave 41.5 GB/s. Per token the runtime reads every tensor except the input embedding, which is only looked up for one row: 485,452,288 tensor bytes minus the 93,592,576 bytes of `token_embd.weight` is 391,859,712 bytes, so the ceiling is 41.5e9 / 391,859,712 = **106 tokens per second**. The best median, 16.8, is 16% of it (it reads 6.6 GB/s of weights), where the float32 PyTorch run reached 45%. Two things I can say and one I cannot. More threads did not help beyond 4 (16.8, then 13.8 and 12.8 tokens per second at 8 and 16), and the runs within each setting vary by up to 25%: other programs were using this machine, so treat the order as real and the digits as not. And the prompt of 44 tokens took 0.33 to 0.42 s, about 105 to 135 tokens per second, which is compute-bound work and not bandwidth-bound; a long prompt costs real time even when the decode speed is fine. What I cannot say is why this runtime reaches a smaller share of the ceiling than PyTorch did: it may be the unpacking of 4- and 5-bit blocks, the thread contention, or the Python wrapper, and I did not profile it.

**The same file, hours later.** After the Step 5 runs I repeated the measurement with 4 threads for the `Q8_0` and `Q4_K_M` files while the machine was busier:

```text
llama-cpp-python 0.3.2 | file qwen2.5-0.5b-instruct-q8_0.gguf | 675,710,816 bytes | Python 3.12.14
threads  4: load 1.58 s | resident +  601 MB | prompt 44 tokens 0.68 s | decode   5.4 tokens/s (runs 2.7..10.0) |  3.6 GB/s of weights read
llama-cpp-python 0.3.2 | file qwen2.5-0.5b-instruct-q4_k_m.gguf | 491,400,032 bytes | Python 3.12.14
threads  4: load 1.08 s | resident +  468 MB | prompt 44 tokens 0.80 s | decode   4.7 tokens/s (runs 4.1..5.0) |  2.3 GB/s of weights read
```

The `Q4_K_M` file that decoded at 16.8 tokens per second now gave 4.7, with the same code, the same file and the same thread count; and the runs of the `Q8_0` file ranged from 2.7 to 10.0. I report it because it is the most useful result of the step: **on a shared or battery-powered device, decode speed is a distribution and not a number.** Take the median of several runs, say what else was running, and do not compare two quantisation levels unless they ran under the same load.

### Step 5: what did the compression cost on a task?

The same 872 reviews and prompt as Lesson 14's Step 4 (the GLUE SST-2 validation set; the model must answer `positive` or `negative`), scored with each GGUF file. The program takes the logits of the last position, compares those of the tokens `positive` and `negative`, and records the two-way softmax as a confidence. It builds the prompt from the Qwen chat format by hand (the model's built-in system message included), where Lesson 14 used the Hugging Face template, and it reads the logits through a private attribute of the wrapper because the public `scores` array stays zero unless every position's logits are requested; I checked on two reviews that the top tokens were `positive` and `negative` before running all 872.

```python
import json, sys, time, math, os
import numpy as np
from llama_cpp import Llama

path, out = sys.argv[1], sys.argv[2]
rows = [json.loads(l) for l in open("sst2_val.jsonl", encoding="utf8")]
llm = Llama(model_path=path, n_ctx=512, n_threads=4, verbose=False)
print('llama-cpp-python', __import__('llama_cpp').__version__, '| threads 4')
pos = llm.tokenize(b"positive", add_bos=False); neg = llm.tokenize(b"negative", add_bos=False)
assert len(pos) == 1 and len(neg) == 1, (pos, neg)
HEAD = "<|im_start|>system\nYou are Qwen, created by Alibaba Cloud. You are a helpful assistant.<|im_end|>\n<|im_start|>user\n"
TAIL = "<|im_end|>\n<|im_start|>assistant\n"
res, t0 = [], time.time()
for r in rows:
    msg = f"Movie review: {r['sentence']}\nIs the sentiment of this review positive or negative? Answer with one word: positive or negative."
    toks = llm.tokenize((HEAD + msg + TAIL).encode(), add_bos=False, special=True)
    llm.reset(); llm.eval(toks)
    logits = np.ctypeslib.as_array(llm._ctx.get_logits(), shape=(llm.n_vocab(),))   # the logits of the last position (a private attribute of this wrapper)
    a, b = float(logits[pos[0]]), float(logits[neg[0]])
    res.append({"idx": r["idx"], "label": r["label"], "p_pos": 1 / (1 + math.exp(b - a))})
print(f"{os.path.basename(path)}: scored {len(res)} reviews in {time.time() - t0:.0f} s ({(time.time() - t0) / len(res):.3f} s per review)")
json.dump(res, open(out, "w"))
print(f"accuracy {sum((r['p_pos'] > 0.5) == bool(r['label']) for r in res) / len(res):.3f}")
```

**Output (Q4_K_M):**

```text
llama-cpp-python 0.3.2 | threads 4
qwen2.5-0.5b-instruct-q4_k_m.gguf: scored 872 reviews in 249 s (0.286 s per review)
accuracy 0.903
```

The comparison program reads the float32 results of Lesson 14 and each GGUF run, reports accuracy with its binomial standard error (the square root of `p (1 - p) / n`, about 0.9 points here), and counts the reviews whose label differs from the float32 run's.

```python
import json, math, sys

ref = {r["idx"]: r for r in json.load(open("sst2_qwen05.json"))}          # float32 PyTorch run of Lesson 14 (the answers are binary, so a changed label is always a right-to-wrong or wrong-to-right change)
runs = [(a, b) for a, b in (x.split("=") for x in sys.argv[1:])]
def exact_two_sided(k, n):
    """Exact sign test: the chance of a split at least as uneven as k of n if each change were a fair coin."""
    k = min(k, n - k)
    return min(1.0, 2 * sum(math.comb(n, i) for i in range(k + 1)) / 2 ** n)

print(f"{'file':<8}{'accuracy':>9}{'+- s.e.':>8}{'changed':>9}{'right->wrong':>14}{'wrong->right':>14}{'sign-test p':>13}{'mean |p diff|':>15}")
for name, path in runs:
    rows = json.load(open(path)); n = len(rows)
    acc = sum((r["p_pos"] > 0.5) == bool(r["label"]) for r in rows) / n
    se = math.sqrt(acc * (1 - acc) / n)                                        # binomial standard error of an accuracy
    lost = sum((ref[r["idx"]]["p_pos"] > 0.5) == bool(r["label"]) and (r["p_pos"] > 0.5) != bool(r["label"]) for r in rows)
    gained = sum((ref[r["idx"]]["p_pos"] > 0.5) != bool(r["label"]) and (r["p_pos"] > 0.5) == bool(r["label"]) for r in rows)
    diff = sum(abs(r["p_pos"] - ref[r["idx"]]["p_pos"]) for r in rows) / n
    p = exact_two_sided(lost, lost + gained)
    print(f"{name:<8}{acc:>9.3f}{se:>8.3f}{lost + gained:>9}{lost:>14}{gained:>14}{('<0.0001' if p < 1e-4 else format(p, '.4f')):>13}{diff:>15.3f}")
```

**Output:**

```text
file     accuracy +- s.e.  changed  right->wrong  wrong->right  sign-test p  mean |p diff|
Q8_0        0.913   0.010       14            10             4       0.1796          0.020
Q4_K_M      0.903   0.010       27            21             6       0.0059          0.041
Q2_K        0.854   0.012       93            75            18      <0.0001          0.124
```

Reading it. **Compared as plain accuracies**, float32 scores 0.920, `Q8_0` 0.913, `Q4_K_M` 0.903 and `Q2_K` 0.854, with a standard error of 0.9 to 1.2 points each. `Q8_0` and `Q4_K_M` are within about one standard error of float32, so by that comparison alone they look the same; `Q2_K` is more than five standard errors below. **Compared as pairs**, which is the right way because every file saw the same 872 reviews, the picture is sharper. `Q8_0` changed 14 answers, 10 from right to wrong and 4 the other way; an exact sign test says a split at least that uneven happens by chance 18% of the time, so I cannot tell that loss from noise. `Q4_K_M` changed 27, **21 from right to wrong and 6 from wrong to right** (p = 0.006): a loss of 1.7 points that the unpaired standard errors hide, and that is real for this task. `Q2_K` changed 93 (75 against 18). The last column shows that confidence moves too: the mean absolute change in the model's probability grows from 0.020 to 0.041 to 0.124, which matters for the cascade of Lesson 14, because a confidence threshold chosen with one file does not carry over to another.

What this does and does not say. It is one model, one easy task (two answers, one token) and one prompt. A task with long free-text answers can lose more or less, and I did not measure one. The GGUF runs also used a prompt that I assembled by hand, which may tokenise differently from the template the float32 run used, so a few of the changed answers can come from that and not from the weights (the `Q8_0` file, the closest to the original precision, changed 14). The times per review in the outputs (0.29, 0.46 and 0.88 s) are not a speed comparison: the other work on the machine changed between the runs. With those limits, the size and accuracy columns put the knee of this curve at `Q4_K_M`: it is 27% smaller than `Q8_0` (491,400,032 against 675,710,816 bytes) for about one point, while `Q2_K` saves another 15% of the file (415,182,688 bytes) for five more points.

### Step 6: when the runtime does not start

The first runtime I installed, `llama-cpp-python` 0.3.38 from the project's prebuilt-wheel index, installed without complaint and stopped the Python process the moment it initialised the backend:

  File ".../venv-R/Lib/site-packages/llama_cpp/llama.py", line 208, in __init__
    llama_cpp.llama_backend_init()
OSError: [WinError -1073741795] Windows Error 0xc000001d

`0xc000001d` is the Windows code for an illegal instruction: a library compiled for a CPU feature this processor does not have, or at least one that it does not run. I did not find out which instruction, and I did not build from source (there is no compiler on this machine). Installing 0.3.2, an older prebuilt wheel from the same index, worked, and every number above comes from it. The lesson for on-device work is not about this wheel. A packaged binary runtime is compiled for a baseline of CPU features, and on a fleet of devices some will not match it. Test the runtime on the oldest and the newest chip you support, keep the version that you tested pinned, and make the application report a start-up failure instead of exiting silently. On a phone the equivalent is the chip and operating-system combination, which this lesson did not test.

---

## 6. Going Deeper: Formats, Runtimes and What Changes on a Real Device

**Four runtimes, four ideas.** The pages below were opened on 2026-12-26; I describe only what they say, and I ran only the first.

- **llama.cpp** describes itself as "LLM inference in C/C++" whose main goal is inference "with minimal setup and state-of-the-art performance on a wide range of hardware", and says it is built on the ggml library. Its model format is GGUF, and its conversion scripts and quantisation tool produce the files of this lesson. `llama-cpp-python`, used above, is a separate Python binding of it.
- **MLX** is "an array framework for machine learning on Apple silicon" from Apple's machine learning research group; its README stresses a "unified memory model", in which arrays live in shared memory and operations run on the CPU or the GPU without copying.
- **ExecuTorch** is described as "PyTorch's open source stack for running AI locally on phones, wearables, laptops" and more. A PyTorch model is captured with `torch.export`, optimised for a target and run by a small runtime that can be "right-sized" to include only the operators a model needs. Its table lists backends such as XNNPACK on CPU, Core ML on Apple devices, Vulkan and several vendor accelerators on Android, and a WebAssembly path marked experimental.
- **WebLLM** is a "high-performance in-browser LLM inference engine", accelerated with WebGPU, with an interface described as "fully compatible with OpenAI API", so the same client code can talk to a model in the tab.

The choice between them is mostly the choice of target (a laptop, an Apple device, a phone application, a browser) and of how the model gets to that target: a GGUF file, an MLX conversion, an exported program, or a browser download. None of the four pages gives a speed or a memory figure, and I make no comparison of speed between them.

**Choosing a quantisation type.** The quantisation page's only per-type table is for Llama-3.1-8B: Q4_K_M at 4.8944 bits per weight and 4.58 GiB, Q8_0 at 8.5008 and 7.95 GiB, with text-generation speeds of 71.93 and 50.93 tokens per second on its own hardware (the page's, not mine). The ratio of those speeds, 1.41, is smaller than the ratio of the bytes, 1.74, which fits what Step 4 showed: bandwidth is not the only cost. The page gives no accuracy figures, only that quantisation "can cause accuracy loss" measured by perplexity or KL divergence and that an importance matrix can reduce it. So the accuracy column of your table has to come from you, as in Step 5.

**Memory is more than the file.** A model needs its weights, its KV cache (Lesson 14), the runtime's working buffers, and on a phone or a browser whatever the platform allows an application to use. The per-application limits of mobile operating systems are in their own documentation, which I did not open for this lesson, so I quote none; the practical rule is to find the limit for the oldest device you support, subtract what the application already uses, and test the model under that, not on a development machine with free memory. Mapping the file helps (pages that are not touched are not loaded, and the system can drop clean pages under pressure), but a decode step touches almost all of them, so the whole file is the working set.

**Speed is more than decode.** Step 4 showed the prompt costs real time (0.33 to 0.42 s for 44 tokens) and the decode speed depends on the other work on the machine. Battery and heat matter on a phone: a device that is warm slows its processor down. I did not measure either, and I will not quote a figure. What I can say from the method of this lesson is how to measure it: run the task for ten minutes on the real device, log tokens per second every 30 seconds and the battery level at the start and the end, and compare the first minute with the last.

**Updating and trusting a model file.** A model that ships inside an application is a download of hundreds of megabytes that you may want to replace. Pin it by content hash (Lesson 13's lesson about revisions applies unchanged), and prefer a format that cannot run code when loaded: GGUF and safetensors hold data only, while a pickle-based checkpoint does not (Lesson 12).

**Privacy and offline use.** The reasons to run locally are that the text never leaves the device, that it works without a network and that there is no per-token price. These are real, and they are paid for with a smaller model and the engineering above. Whether the trade is worth it for your product is the question of the next lessons: Lesson 16 prices the hosted alternative and Lesson 17 builds the router between the two.

---

## 7. Hands-On Lab: Budget, Read, Measure

**Goal.** By the end you will have budgeted a model before downloading it, read a GGUF header over the network, measured the speed of one quantised file against your machine's bandwidth, and measured the accuracy cost of two quantisation levels on a labelled set.

**Setup.** Python 3.10 or newer and `pip install huggingface_hub gguf numpy llama-cpp-python` (a prebuilt wheel, or a compiler; see Step 6 if the process stops at start-up). A small GGUF repository such as the one in Section 5, and about 1.2 GB of disk for three of its files. The programs of Sections 3 to 5 are the lab.

### Step 1: budget first

Run `budget.py` after changing `BUDGET` to the memory you would give a model on your device and `CONTEXT` to your longest prompt. Write down which rows fit before running anything else.

### Step 2: read a header

Run `gguf_header.py` against the URL of the `Q8_0` file of the same repository (use the `resolve/main/` link on the Hub). How many tensor types does it contain, and how does the row-length pattern compare with the `Q4_K_M` file's?

### Change one thing and predict

In `quant_toy.py`, change `random.sample(range(4096), 6)` to `random.sample(range(4096), 0)` so that there are no outliers. **Predict** the error with one scale for everything at 8 and 4 bits, and whether one scale per block still wins.

<details>
<summary>Answer</summary>

Without outliers the largest weight is only a few times the typical weight, so one scale rounds the small weights far less coarsely and the whole-tensor error drops sharply, close to the per-block error. Each block's scale is never larger than the global one, so the block scheme is almost always the better of the two. The runs, with the six outliers removed and with one outlier:

```text
bits   one scale for all 4096   one scale per 32-block   (relative RMS error)
   8                    0.008                    0.005
   4                    0.142                    0.095
storage with a 16-bit scale per 32 weights: 8-bit -> 8.5 bits/weight, 4-bit -> 4.5 bits/weight
```

```text
bits   one scale for all 4096   one scale per 32-block   (relative RMS error)
   8                    0.035                    0.006
   4                    0.624                    0.105
storage with a 16-bit scale per 32 weights: 8-bit -> 8.5 bits/weight, 4-bit -> 4.5 bits/weight
```

With no outlier the whole-tensor error is 0.8% at 8 bits and 14.2% at 4 bits, against 0.5% and 9.5% per block: the gap nearly closes, and one outlier is enough to reopen it, to 3.5% against 0.6% and 62.4% against 10.5%. The block error barely moves, because the outlier only damages its own block of 32.
</details>

### Step 3: your speed

Run `speed_gguf.py` on your machine with the threads you can spare, divide your bandwidth (the matrix-vector test of Lesson 14) by the bytes read per token, and compute the share of the ceiling. Does more threads help? Does it help when the other programs on the machine are closed?

### Step 4: your accuracy

Score two quantisation levels of the same model on 200 labelled examples of your own task with the two-token method of Step 5, and report accuracy with its standard error and the number of labels that changed between the two. Is the difference larger than the standard error?

### Stretch

Take the `Q2_K` file of Step 5 and find, in its header, which tensors the recipe kept at a higher precision than 2 bits. What does that say about which tensors the recipe's authors thought were the most sensitive? No solution is given.

### What you should have noticed

A file's bits per weight is an average over tensors, and a small model's file is bigger than its parameters suggest. The speed of a decode step is bytes read over bandwidth, at some fraction that you must measure, and a runtime can fail before it starts on a machine it was not built for. The accuracy cost of a quantisation level is a number on your task, and on a few hundred examples it has to be compared with its standard error.

---

## 8. Operational Validation Checkpoints

Three situations a practitioner meets, with the check to run. None is an incident report.

<details>
<summary><b>Checkpoint 1: The model "fits" on the Hub's size table but the application is killed on some devices.</b></summary>

**Situation.** The model file is 491 MB and the device has gigabytes of memory, yet on some devices the application is terminated during a long chat.

**Question.** What do you check?

**Answer.** The sum, not the file: weights (the whole file is the working set, Step 4), plus the KV cache at the longest context you allow (Section 3: bytes per token times tokens), plus the runtime's buffers, plus everything the application already uses, against the limit of the operating system for one application on the oldest device you support. That limit is in the platform's documentation and is usually much smaller than the installed memory. Then reproduce the failure by running the application under that limit with the longest context, and decide what to cap: the context, the model size or the number of simultaneous sessions.
</details>

<details>
<summary><b>Checkpoint 2: A 4-bit model is chosen because "4-bit is fine", and quality drops on your data.</b></summary>

**Situation.** A model card says its 4-bit version loses little, and on the team's own task the answers are worse than expected.

**Question.** What do you check?

**Answer.** Measure it on your task instead of trusting a general statement. Score the same labelled set with the higher-precision file and the 4-bit file (Step 5) and compute the difference with its standard error: with 872 examples a one-point change is within noise, with 100 examples a five-point change may be. Count the examples whose answer changed, not only the accuracy. If the loss is real, try the next step up in size (a 5- or 6-bit type, or `Q8_0`), whose cost you can price from the file sizes of Step 1, before concluding that the model is the problem.
</details>

<details>
<summary><b>Checkpoint 3: The same build works on the developer machines and stops at start-up for a customer.</b></summary>

**Situation.** An application that embeds a binary inference library starts on every test machine, and one customer reports that it exits immediately without a message.

**Question.** What do you check?

**Answer.** The processor, before the model (Step 6). A process that ends in a native library at initialisation, with a code such as `0xc000001d` on Windows, points to an instruction the processor does not support, and it is independent of the model file. Collect the processor model and the library version from the customer, reproduce it on the oldest hardware you have, and either ship a build compiled for a lower baseline or detect the problem at start-up and fall back (a hosted model, or a clear error). Add the oldest supported processor to your test matrix.
</details>

---

## Key takeaways

- **What is in a GGUF file?** A header with the format version and counts, key-value metadata (architecture, sizes and the whole tokenizer), a table with each tensor's name, shape, type and offset, and aligned tensor data; the 491 MB file read here has 291 tensors and a 5,947,741-byte header.
- **Why is a "4-bit" file bigger than four bits per parameter?** Because the recipe mixes types and the blocks carry scales: the `Q4_K_M` file holds 630,167,424 stored weights (the tied embedding is stored twice) at an average of 6.163 bits, which is 7.96 bits per parameter of the 494,032,768.
- **Why does the block size matter?** One scale for a whole tensor is set by its largest weight: on real Qwen2.5-0.5B tensors the 4-bit error was 54% to 82% with one scale and about 10% with a scale per 32 weights.
- **How much memory does a model need?** The file (as the working set) plus the KV cache plus runtime buffers; the formula `parameters x bits / 8` underestimated the real 0.5B files by 1.29 to 1.63 times, so read the sizes on the Hub.
- **How fast can a CPU decode a quantised model?** About bandwidth divided by the bytes read per token (106 tokens per second for 391,859,712 bytes at 41.5 GB/s); the measured 12 to 17 tokens per second is 11% to 16% of that on a busy machine, which is the share to measure on yours.
- **What does the compression cost in accuracy?** On 872 SST-2 reviews with Qwen2.5-0.5B-Instruct the accuracy was 0.920 at float32, 0.913 at `Q8_0`, 0.903 at `Q4_K_M` and 0.854 at `Q2_K`; the `Q4_K_M` loss is small but real (21 answers turned wrong against 6 turned right, sign test p = 0.006) and the `Q2_K` loss is not small.
- **Why can a runtime fail before it loads a model?** A prebuilt binary is compiled for a set of CPU features: version 0.3.38 of the wheel stopped with `0xc000001d` on this laptop and 0.3.2 ran, so test on the oldest device and pin the version.
- **When should a request leave the device?** When it does not fit the memory budget or the local model is not confident; the hosted fallback costs money and latency, which Lessons 16 and 17 price and route.

## Glossary: terms in one line

- **GGUF**: a single-file model format with a header, metadata, a tensor table and aligned tensor data.
- **quantisation**: storing weights with fewer bits (integers and a scale) and converting back when computing.
- **block scale**: the shared multiplier stored with each block of weights (32 or 256) in a quantised format.
- **bits per weight**: file bytes times 8 over the number of stored weights, an average over tensors.
- **K-quant**: a quantisation family (`Q2_K` to `Q6_K`) using blocks of 256 weights with nested scales.
- **recipe (`Q4_K_M`)**: a rule that picks a quantisation type for each tensor, so one file holds several types.
- **memory-mapped file**: a file that the operating system pages in on demand instead of copying it into a separate buffer.
- **KV cache**: the keys and values kept for every earlier token, which grows with context length.
- **bandwidth ceiling**: memory bytes per second over bytes read per token, an upper bound on decode speed.
- **standard error**: the typical size of the noise in an accuracy measured on `n` examples, `sqrt(p (1 - p) / n)`.

---

## Further Reading & Sources

Pages were opened through WebFetch and repositories through the Hub API for this lesson (2026-12-26).

- [GGUF specification (ggml documentation)](https://github.com/ggml-org/ggml/blob/master/docs/gguf.md) - the header, metadata value types, tensor info, alignment and offsets that Sections 4 and 5 implement.
- [llama.cpp README](https://github.com/ggml-org/llama.cpp) - what the project says it is and what it is built on.
- [llama.cpp quantisation tool README](https://github.com/ggml-org/llama.cpp/blob/master/tools/quantize/README.md) - the Llama-3.1-8B size and speed table, the mixed-precision options and the statement about accuracy loss.
- [MLX README](https://github.com/ml-explore/mlx) - an array framework for Apple silicon with a unified memory model.
- [ExecuTorch README](https://github.com/pytorch/executorch) - the export workflow, the backend table and the "right-size" runtime.
- [WebLLM README](https://github.com/mlc-ai/web-llm) - in-browser inference with WebGPU and an OpenAI-compatible interface.
- [Qwen/Qwen2.5-0.5B-Instruct-GGUF](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) - the nine files of Steps 1, 2, 4 and 5.
- [GLUE benchmark data on the Hub (nyu-mll/glue)](https://huggingface.co/datasets/nyu-mll/glue) - the SST-2 validation set, as in Lesson 14.

---

## Next

Continue to **[16-pricing-rate-limits-and-quotas](../16-pricing-rate-limits-and-quotas/README.md)** to price the alternative to a device: what a hosted model costs per token, how rate limits and quotas shape a client, and how to compute both before you ship.
