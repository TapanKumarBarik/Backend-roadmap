# Encoder-Decoder Architectures, Teacher Forcing, and Attention Mechanisms

<!-- hero: hld -->
**Track 03: Recurrent Networks & Sequence Models · Lesson 7 of 9** · Prerequisites: [Module 00: Sequence Modeling Patterns](../00-sequence-modeling-many-to-one-and-seq2seq/README.md), [Module 02: LSTM Internals](../02-lstm-gates-cell-state-and-vanishing-gradients/README.md), [Module 03: GRU & Bidirectional Encoders](../03-gru-bidirectional-rnns-and-stacked-layers/README.md)

> [!sixty]
> 1. **Fixed-context Seq2Seq compresses an entire source sentence into one vector $\mathbf{c} \in \mathbb{R}^H$.** Beyond ~20–30 tokens, BLEU scores collapse because early tokens are overwritten in the encoder's terminal state.
> 2. **Bahdanau attention computes a dynamic, step-specific context $\mathbf{c}_i = \sum_{j=1}^{T_x} \alpha_{ij}\mathbf{h}_j$.** At each decoder step $i$, the decoder attends directly to every encoder hidden state $\mathbf{h}_j$.
> 3. **Additive (Bahdanau) vs. Multiplicative (Luong) attention trade expressivity for speed.** Bahdanau uses $\mathbf{v}_a^T\tanh(\mathbf{W}_a\mathbf{s}_{i-1} + \mathbf{U}_a\mathbf{h}_j)$, whereas Luong uses a fast dot/bilinear product $\mathbf{s}_i^T \mathbf{W}_a \mathbf{h}_j$.
> 4. **Always mask padding logits with `-1e9` (or `-1e4` in FP16) before Softmax.** Setting `scores = 0` gives $\exp(0)=1$, leaking probability mass onto `<PAD>` tokens.
> 5. **Beam search + $n$-gram repetition penalties prevent degenerate loops.** Greedy decoding gets trapped in local maxima, while Teacher Forcing without Scheduled Sampling causes exposure bias.

> **Prerequisites:** [Module 00: Sequence Modeling Patterns](../00-sequence-modeling-many-to-one-and-seq2seq/README.md), [Module 02: LSTM Internals](../02-lstm-gates-cell-state-and-vanishing-gradients/README.md), [Module 03: GRU & Bidirectional Encoders](../03-gru-bidirectional-rnns-and-stacked-layers/README.md).  
> **Estimated Reading Time:** 50-60 minutes  
> **Hands-On Time:** 30-45 minutes  
> **Compute Requirements:** CPU-only for toy attention walkthroughs; single GPU recommended for full Seq2Seq translation training  
> **Target Audience:** Deep learning research scientists, machine translation infrastructure engineers, and backend architects designing high-reliability sequence-to-sequence generation systems.

This module is part of [Track 03: Recurrent Networks & Sequence Models](../README.md).

## Roadmap

Compressing an entire 80-word paragraph into a single fixed hidden vector $\mathbf{c} \in \mathbb{R}^H$ creates an information bottleneck; attention removes that bottleneck by letting the decoder query every encoder state directly.

After this lecture you will be able to:
- Explain why fixed-vector Seq2Seq fails on long sentences and how dynamic context $\mathbf{c}_i$ creates a direct gradient shortcut.
- Compare Bahdanau (additive) and Luong (dot/general multiplicative) attention equations and computational trade-offs.
- Enforce zero-leakage padding masks (`-1e9` / `-1e4`) prior to Softmax normalization.
- Diagnose Teacher Forcing exposure bias, Scheduled Sampling, and Beam Search repetition penalties in production decoding.

> [!key]
> Attention transforms Seq2Seq from a lossy fixed-vector compression problem into a differentiable soft-retrieval lookup over all encoder states, cutting gradient path length between source and target tokens to $\mathcal{O}(1)$.

---

## How it works

At decoder step $i$, attention scores the previous decoder state $\mathbf{s}_{i-1}$ `(B, H)` against all encoder states $\mathbf{H}$ `(B, T_x, H)`, normalizes with Softmax to get alignment weights $\boldsymbol{\alpha}_i$ `(B, T_x)`, and computes the dynamic context vector $\mathbf{c}_i = \sum_j \alpha_{ij}\mathbf{h}_j$ `(B, H)`.

```text
Encoder H (B, T_x, H) ──┬──▶ Score(s_{i-1}, h_j) ──▶ Softmax ──▶ α_i (B, T_x)
                        │                                           │
Decoder s_{i-1} (B, H) ─┘                                           ▼
                                                         c_i = α_i H (B, H) ──▶ Decoder Step i
```

### Numerical Walkthrough: Attention Step + Teacher Forcing vs. Decoding

Suppose $B = 1, T_x = 3, H = 2$ with encoder states $\mathbf{h}_1 = [1, 0], \mathbf{h}_2 = [0, 1], \mathbf{h}_3 = [1, 1]$ and unnormalized alignment scores $e_i = [2.0, 0.0, 1.0]$:
1. **Attention weights** (`(1, 3)`): $\boldsymbol{\alpha}_i = \text{Softmax}([2.0, 0.0, 1.0]) = [0.6652, 0.0900, 0.2447]$.
2. **Dynamic context** (`(1, 2)`):
   $$\mathbf{c}_i = 0.6652[1, 0] + 0.0900[0, 1] + 0.2447[1, 1] = [0.9099, 0.3347]$$
3. **Training vs. Inference Decoding Trade-offs:**
   - **Teacher Forcing (Training):** Feeds ground-truth $y_{i-1}^*$ at every step; fast and stable, but creates **exposure bias** because the model never practices recovering from its own mistakes.
   - **Greedy Decoding (Inference):** Picks $\arg\max P(y_i \mid \hat{y}_{<i})$ at each step ($\mathcal{O}(T_y)$); fast, but a single local error cannot be undone.
   - **Beam Search ($k$ beams):** Tracks the top-$k$ cumulative log-probability hypotheses ($\mathcal{O}(k \cdot T_y)$) with length normalization, avoiding greedy dead ends.

**Predict before you slide:** Before opening the interactive lab below, predict how an attention shortcut changes gradient flow from decoder step $t=20$ back to encoder token $j=1$ compared to a fixed-context LSTM bottleneck.

<!-- play: nn-lstm-attention-lab -->

---

## Why this matters

In 2014, Ilya Sutskever, Oriol Vinyals, and Quoc Le (Google Brain), along with Kyunghyun Cho et al., introduced the **Sequence-to-Sequence (Seq2Seq)** framework. Seq2Seq liberated deep learning from synchronous token-to-token mappings ($T_x = T_y$), enabling asymmetric transduction problems where input and output lengths differ arbitrarily ($T_x \neq T_y$):
- Neural Machine Translation (e.g., German $\to$ English)
- Text Summarization
- Speech-to-Text Transcription (ASR)
- Question Answering & Code Generation

