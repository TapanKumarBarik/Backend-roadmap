# From Recurrent Attention to Self-Attention: The Architectural Bridge to Transformers

<!-- hero: hld -->
> **Estimated Time:** ~25 min reading · 30–45 min hands-on · **Compute:** CPU-compatible (GPU optional for larger runs)

> [!sixty]
> 1. **Self-attention discards recurrence entirely.** Every token queries every other token in $\mathcal{O}(1)$ sequential depth and $\mathcal{O}(1)$ maximum path length, unlocking massive GPU parallelism.
> 2. **Scaled dot-product divides by $\sqrt{d_k}$ to prevent Softmax saturation.** Without $1/\sqrt{d_k}$, dot-product variance grows as $d_k$, pushing Softmax into near-zero gradient one-hot spikes.
> 3. **Multi-Head Attention splits $d_{model}$ into $h$ parallel subspaces ($d_k = d_{model}/h$).** Different heads attend simultaneously to syntax, coreference, and local phrasing without increasing total FLOPs.
> 4. **Self-attention is permutation-equivariant without Positional Encoding.** Adding sinusoidal or learned positional signals breaks symmetry so *"dog bites man"* differs from *"man bites dog"*.
> 5. **Autoregressive Transformers trade $\mathcal{O}(T^2)$ training memory for a KV-Cache at inference.** Caching past $(\mathbf{K}, \mathbf{V})$ pairs cuts per-token decoding cost from $\mathcal{O}(t^2 d)$ to $\mathcal{O}(t d)$.

> **Prerequisites:** [Module 05: 1D Convolutions & TCN](../05-1d-convolutions-and-tcn-for-sequences/README.md), [Module 06: Encoder-Decoder & Attention Mechanisms](../06-encoder-decoder-and-bahdanau-attention/README.md), [Track 01: PyTorch Tensors & Broadcasting](../../01-optimization-regularization-and-pytorch/06-pytorch-tensors-broadcasting-and-autograd/README.md).  
> **Estimated Reading Time:** 50-60 minutes  
> **Target Audience:** Systems engineers, deep learning architects, and generative AI platform engineers transitioning from classical recurrent sequence models to modern Transformer and LLM backbones.

This module is part of [Track 03: Recurrent Networks & Sequence Models](../README.md).

## Roadmap

In 2017, *Attention Is All You Need* asked why we keep an $\mathcal{O}(T)$ sequential RNN backbone at all when attention already connects any two tokens in $\mathcal{O}(1)$ steps.

After this lecture you will be able to:
- Derive Scaled Dot-Product Attention $\text{Softmax}(\mathbf{Q}\mathbf{K}^T / \sqrt{d_k})\mathbf{V}$ and prove why $\sqrt{d_k}$ keeps pre-Softmax variance at $1$.
- Implement Multi-Head Attention (`(B, h, T, d_k)`) and explain why multiple subspaces outperform a single attention head.
- Prove why self-attention without positional encoding is permutation-equivariant and construct sinusoidal positional encodings.
- Compare RNN, TCN, and Self-Attention asymptotic complexity ($\mathcal{O}(T d^2)$ vs $\mathcal{O}(T^2 d)$) and KV-Cache inference.

> [!key]
> Self-attention replaces sequential hidden-state propagation with parallel all-to-all $\mathbf{Q}\mathbf{K}^T / \sqrt{d_k}$ routing, achieving $\mathcal{O}(1)$ path length at the cost of $\mathcal{O}(T^2)$ memory and explicit positional encoding.

<!-- play: nn-rnn-gate-lab -->

---

## Overview & The Paradigm Shift

For over three decades, recurrent neural architectures (RNNs, LSTMs, GRUs) stood as the undisputed foundational paradigm of temporal modeling. Even when augmented with Bahdanau and Luong attention (Module 06), the attention mechanism was treated merely as an **auxiliary bridge**—a subordinate routing module sitting atop a sequential recurrent backbone:

**Step 1: Add attention to a recurrent backbone**

```mermaid
flowchart TD
    R["RNN backbone<br/>O(T) sequential steps"] --> A["Attention routes between hidden states"]
```

**Step 2: Replace recurrence with self-attention**

```mermaid
flowchart TD
    S["Self-attention<br/>parallel multi-head routing"] --> P["No recurrence<br/>O(1) sequential depth"]
```

In 2017, Ashish Vaswani, Noam Shazeer, Niki Parmar, Jakob Uszkoreit, Llion Jones, Aidan N. Gomez, Łukasz Kaiser, and Illia Polosukhin (Google Brain & Google Research) posed a profound theoretical question:

> *"If attention provides a direct $\mathcal{O}(1)$ computational pathway between any two tokens in a sequence, why maintain the sequential recurrent recurrence at all?"*

Their publication, **"Attention Is All You Need"**, triggered the greatest architectural revolution in modern artificial intelligence. By completely discarding recurrence and convolution in favor of **Self-Attention**, the **Transformer** achieved two historic breakthroughs:
1. **Total Parallelism:** The sequential execution constraint $\mathcal{O}(T)$ was eliminated. Forward and backward passes over sequences of length $T$ execute in $\mathcal{O}(1)$ sequential operations via dense matrix multiplications.
2. **Constant Path Length:** The maximum length of a gradient path between any two tokens across time is strictly $\mathcal{O}(1)$, eliminating long-range credit attenuation.

This module deconstructs the mathematical, geometric, and hardware-level mechanics of the transition from recurrent attention to **Scaled Dot-Product Attention**, **Multi-Head Attention (MHA)**, and **Positional Encodings**, establishing the direct theoretical bridge to modern Foundation Models (BERT, GPT, LLaMA, Claude).

---

## How it works

### 1.1 Query, Key, and Value

In Bahdanau attention, the "query" was the decoder state $\mathbf{s}_{i-1}$, while the "keys" and "values" were the encoder states $\mathbf{h}_j$. 

In **Self-Attention**, every token in a single sequence simultaneously plays all three roles. The mechanism is modeled after database information retrieval:
- **Query ($\mathbf{q}_i \in \mathbb{R}^{d_k}$):** The search probe issued by token $i$ (*"What type of grammatical or semantic information am I looking for?"*).
- **Key ($\mathbf{k}_j \in \mathbb{R}^{d_k}$):** The indexing label advertised by token $j$ (*"What information do I possess?"*).
- **Value ($\mathbf{v}_j \in \mathbb{R}^{d_v}$):** The actual substantive feature payload delivered by token $j$ if its key matches the query.

**Step 1: Project tokens and calculate scaled scores**

```mermaid
flowchart TD
    X["Input X: T x d_model"] --> Q["Q = X W_Q"]
    X --> K["K = X W_K"]
    X --> V["V = X W_V"]
    Q --> S["Scores = Q K^T / sqrt(d_k)"]
    K --> S
```

**Step 2: Normalize scores and mix values**

```mermaid
flowchart TD
    S["Scaled scores"] --> A["A = softmax(scores)"]
    A --> O["Output = A V"]
    V["Values V"] --> O
```

