# Pipeline Parallelism and ZeRO

> **Difficulty**: Advanced | **Estimated Time**: 50m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Pipelines and ZeRO:**
> A synchronous pipeline of `p` stages fed with `m` micro-batches is idle for `(p-1)/(m+p-1)` of its timeline, and the 1F1B schedule changes how many micro-batches' activations you hold (`p` instead of `m`), not that idle share. ZeRO stages 1 and 2 remove copies of the optimizer state and the gradients from the data-parallel GPUs at no extra communication, and stage 3 (what PyTorch calls FSDP) removes the parameter copies too, at 1.5 times the communication.

---

## The question this lesson answers

Data parallelism (lesson 09) copies the whole model to every GPU, and tensor parallelism (lesson 10) splits each layer across GPUs that must be joined by a fast link. What do you do when the model still does not fit, or when the copies are what wastes the memory? Two ideas finish the toolkit. **Pipeline parallelism** cuts the model into consecutive groups of layers, called stages, puts one stage on each GPU and streams small slices of the batch through them. **ZeRO** (Zero Redundancy Optimizer) keeps data parallelism but stops every GPU from storing the same optimizer state, gradients and parameters.

After this lesson you can derive the pipeline bubble and check the formula with a simulator you wrote, say exactly what 1F1B changes and what it leaves alone, compute the per-GPU memory of ZeRO stages 1, 2 and 3 and reproduce three columns of the ZeRO paper's Table 1, state the communication cost of each stage, watch a real PyTorch FSDP2 run shard its state, and write down a first-pass 3D layout (tensor, pipeline and data parallelism together) with the numbers that justify it.

---

## 1. Visual Mental Models

### Pipeline parallelism: stages, micro-batches and the bubble

Take a model with 80 layers and 4 GPUs. Give stage 0 layers 0 to 19, stage 1 layers 20 to 39, and so on. A batch goes forward through the stages in order and the gradients flow backward through them in reverse.

```mermaid
flowchart TD
    B["Global batch"] --> M["Split into m micro-batches"]
    M --> S0["Stage 0 (GPU 0): layers 0-19"]
    S0 -- "activations" --> S1["Stage 1 (GPU 1): layers 20-39"]
    S1 -- "activations" --> S2["Stage 2 (GPU 2): layers 40-59"]
    S2 -- "activations" --> S3["Stage 3 (GPU 3): layers 60-79"]
    S3 -- "gradients flow back" --> S0
```

If you push the whole batch through as one piece (`m = 1`), only one stage works at any moment and three of four GPUs idle: a 75 percent idle share. The fix is to cut the batch into `m` **micro-batches** and stream them: while stage 1 works on micro-batch 0, stage 0 can already start micro-batch 1. The first micro-batch still needs `p` time slots to cross all stages, so the start and the end of the pipeline are unavoidably triangular. The empty triangles are the **pipeline bubble**.

GPipe (Huang et al., 2018) runs all forward passes, then all backward passes, then a **flush**: one optimizer step after every micro-batch has finished, so the gradient is exactly what a single big batch would give. Here is that schedule from the simulator in section 3 (forward 1 tick, backward 2 ticks, a digit is the forward pass of that micro-batch, a letter is its backward pass, a dot is an idle tick):

```text
gpipe, p=4, m=4: makespan 21 ticks, idle 0.4286, held 4
  stage 0: 0123.........aabbccdd
  stage 1: .0123......aabbccdd..
  stage 2: ..0123...aabbccdd....
  stage 3: ...0123aabbccdd......
```

Stage 0 is idle for 9 ticks in the middle (waiting for the gradient to come back through three stages) and the last stage is idle for 6 ticks at the end. Of the 84 stage-ticks in the picture (4 stages times 21 ticks), 36 are dots: 3/7, or 42.9 percent.

### 1F1B: the same bubble, fewer activations held

The pipeline schedule that Megatron-LM calls **PipeDream-Flush** gives each stage a short warm-up of forward passes and then alternates one forward with one backward (hence **1F1B**). A micro-batch's activations are freed as soon as its backward pass is done, so a stage never holds more than about `p` micro-batches:

```text
1f1b, p=4, m=8: makespan 33 ticks, idle 0.2727, held 4
  stage 0: 0123......aa4bb5cc6dd7ee.ff.gg.hh
  stage 1: .012....aa3bb4cc5dd6ee7ff.gg.hh..
  stage 2: ..01..aa2bb3cc4dd5ee6ff7gg.hh....
  stage 3: ...0aa1bb2cc3dd4ee5ff6gg7hh......
```

The Megatron-LM paper (Narayanan et al., 2021, section 2.2.1) says the same: the time spent in the bubble is the same for this new schedule, but the number of outstanding forward passes is at most the number of pipeline stages. In the run above the idle share is 0.2727 for `p=4, m=8` in either schedule. What changes is the `held` number on the first line of each block: with 1F1B a stage holds at most 4 micro-batches' activations at once. GPipe, with the same `m=8`, would hold 8.

<!-- play: genai-pipeline-schedule -->

### ZeRO: stop storing the same thing on every GPU

With mixed-precision Adam and `Ψ` parameters, each data-parallel GPU holds three kinds of **model state**: the 16-bit parameters (2 bytes each), the 16-bit gradients (2 bytes each) and the optimizer state. The optimizer state is an fp32 copy of the parameters, the momentum and the variance: 4 + 4 + 4 = 12 bytes per parameter, which the ZeRO paper (Rajbhandari et al., section 3.1) calls `K = 12`. Together that is 2 + 2 + 12 = 16 bytes per parameter on every GPU. ZeRO shards these three kinds cumulatively across the `N_d` data-parallel GPUs:

```mermaid
flowchart TD
    DP["Plain DP: every GPU holds all 16 bytes per parameter"] --> Z1["ZeRO-1: shard the optimizer state (12 bytes)"]
    Z1 --> Z2["ZeRO-2: also shard the gradients (2 bytes)"]
    Z2 --> Z3["ZeRO-3 / FSDP: also shard the parameters (2 bytes)"]
```

| Stage | What each GPU keeps in full | Per-GPU model state | Communication per step |
| :--- | :--- | :--- | :--- |
| Plain data parallelism | parameters, gradients, optimizer state | `(2 + 2 + K) Ψ` = 16 Ψ bytes | 2 Ψ (one all-reduce) |
| ZeRO-1 (optimizer states sharded) | parameters, gradients | `(2 + 2 + K/N_d) Ψ` | 2 Ψ |
| ZeRO-2 (and gradients sharded) | parameters | `(2 + (2+K)/N_d) Ψ` | 2 Ψ |
| ZeRO-3 / FSDP (and parameters sharded) | nothing, in full | `(2 + 2 + K) Ψ / N_d` | 3 Ψ |

Stage 3 has to rebuild a layer's weights before it can use them. Every layer is **all-gathered** just before it runs, used, and freed; in the backward pass it is gathered again, and the gradients are **reduce-scattered** so each GPU keeps only its own shard:

```mermaid
flowchart TD
    S["Each GPU holds 1/N_d of every layer"] -- "forward: all-gather layer" --> F["Full layer weights (temporary): run forward, free"]
    F -- "backward: all-gather again" --> B["Full layer weights (temporary): run backward, free"]
    B -- "reduce-scatter gradients" --> G["Each GPU keeps 1/N_d of the gradient and updates its own shard"]
```

A picture of the memory, for 7.5 billion parameters and `N_d = 64` (the example in Figure 1 of the paper; each `#` is one byte per parameter, slivers are rounded up to one):