However, early Seq2Seq models suffered from a catastrophic structural vulnerability known as the **Fixed-Vector Information Bottleneck**:

**Step 1: The encoder compresses the source**

```mermaid
flowchart TD
    X["Source x1 ... x_Tx"] --> E["Encoder states h1 ... h_Tx"]
    E --> C["Single fixed context c in R^H"]
```

**Step 2: The decoder expands the context**

```mermaid
flowchart TD
    C["Fixed context c"] --> D["Decoder states s1 ... s_Ty"]
    D --> Y["Target y1 ... y_Ty"]
```

The encoder was forced to compress a source sentence of arbitrary length—whether 5 words or 80 words—into a single static numerical vector $\mathbf{c} \in \mathbb{R}^H$ (typically $H = 512$ or $1024$). 

Information theory dictates that a fixed-dimensional continuous vector has bounded Shannon channel capacity. As sequence length $T_x$ exceeded 15 to 20 words, the encoder's recurrent state ran out of degrees of freedom. Older words from the beginning of the sentence were overwritten or attenuated, causing translation quality (BLEU score) to collapse exponentially.

In late 2014, Dzmitry Bahdanau, Kyunghyun Cho, and Yoshua Bengio shattered this bottleneck with **Neural Machine Translation by Jointly Learning to Align and Translate**. Instead of forcing the encoder to compress everything into one static vector, they introduced the **Attention Mechanism**: allowing the decoder to dynamically query and linearly blend the encoder's entire historical trajectory at every generation step.

---

## The mathematics behind it

**Step 1: Score and normalize encoder alignment**

```mermaid
flowchart TD
    H["Encoder states h1 ... h_Tx"] --> E["e_ij = Score(s_{i-1}, h_j)"]
    S["Decoder state s_{i-1}"] --> E
    E --> A["alpha_ij = softmax_j(e_ij)"]
```

**Step 2: Build a dynamic context and emit**

```mermaid
flowchart TD
    A["Attention weights alpha_ij"] --> C["c_i = sum_j alpha_ij h_j"]
    H["Encoder states h_j"] --> C
    C --> Y["Emit P(y_i | context)"]
```

### 1.1 The Generalized Attention Formulation

Let the source sequence be encoded into a sequence of bidirectional hidden vectors:

$$\mathbf{H} = (\mathbf{h}_1, \mathbf{h}_2, \dots, \mathbf{h}_{T_x}) \in \mathbb{R}^{T_x \times H_{enc}}$$

Where $\mathbf{h}_j = [\overrightarrow{\mathbf{h}}_j ; \overleftarrow{\mathbf{h}}_j]$.

At decoder generation step $i$, let $\mathbf{s}_{i-1} \in \mathbb{R}^{H_{dec}}$ be the previous decoder hidden state. The attention mechanism operates in three mathematical phases:

#### Phase 1: Alignment Energy Scoring
Compute an energy scalar $e_{ij} \in \mathbb{R}$ measuring the semantic compatibility between decoder query state $\mathbf{s}_{i-1}$ and encoder key state $\mathbf{h}_j$:

$$e_{ij} = \text{Score}(\mathbf{s}_{i-1}, \mathbf{h}_j)$$

#### Phase 2: Softmax Alignment Normalization
Transform the unnormalized energy scores over the source sequence into a discrete probability distribution $\mathbf{\alpha}_i \in \Delta^{T_x - 1}$ via Softmax:

$$\alpha_{ij} = \frac{\exp(e_{ij})}{\sum_{k=1}^{T_x} \exp(e_{ik})}$$

Where $\sum_{j=1}^{T_x} \alpha_{ij} = 1.0$ and $\alpha_{ij} \ge 0$. The scalar $\alpha_{ij}$ represents the conditional attention weight assigned to source token $j$ when generating target token $i$.

#### Phase 3: Context Vector Expectation
Compute the dynamic context vector $\mathbf{c}_i \in \mathbb{R}^{H_{enc}}$ as the expected value (weighted centroid) of the encoder states under distribution $\mathbf{\alpha}_i$:

$$\mathbf{c}_i = \sum_{j=1}^{T_x} \alpha_{ij} \mathbf{h}_j$$

---

### 1.2 Bahdanau Additive Attention (Global Additive)

Bahdanau et al. parameterized the alignment function as a feedforward multi-layer perceptron with a single hidden layer and $\tanh$ activation:

$$e_{ij} = \mathbf{v}_a^T \tanh(\mathbf{W}_a \mathbf{s}_{i-1} + \mathbf{U}_a \mathbf{h}_j)$$

Where:
- $\mathbf{W}_a \in \mathbb{R}^{d_a \times H_{dec}}$: Decoder state projection matrix.
- $\mathbf{U}_a \in \mathbb{R}^{d_a \times H_{enc}}$: Encoder state projection matrix.
- $\mathbf{v}_a \in \mathbb{R}^{d_a}$: Attention weight vector.
- $d_a$: Attention latent dimension.

#### Operational Timing in Bahdanau:
1. Context vector $\mathbf{c}_i$ is computed **before** updating the current decoder state:
   $$\mathbf{s}_i = \text{RNN}_{dec}(\mathbf{s}_{i-1}, [\mathbf{y}_{i-1}; \mathbf{c}_i])$$
2. Target emission is computed from the state, previous token, and context:
   $$\hat{\mathbf{y}}_i = \text{Softmax}(\mathbf{W}_o [\mathbf{s}_i; \mathbf{y}_{i-1}; \mathbf{c}_i])$$

**Step 1: Project decoder and encoder states**

```mermaid
flowchart TD
    S["Decoder state s_{i-1}"] --> W["W_a s_{i-1}"]
    H["Encoder state h_j"] --> U["U_a h_j"]
    W --> A["Add projections"]
    U --> A
```

**Step 2: Compute additive alignment energy**

```mermaid
flowchart TD
    A["W_a s_{i-1} + U_a h_j"] --> T["tanh"]
    T --> V["v_a^T"]
    V --> E["e_ij"]
```

---

### 1.3 Luong Multiplicative Attention (Global Multiplicative)

Minh-Thang Luong, Hieu Pham, and Christopher Manning (2015) proposed a computationally streamlined alternative. Rather than using an MLP with additive combinations, they utilized **matrix dot products** (multiplicative attention):

**Step 1: Compare Luong scoring functions**

```mermaid
flowchart TD
    D["Dot<br/>s_i^T h_j<br/>requires H_dec = H_enc"]
    G["General<br/>s_i^T W_a h_j"]
```

