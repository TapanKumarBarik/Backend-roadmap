# VRAM: The Real Constraint

> **Difficulty**: Intermediate | **Estimated Time**: 65m | **Hands-On**: Mandatory

> [!TIP]
> **The Golden Rule of GPU Memory Capacity:** Running short of compute makes a job slower; running short of VRAM makes it **fail**. Everything that must be present at the same moment, the **weights**, plus the **gradients and optimizer states** in training, plus the **activations** or the **KV cache**, plus **runtime overhead**, has to fit in one fixed-size pool. Weights are the floor, not the total: in the measurements below the optimizer's first step added two more copies of the model, and the KV cache of a modest server was as large as the weights. When a job dies, *where* it died names the category that ran out.

---

## 1. The question this lesson answers

[Lesson 03](../03-memory-hierarchy-and-bandwidth/README.md) explained how *fast* data moves between a GPU's memory levels. This lesson is about how *much* fits. Every later decision, which GPU, how many cards, whether to quantise, how many users one GPU can serve, is a capacity decision first and a speed decision second. The question is: **what exactly occupies GPU memory during inference and training, which parts grow with the work, and how do I read a memory failure?**

After this lesson you will be able to:

- name the six things that occupy GPU memory and say which exist in inference, which in training, and which grow with batch size and sequence length;
- measure them on a real model with PyTorch's counters: weights, gradients, optimizer states, activations, the KV cache;
- explain why the optimizer's memory appears only at the first `optimizer.step()` and why activation checkpointing trades time for memory;
- read an out-of-memory error as a forensic clue, and explain why `nvidia-smi` and PyTorch report different numbers;
- pick the lever (precision, batch, context, checkpointing, offload, parallelism) that shrinks the category that is too big, and say what it costs.

The next lesson turns each category into an exact formula. This one measures them first, because a formula you have never seen agree with a counter is easy to misapply.

**What was measured.** Specifications were read from vendor documents on 2026-12-24 (named where used). Measurements ran on one **shared** laptop (Intel Core Ultra 7 255H, 32 GiB RAM, **NVIDIA RTX PRO 500 Blackwell Generation Laptop GPU** with 6,086 MiB of VRAM as the driver reports it, PyTorch 2.14.1 with CUDA 13.0, transformers 5.27.1, Windows) while other jobs held between 0.6 and 5.2 GiB of its VRAM; each program prints what was already in use. The models are real but small, SmolLM2-135M and SmolLM2-360M, because a 6 GiB card cannot hold a large one: the accounting is identical at any size, only the numbers change.

---

## 2. Visual Mental Models: Six Things in One Pool

Six categories occupy VRAM. Three are fixed by the model, two vary with the work, and one is the runtime's own:

```mermaid
flowchart TD
    P["VRAM: one fixed-size pool"] --> F["Fixed by the model: weights, gradients (training), optimizer states (training)"]
    P --> V["Vary with the work: activations (training), KV cache (inference)"]
    P --> O["Runtime: CUDA context, kernel workspaces, allocator slack"]
```

1. **Weights.** Parameters x bytes per parameter. Always present, independent of batch and sequence.
2. **Gradients.** Training only: one per trainable parameter, produced by `backward()` and consumed by the optimizer. Frozen parameters (the base model under LoRA) have none.
3. **Optimizer states.** Training only. Adam keeps two extra numbers per parameter, a running average of the gradient and of its square. In the ZeRO paper's accounting for mixed-precision Adam the optimizer states are 12 of the 16 bytes per parameter.
4. **Activations.** Training: the intermediate results of the forward pass that backward needs, kept for every layer until backward reaches them; they scale with batch x sequence x layers. Inference: nothing has to be kept, so only a couple of working buffers are alive at once.
5. **KV cache.** Inference of autoregressive models: the attention keys and values of every earlier token, stored to avoid recomputing them. It grows while the model generates. In the vLLM paper's example (a 13B model on a 40 GB A100) about 65% of memory is weights and close to 30% is this dynamic request state.
6. **Runtime overhead and fragmentation.** The CUDA context, workspaces, and the framework's caching allocator, which holds on to freed blocks. The hardest category to predict, so plans always add a margin.

| Category | Inference | Training | Grows with |
| :--- | :--- | :--- | :--- |
| Weights | yes | yes | parameters x bytes per parameter |
| Gradients | no | yes | trainable parameters |
| Optimizer states | no | yes | trainable parameters (and the optimizer) |
| Activations | transient only | yes, all layers kept | batch x sequence x layers |
| KV cache | yes | no | batch x sequence x layers x KV width |
| Overhead | yes | yes | roughly fixed, plus allocator behaviour |

**Fixed against variable.** Weights, gradients and optimizer states decide *whether the model fits at all*. Activations and the KV cache decide *how much work you can do per GPU*. "It fits but I cannot raise the batch size" means the fixed costs are eating the pool.

### Reading an out-of-memory error

PyTorch raises `torch.cuda.OutOfMemoryError` when its allocator asks the driver for a block and cannot get one. The failing request is the last straw, not the culprit; the memory was taken by everything allocated earlier. So *when* it fails is the clue:

```mermaid
flowchart TD
    A["Where did the job die?"] --> B["While loading: weights too big, or loaded wider than expected"]
    A --> C["First forward or first long prompt: activations or the prompt's KV cache"]
    A --> D["Inside backward: gradients plus the activations still held"]
```

```mermaid
flowchart TD
    E["Where did the job die?"] --> F["At the first optimizer.step(): optimizer states, created on that call"]
    E --> G["In a server, only under load: KV cache growing with users x length"]
    E --> H["Hours later in a loop: fragmentation, or something keeping tensors alive"]
```

**Reserved is not used.** PyTorch uses a caching allocator: memory it has finished with stays reserved for the next allocation. The PyTorch documentation says "the unused memory managed by the allocator will still show as if used in nvidia-smi", that `memory_allocated()` and `memory_reserved()` report the tensors' bytes and the allocator's bytes respectively, and that `empty_cache()` releases only unused cached memory. Section 5 shows the three counters moving.

