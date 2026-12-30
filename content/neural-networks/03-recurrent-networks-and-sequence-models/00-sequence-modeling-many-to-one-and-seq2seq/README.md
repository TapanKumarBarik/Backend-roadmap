# Sequence Modeling Patterns: One-to-Many, Many-to-One, Many-to-Many, and Seq2Seq

<!-- hero: hld -->
**Track 03: Recurrent Networks & Sequence Models · Lesson 1 of 9** · Prerequisites: [Track 00: Perceptrons, MLPs & Backpropagation](../../00-perceptrons-mlps-and-backpropagation/README.md), [Track 01: Optimization, Regularization & PyTorch](../../01-optimization-regularization-and-pytorch/README.md)

> [!sixty]
> 1. **Sequence models factorize joint probabilities autoregressively.** By chaining $P(\mathbf{X}) = \prod_{t=1}^T P(\mathbf{x}_t \mid \mathbf{x}_{<t})$ through a shared hidden state $\mathbf{h}_t = \psi(\mathbf{h}_{t-1}, \mathbf{x}_t)$, parameter count stays independent of sequence length $T$.
> 2. **Every sequence task maps to one of four topologies.** One-to-many (captioning), many-to-one (sentiment/fraud), synchronized many-to-many (NER/POS), and asynchronous Seq2Seq ($T_x \neq T_y$, translation/ASR).
> 3. **Dense tensor hardware clashes with ragged sequence lengths.** Padding to $T_{\max}$ wastes compute and corrupts BatchNorm statistics unless paired with explicit attention masks, `ignore_index`, or `PackedSequence`.
> 4. **Dynamic length bucketing eliminates padding waste.** Sorting and grouping sequences of similar length into quantile buckets cuts wasted padding FLOPs from $>50\%$ down to $<5\%$ without changing model math.
> 5. **Autoregressive decoders face exposure bias.** Training with Teacher Forcing feeds ground-truth $\mathbf{y}_{t-1}^*$, whereas inference feeds $\hat{\mathbf{y}}_{t-1}$; Scheduled Sampling or Beam Search bridges the train–inference gap.

> **Prerequisites:** [Track 00: Perceptrons, MLPs & Backpropagation](../../00-perceptrons-mlps-and-backpropagation/README.md), [Track 01: Optimization, Regularization & PyTorch](../../01-optimization-regularization-and-pytorch/README.md).  
> **Estimated Reading Time:** 45-55 minutes  
> **Hands-On Time:** 25-35 minutes  
> **Compute Requirements:** CPU-only (NumPy/PyTorch walkthroughs); single GPU optional for large-batch bucketing benchmarks  
> **Target Audience:** Senior ML Infrastructure Engineers, Applied Research Scientists, and Backend Architects building low-latency sequential pipelines, streaming inference servers, and distributed training systems.

This module is part of [Track 03: Recurrent Networks & Sequence Models](../README.md).

## Roadmap

Feedforward MLPs assume fixed-size i.i.d. inputs—an assumption that breaks the moment order, variable length, and temporal causality enter production data.

After this lecture you will be able to:
- Classify any sequential ML problem into One-to-Many, Many-to-One, Synchronized Many-to-Many, or Asymmetric Seq2Seq.
- Formulate autoregressive factorization $P(\mathbf{x}_t \mid \mathbf{x}_{<t})$ and explain why fixed-order Markov $n$-grams fail on long dependencies.
- Implement zero-waste ragged batching using binary padding masks, `PackedSequence`, and dynamic length bucketing.
- Prevent silent production failures from BatchNorm padding pollution, DDP token-count skew, and FP16 `-inf` softmax NaNs.

> [!key]
> Sequence modeling replaces position-specific weights with parameter-shared state recurrence, while production systems bridge variable-length reality and rectangular GPU memory through masking, packing, and length bucketing.

---

## How it works

Sequence models turn variable-length token lists into rectangular tensors `(B, T_max)` -> embeddings `(B, T_max, D)` -> hidden states `(B, T_max, H)`, while a binary mask `(B, T_max)` ensures padding slots never pollute pooling or loss gradients.

```text
Raw texts (B=2) ──▶ Token IDs + Pad (2, 4) ──▶ Mask M (2, 4) ──▶ Masked Mean Pool (2, H)
"ok now"            [12, 45,  0,  0]            [1, 1, 0, 0]       avg over valid steps
"pay failed fast"   [88, 19, 31,  0]            [1, 1, 1, 0]       ignores <PAD>=0
```

### Numerical Walkthrough: Tokenization, Padding, and Masking

Suppose a mini-batch of $B = 2$ sequences is tokenized with vocabulary `{"<PAD>": 0, "ok": 12, "now": 45, "pay": 88, "failed": 19, "fast": 31}` and padded to $T_{\max} = 4$:

1. **Token IDs** `X` of shape `(2, 4)`:
   - Sequence 0 (`L_0 = 2`): `[12, 45, 0, 0]`
   - Sequence 1 (`L_1 = 3`): `[88, 19, 31, 0]`
2. **Padding Mask** `M` of shape `(2, 4)` (`1` if `id != 0` else `0`):
   - `M[0] = [1, 1, 0, 0]` (valid count = `2`)
   - `M[1] = [1, 1, 1, 0]` (valid count = `3`)
3. **Masked Cross-Entropy Loss** with per-token losses `L` of shape `(2, 4)`:
   - Suppose `L[0] = [0.8, 1.2, 2.5, 2.5]` and `L[1] = [0.5, 0.9, 1.1, 2.5]` (where `2.5` is spurious loss on `<PAD>`).
   - **Unmasked mean** (wrong): `(0.8+1.2+2.5+2.5 + 0.5+0.9+1.1+2.5) / 8 = 1.50` — corrupted by `<PAD>` tokens.
   - **Masked mean**: `(0.8+1.2 + 0.5+0.9+1.1) / (2 + 3) = 4.5 / 5 = 0.90` — exact average over the 5 real tokens.

**Predict before you slide:** Before opening the interactive lab below, predict how quickly a vanilla recurrent state's gradient magnitude decays as sequence length `T` grows from `5` to `50` when the recurrent weight norm is `< 1.0`.

<!-- play: nn-rnn-gate-lab -->

---

## Why this matters

Standard multi-layer perceptrons (MLPs) and feedforward architectures operate under a fundamental assumption: input vectors $\mathbf{x} \in \mathbb{R}^d$ and label targets $\mathbf{y} \in \mathbb{R}^k$ are independent and identically distributed (i.i.d.) random variables with fixed dimensionality. In enterprise machine learning—spanning natural language processing, financial tick analysis, algorithmic trading, fraud telemetry, genomics, and streaming audio—this assumption violently collapses.

Real-world observations exhibit **temporal, spatial, and structural dependencies** where order encodes semantics:
1. The dimensionality of the input sequence $\mathbf{X} = (\mathbf{x}_1, \mathbf{x}_2, \dots, \mathbf{x}_{T_x})$ and output sequence $\mathbf{Y} = (\mathbf{y}_1, \mathbf{y}_2, \dots, \mathbf{y}_{T_y})$ varies across instances ($T_x, T_y$ are non-static random variables).
2. The conditional probability distribution of the token or event at timestamp $t$ depends intrinsically on the historical prefix $(\mathbf{x}_1, \dots, \mathbf{x}_{t-1})$.
3. Statistical parameters must be shared invariant across temporal positions; learning position-specific linear weights destroys translation invariance and explodes parameter scale.