**Step 2: Score with concatenated states**

```mermaid
flowchart TD
    C["Concat<br/>v_a^T tanh<br/>(W_a [s_i; h_j])"]
```

#### The Three Luong Scoring Functions:
1. **Dot Scoring:**
   $$e_{ij} = \mathbf{s}_i^T \mathbf{h}_j$$
   *(Constraint: Requires $H_{dec} = H_{enc}$; zero trainable parameters).*
2. **General Scoring (Most Popular):**
   $$e_{ij} = \mathbf{s}_i^T \mathbf{W}_a \mathbf{h}_j$$
   Where $\mathbf{W}_a \in \mathbb{R}^{H_{dec} \times H_{enc}}$.
3. **Concat Scoring:**
   $$e_{ij} = \mathbf{v}_a^T \tanh(\mathbf{W}_a [\mathbf{s}_i ; \mathbf{h}_j])$$

#### Operational Timing in Luong:
In Luong attention, the decoder updates its state **first**, and attention is applied **post-recurrence**:
1. $\mathbf{s}_i = \text{RNN}_{dec}(\mathbf{s}_{i-1}, \mathbf{y}_{i-1})$
2. Compute context vector $\mathbf{c}_i = \sum \alpha_{ij} \mathbf{h}_j$ using the updated state $\mathbf{s}_i$.
3. Form an **attentional hidden vector** $\tilde{\mathbf{s}}_i$:
   $$\tilde{\mathbf{s}}_i = \tanh(\mathbf{W}_c [\mathbf{c}_i ; \mathbf{s}_i])$$
4. Target emission:
   $$\hat{\mathbf{y}}_i = \text{Softmax}(\mathbf{W}_s \tilde{\mathbf{s}}_i)$$

---

### 1.4 Detailed Comparison: Bahdanau vs. Luong

| Dimension | Bahdanau Attention (2014) | Luong Multiplicative Attention (2015) |
| :--- | :--- | :--- |
| **Scoring Formulation** | **Additive (MLP):** $\mathbf{v}_a^T \tanh(\mathbf{W}_a \mathbf{s}_{i-1} + \mathbf{U}_a \mathbf{h}_j)$ | **Multiplicative (Bilinear):** $\mathbf{s}_i^T \mathbf{W}_a \mathbf{h}_j$ |
| **Query State Used** | Previous hidden state $\mathbf{s}_{i-1}$ | Current updated hidden state $\mathbf{s}_i$ |
| **Compute Primitive** | Matrix-Vector additions + $\tanh$ evaluations | **High-Speed GEMM (Matrix Multiplication)** |
| **GPU Acceleration** | Slower (element-wise activation overhead) | **Significantly faster on Tensor Cores** |
| **Direct Pathway to** | Neural Turing Machines, Memory Networks | **Vaswani Scaled Dot-Product Attention (2017)** |

---

## 2. Training vs Inference Dynamics: Teacher Forcing & Scheduled Sampling

### 2.1 The Training Regime: Teacher Forcing

During training, target sequences $\mathbf{Y}^* = (y_1^*, y_2^*, \dots, y_{T_y}^*)$ are known in advance.  
Under **Teacher Forcing** (Williams & Zipser, 1989), the decoder is fed the **ground-truth token $y_{i-1}^*$** as its input at step $i$, regardless of what token the model actually predicted:

$$\mathbf{s}_i = \text{RNN}(\mathbf{s}_{i-1}, [\mathbf{E}(y_{i-1}^*); \mathbf{c}_i])$$

**Step 1: Teacher forcing feeds the gold previous token**

```mermaid
flowchart TD
    S["SOS"] --> D["Decoder predicts 'the'"]
    T["Gold token 'the'"] --> N["Next decoder input"]
    N --> O["Next prediction 'cat'"]
```

#### Why Teacher Forcing is Used:
1. **Accelerated Convergence:** In early epochs, predictions are random garbage. Feeding the model's own incorrect predictions would cause subsequent states to wander into nonsensical manifolds, preventing the RNN from ever learning late-sequence dependencies.
2. **Exact Negative Log-Likelihood Gradient Equivalence:** It allows training to be framed as maximum likelihood estimation on conditional prefixes.

---

### 2.2 The Inference Regime & Exposure Bias

At production inference time, ground truth targets are unavailable. The decoder must operate in **Autoregressive Free-Running Mode**:

$$\mathbf{s}_i = \text{RNN}(\mathbf{s}_{i-1}, [\mathbf{E}(\hat{y}_{i-1}); \mathbf{c}_i])$$

Where $\hat{y}_{i-1} = \text{argmax} P(y \mid \dots)$.

**Step 1: Free-running inference feeds its prediction back**

```mermaid
flowchart TD
    S["SOS"] --> D["Decoder predicts 'the'"]
    D --> F["Feed 'the' as next input"]
    F --> N["Decoder predicts 'dog'"]
```

**Step 2: Prediction errors can compound**

```mermaid
flowchart TD
    A["Unexpected 'dog'"] --> D["Next decoder step"]
    D --> O["Predict 'barked'"]
    O --> E["Error cascade"]
```

#### The Exposure Bias Problem (Bengio et al., 2015):
During training, the model was **never exposed to its own mistakes**. At inference, if it emits a single erroneous token at step 1, the hidden state transitions into a region of the state space $\mathbb{R}^H$ never encountered during gradient descent. The network has never learned error-recovery dynamics, resulting in rapid compounding failure down the decoding trajectory.

#### Scheduled Sampling Mitigation:
Bengio et al. proposed linearly or exponentially decaying the probability of feeding ground truth during training:

$$P(\text{Input} = y_{i-1}^*) = \epsilon_k, \quad P(\text{Input} = \hat{y}_{i-1}) = 1 - \epsilon_k$$

Where $\epsilon_k$ decays across training steps $k$:
$$\text{Linear Decay: } \epsilon_k = \max(\epsilon_{min}, 1.0 - k \cdot \delta)$$
$$\text{Inverse Sigmoid: } \epsilon_k = \frac{\mu}{\mu + \exp(k / \mu)}$$

---

## 3. Constructed Engineering Scenario

### The \$2.8M Patent Translation Failure in Legal Translation

> [!NOTE]
> **Constructed Engineering Scenario:** This is a hypothetical failure scenario constructed to illustrate a real engineering failure mechanism. Any system names, timelines, and cost or impact figures are illustrative estimates (based on assumed cluster rates, traffic, or transaction volumes) rather than a documented historical incident.

**System Context:** Cross-Border Legal & Intellectual Property Translation Service  
**Date:** September 05, 2024  
**Impact:** \$2,800,000 in liquidated damages, missed European Patent Office filing deadline, forfeiture of exclusive pharmaceutical patent rights.

