# Capstone Project: Size, Choose and Cost an LLM Deployment

> **Difficulty**: Advanced | **Estimated Time**: 3h | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of the Capstone:**
> A sizing report is only as good as the labels on its numbers. Every figure in it is **sourced** (a page you opened, with its URL and date), **measured** (by you, with the setup), **estimated** (with the formula) or **assumed** (with the reason and a range). A number with no label is a defect, and an estimate that disagrees with a measurement is a finding, not an embarrassment.

---

## The question this lesson answers

Given one open-weights model and two jobs for it, what hardware would you recommend, how would you pay for it, and how sure are you? The capstone asks you to do what the rest of this track taught, in one report: compute memory from the model's configuration, choose a number format and a way to split the model, filter hardware through the six gates, price what survives, test the estimate you trust least against something real, and say what would change your mind.

This lesson gives you the method, a reference tool you can run and modify, a reference analysis for a 70-billion-parameter model that you can compare with, and the brief and rubric for your own report. As in the lessons before it, every specification and price below was read from a page opened on **2026-12-24** (the sources are listed at the end and in lessons 12 and 13), and every measurement was taken on one shared laptop (an Intel Core Ultra 7 255H, 32 GiB of RAM, and an RTX PRO 500 Blackwell laptop GPU with 6 GB). The reference solution uses RunPod's published hourly prices and NVIDIA's published specifications. Prices change; your report must carry its own dates.

---

## 1. Capstone Architecture and Workflow

The report is a chain, and each link is a lesson of this track:

```mermaid
flowchart TD
    F["1. Fact sheet from config.json (lessons 05, 12)"] --> W["2. Two workloads as numbers (serving, adaptation)"]
    W --> M["3. Memory: weights, KV cache, gradients, optimizer state (lessons 04-07)"]
    M --> P["4. Precision and parallelism (lessons 06, 09-11)"]
    P --> H["5. Hardware through the six gates (lesson 12)"]
    H --> C["6. Cost: on-demand, spot, buy, API (lesson 13)"]
```

```mermaid
flowchart TD
    C["6. Cost model and sensitivity"] --> V["7. Validate the estimate you trust least"]
    V --> G{"Estimate and evidence agree?"}
    G -- "yes" --> R["8. Write the report, decision first"]
    G -- "no" --> D["Diagnose the gap and report it as a finding"]
    D --> R
```

Two rules shape everything below. The first is the order of the gates: capacity before bandwidth before interconnect before terms, price last. The second is that a number's label travels with it: when you compute a cost per million tokens from a sourced price, a sourced bandwidth, an assumed efficiency and an estimated weight size, the result inherits four labels, and the weakest one is the one a reader should look at.

### The labels

| Label | What it needs | A valid example | A defect |
| :--- | :--- | :--- | :--- |
| **sourced** | URL and the date you read it | `hidden_size = 8192` from the model's `config.json`; "H100 NVL 94 GB" from NVIDIA's H100 page, 2026-12-24 | "The H100 has about 96 GB" with no source |
| **measured** | The hardware, the software versions and the settings | "A copy kernel reached 195 GB/s on this laptop's GPU, PyTorch 2.14.1, 2026-12-24" | A throughput quoted with no build or load noted |
| **estimated** | The formula and the units (GB or GiB) | `ceiling = 1008e9 / 16.06e9 = 62.8 tok/s` | A theoretical ceiling presented as an SLA |
| **assumed** | The reason and a tested range | "efficiency 0.5, tested from 0.25 to 1.0" | A utilisation baked into code without a name |

### The grading rubric

| Criterion | Needs work | Meets | Strong |
| :--- | :--- | :--- | :--- |
| **Memory arithmetic** | Missing components, mixed units, unshown work | Weights, KV cache, activations, gradients and optimizer state with units for both workloads; the binding component named | Also shows how the answer moves with context, batch and precision, and where it stops fitting |
| **Precision and parallelism** | Asserted, not tied to the memory table | Each choice tied to a number in the table and to a link requirement | Also quantifies the communication, or shows why none is needed |
| **Hardware selection** | One favourite, specifications from memory | Three or more candidates in two classes, dated sources, each rejection tied to a gate | Also applies the terms gate to the stated deployment and includes a non-GPU option |
| **Cost model** | One price, no utilisation | Three ways to pay, stated utilisation, cost per million tokens and per run, break-even computed | A sensitivity analysis names the assumption that flips the winner |
| **Evidence discipline** | Untagged numbers, estimates presented as measurements | Every number labelled and dated, primary sources | One estimate checked against evidence, gap and likely cause reported |
| **Communication** | The decision cannot be found | Decision first, at most four pages, an assumption register | Says what would change the decision and what to measure next |

A report that documents one surprising result (an estimate that missed, or a cheap card ruled out by a gate) is stronger than one in which everything lines up.

---

## 2. Worked Example: A Reference Report for Llama 3 70B

> [!NOTE]
> **A constructed scenario, not a real incident.** The two workloads are invented: serving 8 users at once at an 8,192-token context, and one full fine-tune with Adam. The model shape is the public Llama 3 70B `config.json`; card specifications are NVIDIA's pages and datasheets (read 2026-12-24); prices are the RunPod page's (read 2026-12-24). Throughput is an upper bound derived from memory bandwidth at an assumed efficiency of 0.5: the tool does not model links, so a multi-card layout's real speed is lower than the table says.

**The model.** From the config (hidden size 8,192, 80 layers, 64 attention heads, 8 KV heads, MLP width 28,672, vocabulary 128,256) the tool computes 70.55 billion parameters and a KV cache of 320 KiB per token. That is 141.1 GB of bf16 weights, and 2.68 GB of cache for each 8,192-token sequence.

