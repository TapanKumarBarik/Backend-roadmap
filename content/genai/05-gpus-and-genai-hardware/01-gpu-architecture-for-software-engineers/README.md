# GPU Architecture for Software Engineers

> **Difficulty**: Intermediate | **Estimated Time**: 60m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of GPU Execution:** A kernel launch is a very large loop whose iterations are independent. The hardware cuts the loop into **blocks**, hands each block to one **streaming multiprocessor (SM)**, and runs each block's threads in groups of 32 called **warps** that execute one instruction together. So: launch many more blocks than there are SMs, use block sizes that are multiples of 32, keep the threads of one warp on the same branch, and when you time GPU code, **synchronise before you read the clock**: the launch returns long before the work is done.

---

## 1. The question this lesson answers

[Lesson 00](../00-why-gpus-not-cpus/README.md) argued that a GPU wins by running a huge number of independent operations at once. This lesson opens the box far enough to see *how*, using the vocabulary that appears in CUDA documentation, profiler output and library source: streaming multiprocessors, threads, warps, blocks, grids, occupancy and kernel launches. The question is: **when I write or call a GPU kernel, what does the hardware actually do with it, and what makes it slow?**

After this lesson you will be able to:

- map a launch (`grid` and `block` sizes) onto the hardware and work out which thread owns which element;
- explain SIMT execution and put a number on what warp divergence costs;
- compute an SM's occupancy from a kernel's resource use, and name the limiting resource;
- explain why too few blocks, odd-sized blocks, or many tiny kernels waste a GPU, and show the launch cost on a real GPU;
- time GPU code correctly, and find the line that caused an asynchronous error.

The same few ideas explain why matrix-multiply libraries work on tiles, why FlashAttention (a later lesson) fuses operations into one kernel, and why a model that "should" be fast sometimes is not. Left for later lessons: tensor cores (Lesson 02) and the memory hierarchy (Lesson 03).

**What was measured.** As in Lesson 00, programs that print timings were run on one laptop (Intel Core Ultra 7 255H, 32 GiB, **NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU**, 6 GB, driver 621.47, PyTorch 2.14.1 with CUDA 13.0, Windows), which was shared with other jobs (CPU 80 to 90% busy in each run). The simulations in Sections 4 are standard-library Python and model the execution rules, so their numbers are exact for the rules they state, not measurements of a chip. Hardware limits come from the CUDA Programming Guide v13.5 and from what the driver reports for this card; both are named where used.

---

## 2. Visual Mental Models: Grid, Block, Warp, SM

A **kernel** is a function that runs on the GPU. **Launching** it starts many threads executing that function at once, organised as a **grid** of **thread blocks**. The CUDA guide states the rule that makes the whole design scale: "Different thread blocks within the grid are scheduled among the available SMs and may be executed in any order", with "no guarantee of scheduling between thread blocks". A block therefore cannot rely on another block's results, and in exchange the same program runs unchanged on a 14-SM laptop GPU or a 132-SM datacenter GPU.

```mermaid
flowchart TD
    H["Host CPU: kernel(grid, block)"] --> G["Grid: all the blocks of one launch, any order"]
    G --> S["Block scheduler: gives a block to an SM when it has room"]
    S --> SM["Each SM runs its resident blocks until they finish"]
```

Inside an SM, a block's threads are cut into **warps** of 32 consecutive threads. The guide says "threads are organized into groups of 32 threads called warps"; the SM issues one instruction for a whole warp, so the 32 lanes work in lockstep (the model is called SIMT, single instruction multiple threads). The SM has a register file, a block of shared memory that doubles as an L1 cache, and warp schedulers that switch between whichever resident warps are ready. That switching is how the GPU hides memory latency: while one warp waits for data, another computes.

```mermaid
flowchart TD
    B["Resident blocks on one SM"] --> W["Warps: 32 threads each, issued together"]
    W --> U["Math lanes + registers + shared memory / L1 of that SM"]
```

Each thread finds its own piece of work from built-in variables. The standard one-dimensional idiom in CUDA C++ computes `workIndex = threadIdx.x + blockDim.x * blockIdx.x` and guards it with `if (workIndex < n)`, launching `ceil(n / threads)` blocks. Think of it as a parallel loop: the grid is the loop, each thread is one iteration, and a block is a chunk of iterations that must stay together because they share an SM.

### What divergence costs

In a warp every lane executes the same instruction. If lanes disagree at an `if`, the hardware runs one side with the other lanes masked off, then the other side. The guide's wording: threads that do not follow the branch "will be masked off" while the others execute.

```text
if (x % 2 == 0) { path A } else { path B }        lanes:  0 1 2 3 4 5 6 7 ... 31

cycles  0-9   issue path A     active lanes:  # . # . # . # . ... .
cycles 10-19  issue path B     active lanes:  . # . # . # . # ... #

# = lane doing useful work     . = lane masked off (idle, still occupying its slot)

This warp: 20 cycles, 50% of lane-cycles useful.
If all 32 lanes had agreed on one path: 10 cycles, 100% useful.
```

### What limits how many blocks an SM holds

An SM keeps several blocks resident at once, up to four limits, and the smallest limit wins:

```mermaid
flowchart LR
    K["One kernel launch: threads per block, registers per thread, shared memory per block"] --> L["Four per-SM ceilings: warps, block slots, registers, shared memory"]
    L --> R["Resident blocks per SM = the smallest of the four"]
```

**Occupancy** is "the ratio of the number of active warps to the maximum number of active warps supported by the SM", in the guide's definition. Resident blocks also arrive in **waves**: if a launch has 12 blocks and the GPU can hold 8 at a time, the first wave runs 8 and the second runs 4, with a third of the machine idle during it. This is the "tail effect". NVIDIA's performance guide says one typically wants "the number of thread blocks to be several times higher than the number of SMs" to minimise it.

```text
time ------------------------------------------------------>
SM0  |#### block 0 ####|#### block 8  ####|
SM1  |#### block 1 ####|#### block 9  ####|
SM2  |#### block 2 ####|#### block 10 ####|
SM3  |#### block 3 ####|#### block 11 ####|
SM4  |#### block 4 ####|..... idle .......|
SM5  |#### block 5 ####|..... idle .......|
SM6  |#### block 6 ####|..... idle .......|
SM7  |#### block 7 ####|..... idle .......|
            wave 1               wave 2
     (8 of 8 SMs busy)    (4 of 8 SMs busy)
```