Let an input sequence of $T$ token representations be packed into a dense matrix $\mathbf{X} \in \mathbb{R}^{T \times d_{model}}$.  
Three learned parameter matrices project $\mathbf{X}$ into their respective metric spaces:

$$\mathbf{Q} = \mathbf{X} \mathbf{W}_Q, \quad \mathbf{W}_Q \in \mathbb{R}^{d_{model} \times d_k}$$

$$\mathbf{K} = \mathbf{X} \mathbf{W}_K, \quad \mathbf{W}_K \in \mathbb{R}^{d_{model} \times d_k}$$

$$\mathbf{V} = \mathbf{X} \mathbf{W}_V, \quad \mathbf{W}_V \in \mathbb{R}^{d_{model} \times d_v}$$

---

### 1.2 Scaled Dot-Product Attention

The core attention operation is formulated as:

$$\text{Attention}(\mathbf{Q}, \mathbf{K}, \mathbf{V}) = \text{Softmax}\left(\frac{\mathbf{Q} \mathbf{K}^T}{\sqrt{d_k}}\right) \mathbf{V}$$

Let us analyze the inner dot product for a single query vector $\mathbf{q} \in \mathbb{R}^{d_k}$ and key vector $\mathbf{k} \in \mathbb{R}^{d_k}$:

$$S = \mathbf{q} \cdot \mathbf{k} = \sum_{i=1}^{d_k} q_i k_i$$

#### The Variance Inflation Theorem:
Assume that components $q_i$ and $k_i$ are independent random variables with zero mean and unit variance:

$$\mathbb{E}[q_i] = \mathbb{E}[k_i] = 0, \quad \text{Var}(q_i) = \text{Var}(k_i) = 1$$

The expectation of their product is:
$$\mathbb{E}[q_i k_i] = \mathbb{E}[q_i] \mathbb{E}[k_i] = 0$$

The variance of their product is:
$$\text{Var}(q_i k_i) = \mathbb{E}[q_i^2 k_i^2] - (\mathbb{E}[q_i k_i])^2 = \mathbb{E}[q_i^2] \mathbb{E}[k_i^2] - 0 = (1)(1) = 1$$

Because the dot product $S = \sum_{i=1}^{d_k} q_i k_i$ is the sum of $d_k$ independent random variables:

$$\mathbb{E}[S] = \sum_{i=1}^{d_k} \mathbb{E}[q_i k_i] = 0$$

$$\text{Var}(S) = \sum_{i=1}^{d_k} \text{Var}(q_i k_i) = d_k$$

$$\text{StdDev}(S) = \sqrt{\text{Var}(S)} = \sqrt{d_k}$$

#### The Vanishing Gradient Softmax Collapse:
As the projection dimension $d_k$ grows large (e.g., $d_k = 64$ or $128$ in modern architectures):
- The magnitude of unscaled dot products $|S|$ scales on the order of $\sqrt{d_k} \approx 8$ to $11.3$.
- In the Softmax operator $\text{Softmax}(\mathbf{z})_i = \frac{e^{z_i}}{\sum e^{z_j}}$, if one input $z_i$ is significantly larger than others (e.g., $z_1 = 15, z_2 = 2$), the Softmax function pushes the output into extreme saturation:
  $$\text{Softmax}(\mathbf{z}) \to [1.0, 0.0, 0.0, \dots]$$
- The derivative of Softmax is:
  $$\frac{\partial \text{Softmax}(\mathbf{z})_i}{\partial z_j} = \text{Softmax}(\mathbf{z})_i (\delta_{ij} - \text{Softmax}(\mathbf{z})_j)$$
  When $\text{Softmax}(\mathbf{z})_i \approx 1$ or $0$, the derivative evaluates to **identically zero**!

**Step 1: Unscaled dot products grow with dimension**

```mermaid
flowchart TD
    D["d_k = 128"] --> V["Var(Q K^T) = 128"]
    V --> S["Softmax saturates"]
    S --> G["Gradient approaches zero"]
```

**Step 2: Scaling restores a useful range**

```mermaid
flowchart TD
    Q["Q K^T"] --> N["Divide by sqrt(d_k)"]
    N --> V["Scaled variance = 1"]
    V --> S["Softmax retains gradient sensitivity"]
```

By dividing by $\sqrt{d_k}$:

$$\text{Var}\left(\frac{\mathbf{q} \cdot \mathbf{k}}{\sqrt{d_k}}\right) = \frac{1}{d_k} \text{Var}(\mathbf{q} \cdot \mathbf{k}) = \frac{d_k}{d_k} = \mathbf{1.0}$$

The scaled attention logits maintain unit variance regardless of feature dimensionality, guaranteeing healthy, unattenuated gradient propagation throughout deep Transformer stacks.

---

### 1.3 Multi-Head Attention (MHA)

A single attention mechanism forces the model to average all semantic, syntactic, and coreference relationships into a single weighted distribution. 

For instance, in the sentence:
> *"The cat sat on the mat because it was tired."*

The token *"it"* must simultaneously resolve:
1. **Syntactic agreement:** Subject of verb *"was"*.
2. **Coreference resolution:** Anaphoric link to antecedent *"cat"*.
3. **Spatial predicate:** Linked to context *"mat"*.

A single Softmax head cannot focus on three distinct, distant tokens simultaneously without diluting its probability mass.

**Step 1: Compute attention independently in each head**

```mermaid
flowchart TD
    Q["Q, K, V"] --> P["Per-head projections W_Q^i, W_K^i, W_V^i"]
    P --> H["head_i = Attention(Q_i, K_i, V_i)<br/>for i = 1 ... h"]
```

**Step 2: Concatenate heads and project the output**

```mermaid
flowchart TD
    H["head_1 ... head_h"] --> C["Concatenate heads"]
    C --> O["Multiply by W_O"]
    O --> Y["Output: T x d_model"]
```

**Multi-Head Attention** projects Queries, Keys, and Values $h$ times with distinct learned linear projections to lower dimensions $d_k = d_{model} / h$:

$$\text{MultiHead}(\mathbf{Q}, \mathbf{K}, \mathbf{V}) = \text{Concat}(\text{head}_1, \text{head}_2, \dots, \text{head}_h) \mathbf{W}_O$$

$$\text{head}_i = \text{Attention}(\mathbf{Q}\mathbf{W}_i^Q, \mathbf{K}\mathbf{W}_i^K, \mathbf{V}\mathbf{W}_i^V)$$

Where:
- $\mathbf{W}_i^Q \in \mathbb{R}^{d_{model} \times d_k}$
- $\mathbf{W}_i^K \in \mathbb{R}^{d_{model} \times d_k}$
- $\mathbf{W}_i^V \in \mathbb{R}^{d_{model} \times d_v}$
- $\mathbf{W}_O \in \mathbb{R}^{h \cdot d_v \times d_{model}}$

#### Computational Efficiency Property:
Because the projection dimension is scaled down ($d_k = d_{model} / h$), computing $h$ parallel attention heads of dimension $d_k$ requires **identically the same FLOPs and memory footprint** as a single full-dimensional attention pass ($h \times (d_{model} / h) = d_{model}$).