**Workload A, serving.** Eight sequences of 8,192 tokens need 21.4 GB of cache on top of the weights. For each precision (bf16, an idealised 8-bit with 1 byte per weight, and 4-bit at 4.5 bits per weight, the Q4_0 figure measured in lesson 14) and each card, the tool takes the smallest number of cards that holds the weights and the caches with 10 percent overhead and a 1 GB reserve, drops any layout that fails a gate, and ranks the rest by dollars per million generated tokens.

**Workload B, adaptation.** A full fine-tune with mixed-precision Adam needs 16 bytes per parameter of model state: 1,129 GB for this model. With ZeRO-3 (lesson 11) the state is divided across `N` GPUs, and the tool reserves 20 GB per GPU for activations and buffers (an assumption).

```python
# sizing_report.py - the capstone tool: an evidence-tagged sizing report for one model and two workloads.
# Tags (one per number): sourced = a vendor spec page or price page read 2026-12-24 (prices: RunPod, USD per GPU-hour),
#   estimated = computed here from other numbers, assumed = an assumption you may change, measured = taken on this laptop.
import math

# --- the model: fields of the public Llama 3 70B config.json ------------------------------------------------------------------
CFG = dict(hidden=8192, layers=80, heads=64, kv_heads=8, inter=28672, vocab=128256)
HEAD_DIM = CFG["hidden"] // CFG["heads"]
PARAMS = CFG["layers"] * (2 * CFG["hidden"] ** 2 + 2 * CFG["hidden"] * CFG["kv_heads"] * HEAD_DIM + 3 * CFG["hidden"] * CFG["inter"]
                          + 2 * CFG["hidden"]) + 2 * CFG["vocab"] * CFG["hidden"] + CFG["hidden"]
KV_PER_TOKEN = 2 * CFG["layers"] * CFG["kv_heads"] * HEAD_DIM * 2                                    # bytes, 16-bit cache

# --- hardware: (memory GB, bandwidth GB/s, price $/h: all sourced; NVLink GB/s: 0 = page says No, None = not listed) --------------
GPUS = {
    "RTX 4090":     (24,   1008, 0.89, 0),    "RTX 5090":     (32,   1792, 1.39, 0),
    "RTX PRO 6000": (96,   1792, 2.69, None), "L40S":         (48,    864, 1.09, 0),
    "A100 PCIe":    (80,   1935, 2.09, 600),  "H100 NVL":     (94,   3900, 3.19, 600),
    "H100 SXM":     (80,   3350, 4.39, 900),  "H200":         (141,  4800, 5.29, 900),
}
GEFORCE = {"RTX 4090", "RTX 5090"}                                        # driver licence clause 2.8 (lesson 12)
# --- assumed -------------------------------------------------------------------------------------------------------------
A = dict(datacenter=True, overhead=0.10, reserve_gb=1.0, efficiency=0.5, users=8, context=8192, max_cards=8,
         bytes_per_weight={"bf16": 2.0, "8-bit": 1.0, "4-bit": 4.5 / 8}, train_state_bytes=16, train_reserve_gb=20.0)


def serve(users, context, efficiency):
    """Workload A. Returns (rows sorted by dollars per million tokens, excluded pairs with reasons)."""
    kv_gb = KV_PER_TOKEN * context / 1e9
    rows, excluded = [], {}
    for prec, bpw in A["bytes_per_weight"].items():
        w_gb = PARAMS * bpw / 1e9
        need = (w_gb + users * kv_gb) * (1 + A["overhead"])
        for name, (mem, bw, price, nvl) in GPUS.items():
            cards = math.ceil(need / (mem - A["reserve_gb"]))
            why = []
            if cards > A["max_cards"]: why.append(f"needs {cards} cards")
            if cards > 1 and nvl in (0, None): why.append("no listed NVLink for tensor parallelism")          # lesson 12
            if A["datacenter"] and name in GEFORCE: why.append("GeForce driver terms 2.8")
            if why:
                excluded[(prec, name)] = "; ".join(why)
                continue
            tps = efficiency * users / ((w_gb + users * kv_gb) / (cards * bw))                  # bandwidth bound, links not modelled
            rows.append((price * cards / (tps * 3600) * 1e6, prec, name, cards, need, tps, price * cards))
    return sorted(rows), excluded


if __name__ == "__main__":
    print(f"model: {PARAMS / 1e9:.2f}B parameters [estimated from the config's fields], KV cache {KV_PER_TOKEN / 1024:.0f} KiB per token [estimated]")
    print("assumed:", {k: v for k, v in A.items() if k != "bytes_per_weight"}, A["bytes_per_weight"])
    print(f"\nWORKLOAD A: serve {A['users']} users at {A['context']} tokens each; dollars per million generated tokens")
    rows, excluded = serve(A["users"], A["context"], A["efficiency"])
    print(f"  {'$/Mtok':>7}  {'precision':<10}{'card':<14}{'cards':>5}{'need GB':>9}{'tok/s':>8}{'$/h':>7}   tags")
    for r in rows[:8]:
        print(f"  {r[0]:>7.2f}  {r[1]:<10}{r[2]:<14}{r[3]:>5}{r[4]:>9.1f}{r[5]:>8.0f}{r[6]:>7.2f}   sourced+estimated+assumed")
    print(f"  {len(rows)} (precision, card) pairs pass, {len(excluded)} are excluded; reasons for the 4-bit column:")
    for (prec, name), why in excluded.items():
        if prec == "4-bit":
            print(f"    {name:<14}{why}")

    print("\nWORKLOAD B: full fine-tune with Adam, ZeRO-3 over N GPUs (model states plus a reserved activation budget)")
    states_gb = PARAMS * A["train_state_bytes"] / 1e9
    print(f"  model states {states_gb:.0f} GB [estimated: 16 bytes per parameter]")
    print(f"  {'card':<14}{'min N':>6}{'N in multiples of 8':>20}{'$/h at that N':>15}")
    for name, (mem, bw, price, nvl) in GPUS.items():
        n = math.ceil(states_gb / (mem - A["train_reserve_gb"]))
        n8 = math.ceil(n / 8) * 8
        print(f"  {name:<14}{n:>6}{n8:>20}{n8 * price:>15.2f}")
```

