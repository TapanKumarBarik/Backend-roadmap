# CUDA Cores vs. Tensor Cores

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Reading a Peak-FLOPS Number:** A GPU has two kinds of arithmetic hardware. **CUDA cores** do one scalar multiply-add per clock; **tensor cores** do a small matrix multiply-accumulate per instruction, on narrow inputs. Transformers are made of matmuls, so the speed that matters is the tensor-core speed, but only if you feed the tensor cores in a format and shape they accept. Before you put any TFLOPS figure in a plan, ask six things: which **precision**, which **unit**, **dense or sparse**, which **part** (form factor), which **accumulator**, and **peak or achieved**. The most common error is planning with the with-sparsity figure, which is twice the dense one.

---

## 1. The question this lesson answers

[Lesson 01](../01-gpu-architecture-for-software-engineers/README.md) showed how an SM schedules warps onto "math units". This lesson says what those units are. A modern NVIDIA GPU has two distinct kinds, and the gap between them is the largest single factor in how fast a transformer runs. The question is: **what is the difference between a CUDA core and a tensor core, how fast is each, and how do I read a datasheet's peak number without fooling myself?**

After this lesson you will be able to:

- say what a CUDA core does per clock and what a tensor core does per instruction, and connect "cores x clock" to a headline FLOPS figure with arithmetic you can check;
- explain why tensor cores take low-precision inputs but keep a wider running sum, and show the error that a narrow accumulator causes;
- read a vendor table correctly: precision, tensor versus CUDA core, **dense versus sparse**, form factor;
- measure the tensor-core effect on a real GPU, with and without the settings and shapes that enable it;
- recognise the shape mistake (a dimension that is not a multiple of 8) that silently costs a factor of two or three.

Headline TFLOPS numbers drive purchasing, capacity planning and cost estimates (Lessons 12 and 13). Reading one wrong, for example taking the sparse figure for the dense one, overstates a GPU by 2x before anything else goes wrong. The number formats themselves (FP16, BF16, FP8) get their own lesson (Lesson 06); here the subject is the hardware that consumes them.

**What was measured.** Specifications were read from NVIDIA documents on 2026-12-24 (named where used). Timings were run on one shared laptop (Intel Core Ultra 7 255H, **NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU**, 6 GB, driver 621.47, PyTorch 2.14.1 with CUDA 13.0, Windows) while other jobs ran on it, so the digits move between runs and each run's background load is printed. Every table below is one real run; where another run differed notably, the text says so.

---

## 2. Visual Mental Models: Scalar Lanes and Tile Operations

A **CUDA core** performs one fused multiply-add (FMA) per clock: $d = a \times b + c$, which counts as 2 floating-point operations. A **tensor core** performs a whole small matrix multiply-accumulate per instruction, $D = A \times B + C$ on a *tile*, with low-precision $A$ and $B$ and (usually) a wider $C$ and $D$. A $16 \times 16 \times 16$ tile would be 4,096 multiply-adds; the tile shapes actually used depend on the chip and the number format. The SM hands the matrix work to the tensor cores and everything else to the CUDA cores.

```mermaid
flowchart TD
    M["Matmul-shaped work: Q K V projections, Q times K transposed, scores times V, feed-forward layers"] --> T["Tensor cores: D = A x B + C on a tile, 16-bit or narrower inputs, wider accumulator"]
    E["Everything else: softmax, normalisation, residual adds, activations, fp16 adds"] --> C["CUDA cores: one scalar fused multiply-add per clock"]
```

A matmul becomes a loop of tile operations. The program in Section 4 runs this loop and counts the operations:

```text
for each output tile (i, j):
    acc = 0                                   # the accumulator tile stays in registers
    for k in range(K // tile):
        acc = MMA(A[i, k], B[k, j], acc)      # one tensor-core operation per step
    C[i, j] = acc

16 x 16 @ 16 x 16 with 4x4x4 tiles : 4 x 4 output tiles x 4 k-steps = 64 tile operations
the same product on scalar lanes   : 16 x 16 x 16 = 4,096 multiply-adds (64 per tile operation)
```

The two kinds of unit do not compete for the same work: a tensor core cannot add two vectors, and a CUDA core is a poor way to multiply matrices. Section 5 measures it: the add moved 225 GB/s and did 0.038 TFLOP/s of arithmetic, because for an add the *memory* is the limit, and the tensor cores have no way to help.

### The six questions for any peak number

Peak figures in a datasheet are **ceilings**: units x operations per clock x clock speed, assuming perfect data delivery and no stalls. Filter any headline through six questions before it enters a spreadsheet:

```mermaid
flowchart TD
    H["A headline number, for example 1,979 TFLOPS"] --> Q1["1. Which precision: FP64, FP32, TF32, BF16, FP16, FP8, INT8?"]
    Q1 --> Q2["2. Tensor core or CUDA core?"]
    Q2 --> Q3["3. Dense, or with 2:4 structured sparsity (twice the dense figure)?"]
```

```mermaid
flowchart TD
    Q4["4. Which part: SXM, PCIe or NVL (different clocks and power)?"] --> Q5["5. Which accumulator: 16-bit or 32-bit?"]
    Q5 --> Q6["6. Peak or achieved: what fraction do real jobs sustain?"]
```

### CUDA cores and tensor cores side by side

| | CUDA core (FP32 lane) | Tensor core |
| :--- | :--- | :--- |
| One instruction does | scalar fused multiply-add, 2 FLOPs per clock | multiply-accumulate on a tile, thousands of FLOPs |
| Peak formula | cores x 2 x clock | tensor cores x FLOPs per clock per core x clock |
| Input types | 32-bit floats | 16-bit and narrower formats (the set depends on the architecture), and TF32 |
| Accumulation | same width as the inputs | usually wider than the inputs (FP32) |
| What runs on it | elementwise, reductions, softmax, norms | the matmuls of attention and the feed-forward layers |
| Shape sensitivity | none | strong: dimensions that are multiples of 8 (16-bit data) run fast paths |

---

## 3. Worked Example: Planning With the Wrong Row

> [!NOTE]
> **A constructed planning exercise, not a real incident.** The job (7 billion parameters, $10^{11}$ training tokens), the 40% utilisation and the single GPU are assumptions chosen to show the size of the error. No budget, deadline or loss is claimed. The numbers come from the program in Section 4.