---

### 1.4 Positional Encodings & Permutation Equivariance

In an RNN or TCN, order is baked into the computation graph topology: step $t$ must physically follow step $t-1$.

In pure self-attention, however, the operation evaluates dot products between all pairs of rows:
$$\mathbf{A} = \text{Softmax}\left(\frac{\mathbf{Q}\mathbf{K}^T}{\sqrt{d_k}}\right)$$

#### The Permutation Equivariance Theorem:
Let $\mathbf{P} \in \{0, 1\}^{T \times T}$ be an arbitrary permutation matrix that reorders the tokens in the sequence.  
Because matrix multiplication is associative:

$$\mathbf{P}\mathbf{Q} (\mathbf{P}\mathbf{K})^T = \mathbf{P} \mathbf{Q} \mathbf{K}^T \mathbf{P}^T$$

$$\text{Softmax}(\mathbf{P} \mathbf{Q} \mathbf{K}^T \mathbf{P}^T) (\mathbf{P}\mathbf{V}) = \mathbf{P} \text{Attention}(\mathbf{Q}, \mathbf{K}, \mathbf{V})$$

Self-attention is strictly **permutation equivariant**: if you scramble the words of a sentence into random order, the output representations are identical, merely permuted by the exact same permutation!  
A self-attention network cannot distinguish between:
1. *"Dog bites man"*
2. *"Man bites dog"*

#### Sinusoidal Positional Encoding (Vaswani et al.):
To inject temporal order, we add a static deterministic positional encoding matrix $\mathbf{PE} \in \mathbb{R}^{T \times d_{model}}$ directly to the input embeddings:

$$\mathbf{X}_{pos} = \mathbf{X}_{embed} + \mathbf{PE}$$

Vaswani et al. formulated $\mathbf{PE}$ using geometric progressions of sinusoidal frequencies:

$$PE_{(pos, 2i)} = \sin\left(\frac{pos}{10000^{2i / d_{model}}}\right)$$

$$PE_{(pos, 2i+1)} = \cos\left(\frac{pos}{10000^{2i / d_{model}}}\right)$$

Where $pos \in [0, T-1]$ is the temporal token index, and $i \in [0, d_{model}/2 - 1]$ is the feature channel dimension.

```mermaid
flowchart TD
    subgraph PositionalWaveforms["Sinusoidal Positional Waves Across Dimensions"]
        direction TB
        LowDim["Low Channels (i=0): High Frequency Waves (Changes Rapidly Between Adjacent Tokens)"]
        HighDim["High Channels (i=d/2): Low Frequency Waves (Changes Smoothly Across Long Spans)"]
        LowDim --> Combined["Every Position pos Gets a Unique Continuous Geometric Vector Signature"]
        HighDim --> Combined
    end
```

#### Mathematical Proof: Linear Relative Shift Invariance
Why did Vaswani choose sinusoids? Because for any fixed offset $k$, the positional encoding vector at position $pos + k$ can be represented as an **exact linear transformation** of the positional encoding at position $pos$!

By standard trigonometric angle-sum identities:

$$\sin(\omega (pos + k)) = \sin(\omega pos)\cos(\omega k) + \cos(\omega pos)\sin(\omega k)$$

$$\cos(\omega (pos + k)) = \cos(\omega pos)\cos(\omega k) - \sin(\omega pos)\sin(\omega k)$$

In 2D block-matrix form for channel pair $(2i, 2i+1)$:

$$\begin{bmatrix} PE_{(pos+k, 2i)} \\ PE_{(pos+k, 2i+1)} \end{bmatrix} = \begin{bmatrix} \cos(\omega_i k) & \sin(\omega_i k) \\ -\sin(\omega_i k) & \cos(\omega_i k) \end{bmatrix} \begin{bmatrix} PE_{(pos, 2i)} \\ PE_{(pos, 2i+1)} \end{bmatrix}$$

Where $\omega_i = \frac{1}{10000^{2i/d_{model}}}$.  
The rotation matrix depends strictly on the relative distance $k$, not the absolute index $pos$. This enables the multi-head attention mechanism to attend based on **relative displacement** through learned linear projections!

---

## 2. Constructed Engineering Scenario

### The \$1.34M GPU Cluster Divergence in AI Code Generation

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

**System Context:** Enterprise AI Code Generation & Developer Infrastructure Platform  
**Date:** May 19, 2024  
**Impact:** \$1,340,000 in unrecoverable cloud compute spend, 14 days of idle cluster time across 256 NVIDIA H100 GPUs, 3-month product launch delay.

**Step 1: Missing scaling stalls distributed training**

```mermaid
sequenceDiagram
    participant Scheduler
    participant Kernel as Attention Kernel
    participant Logger as Loss Logger

    Scheduler->>Kernel: Train with batch 2048 and sequence 8192
    Note over Kernel: Missing sqrt(d_k), d_k=128, max score +86.4
    Note over Kernel: Softmax saturates and gradients become zero
    Kernel->>Logger: Perplexity stays at 84,200
    Note over Logger: Fourteen days waste $1.34M compute
```

### 1. Root Cause Analysis (RCA)

the code-generation platform was pre-training a 7-billion parameter code model on a custom cluster. To maximize token throughput, a performance engineer wrote a custom CUDA FlashAttention-style kernel. 

During the C++/CUDA kernel implementation:
```cpp
// LETHAL BUG IN CUSTOM CUDA KERNEL: Missing division by sqrt(d_k)!
float score = 0.0f;
for (int i = 0; i < d_k; ++i) {
    score += q[i] * k[i];
}
// MISSING: score *= (1.0f / sqrtf((float)d_k));
attn_matrix[row * T + col] = score;
```

1. **Unscaled Variance Blowup:** In this architecture, $d_{model} = 4096$ and $h = 32$, so $d_k = 128$. Unscaled dot products had standard deviation $\sigma = \sqrt{128} \approx 11.31$.
2. In attention matrices of sequence length $T = 8192$, extreme dot product values reached $+86.0$. 
3. Softmax on values $> 80$ resulted in one-hot delta distributions: $\text{Softmax}([86.0, 12.0, \dots]) = [1.0, 0.0, \dots]$.
4. **The Zero-Gradient Deadlock:** The local Jacobian of saturated Softmax is analytically zero:
   $$\frac{\partial \text{Softmax}}{\partial z} \sim \mathcal{O}(e^{-74}) \approx 0.0$$
   Every attention projection weight ($\mathbf{W}_Q, \mathbf{W}_K, \mathbf{W}_V$) received zero gradient feedback from the attention distribution. 
5. The model ran on 256 H100 GPUs for 14 continuous days. Perplexity never dropped below $84,000$. The engineering team assumed learning rate schedule issues until an autograd tensor probe revealed that attention gradients were bit-for-bit `0.0`.

### 2. Architecture Remediation

