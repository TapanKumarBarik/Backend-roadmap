# Module 07: Mixed Precision Training

> **Difficulty**: Intermediate | **Estimated Time**: 50m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Mixed-Precision Training**
> Run the heavy matrix multiplies in a fast 16-bit format and keep everything numerically fragile in FP32. Three devices make that safe: an **FP32 master copy** of the weights (so small updates are not absorbed), **FP32 for reductions** such as softmax, normalisation and the loss, and, for FP16 only, a **loss scale** that lifts tiny gradients above FP16's underflow floor. BF16 has FP32's exponent range, so it skips the loss scale, but it still needs the master weights.

---

## 1. The question this lesson answers

[Module 06](../06-numeric-formats-fp32-fp16-bf16/README.md) showed what FP16 and BF16 can and cannot hold. This module uses those facts to answer a practical question: **a GPU multiplies 16-bit matrices several times faster than 32-bit ones, so why is training not simply done in 16 bits, and what is the minimum set of tricks that makes 16-bit training behave like 32-bit training?**

After this module you will be able to:

- Say which tensors of a training step live in 16 bits and which stay in FP32, and why each one is where it is.
- Reproduce the two failures of pure-FP16 training (weight updates that vanish, gradients that flush to zero) and show that the master copy and the loss scale each fix exactly one.
- Compute the window of gradient sizes FP16 can hold for a given loss scale, and the largest safe scale for a gradient.
- Replay the dynamic loss-scaling state machine, and write the PyTorch loop for FP16 (with `unscale_` before clipping) and for BF16.
- State honestly what mixed precision saves (activation memory, matmul time) and what it does not save (the 16 bytes per parameter of model states).

Everything below was run. Pure-Python programs use only the standard library, so the Run button works. The PyTorch programs ran on this machine's GPU (an RTX PRO 500 Blackwell laptop GPU with 6,113 MiB of memory) on 2026-12-24 with torch 2.14.1 for CUDA 13.0. They are plain code blocks, and every output printed under them is pasted from that run.

---

## 2. Visual Mental Models

### One training step, and where each precision lives

The authoritative weights never leave FP32. A 16-bit copy is cast from them for the forward and backward pass, the gradients flow back in 16 bits, and the optimiser applies the update to the FP32 weights.

```mermaid
flowchart TD
    M["FP32 master weights<br/>+ Adam m and v (FP32)"] -- cast --> W["16-bit weights"]
    W --> F["Forward in 16 bits<br/>softmax, norms, loss in FP32"]
    F -- loss times S --> B["Backward in 16 bits<br/>gradients carry the factor S"]
    B -- divide by S in FP32 --> U["Update the FP32 master"]
    U --> M
```

### Which failure each device fixes

Mixed precision is not one trick but three, because FP16 fails in two different ways. A range failure (gradients below 6e-8) is fixed by moving the exponent. A precision failure (an update smaller than half a step) is fixed by doing the update in a wider format.

```mermaid
flowchart TD
    P["Pure FP16 training fails"] --> R["Range failure:<br/>small gradients become 0"]
    P --> Q["Precision failure:<br/>small updates are absorbed"]
    R -- "FP16: loss scale S, BF16: wider exponent" --> RF["Gradients survive"]
    Q -- "FP32 master weights and accumulators" --> QF["Updates survive"]
```

### The dynamic loss scaler as a state machine

A fixed scale is a guess. PyTorch's `GradScaler` adjusts it from what it sees: if any gradient is `inf` or `NaN` it skips the update and halves the scale, and after a run of clean steps it doubles the scale.

```mermaid
flowchart TD
    S["Backward with scale S"] --> C{"Any inf or NaN<br/>in the gradients?"}
    C -- yes --> K["Skip the update<br/>S = S / 2, clean count = 0"]
    C -- no --> O["Unscale, update master<br/>clean count + 1"]
    O --> G{"Clean count<br/>reached the interval?"}
    G -- yes --> D["S = S * 2, count = 0"]
```

---

## 3. The Mechanics

### Why mix at all: speed, bandwidth, and one cost