### The hardware, side by side

| Per-SM or per-chip fact | This laptop (CC 12.0) | H100 SXM5 (CC 9.0) | Source |
| :--- | :--- | :--- | :--- |
| SMs on the chip | 14 | 132 | driver probe (Lesson 00); Hopper white paper v1.02 |
| FP32 lanes ("CUDA cores") per SM | 128 (14 x 128 = 1,792) | 128 (132 x 128 = 16,896) | NVIDIA laptop table; white paper |
| Max resident threads per SM | 1,536 (48 warps) | 2,048 (64 warps) | driver probe; CUDA guide, compute-capability table |
| 32-bit registers per SM | 65,536 (256 KiB) | 65,536 (256 KB register file) | driver probe; white paper |
| Max shared memory per SM | 100 KiB | up to 228 KB | driver probe; white paper |
| Max resident blocks per SM | 24 | 32 | CUDA guide, compute-capability table |
| L2 cache | 24 MiB | 50 MB | driver probe; white paper |

The shape is the same and the scale is not: this GPU is a 14-SM machine, an H100 is a 132-SM machine. A launch that keeps the laptop busy for a millisecond is a rounding error on the H100, and a launch tuned for 132 SMs is badly quantised on 14.

---

## 3. Worked Example: Choosing a Block Size for a Million-Element Add

> [!NOTE]
> **A constructed planning exercise, not a real incident.** The kernel (a vector add, one element per thread, 32 registers per thread, no shared memory) is an assumption chosen to be typical of a simple elementwise kernel. The limits are this laptop's. The program below prints the table.

**Setup.** You must add two arrays of 1,000,000 floats on this GPU and have to pick `threads_per_block`. Each choice fixes: how many blocks the grid has (ceiling division), how many lanes sit idle in each block's last warp, how many blocks fit on an SM, the resulting occupancy, and the number of waves.

**Work through one case by hand.** 256 threads per block is 8 warps. The warp limit is 48 / 8 = 6 blocks per SM; registers allow 65,536 / (32 x 256) = 8; the block-slot limit is 24. The smallest is **6 blocks per SM**, which is 48 warps, **100% occupancy**. The grid needs $\lceil 1{,}000{,}000 / 256 \rceil = 3{,}907$ blocks. With 14 SMs the machine holds $14 \times 6 = 84$ blocks at once, so there are $\lceil 3{,}907 / 84 \rceil = 47$ waves, and the last one is almost full (99.0% of all slots used over the whole launch).

**The program** (standard library only, so it also has a Run button) tries five block sizes and, at the end, a register-hungry version:

```python
from math import ceil

# This laptop's per-SM limits: threads, registers and shared memory as the driver reported them (lesson 00's probe);
# the hardware hands out whole warps (32 threads), so a 100-thread block takes 4 warps' worth of slots and registers.
# 24 resident blocks per SM is the compute-capability-12.x entry of the CUDA guide's table.
SMS, MAX_THREADS, MAX_BLOCKS, REGS, SMEM = 14, 1536, 24, 65536, 100 * 1024
N = 1_000_000                                     # elements of a vector add, y = a + b
REGS_PER_THREAD, SMEM_PER_BLOCK = 32, 0           # assumptions for a simple elementwise kernel

print(f"vector add of {N:,} elements on {SMS} SMs, {REGS_PER_THREAD} registers per thread, no shared memory")
print(f"{'threads/block':>13}{'blocks':>8}{'idle lanes':>12}{'blocks/SM':>11}{'occupancy':>11}{'waves':>7}{'slots used':>12}")
for tpb in (100, 128, 256, 512, 1024):
    blocks = ceil(N / tpb)
    idle = ceil(tpb / 32) * 32 - tpb                          # idle lanes in each block's last warp
    caps = [(MAX_THREADS // 32) // ceil(tpb / 32), MAX_BLOCKS, REGS // (REGS_PER_THREAD * ceil(tpb / 32) * 32)]
    per_sm = min(caps)
    occ = per_sm * ceil(tpb / 32) / (MAX_THREADS // 32)
    slots = SMS * per_sm
    waves = ceil(blocks / slots)
    print(f"{tpb:>13}{blocks:>8,}{idle:>12}{per_sm:>11}{occ:>11.1%}{waves:>7,}{blocks / (waves * slots):>12.1%}")

print("\nThe same kernel with 96 registers per thread (a register-hungry version):")
for tpb in (128, 256):
    per_sm = min((MAX_THREADS // 32) // ceil(tpb / 32), MAX_BLOCKS, REGS // (96 * tpb))
    print(f"  {tpb} threads/block -> {per_sm} blocks/SM, occupancy {per_sm * ceil(tpb / 32) / (MAX_THREADS // 32):.1%}")
```

**Output:**

```text
vector add of 1,000,000 elements on 14 SMs, 32 registers per thread, no shared memory
threads/block  blocks  idle lanes  blocks/SM  occupancy  waves  slots used
          100  10,000          28         12     100.0%     60       99.2%
          128   7,813           0         12     100.0%     47       98.9%
          256   3,907           0          6     100.0%     47       99.0%
          512   1,954           0          3     100.0%     47       99.0%
         1024     977           0          1      66.7%     70       99.7%

The same kernel with 96 registers per thread (a register-hungry version):
  128 threads/block -> 5 blocks/SM, occupancy 41.7%
  256 threads/block -> 2 blocks/SM, occupancy 33.3%
```

**What it shows for the other choices:**

- **100 threads per block looks natural and is wasteful in the part that is not occupancy.** The SM hands out whole warps, so a 100-thread block takes 4 warps of slots and leaves 28 lanes of the last warp idle: 28 of 128 lane-slots, 22% of the lanes, for the whole kernel. Occupancy reads 100% because occupancy counts warps, not live threads, which is a good reason not to treat it as an efficiency score.
- **128, 256 and 512 are equivalent here.** Each reaches 100% occupancy and about 99% slot use over 47 waves; with a million elements and 14 SMs nothing is quantised badly.
- **1,024 threads per block is worse** (66.7% occupancy), because one block of 32 warps leaves no room for a second: 48 - 32 = 16 free warps, not enough for another block.
- **The register-hungry version loses half the occupancy.** At 96 registers per thread the same 256-thread block fits only 2 blocks per SM (33.3% occupancy): registers, not threads, are now the limit. Whether that matters depends on whether the kernel's speed depends on hiding latency with more resident warps. A profiler answers that, the arithmetic only tells you where to look.