```text
                params 2Ψ   grads 2Ψ   optimizer state KΨ = 12Ψ
  baseline DP   [##]        [##]       [############]                    120 GB
  ZeRO-1        [##]        [##]       [#]   (12Ψ/64)                     31.4 GB
  ZeRO-2        [##]        [#]        [#]   (grads and optimizer / 64)   16.6 GB
  ZeRO-3        [.]         [.]        [.]   (everything / 64)             1.88 GB
```

> [!WARNING]
> **ZeRO numbers are the model states only.** They leave out activations, temporary buffers and fragmentation. The ZeRO paper (section 3.2) gives a concrete case: a 1.5B-parameter GPT-2 with sequence length 1K and batch size 32 needs about 60 GB of activations, and about 8 GB with activation checkpointing. Budget the activations separately.

---

## 2. Worked Example: Fitting a 13B Model on Eight GPUs

> [!NOTE]
> **A constructed scenario, not a real incident.** The model size, the card size (80 GB, assumed) and the GPU count are chosen to make the arithmetic readable. No company or measurement is behind them. Every figure comes from the formulas of section 1 and the script below.

**Setup.** You want to train a 13-billion-parameter model on 8 GPUs of 80 GB each, with mixed-precision Adam, all 8 GPUs in one data-parallel group (`N_d = 8`). Which ZeRO stage leaves enough room, and what would a 4-stage pipeline look like instead?

```python
# worked.py - the constructed case: a 13B-parameter model, 8 GPUs of an assumed 80 GB each.
K, PSI, ND, CARD = 12, 13e9, 8, 80.0
rows = {
    "plain DP": (2 + 2 + K) * PSI,
    "ZeRO-1": (2 + 2 + K / ND) * PSI,
    "ZeRO-2": (2 + (2 + K) / ND) * PSI,
    "ZeRO-3": (2 + 2 + K) / ND * PSI,
}
print(f"13B parameters, Nd = {ND}, card = {CARD:.0f} GB, states only (GB = 1e9 bytes)")
print(f"{'':10} {'states':>8} {'left for activations + buffers':>32}")
for name, b in rows.items():
    gb = b / 1e9
    print(f"{name:10} {gb:>6.2f}GB {CARD - gb:>28.2f}GB")

p, m = 4, 16
print(f"\nSame model as {p} pipeline stages with {m} micro-batches (no ZeRO, flushed GPipe or 1F1B):")
print(f"  bubble (idle share of the timeline) = {(p - 1)}/({m}+{p - 1}) = {(p - 1) / (m + p - 1):.4f}")
print(f"  per-stage parameters = {PSI / p / 1e9:.2f}B -> states with plain Adam = {16 * PSI / p / 1e9:.1f} GB per GPU")
```

```text
13B parameters, Nd = 8, card = 80 GB, states only (GB = 1e9 bytes)
             states   left for activations + buffers
plain DP   208.00GB                      -128.00GB
ZeRO-1      71.50GB                         8.50GB
ZeRO-2      48.75GB                        31.25GB
ZeRO-3      26.00GB                        54.00GB

Same model as 4 pipeline stages with 16 micro-batches (no ZeRO, flushed GPipe or 1F1B):
  bubble (idle share of the timeline) = 3/(16+3) = 0.1579
  per-stage parameters = 3.25B -> states with plain Adam = 52.0 GB per GPU
```

