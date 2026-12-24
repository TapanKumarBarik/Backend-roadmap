# Why GPUs, Not CPUs

> **Difficulty**: Intermediate | **Estimated Time**: 55m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of AI Processor Selection:** A CPU is built to finish **one** job quickly (large caches, branch prediction, a few dozen fast threads); a GPU is built to finish **a very large number of similar, independent jobs** per second (thousands of simple lanes, memory with far more bandwidth). A transformer spends almost all of its arithmetic in matrix multiplications, whose output cells are independent, so it is the second kind of job. Before you pick hardware, write down two numbers for it: **FLOP/s** (how much arithmetic per second) and **bytes/s** (how much memory traffic per second). Almost every cost question in this track is one of those two divided into a job's size.

---

## 1. The question this lesson answers

Every earlier track treated a language model as software: tokens go in, matrices get multiplied, tokens come out. This track asks what that costs in hardware, and it starts with the question every newcomer asks: **why are language models trained and served on GPUs, and not on the processor inside an ordinary laptop or server?**

After this lesson you will be able to:

- explain the difference between a latency-optimised and a throughput-optimised processor, and say which kind of work belongs on which;
- show, with a short program, why a matrix multiplication is "a lot of independent small jobs" and why a recurrence is not;
- measure the two numbers that bound an AI workload (arithmetic rate and memory bandwidth) on your own machine, with the commands used here;
- estimate, from those two numbers and the `2N` / `6N` rules, why a CPU cannot train a large model and what a small GPU can and cannot do;
- name three situations where a GPU is the *wrong* choice.

Everything in the rest of the track, which GPU, how much VRAM, whether a model fits, what a cloud bill looks like, is a consequence of the idea in this lesson. The inside of a GPU comes next, in [Lesson 01](../01-gpu-architecture-for-software-engineers/README.md).

**How the numbers in this lesson were produced.** Specification numbers come from vendor pages and documents that were opened while writing it (the links are at the end, each with the date it was read). Every other number comes from a program run on **one laptop**: an Intel Core Ultra 7 255H CPU (16 cores) with 32 GiB of RAM and an **NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU** (6 GB of VRAM, driver 621.47, CUDA 13.5), running Windows, with PyTorch 2.14.1 (CUDA 13.0 build). It is a small, low-power GPU, nothing like a datacenter card, and it was shared with other jobs while it was measured (the CPU was 70 to 90% busy with other work in every run, and each program prints the load it saw). Read the measurements as "what happened here, once", and compare the *ratios*, not the digits.

---

## 2. Visual Mental Models: Latency Silicon and Throughput Silicon

"Fast" names two different engineering targets:

- **Latency**: how long one task takes from start to finish. Handling one web request, or running a loop where each step needs the previous step's answer.
- **Throughput**: how many tasks finish per second, however long each one takes.

NVIDIA's own CUDA Programming Guide puts the design difference in one sentence: a CPU "is designed to excel at executing a serial sequence of operations (called a thread) as fast as possible" and runs a few tens of threads in parallel, while a GPU "is designed to excel at executing thousands of threads in parallel, trading off lower single-thread performance to achieve much greater total throughput". The same page says GPUs "devote more transistors to data processing units", while CPUs "dedicate more transistors to data caching and flow control".

```mermaid
flowchart TD
    CPU["CPU: spend silicon on caches, branch prediction, out-of-order logic"] --> CPUR["A few dozen fast threads. Best at: one request, serial code, branchy logic"]
    GPU["GPU: spend silicon on math lanes and wide memory"] --> GPUR["Thousands of slower threads. Best at: millions of similar independent operations"]
```

The reason the second design suits transformers is visible in the arithmetic. Multiplying an $M \times K$ matrix $A$ by a $K \times N$ matrix $B$ gives an $M \times N$ matrix $C$ in which every cell is its own dot product:

$$C[i][j] = A[i][0]\,B[0][j] + A[i][1]\,B[1][j] + \dots + A[i][K-1]\,B[K-1][j]$$

No cell needs another cell's result, so the cells can be computed in any order, or all at once, and the answer is identical. A $4096 \times 4096$ output has 16.8 million independent cells. Contrast a recurrence such as $h_t = \tanh(1.5\,h_{t-1} + 0.1)$: step 1,000 cannot start before step 999 has finished. That dependency chain is why recurrent networks (Track 00, lesson 04) were awkward to speed up, and why the Transformer paper says dot-product attention "is much faster and more space-efficient in practice, since it can be implemented using highly optimized matrix multiplication code".

```mermaid
flowchart TD
    A["Inputs A and B: read-only, shared by every worker"] --> W1["Worker for tile (0,0): writes only its own tile of C"]
    A --> W2["Worker for tile (0,1): writes only its own tile of C"]
    A --> W3["Worker for tile (1,0): writes only its own tile of C"]
```

```mermaid
flowchart TD
    H0["h0"] -- "needs h0" --> H1["h1 = tanh(1.5 * h0 + 0.1)"]
    H1 -- "needs h1" --> H2["h2 = tanh(1.5 * h1 + 0.1)"]
    H2 -- "needs h2" --> H3["h3 ... h999: strictly one after another"]
```

The first picture is a job a throughput machine eats: workers share only read-only inputs and each writes its own output. The second is the opposite: a chain. A GPU has no way to speed up a chain, and Section 5 measures how badly it does at one.

Two more diagrams describe where the time goes once the work is parallel. Every operation needs numbers moved from memory to the math units, so there are two ceilings:

```mermaid
flowchart TD
    M["Memory: bytes per second the chip can move"] --> U["Math units: floating-point operations per second"]
    U --> T["Time for a job = the LARGER of (bytes moved / bandwidth) and (operations / FLOP/s)"]
```

A job whose time is set by the first term is **memory-bound**, and one set by the second is **compute-bound**. Lesson 03 builds the full model (the *roofline*); this lesson only needs the idea, because it explains the two facts a first measurement on any machine shows:

- training a large model is limited by the **arithmetic** rate, which is why the GPU's thousands of lanes matter;
- generating text one token at a time for one user is limited by **memory bandwidth**, because every weight has to be read once per token and each weight is used for only about one multiply-add.

> [!NOTE]
> **Analogy: a sports car and a freight train.** The car gets one passenger across town in minutes; the train takes longer to start and is useless for a single passenger, but moves a thousand tonnes per trip. For "one parcel", buy the car. For "a million identical parcels", the train is not a bit better, it is a different kind of machine. Neither is "faster" in general.

### Where each kind of work lands in a model's life