```text
model: 70.55B parameters [estimated from the config's fields], KV cache 320 KiB per token [estimated]
assumed: {'datacenter': True, 'overhead': 0.1, 'reserve_gb': 1.0, 'efficiency': 0.5, 'users': 8, 'context': 8192, 'max_cards': 8, 'train_state_bytes': 16, 'train_reserve_gb': 20.0} {'bf16': 2.0, '8-bit': 1.0, '4-bit': 0.5625}

WORKLOAD A: serve 8 users at 8192 tokens each; dollars per million generated tokens
   $/Mtok  precision card          cards  need GB   tok/s    $/h   tags
     3.47  4-bit     H100 NVL          1     67.3     255   3.19   sourced+estimated+assumed
     4.59  4-bit     A100 PCIe         1     67.3     127   2.09   sourced+estimated+assumed
     4.68  4-bit     H200              1     67.3     314   5.29   sourced+estimated+assumed
     5.23  8-bit     H100 NVL          2    101.2     339   6.38   sourced+estimated+assumed
     5.57  4-bit     H100 SXM          1     67.3     219   4.39   sourced+estimated+assumed
     6.38  4-bit     RTX PRO 6000      1     67.3     117   2.69   sourced+estimated+assumed
     6.90  8-bit     A100 PCIe         2    101.2     168   4.18   sourced+estimated+assumed
     7.04  8-bit     H200              1    101.2     209   5.29   sourced+estimated+assumed
  13 (precision, card) pairs pass, 11 are excluded; reasons for the 4-bit column:
    RTX 4090      no listed NVLink for tensor parallelism; GeForce driver terms 2.8
    RTX 5090      no listed NVLink for tensor parallelism; GeForce driver terms 2.8
    L40S          no listed NVLink for tensor parallelism

WORKLOAD B: full fine-tune with Adam, ZeRO-3 over N GPUs (model states plus a reserved activation budget)
  model states 1129 GB [estimated: 16 bytes per parameter]
  card           min N N in multiples of 8  $/h at that N
  RTX 4090         283                 288         256.32
  RTX 5090          95                  96         133.44
  RTX PRO 6000      15                  16          43.04
  L40S              41                  48          52.32
  A100 PCIe         19                  24          50.16
  H100 NVL          16                  16          51.04
  H100 SXM          19                  24         105.36
  H200              10                  16          84.64
```

**Reading Workload A.** The cheapest passing configuration is the 4-bit model on one H100 NVL (94 GB) at $3.47 per million tokens, ahead of the same model on one A100 PCIe ($4.59) and one H200 ($4.68). The first 8-bit entry (two H100 NVL cards, $5.23) is 51 percent more expensive than the 4-bit winner. The two GeForce cards and the L40S are excluded in the 4-bit column with reasons, and each reason is a gate from lesson 12: the GeForce cards fail on the driver licence for a datacenter deployment (and on the missing NVLink), and the L40S needs two cards and the page says it has no NVLink. Thirteen precision-and-card pairs pass and eleven are excluded.

**Reading Workload B.** The model state is 1,129 GB. On H200 cards (141 GB, 121 GB usable after the activation reserve) it takes 10 GPUs, rounded up to 16 for whole 8-GPU servers; on 80 GB cards it takes 19, rounded to 24. The cheapest per hour among the cards in the table is the RTX PRO 6000 at 16 GPUs ($43.04 per hour) and the next the A100 PCIe at 24 ($50.16), but this tool does not model the all-gather traffic of ZeRO-3 over each card's link, or the training throughput at all, so the table answers "what fits and what does it cost per hour" and not "what is the cheapest run". The comparison between 16 PCIe workstation cards and 16 H200s in speed is a question for a measurement, not for this table.

---

## 3. Runnable Python Example

The tool above is the reference solution's engine, and it is meant to be changed. Here is a second program that answers the question the rubric calls "the sensitivity analysis names the assumption that flips the winner": which assumption, moved on its own, changes the recommendation?

### Program B: sensitivity of the decision (`sensitivity.py`)

It imports `serve` from `sizing_report.py`, so keep the two files together (no Run button for this block, because it imports a local file; the first program runs in the browser). It moves one assumption at a time and prints the winner and the runner-up.

