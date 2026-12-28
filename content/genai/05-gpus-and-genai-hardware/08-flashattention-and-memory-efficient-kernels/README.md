# Module 08: FlashAttention and Memory-Efficient Kernels

> **Difficulty**: Advanced | **Estimated Time**: 55m | **Hands-On**: Mandatory

> [!TIP]
> **Where did the square go?**
> FlashAttention computes the same dense attention function up to floating-point rounding. It works on small tiles so the GPU can use scores and probabilities without writing the full matrices to high-bandwidth memory (HBM). The benefit depends on the shape, hardware and workload.

---

## Video workshop

**Checkout is slow. Which past incident should you investigate first?** The video gives four records one feature each. The database has 2, the queue 5, payments 8 and deployment 4. Their attention weights are proportional to 1, 2, 4 and 1. A colleague processes the records in pairs and gets 5.6. You get 6. Which calculation should ship?

If softmax is new, start with [scaled dot-product attention](../../02-transformer-architecture/06-scaled-dot-product-attention/README.md). The four scores here already include scaling. The later Python programs use separate inputs.

| Pause at | Try it in the workshop above | Check your reasoning |
| --- | --- | --- |
| 09:38 | In **Full row**, raise the deployment score to 4. | Deployment now gets more weight than payments. Its feature pulls the result down toward 4. |
| 11:29 | In **Local trap**, give the first pair three tickets. | The gap closes. Each group contributes in proportion to its total unnormalized weight. |
| 17:04 | In **Online merge**, disable rescaling with width 2. Then try width 4. | A single tile hides the bug. The second tile raises the maximum when width is 2. |
| 20:55 | Step through **Tile order** with the causal mask. | One tile is entirely in the future. Each diagonal tile still has one forbidden pair. |
| 29:02 | Compare payments and the database in **Gradients**. | One score pulls the answer up and the other pulls it down. Compare the signs with the values relative to 6. |
| 31:12 | Switch **The race** between work, traffic and time. | Check the three measurements in [Figure 2](https://arxiv.org/pdf/2205.14135#page=6) before predicting the winner. |

<details>
<summary>Why do two correct averages give 5.6?</summary>

The first pair gives (2 + 10) / 3 = 4. The second gives (32 + 4) / 5 = 7.2. Averaging those outputs equally gives 5.6. Restore their masses and the answer becomes (3 × 4 + 5 × 7.2) / 8 = 6. For a stable implementation, first express both masses relative to the same maximum.

</details>

<details>
<summary>Interview challenge · A faster kernel barely changed our API latency. Why?</summary>

Try **Latency** with 40 ms of attention and 60 ms of other work. A fivefold kernel speedup reduces attention to 8 ms. The full request still takes 68 ms, a 1.47× speedup. Measure queueing, prefill and decoding separately. In **Decode**, switch to one query to see why the bottleneck can change.

</details>

Download the **Python code** above and run `python flashattention.py` with Python 3.9 or newer. It needs only the standard library. The **offline labs** include the illustrated guide, all 14 exercises, the transcript and captions. The video streams separately.

---

## 1. The question this lesson answers

Attention is two matrix multiplies and a softmax. Yet at long sequence lengths it is the part of a Transformer that runs out of GPU memory first, and it is slow even before it does. This module answers: **when does memory traffic dominate, what exactly does FlashAttention change, and how can you check on your own machine that it did?**

After this module you will be able to:

- Compute the size of the attention score matrix for a given model and context length from its `config.json`, and say when it will not fit.
- Explain, with the arithmetic-intensity number, when a step can be limited by memory bandwidth on a given GPU.
- Derive the online softmax update by hand and say why dropping its rescale term gives a wrong answer.
- Walk through the FlashAttention forward algorithm (tiles of K and V in the outer loop, tiles of Q in the inner loop), and count its reads and writes against the standard algorithm's.
- State what FlashAttention does *not* change (the result, the matmul FLOPs, the quadratic compute) and what it changes (extra memory, traffic to slow memory).
- Check which attention kernel a library call actually used on your machine, and what happens to a row with no allowed keys.

The two papers behind this module are read here with their tables and theorems named: Dao et al., *FlashAttention* (2022, [arXiv:2205.14135](https://arxiv.org/abs/2205.14135)) and Milakov and Gimelshein, *Online normalizer calculation for softmax* (2018, [arXiv:1805.02867](https://arxiv.org/abs/1805.02867)). Pure-Python programs use only the standard library, so the Run button works on them. PyTorch programs ran on this machine's GPU (an RTX PRO 500 Blackwell laptop GPU, 6,113 MiB, torch 2.14.1 for CUDA 13.0) on 2026-12-24 and are plain blocks.

---

## 2. Visual Mental Models

### Two memories, and which one the matrix lives in

A GPU has a small, very fast on-chip memory (SRAM: registers and shared memory) and a large, slower off-chip memory (HBM, the "VRAM" you buy). The FlashAttention paper's Figure 1 gives A100 numbers: SRAM about 19 TB/s with 20 MB in total, HBM about 1.5 TB/s with 40 GB. NVIDIA's A100 data sheet lists the 80 GB part's HBM bandwidth as 2,039 GB/s. Everything big (the weights, the key-value cache, the N x N matrix) lives in HBM. A computation is fast when it works on a block that fits in SRAM and slow when it keeps going back to HBM.

### Standard attention is three round trips through HBM

Each step reads its input from HBM and writes its output back, and the middle two outputs are N x N:

```mermaid
flowchart TD
    A["Read Q and K from HBM"] --> B["S = Q K^T<br/>write N x N to HBM"]
    B --> C["Read S, softmax<br/>write P (N x N) to HBM"]
    C --> D["Read P and V<br/>write O to HBM"]
```

This is Algorithm 0 of the paper. Both N x N matrices are written once and read once, so the traffic is about $4N^2$ elements, and the storage is $2N^2$.

### FlashAttention keeps the tile on chip

The outer loop takes a block of K and V into SRAM. The inner loop streams blocks of Q through it, computes the small score tile on chip, and folds it into the running output with the online softmax. Only O and two numbers per row (the running maximum and sum) ever go back to HBM:

```mermaid
flowchart TD
    K["Load a block of K, V<br/>into SRAM (outer loop)"] --> Q["Load a block of Q, O, m, l<br/>(inner loop)"]
    Q --> T["Tile of S on chip<br/>exp, row sums, rescale"]
    T --> W["Write the updated O, m, l<br/>to HBM"]
    W -- next Q block --> Q
```

### Which parts of the N x N matrix exist where

```text
  standard                         FlashAttention
  +-------------------+            +---+---+---+---+
  |                   |            |###|   |   |   |   ### = the one tile of S in SRAM now
  |   all of S        |            +---+---+---+---+       (Br x Bc numbers, then discarded)
  |   written to HBM  |            |   |   |   |   |
  |   then all of P   |            +---+---+---+---+   the rest of the matrix is never stored:
  |                   |            |   |   |   |   |   its rows are summarised by m and l
  +-------------------+            +---+---+---+---+
   2 N^2 numbers in HBM             2 N numbers in HBM (m and l)
```

---

## 3. The Mechanics

### What attention computes, and what makes it slow

For one head with query, key and value matrices $Q, K, V \in \mathbb{R}^{N \times d}$:

$$S = \frac{Q K^\top}{\sqrt{d}}, \qquad P = \mathrm{softmax}(S) \ \text{(row by row)}, \qquad O = P V.$$

The two matrix multiplies cost $2N^2 d$ FLOPs each and the softmax a few FLOPs per element of an $N \times N$ matrix. The paper's Section 2.2 describes the standard implementation as "materializing" $S$ and $P$ in HBM, an $O(N^2)$ memory cost, and observes that softmax and the element-wise operations around it (masking, dropout) are memory-bound, so the number of memory accesses becomes wall-clock time.

The A100 numbers make the point. Its data sheet gives 312 TFLOPS (FP16/BF16 Tensor Core, dense) and 2,039 GB/s of HBM bandwidth for the 80 GB SXM part, so the machine can do $312 \times 10^{12} / 2{,}039 \times 10^{9} \approx 153$ FLOPs for every byte it moves before arithmetic becomes the limit. A step that does fewer FLOPs per byte than that is *memory-bound*. Program 3 below computes it for each step of standard attention at $N = 4{,}096$, $d = 64$: $S = QK^\top$ does 62 FLOPs per byte, the softmax about 1.2 (assuming roughly 5 FLOPs per element), $PV$ 62. All three are below 153.

### Online softmax: the identity that makes tiling possible

A softmax needs the whole row: the maximum (for stability) and the sum of exponentials. The classical "safe" version reads the row three times: once for the maximum, once for the sum, once to divide. Milakov and Gimelshein show the first two passes can be merged. Keep a running maximum $m$ and a running sum $d$ of $e^{x_i - m}$. When a new chunk $c$ arrives:

$$m_{new} = \max(m, \max c), \qquad d_{new} = d \cdot e^{\,m - m_{new}} + \sum_{x \in c} e^{\,x - m_{new}}.$$

If the maximum did not change the factor is 1 and nothing is rescaled. If it rose, everything accumulated so far is multiplied by $e^{m - m_{new}} < 1$, which re-expresses the old sum relative to the new maximum. The paper counts memory accesses per element: safe softmax does 4 (three reads and one write) and online softmax 3, and they report up to 1.3x for softmax alone. Program 1 counts both and verifies that the online result matches the three-pass result to $10^{-16}$.

The same identity works on *partial results with outputs attached*, which is what attention needs. If a row of $O$ so far is $O = \sum_j e^{x_j - m} v_j / d$, then after a new tile with maximum $\tilde m$, sum $\tilde l$ and unnormalised partial output $\tilde P V$ the new output is

$$O_{new} = \frac{d \, e^{\,m - m_{new}} \, O + e^{\,\tilde m - m_{new}} \, \tilde P V}{d_{new}}.$$

This is line 12 of the paper's Algorithm 1. It lets a row of the output be built tile by tile, in any order of tiles, without ever holding the whole row of $S$.

### The FlashAttention forward pass (Algorithm 1)

Given on-chip memory of $M$ elements, the paper sets the block sizes $B_c = \lceil M / 4d \rceil$ and $B_r = \min(B_c, d)$ (so that tiles of $K_j, V_j, Q_i, O_i$ and the score tile fit). Then:

1. Initialise $O = 0$, $\ell = 0$, $m = -\infty$ in HBM.
2. For each block $j$ of K and V ($T_c = \lceil N / B_c \rceil$ blocks): load $K_j, V_j$ into SRAM.
3. For each block $i$ of Q ($T_r = \lceil N / B_r \rceil$ blocks): load $Q_i, O_i, \ell_i, m_i$; compute the tile $S_{ij} = Q_i K_j^\top$ on chip; compute its row maxima $\tilde m$, exponentials $\tilde P$ and row sums $\tilde \ell$; update $m_{new}, \ell_{new}$; write $O_i \leftarrow$ the rescaled mix above, and $\ell_{new}, m_{new}$, back to HBM.

All the work between loading and writing happens in a single fused CUDA kernel in the paper's implementation, so no intermediate tensor is written to HBM. Program 2 implements these loops in plain Python and counts every element it loads or stores.

### What the paper proves

- **Theorem 1:** Algorithm 1 returns $O = \mathrm{softmax}(QK^\top)V$ with $O(N^2 d)$ FLOPs and needs $O(N)$ additional memory beyond the inputs and output. The result is exact, not an approximation.
- **Theorem 2:** for $d \le M \le Nd$, standard attention needs $\Theta(Nd + N^2)$ HBM accesses and FlashAttention $\Theta(N^2 d^2 M^{-1})$. For typical values ($d$ between 64 and 128, $M$ around 100 KB), $d^2$ is many times smaller than $M$, so FlashAttention makes many times fewer accesses. Note that it is still *quadratic in N*: it divides the quadratic traffic by $M / d^2$.
- **Proposition 3:** no exact attention algorithm can achieve $o(N^2 d^2 M^{-1})$ accesses for all $M$ in that range, so the bound is tight.
- **Backward pass:** the standard backward pass needs $P$. FlashAttention does not store it: it keeps $O$ and the row statistics $(m, \ell)$ and recomputes the tiles of $S$ and $P$ on chip from $Q, K, V$, a form of selective gradient checkpointing that costs extra FLOPs but reduces HBM traffic (the paper's Figure 2 left shows 75.2 GFLOPs against 66.6 for standard attention, yet 4.4 GB of HBM reads and writes against 40.3 GB and 7.3 ms against 41.7 ms, for forward plus backward of GPT-2 medium's attention on an A100: sequence length 1,024, head dimension 64, 16 heads, batch 64).

### What does not change

The output (to rounding), the matmul FLOPs ($4N^2 d$ for the forward pass in both versions; Program 2 counts 43,808 in both for $N = 37$, $d = 8$), and the quadratic growth of compute and of traffic with $N$. "FlashAttention makes attention linear" is wrong in two ways: the extra *memory* is linear, the *time* is still quadratic.

### FlashAttention-2

FlashAttention-2 (Dao, 2023, [arXiv:2307.08691](https://arxiv.org/abs/2307.08691)) keeps the algorithm and fixes how work is divided on the GPU. The abstract says FlashAttention reached only 25-40% of the theoretical maximum FLOPs/s, blames "suboptimal work partitioning between different thread blocks and warps", and makes three changes: fewer non-matmul FLOPs, parallelism over the sequence length even for a single head, and a different split of work between warps. It reports about 2x over FlashAttention, 50-73% of the theoretical maximum on an A100, and up to 225 TFLOPs/s per A100 (72% model FLOPs utilisation) end to end for GPT-style models. Its reason for cutting non-matmul FLOPs is the same ratio as above: the A100 does 312 TFLOPs/s of FP16/BF16 matmul but 19.5 TFLOPs/s of other FP32 work, "each non-matmul FLOP is 16x more expensive than a matmul FLOP".

### Reported end-to-end results (the paper's own, A100 GPUs)

| Result | Number | Where in the paper |
| :--- | :--- | :--- |
| BERT-large to 72.0% masked-LM accuracy, 8 x A100, 10 runs | 17.4 +/- 1.4 min with FlashAttention against 20.0 +/- 1.5 min for the MLPerf 1.1 record | Table 1 |
| GPT-2 small on OpenWebText, 8 x A100 | 2.7 days (3.5x) against 9.5 days for Hugging Face and 4.7 days for Megatron-LM, same perplexity 18.2 | Table 2 |
| GPT-2 medium | 6.9 days (3.0x) against 21.0 (Hugging Face) and 11.5 (Megatron-LM), perplexity 14.3 | Table 2 |
| Long-range arena, average speed-up over standard attention | 2.4x | Table 3 |
| GPT-2 small with 4K context against Megatron-LM with 1K | 30% faster training and 0.7 lower perplexity (17.5 against 18.2) | Table 4 |

---

## 4. Worked Example

> [!NOTE]
> **Constructed, not a real incident.** The scenario is invented to put numbers on one decision. The model shapes come from the real `config.json` files read in the CLI section; every figure is computed by a program in this lesson.

**Setup.** A team wants to serve a 7B model on a 32,768-token prompt. The model has 32 query heads of width 128 (Mistral-7B-v0.1's configuration: hidden size 4,096, `max_position_embeddings` 32,768). A colleague writes attention the textbook way, as three tensor operations in PyTorch.

**What the arithmetic says.** The score matrix for one head is $32{,}768^2$ numbers, 2 bytes each in FP16: 2,048 MiB. All 32 heads of one layer: 64 GiB. The softmax then writes a second matrix of the same size. That is before any weights (14.5 GB in BF16, from Module 06) and on a single sequence. No GPU with 80 GB holds S, P and the model together; the 6 GiB laptop GPU used for the measurements in this lesson is far smaller. The fused kernel's extra memory for the same layer is two FP32 numbers per row per head: $2 \times 32{,}768 \times 4$ bytes = 256 KiB per head. The same head's Q, K, V and O tensors are 32 MiB, and $S$ is 64 times larger than all four put together (Program 3's first table).

**Why it is also slow.** Per head, with $N = 4{,}096$ and $d = 64$ for a smaller case: $S = QK^\top$ moves 34.6 MB of HBM traffic for 2.15 GFLOPs, the softmax moves 67.1 MB for 0.08 GFLOPs, and $PV$ moves 34.6 MB for 2.15 GFLOPs. On the A100's 2,039 GB/s that traffic alone is at least 17.0, 32.9 and 17.0 microseconds, while the arithmetic would take 6.9, 0.3 and 6.9 microseconds at peak. These are lower bounds computed from specification numbers (not measurements), and they say the same thing as the intensity figures: time is spent moving data.

**What the fused kernel changes.** The same attention, computed tile by tile, has no $S$ and no $P$ in HBM. On this machine the measurement in Program 4 shows it directly: at $N = 8{,}192$ with 8 heads, the textbook version needed 2,056 MiB of extra memory and the fused kernel 8 MiB.

---

## 5. Runnable Python Example

Three pure-Python programs; the outputs below are pasted from a run on 2026-12-24 with Python 3.13.

### Program 1: online softmax, with a memory-access counter

The program computes a softmax in three passes (max, sum, divide) and in the online form with chunks of 1, 7, 64 and 1,000 elements, checks they agree, then shows what goes wrong without the rescale term, checks that the statistics of two halves merge into the statistics of the whole, softmaxes logits near 1,000 (where a naive $e^{x}$ overflows), and counts memory accesses.

```python
import math
import random

# Softmax of one row, three ways, with a counter for how many times each element is read or written in memory.
ACCESSES = {"reads": 0, "writes": 0}             # every pass over the vector in memory is counted here

def touch(reads=0, writes=0):
    ACCESSES["reads"] += reads
    ACCESSES["writes"] += writes

def safe_softmax(x):
    """Three passes: max, sum of exp(x - max), then the divisions."""
    n = len(x)
    m = max(x)
    touch(reads=n)                                # pass 1: read every x
    d = sum(math.exp(v - m) for v in x)
    touch(reads=n)                                # pass 2: read every x
    y = [math.exp(v - m) / d for v in x]
    touch(reads=n, writes=n)                      # pass 3: read x, write y
    return y

def online_softmax(x, chunk):
    """One pass for the statistics: keep a running max m and running sum d, rescaling d whenever the max grows."""
    m, d = -math.inf, 0.0
    for lo in range(0, len(x), chunk):
        c = x[lo:lo + chunk]
        touch(reads=len(c))                                                 # pass 1: each x is read once
        m_new = max(m, max(c))
        d = d * math.exp(m - m_new) + sum(math.exp(v - m_new) for v in c)   # old sum rescaled to the new max
        m = m_new
    touch(reads=len(x), writes=len(x))                                      # pass 2: read x, write y
    return [math.exp(v - m) / d for v in x], m, d

random.seed(0)
x = [random.gauss(0, 3) for _ in range(1000)]
ref = safe_softmax(x)
safe_counts = dict(ACCESSES); ACCESSES.update(reads=0, writes=0)
online_softmax(x, 64)
online_counts = dict(ACCESSES)
ACCESSES.update(reads=0, writes=0)
print("online softmax against the three-pass version on 1,000 random logits:")
for chunk in (1, 7, 64, 1000):
    y, m, d = online_softmax(x, chunk)
    print(f"  chunk {chunk:>4}: max |difference| = {max(abs(a - b) for a, b in zip(y, ref)):.2e}   running (m, d) = ({m:.4f}, {d:.4f})")

# Why the rescale matters: leave it out and the answer is wrong whenever a later chunk has a bigger maximum.
m, d = -math.inf, 0.0
for lo in range(0, len(x), 64):
    c = x[lo:lo + 64]
    m_new = max(m, max(c))
    d = d + sum(math.exp(v - m_new) for v in c)                 # BUG: no  * exp(m - m_new)
    m = m_new
print(f"\nwithout the rescale term: d = {d:.4f} instead of {online_softmax(x, 64)[2]:.4f}; the first output is {math.exp(x[0] - m) / d:.6f} instead of {ref[0]:.6f}")

# The statistics of two halves combine into the statistics of the whole: this is what lets tiles be processed one at a time.
def stats(c):
    m = max(c)
    return m, sum(math.exp(v - m) for v in c)
(m1, d1), (m2, d2) = stats(x[:500]), stats(x[500:])
m12 = max(m1, m2)
d12 = d1 * math.exp(m1 - m12) + d2 * math.exp(m2 - m12)
m_all, d_all = stats(x)
print(f"\nmerge two halves: (m, d) = ({m12:.4f}, {d12:.4f}); whole row in one go: ({m_all:.4f}, {d_all:.4f})")

# Large logits: the naive form overflows in float64 at 710, the online form does not.
big = [1000.0, 1001.0, 1002.0]
try:
    [math.exp(v) for v in big]
except OverflowError:
    print("\nnaive exp(1000) raises OverflowError; online softmax of [1000, 1001, 1002]:", [round(v, 4) for v in online_softmax(big, 1)[0]])

# Memory accesses per element, counted from the algorithms: reads and writes of the vector x and the output y.
n = len(x)
print(f"\nmemory accesses per element, counted: safe softmax {safe_counts['reads'] / n:.0f} reads + {safe_counts['writes'] / n:.0f} write = {(safe_counts['reads'] + safe_counts['writes']) / n:.0f}; "
      f"online softmax {online_counts['reads'] / n:.0f} reads + {online_counts['writes'] / n:.0f} write = {(online_counts['reads'] + online_counts['writes']) / n:.0f}")
```

**Output:**

```text
online softmax against the three-pass version on 1,000 random logits:
  chunk    1: max |difference| = 4.44e-16   running (m, d) = (10.7148, 2.2628)
  chunk    7: max |difference| = 5.55e-17   running (m, d) = (10.7148, 2.2628)
  chunk   64: max |difference| = 0.00e+00   running (m, d) = (10.7148, 2.2628)
  chunk 1000: max |difference| = 0.00e+00   running (m, d) = (10.7148, 2.2628)

without the rescale term: d = 6.5702 instead of 2.2628; the first output is 0.000057 instead of 0.000166

merge two halves: (m, d) = (10.7148, 2.2628); whole row in one go: (10.7148, 2.2628)

naive exp(1000) raises OverflowError; online softmax of [1000, 1001, 1002]: [0.09, 0.2447, 0.6652]

memory accesses per element, counted: safe softmax 3 reads + 1 write = 4; online softmax 2 reads + 1 write = 3
```

Four things in the output. First, the online result differs from the three-pass one by at most $4 \times 10^{-16}$, so it is the same function. Second, the running pair $(m, d) = (10.7148, 2.2628)$ is identical for every chunk size, which is what lets a kernel choose its chunk (tile) size freely. Third, the bug: without `* exp(m - m_new)` the sum is 6.5702 instead of 2.2628 and the first output is 0.000057 instead of 0.000166, wrong by a factor of about 3, with no error message. Fourth, merging two halves gives the same $(m, d)$ as one pass over the whole row, which is the property a tile loop relies on. The last line counts 4 accesses per element for the three-pass version and 3 for the online one, the paper's numbers.

<!-- play: genai-online-softmax -->

### Program 2: FlashAttention's forward pass, checked against the textbook version

This program implements Algorithm 0 (naive) and Algorithm 1 (tiled, with online softmax) with plain lists. Every load from or store to the big lists counts as an HBM access, and the local variables of one tile are the "SRAM". The first part runs both on a small input (37 rows, which is not a multiple of the block size on purpose) and compares output, FLOPs and traffic. The second part runs only the counting loops for larger $N$, with $d = 64$ and $M = 50{,}000$ elements (100 KB of FP16), the paper's setting of "$M$ around 100 KB".

```python
import math
import random

# Exact attention two ways, in plain Python, with counters for the elements moved between "HBM" (the big, slow
# memory: the lists below) and "SRAM" (the small, fast memory: the local variables of one tile) and for matmul FLOPs.
class Counter:
    def __init__(self):
        self.hbm_read = self.hbm_write = self.flops = 0

def naive_attention(Q, K, V, c):
    """Algorithm 0 of the FlashAttention paper: write S to HBM, read it back, write P, read it back, then O = P V."""
    N, d = len(Q), len(Q[0])
    S = [[sum(q * k for q, k in zip(Q[i], K[j])) / math.sqrt(d) for j in range(N)] for i in range(N)]
    c.hbm_read += 2 * N * d; c.hbm_write += N * N; c.flops += 2 * N * N * d            # read Q, K; write S
    P = []
    for row in S:
        m = max(row)
        e = [math.exp(v - m) for v in row]
        z = sum(e)
        P.append([v / z for v in e])
    c.hbm_read += N * N; c.hbm_write += N * N                                          # read S; write P
    O = [[sum(P[i][j] * V[j][t] for j in range(N)) for t in range(d)] for i in range(N)]
    c.hbm_read += N * N + N * d; c.hbm_write += N * d; c.flops += 2 * N * N * d        # read P, V; write O
    return O

def flash_attention(Q, K, V, M, c):
    """Algorithm 1: tiles of K and V in the outer loop, tiles of Q in the inner loop, online softmax per row.
    M is the on-chip memory in elements. Only O, the row sums l and the row maxima m ever live in HBM."""
    N, d = len(Q), len(Q[0])
    Bc = math.ceil(M / (4 * d))
    Br = min(Bc, d)
    O = [[0.0] * d for _ in range(N)]
    l = [0.0] * N
    m = [-math.inf] * N
    for j0 in range(0, N, Bc):
        Kj, Vj = K[j0:j0 + Bc], V[j0:j0 + Bc]                                      # load K_j, V_j into SRAM
        c.hbm_read += 2 * len(Kj) * d
        for i0 in range(0, N, Br):
            rows = range(i0, min(i0 + Br, N))
            c.hbm_read += len(rows) * (2 * d + 2)                                  # load Q_i, O_i, l_i, m_i
            for i in rows:
                s = [sum(q * k for q, k in zip(Q[i], kj)) / math.sqrt(d) for kj in Kj]   # one row of S_ij, on chip
                m_t = max(s)
                p = [math.exp(v - m_t) for v in s]
                l_t = sum(p)
                m_new = max(m[i], m_t)
                l_new = math.exp(m[i] - m_new) * l[i] + math.exp(m_t - m_new) * l_t
                pv = [sum(p[b] * Vj[b][t] for b in range(len(Vj))) for t in range(d)]
                O[i] = [(l[i] * math.exp(m[i] - m_new) * O[i][t] + math.exp(m_t - m_new) * pv[t]) / l_new for t in range(d)]
                l[i], m[i] = l_new, m_new
            c.hbm_write += len(rows) * (d + 2)                                     # write O_i, l_i, m_i
            c.flops += 4 * len(rows) * len(Kj) * d                                 # Q K^T and P V for this tile
    return O

random.seed(0)
N, d = 37, 8                                   # N is not a multiple of the block size on purpose
Q, K, V = ([[random.gauss(0, 1) for _ in range(d)] for _ in range(N)] for _ in range(3))
cn, cf = Counter(), Counter()
On = naive_attention(Q, K, V, cn)
Of = flash_attention(Q, K, V, M=256, c=cf)
print(f"N = {N}, d = {d}, on-chip memory M = 256 elements -> Bc = {math.ceil(256 / (4 * d))}, Br = {min(math.ceil(256 / (4 * d)), d)}")
print(f"largest difference between the outputs: {max(abs(a - b) for ra, rb in zip(On, Of) for a, b in zip(ra, rb)):.2e}")
print(f"matmul FLOPs: naive {cn.flops:,}, flash {cf.flops:,}  (4 N^2 d = {4 * N * N * d:,})")
print(f"elements moved to or from HBM: naive {cn.hbm_read + cn.hbm_write:,}, flash {cf.hbm_read + cf.hbm_write:,}")

# The same counts, without doing the arithmetic, for sizes where only counting is feasible. d = 64, M = 50,000 elements (100 KB in fp16).
def count_flash(N, d, M):
    Bc = math.ceil(M / (4 * d)); Br = min(Bc, d)
    Tc, Tr = math.ceil(N / Bc), math.ceil(N / Br)
    return Tc * 2 * Bc * d + Tc * Tr * Br * (3 * d + 4)             # loads of K_j, V_j; per tile: read Q,O,l,m and write O,l,m

def count_naive(N, d):
    return 4 * N * N + 4 * N * d

print("\nelements moved to or from HBM, forward pass, d = 64, M = 50,000 elements")
print(f"{'N':>7} {'naive':>16} {'flash':>14} {'ratio':>7} {'extra memory, naive':>20} {'extra memory, flash':>20}")
for N in (512, 1024, 2048, 4096, 8192, 16384, 32768):
    a, b = count_naive(N, 64), count_flash(N, 64, 50_000)
    print(f"{N:>7,} {a:>16,} {b:>14,} {a / b:>6.1f}x {2 * N * N:>20,} {2 * N:>20,}")
print(f"\nwhen N doubles: naive traffic x{count_naive(16384, 64) / count_naive(8192, 64):.2f}, flash traffic x{count_flash(16384, 64, 50_000) / count_flash(8192, 64, 50_000):.2f}")
```

**Output:**

```text
N = 37, d = 8, on-chip memory M = 256 elements -> Bc = 8, Br = 8
largest difference between the outputs: 2.22e-16
matmul FLOPs: naive 43,808, flash 43,808  (4 N^2 d = 43,808)
elements moved to or from HBM: naive 6,660, flash 5,772

elements moved to or from HBM, forward pass, d = 64, M = 50,000 elements
      N            naive          flash   ratio  extra memory, naive  extra memory, flash
    512        1,179,648        376,320    3.1x              524,288                1,024
  1,024        4,456,448      1,354,752    3.3x            2,097,152                2,048
  2,048       17,301,504      4,691,456    3.7x            8,388,608                4,096
  4,096       68,157,440     17,385,984    3.9x           33,554,432                8,192
  8,192      270,532,608     68,490,240    3.9x          134,217,728               16,384
 16,384    1,077,936,128    271,853,568    4.0x          536,870,912               32,768
 32,768    4,303,355,904  1,083,199,488    4.0x        2,147,483,648               65,536

when N doubles: naive traffic x3.98, flash traffic x3.97
```

The two implementations agree to $2 \times 10^{-16}$ and perform the same 43,808 FLOPs, equal to $4N^2 d$. Their traffic differs by only 6,660 against 5,772 elements at $N = 37$, because with such a small input the tiles barely help. The table is the interesting part. With the paper's block sizes ($B_c = 196$, $B_r = 64$) the tiled algorithm moves 3.1x fewer elements at $N = 512$, 3.9x fewer at $N = 4{,}096$ and 4.0x fewer for large $N$. Both grow by about 4x each time $N$ doubles (3.98 and 3.97 in the last line): the traffic is still quadratic, as Theorem 2 says. And the last two columns are the point of the algorithm: the extra memory is $2N^2$ numbers for the standard version and $2N$ for the tiled one, 2,147,483,648 against 65,536 at $N = 32{,}768$.

The paper's Figure 2 reports a larger traffic gap (40.3 GB against 4.4 GB). The two numbers are not contradictory: that figure measures forward plus backward of a real multi-head layer, including other memory-bound operations, while this program counts only the three steps of the forward pass.

### Program 3: how big is the score matrix, and why each step is memory-bound

```python
# 1. The score matrix S (N x N per head) against the tensors it is computed from, in fp16 (2 bytes).
GiB = 2 ** 30
HEAD_DIM = 128
# From config.json on the Hugging Face Hub, read 2026-12-24: Mistral-7B-v0.1 has 32 query heads, hidden size 4096 (head dim 128),
# max_position_embeddings 32,768; Qwen2.5-7B has 28 query heads, hidden size 3584 (head dim 128), max_position_embeddings 131,072.
MODELS = {"Mistral-7B-v0.1": (32, 32_768), "Qwen2.5-7B": (28, 131_072)}

print("one layer, one sequence, fp16: the N x N score matrix S of ONE head against Q, K, V and O of that head (head dim 128)")
print(f"{'N':>8} {'S, one head':>14} {'Q+K+V+O, one head':>20} {'S / (Q+K+V+O)':>15} {'flash extra (m and l, fp32)':>28}")
for N in (1024, 4096, 16384, 32768, 131072):
    S = N * N * 2
    qkvo = 4 * N * HEAD_DIM * 2
    print(f"{N:>8,} {S / 2**20:>11,.1f} MiB {qkvo / 2**20:>17,.1f} MiB {S / qkvo:>14.0f}x {2 * N * 4 / 2**10:>24,.0f} KiB")

print("\nthe whole layer: S for every query head at the model's maximum context (batch 1, fp16), written once")
for name, (heads, ctx) in MODELS.items():
    s = heads * ctx * ctx * 2
    print(f"  {name:<16} {heads} heads x {ctx:,}^2 x 2 bytes = {s / GiB:>8,.0f} GiB   (the softmax then writes a second matrix of the same size)")

# 2. Why the unfused version is slow even before memory runs out: arithmetic intensity against the machine's ratio.
# A100 80GB SXM, NVIDIA data sheet (June 2021, read 2026-12-24): 312 TFLOPS FP16/BF16 Tensor Core (dense), 2,039 GB/s memory bandwidth.
peak_flops, bandwidth = 312e12, 2039e9
ridge = peak_flops / bandwidth
print(f"\nA100 80GB SXM ridge point: {peak_flops / 1e12:.0f} TFLOPS / {bandwidth / 1e9:,.0f} GB/s = {ridge:.0f} FLOPs per byte moved")
N, d = 4096, 64
steps = [
    ("S = Q K^T", 2 * N * N * d, (2 * N * d + N * N) * 2),
    ("softmax(S), about 5 FLOPs per element (assumed)", 5 * N * N, (N * N + N * N) * 2),
    ("O = P V", 2 * N * N * d, (N * N + N * d + N * d) * 2),
]
print(f"one head, N = {N:,}, d = {d}, fp16, every step reads its inputs from HBM and writes its output back")
print(f"{'step':<50} {'GFLOPs':>8} {'MB moved':>9} {'FLOPs/byte':>11} {'min time from bytes':>20} {'min time from FLOPs':>20}")
for name, flops, nbytes in steps:
    print(f"{name:<50} {flops / 1e9:>8.2f} {nbytes / 1e6:>9.1f} {flops / nbytes:>11.1f} {nbytes / bandwidth * 1e6:>17.1f} us {flops / peak_flops * 1e6:>17.1f} us")
print("every step is below the ridge point, so each is limited by memory traffic, not by arithmetic (lower bounds from spec numbers, not measurements)")
```

**Output:**

```text
one layer, one sequence, fp16: the N x N score matrix S of ONE head against Q, K, V and O of that head (head dim 128)
       N    S, one head    Q+K+V+O, one head   S / (Q+K+V+O)  flash extra (m and l, fp32)
   1,024         2.0 MiB               1.0 MiB              2x                        8 KiB
   4,096        32.0 MiB               4.0 MiB              8x                       32 KiB
  16,384       512.0 MiB              16.0 MiB             32x                      128 KiB
  32,768     2,048.0 MiB              32.0 MiB             64x                      256 KiB
 131,072    32,768.0 MiB             128.0 MiB            256x                    1,024 KiB

the whole layer: S for every query head at the model's maximum context (batch 1, fp16), written once
  Mistral-7B-v0.1  32 heads x 32,768^2 x 2 bytes =       64 GiB   (the softmax then writes a second matrix of the same size)
  Qwen2.5-7B       28 heads x 131,072^2 x 2 bytes =      896 GiB   (the softmax then writes a second matrix of the same size)

A100 80GB SXM ridge point: 312 TFLOPS / 2,039 GB/s = 153 FLOPs per byte moved
one head, N = 4,096, d = 64, fp16, every step reads its inputs from HBM and writes its output back
step                                                 GFLOPs  MB moved  FLOPs/byte  min time from bytes  min time from FLOPs
S = Q K^T                                              2.15      34.6        62.1              17.0 us               6.9 us
softmax(S), about 5 FLOPs per element (assumed)        0.08      67.1         1.2              32.9 us               0.3 us
O = P V                                                2.15      34.6        62.1              17.0 us               6.9 us
every step is below the ridge point, so each is limited by memory traffic, not by arithmetic (lower bounds from spec numbers, not measurements)
```

Read the first table: at $N = 32{,}768$ one head's $S$ is 2,048 MiB and the head's Q, K, V and O together are 32 MiB. $S$ grows with $N^2$ and the inputs with $N$, so the ratio grows with $N$ (2x at 1,024 tokens, 256x at 131,072). The second block gives 64 GiB for Mistral-7B's 32 heads at its 32,768-token limit, and 896 GiB for Qwen2.5-7B's 28 heads at 131,072. These are the sizes of the matrix a textbook implementation builds, not claims about what any particular serving stack allocates (Mistral-7B-v0.1's config also sets a sliding window of 4,096, which an implementation can use to avoid most of it). The third block is the roofline argument in numbers.

---

## 6. Practical CLI Workflows

### Read the size of attention from a config

The fields that decide the size of $S$ are in `config.json`: the number of attention heads, the hidden size (head width is their quotient), the number of layers and the maximum context.

```python
import json
import sys

# usage: python cfg_fields.py config.json [config.json ...]
# Prints the fields that decide how large attention is, and the size of the score matrix at the model's own maximum context.
if len(sys.argv) < 2:
    print("usage: python cfg_fields.py config.json [config.json ...]")
for path in sys.argv[1:]:
    c = json.load(open(path))
    heads, hidden, ctx = c["num_attention_heads"], c["hidden_size"], c["max_position_embeddings"]
    s = heads * ctx * ctx * 2
    print(f"{path}")
    print(f"  heads {heads}, key/value heads {c.get('num_key_value_heads')}, hidden {hidden} -> head dim {hidden // heads}, "
          f"layers {c['num_hidden_layers']}, max_position_embeddings {ctx:,}, sliding_window {c.get('sliding_window')}")
    print(f"  S for all heads of ONE layer at {ctx:,} tokens in fp16: {s / 2**30:,.0f} GiB")
```

```bash
curl -sL https://huggingface.co/mistralai/Mistral-7B-v0.1/raw/main/config.json -o cfg_mistral.json
curl -sL https://huggingface.co/Qwen/Qwen2.5-7B/raw/main/config.json -o cfg_qwen.json
python cfg_fields.py cfg_mistral.json cfg_qwen.json
```

```text
cfg_mistral.json
  heads 32, key/value heads 8, hidden 4096 -> head dim 128, layers 32, max_position_embeddings 32,768, sliding_window 4096
  S for all heads of ONE layer at 32,768 tokens in fp16: 64 GiB
cfg_qwen.json
  heads 28, key/value heads 4, hidden 3584 -> head dim 128, layers 28, max_position_embeddings 131,072, sliding_window 131072
  S for all heads of ONE layer at 131,072 tokens in fp16: 896 GiB
```

The key/value head count (8 for Mistral, 4 for Qwen) shrinks the key-value cache, not $S$: the score matrix has one slice per *query* head. These two lines supply the shapes used in Program 3.

### Program 4: the textbook kernel against the library's fused kernel, on a real GPU

The program below runs attention with 8 heads of width 64 in FP16, written out the textbook way (`naive`) and through `F.scaled_dot_product_attention` restricted to the memory-efficient backend (`fused`). It measures the extra GPU memory at the peak, the time per call, and the error of each against the same computation in FP32. The first lines try the FlashAttention backend itself. On this machine they print `No available kernel`. This is a fact about this torch build on this GPU (a Blackwell laptop GPU, compute capability 12.0), not about FlashAttention in general; other GPUs were not tested. PyTorch's documentation lists FlashAttention-2, memory-efficient attention and a C++ math implementation as the implementations behind the function, and says it tries to pick the best one for the inputs. The memory-efficient backend that did run here is a different fused kernel (the profile below shows one `fmha_cutlassF` launch), and its measured memory growth is the behaviour this lesson is about. The naive version is not run above $N = 8{,}192$: its score matrix would not fit this GPU's 6 GiB and Windows would silently spill it to system memory.

```python
import math

import torch
import torch.nn.functional as F
from torch.nn.attention import SDPBackend, sdpa_kernel

dev = "cuda"
H, D = 8, 64                                   # 8 heads of width 64, batch 1, fp16, no mask

def naive(q, k, v):
    """Textbook attention: S and P are full N x N tensors in GPU memory."""
    s = (q @ k.transpose(-2, -1)) / math.sqrt(q.shape[-1])
    return torch.softmax(s, dim=-1) @ v

def fused(q, k, v):
    with sdpa_kernel(SDPBackend.EFFICIENT_ATTENTION):          # a fused, tiled kernel: S is never written to memory
        return F.scaled_dot_product_attention(q, k, v)

def measure(fn, *args):
    """Extra GPU memory at the peak (above the inputs) and milliseconds per call, or None if the call runs out of memory."""
    torch.cuda.synchronize(); torch.cuda.empty_cache(); torch.cuda.reset_peak_memory_stats()
    base = torch.cuda.memory_allocated()
    try:
        fn(*args); torch.cuda.synchronize()                    # warm-up
        t0, t1 = torch.cuda.Event(enable_timing=True), torch.cuda.Event(enable_timing=True)
        t0.record()
        for _ in range(5):
            fn(*args)
        t1.record(); torch.cuda.synchronize()
        return (torch.cuda.max_memory_allocated() - base) / 2**20, t0.elapsed_time(t1) / 5
    except torch.OutOfMemoryError:
        torch.cuda.empty_cache()
        return None, None

print(f"torch {torch.__version__}, {torch.cuda.get_device_name(0)}")
q, k, v = (torch.randn(1, H, 1024, D, device=dev, dtype=torch.float16) for _ in range(3))
for backend in (SDPBackend.FLASH_ATTENTION, SDPBackend.EFFICIENT_ATTENTION):
    try:
        with sdpa_kernel(backend):
            F.scaled_dot_product_attention(q, k, v)
        print(f"  backend {backend.name}: available")
    except RuntimeError as e:
        print(f"  backend {backend.name}: {e}".replace("\n", " "))

print(f"\n{H} heads x head dim {D}, batch 1, fp16; error is for head 0 against the same attention computed in fp32")
print(f"{'N':>6} {'S, all heads':>13} | {'naive: extra MiB':>17} {'ms':>7} {'error':>9} | {'fused: extra MiB':>17} {'ms':>7} {'error':>9}")
torch.manual_seed(0)
# The naive version is not run above N = 8,192: its S would not fit in this GPU's 6 GiB, and Windows would silently spill it to system memory.
for N in (512, 1024, 2048, 4096, 8192, 16384, 32768):
    q, k, v = (torch.randn(1, H, N, D, device=dev, dtype=torch.float16) for _ in range(3))
    ref = naive(q[:, :1].float(), k[:, :1].float(), v[:, :1].float())          # one head in fp32 is the reference
    cells = []
    for fn in (naive, fused):
        mem, ms = measure(fn, q, k, v) if (fn is fused or N <= 8192) else (None, None)
        if mem is None:
            cells.append(f"{'not run':>17} {'-':>7} {'-':>9}")
        else:
            err = (fn(q, k, v)[:, :1].float() - ref).abs().max().item()
            cells.append(f"{mem:>17,.0f} {ms:>7.2f} {err:>9.1e}")
    print(f"{N:>6,} {H * N * N * 2 / 2**20:>9,.0f} MiB | {cells[0]} | {cells[1]}")
    del q, k, v, ref
    torch.cuda.empty_cache()
```

**Output:**

```text
torch 2.14.1+cu130, NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU
  backend FLASH_ATTENTION: No available kernel. Aborting execution.
  backend EFFICIENT_ATTENTION: available

8 heads x head dim 64, batch 1, fp16; error is for head 0 against the same attention computed in fp32
     N  S, all heads |  naive: extra MiB      ms     error |  fused: extra MiB      ms     error
   512         4 MiB |                 8    0.16   4.4e-04 |                 1    0.08   1.4e-04
 1,024        16 MiB |                33    0.51   3.6e-04 |                 1    0.21   2.3e-04
 2,048        64 MiB |               130    2.62   1.9e-04 |                 2    1.02   7.6e-05
 4,096       256 MiB |               516   15.61   1.3e-04 |                 4    4.26   5.2e-05
 8,192     1,024 MiB |             2,056   92.07   1.3e-04 |                 8   18.52   4.1e-05
16,384     4,096 MiB |           not run       -         - |                16   63.17   3.2e-05
32,768    16,384 MiB |           not run       -         - |                32  229.15   2.3e-05
```

The memory column is the whole story. The textbook version's extra memory is 4x larger each time $N$ doubles (8, 33, 130, 516, 2,056 MiB), equal to a little over twice the size of the score matrix (4, 16, 64, 256, 1,024 MiB for the 8 heads): $S$ and then $P$. The fused kernel's extra memory is a few MiB and grows linearly (1, 1, 2, 4, 8, 16, 32 MiB). At $N = 32{,}768$ it runs where the textbook version would need 16 GiB for $S$ alone. The time is faster too (3.7x at $N = 4{,}096$ and 5.0x at $N = 8{,}192$ in this run) but it is one run on a shared laptop, and the time still grows by about 4x per doubling because the arithmetic does. Both implementations are within $5 \times 10^{-4}$ of the FP32 result, and the fused one is the closer in every row.

### Program 5: which kernel really ran, which calls each backend accepts, and what a fully masked row gives

```python
import math
import warnings

import torch
import torch.nn.functional as F
from torch.nn.attention import SDPBackend, sdpa_kernel
from torch.profiler import ProfilerActivity, profile

warnings.filterwarnings("ignore")
dev = "cuda"
torch.manual_seed(0)

def mk(n=1024, d=64, dtype=torch.float16, heads=8):
    return [torch.randn(1, heads, n, d, device=dev, dtype=dtype) for _ in range(3)]

# 1. Which kernels run? Profile the textbook version and the library call.
q, k, v = mk()
def naive(q, k, v):
    return torch.softmax((q @ k.transpose(-2, -1)) / math.sqrt(q.shape[-1]), dim=-1) @ v
for name, fn in (("naive: matmul, softmax, matmul", naive), ("F.scaled_dot_product_attention (default)", F.scaled_dot_product_attention)):
    fn(q, k, v); torch.cuda.synchronize()
    with profile(activities=[ProfilerActivity.CUDA]) as prof:
        fn(q, k, v); torch.cuda.synchronize()
    kernels = [e for e in prof.key_averages() if e.device_time_total > 0 and e.count > 0]
    print(f"{name}: {sum(e.count for e in kernels)} kernel launches")
    for e in sorted(kernels, key=lambda e: -e.device_time_total)[:3]:
        print(f"    {e.count} x {e.key[:84]}")

# 2. Which backend accepts which call on this machine? (ok = the kernel ran, no = PyTorch refused it)
cases = {
    "fp16, no mask":            lambda: (mk(), {}),
    "fp32, no mask":            lambda: (mk(dtype=torch.float32), {}),
    "fp16, is_causal":          lambda: (mk(), {"is_causal": True}),
    "fp16, boolean mask":       lambda: (mk(), {"attn_mask": torch.ones(1024, 1024, dtype=torch.bool, device=dev).tril()}),
    "fp16, head dim 256":       lambda: (mk(d=256), {}),
}
backends = (SDPBackend.FLASH_ATTENTION, SDPBackend.EFFICIENT_ATTENTION, SDPBackend.CUDNN_ATTENTION, SDPBackend.MATH)
print(f"\n{'call':<22}" + "".join(f"{b.name.split('_')[0]:>11}" for b in backends))
for name, make in cases.items():
    (q, k, v), kw = make()
    row = []
    for b in backends:
        try:
            with sdpa_kernel(b):
                F.scaled_dot_product_attention(q, k, v, **kw)
            row.append("ok")
        except RuntimeError:
            row.append("no")
    print(f"{name:<22}" + "".join(f"{r:>11}" for r in row))

# 3. A row whose keys are all masked out: what does each implementation return?
q, k, v = mk(n=8, d=16, heads=1)
mask = torch.ones(8, 8, dtype=torch.bool, device=dev)
mask[0] = False                                                # query 0 may attend to nothing
scores = (q @ k.transpose(-2, -1)) / math.sqrt(16)
naive_out = torch.softmax(scores.masked_fill(~mask, float("-inf")), dim=-1) @ v
print("\nfirst 4 numbers of output row 0 when query 0 is masked from every key:")
print(f"  {'naive masked_fill + softmax':<30} {naive_out[0, 0, 0, :4].tolist()}")
for b in (SDPBackend.EFFICIENT_ATTENTION, SDPBackend.MATH):
    with sdpa_kernel(b):
        out = F.scaled_dot_product_attention(q, k, v, attn_mask=mask)
    print(f"  {'SDPA, ' + b.name:<30} {out[0, 0, 0, :4].tolist()}")
```

**Output:**

```text
naive: matmul, softmax, matmul: 4 kernel launches
    1 x _ZN43_GLOBAL__N__bcfaaeff_10_SoftMax_cu_0af7be2120softmax_warp_forwardIN3c104HalfES2
    1 x _ZN2at6native29vectorized_elementwise_kernelILi4ENS0_13BUnaryFunctorIN3c104HalfES4_S
    1 x _ZN7cutlass7Kernel2I65cutlass_80_tensorop_f16_s16816gemm_relu_f16_64x256_32x4_nn_ali
F.scaled_dot_product_attention (default): 3 kernel launches
    1 x _Z39fmha_cutlassF_f16_aligned_64x64_rf_sm80N22PyTorchMemEffAttention15AttentionKerne
    2 x _ZN2at6native29vectorized_elementwise_kernelILi2ENS0_11FillFunctorIxEESt5arrayIPcLy1

call                        FLASH  EFFICIENT      CUDNN       MATH
fp16, no mask                  no         ok         ok         ok
fp32, no mask                  no         ok         no         ok
fp16, is_causal                no         ok         ok         ok
fp16, boolean mask             no         ok         ok         ok
fp16, head dim 256             no         ok         no         ok

first 4 numbers of output row 0 when query 0 is masked from every key:
  naive masked_fill + softmax    [nan, nan, nan, nan]
  SDPA, EFFICIENT_ATTENTION      [0.0, 0.0, 0.0, 0.0]
  SDPA, MATH                     [0.0, 0.0, 0.0, 0.0]
```

The kernel launch counts say what fusion is: the textbook version launches separate kernels for the matmul, the scaling, the softmax and the second matmul, and `scaled_dot_product_attention` launches one `fmha_cutlassF_f16_aligned_64x64_rf_sm80` kernel for the whole attention (the two other launches are small fill kernels). The table shows how a "FlashAttention is enabled" assumption fails quietly. On this machine the FlashAttention backend refuses every call, the memory-efficient backend accepts all five, the cuDNN backend refuses FP32 and head dimension 256, and the MATH backend (the textbook computation in PyTorch operations, which materialises $S$) accepts everything. The documentation says the function picks an implementation from the inputs and, when a requested fused kernel cannot run, issues a warning with the reasons. A call that lands on MATH raises no error, and shows up as a memory blow-up. The last block is a hand-written pitfall. A row with no allowed key gives NaN in the textbook version, because `softmax` of a row of $-\infty$ is $0/0$, while the library kernels in this torch version return zeros (the documentation page does not say what a fully masked row returns, so this is an observation about this version, not a promise). Lab Step 4 reproduces the same failure in the online softmax and fixes it.

---

## Going deeper

**Why a constant factor is enough to matter.** Theorem 2's saving is $M / d^2$ in HBM accesses. With $d = 64$ and $M = 50{,}000$ elements it is about 12x; the counted forward traffic in Program 2 shows 4x because the standard algorithm's four $N^2$ terms and the tiled algorithm's re-reads of $Q$, $O$, $\ell$ and $m$ for every $K$ block are both counted. Lab Step 2 sweeps $M$: the tiled version overtakes the textbook one from $M \approx 12{,}500$ elements (24.5 KiB in FP16), is 4x better at 50,000, 7x at 100,000 and 25x at 400,000. This is why the tile sizes of real kernels are tuned to the GPU's shared-memory size, and why a better kernel can be faster than a worse one with identical FLOPs. The paper's Figure 2 (middle) measures the same effect on an A100: larger blocks mean fewer HBM accesses and shorter runtime, "up to a point", because beyond a block size of 256 the runtime is limited by other things and larger blocks no longer fit.

**Recomputation is the opposite of a trade-off here.** Gradient checkpointing normally trades speed for memory. The paper says that in FlashAttention the recomputation of $S$ and $P$ in the backward pass costs more FLOPs yet speeds the backward pass up, because the traffic saved is worth more than the arithmetic added. FlashAttention-2 simplifies the stored statistics to the row log-sum-exp $L = m + \log \ell$, so the extra memory is one number per row.

**Causal masking and block skipping.** In decoder-only models a query may not see later keys. A tile whose keys all come after its queries is entirely masked and can be skipped, which roughly halves the work for long sequences; Lab Step 3 counts the skipped tiles (47% at $N = 128$ with blocks of 8) and checks that the result still equals the textbook causal attention.

**Where the bytes go in serving.** FlashAttention solves the *score matrix* problem. At serving time the next large attention cost is the key-value cache, which grows linearly with the context and is stored for every layer; that is a separate memory (see Modules 04 and 05). GQA, as in the key/value head counts printed above, shrinks the cache but not $S$.

**What this lesson did not measure.** No FlashAttention kernel ran on this machine, so every FlashAttention speed figure in this lesson is quoted from the papers (with table numbers), not measured. The measured results are for the memory-efficient fused kernel on a laptop GPU.

---

## Hands-on lab: online softmax, traffic against fast-memory size, causal tiles, and the empty row

**Goal.** By the end you will have hand-traced the online softmax update, measured how the HBM traffic of the tiled algorithm depends on the on-chip memory size, run the causal version of the tile loop and counted the skipped tiles, and reproduced and fixed the NaN of a fully masked row. All four steps are standard-library Python (Run button).

### Step 1: online softmax by hand

Logits $[2, 1, 3, 0.5, 4, 1]$ arrive two at a time.

```python
import math

# Step 1: online softmax by hand. Logits [2, 1, 3, 0.5, 4, 1] arrive two at a time. Keep (m, d): the maximum so far
# and the sum of exp(x - m) so far. When the maximum rises, the old sum is multiplied by exp(m_old - m_new).
x = [2.0, 1.0, 3.0, 0.5, 4.0, 1.0]
m, d = -math.inf, 0.0
print(f"{'after':>12} {'chunk max':>10} {'m':>5} {'rescale exp(m_old - m_new)':>28} {'d':>10}")
for lo in range(0, len(x), 2):
    c = x[lo:lo + 2]
    m_new = max(m, max(c))
    scale = math.exp(m - m_new)                       # 1.0 when the maximum did not rise, 0.0 on the first chunk
    d = d * scale + sum(math.exp(v - m_new) for v in c)
    m = m_new
    print(f"{'chunk ' + str(lo // 2 + 1):>12} {max(c):>10} {m:>5} {scale:>28.4f} {d:>10.4f}")
two_pass = sum(math.exp(v - max(x)) for v in x)
print(f"\ntwo-pass sum with the true maximum {max(x)}: {two_pass:.4f}   softmax = {[round(math.exp(v - m) / d, 4) for v in x]}")
```

**Output:**

```text
       after  chunk max     m   rescale exp(m_old - m_new)          d
     chunk 1        2.0   2.0                       0.0000     1.3679
     chunk 2        3.0   3.0                       0.3679     1.5853
     chunk 3        4.0   4.0                       0.3679     1.6330

two-pass sum with the true maximum 4.0: 1.6330   softmax = [0.0829, 0.0305, 0.2253, 0.0185, 0.6124, 0.0305]
```

After chunk 1 the maximum is 2 and the sum is $e^0 + e^{-1} = 1.3679$. Chunk 2 has a 3, so the maximum rises by 1 and the old sum is multiplied by $e^{-1} = 0.3679$ before the new chunk's terms ($e^{0} + e^{-2.5}$) are added, giving 1.5853. Chunk 3 raises the maximum to 4 and rescales again. The final $d = 1.6330$ equals the two-pass sum computed with the true maximum 4.0.

### Step 2: how much does the on-chip memory matter?

```python
import math

# Step 2: HBM traffic of Algorithm 1 as the on-chip memory M (and so the block size) grows. N = 4,096, d = 64.
def count_flash(N, d, M):
    Bc = math.ceil(M / (4 * d)); Br = min(Bc, d)
    Tc, Tr = math.ceil(N / Bc), math.ceil(N / Br)
    return Bc, Br, Tc * 2 * Bc * d + Tc * Tr * Br * (3 * d + 4)

N, d = 4096, 64
naive = 4 * N * N + 4 * N * d
print(f"naive attention moves {naive:,} elements\n")
print(f"{'M (elements)':>13} {'Bc':>5} {'Br':>4} {'flash moves':>13} {'vs naive':>9}")
for M in (4_000, 10_000, 25_000, 50_000, 100_000, 400_000, 1_600_000):
    Bc, Br, moved = count_flash(N, d, M)
    print(f"{M:>13,} {Bc:>5} {Br:>4} {moved:>13,} {moved / naive:>8.2f}x")
M = 1
while count_flash(N, d, M)[2] >= naive:
    M += 1
print(f"\nsmallest M at which flash moves fewer elements than naive: {M:,} elements ({M * 2 / 1024:.1f} KiB in fp16)")
```

**Output:**

```text
naive attention moves 68,157,440 elements

 M (elements)    Bc   Br   flash moves  vs naive
        4,000    16   16   206,045,184     3.02x
       10,000    40   40    83,701,920     1.23x
       25,000    98   64    34,245,120     0.50x
       50,000   196   64    17,385,984     0.26x
      100,000   391   64     9,381,504     0.14x
      400,000  1563   64     3,008,640     0.04x
    1,600,000  6250   64     1,602,816     0.02x

smallest M at which flash moves fewer elements than naive: 12,545 elements (24.5 KiB in fp16)
```

With $M = 4{,}000$ elements the tiles are $16 \times 16$ and the tiled algorithm moves three times *more* than the textbook one (it re-reads $Q$ and $O$ for every $K$ block). Around $M = 12{,}545$ it breaks even, and from there the traffic falls roughly as $1/M$ until $B_r$ stops growing (it is capped at $d = 64$): 0.26x at 50,000, 0.14x at 100,000, 0.02x at 1.6 million. FlashAttention is an algorithm for a fast memory that is big enough, and the number is small: 24.5 KiB in FP16.

### Change one thing and predict

Set `N, d = 16384, 64` in `lab_b.py`. **Before you run it**, predict the break-even $M$. Will it be about 12,500 again, 4x larger, or 16x larger?

<details>
<summary>Answer</summary>

About 12,500 again. Both algorithms' traffic is quadratic in $N$ (Program 2's last line: x3.98 and x3.97 for a doubling), so their ratio, and with it the break-even $M$, hardly depends on $N$. Running it prints 12,545 for $N = 16{,}384$, the same value as for 4,096, against 12,289 for $N = 1{,}024$. What matters is $d^2 / M$, not $N$.
</details>

### Step 3: causal masking and skipped tiles

```python
import math
import random

# Step 3: causal masking in the tiled algorithm. A tile whose keys all come after its queries is entirely masked,
# so it can be skipped. Compare with the textbook causal attention and count the tiles.
def flash_causal(Q, K, V, Bc, Br):
    N, d = len(Q), len(Q[0])
    O, l, m = [[0.0] * d for _ in range(N)], [0.0] * N, [-math.inf] * N
    done = skipped = 0
    for j0 in range(0, N, Bc):
        for i0 in range(0, N, Br):
            if j0 > min(i0 + Br, N) - 1:                     # every key index in the tile is above every query index
                skipped += 1
                continue
            done += 1
            for i in range(i0, min(i0 + Br, N)):
                js = [j for j in range(j0, min(j0 + Bc, N)) if j <= i]          # causal mask inside the tile
                if not js:
                    continue
                s = [sum(a * b for a, b in zip(Q[i], K[j])) / math.sqrt(d) for j in js]
                m_t = max(s)
                p = [math.exp(v - m_t) for v in s]
                m_new = max(m[i], m_t)
                l_new = math.exp(m[i] - m_new) * l[i] + math.exp(m_t - m_new) * sum(p)
                O[i] = [(l[i] * math.exp(m[i] - m_new) * O[i][t] + math.exp(m_t - m_new) * sum(pj * V[j][t] for pj, j in zip(p, js))) / l_new for t in range(d)]
                l[i], m[i] = l_new, m_new
    return O, done, skipped

def naive_causal(Q, K, V):
    N, d = len(Q), len(Q[0])
    O = []
    for i in range(N):
        s = [sum(a * b for a, b in zip(Q[i], K[j])) / math.sqrt(d) for j in range(i + 1)]
        mx = max(s); e = [math.exp(v - mx) for v in s]; z = sum(e)
        O.append([sum(e[j] / z * V[j][t] for j in range(i + 1)) for t in range(d)])
    return O

random.seed(1)
d = 8
for N, B in ((32, 8), (64, 8), (128, 8)):
    Q, K, V = ([[random.gauss(0, 1) for _ in range(d)] for _ in range(N)] for _ in range(3))
    O, done, skipped = flash_causal(Q, K, V, B, B)
    diff = max(abs(a - b) for ra, rb in zip(O, naive_causal(Q, K, V)) for a, b in zip(ra, rb))
    print(f"N = {N:>3}, block {B}: tiles computed {done:>3}, skipped {skipped:>3} ({100 * skipped / (done + skipped):.0f}% of {done + skipped}); max difference from naive causal {diff:.1e}")
```

**Output:**

```text
N =  32, block 8: tiles computed  10, skipped   6 (38% of 16); max difference from naive causal 2.2e-16
N =  64, block 8: tiles computed  36, skipped  28 (44% of 64); max difference from naive causal 3.3e-16
N = 128, block 8: tiles computed 136, skipped 120 (47% of 256); max difference from naive causal 2.2e-16
```

The tiled algorithm gives the same output as the textbook causal attention (differences of $10^{-16}$) while skipping the tiles that lie wholly above the diagonal: 38% of 16 tiles at $N = 32$, 47% of 256 at $N = 128$, approaching one half as the number of tiles grows (the tiles that straddle the diagonal are still computed and masked inside).

### Step 4: a row in which every key is masked

```python
import math

# Step 4: a row in which every key is masked. In the online update the running maximum starts at -inf, and
# exp(-inf - (-inf)) is exp(nan): the row turns into NaN. The fix is one guard.
def online_row(scores, guard):
    m, d = -math.inf, 0.0
    for c in (scores[:2], scores[2:]):
        m_new = max(m, max(c))
        if guard and m_new == -math.inf:                 # nothing unmasked has been seen yet: keep the state, add nothing
            continue
        d = d * math.exp(m - m_new) + sum(math.exp(v - m_new) for v in c)
        m = m_new
    if guard and d == 0.0:
        return [0.0] * len(scores)                       # same convention as the library kernels: a fully masked row gives zeros
    return [math.exp(v - m) / d if d == d and d != 0 else math.nan for v in scores]

normal = [0.5, -1.0, 2.0, 0.0]
masked = [-math.inf] * 4
half = [-math.inf, -math.inf, 1.0, 2.0]
for name, row in (("ordinary row", normal), ("first half masked", half), ("all masked", masked)):
    try:
        a = [round(v, 4) for v in online_row(row, guard=False)]
    except ValueError as e:
        a = f"error: {e}"
    print(f"{name:<18} no guard: {a}   guard: {[round(v, 4) for v in online_row(row, guard=True)]}")
```

**Output:**

```text
ordinary row       no guard: [0.1584, 0.0354, 0.7101, 0.0961]   guard: [0.1584, 0.0354, 0.7101, 0.0961]
first half masked  no guard: [nan, nan, nan, nan]   guard: [0.0, 0.0, 0.2689, 0.7311]
all masked         no guard: [nan, nan, nan, nan]   guard: [0.0, 0.0, 0.0, 0.0]
```

The online update starts with $m = -\infty$. If the first chunk is entirely masked, $m_{new}$ is still $-\infty$ and the rescale factor $e^{m - m_{new}} = e^{-\infty - (-\infty)} = e^{\mathrm{nan}}$ is NaN, which then poisons the sum for the whole row, *even when later chunks hold real values* (the "first half masked" row). The guard skips chunks until something is unmasked and returns zeros if nothing ever is, the convention the library kernels follow in the output above.

### Stretch

Extend `flash_forward.py` with the backward pass. Store only $O$ and the row log-sum-exp $L = m + \log \ell$ from the forward pass; in the backward pass recompute each tile of $P$ as $\exp(S_{ij} - L_i)$ on chip, and compute the gradients of $Q$, $K$ and $V$. Check them against the gradient of the textbook version computed with finite differences. No solution is given.

### What you should have noticed

Every number in this module is about *movement*, not arithmetic: the FLOPs were identical in both versions, the output was identical to $10^{-16}$, and the savings came from where the intermediate lived. The saving needs two ingredients that fit together: a softmax that can be updated one tile at a time, and a fast memory big enough to hold a tile. Remove either (Step 1 without the rescale, Step 2 with a small $M$) and the advantage disappears.

---

## 7. Operational Validation Checkpoints

<details>
<summary><b>Scenario 1: A service runs out of GPU memory on long prompts, and the failing allocation is the size of the sequence length squared times the head count times 2 bytes. What do you check, and what do you change?</b></summary>

**Analysis:** An allocation of $H \times N^2 \times 2$ bytes is the score matrix of a textbook (or MATH-backend) attention: at $N = 8{,}192$ with 8 heads it is exactly the 1,024 MiB of the measurement above. The fused kernel's footprint at the same size was 8 MiB. **Check to run:** profile one attention call and read the kernel names (a single `fmha_cutlassF` or flash kernel against separate `gemm` and `softmax` kernels), and call `F.scaled_dot_product_attention` under `sdpa_kernel(...)` for each backend to see which one your dtype, mask and head dimension are accepted by. **Change:** use the fused call with a supported dtype (FP16 or BF16), a built-in mask argument (`is_causal=True`) and a supported head size, rather than building the mask and softmax by hand.
</details>

<details>
<summary><b>Scenario 2: A hand-written attention kernel returns NaN for some batch rows, only on inputs with padding at the start of the sequence. What is the mechanism and the one-line fix?</b></summary>

**Analysis:** A query that may attend to no key (for example a left-padded position) gives a row of $-\infty$ scores. A textbook softmax computes $0/0$, and an online softmax computes $e^{-\infty - (-\infty)}$: both are NaN (Lab Step 4 and the `masked_fill + softmax` line of the `torch_sdpa_which.py` output). The library kernel in this torch version returns zeros for that row. **Check to run:** build the smallest input with one fully masked row and print its output row for your kernel and for the library call. **Fix:** guard the update so that a chunk with $m_{new} = -\infty$ adds nothing, and return zeros (or whatever the model expects) if the denominator stays 0.
</details>

<details>
<summary><b>Scenario 3: Memory use jumped after a refactor that changed the model's dtype to FP32 for debugging, even though the code still calls <code>scaled_dot_product_attention</code>. Why?</b></summary>

**Analysis:** The fused backends accept a limited set of dtypes, masks and head sizes. On this machine the table above shows `fp32` refused by the cuDNN backend and `head dim 256` refused too, and the FlashAttention backend refused every call. A call that no fused backend accepts falls through to the MATH backend, which materialises $S$ and $P$, so the memory behaves as in the textbook column. **Check to run:** the backend table from `torch_sdpa_which.py` for your exact call, and a memory measurement for the two dtypes. **Fix:** keep attention in FP16 or BF16 (Module 07's autocast does this) or choose shapes the fused kernel supports.
</details>

---

## Key takeaways

- **What makes standard attention slow and large?** It writes the N x N score matrix S and probability matrix P to HBM and reads them back, about 4N^2 element accesses and 2N^2 stored numbers, and its three steps do 62, 1.2 and 62 FLOPs per byte against the A100's break-even of 153, so memory traffic is the limit.
- **What does FlashAttention change?** It computes tiles of S in on-chip SRAM and combines them with an online softmax, so S and P are never written to HBM: extra memory falls from 2N^2 to 2N numbers (65,536 against 2,147,483,648 at N = 32,768) with identical output.
- **What is the online softmax update?** Keep a running maximum m and running sum d; for a new chunk set m_new = max(m, chunk max) and d = d * exp(m - m_new) + the chunk's sum of exp(x - m_new); without the rescale factor the answer is silently wrong (sum 6.5702 instead of 2.2628 in Program 1).
- **What does FlashAttention not change?** The result (exact to rounding), the matmul FLOPs (4N^2 d, 43,808 in both versions for N = 37) and the quadratic growth: its HBM traffic is still about 4x larger per doubling of N, while its extra memory is linear.
- **How much traffic does it save?** Theorem 2 gives a factor of about M / d^2; counted for the forward pass the tiled version moved 0.26x as many elements as the textbook one at M = 50,000, broke even at about M = 12,500 and fell to 0.14x at M = 100,000.
- **Why recompute S and P in the backward pass?** Storing P would bring back the N^2 memory, so FlashAttention keeps O and the row statistics and recomputes tiles on chip; the paper reports 75.2 GFLOPs against 66.6 but 4.4 GB of HBM traffic against 40.3 GB and 7.3 ms against 41.7 ms in its Figure 2 case.
- **How do you check that a fused kernel really ran?** Profile the call and read the kernel names, and try each `sdpa_kernel` backend: on this machine the FlashAttention backend printed `No available kernel` and the memory-efficient kernel ran, using 8 MiB at N = 8,192 against 2,056 MiB for the textbook code.
- **What is the failure of a fully masked row?** A row of minus infinity gives 0/0 in a textbook softmax and exp of NaN in an online softmax; the update needs a guard that skips chunks with m_new equal to minus infinity.

## Glossary: terms in one line

- **HBM**: the large off-chip GPU memory (the VRAM) where weights, the KV cache and any N x N matrix live.
- **SRAM (on-chip memory)**: the small fast memory (registers, shared memory) a kernel can work in; about 20 MB in total on an A100 according to the paper.
- **memory-bound**: limited by the speed of moving data rather than by arithmetic; a step with fewer FLOPs per byte than the machine's ratio is memory-bound.
- **arithmetic intensity**: FLOPs performed per byte moved to or from memory.
- **tiling**: splitting a computation into blocks small enough to fit in fast memory and processing them one at a time.
- **online softmax**: a softmax computed in one pass with a running maximum and sum, rescaled when the maximum rises.
- **kernel fusion**: running several operations in one GPU kernel so intermediates are never written to HBM.
- **recomputation**: recalculating an intermediate from stored inputs in the backward pass instead of storing it.
- **log-sum-exp**: L = m + log(l), the one number per row from which a tile of the probabilities can be rebuilt as exp(S - L).
- **SDPA backend**: one of the implementations behind `scaled_dot_product_attention` (FlashAttention, memory-efficient, cuDNN, math) chosen by dtype, mask and shape.

---

## Further Reading & Sources

All of these were opened on 2026-12-24 for this lesson.

- [FlashAttention: Fast and Memory-Efficient Exact Attention with IO-Awareness (Dao, Fu, Ermon, Rudra, Re, 2022)](https://arxiv.org/abs/2205.14135): Algorithm 0 and Algorithm 1, Theorems 1 and 2, Proposition 3, Figure 1 (memory hierarchy), Figure 2 (HBM accesses and runtime), Tables 1 to 4.
- [FlashAttention-2: Faster Attention with Better Parallelism and Work Partitioning (Dao, 2023)](https://arxiv.org/abs/2307.08691): the abstract's three changes, Section 3.1 on non-matmul FLOPs, Table 1 (GPT-style training speed).
- [Online normalizer calculation for softmax (Milakov, Gimelshein, 2018)](https://arxiv.org/abs/1805.02867): the one-pass normalizer, memory accesses per element (4 to 3), up to 1.3x for softmax.
- [NVIDIA A100 Tensor Core GPU data sheet (Jun 2021)](https://www.nvidia.com/content/dam/en-zz/Solutions/Data-Center/a100/pdf/nvidia-a100-datasheet-us-nvidia-1758950-r4-web.pdf): 312 TFLOPS FP16/BF16 Tensor Core (dense) and 2,039 GB/s for the 80 GB SXM part.
- [Mistral-7B-v0.1](https://huggingface.co/mistralai/Mistral-7B-v0.1) and [Qwen2.5-7B](https://huggingface.co/Qwen/Qwen2.5-7B) on the Hugging Face Hub: `config.json` files read on 2026-12-24.
- [PyTorch: `torch.nn.functional.scaled_dot_product_attention` (version 2.16)](https://docs.pytorch.org/docs/2.16/generated/torch.nn.functional.scaled_dot_product_attention.html): the implementations behind the function, automatic selection, and the `sdpa_kernel()` override used in the CLI programs.

## Next

Continue the video series with [PagedAttention](../../14-inference-and-serving-vllm/07-pagedattention/README.md). How do you store a growing KV cache when different requests finish at different times?

[Module 09: Data Parallelism](../09-data-parallelism/README.md)