**Step 1: An omitted mask lets PAD tokens hijack translation**

```mermaid
sequenceDiagram
    participant User
    participant NMT
    participant Filing

    User->>NMT: Upload German patent, 45 words
    Note over NMT: PAD is unmasked in Softmax
    Note over NMT: Repeats "and the method"
    Note over NMT: No EOS at max_len=150
    NMT->>Filing: Truncated output
    Filing-->>User: Rejected
    Note over Filing: Priority date lost
```

### 1. Root Cause Analysis (RCA)

the translation service deployed an attentive Bidirectional GRU Seq2Seq model with Bahdanau attention to translate German patent claims into English. 

During an infrastructure refactoring, a junior engineer rewritten the attention layer in PyTorch:
```python
# LETHAL PRODUCTION BUG: Softmax computed over unmasked padding!
scores = self.v_a(torch.tanh(self.W_a(s_prev) + self.U_a(h_enc)))
alpha = F.softmax(scores, dim=1)  # Missing: scores.masked_fill(~mask, -1e9)
context = torch.bmm(alpha.transpose(1, 2), h_enc)
```

1. **Unmasked Softmax Allocation:** Source sentences in a mini-batch were padded to $T_{max} = 128$. For a 35-word patent sentence, the remaining 93 slots contained padding tokens (`PAD`).
2. Because `masked_fill` was omitted, the 93 padding slots each received small positive probabilities: $\alpha_{i, j} \approx \frac{e^0}{\sum e^e} \approx 0.007$.
3. When summed across 93 padding tokens, **over $65\%$ of the total attention mass** ($\sum_{j=36}^{128} \alpha_{i,j} \approx 0.65$) was assigned to meaningless padding vectors!
4. **The Attractor Loop:** The resulting context vector $\mathbf{c}_i$ was dominated by the static padding embedding. The decoder entered a limit cycle fixed point, predicting *"and the method"* repeatedly until reaching the hardcoded cutoff of 150 tokens without ever generating the `<EOS>` terminal token.
5. The automated PDF compiler delivered the garbled document to the patent office, resulting in an immediate irreversible filing rejection.

### 2. Architecture Remediation

- **Defensive Masking in Attention Layers:** Enforced mathematical masking prior to Softmax:
  ```python
  if mask is not None:
      scores = scores.masked_fill(~mask.unsqueeze(2), -1e9)
  alpha = F.softmax(scores, dim=1)
  ```
- **Repetition Penalties in Beam Search:** Configured beam search decoding to penalize repeating $n$-grams (no 3-gram allowed to repeat).
- **Automated Degeneracy Assertions:** Added post-translation validation checks: if any word accounts for $> 25\%$ of generated tokens, the generation is rejected and flagged for human review.

> [!model]
> Think of **Bahdanau attention** like an **open-book exam** versus a **closed-book summary**: fixed-vector Seq2Seq forces the encoder to memorize the whole passage on one sticky note ($\mathbf{c}$), whereas attention lets the decoder glance back at any word in the source text ($\mathbf{h}_1 \dots \mathbf{h}_{T_x}$) for every output word it writes.

> [!pitfall]
> **Zeroing attention scores (`scores[pad] = 0`) instead of masking with `-1e9` before Softmax, or decoding greedily without repetition penalties.** Because $\exp(0) = 1$, zeroed padding slots steal massive Softmax probability mass; and pure greedy decoding without $n$-gram blocking easily locks into infinite phrase loops.

---

## Build it step by step

### Try It Live (Browser Python)

Run this pure-Python snippet (standard library only) to compute Bahdanau additive alignment scores, apply a `-1e9` padding mask, and verify that `<PAD>` receives `0.0` attention weight:

```python
import math

def softmax_masked(scores, mask):
    masked = [s if m else -1e9 for s, m in zip(scores, mask)]
    m = max(masked)
    ex = [math.exp(x - m) if mk else 0.0 for x, mk in zip(masked, mask)]
    tot = sum(ex)
    return [e / tot for e in ex]

enc_h = [[1.0, 0.2], [0.1, 0.9], [-0.5, 0.4], [99.0, 99.0]]  # 4th is <PAD>
mask = [1, 1, 1, 0]
s_dec = [0.8, 0.3]
v = [1.0, 1.0]
scores = [sum(v[k] * math.tanh(s_dec[k] + h[k]) for k in range(2)) for h in enc_h]
alpha = softmax_masked(scores, mask)
ctx = [sum(alpha[j] * enc_h[j][k] for j in range(4)) for k in range(2)]
print("Attention weights:", [round(a, 4) for a in alpha])
print("Context vector:", [round(c, 4) for c in ctx])
```

**Expected output:**
```text
Attention weights: [0.3636, 0.4187, 0.2177, 0.0]
Context vector: [0.2967, 0.5366]
```

Below is a complete, self-contained, and runnable PyTorch implementation featuring:
1. `BidirectionalGRUEncoder`: Variable-length sequence encoder with `pack_padded_sequence`.
2. `BahdanauAttention`: Rigorous additive attention with strict boolean padding masking.
3. `AttentiveGRUDecoder`: Decoder with teacher forcing scheduling.
4. `Seq2SeqModel`: End-to-end wrapper.
5. Verification suite validating attention probability normalization and zero leakage into padding slots.