```python
# sensitivity.py - which assumption changes the decision? Re-run workload A of sizing_report.py while moving one assumption at a time.
from sizing_report import serve

def fmt(r):
    return f"{r[2]} x{r[3]} {r[1]} (${r[0]:.2f}/Mtok)"

def best(users, context, efficiency, precisions=("bf16", "8-bit", "4-bit")):
    rows = [r for r in serve(users, context, efficiency)[0] if r[1] in precisions]
    return fmt(rows[0]) + f"; runner-up {rows[1][2]} x{rows[1][3]} {rows[1][1]} (${rows[1][0]:.2f})"

print("efficiency e (users 8, context 8192):")
for e in (0.25, 0.5, 0.75, 1.0):
    print(f"  e={e:<5}-> {best(8, 8192, e)}")
print("\nconcurrent users (e 0.5, context 8192):")
for u in (1, 4, 8, 16, 32):
    print(f"  users={u:<3}-> {best(u, 8192, 0.5)}")
print("\ncontext length (e 0.5, users 8):")
for c in (2048, 8192, 16384, 32768):
    print(f"  context={c:<6}-> {best(8, c, 0.5)}")
print("\nquality constraint: allow only these precisions (e 0.5, users 8, context 8192):")
for p in (("bf16",), ("bf16", "8-bit"), ("bf16", "8-bit", "4-bit")):
    print(f"  {'+'.join(p):<14}-> {best(8, 8192, 0.5, p)}")
```

```text
efficiency e (users 8, context 8192):
  e=0.25 -> H100 NVL x1 4-bit ($6.95/Mtok); runner-up A100 PCIe x1 4-bit ($9.18)
  e=0.5  -> H100 NVL x1 4-bit ($3.47/Mtok); runner-up A100 PCIe x1 4-bit ($4.59)
  e=0.75 -> H100 NVL x1 4-bit ($2.32/Mtok); runner-up A100 PCIe x1 4-bit ($3.06)
  e=1.0  -> H100 NVL x1 4-bit ($1.74/Mtok); runner-up A100 PCIe x1 4-bit ($2.29)

concurrent users (e 0.5, context 8192):
  users=1  -> H100 NVL x1 4-bit ($19.25/Mtok); runner-up A100 PCIe x1 4-bit ($25.42)
  users=4  -> H100 NVL x1 4-bit ($5.73/Mtok); runner-up A100 PCIe x1 4-bit ($7.56)
  users=8  -> H100 NVL x1 4-bit ($3.47/Mtok); runner-up A100 PCIe x1 4-bit ($4.59)
  users=16 -> H100 NVL x1 4-bit ($2.35/Mtok); runner-up A100 PCIe x2 4-bit ($3.10)
  users=32 -> H100 NVL x2 4-bit ($1.78/Mtok); runner-up H100 NVL x2 8-bit ($2.22)

context length (e 0.5, users 8):
  context=2048  -> H100 NVL x1 4-bit ($2.56/Mtok); runner-up A100 PCIe x1 4-bit ($3.38)
  context=8192  -> H100 NVL x1 4-bit ($3.47/Mtok); runner-up A100 PCIe x1 4-bit ($4.59)
  context=16384 -> H100 NVL x1 4-bit ($4.69/Mtok); runner-up A100 PCIe x2 4-bit ($6.20)
  context=32768 -> H100 NVL x2 4-bit ($7.13/Mtok); runner-up H100 NVL x2 8-bit ($8.89)

quality constraint: allow only these precisions (e 0.5, users 8, context 8192):
  bf16          -> H100 NVL x2 bf16 ($9.23/Mtok); runner-up A100 PCIe x3 bf16 ($12.19)
  bf16+8-bit    -> H100 NVL x2 8-bit ($5.23/Mtok); runner-up A100 PCIe x2 8-bit ($6.90)
  bf16+8-bit+4-bit-> H100 NVL x1 4-bit ($3.47/Mtok); runner-up A100 PCIe x1 4-bit ($4.59)
```

**What the output shows.** The efficiency factor changes the cost and not the winner: at 0.25, 0.5, 0.75 and 1.0 the answer is the 4-bit model on one H100 NVL, and the cost per million tokens runs from $6.95 down to $1.74, in inverse proportion. The concurrent users change the number of cards at the top end: at 32 users the winner becomes two H100 NVL cards; at one user the same card is nearly six times the cost per token ($19.25 against $3.47), because a single sequence cannot amortise the weights. The context length does the same: at 32,768 tokens the cache is large enough that one card no longer holds eight sequences and the winner becomes two. None of these moves changes which card wins, and that is the finding: **the choice of card is robust, the cost per token is not, and the number of cards flips at 32 users or at a 32k context.** The assumption that does change the whole shape of the answer is the quality constraint. If you allow only bf16 the winner is two H100 NVL cards at $9.23 per million tokens; allow 8-bit and it is $5.23; allow 4-bit and it is $3.47: the quality decision is worth a factor of 2.7 in cost, more than any of the numeric assumptions. That is a decision for an evaluation of your task (track 15), not for this tool.

### Program C: the assumption register with effects (`register.py`)

The rubric asks for an assumption register. The useful version also says what each assumption does to the answer. This script moves each assumption to a low and a high value, keeping the others at their base values, and prints the winner's cost. The ranges and reasons are mine and are part of the assumptions; the reasons marked "constructed" are invented scenarios, not data.