| Piece of an LLM system | Kind of work | Usual home |
| :--- | :--- | :--- |
| Matrix multiplications in attention and feed-forward layers (training and the prompt phase) | huge, independent, regular | GPU (arithmetic-bound) |
| Generating one token for one user | read all the weights, little math per byte | GPU memory bandwidth (memory-bound) |
| Softmax, normalisation, residual adds | little arithmetic per byte moved | GPU, but limited by bandwidth (Lesson 03) |
| Tokenisation, request routing, retrieval, orchestration | branchy, small, latency-sensitive | CPU |

---

## 3. Worked Example: Could I Train or Serve a 7B Model on This Laptop?

> [!NOTE]
> **A constructed planning exercise, not a real incident.** The 7-billion-parameter model and the one-trillion-token training run are hypothetical round numbers, chosen to show the method. The speeds are the ones measured on this laptop in Section 5 (one run each, labelled). No cost or outage is claimed. The program in Section 4 does the arithmetic.

**Setup.** You have a hypothetical model with $N = 7 \times 10^9$ parameters. You want to answer three questions from two measured numbers and two textbook rules:

1. **Do the weights even fit?** 16-bit weights take 2 bytes each: $7 \times 10^9 \times 2 = 14 \times 10^9$ bytes, which is 13.04 GiB. This laptop's GPU has 6,086 MiB (5.9 GiB) as the driver reports it. **They do not fit**, before counting a single byte of anything else. With 4-bit weights (about half a byte per parameter) they take 3.26 GiB and *do* fit, which is why quantisation (Track 04) matters on small GPUs.
2. **How long does training take?** Kaplan et al. (2020) estimate training compute as about $C \approx 6N$ floating-point operations per training token (about $2N$ for the forward pass and twice that for the backward pass), counting non-embedding parameters. For $D = 10^{12}$ tokens that is $6 \times 7 \times 10^9 \times 10^{12} = 4.2 \times 10^{22}$ operations. Divide by a rate in FLOP/s to get seconds. This is a lower bound on time, because it assumes the chip does nothing but matmuls at its best measured rate.
3. **How fast can it generate one token at a time?** Each generated token for one user (batch size 1) needs every weight once, so the time per token is at least *weight bytes / memory bandwidth*, and the ceiling on tokens per second is the reciprocal.

**The numbers.** From this laptop's runs in Section 5: the CPU's best matmul rate was about 169 GFLOP/s (the best of the thread counts tried at $n = 4096$) and its memory copy about 20.7 GB/s; the GPU's best 16-bit matmul rate was about 22.2 TFLOP/s and its elementwise-add rate about 201 GB/s. For a comparison point, NVIDIA's H100 SXM page lists 1,979 TFLOPS of BF16 *with sparsity* (so about 989 TFLOPS dense: the A100 datasheet and the Hopper white paper both list the with-sparsity figure as exactly twice the dense one), 3.35 TB/s of memory bandwidth and 80 GB of memory.

**The result** (printed by the program in Section 4):

| Processor | 7B bf16 weights fit? | Decode ceiling, 7B bf16 | 6ND for 7B on 1T tokens |
| :--- | :--- | :--- | :--- |
| This laptop's CPU | yes (32 GiB of RAM) | 1.5 tokens/s | about 7,875 years |
| This laptop's GPU | **no** (13.04 GiB against 5.9 GiB) | (cannot run) | about 60 years |
| One H100 SXM, datasheet | yes | 239 tokens/s | about 1.3 years |

Three lessons sit in that small table:

- **Even the datacenter GPU needs about a year at its dense peak**, which is why real training runs use thousands of GPUs at once (Lessons 09 to 11). The point is not that one GPU is hopeless, it is how large the job is.
- **The laptop CPU is not slow at arithmetic by accident, it is slow by ratio.** At 169 GFLOP/s it does a respectable amount of arithmetic per second, but the training job is $4.2 \times 10^{22}$ operations.
- **Generation at batch size 1 is a bandwidth problem.** The CPU ceiling is 1.5 tokens/s because 14 GB has to cross a 20 GB/s memory system per token. With 4-bit weights the same arithmetic gives 5.9 tokens/s on the CPU and 57.5 on this GPU. No faster arithmetic would change those numbers, only fewer bytes or more bandwidth would.

**What the table does not say.** These are ceilings. A real training run does not sustain the peak matmul rate, a real decode step also reads a key-value cache and pays launch overheads, and nothing here counts the cost of the data pipeline. Treat each cell as "no better than this".

---

## 4. Runnable Python Examples

Both programs use only the Python standard library, so the Run button runs them in your browser. The outputs shown were produced by running them locally.

### Program 1: Independent Tiles, Dependent Steps

The program computes an $8 \times 8$ product in four $4 \times 4$ tiles, in a random order, and checks that the answer is the one a plain loop gives. Then it shows what a recurrence does when you try to skip ahead.

```python
import math
import random

rng = random.Random(1)
n, tile = 8, 4
A = [[rng.uniform(-1, 1) for _ in range(n)] for _ in range(n)]
B = [[rng.uniform(-1, 1) for _ in range(n)] for _ in range(n)]

def cell(i, j):
    """One output cell is one dot product: row i of A with column j of B. It reads inputs only."""
    return sum(A[i][p] * B[p][j] for p in range(n))

reference = [[cell(i, j) for j in range(n)] for i in range(n)]

# Split C into tiles. Each tile needs only a strip of A's rows and a strip of B's columns.
tiles = [(i, j) for i in range(0, n, tile) for j in range(0, n, tile)]
order = list(range(len(tiles)))
rng.shuffle(order)                         # compute the tiles in a random order
C = [[None] * n for _ in range(n)]
for idx in order:
    i0, j0 = tiles[idx]
    for i in range(i0, i0 + tile):
        for j in range(j0, j0 + tile):
            C[i][j] = cell(i, j)
print("tiles:", len(tiles), "| order used:", order)
print("same answer as the plain loop:", all(C[i][j] == reference[i][j] for i in range(n) for j in range(n)))

# Contrast: a recurrence. Step t needs the result of step t-1, so there is no order to shuffle.
def recurrence(h, steps):
    for _ in range(steps):
        h = math.tanh(1.5 * h + 0.1)
    return h

h10 = recurrence(0.2, 10)
print("recurrence after 10 steps:", round(h10, 6))
# To get step 10 we had to do steps 1..9 first. Starting step 10 from a wrong step-9 value gives a wrong answer:
print("step 10 from a guessed step 9:", round(math.tanh(1.5 * 0.0 + 0.1), 6), "(not", f"{h10:.6f})")
```

**Output:**

