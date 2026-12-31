# Language Model and Transformer Questions

**Track 29: AI Engineer Interview Prep · Lesson 2 of 6** · **Estimated Time:** ~30 min reading · 40 min hands-on · **Compute:** CPU-only (pure Python)

> [!sixty]
> 1. **Attention scaling ($\frac{1}{\sqrt{d_k}}$) prevents softmax saturation.** Without it, dot-product variance grows as $d_k$, pushing softmax into near-zero-gradient regimes.
> 2. **Inference has two distinct phases with opposite bottlenecks:** Prefill is **compute-bound** (parallel matrix multiplications over all prompt tokens), whereas autoregressive decode is **memory-bandwidth-bound** (loading weights + KV cache for every single generated token).
> 3. **KV-cache memory scales linearly with layers, KV heads, head dim, sequence length, and batch size.** Grouped-Query Attention (GQA) shrinks KV cache by sharing KV heads across query heads (e.g., 8x smaller for 64 Q heads / 8 KV heads).
> 4. **Decoding parameters shape determinism vs diversity:** Temperature scales logits before softmax; top-$k$ and top-$p$ (nucleus) truncate the tail to prevent incoherent sampling.
> 5. **Know when to prompt, RAG, or fine-tune:** Prompting changes behavior fast; RAG injects fresh/private knowledge; SFT/LoRA teaches format/style/domain patterns; DPO aligns preferences.

> [!key]
> In LLM fundamentals rounds, interviewers rarely ask you to train a transformer from scratch—they test whether you can connect attention math, KV-cache sizing, and decoding mechanics to real latency, memory, and quality trade-offs.

<!-- play: genai-dk-scale -->

## What it will cover

- Questions with worked answers
- Follow-ups interviewers add
- Mistakes to avoid

---

## Why this matters

When an interviewer asks *"Why is our 70B model slow at 32k context?"* or *"Should we fine-tune or use RAG?"*, a surface-level answer fails immediately. Understanding the mechanics of self-attention, KV caching, Grouped-Query Attention (GQA), and post-training (SFT vs DPO) lets you reason from first principles. You can calculate on a whiteboard whether a workload fits on one 80 GB H100, why Time-To-First-Token (TTFT) spikes on long prompts while Time-Per-Output-Token (TPOT) degrades with batch size, and how quantization affects memory bandwidth.

---

## How it works

### 1. Prefill vs. Decode: The Two Regimes of LLM Inference

Every autoregressive LLM request executes two distinct phases with different hardware bottlenecks:

```mermaid
flowchart LR
    P["User Prompt (N tokens)"] -->|"Compute-Bound (Parallel GEMM)"| PF["Prefill Phase -> TTFT"]
    PF -->|"Writes K, V tensors to HBM"| KV["KV Cache (per layer, per seq)"]
    KV -->|"Memory-BW-Bound (1 token/step)"| DC["Decode Phase -> TPOT / tok/s"]
    DC -->|"Appends new K, V"| KV
```

- **Prefill:** All $N$ prompt tokens are processed in parallel. Arithmetic intensity (FLOPs per byte loaded from HBM) is high, so GPU Tensor Cores are saturated. Optimizing prefill means prompt caching, chunked prefill, and shorter prompts.
- **Decode:** Each new token requires reading *all* active model weights plus the *entire* KV cache for the batch from HBM just to produce one token per sequence. Arithmetic intensity is low, so decode speed is governed by HBM bandwidth (e.g., 3.35 TB/s on H100) and batch size.

### 2. Grouped-Query Attention (GQA) and KV-Cache Sizing

```mermaid
flowchart TB
    MHA["MHA: 64 Q heads, 64 KV heads (1x KV size)"] -->|"8x KV reduction"| GQA["GQA: 64 Q heads, 8 KV heads (8x smaller KV)"]
    GQA -->|"8x further reduction"| MQA["MQA: 64 Q heads, 1 KV head (64x smaller KV)"]
```

The exact KV-cache memory formula is one of the highest-yield interview equations:
$$\text{KV Bytes} = 2 \times n_{\text{layers}} \times n_{\text{kv\_heads}} \times d_{\text{head}} \times \text{seq\_len} \times \text{batch} \times \text{bytes\_per\_elem}$$

### Answer-Depth Rubric Matrix