```python
# register.py - the assumption register with a tornado-style effect: move one assumption to its low and high value and read the winner's cost.
import sizing_report as sr

BASE = dict(users=8, context=8192, efficiency=0.5)
RANGES = {                                     # assumption: (low, high, reason for the range)
    "efficiency":  (0.25, 1.0, "real engines reach less than the bandwidth bound; 1.0 is the bound itself"),
    "users":       (4, 16,     "traffic at the quiet and the busy end of the day (constructed)"),
    "context":     (2048, 16384, "short chat against long documents (constructed)"),
    "overhead":    (0.05, 0.20, "activations and buffers beyond weights and cache"),
    "reserve_gb":  (0.5, 2.0,   "driver and CUDA context per card (6,113 MiB visible of 6 GB on this laptop's GPU, lesson 12)"),
}

def winner(**kw):
    p = dict(BASE); p.update({k: v for k, v in kw.items() if k in BASE})
    old = {k: sr.A[k] for k in kw if k in sr.A}
    for k in kw:
        if k in sr.A: sr.A[k] = kw[k]
    rows, _ = sr.serve(p["users"], p["context"], p["efficiency"])
    sr.A.update(old)
    r = rows[0]
    return r[0], f"{r[2]} x{r[3]} {r[1]}"

base_cost, base_name = winner()
print(f"base case: {base_name} at ${base_cost:.2f}/Mtok")
print(f"{'assumption':<12}{'low':>7}{'cost':>8}{'high':>8}{'cost':>8}  {'winner at low / high':<34}  reason")
for k, (lo, hi, why) in RANGES.items():
    (c1, n1), (c2, n2) = winner(**{k: lo}), winner(**{k: hi})
    print(f"{k:<12}{lo:>7}{c1:>8.2f}{hi:>8}{c2:>8.2f}  {('same' if n1 == n2 == base_name else n1 + ' / ' + n2):<34}  {why}")
```

```text
base case: H100 NVL x1 4-bit at $3.47/Mtok
assumption      low    cost    high    cost  winner at low / high                reason
efficiency     0.25    6.95     1.0    1.74  same                                real engines reach less than the bandwidth bound; 1.0 is the bound itself
users             4    5.73      16    2.35  same                                traffic at the quiet and the busy end of the day (constructed)
context        2048    2.56   16384    4.69  same                                short chat against long documents (constructed)
overhead       0.05    3.47     0.2    3.47  same                                activations and buffers beyond weights and cache
reserve_gb      0.5    3.47     2.0    3.47  same                                driver and CUDA context per card (6,113 MiB visible of 6 GB on this laptop's GPU, lesson 12)
```

Read it as a tornado table. Efficiency moves the winner's cost by a factor of 4 (from $6.95 to $1.74), users by 2.4 (from $5.73 to $2.35), context length by 1.8 (from $2.56 to $4.69), and the overhead and the reserve do not move it at all in these ranges, because the 94 GB card has room to spare. The winner is the same card and precision in every row. That makes the register a short list of what to measure first: efficiency, then traffic, then context, and not the overhead.

---

## 4. Practical CLI Workflows

### Workflow 1: the fact sheet

The first deliverable is a table of numbers from the model's own configuration. The 8B and the 70B shapes, read from `config.json` files (the 8B file from the local Hugging Face cache, the 70B file from the `NousResearch/Meta-Llama-3-70B` copy read on 2026-12-24):

```text
{'hidden_size': 4096, 'num_hidden_layers': 32, 'num_attention_heads': 32, 'num_key_value_heads': 8, 'intermediate_size': 14336, 'vocab_size': 128256, 'max_position_embeddings': 8192, 'torch_dtype': 'bfloat16'}
```

For the 70B model the fields are `hidden_size` 8192, `num_hidden_layers` 80, `num_attention_heads` 64, `num_key_value_heads` 8, `intermediate_size` 28672, `vocab_size` 128256 and `max_position_embeddings` 8192. Every one of these is a sourced number, with the URL and the date next to it.

### Workflow 2: read the card you have

The measured evidence for a capstone starts with the machine's own description:

```text
name, memory.total [MiB], pcie.link.gen.max, power.max_limit [W]
NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU, 6113 MiB, 5, 50.00 W
```

### Workflow 3: validate one estimate

The step the rubric weighs most is testing the estimate you trust least. The program below checks a memory estimate on a model small enough for this laptop's 6 GB GPU. It predicts the GPU memory of Qwen2.5-0.5B-Instruct in bf16 (parameters times 2 bytes, plus 12,288 bytes of KV cache per token of sequence, from the model's config), then measures the allocation after loading and the peak during a generation of 156 new tokens after a prompt of about 100. It needs PyTorch with CUDA and `transformers` (torch 2.14.1 with CUDA 13.0 and transformers 5.27.1 here), so it is a plain block.

```python
# validate_memory.py - the capstone's "validate one estimate" step: predicted GPU memory against measured, for a model that fits this laptop.
# Prediction = weights (parameters x 2 bytes) + KV cache (per-token bytes x tokens); needs torch with CUDA and transformers.
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

name = "Qwen/Qwen2.5-0.5B-Instruct"
cfg_layers, cfg_kv_heads, cfg_head_dim = 24, 2, 64                       # from its config.json
tok = AutoTokenizer.from_pretrained(name)
torch.cuda.reset_peak_memory_stats()
model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.bfloat16).to("cuda").eval()
params = sum(p.numel() for p in model.parameters())
after_load = torch.cuda.memory_allocated()
print(f"parameters {params / 1e6:.1f}M -> predicted weights {params * 2 / 1e6:.1f} MB, measured after loading {after_load / 1e6:.1f} MB")

prompt_ids = tok("word " * 99, return_tensors="pt").input_ids.to("cuda")                 # about 100 tokens
new = 156
torch.cuda.reset_peak_memory_stats()
with torch.no_grad():
    out = model.generate(prompt_ids, max_new_tokens=new, min_new_tokens=new, do_sample=False)
total = out.shape[1]
kv_bytes = 2 * cfg_layers * cfg_kv_heads * cfg_head_dim * 2 * total
peak = torch.cuda.max_memory_allocated()
print(f"sequence length {total}: predicted KV cache {kv_bytes / 1e6:.2f} MB, predicted total {(params * 2 + kv_bytes) / 1e6:.1f} MB")
print(f"measured peak allocation during generate: {peak / 1e6:.1f} MB; peak minus weights = {(peak - after_load) / 1e6:.1f} MB "
      f"({(peak - after_load) / kv_bytes:.1f}x the predicted KV cache)")
```