**Step 1: Map the sequence task**

```mermaid
flowchart TD
    X["Input sequence X"] --> T["Choose mapping"]
    T --> O["One-to-many<br/>caption or audio"]
    T --> M["Many-to-one<br/>sequence to label"]
    T --> S["Many-to-many<br/>tagging or Seq2Seq"]
```

**Step 2: Batch variable-length sequences**

```mermaid
flowchart TD
    X["Variable-length sequences"] --> R["Ragged batch"]
    R --> P["Pad and mask"]
    R --> Q["PackedSequence"]
```

Production systems must bridge the gap between mathematical sequences of variable length $T^{(i)}$ and SIMD/SIMT tensor hardware (NVIDIA GPUs, Google TPUs) that mandates rectangular dense memory buffers. Failure to handle padding, masking, causal bounds, and memory layout leads to subtle bugs: catastrophic silent attention leakage, numerical instability, or millions of dollars in compute waste due to zero-token padding overhead.

---

## The mathematics behind it

### 1.1 The Autoregressive Factorization & Markovian Bounds

Let an arbitrary discrete or continuous sequence of random variables be denoted by $\mathbf{X} = (\mathbf{x}_1, \mathbf{x}_2, \dots, \mathbf{x}_T) \in \mathcal{X}^T$. By the probability chain rule, the exact joint distribution without any independence assumptions factorizes as:

$$P(\mathbf{X}) = P(\mathbf{x}_1, \mathbf{x}_2, \dots, \mathbf{x}_T) = \prod_{t=1}^T P(\mathbf{x}_t \mid \mathbf{x}_1, \mathbf{x}_2, \dots, \mathbf{x}_{t-1}) = \prod_{t=1}^T P(\mathbf{x}_t \mid \mathbf{x}_{<t})$$

In a generative or causal autoregressive setting, modeling the full conditional distribution $P(\mathbf{x}_t \mid \mathbf{x}_{<t})$ requires a conditioning context whose cardinality grows strictly linearly with $t$. Classical $n$-gram statistical language models enforced a stationary Markov assumption of order $k$:

$$P(\mathbf{x}_t \mid \mathbf{x}_{<t}) \approx P(\mathbf{x}_t \mid \mathbf{x}_{t-1}, \mathbf{x}_{t-2}, \dots, \mathbf{x}_{t-k})$$

While this bounds the context length to a finite window $k$, it destroys long-range dependencies:
- If a semantic relationship spans $k+1$ tokens (e.g., matching a subject to a verb across subordinate clauses, or tracking a state variable across a multi-turn financial transaction), an order-$k$ Markov model is blind to the dependency.
- Storing transition probability tables for large vocabularies $|\mathcal{V}|$ scales as $\mathcal{O}(|\mathcal{V}|^k)$, which is intractable for $|\mathcal{V}| \ge 30,000$ when $k > 3$.

Sequence neural networks solve this via a continuous hidden state representation $\mathbf{h}_t \in \mathbb{R}^d$:

$$\mathbf{h}_t = \psi(\mathbf{h}_{t-1}, \mathbf{x}_t; \mathbf{\Theta})$$

$$P(\mathbf{x}_t \mid \mathbf{x}_{<t}) \approx g(\mathbf{h}_{t-1}; \mathbf{\Phi})$$

The recursive transformation $\psi$ compresses arbitrary-length history $\mathbf{x}_{<t}$ into a fixed-capacity metric vector space $\mathbb{R}^d$, allowing parameter size to remain independent of sequence length $T$.

---

### 1.2 The Four Canonical Sequence Topologies

Every sequence modeling problem encountered in production falls into one of four topological mappings:

**Step 1: One input generates a sequence**

```mermaid
flowchart TD
    X["Static input x"] --> H0["Initialize h0 = f_init(x)"]
    H0 --> H["Shared recurrent steps h1 to h2 to h3"]
    H --> Y["Outputs y1, y2, y3"]
```

**Step 2: A sequence maps to one output**

```mermaid
flowchart TD
    X["Inputs x1, x2, x3"] --> H["Shared recurrence h1 to h2 to h3"]
    H --> P["Terminal or pooled state"]
    P --> Y["One output y"]
```

**Step 1: Synchronized many-to-many outputs**

```mermaid
flowchart TD
    X["x1, x2, x3"] --> H["Causal or bidirectional states<br/>h1, h2, h3"]
    H --> Y["Aligned y1, y2, y3"]
```

**Step 2: Asynchronous encoder-decoder outputs**

```mermaid
flowchart TD
    X["Source x1, x2, ..."] --> E["Encoder states"]
    E --> C["Context c or attention"]
    C --> D["Decoder y1, y2, ..."]
```

#### Topology 1: One-to-Many (Static Input $\to$ Dynamic Sequence)
- **Input:** Fixed-dimensional tensor $\mathbf{x} \in \mathbb{R}^{d_{in}}$ (e.g., image feature embedding from a CNN, patient metadata profile, music genre seed).
- **Output:** Temporal sequence $\mathbf{Y} = (\mathbf{y}_1, \dots, \mathbf{y}_{T_y})$.
- **Mechanics:** The input $\mathbf{x}$ initializes the hidden state $\mathbf{h}_0 = f_{init}(\mathbf{x})$, or is concatenated to the decoder inputs at every time step $t \in [1, T_y]$:
  $$\mathbf{h}_t = \psi(\mathbf{h}_{t-1}, [\mathbf{y}_{t-1}; \mathbf{x}])$$
- **Applications:** Image captioning, conditional audio generation, text generation from document metadata.

#### Topology 2: Many-to-One (Dynamic Sequence $\to$ Static Output)
- **Input:** Temporal sequence $\mathbf{X} = (\mathbf{x}_1, \dots, \mathbf{x}_{T_x})$.
- **Output:** Fixed target vector $\mathbf{y} \in \mathbb{R}^{C}$ (e.g., class logits, risk regression scalar).
- **Mechanics:** The sequence is encoded recursively. The terminal hidden state $\mathbf{h}_{T_x}$ (or a pooled representation over all $\mathbf{h}_t$) is projected via an affine transformation:
  $$\hat{\mathbf{y}} = \mathbf{W}_{out} \mathbf{h}_{T_x} + \mathbf{b}_{out}$$
- **Applications:** Sentiment analysis, document classification, transaction fraud scoring, video clip activity detection.

#### Topology 3: Many-to-Many Synchronized ($T_x = T_y$)
- **Input:** $\mathbf{X} = (\mathbf{x}_1, \dots, \mathbf{x}_T)$.
- **Output:** $\mathbf{Y} = (\mathbf{y}_1, \dots, \mathbf{y}_T)$.
- **Mechanics:** Every input frame $\mathbf{x}_t$ maps directly to a synchronous prediction $\hat{\mathbf{y}}_t$. The prediction at step $t$ can be strictly causal (depending only on $\mathbf{x}_{\le t}$) or bidirectional (depending on the full context $\mathbf{X}_{1:T}$):
  $$\hat{\mathbf{y}}_t = \text{Softmax}(\mathbf{W}_{out} \mathbf{h}_t + \mathbf{b}_{out})$$
