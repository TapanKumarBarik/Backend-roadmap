# Choosing GPUs: Consumer vs. Datacenter

> **Difficulty**: Intermediate | **Estimated Time**: 50m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of Choosing a GPU:**
> Pass six gates in order: **capacity** (do the weights and the KV cache fit), **bandwidth** (how fast can they be streamed), **precision** (which number formats the Tensor Cores speed up), **interconnect** (what links the cards if you need more than one), **operations** (ECC, power, cooling, form factor) and **terms** (what the driver licence lets you do). Price is the last gate. A card that fails an early gate is not rescued by winning a later column.

---

## The question this lesson answers

You have a model and a workload, and a list of cards that run from a laptop part to a rack-mounted accelerator. Which of them can run the job at all, which of those is fast enough, and which of those are you allowed to run where you plan to run them? After this lesson you can read the rows of a vendor datasheet that matter, turn "I need N GB and M GB/s" into a pass or fail for each card with a stated reason, explain why two cards of the same generation suit different jobs, and quote the licence sentence that separates a consumer card from a datacenter deployment. You will also measure the card in this laptop and see how far a datasheet number is from what a program reaches.

Every specification in this lesson was read from a vendor page or a PDF while writing it, on **2026-12-24**, and the sources are listed at the end. Vendors revise these pages and add products. Re-read the page before you buy anything, and treat a value marked "not listed" as "I did not find it", never as "absent".

---

## 1. Visual Mental Models

The six gates are a filter, applied in order. A candidate that fails one is dropped with a reason, and only the survivors get priced (lesson 13).

```mermaid
flowchart TD
    W["Workload and precision (lessons 05-07)"] --> G1{"Gate 1: weights + KV cache + 10% fit in usable VRAM?"}
    G1 -- "yes, on one card" --> G2{"Gate 2: bandwidth / weight bytes meets the tokens per second target?"}
    G1 -- "needs N cards" --> G4{"Gate 4: is there a fast link between the cards?"}
    G4 --> G2
    G2 -- "fails" --> R["Reject with the reason"]
    G2 -- "passes" --> G3["Gate 3: Tensor Cores for the format?"]
```

```mermaid
flowchart TD
    G3["Gate 3: precision"] --> G5{"Gate 5: ECC, watts, cooling, slot or SXM board?"}
    G5 -- "fails" --> R["Reject with the reason"]
    G5 -- "passes" --> G6{"Gate 6: driver terms allow this deployment?"}
    G6 -- "no" --> R
    G6 -- "yes or unchecked" --> P["Price the survivors in lesson 13"]
```

### Gate 1: capacity, and why the number on the box is not your budget