---

## 3. Worked Example: Why 4-bit Weights Did Not Let Sixteen Users In

> [!NOTE]
> **A constructed planning exercise, not a real incident.** The users (16 concurrent sequences of 4,096 tokens) and the models are assumptions chosen to show where the bytes go. The bytes per token come from each model's real `config.json`. The program in Section 4 prints the table; it is a ledger of formulas, and Section 5 checks the formulas against counters.

**Setup.** Someone wants to serve Llama 3 8B on one card and reasons: "8 billion parameters in 16 bits is 15 GiB, too big, so quantise to 4 bits and it will fit." Check each step with the ledger.

| Scenario | Weights | KV cache | Counted total | Fits 6,086 MiB? | Fits 80 GiB? |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 8B in bf16, 1 user x 4,096 tokens | 15,317 MiB | 512 MiB | 15,829 MiB | NO | yes |
| 8B 4-bit, 1 user x 4,096 | 3,829 MiB | 512 MiB | 4,341 MiB | yes | yes |
| 8B 4-bit, 16 users x 4,096 | 3,829 MiB | 8,192 MiB | 12,021 MiB | **NO** | yes |

Two bounds are visible. **Quantising the weights to 4 bits** cut them from 15,317 to 3,829 MiB and made one user fit on the 6 GiB card. **Sixteen users** then cost 16 times the KV cache: 8,192 MiB, which is twice the 4-bit weights. The cache does not care how the weights are stored (here it is held in 16 bits: 131,072 bytes per token, from 32 layers, 8 key/value heads, head dimension 128). To serve sixteen users on that card the lever is the cache (shorter context, fewer users, a quantised cache, a model with fewer key/value heads), not the weights.

The same ledger on the *training* side says why people are surprised: full fine-tuning of the 8B model with mixed-precision Adam has 15,317 MiB of weights but 15,317 of gradients and 91,899 of optimizer state, a counted total of 122,532 MiB before one activation: about 8 times the weights, and over the 80 GiB of a large card. It is training, not serving, that is the capacity problem.

**What the ledger does not count.** The "n/a" rows are activations and overhead, which depend on the work and the runtime, never zero. Treat "yes" as "might fit" and leave headroom.

<!-- play: genai-vram-ledger -->

---

## 4. Runnable Python Example: A Six-Category Ledger

This program uses only the standard library, so the Run button runs it in your browser. The parameter counts and bytes of KV cache per token are embedded: the SmolLM2 counts come from the model files used in Section 5, Llama 3 8B's from its safetensors index and `config.json`. It prints the ledger for six scenarios, whether each fits this laptop's 6,086 MiB and an 80 GiB card, and the triage table from Section 2.

```python
MIB, GIB = 2**20, 2**30

# name: (parameters, KV-cache bytes per token in 16 bits). Parameter counts: SmolLM2 from the model files (lessons 00 and 04), Llama 3 8B from its safetensors index.
# KV per token = 2 (K and V) x layers x kv_heads x head_dim x 2 bytes, from each model's config.json.
MODELS = {
    "SmolLM2-135M":  (134_515_008,   2 * 30 * 3 * 64 * 2),
    "SmolLM2-360M":  (361_821_120,   2 * 32 * 5 * 64 * 2),
    "Llama-3-8B":    (8_030_261_248, 2 * 32 * 8 * 128 * 2),
}
# (label, model, mode, bytes per weight, batch, context tokens); training rows use AdamW
SCENARIOS = [
    ("serve 360M 16x1024", "SmolLM2-360M", "infer", 2.0, 16, 1024),
    ("serve 8B bf16 1x4096",    "Llama-3-8B",   "infer", 2.0, 1, 4096),
    ("serve 8B 4bit 1x4096",   "Llama-3-8B",   "infer", 0.5, 1, 4096),
    ("serve 8B 4bit 16x4k",  "Llama-3-8B",   "infer", 0.5, 16, 4096),
    ("train 135M fp32",     "SmolLM2-135M", "train", 4.0, 0, 0),
    ("train 8B mixed",      "Llama-3-8B",   "train", 2.0, 0, 0),
]

def ledger(model, mode, bpw, batch, ctx):
    params, kv_tok = MODELS[model]
    w = params * bpw
    if mode == "infer":
        return dict(weights=w, gradients=0, optimizer=0, kv=kv_tok * batch * ctx)
    if bpw == 4.0:                                   # all float32: weights + gradients + Adam m + Adam v = 4 + 4 + 4 + 4 bytes
        return dict(weights=w, gradients=params * 4, optimizer=params * 8, kv=0)
    return dict(weights=w, gradients=params * 2, optimizer=params * 12, kv=0)      # 16-bit weights and grads + fp32 master copy + Adam m, v

cols = [(label, ledger(m, mode, bpw, b, c)) for label, m, mode, bpw, b, c in SCENARIOS]
print(f"{'MiB':<14}" + "".join(f"{label:>21}" for label, _ in cols))
for cat in ("weights", "gradients", "optimizer", "kv"):
    print(f"{({'kv': 'KV cache'}.get(cat, cat)):<14}" + "".join(f"{d[cat] / MIB:>21,.0f}" for _, d in cols))
print(f"{'activations':<14}" + "".join(f"{'n/a':>21}" for _ in cols))
print(f"{'overhead':<14}" + "".join(f"{'n/a':>21}" for _ in cols))
totals = [sum(d.values()) for _, d in cols]
print(f"{'counted total':<14}" + "".join(f"{t / MIB:>21,.0f}" for t in totals))
for label, cap in (("fits 6,086 MiB?", 6086 * MIB), ("fits 80 GiB?", 80 * GIB)):
    print(f"{label:<14}" + "".join(f"{('yes' if t <= cap else 'NO'):>21}" for t in totals))
print("\n'n/a' means 'depends on batch x sequence or on the runtime' (measured in the lab), never zero.")

# Where did it die? phase -> the category that grew most recently
print("\nOOM triage")
for phase, cat in (("while loading the model", "weights (too big, or loaded wider than you thought)"),
                   ("first forward or first long prompt", "activations, or the prompt's KV cache"),
                   ("inside backward()", "gradients plus the activations still held"),
                   ("at the first optimizer.step()", "optimizer states (created lazily on that call)"),
                   ("in a server, only under load", "KV cache growing with users x length"),
                   ("hours later, in a loop", "fragmentation, or a tensor kept alive by a reference")):
    print(f"  {phase:<36} -> {cat}")
```