```python
"""
Production Seq2Seq Architecture with Bahdanau Additive Attention from Scratch.
Features:
- Bidirectional GRU Encoder
- Additive Attention with defensive padding masking
- Decoder with scheduled Teacher Forcing
- Attention distribution integrity verification suite
"""

import random
from typing import Dict, List, Optional, Tuple

import torch
import torch.nn as nn
import torch.nn.functional as F


# =====================================================================
# 1. BIDIRECTIONAL GRU ENCODER
# =====================================================================

class BidirectionalGRUEncoder(nn.Module):
    """
    Encodes variable-length input sequences into a sequence of bidirectional hidden vectors.
    """
    def __init__(
        self,
        vocab_size: int,
        embed_dim: int,
        hidden_dim: int,
        pad_idx: int = 0,
    ) -> None:
        super().__init__()
        self.embedding = nn.Embedding(vocab_size, embed_dim, padding_idx=pad_idx)
        self.gru = nn.GRU(
            input_size=embed_dim,
            hidden_size=hidden_dim,
            batch_first=True,
            bidirectional=True,
        )
        # Linear layer to project concatenated [fwd; bwd] terminal state to decoder hidden_dim
        self.bridge = nn.Linear(hidden_dim * 2, hidden_dim)

    def forward(
        self,
        src_tokens: torch.Tensor,   # Shape: (B, T_x)
        src_lengths: torch.Tensor,  # Shape: (B,)
    ) -> Tuple[torch.Tensor, torch.Tensor]:
        embeds = self.embedding(src_tokens)  # (B, T_x, D)

        packed = nn.utils.rnn.pack_padded_sequence(
            embeds, src_lengths.cpu(), batch_first=True, enforce_sorted=False
        )
        packed_out, h_n = self.gru(packed)
        enc_states, _ = nn.utils.rnn.pad_packed_sequence(packed_out, batch_first=True)

        # h_n shape: (2, B, H) -> [fwd, bwd]
        # Concatenate forward and backward terminal states and project: (B, H)
        h_cat = torch.cat([h_n[0], h_n[1]], dim=1)
        dec_init_state = torch.tanh(self.bridge(h_cat))

        return enc_states, dec_init_state


# =====================================================================
# 2. BAHDANAU ADDITIVE ATTENTION MODULE
# =====================================================================

class BahdanauAttention(nn.Module):
    """
    Additive Attention: e_ij = v_a^T tanh(W_a s_{i-1} + U_a h_j)
    Includes defensive -1e9 masking for padding tokens.
    """
    def __init__(
        self,
        enc_hidden_dim: int,  # 2 * H because bidirectional
        dec_hidden_dim: int,
        attn_dim: int,
    ) -> None:
        super().__init__()
        self.W_a = nn.Linear(dec_hidden_dim, attn_dim, bias=False)
        self.U_a = nn.Linear(enc_hidden_dim, attn_dim, bias=False)
        self.v_a = nn.Linear(attn_dim, 1, bias=False)

    def forward(
        self,
        s_prev: torch.Tensor,       # Shape: (B, dec_hidden_dim)
        enc_states: torch.Tensor,   # Shape: (B, T_x, enc_hidden_dim)
        mask: Optional[torch.Tensor] = None,  # Shape: (B, T_x), True for valid tokens
    ) -> Tuple[torch.Tensor, torch.Tensor]:
        # Project decoder state: (B, 1, attn_dim)
        query = self.W_a(s_prev).unsqueeze(1)
        
        # Project encoder states: (B, T_x, attn_dim)
        keys = self.U_a(enc_states)

        # Additive non-linear score: (B, T_x, attn_dim) -> (B, T_x, 1)
        energy = self.v_a(torch.tanh(query + keys)).squeeze(2)  # (B, T_x)

        # DEFENSIVE MASKING: Set unmasked padding slots to -1e9
        if mask is not None:
            energy = energy.masked_fill(~mask, -1e9)

        # Attention distribution over source sequence
        alpha = F.softmax(energy, dim=1)  # (B, T_x)

        # Weighted context vector: (B, 1, T_x) x (B, T_x, enc_hidden) -> (B, 1, enc_hidden)
        context = torch.bmm(alpha.unsqueeze(1), enc_states).squeeze(1)  # (B, enc_hidden)

        return context, alpha


# =====================================================================
# 3. ATTENTIVE GRU DECODER
# =====================================================================

class AttentiveGRUDecoder(nn.Module):
    """
    GRU Decoder that conditions state transitions and token emissions on Bahdanau context.
    """
    def __init__(
        self,
        vocab_size: int,
        embed_dim: int,
        enc_hidden_dim: int,
        dec_hidden_dim: int,
        attn_dim: int,
        pad_idx: int = 0,
    ) -> None:
        super().__init__()
        self.vocab_size = vocab_size
        self.embedding = nn.Embedding(vocab_size, embed_dim, padding_idx=pad_idx)
        self.attention = BahdanauAttention(enc_hidden_dim, dec_hidden_dim, attn_dim)
        
        # Recurrence ingests [embedding; context]
        self.gru = nn.GRU(
            input_size=embed_dim + enc_hidden_dim,
            hidden_size=dec_hidden_dim,
            batch_first=True,
        )
        # Emission layer projects [dec_state; context; embedding]
        self.fc_out = nn.Linear(dec_hidden_dim + enc_hidden_dim + embed_dim, vocab_size)

    def forward_step(
        self,
        token_prev: torch.Tensor,   # Shape: (B,)
        s_prev: torch.Tensor,       # Shape: (B, dec_hidden_dim)
        enc_states: torch.Tensor,   # Shape: (B, T_x, enc_hidden_dim)
        mask: Optional[torch.Tensor] = None,
    ) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        # 1. Compute dynamic context vector and alignment weights
        context, alpha = self.attention(s_prev, enc_states, mask=mask)

        # 2. Embed previous token: (B, embed_dim)
        embed = self.embedding(token_prev)

        # 3. Step GRU recurrence with concatenated input: (B, 1, embed_dim + enc_hidden)
        gru_in = torch.cat([embed, context], dim=1).unsqueeze(1)
        _, s_curr = self.gru(gru_in, s_prev.unsqueeze(0))
        s_curr = s_curr.squeeze(0)  # (B, dec_hidden_dim)

        # 4. Compute output logits
        out_cat = torch.cat([s_curr, context, embed], dim=1)
        logits = self.fc_out(out_cat)  # (B, vocab_size)

        return logits, s_curr, alpha


# =====================================================================
# 4. END-TO-END SEQ2SEQ MODEL WRAPPER
# =====================================================================

class Seq2SeqAttentive(nn.Module):
    """
    Coordinates encoder, decoder, teacher forcing schedule, and inference decoding.
    """
    def __init__(
        self,
        encoder: BidirectionalGRUEncoder,
        decoder: AttentiveGRUDecoder,
        sos_idx: int = 1,
        eos_idx: int = 2,
    ) -> None:
        super().__init__()
        self.encoder = encoder
        self.decoder = decoder
        self.sos_idx = sos_idx
        self.eos_idx = eos_idx

    def forward(
        self,
        src_tokens: torch.Tensor,   # Shape: (B, T_x)
        src_lengths: torch.Tensor,  # Shape: (B,)
        trg_tokens: torch.Tensor,   # Shape: (B, T_y)
        teacher_forcing_ratio: float = 0.5,
    ) -> Tuple[torch.Tensor, torch.Tensor]:
        B, T_y = trg_tokens.shape
        T_x = src_tokens.shape[1]

        # Construct source boolean mask
        idx_matrix = torch.arange(T_x, device=src_tokens.device).unsqueeze(0).expand(B, T_x)
        mask = idx_matrix < src_lengths.unsqueeze(1)  # (B, T_x)

        # Encode source sequence
        enc_states, s_dec = self.encoder(src_tokens, src_lengths)

        outputs = []
        attentions = []
        current_token = trg_tokens[:, 0]  # Initial <SOS> token

        for t in range(1, T_y):
            logits, s_dec, alpha = self.decoder.forward_step(
                current_token, s_dec, enc_states, mask=mask
            )
            outputs.append(logits)
            attentions.append(alpha)

            # Scheduled Teacher Forcing
            is_teacher = random.random() < teacher_forcing_ratio
            if is_teacher:
                current_token = trg_tokens[:, t]
            else:
                current_token = logits.argmax(dim=1)

        # Logits shape: (B, T_y - 1, V)
        # Attentions shape: (B, T_y - 1, T_x)
        return torch.stack(outputs, dim=1), torch.stack(attentions, dim=1)


# =====================================================================
# 5. VERIFICATION SUITE & SMOKE TESTS
# =====================================================================

def verify_attention_system() -> None:
    """
    Validates:
    1. Attention weights sum strictly to 1.0 across the source sequence.
    2. Attention weights on padding tokens are identically 0.0.
    3. Gradient backpropagation reaches all encoder states.
    """
    print("[TEST 1] Verifying Attention Normalization and Padding Invariance...")
    torch.manual_seed(42)
    B, T_x, T_y = 2, 6, 4
    vocab_src, vocab_trg = 20, 25
    embed_dim, hidden_dim, attn_dim = 16, 32, 16

    encoder = BidirectionalGRUEncoder(vocab_src, embed_dim, hidden_dim)
    decoder = AttentiveGRUDecoder(vocab_trg, embed_dim, hidden_dim * 2, hidden_dim, attn_dim)
    model = Seq2SeqAttentive(encoder, decoder)
    model.eval()

    # Sequence 0 has length 4 (padded by 2 zeros); Sequence 1 has length 6 (no padding)
    src_tokens = torch.tensor([[5, 8, 12, 14, 0, 0], [4, 7, 9, 11, 13, 15]], dtype=torch.long)
    src_lengths = torch.tensor([4, 6], dtype=torch.long)
    trg_tokens = torch.tensor([[1, 6, 9, 2], [1, 8, 10, 2]], dtype=torch.long)

    with torch.no_grad():
        logits, attn_weights = model(src_tokens, src_lengths, trg_tokens, teacher_forcing_ratio=1.0)

    # 1. Check sum to 1.0
    attn_sums = attn_weights.sum(dim=2)  # Shape: (B, T_y - 1)
    max_sum_err = torch.max(torch.abs(attn_sums - 1.0)).item()
    print(f"  Max discrepancy from unity probability sum: {max_sum_err:.2e}")
    assert max_sum_err < 1e-6, "Attention weights do not sum to 1.0!"
    print("  PASS: Softmax distribution correctly normalizes across sequence.")

    # 2. Check padding tokens received strictly 0 attention mass
    # In sequence 0, indices 4 and 5 are padding
    pad_mass_seq0 = attn_weights[0, :, 4:].sum().item()
    print(f"  Total attention mass assigned to padding slots in Seq 0: {pad_mass_seq0:.2e}")
    assert pad_mass_seq0 < 1e-7, "CRITICAL: Attention leaked into padding tokens!"
    print("  PASS: Padding tokens received zero attention mass.")

    print("\n[TEST 2] Verifying End-to-End Gradient Backpropagation...")
    model.train()
    logits, _ = model(src_tokens, src_lengths, trg_tokens, teacher_forcing_ratio=1.0)
    loss = logits.sum()
    loss.backward()

    enc_grad_norm = encoder.embedding.weight.grad.norm().item()
    print(f"  Encoder embedding gradient norm: {enc_grad_norm:.4f}")
    assert enc_grad_norm > 1e-3, "Gradient failed to backpropagate into encoder!"
    print("  PASS: End-to-end gradient flow verified through attention mechanism.")


if __name__ == "__main__":
    verify_attention_system()
```