Lesson 05 owns the full memory sizing. This lesson restates one line: `weight bytes = parameters x bytes per parameter`. A model with 8.03 billion parameters in bf16 (2 bytes each) is 16.06 GB before one token of context. The KV cache comes on top, 128 KiB per token for the Llama 3 8B shape and 320 KiB per token for the 70B shape (both computed from the model's `config.json` in section 3), and the runtime needs working memory for activations and buffers. The scorer in section 3 adds a flat 10 percent and reserves 1 GB per card; both are assumptions, not vendor figures. The driver and the CUDA context take part of the memory too: on this laptop the driver reports 6,113 MiB in total and PyTorch sees 6,086 MiB of it, before it allocates anything. `nvidia-smi` on the real card is the final arbiter.

### Gate 2: bandwidth sets the decode ceiling

Producing one token at batch size 1 reads every weight once (lesson 03). A model of `W` bytes on a card with memory bandwidth `B` cannot decode faster than `B / W` tokens per second, whatever the headline TFLOPS row says. A large card is not automatically a fast decoder: the RTX PRO 6000 has 96 GB and 1,792 GB/s, so it holds a model three times larger than the 5090's 32 GB does, but the 8B bf16 decode ceiling is the same, 112 tokens per second, on both.

### Gate 3: which number formats the Tensor Cores speed up

Support depends on the architecture generation. The A100 page I read lists FP64, TF32, BF16, FP16 and INT8 Tensor Core rows and no FP8 row at all; the H100 page lists FP8; the L40S page lists FP8 and INT4 rows; the RTX PRO 6000 datasheet says its fifth-generation Tensor Cores support FP4. A format the hardware lacks is not forbidden. The weights are stored compactly and converted to a supported format before the matrix multiplication: you keep the memory saving and lose the arithmetic speed-up (lesson 06 and track 04). Whether your serving engine actually uses the hardware format is a separate question that only a run answers.

### Gate 4: interconnect, the difference between "fits" and "fast"

When a model needs more than one card, the cards exchange data over a link. The pages give the following figures, each as printed: PCIe Gen4 x16 is "64GB/s bidirectional" on the L40S page, PCIe Gen5 is "128GB/s" on the H100 page, NVLink is "900GB/s" on the H100 SXM column, "600GB/s" for an A100 and for the H100 NVL, and "NVLink Support: No" on the L40S page. The RTX 4090 and RTX 5090 product pages list "NVIDIA NVLink (SLI-Ready)" with the value "No". How much a slow link hurts depends on how the model is split (lesson 10 and lesson 11): tensor parallelism does collectives inside every layer, pipeline parallelism only at stage boundaries, and independent replicas of a model that fits on one card exchange nothing. Section 3 turns that into numbers.

### Gate 5: operations

Memory error correction: the L40S page prints "48GB GDDR6 with ECC" and the RTX PRO 6000 datasheet "96 GB GDDR7 with ECC". For GeForce RTX cards with GDDR7 the RTX Blackwell whitepaper (v1.1) says ECC "is built into the DRAM die itself and is always enabled", with single-bit error correction. That is narrower than a full memory-system ECC story, and it matters most for weeks-long unattended training runs where errors accumulate. The H100, H200 and A100 pages I read do not list ECC at all, so my scorer says "unknown" for them and does not pretend either way. Power: 450 W total graphics power for the RTX 4090, 575 W for the RTX 5090, 600 W total board power for the RTX PRO 6000, "up to 700W (configurable)" for the H100 SXM, and a 35 to 75 W TGP range for the laptop part in this machine. Cooling: the L40S page says "Passive", which means the server must push air through it; the H100 NVL is described as "dual-slot air-cooled"; an SXM module bolts onto a server baseboard and does not fit a desktop slot.

### Gate 6: the driver licence

NVIDIA publishes the GeForce driver licence at nvidia.com/en-us/drivers/geforce-license. The page is titled "NVIDIA Driver License Agreement" and carries the date line "(v. February 25, 2025)". Two sentences under Limitations matter here. Clause 2.7 says you may not "provide commercial hosting services with the SOFTWARE", and clause 2.8 says that GeForce or Titan software "(i) is licensed for use only on GeForce or Titan hardware products you own, and (ii) is not licensed for datacenter deployment". The page does not define "datacenter deployment". Whether a rack in a colocation space, a closet or a rented server counts is a legal question, not an engineering one.

> [!WARNING]
> **A licence is not a technical limit, and silence is not permission.** A GeForce card still boots and runs CUDA code in a rack. The exposure is contractual and about support. A product page that does not mention a restriction has not granted anything: read the agreement that ships with the driver image you deploy, and read it again when the driver version changes. In the scorer below I mark non-GeForce cards as "driver terms not read", because I did not open their agreements.

---

## 2. Worked Example: Which Card for an 8B Model With Eight Users

> [!NOTE]
> **A constructed scenario, not a real incident.** The model, the context length and the number of users are chosen to make the arithmetic visible. Every card figure comes from the pages read on 2026-12-24, and every throughput figure is an upper bound computed from them, not a measurement of any card except where the text says so.

**Setup.** You serve Llama 3 8B in bf16 with 8,192-token contexts. You want to know, per card, how many such sequences fit at once and how fast the memory could stream the weights and the caches. The bound for one decode step with `n` sequences in flight is `step time = (W + n x KV) / bandwidth`, because every weight byte and every sequence's cache is read once, and the aggregate rate is `n / step time`. A real engine reaches less than this bound, so use it to rank cards and not to promise a speed.

```python
# worked12.py - one constructed serving job: Llama-3-8B in bf16, 8192-token contexts, n concurrent sequences.
# Upper bound per decode step: every weight byte and every sequence's KV cache is read once, so
#   step_time = (W + n * KV) / bandwidth      aggregate tokens/s = n / step_time
# Real engines reach less than this; the bound is for ranking cards, not for promising a number.
from gpu_sizing import CONFIGS, GPUS, parameters, kv_bytes_per_token

c = CONFIGS["Llama-3-8B"]
W = parameters(c) * 2 / 1e9                       # GB of bf16 weights
KV = kv_bytes_per_token(c) * 8192 / 1e9           # GB of KV cache per sequence at 8192 tokens
print(f"weights {W:.2f} GB, KV per sequence {KV:.2f} GB")
print(f"\n{'GPU':<17}{'max seqs that fit':>18}{'tok/s bound, 1 seq':>20}{'tok/s bound, 8 seqs':>21}")
for name, (mem, bw, *_rest) in GPUS.items():
    usable = (mem - 1.0) / 1.10 - W               # GB left for KV after 10% overhead and a 1 GB reserve (as in gpu_sizing.py)
    fit = int(usable // KV) if usable > 0 else 0
    one = 1 / ((W + KV) / bw) if fit >= 1 else None
    eight = 8 / ((W + 8 * KV) / bw) if fit >= 8 else None
    f = lambda v: f"{v:.0f}" if v else "-"
    print(f"{name:<17}{fit:>18}{f(one):>20}{f(eight):>21}")
```

```text
weights 16.06 GB, KV per sequence 1.07 GB

GPU               max seqs that fit  tok/s bound, 1 seq  tok/s bound, 8 seqs
RTX 4090                          4                  59                    -
RTX 5090                         11                 105                  582
RTX PRO 6000 WS                  65                 105                  582
L40S                             24                  50                  280
A100 80GB PCIe                   51                 113                  628
H100 NVL                         63                 228                 1266
H100 SXM                         51                 196                 1087
H200 SXM                        103                 280                 1558
THIS laptop GPU                   0                   -                    -
```

**Reading it.** The weights are 16.06 GB and each 8,192-token sequence adds 1.07 GB of cache. The RTX 4090 (24 GB) fits only 4 such sequences once the 10 percent overhead and the 1 GB reserve are taken, so 8 concurrent users are not possible on it at this context length, while the RTX 5090 fits 11 and the RTX PRO 6000 fits 65. Among the cards that fit 8 sequences, the memory bound for 8 sequences runs from 280 tokens per second on the L40S (864 GB/s) to 1,558 on the H200 (4,800 GB/s), a factor of 5.6 that follows the bandwidth ratio of 5.6 almost exactly: the decode rate is a bandwidth number. The laptop GPU in this machine fits none: its 6 GB cannot hold the 16 GB of weights.

**What to conclude, and what not to.** For this workload the first question is Gate 1 (can 8 contexts live in the memory), and the bandwidth gate then orders the survivors. Nothing here says which card is cheapest per token: that needs a price and a utilisation (lesson 13). Nothing here says the 4090 is "bad": it passes for 4 users at this context length, or for 8 with a shorter context or a quantised cache.

---

## 3. Runnable Python Example

Two standard-library programs. The first holds the specification table and the six gates as code. The second computes the bandwidth cost of tensor parallelism on each link.

### Program A: the six gates as code (`gpu_sizing.py`)

The model sizes come from the `config.json` fields of the public Llama 3 8B and 70B checkpoints (`hidden_size`, `num_hidden_layers`, `num_attention_heads`, `num_key_value_heads`, `intermediate_size`, `vocab_size`). The GPU rows are the values printed on the pages read on 2026-12-24: bandwidth for the 4090 and the 5090 comes from Table 1 of the RTX Blackwell whitepaper (1,008 and 1,792 GB/s), the others from the product pages and datasheets. A `None` in the NVLink column means "not listed on the page I read" and `0` means "the page says No".

```python
# gpu_sizing.py - gates 1 (capacity), 2 (bandwidth), 4 (interconnect), 5 (ECC) and 6 (terms) as code.
# Spec numbers are copied from the vendor pages read on 2026-12-24 (URLs in the lesson); None = not on the page I read.
import math

# --- model sizes from config.json fields (Llama 3: NousResearch copies of the public configs) ---------------------
CONFIGS = {
    "Llama-3-8B":  dict(hidden=4096, layers=32, heads=32, kv_heads=8, inter=14336, vocab=128256),
    "Llama-3-70B": dict(hidden=8192, layers=80, heads=64, kv_heads=8, inter=28672, vocab=128256),
}

def parameters(c):
    head_dim = c["hidden"] // c["heads"]
    attn = c["hidden"] * (c["heads"] * head_dim) * 2 + c["hidden"] * (c["kv_heads"] * head_dim) * 2   # q,o + k,v
    mlp = 3 * c["hidden"] * c["inter"]                                                                # gate, up, down
    norms = 2 * c["hidden"]
    return c["layers"] * (attn + mlp + norms) + 2 * c["vocab"] * c["hidden"] + c["hidden"]            # untied embed + head

def kv_bytes_per_token(c, bytes_per=2):
    return 2 * c["layers"] * c["kv_heads"] * (c["hidden"] // c["heads"]) * bytes_per

# --- GPUs: (memory GB, bandwidth GB/s, board power W, NVLink GB/s: 0 = page says No, None = not listed, ECC, driver terms)
# ECC: "yes" (memory listed with ECC), "on-die" (GDDR7 built-in ECC only), "unknown" (not on the page I read), "none".
GPUS = {
    "RTX 4090":         (24,   1008, 450,  0,    "unknown", "geforce"),
    "RTX 5090":         (32,   1792, 575,  0,    "on-die",     "geforce"),
    "RTX PRO 6000 WS":  (96,   1792, 600,  None, "yes",        "other"),
    "L40S":             (48,    864, 350,  0,    "yes",        "other"),
    "A100 80GB PCIe":   (80,   1935, 300,  600,  "unknown", "other"),
    "H100 NVL":         (94,   3900, 400,  600,  "unknown", "other"),
    "H100 SXM":         (80,   3350, 700,  900,  "unknown", "other"),
    "H200 SXM":         (141,  4800, 700,  900,  "unknown", "other"),
    "THIS laptop GPU":  (6,     288,  75,  0,    "none",       "other"),
}

def check(gpu, weights_gb, kv_gb, datacenter, need_ecc, tp=True, max_gpus=8, overhead=0.10, reserve=1.0):
    mem, bw, watts, nvl, ecc, terms = GPUS[gpu]
    need = (weights_gb + kv_gb) * (1 + overhead)
    n = math.ceil(need / (mem - reserve))
    why, todo = [], []                        # hard failures, and things the pages I read do not settle
    if n > max_gpus: why.append(f"needs {n} cards")
    if datacenter and terms == "geforce": why.append("GeForce driver terms 2.8")
    if datacenter and terms == "other": todo.append("driver terms not read")
    if need_ecc and ecc == "none": why.append("no ECC")
    if need_ecc and ecc in ("unknown", "on-die"): todo.append(f"ECC {ecc}")
    if n > 1 and tp and nvl == 0: why.append("no NVLink for TP")
    if n > 1 and tp and nvl is None: todo.append("NVLink not listed")
    ceiling = bw / weights_gb if n == 1 else None
    return need, n, why, todo, ceiling

if __name__ == "__main__":
    for name, c in CONFIGS.items():
        p = parameters(c)
        print(f"{name}: {p / 1e9:.2f}B parameters, KV cache {kv_bytes_per_token(c) / 1024:.0f} KiB per token (bf16)")
    cases = [("Llama-3-8B", 2.0, 8192, False, False), ("Llama-3-70B", 2.0, 8192, True, True), ("Llama-3-70B", 0.5, 8192, True, False)]
    for model, bytes_pp, ctx, dc, ecc in cases:
        c = CONFIGS[model]
        w = parameters(c) * bytes_pp / 1e9
        kv = kv_bytes_per_token(c) * ctx / 1e9
        print(f"\n{model} at {bytes_pp} bytes per weight: weights {w:.1f} GB, KV for one {ctx}-token sequence {kv:.2f} GB; "
              f"datacenter use={dc}, ECC required={ecc}")
        print(f"  {'GPU':<17}{'need GB':>8}{'cards':>6}{'ceiling tok/s':>15}  verdict")
        for g in GPUS:
            need, n, why, todo, ceil = check(g, w, kv, dc, ecc)
            verdict = "FAIL: " + "; ".join(why) if why else ("CHECK: " + "; ".join(todo) if todo else "pass")
            print(f"  {g:<17}{need:>8.1f}{n:>6}{(f'{ceil:.0f}' if ceil else '-'):>15}  {verdict}")
```

```text
Llama-3-8B: 8.03B parameters, KV cache 128 KiB per token (bf16)
Llama-3-70B: 70.55B parameters, KV cache 320 KiB per token (bf16)

Llama-3-8B at 2.0 bytes per weight: weights 16.1 GB, KV for one 8192-token sequence 1.07 GB; datacenter use=False, ECC required=False
  GPU               need GB cards  ceiling tok/s  verdict
  RTX 4090             18.8     1             63  pass
  RTX 5090             18.8     1            112  pass
  RTX PRO 6000 WS      18.8     1            112  pass
  L40S                 18.8     1             54  pass
  A100 80GB PCIe       18.8     1            120  pass
  H100 NVL             18.8     1            243  pass
  H100 SXM             18.8     1            209  pass
  H200 SXM             18.8     1            299  pass
  THIS laptop GPU      18.8     4              -  FAIL: no NVLink for TP

Llama-3-70B at 2.0 bytes per weight: weights 141.1 GB, KV for one 8192-token sequence 2.68 GB; datacenter use=True, ECC required=True
  GPU               need GB cards  ceiling tok/s  verdict
  RTX 4090            158.2     7              -  FAIL: GeForce driver terms 2.8; no NVLink for TP
  RTX 5090            158.2     6              -  FAIL: GeForce driver terms 2.8; no NVLink for TP
  RTX PRO 6000 WS     158.2     2              -  CHECK: driver terms not read; NVLink not listed
  L40S                158.2     4              -  FAIL: no NVLink for TP
  A100 80GB PCIe      158.2     3              -  CHECK: driver terms not read; ECC unknown
  H100 NVL            158.2     2              -  CHECK: driver terms not read; ECC unknown
  H100 SXM            158.2     3              -  CHECK: driver terms not read; ECC unknown
  H200 SXM            158.2     2              -  CHECK: driver terms not read; ECC unknown
  THIS laptop GPU     158.2    32              -  FAIL: needs 32 cards; no ECC; no NVLink for TP

Llama-3-70B at 0.5 bytes per weight: weights 35.3 GB, KV for one 8192-token sequence 2.68 GB; datacenter use=True, ECC required=False
  GPU               need GB cards  ceiling tok/s  verdict
  RTX 4090             41.8     2              -  FAIL: GeForce driver terms 2.8; no NVLink for TP
  RTX 5090             41.8     2              -  FAIL: GeForce driver terms 2.8; no NVLink for TP
  RTX PRO 6000 WS      41.8     1             51  CHECK: driver terms not read
  L40S                 41.8     1             24  CHECK: driver terms not read
  A100 80GB PCIe       41.8     1             55  CHECK: driver terms not read
  H100 NVL             41.8     1            111  CHECK: driver terms not read
  H100 SXM             41.8     1             95  CHECK: driver terms not read
  H200 SXM             41.8     1            136  CHECK: driver terms not read
  THIS laptop GPU      41.8     9              -  FAIL: needs 9 cards; no NVLink for TP
```

**What the output shows.** The parameter counts computed from the config are 8.03 billion and 70.55 billion, and the KV cache costs 128 KiB and 320 KiB per token (`2 x layers x kv_heads x head_dim x 2 bytes`: the 70B model has 80 layers and 8 KV heads of 128 dimensions). For the 70B model in bf16, 158 GB are needed with one 8,192-token sequence, so no single card passes; every candidate needs 2 to 7 cards (the laptop part would need 32). With tensor parallelism the RTX 4090, RTX 5090 and L40S fail on NVLink ("the page says No") and the two GeForce cards fail again on the driver terms if you plan a datacenter deployment. The datacenter cards do not pass either: they come out as `CHECK`, because the pages I read do not list ECC for them and I did not read their driver agreements. The quantised row (0.5 bytes per weight, an idealised 4-bit figure that ignores the scales and zero points a real format stores) fits one RTX PRO 6000, L40S, A100, H100 or H200, with decode ceilings from 24 to 136 tokens per second for this single sequence. The verdict vocabulary is the point: a gate that fails on a fact is a FAIL with a reason, and a gate that the pages do not settle is a CHECK, not a pass.

### Program B: what tensor parallelism asks of the link (`link_cost.py`)

Megatron-style tensor parallelism does two all-reduces per layer in the forward pass (lesson 10). For the 70B shape that is 160 all-reduces per forward pass over messages of `tokens x 8192 x 2` bytes. A ring all-reduce moves about `2(N-1)/N` times the message through each GPU's link. The code computes only this bandwidth term, and the result is a lower bound on the communication time because the latency of every collective is not modelled. Assumption, labelled: the vendor figures are quoted as bidirectional totals, so one direction is taken as half of the printed number.

```python
# link_cost.py - the bandwidth term of tensor-parallel all-reduces against the time to stream the weights.
# Model: Llama-3-70B shape (80 layers, hidden 8192), bf16 activations, tensor parallel over N GPUs.
# Megatron-style tensor parallelism does 2 all-reduces per layer in the forward pass. A ring all-reduce
# moves 2*(N-1)/N of the message through each GPU's link.
# ASSUMPTION (labelled): the vendor numbers below are quoted as bidirectional totals, so one direction is half of them.
LAYERS, HIDDEN, BYTES = 80, 8192, 2
WEIGHT_BYTES = 141.1e9                                   # 70.55B parameters in bf16 (gpu_sizing.py)
LINKS = {                                                # GB/s as printed on the vendor page, read 2026-12-24
    "PCIe Gen4 x16 (L40S page: 64 GB/s)": 64,
    "PCIe Gen5 x16 (H100 page: 128 GB/s)": 128,
    "NVLink bridge (A100 page: 600 GB/s)": 600,
    "NVLink 4 (H100 SXM page: 900 GB/s)": 900,
}
MEM_BW = {"L40S": 864e9, "H100 SXM": 3350e9}             # GB/s from the same pages

def comm_seconds(tokens, n, link_gbs):
    message = tokens * HIDDEN * BYTES                    # one all-reduce of the layer output
    moved = message * 2 * (n - 1) / n                    # per GPU, ring
    per_direction = link_gbs * 1e9 / 2
    return 2 * LAYERS * moved / per_direction

print(f"bytes in one all-reduce: 1 token = {HIDDEN * BYTES / 1024:.0f} KiB, 4096 tokens = {4096 * HIDDEN * BYTES / 2**20:.0f} MiB")
for n in (2, 8):
    print(f"\nTP over {n} GPUs, 160 all-reduces per forward pass; bandwidth term only (link latency is NOT modelled)")
    print(f"  {'link':<38}{'1 token':>11}{'32 tokens':>11}{'4096 tokens':>13}")
    for name, gbs in LINKS.items():
        t = [comm_seconds(k, n, gbs) * 1e3 for k in (1, 32, 4096)]
        print(f"  {name:<38}{t[0]:>9.3f}ms{t[1]:>9.3f}ms{t[2]:>11.1f}ms")
    for gpu, bw in MEM_BW.items():
        print(f"  streaming 1/{n} of the weights at {gpu}'s memory bandwidth: {WEIGHT_BYTES / n / bw * 1e3:.1f} ms per decode step")
```

```text
bytes in one all-reduce: 1 token = 16 KiB, 4096 tokens = 64 MiB

TP over 2 GPUs, 160 all-reduces per forward pass; bandwidth term only (link latency is NOT modelled)
  link                                      1 token  32 tokens  4096 tokens
  PCIe Gen4 x16 (L40S page: 64 GB/s)        0.082ms    2.621ms      335.5ms
  PCIe Gen5 x16 (H100 page: 128 GB/s)       0.041ms    1.311ms      167.8ms
  NVLink bridge (A100 page: 600 GB/s)       0.009ms    0.280ms       35.8ms
  NVLink 4 (H100 SXM page: 900 GB/s)        0.006ms    0.186ms       23.9ms
  streaming 1/2 of the weights at L40S's memory bandwidth: 81.7 ms per decode step
  streaming 1/2 of the weights at H100 SXM's memory bandwidth: 21.1 ms per decode step

TP over 8 GPUs, 160 all-reduces per forward pass; bandwidth term only (link latency is NOT modelled)
  link                                      1 token  32 tokens  4096 tokens
  PCIe Gen4 x16 (L40S page: 64 GB/s)        0.143ms    4.588ms      587.2ms
  PCIe Gen5 x16 (H100 page: 128 GB/s)       0.072ms    2.294ms      293.6ms
  NVLink bridge (A100 page: 600 GB/s)       0.015ms    0.489ms       62.6ms
  NVLink 4 (H100 SXM page: 900 GB/s)        0.010ms    0.326ms       41.8ms
  streaming 1/8 of the weights at L40S's memory bandwidth: 20.4 ms per decode step
  streaming 1/8 of the weights at H100 SXM's memory bandwidth: 5.3 ms per decode step
```

**What the output shows.** At one token per step the messages are 16 KiB and the bandwidth term is a fraction of a millisecond on any link; at 4,096 tokens (a prompt being processed) they are 64 MiB and the same 160 collectives take 335 ms over PCIe Gen4 with 2 GPUs and 24 ms over NVLink 4: a ratio of 14. For 8 GPUs and 4,096 tokens PCIe Gen4 costs 587 ms of pure transfer, against 42 ms for NVLink 4. Compare those with the time to stream the weights at decode (21 ms per step on 2 GPUs at 3,350 GB/s): in prefill the link term on PCIe is several times to more than ten times the memory term (335 ms against 21 ms on the H100 numbers, 335 ms against 82 ms on the L40S numbers), while at decode with one token it is negligible in bandwidth but not in latency, which this program does not model and which I did not measure. So the lesson of Gate 4 is not "PCIe is always too slow" but "ask which phase you are in, with how many tokens, and measure the latency on your own topology".

---

## 4. Practical CLI Workflows

### Workflow 1: read the card you actually have

`nvidia-smi` can print the fields that matter for the gates. This is the real output on the machine used for this lesson (an Intel Core Ultra 7 255H laptop with 31.5 GB of RAM, running Windows):

```text
name, driver_version, memory.total [MiB], pcie.link.gen.max, pcie.link.width.max, power.max_limit [W], clocks.max.sm [MHz], clocks.max.memory [MHz], ecc.mode.current, compute_cap
NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU, 621.47, 6113 MiB, 5, 16, 50.00 W, 3090 MHz, 12001 MHz, [N/A], 12.0
```

Read it against the gates. Capacity: 6,113 MiB, which is the laptop card's 6 GB (the NVIDIA laptop comparison page lists "6GB" of GDDR7 on a 96-bit interface with 288 GB/s for the RTX PRO 500 Blackwell Generation row). Power: a `power.max_limit` of 50 W, inside the 35 to 75 W TGP range the page gives. ECC: `[N/A]`, and the comparison page has no ECC marker on that row. Precision: the name says Blackwell and the page lists 5th-generation Tensor Cores; compute capability 12.0 is simply what CUDA reports for it. Interconnect: there is one GPU, so `nvidia-smi topo -m` shows a single `X` and nothing to learn; on a multi-GPU server that matrix is the first thing to read, because it says which pairs are joined by NVLink and which only by PCIe.

### Workflow 2: read the model, not the brochure

The same arithmetic can be done straight from a model's `config.json`. The 8B and 70B shapes used above, as printed by the files:

```text
{'hidden_size': 4096, 'num_hidden_layers': 32, 'num_attention_heads': 32, 'num_key_value_heads': 8, 'intermediate_size': 14336, 'vocab_size': 128256, 'torch_dtype': 'bfloat16'}
```

The 70B file (the `NousResearch/Meta-Llama-3-70B` copy of the public config, read on 2026-12-24) gives `hidden_size` 8192, `num_hidden_layers` 80, `num_attention_heads` 64, `num_key_value_heads` 8, `intermediate_size` 28672 and `vocab_size` 128256. A quick check of your own numbers: the 8B config has 8 KV heads of 128 dimensions in 32 layers, so `2 x 32 x 8 x 128 x 2 = 131,072` bytes per token, the 128 KiB of Program A.

### Workflow 3: measure what the datasheet cannot tell you

A datasheet bandwidth is a peak. This program, written for this lesson, measures three things on whatever GPU PyTorch finds: a device-to-device copy (bytes read plus bytes written, divided by time), a host-to-device copy from pinned memory, and a bf16 matrix multiplication. It needs a CUDA build of PyTorch, so it is a plain block with no Run button. The numbers below are **this machine, the RTX PRO 500 laptop GPU, one run on 2026-12-24 with the card otherwise idle** (PyTorch 2.14.1 with CUDA 13.0 in a scratch virtual environment). They are not typical of any other card.

```python
# bench_gpu.py - three short measurements on whatever GPU torch finds (needs a CUDA build of PyTorch).
import statistics, subprocess, torch

assert torch.cuda.is_available(), "no CUDA device"
dev = torch.device("cuda")
props = torch.cuda.get_device_properties(0)
print(f"torch {torch.__version__}, CUDA {torch.version.cuda}: {props.name}, {props.total_memory / 2**20:.0f} MiB, "
      f"compute capability {props.major}.{props.minor}, {props.multi_processor_count} SMs")


def timed(fn, iters=20, warmup=3):
    for _ in range(warmup):
        fn()
    times = []
    for _ in range(iters):
        a, b = torch.cuda.Event(enable_timing=True), torch.cuda.Event(enable_timing=True)
        a.record(); fn(); b.record(); torch.cuda.synchronize()
        times.append(a.elapsed_time(b) / 1e3)             # seconds
    return statistics.median(times), min(times)


MiB = 2**20
x = torch.empty(256 * MiB // 4, dtype=torch.float32, device=dev)
y = torch.empty_like(x)
x.normal_()
med, best = timed(lambda: y.copy_(x))
print(f"device copy of 256 MiB: median {2 * 256 * MiB / med / 1e9:6.1f} GB/s, best {2 * 256 * MiB / best / 1e9:6.1f} GB/s  (bytes read + bytes written)")

host = torch.empty(256 * MiB // 4, dtype=torch.float32).pin_memory()
med, best = timed(lambda: x.copy_(host, non_blocking=True))
print(f"host to device, pinned 256 MiB: median {256 * MiB / med / 1e9:6.1f} GB/s, best {256 * MiB / best / 1e9:6.1f} GB/s")
# what link does the driver report while a transfer is running?
for _ in range(100):
    x.copy_(host, non_blocking=True)
link = subprocess.run(["nvidia-smi", "--query-gpu=pcie.link.gen.current,pcie.link.width.current", "--format=csv,noheader"],
                      capture_output=True, text=True).stdout.strip()
torch.cuda.synchronize()
print(f"PCIe link (generation, width) reported during the copies: {link}")
del x, y

n = 4096
a = torch.randn(n, n, device=dev, dtype=torch.bfloat16)
b = torch.randn(n, n, device=dev, dtype=torch.bfloat16)
med, best = timed(lambda: a @ b, iters=20)
print(f"bf16 matmul {n}x{n}: median {2 * n**3 / med / 1e12:5.1f} TFLOPS, best {2 * n**3 / best / 1e12:5.1f} TFLOPS")
print(f"peak memory allocated by this script: {torch.cuda.max_memory_allocated() / MiB:.0f} MiB")
```

```text
torch 2.14.1+cu130, CUDA 13.0: NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU, 6086 MiB, compute capability 12.0, 14 SMs
device copy of 256 MiB: median  194.9 GB/s, best  196.7 GB/s  (bytes read + bytes written)
host to device, pinned 256 MiB: median   10.3 GB/s, best   10.7 GB/s
PCIe link (generation, width) reported during the copies: 5, 8
bf16 matmul 4096x4096: median  22.5 TFLOPS, best  23.9 TFLOPS
peak memory allocated by this script: 512 MiB
```

The device copy reached about 195 GB/s of the 288 GB/s the comparison page lists: roughly two thirds (68 percent). Three runs on the same afternoon gave medians of 196, 192 and 195 GB/s for the copy, 11.4, 11.0 and 10.3 GB/s host to device, and 20.2, 20.0 and 22.5 TFLOPS, so quote these as "about" numbers; the output above is the third run. That is a normal-looking fraction for a simple copy kernel, but I did not run a second tool to show what the best achievable fraction is on this part, so read it as "a simple copy reaches 68 percent of the printed peak here". The host-to-device copy reached about 10 GB/s, and the driver reported a PCIe link of generation 5 with width 8 during the copies. The page lists PCIe 5 for the part; I did not look up the theoretical rate of a Gen5 x8 link or investigate why the copy is at about 10 GB/s, so I draw no conclusion about the cause, only that a weights load over PCIe on this machine runs at about 10 GB/s, which for 16 GB of weights is about 1.6 s of transfer. The bf16 matrix multiplication reached about 22 TFLOPS median. The comparison page I read does not give a TFLOPS figure for this part, so there is no printed number to compare it with.

---

## Going deeper

**Sparsity footnotes.** The H100 page marks its Tensor Core rows with an asterisk that reads "With sparsity", and the printed 1,979 TFLOPS for BF16 on the H100 SXM is that sparse figure. The L40S page prints each Tensor row as two numbers (for BF16 "362.05 | 733*", where the starred one assumes sparsity). A dense model never sees the larger number. When you compute a compute-bound ceiling from a datasheet, take the dense value and say so. I did not use any TFLOPS figure in the programs above for that reason: decode at small batch is a bandwidth problem, and the gates 2 and 4 are where the numbers decide.

**Bandwidth to capacity.** Dividing bandwidth by memory gives the time to read the whole memory once: 24 GB at 1,008 GB/s is 23.8 ms for the 4090, and 141 GB at 4,800 GB/s is 29.4 ms for the H200. Cards in the same price class differ more in this ratio than in the TFLOPS column, and it is the ratio that decides how much of the memory you can afford to fill with weights and caches if you want to decode fast.

**Same memory, different jobs.** The RTX PRO 6000 (96 GB, 1,792 GB/s, 600 W) and the H100 NVL (94 GB, 3,900 GB/s, 350 to 400 W) hold almost the same amount of memory, so Gate 1 cannot tell them apart. Gate 2 can: for the same 70.6 GB of 8-bit weights the ceilings are 25 and 55 tokens per second, a factor of 2.2 that is exactly the bandwidth ratio. Gate 4 separates them again: the H100 page lists NVLink at 600 GB/s for the NVL, and the RTX PRO 6000 datasheet lists only PCIe 5.0 x16. Which gate matters depends on whether you will ever split a model across two of them.

**NVLink variants and bridges.** The A100 PCIe card uses "NVLink Bridge for 2 GPUs: 600 GB/s", and the SXM version sits on an HGX board. The H200 NVL page describes a "2- or 4-way NVIDIA NVLink bridge: 900GB/s per GPU" and carries the footnote "Preliminary specifications. May be subject to change". The word "per GPU" matters: when you add links you add capacity per card, and the page for each product says which topologies exist.

**Pricing is a separate gate.** The next lesson prices these same cards. A cheap card that fails Gate 1 for your context length costs more than an expensive one that passes, because you need more of them or you do not ship. Keep the order: eliminate, then price.

---

## Hands-on lab: sizing your own workload and your own card

**Goal.** Run the qualifier on a workload of your choosing, see which gates reject which cards, measure the capacity and bandwidth of the card you have, and compare with its datasheet.

**Setup.** Save Program A as `gpu_sizing.py` and Program B as `link_cost.py`. Steps 1 and 2 are standard library only. Step 3 needs PyTorch with CUDA and a GPU. Outputs below come from this machine.

### Step 1: change the workload and read the verdicts

Keep `gpu_sizing.py` next to this file and run it. It asks the same questions for the 70B model with 1 byte per weight (an idealised 8-bit format), no datacenter deployment and no ECC requirement, and compare the result with the bf16 table of Program A.

```python
from gpu_sizing import CONFIGS, GPUS, parameters, kv_bytes_per_token, check

c = CONFIGS["Llama-3-70B"]
w = parameters(c) * 1.0 / 1e9                  # 1 byte per weight: an idealised 8-bit format
kv = kv_bytes_per_token(c) * 8192 / 1e9
print(f"weights {w:.1f} GB, KV for one 8192-token sequence {kv:.2f} GB")
for name in GPUS:
    need, n, why, todo, ceil = check(name, w, kv, datacenter=False, need_ecc=False)
    verdict = "FAIL: " + "; ".join(why) if why else ("CHECK: " + "; ".join(todo) if todo else "pass")
    print(f"{name:<17}need {need:>6.1f} GB  cards {n:>2}  ceiling {(f'{ceil:.0f} tok/s' if ceil else '-'):>9}  {verdict}")
```

```text
weights 70.6 GB, KV for one 8192-token sequence 2.68 GB
RTX 4090         need   80.6 GB  cards  4  ceiling         -  FAIL: no NVLink for TP
RTX 5090         need   80.6 GB  cards  3  ceiling         -  FAIL: no NVLink for TP
RTX PRO 6000 WS  need   80.6 GB  cards  1  ceiling  25 tok/s  pass
L40S             need   80.6 GB  cards  2  ceiling         -  FAIL: no NVLink for TP
A100 80GB PCIe   need   80.6 GB  cards  2  ceiling         -  pass
H100 NVL         need   80.6 GB  cards  1  ceiling  55 tok/s  pass
H100 SXM         need   80.6 GB  cards  2  ceiling         -  pass
H200 SXM         need   80.6 GB  cards  1  ceiling  68 tok/s  pass
THIS laptop GPU  need   80.6 GB  cards 17  ceiling         -  FAIL: needs 17 cards; no NVLink for TP
```

The weights are 70.6 GB and one sequence's cache is 2.68 GB, so the need with the 10 percent overhead is 80.6 GB. That is more than an 80 GB card holds after the 1 GB reserve, so the A100 and the H100 SXM need 2 cards, and they pass because their pages list NVLink at 600 and 900 GB/s. The RTX PRO 6000 (96 GB), the H100 NVL (94 GB) and the H200 (141 GB) hold it on one card, and the single-sequence decode ceiling is the bandwidth divided by 70.6 GB: 25, 55 and 68 tokens per second. The RTX 4090, RTX 5090 and L40S need 4, 3 and 2 cards and fail on NVLink, where their pages say "No". In bf16 no card held the 70B model on one; halving the bytes per weight put three cards on one-card service, which is the whole case for lesson 06.

### Change one thing and predict

Take the first table (the 8B model in bf16) and the RTX 4090 row, whose ceiling is 63 tokens per second. If you serve the same model in an idealised 8-bit format (1 byte per weight), what does the ceiling become, and what changes about how many 8,192-token sequences fit?

<details>
<summary>Answer</summary>

The weights drop from 16.06 GB to 8.03 GB, so the ceiling `1008 / 8.03` rises to about 126 tokens per second, twice as fast, because half as many bytes are streamed. The room for caches grows by 8 GB: `(24 - 1) / 1.10 - 8.03 = 12.9 GB`, which holds 12 sequences of 1.07 GB instead of 4. Quantisation buys both capacity and decode speed, and the price is accuracy and the work of converting, which this program does not model.

</details>

### Step 2: price the link for your own parallel layout

In `link_cost.py` change `LINKS` to add a link you actually have (for example PCIe Gen4 x16 at the number your server's manual gives) and `LAYERS`, `HIDDEN` to your model. Read the 4,096-token column and the decode memory term together. If the link term at your prompt length exceeds the weight-streaming time, the layout is link-bound during prefill, and the fix is a faster link, pipeline instead of tensor parallelism, or replicas of a smaller model.

### Step 3: measure your card

Run `bench_gpu.py` on your GPU. This machine gave 195 GB/s against 288 GB/s printed (68 percent), 10 GB/s host to device and 22 TFLOPS in bf16 matrix multiplication. Divide your measured device-copy bandwidth by the datasheet value and write the fraction down: it is the number you multiply every ceiling in this lesson by to get a more honest one for your card.

### Stretch

Add a column to Program A for price per GB of memory and per GB/s of bandwidth using prices you read yourself today, and decide which gate each card is cheapest at. No solution is given, because the prices change and the answer depends on the day you read them.

### What you should have noticed

Capacity decides what runs, bandwidth decides how fast a single decode runs, the link decides whether splitting a model across cards pays, and the licence decides where a card may be used. The reasons a card fails are different for each candidate, which is why one table with one column never chooses a GPU. And a spec is a ceiling: the copy kernel on this laptop reached about two thirds of the printed bandwidth.

---

## Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: The datasheet says 96 GB and the model weights are 70 GB, but it runs out of memory</b></summary>

**Situation.** A 70 GB weight file loads on a 96 GB card and the first long request fails with an out-of-memory error.

**Question.** What did the sizing leave out, and how do you check it?

**Answer.** The KV cache (320 KiB per token for the Llama 3 70B shape, so 2.68 GB per 8,192-token sequence and 10.7 GB for four of them), activations and buffers, the CUDA context, and fragmentation. Compute `weights + n x KV` for your concurrent sequences, add a margin, compare with the `memory.total` that `nvidia-smi` reports (not the marketing number), and watch `memory.used` while a long request runs.

</details>

<details>
<summary><b>Checkpoint 2: Four consumer cards "add up" to enough memory, but tensor-parallel prefill is slow</b></summary>

**Situation.** Four 32 GB cards hold a model that needs 100 GB. Decode feels acceptable, long prompts do not.

**Question.** What does Program B suggest, and what do you measure before changing hardware?

**Answer.** The RTX 5090 product page lists NVLink as "No", so the collectives go over PCIe. Program B shows the bandwidth term scales with the number of tokens in the message: 16 KiB at one token and 64 MiB at 4,096. That fits "decode fine, prefill slow". Measure with `nvidia-smi topo -m` (how the cards are connected), a collective benchmark on your own machine, and the time per forward pass at two prompt lengths. If the link term dominates, try pipeline parallelism or a smaller model per card before buying a new topology.

</details>

<details>
<summary><b>Checkpoint 3: A procurement list contains a GeForce card for a customer-facing service</b></summary>

**Situation.** Someone proposes eight GeForce cards in a rented rack to serve paying customers.

**Question.** Which gate do you check, and what do you not conclude?

**Answer.** Gate 6. Read the driver agreement that ships with the image you will deploy: the version on the page I read (v. February 25, 2025) says GeForce software is "not licensed for datacenter deployment" and, in clause 2.7, that you may not "provide commercial hosting services with the SOFTWARE", and it does not define the term. Do not conclude from the card working that the use is allowed, and do not conclude from the clause alone that your setup counts as a datacenter: ask the person who can interpret the contract, and record the agreement version you relied on.

</details>

---

## Key takeaways

- **What decides whether a model runs on a card?** Capacity first: weights plus KV cache plus overhead must fit, and for the 70B Llama 3 shape that is 141 GB of bf16 weights plus 2.68 GB of cache per 8,192-token sequence, which no single card in the table holds.
- **What bounds single-sequence decode speed?** Bandwidth divided by weight bytes: 1,008 GB/s over 16.06 GB gives about 63 tokens per second for the 4090, and the same 8B model on a 4,800 GB/s H200 gives 299.
- **Does more memory mean faster?** No: the RTX 5090 (32 GB) and the RTX PRO 6000 (96 GB) both print 1,792 GB/s, so their 8B bf16 decode ceilings are the same 112 tokens per second.
- **Why does the link matter?** Tensor parallelism sends 160 collectives per forward pass for a 70B shape, and at 4,096 tokens that is 335 ms of pure transfer over PCIe Gen4 with 2 GPUs against 24 ms over NVLink 4 (bandwidth term only, assuming half the printed bidirectional number per direction).
- **What does a datasheet number actually promise?** A peak: this laptop's copy kernel reached 195 GB/s of a printed 288 GB/s, about 68 percent.
- **What is the difference between FAIL and CHECK?** FAIL is a fact the pages state, such as "NVLink: No" on the L40S page, and CHECK is something the pages I read do not settle, such as ECC on the H100 or the driver terms of a non-GeForce card.
- **What does the GeForce driver licence say?** In the version dated February 25, 2025, it is "not licensed for datacenter deployment" and does not define the term, so the question is legal, not technical.
- **When do you look at price?** After the gates: a card that fails Gate 1 for your context length costs more than one that passes.

## Glossary: terms in one line

- **VRAM**: the memory attached to the GPU, which must hold the weights, the KV cache and the runtime's working memory.
- **memory bandwidth**: the rate at which the GPU can read its own memory, in GB/s; it sets the decode ceiling `B / W`.
- **NVLink**: NVIDIA's card-to-card link, listed on data-center pages at 600 to 900 GB/s; absent on the cards whose pages say "No".
- **PCIe**: the slot link between the CPU and a card, 64 GB/s for Gen4 x16 and 128 GB/s for Gen5 x16 as the vendor pages print them (bidirectional).
- **TGP / board power**: the power the card is specified to draw: 450 W for the 4090, 575 W for the 5090 and 600 W for the RTX PRO 6000.
- **ECC**: error-correcting memory; listed with the memory on the L40S and RTX PRO 6000 pages, built into the die for GDDR7 GeForce cards.
- **SXM**: a module form factor that mounts on a server baseboard, not a desktop slot.
- **sparsity (2:4)**: a hardware feature that doubles a printed Tensor Core figure for models pruned to a pattern; the dense figure is the one a normal model sees.

---

## Further Reading & Sources

All of these were opened on 2026-12-24 while writing the lesson.

- [NVIDIA H100](https://www.nvidia.com/en-us/data-center/h100/) - SXM and NVL memory, bandwidth, Tensor Core rows (marked "With sparsity"), NVLink and PCIe figures, TDP.
- [NVIDIA H200](https://www.nvidia.com/en-us/data-center/h200/) - 141 GB, 4.8 TB/s, NVLink 900 GB/s, "Preliminary specifications" footnote.
- [NVIDIA L40S](https://www.nvidia.com/en-us/data-center/l40s/) - 48 GB GDDR6 with ECC, 864 GB/s, "NVLink Support: No", PCIe Gen4 x16 64 GB/s bidirectional, passive cooling, 350 W.
- [NVIDIA A100](https://www.nvidia.com/en-us/data-center/a100/) - 80 GB HBM2e, 1,935 and 2,039 GB/s, 300 and 400 W, NVLink 600 GB/s, no FP8 row.
- [GeForce RTX 5090](https://www.nvidia.com/en-us/geforce/graphics-cards/50-series/rtx-5090/) and [GeForce RTX 4090](https://www.nvidia.com/en-us/geforce/graphics-cards/40-series/rtx-4090/) - memory size, interface width, total graphics power, required system power, NVLink "No".
- [NVIDIA RTX Blackwell GPU Architecture whitepaper (v1.1)](https://images.nvidia.com/aem-dam/Solutions/geforce/blackwell/nvidia-rtx-blackwell-gpu-architecture.pdf) - Table 1 memory bandwidths (1,008 and 1,792 GB/s) and the GDDR7 ECC paragraph.
- [NVIDIA RTX PRO 6000 Blackwell Workstation Edition datasheet](https://www.nvidia.com/content/dam/en-zz/Solutions/data-center/rtx-pro-6000-blackwell-workstation-edition/workstation-blackwell-rtx-pro-6000-workstation-edition-nvidia-us-3519208-web.pdf) - 96 GB GDDR7 with ECC, 1,792 GB/s, 600 W, PCIe 5.0 x16.
- [NVIDIA RTX PRO laptop GPU comparison](https://www.nvidia.com/en-gb/products/workstations/professional-laptops/compare/) - the RTX PRO 500 Blackwell row: 6 GB GDDR7, 96-bit, 288, 35-75 W.
- [NVIDIA Driver License Agreement (GeForce)](https://www.nvidia.com/en-us/drivers/geforce-license/) - clauses 2.7 and 2.8, version dated February 25, 2025.
- [NousResearch/Meta-Llama-3-70B config.json](https://huggingface.co/NousResearch/Meta-Llama-3-70B/raw/main/config.json) - the 70B shape used in the programs; the 8B config was read from the local Hugging Face cache.

## Next

Continue to **[13-cloud-gpu-economics](../13-cloud-gpu-economics/README.md)** to price the cards that pass the gates.