```text
tiles: 4 | order used: [1, 3, 2, 0]
same answer as the plain loop: True
recurrence after 10 steps: 0.893812
step 10 from a guessed step 9: 0.099668 (not 0.893812)
```

The tile order, `[1, 3, 2, 0]`, came from a seeded shuffle, so it is the same on every run; any other order gives the same product, because no tile reads another tile's output. The recurrence shows the contrast: starting step 10 from a wrong step-9 value gives 0.099668, not 0.893812. Sixteen workers could each take one tile of a $64 \times 64$ product and never speak to each other. That is the whole reason thousands of GPU lanes are useful for a transformer.

### Program 2: The Budget Calculator

This is the program behind the worked example: given a processor's matmul rate, its memory bandwidth and its memory size, print whether the weights fit, the best-case tokens per second at batch size 1, and the `6ND` training time.

```python
# Planning arithmetic, not a benchmark. The first two rows are numbers MEASURED on this laptop (one run each, 2026-12-24,
# lesson 00's CPU and GPU tables and bandwidth test); the third is a datasheet number.
PROCESSORS = {
    #                          matmul FLOP/s   memory bytes/s   memory it can hold
    "this laptop's CPU":      (169e9,           20.7e9,          31.5 * 2**30),
    "this laptop's GPU":      (22.2e12,         201.4e9,         6086 * 2**20),
    "H100 SXM (datasheet)":   (989e12,          3.35e12,         80e9),
}
# H100: NVIDIA's page lists 1,979 TFLOPS BF16 *with sparsity*; dense is half of that. 3.35 TB/s and 80 GB from the same page.

def report(name, n_params, bytes_per_param, train_tokens):
    print(f"\n{name}: {n_params / 1e9:.3f}B parameters, weights {n_params * bytes_per_param / 2**30:.2f} GiB at {bytes_per_param} bytes each")
    print(f"  {'':22}{'weights fit?':>13}{'decode ceiling':>16}{'6ND training time':>20}")
    for proc, (flops, bw, mem) in PROCESSORS.items():
        fits = ("yes" if n_params * bytes_per_param < mem else "NO")
        tok_s = bw / (n_params * bytes_per_param)                   # batch 1: every weight is read once per token
        secs = 6 * n_params * train_tokens / flops                  # 6 FLOPs per parameter per training token (Kaplan et al.)
        years = secs / 86400 / 365.25
        when = f"{years:,.0f} years" if years >= 10 else (f"{years:.1f} years" if years >= 1 else (f"{secs / 86400:,.1f} days" if secs > 86400 else f"{secs / 3600:,.1f} hours"))
        print(f"  {proc:<22}{fits:>13}{tok_s:>11,.1f} tok/s{when:>20}")

report("A hypothetical 7B model, bf16, trained on 1T tokens", 7e9, 2, 1e12)
report("A hypothetical 7B model, 4-bit weights (0.5 byte each), same 1T tokens (training time is unchanged)", 7e9, 0.5, 1e12)
report("SmolLM2-135M (a real model, 134,515,008 parameters), bf16, one pass over 1B tokens", 134_515_008, 2, 1e9)
print("\nAll times assume 100% of the matmul rate and no other cost: lower bounds. Decode ceilings count only the weight bytes.")
```

**Output:**

```text

A hypothetical 7B model, bf16, trained on 1T tokens: 7.000B parameters, weights 13.04 GiB at 2 bytes each
                         weights fit?  decode ceiling   6ND training time
  this laptop's CPU               yes        1.5 tok/s         7,875 years
  this laptop's GPU                NO       14.4 tok/s            60 years
  H100 SXM (datasheet)            yes      239.3 tok/s           1.3 years

A hypothetical 7B model, 4-bit weights (0.5 byte each), same 1T tokens (training time is unchanged): 7.000B parameters, weights 3.26 GiB at 0.5 bytes each
                         weights fit?  decode ceiling   6ND training time
  this laptop's CPU               yes        5.9 tok/s         7,875 years
  this laptop's GPU               yes       57.5 tok/s            60 years
  H100 SXM (datasheet)            yes      957.1 tok/s           1.3 years

SmolLM2-135M (a real model, 134,515,008 parameters), bf16, one pass over 1B tokens: 0.135B parameters, weights 0.25 GiB at 2 bytes each
                         weights fit?  decode ceiling   6ND training time
  this laptop's CPU               yes       76.9 tok/s           55.3 days
  this laptop's GPU               yes      748.6 tok/s          10.1 hours
  H100 SXM (datasheet)            yes   12,452.1 tok/s           0.2 hours

All times assume 100% of the matmul rate and no other cost: lower bounds. Decode ceilings count only the weight bytes.
```

The 4-bit row shows that quantisation helps the first two columns and does nothing for the third: training time depends on operations, not on how the weights are stored. The last block is a real model, SmolLM2-135M (134,515,008 parameters, read from its files in Section 5): its weights are 0.25 GiB, so it fits everywhere, and one pass over a billion tokens would take about 10 hours at this GPU's best measured matmul rate, if everything else were free. Small models are a different regime from large ones.

---

## 5. Practical CLI Workflows: Measure Your Own Machine

Start with what the machine is. These commands need the NVIDIA driver; the second one needs a CUDA build of PyTorch (a CPU-only build prints `CUDA available: False`, and everything below that mentions the GPU will not run).

```bash
nvidia-smi --query-gpu=name,driver_version,memory.total,power.limit,clocks.max.sm,clocks.max.memory --format=csv
python -c "import torch; print('CUDA available:', torch.cuda.is_available(), '| devices:', torch.cuda.device_count(), '|', torch.cuda.get_device_name(0))"
```

```text
name, driver_version, memory.total [MiB], power.limit [W], clocks.max.sm [MHz], clocks.max.memory [MHz]
NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU, 621.47, 6113 MiB, [N/A], 3090 MHz, 12001 MHz
```

```text
CUDA available: True | devices: 1 | NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU
```

`power.limit` prints `[N/A]` here (the driver does not report it on this system), and the 6,113 MiB is the memory the driver reports before any overhead. A short probe of the device through PyTorch gives the architecture-level facts that Lesson 01 explains:

```python
import torch
p = torch.cuda.get_device_properties(0)
print("torch", torch.__version__, "| CUDA runtime", torch.version.cuda)
print("name              :", p.name)
print("compute capability:", f"{p.major}.{p.minor}")
print("SMs               :", p.multi_processor_count)
print("VRAM (driver)     :", f"{p.total_memory / 2**20:,.0f} MiB")
print("L2 cache          :", f"{p.L2_cache_size / 2**20:.0f} MiB")
print("max threads per SM:", p.max_threads_per_multi_processor)
print("registers per SM  :", f"{p.regs_per_multiprocessor:,}")
print("shared mem per SM :", f"{p.shared_memory_per_multiprocessor // 1024} KiB")
print("shared per block  :", f"{p.shared_memory_per_block // 1024} KiB (default), {p.shared_memory_per_block_optin // 1024} KiB (opt-in)")
print("warp size         :", p.warp_size)
print("SM clock (max)    :", f"{p.clock_rate / 1e6:.3f} GHz")
print("memory bus width  :", p.memory_bus_width, "bits (as the driver reports it)")
print("memory clock      :", f"{p.memory_clock_rate / 1e6:.3f} GHz (as the driver reports it)")
```

```text
torch 2.14.1+cu130 | CUDA runtime 13.0
name              : NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU
compute capability: 12.0
SMs               : 14
VRAM (driver)     : 6,086 MiB
L2 cache          : 24 MiB
max threads per SM: 1536
registers per SM  : 65,536
shared mem per SM : 100 KiB
shared per block  : 48 KiB (default), 99 KiB (opt-in)
warp size         : 32
SM clock (max)    : 1.792 GHz
memory bus width  : 112 bits (as the driver reports it)
memory clock      : 12.001 GHz (as the driver reports it)
```

The laptop GPU has **14 streaming multiprocessors**. NVIDIA's comparison table for its laptop workstation GPUs lists this part (RTX PRO 500 Blackwell Generation) with 1,792 CUDA cores, 6 GB of GDDR7 on a 96-bit interface, 35 to 75 W of board power and a peak FP32 rate of 9.2 TFLOPS "based on GPU boost clock". 14 multiprocessors times 128 FP32 lanes each is 1,792, which is where that core count comes from. Note one disagreement to carry forward: the driver reports a memory bus width of 112 bits, while NVIDIA's table says 96. Lesson 03 settles which is closer by measuring.

### The same matmul on the CPU and the GPU

The first measurement is the plain one: multiply two $n \times n$ matrices and divide the operations ($2n^3$) by the time. The CPU is run with 1, 4, 8 and 16 threads, because on a machine that other jobs are using, more threads are not automatically faster.

```python
import time, torch
from common import load_report, warm_up_gpu

def cpu_time(f, repeats):
    f(); best = float("inf")
    for _ in range(repeats):
        t0 = time.perf_counter(); f(); best = min(best, time.perf_counter() - t0)
    return best

def gpu_time(f, repeats):
    f(); torch.cuda.synchronize(); best = float("inf")
    s, e = torch.cuda.Event(enable_timing=True), torch.cuda.Event(enable_timing=True)
    for _ in range(repeats):
        s.record(); f(); e.record(); torch.cuda.synchronize()
        best = min(best, s.elapsed_time(e) / 1e3)
    return best

THREADS = (1, 4, 8, 16)
print(f"torch {torch.__version__} | {load_report()}")
print("GFLOP/s, best of several runs of the same n x n matmul (float32 on the CPU and the GPU, float16 on the GPU)")
print(f"{'n':>5} | " + "".join(f"{f'CPU {t} thr':>11}" for t in THREADS) + f" | {'GPU fp32':>9}{'GPU fp16':>10} | GPU fp16 / best CPU")
torch.manual_seed(0)
warm_up_gpu()
for n in (128, 512, 1024, 2048, 4096):
    flops = 2 * n**3
    a, b = torch.randn(n, n), torch.randn(n, n)
    cpu = []
    for t in THREADS:
        torch.set_num_threads(t)
        cpu.append(flops / cpu_time(lambda: a @ b, 10 if n <= 1024 else 4) / 1e9 if not (n == 4096 and t == 1) else float("nan"))
    ag, bg = a.cuda(), b.cuda()
    rg = flops / gpu_time(lambda: ag @ bg, 60) / 1e9
    ah, bh = ag.half(), bg.half()
    rh = flops / gpu_time(lambda: ah @ bh, 60) / 1e9
    cells = "".join(f"{c:11.0f}" if c == c else f"{'-':>11}" for c in cpu)
    print(f"{n:5d} | {cells} | {rg:9.0f}{rh:10.0f} | {rh / max(c for c in cpu if c == c):10.0f}x")
```

```text
torch 2.14.1+cu130 | background load before the run: CPU 78% busy, GPU 0% busy with 0 MiB of VRAM already in use
GFLOP/s, best of several runs of the same n x n matmul (float32 on the CPU and the GPU, float16 on the GPU)
    n |   CPU 1 thr  CPU 4 thr  CPU 8 thr CPU 16 thr |  GPU fp32  GPU fp16 | GPU fp16 / best CPU
  128 |          24          1          2          0 |       192       305 |         13x
  512 |          22         54         28         27 |      2362     12672 |        235x
 1024 |          27        109        115        136 |      4676     20189 |        148x
 2048 |          35         72         66          6 |      4919     22197 |        309x
 4096 |           -         81        169         21 |      5037     22067 |        131x
```

How to read it:

- **The CPU columns are noisy, and the 16-thread column is often the worst.** With other jobs keeping most cores busy, a library that starts one worker thread per core waits for whichever thread was descheduled: at $n = 2048$ the 16-thread run managed 6 GFLOP/s, less than a single thread (35). The best multi-thread value anywhere in the table is 169 GFLOP/s (8 threads, $n = 4096$). The CPU's real, uncontended peak is higher than any number here; this table shows what a CPU delivers on a shared machine, which is also what a server running several jobs delivers, and it is a small lesson in thread oversubscription.
- **The GPU's 16-bit column reaches about 22 TFLOP/s ($n = 2048$ and $4096$) and its 32-bit column about 5 TFLOP/s.** The gap between them is the tensor cores, the subject of Lesson 02.
- **Small products do not pay.** At $n = 128$ the product is 4.2 million operations, and the GPU reaches only 305 GFLOP/s of its 22,000: launching a kernel costs more than doing that much work. A GPU is a bet that there is enough work to keep thousands of lanes busy. By $n = 512$ the 16-bit GPU rate is 12.7 TFLOP/s, and the lab below finds the size where it overtakes a single CPU thread.
- **Compare ratios, not digits.** Four runs of this table made while writing the lesson gave the GPU's 16-bit rate at $n = 512$ as 3,254, 7,661, 12,807 and 12,672 GFLOP/s: other jobs were using the laptop GPU at times, and its clocks move with temperature and power. The larger sizes were much steadier (20 to 22 TFLOP/s).

### The pure-Python loop against a library, on the same CPU

Here is the experiment that is often misread as "GPUs are 1,000 times faster". It is **not** a GPU measurement. It runs the same product three ways on the *same CPU*, to show how much of a "speed-up" is only removing interpreter overhead and using vector instructions.