```text
parameters 494.0M -> predicted weights 988.1 MB, measured after loading 996.3 MB
sequence length 256: predicted KV cache 3.15 MB, predicted total 991.2 MB
measured peak allocation during generate: 1037.7 MB; peak minus weights = 41.4 MB (13.2x the predicted KV cache)
```

**Reading the validation.** The weights prediction (494.0M parameters x 2 bytes = 988.1 MB) was within 0.8 percent of the measured allocation after loading (996.3 MB): the 8.2 MB difference is most likely buffers that are not parameters, such as the rotary-embedding tables, which I did not itemise. During generation the peak was 1,037.7 MB, 4.7 percent above the predicted 991.2 MB. The 41.4 MB between the weights and the peak is 13 times the predicted cache of 3.15 MB. The KV cache is not where the gap is: the output logits are a likely candidate (a 100-token prompt times a 151,936-word vocabulary times 2 bytes is 30.4 MB), though I did not itemise it. So the estimate was right about the weights and the cache and missed a term the model's configuration does not announce: a lesson about "activations and buffers" in numbers. Compare this with the throughput estimate for the same model and card from lesson 14: the bandwidth ceiling was about 197 tokens per second and the measured rate was 22 to 26. Memory estimates held to 5 percent; the speed estimate was off by almost an order of magnitude. A report should say which of its numbers are of which kind.

---

## Going deeper

**What the reference tool leaves out.** It does not model communication: the tensor-parallel all-reduces of lesson 12 for the two-card serving layouts, or the all-gathers of ZeRO-3 for the training layouts, so every multi-card figure in its tables is an upper bound. It does not model training throughput at all (the activation memory and the step time of lesson 07), the time to load weights (2.5 seconds per GB on this laptop's disk, lesson 13), availability (a price on a page is not a card you can rent), or quality. It uses one price source, RunPod's page, and prices change; the Lambda page the lesson read showed three prices for one 80 GB H100 SXM depending on instance size. A good report lists these gaps as risks instead of leaving them out.

**Where each rubric line comes from.** Memory arithmetic: lesson 05 and the KV-cache formula of lesson 12. Precision: lesson 06 (the bytes per weight) and lesson 14 (what the formats really cost, 4.50 bits for Q4_0). Parallelism: lessons 09 to 11 (the bubble, the ZeRO stage floors: a 70B model cannot fit an 80 GB card with ZeRO-1 or ZeRO-2, whatever the number of GPUs). Hardware: the six gates of lesson 12. Cost: lesson 13's formula, the spot model and the rent-against-buy break-even. Validation: lesson 14's method of reporting both a median and a best on a shared machine.

**A non-GPU option.** The rubric's strongest level asks for one. Lesson 14 computed, for the 8B model in Q4_0, a decode ceiling of 21.5 tokens per second on a 120 GB/s memory system and 97.7 on 546 GB/s (Apple's printed figures for the M4 and M4 Max), against 9.2 on one DDR5-6400 channel. A 70B model in Q4_0 needs 39.7 GB and does not fit a 32 GB machine. For a single user and a small model a local machine can be a valid candidate; for eight concurrent users at 8,192 tokens it cannot match a datacenter card's batching, which the cost tables show.

**Sensitivity is a result.** The rubric asks for the assumption that "flips the winner". In the reference analysis no numeric assumption flips the winning card, and the report should say so: a sensitivity analysis that finds nothing flips is a statement of robustness, as long as the range tested is stated. The assumption that does change the answer by a factor of 2.7 is one the tool cannot evaluate: whether 4-bit quality is acceptable for the task.

---

## Hands-on lab: write your capstone report

**Goal.** Produce a report of at most four pages that recommends hardware for a model and two workloads of your choice, with every number labelled, one estimate validated and a sensitivity result.

**Setup.** Python 3.13 with the standard library for the tool and the sensitivity script. For the validation step either a small model on your CPU or GPU, or a published measurement for similar hardware that you cite. A GPU is not required. Save `sizing_report.py` and `sensitivity.py` side by side and run them first to see the reference output.

### The brief

1. **Choose a model and write its fact sheet.** An open-weights language model with a published configuration, in the range where decisions are not trivial (a few billion to about seventy billion parameters). Record parameters, layers, hidden size, attention heads and KV heads, maximum context, and whether it is dense or mixture-of-experts, each with a URL and the date.
2. **Define two workloads as numbers.** Serving: context length, concurrent users, the tokens per second each user needs. Adaptation: one fine-tuning run (dataset size, sequence length) and whether you update all weights or use an adapter.
3. **Compute memory for both**, at several precisions: weights, KV cache, activations, gradients and optimizer state, with formulas, units (GB against GiB) and the binding component named.
4. **Choose a precision and a parallelism strategy** and tie each choice to a number in your table; if you split across cards, say what traffic that creates and which link it needs.
5. **Choose hardware.** At least three candidates in two classes, specifications from pages you open yourself with URL and date, every rejection tied to a named gate, including the driver terms for your deployment.
6. **Cost it** with at least three ways to pay, cost per million tokens for serving and per run for adaptation, stated utilisation and throughput, load time, a rent-against-buy break-even, and a sensitivity analysis.
7. **Validate one estimate** against something real.
8. **Write the report**, decision first, at most four pages, with an assumption register and a list of what would change your recommendation.