| Question Topic | Weak (1) | Mid (2) | Senior (3) | Bar-Raiser (4) |
|---|---|---|---|---|
| **Attention Scaling ($\sqrt{d_k}$)** | "To normalize the matrix" | "Keeps numbers smaller for softmax" | Explains unit-variance dot product has std $\sqrt{d_k}$; dividing restores variance 1 and avoids vanishing gradients | Derives $\text{Var}(q \cdot k) = d_k$, connects to softmax Jacobian saturation and fp16/bf16 stability |
| **KV Cache & Latency** | "Caching makes it faster" | "Stores past keys and values so we don't recompute" | Writes the $2 \cdot L \cdot H_{kv} \cdot d_h \cdot S \cdot B \cdot \text{bytes}$ formula and explains GQA | Ties KV cache to HBM bandwidth-bound decode, PagedAttention fragmentation, and continuous batching |
| **Decoding (Temp / Top-p)** | "Temperature makes it creative" | "Higher temp flattens probabilities; top-p filters tail" | Writes $p_i \propto \exp(z_i / T)$, contrasts top-$k$ fixed cutoff vs top-$p$ dynamic mass | Explains why `T=0` isn't 100% deterministic on GPU (fp16 non-associativity, MoE routing) |
| **RAG vs Fine-Tuning** | "Fine-tune for accuracy, RAG for chat" | "RAG for knowledge, fine-tuning for style/format" | Weighs freshness, provenance, latency, and cost of SFT/LoRA vs retrieval | Proposes hybrid: RAG for facts + SFT/DPO for tool-use format, refusal calibration, and domain tone |

### Worked Quantitative Drill: Sizing an 8B Model vs a 70B Model

**Scenario:** Calculate the FP16 (`2 bytes`) KV-cache footprint for:
1. **8B GQA model** (`n_layers=32`, `n_kv_heads=8`, `d_head=128`) at `seq_len=8192`, `batch_size=16`:
   $$\text{KV} = 2 \times 32 \times 8 \times 128 \times 8192 \times 16 \times 2 = 17{,}179{,}869{,}184\text{ bytes} = 16.00\text{ GiB}$$
   With 16 GiB of FP16 model weights, total memory is $16 + 16 = 32\text{ GiB}$—fits comfortably on a single 80 GB H100.
2. **70B MHA vs GQA** (`n_layers=80`, `d_head=128`, `seq_len=4096`, `batch=1`):
   - With MHA (`n_kv_heads=64`): $2 \times 80 \times 64 \times 128 \times 4096 \times 1 \times 2 = 10.00\text{ GiB}$ per sequence!
   - With GQA (`n_kv_heads=8`): $2 \times 80 \times 8 \times 128 \times 4096 \times 1 \times 2 = 1.25\text{ GiB}$ per sequence (8x smaller, enabling 8x larger batch size).
3. **Decode throughput on 3.35 TB/s HBM3e** (8B FP16, `batch=16`, `seq_len=8192`):
   - Bytes read per decode step $\approx 16\text{ GiB (weights)} + 16\text{ GiB (KV)} = 32\text{ GiB} = 34.36\text{ GB}$.
   - Step time $\approx 34.36\text{ GB} / 3350\text{ GB/s} \approx 10.26\text{ ms}$, yielding $16 / 0.01026 \approx 1560\text{ tok/s}$ aggregate (~97.5 tok/s per user).

> [!NOTE]
> **Constructed Engineering Scenario (Hypothetical): The Mysterious OOM at Batch 32**
>
> **Assumptions:** A team deploys an 8B FP16 model (16 GiB weights) on a 40 GB A100 GPU. It runs smoothly in staging with `batch=4` and `seq_len=2048`. In production, they enable 8k context (`seq_len=8192`) and raise max batch size to `32` to improve throughput.
>
> **Failure:** Under peak traffic, the inference server crashes with `CUDA out of memory`, even though the model weights are only 16 GiB and 24 GiB appeared "free."
>
> **Root Cause:** At `seq_len=8192` and `batch=32`, the KV cache alone requires $32 \times 1\text{ GiB} = 32\text{ GiB}$. Combined with 16 GiB of weights and ~2 GiB of activation/workspace buffers, peak memory hits 50 GiB—exceeding the 40 GB A100.
>
> **Remediation:** Enable PagedAttention (vLLM) to eliminate pre-allocated contiguous KV fragmentation, quantize KV cache to FP8 (halving KV memory from 32 GiB to 16 GiB), or cap `max_num_batched_tokens` and `max_model_len` to fit the 40 GB envelope.