```python
import time
import numpy as np

def matmul_triple_loop(A, B):
    """Pure Python: one multiply-add at a time, like a single fast worker."""
    n, k, m = len(A), len(B), len(B[0])
    C = [[0.0] * m for _ in range(n)]
    for i in range(n):
        for j in range(m):
            s = 0.0
            for p in range(k):
                s += A[i][p] * B[p][j]
            C[i][j] = s
    return C

def matmul_dot_per_cell(A, B):
    """One NumPy dot product per output cell: parallel inside the dot, serial across cells."""
    C = np.empty((A.shape[0], B.shape[1]))
    for i in range(A.shape[0]):
        for j in range(B.shape[1]):
            C[i, j] = np.dot(A[i, :], B[:, j])
    return C

def best_of(fn, repeats):
    best = float("inf")
    for _ in range(repeats):
        t0 = time.perf_counter(); fn(); best = min(best, time.perf_counter() - t0)
    return best

n = 128
rng = np.random.default_rng(0)
A, B = rng.standard_normal((n, n)), rng.standard_normal((n, n))
flops = 2 * n**3                       # n^3 multiply-adds, each counted as 2 FLOPs
reference = A @ B
A_list, B_list = A.tolist(), B.tolist()

t_loop = best_of(lambda: matmul_triple_loop(A_list, B_list), 3)
t_cell = best_of(lambda: matmul_dot_per_cell(A, B), 5)
t_vec = best_of(lambda: A @ B, 200)

assert np.allclose(np.array(matmul_triple_loop(A_list, B_list)), reference)
assert np.allclose(matmul_dot_per_cell(A, B), reference)

print(f"n = {n}, FLOPs per matmul = {flops:,} (float64, NumPy {np.__version__})")
print(f"{'method':<26}{'time (ms)':>11}{'GFLOP/s':>10}{'vs loop':>10}")
for name, t in [("pure Python triple loop", t_loop), ("np.dot per output cell", t_cell), ("vectorized A @ B", t_vec)]:
    print(f"{name:<26}{t * 1e3:>11.3f}{flops / t / 1e9:>10.2f}{t_loop / t:>9.0f}x")
```

```text
n = 128, FLOPs per matmul = 4,194,304 (float64, NumPy 2.5.5)
method                      time (ms)   GFLOP/s   vs loop
pure Python triple loop       518.322      0.01        1x
np.dot per output cell         48.493      0.09       11x
vectorized A @ B                0.219     19.13     2365x
```

The two `assert` lines confirm that all three methods compute the same matrix. The factor between the loop and the library call is large (2,365x in this run), and none of it is a GPU effect: it is what an optimised, vectorised, multi-core CPU routine does against interpreted Python. A GPU pushes the same principle much further, but this table does not measure that, the previous one does.

### Memory bandwidth: the second number

A second program measures bytes per second instead of operations per second: copy 512 MiB inside the CPU's memory, inside the GPU's memory, and across the link between them (once from ordinary memory and once from page-locked, "pinned", memory).

```python
import time, torch
from common import load_report, warm_up_gpu

def best_cpu(f, repeats):
    f(); best = float("inf")
    for _ in range(repeats):
        t0 = time.perf_counter(); f(); best = min(best, time.perf_counter() - t0)
    return best

def best_gpu(f, repeats):
    f(); torch.cuda.synchronize(); best = float("inf")
    s, e = torch.cuda.Event(enable_timing=True), torch.cuda.Event(enable_timing=True)
    for _ in range(repeats):
        s.record(); f(); e.record(); torch.cuda.synchronize()
        best = min(best, s.elapsed_time(e) / 1e3)
    return best

print(load_report())
warm_up_gpu()
MIB = 2**20
for mib in (512,):
    n = mib * MIB // 4                                   # float32 elements
    src, dst = torch.ones(n), torch.empty(n)
    for threads in (16, 1):
        torch.set_num_threads(threads)
        t = best_cpu(lambda: dst.copy_(src), 15)
        print(f"CPU copy  {mib} MiB, {threads:2d} thread(s): {2 * n * 4 / t / 1e9:6.1f} GB/s  (bytes read + bytes written)")
    torch.set_num_threads(16)
    gs, gd = torch.ones(n, device="cuda"), torch.empty(n, device="cuda")
    t = best_gpu(lambda: gd.copy_(gs), 30)
    print(f"GPU copy  {mib} MiB                 : {2 * n * 4 / t / 1e9:6.1f} GB/s  (bytes read + bytes written)")
    gy = torch.empty(n, device="cuda")
    t = best_gpu(lambda: torch.add(gs, gd, out=gy), 30)
    print(f"GPU add   {mib} MiB x2 -> {mib} MiB      : {3 * n * 4 / t / 1e9:6.1f} GB/s  (2 reads + 1 write)")
    # host <-> device over the PCIe link, from ordinary and from pinned memory
    pinned = torch.empty(n, pin_memory=True)
    plain = torch.empty(n)
    t = best_gpu(lambda: gd.copy_(plain), 10)
    print(f"CPU -> GPU, ordinary memory, {mib} MiB    : {n * 4 / t / 1e9:6.1f} GB/s")
    t = best_gpu(lambda: gd.copy_(pinned), 10)
    print(f"CPU -> GPU, pinned memory,   {mib} MiB    : {n * 4 / t / 1e9:6.1f} GB/s")
```

```text
background load before the run: CPU 80% busy, GPU 50% busy with 1584 MiB of VRAM already in use
CPU copy  512 MiB, 16 thread(s):   20.7 GB/s  (bytes read + bytes written)
CPU copy  512 MiB,  1 thread(s):    9.9 GB/s  (bytes read + bytes written)
GPU copy  512 MiB                 :  196.4 GB/s  (bytes read + bytes written)
GPU add   512 MiB x2 -> 512 MiB      :  201.4 GB/s  (2 reads + 1 write)
CPU -> GPU, ordinary memory, 512 MiB    :    4.7 GB/s
CPU -> GPU, pinned memory,   512 MiB    :   11.7 GB/s
```

- The GPU's own memory moved data at **about 196 to 201 GB/s**; the CPU's memory system at about **21 GB/s** with 16 threads (about 10 GB/s with one). That ratio, roughly ten to one, is the second reason for GPUs, and for token-by-token generation it is the main one.
- **Crossing the CPU-GPU link is slow.** Ordinary host memory reached the GPU at 4.7 GB/s and pinned memory at 11.7 GB/s, against 196 to 201 GB/s inside the GPU. A model that does not fit in VRAM and is streamed from CPU memory for every token pays that price on every token, which is why "offloading" is a last resort (Lesson 04).
- 201 GB/s is a *measured copy rate*, not the chip's peak; the datasheet number is higher and Lesson 03 compares them.