### Acceptance checks

Before you submit, check the report against this list. Each is a yes or no.

- Every number has one of the four labels, and every sourced number has a URL and a date.
- Units are shown, and GB and GiB are not mixed.
- Each rejected hardware candidate names the gate that rejected it.
- No price is presented as fact unless you read it and dated it, and no option is called "the best" or "the latest" without saying what it was compared against and when.
- At least one estimate is compared with a measurement or a published result, and the gap is reported with a likely cause.
- The report states what you did not measure.

### Step 1: reproduce the reference

Run `python sizing_report.py` and `python sensitivity.py` and confirm the outputs above on your machine; the tables are arithmetic, so they should match exactly. Then change `CFG` to the shape of your chosen model.

### Step 2: validate one estimate

Run `validate_memory.py` (or your own variant) and write down the three numbers the reference printed: predicted weights against measured after loading (0.8 percent apart), predicted total against measured peak (4.7 percent), and the unexplained 41.4 MB. Decide which term explains the gap, and test it: the prediction for the logits (`prompt length x vocabulary x 2 bytes`) can be checked by changing the prompt length and watching the peak move.

### Step 3: find your own flip

Change one assumption in `sensitivity.py` at a time for your model, and find the value at which the recommendation changes. If none changes it in the range you tested, say so and state the range. Then fill in the register of `register.py` for your own assumptions, with a reason beside every range.

### Step 4: write the report

Use this skeleton. The order is the point: the decision comes first, and the last section says what to measure before spending money.

```text
1. Decision (one paragraph: hardware, precision, layout, price per million tokens, how sure)
2. Fact sheet (sourced: model fields, URL, date)
3. Workloads (two, as numbers)
4. Memory tables (units, binding component, how it moves with context, batch and precision)
5. Precision and parallelism (tied to the tables; the link and the traffic it needs)
6. Shortlist and rejections (three or more, two classes, the gate that rejected each, the driver terms)
7. Cost (three ways to pay, utilisation, per million tokens and per run, break-even, sensitivity)
8. Validation (one estimate against evidence, the gap, the likely cause)
9. Risks and what was not measured
10. Assumption register (value, reason, range tested, effect on the decision)
11. What would change the recommendation, and the first thing to measure
```

### Change one thing and predict

In the reference analysis, workload A at 8 users and 8,192 tokens, the 4-bit model on one H100 NVL costs $3.47 per million tokens. Without running the tool, what does the cost become if the efficiency is 0.25, and what if the number of users falls to 4? Then run it.

<details>
<summary>Answer</summary>

At 0.25 the throughput halves and the cost doubles: $6.95 (the first sensitivity row). At 4 users the batch is half, the weights are streamed once for half as many tokens, and the cost rises to $5.73, a factor of 1.65 and not 2, because the weights are not the only bytes read (the 4 sequences' caches are half of the 8's). Both come straight from the printed sensitivity tables. The second one is the batching effect of lesson 13 in this model's numbers.

</details>

### Stretch

Extend `sizing_report.py` with the all-gather traffic of ZeRO-3 for workload B from lesson 11 (3 times the parameter count per step, in 2-byte elements) and the link bandwidths of lesson 12, and report the time per step of communication on each candidate. Decide whether it changes the ranking of the 16-GPU H200 layout and the 16-GPU RTX PRO 6000 layout. No solution is given.

### What you should have noticed

The card that wins is stable under the assumptions that look scary and unstable under the one nobody can compute from a datasheet (what quality you will accept). Memory estimates were tight (within 5 percent) and speed estimates were loose (off by close to ten times), so the report must say which numbers are which. And a report whose numbers carry their labels can be audited by someone who was not in the room.

---

## Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: The estimate says 197 tokens per second and the measurement says 25</b></summary>

**Situation.** Your estimated decode ceiling for a small model on a laptop GPU is far above what you measure.

**Question.** What do you do with the gap?

**Answer.** Report it, with the numbers, and diagnose it: for the 0.5B model in lesson 14 the estimate (195 GB/s measured copy bandwidth over 988 MB) was about 197 tokens per second and the measured generation speed was 22 to 26, about 13 percent. A 24-layer model is small enough that launching its kernels one layer at a time costs more than reading its weights. The honest report has both numbers, the likely cause, and the experiment that would confirm it (a profiler trace, or a batch of 1 against a batch of 8). A forced match is worse than a diagnosed gap.

</details>

<details>
<summary><b>Checkpoint 2: Full fine-tuning against an adapter changes which component binds</b></summary>

**Situation.** Your adaptation workload is a fine-tune of a 7B model. Full-parameter training with Adam needs 16 bytes per parameter of state (112 GB); an adapter method trains a small number of extra parameters.

**Question.** Which memory component binds in each case, and what happens to the hardware shortlist?

**Answer.** For full training the optimizer state (12 of the 16 bytes per parameter) binds, which is why ZeRO stage 1 already removes most of the problem (lesson 11). With an adapter the frozen base weights (14 GB in bf16) and the activations bind, because the gradients and optimizer state exist only for the adapter's parameters (the exact count depends on the adapter and is not in this lesson, so compute it from the adapter's configuration and say where you read it). The shortlist moves from several multi-GPU layouts to a single card, which changes the cost table by an order of magnitude and the gate that matters: interconnect no longer applies.

</details>

<details>
<summary><b>Checkpoint 3: The assumption register shows one assumption you cannot test</b></summary>

**Situation.** Your sensitivity run found that no numeric assumption changes the winner, but one assumption, the precision your task can tolerate, changes the cost by a factor of 2.7.

