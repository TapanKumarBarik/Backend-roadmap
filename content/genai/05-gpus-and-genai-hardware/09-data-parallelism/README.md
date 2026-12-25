# Module 09: Data Parallelism

> **Difficulty**: Intermediate | **Estimated Time**: 55m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Data Parallelism**
> **Copy the whole model to every GPU, give each GPU a different slice of the batch, and average the gradients before anyone updates.** Because the average of the slices' gradients is the gradient of the whole batch, every GPU makes the same update and the copies stay identical. Data parallelism scales the *batch*, not the *model*: each GPU still holds all 16 bytes per parameter of model states, and each step moves about two gradient-sizes of data per GPU, whatever the number of GPUs.

---

## 1. The question this lesson answers

One GPU is too slow for a big training run, so you add GPUs. The simplest way to use them is to run the same model on all of them over different data. This module answers three connected questions: **why does averaging gradients give the same result as one big batch, what does the averaging cost in bytes and time, and what is the one thing data parallelism cannot do?**

After this module you will be able to:

- Show that data-parallel training with the gradient mean equals single-process training on the whole batch, and name the three ways the equality is broken in practice (sum instead of mean, uneven shards, padded samplers).
- Explain the ring all-reduce, derive that each GPU sends $2(P-1)/P$ times the gradient size, and compute the bytes for a real model from its safetensors index.
- Describe what PyTorch's `DistributedDataParallel` does beyond that: broadcast at construction, gradient buckets, overlap of communication with the backward pass, and `no_sync()` for accumulation.
- Estimate when communication hides behind compute and when it does not, with every assumed input labelled.
- State the memory limit: why a model whose training states do not fit on one GPU does not fit on any number of data-parallel GPUs.

Code in this lesson was run on 2026-12-24. Pure-Python programs use only the standard library (Run button). The PyTorch program starts two processes on this machine's CPU and connects them with the `gloo` backend, because this laptop has one GPU and the NCCL backend (the one for multiple GPUs) is not in the Windows build of PyTorch used here. It was torch 2.14.1; its outputs are pasted from the run.

---

## 2. Visual Mental Models

### One data-parallel step

All replicas start the step with identical weights and finish it with identical weights. The only communication is the gradient all-reduce.

```mermaid
flowchart TD
    B["Global batch of 64"] -- split --> S1["GPU 0: 32 samples"]
    B -- split --> S2["GPU 1: 32 samples"]
    S1 --> G1["Forward + backward<br/>local gradient"]
    S2 --> G2["Forward + backward<br/>local gradient"]
    G1 --> AR["All-reduce: average<br/>the two gradients"]
    G2 --> AR
    AR --> U["Every GPU applies the<br/>same update to its copy"]
```

### The ring all-reduce

The GPUs are arranged in a ring. The gradient is cut into one chunk per GPU. In the first phase (reduce-scatter) each chunk travels around the ring collecting a partial sum, so that each GPU ends up owning the finished sum of one chunk. In the second phase (all-gather) the finished chunks travel around once more so everybody has all of them. Every link carries one chunk at a time in both phases, so no GPU is a bottleneck.

```mermaid
flowchart TD
    R0["GPU 0"] -- chunk --> R1["GPU 1"]
    R1 -- chunk --> R2["GPU 2"]
    R2 -- chunk --> R3["GPU 3"]
    R3 -- chunk --> R0
```

### Communication hidden behind the backward pass

The backward pass produces gradients layer by layer, last layer first. DDP groups them into buckets and starts the all-reduce of a bucket as soon as its gradients exist, while the backward pass continues on earlier layers:

```text
  backward compute:   [ layer 6 ][ layer 5 ][ layer 4 ][ layer 3 ][ layer 2 ][ layer 1 ]
  network:                      [ bucket A ][ bucket B  ][ bucket C ]  [ rest ]
                                                                        ^ the part that is NOT hidden
  the step ends when the last bucket has been all-reduced
```

If the network keeps up with the backward pass, only the last bucket's transfer is exposed. If it does not, the gradient sync becomes the step time.

---

## 3. The Mechanics

### What data parallelism is