### Where a GPU loses: a serial chain

The last measurement is the recurrence from the diagram, 1,000 dependent steps, on a Python float on the CPU and on a one-element tensor on the GPU.

```python
import math, time, torch
from common import warm_up_gpu

STEPS = 1000

def cpu_recurrence():
    h = 0.2
    for _ in range(STEPS):
        h = math.tanh(1.5 * h + 0.1)
    return h

def gpu_recurrence():
    h = torch.tensor(0.2, device="cuda")
    for _ in range(STEPS):
        h = torch.tanh(h * 1.5 + 0.1)          # each step waits for the one before: tiny kernels, one after another
    return h

warm_up_gpu(); gpu_recurrence(); torch.cuda.synchronize()      # warm-up
best_c = best_g = float("inf")
for _ in range(5):
    t0 = time.perf_counter(); c = cpu_recurrence(); best_c = min(best_c, time.perf_counter() - t0)
    t0 = time.perf_counter(); g = gpu_recurrence(); torch.cuda.synchronize(); best_g = min(best_g, time.perf_counter() - t0)
print(f"{STEPS}-step recurrence h = tanh(1.5 h + 0.1): CPU {c:.6f} in {best_c * 1e3:.2f} ms | GPU {g.item():.6f} in {best_g * 1e3:.2f} ms")
print(f"the GPU takes {best_g / best_c:.0f}x as long: it is a kernel launch per operation, and nothing to run in parallel")
```

```text
1000-step recurrence h = tanh(1.5 h + 0.1): CPU 0.893855 in 0.06 ms | GPU 0.893855 in 36.69 ms
the GPU takes 644x as long: it is a kernel launch per operation, and nothing to run in parallel
```

Each step on the GPU is a few tiny kernels, each launched from Python and each waiting for the previous one. There is nothing to run in parallel and the launch cost is paid every time, so the GPU takes hundreds of times longer. That ratio ranged from 644x to 3,471x across the runs made while writing this lesson, on a machine other jobs were using, so only the direction is reliable.

### Counting the arithmetic in a real model

The `2N` rule used in the worked example can be checked on a real model with PyTorch's FLOP counter, which adds up the operations of every matrix multiplication in one forward pass. The program loads SmolLM2-135M (a Llama-style model with tied embeddings) on the CPU and counts one forward pass over 128 tokens, with two attention implementations. It needs `torch` and `transformers`.

```python
import torch, transformers
from torch.utils.flop_counter import FlopCounterMode
from transformers import AutoModelForCausalLM

name = "HuggingFaceTB/SmolLM2-135M"
tokens = 128
print(f"transformers {transformers.__version__}, torch {torch.__version__}, model {name}, one forward pass over {tokens} tokens")
for impl in ("sdpa", "eager"):
    model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32, attn_implementation=impl).eval()
    c = model.config
    ids = torch.randint(0, c.vocab_size, (1, tokens))
    total = sum(p.numel() for p in model.parameters())          # tied weights are counted once
    with FlopCounterMode(display=False) as counter, torch.no_grad():
        model(ids)
    counted = counter.get_total_flops()
    two_n = 2 * total                                           # the output head reuses the embedding matrix and is a matmul, so all parameters count
    scores = 4 * c.num_hidden_layers * tokens * c.hidden_size   # QK^T and (weights x V) over all 128 x 128 positions, per token
    print(f"\nattention = {impl}")
    print(f"  parameters {total:,}  ->  2N = {two_n:,} FLOPs per token")
    print(f"  counted per token            : {counted / tokens:>14,.0f}   ({counted:,} in all)")
    print(f"  counted / 2N                 : {counted / tokens / two_n:.4f}")
    print(f"  2N + score matmuls ({scores:,}) : {two_n + scores:>14,}")
```

```text
transformers 5.27.1, torch 2.14.1+cu130, model HuggingFaceTB/SmolLM2-135M, one forward pass over 128 tokens

attention = sdpa
  parameters 134,515,008  ->  2N = 269,030,016 FLOPs per token
  counted per token            :    268,959,744   (34,426,847,232 in all)
  counted / 2N                 : 0.9997
  2N + score matmuls (8,847,360) :    277,877,376

attention = eager
  parameters 134,515,008  ->  2N = 269,030,016 FLOPs per token
  counted per token            :    277,807,104   (35,559,309,312 in all)
  counted / 2N                 : 1.0326
  2N + score matmuls (8,847,360) :    277,877,376
```

The counter's per-token figure with the fused attention kernel is 99.97% of $2N$ (0.9997 in the output), where $N$ counts *every* parameter, because in this model the output layer reuses the embedding matrix and is a matmul. With the plain ("eager") attention implementation the counter also sees the two score matmuls and the total rises to 1.0326 times $2N$: the difference from $2N$ is $277{,}807{,}104 - 269{,}030{,}016 = 8{,}777{,}088$ operations per token. That is the attention-score term $4 \cdot L \cdot n_{ctx} \cdot d = 8{,}847{,}360$ (two score matmuls over all $128 \times 128$ positions in each of 30 layers) less 70,272, which is what the `2N` rule charges for the 35,136 norm-layer weights (norm weights are parameters, but they are not matrix multiplications). So `2N` is right for the weights, and the extra term is the cost of attention, which grows with the context length. That is the rule the rest of this track uses.

---

## Going deeper: why "number of cores" is the wrong headline

A CPU's cores and a GPU's "CUDA cores" are not comparable units. A CPU core fetches, decodes and reorders its own instruction stream with deep caches and speculation; a CUDA core is one arithmetic lane inside a streaming multiprocessor that shares one instruction stream with 31 other lanes (Lesson 01). This laptop's GPU has 1,792 of them in 14 multiprocessors, an H100 SXM has 16,896 in 132, as the Hopper architecture white paper (version 1.02, read 2026-12-24) lists, and a count of lanes says nothing about clocks, memory or how the units are fed. Counting cores predicts little; the two measured rates predict a great deal.

**Enough work to fill the machine.** The $n = 128$ row is the general rule. A GPU needs on the order of thousands of independent operations in flight to hide latency (Lesson 03), and each launch has a fixed cost on the order of tens of microseconds on this machine (Lesson 01 measures it). This is why serving systems batch requests, why a single user chatting with a model uses a small fraction of a datacenter GPU's arithmetic, and why the same hardware that is hopeless on a recurrence is excellent on a batch of sequences.