**Setup.** Someone gives you a vendor page listing "BFLOAT16 Tensor Core: 1,979 teraFLOPS" for an H100 SXM and asks how long a training job takes. The job is $6ND = 6 \times 7 \times 10^9 \times 10^{11} = 4.2 \times 10^{21}$ operations (the $6N$ rule from Lesson 00). Assume the job reaches 40% of whatever peak you plan with.

**The two readings.**

| Peak used for planning | Time at 40% utilisation, one H100 SXM |
| :--- | :--- |
| 989.5 TFLOPS (dense BF16) | 122.8 days |
| 1,979 TFLOPS (the headline) | 61.4 days |

The page marks that figure with an asterisk, and the footnote reads "* With sparsity". The A100 datasheet prints dense and with-sparsity values side by side and the sparse one is exactly twice the dense one in every row, so the dense BF16 figure for the H100 is half the page's 1,979, about 989.5. A dense model, which is what most training is, cannot exceed the dense figure. Planning with the headline would promise a result in half the time it takes, before any real-world inefficiency is counted.

**The same job on this laptop.** At its best measured 16-bit matmul rate of 24.7 TFLOP/s and at an impossible 100% utilisation, the same job would take 5.4 years. That is the same arithmetic as Lesson 00, now with the right unit: the laptop's tensor cores matter, and they are still a small fraction of a datacenter GPU.

**The laptop's own headline.** NVIDIA's comparison table for this laptop GPU prints "AI TOPS: 294", with a footnote "FP4 TOPS with Sparsity (Blackwell)". Strip the sparsity (divide by 2: 147) and move from 4-bit to 16-bit numbers. If throughput doubles for each halving of number width, which is a common pattern but an assumption here, dense 16-bit would be about $147 / 4 = 36.8$ TFLOPS, and the best measured 16-bit matmul (24.7 TFLOP/s) is 67% of that. The headline number, 294, is eight times the figure that matters for 16-bit training. All three steps are in the program's last lines.

---

## 4. Runnable Python Examples

Both programs use only the standard library, so the Run button runs them in your browser. The outputs shown were produced by running them locally.

### Program 1: A Datasheet Audit

The program holds datasheet numbers as data, checks the arithmetic that links cores and clocks to the headline figures, flags any row where sparse is not twice dense, and then replays the worked example.

```python
# Peak throughput, TFLOPS (TOPS for INT8). Every number is transcribed from a document read on 2026-12-24:
#   A100   : NVIDIA A100 Tensor Core GPU datasheet (Jun21), SXM column; SMs, cores and the 1410 MHz boost clock from the Hopper white paper v1.02, Table 3.
#   H100 SXM: NVIDIA H100 product page. It prints the tensor-core rows WITH sparsity (footnote "* With sparsity"), so dense = half; FP32 67 as printed.
#   Laptop : NVIDIA RTX PRO laptop GPU comparison table: 1,792 cores, FP32 9.2 TFLOPS "based on GPU boost clock". No tensor-core TFLOPS are printed there.
GPUS = {
    "A100 SXM": dict(sms=108, fp32_cores=6912, tensor_cores=432, boost_ghz=1.41, fp32=19.5,
                     tc={"TF32": (156, 312), "BF16": (312, 624), "FP16": (312, 624), "INT8": (624, 1248)}),   # (dense, with sparsity)
    "H100 SXM": dict(sms=132, fp32_cores=16896, tensor_cores=528, boost_ghz=None, fp32=67,
                     tc={"TF32": (494.5, 989), "BF16": (989.5, 1979), "FP16": (989.5, 1979), "FP8": (1979, 3958), "INT8": (1979, 3958)}),
}
for name, g in GPUS.items():
    print(f"== {name}: {g['sms']} SMs, {g['fp32_cores']:,} FP32 cores, {g['tensor_cores']} tensor cores")
    # A CUDA core does one fused multiply-add (2 FLOPs) per clock, so peak = cores * 2 * clock.
    if g["boost_ghz"]:
        print(f"  FP32: cores * 2 * clock = {g['fp32_cores'] * 2 * g['boost_ghz'] * 1e9 / 1e12:5.1f} TFLOPS   datasheet = {g['fp32']}")
    else:
        print(f"  FP32: datasheet {g['fp32']} TFLOPS implies a clock of {g['fp32'] * 1e12 / (g['fp32_cores'] * 2) / 1e9:.2f} GHz (the white paper had not finalised it)")
    dense16 = g["tc"]["FP16"][0]
    if g["boost_ghz"]:
        print(f"  FP16 tensor: {dense16} TFLOPS / ({g['tensor_cores']} tensor cores x {g['boost_ghz']} GHz) = {dense16 * 1e12 / (g['tensor_cores'] * g['boost_ghz'] * 1e9):.0f} FLOPs per clock per tensor core")
    else:
        per_tc = 1024                                           # twice the A100's 512 (the white paper: 2x the matrix math per SM, clock for clock)
        print(f"  FP16 tensor: if each tensor core does {per_tc} FLOPs per clock, {dense16} TFLOPS needs a {dense16 * 1e12 / (g['tensor_cores'] * per_tc) / 1e9:.2f} GHz tensor clock")
    for fmt, (dense, sparse) in g["tc"].items():
        flag = "" if abs(sparse / dense - 2) < 0.01 else "   <-- not 2x"
        print(f"  {fmt:>5}: dense {dense:8.1f} | with sparsity {sparse:8.1f} | dense is {dense / g['fp32']:5.1f}x the FP32 CUDA-core peak{flag}")

print("\n== This laptop's GPU (RTX PRO 500 Blackwell Laptop): 14 SMs, 1,792 FP32 cores")
print(f"  FP32 9.2 TFLOPS at boost clock implies {9.2e12 / (1792 * 2) / 1e9:.2f} GHz;  measured on it: 3.4 to 5.0 TFLOP/s in float32 and 20 to 25 in float16, over several runs (lessons 00 and 02)")

# Planning with the wrong row. A hypothetical job: 7e9 parameters, 1e11 training tokens, 6ND operations, ONE GPU at an assumed 40% of the peak you plan with.
ops = 6 * 7e9 * 1e11
print(f"\nPlanning a {ops:.1e}-operation training job on one H100 SXM, assuming 40% utilisation of the peak used")
for label, peak in (("dense BF16 (989.5 TFLOPS)", 989.5e12), ("headline BF16 with sparsity (1,979 TFLOPS)", 1979e12)):
    secs = ops / (0.4 * peak)
    print(f"  planned with {label:<44}: {secs / 86400:6.1f} days")
print(f"  the same job on this laptop's GPU at its best measured 24.7 TFLOP/s, 100% utilisation (a floor): {ops / 24.7e12 / 86400 / 365.25:.1f} years")

# The laptop's headline: NVIDIA's table prints 294 'AI TOPS', footnoted 'FP4 TOPS with Sparsity (Blackwell)'.
dense_fp4 = 294 / 2
print(f"\n294 AI TOPS is FP4 with sparsity. Dense FP4 = {dense_fp4:.0f}. If throughput doubles for each halving of the number width (an assumption),")
print(f"dense 16-bit would be {dense_fp4 / 4:.1f} TFLOPS; the best measured 16-bit matmul was 24.7, which is {24.7 / (dense_fp4 / 4):.0%} of that.")
```