- **Applications:** Named Entity Recognition (NER), Part-of-Speech (POS) tagging, real-time video frame segmentation, ECG heartbeat anomaly detection.

#### Topology 4: Many-to-Many Asymmetric / Seq2Seq ($T_x \neq T_y$)
- **Input:** $\mathbf{X} = (\mathbf{x}_1, \dots, \mathbf{x}_{T_x})$.
- **Output:** $\mathbf{Y} = (\mathbf{y}_1, \dots, \mathbf{y}_{T_y})$ where $T_x \neq T_y$ in general.
- **Mechanics:** An **Encoder** network ingests $\mathbf{X}$ and compresses it into a semantic context vector $\mathbf{c} = q(\{\mathbf{h}_1, \dots, \mathbf{h}_{T_x}\})$. A **Decoder** network unrolls $\mathbf{c}$ autoregressively:
  $$\mathbf{s}_t = \psi_{dec}(\mathbf{s}_{t-1}, \mathbf{y}_{t-1}, \mathbf{c})$$
  $$\hat{\mathbf{y}}_t = \text{Softmax}(\mathbf{W}_{dec} \mathbf{s}_t)$$
- **Applications:** Neural Machine Translation (NMT), text summarization, speech-to-text (ASR), multi-step time series forecasting.

---

### 1.3 Padding, Attention Masking, and Dynamic Batching Mathematics

In hardware architectures optimized for tensor contractions (NVIDIA Ampere/Hopper Tensor Cores), batched operations execute matrix multiplications of shape $(B, T, D) \times (D, H)$. When instances inside a mini-batch have distinct sequence lengths $L_1, L_2, \dots, L_B$, the sequences must be aligned into a rectangular tensor of uniform length $T_{max} = \max_i L_i$.

```
Instance 1: [Token 1] [Token 2] [Token 3] [Token 4]
Instance 2: [Token 1] [Token 2] [<PAD>]   [<PAD>]
Instance 3: [Token 1] [<PAD>]   [<PAD>]   [<PAD>]
```

Let $x_t^{(i)}$ be the token at step $t$ of batch index $i$. For $t > L_i$, a sentinel index $x_t^{(i)} = \text{PAD\_ID}$ is injected.

#### The Mask Tensor Formulation
To prevent padding tokens from altering network representations and computing loss over nonexistent data, we construct a boolean indicator mask matrix $\mathbf{M} \in \{0, 1\}^{B \times T_{max}}$:

$$M_{i, t} = \begin{cases} 1 & \text{if } t \le L_i \\ 0 & \text{if } t > L_i \end{cases}$$

#### Masked Cross-Entropy Loss Derivation
Let $\hat{\mathbf{y}}_{i, t} \in \Delta^{|\mathcal{V}|-1}$ be the predicted probability distribution over vocabulary $\mathcal{V}$ at step $t$ for instance $i$, and $y_{i, t}^*$ be the ground-truth target class. The unmasked negative log-likelihood is:

$$\ell_{i, t} = -\log \hat{\mathbf{y}}_{i, t}[y_{i, t}^*]$$

If computed naively over the full rectangular tensor, loss gradients will penalize predictions on padding tokens, polluting the parameters. The **Masked Token-Averaged Loss** is formulated as:

$$\mathcal{L}_{batch} = \frac{\sum_{i=1}^B \sum_{t=1}^{T_{max}} M_{i, t} \cdot \ell_{i, t}}{\sum_{i=1}^B \sum_{t=1}^{T_{max}} M_{i, t} + \epsilon} = \frac{\sum_{i=1}^B \sum_{t=1}^{L_i} \ell_{i, t}}{\sum_{i=1}^B L_i + \epsilon}$$

Where $\epsilon = 10^{-8}$ prevents division by zero in empty sequence batches.

#### Causal Autoregressive Masking
In autoregressive decoders, token $t$ must not attend to or aggregate information from future tokens $t' > t$. The causal attention mask $\mathbf{M}^{causal} \in \mathbb{R}^{T \times T}$ is defined as:

$$M_{t, t'}^{causal} = \begin{cases} 0 & \text{if } t' \le t \\ -\infty & \text{if } t' > t \end{cases}$$

When added to unnormalized attention scores $\mathbf{S} = \frac{\mathbf{Q}\mathbf{K}^T}{\sqrt{d_k}}$:

$$\text{Softmax}(\mathbf{S} + \mathbf{M}^{causal})_{t, t'} = \frac{\exp(S_{t, t'} + M_{t, t'}^{causal})}{\sum_{k=1}^T \exp(S_{t, k} + M_{t, k}^{causal})} = \begin{cases} \frac{\exp(S_{t, t'})}{\sum_{k=1}^t \exp(S_{t, k})} & \text{if } t' \le t \\ 0 & \text{if } t' > t \end{cases}$$

This analytically guarantees zero gradient backpropagation from future tokens to earlier states.

---

### 1.4 PyTorch Memory Mechanics: Dense vs Packed Padded Representation

When processing variable-length sequences through Recurrent Neural Networks (RNN/LSTM/GRU) on GPUs, feeding a zero-padded tensor $(B, T_{max}, D)$ causes redundant floating-point operations (FLOPs) and forces the RNN to evaluate $\mathbf{h}_t = \tanh(\mathbf{W}_{hh}\mathbf{h}_{t-1} + \mathbf{W}_{xh}\mathbf{0} + \mathbf{b})$. For long padding tails, this drives the hidden state asymptotically toward the bias fixed point $\mathbf{h}^* \approx \tanh(\mathbf{b})$, corrupting final-state representations!

PyTorch solves this via the `PackedSequence` data structure:

```
Unpacked Batch (B=3, T=4):
Row 0 (len=4): [A1, A2, A3, A4]
Row 1 (len=2): [B1, B2,  0,  0]
Row 2 (len=1): [C1,  0,  0,  0]

Sorted by Length Descending:
Packed Buffer (data): [A1, B1, C1, A2, B2, A3, A4]  (Contiguous 1D Flat Tensor)
batch_sizes:          [ 3,         2,      1,  1 ]  (Sum = 7 valid tokens)
sorted_indices:       [ 0, 1, 2 ]
unsorted_indices:     [ 0, 1, 2 ]
```

**Step 1: Pack only valid time steps**

```mermaid
flowchart TD
    A["Sort by length<br/>L0 >= ... >= L_{B-1}"] --> B["Transpose to time-major"]
    B --> C["Flatten active tokens"]
    C --> D["batch_sizes[t]<br/>counts active sequences"]
```

By unrolling the recurrence over `batch_sizes[t]`, the CUDA kernel launches matrix multiplications with dynamically decreasing batch dimensions:
- Step 0: Matrix multiplication with $B=3$
- Step 1: Matrix multiplication with $B=2$
- Step 2: Matrix multiplication with $B=1$
- Step 3: Matrix multiplication with $B=1$

Total matrix operations execute over exactly $\sum L_i = 7$ tokens instead of $B \times T_{max} = 12$ tokens—saving **41.6% of compute and memory bandwidth**.

---

## 2. Constructed Engineering Scenario

### The \$4.2M Cross-Border Payment Gateway False-Positive Fraud Outage

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