**Output:**

```text
MiB              serve 360M 16x1024 serve 8B bf16 1x4096 serve 8B 4bit 1x4096  serve 8B 4bit 16x4k      train 135M fp32       train 8B mixed
weights                         690               15,317                3,829                3,829                  513               15,317
gradients                         0                    0                    0                    0                  513               15,317
optimizer                         0                    0                    0                    0                1,026               91,899
KV cache                        640                  512                  512                8,192                    0                    0
activations                     n/a                  n/a                  n/a                  n/a                  n/a                  n/a
overhead                        n/a                  n/a                  n/a                  n/a                  n/a                  n/a
counted total                 1,330               15,829                4,341               12,021                2,053              122,532
fits 6,086 MiB?                  yes                   NO                  yes                   NO                  yes                   NO
fits 80 GiB?                    yes                  yes                  yes                  yes                  yes                   NO

'n/a' means 'depends on batch x sequence or on the runtime' (measured in the lab), never zero.

OOM triage
  while loading the model              -> weights (too big, or loaded wider than you thought)
  first forward or first long prompt   -> activations, or the prompt's KV cache
  inside backward()                    -> gradients plus the activations still held
  at the first optimizer.step()        -> optimizer states (created lazily on that call)
  in a server, only under load         -> KV cache growing with users x length
  hours later, in a loop               -> fragmentation, or a tensor kept alive by a reference
```

What to notice: the 360M model served to sixteen users of 1,024 tokens has a KV cache (640 MiB) almost as large as its weights (690 MiB); quantising the 8B model did nothing for the 8,192 MiB cache in the fourth column; and training the small 135M model in float32 needs about four times its 513 MiB of weights even before activations. Section 5 measures each of these.

---

## 5. Practical CLI Workflows: Watch Each Category Appear

### The allocator: allocated, reserved, and the driver's view

The first program allocates and frees tensors and prints PyTorch's two counters next to what the driver says is free. It ends by producing a *real* out-of-memory error safely: the process caps its own share of the card at 10% (`torch.cuda.set_per_process_memory_fraction`) and then asks for a 1 GiB tensor.

```python
import torch
from common import load_report

MIB = 2**20
def show(tag):
    free, total = torch.cuda.mem_get_info()
    print(f"{tag:<34} tensors {torch.cuda.memory_allocated() / MIB:7.0f} MiB | allocator holds {torch.cuda.memory_reserved() / MIB:7.0f} MiB | driver: {free / MIB:6.0f} MiB free of {total / MIB:,.0f}")

print(f"torch {torch.__version__} | {load_report()}")
torch.zeros(1, device="cuda")                       # starts the CUDA context
show("after the first CUDA call")
x = torch.empty(512 * MIB // 4, device="cuda")      # 512 MiB of float32
show("after allocating a 512 MiB tensor")
y = torch.empty(256 * MIB // 4, device="cuda")
show("... and a 256 MiB tensor")
del x
show("after `del x` (512 MiB tensor)")
torch.cuda.empty_cache()
show("after torch.cuda.empty_cache()")
del y
torch.cuda.empty_cache()

# A real out-of-memory error, produced safely: cap THIS process at 10% of the card, then ask for more than the cap.
torch.cuda.set_per_process_memory_fraction(0.10)
print(f"\nprocess memory capped at 10% of the card ({0.10 * torch.cuda.get_device_properties(0).total_memory / MIB:.0f} MiB); asking for a 1 GiB tensor:")
try:
    torch.empty(2**30 // 4, device="cuda")
except torch.OutOfMemoryError as e:
    print(type(e).__name__ + ":", str(e))
show("after the failed request")
```

```text
torch 2.14.1+cu130 | background load before the run: CPU 53% busy, GPU 70% busy with 4967 MiB of VRAM already in use
after the first CUDA call          tensors       0 MiB | allocator holds       2 MiB | driver:   3412 MiB free of 6,086
after allocating a 512 MiB tensor  tensors     512 MiB | allocator holds     514 MiB | driver:   2900 MiB free of 6,086
... and a 256 MiB tensor           tensors     768 MiB | allocator holds     770 MiB | driver:   2132 MiB free of 6,086
after `del x` (512 MiB tensor)     tensors     256 MiB | allocator holds     770 MiB | driver:   1876 MiB free of 6,086
after torch.cuda.empty_cache()     tensors     256 MiB | allocator holds     256 MiB | driver:   2518 MiB free of 6,086

process memory capped at 10% of the card (609 MiB); asking for a 1 GiB tensor:
OutOfMemoryError: CUDA out of memory. Tried to allocate 1024.00 MiB. GPU 0 has a total capacity of 5.94 GiB of which 2.71 GiB is free. Process 42268 has 17179869184.00 GiB memory in use. Process 48476 has 17179869184.00 GiB memory in use. Process 2104 has 17179869184.00 GiB memory in use. Process 20424 has 17179869184.00 GiB memory in use. Process 57464 has 17179869184.00 GiB memory in use. Including non-PyTorch memory, this process has 17179869184.00 GiB memory in use. 608.57 MiB allowed; Of the allocated memory 0 bytes is allocated by PyTorch, and 0 bytes is reserved by PyTorch but unallocated. If reserved but unallocated memory is large try setting PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True to avoid fragmentation.  See documentation for Memory Management  (https://docs.pytorch.org/docs/stable/notes/cuda.html#optimizing-memory-usage-with-pytorch-cuda-alloc-conf)
after the failed request           tensors       0 MiB | allocator holds       0 MiB | driver:   2774 MiB free of 6,086
```

