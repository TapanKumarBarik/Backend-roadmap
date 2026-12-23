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