**System Context:** Tier-1 Cross-Border Payment Gateway  
**Date:** October 14, 2024  
**Impact:** \$4,200,000 in blocked legitimate corporate transactions, 18,400 user transaction failures, 4-hour SLA breach, merchant chargeback penalties.

**Step 1: Padding corrupts sequence scores**

```mermaid
sequenceDiagram
    participant Merchant
    participant Model as Fraud Model
    participant Cache as Risk Cache

    Merchant->>Model: Gateway sends 100 charges
    Note over Model: Batch 128 padded to T=120
    Note over Model: Short histories run through 115 PAD zeros
    Model-->>Model: Corrupted h_T yields score 0.9998
    Model->>Cache: Store false decline
    Model-->>Merchant: Gateway returns HTTP 403
```

### 1. Root Cause Analysis (RCA)

The payment gateway upgraded its transaction risk scoring engine from an XGBoost tabular model to a Bidirectional LSTM processing historical transaction sequences (up to 120 past transactions per user). 

In production, micro-batches arrived with extreme sequence length variance:
- Established corporate accounts had 120 transactions ($L = 120$).
- Newly created accounts had 2 to 5 transactions ($L \in [2, 5]$).

The inference pipeline contained two lethal architectural flaws:
1. **Naive Zero-Padding without Masking / Packing:** The inference service constructed a dense tensor of shape `(128, 120, 64)`. Shorter sequences were padded with `0.0`. The tensor was passed directly into `nn.LSTM(batch_first=True)`. The terminal state was extracted using naive indexing: `h_last = out[:, -1, :]`.
2. **Bias Fixed-Point Drift:** For an account with $L=2$, the LSTM processed the 2 real transactions, followed by 118 consecutive steps of zero-input vectors $\mathbf{x}_t = \mathbf{0}$. Because the recurrent formulation is:
   $$\mathbf{h}_t = \tanh(\mathbf{W}_{hh}\mathbf{h}_{t-1} + \mathbf{W}_{xh}\mathbf{0} + \mathbf{b}_h)$$
   Over 118 iterations, the hidden state completely lost its semantic history and converged to the recurrent bias attractor vector $\mathbf{h}^*$. The linear classification head mapped this deterministic attractor vector directly to a fraud probability of $0.9998$.
3. **Loss Reduction Bug in Fine-Tuning:** During nightly retraining, PyTorch's `nn.CrossEntropyLoss()` was called without setting `ignore_index=PAD_ID`. The optimizer spent 85% of its gradient budget attempting to predict arbitrary default tokens in padding slots, degrading actual transaction fraud discrimination.

### 2. Architecture Remediation & Defensive Implementation

To permanently eliminate this vulnerability:
- Implemented **Exact Length Indexing** or `torch.nn.utils.rnn.pack_padded_sequence` with `enforce_sorted=False`.
- Rewrote the classification head to extract $\mathbf{h}_{L_i}^{(i)}$ using `torch.gather` on the actual sequence lengths tensor:
  $$\mathbf{h}_{terminal}^{(i)} = \mathbf{H}^{(i)}[L_i - 1]$$
- Configured dynamic bucketing in inference queues to group sequences of similar length, bounding padding overhead to $< 5\%$.
- Enforced strict unit tests asserting that appending arbitrary padding steps to an input sequence results in identical logits (tolerance $< 10^{-6}$).

---

## 3. High-Performance Architecture & Implementation Patterns

### 3.1 Dynamic Bucketing vs Naive Padding

When training on large datasets with long-tail sequence distributions (e.g., CodeSearchNet, Wikipedia, Financial Ledgers), naive batching introduces massive padding waste.

```
Naive Random Batching:
Batch 1: [len 120, len 12, len 14, len 18] --> Padded to 120 (Waste: 65%)
Batch 2: [len 115, len 110, len 15, len 20] --> Padded to 115 (Waste: 54%)

Dynamic Bucketed Batching:
Bucket 1: [len 12, len 14, len 18, len 22]  --> Padded to 22  (Waste: 8%)
Bucket 2: [len 110, len 112, len 115, len 120] --> Padded to 120 (Waste: 3%)
```

**Step 1: Bucket sequences by length**

```mermaid
flowchart TD
    A["Raw lengths 1 to 512"] --> B["Sort into K buckets"]
    B --> C["Dynamic sampler<br/>max tokens per batch"]
```

**Step 2: Batch similar lengths efficiently**

```mermaid
flowchart TD
    A["Small: 64 x 16"] --> G["Uniform-shape GPU batches"]
    B["Medium: 16 x 64"] --> G
    C["Long: 2 x 512"] --> G
    G --> W["Near-zero padding waste"]
```

> [!model]
> Think of **sequence batching** like shipping parcels of different lengths on a standardized freight pallet: naive zero-padding fills every box with foam up to the longest parcel in the truck (`T_max`), whereas **length bucketing** packs short parcels together and long parcels together so you never pay to ship empty air.

> [!pitfall]
> **Using Batch Normalization or unmasked `reduction='mean'` on padded sequences.** Padding zeros pull BatchNorm's batch-time mean toward zero and deflate variance, while `CrossEntropyLoss(reduction='mean')` without `ignore_index` or global DDP token normalization skews gradient magnitudes across workers with different valid token counts.

---

## Build it step by step

### Try It Live (Browser Python)

Run this pure-Python simulation (standard library only) to see how ragged sequence padding creates compute waste and how a binary mask computes exact token-normalized cross-entropy loss:

```python
import math

seqs = [[4, 9, 2, 7, 1], [3, 8], [5, 6, 1]]
pad_id = 0
max_len = max(len(s) for s in seqs)
padded = [s + [pad_id] * (max_len - len(s)) for s in seqs]
mask = [[1 if tok != pad_id else 0 for tok in row] for row in padded]
valid_tokens = sum(sum(r) for r in mask)
total_cells = len(seqs) * max_len
waste_pct = 100.0 * (total_cells - valid_tokens) / total_cells
print(f"Max len: {max_len}, Valid tokens: {valid_tokens}/{total_cells} ({waste_pct:.1f}% padding waste)")

logits = [[0.2, 2.1, -0.5] for _ in range(max_len)]
def softmax(v):
    m = max(v)
    ex = [math.exp(x - m) for x in v]
    s = sum(ex)
    return [e / s for e in ex]

loss_sum = 0.0
for i, row in enumerate(padded):
    for t, tok in enumerate(row):
        if mask[i][t]:
            probs = softmax(logits[t])
            loss_sum += -math.log(probs[tok % 3])
print(f"Masked mean token loss: {loss_sum / valid_tokens:.4f}")
```

**Expected output:**
```text
Max len: 5, Valid tokens: 10/15 (33.3% padding waste)
Masked mean token loss: 1.5520
```

Below is a complete, self-contained, and runnable implementation containing:
1. `SequenceDataset` with variable-length sequence generation.
2. `DynamicLengthBucketSampler` for zero-waste batch construction.
3. `MaskedCrossEntropyLoss` computed strictly over non-padded tokens.
4. `SequenceClassifier` supporting both Dense Masked Attention and `PackedSequence` processing.
5. Automated verification suite verifying padding invariance, gradient correctness, and memory footprints.