---

## 4. Runnable Python Examples

All three programs use only the standard library, so the Run button runs them in your browser. They simulate the execution rules (they do not touch a GPU), and the outputs shown were produced by running them locally. Cycle counts are made-up units that make the effect visible.

### Program 1: Warp Divergence, Grouping and the Rare-Branch Formula

A warp runs both sides of a branch. The simulator checks its masked-lockstep result against 32 independent scalar computations, then scales to 4,096 warps with a rare expensive branch and compares the data in random order with the same data grouped by branch.

```python
import random

WARP = 32

def run_warp(xs, pred, then_fn, else_fn, then_cost=10, else_cost=10):
    """One warp in lockstep: if ANY lane wants a path, the whole warp spends that path's cycles."""
    mask = [pred(x) for x in xs]
    out = [0] * len(xs)
    cycles = busy = 0
    for take_then, fn, cost in ((True, then_fn, then_cost), (False, else_fn, else_cost)):
        active = [m == take_then for m in mask]
        if any(active):
            for i, on in enumerate(active):
                if on:                        # only the active lanes write; the rest are masked off
                    out[i] = fn(xs[i])
            cycles += cost
            busy += cost * sum(active)
    return out, cycles, busy / (cycles * len(xs))

pred, then_fn, else_fn = (lambda v: v % 2 == 0), (lambda v: v * 3), (lambda v: v + 100)
lanes = list(range(WARP))
cases = {"all lanes agree (all even)": [2 * i for i in lanes],
         "even/odd split (16 vs 16)": lanes,
         "one lane disagrees (31 vs 1)": [1 if i == 5 else 2 * i for i in lanes]}
print(f"{'case':<30}{'cycles':>7}{'lane utilization':>19}")
for name, xs in cases.items():
    out, cycles, util = run_warp(xs, pred, then_fn, else_fn)
    assert out == [then_fn(v) if pred(v) else else_fn(v) for v in xs]     # same answer as 32 independent scalar threads
    print(f"{name:<30}{cycles:>7}{util:>19.1%}")

# Scale up: 4096 warps; 2% of elements need an expensive path (40 cycles), the rest a cheap one (5 cycles).
THEN_COST, ELSE_COST = 40, 5
def kernel_cycles(takes_then):                 # element i runs on lane i % 32 of warp i // 32
    total = issuing = 0
    for w in range(0, len(takes_then), WARP):
        group = takes_then[w:w + WARP]
        a, b = any(group), not all(group)
        total += a * THEN_COST + b * ELSE_COST
        issuing += a
    return total, issuing / (len(takes_then) // WARP)

rng = random.Random(0)
data = [rng.random() < 0.02 for _ in range(WARP * 4096)]
for label, d in (("random order", data), ("grouped by branch", sorted(data, reverse=True))):
    cycles, frac = kernel_cycles(d)
    print(f"{label:<18} warps issuing the expensive path: {frac:5.1%}   total warp-cycles: {cycles:,}")

print("\nP(at least 1 of 32 lanes takes a path that each lane takes with probability p) = 1 - (1 - p)^32")
for p in (0.01, 0.02, 0.10):
    sim = sum(any(rng.random() < p for _ in range(WARP)) for _ in range(20000)) / 20000
    print(f"  p={p:.2f}: formula {1 - (1 - p) ** WARP:6.1%}   simulated {sim:6.1%}")
```

**Output:**

```text
case                           cycles   lane utilization
all lanes agree (all even)         10             100.0%
even/odd split (16 vs 16)          20              50.0%
one lane disagrees (31 vs 1)       20              50.0%
random order       warps issuing the expensive path: 47.1%   total warp-cycles: 97,640
grouped by branch  warps issuing the expensive path:  2.0%   total warp-cycles: 23,355

P(at least 1 of 32 lanes takes a path that each lane takes with probability p) = 1 - (1 - p)^32
  p=0.01: formula  27.5%   simulated  27.6%
  p=0.02: formula  47.6%   simulated  47.6%
  p=0.10: formula  96.6%   simulated  96.7%
```

One odd lane out of 32 costs as much as sixteen: both rows with a disagreement take 20 cycles. The `assert` passes in every case, so masking changes the *time*, never the *answer*. Only 2% of elements want the expensive path, yet 47.1% of warps must issue it, because a warp issues a path if *any* lane wants it: $1 - (1 - p)^{32}$, which the last block checks against simulation (47.6% against 47.6%). Grouping the same data by branch cuts the total from 97,640 to 23,355 warp-cycles. Divergence is only a problem *within* a warp; different warps may take different branches for free.

### Program 2: `kernel<<<grid, block>>>` as a Loop

The simulator launches a vector add with the CUDA idiom, shows that block order does not matter, shows what an off-by-one grid does, and counts idle lanes.

```python
import random

def launch(kernel, grid_dim, block_dim, *args, block_order=None):
    """Simulate kernel<<<grid_dim, block_dim>>>(*args). A real GPU gives no promise about the order of blocks."""
    for block_idx in (range(grid_dim) if block_order is None else block_order):
        for thread_idx in range(block_dim):
            kernel(thread_idx, block_idx, block_dim, *args)

def vec_add(threadIdx, blockIdx, blockDim, A, B, C, n, touched):
    i = threadIdx + blockDim * blockIdx        # the CUDA guide's `workIndex`
    if i < n:                                  # bounds check: surplus threads do nothing
        C[i] = A[i] + B[i]
        touched[i] += 1

rng = random.Random(0)
n, threads = 1000, 256
A = [rng.uniform(-1, 1) for _ in range(n)]
B = [rng.uniform(-1, 1) for _ in range(n)]
want = [a + b for a, b in zip(A, B)]
blocks = (n + threads - 1) // threads          # ceiling division, as in the CUDA guide
print(f"{n} elements, {threads} threads/block -> {blocks} blocks, {blocks * threads - n} surplus threads")

def run(grid, order=None):
    C, touched = [0.0] * n, [0] * n
    launch(vec_add, grid, threads, A, B, C, n, touched, block_order=order)
    return C, touched

C, touched = run(blocks)
print("in-order blocks :", "correct" if C == want else "WRONG", "| every element touched once:", all(t == 1 for t in touched))
order = list(range(blocks)); rng.shuffle(order)
C, _ = run(blocks, order)
print(f"blocks as {order}:", "correct" if C == want else "WRONG")
_, touched = run(blocks - 1)                   # the classic off-by-one in the grid size
missing = [i for i, t in enumerate(touched) if t == 0]
print(f"grid of {blocks - 1} blocks: {len(missing)} elements never computed, first at index {missing[0]}")

for tpb in (100, 128):                         # block sizes that are / are not multiples of 32
    warps = -(-tpb // 32)
    print(f"{tpb} threads/block -> {warps} warps, {warps * 32 - tpb} idle lanes in the last warp")
```