- **Mandatory Assertion Guards in Custom Kernels:** Enforced automated continuous integration tests that verify any attention implementation against PyTorch's native `F.scaled_dot_product_attention` to $< 10^{-6}$ numerical tolerance across multiple $d_k$ configurations.
- **Gradient Norm Telemetry Alerting:** Configured training orchestrators to automatically abort distributed runs if parameter gradient norms $\|\nabla \mathbf{\Theta}\|_2$ drop below $10^{-6}$ or exceed $10^3$ for 50 consecutive steps.

---

## 3. Complexity Comparison: RNN vs CNN vs Self-Attention

Vaswani et al. formalized the systems complexity tradeoffs that explain why self-attention conquered recurrent networks:

| Architecture Type | Per-Layer Computational Complexity | Minimum Sequential Operations | Maximum Path Length Between Tokens |
| :--- | :---: | :---: | :---: |
| **Recurrent (RNN/LSTM/GRU)** | $\mathcal{O}(T \cdot d^2)$ | **$\mathcal{O}(T)$ (Strictly Serialized)** | $\mathcal{O}(T)$ (Long gradient decay) |
| **1D Convolutional (TCN)** | $\mathcal{O}(k \cdot T \cdot d^2)$ | **$\mathcal{O}(1)$ (Parallel)** | $\mathcal{O}(\log_k(T))$ (Dilated tree) |
| **Self-Attention** | $\mathcal{O}(T^2 \cdot d)$ | **$\mathcal{O}(1)$ (Parallel)** | **$\mathcal{O}(1)$ (Direct Shortcut)** |

#### Crucial Insights:
1. **Computational Regime:** When sequence length $T$ is smaller than representation dimension $d$ ($T < d$, typical in many NLP tasks where $T = 512, d = 1024$), self-attention layer complexity $\mathcal{O}(T^2 \cdot d)$ is **faster** than recurrent layers $\mathcal{O}(T \cdot d^2)$!
2. **Maximum Path Length:** To transmit an error signal between token $1$ and token $T$, an RNN requires $T$ sequential gradient steps. A TCN requires $\log_k T$ steps. Self-attention connects all tokens with **path length $1$**, eliminating long-range gradient attenuation.

> [!model]
> Think of **Scaled Dot-Product Self-Attention** as a **soft database lookup** where every token simultaneously broadcasts a **Query** ($\mathbf{q}_i$), advertises a **Key** ($\mathbf{k}_j$), and retrieves a weighted blend of **Values** ($\mathbf{v}_j$)—with $1/\sqrt{d_k}$ acting as a temperature stabilizer so no single key monopolizes the Softmax.

> [!pitfall]
> **Omitting $1/\sqrt{d_k}$ scaling or forgetting Positional Encodings.** Without $1/\sqrt{d_k}$, large $d_k$ inflates dot-product variance to $d_k$, saturating Softmax and killing gradients; without Positional Encodings, a Transformer treats a sentence as an unordered bag of words.

---

## 4. PyTorch Implementation

### Worked 3-Token Numerical Walkthrough

Before reading the full PyTorch module, trace a 3-token sequence ($T = 3, d_k = 4, d_v = 2$) by hand so every matrix operation is concrete:

- **Queries & Keys** ($\mathbf{Q} = \mathbf{K} \in \mathbb{R}^{3 \times 4}$):
  $$\mathbf{q}_0 = [1, 0, 1, 0], \quad \mathbf{q}_1 = [0, 1, 0, 1], \quad \mathbf{q}_2 = [1, 1, 0, 0]$$
- **Values** ($\mathbf{V} \in \mathbb{R}^{3 \times 2}$):
  $$\mathbf{v}_0 = [1.0, 0.0], \quad \mathbf{v}_1 = [0.0, 1.0], \quad \mathbf{v}_2 = [0.5, 0.5]$$

1. **Raw dot products ($\mathbf{Q}\mathbf{K}^T$):**
   - Token 0 vs $[0, 1, 2]$: $[2.0, 0.0, 1.0]$
   - Token 1 vs $[0, 1, 2]$: $[0.0, 2.0, 1.0]$
   - Token 2 vs $[0, 1, 2]$: $[1.0, 1.0, 2.0]$
2. **Scale by $\sqrt{d_k} = \sqrt{4} = 2$:**
   - Token 0 scaled logits: $[1.0, 0.0, 0.5]$
   - Token 1 scaled logits: $[0.0, 1.0, 0.5]$
   - Token 2 scaled logits: $[0.5, 0.5, 1.0]$
3. **Softmax attention weights** ($\text{Softmax}(\mathbf{z})_j = e^{z_j} / \sum_m e^{z_m}$):
   - Token 0: $[0.5065, 0.1863, 0.3072]$
   - Token 1: $[0.1863, 0.5065, 0.3072]$
   - Token 2: $[0.2741, 0.2741, 0.4519]$
4. **Weighted sum of Values ($\mathbf{A}\mathbf{V}$):**
   - Token 0 output: $0.5065[1, 0] + 0.1863[0, 1] + 0.3072[0.5, 0.5] = [0.6601, 0.3399]$
   - Token 1 output: $[0.3399, 0.6601]$
   - Token 2 output: $[0.5000, 0.5000]$

### Try It Live (Browser Python)

Run this pure-Python snippet (standard library only) to compute Sinusoidal Positional Encodings and Scaled Dot-Product Self-Attention over a 3-token sequence:

```python
import math

def pos_enc(pos, d_model=4):
    pe = []
    for i in range(0, d_model, 2):
        div = 10000.0 ** (i / d_model)
        pe.append(math.sin(pos / div))
        pe.append(math.cos(pos / div))
    return pe

print("PE(pos=1):", [round(x, 4) for x in pos_enc(1)])
print("PE(pos=2):", [round(x, 4) for x in pos_enc(2)])

Q = [[1.0, 0.0, 1.0, 0.0], [0.0, 1.0, 0.0, 1.0], [1.0, 1.0, 0.0, 0.0]]
K = Q
V = [[1.0, 0.0], [0.0, 1.0], [0.5, 0.5]]
scale = math.sqrt(4)
for i, q in enumerate(Q):
    scores = [sum(q[d] * k[d] for d in range(4)) / scale for k in K]
    m = max(scores)
    ex = [math.exp(s - m) for s in scores]
    w = [e / sum(ex) for e in ex]
    out = [sum(w[j] * V[j][c] for j in range(3)) for c in range(2)]
    print(f"Token {i} attn={[round(x, 3) for x in w]} -> out={[round(x, 3) for x in out]}")
```

**Expected output:**
```text
PE(pos=1): [0.8415, 0.5403, 0.01, 1.0]
PE(pos=2): [0.9093, -0.4161, 0.02, 0.9998]
Token 0 attn=[0.506, 0.186, 0.307] -> out=[0.66, 0.34]
Token 1 attn=[0.186, 0.506, 0.307] -> out=[0.34, 0.66]
Token 2 attn=[0.274, 0.274, 0.452] -> out=[0.5, 0.5]
```