```python
"""
Production Sequence Modeling Core Architecture:
Implements dynamic bucketing, masked cross-entropy, PackedSequence handling,
and padding-invariance test harnesses from scratch.
"""

import math
from typing import Dict, List, Optional, Tuple

import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import DataLoader, Dataset, Sampler


# =====================================================================
# 1. SYNTHETIC DATASET WITH VARIABLE-LENGTH SEQUENCES
# =====================================================================

class SyntheticSequenceDataset(Dataset):
    """
    Generates synthetic sequential data with high length variance to simulate
    real-world conversational, financial, or telemetry logs.
    """
    def __init__(
        self,
        num_samples: int = 1000,
        vocab_size: int = 500,
        min_len: int = 4,
        max_len: int = 128,
        num_classes: int = 4,
        seed: int = 42,
    ) -> None:
        super().__init__()
        torch.manual_seed(seed)
        self.vocab_size = vocab_size
        self.num_classes = num_classes
        self.data: List[Tuple[torch.Tensor, int]] = []

        for _ in range(num_samples):
            # Sample length from log-normal distribution to simulate long tails
            seq_len = int(
                torch.clamp(
                    torch.exp(torch.empty(1).normal_(mean=2.5, std=0.8)),
                    min=min_len,
                    max=max_len,
                ).item()
            )
            # Reserve token 0 for PAD, token 1 for SOS, token 2 for EOS
            tokens = torch.randint(low=3, high=vocab_size, size=(seq_len,), dtype=torch.long)
            
            # Label depends deterministically on first and last valid tokens (testing memory)
            label = int((tokens[0].item() + tokens[-1].item()) % num_classes)
            self.data.append((tokens, label))

    def __len__(self) -> int:
        return len(self.data)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, int]:
        return self.data[idx]


# =====================================================================
# 2. DYNAMIC LENGTH BUCKET SAMPLER
# =====================================================================

class DynamicLengthBucketSampler(Sampler[List[int]]):
    """
    Groups sequences of similar lengths into homogeneous batches to eliminate
    padding memory overhead. Guarantees memory efficiency on GPU clusters.
    """
    def __init__(
        self,
        dataset: SyntheticSequenceDataset,
        batch_size: int,
        shuffle: bool = True,
        bucket_boundaries: Optional[List[int]] = None,
    ) -> None:
        self.dataset = dataset
        self.batch_size = batch_size
        self.shuffle = shuffle

        if bucket_boundaries is None:
            self.bucket_boundaries = [8, 16, 32, 64, 128]
        else:
            self.bucket_boundaries = sorted(bucket_boundaries)

        # Assign indices to buckets
        self.buckets: Dict[int, List[int]] = {i: [] for i in range(len(self.bucket_boundaries) + 1)}
        for idx in range(len(self.dataset)):
            seq_len = len(self.dataset[idx][0])
            bucket_idx = self._get_bucket_idx(seq_len)
            self.buckets[bucket_idx].append(idx)

    def _get_bucket_idx(self, seq_len: int) -> int:
        for i, boundary in enumerate(self.bucket_boundaries):
            if seq_len <= boundary:
                return i
        return len(self.bucket_boundaries)

    def __iter__(self):
        batches = []
        for bucket_idx, indices in self.buckets.items():
            if not indices:
                continue
            indices_copy = list(indices)
            if self.shuffle:
                # Permute within bucket
                perm = torch.randperm(len(indices_copy)).tolist()
                indices_copy = [indices_copy[p] for p in perm]

            # Form batches
            for i in range(0, len(indices_copy), self.batch_size):
                batch = indices_copy[i : i + self.batch_size]
                if len(batch) > 0:
                    batches.append(batch)

        if self.shuffle:
            perm_batches = torch.randperm(len(batches)).tolist()
            batches = [batches[p] for p in perm_batches]

        for batch in batches:
            yield batch

    def __len__(self) -> int:
        total_batches = 0
        for indices in self.buckets.values():
            total_batches += math.ceil(len(indices) / self.batch_size)
        return total_batches


# =====================================================================
# 3. COLLATOR FOR PADDING AND MASK GENERATION
# =====================================================================

def pad_sequence_collator(
    batch: List[Tuple[torch.Tensor, int]],
    pad_id: int = 0,
) -> Dict[str, torch.Tensor]:
    """
    Collate function to align ragged 1D sequence tensors into a uniform 2D matrix
    and construct associated binary masks and length vectors.
    """
    lengths = torch.tensor([len(item[0]) for item in batch], dtype=torch.long)
    labels = torch.tensor([item[1] for item in batch], dtype=torch.long)
    max_len = int(lengths.max().item())

    batch_size = len(batch)
    padded_inputs = torch.full((batch_size, max_len), fill_value=pad_id, dtype=torch.long)
    mask = torch.zeros((batch_size, max_len), dtype=torch.bool)

    for i, (tokens, _) in enumerate(batch):
        l = len(tokens)
        padded_inputs[i, :l] = tokens
        mask[i, :l] = True

    return {
        "inputs": padded_inputs,      # Shape: (B, T_max)
        "lengths": lengths,           # Shape: (B,)
        "mask": mask,                 # Shape: (B, T_max), True for real tokens
        "labels": labels,             # Shape: (B,)
    }


# =====================================================================
# 4. MASKED LOSS FUNCTIONS
# =====================================================================

class MaskedCrossEntropyLoss(nn.Module):
    """
    Numerically stable token-masked cross-entropy loss.
    Guarantees that padded slots contribute exactly zero gradient.
    """
    def __init__(self, eps: float = 1e-8) -> None:
        super().__init__()
        self.eps = eps

    def forward(
        self,
        logits: torch.Tensor,      # Shape: (B, T, V)
        targets: torch.Tensor,     # Shape: (B, T)
        mask: torch.Tensor,        # Shape: (B, T), bool
    ) -> torch.Tensor:
        # Flatten tensors
        B, T, V = logits.shape
        logits_flat = logits.view(-1, V)
        targets_flat = targets.view(-1)
        mask_flat = mask.view(-1)

        # Standard Cross Entropy without reduction
        loss_unreduced = F.cross_entropy(logits_flat, targets_flat, reduction="none")

        # Apply mask
        masked_loss = loss_unreduced * mask_flat.float()
        
        # Normalize strictly by the count of active tokens
        total_tokens = mask_flat.sum().float()
        loss = masked_loss.sum() / torch.clamp(total_tokens, min=self.eps)
        return loss


# =====================================================================
# 5. ROBUST SEQUENCE ENCODER (PACKED & MASKED DENSE)
# =====================================================================

class ProductionSequenceClassifier(nn.Module):
    """
    Sequence classifier supporting both PyTorch PackedSequence and Dense Masked modes.
    Extracts true terminal states using length index gathering, avoiding the bias-drift bug.
    """
    def __init__(
        self,
        vocab_size: int,
        embed_dim: int,
        hidden_dim: int,
        num_classes: int,
        pad_id: int = 0,
        use_packed_sequence: bool = True,
    ) -> None:
        super().__init__()
        self.pad_id = pad_id
        self.hidden_dim = hidden_dim
        self.use_packed_sequence = use_packed_sequence

        self.embedding = nn.Embedding(vocab_size, embed_dim, padding_idx=pad_id)
        self.gru = nn.GRU(
            input_size=embed_dim,
            hidden_size=hidden_dim,
            batch_first=True,
            bidirectional=False,
        )
        self.classifier = nn.Sequential(
            nn.Linear(hidden_dim, hidden_dim // 2),
            nn.ReLU(),
            nn.Linear(hidden_dim // 2, num_classes),
        )

    def forward(
        self,
        inputs: torch.Tensor,   # Shape: (B, T)
        lengths: torch.Tensor,  # Shape: (B,)
    ) -> torch.Tensor:
        B, T = inputs.shape
        embeds = self.embedding(inputs)  # Shape: (B, T, D)

        if self.use_packed_sequence:
            # CPU lengths tensor required by pack_padded_sequence
            lengths_cpu = lengths.cpu()
            packed_embeds = nn.utils.rnn.pack_padded_sequence(
                embeds, lengths_cpu, batch_first=True, enforce_sorted=False
            )
            packed_out, h_n = self.gru(packed_embeds)
            # h_n shape: (num_layers * num_directions, B, H) -> (1, B, H)
            terminal_state = h_n.squeeze(0)  # Shape: (B, H)
        else:
            out, _ = self.gru(embeds)  # Shape: (B, T, H)
            # DEFENSIVE EXTRACTION: Do NOT use out[:, -1, :]!
            # Gather exact terminal state at lengths[i] - 1
            idx = (lengths - 1).view(-1, 1, 1).expand(B, 1, self.hidden_dim)
            terminal_state = torch.gather(out, dim=1, index=idx).squeeze(1)  # Shape: (B, H)

        logits = self.classifier(terminal_state)
        return logits


# =====================================================================
# 6. VERIFICATION HARNESS & TEST SUITE
# =====================================================================

def run_verification_tests() -> None:
    """
    Executes rigorous assertions on:
    1. Padding invariance of terminal predictions.
    2. Zero gradient flow into padding tokens.
    3. Equivalence of PackedSequence vs Explicit Gathering.
    """
    print("[TEST 1] Verifying Padding Invariance of Terminal State Extraction...")
    vocab_size = 100
    embed_dim = 32
    hidden_dim = 64
    num_classes = 5

    model_gather = ProductionSequenceClassifier(
        vocab_size, embed_dim, hidden_dim, num_classes, use_packed_sequence=False
    )
    model_gather.eval()

    # Create sequence: [10, 20, 30]
    seq_unpadded = torch.tensor([[10, 20, 30]], dtype=torch.long)
    len_unpadded = torch.tensor([3], dtype=torch.long)

    # Create padded sequence: [10, 20, 30, 0, 0, 0, 0, 0]
    seq_padded = torch.tensor([[10, 20, 30, 0, 0, 0, 0, 0]], dtype=torch.long)
    len_padded = torch.tensor([3], dtype=torch.long)

    with torch.no_grad():
        logits_unpadded = model_gather(seq_unpadded, len_unpadded)
        logits_padded = model_gather(seq_padded, len_padded)

    diff = torch.max(torch.abs(logits_unpadded - logits_padded)).item()
    assert diff < 1e-6, f"Padding corrupted the terminal prediction! Absolute difference: {diff}"
    print(f"  PASS: Absolute discrepancy between unpadded and padded input = {diff:.2e}")

    print("[TEST 2] Verifying PackedSequence vs Dense Gathering Equivalence...")
    model_packed = ProductionSequenceClassifier(
        vocab_size, embed_dim, hidden_dim, num_classes, use_packed_sequence=True
    )
    # Clone weights
    model_packed.load_state_dict(model_gather.state_dict())
    model_packed.eval()

    with torch.no_grad():
        logits_from_packed = model_packed(seq_padded, len_padded)

    packed_diff = torch.max(torch.abs(logits_unpadded - logits_from_packed)).item()
    assert packed_diff < 1e-5, f"Packed output diverged! Diff: {packed_diff}"
    print(f"  PASS: Discrepancy between PackedSequence and Dense Gather = {packed_diff:.2e}")

    print("[TEST 3] Verifying Zero Gradient Flow into Padding Slots in Masked CrossEntropy...")
    loss_fn = MaskedCrossEntropyLoss()
    pred_logits = torch.randn(2, 4, 10, requires_grad=True)
    targets = torch.tensor([[1, 2, 0, 0], [4, 5, 6, 0]], dtype=torch.long)
    mask = torch.tensor([[True, True, False, False], [True, True, True, False]], dtype=torch.bool)

    loss = loss_fn(pred_logits, targets, mask)
    loss.backward()

    # The gradients for padding slots (where mask is False) must be strictly 0.0
    grad_pad_0 = pred_logits.grad[0, 2:]  # Sequence 0, slots 2 and 3
    grad_pad_1 = pred_logits.grad[1, 3:]  # Sequence 1, slot 3
    assert torch.all(grad_pad_0 == 0.0), "Padding tokens received non-zero gradient in instance 0!"
    assert torch.all(grad_pad_1 == 0.0), "Padding tokens received non-zero gradient in instance 1!"
    print("  PASS: Gradients for all padded slots are strictly zero.")

    print("\nAll architectural verification tests PASSED successfully.")


if __name__ == "__main__":
    # Execute verification suite
    run_verification_tests()

    # Benchmark Dynamic Batch Sampler efficiency
    print("\n--- Benchmarking Dynamic Length Bucket Sampler ---")
    dataset = SyntheticSequenceDataset(num_samples=500, min_len=4, max_len=128)
    bucket_sampler = DynamicLengthBucketSampler(dataset, batch_size=16, shuffle=False)
    loader = DataLoader(dataset, batch_sampler=bucket_sampler, collate_fn=pad_sequence_collator)

    total_tokens_padded = 0
    total_tokens_actual = 0

    for batch in loader:
        b_inputs = batch["inputs"]
        b_lengths = batch["lengths"]
        total_tokens_padded += b_inputs.numel()
        total_tokens_actual += b_lengths.sum().item()

    waste_pct = (1.0 - (total_tokens_actual / total_tokens_padded)) * 100.0
    print(f"Total Allocated Padded Tokens : {total_tokens_padded}")
    print(f"Total True Information Tokens : {total_tokens_actual}")
    print(f"Padding Memory Overhead       : {waste_pct:.2f}%")
```