**Data has to arrive.** The 4.7 and 11.7 GB/s link rates mean that moving a 14 GB model into a GPU takes about 1.2 to 3 seconds from this laptop's memory (14 / 11.7 and 14 / 4.7), once. Moving it for every token would take as long again for each token. The training and serving pipelines in later lessons are designed so that weights go to the GPU once and stay.

**Where the `6N` comes from.** A forward pass multiplies each weight once per token (one multiply and one add, 2 operations). The backward pass computes a gradient with respect to the activations and one with respect to the weights, each about as expensive as the forward pass, so training is about 3 times the forward cost: $2N + 4N = 6N$. Kaplan et al. define $N$ as non-embedding parameters and add a small attention term that depends on context length; the program above measured exactly that on a real model.

**The honest caveat on all the ratios.** A GPU/CPU ratio depends on which CPU, which GPU, which library, which precision and how loaded the machine is. The 131x to 309x between this laptop's 16-bit GPU rate and its best CPU rate in the table (for $n \geq 512$) is for *this* pair under load; this CPU on a quiet machine would do better than it did here, and the datasheet figures in Section 3 say a datacenter GPU is far faster than this one. What carries over is the structure: independent work, enough of it, and bytes that stay on the device.

---

## Hands-on lab: Find Where the GPU Starts to Win

**Goal.** By the end you will have measured the matrix size at which a GPU matmul overtakes your CPU, shown that a serial chain does not speed up, computed a decode ceiling from your own bandwidth number, and checked the `2N` rule on a model.

**Setup.** A Python environment with `torch` (a CUDA build if you have an NVIDIA GPU; with a CPU-only build, do steps 1 and 3 and skip the GPU columns). This lesson ran `torch 2.14.1+cu130`.

### Step 1: The crossover size

Run this loop, which prints only the two numbers that matter, for several small $n$ and find the first $n$ where the GPU's rate exceeds the CPU's. It pins the CPU to one thread, the steadiest number on a shared machine.

```python
import time, torch
torch.set_num_threads(1)                      # one CPU thread: the steadiest number on a machine other jobs are using
def best(f, reps=50):
    f(); best = 1e9
    for _ in range(reps):
        t0 = time.perf_counter(); f(); torch.cuda.synchronize(); best = min(best, time.perf_counter() - t0)
    return best
for n in (16, 32, 64, 128, 256, 512):
    a = torch.randn(n, n); g = a.cuda().half()
    cpu = 2 * n**3 / best(lambda: a @ a) / 1e9
    gpu = 2 * n**3 / best(lambda: g @ g) / 1e9
    print(f"n = {n:3d} ({2 * n**3:>11,} operations)  CPU {cpu:7.1f} GFLOP/s   GPU {gpu:8.1f} GFLOP/s")
```

The table it printed is:

```text
n =  16 (      8,192 operations)  CPU     1.5 GFLOP/s   GPU      0.3 GFLOP/s
n =  32 (     65,536 operations)  CPU     7.6 GFLOP/s   GPU      2.6 GFLOP/s
n =  64 (    524,288 operations)  CPU    38.8 GFLOP/s   GPU     20.8 GFLOP/s
n = 128 (  4,194,304 operations)  CPU    69.9 GFLOP/s   GPU    170.5 GFLOP/s
n = 256 ( 33,554,432 operations)  CPU    79.8 GFLOP/s   GPU   1326.3 GFLOP/s
n = 512 (268,435,456 operations)  CPU   103.8 GFLOP/s   GPU   9832.8 GFLOP/s
```

The CPU wins up to $n = 64$ (38.8 against 20.8 GFLOP/s) and the GPU wins from $n = 128$ (170.5 against 69.9), then pulls away: at $n = 512$ it is 95 times the single thread. The crossover lies between a product of 0.5 million operations ($n = 64$) and 4.2 million ($n = 128$) on this machine; yours will differ. Write down the size and the work in that product, $2n^3$.

### Step 2: Prove the chain does not parallelise

Run `l00_serial.py` from Section 5 (output above). Record the CPU and GPU times: 0.06 to 0.14 ms against 37 to 267 ms across the runs made here. 

### Change one thing and predict

In `l00_serial.py` change `STEPS = 1000` to `STEPS = 2000`. **Before you run it**, predict what happens to (a) the CPU time and (b) the GPU time, and whether the GPU/CPU ratio moves.

<details>
<summary>Answer</summary>

Both times should roughly double, because each extra step costs the same as the others, and so the ratio should stay roughly where it was. A GPU cannot do better on a chain by being given a longer chain; there is nothing to overlap. A run at 2,000 steps printed:

```text
2000-step recurrence h = tanh(1.5 h + 0.1): CPU 0.893855 in 0.11 ms | GPU 0.893855 in 84.44 ms
the GPU takes 791x as long: it is a kernel launch per operation, and nothing to run in parallel
```

The GPU time (84 ms) is about what two 1,000-step runs would give, and the ratio (791x) is the same size as before. It did not shrink, which is the point; the exact figures moved because the machine was busy.
</details>

### Step 3: Your own decode ceiling

Take your measured copy bandwidth $B$ (bytes/s) and a model's weight size $W$ in bytes (parameters times bytes per parameter). The best-case tokens per second at batch size 1 is $B / W$. For SmolLM2-135M in bf16 ($W = 269{,}030{,}016$ bytes), at 201.4 GB/s that is about 749 tokens per second; at the CPU's 20.7 GB/s it is about 77. Compute yours and keep it for Lesson 03, where a real measurement is compared with this bound.

### Step 4: Check `2N` on a model

Run `l00_flops.py` on any small Llama-style model from the Hub (change `name`). Compare the counter's per-token figure with $2 \times$ the parameter count and note which implementation of attention you used.

### Stretch

Take the 7B worked example and change the training token count to $2 \times 10^{12}$. Then find, with the same arithmetic, how many H100-class GPUs at 40% of dense peak would be needed to finish in 30 days. No solution is given, and state your assumption about the 40%.

### What you should have noticed

Both numbers matter and they matter to different jobs: arithmetic rate decides how long training takes, memory bandwidth decides how fast one user's text appears. A GPU is not "faster" in general; it is faster on large, independent, regular work and slower on small or serial work, and the break-even is a size you can measure. And the multiple-hundreds ratios in the table come with a caveat that is itself the lesson: on a shared machine, numbers move by factors of two between runs, and a benchmark you report should say what else was running.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: A teammate benchmarks a small model on the laptop GPU and finds it barely beats the CPU. What do you check first?</b></summary>

**Scenario.** A forward pass over a handful of tokens of a small model takes about the same time on the CPU and the GPU.