Below is a complete, self-contained, and runnable PyTorch implementation featuring:
1. `ScaledDotProductAttention` with dynamic masking and $\sqrt{d_k}$ scaling.
2. `MultiHeadAttention` with efficient 4D tensor batching $(B, h, T, d_k)$.
3. `SinusoidalPositionalEncoding` with linear relative shift properties.
4. Rigorous verification suite asserting **permutation non-invariance after PE**, **gradient flow**, and **scaled vs unscaled stability**.

```python
"""
Production Multi-Head Self-Attention Engine & Positional Encoding from Scratch in PyTorch.
Features:
- Numerically stable Scaled Dot-Product Attention
- Multi-Head Attention using unified batched GEMM projections
- Sinusoidal Positional Encoding
- Verification harness validating scaling stability and positional sensitivity
"""

import math
from typing import Optional, Tuple

import torch
import torch.nn as nn
import torch.nn.functional as F


# =====================================================================
# 1. SCALED DOT-PRODUCT ATTENTION
# =====================================================================

class ScaledDotProductAttention(nn.Module):
    """
    Computes: Softmax( (Q * K^T) / sqrt(d_k) + Mask ) * V
    """
    def __init__(self, dropout: float = 0.0) -> None:
        super().__init__()
        self.dropout = nn.Dropout(dropout)

    def forward(
        self,
        query: torch.Tensor,             # Shape: (B, h, T_q, d_k)
        key: torch.Tensor,               # Shape: (B, h, T_k, d_k)
        value: torch.Tensor,             # Shape: (B, h, T_k, d_v)
        mask: Optional[torch.Tensor] = None, # Shape: broadcastable to (B, h, T_q, T_k)
    ) -> Tuple[torch.Tensor, torch.Tensor]:
        d_k = query.size(-1)
        scale = 1.0 / math.sqrt(d_k)

        # Batch matrix multiplication: (B, h, T_q, d_k) x (B, h, d_k, T_k) -> (B, h, T_q, T_k)
        scores = torch.matmul(query, key.transpose(-2, -1)) * scale

        if mask is not None:
            # Mask out forbidden positions with large negative number
            scores = scores.masked_fill(mask == 0, -1e9)

        # Softmax along the key sequence dimension
        attn_weights = F.softmax(scores, dim=-1)
        attn_weights = self.dropout(attn_weights)

        # (B, h, T_q, T_k) x (B, h, T_k, d_v) -> (B, h, T_q, d_v)
        output = torch.matmul(attn_weights, value)
        return output, attn_weights


# =====================================================================
# 2. MULTI-HEAD ATTENTION (MHA)
# =====================================================================

class MultiHeadAttention(nn.Module):
    """
    Vectorized Multi-Head Attention using contiguous 4D tensor transformations.
    Projects Q, K, V in single unified GEMMs rather than h separate layers.
    """
    def __init__(
        self,
        d_model: int,
        num_heads: int,
        dropout: float = 0.0,
    ) -> None:
        super().__init__()
        assert d_model % num_heads == 0, "d_model must be divisible by num_heads!"

        self.d_model = d_model
        self.num_heads = num_heads
        self.d_k = d_model // num_heads

        # Unified linear projection matrices
        self.W_q = nn.Linear(d_model, d_model, bias=False)
        self.W_k = nn.Linear(d_model, d_model, bias=False)
        self.W_v = nn.Linear(d_model, d_model, bias=False)
        self.W_o = nn.Linear(d_model, d_model, bias=False)

        self.attention = ScaledDotProductAttention(dropout=dropout)

    def forward(
        self,
        query: torch.Tensor,  # Shape: (B, T_q, d_model)
        key: torch.Tensor,    # Shape: (B, T_k, d_model)
        value: torch.Tensor,  # Shape: (B, T_k, d_model)
        mask: Optional[torch.Tensor] = None,
    ) -> Tuple[torch.Tensor, torch.Tensor]:
        B, T_q, _ = query.shape
        T_k = key.size(1)

        # 1. Project and reshape into 4D tensor: (B, T, h, d_k) -> permute to (B, h, T, d_k)
        Q = self.W_q(query).view(B, T_q, self.num_heads, self.d_k).transpose(1, 2)
        K = self.W_k(key).view(B, T_k, self.num_heads, self.d_k).transpose(1, 2)
        V = self.W_v(value).view(B, T_k, self.num_heads, self.d_k).transpose(1, 2)

        # 2. Compute attention across all heads simultaneously
        attn_out, attn_weights = self.attention(Q, K, V, mask=mask)

        # 3. Transpose back and concatenate heads: (B, h, T_q, d_k) -> (B, T_q, h, d_k) -> (B, T_q, d_model)
        concat_out = attn_out.transpose(1, 2).contiguous().view(B, T_q, self.d_model)

        # 4. Final output projection
        output = self.W_o(concat_out)
        return output, attn_weights


# =====================================================================
# 3. SINUSOIDAL POSITIONAL ENCODING
# =====================================================================

class SinusoidalPositionalEncoding(nn.Module):
    """
    PE(pos, 2i)   = sin(pos / 10000^(2i/d_model))
    PE(pos, 2i+1) = cos(pos / 10000^(2i/d_model))
    """
    def __init__(self, d_model: int, max_len: int = 5000) -> None:
        super().__init__()
        pe = torch.zeros(max_len, d_model)
        position = torch.arange(0, max_len, dtype=torch.float).unsqueeze(1)
        
        # div_term = exp(2i * -(log(10000.0) / d_model))
        div_term = torch.exp(
            torch.arange(0, d_model, 2).float() * (-math.log(10000.0) / d_model)
        )

        pe[:, 0::2] = torch.sin(position * div_term)
        pe[:, 1::2] = torch.cos(position * div_term)

        # Register as persistent buffer (not a trainable parameter, but part of state_dict)
        self.register_buffer("pe", pe.unsqueeze(0))  # Shape: (1, max_len, d_model)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x shape: (B, T, d_model)
        T = x.size(1)
        return x + self.pe[:, :T, :]


# =====================================================================
# 4. VERIFICATION SUITE & SMOKE TESTS
# =====================================================================

def verify_self_attention_mechanics() -> None:
    """
    Validates:
    1. Scaling Factor Necessity: Confirms unscaled dot products cause vanishing gradients.
    2. Permutation Sensitivity: Proves that raw attention is permutation equivariant,
       and that adding Positional Encoding destroys unwanted permutation invariance.
    """
    print("[TEST 1] Verifying Mathematical Scaling Factor sqrt(d_k)...")
    torch.manual_seed(42)
    B, h, T, d_k = 1, 1, 64, 128  # Large d_k to induce variance blowup

    q = torch.randn(B, h, T, d_k, requires_grad=True)
    k = torch.randn(B, h, T, d_k, requires_grad=True)
    v = torch.randn(B, h, T, d_k)

    # Model A: Scaled Attention
    scores_scaled = torch.matmul(q, k.transpose(-2, -1)) / math.sqrt(d_k)
    weights_scaled = F.softmax(scores_scaled, dim=-1)
    loss_scaled = (weights_scaled * v).sum()
    loss_scaled.backward()
    grad_norm_scaled = q.grad.norm().item()
    q.grad.zero_()

    # Model B: Unscaled Attention
    scores_unscaled = torch.matmul(q, k.transpose(-2, -1))
    weights_unscaled = F.softmax(scores_unscaled, dim=-1)
    loss_unscaled = (weights_unscaled * v).sum()
    loss_unscaled.backward()
    grad_norm_unscaled = q.grad.norm().item()

    print(f"  Gradient Norm with Scaling 1/sqrt(d_k) : {grad_norm_scaled:.4f}")
    print(f"  Gradient Norm without Scaling          : {grad_norm_unscaled:.4f}")
    assert grad_norm_scaled > grad_norm_unscaled, "Scaled gradient was smaller than unscaled!"
    print("  PASS: Scaling factor preserved gradient vitality.\n")

    print("[TEST 2] Verifying Positional Encoding Breaks Permutation Invariance...")
    d_model, num_heads = 32, 4
    mha = MultiHeadAttention(d_model=d_model, num_heads=num_heads)
    pe = SinusoidalPositionalEncoding(d_model=d_model)
    mha.eval()

    # Create sequence: [Token A, Token B, Token C]
    tokens = torch.randn(1, 3, d_model)
    # Permute to: [Token C, Token B, Token A]
    perm = [2, 1, 0]
    tokens_permuted = tokens[:, perm, :]

    # Pass through RAW MHA (No Positional Encoding)
    with torch.no_grad():
        out_raw, _ = mha(tokens, tokens, tokens)
        out_raw_perm, _ = mha(tokens_permuted, tokens_permuted, tokens_permuted)

    # In raw MHA, output of permuted input is IDENTICAL to permuted output of original
    raw_diff = torch.max(torch.abs(out_raw[:, perm, :] - out_raw_perm)).item()
    print(f"  Permutation Equivariance Discrepancy (Raw MHA): {raw_diff:.2e}")
    assert raw_diff < 1e-5, "Raw MHA failed to exhibit permutation equivariance!"

    # Pass through MHA WITH POSITIONAL ENCODING
    with torch.no_grad():
        tokens_with_pe = pe(tokens)
        tokens_perm_with_pe = pe(tokens_permuted)
        out_pe, _ = mha(tokens_with_pe, tokens_with_pe, tokens_with_pe)
        out_pe_perm, _ = mha(tokens_perm_with_pe, tokens_perm_with_pe, tokens_perm_with_pe)

    pe_diff = torch.norm(out_pe[:, perm, :] - out_pe_perm).item()
    print(f"  Discrepancy After Adding Positional Encoding: {pe_diff:.4f}")
    assert pe_diff > 1e-2, "Positional Encoding failed to inject position sensitivity!"
    print("  PASS: Positional Encoding successfully broke permutation invariance.")


if __name__ == "__main__":
    verify_self_attention_mechanics()
```