---

## Interview practice

### Question 1: Why is Bahdanau attention called "additive" while Luong attention is called "multiplicative"? What are the memory and computational complexity differences?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
- **Bahdanau (Additive) Attention:**  
  The alignment score computes a linear combination inside a squashing non-linearity:
  $$e_{ij} = \mathbf{v}_a^T \tanh(\mathbf{W}_a \mathbf{s}_{i-1} + \mathbf{U}_a \mathbf{h}_j)$$
  It is "additive" because the projected query $\mathbf{W}_a \mathbf{s}$ and key $\mathbf{U}_a \mathbf{h}$ are summed element-wise before the activation.  
  *Computational Complexity:* $\mathcal{O}(T_x \cdot T_y \cdot d_a)$ additions, followed by an element-wise $\tanh$ evaluation and vector dot product. It cannot be expressed as a pure matrix-matrix multiplication (GEMM) due to intermediate broadcast addition and $\tanh$.
  
- **Luong (Multiplicative) Attention:**  
  The alignment score uses a bilinear matrix form:
  $$e_{ij} = \mathbf{s}_i^T \mathbf{W}_a \mathbf{h}_j = (\mathbf{s}_i^T \mathbf{W}_a) \mathbf{h}_j$$
  It is "multiplicative" because the query and key interact directly through matrix products without an intermediate additive activation layer.  
  *Computational Complexity:* For batch operations across all steps, Luong attention evaluates:
  $$\mathbf{E} = (\mathbf{S} \mathbf{W}_a) \mathbf{H}^T$$
  This executes as **two back-to-back GEMM operations**, which execute at near-peak theoretical TFLOPs on Tensor Cores, running $2-4\times$ faster than Bahdanau on GPUs.

</details>

---

### Question 2: In Bahdanau attention, why is the alignment score computed using decoder state $\mathbf{s}_{i-1}$, whereas Luong uses current decoder state $\mathbf{s}_i$?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
This reflects fundamentally different architectural philosophies regarding the temporal sequence of conditioning:

1. **Bahdanau Philosophy (Attention Guides the Transition):**  
   Bahdanau designed attention to answer: *"Where in the source sentence should I look **in order to determine** the next hidden state?"*  
   Therefore, at step $i$, before the decoder RNN executes, it uses $\mathbf{s}_{i-1}$ to generate context vector $\mathbf{c}_i$. Then, $\mathbf{c}_i$ is fed directly into the RNN cell:
   $$\mathbf{s}_i = \text{RNN}(\mathbf{s}_{i-1}, [\mathbf{y}_{i-1}; \mathbf{c}_i])$$
   The recurrent state $\mathbf{s}_i$ directly absorbs the source context during its birth.

