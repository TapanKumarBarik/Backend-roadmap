# Module 11: Context Windows Explained

> **Prerequisites:** [Module 07: Comparing Tokenizers Across Models](../07-comparing-tokenizers-across-models/README.md), [Module 08: Vocabulary Size Tradeoffs](../08-vocabulary-size-tradeoffs/README.md)  
> **Estimated Reading Time:** 25 minutes  
> **Target Audience:** AI Infrastructure Engineers, Backend Architects, LLM Performance Engineers

> [!TIP]
> **The Golden Rule of Context Windows**  
> Context window size is not merely an API limit; it is a **quadratic compute cost and a linear memory cost**. Attention computation grows with the square of the sequence length ($\mathcal{O}(N^2)$), while Key-Value (KV) cache memory grows linearly ($\mathcal{O}(N)$) per concurrent request. Never send unbudgeted context to an LLM: allocate fixed input reservations, budget dedicated completion headroom, and structure context to counter "Lost in the Middle" attention degradation.

---

## 1. Visual Mental Models & Computational Foundations

When querying an LLM, the "context window" encompasses the **combined sum of all input tokens plus the maximum generated output tokens**. It is a single unified sequence processed by the underlying transformer decoder.

### The Unified Token Budget

```
Total Context Window Budget (e.g., 128,000 Tokens)
┌─────────────────────────────────────────────────────────────────────────────┐
│ System Prompt │ Chat History │ RAG / Retrieved Context │ User Query │ Max New Tokens │
└─────────────────────────────────────────────────────────────────────────────┘
  ◄────────────────────────── Input Sequence ($N_{\text{in}}$) ─────────────────────────► ◄─ Completion ($N_{\text{out}}$) ─►
```

If $N_{\text{in}} + N_{\text{out}} > \text{Context Window}$, the engine either rejects the request immediately with an HTTP 400 (`context_length_exceeded`) or abruptly terminates generation mid-sentence.

---

### Why Attention Compute Scales Quadratically ($\mathcal{O}(N^2)$)

In standard multi-head self-attention, every token must compute an attention score with every previous token via the dot product of Query and Key vectors:

$$\text{Attention}(Q, K, V) = \text{softmax}\left(\frac{Q K^T}{\sqrt{d_k}}\right) V$$

The $Q K^T$ matrix has dimensions $(N \times N)$. Doubling sequence length $N$ quadruples the total scalar floating-point operations (FLOPs) required for attention:

```mermaid
flowchart TD
    A1["1,024 tokens: 1x"] --> A2["4,096 tokens: 16x"]
    A2 --> A3["32,768 tokens: 1,024x"]
    A3 --> A4["131,072 tokens: 16,384x"]
```