---

## Build it step by step

Let's implement pure-Python **Scaled Dot-Product Attention**, **KV-Cache Memory Calculator**, and **Memory-Bandwidth Decode Throughput Estimator**, and verify every formula with unit assertions.

```python
import math
import random


def softmax(xs: list[float]) -> list[float]:
    m = max(xs)
    exps = [math.exp(x - m) for x in xs]
    total = sum(exps)
    return [e / total for e in exps]


def dot(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b))


def scaled_dot_product_attention(
    q: list[list[float]],
    k: list[list[float]],
    v: list[list[float]],
    causal: bool = True,
) -> tuple[list[list[float]], list[list[float]]]:
    d_k = len(q[0])
    scale = math.sqrt(d_k)
    seq_q, seq_k, d_v = len(q), len(k), len(v[0])
    weights, outputs = [], []
    for i in range(seq_q):
        logits = [-1e9 if (causal and j > i) else dot(q[i], k[j]) / scale for j in range(seq_k)]
        probs = softmax(logits)
        weights.append(probs)
        outputs.append([sum(probs[j] * v[j][c] for j in range(seq_k)) for c in range(d_v)])
    return outputs, weights


def kv_cache_bytes(
    n_layers: int,
    n_kv_heads: int,
    d_head: int,
    seq_len: int,
    batch_size: int = 1,
    bytes_per_elem: int = 2,
) -> int:
    # 2 tensors per layer: Key and Value
    return 2 * n_layers * n_kv_heads * d_head * seq_len * batch_size * bytes_per_elem


def decode_tokens_per_sec(
    active_weights_bytes: int,
    kv_bytes_per_req: int,
    batch_size: int,
    hbm_bw: float,
) -> float:
    bytes_per_step = active_weights_bytes + batch_size * kv_bytes_per_req
    return batch_size / (bytes_per_step / hbm_bw)


def run_tests() -> None:
    rng = random.Random(42)
    d_k = 64
    q_vec = [rng.gauss(0.0, 1.0) for _ in range(d_k)]
    k_vecs = [[rng.gauss(0.0, 1.0) for _ in range(d_k)] for _ in range(4)]
    p_unscaled = softmax([dot(q_vec, k) for k in k_vecs])
    p_scaled = softmax([dot(q_vec, k) / math.sqrt(d_k) for k in k_vecs])
    assert max(p_scaled) < max(p_unscaled)

    q = [[1.0, 0.0], [0.0, 1.0], [1.0, 1.0]]
    k = [[1.0, 0.0], [0.0, 1.0], [1.0, 1.0]]
    v = [[10.0, 0.0], [0.0, 20.0], [30.0, 30.0]]
    out, w = scaled_dot_product_attention(q, k, v, causal=True)
    assert abs(w[0][0] - 1.0) < 1e-6 and abs(w[0][1]) < 1e-6 and abs(out[0][0] - 10.0) < 1e-4

    kv_gb = kv_cache_bytes(32, 8, 128, 8192, batch_size=16, bytes_per_elem=2) / (1024 ** 3)
    assert abs(kv_gb - 16.0) < 1e-6
    mha_70b = kv_cache_bytes(80, 64, 128, 4096, batch_size=1, bytes_per_elem=2) / (1024 ** 3)
    gqa_70b = kv_cache_bytes(80, 8, 128, 4096, batch_size=1, bytes_per_elem=2) / (1024 ** 3)
    assert abs(mha_70b / gqa_70b - 8.0) < 1e-6

    kv_per_req = kv_cache_bytes(32, 8, 128, 8192, batch_size=1, bytes_per_elem=2)
    tps = decode_tokens_per_sec(16 * (1024 ** 3), kv_per_req, batch_size=16, hbm_bw=3.35e12)
    assert tps > 1500

    print(f"Unscaled max prob: {max(p_unscaled):.4f} | Scaled max prob: {max(p_scaled):.4f}")
    print(f"8B GQA KV cache (batch=16, ctx=8192, fp16): {kv_gb:.2f} GiB")
    print(f"70B MHA vs GQA (batch=1, ctx=4096, fp16): {mha_70b:.2f} GiB vs {gqa_70b:.2f} GiB")
    print(f"Estimated decode throughput (batch=16, HBM3e 3.35 TB/s): {tps:.1f} tok/s")
    print("All Lesson 01 assertions passed.")


if __name__ == "__main__":
    run_tests()
```