---

## Interview practice

### Question 1: In Distributed Data Parallel (DDP) training of sequence models, how should the cross-entropy loss reduction be normalized across workers when sequence lengths are ragged?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
Standard `torch.nn.CrossEntropyLoss(reduction='mean')` reduces by dividing by the number of elements in the local batch tensor ($B_{local} \times T_{max}$). In ragged sequences, this introduces two forms of gradient distortion:
1. Padded tokens artificially inflate the divisor if not masked, under-weighting actual tokens in heavily padded batches.
2. Even with an `ignore_index` mask, dividing locally by the number of valid tokens $N_k = \sum_{i=1}^{B_{local}} L_i$ on worker $k$ results in an inconsistent gradient step when workers have different token counts. If Worker 0 computes loss over $N_0 = 10,000$ tokens while Worker 1 processes $N_1 = 2,000$ tokens, averaging their raw gradients via `all_reduce` assigns equal weight ($50\%$) to both workers, despite Worker 0 processing $5\times$ more empirical data.

**Correct Production Remediation:**  
Compute the total unreduced loss sum locally: $S_k = \sum \ell_{i, t} \cdot M_{i, t}$. Execute an `all_reduce` collective communication call on both the loss sum $S = \sum_{k=1}^W S_k$ and the global token count $N_{total} = \sum_{k=1}^W N_k$. Set the final scalar loss as $\mathcal{L} = S / N_{total}$. This ensures the distributed objective matches exact mathematical single-node gradient equivalence.

