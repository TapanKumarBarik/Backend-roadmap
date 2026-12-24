# Running Models on CPU and Apple Silicon

> **Difficulty**: Intermediate | **Estimated Time**: 50m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Local Inference:**
> Generating one token for one user streams the model's weights through the processor once, so the speed limit is `memory bandwidth / bytes read per token`. A smaller file (quantisation) raises the limit, more cores raise it only until the memory is saturated, and every real run lands below it. Measure on your own machine, under the load it will really have.

---

## The question this lesson answers

Most computers you own have no datacenter GPU. They have a CPU with a few tens of GB/s of memory bandwidth, or an Apple chip whose CPU and GPU share one memory pool at 68 to 800 GB/s. Which language models can you run on them, how fast will they generate, and what does quantisation change? After this lesson you can compute a decode ceiling from two numbers, read the tensor table of a GGUF file to see what a token really streams, explain why a 4-bit file is faster than a 16-bit one but not by 4 times, tell prefill from decode, and say what the published Apple-silicon benchmarks do and do not show.

**What was measured, and on what.** The runs in this lesson were made on one laptop on 2026-12-24: an Intel Core Ultra 7 255H (16 cores, 24 MB L3), 32 GiB of RAM (31.49 GiB visible to Windows), and an RTX PRO 500 Blackwell laptop GPU with 6 GB. **This laptop was shared: other jobs kept the CPU at roughly 85 to 90 percent busy during every CPU run.** The numbers are therefore noisy and lower than an idle machine would give, which is why the tables show both the median step and the best (fastest) step. They are not benchmarks of the chip. There is **no Apple Silicon here**: every Apple figure comes from a page I opened (Apple's newsroom, the MLX documentation, a public llama.cpp benchmark thread) and none from a run of mine.

---

## 1. Visual Mental Models

Three memory systems, from the point of view of a weight that has to reach an arithmetic unit:

```mermaid
flowchart TD
    D["Discrete GPU: weights in VRAM, 288 GB/s on this laptop's GPU, up to TB/s on datacenter cards"] --> G["GPU cores"]
    U["Apple silicon: one unified pool, 68 to 800 GB/s as printed"] --> C["CPU cores and GPU cores read the same memory"]
    R["PC CPU: DDR5 system RAM, tens of GB/s"] --> P["CPU cores with AVX2 or similar vector units"]
```

On the discrete-GPU path, a model that does not fit in VRAM does not run at VRAM speed, and weights that have to come over PCIe move at the PCIe rate (about 10 GB/s on this laptop, lesson 12). On the other two paths the model lives in the same memory the processor streams from, so what you can run is set by the size of that memory, and how fast by its bandwidth.

### Why decode is a bandwidth job and prefill is not

Decoding a token for one sequence multiplies one vector by every weight matrix: each weight is read once and used for about two arithmetic operations. Reading a 4.5-bit weight costs 0.56 bytes and buys about 3.6 operations per byte, far below what the arithmetic units can do per byte of memory traffic, so they wait. Prefill is different: reading a prompt of 384 tokens in one pass reuses each weight 384 times.

```mermaid
flowchart TD
    A["Prompt of n tokens"] --> B["Prefill: one pass, each weight used n times, compute-bound"]
    B --> C["First token"]
    C --> D["Decode: one token per pass, each weight used once, bandwidth-bound"]
    D --> D
```

The measurement in section 4 shows the effect on this machine: the same small model reads a 384-token prompt at a best of 123 tokens per second and decodes at a best of 21 tokens per second, a 5.8 times difference, despite both using the same weights and the same eight threads.

### The decode ceiling

```text
decode ceiling (tokens/s)  =  memory bandwidth (bytes/s) / bytes read per token
bytes read per token       =  weight bytes streamed + KV cache bytes at the current context
```

Two details matter in practice. The input embedding table is not streamed: a step reads only the row for the current token, so the bytes per token are the file size minus that table (section 4 reads this from the file). The KV cache grows by a fixed number of bytes per token of context and is read on every step, so a long conversation slows decode: for the 0.5B model in this lesson it is 12 KiB per token, 403 MB at a 32,768-token context.

### What quantisation is, in bytes

A GGUF block format stores a group of weights with a shared scale. The tensor table of a real file shows the cost: the Q8_0 tensors in this lesson's file take 8.50 bits per weight, the Q4_0 tensors 4.50 and the Q5_0 tensors 5.50, so "4-bit" means 4.5 bits once the scales are counted. And the format of a file is often a mixture: the Q4_0 file of the 0.5B model contains 145 MB of Q8_0 tensors next to 278 MB of Q4_0 ones, because the output matrix of a model with a 152k-word vocabulary is a large share of a small model and is kept at higher precision.

---

## 2. Worked Example: What Fits a 32 GB Machine, and How Fast

> [!NOTE]
> **A constructed scenario, not a real incident.** The machine is this laptop's memory size (31.49 GiB visible, 33.8 GB). The bandwidth columns are four stand-ins: 51.2 GB/s is the arithmetic peak of **one** 64-bit DDR5-6400 channel (Windows reports one 32 GiB module at 6,400 MT/s; I did not verify how many channels or what width the machine has), and 120, 273 and 546 GB/s are Apple's printed figures for the M4, M4 Pro and M4 Max. Nothing in the table is a measurement of a Mac.

**Setup.** You want to run Llama 3 8B and Llama 3 70B at an 8,192-token context. Which formats fit in 33.8 GB (with the 10 percent overhead rule of lesson 12), and what is the batch-1 ceiling on each memory system? Parameters come from the model configs (8.03B and 70.55B), the bits per weight from the real GGUF tensors above, and the KV cache from the configs (1.07 GB and 2.68 GB per 8,192-token sequence).

```python
# worked14.py - which Llama 3 models fit a 32 GB machine, and what is the decode ceiling on four memory systems?
# Sizes: parameters from the Llama 3 8B and 70B config.json fields (lesson 12). Bits per weight: F16 16, Q8_0 8.5, Q4_0 4.5 (read from real GGUF
# tensors in gguf_sizes.py). Bandwidths: 51.2 = ONE 64-bit DDR5-6400 channel (arithmetic, an assumption about a laptop), 120 / 273 / 546 GB/s =
# Apple's printed figures for M4, M4 Pro, M4 Max (Apple newsroom, read 2026-12-24).
MODELS = {"Llama 3 8B": (8.03e9, 32, 8, 128), "Llama 3 70B": (70.55e9, 80, 8, 128)}          # params, layers, kv heads, head dim
FORMATS = {"F16": 16.0, "Q8_0": 8.5, "Q4_0": 4.5}
BANDWIDTHS = {"51.2 (1 ch DDR5-6400)": 51.2, "120 (M4)": 120, "273 (M4 Pro)": 273, "546 (M4 Max)": 546}
RAM_GB, CTX = 31.5 * 2**30 / 1e9, 8192                      # this laptop: 31.49 GiB visible to Windows; 8,192-token context

for name, (params, layers, kvh, hd) in MODELS.items():
    kv_gb = 2 * layers * kvh * hd * 2 * CTX / 1e9
    print(f"\n{name}: KV cache for one {CTX}-token sequence {kv_gb:.2f} GB (16-bit cache); RAM available {RAM_GB:.1f} GB")
    print(f"  {'format':<6}{'weights GB':>11}{'fits?':>7} | " + "".join(f"{b:>24}" for b in BANDWIDTHS))
    for fmt, bits in FORMATS.items():
        w = params * bits / 8 / 1e9
        fits = (w + kv_gb) * 1.10 <= RAM_GB
        cells = "".join(f"{bw / (w + kv_gb):>24.1f}" for bw in BANDWIDTHS.values())
        print(f"  {fmt:<6}{w:>11.1f}{'yes' if fits else 'no':>7} | {cells}")
print("\nceiling = bandwidth / (weights + KV cache read per token), tokens per second, batch 1; it ignores compute, dequantisation and overheads")
```

```text

Llama 3 8B: KV cache for one 8192-token sequence 1.07 GB (16-bit cache); RAM available 33.8 GB
  format weights GB  fits? |    51.2 (1 ch DDR5-6400)                120 (M4)            273 (M4 Pro)            546 (M4 Max)
  F16          16.1    yes |                      3.0                     7.0                    15.9                    31.9
  Q8_0          8.5    yes |                      5.3                    12.5                    28.4                    56.8
  Q4_0          4.5    yes |                      9.2                    21.5                    48.8                    97.7

Llama 3 70B: KV cache for one 8192-token sequence 2.68 GB (16-bit cache); RAM available 33.8 GB
  format weights GB  fits? |    51.2 (1 ch DDR5-6400)                120 (M4)            273 (M4 Pro)            546 (M4 Max)
  F16         141.1     no |                      0.4                     0.8                     1.9                     3.8
  Q8_0         75.0     no |                      0.7                     1.5                     3.5                     7.0
  Q4_0         39.7     no |                      1.2                     2.8                     6.4                    12.9

ceiling = bandwidth / (weights + KV cache read per token), tokens per second, batch 1; it ignores compute, dequantisation and overheads
```

**Reading it.** The 8B model fits in every format. On the one-channel DDR5 assumption its ceiling is 3.0 tokens per second in 16-bit, 5.3 in Q8_0 and 9.2 in Q4_0; on 120 GB/s it is 7.0, 12.5 and 21.5; on 546 GB/s it is 31.9, 56.8 and 97.7. The 70B model fits in none: even Q4_0 needs 39.7 GB of weights, more than the 33.8 GB of this machine, so it needs a Mac with more unified memory (Apple's newsroom page says the M4 Pro supports up to 64 GB and the M4 Max up to 128 GB), and there its ceiling is 6.4 tokens per second on 273 GB/s and 12.9 on 546 GB/s.

**What the table does not say.** These are ceilings. The measured rates in section 3 reached 22 to 40 percent of the one-channel arithmetic ceiling, and Apple's benchmark thread (section 3, Program B) reached 44 to 77 percent of its chips' printed bandwidth. And a ceiling of 3 tokens per second does not make a model "unusable": it makes it a batch job, not a chat.

---

## 3. Runnable Python Example

Two standard-library programs. The first computes decode ceilings for the formats of one real model and sets them against the speeds measured here. The second does the same arithmetic for the published Apple numbers.

### Program A: ceilings against measurements on this machine (`local_ceiling.py`)

The inputs were measured on 2026-12-24 with the programs of section 4: "MB per step" from reading the tensor tables of five GGUF files of Qwen2.5-0.5B-Instruct (the model's own `config.json`: 24 layers, 2 KV heads, head dimension 64, 494M parameters), and tokens per second from llama.cpp on CPU only, at 4 and 8 threads, as the fastest of 64 steps on a busy machine.

```python
# local_ceiling.py - the decode ceiling of a local model from two numbers, against what was measured on this machine.
# Inputs copied from real runs of 2026-12-24 on this laptop (Intel Core Ultra 7 255H, CPU at about 88% load from other jobs):
#   "per-step MB" from gguf_sizes.py (everything except the input embedding table), "best tok/s" from decode_llamacpp.py
#   (llama-cpp-python 0.3.19, CPU only, 4 and 8 threads, fastest of 64 steps).
FORMATS = {                    # name: (per-step MB, best tok/s at 4 threads, best tok/s at 8 threads)
    "F16":    (988, 17.6, 21.0),
    "Q8_0":   (525, 25.5, 29.0),
    "Q4_K_M": (392, 29.4, 30.6),
    "Q4_0":   (346, 34.6, 35.9),
    "Q2_K":   (333, 42.4, 36.1),
}
PEAK = 6400e6 * 8 / 1e9        # GB/s if the memory is ONE 64-bit channel of DDR5-6400 (arithmetic; the channel count was not verified)

# KV cache of Qwen2.5-0.5B (config.json: 24 layers, 2 KV heads, hidden 896 / 14 heads = head dim 64), 16-bit cache
kv_per_token = 2 * 24 * 2 * 64 * 2
print(f"KV cache: {kv_per_token} bytes per token = {kv_per_token / 1024:.0f} KiB; at 32,768 tokens {kv_per_token * 32768 / 1e6:.0f} MB")
print(f"arithmetic peak of one DDR5-6400 64-bit channel: {PEAK:.1f} GB/s\n")

base_mb, base4, base8 = FORMATS["F16"]
print(f"{'format':<8}{'MB/step':>8}{'size vs F16':>12}{'ceiling @51.2':>14} | {'4 thr tok/s':>11}{'GB/s':>6}{'speed vs F16':>13} | {'8 thr tok/s':>11}{'GB/s':>6}{'speed vs F16':>13}")
for name, (mb, t4, t8) in FORMATS.items():
    ceiling = PEAK * 1e3 / mb
    print(f"{name:<8}{mb:>8}{mb / base_mb:>12.2f}{ceiling:>12.0f}/s | {t4:>11.1f}{t4 * mb / 1e3:>6.1f}{t4 / base4:>12.2f}x | {t8:>11.1f}{t8 * mb / 1e3:>6.1f}{t8 / base8:>12.2f}x")
```

```text
KV cache: 12288 bytes per token = 12 KiB; at 32,768 tokens 403 MB
arithmetic peak of one DDR5-6400 64-bit channel: 51.2 GB/s

format   MB/step size vs F16 ceiling @51.2 | 4 thr tok/s  GB/s speed vs F16 | 8 thr tok/s  GB/s speed vs F16
F16          988        1.00          52/s |        17.6  17.4        1.00x |        21.0  20.7        1.00x
Q8_0         525        0.53          98/s |        25.5  13.4        1.45x |        29.0  15.2        1.38x
Q4_K_M       392        0.40         131/s |        29.4  11.5        1.67x |        30.6  12.0        1.46x
Q4_0         346        0.35         148/s |        34.6  12.0        1.97x |        35.9  12.4        1.71x
Q2_K         333        0.34         154/s |        42.4  14.1        2.41x |        36.1  12.0        1.72x
```

**What the output shows.** First, the streamed bytes shrink from 988 MB (16-bit) to 333 MB (Q2_K), a factor of 3.0, while the best decode speed at 4 threads rises from 17.6 to 42.4 tokens per second, a factor of 2.4: the speed-up follows the size, but not all the way. At 8 threads the factor is only 1.7 (21.0 to 36.1), and Q2_K is no faster than Q4_0 at 8 threads (36.1 against 35.9): once a model is small, dequantising the blocks and the fixed work of each step (attention, normalisation, thread synchronisation) take a larger share. Second, the implied streaming rate (tokens per second times MB per step) sits between 11.5 and 20.7 GB/s for every format, well under the 51.2 GB/s arithmetic peak of a single 64-bit DDR5-6400 channel: I cannot say from these runs whether the limit is the memory system, the cores, or the other jobs that were using both; I can say that the 16-bit file, with the most bytes per token, streamed the most (17.4 and 20.7 GB/s), which is what a bandwidth-bound loop does. Third, the best ceiling at 51.2 GB/s for the 16-bit file is 52 tokens per second and the measured best is 17.6 to 21.0: a third to two fifths of it.

### Program B: the Apple-silicon thread, checked against the ceiling (`apple_table.py`)

The llama.cpp project keeps a public thread where contributors post `llama-bench` results for Llama 2 7B on Apple chips. I read it on 2026-12-24. Its benchmark command uses a 512-token prompt (PP) and a 128-token generation (TG, batch 1) with all layers offloaded, and its table was measured with an older build (`8e672ef`, 2023 Nov 21) so that the rows stay comparable. The rows below are copied as printed. The chip bandwidths are the table's own column.

```python
# apple_table.py - check the llama.cpp Apple-silicon benchmark thread against the bandwidth ceiling.
# Table values are copied from github.com/ggml-org/llama.cpp/discussions/4167 as read on 2026-12-24: Llama 2 7B, Q4_0, "TG" = text
# generation at batch 1, measured by contributors with the build the thread names. Memory bandwidth is the chip's printed figure.
# Llama 2 7B shape from its config.json: hidden 4096, 32 layers, MLP 11008, vocab 32000, untied output matrix.
hidden, layers, inter, vocab = 4096, 32, 11008, 32000
params = layers * (4 * hidden * hidden + 3 * hidden * inter + 2 * hidden) + 2 * vocab * hidden + hidden
Q4_0_BITS = 4.5                                  # measured on a real Q4_0 tensor in gguf_sizes.py: 4.50 bits per weight
embd_bytes = vocab * hidden * Q4_0_BITS / 8      # the input table is read one row per token, not streamed
step_bytes = (params * Q4_0_BITS / 8) - embd_bytes
print(f"Llama 2 7B: {params / 1e9:.2f}B parameters; Q4_0 stream per token about {step_bytes / 1e9:.2f} GB (estimate: parameters x 4.5 bits, minus the input table)")

CHIPS = [("M1 (8 GPU cores)", 68, 14.15), ("M4 (10 GPU cores)", 120, 24.11), ("M3 Max (40 GPU cores)", 400, 66.31), ("M2 Ultra (76 GPU cores)", 800, 94.27)]
print(f"\n{'chip':<26}{'bandwidth GB/s':>15}{'ceiling tok/s':>15}{'measured TG':>13}{'achieved':>10}")
for name, bw, tg in CHIPS:
    ceiling = bw * 1e9 / step_bytes
    print(f"{name:<26}{bw:>15}{ceiling:>15.1f}{tg:>13.2f}{tg / ceiling:>10.0%}")
print("\nbandwidth ratio M2 Ultra / M1 =", round(800 / 68, 1), "; measured TG ratio =", round(94.27 / 14.15, 1))
```

```text
Llama 2 7B: 6.74B parameters; Q4_0 stream per token about 3.72 GB (estimate: parameters x 4.5 bits, minus the input table)

chip                       bandwidth GB/s  ceiling tok/s  measured TG  achieved
M1 (8 GPU cores)                       68           18.3        14.15       77%
M4 (10 GPU cores)                     120           32.3        24.11       75%
M3 Max (40 GPU cores)                 400          107.6        66.31       62%
M2 Ultra (76 GPU cores)               800          215.2        94.27       44%

bandwidth ratio M2 Ultra / M1 = 11.8 ; measured TG ratio = 6.7
```

**What the output shows.** The measured generation rate never exceeds the ceiling, which is the check that matters: 44 to 77 percent of it on four chips. The achieved share falls as the bus gets wider: 77 percent on the 68 GB/s M1 and 44 percent on the 800 GB/s M2 Ultra. The bandwidth ratio between those two chips is 11.8, and the measured generation ratio is 6.7. Fixed costs per token (attention, dequantisation, launching kernels) do not shrink when the bus widens, so a fast bus gets a smaller fraction of its ceiling. My estimate of the bytes per token (3.72 GB) comes from the parameter count times 4.5 bits, which I verified on a real Q4_0 tensor, minus the input table; the thread's own file size is slightly different, so read the percentages as accurate to a few points. Because the table was measured with an older build, always record the build next to a number you quote.

---

## 4. Practical CLI Workflows

### Workflow 1: know what you are running on

```text
CPU: Intel(R) Core(TM) Ultra 7 255H, cores 16, logical 16, L3 24 MB
RAM module: 32 GiB, speed 6400, SMBIOS type 34
Visible to Windows: 31.49 GiB
```

On this machine Windows shows one 32 GiB module at 6,400 MT/s (SMBIOS type 34). A single 64-bit channel at that rate peaks at 6,400 x 8 = 51.2 GB/s; whether the module is one or two channels of what width is not in this output, so treat 51.2 as an assumption. For comparison, the laptop GPU's printed bandwidth is 288 GB/s (lesson 12), and Apple's newsroom page prints 273 GB/s for the M4 Pro and 546 GB/s for the M4 Max.

### Workflow 2: read the tensor table of a GGUF file

GGUF (the llama.cpp file format) stores the model's metadata, tokenizer and tensors in one file. This short program uses the `gguf` Python package (`pip install gguf`) to print, for each file, the bytes in each tensor type, the bits per weight, and how many bytes one decode step has to stream (everything except the input embedding table). The five files are the official `Qwen/Qwen2.5-0.5B-Instruct-GGUF` conversions of the model whose weights are in the Hugging Face cache on this machine.

```python
# gguf_sizes.py - read the tensor table of GGUF files: how many bytes does one decode step have to stream?
# needs `pip install gguf`. A decode step reads every weight matrix once, but only ONE ROW of the input embedding table.
import os, sys
from collections import Counter
from gguf import GGUFReader

for path in sys.argv[1:]:
    r = GGUFReader(path)
    by_type, elems, total, embd = Counter(), Counter(), 0, 0
    params = 0
    for t in r.tensors:
        by_type[t.tensor_type.name] += int(t.n_bytes)
        elems[t.tensor_type.name] += int(t.n_elements)
        total += int(t.n_bytes)
        params += int(t.n_elements)
        if t.name == "token_embd.weight":
            embd = int(t.n_bytes)
    streamed = total - embd
    kinds = ", ".join(f"{k} {v / 1e6:.0f} MB ({v * 8 / elems[k]:.2f} bit)" for k, v in by_type.most_common() if v > 1e6)
    print(f"{os.path.basename(path):<34} file {os.path.getsize(path) / 1e6:6.0f} MB | tensors {total / 1e6:6.0f} MB in {len(r.tensors)} "
          f"| per-step stream {streamed / 1e6:6.0f} MB | {total * 8 / params:5.2f} bits/weight over {params / 1e6:.0f}M numbers | {kinds}")
```

```text
qwen2.5-0.5b-instruct-fp16.gguf    file   1266 MB | tensors   1260 MB in 291 | per-step stream    988 MB | 16.00 bits/weight over 630M numbers | F16 1260 MB (16.00 bit)
qwen2.5-0.5b-instruct-q8_0.gguf    file    676 MB | tensors    670 MB in 291 | per-step stream    525 MB |  8.50 bits/weight over 630M numbers | Q8_0 669 MB (8.50 bit)
qwen2.5-0.5b-instruct-q4_k_m.gguf  file    491 MB | tensors    485 MB in 291 | per-step stream    392 MB |  6.16 bits/weight over 630M numbers | Q5_0 267 MB (5.50 bit), Q8_0 146 MB (8.50 bit), Q6_K 43 MB (6.56 bit), Q4_K 29 MB (4.50 bit)
qwen2.5-0.5b-instruct-q4_0.gguf    file    429 MB | tensors    423 MB in 291 | per-step stream    346 MB |  5.37 bits/weight over 630M numbers | Q4_0 278 MB (4.50 bit), Q8_0 145 MB (8.50 bit)
qwen2.5-0.5b-instruct-q2_k.gguf    file    415 MB | tensors    409 MB in 291 | per-step stream    333 MB |  5.20 bits/weight over 630M numbers | IQ4_NL 217 MB (4.50 bit), Q8_0 145 MB (8.50 bit), Q3_K 45 MB (3.44 bit), Q5_0 2 MB (5.50 bit)
```

Read it line by line. The 16-bit file has 630 million stored numbers, not 494 million: 494M plus the 136M-entry embedding table stored a second time, as the output matrix. The Q8_0 file is 8.50 bits per weight, the Q4_0 file is mostly Q4_0 tensors at 4.50 bits, but 145 MB of it are Q8_0, and the file called Q4_K_M is a mixture of Q5_0, Q8_0, Q6_K and Q4_K tensors averaging 6.16 bits per weight over this model. The "per-step stream" column is the number that goes into the decode ceiling: 988, 525, 392, 346 and 333 MB. For a model this small, the file's name says little about its bytes.

### Workflow 3: measure decode with llama.cpp

`llama-cpp-python` wraps llama.cpp. The program below evaluates a short prompt, then times 64 one-token steps (sample, then evaluate that token) and prints the median step and the fastest step, in tokens per second. It is a plain block: it needs the package and the model files.

```python
# decode_llamacpp.py - tokens per second of greedy decoding with llama.cpp (llama-cpp-python), CPU only, per GGUF file.
# Method: evaluate the prompt once, then time 64 one-token steps (sample + eval). 'median' is the typical step,
# 'best' is the fastest step (the closest a busy, shared machine gets to its undisturbed speed).
import os, statistics, sys, time
from llama_cpp import Llama

PROMPT = "The three main parts of a computer are"
threads = int(sys.argv[1])
files = sys.argv[2:]
print(f"threads={threads}")
print(f"{'file':<34}{'size MB':>8}{'median tok/s':>14}{'best tok/s':>12}{'GB/s streamed (best)':>22}")
for path in files:
    llm = Llama(model_path=path, n_ctx=256, n_threads=threads, n_gpu_layers=0, verbose=False, seed=1)
    toks = llm.tokenize(PROMPT.encode())
    llm.eval(toks)
    for _ in range(4):                                  # warm-up steps
        llm.eval([llm.sample(top_k=1, temp=0.0)])
    times = []
    for _ in range(64):
        t = time.perf_counter()
        llm.eval([llm.sample(top_k=1, temp=0.0)])
        times.append(time.perf_counter() - t)
    size = os.path.getsize(path)
    med = statistics.median(times)
    best = min(times)
    print(f"{os.path.basename(path):<34}{size / 1e6:>8.0f}{1 / med:>14.1f}{1 / best:>12.1f}{size / best / 1e9:>22.1f}")
    del llm
```

The output of `python decode_llamacpp.py 4 <files>` and `python decode_llamacpp.py 8 <files>`, CPU only, on the busy laptop:

```text
threads=4
file                               size MB  median tok/s  best tok/s  GB/s streamed (best)
qwen2.5-0.5b-instruct-fp16.gguf       1266           6.3        17.6                  22.3
qwen2.5-0.5b-instruct-q8_0.gguf        676           6.8        25.5                  17.2
qwen2.5-0.5b-instruct-q4_k_m.gguf      491          15.8        29.4                  14.4
qwen2.5-0.5b-instruct-q4_0.gguf        429          23.4        34.6                  14.8
qwen2.5-0.5b-instruct-q2_k.gguf        415          28.4        42.4                  17.6

threads=8
file                               size MB  median tok/s  best tok/s  GB/s streamed (best)
qwen2.5-0.5b-instruct-fp16.gguf       1266          14.6        21.0                  26.5
qwen2.5-0.5b-instruct-q8_0.gguf        676          18.3        29.0                  19.6
qwen2.5-0.5b-instruct-q4_k_m.gguf      491          20.0        30.6                  15.0
qwen2.5-0.5b-instruct-q4_0.gguf        429          18.8        35.9                  15.4
qwen2.5-0.5b-instruct-q2_k.gguf        415          23.3        36.1                  15.0
```

The medians are far below the best values and jump around (for the 16-bit file at 4 threads the median is 6.3 tokens per second and the best 17.6), because other processes were taking the cores; that is what a loaded machine looks like, and it is a good reason to quote both numbers and to say that the machine was busy. Do not read the Q2_K at 4 threads against Q2_K at 8 threads as a law: the first is faster than the second in the best column here (42.4 against 36.1), the opposite of what more threads should do on an idle machine. Two practical notes from getting this to run. First, the newest prebuilt CPU wheel I tried (`llama-cpp-python` 0.3.38) crashed on import of the backend with Windows error `0xc000001d` (illegal instruction) on this CPU, which has AVX2 but no AVX-512 (Windows reports `AVX512F` as absent); version 0.3.19 of the same wheel family worked. I did not investigate the cause, so I only report the symptom and the fix. Second, a failed download of a model file does not fail loudly: one of the five GGUF files was truncated at 175 MB of 429 MB the first time and I only noticed by comparing the file size with the server's `content-length`.

### Workflow 4: the same model with PyTorch

For comparison, the same model's original weights through Hugging Face `transformers` and PyTorch (versions: torch 2.14.1 with CUDA 13.0, transformers 5.27.1), greedy decoding of 64 new tokens, rate computed from the difference between a 65-token and a 1-token `generate` call:

```python
# decode_torch.py - decode speed of Qwen2.5-0.5B-Instruct with Hugging Face transformers and PyTorch.
# usage: python decode_torch.py DEVICE DTYPE THREADS     (DEVICE cpu|cuda, DTYPE float32|bfloat16, THREADS only for cpu)
# Method: time generate() for 1 new token and for 65 new tokens (greedy); the 64 extra tokens give the decode rate.
import statistics, sys, time, torch
from transformers import AutoModelForCausalLM, AutoTokenizer

device, dtype, threads = sys.argv[1], getattr(torch, sys.argv[2]), int(sys.argv[3])
if device == "cpu":
    torch.set_num_threads(threads)
name = "Qwen/Qwen2.5-0.5B-Instruct"
tok = AutoTokenizer.from_pretrained(name)
model = AutoModelForCausalLM.from_pretrained(name, dtype=dtype).to(device).eval()
ids = tok("The three main parts of a computer are", return_tensors="pt").to(device)
nbytes = sum(p.numel() * p.element_size() for p in model.parameters())


def run(n):
    t = time.perf_counter()
    with torch.no_grad():
        model.generate(**ids, max_new_tokens=n, min_new_tokens=n, do_sample=False)
    if device == "cuda":
        torch.cuda.synchronize()
    return time.perf_counter() - t


run(4)                                                  # warm-up
rates = []
for _ in range(4):
    rates.append(64 / (run(65) - run(1)))
print(f"{device} {sys.argv[2]:<9} threads={threads if device == 'cpu' else '-':>2}  weights {nbytes / 1e6:6.0f} MB  "
      f"decode median {statistics.median(rates):6.1f} tok/s, best {max(rates):6.1f} tok/s -> {nbytes * max(rates) / 1e9:5.1f} GB/s of weights")
```

```text
cpu float32   threads= 8  weights   1976 MB  decode median    4.2 tok/s, best    4.5 tok/s ->   8.9 GB/s of weights
cpu bfloat16  threads= 8  weights    988 MB  decode median    4.5 tok/s, best    5.0 tok/s ->   4.9 GB/s of weights
cpu float32   threads= 4  weights   1976 MB  decode median    5.0 tok/s, best    5.2 tok/s ->  10.3 GB/s of weights
cuda bfloat16  threads= -  weights    988 MB  decode median   22.1 tok/s, best   25.7 tok/s ->  25.4 GB/s of weights
```

Three things stand out. On the CPU, 16-bit bfloat weights (988 MB) decode at the same 4.5 to 5.0 tokens per second as 32-bit weights (1,976 MB): half the bytes, no speed-up, so on this CPU in this framework the step is not limited by the bytes streamed (the arithmetic on a type the CPU has no native instructions for, and the Python and framework overhead of every layer, are candidates; I did not profile it). And PyTorch on the CPU is about 3.5 to 4 times slower than llama.cpp on the 16-bit file of the same model (best 17.6 to 21.0 tokens per second). On the GPU the run reached 22 to 26 tokens per second and streamed about 25 GB/s of weights, against a measured device-copy bandwidth of 195 GB/s on the same card (lesson 12): the bandwidth-bound ceiling for this 988 MB model is about 197 tokens per second, and the measured speed is 13 percent of it. A 24-layer model is small enough that launching its kernels from Python, one layer at a time, takes longer than reading its weights: for a small model on a GPU, per-step overhead, not bandwidth, is the limit.

### Workflow 5: prefill against decode

```python
# prefill_vs_decode.py - the same model, two phases: reading a 384-token prompt in one pass, and generating one token at a time.
import statistics, sys, time
from llama_cpp import Llama

path, threads = sys.argv[1], int(sys.argv[2])
llm = Llama(model_path=path, n_ctx=512, n_threads=threads, n_batch=512, n_gpu_layers=0, verbose=False, seed=1)
words = ("the quick brown fox jumps over the lazy dog " * 60).encode()
prompt = llm.tokenize(words)[:384]
pre = []
for _ in range(3):
    llm.reset()
    t = time.perf_counter(); llm.eval(prompt); pre.append(time.perf_counter() - t)
dec = []
for _ in range(32):
    t = time.perf_counter(); llm.eval([llm.sample(top_k=1, temp=0.0)]); dec.append(time.perf_counter() - t)
print(f"{path.split('/')[-1]}, {threads} threads")
print(f"prefill of {len(prompt)} tokens in one pass : median {len(prompt) / statistics.median(pre):7.1f} tok/s, best {len(prompt) / min(pre):7.1f} tok/s")
print(f"decode, one token per step           : median {1 / statistics.median(dec):7.1f} tok/s, best {1 / min(dec):7.1f} tok/s")
print(f"best prefill rate / best decode rate : {(len(prompt) / min(pre)) / (1 / min(dec)):.1f}x")
```

```text
qwen2.5-0.5b-instruct-q8_0.gguf, 8 threads
prefill of 384 tokens in one pass : median    96.6 tok/s, best   123.3 tok/s
decode, one token per step           : median     3.4 tok/s, best    21.3 tok/s
best prefill rate / best decode rate : 5.8x
```

On the Q8_0 file with 8 threads the 384-token prompt was read at a best of 123 tokens per second and the medians were 97 for prefill and 3.4 for decode (the busy machine again). The comparison of the best values, 123 against 21, is a ratio of 5.8. A prompt of 2,000 tokens at 100 tokens per second would take 20 seconds before the first token; the same prompt on a Mac with several times the compute shortens that, and the generation after it depends on bandwidth. Both numbers go into a plan for a local assistant.

### Workflow 6: bandwidth, measured badly on purpose

A copy of a 1 GiB array and a sum over it, with 1 to 16 PyTorch threads. This is a crude test, and on the busy laptop it is also noisy; I include it because it shows why the lesson does not use a measured bandwidth for the CPU.

```text
torch 2.14.1+cu130, logical CPUs 16 by default
 threads   copy GB/s (read+write)   sum GB/s (read only)
       1                      8.7                    5.7
       2                     11.7                    6.3
       4                     20.4                   14.1
       8                     16.9                    7.9
      16                     12.0                   13.7
```

The best copy rate was 20 GB/s (read plus write) at 4 threads and it got worse at 8 and 16 threads, where other processes were competing for the same cores and memory. With another 85 percent load on the machine, the measured numbers say that the machine was busy, not what the memory can do. A bandwidth tool such as a STREAM benchmark on an otherwise idle machine is what you would use to find the real figure. I did not run one.

---

## Going deeper

**Mixed formats.** The "Q4_K_M" file in this lesson averages 6.16 bits per weight over the whole model because the token-embedding table (Q5_0) and the output matrix (Q8_0) are 267 and 146 MB, which together are more than the transformer layers themselves (29 MB of Q4_K and 43 MB of Q6_K). This is a property of a small model with a 152k vocabulary, not of the format: a larger model has a smaller embedding share, so the same format name averages fewer bits (I did not measure a larger model here). The practical rule is to read the tensor table, as in Workflow 2, and not to compute the size from the name.

**KV cache as a share of the bytes.** For the 0.5B model the KV cache is 12 KiB per token. At 32,768 tokens it is 403 MB: more than the 346 MB a Q4_0 step streams in weights, so for a long context the cache is the larger share of the bytes read per token. For a larger model the weights dominate for longer, but the same effect arrives at long contexts (lesson 05).

**The compute side.** Apple's chips and a PC's integrated GPU or NPU change how fast prefill runs far more than batch-1 decode, which belongs to the memory. The llama.cpp thread reports the two separately for that reason: for the M2 Ultra with Q4_0 the printed prompt-processing rate is 1,238.48 tokens per second and the generation rate 94.27, a ratio of 13. A purchase decision for a local assistant needs both columns.

**Unified memory.** The MLX documentation (read 2026-12-24) says that on Apple silicon "the CPU and GPU have direct access to the same memory pool" and that in MLX, "rather than moving arrays to devices, you specify the device when you run the operation". That removes the PCIe copy that costs 10 GB/s on this machine's discrete GPU, so a weight file never has to be moved at all. It does not remove the limit of the pool's bandwidth, and it does not remove the limit of its size: a 70B model in Q4_0 (39.7 GB) needs more memory than a 32 GB machine has, whatever the chip. MLX's own example (an M1 Max, a matrix multiply on the GPU and many small operations on the CPU) is faster split across the two, 1.4 ms against 2.8 ms: unified memory lets the two work on the same arrays without a copy.

**What I did not measure.** No Apple silicon, no idle-machine bandwidth, no AVX-512 or AMX path (this CPU has neither AVX-512 nor a matrix extension that I checked), no mixed CPU and GPU offload (llama.cpp's `n_gpu_layers`), and no model larger than 0.5B on this machine. The lesson's claims about those come from the pages cited, or are not made.

---

## Hands-on lab: measure a local model on your own machine

**Goal.** Compute the decode ceiling for your machine, read the real bytes of a model, measure decode and prefill on CPU, and compare. All steps are done here on the shared laptop; your numbers will differ, and an idle machine will be faster and steadier.

**Setup.** `pip install llama-cpp-python gguf` (if the newest prebuilt CPU wheel crashes with an illegal-instruction error on your CPU, try an older one, as in Workflow 3), and download the five GGUF files of `Qwen/Qwen2.5-0.5B-Instruct-GGUF` that the lesson names (fp16, q8_0, q4_k_m, q4_0, q2_k). Check each file's size against the server's `content-length` before you use it. Steps 1 and 4 use only the standard library.

### Step 1: put your own numbers into Program A

Replace the `PEAK` line with the bandwidth of your memory (look up your RAM's speed and channel count, or use a STREAM result) and the `FORMATS` numbers with those you measure in steps 2 and 3. The program prints the ceiling, the implied streaming rate and the speed-up against 16-bit. The two columns to compare are `size vs F16` and `speed vs F16`: if the speed-up is much smaller than the size reduction, your machine is limited by something other than the bytes.

### Step 2: read the bytes

Run Workflow 2's program on your files. The output on this machine is above: per-step streams of 988, 525, 392, 346 and 333 MB.

### Step 3: measure decode and prefill

Run Workflow 3 at two thread counts, and Workflow 5 on one file. On this machine the best decode speeds went from 17.6 (16-bit) to 42.4 tokens per second (Q2_K) at 4 threads, and the prefill-to-decode ratio at 8 threads was 5.8. Record the median as well as the best, and write down what else was running.

### Step 4: predict and check with the formula

Using the 4-thread columns of the Program A output, compute the decode speed a Q4_0 file would have if speed followed bytes exactly from the 16-bit file, and compare it with the measured one.

### Change one thing and predict

At a 32,768-token context, how many tokens per second does the ceiling formula give for the Q4_0 file of the 0.5B model on 51.2 GB/s, with and without the KV cache term? What does that say about long conversations?

<details>
<summary>Answer</summary>

Without the cache the ceiling is `51,200 / 346 = 148` tokens per second (the `Q4_0` row of Program A). With the 403 MB cache at 32,768 tokens the bytes per token are `346 + 403 = 749 MB`, so the ceiling is `51,200 / 749 = 68` tokens per second, less than half. The cache read per step grows with the context, so a long conversation on a small model is slower per token than a short one, by a factor you can compute before you run anything.

</details>

### Stretch

Add the output of a fifth measurement to Program A: the rate of an `n_gpu_layers=0` run against a run with all layers offloaded to a GPU, on a machine where both are possible. Decide what you would expect from the ratio of the two memory bandwidths and check. No solution is given.

### What you should have noticed

The decode speed follows the bytes streamed, but not to the last factor: a file three times smaller was 2.4 times faster at best, and under load the medians were far from the bests. The file name of a quantised model says little about its bytes. A small model is limited by per-step overhead as much as by bandwidth, on a CPU and on a GPU. And a published Apple-silicon table reaches a falling fraction of the ceiling as the bus widens.

---

## Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: A 4-bit file is 2.9 times smaller than the 16-bit one but only 2 times faster</b></summary>

**Situation.** You quantise a model and expect a speed-up equal to the size reduction.

**Question.** Where do the missing factors go, and what do you check?

**Answer.** In Program A the 4-thread speed-up from F16 to Q4_0 is 1.97 times for a 2.86 times smaller stream (988 to 346 MB). Check the tensor table for mixed types (145 MB of the Q4_0 file is Q8_0), the per-step overhead (attention, normalisation, synchronisation) that does not shrink with the file, and the cost of dequantising each block. Measure at several thread counts and context lengths; on a busy machine also compare the medians and the bests.

</details>

<details>
<summary><b>Checkpoint 2: Half-precision weights decode no faster than full precision on a CPU</b></summary>

**Situation.** With PyTorch on the CPU, bfloat16 weights (988 MB) decode at 4.5 to 5.0 tokens per second and float32 weights (1,976 MB) at 4.2 to 5.2.

**Question.** Is memory bandwidth the limit?

**Answer.** Not in that run: halving the bytes did not change the speed, so something else set it. Candidates are the arithmetic on a type the CPU converts in software or with slower instructions, the Python overhead of each layer and the sharing of the CPU with other jobs. The test is to change one thing at a time (threads, dtype, batch size) while watching the load, and to compare with a runtime that has its own optimised kernels, as llama.cpp's results on the same model do (17.6 to 42.4 best tokens per second).

</details>

<details>
<summary><b>Checkpoint 3: A model that fits in memory is unusably slow after a long document</b></summary>

**Situation.** A local assistant answers quickly at the start of a conversation and slowly after a long pasted document.

**Question.** What are the two causes, and how do you tell them apart?

**Answer.** Prefill: the document must be read before the first token, at a rate that was 123 tokens per second in the best case here, so a 2,000-token document costs about 16 seconds, and that is a compute number. Decode: every step now also reads the KV cache, 12 KiB per token for the 0.5B model, so 32,768 tokens add 403 MB to each step's bytes. Time the first token and the later tokens separately, and compute the cache size from the model's config.

</details>

---

## Key takeaways

- **What limits decode speed on a CPU or a Mac?** Memory bandwidth divided by the bytes streamed per token: the Apple benchmark thread's rows reached 44 to 77 percent of that ceiling, never above it.
- **Which bytes count?** The weight tensors read each step plus the KV cache, but not the input embedding table: for the 16-bit 0.5B model the file is 1,266 MB and a step streams 988 MB.
- **What does "4-bit" mean in bytes?** Q4_0 tensors are 4.50 bits per weight, Q8_0 8.50 and Q5_0 5.50, and the file's name hides mixes: the Q4_0 file here has 145 MB of Q8_0 inside it.
- **How much does quantisation speed up decode?** Less than the size ratio: the 988 MB to 333 MB file (3.0 times smaller) went from 17.6 to 42.4 best tokens per second at 4 threads, 2.4 times, and only 1.7 times at 8.
- **Why is prefill faster than decode?** Each weight is used for every prompt token in one pass: the best prefill rate was 123 tokens per second against 21 for decode, 5.8 times.
- **Why can a small model on a GPU be slow?** Its 24 layers are launched one by one from Python: the GPU run streamed 25 GB/s of a measured 195 GB/s, 13 percent of the bandwidth ceiling.
- **Do more threads always help?** No: on a busy 16-core laptop 8 threads were not reliably faster than 4, and the medians were far below the best steps.
- **Does a 70B model run on a 32 GB machine?** Not even at Q4_0 (39.7 GB of weights); the table shows what a larger unified memory (Apple prints up to 64 and 128 GB for the M4 Pro and M4 Max) and its 273 or 546 GB/s would give: 6.4 and 12.9 tokens per second at the ceiling.

## Glossary: terms in one line

- **GGUF**: llama.cpp's single-file model format: metadata, tokenizer and tensors, each stored in a type such as F16, Q8_0 or Q4_K.
- **quantisation**: storing weights in fewer bits per weight (with a shared scale per block) so that fewer bytes must be streamed per token.
- **Q4_0 / Q8_0**: block formats at 4.50 and 8.50 bits per weight including the scales, as read from real tensors.
- **unified memory**: Apple silicon's single memory pool shared by CPU and GPU, so no copy moves weights between them.
- **prefill**: processing the prompt in one pass, where each weight is reused for every prompt token; compute-bound.
- **decode**: generating one token per pass, reading every weight once; bandwidth-bound.
- **decode ceiling**: memory bandwidth divided by bytes read per token, an upper bound on tokens per second at batch 1.
- **TG / PP**: the llama.cpp benchmark names for text generation (decode) and prompt processing (prefill) speeds.

---

## Further Reading & Sources

All of these were opened on 2026-12-24 while writing the lesson.

- [Performance of llama.cpp on Apple Silicon M-series (discussion 4167)](https://github.com/ggml-org/llama.cpp/discussions/4167) - the benchmark command, the Llama 2 7B model and the table rows used in Program B.
- [Apple introduces M4 Pro and M4 Max](https://www.apple.com/newsroom/2024/10/apple-introduces-m4-pro-and-m4-max/) - the 273 GB/s and 546 GB/s bandwidth figures and the 64 GB and 128 GB maximum unified memory.
- [MLX documentation: Unified Memory](https://ml-explore.github.io/mlx/build/html/usage/unified_memory.html) - CPU and GPU share one memory pool; the device is chosen per operation.
- [Qwen/Qwen2.5-0.5B-Instruct-GGUF](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) - the five GGUF files measured (file list and sizes from the model repository).
- Model configs: Qwen2.5-0.5B-Instruct, Llama 3 8B and Llama 2 7B `config.json` files from the local Hugging Face cache, Llama 3 70B from the lesson 12 source.
- NVIDIA laptop comparison page and the lesson 12 source list for the 288 GB/s figure of this laptop's GPU.

## Next

Continue to **[15-capstone-project](../15-capstone-project/README.md)** to put the track together in a sizing report.