Observed output:

```text
Unscaled max prob: 0.9826 | Scaled max prob: 0.4138
8B GQA KV cache (batch=16, ctx=8192, fp16): 16.00 GiB
70B MHA vs GQA (batch=1, ctx=4096, fp16): 10.00 GiB vs 1.25 GiB
Estimated decode throughput (batch=16, HBM3e 3.35 TB/s): 1560.0 tok/s
All Lesson 01 assertions passed.
```

---

## Common mistakes and debugging

1. **Forgetting the factor of 2 in KV-cache sizing:** Each layer caches *both* Key and Value tensors (`2 * n_layers * ...`). Missing the `2` underestimates memory by half.
2. **Using `n_q_heads` instead of `n_kv_heads` for GQA models:** Modern models (Llama 3, Qwen, Mistral) use GQA; assuming MHA overestimates KV cache by 4x–8x.
3. **Confusing prefill and decode bottlenecks:** Adding more FLOPs/Tensor-Core speed helps prefill (TTFT) much more than decode (TPOT), which is limited by HBM memory bandwidth.
4. **Assuming `temperature=0` guarantees reproducibility:** Floating-point non-associativity in parallel reductions and sparse MoE routing can still produce minor non-determinism across batches or hardware.
5. **Fine-tuning to inject rapidly changing facts:** SFT/LoRA updates weights slowly and risks hallucinating stale facts; use RAG for mutable knowledge and fine-tuning for style, format, or specialized reasoning.

---

## Interview practice

<details>
<summary><strong>1. Why do we divide QK^T by sqrt(d_k) in scaled dot-product attention?</strong></summary>

If components of $q$ and $k$ are independent with mean 0 and variance 1, their dot product $\sum_{i=1}^{d_k} q_i k_i$ has mean 0 and variance $d_k$ (std $\sqrt{d_k}$). For large $d_k$, logits grow large in magnitude, pushing softmax into flat regions where gradients approach zero. Dividing by $\sqrt{d_k}$ restores unit variance.
</details>

<details>
<summary><strong>2. Follow-up: What happens to memory and compute if you double the context length from 4k to 8k?</strong></summary>

During **prefill** without FlashAttention, naive attention memory scales quadratically $O(N^2)$ (4x); with FlashAttention, activation memory is $O(N)$ while attention FLOPs still scale $O(N^2)$. During **decode**, KV-cache memory scales linearly $O(N)$ (2x per request), which halves the maximum batch size that fits in VRAM.
</details>

<details>
<summary><strong>3. Explain the difference between MHA, GQA, and MQA, and why GQA won in modern open-weights LLMs.</strong></summary>

Multi-Head Attention (MHA) gives every query head its own K and V head (highest quality, largest KV cache). Multi-Query Attention (MQA) shares 1 K and 1 V head across all Q heads (smallest KV cache, slight quality degradation). Grouped-Query Attention (GQA) shares each KV head across a small group of Q heads (e.g., 8 KV heads for 64 Q heads), achieving near-MHA quality with an 8x KV-cache reduction.
</details>

<details>
<summary><strong>4. How does RoPE (Rotary Position Embeddings) work conceptually, and why is it preferred over absolute learned embeddings?</strong></summary>

RoPE rotates query and key vectors in 2D subspaces by angles proportional to token position, so the dot product $q_m \cdot k_n$ depends only on the *relative* offset $m - n$. Unlike fixed absolute positional embeddings, RoPE generalizes better and can be extended to longer contexts via frequency scaling (e.g., YaRN / NTK-aware scaling).
</details>

<details>
<summary><strong>5. Contrast SFT, LoRA, and DPO. When would you use each?</strong></summary>

- **SFT (Supervised Fine-Tuning):** Trains on `(prompt, ideal_response)` pairs to teach new formats, tool-use conventions, or domain style.
- **LoRA:** A parameter-efficient way to run SFT/DPO by freezing base weights and training low-rank adapter matrices ($W + BA$), cutting optimizer VRAM dramatically.
- **DPO (Direct Preference Optimization):** Trains on `(prompt, chosen, rejected)` triplets directly without a separate reward model, ideal for aligning tone, conciseness, and refusal boundaries after SFT.
</details>

<details>
<summary><strong>6. Why does quantization (e.g., FP16 -> INT4/FP8) speed up decode more than prefill?</strong></summary>

