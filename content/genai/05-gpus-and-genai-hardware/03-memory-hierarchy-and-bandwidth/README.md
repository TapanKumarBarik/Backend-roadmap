# Memory Hierarchy and Bandwidth

> **Difficulty**: Intermediate | **Estimated Time**: 65m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of GPU Memory and the Roofline:** Every number a GPU computes on travels from big, slow memory to small, fast memory first. An operation's **arithmetic intensity** (FLOPs per byte moved) tells you which side limits it: below the chip's **ridge point** (peak FLOP/s divided by bandwidth) it is **memory-bound** and runs at intensity x bandwidth; above it, **compute-bound** and runs at peak. Generating text one token at a time for one user does about 1 FLOP per byte of weights, far below any ridge point, so it is memory-bound: buying more FLOP/s will not speed it up. What helps is **moving fewer bytes** (quantisation, fusion) or **reusing each byte more** (batching).

---

## 1. The question this lesson answers

[Lesson 02](../02-cuda-cores-vs-tensor-cores/README.md) ended with a warning: tensor cores are so fast that feeding them becomes the problem. This lesson is about that problem. The question is: **for a given operation on a given GPU, is the time set by the arithmetic or by the memory, and what do I change when it is the memory?**

After this lesson you will be able to:

- name the levels of the GPU memory hierarchy and say how capacity, bandwidth and latency trade off between them;
- compute the arithmetic intensity of an operation and the ridge point of a GPU, and use the roofline to classify the operation as memory-bound or compute-bound;
- measure both roofs on your own GPU and check a roofline prediction against real timings;
- explain, with a measured batch sweep, why generating text one token at a time is memory-bound and why batching raises throughput almost for free until it stops;
- explain why a real model's decode speed can be far below the bandwidth ceiling, and find out why with a kernel count.

This is the foundation of most LLM inference engineering: quantisation, batching, KV caches, FlashAttention (Lesson 08) and the serving systems of later tracks are all ways of moving fewer bytes or reusing bytes already moved. Left for the next two lessons: how much memory a whole model needs (Lessons 04 and 05).