</details>

---

### Question 2: Why can't we export PyTorch models containing `pack_padded_sequence` directly to TensorRT or ONNX for real-time inference? What is the production alternative?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
`torch.nn.utils.rnn.pack_padded_sequence` is a dynamic CPU/GPU hybrid operation that sorts indices and flattens tensors into ragged buffers based on a runtime 1D integer tensor `lengths`. 
- ONNX export engines and TensorRT execution graphs require static or semi-static tensor shapes (dynamic axes bounded by dimension bounds like `min_shape=(1, 1, 64)`, `max_shape=(32, 128, 64)`). The internal jagged buffer representation of `PackedSequence` breaks the multidimensional tensor stride contracts required by TensorRT's memory allocator and kernel fusions.
- Furthermore, TensorRT utilizes optimized GEMM kernels that assume contiguous multidimensional arrays $(B, T, D)$ where stride calculation is $S_t = D$.

**Production Alternative:**  
For TensorRT/ONNX export:
1. Avoid `PackedSequence` entirely at inference time.
2. Use dense input representations with explicit length tracking: feed $(B, T, D)$ directly through the RNN/Transformer.
3. Use a custom CUDA kernel or standard tensor operations (e.g., `torch.gather` or matrix masking with `torch.where`) to extract the terminal hidden states $\mathbf{h}_{L_i-1}^{(i)}$ without reshaping the contiguous tensor buffer.

</details>

---

### Question 3: What is "Exposure Bias" in Seq2Seq models trained with Teacher Forcing, and how does Scheduled Sampling mathematically address it?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
During training under standard **Teacher Forcing**, the decoder predicts token $\mathbf{y}_t$ conditioned on the **ground-truth prefix**:
$$P(\mathbf{y}_t \mid \mathbf{y}_{1:t-1}^*, \mathbf{c})$$
However, during production inference (autoregressive free-running generation), ground-truth tokens are unavailable; the decoder must condition on its own **potentially flawed previous predictions**:
$$P(\mathbf{y}_t \mid \hat{\mathbf{y}}_{1:t-1}, \mathbf{c})$$

**The Failure Mode:**  
If the model emits a single erroneous token at step $t=1$, the hidden state enters a region of the representation space $\mathbb{R}^H$ never encountered during training. Errors compound exponentially down the temporal trajectory, causing hallucination loops or early termination.

**Scheduled Sampling Formulation:**  
Bengio et al. proposed scheduled sampling: during training step $t$, the input fed to the next step is chosen via a Bernoulli trial with probability $\epsilon_i$:

$$\mathbf{x}_{t+1} = \begin{cases} \mathbf{y}_t^* & \text{with probability } \epsilon_i \\ \text{argmax}_{\mathbf{y}} P(\mathbf{y} \mid \mathbf{x}_{\le t}) & \text{with probability } 1 - \epsilon_i \end{cases}$$

Where the curriculum decay schedule systematically decreases $\epsilon_i$ from $1.0$ (pure teacher forcing) to $0.0$ (pure autoregressive inference) using an exponential or inverse-sigmoid schedule as training steps $i$ progress:

$$\epsilon_i = \frac{k}{k + \exp(i / k)}$$

This forces the recurrent network to learn recovery dynamics from its own intermediate errors.

</details>

---

### Question 4: How does naive zero-padding corrupt Batch Normalization layers in sequential models, and why is Layer Normalization immune?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
Let a batch of sequences be represented as a dense tensor $\mathbf{X} \in \mathbb{R}^{B \times T \times D}$. If shorter sequences are padded with zeros, a fraction $P = 1 - \frac{\sum L_i}{B \times T}$ of the tensor elements are identically zero.

**Batch Normalization Failure:**  
Batch Normalization computes mean and variance across the batch and time dimensions for each feature dimension $d \in [1, D]$:

$$\mu_d = \frac{1}{B \times T} \sum_{i=1}^B \sum_{t=1}^T X_{i, t, d}$$

$$\sigma_d^2 = \frac{1}{B \times T} \sum_{i=1}^B \sum_{t=1}^T (X_{i, t, d} - \mu_d)^2$$

Because zeros are included in the denominator $B \times T$ and numerator:
1. The empirical mean $\mu_d$ is pulled toward zero proportionally to the padding fraction $P$.
2. The empirical variance $\sigma_d^2$ is artificially deflated.
3. During test time, running statistics $(\mathbb{E}[\mu], \mathbb{E}[\sigma^2])$ will fail completely if the test batch has a different padding ratio than training batches.

**Why Layer Normalization is Immune:**  
Layer Normalization normalizes strictly across the hidden feature dimension $D$ **independently for each individual token**:

$$\mu_{i, t} = \frac{1}{D} \sum_{d=1}^D X_{i, t, d}, \quad \sigma_{i, t}^2 = \frac{1}{D} \sum_{d=1}^D (X_{i, t, d} - \mu_{i, t})^2$$

For any valid token at step $t \le L_i$, $\mu_{i, t}$ and $\sigma_{i, t}$ are computed exclusively from the active channels of that specific token. Padded slots at $t > L_i$ are completely decoupled from valid slots and can be cleanly zeroed out via binary masking without polluting active token statistics.

</details>

---

### Question 5: When implementing Causal Masking in attention-based sequence models, what numerical hazard occurs if one uses `-float('inf')` versus `-1e4` or `-1e9` in mixed-precision (FP16/BF16) training?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
In PyTorch FP32, using `-float('inf')` inside attention masks is standard because $\exp(-\infty) = 0.0$ analytically. However, in **FP16 (Half Precision)** training:
1. The dynamic range of IEEE 754 half-precision float is $[-65504, 65504]$. Any negative number smaller than $-65504$ overflows to `-inf`.
2. If an entire row in the attention score matrix happens to be masked (which occurs in decoder self-attention when padding tokens are causal, or in cross-attention with empty prefixes), all elements in that row become $-\infty$.
3. Evaluating Softmax on a row of all $-\infty$:
   $$\text{Softmax}([-\infty, \dots, -\infty])_i = \frac{e^{-\infty}}{\sum e^{-\infty}} = \frac{0}{0} = \mathbf{NaN}$$
4. Once a `NaN` is produced in the forward activation tensor, backpropagation propagates `NaN` gradients across the entire network, permanently destroying model weights.

**Production Solution:**  
Use `torch.finfo(dtype).min` or a bounded large negative constant tailored to the precision format (e.g., `-1e4` for FP16, `-1e9` for FP32/BF16). Additionally, ensure that attention implementations guard against completely masked rows by injecting an $\epsilon$ or setting masked rows to a uniform distribution prior to downstream projection.

</details>

---

## Check your understanding