**Output:**

```text
== A100 SXM: 108 SMs, 6,912 FP32 cores, 432 tensor cores
  FP32: cores * 2 * clock =  19.5 TFLOPS   datasheet = 19.5
  FP16 tensor: 312 TFLOPS / (432 tensor cores x 1.41 GHz) = 512 FLOPs per clock per tensor core
   TF32: dense    156.0 | with sparsity    312.0 | dense is   8.0x the FP32 CUDA-core peak
   BF16: dense    312.0 | with sparsity    624.0 | dense is  16.0x the FP32 CUDA-core peak
   FP16: dense    312.0 | with sparsity    624.0 | dense is  16.0x the FP32 CUDA-core peak
   INT8: dense    624.0 | with sparsity   1248.0 | dense is  32.0x the FP32 CUDA-core peak
== H100 SXM: 132 SMs, 16,896 FP32 cores, 528 tensor cores
  FP32: datasheet 67 TFLOPS implies a clock of 1.98 GHz (the white paper had not finalised it)
  FP16 tensor: if each tensor core does 1024 FLOPs per clock, 989.5 TFLOPS needs a 1.83 GHz tensor clock
   TF32: dense    494.5 | with sparsity    989.0 | dense is   7.4x the FP32 CUDA-core peak
   BF16: dense    989.5 | with sparsity   1979.0 | dense is  14.8x the FP32 CUDA-core peak
   FP16: dense    989.5 | with sparsity   1979.0 | dense is  14.8x the FP32 CUDA-core peak
    FP8: dense   1979.0 | with sparsity   3958.0 | dense is  29.5x the FP32 CUDA-core peak
   INT8: dense   1979.0 | with sparsity   3958.0 | dense is  29.5x the FP32 CUDA-core peak

== This laptop's GPU (RTX PRO 500 Blackwell Laptop): 14 SMs, 1,792 FP32 cores
  FP32 9.2 TFLOPS at boost clock implies 2.57 GHz;  measured on it: 3.4 to 5.0 TFLOP/s in float32 and 20 to 25 in float16, over several runs (lessons 00 and 02)

Planning a 4.2e+21-operation training job on one H100 SXM, assuming 40% utilisation of the peak used
  planned with dense BF16 (989.5 TFLOPS)                   :  122.8 days
  planned with headline BF16 with sparsity (1,979 TFLOPS)  :   61.4 days
  the same job on this laptop's GPU at its best measured 24.7 TFLOP/s, 100% utilisation (a floor): 5.4 years

294 AI TOPS is FP4 with sparsity. Dense FP4 = 147. If throughput doubles for each halving of the number width (an assumption),
dense 16-bit would be 36.8 TFLOPS; the best measured 16-bit matmul was 24.7, which is 67% of that.
```

What the checks establish:

- **The A100 numbers are internally consistent.** 6,912 FP32 cores x 2 x 1.41 GHz gives 19.5 TFLOPS, the datasheet's FP32 figure, and the 312 TFLOPS dense FP16 figure works out to **512 FLOPs per tensor core per clock** (6,912 FP32 lanes is 108 SMs of 64; the tensor-core count of 432 is 4 per SM). Every with-sparsity value in the A100 datasheet is exactly twice its dense value.
- **The H100 numbers need one assumption.** The Hopper white paper says an H100 tensor core delivers 2x the A100's matrix math per SM, clock for clock, but that white paper (v1.02, the version this lesson could read) marked the boost clock "Not Finalized". If an H100 tensor core does 1,024 FLOPs per clock, 989.5 TFLOPS requires a 1.83 GHz tensor clock; that is an inference, not a published clock. The FP32 figure implies 1.98 GHz for the ordinary lanes.
- **Tensor cores beat CUDA cores by a large factor on the same chip.** On the A100, dense FP16 tensor is 16x the FP32 CUDA-core peak, on the H100 14.8x, and each step to a narrower format doubles it again (FP8 29.5x).
- **INT8 is in TOPS**, integer operations, so "x the FP32 peak" for it compares operations of different kinds.

### Program 2: Tile Operations and the Accumulator