**Question.** What goes into the report?

**Answer.** State the numeric robustness with its tested ranges, state the quality assumption as the main risk with its cost range ($9.23, $5.23 and $3.47 per million tokens in the reference run for bf16, 8-bit and 4-bit), and name the evaluation that would settle it on your own task. Do not choose the cheapest precision on cost alone, and do not claim a quality result you did not measure.

</details>

---

## Capstone Deliverables and Verification Checklist

- [ ] The decision is in the first paragraph, followed by the fact sheet and the two workloads as numbers.
- [ ] Memory tables for both workloads at more than one precision, with units and the binding component named.
- [ ] Precision and parallelism chosen and tied to the table, with the communication need stated.
- [ ] A shortlist of at least three candidates in two classes, specifications sourced and dated, each rejection tied to a gate (including the driver terms).
- [ ] A cost model with at least three ways to pay, utilisation stated, and a sensitivity result.
- [ ] One estimate validated against a measurement or a cited result, the gap reported.
- [ ] An assumption register, the risks, what would change the recommendation, and the first thing you would measure.
- [ ] At most four pages, every number labelled.

---

## Key takeaways

- **What makes a sizing report trustworthy?** Every number is sourced, measured, estimated or assumed, with the URL, setup, formula or reason, so a reader can audit it.
- **What did the reference report recommend, and how robust is it?** The 4-bit Llama 3 70B on one H100 NVL at $3.47 per million tokens (8 users, 8,192 tokens, efficiency 0.5); it stayed the winner at efficiency 0.25 to 1.0, at 1 to 16 users and at contexts up to 16,384.
- **What flips the number of cards?** 32 users or a 32,768-token context moved the winner from one H100 NVL to two.
- **What is worth more than any numeric assumption?** The quality constraint: bf16 only costs $9.23 per million tokens, 8-bit $5.23 and 4-bit $3.47, a factor of 2.7.
- **How big is the full fine-tune of a 70B model?** 1,129 GB of model state at 16 bytes per parameter: 10 H200 cards of 141 GB with a 20 GB activation reserve each, or 19 cards of 80 GB.
- **How good were the memory estimates?** The 0.5B model's weights were within 0.8 percent and the peak within 4.7 percent of the prediction, with 41.4 MB of unexplained logits and buffers.
- **How good was the speed estimate?** Poor: the bandwidth ceiling was about 197 tokens per second and the measured speed 22 to 26, so the report must label speed numbers as upper bounds.
- **What does the tool not model?** Communication, training throughput, availability and quality: they belong in the risks section.

## Glossary: terms in one line

- **fact sheet**: the table of sourced numbers from a model's configuration (parameters, layers, hidden size, KV heads, context).
- **assumption register**: the list of assumed numbers with the reason for each and the range over which you tested it.
- **provenance label**: sourced, measured, estimated or assumed, attached to every number in the report.
- **sensitivity analysis**: re-running the decision while moving one assumption at a time, to find which one changes the answer.
- **binding component**: the part of the memory (weights, KV cache, activations, gradients, optimizer state) that decides whether a layout fits.
- **gate**: one of the six filters of lesson 12 (capacity, bandwidth, precision, interconnect, operations, terms), applied before price.
- **validation**: comparing an estimate with a measurement or a published result and reporting the gap and its likely cause.

---

## Further Reading & Sources

All were opened on 2026-12-24 unless noted. The specifications and prices are the ones listed in lessons 12 and 13.

- [NVIDIA H100](https://www.nvidia.com/en-us/data-center/h100/), [H200](https://www.nvidia.com/en-us/data-center/h200/), [A100](https://www.nvidia.com/en-us/data-center/a100/), [L40S](https://www.nvidia.com/en-us/data-center/l40s/) - memory, bandwidth and link figures of the hardware table.
- [RTX Blackwell whitepaper](https://images.nvidia.com/aem-dam/Solutions/geforce/blackwell/nvidia-rtx-blackwell-gpu-architecture.pdf) and the [RTX PRO 6000 datasheet](https://www.nvidia.com/content/dam/en-zz/Solutions/data-center/rtx-pro-6000-blackwell-workstation-edition/workstation-blackwell-rtx-pro-6000-workstation-edition-nvidia-us-3519208-web.pdf) - bandwidths of the GeForce and workstation cards.
- [NVIDIA Driver License Agreement (GeForce)](https://www.nvidia.com/en-us/drivers/geforce-license/) - clauses 2.7 and 2.8 behind the terms gate.
- [RunPod pricing](https://www.runpod.io/pricing) - the hourly prices of the cost model.
- [Meta-Llama-3-70B config.json (NousResearch copy)](https://huggingface.co/NousResearch/Meta-Llama-3-70B/raw/main/config.json) - the model shape of the reference report.
- [ZeRO paper](https://arxiv.org/abs/1910.02054) - the 16 bytes per parameter and the stage formulas behind workload B.
- [Performance of llama.cpp on Apple Silicon M-series](https://github.com/ggml-org/llama.cpp/discussions/4167) - an example of published measurements to set estimates against.

## Summary and Track Completion

You now have the whole chain of the track in one tool: what a GPU is and why bandwidth and memory bind, how a model's size becomes bytes, how formats and parallelism change those bytes, how to choose hardware through six gates, what it costs per token, and what a laptop can do without any of it. The most useful habit of the capstone is not a formula but a discipline: label every number, measure the one you trust least, and report the gap.

## Next

Continue to **[Track 06: OpenAI & the Model Landscape](../../06-openai-and-the-model-landscape/README.md)**.