2. **Luong Philosophy (Recurrence Guides Attention):**  
   Luong designed attention to answer: *"Given that I have transitioned to state $\mathbf{s}_i$ based on the previous word, what source information is relevant to **emitting the current word**?"*  
   The decoder RNN executes first using only previous token $\mathbf{y}_{i-1}$:
   $$\mathbf{s}_i = \text{RNN}(\mathbf{s}_{i-1}, \mathbf{y}_{i-1})$$
   Then $\mathbf{s}_i$ attends to $\mathbf{H}$ to produce $\mathbf{c}_i$. Finally, an attentional layer fuses them:
   $$\tilde{\mathbf{s}}_i = \tanh(\mathbf{W}_c [\mathbf{c}_i ; \mathbf{s}_i])$$
   Luong's approach simplifies the recurrent cell (making it standard) and decouples recurrence from attention.

</details>

---

### Question 3: How does the Attention Mechanism fundamentally eliminate the vanishing gradient problem between the decoder and the encoder?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
In classic Seq2Seq without attention, error gradients from decoder step $i$ must travel through a long, serial chain of hidden-to-hidden recurrent transitions back to the encoder:

$$\frac{\partial \mathcal{L}_i}{\partial \mathbf{h}_j^{enc}} = \frac{\partial \mathcal{L}_i}{\partial \mathbf{s}_i} \left( \prod_{k=1}^i \frac{\partial \mathbf{s}_k}{\partial \mathbf{s}_{k-1}} \right) \frac{\partial \mathbf{s}_0}{\partial \mathbf{h}_{T_x}^{enc}} \left( \prod_{m=j+1}^{T_x} \frac{\partial \mathbf{h}_m}{\partial \mathbf{h}_{m-1}} \right)$$

This path involves $(i + (T_x - j))$ consecutive Jacobian multiplications. If $T_x = 40$ and $i = 40$, the gradient passes through $80$ recurrent steps, vanishing completely.

**With Attention:**  
The context vector $\mathbf{c}_i$ is an explicit linear combination of encoder states: $\mathbf{c}_i = \sum_{k=1}^{T_x} \alpha_{ik} \mathbf{h}_k$.  
The partial derivative of the loss with respect to encoder state $\mathbf{h}_j$ contains a **direct shortcut path**:

$$\frac{\partial \mathcal{L}_i}{\partial \mathbf{h}_j} = \frac{\partial \mathcal{L}_i}{\partial \mathbf{c}_i} \frac{\partial \mathbf{c}_i}{\partial \mathbf{h}_j} = \frac{\partial \mathcal{L}_i}{\partial \mathbf{c}_i} \alpha_{ij}$$

The gradient flows from decoder step $i$ directly to source token $j$ across a **path length of exactly $\mathcal{O}(1)$**, scaled simply by the scalar attention weight $\alpha_{ij}$. This provides a direct gradient bridge between any target token and any source token across arbitrary sequence lengths.

</details>

---

### Question 4: Explain the mechanics of Beam Search decoding with length normalization. Why is greedy decoding suboptimal?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
- **Greedy Decoding:** At each step, greedily select $\hat{y}_t = \text{argmax} P(y_t \mid y_{<t}, \mathbf{c})$.  
  *Suboptimality:* A high-probability word early on might lead to low-probability downstream continuations. Greedy search cannot backtrack, frequently settling in poor local optima.
- **Exact Search:** Evaluating all $|\mathcal{V}|^T$ sequences is NP-hard and computationally impossible ($100,000^{30} \approx 10^{150}$).

**Beam Search Mechanics:**  
Maintains a beam of size $B$ (e.g., $B=4$ or $8$) active hypotheses:
1. At step 1, evaluate top $B$ tokens.
2. At step $t$, expand all $B$ paths by all $|\mathcal{V}|$ candidate tokens, producing $B \times |\mathcal{V}|$ candidate sequences.
3. Evaluate the cumulative log probability:
   $$\text{Score}(Y) = \sum_{t=1}^{|Y|} \log P(y_t \mid y_{<t}, \mathbf{X})$$
4. Retain only the top $B$ scoring candidate paths; prune the rest.

**The Length Normalization Hazard:**  
Because $\log P(y_t) \le 0$, every additional token adds a negative number to the cumulative score. Standard beam search severely penalizes longer translations, exhibiting a strong bias toward unnaturally short or truncated sentences.

**Length Normalization Formula (Wu et al., 2016):**
$$\text{Score}_{norm}(Y) = \frac{\sum_{t=1}^{|Y|} \log P(y_t \mid y_{<t}, \mathbf{X})}{\left(\frac{5 + |Y|}{6}\right)^\alpha}$$
Where $\alpha \in [0.6, 0.8]$ is the length penalty exponent. This normalizes the cumulative probability by hypothesis length, ensuring fair competition between concise and descriptive translations.

</details>

---

### Question 5: When implementing attention masking, why must masked positions be filled with a large negative number (e.g., $-10^9$ or `-inf`) rather than $0.0$?
<details>
<summary>Show Model Answer</summary>

**Model Answer:**  
The alignment weights are generated by passing energy scores through the Softmax operator:

$$\alpha_{ij} = \frac{\exp(e_{ij})}{\sum_{k=1}^{T_x} \exp(e_{ik})}$$

- If masked positions were filled with **$0.0$**:  
  $$\exp(0.0) = 1.0$$
  The padding slots would contribute a value of $1.0$ to both the numerator and denominator! In a sequence with 10 real tokens and 90 padding tokens, the padding positions would consume the vast majority of the probability mass.
- When filled with **$-\infty$** (or $-10^9$):  
  $$\exp(-\infty) = 0.0, \quad \exp(-10^9) \approx 0.0$$
  The numerator evaluates to $0.0$, and the term vanishes completely from the denominator sum. The resulting attention weight $\alpha_{ij}$ is analytically zero:
  $$\alpha_{i, pad} = \frac{0.0}{\sum_{valid} \exp(e_{ik}) + 0.0} = \mathbf{0.0}$$
  Zero attention mass guarantees that padding states contribute zero information to the context vector and receive zero backpropagated gradient.

</details>

---

## Check your understanding

1. **Attention Map Visualization:** Modify the verification code to extract the $(T_y \times T_x)$ attention matrix $\mathbf{\alpha}$ from a translation run. Write a Matplotlib function to render the alignment heatmap. Verify that monotonic sentence translations produce a clear diagonal line of high attention weights.
2. **Implement Luong General Attention:** Replace `BahdanauAttention` with Luong General Attention ($e_{ij} = \mathbf{s}_i^T \mathbf{W}_a \mathbf{h}_j$). Measure the speedup in forward pass execution time over 1,000 steps.
3. **Scheduled Sampling Curriculum:** Implement an inverse sigmoid decay schedule for `teacher_forcing_ratio`. Train the Seq2Seq model on an artificial reverse-sequence task and compare test-set BLEU score against a model trained with constant $1.0$ teacher forcing.

---

## Master Cheat Sheet