- **Allocated against reserved.** A 512 MiB tensor made the allocator hold 514 MiB (2 MiB of that was already reserved by the first CUDA call). After `del x` the tensors held only 256 MiB but the allocator still held **770 MiB**: freed memory stays reserved. `torch.cuda.empty_cache()` returned it (770 to 256), and the driver's free figure grew accordingly (the driver's number also moves when other jobs allocate, so use the PyTorch columns for your own accounting). This is why "`nvidia-smi` still shows the memory after I deleted the model" is normal.
- **The OOM message.** It names the request that failed (1,024 MiB), the card's total (5.94 GiB), how much was free, and how much of that the process was *allowed* (608.57 MiB), and it hints at `PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True` for fragmentation. The per-process lines ("Process 42268 has 17179869184.00 GiB memory in use") are **nonsense on this machine**: Windows' display-driver model does not report per-process GPU memory, and the number printed is the placeholder for "unknown". Do not read them; read the totals.
- **A caveat about this machine.** On Linux a request beyond the card typically fails at once. On this Windows system, while writing this lesson, a plain 10 GiB request on the 6 GiB card was *accepted* (the driver reported 0 MiB free afterwards, and the process was ended immediately), and an earlier two-buffer copy test that did not fit alongside other jobs' memory ran at 8 GB/s instead of about 200. The driver appears to oversubscribe VRAM by paging into system memory, which turns an out-of-memory failure into a slowdown of a factor of ten or more. I did not investigate this further (and did not repeat it, to avoid starving the other jobs on the card), so treat it as an observation about this system, not a rule; the rest of this lesson uses the cap above to get a deterministic error.

### Training: when each category appears

The second program trains SmolLM2-135M in float32 with AdamW on random token ids, one step of 4 sequences of 256 tokens, printing the memory held by tensors at each stage. It then measures the peak of one forward and backward pass at batch sizes 1, 2 and 4 with and without activation checkpointing (it needs `torch` and `transformers`).

```python
import time, torch, transformers
from transformers import AutoModelForCausalLM
from common import load_report

MIB = 2**20
name = "HuggingFaceTB/SmolLM2-135M"
torch.manual_seed(0)
model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.float32).cuda()
torch.nn.Module.train(model, True)      # plain nn.Module.train: transformers' own train() tries to fetch hub kernels
n_params = sum(p.numel() for p in model.parameters())
opt = torch.optim.AdamW(model.parameters(), lr=1e-4)
print(f"transformers {transformers.__version__}, torch {torch.__version__} | {load_report()}")
print(f"{name}: {n_params:,} parameters in float32 = {n_params * 4 / MIB:.0f} MiB per copy (weights, gradients, Adam m, Adam v)\n")

def mib(): return torch.cuda.memory_allocated() / MIB
def batch(B, S=256):
    ids = torch.randint(0, model.config.vocab_size, (B, S), device="cuda")
    return ids

print("one training step, batch 4 x 256 tokens, memory held by tensors at each point:")
base = mib()
print(f"  {'after loading the model':<44}{base:8.0f} MiB   (weights)")
ids = batch(4)
loss = model(input_ids=ids, labels=ids).loss
after_fwd = mib()
print(f"  {'after the forward pass (loss computed)':<44}{after_fwd:8.0f} MiB   (+{after_fwd - base:.0f}: activations kept for backward)")
loss.backward()
del loss                                                  # the loss tensor still references part of the graph until it is dropped
after_bwd = mib()
print(f"  {'after backward()':<44}{after_bwd:8.0f} MiB   (activations freed, gradients added: +{after_bwd - base:.0f})")
print(f"  {'peak so far':<44}{torch.cuda.max_memory_allocated() / MIB:8.0f} MiB")
opt.step()
after_step1 = mib()
print(f"  {'after the FIRST optimizer.step()':<44}{after_step1:8.0f} MiB   (Adam m and v are created now: +{after_step1 - after_bwd:.0f})")
opt.zero_grad(set_to_none=True)
print(f"  {'after zero_grad(set_to_none=True)':<44}{mib():8.0f} MiB   (gradients freed)")
loss = model(input_ids=ids, labels=ids).loss; loss.backward(); opt.step(); opt.zero_grad(set_to_none=True)
print(f"  {'after a second full step':<44}{mib():8.0f} MiB   (nothing new: the states already exist)")
steady = mib()
print(f"\nmodel states at rest: {steady:.0f} MiB = {steady / (n_params * 4 / MIB):.2f} x one float32 copy of the parameters (weights + m + v; gradients are freed between steps)")

def peak(B, S, checkpointing, repeats=3):
    if checkpointing: model.gradient_checkpointing_enable()
    else: model.gradient_checkpointing_disable()
    ids = batch(B, S)
    best, p = 1e9, 0
    for r in range(repeats + 1):                                   # the first run is a warm-up
        torch.cuda.synchronize(); torch.cuda.reset_peak_memory_stats()
        t0 = time.perf_counter()
        model(input_ids=ids, labels=ids).loss.backward()
        torch.cuda.synchronize(); dt = time.perf_counter() - t0
        p = torch.cuda.max_memory_allocated() / MIB
        opt.zero_grad(set_to_none=True)
        if r: best = min(best, dt)
    return p, best

print("\npeak memory of one forward + backward, sequence length 256, with and without activation checkpointing:")
print(f"{'batch':>6}{'tokens':>8} | {'peak MiB':>9}{'ms':>7} | {'peak MiB, checkpointed':>23}{'ms':>7}")
for B in (1, 2, 4):
    p0, t0 = peak(B, 256, False)
    p1, t1 = peak(B, 256, True)
    print(f"{B:>6}{B * 256:>8} | {p0:>9.0f}{t0 * 1e3:>7.0f} | {p1:>23.0f}{t1 * 1e3:>7.0f}")
```