Decode is memory-bandwidth-bound: every token requires streaming all model weights from HBM. Cutting weights from 16-bit to 4-bit reduces weight bytes transferred by ~4x, directly speeding up single-batch decode, whereas compute-bound prefill only speeds up if hardware has faster low-precision Tensor Cores (e.g., FP8).
</details>

<details>
<summary><strong>7. How does speculative decoding accelerate generation without changing the output distribution?</strong></summary>

A small, fast draft model proposes $k$ candidate tokens sequentially; the large target model verifies all $k$ tokens in a *single* parallel prefill-like forward pass and accepts matching prefixes via rejection sampling, preserving the exact target distribution while turning $k$ memory-bound steps into 1.
</details>

---

> [!cheatsheet] LLM & Transformer Interview Quick Reference
> ### 1. Key Formulas
> - **Scaled Attention:** $\text{softmax}\left(\frac{QK^T}{\sqrt{d_k}} + M_{\text{causal}}\right)V$
> - **KV Cache:** $2 \times L \times H_{kv} \times d_h \times S \times B \times \text{bytes}$
> - **Decode Bound:** $\text{tok/s} \approx \frac{B \times \text{HBM\_BW}}{\text{Weights} + B \times \text{KV}_{\text{req}}}$
>
> ### 2. Decision Rules
> - **Need fresh/private facts?** -> RAG.
> - **Need strict format/tone/domain skill?** -> SFT / LoRA.
> - **Need preference alignment?** -> DPO.
> - **High TTFT?** -> Prompt caching, shorter prompt, chunked prefill.
> - **Low tok/s?** -> GQA, quantization, speculative decoding, continuous batching.

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Language Model and Transformer Questions Quiz](/practice/quiz/genai-29-01-language-model-and-transformer-questions/).

<details>
<summary><strong>1. What happens when you remove the 1/sqrt(d_k) scaling factor in dot-product attention?</strong></summary>

Dot-product variance grows with $d_k$, pushing softmax inputs to extreme magnitudes where probabilities saturate near 0 or 1 and gradients vanish.
</details>

<details>
<summary><strong>2. Which inference phase is memory-bandwidth-bound on modern GPUs?</strong></summary>

Autoregressive decode, because each generated token must load all model weights and the KV cache from HBM.
</details>

<details>
<summary><strong>3. If a 70B model switches from 64 KV heads (MHA) to 8 KV heads (GQA), how much does its KV cache shrink?</strong></summary>

By a factor of 8x ($64 / 8 = 8$).
</details>

<details>
<summary><strong>4. Why does speculative decoding preserve the exact output distribution of the target model?</strong></summary>

It verifies draft tokens in parallel with the target model and uses rejection sampling so the accepted token distribution matches the target model's logits.
</details>

<details>
<summary><strong>5. True or False: Fine-tuning is the best way to keep an assistant up to date with daily changing inventory prices.</strong></summary>

False. Rapidly changing facts belong in retrieval/tool lookups (RAG), not in model weights.
</details>

<details>
<summary><strong>6. What is the difference between top-k and top-p (nucleus) sampling?</strong></summary>

Top-$k$ always keeps a fixed number $k$ of tokens regardless of distribution sharpness; top-$p$ keeps the smallest set of top tokens whose cumulative probability reaches $p$.
</details>

---

## References

- [Vaswani et al. — Attention Is All You Need](https://arxiv.org/abs/1706.03762) — original scaled dot-product attention and transformer architecture.
- [Ainslie et al. — GQA: Training Generalized Multi-Query Transformer Models](https://arxiv.org/abs/2305.13245) — Grouped-Query Attention for KV-cache reduction.
- [Kwon et al. — Efficient Memory Management for Large Language Model Serving with PagedAttention](https://arxiv.org/abs/2309.06180) — virtualized KV-cache paging in vLLM.

---

## Summary

Strong answers in LLM fundamentals rounds connect transformer math directly to serving physics: why $\sqrt{d_k}$ stabilizes attention, how GQA and KV-cache sizing govern batch capacity, why prefill and decode hit different hardware limits, and when to reach for prompting, RAG, SFT/LoRA, or DPO.

---

Previous: [What AI Engineer Interviews Test](../00-what-ai-engineer-interviews-test/README.md) · Next: [Retrieval and RAG Questions](../02-retrieval-and-rag-questions/README.md) · Track overview: [Track: AI Engineer Interview Prep](../README.md)