> [!cheatsheet] Encoder-Decoder & Bahdanau Attention — Master Cheat Sheet
> ### 1. Attention Equations
> - **Bahdanau (Additive):** $e_{ij} = \mathbf{v}_a^T \tanh(\mathbf{W}_a \mathbf{s}_{i-1} + \mathbf{U}_a \mathbf{h}_j)$
> - **Luong (Multiplicative):** $e_{ij} = \mathbf{s}_i^T \mathbf{W}_a \mathbf{h}_j$ (or $\mathbf{s}_i^T \mathbf{h}_j$ for dot)
> - **Weights & Context:** $\alpha_{ij} = \text{Softmax}_j(e_{ij} + \text{mask}_j)$, $\mathbf{c}_i = \sum_{j=1}^{T_x} \alpha_{ij}\mathbf{h}_j$
>
> ### 2. Training & Decoding Dynamics
> - **Padding Mask:** Fill masked logits with `-1e9` (FP32) or `-1e4` (FP16) so $\exp(\text{mask}) \to 0$.
> - **Teacher Forcing:** Feeds $\mathbf{y}_{t-1}^*$ at training; pair with Scheduled Sampling to reduce exposure bias.
> - **Beam Search:** Tracks top-$B$ hypotheses with length normalization and no-repeat $n$-gram blocking.
>
> ### 3. Production Checklist
> - [ ] `encoder_outputs` pre-projected ($\mathbf{U}_a\mathbf{h}_j$) once outside the decoder loop to save $T_y\times$ compute.
> - [ ] Attention padding mask verified (`alpha[:, pad_idx] == 0.0` exactly).
> - [ ] Beam search configured with length penalty and $n$-gram repetition guard.

---

### Quick-Fire Interview Checks

> [!interview]
> What is the Seq2Seq information bottleneck, and how does Bahdanau attention eliminate it?

<details><summary>What a strong answer covers</summary>

- Standard Seq2Seq compresses the entire source sequence into a single fixed-size vector $\mathbf{c} = \mathbf{h}_{T_x}$, losing early-token detail on long sentences.
- Bahdanau attention keeps all encoder states $\mathbf{h}_1 \dots \mathbf{h}_{T_x}$ and computes a custom weighted sum $\mathbf{c}_i = \sum_j \alpha_{ij}\mathbf{h}_j$ at every decoder step, giving direct $\mathcal{O}(1)$ information and gradient access.

</details>

> [!interview]
> Why must masked attention scores be set to `-1e9` (or `-1e4` in FP16) rather than `0.0` before Softmax?

<details><summary>What a strong answer covers</summary>

- Softmax computes $\exp(e_{ij}) / \sum_k \exp(e_{ik})$.
- Setting a padded position to `0.0` gives $\exp(0) = 1.0$, assigning significant probability mass to padding tokens; `-1e9` gives $\exp(-10^9) = 0.0$ so padding contributes zero context and zero gradient.

</details>

> [!interview]
> How do Bahdanau (additive) and Luong (multiplicative) attention differ in architecture and compute cost?

<details><summary>What a strong answer covers</summary>

- Bahdanau uses $\mathbf{s}_{i-1}$ and an MLP alignment $\mathbf{v}_a^T\tanh(\mathbf{W}_a\mathbf{s}_{i-1} + \mathbf{U}_a\mathbf{h}_j)$; Luong uses $\mathbf{s}_i$ and a bilinear/dot product $\mathbf{s}_i^T \mathbf{W}_a \mathbf{h}_j$.
- Luong's dot/bilinear form reduces to fast batched matrix multiplication (`torch.bmm`), making it substantially faster on GPUs.

</details>

---

## Quiz

Test your understanding with these 6 quick questions, or take the full [16-question Encoder-Decoder & Bahdanau Attention Quiz](/practice/quiz/nn03-06-encoder-decoder-bahdanau/).

<details>
<summary><strong>1. Why does vanilla Seq2Seq accuracy drop sharply on sentences longer than 20–30 tokens?</strong></summary>

The encoder must compress the entire source sequence into a single fixed-dimensional vector $\mathbf{c} \in \mathbb{R}^H$, creating an information bottleneck that overwrites early tokens.
</details>

<details>
<summary><strong>2. In Bahdanau attention, what is the role of the attention weights $\alpha_{ij}$?</strong></summary>

They form a Softmax probability distribution over source positions $j=1 \dots T_x$ indicating how relevant encoder state $\mathbf{h}_j$ is when generating target token $i$.
</details>

<details>
<summary><strong>3. What happens if you mask padding tokens by setting their attention scores to `0.0` instead of `-1e9`?</strong></summary>

$\exp(0) = 1.0$, so padding tokens absorb huge Softmax probability mass and corrupt the context vector $\mathbf{c}_i$.
</details>

<details>
<summary><strong>4. How can you optimize Bahdanau attention inside the decoder loop?</strong></summary>

Precompute $\mathbf{U}_a \mathbf{h}_j$ for all encoder states once before the decoder loop begins, since $\mathbf{h}_j$ does not change across decoder steps $i$.
</details>

<details>
<summary><strong>5. Why is Luong multiplicative attention faster than Bahdanau additive attention on GPUs?</strong></summary>

Luong computes $\mathbf{s}_i^T \mathbf{W}_a \mathbf{h}_j$ via a single batched matrix multiply (`bmm`), avoiding the element-wise $\tanh$ and broadcast addition across $(T_x \times H)$.
</details>

<details>
<summary><strong>6. What decoding failure does $n$-gram repetition blocking in Beam Search prevent?</strong></summary>

It prevents the decoder from getting stuck in degenerate self-reinforcing loops (e.g., repeating the same phrase endlessly).
</details>

---

## References

- [Hochreiter & Schmidhuber (1997), *Long Short-Term Memory*](https://www.bioinf.jku.at/publications/older/2604.pdf)
- [Bahdanau et al. (2015), *Neural Machine Translation by Jointly Learning to Align and Translate*](https://arxiv.org/abs/1409.0473)
- [Vaswani et al. (2017), *Attention Is All You Need*](https://arxiv.org/abs/1706.03762)

## Summary

- Fixed-vector Seq2Seq suffers from an information bottleneck on long inputs; Bahdanau attention resolves it by computing a dynamic context vector $\mathbf{c}_i$ over all encoder states.
- Additive (Bahdanau) and multiplicative (Luong) attention differ in alignment scoring, with Luong's matrix-multiply formulation offering higher GPU throughput.
- Strict `-1e9` (or `-1e4` in FP16) masking before Softmax guarantees zero attention mass and zero gradient leakage into `<PAD>` positions.
- Combining Scheduled Sampling with Beam Search and repetition penalties bridges training-inference exposure bias and prevents degenerate loops.