**What was measured.** Specifications from NVIDIA datasheets and product pages and measurements from the literature were read on 2026-12-24 (named where used; the V100 microbenchmark numbers come from the paper's tables, which were read in full). Timings ran on one shared laptop (Intel Core Ultra 7 255H, **NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU**, 6 GB GDDR7, driver 621.47, PyTorch 2.14.1 with CUDA 13.0, transformers 5.27.1, Windows). Other jobs were using the GPU in some runs (each program prints the load it saw), so numbers move: the *shape* of each curve is the result.

---

## 2. Visual Mental Models: The Pyramid and the Roofline

A GPU has several kinds of memory that trade capacity against bandwidth and latency. The CUDA Programming Guide describes them like this: the register file "stores thread local variables", shared memory "is accessible by all threads within a thread block", each SM "has an L1 cache which is part of the unified data cache", "a larger L2 cache is shared by all SMs within a GPU", and the DRAM attached to the GPU "is called global memory, because it is accessible to all SMs".

```mermaid
flowchart TD
    G["Global memory (HBM or GDDR): the whole GPU, gigabytes, hundreds of cycles away"] --> L2["L2 cache: shared by all SMs, tens of MB"]
    L2 --> S["Shared memory and L1 per SM: ~100 to 228 KB, tens of cycles"]
    S --> R["Registers per SM: 256 KB, the math units' own operands"]
```

```text
            +----------------------+
            |      registers       |   private to one thread; 256 KiB per SM on this laptop and on an H100
         +--+----------------------+--+
         |     shared memory / L1     |   per block / per SM; up to 100 KiB (laptop), 228 KB (H100) of shared memory
     +---+----------------------------+---+
     |              L2 cache              |   shared by all SMs; 24 MiB (laptop), 50 MB (H100)
+----+------------------------------------+----+
|             global memory (DRAM)              |   6 GB GDDR7 (laptop), 80 GB HBM3 (H100 SXM)
+-----------------------------------------------+
 smaller, faster, closer to the math units  ^        v  bigger, slower, shared by everything
```

How much slower? The best published measurement of the numbers is a microbenchmark study of the NVIDIA V100 (Jia et al., 2018, whose tables were read for this lesson). On that chip, a shared-memory access with no bank conflicts took 19 cycles, an L1 hit 28, an L2 hit about 193, and a global-memory access that missed L2 (but hit the address-translation cache) about 375 cycles. Bandwidth falls the same way: 12,080 GiB/s measured for shared memory across the whole V100 against 750 GiB/s measured for global memory (of a theoretical 900, which is 83.3%). A GDDR5 card in the same study (the Pascal P4) reached 162 of 192 GiB/s. These are older chips, so use them as *ratios*: reaching the bottom level costs more than ten times the cycles of the top, and delivers a fraction of the bandwidth.

Two consequences matter for the rest of the track:

- **Latency is hidden, bandwidth is not.** The hundreds of cycles to reach global memory are covered by keeping many warps in flight (Lesson 01). Little's law gives the amount: bytes in flight = bandwidth x latency. Bandwidth itself is a hard ceiling that no amount of concurrency lifts, and real benchmarks reach a fraction of the theoretical figure (83.3% for the V100 above).
- **Reuse is the only way past the ceiling.** If a number comes from DRAM once and is used many times from registers, shared memory or L2, the DRAM bandwidth stops limiting. That is what tiling in a matmul and fusion in FlashAttention do.

### Arithmetic intensity and the roofline

Define the **arithmetic intensity** of an operation as the operations it performs divided by the bytes it moves to and from memory. Assuming each input is read once and the output written once (a lower bound on traffic), for 16-bit data of 2 bytes:

| Operation | FLOPs | Bytes moved | Intensity |
| :--- | :--- | :--- | :--- |
| Elementwise add of $n$ values | $n$ | $3 \times 2n$ (two reads, one write) | 0.17 FLOP/B |
| Matrix ($m \times k$) times vector | $2mk$ | about $2mk$ (the matrix dominates) | about 1 FLOP/B |
| Matmul $(m \times k)(k \times n)$ | $2mkn$ | $2(mk + kn + mn)$ | grows with size: $n/3$ for square $n \times n$ |

The **roofline model** (Williams, Waterman and Patterson) bounds what an operation can reach by two ceilings: "Attainable GFlops/sec = Min(Peak Floating Point Performance, Peak Memory Bandwidth x Operational Intensity)". The **ridge point**, where the two lines meet, is peak FLOP/s divided by bandwidth; the paper notes that if it "is far to the right, then only kernels with very high operational intensity can achieve the maximum performance". NVIDIA's performance guide calls the same ratio the *ops:byte ratio* and tabulates intensities for common layers: a linear layer with 4,096 outputs and 1,024 inputs is 315 FLOPS/B at batch size 512 (math-limited) and 1 FLOPS/B at batch size 1 (memory-limited); a ReLU is 0.25 FLOPS/B. The program in Section 4 reproduces those three numbers from the formulas.

```text
attainable
FLOP/s          /  rising line: memory-bound, speed = intensity x bandwidth
   peak  - - - -/--------------------  flat line: compute-bound, speed = peak
               /
              /
             /
            /
           +---------------------------------------> arithmetic intensity (FLOP/byte, log scale)
                  ridge point = peak / bandwidth
   add (0.17) and matrix-vector (1) sit far left; large matmuls sit to the right
```

### Prefill, decode and batching

A language model's two phases have very different intensities. A **prompt** (prefill) multiplies each weight by many tokens at once, so intensity is high and the work is compute-bound. **Generation** (decode) produces one new token per user per step: at batch size 1 every weight matrix does a matrix-vector product, so each 2-byte weight is read from memory for 2 FLOPs, about 1 FLOP per byte. Time per step is then at least *weight bytes / bandwidth*, whatever the FLOP/s. Serving many users together reads the weights once and applies them to B tokens, so intensity grows with B:

```mermaid
flowchart TD
    D1["Decode, batch 1: each weight read for one multiply-add"] --> M["Intensity about 1 FLOP/B: memory-bound, tensor cores nearly idle"]
    DB["Decode, batch B: each weight read once, used B times"] --> R["Intensity about B FLOP/B: rises until it crosses the ridge point"]
    P["Prefill, long prompt: thousands of tokens per weight read"] --> C["Compute-bound: limited by the tensor cores"]
```

---

## 3. Worked Example: Where Does One Decode Step Go?

> [!NOTE]
> **A constructed planning exercise, not a real incident.** The 7-billion-parameter model is a hypothetical round number. The H100 inputs are datasheet figures (989.5 TFLOPS dense, 3.35 TB/s), the laptop inputs are this lesson's measurements (22.4 TFLOP/s and 234 GB/s, one run). The program in Section 4 prints the numbers. The key-value cache and all overheads are left out on purpose, so each figure is a ceiling.

**Setup.** Take a 7B-parameter model with 16-bit weights, 14 GB. One decode step reads every weight once. On an H100 SXM the memory time is $14 \times 10^9 / 3.35 \times 10^{12} = 4.18$ ms. The arithmetic time for $B$ tokens is $2 \times 7 \times 10^9 \times B / 989.5 \times 10^{12}$, which is 0.014 ms for $B = 1$ and exceeds 4.18 ms only when $B \approx 295$ (the ridge point, since both terms are the same ratio). So:

| Batch B | Step time | Tokens/s, one user | Tokens/s, all users | Bound |
| :--- | :--- | :--- | :--- | :--- |
| 1 | 4.18 ms | 239 | 239 | memory |
| 8 | 4.18 ms | 239 | 1,914 | memory |
| 64 | 4.18 ms | 239 | 15,314 | memory |
| 256 | 4.18 ms | 239 | 61,257 | memory |
| 1,024 | 14.49 ms | 69 | 70,679 | compute |

Three things to read off. **First**, the step time is *flat* while the batch grows from 1 to 256: the extra tokens' arithmetic fits in the idle time of the tensor cores. Total throughput grows linearly with users for free. **Second**, the free ride ends at the ridge point: at $B = 1{,}024$ the step lengthens and each user slows down. **Third**, the per-user speed (239 tokens/s) never exceeded the bandwidth ceiling, which is why quantising the weights to half the bytes would double it and doubling the FLOP/s would not move it.

**The same exercise on this laptop**, with a small real model, SmolLM2-135M (269,030,016 bytes in bf16): memory time at 234 GB/s is 1.15 ms, so the ceiling is 870 tokens/s for one user, and the step turns compute-bound between $B = 64$ and $B = 256$ (the program prints 55,667 tokens/s at 64 and 83,262 at 256). Section 5 measures what the model really does. It is far from 870, and the reason is the point of that section.

<!-- play: genai-roofline-batch -->

---

## 4. Runnable Python Example: Intensity, Ridge Points and Decode Steps

This program uses only the standard library, so the Run button runs it in your browser. It checks the intensity formulas against NVIDIA's published table, computes the ridge point and the bound for five operations on three devices, finds the batch size where a 4,096-wide layer turns compute-bound, tabulates decode steps, and applies Little's law to the V100 numbers. The laptop's two roofs are this lesson's measurements (one run, labelled); the others are datasheet values.

```python
# Arithmetic intensity (FLOPs per byte moved) and the roofline: attainable FLOP/s = min(peak, intensity x bandwidth).
def ai_matmul(m, k, n, b):   return 2 * m * k * n / (b * (m * k + k * n + m * n))   # each operand read once, result written once
def ai_elementwise(b):       return 1 / (3 * b)                                      # c = a + b: 1 FLOP, 3 values moved

# Check the formulas against NVIDIA's own table (Deep Learning Performance guide): 315, 1 and 0.25 FLOPS/B.
print("NVIDIA table check (FP16, 2 bytes):  linear layer batch 512 ->", round(ai_matmul(512, 1024, 4096, 2), 1),
      "| batch 1 ->", round(ai_matmul(1, 1024, 4096, 2), 2), "| ReLU ->", 1 / (2 * 2))

# dense 16-bit tensor peak (FLOP/s), memory bandwidth (bytes/s)
DEVICES = {
    "A100 80GB SXM (datasheet)": (312e12, 2039e9),            # A100 datasheet, Jun21
    "H100 SXM (product page)":   (989.5e12, 3350e9),          # 1,979 with sparsity / 2; 3.35 TB/s
    "this laptop GPU, measured": (22.4e12, 234e9),            # lesson 03 run: float16 matmul and copy, one run
}
OPS = {"elementwise add (fp16)": ai_elementwise(2), "matrix-vector 8192^2": ai_matmul(8192, 8192, 1, 2),
       "matmul 256^3": ai_matmul(256, 256, 256, 2), "matmul 1024^3": ai_matmul(1024, 1024, 1024, 2), "matmul 8192^3": ai_matmul(8192, 8192, 8192, 2)}
for name, (peak, bw) in DEVICES.items():
    print(f"\n{name}: peak {peak / 1e12:,.1f} TFLOP/s, bandwidth {bw / 1e9:,.0f} GB/s, ridge point {peak / bw:.0f} FLOP/byte")
    print(f"  {'operation':<24}{'FLOP/byte':>10}{'attainable':>12}{'% of peak':>11}  bound")
    for op, ai in OPS.items():
        att = min(peak, ai * bw)
        print(f"  {op:<24}{ai:>10.2f}{att / 1e12:>11.2f}T{att / peak:>11.1%}  {'compute' if ai * bw >= peak else 'memory'}")

print("\nDecode: first batch size at which one 4096 x 4096 layer (16-bit) becomes compute-bound")
for name, (peak, bw) in DEVICES.items():
    first = next(B for B in range(1, 5000) if ai_matmul(B, 4096, 4096, 2) * bw >= peak)
    print(f"  {name:<28} B = {first}")

print("\nOne decode step = read every weight once: step time = max(weight bytes / bandwidth, 2 x params x B / peak)")
for name, (peak, bw), params, wbytes in (("H100 SXM, 7B model in 16 bits (14 GB)", DEVICES["H100 SXM (product page)"], 7e9, 14e9),
                                           ("this laptop, SmolLM2-135M in bf16 (0.27 GB)", DEVICES["this laptop GPU, measured"], 134_515_008, 269_030_016)):
    print(f"  {name}")
    for B in (1, 8, 64, 256, 1024):
        t = max(wbytes / bw, 2 * params * B / peak)
        kind = "memory" if wbytes / bw >= 2 * params * B / peak else "compute"
        print(f"    B={B:>5}: step {t * 1e3:7.3f} ms -> {B / t:>12,.0f} tokens/s total, {1 / t:>8,.0f} per user  ({kind}-bound)")

# Latency hiding by Little's law: bytes in flight = bandwidth x latency. V100 numbers from Jia et al. (2018).
lat = 375 / 1380e6                                          # 375-cycle global-memory latency at the 1,380 MHz max graphics clock
inflight = 750 * 2**30 * lat                                # 750 GiB/s measured bandwidth
print(f"\nV100: to keep 750 GiB/s flowing with a {lat * 1e9:.0f} ns latency, about {inflight / 1024:.0f} KiB must be in flight "
      f"(about {inflight / 80 / 1024:.1f} KiB per SM across 80 SMs)")
print(f"GB against GiB: 750 GiB/s = {750 * 2**30 / 1e9:.1f} GB/s, a {(2**30 / 1e9 - 1) * 100:.1f}% difference")
```

**Output:**

```text
NVIDIA table check (FP16, 2 bytes):  linear layer batch 512 -> 315.1 | batch 1 -> 1.0 | ReLU -> 0.25

A100 80GB SXM (datasheet): peak 312.0 TFLOP/s, bandwidth 2,039 GB/s, ridge point 153 FLOP/byte
  operation                FLOP/byte  attainable  % of peak  bound
  elementwise add (fp16)        0.17       0.34T       0.1%  memory
  matrix-vector 8192^2          1.00       2.04T       0.7%  memory
  matmul 256^3                 85.33     173.99T      55.8%  memory
  matmul 1024^3               341.33     312.00T     100.0%  compute
  matmul 8192^3              2730.67     312.00T     100.0%  compute

H100 SXM (product page): peak 989.5 TFLOP/s, bandwidth 3,350 GB/s, ridge point 295 FLOP/byte
  operation                FLOP/byte  attainable  % of peak  bound
  elementwise add (fp16)        0.17       0.56T       0.1%  memory
  matrix-vector 8192^2          1.00       3.35T       0.3%  memory
  matmul 256^3                 85.33     285.87T      28.9%  memory
  matmul 1024^3               341.33     989.50T     100.0%  compute
  matmul 8192^3              2730.67     989.50T     100.0%  compute

this laptop GPU, measured: peak 22.4 TFLOP/s, bandwidth 234 GB/s, ridge point 96 FLOP/byte
  operation                FLOP/byte  attainable  % of peak  bound
  elementwise add (fp16)        0.17       0.04T       0.2%  memory
  matrix-vector 8192^2          1.00       0.23T       1.0%  memory
  matmul 256^3                 85.33      19.97T      89.1%  memory
  matmul 1024^3               341.33      22.40T     100.0%  compute
  matmul 8192^3              2730.67      22.40T     100.0%  compute

Decode: first batch size at which one 4096 x 4096 layer (16-bit) becomes compute-bound
  A100 80GB SXM (datasheet)    B = 166
  H100 SXM (product page)      B = 346
  this laptop GPU, measured    B = 101

One decode step = read every weight once: step time = max(weight bytes / bandwidth, 2 x params x B / peak)
  H100 SXM, 7B model in 16 bits (14 GB)
    B=    1: step   4.179 ms ->          239 tokens/s total,      239 per user  (memory-bound)
    B=    8: step   4.179 ms ->        1,914 tokens/s total,      239 per user  (memory-bound)
    B=   64: step   4.179 ms ->       15,314 tokens/s total,      239 per user  (memory-bound)
    B=  256: step   4.179 ms ->       61,257 tokens/s total,      239 per user  (memory-bound)
    B= 1024: step  14.488 ms ->       70,679 tokens/s total,       69 per user  (compute-bound)
  this laptop, SmolLM2-135M in bf16 (0.27 GB)
    B=    1: step   1.150 ms ->          870 tokens/s total,      870 per user  (memory-bound)
    B=    8: step   1.150 ms ->        6,958 tokens/s total,      870 per user  (memory-bound)
    B=   64: step   1.150 ms ->       55,667 tokens/s total,      870 per user  (memory-bound)
    B=  256: step   3.075 ms ->       83,262 tokens/s total,      325 per user  (compute-bound)
    B= 1024: step  12.299 ms ->       83,262 tokens/s total,       81 per user  (compute-bound)

V100: to keep 750 GiB/s flowing with a 272 ns latency, about 214 KiB must be in flight (about 2.7 KiB per SM across 80 SMs)
GB against GiB: 750 GiB/s = 805.3 GB/s, a 7.4% difference
```

What to notice:

- **The first line reproduces NVIDIA's table** (315, 1 and 0.25), so the formulas are right.
- **Ridge points differ by a factor of three between chips**: 153 FLOP/B on the A100, 295 on the H100 and 96 on this laptop. The A100 to H100 change is the reason the same decode workload gains less from an upgrade than the FLOP/s numbers suggest: peak went up 3.2x (312 to 989.5 TFLOPS) and bandwidth only 1.6x (2,039 to 3,350 GB/s), so more reuse per byte is needed to use the new math units.
- **Large matmuls are on the flat roof; the add and the matrix-vector product reach 0.1% and 0.3% of the H100's peak** and are memory-bound by two to three orders of magnitude. Even a $256^3$ matmul (intensity 85) is below the H100's ridge and can reach only 28.9% of peak.
- **The decode table shows the flat step time** and the cliff after the ridge. The break-even batch for a 4,096-wide layer is 166 on the A100, 346 on the H100 and 101 on this laptop.
- **Little's law**: the V100's measured 750 GiB/s at a 272 ns latency needs about 214 KiB of loads in flight across 80 SMs, which is why Lesson 01's occupancy matters.
- **GB against GiB is a 7.4% trap**: 750 GiB/s is 805.3 GB/s. Datasheets quote GB/s, microbenchmark papers often GiB/s.

---

## 5. Practical CLI Workflows: Measure the Hierarchy and the Roofline

### How bandwidth depends on how much data you touch

The first measurement copies a buffer onto another of the same size, repeated many times, and reports bytes moved per second for buffer sizes from 1 MiB to 1 GiB. This GPU's L2 cache is 24 MiB. The program also reads the memory clock the driver reports during the copy.

```python
import subprocess, threading, torch
from common import load_report, warm_up_gpu

def copy_gbs(mib, reps):
    n = mib * 2**20 // 4
    a, b = torch.ones(n, device="cuda"), torch.empty(n, device="cuda")
    for _ in range(3): b.copy_(a)
    torch.cuda.synchronize(); best = 1e9
    s, e = torch.cuda.Event(enable_timing=True), torch.cuda.Event(enable_timing=True)
    for _ in range(5):
        s.record()
        for _ in range(reps): b.copy_(a)
        e.record(); torch.cuda.synchronize(); best = min(best, s.elapsed_time(e) / 1e3 / reps)
    return 2 * n * 4 / best / 1e9                      # bytes read + bytes written

print(f"torch {torch.__version__} | {load_report()}")
warm_up_gpu()
print("copy a buffer of the given size onto a second buffer of the same size (the GPU's L2 cache is 24 MiB):")
print(f"{'buffer MiB':>11}{'GB/s':>9}")
for mib in (1, 2, 4, 8, 16, 32, 64, 128, 512, 1024):
    print(f"{mib:>11}{copy_gbs(mib, max(3, 2000 // mib)):9.0f}")

# What the driver says the memory clock is while the copy runs
q = "clocks.mem,clocks.sm,power.draw"
out = []
def sample():
    import time; time.sleep(1.5)
    out.append(subprocess.run(["nvidia-smi", f"--query-gpu={q}", "--format=csv,noheader"], capture_output=True, text=True).stdout.strip())
t = threading.Thread(target=sample); t.start()
copy_gbs(1024, 400); t.join()
print(f"\nnvidia-smi --query-gpu={q}, read during a 1 GiB copy loop: {out[0]}")
```

```text
torch 2.14.1+cu130 | background load before the run: CPU 78% busy, GPU 22% busy with 2696 MiB of VRAM already in use
copy a buffer of the given size onto a second buffer of the same size (the GPU's L2 cache is 24 MiB):
 buffer MiB     GB/s
          1       88
          2      178
          4      372
          8      705
         16      298
         32      213
         64      216
        128      241
        512      219
       1024      196

nvidia-smi --query-gpu=clocks.mem,clocks.sm,power.draw, read during a 1 GiB copy loop: 9001 MHz, 2805 MHz, 24.62 W
```

The curve has the shape of the hierarchy:

- **Below about 4 MiB it is launch-bound.** A 1 MiB copy moves 2 MiB in about 24 microseconds at 88 GB/s: that is the per-launch floor of Lesson 01 (11 to 21 microseconds), not a bandwidth.
- **It peaks at 8 MiB, 705 GB/s.** Two 8 MiB buffers (16 MiB) fit in the 24 MiB L2, so after the first pass the data never leaves the chip. That is about three times what DRAM delivers here.
- **It falls to 298 GB/s at 16 MiB and to 196 to 241 GB/s from 32 MiB up.** The working set (two buffers, 32 MiB and more) no longer fits in L2 and the traffic goes to DRAM. That plateau is the number that matters for model weights, which are far larger than any cache.
- **The memory clock moved between runs.** This run read 9,001 MHz during the copy and an earlier run of the same program read 11,001 MHz (the maximum the driver lists is 12,001 MHz). NVIDIA's comparison table gives 288 GB/s peak for this part on a 96-bit interface; $96 / 8 = 12$ bytes per transfer, and at the maximum 12,001 MHz with two transfers per clock that is exactly 288 GB/s. If the same rule applies at the other clocks, the peak at 9,001 MHz is 216 GB/s and the measured 196 is 91% of it, and at 11,001 MHz it is 264 GB/s against the earlier run's 243 (92%). That reading assumes the 96-bit figure and two transfers per clock; the driver itself reports a 112-bit bus (Lesson 00), with which the same measurements would be 78% and 79% of peak. The measurements cannot tell the two apart. Either way, **the usable bandwidth of a laptop GPU is a moving target, because the memory clock follows load and power**.

### Test the roofline on this GPU

This program measures both roofs with operations that are *not* among the ones tested (a 4096-cubed float16 matmul for the peak, a 256 MiB copy for the bandwidth), then times an elementwise add and a sweep of `x[B, 8192] @ W[8192, 8192]` in float16 (the weight matrix is 128 MiB, much larger than L2), and compares each with its roofline.

```python
import subprocess, threading, time, torch
from common import load_report, warm_up_gpu

def gpu_s(f, reps=30):
    f(); torch.cuda.synchronize(); best = 1e9
    s, e = torch.cuda.Event(enable_timing=True), torch.cuda.Event(enable_timing=True)
    for _ in range(reps):
        s.record(); f(); e.record(); torch.cuda.synchronize(); best = min(best, s.elapsed_time(e) / 1e3)
    return best

print(f"torch {torch.__version__} | {load_report()}")
warm_up_gpu()

# The two roofs, each measured with an operation that is NOT one of the operations tested below.
big = torch.randn(4096, 4096, device="cuda", dtype=torch.half)
peak = 2 * 4096**3 / gpu_s(lambda: big @ big)                                 # FLOP/s, float16 tensor-core matmul
n = 256 * 2**20 // 4
src, dst = torch.ones(n, device="cuda"), torch.empty(n, device="cuda")
bw = 2 * n * 4 / gpu_s(lambda: dst.copy_(src))                                # bytes/s, read + write
del big, src, dst
print(f"roofs measured on this GPU: peak {peak / 1e12:.1f} TFLOP/s (float16 matmul), bandwidth {bw / 1e9:.0f} GB/s (copy), ridge point {peak / bw:.0f} FLOP/byte\n")

def row(name, flops, nbytes, t):
    ai = flops / nbytes
    roof = min(peak, ai * bw)
    print(f"{name:<34}{ai:>9.2f}{roof / 1e12:>10.2f}{flops / t / 1e12:>10.2f}{flops / t / roof:>8.2f}  {'compute' if ai * bw >= peak else 'memory'}")

print(f"{'operation (float16 data)':<34}{'FLOP/byte':>9}{'roof':>10}{'measured':>10}{'ratio':>8}  bound   (rates in TFLOP/s)")
m = 64 * 2**20
x, y = torch.randn(m, device="cuda", dtype=torch.half), torch.randn(m, device="cuda", dtype=torch.half)
row("add of two 64M-element vectors", m, 3 * m * 2, gpu_s(lambda: x + y))
del x, y
D = 8192                                                                        # one 8192 x 8192 weight matrix = 128 MiB, much larger than the 24 MiB L2
w = torch.randn(D, D, device="cuda", dtype=torch.half)
steps = []
for B in (1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048):
    inp = torch.randn(B, D, device="cuda", dtype=torch.half)
    t = gpu_s(lambda: inp @ w)
    steps.append((B, t))
    row(f"x[{B}, {D}] @ W[{D}, {D}]", 2 * B * D * D, 2 * (B * D + D * D + B * D), t)

print(f"\nthe same sweep as a decode step: time to apply one {D}x{D} layer to B tokens (weights = {D * D * 2 / 2**20:.0f} MiB)")
print(f"{'B':>6}{'ms':>9}{'tokens/s total':>16}{'tokens/s per user':>19}{'weight bytes / measured time':>31}")
for B, t in steps:
    print(f"{B:>6}{t * 1e3:>9.3f}{B / t:>16,.0f}{1 / t:>19,.0f}{D * D * 2 / t / 1e9:>28.0f} GB/s")
```

```text
torch 2.14.1+cu130 | background load before the run: CPU 81% busy, GPU 22% busy with 2622 MiB of VRAM already in use
roofs measured on this GPU: peak 22.4 TFLOP/s (float16 matmul), bandwidth 234 GB/s (copy), ridge point 96 FLOP/byte

operation (float16 data)          FLOP/byte      roof  measured   ratio  bound   (rates in TFLOP/s)
add of two 64M-element vectors         0.17      0.04      0.04    1.11  memory
x[1, 8192] @ W[8192, 8192]             1.00      0.23      0.22    0.93  memory
x[2, 8192] @ W[8192, 8192]             2.00      0.47      0.42    0.89  memory
x[4, 8192] @ W[8192, 8192]             4.00      0.94      0.83    0.89  memory
x[8, 8192] @ W[8192, 8192]             7.98      1.87      1.59    0.85  memory
x[16, 8192] @ W[8192, 8192]           15.94      3.74      3.09    0.83  memory
x[32, 8192] @ W[8192, 8192]           31.75      7.45      7.68    1.03  memory
x[64, 8192] @ W[8192, 8192]           63.02     14.78     15.33    1.04  memory
x[128, 8192] @ W[8192, 8192]         124.12     22.42     24.40    1.09  compute
x[256, 8192] @ W[8192, 8192]         240.94     22.42     23.21    1.03  compute
x[512, 8192] @ W[8192, 8192]         455.11     22.42     22.95    1.02  compute
x[1024, 8192] @ W[8192, 8192]        819.20     22.42     22.87    1.02  compute
x[2048, 8192] @ W[8192, 8192]       1365.33     22.42     22.83    1.02  compute

the same sweep as a decode step: time to apply one 8192x8192 layer to B tokens (weights = 128 MiB)
     B       ms  tokens/s total  tokens/s per user   weight bytes / measured time
     1    0.614           1,628              1,628                         219 GB/s
     2    0.643           3,110              1,555                         209 GB/s
     4    0.644           6,214              1,554                         209 GB/s
     8    0.675          11,848              1,481                         199 GB/s
    16    0.695          23,008              1,438                         193 GB/s
    32    0.559          57,215              1,788                         240 GB/s
    64    0.560         114,247              1,785                         240 GB/s
   128    0.704         181,802              1,420                         191 GB/s
   256    1.481         172,902                675                          91 GB/s
   512    2.994         171,021                334                          45 GB/s
  1024    6.010         170,376                166                          22 GB/s
  2048   12.040         170,106                 83                          11 GB/s
```

Reading the roofline table:

1. **The model predicts the measurements.** For the add and for batches up to 16 the measured rate was 0.83 to 1.11 of the memory roof, and for batches of 128 and up it was 1.02 to 1.09 of the compute roof. The ratio exceeds 1 in places because the roofs were measured with a different operation at a different moment, on a shared GPU; treat 1.0 as "on the roof".
2. **Batch 1 uses 1% of the arithmetic.** The single-token product ran at 0.22 TFLOP/s against a 22.4 TFLOP/s peak while reading weights at 219 GB/s, the bandwidth of the copy test.
3. **The crossover is at about the predicted batch.** The ridge point is 96 FLOP/B and intensity at $B = 64$ is 63 (memory-bound, ratio 1.04) while at $B = 128$ it is 124 (compute-bound).

### The decode step as a time

The second table in the same output is the same sweep as a decode step. The time per step stayed between 0.56 and 0.70 ms for batches from 1 to 128, then doubled with each doubling of $B$ (1.48, 2.99, 6.01, 12.04 ms). Total throughput rose from 1,628 tokens/s at $B = 1$ to 181,802 at $B = 128$, a 112x gain for a 1.15x longer step, and then stopped at about 170,000 tokens/s, which is the compute ceiling: $22.4 \times 10^{12} / (2 \times 8192^2) = 167{,}000$. That is the free-ride curve of the worked example, measured.

### A real model is not on the roof: kernel launches

The ceiling for the small model SmolLM2-135M at batch size 1 is 870 tokens/s (269 MB of weights at 234 GB/s). The next program asks the Hugging Face `generate` loop what it actually achieves, for several batch sizes, with exactly 64 new tokens each. It needs `torch` and `transformers` and the model files (about 270 MB).

```python
import time, torch, transformers
from transformers import AutoModelForCausalLM, AutoTokenizer
from common import load_report, warm_up_gpu

name = "HuggingFaceTB/SmolLM2-135M"
tok = AutoTokenizer.from_pretrained(name)
model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.bfloat16).cuda().eval()
weights = sum(p.numel() * p.element_size() for p in model.parameters())
print(f"transformers {transformers.__version__}, torch {torch.__version__} | {load_report()}")
print(f"{name}: weights {weights:,} bytes in bf16 -> bandwidth ceiling at 234 GB/s: {234e9 / weights:,.0f} tokens/s per user at batch size 1")
warm_up_gpu()
prompt = "The history of the graphics processing unit begins with"
NEW = 64
print(f"\ngenerating exactly {NEW} new tokens (greedy), best of 3 runs; prompt of {len(tok(prompt).input_ids)} tokens, repeated B times")
print(f"{'B':>4}{'seconds':>9}{'ms per step':>13}{'tokens/s per user':>19}{'tokens/s total':>16}")
for B in (1, 4, 16, 64):
    ids = tok([prompt] * B, return_tensors="pt").to("cuda")
    gen = lambda: model.generate(**ids, max_new_tokens=NEW, min_new_tokens=NEW, do_sample=False, pad_token_id=tok.eos_token_id)
    gen(); torch.cuda.synchronize(); best = 1e9
    for _ in range(3):
        t0 = time.perf_counter(); gen(); torch.cuda.synchronize(); best = min(best, time.perf_counter() - t0)
    print(f"{B:>4}{best:>9.2f}{best / NEW * 1e3:>13.1f}{NEW / best:>19.1f}{B * NEW / best:>16.0f}")
```

```text
transformers 5.27.1, torch 2.14.1+cu130 | background load before the run: CPU 77% busy, GPU 75% busy with 4477 MiB of VRAM already in use
HuggingFaceTB/SmolLM2-135M: weights 269,030,016 bytes in bf16 -> bandwidth ceiling at 234 GB/s: 870 tokens/s per user at batch size 1

generating exactly 64 new tokens (greedy), best of 3 runs; prompt of 9 tokens, repeated B times
   B  seconds  ms per step  tokens/s per user  tokens/s total
   1     3.79         59.2               16.9              17
   4     4.69         73.2               13.7              55
  16     4.56         71.2               14.0             225
  64     4.46         69.7               14.4             919
```

**The measured speed at batch 1 is 16.9 tokens/s: 2% of the bandwidth ceiling.** And the step time hardly changed with the batch, 59 to 73 ms for 1 to 64 sequences, so total throughput grew nearly in proportion to the batch (17 to 919 tokens/s). The memory roof is not what limits this loop. Counting what the GPU actually does in one step shows what does:

```python
import torch, transformers
from torch.profiler import profile, ProfilerActivity
from transformers import AutoModelForCausalLM, AutoTokenizer

name = "HuggingFaceTB/SmolLM2-135M"
tok = AutoTokenizer.from_pretrained(name)
model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.bfloat16).cuda().eval()
ids = tok(["The history of the graphics processing unit begins with"], return_tensors="pt").to("cuda")
def gen(n): return model.generate(**ids, max_new_tokens=n, min_new_tokens=n, do_sample=False, pad_token_id=tok.eos_token_id)
gen(8); torch.cuda.synchronize()
counts = {}
for n in (8, 16):
    with profile(activities=[ProfilerActivity.CPU, ProfilerActivity.CUDA]) as prof:
        gen(n); torch.cuda.synchronize()
    kernels = [e for e in prof.events() if e.device_type == torch.autograd.DeviceType.CUDA]
    counts[n] = (len(kernels), sum(e.device_time for e in kernels) / 1e3)      # microseconds -> milliseconds
per_step = (counts[16][0] - counts[8][0]) / 8
gpu_ms = (counts[16][1] - counts[8][1]) / 8
print(f"{name}, batch 1: GPU kernels launched per decoding step: {per_step:.0f}")
print(f"GPU time actually spent inside kernels per decoding step: {gpu_ms:.2f} ms")
print(f"average kernel length: {gpu_ms * 1e3 / per_step:.1f} microseconds")
```

```text
HuggingFaceTB/SmolLM2-135M, batch 1: GPU kernels launched per decoding step: 1322
GPU time actually spent inside kernels per decoding step: 5.78 ms
average kernel length: 4.4 microseconds
```

One decoding step launches **1,322 GPU kernels** with an average length of 4.4 microseconds, about 5.78 ms of GPU work in a step that took 59 to 73 ms. The GPU was busy for under a tenth of each step; the rest is the host launching a thousand small kernels from Python (at the 11 to 21 microseconds per launch measured in Lesson 01, 1,322 launches are 15 to 28 ms by themselves, and the loop does more than launch) while the machine was also running other jobs. So a small model on a fast loop is *launch-bound*, not bandwidth-bound: three different limits stack up here, a bandwidth floor of 1.15 ms, the actual kernel time of about 5 ms, and the wall time of about 60 ms. Larger models close the gap, because their kernels are longer and their weights larger; serving engines close it with fused kernels and CUDA graphs (Lesson 01 measured a 20x launch saving).

### Read the memory clocks from the command line

```bash
nvidia-smi --query-gpu=name,memory.total,clocks.max.memory,clocks.mem --format=csv
```

```text
name, memory.total [MiB], clocks.max.memory [MHz], clocks.current.memory [MHz]
NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU, 6113 MiB, 12001 MHz, 11001 MHz
```

`clocks.mem` is the memory clock at the moment of the query; `clocks.max.memory` is its ceiling. Query it during a workload (as the first program does) to know which peak you are comparing against.

---

## Going deeper: bytes, units and what the roofline leaves out

**What a roofline is not.** It is an upper bound, not a prediction. Launch overhead (the last experiment), poor reuse, unaligned tiles (Lesson 02: a vocabulary of 50,257 ran at about a third of the rate of 50,304) and bank conflicts all push real kernels below it. The measured ratios above sit at 0.83 to 1.1 only because the operations were single, large, well-formed library calls. A profiler tells you where a *particular* kernel sits.

**The KV cache is part of the decode bytes.** The model above counted only weights. A real decode step also reads every cached key and value of every earlier token, which grows with context length and batch (Lesson 05 derives the formula). That is why Shazeer's multi-query attention paper argues that incremental decoding is slow because of the memory bandwidth needed to repeatedly load the large "keys" and "values" tensors, and why grouped-query attention (Lesson 05) shrinks the cache.

**Units.** Datasheets use GB/s ($10^9$ bytes). Microbenchmark papers often use GiB/s ($2^{30}$ bytes). The 7.4% between them is enough to invalidate a tight capacity budget. For the V100 above, 750 GiB/s is 805 GB/s.

**Why batching has a limit in serving.** The flat-step-time region is bounded by the ridge point (about 295 for an H100, and above it each user slows down) and by memory capacity: every additional sequence adds KV cache that must also fit in VRAM (Lessons 04 and 05). In practice the usable batch is set by whichever of the two limits arrives first.

**What FlashAttention is, in this lesson's terms.** Standard attention writes the large score matrix to global memory and reads it back; it does little arithmetic per byte moved. A fused kernel tiles the computation so that the intermediate stays in shared memory and registers and only the output goes to global memory: the same FLOPs with fewer bytes, which raises intensity. Lesson 08 builds the argument.

**What this lesson did not measure.** The latency of each level on this GPU was not measured (the numbers in the hierarchy paragraph are from the V100 paper), the shared-memory bandwidth was not measured, and the effect of the CPU-GPU link on offloaded weights was only measured as a bandwidth in Lesson 00. The roofline here uses float16 matmuls from PyTorch (cuBLAS) and a plain device copy for the two roofs; a different library or format would move them.

---

## Hands-on lab: Build the Roofline of Your Own GPU

**Goal.** By the end you will have measured your GPU's two roofs, drawn which of your own operations sit under which roof, and found the batch size where a decode-shaped layer turns compute-bound.

**Setup.** Step 1 is standard-library Python. Steps 2 to 4 need `torch` with a CUDA GPU (this lesson: 2.14.1+cu130); Step 4 also needs `transformers` and a small model.

### Step 1: Your device in the calculator

In `l03_calc.py` replace the "this laptop" entry with your GPU's datasheet peak (dense, for the precision you will use) and bandwidth, and list the ridge point. Note the batch size at which a 4,096-wide layer turns compute-bound.

### Step 2: Measure the roofs

Run `l03_roofline.py` on your GPU. Compare its measured peak and bandwidth with your datasheet numbers as percentages. If the percentages are far from 100% say what you would check (the clock, a precision setting, other processes) before believing either number.

### Step 3: Find the L2 knee

Run `l03_working_set.py` and find the buffer size where bandwidth drops. Compare twice that size with your GPU's L2 size from `torch.cuda.get_device_properties(0).L2_cache_size`.

### Step 4: Count kernels

Run `l03_decode.py` and `l03_kernels.py` on a small model. Compute the GPU's busy fraction of a decode step (kernel time divided by step time) and say whether your loop is launch-bound.

### Change one thing and predict

In `l03_roofline.py` change `D = 8192` to `D = 2048`, so the weight matrix is 8 MiB and fits in the 24 MiB L2 cache. **Before you run it**, predict what happens to the measured rate at batch sizes 1 to 8 relative to the memory roof computed from the 234 GB/s copy bandwidth.

<details>
<summary>Answer</summary>

The matrix now fits in L2, so after the first pass the weights come from cache, and the rate at small batches should exceed the DRAM-bandwidth roof (ratios above 1), as the 8 MiB point in the working-set table (705 GB/s against about 200 for DRAM) shows. Also, a $2048 \times 2048$ product is small enough that the launch floor (11 to 21 microseconds) can matter: at 8 MiB of weights the DRAM time would be only 8.4 MiB / 234 GB/s = 36 microseconds, so the result will be a mixture of cache effect and launch cost. Run it and look at both the ratio and the milliseconds; I did not run this variant, so no output is given for it.
</details>

### Stretch

Work out, for your GPU, the largest model (in parameters, 16-bit) whose batch-1 decode ceiling is still above 100 tokens/s, using your measured bandwidth. Then say which term the answer ignores and by what factor it could change it. No solution is given.

### What you should have noticed

Three different limits can sit on the same decode step, and the one a datasheet tells you about (bandwidth) is the *best case*: a bandwidth floor of 1.15 ms, kernels that took about 5 ms, and a loop that took about 60 ms. The roofline is excellent at telling you whether a big library call is limited by arithmetic or by bytes (it predicted the whole batch sweep) and useless on its own for a loop that launches a thousand tiny kernels. And a laptop GPU's "bandwidth" depended on its memory clock, which changed between runs.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: An upgrade from an A100 to an H100 speeds up batch-1 decode by far less than the FLOP/s ratio suggests. Why?</b></summary>

**Scenario.** The new GPU has 3.2x the dense tensor FLOP/s, but a single user sees only about a 1.6x gain.

**Answer.** Batch-1 decode sits at about 1 FLOP/B, deep in the memory-bound region, so its speed follows the *bandwidth* ratio: 3,350 / 2,039 = 1.64. The FLOP/s ratio (989.5 / 312 = 3.17) only matters above the ridge point, which rose from 153 to 295 FLOP/B. **Check to run:** the calculator's table with both devices; the step time at $B = 1$ scales with the bandwidth ratio and not with the peak ratio.
</details>

<details>
<summary><b>Checkpoint 2: A profiler shows a kernel at 2% of peak FLOP/s and 88% of peak memory bandwidth. Is the GPU underused?</b></summary>

**Scenario.** A decode kernel is flagged as "low utilisation".

**Answer.** No: it is memory-bound and close to the bandwidth roof, so the GPU is nearly as fast as this kernel can be at its intensity. A GPU with more FLOP/s and the same bandwidth would change nothing. The levers are fewer bytes (lower-precision weights, fusing kernels so intermediates stay on chip) or more reuse per byte (larger batches). **Check to run:** compute the kernel's intensity and compare it with the ridge point, then compare its achieved bytes/s with the measured copy bandwidth.
</details>

<details>
<summary><b>Checkpoint 3: Decode on a small model is 50 times slower than the bandwidth ceiling and the GPU shows low utilisation. What do you check?</b></summary>

**Scenario.** A 135M-parameter model generates 17 tokens/s at batch 1 against an 870 tokens/s ceiling.

**Answer.** Count kernels and compare their total time with the step time. Here 1,322 kernels averaged 4.4 microseconds and added up to 5.78 ms in a step of about 60 ms: launch-bound, not bandwidth-bound. Cures: fuse operations, capture the step in a CUDA graph (Lesson 01 measured a 20x saving for tiny kernels), reduce Python overhead, or batch more sequences (step time barely changed from 1 to 64 sequences, so throughput scaled). **Check to run:** the profiler count in `l03_kernels.py`, then the decode table at different batch sizes.
</details>

---

## Key takeaways

- **What does the roofline say?** Attainable FLOP/s is the smaller of the peak and intensity x bandwidth; the ridge point, peak divided by bandwidth, is where an operation changes from memory-bound to compute-bound.
- **How different are the ridge points?** 153 FLOP/B on an A100, 295 on an H100 and 96 on this laptop's GPU (measured 22.4 TFLOP/s over 234 GB/s).
- **Why is batch-1 decode memory-bound?** Each weight is read once for about one multiply-add: 1 FLOP/B, so the 8192-wide layer ran at 0.22 TFLOP/s of a 22.4 peak (1%).
- **Why does batching help almost for free?** The weights are read once per step whatever the batch: measured step time stayed at 0.56 to 0.70 ms from $B = 1$ to 128 while tokens/s rose 112x, until the layer turned compute-bound near the ridge point.
- **What does the working-set curve show?** 705 GB/s for an 8 MiB buffer that fits the 24 MiB L2 cache against 196 to 241 GB/s from DRAM, with a floor of about 24 microseconds per copy below 4 MiB.
- **Is a roofline a prediction?** It is an upper bound: SmolLM2-135M decoded at 16.9 tokens/s against an 870 tokens/s bandwidth ceiling because 1,322 short kernels per step made the loop launch-bound.
- **Which unit trap matters?** GB/s against GiB/s differ by 7.4% (750 GiB/s is 805.3 GB/s), and a laptop GPU's memory clock, and so its bandwidth, changes with load.

## Glossary: terms in one line

- **arithmetic intensity**: floating-point operations performed per byte moved to or from memory.
- **ridge point**: peak FLOP/s divided by memory bandwidth, the intensity where the roofline turns flat.
- **roofline model**: attainable speed = min(peak, intensity x bandwidth).
- **memory-bound / compute-bound**: limited by bytes per second versus by operations per second.
- **L2 cache**: the on-chip cache shared by all SMs (24 MiB on this laptop's GPU, 50 MB on an H100).
- **global memory (HBM/GDDR)**: the GPU's main DRAM, visible to every SM.
- **prefill / decode**: processing the prompt in one pass versus generating one token per step.
- **Little's law**: bytes in flight = bandwidth x latency; how much concurrency hides memory latency.

---

## Further Reading & Sources

- [Roofline: An Insightful Visual Performance Model for Floating-Point Programs and Multicore Architectures (Williams, Waterman, Patterson; UC Berkeley EECS-2008-134)](https://www2.eecs.berkeley.edu/Pubs/TechRpts/2008/EECS-2008-134.html) (read 2026-12-24) - the attainable-performance formula and the ridge point.
- [NVIDIA Deep Learning Performance: GPU Performance Background](https://docs.nvidia.com/deeplearning/performance/dl-performance-gpu-background/index.html) (read 2026-12-24) - arithmetic intensity, the ops:byte ratio, and the table of 315, 1 and 0.25 FLOPS/B.
- [Dissecting the NVIDIA Volta GPU Architecture via Microbenchmarking (Jia et al., 2018)](https://arxiv.org/abs/1804.06826) (tables 3.1 and the shared-memory table read in the PDF, 2026-12-24) - V100 latencies and bandwidths of each memory level.
- [CUDA Programming Guide, 1.2 Programming Model](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/programming-model.html) (v13.5, read 2026-12-24) - the description of registers, shared memory, L1, L2 and global memory.
- [NVIDIA A100 Tensor Core GPU datasheet (Jun21)](https://www.nvidia.com/content/dam/en-zz/Solutions/Data-Center/a100/pdf/nvidia-a100-datasheet-us-nvidia-1758950-r4-web.pdf) (read 2026-12-24) - 312 TFLOPS dense FP16 and 2,039 GB/s for the A100 80GB SXM.
- [NVIDIA H100 Tensor Core GPU page](https://www.nvidia.com/en-us/data-center/h100/) (read 2026-12-24) - H100 SXM 3.35 TB/s and the with-sparsity tensor figures.
- [NVIDIA RTX PRO laptop GPU comparison](https://www.nvidia.com/en-eu/products/workstations/professional-laptops/compare.md) (read 2026-12-24) - RTX PRO 500 Blackwell: 6 GB GDDR7, 96-bit interface, 288 (GB/s) peak memory bandwidth.
- [Fast Transformer Decoding: One Write-Head is All You Need (Shazeer, 2019)](https://arxiv.org/abs/1911.02150) (read 2026-12-24) - incremental decoding is limited by the memory bandwidth needed to reload the keys and values.
- [PyTorch notes: CUDA semantics](https://docs.pytorch.org/docs/2.16/notes/cuda.html) (read 2026-12-24) - asynchronous execution, so every timing above synchronises before reading the clock.

---

## Next

Continue to **[04-vram-the-real-constraint](../04-vram-the-real-constraint/README.md)** to move from how fast the memory is to how much of it there is, and why running out of it is a failure and not a slowdown.