**Output:**

```text
1000 elements, 256 threads/block -> 4 blocks, 24 surplus threads
in-order blocks : correct | every element touched once: True
blocks as [2, 0, 3, 1]: correct
grid of 3 blocks: 232 elements never computed, first at index 768
100 threads/block -> 4 warps, 28 idle lanes in the last warp
128 threads/block -> 4 warps, 0 idle lanes in the last warp
```

A too-small grid fails *silently* on a real GPU as well: nothing raises an error, the tail of the output just never gets written (here 232 elements, starting at index 768). The shuffled block order `[2, 0, 3, 1]` gives the same answer, which is the guide's no-ordering rule in action.

### Program 3: The Occupancy and Wave Calculator

The limits for the first device are those of the CUDA guide's own worked examples (v13.5), so the first three lines reproduce the guide. The rest applies the same function to an H100 (compute capability 9.0) and to this laptop (12.0). The calculator is simplified: it ignores the hardware's register and shared-memory allocation granularity.

```python
from math import ceil

# Per-SM limits. The first is the device in the CUDA Programming Guide's own worked examples (v13.5);
# H100 is compute capability 9.0 and this laptop is 12.0 (limits from the guide's compute-capability table;
# threads, registers and shared memory for this laptop are also what the driver reported in lesson 00's probe).
DEVICES = {
    "guide example device": dict(sms=132, max_threads=2048, max_blocks=32, regs=65536, smem=233472),
    "H100 SXM5 (CC 9.0)":   dict(sms=132, max_threads=2048, max_blocks=32, regs=65536, smem=228 * 1024),
    "this laptop (CC 12.0)": dict(sms=14,  max_threads=1536, max_blocks=24, regs=65536, smem=100 * 1024),
}

def occupancy(dev, threads_per_block, regs_per_thread, smem_per_block):
    """Blocks that fit on one SM, the fraction of warp slots they fill, and the limiting resource.
    Simplified: ignores the hardware's register and shared-memory allocation granularity."""
    warps_per_block = ceil(threads_per_block / 32)             # the hardware hands out whole warps
    caps = {"threads": (dev["max_threads"] // 32) // warps_per_block,
            "block slots": dev["max_blocks"],
            "registers": dev["regs"] // (regs_per_thread * warps_per_block * 32),
            "shared memory": dev["smem"] // smem_per_block if smem_per_block else 10**9}
    limiter = min(caps, key=caps.get)
    blocks = caps[limiter]
    warps = blocks * warps_per_block
    return blocks, warps / (dev["max_threads"] // 32), limiter

g = DEVICES["guide example device"]
print("Checks against the CUDA guide's worked examples:")
for tpb, regs, smem, expect in [(768, 32, 0, "2 blocks, 75%"), (32, 32, 0, "32 blocks, 50%"), (256, 32, 100 * 1024, "2 blocks")]:
    b, occ, why = occupancy(g, tpb, regs, smem)
    print(f"  {tpb:>3} threads/block, {smem // 1024:>3} KB smem -> {b:>2} blocks/SM, occupancy {occ:4.0%}, limited by {why:<13} (guide: {expect})")

print("\n256 threads/block, rising register use, on each device:")
print(f"  {'regs/thread':>11} | " + " | ".join(f"{name:<28}" for name in DEVICES))
for regs in (32, 64, 96, 128, 255):
    cells = []
    for dev in DEVICES.values():
        b, occ, why = occupancy(dev, 256, regs, 0)
        cells.append(f"{b} blk, {occ:6.1%}, {why:<9}")
    print(f"  {regs:>11} | " + " | ".join(f"{c:<28}" for c in cells))

def waves(num_blocks, num_sms, blocks_per_sm):
    slots = num_sms * blocks_per_sm
    w = ceil(num_blocks / slots)
    return w, num_blocks / (w * slots)

print("\nWaves on this laptop (14 SMs) for a kernel that fits 6 blocks per SM (84 slots at once):")
for nb in (84, 85, 168, 169, 1000, 100_000):
    w, u = waves(nb, 14, 6)
    print(f"  {nb:>7} blocks: {w:>5} wave(s), {u:6.1%} of slots used")
print("\nThe same launch sizes on 132 SMs at 6 blocks per SM (792 slots):")
for nb in (792, 793, 1000, 100_000):
    w, u = waves(nb, 132, 6)
    print(f"  {nb:>7} blocks: {w:>5} wave(s), {u:6.1%} of slots used")
```

**Output:**

```text
Checks against the CUDA guide's worked examples:
  768 threads/block,   0 KB smem ->  2 blocks/SM, occupancy  75%, limited by threads       (guide: 2 blocks, 75%)
   32 threads/block,   0 KB smem -> 32 blocks/SM, occupancy  50%, limited by block slots   (guide: 32 blocks, 50%)
  256 threads/block, 100 KB smem ->  2 blocks/SM, occupancy  25%, limited by shared memory (guide: 2 blocks)

256 threads/block, rising register use, on each device:
  regs/thread | guide example device         | H100 SXM5 (CC 9.0)           | this laptop (CC 12.0)       
           32 | 8 blk, 100.0%, threads       | 8 blk, 100.0%, threads       | 6 blk, 100.0%, threads      
           64 | 4 blk,  50.0%, registers     | 4 blk,  50.0%, registers     | 4 blk,  66.7%, registers    
           96 | 2 blk,  25.0%, registers     | 2 blk,  25.0%, registers     | 2 blk,  33.3%, registers    
          128 | 2 blk,  25.0%, registers     | 2 blk,  25.0%, registers     | 2 blk,  33.3%, registers    
          255 | 1 blk,  12.5%, registers     | 1 blk,  12.5%, registers     | 1 blk,  16.7%, registers    

Waves on this laptop (14 SMs) for a kernel that fits 6 blocks per SM (84 slots at once):
       84 blocks:     1 wave(s), 100.0% of slots used
       85 blocks:     2 wave(s),  50.6% of slots used
      168 blocks:     2 wave(s), 100.0% of slots used
      169 blocks:     3 wave(s),  67.1% of slots used
     1000 blocks:    12 wave(s),  99.2% of slots used
   100000 blocks:  1191 wave(s), 100.0% of slots used

The same launch sizes on 132 SMs at 6 blocks per SM (792 slots):
      792 blocks:     1 wave(s), 100.0% of slots used
      793 blocks:     2 wave(s),  50.1% of slots used
     1000 blocks:     2 wave(s),  63.1% of slots used
   100000 blocks:   127 wave(s),  99.4% of slots used
```