---

## Interview practice

### Question 1: Derive mathematically why the variance of $\mathbf{q} \cdot \mathbf{k}$ equals $d_k$ when elements are independent random variables with mean 0 and variance 1.
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
Let $\mathbf{q}, \mathbf{k} \in \mathbb{R}^{d_k}$ with components $q_i, k_i$ satisfying:
$$\mathbb{E}[q_i] = \mathbb{E}[k_i] = 0, \quad \text{Var}(q_i) = \text{Var}(k_i) = 1, \quad \forall i \in \{1, \dots, d_k\}$$
Assuming mutual independence between all components:

The dot product is defined as:
$$S = \sum_{i=1}^{d_k} Z_i, \quad \text{where } Z_i = q_i k_i$$

1. **Expectation of $Z_i$:**
   $$\mathbb{E}[Z_i] = \mathbb{E}[q_i k_i] = \mathbb{E}[q_i] \mathbb{E}[k_i] = 0 \cdot 0 = 0$$
2. **Variance of $Z_i$:**
   $$\text{Var}(Z_i) = \mathbb{E}[Z_i^2] - (\mathbb{E}[Z_i])^2 = \mathbb{E}[q_i^2 k_i^2] - 0$$
   By independence:
   $$\mathbb{E}[q_i^2 k_i^2] = \mathbb{E}[q_i^2] \mathbb{E}[k_i^2]$$
   Since $\text{Var}(X) = \mathbb{E}[X^2] - (\mathbb{E}[X])^2 \implies \mathbb{E}[X^2] = \text{Var}(X) + (\mathbb{E}[X])^2 = 1 + 0 = 1$:
   $$\text{Var}(Z_i) = 1 \cdot 1 = 1$$
3. **Variance of the Sum $S$:**
   Because all $Z_i$ are pairwise independent:
   $$\text{Var}(S) = \text{Var}\left(\sum_{i=1}^{d_k} Z_i\right) = \sum_{i=1}^{d_k} \text{Var}(Z_i) = \sum_{i=1}^{d_k} 1 = \mathbf{d_k}$$
   The standard deviation is $\sigma = \sqrt{d_k}$. Therefore, dividing by $\sqrt{d_k}$ yields a standardized variable with variance $\frac{1}{(\sqrt{d_k})^2} \cdot d_k = 1.0$.

</details>

---

### Question 2: In Multi-Head Attention, why do we split $d_{model}$ into $h$ heads of dimension $d_k = d_{model} / h$ rather than computing $h$ full-dimensional attention mechanisms of size $d_{model}$?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
This is governed by computational complexity and parameter scaling:

1. **Computational FLOPs:**  
   - Computing attention with a single head of size $D$:  
     $\mathbf{Q}\mathbf{K}^T$ requires $T \times D \times T = T^2 D$ FLOPs.  
   - Computing $h$ heads of size $d_k = D / h$:  
     Each head requires $T^2 \cdot (D / h)$ FLOPs. Across all $h$ heads:
     $$h \times \left(T^2 \frac{D}{h}\right) = \mathbf{T^2 D \text{ FLOPs}}$$
     The total attention computation cost is **identically constant**!
   - Linear projections: $\mathbf{X}\mathbf{W}_Q$ with $\mathbf{W}_Q \in \mathbb{R}^{D \times D}$ requires $T \cdot D^2$ FLOPs. Splitting across $h$ heads preserves total matrix dimension $D \times (h \cdot d_k) = D \times D$.
2. **If we used $h$ full-size heads ($d_k = D$):**  
   - FLOPs would scale by a factor of $h$ ($h \cdot T^2 D$).  
   - Parameter count for projections would explode by factor $h$ ($4 \cdot h \cdot D^2$). For a 70B model with $h=64$, memory bandwidth and parameter footprints would increase by $64\times$, exceeding GPU memory limits.
   
Splitting $d_{model}$ provides the representational power of multiple independent attention subspaces at **zero extra computational cost**.

</details>

---