**What to check.** The work per launch. The $n = 128$ row shows a GPU matmul of 4.2 million operations running slower than the CPU's best, because launch and synchronisation dominate. Check (1) the batch and sequence length, (2) whether the timing includes copying inputs to the device (4.7 to 11.7 GB/s here), (3) whether the clock was read after `torch.cuda.synchronize()` (Lesson 01), and (4) whether the GPU had warmed up (the first calls include one-time setup). **Check to run:** time the same model at batch 1 and batch 64, and see whether the GPU time barely changes while the CPU time grows (the signature of "not enough work to fill the GPU").
</details>

<details>
<summary><b>Checkpoint 2: Quantising a 7B model to 4 bits makes generation on the CPU 4x faster in theory but training no faster. Why?</b></summary>

**Scenario.** Someone expects a 4-bit model to also train in a quarter of the time.

**Answer.** Generation at batch size 1 is bytes-bound: time per token is weight bytes divided by bandwidth, so 4x fewer bytes gives up to 4x more tokens per second (1.5 became 5.9 tokens/s on this CPU in the program's table). Training time is operations divided by FLOP/s: $6ND$ does not mention the width of the stored numbers, and the arithmetic is still done in 16-bit or 32-bit formats. **Check to run:** the budget program with `bytes_per_param` changed from 2 to 0.5; only the decode column moves.
</details>

<details>
<summary><b>Checkpoint 3: A service runs tokenisation, retrieval and a language model. Someone proposes putting all of it on the GPU. What do you say?</b></summary>

**Scenario.** One box, one GPU, a request path with several stages.

**Answer.** Keep the branchy, small, latency-sensitive stages (parsing, routing, tokenisation, vector-store lookups) on the CPU, and send the model's matrix work to the GPU. Putting serial stages on the GPU wastes it (the 1,000-step chain ran hundreds of times slower there), and every hop between them crosses a link that is more than ten times slower than GPU memory. **Check to run:** profile the stages; whatever is a long chain of small operations, or a few microseconds of work per request, belongs on the CPU.
</details>

---

## Key takeaways

- **Why is a GPU better than a CPU for transformers?** Because the work is a huge number of independent multiply-adds (each output cell of a matmul is its own dot product), which a throughput-optimised chip runs thousands at a time, while a CPU is optimised to finish one serial task quickly.
- **Is a GPU faster at everything?** No. At $n = 64$ one CPU thread did 38.8 GFLOP/s against the GPU's 20.8, and a 1,000-step dependent chain ran hundreds of times slower on the GPU; a GPU wins on large, independent, regular work.
- **Which two numbers bound a workload?** FLOP/s (arithmetic per second) and bytes/s (memory bandwidth); a job's time is at least the larger of operations divided by the first and bytes divided by the second.
- **What limits generating one token at a time?** Memory bandwidth, because every weight is read once per token: a 14 GB model on a 20.7 GB/s memory system is capped near 1.5 tokens/s, and 4-bit weights raise the cap four times.
- **What do `2N` and `6N` mean?** About $2N$ operations per token for a forward pass and about $6N$ for training, with $N$ the parameter count; the FLOP counter measured $2N$ to within 0.03% on SmolLM2-135M with fused attention.
- **Why is "7B on 1T tokens" a cluster job?** It needs about $4.2 \times 10^{22}$ operations, which is more than a year of an H100's dense peak and thousands of years of this laptop's CPU.
- **Why was this laptop's CPU-to-GPU link a concern?** It moved 4.7 GB/s from ordinary memory and 11.7 GB/s from pinned memory against 201 GB/s inside the GPU, so weights should cross it once.

## Glossary: terms in one line

- **latency**: the time one task takes from start to finish.
- **throughput**: the number of tasks completed per second, however long each takes.
- **FLOP vs FLOP/s**: a count of floating-point operations (work) versus operations per second (speed).
- **memory bandwidth**: bytes per second a processor can move to or from its memory.
- **memory-bound / compute-bound**: a job whose time is set by bytes moved versus one set by arithmetic.
- **CUDA core**: one FP32 arithmetic lane inside a GPU multiprocessor, not a CPU-style core.
- **pinned memory**: page-locked host memory that the GPU can copy from faster than from ordinary memory.
- **batch size**: how many sequences are processed together, and so how often each weight is reused per read.

---

## Further Reading & Sources

- [CUDA Programming Guide, 1.1 Introduction](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/introduction.html) (v13.5, read 2026-12-24) - the quoted CPU-versus-GPU design statement.
- [Scaling Laws for Neural Language Models (Kaplan et al., 2020)](https://arxiv.org/abs/2001.08361) - $C \approx 6N$ per training token and the $2N$ forward estimate (Section 2.1).
- [Attention Is All You Need (Vaswani et al., 2017)](https://arxiv.org/abs/1706.03762) - the sentence about dot-product attention and optimised matrix multiplication code.
- [NVIDIA H100 Tensor Core GPU page](https://www.nvidia.com/en-us/data-center/h100/) (read 2026-12-24) - H100 SXM: 67 TFLOPS FP32, 1,979 TFLOPS BF16 with sparsity, 80 GB, 3.35 TB/s.
- [NVIDIA RTX PRO laptop GPU comparison](https://www.nvidia.com/en-eu/products/workstations/professional-laptops/compare.md) (read 2026-12-24) - the RTX PRO 500 Blackwell column: 1,792 CUDA cores, 6 GB GDDR7, 96-bit, 35-75 W, 9.2 TFLOPS FP32.
- [NVIDIA H100 Tensor Core GPU Architecture white paper, v1.02 (mirror hosted by Louisiana State University)](https://www.ece.lsu.edu/koppel/gp/refs/gtc22-whitepaper-hopper.pdf) (read 2026-12-24) - 132 SMs and 16,896 FP32 cores on the H100 SXM5; it labels its performance figures preliminary, so this lesson takes the arithmetic rates from the product page instead.
- [NVIDIA Deep Learning Performance: GPU Performance Background](https://docs.nvidia.com/deeplearning/performance/dl-performance-gpu-background/index.html) (read 2026-12-24) - arithmetic intensity and the ops:byte ratio, previewed here and used in Lesson 03.
- [PyTorch notes: CUDA semantics](https://docs.pytorch.org/docs/2.16/notes/cuda.html) (read 2026-12-24) - GPU operations are asynchronous, so timing needs `torch.cuda.synchronize()` or events.

---

## Next

Continue to **[01-gpu-architecture-for-software-engineers](../01-gpu-architecture-for-software-engineers/README.md)** to see what is inside the GPU that makes this possible: streaming multiprocessors, warps, thread blocks and occupancy.