Read the register sweep. At 32 registers per thread, 256-thread blocks reach 100% on all three devices. At 64 registers they land on 50% on the first two devices and 66.7% on the laptop, because the laptop's SM holds 48 warps and 4 blocks use 32 of them. The wave rows are the tail effect in numbers: on this laptop, 84 blocks fill one wave exactly and 85 blocks take two waves with the second at 50.6% utilisation; by 1,000 blocks the quantisation is below 1%. On 132 SMs the same *launch sizes* are the wrong ones, which is why kernels are launched with far more blocks than any one GPU has slots.

---

## 5. Practical CLI Workflows: Measure the Launch Machinery

### Read the limits from the device

Lesson 00 printed what PyTorch reports for this card, which is where the laptop column above came from. Re-read it with this lesson's eyes:

```bash
python -c "import torch; p=torch.cuda.get_device_properties(0); print(p.name, '| SMs:', p.multi_processor_count, '| CC:', f'{p.major}.{p.minor}', '| max threads/SM:', p.max_threads_per_multi_processor, '| regs/SM:', p.regs_per_multiprocessor, '| smem/SM:', p.shared_memory_per_multiprocessor // 1024, 'KiB')"
```

```text
NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU | SMs: 14 | CC: 12.0 | max threads/SM: 1536 | regs/SM: 65536 | smem/SM: 100 KiB
```

PyTorch exposes the thread, register and shared-memory limits but not the per-SM block-slot limit; that one comes from the guide's table.

### Time GPU code correctly, and measure the launch cost

This program (needs `torch` with CUDA) times a 4096 x 4096 float32 matmul three ways, measures what one tiny operation costs and where that cost turns into bandwidth, and compares 200 tiny kernels launched eagerly with the same chain replayed as one **CUDA graph**.

```python
import time, torch
from common import load_report, warm_up_gpu

print(f"torch {torch.__version__} | {load_report()}")
warm_up_gpu()
x = torch.randn(4096, 4096, device="cuda")
x @ x; torch.cuda.synchronize()

# 1. The same matmul timed three ways
t0 = time.perf_counter(); y = x @ x; t_launch = time.perf_counter() - t0
torch.cuda.synchronize(); t_wall = time.perf_counter() - t0
s, e = torch.cuda.Event(enable_timing=True), torch.cuda.Event(enable_timing=True)
s.record(); y = x @ x; e.record(); torch.cuda.synchronize()
print(f"\n4096 x 4096 float32 matmul, three clocks:")
print(f"  perf_counter, no synchronize : {t_launch * 1e3:8.3f} ms   (the launch returned; the kernel was only queued)")
print(f"  perf_counter, then synchronize: {t_wall * 1e3:8.3f} ms")
print(f"  CUDA events                   : {s.elapsed_time(e):8.3f} ms")

# 2. What one tiny operation costs, and where the cost turns into bandwidth
def per_call_us(f, reps=2000):
    f(); torch.cuda.synchronize()
    t0 = time.perf_counter()
    for _ in range(reps):
        f()
    torch.cuda.synchronize()
    return (time.perf_counter() - t0) / reps * 1e6

print("\ny = x + 1 on a float32 tensor of n elements (time per call, synchronized once after 2000 calls):")
print(f"{'n':>12}{'bytes moved':>14}{'us per call':>13}{'GB/s':>9}")
for n in (1, 1_000, 100_000, 1_000_000, 10_000_000, 100_000_000):
    t = torch.zeros(n, device="cuda")
    reps = 2000 if n <= 1_000_000 else 100
    us = per_call_us(lambda: t + 1, reps)
    print(f"{n:12,}{8 * n:14,}{us:13.1f}{8 * n / (us * 1e-6) / 1e9:9.1f}")
    del t

# 3. Many tiny kernels: eager launches against one CUDA graph replay
v = torch.zeros(1000, device="cuda")
def chain():
    h = v
    for _ in range(100):
        h = h * 1.0001 + 0.001
    return h
chain(); torch.cuda.synchronize()
eager_us = per_call_us(chain, 200)
g = torch.cuda.CUDAGraph()
with torch.cuda.graph(g):
    out = chain()
g.replay(); torch.cuda.synchronize()
graph_us = per_call_us(g.replay, 200)
print(f"\n100 dependent tiny operations (200 kernels) on 1,000 numbers:")
print(f"  eager, one launch per kernel : {eager_us:8.1f} us")
print(f"  one CUDA graph replay        : {graph_us:8.1f} us   ({eager_us / graph_us:.1f}x faster)")
```

```text
torch 2.14.1+cu130 | background load before the run: CPU 89% busy, GPU 0% busy with 190 MiB of VRAM already in use

4096 x 4096 float32 matmul, three clocks:
  perf_counter, no synchronize :    0.333 ms   (the launch returned; the kernel was only queued)
  perf_counter, then synchronize:   40.375 ms
  CUDA events                   :   45.969 ms

y = x + 1 on a float32 tensor of n elements (time per call, synchronized once after 2000 calls):
           n   bytes moved  us per call     GB/s
           1             8         11.1      0.0
       1,000         8,000         11.2      0.7
     100,000       800,000         11.0     72.8
   1,000,000     8,000,000         15.1    530.0
  10,000,000    80,000,000        324.6    246.4
 100,000,000   800,000,000       5580.5    143.4

100 dependent tiny operations (200 kernels) on 1,000 numbers:
  eager, one launch per kernel :   3842.0 us
  one CUDA graph replay        :    189.1 us   (20.3x faster)
```