**Reading the table.** Plain data parallelism needs 208 GB of model state per GPU, 2.6 times the card, so it is out. ZeRO-1 fits the states (71.5 GB) but leaves 8.5 GB for everything else, and 8.5 GB is little room for activations (the ZeRO paper's 1.5B GPT-2 example needed about 8 GB of activations even with checkpointing, for a model nearly nine times smaller). ZeRO-2 leaves 31.25 GB, which can be enough if you also recompute activations (checkpointing). ZeRO-3 leaves 54 GB at the price of 1.5 times the communication.

**What the choice costs.** In the paper's accounting a collective such as an all-gather or a reduce-scatter moves about `Ψ` elements per GPU. Taking 2-byte elements, for `Ψ = 13e9` that is 26 GB per collective. Plain DP, ZeRO-1 and ZeRO-2 do two collectives per step (52 GB per GPU) and ZeRO-3 does three (78 GB per GPU). On a hypothetical link that carries 100 GB/s per GPU the time would be about 0.52 s against 0.78 s, a 0.26 s difference that has to be won back by the larger micro-batch the extra memory allows. The 100 GB/s is a stand-in for you to replace with your own measured number, not a property of any hardware.

**The pipeline alternative.** With 4 stages and 16 micro-batches the bubble is 3/19, or 15.8 percent. Each stage holds a quarter of the parameters (3.25B), which is 52 GB of states under plain Adam: it fits, with 28 GB to spare. The price is those 15.8 percent idle slots, plus point-to-point sends of activations between stages. Which one to prefer is not a formula question: it depends on the link between the GPUs, which is why section 6 ends with the combination that large runs use.

---

## 3. Runnable Python Example

Three programs, all standard library only, so each has a Run button. The first is a discrete-event simulator for the two schedules. The second computes ZeRO memory and checks it against the paper's Table 1. The third shows that sharding the optimizer changes the memory and not the maths.

### Program A: a pipeline simulator (`pipeline_sim.py`)

An operation starts when its stage is free **and** its input has arrived: a forward on stage `s` needs the forward of the same micro-batch on stage `s-1`, and a backward needs the backward on stage `s+1` (on the last stage, its own forward). Nothing else is assumed, so the idle share the simulator reports is a measurement of the schedule, not a restatement of the formula.

```python
# pipeline_sim.py - a tiny event simulator for a synchronous pipeline (GPipe and 1F1B schedules).
# p stages, m micro-batches. An op starts when its stage is free AND its input has arrived.
#   forward  F(i, s) needs F(i, s-1)           backward B(i, s) needs B(i, s+1) (last stage: its own F)

def schedule_ops(p, m, kind):
    """Per-stage ordered list of ops: ('F', i) = forward of micro-batch i, ('B', i) = backward."""
    ops = []
    for s in range(p):
        if kind == "gpipe":                              # all forwards, then all backwards
            ops.append([("F", i) for i in range(m)] + [("B", i) for i in range(m)])
        else:                                            # "1f1b": warm-up, alternate 1F/1B, cool-down
            warm = min(p - s - 1, m)
            seq = [("F", i) for i in range(warm)]
            f, b = warm, 0
            while b < m:
                if f < m:
                    seq.append(("F", f)); f += 1
                seq.append(("B", b)); b += 1
            ops.append(seq)
    return ops


def simulate(p, m, kind="gpipe", t_f=1, t_b=2):
    """t_f and t_b may be a number or a list with one time per stage (to model uneven stages)."""
    tf = t_f if isinstance(t_f, (list, tuple)) else [t_f] * p
    tb = t_b if isinstance(t_b, (list, tuple)) else [t_b] * p
    ops = schedule_ops(p, m, kind)
    end, free, nxt, timeline = {}, [0] * p, [0] * p, [[] for _ in range(p)]
    remaining = sum(len(o) for o in ops)
    while remaining:
        progressed = False
        for s in range(p):
            while nxt[s] < len(ops[s]):
                op, i = ops[s][nxt[s]]
                dep = ((op, i, s - 1) if s > 0 else None) if op == "F" else \
                      ((op, i, s + 1) if s < p - 1 else ("F", i, s))
                if dep is not None and dep not in end:
                    break                                # input has not arrived yet
                start = max(free[s], end[dep] if dep else 0)
                dur = tf[s] if op == "F" else tb[s]
                end[(op, i, s)] = free[s] = start + dur
                timeline[s].append((op, i, start, start + dur))
                nxt[s] += 1; remaining -= 1; progressed = True
        assert progressed, "deadlock"
    makespan = max(free)
    busy = sum(m * (tf[s] + tb[s]) for s in range(p))
    peak = 0                                             # micro-batches with forward done, backward not
    for s in range(p):
        live = 0
        for op, i, a, b in timeline[s]:
            live += 1 if op == "F" else -1
            peak = max(peak, live)
    return makespan, 1 - busy / (p * makespan), peak, timeline


def draw(timeline, makespan):
    rows = []
    for s, ops in enumerate(timeline):
        line = ["."] * makespan
        for op, i, a, b in ops:
            for t in range(a, b):
                line[t] = str(i % 10) if op == "F" else chr(ord("a") + i % 26)
        rows.append(f"  stage {s}: {''.join(line)}")
    return "\n".join(rows)


def bubble_formula(p, m):
    return (p - 1) / (m + p - 1)


if __name__ == "__main__":
    print("p=4 stages, m=4 micro-batches (digits = forward of micro-batch i, letters = backward, '.' = idle)")
    print("forward takes 1 tick, backward 2 ticks")
    makespan, bubble, peak, tl = simulate(4, 4, "gpipe")
    print(draw(tl, makespan))
    print(f"makespan = {makespan} ticks, ideal = {4 * (1 + 2)} ticks, idle fraction = {bubble:.4f}, "
          f"formula = {bubble_formula(4, 4):.4f}")

    print(f"\n{'p':>3} {'m':>4} {'(p-1)/(m+p-1)':>14} {'simulated':>10} {'(p-1)/m':>9}")
    worst, checked = 0.0, 0
    for p in (2, 4, 8, 16):
        for m in (1, 4, 8, 16, 32, 64, 128):
            sim = simulate(p, m, "gpipe")[1]
            if p in (4, 8) and m in (1, 4, 16, 64):
                print(f"{p:>3} {m:>4} {bubble_formula(p, m):>14.4f} {sim:>10.4f} {(p - 1) / m:>9.4f}")
            for t_f, t_b in ((1, 2), (1, 1), (2, 3)):    # the backward/forward ratio should not matter
                worst = max(worst, abs(simulate(p, m, "gpipe", t_f, t_b)[1] - bubble_formula(p, m)))
                checked += 1
    print(f"\nlargest |simulated - formula| over {checked} combinations of (p, m, t_f, t_b): {worst:.1e}")
    for p in (4, 8, 16):
        m = next(m for m in range(1, 10_000) if bubble_formula(p, m) < 0.05)
        print(f"p={p:>2}: need m >= {m} micro-batches for < 5% idle")
```

```text
p=4 stages, m=4 micro-batches (digits = forward of micro-batch i, letters = backward, '.' = idle)
forward takes 1 tick, backward 2 ticks
  stage 0: 0123.........aabbccdd
  stage 1: .0123......aabbccdd..
  stage 2: ..0123...aabbccdd....
  stage 3: ...0123aabbccdd......
makespan = 21 ticks, ideal = 12 ticks, idle fraction = 0.4286, formula = 0.4286

  p    m  (p-1)/(m+p-1)  simulated   (p-1)/m
  4    1         0.7500     0.7500    3.0000
  4    4         0.4286     0.4286    0.7500
  4   16         0.1579     0.1579    0.1875
  4   64         0.0448     0.0448    0.0469
  8    1         0.8750     0.8750    7.0000
  8    4         0.6364     0.6364    1.7500
  8   16         0.3043     0.3043    0.4375
  8   64         0.0986     0.0986    0.1094

largest |simulated - formula| over 84 combinations of (p, m, t_f, t_b): 5.6e-17
p= 4: need m >= 58 micro-batches for < 5% idle
p= 8: need m >= 134 micro-batches for < 5% idle
p=16: need m >= 286 micro-batches for < 5% idle
```

**What the output shows.** The simulated idle share equals `(p-1)/(m+p-1)` to within `5.6e-17` over 84 combinations of stage count, micro-batch count and forward/backward times: the ratio of backward to forward time cancels. The column on the right, `(p-1)/m`, is the other convention you will meet: the Megatron-LM paper (section 2.2.1) writes the bubble as a fraction of the *ideal* compute time, `(p-1)/m`, while the timeline idle share is `(p-1)/(m+p-1)`. They are related by `x/(1+x)`: for `p=4, m=16`, `x = 0.1875` and `0.1875/1.1875 = 0.1579`. Always check which denominator a paper uses.

**How many micro-batches is enough?** The last three lines say that under 5 percent idle needs 58 micro-batches at `p=4`, 134 at `p=8` and 286 at `p=16`: roughly 15 to 18 times `p`. The GPipe paper (section 2.3) reports that "the bubble overhead is negligible when `M >= 4 x K`" in its own experiments, where it also used re-materialization. The formula gives 15.8 percent idle at `m = 4p` for `p = 4`, so read that sentence as a statement about their setup, not as a promise that `4p` micro-batches makes the bubble vanish.

### Program B: ZeRO memory against the paper (`zero_memory.py`)

```python
# zero_memory.py - per-GPU memory for the model states under ZeRO-DP (ZeRO paper, sections 3.1 and 5).
# psi = parameters, nd = data-parallel degree, K = optimizer bytes per parameter (12 for mixed-precision Adam:
# fp32 copy of the weights 4 + momentum 4 + variance 4). fp16/bf16 weights 2 bytes, gradients 2 bytes.
K = 12


def baseline(psi, nd): return (2 + 2 + K) * psi                  # everything replicated
def stage1(psi, nd):   return (2 + 2 + K / nd) * psi             # P_os: optimizer states sharded
def stage2(psi, nd):   return (2 + (2 + K) / nd) * psi           # P_os+g: + gradients sharded
def stage3(psi, nd):   return (2 + 2 + K) / nd * psi             # P_os+g+p: + parameters sharded


# Table 1 of the paper, GB per device: model size -> {Nd: (P_os, P_os+g, P_os+g+p)}
PAPER = {
    7.5e9: {1: (120, 120, 120), 4: (52.5, 41.3, 30), 16: (35.6, 21.6, 7.5),
            64: (31.4, 16.6, 1.88), 256: (30.4, 15.4, 0.47), 1024: (30.1, 15.1, 0.12)},
    128e9: {1: (2048, 2048, 2048), 4: (896, 704, 512), 16: (608, 368, 128),
            64: (536, 284, 32), 256: (518, 263, 8), 1024: (513, 257, 2)},
    1e12:  {1: (16000, 16000, 16000), 4: (7000, 5500, 4000), 16: (4750, 2875, 1000),
            64: (4187, 2218, 250), 256: (4046, 2054, 62.5), 1024: (4011, 2013, 15.6)},
}

bad = 0
for psi, rows in PAPER.items():
    print(f"psi = {psi / 1e9:,.1f}B   (GB = 1e9 bytes)")
    print(f"  {'Nd':>5} | {'stage 1':>9} {'stage 2':>9} {'stage 3':>9} | within 0.6% of the paper's printed value?")
    for nd, want in rows.items():
        got = (stage1(psi, nd) / 1e9, stage2(psi, nd) / 1e9, stage3(psi, nd) / 1e9)
        ok = all(abs(g - w) <= 0.006 * max(w, 1) + 0.01 for g, w in zip(got, want))
        bad += not ok
        print(f"  {nd:>5} | {got[0]:>9.2f} {got[1]:>9.2f} {got[2]:>9.2f} | {ok}")
print(f"\ncells that do not match: {bad}")

print("\nGPT-2 1.5B, model states, plain data parallelism:", f"{baseline(1.5e9, 1) / 1e9:.1f} GB",
      "(the paper says 'at least 24 GB'; the fp16 weights alone are", f"{2 * 1.5:.1f} GB)")
print("reduction versus plain DP when Nd is huge (Nd = 1e12):", f"stage 1 {baseline(1, 1) / stage1(1, 1e12):.2f}x,",
      f"stage 2 {baseline(1, 1) / stage2(1, 1e12):.2f}x; stage 3 has no floor (it keeps shrinking as 1/Nd)")
print("communication per step in units of psi: baseline 2, stage 1 2, stage 2 2, stage 3 3")
```

```text
psi = 7.5B   (GB = 1e9 bytes)
     Nd |   stage 1   stage 2   stage 3 | within 0.6% of the paper's printed value?
      1 |    120.00    120.00    120.00 | True
      4 |     52.50     41.25     30.00 | True
     16 |     35.62     21.56      7.50 | True
     64 |     31.41     16.64      1.88 | True
    256 |     30.35     15.41      0.47 | True
   1024 |     30.09     15.10      0.12 | True
psi = 128.0B   (GB = 1e9 bytes)
     Nd |   stage 1   stage 2   stage 3 | within 0.6% of the paper's printed value?
      1 |   2048.00   2048.00   2048.00 | True
      4 |    896.00    704.00    512.00 | True
     16 |    608.00    368.00    128.00 | True
     64 |    536.00    284.00     32.00 | True
    256 |    518.00    263.00      8.00 | True
   1024 |    513.50    257.75      2.00 | True
psi = 1,000.0B   (GB = 1e9 bytes)
     Nd |   stage 1   stage 2   stage 3 | within 0.6% of the paper's printed value?
      1 |  16000.00  16000.00  16000.00 | True
      4 |   7000.00   5500.00   4000.00 | True
     16 |   4750.00   2875.00   1000.00 | True
     64 |   4187.50   2218.75    250.00 | True
    256 |   4046.88   2054.69     62.50 | True
   1024 |   4011.72   2013.67     15.62 | True

cells that do not match: 0

GPT-2 1.5B, model states, plain data parallelism: 24.0 GB (the paper says 'at least 24 GB'; the fp16 weights alone are 3.0 GB)
reduction versus plain DP when Nd is huge (Nd = 1e12): stage 1 4.00x, stage 2 8.00x; stage 3 has no floor (it keeps shrinking as 1/Nd)
communication per step in units of psi: baseline 2, stage 1 2, stage 2 2, stage 3 3
```

The three columns (7.5B, 128B and 1T parameters) and six data-parallel degrees give 54 cells, and all of them agree with the paper's Table 1 (the paper prints rounded values, for example 513 where the formula gives 513.5, so the check allows 0.6 percent). The reductions at a huge `N_d` settle at 4 times for stage 1 and 8 times for stage 2: those stages cannot go below `4Ψ` and `2Ψ` bytes because the parameters (and for stage 1 the gradients) stay whole on every GPU. Only stage 3 keeps shrinking with the number of GPUs.

### Program C: sharding Adam changes memory, not results (`sharded_adam.py`)

Four simulated ranks, each with its own noisy gradient. In plain data parallelism every rank averages the four gradients (the all-reduce) and runs Adam on all 1,000 parameters. In the ZeRO-style version, rank `r` receives only the average of shard `r` (a reduce-scatter), updates only its 250 parameters, keeps only its 250 values of `m` and `v`, and the updated shards are then shared with everyone (an all-gather).

```python
# sharded_adam.py - ZeRO stage 1/2 style optimizer sharding gives the same numbers as plain data parallelism.
import math, random

random.seed(0)
N_PARAMS, WORLD, STEPS = 1000, 4, 50
LR, B1, B2, EPS = 0.05, 0.9, 0.999, 1e-8
target = [random.gauss(0, 1) for _ in range(N_PARAMS)]
noise = [[[random.gauss(0, 0.1) for _ in range(N_PARAMS)] for _ in range(WORLD)] for _ in range(STEPS)]


def grad(theta, step, rank):                      # gradient of 0.5*|theta-target|^2 plus a per-rank noise (own data)
    return [(theta[j] - target[j]) + noise[step][rank][j] for j in range(N_PARAMS)]


def adam(theta, g, m, v, t):                      # element-wise Adam on any slice; m and v are updated in place
    out = []
    for j in range(len(theta)):
        m[j] = B1 * m[j] + (1 - B1) * g[j]
        v[j] = B2 * v[j] + (1 - B2) * g[j] * g[j]
        out.append(theta[j] - LR * (m[j] / (1 - B1 ** t)) / (math.sqrt(v[j] / (1 - B2 ** t)) + EPS))
    return out


def mean(vectors):                                # the all-reduce average, in a fixed order
    return [sum(col) / len(vectors) for col in zip(*vectors)]


# Plain DP: every rank has theta, m and v in full; the averaged gradient is applied by every rank.
theta = [[0.0] * N_PARAMS for _ in range(WORLD)]
m = [[0.0] * N_PARAMS for _ in range(WORLD)]
v = [[0.0] * N_PARAMS for _ in range(WORLD)]
for step in range(STEPS):
    g_avg = mean([grad(theta[r], step, r) for r in range(WORLD)])
    for r in range(WORLD):
        theta[r] = adam(theta[r], g_avg, m[r], v[r], step + 1)

# ZeRO-1/2 style: rank r owns parameters in shard r; keeps m and v ONLY for its shard.
size = N_PARAMS // WORLD
shards = [range(r * size, (r + 1) * size) for r in range(WORLD)]
z_theta = [[0.0] * N_PARAMS for _ in range(WORLD)]            # parameters are still replicated
z_m = [[0.0] * size for _ in range(WORLD)]
z_v = [[0.0] * size for _ in range(WORLD)]
for step in range(STEPS):
    grads = [grad(z_theta[r], step, r) for r in range(WORLD)]
    pieces = []
    for r, idx in enumerate(shards):
        g_shard = mean([[g[j] for j in idx] for g in grads])   # reduce-scatter: rank r receives only its shard
        pieces.append(adam([z_theta[r][j] for j in idx], g_shard, z_m[r], z_v[r], step + 1))
    full = [x for piece in pieces for x in piece]              # all-gather: everyone gets every updated shard
    z_theta = [list(full) for _ in range(WORLD)]

print("plain DP: all ranks identical       :", all(theta[0] == t for t in theta))
print("ZeRO-style: all ranks identical     :", all(z_theta[0] == t for t in z_theta))
print("max |ZeRO-style - plain DP|         :", f"{max(abs(a - b) for a, b in zip(z_theta[0], theta[0])):.2e}")
print("mean |theta - target|, start -> end :",
      f"{sum(abs(t) for t in target) / N_PARAMS:.3f} -> {sum(abs(a - b) for a, b in zip(theta[0], target)) / N_PARAMS:.3f}")
print(f"Adam numbers kept per rank, plain DP  : {len(m[0]) + len(v[0]):,}")
print(f"Adam numbers kept per rank, ZeRO-style: {len(z_m[0]) + len(z_v[0]):,}")
```

```text
plain DP: all ranks identical       : True
ZeRO-style: all ranks identical     : True
max |ZeRO-style - plain DP|         : 0.00e+00
mean |theta - target|, start -> end : 0.779 -> 0.052
Adam numbers kept per rank, plain DP  : 2,000
Adam numbers kept per rank, ZeRO-style: 500
```

The two runs end with the same numbers bit for bit (`0.00e+00`), because Adam acts on each parameter independently of the others, and each rank keeps a quarter of the Adam state (500 numbers instead of 2,000). Operations that look across parameters are different: clipping by the global gradient norm needs one small extra all-reduce of a scalar, because no rank sees all the gradients.

---

## 4. Practical CLI Workflows

### Workflow 1: watch FSDP2 shard a model on CPU

You do not need a GPU to see what `fully_shard` does. This script starts 4 processes with the `gloo` backend, wraps each block and then the root, runs one forward, backward and optimizer step, and prints what rank 0 holds. It also records how many parameter numbers are un-sharded (plain tensors) at the start of each block's forward. It needs PyTorch, which has no Run button here; the run below used the following versions.

```text
python 3.13.14 | torch 2.16.0+cpu
```

```python
# fsdp_cpu.py - FSDP2 on CPU with the gloo backend: what each rank holds, and what is gathered when.
import os, sys
import torch
import torch.nn as nn
import torch.distributed as dist
import torch.multiprocessing as mp
from torch.distributed.fsdp import fully_shard
from torch.distributed.tensor import DTensor

D, LAYERS = 64, 4
SEEN = []          # how many parameter numbers are un-sharded (plain tensors) when each block starts


class Block(nn.Module):
    def __init__(self, idx):
        super().__init__()
        self.idx = idx
        self.up = nn.Linear(D, 4 * D, bias=False)
        self.down = nn.Linear(4 * D, D, bias=False)

    def forward(self, x):
        whole = sum(p.numel() for p in ROOT.parameters() if not isinstance(p, DTensor))
        SEEN.append((self.idx, whole))
        return x + self.down(torch.relu(self.up(x)))


class Tiny(nn.Module):
    def __init__(self):
        super().__init__()
        self.layers = nn.ModuleList(Block(i) for i in range(LAYERS))

    def forward(self, x):
        for b in self.layers:
            x = b(x)
        return x


def local_numel(t):
    return t.to_local().numel() if isinstance(t, DTensor) else t.numel()


def worker(rank, world, mode):
    global ROOT
    os.environ.update(MASTER_ADDR="127.0.0.1", MASTER_PORT="29533")
    dist.init_process_group("gloo", rank=rank, world_size=world)
    torch.manual_seed(0)
    ROOT = Tiny()
    full = sum(p.numel() for p in ROOT.parameters())
    if mode == "per-block":
        for b in ROOT.layers:
            fully_shard(b)
    fully_shard(ROOT)
    shard = sum(local_numel(p) for p in ROOT.parameters())
    ROOT(torch.randn(8, D)).sum().backward()
    grads = sum(local_numel(p.grad) for p in ROOT.parameters())
    opt = torch.optim.AdamW(ROOT.parameters(), lr=1e-3)
    opt.step()
    state = sum(local_numel(v) for s in opt.state.values() for v in s.values() if torch.is_tensor(v) and v.dim() > 0)
    if rank == 0:
        print(f"[{mode}] world={world}  full parameters = {full:,}")
        print(f"[{mode}] rank 0 holds: parameter shard {shard:,}  gradient shard {grads:,}  AdamW state {state:,}")
        print(f"[{mode}] un-sharded numbers alive when each block starts its forward: {SEEN}")
    dist.destroy_process_group()


if __name__ == "__main__":
    world, mode = int(sys.argv[1]), sys.argv[2]
    mp.spawn(worker, args=(world, mode), nprocs=world, join=True)
```

Run it with `python fsdp_cpu.py 4 per-block` and again with `python fsdp_cpu.py 4 root-only` (the second skips wrapping each block). Warnings from the networking layer about a socket address are harmless on a laptop with several virtual network interfaces.

```text
[per-block] world=4  full parameters = 131,072
[per-block] rank 0 holds: parameter shard 32,768  gradient shard 32,768  AdamW state 65,536
[per-block] un-sharded numbers alive when each block starts its forward: [(0, 32768), (1, 32768), (2, 32768), (3, 32768)]
```

```text
[root-only] world=4  full parameters = 131,072
[root-only] rank 0 holds: parameter shard 32,768  gradient shard 32,768  AdamW state 65,536
[root-only] un-sharded numbers alive when each block starts its forward: [(0, 131072), (1, 131072), (2, 131072), (3, 131072)]
```

**Read it in order.** The model has 131,072 parameters. After sharding over 4 ranks rank 0 holds exactly 32,768 of them (a quarter), 32,768 gradient numbers, and 65,536 numbers of AdamW state (`exp_avg` and `exp_avg_sq`, a quarter of the 262,144 a replica would hold). The last line is the point of the lesson: with each block wrapped, only the 32,768 numbers of the block that is running are un-sharded at any time. With only the root wrapped, all 131,072 are un-sharded the moment the first block runs, because the root treats the whole model as one unit and gathers it at once. At 70B parameters in bf16 that mistake means gathering 140 GB onto every card before layer 0, which is why the PyTorch tutorial says "we applied `fully_shard` on each layer first, then the root model".

### Workflow 2: ask the formulas before you rent anything

A one-liner that answers "how many GPUs does ZeRO-3 need for 70B on an 80 GB card, and how many micro-batches does a 10 percent bubble need at `p=8`":

```text
ZeRO-3 Nd >= 14.0
p=8 needs m >= 63
```

### Workflow 3: the DeepSpeed switch

In DeepSpeed, ZeRO is a configuration field. The DeepSpeed ZeRO tutorial (read 2026-12-24) shows `zero_optimization` with a `stage` value, and describes stage 1 as partitioning the optimizer state so that each process updates only its own partition, stage 2 as also keeping only the gradients that belong to that partition, and stage 3 as partitioning the 16-bit model parameters as well. A minimal fragment (not run here, because I did not run DeepSpeed on this Windows machine):

```json
{
  "bf16": { "enabled": true },
  "zero_optimization": { "stage": 2 }
}
```

The FSDP2 equivalent is the code from the PyTorch tutorial, again not run on GPUs here: `for layer in model.layers: fully_shard(layer)` followed by `fully_shard(model)`, and then an ordinary training loop.

---

## Going deeper

**The interleaved schedule.** Megatron-LM (section 2.2.2) lets each GPU hold `v` non-contiguous chunks of layers instead of one contiguous stage, so a forward-plus-backward of one micro-batch on one chunk takes `1/v` as long. The bubble time becomes `(p-1)(t_f + t_b)/v` and the bubble fraction `(1/v)(p-1)/m`: divided by `v`. It is not free: the paper states that the amount of communication also increases by a factor of `v`, and the schedule needs the number of micro-batches in a batch to be a multiple of `p`. With `p=4, m=16` and `v=2` the paper's formula gives `0.1875/2 = 0.094` of ideal time instead of `0.1875`. I did not simulate this schedule here; the numbers are the paper's formula.

**Stages must be balanced.** The bubble formula assumes every stage takes the same time. Lab step 1 below slows one stage to twice the time and the idle share of the whole pipeline jumps from 0.2727 to 0.4737, because everyone waits for the slow stage. In real models the first stage may carry the embedding and the last the output head and the loss, so a stage boundary is a measured choice, not "divide the layers by `p`".

**The micro-batch size has two jobs.** With global batch `B`, micro-batch size `b` and data-parallel degree `d`, `m = B / (b d)`. Shrinking `b` raises `m` and shrinks the bubble, but small matrices keep the Tensor Cores less busy. Megatron-LM's Takeaway #3 says the best micro-batch size depends on the throughput and memory characteristics of the model and on `p`, `d` and `B`. Lab step 4 shows the other side: raising `d` at a fixed global batch lowers `m`.

**Activations are the other half of the memory.** GPipe (section 2.3) reduces peak activation memory with re-materialization, where each device stores only the activations at its partition boundary and recomputes the rest in the backward pass; the ZeRO paper puts the price of checkpointing at about 33 percent extra compute. The ZeRO paper also notes that for a GPT-like model with 100 billion parameters, batch size 32 still needs about 60 GB of activations even with checkpointing, so ZeRO-DP alone does not solve activation memory.

**ZeRO-3 and FSDP are the same idea.** The ZeRO paper describes parameter partitioning and the extra all-gather in the backward pass (section 7.2.2): the forward pass gathers each partition's weights, uses and discards them, and the backward pass does so again, on top of the gradient reduce-scatter: 3 Ψ in total, 1.5 times the baseline. Do not rely on a number for how much that costs in time: it depends on whether the collectives overlap with computation on your cluster, so measure it.

**Offload.** The DeepSpeed page describes ZeRO-Offload as offloading optimizer and gradient states to CPU memory within ZeRO-2, and ZeRO-Infinity as offloading to both CPU and NVMe. These trade GPU memory for transfer time over PCIe or the disk, so they help when you are short of memory and not when you are short of time.

**How the three combine.** The Megatron-LM paper's Takeaway #1 says tensor parallelism should generally be used up to a degree equal to the number of GPUs in a server, and pipeline parallelism then scales across servers; data parallelism (plus ZeRO-1 or 2 over the replicas) uses the remaining GPUs. Takeaway #2 says to pick the total model-parallel size `t x p` so the parameters and intermediate data fit, and then use data parallelism for the rest.

---

## Hands-on lab: a slow stage, the cost of memory, the smallest cluster, a 3D layout

**Goal.** Show with the simulator that one slow stage wrecks the pipeline, measure what 1F1B saves, find the smallest data-parallel degree at which each ZeRO stage fits, and score the pipeline bubble of every 3D layout of 64 GPUs.

**Setup.** Save Program A as `pipeline_sim.py`. Steps 1 and 2 import it, so put them in the same folder (no Run button for steps that import a local file). Steps 3 and 4 are standard library only. All outputs below were produced by running the code on this machine, with Python 3.13.

### Step 1: one slow stage

```python
from pipeline_sim import simulate, draw, bubble_formula

p, m = 4, 8
even = simulate(p, m, "gpipe", [1, 1, 1, 1], [2, 2, 2, 2])
slow = simulate(p, m, "gpipe", [1, 1, 2, 1], [2, 2, 4, 2])       # stage 2 takes twice as long per micro-batch
print("even stages (forward 1, backward 2 ticks each):")
print(draw(even[3], even[0]))
print(f"  makespan {even[0]}, idle {even[1]:.4f}, formula {bubble_formula(p, m):.4f}")
print("\nstage 2 twice as slow:")
print(draw(slow[3], slow[0]))
print(f"  makespan {slow[0]}, idle {slow[1]:.4f}")
useful = m * 3
print(f"\nstage 0 busy {useful} of {slow[0]} ticks ({useful / slow[0]:.0%}); slow stage 2 busy {m * 6} of {slow[0]} ({m * 6 / slow[0]:.0%})")
print(f"whole-pipeline idle share: {even[1]:.4f} with even stages, {slow[1]:.4f} with one slow stage")
```

```text
even stages (forward 1, backward 2 ticks each):
  stage 0: 01234567.........aabbccddeeffgghh
  stage 1: .01234567......aabbccddeeffgghh..
  stage 2: ..01234567...aabbccddeeffgghh....
  stage 3: ...01234567aabbccddeeffgghh......
  makespan 33, idle 0.2727, formula 0.2727

stage 2 twice as slow:
  stage 0: 01234567...................aa..bb..cc..dd..ee..ff..gg..hh
  stage 1: .01234567................aa..bb..cc..dd..ee..ff..gg..hh..
  stage 2: ..0011223344556677...aaaabbbbccccddddeeeeffffgggghhhh....
  stage 3: ....0.1.2.3.4.5.6.7aabbccddeeffgghh......................
  makespan 57, idle 0.4737

stage 0 busy 24 of 57 ticks (42%); slow stage 2 busy 48 of 57 (84%)
whole-pipeline idle share: 0.2727 with even stages, 0.4737 with one slow stage
```

The slow stage is busy 84 percent of the time while stage 0 is busy 42 percent: the pipeline moves at the speed of its slowest stage. The makespan grows from 33 to 57 ticks, so the same hardware does the same work 73 percent slower. No amount of extra micro-batches fixes an unbalanced split; moving layers between stages does.

### Step 2: what 1F1B saves

```python
from pipeline_sim import simulate

print("peak micro-batches whose forward is done and backward is not, on the busiest stage")
print(f"{'p':>3} {'m':>4} | {'GPipe idle':>10} {'held':>5} | {'1F1B idle':>10} {'held':>5}")
for p in (4, 8):
    for m in (8, 16, 32, 64):
        _, ig, hg, _ = simulate(p, m, "gpipe")
        _, io, ho, _ = simulate(p, m, "1f1b")
        print(f"{p:>3} {m:>4} | {ig:>10.4f} {hg:>5} | {io:>10.4f} {ho:>5}")
act_gb = 1.0
print(f"\nif one micro-batch's activations on one stage are {act_gb:.0f} GB (assumed), p=4, m=16:")
print(f"  GPipe holds {simulate(4, 16, 'gpipe')[2] * act_gb:.0f} GB, 1F1B holds {simulate(4, 16, '1f1b')[2] * act_gb:.0f} GB")
for s in range(4):
    print(f"  1F1B stage {s}: {4 - s} forward(s) done when its first backward starts (warm-up {4 - s - 1}, then one more F)")
```

```text
peak micro-batches whose forward is done and backward is not, on the busiest stage
  p    m | GPipe idle  held |  1F1B idle  held
  4    8 |     0.2727     8 |     0.2727     4
  4   16 |     0.1579    16 |     0.1579     4
  4   32 |     0.0857    32 |     0.0857     4
  4   64 |     0.0448    64 |     0.0448     4
  8    8 |     0.4667     8 |     0.4667     8
  8   16 |     0.3043    16 |     0.3043     8
  8   32 |     0.1795    32 |     0.1795     8
  8   64 |     0.0986    64 |     0.0986     8

if one micro-batch's activations on one stage are 1 GB (assumed), p=4, m=16:
  GPipe holds 16 GB, 1F1B holds 4 GB
  1F1B stage 0: 4 forward(s) done when its first backward starts (warm-up 3, then one more F)
  1F1B stage 1: 3 forward(s) done when its first backward starts (warm-up 2, then one more F)
  1F1B stage 2: 2 forward(s) done when its first backward starts (warm-up 1, then one more F)
  1F1B stage 3: 1 forward(s) done when its first backward starts (warm-up 0, then one more F)
```

The idle fractions of the two schedules are identical in every row, and the held micro-batches are `m` for GPipe and `min(m, p)` for 1F1B. At `p = 8, m = 8` both hold 8, because the pipeline is not deeper than it is wide. In the `p=4, m=16` case, if a micro-batch's activations on one stage took 1 GB (an assumed figure), GPipe would hold 16 GB and 1F1B 4 GB with no change in speed. The last four lines show why a stage near the front needs a longer warm-up: stage 0 has 4 forward passes done when its first backward starts and the last stage only 1.

### Change one thing and predict

You train a model with `p = 8` stages and `m = 32` micro-batches. A colleague proposes switching from GPipe to 1F1B "to speed it up". What happens to the idle share, to the activation memory per stage, and what would you change to actually shrink the idle share?

<details>
<summary>Answer</summary>

The idle share stays `7/39 = 0.1795` (see the `p=8, m=32` row: 0.1795 for both schedules). Activation memory drops from 32 held micro-batches to 8, so 4 times lower per stage. To shrink the idle share you need more micro-batches (`m = 63` gets 10 percent), fewer stages, or the interleaved schedule with `v` chunks, which divides the bubble by `v` and multiplies the pipeline communication by `v`. 1F1B is a memory change, not a speed change.

</details>

### Step 3: the smallest cluster for each ZeRO stage

```python
# lab3.py - the smallest data-parallel degree at which each ZeRO stage fits, with room left for activations.
import math

K, CARD = 12, 80.0                                     # GB of one card (assumed), optimizer bytes per parameter


def states_gb(psi, nd, stage):
    if stage == 0: return (2 + 2 + K) * psi / 1e9
    if stage == 1: return (2 + 2 + K / nd) * psi / 1e9
    if stage == 2: return (2 + (2 + K) / nd) * psi / 1e9
    return (2 + 2 + K) / nd * psi / 1e9


def min_nd(psi, stage, budget):
    for nd in range(1, 100_000):
        if states_gb(psi, nd, stage) <= budget:
            return nd
    return None                                        # there is a floor above the budget


for psi in (7e9, 13e9, 70e9):
    for act in (0.0, 20.0):                            # GB kept free for activations and buffers
        budget = CARD - act
        found = {f"ZeRO-{s}" if s else "plain DP": min_nd(psi, s, budget) for s in range(4)}
        print(f"{psi / 1e9:>4.0f}B, {act:>4.0f} GB reserved -> smallest Nd: {found}")
print("\nstage floors (GB): stage 1 -> 4*psi, stage 2 -> 2*psi; 70B: ",
      f"{4 * 70:.0f} GB and {2 * 70:.0f} GB, against a {CARD:.0f} GB card")
print("closed form for stage 3: Nd >= 16*psi / budget; for 70B and 80 GB:", math.ceil(16 * 70 / 80))
```

```text
   7B,    0 GB reserved -> smallest Nd: {'plain DP': None, 'ZeRO-1': 2, 'ZeRO-2': 2, 'ZeRO-3': 2}
   7B,   20 GB reserved -> smallest Nd: {'plain DP': None, 'ZeRO-1': 3, 'ZeRO-2': 3, 'ZeRO-3': 2}
  13B,    0 GB reserved -> smallest Nd: {'plain DP': None, 'ZeRO-1': 6, 'ZeRO-2': 4, 'ZeRO-3': 3}
  13B,   20 GB reserved -> smallest Nd: {'plain DP': None, 'ZeRO-1': 20, 'ZeRO-2': 6, 'ZeRO-3': 4}
  70B,    0 GB reserved -> smallest Nd: {'plain DP': None, 'ZeRO-1': None, 'ZeRO-2': None, 'ZeRO-3': 14}
  70B,   20 GB reserved -> smallest Nd: {'plain DP': None, 'ZeRO-1': None, 'ZeRO-2': None, 'ZeRO-3': 19}

stage floors (GB): stage 1 -> 4*psi, stage 2 -> 2*psi; 70B:  280 GB and 140 GB, against a 80 GB card
closed form for stage 3: Nd >= 16*psi / budget; for 70B and 80 GB: 14
```

`None` means no number of GPUs works: at 7B plain DP needs 112 GB of states per GPU, and for 70B stages 1 and 2 have floors of 280 GB and 140 GB, above any 80 GB budget. Only stage 3 gets 70B under 80 GB, from 14 GPUs (16 x 70 / 80), or 19 GPUs once 20 GB are reserved for activations and buffers. The 13B row shows how fast the bill grows when you reserve room: ZeRO-1 goes from 6 to 20 GPUs when 20 GB are held back, ZeRO-3 from 3 to 4.

### Step 4: score the 3D layouts of 64 GPUs

```python
# lab4.py - list the 3D layouts t x p x d = G and score the pipeline bubble of each.
G, LAYERS = 64, 80                  # GPUs, transformer layers (a constructed model)
GLOBAL_BATCH, MICRO = 512, 2        # sequences per optimizer step, sequences per micro-batch
TP_MAX = 8                          # tensor parallelism stays inside one server of 8 GPUs (Megatron takeaway #1)

print(f"G={G}, layers={LAYERS}, global batch={GLOBAL_BATCH}, micro-batch={MICRO}")
print(f"{'t':>2} {'p':>3} {'d':>3} | {'layers/stage':>12} {'m = B/(b*d)':>12} {'bubble':>8}")
for t in (1, 2, 4, 8):
    for p in (1, 2, 4, 8, 16):
        if G % (t * p):
            continue
        d = G // (t * p)
        if LAYERS % p or t > TP_MAX or GLOBAL_BATCH % (MICRO * d):
            continue
        m = GLOBAL_BATCH // (MICRO * d)
        print(f"{t:>2} {p:>3} {d:>3} | {LAYERS // p:>12} {m:>12} {(p - 1) / (m + p - 1):>8.4f}")
```

```text
G=64, layers=80, global batch=512, micro-batch=2
 t   p   d | layers/stage  m = B/(b*d)   bubble
 1   1  64 |           80            4   0.0000
 1   2  32 |           40            8   0.1111
 1   4  16 |           20           16   0.1579
 1   8   8 |           10           32   0.1795
 1  16   4 |            5           64   0.1899
 2   1  32 |           80            8   0.0000
 2   2  16 |           40           16   0.0588
 2   4   8 |           20           32   0.0857
 2   8   4 |           10           64   0.0986
 2  16   2 |            5          128   0.1049
 4   1  16 |           80           16   0.0000
 4   2   8 |           40           32   0.0303
 4   4   4 |           20           64   0.0448
 4   8   2 |           10          128   0.0519
 4  16   1 |            5          256   0.0554
 8   1   8 |           80           32   0.0000
 8   2   4 |           40           64   0.0154
 8   4   2 |           20          128   0.0229
 8   8   1 |           10          256   0.0266
```

At a fixed global batch, a larger `d` leaves fewer micro-batches per pipeline (`m = B/(b d)`), so for the same `p` the bubble grows with `d`. Spending GPUs on tensor parallelism instead of data parallelism keeps `m` large: `t=8, p=4, d=2` has a bubble of 0.0229 while `t=1, p=4, d=16` has 0.1579. The table scores only the bubble. It does not know the cost of tensor-parallel all-reduces, the activation memory or the link speeds, so it can rule out layouts, not choose one.

### Stretch

Extend `schedule_ops` with an interleaved schedule of `v = 2` chunks per stage and check whether the simulated idle share matches `(1/v)(p-1)/m` of ideal time for `p=4, m=16`. Decide for yourself how a chunk's dependency on the chunk before it should be modelled. No solution is given.

### What you should have noticed

The bubble depends on `p` and `m` only, and a slow stage or a small `m` raise it; 1F1B changes the memory and nothing else; ZeRO's memory formulas match the paper cell for cell, and sharding the optimizer does not change a single parameter value. In the FSDP2 run the sharding was exactly a quarter per rank, and wrapping only the root put the whole model back in memory at once.

---

## Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: An FSDP2 job uses almost as much memory on the first forward as plain DDP did</b></summary>

**Situation.** You switched a training script from DDP to FSDP2, expecting the parameter memory per GPU to fall to `1/N_d`, but the memory right after the first forward pass is close to the DDP number.

**Question.** What do you check first?

**Answer.** Whether `fully_shard` was applied to the individual blocks before the root. In the lab's `root-only` run the number of un-sharded parameters at the start of every block was the full 131,072, as against 32,768 with each block wrapped. Print which modules are `FSDPModule` instances, count them against the number of transformer blocks, and compare the un-sharded numbers as the lab does. The fix is the order from the PyTorch tutorial: each layer first, then the root.

</details>

<details>
<summary><b>Checkpoint 2: A pipeline job's GPUs show 55 percent utilization after you doubled the number of micro-batches</b></summary>

**Situation.** `p = 8` stages, `m` doubled from 8 to 16, utilization improved less than you expected.

**Question.** What do the formulas say should happen, and what do you measure?

**Answer.** From the table in Program A: `p=8, m=8` idles `0.4667`, `p=8, m=16` idles `0.3043`: a utilization gain from 53.3 to 69.6 percent if the stages are balanced. If the measured gain is smaller, suspect one slow stage (lab step 1: one stage twice as slow cuts the pipeline to 84 percent busy on that stage and about half on the others), or a micro-batch so small that the kernels lose efficiency (Megatron-LM takeaway #3). Measure the per-stage time of a forward and backward pass for each stage before changing `m` again.

</details>

<details>
<summary><b>Checkpoint 3: ZeRO-2 or ZeRO-3 for a 13B model on eight cards</b></summary>

**Situation.** The constructed case of section 2: 13B, 8 GPUs, 80 GB each.

**Question.** What do you compare, and what could make you choose the other one?

**Answer.** Per-GPU states (48.75 GB for ZeRO-2, 26 GB for ZeRO-3), the room each leaves for activations (31.25 GB against 54 GB) and the communication (about 52 GB per step per GPU against 78 GB for 2-byte elements, using the paper's units). If activations fit in 31 GB with checkpointing on, ZeRO-2 avoids the extra gathers; if the micro-batch you need does not fit, or the weights alone cannot be kept whole, ZeRO-3 is the one. The measurement that settles it is the step time of each, on your interconnect.

</details>

---

## Key takeaways

- **What is the pipeline bubble?** The idle share of a synchronous pipeline is `(p-1)/(m+p-1)`: 3/7 = 0.4286 for `p=4, m=4`, and the simulator matched the formula over 84 combinations to `5.6e-17`.
- **Does 1F1B shrink the bubble?** No: both schedules idle 0.2727 for `p=4, m=8`, and 1F1B only holds at most `p` micro-batches' activations (4) instead of `m` (8).
- **How many micro-batches does a small bubble need?** About 15 to 18 times `p` for under 5 percent idle (58 at `p=4`, 134 at `p=8`, 286 at `p=16`), and one slow stage can raise the idle share from 0.2727 to 0.4737.
- **What does each ZeRO stage shard?** Stage 1 the optimizer state (12 bytes per parameter), stage 2 also the gradients, stage 3 also the parameters, giving 120, 31.4, 16.6 and 1.88 GB for 7.5B parameters at 64 GPUs.
- **What are the floors?** Stage 1 cannot go below 4 bytes per parameter and stage 2 below 2, so a 70B model cannot fit an 80 GB card with either; stage 3 fits from 14 GPUs.
- **What does ZeRO cost in communication?** Stages 1 and 2 move 2 Ψ per step, the same as plain data parallelism, and stage 3 moves 3 Ψ, 1.5 times as much.
- **Why wrap each block in FSDP2?** Wrapping only the root gathered all 131,072 parameters of the lab model at the first block, instead of the 32,768 of one block.
- **Does sharding the optimizer change the training result?** No: ZeRO-style Adam matched plain data-parallel Adam bit for bit (`0.00e+00`), while keeping a quarter of the optimizer numbers per rank.

## Glossary: terms in one line

- **pipeline stage**: a group of consecutive layers placed on one GPU (or one tensor-parallel group), which passes its activations to the next stage.
- **micro-batch**: one slice of the global batch sent through the pipeline as a unit, so that several stages can work at once.
- **pipeline bubble**: the idle time at the start and the end of each batch while the pipeline fills and drains; `(p-1)/(m+p-1)` of the timeline for a flushed schedule.
- **1F1B**: a schedule where each stage alternates one forward and one backward pass after a warm-up, freeing activations early; also called PipeDream-Flush.
- **ZeRO**: a family of sharding techniques that removes redundant copies of the optimizer state (stage 1), gradients (stage 2) and parameters (stage 3) across data-parallel ranks.
- **FSDP**: PyTorch's fully sharded data parallel, which shards parameters, gradients and optimizer state and gathers each layer's weights just before it runs.
- **reduce-scatter**: a collective that sums a tensor across ranks and leaves each rank with one shard of the result; the gradient step of ZeRO-2 and ZeRO-3.
- **all-gather**: a collective that gives every rank the concatenation of all ranks' shards; used to rebuild a layer's full weights.
- **model state**: the parameters, gradients and optimizer state of a model, as distinct from activations and buffers.

---

## Further Reading & Sources

All five pages were opened while writing this lesson (papers as PDFs, the two documentation pages on 2026-12-24).

- [ZeRO: Memory Optimizations Toward Training Trillion Parameter Models](https://arxiv.org/abs/1910.02054) - sections 3.1 (the 16 bytes per parameter and `K = 12`), 3.2 (activations: 60 GB and 8 GB for GPT-2 1.5B), 5 (the three stages and Table 1), 7.2 (the 2 Ψ and 3 Ψ communication analysis).
- [GPipe: Efficient Training of Giant Neural Networks using Pipeline Parallelism](https://arxiv.org/abs/1811.06965) - section 2.3: re-materialization and the `O((K-1)/(M+K-1))` bubble.
- [Efficient Large-Scale Language Model Training on GPU Clusters Using Megatron-LM](https://arxiv.org/abs/2104.04473) - sections 2.2.1 and 2.2.2 (default, 1F1B and interleaved schedules) and the takeaways of section 3.
- [DeepSpeed ZeRO tutorial](https://www.deepspeed.ai/tutorials/zero/) - the stage descriptions, the `zero_optimization` field and the offload options.
- [Getting Started with Fully Sharded Data Parallel (FSDP2)](https://docs.pytorch.org/tutorials/intermediate/FSDP_tutorial.html) - the `fully_shard` usage and the gather and reduce-scatter description.

## Next

Continue to **[12-choosing-gpus-consumer-vs-datacenter](../12-choosing-gpus-consumer-vs-datacenter/README.md)** to turn these memory and bandwidth numbers into a hardware choice.