Part one builds a matmul from small tile operations (a software illustration, not a model of any chip's circuits) and checks it against the plain loop. Part two adds float16 products into accumulators of two widths, rounding every partial sum, using the `struct` module's 16-bit and 32-bit rounding.

```python
import math, random, struct

def r16(x):  return struct.unpack("<e", struct.pack("<e", x))[0]     # round to the nearest float16
def r32(x):  return struct.unpack("<f", struct.pack("<f", x))[0]     # round to the nearest float32

TILE = 4          # real tile shapes depend on the chip and the data type; 4 keeps the printout short
rng = random.Random(0)
M = N = K = 16
A = [[r16(rng.gauss(0, 1)) for _ in range(K)] for _ in range(M)]      # inputs are stored in float16
B = [[r16(rng.gauss(0, 1)) for _ in range(N)] for _ in range(K)]

def mma(a_tile, b_tile, c_tile):
    """One 'tensor core operation': D = A x B + C on small tiles. Products of two float16 values are exact in float32."""
    n = len(a_tile)
    return [[c_tile[i][j] + sum(a_tile[i][p] * b_tile[p][j] for p in range(len(b_tile))) for j in range(len(b_tile[0]))] for i in range(n)]

def tiled_matmul():
    C = [[0.0] * N for _ in range(M)]
    ops = 0
    for i in range(0, M, TILE):
        for j in range(0, N, TILE):
            acc = [[0.0] * TILE for _ in range(TILE)]                   # the accumulator tile stays "in registers"
            for k in range(0, K, TILE):
                acc = mma([row[k:k + TILE] for row in A[i:i + TILE]], [row[j:j + TILE] for row in B[k:k + TILE]], acc)
                ops += 1
            for di in range(TILE):
                C[i + di][j:j + TILE] = acc[di]
    return C, ops

C, ops = tiled_matmul()
plain = [[sum(A[i][p] * B[p][j] for p in range(K)) for j in range(N)] for i in range(M)]
print(f"{M}x{K} @ {K}x{N} as {TILE}x{TILE}x{TILE} tile operations: {ops} operations of {TILE**3} multiply-adds each")
print(f"the same product one multiply-add at a time: {M * N * K:,} multiply-adds ({M * N * K // ops} per tile operation)")
print(f"largest difference between the two results: {max(abs(C[i][j] - plain[i][j]) for i in range(M) for j in range(N)):.1e}")
print(f"tile operations needed for 4096 x 4096 x 4096 with 16x16x16 tiles: {(4096 // 16) ** 3:,}")

# Why the running sum is kept wider than the inputs: add K float16 products into an accumulator of each width.
print(f"\nmean absolute error of a K-term dot product of float16 inputs (20 dot products each)")
print(f"{'K':>6}{'typical |result|':>18}{'float16 accumulator':>22}{'float32 accumulator':>22}")
for K_ in (64, 512, 4096):
    e16 = e32 = mag = 0.0
    for _ in range(20):
        a = [r16(rng.gauss(0, 1)) for _ in range(K_)]
        b = [r16(rng.gauss(0, 1)) for _ in range(K_)]
        prods = [x * y for x, y in zip(a, b)]                           # each product is exact in float64 here
        exact = math.fsum(prods)
        s16 = s32 = 0.0
        for p in prods:
            s16 = r16(s16 + r16(p))                                     # every partial sum rounded to float16
            s32 = r32(s32 + p)                                          # every partial sum rounded to float32
        e16 += abs(s16 - exact); e32 += abs(s32 - exact); mag += abs(exact)
    print(f"{K_:>6}{mag / 20:>18.2f}{e16 / 20:>22.2e}{e32 / 20:>22.2e}")
```

**Output:**

```text
16x16 @ 16x16 as 4x4x4 tile operations: 64 operations of 64 multiply-adds each
the same product one multiply-add at a time: 4,096 multiply-adds (64 per tile operation)
largest difference between the two results: 0.0e+00
tile operations needed for 4096 x 4096 x 4096 with 16x16x16 tiles: 16,777,216

mean absolute error of a K-term dot product of float16 inputs (20 dot products each)
     K  typical |result|   float16 accumulator   float32 accumulator
    64              7.37              6.97e-03              1.04e-06
   512             14.20              4.70e-02              6.52e-06
  4096             54.05              2.83e-01              4.94e-05
```

The tile loop gives the same result as one multiply-add at a time with 64x fewer instructions. For a real $4096^3$ product with $16 \times 16 \times 16$ tiles it is 16.8 million tile operations. The second table is the reason tensor cores keep a wide accumulator: with 4,096-term dot products a float16 running sum is off by about 0.28 on results near 54, while a float32 running sum is off by 4.9e-05, **more than three orders of magnitude** better for the same float16 inputs. The products themselves are exact in float32 (a product of two 11-bit significands needs 22 bits), so the narrow part is only ever the sum.

---

## 5. Practical CLI Workflows: Measure the Tensor Cores

### Precision changes the unit that runs your matmul

The first program (needs `torch` with CUDA) multiplies two $4096 \times 4096$ matrices in four precisions, compares with an elementwise add, and probes shapes. PyTorch's `torch.set_float32_matmul_precision` is the switch for float32 matmuls; its documentation describes `"highest"` as using float32 internally (24 mantissa bits), `"high"` as using TensorFloat32 (10 explicit mantissa bits) "or" a similar faster path, and `"medium"` as bfloat16 (7 explicit bits), with `"highest"` the default.

```python
import torch
from common import load_report, warm_up_gpu

def gpu_ms(f, reps=40):
    f(); torch.cuda.synchronize(); best = 1e9
    s, e = torch.cuda.Event(enable_timing=True), torch.cuda.Event(enable_timing=True)
    for _ in range(reps):
        s.record(); f(); e.record(); torch.cuda.synchronize(); best = min(best, s.elapsed_time(e))
    return best

print(f"torch {torch.__version__} | {load_report()}")
print("default float32 matmul precision:", torch.get_float32_matmul_precision())
warm_up_gpu()
n = 4096
flops = 2 * n**3
a32, b32 = torch.randn(n, n, device="cuda"), torch.randn(n, n, device="cuda")
rows = []
for mode in ("highest", "high"):
    torch.set_float32_matmul_precision(mode)
    rows.append((f"float32, precision '{mode}'", gpu_ms(lambda: a32 @ b32)))
torch.set_float32_matmul_precision("highest")
for name, dt in (("float16", torch.half), ("bfloat16", torch.bfloat16)):
    a, b = a32.to(dt), b32.to(dt)
    rows.append((name, gpu_ms(lambda: a @ b)))
base = rows[0][1]
print(f"\n{n} x {n} @ {n} x {n}  ({flops:,} operations), best of 40 runs")
print(f"{'precision':<28}{'ms':>9}{'TFLOP/s':>10}{'vs fp32 highest':>17}")
for name, ms in rows:
    print(f"{name:<28}{ms:9.2f}{flops / (ms * 1e-3) / 1e12:10.2f}{base / ms:16.1f}x")

# The same data volume without a matmul: adding two fp16 tensors uses the ordinary lanes, not tensor cores.
x, y = torch.randn(n, n, device="cuda", dtype=torch.half), torch.randn(n, n, device="cuda", dtype=torch.half)
ms = gpu_ms(lambda: x + y)
print(f"\nfp16 elementwise add of two {n} x {n} tensors: {ms:.3f} ms = {3 * n * n * 2 / (ms * 1e-3) / 1e9:.0f} GB/s, {n * n / (ms * 1e-3) / 1e12:.3f} TFLOP/s of useful arithmetic")

# Shapes: tensor-core kernels like dimensions that are multiples of 8 (16 bytes) for 16-bit data.
print("\nfloat16 matmul [4096 x K] @ [K x 4096] for K near 4096")
for K in (4096, 4095, 4097, 4104):
    a, b = torch.randn(4096, K, device="cuda", dtype=torch.half), torch.randn(K, 4096, device="cuda", dtype=torch.half)
    ms = gpu_ms(lambda: a @ b, 30)
    print(f"  K = {K}  (K % 8 = {K % 8}): {ms:7.2f} ms  {2 * 4096 * K * 4096 / (ms * 1e-3) / 1e12:6.2f} TFLOP/s")
print("\nfloat16 output projection [4096 x 4096] @ [4096 x V]: GPT-2's vocabulary against the same vocabulary padded to a multiple of 64")
for V in (50257, 50304):
    h, w = torch.randn(4096, 4096, device="cuda", dtype=torch.half), torch.randn(4096, V, device="cuda", dtype=torch.half)
    ms = gpu_ms(lambda: h @ w, 15)
    print(f"  V = {V}  (V % 8 = {V % 8}): {ms:7.2f} ms  {2 * 4096 * 4096 * V / (ms * 1e-3) / 1e12:6.2f} TFLOP/s")
    del h, w
```

```text
torch 2.14.1+cu130 | background load before the run: CPU 77% busy, GPU 11% busy with 1497 MiB of VRAM already in use
default float32 matmul precision: highest

4096 x 4096 @ 4096 x 4096  (137,438,953,472 operations), best of 40 runs
precision                          ms   TFLOP/s  vs fp32 highest
float32, precision 'highest'    29.52      4.66             1.0x
float32, precision 'high'       11.82     11.63             2.5x
float16                          5.56     24.74             5.3x
bfloat16                         7.18     19.14             4.1x

fp16 elementwise add of two 4096 x 4096 tensors: 0.447 ms = 225 GB/s, 0.038 TFLOP/s of useful arithmetic

float16 matmul [4096 x K] @ [K x 4096] for K near 4096
  K = 4096  (K % 8 = 0):    6.16 ms   22.30 TFLOP/s
  K = 4095  (K % 8 = 7):   15.73 ms    8.74 TFLOP/s
  K = 4097  (K % 8 = 1):   13.22 ms   10.40 TFLOP/s
  K = 4104  (K % 8 = 0):    6.92 ms   19.91 TFLOP/s

float16 output projection [4096 x 4096] @ [4096 x V]: GPT-2's vocabulary against the same vocabulary padded to a multiple of 64
  V = 50257  (V % 8 = 1):  199.30 ms    8.46 TFLOP/s
  V = 50304  (V % 8 = 0):   73.56 ms   22.95 TFLOP/s
```

Read it as follows:

1. **The default is the slow path.** A float32 matmul with the default setting ran at 4.66 TFLOP/s; allowing TF32 (`"high"`) raised it 2.5x to 11.63; plain float16 reached 24.74 (5.3x) and bfloat16 19.14 (4.1x). The default exists because it computes in true float32; the faster paths trade mantissa bits for speed, and "using tensor cores" is a precision decision, not a free one.
2. **The CUDA-core ceiling is visible.** NVIDIA's table prints 9.2 TFLOPS of FP32 "based on GPU boost clock" for this part, and the measured float32 matmul reached 4.66 of that, about half. Section 5's clock reading below explains the main reason. The TF32 run's 11.63 TFLOP/s is *above* the 9.2 TFLOPS FP32 peak, which is only possible because it ran on tensor cores.
3. **The elementwise add moved 225 GB/s and did 0.038 TFLOP/s.** The add is bandwidth-bound; no tensor core could speed it up, and its rate is the same 200-odd GB/s of Lesson 00's copy tests.
4. **Odd shapes cost a factor of two to three.** For $[4096 \times K] \times [K \times 4096]$ in float16, $K = 4096$ ran at 22.30 TFLOP/s and $K = 4104$ (also a multiple of 8) at 19.91, while $K = 4095$ and $K = 4097$ fell to 8.74 and 10.40. And the output projection of a model with GPT-2's vocabulary of 50,257 ran at 8.46 TFLOP/s against 22.95 for the same projection padded to 50,304 (a multiple of 64), which is **2.7x faster for 0.09% more columns**. NVIDIA's matrix-multiplication guide says that for FP16 "matrix dimensions would need to be multiples of 8 elements for best efficiency (or 64 elements on A100)", and that tile quantization "occurs when matrix dimensions are not divisible by the thread block tile size". This is the reason to pad a vocabulary to a multiple of 64.

### What the clocks do while the math runs

A peak number assumes the boost clock. Here is what the driver reported while the GPU was running each kind of matmul (read from a second process, mid-run):

```python
import subprocess, threading, time, torch
from common import warm_up_gpu

QUERY = "clocks.sm,clocks.mem,power.draw,temperature.gpu,clocks_event_reasons.sw_power_cap,clocks_event_reasons.sw_thermal_slowdown"
def sample(label, delay, out):
    time.sleep(delay)
    out.append(label + " | " + subprocess.run(["nvidia-smi", f"--query-gpu={QUERY}", "--format=csv,noheader"], capture_output=True, text=True).stdout.strip())

n = 4096
a, b = torch.randn(n, n, device="cuda"), torch.randn(n, n, device="cuda")
ah, bh = a.half(), b.half()
print(f"nvidia-smi --query-gpu={QUERY}  (read while the GPU is busy)")
samples = []
warm_up_gpu(0.3)
time.sleep(2)
samples.append("before the loop | " + subprocess.run(["nvidia-smi", f"--query-gpu={QUERY}", "--format=csv,noheader"], capture_output=True, text=True).stdout.strip())
for label, x, y in (("fp32 matmul ", a, b), ("fp16 matmul ", ah, bh)):
    t = threading.Thread(target=sample, args=(label, 2.0, samples)); t.start()
    t0 = time.time()
    while time.time() - t0 < 3.5:
        x @ y
    torch.cuda.synchronize(); t.join()
for s in samples:
    print(s)
```

```text
nvidia-smi --query-gpu=clocks.sm,clocks.mem,power.draw,temperature.gpu,clocks_event_reasons.sw_power_cap,clocks_event_reasons.sw_thermal_slowdown  (read while the GPU is busy)
before the loop | 2145 MHz, 11801 MHz, 23.99 W, 68.38, Not Active, Not Active
fp32 matmul  | 1905 MHz, 11801 MHz, 44.15 W, 72.50, Active, Not Active
fp16 matmul  | 1920 MHz, 9001 MHz, 49.42 W, 74.66, Active, Not Active
```

The GPU ran at about 1.9 GHz, not at its maximum, and `clocks_event_reasons.sw_power_cap` read **Active** during both matmul loops: The field's description in `nvidia-smi --help-query-gpu` (read on this machine, 2026-12-24) says the driver is "reducing the clocks below requested clocks because the GPU is consuming too much power". Draw was 44 to 49 W in these samples against a 35 to 75 W board range in NVIDIA's table. A peak of 1,792 lanes x 2 x 1.905 GHz is 6.83 TFLOPS, so the measured 4.66 TFLOP/s is 68% of the peak *at the clock the chip actually ran*, not 50% of the 9.2 printed on the box. (Memory clock changes too, 9,001 or 11,801 MHz in these samples, which Lesson 03 uses.) On a laptop, "peak" is a function of the power and temperature at that moment.

### Why the accumulator matters on a real GPU

Section 4 simulated the accumulator. PyTorch exposes the real switch for 16-bit matmuls: `torch.backends.cuda.matmul.allow_fp16_reduced_precision_reduction` (and the bfloat16 twin). The program multiplies random 16-bit matrices on the GPU, compares with a float64 reference, and measures against the floor: the error that rounding the *exact* answer to 16 bits would cause anyway.

```python
import torch

torch.manual_seed(0)
print(f"torch {torch.__version__}; random normal inputs rounded to 16 bits, 256 dot products per row of the table")
print("error = mean |computed - exact| where exact is the same 16-bit inputs multiplied in float64, then compared with")
print("the unavoidable error of rounding the exact answer itself to 16 bits (the floor for any 16-bit output)\n")
for dt in (torch.half, torch.bfloat16):
    print(f"-- {str(dt).replace('torch.', '')} inputs, GPU matmul --")
    print(f"{'K':>6}{'typical |result|':>18}{'floor: round exact':>20}{'default':>12}{'reduced-precision reduction off':>34}")
    for K in (64, 512, 4096, 16384):
        a = torch.randn(256, K, device="cuda").to(dt)
        b = torch.randn(K, 16, device="cuda").to(dt)
        exact = a.double() @ b.double()
        floor = (exact.to(dt).double() - exact).abs().mean().item()
        if dt == torch.half:
            torch.backends.cuda.matmul.allow_fp16_reduced_precision_reduction = True
        else:
            torch.backends.cuda.matmul.allow_bf16_reduced_precision_reduction = True
        e_default = ((a @ b).double() - exact).abs().mean().item()
        if dt == torch.half:
            torch.backends.cuda.matmul.allow_fp16_reduced_precision_reduction = False
        else:
            torch.backends.cuda.matmul.allow_bf16_reduced_precision_reduction = False
        e_off = ((a @ b).double() - exact).abs().mean().item()
        torch.backends.cuda.matmul.allow_fp16_reduced_precision_reduction = True
        torch.backends.cuda.matmul.allow_bf16_reduced_precision_reduction = True
        print(f"{K:6d}{exact.abs().mean().item():18.2f}{floor:20.2e}{e_default:12.2e}{e_off:34.2e}")
```

```text
torch 2.14.1+cu130; random normal inputs rounded to 16 bits, 256 dot products per row of the table
error = mean |computed - exact| where exact is the same 16-bit inputs multiplied in float64, then compared with
the unavoidable error of rounding the exact answer itself to 16 bits (the floor for any 16-bit output)

-- float16 inputs, GPU matmul --
     K  typical |result|  floor: round exact     default   reduced-precision reduction off
    64              6.28            1.10e-03    1.10e-03                          1.10e-03
   512             18.02            3.14e-03    3.14e-03                          3.14e-03
  4096             51.25            8.89e-03    1.42e-02                          8.89e-03
 16384            103.14            1.80e-02    2.91e-02                          1.80e-02
-- bfloat16 inputs, GPU matmul --
     K  typical |result|  floor: round exact     default   reduced-precision reduction off
    64              6.26            8.90e-03    8.90e-03                          8.90e-03
   512             17.70            2.49e-02    2.49e-02                          2.49e-02
  4096             50.53            7.18e-02    1.14e-01                          7.18e-02
 16384            102.55            1.48e-01    2.36e-01                          1.48e-01
```

For $K = 64$ and $K = 512$ the GPU result sits exactly on the floor, so the accumulation costs nothing measurable. At $K = 4096$ the default setting shows an error of 1.42e-02 against a floor of 8.89e-03 (1.6x the floor), and at $K = 16384$ 2.91e-02 against 1.80e-02. With the reduced-precision reduction turned off the error equals the floor in every row, to three digits. So the default path is not accumulating in 16 bits the way the simulation did (that would be orders of magnitude worse), but it does give up some accuracy on long sums for speed, and the flag is where that choice lives. The bfloat16 half of the table shows the same pattern at larger absolute error, because bfloat16 has fewer mantissa bits. How much speed that flag buys on this GPU was not measured.

---

## Going deeper: sparsity, formats and what tensor cores cannot do

**Sparsity is a property of the model, not of the chip.** The A100 datasheet describes it this way: "Not all of these parameters are needed for accurate predictions, and some can be converted to zeros", and A100 tensor cores "can provide up to 2X higher performance for sparse models". The with-sparsity columns are therefore only reachable by a model whose weights have been pruned into the pattern the hardware supports, and the datasheet says the sparsity feature "more readily benefits AI inference" while it "can also improve the performance of model training". Either way it needs a sparse model; a dense model never sees the factor of two. Whenever a number has an asterisk, the footnote is the specification.

**Narrower formats raise the peak and lower the precision.** The A100 table lists TF32, BF16/FP16 and INT8 with rates in the ratio 156 : 312 : 624 and the H100 page adds FP8 at twice BF16. PyTorch's documentation gives the mantissa budget of the paths: 23 explicit bits for float32, 10 for TF32, 7 for bfloat16. Those bits are what the extra speed pays for. Mixed-precision recipes (Lesson 07) exist to spend the narrow formats where the model can tolerate them.

**Tile shapes are why shapes matter.** NVIDIA's guide defines GEMM as $C = A \times B$ with $A$ of size $M \times K$, and describes two quantisation effects: tile quantization (dimensions not divisible by the thread-block tile size) and wave quantization ("the total number of tiles is quantized to the number of multiprocessors on the GPU"), the second being the wave effect of Lesson 01. Padding a dimension to a multiple of 64 satisfies both the 16-byte alignment rule and the larger tile sizes used on some chips. The measured 2.7x on the GPT-2 vocabulary is the practical size of ignoring it. I did not investigate which kernel the library switched to at the odd size; the measurement establishes that it did not use the fast path, not why.

**What tensor cores cannot do.** They do nothing for softmax, normalisation, activations, residual additions or embedding lookups, and the matmuls only run at the speeds above when the data arrives fast enough to keep them fed. A dense matmul of $4096^3$ in float16 does $137 \times 10^9$ operations on 100 MB of data and is limited by arithmetic; a matrix times a single vector does the same amount of work per byte as an add and is limited by memory. That distinction is the next lesson.

**Peak is a function of the clock.** The clock reading above is the reason to treat laptop numbers as ranges. On a datacenter GPU the same logic applies with a different power budget: the figure in the datasheet is for a specific form factor (SXM, PCIe or NVL) at a specific boost clock, and the same silicon at a lower power limit delivers less. NVIDIA's own H100 page prints different TFLOPS for the SXM and NVL parts for exactly this reason.

**What this lesson did not measure.** The tensor-core peak of this laptop GPU is not printed in the vendor table it was checked against, so the 36.8 TFLOPS above is an inference from a footnote and an assumption about format scaling; the measured 24.7 is the only hard number. FP8 and FP4 matmuls were not run. And the cost of the reduced-precision-reduction flag in time was not measured.

---

## Hands-on lab: Audit a Spec and Check It on Your GPU

**Goal.** By the end you will have audited a datasheet for dense versus sparse, measured how much of your GPU's tensor-core speed each precision setting reaches, found the shape penalty on your own card, and seen the accumulator flag change an error.

**Setup.** Step 1 is standard-library Python. Steps 2 to 4 need `torch` with a CUDA GPU; this lesson used `torch 2.14.1+cu130`.

### Step 1: Audit a datasheet you did not read here

Pick a GPU datasheet or product page (any NVIDIA data-center or workstation GPU). In a copy of Program 1, put its tensor-core rows in the `GPUS` dictionary. For each row decide whether the page printed the dense or with-sparsity figure (read the footnote), and make the program print the dense value. Check `cores x 2 x clock` against its FP32 figure if the page gives a clock.

### Step 2: Measure the precision ladder

Run `l02_precision.py` (output above) on your GPU. Compute, for each precision, the ratio of the measured rate to the float32 default, and compare it with the ratio of the vendor's printed dense figures for the same formats (if the vendor prints them).

### Step 3: Find your shape penalty

In the same script, time $[4096 \times 4096] \times [4096 \times V]$ in float16 for $V$ near a vocabulary of your choice, one value that is a multiple of 64, one that is a multiple of 8 but not 64, and one that is odd.

### Step 4: Turn the accumulator flag off

Run `l02_accum.py` and write down, for $K = 16384$, the default error and the error with the flag off, as multiples of the floor.

### Change one thing and predict

In Step 3, compare four vocabulary sizes: 50,304 (a multiple of 64), 50,300 (a multiple of 4, not of 8), 50,296 (a multiple of 8, not 64) and 50,257 (odd). **Before you run it**, predict which will be the slowest and whether the order follows the NVIDIA guide's "multiples of 8" rule exactly.

<details>
<summary>Answer</summary>

A run printed:

```text
V = 50304  (V % 8 = 0, V % 64 =  0):   94.83 ms   17.80 TFLOP/s
V = 50300  (V % 8 = 4, V % 64 = 60):  101.69 ms   16.60 TFLOP/s
V = 50296  (V % 8 = 0, V % 64 = 56):  121.83 ms   13.85 TFLOP/s
V = 50257  (V % 8 = 1, V % 64 = 17):  246.57 ms    6.84 TFLOP/s
float32 matmul, precision 'highest':  31.38 ms    4.38 TFLOP/s
float32 matmul, precision 'high':  13.03 ms   10.55 TFLOP/s
float32 matmul, precision 'medium':  13.11 ms   10.48 TFLOP/s
```

Only the odd size, 50,257, was clearly slow (6.84 TFLOP/s, about 2.6x below the multiple of 64). The size that violates the multiple-of-8 rule by 4 (50,300) cost little (16.60 against 17.80), and 50,296, a multiple of 8 but not of 64, was *slower* than 50,300 (13.85). So the guideline "multiples of 8" marks the safe side but the cliff on this GPU and library version was at the odd size, and the ordering between the middle sizes is not clean. The machine was shared, so the middle sizes' difference is within what I saw between repeated runs; the 2.5x or more gap at the odd size was seen in every run. I did not investigate which kernels the library chose.

The same run also timed the float32 precision settings: `"high"` and `"medium"` gave 10.55 and 10.48 TFLOP/s against 4.38 for `"highest"`: on this GPU the two faster modes ran at the same speed.
</details>

### Stretch

For the worked example, find the utilisation at which a single H100 finishes the $4.2 \times 10^{21}$-operation job in 30 days when planned with the dense peak. Then compute how many H100s that is at the headline peak, and say in two sentences which of the two numbers a purchase should rest on. No solution is given.

### What you should have noticed

"Tensor cores" is not a switch you get for free: the default float32 path did not use them, the odd shape did not use them well, and the headline number you may be quoting was twice the dense one. The speed-ups in this lesson (2.5x from TF32, 5.3x from float16, 2.7x from a 47-column padding) all come from choosing a precision and a shape that the hardware prefers, and each is a trade with something (mantissa bits, memory for the padding). The clock reading adds that "peak" on a power-limited laptop is not the number on the box.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: A team moves a float32 PyTorch model to a newer GPU and the matmuls barely speed up. Why, and what do you try?</b></summary>

**Scenario.** Same code, much more expensive GPU, almost no gain.

**Answer.** PyTorch's default for float32 matmuls is `"highest"`, which computes in true float32 on the ordinary lanes: on this laptop that gave 4.66 TFLOP/s while the same matmul in float16 gave 24.74. Try `torch.set_float32_matmul_precision("high")` (2.5x here) or run the forward pass in bfloat16 under autocast (Lesson 07), and check that the accuracy you need survives. **Check to run:** the precision table in `l02_precision.py` on the new GPU.
</details>

<details>
<summary><b>Checkpoint 2: The output projection of a language model is much slower per FLOP than the other layers. What do you check first?</b></summary>

**Scenario.** A profile shows the final linear layer, $[tokens \times d] \times [d \times V]$, running at a fraction of the layer's neighbours.

**Answer.** The vocabulary size. If $V$ is odd or not a multiple of 8 (50,257 here), the library may not use its fast tensor-core kernels; padding to 50,304 raised the measured rate from 8.46 to 22.95 TFLOP/s. The padded rows must be masked out or ignored in the loss, and they cost 47 extra columns of memory. **Check to run:** time the projection at $V$ and at $V$ rounded up to a multiple of 64.
</details>

<details>
<summary><b>Checkpoint 3: A cloud quote advertises "3,958 TFLOPS FP8" for an H100. What do you plan with?</b></summary>

**Scenario.** You are comparing two quotes and one cites the largest number on the page.

**Answer.** The H100 SXM page lists 3,958 for FP8 *with sparsity*. Dense FP8 is about 1,979 TFLOPS, and a model that is not pruned to the supported pattern cannot reach the sparse figure at all. Then ask what utilisation real jobs reach: in the worked example 40% was an assumption, and it is the assumption that dominates the answer after the factor of two is corrected. **Check to run:** the six questions (precision, unit, dense or sparse, part, accumulator, peak or achieved) written next to each number you copy into a plan.
</details>

---

## Key takeaways

- **What is the difference between a CUDA core and a tensor core?** A CUDA core does one scalar fused multiply-add (2 FLOPs) per clock; a tensor core does a small matrix multiply-accumulate on a tile per instruction, with narrow inputs and a wider accumulator.
- **Does a float32 matmul use tensor cores by default?** No: PyTorch's default `"highest"` ran at 4.66 TFLOP/s here, `"high"` (TF32) at 11.63, float16 at 24.74 and bfloat16 at 19.14.
- **How do you read a vendor TFLOPS figure?** Ask precision, unit, dense or sparse, part, accumulator, peak or achieved; the H100 page's 1,979 BF16 is with sparsity and the dense figure is about 989.5, so planning with it halves the estimated time (61.4 days against 122.8 in the worked example).
- **Why keep a wide accumulator?** Over 4,096 terms a float16 running sum was off by 0.28 on results near 54 while a float32 sum was off by 4.9e-05, though the float16 products themselves are exact in float32.
- **How much can a shape cost?** A vocabulary of 50,257 ran a float16 projection at 8.46 TFLOP/s against 22.95 for 50,304, 2.7x slower, and an odd K cost 2x to 2.5x.
- **Is peak the number on the box?** No: while the matmul ran, the laptop GPU was power-capped at about 1.9 GHz, so its measured 4.66 TFLOP/s was 68% of the 6.83 TFLOPS those lanes could do at that clock.
- **What does the `allow_fp16_reduced_precision_reduction` flag change?** With it on (the default), error on 16,384-term sums was 1.6x the rounding floor; with it off the error equalled the floor.

## Glossary: terms in one line

- **CUDA core**: an FP32 arithmetic lane that does one fused multiply-add per clock.
- **tensor core**: a unit that does a matrix multiply-accumulate on a small tile per instruction.
- **FMA**: fused multiply-add, $a \times b + c$ in one operation, counted as 2 FLOPs.
- **dense vs sparse peak**: the throughput on ordinary weights versus on weights pruned to a supported pattern; the sparse figure is twice the dense one.
- **accumulator**: the running sum of a matmul; tensor cores keep it wider than the inputs.
- **TF32**: a tensor-core format for float32 matmuls with 10 explicit mantissa bits.
- **tile quantization**: lost efficiency when a dimension is not a multiple of the tile a kernel works on.
- **power cap**: the driver lowering clocks because the GPU is at its power limit, which lowers real throughput below the peak.

---

## Further Reading & Sources

- [NVIDIA A100 Tensor Core GPU datasheet (Jun21)](https://www.nvidia.com/content/dam/en-zz/Solutions/Data-Center/a100/pdf/nvidia-a100-datasheet-us-nvidia-1758950-r4-web.pdf) (read 2026-12-24) - dense and with-sparsity TFLOPS for TF32, BF16, FP16 and INT8, memory capacities and bandwidth, the structural-sparsity description.
- [NVIDIA H100 Tensor Core GPU page](https://www.nvidia.com/en-us/data-center/h100/) (read 2026-12-24) - the H100 SXM and NVL tables, with the tensor-core rows footnoted "With sparsity".
- [NVIDIA H100 Tensor Core GPU Architecture white paper, v1.02 (mirror at Louisiana State University)](https://www.ece.lsu.edu/koppel/gp/refs/gtc22-whitepaper-hopper.pdf) (read 2026-12-24) - Table 3 (SM, core and tensor-core counts, A100 boost clock 1,410 MHz, "Not Finalized" H100 clocks) and the 2x per-SM matrix-math statement.
- [NVIDIA RTX PRO laptop GPU comparison](https://www.nvidia.com/en-eu/products/workstations/professional-laptops/compare.md) (read 2026-12-24) - RTX PRO 500 Blackwell: 1,792 CUDA cores, 9.2 TFLOPS FP32 at boost clock, 294 AI TOPS (FP4 with sparsity).
- [NVIDIA Deep Learning Performance: Matrix Multiplication Background](https://docs.nvidia.com/deeplearning/performance/dl-performance-matrix-multiplication/index.html) (read 2026-12-24) - alignment to multiples of 8 for FP16, tile and wave quantization, GEMM notation.
- [PyTorch: torch.set_float32_matmul_precision](https://docs.pytorch.org/docs/2.16/generated/torch.set_float32_matmul_precision.html) (read 2026-12-24) - the "highest", "high" and "medium" modes and their mantissa widths; the default.

---

## Next

Continue to **[03-memory-hierarchy-and-bandwidth](../03-memory-hierarchy-and-bandwidth/README.md)** to see why a tensor core that can do hundreds of operations per byte is usually waiting for data, and how to tell which limit a job hits.