```text
transformers 5.27.1, torch 2.14.1+cu130 | background load before the run: CPU 56% busy, GPU 51% busy with 1907 MiB of VRAM already in use
HuggingFaceTB/SmolLM2-135M: 134,515,008 parameters in float32 = 513 MiB per copy (weights, gradients, Adam m, Adam v)

one training step, batch 4 x 256 tokens, memory held by tensors at each point:
  after loading the model                          521 MiB   (weights)
  after the forward pass (loss computed)          2067 MiB   (+1546: activations kept for backward)
  after backward()                                1141 MiB   (activations freed, gradients added: +621)
  peak so far                                     2451 MiB
  after the FIRST optimizer.step()                2195 MiB   (Adam m and v are created now: +1053)
  after zero_grad(set_to_none=True)               1638 MiB   (gradients freed)
  after a second full step                        1638 MiB   (nothing new: the states already exist)

model states at rest: 1638 MiB = 3.19 x one float32 copy of the parameters (weights + m + v; gradients are freed between steps)

peak memory of one forward + backward, sequence length 256, with and without activation checkpointing:
 batch  tokens |  peak MiB     ms |  peak MiB, checkpointed     ms
     1     256 |      2395    154 |                    2398    354
     2     512 |      2613    233 |                    2399    409
     4    1024 |      3536    379 |                    2396    600
```

Reading it stage by stage:

1. **Weights: 521 MiB.** The parameters are 134,515,008 x 4 bytes = 513 MiB, plus 8 MiB that I did not trace (the model's own buffers are a few hundred bytes, and a scan of live GPU tensors in Lesson 05 found nothing else).
2. **After the forward pass: +1,546 MiB of activations**, three times the weights, for only 1,024 tokens. This memory exists for backward to use.
3. **After backward: activations are gone and gradients arrive**, +621 MiB, which is the 513 MiB of gradients plus about 108 MiB that I did not trace (the size equals this model's shared 28.3M-parameter embedding matrix, 108 MiB). The peak so far, 2,451 MiB, was during backward.
4. **The first `optimizer.step()` adds 1,053 MiB** (about two copies: AdamW's two moments; two exact copies would be 1,026). Nothing in forward or backward allocated this: **optimizer states are created lazily on the first step**, which is why a job can survive forward and backward and die on `step()`.
5. **After `zero_grad(set_to_none=True)` the gradients are freed** and the model sits at 1,638 MiB, which is 3.19 times one copy of the parameters, and a second full step allocates nothing new.
6. **The peak table.** Without checkpointing, the peak of forward plus backward grew with the batch: 2,395, 2,613 and 3,536 MiB for 256, 512 and 1,024 tokens. With **activation checkpointing** (`gradient_checkpointing_enable()`: keep only each layer's input and recompute the rest during backward) the peak stayed at about 2,398 MiB for all three: at batch 4 that is **32% lower, for 600 ms against 379 ms** (about 58% more time in this run, the price of re-running the forward pass). At batch 1 nothing is saved (2,395 against 2,398) because the peak is the fixed part (weights, optimizer states and gradients), not the activations. The timings were taken on a shared GPU; treat the percentages as indicative.

### Different optimizers, different state

The "first step creates the state" rule is a property of the optimizer, and the size is too. This program makes one step with four optimizers on the same model:

```python
import gc, torch
from transformers import AutoModelForCausalLM

MIB = 2**20
model = AutoModelForCausalLM.from_pretrained("HuggingFaceTB/SmolLM2-135M", dtype=torch.float32).cuda()
torch.nn.Module.train(model, True)
copy = sum(p.numel() for p in model.parameters()) * 4 / MIB
ids = torch.randint(0, model.config.vocab_size, (1, 128), device="cuda")
print(f"one float32 copy of the parameters = {copy:.0f} MiB; memory the optimizer adds on its first step():")
for label, make in (("SGD, no momentum", lambda ps: torch.optim.SGD(ps, lr=1e-3)),
                    ("SGD, momentum 0.9", lambda ps: torch.optim.SGD(ps, lr=1e-3, momentum=0.9)),
                    ("AdamW", lambda ps: torch.optim.AdamW(ps, lr=1e-4)),
                    ("Adafactor", lambda ps: torch.optim.Adafactor(ps, lr=1e-3))):
    opt = make(model.parameters())
    model(input_ids=ids, labels=ids).loss.backward()
    before = torch.cuda.memory_allocated()
    opt.step()
    added = (torch.cuda.memory_allocated() - before) / MIB
    print(f"  {label:<20}{added:8.0f} MiB  = {added / copy:5.2f} copies")
    opt.zero_grad(set_to_none=True); del opt; gc.collect(); torch.cuda.empty_cache()
```

```text
one float32 copy of the parameters = 513 MiB; memory the optimizer adds on its first step():
  SGD, no momentum           0 MiB  =  0.00 copies
  SGD, momentum 0.9        518 MiB  =  1.01 copies
  AdamW                   1043 MiB  =  2.03 copies
  Adafactor                  2 MiB  =  0.00 copies
```

Plain SGD keeps no state (0 copies), SGD with momentum keeps one copy of the parameters, AdamW two, and Adafactor, which stores factored row and column statistics instead of full matrices, added 2 MiB. The state of the optimizer you use, not "optimizer memory in general", is the number to put in a budget. The ledger above used the Adam figures.

### Inference: the KV cache is the variable cost

The third program loads SmolLM2-360M in bf16 and runs a prefill (the prompt pass) for several batch sizes and prompt lengths with the cache switched on, comparing the cache's real size with the formula $2 \times L \times g \times d_h \times 2$ bytes per token ($L$ layers, $g$ key/value heads, $d_h$ head dimension). It keeps only the last position's logits so the logits do not distort the measurement.

```python
import torch, transformers
from transformers import AutoModelForCausalLM
from common import load_report

MIB = 2**20
name = "HuggingFaceTB/SmolLM2-360M"
model = AutoModelForCausalLM.from_pretrained(name, dtype=torch.bfloat16).cuda().eval()
c = model.config
head_dim = c.hidden_size // c.num_attention_heads
per_token = 2 * c.num_hidden_layers * c.num_key_value_heads * head_dim * 2        # K and V, every layer, 2 bytes each
weights = torch.cuda.memory_allocated()
print(f"transformers {transformers.__version__}, torch {torch.__version__} | {load_report()}")
print(f"{name}: {sum(p.numel() for p in model.parameters()):,} parameters, weights in bf16 hold {weights / MIB:.0f} MiB of GPU memory")
print(f"config: {c.num_hidden_layers} layers, {c.num_attention_heads} query heads, {c.num_key_value_heads} key/value heads, head dim {head_dim} "
      f"-> formula: 2 x {c.num_hidden_layers} x {c.num_key_value_heads} x {head_dim} x 2 bytes = {per_token:,} bytes of cache per token\n")
print(f"{'batch':>6}{'tokens':>8} | {'cache by formula':>17}{'cache tensors summed':>22}{'memory growth':>15}{'peak above weights':>20}")
for B, S in ((1, 512), (1, 2048), (8, 512), (8, 1024), (16, 1024)):
    ids = torch.randint(0, c.vocab_size, (B, S), device="cuda")
    torch.cuda.synchronize(); torch.cuda.reset_peak_memory_stats()
    with torch.no_grad():
        out = model(input_ids=ids, use_cache=True, logits_to_keep=1)
    held = torch.cuda.memory_allocated() - weights - out.logits.numel() * out.logits.element_size() - ids.numel() * ids.element_size()
    cache_bytes = sum(t.numel() * t.element_size() for layer in out.cache.layers for t in (layer.keys, layer.values))
    peak = torch.cuda.max_memory_allocated() - weights
    print(f"{B:>6}{S:>8} | {B * S * per_token / MIB:>14.1f} MiB{cache_bytes / MIB:>19.1f} MiB{held / MIB:>12.1f} MiB{peak / MIB:>17.1f} MiB")
    del out, ids
```

```text
transformers 5.27.1, torch 2.14.1+cu130 | background load before the run: CPU 45% busy, GPU 66% busy with 4075 MiB of VRAM already in use
HuggingFaceTB/SmolLM2-360M: 361,821,120 parameters, weights in bf16 hold 704 MiB of GPU memory
config: 32 layers, 15 query heads, 5 key/value heads, head dim 64 -> formula: 2 x 32 x 5 x 64 x 2 bytes = 40,960 bytes of cache per token

 batch  tokens |  cache by formula  cache tensors summed  memory growth  peak above weights
     1     512 |           20.0 MiB               20.0 MiB        52.0 MiB             63.4 MiB
     1    2048 |           80.0 MiB               80.0 MiB       112.6 MiB            158.6 MiB
     8     512 |          160.0 MiB              160.0 MiB       192.6 MiB            283.8 MiB
     8    1024 |          320.0 MiB              320.0 MiB       352.6 MiB            533.9 MiB
    16    1024 |          640.0 MiB              640.0 MiB       672.6 MiB           1033.0 MiB
```

The formula matches the cache's real size to the digit in every row (20.0, 80.0, 160.0, 320.0 and 640.0 MiB), from the model's configuration alone: 32 layers, 5 key/value heads (this model shares them among 15 query heads), head dimension 64, 40,960 bytes per token. The "memory growth" column is the cache plus a constant 32 MiB of other things I did not trace; the peak is higher again (up to 1,033 MiB above the weights at 16 x 1,024 tokens) because the prefill also holds working buffers. The weights themselves held 704 MiB, against 690 MiB from parameters x 2 bytes: the 14 MiB difference is memory that I did not trace (Lesson 05 repeats this measurement and finds the model's buffers are only 256 bytes).

### Read the counters from the command line

```bash
nvidia-smi --query-gpu=memory.total,memory.used,memory.free --format=csv
python -c "import torch; free,total=torch.cuda.mem_get_info(); print(f'driver: {free/2**20:,.0f} MiB free of {total/2**20:,.0f} MiB;  torch: {torch.cuda.memory_allocated()} bytes allocated, {torch.cuda.memory_reserved()} reserved')"
```

```text
memory.total [MiB], memory.used [MiB], memory.free [MiB]
6113 MiB, 3280 MiB, 2597 MiB
```

```text
driver: 5,050 MiB free of 6,086 MiB;  torch: 0 bytes allocated, 0 reserved
```

Both are "the driver's view", and both include other processes' memory. This laptop had other jobs using the card, which is why `memory.used` was not near zero while the fresh Python process held nothing. The two commands also ran a moment apart, and other jobs' allocations moved in between, so they do not agree with each other to the megabyte; for your own process, trust `torch.cuda.memory_allocated()`, `memory_reserved()` and `max_memory_allocated()`.

---

## Going deeper: the optimization levers and what they cost

Once you know which category is too big, you know which lever to pull. Every lever trades memory against something else:

| Lever | Shrinks | Costs |
| :--- | :--- | :--- |
| Lower-precision weights (16 to 8 to 4 bits) | weights (and the cache, if quantised too) | some accuracy; needs kernel support |
| Smaller batch | activations, KV cache | lower throughput |
| Shorter context | KV cache, activations | less history the model can attend to |
| Activation checkpointing | activations | recomputation: 600 against 379 ms at batch 4 here |
| Freeze most parameters (LoRA) | gradients, optimizer states | limits what can be learned |
| Memory-efficient attention (Lesson 08) | attention-score activations | nothing in the result |
| Offload to CPU RAM or disk | weights, optimizer states | much slower: the link ran at 4.7 to 11.7 GB/s against about 200 inside the GPU (Lesson 00) |
| Parallelism across GPUs | each GPU's share of everything | more GPUs and communication (Lessons 09 to 11) |
| A larger or more numerous GPU | everything | money (Lessons 12 and 13) |

The cheapest levers remove waste (a format that does not hurt accuracy, a kernel that needs less scratch space); the expensive ones change what the system can do.

**The ZeRO paper's accounting.** The ZeRO paper (Rajbhandari et al.) splits training memory into "model states" (parameters, gradients, optimizer states) and "residual states" (activations, temporary buffers, fragmentation), and notes that model states "often consume the largest amount of memory"; for mixed-precision Adam the optimizer states are 12 of the 16 bytes per parameter. This lesson's measurements are the single-precision analogue: weights 1 copy, gradients 1, Adam 2, for 4 copies in all, which is also what the Accelerate documentation's "training using Adam" column prints for `bert-base-cased` (1.61 GB against a 413 MB model in float32, four times). Lesson 05 derives the mixed-precision count of 16 bytes per parameter.

**Why serving systems page the KV cache.** The vLLM paper (Kwon et al.) reports that for a 13B model on a 40 GB A100 roughly 65% of memory holds the static weights and close to 30% the dynamic request state, and that naive cache allocation wastes much of it to fragmentation and over-reservation. Its remedy, PagedAttention, allocates the cache in fixed-size blocks. The measurement above shows why that matters: the cache is the only category that grows with traffic.

**Fragmentation.** The PyTorch documentation describes how a workload whose allocation sizes change from step to step can leave unusable gaps inside the allocator's segments, and offers `PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True` ("instead of making one segment per allocation, it tries to make one segment (per stream) that grows as necessary"). I did not reproduce a fragmentation failure here: on a shared GPU it cannot be set up deterministically, and PyTorch retries an allocation after freeing its cached blocks, which hides small cases. For diagnosing one on a real job, `torch.cuda.memory._record_memory_history()` followed by `torch.cuda.memory._dump_snapshot(...)` records every allocation with a stack trace and the result opens in PyTorch's memory visualiser, which also shows out-of-memory events.

**The inference overhead rule of thumb.** Hugging Face's Accelerate documentation says that when performing inference "you can expect to add up to an additional 20%" beyond the memory needed to load the weights, attributed to an EleutherAI article, and that the loading estimate itself is "accurate within a few %" (413.68 MB measured against 413.18 MB estimated for `bert-base-cased` in float32). In this lesson's measurements the weights' own overhead was 14 MiB of 690, 2%, and the prefill peak was 1,033 MiB above the weights at the largest batch, so the right margin depends entirely on the workload.

**What this lesson did not measure.** The CUDA context's own size was not isolated (other jobs' memory on a shared card hides it), larger models were not run, and the speed cost of the Windows paging behaviour was observed but not measured in a controlled way.

---

## Hands-on lab: A Memory Ledger From Counters

**Goal.** By the end you will have watched weights, activations, gradients and optimizer states appear in a real training step, compared the KV-cache formula with the real cache, and produced an out-of-memory error on purpose.

**Setup.** Python with `torch` (CUDA build) and `transformers`, and the SmolLM2-135M and SmolLM2-360M model files (about 270 MB and 720 MB). Step 1 is standard-library Python. This lesson used `torch 2.14.1+cu130` and `transformers 5.27.1`. Keep your own runs small on a shared GPU.

### Step 1: Put your own scenario in the ledger

Copy `l04_ledger.py` and change `SCENARIOS` to a model and workload you care about (the parameter count from the model's safetensors index and the KV bytes per token from its `config.json`). Say which category dominates and which lever you would pull first.

### Step 2: Watch the allocator

Run `l04_alloc.py`. Write down tensors, reserved and driver-free after each line, and explain the line where reserved stays high after a `del`.

### Step 3: One training step

Run `l04_train.py` and fill in the stage table. Predict, before reading the output, whether the first `optimizer.step()` will increase memory and by about how many copies of the parameters.

### Step 4: The cache formula

Run `l04_kv.py`. Pick one row and reproduce the cache size by hand from the model's `config.json`.

### Change one thing and predict

In `l04_train.py` the optimizer is `AdamW`. **Before you run it**, predict the memory the first `step()` adds if it is plain SGD without momentum, and if it is SGD with momentum 0.9.

<details>
<summary>Answer</summary>

`l04_optim.py` ran all four and printed:

```text
one float32 copy of the parameters = 513 MiB; memory the optimizer adds on its first step():
  SGD, no momentum           0 MiB  =  0.00 copies
  SGD, momentum 0.9        518 MiB  =  1.01 copies
  AdamW                   1043 MiB  =  2.03 copies
  Adafactor                  2 MiB  =  0.00 copies
```

SGD without momentum keeps no state: 0 MiB. SGD with momentum keeps one buffer per parameter: 518 MiB, about one copy (1.01). AdamW, 1,043 MiB, about two copies. Adafactor, with factored statistics, 2 MiB. The first step is where the state appears in every case that has any.
</details>

### Stretch

Using the measured training peaks, work out the largest batch of 256-token sequences that this float32 135M model could train on a card with 6,086 MiB if nothing else were using it, with and without checkpointing, extrapolating linearly from the table. State the assumptions you make. No solution is given.

### What you should have noticed

The weights were the smallest part of the training footprint: 521 MiB of weights against 1,053 MiB of optimizer state, 513 MiB of gradients and up to 1,546 MiB of activations for a 1,024-token batch. The KV cache followed a formula exactly, and was as large as the weights at sixteen users. Freed memory stayed reserved. And on this Windows system the usual rule "out of memory means an error" was not what the driver always did.

---

## 6. Operational Validation Checkpoints

<details>
<summary><b>Checkpoint 1: A full fine-tune of a 7B model fits an 80 GiB card for forward and backward but fails at the first optimizer step. What happened, and what are two fixes?</b></summary>

**Scenario.** The job loads, runs forward and backward, and raises an out-of-memory error inside `optimizer.step()`.

**Answer.** Adam's states are created on the first step (this lesson's training table: nothing at forward or backward, +1,053 MiB on the first `step()` for a 513 MiB model). For 7B parameters that is two more copies on top of the weights and gradients already held. Fixes: freeze most parameters so only a small adapter has gradients and states (LoRA), or shard the states across GPUs (Lesson 11), or use an optimizer with less state (the table above: SGD with momentum one copy, Adafactor almost none). **Check to run:** print `torch.cuda.memory_allocated()` before and after the first `step()`.
</details>

<details>
<summary><b>Checkpoint 2: A chat server runs fine in a test with one user and dies in production under load. Which category do you suspect, and how do you confirm it?</b></summary>

**Scenario.** One request at a time is fine; many concurrent requests crash it with an out-of-memory error some minutes in.

**Answer.** The KV cache, which scales with concurrent sequences x their length while the weights are constant (16 x 1,024 tokens held 640 MiB against 20 MiB for one 512-token user). Confirm by logging allocated and reserved memory against the number of active sequences: steady growth tracking load points to the cache; growth in reserved but not allocated memory points to fragmentation. **Check to run:** the KV formula from the model's `config.json` times the sequences you admit, compared with the free memory after loading. Quantising only the weights would not help.
</details>

<details>
<summary><b>Checkpoint 3: `nvidia-smi` still shows several GiB used after `del model` in a notebook. Is that a leak?</b></summary>

**Scenario.** A model was deleted, and the card still looks full.

**Answer.** Not necessarily. PyTorch's caching allocator keeps freed blocks reserved (this lesson: 770 MiB held with only 256 MiB in tensors after a `del`, back to 256 after `empty_cache()`). Compare `memory_allocated()` with `memory_reserved()`: if allocated is small and reserved is large it is cache; if allocated stays large something still references tensors (a list, a global, a traceback). The notebook's last exception also keeps references alive. **Check to run:** `torch.cuda.empty_cache()` and then the two counters.
</details>

---

## Key takeaways

- **What occupies GPU memory?** Weights, gradients and optimizer states (training), activations (training), the KV cache (inference), and runtime overhead; the first three are fixed by the model, the next two scale with the work.
- **When does the optimizer's memory appear?** At the first `optimizer.step()`: AdamW added 1,043 to 1,053 MiB (about two copies of a 513 MiB model) at that call, none during forward or backward.
- **How big are activations?** For 1,024 tokens through a 135M model they were 1,546 MiB, three times the weights, and activation checkpointing cut the peak by 32% at batch 4 for about 58% more time.
- **What is the KV cache formula?** $2 \times \text{layers} \times \text{KV heads} \times \text{head dimension} \times \text{bytes}$ per token; it matched the real cache exactly (40,960 bytes per token, 640 MiB for 16 x 1,024 tokens).
- **Why did 4-bit weights not fit sixteen users?** The 8B model's cache for 16 x 4,096 tokens is 8,192 MiB, twice the 4-bit weights, and quantising weights does not touch it.
- **Is `nvidia-smi` the same as PyTorch's memory?** No: the allocator keeps freed blocks reserved (770 MiB held with 256 MiB in tensors), and the driver's view includes other processes.
- **Does optimizer choice matter?** Yes: SGD kept 0 copies, SGD with momentum 1.01, AdamW 2.03 and Adafactor about 0.
- **Does out of memory always mean an error?** Not on this Windows driver: requests beyond the card were accepted and the system paged, which is a slowdown rather than a crash.

## Glossary: terms in one line

- **VRAM**: the GPU's own memory, a fixed-size pool shared by everything on the device.
- **activations**: intermediate forward results kept for the backward pass; grow with batch x sequence x layers.
- **KV cache**: stored keys and values of earlier tokens, so generation does not recompute them.
- **optimizer state**: per-parameter running statistics (Adam's two moments) created on the first step.
- **caching allocator**: PyTorch's pool that keeps freed GPU memory reserved for reuse.
- **allocated vs reserved**: bytes held by live tensors versus bytes held by the allocator.
- **activation checkpointing**: keeping only layer inputs and recomputing the rest in backward, trading time for memory.
- **OOM (out of memory)**: an allocation request the device cannot satisfy; the point of failure names the category.

---

## Further Reading & Sources

- [ZeRO: Memory Optimizations Toward Training Trillion Parameter Models (Rajbhandari et al., 2019)](https://arxiv.org/abs/1910.02054) (read 2026-12-24) - model states against residual states, and the optimizer states' share.
- [Efficient Memory Management for Large Language Model Serving with PagedAttention (Kwon et al., 2023)](https://arxiv.org/abs/2309.06180) (read 2026-12-24) - the 65% weights and about 30% request-state split for a 13B model on a 40 GB A100.
- [PyTorch notes: CUDA semantics, memory management](https://docs.pytorch.org/docs/2.16/notes/cuda.html) (read 2026-12-24) - the caching allocator, why `nvidia-smi` shows cached memory as used, `expandable_segments`.
- [PyTorch: Understanding CUDA Memory Usage](https://docs.pytorch.org/docs/2.16/torch_cuda_memory.html) (read 2026-12-24) - recording and visualising memory snapshots, including out-of-memory events.
- [Hugging Face Accelerate: Model memory estimator](https://huggingface.co/docs/accelerate/usage_guides/model_size_estimator) (read 2026-12-24) - the "training using Adam" column and the "up to 20% more for inference" note.
- [SmolLM2-135M](https://huggingface.co/HuggingFaceTB/SmolLM2-135M) and [SmolLM2-360M](https://huggingface.co/HuggingFaceTB/SmolLM2-360M) - the models measured here; their `config.json` files give the layer, head and width numbers used for the KV formula.

---

## Next

Continue to **[05-calculating-a-models-memory-requirements](../05-calculating-a-models-memory-requirements/README.md)** to turn each category into an exact formula computed from a model's `config.json` and check it against real parameter counts, real file sizes and real counters.