- **Speed.** Matrix units on the GPU multiply 16-bit inputs far faster than 32-bit ones. NVIDIA's A100 data sheet (June 2021 edition, read 2026-12-24) lists FP32 at 19.5 TFLOPS, TF32 Tensor Core at 156, and BFLOAT16 and FP16 Tensor Core at 312 TFLOPS each (dense; 624 with sparsity). Peak FP16 over peak FP32 is 16 times. Real training speed-ups are smaller because the rest of the step (normalisation, element-wise operations, memory traffic) does not speed up by 16. The lesson measures what this machine achieves below.
- **Memory and bandwidth.** Activations stored in 16 bits take half the space and half the memory traffic. The Mixed Precision Training paper (Micikevicius et al., ICLR 2018, [arXiv:1710.03740](https://arxiv.org/abs/1710.03740), Section 3.1) notes that training memory is dominated by activations, so overall consumption is "roughly halved".
- **The cost.** The 16 bytes per parameter that [Module 05](../05-calculating-a-models-memory-requirements/README.md) charged for training do not shrink. All-FP32 Adam needs weight 4 + gradient 4 + two moments 8 = 16 bytes. The mixed scheme needs a 2-byte weight copy, a 2-byte gradient, an FP32 master 4, and two FP32 moments 8 = 16 bytes. The same total, and the paper itself says the extra weight copy raises weight memory by 50% (Section 3.1). The saving is in activations, not in model states.

### Device 1: the FP32 master copy

An update is $w \leftarrow w - \eta g$. Two things can make it vanish in FP16, and Section 3.1 of the paper names both. First, an update below $2^{-24}$ is zero in FP16 (the smallest subnormal): the paper's Figure 2b shows about 5% of weight-gradient values in a speech model with exponents below $-24$. Second, even a representable update disappears if the weight is at least 2,048 times larger than the update, because adding it right-shifts the update past the 10 mantissa bits. The lab below finds that 2,048 by bisection.

The fix is to keep the authoritative weights in FP32, update them there, and cast a 16-bit copy for each forward and backward pass. In the paper's Mandarin speech experiment, updating FP16 weights directly lost 80% relative accuracy, while the FP32 master copy matched FP32 training.

### Device 2: loss scaling (FP16 only)

Gradients are mostly small. The paper's Figure 3 is a histogram of activation gradients collected from all layers of a Multibox SSD detector during FP32 training: per its caption 67% of the values are zero and 2% sit in $[2^{-24}, 2^{-23})$. A network like that diverged in FP16 and matched FP32 once the loss was multiplied by 8 (Table 2: baseline 76.9% mAP, FP16 without scaling "diverges", FP16 with scaling 77.1%).

By the chain rule, multiplying the loss by $S$ multiplies every gradient in the backward pass by $S$. That slides the FP16 window of representable gradient sizes down by $S$ at no cost in mantissa precision. Before the optimiser step the gradients must be divided by $S$ again, in FP32, so the update is the true one; the paper recommends doing this right after the backward pass and before clipping or weight decay so no hyperparameter changes meaning.

How to choose $S$? The paper's rule for a constant scale: pick it so that $S$ times the largest gradient magnitude stays below 65,504. A larger scale has no downside "as long as it does not cause overflow", because an overflow puts `inf` and `NaN` into the gradients, which would "irreversibly damage the weights after an update". The paper therefore skips the update when it detects an overflow. It used constant scales between 8 and 32K (and the bigLSTM language model needed 128). A *dynamic* scaler automates that search, and it is what PyTorch ships.

### BF16: no loss scale, still a master copy

BF16's exponent covers the same range as FP32, so gradients that vanish in FP16 are ordinary BF16 numbers. The BF16 paper (Kalamkar et al., [arXiv:1905.12322](https://arxiv.org/abs/1905.12322)) says its extended range "can now represent smaller gradient values without applying complicated loss scaling methods", and its Figure 1 data flow still keeps an FP32 copy of the weights for the update step. The reason is Module 06's absorption: BF16 has 7 mantissa bits, so a BF16 weight absorbs any update smaller than 1/256 of its size (Lab Step 2). Loss scaling solves a range problem; the master copy solves a precision problem; FP16 has both, BF16 only the second.

### `torch.autocast`: a dtype policy per operation

You do not cast layer by layer. `torch.autocast` runs each operation in a dtype chosen by a policy, and leaves the model's parameters in FP32 (the PyTorch documentation says "You should not call half() or bfloat16() on your model(s) or inputs when using autocasting"). From the PyTorch 2.16 AMP page (read 2026-12-24), for CUDA:

| Runs in float16 under `autocast(float16)` | Runs in float32 |
| :--- | :--- |
| `linear`, `matmul`, `mm`, `bmm`, `addmm`, `baddbmm`, `conv1d` to `conv3d`, `conv_transpose`, `prelu`, `GRUCell`, `LSTMCell`, `RNNCell` | `softmax`, `log_softmax`, `softmin`, `cross_entropy`, `nll_loss`, `mse_loss`, `layer_norm`, `group_norm`, `exp`, `log`, `pow`, `sum`, `prod`, `cumsum`, `cumprod`, `norm`, `rsqrt`, `reciprocal` and others |

Operations in neither list run in whatever dtype their inputs have. The program in the CLI section prints the dtypes this policy produces, including the surprise that `logits + 1` stays 16-bit while `logits.sum()` becomes FP32. The documentation also says autocast "should wrap only the forward pass(es) of your network, including the loss computation(s)", so `backward()` is called outside the `with` block.

### Gradient clipping and accumulation with a scaler

PyTorch's AMP examples page (read 2026-12-24) gives the order: `scaler.scale(loss).backward()`, then `scaler.unscale_(optimizer)`, then `clip_grad_norm_`, then `scaler.step(optimizer)` (which skips the update if any gradient is `inf` or `NaN` and does not unscale a second time), then `scaler.update()`. Clipping before `unscale_` would compare a scaled norm with a threshold meant for real gradients. With gradient accumulation the gradients must stay scaled, with a constant scale, until the whole effective batch has been accumulated; `unscale_` is called once, just before `step`, and calling it twice between updates raises a `RuntimeError`.

### Four configurations side by side

| Configuration | Matmul speed (A100 peak, dense) | Activation memory | Model-state bytes per parameter | Loss scale? | Characteristic failure |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Full FP32 | 19.5 TFLOPS (TF32: 156) | 1x | 16 | no | slow, large activations |
| Pure FP16 (no master, no scaler) | 312 TFLOPS | about 0.5x | 8 (2+2+2+2) | needed, missing | updates absorbed, gradients flush to 0 |
| FP16 + FP32 master + `GradScaler` | 312 TFLOPS | about 0.5x | 16 (2+2+4+4+4) | yes, dynamic | forward overflow above 65,504 |
| BF16 autocast + FP32 master | 312 TFLOPS | about 0.5x | 16 | no | coarse 7-bit mantissa if reductions are not FP32 |

---

## 4. Worked Example

> [!NOTE]
> **Constructed, not a real incident.** The numbers are chosen to show the mechanism. Each one is computed by the program below.

**Setup.** A training run's backward pass produces gradient values of very different sizes in the same tensor: a few around $3 \times 10^{-4}$, many around $10^{-6}$ to $10^{-7}$, and a tail of $10^{-9}$. All of these are normal for activation gradients when the loss is averaged over many tokens. Question: what does FP16 do with them with and without a loss scale of $2^{16} = 65{,}536$ (the default starting scale of PyTorch's `GradScaler`)?

**The window.** FP16 can hold magnitudes from $5.96 \times 10^{-8}$ to $65{,}504$. After multiplying by $S$ a gradient $g$ is stored as $gS$, so the window of *original* gradient sizes that survives is $[5.96 \times 10^{-8} / S,\ 65{,}504 / S]$. Doubling $S$ slides the window down by one power of two, in both directions at once: it rescues small gradients and endangers large ones. The program prints the window for several scales and then the actual storage of six gradients.

```python
import math
import struct

def fp16(x):
    try:
        return struct.unpack(">e", struct.pack(">e", x))[0]
    except OverflowError:
        return math.inf if x > 0 else -math.inf

# FP16 keeps gradients between about 6e-8 (smallest subnormal) and 65,504 (largest finite).
# Multiplying the loss by S multiplies every gradient by S, which slides that window down by S.
print("window of ORIGINAL gradient sizes that FP16 can hold, for each loss scale S")
print(f"{'S':>8} {'smallest g kept':>16} {'largest g kept':>16}")
for k in (0, 4, 8, 12, 16, 20, 24):
    S = 2.0 ** k
    print(f"{'2^' + str(k):>8} {5.960464477539063e-08 / S:>16.3e} {65504 / S:>16.3e}")

# Four gradients of different sizes, stored in FP16 raw and scaled by 2^16 (the GradScaler default start).
S = 2.0 ** 16
print(f"\nS = 2^16 = {S:,.0f}")
print(f"{'true g':>10} | {'stored raw':>12} {'error':>8} | {'stored scaled':>14} {'unscaled in fp32':>17} {'error':>8}")
for g in (3e-4, 1e-6, 1e-7, 3e-8, 1e-9, 0.5):
    raw = fp16(g)
    sc = fp16(g * S)
    back = sc / S if abs(sc) != math.inf else math.inf
    err = lambda v: "inf" if v == math.inf else f"{abs(v - g) / g:.1%}"
    print(f"{g:>10.1e} | {raw:>12.3e} {err(raw):>8} | {sc:>14.4e} {back:>17.3e} {err(back):>8}")
```

**Output:**

```text
window of ORIGINAL gradient sizes that FP16 can hold, for each loss scale S
       S  smallest g kept   largest g kept
     2^0        5.960e-08        6.550e+04
     2^4        3.725e-09        4.094e+03
     2^8        2.328e-10        2.559e+02
    2^12        1.455e-11        1.599e+01
    2^16        9.095e-13        9.995e-01
    2^20        5.684e-14        6.247e-02
    2^24        3.553e-15        3.904e-03

S = 2^16 = 65,536
    true g |   stored raw    error |  stored scaled  unscaled in fp32    error
   3.0e-04 |    2.999e-04     0.0% |     1.9656e+01         2.999e-04     0.0%
   1.0e-06 |    1.013e-06     1.3% |     6.5552e-02         1.000e-06     0.0%
   1.0e-07 |    1.192e-07    19.2% |     6.5536e-03         1.000e-07     0.0%
   3.0e-08 |    5.960e-08    98.7% |     1.9665e-03         3.001e-08     0.0%
   1.0e-09 |    0.000e+00   100.0% |     6.5565e-05         1.000e-09     0.0%
   5.0e-01 |    5.000e-01     0.0% |     3.2768e+04         5.000e-01     0.0%
```

Read the second table. Without scaling, $10^{-7}$ is stored as $1.19 \times 10^{-7}$ (a 19% error), $3 \times 10^{-8}$ becomes $5.96 \times 10^{-8}$ (99% off, because it sits just above half the smallest subnormal) and $10^{-9}$ becomes exactly 0. With $S = 2^{16}$ every one of them is stored as a comfortably normal number and recovered after dividing by $S$ in FP32 to better than 0.1%. The price is in the first table: at $2^{16}$ the largest gradient that fits is 0.9995, so the entry `0.5` is stored as 32,768 (a power of two below the ceiling) but a gradient of 1.5 would have overflowed. Everything in the scheme is about keeping the distribution of gradients inside that window, and the dynamic scaler is a way of finding where the window should sit.

**The memory side.** For a 7,241,732,096-parameter model (Mistral-7B's count from Module 06), model states at 16 bytes per parameter are 107.9 GiB, whether the weights are FP32 (4 + 4 + 4 + 4) or mixed (2 + 2 + 4 + 4 + 4). That does not fit in one 80 GiB GPU before a single activation is stored. Mixed precision makes the activations half as big and the matmuls faster; it does not make the model fit. Modules 09 to 11 are about splitting the states.

---

## 5. Runnable Python Example

### Program 1: the master copy, in numbers

A weight of 1.0 receives 1,000 updates of $-10^{-4}$. The ideal result is 0.9. The program runs it with the weight stored in FP32, FP16, BF16, and with an FP32 master plus an FP16 working copy; then asks, for several weight sizes, whether an FP16 weight moves at all under a $10^{-4}$ update; then adds up the bytes per parameter of three storage schemes. It uses the rounding function from Module 06, Program 2, shortened.

```python
import math

def quantize(x, ebits, mbits):
    if x == 0 or x != x or abs(x) == math.inf:
        return x
    bias = 2 ** (ebits - 1) - 1
    e = max(math.frexp(abs(x))[1] - 1, 1 - bias)
    quantum = 2.0 ** (e - mbits)
    q = round(abs(x) / quantum) * quantum
    return math.copysign(math.inf if q > (2 - 2.0 ** -mbits) * 2.0 ** (2 ** ebits - 2 - bias) else q, x)

FP32, FP16, BF16 = (8, 23), (5, 10), (8, 7)
def r(x, f): return quantize(x, *f)

# 1. A weight of 1.0 receives 1,000 updates of 1e-4 (ideal result 0.9). Where is the weight stored?
print("1,000 updates of -1e-4 on a weight that starts at 1.0 (ideal: 0.9)")
w32 = w16 = wbf = 1.0
master, working = 1.0, 1.0
for _ in range(1000):
    w32 = r(w32 - 1e-4, FP32)
    w16 = r(w16 - 1e-4, FP16)
    wbf = r(wbf - 1e-4, BF16)
    master = r(master - 1e-4, FP32)            # the update lands on an FP32 master copy ...
    working = r(master, FP16)                  # ... and the forward pass uses a 16-bit copy of it
print(f"  weights kept in fp32 : {w32:.7f}")
print(f"  weights kept in fp16 : {w16:.7f}   (never moved)")
print(f"  weights kept in bf16 : {wbf:.7f}   (never moved)")
print(f"  fp32 master + fp16 copy: master {master:.7f}, the fp16 copy used in the forward pass {working:.7f}")

# 2. Which weight sizes can an FP16 weight absorb a 1e-4 update at? The paper's rule: lost if |w| / |update| >= 2048.
print("\nupdate 1e-4 applied to an fp16 weight of size w: does it move?")
print(f"{'w':>6} {'w / update':>11} {'fp16 step at w':>15} {'new w':>12} {'moved':>6} {'rule: ratio >= 2048':>20}")
for w in (0.01, 0.05, 0.1, 0.2, 0.3, 0.5, 1.0, 2.0):
    w = r(w, FP16)
    new = r(w - 1e-4, FP16)
    step = 2.0 ** (math.floor(math.log2(w)) - 10)
    print(f"{w:>6.3f} {w / 1e-4:>11,.0f} {step:>15.3e} {new:>12.7f} {str(new != w):>6} {str(w / 1e-4 >= 2048):>20}")

# 3. What the master copy costs per parameter (bytes), and what it means for a 7B model.
print("\nbytes per parameter for training with Adam")
schemes = {
    "all fp32 (w, grad, m, v)": 4 + 4 + 4 + 4,
    "fp16 copy + fp32 master (2 + 2 + 4 master + 4 m + 4 v)": 2 + 2 + 4 + 4 + 4,
    "fp16 only, no master (2 + 2 + 2 m + 2 v), unstable": 2 + 2 + 2 + 2,
}
params = 7_241_732_096
for name, b in schemes.items():
    print(f"  {name:<56} {b:>2} B  -> {params * b / 2**30:7.1f} GiB for {params:,} parameters")
```

**Output:**

```text
1,000 updates of -1e-4 on a weight that starts at 1.0 (ideal: 0.9)
  weights kept in fp32 : 0.8999834
  weights kept in fp16 : 1.0000000   (never moved)
  weights kept in bf16 : 1.0000000   (never moved)
  fp32 master + fp16 copy: master 0.8999834, the fp16 copy used in the forward pass 0.8999023

update 1e-4 applied to an fp16 weight of size w: does it move?
     w  w / update  fp16 step at w        new w  moved  rule: ratio >= 2048
 0.010         100       7.629e-06    0.0099030   True                False
 0.050         500       3.052e-05    0.0498962   True                False
 0.100       1,000       6.104e-05    0.0998535   True                False
 0.200       2,000       1.221e-04    0.1998291   True                False
 0.300       3,000       2.441e-04    0.3000488  False                 True
 0.500       5,000       4.883e-04    0.5000000  False                 True
 1.000      10,000       9.766e-04    1.0000000  False                 True
 2.000      20,000       1.953e-03    2.0000000  False                 True

bytes per parameter for training with Adam
  all fp32 (w, grad, m, v)                                 16 B  ->   107.9 GiB for 7,241,732,096 parameters
  fp16 copy + fp32 master (2 + 2 + 4 master + 4 m + 4 v)   16 B  ->   107.9 GiB for 7,241,732,096 parameters
  fp16 only, no master (2 + 2 + 2 m + 2 v), unstable        8 B  ->    54.0 GiB for 7,241,732,096 parameters
```

The FP32 weight reaches 0.8999834 (the $1.7 \times 10^{-5}$ shortfall is FP32's own rounding over 1,000 steps). The FP16 and BF16 weights never move: the update is below half a step, and every addition rounds back to 1.0. With the master copy, the FP32 value moves correctly and the 16-bit copy used in the forward pass is the master rounded to the FP16 grid, 0.8999023 (grid points near 0.9 are 0.00049 apart). In the second table the threshold is visible: weights of 0.3 and above do not move under a $10^{-4}$ update, which is the point where the ratio passes 2,048 (the paper's rule). Even where it does move, it moves by a whole step: the weight 0.1 goes to 0.0998535, a change of $6.1 \times 10^{-5}$ instead of $1.0 \times 10^{-4}$, a 39% error in that single update. The last table shows why people tolerate the extra copy: the "fp16 only, no master" row would use 54.0 GiB, half as much, but it is the unstable one.

### Program 2: loss scaling on a model you can read

A real network hides the mechanism, so this one has four weights: $y = w \cdot x$, squared error, 128 rows. The loss is divided by $2^{20}$ instead of by 128, to stand in for an average over about a million tokens, and the learning rate is raised by the same factor so the actual update has an ordinary size. This is a constructed setting: it is what makes every per-row gradient tiny, as it is in large-batch language-model training. The forward pass is computed in float64 (the lesson is about the backward pass) and the gradients are squeezed into FP16 or BF16, with the sum over rows accumulated wide and then rounded, as a tensor core does. Part 1 looks at one late-training snapshot across loss scales; Part 2 trains for 60 steps with a master copy in every row, comparing no scaling, a static scale of $2^{16}$ and a dynamic scaler that starts too high on purpose.

```python
import math
import random

def quantize(x, ebits, mbits):
    if x == 0 or x != x or abs(x) == math.inf:
        return x
    bias = 2 ** (ebits - 1) - 1
    e = max(math.frexp(abs(x))[1] - 1, 1 - bias)
    quantum = 2.0 ** (e - mbits)
    q = round(abs(x) / quantum) * quantum
    return math.copysign(math.inf if q > (2 - 2.0 ** -mbits) * 2.0 ** (2 ** ebits - 2 - bias) else q, x)

FMT = {"fp16": (5, 10), "bf16": (8, 7)}

# A tiny model you can read: y = w . x, squared error, D = 4 weights, 128 training rows.
# The loss is divided by 2**20 (not by 128) to stand in for an average over about a million tokens,
# which is what makes every per-row gradient tiny. The learning rate is raised by the same factor so the
# updates have an ordinary size.
random.seed(0)
D, ROWS, BIG = 4, 128, 2 ** 20
LR = 0.25 * BIG / ROWS
w_true = [random.gauss(0, 1) for _ in range(D)]
X = [[random.gauss(0, 1) for _ in range(D)] for _ in range(ROWS)]
T = [sum(a * b for a, b in zip(x, w_true)) for x in X]

def backward(w, scale, fmt):
    """Forward in float64 (the lesson is about the backward pass), then squeeze the gradients into `fmt`.
    Returns (loss, unscaled gradient, share of per-row gradients that became 0, all finite?)."""
    r_ = [sum(a * b for a, b in zip(x, w)) - t for x, t in zip(X, T)]
    loss = sum(v * v for v in r_) / ROWS
    if fmt == "fp32":
        dy = [2 * v / BIG for v in r_]
        return loss, [sum(X[i][j] * dy[i] for i in range(ROWS)) for j in range(D)], 0.0, True
    e, m = FMT[fmt]
    dy = [quantize(2 * v / BIG * scale, e, m) for v in r_]           # the scaled gradient, stored in 16 bits
    g = [quantize(sum(X[i][j] * dy[i] for i in range(ROWS)), e, m) for j in range(D)]   # wide sum, stored in 16 bits
    ok = all(abs(v) != math.inf and v == v for v in g)
    return loss, [v / scale for v in g], sum(v == 0 for v in dy) / ROWS, ok

# Part 1: one late-training snapshot (weights close to the answer), many loss scales.
w = [a + 0.003 * random.gauss(0, 1) for a in w_true]
_, g_ref, _, _ = backward(w, 1.0, "fp32")
norm = lambda v: math.sqrt(sum(a * a for a in v))
print("Part 1: gradient quality at one snapshot, relative error against the fp32 gradient")
print(f"{'format':>6} {'scale':>6} {'dy == 0':>9} {'finite?':>8} {'rel. error':>11}")
for fmt, ks in (("fp16", (0, 8, 16, 20, 24, 32, 40, 44)), ("bf16", (0, 40))):
    for k in ks:
        _, g, zero, ok = backward(w, 2.0 ** k, fmt)
        err = norm([a - b for a, b in zip(g, g_ref)]) / norm(g_ref) if ok else float("nan")
        print(f"{fmt:>6} {'2^' + str(k):>6} {100 * zero:8.1f}% {str(ok):>8} {err:11.4f}")

# Part 2: train from w = 0 with SGD. The weights are the fp32 master copy; gradients are 16-bit.
class DynamicScaler:
    """The same rule as torch.amp.GradScaler: halve on inf/NaN and skip the step, double after `interval` clean steps."""
    def __init__(self, init, interval):
        self.scale, self.interval, self.good, self.skipped = init, interval, 0, 0
    def update(self, finite):
        if not finite:
            self.scale, self.good, self.skipped = self.scale * 0.5, 0, self.skipped + 1
        else:
            self.good += 1
            if self.good == self.interval:
                self.scale, self.good = self.scale * 2.0, 0

def train(fmt, mode, steps=60):
    w = [0.0] * D
    scaler = DynamicScaler(2.0 ** 46, 5) if mode == "dynamic" else None
    losses, trace = [], []
    for _ in range(steps):
        s = scaler.scale if scaler else {"none": 1.0, "static": 2.0 ** 16}[mode]
        loss, g, _, ok = backward(w, s, fmt)
        losses.append(loss)
        if scaler:
            trace.append(scaler.scale)
            scaler.update(ok)
        if ok:
            w = [a - LR * b for a, b in zip(w, g)]
    return losses, (scaler.skipped if scaler else 0), max(abs(a - b) for a, b in zip(w, w_true)), trace

print("\nPart 2: 60 SGD steps from w = 0 (fp32 master weights in every row)")
print(f"{'format':>6} {'loss scaling':>13} {'loss@5':>10} {'loss@30':>10} {'loss@59':>10} {'skipped':>8} {'max|w-w*|':>10}")
for fmt, mode in (("fp32", "none"), ("fp16", "none"), ("fp16", "static"), ("fp16", "dynamic"), ("bf16", "none")):
    L, skipped, err, trace = train(fmt, mode)
    if mode == "dynamic":
        dyn_trace = trace
    print(f"{fmt:>6} {mode:>13} {L[5]:10.2e} {L[30]:10.2e} {L[59]:10.2e} {skipped:8d} {err:10.2e}")
print("\nscale used by the dynamic scaler at steps 0, 5, 10, ... (it starts at 2^46, too high on purpose):")
print(" ", [f"2^{round(math.log2(s))}" for s in dyn_trace[::5]])
```

**Output:**

```text
Part 1: gradient quality at one snapshot, relative error against the fp32 gradient
format  scale   dy == 0  finite?  rel. error
  fp16    2^0    100.0%     True      1.0000
  fp16    2^8      2.3%     True      0.0017
  fp16   2^16      0.0%     True      0.0003
  fp16   2^20      0.0%     True      0.0003
  fp16   2^24      0.0%     True      0.0003
  fp16   2^32      0.0%     True      0.0003
  fp16   2^40      0.0%    False         nan
  fp16   2^44      0.0%    False         nan
  bf16    2^0      0.0%     True      0.0020
  bf16   2^40      0.0%     True      0.0020

Part 2: 60 SGD steps from w = 0 (fp32 master weights in every row)
format  loss scaling     loss@5    loss@30    loss@59  skipped  max|w-w*|
  fp32          none   1.14e-03   6.89e-15   2.86e-27        0   2.80e-14
  fp16          none   1.11e-03   2.23e-05   2.23e-05        0   4.61e-03
  fp16        static   1.14e-03   1.19e-14   5.58e-15        0   7.24e-08
  fp16       dynamic   3.92e+00   9.35e-07   3.70e-19       19   3.19e-10
  bf16          none   1.15e-03   7.00e-15   2.89e-27        0   2.81e-14

scale used by the dynamic scaler at steps 0, 5, 10, ... (it starts at 2^46, too high on purpose):
  ['2^46', '2^41', '2^36', '2^31', '2^27', '2^28', '2^29', '2^30', '2^31', '2^32', '2^33', '2^34']
```

Part 1 is the failure and its repair in one table. With no scale, 100% of the per-row gradients are exactly zero in FP16 and the relative error of the gradient is 1.0000: the optimiser sees nothing. A scale of $2^8$ leaves 2.3% zeros and an error of 0.17%, and from $2^{16}$ on the error is 0.03%, the floor set by 10 mantissa bits. At $2^{40}$ the scaled weight gradient passes 65,504 and becomes `inf`. BF16 needs no scale at all (error 0.2%, identical at $2^0$ and $2^{40}$, because multiplying by a power of two only shifts the exponent).

Part 2 trains. FP32 and BF16 reach a loss of $10^{-27}$. FP16 with no scale stalls at $2.2 \times 10^{-5}$ with the weights $4.6 \times 10^{-3}$ from the truth, because most gradients were zero. A static scale of $2^{16}$ fixes it ($7 \times 10^{-8}$ from the truth). The dynamic scaler starts at $2^{46}$, which is far too high: the first steps overflow, each one is skipped (19 in total) and halves the scale, until at $2^{27}$ the gradients fit; then the scale climbs again by doubling every 5 clean steps. The trace shows something no fixed scale could: the safe scale changes during training, because early gradients are large (they need a small scale) and late ones are small (they can take a large scale).

### Program 3: the same experiment with a real GPU and `torch.autocast`

The same experiment with the real pipeline: a three-layer MLP with LayerNorm and GELU, `torch.autocast`, and `torch.amp.GradScaler`, on this machine's GPU. Labels come from a fixed teacher network so there is something real to learn. The loss is a sum divided by $2^k$ (the same stand-in as before) with $k$ = 20, 24 and 28, and the learning rate is raised by the same factor. "grad == 0" is the share of the first layer's gradient that is exactly zero at step 0. This program needs PyTorch and a CUDA GPU, so it is a plain block with no Run button; it is one run on 2026-12-24 with 200 steps per row.

```python
import time

import torch
import torch.nn as nn
import torch.nn.functional as F

dev = "cuda"
B, D_IN, STEPS = 512, 64, 200

# A fixed teacher network makes the labels, so there is something real to learn.
torch.manual_seed(0)
teacher = nn.Sequential(nn.Linear(D_IN, 32), nn.Tanh(), nn.Linear(32, 10)).to(dev)
Xall = torch.randn(B * 8, D_IN, device=dev)
Yall = teacher(Xall).argmax(1)

def make_model():
    torch.manual_seed(1)                                    # identical starting weights in every run
    return nn.Sequential(nn.Linear(D_IN, 256), nn.LayerNorm(256), nn.GELU(),
                         nn.Linear(256, 256), nn.LayerNorm(256), nn.GELU(), nn.Linear(256, 10)).to(dev)

def run(dtype, use_scaler, big_exp, init_scale=65536.0):
    """Train STEPS steps. The loss is a SUM divided by 2**big_exp instead of a mean over the batch: it stands in for an
    average over a huge number of tokens (every gradient gets tiny). The learning rate is raised by the same factor,
    so the real update is an ordinary 0.2 * (mean gradient)."""
    big = 2.0 ** big_exp
    model = make_model()                                    # the parameters stay fp32: they are the master weights
    opt = torch.optim.SGD(model.parameters(), lr=0.2 * big / B)
    scaler = torch.amp.GradScaler("cuda", init_scale=init_scale, enabled=use_scaler)
    skipped, zero0 = 0, None
    for step in range(STEPS):
        i = (step % 8) * B
        x, y = Xall[i:i + B], Yall[i:i + B]
        opt.zero_grad(set_to_none=True)
        with torch.autocast("cuda", dtype=dtype, enabled=dtype is not None):
            loss = F.cross_entropy(model(x), y, reduction="sum") / big
        scaler.scale(loss).backward()
        if step == 0:
            zero0 = (model[0].weight.grad == 0).float().mean().item()   # share of the first layer's gradient that is exactly 0
        before = scaler.get_scale()
        scaler.step(opt)
        scaler.update()
        skipped += scaler.get_scale() < before              # the scale only shrinks when a step was skipped
    with torch.no_grad():
        mean_ce = F.cross_entropy(model(Xall), Yall).item()
    return zero0, mean_ce, skipped, scaler.get_scale() if use_scaler else None

print(f"torch {torch.__version__}, {torch.cuda.get_device_name(0)}, {STEPS} steps, batch {B}")
print(f"{'loss divisor':>12} {'setup':<30} {'grad == 0':>9} {'final CE':>9} {'skipped':>8} {'final scale':>13}")
t = time.time()
for k in (20, 24, 28):
    for name, dtype, scaled in (("fp32", None, False), ("fp16 autocast, no scaler", torch.float16, False),
                                ("fp16 autocast + GradScaler", torch.float16, True), ("bf16 autocast, no scaler", torch.bfloat16, False)):
        z, ce, sk, sc = run(dtype, scaled, k)
        print(f"{'2^' + str(k):>12} {name:<30} {100 * z:8.1f}% {ce:9.4f} {sk:8d} {('%d' % sc) if sc else '-':>13}")
z, ce, sk, sc = run(torch.float16, True, 20, init_scale=2.0 ** 40)
print(f"{'2^20':>12} {'fp16 + GradScaler, init 2^40':<30} {100 * z:8.1f}% {ce:9.4f} {sk:8d} {sc:13,.0f}")
print(f"(all runs took {time.time() - t:.0f} s)")
```

**Output:**

```text
torch 2.14.1+cu130, NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU, 200 steps, batch 512
loss divisor setup                          grad == 0  final CE  skipped   final scale
        2^20 fp32                                0.0%    0.0411        0             -
        2^20 fp16 autocast, no scaler            1.6%    0.0968        0             -
        2^20 fp16 autocast + GradScaler          0.0%    0.0411        0         65536
        2^20 bf16 autocast, no scaler            0.0%    0.0411        0             -
        2^24 fp32                                0.0%    0.0411        0             -
        2^24 fp16 autocast, no scaler          100.0%    0.6628        0             -
        2^24 fp16 autocast + GradScaler          0.0%    0.0411        0         65536
        2^24 bf16 autocast, no scaler            0.0%    0.0411        0             -
        2^28 fp32                                0.0%    0.0411        0             -
        2^28 fp16 autocast, no scaler          100.0%    2.3257        0             -
        2^28 fp16 autocast + GradScaler          0.0%    0.0412        0         65536
        2^28 bf16 autocast, no scaler            0.0%    0.0411        0             -
        2^20 fp16 + GradScaler, init 2^40        0.0%    0.0466       12   268,435,456
(all runs took 52 s)
```

Read the table as a function of the loss divisor. At $2^{20}$, FP16 with no scaler already zeroes 1.6% of the first layer's gradient and ends with a cross-entropy of 0.0968 instead of 0.0411. At $2^{24}$ every gradient is zero at step 0 and the model does not learn (0.6628 against 0.0411). At $2^{28}$ the model is stuck at 2.3257, close to $\ln 10 = 2.3026$, the loss of a model that outputs a uniform guess over 10 classes. The `GradScaler` row is identical to FP32 to four decimals at $2^{20}$ and $2^{24}$ and within 0.0001 at $2^{28}$, from the default starting scale of 65,536, and BF16 with no scaler matches FP32 at every level. The last row starts the scaler at $2^{40}$ instead: it skips 12 steps and settles at 268,435,456 = $2^{28}$, the same scale-halving behaviour as Program 2, in the real library. Its final cross-entropy of 0.0466 is a little worse than 0.0411 because 12 of the 200 updates were skipped.

---

## 6. Practical CLI Workflows

### Print the dtype policy your code actually gets

The table in Section 3 is from the documentation. The way to be sure of what *your* model does is to hook every module and print the dtype of its output. The program below also prints the `GradScaler` defaults from the object, the effect of clipping before `unscale_`, and what happens to Adam's `eps = 1e-8` in each format. It was run on the GPU of this machine (torch 2.14.1).

```python
import torch
import torch.nn as nn
import torch.nn.functional as F

dev = "cuda"
torch.manual_seed(0)
model = nn.Sequential(nn.Linear(64, 128), nn.LayerNorm(128), nn.GELU(), nn.Linear(128, 10)).to(dev)
x = torch.randn(32, 64, device=dev)
y = torch.randint(0, 10, (32,), device=dev)

# 1. Which dtype does each operation produce under autocast(float16)? Hooks print every module's output dtype.
print("1. dtype of each module's output inside torch.autocast(float16); parameters are", {p.dtype for p in model.parameters()})
hooks = [m.register_forward_hook(lambda m, i, o, n=n: print(f"   {n:<2} {m.__class__.__name__:<10} -> {o.dtype}"))
         for n, m in model.named_children()]
with torch.autocast("cuda", dtype=torch.float16):
    logits = model(x)
    print("   softmax(logits)         ->", F.softmax(logits, dim=-1).dtype)
    print("   cross_entropy(...)      ->", F.cross_entropy(logits, y).dtype)
    print("   logits @ logits.T       ->", (logits @ logits.T).dtype)
    print("   exp(logits)             ->", torch.exp(logits).dtype)
    print("   logits.sum()            ->", logits.sum().dtype)
    print("   logits + 1 (not listed) ->", (logits + 1).dtype)
for h in hooks:
    h.remove()

# 2. The GradScaler defaults, read from the object.
s = torch.amp.GradScaler("cuda")
print(f"\n2. GradScaler defaults: init_scale={s.get_scale():g}, growth_factor={s.get_growth_factor()}, "
      f"backoff_factor={s.get_backoff_factor()}, growth_interval={s.get_growth_interval()}")

# 3. Gradient clipping: before or after unscale_?
opt = torch.optim.SGD(model.parameters(), lr=0.1)
scaler = torch.amp.GradScaler("cuda", init_scale=65536.0)
with torch.autocast("cuda", dtype=torch.float16):
    loss = F.cross_entropy(model(x), y)
scaler.scale(loss).backward()
norm = lambda: torch.sqrt(sum((p.grad.float() ** 2).sum() for p in model.parameters())).item()
before = norm()
scaler.unscale_(opt)
after = norm()
print(f"\n3. gradient norm before unscale_ = {before:,.2f}, after = {after:.6f}, ratio = {before / after:,.0f} (the scale is {scaler.get_scale():,.0f})")
print(f"   clip_grad_norm_(max_norm=1.0) applied BEFORE unscale_ would clip a norm of {before:,.0f} and shrink the real gradient by {before:,.0f}x;")
print(f"   applied after unscale_ it sees {after:.4f} and leaves the gradient alone.")

# 4. Adam's epsilon in 16 bits.
print("\n4. the optimiser constant eps = 1e-8 stored in each format:",
      {str(dt).split('.')[1]: torch.tensor(1e-8, dtype=dt).item() for dt in (torch.float32, torch.float16, torch.bfloat16)})
```

**Output:**

```text
1. dtype of each module's output inside torch.autocast(float16); parameters are {torch.float32}
   0  Linear     -> torch.float16
   1  LayerNorm  -> torch.float32
   2  GELU       -> torch.float32
   3  Linear     -> torch.float16
   softmax(logits)         -> torch.float32
   cross_entropy(...)      -> torch.float32
   logits @ logits.T       -> torch.float16
   exp(logits)             -> torch.float32
   logits.sum()            -> torch.float32
   logits + 1 (not listed) -> torch.float16

2. GradScaler defaults: init_scale=65536, growth_factor=2.0, backoff_factor=0.5, growth_interval=2000

3. gradient norm before unscale_ = 99,501.51, after = 1.518273, ratio = 65,536 (the scale is 65,536)
   clip_grad_norm_(max_norm=1.0) applied BEFORE unscale_ would clip a norm of 99,502 and shrink the real gradient by 99,502x;
   applied after unscale_ it sees 1.5183 and leaves the gradient alone.

4. the optimiser constant eps = 1e-8 stored in each format: {'float32': 9.99999993922529e-09, 'float16': 0.0, 'bfloat16': 1.0011717677116394e-08}
```

Four facts to take from it. The two `Linear` layers produce FP16 and the `LayerNorm` produces FP32, as the policy table says, and `GELU` (which is in neither list) takes its input's dtype, which here is FP32 because `LayerNorm` just produced it. `softmax`, `cross_entropy`, `exp` and `sum` all return FP32, while the matmul `logits @ logits.T` and the unlisted `logits + 1` stay FP16. The scaler defaults match the documentation exactly (65,536, 2.0, 0.5, 2,000). The gradient norm before `unscale_` is 99,501.51 and after it 1.518273, a ratio of exactly the scale: clipping to a maximum norm of 1.0 before unscaling would shrink the true gradient by a factor of 99,502, and the model would train about 100,000 times too slowly with no error message. And the last line is a warning for anyone tempted to store optimiser state in 16 bits: `1e-8` is exactly `0.0` in FP16 (it is below half the smallest subnormal), so Adam's denominator $\sqrt{v} + \epsilon$ can become 0 and the update `inf` or `NaN`. In BF16 it survives as $1.0012 \times 10^{-8}$.

### Check that your matmuls really run as 16-bit tensor-core kernels

Profile one training step in each setting and group the CUDA kernels by name. The kernel names are what the vendor library chose for this GPU and driver; your names will differ, but the pattern (a `simt_sgemm` kernel for FP32 against a `tensorop_f16` kernel for autocast) is the thing to look for.

```python
import torch
import torch.nn as nn
from torch.profiler import ProfilerActivity, profile

# Did the matrix multiplies really run as 16-bit kernels? Profile one training step per setting and group the CUDA kernels.
dev = "cuda"
torch.manual_seed(0)
model = nn.Sequential(*[m for _ in range(6) for m in (nn.Linear(2048, 2048), nn.GELU())]).to(dev)
opt = torch.optim.AdamW(model.parameters(), lr=1e-4)
x = torch.randn(4096, 2048, device=dev)

def step(dtype):
    opt.zero_grad(set_to_none=True)
    with torch.autocast("cuda", dtype=dtype, enabled=dtype is not None):
        loss = model(x).float().pow(2).mean()
    loss.backward()
    opt.step()

for name, dtype in (("fp32", None), ("fp16 autocast", torch.float16)):
    step(dtype); torch.cuda.synchronize()                    # warm-up
    with profile(activities=[ProfilerActivity.CUDA]) as prof:
        step(dtype); torch.cuda.synchronize()
    kernels = [e for e in prof.key_averages() if e.device_time_total > 0]
    total = sum(e.device_time_total for e in kernels)
    gemm = sum(e.device_time_total for e in kernels if any(k in e.key.lower() for k in ("gemm", "cutlass", "xmma", "cublas", "nvjet")))
    print(f"\n{name}: {len(kernels)} distinct CUDA kernels, {total / 1000:.1f} ms of kernel time, {100 * gemm / total:.0f}% in matmul kernels")
    for e in sorted(kernels, key=lambda e: -e.device_time_total)[:3]:
        print(f"  {100 * e.device_time_total / total:4.0f}%  {e.count:3d} calls  {e.key[:78]}")
```

**Output:**

```text

fp32: 21 distinct CUDA kernels, 166.5 ms of kernel time, 90% in matmul kernels
    43%    6 calls  _Z20magma_sgemmEx_kernelIfffLb1ELb0ELi6ELi4ELi6ELi3ELi4EEviii6TensoriS0_iS0_iS
    24%    6 calls  _ZN7cutlass7Kernel2I42cutlass_80_simt_sgemm_128x64_8x5_nt_align1EEvNT_6ParamsE
    22%    5 calls  _ZN7cutlass7Kernel2I42cutlass_80_simt_sgemm_128x64_8x5_nn_align1EEvNT_6ParamsE

fp16 autocast: 23 distinct CUDA kernels, 38.8 ms of kernel time, 58% in matmul kernels
    22%    6 calls  _ZN7cutlass7Kernel2I64cutlass_80_tensorop_f16_s16816gemm_relu_f16_64x64_32x6_t
    20%    6 calls  _ZN7cutlass7Kernel2I64cutlass_80_tensorop_f16_s16816gemm_relu_f16_64x64_32x6_n
    16%    5 calls  _ZN7cutlass7Kernel2I64cutlass_80_tensorop_f16_s16816gemm_relu_f16_64x64_32x6_n
```

In FP32 the step spent 166.5 ms of kernel time, mostly in `sgemm` kernels (in CUTLASS kernel names `simt` means the ordinary CUDA cores and `tensorop` means the tensor cores). Under FP16 autocast the same step took 38.8 ms of kernel time and the top three kernels are `cutlass_80_tensorop_f16_s16816gemm`, with the FP16 tensor-core instruction shape `16816` in the name. If you enable autocast and still see only `sgemm` kernels, the matmuls are not being cast, and the profile tells you which operations they are.

### Measure what mixed precision does to memory and time on your GPU

The next program trains a stack of 12 `Linear(2048, 2048)` + GELU layers (50,356,224 parameters) with AdamW on 8,192 rows, in FP32, FP16 autocast and BF16 autocast. It adds up the bytes of the actual parameter, gradient and Adam-state tensors, records the peak allocated memory, and times five steps after a warm-up step. It then times a plain 4096 x 4096 matrix multiply in each dtype. Everything is one run on this machine; the laptop shares its GPU with other work, and a first run of the same program gave 402 ms per step for BF16 against 222 ms below, so treat the timings as one-run readings with a wide error bar.

```python
import time

import torch
import torch.nn as nn

dev = "cuda"
WIDTH, LAYERS, ROWS = 2048, 12, 8192

def build():
    torch.manual_seed(0)
    layers = []
    for _ in range(LAYERS):
        layers += [nn.Linear(WIDTH, WIDTH), nn.GELU()]
    return nn.Sequential(*layers).to(dev)

def train_steps(dtype, steps=5):
    model = build()
    opt = torch.optim.AdamW(model.parameters(), lr=1e-4)
    x = torch.randn(ROWS, WIDTH, device=dev)
    n_params = sum(p.numel() for p in model.parameters())
    torch.cuda.synchronize(); torch.cuda.reset_peak_memory_stats()
    t = None
    for s in range(steps + 1):
        if s == 1:
            torch.cuda.synchronize(); t = time.time()          # step 0 is a warm-up
        opt.zero_grad(set_to_none=True)
        with torch.autocast("cuda", dtype=dtype, enabled=dtype is not None):
            loss = model(x).float().pow(2).mean()
        loss.backward()
        opt.step()
    torch.cuda.synchronize()
    ms = (time.time() - t) / steps * 1000
    states = sum(p.numel() * p.element_size() + p.grad.numel() * p.grad.element_size() for p in model.parameters()) \
        + sum(v.numel() * v.element_size() for st in opt.state.values() for v in st.values() if torch.is_tensor(v) and v.dim() > 0)
    peak = torch.cuda.max_memory_allocated() / 2 ** 20
    del model, opt, x
    torch.cuda.empty_cache()
    return n_params, states / 2 ** 20, peak, ms

print(f"{torch.cuda.get_device_name(0)}, {LAYERS} x Linear({WIDTH},{WIDTH}) + GELU, {ROWS} rows, AdamW, 5 timed steps")
print(f"{'setup':<16} {'parameters':>12} {'w+grad+Adam MiB':>16} {'bytes/param':>12} {'peak MiB':>9} {'ms/step':>8}")
for name, dt in (("fp32", None), ("fp16 autocast", torch.float16), ("bf16 autocast", torch.bfloat16)):
    n, states, peak, ms = train_steps(dt)
    print(f"{name:<16} {n:>12,} {states:>16.0f} {states * 2 ** 20 / n:>12.1f} {peak:>9.0f} {ms:>8.1f}")

# raw matrix-multiply speed, one square matmul
def tflops(dtype, n=4096, iters=20, tf32=False):
    torch.backends.cuda.matmul.allow_tf32 = tf32
    a = torch.randn(n, n, device=dev, dtype=dtype); b = torch.randn(n, n, device=dev, dtype=dtype)
    for _ in range(3):
        a @ b
    torch.cuda.synchronize(); t = time.time()
    for _ in range(iters):
        a @ b
    torch.cuda.synchronize()
    return 2 * n ** 3 * iters / (time.time() - t) / 1e12

print("\nmatmul 4096 x 4096 x 4096, TFLOPS achieved on this machine (one run)")
for name, dt, tf in (("fp32", torch.float32, False), ("tf32 (fp32 inputs)", torch.float32, True), ("fp16", torch.float16, False), ("bf16", torch.bfloat16, False)):
    print(f"  {name:<20} {tflops(dt, tf32=tf):6.1f}")
```

**Output:**

```text
NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU, 12 x Linear(2048,2048) + GELU, 8192 rows, AdamW, 5 timed steps
setup              parameters  w+grad+Adam MiB  bytes/param  peak MiB  ms/step
fp32               50,356,224              768         16.0      2496    670.4
fp16 autocast      50,356,224              768         16.0      1880    201.3
bf16 autocast      50,356,224              768         16.0      1880    221.5

matmul 4096 x 4096 x 4096, TFLOPS achieved on this machine (one run)
  fp32                    4.0
  tf32 (fp32 inputs)     11.1
  fp16                   19.3
  bf16                   20.3
```

Three results. The model states are 16.0 bytes per parameter in all three settings (768 MiB for 50.4 million parameters): autocast keeps the weights, gradients and Adam moments in FP32. The peak memory fell from 2,496 MiB to 1,880 MiB; subtracting the 768 MiB of states leaves 1,728 MiB of everything else in FP32 and 1,112 MiB in autocast, 36% less, not half, partly because autocast also holds a 16-bit copy of every weight (50,356,224 x 2 bytes = 96 MiB). And the step time fell from 670 ms to 201 ms (FP16) and 222 ms (BF16). The raw matmul shows where that comes from: this laptop GPU achieved 4.0 TFLOPS in FP32 and 19.3 in FP16, a ratio of 4.8, against the 16 of the A100 data sheet's peaks. The same chip reaches 11.1 TFLOPS in TF32 mode, a Tensor Core path for FP32 data. These are measurements of a small laptop part, not of a data-centre GPU, and no conclusion about the A100's achieved speed follows from them.

### Watch the loss scale collapse

A scale that only ever falls is the signature of an overflow that loss scaling cannot cure. Here is a constructed model whose first layer's weights are multiplied by 40,000 so its activations (about 85,000) exceed FP16's 65,504, run under FP16 autocast with a `GradScaler` and under BF16 autocast without one.

```python
import torch
import torch.nn as nn

# A scale that only ever falls: the overflow is in the FORWARD pass, so lowering the loss scale cannot cure it.
dev = "cuda"
torch.manual_seed(0)
model = nn.Sequential(nn.Linear(64, 64), nn.Linear(64, 1)).to(dev)
with torch.no_grad():
    model[0].weight.mul_(40000.0)              # constructed: an activation range that BF16 holds and FP16 does not
x = torch.randn(32, 64, device=dev)
opt = torch.optim.SGD(model.parameters(), lr=1e-9)
for dtype, use in (("float16", True), ("bfloat16", False)):
    scaler = torch.amp.GradScaler("cuda", enabled=use)
    print(f"autocast {dtype}, GradScaler enabled = {use}")
    for step in range(8):
        opt.zero_grad(set_to_none=True)
        with torch.autocast("cuda", dtype=getattr(torch, dtype)):
            hidden = model[0](x)
            loss = model[1](hidden).pow(2).mean()
        scaler.scale(loss).backward()
        scaler.step(opt)
        scaler.update()
        if step in (0, 1, 2, 7):
            print(f"  step {step}: max|hidden| = {hidden.abs().max().item():>12,.1f}   loss finite = {bool(torch.isfinite(loss))}   scale = {scaler.get_scale() if use else '-'}")
```

**Output:**

```text
autocast float16, GradScaler enabled = True
  step 0: max|hidden| =          inf   loss finite = False   scale = 32768.0
  step 1: max|hidden| =          inf   loss finite = False   scale = 16384.0
  step 2: max|hidden| =          inf   loss finite = False   scale = 8192.0
  step 7: max|hidden| =          inf   loss finite = False   scale = 256.0
autocast bfloat16, GradScaler enabled = False
  step 0: max|hidden| =     84,992.0   loss finite = True   scale = -
  step 1: max|hidden| =     84,992.0   loss finite = True   scale = -
  step 2: max|hidden| =     84,992.0   loss finite = True   scale = -
  step 7: max|hidden| =     84,992.0   loss finite = True   scale = -
```

In FP16 the activation is `inf`, the loss is not finite and the scaler halves its scale on every step (32,768, 16,384, 8,192, ... 256 after 8 steps), skipping each update. The loss scale only multiplies the backward pass; it cannot repair a forward pass that has already overflowed. The same model in BF16 holds the activation at 84,992 and trains.

---

## Going deeper

**Where the 16 bytes go in a real recipe.** With the standard mixed scheme (16-bit weights and gradients plus an FP32 master and FP32 moments) the cost is 2 + 2 + 4 + 4 + 4 = 16 bytes per parameter, the same as all-FP32 Adam. Any saving beyond that comes from changing the recipe (a narrower optimiser state, or splitting the states across GPUs as Module 11 does), and each such change has to be tested for its effect on accuracy. The activation side is where mixed precision always helps, and where the next module's FlashAttention goes further by not storing the attention matrix.

**What autocast leaves alone.** Anything in the FP32 list stays FP32 even when its inputs are 16-bit, so a model full of normalisations and softmax spends more memory and time in FP32 than the headline "16-bit" suggests. In the profile above, matmul kernels were 90% of the FP32 step's kernel time and 58% of the FP16 step's: the rest (casts, GELU, the AdamW update) does not get faster from tensor cores, which is part of why the whole step speeds up by less than the matmul does.

**Why growth is slow on purpose.** PyTorch's default `growth_interval` of 2,000 means the scaler probes upward at most once per 2,000 clean steps, and each failed probe costs one skipped step. The PyTorch AMP examples page describes skipped steps as rare and not an obstacle to convergence. In Program 3 the scaler started at 65,536 and never needed to move for 200 steps.

**FP8 reuses the same idea.** The FP8 paper (Micikevicius et al., 2022, [arXiv:2209.05433](https://arxiv.org/abs/2209.05433), Section 2) describes per-tensor scale factors chosen so the maximum magnitude in each tensor lands near the format's maximum, with overflow saturating, and says weight-update skipping on overflow, as used by FP16 loss scaling, "is not a good choice for FP8 as overflows are much more likely due to the narrower dynamic range". Loss scaling is the first, global version of what FP8 training does per tensor.

**What this lesson did not test.** All of the training runs here are tiny. The paper's claims about large networks (image classifiers, detectors, speech models, language models up to the bigLSTM with 793K vocabulary, GANs) are the paper's, not reproduced here. The BF16 paper reports that BF16 reaches FP32's results "in the same number of iterations" without hyperparameter changes across the tasks it tested; this lesson shows the mechanism, not that result at scale.

---

## Hands-on lab: the numbers behind the three devices

**Goal.** By the end you will have computed the largest safe loss scale for a gradient, found by bisection where an FP16 or BF16 weight stops moving, replayed the dynamic scaler on a scripted run with overflows, and seen why BF16 weights alone are not enough. All four steps are standard-library Python (Run button).

### Step 1: the largest safe static scale

The safe scale for a gradient whose largest entry is $g_{max}$ is a power of two below $65{,}504 / g_{max}$.

```python
import math

# Step 1: the safest static loss scale is a power of two below 65,504 / max|scaled gradient|.
# For a gradient whose largest entry is g_max, find it by search and check at the edge.
def fp16_finite(x):
    return abs(x) <= 65504

for g_max in (3e-7, 8.5e-3, 4.0):
    k = 0
    while fp16_finite(g_max * 2.0 ** (k + 1)):
        k += 1
    print(f"largest gradient entry {g_max:8.1e}: highest safe power-of-two scale is 2^{k} ({2.0 ** k:,.0f}); "
          f"65504 / g_max = {65504 / g_max:,.0f}; at 2^{k + 1} the scaled entry is {g_max * 2.0 ** (k + 1):,.0f} (overflow: {not fp16_finite(g_max * 2.0 ** (k + 1))})")
```

**Output:**

```text
largest gradient entry  3.0e-07: highest safe power-of-two scale is 2^37 (137,438,953,472); 65504 / g_max = 218,346,666,667; at 2^38 the scaled entry is 82,463 (overflow: True)
largest gradient entry  8.5e-03: highest safe power-of-two scale is 2^22 (4,194,304); 65504 / g_max = 7,706,353; at 2^23 the scaled entry is 71,303 (overflow: True)
largest gradient entry  4.0e+00: highest safe power-of-two scale is 2^13 (8,192); 65504 / g_max = 16,376; at 2^14 the scaled entry is 65,536 (overflow: True)
```

The three gradient sizes need scales $2^{37}$, $2^{22}$ and $2^{13}$: the larger the gradient, the smaller the scale it tolerates. In each case one more doubling overflows, and the scaled entry (82,463, 71,303, 65,536) is just above 65,504. This is also why a single fixed scale is a compromise when gradients change by orders of magnitude over a training run, as Program 2's trace showed.

### Step 2: how small an update can an FP16 or BF16 weight feel?

```python
import math

def quantize(x, ebits, mbits):
    bias = 2 ** (ebits - 1) - 1
    e = max(math.frexp(abs(x))[1] - 1, 1 - bias)
    quantum = 2.0 ** (e - mbits)
    return math.copysign(round(abs(x) / quantum) * quantum, x)

# Step 2: the smallest update that moves a weight stored in 16 bits is just over half the local step.
print(f"{'format':>6} {'w':>5} {'step at w':>11} {'smallest update that moves w':>30} {'w / that update':>16}")
for name, (e, m) in (("fp16", (5, 10)), ("bf16", (8, 7))):
    for w in (0.5, 1.0, 2.0):
        step = 2.0 ** (math.floor(math.log2(w)) - m)
        lo, hi = 0.0, step
        for _ in range(60):                                   # bisect on the update size
            mid = (lo + hi) / 2
            if quantize(w + mid, e, m) != w:
                hi = mid
            else:
                lo = mid
        print(f"{name:>6} {w:>5} {step:>11.3e} {hi:>30.6e} {w / hi:>16,.0f}")
```

**Output:**

```text
format     w   step at w   smallest update that moves w  w / that update
  fp16   0.5   4.883e-04                   2.441406e-04            2,048
  fp16   1.0   9.766e-04                   4.882813e-04            2,048
  fp16   2.0   1.953e-03                   9.765625e-04            2,048
  bf16   0.5   3.906e-03                   1.953125e-03              256
  bf16   1.0   7.812e-03                   3.906250e-03              256
  bf16   2.0   1.562e-02                   7.812500e-03              256
```

Bisecting on the update size finds the same ratio for every weight: FP16 stops moving when the weight is 2,048 times larger than the update ($2^{11}$), BF16 when it is 256 times larger ($2^8$). 2,048 is the figure in Section 3.1 of the Mixed Precision Training paper, derived there from the 10 mantissa bits; the bisection confirms it from the rounding rule alone, and shows the BF16 counterpart.

### Change one thing and predict

In `lab_c.py` below, change `growth_interval` from 5 to 2,000 (PyTorch's default). **Before you run it**, predict the scale after step 19 and the number of skipped steps.

<details>
<summary>Answer</summary>

The scale never doubles, because no run of 2,000 clean steps happens in 20 steps. Steps 7 and 12 still overflow and halve it, so after step 19 the scale is $2^{16} / 2 / 2 = 2^{14} = 16{,}384$, and the number of skipped steps is 2. Rerunning with `replay(2.0 ** 16, 2000, {7, 12})` prints exactly that. The lesson: with the default interval, a scale that has been pushed down by a few early overflows stays down for thousands of steps, which is the slow, conservative behaviour wanted from a safety device.
</details>

### Step 3: replay the dynamic scaler

```python
import math

# Step 3: the dynamic loss scaler is a tiny state machine. Replay it on a scripted run of 20 steps in which
# steps 7 and 12 overflow (inf in the gradients). growth_interval is 5 here so the growth is visible in 20 steps.
def replay(init, growth_interval, overflow_steps, steps=20):
    scale, good, trace = init, 0, []
    for s in range(steps):
        if s in overflow_steps:
            note = "inf -> skip step, halve"
            scale, good = scale * 0.5, 0
        else:
            good += 1
            note = "ok"
            if good == growth_interval:
                note, scale, good = "ok, 5 clean in a row -> double", scale * 2.0, 0
        trace.append((s, scale, note))
    return trace

for s, scale, note in replay(2.0 ** 16, 5, {7, 12}):
    print(f"step {s:>2}: scale after the step = 2^{int(round(math.log2(scale)))} ({scale:>9,.0f})  {note}")
```

**Output:**

```text
step  0: scale after the step = 2^16 (   65,536)  ok
step  1: scale after the step = 2^16 (   65,536)  ok
step  2: scale after the step = 2^16 (   65,536)  ok
step  3: scale after the step = 2^16 (   65,536)  ok
step  4: scale after the step = 2^17 (  131,072)  ok, 5 clean in a row -> double
step  5: scale after the step = 2^17 (  131,072)  ok
step  6: scale after the step = 2^17 (  131,072)  ok
step  7: scale after the step = 2^16 (   65,536)  inf -> skip step, halve
step  8: scale after the step = 2^16 (   65,536)  ok
step  9: scale after the step = 2^16 (   65,536)  ok
step 10: scale after the step = 2^16 (   65,536)  ok
step 11: scale after the step = 2^16 (   65,536)  ok
step 12: scale after the step = 2^15 (   32,768)  inf -> skip step, halve
step 13: scale after the step = 2^15 (   32,768)  ok
step 14: scale after the step = 2^15 (   32,768)  ok
step 15: scale after the step = 2^15 (   32,768)  ok
step 16: scale after the step = 2^15 (   32,768)  ok
step 17: scale after the step = 2^16 (   65,536)  ok, 5 clean in a row -> double
step 18: scale after the step = 2^16 (   65,536)  ok
step 19: scale after the step = 2^16 (   65,536)  ok
```

The state machine in the diagram, step by step: five clean steps double the scale (step 4), an overflow at step 7 halves it and resets the clean count, another at step 12 halves it again, and five more clean steps (13 to 17) double it back to $2^{16}$ at step 17.

### Step 4: BF16 needs no loss scale, but its weights still need a master

```python
import math

def quantize(x, ebits, mbits):
    if x == 0:
        return x
    bias = 2 ** (ebits - 1) - 1
    e = max(math.frexp(abs(x))[1] - 1, 1 - bias)
    quantum = 2.0 ** (e - mbits)
    return math.copysign(round(abs(x) / quantum) * quantum, x)

# Step 4: BF16 needs no loss scale, but it still needs an FP32 master copy. Fit y = 3.0 * x with SGD
# (lr 0.01, 2,000 steps, x = 1), with the weight stored in bf16, fp16, or kept in fp32 with a bf16 working copy.
def fit(store):
    w, target = 0.0, 3.0
    for _ in range(2000):
        grad = 2 * (w - target)
        w = store(w - 0.01 * grad)
    return w

print(f"{'where the weight lives':<34} {'final w':>10} {'distance from 3.0':>18}")
for name, store in (("fp32", lambda v: v),
                    ("fp16 only", lambda v: quantize(v, 5, 10)),
                    ("bf16 only", lambda v: quantize(v, 8, 7))):
    w = fit(store)
    print(f"{name:<34} {w:>10.6f} {abs(w - 3.0):>18.2e}")
w = fit(lambda v: v)
print(f"{'fp32 master + bf16 working copy':<34} {quantize(w, 8, 7):>10.6f} {abs(quantize(w, 8, 7) - 3.0):>18.2e}   (the master itself is {w:.6f})")
```

**Output:**

```text
where the weight lives                final w  distance from 3.0
fp32                                 3.000000           1.07e-14
fp16 only                            2.953125           4.69e-02
bf16 only                            2.625000           3.75e-01
fp32 master + bf16 working copy      3.000000           0.00e+00   (the master itself is 3.000000)
```

Fitting `w = 3.0` with a learning rate of 0.01, the weight stored in FP32 gets to $10^{-14}$ of the target. Stored in FP16 it stalls at 2.953 and stored in BF16 at 2.625, 0.375 away, because each late update (0.02 times the remaining error) falls below half a step. Keeping a FP32 master and casting a BF16 working copy gives 3.0 exactly. No range problem exists in this example, so BF16's lack of a loss scale does not help: the failure is the precision one that the master copy fixes.

### Stretch

Write a training loop in PyTorch with gradient accumulation over 4 micro-batches with FP16 autocast and `GradScaler`. Decide where `unscale_`, `clip_grad_norm_`, `step` and `update` go, and what happens if one of the four micro-batches overflows. Check your order against the PyTorch AMP examples page. No solution is given.

### What you should have noticed

The three devices are three different numbers: a scale that moves the *exponent* of every gradient, a wide copy that restores the *mantissa* of every weight, and a policy that keeps the *sums* in FP32. Each had a measurable failure without it (100% zero gradients, a weight that never moves, a running sum that stalls) and each repair was cheap. And nothing here made the 16 bytes per parameter smaller.

---

## 7. Operational Validation Checkpoints

<details>
<summary><b>Scenario 1: During an FP16 run the logged <code>scaler.get_scale()</code> falls steadily (65,536, 32,768, ... below 1) while the loss stays flat. What is happening and how do you isolate it?</b></summary>

**Analysis:** Every step is producing `inf` or `NaN`, so the scaler skips each update and halves the scale. If the overflow is in the *backward* pass, a lower scale fixes it within a few steps and the scale stabilises. A scale that keeps falling means the overflow is in the *forward* pass (or in a non-finite input batch), which no loss scale can repair (the `torch_collapse.py` run above: the scale fell from 32,768 to 256 in 8 steps with `max|hidden| = inf`). **Check to run:** check `torch.isfinite` on the batch, then register forward hooks that report the first module whose output is non-finite; then run that module in FP32 or the whole model in BF16.
</details>

<details>
<summary><b>Scenario 2: With 4-step gradient accumulation an engineer calls <code>scaler.unscale_(optimizer)</code> and <code>clip_grad_norm_</code> inside the micro-batch loop and gets a <code>RuntimeError</code> on the second micro-batch. Why, and what is the correct structure?</b></summary>

**Analysis:** `unscale_` divides the whole accumulated `.grad` by the scale in place and marks the optimiser as unscaled, so a second call before `update()` is an error (and unscaling early would also break the accumulation, because later micro-batches would add scaled gradients to an unscaled buffer). The PyTorch AMP examples page says the gradients should stay scaled, with a constant scale, until the effective batch is complete. **Check to run:** call `backward` on `scaler.scale(loss / 4)` in each micro-batch, then once per optimiser step call `unscale_`, `clip_grad_norm_`, `step`, `update`. The print of the gradient norm before and after `unscale_` in the CLI section is a quick way to confirm which side of the unscale you are on (a ratio equal to the scale means it is still scaled).
</details>

<details>
<summary><b>Scenario 3: A pipeline moved from FP16 GPUs to BF16 by changing the autocast dtype, and <code>GradScaler</code> is still in the loop. Harmful, harmless or wasteful? And separately, a colleague stores Adam's moments in FP16 to save memory and sees NaN losses.</b></summary>

**Analysis:** For BF16 the scaler is unnecessary: the range matches FP32, so there is nothing to lift. It costs a scan of every gradient for `inf` or `NaN` per step, so pass `enabled=False` or remove it. The NaN is the optimiser-state problem from the CLI section: Adam's `eps = 1e-8` is exactly `0.0` in FP16, so when the second-moment estimate underflows to 0 in FP16 the denominator is 0. **Check to run:** `torch.tensor(1e-8, dtype=torch.float16).item()` returns `0.0`; print the dtypes of `optimizer.state` tensors; keep the moments in FP32 (or use a larger `eps`, and test the effect on accuracy).
</details>

---

## Key takeaways

- **Why not train entirely in FP16?** Two things break, the range (small gradients flush to zero, 100% of them in Program 2 without a scale) and the precision (small updates are absorbed, a weight of 1.0 never moved in 1,000 updates of 1e-4), and each needs its own fix.
- **What does the FP32 master copy fix?** Precision: an FP16 weight stops feeling an update once the weight is 2,048 times larger than the update (BF16: 256 times), so the update is applied to an FP32 copy and a 16-bit copy is cast from it each step.
- **What does loss scaling do?** It multiplies the loss by S so every gradient is multiplied by S (chain rule), sliding FP16's window of representable gradients down by S, and the gradients are divided by S in FP32 before clipping or the update.
- **How is the scale chosen?** S times the largest gradient must stay below 65,504, and a dynamic scaler finds it: on `inf` or `NaN` it skips the update and halves S, and after 2,000 clean steps (the PyTorch default) it doubles S.
- **Why does BF16 skip the loss scale but keep the master copy?** Its exponent matches FP32, so gradients do not underflow, but its 7-bit mantissa still absorbs small updates (a BF16-only weight stalled 0.375 from the target in Step 4).
- **What does autocast keep in FP32?** Softmax, log-softmax, cross-entropy and other losses, layer and group norm, exp, log, pow, sum and other reductions; matmuls and convolutions run in 16 bits, and the parameters themselves stay FP32.
- **Does mixed precision shrink the 16 bytes per parameter?** No (measured: 16.0 bytes per parameter in FP32, FP16 and BF16 autocast); it shrinks activations (peak memory 2,496 to 1,880 MiB in the measured model) and speeds up matmuls.
- **Why clip after `unscale_`?** Before it the gradient norm is the true norm times the scale (99,501.51 against 1.518273, a ratio of 65,536), so a clip threshold would act 65,536 times too hard.

## Glossary: terms in one line

- **mixed precision**: running most arithmetic in a 16-bit format while keeping the weights' master copy and sensitive reductions in FP32.
- **master weights**: the FP32 copy of the model's parameters that the optimiser updates; a 16-bit copy is cast from it for each forward and backward pass.
- **loss scaling**: multiplying the loss by a factor S so that gradients are S times larger in the backward pass, then dividing them by S before the update.
- **dynamic loss scaling**: choosing S during training, halving it and skipping the step on `inf` or `NaN`, doubling it after a run of clean steps.
- **underflow (gradient)**: a gradient too small for the format that is stored as 0; FP16 does it below about 6e-8.
- **autocast**: a PyTorch context manager that picks the dtype of each operation by a fixed policy and leaves the model's parameters in FP32.
- **unscale**: dividing the gradients by the loss scale in FP32, which must happen before clipping and before the optimiser step.
- **skipped step**: an optimiser step that `GradScaler` does not take because the gradients contained `inf` or `NaN`.
- **TF32**: a Tensor Core math mode for FP32 data, listed on the A100 data sheet at half the FP16 rate (156 against 312 TFLOPS); measured here at 11.1 TFLOPS against 4.0 for plain FP32.
- **model states**: the weights, gradients and optimiser state of a model, 16 bytes per parameter with Adam in either scheme.

---

## Further Reading & Sources

All of these were opened on 2026-12-24 for this lesson.

- [Mixed Precision Training (Micikevicius et al., ICLR 2018)](https://arxiv.org/abs/1710.03740): Section 3.1 (master copy, the $2^{-24}$ and 2,048x conditions, Figure 2, +50% weight memory), Section 3.2 (loss scaling, Figure 3, choosing the factor), Section 3.3 (FP32 accumulation and reductions), Section 4 (Table 2, bigLSTM).
- [A Study of BFLOAT16 for Deep Learning Training (Kalamkar et al., 2019)](https://arxiv.org/abs/1905.12322): the BF16 data flow (Figure 1) and the statement on loss scaling.
- [FP8 Formats for Deep Learning (Micikevicius et al., 2022)](https://arxiv.org/abs/2209.05433): Section 2 on per-tensor scaling, saturation and update skipping.
- [PyTorch: Automatic Mixed Precision package, torch.amp (version 2.16)](https://docs.pytorch.org/docs/2.16/amp.html): `GradScaler` defaults, the autocast op lists, advice not to call `half()` on the model and to wrap only the forward pass.
- [PyTorch: Automatic Mixed Precision examples (version 2.16)](https://docs.pytorch.org/docs/2.16/notes/amp_examples.html): gradient clipping with `unscale_`, accumulation, skipped steps.
- [NVIDIA A100 Tensor Core GPU data sheet (Jun 2021)](https://www.nvidia.com/content/dam/en-zz/Solutions/Data-Center/a100/pdf/nvidia-a100-datasheet-us-nvidia-1758950-r4-web.pdf): FP32, TF32, BF16 and FP16 peak figures.

## Next

[Module 08: FlashAttention and Memory-Efficient Kernels](../08-flashattention-and-memory-efficient-kernels/README.md)