What each block of the output says:

1. **The same matmul has three "times".** Without synchronising, `perf_counter` reports 0.333 ms: that is how long it took Python to *queue* the kernel. After a synchronise the same call took 40.375 ms, and CUDA events recorded on the GPU's own timeline gave 45.969 ms for another call. A 4096-cubed matmul is $137 \times 10^9$ operations, and 0.333 ms would be 412 TFLOP/s, about twenty times this GPU's best measured rate. PyTorch's documentation says it directly: "By default, GPU operations are asynchronous", and "time measurements without synchronizations are not accurate".
2. **Every launch has a floor.** An elementwise add on 1 element, 1,000 elements or 100,000 elements takes about 11 microseconds per call in this run (an earlier run on the same machine gave 17 to 21 microseconds): that is the cost of the launch, not of the work. The time per call only starts to grow once the arrays are big enough that moving the bytes takes longer than 11 microseconds.
3. **The bandwidth column has a hump.** At 1,000,000 elements (8 MB moved) the add ran at 530 GB/s, *above* the roughly 200 GB/s this GPU sustains from its main memory (Lesson 00). The 8 MB working set fits in the 24 MiB L2 cache, so it never left the chip. At 10,000,000 elements (80 MB) it fell to 246 GB/s and at 100,000,000 (800 MB) to 143 GB/s in this run, because the data now come from main memory (the 100,000,000-element row ran at 197 GB/s in an earlier run; the GPU was being shared). Lesson 03 uses this to measure the memory hierarchy.
4. **Many tiny kernels are launch-bound.** A chain of 100 multiply-add pairs on 1,000 numbers is 200 kernels of almost no work. Launched one by one they took 3,842 microseconds (19 microseconds each, about the floor). Captured once into a CUDA graph and replayed, the same chain took 189.1 microseconds, 20.3 times faster, under 1 microsecond per kernel. The CUDA guide explains why: the host driver does setup work "which must be paid for each kernel that is issued", which "can be a significant fraction of the overall end-to-end execution time" for short kernels, and a graph "can then be launched repeatedly with very little overhead".

**On waves, honestly.** The natural next measurement is to time a matmul for row counts just below and just above a tile boundary and look for a staircase. I tried this on this GPU (16-bit matmul of $[M \times 4096] \times [4096 \times 4096]$ for 17 values of $M$) and the shared, thermally throttled laptop produced times that were not monotonic (the 1,024-row product was slower than the 1,152-row one), so no staircase can be claimed from it. The wave arithmetic in Program 3 stands as a model of the rule, not as a measurement here.

### Find the line behind an asynchronous error

Because launches are queued, an error in a kernel surfaces at some *later* call. The two runs below are the same program: an out-of-range index on line 5, an innocent line after it, then a synchronise.

```python
import sys, torch
x = torch.arange(10, device="cuda")
idx = torch.tensor([3, 42], device="cuda")           # 42 is out of range for a 10-element tensor
print("before the bad line", flush=True)
y = x[idx]                                           # <- the broken line
print("after the bad line (queued, nothing has failed yet)", flush=True)
z = torch.ones(3, device="cuda") * 2                 # an innocent line
print("after an innocent line", flush=True)
torch.cuda.synchronize()                             # the first place the error can surface
print("never printed")
```

First as it is, then with the environment variable `CUDA_LAUNCH_BLOCKING=1` set, which makes every launch wait for completion (the long local path in the traceback has been shortened to the file name):

```bash
python l01_error.py
CUDA_LAUNCH_BLOCKING=1 python l01_error.py
```

```text
before the bad line
after the bad line (queued, nothing has failed yet)
C:\actions-runner\_work\pytorch\pytorch\aten\src\ATen\native\cuda\IndexKernel.cu:111: block: [0,0,0], thread: [1,0,0] Assertion `-sizes[i] <= index && index < sizes[i] && "index out of bounds"` failed.
Traceback (most recent call last):
  File "l01_error.py", line 7, in <module>
    z = torch.ones(3, device="cuda") * 2                 # an innocent line
        ~~~~~~~~~~^^^^^^^^^^^^^^^^^^
torch.AcceleratorError: CUDA error: device-side assert triggered
Search for `cudaErrorAssert' in https://docs.nvidia.com/cuda/cuda-runtime-api/group__CUDART__TYPES.html for more information.
CUDA kernel errors might be asynchronously reported at some other API call, so the stacktrace below might be incorrect.
For debugging consider passing CUDA_LAUNCH_BLOCKING=1
```

```text
before the bad line
C:\actions-runner\_work\pytorch\pytorch\aten\src\ATen\native\cuda\IndexKernel.cu:111: block: [0,0,0], thread: [1,0,0] Assertion `-sizes[i] <= index && index < sizes[i] && "index out of bounds"` failed.
Traceback (most recent call last):
  File "l01_error.py", line 5, in <module>
    y = x[idx]                                           # <- the broken line
        ~^^^^^
torch.AcceleratorError: CUDA error: device-side assert triggered
Search for `cudaErrorAssert' in https://docs.nvidia.com/cuda/cuda-runtime-api/group__CUDART__TYPES.html for more information.
```

Without blocking, the program printed "after the bad line", and the traceback pointed at **line 7**, the innocent `torch.ones(3, device="cuda") * 2`. The error text itself warns "the stacktrace below might be incorrect". With blocking, line 5 is named and the program stopped there. The device-side assertion line (`index out of bounds`, from `IndexKernel.cu`) is printed by the kernel itself in both runs and is the real clue. `CUDA_LAUNCH_BLOCKING=1` is a debugging tool: it serialises the whole program and is far slower.

---

## Going deeper: why the numbers are what they are

**An SM is a small, complete machine.** A Hopper SM, per the white paper (v1.02, read 2026-12-24), has 128 FP32 lanes, 4 tensor cores, a 256 KB register file and a 256 KB combined shared-memory/L1 array of which up to 228 KB can be shared memory. The laptop's SM, by the driver's numbers, has 65,536 registers (256 KiB) and 100 KiB of shared memory. The register file is large because the GPU's way of hiding latency is to keep tens of warps resident, each with its own registers: switching between them costs nothing, which is why occupancy matters, and also why a kernel that needs many registers per thread can leave an SM with too few warps to hide a memory stall.