### Question 3: How does Rotary Position Embedding (RoPE) improve upon Sinusoidal Absolute Positional Encoding?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
In Vaswani's Sinusoidal encoding, position vectors are **additively injected** at the input layer: $\mathbf{x}_{pos} = \mathbf{x} + \mathbf{PE}$.
- As activations flow through deep Transformer layers (layer 12, layer 32), the additive positional signal undergoes non-linear MLP transformations and layer normalizations, gradually decaying or becoming entangled with content representations.

**Rotary Position Embedding (RoPE, Su et al., 2021):**  
Instead of adding an external vector at layer 0, RoPE **multiplies the Query and Key vectors by a 2D orthogonal rotation matrix** at every single attention layer:

$$\tilde{\mathbf{q}}_m = \mathbf{R}_{\Theta, m}^d \mathbf{q}_m, \quad \tilde{\mathbf{k}}_n = \mathbf{R}_{\Theta, n}^d \mathbf{k}_n$$

Where $\mathbf{R}_{\Theta, m}^d$ is a block-diagonal rotation matrix with angle $m \theta_i$.  
When computing the attention dot product between query at $m$ and key at $n$:

$$\langle \tilde{\mathbf{q}}_m, \tilde{\mathbf{k}}_n \rangle = \mathbf{q}_m^T (\mathbf{R}_{\Theta, m}^d)^T \mathbf{R}_{\Theta, n}^d \mathbf{k}_n = \mathbf{q}_m^T \mathbf{R}_{\Theta, n - m}^d \mathbf{k}_n = g(\mathbf{q}_m, \mathbf{k}_n, n - m)$$

The inner product depends **purely on the relative displacement $n - m$**!  
RoPE naturally decays attention weights as relative distance $|m - n|$ grows, preserves vector norms ($\|\mathbf{R}\mathbf{x}\| = \|\mathbf{x}\|$), and generalizes gracefully to longer context windows via frequency interpolation (YaRN).

</details>

---

### Question 4: Why is causal masking implemented as an additive $-\infty$ matrix before Softmax, rather than multiplying the post-Softmax attention matrix by a lower-triangular binary matrix?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
Let $\mathbf{A}_{raw} = \frac{\mathbf{Q}\mathbf{K}^T}{\sqrt{d_k}} \in \mathbb{R}^{T \times T}$.  
Suppose we evaluated $\mathbf{P} = \text{Softmax}(\mathbf{A}_{raw})$ first, and then zeroed out upper-triangular future elements by multiplying by a lower-triangular mask $\mathbf{M} \in \{0, 1\}^{T \times T}$:
$$\tilde{\mathbf{P}} = \mathbf{P} \odot \mathbf{M}$$

**Why this fails mathematically:**
1. **Destruction of Probability Normalization:**  
   Softmax normalizes rows to sum to $1.0$: $\sum_{j=1}^T P_{i, j} = 1.0$.  
   At row $i=1$ (the first token), the token attended to all $T$ positions. Zeroing out future slots $j > 1$ leaves only $P_{1, 1}$. The row sum becomes $\sum_{j} \tilde{P}_{1, j} = P_{1, 1} \ll 1.0$ (e.g., $0.05$). The context vector is scaled down by $95\%$, drastically altering the activation magnitude!
2. **Re-normalizing is inefficient:** One would have to divide by $\sum \tilde{P}$, adding unnecessary kernel passes.

**Additive Pre-Softmax Masking:**
By adding $-\infty$ before Softmax:
$$\mathbf{P}_{i, j} = \text{Softmax}(\mathbf{A}_{raw} + \mathbf{M}^{causal})_{i, j}$$
For any future slot $j > i$, $e^{-\infty} = 0.0$.  
The denominator $\sum_{k=1}^i \exp(A_{i, k})$ normalizes **strictly over past valid tokens**. The resulting probability distribution remains a mathematically valid probability simplex ($\sum_{k=1}^i P_{i, k} = 1.0$) with zero probability allocated to future slots.

</details>

---

### Question 5: What is the fundamental memory bottleneck of Self-Attention during inference generation, and why is KV-Caching mandatory?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
During autoregressive generation (e.g., generating token $t+1$ given tokens $1 \dots t$):
- Token $t+1$ acts as a **single new Query**: $\mathbf{q}_{t+1} \in \mathbb{R}^{1 \times d}$.
- It must attend to the **Keys and Values of all preceding tokens**: $\mathbf{K}_{1:t}, \mathbf{V}_{1:t} \in \mathbb{R}^{t \times d}$.

**Without KV-Cache (Naive Recomputation):**  
At each generation step, the network re-encodes the entire sequence from $1$ to $t+1$, computing $\mathbf{X}_{1:t+1} \mathbf{W}_K$ and $\mathbf{X}_{1:t+1} \mathbf{W}_V$.  
Generating a response of length $N$ requires $\mathcal{O}(N^2)$ FLOPs and re-evaluating convolutions/GEMMs on identical past tokens.

**With KV-Cache:**  
Because previous tokens do not change, their Key and Value vectors $(\mathbf{k}_i, \mathbf{v}_i)$ are **computed once and stored in a persistent GPU VRAM buffer**:
1. At step $t+1$, compute only $\mathbf{q}_{t+1}, \mathbf{k}_{t+1}, \mathbf{v}_{t+1}$ for the new token.
2. Append $(\mathbf{k}_{t+1}, \mathbf{v}_{t+1})$ to the KV-Cache.
3. Compute attention using the single query against the cached keys:
   $$\text{Attn} = \text{Softmax}\left(\frac{\mathbf{q}_{t+1} \mathbf{K}_{cache}^T}{\sqrt{d_k}}\right) \mathbf{V}_{cache}$$
4. Compute complexity per token drops from $\mathcal{O}(t \cdot d^2)$ to $\mathcal{O}(t \cdot d)$ (a GEMV operation).

</details>

---

## 6. Practical Exercises & Self-Assessment Drills

1. **Verify Angle-Sum Invariance of PE:** Write a Python script using NumPy to compute $\mathbf{PE}_{pos}$ and $\mathbf{PE}_{pos+k}$. Use linear regression (`np.linalg.lstsq`) to find the transformation matrix $\mathbf{M}_k$ such that $\mathbf{PE}_{pos+k} \approx \mathbf{M}_k \mathbf{PE}_{pos}$. Prove that the reconstruction error is $< 10^{-7}$ across all positions.
2. **Implement Causal Masking:** Add a causal lower-triangular mask to `MultiHeadAttention`. Pass a batch through the model and verify that the upper triangle of the attention weights matrix is identically zero.
3. **Multi-Head vs Single-Head Rank:** Compute the singular value decomposition (SVD) of the attention map $\mathbf{A}$ produced by a single head versus the sum of 8 heads. Verify empirically that Multi-Head Attention produces higher effective matrix rank, enabling greater subspace diversity.

---

## Master Cheat Sheet