1. **Implement Packed Sequence From Scratch:** Write a pure NumPy function that takes a list of variable-length 1D arrays, sorts them, generates the contiguous 1D data buffer and `batch_sizes` array, and unrolls a simple matrix multiplication without ever instantiating a padded 2D array.
2. **Dynamic Bucketing Thresholds:** Benchmark padding waste on a dataset with lengths drawn from a Pareto distribution ($\alpha = 1.5$). Compare uniform bucket boundaries vs quantile-based boundaries. Verify that quantile bucketing achieves $< 3\%$ waste across $10,000$ sequences.
3. **Loss Masking Numerical Equivalence:** Prove mathematically and verify empirically in PyTorch that masking the loss tensor post-cross-entropy yields identical gradients to modifying the target tensor with `ignore_index`.

---

## Master Cheat Sheet

> [!cheatsheet] Sequence Modeling & Ragged Batching — Master Cheat Sheet
> ### 1. Four Sequence Topologies
> - **One-to-Many:** Static vector $\mathbf{x} \to$ sequence $\mathbf{Y}$ (image captioning).
> - **Many-to-One:** Sequence $\mathbf{X} \to$ single label $\hat{\mathbf{y}}$ via $\mathbf{h}_{T_x}$ or pooling (sentiment, fraud).
> - **Many-to-Many (Sync):** $T_x = T_y$, aligned per-step outputs $\hat{\mathbf{y}}_t$ (NER, POS tagging).
> - **Many-to-Many (Seq2Seq):** $T_x \neq T_y$, Encoder compresses $\mathbf{X}$ and Decoder unrolls $\mathbf{Y}$ autoregressively.
>
> ### 2. Batching, Masking & Export
> - **Padding Mask:** $M_{i,t} = \mathbb{I}(t \le L_i)$; use `-1e4` (FP16) or `-1e9` (FP32/BF16) instead of `-inf` to avoid `0/0 = NaN` in all-masked rows.
> - **Normalization:** Use **LayerNorm** (per-token across $D$), never **BatchNorm** (polluted by pad zeros).
> - **ONNX / TensorRT:** Avoid `PackedSequence` at inference; use dense $(B, T, D)$ tensors + `torch.gather` on terminal indices.
>
> ### 3. Production Checklist
> - [ ] Loss reduction normalized by global valid token count across DDP workers (`S_total / N_total`).
> - [ ] Dynamic length bucketing enabled for long-tailed sequence length distributions.
> - [ ] Decoder training uses Teacher Forcing with Scheduled Sampling or Beam Search evaluated for exposure bias.

---

### Quick-Fire Interview Checks

> [!interview]
> How do you handle variable-length sequences in PyTorch without wasting GPU compute or corrupting loss gradients?

<details><summary>What a strong answer covers</summary>

- Pad to batch $T_{\max}$ and apply a binary mask $M_{i,t}$ or `ignore_index` so padded positions contribute zero loss and zero gradient.
- Pair with **dynamic length bucketing** so sequences of similar length share batches, cutting padding overhead to $<5\%$.
- For RNN training, `pack_padded_sequence` skips padded steps entirely; for ONNX/TensorRT inference, keep dense $(B, T, D)$ tensors and index terminal states via `torch.gather`.

</details>

> [!interview]
> Why does BatchNorm fail on padded sequence batches while LayerNorm works cleanly?

<details><summary>What a strong answer covers</summary>

- BatchNorm averages across $(B, T)$, so padding zeros pull the mean toward zero and shrink the variance proportionally to the padding ratio, breaking train/eval running stats.
- LayerNorm normalizes independently per token across the feature dimension $D$, so padded slots never interact with valid token statistics.

</details>

> [!interview]
> What is exposure bias in Seq2Seq models, and how do you mitigate it?

<details><summary>What a strong answer covers</summary>

- During Teacher Forcing, the decoder conditions on ground-truth $\mathbf{y}_{<t}^*$; at inference it conditions on its own predictions $\hat{\mathbf{y}}_{<t}$, causing compounding drift after any early error.
- Mitigate with Scheduled Sampling (annealing ground-truth probability $\epsilon_i \to 0$) during training and Beam Search at inference.

</details>

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Sequence Modeling & Seq2Seq Quiz](/practice/quiz/nn03-00-sequence-modeling-seq2seq/).

<details>
<summary><strong>1. Why do classical order-$k$ Markov $n$-gram models fail on long-range dependencies?</strong></summary>

They truncate conditioning context to $k$ prior tokens and require $\mathcal{O}(|\mathcal{V}|^k)$ transition storage, which explodes for large vocabularies and misses dependencies spanning $> k$ tokens.
</details>

<details>
<summary><strong>2. Which sequence topology fits Named Entity Recognition (NER) and why?</strong></summary>

Synchronized Many-to-Many ($T_x = T_y$), because every input token $\mathbf{x}_t$ receives an aligned entity tag $\hat{\mathbf{y}}_t$.
</details>

<details>
<summary><strong>3. What goes wrong when using `-float('inf')` in FP16 attention masks?</strong></summary>

If an entire row is masked, Softmax computes $\exp(-\infty) / \sum \exp(-\infty) = 0 / 0 = \text{NaN}$, corrupting activations and gradients. Use `-1e4` (FP16) or `torch.finfo(dtype).min`.
</details>

<details>
<summary><strong>4. Why does `CrossEntropyLoss(reduction='mean')` break gradient equivalence across DDP workers with ragged batches?</strong></summary>

Each worker divides by its local valid token count $N_k$, giving equal `all_reduce` weight to workers with vastly different numbers of real tokens. You must sum unreduced losses and divide by global `N_total`.
</details>

<details>
<summary><strong>5. Why is `PackedSequence` avoided in TensorRT/ONNX inference exports?</strong></summary>

`pack_padded_sequence` relies on dynamic runtime 1D `lengths` indexing into jagged buffers, violating the static/bounded multidimensional tensor stride contracts required by TensorRT and ONNX.
</details>

<details>
<summary><strong>6. What problem does dynamic length bucketing solve?</strong></summary>

It groups sequences of similar lengths into the same mini-batch, minimizing the gap between $L_i$ and $T_{\max}$ and reducing wasted padding FLOPs from $>50\%$ to $<5\%$.
</details>

---

## References

- [Hochreiter & Schmidhuber (1997), *Long Short-Term Memory*](https://www.bioinf.jku.at/publications/older/2604.pdf)
- [Bahdanau et al. (2015), *Neural Machine Translation by Jointly Learning to Align and Translate*](https://arxiv.org/abs/1409.0473)
- [Vaswani et al. (2017), *Attention Is All You Need*](https://arxiv.org/abs/1706.03762)

## Summary

- Sequence models replace fixed i.i.d. assumptions with autoregressive factorization $P(\mathbf{X}) = \prod_t P(\mathbf{x}_t \mid \mathbf{x}_{<t})$ and parameter-shared hidden states $\mathbf{h}_t$.
- Every sequence problem maps to One-to-Many, Many-to-One, Synchronized Many-to-Many, or Asymmetric Seq2Seq.
- Ragged sequences require explicit masking, LayerNorm (not BatchNorm), and dynamic length bucketing to avoid compute waste and statistical corruption.
- Production DDP training must normalize cross-entropy by the global valid token count, and inference exports should use dense tensors with `torch.gather` rather than `PackedSequence`.