**Occupancy is a means, not a score.** More resident warps help hide waiting, but a kernel that is limited by memory bandwidth will not go faster at 100% than at 50% once the memory system is saturated, and a kernel tuned to use more registers per thread (keeping more data in registers) can be faster at lower occupancy. The 100-thread example above shows a third trap: occupancy counts warps, and a warp with 28 idle lanes still counts as a warp.

**Lockstep is a performance model, not a promise.** Newer GPUs let threads in a warp make independent progress, so code must not rely on implicit warp lockstep for *correctness*; use explicit synchronisation primitives. The divergence *cost* described here still applies as the performance model.

**Launch overhead is why LLM serving uses graphs and fusion.** A decode step of a transformer is many small kernels (norms, rotary embeddings, residual adds, small matmuls at batch size 1). The measurement above, about 19 microseconds per eager launch against under 1 microsecond inside a graph, is the reason: when the kernels themselves last 5 to 20 microseconds, the launches *are* the time. Two cures follow from the numbers: fuse several operations into one kernel (fewer launches, fewer trips through memory) and capture a repeating sequence into a graph (cheaper launches).

**Why block sizes are multiples of 32, not "because the manual says so".** A block of 100 threads costs the hardware four warps. The 28 idle lanes are 21.9% of the 128 lane-slots the block occupies; a 128-thread block wastes none. The cost is proportional to how many blocks you have, so it is paid on every launch.

**What changes in the "tile" programming model.** The current CUDA guide also describes a programming model in which you write per-block code over tiles of data and the compiler maps it to threads, so you do not manage warps or divergence yourself. The per-thread SIMT model in this lesson is still what the hardware does underneath and what most kernel code and documentation use.

**What this lesson cannot tell you.** It simulates rather than measures the wave and divergence effects, because on a laptop GPU shared with other jobs the cleanest hardware measurement is the launch floor and the graph speed-up, and those are the numbers the lesson takes from the hardware. A kernel profiler (Nsight Compute) is the tool that reports occupancy, divergence and stall reasons for a real kernel.

---

## Hands-on lab: Reading Launch Limits and Pricing a Launch

**Goal.** By the end you will have computed an occupancy table for a kernel of your own, shown that timing without a synchronise is wrong by a factor of about a hundred, measured your GPU's launch floor and graph speed-up, and localised an asynchronous error.

**Setup.** Python with `torch` (CUDA build) for Steps 2 to 4; Step 1 is standard-library Python.

### Step 1: An occupancy table for your own kernel

Copy `l01_occupancy.py` from Section 4 and replace the `DEVICES` entries with your GPU's numbers from `torch.cuda.get_device_properties(0)` (threads and registers per SM, shared memory per SM) and the block-slot limit from the CUDA guide's compute-capability table for your architecture. Make up a kernel (say 40 registers per thread and 16 KiB of shared memory per block) and print blocks per SM, occupancy and limiter for block sizes 64, 128, 192, 256, 384 and 512.

### Step 2: Time it wrongly and rightly

Run the first part of `l01_timing.py` (the three clocks). Compute the TFLOP/s each clock implies for a $4096^3$ matmul ($2 \times 4096^3$ operations). In the pasted run the unsynchronised clock implied about 412 TFLOP/s and the synchronised one about 3.4 TFLOP/s; the card's best rate with this precision is about 5 TFLOP/s. Any rate above a datasheet's peak is evidence of a timing mistake.

### Step 3: Your launch floor

Run the second part (`y = x + 1` for growing sizes) and read off the time per call at the smallest sizes. That number (11 to 21 microseconds here) is the price of one launch on your machine. Find the size at which time per call starts to grow, and compute the size in bytes.

### Change one thing and predict

In Program 3's register sweep, the laptop column shows 64 registers per thread giving 4 blocks per SM and 66.7% occupancy for 256-thread blocks. **Before you run it**, predict what happens at 80 registers per thread, and at 40.

<details>
<summary>Answer</summary>