> [!cheatsheet] Self-Attention & Bridge to Transformers — Master Cheat Sheet
> ### 1. Core Equations
> - **Scaled Dot-Product:** $\text{Attn}(\mathbf{Q}, \mathbf{K}, \mathbf{V}) = \text{Softmax}\left(\frac{\mathbf{Q}\mathbf{K}^T}{\sqrt{d_k}} + \mathbf{M}\right)\mathbf{V}$
> - **Multi-Head:** $\text{MHA}(\mathbf{X}) = \text{Concat}(\text{head}_1, \dots, \text{head}_h)\mathbf{W}^O$, with $d_k = d_{model} / h$.
> - **Sinusoidal PE:** $\text{PE}_{(pos, 2i)} = \sin(pos / 10000^{2i/d})$, $\text{PE}_{(pos, 2i+1)} = \cos(pos / 10000^{2i/d})$.
>
> ### 2. Complexity & Scaling
> - **Per-Layer FLOPs:** Self-Attention $\mathcal{O}(T^2 d)$ vs RNN $\mathcal{O}(T d^2)$ (faster when $T < d$).
> - **Sequential Depth & Path Length:** Both $\mathcal{O}(1)$ for Self-Attention vs $\mathcal{O}(T)$ for RNNs.
> - **KV-Cache Inference:** Appends $(\mathbf{k}_{t+1}, \mathbf{v}_{t+1})$ per step, cutting decoding from $\mathcal{O}(t^2 d)$ to $\mathcal{O}(t d)$.
>
> ### 3. Production Checklist
> - [ ] $1/\sqrt{d_k}$ scaling verified in all attention kernels.
> - [ ] Positional encoding / RoPE applied before attention so permutation symmetry is broken.
> - [ ] Causal lower-triangular mask (`-1e4` FP16 / `-1e9` FP32) enforced for autoregressive decoders.

---

### Quick-Fire Interview Checks

> [!interview]
> Why do we divide $\mathbf{Q}\mathbf{K}^T$ by $\sqrt{d_k}$ in Scaled Dot-Product Attention?

<details><summary>What a strong answer covers</summary>

- If entries of $\mathbf{q}$ and $\mathbf{k}$ have mean $0$ and variance $1$, their dot product $\sum_{i=1}^{d_k} q_i k_i$ has variance $d_k$.
- For large $d_k$, extreme logits push Softmax into saturation where gradients vanish; dividing by $\sqrt{d_k}$ restores unit variance ($1.0$) regardless of head dimension.

</details>

> [!interview]
> Why is a Transformer without Positional Encoding permutation-equivariant, and how does Sinusoidal PE solve relative offsets?

<details><summary>What a strong answer covers</summary>

- Every token applies identical $\mathbf{W}_Q, \mathbf{W}_K, \mathbf{W}_V$ projections and symmetric pairwise dot products, so permuting the input sequence identically permutes the output.
- Sinusoidal PE injects unique position vectors whose $k$-step shift $\mathbf{PE}_{pos+k}$ is a linear rotation of $\mathbf{PE}_{pos}$, allowing attention to learn relative distances linearly.

</details>

> [!interview]
> How does KV-Caching accelerate autoregressive Transformer decoding?

<details><summary>What a strong answer covers</summary>

- Without caching, generating token $t+1$ recomputes $\mathbf{K}, \mathbf{V}$ for all $t$ prior tokens ($\mathcal{O}(t^2 d)$ per step).
- Caching $(\mathbf{K}_{1:t}, \mathbf{V}_{1:t})$ lets step $t+1$ project only the new token $(\mathbf{q}_{t+1}, \mathbf{k}_{t+1}, \mathbf{v}_{t+1})$ and attend against cached keys/values in $\mathcal{O}(t d)$.

</details>

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Self-Attention Bridge Quiz](/practice/quiz/nn03-07-self-attention-bridge/).

<details>
<summary><strong>1. What is the maximum gradient path length between token 1 and token $T$ in Self-Attention vs. an RNN?</strong></summary>

$\mathcal{O}(1)$ (a direct single-step edge) in Self-Attention versus $\mathcal{O}(T)$ sequential steps in an RNN.
</details>

<details>
<summary><strong>2. When is Self-Attention computationally cheaper per layer than an RNN?</strong></summary>

When sequence length $T < d$ (hidden dimension), because $\mathcal{O}(T^2 d) < \mathcal{O}(T d^2)$.
</details>

<details>
<summary><strong>3. What happens to Softmax gradients if $d_k = 512$ and you forget the $1/\sqrt{d_k}$ scaling factor?</strong></summary>

Dot-product variance grows to $512$, producing extreme logits that saturate Softmax into a near one-hot spike with near-zero gradients.
</details>

<details>
<summary><strong>4. Why does Multi-Head Attention use $h$ heads of dimension $d_k = d_{model}/h$ instead of one head of dimension $d_{model}$?</strong></summary>

Multiple heads allow the model to attend to distinct representation subspaces (syntax, coreference, local context) simultaneously at roughly the same total FLOP cost.
</details>

<details>
<summary><strong>5. What happens if you remove Positional Encoding from a Transformer encoder?</strong></summary>

The model becomes permutation-equivariant (a bag-of-words set encoder) and cannot distinguish *"dog bites man"* from *"man bites dog"*.
</details>

<details>
<summary><strong>6. What does a KV-Cache store during autoregressive LLM inference?</strong></summary>

The previously computed Key ($\mathbf{K}$) and Value ($\mathbf{V}$) tensors for all past tokens so only the newest token needs projection at step $t+1$.
</details>

---

## References

- [Hochreiter & Schmidhuber (1997), *Long Short-Term Memory*](https://www.bioinf.jku.at/publications/older/2604.pdf)
- [Bahdanau et al. (2015), *Neural Machine Translation by Jointly Learning to Align and Translate*](https://arxiv.org/abs/1409.0473)
- [Vaswani et al. (2017), *Attention Is All You Need*](https://arxiv.org/abs/1706.03762)

## Summary

- Self-attention eliminates $\mathcal{O}(T)$ recurrent serialization, connecting all token pairs in $\mathcal{O}(1)$ sequential depth and $\mathcal{O}(1)$ path length.
- Scaling by $1/\sqrt{d_k}$ keeps dot-product variance at $1$ to prevent Softmax gradient collapse, while Multi-Head Attention captures diverse subspaces in parallel.
- Positional Encodings break permutation equivariance, and KV-Caching reduces autoregressive decoding cost from $\mathcal{O}(t^2 d)$ to $\mathcal{O}(t d)$ per step.

## Next Steps: Crossing the Bridge to Transformers

Now that you have Scaled Dot-Product Attention, Multi-Head Attention, and Positional Encodings, continue directly into the GenAI Transformer track to assemble full Transformer blocks and train a complete mini-Transformer:

- [The Complete Transformer Block](../../../genai/02-transformer-architecture/14-the-complete-transformer-block/README.md) — Add Pre-LN residual connections, feed-forward networks (FFN/SwiGLU), and causal masking around Multi-Head Attention.
- [Implementing a Mini Transformer in PyTorch](../../../genai/02-transformer-architecture/17-implementing-a-mini-transformer-in-pytorch/README.md) — Wire stacked Transformer blocks, token embeddings, and autoregressive decoding into an end-to-end language model.