The ZeRO paper (Rajbhandari et al., 2020, [arXiv:1910.02054](https://arxiv.org/abs/1910.02054), Section 2.1) puts it in four sentences: "In DP, model parameters are replicated on each device. At each step, a mini-batch is divided evenly across all the data parallel processes, such that each process executes the forward and backward propagation on a different subset of data samples, and uses averaged gradients across processes to update the model locally." The PyTorch DDP paper (Li et al., 2020, [arXiv:2006.15704](https://arxiv.org/abs/2006.15704)) describes the same thing as replicating the model on every computational resource, generating gradients independently and communicating those gradients at each iteration "to keep model replicas consistent".

### Why averaging is exact

Let the loss on a global batch of $n$ samples be the mean of the per-sample losses, and split the batch into $P$ shards of $n/P$ samples. The gradient of the mean over the whole batch is the mean of the gradients of the shard means:

$$\nabla \frac{1}{n}\sum_{i=1}^{n} \ell_i = \frac{1}{P} \sum_{p=1}^{P} \nabla \left( \frac{P}{n} \sum_{i \in \text{shard } p} \ell_i \right).$$

So if every worker computes the gradient of *its own mean loss* and the all-reduce takes the mean, the result is the full-batch gradient, bit for bit up to floating-point addition order. Program 1 checks it for 2, 4 and 8 workers (differences of $10^{-15}$), and a 40-step training run with 4 workers gives the same weights as one worker.

Three common mistakes break the equality, and Program 1 and the lab reproduce each:

1. **Sum instead of mean.** An all-reduce sums by default. Summing $K$ shard gradients is $K$ times the gradient, which behaves as a learning rate $K$ times larger. The lab finds the exact point where this turns stable training into divergence.
2. **Uneven shards.** The mean of the shard means equals the full mean only if the shards have equal size. With 10 samples on 4 workers (3, 3, 2, 2) the unweighted mean of means is off by 0.24 in the first-layer gradient of the toy model; weighting each shard by its size fixes it.
3. **Padding.** A distributed sampler must give every rank the same number of samples, so when the dataset size does not divide evenly it repeats samples. Training does not mind. Evaluation does: the repeated sample counts twice in a summed metric (lab Step 3).

### What the all-reduce costs

A gradient of $G$ bytes must be summed across $P$ GPUs. A naive scheme (everyone sends to GPU 0, which adds and sends back) makes GPU 0 receive $(P-1)G$ and send $(P-1)G$ bytes: a bottleneck that grows with $P$. The **ring all-reduce** has every GPU send and receive $2(P-1)/P \cdot G$ bytes, which is under $2G$ for any $P$ and nearly independent of it: 1.0 $G$ for 2 GPUs, 1.75 $G$ for 8, 1.9688 $G$ for 64, 1.998 $G$ for 1,024. Program 2 implements it, checks the sum on every rank, and counts the numbers each rank sends. The phases are called reduce-scatter and all-gather; ZeRO in Module 11 uses each of them separately.

Where $G$ is the size of the gradients: 2 bytes per parameter for BF16 gradients, 4 for FP32. For a 7,241,732,096-parameter model, $G$ = 14.48 GB in BF16, and an 8-GPU ring moves 25.35 GB per GPU per step.

The time this takes is at least the bytes divided by the bandwidth the link really delivers. NVIDIA's A100 data sheet (June 2021 edition) lists NVLink at 600 GB/s and PCIe Gen4 at 64 GB/s. Taking those listed rates as ceilings, the 8-GPU all-reduce of a 7B model's BF16 gradients takes at least 42 ms over NVLink and 396 ms over PCIe. Real transfers are slower, so these are lower bounds, and Program 2 prints them.

### What DDP adds around the all-reduce

The DDP paper's Section 3 and 4 describe what the PyTorch implementation does:

- **Construction.** The constructor broadcasts the model state from one process to all others, so replicas start identical (Algorithm 1 of the paper; the PyTorch documentation calls the option `init_sync`, default `True`). Program 5 shows two ranks starting with parameter sums 1.6482 and $-8.0738$ and ending with 1.6482 on both. After that, parameters are never broadcast again (the documentation says so): the replicas stay identical only because every one of them applies the same update from the same averaged gradient. Model buffers (batch-norm statistics, for example) are different: rank 0's are broadcast before each forward pass (Section 4.1).
- **Gradient bucketing.** All-reducing every parameter separately wastes the network on small messages; waiting for all gradients wastes the overlap. DDP packs gradients into buckets, 25 MB by default in the paper (the current documentation says 25 MiB for `bucket_cap_mb=None`). "Bucket size is the key trade-off", Section 4.2 says, and it advises measuring the effect for your application.
- **Overlap.** Autograd hooks launch a bucket's all-reduce as soon as every gradient in it is ready, while the backward pass continues (Section 3.2.3).
- **Skipping synchronisation.** `no_sync()` disables the hooks, so micro-batches can accumulate gradients locally, and "the first backward pass out of the context will synchronize the accumulated gradients altogether" (Section 3.2.4). The lab's Program 5 counts 4 all-reduces for 4 micro-batches under plain DDP and 1 with `no_sync()`.

### What the DDP paper measured

Section 5.3 reports per-iteration latency of ResNet50 and BERT on up to 256 GPUs in a shared cluster. With NCCL, 256 GPUs made each iteration about 100% slower than local training for ResNet50 ("100% slow down in each iteration compared to local training", which the paper reads as a scaling factor of $256 \times 50\% = 128$); with Gloo the slowdown was about 3x for ResNet and 6x for BERT, and the paper concludes that with Gloo "the network is the bottleneck resource". Skipping gradient synchronisation (reducing every 8 iterations) gave ResNet50 speed-ups of 38% with NCCL and 57% with Gloo at 256 GPUs. The abstract's claim is conditional: "when configured appropriately" the module attains near-linear scalability using 256 GPUs. Figure 11 of the paper also shows that with a larger batch and no synchronisation, the final training loss was hurt, because more gradients accumulate between optimiser steps, "which implicitly requires using a smaller learning rate".

### The memory limit

Replication is the weakness. The ZeRO paper (Section 3.1) counts the model states of mixed-precision Adam as $2 + 2 + K$ bytes per parameter with $K = 12$ (16-bit weights, 16-bit gradients, and FP32 weights, momentum and variance): 16 bytes, so "a model such as GPT-2 with 1.5 Billion parameters" needs "at least 24 GB". Every data-parallel GPU holds all of it. Program 3 computes it: a 7,241,732,096-parameter model needs 107.9 GiB per GPU whether there are 8 GPUs or 512, and the states alone limit a single 80 GiB GPU to 5.37 billion parameters. This is the problem that Modules 10 and 11 attack: split the model across GPUs (tensor and pipeline parallelism) or split the states (ZeRO).

---

## 4. Worked Example

> [!NOTE]
> **Constructed, not a real incident.** The scenario and its inputs are invented to show how the numbers combine. The gradient size comes from the real safetensors index of Mistral-7B-v0.1 (read in the CLI section). Bandwidths and compute times marked "assumed" are assumptions, not measurements.

**Setup.** A team wants to train a 7,241,732,096-parameter model on 8 GPUs with data parallelism, BF16 gradients, an assumed 1.0 s of compute per micro-batch per GPU.

**Does it fit?** Model states are 16 bytes per parameter: 107.9 GiB per GPU. An 80 GiB GPU cannot hold that before a single activation is stored. So the answer to the first question is no, and no choice of $P$ changes it (Program 3). Plain data parallelism is for models whose states fit: GPT-2's 1.5B parameters need 22.4 GiB.

**Suppose it did fit (say, after Module 11's ZeRO, which keeps the same communication pattern).** Then each step all-reduces $G$ = 14.48 GB. With 8 GPUs, each sends $2 \times 7/8 \times 14.48$ = 25.35 GB. At the 600 GB/s NVLink figure the transfer takes at least 42 ms and over PCIe at 64 GB/s at least 396 ms. With 64 GPUs: 28.51 GB, 47.5 ms and 445.5 ms: going from 8 to 64 GPUs raised the per-GPU traffic by 12%. That is why data parallelism *weak-scales* so well: each GPU's communication barely grows with $P$.

**Does the communication hide?** Program 4 models it. With the backward pass taking 2/3 of the compute time (backward does about twice the FLOPs of forward), at most $2/3 \times T$ of the communication can be hidden. For $T = 1.0$ s and an assumed per-GPU all-reduce bandwidth of 25 GB/s, the 8-GPU all-reduce takes 1.01 s, only 0.67 s of which can be hidden: efficiency 74% with overlap, 50% without. At an assumed 100 GB/s the communication fits in the window and the model gives 100%. The conclusion that does not depend on the assumed numbers: the efficiency is set by the ratio of the communication time to $2/3$ of a micro-batch's compute time, and that ratio is moved by the bandwidth you have, the compute per micro-batch you give each GPU, and the number of micro-batches you accumulate between syncs.

**Strong scaling is the harder case.** If the global batch is fixed and GPUs are added, each GPU's compute shrinks as $1/P$ while its communication stays about the same, so a sufficiently large $P$ always exposes the communication. In Program 4, with an assumed 25 GB/s, efficiency is 100% from 8 to 64 GPUs and falls to 67% at 128 and 38% at 256.

---

## 5. Runnable Python Example

Four pure-Python programs (Run button). Outputs were pasted from a run on 2026-12-24.

### Program 1: data-parallel gradients equal the full-batch gradient, and three ways to break that

The model is $y = w \cdot x$ with 3 weights, so every number can be checked by hand. The program shards a batch of 64 over 2, 4 and 8 workers, averages their gradients, compares with the full-batch gradient, then trains with 1 and 4 workers, then breaks the equality three ways (sum instead of mean, and the mean of the shard means with uneven shards).

```python
import random

# Data parallelism on a model you can read: y = w . x with 3 weights, squared error. Each "worker" gets a shard of the
# batch, computes the gradient of the MEAN loss over its own shard, and the workers average their gradients (an all-reduce
# with a mean). That average is the gradient of the mean loss over the whole batch.
random.seed(0)
D = 3
w_true = [1.5, -2.0, 0.5]
X = [[random.gauss(0, 1) for _ in range(D)] for _ in range(64)]
Y = [sum(a * b for a, b in zip(x, w_true)) + random.gauss(0, 0.1) for x in X]

def grad(w, rows):
    """Gradient of the mean squared error over `rows`, a list of (x, y) pairs."""
    g = [0.0] * D
    for x, y in rows:
        r = sum(a * b for a, b in zip(x, w)) - y
        for j in range(D):
            g[j] += 2 * r * x[j] / len(rows)
    return g

def shards(rows, k):
    """Split into k shards of (nearly) equal size, the way a data-parallel sampler does."""
    n = len(rows)
    sizes = [n // k + (1 if i < n % k else 0) for i in range(k)]
    out, lo = [], 0
    for s in sizes:
        out.append(rows[lo:lo + s]); lo += s
    return out

data = list(zip(X, Y))
w0 = [0.0] * D
g_full = grad(w0, data)
print("gradient on the full batch of 64:", [round(v, 6) for v in g_full])
for k in (2, 4, 8):
    locals_ = [grad(w0, s) for s in shards(data, k)]
    avg = [sum(g[j] for g in locals_) / k for j in range(D)]
    print(f"{k} workers, averaged             :", [round(v, 6) for v in avg], f"  max difference {max(abs(a - b) for a, b in zip(avg, g_full)):.1e}")

# Whole training runs: 1 worker with the full batch, 4 workers with a quarter each. Same learning rate, same steps.
def train(k, steps=40, lr=0.1, reduce="mean"):
    w = list(w0)
    for _ in range(steps):
        gs = [grad(w, s) for s in shards(data, k)]
        g = [sum(x[j] for x in gs) / (k if reduce == "mean" else 1) for j in range(D)]
        w = [a - lr * b for a, b in zip(w, g)]
    return w

w1, w4 = train(1), train(4)
print(f"\nafter 40 steps: 1 worker {[round(v, 6) for v in w1]}")
print(f"                4 workers {[round(v, 6) for v in w4]}   max difference {max(abs(a - b) for a, b in zip(w1, w4)):.1e}")

# Two ways to get it wrong.
wsum = train(8, reduce="sum")
print(f"\nall-reduce SUM instead of mean with 8 workers (the learning rate is silently 8x): weights {[f'{v:.3g}' for v in wsum]}")
print(f"   (true weights {w_true}); loss on the data = {sum((sum(a * b for a, b in zip(x, wsum)) - y) ** 2 for x, y in data) / len(data):.3g}")

batch = data[:10]
parts = shards(batch, 4)
means = [grad(w0, s) for s in parts]
naive = [sum(m[j] for m in means) / 4 for j in range(D)]
weighted = [sum(len(s) * m[j] for s, m in zip(parts, means)) / len(batch) for j in range(D)]
true = grad(w0, batch)
print(f"\nbatch of 10 on 4 workers, shard sizes {[len(s) for s in parts]}")
print(f"   true gradient               {[round(v, 5) for v in true]}")
print(f"   mean of the shard means     {[round(v, 5) for v in naive]}   max error {max(abs(a - b) for a, b in zip(naive, true)):.1e}")
print(f"   weighted by shard size      {[round(v, 5) for v in weighted]}   max error {max(abs(a - b) for a, b in zip(weighted, true)):.1e}")
```

**Output:**

```text
gradient on the full batch of 64: [-2.651509, 5.160351, -1.547835]
2 workers, averaged             : [-2.651509, 5.160351, -1.547835]   max difference 1.8e-15
4 workers, averaged             : [-2.651509, 5.160351, -1.547835]   max difference 8.9e-16
8 workers, averaged             : [-2.651509, 5.160351, -1.547835]   max difference 1.3e-15

after 40 steps: 1 worker [1.514368, -1.990964, 0.50629]
                4 workers [1.514368, -1.990964, 0.50629]   max difference 0.0e+00

all-reduce SUM instead of mean with 8 workers (the learning rate is silently 8x): weights ['20.9', '289', '-87.5']
   (true weights [1.5, -2.0, 0.5]); loss on the data = 1.24e+05

batch of 10 on 4 workers, shard sizes [3, 3, 2, 2]
   true gradient               [-2.0768, 10.6946, -2.88567]
   mean of the shard means     [-1.83326, 10.60033, -2.85644]   max error 2.4e-01
   weighted by shard size      [-2.0768, 10.6946, -2.88567]   max error 1.8e-15
```

The averaged gradient matches the full-batch gradient to $10^{-15}$ for every worker count, and 40 steps of SGD give the same weights with 1 worker and with 4 (difference exactly 0 at the printed precision). The summed version with 8 workers does not converge to the true weights $[1.5, -2.0, 0.5]$ at all: it ends at $[20.9, 289, -87.5]$ with a loss of $1.24 \times 10^{5}$, because its effective learning rate (0.8) is above the stability limit that the lab computes (0.75). The uneven-shard case is silent: the mean of shard means differs from the true gradient by 0.24 with no error raised.

### Program 2: a ring all-reduce, simulated

```python
# Ring all-reduce, simulated. P ranks each hold a vector of S numbers; afterwards every rank holds the elementwise sum.
# The vector is cut into P chunks. Phase 1 (reduce-scatter): P - 1 steps; in each step every rank sends one chunk to its
# right neighbour and adds the chunk it receives from its left neighbour. Phase 2 (all-gather): P - 1 more steps that
# circulate the finished chunks. The counters record the numbers each rank sends.
import random

def ring_all_reduce(vectors):
    P, S = len(vectors), len(vectors[0])
    bounds = [S * i // P for i in range(P + 1)]
    chunk = lambda i: slice(bounds[i % P], bounds[i % P + 1])
    data = [list(v) for v in vectors]
    sent = [0] * P
    for step in range(P - 1):                                     # reduce-scatter
        out = [(r, (r - step) % P, data[r][chunk(r - step)]) for r in range(P)]
        for r, c, payload in out:
            dst = (r + 1) % P
            sent[r] += len(payload)
            for i, v in zip(range(bounds[c % P], bounds[c % P + 1]), payload):
                data[dst][i] += v
    for step in range(P - 1):                                     # all-gather
        out = [(r, (r + 1 - step) % P, data[r][chunk(r + 1 - step)]) for r in range(P)]
        for r, c, payload in out:
            dst = (r + 1) % P
            sent[r] += len(payload)
            data[dst][bounds[c % P]:bounds[c % P + 1]] = payload
    return data, sent

random.seed(0)
print("correctness: sum over ranks, S = 1,000 numbers")
for P in (2, 3, 4, 8):
    vecs = [[random.gauss(0, 1) for _ in range(1000)] for _ in range(P)]
    total = [sum(v[i] for v in vecs) for i in range(1000)]
    out, sent = ring_all_reduce(vecs)
    err = max(abs(a - b) for rank in out for a, b in zip(rank, total))
    print(f"  P = {P}: every rank equals the sum (max error {err:.1e}); each rank sent {sent[0]:,} numbers = 2 (P-1)/P x S = {2 * (P - 1) / P * 1000:,.0f}")

print("\nnumbers sent per rank, as a multiple of the vector size S")
print(f"{'ranks P':>8} {'ring: sent by every rank':>26} {'gather to rank 0 + broadcast: rank 0 sends and receives':>58}")
for P in (2, 4, 8, 64, 1024):
    print(f"{P:>8} {2 * (P - 1) / P:>26.4f} {P - 1:>58}")

# What it means for a model. Gradients of a 7,241,732,096-parameter model in BF16 (2 bytes each).
params = 7_241_732_096
grad_bytes = params * 2
print(f"\ngradient size {grad_bytes / 1e9:.2f} GB (BF16); bytes each GPU sends per all-reduce, and the time if the link ran at its listed rate")
print(f"{'GPUs':>5} {'bytes sent per GPU':>20} {'at 600 GB/s (A100 NVLink)':>27} {'at 64 GB/s (A100 PCIe Gen4)':>29}")
for P in (2, 4, 8, 64):
    b = 2 * (P - 1) / P * grad_bytes
    print(f"{P:>5} {b / 1e9:>17.2f} GB {b / 600e9 * 1e3:>24.1f} ms {b / 64e9 * 1e3:>26.1f} ms")
print("(link rates from the A100 data sheet, June 2021 edition; a real transfer is slower than the listed rate, so these are lower bounds)")
```

**Output:**

```text
correctness: sum over ranks, S = 1,000 numbers
  P = 2: every rank equals the sum (max error 0.0e+00); each rank sent 1,000 numbers = 2 (P-1)/P x S = 1,000
  P = 3: every rank equals the sum (max error 8.9e-16); each rank sent 1,333 numbers = 2 (P-1)/P x S = 1,333
  P = 4: every rank equals the sum (max error 8.9e-16); each rank sent 1,500 numbers = 2 (P-1)/P x S = 1,500
  P = 8: every rank equals the sum (max error 1.3e-15); each rank sent 1,750 numbers = 2 (P-1)/P x S = 1,750

numbers sent per rank, as a multiple of the vector size S
 ranks P   ring: sent by every rank    gather to rank 0 + broadcast: rank 0 sends and receives
       2                     1.0000                                                          1
       4                     1.5000                                                          3
       8                     1.7500                                                          7
      64                     1.9688                                                         63
    1024                     1.9980                                                       1023

gradient size 14.48 GB (BF16); bytes each GPU sends per all-reduce, and the time if the link ran at its listed rate
 GPUs   bytes sent per GPU   at 600 GB/s (A100 NVLink)   at 64 GB/s (A100 PCIe Gen4)
    2             14.48 GB                     24.1 ms                      226.3 ms
    4             21.73 GB                     36.2 ms                      339.5 ms
    8             25.35 GB                     42.2 ms                      396.0 ms
   64             28.51 GB                     47.5 ms                      445.5 ms
(link rates from the A100 data sheet, June 2021 edition; a real transfer is slower than the listed rate, so these are lower bounds)
```

For every $P$ the result is the correct sum on every rank, and each rank sent exactly $2(P-1)/P \times S$ numbers. The second table is the argument for the ring: the naive scheme's root handles $P-1$ times the data, the ring's every GPU handles under 2 times, whatever $P$. The third table converts that to a real gradient: 14.48 GB, 25.35 GB per GPU for 8 GPUs and 28.51 GB for 64. The times are the ceilings implied by the link rates on the A100 data sheet; they are lower bounds on real transfer times, not predictions.

<!-- play: genai-ring-allreduce -->

### Program 3: the memory that data parallelism does not save

```python
# In plain data parallelism every GPU holds a COMPLETE copy of the model states. Adding GPUs raises the batch you can
# process, not the model you can hold. Mixed-precision Adam: 2 (16-bit weights) + 2 (16-bit gradients) + 12 (fp32 weights,
# momentum, variance) = 16 bytes per parameter (ZeRO paper, Section 3.1, with K = 12).
GiB = 2 ** 30
BYTES = 16

print("model states per GPU, 16 bytes per parameter, for different numbers of data-parallel GPUs (before any activation)")
print(f"{'parameters':>14} {'1 GPU':>10} {'8 GPUs':>10} {'512 GPUs':>10}   fits in 80 GiB?   fits in 6 GiB (this laptop)?")
for name, p in (("GPT-2 1.5B", 1.5e9), ("Mistral-7B", 7_241_732_096), ("13B", 13e9), ("70B", 70e9)):
    s = p * BYTES / GiB
    print(f"{name:>14} {s:>7.1f} GiB {s:>7.1f} GiB {s:>7.1f} GiB   {'yes' if s < 80 else 'no':>14}   {'yes' if s < 6 else 'no':>8}")

print("\nlargest model whose states alone fit in a GPU's memory:")
for gib in (6, 24, 40, 80):
    print(f"  {gib:>3} GiB -> {gib * GiB / BYTES / 1e9:5.2f} billion parameters (with nothing left for activations)")

print("\nthe global batch grows with the number of GPUs: per-GPU micro-batch 4 sequences of 2,048 tokens")
for P in (1, 8, 64, 512):
    print(f"  {P:>4} GPUs: {P * 4:>5} sequences = {P * 4 * 2048:>9,} tokens per optimiser step")
```

**Output:**

```text
model states per GPU, 16 bytes per parameter, for different numbers of data-parallel GPUs (before any activation)
    parameters      1 GPU     8 GPUs   512 GPUs   fits in 80 GiB?   fits in 6 GiB (this laptop)?
    GPT-2 1.5B    22.4 GiB    22.4 GiB    22.4 GiB              yes         no
    Mistral-7B   107.9 GiB   107.9 GiB   107.9 GiB               no         no
           13B   193.7 GiB   193.7 GiB   193.7 GiB               no         no
           70B  1043.1 GiB  1043.1 GiB  1043.1 GiB               no         no

largest model whose states alone fit in a GPU's memory:
    6 GiB ->  0.40 billion parameters (with nothing left for activations)
   24 GiB ->  1.61 billion parameters (with nothing left for activations)
   40 GiB ->  2.68 billion parameters (with nothing left for activations)
   80 GiB ->  5.37 billion parameters (with nothing left for activations)

the global batch grows with the number of GPUs: per-GPU micro-batch 4 sequences of 2,048 tokens
     1 GPUs:     4 sequences =     8,192 tokens per optimiser step
     8 GPUs:    32 sequences =    65,536 tokens per optimiser step
    64 GPUs:   256 sequences =   524,288 tokens per optimiser step
   512 GPUs:  2048 sequences = 4,194,304 tokens per optimiser step
```

The three columns of per-GPU memory are identical: replication means more GPUs never shrink the states. GPT-2's 1.5B parameters take 22.4 GiB (the ZeRO paper says 24 GB for the same 1.5B; the difference is GB against GiB), Mistral-7B takes 107.9 GiB and does not fit in 80 GiB, a 70B model needs 1,043 GiB. The global batch does grow with $P$ (the last block): 4,194,304 tokens per step at 512 GPUs with a micro-batch of 4 sequences of 2,048 tokens, which is why large-scale runs need a plan for learning rate and batch size that the gradient equality alone does not give.

### Program 4: when does communication hide? (a model with assumed inputs)

Every input to this model is an assumption, stated in the code. The point is the shape: which ratios matter, not what any particular cluster achieves.

```python
# A model of data-parallel efficiency. EVERY INPUT BELOW IS AN ASSUMPTION CHOSEN TO SHOW THE SHAPE OF THE CURVES;
# none is a measurement. Replace them with numbers measured on your cluster.
#
#   T  = compute time of one micro-batch on one GPU (seconds); the backward pass is 2/3 of it (backward does about
#        2x the FLOPs of forward, so forward : backward = 1 : 2)
#   G  = bytes of gradients to all-reduce (7,241,732,096 parameters in BF16 = 14.48 GB)
#   B  = bandwidth each GPU actually achieves in the all-reduce (assumed)
#   C  = communication time = 2 (P - 1) / P x G / B   (ring all-reduce, latency ignored)
#   with overlap, communication starts while the backward pass is still running, so up to 2/3 T of it is hidden.
G = 7_241_732_096 * 2

def comm(P, B):
    return 2 * (P - 1) / P * G / B

def efficiency(T, P, B, overlap, accum=1):
    """Useful compute / total time for `accum` micro-batches followed by ONE gradient sync. Only the backward pass of the
    last micro-batch can hide the communication (earlier ones run under no_sync and send nothing)."""
    C = comm(P, B)
    exposed = max(C - (2 / 3) * T, 0) if overlap else C
    return accum * T / (accum * T + exposed)

print("weak scaling (every GPU keeps its own micro-batch): efficiency of a step, T = 1.0 s (backward window 0.67 s)")
print(f"{'B (GB/s)':>9} {'GPUs':>5} {'comm C':>9} {'no overlap':>11} {'with overlap':>13}")
for B in (25e9, 100e9, 300e9):
    for P in (8, 64, 512):
        print(f"{B / 1e9:>9.0f} {P:>5} {comm(P, B) * 1e3:>7.0f} ms {efficiency(1.0, P, B, False):>10.1%} {efficiency(1.0, P, B, True):>12.1%}")

print("\nstrong scaling (global batch fixed, so T shrinks as GPUs are added): B = 25 GB/s, T = 16 s on 8 GPUs, overlap on")
print(f"{'GPUs':>5} {'T per GPU':>10} {'comm C':>9} {'efficiency':>11}")
for P in (8, 16, 32, 64, 128, 256):
    T = 16.0 * 8 / P
    print(f"{P:>5} {T:>8.2f} s {comm(P, 25e9) * 1e3:>7.0f} ms {efficiency(T, P, 25e9, True):>10.1%}")

print("\ngradient accumulation: B = 10 GB/s, 64 GPUs, T = 1.0 s per micro-batch, overlap on")
print(f"{'micro-batches per sync':>23} {'efficiency':>11}")
for a in (1, 2, 4, 8):
    print(f"{a:>23} {efficiency(1.0, 64, 10e9, True, a):>10.1%}")
```

**Output:**

```text
weak scaling (every GPU keeps its own micro-batch): efficiency of a step, T = 1.0 s (backward window 0.67 s)
 B (GB/s)  GPUs    comm C  no overlap  with overlap
       25     8    1014 ms      49.7%        74.2%
       25    64    1141 ms      46.7%        67.8%
       25   512    1156 ms      46.4%        67.1%
      100     8     253 ms      79.8%       100.0%
      100    64     285 ms      77.8%       100.0%
      100   512     289 ms      77.6%       100.0%
      300     8      84 ms      92.2%       100.0%
      300    64      95 ms      91.3%       100.0%
      300   512      96 ms      91.2%       100.0%

strong scaling (global batch fixed, so T shrinks as GPUs are added): B = 25 GB/s, T = 16 s on 8 GPUs, overlap on
 GPUs  T per GPU    comm C  efficiency
    8    16.00 s    1014 ms     100.0%
   16     8.00 s    1086 ms     100.0%
   32     4.00 s    1122 ms     100.0%
   64     2.00 s    1141 ms     100.0%
  128     1.00 s    1150 ms      67.4%
  256     0.50 s    1154 ms      37.9%

gradient accumulation: B = 10 GB/s, 64 GPUs, T = 1.0 s per micro-batch, overlap on
 micro-batches per sync  efficiency
                      1      31.4%
                      2      47.8%
                      4      64.7%
                      8      78.5%
```

Weak scaling table: the exposed communication barely depends on the number of GPUs (1,014 ms at 8 against 1,156 ms at 512) because the ring's per-GPU volume tends to $2G$, so efficiency depends on the bandwidth. At 25 GB/s the efficiency is 67 to 74% with overlap and 46 to 50% without; at 100 GB/s overlap hides everything. The strong scaling table is the opposite story: with a fixed global batch the per-GPU compute shrinks and the efficiency collapses once $T$ falls below the communication time (67% at 128 GPUs, 38% at 256). The accumulation table shows the standard remedy: syncing once per 8 micro-batches lifts the assumed 31% to 79%, which is what the DDP paper's "skip synchronisation" results at 256 GPUs reflect (38% and 57% faster at every-8-iterations).

### Program 5: DDP for real, two processes on the CPU through gloo

The program launches 2 processes with `torch.multiprocessing.spawn`, connects them with the `gloo` backend through a file rendezvous, and checks six things: that DDP makes the replicas identical; that two ranks of 32 samples give the same weights as one process with 64; which gradient buckets DDP communicates (using a communication hook that sees each bucket); how many all-reduces `no_sync()` saves; what `DistributedSampler` does to an odd dataset size; and how long a plain all-reduce takes on this CPU. It needs PyTorch, so it is a plain block with no Run button.

```python
import os
import tempfile
import time

import torch
import torch.distributed as dist
import torch.multiprocessing as mp
import torch.nn as nn
import torch.nn.functional as F
from torch.nn.parallel import DistributedDataParallel as DDP
from torch.utils.data.distributed import DistributedSampler

WORLD = 2                                            # two processes on this machine's CPU, talking through gloo

def make_model(seed):
    torch.manual_seed(seed)
    return nn.Sequential(nn.Linear(32, 128), nn.ReLU(), nn.Linear(128, 128), nn.ReLU(), nn.Linear(128, 10))

def batch():
    g = torch.Generator().manual_seed(123)
    return torch.randn(64, 32, generator=g), torch.randint(0, 10, (64,), generator=g)

def flat(model):
    return torch.cat([p.detach().flatten() for p in model.parameters()])

def say(rank, *a):
    if rank == 0:
        print(*a, flush=True)

def worker(rank, init):
    torch.set_num_threads(2)
    dist.init_process_group("gloo", init_method=init, rank=rank, world_size=WORLD)
    X, Y = batch()
    n_params = sum(p.numel() for p in make_model(0).parameters())

    # 1. The ranks start with DIFFERENT weights (seed = rank). Wrapping in DDP copies rank 0's weights to everyone.
    model = make_model(seed=rank)
    gathered = [None] * WORLD
    dist.all_gather_object(gathered, flat(model).sum().item())
    say(rank, f"1. parameter sums before DDP: {[round(v, 4) for v in gathered]}   ({n_params:,} parameters = {n_params * 4:,} bytes in fp32)")
    ddp = DDP(model)
    dist.all_gather_object(gathered, flat(ddp.module).sum().item())
    say(rank, f"   parameter sums after  DDP: {[round(v, 4) for v in gathered]}")

    # 2. Same training as one process on the whole batch of 64.
    ref = make_model(0)
    opt = torch.optim.SGD(ref.parameters(), lr=0.1)
    ref_loss = []
    for _ in range(20):
        opt.zero_grad(); loss = F.cross_entropy(ref(X), Y); loss.backward(); opt.step(); ref_loss.append(loss.item())
    opt = torch.optim.SGD(ddp.parameters(), lr=0.1)
    xs, ys = X[rank * 32:(rank + 1) * 32], Y[rank * 32:(rank + 1) * 32]    # this rank's half of the batch
    ddp_loss = []
    for _ in range(20):
        opt.zero_grad(); loss = F.cross_entropy(ddp(xs), ys); loss.backward(); opt.step(); ddp_loss.append(loss.item())
    both = [None] * WORLD
    dist.all_gather_object(both, flat(ddp.module).tolist())
    same = max(abs(a - b) for a, b in zip(both[0], both[1]))
    say(rank, f"2. 20 SGD steps, batch 64: one process vs two ranks of 32 each")
    say(rank, f"   max |weight difference| between the two ranks:           {same:.1e}")
    say(rank, f"   max |weight difference| one process vs DDP (rank 0):     {max(abs(a - b) for a, b in zip(flat(ref).tolist(), both[0])):.1e}")
    say(rank, f"   loss at step 20: one process {ref_loss[-1]:.6f}; rank 0's half-batch loss {ddp_loss[-1]:.6f} (a half-batch loss, so not equal)")

    # 3. What does DDP actually communicate? A hook sees each gradient bucket before it is all-reduced.
    #    A deeper model (6 layers of 1024 x 1024, 6.3 million parameters) shows the bucketing.
    deep = lambda: nn.Sequential(*[m for _ in range(6) for m in (nn.Linear(1024, 1024), nn.ReLU())])
    xd = torch.randn(8, 1024)
    for cap in (25, 5, 1):
        seen = []
        def hook(state, bucket):
            seen.append(bucket.buffer().numel())
            fut = dist.all_reduce(bucket.buffer(), async_op=True).get_future()
            return fut.then(lambda f: f.value()[0] / WORLD)
        m = DDP(deep(), bucket_cap_mb=cap)
        m.register_comm_hook(None, hook)
        m(xd).sum().backward()
        first = [round(n * 4 / 2 ** 20, 2) for n in seen]
        seen.clear()
        m(xd).sum().backward()                           # buckets are rebuilt after the first backward, so look at the second
        say(rank, f"3. bucket_cap_mb = {cap:<3}: backward 1 -> {first} MiB; backward 2 -> {len(seen)} all-reduce call(s), sizes {[round(n * 4 / 2 ** 20, 2) for n in seen]} MiB, total {sum(seen) * 4 / 2 ** 20:.2f} MiB")

    # 4. Gradient accumulation: skip the all-reduce on all but the last micro-batch.
    calls = []
    def count(state, bucket):
        calls.append(1)
        fut = dist.all_reduce(bucket.buffer(), async_op=True).get_future()
        return fut.then(lambda f: f.value()[0] / WORLD)
    m = DDP(make_model(0)); m.register_comm_hook(None, count)
    for i in range(4):
        F.cross_entropy(m(xs[i * 8:(i + 1) * 8]), ys[i * 8:(i + 1) * 8]).backward()
    n_sync = len(calls); calls.clear()
    for i in range(4):
        if i < 3:
            with m.no_sync():
                F.cross_entropy(m(xs[i * 8:(i + 1) * 8]), ys[i * 8:(i + 1) * 8]).backward()
        else:
            F.cross_entropy(m(xs[i * 8:(i + 1) * 8]), ys[i * 8:(i + 1) * 8]).backward()
    say(rank, f"4. 4 micro-batches: all-reduce calls with plain DDP = {n_sync}, with no_sync() on the first three = {len(calls)}")

    # 5. A distributed sampler on a dataset that does not divide evenly.
    ds = list(range(11))
    idx = [list(DistributedSampler(ds, num_replicas=WORLD, rank=r, shuffle=False)) for r in range(WORLD)]
    say(rank, f"5. DistributedSampler, 11 samples, 2 ranks: rank 0 gets {idx[0]}, rank 1 gets {idx[1]}  (sample 0 appears twice: padding)")

    # 6. Time to all-reduce a tensor, on this machine's CPU through gloo.
    say(rank, "6. all_reduce of a float32 tensor between the two processes (this machine's CPU, loopback, median of 5)")
    for mib in (1, 4, 16, 64, 128):
        t = torch.ones(mib * 2 ** 20 // 4)
        dist.all_reduce(t)
        times = []
        for _ in range(5):
            dist.barrier(); t0 = time.perf_counter(); dist.all_reduce(t); times.append(time.perf_counter() - t0)
        ms = sorted(times)[2] * 1e3
        say(rank, f"   {mib:>4} MiB: {ms:8.1f} ms   {mib * 2 ** 20 / (ms / 1e3) / 1e9:6.2f} GB/s of tensor size per second")
    dist.destroy_process_group()

if __name__ == "__main__":
    path = os.path.join(tempfile.mkdtemp(), "rendezvous")
    mp.spawn(worker, args=("file:///" + path.replace("\\", "/"),), nprocs=WORLD)
```

**Output:**

```text
1. parameter sums before DDP: [1.6482, -8.0738]   (22,026 parameters = 88,104 bytes in fp32)
   parameter sums after  DDP: [1.6482, 1.6482]
2. 20 SGD steps, batch 64: one process vs two ranks of 32 each
   max |weight difference| between the two ranks:           0.0e+00
   max |weight difference| one process vs DDP (rank 0):     2.2e-08
   loss at step 20: one process 2.071833; rank 0's half-batch loss 2.112940 (a half-batch loss, so not equal)
3. bucket_cap_mb = 25 : backward 1 -> [24.02] MiB; backward 2 -> 1 all-reduce call(s), sizes [24.02] MiB, total 24.02 MiB
3. bucket_cap_mb = 5  : backward 1 -> [24.02] MiB; backward 2 -> 3 all-reduce call(s), sizes [8.01, 8.01, 8.01] MiB, total 24.02 MiB
3. bucket_cap_mb = 1  : backward 1 -> [24.02] MiB; backward 2 -> 6 all-reduce call(s), sizes [4.0, 4.0, 4.0, 4.0, 4.0, 4.0] MiB, total 24.02 MiB
4. 4 micro-batches: all-reduce calls with plain DDP = 4, with no_sync() on the first three = 1
5. DistributedSampler, 11 samples, 2 ranks: rank 0 gets [0, 2, 4, 6, 8, 10], rank 1 gets [1, 3, 5, 7, 9, 0]  (sample 0 appears twice: padding)
6. all_reduce of a float32 tensor between the two processes (this machine's CPU, loopback, median of 5)
      1 MiB:     16.2 ms     0.06 GB/s of tensor size per second
      4 MiB:     18.4 ms     0.23 GB/s of tensor size per second
     16 MiB:    128.0 ms     0.13 GB/s of tensor size per second
     64 MiB:    483.9 ms     0.14 GB/s of tensor size per second
    128 MiB:    913.0 ms     0.15 GB/s of tensor size per second
```

Item 1: the two ranks started with different weights (parameter sums 1.6482 and $-8.0738$); after wrapping in `DDP` both have 1.6482, rank 0's. Item 2: after 20 steps the two ranks' weights differ by exactly 0 from each other and by $2.2 \times 10^{-8}$ from a single process on the whole batch, float32 rounding from a different order of additions. (The "loss" of rank 0 is its half-batch loss, so it is not expected to equal the full-batch loss.) Item 3 has the most to teach. The model has 6.3 million parameters (24.02 MiB). In the *first* backward pass DDP sent one 24.02 MiB bucket whatever the cap, because in this version it only builds its final buckets after seeing the order in which gradients actually become ready (the buckets are rebuilt after the first backward). From the second pass the cap matters: 25 MB gives one bucket, 5 MB gives 3 buckets of 8.01 MiB, 1 MB gives 6 of 4.00 MiB (each weight matrix is 4 MiB; in this run a bucket held whole matrices, so at a 5 MB cap two of them, 8.01 MiB, went into one bucket). Item 4: 4 all-reduces without `no_sync()`, 1 with it on the first three micro-batches. Item 5: `DistributedSampler` gave rank 0 `[0, 2, 4, 6, 8, 10]` and rank 1 `[1, 3, 5, 7, 9, 0]`, so sample 0 appears twice. Item 6 is a measurement of this laptop's CPU, not of a GPU network: gloo moved a 128 MiB tensor between two processes in 913 ms, 0.15 GB/s of tensor size per second. That is about 4,000 times below the A100's listed NVLink rate (a comparison of a listed ceiling with one measurement, so only the order of magnitude means anything) and a reminder of why the DDP paper concluded that Gloo made "the network the bottleneck".

---

## 6. Practical CLI Workflows

### Check what your machine can do and what the gradient costs

The first command prints how the GPUs on this machine are connected, with a legend of the link types; on a multi-GPU server the matrix has one row per GPU and entries such as `NV4` (a bonded set of 4 NVLinks), `PIX` or `SYS` that say how fast two GPUs can talk. Here there is one GPU, so the matrix is a single `X`. The second prints which backends this PyTorch build has. The third reads the size of the weight files of a real model from its index, without downloading weights, and turns it into the bytes an all-reduce moves.

```bash
# how the GPUs in this machine are connected (the legend is part of the output)
nvidia-smi topo -m
# which communication backends this PyTorch build has
python -c "import torch.distributed as dist; print('nccl:', dist.is_nccl_available(), '| gloo:', dist.is_gloo_available())"
# what an all-reduce of the gradients of Mistral-7B-v0.1 moves, from the size of its weight files (BF16 gradients are as large as BF16 weights)
curl -sL https://huggingface.co/mistralai/Mistral-7B-v0.1/raw/main/model.safetensors.index.json | python -c "
import json, sys
nbytes = json.load(sys.stdin)['metadata']['total_size']
print(f'total_size {nbytes:,} bytes = gradient size in BF16')
for P in (2, 8, 64):
    print(f'  ring all-reduce over {P:>2} GPUs: each GPU sends {2 * (P - 1) / P * nbytes / 1e9:6.2f} GB per step')
"
```

```text
	GPU0	CPU Affinity	NUMA Affinity	GPU NUMA ID
GPU0	 X 				N/A

Legend:

  X    = Self
  SYS  = Connection traversing PCIe as well as the SMP interconnect between NUMA nodes (e.g., QPI/UPI)
  NODE = Connection traversing PCIe as well as the interconnect between PCIe Host Bridges within a NUMA node
  PHB  = Connection traversing PCIe as well as a PCIe Host Bridge (typically the CPU)
  PXB  = Connection traversing multiple PCIe bridges (without traversing the PCIe Host Bridge)
  PIX  = Connection traversing at most a single PCIe bridge
  NV#  = Connection traversing a bonded set of # NVLinks
nccl: False | gloo: True
total_size 14,483,464,192 bytes = gradient size in BF16
  ring all-reduce over  2 GPUs: each GPU sends  14.48 GB per step
  ring all-reduce over  8 GPUs: each GPU sends  25.35 GB per step
  ring all-reduce over 64 GPUs: each GPU sends  28.51 GB per step
```

`nccl: False | gloo: True`: the Windows build of PyTorch used here has no NCCL, the library that data-parallel training on NVIDIA GPUs normally uses, so the multi-process program above ran on the CPU through gloo. On a Linux GPU server the same DDP code is run with `backend="nccl"`. A launcher normally starts the processes: `torchrun --nproc_per_node=8 train.py` runs the script once per GPU with `RANK`, `WORLD_SIZE`, `LOCAL_RANK` and `MASTER_ADDR` in the environment. That command was not run here: on this machine `torchrun`'s TCP rendezvous failed with an error that the PyTorch build has no libuv support, which is why Program 5 starts its processes with `mp.spawn` and a file-based rendezvous. The index of Mistral-7B-v0.1 gives 14,483,464,192 bytes, so the BF16 gradients are as large as the BF16 weights and an 8-GPU ring sends 25.35 GB per GPU per step, the figure used throughout this lesson.

### The questions to ask a data-parallel job

| Symptom | First check |
| :--- | :--- |
| Throughput per GPU drops when GPUs are added | Compare step time with the compute-only time; if the gap is about the all-reduce time, communication is exposed (Program 4). Check bucket sizes and `no_sync()` |
| Loss curves differ between runs with different GPU counts | The global batch changed (per-GPU batch x GPUs x accumulation), or a sum was used instead of a mean |
| Evaluation accuracy differs by a hair between 1 and 8 GPUs | A padding sampler repeating samples (lab Step 3) |
| A rank hangs at the end of an epoch | Ranks must issue the same collectives in the same order; one rank with an extra batch hangs the others |
| Out of memory with plenty of GPUs | Replication: states per GPU are the same whatever $P$ is (Program 3) |

---

## Going deeper

**Why the first backward pass is different.** The DDP paper (Section 4.2) describes the parameter-to-bucket map as built from the order of the model's parameters, assuming gradients become ready roughly in reverse order. Program 5 shows the practical consequence in this torch version: bucketing is rebuilt after the first iteration, so a profile of iteration 1 is not representative. Measure from the second iteration.

**Large global batches and the learning rate.** The gradient equality says nothing about how to set the learning rate when $P$ grows: the global batch is $P$ times larger, and the right step size for a larger batch is an optimisation question, not a systems one. The DDP paper's Figure 11 gives a small example of the interaction (a larger batch with skipped synchronisation hurt the final loss and "implicitly requires using a smaller learning rate"). This lesson claims no scaling rule.

**Ring is not the only algorithm.** The ring is bandwidth-optimal for large messages ($2(P-1)/P$ of the data per GPU), but it has $2(P-1)$ sequential steps, so for many GPUs and small messages the latency of those steps dominates; this is why real libraries choose among algorithms by message size and topology. Program 2 ignores latency, and so does the time model of Program 4.

**Communication in the same unit as compute.** A per-GPU all-reduce volume of $2G$ against $6\Psi D$ FLOPs of compute per micro-batch of $D$ tokens (the usual estimate for a dense model with $\Psi$ parameters) gives the ratio that decides overlap: larger micro-batches mean more compute per byte communicated. That is the real reason accumulation (several micro-batches per sync) and large per-GPU batches improve scaling, and it is why activation memory (Module 08's FlashAttention, Module 07's mixed precision) matters for scaling data parallelism: it limits the micro-batch.

**What is left for the next modules.** Data parallelism needs the whole model on one GPU. When it does not fit, Module 10 splits each layer's matrices across GPUs (tensor parallelism), and Module 11 splits the layers (pipeline) or the states (ZeRO). All three are combined with data parallelism across replicas of the split model.

---

## Hands-on lab: ring steps, the sum-versus-mean limit, padding, and accumulation

**Goal.** By the end you will have traced a ring all-reduce step by step, found the learning-rate limit that a mistaken SUM crosses, seen a padded sampler distort an evaluation metric, and checked that gradient accumulation equals a big batch only if the loss is divided. All four steps are standard-library Python (Run button).

### Step 1: a ring all-reduce by hand

Four ranks hold $[r+1] \times [1, 10, 100, 1000]$.

```python
# Step 1: a ring all-reduce traced by hand. 4 ranks, each holding 4 numbers (one per chunk): rank r starts with [r+1, r+1, r+1, r+1] * [1, 10, 100, 1000].
P = 4
data = [[(r + 1) * 10 ** c for c in range(P)] for r in range(P)]
print("start:")
for r in range(P):
    print(f"  rank {r}: {data[r]}")
print("reduce-scatter: in step s rank r sends chunk (r - s) mod 4 to rank r + 1, which adds it to its own copy")
for s in range(P - 1):
    out = [(r, (r - s) % P, data[r][(r - s) % P]) for r in range(P)]
    for r, c, v in out:
        data[(r + 1) % P][c] += v
    print(f"  after step {s + 1}: " + " | ".join(f"rank {r} {data[r]}" for r in range(P)))
print("after reduce-scatter each rank owns the full sum of one chunk (rank r owns chunk (r + 1) mod 4); the totals are 10, 100, 1000, 10000")
print("all-gather: in step s rank r sends its finished chunk (r + 1 - s) mod 4 to rank r + 1, which overwrites its copy")
for s in range(P - 1):
    out = [(r, (r + 1 - s) % P, data[r][(r + 1 - s) % P]) for r in range(P)]
    for r, c, v in out:
        data[(r + 1) % P][c] = v
    print(f"  after step {s + 1}: " + " | ".join(f"rank {r} {data[r]}" for r in range(P)))
print(f"each rank sent {2 * (P - 1)} chunks of one number = {2 * (P - 1)} numbers, and 2 (P - 1) / P x 4 numbers = {2 * (P - 1) / P * 4:.0f}")
```

**Output:**

```text
start:
  rank 0: [1, 10, 100, 1000]
  rank 1: [2, 20, 200, 2000]
  rank 2: [3, 30, 300, 3000]
  rank 3: [4, 40, 400, 4000]
reduce-scatter: in step s rank r sends chunk (r - s) mod 4 to rank r + 1, which adds it to its own copy
  after step 1: rank 0 [1, 10, 100, 5000] | rank 1 [3, 20, 200, 2000] | rank 2 [3, 50, 300, 3000] | rank 3 [4, 40, 700, 4000]
  after step 2: rank 0 [1, 10, 800, 5000] | rank 1 [3, 20, 200, 7000] | rank 2 [6, 50, 300, 3000] | rank 3 [4, 90, 700, 4000]
  after step 3: rank 0 [1, 100, 800, 5000] | rank 1 [3, 20, 1000, 7000] | rank 2 [6, 50, 300, 10000] | rank 3 [10, 90, 700, 4000]
after reduce-scatter each rank owns the full sum of one chunk (rank r owns chunk (r + 1) mod 4); the totals are 10, 100, 1000, 10000
all-gather: in step s rank r sends its finished chunk (r + 1 - s) mod 4 to rank r + 1, which overwrites its copy
  after step 1: rank 0 [10, 100, 800, 5000] | rank 1 [3, 100, 1000, 7000] | rank 2 [6, 50, 1000, 10000] | rank 3 [10, 90, 700, 10000]
  after step 2: rank 0 [10, 100, 800, 10000] | rank 1 [10, 100, 1000, 7000] | rank 2 [6, 100, 1000, 10000] | rank 3 [10, 90, 1000, 10000]
  after step 3: rank 0 [10, 100, 1000, 10000] | rank 1 [10, 100, 1000, 10000] | rank 2 [10, 100, 1000, 10000] | rank 3 [10, 100, 1000, 10000]
each rank sent 6 chunks of one number = 6 numbers, and 2 (P - 1) / P x 4 numbers = 6
```

In the reduce-scatter, each chunk travels around the ring picking up one rank's number per step: the chunk of 1000s starts at rank 3 (value 4,000) moves to rank 0 which adds its 1,000 (5,000), moves on, and after three steps rank 2 holds 10,000. After the phase each rank owns one finished sum (rank 0 owns the 100s chunk, total 100). The all-gather then circulates the finished chunks, and after three more steps all four ranks hold $[10, 100, 1000, 10000]$. Each rank sent 6 numbers in total ($2 \times 3$ chunks of one number), which is $2(P-1)/P$ times its 4 numbers.

### Step 2: the stability limit that a SUM crosses

```python
import math
import random

# Step 2: the mean versus the sum, as a learning rate. Same toy model as before. If the all-reduce SUMS the gradients of
# K workers instead of averaging them, every step is K times longer: training behaves as if the learning rate were K x lr.
# Gradient descent on a quadratic is stable only below 2 / lambda_max, where lambda_max is the largest eigenvalue of the
# Hessian H = (2 / n) X^T X. Find lambda_max by power iteration and compare with what training does.
random.seed(0)
D, n = 3, 64
w_true = [1.5, -2.0, 0.5]
X = [[random.gauss(0, 1) for _ in range(D)] for _ in range(n)]
Y = [sum(a * b for a, b in zip(x, w_true)) + random.gauss(0, 0.1) for x in X]
H = [[2 / n * sum(x[i] * x[j] for x in X) for j in range(D)] for i in range(D)]
v = [1.0] * D
for _ in range(200):
    u = [sum(H[i][j] * v[j] for j in range(D)) for i in range(D)]
    lam = math.sqrt(sum(a * a for a in u))
    v = [a / lam for a in u]
print(f"largest Hessian eigenvalue {lam:.3f} -> gradient descent is stable below lr = 2 / {lam:.3f} = {2 / lam:.3f}")

def final_loss(lr, steps=60):
    w = [0.0] * D
    for _ in range(steps):
        g = [sum(2 * (sum(a * b for a, b in zip(x, w)) - y) * x[j] for x, y in zip(X, Y)) / n for j in range(D)]
        w = [a - lr * b for a, b in zip(w, g)]
        if max(abs(a) for a in w) > 1e12:
            return math.inf
    return sum((sum(a * b for a, b in zip(x, w)) - y) ** 2 for x, y in zip(X, Y)) / n

lr = 0.1
print(f"\nlr = {lr}; all-reduce SUM over K workers acts like lr = {lr} x K")
print(f"{'K':>3} {'effective lr':>13} {'below the limit?':>17} {'loss after 60 steps':>21}")
for K in (1, 2, 4, 8, 12, 16):
    e = lr * K
    print(f"{K:>3} {e:>13.2f} {str(e < 2 / lam):>17} {final_loss(e):>21.4g}")
```

**Output:**

```text
largest Hessian eigenvalue 2.668 -> gradient descent is stable below lr = 2 / 2.668 = 0.750

lr = 0.1; all-reduce SUM over K workers acts like lr = 0.1 x K
  K  effective lr  below the limit?   loss after 60 steps
  1          0.10              True               0.01199
  2          0.20              True               0.01199
  4          0.40              True               0.01199
  8          0.80             False             1.938e+07
 12          1.20             False                   inf
 16          1.60             False                   inf
```

Gradient descent on a quadratic is stable only for a learning rate below $2/\lambda_{max}$, here $2/2.668 = 0.750$. With the correct mean, the toy trains at lr 0.1. A SUM over $K$ workers behaves as lr $0.1 \times K$: stable for $K$ up to 4 (and, as the next block shows, up to 7), and diverging for $K = 8$ (loss $1.9 \times 10^{7}$) and beyond. The failure arrives suddenly as you add GPUs, with no change in the code, which makes it a classic scaling bug.

### Change one thing and predict

In `lab_b.py`, change the list of worker counts to `(6, 7, 8)`. **Before you run it**, predict which of these train stably.

<details>
<summary>Answer</summary>

$K = 6$ gives an effective lr of 0.6 and $K = 7$ gives 0.7, both below the limit 0.750, so both train: their losses after 60 steps are 0.011993 and 0.011994, equal to the $K = 1$ loss to the printed precision. $K = 8$ gives 0.8, above the limit: its loss is $1.9 \times 10^{7}$. The boundary is a sharp threshold, not a gradual degradation, and it depends on the problem's curvature (here $\lambda_{max}$), so it moves when the data or model changes.
</details>

### Step 3: a padded sampler and an evaluation metric

```python
# Step 3: a sampler that pads. With 11 test samples on 2 ranks, each rank must see the same number of samples, so the
# sampler repeats sample 0. If every rank scores its samples and the scores are summed, sample 0 counts twice.
correct = [True, False, True, True, False, True, True, True, False, True, True]     # 8 of 11 predictions are right (made-up labels)
true_acc = sum(correct) / len(correct)
world = 2
padded = list(range(11)) + [0] * (-11 % world)                                      # the padding: repeat from the start
per_rank = [padded[r::world] for r in range(world)]
hits = sum(correct[i] for rank in per_rank for i in rank)
total = sum(len(rank) for rank in per_rank)
print(f"rank 0 sees {per_rank[0]}, rank 1 sees {per_rank[1]}")
print(f"true accuracy {sum(correct)}/{len(correct)} = {true_acc:.4f}")
print(f"summed over the ranks, padding included: {hits}/{total} = {hits / total:.4f}   (sample 0 is counted twice; it is {'right' if correct[0] else 'wrong'})")
for n in (11, 101, 1001):
    c = [True] * (n - 1) + [False]                                                  # only the LAST sample is wrong
    padded = list(range(n)) + [0] * (-n % 8)
    acc = sum(c[i] for i in padded) / len(padded)
    print(f"  n = {n:>4} samples, 8 ranks, {len(padded) - n} padded: accuracy {acc:.5f} against the true {sum(c) / n:.5f}")
```

**Output:**

```text
rank 0 sees [0, 2, 4, 6, 8, 10], rank 1 sees [1, 3, 5, 7, 9, 0]
true accuracy 8/11 = 0.7273
summed over the ranks, padding included: 9/12 = 0.7500   (sample 0 is counted twice; it is right)
  n =   11 samples, 8 ranks, 5 padded: accuracy 0.93750 against the true 0.90909
  n =  101 samples, 8 ranks, 3 padded: accuracy 0.99038 against the true 0.99010
  n = 1001 samples, 8 ranks, 7 padded: accuracy 0.99901 against the true 0.99900
```

With 11 test samples on 2 ranks the sampler repeats sample 0, which the model gets right, so the summed metric reads 9/12 = 0.7500 instead of the true 8/11 = 0.7273. The distortion shrinks as the dataset grows (2.8 points at $n = 11$, 0.03 points at $n = 101$, 0.001 points at $n = 1{,}001$ in the example, never exactly zero), so it is easy to miss and is worst on small evaluation sets. The fix is to gather the per-sample predictions and drop the padded entries, or to evaluate without padding on one process.

### Step 4: gradient accumulation is data parallelism in time

```python
import random

# Step 4: gradient accumulation is data parallelism in time. One batch of 64 against 4 micro-batches of 16.
random.seed(0)
D = 3
w_true = [1.5, -2.0, 0.5]
X = [[random.gauss(0, 1) for _ in range(D)] for _ in range(64)]
Y = [sum(a * b for a, b in zip(x, w_true)) + random.gauss(0, 0.1) for x in X]
w = [0.0] * D

def grad_sum(rows):
    """Sum over rows of the per-row gradient of the squared error (no division)."""
    g = [0.0] * D
    for x, y in rows:
        r = sum(a * b for a, b in zip(x, w)) - y
        for j in range(D):
            g[j] += 2 * r * x[j]
    return g

data = list(zip(X, Y))
full = [v / 64 for v in grad_sum(data)]
micro = [data[i * 16:(i + 1) * 16] for i in range(4)]
acc_wrong = [0.0] * D
acc_right = [0.0] * D
for m in micro:
    g = [v / 16 for v in grad_sum(m)]                       # the mean loss of a micro-batch of 16
    acc_wrong = [a + b for a, b in zip(acc_wrong, g)]       # accumulate without dividing by the number of micro-batches
    acc_right = [a + b / 4 for a, b in zip(acc_right, g)]   # divide each micro-batch's loss by 4 (loss / accumulation steps)
print("full batch of 64            :", [round(v, 6) for v in full])
print("4 micro-batches, loss / 4   :", [round(v, 6) for v in acc_right], f"  max difference {max(abs(a - b) for a, b in zip(acc_right, full)):.1e}")
print("4 micro-batches, no division:", [round(v, 6) for v in acc_wrong], f"  ratio to the full gradient {acc_wrong[0] / full[0]:.3f}")
```

**Output:**

```text
full batch of 64            : [-2.651509, 5.160351, -1.547835]
4 micro-batches, loss / 4   : [-2.651509, 5.160351, -1.547835]   max difference 8.9e-16
4 micro-batches, no division: [-10.606036, 20.641404, -6.191338]   ratio to the full gradient 4.000
```

Four micro-batches of 16 with each loss divided by 4 give the full-batch gradient to $10^{-15}$. Without the division the accumulated gradient is exactly 4 times too large, the same "sum instead of mean" error as Step 2, now in time instead of across GPUs.

### Stretch

Extend Program 1 to batch normalisation. In a data-parallel run each GPU computes batch statistics over its own shard. Show on the toy data that the per-shard statistics differ from the global ones, and explain why the equality of gradients no longer holds exactly. Then work out what a synchronised batch norm would have to communicate. No solution is given.

### What you should have noticed

Every data-parallel failure in this lab is the same arithmetic done on the wrong denominator: a sum where a mean belongs (Steps 2 and 4), a count of samples that includes padding (Step 3). The communication itself, in Step 1, is simple and exact. The cost of the communication, $2(P-1)/P$ times the gradient size per GPU, is almost independent of the number of GPUs, which is what lets data parallelism scale, and why its limit is the memory of one GPU.

---

## 7. Operational Validation Checkpoints

<details>
<summary><b>Scenario 1: Throughput per GPU falls from 100% to 60% when a job moves from 8 to 64 GPUs on a network slower than the one inside a node. How do you decide whether communication is the cause, and what do you change?</b></summary>

**Analysis:** The ring's per-GPU volume hardly changes between 8 and 64 GPUs (25.35 GB against 28.51 GB for the 7B gradients), so a fall like that points to a slower link being used for the all-reduce, or to overlap running out. **Check to run:** time one step with the all-reduce disabled (use `no_sync()` for a few steps) and with it enabled; the gap is the exposed communication. Compare it with the ring's lower bound, the gradient bytes times $2(P-1)/P$ divided by the bandwidth you believe you have. A gap close to that bound means the network is the limit. **Changes:** accumulate gradients over more micro-batches per sync (Program 4: from 31% to 79% in the assumed case), tune `bucket_cap_mb` (the paper says to measure), or enlarge the per-GPU micro-batch so each GPU computes longer per byte communicated.
</details>

<details>
<summary><b>Scenario 2: Validation accuracy changes in the third decimal when the same checkpoint is evaluated on 1 GPU and on 8, with no randomness anywhere. What is the likely cause?</b></summary>

**Analysis:** A distributed sampler padded the dataset so every rank has the same number of samples, and a few samples were scored twice (Lab Step 3: 0.7500 against 0.7273 with 11 samples; the error is largest on small sets). **Check to run:** gather the sample indices seen by all ranks and look for duplicates, or count the total number of samples scored and compare it with the dataset size. **Fix:** deduplicate by index before computing the metric (or evaluate with a sampler that does not pad and handle the ragged last batch).
</details>

<details>
<summary><b>Scenario 3: A training run that was stable on 1 GPU diverges as soon as it is launched on 8, with the same per-GPU batch and learning rate. Name two causes and how to tell them apart.</b></summary>

**Analysis:** First, the gradient reduction may be a sum instead of a mean, which makes the effective learning rate 8 times larger; Lab Step 2 shows a sharp threshold (0.75 in the toy) between stable and diverging. Second, the global batch is 8 times larger, which changes the optimisation problem even with a correct mean; the DDP paper's Figure 11 shows a larger batch needing a smaller learning rate when synchronisation is skipped. **Check to run:** compare the gradient norm of step 1 on 1 GPU (global batch $B$) with the gradient norm on 8 GPUs at the same global batch $B$ (per-GPU batch $B/8$): they should match to float precision if the reduction is a mean; if the 8-GPU norm is 8 times larger, it is a sum. Then change the learning rate, not the code, to handle the larger batch.
</details>

---

## Key takeaways

- **What is data parallelism?** Every GPU holds a full copy of the model and processes a different slice of the batch; the gradients are averaged with an all-reduce so every copy makes the same update.
- **Why is averaging exact?** The gradient of the mean loss over the batch is the mean of the shard gradients when shards have equal size (Program 1: differences of 1e-15 for 2, 4 and 8 workers), and weighting by shard size fixes uneven shards (error 0.24 without it).
- **What breaks the equality in practice?** A sum instead of a mean acts as a learning rate K times larger (the toy diverged from K = 8, where lr 0.8 passed the limit 0.750), uneven shards bias the mean of means, and a padding sampler counts repeated samples twice in an evaluation metric.
- **How many bytes does a ring all-reduce move per GPU?** 2(P-1)/P times the gradient size: 1.0x for 2 GPUs, 1.75x for 8, under 2x for any count, so it is almost independent of P (25.35 GB at P = 8 against 28.51 GB at P = 64 for 7.24 billion BF16 gradients).
- **What does DDP add?** It broadcasts the starting weights, packs gradients into buckets (25 MB default, which a measured run showed taking effect from the second backward pass), starts each bucket's all-reduce while the backward pass continues, and `no_sync()` skips the all-reduce for accumulation (4 calls became 1).
- **When does the all-reduce hide behind compute?** When its time is below about two thirds of a micro-batch's compute time (the backward pass); beyond that it is exposed, which happens first when the per-GPU compute shrinks (strong scaling) or the bandwidth is low.
- **What is data parallelism's hard limit?** Replication: each GPU holds all 16 bytes per parameter of model states, 107.9 GiB for a 7.24-billion-parameter model whether there are 8 GPUs or 512, so a model that does not fit on one GPU never fits.
- **What does accumulation do?** Gradient accumulation is data parallelism in time: four micro-batches with each loss divided by 4 give the full-batch gradient, and without the division the gradient is exactly 4 times too large.

## Glossary: terms in one line

- **data parallelism (DP)**: replicating the model on every GPU and giving each GPU a different slice of the batch.
- **all-reduce**: a collective that sums (or averages) a tensor across all processes and leaves the result on every one of them.
- **ring all-reduce**: an all-reduce in which each GPU sends only to its neighbour in a ring, in a reduce-scatter phase followed by an all-gather phase, moving 2(P-1)/P of the data per GPU.
- **reduce-scatter**: the first phase, after which each GPU holds the finished sum of one chunk.
- **all-gather**: the second phase, in which the finished chunks are circulated so every GPU holds all of them.
- **gradient bucket**: a group of gradients packed together so one all-reduce moves them (25 MB by default in DDP).
- **overlap**: starting the all-reduce of finished gradients while the backward pass is still computing the rest.
- **`no_sync()`**: a DDP context manager that skips the all-reduce so gradients accumulate locally over micro-batches.
- **global batch**: per-GPU batch times the number of GPUs times the number of accumulated micro-batches.
- **weak and strong scaling**: adding GPUs while keeping the per-GPU work fixed (weak) or the total work fixed (strong).
- **gloo / NCCL**: the CPU-capable and NVIDIA-GPU communication backends of `torch.distributed`.

---

## Further Reading & Sources

All of these were opened on 2026-12-24 for this lesson.

- [PyTorch Distributed: Experiences on Accelerating Data Parallel Training (Li et al., 2020)](https://arxiv.org/abs/2006.15704): Section 3.2.3 (overlap), 3.2.4 and `no_sync`, 4.1 (construction and buffers), 4.2 (buckets, 25 MB), 5.3 (scalability on up to 256 GPUs), Figure 11.
- [ZeRO: Memory Optimizations Toward Training Trillion Parameter Models (Rajbhandari et al., 2020)](https://arxiv.org/abs/1910.02054): Section 2.1 (data parallelism replicates the parameters), Section 3.1 (16 bytes per parameter, K = 12, GPT-2 1.5B needs 24 GB).
- [NVIDIA A100 Tensor Core GPU data sheet (Jun 2021)](https://www.nvidia.com/content/dam/en-zz/Solutions/Data-Center/a100/pdf/nvidia-a100-datasheet-us-nvidia-1758950-r4-web.pdf): NVLink 600 GB/s and PCIe Gen4 64 GB/s.
- [Mistral-7B-v0.1 on the Hugging Face Hub](https://huggingface.co/mistralai/Mistral-7B-v0.1): `model.safetensors.index.json` read for the weight size.
- [PyTorch `DistributedDataParallel` (version 2.16)](https://docs.pytorch.org/docs/2.16/generated/torch.nn.parallel.DistributedDataParallel.html): `init_sync`, `bucket_cap_mb`, `no_sync()`, buffers broadcast from rank 0, one process per GPU, NCCL recommended for GPUs.

## Next

[Module 10: Model and Tensor Parallelism](../10-model-and-tensor-parallelism/README.md)