At 80 registers per thread, $65{,}536 / (80 \times 256) = 3.2$, so 3 blocks per SM, which is 24 warps of 48: 50.0%, limited by registers. At 40 registers, $65{,}536 / (40 \times 256) = 6.4$, so 6 blocks, which equals the warp limit of $48 / 8 = 6$: 100% occupancy, limited by threads. The curve is a staircase, because blocks are whole units, so a small change in register count can cost nothing (40 against 32) or a whole block (80 against 64's 4 blocks to 3). Running `occupancy(DEVICES["this laptop (CC 12.0)"], 256, 80, 0)` and `occupancy(..., 256, 40, 0)` confirms the two cases.
</details>

### Step 4: Localise an asynchronous error

Run `l01_error.py` with and without `CUDA_LAUNCH_BLOCKING=1`. Note which line each run blames, and which line printed last.

### Stretch

Using Program 3's functions, find the smallest number of blocks above which this laptop's slot utilisation never falls under 95% for a 6-blocks-per-SM kernel (84 slots). Then say, in two sentences, what that number tells you about how many independent chunks of work a launch on a 132-SM GPU should have. No solution is given.

### What you should have noticed

Almost every number on this page is a ratio of two small integers (warps per block into warps per SM, blocks into slots), and the interesting behaviour comes from the whole-number steps: a 100-thread block costing a full 128-lane block's slots, 85 blocks needing two waves where 84 need one, 64 registers fitting four blocks and 80 fitting three. And the fastest-looking timing number was the one that measured nothing.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: A kernel is launched with 100 threads per block for a 10,000-element vector. A colleague says 128 would be better. Who is right?</b></summary>

**Scenario.** 100 threads cover 10,000 elements in exactly 100 blocks, which looks clean.

**Answer.** The colleague. The hardware executes whole warps of 32, so a 100-thread block occupies 4 warps and leaves 28 lanes of the last warp idle for the entire kernel (Program 2 prints this). With 128 threads per block there are no idle lanes and the grid is $\lceil 10{,}000 / 128 \rceil = 79$ blocks, with a bounds check for the 112 surplus threads in the last block. **Check to run:** Program 2 with `n = 10_000` and `tpb` set to 100 and 128, and compare the idle-lane counts.
</details>

<details>
<summary><b>Checkpoint 2: After adding a few local variables to a kernel, a profiler reports occupancy falling from 100% to 50% with no change in launch size. What happened, and is it a problem?</b></summary>

**Scenario.** The compiler allocates more registers per thread when a kernel keeps more live values.

**Answer.** Register pressure rose (for example from 32 to 64 per thread), so fewer blocks fit: Program 3's sweep shows 8 blocks and 100% becoming 4 blocks and 50% on the guide's device. Whether it is a problem depends on whether the kernel needed those warps to hide latency; if it is limited by memory bandwidth it may already have enough. **Check to run:** read the kernel's register count in the profiler or compile output, then measure the kernel's *time* at both settings (for example by limiting registers at compile time) instead of trusting the occupancy number.
</details>

<details>
<summary><b>Checkpoint 3: A decode loop launches hundreds of small kernels per token. Latency is high although the GPU shows low utilisation. What do you try?</b></summary>

**Scenario.** Each kernel runs for a few microseconds, and the launches themselves are visible in the profiler as gaps between kernels.

**Answer.** The step is launch-bound: this lesson measured about 19 microseconds per eager launch against under 1 microsecond per kernel inside a CUDA graph, a factor of about 20 for the 200-kernel chain. Capture the repeating sequence into a graph (shapes must be static), and fuse neighbouring elementwise operations into single kernels. **Check to run:** time the step eagerly and as a graph replay, as `l01_timing.py` does, with a synchronise before every clock reading.
</details>

---

## Key takeaways

- **What is the relationship between a grid, a block, a warp and an SM?** A launch is a grid of blocks; each block runs on one SM; its threads execute in warps of 32 in lockstep; blocks run in any order, so they must not depend on each other.
- **What does warp divergence cost?** The warp runs each taken path in turn with the other lanes masked off, so a 31-to-1 split costs the same 20 cycles as a 16-to-16 split, and a branch taken by 2% of lanes is issued by 47.6% of warps ($1 - 0.98^{32}$).
- **How is occupancy computed?** Resident blocks per SM is the smallest of the warp limit, block-slot limit, register limit and shared-memory limit; this laptop's SM holds 48 warps, so 256-thread blocks reach 100% only up to 32 registers per thread.
- **Why are block sizes multiples of 32?** Blocks are rounded up to whole warps: a 100-thread block uses 128 lanes of slots and leaves 28 idle for the whole kernel.
- **What is the tail effect?** Blocks run in waves, so one block more than a full wave costs a whole extra wave: 85 blocks on this laptop's 84 slots use two waves with the second at 50.6%.
- **Why is un-synchronised GPU timing wrong?** Launches are asynchronous; the matmul "took" 0.333 ms until a synchronise showed 40.375 ms, and 0.333 ms would imply 412 TFLOP/s.
- **What does one launch cost, and what cures it?** About 11 to 21 microseconds on this machine; a CUDA graph cut 200 tiny kernels from 3,842 to 189.1 microseconds (20.3x), and fusing kernels removes launches altogether.
- **How do you find the line behind an asynchronous GPU error?** Rerun with `CUDA_LAUNCH_BLOCKING=1`: the error moved from the innocent line 7 to the broken line 5.

## Glossary: terms in one line

- **kernel**: a function that runs on the GPU, started by a launch.
- **thread block**: a group of up to 1,024 threads that runs on one SM and can share fast memory and synchronise.
- **grid**: all the blocks of one launch; blocks run in any order.
- **warp**: 32 consecutive threads that issue one instruction together.
- **SM (streaming multiprocessor)**: the GPU's unit of replication, with its own lanes, registers and shared memory; this laptop has 14.
- **occupancy**: resident warps divided by the SM's maximum number of warps.
- **wave / tail effect**: a launch's blocks run in rounds; a nearly empty last round wastes the machine.
- **warp divergence**: lanes of one warp taking different branches, so paths run one after the other with lanes masked off.
- **CUDA graph**: a recorded sequence of kernels that can be replayed with one cheap launch.

---

## Further Reading & Sources

- [CUDA Programming Guide, 1.2 Programming Model](https://docs.nvidia.com/cuda/cuda-programming-guide/01-introduction/programming-model.html) (v13.5, read 2026-12-24) - threads, blocks, grids, warps, "no guarantee of scheduling between thread blocks", masked-off lanes, the memory hierarchy.
- [CUDA Programming Guide, 2.3 Writing SIMT Kernels](https://docs.nvidia.com/cuda/cuda-programming-guide/02-basics/writing-cuda-kernels.html) (read 2026-12-24) - the definition of occupancy and the worked examples (768 threads, 32 threads, 100 KB of shared memory) that Program 3 reproduces.
- [CUDA Programming Guide, 5.1 Compute Capabilities](https://docs.nvidia.com/cuda/cuda-programming-guide/05-appendices/compute-capabilities.html) (read 2026-12-24) - per-SM limits on threads, warps, blocks, registers and shared memory by compute capability.
- [CUDA Programming Guide, 4.2 CUDA Graphs](https://docs.nvidia.com/cuda/cuda-programming-guide/04-special-topics/cuda-graphs.html) (read 2026-12-24) - per-launch overhead and graph replay.
- [NVIDIA Deep Learning Performance: GPU Performance Background](https://docs.nvidia.com/deeplearning/performance/dl-performance-gpu-background/index.html) (read 2026-12-24) - tail effect and "several times more thread blocks than SMs".
- [PyTorch notes: CUDA semantics](https://docs.pytorch.org/docs/2.16/notes/cuda.html) (read 2026-12-24) - asynchronous GPU operations and why timing needs synchronisation.
- [NVIDIA H100 Tensor Core GPU Architecture white paper, v1.02 (mirror at Louisiana State University)](https://www.ece.lsu.edu/koppel/gp/refs/gtc22-whitepaper-hopper.pdf) (read 2026-12-24) - 132 SMs, 128 FP32 cores and 4 tensor cores per SM, 256 KB register file, shared memory up to 228 KB, 50 MB L2.

---

## Next

Continue to **[02-cuda-cores-vs-tensor-cores](../02-cuda-cores-vs-tensor-cores/README.md)** to see the two kinds of math units inside each SM and why a transformer's speed is mostly the speed of the second kind.