A 128x increase in sequence length (1,024 to 131,072 tokens) means **$128^2 = 16{,}384$ times** the attention operations (the Section 5 program prints the absolute figures for Llama-3.1-70B). Techniques such as [FlashAttention](https://arxiv.org/abs/2205.14135) reduce the memory traffic of attention, but not this growth in operations.

---

### The KV-Cache Memory Trap: Linear VRAM Consumption

During autoregressive generation, previously computed Key ($K$) and Value ($V$) activation tensors are cached in GPU High Bandwidth Memory (HBM) to avoid recomputing past tokens on every forward step.

```mermaid
sequenceDiagram
    autonumber
    participant C as Client API
    participant E as vLLM Engine
    participant H as GPU HBM3

    C->>E: Send 32k token prompt
    E->>H: Prefill: compute and store K, V for every prompt token
    loop Token-by-Token Decode
        E->>H: Read 32k+ K, V -> Append 1 new K, V
        E-->>C: Stream generated token
    end
```

The precise memory footprint for the KV cache across a batch is governed by the formula:

$$\text{Memory}_{\text{KV}} = 2 \times n_{\text{layers}} \times n_{\text{heads\_kv}} \times d_{\text{head}} \times N_{\text{seq}} \times B \times P_{\text{bytes}}$$

Where:
- $2$ accounts for storing both Keys and Values.
- $n_{\text{layers}}$ is the number of transformer layers.
- $n_{\text{heads\_kv}}$ is the number of KV attention heads (reduced via Grouped-Query Attention).
- $d_{\text{head}}$ is the projection dimension per head (typically 128).
- $N_{\text{seq}}$ is the sequence length (tokens).
- $B$ is the concurrent batch size.
- $P_{\text{bytes}}$ is the floating-point precision ($2$ for FP16/BF16, $1$ for FP8).

---

## 2. Attention Architecture & KV-Cache Sizing Grid

Many modern architectures use **Grouped-Query Attention (GQA)** or **Multi-Query Attention (MQA)** so several query heads share one KV head, which shrinks the KV cache by the sharing ratio compared with **Multi-Head Attention (MHA)**:

```mermaid
flowchart TD
    MHA["MHA (Legacy): 32 Query Heads <-> 32 KV Heads (1:1)"] --> GQA["GQA (Llama 3.1 8B): 32 Query Heads <-> 8 KV Heads (4:1)"]
    GQA --> MQA["MQA: 32 Query Heads <-> 1 KV Head (32:1)"]
```

### KV-Cache Sizing per Single Sequence at FP16 (computed from each model's `config.json`)

| Model | Attention | Layers | Query / KV heads | KV cache per token | 4,096 tokens | 32,768 tokens | 131,072 tokens |
| :--- | :--- | ---: | :--- | ---: | ---: | ---: | ---: |
| **Llama-2-7B** | MHA | 32 | 32 / 32 | 512 KiB | 2.00 GiB | 16.00 GiB | 64.00 GiB* |
| **Llama-2-70B** | GQA | 80 | 64 / 8 | 320 KiB | 1.25 GiB | 10.00 GiB | 40.00 GiB* |
| **Llama-3.1-8B** | GQA | 32 | 32 / 8 | 128 KiB | 0.50 GiB | 4.00 GiB | 16.00 GiB |
| **Llama-3.1-70B** | GQA | 80 | 64 / 8 | 320 KiB | 1.25 GiB | 10.00 GiB | 40.00 GiB |
| **Mistral-NeMo-12B** | GQA | 40 | 32 / 8 | 160 KiB | 0.62 GiB | 5.00 GiB | 20.00 GiB |
| **Qwen2.5-72B** | GQA | 80 | 64 / 8 | 320 KiB | 1.25 GiB | 10.00 GiB | 40.00 GiB* |

\*For comparison only: Llama 2 was trained with a 4,096-token context and Qwen2.5-72B's `config.json` says 32,768 (longer contexts need extra techniques).

Two things in this table contradict a common belief. Llama-2-70B already uses GQA (8 KV heads), so it is not the "legacy MHA" model: among these, only Llama-2-7B is MHA. And the KV cache is a *per-sequence* cost that multiplies with the number of requests in flight.

<!-- play: genai-context-window -->

---

## 3. Positional Degradation: The "Lost in the Middle" Effect

Liu et al. ([*Lost in the Middle: How Language Models Use Long Contexts*](https://arxiv.org/abs/2307.03172)) tested models on multi-document question answering and key-value retrieval while moving the position of the relevant information. Their finding, in their words: "performance is often highest when relevant information occurs at the beginning or end of the input context", and it drops when the information sits in the middle, even for models built for long contexts. That gives a U-shaped accuracy curve over position. The size of the dip depends on the model and the task, so this lesson shows no numbers: test your own model on your own documents.

### Architectural Placement Strategy
- **Prompt Primacy:** Place core system instructions, security guardrails, and role definitions at the absolute beginning ($0\%\text{--}10\%$).
- **Prompt Recency:** Place the direct user question and immediate task execution instructions at the absolute end ($90\%\text{--}100\%$).
- **Middle Insulation:** Place large, semi-structured reference documents, logs, or secondary conversation history in the middle ($30\%\text{--}70\%$), knowing that recall on nuanced details buried here drops significantly without explicit chain-of-thought retrieval prompts.

---

## 4. Worked Example: Sizing a Long-Context Deployment by KV Cache

> [!NOTE]
> **A constructed scenario, not a real incident.** The setup below is invented to show how the mechanism fails. It names no real company, team or date. Any number that is computed from the stated assumptions shows its arithmetic; nothing here is a measurement from a real system.

**Setup (assumptions).** A team serves `Llama-3.1-70B` for a feature that summarizes long filings of about 85,000 tokens. They run it on eight 80 GB accelerators, 640 GB in all. In 16-bit weights the model takes about 70B x 2 bytes = 140 GB. After activations and a safety margin they assume **400 GiB** is left for the KV cache. They set `max_model_len` to 131,072 and leave concurrency at its default, expecting the server to cope.

**The arithmetic (Section 5 program, from the model's config: 80 layers, 8 KV heads, head dimension 128, 2 bytes).**

- KV bytes per token: $2 \times 80 \times 8 \times 128 \times 2 = 327{,}680$ bytes, which is 320 KiB.
- One 85,000-token request, in 16-token blocks: about **25.9 GiB**.
- The pool holds $400 / 25.9 = 15$ such requests (rounded down).
- If 40 analysts submit at once: $40 \times 25.9 \approx 1{,}038$ GiB, **2.6 times** the assumed pool.

So at most 15 of the 40 can have their cache resident at the same time. What happens to the other 25 depends on the server and its settings (queueing, or evicting and recomputing someone else's cache), but in every case latency for someone grows, and nothing in the request itself warned the caller.

```mermaid
sequenceDiagram
    autonumber
    participant Users as 40 simultaneous requests
    participant Server as Inference server
    participant Pool as KV cache pool (assumed 400 GiB)

    Users->>Server: 40 requests, each about 85,000 tokens
    Server->>Pool: each needs 25.9 GiB
    Note over Pool: room for 15
    Pool-->>Server: 25 requests cannot be resident
    Server-->>Users: queueing or preemption: latency grows
```

### What Went Wrong, and the Fix

- **The flaw**: sizing by *model weights* and the *maximum context length*, without multiplying the per-request KV cache by the number of concurrent long requests.
- **The fix** (all from the same arithmetic):
  1. Compute KV bytes per token from the config, then requests-that-fit = pool / (tokens per request x bytes per token). Put that number in the capacity plan.
  2. Cap concurrency for long-context requests at the number that fits, and queue the rest at the gateway, where waiting is cheap, instead of inside the engine.
  3. Reduce the cost per request: a smaller KV precision (FP8 halves it), a model with fewer KV heads, or a shorter context for requests that do not need it.
---

## 5. Runnable Python Example

The program below uses only the standard library, so the Run button on it runs it in your browser. The output shown was produced by running it.

### Python (`kv_cache_simulator.py`)

```python
"""
kv_cache_simulator.py
Exact KV-cache memory per token, per request and per GPU pool, from the numbers in a model's config.json,
plus the quadratic attention work. Standard library only.
"""
from dataclasses import dataclass
import math

GIB = 1024 ** 3


@dataclass
class ArchitectureSpec:
    name: str
    num_layers: int
    num_heads: int
    num_kv_heads: int
    head_dim: int
    precision_bytes: int = 2  # 2 for FP16/BF16, 1 for FP8
    block_size: int = 16      # a PagedAttention block holds this many tokens


def kv_bytes_per_token(spec: ArchitectureSpec) -> int:
    """Keys and values (the 2), for every layer, for every KV head."""
    return 2 * spec.num_layers * spec.num_kv_heads * spec.head_dim * spec.precision_bytes


def kv_cache_gib(spec: ArchitectureSpec, seq_len: int) -> float:
    return kv_bytes_per_token(spec) * seq_len / GIB


def paged_kv_cache_gib(spec: ArchitectureSpec, seq_len: int) -> float:
    """PagedAttention allocates whole blocks, so the last block may be partly empty."""
    blocks = math.ceil(seq_len / spec.block_size)
    return blocks * spec.block_size * kv_bytes_per_token(spec) / GIB


def attention_tflops(spec: ArchitectureSpec, seq_len: int) -> float:
    """QK^T and attention x V: about 4 * layers * heads * head_dim * N^2 operations (a causal mask roughly halves it)."""
    return 4 * spec.num_layers * spec.num_heads * spec.head_dim * seq_len ** 2 / 1e12


# Values read from each model's config.json (public Hugging Face copies).
MODELS = [
    ArchitectureSpec("Llama-2-7B (MHA)", 32, 32, 32, 128),
    ArchitectureSpec("Llama-2-70B (GQA)", 80, 64, 8, 128),
    ArchitectureSpec("Llama-3.1-8B (GQA)", 32, 32, 8, 128),
    ArchitectureSpec("Llama-3.1-70B (GQA)", 80, 64, 8, 128),
    ArchitectureSpec("Mistral-NeMo-12B (GQA)", 40, 32, 8, 128),
    ArchitectureSpec("Qwen2.5-72B (GQA)", 80, 64, 8, 128),
]

if __name__ == "__main__":
    print("=== KV CACHE PER SEQUENCE, FP16 (GiB) ===")
    print(f"{'Model':<24} | {'KiB/token':>9} | {'4,096':>7} | {'32,768':>7} | {'131,072':>8}")
    print("-" * 70)
    for spec in MODELS:
        per_token_kib = kv_bytes_per_token(spec) / 1024
        row = " | ".join(f"{kv_cache_gib(spec, n):>{w}.2f}" for n, w in ((4096, 7), (32768, 7), (131072, 8)))
        print(f"{spec.name:<24} | {per_token_kib:>9.0f} | {row}")

    print("\n=== QUADRATIC ATTENTION WORK, Llama-3.1-70B ===")
    spec = MODELS[3]
    base = attention_tflops(spec, 1024)
    for n in (1024, 4096, 32768, 131072):
        print(f"  {n:>7,} tokens: {attention_tflops(spec, n):>10,.1f} TFLOPs per prompt  ({attention_tflops(spec, n) / base:>8,.0f}x the 1,024-token cost)")

    print("\n=== HOW MANY 85,000-TOKEN REQUESTS FIT? (Llama-3.1-70B, assumed 400 GiB left for KV cache) ===")
    per_request = paged_kv_cache_gib(spec, 85_000)
    pool = 400
    print(f"  One request needs {per_request:.1f} GiB of KV cache")
    print(f"  {pool} GiB holds {int(pool // per_request)} such requests; 40 at once would need {40 * per_request:,.0f} GiB")
```

**Output:**

```text
=== KV CACHE PER SEQUENCE, FP16 (GiB) ===
Model                    | KiB/token |   4,096 |  32,768 |  131,072
----------------------------------------------------------------------
Llama-2-7B (MHA)         |       512 |    2.00 |   16.00 |    64.00
Llama-2-70B (GQA)        |       320 |    1.25 |   10.00 |    40.00
Llama-3.1-8B (GQA)       |       128 |    0.50 |    4.00 |    16.00
Llama-3.1-70B (GQA)      |       320 |    1.25 |   10.00 |    40.00
Mistral-NeMo-12B (GQA)   |       160 |    0.62 |    5.00 |    20.00
Qwen2.5-72B (GQA)        |       320 |    1.25 |   10.00 |    40.00

=== QUADRATIC ATTENTION WORK, Llama-3.1-70B ===
    1,024 tokens:        2.7 TFLOPs per prompt  (       1x the 1,024-token cost)
    4,096 tokens:       44.0 TFLOPs per prompt  (      16x the 1,024-token cost)
   32,768 tokens:    2,814.7 TFLOPs per prompt  (   1,024x the 1,024-token cost)
  131,072 tokens:   45,036.0 TFLOPs per prompt  (  16,384x the 1,024-token cost)

=== HOW MANY 85,000-TOKEN REQUESTS FIT? (Llama-3.1-70B, assumed 400 GiB left for KV cache) ===
  One request needs 25.9 GiB of KV cache
  400 GiB holds 15 such requests; 40 at once would need 1,038 GiB
```

## 6. Practical Hands-On Verification Workflows

### Verification 1: Measuring Real Characters-Per-Token Ratios

Run this verification script to inspect how character density fluctuates between text domains:

```bash
python -c "
import tiktoken
enc = tiktoken.get_encoding('cl100k_base')

samples = {
    'English Prose': 'Large language models process input text by tokenizing words into subwords.',
    'Python Code': 'def calculate_vram(layers=32, heads=8, dim=128):\n    return layers * heads * dim * 2',
    'JSON Payload': '{\"user_id\": 10928, \"roles\": [\"admin\", \"billing\"], \"active\": true}',
    'Raw Numbers': '984712039481203948102934810293481029348'
}

for name, text in samples.items():
    tokens = enc.encode(text)
    ratio = len(text) / len(tokens)
    print(f'{name:<15}: Chars={len(text):<3} Tokens={len(tokens):<3} Ratio={ratio:.2f} chars/token')
"
```

**Expected Output:**
```
English Prose  : Chars=75  Tokens=14  Ratio=5.36 chars/token
Python Code    : Chars=84  Tokens=26  Ratio=3.23 chars/token
JSON Payload   : Chars=65  Tokens=22  Ratio=2.95 chars/token
Raw Numbers    : Chars=39  Tokens=13  Ratio=3.00 chars/token
```

Four short samples are not a benchmark: they show that the ratio of characters to tokens is not constant (prose packs more characters into a token than code, JSON or digits), so a "4 characters per token" budget is a rough guide only.

### Verification 2: Live Query of vLLM PagedAttention VRAM Utilization

When hosting open models with vLLM, its Prometheus endpoint exposes KV-cache saturation. This needs a running server and was **not run** for this lesson. Metric names change between vLLM versions; the current [vLLM metrics design page](https://docs.vllm.ai/en/latest/design/metrics/) documents `vllm:kv_cache_usage_perc` ("Fraction of used KV cache blocks (0-1)"), and older versions used other names, so list what your server exposes first:

```bash
curl -s http://localhost:8000/metrics | grep -E "^vllm:.*(cache_usage|num_requests_waiting)"
```

*Output interpretation:*
- the cache-usage gauge, between `0.0` and `1.0`: close to `1.0` means almost every KV block is in use, and new requests will wait or force an eviction;
- `vllm:num_requests_waiting`: greater than `0` means requests are queued, often because there is no KV room.

---

## Going deeper: where "quadratic" starts to hurt, and what a KV block is

Two things in this lesson are stated and not worked: that attention costs the square of the length, and that the KV cache is allocated in blocks. Both have numbers you can compute.

**Counting the quadratic.** Attention for one head and one layer, on a prompt of N tokens with head dimension d, does two things for every token: a dot product of length d with every token it may look at (the scores), then a weighted sum of d-long vectors over the same tokens. For N tokens that is N × N × d multiply-adds for each, so **2dN² multiply-adds**, which is 4dN² FLOPs: the formula of the Section 5 program, per head and layer. Lab Step 1 counts the multiply-adds in a plain-Python attention and finds exactly 2dN² (131,072 at N = 128, d = 4) and exactly 4 times more for every doubling. With a causal mask a token looks only backwards, so the count is 2d × N(N+1)/2: 0.504 of the full count at N = 128, which approaches one half.

**But the whole prompt is not quadratic.** A transformer layer also multiplies every token by its weight matrices (the projections and the feed-forward network), at 2 FLOPs per weight per token, and that part grows only linearly with N. For Llama-3.1-70B the layers hold 855,638,016 weights each (attention 150,994,944, feed-forward 704,643,072; lab Step 2 rebuilds the model's 70,553,706,496 parameters from its config and finds 2 × that equal to the 141,107,412,992 bytes in the published safetensors index). So the layers' matrix work is 2 × 80 × 855,638,016, which is 136.9 GFLOPs per token, while attention is 4 × 80 × 64 × 128 = 2,621,440 × N² FLOPs. Setting them equal:

$$4 L\, Q\, d\, N^2 = 2 L\, W\, N \quad\Longrightarrow\quad N^{*} = \frac{W}{2\, Q\, d} = \frac{855{,}638{,}016}{2 \times 64 \times 128} \approx 52{,}000 \text{ tokens}$$

Below about 52,000 tokens the matrix products cost more than attention (about 104,000 with a causal mask, which halves attention); above it attention takes over. In the lab, attention is 1.9% of the work at 1,024 tokens, 7.3% at 4,096, 38.6% at 32,768 and 71.5% at 131,072, and doubling the prompt multiplies the total by 2.04 at the short end and 3.11 at the long end, never the 4 of the textbook rule. The square is real, and it dominates only on long prompts.

**What this does not say.** These are operation counts, not seconds: nothing here measures latency, and generating tokens one at a time is limited by how fast the weights and the KV cache can be read, which counting FLOPs does not show. FlashAttention (the lesson's link) changes how attention reads memory, not these counts.

**A KV block.** The cache holds 320 KiB per token for Llama-3.1-70B (2 × 80 layers × 8 KV heads × 128 × 2 bytes). A server that allocates it in **blocks** of 16 tokens (the idea of PagedAttention: [Kwon et al.](https://arxiv.org/abs/2309.06180), whose abstract says memory "can be significantly wasted by fragmentation and redundant duplication" when KV memory is managed inefficiently) hands a request a new block whenever its last one fills, so a request wastes at most 15 tokens. A request of 85,000 tokens takes 5,313 blocks, which is 85,008 token slots, 8 of them empty: 25.94 GiB. Compare a policy that reserves room for the longest allowed request (131,072 tokens, 40 GiB) up front for every request: lab Step 3 shows it fits 10 requests in the 400 GiB pool whatever their length, where blocks fit 15 requests of 85,000 tokens, 40 of 32,000 and 163 of 8,000. The reserve-the-maximum row is a hypothetical policy used for contrast, and the 400 GiB is the lesson's own assumption; the paper's measured gains (it reports 2 to 4 times the throughput of the systems it compared with) are theirs, not something this lab reproduced.

---

## Hands-on lab: count the square, find the crossover, size the pool, fit a prompt

**Goal.** By the end you will have counted the multiply-adds in a real attention loop, found the length at which attention overtakes the rest of the layer's arithmetic for Llama-3.1-70B, sized a KV pool with and without blocks and without GQA, and fitted a conversation into a context window with real token counts.

**Setup.** Steps 1 to 3 are standard-library Python (Run button). Step 4 needs `pip install transformers` (`transformers` 5.27.1 and `tokenizers` 0.23.3 produced the output) and downloads the Llama 3 tokenizer files, about 9 MB, no weights; a warning that PyTorch was not found is harmless.

### Step 1: Count the multiply-adds in attention

```python
import math
import random


def attention(q, k, v, causal=False):
    """Naive single-head attention. Returns the output rows and the number of multiply-adds it spent."""
    n, d = len(q), len(q[0])
    madds = 0
    out = []
    for i in range(n):
        limit = i + 1 if causal else n              # a causal mask lets token i see tokens 0..i only
        scores = []
        for j in range(limit):
            scores.append(sum(q[i][t] * k[j][t] for t in range(d)) / math.sqrt(d))
            madds += d                              # one dot product of length d
        top = max(scores)
        weights = [math.exp(s - top) for s in scores]
        total = sum(weights)
        weights = [w / total for w in weights]
        row = [0.0] * d
        for j in range(limit):
            for t in range(d):
                row[t] += weights[j] * v[j][t]
                madds += 1                          # one multiply-add of the weighted sum
        out.append(row)
    return out, madds


rng = random.Random(0)
D = 4
print(f"head dimension d = {D}; multiply-adds for one head in one layer")
print(f"{'N':>5} {'full':>9} {'x previous':>10} {'2*d*N^2':>9} {'causal':>9} {'causal / full':>13}")
previous = None
for n in (8, 16, 32, 64, 128):
    q, k, v = ([[rng.random() for _ in range(D)] for _ in range(n)] for _ in range(3))
    _, full = attention(q, k, v)
    _, causal = attention(q, k, v, causal=True)
    assert full == 2 * D * n * n and causal == 2 * D * n * (n + 1) // 2
    print(f"{n:>5} {full:>9,} {(f'{full / previous:.2f}' if previous else '-'):>10} {2 * D * n * n:>9,} {causal:>9,} {causal / full:>13.3f}")
    previous = full
```

**Output:**

```text
head dimension d = 4; multiply-adds for one head in one layer
    N      full x previous   2*d*N^2    causal causal / full
    8       512          -       512       288         0.562
   16     2,048       4.00     2,048     1,088         0.531
   32     8,192       4.00     8,192     4,224         0.516
   64    32,768       4.00    32,768    16,640         0.508
  128   131,072       4.00   131,072    66,048         0.504
```

The count is exactly 2dN² and every doubling of N multiplies it by exactly 4. The causal version (a token sees only itself and the tokens before it) does 2d × N(N+1)/2 and falls toward half of the full count (0.504 at N = 128).

### Step 2: When does attention overtake the rest?

```python
# Llama-3.1-70B, from its config.json (the public copies on Hugging Face agree)
LAYERS, HIDDEN, INTERMEDIATE, VOCAB = 80, 8192, 28672, 128256
Q_HEADS, KV_HEADS, HEAD_DIM = 64, 8, 128

attention_weights = 2 * HIDDEN * HIDDEN + 2 * HIDDEN * KV_HEADS * HEAD_DIM    # Q and O are HIDDEN x HIDDEN; K and V are HIDDEN x (KV heads x head dim)
mlp_weights = 3 * HIDDEN * INTERMEDIATE                                       # gate, up and down projections
layer_weights = attention_weights + mlp_weights
parameters = LAYERS * (layer_weights + 2 * HIDDEN) + HIDDEN + 2 * VOCAB * HIDDEN   # + the norm weights and the input and output embeddings
print(f"parameters from the config: {parameters:,}")
assert parameters * 2 == 141_107_412_992      # 2 bytes each = the total_size in the model's model.safetensors.index.json
print(f"x 2 bytes = {parameters * 2:,} bytes = the total_size in the published safetensors index")

# One prompt of N tokens (prefill). A matrix product costs 2 FLOPs per weight per token.
per_token_linear = 2 * LAYERS * layer_weights                    # the layers' matrix products, per token
per_token_sq_attention = 4 * LAYERS * Q_HEADS * HEAD_DIM         # QK^T and attention x V, times N^2 (the lesson's formula)
print(f"\nlinear work: {per_token_linear / 1e9:.1f} GFLOPs per token; attention work: {per_token_sq_attention:,} x N^2 FLOPs")
print(f"{'N':>8} {'linear TFLOPs':>14} {'attention TFLOPs':>17} {'attention share':>16} {'total vs row above':>18}")
previous_total = None
for n in (1024, 2048, 4096, 8192, 16384, 32768, 65536, 131072):
    linear = per_token_linear * n / 1e12
    attention = per_token_sq_attention * n * n / 1e12
    total = linear + attention
    growth = f"{total / previous_total:.2f}" if previous_total else "-"
    print(f"{n:>8,} {linear:>14,.1f} {attention:>17,.1f} {attention / total:>15.1%} {growth:>18}")
    previous_total = total

crossover = layer_weights / (2 * Q_HEADS * HEAD_DIM)             # attention FLOPs = linear FLOPs when 4*Q*d*N^2 = 2*W*N
print(f"\nattention work equals the layers' matrix work at N = {crossover:,.0f} tokens (about {2 * crossover:,.0f} with a causal mask)")
```

**Output:**

```text
parameters from the config: 70,553,706,496
x 2 bytes = 141,107,412,992 bytes = the total_size in the published safetensors index

linear work: 136.9 GFLOPs per token; attention work: 2,621,440 x N^2 FLOPs
       N  linear TFLOPs  attention TFLOPs  attention share total vs row above
   1,024          140.2               2.7            1.9%                  -
   2,048          280.4              11.0            3.8%               2.04
   4,096          560.8              44.0            7.3%               2.08
   8,192        1,121.5             175.9           13.6%               2.15
  16,384        2,243.0             703.7           23.9%               2.27
  32,768        4,486.0           2,814.7           38.6%               2.48
  65,536        8,972.0          11,259.0           55.7%               2.77
 131,072       17,944.0          45,036.0           71.5%               3.11

attention work equals the layers' matrix work at N = 52,224 tokens (about 104,448 with a causal mask)
```

The assertion passes: the layer shapes of the config give 70,553,706,496 parameters, and at 2 bytes each that is the published size. The attention column matches the lesson's own table (2.7, 44.0, 2,814.7, 45,036.0 TFLOPs at 1,024, 4,096, 32,768 and 131,072 tokens), and next to the matrix-product column it is 1.9% of the work at 1,024 tokens and 71.5% at 131,072. The break-even is about 52,000 tokens (about 104,000 with a causal mask), matching the formula in the text.

### Step 3: Size a KV pool

```python
import math

GIB = 1024 ** 3
LAYERS, KV_HEADS, HEAD_DIM, PRECISION = 80, 8, 128, 2        # Llama-3.1-70B, 16-bit cache
BLOCK = 16                                                   # tokens per PagedAttention block
POOL_GIB = 400                                               # the lesson's ASSUMED room for the cache
MAX_MODEL_LEN = 131_072


def bytes_per_token(kv_heads=KV_HEADS):
    return 2 * LAYERS * kv_heads * HEAD_DIM * PRECISION


def reserved_gib(tokens, kv_heads=KV_HEADS):
    """Reserve room for the longest possible request, whatever this one needs."""
    return MAX_MODEL_LEN * bytes_per_token(kv_heads) / GIB


def paged_gib(tokens, kv_heads=KV_HEADS):
    """Allocate whole blocks as the request grows."""
    return math.ceil(tokens / BLOCK) * BLOCK * bytes_per_token(kv_heads) / GIB


print(f"{bytes_per_token():,} bytes per token = {bytes_per_token() / 1024:.0f} KiB; pool = {POOL_GIB} GiB")
print(f"{'tokens per request':>18} | {'reserve max length':>20} | {'paged blocks':>26} | {'paged waste':>12}")
for tokens in (1_000, 8_000, 32_000, 85_000):
    fit_reserved = int(POOL_GIB // reserved_gib(tokens))
    fit_paged = int(POOL_GIB // paged_gib(tokens))
    waste = math.ceil(tokens / BLOCK) * BLOCK - tokens
    print(f"{tokens:>18,} | {fit_reserved:>5} requests fit | {fit_paged:>5} requests ({paged_gib(tokens):>6.2f} GiB each) | {waste:>3} tokens")

print(f"\nthe same pool and requests of 85,000 tokens, if the model had no GQA (64 KV heads): {int(POOL_GIB // paged_gib(85_000, kv_heads=64))} fits")
```

**Output:**

```text
327,680 bytes per token = 320 KiB; pool = 400 GiB
tokens per request |   reserve max length |               paged blocks |  paged waste
             1,000 |    10 requests fit |  1300 requests (  0.31 GiB each) |   8 tokens
             8,000 |    10 requests fit |   163 requests (  2.44 GiB each) |   0 tokens
            32,000 |    10 requests fit |    40 requests (  9.77 GiB each) |   0 tokens
            85,000 |    10 requests fit |    15 requests ( 25.94 GiB each) |   8 tokens

the same pool and requests of 85,000 tokens, if the model had no GQA (64 KV heads): 1 fits
```

Blocks matter most when requests are short: the same 400 GiB holds 1,300 requests of 1,000 tokens, where a maximum-length reservation holds 10. At 85,000 tokens the waste is 8 token slots out of 85,008. The last line is the next exercise.

### Change one thing and predict

Set `kv_heads=64` for the 85,000-token request, as the output's last line does, and then change `PRECISION` to 1 (an 8-bit cache). Before you run it, predict how many 85,000-token requests the 400 GiB pool holds for a model with 64 KV heads, at 2 bytes and at 1 byte.

<details>
<summary>Answer</summary>

One request at 2 bytes: with 64 KV heads each token costs 8 times as much (2,560 KiB), a request needs 207.5 GiB, and 400 / 207.5 rounds down to 1, against 15 with the 8 KV heads of the real model. At 1 byte a request needs about 103.8 GiB and 3 fit. Grouped-query attention (8 instead of 64) is the difference between 1 request and 15 on this pool, and halving the precision doubles what is left (1 to 3, because of rounding down).
</details>

### Step 4: Fit a conversation into a window

A 12-exchange conversation about a lease, a new question, a pretend 1,024-token window and 300 tokens reserved for the answer. The counts include the chat framing, from the real Llama 3 template.

```python
from transformers import AutoTokenizer

tok = AutoTokenizer.from_pretrained("NousResearch/Meta-Llama-3-8B-Instruct")
WINDOW = 1024            # a pretend small window, so that the trimming shows up
MAX_NEW = 300            # tokens reserved for the answer

SYSTEM = {"role": "system", "content": "You answer questions about a lease."}
history = []
for k in range(1, 13):
    history.append({"role": "user", "content": f"Question {k}: what does clause {k} of the lease say about notice periods, repairs and who pays when something breaks?"})
    history.append({"role": "assistant", "content": f"Clause {k} says that notice must be written, that routine repairs are the tenant's job, and that damage to the structure is paid by the landlord."})
new_question = {"role": "user", "content": "Question 13: and what about the deposit?"}


def prompt_tokens(chat):
    ids = tok.apply_chat_template(chat, tokenize=True, add_generation_prompt=True)
    return len(ids["input_ids"] if hasattr(ids, "keys") else ids)


def fit(history, new_question):
    """Drop the oldest exchange (a user message and the assistant's answer) until prompt + MAX_NEW fits in the window."""
    kept = list(history)
    while prompt_tokens([SYSTEM] + kept + [new_question]) + MAX_NEW > WINDOW and kept:
        kept = kept[2:]
    return kept


full = [SYSTEM] + history + [new_question]
n_in = prompt_tokens(full)
print(f"whole history: {n_in} prompt tokens + {MAX_NEW} reserved = {n_in + MAX_NEW}; the window is {WINDOW}")
print(f"fits: {n_in + MAX_NEW <= WINDOW}; the largest max_tokens that would have been accepted: {WINDOW - n_in}")

kept = fit(history, new_question)
n_kept = prompt_tokens([SYSTEM] + kept + [new_question])
print(f"\nafter dropping the oldest exchanges: kept {len(kept) // 2} of 12, {n_kept} prompt tokens + {MAX_NEW} = {n_kept + MAX_NEW}")
print("oldest kept question:", kept[0]["content"][:12], "...")
assert n_kept + MAX_NEW <= WINDOW
per_exchange = (prompt_tokens([SYSTEM] + history[:2] + [new_question]) - prompt_tokens([SYSTEM, new_question]))
print(f"one exchange costs {per_exchange} tokens, so the 12 would cost {12 * per_exchange} on their own")
```

**Output:**

```text
whole history: 824 prompt tokens + 300 reserved = 1124; the window is 1024
fits: False; the largest max_tokens that would have been accepted: 200

after dropping the oldest exchanges: kept 10 of 12, 692 prompt tokens + 300 = 992
oldest kept question: Question 3:  ...
one exchange costs 66 tokens, so the 12 would cost 792 on their own
```

The whole history needs 824 + 300 = 1,124 tokens, 100 more than the window, which is the arithmetic of the lesson's first scenario: a request whose input is "under the limit" still fails because the reservation counts. The largest `max_tokens` that would have been accepted is 1,024 - 824 = 200. Dropping the two oldest exchanges (66 tokens each) gives 692 + 300 = 992, which fits. Each exchange costs 66 tokens, framing included.

### Stretch

Change `fit()` so that it never drops the first exchange and removes exchanges from the middle instead, then decide with the "Lost in the Middle" section in front of you which policy is better for a question about the first exchange, and test your answer on a prompt where the answer sits in exchange 1. No solution is given.

### What you should have noticed

"Attention is quadratic" is exact for the attention operation (Step 1), but a whole prompt is a sum of a linear part and a quadratic one, and the quadratic one wins only past tens of thousands of tokens (Step 2). The memory that limits how many long requests run at once is the KV cache, and its size is set by the model's KV head count and by how it is allocated (Step 3). And a request fits only if the input **plus** the reserved output fits (Step 4).

---

## 7. Operational Validation Checkpoints

### Scenario 1: The Invisible Truncation Trap
<details>
<summary><strong>Question:</strong> A developer builds a document QA system with an LLM that has a 32,768 token limit. The input document is 30,000 tokens, the user prompt is 500 tokens, and <code>max_tokens</code> (output) is set to 4,096. When submitting the request, the API immediately throws an error. Why did this happen when the input was under 32k tokens?</summary>

**Answer:**
The context window is a **shared limit** between input tokens ($N_{\text{in}}$) and maximum requested output tokens ($N_{\text{out}}$). 

Here:
$$N_{\text{in}} = 30,000 + 500 = 30,500\text{ tokens}$$
$$N_{\text{total}} = 30,500 + 4,096 = 34,596\text{ tokens}$$

Because $34,596 > 32,768$, the total potential sequence length exceeds the context window. Many LLM APIs validate the *reservation* ($N_{\text{in}} + \text{max\_tokens}$) before running inference (check your provider's behavior). To fix this, the input document must be truncated or `max_tokens` reduced to $\le 2,268$.
</details>

### Scenario 2: The Multi-Head Attention Memory Explosion
<details>
<summary><strong>Question:</strong> An engineering team deploys a hypothetical Multi-Head Attention (MHA) model with 80 layers, 64 heads (all of them KV heads) and head dimension 128 at 128k context. With 10 concurrent requests at FP16 precision, their 8x 80GB cluster (640 GB) cannot hold the KV cache. Why did GQA models not suffer this problem?</summary>

**Answer:**
Under standard MHA, there are 64 Key heads and 64 Value heads. At 128,000 tokens for 80 layers and 128 head dimension, a single request requires:

$$\text{KV Cache} = 2 \times 80 \times 64 \times 128 \times 128,000 \times 2\text{ bytes} \approx 335.5\text{ GB per sequence!}$$

10 concurrent requests would require **3.35 Terabytes** of VRAM just for the KV cache. 

Under Grouped-Query Attention (GQA) with an 8:1 compression ratio (e.g., Llama-3.1-70B), the number of KV heads drops from 64 to 8. This slashes KV cache memory by $8\times$ down to ~41.9 GB per sequence, making long-context inference viable.
</details>

### Scenario 3: Mitigating "Lost in the Middle" in RAG Systems
<details>
<summary><strong>Question:</strong> In a legal contract analysis RAG pipeline, relevant clauses extracted from 20 documents are concatenated into a single 60,000 token prompt. Analysts notice that key terms appearing in the 10th and 11th documents are regularly overlooked by the model. What architectural prompt changes resolve this without reducing document count?</summary>

**Answer:**
This looks like the **"Lost in the Middle"** effect that Liu et al. measured: performance is often highest when the relevant information is at the beginning or end of the input and lower when it is in the middle. (The paper reports the effect, not a single cause; test it on your model.)

To resolve this:
1. **Re-rank and sandwich critical documents:** Place the highest-relevance documents at the very top (start) and very bottom (immediately preceding the user prompt).
2. **Inject structural indexing:** Add section headers and token bookmarks (e.g., `[Document 10: Section 4.2]`).
3. **Repeat user instructions at the end:** Place the exact query and required output schema at the very end of the prompt so the final attention layers attend directly to the objective before generation starts.
</details>

---

## Key takeaways

- **How many operations does attention for one head and layer cost?** 2dN² multiply-adds, exactly: the plain-Python count was 131,072 at N = 128 and d = 4, 4 times more for every doubling, and about half of that with a causal mask (0.504).
- **When does the quadratic part dominate a whole prompt?** Only past about 52,000 tokens for Llama-3.1-70B (W / (2Qd), with W = 855,638,016 weights per layer); attention was 1.9% of the work at 1,024 tokens, 38.6% at 32,768 and 71.5% at 131,072.
- **Is doubling the prompt always 4 times the work?** No: the total grew 2.04 times from 1,024 to 2,048 tokens and 3.11 times from 65,536 to 131,072, because the matrix products grow only linearly.
- **How big is the KV cache per token?** 320 KiB for Llama-3.1-70B (2 × 80 layers × 8 KV heads × 128 × 2 bytes); with 64 KV heads instead of 8 an 85,000-token request needs 207.5 GiB, and a 400 GiB pool holds 1 such request instead of 15.
- **What does allocating KV memory in 16-token blocks buy?** A request wastes at most 15 token slots (8 of 85,008 at 85,000 tokens), while a reserve-the-maximum policy fitted 10 requests in the same pool whatever their length; the pool of 400 GiB is the lesson's assumption.
- **When does a request fit the window?** When input plus the reserved output fits: 824 prompt tokens plus 300 reserved was 1,124 in a 1,024 window and failed, and the largest max_tokens accepted would have been 200.

## Glossary: terms in one line

- **context window**: the maximum number of tokens, input plus requested output together, that a model can process in one request.
- **KV cache**: the keys and values computed for every earlier token and kept in GPU memory so each new token only attends to them instead of recomputing them.
- **grouped-query attention (GQA)**: several query heads share one KV head, which shrinks the KV cache by the sharing ratio (8 KV heads for 64 query heads in Llama-3.1-70B).
- **KV block (PagedAttention)**: a fixed-size chunk of KV memory, 16 tokens in the lesson, handed to a request as it grows so that waste stays under one block per request.
- **crossover length**: the prompt length at which the quadratic attention work equals the linear matrix-product work of the layers, about 52,000 tokens for Llama-3.1-70B.

---

## Further Reading & Sources

- [Lost in the Middle: How Language Models Use Long Contexts (Liu et al., 2023)](https://arxiv.org/abs/2307.03172) - performance is often highest when relevant information is at the beginning or end of the input.
- [FlashAttention (Dao et al., 2022)](https://arxiv.org/abs/2205.14135) - attention's time and memory are quadratic in sequence length; an IO-aware exact algorithm.
- [vLLM metrics design](https://docs.vllm.ai/en/latest/design/metrics/) - `vllm:kv_cache_usage_perc`.
- Each model's `config.json` on its Hugging Face page (layers, heads, KV heads, head dimension): the inputs to the Section 5 program.

---

## 8. Summary & Next Steps

Context windows dictate the capacity, latency, and memory footprint of modern LLM applications. Remember:
- Context window budgets are strictly shared between inputs and max completion tokens.
- Attention FLOPs scale quadratically ($\mathcal{O}(N^2)$); KV-cache memory scales linearly ($\mathcal{O}(N)$).
- GQA shrinks the KV cache by the sharing ratio: with 64 query heads sharing 8 KV heads it is $8\times$ smaller than the same model with MHA.
- Information placed in the middle of long contexts is often used less well than information at the start or end (Liu et al.); put critical instructions at the start and end, and test your own model.

Continue to [Module 12: Token Cost Economics](../12-token-cost-economics/README.md) to explore input/output pricing dynamics, prompt caching architectures, and financial ROI modeling.
